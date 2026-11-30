import glob
import json
import os
import sys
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

videos = sorted(glob.glob("**/*.mp4", recursive=True))
video_path = next((v for v in videos if v.endswith("out/short.mp4")), videos[0] if videos else None)

reply_markup = json.dumps({
    "inline_keyboard": [[
        {"text": "Aprobar y publicar", "callback_data": "aprobar_short"},
        {"text": "Rechazar", "callback_data": "rechazar_short"},
    ]]
})

if video_path and os.path.isfile(video_path):
    boundary = uuid.uuid4().hex
    caption = f"Nuevo Short listo para revisión.\nVideo: {video_path}"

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
        + field("reply_markup", reply_markup)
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
else:
    payload = {
        "chat_id": chat_id,
        "text": f"Nuevo Short listo para revisión.\nVideo detectado: {video_path or 'sin mp4 en carpeta'}",
        "reply_markup": json.loads(reply_markup),
    }
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/sendMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

try:
    with urllib.request.urlopen(req, timeout=120) as resp:
        print("Respuesta Telegram:", resp.status, resp.read().decode("utf-8"))
except Exception as e:
    print("Aviso: fallo al enviar a Telegram:", e)
    sys.exit(0)
