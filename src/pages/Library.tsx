import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtSize, listDownloads, type DownloadEntry } from '../lib/downloads'
import type { Album, Artist, Playlist, Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { Artwork } from '../components/Artwork'
import { TrackRow } from '../components/TrackRow'
import { IconHeart, IconMoreVert, IconNote, IconPlay, IconPlus, IconTrash } from '../components/icons'

type Tab = 'playlists' | 'artistas' | 'albumes' | 'favoritos' | 'descargas'

const TABS: { id: Tab; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'artistas', label: 'Artistas' },
  { id: 'albumes', label: 'Álbumes' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'descargas', label: 'Descargas' },
]

export function Library() {
  const [tab, setTab] = useState<Tab>('playlists')
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [starred, setStarred] = useState<Song[] | null>(null)
  const [downloads, setDownloads] = useState<DownloadEntry[] | null>(null)
  const { playQueue } = usePlayer()
  const { remove } = useDownloads()
  const navigate = useNavigate()

  // Carga perezosa por pestaña (cachea en estado).
  useEffect(() => {
    if ((tab === 'playlists' || tab === 'artistas') && artists === null) void api.getArtists().then(setArtists)
    if (tab === 'playlists' && playlists === null) void api.getPlaylists().then(setPlaylists)
    if (tab === 'albumes' && albums === null)
      void api.getAlbumList('alphabeticalByName', 200).then(setAlbums)
    if (tab === 'favoritos' && starred === null) void api.getStarredSongs().then(setStarred)
    if (tab === 'descargas') void listDownloads().then(setDownloads)
  }, [tab, playlists, artists, albums, starred])

  async function newPlaylist() {
    const name = prompt('Nombre de la playlist:')
    if (!name?.trim()) return
    await api.createPlaylist(name.trim())
    setPlaylists(await api.getPlaylists())
  }

  async function playStarred() {
    const list = starred ?? (await api.getStarredSongs())
    if (starred === null) setStarred(list)
    if (list.length > 0) playQueue(list, 0, 'Favoritos')
  }

  return (
    <>
      <div className="page-head">
        <h1 className="display-title">Tu biblioteca</h1>
      </div>

      <div className="chips">
        {TABS.map((t) => (
          <button key={t.id} className={`chip${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <button className="liked-card" onClick={() => setTab('favoritos')}>
        <span className="liked-art"><IconHeart size={38} filled /></span>
        <span className="liked-info">
          <h3>Favoritos</h3>
          <p>{starred ? `${starred.length} canciones` : 'Tus canciones con corazón'}</p>
        </span>
        <span
          className="liked-play"
          role="button"
          aria-label="Reproducir favoritos"
          onClick={(e) => {
            e.stopPropagation()
            void playStarred()
          }}
        >
          <IconPlay size={22} />
        </span>
      </button>

      {/* ---- Playlists (vista compuesta con artistas recientes) ---- */}
      {tab === 'playlists' && (
        <>
          {artists && artists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h4 className="eyebrow" style={{ margin: 0 }}>Artistas recientes</h4>
                <button className="see-all" onClick={() => setTab('artistas')}>Ver todo</button>
              </div>
              <div className="circles">
                {artists.slice(0, 4).map((ar) => (
                  <button key={ar.id} className="circle" onClick={() => navigate(`/artista/${ar.id}`)}>
                    <Artwork coverArt={ar.coverArt} alt={ar.name} size={300} />
                    <div>
                      <div className="circle-name">{ar.name}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="section">
            <h4 className="eyebrow">Playlists</h4>
            <button className="new-playlist-btn" onClick={() => void newPlaylist()}>
              <span className="plus-box"><IconPlus size={22} /></span>
              Nueva playlist
            </button>
            {playlists === null ? (
              <div className="spinner" />
            ) : playlists.length === 0 ? (
              <p className="empty-note">Crea tu primera playlist con el botón de arriba.</p>
            ) : (
              <div className="glass-list">
                {playlists.map((pl) => (
                  <button key={pl.id} className="glass-row" onClick={() => navigate(`/playlist/${pl.id}`)}>
                    {pl.coverArt ? (
                      <img className="art" src={api.coverArtUrl(pl.coverArt, 120)} alt="" loading="lazy" />
                    ) : (
                      <span className="art-fallback"><IconNote size={20} /></span>
                    )}
                    <span className="info">
                      <span className="name">{pl.name}</span>
                      <span className="sub">Playlist • {pl.songCount} canciones</span>
                    </span>
                    <span className="row-more" aria-hidden="true"><IconMoreVert size={20} /></span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* ---- Artistas ---- */}
      {tab === 'artistas' &&
        (artists === null ? (
          <div className="spinner" />
        ) : artists.length === 0 ? (
          <p className="empty-note">Sin artistas todavía.</p>
        ) : (
          <div className="circles">
            {artists.map((ar) => (
              <button key={ar.id} className="circle" onClick={() => navigate(`/artista/${ar.id}`)}>
                <Artwork coverArt={ar.coverArt} alt={ar.name} size={300} />
                <div>
                  <div className="circle-name">{ar.name}</div>
                  <div className="circle-sub">
                    {ar.albumCount ?? 0} {ar.albumCount === 1 ? 'álbum' : 'álbumes'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        ))}

      {/* ---- Álbumes ---- */}
      {tab === 'albumes' &&
        (albums === null ? (
          <div className="spinner" />
        ) : albums.length === 0 ? (
          <p className="empty-note">Sin álbumes todavía. Agrega música a la carpeta del servidor.</p>
        ) : (
          <div className="grid-albums">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        ))}

      {/* ---- Favoritos ---- */}
      {tab === 'favoritos' &&
        (starred === null ? (
          <div className="spinner" />
        ) : starred.length === 0 ? (
          <p className="empty-note">Marca canciones con el corazón en el reproductor y aparecerán aquí.</p>
        ) : (
          <div className="track-list">
            {starred.map((s, i) => (
              <TrackRow key={s.id} song={s} onPress={() => playQueue(starred, i, 'Favoritos')} />
            ))}
          </div>
        ))}

      {/* ---- Descargas ---- */}
      {tab === 'descargas' &&
        (downloads === null ? (
          <div className="spinner" />
        ) : downloads.length === 0 ? (
          <p className="empty-note">Descarga álbumes o canciones y podrás escucharlas aquí sin internet.</p>
        ) : (
          <>
            <p className="dl-summary">
              {downloads.length} {downloads.length === 1 ? 'canción' : 'canciones'} ·{' '}
              {fmtSize(downloads.reduce((acc, d) => acc + d.size, 0))} en tu dispositivo
            </p>
            <div className="track-list">
              {downloads.map((d, i) => (
                <div key={d.song.id} style={{ display: 'flex', alignItems: 'center' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <TrackRow
                      song={d.song}
                      onPress={() => playQueue(downloads.map((x) => x.song), i, 'Descargas')}
                    />
                  </div>
                  <button
                    className="row-trash"
                    aria-label="Quitar descarga"
                    onClick={() => {
                      void remove(d.song.id).then(() =>
                        setDownloads((prev) => prev?.filter((x) => x.song.id !== d.song.id) ?? null),
                      )
                    }}
                  >
                    <IconTrash size={18} />
                  </button>
                </div>
              ))}
            </div>
          </>
        ))}
    </>
  )
}
