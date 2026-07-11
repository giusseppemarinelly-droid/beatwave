import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './state/AuthContext.tsx'
import { DownloadsProvider } from './state/DownloadsContext.tsx'
import { PlayerProvider } from './state/PlayerContext.tsx'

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
