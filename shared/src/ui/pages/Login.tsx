import { useState, type FormEvent, type ReactNode } from 'react'
import { api, errMsg } from '../../api'
import { randomColor } from '../../format'
import { ErrorNote, Logo } from '../components'

export default function Login({ hero, platform }: { hero?: ReactNode; platform: 'web' | 'extension' }) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'in') await api.signIn(email, password)
      else await api.signUp(email, password, name.trim(), randomColor())
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form className="card auth-card" onSubmit={submit}>
      <h2>{mode === 'in' ? 'Welcome back' : 'Create your account'}</h2>
      {mode === 'up' && (
        <label className="field">
          <span>Display name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        </label>
      )}
      <label className="field">
        <span>Email</span>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          className="input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
        />
      </label>
      <ErrorNote message={error} />
      <button className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Sign up'}
      </button>
      <p className="muted small center-text">
        {mode === 'in' ? 'New here? ' : 'Already have an account? '}
        <button type="button" className="link" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError('') }}>
          {mode === 'in' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </form>
  )

  if (platform === 'extension') {
    return (
      <div className="page">
        <div className="auth-brand"><Logo /></div>
        <p className="muted center-text">Compete with friends on who spends the least time on social media.</p>
        {form}
      </div>
    )
  }

  return (
    <div className="landing">
      <div className="landing-hero">{hero}</div>
      <div className="landing-form">{form}</div>
    </div>
  )
}
