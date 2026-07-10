import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { greeting } from '../lib/format'
import type { Album } from '../lib/types'
import { useAuth } from '../state/AuthContext'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { IconLogout, IconPlay } from '../components/icons'

export function Home() {
  const { username, logout } = useAuth()
  const { playQueue } = usePlayer()
  const [newest, setNewest] = useState<Album[]>([])
  const [all, setAll] = useState<Album[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.getAlbumList('newest', 12), api.getAlbumList('alphabeticalByName', 48)])
      .then(([n, a]) => {
        setNewest(n)
        setAll(a)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  async function playRandomMix() {
    const songs = await api.getRandomSongs(60)
    if (songs.length > 0) playQueue(songs)
  }

  return (
    <>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="greeting">{greeting()}</h1>
          <p className="greeting-sub">{username}</p>
        </div>
        <button onClick={logout} aria-label="Cerrar sesión" style={{ color: 'var(--text-3)', padding: 6 }}>
          <IconLogout size={20} />
        </button>
      </header>

      <button className="hero-mix" onClick={() => void playRandomMix()}>
        <div>
          <h3>Mix aleatorio</h3>
          <p>Toda tu biblioteca, en modo sorpresa</p>
        </div>
        <span className="hero-play">
          <IconPlay size={22} />
        </span>
      </button>

      {loading && <div className="spinner" />}
      {error && <p className="empty-note">{error}</p>}

      {newest.length > 0 && (
        <>
          <h2 className="section-title">Agregado recientemente</h2>
          <div className="h-scroll">
            {newest.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        </>
      )}

      {all.length > 0 && (
        <>
          <h2 className="section-title">Tu colección</h2>
          <div className="album-grid">
            {all.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        </>
      )}

      {!loading && !error && all.length === 0 && (
        <p className="empty-note">
          Tu biblioteca está vacía. Agrega música a la carpeta del servidor y aparecerá aquí sola.
        </p>
      )}
    </>
  )
}
