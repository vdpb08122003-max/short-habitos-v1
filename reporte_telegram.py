import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

PAQUETES_PERMITIDOS = {
    "python-dotenv": [sys.executable, "-m", "pip", "install", "python-dotenv"],
    "yt-dlp": [sys.executable, "-m", "pip", "install", "yt-dlp"],
}


def enviar_telegram(texto: str, botones: list[list[dict]] | None = None) -> dict:
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        return {"ok": False, "error": "Faltan TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID"}

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": texto[:4000],
        "parse_mode": "HTML",
    }
    if botones:
        payload["reply_markup"] = json.dumps({"inline_keyboard": botones})

    data = urllib.parse.urlencode(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def notificar_accion(accion_hecha: str, proximo_paso: str) -> None:
    msg = (
        f"<b>Estado del pipeline</b>\n"
        f"• <b>Acción realizada:</b> {accion_hecha}\n"
        f"• <b>Próximo paso planeado:</b> {proximo_paso}"
    )
    enviar_telegram(msg)


def proponer_mejora_y_instalacion(resumen_stats: str, mejora: str, paquete: str | None = None) -> None:
    msg = (
        f"<b>Análisis y propuesta</b>\n"
        f"• <b>Lo que veo en estadísticas:</b> {resumen_stats}\n"
        f"• <b>Propuesta de mejora:</b> {mejora}"
    )
    botones = None
    if paquete and paquete in PAQUETES_PERMITIDOS:
        msg += f"\n• <b>Instalación sugerida:</b> <code>{paquete}</code>"
        botones = [[
            {"text": f"Aprobar instalar {paquete}", "callback_data": f"instalar:{paquete}"},
            {"text": "Cancelar", "callback_data": f"cancelar:{paquete}"},
        ]]
    enviar_telegram(msg, botones=botones)


def ejecutar_instalacion_aprobada(paquete: str) -> str:
    cmd = PAQUETES_PERMITIDOS.get(paquete)
    if not cmd:
        return f"Paquete no autorizado: {paquete}"
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    salida = (res.stdout or res.stderr or "").strip()[-800:]
    estado = "OK" if res.returncode == 0 else f"ERROR ({res.returncode})"
    notificar_accion(f"Instalación de {paquete}: {estado}", salida or "Sin salida adicional")
    return estado


if __name__ == "__main__":
    notificar_accion(
        "Verificación de credenciales de YouTube y lectura de ultimo_short_meta.json",
        "Revisar hashtags dinámicos y ruta del .mp4 antes de publicar",
    )
    proponer_mejora_y_instalacion(
        resumen_stats="Todavía hay pocos registros históricos o sin métricas de retención cargadas.",
        mejora="Usar los hashtags dinámicos de ultimo_short_meta.json y unificar la ruta del .mp4 final.",
        paquete="python-dotenv",
    )
    print("Mensajes de prueba enviados a Telegram.")


def analizar_y_reportar_estadisticas(stats_path: Path | None = None) -> None:
    path = stats_path or (BASE_DIR / "estadisticas.json")
    if not path.exists():
        notificar_accion("Revisión de estadísticas sin archivo previo", "Generar y publicar el próximo Short para iniciar el historial")
        return

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:
        notificar_accion(f"Error leyendo {path.name}: {e}", "Revisar formato JSON de estadisticas.json")
        return

    videos = data.get("videos_evaluados") or []
    total = len(videos)
    publicados_yt = sum(
        1 for v in videos
        if "publicado" in str((v.get("resultados_publicacion") or {}).get("youtube_shorts", "")).lower()
    )
    con_metricas = sum(
        1 for v in videos
        if any(v.get(k) is not None for k in ("vistas", "retencion_pct", "completado_pct"))
    )
    ultimo = videos[-1] if videos else {}
    ultimo_titulo = ultimo.get("titulo", "Sin título")
    res_ultimo = ultimo.get("resultados_publicacion") or {}
    omitidas = [red for red, est in res_ultimo.items() if str(est).lower().startswith("omitido")]

    partes_stats = [
        f"{total} registros en historial",
        f"{publicados_yt} publicados en YouTube Shorts",
        f"{con_metricas} con vistas/retención cargadas",
        f"último: '{ultimo_titulo}'",
    ]
    if omitidas:
        partes_stats.append("omitidas en último intento: " + ", ".join(omitidas))

    resumen_stats = " | ".join(partes_stats)

    if con_metricas == 0:
        mejora = (
            "Completar vistas, retención y % de completado en estadisticas.json tras cada subida "
            "y probar ganchos más cortos/directos en los primeros 3 segundos."
        )
        paquete_sugerido = "yt-dlp"
    elif omitidas:
        mejora = (
            "Definir si se configurarán credenciales para las redes omitidas o concentrar el esfuerzo "
            "en el canal donde ya publica con éxito."
        )
        paquete_sugerido = None
    else:
        mejora = (
            "Comparar títulos y duraciones con mayor retención para replicar el formato ganador en el próximo lote."
        )
        paquete_sugerido = None

    notificar_accion(
        f"Registro de estadísticas actualizado ({ultimo_titulo})",
        "Esperar métricas de rendimiento o generar el siguiente Short",
    )
    proponer_mejora_y_instalacion(
        resumen_stats=resumen_stats,
        mejora=mejora,
        paquete=paquete_sugerido,
    )
