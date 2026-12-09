import type { ReactNode } from 'react'

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark" />
      <span>Wellbeing</span>
    </span>
  )
}

export function StatusPill({ status }: { status: 'lobby' | 'active' | 'finished' }) {
  const label = { lobby: 'Not started', active: 'Active', finished: 'Finished' }[status]
  return <span className={`pill pill-${status}`}>{label}</span>
}

export function ErrorNote({ message }: { message: string }) {
  return message ? <div className="note note-error">{message}</div> : null
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Spinner() {
  return <div className="spinner" role="status" aria-label="Loading" />
}
