import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import type { Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { IconDownloaded, IconNote } from './icons'

interface Props {
  song: Song
  /** Número de pista (páginas de álbum). Si no, muestra miniatura. */
  number?: number
  onPress: () => void
}

export function TrackRow({ song, number, onPress }: Props) {
  const { current } = usePlayer()
  const { ids } = useDownloads()
  const isActive = current?.id === song.id
  const isDownloaded = ids.has(song.id)
  return (
    <button className="track-row" onClick={onPress}>
      {number != null ? (
        <span className="num">{number}</span>
      ) : song.coverArt ? (
        <img className="thumb" src={api.coverArtUrl(song.coverArt, 96)} alt="" loading="lazy" />
      ) : (
        <span className="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--outline)' }}>
          <IconNote size={18} />
        </span>
      )}
      <span className="info">
        <span className={`title${isActive ? ' active' : ''}`}>{song.title}</span>
        <span className="sub" style={{ display: 'block' }}>
          {song.artist}
        </span>
      </span>
      {isDownloaded && (
        <span className="dl-dot">
          <IconDownloaded size={15} />
        </span>
      )}
      <span className="dur">{fmtTime(song.duration)}</span>
    </button>
  )
}
