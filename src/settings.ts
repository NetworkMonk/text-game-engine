export interface Settings {
  speed: 'slow' | 'normal' | 'fast' | 'instant';
  tappable: boolean;
  weather: boolean;
  /** Volumes run from 0 to 1. */
  music: number;
  effects: number;
  plainFont: boolean;
  reducedMotion: boolean;
}

/** The part of localStorage we use. Null when the browser blocks it. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;

export interface Device {
  touch: boolean;
  reducedMotion: boolean;
}

const KEY = 'text-game-engine:settings';

export function defaultSettings(device: Device): Settings {
  return {
    speed: 'normal',
    tappable: device.touch,
    weather: !device.reducedMotion,
    music: 0.6,
    effects: 0.5,
    plainFont: false,
    reducedMotion: device.reducedMotion,
  };
}

/** Defaults for this device, with anything the player has chosen on top. */
export function loadSettings(store: Store, device: Device): Settings {
  return { ...defaultSettings(device), ...readChosen(store) };
}

/** Stores only what the player changed, so the rest still follows the device. */
export function saveSetting<K extends keyof Settings>(store: Store, key: K, value: Settings[K]): void {
  try {
    store?.setItem(KEY, JSON.stringify({ ...readChosen(store), [key]: value }));
  } catch {
    // Storage is full or blocked. The setting still applies until the page closes.
  }
}

function readChosen(store: Store): Partial<Settings> {
  try {
    const saved: unknown = JSON.parse(store?.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    return Object.fromEntries(Object.entries(saved).filter(([key, value]) => isValid(key, value)));
  } catch {
    return {};
  }
}

function isValid(key: string, value: unknown): boolean {
  if (key === 'speed') return ['slow', 'normal', 'fast', 'instant'].includes(value as string);
  if (key === 'music' || key === 'effects') return typeof value === 'number' && value >= 0 && value <= 1;
  return ['tappable', 'weather', 'plainFont', 'reducedMotion'].includes(key) && typeof value === 'boolean';
}
