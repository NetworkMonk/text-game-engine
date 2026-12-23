import { el } from './dom.ts';

export interface Prompt {
  element: HTMLElement;
  focus(): void;
  /** Puts words in the prompt for the player to finish. */
  fill(text: string): void;
}

/** One line of input with a flashing underscore, and the up arrow for earlier commands. */
export function createPrompt(onSubmit: (text: string) => void): Prompt {
  const input = el('input', {
    className: 'prompt-input',
    type: 'text',
    maxLength: 200,
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'go',
    ariaLabel: 'What do you do?',
  });
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  const caret = el('span', { className: 'caret', ariaHidden: 'true' }, '_');
  const form = el('form', { className: 'prompt' }, el('span', { ariaHidden: 'true' }, '> '), el('span', { className: 'field' }, input, caret));

  const history: string[] = [];
  let at = 0;

  // The font is monospaced, so the caret's place is a whole number of characters.
  function placeCaret(): void {
    caret.style.left = `calc(${input.selectionStart ?? input.value.length}ch - ${input.scrollLeft}px)`;
  }

  function fill(text: string): void {
    input.value = text;
    input.focus();
    input.setSelectionRange(text.length, text.length);
    placeCaret();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text === '') return;
    if (history.at(-1) !== text) history.push(text);
    at = history.length;
    input.value = '';
    placeCaret();
    onSubmit(text);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    at = Math.min(history.length, Math.max(0, at + (event.key === 'ArrowUp' ? -1 : 1)));
    fill(history[at] ?? '');
  });
  for (const type of ['input', 'keyup', 'click', 'select', 'scroll', 'focus'] as const) {
    input.addEventListener(type, placeCaret);
  }

  return { element: form, focus: () => input.focus({ preventScroll: true }), fill };
}
