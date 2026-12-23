import { describe, expect, it } from 'vitest';
import type { StoryInput } from '../src/engine/schema.ts';
import { begin, resume, step } from '../src/engine/world.ts';
import { makeStory } from './helpers.ts';
import { play } from './play.ts';

const base: Partial<StoryInput> = {
  rooms: {
    hall: {
      name: 'Hall',
      description: [{ when: { seen: 'this_loop' }, text: 'The hall again.' }, { text: 'A bare hall.' }],
      exits: { north: { to: 'yard' }, up: { to: 'yard', when: { has: 'key' }, blocked: 'Locked.' } },
      scenery: { fire: { names: ['fire'], description: 'Low and red.' } },
    },
    yard: { name: 'Yard', description: 'Cold air.', exits: { south: { to: 'hall' } } },
  },
  items: {
    key: { names: ['key'], description: 'Brass.', read: 'It says 7.', at: 'hall' },
    anvil: { names: ['anvil'], description: '', here: '', at: 'hall', carry: false },
  },
  characters: {
    ren: {
      names: ['Ren'], description: 'Busy.', at: 'hall', greeting: 'Hello.',
      topics: { fire: { names: ['fire'], reply: 'It is warm.' } },
    },
  },
};
const story = makeStory(base);

it('does not take a wave for "save"', () => {
  expect(play(makeStory(), 'wave').text).toMatch(/don't know how to "wave"/);
});

describe('built-in actions', () => {
  it('opens with the room and what is in it', () => {
    const { output } = begin(story);
    expect(output.map((e) => ('text' in e ? e.text : e.type))).toEqual([
      'mood', 'room', 'There is a key here.', 'Ren is here.',
    ]);
  });

  it.each<[string[], string]>([
    [['examine key'], 'Brass.'],
    [['examine anvil'], 'You see nothing special about the anvil.'],
    [['read key'], 'It says 7.'],
    [['read fire'], 'There is nothing to read on the fire.'],
    [['take key'], 'You take the key.'],
    [['take key', 'take key'], 'You already have the key.'],
    [['take anvil'], "You can't take the anvil."],
    [['take fire'], "You can't take the fire."],
    [['drop key'], "You don't have the key."],
    [['take key', 'drop key'], 'You put down the key.'],
    [['give key to ren'], "You don't have the key."],
    [['take key', 'give key to ren'], "Ren isn't interested."],
    [['talk to ren'], 'Hello.'],
    [['ask ren about fire'], 'It is warm.'],
    [['ask ren about constructor'], "Ren can't tell you about that."],
    [['say boo'], 'You say "boo". Nothing happens.'],
    [['wait'], 'Time passes.'],
    [['up'], 'Locked.'],
    [['west'], "You can't go that way."],
    [['inventory'], 'You are carrying nothing.'],
    [['take key', 'inventory'], 'You are carrying a key.'],
    [['hint'], 'There are no hints right now.'],
  ])('%j', (commands, expected) => {
    expect(play(story, ...commands).text).toBe(expected);
  });

  it('moves, and shortens rooms already seen', () => {
    expect(play(story, 'north').text).toBe('Yard\nCold air.');
    expect(play(story, 'north', 'south').text).toMatch(/^Hall\nThe hall again\./);
    expect(play(story, 'north', 'south', 'look').text).toMatch(/^Hall\nA bare hall\./);
  });

  it('opens a conditional exit once its condition is met', () => {
    expect(play(story, 'take key', 'up').state.room).toBe('yard');
  });

  it('goes back to the room the player came from', () => {
    expect(play(story, 'north', 'go back').state.room).toBe('hall');
    expect(play(story, 'go back').state).toMatchObject({ room: 'hall', turns: 0 });
  });

  it('forgets the way back when the loop restarts', () => {
    const looped = makeStory({ ...base, loop: { restart: { words: ['restart'] } } });
    expect(play(looped, 'north', 'restart').state.previous).toBeNull();
  });

  it('remembers who and what was mentioned last', () => {
    expect(play(story, 'examine key', 'take it').text).toBe('You take the key.');
    expect(play(story, 'talk to ren', 'ask him about fire').text).toBe('It is warm.');
  });

  it('asks the interface to handle settings and new games', () => {
    expect(play(story, 'new game').output).toEqual([{ type: 'request', what: 'new_game' }]);
    expect(play(story, 'settings').output).toEqual([{ type: 'request', what: 'settings' }]);
  });
});

describe('turns', () => {
  it.each(['inventory', 'help', 'hint', 'save', 'settings', 'juggle', 'take moon', ''])(
    'are not used by "%s"',
    (command) => {
      expect(play(story, command).state.turns).toBe(0);
    },
  );

  it('are used by any other command, even one that fails', () => {
    expect(play(story, 'west', 'wait').state.turns).toBe(2);
  });
});

describe('step', () => {
  it('leaves the state it was given untouched', () => {
    const { state } = begin(story);
    const before = structuredClone(state);
    step(story, state, 'take key');
    expect(state).toEqual(before);
  });

  it('works on a state that has been saved as JSON', () => {
    const { state } = play(story, 'take key');
    expect(step(story, JSON.parse(JSON.stringify(state)), 'up')).toEqual(step(story, state, 'up'));
  });

  it('remembers a question for exactly one command', () => {
    const lanterns = makeStory({
      items: {
        a: { names: ['red lantern'], description: 'Red.', at: 'hall' },
        b: { names: ['blue lantern'], description: 'Blue.', at: 'hall' },
      },
    });
    expect(play(lanterns, 'examine lantern', 'blue').text).toBe('Blue.');
    expect(play(lanterns, 'examine lantern', 'wait', 'blue').text).toMatch(/don't know how/);
  });
});

describe('resume', () => {
  it('describes the room in full, announces the mood and changes nothing', () => {
    const { state } = play(story, 'north', 'south');
    const before = structuredClone(state);
    const output = resume(story, state);
    expect(output.slice(0, 2)).toMatchObject([{ type: 'mood' }, { type: 'room', description: 'A bare hall.' }]);
    expect(state).toEqual(before);
  });
});

describe('rules', () => {
  it('replaces built-in behaviour with the first match only', () => {
    const rules = [
      { when: { action: 'take', target: 'key' }, do: [{ say: 'It is hot!' }] },
      { when: { action: 'take' }, do: [{ say: 'Second.' }] },
    ];
    const { text, state } = play(makeStory({ ...base, rules }), 'take key');
    expect(text).toBe('It is hot!');
    expect(state.places['key']).toBe('hall');
  });

  it('keeps built-in behaviour when asked to', () => {
    const rules = [{ when: { action: 'take' }, do: [{ default: true as const }, { say: 'Well done.' }] }];
    expect(play(makeStory({ ...base, rules }), 'take key').text).toBe('You take the key.\nWell done.');
  });

  it('can react to a direction, even where there is no way out', () => {
    const rules = [{ when: { action: 'go', direction: 'west' as const }, do: [{ say: 'You walk into the wall.' }] }];
    const walled = makeStory({ ...base, rules });
    expect(play(walled, 'west').text).toBe('You walk into the wall.');
    expect(play(walled, 'north').state.room).toBe('yard');
  });

  it('runs all turn rules, each seeing earlier changes', () => {
    const facts = { n: { scope: 'resets' as const, initial: 0 } };
    const rules = [
      { on: 'turn' as const, do: [{ add: { n: 1 } }] },
      { on: 'turn' as const, when: { facts: { n: 1 } }, do: [{ say: 'One.' }] },
    ];
    expect(play(makeStory({ facts, rules }), 'wait').text).toBe('Time passes.\nOne.');
  });

  it('moves, removes and gives things', () => {
    const rules = [
      { when: { action: 'wait' }, do: [{ give: 'key' }, { move: { thing: 'ren', to: 'yard' } }, { remove: 'anvil' }] },
    ];
    expect(play(makeStory({ ...base, rules }), 'wait').state.places).toEqual({
      key: 'player', ren: 'yard', anvil: 'nowhere',
    });
  });

  it('announces a mood only when it changes, and can go back to the default', () => {
    const rules = [
      { when: { action: 'wait' }, do: [{ mood: { weather: 'rain' as const } }] },
      { when: { action: 'say' }, do: [{ mood: 'default' as const }] },
    ];
    const s = makeStory({ mood: { weather: 'snow' }, rules });
    expect(play(s, 'wait').output).toEqual([{ type: 'mood', mood: { weather: 'rain' } }]);
    expect(play(s, 'wait', 'wait').output).toEqual([]);
    expect(play(s, 'wait', 'say x').output).toEqual([{ type: 'mood', mood: { weather: 'snow' } }]);
  });

  it('stops a story that goes round in circles, and undoes the command', () => {
    const rules = [
      { on: 'enter' as const, when: { room: 'yard' }, do: [{ goto: 'hall' }] },
      { on: 'enter' as const, when: { room: 'hall', seen: 'this_loop' as const }, do: [{ goto: 'yard' }] },
    ];
    const { state, output } = play(makeStory({ ...base, rules }), 'north');
    expect(output).toEqual([{ type: 'text', style: 'error', text: expect.stringMatching(/mistake in this story/) }]);
    expect(state.room).toBe('hall');
  });
});

describe('endings without a loop', () => {
  const rules = [{ when: { action: 'wait' }, do: [{ reset: 'You fall.' }, { say: 'Never shown.' }] }];
  const s = makeStory({ rules: [...rules, { on: 'turn', do: [{ say: 'Nor this.' }] }] });

  it('treats a reset as game over', () => {
    expect(play(s, 'wait').output).toEqual([
      { type: 'end', ending: null, title: 'Game over', text: 'You fall.', final: true },
    ]);
  });

  it('then accepts nothing but a new game', () => {
    expect(play(s, 'wait', 'look').text).toBe('The story has ended. Type NEW GAME to play again.');
    expect(play(s, 'wait', 'new game').output).toEqual([{ type: 'request', what: 'new_game' }]);
  });
});
