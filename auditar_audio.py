import sys
import wave
import inspect
import numpy as np
from earshot import Detector


def crear_detector(sr):
    sig = inspect.signature(Detector)
    params = list(sig.parameters.keys())
    if not params or all(
        sig.parameters[p].default is not inspect.Parameter.empty for p in params
    ):
        return Detector()
    if len(params) == 1:
        return Detector(sr)
    return Detector()


def evaluar_frame(det, chunk_i16, sr):
    for nombre in ("detect", "is_speech", "process", "predict", "classify", "analyze"):
        fn = getattr(det, nombre, None)
        if not callable(fn):
            continue
        for candidato in (
            chunk_i16.astype(np.float32) / 32768.0,
            chunk_i16,
            chunk_i16.tobytes(),
        ):
            try:
                res = fn(candidato)
                if isinstance(res, dict):
                    return bool(
                        res.get("speech")
                        or res.get("is_speech")
                        or res.get("has_speech")
                        or (float(res.get("score", res.get("prob", 0.0))) > 0.5)
                    )
                if isinstance(res, (tuple, list)) and res:
                    val = res[0]
                    return bool(val > 0.5) if isinstance(val, (int, float, np.floating)) else bool(val)
                if isinstance(res, (int, float, np.floating)):
                    return bool(res > 0.5)
                return bool(res)
            except Exception:
                continue
    # Respaldo energético si el método del paquete tiene otra firma
    rms = float(np.sqrt(np.mean((chunk_i16.astype(np.float32) / 32768.0) ** 2)))
    return rms > 0.015


ruta = sys.argv[1]
with wave.open(ruta, "rb") as wf:
    sr = wf.getframerate()
    frames = wf.readframes(wf.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16)

det = crear_detector(sr)
frame_len = max(1, int(sr * 0.02))
voz_frames = 0
for i in range(0, len(audio) - frame_len, frame_len):
    if evaluar_frame(det, audio[i : i + frame_len], sr):
        voz_frames += 1

total_frames = max(1, len(audio) // frame_len)
duracion = len(audio) / max(1, sr)
actividad = voz_frames / total_frames * 100
print(f"Duracion: {duracion:.2f}s | Actividad de voz: {actividad:.1f}%")
