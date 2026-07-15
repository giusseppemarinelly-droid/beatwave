import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDuration } from '../lib/format'
import type { Playlist, Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { Artwork } from '../components/Artwork'
import { DownloadAllButton } from '../components/DownloadAllButton'
import { Sheet } from '../components/Sheet'
import { TrackRow } from '../components/TrackRow'
import { IconChevronLeft, IconPlay, IconPlus, IconSearch, IconShuffle, IconTrash } from '../components/icons'

export function PlaylistPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  // Entrada desde Biblioteca → Descargas: mostrar solo lo ya descargado de
  // esta playlist, no la playlist completa.
  const offlineOnly = searchParams.get('offline') === '1'
  const [playlist, setPlaylist] = useState<Playlist | null>(null)
  const [error, setError] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [allSongs, setAllSongs] = useState<Song[] | null>(null)
  const [query, setQuery] = useState('')
  const [addingId, setAddingId] = useState<string | null>(null)
  const { playQueue } = usePlayer()
  const { ids: downloadedIds } = useDownloads()
  const navigate = useNavigate()

  useEffect(() => {
    if (!id) return
    api
      .getPlaylist(id)
      .then(setPlaylist)
      .catch((e: Error) => setError(e.message))
  }, [id])

  useEffect(() => {
    if (addOpen && allSongs === null) void api.getAllSongs().then(setAllSongs)
  }, [addOpen, allSongs])

  // Todas las canciones de la playlist, con su índice real (el que necesita
  // updatePlaylist para quitar). `visible` es lo que se muestra/reproduce:
  // todo, o solo lo descargado si venimos del atajo de Descargas.
  const allEntries = playlist?.entry ?? []
  const indexed = allEntries.map((song, index) => ({ song, index }))
  const visible = offlineOnly ? indexed.filter((e) => downloadedIds.has(e.song.id)) : indexed
  const songs = visible.map((e) => e.song)

  function playAll(shuffle = false) {
    if (songs.length === 0 || !playlist) return
    playQueue(shuffle ? [...songs].sort(() => Math.random() - 0.5) : songs, 0, playlist.name)
  }

  const availableSongs = useMemo(() => {
    if (!allSongs) return []
    // Excluye TODA la playlist (no solo lo visible), para no ofrecer agregar
    // algo que ya está ahí solo porque el filtro de descargadas lo esconde.
    const inPlaylist = new Set(allEntries.map((s) => s.id))
    const q = query.trim().toLowerCase()
    return allSongs.filter(
      (s) =>
        !inPlaylist.has(s.id) &&
        (!q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)),
    )
  }, [allSongs, allEntries, query])

  async function addSong(song: Song) {
    if (!playlist || addingId) return
    setAddingId(song.id)
    try {
      await api.addToPlaylist(playlist.id, song.id)
      setPlaylist((prev) =>
        prev
          ? { ...prev, entry: [...(prev.entry ?? []), song], songCount: (prev.songCount ?? 0) + 1 }
          : prev,
      )
    } finally {
      setAddingId(null)
    }
  }

  async function removeSong(index: number) {
    if (!playlist) return
    await api.removeFromPlaylist(playlist.id, index)
    setPlaylist((prev) =>
      prev
        ? {
            ...prev,
            entry: (prev.entry ?? []).filter((_, i) => i !== index),
            songCount: Math.max(0, (prev.songCount ?? 1) - 1),
          }
        : prev,
    )
  }

  return (
    <>
      <button className="back-btn" onClick={() => navigate(-1)}>
        <IconChevronLeft size={20} />
        Atrás
      </button>

      {error && <p className="empty-note">{error}</p>}
      {!playlist && !error && <div className="spinner" />}

      {playlist && (
        <>
          <div className="detail">
            <div className="detail-art">
              <Artwork coverArt={playlist.coverArt} alt={playlist.name} size={600} />
            </div>
            <h2 className="detail-title">{playlist.name}</h2>
            <span className="detail-meta">
              {offlineOnly
                ? `${songs.length} descargada${songs.length === 1 ? '' : 's'}`
                : `${playlist.songCount} canciones · ${fmtDuration(playlist.duration)}`}
            </span>
            {offlineOnly && (
              <button className="chip" style={{ marginTop: 10 }} onClick={() => navigate(`/playlist/${id}`)}>
                Ver la playlist completa
              </button>
            )}
          </div>

          {songs.length > 0 && (
            <div className="detail-actions">
              <button className="btn-primary" onClick={() => playAll(false)}>
                <IconPlay size={20} />
                Reproducir
              </button>
              <button className="btn-glass" onClick={() => playAll(true)}>
                <IconShuffle size={20} />
                Aleatorio
              </button>
              {!offlineOnly && <DownloadAllButton songs={songs} source={playlist.name} />}
            </div>
          )}

          {!offlineOnly && (
            <button className="new-playlist-btn" onClick={() => setAddOpen(true)}>
              <span className="plus-box"><IconPlus size={22} /></span>
              Añadir canción
            </button>
          )}

          {songs.length === 0 && (
            <p className="empty-note">
              {offlineOnly
                ? 'No tienes canciones descargadas de esta playlist todavía.'
                : 'Playlist vacía. Agrega canciones desde el reproductor con el botón + o desde “Añadir canción”.'}
            </p>
          )}

          <div className="track-list">
            {visible.map(({ song: s, index }, i) => (
              <div key={`${s.id}-${index}`} style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TrackRow song={s} onPress={() => playQueue(songs, i, playlist.name)} />
                </div>
                <button
                  className="row-trash"
                  aria-label="Quitar de la playlist"
                  onClick={() => void removeSong(index)}
                >
                  <IconTrash size={18} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Añadir canción">
        <div className="search-field">
          <IconSearch size={20} />
          <input
            placeholder="Buscar canciones"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
          />
        </div>
        {allSongs === null ? (
          <div className="spinner" />
        ) : availableSongs.length === 0 ? (
          <p className="empty-note">
            {query ? 'Sin resultados.' : 'Todas tus canciones ya están en esta playlist.'}
          </p>
        ) : (
          <div className="track-list">
            {availableSongs.map((s) => (
              <TrackRow
                key={s.id}
                song={s}
                onPress={() => {
                  if (addingId !== s.id) void addSong(s)
                }}
              />
            ))}
          </div>
        )}
      </Sheet>
    </>
  )
}
