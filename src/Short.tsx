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
type Icon = 'money'|'clock'|'house'|'food'|'work'|'book'|'person'|'calendar'|'screens'|'path'|'shield'|'seed'|'tag'|'checklist';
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

type PropKind = Icon;

const PROP_KEYWORDS: {kind: PropKind; words: string[]}[] = [
  {kind: 'calendar', words: ['calendario', 'agenda', 'dia', 'dias', 'semana', 'semanas', 'mes', 'meses', 'fecha', 'turno', 'horario', 'cronograma', 'plazo']},
  {kind: 'clock', words: ['hora', 'horas', 'minuto', 'minutos', 'segundo', 'segundos', 'tiempo', 'reloj', 'tarde', 'temprano', 'rapido', 'lento', 'espera']},
  {kind: 'money', words: ['dinero', 'plata', 'ahorro', 'ahorros', 'ingreso', 'ingresos', 'ganar', 'gastar', 'gasto', 'costo', 'precio', 'valor', 'inversion', 'capital', 'riqueza']},
  {kind: 'book', words: ['libro', 'libros', 'leer', 'lectura', 'aprender', 'estudio', 'estudiar', 'nota', 'notas', 'guia', 'pagina', 'paginas', 'conocimiento']},
  {kind: 'brain', words: ['mente', 'mental', 'cerebro', 'pensar', 'pensamiento', 'idea', 'ideas', 'enfoque', 'foco', 'concentracion', 'decision', 'decisiones', 'habito', 'habitos']},
  {kind: 'target', words: ['meta', 'metas', 'objetivo', 'objetivos', 'resultado', 'resultados', 'proposito', 'logro', 'logros', 'exito', 'avance', 'progreso']},
  {kind: 'distraction', words: ['distraccion', 'distracciones', 'ruido', 'caos', 'error', 'errores', 'falla', 'fallas', 'trampa', 'excusa', 'excusas', 'perder', 'perdida']},
  {kind: 'screens', words: ['celular', 'telefono', 'pantalla', 'pantallas', 'app', 'apps', 'notificacion', 'notificaciones', 'redes', 'video', 'videos', 'scroll']},
  {kind: 'checklist', words: ['lista', 'listas', 'check', 'tarea', 'tareas', 'paso', 'pasos', 'orden', 'sistema', 'rutina', 'cumplir', 'completar']},
  {kind: 'path', words: ['camino', 'caminos', 'rumbo', 'ruta', 'sendero', 'trayecto', 'via', 'avance', 'continuar', 'seguir']},
  {kind: 'key', words: ['clave', 'claves', 'llave', 'secreto', 'solucion', 'respuesta', 'acceso', 'abrir']},
  {kind: 'shield', words: ['escudo', 'proteccion', 'proteger', 'defensa', 'limite', 'limites', 'filtro', 'seguro', 'control']},
  {kind: 'seed', words: ['semilla', 'semillas', 'inicio', 'empezar', 'comenzar', 'origen', 'base', 'raiz', 'crecer', 'cultivar']},
  {kind: 'shovel', words: ['pala', 'cavar', 'construir', 'esfuerzo', 'trabajo', 'picar', 'piedra', 'cimientos']},
  {kind: 'tag', words: ['etiqueta', 'marca', 'identidad', 'tipo', 'categoria', 'senal', 'senales']},
];

const isSpeakingAt = (sec: number): boolean => {
  for (const seg of subtitleJson.segments as {start?: number; end?: number; words?: {word: string; start: number; end: number}[]}[]) {
    if (seg.words && seg.words.length > 0) {
      for (const w of seg.words) {
        if (sec >= w.start && sec <= w.end) return true;
      }
    }
  }
  return false;
};

const detectSpokenProp = (sec: number, scene: Scene): PropKind => {
  const RULES: [Icon, string[]][] = [
    ['money', ['dinero','plata','billete','moneda','ahorro','ahorrar','inversion','invertir','ganar','gastar','gasto','ingreso','deuda','pagar','pago','precio','costo']],
    ['clock', ['reloj','tiempo','hora','minuto','segundo','tarde','temprano','rapido','lento']],
    ['house', ['casa','hogar','vivienda','habitacion','cuarto','departamento','alquiler']],
    ['food', ['comida','alimento','comer','desayuno','almuerzo','cena','merienda','plato','dieta']],
    ['work', ['trabajo','trabajar','empleo','oficina','tarea','labor','cliente','jefe']],
    ['book', ['libro','leer','lectura','estudiar','estudio','pagina','aprender']],
    ['person', ['persona','gente','individuo','alguien','quien','cerebro','mente','cuerpo']],
    ['calendar', ['calendario','agenda','dia','semana','mes','fecha','rutina']],
    ['screens', ['pantalla','celular','telefono','app','redes','video','notificacion']],
    ['path', ['camino','ruta','rumbo','avanzar','seguir','meta','objetivo']],
    ['shield', ['escudo','proteger','limite','filtro','control','defensa']],
    ['seed', ['semilla','empezar','comenzar','inicio','origen','base','crecer']],
  ];
  const pick = (txt: string): Icon | null => {
    const n = normalize(txt);
    for (const [ic, ws] of RULES) if (ws.some((w) => n.includes(w))) return ic;
    return null;
  };
  const phrase: string[] = [];
  for (const seg of subtitleJson.segments as {start?: number; end?: number; text?: string; words?: {word: string; start: number; end: number}[]}[]) {
    if ((seg.words ?? []).some((w) => sec >= Number(w.start) - 0.1 && sec <= Number(w.end) + 0.6)) {
      if (seg.text) phrase.push(seg.text);
    }
  }
  return pick(phrase.join(' ')) ?? pick(`${scene.headline ?? ''} ${scene.kicker ?? ''}`) ?? scene.icon;
};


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

const spokenSegments = ((subtitleJson.segments ?? []) as {text?: string}[])
  .map((s) => (typeof s.text === "string" ? s.text.trim() : ""))
  .filter(Boolean);

const SCENES: Scene[] = SCENE_SPECS.map((scene, phase) => {
  const segText = spokenSegments.length
    ? spokenSegments[Math.min(spokenSegments.length - 1, Math.floor((phase / Math.max(1, SCENE_SPECS.length)) * spokenSegments.length))]
    : "";
  const cleanWords = (segText || "").replace(/[.!?]+$/g, "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean); const shortWords = cleanWords.slice(0, 5); let acc = ""; for (const w of shortWords) { if ((acc + " " + w).trim().length > 42) break; acc = (acc + " " + w).trim(); } const dynamicHeadline = acc ? acc.toUpperCase() : scene.headline;
  return {
    ...scene,
    headline: dynamicHeadline,
    phase,
    at: scene.cue ? (wordTime(scene.cue) ?? scene.fallback) : scene.fallback,
  };
}).sort((a, b) => a.at - b.at).map((scene, phase) => ({...scene, phase}));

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
        case 'money': {
          return (
            <>
              <rect x="415" y="845" width="250" height="120" rx="14" fill={`${color}1f`} />
              <rect x="430" y="832" width="250" height="120" rx="14" />
              <circle cx="555" cy="892" r="32" />
              <path d="M555 870 V914 M567 878 C567 871 543 871 543 884 C543 894 568 892 568 904 C568 914 543 913 543 906" />
            </>
          );
        }
        case 'clock': {
          return (
            <>
              <circle cx="540" cy="900" r="115" fill={`${color}14`} />
              <circle cx="540" cy="900" r="115" />
              <path d="M540 900 V830 M540 900 L590 925" />
              <circle cx="540" cy="900" r="9" fill={color} stroke="none" />
            </>
          );
        }
        case 'piggy': {
          return (
            <>
              <ellipse cx="535" cy="915" rx="105" ry="72" fill={`${color}1f`} />
              <ellipse cx="535" cy="915" rx="105" ry="72" />
              <rect x="412" y="892" width="26" height="44" rx="8" />
              <path d="M500 843 H570" strokeWidth={10} />
              <circle cx="468" cy="895" r="7" fill={color} stroke="none" />
              <path d="M475 987 V1015 M590 987 V1015" />
            </>
          );
        }
        case 'invest': {
          return (
            <>
              <rect x="420" y="845" width="220" height="115" rx="14" fill={`${color}14`} />
              <rect x="420" y="845" width="220" height="115" rx="14" />
              <circle cx="530" cy="902" r="28" />
              <path d="M445 935 L505 885 L545 910 L615 855 M615 855 H585 M615 855 V885" />
            </>
          );
        }
        case 'house': {
          return (
            <>
              <polygon points="420,895 540,795 660,895" fill={`${color}1f`} />
              <polygon points="420,895 540,795 660,895" />
              <rect x="450" y="895" width="180" height="110" rx="8" />
              <rect x="518" y="938" width="44" height="67" rx="5" />
              <rect x="470" y="916" width="30" height="28" rx="4" />
            </>
          );
        }
        case 'book': {
          return (
            <>
              <path d="M540 825 C495 815 445 820 415 835 V975 C445 960 495 955 540 965 C585 955 635 960 665 975 V835 C635 820 585 815 540 825 Z" fill={`${color}14`} />
              <path d="M540 825 V965" />
              <path d="M442 862 H512 M442 895 H512 M568 862 H638 M568 895 H638" />
            </>
          );
        }
        case 'person': {
          return (
            <>
              <circle cx="540" cy="825" r="38" fill={`${color}1f`} />
              <circle cx="540" cy="825" r="38" />
              <path d="M455 1005 C455 925 625 925 625 1005" fill={`${color}14`} />
              <path d="M455 1005 C455 925 625 925 625 1005" />
            </>
          );
        }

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
  const curSec = frame / fps;
  const local = Math.max(0, frame - Math.round(scene.at * fps));
  const boardSpring = spring({
    frame: local,
    fps,
    config: {damping: 15, stiffness: 145, mass: 0.7},
  });
  const boardScale = interpolate(boardSpring, [0, 1], [0.92, 1]);
  const boardOp = interpolate(local, [0, 10], [0, 1], {extrapolateRight: 'clamp'});

  // Animación del mini presentador (respiración, asentimiento al hablar y brazo señalando)
  const bobY = Math.sin(frame * 0.16) * 5;
  const headTilt = Math.sin(frame * 0.22) * 4;
  const blink = frame % 95 < 4 ? 0.12 : 1;

  // Cada vez que aparece un tag (frames 0, 14, 28, 42...) el brazo hace gesto de señalar la pizarra
  const activeStep = Math.min(scene.tags.length, Math.floor(local / 14));
  const stepLocal = local - activeStep * 14;
  const pointSpring = spring({
    frame: Math.max(0, stepLocal),
    fps,
    config: {damping: 11, stiffness: 180, mass: 0.5},
  });
  const armAngle = interpolate(pointSpring, [0, 1], [-12, -34 + activeStep * 7]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 430,
        left: 0,
        width: 1080,
        height: 1120,
        pointerEvents: 'none',
      }}
    >
<svg width={300} height={520} viewBox="0 0 300 520" style={{position:"absolute",left:16,bottom:90,transform:`translate3d(0,${bobY}px,0)`,overflow:"visible",zIndex:12}}><ellipse cx={135} cy={502} rx={72} ry={14} fill="rgba(0,0,0,0.38)"/><path d="M112 365 L102 492 M156 365 L168 492" stroke={pal.text} strokeWidth={16} strokeLinecap="round"/><rect x={96} y={235} width={78} height={138} rx={34} fill={withAlpha(pal.accent,0.25)} stroke={pal.accent} strokeWidth={8}/><path d="M102 268 L62 342 L94 370" fill="none" stroke={pal.text} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round"/><g transform={`translate(168,265) rotate(${armAngle})`}><path d="M0 0 L78 -26 L128 -36" fill="none" stroke={pal.alert} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round"/><circle cx={134} cy={-38} r={11} fill={pal.alert}/></g><g transform={`translate(135,148) rotate(${headTilt})`}><circle cx={0} cy={0} r={66} fill="#141c2f" stroke={pal.text} strokeWidth={8}/><g transform={`scale(1,${blink})`}><circle cx={-22} cy={-8} r={8} fill={pal.text}/><circle cx={22} cy={-8} r={8} fill={pal.text}/></g><ellipse cx={4} cy={24} rx={isSpeakingAt(seconds)?14:10} ry={isSpeakingAt(seconds)?Math.max(4,7+Math.sin(frame*0.55)*3.5):4} fill={pal.accent}/></g></svg>
      {/* PIZARRA PRINCIPAL */}
      <div
        style={{
          position: 'absolute',
          top: 20,
          left: 245,
          width: 785,
          minHeight: 840,
          borderRadius: 34,
          background: 'linear-gradient(165deg, rgba(16, 22, 40, 0.92) 0%, rgba(9, 13, 25, 0.96) 100%)',
          border: `3px solid ${withAlpha(pal.accent, 0.65)}`,
          boxShadow: `0 24px 70px rgba(0,0,0,0.65), inset 0 0 40px ${withAlpha(pal.glow, 0.16)}`,
          padding: '38px 44px 44px 44px',
          boxSizing: 'border-box',
          opacity: boardOp,
          transform: `scale(${boardScale})`,
          transformOrigin: 'center center',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Barra superior de la pizarra (estilo estudio) */}
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14}}>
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

        {/* Titular en la pizarra */}
        <div
          style={{
            fontFamily: FONTS.display,
            fontSize: 44,
            fontWeight: 900,
            lineHeight: 1.08,
            color: pal.text,
            textShadow: '0 3px 14px rgba(0,0,0,0.7)',
            marginBottom: 12,
          }}
        >
          {scene.headline}
        </div>

        {/* Diagrama / Ícono animado centrado dentro de la pizarra */}
        <div style={{position: 'relative', width: '100%', height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
          <svg
            width="360"
            height="280"
            viewBox="310 720 460 410"
            style={{overflow: 'visible'}}
          >
          <IconArt icon={detectSpokenProp(curSec, scene)} color={pal.accent} frame={local} />
        </svg>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Componente principal                                               */
/* ------------------------------------------------------------------ */

const Sfx: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <>
      {SOUND_CUES.map((cue, idx) => {
        const t = wordTime(cue.word);
        if (typeof t !== "number") return null;
        const fromFrame = Math.max(0, Math.round(t * fps));
        const file =
          cue.type === "click"
            ? "sfx/click.wav"
            : cue.type === "typing"
            ? "sfx/typing.wav"
            : "sfx/pop.wav";
        return (
          <Sequence key={`${cue.word}-${idx}`} from={fromFrame} durationInFrames={Math.round(fps * 1.2)}>
            <Audio src={staticFile(file)} volume={0.14} />
          </Sequence>
        );
      })}
    </>
  );
};

const ParticleField: React.FC<{ frame: number; color: string; accent: string }> = ({
  frame,
  color,
  accent,
}) => {
  const dots = Array.from({ length: 18 }, (_, i) => {
    const x = ((i * 97 + frame * (0.4 + (i % 4) * 0.2)) % 1080 + 1080) % 1080;
    const y = ((i * 173 - frame * (0.3 + (i % 3) * 0.15)) % 1920 + 1920) % 1920;
    const size = 3 + (i % 3) * 2;
    const fill = i % 3 === 0 ? accent : color;
    return (
      <circle
        key={i}
        cx={x}
        cy={y}
        r={size}
        fill={fill}
        opacity={0.14}
      />
    );
  });

  return (
    <svg
      width={1080}
      height={1920}
      viewBox="0 0 1080 1920"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
      }}
    >
      {dots}
    </svg>
  );
};

const Captions: React.FC<{seconds: number; frame: number; pal: Palette}> = ({seconds, frame, pal}) => {
  const {fps} = useVideoConfig();
  const segs = ((subtitleJson as any)?.segments ?? []) as {start?: number; end?: number; text?: string; words?: {word: string; start: number; end: number}[]}[];
  const activeSeg = segs.find((s) => typeof s.start === "number" && typeof s.end === "number" && seconds >= s.start - 0.12 && seconds <= s.end + 0.2);
  if (!activeSeg) return null;
  const words = activeSeg.words ?? [];
  const segFrame = Math.max(0, frame - Math.round((activeSeg.start ?? 0) * fps));
  const boxScale = interpolate(spring({frame: segFrame, fps, config: {damping: 12, stiffness: 190, mass: 0.55}}), [0, 1], [0.94, 1]);
  return (
    <div style={{position: "absolute", bottom: 225, left: 48, right: 48, textAlign: "center", padding: "18px 26px", borderRadius: 24, background: "linear-gradient(180deg, rgba(10,15,28,0.88), rgba(6,9,18,0.94))", border: `2px solid ${withAlpha(pal.accent, 0.55)}`, boxShadow: `0 14px 36px rgba(0,0,0,0.65), 0 0 24px ${withAlpha(pal.accent, 0.2)}`, transform: `scale(${boxScale})`, fontFamily: FONTS.display, fontSize: 44, fontWeight: 900, lineHeight: 1.2, color: pal.text, zIndex: 30}}>
      {words.length > 0 ? words.map((w, i) => {
        const act = seconds >= w.start - 0.04 && seconds <= w.end + 0.1;
        const wf = Math.max(0, Math.round((seconds - w.start) * fps));
        const sc = act ? interpolate(spring({frame: wf, fps, config: {damping: 10, stiffness: 220, mass: 0.45}}), [0, 1], [1.0, 1.16]) : 1;
        return <span key={i} style={{color: act ? pal.alert : pal.text, textShadow: act ? `0 0 18px ${withAlpha(pal.alert, 0.75)}, 0 3px 10px rgba(0,0,0,0.9)` : "0 3px 10px rgba(0,0,0,0.85)", transform: `scale(${sc}) translateY(${act ? -3 : 0}px)`, marginRight: 12, display: "inline-block"}}>{w.word}</span>;
      }) : <span>{activeSeg.text ?? ""}</span>}
    </div>
  );
};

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
        const segsNow = ((subtitleJson as any)?.segments ?? []) as {start?: number; end?: number; text?: string}[];
        const spokenNow = segsNow.filter((sg) => typeof sg.start === "number" && typeof sg.end === "number" && seconds >= sg.start - 0.2 && seconds <= sg.end + 0.3).map((sg) => sg.text ?? "").join(" ");
        const spokenToks = spokenNow.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
        let bestIdx = slot % items.length, bestScore = -1;
        for (let i = 0; i < items.length; i++) {
          const kws = Array.isArray(items[i]?.keywords) ? items[i].keywords : [];
          const hay = `${items[i]?.archivo ?? ""} ${kws.join(" ")}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          let sc = 0;
          for (const tk of spokenToks) if (hay.includes(tk)) sc += 2;
          if (i === slot % items.length) sc += 0.5;
          if (sc > bestScore) { bestScore = sc; bestIdx = i; }
        }
        const current = items[bestIdx];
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