import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { deleteSong, getDownloadedIds, loadOfflineIndex, saveSong } from '../lib/downloads'
import type { Song } from '../lib/types'

interface DownloadsState {
  /** IDs de canciones ya descargadas. */
  ids: Set<string>
  /** IDs descargándose ahora mismo. */
  pending: Set<string>
  download: (song: Song, source?: string) => Promise<void>
  downloadMany: (songs: Song[], source?: string) => Promise<void>
  remove: (id: string) => Promise<void>
}

const DownloadsContext = createContext<DownloadsState | null>(null)

export function DownloadsProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState<Set<string>>(new Set())

  useEffect(() => {
    void getDownloadedIds().then(setIds)
    // Índice de descargas en memoria (el audio se lee al reproducir).
    void loadOfflineIndex()
  }, [])

  const download = useCallback(async (song: Song, source?: string) => {
    setPending((p) => new Set(p).add(song.id))
    try {
      await saveSong(song, source)
      setIds((s) => new Set(s).add(song.id))
    } finally {
      setPending((p) => {
        const n = new Set(p)
        n.delete(song.id)
        return n
      })
    }
  }, [])

  const downloadMany = useCallback(
    async (songs: Song[], source?: string) => {
      // Secuencial a propósito: no saturar el servidor ni la memoria.
      for (const song of songs) {
        try {
          await download(song, source)
        } catch {
          // seguir con las demás si una falla
        }
      }
    },
    [download],
  )

  const remove = useCallback(async (id: string) => {
    await deleteSong(id)
    setIds((s) => {
      const n = new Set(s)
      n.delete(id)
      return n
    })
  }, [])

  const value = useMemo(
    () => ({ ids, pending, download, downloadMany, remove }),
    [ids, pending, download, downloadMany, remove],
  )

  return <DownloadsContext.Provider value={value}>{children}</DownloadsContext.Provider>
}

export function useDownloads(): DownloadsState {
  const ctx = useContext(DownloadsContext)
  if (!ctx) throw new Error('useDownloads debe usarse dentro de <DownloadsProvider>')
  return ctx
}
