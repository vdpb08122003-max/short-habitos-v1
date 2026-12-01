import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STATS_PATH = BASE_DIR / "estadisticas.json"
TEMAS_PATH = BASE_DIR / "memoria" / "temas_usados.md"


def extraer_yt_id(valor):
    if not isinstance(valor, str):
        return None
    m = re.search(r"publicado\s*\(\s*id=([A-Za-z0-9_-]+)\s*\)", valor)
    return m.group(1) if m else None


def obtener_access_token():
    cid = os.getenv("YT_CLIENT_ID", "").strip()
    csec = os.getenv("YT_CLIENT_SECRET", "").strip()
    rtok = os.getenv("YT_REFRESH_TOKEN", "").strip()
    if not (cid and csec and rtok):
        return None
    data = urllib.parse.urlencode({
        "client_id": cid,
        "client_secret": csec,
        "refresh_token": rtok,
        "grant_type": "refresh_token",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    return payload.get("access_token")


def consultar_metricas_yt(video_ids, access_token):
    if not video_ids or not access_token:
        return {}
    metricas = {}
    for i in range(0, len(video_ids), 50):
        lote = video_ids[i : i + 50]
        url = (
            "https://www.googleapis.com/youtube/v3/videos?part=statistics&id="
            + urllib.parse.quote(",".join(lote))
        )
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {access_token}"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        for item in payload.get("items", []):
            vid = item.get("id")
            stats = item.get("statistics", {})
            metricas[vid] = {
                "vistas": int(stats["viewCount"]) if "viewCount" in stats else None,
                "likes": int(stats["likeCount"]) if "likeCount" in stats else None,
            }
    return metricas


def actualizar_notas_llm(stats_data):
    prompt_sistema = (
        "Sos analista de crecimiento de YouTube Shorts sobre habitos y psicologia practica. "
        "Devolve SOLO una frase corta (maximo 35 palabras) en espanol con la regla o enfoque "
        "a priorizar en el proximo guion segun las metricas y temas usados."
    )
    resumen = {
        "videos_evaluados": stats_data.get("videos_evaluados", [])[-10:],
        "notas_anteriores": stats_data.get("notas_rendimiento", ""),
        "temas_recientes": TEMAS_PATH.read_text(encoding="utf-8")[-800:] if TEMAS_PATH.exists() else "",
    }
    contenido_usuario = json.dumps(resumen, ensure_ascii=False)

    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        body = json.dumps({
            "model": "llama-3.3-70b-versatile",
            "temperature": 0.4,
            "messages": [
                {"role": "system", "content": prompt_sistema},
                {"role": "user", "content": contenido_usuario},
            ],
        }).encode("utf-8")
        req = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=body,
            headers={
                "Authorization": f"Bearer {groq_key}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        nota = data["choices"][0]["message"]["content"].strip().strip('"')
        if nota:
            return nota

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.0-flash:generateContent?key={urllib.parse.quote(gemini_key)}"
        )
        body = json.dumps({
            "contents": [{"parts": [{"text": f"{prompt_sistema}\n\n{contenido_usuario}"}]}]
        }).encode("utf-8")
        req = urllib.request.Request(
            url, data=body, headers={"Content-Type": "application/json"}, method="POST"
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        cands = data.get("candidates", [])
        if cands:
            txt = cands[0].get("content", {}).get("parts", [{}])[0].get("text", "").strip()
            if txt:
                return txt.strip('"')

    return stats_data.get("notas_rendimiento") or (
        "Priorizar ganchos directos en los primeros 2 segundos y ejemplos concretos."
    )


def main():
    if not STATS_PATH.exists():
        print("No existe estadisticas.json")
        return
    stats_data = json.loads(STATS_PATH.read_text(encoding="utf-8"))
    entradas = stats_data.get("videos_evaluados", [])

    id_a_indices = {}
    for idx, item in enumerate(entradas):
        pub = item.get("resultados_publicacion", {})
        yt_id = extraer_yt_id(pub.get("youtube_shorts", ""))
        if yt_id:
            item["youtube_id"] = yt_id
            id_a_indices.setdefault(yt_id, []).append(idx)

    token = obtener_access_token()
    metricas = consultar_metricas_yt(list(id_a_indices.keys()), token)
    for yt_id, indices in id_a_indices.items():
        if yt_id in metricas:
            for idx in indices:
                if metricas[yt_id]["vistas"] is not None:
                    entradas[idx]["vistas"] = metricas[yt_id]["vistas"]
                if metricas[yt_id]["likes"] is not None:
                    entradas[idx]["likes"] = metricas[yt_id]["likes"]

    stats_data["notas_rendimiento"] = actualizar_notas_llm(stats_data)
    STATS_PATH.write_text(
        json.dumps(stats_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Automejora OK. Videos con ID YT: {len(id_a_indices)} | Nota: {stats_data['notas_rendimiento']}")


if __name__ == "__main__":
    main()
