import { useNavigate } from 'react-router-dom'
import type { Album } from '../lib/types'
import { Artwork } from './Artwork'
import { IconPlay } from './icons'

/** Tarjeta de álbum estilo "Aria" (grid o carrusel). */
export function AlbumCard({ album, sub }: { album: Album; sub?: string }) {
  const navigate = useNavigate()
  return (
    <button className="tile" onClick={() => navigate(`/album/${album.id}`)}>
      <div className="tile-art">
        <Artwork coverArt={album.coverArt} alt={album.name} />
        <span className="tile-play" aria-hidden="true">
          <IconPlay size={18} />
        </span>
      </div>
      <div className="tile-name">{album.name}</div>
      <div className="tile-sub">{sub ?? album.artist}</div>
    </button>
  )
}
