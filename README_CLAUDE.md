# Estilo Visual Renovado: Alta Retención, Valor Real y Sonido Sincronizado

## Especificaciones Técnicas
- Resolución: 1080x1920 (9:16), 30 fps.
- Duración: Exacta a la duración real de `audio/voz.wav` (+ 1 segundo de cierre).
- Motor: Remotion (React + SVG/CSS animado por frames).

## Mecánica de Retención y Narrativa
- **Gancho directo (0s–3s):** Choque inmediato con el error más común, sin preámbulos lentos.
- **Ritmo ágil con micro-giros cada ~8–12s:** Mantener el video compacto y dinámico (~40–55 segundos), cambiando de foco o sumando piezas nuevas antes de que aparezca el cansancio.
- **Valor práctico primero, libro como siguiente paso:** Entregar una regla aplicable hoy mismo sin gastar nada, y presentar **Hábitos Exitosos** como el siguiente paso lógico para ordenar todo el sistema y sostener varios hábitos sin recaer.
- **Acumulación visual acorde a lo que se narra:** Ir sumando íconos, tarjetas, ilustraciones o ejemplos concretos cada pocos segundos según `subtitulos/voz.json`, alternando zoom suave (*zoom in*) y alejamiento (*zoom out*) para pasar de una idea a otra.
- **Subtítulos tipo karaoke en el tercio superior:** Bloques cortos de 3 a 4 palabras sincronizados con `subtitulos/voz.json`, resaltando la palabra activa con claridad.

## Sonido Dinámico, Variado y Sincronizado
- **Prohibido meter pitidos o sonidos fuera de lugar.** Cada efecto debe corresponder a un movimiento o aparición real en pantalla.
- **Variar los sonidos según el momento:** Tecleo para escritura/planificación/pasos; distintos efectos clásicos de edición/redes (*pops*, *clicks*, *swishes* o acentos suaves) rotando en cada aparición o cambio; *whooshes* suaves ligados a zooms y alejamientos, mezclados sin tapar `audio/voz.wav`.
