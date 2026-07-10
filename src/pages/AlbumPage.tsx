import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDuration } from '../lib/format'
import type { Album } from '../lib/types'
import { usePlayer } from '../state/PlayerContext'
import { Artwork } from '../components/Artwork'
import { DownloadAllButton } from '../components/DownloadAllButton'
import { TrackRow } from '../components/TrackRow'
import { IconChevronLeft, IconPlay, IconShuffle } from '../components/icons'

export function AlbumPage() {
  const { id } = useParams<{ id: string }>()
  const [album, setAlbum] = useState<Album | null>(null)
  const [error, setError] = useState('')
  const { playQueue } = usePlayer()
  const navigate = useNavigate()

  useEffect(() => {
    if (!id) return
    api
      .getAlbum(id)
      .then(setAlbum)
      .catch((e: Error) => setError(e.message))
  }, [id])

  const songs = album?.song ?? []

  function playAll(shuffle = false) {
    if (songs.length === 0) return
    if (shuffle) {
      const mixed = [...songs].sort(() => Math.random() - 0.5)
      playQueue(mixed)
    } else {
      playQueue(songs)
    }
  }

  return (
    <>
      <button className="back-btn" onClick={() => navigate(-1)}>
        <IconChevronLeft size={20} />
        Atrás
      </button>

      {error && <p className="empty-note">{error}</p>}
      {!album && !error && <div className="spinner" />}

      {album && (
        <>
          <div className="detail-hero">
            <Artwork coverArt={album.coverArt} alt={album.name} size={600} />
            <h2>{album.name}</h2>
            <button className="sub" onClick={() => album.artistId && navigate(`/artista/${album.artistId}`)}>
              {album.artist}
            </button>
            <span className="meta">
              {album.year ? `${album.year} · ` : ''}
              {album.songCount} canciones · {fmtDuration(album.duration)}
            </span>
          </div>

          <div className="detail-actions">
            <button className="btn-primary" onClick={() => playAll(false)}>
              <IconPlay size={20} />
              Reproducir
            </button>
            <button className="btn-secondary" onClick={() => playAll(true)}>
              <IconShuffle size={20} />
              Aleatorio
            </button>
            <DownloadAllButton songs={songs} />
          </div>

          <div className="track-list">
            {songs.map((s, i) => (
              <TrackRow key={s.id} song={s} number={s.track ?? i + 1} onPress={() => playQueue(songs, i)} />
            ))}
          </div>
        </>
      )}
    </>
  )
}
