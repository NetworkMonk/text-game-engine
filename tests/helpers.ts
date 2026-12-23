import { storySchema } from '../src/engine/schema.ts';
import type { Problem, Story, StoryInput } from '../src/engine/schema.ts';

/** The smallest story that loads. Tests add only what they are about. */
export function storyInput(changes: Partial<StoryInput> = {}): StoryInput {
  return {
    format: 1,
    id: 'test',
    version: '1',
    title: 'Test',
    author: 'Tester',
    start: 'hall',
    rooms: { hall: { name: 'Hall', description: 'A bare hall.' } },
    ...changes,
  };
}

export function makeStory(changes: Partial<StoryInput> = {}): Story {
  return storySchema.parse(storyInput(changes));
}

/** Problems as "path: message" lines, which are easy to compare. */
export function lines(problems: Problem[]): string[] {
  return problems.map((p) => `${p.path}: ${p.message}`);
}
