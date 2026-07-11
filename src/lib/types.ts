// Tipos de la Subsonic API (respuestas de Navidrome)

export interface Song {
  id: string
  title: string
  artist: string
  artistId?: string
  album: string
  albumId?: string
  track?: number
  year?: number
  genre?: string
  coverArt?: string
  duration: number // segundos
  size?: number
  suffix?: string
  bitRate?: number
}

export interface Album {
  id: string
  name: string
  artist: string
  artistId?: string
  coverArt?: string
  songCount: number
  duration: number
  year?: number
  genre?: string
  created?: string
  song?: Song[]
}

export interface Artist {
  id: string
  name: string
  coverArt?: string
  artistImageUrl?: string
  albumCount?: number
  album?: Album[]
}

export interface Playlist {
  id: string
  name: string
  comment?: string
  songCount: number
  duration: number
  coverArt?: string
  entry?: Song[]
}

export interface SearchResult {
  artist?: Artist[]
  album?: Album[]
  song?: Song[]
}

export interface Genre {
  value: string
  songCount: number
  albumCount: number
}
