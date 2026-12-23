import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { begin, exitTargets, loadStory, step, suggestionsFor, thingsHere } from '../src/engine/index.ts';
import { play } from './play.ts';

const loaded = loadStory(readFileSync(new URL('../stories/tiny/story.json', import.meta.url)));
if (!loaded.ok) throw new Error('the tiny story does not load');
const { story } = loaded;
const labels = (commands: string[], id: string) =>
  suggestionsFor(story, play(story, ...commands).state, id).map((s) => s.label);

describe('suggestionsFor', () => {
  it('fits the thing and where it is', () => {
    expect(labels(['north'], 'marta')).toEqual(['Talk to', 'Ask about…', 'Look at']);
    expect(labels(['north'], 'paper_lantern')).toEqual(['Look at', 'Take']);
    expect(labels(['north'], 'iron_lantern')).toEqual(['Look at']);
    expect(labels(['north', 'take paper lantern'], 'paper_lantern')).toEqual(['Look at', 'Show to Marta', 'Put down']);
    expect(labels(['north'], 'ferry')).toEqual([]);
  });

  it('holds back a verb until the story allows it', () => {
    expect(labels([], 'ferry')).toEqual(['Look at']);
    const known = ['north', 'say please', 'up', 'read logbook', 'close eyes'];
    expect(labels(known, 'ferry')).toEqual(['Look at', 'Wave']);
  });

  it('only offers input the parser understands', () => {
    for (const commands of [[], ['north'], ['north', 'take paper lantern'], ['north', 'say please', 'up']]) {
      const { state } = play(story, ...commands);
      for (const thing of thingsHere(story, state)) {
        for (const { input, complete } of suggestionsFor(story, state, thing.id)) {
          const after = step(story, state, complete ? input : `${input}ferry`);
          expect(after.state.turns, input).toBe(state.turns + 1);
        }
      }
    }
  });
});

describe('exitTargets', () => {
  it('names each way out', () => {
    expect(exitTargets(story, begin(story).state)).toEqual([{ direction: 'north', names: ['cottage', 'north'] }]);
  });
});
