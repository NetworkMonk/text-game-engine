import type { Atmosphere } from '../atmosphere/index.ts';
import { begin, resume, step, suggestionsFor } from '../engine/index.ts';
import type { State, StepResult, Story } from '../engine/index.ts';
import { deleteGame, saveGame } from '../saves.ts';
import type { SavedGame } from '../saves.ts';
import type { Settings, Store } from '../settings.ts';
import { confirm } from './dialogs.ts';
import { button, el } from './dom.ts';
import { toEntries } from './entries.ts';
import type { Entry } from './entries.ts';
import { targetsIn } from './links.ts';
import type { Target } from './links.ts';
import { createPrompt } from './prompt.ts';
import { createTranscript } from './transcript.ts';

interface Options {
  story: Story;
  assets: Map<string, Uint8Array>;
  saved?: SavedGame | undefined;
  store: Store;
  atmosphere: Atmosphere;
  settings: () => Settings;
  onSettings: () => void;
}

export interface Game {
  element: HTMLElement;
  start(): void;
  /** Call when settings change, so the tappable words match. */
  refresh(): void;
  close(): void;
}

/** Runs one story: typing goes to the engine, and what comes back goes to the screen, sky and speakers. */
export function createGame({ story, assets, saved, store, atmosphere, settings, onSettings }: Options): Game {
  const urls = new Map<string, string>();
  const transcript = createTranscript({ settings, imageUrl, onTap });
  const prompt = createPrompt(submit);
  const choices = el('div', { className: 'choices' });
  const heading = el('h1', { className: 'visually-hidden' }, story.title);
  const element = el('main', { className: 'game' }, heading, transcript.element, choices, prompt.element);
  const closing = new AbortController();

  let state: State;
  let entries: Entry[] = saved?.entries ?? [];
  let warned = false;

  function imageUrl(src: string): string | undefined {
    const bytes = assets.get(src);
    if (!bytes) return undefined;
    if (!urls.has(src)) urls.set(src, URL.createObjectURL(new Blob([bytes.slice()])));
    return urls.get(src);
  }

  function present({ state: next, output }: StepResult, command?: string): void {
    state = next;
    for (const event of output) {
      if (event.type === 'mood') atmosphere.setMood(story, assets, event.mood);
      if (event.type === 'reset') atmosphere.chime();
      if (event.type === 'request' && event.what === 'settings') onSettings();
      if (event.type === 'request' && event.what === 'new_game') void askForNewGame();
    }
    const shown = toEntries(output);
    if (command !== undefined) shown.unshift({ kind: 'command', text: command });
    entries = [...entries, ...shown].slice(-50);
    if (!saveGame(store, story, { state, entries }) && !warned) {
      warned = true;
      shown.push({ kind: 'note', text: "This browser isn't keeping your progress. It will be lost when you close the page." });
    }
    showStandingChoices();
    transcript.show(shown, targetsIn(story, state));
  }

  function submit(text: string): void {
    transcript.finish();
    present(step(story, state, text), text);
  }

  function onTap(target: Target, word: string): void {
    if (target.kind === 'exit') return submit(`go ${target.id}`);
    const offers = suggestionsFor(story, state, target.id).map(({ label, input, complete }) =>
      button(label, () => (complete ? submit(input) : prompt.fill(input))),
    );
    choices.replaceChildren(el('span', { className: 'choices-for' }, word), ...offers, button('Cancel', showStandingChoices));
    choices.querySelector('button')?.focus({ preventScroll: true });
  }

  /** The commands that don't belong to any word in the text. */
  function showStandingChoices(): void {
    const act = (label: string, input: string) => button(label, () => submit(input));
    const restart = story.loop?.restart?.words[0] ?? 'restart';
    const canRestart = state.ended ? !state.ended.final : state.restartUnlocked;
    const restartLabel = restart.charAt(0).toUpperCase() + restart.slice(1);
    choices.hidden = !settings().tappable && !state.ended;
    choices.replaceChildren(
      ...(state.ended ? [] : [act('Look', 'look'), act('Wait', 'wait'), act('Carrying', 'inventory'), act('Hint', 'hint')]),
      ...(canRestart ? [act(restartLabel, restart)] : []),
      ...(state.ended ? [button('New game', () => void askForNewGame())] : []),
    );
  }

  async function askForNewGame(): Promise<void> {
    const finished = state.ended?.final === true;
    if (!finished && !(await confirm('Start again and forget everything so far?', 'Start again', 'Keep playing'))) {
      return prompt.focus();
    }
    deleteGame(store, story);
    entries = [];
    transcript.clear();
    present(begin(story));
    prompt.focus();
  }

  return {
    element,

    start() {
      document.addEventListener('keydown', onKey, { signal: closing.signal });
      document.addEventListener('pointerdown', () => transcript.finish(), { signal: closing.signal });
      if (saved) {
        transcript.restore(saved.entries);
        present({ state: saved.state, output: resume(story, saved.state) });
      } else {
        present(begin(story));
      }
      // On a phone this would open the keyboard over the story before anyone has read it.
      if (!matchMedia('(pointer: coarse)').matches) prompt.focus();
    },

    refresh() {
      showStandingChoices();
      transcript.refresh();
    },

    close() {
      closing.abort();
      transcript.clear();
      for (const url of urls.values()) URL.revokeObjectURL(url);
    },
  };

  /** Any key completes the fade. Letters go to the prompt wherever the focus is, so none are lost. */
  function onKey(event: KeyboardEvent): void {
    transcript.finish();
    const typing = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (typing && !document.querySelector('dialog[open]')) prompt.focus();
  }
}
