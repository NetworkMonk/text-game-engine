import type { OutputEvent } from '../engine/index.ts';

/** One block of text on the screen. Plain data, so recent text can be saved. */
export interface Entry {
  kind: 'command' | 'room' | 'text' | 'note' | 'error' | 'end';
  title?: string | undefined;
  text: string;
  image?: { src: string; alt: string } | undefined;
}

/** The readable part of what the engine reports. Moods and requests are handled elsewhere. */
export function toEntries(output: OutputEvent[]): Entry[] {
  return output.flatMap((event): Entry[] => {
    switch (event.type) {
      case 'text':
        return [{ kind: event.style === 'story' ? 'text' : event.style, text: event.text }];
      case 'room':
        return [{ kind: 'room', title: event.name, text: event.description, image: event.image }];
      case 'reset':
        return event.text === '' ? [] : [{ kind: 'text', text: event.text }];
      case 'end':
        return [{ kind: 'end', title: event.title, text: event.text }];
      default:
        return [];
    }
  });
}

/** Blocks that stand for words nobody can read, as on a letter left in the rain. */
export const SMUDGE = /░+(?: ░+)*/g;

/** What a screen reader should say, all at once. */
export function spoken(entries: Entry[]): string {
  return entries
    .filter((entry) => entry.kind !== 'command')
    .map(({ title, image, text }) => [title && `${title}.`, image && `Image: ${image.alt}.`, text].filter(Boolean).join(' '))
    .join('\n')
    .replace(SMUDGE, 'smudged');
}
