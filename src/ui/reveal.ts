import type { Settings } from '../settings.ts';

/** How long one character takes to appear, in milliseconds. Matches the animation in style.css. */
export const FADE = 400;
/** However long the text, all of it is visible within this time. */
export const LONGEST = 4000;

const PACE: Record<Settings['speed'], number> = { slow: 45, normal: 24, fast: 10, instant: 0 };

/** The delay between one character and the next. */
export function stagger(characters: number, speed: Settings['speed']): number {
  return Math.min(PACE[speed], (LONGEST - FADE) / Math.max(1, characters));
}
