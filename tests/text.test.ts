import { describe, expect, it } from 'vitest';
import { spoken, toEntries } from '../src/ui/entries.ts';
import { segment, targetsIn } from '../src/ui/links.ts';
import type { Target } from '../src/ui/links.ts';
import { FADE, LONGEST, stagger } from '../src/ui/reveal.ts';
import { makeStory } from './helpers.ts';
import { play } from './play.ts';

describe('toEntries', () => {
  it('keeps what can be read and leaves out the rest', () => {
    expect(
      toEntries([
        { type: 'mood', mood: {} },
        { type: 'reset', loop: 2, text: 'Darkness.' },
        { type: 'reset', loop: 3, text: '' },
        { type: 'room', room: 'hall', name: 'Hall', description: 'Bare.', exits: [], image: { src: 'a', alt: 'A hall' } },
        { type: 'text', style: 'note', text: 'Hm.' },
        { type: 'end', ending: null, title: 'Game over', text: 'Done.', final: true },
        { type: 'request', what: 'settings' },
      ]),
    ).toEqual([
      { kind: 'text', text: 'Darkness.' },
      { kind: 'room', title: 'Hall', text: 'Bare.', image: { src: 'a', alt: 'A hall' } },
      { kind: 'note', text: 'Hm.' },
      { kind: 'end', title: 'Game over', text: 'Done.' },
    ]);
  });
});

describe('spoken', () => {
  it('says everything except the command the player just typed', () => {
    expect(
      spoken([
        { kind: 'command', text: 'north' },
        { kind: 'room', title: 'Hall', text: 'Bare.', image: { src: 'a', alt: 'A hall' } },
        { kind: 'text', text: 'Ren is here.' },
      ]),
    ).toBe('Hall. Image: A hall. Bare.\nRen is here.');
  });

  it('says "smudged" for words that can\'t be read', () => {
    expect(spoken([{ kind: 'text', text: 'Please ░░░░░ come ░░ bring ░░ ░░░░.' }])).toBe(
      'Please smudged come smudged bring smudged.',
    );
  });
});

describe('segment', () => {
  const thing = (id: string, ...names: string[]): Target => ({ kind: 'thing', id, names });
  const ferry = thing('ferry', 'ferry', 'boat');
  const paper = thing('paper', 'paper lantern');
  const iron = thing('iron', 'iron lantern');
  const north: Target = { kind: 'exit', id: 'north', names: ['cottage', 'north'] };
  const found = (text: string, targets: Target[]) =>
    segment(text, targets).flatMap(({ text: words, target }) => (target ? [`${words}=${target.id}`] : []));

  it('finds names as whole words, whatever their case', () => {
    expect(segment('The Ferry leaves.', [ferry])).toEqual([
      { text: 'The ' }, { text: 'Ferry', target: ferry }, { text: ' leaves.' },
    ]);
    expect(found('Ferryman! A steamboat.', [ferry])).toEqual([]);
  });

  it('prefers the longest name and accepts the last word alone', () => {
    expect(found('A paper lantern. The lantern glows.', [paper])).toEqual(['paper lantern=paper', 'lantern=paper']);
  });

  it('leaves a word alone when it could mean two things', () => {
    expect(found('A lantern, an iron lantern.', [paper, iron])).toEqual(['iron lantern=iron']);
  });

  it('finds ways out', () => {
    expect(found('A cottage stands to the north.', [north])).toEqual(['cottage=north', 'north=north']);
  });

  it('never loses a character, even with odd names', () => {
    const odd = thing('odd', 'C++ (old)', 'a.b', 'festival-goers');
    const text = 'x C++ (old) a.b axb <b>boat</b> festival-goers';
    expect(segment(text, [odd, ferry]).map((s) => s.text).join('')).toBe(text);
    expect(found('Two festival-goers.', [odd])).toEqual(['festival-goers=odd']);
    expect(segment('Nothing here.', [])).toEqual([{ text: 'Nothing here.' }]);
  });

  it('offers nothing once the story has ended', () => {
    const story = makeStory({
      items: { key: { names: ['key'], description: 'x', at: 'hall' } },
      rules: [{ when: { action: 'wait' }, do: [{ reset: 'Over.' }] }],
    });
    expect(targetsIn(story, play(story).state)).toHaveLength(1);
    expect(targetsIn(story, play(story, 'wait').state)).toEqual([]);
  });
});

describe('stagger', () => {
  it('never lets a passage take longer than the limit', () => {
    for (const speed of ['slow', 'normal', 'fast', 'instant'] as const) {
      for (const length of [0, 1, 80, 400, 5000]) {
        expect(length * stagger(length, speed) + FADE).toBeLessThanOrEqual(LONGEST + 0.001);
      }
    }
  });

  it('respects the chosen speed for short text', () => {
    expect(stagger(20, 'slow')).toBeGreaterThan(stagger(20, 'normal'));
    expect(stagger(20, 'instant')).toBe(0);
  });
});
