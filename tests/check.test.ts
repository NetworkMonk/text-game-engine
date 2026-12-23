import { describe, expect, it } from 'vitest';
import { checkStory } from '../src/engine/check.ts';
import { BUILTIN_PALETTES, contrast } from '../src/engine/moods.ts';
import type { StoryInput } from '../src/engine/schema.ts';
import { lines, makeStory } from './helpers.ts';

const hall = { name: 'Hall', description: 'A bare hall.' };
const check = (changes: Partial<StoryInput>, assets: string[] = []) =>
  checkStory(makeStory(changes), new Set(assets));
const found = (changes: Partial<StoryInput>, assets?: string[]) => lines(check(changes, assets));

describe('checkStory', () => {
  it('finds nothing wrong with the smallest story', () => {
    expect(found({})).toEqual([]);
  });

  it('suggests a fix for a mistyped room', () => {
    const rooms = {
      hall: { ...hall, exits: { west: { to: 'tea_house' } } },
      teahouse: { ...hall, exits: { east: { to: 'hall' } } },
    };
    expect(found({ rooms })).toContain(
      'rooms.hall.exits.west: there is no room called "tea_house". Did you mean "teahouse"?',
    );
  });

  it('is not fooled by names JavaScript objects already have', () => {
    expect(found({ start: 'constructor' })[0]).toMatch(/^start: there is no room called "constructor"/);
  });

  it.each<[string, Partial<StoryInput>]>([
    ['items.key.at', { items: { key: { names: ['key'], description: 'x', at: 'attic' } } }],
    ['rules.0.when.action', { rules: [{ when: { action: 'dance' }, do: [{ say: 'x' }] }] }],
    ['rules.0.when.action', { rules: [{ when: { action: 'inventory' }, do: [{ say: 'x' }] }] }],
    ['rules.0.when.any.0.target', { rules: [{ when: { any: [{ target: 'ghost' }] }, do: [{ say: 'x' }] }] }],
    ['rules.0.when.facts.lit', { rules: [{ when: { facts: { lit: true } }, do: [{ say: 'x' }] }] }],
    ['rules.0.do.0.give', { rules: [{ do: [{ give: 'key' }] }] }],
    ['rules.0.do.0.end', { rules: [{ do: [{ end: 'joy' }] }] }],
    ['rules.0.do.0.say.0.when.room', { rules: [{ do: [{ say: [{ when: { room: 'attic' }, text: 'x' }] }] }] }],
    ['rules.0.do.0.default', { rules: [{ on: 'turn', do: [{ default: true }] }] }],
    ['verbs.wave.suggest.on.0', { verbs: { wave: { words: ['wave'], suggest: { on: ['ferry'] } } } }],
    ['mood.palette', { mood: { palette: 'mauve' } }],
    ['music.song.file', { music: { song: { file: 'assets/song.mp3' } } }],
  ])('reports an error at %s', (path, changes) => {
    const errors = check(changes).filter((p) => p.severity === 'error');
    expect(errors.map((p) => p.path)).toEqual([path]);
  });

  it('checks that a fact is given the right kind of value', () => {
    const facts = { lit: { scope: 'resets' as const, initial: false } };
    expect(found({ facts, rules: [{ when: { facts: { lit: true } }, do: [{ set: { lit: 'yes' } }] }] })).toEqual([
      'rules.0.do.0.set.lit: "lit" holds a boolean, not a string.',
    ]);
  });

  it('keeps "remembers" for facts that survive the loop', () => {
    const facts = { lit: { scope: 'resets' as const, initial: false } };
    const rules = [{ when: { remembers: 'lit' }, do: [{ say: 'x' }] }];
    expect(found({ facts, rules, loop: {} })[0]).toMatch(/^rules\.0\.when\.remembers: "lit" resets with the loop/);
  });

  it('refuses loop features in a story without a loop', () => {
    const errors = check({
      facts: { known: { scope: 'remembered', initial: false } },
      rules: [{ when: { loop: { min: 2 }, remembers: 'known' }, do: [{ end: 'brief' }] }],
      endings: { brief: { title: 'Brief', text: 'x', final: false } },
    });
    expect(errors.map((p) => p.path)).toEqual(['rules.0.when.loop', 'endings.brief.final', 'facts.known.scope']);
  });

  it('refuses two things with the same name', () => {
    const lantern = { names: ['paper lantern'], description: 'x', at: 'hall' };
    expect(check({ items: { one: lantern, two: lantern } }).map((p) => p.path)).toEqual(['items.two']);
  });

  it('refuses a verb phrase that belongs to another action', () => {
    expect(found({ verbs: { grab: { words: ['take'] } } })).toEqual([
      'verbs.grab.words: "take" already belongs to the action "take".',
    ]);
  });

  it('warns about loose ends without refusing the story', () => {
    const problems = check({
      rooms: { hall, attic: hall },
      facts: { lit: { scope: 'resets', initial: false } },
      rules: [{ do: [{ set: { lit: true } }] }],
      endings: { joy: { title: 'Joy', text: 'x' } },
      palettes: { fog: { background: '#777777', text: '#888888', dim: '#ffffff', accent: '#000000', particle: '#777777' } },
    });
    expect(problems.every((p) => p.severity === 'warning')).toBe(true);
    expect(problems.map((p) => p.path)).toEqual([
      'endings.joy', 'rules.0.do.0.set.lit', 'rooms.attic', 'palettes.fog.text', 'palettes.fog.dim',
    ]);
  });
});

describe('built-in palettes', () => {
  it.each(Object.entries(BUILTIN_PALETTES))('%s is readable', (_, palette) => {
    for (const key of ['text', 'dim', 'accent'] as const) {
      expect(contrast(palette[key], palette.background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
