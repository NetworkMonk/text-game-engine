import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadStory } from '../src/engine/loader.ts';
import type { Text } from '../src/engine/schema.ts';
import { begin, step } from '../src/engine/world.ts';
import { lines } from './helpers.ts';
import { play } from './play.ts';
import type { Play } from './play.ts';

const bytes = readFileSync(new URL('../stories/the-last-blossom/story.json', import.meta.url));
const loaded = loadStory(bytes);
if (!loaded.ok) throw new Error(lines(loaded.problems).join('\n'));
const { story } = loaded;

const TO_THE_BRIDGE = ['north', 'north', 'east'];
const FIRST_LINE = ['north', 'west', 'say sparrow'];
const SECOND_LINE = [...FIRST_LINE, 'up', 'read receipt'];
const THIRD_LINE = [...SECOND_LINE, 'down', 'east', 'north', 'read blue wish'];
const LANTERN = [...THIRD_LINE, 'south', 'east', 'talk to ren'];
const WHOLE_LETTER = [...LANTERN, 'look at lantern'];
const nights = (count: number) => Array.from({ length: count }, () => ['wave', 'close eyes']).flat();

const run = (...commands: string[]) => play(story, ...commands);
const ending = ({ state }: Play) => state.ended?.ending;

describe('The Last Blossom', () => {
  it('loads with nothing to report', () => {
    expect(loaded.warnings).toEqual([]);
  });

  it('can be finished in one night and one wave', () => {
    const last = run(...TO_THE_BRIDGE, 'wait', 'talk to woman', 'west', 'south', 'west', ...WHOLE_LETTER.slice(2), 'close eyes', 'wave');
    expect(ending(last)).toBe('goodbye');
    expect(last.state.ended?.final).toBe(true);
    expect(last.state.loop).toBe(2);
  });

  it('can be finished one discovery a night', () => {
    const last = run(
      ...TO_THE_BRIDGE, 'follow woman',
      ...FIRST_LINE, 'up', 'close eyes',
      ...SECOND_LINE, 'close eyes',
      'north', 'north', 'read blue wish', 'take blue wish',
      'north', 'east', 'talk to ren', 'look at lantern', 'close eyes',
      'wave',
    );
    expect(ending(last)).toBe('goodbye');
    expect(last.state.loop).toBe(6);
  });

  it.each([
    ['chasing the woman', [...TO_THE_BRIDGE, 'follow woman']],
    ['crossing the bridge', [...TO_THE_BRIDGE, 'cross bridge']],
    ['going east from the bridge', [...TO_THE_BRIDGE, 'east']],
    ['forcing the door', ['north', 'west', 'force door']],
    ['taking the wish', ['north', 'north', 'take blue wish']],
    ['asking a third time', ['north', 'west', 'ask mrs ito about hana', 'ask her about hana', 'ask her about hana']],
  ])('starts the night again after %s', (_, commands) => {
    const { state, output } = run(...commands);
    expect(output[0]?.type).toBe('reset');
    expect(state).toMatchObject({ loop: 2, room: 'platform' });
    expect(run(...commands.slice(0, -1)).state.loop).toBe(1);
  });

  it('is safe at the bridge once the woman has come back', () => {
    expect(run(...TO_THE_BRIDGE, 'wait', 'follow woman', 'cross bridge', 'east').state.loop).toBe(1);
  });

  it.each([
    ['stranger', ['wave']],
    ['stranger', [...TO_THE_BRIDGE, 'follow woman', 'wave']],
    ['almost', [...SECOND_LINE, 'down', 'east', 'north', 'take blue wish', 'wave to hana']],
    ['goodbye', [...WHOLE_LETTER, 'close eyes', 'say goodbye to hana']],
  ])('ends with "%s"', (id, commands) => {
    expect(ending(run(...commands))).toBe(id);
  });

  it.each(['wave', 'wave at the train', 'wave to hana', 'wave goodbye', 'say goodbye'])('understands "%s"', (command) => {
    expect(ending(run(...WHOLE_LETTER, 'close eyes', command))).toBe('goodbye');
  });

  it('gives one action before the train leaves', () => {
    expect(run('look at train').text).toContain('The doors close.');
    expect(run('north').text).toContain('Behind you the train pulls out.');
    expect(ending(run('look at train', 'wave'))).toBeUndefined();
    // Asking what you carry, or for a hint, costs nothing.
    expect(ending(run('inventory', 'hint', 'help', 'wave'))).toBe('stranger');
  });

  it('clears the letter one line at a time, and keeps it clear', () => {
    const smudged = (...commands: string[]) =>
      run(...commands, 'read letter').text.split('\n').map((line) => line.includes('░')).slice(1, 5);
    expect(smudged('north')).toEqual([true, true, true, true]);
    expect(smudged(...FIRST_LINE)).toEqual([false, true, true, true]);
    expect(smudged(...SECOND_LINE)).toEqual([false, false, true, true]);
    expect(smudged(...THIRD_LINE)).toEqual([false, false, false, true]);
    expect(smudged(...WHOLE_LETTER)).toEqual([false, false, false, false]);
    expect(smudged(...WHOLE_LETTER, 'close eyes', 'north')).toEqual([false, false, false, false]);
  });

  it('never lets go of the letter', () => {
    const { state } = run('north', 'drop letter', 'give letter to people');
    expect(state.places['letter']).toBe('player');
  });

  it('keeps the lantern back until three lines are clear', () => {
    expect(run(...SECOND_LINE, 'down', 'east', 'east', 'talk to ren').state.places['painted_lantern']).toBe('nowhere');
    expect(run(...LANTERN).state.places['painted_lantern']).toBe('player');
  });

  it('takes any way of saying the name', () => {
    for (const command of ['say sparrow', 'I am Sparrow', "I'm Sparrow", 'say sparrow to mrs ito', 'ask mrs ito about sparrow']) {
      expect(run('north', 'west', command).state.facts['line_1'], command).toBe(true);
    }
  });

  it('changes the weather with each night, and clears it on the last', () => {
    const weather = (...commands: string[]) => run(...commands).state.mood?.weather;
    expect(weather()).toBe('blossom');
    expect(weather(...nights(1))).toBe('rain');
    expect(weather(...nights(2))).toBe('snow');
    expect(weather(...nights(3), 'north', 'west', 'east')).toBe('snow');
    expect(weather(...nights(3), ...WHOLE_LETTER)).toBe('snow');
    expect(weather(...nights(3), ...WHOLE_LETTER, 'close eyes')).toBe('blossom');
  });

  it('nudges a player who is stuck, without repeating itself', () => {
    const hint = (...commands: string[]) => run(...commands, 'hint').text;
    const hints = [
      hint(), hint(...nights(1)), hint(...TO_THE_BRIDGE, 'wait', 'talk to woman'), hint(...FIRST_LINE),
      hint(...SECOND_LINE), hint(...THIRD_LINE), hint(...LANTERN), hint(...WHOLE_LETTER),
    ];
    expect(new Set(hints).size).toBe(story.hints.length);
  });

  it('has no line that a player can never read', () => {
    const seen = new Set<string>();
    for (const route of EVERYTHING) {
      let { state, output } = begin(story);
      for (const command of [...route, '']) {
        for (const event of output) {
          if ('text' in event) seen.add(event.text);
          if (event.type === 'room') seen.add(event.description);
        }
        ({ state, output } = step(story, state, command));
      }
    }
    expect(allLines().filter((line) => !seen.has(line))).toEqual([]);
  });
});

/** Every line in the story, wherever it is. */
function allLines(): string[] {
  const found: string[] = [];
  const add = (text: Text | undefined) =>
    found.push(...(typeof text === 'string' ? [text] : (text ?? []).map((variant) => variant.text)));
  add(story.intro);
  add(story.loop?.opening);
  add(story.loop?.restart?.text);
  add(story.loop?.restart?.introduce);
  for (const room of Object.values(story.rooms)) {
    add(room.description);
    for (const exit of Object.values(room.exits)) add(exit?.blocked);
    for (const thing of Object.values(room.scenery)) add(thing.description);
    for (const thing of Object.values(room.scenery)) add(thing.read);
  }
  for (const item of Object.values(story.items)) add(item.description);
  for (const person of Object.values(story.characters)) {
    for (const text of [person.description, person.greeting, person.unknown]) add(text);
    for (const topic of Object.values(person.topics)) add(topic.reply);
  }
  for (const verb of Object.values(story.verbs)) add(verb.reply);
  for (const rule of story.rules) for (const effect of rule.do) [effect.say, effect.reset].forEach(add);
  for (const hint of story.hints) found.push(hint.text);
  for (const end of Object.values(story.endings)) add(end.text);
  return [...new Set(found)].filter((line) => line !== '');
}

const looks = (...names: string[]) => names.map((name) => `look at ${name}`);
const asks = (who: string, ...topics: string[]) => topics.map((topic) => `ask ${who} about ${topic}`);

/** Between them, these read the whole story. */
const EVERYTHING: string[][] = [
  ['hint', 'look at train', 'look', 'wave', 'board', ...looks('timetable', 'lamp', 'bench', 'rails', 'drum', 'petals', 'path')],
  ['board train'],
  ['call hana'],
  ['wave', 'close eyes', 'hint', 'look at train', 'north', 'look at people', 'south', 'close eyes', 'read note'],
  [...nights(3), ...TO_THE_BRIDGE, 'read tag', 'follow woman', ...TO_THE_BRIDGE],
  [
    'north', 'read letter', 'drop letter', 'follow boy', 'wave', 'call hana', 'talk to people', 'look at people', 'show letter to people',
    'ask people about fish', ...looks('lanterns', 'goldfish', 'boy', 'drum', 'tea house', 'workshop', 'tree'), 'say sparrow', 'lift goldfish', 'force workshop',
    'west', 'look at mrs ito', 'talk to mrs ito', ...asks('her', 'room', 'train', 'festival', 'weather', 'letter', 'fish', 'hana', 'hana'),
    ...looks('key', 'cup', 'counter', 'tea', 'tables', 'stairs'), 'up', 'knock', 'drink tea', 'take key', 'east', 'west', 'ask mrs ito about hana', 'north', 'north', 'south', 'west', 'drink tea', 'look at tea',
  ],
  [
    ...TO_THE_BRIDGE, 'look at woman', 'call hana', 'wait', 'talk to her', 'talk to her', ...asks('her', 'hana', 'coat', 'sparrow', 'letter', 'fish'),
    'follow her', 'east', 'call hana', ...looks('bridge', 'stream', 'hillside'), 'look', 'hint', 'west', 'east', 'west',
    ...looks('tree', 'wishes', 'poles'), 'read wish', 'take blue wish', 'look at train', ...TO_THE_BRIDGE, 'wait',
  ],
  ['north', 'east', 'west', 'west', 'force door', 'north', 'north', 'south', 'west', 'close eyes', 'north', 'east'],
  [
    'north', 'east', 'talk to ren', ...asks('ren', 'hana', 'lantern', 'letter', 'fish'), ...looks('ren', 'fish', 'frames', 'lantern'), 'take lantern', 'west', 'east', 'west', 'south',
    ...FIRST_LINE, 'hint', 'talk to mrs ito', 'ask her about hana', 'up', ...looks('desk', 'brushes', 'ribbon', 'window', 'bed', 'hook', 'stairs'), 'read receipt', 'read receipt', 'hint', 'down', 'up', 'down',
    'east', 'north', 'read blue wish', 'read blue wish', 'hint', 'south', 'east', 'talk to ren', 'hint', 'look at lantern', 'talk to ren', 'show letter to ren', 'hint', 'read letter',
    'west', 'west', 'show letter to mrs ito', 'east', ...TO_THE_BRIDGE.slice(1), 'wait', 'show letter to woman', 'close eyes', ...FIRST_LINE, 'close eyes', 'wave',
  ],
  [...SECOND_LINE, 'close eyes', 'hint'],
  [...SECOND_LINE, 'down', 'force door', 'east', 'north', 'take blue wish', 'wave'],
];
