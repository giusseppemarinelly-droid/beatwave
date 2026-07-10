import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { SearchResult } from '../lib/types'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { TrackRow } from '../components/TrackRow'
import { Artwork } from '../components/Artwork'
import { IconSearch } from '../components/icons'

export function Search() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [busy, setBusy] = useState(false)
  const { playQueue } = usePlayer()
  const navigate = useNavigate()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Búsqueda con debounce de 300 ms.
  useEffect(() => {
    clearTimeout(timer.current)
    if (query.trim().length < 2) {
      setResult(null)
      return
    }
    timer.current = setTimeout(() => {
      setBusy(true)
      api
        .search(query.trim())
        .then(setResult)
        .catch(() => setResult(null))
        .finally(() => setBusy(false))
    }, 300)
    return () => clearTimeout(timer.current)
  }, [query])

  const songs = result?.song ?? []
  const albums = result?.album ?? []
  const artists = result?.artist ?? []
  const nothing = result !== null && songs.length === 0 && albums.length === 0 && artists.length === 0

  return (
    <>
      <h1 className="page-title">Buscar</h1>
      <div className="search-box">
        <IconSearch size={20} />
        <input
          placeholder="Canciones, álbumes o artistas"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
        />
      </div>

      {busy && <div className="spinner" />}
      {nothing && !busy && <p className="empty-note">Sin resultados para “{query}”.</p>}
      {result === null && !busy && (
        <p className="empty-note">Escribe al menos 2 letras para buscar en tu biblioteca.</p>
      )}

      {songs.length > 0 && (
        <>
          <h2 className="section-title">Canciones</h2>
          <div className="track-list">
            {songs.map((s, i) => (
              <TrackRow key={s.id} song={s} onPress={() => playQueue(songs, i)} />
            ))}
          </div>
        </>
      )}

      {albums.length > 0 && (
        <>
          <h2 className="section-title">Álbumes</h2>
          <div className="album-grid">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        </>
      )}

      {artists.length > 0 && (
        <>
          <h2 className="section-title">Artistas</h2>
          {artists.map((ar) => (
            <button key={ar.id} className="row-item" onClick={() => navigate(`/artista/${ar.id}`)}>
              <Artwork coverArt={ar.coverArt} size={96} className="thumb round" />
              <span className="info">
                <span className="name">{ar.name}</span>
                <span className="sub">Artista</span>
              </span>
            </button>
          ))}
        </>
      )}
    </>
  )
}
