import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import type { Playlist } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { Artwork } from './Artwork'
import {
  IconChevronDown,
  IconDownload,
  IconDownloaded,
  IconHeart,
  IconNext,
  IconPause,
  IconPlay,
  IconPlus,
  IconPrev,
} from './icons'

export function FullPlayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { current, playing, toggle, next, prev, currentTime, duration, seek } = usePlayer()
  const { ids, pending, download, remove } = useDownloads()
  const [starred, setStarred] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [added, setAdded] = useState<string | null>(null)

  // Al cambiar de canción se resetea el estado de favorito (optimista local).
  useEffect(() => {
    setStarred(false)
    setAdded(null)
  }, [current?.id])

  if (!open || !current) return null

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  async function toggleStar() {
    if (!current) return
    const nextVal = !starred
    setStarred(nextVal)
    try {
      if (nextVal) await api.star(current.id)
      else await api.unstar(current.id)
    } catch {
      setStarred(!nextVal)
    }
  }

  async function openSheet() {
    setSheetOpen(true)
    try {
      setPlaylists(await api.getPlaylists())
    } catch {
      setPlaylists([])
    }
  }

  async function addTo(playlist: Playlist) {
    if (!current) return
    try {
      await api.addToPlaylist(playlist.id, current.id)
      setAdded(playlist.name)
      setTimeout(() => setSheetOpen(false), 700)
    } catch {
      setAdded(null)
    }
  }

  return (
    <div className="full-player">
      {current.coverArt && (
        <div
          className="fp-backdrop"
          style={{ backgroundImage: `url(${api.coverArtUrl(current.coverArt, 300)})` }}
        />
      )}

      <div className="fp-top">
        <button onClick={onClose} aria-label="Cerrar reproductor">
          <IconChevronDown size={26} />
        </button>
        <span className="label">Sonando ahora</span>
        <span style={{ width: 40 }} />
      </div>

      <div className="fp-art-wrap">
        <Artwork
          coverArt={current.coverArt}
          alt={current.album}
          size={600}
          className={`artwork${playing ? '' : ' paused'}`}
        />
      </div>

      <div className="fp-meta">
        <div className="txt">
          <h2>{current.title}</h2>
          <p>{current.artist}</p>
        </div>
        <button className={`icon-btn${starred ? ' starred' : ''}`} onClick={() => void toggleStar()} aria-label="Favorito">
          <IconHeart size={24} filled={starred} />
        </button>
        <button className="icon-btn" onClick={() => void openSheet()} aria-label="Agregar a playlist">
          <IconPlus size={24} />
        </button>
        <button
          className={`icon-btn${ids.has(current.id) ? ' downloaded' : ''}`}
          onClick={() =>
            void (ids.has(current.id) ? remove(current.id) : download(current))
          }
          disabled={pending.has(current.id)}
          aria-label={ids.has(current.id) ? 'Quitar descarga' : 'Descargar'}
        >
          {pending.has(current.id) ? (
            <span className="spin-inline" />
          ) : ids.has(current.id) ? (
            <IconDownloaded size={24} />
          ) : (
            <IconDownload size={24} />
          )}
        </button>
      </div>

      <div className="fp-progress">
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.5}
          value={currentTime}
          style={{ ['--fill' as string]: `${pct}%` }}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Progreso"
        />
      </div>
      <div className="fp-times">
        <span>{fmtTime(currentTime)}</span>
        <span>-{fmtTime(Math.max(0, duration - currentTime))}</span>
      </div>

      <div className="fp-controls">
        <button className="skip" onClick={prev} aria-label="Anterior">
          <IconPrev size={34} />
        </button>
        <button className="play-big" onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproducir'}>
          {playing ? <IconPause size={34} /> : <IconPlay size={34} />}
        </button>
        <button className="skip" onClick={next} aria-label="Siguiente">
          <IconNext size={34} />
        </button>
      </div>

      {sheetOpen && (
        <>
          <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} />
          <div className="sheet">
            <h3>{added ? `Agregada a “${added}” ✓` : 'Agregar a playlist'}</h3>
            {playlists.length === 0 && (
              <p className="empty-note">No tienes playlists todavía. Créalas en Biblioteca.</p>
            )}
            {playlists.map((pl) => (
              <button key={pl.id} className="row-item" onClick={() => void addTo(pl)}>
                <span className="thumb-fallback">
                  <IconPlus size={18} />
                </span>
                <span className="info">
                  <span className="name">{pl.name}</span>
                  <span className="sub">{pl.songCount} canciones</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
