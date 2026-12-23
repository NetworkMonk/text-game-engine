import { exitTargets, thingsHere } from '../engine/index.ts';
import type { State, Story } from '../engine/index.ts';

/** Something in the text that can be tapped. For an exit, the id is its direction. */
export interface Target {
  kind: 'thing' | 'exit';
  id: string;
  names: string[];
}

export interface Segment {
  text: string;
  target?: Target;
}

export function targetsIn(story: Story, state: State): Target[] {
  if (state.ended) return [];
  return [
    ...thingsHere(story, state).map(({ id, names }) => ({ kind: 'thing' as const, id, names })),
    ...exitTargets(story, state).map(({ direction, names }) => ({ kind: 'exit' as const, id: direction, names })),
  ];
}

/** Splits text around the names it mentions. A word that could mean two things is left alone. */
export function segment(text: string, targets: Target[]): Segment[] {
  const phrases = new Map<string, Target | null>();
  for (const target of targets) {
    for (const name of target.names) {
      for (const phrase of new Set([name.toLowerCase(), name.toLowerCase().split(' ').at(-1)!])) {
        const owner = phrases.get(phrase);
        phrases.set(phrase, owner === undefined || owner === target ? target : null);
      }
    }
  }
  if (phrases.size === 0) return [{ text }];

  const options = [...phrases.keys()].sort((a, b) => b.length - a.length).map(escape).join('|');
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${options})(?![\\p{L}\\p{N}])`, 'giu');
  const segments: Segment[] = [];
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const target = phrases.get(match[0].toLowerCase());
    if (!target) continue;
    if (match.index > at) segments.push({ text: text.slice(at, match.index) });
    segments.push({ text: match[0], target });
    at = match.index + match[0].length;
  }
  if (at < text.length) segments.push({ text: text.slice(at) });
  return segments;
}

function escape(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
}
