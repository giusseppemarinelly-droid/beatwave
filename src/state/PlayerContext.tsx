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
import { diag } from '../lib/diag'
import { getAudioDataUrl, isDownloaded, localAudioUrl } from '../lib/downloads'
import { setUpdateGuard } from '../lib/sw-update'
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
  /** Estado interno del audio, para el diagnóstico en Ajustes. */
  getDiagnostics: () => [string, string][]
}

const PlayerContext = createContext<PlayerState | null>(null)

/** WAV de silencio (8 muestras). Solo sirve para desbloquear el audio en iOS. */
const SILENT_WAV =
  'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA'

const MEDIA_ERR = ['—', 'abortado', 'red', 'no se pudo decodificar', 'formato no soportado']

/** play() dejando anotado el resultado. Un rechazo aquí es LA pista en iOS. */
function play(audio: HTMLAudioElement): void {
  void audio
    .play()
    .then(() => {
      diag.play = 'ok'
    })
    .catch((e: DOMException) => {
      // NotAllowedError = iOS bloqueó el audio por estar fuera de un gesto.
      diag.play = `FALLÓ: ${e?.name}`
    })
}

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

  // Desbloqueo del audio en iOS. Un <audio> recién creado solo puede empezar a
  // sonar si play() ocurre DENTRO de un gesto del usuario; una vez que eso pasa
  // una sola vez, iOS ya permite plays programáticos (cambio de pista, rescate,
  // o audio local que hubo que leer de IndexedDB).
  // Sin esto, al abrir la app en frío y sin conexión la primera canción se
  // quedaba clavada en 0:00: su data: URL todavía no estaba en memoria, se
  // asignaba dentro de un .then() (ya fuera del gesto) e iOS lo bloqueaba.
  const unlockedRef = useRef(false)

  useEffect(() => {
    const unlock = () => {
      const audio = audioRef.current
      if (!audio || unlockedRef.current) return
      unlockedRef.current = true
      if (audio.src) return // ya hay algo cargado: no lo pisemos
      audio.src = SILENT_WAV
      void audio
        .play()
        .then(() => {
          diag.unlock = 'ok'
          audio.pause()
        })
        .catch((e: DOMException) => {
          // AbortError = loadAndPlay ya puso la canción real encima. El gesto
          // igual se consumió, así que el elemento queda desbloqueado.
          diag.unlock = e?.name === 'AbortError' ? 'ok (lo pisó la canción)' : `FALLÓ: ${e?.name}`
        })
    }
    const opts = { capture: true, passive: true } as const
    document.addEventListener('pointerdown', unlock, opts)
    document.addEventListener('touchend', unlock, opts)
    return () => {
      document.removeEventListener('pointerdown', unlock, opts)
      document.removeEventListener('touchend', unlock, opts)
    }
  }, [])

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
      // Antes exigía `!audio.paused`, pensado solo para "está sonando pero no
      // avanza" (buffering trabado). Pero si audio.play() directamente
      // rechaza la promesa (p. ej. el play() quedó fuera de la ventana de
      // gesto de iOS porque hubo que esperar una lectura async a IndexedDB),
      // el audio queda en pausa para siempre y con `!audio.paused` este
      // rescate nunca se disparaba — la canción se quedaba clavada en 0:00
      // sin reintentar. Ahora también cubre ese caso.
      const stuck = audio.currentTime < 0.1
      if (!stuck || rescueRef.current.tries >= 2) return
      rescueRef.current.tries += 1
      diag.rescues += 1
      const cached = localAudioUrl(song.id)
      if (cached) {
        // Ya la teníamos en memoria y aun así se atascó: reintentar la MISMA
        // copia local. Nunca "saltar" a streaming solo porque el rescate se
        // disparó — eso es justo lo que dejaba el audio colgado sin VPN
        // cuando la canción SÍ estaba descargada, solo que su conversión a
        // data: URL tardó un poco más de los 4s del temporizador.
        audio.src = cached
        audio.load()
        void audio.play()
        scheduleRescue()
        return
      }
      // No está en memoria todavía: preguntarle a IndexedDB de verdad (fuente
      // autoritativa) antes de resignarnos a streaming.
      void getAudioDataUrl(song.id).then((url) => {
        if (lastSongRef.current !== song) return
        audio.src = url ?? `${api.streamUrl(song.id)}&nc=${Date.now()}`
        audio.load()
        void audio.play()
        scheduleRescue()
      })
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
    const onError = () => {
      diag.error = MEDIA_ERR[audio.error?.code ?? 0] ?? '—'
      scheduleRescue()
    }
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
      // SÍNCRONO dentro del gesto del usuario: iOS solo permite iniciar audio
      // así. Si la data: URL local ya está en memoria, se usa al instante.
      const local = localAudioUrl(song.id)
      if (local) {
        diag.source = 'copia local (en memoria)'
        audio.src = local
        play(audio)
        scheduleRescue()
      } else {
        // No está en memoria: preguntarle a IndexedDB DE VERDAD antes de
        // decidir. Antes esto solo miraba `isDownloaded()` (un Set en memoria
        // que se llena de forma asíncrona al abrir la app) y, si aún no había
        // terminado de cargar, mandaba a streaming una canción que en
        // realidad SÍ estaba descargada — por eso solo sonaba con VPN.
        // getAudioDataUrl consulta IndexedDB directamente, así que es la
        // fuente de verdad real (no puede dar falso negativo).
        diag.source = 'comprobando IndexedDB…'
        void getAudioDataUrl(song.id)
          .then((url) => {
            if (lastSongRef.current !== song) return // el usuario ya cambió de canción
            if (url) {
              diag.source = 'copia local (leída de IndexedDB)'
              audio.src = url
            } else {
              diag.source = 'streaming (servidor)'
              audio.src = api.streamUrl(song.id)
            }
            play(audio)
            scheduleRescue()
          })
          .catch((e: Error) => {
            diag.error = `IndexedDB: ${e?.name ?? e}`
            if (lastSongRef.current === song) {
              diag.source = 'streaming (servidor, tras error de IndexedDB)'
              audio.src = api.streamUrl(song.id)
              play(audio)
              scheduleRescue()
            }
          })
      }
    },
    [clearRescue, scheduleRescue],
  )

  // No recargar la app para actualizarla mientras suena música.
  useEffect(() => {
    setUpdateGuard(() => !!audioRef.current && !audioRef.current.paused)
  }, [])

  const getDiagnostics = useCallback((): [string, string][] => {
    const a = audioRef.current
    const src = a?.src ?? ''
    return [
      ['Desbloqueo iOS', diag.unlock],
      ['Último play()', diag.play],
      ['Fuente', diag.source],
      [
        'src cargada',
        src === SILENT_WAV
          ? 'ninguna (solo el silencio)'
          : src.startsWith('data:')
            ? 'local (data:)'
            : src
              ? 'servidor (http)'
              : 'ninguna',
      ],
      ['Error de audio', diag.error],
      ['readyState', String(a?.readyState ?? '—')],
      ['Tiempo', a ? `${a.currentTime.toFixed(1)}s / ${(a.duration || 0).toFixed(1)}s` : '—'],
      ['Reintentos', String(diag.rescues)],
      ['Conexión', navigator.onLine ? 'online' : 'offline'],
    ]
  }, [])

  // Deja lista en memoria la pista actual y la siguiente (si están descargadas)
  // para que el cambio de pista sea inmediato. Las demás se leen bajo demanda.
  useEffect(() => {
    if (index < 0) return
    for (const song of [queue[index], queue[index + 1]]) {
      if (song && isDownloaded(song.id) && !localAudioUrl(song.id)) void getAudioDataUrl(song.id)
    }
  }, [queue, index])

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
    else {
      audio.pause()
      // Pausa a propósito del usuario: que el rescate no la reinterprete
      // como "se quedó trabada" y fuerce el play() de vuelta.
      clearRescue()
    }
  }, [current, clearRescue])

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
      getDiagnostics,
    }),
    [
      getDiagnostics,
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
