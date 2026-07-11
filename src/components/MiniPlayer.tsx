import { api } from '../lib/api'
import { usePlayer } from '../state/PlayerContext'
import { IconNext, IconNote, IconPause, IconPlay } from './icons'

export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const { current, playing, toggle, next, currentTime, duration } = usePlayer()
  if (!current) return null

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="mini-player" onClick={onOpen} role="button" aria-label="Abrir reproductor">
      {current.coverArt ? (
        <img className="thumb" src={api.coverArtUrl(current.coverArt, 96)} alt="" />
      ) : (
        <span className="thumb">
          <IconNote size={18} />
        </span>
      )}
      <div className="info">
        <div className="title">{current.title}</div>
        <div className="sub">{current.artist}</div>
      </div>
      <div className="mini-ctrls">
        <button
          className="ctrl"
          aria-label={playing ? 'Pausar' : 'Reproducir'}
          onClick={(e) => {
            e.stopPropagation()
            toggle()
          }}
        >
          {playing ? <IconPause size={24} /> : <IconPlay size={24} />}
        </button>
        <button
          className="ctrl"
          aria-label="Siguiente"
          onClick={(e) => {
            e.stopPropagation()
            next()
          }}
        >
          <IconNext size={22} />
        </button>
      </div>
      <div className="mini-progress">
        <div style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
