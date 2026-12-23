import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadStory } from '../src/engine/loader.ts';
import { exitTargets, suggestionsFor } from '../src/engine/suggestions.ts';
import { lines } from './helpers.ts';
import { play } from './play.ts';

const loaded = loadStory(readFileSync(new URL('../stories/the-moonflower/story.json', import.meta.url)));
if (!loaded.ok) throw new Error(lines(loaded.problems).join('\n'));
const { story } = loaded;

const IN_THE_SHED = ['lift flowerpot', 'east'];
const CARRYING = [...IN_THE_SHED, 'take matchbox', 'take watering can', 'west'];
const WARM = [...CARRYING, 'north', 'light stove'];
const WATERED = [...WARM, 'water moonflower'];

const run = (...commands: string[]) => play(story, ...commands);
const palette = (...commands: string[]) => run(...commands).state.mood?.palette;

describe('The Moonflower', () => {
  it('loads with nothing to report', () => {
    expect(loaded.warnings).toEqual([]);
  });

  it('ends in bloom for a player who waits alone', () => {
    expect(run(...WATERED, 'wait', 'wait', 'wait').state.ended).toBeNull();
    expect(run(...WATERED, 'wait', 'wait', 'wait', 'wait').state.ended).toEqual({ ending: 'in_bloom', final: true });
  });

  it('ends in good company for a player who asks Mr Finch in', () => {
    const { state } = run(...WATERED, 'south', 'invite mr finch', 'north', 'wait', 'wait', 'wait');
    expect(state.ended).toEqual({ ending: 'good_company', final: true });
  });

  it('keeps the shed locked until the key is found', () => {
    expect(run('east').text).toMatch(/too dull to steal/);
    expect(run('lift flowerpot', 'use key').state.room).toBe('shed');
  });

  it('wants warmth, then water, then company', () => {
    expect(run('north', 'light stove').text).toBe('You have nothing to light it with.');
    expect(run('north', 'water moonflower').text).toBe('You have nothing to water it with.');
    expect(run(...CARRYING, 'north', 'water moonflower').text).toMatch(/nothing comes out/);
    expect(run('invite mr finch').text).toMatch(/Get the stove going/);
  });

  it('lets matches and the can be used by name', () => {
    expect(run(...CARRYING, 'north', 'use matches', 'use can').state.facts).toMatchObject({ stove_lit: true, watered: true });
  });

  it('is warm only where the stove is', () => {
    expect(palette(...CARRYING, 'north')).toBe('frost');
    expect(palette(...WARM)).toBe('stove_glow');
    expect(palette(...WARM, 'south')).toBe('frost');
    expect(palette(...WARM, 'south', 'north')).toBe('stove_glow');
  });

  it('gives a hint for every step', () => {
    const steps = [[], IN_THE_SHED, CARRYING, WARM, WATERED];
    expect(new Set(steps.map((step) => run(...step, 'hint').text)).size).toBe(5);
  });

  it('can be finished by tapping', () => {
    const taps: [string, string][] = [
      ['flowerpot', 'Lift'], ['east', ''], ['matchbox', 'Take'], ['watering_can', 'Take'], ['west', ''], ['north', ''],
      ['stove', 'Light'], ['south', ''], ['finch', 'Invite'], ['north', ''], ['moonflower', 'Water'],
    ];
    const typed: string[] = [];
    for (const [id, label] of taps) {
      const { state } = run(...typed);
      const input = label
        ? suggestionsFor(story, state, id).find((offer) => offer.label === label)?.input
        : exitTargets(story, state).find((exit) => exit.direction === id)?.direction;
      expect(input, `${id} ${label}`).toBeDefined();
      typed.push(input!);
    }
    expect(run(...typed, 'wait', 'wait', 'wait', 'wait').state.ended?.ending).toBe('good_company');
  });
});
