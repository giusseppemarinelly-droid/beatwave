// Cliente del backend de descargas (server/index.mjs), que envuelve spotdl.

export interface DownloadJob {
  id: string
  query: string
  status: 'downloading' | 'done' | 'error'
  message: string
}

export interface TrackCandidate {
  id: string
  title: string
  artists: string
  album: string
  durationMs: number
  cover: string | null
  url: string
}

/** Busca en YouTube Music (sin descargar) y devuelve varios candidatos para elegir. */
export async function searchCandidates(query: string): Promise<TrackCandidate[]> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? 'No se pudo buscar')
  }
  return res.json() as Promise<TrackCandidate[]>
}

/** Pide al backend que baje un candidato elegido a la carpeta de música. */
export async function requestDownload(candidate: TrackCandidate): Promise<{ id: string }> {
  const res = await fetch('/api/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: candidate.url,
      title: candidate.title,
      artists: candidate.artists,
      album: candidate.album,
      cover: candidate.cover,
    }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? 'No se pudo iniciar la descarga')
  }
  return res.json() as Promise<{ id: string }>
}

export async function getJob(id: string): Promise<DownloadJob> {
  const res = await fetch(`/api/jobs/${id}`)
  if (!res.ok) throw new Error('No se pudo consultar el estado de la descarga')
  return res.json() as Promise<DownloadJob>
}

/** Hace polling de un job hasta que termina (done/error) o se acaba el tiempo. */
export async function waitForJob(id: string, { intervalMs = 1500, timeoutMs = 3 * 60 * 1000 } = {}): Promise<DownloadJob> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const job = await getJob(id)
    if (job.status !== 'downloading') return job
    if (Date.now() > deadline) throw new Error('Se agotó el tiempo esperando la descarga')
    await new Promise((r) => setTimeout(r, intervalMs))
  }
}
