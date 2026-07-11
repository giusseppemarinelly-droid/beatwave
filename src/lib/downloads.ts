import { api } from './api'
import type { Song } from './types'

// Almacén de descargas offline en IndexedDB.
// Dos stores: 'meta' (info de la canción, ligero) y 'blobs' (el audio).
// Separados para poder listar descargas sin cargar los audios a memoria.

const DB_NAME = 'beatwave-downloads'
const META = 'meta'
const BLOBS = 'blobs'

export interface DownloadEntry {
  song: Song
  savedAt: number
  size: number
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
      if (!db.objectStoreNames.contains(BLOBS)) db.createObjectStore(BLOBS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function reqDone<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

/**
 * Pide a iOS/navegador que NO borre nuestros datos si escasea el espacio.
 * Clave para que las descargas sobrevivan en iPhone.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist()
  } catch {
    /* algunos navegadores lo bloquean; no es fatal */
  }
  return false
}

// --- Audio local servido vía Service Worker (Cache Storage) ---
// iOS NO reproduce blob: URLs en la PWA instalada (llega a "playing" pero el
// reloj nunca arranca de 0:00 — bug de WebKit). En cambio SÍ reproduce URLs
// same-origin servidas por el SW con soporte de range requests. Por eso el
// audio descargado se copia a Cache Storage y <audio> usa /offline-audio/:id.
// IndexedDB sigue siendo la fuente de verdad (persistencia).
const AUDIO_CACHE = 'beatwave-audio'
const offlineIds = new Set<string>()

function audioPath(id: string): string {
  return `/offline-audio/${id}`
}

/** iOS se niega a reproducir audio sin un Content-Type de audio explícito. */
function asAudioBlob(blob: Blob): Blob {
  return blob.type.startsWith('audio/') ? blob : new Blob([blob], { type: 'audio/mpeg' })
}

function audioResponse(blob: Blob): Response {
  return new Response(blob, {
    headers: {
      'Content-Type': blob.type || 'audio/mpeg',
      'Content-Length': String(blob.size),
    },
  })
}

/** Copia las descargas de IndexedDB a Cache Storage. Llamar al iniciar la app. */
export async function primeBlobUrls(): Promise<void> {
  const db = await openDb()
  const store = db.transaction(BLOBS, 'readonly').objectStore(BLOBS)
  const keysReq = store.getAllKeys() as IDBRequest<IDBValidKey[]>
  const blobsReq = store.getAll() as IDBRequest<Blob[]>
  const [keys, blobs] = await Promise.all([reqDone(keysReq), reqDone(blobsReq)])
  db.close()
  const cache = await caches.open(AUDIO_CACHE)
  for (let i = 0; i < keys.length; i++) {
    const id = String(keys[i])
    offlineIds.add(id)
    if (!(await cache.match(audioPath(id)))) {
      await cache.put(audioPath(id), audioResponse(asAudioBlob(blobs[i])))
    }
  }
}

/** URL local lista para <audio>, o null si la canción no está descargada. */
export function localAudioUrl(id: string): string | null {
  return offlineIds.has(id) ? audioPath(id) : null
}

/** Descarga el audio de una canción y lo guarda localmente. */
export async function saveSong(song: Song): Promise<void> {
  const res = await fetch(api.streamUrl(song.id))
  if (!res.ok) throw new Error(`No se pudo descargar (${res.status})`)
  const blob = asAudioBlob(await res.blob())
  const db = await openDb()
  const tx = db.transaction([META, BLOBS], 'readwrite')
  const entry: DownloadEntry = { song, savedAt: Date.now(), size: blob.size }
  tx.objectStore(META).put(entry, song.id)
  tx.objectStore(BLOBS).put(blob, song.id)
  await txDone(tx)
  db.close()
  const cache = await caches.open(AUDIO_CACHE)
  await cache.put(audioPath(song.id), audioResponse(blob))
  offlineIds.add(song.id)
}

export async function deleteSong(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([META, BLOBS], 'readwrite')
  tx.objectStore(META).delete(id)
  tx.objectStore(BLOBS).delete(id)
  await txDone(tx)
  db.close()
  const cache = await caches.open(AUDIO_CACHE)
  await cache.delete(audioPath(id))
  offlineIds.delete(id)
}

/** Audio local de una canción, o null si no está descargada. */
export async function getBlob(id: string): Promise<Blob | null> {
  const db = await openDb()
  const blob = await reqDone(
    db.transaction(BLOBS, 'readonly').objectStore(BLOBS).get(id) as IDBRequest<Blob | undefined>,
  )
  db.close()
  return blob ?? null
}

/** Lista de descargas (solo metadata, sin cargar audios). */
export async function listDownloads(): Promise<DownloadEntry[]> {
  const db = await openDb()
  const entries = await reqDone(
    db.transaction(META, 'readonly').objectStore(META).getAll() as IDBRequest<DownloadEntry[]>,
  )
  db.close()
  return entries.sort((a, b) => b.savedAt - a.savedAt)
}

export async function getDownloadedIds(): Promise<Set<string>> {
  const db = await openDb()
  const keys = await reqDone(
    db.transaction(META, 'readonly').objectStore(META).getAllKeys() as IDBRequest<IDBValidKey[]>,
  )
  db.close()
  return new Set(keys.map(String))
}

/** Bytes → texto legible ("34 MB"). */
export function fmtSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}
