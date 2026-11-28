# Reglas de producción — Hábitos Exitosos

- **Idioma y público:** Español neutro/claro apto para audiencia amplia.
- **Regla editorial obligatoria:** Sustituir SIEMPRE la palabra "guaraní" (y referencias monetarias locales exclusivas) por "dinero" en guiones, subtítulos, locución y metadatos.
- **Formato de video:** Short vertical (9:16), duración objetivo de **90 a 115 segundos**.
- **Subtítulos:** Centrados en pantalla, resaltando la palabra activa en tiempo real.
- **Auditoría de audio:** Después de generar o convertir un `.wav` de locución/mezcla, ejecutar:
  `~/.earshot-venv/bin/python ~/short_habitos_v1/auditar_audio.py <archivo.wav>`
  para verificar duración y porcentaje de actividad de voz (`earshot`).
- **Efectos de sonido (SFX):** Si no hay librería externa de SFX, generar o mezclar efectos sutiles (transiciones, pops, énfasis) con `ffmpeg` o guardar archivos en `~/short_habitos_v1/public/sfx/` y sincronizarlos en Remotion.
- **Recursos visuales con Openverse:** Para buscar y descargar imágenes con licencia abierta para escenas o apoyos visuales del Short, ejecutar:
  `python3 ~/short_habitos_v1/buscar_openverse.py "<consulta>" ~/short_habitos_v1/public/openverse`
  y revisar las imágenes descargadas antes de integrarlas en Remotion.
