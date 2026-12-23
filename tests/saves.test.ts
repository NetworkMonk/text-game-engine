import { describe, expect, it } from 'vitest';
import type { State } from '../src/engine/index.ts';
import { deleteGame, loadGame, saveGame } from '../src/saves.ts';
import type { Entry } from '../src/ui/entries.ts';
import { makeStory } from './helpers.ts';
import { play } from './play.ts';
import { blockedStore, memoryStore } from './stores.ts';

const story = makeStory({
  items: {
    red: { names: ['red lamp'], description: 'x', at: 'hall' },
    blue: { names: ['blue lamp'], description: 'x', at: 'hall' },
  },
  facts: { lit: { scope: 'resets', initial: false } },
});
const { state } = play(story, 'take red lamp');
const entries: Entry[] = [{ kind: 'command', text: 'take red lamp' }, { kind: 'text', text: 'You take the red lamp.' }];

describe('saved games', () => {
  it('come back as they were', () => {
    const store = memoryStore();
    expect(loadGame(store, story)).toEqual({ kind: 'none' });
    expect(saveGame(store, story, { state, entries })).toBe(true);
    expect(loadGame(store, story)).toEqual({ kind: 'ready', game: { state, entries } });
    deleteGame(store, story);
    expect(loadGame(store, story)).toEqual({ kind: 'none' });
  });

  it('keep the last 50 entries, and drop an unanswered question', () => {
    const store = memoryStore();
    const asked = play(story, 'take lamp').state;
    expect(asked.pending).not.toBeNull();
    const many = Array.from({ length: 80 }, (_, i): Entry => ({ kind: 'text', text: String(i) }));
    saveGame(store, story, { state: asked, entries: many });
    const result = loadGame(store, story);
    if (result.kind !== 'ready') throw new Error(result.kind);
    expect(result.game.entries.map((e) => e.text)).toEqual(many.slice(-50).map((e) => e.text));
    expect(result.game.state.pending).toBeNull();
  });

  it('are refused when the story has a new version', () => {
    const store = memoryStore();
    saveGame(store, story, { state, entries });
    expect(loadGame(store, { ...story, version: '2' })).toEqual({ kind: 'unusable', reason: 'changed' });
  });

  it.each<[string, Partial<State>]>([
    ['an unknown room', { room: 'attic' }],
    ['an unknown previous room', { previous: 'attic' }],
    ['a missing item', { places: { red: 'player' } }],
    ['an item in no real place', { places: { red: 'attic', blue: 'hall' } }],
    ['a fact of the wrong kind', { facts: { lit: 'yes' } }],
    ['an unknown fact', { facts: { lit: true, other: 1 } }],
    ['an unknown palette', { moodOverride: { palette: 'mauve' } }],
    ['a turn count that is not a number', { turns: 'many' as unknown as number }],
  ])('are refused with %s', (_, change) => {
    const store = memoryStore();
    saveGame(store, story, { state: { ...state, ...change }, entries });
    expect(loadGame(store, story)).toEqual({ kind: 'unusable', reason: 'damaged' });
  });

  it('are refused when they are not JSON', () => {
    expect(loadGame(memoryStore({ 'text-game-engine:save:test': '{' }), story)).toEqual({
      kind: 'unusable', reason: 'damaged',
    });
  });

  it('report when nothing can be stored', () => {
    expect(saveGame(null, story, { state, entries })).toBe(false);
    expect(saveGame(blockedStore, story, { state, entries })).toBe(false);
    expect(loadGame(null, story)).toEqual({ kind: 'none' });
    expect(() => deleteGame(blockedStore, story)).not.toThrow();
  });
});
