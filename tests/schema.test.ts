import { describe, expect, it } from 'vitest';
import { schemaProblems, storySchema } from '../src/engine/schema.ts';
import { lines, storyInput } from './helpers.ts';

function problems(changes: Record<string, unknown>): string[] {
  const result = storySchema.safeParse({ ...storyInput(), ...changes });
  return result.success ? [] : lines(schemaProblems(result.error));
}

describe('storySchema', () => {
  it('accepts the smallest story and fills in defaults', () => {
    const story = storySchema.parse(storyInput());
    expect(story.rooms['hall']!.exits).toEqual({});
    expect(story.rules).toEqual([]);
  });

  it('fills in defaults for rules', () => {
    const story = storySchema.parse(storyInput({ rules: [{ do: [{ say: 'Hi.' }] }] }));
    expect(story.rules[0]).toEqual({ on: 'action', when: {}, do: [{ say: 'Hi.' }] });
  });

  it('names the place and the unknown key', () => {
    const [problem] = problems({ rooms: { hall: { name: 'Hall', description: 'x', exit: {} } } });
    expect(problem).toMatch(/^rooms\.hall: .*exit/);
  });

  it('rejects ids with spaces or capitals, and says what an id looks like', () => {
    const [problem] = problems({ rooms: { 'Great Hall': { name: 'Hall', description: 'x' } } });
    expect(problem).toMatch(/^rooms\.Great Hall: ids use lowercase letters/);
  });

  it('allows an effect to do exactly one thing', () => {
    expect(problems({ rules: [{ do: [{ say: 'a', give: 'b' }] }] })).toEqual([
      'rules.0.do.0: each effect must do exactly one thing',
    ]);
    expect(problems({ rules: [{ do: [{}] }] })).toHaveLength(1);
  });

  it('points inside a list of text variants', () => {
    const description = [{ when: { rom: 'hall' }, text: 'x' }];
    const [problem] = problems({ rooms: { hall: { name: 'Hall', description } } });
    expect(problem).toMatch(/^rooms\.hall\.description\.0\.when: .*rom/);
  });

  it('accepts nested conditions', () => {
    const when = { any: [{ room: 'hall' }, { not: { loop: { min: 2 } } }] };
    expect(problems({ rules: [{ when, do: [{ say: 'x' }] }] })).toEqual([]);
  });
});
