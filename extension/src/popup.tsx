import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { initSupabase, isConfigured } from '@shared/client'
import App from '@shared/ui/App'
import '@shared/styles.css'
import { chromeStorage } from './storage'
import TrackerCard from './TrackerCard'

if (isConfigured) initSupabase({ storage: chromeStorage })

const notify = () => void chrome.runtime.sendMessage({ type: 'sync' }).catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MemoryRouter>
      <App
        platform="extension"
        siteUrl={(import.meta.env.VITE_SITE_URL as string | undefined) ?? ''}
        notify={notify}
        homeSlot={<TrackerCard />}
      />
    </MemoryRouter>
  </StrictMode>,
)
