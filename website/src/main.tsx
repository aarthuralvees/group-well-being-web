import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route } from 'react-router-dom'
import { initSupabase, isConfigured } from '@shared/client'
import App from '@shared/ui/App'
import '@shared/styles.css'
import { Hero, Install } from './Landing'

if (isConfigured) initSupabase()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App
        platform="web"
        siteUrl={(import.meta.env.VITE_SITE_URL as string | undefined) ?? ''}
        hero={<Hero />}
        homeSlot={
          <div className="banner">
            <span className="small">Usage is measured by the browser extension.</span>
            <Link to="/install" className="btn btn-secondary btn-sm">Get it</Link>
          </div>
        }
        publicRoutes={<Route path="/install" element={<Install />} />}
      />
    </BrowserRouter>
  </StrictMode>,
)
