import './no-eval.ts';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import blossomUrl from '../stories/the-last-blossom/story.json?url';
import moonflowerUrl from '../stories/the-moonflower/story.json?url';
import { createAtmosphere } from './atmosphere/index.ts';
import { loadStory } from './engine/index.ts';
import type { Problem, Story } from './engine/index.ts';
import { loadGame } from './saves.ts';
import { loadSettings, saveSetting } from './settings.ts';
import type { Store } from './settings.ts';
import { openSettings } from './ui/dialogs.ts';
import { button, el } from './ui/dom.ts';
import { createGame } from './ui/game.ts';
import type { Game } from './ui/game.ts';
import { createTitle } from './ui/title.ts';
import './ui/style.css';

/** The stories that come with the game. It opens with the first. */
const BUILT_IN = [
  { id: 'the-last-blossom', label: 'Play The Last Blossom', url: blossomUrl },
  { id: 'the-moonflower', label: 'Play a shorter story', url: moonflowerUrl },
] as const;

const store = browserStore();
const settings = loadSettings(store, {
  touch: matchMedia('(pointer: coarse)').matches,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
});
const atmosphere = createAtmosphere(document.querySelector('canvas')!);
const screen = document.querySelector<HTMLElement>('#screen')!;
let current: { story: Story; assets: Map<string, Uint8Array> } | undefined;
let game: Game | undefined;

applySettings();
document.body.append(
  el('nav', { className: 'corner', ariaLabel: 'Game' }, button('Title', () => showTitle()), button('Settings', showSettings)),
);
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => atmosphere.unlockSound(), { once: true });
addEventListener('dragover', (event) => event.preventDefault());
addEventListener('drop', (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files[0];
  if (file) void openFile(file);
});

await openBuiltIn(BUILT_IN[0].url);

async function openBuiltIn(url: string): Promise<void> {
  const opened = loadStory(new Uint8Array(await (await fetch(url)).arrayBuffer()));
  if (!opened.ok) throw new Error(opened.problems.map((p) => `${p.path}: ${p.message}`).join('\n'));
  current = opened;
  showTitle();
}

function showTitle(refused?: { name: string; problems: Problem[] }): void {
  if (!current) return;
  game?.close();
  game = undefined;
  const { story, assets } = current;
  const save = loadGame(store, story);
  atmosphere.setMood(story, assets, story.mood);
  document.title = story.title;
  const title = createTitle({
    story,
    notice: {
      none: undefined,
      ready: undefined,
      changed: 'This story has changed since you last played, so your earlier game no longer fits it.',
      damaged: "Your earlier game can't be read, so it can't be continued.",
    }[save.kind === 'unusable' ? save.reason : save.kind],
    onContinue: save.kind === 'ready' ? () => play(save.game) : undefined,
    onBegin: () => play(),
    onFile: (file) => void openFile(file),
    others: BUILT_IN.filter(({ id }) => id !== story.id).map(({ label, url }) => ({
      label,
      onOpen: () => void openBuiltIn(url),
    })),
    refused,
  });
  screen.replaceChildren(title);
  title.querySelector('button')!.focus({ preventScroll: true });
}

function play(saved?: Parameters<typeof createGame>[0]['saved']): void {
  if (!current) return;
  game = createGame({ ...current, saved, store, atmosphere, settings: () => settings, onSettings: showSettings });
  screen.replaceChildren(game.element);
  game.start();
}

async function openFile(file: File): Promise<void> {
  const result = loadStory(new Uint8Array(await file.arrayBuffer()));
  if (result.ok) current = result;
  showTitle(result.ok ? undefined : { name: file.name, problems: result.problems });
}

function showSettings(): void {
  openSettings(settings, (key, value) => {
    settings[key] = value;
    saveSetting(store, key, value);
    applySettings();
    game?.refresh();
  });
}

function applySettings(): void {
  atmosphere.setSettings(settings);
  document.documentElement.classList.toggle('plain-font', settings.plainFont);
  document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
}

/** Some browsers throw at the mere mention of localStorage when it is blocked. */
function browserStore(): Store {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
