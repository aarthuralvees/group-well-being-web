import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errMsg } from '../../api'
import { useApp } from '../Context'
import { ErrorNote } from '../components'

export default function Join() {
  const { code: codeParam } = useParams()
  const { notify } = useApp()
  const nav = useNavigate()
  const [code, setCode] = useState((codeParam ?? '').toUpperCase())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const id = await api.joinGroup(code.trim())
      notify()
      nav(`/g/${id}`, { replace: true })
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <div className="section-head">
        <h1>{codeParam ? "You're invited" : 'Join a group'}</h1>
        <Link to="/" className="btn btn-ghost btn-sm">Cancel</Link>
      </div>
      <div className="card stack">
        <label className="field">
          <span>Invite code</span>
          <input
            className="input code-input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={8}
            placeholder="ABC1234"
            autoFocus
            required
          />
        </label>
        <ErrorNote message={error} />
        <button className="btn btn-primary btn-block" disabled={busy || code.trim().length < 6}>
          {busy ? 'Joining…' : 'Join group'}
        </button>
      </div>
    </form>
  )
}
