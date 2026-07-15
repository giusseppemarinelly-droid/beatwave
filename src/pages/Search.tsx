import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Album, Genre, SearchResult, Song } from '../lib/types'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { TrackRow } from '../components/TrackRow'
import { DownloadCard } from '../components/DownloadCard'
import { IconNote, IconSearch } from '../components/icons'

// Degradados para el mosaico de categorías (sin imágenes editoriales).
const CAT_GRADS = [
  'linear-gradient(135deg,#2c3e50,#050505)',
  'linear-gradient(135deg,rgba(222,5,65,.5),#0a0a0a)',
  'linear-gradient(135deg,rgba(197,103,244,.5),#0a0a0a)',
  'linear-gradient(135deg,rgba(62,144,255,.5),#0a0a0a)',
  'linear-gradient(135deg,rgba(246,217,255,.35),#0a0a0a)',
  'linear-gradient(135deg,rgba(170,199,255,.4),#0a0a0a)',
]

export function Search() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [genres, setGenres] = useState<Genre[]>([])
  const [trend, setTrend] = useState<Song[]>([])
  const [newest, setNewest] = useState<Album[]>([])
  const { playQueue } = usePlayer()
  const navigate = useNavigate()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Contenido de descubrimiento (una sola vez).
  useEffect(() => {
    void api.getGenres().then((g) => setGenres(g.filter((x) => x.albumCount > 0).slice(0, 7)))
    void api.getRandomSongs(20).then(setTrend)
    void api.getAlbumList('newest', 10).then(setNewest)
  }, [])

  // Búsqueda con debounce de 300 ms.
  useEffect(() => {
    clearTimeout(timer.current)
    if (query.trim().length < 2) {
      setResult(null)
      return
    }
    timer.current = setTimeout(() => runSearch(query.trim()), 300)
    return () => clearTimeout(timer.current)
  }, [query])

  function runSearch(q: string) {
    setBusy(true)
    return api
      .search(q)
      .then(setResult)
      .catch(() => setResult(null))
      .finally(() => setBusy(false))
  }

  const songs = result?.song ?? []
  const albums = result?.album ?? []
  const artists = result?.artist ?? []
  const nothing = result !== null && songs.length === 0 && albums.length === 0 && artists.length === 0
  const browsing = query.trim().length < 2

  return (
    <>
      <div className="page-head">
        <h1 className="display-title">Explorar</h1>
        <div className="accent-bar" />
      </div>

      <div className="search-field">
        <IconSearch size={20} />
        <input
          placeholder="Artistas, canciones y más"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
        />
      </div>

      {/* ----- resultados de búsqueda ----- */}
      {!browsing && (
        <>
          {busy && <div className="spinner" />}
          {nothing && !busy && <p className="empty-note">Sin resultados para “{query}”.</p>}

          {!busy && (
            <DownloadCard key={query.trim()} query={query.trim()} onDownloaded={() => runSearch(query.trim())} />
          )}

          {songs.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Canciones</h2></div>
              <div className="track-list">
                {songs.map((s, i) => (
                  <TrackRow key={s.id} song={s} onPress={() => playQueue(songs, i, 'Búsqueda')} />
                ))}
              </div>
            </section>
          )}
          {albums.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Álbumes</h2></div>
              <div className="grid-albums">
                {albums.map((a) => (
                  <AlbumCard key={a.id} album={a} />
                ))}
              </div>
            </section>
          )}
          {artists.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Artistas</h2></div>
              <div className="glass-list">
                {artists.map((ar) => (
                  <button key={ar.id} className="glass-row" onClick={() => navigate(`/artista/${ar.id}`)}>
                    {ar.coverArt ? (
                      <img className="art" style={{ borderRadius: '50%' }} src={api.coverArtUrl(ar.coverArt, 120)} alt="" loading="lazy" />
                    ) : (
                      <span className="art-fallback" style={{ borderRadius: '50%' }}><IconNote size={20} /></span>
                    )}
                    <span className="info">
                      <span className="name">{ar.name}</span>
                      <span className="sub">Artista</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* ----- descubrimiento (sin búsqueda) ----- */}
      {browsing && (
        <>
          {genres.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Explorar categorías</h2></div>
              <div className="category-grid">
                {genres.map((g, i) => (
                  <button
                    key={g.value}
                    className={`category${i === 0 ? ' wide' : ''}`}
                    style={{ backgroundImage: CAT_GRADS[i % CAT_GRADS.length] }}
                    onClick={() => navigate(`/genero/${encodeURIComponent(g.value)}`)}
                  >
                    <span className="category-title">{g.value}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {trend.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Tendencias</h2></div>
              <div className="chart-list">
                {trend.slice(0, 8).map((s, i) => (
                  <button key={s.id} className="chart-row" onClick={() => playQueue(trend, i, 'Tendencias')}>
                    <span className="chart-num">{i + 1}</span>
                    {s.coverArt ? (
                      <img className="art" src={api.coverArtUrl(s.coverArt, 120)} alt="" loading="lazy" />
                    ) : (
                      <span className="art-fallback"><IconNote size={18} /></span>
                    )}
                    <span className="info">
                      <span className="title">{s.title}</span>
                      <span className="sub">{s.artist}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {newest.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="section-title">Novedades</h2></div>
              <div className="hscroll">
                {newest.map((a) => (
                  <AlbumCard key={a.id} album={a} />
                ))}
              </div>
            </section>
          )}

          {genres.length === 0 && trend.length === 0 && newest.length === 0 && (
            <p className="empty-note">Escribe arriba para buscar en tu biblioteca.</p>
          )}
        </>
      )}
    </>
  )
}
