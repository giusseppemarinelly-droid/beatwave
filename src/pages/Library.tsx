import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtSize, listDownloads, type DownloadEntry } from '../lib/downloads'
import type { Album, Artist, Playlist, Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { AlbumCard } from '../components/AlbumCard'
import { Artwork } from '../components/Artwork'
import { Sheet } from '../components/Sheet'
import { TrackRow } from '../components/TrackRow'
import { IconHeart, IconMoreVert, IconNote, IconPlay, IconPlus, IconSearch, IconTrash } from '../components/icons'

type Tab = 'playlists' | 'artistas' | 'albumes' | 'favoritos' | 'descargas'

const TABS: { id: Tab; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'artistas', label: 'Artistas' },
  { id: 'albumes', label: 'Álbumes' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'descargas', label: 'Descargas' },
]

interface PlaylistRef {
  id: string
  name: string
}

interface DownloadGroup {
  name: string
  /** null = no corresponde a ninguna playlist real (no se puede "entrar"). */
  playlistId: string | null
  items: DownloadEntry[]
}

/**
 * Agrupa las descargas por su playlist de origen. `source` es la fuente de
 * verdad para poder reconstruir los grupos sin red; el mapa remoto solo
 * completa descargas antiguas que no guardaron ese dato.
 */
function groupDownloads(
  downloads: DownloadEntry[],
  playlistBySong: Map<string, PlaylistRef[]> | null,
): DownloadGroup[] {
  const groups = new Map<string, DownloadGroup>()
  for (const d of downloads) {
    const source = d.source?.trim()
    const refs = playlistBySong?.get(d.song.id) ?? []
    const ref = refs.find((candidate) => candidate.name === source) ?? refs[0]
    // Si la canción pertenece a una playlist conocida, esa membresía manda
    // sobre una fuente genérica o sobre el álbum desde donde se descargó.
    // Cuando pertenece a varias, el source guardado permite escoger la suya.
    const name = ref?.name ?? source ?? 'Otras descargas'
    const playlistId = ref?.id ?? null
    const existing = groups.get(name)
    if (existing) {
      existing.items.push(d)
      if (!existing.playlistId && playlistId) existing.playlistId = playlistId
    }
    else groups.set(name, { name, playlistId, items: [d] })
  }
  return [...groups.values()]
}

export function Library() {
  const [tab, setTab] = useState<Tab>('playlists')
  const [playlists, setPlaylists] = useState<Playlist[] | null>(null)
  const [artists, setArtists] = useState<Artist[] | null>(null)
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [starred, setStarred] = useState<Song[] | null>(null)
  const [downloads, setDownloads] = useState<DownloadEntry[] | null>(null)
  const [playlistBySong, setPlaylistBySong] = useState<Map<string, PlaylistRef[]> | null>(null)
  const [dlQuery, setDlQuery] = useState('')
  const [menuFor, setMenuFor] = useState<Playlist | null>(null)
  const { playQueue } = usePlayer()
  const { remove } = useDownloads()
  const navigate = useNavigate()

  const filteredDownloadGroups = useMemo(() => {
    if (!downloads) return []
    const query = dlQuery.trim().toLocaleLowerCase()
    return groupDownloads(downloads, playlistBySong)
      .map((group) => ({
        ...group,
        items: query
          ? group.items.filter(
              (d) =>
                d.song.title.toLocaleLowerCase().includes(query) ||
                d.song.artist.toLocaleLowerCase().includes(query),
            )
          : group.items,
      }))
      .filter((group) => group.items.length > 0)
  }, [downloads, playlistBySong, dlQuery])

  // Carga perezosa por pestaña (cachea en estado).
  useEffect(() => {
    if (tab === 'artistas' && artists === null) void api.getArtists().then(setArtists)
    if (tab === 'playlists' && playlists === null) void api.getPlaylists().then(setPlaylists)
    if (tab === 'albumes' && albums === null)
      void api.getAlbumList('alphabeticalByName', 200).then(setAlbums)
    if (tab === 'favoritos' && starred === null) void api.getStarredSongs().then(setStarred)
    if (tab === 'descargas') {
      void listDownloads().then(setDownloads)
      // Reconstruye la membresía actual solo para descargas antiguas que no
      // guardaron source. Las nuevas siguen agrupándose sin red.
      if (playlistBySong === null) {
        try {
          const cached = localStorage.getItem('beatwave-playlist-download-map')
          if (cached) setPlaylistBySong(new Map<string, PlaylistRef[]>(JSON.parse(cached)))
        } catch {
          /* caché local dañada: se reconstruye si hay conexión */
        }
        void api
          .getPlaylists()
          .then((pls) => Promise.allSettled(pls.map((p) => api.getPlaylist(p.id))))
          .then((results) => {
            const map = new Map<string, PlaylistRef[]>()
            for (const result of results) {
              if (result.status !== 'fulfilled') continue
              const pl = result.value
              for (const song of pl.entry ?? []) {
                const refs = map.get(song.id) ?? []
                refs.push({ id: pl.id, name: pl.name })
                map.set(song.id, refs)
              }
            }
            setPlaylistBySong(map)
            try {
              localStorage.setItem('beatwave-playlist-download-map', JSON.stringify([...map.entries()]))
            } catch {
              /* el almacenamiento local puede estar lleno o bloqueado */
            }
          })
          .catch(() => {
            /* sin conexión: se deja para más adelante */
          })
      }
    }
  }, [tab, playlists, artists, albums, starred, playlistBySong])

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

      {/* ---- Playlists ---- */}
      {tab === 'playlists' && (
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
                  <span
                    className="row-more"
                    role="button"
                    aria-label="Opciones de la playlist"
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuFor(pl)
                    }}
                  >
                    <IconMoreVert size={20} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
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

      {/* ---- Descargas: un acceso por playlist, entra a verlas ahí mismo ---- */}
      {tab === 'descargas' &&
        (downloads === null ? (
          <div className="spinner" />
        ) : downloads.length === 0 ? (
          <p className="empty-note">Descarga álbumes o canciones y podrás escucharlas aquí sin internet.</p>
        ) : (
          <>
            <div className="search-field" style={{ marginTop: 18 }}>
              <IconSearch size={20} />
              <input
                placeholder="Buscar en tus descargas"
                value={dlQuery}
                onChange={(e) => setDlQuery(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                aria-label="Buscar en tus descargas"
              />
            </div>
            <p className="dl-summary">
              {downloads.length} {downloads.length === 1 ? 'canción' : 'canciones'} ·{' '}
              {fmtSize(downloads.reduce((acc, d) => acc + d.size, 0))} en tu dispositivo
            </p>
            {filteredDownloadGroups.length === 0 ? (
              <p className="empty-note">No hay descargas que coincidan con “{dlQuery}”.</p>
            ) : (
              <div className="glass-list">
                {filteredDownloadGroups.map((group) => (
                  <section key={group.name} className="track-list" style={{ padding: '8px 0' }}>
                    {group.playlistId ? (
                      <button
                        className="glass-row"
                        onClick={() => navigate(`/playlist/${group.playlistId}?offline=1`)}
                      >
                        <span className="art-fallback"><IconNote size={20} /></span>
                        <span className="info">
                          <span className="name">{group.name}</span>
                          <span className="sub">Playlist · {group.items.length} descargadas</span>
                        </span>
                      </button>
                    ) : (
                      <h4 className="eyebrow">{group.name}</h4>
                    )}
                    {group.items.map((d) => (
                      <div key={d.song.id} style={{ display: 'flex', alignItems: 'center' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <TrackRow
                            song={d.song}
                            onPress={() =>
                              playQueue(group.items.map((x) => x.song), group.items.indexOf(d), group.name)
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
                  </section>
                ))}
              </div>
            )}
          </>
        ))}

      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor?.name}>
        <button
          className="sheet-item danger"
          onClick={() => {
            if (!menuFor) return
            if (!confirm(`¿Eliminar la playlist "${menuFor.name}"? Esto no se puede deshacer.`)) return
            const id = menuFor.id
            setMenuFor(null)
            void api.deletePlaylist(id).then(() => {
              setPlaylists((prev) => prev?.filter((p) => p.id !== id) ?? null)
            })
          }}
        >
          <span className="ico"><IconTrash size={20} /></span>
          Eliminar playlist
        </button>
      </Sheet>
    </>
  )
}
