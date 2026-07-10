import { api } from '../lib/api'
import { usePlayer } from '../state/PlayerContext'
import { IconNote, IconPause, IconPlay } from './icons'

export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const { current, playing, toggle, currentTime, duration } = usePlayer()
  if (!current) return null

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="mini-player" onClick={onOpen} role="button" aria-label="Abrir reproductor">
      {current.coverArt ? (
        <img className="thumb" src={api.coverArtUrl(current.coverArt, 96)} alt="" />
      ) : (
        <span className="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--text-3)' }}>
          <IconNote size={18} />
        </span>
      )}
      <div className="info">
        <div className="title">{current.title}</div>
        <div className="sub">{current.artist}</div>
      </div>
      <button
        className="ctrl"
        aria-label={playing ? 'Pausar' : 'Reproducir'}
        onClick={(e) => {
          e.stopPropagation()
          toggle()
        }}
      >
        {playing ? <IconPause size={26} /> : <IconPlay size={26} />}
      </button>
      <div className="mini-progress" style={{ width: `${pct}%` }} />
    </div>
  )
}
