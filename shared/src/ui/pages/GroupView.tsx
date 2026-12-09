import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errMsg } from '../../api'
import { fmtDay, fmtDuration, fmtTimeAgo } from '../../format'
import type { BreakdownRow, EventType, Group, GroupEvent, LeaderRow, Message } from '../../types'
import { useApp } from '../Context'
import { Avatar, Empty, ErrorNote, Spinner, StatusPill } from '../components'

type Tab = 'board' | 'chat' | 'activity'

export default function GroupView() {
  const { id = '' } = useParams()
  const { userId, siteUrl, platform, notify } = useApp()
  const nav = useNavigate()
  const [group, setGroup] = useState<Group | null>(null)
  const [board, setBoard] = useState<LeaderRow[]>([])
  const [tab, setTab] = useState<Tab>('board')
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    try {
      // The leaderboard call can flip the group to "finished", so fetch the group second.
      const rows = await api.leaderboard(id)
      setBoard(rows)
      setGroup(await api.getGroup(id))
      setError('')
    } catch (e) {
      setError(errMsg(e))
    }
  }, [id])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), 60_000)
    const unsub = api.subscribe(id, () => {
      setVersion((v) => v + 1)
      void load()
    })
    return () => {
      clearInterval(timer)
      unsub()
    }
  }, [id, load])

  if (error && !group) {
    return (
      <div className="stack">
        <ErrorNote message={error} />
        <Link to="/" className="btn btn-secondary">Back to groups</Link>
      </div>
    )
  }
  if (!group) return <div className="center"><Spinner /></div>

  const isOwner = group.owner_id === userId
  const base = siteUrl || (platform === 'web' ? window.location.origin : '')
  const inviteText = base ? `${base}/join/${group.invite_code}` : group.invite_code

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true)
    setError('')
    try {
      await fn()
      notify()
      after?.()
      await load()
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite() {
    await navigator.clipboard.writeText(inviteText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="stack">
      <div>
        <Link to="/" className="back">← Groups</Link>
        <div className="row between top">
          <h1>{group.name}</h1>
          <StatusPill status={group.status} />
        </div>
        <div className="muted small">
          {fmtDay(group.period_start)} – {fmtDay(group.period_end)}
          {group.daily_limit_minutes ? ` · limit ${group.daily_limit_minutes}m/day` : ''}
        </div>
        <div className="chips">
          {group.group_apps.map((a) => <span key={a.package_name} className="chip chip-static">{a.label}</span>)}
        </div>
      </div>

      {group.status === 'lobby' && (
        <div className="card stack invite">
          <div className="row between">
            <div>
              <div className="muted small">Invite code</div>
              <div className="invite-code">{group.invite_code}</div>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => void copyInvite()}>
              {copied ? 'Copied!' : base ? 'Copy link' : 'Copy code'}
            </button>
          </div>
          {isOwner ? (
            <button
              className="btn btn-primary btn-block"
              disabled={busy}
              onClick={() => void run(() => api.startGroup(id))}
            >
              Start the game
            </button>
          ) : (
            <p className="muted small">Waiting for the owner to start. Time is only counted once the game is active.</p>
          )}
        </div>
      )}

      <ErrorNote message={error} />

      <div className="tabs">
        {(['board', 'chat', 'activity'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {{ board: 'Leaderboard', chat: 'Chat', activity: 'Activity' }[t]}
          </button>
        ))}
      </div>

      {tab === 'board' && <Leaderboard group={group} rows={board} me={userId} version={version} />}
      {tab === 'chat' && <Chat groupId={id} me={userId} version={version} />}
      {tab === 'activity' && <Activity groupId={id} version={version} />}

      <div className="footer-actions">
        {group.status !== 'lobby' && (
          <button className="link" onClick={() => void copyInvite()}>{copied ? 'Copied!' : 'Copy invite'}</button>
        )}
        {isOwner ? (
          <button
            className="link danger"
            onClick={() => {
              if (confirm('Delete this group for everyone?')) void run(() => api.deleteGroup(id), () => nav('/'))
            }}
          >
            Delete group
          </button>
        ) : (
          <button
            className="link danger"
            onClick={() => {
              if (confirm('Leave this group?')) void run(() => api.leaveGroup(id), () => nav('/'))
            }}
          >
            Leave group
          </button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Leaderboard */

function Leaderboard({ group, rows, me, version }: { group: Group; rows: LeaderRow[]; me: string; version: number }) {
  const [open, setOpen] = useState<string | null>(null)
  const [breakdown, setBreakdown] = useState<BreakdownRow[]>([])
  const lobby = group.status === 'lobby'
  const max = Math.max(1, ...rows.map((r) => r.total_seconds))

  useEffect(() => {
    if (!open) return
    api.breakdown(group.id, open).then(setBreakdown).catch(() => setBreakdown([]))
  }, [open, group.id, version])

  if (rows.length === 0) return <Empty title="No members yet" />

  return (
    <div className="stack tight">
      {!lobby && <p className="muted small">Less time is better. Ranked by total time on tracked sites.</p>}
      {rows.map((r) => {
        const expanded = open === r.user_id
        return (
          <div key={r.user_id} className={`card member ${r.rank === 1 && !lobby ? 'leader' : ''}`}>
            <button className="member-head" onClick={() => setOpen(expanded ? null : r.user_id)} disabled={lobby}>
              {!lobby && <span className="rank">{r.rank}</span>}
              <Avatar name={r.display_name} color={r.color} />
              <div className="grow left">
                <div className="row between">
                  <strong>
                    {r.display_name}
                    {r.user_id === me && <span className="muted"> (you)</span>}
                  </strong>
                  {!lobby && <strong>{fmtDuration(r.total_seconds)}</strong>}
                </div>
                {lobby ? (
                  <div className="muted small">{r.role === 'owner' ? 'Owner' : 'Member'}</div>
                ) : (
                  <>
                    <div className="bar"><span style={{ width: `${(r.total_seconds / max) * 100}%`, background: r.color }} /></div>
                    <div className="row between muted small">
                      <span>Today {fmtDuration(r.today_seconds)}</span>
                      <span>
                        {r.tracking_status !== 'ok' && (
                          <span className="warn">{r.tracking_status === 'revoked' ? 'tracking off' : 'no signal'} </span>
                        )}
                        {group.daily_limit_minutes ? `🔥 ${r.current_streak}d` : ''}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </button>
            {expanded && (
              <div className="breakdown">
                {breakdown.map((b) => (
                  <div key={b.package_name} className="row between small">
                    <span>{b.label}</span>
                    <span className="muted">{fmtDuration(b.seconds)}</span>
                  </div>
                ))}
                {group.daily_limit_minutes ? (
                  <div className="muted small">Best streak: {r.best_streak} days</div>
                ) : null}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ Chat */

function Chat({ groupId, me, version }: { groupId: string; me: string; version: number }) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    api.messages(groupId).then(setMessages).catch((e) => setError(errMsg(e)))
  }, [groupId, version])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length])

  async function send(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    try {
      await api.sendMessage(groupId, me, body)
      setMessages(await api.messages(groupId))
    } catch (err) {
      setError(errMsg(err))
      setText(body)
    }
  }

  return (
    <div className="chat">
      <ErrorNote message={error} />
      <div className="chat-list">
        {!messages && <div className="center"><Spinner /></div>}
        {messages?.length === 0 && <Empty title="No messages yet">Say something to your group.</Empty>}
        {messages?.map((m) => {
          const mine = m.user_id === me
          return (
            <div key={m.id} className={`bubble-row ${mine ? 'mine' : ''}`}>
              {!mine && <Avatar name={m.profiles?.display_name ?? '?'} color={m.profiles?.color ?? '#9ca3af'} size={28} />}
              <div className="bubble">
                {!mine && <div className="bubble-name">{m.profiles?.display_name ?? 'Former member'}</div>}
                <div>{m.body}</div>
                <div className="bubble-time">{fmtTimeAgo(m.created_at)}</div>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      <form className="row gap" onSubmit={send}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Write a message" />
        <button className="btn btn-primary" disabled={!text.trim()}>Send</button>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ Activity */

const EVENT_TEXT: Record<EventType, string> = {
  joined: 'joined the group',
  left: 'left the group',
  started: 'started the game',
  permission_revoked: 'turned off tracking',
  permission_restored: 'turned tracking back on',
  tracking_silent: "hasn't reported usage in a while",
  streak_broken: 'broke their streak',
  finished: 'The game is over. Check the final ranking!',
}

function Activity({ groupId, version }: { groupId: string; version: number }) {
  const [events, setEvents] = useState<GroupEvent[] | null>(null)

  useEffect(() => {
    api.events(groupId).then(setEvents).catch(() => setEvents([]))
  }, [groupId, version])

  if (!events) return <div className="center"><Spinner /></div>
  if (events.length === 0) return <Empty title="Nothing yet" />

  return (
    <div className="card stack tight">
      {events.map((e) => (
        <div key={e.id} className="row between small event">
          <span>
            {e.type === 'finished' ? '🏁 ' : ''}
            {e.type !== 'finished' && <strong>{e.profiles?.display_name ?? 'Someone'} </strong>}
            {EVENT_TEXT[e.type]}
          </span>
          <span className="muted">{fmtTimeAgo(e.created_at)}</span>
        </div>
      ))}
    </div>
  )
}
