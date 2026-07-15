import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './index.css'
import App from './App.tsx'
import { installScrollLock } from './lib/scrollLock.ts'
import { keepAppUpdated } from './lib/sw-update.ts'
import { AuthProvider } from './state/AuthContext.tsx'
import { DownloadsProvider } from './state/DownloadsContext.tsx'
import { PlayerProvider } from './state/PlayerContext.tsx'

installScrollLock()

// Solo en producción: en dev no se genera sw.js.
if (import.meta.env.PROD) keepAppUpdated()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <DownloadsProvider>
        <PlayerProvider>
          <App />
        </PlayerProvider>
      </DownloadsProvider>
    </AuthProvider>
  </StrictMode>,
)
