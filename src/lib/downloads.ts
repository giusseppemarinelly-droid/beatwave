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
  /** Playlist o álbum desde donde se descargó (para agrupar en Descargas). */
  source?: string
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

// --- Audio local reproducido vía data: URL ---
// iOS (PWA instalada) es hostil con las dos vías "obvias" de audio offline:
//   1. blob: URLs → llega a "playing" pero el reloj nunca arranca (bug WebKit).
//   2. Service Worker sirviendo /offline-audio/:id con range requests → el
//      elemento <audio> de iOS a veces NO pasa por el SW, así que no recibe
//      nada y se queda clavado en 0:00.
// La vía que iOS SÍ reproduce sin conexión es incrustar el audio como
// `data:` URL. IndexedDB sigue siendo la fuente de verdad (persistencia);
// aquí guardamos en memoria las data: URLs ya construidas para que el play
// pueda ser SÍNCRONO dentro del gesto del usuario (requisito de iOS).
// La data: URL pesa ~1.37x el audio (base64), así que tenerlas TODAS en memoria
// hincha la RAM sin límite. Se guardan solo las últimas usadas; el resto se
// reconstruye desde IndexedDB al reproducir.
// Desalojar una entrada es seguro aunque esa canción esté sonando: a diferencia
// de blob:, una data: URL no se revoca — el <audio> ya tiene la cadena.
const MAX_CACHED = 4
const offlineIds = new Set<string>()
const dataUrlCache = new Map<string, string>()

function cachePut(id: string, url: string): void {
  dataUrlCache.delete(id) // reinsertar = marcar como la más reciente
  dataUrlCache.set(id, url)
  while (dataUrlCache.size > MAX_CACHED) {
    const oldest = dataUrlCache.keys().next().value
    if (oldest === undefined) break
    dataUrlCache.delete(oldest)
  }
}

/** iOS se niega a reproducir audio sin un Content-Type de audio explícito. */
function asAudioBlob(blob: Blob): Blob {
  return blob.type.startsWith('audio/') ? blob : new Blob([blob], { type: 'audio/mpeg' })
}

/** Convierte un Blob de audio en una data: URL reproducible por <audio> en iOS. */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result as string)
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(blob)
  })
}

/**
 * Carga en memoria qué canciones están descargadas. Llamar al iniciar la app.
 * Solo lee las claves (rápido, y funciona sin red); el audio se construye bajo
 * demanda al reproducir.
 */
export async function loadOfflineIndex(): Promise<void> {
  const ids = await getDownloadedIds()
  for (const id of ids) offlineIds.add(id)
}

/** True si la canción está descargada (chequeo síncrono). */
export function isDownloaded(id: string): boolean {
  return offlineIds.has(id)
}

/** data: URL local lista para <audio> si ya está en memoria; si no, null. */
export function localAudioUrl(id: string): string | null {
  return dataUrlCache.get(id) ?? null
}

/**
 * data: URL local de una canción descargada (la construye desde IndexedDB si
 * hace falta y la cachea en memoria). null si la canción no está descargada.
 */
export async function getAudioDataUrl(id: string): Promise<string | null> {
  const cached = dataUrlCache.get(id)
  if (cached) {
    cachePut(id, cached)
    return cached
  }
  const blob = await getBlob(id)
  if (!blob) return null
  const url = await blobToDataUrl(asAudioBlob(blob))
  cachePut(id, url)
  offlineIds.add(id)
  return url
}

/** Descarga el audio de una canción y lo guarda localmente. */
export async function saveSong(song: Song, source?: string): Promise<void> {
  const res = await fetch(api.streamUrl(song.id))
  if (!res.ok) throw new Error(`No se pudo descargar (${res.status})`)
  const blob = asAudioBlob(await res.blob())
  const db = await openDb()
  const tx = db.transaction([META, BLOBS], 'readwrite')
  const cleanSource = source?.trim() || undefined
  const entry: DownloadEntry = { song, savedAt: Date.now(), size: blob.size, source: cleanSource }
  tx.objectStore(META).put(entry, song.id)
  tx.objectStore(BLOBS).put(blob, song.id)
  await txDone(tx)
  db.close()
  offlineIds.add(song.id)
  // Dejar lista la data: URL para reproducir de inmediato sin volver a leer.
  try {
    cachePut(song.id, await blobToDataUrl(blob))
  } catch {
    /* se reconstruirá on-demand al reproducir */
  }
}

export async function deleteSong(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([META, BLOBS], 'readwrite')
  tx.objectStore(META).delete(id)
  tx.objectStore(BLOBS).delete(id)
  await txDone(tx)
  db.close()
  offlineIds.delete(id)
  dataUrlCache.delete(id)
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
