"""Worker persistente: busca en Spotify y devuelve varios candidatos por consulta.

Se queda vivo leyendo una consulta JSON por línea de stdin y respondiendo una
línea JSON por stdout. Corre como un solo proceso de larga duración porque el
"login" anónimo de spotdl (SpotipyFree) tarda bastantes segundos — hacerlo una
sola vez al arrancar en vez de en cada búsqueda es lo que hace que el buscador
se sienta rápido.

Usa las credenciales públicas que trae spotdl por defecto (las mismas que usa
`spotdl download` cuando no le pasás --client-id/--client-secret), así que no
hace falta una cuenta de desarrollador de Spotify propia.

Protocolo (por línea, JSON):
  in:  {"id": "...", "query": "...", "limit": 8}
  out: {"id": "...", "ok": true, "candidates": [...]}
       {"id": "...", "ok": false, "error": "..."}
"""

import json
import sys

from spotdl.utils.spotify import SpotifyClient

CLIENT_ID = "5f573c9620494bae87890c0f08a60293"
CLIENT_SECRET = "212476d9b0f3472eaa762d90b19b0ba8"


def search(client, query: str, limit: int):
    raw = client.search(query)
    items = (raw or {}).get("tracks", {}).get("items", [])[:limit]

    candidates = []
    for it in items:
        images = it.get("album", {}).get("images", [])
        cover = images[-1]["url"] if images else None  # la más chica alcanza para una miniatura
        candidates.append(
            {
                "id": it["id"],
                "title": it["name"],
                "artists": ", ".join(a["name"] for a in it.get("artists", [])),
                "album": it.get("album", {}).get("name", ""),
                "durationMs": it.get("duration_ms", 0),
                "cover": cover,
                "url": f"https://open.spotify.com/track/{it['id']}",
            }
        )
    return candidates


def main() -> None:
    SpotifyClient.init(client_id=CLIENT_ID, client_secret=CLIENT_SECRET, no_cache=True)
    client = SpotifyClient()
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
