# The Last Blossom (Phase 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the approved draft of The Last Blossom into a playable story, and make it the one the game opens with.

**Architecture:** The story is a single JSON file with no code, like any other author's. It needs one addition to the engine: rules that react to a direction. Playing it also showed up faults in the interface that the tiny test story was too short to reveal, and they are fixed first. The tiny story stays as the one most tests use, so the words of the real story can change without breaking them.

**Tech Stack:** Unchanged: TypeScript 7, Zod 4, Vite 8, Vitest 5, Playwright with axe.

**Spec:** `docs/superpowers/specs/2026-12-23-text-game-engine-design.md`, section 9. The words come from `docs/story/the-last-blossom.md`.

---

## Before you start

- The draft in `docs/story/the-last-blossom.md` must already be committed to `main`. Task 3 adds a section to it.
- All code here has been run together as a prototype, on desktop and phone sizes. If something fails after you copy a step exactly, suspect a copying mistake before you change the code.
- Changes to existing files are shown as patches. To apply one, save it to a file and run `git apply <file>`, or make the edits by hand.
- **The draft is the source of the words.** If a line changes, change it in both the draft and the JSON. One line often appears more than once in the JSON, for example as both `description` and `read`.
- Browser tests use a running `npm run dev` if there is one. Check that it's serving this project, or stop it first. Keep a laptop open while they run.
- Don't run `npm run build`. James runs builds.

## Choices that differ from the draft or the spec

- **Two first-visit texts are replaced**, for the tea house and the workshop. The originals never gave Mrs Ito's or Ren's name, but the game used both.
- **About forty short lines are added** for things players will try, such as knocking on the door or looking at the drum. They're in section 16 of the draft, and none of them changes the story.
- **Emphasis becomes quotation marks.** The game has no italics, so *Please* is shown as "Please".
- **`RUN` on its own asks which way.** It means "go" everywhere in the engine. At the bridge, `RUN EAST`, `FOLLOW WOMAN`, `CROSS BRIDGE` and `EAST` all start the night again.
- **Rooms with a fire or a lamp have a warmer palette.** The weather still shows there, but faintly.
- **The weather clears only when the last night begins**, not at the moment the letter is understood.

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/engine/schema.ts`, `state.ts` | Rules that react to a direction | 1 |
| `src/ui/links.ts`, `entries.ts`, `transcript.ts` | Hyphenated names, smudges, paragraphs, headings and space for the menu | 2 |
| `docs/story/the-last-blossom.md` | The lines added while building | 3 |
| `stories/the-last-blossom/story.json` | The story | 3 |
| `tests/last-blossom.test.ts` | Every route, reset and ending, and proof that every line can be read | 3 |
| `src/main.ts`, `e2e/*` | Opening with the new story, and browser tests | 4 |

---

### Task 1: Rules that react to a direction

Walking east off the bridge has to start the night again, although there is no exit that way.

**Files:**
- Modify: `src/engine/schema.ts`, `src/engine/state.ts`, `schema/story.schema.json`
- Test: `tests/world.test.ts`

- [ ] **Step 1: Create a branch**

```bash
git switch -c last-blossom
```

- [ ] **Step 2: Write the failing test**

```diff
--- a/tests/world.test.ts
+++ b/tests/world.test.ts
@@ -157,6 +157,13 @@
     expect(play(makeStory({ ...base, rules }), 'take key').text).toBe('You take the key.\nWell done.');
   });
 
+  it('can react to a direction, even where there is no way out', () => {
+    const rules = [{ when: { action: 'go', direction: 'west' as const }, do: [{ say: 'You walk into the wall.' }] }];
+    const walled = makeStory({ ...base, rules });
+    expect(play(walled, 'west').text).toBe('You walk into the wall.');
+    expect(play(walled, 'north').state.room).toBe('yard');
+  });
+
   it('runs all turn rules, each seeing earlier changes', () => {
     const facts = { n: { scope: 'resets' as const, initial: 0 } };
     const rules = [
```

- [ ] **Step 3: Run it to check that it fails**

Run: `npm test -- world`
Expected: FAIL in the new test, because the engine doesn't know the condition.

- [ ] **Step 4: Write the code**

```diff
--- a/src/engine/schema.ts
+++ b/src/engine/schema.ts
@@ -22,6 +22,8 @@
   target?: string | undefined;
   with?: string | undefined;
   topic?: string | undefined;
+  /** For the action "go". True even where there is no exit that way. */
+  direction?: Direction | undefined;
   has?: string | undefined;
   facts?: Record<string, FactValue> | undefined;
   remembers?: string | string[] | undefined;
@@ -38,6 +40,7 @@
     target: id.optional(),
     with: id.optional(),
     topic: z.string().optional(),
+    direction: z.enum(DIRECTIONS).optional(),
     has: id.optional(),
     facts: z.record(id, factValue).optional(),
     remembers: z.union([id, z.array(id).min(1)]).optional(),
--- a/src/engine/state.ts
+++ b/src/engine/state.ts
@@ -91,6 +91,7 @@
   if (when.target !== undefined && when.target !== command?.target) return false;
   if (when.with !== undefined && when.with !== command?.with) return false;
   if (when.topic !== undefined && !sameTopic(when.topic, command?.topic)) return false;
+  if (when.direction !== undefined && when.direction !== command?.direction) return false;
   if (when.has !== undefined && state.places[when.has] !== PLAYER) return false;
   if (when.seen !== undefined && when.seen !== state.arrival) return false;
   if (when.loop?.min !== undefined && state.loop < when.loop.min) return false;
```

- [ ] **Step 5: Regenerate the published schema**

```bash
npm run schema
```

- [ ] **Step 6: Run all the tests and the type check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/engine/schema.ts src/engine/state.ts schema/story.schema.json tests/world.test.ts
git commit -m "Let rules react to a direction" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: What a longer story showed up

**Files:**
- Modify: `src/ui/links.ts`, `src/ui/entries.ts`, `src/ui/transcript.ts`
- Test: `tests/text.test.ts` (and the browser tests in Task 4)

- [ ] **Step 1: Write the failing tests**

```diff
--- a/tests/text.test.ts
+++ b/tests/text.test.ts
@@ -37,6 +37,12 @@
       ]),
     ).toBe('Hall. Image: A hall. Bare.\nRen is here.');
   });
+
+  it('says "smudged" for words that can\'t be read', () => {
+    expect(spoken([{ kind: 'text', text: 'Please ░░░░░ come ░░ bring ░░ ░░░░.' }])).toBe(
+      'Please smudged come smudged bring smudged.',
+    );
+  });
 });
 
 describe('segment', () => {
@@ -68,9 +74,10 @@
   });
 
   it('never loses a character, even with odd names', () => {
-    const odd = thing('odd', 'C++ (old)', 'a.b');
-    const text = 'x C++ (old) a.b axb <b>boat</b>';
+    const odd = thing('odd', 'C++ (old)', 'a.b', 'festival-goers');
+    const text = 'x C++ (old) a.b axb <b>boat</b> festival-goers';
     expect(segment(text, [odd, ferry]).map((s) => s.text).join('')).toBe(text);
+    expect(found('Two festival-goers.', [odd])).toEqual(['festival-goers=odd']);
     expect(segment('Nothing here.', [])).toEqual([{ text: 'Nothing here.' }]);
   });
 
```

- [ ] **Step 2: Run them to check that they fail**

Run: `npm test -- text`
Expected: FAIL. The hyphen gives "Invalid regular expression", and the smudges are read out as blocks.

- [ ] **Step 3: Write the code**

- A hyphen in any name, such as "festival-goers", crashed the game when tappable words were on. Escaping a hyphen is an error in a `u` regular expression.
- Smudged words are shown as blocks and read aloud as "smudged". Several in a row are read once.
- A blank line in the text starts a new paragraph, so the gaps inside a passage match the gaps between its parts.
- Nothing in a heading can be tapped. Otherwise "The tea house" offers you the tea.
- On a phone, the buttons in the corner covered the first line of a long passage.

```diff
--- a/src/ui/links.ts
+++ b/src/ui/links.ts
@@ -50,5 +50,5 @@
 }
 
 function escape(text: string): string {
-  return text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
+  return text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
 }
--- a/src/ui/entries.ts
+++ b/src/ui/entries.ts
@@ -26,10 +26,14 @@
   });
 }
 
+/** Blocks that stand for words nobody can read, as on a letter left in the rain. */
+export const SMUDGE = /░+(?: ░+)*/g;
+
 /** What a screen reader should say, all at once. */
 export function spoken(entries: Entry[]): string {
   return entries
     .filter((entry) => entry.kind !== 'command')
     .map(({ title, image, text }) => [title && `${title}.`, image && `Image: ${image.alt}.`, text].filter(Boolean).join(' '))
-    .join('\n');
+    .join('\n')
+    .replace(SMUDGE, 'smudged');
 }
--- a/src/ui/transcript.ts
+++ b/src/ui/transcript.ts
@@ -1,12 +1,14 @@
 import type { Settings } from '../settings.ts';
 import { el } from './dom.ts';
-import { spoken } from './entries.ts';
+import { SMUDGE, spoken } from './entries.ts';
 import type { Entry } from './entries.ts';
 import { segment } from './links.ts';
 import type { Target } from './links.ts';
 import { FADE, stagger } from './reveal.ts';
 
 const KEPT_PASSAGES = 60;
+/** Space above a passage, in pixels, so that the buttons in the corner don't cover it. */
+const HEADROOM = 64;
 
 export interface Transcript {
   element: HTMLElement;
@@ -27,6 +29,9 @@
   onTap: (target: Target, word: string) => void;
 }
 
+/** Puts text on the page. Nothing in a heading can be tapped. */
+type Write = (parent: HTMLElement, text: string, heading: boolean) => void;
+
 export function createTranscript({ settings, imageUrl, onTap }: Options): Transcript {
   // Screen readers get each passage whole from here, while the visible copy is still fading in.
   const live = el('div', { className: 'visually-hidden', ariaLive: 'polite' });
@@ -35,29 +40,36 @@
   let current: { passage: HTMLElement; entries: Entry[]; targets: Target[] } | undefined;
   let timer: ReturnType<typeof setTimeout> | undefined;
 
-  function build(entry: Entry, write: (parent: HTMLElement, text: string) => void): Node[] {
+  function build(entry: Entry, write: Write): Node[] {
     const text = (tag: 'p' | 'h2', className: string, content: string) => {
       const block = el(tag, { className });
-      write(block, content);
+      write(block, content, tag === 'h2');
       return block;
     };
     const nodes: Node[] = [];
     if (entry.title !== undefined) nodes.push(text('h2', `title-${entry.kind}`, entry.title));
     const url = entry.image && imageUrl(entry.image.src);
     if (url) nodes.push(el('img', { src: url, alt: entry.image!.alt }));
-    if (entry.text !== '') nodes.push(text('p', entry.kind, entry.kind === 'command' ? `> ${entry.text}` : entry.text));
+    const words = entry.kind === 'command' ? `> ${entry.text}` : entry.text;
+    if (words !== '') nodes.push(...words.split('\n\n').map((paragraph) => text('p', entry.kind, paragraph)));
     return nodes;
   }
 
+  /** Smudges look like blocks, and are read aloud as "smudged". */
   function writePlain(parent: HTMLElement, text: string): void {
-    parent.append(text);
+    let at = 0;
+    for (const match of text.matchAll(SMUDGE)) {
+      parent.append(text.slice(at, match.index), el('span', { role: 'img', ariaLabel: 'smudged' }, match[0]));
+      at = match.index + match[0].length;
+    }
+    parent.append(text.slice(at));
   }
 
-  function writeTappable(targets: Target[]) {
-    return (parent: HTMLElement, text: string) => {
-      for (const { text: words, target } of segment(text, targets)) {
+  function writeTappable(targets: Target[]): Write {
+    return (parent, text, heading) => {
+      for (const { text: words, target } of segment(text, heading ? [] : targets)) {
         if (!target) {
-          parent.append(words);
+          writePlain(parent, words);
           continue;
         }
         // A span and not a button, because a button can't wrap across two lines.
@@ -116,8 +128,8 @@
         settle();
       } else {
         let index = 0;
-        const fade = (parent: HTMLElement, text: string) => {
-          for (const { text: words, target } of segment(text, tappable ? targets : [])) {
+        const fade: Write = (parent, text, heading) => {
+          for (const { text: words, target } of segment(text, tappable && !heading ? targets : [])) {
             const holder = target ? el('span', { className: 'link' }) : parent;
             for (const character of words) {
               const letter = el('span', { className: 'letter' }, character);
@@ -160,6 +172,6 @@
 /** Scrolls to the prompt, unless that would push the start of a long passage off the screen. */
 function keepInView(passage: HTMLElement, reducedMotion: boolean): void {
   const end = document.documentElement.scrollHeight - innerHeight;
-  const start = passage.getBoundingClientRect().top + scrollY - 32;
+  const start = passage.getBoundingClientRect().top + scrollY - HEADROOM;
   scrollTo({ top: Math.min(end, start), behavior: reducedMotion ? 'instant' : 'smooth' });
 }
```

- [ ] **Step 4: Run all the tests and the type check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/ui/links.ts src/ui/entries.ts src/ui/transcript.ts tests/text.test.ts
git commit -m "Fix what a longer story showed up in the interface" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: The story

**Files:**
- Modify: `docs/story/the-last-blossom.md`
- Create: `stories/the-last-blossom/story.json`
- Test: `tests/last-blossom.test.ts`

- [ ] **Step 1: Add the new lines to the draft**

```diff
--- a/docs/story/the-last-blossom.md
+++ b/docs/story/the-last-blossom.md
@@ -653,3 +653,209 @@
 2. Is the humour at the right level? It's there to keep the story from getting heavy, and it's easy to turn down.
 3. Do you want the setting to stay **a Japanese mountain village that's never named**, or to be somewhere you know?
 4. Is "It's the same train" too much of a giveaway?
+
+---
+
+## 16. Lines added while building
+
+Playing the draft showed some gaps: things a player will obviously try that had no answer. None of these change the story. Edit them like the rest.
+
+### Two openings that now introduce people by name
+
+The game called them Mrs Ito and Ren before the player could have known. These replace the **First visit** texts in sections 6 and 9.
+
+**The tea house, first visit**
+
+> Six low tables, all of them taken. The room smells of roasted tea and wet wool. The name over the door is Ito, so the woman behind the counter must be Mrs Ito. She's drying a cup that's already dry, and there's a key on a nail beside her head. Stairs go up at the back. The door to the lane is east.
+
+**The workshop, first visit**
+
+> Lantern frames hang from every beam, bare ribs waiting for paper. The sign outside says Ren, and that must be him, sitting on the floor in the middle of them, painting a fish in three strokes. One finished lantern stands apart from the others, on a shelf, under a cloth. The door to the lane is west.
+
+### Pointing out what Hana left
+
+Without these, players would walk straight past the note and the lantern.
+
+**Platform, loop 3 onwards**
+
+> There's a piece of paper on the bench.
+
+**Bridge, loop 4 onwards**
+
+> There's a lantern tied to the rail. It wasn't there last time.
+
+**Bridge, loop 5 onwards**
+
+> The lantern is still tied to the rail.
+
+### More things to look at
+
+**On the platform**
+
+**Drum**
+
+> You can't see it from here. It sounds like a big one, and a patient player.
+
+**Petals**
+
+> Pink where the lamp reaches them, and grey where it doesn't.
+
+**Path**
+
+> Worn steps, going up. It isn't far.
+
+**Rails**
+
+> They go on south without you.
+
+**In the lane**
+
+**Tea house**
+
+> Light, steam and an open door.
+
+**Workshop**
+
+> Every lantern in the lane came out of there.
+
+**Tree, from the lane**
+
+> It leans over the last of the houses like somebody reading over a shoulder.
+
+**Boy**
+
+> About six. He's just been trusted with something alive.
+
+**Drum, from the lane**
+
+> A big drum on a cart, and a small man hitting it.
+
+**In the tea house**
+
+**Cup**
+
+> White, plain, and by now the driest cup in the village.
+
+**Counter**
+
+> Worn into a dip on her side of it.
+
+**Tea, loop 1**
+
+> Roasted, and very hot. Everybody has some but you.
+
+**Tables**
+
+> Families, mostly. They've gone quiet, the way people do when they're not listening.
+
+**At the bridge**
+
+**Bridge**
+
+> Old planks and new ones. The new ones don't creak.
+
+**Hillside**
+
+> Trees, then dark, then more mountain.
+
+**In Hana's room**
+
+**Hook**
+
+> Empty. There's a thread of red wool caught on it.
+
+**Stairs, going down**
+
+> Eleven steps. The ninth one creaks.
+
+**At the tree**
+
+**Poles**
+
+> Somebody has wrapped cloth round the top of each one, so that it won't rub.
+
+**In the workshop**
+
+**Frames**
+
+> Give each of them an hour and some paper, and they'd be lanterns.
+
+### More answers
+
+**Asking Mrs Ito about Hana, once she has told you the truth**
+
+> "She'll be on her way by now," says Mrs Ito. "I hope she is, anyway."
+
+**Asking people in the lane about anything else**
+
+> "Couldn't say," says somebody, and somebody else agrees.
+
+**Showing the whole letter to the woman**
+
+> "There," she says. "Now you have."
+
+**Showing the whole letter to Mrs Ito**
+
+> She reads it to the end this time. "Well, then," she says. "What are you doing in here?"
+
+**Showing the whole letter to Ren**
+
+> "Good paper," he says. "Good ink too, in the right light."
+
+**Following the woman once she has come back**
+
+> There's nobody to chase. She's right beside you.
+
+**Crossing the bridge once she has come back**
+
+> There's only hillside over there, and the dark. Everything you came for is on this side.
+
+**Following anyone, anywhere else**
+
+> There's nobody here to follow.
+
+**Knocking on the door upstairs**
+
+> You knock. Nobody comes. Down at the counter the drying stops, and then starts again.
+
+**Forcing anything else**
+
+> It isn't that sort of problem.
+
+**Drinking the second cup**
+
+> It's good tea. It isn't yours.
+
+**Drinking anything else**
+
+> You aren't thirsty. You're only stalling.
+
+**Calling out in the lane, the tea house or the workshop**
+
+> You call her name. A few people look round, and then look away.
+
+**Calling out anywhere else**
+
+> You call her name. Nobody answers.
+
+**Waving anywhere else**
+
+> You wave. Nobody you know waves back.
+
+**The train leaving, straight after the player has tried to board**
+
+The draft shuts the doors twice here, so this one starts later.
+
+> The train pulls out, and the last lit window slides past you and into the dark.
+
+**Boarding when there is no train**
+
+> There's no train here to board.
+
+**Lifting anything else**
+
+> You leave it where it is.
+
+**Saying "Sparrow" to the wrong person**
+
+> You say the name. Nobody here was listening for it.
```

- [ ] **Step 2: Write the failing tests**

The last test plays a set of routes that between them show every line in the file. If you add a line, add a way to reach it.

`tests/last-blossom.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadStory } from '../src/engine/loader.ts';
import type { Text } from '../src/engine/schema.ts';
import { begin, step } from '../src/engine/world.ts';
import { lines } from './helpers.ts';
import { play } from './play.ts';
import type { Play } from './play.ts';

const bytes = readFileSync(new URL('../stories/the-last-blossom/story.json', import.meta.url));
const loaded = loadStory(bytes);
if (!loaded.ok) throw new Error(lines(loaded.problems).join('\n'));
const { story } = loaded;

const TO_THE_BRIDGE = ['north', 'north', 'east'];
const FIRST_LINE = ['north', 'west', 'say sparrow'];
const SECOND_LINE = [...FIRST_LINE, 'up', 'read receipt'];
const THIRD_LINE = [...SECOND_LINE, 'down', 'east', 'north', 'read blue wish'];
const LANTERN = [...THIRD_LINE, 'south', 'east', 'talk to ren'];
const WHOLE_LETTER = [...LANTERN, 'look at lantern'];
const nights = (count: number) => Array.from({ length: count }, () => ['wave', 'close eyes']).flat();

const run = (...commands: string[]) => play(story, ...commands);
const ending = ({ state }: Play) => state.ended?.ending;

describe('The Last Blossom', () => {
  it('loads with nothing to report', () => {
    expect(loaded.warnings).toEqual([]);
  });

  it('can be finished in one night and one wave', () => {
    const last = run(...TO_THE_BRIDGE, 'wait', 'talk to woman', 'west', 'south', 'west', ...WHOLE_LETTER.slice(2), 'close eyes', 'wave');
    expect(ending(last)).toBe('goodbye');
    expect(last.state.ended?.final).toBe(true);
    expect(last.state.loop).toBe(2);
  });

  it('can be finished one discovery a night', () => {
    const last = run(
      ...TO_THE_BRIDGE, 'follow woman',
      ...FIRST_LINE, 'up', 'close eyes',
      ...SECOND_LINE, 'close eyes',
      'north', 'north', 'read blue wish', 'take blue wish',
      'north', 'east', 'talk to ren', 'look at lantern', 'close eyes',
      'wave',
    );
    expect(ending(last)).toBe('goodbye');
    expect(last.state.loop).toBe(6);
  });

  it.each([
    ['chasing the woman', [...TO_THE_BRIDGE, 'follow woman']],
    ['crossing the bridge', [...TO_THE_BRIDGE, 'cross bridge']],
    ['going east from the bridge', [...TO_THE_BRIDGE, 'east']],
    ['forcing the door', ['north', 'west', 'force door']],
    ['taking the wish', ['north', 'north', 'take blue wish']],
    ['asking a third time', ['north', 'west', 'ask mrs ito about hana', 'ask her about hana', 'ask her about hana']],
  ])('starts the night again after %s', (_, commands) => {
    const { state, output } = run(...commands);
    expect(output[0]?.type).toBe('reset');
    expect(state).toMatchObject({ loop: 2, room: 'platform' });
    expect(run(...commands.slice(0, -1)).state.loop).toBe(1);
  });

  it('is safe at the bridge once the woman has come back', () => {
    expect(run(...TO_THE_BRIDGE, 'wait', 'follow woman', 'cross bridge', 'east').state.loop).toBe(1);
  });

  it.each([
    ['stranger', ['wave']],
    ['stranger', [...TO_THE_BRIDGE, 'follow woman', 'wave']],
    ['almost', [...SECOND_LINE, 'down', 'east', 'north', 'take blue wish', 'wave to hana']],
    ['goodbye', [...WHOLE_LETTER, 'close eyes', 'say goodbye to hana']],
  ])('ends with "%s"', (id, commands) => {
    expect(ending(run(...commands))).toBe(id);
  });

  it.each(['wave', 'wave at the train', 'wave to hana', 'wave goodbye', 'say goodbye'])('understands "%s"', (command) => {
    expect(ending(run(...WHOLE_LETTER, 'close eyes', command))).toBe('goodbye');
  });

  it('gives one action before the train leaves', () => {
    expect(run('look at train').text).toContain('The doors close.');
    expect(run('north').text).toContain('Behind you the train pulls out.');
    expect(ending(run('look at train', 'wave'))).toBeUndefined();
    // Asking what you carry, or for a hint, costs nothing.
    expect(ending(run('inventory', 'hint', 'help', 'wave'))).toBe('stranger');
  });

  it('clears the letter one line at a time, and keeps it clear', () => {
    const smudged = (...commands: string[]) =>
      run(...commands, 'read letter').text.split('\n').map((line) => line.includes('░')).slice(1, 5);
    expect(smudged('north')).toEqual([true, true, true, true]);
    expect(smudged(...FIRST_LINE)).toEqual([false, true, true, true]);
    expect(smudged(...SECOND_LINE)).toEqual([false, false, true, true]);
    expect(smudged(...THIRD_LINE)).toEqual([false, false, false, true]);
    expect(smudged(...WHOLE_LETTER)).toEqual([false, false, false, false]);
    expect(smudged(...WHOLE_LETTER, 'close eyes', 'north')).toEqual([false, false, false, false]);
  });

  it('never lets go of the letter', () => {
    const { state } = run('north', 'drop letter', 'give letter to people');
    expect(state.places['letter']).toBe('player');
  });

  it('keeps the lantern back until three lines are clear', () => {
    expect(run(...SECOND_LINE, 'down', 'east', 'east', 'talk to ren').state.places['painted_lantern']).toBe('nowhere');
    expect(run(...LANTERN).state.places['painted_lantern']).toBe('player');
  });

  it('takes any way of saying the name', () => {
    for (const command of ['say sparrow', 'I am Sparrow', "I'm Sparrow", 'say sparrow to mrs ito', 'ask mrs ito about sparrow']) {
      expect(run('north', 'west', command).state.facts['line_1'], command).toBe(true);
    }
  });

  it('changes the weather with each night, and clears it on the last', () => {
    const weather = (...commands: string[]) => run(...commands).state.mood?.weather;
    expect(weather()).toBe('blossom');
    expect(weather(...nights(1))).toBe('rain');
    expect(weather(...nights(2))).toBe('snow');
    expect(weather(...nights(3), 'north', 'west', 'east')).toBe('snow');
    expect(weather(...nights(3), ...WHOLE_LETTER)).toBe('snow');
    expect(weather(...nights(3), ...WHOLE_LETTER, 'close eyes')).toBe('blossom');
  });

  it('nudges a player who is stuck, without repeating itself', () => {
    const hint = (...commands: string[]) => run(...commands, 'hint').text;
    const hints = [
      hint(), hint(...nights(1)), hint(...TO_THE_BRIDGE, 'wait', 'talk to woman'), hint(...FIRST_LINE),
      hint(...SECOND_LINE), hint(...THIRD_LINE), hint(...LANTERN), hint(...WHOLE_LETTER),
    ];
    expect(new Set(hints).size).toBe(story.hints.length);
  });

  it('has no line that a player can never read', () => {
    const seen = new Set<string>();
    for (const route of EVERYTHING) {
      let { state, output } = begin(story);
      for (const command of [...route, '']) {
        for (const event of output) {
          if ('text' in event) seen.add(event.text);
          if (event.type === 'room') seen.add(event.description);
        }
        ({ state, output } = step(story, state, command));
      }
    }
    expect(allLines().filter((line) => !seen.has(line))).toEqual([]);
  });
});

/** Every line in the story, wherever it is. */
function allLines(): string[] {
  const found: string[] = [];
  const add = (text: Text | undefined) =>
    found.push(...(typeof text === 'string' ? [text] : (text ?? []).map((variant) => variant.text)));
  add(story.intro);
  add(story.loop?.opening);
  add(story.loop?.restart?.text);
  add(story.loop?.restart?.introduce);
  for (const room of Object.values(story.rooms)) {
    add(room.description);
    for (const exit of Object.values(room.exits)) add(exit?.blocked);
    for (const thing of Object.values(room.scenery)) add(thing.description);
    for (const thing of Object.values(room.scenery)) add(thing.read);
  }
  for (const item of Object.values(story.items)) add(item.description);
  for (const person of Object.values(story.characters)) {
    for (const text of [person.description, person.greeting, person.unknown]) add(text);
    for (const topic of Object.values(person.topics)) add(topic.reply);
  }
  for (const verb of Object.values(story.verbs)) add(verb.reply);
  for (const rule of story.rules) for (const effect of rule.do) [effect.say, effect.reset].forEach(add);
  for (const hint of story.hints) found.push(hint.text);
  for (const end of Object.values(story.endings)) add(end.text);
  return [...new Set(found)].filter((line) => line !== '');
}

const looks = (...names: string[]) => names.map((name) => `look at ${name}`);
const asks = (who: string, ...topics: string[]) => topics.map((topic) => `ask ${who} about ${topic}`);

/** Between them, these read the whole story. */
const EVERYTHING: string[][] = [
  ['hint', 'look at train', 'look', 'wave', 'board', ...looks('timetable', 'lamp', 'bench', 'rails', 'drum', 'petals', 'path')],
  ['board train'],
  ['call hana'],
  ['wave', 'close eyes', 'hint', 'look at train', 'north', 'look at people', 'south', 'close eyes', 'read note'],
  [...nights(3), ...TO_THE_BRIDGE, 'read tag', 'follow woman', ...TO_THE_BRIDGE],
  [
    'north', 'read letter', 'drop letter', 'follow boy', 'wave', 'call hana', 'talk to people', 'look at people', 'show letter to people',
    'ask people about fish', ...looks('lanterns', 'goldfish', 'boy', 'drum', 'tea house', 'workshop', 'tree'), 'say sparrow', 'lift goldfish', 'force workshop',
    'west', 'look at mrs ito', 'talk to mrs ito', ...asks('her', 'room', 'train', 'festival', 'weather', 'letter', 'fish', 'hana', 'hana'),
    ...looks('key', 'cup', 'counter', 'tea', 'tables', 'stairs'), 'up', 'knock', 'drink tea', 'take key', 'east', 'west', 'ask mrs ito about hana', 'north', 'north', 'south', 'west', 'drink tea', 'look at tea',
  ],
  [
    ...TO_THE_BRIDGE, 'look at woman', 'call hana', 'wait', 'talk to her', 'talk to her', ...asks('her', 'hana', 'coat', 'sparrow', 'letter', 'fish'),
    'follow her', 'east', 'call hana', ...looks('bridge', 'stream', 'hillside'), 'look', 'hint', 'west', 'east', 'west',
    ...looks('tree', 'wishes', 'poles'), 'read wish', 'take blue wish', 'look at train', ...TO_THE_BRIDGE, 'wait',
  ],
  ['north', 'east', 'west', 'west', 'force door', 'north', 'north', 'south', 'west', 'close eyes', 'north', 'east'],
  [
    'north', 'east', 'talk to ren', ...asks('ren', 'hana', 'lantern', 'letter', 'fish'), ...looks('ren', 'fish', 'frames', 'lantern'), 'take lantern', 'west', 'east', 'west', 'south',
    ...FIRST_LINE, 'hint', 'talk to mrs ito', 'ask her about hana', 'up', ...looks('desk', 'brushes', 'ribbon', 'window', 'bed', 'hook', 'stairs'), 'read receipt', 'read receipt', 'hint', 'down', 'up', 'down',
    'east', 'north', 'read blue wish', 'read blue wish', 'hint', 'south', 'east', 'talk to ren', 'hint', 'look at lantern', 'talk to ren', 'show letter to ren', 'hint', 'read letter',
    'west', 'west', 'show letter to mrs ito', 'east', ...TO_THE_BRIDGE.slice(1), 'wait', 'show letter to woman', 'close eyes', ...FIRST_LINE, 'close eyes', 'wave',
  ],
  [...SECOND_LINE, 'close eyes', 'hint'],
  [...SECOND_LINE, 'down', 'force door', 'east', 'north', 'take blue wish', 'wave'],
];
```

- [ ] **Step 3: Run them to check that they fail**

Run: `npm test -- last-blossom`
Expected: FAIL, because there is no such story.

- [ ] **Step 4: Write the story**

Where things are decided:

- **The letter** clears through four remembered facts: `line_1`, `line_2`, `line_3` and `letter_understood`.
- **The opening moment** is `train_here`. The two `turn` rules send the train away after the first action.
- **Order matters.** The first matching action rule wins, so the full goodbye comes before *Almost*, and *Almost* before *A Stranger's Wave*.
- **The weather** is set by rules rather than rooms, because it depends on the night.

`stories/the-last-blossom/story.json`:

```json
{
  "$schema": "../../schema/story.schema.json",
  "format": 1,
  "id": "the-last-blossom",
  "version": "1.0.0",
  "title": "The Last Blossom",
  "author": "James Plant",
  "intro": "Three days ago a letter came from your sister Hana. The rain had got to it before you did. Half the words are gone, but the ones that are left were enough to put you on a train.\n\nIt has taken all day. The mountains came up around the line at about four o'clock, and you haven't seen a town since.",
  "start": "platform",
  "mood": { "weather": "blossom", "palette": "dusk", "music": "still" },
  "facts": {
    "last_night": { "scope": "resets", "initial": false },
    "train_here": { "scope": "resets", "initial": true },
    "woman_here": { "scope": "resets", "initial": false },
    "key_hidden": { "scope": "resets", "initial": false },
    "times_asked": { "scope": "resets", "initial": 0 },
    "met_woman": { "scope": "remembered", "initial": false },
    "knows_name": { "scope": "remembered", "initial": false },
    "coats_known": { "scope": "remembered", "initial": false },
    "line_1": { "scope": "remembered", "initial": false },
    "line_2": { "scope": "remembered", "initial": false },
    "line_3": { "scope": "remembered", "initial": false },
    "letter_understood": { "scope": "remembered", "initial": false }
  },
  "rooms": {
    "platform": {
      "name": "Platform",
      "description": [
        {
          "when": { "facts": { "train_here": false } },
          "text": "The platform is empty. The rails shine for a little way under the lamp and then they don't. There's a bench, and a timetable in a frame. The path goes north to the lane."
        },
        {
          "when": { "remembers": "letter_understood" },
          "text": "Blossom again, coming straight down through the lamplight. The train stands behind you with its doors open. In the last carriage a woman in a grey coat is looking at her hands."
        },
        {
          "when": { "loop": { "min": 3 } },
          "text": "There's snow on the platform, in April. Up in the lane nobody seems to have noticed. The train stands behind you with its doors open, and the path climbs north."
        },
        {
          "when": { "loop": { "min": 2 } },
          "text": "The same lamp, and the same drum. But it's raining now, and the petals are stuck to the planks. The train stands behind you with its doors open. The path climbs north to the lane."
        },
        {
          "text": "The platform is a strip of planks under one lamp, pale with fallen petals. Behind you the train stands with its doors open, ticking as it cools. A path climbs north to a lane hung with paper lanterns. Someone up there is beating a drum, slowly, with all night to do it in."
        }
      ],
      "exits": { "north": { "to": "lane", "names": ["lane", "path"] } },
      "scenery": {
        "train": {
          "names": ["train", "carriage", "last carriage", "window", "woman", "grey coat"],
          "description": [
            {
              "when": { "remembers": "coats_known" },
              "text": "The last carriage. A grey coat, nothing special. You know how your sister sits when she's trying not to be seen."
            },
            {
              "when": { "loop": { "min": 2 } },
              "text": "You look straight at the last carriage this time. A woman in a grey coat, turning away. She was ready for you."
            },
            {
              "text": "Lit windows, most of them empty. In the last carriage there's a woman in a grey coat. She turns away from the glass just as you look up."
            }
          ],
          "when": { "facts": { "train_here": true } }
        },
        "timetable": {
          "names": ["timetable", "frame"],
          "description": "One line of it matters. The evening train arrives at 6.40 and leaves at 6.41. After that there's nothing until morning.",
          "read": "One line of it matters. The evening train arrives at 6.40 and leaves at 6.41. After that there's nothing until morning."
        },
        "lamp": { "names": ["lamp", "moths"], "description": "Moths have found it, whatever the weather." },
        "bench": {
          "names": ["bench", "seat"],
          "description": "A plain bench, facing the rails. Somebody has sat here lately: there's a clear patch in the petals.",
          "when": { "loop": { "max": 2 } }
        },
        "note": {
          "names": ["note", "piece of paper", "bench"],
          "description": "There's a note on the bench, held down with a stone. It's Hana's writing.\n\n\"You're stubborn. So am I.\"",
          "read": "There's a note on the bench, held down with a stone. It's Hana's writing.\n\n\"You're stubborn. So am I.\"",
          "when": { "loop": { "min": 3 } }
        },
        "rails": { "names": ["rails", "tracks"], "description": "They go on south without you." },
        "station_drum": {
          "names": ["drum"],
          "description": "You can't see it from here. It sounds like a big one, and a patient player."
        },
        "station_petals": {
          "names": ["petals", "planks"],
          "description": "Pink where the lamp reaches them, and grey where it doesn't."
        },
        "steps": { "names": ["steps", "worn path"], "description": "Worn steps, going up. It isn't far." }
      }
    },
    "lane": {
      "name": "The lane",
      "description": [
        {
          "when": { "seen": "this_loop" },
          "text": "The lane, still crowded. Tea house to the west, workshop to the east, the tree to the north, the station to the south."
        },
        {
          "when": { "seen": "earlier_loop" },
          "text": "The lane again. The boy with the goldfish is about to drop it. There. The tea house is west and the workshop is east. The great tree stands at the top of the lane, to the north, and the station is back down the path to the south."
        },
        {
          "text": "Paper lanterns hang in two long rows, and the whole village seems to be out walking under them. To the west a tea house has its door propped open. Across from it, to the east, a workshop glows orange. The lane runs north, uphill, to a blossom tree bigger than any of the houses."
        }
      ],
      "exits": {
        "north": { "to": "tree", "names": ["blossom tree", "tree", "hill"] },
        "east": { "to": "workshop", "names": ["workshop", "lantern workshop"] },
        "south": { "to": "platform", "names": ["station", "platform", "path"] },
        "west": { "to": "tea_house", "names": ["tea house"] }
      },
      "scenery": {
        "lanterns": {
          "names": ["lanterns", "paper lantern", "paper lanterns"],
          "description": "Fish, mostly, and flowers. The third one along flickers. It will go on doing that all night."
        },
        "goldfish": {
          "names": ["goldfish", "bag of water"],
          "description": "It's in a bag of water, going round. It has seen all this before too."
        },
        "boy": { "names": ["boy", "child"], "description": "About six. He's just been trusted with something alive." },
        "lane_drum": {
          "names": ["drum", "drummer"],
          "description": "A big drum on a cart, and a small man hitting it."
        },
        "tea_house_front": { "names": ["tea house"], "description": "Light, steam and an open door." },
        "workshop_front": { "names": ["workshop"], "description": "Every lantern in the lane came out of there." },
        "far_tree": {
          "names": ["great tree", "blossom tree"],
          "description": "It leans over the last of the houses like somebody reading over a shoulder."
        }
      }
    },
    "tea_house": {
      "name": "The tea house",
      "description": [
        {
          "when": { "seen": "this_loop" },
          "text": "The tea house, warm and full. Mrs Ito is behind the counter. The stairs go up, and the lane is east."
        },
        {
          "when": { "seen": "earlier_loop" },
          "text": "The same six tables, and the same cup. Mrs Ito sees you come in and starts drying it harder. The stairs are at the back, and the door to the lane is east."
        },
        {
          "text": "Six low tables, all of them taken. The room smells of roasted tea and wet wool. The name over the door is Ito, so the woman behind the counter must be Mrs Ito. She's drying a cup that's already dry, and there's a key on a nail beside her head. Stairs go up at the back. The door to the lane is east."
        }
      ],
      "exits": {
        "east": { "to": "lane", "names": ["lane"] },
        "up": {
          "to": "hanas_room",
          "names": ["upstairs", "stairs"],
          "when": { "has": "brass_key" },
          "blocked": "You climb the stairs and try the door. It's locked. You listen for a while, and it stays quiet in the particular way of an empty room."
        },
        "out": { "to": "lane" }
      },
      "scenery": {
        "key_on_nail": {
          "names": ["key", "nail", "label"],
          "description": "A small brass key on a nail. There's a paper label on it. The label says \"upstairs\", and under that, \"paid until tonight\".",
          "read": "A small brass key on a nail. There's a paper label on it. The label says \"upstairs\", and under that, \"paid until tonight\".",
          "when": { "facts": { "key_hidden": false }, "not": { "has": "brass_key" } }
        },
        "second_cup": {
          "names": ["second cup", "full cup", "tea"],
          "description": "Fresh tea, still steaming. Nobody is sitting there. When you look up, Mrs Ito says, \"I was asked to pour two.\"",
          "when": { "loop": { "min": 2 } }
        },
        "cup": { "names": ["cup"], "description": "White, plain, and by now the driest cup in the village." },
        "counter": { "names": ["counter"], "description": "Worn into a dip on her side of it." },
        "tea": {
          "names": ["tea", "roasted tea"],
          "description": "Roasted, and very hot. Everybody has some but you.",
          "when": { "loop": { "max": 1 } }
        },
        "tables": {
          "names": ["tables", "families", "table"],
          "description": "Families, mostly. They've gone quiet, the way people do when they're not listening."
        },
        "door": {
          "names": ["door", "stairs", "lock", "brass lock"],
          "description": "Eleven steps, and a door at the top with a brass lock."
        }
      }
    },
    "hanas_room": {
      "name": "Hana's room",
      "description": [
        {
          "when": { "not": { "seen": "never" } },
          "text": "The room is still empty, and still tidy. The desk is by the open window. The stairs go down."
        },
        {
          "text": "The bed is made and the window is open. There's a desk with a pot of brushes on it. There's nothing else of hers: no bag, no shoes, nothing on the hook behind the door. You can hear the lane from here, and beyond it, very small, the station. The stairs go down."
        }
      ],
      "exits": { "down": { "to": "tea_house", "names": ["stairs", "tea house"] }, "out": { "to": "tea_house" } },
      "scenery": {
        "desk": {
          "names": ["desk"],
          "description": "A pot of brushes, washed. A few curls of blue ribbon, cut short. A receipt, folded once."
        },
        "brushes": {
          "names": ["brushes", "pot of brushes", "brush", "pot"],
          "description": "There's yellow paint in the bristles of the smallest one. She was painting something with lights in it."
        },
        "ribbon": {
          "names": ["ribbon", "blue ribbon", "offcuts", "ribbons"],
          "description": "Offcuts, all the same blue. The long piece must have gone somewhere."
        },
        "receipt": {
          "names": ["receipt", "ticket"],
          "description": "One single, evening train. She's folded it very neatly."
        },
        "window": {
          "names": ["window"],
          "description": "From here she could see the platform. She could have watched you arrive."
        },
        "bed": {
          "names": ["bed"],
          "description": "Hana never made a bed in her life. She's made this one with corners."
        },
        "hook": {
          "names": ["hook", "wool", "thread"],
          "description": "Empty. There's a thread of red wool caught on it."
        },
        "stairs_down": { "names": ["stairs"], "description": "Eleven steps. The ninth one creaks." }
      }
    },
    "tree": {
      "name": "The blossom tree",
      "description": [
        {
          "when": { "seen": "this_loop" },
          "text": "The blossom tree. The lane is south, and the path to the water goes east."
        },
        {
          "when": { "seen": "earlier_loop" },
          "text": "The tree, and all its wishes. They turn over together when the wind comes, like a page. The lane is south, and the path to the water goes east."
        },
        {
          "text": "The tree is so old that its branches are propped up on poles. Hundreds of paper wishes hang from it on ribbons of every colour, turning over in the wind. The lane is back down the hill to the south. A narrow path goes east, towards the sound of water."
        }
      ],
      "exits": {
        "south": { "to": "lane", "names": ["lane", "hill"] },
        "east": { "to": "bridge", "names": ["water", "path", "bridge", "narrow path"] }
      },
      "scenery": {
        "blossom_tree": {
          "names": ["tree", "blossom tree", "branches", "blossom", "petals"],
          "description": "It must drop a thousand petals a minute. It doesn't seem to have any fewer."
        },
        "wishes": {
          "names": ["wishes", "wish", "ribbons", "paper wishes", "ribbon", "paper"],
          "description": "Red ribbons, green ones, white, gold, blue. You could be here all night, and in a way you are.",
          "read": "You turn one over. \"Let my knee get better.\" You try another. \"A better umbrella.\""
        },
        "blue_wish": {
          "names": ["blue wish", "blue ribbon"],
          "description": "\"One last night here, before somewhere new. And let it last until we've said goodbye properly.\""
        },
        "poles": {
          "names": ["poles"],
          "description": "Somebody has wrapped cloth round the top of each one, so that it won't rub."
        }
      }
    },
    "bridge": {
      "name": "The bridge",
      "description": [
        {
          "when": { "facts": { "woman_here": true } },
          "text": "The footbridge, and the noise of the stream. The woman in the red coat is leaning on the rail beside you. The way back is west."
        },
        {
          "when": { "not": { "seen": "never" } },
          "text": "The footbridge, and the noise of the stream. The woman in the red coat is ahead of you again, walking quickly. She has the same distance on you that she always has. The way back is west."
        },
        {
          "text": "The path ends at a footbridge over a fast, loud stream. On the far side there's only hillside, and it's dark. A woman in a red coat is crossing ahead of you, walking quickly. You gave Hana a coat that colour two winters ago. The way back is west."
        }
      ],
      "exits": { "west": { "to": "tree", "names": ["blossom tree", "tree", "path"] } },
      "scenery": {
        "footbridge": {
          "names": ["footbridge", "bridge", "planks"],
          "description": "Old planks and new ones. The new ones don't creak."
        },
        "stream": {
          "names": ["stream", "water", "petals"],
          "description": "Petals go under the bridge in a long raft and come out the other side in pieces."
        },
        "hillside": {
          "names": ["hillside", "far side", "hill"],
          "description": "Trees, then dark, then more mountain."
        },
        "tied_lantern": {
          "names": ["lantern on the rail", "tied lantern", "tag", "rail"],
          "description": "Someone has tied a lantern to the rail, low down, where you'd see it if you weren't running. There's a tag on it in Hana's writing.\n\n\"Slowly, this time.\"",
          "read": "Someone has tied a lantern to the rail, low down, where you'd see it if you weren't running. There's a tag on it in Hana's writing.\n\n\"Slowly, this time.\"",
          "when": { "loop": { "min": 4 } }
        }
      }
    },
    "workshop": {
      "name": "The lantern workshop",
      "description": [
        { "when": { "seen": "this_loop" }, "text": "Bare frames, wet paint, and Ren. The lane is west." },
        {
          "when": { "seen": "earlier_loop" },
          "text": "Ren is on the floor among the frames, starting the same fish. The lantern on the shelf is still under its cloth. The door to the lane is west."
        },
        {
          "text": "Lantern frames hang from every beam, bare ribs waiting for paper. The sign outside says Ren, and that must be him, sitting on the floor in the middle of them, painting a fish in three strokes. One finished lantern stands apart from the others, on a shelf, under a cloth. The door to the lane is west."
        }
      ],
      "exits": { "west": { "to": "lane", "names": ["lane", "door"] }, "out": { "to": "lane" } },
      "scenery": {
        "frames": {
          "names": ["frames", "lantern frames", "frame"],
          "description": "Give each of them an hour and some paper, and they'd be lanterns."
        },
        "fish": { "names": ["fish", "paint"], "description": "Three strokes, and it's swimming." },
        "covered_lantern": {
          "names": ["covered lantern", "lantern", "cloth", "shelf"],
          "description": "It's about the size of a loaf. There's a light on under the cloth.",
          "when": { "not": { "has": "painted_lantern" } }
        }
      }
    }
  },
  "items": {
    "letter": { "names": ["letter", "Hana's letter"], "description": "", "at": "player", "carry": false },
    "brass_key": {
      "names": ["brass key"],
      "description": "A small brass key on a nail. There's a paper label on it. The label says \"upstairs\", and under that, \"paid until tonight\".",
      "at": "nowhere"
    },
    "painted_lantern": {
      "names": ["painted lantern", "lantern"],
      "description": "Hana has painted a train, side on, with yellow windows. There's a small face in the last one. On the platform stands a very small figure with one arm straight up in the air. She's gone over the arm twice, to get it right.",
      "at": "nowhere"
    }
  },
  "characters": {
    "people": {
      "names": ["crowd", "people", "festival-goers", "villagers", "village", "man"],
      "description": [
        {
          "when": { "loop": { "min": 2 } },
          "text": "They're dressed for a warm spring night. Whatever is falling on you isn't falling on them."
        },
        {
          "text": "Everyone is dressed for a warm spring night. A few of them look at you, then find something else to look at."
        }
      ],
      "here": "",
      "at": "lane",
      "greeting": "\"Lovely dry evening,\" says a man with an umbrella.",
      "topics": {
        "hana": {
          "names": ["Hana", "sister", "letter"],
          "reply": "You ask three people. All three say no, and all three say it before you've finished her name."
        }
      },
      "unknown": "\"Couldn't say,\" says somebody, and somebody else agrees."
    },
    "woman": {
      "names": ["woman in the red coat", "woman", "stranger", "red coat"],
      "description": "From behind she could be anyone. She could be Hana.",
      "here": "",
      "at": "bridge",
      "topics": {
        "hana": {
          "names": ["Hana", "sister"],
          "reply": "\"I only met her this afternoon. She was easy to like. She talked about you a good deal, and never once said you were coming.\""
        },
        "coat": {
          "names": ["coat", "red coat", "her coat", "grey coat", "coats"],
          "reply": "\"We swapped. Mine was grey, nothing special. She said red was a hard colour to leave in.\""
        },
        "sparrow": {
          "names": ["Sparrow"],
          "reply": "\"It's what she called you. She said there's a person here who'd be listening for it.\""
        },
        "letter": {
          "names": ["letter"],
          "reply": [
            { "when": { "remembers": "letter_understood" }, "text": "\"There,\" she says. \"Now you have.\"" },
            {
              "text": "She reads it by the light of the water. \"Are you sure you've read this?\" she says, and gives it back."
            }
          ]
        }
      },
      "unknown": "\"I'm only wearing the coat,\" she says."
    },
    "mrs_ito": {
      "names": ["Mrs Ito", "woman", "innkeeper", "keeper", "lady", "apron"],
      "description": "Sixty or so, with her sleeves tied back. She has the look of someone who promised something and wishes she hadn't.",
      "here": "",
      "at": "tea_house",
      "greeting": [
        { "when": { "has": "brass_key" }, "text": "\"Go on up, Sparrow. Mind the ninth step.\"" },
        { "text": "\"Sit anywhere,\" she says. There isn't anywhere." }
      ],
      "topics": {
        "hana": {
          "names": ["Hana", "sister"],
          "reply": [
            {
              "when": { "has": "brass_key" },
              "text": "\"She'll be on her way by now,\" says Mrs Ito. \"I hope she is, anyway.\""
            },
            {
              "when": { "facts": { "times_asked": 0 } },
              "text": "\"Hana?\" She turns the cup over and dries the bottom of it. \"It's a common enough name.\""
            },
            {
              "text": "\"I've told you,\" she says. She hasn't. Her eyes go to the stairs, and then to the cup. \"Please don't ask me again.\""
            }
          ]
        },
        "room": {
          "names": ["room", "key", "stairs", "upstairs", "door", "brass key"],
          "reply": "\"That room's taken.\" She thinks about it. \"It was taken.\""
        },
        "train": {
          "names": ["train", "evening train", "station", "timetable"],
          "reply": "\"One in, one out. It's the same train.\""
        },
        "festival": {
          "names": ["festival", "blossom", "lanterns", "night"],
          "reply": "\"It's the last night. There's always someone who stays for the last night.\""
        },
        "weather": { "names": ["weather", "rain", "snow"], "reply": "\"Isn't it mild?\"" },
        "letter": {
          "names": ["letter"],
          "reply": [
            {
              "when": { "remembers": "letter_understood" },
              "text": "She reads it to the end this time. \"Well, then,\" she says. \"What are you doing in here?\""
            },
            {
              "text": "She reads it with her lips moving. \"The rain got to it,\" she says. \"It gets to everything, up here.\""
            }
          ]
        }
      },
      "unknown": "\"I just do the tea,\" she says."
    },
    "ren": {
      "names": ["Ren", "man", "lantern maker"],
      "description": "There's paint on his cuffs from several different years.",
      "here": "",
      "at": "workshop",
      "greeting": [
        {
          "when": { "has": "painted_lantern" },
          "text": "\"She'll have gone by now,\" Ren says. \"She always has. If you want the start of the night again, close your eyes. That's how I'd do it.\""
        },
        { "text": "\"If you want a fish, there's a wait,\" he says." }
      ],
      "topics": {
        "hana": {
          "names": ["Hana", "sister"],
          "reply": [
            {
              "when": { "has": "painted_lantern" },
              "text": "\"She'll have gone by now,\" Ren says. \"She always has. If you want the start of the night again, close your eyes. That's how I'd do it.\""
            },
            {
              "text": "\"She ordered one lantern and painted it herself. It's for someone who's stopped asking where she is.\""
            }
          ]
        },
        "lantern": {
          "names": ["lantern", "covered lantern", "cloth", "shelf"],
          "reply": "\"It's not ready. Well, it's ready.\" He looks at you. \"It's not ready.\""
        },
        "letter": {
          "names": ["letter"],
          "reply": [
            {
              "when": { "remembers": "letter_understood" },
              "text": "\"Good paper,\" he says. \"Good ink too, in the right light.\""
            },
            { "text": "\"Good paper,\" he says. \"Poor ink.\"" }
          ]
        }
      },
      "unknown": "Ren paints a fish. It seems to be his answer."
    }
  },
  "verbs": {
    "wave": {
      "words": [
        "wave",
        "wave at",
        "wave to",
        "wave to hana",
        "wave at hana",
        "wave goodbye",
        "wave goodbye to",
        "wave goodbye to hana",
        "say goodbye",
        "say goodbye to",
        "say goodbye to hana"
      ],
      "reply": [
        {
          "when": { "room": "platform" },
          "text": "You wave at the place where the train was. You're too late for it to mean anything."
        },
        { "text": "You wave. Nobody you know waves back." }
      ],
      "suggest": { "on": ["train"], "when": { "remembers": "letter_understood" } }
    },
    "board": {
      "words": ["board", "get on", "catch", "climb aboard", "get back on"],
      "reply": "There's no train here to board."
    },
    "call": {
      "words": [
        "call",
        "call out",
        "call to",
        "call hana",
        "call for hana",
        "shout",
        "shout to",
        "shout at",
        "shout hana",
        "shout for hana"
      ],
      "reply": [
        {
          "when": { "any": [{ "room": "lane" }, { "room": "tea_house" }, { "room": "workshop" }] },
          "text": "You call her name. A few people look round, and then look away."
        },
        { "text": "You call her name. Nobody answers." }
      ]
    },
    "follow": {
      "words": ["follow", "chase", "run after", "go after", "catch up with"],
      "object": "optional",
      "reply": "There's nobody here to follow.",
      "suggest": { "on": ["woman"], "when": { "facts": { "woman_here": false } } }
    },
    "cross": { "words": ["cross", "go across", "go over"], "reply": "There's nobody here to follow." },
    "force": {
      "words": ["force", "force open", "break", "break down", "break open", "kick", "kick down", "smash", "push"],
      "object": "required",
      "reply": "It isn't that sort of problem."
    },
    "knock": { "words": ["knock", "knock on", "knock at"], "reply": "It isn't that sort of problem." },
    "drink": { "words": ["drink", "sip", "taste"], "reply": "You aren't thirsty. You're only stalling." },
    "lift": {
      "words": ["lift", "uncover", "raise", "remove", "move"],
      "object": "required",
      "reply": "You leave it where it is."
    },
    "take": { "words": ["pull", "tear", "untie", "steal"] },
    "open": { "words": ["unlock"] },
    "say": { "words": ["i am", "i'm", "my name is", "it is", "it's", "call me"] }
  },
  "palettes": {
    "hearth": {
      "background": "#24160f",
      "text": "#fbeadb",
      "dim": "#b89c87",
      "accent": "#ffb36b",
      "particle": "#ff9d5c"
    }
  },
  "music": {
    "rainfall": { "scale": "dorian", "root": "A2", "tempo": 44, "density": 0.22, "brightness": 0.3 },
    "snowfall": { "scale": "pentatonic", "root": "G3", "tempo": 40, "density": 0.24, "brightness": 0.55 }
  },
  "rules": [
    {
      "when": {
        "room": "platform",
        "action": "wave",
        "facts": { "train_here": true },
        "remembers": "letter_understood"
      },
      "do": [{ "end": "goodbye" }]
    },
    {
      "when": { "room": "platform", "action": "wave", "facts": { "train_here": true }, "remembers": "line_2" },
      "do": [{ "end": "almost" }]
    },
    {
      "when": { "room": "platform", "action": "wave", "facts": { "train_here": true } },
      "do": [{ "end": "stranger" }]
    },
    {
      "when": { "any": [{ "action": "board" }, { "action": "open" }, { "action": "use" }], "target": "train" },
      "do": [{ "say": "You put your hand on the rail, and the doors shut in front of it." }]
    },
    {
      "when": { "action": "board", "room": "platform", "facts": { "train_here": true } },
      "do": [{ "say": "You put your hand on the rail, and the doors shut in front of it." }]
    },
    {
      "when": { "action": "call", "room": "platform", "facts": { "train_here": true } },
      "do": [
        { "say": "Your voice goes the length of the platform. Behind the last window, somebody holds very still." }
      ]
    },
    {
      "when": { "any": [{ "action": "examine" }, { "action": "read" }], "target": "letter" },
      "do": [
        {
          "say": "Hana's handwriting leans forward, the way it always has, as though it's late for something. The rain has taken the rest."
        },
        {
          "say": [
            { "when": { "remembers": "line_1" }, "text": "Please don't come to bring me home." },
            { "text": "Please ░░░░░ come ░░ bring me home." }
          ]
        },
        {
          "say": [
            {
              "when": { "remembers": "line_2" },
              "text": "When the lanterns are lit, I'll be leaving on the evening train."
            },
            { "text": "When the lanterns are lit, ░░░░ ░░ ░░░░░░░ on the evening train." }
          ]
        },
        {
          "say": [
            { "when": { "remembers": "line_3" }, "text": "I want one last night here before somewhere new." },
            { "text": "I want one ░░░░ night here ░░░░░░ ░░░░░░░░░ ░░░." }
          ]
        },
        {
          "say": [
            {
              "when": { "remembers": "letter_understood" },
              "text": "If you come anyway, don't follow me. Just wave."
            },
            { "text": "If you come ░░░░░░ ░░░░░ follow me. ░░░░ ░░░░." }
          ]
        }
      ]
    },
    {
      "when": { "action": "drop", "target": "letter" },
      "do": [{ "say": "You get as far as taking it out, then put it back in your pocket." }]
    },
    {
      "when": { "action": "give", "target": "letter" },
      "do": [{ "say": "You get as far as taking it out, then put it back in your pocket." }]
    },
    {
      "when": { "action": "show", "target": "letter", "with": "people" },
      "do": [
        { "say": "You ask three people. All three say no, and all three say it before you've finished her name." }
      ]
    },
    {
      "when": { "action": "show", "target": "letter", "with": "woman", "facts": { "woman_here": true } },
      "do": [
        {
          "say": [
            { "when": { "remembers": "letter_understood" }, "text": "\"There,\" she says. \"Now you have.\"" },
            {
              "text": "She reads it by the light of the water. \"Are you sure you've read this?\" she says, and gives it back."
            }
          ]
        }
      ]
    },
    {
      "when": { "action": "show", "target": "letter", "with": "mrs_ito" },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "letter_understood" },
              "text": "She reads it to the end this time. \"Well, then,\" she says. \"What are you doing in here?\""
            },
            {
              "text": "She reads it with her lips moving. \"The rain got to it,\" she says. \"It gets to everything, up here.\""
            }
          ]
        }
      ]
    },
    {
      "when": { "action": "show", "target": "letter", "with": "ren" },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "letter_understood" },
              "text": "\"Good paper,\" he says. \"Good ink too, in the right light.\""
            },
            { "text": "\"Good paper,\" he says. \"Poor ink.\"" }
          ]
        }
      ]
    },
    {
      "when": { "action": "wait", "room": "bridge", "facts": { "woman_here": false } },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "met_woman" },
              "text": "You stop. She slows, turns, and comes back. She isn't Hana. She never is."
            },
            {
              "text": "You stop. The woman takes six more steps and slows down, like someone who has been counting yours. Then she turns round and walks back to you.\n\nShe isn't Hana."
            }
          ]
        },
        { "set": { "woman_here": true, "met_woman": true } }
      ]
    },
    {
      "when": {
        "room": "bridge",
        "any": [{ "action": "follow" }, { "action": "cross" }, { "action": "go", "direction": "east" }],
        "facts": { "woman_here": false }
      },
      "do": [
        {
          "reset": "You run. The planks boom under you. The woman looks back, and she's frightened, and she isn't Hana.\n\nEvery lantern in the village goes out at once. In the dark, a long way down, a train whistles."
        }
      ]
    },
    {
      "when": { "room": "bridge", "action": "follow" },
      "do": [{ "say": "There's nobody to chase. She's right beside you." }]
    },
    {
      "when": { "room": "bridge", "any": [{ "action": "cross" }, { "action": "go", "direction": "east" }] },
      "do": [{ "say": "There's only hillside over there, and the dark. Everything you came for is on this side." }]
    },
    {
      "when": {
        "room": "bridge",
        "facts": { "woman_here": false },
        "any": [
          { "action": "talk" },
          { "action": "ask" },
          { "action": "call" },
          { "action": "say" },
          { "action": "show" },
          { "action": "give" },
          { "action": "wave" }
        ]
      },
      "do": [{ "say": "She's too far ahead, and the stream is louder than you are. If anything, she speeds up." }]
    },
    {
      "when": { "action": "talk", "target": "woman" },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "knows_name" },
              "text": "\"Go and get warm, Sparrow. Mrs Ito's is the place with the door open.\""
            },
            {
              "text": "\"You must be Sparrow,\" she says. \"She told me you'd run. I was to keep walking if you ran.\"\n\nNobody has called you Sparrow since you were small. Only Hana ever did."
            }
          ]
        },
        { "set": { "knows_name": true } }
      ]
    },
    {
      "when": { "action": "ask", "target": "woman", "topic": "coat" },
      "do": [{ "default": true }, { "set": { "coats_known": true } }]
    },
    {
      "when": { "action": "ask", "target": "woman", "topic": "sparrow" },
      "do": [{ "default": true }, { "set": { "knows_name": true } }]
    },
    {
      "when": {
        "room": "tea_house",
        "has": "brass_key",
        "any": [{ "action": "say" }, { "action": "ask", "target": "mrs_ito" }],
        "topic": "sparrow"
      },
      "do": [{ "say": "\"Go on up, Sparrow. Mind the ninth step.\"" }]
    },
    {
      "when": {
        "room": "tea_house",
        "not": { "has": "brass_key" },
        "any": [
          { "action": "say", "topic": "sparrow" },
          { "action": "ask", "topic": "sparrow" },
          { "action": "say", "topic": "i am sparrow" },
          { "action": "say", "topic": "i'm sparrow" },
          { "action": "say", "topic": "my name is sparrow" },
          { "action": "say", "topic": "it's sparrow" }
        ]
      },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "line_1" },
              "text": "Mrs Ito puts the cup down. \"Well,\" she says, \"that's that, then,\" and gives you the key."
            },
            {
              "text": "Mrs Ito puts the cup down. It's the first time you've seen her let go of it.\n\n\"She said if you used that name I could stop lying to you.\" She wipes her hands. \"She said you'd come to take her home. She said she'd go with you, too, because she always does. So she asked me to help her not go.\"\n\nShe puts the key in your hand. \"Top of the stairs. She won't mind now.\""
            }
          ]
        },
        {
          "say": [
            { "when": { "remembers": "line_1" }, "text": "" },
            {
              "text": "You take out the letter. \"Please\", then a smudge, then \"come\". You had never wondered what was under the smudge. It's just long enough for \"don't\"."
            }
          ]
        },
        { "give": "brass_key" },
        { "set": { "line_1": true } }
      ]
    },
    {
      "when": {
        "action": "ask",
        "target": "mrs_ito",
        "topic": "hana",
        "facts": { "times_asked": 2 },
        "not": { "has": "brass_key" }
      },
      "do": [
        {
          "reset": "\"Where is she?\" you say, too loudly. The cup breaks. Mrs Ito looks at the pieces, and then at you, and she's so sorry for you that you have to look away.\n\nWhen you look back the lanterns are out. A train whistles."
        }
      ]
    },
    {
      "when": { "action": "ask", "target": "mrs_ito", "topic": "hana", "not": { "has": "brass_key" } },
      "do": [{ "default": true }, { "add": { "times_asked": 1 } }]
    },
    {
      "when": { "action": "take", "target": "key_on_nail" },
      "do": [
        {
          "say": "Mrs Ito's hand gets there first. She takes the key off its nail, drops it into her apron pocket, and doesn't say anything."
        },
        { "set": { "key_hidden": true } }
      ]
    },
    {
      "when": { "action": "open", "target": "door" },
      "do": [
        {
          "say": [
            { "when": { "has": "brass_key" }, "text": "\"Go on up, Sparrow. Mind the ninth step.\"" },
            {
              "text": "You climb the stairs and try the door. It's locked. You listen for a while, and it stays quiet in the particular way of an empty room."
            }
          ]
        }
      ]
    },
    { "when": { "room": "tea_house", "action": "use", "target": "brass_key" }, "do": [{ "goto": "hanas_room" }] },
    {
      "when": { "action": "force", "target": "door", "not": { "has": "brass_key" } },
      "do": [
        {
          "reset": "You put your shoulder to it. On the second try the lock gives, and the sound goes through the tea house like a dropped tray. Everyone downstairs stops talking.\n\nThen the lights go, all of them, and there's only the dark and a train whistle."
        }
      ]
    },
    {
      "when": { "action": "knock", "room": "tea_house" },
      "do": [{ "say": "You knock. Nobody comes. Down at the counter the drying stops, and then starts again." }]
    },
    {
      "when": { "action": "drink", "room": "tea_house", "loop": { "min": 2 } },
      "do": [{ "say": "It's good tea. It isn't yours." }]
    },
    {
      "when": { "any": [{ "action": "examine" }, { "action": "read" }], "target": "receipt" },
      "do": [
        {
          "say": [
            { "when": { "remembers": "line_2" }, "text": "One single, evening train. She's folded it very neatly." },
            {
              "text": "One single, evening train, today's date. One way.\n\nThere's only one evening train. You were on it."
            }
          ]
        },
        {
          "say": [
            { "when": { "remembers": "line_2" }, "text": "" },
            {
              "text": "\"When the lanterns are lit.\" You'd taken that for an instruction. She wasn't telling you which train to catch. She was telling you which one she'd be on."
            }
          ]
        },
        { "set": { "line_2": true } }
      ]
    },
    {
      "when": { "any": [{ "action": "examine" }, { "action": "read" }], "target": "blue_wish" },
      "do": [
        {
          "say": [
            {
              "when": { "remembers": "line_3" },
              "text": "\"One last night here, before somewhere new. And let it last until we've said goodbye properly.\""
            },
            {
              "text": "There's only one ribbon in that blue. The paper on the end of it is in Hana's writing.\n\n\"One last night here, before somewhere new.\"\n\nYou turn it over. There's more on the back.\n\n\"And let it last until we've said goodbye properly.\""
            }
          ]
        },
        {
          "say": [
            { "when": { "remembers": "line_3" }, "text": "" },
            {
              "text": "\"One night here\", you'd read. As if she'd meant a hotel. The word the rain took was \"last\"."
            }
          ]
        },
        { "set": { "line_3": true } }
      ]
    },
    {
      "when": { "any": [{ "action": "take" }, { "action": "force" }, { "action": "lift" }], "target": "blue_wish" },
      "do": [
        {
          "reset": "The ribbon doesn't want to come. You pull, and it snaps, and all through the tree the other wishes stop turning.\n\nThe lanterns go out in a line, from the top of the lane to the bottom. A train whistles."
        }
      ]
    },
    {
      "when": {
        "any": [{ "action": "talk", "target": "ren" }, { "action": "ask", "target": "ren" }],
        "remembers": ["line_1", "line_2", "line_3"],
        "not": { "has": "painted_lantern" }
      },
      "do": [
        {
          "say": "Ren looks at you for some time. \"You know where she is,\" he says. It isn't a question. \"So you can have this.\"\n\nHe takes the cloth off the lantern and holds it out to you in both hands."
        },
        { "give": "painted_lantern" }
      ]
    },
    {
      "when": {
        "any": [{ "action": "take" }, { "action": "lift" }, { "action": "open" }],
        "target": "covered_lantern"
      },
      "do": [
        { "say": "Ren doesn't look up. He just lays his wet brush across the edge of the shelf, between you and it." }
      ]
    },
    {
      "when": { "any": [{ "action": "examine" }, { "action": "read" }], "target": "painted_lantern" },
      "do": [
        {
          "say": "Hana has painted a train, side on, with yellow windows. There's a small face in the last one. On the platform stands a very small figure with one arm straight up in the air. She's gone over the arm twice, to get it right."
        },
        {
          "say": [
            { "when": { "remembers": "letter_understood" }, "text": "" },
            {
              "text": "\"If you come. Follow me.\" That's what you'd read, and you'd followed her all the way up a mountain. You hold the letter against the lantern so that the light comes through, and there are the rest of the words.\n\n\"If you come anyway, don't follow me. Just wave.\""
            }
          ]
        },
        { "set": { "letter_understood": true } }
      ]
    },
    {
      "when": { "action": "say", "topic": "sparrow", "room": "bridge" },
      "do": [
        { "say": "\"It's what she called you. She said there's a person here who'd be listening for it.\"" },
        { "set": { "knows_name": true } }
      ]
    },
    {
      "when": { "action": "say", "topic": "sparrow" },
      "do": [{ "say": "You say the name. Nobody here was listening for it." }]
    },
    {
      "on": "turn",
      "when": { "room": "platform", "facts": { "train_here": true } },
      "do": [
        {
          "say": [
            {
              "when": {
                "any": [
                  { "action": "board" },
                  { "action": "open", "target": "train" },
                  { "action": "use", "target": "train" }
                ]
              },
              "text": "The train pulls out, and the last lit window slides past you and into the dark."
            },
            {
              "text": "The doors close. The train pulls out, and the last lit window slides past you and into the dark."
            }
          ]
        },
        { "set": { "train_here": false } }
      ]
    },
    {
      "on": "turn",
      "when": { "facts": { "train_here": true } },
      "do": [
        { "say": "Behind you the train pulls out. You hear it for longer than you'd expect." },
        { "set": { "train_here": false } }
      ]
    },
    {
      "on": "enter",
      "when": {
        "room": "platform",
        "loop": { "min": 3 },
        "not": { "any": [{ "seen": "this_loop" }, { "remembers": "letter_understood" }] }
      },
      "do": [{ "say": "There's a piece of paper on the bench." }]
    },
    {
      "on": "enter",
      "when": { "room": "tea_house", "loop": { "min": 2 }, "not": { "seen": "this_loop" } },
      "do": [{ "say": "There are two cups on the counter, and one of them is full." }]
    },
    {
      "on": "enter",
      "when": { "room": "bridge", "loop": { "min": 4 } },
      "do": [
        {
          "say": [
            { "when": { "loop": { "min": 5 } }, "text": "The lantern is still tied to the rail." },
            { "text": "There's a lantern tied to the rail. It wasn't there last time." }
          ]
        }
      ]
    },
    { "on": "loop_start", "when": { "remembers": "letter_understood" }, "do": [{ "set": { "last_night": true } }] },
    {
      "on": "enter",
      "when": { "any": [{ "room": "tea_house" }, { "room": "workshop" }, { "room": "hanas_room" }] },
      "do": [{ "mood": { "palette": "hearth", "intensity": 0.12 } }]
    },
    {
      "on": "enter",
      "when": {
        "any": [{ "room": "platform" }, { "room": "lane" }, { "room": "tree" }, { "room": "bridge" }],
        "facts": { "last_night": true }
      },
      "do": [{ "mood": { "weather": "blossom", "palette": "dusk", "music": "still", "intensity": 0.5 } }]
    },
    {
      "on": "enter",
      "when": {
        "any": [{ "room": "platform" }, { "room": "lane" }, { "room": "tree" }, { "room": "bridge" }],
        "loop": { "max": 1 }
      },
      "do": [{ "mood": { "weather": "blossom", "palette": "dusk", "music": "still", "intensity": 0.5 } }]
    },
    {
      "on": "enter",
      "when": {
        "any": [{ "room": "platform" }, { "room": "lane" }, { "room": "tree" }, { "room": "bridge" }],
        "loop": { "min": 2, "max": 2 },
        "facts": { "last_night": false }
      },
      "do": [{ "mood": { "weather": "rain", "palette": "rain", "music": "rainfall", "intensity": 0.5 } }]
    },
    {
      "on": "enter",
      "when": {
        "any": [{ "room": "platform" }, { "room": "lane" }, { "room": "tree" }, { "room": "bridge" }],
        "loop": { "min": 3 },
        "facts": { "last_night": false }
      },
      "do": [{ "mood": { "weather": "snow", "palette": "frost", "music": "snowfall", "intensity": 0.5 } }]
    }
  ],
  "hints": [
    {
      "when": { "remembers": "letter_understood" },
      "text": "You know what she asked for. You have one moment to do it in, and it comes at the very start."
    },
    { "when": { "has": "painted_lantern" }, "text": "Look closely at what she painted." },
    {
      "when": { "remembers": ["line_1", "line_2", "line_3"] },
      "text": "Ren was keeping something for a person who had stopped asking."
    },
    {
      "when": { "remembers": ["line_1", "line_2"] },
      "text": "There was blue ribbon on her desk. Where did the rest of it go?"
    },
    {
      "when": { "remembers": "line_1" },
      "text": "Mrs Ito has given you a key. In a new night, you may need to say the name again."
    },
    {
      "when": { "remembers": "knows_name" },
      "text": "Someone in the village is listening for that name. Try saying it aloud."
    },
    {
      "when": { "any": [{ "remembers": "met_woman" }, { "loop": { "min": 2 } }] },
      "text": "Running after people hasn't helped. What if you waited?"
    },
    { "text": "The lane goes up to the tree, and a path beyond it leads to the water." }
  ],
  "endings": {
    "goodbye": {
      "title": "Goodbye",
      "text": "You don't go up to the lane. You turn round, and you put your arm straight up in the air.\n\nFor a moment nothing happens. Then, in the last carriage, Hana looks up.\n\nShe looks at you for a long time. You can see her waiting for you to call out, or run, or ask. You keep your arm where it is.\n\nShe laughs. You can't hear it, but you know what it sounds like. She puts one hand flat on the glass, and then she waves back, with her whole arm, like somebody signalling a ship.\n\nThe doors close. The train pulls out, and you wave until the last window is too small to wave at.\n\nUp in the lane the drum has changed its beat. The lanterns are burning down, one after another, the way they're supposed to. You go up to see if Mrs Ito has any tea left.\n\nThere's a train in the morning."
    },
    "almost": {
      "title": "Almost",
      "text": "You wave. In the last carriage, Hana looks up. She lifts a hand, but not very far. She's waiting for you to call her back.\n\nYou open your mouth. The doors close.\n\nShe was so nearly sure of you.",
      "final": false
    },
    "stranger": {
      "title": "A Stranger's Wave",
      "text": "You wave at the train. You couldn't say why. It seems a pity for it to leave with nobody waving.\n\nIn the last carriage a woman in a grey coat puts her hand to the glass, and then to her mouth.\n\nThe train takes her away. You'll wonder about her, now and then, for years.",
      "final": false
    }
  },
  "loop": {
    "opening": [
      {
        "when": { "remembers": "letter_understood" },
        "text": "You step down from the evening train. This time you don't look at the village."
      },
      {
        "when": { "loop": { "min": 4 } },
        "text": "You step down from the evening train. Your foot knows how far down the platform is."
      },
      {
        "when": { "loop": { "min": 3 } },
        "text": "You step down from the evening train. The letter is in your pocket. The drum starts up in the village, on the same beat as last time."
      },
      {
        "when": { "loop": { "min": 2 } },
        "text": "You step down from the evening train with the letter in your pocket. You have done this before."
      },
      { "text": "You step down from the evening train with the letter in your pocket." }
    ],
    "restart": {
      "words": ["close eyes", "close my eyes", "shut eyes", "restart"],
      "when": { "any": [{ "loop": { "min": 2 } }, { "remembers": "letter_understood" }] },
      "introduce": "When you shut your eyes you can still feel the step of the train under your foot. You could CLOSE EYES at any time, and begin the night again.",
      "text": "You close your eyes. The drum stops. A train whistles, quite near."
    }
  }
}
```

- [ ] **Step 5: Validate it**

Run: `npm run validate -- stories/the-last-blossom/story.json`
Expected: `OK: 0 errors, 0 warnings.`

- [ ] **Step 6: Run all the tests and the type check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

- [ ] **Step 7: Commit**

```bash
git add docs/story/the-last-blossom.md stories/the-last-blossom/story.json tests/last-blossom.test.ts
git commit -m "Add The Last Blossom" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: Open with it

**Files:**
- Modify: `src/main.ts`, `e2e/page.ts`, `e2e/game.spec.ts`, `e2e/fade.spec.ts`
- Create: `e2e/last-blossom.spec.ts`

- [ ] **Step 1: Point the existing browser tests at the tiny story**

They now open it through the file button. After a reload it has to be opened again, because the game only remembers progress, not other people's files.

```diff
--- a/e2e/page.ts
+++ b/e2e/page.ts
@@ -28,8 +28,15 @@
 /** The passage on show, once it has finished fading in. */
 export const latest = (page: Page) => page.locator('.passage:last-child:not([aria-hidden])');
 
+/** Most tests play the tiny story, so the words of the real one can change freely. */
+export async function openTiny(page: Page): Promise<void> {
+  await page.goto('/');
+  await page.locator('#story-file').setInputFiles('stories/tiny/story.json');
+  await expect(page.getByRole('heading', { name: 'The Last Ferry' })).toBeVisible();
+}
+
 export async function begin(page: Page): Promise<void> {
-  await page.goto('/');
+  await openTiny(page);
   await page.getByRole('button', { name: 'Begin' }).click();
   await expect(latest(page)).toContainText('Wet boards');
 }
--- a/e2e/game.spec.ts
+++ b/e2e/game.spec.ts
@@ -1,6 +1,6 @@
 import AxeBuilder from '@axe-core/playwright';
 import { zipSync } from 'fflate';
-import { begin, expect, latest, openStory, prompt, test, type } from './page.ts';
+import { begin, expect, latest, openStory, openTiny, prompt, test, type } from './page.ts';
 
 test('plays to the end by typing', async ({ page }) => {
   await begin(page);
@@ -13,7 +13,7 @@
 test('picks up where it left off after a reload', async ({ page }) => {
   await begin(page);
   await type(page, 'north', 'take paper lantern');
-  await page.reload();
+  await openTiny(page);
   await page.getByRole('button', { name: 'Continue' }).click();
   await expect(page.locator('.past')).toContainText('You take the paper lantern.');
   await expect(latest(page)).toContainText('One room, one fire.');
@@ -81,6 +81,8 @@
   // A long passage shows its beginning. After a short one, the prompt is in view.
   await type(page, 'north');
   await expect(latest(page).getByRole('heading', { name: 'Cottage' })).toBeInViewport();
+  const menu = (await page.locator('.corner').boundingBox())!;
+  await expect.poll(async () => (await latest(page).boundingBox())!.y).toBeGreaterThanOrEqual(menu.y + menu.height);
   await type(page, 'inventory');
   await expect(prompt(page)).toBeInViewport();
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
@@ -121,7 +123,7 @@
     await openStory(page, 'broken.json', { ...story, start: 'hal' });
     await expect(page.getByRole('alert')).toContainText('there is no room called "hal". Did you mean "hall"?');
     await page.getByRole('button', { name: 'Begin' }).click();
-    await expect(latest(page)).toContainText('Wet boards');
+    await expect(latest(page)).toContainText('The platform');
   });
 
   test('cannot add anything but text to the page', async ({ page }) => {
--- a/e2e/fade.spec.ts
+++ b/e2e/fade.spec.ts
@@ -1,16 +1,16 @@
-import { expect, latest, prompt, test } from './page.ts';
+import { expect, latest, openTiny, prompt, test } from './page.ts';
 
 test.use({ fade: true });
 
 test('finishes by itself', async ({ page }) => {
-  await page.goto('/');
+  await openTiny(page);
   await page.getByRole('button', { name: 'Begin' }).click();
   await expect(page.locator('.letter').first()).toBeAttached();
   await expect(latest(page)).toContainText('Wet boards', { timeout: 10_000 });
 });
 
 test('is completed by any key, and the letter is kept', async ({ page }) => {
-  await page.goto('/');
+  await openTiny(page);
   await page.getByRole('button', { name: 'Begin' }).click();
   await expect(page.locator('.letter').first()).toBeAttached();
   await prompt(page).blur();
@@ -20,7 +20,7 @@
 });
 
 test('does not make screen readers wait', async ({ page }) => {
-  await page.goto('/');
+  await openTiny(page);
   await page.getByRole('button', { name: 'Begin' }).click();
   await expect(page.locator('[aria-live]')).toContainText('A cottage stands to the north.');
   await expect(page.locator('.letter').first()).toBeAttached();
@@ -28,7 +28,7 @@
 
 test('is off, along with the weather, when the device asks for less motion', async ({ page }) => {
   await page.emulateMedia({ reducedMotion: 'reduce' });
-  await page.goto('/');
+  await openTiny(page);
   await page.getByRole('button', { name: 'Begin' }).click();
   await expect(latest(page)).toContainText('Wet boards');
   await expect(page.locator('.letter')).toHaveCount(0);
```

- [ ] **Step 2: Write the failing tests**

`e2e/last-blossom.spec.ts`:

```ts
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, latest, test, type } from './page.ts';

async function arrive(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The Last Blossom' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Three days ago');
}

test('is the story you start with, and plays to the end', async ({ page, isMobile }) => {
  await arrive(page);
  await type(page, 'north', 'north', 'east', 'wait', 'talk to woman', 'west', 'south', 'west', 'say sparrow');
  await type(page, 'up', 'read receipt', 'down', 'east', 'north', 'read blue wish', 'south', 'east', 'talk to ren', 'look at lantern');
  await type(page, 'close eyes');
  if (isMobile) {
    await latest(page).getByRole('button', { name: 'train', exact: true }).last().click();
    await page.getByRole('button', { name: 'Wave' }).click();
  } else {
    await type(page, 'wave');
  }
  await expect(latest(page).getByRole('heading', { name: 'Goodbye' })).toBeVisible();
  await expect(latest(page)).toContainText("There's a train in the morning.");
});

test('reads the smudges on the letter aloud', async ({ page }) => {
  await arrive(page);
  await type(page, 'read letter');
  await expect(page.locator('[aria-live]')).toContainText('Please smudged come smudged bring me home.');
  await expect(latest(page).getByRole('img', { name: 'smudged' })).toHaveCount(7);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
```

- [ ] **Step 3: Run them to check that they fail**

Run: `npm run test:browser -- last-blossom`
Expected: FAIL, because the game still opens with The Last Ferry.

- [ ] **Step 4: Change the story the game opens with**

```diff
--- a/src/main.ts
+++ b/src/main.ts
@@ -1,7 +1,7 @@
 import './no-eval.ts';
 import '@fontsource/jersey-10/latin-400.css';
 import '@fontsource/vt323/latin-400.css';
-import storyUrl from '../stories/tiny/story.json?url';
+import storyUrl from '../stories/the-last-blossom/story.json?url';
 import { createAtmosphere } from './atmosphere/index.ts';
 import { loadStory } from './engine/index.ts';
 import type { Problem, Story } from './engine/index.ts';
```

- [ ] **Step 5: Run every check**

Run: `npm test && npm run typecheck`
Expected: PASS, with no type errors.

Run: `npm run test:browser`
Expected: PASS, with one test skipped (sound, on the phone).

- [ ] **Step 6: Commit**

```bash
git add src/main.ts e2e
git commit -m "Open with The Last Blossom" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

## Checks that need a person

- Play it through without looking at the draft. Is it clear, by the second night, that something other than chasing is needed?
- Listen to the rain and snow music. Both are new, and nobody has heard them yet.
- Read section 16 of the draft, and change any line that doesn't sound right.
- Try it on a real phone, and with VoiceOver: the smudges should be read as "smudged".
