# Display and Atmosphere (Phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the engine playable in a browser: large pixel text that fades in, falling blossom, rain and snow, generated music, saves, settings and tappable words.

**Architecture:** The interface sends typed or tapped input to the engine's `step` function and shows the events that come back. Text events go to the transcript. Mood events go to the atmosphere, which sets colours, weather and sound. Everything that can be worked out without a screen or speakers sits in small pure modules with unit tests, and Playwright tests cover the rest.

**Tech Stack:** TypeScript 7, Vite 8, plain DOM, Canvas 2D, Web Audio, Vitest 5, Playwright with axe. Fonts: Jersey 10 and VT323, both under the SIL Open Font License.

**Spec:** `docs/superpowers/specs/2026-12-23-text-game-engine-design.md`, sections 4 to 8 and 10.

---

## Before you start

- All code here has been run together as a prototype, on desktop and phone sizes. If something fails after you copy a step exactly, suspect a copying mistake before you change the code.
- Changes to existing files are shown as patches. To apply one, save it to a file and run `git apply <file>`, or make the edits by hand.
- **Stories are untrusted.** Text reaches the page only through `el()` and `append()`, never `innerHTML`. The security policy in `index.html` is a second line of defence, and the browser tests fail if anything breaks it.
- Browser tests use the Google Chrome already on the computer. They also use a running `npm run dev` if there is one, because Vite allows only one per project.
- Browser tests are unreliable if the computer goes to sleep while they run. Keep a laptop open.
- Don't run `npm run build`. James runs builds.

## Choices that differ from the spec

- **Font:** Jersey 10 replaces Pixelify Sans for descriptions. The spec left this to be confirmed by eye, and Pixelify's "e" reads as "ε" at large sizes.
- **Two additions to the parser:** "it", "her", "him" and "them", and `GO BACK`. Both came out of playing phase 1.

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/engine/*` | Pronouns, going back, resuming a saved game | 1 |
| `src/engine/suggestions.ts` | What tapping a thing offers | 2 |
| `package.json`, `tsconfig*.json`, `vite.config.ts` | Browser project setup | 3 |
| `src/settings.ts` | Settings, their defaults and storage | 3 |
| `src/ui/entries.ts`, `links.ts`, `reveal.ts` | Events to text, tappable words, fade timing | 4 |
| `src/saves.ts` | Storing a game, and refusing one that doesn't fit | 5 |
| `src/atmosphere/weather.ts`, `notes.ts` | How weather moves; which notes to play | 6 |
| `src/atmosphere/canvas.ts`, `sound.ts`, `index.ts` | Drawing, playing, and turning moods into both | 7 |
| `src/ui/dom.ts`, `transcript.ts`, `prompt.ts`, `dialogs.ts`, `title.ts` | The parts of the screen | 8 |
| `src/ui/game.ts`, `style.css`, `src/main.ts`, `src/no-eval.ts`, `index.html` | Putting it together | 9 |
| `playwright.config.ts`, `e2e/*` | Browser tests | 9 |

---

### Task 1: Pronouns, going back and resuming

**Files:**
- Modify: `src/engine/vocabulary.ts`, `src/engine/parser.ts`, `src/engine/state.ts`, `src/engine/turn.ts`, `src/engine/world.ts`, `src/engine/index.ts`
- Test: `tests/parser.test.ts`, `tests/world.test.ts`

- [ ] **Step 1: Create a branch**

```bash
git switch -c display
```

- [ ] **Step 2: Write the failing tests**

```diff
--- a/tests/parser.test.ts
+++ b/tests/parser.test.ts
@@ -65,6 +65,39 @@
 
   it('understands a direction with no exit, so the world can answer', () => {
     expect(command('north')).toEqual({ action: 'go', direction: 'north' });
+  });
+});
+
+describe('pronouns', () => {
+  const recent = { thing: 'letter', person: 'ren' };
+  const here = [letter, ito, ren];
+
+  it.each([
+    ['read it', { action: 'read', target: 'letter' }],
+    ['ask her about hana', { action: 'ask', target: 'ren', topic: 'hana' }],
+    ['give it to him', { action: 'give', target: 'letter', with: 'ren' }],
+  ])('%s', (input, expected) => {
+    expect(command(input, { here, recent })).toEqual(expected);
+  });
+
+  it('means the only person here when nobody has been mentioned', () => {
+    expect(command('talk to her')).toEqual({ action: 'talk', target: 'ito' });
+  });
+
+  it('does not reach things that are no longer here', () => {
+    expect(message('read it', { here: [ito], recent })).toBe('It isn\'t clear who or what "it" is.');
+    expect(message('talk to them', { here: [], recent })).toMatch(/isn't clear/);
+  });
+});
+
+describe('going back', () => {
+  it('becomes an ordinary move', () => {
+    expect(command('go back', { back: 'west' })).toEqual({ action: 'go', direction: 'west' });
+    expect(command('back', { back: 'west' })).toEqual({ action: 'go', direction: 'west' });
+  });
+
+  it('says so when there is no way back', () => {
+    expect(message('go back')).toBe("You can't go back from here.");
   });
 });
 
--- a/tests/world.test.ts
+++ b/tests/world.test.ts
@@ -1,6 +1,6 @@
 import { describe, expect, it } from 'vitest';
 import type { StoryInput } from '../src/engine/schema.ts';
-import { begin, step } from '../src/engine/world.ts';
+import { begin, resume, step } from '../src/engine/world.ts';
 import { makeStory } from './helpers.ts';
 import { play } from './play.ts';
 
@@ -72,6 +72,21 @@
     expect(play(story, 'take key', 'up').state.room).toBe('yard');
   });
 
+  it('goes back to the room the player came from', () => {
+    expect(play(story, 'north', 'go back').state.room).toBe('hall');
+    expect(play(story, 'go back').state).toMatchObject({ room: 'hall', turns: 0 });
+  });
+
+  it('forgets the way back when the loop restarts', () => {
+    const looped = makeStory({ ...base, loop: { restart: { words: ['restart'] } } });
+    expect(play(looped, 'north', 'restart').state.previous).toBeNull();
+  });
+
+  it('remembers who and what was mentioned last', () => {
+    expect(play(story, 'examine key', 'take it').text).toBe('You take the key.');
+    expect(play(story, 'talk to ren', 'ask him about fire').text).toBe('It is warm.');
+  });
+
   it('asks the interface to handle settings and new games', () => {
     expect(play(story, 'new game').output).toEqual([{ type: 'request', what: 'new_game' }]);
     expect(play(story, 'settings').output).toEqual([{ type: 'request', what: 'settings' }]);
@@ -116,6 +131,16 @@
   });
 });
 
+describe('resume', () => {
+  it('describes the room in full, announces the mood and changes nothing', () => {
+    const { state } = play(story, 'north', 'south');
+    const before = structuredClone(state);
+    const output = resume(story, state);
+    expect(output.slice(0, 2)).toMatchObject([{ type: 'mood' }, { type: 'room', description: 'A bare hall.' }]);
+    expect(state).toEqual(before);
+  });
+});
+
 describe('rules', () => {
   it('replaces built-in behaviour with the first match only', () => {
     const rules = [
```

- [ ] **Step 3: Run them to check that they fail**

Run: `npm test -- parser world`
Expected: FAIL in the new tests. The old ones still pass.

- [ ] **Step 4: Write the code**

- `GO BACK` becomes an ordinary `go` before any rule sees it, so a story's rules about moving still apply.
- `resume` describes the current room without using a turn. Otherwise, loading a game could make the ferry leave.

```diff
--- a/src/engine/vocabulary.ts
+++ b/src/engine/vocabulary.ts
@@ -14,6 +14,8 @@
 
 export const BUILTIN_VERBS: Record<string, VerbSpec> = {
   go: { words: ['go', 'go to', 'walk', 'walk to', 'run', 'run to', 'head', 'head to', 'enter'], object: 'exit' },
+  /** The parser turns this into "go", so rules see an ordinary move. */
+  back: { words: ['back', 'go back', 'return'], object: 'none', free: true },
   look: { words: ['look', 'l', 'look around'], object: 'optional' },
   examine: { words: ['examine', 'x', 'look at', 'inspect'], object: 'required' },
   take: { words: ['take', 'get', 'grab', 'pick up'], object: 'required' },
@@ -55,6 +57,10 @@
   new_game: { words: ['new game'], object: 'none', free: true },
 };
 
+/** Words for the last person or thing mentioned. Which word is used for whom is the player's business. */
+export const PERSON_WORDS = new Set(['her', 'him', 'she', 'he', 'them', 'they']);
+export const THING_WORDS = new Set(['it', 'that', 'them']);
+
 /** Real verbs the engine lacks. Never "corrected" into another verb: "lock door" is not "look door". */
 export const NEVER_CORRECT = new Set([
   'lock', 'unlock', 'pull', 'push', 'kick', 'hit', 'jump', 'sing', 'sit', 'stand', 'eat', 'drink', 'call',
--- a/src/engine/parser.ts
+++ b/src/engine/parser.ts
@@ -1,5 +1,5 @@
 import type { Direction } from './schema.ts';
-import { DIRECTION_WORDS, NEVER_CORRECT } from './vocabulary.ts';
+import { DIRECTION_WORDS, NEVER_CORRECT, PERSON_WORDS, THING_WORDS } from './vocabulary.ts';
 import type { VerbSpec } from './vocabulary.ts';
 import { capitalize, correct, keywords, sameWords, tokenize, withThe } from './words.ts';
 
@@ -28,6 +28,16 @@
   elsewhere: Nameable[];
   exits: { direction: Direction; names: string[] }[];
   pending?: Pending | null;
+  /** What "it" and "her" mean. */
+  recent?: Recent;
+  /** The way back to the room the player came from, if there is one. */
+  back?: Direction | undefined;
+}
+
+/** The last thing and the last person a command mentioned. */
+export interface Recent {
+  thing: string | null;
+  person: string | null;
 }
 
 /** A command split into its parts, before names are matched to things. */
@@ -50,7 +60,7 @@
   | { kind: 'failure'; reason: FailureReason; message: string };
 
 export type FailureReason =
-  | 'empty' | 'unknown_verb' | 'unknown_thing' | 'not_here' | 'missing_object' | 'unknown_exit';
+  | 'empty' | 'unknown_verb' | 'unknown_pronoun' | 'unknown_thing' | 'not_here' | 'missing_object' | 'unknown_exit';
 
 export function parse(input: string, context: ParseContext): ParseResult {
   const words = keywords(input);
@@ -88,6 +98,10 @@
 
   const { action, rest } = verb;
   const spec = context.verbs[action]!;
+  if (action === 'back') {
+    if (!context.back) return failure('unknown_exit', "You can't go back from here.");
+    return { kind: 'command', command: { action: 'go', direction: context.back }, corrections };
+  }
   if (spec.object === 'none') return { kind: 'command', command: { action }, corrections };
   if (spec.object === 'exit') return resolveExit(action, rest, context, corrections);
   if (spec.object === 'text') {
@@ -182,6 +196,10 @@
   corrections: string[],
 ): string | Nameable[] | Extract<ParseResult, { kind: 'failure' }> {
   const { here, elsewhere } = context;
+  if (words.length === 1) {
+    const meant = matchPronoun(words[0]!, context);
+    if (meant) return meant;
+  }
   const known = [...here, ...elsewhere].flatMap((thing) => [...vocabulary(thing)]);
   const fixed = words.map((word) => (known.includes(word) ? word : (correct(word, known) ?? word)));
   const newCorrections = fixed.filter((word, i) => word !== words[i]);
@@ -200,6 +218,22 @@
     return failure('not_here', message);
   }
   return failure('unknown_thing', `You don't see any "${words.join(' ')}" here.`);
+}
+
+/** "it" is the last thing mentioned. "her" is the last person, or the only one here. */
+function matchPronoun(
+  word: string,
+  { here, recent }: ParseContext,
+): string | Extract<ParseResult, { kind: 'failure' }> | undefined {
+  if (!PERSON_WORDS.has(word) && !THING_WORDS.has(word)) return undefined;
+  const isHere = (id: string | null | undefined) => here.some((thing) => thing.id === id);
+  if (PERSON_WORDS.has(word)) {
+    if (isHere(recent?.person)) return recent!.person!;
+    const people = here.filter((thing) => thing.kind === 'character');
+    if (people.length === 1) return people[0]!.id;
+  }
+  if (THING_WORDS.has(word) && isHere(recent?.thing)) return recent!.thing!;
+  return failure('unknown_pronoun', `It isn't clear who or what "${word}" is.`);
 }
 
 /** Every word must belong to the thing, and at least one must be a noun: "paper" alone isn't a lantern. */
--- a/src/engine/state.ts
+++ b/src/engine/state.ts
@@ -1,4 +1,4 @@
-import type { Command, Nameable, Pending } from './parser.ts';
+import type { Command, Nameable, Pending, Recent } from './parser.ts';
 import { PLAYER } from './schema.ts';
 import type { Condition, FactValue, Mood, Seen, Story, Text } from './schema.ts';
 import { keywords, sameWords, tokenize } from './words.ts';
@@ -10,6 +10,8 @@
 
   // Returns to the start with every loop.
   room: string;
+  /** The room the player came from, for "go back". */
+  previous: string | null;
   /** Where each item and character is: a room id, "player" or "nowhere". */
   places: Record<string, string>;
   visitedThisLoop: string[];
@@ -19,6 +21,7 @@
   /** Mood set by rules, which wins over the story's and the room's. */
   moodOverride: Mood;
   pending: Pending | null;
+  recent: Recent;
 
   // Survives every loop.
   loop: number;
@@ -62,12 +65,14 @@
   const movable = { ...story.items, ...story.characters };
   return {
     room: story.start,
+    previous: null,
     places: Object.fromEntries(Object.entries(movable).map(([id, thing]) => [id, thing.at])),
     visitedThisLoop: [],
     arrival: 'never' as Seen,
     turns: 0,
     moodOverride: {},
     pending: null,
+    recent: { thing: null, person: null },
   };
 }
 
--- a/src/engine/turn.ts
+++ b/src/engine/turn.ts
@@ -125,6 +125,8 @@
 
 export function enterRoom(turn: Turn, room: string): void {
   const { state } = turn;
+  // Entering the first room of a loop is not a move, so there is nowhere to go back to.
+  if (state.visitedThisLoop.length > 0 && room !== state.room) state.previous = state.room;
   state.room = room;
   state.arrival = state.visitedThisLoop.includes(room)
     ? 'this_loop'
@@ -160,7 +162,7 @@
   }
 }
 
-function announceMood(turn: Turn): void {
+export function announceMood(turn: Turn): void {
   const mood = currentMood(turn.story, turn.state);
   if (JSON.stringify(mood) === JSON.stringify(turn.state.mood)) return;
   turn.state.mood = mood;
--- a/src/engine/world.ts
+++ b/src/engine/world.ts
@@ -1,10 +1,10 @@
 import { defaultAction, FREE_ACTIONS } from './actions.ts';
 import { parse } from './parser.ts';
-import type { ParseContext } from './parser.ts';
+import type { Command, ParseContext } from './parser.ts';
 import type { Direction, Story } from './schema.ts';
 import { createState, holds, pickText, thingsElsewhere, thingsHere } from './state.ts';
 import type { State } from './state.ts';
-import { newTurn, openLoop, runAllRules, runFirstRule, say, startNewLoop, StoryError } from './turn.ts';
+import { announceMood, describeRoom, newTurn, openLoop, runAllRules, runFirstRule, say, startNewLoop, StoryError } from './turn.ts';
 import type { OutputEvent, Turn } from './turn.ts';
 import { verbTable } from './vocabulary.ts';
 
@@ -26,6 +26,14 @@
   });
 }
 
+/** Describes where the player is, for picking up a saved game. Nothing in the story moves on. */
+export function resume(story: Story, state: State): OutputEvent[] {
+  const turn = newTurn(story, { ...structuredClone(state), mood: null, arrival: 'never' });
+  announceMood(turn);
+  if (!state.ended) describeRoom(turn);
+  return turn.output;
+}
+
 /** Carries out one line of input. Pure: the state passed in is never changed. */
 export function step(story: Story, state: State, input: string): StepResult {
   return guard(state, () => {
@@ -44,6 +52,7 @@
 
     const { command } = result;
     turn.command = command;
+    remember(turn.state, story, command);
     if (command.action === 'restart') {
       startNewLoop(turn, pickText(story.loop?.restart?.text, turn));
     } else if (Object.hasOwn(FREE_ACTIONS, command.action)) {
@@ -77,7 +86,24 @@
       names: exit.names ?? [],
     })),
     pending: state.pending,
+    recent: state.recent,
+    back: wayBack(story, state),
   };
+}
+
+/** Notes what "it" and "her" will mean in the next command. */
+function remember(state: State, story: Story, command: Command): void {
+  for (const id of [command.target, command.with]) {
+    if (id === undefined) continue;
+    state.recent = Object.hasOwn(story.characters, id)
+      ? { ...state.recent, person: id }
+      : { ...state.recent, thing: id };
+  }
+}
+
+function wayBack(story: Story, state: State): Direction | undefined {
+  const exits = Object.entries(story.rooms[state.room]!.exits);
+  return exits.find(([, exit]) => exit.to === state.previous)?.[0] as Direction | undefined;
 }
 
 function endedMessage(story: Story, state: State): string {
--- a/src/engine/index.ts
+++ b/src/engine/index.ts
@@ -5,5 +5,5 @@
 export { thingsHere } from './state.ts';
 export type { State } from './state.ts';
 export type { OutputEvent } from './turn.ts';
-export { begin, step } from './world.ts';
+export { begin, resume, step } from './world.ts';
 export type { StepResult } from './world.ts';
```

- [ ] **Step 5: Run all the tests and the type check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "Understand pronouns and going back, and resume saved games" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 2: Suggestions for tapping

**Files:**
- Create: `src/engine/suggestions.ts`
- Modify: `src/engine/schema.ts`, `src/engine/check.ts`, `src/engine/index.ts`, `stories/tiny/story.json`, `schema/story.schema.json` (generated)
- Test: `tests/suggestions.test.ts`, `tests/check.test.ts`

- [ ] **Step 1: Write the failing tests**

The third test matters most: whatever a tap offers, the parser must understand.

`tests/suggestions.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { begin, exitTargets, loadStory, step, suggestionsFor, thingsHere } from '../src/engine/index.ts';
import { play } from './play.ts';

const loaded = loadStory(readFileSync(new URL('../stories/tiny/story.json', import.meta.url)));
if (!loaded.ok) throw new Error('the tiny story does not load');
const { story } = loaded;
const labels = (commands: string[], id: string) =>
  suggestionsFor(story, play(story, ...commands).state, id).map((s) => s.label);

describe('suggestionsFor', () => {
  it('fits the thing and where it is', () => {
    expect(labels(['north'], 'marta')).toEqual(['Talk to', 'Ask about…', 'Look at']);
    expect(labels(['north'], 'paper_lantern')).toEqual(['Look at', 'Take']);
    expect(labels(['north'], 'iron_lantern')).toEqual(['Look at']);
    expect(labels(['north', 'take paper lantern'], 'paper_lantern')).toEqual(['Look at', 'Show to Marta', 'Put down']);
    expect(labels(['north'], 'ferry')).toEqual([]);
  });

  it('holds back a verb until the story allows it', () => {
    expect(labels([], 'ferry')).toEqual(['Look at']);
    const known = ['north', 'say please', 'up', 'read logbook', 'close eyes'];
    expect(labels(known, 'ferry')).toEqual(['Look at', 'Wave']);
  });

  it('only offers input the parser understands', () => {
    for (const commands of [[], ['north'], ['north', 'take paper lantern'], ['north', 'say please', 'up']]) {
      const { state } = play(story, ...commands);
      for (const thing of thingsHere(story, state)) {
        for (const { input, complete } of suggestionsFor(story, state, thing.id)) {
          const after = step(story, state, complete ? input : `${input}ferry`);
          expect(after.state.turns, input).toBe(state.turns + 1);
        }
      }
    }
  });
});

describe('exitTargets', () => {
  it('names each way out', () => {
    expect(exitTargets(story, begin(story).state)).toEqual([{ direction: 'north', names: ['cottage', 'north'] }]);
  });
});
```

```diff
--- a/tests/check.test.ts
+++ b/tests/check.test.ts
@@ -38,6 +38,7 @@
     ['rules.0.do.0.end', { rules: [{ do: [{ end: 'joy' }] }] }],
     ['rules.0.do.0.say.0.when.room', { rules: [{ do: [{ say: [{ when: { room: 'attic' }, text: 'x' }] }] }] }],
     ['rules.0.do.0.default', { rules: [{ on: 'turn', do: [{ default: true }] }] }],
+    ['verbs.wave.suggest.on.0', { verbs: { wave: { words: ['wave'], suggest: { on: ['ferry'] } } } }],
     ['mood.palette', { mood: { palette: 'mauve' } }],
     ['music.song.file', { music: { song: { file: 'assets/song.mp3' } } }],
   ])('reports an error at %s', (path, changes) => {
```

- [ ] **Step 2: Run them to check that they fail**

Run: `npm test -- suggestions check`
Expected: FAIL. `suggestionsFor` doesn't exist, and the format has no `suggest`.

- [ ] **Step 3: Write the code**

A story's own verbs are offered only where it says so, and only once `when` is true. That lets a story keep a solution such as `WAVE` out of the buttons until the player has earned it.

`src/engine/suggestions.ts`:

```ts
import { PLAYER } from './schema.ts';
import type { Direction, Story } from './schema.ts';
import { holds, thingsHere } from './state.ts';
import type { State } from './state.ts';
import { capitalize } from './words.ts';

/** Something to do with a thing, offered when its name is tapped. */
export interface Suggestion {
  label: string;
  /** What the player would have typed. */
  input: string;
  /** False when the player still has to finish the sentence. */
  complete: boolean;
}

export function suggestionsFor(story: Story, state: State, id: string): Suggestion[] {
  const here = thingsHere(story, state);
  const thing = here.find((t) => t.id === id);
  if (!thing) return [];
  const name = thing.names[0]!;
  const offer = (label: string, input: string, complete = true) => ({ label, input, complete });
  const list: Suggestion[] = [];

  if (thing.kind === 'character') {
    list.push(offer('Talk to', `talk to ${name}`), offer('Ask about…', `ask ${name} about `, false));
  }
  list.push(offer('Look at', `look at ${name}`));

  const item = thing.kind === 'item' ? story.items[id]! : undefined;
  const readable = item ? item.read : story.rooms[state.room]!.scenery[id]?.read;
  if (readable !== undefined) list.push(offer('Read', `read ${name}`));
  if (item && state.places[id] === PLAYER) {
    for (const person of here.filter((t) => t.kind === 'character')) {
      list.push(offer(`Show to ${person.names[0]}`, `show ${name} to ${person.names[0]}`));
    }
    list.push(offer('Put down', `put down ${name}`));
  } else if (item?.carry) {
    list.push(offer('Take', `take ${name}`));
  }

  for (const verb of Object.values(story.verbs)) {
    if (!verb.suggest?.on.includes(id) || !holds(verb.suggest.when, { story, state })) continue;
    list.push(offer(capitalize(verb.words[0]!), `${verb.words[0]} ${name}`));
  }
  return list;
}

/** The ways out of the current room and the words that name them. */
export function exitTargets(story: Story, state: State): { direction: Direction; names: string[] }[] {
  return Object.entries(story.rooms[state.room]!.exits).map(([direction, exit]) => ({
    direction: direction as Direction,
    // "in" and "out" are too common in ordinary sentences to make tappable.
    names: [...(exit.names ?? []), ...(direction === 'in' || direction === 'out' ? [] : [direction])],
  }));
}
```

```diff
--- a/src/engine/schema.ts
+++ b/src/engine/schema.ts
@@ -130,6 +130,8 @@
   words: names,
   object: z.enum(['none', 'optional', 'required']).default('optional'),
   reply: text.optional(),
+  /** Which things offer this verb when tapped, and from when. Typing it always works. */
+  suggest: z.strictObject({ on: z.array(id).min(1), when: condition.optional() }).optional(),
 });
 
 const colour = z.string().regex(/^#[0-9a-f]{6}$/i, 'colours look like #1a2b3c');
--- a/src/engine/check.ts
+++ b/src/engine/check.ts
@@ -164,7 +164,11 @@
     }
   }
 
-  for (const [id, verb] of Object.entries(story.verbs)) checkText(`verbs.${id}.reply`, verb.reply);
+  for (const [id, verb] of Object.entries(story.verbs)) {
+    checkText(`verbs.${id}.reply`, verb.reply);
+    verb.suggest?.on.forEach((thing, i) => reference(`verbs.${id}.suggest.on.${i}`, 'thing', thing, things));
+    checkCondition(`verbs.${id}.suggest.when`, verb.suggest?.when);
+  }
   for (const [id, music] of Object.entries(story.music)) {
     if ('file' in music) asset(`music.${id}.file`, music.file);
   }
--- a/src/engine/index.ts
+++ b/src/engine/index.ts
@@ -2,8 +2,11 @@
 export type { LoadResult } from './loader.ts';
 export { BUILTIN_MUSIC, BUILTIN_PALETTES } from './moods.ts';
 export type { Mood, Music, Palette, Problem, Story } from './schema.ts';
+export { NOWHERE, PLAYER } from './schema.ts';
 export { thingsHere } from './state.ts';
 export type { State } from './state.ts';
+export { exitTargets, suggestionsFor } from './suggestions.ts';
+export type { Suggestion } from './suggestions.ts';
 export type { OutputEvent } from './turn.ts';
 export { begin, resume, step } from './world.ts';
 export type { StepResult } from './world.ts';
--- a/stories/tiny/story.json
+++ b/stories/tiny/story.json
@@ -93,7 +93,8 @@
     "wave": {
       "words": ["wave", "wave at", "wave to"],
       "object": "optional",
-      "reply": "You wave. Nobody is there to see it."
+      "reply": "You wave. Nobody is there to see it.",
+      "suggest": { "on": ["ferry"], "when": { "remembers": "knows_signal" } }
     }
   },
   "rules": [
```

- [ ] **Step 4: Update the published schema**

Run: `npm run schema`
Expected: `schema/story.schema.json` now mentions `suggest`.

- [ ] **Step 5: Run all the tests and the type check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 6: Commit**

```bash
git add src tests stories schema
git commit -m "Suggest actions for things that are tapped" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 3: Browser project and settings

**Files:**
- Create: `tsconfig.ui.json`, `vite.config.ts`, `src/vite-env.d.ts`, `src/settings.ts`, `tests/stores.ts`
- Modify: `package.json`, `tsconfig.json`
- Test: `tests/settings.test.ts`

- [ ] **Step 1: Set up the project**

There are two type checks. The engine's has no browser types, so using the page there is an error. The other covers everything.

```diff
--- a/package.json
+++ b/package.json
@@ -5,18 +5,27 @@
   "type": "module",
   "engines": { "node": ">=22.13" },
   "scripts": {
+    "dev": "vite",
+    "build": "vite build",
+    "preview": "vite preview",
     "test": "vitest run",
-    "typecheck": "tsc --noEmit",
+    "test:browser": "playwright test",
+    "typecheck": "tsc --noEmit && tsc --noEmit -p tsconfig.ui.json",
     "validate": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/validate.ts",
     "schema": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/schema.ts"
   },
   "dependencies": {
+    "@fontsource/jersey-10": "^5.3.1",
+    "@fontsource/vt323": "^5.3.1",
     "fflate": "^0.8.4",
     "zod": "^4.6.7"
   },
   "devDependencies": {
+    "@axe-core/playwright": "^4.14.1",
+    "@playwright/test": "^1.66.1",
     "@types/node": "^26.6.12",
     "typescript": "^7.1.2",
+    "vite": "^8.4.5",
     "vitest": "^5.1.2"
   }
 }
--- a/tsconfig.json
+++ b/tsconfig.json
@@ -16,5 +16,5 @@
     "skipLibCheck": true,
     "noEmit": true
   },
-  "include": ["src", "tools", "tests"]
+  "include": ["src/engine", "tools"]
 }
```

`tsconfig.ui.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "types": ["node"]
  },
  "include": ["src", "tests", "e2e", "vite.config.ts", "playwright.config.ts"]
}
```

`vite.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the built site works in any folder of any host.
  base: './',
  // Files stay files: the page's security policy blocks data: addresses.
  build: { assetsInlineLimit: 0, target: 'es2023' },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
});
```

`src/vite-env.d.ts`:

```ts
/// <reference types="vite/client" />
```

Run: `npm install`
Expected: `found 0 vulnerabilities`

- [ ] **Step 2: Write the failing test**

`tests/stores.ts`:

```ts
import type { Store } from '../src/settings.ts';

export function memoryStore(initial: Record<string, string> = {}): NonNullable<Store> {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

const refuse = () => {
  throw new Error('storage is blocked');
};
export const blockedStore: NonNullable<Store> = { getItem: refuse, setItem: refuse, removeItem: refuse };
```

`tests/settings.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, saveSetting } from '../src/settings.ts';
import { blockedStore, memoryStore } from './stores.ts';

const desktop = { touch: false, reducedMotion: false };

describe('settings', () => {
  it('follows the device until the player chooses', () => {
    expect(defaultSettings(desktop)).toMatchObject({ tappable: false, weather: true, reducedMotion: false });
    expect(defaultSettings({ touch: true, reducedMotion: true })).toMatchObject({
      tappable: true, weather: false, reducedMotion: true,
    });
  });

  it('keeps only what the player changed', () => {
    const store = memoryStore();
    saveSetting(store, 'music', 0);
    saveSetting(store, 'speed', 'fast');
    expect(loadSettings(store, { touch: true, reducedMotion: false })).toMatchObject({
      music: 0, speed: 'fast', tappable: true,
    });
  });

  it.each(['nonsense', '[]', 'null', '{"music": 9, "speed": "warp", "weather": "yes", "other": 1}'])(
    'ignores stored values that make no sense: %s',
    (saved) => {
      const store = memoryStore({ 'text-game-engine:settings': saved });
      expect(loadSettings(store, desktop)).toEqual(defaultSettings(desktop));
    },
  );

  it('works without storage', () => {
    for (const store of [null, blockedStore]) {
      expect(() => saveSetting(store, 'music', 1)).not.toThrow();
      expect(loadSettings(store, desktop)).toEqual(defaultSettings(desktop));
    }
  });
});
```

- [ ] **Step 3: Run it to check that it fails**

Run: `npm test -- settings`
Expected: FAIL, because `../src/settings.ts` can't be found.

- [ ] **Step 4: Write the code**

`src/settings.ts`:

```ts
export interface Settings {
  speed: 'slow' | 'normal' | 'fast' | 'instant';
  tappable: boolean;
  weather: boolean;
  /** Volumes run from 0 to 1. */
  music: number;
  effects: number;
  plainFont: boolean;
  reducedMotion: boolean;
}

/** The part of localStorage we use. Null when the browser blocks it. */
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;

export interface Device {
  touch: boolean;
  reducedMotion: boolean;
}

const KEY = 'text-game-engine:settings';

export function defaultSettings(device: Device): Settings {
  return {
    speed: 'normal',
    tappable: device.touch,
    weather: !device.reducedMotion,
    music: 0.6,
    effects: 0.5,
    plainFont: false,
    reducedMotion: device.reducedMotion,
  };
}

/** Defaults for this device, with anything the player has chosen on top. */
export function loadSettings(store: Store, device: Device): Settings {
  return { ...defaultSettings(device), ...readChosen(store) };
}

/** Stores only what the player changed, so the rest still follows the device. */
export function saveSetting<K extends keyof Settings>(store: Store, key: K, value: Settings[K]): void {
  try {
    store?.setItem(KEY, JSON.stringify({ ...readChosen(store), [key]: value }));
  } catch {
    // Storage is full or blocked. The setting still applies until the page closes.
  }
}

function readChosen(store: Store): Partial<Settings> {
  try {
    const saved: unknown = JSON.parse(store?.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    return Object.fromEntries(Object.entries(saved).filter(([key, value]) => isValid(key, value)));
  } catch {
    return {};
  }
}

function isValid(key: string, value: unknown): boolean {
  if (key === 'speed') return ['slow', 'normal', 'fast', 'instant'].includes(value as string);
  if (key === 'music' || key === 'effects') return typeof value === 'number' && value >= 0 && value <= 1;
  return ['tappable', 'weather', 'plainFont', 'reducedMotion'].includes(key) && typeof value === 'boolean';
}
```

- [ ] **Step 5: Run the tests and the type check**

Run: `npm test -- settings && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json tsconfig.ui.json vite.config.ts src tests
git commit -m "Set up the browser project and settings" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 4: Text

**Files:**
- Create: `src/ui/entries.ts`, `src/ui/links.ts`, `src/ui/reveal.ts`
- Test: `tests/text.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/text.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { spoken, toEntries } from '../src/ui/entries.ts';
import { segment, targetsIn } from '../src/ui/links.ts';
import type { Target } from '../src/ui/links.ts';
import { FADE, LONGEST, stagger } from '../src/ui/reveal.ts';
import { makeStory } from './helpers.ts';
import { play } from './play.ts';

describe('toEntries', () => {
  it('keeps what can be read and leaves out the rest', () => {
    expect(
      toEntries([
        { type: 'mood', mood: {} },
        { type: 'reset', loop: 2, text: 'Darkness.' },
        { type: 'reset', loop: 3, text: '' },
        { type: 'room', room: 'hall', name: 'Hall', description: 'Bare.', exits: [], image: { src: 'a', alt: 'A hall' } },
        { type: 'text', style: 'note', text: 'Hm.' },
        { type: 'end', ending: null, title: 'Game over', text: 'Done.', final: true },
        { type: 'request', what: 'settings' },
      ]),
    ).toEqual([
      { kind: 'text', text: 'Darkness.' },
      { kind: 'room', title: 'Hall', text: 'Bare.', image: { src: 'a', alt: 'A hall' } },
      { kind: 'note', text: 'Hm.' },
      { kind: 'end', title: 'Game over', text: 'Done.' },
    ]);
  });
});

describe('spoken', () => {
  it('says everything except the command the player just typed', () => {
    expect(
      spoken([
        { kind: 'command', text: 'north' },
        { kind: 'room', title: 'Hall', text: 'Bare.', image: { src: 'a', alt: 'A hall' } },
        { kind: 'text', text: 'Ren is here.' },
      ]),
    ).toBe('Hall. Image: A hall. Bare.\nRen is here.');
  });
});

describe('segment', () => {
  const thing = (id: string, ...names: string[]): Target => ({ kind: 'thing', id, names });
  const ferry = thing('ferry', 'ferry', 'boat');
  const paper = thing('paper', 'paper lantern');
  const iron = thing('iron', 'iron lantern');
  const north: Target = { kind: 'exit', id: 'north', names: ['cottage', 'north'] };
  const found = (text: string, targets: Target[]) =>
    segment(text, targets).flatMap(({ text: words, target }) => (target ? [`${words}=${target.id}`] : []));

  it('finds names as whole words, whatever their case', () => {
    expect(segment('The Ferry leaves.', [ferry])).toEqual([
      { text: 'The ' }, { text: 'Ferry', target: ferry }, { text: ' leaves.' },
    ]);
    expect(found('Ferryman! A steamboat.', [ferry])).toEqual([]);
  });

  it('prefers the longest name and accepts the last word alone', () => {
    expect(found('A paper lantern. The lantern glows.', [paper])).toEqual(['paper lantern=paper', 'lantern=paper']);
  });

  it('leaves a word alone when it could mean two things', () => {
    expect(found('A lantern, an iron lantern.', [paper, iron])).toEqual(['iron lantern=iron']);
  });

  it('finds ways out', () => {
    expect(found('A cottage stands to the north.', [north])).toEqual(['cottage=north', 'north=north']);
  });

  it('never loses a character, even with odd names', () => {
    const odd = thing('odd', 'C++ (old)', 'a.b');
    const text = 'x C++ (old) a.b axb <b>boat</b>';
    expect(segment(text, [odd, ferry]).map((s) => s.text).join('')).toBe(text);
    expect(segment('Nothing here.', [])).toEqual([{ text: 'Nothing here.' }]);
  });

  it('offers nothing once the story has ended', () => {
    const story = makeStory({
      items: { key: { names: ['key'], description: 'x', at: 'hall' } },
      rules: [{ when: { action: 'wait' }, do: [{ reset: 'Over.' }] }],
    });
    expect(targetsIn(story, play(story).state)).toHaveLength(1);
    expect(targetsIn(story, play(story, 'wait').state)).toEqual([]);
  });
});

describe('stagger', () => {
  it('never lets a passage take longer than the limit', () => {
    for (const speed of ['slow', 'normal', 'fast', 'instant'] as const) {
      for (const length of [0, 1, 80, 400, 5000]) {
        expect(length * stagger(length, speed) + FADE).toBeLessThanOrEqual(LONGEST + 0.001);
      }
    }
  });

  it('respects the chosen speed for short text', () => {
    expect(stagger(20, 'slow')).toBeGreaterThan(stagger(20, 'normal'));
    expect(stagger(20, 'instant')).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to check that it fails**

Run: `npm test -- text`
Expected: FAIL, because `../src/ui/entries.ts` can't be found.

- [ ] **Step 3: Write the code**

`src/ui/entries.ts`:

```ts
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

/** What a screen reader should say, all at once. */
export function spoken(entries: Entry[]): string {
  return entries
    .filter((entry) => entry.kind !== 'command')
    .map(({ title, image, text }) => [title && `${title}.`, image && `Image: ${image.alt}.`, text].filter(Boolean).join(' '))
    .join('\n');
}
```

`src/ui/links.ts`:

```ts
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
```

`src/ui/reveal.ts`:

```ts
import type { Settings } from '../settings.ts';

/** How long one character takes to appear, in milliseconds. Matches the animation in style.css. */
export const FADE = 400;
/** However long the text, all of it is visible within this time. */
export const LONGEST = 4000;

const PACE: Record<Settings['speed'], number> = { slow: 45, normal: 24, fast: 10, instant: 0 };

/** The delay between one character and the next. */
export function stagger(characters: number, speed: Settings['speed']): number {
  return Math.min(PACE[speed], (LONGEST - FADE) / Math.max(1, characters));
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npm test -- text && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "Turn engine events into text with tappable words" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 5: Saved games

**Files:**
- Create: `src/saves.ts`
- Test: `tests/saves.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/saves.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { State } from '../src/engine/index.ts';
import { deleteGame, loadGame, saveGame } from '../src/saves.ts';
import type { Entry } from '../src/ui/entries.ts';
import { makeStory } from './helpers.ts';
import { play } from './play.ts';
import { blockedStore, memoryStore } from './stores.ts';

const story = makeStory({
  items: {
    red: { names: ['red lamp'], description: 'x', at: 'hall' },
    blue: { names: ['blue lamp'], description: 'x', at: 'hall' },
  },
  facts: { lit: { scope: 'resets', initial: false } },
});
const { state } = play(story, 'take red lamp');
const entries: Entry[] = [{ kind: 'command', text: 'take red lamp' }, { kind: 'text', text: 'You take the red lamp.' }];

describe('saved games', () => {
  it('come back as they were', () => {
    const store = memoryStore();
    expect(loadGame(store, story)).toEqual({ kind: 'none' });
    expect(saveGame(store, story, { state, entries })).toBe(true);
    expect(loadGame(store, story)).toEqual({ kind: 'ready', game: { state, entries } });
    deleteGame(store, story);
    expect(loadGame(store, story)).toEqual({ kind: 'none' });
  });

  it('keep the last 50 entries, and drop an unanswered question', () => {
    const store = memoryStore();
    const asked = play(story, 'take lamp').state;
    expect(asked.pending).not.toBeNull();
    const many = Array.from({ length: 80 }, (_, i): Entry => ({ kind: 'text', text: String(i) }));
    saveGame(store, story, { state: asked, entries: many });
    const result = loadGame(store, story);
    if (result.kind !== 'ready') throw new Error(result.kind);
    expect(result.game.entries.map((e) => e.text)).toEqual(many.slice(-50).map((e) => e.text));
    expect(result.game.state.pending).toBeNull();
  });

  it('are refused when the story has a new version', () => {
    const store = memoryStore();
    saveGame(store, story, { state, entries });
    expect(loadGame(store, { ...story, version: '2' })).toEqual({ kind: 'unusable', reason: 'changed' });
  });

  it.each<[string, Partial<State>]>([
    ['an unknown room', { room: 'attic' }],
    ['an unknown previous room', { previous: 'attic' }],
    ['a missing item', { places: { red: 'player' } }],
    ['an item in no real place', { places: { red: 'attic', blue: 'hall' } }],
    ['a fact of the wrong kind', { facts: { lit: 'yes' } }],
    ['an unknown fact', { facts: { lit: true, other: 1 } }],
    ['an unknown palette', { moodOverride: { palette: 'mauve' } }],
    ['a turn count that is not a number', { turns: 'many' as unknown as number }],
  ])('are refused with %s', (_, change) => {
    const store = memoryStore();
    saveGame(store, story, { state: { ...state, ...change }, entries });
    expect(loadGame(store, story)).toEqual({ kind: 'unusable', reason: 'damaged' });
  });

  it('are refused when they are not JSON', () => {
    expect(loadGame(memoryStore({ 'text-game-engine:save:test': '{' }), story)).toEqual({
      kind: 'unusable', reason: 'damaged',
    });
  });

  it('report when nothing can be stored', () => {
    expect(saveGame(null, story, { state, entries })).toBe(false);
    expect(saveGame(blockedStore, story, { state, entries })).toBe(false);
    expect(loadGame(null, story)).toEqual({ kind: 'none' });
    expect(() => deleteGame(blockedStore, story)).not.toThrow();
  });
});
```

- [ ] **Step 2: Run it to check that it fails**

Run: `npm test -- saves`
Expected: FAIL, because `../src/saves.ts` can't be found.

- [ ] **Step 3: Write the code**

The engine never checks its own state, so a damaged save has to be caught here.

`src/saves.ts`:

```ts
import { z } from 'zod';
import { BUILTIN_MUSIC, BUILTIN_PALETTES, NOWHERE, PLAYER } from './engine/index.ts';
import type { State, Story } from './engine/index.ts';
import type { Store } from './settings.ts';
import type { Entry } from './ui/entries.ts';

export interface SavedGame {
  state: State;
  /** Recent text, oldest first. */
  entries: Entry[];
}

export type SaveResult =
  | { kind: 'none' }
  | { kind: 'ready'; game: SavedGame }
  | { kind: 'unusable'; reason: 'changed' | 'damaged' };

const KEPT_ENTRIES = 50;
const FORMAT = 1;

const mood = z.object({
  weather: z.enum(['none', 'blossom', 'rain', 'snow']).optional(),
  intensity: z.number().optional(),
  palette: z.string().optional(),
  music: z.string().optional(),
});

const state: z.ZodType<State> = z.object({
  storyId: z.string(),
  storyVersion: z.string(),
  room: z.string(),
  previous: z.string().nullable(),
  places: z.record(z.string(), z.string()),
  visitedThisLoop: z.array(z.string()),
  arrival: z.enum(['never', 'this_loop', 'earlier_loop']),
  turns: z.number(),
  moodOverride: mood,
  pending: z.null(),
  recent: z.object({ thing: z.string().nullable(), person: z.string().nullable() }),
  loop: z.number(),
  visitedEver: z.array(z.string()),
  met: z.array(z.string()),
  restartUnlocked: z.boolean(),
  facts: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
  mood: mood.nullable(),
  ended: z.object({ ending: z.string().nullable(), final: z.boolean() }).nullable(),
});

const save = z.object({
  format: z.literal(FORMAT),
  state,
  entries: z.array(
    z.object({
      kind: z.enum(['command', 'room', 'text', 'note', 'error', 'end']),
      title: z.string().optional(),
      text: z.string(),
    }),
  ),
});

const keyFor = (story: Story) => `text-game-engine:save:${story.id}`;

/** Returns whether the game could be saved. */
export function saveGame(store: Store, story: Story, game: SavedGame): boolean {
  if (!store) return false;
  const entries = game.entries.slice(-KEPT_ENTRIES).map(({ kind, title, text }) => ({ kind, title, text }));
  try {
    store.setItem(keyFor(story), JSON.stringify({ format: FORMAT, state: { ...game.state, pending: null }, entries }));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(store: Store, story: Story): SaveResult {
  let saved: unknown;
  try {
    const text = store?.getItem(keyFor(story));
    if (!text) return { kind: 'none' };
    saved = JSON.parse(text);
  } catch {
    return { kind: 'unusable', reason: 'damaged' };
  }
  const result = save.safeParse(saved);
  if (!result.success) return { kind: 'unusable', reason: 'damaged' };
  const { state, entries } = result.data;
  if (state.storyVersion !== story.version) return { kind: 'unusable', reason: 'changed' };
  if (!fits(state, story)) return { kind: 'unusable', reason: 'damaged' };
  return { kind: 'ready', game: { state, entries } };
}

export function deleteGame(store: Store, story: Story): void {
  try {
    store?.removeItem(keyFor(story));
  } catch {
    // Nothing was stored, so there is nothing to remove.
  }
}

/** The engine trusts its state completely, so a save must match the story in every name. */
function fits(state: State, story: Story): boolean {
  const isRoom = (id: string) => Object.hasOwn(story.rooms, id);
  const sameKeys = (a: object, b: object) =>
    Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key));
  const { palette, music } = state.moodOverride;
  return (
    isRoom(state.room) &&
    (state.previous === null || isRoom(state.previous)) &&
    sameKeys(state.places, { ...story.items, ...story.characters }) &&
    Object.values(state.places).every((place) => place === PLAYER || place === NOWHERE || isRoom(place)) &&
    sameKeys(state.facts, story.facts) &&
    Object.entries(state.facts).every(([id, value]) => typeof value === typeof story.facts[id]!.initial) &&
    (palette === undefined || Object.hasOwn({ ...BUILTIN_PALETTES, ...story.palettes }, palette)) &&
    (music === undefined || Object.hasOwn({ ...BUILTIN_MUSIC, ...story.music }, music))
  );
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npm test -- saves && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "Save games in the browser" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 6: Weather and notes

**Files:**
- Create: `src/atmosphere/weather.ts`, `src/atmosphere/notes.ts`
- Test: `tests/atmosphere.test.ts`

- [ ] **Step 1: Write the failing test**

`tests/atmosphere.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { bell, chord, pitch } from '../src/atmosphere/notes.ts';
import { advance, clearSky, isLit } from '../src/atmosphere/weather.ts';
import type { Sky } from '../src/atmosphere/weather.ts';

/** Repeatable "random" numbers. */
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
function run(sky: Sky, seconds: number, random = seeded()): Sky {
  for (let i = 0; i < seconds * 30; i++) advance(sky, 1 / 30, 300, 200, random);
  return sky;
}

describe('weather', () => {
  it('builds up gradually, then holds steady', () => {
    const sky = { ...clearSky(), weather: 'snow' as const };
    const early = run(sky, 1).particles.length;
    const full = run(sky, 5).particles.length;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(full);
    expect(run(sky, 20).particles.length).toBe(full);
  });

  it('gets heavier with intensity', () => {
    const count = (intensity: number) => run({ ...clearSky(), weather: 'rain', intensity }, 6).particles.length;
    expect(count(1)).toBeGreaterThan(count(0.3));
    expect(count(0)).toBe(0);
  });

  it('blends from one kind into the next', () => {
    const sky: Sky = { ...clearSky(), weather: 'blossom' };
    run(sky, 6);
    sky.weather = 'rain';
    run(sky, 1);
    expect(new Set(sky.particles.map((p) => p.kind))).toEqual(new Set(['blossom', 'rain']));
    run(sky, 2);
    expect(new Set(sky.particles.map((p) => p.kind))).toEqual(new Set(['rain']));
  });

  it('clears completely', () => {
    const sky: Sky = { ...clearSky(), weather: 'blossom' };
    run(sky, 6);
    sky.weather = 'none';
    expect(run(sky, 2).particles).toEqual([]);
  });

  it('stays on the canvas', () => {
    const { particles } = run({ ...clearSky(), weather: 'rain', intensity: 1 }, 30);
    expect(particles.every((p) => p.x >= 0 && p.x < 300 && p.y >= -4 && p.y <= 200)).toBe(true);
  });
});

describe('the glow', () => {
  it('is empty above the horizon and thickens below it', () => {
    const lit = (y: number) => Array.from({ length: 16 }, (_, x) => isLit(x, y, 200) || isLit(x, y + 1, 200)).filter(Boolean).length;
    expect(lit(50)).toBe(0);
    expect(lit(196)).toBeGreaterThan(lit(140));
  });
});

describe('notes', () => {
  const music = { scale: 'pentatonic', root: 'A3', tempo: 60, density: 0.5, brightness: 0.5 } as const;

  it('counts up the scale from the root and into the next octave', () => {
    expect(pitch(music, 0)).toBeCloseTo(220);
    expect(pitch(music, 5)).toBeCloseTo(440);
    expect(pitch({ ...music, root: 'C4' }, 0)).toBeCloseTo(261.63, 1);
  });

  it('keeps bells above chords', () => {
    const random = seeded();
    for (let i = 0; i < 50; i++) {
      expect(bell(music, random)).toBeGreaterThan(Math.max(...chord(music, random)));
    }
  });
});
```

- [ ] **Step 2: Run it to check that it fails**

Run: `npm test -- atmosphere`
Expected: FAIL, because `../src/atmosphere/notes.ts` can't be found.

- [ ] **Step 3: Write the code**

When the weather changes, the old particles fade as the new ones arrive. That is the whole blend.

`src/atmosphere/weather.ts`:

```ts
export type Weather = 'none' | 'blossom' | 'rain' | 'snow';
type Falling = Exclude<Weather, 'none'>;

/** Positions are in canvas pixels, which are drawn several screen pixels wide. */
export interface Particle {
  kind: Falling;
  x: number;
  y: number;
  /** 0 is far away: smaller, slower and fainter. 1 is close. */
  depth: number;
  phase: number;
  /** 0 to 1. Rises as it appears and falls as it leaves. */
  presence: number;
  leaving: boolean;
}

export interface Sky {
  particles: Particle[];
  weather: Weather;
  intensity: number;
}

export type Random = () => number;

/** Particles per 1000 canvas pixels at full intensity, and movement in canvas pixels per second. */
const KINDS: Record<Falling, { density: number; fall: number; drift: number; sway: number }> = {
  blossom: { density: 1.3, fall: 9, drift: 5, sway: 7 },
  rain: { density: 3.2, fall: 170, drift: -14, sway: 0 },
  snow: { density: 2.6, fall: 11, drift: 1.5, sway: 4 },
};

const FADE_SECONDS = 1.5;
/** How long a new kind of weather takes to fill the sky. */
const BUILD_SECONDS = 3;

export function clearSky(): Sky {
  return { particles: [], weather: 'none', intensity: 0.5 };
}

export function advance(sky: Sky, seconds: number, width: number, height: number, random: Random): void {
  const { weather } = sky;
  const wanted = weather === 'none' ? 0 : Math.round((KINDS[weather].density * sky.intensity * width * height) / 1000);
  let staying = 0;
  for (const p of sky.particles) {
    if (p.kind !== weather || staying >= wanted) p.leaving = true;
    if (!p.leaving) staying++;
  }
  if (weather !== 'none') {
    const most = Math.ceil((wanted * seconds) / BUILD_SECONDS);
    for (let i = Math.min(most, wanted - staying); i > 0; i--) {
      sky.particles.push({
        kind: weather,
        x: random() * width,
        y: random() * height,
        depth: random(),
        phase: random() * Math.PI * 2,
        presence: 0,
        leaving: false,
      });
    }
  }
  for (const p of sky.particles) {
    const { fall, drift, sway } = KINDS[p.kind];
    const pace = 0.5 + p.depth * 0.5;
    p.phase += seconds * (0.6 + p.depth);
    p.y += fall * pace * seconds;
    p.x += (drift * pace + Math.sin(p.phase) * sway) * seconds;
    p.presence = clamp(p.presence + (p.leaving ? -seconds : seconds) / FADE_SECONDS);
    if (p.y > height) {
      p.y = -4;
      p.x = random() * width;
    }
    p.x = (p.x + width) % width;
  }
  sky.particles = sky.particles.filter((p) => !p.leaving || p.presence > 0);
}

/** A petal seen from different sides as it turns. Each shape is [x, y, width, height] blocks. */
const PETAL: [number, number, number, number][][] = [
  [[1, 0, 3, 1], [0, 1, 4, 1], [0, 2, 2, 1]],
  [[1, 0, 1, 1], [0, 1, 3, 1], [0, 2, 3, 1], [1, 3, 1, 1]],
  [[0, 0, 2, 1], [0, 1, 4, 1], [2, 2, 2, 1]],
  [[0, 0, 4, 1], [1, 1, 2, 1]],
];

export function draw(ctx: CanvasRenderingContext2D, sky: Sky): void {
  for (const p of sky.particles) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const near = p.depth > 0.5;
    ctx.globalAlpha = p.presence * (p.kind === 'rain' ? 0.12 + p.depth * 0.2 : 0.2 + p.depth * 0.45);
    if (p.kind === 'rain') {
      ctx.fillRect(x, y, 1, near ? 5 : 3);
    } else if (p.kind === 'snow') {
      ctx.fillRect(x, y, p.depth > 0.8 ? 2 : 1, p.depth > 0.8 ? 2 : 1);
    } else if (near) {
      const shape = PETAL[Math.floor(p.phase) % PETAL.length]!;
      for (const [dx, dy, w, h] of shape) ctx.fillRect(x + dx, y + dy, w, h);
    } else {
      ctx.fillRect(x, y, 2, Math.floor(p.phase) % 2 === 0 ? 1 : 2);
    }
  }
  ctx.globalAlpha = 1;
}

/** Threshold pattern for dithering: the same trick old machines used to fake extra shades. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Whether a pixel of the dithered glow along the horizon is lit. */
export function isLit(x: number, y: number, height: number): boolean {
  const start = height * 0.62;
  if (y < start) return false;
  const strength = (y - start) / (height - start);
  return strength * 0.8 > (BAYER[(y % 4) * 4 + (x % 4)]! + 1) / 16;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
```

`src/atmosphere/notes.ts`:

```ts
import type { Music } from '../engine/index.ts';
import type { Random } from './weather.ts';

export type GeneratedMusic = Exclude<Music, { file: string }>;

const SCALES: Record<GeneratedMusic['scale'], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
};
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Frequency of a scale step, counting up from the root and on into higher octaves. */
export function pitch({ scale, root }: GeneratedMusic, step: number): number {
  const steps = SCALES[scale];
  const semitones = steps[step % steps.length]! + 12 * Math.floor(step / steps.length);
  const midi = NOTES.indexOf(root.slice(0, -1)) + 12 * (Number(root.at(-1)) + 1) + semitones;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Three notes, a step apart each time, that sit well together in any of the scales. */
export function chord(music: GeneratedMusic, random: Random): number[] {
  const low = Math.floor(random() * SCALES[music.scale].length);
  return [low, low + 2, low + 4].map((step) => pitch(music, step));
}

/** One high note, two octaves or so above the chords. */
export function bell(music: GeneratedMusic, random: Random): number {
  const { length } = SCALES[music.scale];
  return pitch(music, 2 * length + Math.floor(random() * (length + 2)));
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npm test -- atmosphere && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 5: Commit**

```bash
git add src tests
git commit -m "Add weather movement and note choices" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 7: Sky and sound

**Files:**
- Create: `src/atmosphere/canvas.ts`, `src/atmosphere/sound.ts`, `src/atmosphere/index.ts`

These need a real browser, so task 9 tests them.

- [ ] **Step 1: Draw the sky**

The canvas is a quarter of the screen's size and CSS scales it up, which gives large pixels and very little work. It stops drawing when nothing is moving or the tab is hidden.

`src/atmosphere/canvas.ts`:

```ts
import { advance, clearSky, draw, isLit } from './weather.ts';
import type { Weather } from './weather.ts';

const FRAME = 1000 / 30;
/** Keeps drawing this long after a change, so colours can finish blending. */
const SETTLE = 4000;

export interface SkyCanvas {
  setWeather(weather: Weather, intensity: number): void;
  /** Call when colours are about to change. */
  refresh(): void;
}

/** Draws the sky on a small canvas that CSS scales up. Its colour comes from CSS `color`. */
export function createSkyCanvas(canvas: HTMLCanvasElement): SkyCanvas {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setWeather() {}, refresh() {} };
  const sky = clearSky();
  const glow = document.createElement('canvas');
  const tint = glow.getContext('2d')!;
  let last = performance.now();
  let settleUntil = 0;
  let frame = 0;

  function resize(): void {
    const scale = innerWidth < 700 ? 3 : 4;
    canvas.width = glow.width = Math.ceil(innerWidth / scale);
    canvas.height = glow.height = Math.ceil(innerHeight / scale);
    tint.clearRect(0, 0, glow.width, glow.height);
    tint.globalCompositeOperation = 'source-over';
    for (let y = 0; y < glow.height; y++) {
      for (let x = 0; x < glow.width; x++) if (isLit(x, y, glow.height)) tint.fillRect(x, y, 1, 1);
    }
    refresh();
  }

  function tick(now: number): void {
    frame = 0;
    if (document.hidden) return;
    if (now - last >= FRAME) {
      // After a pause, carry on from where the sky was and don't jump ahead.
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      advance(sky, seconds, canvas.width, canvas.height, Math.random);
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      const colour = getComputedStyle(canvas).color;
      tint.globalCompositeOperation = 'source-in';
      tint.fillStyle = colour;
      tint.fillRect(0, 0, glow.width, glow.height);
      ctx!.globalAlpha = 0.07;
      ctx!.drawImage(glow, 0, 0);
      ctx!.fillStyle = colour;
      draw(ctx!, sky);
    }
    if (sky.weather !== 'none' || sky.particles.length > 0 || now < settleUntil) request();
  }

  function request(): void {
    frame ||= requestAnimationFrame(tick);
  }

  function refresh(): void {
    settleUntil = performance.now() + SETTLE;
    request();
  }

  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', request);
  resize();

  return {
    setWeather(weather, intensity) {
      sky.weather = weather;
      sky.intensity = intensity;
      refresh();
    },
    refresh,
  };
}
```

- [ ] **Step 2: Make the sound**

`createMixer`, `createPiece`, `createWeatherNoise` and `strike` accept any audio context. The sound test uses that to render music without speakers and measure it.

`src/atmosphere/sound.ts`:

```ts
import type { Music } from '../engine/index.ts';
import { bell, chord, pitch } from './notes.ts';
import type { GeneratedMusic } from './notes.ts';
import type { Random, Weather } from './weather.ts';

const CROSSFADE = 3;
const CHORD_BEATS = 8;

/** Sounds are built on any audio context, so tests can render them without speakers. */
export interface Mixer {
  ctx: BaseAudioContext;
  music: GainNode;
  effects: GainNode;
  /** Send sounds here as well to place them in a large, soft room. */
  room: AudioNode;
}

export function createMixer(ctx: BaseAudioContext, random: Random): Mixer {
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -12, ratio: 12, attack: 0.01, release: 0.3 });
  limiter.connect(ctx.destination);
  const music = new GainNode(ctx);
  const effects = new GainNode(ctx);
  music.connect(limiter);
  effects.connect(limiter);

  const seconds = 4;
  const echo = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = echo.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  const room = new ConvolverNode(ctx, { buffer: echo });
  room.connect(new GainNode(ctx, { gain: 0.5 })).connect(music);
  return { ctx, music, effects, room };
}

/** Writes a piece note by note. Call `compose` often enough to stay ahead of the clock. */
export function createPiece(mixer: Mixer, music: GeneratedMusic, output: AudioNode, startAt: number, random: Random) {
  const beat = 60 / music.tempo;
  const tone = new BiquadFilterNode(mixer.ctx, { type: 'lowpass', frequency: 300 + music.brightness * 1800 });
  tone.connect(output);
  let next = startAt;
  let count = 0;

  function pad(frequency: number, at: number): void {
    const length = CHORD_BEATS * beat;
    const volume = new GainNode(mixer.ctx, { gain: 0 });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.055, at + length * 0.45);
    volume.gain.linearRampToValueAtTime(0, at + length * 1.5);
    volume.connect(tone);
    // Two slightly mistuned voices drift against each other, which keeps a held note alive.
    for (const detune of [-5, 5]) {
      const voice = new OscillatorNode(mixer.ctx, { type: 'triangle', frequency, detune });
      voice.connect(volume);
      voice.start(at);
      voice.stop(at + length * 1.5);
    }
  }

  return {
    compose(until: number): void {
      for (; next < until; next += beat, count++) {
        if (count % CHORD_BEATS === 0) for (const frequency of chord(music, random)) pad(frequency, next);
        if (count > 1 && random() < music.density * 0.6) {
          strike(mixer, output, bell(music, random), next + random() * beat * 0.3, 0.035 + random() * 0.03);
        }
      }
    },
  };
}

/** A soft bell: a pure tone with a faint, quicker-fading overtone. */
export function strike(mixer: Mixer, output: AudioNode, frequency: number, at: number, loudness: number): void {
  for (const [ratio, level, seconds] of [[1, 1, 3.5], [2.76, 0.2, 1]] as const) {
    const voice = new OscillatorNode(mixer.ctx, { frequency: frequency * ratio });
    const volume = new GainNode(mixer.ctx, { gain: 0 });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(loudness * level, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    voice.connect(volume);
    volume.connect(output);
    voice.start(at);
    voice.stop(at + seconds);
  }
}

/** A looping bed of filtered noise for each kind of weather, silent until turned up. */
export function createWeatherNoise(mixer: Mixer, random: Random) {
  const { ctx } = mixer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;

  function layer(filter: BiquadFilterOptions): GainNode {
    const noise = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    const volume = new GainNode(ctx, { gain: 0 });
    noise.connect(new BiquadFilterNode(ctx, filter)).connect(volume).connect(mixer.effects);
    noise.start();
    return volume;
  }
  const rain = layer({ type: 'bandpass', frequency: 2400, Q: 0.4 });
  const wind = layer({ type: 'lowpass', frequency: 320, Q: 1 });

  return (weather: Weather, intensity: number): void => {
    const windLevel = { none: 0, blossom: 0.05, rain: 0.06, snow: 0.16 }[weather];
    rain.gain.setTargetAtTime(weather === 'rain' ? 0.16 * intensity : 0, ctx.currentTime, CROSSFADE / 3);
    wind.gain.setTargetAtTime(windLevel * intensity, ctx.currentTime, CROSSFADE / 3);
  };
}

export interface Sound {
  /** Browsers allow sound only after a key or tap. Call this on the first one. */
  unlock(): void;
  setMusic(music: Music, file?: Uint8Array): void;
  setWeather(weather: Weather, intensity: number): void;
  setVolumes(music: number, effects: number): void;
  /** Marks the moment the loop starts again. */
  chime(): void;
}

/** The game's sound. If audio is unavailable, every call quietly does nothing. */
export function createSound(): Sound {
  let live: { ctx: AudioContext; mixer: Mixer; setNoise: ReturnType<typeof createWeatherNoise> } | undefined;
  let stopMusic = () => {};
  let playing = '';
  let music: { music: Music; file?: Uint8Array | undefined } | undefined;
  let weather: [Weather, number] = ['none', 0.5];
  let volumes: [number, number] = [0, 0];

  function apply(): void {
    if (!live) return;
    const { ctx, mixer, setNoise } = live;
    // Squared, because loudness is not heard in proportion.
    mixer.music.gain.setTargetAtTime(volumes[0] ** 2 * 2, ctx.currentTime, 0.1);
    mixer.effects.gain.setTargetAtTime(volumes[1] ** 2 * 2, ctx.currentTime, 0.1);
    setNoise(...weather);
    if (music && playing !== JSON.stringify(music.music)) {
      playing = JSON.stringify(music.music);
      stopMusic();
      stopMusic = start(ctx, mixer, music.music, music.file);
    }
  }

  return {
    unlock() {
      if (live) return;
      try {
        const ctx = new AudioContext();
        const mixer = createMixer(ctx, Math.random);
        mixer.music.gain.value = 0;
        mixer.effects.gain.value = 0;
        live = { ctx, mixer, setNoise: createWeatherNoise(mixer, Math.random) };
        document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
        apply();
      } catch {
        // No audio on this device. The game carries on in silence.
      }
    },
    setMusic(next, file) {
      music = { music: next, file };
      apply();
    },
    setWeather(...next) {
      weather = next;
      apply();
    },
    setVolumes(...next) {
      volumes = next;
      apply();
    },
    chime() {
      if (!live) return;
      const { ctx, mixer } = live;
      const root = music && !('file' in music.music) ? pitch(music.music, 0) : 146.83;
      [1, 1.5, 2].forEach((ratio, i) => strike(mixer, mixer.effects, root * ratio, ctx.currentTime + i * 0.35, 0.2));
    },
  };
}

/** Fades a piece in and returns how to fade it out. */
function start(ctx: AudioContext, mixer: Mixer, music: Music, file: Uint8Array | undefined): () => void {
  const output = new GainNode(ctx, { gain: 0 });
  output.gain.setTargetAtTime(1, ctx.currentTime, CROSSFADE / 3);
  output.connect(mixer.music);
  let stop: () => void;

  if ('file' in music) {
    let source: AudioBufferSourceNode | undefined;
    let stopped = false;
    // Decoding takes over the memory it is given, so it gets a copy.
    if (file) {
      ctx.decodeAudioData(file.slice().buffer as ArrayBuffer).then(
        (buffer) => {
          if (stopped) return;
          source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
          source.connect(output);
          source.start();
        },
        () => {
          // Not a sound file this browser can play. The game carries on without it.
        },
      );
    }
    stop = () => {
      stopped = true;
      source?.stop();
    };
  } else {
    output.connect(mixer.room);
    const piece = createPiece(mixer, music, output, ctx.currentTime + 0.1, Math.random);
    piece.compose(ctx.currentTime + 2);
    const timer = setInterval(() => piece.compose(ctx.currentTime + 2), 500);
    stop = () => clearInterval(timer);
  }
  return () => {
    output.gain.setTargetAtTime(0, ctx.currentTime, CROSSFADE / 3);
    setTimeout(() => {
      stop();
      output.disconnect();
    }, CROSSFADE * 2000);
  };
}
```

- [ ] **Step 3: Connect moods to both**

`src/atmosphere/index.ts`:

```ts
import { BUILTIN_MUSIC, BUILTIN_PALETTES } from '../engine/index.ts';
import type { Mood, Story } from '../engine/index.ts';
import type { Settings } from '../settings.ts';
import { createSkyCanvas } from './canvas.ts';
import { createSound } from './sound.ts';

export interface Atmosphere {
  setMood(story: Story, assets: Map<string, Uint8Array>, mood: Mood): void;
  setSettings(settings: Settings): void;
  unlockSound(): void;
  chime(): void;
}

/** Turns moods into colour, weather and sound. The player's settings always win. */
export function createAtmosphere(canvas: HTMLCanvasElement): Atmosphere {
  const sky = createSkyCanvas(canvas);
  const sound = createSound();
  let mood: Mood = {};
  let settings: Settings | undefined;

  function applyWeather(): void {
    const { weather = 'none', intensity = 0.5 } = mood;
    sky.setWeather(settings?.weather === false ? 'none' : weather, intensity);
    sound.setWeather(weather, intensity);
  }

  return {
    setMood(story, assets, next) {
      mood = next;
      const palettes = { ...BUILTIN_PALETTES, ...story.palettes };
      const palette = palettes[mood.palette ?? 'dusk'] ?? BUILTIN_PALETTES['dusk']!;
      for (const [name, colour] of Object.entries(palette)) {
        document.documentElement.style.setProperty(`--${name}`, colour);
      }
      const music = { ...BUILTIN_MUSIC, ...story.music }[mood.music ?? 'still'] ?? BUILTIN_MUSIC['still']!;
      sound.setMusic(music, 'file' in music ? assets.get(music.file) : undefined);
      applyWeather();
    },
    setSettings(next) {
      settings = next;
      sound.setVolumes(next.music, next.effects);
      applyWeather();
    },
    unlockSound: () => sound.unlock(),
    chime: () => sound.chime(),
  };
}
```

- [ ] **Step 4: Run the type check**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 5: Commit**

```bash
git add src
git commit -m "Draw the sky and play generated music" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 8: Parts of the screen

**Files:**
- Create: `src/ui/dom.ts`, `src/ui/transcript.ts`, `src/ui/prompt.ts`, `src/ui/dialogs.ts`, `src/ui/title.ts`

Task 9 tests these in a real browser.

- [ ] **Step 1: Add the element helper**

`src/ui/dom.ts`:

```ts
type Child = Node | string | false | undefined;

/** Creates an element. Text always goes in as text, never as HTML, because stories are untrusted. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((child) => child !== false && child !== undefined));
  return element;
}

export function button(label: string, onClick: () => void, className = 'action'): HTMLButtonElement {
  return el('button', { type: 'button', className, onclick: onClick }, label);
}
```

- [ ] **Step 2: Add the transcript**

Each passage exists twice. Screen readers get the whole text at once from a hidden live region, while the visible copy fades in and is hidden from them. When the fade ends, the visible copy becomes ordinary text that everyone can read.

`src/ui/transcript.ts`:

```ts
import type { Settings } from '../settings.ts';
import { el } from './dom.ts';
import { spoken } from './entries.ts';
import type { Entry } from './entries.ts';
import { segment } from './links.ts';
import type { Target } from './links.ts';
import { FADE, stagger } from './reveal.ts';

const KEPT_PASSAGES = 60;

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

export function createTranscript({ settings, imageUrl, onTap }: Options): Transcript {
  // Screen readers get each passage whole from here, while the visible copy is still fading in.
  const live = el('div', { className: 'visually-hidden', ariaLive: 'polite' });
  const log = el('div', { className: 'log' });
  const element = el('div', {}, log, live);
  let current: { passage: HTMLElement; entries: Entry[]; targets: Target[] } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function build(entry: Entry, write: (parent: HTMLElement, text: string) => void): Node[] {
    const text = (tag: 'p' | 'h2', className: string, content: string) => {
      const block = el(tag, { className });
      write(block, content);
      return block;
    };
    const nodes: Node[] = [];
    if (entry.title !== undefined) nodes.push(text('h2', `title-${entry.kind}`, entry.title));
    const url = entry.image && imageUrl(entry.image.src);
    if (url) nodes.push(el('img', { src: url, alt: entry.image!.alt }));
    if (entry.text !== '') nodes.push(text('p', entry.kind, entry.kind === 'command' ? `> ${entry.text}` : entry.text));
    return nodes;
  }

  function writePlain(parent: HTMLElement, text: string): void {
    parent.append(text);
  }

  function writeTappable(targets: Target[]) {
    return (parent: HTMLElement, text: string) => {
      for (const { text: words, target } of segment(text, targets)) {
        if (!target) {
          parent.append(words);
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
        const fade = (parent: HTMLElement, text: string) => {
          for (const { text: words, target } of segment(text, tappable ? targets : [])) {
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
  const start = passage.getBoundingClientRect().top + scrollY - 32;
  scrollTo({ top: Math.min(end, start), behavior: reducedMotion ? 'instant' : 'smooth' });
}
```

- [ ] **Step 3: Add the prompt**

This is a real text field with its own caret hidden, so phones, paste and dictation all work. The underscore is drawn on top.

`src/ui/prompt.ts`:

```ts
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
```

- [ ] **Step 4: Add the dialogs**

`src/ui/dialogs.ts`:

```ts
import type { Settings } from '../settings.ts';
import { button, el } from './dom.ts';

/** Asks a yes-or-no question. Escape means no. */
export function confirm(question: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = el('dialog', { className: 'dialog' }, el('p', {}, question));
    const choose = (value: boolean) => () => {
      answer = value;
      dialog.close();
    };
    dialog.append(el('div', { className: 'actions' }, button(yes, choose(true)), button(no, choose(false))));
    dialog.onclose = () => {
      dialog.remove();
      resolve(answer);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

type Change = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

export function openSettings(settings: Settings, change: Change): void {
  if (document.querySelector('dialog[open]')) return;

  const toggle = (key: 'tappable' | 'weather' | 'plainFont' | 'reducedMotion', label: string) => {
    const input = el('input', { type: 'checkbox', checked: settings[key] });
    input.onchange = () => change(key, input.checked);
    return el('label', { className: 'setting' }, el('span', {}, label), input);
  };
  const volume = (key: 'music' | 'effects', label: string) => {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings[key]) });
    input.oninput = () => change(key, input.valueAsNumber);
    return el('label', { className: 'setting' }, el('span', {}, label), input);
  };
  const speed = el('select', {});
  for (const [value, label] of [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'All at once']] as const) {
    speed.append(el('option', { value, selected: value === settings.speed }, label));
  }
  speed.onchange = () => change('speed', speed.value as Settings['speed']);

  const dialog = el(
    'dialog',
    { className: 'dialog' },
    el('h2', { id: 'settings-title' }, 'Settings'),
    el('label', { className: 'setting' }, el('span', {}, 'Text appears'), speed),
    toggle('tappable', 'Tap words to act on them'),
    toggle('weather', 'Falling blossom, rain and snow'),
    volume('music', 'Music'),
    volume('effects', 'Rain, wind and bells'),
    toggle('plainFont', 'Plain font'),
    toggle('reducedMotion', 'Reduce motion'),
    el('div', { className: 'actions' }, button('Done', () => dialog.close())),
  );
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
```

- [ ] **Step 5: Add the title screen**

`src/ui/title.ts`:

```ts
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
  /** Why the last file could not be opened. */
  refused?: { name: string; problems: Problem[] } | undefined;
}

const SHOWN_PROBLEMS = 12;

export function createTitle({ story, notice, onContinue, onBegin, onFile, refused }: Options): HTMLElement {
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
    el('div', { className: 'open-file' }, file, el('label', { htmlFor: 'story-file' }, 'Open a story file')),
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
```

- [ ] **Step 6: Run the type check**

Run: `npm run typecheck`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src
git commit -m "Add the transcript, prompt, dialogs and title screen" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 9: The game in a browser

**Files:**
- Create: `index.html`, `public/favicon.svg`, `src/no-eval.ts`, `src/main.ts`, `src/ui/game.ts`, `src/ui/style.css`, `playwright.config.ts`, `e2e/page.ts`
- Test: `e2e/game.spec.ts`, `e2e/fade.spec.ts`, `e2e/sound.spec.ts`

- [ ] **Step 1: Write the failing browser tests**

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'node_modules/.cache/playwright',
  use: { baseURL: 'http://localhost:5173', channel: 'chrome' },
  // Vite allows one dev server per project, so one that is already running is used as it is.
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
});
```

`e2e/page.ts`:

```ts
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Every test fails if the page logs an error, which includes anything its security policy blocks.
 * Text appears at once unless a test is about the fade: `test.use({ fade: true })`.
 */
export const test = base.extend<{ fade: boolean }>({
  fade: [false, { option: true }],
  page: async ({ page, fade }, use) => {
    if (!fade) {
      await page.addInitScript(() => {
        const key = 'text-game-engine:settings';
        if (!localStorage.getItem(key)) localStorage.setItem(key, '{"speed":"instant"}');
      });
    }
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    page.setDefaultTimeout(8000);
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export const prompt = (page: Page) => page.getByRole('textbox', { name: 'What do you do?' });
/** The passage on show, once it has finished fading in. */
export const latest = (page: Page) => page.locator('.passage:last-child:not([aria-hidden])');

export async function begin(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Wet boards');
}

export async function type(page: Page, ...commands: string[]): Promise<void> {
  for (const command of commands) {
    await prompt(page).fill(command);
    await prompt(page).press('Enter');
    await expect(page.locator('.passage:last-child .command')).toHaveText(`> ${command}`);
  }
}

export async function openStory(page: Page, name: string, story: object | Uint8Array): Promise<void> {
  const buffer = Buffer.from(story instanceof Uint8Array ? story : JSON.stringify(story));
  await page.locator('#story-file').setInputFiles({ name, mimeType: 'application/json', buffer });
}
```

`e2e/game.spec.ts`:

```ts
import AxeBuilder from '@axe-core/playwright';
import { zipSync } from 'fflate';
import { begin, expect, latest, openStory, prompt, test, type } from './page.ts';

test('plays to the end by typing', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'say please', 'up', 'read logbook', 'close eyes', 'wave');
  await expect(latest(page).getByRole('heading', { name: 'Go Well' })).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.passage')).toHaveCount(1);
});

test('picks up where it left off after a reload', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'take paper lantern');
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.past')).toContainText('You take the paper lantern.');
  await expect(latest(page)).toContainText('One room, one fire.');
  await type(page, 'inventory');
  await expect(latest(page)).toContainText('a paper lantern');
});

test('asks before forgetting a game in progress', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'new game');
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await type(page, 'look');
  await expect(latest(page)).toContainText('One room, one fire.');
  await type(page, 'new game');
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(latest(page)).toContainText('Wet boards');
});

test('the up arrow brings back earlier commands', async ({ page }) => {
  await begin(page);
  await type(page, 'look', 'north');
  await prompt(page).press('ArrowUp');
  await prompt(page).press('ArrowUp');
  await expect(prompt(page)).toHaveValue('look');
  await prompt(page).press('ArrowDown');
  await expect(prompt(page)).toHaveValue('north');
});

test('can be played by tapping', async ({ page, isMobile }) => {
  await begin(page);
  if (!isMobile) {
    await expect(page.locator('.link')).toHaveCount(0);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel('Tap words to act on them').check();
    await page.getByRole('button', { name: 'Done' }).click();
  }
  await latest(page).getByRole('button', { name: 'cottage' }).click();
  await latest(page).getByRole('button', { name: 'paper lantern' }).click();
  await page.getByRole('button', { name: 'Take' }).click();
  await expect(latest(page)).toContainText('You take the paper lantern.');
  await page.getByRole('button', { name: 'Look', exact: true }).click();
  await latest(page).getByRole('button', { name: 'Marta' }).click();
  await page.getByRole('button', { name: 'Ask about…' }).click();
  await expect(prompt(page)).toHaveValue('ask Marta about ');
});

test('has no accessibility problems a checker can find', async ({ page }) => {
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);
  };
  await page.goto('/');
  await check();
  await begin(page);
  await type(page, 'north');
  await expect(latest(page)).toContainText('Marta');
  await check();
  await page.getByRole('button', { name: 'Settings' }).click();
  await check();
});

test('fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await begin(page);
  // A long passage shows its beginning. After a short one, the prompt is in view.
  await type(page, 'north');
  await expect(latest(page).getByRole('heading', { name: 'Cottage' })).toBeInViewport();
  await type(page, 'inventory');
  await expect(prompt(page)).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test.describe('story files', () => {
  const story = {
    format: 1, id: 'mine', version: '1', title: 'Mine', author: 'Me', start: 'hall',
    rooms: { hall: { name: 'Hall', description: 'A bare hall.' } },
  };

  test('are played when they are sound', async ({ page }) => {
    await page.goto('/');
    await openStory(page, 'mine.json', story);
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible();
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText('A bare hall.');
  });

  test('can bring pictures in a ZIP', async ({ page }) => {
    // One pink pixel.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8P+/IfwAG5ALZ5BkTsAAAAABJRU5ErkJggg==',
      'base64',
    );
    const rooms = { hall: { ...story.rooms.hall, image: { src: 'assets/hall.png', alt: 'A pink hall' } } };
    const text = new TextEncoder().encode(JSON.stringify({ ...story, rooms }));
    await page.goto('/');
    await openStory(page, 'mine.zip', zipSync({ 'story.json': text, 'assets/hall.png': png }));
    await page.getByRole('button', { name: 'Begin' }).click();
    const picture = page.getByRole('img', { name: 'A pink hall' });
    await expect(picture).toBeVisible();
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  });

  test('are explained when they are not', async ({ page }) => {
    await page.goto('/');
    await openStory(page, 'broken.json', { ...story, start: 'hal' });
    await expect(page.getByRole('alert')).toContainText('there is no room called "hal". Did you mean "hall"?');
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText('Wet boards');
  });

  test('cannot add anything but text to the page', async ({ page }) => {
    const nasty = '<img src=x onerror="document.title=\'hacked\'"><script>document.title="hacked"</script>';
    const rooms = { hall: { name: nasty.slice(0, 70), description: nasty } };
    await page.goto('/');
    await openStory(page, 'nasty.json', { ...story, title: nasty, author: nasty, rooms });
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText(nasty);
    expect(await page.locator('#screen').locator('img, script').count()).toBe(0);
    expect(await page.title()).toBe(nasty);
  });
});
```

`e2e/fade.spec.ts`:

```ts
import { expect, latest, prompt, test } from './page.ts';

test.use({ fade: true });

test('finishes by itself', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('.letter').first()).toBeAttached();
  await expect(latest(page)).toContainText('Wet boards', { timeout: 10_000 });
});

test('is completed by any key, and the letter is kept', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('.letter').first()).toBeAttached();
  await prompt(page).blur();
  await page.keyboard.press('n');
  await expect(page.locator('.letter')).toHaveCount(0);
  await expect(prompt(page)).toHaveValue('n');
});

test('does not make screen readers wait', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('[aria-live]')).toContainText('A cottage stands to the north.');
  await expect(page.locator('.letter').first()).toBeAttached();
});

test('is off, along with the weather, when the device asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Wet boards');
  await expect(page.locator('.letter')).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByLabel('Falling blossom, rain and snow')).not.toBeChecked();
});
```

`e2e/sound.spec.ts`:

```ts
import { expect, test } from './page.ts';

/** Renders sound without speakers and measures it. How it feels still needs ears. */
test('is present, gentle and never distorted', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the sound is the same on every screen size');
  await page.goto('/');
  const levels = await page.evaluate(async () => {
    const sound = await import(`${location.origin}/src/atmosphere/sound.ts`);
    const { BUILTIN_MUSIC } = await import(`${location.origin}/src/engine/index.ts`);

    async function measure(play: (mixer: any) => void) {
      const seconds = 20;
      const ctx = new OfflineAudioContext(2, seconds * 22050, 22050);
      const mixer = sound.createMixer(ctx, Math.random);
      play(mixer);
      const data = (await ctx.startRendering()).getChannelData(0);
      let peak = 0;
      let sum = 0;
      for (const sample of data) {
        peak = Math.max(peak, Math.abs(sample));
        sum += sample * sample;
      }
      return { peak, average: Math.sqrt(sum / data.length) };
    }

    return {
      silence: await measure(() => {}),
      music: await measure((mixer) => {
        const output = new GainNode(mixer.ctx);
        output.connect(mixer.music);
        output.connect(mixer.room);
        sound.createPiece(mixer, BUILTIN_MUSIC.still, output, 0, Math.random).compose(20);
      }),
      rain: await measure((mixer) => sound.createWeatherNoise(mixer, Math.random)('rain', 0.5)),
      chime: await measure((mixer) => [220, 330, 440].forEach((f, i) => sound.strike(mixer, mixer.effects, f, i * 0.35, 0.2))),
    };
  });
  console.log(JSON.stringify(levels));
  expect(levels.silence.peak).toBe(0);
  for (const { peak, average } of [levels.music, levels.rain, levels.chime]) {
    expect(average).toBeGreaterThan(0.003);
    expect(peak).toBeLessThan(0.9);
  }
});
```

- [ ] **Step 2: Run one to check that it fails**

Run: `npm run test:browser -- --project=desktop -g "by typing" --reporter=line`
Expected: FAIL after a minute of waiting, because there is no page to open.

- [ ] **Step 3: Run a story on the screen**

`src/ui/game.ts`:

```ts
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
```

- [ ] **Step 4: Style it**

`src/ui/style.css`:

```css
/* Registered as colours so that a change of mood can blend from one palette to the next. */
@property --background { syntax: '<color>'; inherits: true; initial-value: #1b1426; }
@property --text { syntax: '<color>'; inherits: true; initial-value: #f6e7ee; }
@property --dim { syntax: '<color>'; inherits: true; initial-value: #a893b0; }
@property --accent { syntax: '<color>'; inherits: true; initial-value: #ff9ec4; }
@property --particle { syntax: '<color>'; inherits: true; initial-value: #ffb7d5; }

:root {
  --large: 'Jersey 10', system-ui, sans-serif;
  --small: 'VT323', ui-monospace, monospace;
  --small-size: clamp(1.45rem, 1.2rem + 0.9vw, 1.8rem);
  transition: --background 3s, --text 3s, --dim 3s, --accent 3s, --particle 3s;
  background: var(--background);
  color: var(--text);
  font-family: var(--small);
  font-size: 100%;
  -webkit-text-size-adjust: 100%;
}
.plain-font .room { font-size: clamp(1.5rem, 1.2rem + 1.2vw, 2.1rem); line-height: 1.4; }
.plain-font {
  --large: system-ui, sans-serif;
  --small: ui-monospace, Menlo, Consolas, monospace;
  --small-size: 1.15rem;
}
.reduced-motion { transition: none; }

*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; font-size: var(--small-size); line-height: 1.35; }
h1, h2, p, ul { margin: 0; font-weight: 400; }

canvas {
  position: fixed;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  color: var(--particle);
  image-rendering: pixelated;
  pointer-events: none;
}

/* The game: one column, kept left like a terminal, with the prompt right under the last words. */
.game {
  max-width: 50rem;
  min-height: 100dvh;
  margin-left: clamp(0rem, 9vw, 9rem);
  padding: 22vh 1.25rem 20vh;
}
.passage { margin-bottom: 1.6rem; }
.passage > * + * { margin-top: 0.6rem; }
.passage p { white-space: pre-line; overflow-wrap: break-word; }
.passage img { display: block; max-width: 100%; image-rendering: pixelated; }
.title-room { color: var(--accent); font-size: 1em; }
.room {
  font-family: var(--large);
  font-size: clamp(2.1rem, 1.5rem + 2.6vw, 3.4rem);
  line-height: 1.12;
  text-wrap: pretty;
}
.command, .note { color: var(--dim); }
.error { color: var(--accent); }
.title-end { color: var(--accent); font: 400 clamp(3rem, 2rem + 4.5vw, 5.4rem) / 1 var(--large); margin-top: 1.6rem; }
.past, .past * { color: var(--dim); }

.letter { opacity: 0; animation: surface 400ms ease-out forwards; }
@keyframes surface { to { opacity: 1; } }

.link {
  text-decoration: underline dotted var(--accent) 0.12em;
  text-underline-offset: 0.18em;
  cursor: pointer;
}

.prompt { display: flex; color: var(--text); }
.prompt > span:first-child { white-space: pre; color: var(--accent); }
.field { position: relative; flex: 1; overflow: hidden; }
.prompt-input {
  width: 100%;
  padding: 0;
  border: 0;
  outline: 0;
  background: none;
  color: inherit;
  font: inherit;
  caret-color: transparent;
}
.caret { position: absolute; top: 0; color: var(--accent); pointer-events: none; opacity: 0.35; }
.prompt-input:focus + .caret { opacity: 1; animation: blink 1.1s steps(1) infinite; }
@keyframes blink { 50% { opacity: 0; } }
.reduced-motion .prompt-input:focus + .caret { animation: none; }

.actions, .choices { display: flex; flex-wrap: wrap; gap: 0.4rem 1.1rem; align-items: baseline; }
.choices[hidden] { display: none; }
.choices { margin-bottom: 1rem; }
.choices-for { color: var(--dim); }
.action {
  min-height: 2.75rem;
  padding: 0 0.1em;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.action:hover { text-decoration: underline 0.1em; text-underline-offset: 0.2em; }
:focus-visible { outline: 0.15em solid var(--accent); outline-offset: 0.15em; }
.prompt-input:focus-visible { outline: 0; }

.corner { position: fixed; top: 0; right: 0; background: var(--background); display: flex; gap: 1.2rem; padding: 0.4rem 1.1rem; }
.corner .action { color: var(--dim); }
.corner .action:hover { color: var(--accent); }

.title {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.9rem;
  min-height: 100dvh;
  margin-left: clamp(0rem, 9vw, 9rem);
  padding: 5rem 1.25rem 14vh;
}
.title h1 {
  max-width: 9em;
  font: 400 clamp(4.6rem, 1.8rem + 13vw, 12rem) / 0.82 var(--large);
  text-wrap: balance;
}
.title .actions .action { font-size: 1.35em; }
.byline { color: var(--dim); }
.open-file label { color: var(--dim); cursor: pointer; text-decoration: underline dotted 0.1em; text-underline-offset: 0.2em; }
.open-file input:focus-visible + label { outline: 0.15em solid var(--accent); outline-offset: 0.15em; }
.problems { max-width: 46rem; overflow-wrap: anywhere; }
.problems b { font-weight: 400; color: var(--accent); }
.problems ul { padding-left: 1.2em; }

.dialog {
  width: min(32rem, calc(100vw - 2rem));
  padding: 1.5rem;
  border: 0.25rem solid var(--dim);
  background: var(--background);
  color: var(--text);
  font: inherit;
}
.dialog::backdrop { background: rgb(0 0 0 / 0.55); }
.dialog h2 { font: 400 2.6rem / 1 var(--large); margin-bottom: 0.5rem; }
.dialog .actions { margin-top: 0.75rem; }
.setting { display: flex; justify-content: space-between; align-items: center; gap: 1rem; min-height: 2.75rem; }
.setting input, .setting select { accent-color: var(--accent); font: inherit; }
.setting input[type='checkbox'] { width: 1.4rem; height: 1.4rem; flex: none; }
.setting input[type='range'] { width: 9rem; }
.setting select { border: 0.15rem solid var(--dim); background: var(--background); color: var(--text); padding: 0.1em 0.3em; }

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: pre-line;
}

@media (max-width: 40rem) {
  .game { padding-top: 5rem; }
}
```

- [ ] **Step 5: Add the page and start everything**

`no-eval.ts` must stay the first import in `main.ts`. Zod decides how to work as soon as a schema is created, and by default it tries something the security policy blocks.

`src/no-eval.ts`:

```ts
import { z } from 'zod';

// Zod builds code from text for speed, which the page's security policy forbids. It decides
// when each schema is created, so this must be the first import in main.ts.
z.config({ jitless: true });
```

`src/main.ts`:

```ts
import './no-eval.ts';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import storyUrl from '../stories/tiny/story.json?url';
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

const opened = loadStory(new Uint8Array(await (await fetch(storyUrl)).arrayBuffer()));
if (!opened.ok) throw new Error(opened.problems.map((p) => `${p.path}: ${p.message}`).join('\n'));
current = opened;
showTitle();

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
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <!-- Stories come from strangers. Even if one found a way to add a script, the browser would refuse to run it. -->
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'"
    />
    <meta name="description" content="A calm, beautiful player for typed text adventures." />
    <meta name="color-scheme" content="dark" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <title>Text Game Engine</title>
  </head>
  <body>
    <canvas aria-hidden="true"></canvas>
    <div id="screen"></div>
    <noscript>This game needs JavaScript.</noscript>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`public/favicon.svg`:

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><path fill="#1b1426" d="M0 0h8v8H0z"/><path fill="#ff9ec4" d="M2 5h4v1H2z"/><path fill="#ffb7d5" d="M4 1h2v1H4zM3 2h2v1H3z"/></svg>
```

- [ ] **Step 6: Run the browser tests**

Run: `npm run test:browser -- --reporter=line`
Expected: PASS, apart from one test skipped on phones (the sound test, which is the same at every size).

- [ ] **Step 7: Run everything else**

Run: `npm test && npm run typecheck && npm run validate -- stories/tiny/story.json`
Expected: PASS, no type errors, then `OK: 0 errors, 0 warnings.`

- [ ] **Step 8: Commit**

```bash
git add index.html public src e2e playwright.config.ts
git commit -m "Play stories in the browser" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

## Checks that need a person

Start the game with `npm run dev`, then:

- [ ] **Listen** for a few minutes with headphones. Is the music calming? Are the bells too frequent or too loud? The numbers to tune are in `BUILTIN_MUSIC` (`src/engine/moods.ts`) and in the gains in `src/atmosphere/sound.ts`.
- [ ] **Watch** blossom, rain and snow behind text. The numbers are in `KINDS` in `src/atmosphere/weather.ts`.
- [ ] **Try a real phone**, especially with the keyboard open.
- [ ] **Try VoiceOver** (Command-F5) for one room and one command.
- [ ] **Try Safari and Firefox.** The automated tests only cover Chrome.
- [ ] **Build it** with `npm run build`, then `npm run preview`, to check the version that would go online.

## Left for later phases

- **The Last Blossom** (phase 3) replaces the tiny story in one line of `src/main.ts`. The smudged letter's "smudged" wording for screen readers belongs there too.
- **An author guide** (phase 4) should mention that a verb's `suggest` decides whether tapping offers it.
- **Music files** are loaded and looped, but no test covers them, because the project has no music file yet.
