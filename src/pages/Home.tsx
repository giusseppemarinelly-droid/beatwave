import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Album } from '../lib/types'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { IconMore, IconNote, IconPlay } from '../components/icons'

export function Home() {
  const { playQueue } = usePlayer()
  const navigate = useNavigate()
  const [recent, setRecent] = useState<Album[]>([])
  const [newest, setNewest] = useState<Album[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.getAlbumList('recent', 6), api.getAlbumList('newest', 8)])
      .then(([r, n]) => {
        setRecent(r)
        setNewest(n)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  async function playDiscovery() {
    const songs = await api.getRandomSongs(60)
    if (songs.length > 0) playQueue(songs, 0, 'Mix de descubrimiento')
  }

  async function playFavorites() {
    const songs = await api.getStarredSongs()
    if (songs.length > 0) playQueue(songs, 0, 'Favoritos')
  }

  const empty = !loading && !error && recent.length === 0 && newest.length === 0

  return (
    <>
      <div className="page-head">
        <h1 className="display-title">Escuchar Ahora</h1>
        <div className="accent-bar" />
      </div>

      {loading && <div className="spinner" />}
      {error && <p className="empty-note">{error}</p>}

      {!loading && !error && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Hecho para ti</h2>
          </div>
          <div className="hscroll">
            <button className="feature discovery" onClick={() => void playDiscovery()}>
              <div className="feature-tint" />
              <span className="feature-label">Personalizado</span>
              <span className="feature-title">Mix de descubrimiento</span>
              <span className="feature-sub">Toda tu biblioteca, en modo sorpresa.</span>
              <span className="feature-play"><IconPlay size={22} /></span>
            </button>
            <button className="feature favorites" onClick={() => void playFavorites()}>
              <div className="feature-tint" />
              <span className="feature-label">Para ti</span>
              <span className="feature-title">Tus favoritos</span>
              <span className="feature-sub">Las canciones que marcaste con corazón.</span>
              <span className="feature-play"><IconPlay size={22} /></span>
            </button>
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Escuchado hace poco</h2>
          </div>
          <div className="grid-2">
            {recent.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        </section>
      )}

      {newest.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">Novedades</h2>
          </div>
          <div className="glass-list">
            {newest.map((a) => (
              <button key={a.id} className="glass-row" onClick={() => navigate(`/album/${a.id}`)}>
                {a.coverArt ? (
                  <img className="art" src={api.coverArtUrl(a.coverArt, 120)} alt="" loading="lazy" />
                ) : (
                  <span className="art-fallback"><IconNote size={20} /></span>
                )}
                <span className="info">
                  <span className="name">{a.name}</span>
                  <span className="sub">
                    {a.artist}
                    {a.year ? ` • ${a.year}` : ''}
                  </span>
                </span>
                <span className="row-more" aria-hidden="true"><IconMore size={20} /></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {empty && (
        <p className="empty-note">
          Tu biblioteca está vacía. Agrega música a la carpeta del servidor y aparecerá aquí sola.
        </p>
      )}
    </>
  )
}
