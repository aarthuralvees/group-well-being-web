import { initSupabase, isConfigured, sb } from '@shared/client'
import { dateInTz, localDate } from '@shared/format'
import { matchApp } from '@shared/presets'
import { chromeStorage, type ActiveSession, type TrackedGroup, type Usage } from './storage'

/*
 * How tracking works
 *  - `session` = the tracked site the user is on right now (if any) and since when.
 *  - Whenever something changes (tab switch, navigation, window focus, idle) and every 30s,
 *    `evaluate()` adds the elapsed seconds to the old session and starts a new one.
 *  - Every ~5 minutes `sync()` uploads the per-day totals to Supabase and sends a heartbeat.
 * Only a domain + seconds ever leave the browser; URLs are never stored.
 */

const IDLE_SECONDS = 120 // no keyboard/mouse for this long = not counting
const MAX_GAP = 90 // never credit more than this between two evaluations (e.g. after sleep)
const SYNC_EVERY_MS = 5 * 60_000
const KEEP_DAYS = 40
const UPLOAD_DAYS = 7

if (isConfigured) initSupabase({ storage: chromeStorage, autoRefreshToken: false })

async function read<T>(key: string, fallback: T): Promise<T> {
  const r = await chrome.storage.local.get(key)
  return (r[key] as T | undefined) ?? fallback
}

// Run everything one at a time so concurrent events can't double count.
let queue: Promise<unknown> = Promise.resolve()
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn)
  queue = next.catch(() => {})
  return next
}

function hostOf(url: string | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

async function evaluate() {
  const now = Date.now()
  const [session, usage, days, tracked] = await Promise.all([
    read<ActiveSession | null>('session', null),
    read<Usage>('usage', {}),
    read<string[]>('days', []),
    read<string[]>('trackedApps', []),
  ])
  const today = localDate(now)

  if (session) {
    const secs = Math.min(Math.round((now - session.since) / 1000), MAX_GAP)
    if (secs > 0) {
      usage[today] ??= {}
      usage[today][session.domain] = (usage[today][session.domain] ?? 0) + secs
    }
  }

  let next: ActiveSession | null = null
  if (tracked.length > 0) {
    if (!days.includes(today)) days.push(today)
    const idle = await chrome.idle.queryState(IDLE_SECONDS)
    if (idle === 'active') {
      const win = await chrome.windows.getLastFocused({ populate: true }).catch(() => null)
      if (win?.focused) {
        const tab = win.tabs?.find((t) => t.active)
        const host = hostOf(tab?.url)
        const domain = host ? matchApp(host, tracked) : null
        if (domain) next = { domain, since: now }
      }
    }
  }

  const cutoff = localDate(now - KEEP_DAYS * 86_400_000)
  for (const d of Object.keys(usage)) if (d < cutoff) delete usage[d]

  await chrome.storage.local.set({
    usage,
    days: days.filter((d) => d >= cutoff),
    session: next,
  })
}

async function sync() {
  if (!isConfigured) return
  const client = sb()
  const {
    data: { session },
  } = await client.auth.getSession()

  if (!session) {
    await chrome.storage.local.set({ trackedApps: [], groups: [], session: null })
    return
  }

  const { data, error } = await client
    .from('groups')
    .select('id, name, status, period_start, period_end, timezone, group_apps(package_name, label)')
    .eq('platform', 'web')
    .in('status', ['lobby', 'active'])
  if (error) return console.warn('[wellbeing] could not load groups', error.message)

  const groups = (data ?? []) as TrackedGroup[]
  const trackedApps = [...new Set(groups.flatMap((g) => g.group_apps.map((a) => a.package_name)))]
  await chrome.storage.local.set({ groups, trackedApps })

  const [usage, days] = await Promise.all([read<Usage>('usage', {}), read<string[]>('days', [])])
  const now = Date.now()
  const earliest = localDate(now - UPLOAD_DAYS * 86_400_000)

  for (const g of groups.filter((x) => x.status === 'active')) {
    const todayInGroupTz = dateInTz(now, g.timezone)
    const rows = days
      .filter((d) => d >= earliest && d >= g.period_start && d <= g.period_end && d <= todayInGroupTz)
      .flatMap((d) =>
        g.group_apps.map((a) => ({
          group_id: g.id,
          user_id: session.user.id,
          usage_date: d,
          package_name: a.package_name,
          // Days the extension was running count as 0 so "clean day" streaks work.
          seconds: Math.min(Math.round(usage[d]?.[a.package_name] ?? 0), 86_400),
        })),
      )
    if (rows.length > 0) {
      const { error: upErr } = await client
        .from('daily_usage')
        .upsert(rows, { onConflict: 'group_id,user_id,usage_date,package_name' })
      if (upErr) console.warn('[wellbeing] upload failed', upErr.message)
    }
    await client.rpc('report_tracking', { p_group: g.id, p_status: 'ok' })
  }

  await chrome.storage.local.set({ lastSync: now })
}

const refresh = () => enqueue(evaluate)
const refreshAndSync = () =>
  enqueue(async () => {
    await evaluate()
    await sync().catch((e) => console.warn('[wellbeing] sync failed', e))
    await evaluate() // tracked apps may have changed
  })

chrome.tabs.onActivated.addListener(() => void refresh())
chrome.tabs.onUpdated.addListener((_id, info) => {
  if (info.url || info.status === 'complete') void refresh()
})
chrome.windows.onFocusChanged.addListener(() => void refresh())
chrome.idle.setDetectionInterval(IDLE_SECONDS)
chrome.idle.onStateChanged.addListener(() => void refresh())

chrome.runtime.onInstalled.addListener(() => {
  void chrome.alarms.create('tick', { periodInMinutes: 0.5 })
  void refreshAndSync()
})
chrome.runtime.onStartup.addListener(() => {
  void chrome.alarms.create('tick', { periodInMinutes: 0.5 })
  void refreshAndSync()
})

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'tick') return
  const last = await read<number>('lastSync', 0)
  if (Date.now() - last > SYNC_EVERY_MS) void refreshAndSync()
  else void refresh()
})

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'sync') {
    refreshAndSync().then(() => reply({ ok: true }))
    return true
  }
  return false
})
