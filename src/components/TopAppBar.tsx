import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { Sheet } from './Sheet'
import { IconLogout, IconPerson, IconSearch, IconSettings } from './icons'

// Sello de versión visible (útil para confirmar que el PWA cargó lo último).
const BUILD = 'Aria · 31 jul 2026 · rescue-race-fix'

/** Barra superior fija estilo "Aria": avatar + marca + acciones. */
export function TopAppBar({ showSearch = false }: { showSearch?: boolean }) {
  const { username, logout } = useAuth()
  const { getDiagnostics } = usePlayer()
  const { ids } = useDownloads()
  const navigate = useNavigate()
  const [settings, setSettings] = useState(false)
  const [diag, setDiag] = useState(false)
  const initial = (username || '?').charAt(0).toUpperCase()

  return (
    <header className="appbar">
      <div className="appbar-left">
        <button className="avatar" onClick={() => setSettings(true)} aria-label="Cuenta">
          {initial}
        </button>
        <span className="brand">BeatWave</span>
      </div>
      <div className="appbar-actions">
        {showSearch && (
          <button className="appbar-btn plain" onClick={() => navigate('/buscar')} aria-label="Buscar">
            <IconSearch size={22} />
          </button>
        )}
        <button className="appbar-btn" onClick={() => setSettings(true)} aria-label="Ajustes">
          <IconSettings size={22} />
        </button>
      </div>

      <Sheet open={settings} onClose={() => setSettings(false)} title="Ajustes">
        <div className="sheet-account">
          <span className="avatar">{initial}</span>
          <div>
            <div className="who">{username}</div>
            <div className="role">Cuenta de Navidrome</div>
          </div>
        </div>
        <button className="sheet-item" onClick={() => { setSettings(false); navigate('/biblioteca') }}>
          <span className="ico"><IconPerson size={20} /></span>
          Tu biblioteca
        </button>
        <button className="sheet-item danger" onClick={logout}>
          <span className="ico"><IconLogout size={20} /></span>
          Cerrar sesión
        </button>
        <p
          style={{ textAlign: 'center', color: 'var(--outline)', fontSize: 12, marginTop: 14 }}
          onClick={() => setDiag((d) => !d)}
        >
          {BUILD}
        </p>

        {/* Diagnóstico del reproductor: se abre tocando el sello de versión.
            Temporal, para depurar el audio offline en iOS (no hay consola). */}
        {diag && (
          <div style={{ fontSize: 12, lineHeight: 1.7, padding: '4px 2px 10px' }}>
            {[...getDiagnostics(), ['Descargas', String(ids.size)] as [string, string]].map(
              ([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ color: 'var(--outline)' }}>{k}</span>
                  <span style={{ textAlign: 'right', wordBreak: 'break-word' }}>{v}</span>
                </div>
              ),
            )}
          </div>
        )}
      </Sheet>
    </header>
  )
}
