import { describe, expect, it } from 'vitest';
import { capitalize, correct, distance, keywords, suggest, tokenize, withA, withThe } from '../src/engine/words.ts';

describe('tokenize', () => {
  it('lowercases and drops punctuation, accents and apostrophes', () => {
    expect(tokenize('  Open the Café’s "door"! ')).toEqual(['open', 'the', 'cafes', 'door']);
  });
});

describe('keywords', () => {
  it('drops filler words', () => {
    expect(keywords('please take the lantern')).toEqual(['take', 'lantern']);
  });
});

describe('distance', () => {
  it.each([
    ['lantern', 'lantern', 0],
    ['lantrn', 'lantern', 1],
    ['tkae', 'take', 1],
    ['north', 'south', 2],
    ['', 'abc', 3],
  ])('%s to %s is %i', (a, b, expected) => {
    expect(distance(a, b)).toBe(expected);
  });
});

describe('correct', () => {
  it('allows one mistake in 4-7 letters and two in longer words', () => {
    expect(correct('lantrn', ['lantern'])).toBe('lantern');
    expect(correct('lntrn', ['lantern'])).toBeUndefined();
    expect(correct('stationmstr', ['stationmaster'])).toBe('stationmaster');
  });

  it('leaves short words alone', () => {
    expect(correct('kex', ['key'])).toBeUndefined();
  });

  it('refuses to guess between two words', () => {
    expect(correct('wast', ['east', 'west'])).toBeUndefined();
  });
});

describe('suggest', () => {
  it('finds the nearest name, or nothing if none is close', () => {
    expect(suggest('tea_house', ['lane', 'teahouse'])).toBe('teahouse');
    expect(suggest('bridge', ['lane', 'teahouse'])).toBeUndefined();
  });
});

describe('articles', () => {
  it('fits the article to the name', () => {
    expect(withA('iron lantern')).toBe('an iron lantern');
    expect(withThe('lantern')).toBe('the lantern');
    expect(withThe('Mrs Ito')).toBe('Mrs Ito');
    expect(capitalize(withA('key'))).toBe('A key');
  });
});
