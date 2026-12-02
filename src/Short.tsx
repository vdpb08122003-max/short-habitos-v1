import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  interpolate,
  spring,
  staticFile,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
  Img,
  OffthreadVideo,
} from 'remotion';
import subtitleJson from '../subtitulos/voz.json';
import mediaManifest from '../public/media_manifest.json';
import {PALETTES, mixPalette, Palette, PaletteName, FONTS, withAlpha} from './theme';

type Word = {word: string; start: number; end: number};
type Caption = {words: Word[]; start: number; end: number};
type SceneTag = {text: string; cue?: string};
type Icon =
  | 'seed'
  | 'clock'
  | 'screens'
  | 'tag'
  | 'checklist'
  | 'path'
  | 'shield'
  | 'book'
  | 'calendar';
type SceneSpec = {
  fallback: number;
  cue?: string;
  kicker: string;
  headline: string;
  icon: Icon;
  tags: SceneTag[];
  palette: PaletteName;
};
type Scene = SceneSpec & {at: number; phase: number};

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const wordTime = (token: string): number | null => {
  const wanted = normalize(token);
  for (const segment of subtitleJson.segments as {words?: unknown; start?: unknown}[]) {
    for (const word of (segment.words ?? []) as Word[]) {
      if (normalize(word.word) === wanted) return Number(word.start);
    }
  }
  return null;
};

/* ------------------------------------------------------------------ */
/* Escenas                                                            */
/* ------------------------------------------------------------------ */

const SCENE_SPECS: SceneSpec[] = [
  // --- 0-10s: gancho de contraste (fría) ----------------------------
  {
    fallback: 2.0,
    kicker: 'EL GANCHO',
    headline: 'EMPEZÁS CON TODO',
    icon: 'seed',
    palette: 'cold',
    tags: [
      {text: 'DÍA 1', cue: 'Empezás'},
      {text: 'CON TODO'},
    ],
  },
  {
    fallback: 6.0,
    kicker: 'EL GANCHO',
    headline: '3 DÍAS DESPUÉS: NADA',
    icon: 'clock',
    palette: 'cold',
    tags: [
      {text: 'DÍA 3', cue: 'Tres'},
      {text: 'NADA'},
    ],
  },
  // --- 10-25s: reencuadre (fría→cálida) -----------------------------
  {
    fallback: 13.0,
    kicker: 'RECUADRE',
    headline: 'NO ES UN GOLPE DE MOTIVACIÓN',
    icon: 'screens',
    palette: 'cold',
    tags: [{text: 'ILUSIÓN', cue: 'motivación'}],
  },
  {
    fallback: 19.0,
    kicker: 'RECUADRE',
    headline: 'ES UN SISTEMA QUE SOSTIENE',
    icon: 'checklist',
    palette: 'warm',
    tags: [{text: 'SISTEMA', cue: 'sistema'}, {text: 'EN CHICO'}],
  },
  // --- 25-40s: proceso sano (cálida) --------------------------------
  {
    fallback: 28.0,
    kicker: 'PROCESO SANO',
    headline: 'AVANZÁ SIN PRISA',
    icon: 'path',
    palette: 'warm',
    tags: [{text: 'SIN PRISA', cue: 'Avanzá'}, {text: 'CONSTANCIA'}],
  },
  {
    fallback: 34.0,
    kicker: 'PROCESO SANO',
    headline: 'PASO CHICO > SALTO GRANDE',
    icon: 'checklist',
    palette: 'warm',
    tags: [{text: '1 PASO', cue: 'paso'}, {text: 'NO UN SALTO'}],
  },
  // --- 40-72s: trampa de la inmediatez (fría) -----------------------
  {
    fallback: 44.0,
    kicker: 'LA TRAMPA',
    headline: 'BUSCÁS RESULTADO RÁPIDO',
    icon: 'clock',
    palette: 'cold',
    tags: [{text: 'RÁPIDO', cue: 'resultado'}],
  },
  {
    fallback: 52.0,
    kicker: 'LA TRAMPA',
    headline: 'LA DISTRACCIÓN TE GANA',
    icon: 'screens',
    palette: 'cold',
    tags: [{text: 'FEED', cue: 'distracción'}, {text: 'ROBA EL MINUTO'}],
  },
  {
    fallback: 60.0,
    kicker: 'LA TRAMPA',
    headline: 'EXIGÍS LO MISMO EN LA VIDA REAL',
    icon: 'tag',
    palette: 'cold',
    tags: [{text: 'EXIGENCIA', cue: 'exigís'}, {text: 'VIDA REAL'}],
  },
  {
    fallback: 68.0,
    kicker: 'LA TRAMPA',
    headline: 'AHÍ SE ROMPE EL SISTEMA',
    icon: 'path',
    palette: 'cold',
    tags: [{text: 'ROMPIÓ', cue: 'rompe'}, {text: 'DESDE CERO'}],
  },
  // --- 72-92s: constancia ante los fallos (cálida) ------------------
  {
    fallback: 76.0,
    kicker: 'CONSTANCIA',
    headline: 'DÍAS FLOJOS ≠ FRACASO',
    icon: 'shield',
    palette: 'warm',
    tags: [{text: 'DÍA FLOJO', cue: 'flojos'}, {text: 'NO ES FRACASO'}],
  },
  {
    fallback: 84.0,
    kicker: 'CONSTANCIA',
    headline: 'SEGUÍ, AUNQUE SEA LENTO',
    icon: 'path',
    palette: 'warm',
    tags: [{text: 'NO PARES', cue: 'Seguí'}, {text: 'AUNQUE SEA LENTO'}],
  },
  // --- 92-115s: cierre + CTA (cálida+) ------------------------------
  {
    fallback: 96.0,
    kicker: 'CIERRE',
    headline: 'SE CONSTRUYE TODOS LOS DÍAS',
    icon: 'calendar',
    palette: 'warm',
    tags: [{text: 'DIARIO', cue: 'todos'}, {text: 'TODOS LOS DÍAS'}],
  },
  {
    fallback: 106.0,
    kicker: 'EL SIGUIENTE PASO',
    headline: 'HÁBITOS EXITOSOS',
    icon: 'book',
    palette: 'warm',
    tags: [{text: 'E-BOOK', cue: 'Hábitos'}, {text: 'ENLACE EN PERFIL'}],
  },
];

const SCENES: Scene[] = SCENE_SPECS.map(
  (scene, phase) => ({...scene, phase, at: scene.cue ? (wordTime(scene.cue) ?? scene.fallback) : scene.fallback})
).sort((a, b) => a.at - b.at).map((scene, phase) => ({...scene, phase}));

/* ------------------------------------------------------------------ */
/* Sonido                                                             */
/* ------------------------------------------------------------------ */

const SOUND_CUES: {type: 'pop' | 'click' | 'typing'; word: string}[] = [
  {type: 'pop', word: 'Tres'},
  {type: 'pop', word: 'paso'},
  {type: 'click', word: 'resultado'},
  {type: 'click', word: 'distracción'},
  {type: 'typing', word: 'sistema'},
  {type: 'typing', word: 'construye'},
  {type: 'pop', word: 'Hábitos'},
];

/* ------------------------------------------------------------------ */
/* Subtítulos karaoke                                                 */
/* ------------------------------------------------------------------ */

const makeCaptions = (): Caption[] => {
  const out: Caption[] = [];
  for (const segment of subtitleJson.segments as Caption[]) {
    let group: Word[] = [];
    const flush = () => {
      if (group.length) {
        out.push({words: group, start: group[0].start, end: group[group.length - 1].end});
        group = [];
      }
    };
    for (const raw of segment.words as Word[]) {
      const word = raw.word.trim();
      if (!word) continue;
      if (
        group.length &&
        (group.length >= 4 ||
          raw.start - group[group.length - 1].end > 0.33 ||
          /[.!?]$/.test(group[group.length - 1].word))
      ) {
        flush();
      }
      group.push({...raw, word});
    }
    flush();
  }
  return out;
};

const CAPTIONS = makeCaptions();

const clamp = (v: number) => Math.max(0, Math.min(1, v));

// Fade + subida suave; duración mínima de 1 frame para no romper interpolate.
const enter = (frame: number, duration = 20) =>
  interpolate(frame, [0, Math.max(1, duration)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

/* ------------------------------------------------------------------ */
/* Silueta de fondo (persona, muy sutil)                              */
/* ------------------------------------------------------------------ */

const Silhouette = ({name, color, progress}: {name: Icon; color: string; progress: number}) => {
  const op = interpolate(progress, [0, 1], [0, 0.10], {extrapolateLeft: 'clamp'});
  return (
    <g opacity={op} filter="url(#soft)" transform={`translate(540 1430) scale(1.55) translate(-540 -1430)`}>
      <circle cx="0" cy="-64" r="44" fill={color} stroke="none"/>
      <path d="M-100 52 C-100 -10 -45 -34 0 -34 C45 -34 100 -10 100 52 Z" fill={color} stroke="none"/>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Íconos centrados (línea limpia, sin círculos concéntricos genéricos)*/
/* ------------------------------------------------------------------ */

const IconArt = ({icon, color, frame}: {icon: Icon; color: string; frame: number}) => {
  const s = spring({frame, fps: 30, config: {damping: 13, stiffness: 150, mass: 0.6}});
  const scale = interpolate(s, [0, 1], [0.82, 1]);
  const op = interpolate(frame, [0, 8], [0, 1], {extrapolateRight: 'clamp'});
  const base = `translate(540 900) scale(${scale}) translate(-540 -900)`;

  const render = (icon: Icon) => {
    switch (icon) {
      case 'seed': {
        return (
          <>
            <path d="M370 1090 H710" strokeWidth={10} />
            <path d="M540 1090 C540 1010 540 940 540 870" strokeWidth={9} />
            <path d="M540 975 C470 975 435 915 458 872 C522 872 558 908 540 975 Z" fill={`${color}1f`} />
            <path d="M540 928 C610 928 648 868 622 820 C562 820 522 860 540 928 Z" fill={`${color}1f`} />
          </>
        );
      }
      case 'clock': {
        return (
          <>
            <circle cx="540" cy="900" r="148" />
            <path d="M540 900 V800" strokeWidth={9} />
            <path d="M540 900 H610" strokeWidth={6} />
            <circle cx="540" cy="900" r="10" fill={color} stroke="none" />
            <path d="M540 766 V784 M674 900 H656 M540 1034 V1016 M406 900 H424" />
          </>
        );
      }
      case 'screens': {
        return (
          <>
            <rect x="335" y="772" width="290" height="190" rx="18" />
            <path d="M490 962 V1002 M395 1002 H625" />
            <rect x="610" y="865" width="150" height="240" rx="22" />
            <path d="M645 895 H725" />
            <circle cx="684" cy="950" r="10" fill={color} stroke="none" />
            <circle cx="684" cy="990" r="10" fill={`${color}66`} stroke="none" />
            <circle cx="684" cy="1030" r="10" fill={`${color}33`} stroke="none" />
            <path d="M645 1075 H725" />
          </>
        );
      }
      case 'tag': {
        return (
          <>
            <path d="M420 800 L600 800 L720 920 L600 1040 L420 1040 Z" fill={`${color}14`} />
            <circle cx="485" cy="865" r="16" fill={`${color}44`} stroke="none" />
            <path d="M520 918 H640" />
          </>
        );
      }
      case 'checklist': {
        return (
          <>
            <rect x="420" y="760" width="240" height="300" rx="20" fill={`${color}12`} />
            <rect x="510" y="736" width="60" height="42" rx="14" fill="#1b1f2e" />
            <path d="M460 850 l14 14 26 -30" strokeWidth={9} />
            <path d="M520 864 H620" strokeWidth={6} />
            <path d="M460 928 l14 14 26 -30" strokeWidth={9} />
            <path d="M520 942 H620" strokeWidth={6} />
            <path d="M460 1006 l14 14 26 -30" strokeWidth={9} />
            <path d="M520 1020 H620" strokeWidth={6} />
          </>
        );
      }
      case 'path': {
        return (
          <>
            <path d="M360 1080 C360 940 500 1050 540 915 S700 820 700 995" strokeDasharray="4 26" />
            <circle cx="360" cy="1080" r="18" fill={color} stroke="none" />
            <circle cx="540" cy="915" r="18" fill={color} stroke="none" />
            <circle cx="700" cy="995" r="18" fill={color} stroke="none" />
            <path d="M668 984 L702 995 L672 1014" fill="none" strokeWidth={9} />
          </>
        );
      }
      case 'shield': {
        return (
          <>
            <path d="M540 760 L690 812 V925 C690 1032 612 1085 540 1110 C468 1085 390 1032 390 925 V812 Z" fill={`${color}18`} />
            <path d="M486 914 l36 36 76 -84" strokeWidth={14} />
          </>
        );
      }
      case 'book': {
        return (
          <>
            <path d="M540 800 Q470 772 400 800 V1058 Q470 1030 540 1062 Q610 1030 680 1058 V800 Q610 772 540 800 Z" fill={`${color}14`} />
            <path d="M540 800 V1062" />
            <path d="M432 870 H505 M432 912 H505 M575 870 H648 M575 912 H648" strokeWidth={7} />
            <path d="M470 984 l26 26 60 -70" strokeWidth={12} />
          </>
        );
      }
      case 'calendar': {
        return (
          <>
            <rect x="400" y="800" width="280" height="250" rx="22" fill={`${color}12`} />
            <path d="M400 880 H680 M466 768 V820 M614 768 V820" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect
                key={i}
                x={440 + (i % 3) * 75}
                y={930 + Math.floor(i / 3) * 62}
                width="34"
                height="34"
                rx="8"
                fill="none"
                stroke={color}
                strokeWidth="6"
                opacity={i === 5 ? 1 : 0.3}
              />
            ))}
          </>
        );
      }
    }
  };

  return (
    <g
      opacity={op}
      transform={base}
      fill="none"
      stroke={color}
      strokeWidth={8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <filter id="soft"><feGaussianBlur stdDeviation="8" /></filter>
      </defs>
      {render(icon)}
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Arte de escena (glow, silueta, ícono)                              */
/* ------------------------------------------------------------------ */

const Artwork = ({scene, frame, fps, pal}: {scene: Scene; frame: number; fps: number; pal: Palette}) => {
  const local = frame - Math.round(scene.at * fps);
  const entry = spring({frame: local, fps, config: {damping: 14, stiffness: 140, mass: 0.6}});
  return (
    <g>
      <circle cx="540" cy="900" r="520" fill="url(#glow)" opacity={0.5} />
      <Silhouette name={scene.icon} color={pal.accent} progress={entry} />
      <IconArt icon={scene.icon} color={pal.accent} frame={local} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Subtítulos karaoke                                                 */
/* ------------------------------------------------------------------ */

const Captions = ({seconds, frame, pal}: {seconds: number; frame: number; pal: Palette}) => {
  const caption = CAPTIONS.find((c) => seconds >= c.start && seconds <= c.end);
  if (!caption) return null;
  const active = caption.words.findIndex((w) => seconds >= w.start && seconds < w.end);
  const fill = clamp((seconds - caption.start) / Math.max(0.001, caption.end - caption.start));
  const entry = spring({
    frame: frame - Math.round(caption.start * 30),
    fps: 30,
    config: {damping: 20, stiffness: 160, mass: 0.6},
  });
  const font = caption.words.map((w) => w.word.length).join('').length > 22 ? 44 : 50;
  return (
    <div
      style={{
        position: 'absolute',
        top: 150,
        left: 80,
        width: 920,
        minHeight: 125,
        padding: '20px 26px',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 24,
        background: `rgba(10, 14, 28, 0.62)`,
        border: `1px solid ${withAlpha(pal.accent, 0.45)}`,
        opacity: entry,
        transform: `translateY(${interpolate(entry, [0, 1], [14, 0])}px)`,
        fontFamily: FONTS.body,
      }}
    >
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 11, rowGap: 2, textAlign: 'center', lineHeight: 1.3}}>
        {caption.words.map((w, i) => {
          const on = i === active;
          return (
            <span
              key={`${w.start}-${i}`}
              style={{
                position: 'relative',
                whiteSpace: 'pre',
                fontFamily: FONTS.body,
                fontSize: font,
                fontWeight: on ? 900 : 700,
                letterSpacing: '-0.5px',
                color: on ? pal.accent : seconds >= w.start ? `rgba(255,255,255,0.92)` : `rgba(255,255,255,0.55)`, textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                paddingBottom: 5,
              }}
            >
              {w.word}
              {on && (
                <span
                  style={{
                    position: 'absolute',
                    left: 1,
                    right: 1,
                    bottom: 0,
                    height: 5,
                    borderRadius: 3,
                    background: `linear-gradient(90deg, ${pal.accent}, ${pal.alert})`,
                    transform: `scaleX(${0.15 + 0.85 * fill})`,
                    transformOrigin: 'left',
                  }}
                />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Efectos de sonido                                                  */
/* ------------------------------------------------------------------ */

const Sfx: React.FC = () => {
  const {fps} = useVideoConfig();
  return (
    <>
      {SCENES.slice(1).map((scene, i) => (
        <Sequence key={`whoosh-${i}`} from={Math.round(scene.at * fps)} durationInFrames={8}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.07} />
        </Sequence>
      ))}
      {SOUND_CUES.map((cue, i) => {
        const t = wordTime(cue.word);
        if (t === null) return null;
        const file = cue.type === 'typing' ? 'typing.wav' : cue.type === 'click' ? 'click.wav' : 'pop.wav';
        return (
          <Sequence key={`sfx-${i}`} from={Math.round(t * fps)} durationInFrames={cue.type === 'typing' ? 12 : 5}>
            <Audio src={staticFile(`sfx/${file}`)} volume={0.08} />
          </Sequence>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Partículas de fondo                                                */
/* ------------------------------------------------------------------ */

const ParticleField = ({frame, color, accent}: {frame: number; color: string; accent: string}) => {
  return (
    <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {Array.from({length: 26}, (_, i) => {
        const x = (i * 191 + 79) % 1080;
        const y = ((i * 311 + frame * (0.07 + (i % 3) * 0.018)) % 1990) - 40;
        const tw = Math.abs(Math.sin((frame * 0.03) + i)) ;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i % 4 === 0 ? 2.2 : 1.4}
            fill={i % 2 === 0 ? accent : color}
            opacity={0.06 + tw * 0.14}
          />
        );
      })}
    </svg>
  );
};

/* ------------------------------------------------------------------ */
/* Componente principal                                               */
/* ------------------------------------------------------------------ */

export const Short: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const seconds = frame / fps;

  // Escena activa por tiempo
  let idx = 0;
  for (let i = 0; i < SCENES.length; i++) {
    if (seconds >= SCENES[i].at) idx = i;
  }
  const scene = SCENES[idx];
  const prev = SCENES[Math.max(0, idx - 1)];

  const local = frame - Math.round(scene.at * fps);
  const blend = interpolate(local, [0, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pal = mixPalette(PALETTES[prev.palette], PALETTES[scene.palette], blend);

  const motion = spring({frame: local, fps, config: {damping: 14, stiffness: 140, mass: 0.6}});
  const sceneScale = interpolate(motion, [0, 1], [1.06, 1]);
  const sceneOpacity = interpolate(motion, [0, 1], [0.55, 1]);
  const progress = clamp(frame / Math.max(1, durationInFrames - 1));

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(180deg, ${pal.bgTop} 0%, ${pal.bgBottom} 100%)`,
        overflow: 'hidden',
        color: pal.text,
        fontFamily: FONTS.body,
      }}
    >
      <Audio src={staticFile('voz.wav')} />
      <Sfx />
      {(() => {
        const items = Array.isArray((mediaManifest as any)?.items) ? (mediaManifest as any).items : [];
        if (items.length === 0) return null;
        const cutSec = Math.max(1.8, Number((mediaManifest as any)?.duracion_corte_seg) || 2.5);
        const slot = Math.floor(seconds / cutSec);
        const current = items[slot % items.length];
        const cutFrames = Math.max(1, Math.round(cutSec * fps));
        const localFrame = frame - slot * cutFrames;
        const p = interpolate(localFrame, [0, cutFrames], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        const mode = slot % 6;
        const scale =
          mode === 0 ? interpolate(p, [0, 1], [1.02, 1.2]) :
          mode === 1 ? interpolate(p, [0, 1], [1.2, 1.02]) :
          mode === 2 ? interpolate(p, [0, 1], [1.08, 1.18]) :
          mode === 3 ? interpolate(p, [0, 1], [1.16, 1.06]) :
          mode === 4 ? interpolate(p, [0, 1], [1.04, 1.17]) :
          interpolate(p, [0, 1], [1.15, 1.04]);
        const tx =
          mode === 0 ? interpolate(p, [0, 1], [-45, 45]) :
          mode === 1 ? interpolate(p, [0, 1], [45, -45]) :
          mode === 2 ? interpolate(p, [0, 1], [-35, 25]) :
          mode === 3 ? interpolate(p, [0, 1], [35, -25]) :
          mode === 4 ? interpolate(p, [0, 1], [-50, 30]) :
          interpolate(p, [0, 1], [50, -30]);
        const ty =
          mode === 0 ? interpolate(p, [0, 1], [-30, 35]) :
          mode === 1 ? interpolate(p, [0, 1], [30, -35]) :
          mode === 2 ? interpolate(p, [0, 1], [40, -40]) :
          mode === 3 ? interpolate(p, [0, 1], [-40, 40]) :
          mode === 4 ? interpolate(p, [0, 1], [25, -35]) :
          interpolate(p, [0, 1], [-25, 35]);
        const rot =
          mode === 0 ? interpolate(p, [0, 1], [-1.8, 1.8]) :
          mode === 1 ? interpolate(p, [0, 1], [1.8, -1.8]) :
          mode === 2 ? interpolate(p, [0, 1], [-1.4, 1.4]) :
          mode === 3 ? interpolate(p, [0, 1], [1.4, -1.4]) :
          mode === 4 ? interpolate(p, [0, 1], [-2.0, 1.2]) :
          interpolate(p, [0, 1], [2.0, -1.2]);
        const alpha = interpolate(localFrame, [0, 6, Math.max(7, cutFrames - 5), cutFrames], [0.2, 0.62, 0.62, 0.25], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        return (
          <div style={{position: 'absolute', inset: 0, overflow: 'hidden', opacity: alpha}}>
            <div
              style={{
                width: '100%',
                height: '100%',
                transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale}) rotate(${rot}deg)`,
              }}
            >
              {current.tipo === 'video' ? (
                <OffthreadVideo
                  src={staticFile(current.archivo)}
                  muted
                  style={{width: '100%', height: '100%', objectFit: 'cover'}}
                />
              ) : (
                <Img
                  src={staticFile(current.archivo)}
                  style={{width: '100%', height: '100%', objectFit: 'cover'}}
                />
              )}
            </div>
            <div style={{position: 'absolute', inset: 0, background: 'rgba(6, 10, 18, 0.30)'}} />
          </div>
        );
      })()}
      <ParticleField frame={frame} color={pal.text} accent={pal.accent} />

      <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{position: 'absolute', inset: 0}}>
        <defs>
          <radialGradient id="glow">
            <stop stopColor={pal.glow} stopOpacity="0.42" />
            <stop offset="1" stopColor={pal.glow} stopOpacity="0" />
          </radialGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="10" /></filter>
        </defs>
        <circle cx="540" cy="900" r="520" fill="url(#glow)" opacity={0.35} />
        <Artwork scene={scene} frame={frame} fps={fps} pal={pal} />
      </svg>

      {/* Marca, arriba izquierda */}
      <div style={{position: 'absolute', top: 64, left: 70, display: 'flex', alignItems: 'center', gap: 12}}>
        <span style={{width: 10, height: 40, borderRadius: 9, background: `linear-gradient(180deg, ${pal.accent}, ${pal.alert})`}} />
        <span style={{fontSize: 15, fontWeight: 900, letterSpacing: 6, color: withAlpha(pal.text, 0.9), fontFamily: FONTS.display}}>
          HÁBITOS EXITOSOS
        </span>
      </div>

      {/* Kicker + titular conceptual (zona superior-central) */}
      <div
        key={`head-${scene.phase}`}
        style={{
          position: 'absolute',
          top: 470,
          width: 1080,
          textAlign: 'center',
          opacity: interpolate(motion, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(motion, [0, 1], [10, 0])}px)`,
        }}
      >
        <div style={{fontSize: 16, fontWeight: 900, letterSpacing: 5, color: pal.accent, marginBottom: 12, textTransform: 'uppercase'}}>
          {scene.kicker}
        </div>
        <div style={{fontFamily: FONTS.display, fontSize: 54, fontWeight: 900, letterSpacing: 1.0, color: pal.text, lineHeight: 1.08, padding: '0 64px', textShadow: '0 4px 20px rgba(0,0,0,0.75)'}}>
          {scene.headline}
        </div>
      </div>

      {/* Badges / etiquetas de concepto (centro) */}
      <div style={{position: 'absolute', top: 1155, left: 0, width: 1080, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 15}}>
        {scene.tags.map((tag, i) => {
          const a = enter(local - i * 7, 16);
          const pulse = Math.abs(Math.sin(frame * 0.05 + i)) * 12;
          return (
            <div key={tag.text} style={{opacity: a}}>
              <div
                style={{
                  position: 'relative',
                  padding: '13px 30px',
                  borderRadius: 999,
                  background: withAlpha(pal.accent, 0.14),
                  border: `1.5px solid ${withAlpha(pal.accent, 0.6)}`,
                  color: pal.text,
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: 1.6,
                  textTransform: 'uppercase',
                  boxShadow: `0 0 ${10 + pulse}px ${withAlpha(pal.accent, 0.35)}`,
                }}
              >
                <span style={{position: 'absolute', left: -12, top: '50%', transform: 'translateY(-50%)', width: 9, height: 9, borderRadius: '50%', background: pal.accent}} />
                {tag.text}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtítulos karaoke (zona superior) */}
      <Captions seconds={seconds} frame={frame} pal={pal} />

      {/* Barra de progreso inferior */}
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 70, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.12)'}}>
        <div style={{height: '100%', borderRadius: 2, background: `linear-gradient(90deg, ${pal.accent}, ${pal.alert})`, width: `${progress * 100}%`}} />
      </div>
    </AbsoluteFill>
  );
};