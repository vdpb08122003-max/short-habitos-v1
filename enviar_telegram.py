import glob
import json
import os
import sys
import urllib.request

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

videos = glob.glob("**/*.mp4", recursive=True)
video_path = videos[0] if videos else None

payload = {
    "chat_id": chat_id,
    "text": f"Nuevo Short listo para revisión.\nVideo detectado: {video_path or 'sin mp4 en carpeta'}",
    "reply_markup": {
        "inline_keyboard": [[
            {"text": "Aprobar y publicar", "callback_data": "aprobar_short"},
            {"text": "Rechazar", "callback_data": "rechazar_short"},
        ]]
    },
}

req = urllib.request.Request(
    f"https://api.telegram.org/bot{token}/sendMessage",
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"},
    method="POST",
)

try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        print("Respuesta Telegram:", resp.status, resp.read().decode("utf-8"))
except Exception as e:
    print("Aviso: fallo al enviar a Telegram:", e)
    sys.exit(0)
