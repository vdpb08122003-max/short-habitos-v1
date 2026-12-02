
import sys as _sys, os as _os
if len(_sys.argv) > 1 and _sys.argv[1].endswith(".mp4"):
    _os.environ.setdefault("SHORT_VIDEO_PATH", _sys.argv[1])


from pathlib import Path as _Path
import os as _os
_env = _Path(__file__).resolve().parent / ".env"
if _env.exists():
    for _line in _env.read_text(encoding="utf-8").splitlines():
        _s = _line.strip()
        if not _s or _s.startswith("#") or "=" not in _s:
            continue
        _k, _v = _s.split("=", 1)
        _k = _k.strip()
        _v = _v.strip().strip('"').strip("'")
        _os.environ.setdefault(_k, _v)

import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def leer_texto(path: Path, fallback: str = "") -> str:
    return path.read_text(encoding="utf-8").strip() if path.exists() else fallback


def construir_metadata() -> dict:
    meta_path = BASE_DIR / "ultimo_short_meta.json"
    guion_txt = leer_texto(BASE_DIR / "guion.txt", "")
    meta = {}
    if meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception:
            meta = {}

    titulo = meta.get("titulo") or "Hábitos que cambian tu día"
    raw_tags = meta.get("hashtags") or []
    tags_limpios = []
    for t in raw_tags:
        t_str = str(t).strip()
        if not t_str:
            continue
        if not t_str.startswith("#"):
            t_str = "#" + t_str
        tags_limpios.append(t_str)
    tags_texto = " ".join(tags_limpios) if tags_limpios else "#habitos #productividad #mentalidad #crecimientopersonal #shorts"
    descripcion = (
        f"{guion_txt}\n\n"
        "Encontrá el libro en el enlace de mi perfil.\n"
        f"{tags_texto}"
    ).strip()

    return {
        "titulo": titulo[:95],
        "descripcion": descripcion[:4500],
        "guion": guion_txt,
    }


def subir_youtube(video_path: Path, titulo: str, descripcion: str) -> str:
    client_id = os.getenv("YT_CLIENT_ID", "").strip()
    client_secret = os.getenv("YT_CLIENT_SECRET", "").strip()
    refresh_token = os.getenv("YT_REFRESH_TOKEN", "").strip()

    if not (client_id and client_secret and refresh_token):
        return "omitido (faltan YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN)"

    token_data = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        }
    ).encode("utf-8")

    req_tok = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=token_data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req_tok, timeout=30) as resp:
        access_token = json.loads(resp.read().decode("utf-8"))["access_token"]

    snippet = {
        "snippet": {
            "title": titulo,
            "description": descripcion,
            "tags": ["habitos", "productividad", "mentalidad", "shorts"],
            "categoryId": "27",
        },
        "status": {
            "privacyStatus": os.getenv("YT_PRIVACY_STATUS", "public"),
            "selfDeclaredMadeForKids": False,
        },
    }

    boundary = "----ShortHabitosBoundary7MA4YWxkTrZu0gW"
    video_bytes = video_path.read_bytes()
    body = (
        f"--{boundary}\r\n"
        "Content-Type: application/json; charset=UTF-8\r\n\r\n"
        f"{json.dumps(snippet, ensure_ascii=False)}\r\n"
        f"--{boundary}\r\n"
        "Content-Type: video/mp4\r\n\r\n"
    ).encode("utf-8") + video_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

    req_up = urllib.request.Request(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status",
        data=body,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": f"multipart/related; boundary={boundary}",
        },
        method="POST",
    )
    try:
      with urllib.request.urlopen(req_up, timeout=180) as resp:
          res = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"YT HTTP {e.code}: {detalle}") from e
        return f"publicado (id={res.get('id', 'ok')})"


def subir_instagram_reels(titulo: str, hashtags: list[str] | None = None) -> str:
    ig_user_id = os.getenv("IG_USER_ID", "").strip()
    ig_token = os.getenv("IG_ACCESS_TOKEN", "").strip()
    video_url = os.getenv("IG_VIDEO_PUBLIC_URL", "").strip()

    if not (ig_user_id and ig_token and video_url):
        return "omitido (faltan IG_USER_ID / IG_ACCESS_TOKEN / IG_VIDEO_PUBLIC_URL)"

    tags = [
        (t.strip() if t.strip().startswith("#") else f"#{t.strip()}")
        for t in (hashtags or [])
        if str(t).strip()
    ]
    tags_str = " ".join(tags) if tags else "#habitos #reels #mentalidad"
    caption = f"{titulo}\n\nEncontrá el libro en el enlace de mi perfil.\n{tags_str}"[:2200]

    create_url = f"https://graph.facebook.com/v21.0/{ig_user_id}/media"
    payload = urllib.parse.urlencode(
        {
            "media_type": "REELS",
            "video_url": video_url,
            "caption": caption,
            "access_token": ig_token,
        }
    ).encode("utf-8")

    req = urllib.request.Request(create_url, data=payload, method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        container_id = json.loads(resp.read().decode("utf-8")).get("id")

    if not container_id:
        return "error (no devolvió container_id)"

    # Esperar a que Meta termine de procesar el video del contenedor
    for _ in range(12):
        time.sleep(5)
        st_url = (
            f"https://graph.facebook.com/v21.0/{container_id}"
            f"?fields=status_code,status&access_token={urllib.parse.quote(ig_token)}"
        )
        with urllib.request.urlopen(st_url, timeout=30) as st_resp:
            st_data = json.loads(st_resp.read().decode("utf-8"))
        status_code = st_data.get("status_code")
        if status_code == "FINISHED":
            break
        if status_code == "ERROR":
            return f"error (contenedor en estado ERROR: {st_data})"

    publish_url = f"https://graph.facebook.com/v21.0/{ig_user_id}/media_publish"
    pub_payload = urllib.parse.urlencode(
        {"creation_id": container_id, "access_token": ig_token}
    ).encode("utf-8")
    req_pub = urllib.request.Request(publish_url, data=pub_payload, method="POST")
    with urllib.request.urlopen(req_pub, timeout=60) as resp:
        pub_res = json.loads(resp.read().decode("utf-8"))
    return f"publicado (id={pub_res.get('id', 'ok')})"


def subir_facebook_video(titulo: str, descripcion: str) -> str:
    fb_page_id = os.getenv("FB_PAGE_ID", "").strip()
    fb_token = os.getenv("FB_PAGE_TOKEN", "").strip()
    video_url = os.getenv("IG_VIDEO_PUBLIC_URL", "").strip()

    if not (fb_page_id and fb_token and video_url):
        return "omitido (faltan FB_PAGE_ID / FB_PAGE_TOKEN / IG_VIDEO_PUBLIC_URL)"

    post_url = f"https://graph.facebook.com/v21.0/{fb_page_id}/videos"
    payload = urllib.parse.urlencode(
        {
            "file_url": video_url,
            "title": titulo[:100],
            "description": descripcion[:2000],
            "access_token": fb_token,
        }
    ).encode("utf-8")
    req = urllib.request.Request(post_url, data=payload, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            res = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detalle = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"FB HTTP {e.code}: {detalle}") from e
    return f"publicado (id={res.get('id', 'ok')})"


def subir_tiktok(video_path: Path, titulo: str) -> str:
    token = os.getenv("TIKTOK_ACCESS_TOKEN", "").strip()
    if not token:
        return "omitido (falta TIKTOK_ACCESS_TOKEN)"

    video_bytes = video_path.read_bytes()
    init_payload = json.dumps(
        {
            "post_info": {
                "title": f"{titulo} #habitos #tiktok #mentalidad"[:150],
                "privacy_level": os.getenv("TIKTOK_PRIVACY_LEVEL", "SELF_ONLY"),
                "disable_duet": False,
                "disable_comment": False,
                "disable_stitch": False,
            },
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": len(video_bytes),
                "chunk_size": len(video_bytes),
                "total_chunk_count": 1,
            },
        }
    ).encode("utf-8")

    req_init = urllib.request.Request(
        "https://open.tiktokapis.com/v2/post/publish/video/init/",
        data=init_payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=UTF-8",
        },
        method="POST",
    )
    with urllib.request.urlopen(req_init, timeout=60) as resp:
        init_res = json.loads(resp.read().decode("utf-8"))

    data = init_res.get("data", {})
    upload_url = data.get("upload_url")
    publish_id = data.get("publish_id")
    if not upload_url:
        return f"error_init ({init_res})"

    req_up = urllib.request.Request(
        upload_url,
        data=video_bytes,
        headers={
            "Content-Type": "video/mp4",
            "Content-Length": str(len(video_bytes)),
            "Content-Range": f"bytes 0-{len(video_bytes) - 1}/{len(video_bytes)}",
        },
        method="PUT",
    )
    with urllib.request.urlopen(req_up, timeout=180):
        pass

    return f"enviado (publish_id={publish_id})"


def registrar_en_estadisticas(meta: dict, resultados: dict) -> None:
    stats_path = BASE_DIR / "estadisticas.json"
    if stats_path.exists():
        try:
            stats = json.loads(stats_path.read_text(encoding="utf-8"))
        except Exception:
            stats = {"videos_evaluados": []}
    else:
        stats = {"videos_evaluados": []}

    stats.setdefault("videos_evaluados", []).append(
        {
            "fecha_utc": datetime.now(timezone.utc).isoformat(),
            "titulo": meta["titulo"],
            "resultados_publicacion": resultados,
            "vistas": None,
            "retencion_pct": None,
            "completado_pct": None,
        }
    )
    stats_path.write_text(json.dumps(stats, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    video_arg = sys.argv[1] if len(sys.argv) > 1 else "out/short.mp4"
    video_path = Path(video_arg)
    if not video_path.is_absolute():
        video_path = BASE_DIR / video_path

    if not video_path.exists():
        print(f"ERROR: No existe el video en {video_path}")
        return 1

    meta = construir_metadata()
    print(f"Publicando: {meta['titulo']}")

    skip_yt = os.getenv("SKIP_YOUTUBE", "").strip().lower() in ("1", "true", "yes")
    tareas = {
        "youtube_shorts": (lambda: "omitido (SKIP_YOUTUBE activo)" if skip_yt else subir_youtube(video_path, meta["titulo"], meta["descripcion"])),
        "instagram_reels": (lambda: subir_instagram_reels(meta["titulo"], meta.get("hashtags"))),
        "facebook_page": (lambda: subir_facebook_video(meta["titulo"], meta["descripcion"])),
        "tiktok": (lambda: subir_tiktok(video_path, meta["titulo"])),
    }
    resultados = {}
    for red, fn in tareas.items():
        try:
            resultados[red] = fn()
        except Exception as exc:
            resultados[red] = f"error: {exc}"

    for red, estado in resultados.items():
        print(f" - {red}: {estado}")

    registrar_en_estadisticas(meta, resultados)

    alguna_ok = any(
        isinstance(v, str) and not v.startswith("error") and not v.startswith("omitido")
        for v in resultados.values()
    )
    if not alguna_ok:
        print("ERROR: Ninguna red logro publicar.")
        return 1

    try:
        from reporte_telegram import analizar_y_reportar_estadisticas
        analizar_y_reportar_estadisticas(BASE_DIR / "estadisticas.json")
    except Exception as e:
        print("Aviso reporte Telegram estadísticas:", e)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
