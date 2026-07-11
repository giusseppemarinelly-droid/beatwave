import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { Sheet } from './Sheet'
import { IconLogout, IconPerson, IconSearch, IconSettings } from './icons'

// Sello de versión visible (útil para confirmar que el PWA cargó lo último).
const BUILD = 'Aria · 11 jul 2026'

/** Barra superior fija estilo "Aria": avatar + marca + acciones. */
export function TopAppBar({ showSearch = false }: { showSearch?: boolean }) {
  const { username, logout } = useAuth()
  const navigate = useNavigate()
  const [settings, setSettings] = useState(false)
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
        <p style={{ textAlign: 'center', color: 'var(--outline)', fontSize: 12, marginTop: 14 }}>
          {BUILD}
        </p>
      </Sheet>
    </header>
  )
}
