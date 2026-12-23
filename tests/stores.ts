import type { Store } from '../src/settings.ts';

export function memoryStore(initial: Record<string, string> = {}): NonNullable<Store> {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const refuse = () => {
  throw new Error('storage is blocked');
};
export const blockedStore: NonNullable<Store> = { getItem: refuse, setItem: refuse, removeItem: refuse };
