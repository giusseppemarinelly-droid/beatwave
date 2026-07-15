"""Worker persistente: busca canciones en YouTube Music y devuelve varios
candidatos por consulta (sin descargar nada).

Usa YouTube Music en vez de la búsqueda "gratis" de Spotify porque esta
última tarda ~10-15s por consulta (login anónimo en cada llamada) mientras
que YouTube Music responde en menos de 1-2s. La calidad de las etiquetas
finales no se resiente: cuando el usuario elige un candidato, se le pasa a
`spotdl download` la URL de `music.youtube.com` tal cual, y spotdl internamente
resuelve esa canción contra el catálogo de Spotify para etiquetarla (eso pasa
en la descarga, que ya tarda un rato igual, no bloqueando esta lista).

Protocolo (por línea, JSON):
  in:  {"id": "...", "query": "...", "limit": 8}
  out: {"id": "...", "ok": true, "candidates": [...]}
       {"id": "...", "ok": false, "error": "..."}
"""

import json
import sys

from ytmusicapi import YTMusic


def search(client: YTMusic, query: str, limit: int):
    items = client.search(query, filter="songs")[:limit]

    candidates = []
    for it in items:
        video_id = it.get("videoId")
        if not video_id:
            continue
        thumbs = it.get("thumbnails") or []
        cover = thumbs[-1]["url"] if thumbs else None  # la más grande que haya (suelen ser chicas, ~120px)
        candidates.append(
            {
                "id": video_id,
                "title": it.get("title", ""),
                "artists": ", ".join(a["name"] for a in it.get("artists", []) if a.get("name")),
                "album": (it.get("album") or {}).get("name", ""),
                "durationMs": int(it.get("duration_seconds", 0) or 0) * 1000,
                "cover": cover,
                "url": f"https://music.youtube.com/watch?v={video_id}",
            }
        )
    return candidates


def main() -> None:
    client = YTMusic()
    print(json.dumps({"ready": True}), flush=True)

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = {}
        try:
            req = json.loads(line)
            candidates = search(client, req["query"], req.get("limit", 8))
            print(json.dumps({"id": req.get("id"), "ok": True, "candidates": candidates}), flush=True)
        except Exception as e:  # noqa: BLE001 — worker de un solo uso, reportamos y seguimos
            print(json.dumps({"id": req.get("id"), "ok": False, "error": str(e)}), flush=True)


if __name__ == "__main__":
    main()
