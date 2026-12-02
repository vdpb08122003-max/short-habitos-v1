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

type PropKind =
  | 'shovel'
  | 'money'
  | 'clock'
  | 'path'
  | 'brain'
  | 'target'
  | 'distraction'
  | 'key'
  | 'seed'
  | 'screens'
  | 'tag'
  | 'checklist'
  | 'shield'
  | 'book'
  | 'calendar';

const PROP_KEYWORDS: {kind: PropKind; words: string[]}[] = [
  {kind: 'shovel', words: ['pala', 'palas', 'cavar', 'excavar', 'tierra', 'pozo', 'hoyo']},
  {kind: 'money', words: ['dinero', 'plata', 'billete', 'billetes', 'ahorro', 'ahorrar', 'ganar', 'invertir', 'precio', 'costo']},
  {kind: 'clock', words: ['tiempo', 'hora', 'horas', 'minutos', 'tarde', 'pronto', 'rapido', 'lento', 'reloj', 'espera']},
  {kind: 'path', words: ['camino', 'ruta', 'sendero', 'avanzar', 'avanza', 'seguir', 'segui', 'rumbo', 'viaje']},
  {kind: 'brain', words: ['mente', 'mental', 'cerebro', 'pensar', 'piensa', 'idea', 'ideas', 'enfoque', 'foco', 'atencion']},
  {kind: 'target', words: ['meta', 'metas', 'objetivo', 'objetivos', 'blanco', 'logro', 'lograr', 'resultado', 'resultados']},
  {kind: 'distraction', words: ['distraccion', 'distracciones', 'distrae', 'ruido', 'excusa', 'excusas', 'trampa']},
  {kind: 'key', words: ['clave', 'llave', 'solucion', 'abrir', 'puerta', 'secreto', 'desbloquear']},
  {kind: 'seed', words: ['semilla', 'semillas', 'empezar', 'empezas', 'comenzar', 'origen', 'raiz', 'brotar']},
  {kind: 'checklist', words: ['habito', 'habitos', 'paso', 'pasos', 'sistema', 'rutina', 'disciplina', 'orden']},
  {kind: 'shield', words: ['proteger', 'defensa', 'limite', 'limites', 'resistir', 'firme']},
  {kind: 'book', words: ['aprender', 'leer', 'leccion', 'sabiduria', 'historia', 'libro']},
  {kind: 'calendar', words: ['dia', 'dias', 'diario', 'todos', 'semana', 'constancia', 'mes']},
];

const isSpeakingAt = (sec: number): boolean => {
  for (const segment of subtitleJson.segments as {
    start?: number;
    end?: number;
    words?: {word: string; start: number; end: number}[];
  }[]) {
    if (segment.words && segment.words.length > 0) {
      for (const w of segment.words) {
        if (sec >= w.start - 0.04 && sec <= w.end + 0.06) return true;
      }
    } else if (typeof segment.start === 'number' && typeof segment.end === 'number') {
      if (sec >= segment.start && sec <= segment.end) return true;
    }
  }
  return false;
};

const activeSpokenWord = (sec: number): string | null => {
  for (const segment of subtitleJson.segments as {
    words?: {word: string; start: number; end: number}[];
  }[]) {
    for (const w of segment.words ?? []) {
      if (sec >= w.start - 0.03 && sec <= w.end + 0.08) {
        return normalize(w.word);
      }
    }
  }
  return null;
};

const detectSpokenProp = (sec: number, fallbackIcon: Icon): PropKind => {
  // Busca en ventana reciente de los últimos 2.2s de audio hablado
  const recentWords: string[] = [];
  for (const segment of subtitleJson.segments as {
    words?: {word: string; start: number; end: number}[];
  }[]) {
    for (const w of segment.words ?? []) {
      if (w.start <= sec + 0.05 && w.end >= sec - 2.2) {
        recentWords.push(normalize(w.word));
      }
    }
  }
  for (let i = recentWords.length - 1; i >= 0; i--) {
    const nw = recentWords[i];
    for (const entry of PROP_KEYWORDS) {
      if (entry.words.includes(nw)) return entry.kind;
    }
  }
  return fallbackIcon;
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

/* -------------------------------------------------------------------------- */
/* Pizarra interactiva + Mini Presentador animado                             */
/* -------------------------------------------------------------------------- */

const PropArt = ({kind, color, frame}: {kind: PropKind; color: string; frame: number}) => {
  const pulse = 1 + Math.sin(frame * 0.14) * 0.035;
  const wiggle = Math.sin(frame * 0.18) * 4;
  return (
    <g
      transform={`translate(540, 925) scale(${pulse}) rotate(${wiggle})`}
      fill="none"
      stroke={color}
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'shovel' && (
        <g transform="rotate(-24)">
          {/* Mango de madera/trazo */}
          <line x1="-85" y1="85" x2="55" y2="-55" strokeWidth="10" />
          {/* Empuñadura en D */}
          <path d="M45 -65 L75 -95 L95 -75 L65 -45" strokeWidth="9" />
          {/* Cabeza de pala */}
          <path d="M-125 65 L-55 55 L-45 125 L-95 145 L-135 105 Z" fill={withAlpha(color, 0.22)} />
        </g>
      )}
      {kind === 'money' && (
        <g>
          <rect x="-125" y="-65" width="250" height="130" rx="18" fill={withAlpha(color, 0.16)} />
          <circle cx="0" cy="0" r="38" />
          <path d="M-12 -18 C-12 -28 12 -28 12 -16 C12 -4 -12 -2 -12 12 C-12 24 12 24 12 14" />
          <line x1="0" y1="-28" x2="0" y2="28" strokeWidth="6" />
        </g>
      )}
      {kind === 'clock' && (
        <g>
          <circle cx="0" cy="0" r="105" fill={withAlpha(color, 0.12)} />
          <line x1="0" y1="0" x2="0" y2="-62" />
          <line x1="0" y1="0" x2="48" y2="24" />
          <circle cx="0" cy="0" r="8" fill={color} />
        </g>
      )}
      {kind === 'path' && (
        <g>
          <path d="M-120 95 C-60 40 60 40 0 -10 C-60 -60 60 -95 120 -115" strokeDasharray="18 14" />
          <circle cx="-120" cy="95" r="12" fill={color} />
          <polygon points="120,-115 92,-118 108,-88" fill={color} />
        </g>
      )}
      {kind === 'brain' && (
        <g>
          <path
            d="M-10 85 L-10 25 C-65 25 -95 -10 -88 -55 C-82 -92 -42 -108 -5 -95 C32 -108 78 -90 86 -52 C95 -8 62 25 12 25 L12 85 Z"
            fill={withAlpha(color, 0.15)}
          />
          <path d="M-45 -45 C-25 -55 -15 -30 -35 -18" strokeWidth="6" />
          <path d="M35 -48 C55 -35 45 -12 25 -22" strokeWidth="6" />
        </g>
      )}
      {kind === 'target' && (
        <g>
          <circle cx="0" cy="0" r="105" />
          <circle cx="0" cy="0" r="68" />
          <circle cx="0" cy="0" r="32" fill={withAlpha(color, 0.25)} />
          <line x1="75" y1="-75" x2="15" y2="-15" />
          <polygon points="15,-15 22,-42 42,-22" fill={color} />
        </g>
      )}
      {kind === 'distraction' && (
        <g>
          <rect x="-110" y="-75" width="220" height="150" rx="18" />
          <line x1="-55" y1="-35" x2="55" y2="35" />
          <line x1="55" y1="-35" x2="-55" y2="35" />
        </g>
      )}
      {kind === 'key' && (
        <g transform="rotate(-20)">
          <circle cx="-65" cy="0" r="46" fill={withAlpha(color, 0.16)} />
          <line x1="-19" y1="0" x2="115" y2="0" />
          <line x1="75" y1="0" x2="75" y2="34" />
          <line x1="105" y1="0" x2="105" y2="34" />
        </g>
      )}
      {kind === 'seed' && (
        <g>
          <path d="M0 95 C-75 45 -70 -45 0 -105 C70 -45 75 45 0 95 Z" fill={withAlpha(color, 0.18)} />
          <line x1="0" y1="85" x2="0" y2="-75" strokeWidth="6" />
        </g>
      )}
      {kind === 'checklist' && (
        <g>
          <rect x="-95" y="-105" width="190" height="210" rx="18" />
          <polyline points="-62,-48 -46,-32 -20,-64" />
          <line x1="5" y1="-48" x2="65" y2="-48" />
          <polyline points="-62,8 -46,24 -20,-8" />
          <line x1="5" y1="8" x2="65" y2="8" />
          <line x1="-62" y1="62" x2="65" y2="62" />
        </g>
      )}
      {kind === 'shield' && (
        <g>
          <path d="M0 -105 L95 -65 C90 25 48 85 0 110 C-48 85 -90 25 -95 -65 Z" fill={withAlpha(color, 0.16)} />
          <polyline points="-35,4 -10,28 38,-24" />
        </g>
      )}
      {kind === 'book' && (
        <g>
          <path d="M0 -70 C-45 -95 -95 -90 -115 -75 L-115 78 C-90 62 -42 65 0 90 C42 65 90 62 115 78 L115 -75 C95 -90 45 -95 0 -70 Z" />
          <line x1="0" y1="-70" x2="0" y2="90" />
        </g>
      )}
      {kind === 'calendar' && (
        <g>
          <rect x="-95" y="-85" width="190" height="185" rx="18" />
          <line x1="-95" y1="-35" x2="95" y2="-35" />
          <line x1="-50" y1="-105" x2="-50" y2="-65" />
          <line x1="50" y1="-105" x2="50" y2="-65" />
          <circle cx="0" cy="30" r="24" fill={withAlpha(color, 0.25)} />
        </g>
      )}
      {(kind === 'screens' || kind === 'tag') && (
        <g>
          <rect x="-105" y="-75" width="210" height="140" rx="16" />
          <line x1="-45" y1="90" x2="45" y2="90" />
          <line x1="0" y1="65" x2="0" y2="90" />
        </g>
      )}
    </g>
  );
};

const WhiteboardStage = ({
  scene,
  frame,
  seconds,
  fps,
  pal,
}: {
  scene: Scene;
  frame: number;
  seconds: number;
  fps: number;
  pal: Palette;
}) => {
  const local = Math.max(0, frame - Math.round(scene.at * fps));
  const boardSpring = spring({
    frame: local,
    fps,
    config: {damping: 15, stiffness: 145, mass: 0.7},
  });
  const boardScale = interpolate(boardSpring, [0, 1], [0.94, 1]);
  const boardOp = interpolate(local, [0, 10], [0, 1], {extrapolateRight: 'clamp'});

  // Dibujo dinámico según lo que se dice en el audio
  const propKind = detectSpokenProp(seconds, scene.icon);
  const propChangeTick = Math.floor(seconds * 2.2) + (activeSpokenWord(seconds)?.length ?? 0);
  const propSpring = spring({
    frame: local % 12,
    fps,
    config: {damping: 12, stiffness: 185, mass: 0.5},
  });

  // Boca sincronizada solo cuando el narrador está hablando
  const speaking = isSpeakingAt(seconds);
  const mouthOpen = speaking ? 0.35 + Math.abs(Math.sin(frame * 0.45)) * 0.65 : 0;
  const headNod = speaking ? Math.sin(frame * 0.28) * 5 : Math.sin(frame * 0.06) * 1.5;
  const bobY = Math.sin(frame * 0.14) * 5;
  const blink = frame % 105 < 4 ? 0.1 : 1;

  // Movimiento libre del muñeco alrededor de la pizarra (cambia de lugar suavemente)
  const movePhase = Math.floor(seconds / 2.6) + scene.phase * 3;
  const freeTargetX = 110 + ((movePhase * 173 + Math.round(Math.sin(movePhase * 1.7) * 260) + 600) % 680);
  const freeTargetY = 560 + ((movePhase * 137 + Math.round(Math.cos(movePhase * 2.1) * 220) + 600) % 520);

  const posXSpring = spring({
    frame: Math.max(0, frame - Math.floor(seconds / 2.6) * Math.round(fps * 2.6)),
    fps,
    config: {damping: 16, stiffness: 95, mass: 0.9},
  });
  const charX = interpolate(posXSpring, [0, 1], [
    110 + (((movePhase - 1) * 173 + Math.round(Math.sin((movePhase - 1) * 1.7) * 260) + 600) % 680),
    freeTargetX,
  ]);
  const charY = interpolate(posXSpring, [0, 1], [
    560 + (((movePhase - 1) * 137 + Math.round(Math.cos((movePhase - 1) * 2.1) * 220) + 600) % 520),
    freeTargetY,
  ]);

  // Centro aproximado de la pizarra para que el muñeco siempre apunte hacia ella
  const boardCenterX = 540;
  const boardCenterY = 900;
  const shoulderX = charX;
  const shoulderY = charY + bobY + 42;
  const angleToBoardDeg = (Math.atan2(boardCenterY - shoulderY, boardCenterX - shoulderX) * 180) / Math.PI;
  const pointPulse = Math.sin(frame * 0.22) * 5;

  return (
    <div
      style={{
        position: 'absolute',
        top: 430,
        left: 0,
        width: 1080,
        height: 1140,
        pointerEvents: 'none',
      }}
    >
      {/* PIZARRA DE ESTUDIO */}
      <div
        key={`board-${scene.phase}`}
        style={{
          position: 'absolute',
          top: 24,
          left: 145,
          width: 790,
          minHeight: 860,
          borderRadius: 34,
          background:
            'linear-gradient(165deg, rgba(16, 22, 40, 0.92) 0%, rgba(9, 13, 25, 0.96) 100%)',
          border: `3px solid ${withAlpha(pal.accent, 0.65)}`,
          boxShadow: `0 24px 70px rgba(0,0,0,0.65), inset 0 0 40px ${withAlpha(pal.glow, 0.16)}`,
          padding: '36px 42px 42px 42px',
          boxSizing: 'border-box',
          opacity: boardOp,
          transform: `scale(${boardScale})`,
          transformOrigin: 'center center',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Cabecera de la pizarra */}
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12}}>
          <div style={{display: 'flex', gap: 10}}>
            <span style={{width: 13, height: 13, borderRadius: '50%', background: pal.alert}} />
            <span style={{width: 13, height: 13, borderRadius: '50%', background: pal.accent}} />
            <span style={{width: 13, height: 13, borderRadius: '50%', background: withAlpha(pal.text, 0.35)}} />
          </div>
          <span
            style={{
              fontSize: 15,
              fontWeight: 900,
              letterSpacing: 3.5,
              color: pal.accent,
              textTransform: 'uppercase',
            }}
          >
            {scene.kicker}
          </span>
        </div>

        {/* Titular de la escena */}
        <div
          style={{
            fontFamily: FONTS.display,
            fontSize: 42,
            fontWeight: 900,
            lineHeight: 1.08,
            color: pal.text,
            textShadow: '0 3px 14px rgba(0,0,0,0.7)',
            marginBottom: 8,
          }}
        >
          {scene.headline}
        </div>

        {/* Ilustración dinámica según lo que dice el narrador */}
        <div
          key={`prop-${propKind}-${Math.floor(propChangeTick / 4)}`}
          style={{
            position: 'relative',
            width: '100%',
            height: 300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${interpolate(propSpring, [0, 1], [0.85, 1])})`,
          }}
        >
          <svg width="380" height="300" viewBox="360 740 360 360" style={{overflow: 'visible'}}>
            <PropArt kind={propKind} color={pal.accent} frame={local} />
          </svg>
        </div>

        {/* Etiquetas clave de la escena */}
        <div style={{display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8}}>
          {scene.tags.map((tag, i) => {
            const itemDelay = i * 14;
            const itemSpring = spring({
              frame: Math.max(0, local - itemDelay),
              fps,
              config: {damping: 12, stiffness: 190, mass: 0.55},
            });
            const visible = local >= itemDelay;
            const sc = visible ? interpolate(itemSpring, [0, 1], [0.78, 1]) : 0;
            const tx = visible ? interpolate(itemSpring, [0, 1], [-24, 0]) : -24;
            return (
              <div
                key={tag.text}
                style={{
                  opacity: visible ? interpolate(itemSpring, [0, 1], [0, 1]) : 0,
                  transform: `translateX(${tx}px) scale(${sc})`,
                  transformOrigin: 'left center',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '13px 20px',
                  borderRadius: 18,
                  background: withAlpha(pal.accent, 0.14),
                  border: `1.5px solid ${withAlpha(pal.accent, 0.55)}`,
                  color: pal.text,
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: 0.8,
                  textTransform: 'uppercase',
                }}
              >
                <span
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: pal.accent,
                    boxShadow: `0 0 12px ${pal.accent}`,
                    flexShrink: 0,
                  }}
                />
                <span>{tag.text}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* MUÑECO DE MOVIMIENTO LIBRE APUNTANDO SIEMPRE A LA PIZARRA */}
      <svg
        width="320"
        height="460"
        viewBox="-160 -160 320 320"
        style={{
          position: 'absolute',
          left: charX - 160,
          top: charY - 160,
          overflow: 'visible',
          filter: 'drop-shadow(0 14px 24px rgba(0,0,0,0.65))',
        }}
      >
        <g transform={`translate(0, ${bobY})`}>
          {/* Sombra base */}
          <ellipse cx="0" cy="118" rx="46" ry="10" fill="rgba(0,0,0,0.45)" />

          {/* Piernas */}
          <path d="M-15 62 L-20 112" stroke="#1e293b" strokeWidth="15" strokeLinecap="round" />
          <path d="M15 62 L20 112" stroke="#1e293b" strokeWidth="15" strokeLinecap="round" />
          <ellipse cx="-20" cy="114" rx="15" ry="7" fill={pal.accent} />
          <ellipse cx="22" cy="114" rx="15" ry="7" fill={pal.accent} />

          {/* Torso */}
          <path
            d="M-34 10 C-34 -8 34 -8 34 10 L40 68 C40 76 -40 76 -40 68 Z"
            fill="#0f172a"
            stroke={pal.accent}
            strokeWidth="3.5"
          />

          {/* Brazo y puntero orientados siempre hacia el centro de la pizarra */}
          <g transform={`translate(0, 24) rotate(${angleToBoardDeg + pointPulse * 0.4})`}>
            <path d="M0 0 L76 0" stroke="#f8fafc" strokeWidth="13" strokeLinecap="round" />
            <circle cx="80" cy="0" r="8.5" fill="#fde68a" />
            <line x1="84" y1="0" x2="152" y2="0" stroke={pal.accent} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="155" cy="0" r="5.5" fill={pal.alert} />
          </g>

          {/* Cabeza con boca sincronizada a la voz */}
          <g transform={`translate(0, -34) rotate(${headNod})`}>
            <circle cx="0" cy="0" r="38" fill="#fde68a" stroke="#0f172a" strokeWidth="3.5" />
            <path d="M-38 -6 C-38 -38 38 -38 38 -6 C26 -20 -22 -22 -38 -6 Z" fill="#0f172a" />
            <ellipse cx="-11" cy="-3" rx="4.5" ry={5.5 * blink} fill="#0f172a" />
            <ellipse cx="11" cy="-3" rx="4.5" ry={5.5 * blink} fill="#0f172a" />
            <ellipse
              cx="0"
              cy="15"
              rx={speaking ? 9 : 7}
              ry={speaking ? 2 + mouthOpen * 7 : 1.5}
              fill="#0f172a"
            />
          </g>
        </g>
      </svg>
    </div>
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
      {/* Whoosh al cambiar de pizarra/escena */}
      {SCENES.slice(1).map((scene, i) => (
        <Sequence key={`whoosh-${i}`} from={Math.round(scene.at * fps)} durationInFrames={10}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.22} />
        </Sequence>
      ))}
      {/* Pop cada vez que el presentador saca un punto nuevo en la pizarra */}
      {SCENES.map((scene, sIdx) =>
        scene.tags.map((_, tIdx) => {
          const startFrame = Math.round(scene.at * fps) + tIdx * 14;
          return (
            <Sequence key={`board-pop-${sIdx}-${tIdx}`} from={startFrame} durationInFrames={8}>
              <Audio src={staticFile(tIdx === 0 ? 'sfx/click.wav' : 'sfx/pop.wav')} volume={0.20} />
            </Sequence>
          );
        })
      )}
      {/* Pop cuando aparece un dibujo nuevo según lo que dice la voz */}
      {(() => {
        const seenKinds = new Set<PropKind>([SCENES[0].icon as PropKind]);
        const hits: {frame: number; kind: PropKind}[] = [];
        for (const segment of subtitleJson.segments as {
          words?: {word: string; start: number; end: number}[];
        }[]) {
          for (const w of segment.words ?? []) {
            const nw = normalize(w.word);
            for (const entry of PROP_KEYWORDS) {
              if (entry.words.includes(nw) && !seenKinds.has(entry.kind)) {
                seenKinds.add(entry.kind);
                hits.push({frame: Math.round(w.start * fps), kind: entry.kind});
              }
            }
          }
        }
        return hits.map((h, idx) => (
          <Sequence key={`prop-sfx-${idx}`} from={h.frame} durationInFrames={7}>
            <Audio src={staticFile('sfx/pop.wav')} volume={0.22} />
          </Sequence>
        ));
      })()}
      {/* Acentos extra por palabras clave */}
      {SOUND_CUES.map((cue, i) => {
        const t = wordTime(cue.word);
        if (t === null) return null;
        const file = cue.type === 'typing' ? 'typing.wav' : cue.type === 'click' ? 'click.wav' : 'pop.wav';
        return (
          <Sequence key={`sfx-${i}`} from={Math.round(t * fps)} durationInFrames={cue.type === 'typing' ? 12 : 6}>
            <Audio src={staticFile(`sfx/${file}`)} volume={0.18} />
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

      {/* Marca, arriba izquierda */}
      <div style={{position: 'absolute', top: 64, left: 70, display: 'flex', alignItems: 'center', gap: 12}}>
        <span style={{width: 10, height: 40, borderRadius: 9, background: `linear-gradient(180deg, ${pal.accent}, ${pal.alert})`}} />
        <span style={{fontSize: 15, fontWeight: 900, letterSpacing: 6, color: withAlpha(pal.text, 0.9), fontFamily: FONTS.display}}>
          HÁBITOS EXITOSOS
        </span>
      </div>

      {/* Pizarra interactiva + Mini Presentador animado */}
      <WhiteboardStage scene={scene} frame={frame} seconds={seconds} fps={fps} pal={pal} />

      {/* Subtítulos karaoke (zona superior) */}
      <Captions seconds={seconds} frame={frame} pal={pal} />

      {/* Barra de progreso inferior */}
      <div style={{position: 'absolute', left: 76, right: 76, bottom: 70, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.12)'}}>
        <div style={{height: '100%', borderRadius: 2, background: `linear-gradient(90deg, ${pal.accent}, ${pal.alert})`, width: `${progress * 100}%`}} />
      </div>
    </AbsoluteFill>
  );
};