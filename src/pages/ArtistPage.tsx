import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import type { Artist } from '../lib/types'
import { AlbumCard } from '../components/AlbumCard'
import { Artwork } from '../components/Artwork'
import { IconChevronLeft } from '../components/icons'

export function ArtistPage() {
  const { id } = useParams<{ id: string }>()
  const [artist, setArtist] = useState<Artist | null>(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!id) return
    api
      .getArtist(id)
      .then(setArtist)
      .catch((e: Error) => setError(e.message))
  }, [id])

  const albums = artist?.album ?? []

  return (
    <>
      <button className="back-btn" onClick={() => navigate(-1)}>
        <IconChevronLeft size={20} />
        Atrás
      </button>

      {error && <p className="empty-note">{error}</p>}
      {!artist && !error && <div className="spinner" />}

      {artist && (
        <>
          <div className="detail">
            <div className="detail-art">
              <Artwork coverArt={artist.coverArt} alt={artist.name} size={600} />
            </div>
            <h2 className="detail-title">{artist.name}</h2>
            <span className="detail-meta">
              {albums.length} {albums.length === 1 ? 'álbum' : 'álbumes'}
            </span>
          </div>

          <section className="section" style={{ marginTop: 28 }}>
            <div className="section-head"><h2 className="section-title">Álbumes</h2></div>
            <div className="grid-albums">
              {albums.map((a) => (
                <AlbumCard key={a.id} album={a} />
              ))}
            </div>
          </section>
        </>
      )}
    </>
  )
}
