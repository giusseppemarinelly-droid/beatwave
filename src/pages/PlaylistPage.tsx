import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDuration } from '../lib/format'
import type { Playlist } from '../lib/types'
import { usePlayer } from '../state/PlayerContext'
import { Artwork } from '../components/Artwork'
import { DownloadAllButton } from '../components/DownloadAllButton'
import { TrackRow } from '../components/TrackRow'
import { IconChevronLeft, IconPlay, IconShuffle } from '../components/icons'

export function PlaylistPage() {
  const { id } = useParams<{ id: string }>()
  const [playlist, setPlaylist] = useState<Playlist | null>(null)
  const [error, setError] = useState('')
  const { playQueue } = usePlayer()
  const navigate = useNavigate()

  useEffect(() => {
    if (!id) return
    api
      .getPlaylist(id)
      .then(setPlaylist)
      .catch((e: Error) => setError(e.message))
  }, [id])

  const songs = playlist?.entry ?? []

  function playAll(shuffle = false) {
    if (songs.length === 0 || !playlist) return
    playQueue(shuffle ? [...songs].sort(() => Math.random() - 0.5) : songs, 0, playlist.name)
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
              {playlist.songCount} canciones · {fmtDuration(playlist.duration)}
            </span>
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
              <DownloadAllButton songs={songs} />
            </div>
          )}

          {songs.length === 0 && (
            <p className="empty-note">
              Playlist vacía. Agrega canciones desde el reproductor con el botón +.
            </p>
          )}

          <div className="track-list">
            {songs.map((s, i) => (
              <TrackRow key={`${s.id}-${i}`} song={s} onPress={() => playQueue(songs, i, playlist.name)} />
            ))}
          </div>
        </>
      )}
    </>
  )
}
