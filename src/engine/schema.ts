import { z } from 'zod';

export const DIRECTIONS = [
  'north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest',
  'up', 'down', 'in', 'out',
] as const;
export type Direction = (typeof DIRECTIONS)[number];

const id = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, 'ids use lowercase letters, numbers and underscores, and start with a letter');
const name = z.string().trim().min(1).max(80);
const names = z.array(name).min(1);
const factValue = z.union([z.boolean(), z.number(), z.string().max(200)]);
export type FactValue = z.infer<typeof factValue>;

export type Seen = 'never' | 'this_loop' | 'earlier_loop';

export interface Condition {
  room?: string | undefined;
  action?: string | undefined;
  target?: string | undefined;
  with?: string | undefined;
  topic?: string | undefined;
  /** For the action "go". True even where there is no exit that way. */
  direction?: Direction | undefined;
  has?: string | undefined;
  facts?: Record<string, FactValue> | undefined;
  remembers?: string | string[] | undefined;
  loop?: { min?: number | undefined; max?: number | undefined } | undefined;
  seen?: Seen | undefined;
  any?: Condition[] | undefined;
  not?: Condition | undefined;
}

const condition: z.ZodType<Condition> = z.lazy(() =>
  z.strictObject({
    room: id.optional(),
    action: id.optional(),
    target: id.optional(),
    with: id.optional(),
    topic: z.string().optional(),
    direction: z.enum(DIRECTIONS).optional(),
    has: id.optional(),
    facts: z.record(id, factValue).optional(),
    remembers: z.union([id, z.array(id).min(1)]).optional(),
    loop: z
      .strictObject({ min: z.int().min(1).optional(), max: z.int().min(1).optional() })
      .optional(),
    seen: z.enum(['never', 'this_loop', 'earlier_loop']).optional(),
    any: z.array(condition).min(1).optional(),
    not: condition.optional(),
  }),
);

const text = z.union([
  z.string(),
  z.array(z.strictObject({ when: condition.optional(), text: z.string() })).min(1),
]);
export type Text = z.infer<typeof text>;

const mood = z.strictObject({
  weather: z.enum(['none', 'blossom', 'rain', 'snow']).optional(),
  intensity: z.number().min(0).max(1).optional(),
  palette: id.optional(),
  music: id.optional(),
});
export type Mood = z.infer<typeof mood>;

const effect = z
  .strictObject({
    say: text.optional(),
    set: z.record(id, factValue).optional(),
    add: z.record(id, z.number()).optional(),
    give: id.optional(),
    move: z.strictObject({ thing: id, to: id }).optional(),
    remove: id.optional(),
    goto: id.optional(),
    mood: z.union([z.literal('default'), mood]).optional(),
    reset: text.optional(),
    end: id.optional(),
    default: z.literal(true).optional(),
  })
  .refine((e) => Object.keys(e).length === 1, 'each effect must do exactly one thing');
export type Effect = z.infer<typeof effect>;

const exit = z.strictObject({
  to: id,
  names: names.optional(),
  when: condition.optional(),
  blocked: text.optional(),
});

const scenery = z.strictObject({
  names,
  adjectives: z.array(name).optional(),
  description: text,
  read: text.optional(),
  when: condition.optional(),
});

const room = z.strictObject({
  name,
  description: text,
  exits: z.partialRecord(z.enum(DIRECTIONS), exit).default({}),
  scenery: z.record(id, scenery).default({}),
  mood: mood.optional(),
  image: z.strictObject({ src: z.string(), alt: z.string().min(1) }).optional(),
});

const item = z.strictObject({
  names,
  adjectives: z.array(name).optional(),
  description: text,
  read: text.optional(),
  here: text.optional(),
  at: id,
  carry: z.boolean().default(true),
});

const character = z.strictObject({
  names,
  adjectives: z.array(name).optional(),
  description: text,
  here: text.optional(),
  at: id,
  greeting: text.optional(),
  topics: z.record(id, z.strictObject({ names, reply: text })).default({}),
  unknown: text.optional(),
});

const verb = z.strictObject({
  words: names,
  object: z.enum(['none', 'optional', 'required']).default('optional'),
  reply: text.optional(),
  /** Which things offer this verb when tapped, and from when. Typing it always works. */
  suggest: z.strictObject({ on: z.array(id).min(1), when: condition.optional() }).optional(),
});

const colour = z.string().regex(/^#[0-9a-f]{6}$/i, 'colours look like #1a2b3c');
const palette = z.strictObject({
  background: colour,
  text: colour,
  dim: colour,
  accent: colour,
  particle: colour,
});
export type Palette = z.infer<typeof palette>;

const music = z.union([
  z.strictObject({ file: z.string() }),
  z.strictObject({
    scale: z.enum(['major', 'minor', 'pentatonic', 'dorian']),
    root: z.string().regex(/^[A-G]#?[1-5]$/, 'root notes look like C3 or F#2'),
    tempo: z.number().min(20).max(120),
    density: z.number().min(0).max(1),
    brightness: z.number().min(0).max(1),
  }),
]);
export type Music = z.infer<typeof music>;

const rule = z.strictObject({
  on: z.enum(['action', 'enter', 'turn', 'loop_start']).default('action'),
  when: condition.default({}),
  do: z.array(effect).min(1),
});
export type Rule = z.infer<typeof rule>;

export const storySchema = z.strictObject({
  $schema: z.string().optional(),
  format: z.literal(1),
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'story ids look like my-story'),
  version: z.string().min(1).max(40),
  title: z.string().min(1).max(120),
  author: z.string().min(1).max(120),
  intro: text.optional(),
  start: id,
  mood: mood.default({}),
  facts: z
    .record(id, z.strictObject({ scope: z.enum(['resets', 'remembered']), initial: factValue }))
    .default({}),
  rooms: z.record(id, room),
  items: z.record(id, item).default({}),
  characters: z.record(id, character).default({}),
  verbs: z.record(id, verb).default({}),
  palettes: z.record(id, palette).default({}),
  music: z.record(id, music).default({}),
  rules: z.array(rule).default([]),
  hints: z.array(z.strictObject({ when: condition.optional(), text: z.string() })).default([]),
  endings: z
    .record(id, z.strictObject({ title: z.string().min(1), text, final: z.boolean().default(true) }))
    .default({}),
  loop: z
    .strictObject({
      opening: text.optional(),
      restart: z
        .strictObject({
          words: names,
          when: condition.optional(),
          introduce: text.optional(),
          text: text.optional(),
        })
        .optional(),
    })
    .optional(),
});
export type Story = z.infer<typeof storySchema>;
/** A story as written in the file, before defaults are filled in. */
export type StoryInput = z.input<typeof storySchema>;

/** The two places that are not rooms. */
export const PLAYER = 'player';
export const NOWHERE = 'nowhere';

export interface Problem {
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

type Issue = z.core.$ZodIssue;

/** Turns Zod's report into one plain message per problem. */
export function schemaProblems(error: z.ZodError): Problem[] {
  return error.issues.flatMap((issue) => flatten(issue, []));
}

function flatten(issue: Issue, parent: PropertyKey[]): Problem[] {
  const path = [...parent, ...issue.path];
  if (issue.code === 'invalid_union') {
    // Report the option that got furthest into the data: it's the one the author meant.
    const depth = (issues: Issue[]) => Math.max(0, ...issues.map((i) => i.path.length));
    const best = [...issue.errors].sort((a, b) => depth(b) - depth(a))[0];
    if (best && depth(best) > 0) return best.flatMap((inner) => flatten(inner, path));
  }
  if (issue.code === 'invalid_key') {
    return issue.issues.map((inner) => error(path, inner.message));
  }
  return [error(path, issue.message)];
}

function error(path: PropertyKey[], message: string): Problem {
  return { severity: 'error', path: path.map(String).join('.') || 'story', message };
}
