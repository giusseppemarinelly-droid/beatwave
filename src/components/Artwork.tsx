import { api } from '../lib/api'
import { IconNote } from './icons'

interface Props {
  coverArt?: string
  alt?: string
  size?: number
  className?: string
}

/** Carátula con fallback elegante cuando el archivo no trae imagen. */
export function Artwork({ coverArt, alt = '', size = 300, className = 'artwork' }: Props) {
  if (!coverArt) {
    const fallbackClass = className
      .replace(/\bartwork\b/, 'artwork-fallback')
      .replace(/\bthumb\b/, 'thumb-fallback')
    return (
      <div className={fallbackClass}>
        <IconNote size={Math.max(18, size / 10)} />
      </div>
    )
  }
  return <img className={className} src={api.coverArtUrl(coverArt, size)} alt={alt} loading="lazy" />
}
