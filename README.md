# 🎵 BeatWave

Mi reproductor de música personal — una PWA tipo Apple Music / Spotify que se conecta a **mi propio servidor** de música ([Navidrome](https://www.navidrome.org/)).

> Suelta música en una carpeta de tu PC → aparece automáticamente en tu app → escúchala donde sea, incluso **sin internet**.

## ✨ Funciones

- 📚 **Biblioteca automática** — álbumes, artistas y canciones organizados desde los metadatos
- 🔍 **Búsqueda en vivo** con resultados agrupados
- 📝 **Playlists** — crear, ver y agregar canciones
- ❤️ **Favoritos** sincronizados con el servidor
- ⬇️ **Descargas offline** — las canciones se guardan en el dispositivo (IndexedDB) y suenan sin conexión
- 🔒 **Controles en la pantalla de bloqueo** (Media Session API)
- 📲 **Instalable** en iPhone/Android como PWA (Añadir a pantalla de inicio)
- 🎨 Diseño oscuro propio: acento coral + violeta, fondo ambiental difuminado en el reproductor

## 🏗️ Arquitectura

```
📁 Carpeta /Music (tu PC)
      ↓  sueltas MP3/FLAC ahí
🧠 Navidrome  →  escanea, organiza y expone la Subsonic API
      ↓
📱 BeatWave (esta app)  →  biblioteca, playlists, reproductor y offline
```

## 🧰 Stack

- **React 19 + TypeScript + Vite**
- **vite-plugin-pwa** — service worker, manifest, caché de carátulas
- **Subsonic API** (Navidrome) con autenticación token md5+salt
- **IndexedDB** para descargas offline (stores separados: metadata / audio)
- CSS propio con design tokens — sin frameworks de UI

## 🚀 Desarrollo

Requisitos: Node 20+, un servidor Navidrome corriendo (por defecto en `http://localhost:4533`).

```bash
npm install
npm run dev          # abre http://localhost:5173
```

El proxy de Vite reenvía `/rest` a Navidrome (evita CORS). Para apuntar a otro servidor:

```bash
NAVIDROME_URL=http://otro-servidor:4533 npm run dev
```

## 📦 Producción

```bash
npm run build        # genera dist/ con el service worker (offline completo)
```

Sirve `dist/` detrás de HTTPS (requisito de iOS para service workers). Recomendado: [Tailscale](https://tailscale.com/) (`tailscale serve`) para acceso remoto seguro + HTTPS sin configurar certificados.

## ⚖️ Nota

Esta app reproduce **música que posees legalmente** (compras en Bandcamp/iTunes, CDs ripeados, Creative Commons). Es el reproductor y organizador — el catálogo lo pones tú.

---

Hecho con [Claude Code](https://claude.com/claude-code) 🤖
