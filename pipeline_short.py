import os
import re
import json
import glob
import shutil
import subprocess
import urllib.request
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MEMORIA_DIR = os.path.join(BASE_DIR, "memoria")
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
OPENVERSE_DIR = os.path.join(PUBLIC_DIR, "openverse")
SUBTITULOS_DIR = os.path.join(BASE_DIR, "subtitulos")

for d in (MEMORIA_DIR, PUBLIC_DIR, AUDIO_DIR, OPENVERSE_DIR, SUBTITULOS_DIR):
    os.makedirs(d, exist_ok=True)

VOCES_CANDIDATAS = {
    "es-AR-TomasNeural": {"rate": "+5%", "pitch": "-3Hz"},
}

COMMON_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
    "Content-Type": "application/json",
}


def leer_archivo(ruta, default=""):
    if os.path.exists(ruta):
        with open(ruta, "r", encoding="utf-8") as f:
            return f.read()
    return default


def limpiar_moneda(texto):
    texto = re.sub(r"\bguaran[ií]es\b", "dinero", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\bguaran[ií]\b", "dinero", texto, flags=re.IGNORECASE)
    texto = re.sub(r"\bGs\.?\s*\d[\d\.,]*", "dinero", texto, flags=re.IGNORECASE)
    return texto


def extraer_json(texto):
    if not isinstance(texto, str) or not texto.strip():
        raise ValueError("La respuesta del modelo vino vacía o nula.")
    texto = texto.strip()
    bloque = re.search(r"\{.*\}", texto, flags=re.DOTALL)
    if not bloque:
        raise ValueError("La respuesta del modelo no contiene un objeto JSON válido.")
    return json.loads(bloque.group(0))


def extraer_contenido_chat(data):
    choices = data.get("choices") or []
    if not choices:
        raise ValueError("Respuesta sin choices.")
    msg = choices[0].get("message") or {}
    contenido = msg.get("content")
    if isinstance(contenido, list):
        partes = [p.get("text", "") for p in contenido if isinstance(p, dict)]
        contenido = "\n".join(partes)
    if not contenido:
        contenido = msg.get("reasoning") or msg.get("reasoning_content") or ""
    if not str(contenido).strip():
        raise ValueError("El modelo devolvió contenido vacío (None).")
    return str(contenido)


def listar_modelos_groq(api_key):
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/models",
        headers={
            "User-Agent": COMMON_HEADERS["User-Agent"],
            "Authorization": f"Bearer {api_key}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    ids = [m.get("id", "") for m in (data.get("data") or []) if m.get("id")]
    preferidos = [m for m in ids if any(k in m.lower() for k in ("llama-3.3", "llama-3.1", "qwen", "gemma", "deepseek")) and "whisper" not in m.lower() and "guard" not in m.lower()]
    return preferidos[:4] or [m for m in ids if "whisper" not in m.lower() and "guard" not in m.lower()][:3]


def llamar_groq_dinamico(api_key, prompt):
    modelos = listar_modelos_groq(api_key)
    if not modelos:
        raise RuntimeError("Groq no devolvió modelos disponibles.")
    ultimo_err = None
    for modelo in modelos:
        try:
            payload = {
                "model": modelo,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "Eres un guionista experto en YouTube Shorts de hábitos, psicología práctica y productividad. "
                            "Respondes ÚNICAMENTE con JSON válido, sin markdown ni texto adicional."
                        ),
                    },
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.75,
            }
            headers = dict(COMMON_HEADERS)
            headers["Authorization"] = f"Bearer {api_key}"
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers=headers,
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return extraer_contenido_chat(data)
        except Exception as e:
            ultimo_err = f"{modelo}: {e}"
    raise RuntimeError(ultimo_err)


def llamar_openai_compatible(url, api_key, model, prompt, extra_headers=None):
    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Eres un guionista experto en YouTube Shorts de hábitos, psicología práctica y productividad. "
                    "Respondes ÚNICAMENTE con JSON válido, sin markdown ni texto adicional."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.75,
    }
    headers = dict(COMMON_HEADERS)
    headers["Authorization"] = f"Bearer {api_key}"
    if extra_headers:
        headers.update(extra_headers)

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return extraer_contenido_chat(data)


def listar_modelos_gemini(api_key):
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
    req = urllib.request.Request(url, headers={"User-Agent": COMMON_HEADERS["User-Agent"]})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    candidatos = []
    for m in (data.get("models") or []):
        nombre = m.get("name", "").replace("models/", "")
        metodos = m.get("supportedGenerationMethods") or []
        if "generateContent" in metodos and "flash" in nombre.lower():
            candidatos.append(nombre)
    return candidatos[:4]


def llamar_gemini(api_key, prompt):
    modelos = listar_modelos_gemini(api_key)
    if not modelos:
        modelos = ["gemini-2.5-flash", "gemini-2.0-flash"]
    ultimo_error = None
    for m in modelos:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.75, "responseMimeType": "application/json"},
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers=COMMON_HEADERS,
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except Exception as e:
            ultimo_error = f"{m}: {e}"
    raise RuntimeError(ultimo_error)


def generar_guion_con_fallback():
    temas_usados = leer_archivo(os.path.join(MEMORIA_DIR, "temas_usados.md"), "Ninguno todavía.")
    decisiones = leer_archivo(os.path.join(MEMORIA_DIR, "decisiones_canal.md"), "")

    stats_path = os.path.join(BASE_DIR, "estadisticas.json")
    if not os.path.exists(stats_path):
        with open(stats_path, "w", encoding="utf-8") as f:
            f.write('{\n  "videos_evaluados": [],\n  "notas_rendimiento": "Sin estadísticas cargadas todavía; priorizar ganchos de alto contraste, ejemplos prácticos y retención temprana."\n}\n')
    estadisticas_txt = leer_archivo(stats_path, "{}")

    prompt = f"""
Genera un guion original para un YouTube Short vertical de hábitos exitosos en español neutro.

REGLAS OBLIGATORIAS:
1. Duración hablada objetivo: 92 a 110 segundos (entre 215 y 255 palabras).
2. Prohibido usar la palabra "guaraní" o "guaraníes" o monedas locales; usa siempre la palabra "dinero".
3. No repitas ningún tema que ya figure en este historial:
{temas_usados}
4. Contexto del canal:
{decisiones}
5. Estructura narrativa de alta retención y valor real:
    - Modo automejorable y creativo: analizá las estadísticas y el historial del canal; podés cambiar libremente el ángulo, el ritmo, la estructura o el estilo del guion si conviene para mejorar la retención o el rendimiento, PERO SIEMPRE cerrá invitando a buscar el libro del enlace de mi perfil y usá siempre la palabra "dinero" (nunca "guaraní").
- Estadísticas recientes del canal:
{estadisticas_txt}
- Gancho de contraste o verdad incómoda en los primeros 5 segundos (sin saludos ni "en este video"; que la gente no pueda deslizar).
    - Valor real y accionable en el desarrollo: explicar un mecanismo concreto o error práctico que sirva hoy mismo con ejemplos cotidianos claros.
    - Puente natural hacia el libro: mostrar que esto es solo una pieza del sistema y que el método completo y ordenado está en el libro "Hábitos Exitosos".
    - Cierre magnético: invitar a aplicar hoy mismo y a buscar el libro "Hábitos Exitosos" en el enlace del perfil como el siguiente paso lógico para no quedarse a medias.
6. Elige la voz más natural de esta lista según el tono del guion:
   - "es-AR-TomasNeural" (cercana, natural y directa)
   - "es-CO-GonzaloNeural" (serena, firme y cercana)
   - "es-MX-JorgeNeural" (directa y enérgica sin sonar exagerada)

Devuelve EXCLUSIVAMENTE un JSON con estas claves exactas:
{{
  "titulo": "Título corto atractivo del Short",
  "tema_resumen": "Resumen de 1 línea para registrar en temas_usados.md",
  "voz": "es-AR-TomasNeural",
  "guion": "Texto completo limpio para locución, usando puntos y comas para pausas naturales, sin emojis ni etiquetas entre corchetes.",
  "queries_openverse": ["english visual query 1", "english visual query 2", "english visual query 3", "english visual query 4"],
  "hashtags": ["#habitos", "#productividad", "#crecimientopersonal", "#shorts"]
}}
"""

    or_headers = {
        "HTTP-Referer": "https://github.com/vdpb08122003-max/short-habitos-v1",
        "X-Title": "short-habitos-v1",
    }

    proveedores = []
    if os.getenv("GROQ_API_KEY"):
        proveedores.append((
            "Groq",
            lambda: llamar_groq_dinamico(os.getenv("GROQ_API_KEY"), prompt),
        ))
    if os.getenv("OPENROUTER_API_KEY_1"):
        proveedores.append((
            "OpenRouter #1 (openrouter/free)",
            lambda: llamar_openai_compatible(
                "https://openrouter.ai/api/v1/chat/completions",
                os.getenv("OPENROUTER_API_KEY_1"),
                "openrouter/free",
                prompt,
                or_headers,
            ),
        ))
    if os.getenv("OPENROUTER_API_KEY_2"):
        proveedores.append((
            "OpenRouter #2 (openrouter/free)",
            lambda: llamar_openai_compatible(
                "https://openrouter.ai/api/v1/chat/completions",
                os.getenv("OPENROUTER_API_KEY_2"),
                "openrouter/free",
                prompt,
                or_headers,
            ),
        ))
    if os.getenv("GEMINI_API_KEY"):
        proveedores.append((
            "Gemini",
            lambda: llamar_gemini(os.getenv("GEMINI_API_KEY"), prompt),
        ))

    if not proveedores:
        raise RuntimeError("No hay API keys configuradas en las variables de entorno.")

    errores = []
    for nombre, fn in proveedores:
        try:
            print(f"[1/6] Generando guion con {nombre}...")
            raw = fn()
            data = extraer_json(raw)
            data["titulo"] = limpiar_moneda(data["titulo"])
            data["guion"] = limpiar_moneda(data["guion"])
            if data.get("voz") not in VOCES_CANDIDATAS:
                data["voz"] = "es-AR-TomasNeural"
            print(f"  -> Guion generado con {nombre}: {data['titulo']}")
            return data
        except Exception as e:
            print(f"  -> Falló {nombre}: {e}")
            errores.append(f"{nombre}: {e}")

    raise RuntimeError("Todos los proveedores fallaron:\n" + "\n".join(errores))


def sintetizar_voz_natural(texto, voz):
    print(f"[2/6] Sintetizando voz natural ({voz})...")
    cfg = VOCES_CANDIDATAS[voz]
    mp3_path = os.path.join(PUBLIC_DIR, "voz.mp3")
    wav_public = os.path.join(PUBLIC_DIR, "voz.wav")
    wav_audio = os.path.join(AUDIO_DIR, "voz.wav")

    with open(os.path.join(BASE_DIR, "guion.txt"), "w", encoding="utf-8") as f:
        f.write(texto + "\n")

    subprocess.run(
        [
            shutil.which("edge-tts") or "/home/daniel/venv/bin/edge-tts",
            "--voice", voz,
            f"--rate={cfg['rate']}",
            f"--pitch={cfg['pitch']}",
            "--text", texto,
            "--write-media", mp3_path,
        ],
        check=True,
    )

    subprocess.run(
        [
            "ffmpeg", "-y", "-i", mp3_path,
            "-af", "highpass=f=80,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar", "16000", "-ac", "1", wav_public,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    shutil.copy2(wav_public, wav_audio)
    return wav_public


def generar_subtitulos_whisper(wav_path):
    print("[3/6] Generando marcas de tiempo por palabra con Whisper...")
    salida_json = os.path.join(SUBTITULOS_DIR, "voz.json")

    import numpy as np
    from faster_whisper import WhisperModel

    pcm = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", wav_path, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
        capture_output=True,
        check=True,
    ).stdout
    audio_np = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0

    model = WhisperModel("base", device="cpu", compute_type="int8")
    segments_iter, _ = model.transcribe(audio_np, language="es", word_timestamps=True)
    segments = []
    for idx, seg in enumerate(segments_iter):
        words = [
            {
                "word": w.word.strip(),
                "start": round(float(w.start), 3),
                "end": round(float(w.end), 3),
            }
            for w in (seg.words or [])
            if w.word.strip()
        ]
        segments.append({
            "id": idx,
            "start": round(float(seg.start), 3),
            "end": round(float(seg.end), 3),
            "text": seg.text.strip(),
            "words": words,
        })
    payload = {"language": "es", "segments": segments}

    with open(salida_json, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    duracion = max((s["end"] for s in payload["segments"]), default=0.0)
    print(f"  -> Subtítulos guardados en {salida_json} (duración: {duracion:.2f}s)")
    return duracion


def auditar_con_earshot(wav_path):
    print("[4/6] Auditando audio con earshot...")
    venv_py = os.path.expanduser("~/.earshot-venv/bin/python")
    py_bin = venv_py if os.path.exists(venv_py) else "python3"
    auditor = os.path.join(BASE_DIR, "auditar_audio.py")

    res = subprocess.run([py_bin, auditor, wav_path], capture_output=True, text=True, check=True)
    salida = res.stdout.strip()
    print(f"  -> {salida}")
    return salida


def descargar_visuales_openverse(queries):
    print("[5/6] Descargando visuales abiertos desde Openverse...")
    for f in glob.glob(os.path.join(OPENVERSE_DIR, "*")):
        if os.path.isfile(f):
            os.remove(f)

    script_ov = os.path.join(BASE_DIR, "buscar_openverse.py")
    for q in queries[:4]:
        subprocess.run(["python3", script_ov, q, OPENVERSE_DIR], check=False)

    imgs = sorted(glob.glob(os.path.join(OPENVERSE_DIR, "*")))
    print(f"  -> Total imágenes disponibles en public/openverse: {len(imgs)}")
    return imgs



def preparar_medios_mixtos(data, imgs_openverse):
    import urllib.parse, urllib.request
    print("[5b/6] Preparando mezcla de videos reales libres y dibujos IA...")
    estilo_path = os.path.join(BASE_DIR, "memoria", "estilo_produccion.json")
    estilo = {}
    if os.path.isfile(estilo_path):
        try:
            with open(estilo_path, "r", encoding="utf-8") as f:
                estilo = json.load(f)
        except Exception:
            estilo = {}

    dur_corte = float(estilo.get("duracion_corte_seg", 3.5) or 3.5)
    queries = (
        data.get("queries_openverse")
        or estilo.get("queries_video_default")
        or ["person working focused morning light", "minimalist desk notebook coffee", "calm walk city street habits", "writing journal planning goals"]
    )

    clips_dir = os.path.join(PUBLIC_DIR, "clips_reales")
    ia_dir = os.path.join(PUBLIC_DIR, "dibujos_ia")
    os.makedirs(clips_dir, exist_ok=True)
    os.makedirs(ia_dir, exist_ok=True)

    for folder in (clips_dir, ia_dir):
        for f in glob.glob(os.path.join(folder, "*")):
            if os.path.isfile(f):
                os.remove(f)

    videos_rel = []
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    pixabay_key = os.environ.get("PIXABAY_API_KEY", "").strip()

    for idx, q in enumerate(queries[:4]):
        if len(videos_rel) >= 3:
            break
        raw_mp4 = os.path.join(clips_dir, f"raw_{idx}.mp4")
        out_mp4 = os.path.join(clips_dir, f"clip_{idx}.mp4")
        descargado = False

        if pexels_key and not descargado:
            try:
                url = f"https://api.pexels.com/videos/search?query={urllib.parse.quote(q)}&orientation=portrait&per_page=3"
                req = urllib.request.Request(url, headers={"Authorization": pexels_key, "User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                for v in payload.get("videos", []):
                    vfiles = [vf for vf in v.get("video_files", []) if vf.get("file_type") == "video/mp4" and vf.get("link")]
                    vfiles.sort(key=lambda x: abs((x.get("width") or 720) - 720))
                    if vfiles:
                        urllib.request.urlretrieve(vfiles[0]["link"], raw_mp4)
                        descargado = True
                        break
            except Exception as e:
                print(f"Aviso Pexels ({q}): {e}")

        if pixabay_key and not descargado:
            try:
                url = f"https://pixabay.com/api/videos/?key={urllib.parse.quote(pixabay_key)}&q={urllib.parse.quote(q)}&per_page=3"
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=20) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                for h in payload.get("hits", []):
                    vids = h.get("videos", {})
                    cand = vids.get("medium") or vids.get("small") or vids.get("tiny")
                    if cand and cand.get("url"):
                        urllib.request.urlretrieve(cand["url"], raw_mp4)
                        descargado = True
                        break
            except Exception as e:
                print(f"Aviso Pixabay ({q}): {e}")

        if descargado and os.path.isfile(raw_mp4):
            cmd = [
                "ffmpeg", "-y", "-v", "error", "-i", raw_mp4,
                "-t", str(max(4.0, dur_corte + 1.5)),
                "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
                "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                out_mp4
            ]
            res = subprocess.run(cmd, check=False)
            if os.path.isfile(raw_mp4):
                os.remove(raw_mp4)
            if res.returncode == 0 and os.path.isfile(out_mp4):
                videos_rel.append(f"clips_reales/clip_{idx}.mp4")

    dibujos_rel = []
    for idx, q in enumerate(queries[:4]):
        if len(dibujos_rel) >= 3:
            break
        out_img = os.path.join(ia_dir, f"dibujo_{idx}.jpg")
        prompt_ia = f"minimalist editorial digital illustration, clean flat vector art style, warm moody lighting, {q}, vertical 9:16 composition, no text"
        try:
            url = f"https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt_ia)}?width=768&height=1344&nologo=true&seed={100 + idx}"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=25) as resp:
                img_bytes = resp.read()
            if img_bytes and len(img_bytes) > 4096:
                with open(out_img, "wb") as f:
                    f.write(img_bytes)
                dibujos_rel.append(f"dibujos_ia/dibujo_{idx}.jpg")
        except Exception as e:
            print(f"Aviso dibujo IA ({q}): {e}")

    if not dibujos_rel and imgs_openverse:
        for p_img in imgs_openverse[:4]:
            dibujos_rel.append(f"openverse/{os.path.basename(p_img)}")

    items = []
    max_len = max(len(videos_rel), len(dibujos_rel))
    for i in range(max_len):
        if i < len(videos_rel):
            items.append({"tipo": "video", "archivo": videos_rel[i]})
        if i < len(dibujos_rel):
            items.append({"tipo": "imagen", "archivo": dibujos_rel[i]})

    manifest = {
        "duracion_corte_seg": dur_corte,
        "items": items,
    }
    manifest_path = os.path.join(PUBLIC_DIR, "media_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"  -> Manifiesto mixto guardado: {len(videos_rel)} videos reales + {len(dibujos_rel)} dibujos/imagenes")

def actualizar_memoria(data, auditoria_txt, duracion):
    print("[6/6] Actualizando palacio mental en memoria/...")
    fecha = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    temas_path = os.path.join(MEMORIA_DIR, "temas_usados.md")
    with open(temas_path, "a", encoding="utf-8") as f:
        f.write(f"\n- [{fecha}] **{data['titulo']}**: {data['tema_resumen']}")

    historial_path = os.path.join(MEMORIA_DIR, "historial_renders.md")
    with open(historial_path, "a", encoding="utf-8") as f:
        f.write(
            f"\n- [{fecha}] `{data['titulo']}` | Voz: `{data['voz']}` | "
            f"Duración: {duracion:.2f}s | Auditoría: {auditoria_txt}"
        )

    meta_path = os.path.join(BASE_DIR, "ultimo_short_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "fecha": fecha,
                "titulo": data["titulo"],
                "tema_resumen": data["tema_resumen"],
                "voz": data["voz"],
                "duracion": duracion,
                "hashtags": data.get("hashtags", []),
            },
            f,
            ensure_ascii=False,
            indent=2,
        )


def main():
    data = generar_guion_con_fallback()
    wav_path = sintetizar_voz_natural(data["guion"], data["voz"])

    sfx_script = os.path.join(BASE_DIR, "src", "preparar_assets.py")
    if os.path.exists(sfx_script):
        subprocess.run(["python3", sfx_script], check=False)

    duracion = generar_subtitulos_whisper(wav_path)
    auditoria = auditar_con_earshot(wav_path)
    imgs_ov = descargar_visuales_openverse(data.get("queries_openverse", ["minimalist workspace focus"]))
    preparar_medios_mixtos(data, imgs_ov)
    actualizar_memoria(data, auditoria, duracion)
    print("Pipeline completado correctamente.")


if __name__ == "__main__":
    main()
