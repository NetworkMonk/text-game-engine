import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, saveSetting } from '../src/settings.ts';
import { blockedStore, memoryStore } from './stores.ts';

const desktop = { touch: false, reducedMotion: false };

describe('settings', () => {
  it('follows the device until the player chooses', () => {
    expect(defaultSettings(desktop)).toMatchObject({ tappable: false, weather: true, reducedMotion: false });
    expect(defaultSettings({ touch: true, reducedMotion: true })).toMatchObject({
      tappable: true, weather: false, reducedMotion: true,
    });
  });

  it('keeps only what the player changed', () => {
    const store = memoryStore();
    saveSetting(store, 'music', 0);
    saveSetting(store, 'speed', 'fast');
    expect(loadSettings(store, { touch: true, reducedMotion: false })).toMatchObject({
      music: 0, speed: 'fast', tappable: true,
    });
  });

  it.each(['nonsense', '[]', 'null', '{"music": 9, "speed": "warp", "weather": "yes", "other": 1}'])(
    'ignores stored values that make no sense: %s',
    (saved) => {
      const store = memoryStore({ 'text-game-engine:settings': saved });
      expect(loadSettings(store, desktop)).toEqual(defaultSettings(desktop));
    },
  );

  it('works without storage', () => {
    for (const store of [null, blockedStore]) {
      expect(() => saveSetting(store, 'music', 1)).not.toThrow();
      expect(loadSettings(store, desktop)).toEqual(defaultSettings(desktop));
    }
  });
});
