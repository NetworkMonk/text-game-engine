# For Authors (Phase 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give people what they need to write their own stories: a small example story, a guide that builds it piece by piece, and a README that introduces the whole project.

**Architecture:** The example, *The Moonflower*, is an ordinary story file with no time loop. The guide quotes it, and a test checks every quote against the real file, so the two can't drift apart. The title screen gains a way to choose between the stories that come with the game. The README's pictures are taken from the running game by a script.

**Tech Stack:** Unchanged: TypeScript 7, Zod 4, Vite 8, Vitest 5, Playwright with axe.

**Spec:** `docs/superpowers/specs/2026-12-23-text-game-engine-design.md`, sections 3, 4 and 11.

---

## Before you start

- All code and text here has been run together as a prototype, on desktop and phone sizes. If something fails after you copy a step exactly, suspect a copying mistake before you change the code.
- Changes to existing files are shown as patches. To apply one, save it to a file and run `git apply <file>`, or make the edits by hand.
- The guide and README contain code blocks of their own, so they are shown here inside longer fences (`````` ````` ``````). Copy only what is between them.
- Browser tests use a running `npm run dev` if there is one. Check that it's serving this project, or stop it first. Keep a laptop open while they run.
- Don't run `npm run build`. James runs builds.

## Choices that differ from the spec

- **The example story has no comments inside it.** The spec asks for a "commented example story", but JSON doesn't allow comments. The guide explains the file instead, extract by extract.
- **The title screen offers both stories.** Section 4 of the spec says players can pick a built-in story. With only one, there was nothing to pick. This also gives people a way back to The Last Blossom after opening a file of their own.
- **`WAVE` is no longer read as a typo for `SAVE`.** Stories without a `wave` verb used to answer it with "Your progress is saved as you play."
- **The README has no "play it now" link and no licence.** The game isn't hosted anywhere yet, and the licence is James's decision.

## Files

| File | Responsibility | Task |
|---|---|---|
| `src/engine/vocabulary.ts` | Leaves `WAVE` alone | 1 |
| `stories/the-moonflower/story.json` | The example story | 1 |
| `tests/moonflower.test.ts` | Both endings, every step, hints, and playing by tap | 1 |
| `src/main.ts`, `src/ui/title.ts`, `src/ui/style.css` | Choosing a story on the title screen | 2 |
| `docs/writing-stories.md` | The author guide | 3 |
| `tools/screenshots.ts`, `docs/images/` | The README's pictures | 3 |
| `README.md` | The front door | 3 |
| `tests/guide.test.ts` | Checks the guide's examples, coverage, links and commands | 3 |

---

### Task 1: The Moonflower

A five-minute story that uses each everyday feature once: a locked exit, a character with topics, verbs of its own, facts, a countdown, a change of mood, hints and two endings.

**Files:**
- Modify: `src/engine/vocabulary.ts`
- Create: `stories/the-moonflower/story.json`
- Test: `tests/world.test.ts`, `tests/moonflower.test.ts`

- [ ] **Step 1: Create a branch**

```bash
git switch -c for-authors
```

- [ ] **Step 2: Write the failing test for `WAVE`**

```diff
--- a/tests/world.test.ts
+++ b/tests/world.test.ts
@@ -26,6 +26,10 @@
   },
 };
 const story = makeStory(base);
+
+it('does not take a wave for "save"', () => {
+  expect(play(makeStory(), 'wave').text).toMatch(/don't know how to "wave"/);
+});
 
 describe('built-in actions', () => {
   it('opens with the room and what is in it', () => {
```

- [ ] **Step 3: Check that it fails**

Run: `npx vitest run tests/world.test.ts`
Expected: FAIL. The game answers "(Reading that as "save".)".

- [ ] **Step 4: Leave `wave` alone**

```diff
--- a/src/engine/vocabulary.ts
+++ b/src/engine/vocabulary.ts
@@ -64,7 +64,7 @@
 /** Real verbs the engine lacks. Never "corrected" into another verb: "lock door" is not "look door". */
 export const NEVER_CORRECT = new Set([
   'lock', 'unlock', 'pull', 'push', 'kick', 'hit', 'jump', 'sing', 'sit', 'stand', 'eat', 'drink', 'call',
-  'shout', 'climb', 'kiss', 'hug', 'love', 'cook', 'book', 'turn', 'quit', 'exit', 'leave', 'send', 'sell',
+  'shout', 'climb', 'kiss', 'hug', 'love', 'cook', 'book', 'turn', 'quit', 'exit', 'leave', 'send', 'sell', 'wave',
 ]);
 
 export const DIRECTION_WORDS: Record<string, Direction> = {
```

- [ ] **Step 5: Check that it passes**

Run: `npx vitest run tests/world.test.ts`
Expected: PASS.

- [ ] **Step 6: Write the story's tests**

`tests/moonflower.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadStory } from '../src/engine/loader.ts';
import { exitTargets, suggestionsFor } from '../src/engine/suggestions.ts';
import { lines } from './helpers.ts';
import { play } from './play.ts';

const loaded = loadStory(readFileSync(new URL('../stories/the-moonflower/story.json', import.meta.url)));
if (!loaded.ok) throw new Error(lines(loaded.problems).join('\n'));
const { story } = loaded;

const IN_THE_SHED = ['lift flowerpot', 'east'];
const CARRYING = [...IN_THE_SHED, 'take matchbox', 'take watering can', 'west'];
const WARM = [...CARRYING, 'north', 'light stove'];
const WATERED = [...WARM, 'water moonflower'];

const run = (...commands: string[]) => play(story, ...commands);
const palette = (...commands: string[]) => run(...commands).state.mood?.palette;

describe('The Moonflower', () => {
  it('loads with nothing to report', () => {
    expect(loaded.warnings).toEqual([]);
  });

  it('ends in bloom for a player who waits alone', () => {
    expect(run(...WATERED, 'wait', 'wait', 'wait').state.ended).toBeNull();
    expect(run(...WATERED, 'wait', 'wait', 'wait', 'wait').state.ended).toEqual({ ending: 'in_bloom', final: true });
  });

  it('ends in good company for a player who asks Mr Finch in', () => {
    const { state } = run(...WATERED, 'south', 'invite mr finch', 'north', 'wait', 'wait', 'wait');
    expect(state.ended).toEqual({ ending: 'good_company', final: true });
  });

  it('keeps the shed locked until the key is found', () => {
    expect(run('east').text).toMatch(/too dull to steal/);
    expect(run('lift flowerpot', 'use key').state.room).toBe('shed');
  });

  it('wants warmth, then water, then company', () => {
    expect(run('north', 'light stove').text).toBe('You have nothing to light it with.');
    expect(run('north', 'water moonflower').text).toBe('You have nothing to water it with.');
    expect(run(...CARRYING, 'north', 'water moonflower').text).toMatch(/nothing comes out/);
    expect(run('invite mr finch').text).toMatch(/Get the stove going/);
  });

  it('lets matches and the can be used by name', () => {
    expect(run(...CARRYING, 'north', 'use matches', 'use can').state.facts).toMatchObject({ stove_lit: true, watered: true });
  });

  it('is warm only where the stove is', () => {
    expect(palette(...CARRYING, 'north')).toBe('frost');
    expect(palette(...WARM)).toBe('stove_glow');
    expect(palette(...WARM, 'south')).toBe('frost');
    expect(palette(...WARM, 'south', 'north')).toBe('stove_glow');
  });

  it('gives a hint for every step', () => {
    const steps = [[], IN_THE_SHED, CARRYING, WARM, WATERED];
    expect(new Set(steps.map((step) => run(...step, 'hint').text)).size).toBe(5);
  });

  it('can be finished by tapping', () => {
    const taps: [string, string][] = [
      ['flowerpot', 'Lift'], ['east', ''], ['matchbox', 'Take'], ['watering_can', 'Take'], ['west', ''], ['north', ''],
      ['stove', 'Light'], ['south', ''], ['finch', 'Invite'], ['north', ''], ['moonflower', 'Water'],
    ];
    const typed: string[] = [];
    for (const [id, label] of taps) {
      const { state } = run(...typed);
      const input = label
        ? suggestionsFor(story, state, id).find((offer) => offer.label === label)?.input
        : exitTargets(story, state).find((exit) => exit.direction === id)?.direction;
      expect(input, `${id} ${label}`).toBeDefined();
      typed.push(input!);
    }
    expect(run(...typed, 'wait', 'wait', 'wait', 'wait').state.ended?.ending).toBe('good_company');
  });
});
```

- [ ] **Step 7: Check that they fail**

Run: `npx vitest run tests/moonflower.test.ts`
Expected: FAIL, because there is no story file yet.

- [ ] **Step 8: Write the story**

`stories/the-moonflower/story.json`:

```json
{
  "$schema": "../../schema/story.schema.json",
  "format": 1,
  "id": "the-moonflower",
  "version": "1.0.0",
  "title": "The Moonflower",
  "author": "Text Game Engine",
  "intro": "Your grandmother's moonflower opens on one night of the year. She never once let it open alone.\n\nThis is the night, and the house is yours now.",
  "start": "path",
  "mood": { "weather": "snow", "intensity": 0.4, "palette": "frost", "music": "night_garden" },
  "facts": {
    "pot_lifted": { "scope": "resets", "initial": false },
    "stove_lit": { "scope": "resets", "initial": false },
    "watered": { "scope": "resets", "initial": false },
    "finch_inside": { "scope": "resets", "initial": false },
    "turns_waited": { "scope": "resets", "initial": 0 }
  },
  "rooms": {
    "path": {
      "name": "Garden Path",
      "description": [
        { "when": { "seen": "this_loop" }, "text": "The garden path. Your footprints go everywhere you've been, and a few places you only thought about." },
        { "text": "Snow has filled the garden path to its edges. The glasshouse stands dark to the north. To the east, a potting shed leans on the wall, with a flowerpot upside down on its step." }
      ],
      "exits": {
        "north": { "to": "glasshouse", "names": ["glasshouse"] },
        "east": {
          "to": "shed",
          "names": ["potting shed"],
          "when": { "has": "shed_key" },
          "blocked": "The shed is locked. Your grandmother always hid the key under something too dull to steal."
        }
      },
      "scenery": {
        "flowerpot": {
          "names": ["flowerpot", "pot"],
          "adjectives": ["upturned"],
          "description": [
            { "when": { "facts": { "pot_lifted": true } }, "text": "An ordinary flowerpot, out of secrets." },
            { "text": "It's frozen to the step, but not very firmly. You could lift it." }
          ]
        },
        "footprints": {
          "names": ["footprints", "snow"],
          "description": "Yours, and one line of very small ones that belongs to a cat."
        }
      }
    },
    "shed": {
      "name": "Potting Shed",
      "description": "Twine, cobwebs, and the smell of last summer. A packet of seeds is pinned to the wall above the workbench.",
      "exits": { "west": { "to": "path", "names": ["garden path"] } },
      "scenery": {
        "workbench": {
          "names": ["workbench", "bench"],
          "description": "Forty years of knife marks, and one ring left by a teacup."
        },
        "seed_packet": {
          "names": ["seed packet", "packet of seeds", "packet", "seeds"],
          "description": "The packet is empty. She kept it for what she'd written on the back.",
          "read": "\"Moonflower. Needs warmth, then water, then company.\""
        }
      },
      "mood": { "weather": "none" }
    },
    "glasshouse": {
      "name": "Glasshouse",
      "description": [
        { "when": { "facts": { "stove_lit": true } }, "text": "The panes have misted over, and the glasshouse has shrunk to a stove, a wicker chair and the moonflower." },
        { "text": "It's colder in here than outside. Black leaves, a wicker chair, a little iron stove with nothing in its belly but kindling. In the middle, in the best pot, stands the moonflower." }
      ],
      "exits": { "south": { "to": "path", "names": ["garden path"] } },
      "scenery": {
        "stove": {
          "names": ["stove", "fire", "kindling"],
          "adjectives": ["little", "iron"],
          "description": [
            { "when": { "facts": { "stove_lit": true } }, "text": "It ticks as it warms, like something counting." },
            { "text": "The kindling is laid and ready. She must have done it in the autumn." }
          ]
        },
        "chair": {
          "names": ["wicker chair", "chair"],
          "description": "It has kept her shape."
        },
        "moonflower": {
          "names": ["moonflower", "flower", "bud"],
          "description": [
            { "when": { "facts": { "watered": true } }, "text": "The bud is looser than it was. You can see a line of white." },
            { "when": { "facts": { "stove_lit": true } }, "text": "The leaves have lifted a little. The soil is dry as biscuit." },
            { "text": "One long green bud, shut tight against the cold." }
          ]
        }
      },
      "mood": { "weather": "none" }
    }
  },
  "items": {
    "shed_key": {
      "names": ["shed key", "key"],
      "description": "Small, and so cold that it sticks to your fingers.",
      "at": "nowhere"
    },
    "matchbox": {
      "names": ["matchbox", "matches", "box of matches"],
      "description": [
        { "when": { "facts": { "stove_lit": true } }, "text": "One match left." },
        { "text": "Three matches left." }
      ],
      "here": "A matchbox sits on the workbench.",
      "at": "shed"
    },
    "watering_can": {
      "names": ["watering can", "can"],
      "description": [
        { "when": { "facts": { "stove_lit": true } }, "text": "The ice inside is coming loose from the sides." },
        { "text": "Full to the brim, and frozen solid." }
      ],
      "here": "A watering can stands by the door.",
      "at": "shed"
    }
  },
  "characters": {
    "finch": {
      "names": ["Mr Finch", "neighbour"],
      "description": "Next door's Mr Finch, in two scarves. He has never needed a reason to be outside.",
      "here": [
        { "when": { "room": "glasshouse" }, "text": "Mr Finch has taken the wicker chair and is pretending not to watch the flower." },
        { "text": "Mr Finch is sweeping his side of the wall, which is already swept." }
      ],
      "at": "path",
      "greeting": [
        { "when": { "room": "glasshouse" }, "text": "\"Shh,\" he says, and then, \"sorry. Habit. She always shushed me.\"" },
        { "text": "\"Tonight, is it?\" He looks at the glasshouse, not at you. \"She used to ask me in for it.\"" }
      ],
      "topics": {
        "grandmother": {
          "names": ["grandmother", "gran", "her"],
          "reply": "\"She talked to that plant more than she talked to me. I didn't mind. I could hear it all over the wall.\""
        },
        "moonflower": {
          "names": ["moonflower", "flower"],
          "reply": "\"It wants what anyone wants in January. She wrote it down somewhere. In the shed, I think.\""
        },
        "key": {
          "names": ["key", "shed key", "shed"],
          "reply": "\"I couldn't possibly say.\" He looks at the flowerpot for quite a long time."
        }
      },
      "unknown": "Mr Finch thinks about it, and sweeps a bit that doesn't need sweeping."
    }
  },
  "verbs": {
    "lift": {
      "words": ["lift", "lift up", "turn over"],
      "object": "required",
      "reply": "It's fine where it is.",
      "suggest": { "on": ["flowerpot"], "when": { "facts": { "pot_lifted": false } } }
    },
    "light": {
      "words": ["light", "set fire to"],
      "object": "required",
      "reply": "That isn't for burning.",
      "suggest": { "on": ["stove"], "when": { "facts": { "stove_lit": false } } }
    },
    "water": {
      "words": ["water"],
      "object": "required",
      "reply": "That won't grow, however kind you are to it.",
      "suggest": { "on": ["moonflower"], "when": { "facts": { "watered": false } } }
    },
    "invite": {
      "words": ["invite", "invite in"],
      "object": "required",
      "reply": "You wait politely. Nothing comes of it.",
      "suggest": { "on": ["finch"], "when": { "room": "path" } }
    }
  },
  "palettes": {
    "stove_glow": { "background": "#24150f", "text": "#fbeadb", "dim": "#c09c84", "accent": "#ffb26b", "particle": "#ffd3a1" }
  },
  "music": {
    "night_garden": { "scale": "major", "root": "G2", "tempo": 44, "density": 0.25, "brightness": 0.35 }
  },
  "rules": [
    {
      "when": { "action": "lift", "target": "flowerpot", "facts": { "pot_lifted": false } },
      "do": [
        { "say": "It comes away with a crack. Underneath is a ring of dry stone, and in the ring, the key to the shed." },
        { "give": "shed_key" },
        { "set": { "pot_lifted": true } }
      ]
    },
    {
      "when": { "action": "use", "target": "shed_key", "room": "path" },
      "do": [{ "say": "The lock turns on the second try." }, { "goto": "shed" }]
    },
    {
      "when": { "action": "light", "target": "stove", "facts": { "stove_lit": true } },
      "do": [{ "say": "It's already lit, and pleased about it." }]
    },
    {
      "when": {
        "room": "glasshouse",
        "has": "matchbox",
        "facts": { "stove_lit": false },
        "any": [{ "action": "light", "target": "stove" }, { "action": "use", "target": "matchbox" }]
      },
      "do": [
        { "say": "The second match takes. The kindling catches, and the little stove remembers what it's for." },
        { "set": { "stove_lit": true } },
        { "mood": { "palette": "stove_glow" } }
      ]
    },
    {
      "when": { "action": "light", "target": "stove" },
      "do": [{ "say": "You have nothing to light it with." }]
    },
    {
      "when": { "action": "water", "target": "moonflower", "facts": { "watered": true } },
      "do": [{ "say": "It has had enough. Water isn't what it's waiting for." }]
    },
    {
      "when": {
        "room": "glasshouse",
        "has": "watering_can",
        "facts": { "stove_lit": true },
        "any": [{ "action": "water", "target": "moonflower" }, { "action": "use", "target": "watering_can" }]
      },
      "do": [
        { "say": "You stand the can on the stove until the ice lets go. Then you water the moonflower slowly, the way she did." },
        { "set": { "watered": true } }
      ]
    },
    {
      "when": { "action": "water", "target": "moonflower", "has": "watering_can" },
      "do": [{ "say": "You tip the can. The ice inside knocks once, and nothing comes out." }]
    },
    {
      "when": { "action": "water", "target": "moonflower" },
      "do": [{ "say": "You have nothing to water it with." }]
    },
    {
      "when": { "action": "invite", "target": "finch", "room": "path", "facts": { "stove_lit": true } },
      "do": [
        { "say": "\"Well,\" says Mr Finch. \"If there's a fire.\" He is over the wall before you've finished asking." },
        { "move": { "thing": "finch", "to": "glasshouse" } },
        { "set": { "finch_inside": true } }
      ]
    },
    {
      "when": { "action": "invite", "target": "finch", "room": "path" },
      "do": [{ "say": "\"It's colder in there than out here. Get the stove going, and ask me again.\"" }]
    },
    {
      "on": "enter",
      "when": { "room": "path" },
      "do": [{ "mood": "default" }]
    },
    {
      "on": "enter",
      "when": { "room": "glasshouse", "facts": { "stove_lit": true } },
      "do": [{ "mood": { "palette": "stove_glow" } }]
    },
    {
      "on": "turn",
      "when": { "room": "glasshouse", "facts": { "watered": true } },
      "do": [{ "add": { "turns_waited": 1 } }]
    },
    {
      "on": "turn",
      "when": { "room": "glasshouse", "facts": { "turns_waited": 1 } },
      "do": [{ "say": "The bud moves. You're almost sure it moved." }]
    },
    {
      "on": "turn",
      "when": { "room": "glasshouse", "facts": { "turns_waited": 3 } },
      "do": [{ "say": "One white petal lets go of the others." }]
    },
    {
      "on": "turn",
      "when": { "facts": { "turns_waited": 5, "finch_inside": true } },
      "do": [{ "end": "good_company" }]
    },
    {
      "on": "turn",
      "when": { "facts": { "turns_waited": 5 } },
      "do": [{ "end": "in_bloom" }]
    }
  ],
  "hints": [
    { "when": { "facts": { "watered": true } }, "text": "It has warmth and water. All that's left is to stay, and perhaps not alone." },
    { "when": { "facts": { "stove_lit": true } }, "text": "The moonflower's soil is dry." },
    { "when": { "has": "matchbox" }, "text": "The glasshouse is very cold, and the stove is ready." },
    { "when": { "has": "shed_key" }, "text": "You have the key to the shed." },
    { "text": "What on that step is too dull to steal?" }
  ],
  "endings": {
    "in_bloom": {
      "title": "In Bloom",
      "text": "It opens the way a held breath goes out. For a minute the whole glasshouse smells of summer.\n\nYou stay until the last petal is still. Somebody ought to, and tonight it's you."
    },
    "good_company": {
      "title": "Good Company",
      "text": "It opens the way a held breath goes out, and Mr Finch forgets to pretend he isn't looking.\n\n\"There you are,\" he says. He may be talking to the flower.\n\nNeither of you says anything else until morning."
    }
  }
}
```

- [ ] **Step 9: Check the story**

Run: `npm run validate -- stories/the-moonflower/story.json`
Expected: `OK: 0 errors, 0 warnings.`

Run: `npx vitest run tests/moonflower.test.ts`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add src/engine/vocabulary.ts stories/the-moonflower/story.json tests/world.test.ts tests/moonflower.test.ts
git commit -m "Add The Moonflower, an example story" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 2: Choosing a story

**Files:**
- Modify: `src/main.ts`, `src/ui/title.ts`, `src/ui/style.css`
- Test: `e2e/game.spec.ts`

- [ ] **Step 1: Write the failing test**

```diff
--- a/e2e/game.spec.ts
+++ b/e2e/game.spec.ts
@@ -88,6 +88,23 @@
   expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
 });
 
+test('comes with a shorter story, and keeps your place in both', async ({ page }) => {
+  await page.goto('/');
+  await page.getByRole('button', { name: 'Begin' }).click();
+  await expect(latest(page)).toContainText('The platform');
+  await page.getByRole('button', { name: 'Title' }).click();
+  await page.getByRole('button', { name: 'Play a shorter story' }).click();
+  await expect(page.getByRole('heading', { name: 'The Moonflower' })).toBeVisible();
+  await page.getByRole('button', { name: 'Begin' }).click();
+  await type(page, 'lift flowerpot');
+  await expect(latest(page)).toContainText('the key to the shed');
+  await page.getByRole('button', { name: 'Title' }).click();
+  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
+  await page.getByRole('button', { name: 'Play The Last Blossom' }).click();
+  await expect(page.getByRole('heading', { name: 'The Last Blossom' })).toBeVisible();
+  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
+});
+
 test.describe('story files', () => {
   const story = {
     format: 1, id: 'mine', version: '1', title: 'Mine', author: 'Me', start: 'hall',
```

- [ ] **Step 2: Check that it fails**

Run: `npm run test:browser -- -g "shorter story"`
Expected: FAIL. There is no "Play a shorter story" button.

- [ ] **Step 3: Offer the other stories on the title screen**

```diff
--- a/src/ui/title.ts
+++ b/src/ui/title.ts
@@ -9,13 +9,15 @@
   onContinue?: (() => void) | undefined;
   onBegin: () => void;
   onFile: (file: File) => void;
+  /** The stories that come with the game, apart from this one. */
+  others: { label: string; onOpen: () => void }[];
   /** Why the last file could not be opened. */
   refused?: { name: string; problems: Problem[] } | undefined;
 }
 
 const SHOWN_PROBLEMS = 12;
 
-export function createTitle({ story, notice, onContinue, onBegin, onFile, refused }: Options): HTMLElement {
+export function createTitle({ story, notice, onContinue, onBegin, onFile, others, refused }: Options): HTMLElement {
   const file = el('input', { type: 'file', accept: '.json,.zip', className: 'visually-hidden', id: 'story-file' });
   file.onchange = () => {
     if (file.files?.[0]) onFile(file.files[0]);
@@ -31,7 +33,13 @@
     el('p', { className: 'byline' }, `by ${story.author}`),
     notice !== undefined && el('p', { className: 'note' }, notice),
     el('div', { className: 'actions' }, ...actions),
-    el('div', { className: 'open-file' }, file, el('label', { htmlFor: 'story-file' }, 'Open a story file')),
+    el(
+      'div',
+      { className: 'other-stories' },
+      ...others.map(({ label, onOpen }) => button(label, onOpen)),
+      file,
+      el('label', { htmlFor: 'story-file' }, 'Open a story file'),
+    ),
     refused && problemList(refused.name, refused.problems),
   );
 }
--- a/src/ui/style.css
+++ b/src/ui/style.css
@@ -127,8 +127,9 @@
 }
 .title .actions .action { font-size: 1.35em; }
 .byline { color: var(--dim); }
-.open-file label { color: var(--dim); cursor: pointer; text-decoration: underline dotted 0.1em; text-underline-offset: 0.2em; }
-.open-file input:focus-visible + label { outline: 0.15em solid var(--accent); outline-offset: 0.15em; }
+.other-stories { display: flex; flex-wrap: wrap; gap: 0 1.6rem; align-items: center; }
+.other-stories .action, .other-stories label { color: var(--dim); cursor: pointer; text-decoration: underline dotted 0.1em; text-underline-offset: 0.2em; }
+.other-stories input:focus-visible + label { outline: 0.15em solid var(--accent); outline-offset: 0.15em; }
 .problems { max-width: 46rem; overflow-wrap: anywhere; }
 .problems b { font-weight: 400; color: var(--accent); }
 .problems ul { padding-left: 1.2em; }
--- a/src/main.ts
+++ b/src/main.ts
@@ -1,7 +1,8 @@
 import './no-eval.ts';
 import '@fontsource/jersey-10/latin-400.css';
 import '@fontsource/vt323/latin-400.css';
-import storyUrl from '../stories/the-last-blossom/story.json?url';
+import blossomUrl from '../stories/the-last-blossom/story.json?url';
+import moonflowerUrl from '../stories/the-moonflower/story.json?url';
 import { createAtmosphere } from './atmosphere/index.ts';
 import { loadStory } from './engine/index.ts';
 import type { Problem, Story } from './engine/index.ts';
@@ -14,6 +15,12 @@
 import type { Game } from './ui/game.ts';
 import { createTitle } from './ui/title.ts';
 import './ui/style.css';
+
+/** The stories that come with the game. It opens with the first. */
+const BUILT_IN = [
+  { id: 'the-last-blossom', label: 'Play The Last Blossom', url: blossomUrl },
+  { id: 'the-moonflower', label: 'Play a shorter story', url: moonflowerUrl },
+] as const;
 
 const store = browserStore();
 const settings = loadSettings(store, {
@@ -37,10 +44,14 @@
   if (file) void openFile(file);
 });
 
-const opened = loadStory(new Uint8Array(await (await fetch(storyUrl)).arrayBuffer()));
-if (!opened.ok) throw new Error(opened.problems.map((p) => `${p.path}: ${p.message}`).join('\n'));
-current = opened;
-showTitle();
+await openBuiltIn(BUILT_IN[0].url);
+
+async function openBuiltIn(url: string): Promise<void> {
+  const opened = loadStory(new Uint8Array(await (await fetch(url)).arrayBuffer()));
+  if (!opened.ok) throw new Error(opened.problems.map((p) => `${p.path}: ${p.message}`).join('\n'));
+  current = opened;
+  showTitle();
+}
 
 function showTitle(refused?: { name: string; problems: Problem[] }): void {
   if (!current) return;
@@ -61,6 +72,10 @@
     onContinue: save.kind === 'ready' ? () => play(save.game) : undefined,
     onBegin: () => play(),
     onFile: (file) => void openFile(file),
+    others: BUILT_IN.filter(({ id }) => id !== story.id).map(({ label, url }) => ({
+      label,
+      onOpen: () => void openBuiltIn(url),
+    })),
     refused,
   });
   screen.replaceChildren(title);
```

- [ ] **Step 4: Check that it passes**

Run: `npm run test:browser -- -g "shorter story"`
Expected: PASS on desktop and phone.

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add e2e/game.spec.ts src/main.ts src/ui/title.ts src/ui/style.css
git commit -m "Offer both stories on the title screen" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 3: The guide and the README

They link to each other, so they arrive together.

**Files:**
- Create: `docs/writing-stories.md`, `tools/screenshots.ts`, `docs/images/platform.png`, `docs/images/rain.png`, `docs/images/phone.png`, `README.md`
- Modify: `package.json`
- Test: `tests/guide.test.ts`

- [ ] **Step 1: Write the failing tests**

They check four things: the guide's first story loads, its extracts match The Moonflower, its later examples work when added to The Moonflower, and its reference names everything in the story format. They also check the links and commands in both documents.

`tests/guide.test.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkStory } from '../src/engine/check.ts';
import { loadStory } from '../src/engine/loader.ts';
import { BUILTIN_MUSIC, BUILTIN_PALETTES } from '../src/engine/moods.ts';
import { storySchema } from '../src/engine/schema.ts';
import { BUILTIN_VERBS } from '../src/engine/vocabulary.ts';
import { lines } from './helpers.ts';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const guide = read('docs/writing-stories.md');
const moonflower = JSON.parse(read('stories/the-moonflower/story.json')) as Json;
const [building, further] = guide.split('\n## Going further\n') as [string, string];

/** Extracts are written without their outer brackets, as they would appear inside a story. */
function examples(text: string): Json[] {
  return [...text.matchAll(/^```json\n(.*?)^```$/gms)].map(([, code]) =>
    JSON.parse(code!.startsWith('{') ? code! : `{${code}}`),
  );
}

/** Whether everything in the extract is also in the story. Lists may leave things out, but not reorder them. */
function within(extract: Json, story: Json | undefined): boolean {
  if (Array.isArray(extract)) {
    let from = 0;
    return Array.isArray(story) && extract.every((entry) => {
      const at = story.findIndex((other, i) => i >= from && within(entry, other));
      from = at + 1;
      return at >= 0;
    });
  }
  if (typeof extract !== 'object' || extract === null) return extract === story;
  if (typeof story !== 'object' || story === null || Array.isArray(story)) return false;
  return Object.entries(extract).every(([key, value]) => within(value, story[key]));
}

function merge(story: Json | undefined, extract: Json): Json {
  if (Array.isArray(story) && Array.isArray(extract)) return [...extract, ...story];
  if (typeof story !== 'object' || typeof extract !== 'object' || !story || !extract) return extract;
  if (Array.isArray(story) || Array.isArray(extract)) return extract;
  const merged = { ...story };
  for (const [key, value] of Object.entries(extract)) {
    merged[key] = 'file' in Object(value) ? value : merge(story[key], value);
  }
  return merged;
}

describe('the author guide', () => {
  const [first, ...extracts] = examples(building);

  it('starts with a story that works', () => {
    const result = loadStory(new TextEncoder().encode(JSON.stringify(first)));
    expect(result).toMatchObject({ ok: true, warnings: [] });
  });

  it('quotes The Moonflower exactly', () => {
    expect(extracts.length).toBeGreaterThan(10);
    for (const extract of extracts) expect(within(extract, moonflower), JSON.stringify(extract, null, 2)).toBe(true);
  });

  it('goes further with examples that work in The Moonflower', () => {
    const more = examples(further);
    expect(more).toHaveLength(2);
    for (const extract of more) {
      const story = storySchema.parse(merge(moonflower, extract));
      expect(lines(checkStory(story, new Set(['assets/path.jpg', 'assets/garden.mp3'])))).toEqual([]);
    }
  });

  it('mentions everything an author can write', () => {
    const names = new Set([...Object.keys(BUILTIN_PALETTES), ...Object.keys(BUILTIN_MUSIC)]);
    for (const [id, verb] of Object.entries(BUILTIN_VERBS)) if (!verb.free) names.add(id);
    const collect = (node: Json): void => {
      if (typeof node !== 'object' || node === null) return;
      if (Array.isArray(node)) return node.forEach(collect);
      for (const key of Object.keys(node['properties'] ?? {})) names.add(key);
      if (Array.isArray(node['enum'])) node['enum'].forEach((value) => names.add(String(value)));
      Object.values(node).forEach(collect);
    };
    collect(JSON.parse(read('schema/story.schema.json')) as Json);
    expect(names.size).toBeGreaterThan(100);
    const reference = guide.slice(guide.indexOf('\n## Reference\n'));
    const missing = [...names].filter((name) => name !== '$schema' && !reference.includes(`\`${name}\``));
    expect(missing).toEqual([]);
  });
});

describe.each(['README.md', 'docs/writing-stories.md'])('%s', (path) => {
  const text = read(path);
  const headings = (markdown: string) =>
    [...markdown.matchAll(/^#+ (.+)$/gm)].map(([, title]) => title!.toLowerCase().replace(/[^\w\- ]/g, '').replaceAll(' ', '-'));

  it('has no broken links', () => {
    for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (link!.startsWith('https://')) continue;
      const [file, anchor] = link!.split('#') as [string, string?];
      const url = new URL(file || path.split('/').at(-1)!, new URL(`../${path}`, import.meta.url));
      expect(existsSync(url), link).toBe(true);
      if (anchor) expect(headings(readFileSync(url, 'utf8')), link).toContain(anchor);
    }
  });

  it('only names commands that exist', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    for (const [, name] of text.matchAll(/npm run ([\w:]+)/g)) expect(Object.keys(scripts)).toContain(name);
  });
});
```

- [ ] **Step 2: Check that they fail**

Run: `npx vitest run tests/guide.test.ts`
Expected: FAIL, because there is no guide yet.

- [ ] **Step 3: Write the guide**

`docs/writing-stories.md`:

`````markdown
# Writing a story

You can write a complete game for this engine without writing any code. A story is one text file that describes places, things, people, and what happens when a player does something.

This guide builds a small story called *The Moonflower*. To play it first, choose "Play a shorter story" on the title screen. It takes about five minutes, and this guide gives all of it away. The finished file is [stories/the-moonflower/story.json](../stories/the-moonflower/story.json).

- [Before you start](#before-you-start)
- [Your first room](#your-first-room)
- [Building The Moonflower](#building-the-moonflower)
- [Going further](#going-further): time loops, pictures and music
- [Advice on writing](#advice-on-writing)
- [When something goes wrong](#when-something-goes-wrong)
- [Reference](#reference)

## Before you start

You need a plain text editor and the game open in a browser. The [README](../README.md) explains how to start it.

Stories are written in JSON. If you haven't used it before, these rules cover nearly everything:

- Text goes in double quotes: `"A bare hall."`
- A group of named things goes in curly brackets: `{ "name": "Hall" }`
- A list goes in square brackets: `["lantern", "lamp"]`
- Put a comma between two things, but not after the last one.
- To use a double quote inside text, write `\"`. To start a new paragraph, write `\n\n`.

An editor that understands JSON, such as VS Code, underlines most mistakes as you type. If you keep your story in this project, at `stories/my-story/story.json`, the `$schema` line shown below also makes the editor suggest what you can write next.

## Your first room

This is a whole story. Save it as `story.json`:

```json
{
  "$schema": "../../schema/story.schema.json",
  "format": 1,
  "id": "my-story",
  "version": "1.0.0",
  "title": "My Story",
  "author": "Your name",
  "start": "hall",
  "rooms": {
    "hall": {
      "name": "Hall",
      "description": "A bare hall. Somebody has taken the pictures down."
    }
  }
}
```

On the title screen, choose "Open a story file", or drop the file anywhere on the page. When you change the file, open it again the same way.

If something is wrong, you get a list of what to fix and where:

> **start**: there is no room called "hal". Did you mean "hall"?

You can run the same checks from the command line. This also shows warnings, which don't stop a story from being played:

```bash
npm run validate -- stories/my-story/story.json
```

### Ids and names

Most things in a story have an **id** and one or more **names**. The id, such as `hall`, is how your file refers to the thing. Players never see it. It uses lowercase letters, numbers and underscores. Names are what players read and type.

The story's own `id` is different: it uses hyphens, as in `my-story`. The game saves progress under it, so give every story its own.

## Building The Moonflower

The plan fits in a few lines. Your grandmother's moonflower opens on one night a year, and tonight it needs warmth, water and company. The matches and the watering can are in a locked shed. The key is under a flowerpot. Then you wait.

The extracts below leave out anything that isn't being explained.

### Rooms and exits

```json
"start": "path",
"rooms": {
  "path": {
    "name": "Garden Path",
    "exits": {
      "north": { "to": "glasshouse", "names": ["glasshouse"] }
    }
  },
  "glasshouse": {
    "name": "Glasshouse",
    "exits": {
      "south": { "to": "path", "names": ["garden path"] }
    }
  }
}
```

An exit goes one way, so write both directions if the player should be able to come back. The `names` let players type `GO TO GLASSHOUSE` as well as `NORTH`.

An exit can have a condition. This one opens only for someone carrying the key:

```json
"rooms": {
  "path": {
    "exits": {
      "east": {
        "to": "shed",
        "names": ["potting shed"],
        "when": { "has": "shed_key" },
        "blocked": "The shed is locked. Your grandmother always hid the key under something too dull to steal."
      }
    }
  }
}
```

A blocked exit is a good place for a clue, because every player will read it.

### Things to look at

**Scenery** belongs to one room and can't be picked up:

```json
"rooms": {
  "shed": {
    "scenery": {
      "seed_packet": {
        "names": ["seed packet", "packet of seeds", "packet", "seeds"],
        "description": "The packet is empty. She kept it for what she'd written on the back.",
        "read": "\"Moonflower. Needs warmth, then water, then company.\""
      }
    }
  }
}
```

The first name is the one the game uses in its own sentences. The others are words a player might try. If a name starts with a capital, as in "Mr Finch", the game doesn't put "the" in front of it.

The last word of a name is the important one. Players can type `IRON STOVE` or `STOVE`, but not `IRON` alone. You can list extra describing words under `adjectives`.

### Things to carry

**Items** can move between rooms and the player's pockets:

```json
"items": {
  "matchbox": {
    "names": ["matchbox", "matches", "box of matches"],
    "here": "A matchbox sits on the workbench.",
    "at": "shed"
  },
  "shed_key": {
    "names": ["shed key", "key"],
    "description": "Small, and so cold that it sticks to your fingers.",
    "at": "nowhere"
  }
}
```

`here` is the sentence shown with the room while the item is there. Without it, the game writes "There is a matchbox here."

`at` is where the item begins: a room, `player` for something carried from the start, or `nowhere` for something that will turn up later. The key begins `nowhere` because nobody has lifted the flowerpot yet.

`TAKE`, `DROP` and `INVENTORY` work without any help from you. For something that should stay put, add `"carry": false`.

### People

```json
"characters": {
  "finch": {
    "names": ["Mr Finch", "neighbour"],
    "at": "path",
    "topics": {
      "key": {
        "names": ["key", "shed key", "shed"],
        "reply": "\"I couldn't possibly say.\" He looks at the flowerpot for quite a long time."
      }
    },
    "unknown": "Mr Finch thinks about it, and sweeps a bit that doesn't need sweeping."
  }
}
```

`TALK TO FINCH` shows the `greeting`. `ASK FINCH ABOUT KEY` finds the topic with that name. `unknown` is for everything else, and players will see it often, so make it worth reading.

### Text that changes

Anywhere you can write text, you can write a list of versions instead. The game uses the first one whose condition is true:

```json
"rooms": {
  "path": {
    "description": [
      {
        "when": { "seen": "this_loop" },
        "text": "The garden path. Your footprints go everywhere you've been, and a few places you only thought about."
      },
      {
        "text": "Snow has filled the garden path to its edges. The glasshouse stands dark to the north. To the east, a potting shed leans on the wall, with a flowerpot upside down on its step."
      }
    ]
  }
}
```

Put the version with no condition last, because nothing after it is ever reached. Here, a player gets the long description first and the short one on later visits. `LOOK` always gives the long one.

### Facts

A **fact** is something the story keeps track of:

```json
"facts": {
  "stove_lit": { "scope": "resets", "initial": false },
  "turns_waited": { "scope": "resets", "initial": 0 }
}
```

A fact holds true or false, a number, or a short piece of text. `scope` only matters in a story with a [time loop](#time-loops). Otherwise, use `resets`.

### Your own verbs

The engine knows the [usual verbs](#built-in-verbs). Lighting a stove isn't one of them, so the story adds it:

```json
"verbs": {
  "light": {
    "words": ["light", "set fire to"],
    "object": "required",
    "reply": "That isn't for burning.",
    "suggest": { "on": ["stove"], "when": { "facts": { "stove_lit": false } } }
  }
}
```

`reply` is what happens when a player lights anything you didn't plan for. `suggest` is for people who play by tapping words: it offers "Light" when they tap the stove. Without it, tapping never offers your verb, so remember to add it.

Your own verbs take one thing. `LIGHT STOVE` works, but `LIGHT STOVE WITH MATCHES` doesn't.

### Rules

A **rule** says: when this is true, do that. Rules are where a story stops being a map and becomes a game.

```json
"rules": [
  {
    "when": { "action": "lift", "target": "flowerpot", "facts": { "pot_lifted": false } },
    "do": [
      { "say": "It comes away with a crack. Underneath is a ring of dry stone, and in the ring, the key to the shed." },
      { "give": "shed_key" },
      { "set": { "pot_lifted": true } }
    ]
  }
]
```

Everything listed in `when` must be true. The effects in `do` happen in order, and each one does a single thing.

A rule like this one replaces what the verb would normally do. To keep the normal behaviour as well, add the effect `{ "default": true }`.

**Only the first matching rule runs**, so put the most particular case first. The stove has three rules, in this order:

```json
"rules": [
  {
    "when": { "action": "light", "target": "stove", "facts": { "stove_lit": true } },
    "do": [{ "say": "It's already lit, and pleased about it." }]
  },
  {
    "when": {
      "room": "glasshouse",
      "has": "matchbox",
      "facts": { "stove_lit": false },
      "any": [{ "action": "light", "target": "stove" }, { "action": "use", "target": "matchbox" }]
    },
    "do": [
      { "say": "The second match takes. The kindling catches, and the little stove remembers what it's for." },
      { "set": { "stove_lit": true } },
      { "mood": { "palette": "stove_glow" } }
    ]
  },
  {
    "when": { "action": "light", "target": "stove" },
    "do": [{ "say": "You have nothing to light it with." }]
  }
]
```

The middle rule uses `any`, so `LIGHT STOVE` and `USE MATCHES` both work. It also checks that the player `has` the matchbox. Without that, they could light the stove with matches that are still in the shed.

### Things that happen by themselves

The rules so far wait for the player to do something. Adding `on` makes a rule run at another time. This one runs after every turn, and counts how long the player has waited with the flower:

```json
"rules": [
  {
    "on": "turn",
    "when": { "room": "glasshouse", "facts": { "watered": true } },
    "do": [{ "add": { "turns_waited": 1 } }]
  },
  {
    "on": "turn",
    "when": { "room": "glasshouse", "facts": { "turns_waited": 3 } },
    "do": [{ "say": "One white petal lets go of the others." }]
  }
]
```

Unlike the rules above, **every** matching `turn` rule runs, from top to bottom. Each one sees the changes made by those before it.

Mistyped commands don't use a turn. Neither do `HELP`, `HINT` and `INVENTORY`.

### Remembering where people are

Inviting Mr Finch moves him into the glasshouse:

```json
"rules": [
  {
    "when": { "action": "invite", "target": "finch", "room": "path", "facts": { "stove_lit": true } },
    "do": [
      { "say": "\"Well,\" says Mr Finch. \"If there's a fire.\" He is over the wall before you've finished asking." },
      { "move": { "thing": "finch", "to": "glasshouse" } },
      { "set": { "finch_inside": true } }
    ]
  }
]
```

A condition can ask what the player `has`, but not where anything else is. When that will matter later, set a fact as you move it, as this rule does.

### Endings

```json
"endings": {
  "good_company": {
    "title": "Good Company"
  }
},
"rules": [
  {
    "on": "turn",
    "when": { "facts": { "turns_waited": 5, "finch_inside": true } },
    "do": [{ "end": "good_company" }]
  },
  {
    "on": "turn",
    "when": { "facts": { "turns_waited": 5 } },
    "do": [{ "end": "in_bloom" }]
  }
]
```

An ending stops everything, so the second rule runs only if the first one didn't.

### Hints

`HINT` shows the first hint whose condition is true. List them backwards, with the end of the story first:

```json
"hints": [
  { "when": { "facts": { "stove_lit": true } }, "text": "The moonflower's soil is dry." },
  { "when": { "has": "shed_key" }, "text": "You have the key to the shed." },
  { "text": "What on that step is too dull to steal?" }
]
```

### Weather, colour and music

A **mood** is what the player sees and hears around the words. Set one for the whole story, and change any part of it for a room:

```json
"mood": { "weather": "snow", "intensity": 0.4, "palette": "frost", "music": "night_garden" },
"rooms": {
  "glasshouse": {
    "mood": { "weather": "none" }
  }
}
```

A rule can change the mood too, as lighting the stove does. That change beats the room's own mood and **follows the player from room to room** until a rule changes it again. The effect `{ "mood": "default" }` clears it. So the story puts the colours back when the player goes outside, and warms them again on the way in:

```json
"rules": [
  {
    "on": "enter",
    "when": { "room": "path" },
    "do": [{ "mood": "default" }]
  },
  {
    "on": "enter",
    "when": { "room": "glasshouse", "facts": { "stove_lit": true } },
    "do": [{ "mood": { "palette": "stove_glow" } }]
  }
]
```

You can use the [built-in palettes and music](#moods) or make your own:

```json
"palettes": {
  "stove_glow": { "background": "#24150f", "text": "#fbeadb", "dim": "#c09c84", "accent": "#ffb26b", "particle": "#ffd3a1" }
},
"music": {
  "night_garden": { "scale": "major", "root": "G2", "tempo": 44, "density": 0.25, "brightness": 0.35 }
}
```

The game composes the music as it plays, from the settings you give it. Players can turn weather and music off, so never put a clue in either.

That is the whole of *The Moonflower*. Everything else in its file is more of the same.

## Going further

### Time loops

A story with a `loop` section can send the player back to the start with their memories intact. *The Last Blossom* is built on this. Here is a loop that could be added to *The Moonflower*:

```json
"facts": {
  "knows_words": { "scope": "remembered", "initial": false }
},
"loop": {
  "opening": [
    { "when": { "loop": { "min": 2 } }, "text": "The same snow. The same night." },
    { "text": "It has just stopped snowing." }
  ],
  "restart": {
    "words": ["close eyes", "restart"],
    "when": { "loop": { "min": 2 } },
    "introduce": "You could CLOSE EYES and let the night begin again.",
    "text": "You close your eyes."
  }
},
"rules": [
  {
    "when": { "action": "read", "target": "seed_packet" },
    "do": [{ "default": true }, { "set": { "knows_words": true } }]
  },
  {
    "when": { "action": "open", "target": "stove" },
    "do": [{ "reset": "The wind gets in, and the night goes out like a match." }]
  },
  {
    "on": "loop_start",
    "when": { "remembers": "knows_words" },
    "do": [{ "say": "Warmth, water, company. You know that much." }]
  }
]
```

When the night begins again:

- Rooms, items, people, moods and facts marked `resets` go back to how they began.
- Facts marked `remembered` stay as they are, until the player chooses New Game.

`restart` lets players begin again when they choose. It appears once its `when` is true, and `introduce` tells them about it.

In a story with a loop, an ending marked `"final": false` lets the player go back and try again.

### Pictures and music files

A story with its own pictures or music is a ZIP file. Put `story.json` at the top and everything else in a folder called `assets`:

```text
my-story.zip
  story.json
  assets/
    path.jpg
    garden.mp3
```

Zip the files themselves, not the folder around them:

```bash
zip -r my-story.zip story.json assets
```

Then use each file by its path:

```json
"rooms": {
  "path": {
    "image": { "src": "assets/path.jpg", "alt": "A garden path under snow, with a dark glasshouse at the end" }
  }
},
"music": {
  "night_garden": { "file": "assets/garden.mp3" }
}
```

Every picture needs `alt`: words for players who can't see it. Music files play on repeat.

Pictures can be PNG, JPEG or WebP, and music can be MP3 or OGG. A ZIP can be up to 50 MB, or 100 MB unpacked, with up to 500 files. `story.json` can be up to 5 MB.

## Advice on writing

- **If you mention it, describe it.** Players look at every noun. "Two chairs and a stove" promises two chairs and a stove.
- **Short is kind.** Players read a room description many times. Give returning visitors a shorter one.
- **Name the exits in the text.** The game doesn't list them. "The glasshouse stands dark to the north" does the job, and gives people playing by tap something to tap.
- **Give each thing a name of its own.** If two things in a room share a name, the game has to ask which one the player means, and that name can't be tapped.
- **Write the wrong answers.** Much of what a player reads is the reply to something that didn't work. Those lines are a chance to be funny, or to help.
- **Watch someone else play.** Write down everything they type that the game doesn't understand, then add those words.
- **To test a later scene,** change `start` to that room for a while. Give the player anything they need with `"at": "player"`.
- **Change `version` when you publish a change.** Players with an older saved game are then told that the story has changed.

## When something goes wrong

| What you see | What it usually means |
|---|---|
| `is not valid JSON` | A comma or bracket is missing, or there is a comma after the last thing in a list. |
| `Unrecognized key` | A setting is misspelled or in the wrong place. |
| `there is no room called "..."` | An id is misspelled, or the room doesn't exist yet. |
| `each effect must do exactly one thing` | Split `{ "say": "...", "give": "..." }` into two effects. |
| `has the same name as` | Two things have the same first name, so players couldn't tell them apart. |
| `already belongs to the action` | One of your verb's words is taken. To react to a built-in verb, write a rule for it. |
| `There is a mistake in this story` during play | One command caused more than 50 effects. Look for rooms whose `enter` rules send the player back and forth. |
| A rule never runs | A rule above it matches first, or one of its conditions isn't true. |
| The wrong colours follow the player | A rule changed the mood and nothing changed it back. |

## Reference

### The story

| Setting | What it holds |
|---|---|
| `format` | Always `1`. |
| `id` | The story's id, such as `my-story`. |
| `version`, `title`, `author` | Text. `title` and `author` appear on the title screen. |
| `intro` | Text shown once, when a new game begins. Optional. |
| `start` | The first room. |
| `mood` | The usual mood. |
| `facts` | Each has a `scope` (`resets` or `remembered`) and an `initial` value. |
| `rooms`, `items`, `characters` | The world. See below. |
| `verbs`, `rules`, `hints`, `endings`, `loop` | What happens in it. See below. |
| `palettes`, `music` | Your own colours and sounds. |

### Rooms, items and characters

| Setting | Rooms | Scenery | Items | Characters |
|---|---|---|---|---|
| `name` | Required | | | |
| `names` | | Required | Required | Required |
| `adjectives` | | Optional | Optional | Optional |
| `description` | Required | Required | Required | Required |
| `read` | | Optional | Optional | |
| `here` | | | Optional | Optional |
| `at` | | | Required | Required |
| `when` | | Optional: there only while this is true | | |

- **Rooms** also have `exits`, `scenery`, `mood` and `image` (`src` and `alt`).
- **Exits** use the directions `north`, `northeast`, `east`, `southeast`, `south`, `southwest`, `west`, `northwest`, `up`, `down`, `in` and `out`. Each has `to`, and optionally `names`, `when` and `blocked`.
- **Items** also have `carry`, which is `true` unless you change it.
- **Characters** also have `greeting`, `topics` and `unknown`. Each topic has `names` and a `reply`.

### Verbs

| Setting | What it does |
|---|---|
| `words` | What players can type. |
| `object` | Whether a thing must follow: `none`, `optional` (the usual setting) or `required`. |
| `reply` | What the verb says when no rule matches. |
| `suggest` | `on` lists the things that offer this verb when tapped. `when` says from what point. |

If you use the id of a built-in verb, your `words` are added to it. For example, `"say": { "words": ["my name is"] }` lets players type `MY NAME IS SAM`.

#### Built-in verbs

These are the ids to use as an `action` in rules.

| Action | What players type |
|---|---|
| `go` | `NORTH`, `GO TO SHED`, `BACK` |
| `look` | `LOOK` |
| `examine` | `LOOK AT STOVE`, `X STOVE` |
| `take`, `drop` | `TAKE KEY`, `PUT DOWN KEY` |
| `open`, `close` | `OPEN BOX`, `SHUT BOX` |
| `read` | `READ LETTER` |
| `use` | `USE KEY`, `USE KEY ON BOX` |
| `give`, `show` | `GIVE LETTER TO FINCH` |
| `talk` | `TALK TO FINCH` |
| `ask` | `ASK FINCH ABOUT KEY` |
| `say` | `SAY PLEASE` |
| `wait` | `WAIT` |

`open`, `close`, `use`, `give`, `show` and `say` do nothing useful until you write rules for them. `INVENTORY`, `HELP`, `HINT`, `SAVE`, `SETTINGS` and `NEW GAME` always work, and rules can't change them.

### Rules

A rule has `on` (when to look at it), `when` (its condition) and `do` (its effects).

| `on` | When it runs | Which rules run |
|---|---|---|
| `action` | When the player does something. This is the usual setting. | The first match only |
| `enter` | After the player arrives in a room | Every match, in order |
| `turn` | After each command that uses a turn | Every match, in order |
| `loop_start` | When the story begins, and each time the loop does | Every match, in order |

### Conditions

| Condition | True when |
|---|---|
| `room` | The player is in this room. |
| `action` | The player did this. |
| `target` | They did it to this thing. |
| `with` | The second thing in `USE KEY ON BOX` or `GIVE LETTER TO FINCH`. |
| `topic` | The topic's id after `ASK`, or the words after `SAY`. Capitals and punctuation don't matter. |
| `direction` | The way they tried to `go`, even if there is no exit there. |
| `has` | The player is carrying this item. |
| `facts` | Every fact listed has exactly this value. |
| `remembers` | This `remembered` fact is true. You can give a list. |
| `loop` | The loop number is at least `min` and at most `max`. |
| `seen` | What the player knew of this room when they came in: `never`, `this_loop` or `earlier_loop`. |
| `any` | At least one condition in this list is true. |
| `not` | This condition is false. |

In a story without a loop, `this_loop` just means "they have been here before".

A rule for `give` or `show` replaces the engine's own check that the player is carrying the item, so add `has` to it.

### Effects

| Effect | What it does |
|---|---|
| `say` | Shows text. |
| `set` | Gives facts new values. |
| `add` | Adds to a number. Use a negative number to subtract. |
| `give` | Puts an item in the player's hands. |
| `move` | Moves a `thing` (an item or character) `to` a room, `player` or `nowhere`. |
| `remove` | Takes an item or character out of the story. |
| `goto` | Puts the player in a room, as if they had walked in. |
| `mood` | Changes the parts of the mood you list. `"default"` clears earlier changes. |
| `reset` | Shows text, then starts the loop again. Without a `loop` section, the game is over. |
| `end` | Reaches an ending. |
| `default` | Also does what the verb would normally do. For `action` rules only. |

Nothing else runs after `reset` or `end`.

### Endings and the loop

An ending has a `title`, `text`, and `final`, which is `true` unless you change it.

The `loop` section can have an `opening`, shown at the start of every loop, and a `restart` with `words`, `when`, `introduce` and `text`.

### Moods

| Setting | Choices |
|---|---|
| `weather` | `none`, `blossom`, `rain` or `snow` |
| `intensity` | From `0` to `1`. Usually `0.5`. |
| `palette` | `dusk`, `rain`, `frost`, or one of yours |
| `music` | `still`, or one of yours |

A palette has five colours, written like `#1a2b3c`: `background`, `text`, `dim` (older text), `accent` (prompt and buttons) and `particle` (weather). The checker warns you if one would be hard to read.

Music has either a `file` or all of these:

| Setting | Choices |
|---|---|
| `scale` | `major`, `minor`, `pentatonic` or `dorian` |
| `root` | The home note, from `C1` to `B5`. Low notes are calmer. |
| `tempo` | From `20` to `120` |
| `density` | How many notes play, from `0` to `1` |
| `brightness` | How sharp the sound is, from `0` to `1` |
`````

- [ ] **Step 4: Write the script that takes the pictures**

`tools/screenshots.ts`:

```ts
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

/** Takes the pictures in the README from the running game, so they can be renewed whenever it changes. */
const address = process.argv[2] ?? 'http://localhost:5173';
const folder = fileURLToPath(new URL('../docs/images/', import.meta.url));
const wide = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };
const LOOP = ['wave', 'close eyes'];

const shots = [
  { file: 'platform.png', device: wide, commands: ['look'] },
  { file: 'rain.png', device: wide, commands: [...LOOP, 'north'] },
  { file: 'phone.png', device: { ...devices['Pixel 7'], deviceScaleFactor: 1.5 }, commands: [...LOOP, ...LOOP, 'north', 'north'] },
];

mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(
  shots.map(async ({ file, device, commands }) => {
    const page = await browser.newPage(device);
    await page.addInitScript(() => localStorage.setItem('text-game-engine:settings', '{"speed":"instant"}'));
    await page.goto(address);
    await page.getByRole('button', { name: 'Begin' }).click();
    const prompt = page.getByRole('textbox', { name: 'What do you do?' });
    for (const command of commands) {
      await prompt.fill(command);
      await prompt.press('Enter');
    }
    // Long enough for the colours to settle and the sky to fill.
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${folder}${file}` });
  }),
);
await browser.close();
```

```diff
--- a/package.json
+++ b/package.json
@@ -12,7 +12,8 @@
     "test:browser": "playwright test",
     "typecheck": "tsc --noEmit && tsc --noEmit -p tsconfig.ui.json",
     "validate": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/validate.ts",
-    "schema": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/schema.ts"
+    "schema": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/schema.ts",
+    "screenshots": "node --experimental-strip-types --disable-warning=ExperimentalWarning tools/screenshots.ts"
   },
   "dependencies": {
     "@fontsource/jersey-10": "^5.3.1",
```

- [ ] **Step 5: Take the pictures**

Start the game with `npm run dev` in another terminal, then:

```bash
npm run screenshots
```

It takes about ten seconds and writes three files to `docs/images`. Look at each one. `platform.png` should show petals and the whole description, `rain.png` the lane in the rain, and `phone.png` the blossom tree in snow with dotted lines under the tappable words. Stop the game afterwards.

- [ ] **Step 6: Write the README**

`README.md`:

`````markdown
# Text Game Engine

A calm, good-looking player for typed text adventures, and a way to write your own without any code.

![The opening of The Last Blossom: large pixel lettering on a dark violet evening, with petals falling behind the words](docs/images/platform.png)

The first games I wrote were text adventures in BASIC: a description of where you are, some things to look at, and a few ways out. This is that idea again, on a better screen. Words fade in a letter at a time. Blossom, rain or snow falls behind them. The music is composed as you play.

It opens with **The Last Blossom**, a mystery that takes ten to fifteen minutes. Your sister has sent you a letter, the rain has got to it, and nobody in her village will admit to having seen her.

## Play it

You need [Node.js](https://nodejs.org) 22.13 or later.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>. Type what you want to do, such as `LOOK AT TRAIN` or `NORTH`. On a phone, you can tap the underlined words instead. `HELP` lists the basics, and `HINT` gives you a nudge.

<p>
  <img src="docs/images/rain.png" width="68%" alt="The village lane at night in the rain, in blue-grey" />
  <img src="docs/images/phone.png" width="24%" alt="The blossom tree in snow on a phone, with dotted lines under the words you can tap" />
</p>

## Write your own

A story is a single JSON file of rooms, things, people and rules. Add pictures or music and it becomes a ZIP. Open it from the title screen, or drop it on the page.

**[Writing a story](docs/writing-stories.md)** builds a small game from an empty file, then covers everything the engine can do. That game, *The Moonflower*, is also on the title screen.

If a story has a mistake in it, the engine says where, and often what you meant:

> **start**: there is no room called "hal". Did you mean "hall"?

## How it works

```text
story.json or .zip
      |
   loader      checks the file and explains anything wrong with it
      |
   engine      step(story, state, input) -> { state, output }
      |
      +------- screen       words, prompt, tappable words, saves
      +------- atmosphere   colour, weather, music
```

It's written in TypeScript with no interface framework, and builds to a static site with no server.

**The engine is one pure function.** It takes a story, the state of the game and a line of input. It returns the new state and a list of things that happened. It never touches the page, the clock or random numbers, so the tests can play a whole game as a list of commands. A test also fails if any engine file starts to use them.

**Stories are treated as hostile.** They come from strangers, so they hold data only, with no scripts or expressions. Their text is never inserted as HTML, and a content security policy backs that up. ZIP files are unpacked in small pieces with the real bytes counted, because a ZIP can lie about its size. Pictures and music are checked by their contents, not only by their names.

**Time loops are part of the format.** Every fact in a story is marked `resets` or `remembered`. When the night starts again, the engine knows what the world forgets and what the player keeps, and the author doesn't have to manage it.

**The parser tries to be fair.** It corrects a typo only when there is one thing you could have meant, and tells you it did. It asks when a word could mean two things. It never gives away the name of something you haven't found yet.

**The guide is tested.** Its examples are checked against the real story, and a test fails if the engine gains a feature that the guide doesn't mention.

### Accessibility

- Screen readers get each passage whole and at once, not letter by letter.
- The system's reduced motion setting turns off the fade and the weather.
- Everything works from the keyboard, and on screens down to 320 pixels wide.
- There is a plain font, and separate volumes for music and effects.

### Not tested yet

The automated browser tests run in Chrome, at desktop and phone sizes. The game hasn't yet been tried in Safari or Firefox, on a real phone, or with a real screen reader.

## Working on it

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game |
| `npm test` | Tests the engine and the stories |
| `npm run test:browser` | Plays the game in Chrome, which must be installed |
| `npm run typecheck` | Checks the types |
| `npm run validate -- <file>` | Checks a story file |
| `npm run schema` | Updates the JSON Schema that editors use, after a change to the story format |
| `npm run screenshots` | Retakes the pictures above, with `npm run dev` already running |
| `npm run build` | Builds the site into `dist` |

| Folder | What's in it |
|---|---|
| `src/engine` | Story format, loader, parser and rules |
| `src/ui` | Everything on the page |
| `src/atmosphere` | Weather, colour and music |
| `stories` | The Last Blossom, The Moonflower, and a tiny story used by the tests |
| `docs` | The guide, the design and the plans it was built from |

The [design document](docs/superpowers/specs/2026-12-23-text-game-engine-design.md) explains the decisions in more depth. **It gives away the whole of The Last Blossom**, and so does everything in `docs/story`, so play first.

## Credits

The lettering is [Jersey 10](https://fonts.google.com/specimen/Jersey+10) and [VT323](https://fonts.google.com/specimen/VT323), both under the SIL Open Font License.
`````

- [ ] **Step 7: Check that the tests pass**

Run: `npx vitest run tests/guide.test.ts`
Expected: PASS.

- [ ] **Step 8: Run every check**

Run: `npm test`
Expected: PASS, 299 tests.

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run test:browser`
Expected: 37 passed, 1 skipped. The sound test runs on desktop only.

- [ ] **Step 9: Commit**

```bash
git add README.md docs/writing-stories.md docs/images tools/screenshots.ts package.json tests/guide.test.ts
git commit -m "Add the author guide and README" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

## Checks that need a person

- **The README's opening is in James's voice.** Check that the paragraph about BASIC is true and sounds right.
- **The guide:** follow it as a new author would, as far as the first room and one item.
- **The Moonflower:** play it once. Its music hasn't been heard by anyone.
- **Its author** is given as "Text Game Engine". Change it in `story.json` if it should be a person.

## Not in this plan

- **Hosting.** The site needs no server, so any static host will do. Once it has an address, add a link at the top of the README.
- **A licence.** Without one, nobody else may reuse the code.
- **Safari, Firefox, a real phone and a real screen reader.** The README says that these are untested. Update it once they've been tried.
