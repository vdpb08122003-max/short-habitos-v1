import {interpolateColors} from 'remotion';

export type PaletteName = 'cold' | 'warm';

export type Palette = {
  bgTop: string;
  bgBottom: string;
  glow: string;
  accent: string;
  text: string;
  muted: string;
  alert: string;
};

// Fría/oscura = distracción, prisa, frustración. Cálida/luminosa = proceso y avance real.
export const PALETTES: Record<PaletteName, Palette> = {
  cold: {
    bgTop: '#0a0f1e',
    bgBottom: '#182242',
    glow: '#3b5bdb',
    accent: '#7c9eff',
    text: '#e8ecf7',
    muted: 'rgba(232,236,247,0.55)',
    alert: '#ff6b6b',
  },
  warm: {
    bgTop: '#1c130c',
    bgBottom: '#33200f',
    glow: '#ffb35c',
    accent: '#ffd166',
    text: '#fff6e8',
    muted: 'rgba(255,246,232,0.58)',
    alert: '#8ce0a3',
  },
};

export const mixPalette = (a: Palette, b: Palette, t: number): Palette => ({
  bgTop: interpolateColors(t, [0, 1], [a.bgTop, b.bgTop]),
  bgBottom: interpolateColors(t, [0, 1], [a.bgBottom, b.bgBottom]),
  glow: interpolateColors(t, [0, 1], [a.glow, b.glow]),
  accent: interpolateColors(t, [0, 1], [a.accent, b.accent]),
  text: interpolateColors(t, [0, 1], [a.text, b.text]),
  muted: interpolateColors(t, [0, 1], [a.muted, b.muted]),
  alert: interpolateColors(t, [0, 1], [a.alert, b.alert]),
});

// Convierte un color (hex o rgb/rgba) en rgba con alfa dado. Necesario porque
// interpolateColors devuelve strings "rgb(...)" y no se les puede concatenar "44".
export const withAlpha = (color: string, a: number): string => {
  if (color.startsWith('#')) {
    const h = color.slice(1);
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(',').map((s) => s.trim());
    return `rgba(${parts[0]},${parts[1]},${parts[2]},${a})`;
  }
  return color;
};

export const FONTS = {
  display: "'Arial Black', 'Archivo Black', Impact, sans-serif",
  body: "'Helvetica Neue', 'Segoe UI', Arial, sans-serif",
};
