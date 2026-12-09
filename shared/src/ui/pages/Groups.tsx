import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errMsg } from '../../api'
import { fmtDay } from '../../format'
import type { Group } from '../../types'
import { useApp } from '../Context'
import { Empty, ErrorNote, Spinner, StatusPill } from '../components'

export default function Groups() {
  const { homeSlot } = useApp()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.listGroups().then(setGroups).catch((e) => setError(errMsg(e)))
  }, [])

  return (
    <>
      {homeSlot}
      <div className="section-head">
        <h1>Your groups</h1>
        <div className="row gap">
          <Link to="/join" className="btn btn-secondary btn-sm">Join</Link>
          <Link to="/new" className="btn btn-primary btn-sm">New group</Link>
        </div>
      </div>
      <ErrorNote message={error} />
      {!groups && !error && <div className="center"><Spinner /></div>}
      {groups?.length === 0 && (
        <Empty title="No groups yet">Create one and invite your friends, or join with an invite code.</Empty>
      )}
      <div className="stack">
        {groups?.map((g) => (
          <Link key={g.id} to={`/g/${g.id}`} className="card card-link">
            <div className="row between">
              <strong>{g.name}</strong>
              <StatusPill status={g.status} />
            </div>
            <div className="muted small">
              {fmtDay(g.period_start)} – {fmtDay(g.period_end)}
              {g.daily_limit_minutes ? ` · limit ${g.daily_limit_minutes}m/day` : ''}
            </div>
            <div className="chips">
              {g.group_apps.map((a) => (
                <span key={a.package_name} className="chip chip-static">{a.label}</span>
              ))}
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}
