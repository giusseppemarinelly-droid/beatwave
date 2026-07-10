import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtSize, listDownloads, type DownloadEntry } from '../lib/downloads'
import { fmtDuration } from '../lib/format'
import type { Album, Artist, Playlist, Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { Artwork } from '../components/Artwork'
import { TrackRow } from '../components/TrackRow'
import { IconPlus, IconTrash } from '../components/icons'

type Tab = 'playlists' | 'artistas' | 'albumes' | 'canciones' | 'favoritos' | 'descargas'

const TABS: { id: Tab; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'artistas', label: 'Artistas' },
  { id: 'albumes', label: 'Álbumes' },
  { id: 'canciones', label: 'Canciones' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'descargas', label: 'Descargas' },
]

export function Library() {
  const [tab, setTab] = useState<Tab>('albumes')
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [songs, setSongs] = useState<Song[] | null>(null)
  const [starred, setStarred] = useState<Song[] | null>(null)
  const [downloads, setDownloads] = useState<DownloadEntry[] | null>(null)
  const { playQueue } = usePlayer()
  const { ids, remove } = useDownloads()
  const navigate = useNavigate()

  // Carga perezosa por pestaña (cachea en estado).
  useEffect(() => {
    if (tab === 'playlists' && playlists === null) void api.getPlaylists().then(setPlaylists)
    if (tab === 'artistas' && artists === null) void api.getArtists().then(setArtists)
    if (tab === 'albumes' && albums === null)
      void api.getAlbumList('alphabeticalByName', 200).then(setAlbums)
    if (tab === 'canciones' && songs === null) void api.getAllSongs().then(setSongs)
    if (tab === 'favoritos' && starred === null) void api.getStarredSongs().then(setStarred)
    if (tab === 'descargas') void listDownloads().then(setDownloads)
  }, [tab, playlists, artists, albums, songs, starred, ids])

  async function newPlaylist() {
    const name = prompt('Nombre de la playlist:')
    if (!name?.trim()) return
    await api.createPlaylist(name.trim())
    setPlaylists(await api.getPlaylists())
  }

  return (
    <>
      <h1 className="page-title">Biblioteca</h1>

      <div className="segments">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'playlists' && (
        <div>
          <button className="new-playlist-btn" onClick={() => void newPlaylist()}>
            <span className="plus-box">
              <IconPlus size={22} />
            </span>
            Nueva playlist
          </button>
          {playlists === null ? (
            <div className="spinner" />
          ) : (
            playlists.map((pl) => (
              <button key={pl.id} className="row-item" onClick={() => navigate(`/playlist/${pl.id}`)}>
                <Artwork coverArt={pl.coverArt} size={96} className="thumb" />
                <span className="info">
                  <span className="name">{pl.name}</span>
                  <span className="sub">
                    {pl.songCount} canciones · {fmtDuration(pl.duration)}
                  </span>
                </span>
              </button>
            ))
          )}
          {playlists?.length === 0 && (
            <p className="empty-note">Crea tu primera playlist con el botón de arriba.</p>
          )}
        </div>
      )}

      {tab === 'artistas' &&
        (artists === null ? (
          <div className="spinner" />
        ) : artists.length === 0 ? (
          <p className="empty-note">Sin artistas todavía.</p>
        ) : (
          artists.map((ar) => (
            <button key={ar.id} className="row-item" onClick={() => navigate(`/artista/${ar.id}`)}>
              <Artwork coverArt={ar.coverArt} size={96} className="thumb round" />
              <span className="info">
                <span className="name">{ar.name}</span>
                <span className="sub">
                  {ar.albumCount ?? 0} {ar.albumCount === 1 ? 'álbum' : 'álbumes'}
                </span>
              </span>
            </button>
          ))
        ))}

      {tab === 'albumes' &&
        (albums === null ? (
          <div className="spinner" />
        ) : albums.length === 0 ? (
          <p className="empty-note">Sin álbumes todavía. Agrega música a la carpeta del servidor.</p>
        ) : (
          <div className="album-grid">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </div>
        ))}

      {tab === 'canciones' &&
        (songs === null ? (
          <div className="spinner" />
        ) : songs.length === 0 ? (
          <p className="empty-note">Sin canciones todavía.</p>
        ) : (
          <div className="track-list">
            {songs.map((s, i) => (
              <TrackRow key={s.id} song={s} onPress={() => playQueue(songs, i)} />
            ))}
          </div>
        ))}

      {tab === 'favoritos' &&
        (starred === null ? (
          <div className="spinner" />
        ) : starred.length === 0 ? (
          <p className="empty-note">
            Marca canciones con el corazón en el reproductor y aparecerán aquí.
          </p>
        ) : (
          <div className="track-list">
            {starred.map((s, i) => (
              <TrackRow key={s.id} song={s} onPress={() => playQueue(starred, i)} />
            ))}
          </div>
        ))}

      {tab === 'descargas' &&
        (downloads === null ? (
          <div className="spinner" />
        ) : downloads.length === 0 ? (
          <p className="empty-note">
            Descarga álbumes o canciones y podrás escucharlas aquí sin internet.
          </p>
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
                      onPress={() =>
                        playQueue(
                          downloads.map((x) => x.song),
                          i,
                        )
                      }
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
