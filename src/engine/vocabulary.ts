import type { Direction, Story } from './schema.ts';

export interface VerbSpec {
  words: string[];
  /** What follows the verb. `text` keeps the player's own words; `exit` is a direction or place. */
  object: 'none' | 'optional' | 'required' | 'text' | 'exit';
  /** A second part introduced by a linking word, as in "give letter TO ren". */
  second?: { after: string[]; kind: 'thing' | 'topic'; required: boolean };
  /** Which part may be left out when only one character is present. */
  person?: 'target' | 'with';
  /** Free commands never use a turn, and rules can't react to them. */
  free?: boolean;
}

export const BUILTIN_VERBS: Record<string, VerbSpec> = {
  go: { words: ['go', 'go to', 'walk', 'walk to', 'run', 'run to', 'head', 'head to', 'enter'], object: 'exit' },
  /** The parser turns this into "go", so rules see an ordinary move. */
  back: { words: ['back', 'go back', 'return'], object: 'none', free: true },
  look: { words: ['look', 'l', 'look around'], object: 'optional' },
  examine: { words: ['examine', 'x', 'look at', 'inspect'], object: 'required' },
  take: { words: ['take', 'get', 'grab', 'pick up'], object: 'required' },
  drop: { words: ['drop', 'put down'], object: 'required' },
  open: { words: ['open'], object: 'required' },
  close: { words: ['close', 'shut'], object: 'required' },
  read: { words: ['read'], object: 'required' },
  use: { words: ['use'], object: 'required', second: { after: ['on', 'with'], kind: 'thing', required: false } },
  give: {
    words: ['give', 'offer'],
    object: 'required',
    second: { after: ['to'], kind: 'thing', required: true },
    person: 'with',
  },
  show: {
    words: ['show'],
    object: 'required',
    second: { after: ['to'], kind: 'thing', required: true },
    person: 'with',
  },
  talk: {
    words: ['talk', 'talk to', 'talk with', 'speak', 'speak to', 'speak with', 'greet'],
    object: 'required',
    person: 'target',
  },
  ask: {
    words: ['ask'],
    object: 'required',
    second: { after: ['about', 'for'], kind: 'topic', required: true },
    person: 'target',
  },
  say: { words: ['say', 'whisper'], object: 'text' },
  wait: { words: ['wait', 'z'], object: 'none' },
  inventory: { words: ['inventory', 'i', 'inv'], object: 'none', free: true },
  help: { words: ['help', 'commands'], object: 'none', free: true },
  hint: { words: ['hint', 'hints'], object: 'none', free: true },
  save: { words: ['save', 'load'], object: 'none', free: true },
  settings: { words: ['settings', 'options'], object: 'none', free: true },
  new_game: { words: ['new game'], object: 'none', free: true },
};

/** Words for the last person or thing mentioned. Which word is used for whom is the player's business. */
export const PERSON_WORDS = new Set(['her', 'him', 'she', 'he', 'them', 'they']);
export const THING_WORDS = new Set(['it', 'that', 'them']);

/** Real verbs the engine lacks. Never "corrected" into another verb: "lock door" is not "look door". */
export const NEVER_CORRECT = new Set([
  'lock', 'unlock', 'pull', 'push', 'kick', 'hit', 'jump', 'sing', 'sit', 'stand', 'eat', 'drink', 'call',
  'shout', 'climb', 'kiss', 'hug', 'love', 'cook', 'book', 'turn', 'quit', 'exit', 'leave', 'send', 'sell', 'wave',
]);

export const DIRECTION_WORDS: Record<string, Direction> = {
  north: 'north', n: 'north', northeast: 'northeast', ne: 'northeast',
  east: 'east', e: 'east', southeast: 'southeast', se: 'southeast',
  south: 'south', s: 'south', southwest: 'southwest', sw: 'southwest',
  west: 'west', w: 'west', northwest: 'northwest', nw: 'northwest',
  up: 'up', u: 'up', upstairs: 'up', down: 'down', d: 'down', downstairs: 'down',
  in: 'in', inside: 'in', out: 'out', outside: 'out',
};

/** The built-in verbs plus the story's own. Reusing a built-in id adds synonyms to it. */
export function verbTable(story: Story): Record<string, VerbSpec> {
  const table: Record<string, VerbSpec> = { ...BUILTIN_VERBS };
  for (const [id, verb] of Object.entries(story.verbs)) {
    const builtin = Object.hasOwn(BUILTIN_VERBS, id) ? BUILTIN_VERBS[id] : undefined;
    table[id] = builtin
      ? { ...builtin, words: [...builtin.words, ...verb.words] }
      : { words: verb.words, object: verb.object };
  }
  if (story.loop) {
    table['restart'] = { words: story.loop.restart?.words ?? ['restart'], object: 'none', free: true };
  }
  return table;
}
