import { z } from 'zod';
import { BUILTIN_MUSIC, BUILTIN_PALETTES, NOWHERE, PLAYER } from './engine/index.ts';
import type { State, Story } from './engine/index.ts';
import type { Store } from './settings.ts';
import type { Entry } from './ui/entries.ts';

export interface SavedGame {
  state: State;
  /** Recent text, oldest first. */
  entries: Entry[];
}

export type SaveResult =
  | { kind: 'none' }
  | { kind: 'ready'; game: SavedGame }
  | { kind: 'unusable'; reason: 'changed' | 'damaged' };

const KEPT_ENTRIES = 50;
const FORMAT = 1;

const mood = z.object({
  weather: z.enum(['none', 'blossom', 'rain', 'snow']).optional(),
  intensity: z.number().optional(),
  palette: z.string().optional(),
  music: z.string().optional(),
});

const state: z.ZodType<State> = z.object({
  storyId: z.string(),
  storyVersion: z.string(),
  room: z.string(),
  previous: z.string().nullable(),
  places: z.record(z.string(), z.string()),
  visitedThisLoop: z.array(z.string()),
  arrival: z.enum(['never', 'this_loop', 'earlier_loop']),
  turns: z.number(),
  moodOverride: mood,
  pending: z.null(),
  recent: z.object({ thing: z.string().nullable(), person: z.string().nullable() }),
  loop: z.number(),
  visitedEver: z.array(z.string()),
  met: z.array(z.string()),
  restartUnlocked: z.boolean(),
  facts: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
  mood: mood.nullable(),
  ended: z.object({ ending: z.string().nullable(), final: z.boolean() }).nullable(),
});

const save = z.object({
  format: z.literal(FORMAT),
  state,
  entries: z.array(
    z.object({
      kind: z.enum(['command', 'room', 'text', 'note', 'error', 'end']),
      title: z.string().optional(),
      text: z.string(),
    }),
  ),
});

const keyFor = (story: Story) => `text-game-engine:save:${story.id}`;

/** Returns whether the game could be saved. */
export function saveGame(store: Store, story: Story, game: SavedGame): boolean {
  if (!store) return false;
  const entries = game.entries.slice(-KEPT_ENTRIES).map(({ kind, title, text }) => ({ kind, title, text }));
  try {
    store.setItem(keyFor(story), JSON.stringify({ format: FORMAT, state: { ...game.state, pending: null }, entries }));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(store: Store, story: Story): SaveResult {
  let saved: unknown;
  try {
    const text = store?.getItem(keyFor(story));
    if (!text) return { kind: 'none' };
    saved = JSON.parse(text);
  } catch {
    return { kind: 'unusable', reason: 'damaged' };
  }
  const result = save.safeParse(saved);
  if (!result.success) return { kind: 'unusable', reason: 'damaged' };
  const { state, entries } = result.data;
  if (state.storyVersion !== story.version) return { kind: 'unusable', reason: 'changed' };
  if (!fits(state, story)) return { kind: 'unusable', reason: 'damaged' };
  return { kind: 'ready', game: { state, entries } };
}

export function deleteGame(store: Store, story: Story): void {
  try {
    store?.removeItem(keyFor(story));
  } catch {
    // Nothing was stored, so there is nothing to remove.
  }
}

/** The engine trusts its state completely, so a save must match the story in every name. */
function fits(state: State, story: Story): boolean {
  const isRoom = (id: string) => Object.hasOwn(story.rooms, id);
  const sameKeys = (a: object, b: object) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key));
  const { palette, music } = state.moodOverride;
  return (
    isRoom(state.room) &&
    (state.previous === null || isRoom(state.previous)) &&
    sameKeys(state.places, { ...story.items, ...story.characters }) &&
    Object.values(state.places).every((place) => place === PLAYER || place === NOWHERE || isRoom(place)) &&
    sameKeys(state.facts, story.facts) &&
    Object.entries(state.facts).every(([id, value]) => typeof value === typeof story.facts[id]!.initial) &&
    (palette === undefined || Object.hasOwn({ ...BUILTIN_PALETTES, ...story.palettes }, palette)) &&
    (music === undefined || Object.hasOwn({ ...BUILTIN_MUSIC, ...story.music }, music))
  );
}
