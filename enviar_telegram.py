import glob
import json
import os
import sys
import urllib.error
import urllib.request
import uuid

token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

faltantes = []
if not token:
    faltantes.append("TELEGRAM_BOT_TOKEN")
if not chat_id:
    faltantes.append("TELEGRAM_CHAT_ID")

if faltantes:
    print("Aviso: faltan en entorno ->", ", ".join(faltantes))
    sys.exit(0)

meta = {}
for meta_file in ["ultimo_short_meta.json", "out/ultimo_short_meta.json"]:
    if os.path.isfile(meta_file):
        try:
            with open(meta_file, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, dict):
                    meta = loaded
                    break
        except Exception as e:
            print("Aviso al leer metadata:", e)

titulo = str(meta.get("titulo") or meta.get("title") or "").strip()
descripcion = str(meta.get("descripcion") or meta.get("description") or "").strip()
hashtags_raw = meta.get("hashtags") or meta.get("tags") or []

if isinstance(hashtags_raw, list):
    hashtags = " ".join(
        h.strip() if str(h).strip().startswith("#") else f"#{str(h).strip()}"
        for h in hashtags_raw
        if str(h).strip()
    )
else:
    hashtags = str(hashtags_raw).strip()

lineas = ["Short procesado."]
if titulo:
    lineas.append(f"\n📌 Título: {titulo}")
if descripcion:
    lineas.append(f"\n📝 Descripción:\n{descripcion}")
if hashtags:
    lineas.append(f"\n🏷️ Hashtags:\n{hashtags}")

texto_completo = "\n".join(lineas)
caption = texto_completo[:1020]


def enviar_mensaje(msg_text):
    payload = {
        "chat_id": chat_id,
        "text": msg_text[:4000],
    }
    req_msg = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req_msg, timeout=60) as resp:
        print("Respuesta Telegram (mensaje):", resp.status, resp.read().decode("utf-8"))


videos = sorted(glob.glob("**/*.mp4", recursive=True))
video_path = next((v for v in videos if v.endswith("out/short.mp4")), videos[0] if videos else None)
size_mb = (os.path.getsize(video_path) / (1024 * 1024)) if (video_path and os.path.isfile(video_path)) else 0

try:
    if video_path and os.path.isfile(video_path) and size_mb < 48:
        boundary = uuid.uuid4().hex

        def field(name, value):
            return (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
                f"{value}\r\n"
            ).encode("utf-8")

        with open(video_path, "rb") as f:
            video_bytes = f.read()

        filename = os.path.basename(video_path)
        file_header = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="video"; filename="{filename}"\r\n'
            "Content-Type: video/mp4\r\n\r\n"
        ).encode("utf-8")

        body = (
            field("chat_id", chat_id)
            + field("caption", caption)
            + file_header
            + video_bytes
            + f"\r\n--{boundary}--\r\n".encode("utf-8")
        )

        req = urllib.request.Request(
            f"https://api.telegram.org/bot{token}/sendVideo",
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            print("Respuesta Telegram (video):", resp.status, resp.read().decode("utf-8"))
    else:
        aviso_peso = f" (video de {size_mb:.1f} MB, enviado como texto)" if video_path else " (sin mp4 en carpeta)"
        release_url = "https://github.com/vdpb08122003-max/short-habitos-v1/releases/download/latest-short/short.mp4"
        enviar_mensaje(f"{texto_completo}{aviso_peso}\n\n🔗 Video: {release_url}")
except urllib.error.HTTPError as e:
    err_body = e.read().decode("utf-8", errors="replace")
    print(f"Aviso HTTP Telegram ({e.code}): {err_body}")
    if e.code == 413:
        release_url = "https://github.com/vdpb08122003-max/short-habitos-v1/releases/download/latest-short/short.mp4"
        try:
            enviar_mensaje(f"{texto_completo}\n\n🔗 Video (archivo grande): {release_url}")
        except Exception as e2:
            print("Aviso al enviar fallback por Telegram:", e2)
    sys.exit(0)
except Exception as e:
    print("Aviso: fallo al enviar a Telegram:", e)
    sys.exit(0)
