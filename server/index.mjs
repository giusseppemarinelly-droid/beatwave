import express from 'express'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs/promises'
import readline from 'node:readline'

// Backend mínimo: recibe una búsqueda, la baja a la carpeta de música, y
// expone el estado para que el frontend haga polling. No hay autenticación
// propia: vive detrás de Tailscale (red privada de un solo usuario), igual
// que Navidrome.

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const MUSIC_DIR = process.env.MUSIC_DIR ?? '/mnt/c/Users/gmarinelly/documents/music'
const PORT = Number(process.env.SPOTDL_SERVER_PORT ?? 4600)
const JOB_TIMEOUT_MS = 3 * 60 * 1000 // margen de sobra para una canción
const JOB_TTL_MS = 30 * 60 * 1000 // cuánto conservamos jobs terminados en memoria
// La búsqueda es vía YouTube Music (ytmusicapi), normalmente <2s. Se probó
// primero la búsqueda "gratis" de Spotify (spotapi) pero tardaba ~10-15s por
// consulta (login anónimo en cada llamada) y la API oficial de Spotify quedó
// descartada porque ahora exige cuenta Premium.
const SEARCH_TIMEOUT_MS = 15 * 1000

// La descarga usaba `spotdl download` (que internamente re-resuelve la
// canción contra el catálogo de Spotify para armar el ID3). Ese paso de
// "matchear contra Spotify" empezó a tardar 70-100+s por canción (antes
// ~10-15s; Spotify parece estar restringiendo más su API anónima con el
// tiempo). Como ya tenemos metadata limpia de YouTube Music desde la
// búsqueda, la descarga ahora baja el audio con yt-dlp directo (~5-10s) y
// escribe título/artista/álbum/carátula con ffmpeg (-c copy, sin recodificar
// — ~0.2s). Se pierden datos que solo vienen del catálogo de Spotify (sello
// discográfico, año exacto), pero el resto queda igual de bien. Verificado
// de punta a punta: ~11-15s totales por canción vs 70-100s+ antes.
const YTDLP = process.env.SPOTDL_YTDLP ?? '/home/gmarinelly/.local/share/pipx/venvs/spotdl/bin/yt-dlp'
const FFMPEG = process.env.SPOTDL_FFMPEG ?? 'ffmpeg'

// spotdl (y ytmusicapi, su dependencia) están instalados con pipx en su
// propio venv; reusamos ese mismo Python en vez de instalar nada aparte.
const SEARCH_PYTHON = process.env.SPOTDL_PYTHON ?? '/home/gmarinelly/.local/share/pipx/venvs/spotdl/bin/python'
const SEARCH_SCRIPT = path.join(__dirname, 'spotdl_search.py')

/** Caracteres inválidos en NTFS (la música vive en /mnt/c, disco de Windows). */
function sanitizeFilenamePart(s) {
  return String(s ?? '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .replace(/[.\s]+$/, '')
    .slice(0, 120)
}

/** @type {Map<string, { id: string, query: string, status: 'downloading'|'done'|'error', message: string, createdAt: number }>} */
const jobs = new Map()

function cleanupOldJobs() {
  const cutoff = Date.now() - JOB_TTL_MS
  for (const [id, job] of jobs) {
    if (job.status !== 'downloading' && job.createdAt < cutoff) jobs.delete(id)
  }
}

/** Corre un proceso y devuelve {code, output} — junta stdout+stderr para diagnosticar errores. */
function run(cmd, args, opts) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, opts)
    let output = ''
    proc.stdout?.on('data', (d) => { output += d.toString() })
    proc.stderr?.on('data', (d) => { output += d.toString() })
    proc.on('error', (err) => {
      reject(err.code === 'ENOENT' ? new Error(`No se encontró el ejecutable: ${cmd}`) : err)
    })
    proc.on('close', (code) => resolve({ code, output }))
  })
}

/** Extrae un mensaje de error corto y legible de la salida cruda de yt-dlp/ffmpeg. */
function summarizeError(output) {
  if (/Video unavailable|content isn't available|Private video/i.test(output)) {
    return 'Ese video ya no está disponible'
  }
  const lines = output.trim().split('\n').filter(Boolean)
  return lines.slice(-3).join(' ').slice(0, 200) || 'Error desconocido al descargar'
}

/**
 * Descarga el audio con yt-dlp y escribe título/artista/álbum/carátula con
 * ffmpeg (-c copy, sin recodificar). Reemplaza a `spotdl download`, que
 * volvía a resolver la canción contra Spotify y eso pasó de tardar ~10-15s a
 * 70-100+s por canción.
 */
async function runFastDownload(job, meta) {
  const filename = `${sanitizeFilenamePart(meta.artists) || 'Desconocido'} - ${sanitizeFilenamePart(meta.title) || 'Sin título'}.mp3`
  const finalPath = path.join(MUSIC_DIR, filename)

  const timer = setTimeout(() => proc?.kill?.('SIGKILL'), JOB_TIMEOUT_MS)
  let proc
  const tmpBase = path.join(os.tmpdir(), randomUUID())
  const tmpAudio = `${tmpBase}.mp3`
  const tmpCover = `${tmpBase}.jpg`

  try {
    if (await fs.access(finalPath).then(() => true, () => false)) {
      job.status = 'done'
      job.message = 'Ya existe'
      return
    }

    const ytArgs = ['-x', '--audio-format', 'mp3', '--audio-quality', '128K', '-o', tmpAudio, meta.url]
    const ytResult = await run(YTDLP, ytArgs, { cwd: os.tmpdir() })
    if (ytResult.code !== 0 || !(await fs.access(tmpAudio).then(() => true, () => false))) {
      job.status = 'error'
      job.message = summarizeError(ytResult.output)
      return
    }

    let haveCover = false
    if (meta.cover) {
      try {
        const res = await fetch(meta.cover)
        if (res.ok) {
          await fs.writeFile(tmpCover, Buffer.from(await res.arrayBuffer()))
          haveCover = true
        }
      } catch {
        // sin carátula no es motivo para fallar la descarga
      }
    }

    const ffArgs = haveCover
      ? [
          '-y', '-i', tmpAudio, '-i', tmpCover,
          '-map', '0:a', '-map', '1:0', '-c', 'copy', '-id3v2_version', '3',
          '-metadata', `title=${meta.title}`, '-metadata', `artist=${meta.artists}`, '-metadata', `album=${meta.album ?? ''}`,
          '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)',
          finalPath,
        ]
      : [
          '-y', '-i', tmpAudio,
          '-c', 'copy', '-id3v2_version', '3',
          '-metadata', `title=${meta.title}`, '-metadata', `artist=${meta.artists}`, '-metadata', `album=${meta.album ?? ''}`,
          finalPath,
        ]
    const ffResult = await run(FFMPEG, ffArgs, { cwd: os.tmpdir() })
    const stat = await fs.stat(finalPath).catch(() => null)
    if (ffResult.code === 0 && stat && stat.size > 1000) {
      job.status = 'done'
      job.message = 'Listo'
    } else {
      job.status = 'error'
      job.message = summarizeError(ffResult.output)
    }
  } catch (err) {
    job.status = 'error'
    job.message = err instanceof Error ? err.message : 'Error inesperado al descargar'
  } finally {
    clearTimeout(timer)
    await Promise.all([fs.rm(tmpAudio, { force: true }), fs.rm(tmpCover, { force: true })])
  }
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
  const url = String(req.body?.url ?? '').trim()
  const title = String(req.body?.title ?? '').trim()
  const artists = String(req.body?.artists ?? '').trim()
  const album = String(req.body?.album ?? '').trim()
  const cover = req.body?.cover ? String(req.body.cover) : null
  if (!url || !title || !artists || url.length > 500 || title.length > 200 || artists.length > 200) {
    res.status(400).json({ error: 'Datos de descarga inválidos' })
    return
  }
  cleanupOldJobs()
  const id = randomUUID()
  const job = { id, query: url, status: 'downloading', message: '', createdAt: Date.now() }
  jobs.set(id, job)
  runFastDownload(job, { url, title, artists, album, cover })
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
