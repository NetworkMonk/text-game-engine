import type { Settings } from '../settings.ts';
import { el } from './dom.ts';
import { SMUDGE, spoken } from './entries.ts';
import type { Entry } from './entries.ts';
import { segment } from './links.ts';
import type { Target } from './links.ts';
import { FADE, stagger } from './reveal.ts';

const KEPT_PASSAGES = 60;
/** Space above a passage, in pixels, so that the buttons in the corner don't cover it. */
const HEADROOM = 64;

export interface Transcript {
  element: HTMLElement;
  /** Adds a passage. Earlier ones dim, and their words can no longer be tapped. */
  show(entries: Entry[], targets: Target[]): void;
  /** Restores earlier text, already dimmed. */
  restore(entries: Entry[]): void;
  /** Completes the fade at once. */
  finish(): void;
  /** Redraws the latest passage after a change of settings. */
  refresh(): void;
  clear(): void;
}

interface Options {
  settings: () => Settings;
  imageUrl: (src: string) => string | undefined;
  onTap: (target: Target, word: string) => void;
}

/** Puts text on the page. Nothing in a heading can be tapped. */
type Write = (parent: HTMLElement, text: string, heading: boolean) => void;

export function createTranscript({ settings, imageUrl, onTap }: Options): Transcript {
  // Screen readers get each passage whole from here, while the visible copy is still fading in.
  const live = el('div', { className: 'visually-hidden', ariaLive: 'polite' });
  const log = el('div', { className: 'log' });
  const element = el('div', {}, log, live);
  let current: { passage: HTMLElement; entries: Entry[]; targets: Target[] } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function build(entry: Entry, write: Write): Node[] {
    const text = (tag: 'p' | 'h2', className: string, content: string) => {
      const block = el(tag, { className });
      write(block, content, tag === 'h2');
      return block;
    };
    const nodes: Node[] = [];
    if (entry.title !== undefined) nodes.push(text('h2', `title-${entry.kind}`, entry.title));
    const url = entry.image && imageUrl(entry.image.src);
    if (url) nodes.push(el('img', { src: url, alt: entry.image!.alt }));
    const words = entry.kind === 'command' ? `> ${entry.text}` : entry.text;
    if (words !== '') nodes.push(...words.split('\n\n').map((paragraph) => text('p', entry.kind, paragraph)));
    return nodes;
  }

  /** Smudges look like blocks, and are read aloud as "smudged". */
  function writePlain(parent: HTMLElement, text: string): void {
    let at = 0;
    for (const match of text.matchAll(SMUDGE)) {
      parent.append(text.slice(at, match.index), el('span', { role: 'img', ariaLabel: 'smudged' }, match[0]));
      at = match.index + match[0].length;
    }
    parent.append(text.slice(at));
  }

  function writeTappable(targets: Target[]): Write {
    return (parent, text, heading) => {
      for (const { text: words, target } of segment(text, heading ? [] : targets)) {
        if (!target) {
          writePlain(parent, words);
          continue;
        }
        // A span and not a button, because a button can't wrap across two lines.
        const link = el('span', { className: 'link', role: 'button', tabIndex: 0 }, words);
        link.onclick = () => onTap(target, words);
        link.onkeydown = (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onTap(target, words);
        };
        parent.append(link);
      }
    };
  }

  function settle(): void {
    clearTimeout(timer);
    timer = undefined;
    if (!current) return;
    const { passage, entries, targets } = current;
    const write = settings().tappable ? writeTappable(targets) : writePlain;
    passage.replaceChildren(...entries.flatMap((entry) => build(entry, write)));
    passage.removeAttribute('aria-hidden');
  }

  function dimCurrent(): void {
    if (!current) return;
    clearTimeout(timer);
    timer = undefined;
    current.passage.replaceChildren(...current.entries.flatMap((entry) => build(entry, writePlain)));
    current.passage.removeAttribute('aria-hidden');
    current.passage.classList.add('past');
    current = undefined;
  }

  function add(className: string): HTMLElement {
    const passage = el('section', { className });
    log.append(passage);
    while (log.children.length > KEPT_PASSAGES) log.firstElementChild!.remove();
    return passage;
  }

  return {
    element,

    show(entries, targets) {
      dimCurrent();
      const passage = add('passage');
      current = { passage, entries, targets };
      live.textContent = spoken(entries);

      const { speed, reducedMotion, tappable } = settings();
      const total = entries.reduce((sum, e) => sum + (e.kind === 'command' ? 0 : e.text.length + (e.title?.length ?? 0)), 0);
      const step = reducedMotion ? 0 : stagger(total, speed);
      if (step === 0) {
        settle();
      } else {
        let index = 0;
        const fade: Write = (parent, text, heading) => {
          for (const { text: words, target } of segment(text, tappable && !heading ? targets : [])) {
            const holder = target ? el('span', { className: 'link' }) : parent;
            for (const character of words) {
              const letter = el('span', { className: 'letter' }, character);
              letter.style.animationDelay = `${Math.round(index++ * step)}ms`;
              holder.append(letter);
            }
            if (target) parent.append(holder);
          }
        };
        passage.ariaHidden = 'true';
        // The player's own command is there at once: they have just typed it.
        passage.append(...entries.flatMap((entry) => build(entry, entry.kind === 'command' ? writePlain : fade)));
        timer = setTimeout(settle, index * step + FADE);
      }
      keepInView(passage, reducedMotion);
    },

    restore(entries) {
      if (entries.length === 0) return;
      const passage = add('passage past');
      passage.append(...entries.flatMap((entry) => build(entry, writePlain)));
    },

    finish() {
      if (timer !== undefined) settle();
    },

    refresh: settle,

    clear() {
      clearTimeout(timer);
      timer = undefined;
      current = undefined;
      log.replaceChildren();
      live.textContent = '';
    },
  };
}

/** Scrolls to the prompt, unless that would push the start of a long passage off the screen. */
function keepInView(passage: HTMLElement, reducedMotion: boolean): void {
  const end = document.documentElement.scrollHeight - innerHeight;
  const start = passage.getBoundingClientRect().top + scrollY - HEADROOM;
  scrollTo({ top: Math.min(end, start), behavior: reducedMotion ? 'instant' : 'smooth' });
}
