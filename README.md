# Text Game Engine

A calm, good-looking player for typed text adventures, and a way to write your own without any code.

![The opening of The Last Blossom: large pixel lettering on a dark violet evening, with petals falling behind the words](docs/images/platform.png)

The first games I wrote were text adventures in BASIC: a description of where you are, some things to look at, and a few ways out. This is that idea again, on a better screen. Words fade in a letter at a time. Blossom, rain or snow falls behind them. The music is composed as you play.

It opens with **The Last Blossom**, a mystery that takes ten to fifteen minutes. Your sister has sent you a letter, the rain has got to it, and nobody in her village will admit to having seen her.

## Play it

**[Play it in your browser](https://the-last-blossom.jamesplant.me/)**, with nothing to install.

To run it yourself, you need [Node.js](https://nodejs.org) 22.13 or later.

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

When you push to `main`, GitHub runs the unit tests and the type check. Railway hosts the game as a static site and publishes the new version.

| Folder | What's in it |
|---|---|
| `src/engine` | Story format, loader, parser and rules |
| `src/ui` | Everything on the page |
| `src/atmosphere` | Weather, colour and music |
| `stories` | The Last Blossom, The Moonflower, and a tiny story used by the tests |
| `docs` | The guide, the design and the plans it was built from |

The [design document](docs/superpowers/specs/2026-12-23-text-game-engine-design.md) explains the decisions in more depth. **It gives away the whole of The Last Blossom**, and so does everything in `docs/story`, so play first.

## Licence and credits

The code and the stories are under the [MIT licence](LICENSE).

The lettering is [Jersey 10](https://fonts.google.com/specimen/Jersey+10) and [VT323](https://fonts.google.com/specimen/VT323), both under the SIL Open Font License.
