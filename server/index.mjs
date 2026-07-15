import express from 'express'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import readline from 'node:readline'

// Backend mínimo: recibe una búsqueda, la baja con spotdl a la carpeta de
// música, y expone el estado para que el frontend haga polling. No hay
// autenticación propia: vive detrás de Tailscale (red privada de un solo
// usuario), igual que Navidrome.

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const MUSIC_DIR = process.env.MUSIC_DIR ?? '/mnt/c/Users/gmarinelly/documents/music'
const PORT = Number(process.env.SPOTDL_SERVER_PORT ?? 4600)
const JOB_TIMEOUT_MS = 3 * 60 * 1000 // spotdl puede tardar; 3 min es margen de sobra para una canción
const JOB_TTL_MS = 30 * 60 * 1000 // cuánto conservamos jobs terminados en memoria
// La búsqueda es vía YouTube Music (ytmusicapi), normalmente <2s. Se probó
// primero la búsqueda "gratis" de Spotify (spotapi) pero tardaba ~10-15s por
// consulta (login anónimo en cada llamada) y la API oficial de Spotify quedó
// descartada porque ahora exige cuenta Premium. La calidad de las etiquetas
// finales no se resiente: al descargar, spotdl igual resuelve la canción
// contra el catálogo de Spotify para el ID3 (ver spotdl_search.py).
const SEARCH_TIMEOUT_MS = 15 * 1000

// spotdl (y ytmusicapi, su dependencia) están instalados con pipx en su
// propio venv; reusamos ese mismo Python en vez de instalar nada aparte.
const SEARCH_PYTHON = process.env.SPOTDL_PYTHON ?? '/home/gmarinelly/.local/share/pipx/venvs/spotdl/bin/python'
const SEARCH_SCRIPT = path.join(__dirname, 'spotdl_search.py')

/** @type {Map<string, { id: string, query: string, status: 'downloading'|'done'|'error', message: string, createdAt: number }>} */
const jobs = new Map()

function cleanupOldJobs() {
  const cutoff = Date.now() - JOB_TTL_MS
  for (const [id, job] of jobs) {
    if (job.status !== 'downloading' && job.createdAt < cutoff) jobs.delete(id)
  }
}

/** Extrae un mensaje de error corto y legible de la salida cruda de spotdl. */
function summarizeError(output) {
  if (/LookupError|No results found|no songs were found/i.test(output)) {
    return 'No se encontró esa canción'
  }
  const lines = output.trim().split('\n').filter(Boolean)
  return lines.slice(-3).join(' ').slice(0, 200) || 'Error desconocido al descargar'
}

function runSpotdl(job) {
  const args = [
    'download',
    job.query,
    '--output',
    `${MUSIC_DIR}/{artists} - {title}.{output-ext}`,
    '--overwrite',
    'skip',
  ]
  const proc = spawn('spotdl', args, { cwd: MUSIC_DIR })
  let output = ''
  let timedOut = false

  const timer = setTimeout(() => {
    timedOut = true
    proc.kill('SIGKILL')
  }, JOB_TIMEOUT_MS)

  proc.stdout.on('data', (d) => { output += d.toString() })
  proc.stderr.on('data', (d) => { output += d.toString() })

  proc.on('error', (err) => {
    clearTimeout(timer)
    job.status = 'error'
    job.message = err.code === 'ENOENT' ? 'spotdl no está instalado en el servidor' : err.message
  })

  proc.on('close', (code) => {
    clearTimeout(timer)
    if (timedOut) {
      job.status = 'error'
      job.message = 'Se agotó el tiempo de descarga'
      return
    }
    // No confiamos solo en el código de salida (0 no siempre significa que el
    // archivo quedó escrito) — exigimos evidencia real en la salida de spotdl.
    const wroteFile = /Downloaded "|file already exists/i.test(output)
    if (code === 0 && wroteFile) {
      job.status = 'done'
      job.message = 'Listo'
    } else {
      job.status = 'error'
      job.message = summarizeError(output)
    }
  })
}

// Worker persistente de búsqueda (spotdl_search.py). El "login" anónimo de
// spotdl tarda ~20s; hacerlo una sola vez al arrancar (y reusar el proceso)
// es lo que hace que buscar se sienta instantáneo después del primer arranque.
let searchWorker = null

function startSearchWorker() {
  const proc = spawn(SEARCH_PYTHON, ['-u', SEARCH_SCRIPT])
  const pending = new Map()
  let ready = false
  let readyResolve
  const readyPromise = new Promise((resolve) => { readyResolve = resolve })

  const rl = readline.createInterface({ input: proc.stdout })
  rl.on('line', (line) => {
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (msg.ready) {
      ready = true
      readyResolve()
      return
    }
    const entry = pending.get(msg.id)
    if (!entry) return
    pending.delete(msg.id)
    clearTimeout(entry.timer)
    if (msg.ok) entry.resolve(msg.candidates)
    else entry.reject(new Error(msg.error || 'Error al buscar'))
  })

  let stderrTail = ''
  proc.stderr.on('data', (d) => { stderrTail = (stderrTail + d.toString()).slice(-500) })

  function teardown(err) {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(err)
    }
    pending.clear()
    if (searchWorker === worker) searchWorker = null
  }

  proc.on('error', (err) => {
    teardown(err.code === 'ENOENT' ? new Error('No se encontró Python de spotdl en el servidor') : err)
  })
  proc.on('close', () => {
    teardown(new Error(stderrTail.trim().slice(-300) || 'El buscador se cerró inesperadamente'))
  })

  const worker = { proc, pending, readyPromise, get ready() { return ready } }
  return worker
}

function getSearchWorker() {
  if (!searchWorker) searchWorker = startSearchWorker()
  return searchWorker
}

async function searchCandidates(query, limit = 8) {
  const worker = getSearchWorker()
  await worker.readyPromise
  const id = randomUUID()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.pending.delete(id)
      reject(new Error('La búsqueda tardó demasiado'))
    }, SEARCH_TIMEOUT_MS)
    worker.pending.set(id, { resolve, reject, timer })
    worker.proc.stdin.write(JSON.stringify({ id, query, limit }) + '\n')
  })
}

// Precalienta el worker al arrancar para que la primera búsqueda del usuario no espere el login anónimo.
getSearchWorker()

const app = express()
app.use(express.json())

app.post('/api/download', (req, res) => {
  const query = String(req.body?.query ?? '').trim()
  if (!query || query.length > 200) {
    res.status(400).json({ error: 'Búsqueda inválida' })
    return
  }
  cleanupOldJobs()
  const id = randomUUID()
  const job = { id, query, status: 'downloading', message: '', createdAt: Date.now() }
  jobs.set(id, job)
  runSpotdl(job)
  res.json({ id })
})

app.get('/api/search', async (req, res) => {
  const query = String(req.query.q ?? '').trim()
  if (!query || query.length > 200) {
    res.status(400).json({ error: 'Búsqueda inválida' })
    return
  }
  try {
    const candidates = await searchCandidates(query)
    res.json(candidates)
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error al buscar' })
  }
})

app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id)
  if (!job) {
    res.status(404).json({ error: 'No existe ese trabajo' })
    return
  }
  res.json(job)
})

app.listen(PORT, () => {
  console.log(`spotdl-server escuchando en :${PORT} (carpeta: ${MUSIC_DIR})`)
})
