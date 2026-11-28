import sys, wave, numpy as np
from earshot import Detector

ruta = sys.argv[1]
with wave.open(ruta, "rb") as wf:
    sr = wf.getframerate()
    frames = wf.readframes(wf.getnframes())
    audio = np.frombuffer(frames, dtype=np.int16)

det = Detector(sample_rate=sr)
frame_len = int(sr * 0.02)
voz_frames = sum(
    1 for i in range(0, len(audio) - frame_len, frame_len)
    if det.process_frame(audio[i:i+frame_len].tobytes())
)
total_frames = max(1, len(audio) // frame_len)
duracion = len(audio) / sr
print(f"Duracion: {duracion:.2f}s | Actividad de voz: {voz_frames/total_frames*100:.1f}%")
