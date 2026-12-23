import type { Music, Palette } from './schema.ts';

export const BUILTIN_PALETTES: Record<string, Palette> = {
  dusk: { background: '#1b1426', text: '#f6e7ee', dim: '#a893b0', accent: '#ff9ec4', particle: '#ffb7d5' },
  rain: { background: '#101a24', text: '#dfeaf2', dim: '#8299ab', accent: '#7fd0e8', particle: '#9fc4dc' },
  frost: { background: '#17202e', text: '#f2f7fc', dim: '#93a5bd', accent: '#b9dcff', particle: '#ffffff' },
};

export const BUILTIN_MUSIC: Record<string, Music> = {
  still: { scale: 'pentatonic', root: 'D3', tempo: 48, density: 0.3, brightness: 0.4 },
};

/** WCAG contrast ratio between two #rrggbb colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
