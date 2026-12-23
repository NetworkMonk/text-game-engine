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
