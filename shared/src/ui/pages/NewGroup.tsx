import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errMsg } from '../../api'
import { localDate } from '../../format'
import { PRESETS, labelFor, normalizeDomain } from '../../presets'
import { useApp } from '../Context'
import { ErrorNote } from '../components'

export default function NewGroup() {
  const { notify } = useApp()
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [start, setStart] = useState(localDate())
  const [limit, setLimit] = useState('')
  const [apps, setApps] = useState<string[]>(['instagram.com', 'tiktok.com'])
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const toggle = (d: string) => setApps((a) => (a.includes(d) ? a.filter((x) => x !== d) : [...a, d]))

  function addCustom() {
    const d = normalizeDomain(custom)
    if (!d) return setError('Enter a valid domain, like example.com')
    setError('')
    if (!apps.includes(d)) setApps([...apps, d])
    setCustom('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (apps.length === 0) return setError('Pick at least one site to track.')
    setBusy(true)
    setError('')
    try {
      const id = await api.createGroup({
        name: name.trim(),
        period_type: period,
        period_start: start,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        daily_limit_minutes: limit ? Number(limit) : null,
        apps: apps.map((d) => ({ package_name: d, label: labelFor(d) })),
      })
      notify()
      nav(`/g/${id}`, { replace: true })
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  const customApps = apps.filter((d) => !PRESETS.some((p) => p.domain === d))

  return (
    <form className="stack" onSubmit={submit}>
      <div className="section-head">
        <h1>New group</h1>
        <Link to="/" className="btn btn-ghost btn-sm">Cancel</Link>
      </div>

      <div className="card stack">
        <label className="field">
          <span>Group name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required placeholder="Study squad" />
        </label>

        <div className="field">
          <span>Length</span>
          <div className="segmented">
            <button type="button" className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>1 week</button>
            <button type="button" className={period === 'month' ? 'on' : ''} onClick={() => setPeriod('month')}>1 month</button>
          </div>
        </div>

        <div className="row gap">
          <label className="field grow">
            <span>Start date</span>
            <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="field grow">
            <span>Daily limit (min)</span>
            <input className="input" type="number" min={1} max={1440} value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Optional" />
          </label>
        </div>
        <p className="muted small">A daily limit turns on streaks: days under the limit count as clean days.</p>
      </div>

      <div className="card stack">
        <div className="field">
          <span>Sites to track</span>
          <div className="chips">
            {PRESETS.map((p) => (
              <button type="button" key={p.domain} className={`chip ${apps.includes(p.domain) ? 'on' : ''}`} onClick={() => toggle(p.domain)}>
                {p.label}
              </button>
            ))}
            {customApps.map((d) => (
              <button type="button" key={d} className="chip on" onClick={() => toggle(d)}>{d} ×</button>
            ))}
          </div>
        </div>
        <div className="row gap">
          <input
            className="input grow"
            placeholder="Add another site, e.g. 9gag.com"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }}
          />
          <button type="button" className="btn btn-secondary" onClick={addCustom}>Add</button>
        </div>
      </div>

      <ErrorNote message={error} />
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create group'}</button>
    </form>
  )
}
