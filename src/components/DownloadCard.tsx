import { useState } from 'react'
import { api } from '../lib/api'
import { requestDownload, searchCandidates, waitForJob, type SpotifyCandidate } from '../lib/spotdl'
import { fmtTime } from '../lib/format'
import { IconDownload, IconNote } from './icons'

type State =
  | { phase: 'idle' }
  | { phase: 'searching' }
  | { phase: 'picking'; candidates: SpotifyCandidate[] }
  | { phase: 'working'; label: string }
  | { phase: 'done'; title: string }
  | { phase: 'error'; message: string }

/** Tarjeta de "buscar y descargar de internet" con spotdl, para la pantalla Buscar. */
export function DownloadCard({ query, onDownloaded }: { query: string; onDownloaded: () => void }) {
  const [state, setState] = useState<State>({ phase: 'idle' })

  async function search() {
    setState({ phase: 'searching' })
    try {
      const candidates = await searchCandidates(query)
      if (candidates.length === 0) {
        setState({ phase: 'error', message: 'No se encontró nada en Spotify para esa búsqueda' })
        return
      }
      setState({ phase: 'picking', candidates })
    } catch (e) {
      setState({ phase: 'error', message: e instanceof Error ? e.message : 'Error al buscar' })
    }
  }

  async function pick(candidate: SpotifyCandidate) {
    setState({ phase: 'working', label: 'Descargando…' })
    try {
      const { id } = await requestDownload(candidate.url)
      const job = await waitForJob(id)
      if (job.status === 'error') {
        setState({ phase: 'error', message: job.message })
        return
      }
      setState({ phase: 'working', label: 'Actualizando biblioteca…' })
      await api.startScan()
      const deadline = Date.now() + 20_000
      while (Date.now() < deadline && (await api.isScanning().catch(() => false))) {
        await new Promise((r) => setTimeout(r, 1000))
      }
      setState({ phase: 'done', title: `${candidate.title} — ${candidate.artists}` })
      onDownloaded()
    } catch (e) {
      setState({ phase: 'error', message: e instanceof Error ? e.message : 'Error inesperado' })
    }
  }

  if (state.phase === 'done') {
    return <p className="download-card done">Agregada a tu biblioteca: “{state.title}”</p>
  }

  if (state.phase === 'picking') {
    return (
      <div className="download-card picking">
        <p className="download-card-text">Elegí la versión correcta:</p>
        <div className="glass-list">
          {state.candidates.map((c) => (
            <button key={c.id} className="glass-row" onClick={() => void pick(c)}>
              {c.cover ? (
                <img className="art" src={c.cover} alt="" loading="lazy" />
              ) : (
                <span className="art-fallback"><IconNote size={20} /></span>
              )}
              <span className="info">
                <span className="name">{c.title}</span>
                <span className="sub">{c.artists} · {c.album} · {fmtTime(c.durationMs / 1000)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  const working = state.phase === 'searching' || state.phase === 'working'

  return (
    <div className="download-card">
      <p className="download-card-text">
        {state.phase === 'error'
          ? state.message
          : state.phase === 'working'
            ? state.label
            : state.phase === 'searching'
              ? 'Buscando en Spotify… puede tardar unos segundos.'
              : '¿No está en tu biblioteca? Buscala en internet y descargala con spotdl.'}
      </p>
      <button className="btn-primary download-card-btn" onClick={() => void search()} disabled={working}>
        {working ? <span className="spin-inline" /> : <IconDownload size={18} />}
        {state.phase === 'searching' ? 'Buscando…' : state.phase === 'working' ? state.label : state.phase === 'error' ? 'Reintentar' : 'Buscar en internet'}
      </button>
    </div>
  )
}
