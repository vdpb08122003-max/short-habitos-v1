import json
import os
import sys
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
    descripcion = (
        f"{guion_txt}\n\n"
        "Encontrá el libro en el enlace de mi perfil.\n"
        "#habitos #productividad #mentalidad #crecimientopersonal #shorts"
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
    with urllib.request.urlopen(req_up, timeout=180) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        return f"publicado (id={res.get('id', 'ok')})"


def subir_instagram_reels(titulo: str) -> str:
    ig_user_id = os.getenv("IG_USER_ID", "").strip()
    ig_token = os.getenv("IG_ACCESS_TOKEN", "").strip()
    video_url = os.getenv("IG_VIDEO_PUBLIC_URL", "").strip()

    if not (ig_user_id and ig_token and video_url):
        return "omitido (faltan IG_USER_ID / IG_ACCESS_TOKEN / IG_VIDEO_PUBLIC_URL)"

    caption = f"{titulo}\n\nEncontrá el libro en el enlace de mi perfil. #habitos #reels #mentalidad"
    create_url = f"https://graph.facebook.com/v21.0/{ig_user_id}/media"
    payload = urllib.parse.urlencode(
        {
            "media_type": "REELS",
            "video_url": video_url,
            "caption": caption[:2200],
            "access_token": ig_token,
        }
    ).encode("utf-8")

    req = urllib.request.Request(create_url, data=payload, method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        container_id = json.loads(resp.read().decode("utf-8")).get("id")

    if not container_id:
        return "error (no devolvió container_id)"

    publish_url = f"https://graph.facebook.com/v21.0/{ig_user_id}/media_publish"
    pub_payload = urllib.parse.urlencode(
        {"creation_id": container_id, "access_token": ig_token}
    ).encode("utf-8")
    req_pub = urllib.request.Request(publish_url, data=pub_payload, method="POST")
    with urllib.request.urlopen(req_pub, timeout=60) as resp:
        pub_res = json.loads(resp.read().decode("utf-8"))
        return f"publicado (id={pub_res.get('id', container_id)})"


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

    resultados = {
        "youtube_shorts": subir_youtube(video_path, meta["titulo"], meta["descripcion"]),
        "instagram_reels": subir_instagram_reels(meta["titulo"]),
        "tiktok": subir_tiktok(video_path, meta["titulo"]),
    }

    for red, estado in resultados.items():
        print(f" - {red}: {estado}")

    registrar_en_estadisticas(meta, resultados)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
