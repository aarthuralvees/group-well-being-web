import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { sb, isConfigured } from '../client'
import { api } from '../api'
import type { Profile } from '../types'
import { AppContext } from './Context'
import { Logo, Avatar, Spinner } from './components'
import Login from './pages/Login'
import Groups from './pages/Groups'
import NewGroup from './pages/NewGroup'
import Join from './pages/Join'
import GroupView from './pages/GroupView'

interface Props {
  platform: 'web' | 'extension'
  siteUrl?: string
  notify?: () => void
  homeSlot?: ReactNode
  /** Website only: routes available without a session (landing/install pages). */
  publicRoutes?: ReactNode
  /** Website only: the signed-out landing content shown next to the login form. */
  hero?: ReactNode
}

export default function App({ platform, siteUrl = '', notify = () => {}, homeSlot, publicRoutes, hero }: Props) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<Profile | null>(null)

  useEffect(() => {
    if (!isConfigured) return
    void sb().auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb().auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') notify()
    })
    return () => data.subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return setProfile(null)
    void api.profile(userId).then(setProfile)
  }, [userId])

  if (!isConfigured) {
    return (
      <div className="page">
        <div className="card">
          <h2>Supabase is not configured</h2>
          <p className="muted">
            Copy <code>.env.example</code> to <code>.env</code>, fill in your Supabase URL and anon key, and rebuild.
          </p>
        </div>
      </div>
    )
  }
  if (session === undefined) return <div className="page center"><Spinner /></div>

  if (!session) {
    return (
      <Routes>
        {publicRoutes}
        <Route path="*" element={<Login hero={hero} platform={platform} />} />
      </Routes>
    )
  }

  return (
    <AppContext.Provider value={{ platform, siteUrl, userId: session.user.id, profile, notify, homeSlot }}>
      <div className="shell">
        <header className="topbar">
          <Link to="/" className="brand"><Logo /></Link>
          <div className="topbar-right">
            {profile && <Avatar name={profile.display_name} color={profile.color} size={28} />}
            <span className="muted small hide-xs">{profile?.display_name}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => void api.signOut()}>Sign out</button>
          </div>
        </header>
        <main className="page">
          <Routes>
            {publicRoutes}
            <Route path="/" element={<Groups />} />
            <Route path="/new" element={<NewGroup />} />
            <Route path="/join" element={<Join />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="/g/:id" element={<GroupView />} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </AppContext.Provider>
  )
}
