import SparkMD5 from 'spark-md5'
import type { Album, Artist, Genre, Playlist, SearchResult, Song } from './types'

// Cliente de la Subsonic API (Navidrome).
// Autenticación: token = md5(password + salt), salt aleatorio por sesión.

export interface Credentials {
  server: string // '' = mismo origen (proxy de Vite en dev)
  username: string
  password: string
}

const STORAGE_KEY = 'beatwave.credentials'
const API_VERSION = '1.16.1'
const CLIENT_NAME = 'beatwave'

export function loadCredentials(): Credentials | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Credentials) : null
  } catch {
    return null
  }
}

export function saveCredentials(creds: Credentials) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds))
}

export function clearCredentials() {
  localStorage.removeItem(STORAGE_KEY)
}

function randomSalt(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

class SubsonicApi {
  private creds: Credentials | null = loadCredentials()
  private salt = randomSalt()

  get isLoggedIn(): boolean {
    return this.creds !== null
  }

  get username(): string {
    return this.creds?.username ?? ''
  }

  setCredentials(creds: Credentials | null) {
    this.creds = creds
    if (creds) saveCredentials(creds)
    else clearCredentials()
  }

  private authParams(): URLSearchParams {
    if (!this.creds) throw new Error('Sin sesión')
    const token = SparkMD5.hash(this.creds.password + this.salt)
    return new URLSearchParams({
      u: this.creds.username,
      t: token,
      s: this.salt,
      v: API_VERSION,
      c: CLIENT_NAME,
      f: 'json',
    })
  }

  url(endpoint: string, params: Record<string, string | number> = {}): string {
    const search = this.authParams()
    for (const [k, v] of Object.entries(params)) search.set(k, String(v))
    const base = this.creds?.server ?? ''
    return `${base}/rest/${endpoint}?${search.toString()}`
  }

  private async request<T = Record<string, unknown>>(
    endpoint: string,
    params: Record<string, string | number> = {},
  ): Promise<T> {
    const res = await fetch(this.url(endpoint, params))
    if (!res.ok) throw new Error(`Error de red (${res.status})`)
    const json = await res.json()
    const body = json['subsonic-response']
    if (body.status !== 'ok') {
      throw new Error(body.error?.message ?? 'Error del servidor')
    }
    return body as T
  }

  /** Valida credenciales contra el servidor (sin guardarlas). */
  async ping(creds: Credentials): Promise<void> {
    const prev = this.creds
    this.creds = creds
    try {
      await this.request('ping')
    } catch (e) {
      this.creds = prev
      throw e
    }
  }

  async getAlbumList(
    type: 'newest' | 'recent' | 'frequent' | 'random' | 'alphabeticalByName',
    size = 24,
    offset = 0,
  ): Promise<Album[]> {
    const r = await this.request<{ albumList2: { album?: Album[] } }>('getAlbumList2', {
      type,
      size,
      offset,
    })
    return r.albumList2.album ?? []
  }

  async getAlbum(id: string): Promise<Album> {
    const r = await this.request<{ album: Album }>('getAlbum', { id })
    return r.album
  }

  async getArtists(): Promise<Artist[]> {
    const r = await this.request<{
      artists: { index?: { artist?: Artist[] }[] }
    }>('getArtists')
    return (r.artists.index ?? []).flatMap((i) => i.artist ?? [])
  }

  async getArtist(id: string): Promise<Artist> {
    const r = await this.request<{ artist: Artist }>('getArtist', { id })
    return r.artist
  }

  async search(query: string): Promise<SearchResult> {
    const r = await this.request<{ searchResult3: SearchResult }>('search3', {
      query,
      artistCount: 8,
      albumCount: 12,
      songCount: 30,
    })
    return r.searchResult3
  }

  /** Todas las canciones (Navidrome devuelve todo con query vacía). */
  async getAllSongs(size = 500): Promise<Song[]> {
    const r = await this.request<{ searchResult3: SearchResult }>('search3', {
      query: '',
      artistCount: 0,
      albumCount: 0,
      songCount: size,
    })
    return r.searchResult3.song ?? []
  }

  async getRandomSongs(size = 50): Promise<Song[]> {
    const r = await this.request<{ randomSongs: { song?: Song[] } }>('getRandomSongs', { size })
    return r.randomSongs.song ?? []
  }

  /** Géneros de la biblioteca (para el mosaico de "Explorar categorías"). */
  async getGenres(): Promise<Genre[]> {
    const r = await this.request<{ genres: { genre?: Genre[] } }>('getGenres')
    return r.genres.genre ?? []
  }

  /** Álbumes de un género concreto. */
  async getAlbumsByGenre(genre: string, size = 100): Promise<Album[]> {
    const r = await this.request<{ albumList2: { album?: Album[] } }>('getAlbumList2', {
      type: 'byGenre',
      genre,
      size,
    })
    return r.albumList2.album ?? []
  }

  /** Letra de una canción (si el servidor la tiene). Devuelve '' si no hay. */
  async getLyrics(artist: string, title: string): Promise<string> {
    try {
      const r = await this.request<{ lyrics?: { value?: string } }>('getLyrics', { artist, title })
      return r.lyrics?.value?.trim() ?? ''
    } catch {
      return ''
    }
  }

  async getPlaylists(): Promise<Playlist[]> {
    const r = await this.request<{ playlists: { playlist?: Playlist[] } }>('getPlaylists')
    return r.playlists.playlist ?? []
  }

  async getPlaylist(id: string): Promise<Playlist> {
    const r = await this.request<{ playlist: Playlist }>('getPlaylist', { id })
    return r.playlist
  }

  async createPlaylist(name: string): Promise<void> {
    await this.request('createPlaylist', { name })
  }

  async addToPlaylist(playlistId: string, songId: string): Promise<void> {
    await this.request('updatePlaylist', { playlistId, songIdToAdd: songId })
  }

  async removeFromPlaylist(playlistId: string, index: number): Promise<void> {
    await this.request('updatePlaylist', { playlistId, songIndexToRemove: index })
  }

  async deletePlaylist(id: string): Promise<void> {
    await this.request('deletePlaylist', { id })
  }

  async star(id: string): Promise<void> {
    await this.request('star', { id })
  }

  async unstar(id: string): Promise<void> {
    await this.request('unstar', { id })
  }

  async getStarredSongs(): Promise<Song[]> {
    const r = await this.request<{ starred2: { song?: Song[] } }>('getStarred2')
    return r.starred2.song ?? []
  }

  /** Dispara un escaneo de la biblioteca (tras bajar algo con spotdl, por ejemplo). */
  async startScan(): Promise<void> {
    await this.request('startScan')
  }

  /** true mientras Navidrome sigue escaneando. */
  async isScanning(): Promise<boolean> {
    const r = await this.request<{ scanStatus: { scanning: boolean } }>('getScanStatus')
    return r.scanStatus.scanning
  }

  /** URL de streaming de una canción (para el elemento <audio>). */
  streamUrl(songId: string): string {
    return this.url('stream', { id: songId })
  }

  /** URL de carátula. */
  coverArtUrl(coverArt: string | undefined, size = 300): string {
    if (!coverArt) return ''
    return this.url('getCoverArt', { id: coverArt, size })
  }
}

export const api = new SubsonicApi()
