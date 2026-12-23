import { BUILTIN_MUSIC, BUILTIN_PALETTES } from '../engine/index.ts';
import type { Mood, Story } from '../engine/index.ts';
import type { Settings } from '../settings.ts';
import { createSkyCanvas } from './canvas.ts';
import { createSound } from './sound.ts';

export interface Atmosphere {
  setMood(story: Story, assets: Map<string, Uint8Array>, mood: Mood): void;
  setSettings(settings: Settings): void;
  unlockSound(): void;
  chime(): void;
}

/** Turns moods into colour, weather and sound. The player's settings always win. */
export function createAtmosphere(canvas: HTMLCanvasElement): Atmosphere {
  const sky = createSkyCanvas(canvas);
  const sound = createSound();
  let mood: Mood = {};
  let settings: Settings | undefined;

  function applyWeather(): void {
    const { weather = 'none', intensity = 0.5 } = mood;
    sky.setWeather(settings?.weather === false ? 'none' : weather, intensity);
    sound.setWeather(weather, intensity);
  }

  return {
    setMood(story, assets, next) {
      mood = next;
      const palettes = { ...BUILTIN_PALETTES, ...story.palettes };
      const palette = palettes[mood.palette ?? 'dusk'] ?? BUILTIN_PALETTES['dusk']!;
      for (const [name, colour] of Object.entries(palette)) {
        document.documentElement.style.setProperty(`--${name}`, colour);
      }
      const music = { ...BUILTIN_MUSIC, ...story.music }[mood.music ?? 'still'] ?? BUILTIN_MUSIC['still']!;
      sound.setMusic(music, 'file' in music ? assets.get(music.file) : undefined);
      applyWeather();
    },
    setSettings(next) {
      settings = next;
      sound.setVolumes(next.music, next.effects);
      applyWeather();
    },
    unlockSound: () => sound.unlock(),
    chime: () => sound.chime(),
  };
}
