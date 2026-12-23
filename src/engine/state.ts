import type { Command, Nameable, Pending, Recent } from './parser.ts';
import { PLAYER } from './schema.ts';
import type { Condition, FactValue, Mood, Seen, Story, Text } from './schema.ts';
import { keywords, sameWords, tokenize } from './words.ts';

/** Everything that changes during play. Plain JSON, so it can be saved as it is. */
export interface State {
  storyId: string;
  storyVersion: string;

  // Returns to the start with every loop.
  room: string;
  /** The room the player came from, for "go back". */
  previous: string | null;
  /** Where each item and character is: a room id, "player" or "nowhere". */
  places: Record<string, string>;
  visitedThisLoop: string[];
  /** What the player knew of the current room when they walked in. */
  arrival: Seen;
  turns: number;
  /** Mood set by rules, which wins over the story's and the room's. */
  moodOverride: Mood;
  pending: Pending | null;
  recent: Recent;

  // Survives every loop.
  loop: number;
  visitedEver: string[];
  met: string[];
  restartUnlocked: boolean;

  /** Facts of both kinds. Their scope in the story decides which survive. */
  facts: Record<string, FactValue>;
  /** The mood last announced. */
  mood: Mood | null;
  ended: { ending: string | null; final: boolean } | null;
}

export function createState(story: Story): State {
  return {
    storyId: story.id,
    storyVersion: story.version,
    ...freshLoop(story),
    loop: 1,
    visitedEver: [],
    met: [],
    restartUnlocked: false,
    facts: Object.fromEntries(Object.entries(story.facts).map(([id, fact]) => [id, fact.initial])),
    mood: null,
    ended: null,
  };
}

/** Puts the world back, keeping only what is remembered. */
export function resetLoop(story: Story, state: State): void {
  Object.assign(state, freshLoop(story));
  state.loop += 1;
  state.ended = null;
  for (const [id, fact] of Object.entries(story.facts)) {
    if (fact.scope === 'resets') state.facts[id] = fact.initial;
  }
}

function freshLoop(story: Story) {
  const movable = { ...story.items, ...story.characters };
  return {
    room: story.start,
    previous: null,
    places: Object.fromEntries(Object.entries(movable).map(([id, thing]) => [id, thing.at])),
    visitedThisLoop: [],
    arrival: 'never' as Seen,
    turns: 0,
    moodOverride: {},
    pending: null,
    recent: { thing: null, person: null },
  };
}

export interface View {
  story: Story;
  state: State;
  command?: Command | undefined;
}

/** True when everything listed in the condition is true. */
export function holds(when: Condition | undefined, view: View): boolean {
  if (!when) return true;
  const { state, command } = view;
  if (when.room !== undefined && when.room !== state.room) return false;
  if (when.action !== undefined && when.action !== command?.action) return false;
  if (when.target !== undefined && when.target !== command?.target) return false;
  if (when.with !== undefined && when.with !== command?.with) return false;
  if (when.topic !== undefined && !sameTopic(when.topic, command?.topic)) return false;
  if (when.direction !== undefined && when.direction !== command?.direction) return false;
  if (when.has !== undefined && state.places[when.has] !== PLAYER) return false;
  if (when.seen !== undefined && when.seen !== state.arrival) return false;
  if (when.loop?.min !== undefined && state.loop < when.loop.min) return false;
  if (when.loop?.max !== undefined && state.loop > when.loop.max) return false;
  if (Object.entries(when.facts ?? {}).some(([id, value]) => state.facts[id] !== value)) return false;
  if ([when.remembers ?? []].flat().some((id) => !state.facts[id])) return false;
  if (when.any && !when.any.some((inner) => holds(inner, view))) return false;
  if (when.not && holds(when.not, view)) return false;
  return true;
}

/** Matches a topic id, or spoken words whatever their punctuation and filler words. */
function sameTopic(wanted: string, given: string | undefined): boolean {
  if (given === undefined) return false;
  if (wanted === given || sameWords(tokenize(wanted), tokenize(given))) return true;
  const [a, b] = [keywords(wanted), keywords(given)];
  return a.length > 0 && sameWords(a, b);
}

/** The first variant that applies, or nothing if none does. */
export function pickText(text: Text | undefined, view: View): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  return text.find((variant) => holds(variant.when, view))?.text ?? '';
}

/** Everything the player can refer to: what they carry and what is in the room. */
export function thingsHere(story: Story, state: State): Nameable[] {
  const present = (id: string) => state.places[id] === state.room || state.places[id] === PLAYER;
  const scenery = Object.entries(story.rooms[state.room]!.scenery);
  return [
    ...allMovable(story).filter((thing) => present(thing.id)),
    ...scenery
      .filter(([, thing]) => holds(thing.when, { story, state }))
      .map(([id, thing]) => ({ id, kind: 'scenery' as const, names: thing.names, adjectives: thing.adjectives })),
  ];
}

/** Things the player has come across that are not here now. */
export function thingsElsewhere(story: Story, state: State): Nameable[] {
  const here = new Set(thingsHere(story, state).map((thing) => thing.id));
  const scenery = Object.values(story.rooms).flatMap((room) =>
    Object.entries(room.scenery).map(([id, thing]) => ({
      id, kind: 'scenery' as const, names: thing.names, adjectives: thing.adjectives,
    })),
  );
  return [...allMovable(story), ...scenery].filter((thing) => state.met.includes(thing.id) && !here.has(thing.id));
}

function allMovable(story: Story): Nameable[] {
  return [
    ...Object.entries(story.items).map(([id, item]) => ({
      id, kind: 'item' as const, names: item.names, adjectives: item.adjectives,
    })),
    ...Object.entries(story.characters).map(([id, person]) => ({
      id, kind: 'character' as const, names: person.names, adjectives: person.adjectives, topics: person.topics,
    })),
  ];
}

/** The story's mood, then the room's, then whatever rules have changed. */
export function currentMood(story: Story, state: State): Mood {
  return { ...story.mood, ...story.rooms[state.room]!.mood, ...state.moodOverride };
}
