import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadStory } from '../src/engine/loader.ts';
import { lines } from './helpers.ts';
import { play } from './play.ts';

const loaded = loadStory(readFileSync(new URL('../stories/tiny/story.json', import.meta.url)));
if (!loaded.ok) throw new Error(lines(loaded.problems).join('\n'));
const { story } = loaded;
const learnSignal = ['north', 'say please', 'up', 'read logbook'];

describe('the opening moment', () => {
  it('lasts one turn', () => {
    expect(play(story, 'look at ferry').text).toBe('Someone at the rail is watching the shore.\nThe ferry pulls away.');
    expect(play(story, 'wait', 'look at ferry').text).toBe("You can't see the ferry from here.");
  });

  it('is not used up by typos or free commands', () => {
    expect(play(story, 'flibber', 'help', 'inventory', 'look at ferry').text).toMatch(/pulls away/);
  });

  it('ends wherever the player is', () => {
    expect(play(story, 'north').text).toMatch(/Behind you, a ferry horn sounds\.$/);
  });

  it('is too late to wave afterwards', () => {
    const { text, state } = play(story, 'wait', 'wave');
    expect(text).toBe('You wave. Nobody is there to see it.');
    expect(state).toMatchObject({ loop: 1, ended: null });
  });
});

describe('the loop', () => {
  const pressed = ['north', 'ask marta about ferry', 'ask marta about ferry'];

  it('resets the world, keeps the memory and changes the weather', () => {
    const { state, output, text } = play(story, 'north', 'take paper lantern', ...pressed.slice(1));
    expect(state).toMatchObject({ loop: 2, room: 'jetty', turns: 0, facts: { ferry_here: true, times_pressed: 0 } });
    expect(state.places['paper_lantern']).toBe('cottage');
    expect(output.map((e) => e.type)).toEqual(['reset', 'text', 'mood', 'room', 'text']);
    expect(output).toContainEqual({ type: 'mood', mood: { weather: 'rain', palette: 'dusk', music: 'still' } });
    expect(text).toMatch(/You have done this before\.\nJetty\nThe jetty again\./);
  });

  it('unlocks the restart after the first reset, and introduces it once', () => {
    expect(play(story, 'close eyes').state.loop).toBe(1);
    expect(play(story, ...pressed).text).toMatch(/CLOSE EYES/);
    const again = play(story, ...pressed, 'close eyes');
    expect(again.state.loop).toBe(3);
    expect(again.text).not.toMatch(/CLOSE EYES/);
  });

  it('unlocks the restart for a player who never makes a mistake', () => {
    expect(play(story, ...learnSignal).text).toMatch(/One long wave.*\n.*CLOSE EYES/);
  });
});

describe('endings', () => {
  it('reaches the full ending', () => {
    const { output } = play(story, ...learnSignal, 'close eyes', 'wave');
    expect(output.at(-1)).toMatchObject({ type: 'end', ending: 'go_well', final: true });
  });

  it('lets the player return from the short ending', () => {
    const early = play(story, 'wave');
    expect(early.output.at(-1)).toMatchObject({ type: 'end', ending: 'stranger', final: false });
    expect(play(story, 'wave', 'look').text).toBe('Type CLOSE EYES to go back, or NEW GAME to forget everything.');
    expect(play(story, 'wave', 'close eyes').state).toMatchObject({ loop: 2, ended: null, room: 'jetty' });
  });
});

describe('the cottage', () => {
  it('shows only the first arrival in the loft as new', () => {
    expect(play(story, 'north', 'say please', 'up').text).toMatch(/not been disturbed/);
    expect(play(story, 'north', 'say please', 'up', 'down', 'up').text).not.toMatch(/not been disturbed/);
  });

  it('asks which lantern', () => {
    expect(play(story, 'north', 'take lantern', 'paper').text).toBe('You take the paper lantern.');
  });

  it('gives hints that follow what the player knows', () => {
    expect(play(story, 'hint').text).toBe('Marta knows about the loft.');
    expect(play(story, ...learnSignal, 'hint').text).toMatch(/when the night begins/);
  });
});
