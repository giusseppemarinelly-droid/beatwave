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
import { getBlob } from '../lib/downloads'
import type { Song } from '../lib/types'

// Motor del reproductor: un único <audio> global, cola de reproducción,
// y Media Session para controles en lockscreen/audífonos.

interface PlayerState {
  queue: Song[]
  index: number
  current: Song | null
  playing: boolean
  currentTime: number
  duration: number
  /** Reemplaza la cola y reproduce desde `startIndex`. */
  playQueue: (songs: Song[], startIndex?: number) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  addToQueue: (song: Song) => void
}

const PlayerContext = createContext<PlayerState | null>(null)

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [queue, setQueue] = useState<Song[]>([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const current = index >= 0 && index < queue.length ? queue[index] : null

  // Crear el elemento <audio> una sola vez.
  if (audioRef.current === null && typeof window !== 'undefined') {
    audioRef.current = new Audio()
    audioRef.current.preload = 'auto'
  }

  // Eventos del elemento audio.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = () => setCurrentTime(audio.currentTime)
    const onDuration = () => setDuration(audio.duration || 0)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onEnded = () => nextRef.current()
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('durationchange', onDuration)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('durationchange', onDuration)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
    }
  }, [])

  const objectUrlRef = useRef<string | null>(null)

  const loadAndPlay = useCallback((song: Song) => {
    const audio = audioRef.current
    if (!audio) return
    // Liberar el object URL anterior para no fugar memoria.
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
    // Si está descargada, reproducir desde el teléfono (funciona sin internet).
    void getBlob(song.id)
      .then((blob) => {
        if (blob) {
          objectUrlRef.current = URL.createObjectURL(blob)
          audio.src = objectUrlRef.current
        } else {
          audio.src = api.streamUrl(song.id)
        }
        return audio.play()
      })
      .catch(() => {
        audio.src = api.streamUrl(song.id)
        void audio.play()
      })
  }, [])

  const playQueue = useCallback(
    (songs: Song[], startIndex = 0) => {
      if (songs.length === 0) return
      setQueue(songs)
      setIndex(startIndex)
      loadAndPlay(songs[startIndex])
    },
    [loadAndPlay],
  )

  const next = useCallback(() => {
    setIndex((i) => {
      const ni = i + 1
      if (ni >= queue.length) {
        audioRef.current?.pause()
        return i
      }
      loadAndPlay(queue[ni])
      return ni
    })
  }, [queue, loadAndPlay])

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
      playQueue,
      toggle,
      next,
      prev,
      seek,
      addToQueue,
    }),
    [queue, index, current, playing, currentTime, duration, playQueue, toggle, next, prev, seek, addToQueue],
  )

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

export function usePlayer(): PlayerState {
  const ctx = useContext(PlayerContext)
  if (!ctx) throw new Error('usePlayer debe usarse dentro de <PlayerProvider>')
  return ctx
}
