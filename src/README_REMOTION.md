# Short v1 — hábitos mínimos y rutina completa

Composición Remotion vertical 1080×1920 a 30 fps. La duración se calcula como la voz real más un segundo de cierre. El montaje abre con el abandono al día 3, muestra el tamaño excesivo como problema, ofrece la prueba gratuita de hoy, compara 30 páginas con 2 y una hora con 10 minutos, representa la preparación de la noche anterior y termina con un mapa visual hacia Hábitos Exitosos.

## Entradas que necesita

El proyecto llegó con `audio/` y `subtitulos/` vacíos. Para renderizar, agregá:

- `audio/voz.wav`: narración en WAV.
- `subtitulos/voz.json`: palabras con sus tiempos reales en segundos.

Cuando estén, instalá dependencias y abrí el estudio. `npm run studio` primero copia la voz a `public/voz.wav` y genera whoosh, pop, click y tecleo sin pitidos:

```bash
npm install
npm run studio
```

Para exportar el MP4:

```bash
npm run render
```

La salida queda en `salida/short_final.mp4`.

Los cambios de escena y efectos se atan a palabras del guion buscadas dentro de `voz.json`. Subtítulos de hasta cuatro palabras resaltan la palabra activa arriba. El zoom es breve y alterna acercamiento/alejamiento al cambiar la idea; las ilustraciones se mantienen serenas una vez que comunican el punto.
