import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STATS_PATH = BASE_DIR / "estadisticas.json"
TEMAS_PATH = BASE_DIR / "memoria" / "temas_usados.md"
ESTILO_PATH = BASE_DIR / "memoria" / "estilo_produccion.json"

ESTILO_DEFAULT = {
    "voz_preferida": "es-AR-TomasNeural",
    "ritmo_locucion": "+5%",
    "duracion_corte_seg": 3.5,
    "estilo_gancho": "contraste_directo",
    "musica_carpeta": "public/sfx",
    "volumen_musica_db": -20,
    "fuente_video_nube": "pexels_o_openverse_libre",
    "queries_video_default": [
        "person working focused morning light",
        "minimalist desk notebook coffee",
        "calm walk city street habits",
        "writing journal planning goals",
    ],
}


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
    try:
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
    except Exception as e:
        print(f"Aviso metricas YouTube omitidas por error de API: {e}")
    return metricas


def llamar_llm_json(prompt_sistema, contenido_usuario, fallback_obj):
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        try:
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
            txt = data["choices"][0]["message"]["content"].strip()
            m = re.search(r"\{.*\}", txt, re.DOTALL)
            if m:
                return json.loads(m.group(0))
        except Exception as e:
            print(f"Aviso LLM Groq: {e}")

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        try:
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
                m = re.search(r"\{.*\}", txt, re.DOTALL)
                if m:
                    return json.loads(m.group(0))
        except Exception as e:
            print(f"Aviso LLM Gemini: {e}")

    return fallback_obj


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

    metricas = {}
    try:
        token = obtener_access_token()
        metricas = consultar_metricas_yt(list(id_a_indices.keys()), token)
    except Exception as e:
        print(f"Aviso OAuth YouTube: {e}")

    for yt_id, indices in id_a_indices.items():
        if yt_id in metricas:
            for idx in indices:
                if metricas[yt_id]["vistas"] is not None:
                    entradas[idx]["vistas"] = metricas[yt_id]["vistas"]
                if metricas[yt_id]["likes"] is not None:
                    entradas[idx]["likes"] = metricas[yt_id]["likes"]

    estilo_actual = ESTILO_DEFAULT.copy()
    if ESTILO_PATH.exists():
        try:
            estilo_actual.update(json.loads(ESTILO_PATH.read_text(encoding="utf-8")))
        except Exception:
            pass

    prompt_sistema = (
        "Sos director creativo y analista de YouTube Shorts de habitos y psicologia practica. "
        "Devolve SOLO un JSON valido (sin markdown) con las claves:\n"
        '{"notas_rendimiento": "frase corta en espanol", '
        '"duracion_corte_seg": numero entre 2.5 y 5.0, '
        '"ritmo_locucion": "+0%" o "+5%" o "+8%", '
        '"estilo_gancho": "frase_corta", '
        '"volumen_musica_db": entero entre -24 y -16, '
        '"queries_video_default": ["query1 en ingles", "query2 en ingles", "query3 en ingles", "query4 en ingles"]}'
    )
    resumen = {
        "videos_evaluados": entradas[-8:],
        "notas_anteriores": stats_data.get("notas_rendimiento", ""),
        "estilo_actual": estilo_actual,
        "temas_recientes": TEMAS_PATH.read_text(encoding="utf-8")[-600:] if TEMAS_PATH.exists() else "",
    }
    fallback = {
        "notas_rendimiento": stats_data.get("notas_rendimiento")
        or "Priorizar ganchos directos en los primeros 2 segundos, ritmo dinamico y ejemplos concretos.",
        "duracion_corte_seg": estilo_actual["duracion_corte_seg"],
        "ritmo_locucion": estilo_actual["ritmo_locucion"],
        "estilo_gancho": estilo_actual["estilo_gancho"],
        "volumen_musica_db": estilo_actual["volumen_musica_db"],
        "queries_video_default": estilo_actual["queries_video_default"],
    }
    res = llamar_llm_json(prompt_sistema, json.dumps(resumen, ensure_ascii=False), fallback)

    if isinstance(res.get("notas_rendimiento"), str) and res["notas_rendimiento"].strip():
        stats_data["notas_rendimiento"] = res["notas_rendimiento"].strip()

    for k in ("duracion_corte_seg", "ritmo_locucion", "estilo_gancho", "volumen_musica_db", "queries_video_default"):
        if k in res and res[k] is not None:
            estilo_actual[k] = res[k]

    STATS_PATH.write_text(
        json.dumps(stats_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    ESTILO_PATH.parent.mkdir(parents=True, exist_ok=True)
    ESTILO_PATH.write_text(
        json.dumps(estilo_actual, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Automejora OK | Videos YT: {len(id_a_indices)} | Nota: {stats_data['notas_rendimiento']}")


if __name__ == "__main__":
    main()
