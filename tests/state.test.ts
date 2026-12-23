import { describe, expect, it } from 'vitest';
import type { Condition } from '../src/engine/schema.ts';
import { createState, currentMood, holds, pickText, resetLoop, thingsElsewhere, thingsHere } from '../src/engine/state.ts';
import { makeStory } from './helpers.ts';

const story = makeStory({
  mood: { weather: 'blossom', palette: 'dusk' },
  rooms: {
    hall: {
      name: 'Hall',
      description: 'x',
      scenery: { fire: { names: ['fire'], description: 'x', when: { facts: { lit: true } } } },
    },
    yard: { name: 'Yard', description: 'x', mood: { palette: 'frost' } },
  },
  items: {
    key: { names: ['key'], description: 'x', at: 'player' },
    coin: { names: ['coin'], description: 'x', at: 'yard' },
  },
  facts: {
    lit: { scope: 'resets', initial: false },
    count: { scope: 'resets', initial: 0 },
    name: { scope: 'remembered', initial: false },
  },
  loop: {},
});

describe('holds', () => {
  const state = { ...createState(story), loop: 2 };
  const command = { action: 'say', target: 'key', topic: 'sparrow' };

  it.each<[Condition, boolean]>([
    [{}, true],
    [{ room: 'hall' }, true],
    [{ room: 'yard' }, false],
    [{ room: 'hall', has: 'coin' }, false],
    [{ has: 'key' }, true],
    [{ action: 'say', topic: 'Sparrow!' }, true],
    [{ action: 'say', topic: 'the sparrow' }, true],
    [{ action: 'say', topic: 'please' }, false],
    [{ action: 'say', topic: 'crow' }, false],
    [{ with: 'coin' }, false],
    [{ facts: { lit: false, count: 0 } }, true],
    [{ facts: { count: 1 } }, false],
    [{ remembers: 'name' }, false],
    [{ loop: { min: 2, max: 2 } }, true],
    [{ loop: { min: 3 } }, false],
    [{ loop: { max: 1 } }, false],
    [{ seen: 'never' }, true],
    [{ any: [{ room: 'yard' }, { has: 'key' }] }, true],
    [{ any: [{ room: 'yard' }] }, false],
    [{ not: { room: 'yard' } }, true],
    [{ not: { room: 'hall' } }, false],
  ])('%j is %s', (when, expected) => {
    expect(holds(when, { story, state, command })).toBe(expected);
  });

  it('never matches a command when there is none', () => {
    expect(holds({ action: 'say' }, { story, state })).toBe(false);
  });
});

describe('pickText', () => {
  it('uses the first variant that applies', () => {
    const view = { story, state: createState(story) };
    expect(pickText([{ when: { room: 'yard' }, text: 'a' }, { text: 'b' }], view)).toBe('b');
    expect(pickText([{ when: { room: 'yard' }, text: 'a' }], view)).toBe('');
    expect(pickText(undefined, view)).toBe('');
  });
});

describe('resetLoop', () => {
  it('keeps memories and puts everything else back', () => {
    const state = createState(story);
    state.places['key'] = 'yard';
    state.room = 'yard';
    state.visitedThisLoop = ['hall', 'yard'];
    state.visitedEver = ['hall', 'yard'];
    state.met = ['key'];
    Object.assign(state.facts, { lit: true, count: 3, name: true });

    resetLoop(story, state);

    expect(state).toMatchObject({
      loop: 2,
      room: 'hall',
      places: { key: 'player', coin: 'yard' },
      visitedThisLoop: [],
      visitedEver: ['hall', 'yard'],
      met: ['key'],
      facts: { lit: false, count: 0, name: true },
    });
  });
});

describe('what is here', () => {
  it('includes carried items and only the scenery that is showing', () => {
    const state = createState(story);
    expect(thingsHere(story, state).map((t) => t.id)).toEqual(['key']);
    state.facts['lit'] = true;
    expect(thingsHere(story, state).map((t) => t.id)).toEqual(['key', 'fire']);
  });

  it('lists things elsewhere only once met', () => {
    const state = createState(story);
    expect(thingsElsewhere(story, state)).toEqual([]);
    state.met = ['coin'];
    expect(thingsElsewhere(story, state).map((t) => t.id)).toEqual(['coin']);
  });
});

describe('currentMood', () => {
  it('layers the room over the story, and rules over both', () => {
    const state = { ...createState(story), room: 'yard' };
    expect(currentMood(story, state)).toEqual({ weather: 'blossom', palette: 'frost' });
    state.moodOverride = { weather: 'rain' };
    expect(currentMood(story, state)).toEqual({ weather: 'rain', palette: 'frost' });
  });
});
