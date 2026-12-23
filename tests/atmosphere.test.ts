import { describe, expect, it } from 'vitest';
import { bell, chord, pitch } from '../src/atmosphere/notes.ts';
import { advance, clearSky, isLit } from '../src/atmosphere/weather.ts';
import type { Sky } from '../src/atmosphere/weather.ts';

/** Repeatable "random" numbers. */
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
function run(sky: Sky, seconds: number, random = seeded()): Sky {
  for (let i = 0; i < seconds * 30; i++) advance(sky, 1 / 30, 300, 200, random);
  return sky;
}

describe('weather', () => {
  it('builds up gradually, then holds steady', () => {
    const sky = { ...clearSky(), weather: 'snow' as const };
    const early = run(sky, 1).particles.length;
    const full = run(sky, 5).particles.length;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(full);
    expect(run(sky, 20).particles.length).toBe(full);
  });

  it('gets heavier with intensity', () => {
    const count = (intensity: number) => run({ ...clearSky(), weather: 'rain', intensity }, 6).particles.length;
    expect(count(1)).toBeGreaterThan(count(0.3));
    expect(count(0)).toBe(0);
  });

  it('blends from one kind into the next', () => {
    const sky: Sky = { ...clearSky(), weather: 'blossom' };
    run(sky, 6);
    sky.weather = 'rain';
    run(sky, 1);
    expect(new Set(sky.particles.map((p) => p.kind))).toEqual(new Set(['blossom', 'rain']));
    run(sky, 2);
    expect(new Set(sky.particles.map((p) => p.kind))).toEqual(new Set(['rain']));
  });

  it('clears completely', () => {
    const sky: Sky = { ...clearSky(), weather: 'blossom' };
    run(sky, 6);
    sky.weather = 'none';
    expect(run(sky, 2).particles).toEqual([]);
  });

  it('stays on the canvas', () => {
    const { particles } = run({ ...clearSky(), weather: 'rain', intensity: 1 }, 30);
    expect(particles.every((p) => p.x >= 0 && p.x < 300 && p.y >= -4 && p.y <= 200)).toBe(true);
  });
});

describe('the glow', () => {
  it('is empty above the horizon and thickens below it', () => {
    const lit = (y: number) => Array.from({ length: 16 }, (_, x) => isLit(x, y, 200) || isLit(x, y + 1, 200)).filter(Boolean).length;
    expect(lit(50)).toBe(0);
    expect(lit(196)).toBeGreaterThan(lit(140));
  });
});

describe('notes', () => {
  const music = { scale: 'pentatonic', root: 'A3', tempo: 60, density: 0.5, brightness: 0.5 } as const;

  it('counts up the scale from the root and into the next octave', () => {
    expect(pitch(music, 0)).toBeCloseTo(220);
    expect(pitch(music, 5)).toBeCloseTo(440);
    expect(pitch({ ...music, root: 'C4' }, 0)).toBeCloseTo(261.63, 1);
  });

  it('keeps bells above chords', () => {
    const random = seeded();
    for (let i = 0; i < 50; i++) {
      expect(bell(music, random)).toBeGreaterThan(Math.max(...chord(music, random)));
    }
  });
});
