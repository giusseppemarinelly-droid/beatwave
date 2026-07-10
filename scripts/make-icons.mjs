// Genera los íconos PNG de la PWA desde un SVG (gradiente coral→violeta + nota).
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff5c49"/>
      <stop offset="1" stop-color="#8b7cf8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <g transform="translate(100 92) scale(13.6)">
    <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" fill="#ffffff"/>
  </g>
</svg>`

mkdirSync('public', { recursive: true })
const src = Buffer.from(svg)
await sharp(src).resize(512, 512).png().toFile('public/icon-512.png')
await sharp(src).resize(192, 192).png().toFile('public/icon-192.png')
await sharp(src).resize(180, 180).png().toFile('public/apple-touch-icon.png')
console.log('íconos generados: icon-512, icon-192, apple-touch-icon')
