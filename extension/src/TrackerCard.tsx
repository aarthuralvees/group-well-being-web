import { useEffect, useState } from 'react'
import { fmtDuration, localDate } from '@shared/format'
import { labelFor } from '@shared/presets'
import type { ActiveSession, TrackedGroup, Usage } from './storage'

interface State {
  usage: Usage
  session: ActiveSession | null
  groups: TrackedGroup[]
}

export default function TrackerCard() {
  const [s, setS] = useState<State>({ usage: {}, session: null, groups: [] })

  useEffect(() => {
    const load = () =>
      chrome.storage.local.get(['usage', 'session', 'groups']).then((r) =>
        setS({ usage: r.usage ?? {}, session: r.session ?? null, groups: r.groups ?? [] }),
      )
    void load()
    chrome.storage.onChanged.addListener(load)
    return () => chrome.storage.onChanged.removeListener(load)
  }, [])

  const apps = new Set(s.groups.flatMap((g) => g.group_apps.map((a) => a.package_name)))
  const today = Object.entries(s.usage[localDate()] ?? {})
    .filter(([d]) => apps.has(d))
    .sort((a, b) => b[1] - a[1])
  const total = today.reduce((sum, [, secs]) => sum + secs, 0)

  if (apps.size === 0) {
    return (
      <div className="card tracker">
        <strong>Tracking is idle</strong>
        <span className="muted small">Create or join a group and the extension starts counting automatically.</span>
      </div>
    )
  }

  return (
    <div className="card tracker">
      <div className="row between">
        <span className="small muted">Today on tracked sites</span>
        <span className="small">
          <span className={`dot ${s.session ? 'live' : ''}`} />
          {s.session ? `On ${labelFor(s.session.domain)}` : 'Tracking'}
        </span>
      </div>
      <div className="tracker-total">{fmtDuration(total)}</div>
      {today.length > 0 && (
        <div className="muted small">
          {today.slice(0, 3).map(([d, secs]) => `${labelFor(d)} ${fmtDuration(secs)}`).join(' · ')}
        </div>
      )}
    </div>
  )
}
