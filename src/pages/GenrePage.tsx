import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import type { Album } from '../lib/types'
import { AlbumCard } from '../components/AlbumCard'
import { IconChevronLeft } from '../components/icons'

export function GenrePage() {
  const { name } = useParams<{ name: string }>()
  const genre = decodeURIComponent(name ?? '')
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!genre) return
    setAlbums(null)
    api
      .getAlbumsByGenre(genre)
      .then(setAlbums)
      .catch((e: Error) => setError(e.message))
  }, [genre])

  return (
    <>
      <button className="back-btn" onClick={() => navigate(-1)}>
        <IconChevronLeft size={20} />
        Atrás
      </button>

      <div className="page-head">
        <h1 className="display-title">{genre}</h1>
        <div className="accent-bar" />
      </div>

      {error && <p className="empty-note">{error}</p>}
      {albums === null && !error && <div className="spinner" />}
      {albums && albums.length === 0 && <p className="empty-note">Sin álbumes en este género.</p>}

      {albums && albums.length > 0 && (
        <div className="grid-albums">
          {albums.map((a) => (
            <AlbumCard key={a.id} album={a} />
          ))}
        </div>
      )}
    </>
  )
}
