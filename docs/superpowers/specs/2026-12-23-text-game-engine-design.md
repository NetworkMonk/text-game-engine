# Text Game Engine: design

Date: 2026-12-23
Status: awaiting review

"Text Game Engine" is a working title. So are the character names in the default story.

**Spoiler warning:** section 9 gives away the whole of *The Last Blossom*.

## 1. What we are building

A browser-based player for typed text adventures, made to feel calm and beautiful. Anyone can write a story as a JSON file, load it and play it. It ships with one polished story, *The Last Blossom*.

The inspiration is the BASIC text game: a description of where you are, things to interact with, and places to go. The look borrows from that era, with modern pacing, colour and sound.

### Goals

- Someone who opens the link can start playing at once, with no install or sign-up.
- An author can write a complete story without writing code.
- The default story takes 10-15 minutes and has an ending worth talking about.
- It works on a phone and with a screen reader.

### Not in version one

Visual story editor, story-sharing site, loading stories from a web address, combat, accounts, cloud saves, author-supplied fonts, languages other than English.

## 2. Architecture

TypeScript and Vite, with no UI framework. The build is a static site with no server.

| Unit | Does | Depends on |
|---|---|---|
| `engine/schema` | Defines the story format and its types | Zod |
| `engine/loader` | Turns a JSON or ZIP file into a checked story, or a list of errors | schema, fflate |
| `engine/parser` | Turns typed text into a command, or a helpful failure | schema types |
| `engine/world` | Applies a command to the game state | schema types |
| `saves` | Stores and restores state in the browser | schema types |
| `ui` | Shows text, takes input, runs settings and menus | engine, saves |
| `atmosphere` | Draws weather, applies colours, generates music | mood settings only |
| `tools/validate` | Checks a story from the command line | loader |

Nothing in `engine` may use the page, the clock or random numbers. The centre of it is one pure function:

```ts
step(story: Story, state: State, input: string): { state: State; output: OutputEvent[] }
```

Output events are plain data: text to show, room entered, mood changed, loop reset, game ended. The UI and atmosphere react to them. This lets tests replay a whole game as a list of typed commands.

### What happens on each command

1. The parser matches the input against the verbs, and against the things the player can currently refer to.
2. If it isn't understood, the player gets a hint. No turn passes.
3. Free commands (`HELP`, `HINT`, `INVENTORY`, restarting the loop, settings, `NEW GAME`) run without using a turn.
4. Otherwise the first matching `action` rule in the story runs. If none matches, the built-in behaviour for that verb runs.
5. All matching `turn` rules then run, in order. A loop reset or an ending stops processing immediately.
6. The game autosaves.

## 3. Story format

A story is either a single `.json` file, or a `.zip` with `story.json` at its root and files under `assets/`.

```json
{
  "format": 1,
  "id": "the-last-blossom",
  "version": "1.0.0",
  "title": "The Last Blossom",
  "author": "James Plant",
  "start": "platform",
  "mood": { "weather": "blossom", "palette": "dusk", "music": "still" },
  "facts": {
    "train_here": { "scope": "resets", "initial": true },
    "letter_understood": { "scope": "remembered", "initial": false }
  },
  "rooms": {},
  "items": {},
  "characters": {},
  "verbs": {},
  "palettes": {},
  "music": {},
  "rules": [],
  "hints": [],
  "endings": {},
  "loop": {}
}
```

### Rooms, items and characters

- **Rooms** have a name, description, exits, scenery, and an optional mood and image. Images need alt text.
- **Exits** have a destination and, optionally, a condition and the text shown when blocked.
- **Items** have names, adjectives, a description, a starting place, and whether they can be carried.
- **Characters** have names, a description, a location, and replies by topic.

Any description or reply can be a plain string or a list of variants. The first variant whose condition is true is used, so the last one normally has no condition:

```json
{
  "description": [
    { "when": { "seen": "this_loop" }, "text": "The lane, still lit." },
    { "when": { "seen": "earlier_loop" }, "text": "The lane again. You know which lantern will flicker." },
    { "text": "Paper lanterns sway along a narrow lane." }
  ]
}
```

### Facts and the loop

Every fact an author declares has a scope:

- **`resets`** returns to its initial value when the loop restarts.
- **`remembered`** survives until the player chooses New Game.

Facts hold true/false, a number or a short string. Item positions, character positions, the current room and the turn count always reset. The loop number and which rooms have ever been seen are always remembered.

A story with no `loop` section gets a classic game over: the `reset` effect ends the game and offers New Game. Such a story can't use `remembered` facts or non-final endings, and the validator reports either as an error.

The `loop` section holds the opening text for each loop, plus the restart command's wording and the condition that unlocks it.

### Rules

A rule has an event (`on`), a condition (`when`) and effects (`do`). `on` defaults to `action`.

```json
{
  "when": { "room": "platform", "action": "wave", "remembers": "letter_understood" },
  "do": [{ "say": "She raises her hand." }, { "end": "goodbye" }]
}
```

| Event | Runs | Which rules |
|---|---|---|
| `action` | When a command is understood | First match only, replacing the built-in behaviour |
| `enter` | After entering a room | All matches, in order |
| `turn` | After each command that uses a turn | All matches, in order |
| `loop_start` | At the start of every loop | All matches, in order |

**Conditions:** `room`, `action`, `target`, `with`, `topic`, `has`, `facts`, `remembers`, `loop` (minimum and maximum), `seen`, `any`, `not`. Everything listed in one condition must be true.

**Effects:** `say`, `set`, `add`, `give`, `move`, `remove`, `goto`, `mood`, `reset`, `end`, and `default`, which also runs the built-in behaviour.

One command can trigger at most 50 effects. Beyond that the engine stops, reports a story error and restores the state from before the command.

### Endings

An ending has a title, text and a `final` setting. A final ending offers New Game. A non-final ending also offers a return to the start as a new loop, with memories kept.

## 4. Loading and safety

Players pick a built-in story, or drop in or choose a file from their device. Story files are treated as untrusted:

- Stories hold data only. There is no scripting or expression language.
- Story text is always inserted as text, never as HTML.
- ZIP limits: 50 MB compressed, 100 MB unpacked, 500 files, 5 MB for `story.json`. Limits are enforced during unpacking.
- Paths that are absolute or contain `..` are rejected.
- Assets may be PNG, JPEG, WebP, MP3 or OGG. File contents are checked as well as the extension. SVG is not allowed.

### Validation

The same checks run in the browser and in `npm run validate -- <file>`. Each message names the location and, where possible, a fix:

```
rooms.lane.exits.west: there is no room called "tea_house". Did you mean "teahouse"?
```

**Errors stop the story loading:** wrong structure, references to things that don't exist, undeclared facts, missing assets, duplicate names that can't be told apart in one place, loop features used without a `loop` section.

**Warnings don't:** rooms with no route in, facts set but never used, endings nothing triggers, palettes with poor contrast.

We also publish a JSON Schema generated from the Zod definitions, so editors such as VS Code can autocomplete stories.

## 5. Parser

Built-in actions: movement and compass directions, look, examine, take, drop, open, close, read, use (on), give (to), show (to), talk, ask (about), say, wait. Stories can add verbs and synonyms.

The parser lowercases the input, drops filler words, finds the longest matching verb phrase, then matches the rest against things in reach.

- **Typos:** words of 4-7 letters may be off by one letter, and longer words by two. A correction is applied only if there is one possible match, and it is shown to the player.
- **Ambiguity:** "Which do you mean, the paper lantern or the stone lantern?" The next input can be just the answer.
- **Failures are specific:** an unknown verb, an unknown thing and a missing object each get their own reply. The parser never reveals the name of something the player hasn't met.
- **Hints:** `HINT` shows the first story hint whose condition is true.

## 6. Display

- Room descriptions are large and pixelated; responses are slightly smaller. Earlier text scrolls up and dims.
- Fonts are self-hosted and openly licensed. We start with Pixelify Sans for descriptions and VT323 for responses and input, then confirm by eye in phase 2.
- Characters fade in one after another. A passage never takes longer than 4 seconds, however long it is.
- Any key or tap completes the fade. If the key was a letter, it is also typed, so nothing is lost.
- Input is a flashing underscore. The up arrow recalls earlier commands.

### Tappable words

On by default on touch screens, and optional on desktop. Things in the text that can be interacted with are underlined. Tapping one shows suitable actions, and choosing one sends the same command as typing it. Exits are tappable too. The keyboard stays available on phones.

A story can hide a suggested action until a condition is met. Typing it always works.

### Settings

Text speed, tappable words, weather effects, music volume, sound effects volume, plain font, reduced motion.

## 7. Atmosphere

A mood is a weather type, a palette and a music setting. The story sets a default, rooms can override it, and rules can change it. Changes blend over about 3 seconds. The player's settings always win.

- **Weather:** `blossom`, `rain`, `snow` or `none`, with an intensity. It is drawn on a low-resolution canvas behind the text and scaled up for chunky pixels. It pauses when the tab is hidden.
- **Palettes:** background, text, dim text, accent and particle colours. Several are built in, and stories can define more.
- **Music:** generated with Web Audio from slow pads, sparse bells and a soft noise layer for rain or wind. Stories set the scale, root note, tempo, density and brightness, or supply an audio file to loop instead.
- **Starting sound:** browsers block sound until the player interacts, so music fades in after the first key or tap.

## 8. Saves, accessibility and errors

**Saves** live in the browser's local storage, one per story `id`. Each holds the state, recent text and the story `version`. If the version has changed or the save doesn't fit the story, the player is told and offered New Game. If storage is unavailable, the game still plays and says that progress won't be kept.

**Accessibility:**

- New text goes to screen readers whole and at once. The animated copy is hidden from them.
- The system's reduced-motion setting turns off the fade and weather by default.
- Built-in palettes meet a 4.5:1 contrast ratio for all text, including dim text.
- Everything works by keyboard alone, and layouts work from 320 px wide.

**Errors:** a story that fails to load shows its list of problems and returns to the story menu. If music or weather fails to start, the game carries on without it.

**Browsers:** current Chrome, Edge, Firefox and Safari, plus Safari on iOS and Chrome on Android.

## 9. Default story: The Last Blossom

### Premise

Your sister Hana has written to you. The letter got wet, and what you can still read seems to ask you to come. You step off the evening train into a mountain village on the night of its blossom festival. Nobody will admit to having seen her.

Hana is on the train you just left. She boards every evening as you step off. The letter was a goodbye: she wanted one last night here before starting a new life. She remembers the loops too, and spends her hour before your arrival leaving traces for you. The night repeats until you stop trying to bring her home, and wave.

### The letter

The smudges reverse its meaning. Each passage clears when the player learns the truth behind it, and stays clear.

| | What you can read at first | What it says |
|---|---|---|
| 1 | Please ░░░░░ come ░░ bring me home. | Please don't come to bring me home. |
| 2 | When the lanterns are lit, ░░░░ ░░ ░░░░░░░ on the evening train. | When the lanterns are lit, I'll be leaving on the evening train. |
| 3 | I want one ░░░░ night here ░░░░░░ ░░░░░░░░░ ░░░. | I want one last night here before somewhere new. |
| 4 | If you come ░░░░░░ ░░░░░ follow me. ░░░░ ░░░░. | If you come anyway, don't follow me. Just wave. |

Screen readers hear "smudged" in place of the blocks.

### Map

```
           Blossom Tree --- Bridge
                |
Tea House --- Lane --- Lantern Workshop
    |           |
Hana's Room   Platform (start)
 (upstairs)
```

### Characters

- **Mrs Ito**, who keeps the tea house. Hana rented the room upstairs and asked her to say nothing.
- **Ren**, the lantern maker, who is holding something for you.
- **The woman in the red coat**, seen at the bridge. The coat was Hana's; she gave it away because she won't need it where she's going.

### The opening moment

The train waits for one turn. The first understood command that uses a turn plays out, and then the train leaves, wherever the player is. Typos and free commands don't count.

- `LOOK AT TRAIN` shows a face at a window, turning away.
- `BOARD TRAIN` fails: the doors are already closing.
- `WAVE` ends the game (see Endings).
- `WAVE` after the train has gone gets a quiet "too late", with no reset.

### Finding the truth

1. **Bridge.** The woman in the red coat is walking away. Chasing her resets the loop. If you `WAIT`, she comes back, and talking to her reveals Hana's childhood name for you: Sparrow.
2. **Tea house.** `SAY SPARROW` wins Mrs Ito's trust. She explains what Hana asked of her, which clears **passage 1**, and gives you the key.
3. **Hana's room.** A receipt for tonight's evening train clears **passage 2**. There are offcuts of blue ribbon on the desk.
4. **Blossom tree.** Hundreds of wishes hang from it, each on a coloured ribbon. `READ BLUE WISH` finds Hana's, which clears **passage 3**.
5. **Workshop.** Once passages 1-3 are clear, Ren hands over a lantern Hana painted: a train, and a small figure on the platform with one arm raised. Examining it clears **passage 4** and sets `letter_understood`. Ren tells you to close your eyes if you want the night to begin again.
6. **Platform.** Restart the loop, then `WAVE` before the train leaves.

"Sparrow" and "blue" are knowledge the player holds, so both work in any loop as soon as they are typed. Before Ren will help, he says only that Hana's order is for someone who has stopped asking where she is.

### What resets the loop

Each one is an attempt to force the truth:

- Chasing the woman in the red coat
- Forcing the locked door to Hana's room
- Taking Hana's wish from the tree
- Asking Mrs Ito about Hana three times in one loop

The lanterns go out, a train whistle sounds, and you are stepping onto the platform again.

### Restarting by choice

`CLOSE EYES` or `RESTART` works anywhere, uses no turn and keeps every memory. It unlocks after the first reset or once `letter_understood` is set, whichever comes first, so a player who never makes a mistake can still finish. The game introduces it in the text when it unlocks. A button appears alongside tappable words.

### How the night changes

| Loop | Weather | Trace left by Hana |
|---|---|---|
| 1 | Blossom | None |
| 2 | Rain | A second cup already poured at the tea house |
| 3 | Snow | A note on the platform bench: "You're stubborn. So am I." |
| 4 onwards | Snow | A lantern at the bridge, with a tag: "Slowly, this time." |

Traces stay once they have appeared. When `letter_understood` is set, blossom returns for the final loop.

### Endings

- **Goodbye** (final): `WAVE` with the letter understood. Hana sees you and waves back. The train leaves, and the night finally carries on.
- **A Stranger's Wave** (not final): `WAVE` without understanding the letter. Someone at a window lifts a hand, and you don't know why it matters. The player can return to the platform.

With tappable words on, `WAVE` is suggested only once `letter_understood` is set.

## 10. Testing

- **Unit tests** (Vitest) for the parser, world rules, loop scopes, loader limits and validator messages.
- **Story replays:** lists of commands with expected results. *The Last Blossom* needs replays for the full solution, a solution with no accidental reset, each of the four resets, and both endings.
- **Unsafe files:** oversized ZIPs, path tricks, disguised file types and HTML in story text.
- **Browser tests** (Playwright): load, play a short example, reload and resume, on desktop and phone sizes.
- **By hand:** VoiceOver, a real phone, and how the music sounds.

## 11. Build phases

Each phase gets its own implementation plan and ends with something that works.

1. **Engine:** schema, loader, parser, world, validator and a tiny test story. Playable through tests.
2. **Display and atmosphere:** the full interface, saves, settings, weather and music, using the test story.
3. **The Last Blossom:** written, tested and tuned with real players.
4. **For authors:** a writing guide, a commented example story and the README.
