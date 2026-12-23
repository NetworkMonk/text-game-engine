import { describe, expect, it } from 'vitest';
import { parse } from '../src/engine/parser.ts';
import type { Nameable, ParseContext } from '../src/engine/parser.ts';
import { verbTable } from '../src/engine/vocabulary.ts';
import { makeStory } from './helpers.ts';

const paper: Nameable = { id: 'paper_lantern', kind: 'item', names: ['paper lantern'] };
const stone: Nameable = { id: 'stone_lantern', kind: 'scenery', names: ['stone lantern'], adjectives: ['mossy'] };
const letter: Nameable = { id: 'letter', kind: 'item', names: ['letter'] };
const ito: Nameable = {
  id: 'ito', kind: 'character', names: ['Mrs Ito', 'innkeeper'], topics: { hana: { names: ['Hana', 'your sister'] } },
};
const ren: Nameable = { id: 'ren', kind: 'character', names: ['Ren'] };

const verbs = verbTable(
  makeStory({
    verbs: { wave: { words: ['wave', 'wave at', 'say goodbye'] }, take: { words: ['collect'] } },
    loop: { restart: { words: ['close eyes'] } },
  }),
);
const context = (changes: Partial<ParseContext> = {}): ParseContext => ({
  verbs, here: [letter, ito], elsewhere: [], exits: [{ direction: 'west', names: ['tea house'] }], ...changes,
});
function command(input: string, changes?: Partial<ParseContext>) {
  const result = parse(input, context(changes));
  if (result.kind !== 'command') throw new Error(`${input}: ${result.message}`);
  return result.command;
}
function message(input: string, changes?: Partial<ParseContext>) {
  const result = parse(input, context(changes));
  if (result.kind === 'command') throw new Error(`${input} was understood`);
  return result.message;
}

describe('commands', () => {
  it.each([
    ['look', { action: 'look' }],
    ['LOOK AT THE LETTER!', { action: 'examine', target: 'letter' }],
    ['look letter', { action: 'examine', target: 'letter' }],
    ['pick up letter', { action: 'take', target: 'letter' }],
    ['collect letter', { action: 'take', target: 'letter' }],
    ['give letter to mrs ito', { action: 'give', target: 'letter', with: 'ito' }],
    ['show letter', { action: 'show', target: 'letter', with: 'ito' }],
    ['talk', { action: 'talk', target: 'ito' }],
    ['speak to innkeeper', { action: 'talk', target: 'ito' }],
    ['ask ito about hana', { action: 'ask', target: 'ito', topic: 'hana' }],
    ['ask about your sister', { action: 'ask', target: 'ito', topic: 'hana' }],
    ['talk to ito about the weather', { action: 'ask', target: 'ito', topic: 'weather' }],
    ['say sparrow', { action: 'say', topic: 'sparrow' }],
    ['say please', { action: 'say', topic: 'please' }],
    ['please say the answer to the innkeeper', { action: 'say', topic: 'the answer', target: 'ito' }],
    ['say sparrow to mrs ito', { action: 'say', topic: 'sparrow', target: 'ito' }],
    ['say welcome to nowhere', { action: 'say', topic: 'welcome to nowhere' }],
    ['say goodbye', { action: 'wave' }],
    ['wave at ito', { action: 'wave', target: 'ito' }],
    ['close eyes', { action: 'restart' }],
    ['wait for ito', { action: 'wait' }],
  ])('%s', (input, expected) => {
    expect(command(input)).toEqual(expected);
  });

  it.each(['west', 'w', 'go west', 'go to the tea house', 'enter tea house'])('moves with "%s"', (input) => {
    expect(command(input)).toEqual({ action: 'go', direction: 'west' });
  });

  it('understands a direction with no exit, so the world can answer', () => {
    expect(command('north')).toEqual({ action: 'go', direction: 'north' });
  });
});

describe('pronouns', () => {
  const recent = { thing: 'letter', person: 'ren' };
  const here = [letter, ito, ren];

  it.each([
    ['read it', { action: 'read', target: 'letter' }],
    ['ask her about hana', { action: 'ask', target: 'ren', topic: 'hana' }],
    ['give it to him', { action: 'give', target: 'letter', with: 'ren' }],
  ])('%s', (input, expected) => {
    expect(command(input, { here, recent })).toEqual(expected);
  });

  it('means the only person here when nobody has been mentioned', () => {
    expect(command('talk to her')).toEqual({ action: 'talk', target: 'ito' });
  });

  it('does not reach things that are no longer here', () => {
    expect(message('read it', { here: [ito], recent })).toBe('It isn\'t clear who or what "it" is.');
    expect(message('talk to them', { here: [], recent })).toMatch(/isn't clear/);
  });
});

describe('going back', () => {
  it('becomes an ordinary move', () => {
    expect(command('go back', { back: 'west' })).toEqual({ action: 'go', direction: 'west' });
    expect(command('back', { back: 'west' })).toEqual({ action: 'go', direction: 'west' });
  });

  it('says so when there is no way back', () => {
    expect(message('go back')).toBe("You can't go back from here.");
  });
});

describe('typos', () => {
  it('corrects verbs, things and exits, and says so', () => {
    expect(parse('exmaine lettr', context())).toEqual({
      kind: 'command', command: { action: 'examine', target: 'letter' }, corrections: ['examine', 'letter'],
    });
    expect(command('go to tea huose')).toEqual({ action: 'go', direction: 'west' });
    expect(command('nroth')).toEqual({ action: 'go', direction: 'north' });
  });

  it('never turns one real verb into another', () => {
    expect(command('save')).toEqual({ action: 'save' });
    expect(message('lock letter')).toMatch(/don't know how to "lock"/);
  });

  it('leaves speech exactly as typed', () => {
    expect(command('say letr')).toEqual({ action: 'say', topic: 'letr' });
  });
});

describe('questions', () => {
  const here = [paper, stone, letter];

  it('asks which one, and accepts just the answer', () => {
    const first = parse('examine lantern', context({ here }));
    if (first.kind !== 'question') throw new Error('expected a question');
    expect(first.message).toBe('Which do you mean, the paper lantern or the stone lantern?');
    const pending = first.pending;
    expect(command('mossy', { here, pending })).toEqual({ action: 'examine', target: 'stone_lantern' });
    expect(command('the paper', { here, pending })).toEqual({
      action: 'examine', target: 'paper_lantern',
    });
    expect(message('lantern', { here, pending })).toBe(first.message);
  });

  it('forgets the question if the player does something else', () => {
    const first = parse('take lantern', context({ here }));
    if (first.kind !== 'question') throw new Error('expected a question');
    expect(command('read letter', { here, pending: first.pending })).toEqual({ action: 'read', target: 'letter' });
  });

  it('asks about the second part and keeps the first', () => {
    const people = [letter, { ...ito, names: ['old keeper'] }, { ...ren, names: ['young keeper'] }];
    const first = parse('give letter to keeper', context({ here: people }));
    if (first.kind !== 'question') throw new Error('expected a question');
    expect(command('young', { here: people, pending: first.pending })).toEqual({
      action: 'give', target: 'letter', with: 'ren',
    });
  });

  it('does not ask when the words are one full name', () => {
    const lantern: Nameable = { id: 'lantern', kind: 'item', names: ['lantern'] };
    expect(command('take lantern', { here: [paper, lantern] })).toEqual({ action: 'take', target: 'lantern' });
  });
});

describe('failures', () => {
  it.each([
    ['', /Type what you want to do/],
    ['???', /Type what you want to do/],
    ['juggle letter', /don't know how to "juggle"/],
    ['take', /What do you want to take\?/],
    ['ask ito', /What do you want to ask Mrs Ito about\?/],
    ['take moon', /don't see any "moon" here/],
    ['go to market', /don't see a way to "market"/],
    ['go', /Which way/],
    ['say', /What do you want to say/],
  ])('"%s"', (input, expected) => {
    expect(message(input)).toMatch(expected);
  });

  it('asks who when there is more than one person', () => {
    expect(message('talk', { here: [ito, ren] })).toBe('Who do you want to talk to?');
    expect(message('give letter', { here: [letter, ito, ren] })).toBe('Who do you want to give it to?');
  });

  it('says when something met before is not here', () => {
    expect(message('take lantern', { elsewhere: [paper] })).toBe("The paper lantern isn't here.");
    expect(message('examine stone lantern', { elsewhere: [stone] })).toBe("You can't see the stone lantern from here.");
  });

  it('needs a noun, not only a describing word', () => {
    expect(message('take paper', { here: [paper] })).toMatch(/don't see any "paper"/);
  });
});
