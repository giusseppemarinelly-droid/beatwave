import { useNavigate } from 'react-router-dom'
import type { Album } from '../lib/types'
import { Artwork } from './Artwork'

export function AlbumCard({ album }: { album: Album }) {
  const navigate = useNavigate()
  return (
    <button className="album-card" onClick={() => navigate(`/album/${album.id}`)}>
      <Artwork coverArt={album.coverArt} alt={album.name} />
      <div>
        <div className="name">{album.name}</div>
        <div className="sub">{album.artist}</div>
      </div>
    </button>
  )
}
