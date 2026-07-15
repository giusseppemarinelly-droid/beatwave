import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { fmtTime } from '../lib/format'
import type { Playlist } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { usePlayer } from '../state/PlayerContext'
import { Artwork } from './Artwork'
import { Sheet } from './Sheet'
import {
  IconChevronDown,
  IconDownload,
  IconDownloaded,
  IconHeart,
  IconLyrics,
  IconMore,
  IconNext,
  IconNote,
  IconPause,
  IconPlay,
  IconPlus,
  IconPrev,
  IconQueue,
  IconRepeat,
  IconShuffle,
  IconVolume,
  IconVolumeMute,
} from './icons'

type SheetKind = 'more' | 'queue' | 'lyrics' | 'playlist' | null

export function FullPlayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    current, playing, toggle, next, prev, currentTime, duration, seek,
    source, shuffle, repeat, volume, toggleShuffle, cycleRepeat, setVolume,
    queue, index, jumpTo,
  } = usePlayer()
  const { ids, pending, download, remove } = useDownloads()
  const [starred, setStarred] = useState(false)
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [added, setAdded] = useState<string | null>(null)
  const [lyrics, setLyrics] = useState<string | null>(null)
  const [lyricsLoading, setLyricsLoading] = useState(false)

  // Al cambiar de canción se resetea el estado local.
  useEffect(() => {
    setStarred(false)
    setAdded(null)
    setLyrics(null)
  }, [current?.id])

  if (!open || !current) return null

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0
  const isDownloaded = ids.has(current.id)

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

  async function openPlaylists() {
    setSheet('playlist')
    setAdded(null)
    try {
      setPlaylists(await api.getPlaylists())
    } catch {
      setPlaylists([])
    }
  }

  async function addTo(pl: Playlist) {
    if (!current) return
    try {
      await api.addToPlaylist(pl.id, current.id)
      setAdded(pl.name)
      setTimeout(() => setSheet(null), 700)
    } catch {
      setAdded(null)
    }
  }

  async function openLyrics() {
    if (!current) return
    setSheet('lyrics')
    if (lyrics !== null) return
    setLyricsLoading(true)
    const text = await api.getLyrics(current.artist, current.title)
    setLyrics(text)
    setLyricsLoading(false)
  }

  return (
    <div className="full-player">
      {current.coverArt && (
        <div
          className="fp-backdrop"
          style={{ backgroundImage: `url(${api.coverArtUrl(current.coverArt, 300)})` }}
        />
      )}
      <div className="fp-scrim" />

      <div className="fp-top">
        <button onClick={onClose} aria-label="Cerrar reproductor">
          <IconChevronDown size={26} />
        </button>
        <div className="fp-source">
          <span className="cap">Reproduciendo de</span>
          <span className="name">{source || 'Tu biblioteca'}</span>
        </div>
        <button onClick={() => setSheet('more')} aria-label="Más opciones">
          <IconMore size={24} />
        </button>
      </div>

      <div className="fp-art-wrap">
        <div className="fp-art">
          <div className="fp-halo" />
          <Artwork
            coverArt={current.coverArt}
            alt={current.album}
            size={600}
            className={`artwork${playing ? '' : ' paused'}`}
          />
        </div>
      </div>

      <div className="fp-meta">
        <div className="txt">
          <h2>{current.title}</h2>
          <p>{current.artist}</p>
        </div>
        <button className={`fp-heart${starred ? ' on' : ''}`} onClick={() => void toggleStar()} aria-label="Favorito">
          <IconHeart size={26} filled={starred} />
        </button>
      </div>

      <input
        className="fp-range"
        type="range"
        min={0}
        max={duration || 1}
        step={0.5}
        value={currentTime}
        style={{ ['--fill' as string]: `${pct}%` }}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="Progreso"
      />
      <div className="fp-times">
        <span>{fmtTime(currentTime)}</span>
        <span>{fmtTime(duration)}</span>
      </div>

      <div className="fp-controls">
        <button className={`fp-mode${shuffle ? ' on' : ''}`} onClick={toggleShuffle} aria-label="Aleatorio">
          <IconShuffle size={22} />
        </button>
        <div className="fp-center">
          <button className="fp-skip" onClick={prev} aria-label="Anterior">
            <IconPrev size={34} />
          </button>
          <button className="fp-play" onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproducir'}>
            {playing ? <IconPause size={34} /> : <IconPlay size={34} />}
          </button>
          <button className="fp-skip" onClick={next} aria-label="Siguiente">
            <IconNext size={34} />
          </button>
        </div>
        <button className={`fp-mode${repeat !== 'off' ? ' on' : ''}`} onClick={cycleRepeat} aria-label="Repetir">
          <IconRepeat size={22} one={repeat === 'one'} />
        </button>
      </div>

      <div className="fp-volume">
        <IconVolumeMute size={18} />
        <input
          className="fp-range"
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={volume}
          style={{ ['--fill' as string]: `${volume * 100}%` }}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volumen"
        />
        <IconVolume size={18} />
      </div>

      <div className="fp-footer">
        <button onClick={() => void openLyrics()}>
          <IconLyrics size={20} /> Letra
        </button>
        <button onClick={() => setSheet('queue')}>
          <IconQueue size={20} /> A continuación
        </button>
      </div>

      {/* ---- hoja: más opciones ---- */}
      <Sheet open={sheet === 'more'} onClose={() => setSheet(null)} title="Opciones">
        <button
          className="sheet-item"
          onClick={() => void (isDownloaded ? remove(current.id) : download(current, source))}
          disabled={pending.has(current.id)}
        >
          <span className="ico">
            {pending.has(current.id) ? <span className="spin-inline" /> : isDownloaded ? <IconDownloaded size={20} /> : <IconDownload size={20} />}
          </span>
          {isDownloaded ? 'Quitar descarga' : 'Descargar'}
        </button>
        <button className="sheet-item" onClick={() => void openPlaylists()}>
          <span className="ico"><IconPlus size={20} /></span>
          Agregar a playlist
        </button>
      </Sheet>

      {/* ---- hoja: agregar a playlist ---- */}
      <Sheet open={sheet === 'playlist'} onClose={() => setSheet(null)} title={added ? `Agregada a “${added}” ✓` : 'Agregar a playlist'}>
        {playlists.length === 0 && (
          <p className="empty-note">No tienes playlists todavía. Créalas en Biblioteca.</p>
        )}
        {playlists.map((pl) => (
          <button key={pl.id} className="sheet-item" onClick={() => void addTo(pl)}>
            <span className="ico"><IconNote size={18} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600 }}>{pl.name}</span>
              <span style={{ display: 'block', fontSize: 13, color: 'var(--outline)' }}>{pl.songCount} canciones</span>
            </span>
          </button>
        ))}
      </Sheet>

      {/* ---- hoja: cola ---- */}
      <Sheet open={sheet === 'queue'} onClose={() => setSheet(null)} title="A continuación">
        {queue.length === 0 && <p className="empty-note">La cola está vacía.</p>}
        {queue.map((s, i) => (
          <button
            key={`${s.id}-${i}`}
            className={`queue-row${i === index ? ' now' : ''}`}
            onClick={() => { jumpTo(i); setSheet(null) }}
          >
            {s.coverArt ? (
              <img className="q-thumb" src={api.coverArtUrl(s.coverArt, 96)} alt="" loading="lazy" />
            ) : (
              <span className="q-thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--outline)' }}><IconNote size={16} /></span>
            )}
            <span className="info">
              <span className="title">{s.title}</span>
              <span className="sub">{s.artist}</span>
            </span>
            {i === index && <IconVolume size={16} />}
          </button>
        ))}
      </Sheet>

      {/* ---- hoja: letra ---- */}
      <Sheet open={sheet === 'lyrics'} onClose={() => setSheet(null)} title="Letra">
        {lyricsLoading ? (
          <div className="spinner" />
        ) : lyrics ? (
          <div className="lyrics-body">{lyrics}</div>
        ) : (
          <p className="empty-note">No hay letra disponible para esta canción.</p>
        )}
      </Sheet>
    </div>
  )
}
