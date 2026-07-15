import type { Song } from '../lib/types'
import { useDownloads } from '../state/DownloadsContext'
import { IconDownload, IconDownloaded } from './icons'

/** Botón "Descargar" para álbumes y playlists completos. */
export function DownloadAllButton({ songs, source }: { songs: Song[]; source?: string }) {
  const { ids, pending, downloadMany } = useDownloads()
  if (songs.length === 0) return null

  const remaining = songs.filter((s) => !ids.has(s.id))
  const busy = songs.some((s) => pending.has(s.id))
  const done = remaining.length === 0

  if (done) {
    return (
      <button className="btn-glass done" disabled>
        <IconDownloaded size={20} />
        Guardado
      </button>
    )
  }

  return (
    <button className="btn-glass" onClick={() => void downloadMany(remaining, source)} disabled={busy}>
      {busy ? <span className="spin-inline" /> : <IconDownload size={20} />}
      {busy ? `${songs.length - remaining.length}/${songs.length}` : 'Descargar'}
    </button>
  )
}
