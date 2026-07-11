import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../lib/api'
import { localAudioUrl } from '../lib/downloads'
import type { Song } from '../lib/types'

// Motor del reproductor: un único <audio> global, cola de reproducción,
// y Media Session para controles en lockscreen/audífonos.

export type RepeatMode = 'off' | 'all' | 'one'

interface PlayerState {
  queue: Song[]
  index: number
  current: Song | null
  playing: boolean
  currentTime: number
  duration: number
  /** Etiqueta de origen ("Tu biblioteca", nombre de playlist/álbum…). */
  source: string
  shuffle: boolean
  repeat: RepeatMode
  volume: number
  /** Reemplaza la cola y reproduce desde `startIndex`. */
  playQueue: (songs: Song[], startIndex?: number, source?: string) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  addToQueue: (song: Song) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  setVolume: (v: number) => void
  /** Salta a una posición concreta de la cola actual. */
  jumpTo: (index: number) => void
}

const PlayerContext = createContext<PlayerState | null>(null)

/** Índice siguiente respetando shuffle (evita repetir el actual si hay opciones). */
function pickNextIndex(i: number, len: number, shuffle: boolean): number {
  if (shuffle && len > 1) {
    let r = i
    while (r === i) r = Math.floor(Math.random() * len)
    return r
  }
  return i + 1
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [queue, setQueue] = useState<Song[]>([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [source, setSource] = useState('')
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('off')
  const [volume, setVolumeState] = useState(1)

  const current = index >= 0 && index < queue.length ? queue[index] : null

  // Crear el elemento <audio> una sola vez.
  if (audioRef.current === null && typeof window !== 'undefined') {
    audioRef.current = new Audio()
    audioRef.current.preload = 'auto'
  }

  const lastSongRef = useRef<Song | null>(null)
  // Auto-rescate (iOS PWA): a veces tras perder red o volver del modo avión
  // el audio queda clavado en 0:00 aunque el servidor responda. Si a los
  // segundos de dar play no hay avance, se reintenta con un stream fresco.
  const rescueRef = useRef<{ timer: number | null; tries: number }>({ timer: null, tries: 0 })

  const clearRescue = useCallback((resetTries = false) => {
    if (rescueRef.current.timer != null) {
      clearTimeout(rescueRef.current.timer)
      rescueRef.current.timer = null
    }
    if (resetTries) rescueRef.current.tries = 0
  }, [])

  const scheduleRescue = useCallback(() => {
    clearRescue()
    rescueRef.current.timer = window.setTimeout(() => {
      const audio = audioRef.current
      const song = lastSongRef.current
      if (!audio || !song) return
      const stuck = !audio.paused && audio.currentTime < 0.1
      if (!stuck || rescueRef.current.tries >= 2) return
      rescueRef.current.tries += 1
      // Preferir la copia local; si no hay, streaming fresco
      // (el parámetro extra evita cualquier caché/SW en mal estado).
      audio.src = localAudioUrl(song.id) ?? `${api.streamUrl(song.id)}&nc=${Date.now()}`
      audio.load()
      void audio.play()
      scheduleRescue()
    }, 4000)
  }, [clearRescue])

  // Refs para que el manejador `ended` lea siempre el modo actual.
  const repeatRef = useRef(repeat)
  repeatRef.current = repeat

  // Eventos del elemento audio.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = () => {
      setCurrentTime(audio.currentTime)
      // Ya avanza: el rescate pendiente no hace falta.
      if (audio.currentTime > 0.5 && rescueRef.current.timer != null) clearRescue(true)
    }
    const onError = () => scheduleRescue()
    const onDuration = () => setDuration(audio.duration || 0)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onEnded = () => {
      if (repeatRef.current === 'one') {
        audio.currentTime = 0
        void audio.play()
        return
      }
      nextRef.current()
    }
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('durationchange', onDuration)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('durationchange', onDuration)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
  }, [clearRescue, scheduleRescue])

  const loadAndPlay = useCallback(
    (song: Song) => {
      const audio = audioRef.current
      if (!audio) return
      lastSongRef.current = song
      clearRescue(true)
      // TODO SÍNCRONO dentro del gesto del usuario: iOS solo permite iniciar
      // audio así. La copia local (si existe) ya tiene URL preparada.
      audio.src = localAudioUrl(song.id) ?? api.streamUrl(song.id)
      void audio.play()
      scheduleRescue()
    },
    [clearRescue, scheduleRescue],
  )

  const playQueue = useCallback(
    (songs: Song[], startIndex = 0, src = '') => {
      if (songs.length === 0) return
      setQueue(songs)
      setIndex(startIndex)
      setSource(src)
      loadAndPlay(songs[startIndex])
    },
    [loadAndPlay],
  )

  const jumpTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= queue.length) return
      setIndex(i)
      loadAndPlay(queue[i])
    },
    [queue, loadAndPlay],
  )

  const next = useCallback(() => {
    const len = queue.length
    if (len === 0) return
    const ni = pickNextIndex(index, len, shuffle)
    if (ni >= len) {
      // Fin de la cola en orden normal.
      if (repeat === 'all') {
        setIndex(0)
        loadAndPlay(queue[0])
      } else {
        audioRef.current?.pause()
      }
      return
    }
    setIndex(ni)
    loadAndPlay(queue[ni])
  }, [index, queue, shuffle, repeat, loadAndPlay])

  const nextRef = useRef(next)
  nextRef.current = next

  const prev = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    // Convención estándar: si van más de 3s, reinicia la canción.
    if (audio.currentTime > 3 || index <= 0) {
      audio.currentTime = 0
      return
    }
    const pi = index - 1
    setIndex(pi)
    loadAndPlay(queue[pi])
  }, [index, queue, loadAndPlay])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (audio.paused) void audio.play()
    else audio.pause()
  }, [current])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (audio) audio.currentTime = seconds
  }, [])

  const addToQueue = useCallback((song: Song) => {
    setQueue((q) => [...q, song])
  }, [])

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), [])

  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    [],
  )

  // El volumen del elemento persiste aunque cambie el `src`.
  const setVolume = useCallback((v: number) => {
    const vv = Math.max(0, Math.min(1, v))
    setVolumeState(vv)
    if (audioRef.current) audioRef.current.volume = vv
  }, [])

  // Media Session: metadata + controles en pantalla de bloqueo.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !current) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: current.album,
      artwork: current.coverArt
        ? [
            { src: api.coverArtUrl(current.coverArt, 96), sizes: '96x96' },
            { src: api.coverArtUrl(current.coverArt, 256), sizes: '256x256' },
            { src: api.coverArtUrl(current.coverArt, 512), sizes: '512x512' },
          ]
        : [],
    })
    navigator.mediaSession.setActionHandler('play', () => void audioRef.current?.play())
    navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause())
    navigator.mediaSession.setActionHandler('previoustrack', prev)
    navigator.mediaSession.setActionHandler('nexttrack', next)
    navigator.mediaSession.setActionHandler('seekto', (e) => {
      if (e.seekTime != null) seek(e.seekTime)
    })
  }, [current, prev, next, seek])

  const value = useMemo(
    () => ({
      queue,
      index,
      current,
      playing,
      currentTime,
      duration,
      source,
      shuffle,
      repeat,
      volume,
      playQueue,
      toggle,
      next,
      prev,
      seek,
      addToQueue,
      toggleShuffle,
      cycleRepeat,
      setVolume,
      jumpTo,
    }),
    [
      queue,
      index,
      current,
      playing,
      currentTime,
      duration,
      source,
      shuffle,
      repeat,
      volume,
      playQueue,
      toggle,
      next,
      prev,
      seek,
      addToQueue,
      toggleShuffle,
      cycleRepeat,
      setVolume,
      jumpTo,
    ],
  )

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext)
  if (!ctx) throw new Error('usePlayer debe usarse dentro de <PlayerProvider>')
  return ctx
}
