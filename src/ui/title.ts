import type { Problem, Story } from '../engine/index.ts';
import { button, el } from './dom.ts';

interface Options {
  story: Story;
  /** What to say about an earlier game, if anything. */
  notice?: string | undefined;
  /** Present when there is a game to continue. */
  onContinue?: (() => void) | undefined;
  onBegin: () => void;
  onFile: (file: File) => void;
  /** The stories that come with the game, apart from this one. */
  others: { label: string; onOpen: () => void }[];
  /** Why the last file could not be opened. */
  refused?: { name: string; problems: Problem[] } | undefined;
}

const SHOWN_PROBLEMS = 12;

export function createTitle({ story, notice, onContinue, onBegin, onFile, others, refused }: Options): HTMLElement {
  const file = el('input', { type: 'file', accept: '.json,.zip', className: 'visually-hidden', id: 'story-file' });
  file.onchange = () => {
    if (file.files?.[0]) onFile(file.files[0]);
  };
  const actions = onContinue
    ? [button('Continue', onContinue), button('New game', onBegin)]
    : [button('Begin', onBegin)];

  return el(
    'main',
    { className: 'title' },
    el('h1', {}, story.title),
    el('p', { className: 'byline' }, `by ${story.author}`),
    notice !== undefined && el('p', { className: 'note' }, notice),
    el('div', { className: 'actions' }, ...actions),
    el(
      'div',
      { className: 'other-stories' },
      ...others.map(({ label, onOpen }) => button(label, onOpen)),
      file,
      el('label', { htmlFor: 'story-file' }, 'Open a story file'),
    ),
    refused && problemList(refused.name, refused.problems),
  );
}

function problemList(name: string, problems: Problem[]): HTMLElement {
  const errors = problems.filter((p) => p.severity === 'error');
  const more = errors.length - SHOWN_PROBLEMS;
  return el(
    'section',
    { className: 'problems', role: 'alert' },
    el('p', {}, `${name} can't be played yet. ${errors.length === 1 ? 'One thing needs' : `${errors.length} things need`} fixing:`),
    el('ul', {}, ...errors.slice(0, SHOWN_PROBLEMS).map((p) => el('li', {}, el('b', {}, p.path), `: ${p.message}`))),
    more > 0 && el('p', {}, `And ${more} more.`),
  );
}
