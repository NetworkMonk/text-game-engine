import type { Command } from './parser.ts';
import { NOWHERE, PLAYER } from './schema.ts';
import type { Direction, Effect, Mood, Rule, Story } from './schema.ts';
import { currentMood, holds, pickText, resetLoop } from './state.ts';
import type { State } from './state.ts';
import { capitalize, withA } from './words.ts';

export type OutputEvent =
  | { type: 'text'; style: 'story' | 'note' | 'error'; text: string }
  | {
      type: 'room';
      room: string;
      name: string;
      description: string;
      exits: Direction[];
      image?: { src: string; alt: string };
    }
  | { type: 'mood'; mood: Mood }
  | { type: 'reset'; loop: number; text: string }
  | { type: 'end'; ending: string | null; title: string; text: string; final: boolean }
  | { type: 'request'; what: 'new_game' | 'settings' };

/** One command being carried out. `state` is a private copy that may be changed freely. */
export interface Turn {
  story: Story;
  state: State;
  command?: Command | undefined;
  output: OutputEvent[];
  /** Effects this command may still trigger. */
  budget: number;
  /** Set by a reset or an ending: nothing else may happen this turn. */
  halted: boolean;
  /** The built-in behaviour for this command, for rules that also want it. */
  defaultAction?: () => void;
}

/** A mistake in the story that only shows while playing, such as rooms that send you to each other forever. */
export class StoryError extends Error {}

export const EFFECT_LIMIT = 50;

export function newTurn(story: Story, state: State, command?: Command): Turn {
  return { story, state, command, output: [], budget: EFFECT_LIMIT, halted: false };
}

export function say(turn: Turn, text: string, style: 'story' | 'note' = 'story'): void {
  if (text !== '') turn.output.push({ type: 'text', style, text });
}

/** Runs the first matching rule. Returns whether there was one. */
export function runFirstRule(turn: Turn, on: Rule['on']): boolean {
  const rule = turn.story.rules.find((r) => r.on === on && holds(r.when, turn));
  if (rule) applyEffects(turn, rule.do);
  return rule !== undefined;
}

/** Runs every matching rule in order. Each sees the changes made by those before it. */
export function runAllRules(turn: Turn, on: Rule['on']): void {
  for (const rule of turn.story.rules) {
    if (turn.halted) return;
    if (rule.on === on && holds(rule.when, turn)) applyEffects(turn, rule.do);
  }
}

function applyEffects(turn: Turn, effects: Effect[]): void {
  for (const effect of effects) {
    if (turn.halted) return;
    if (--turn.budget < 0) throw new StoryError(`one command set off more than ${EFFECT_LIMIT} effects`);
    applyEffect(turn, effect);
  }
}

function applyEffect(turn: Turn, effect: Effect): void {
  const { story, state } = turn;
  if (effect.say !== undefined) say(turn, pickText(effect.say, turn));
  if (effect.set) Object.assign(state.facts, effect.set);
  for (const [id, amount] of Object.entries(effect.add ?? {})) {
    state.facts[id] = (state.facts[id] as number) + amount;
  }
  if (effect.give !== undefined) state.places[effect.give] = PLAYER;
  if (effect.move) state.places[effect.move.thing] = effect.move.to;
  if (effect.remove !== undefined) state.places[effect.remove] = NOWHERE;
  if (effect.goto !== undefined) enterRoom(turn, effect.goto);
  if (effect.mood !== undefined) {
    state.moodOverride = effect.mood === 'default' ? {} : { ...state.moodOverride, ...effect.mood };
    announceMood(turn);
  }
  if (effect.default) turn.defaultAction?.();
  if (effect.reset !== undefined) {
    const text = pickText(effect.reset, turn);
    if (story.loop) {
      startNewLoop(turn, text);
    } else {
      state.ended = { ending: null, final: true };
      turn.output.push({ type: 'end', ending: null, title: 'Game over', text, final: true });
    }
    turn.halted = true;
  }
  if (effect.end !== undefined) {
    const ending = story.endings[effect.end]!;
    state.ended = { ending: effect.end, final: ending.final };
    turn.output.push({
      type: 'end',
      ending: effect.end,
      title: ending.title,
      text: pickText(ending.text, turn),
      final: ending.final,
    });
    turn.halted = true;
  }
}

export function startNewLoop(turn: Turn, text: string): void {
  resetLoop(turn.story, turn.state);
  turn.output.push({ type: 'reset', loop: turn.state.loop, text });
  openLoop(turn);
}

/** The start of any loop, including the first. */
export function openLoop(turn: Turn): void {
  say(turn, pickText(turn.story.loop?.opening, turn));
  runAllRules(turn, 'loop_start');
  if (!turn.halted) enterRoom(turn, turn.story.start);
}

export function enterRoom(turn: Turn, room: string): void {
  const { state } = turn;
  // Entering the first room of a loop is not a move, so there is nowhere to go back to.
  if (state.visitedThisLoop.length > 0 && room !== state.room) state.previous = state.room;
  state.room = room;
  state.arrival = state.visitedThisLoop.includes(room)
    ? 'this_loop'
    : state.visitedEver.includes(room)
      ? 'earlier_loop'
      : 'never';
  if (!state.visitedThisLoop.includes(room)) state.visitedThisLoop.push(room);
  if (!state.visitedEver.includes(room)) state.visitedEver.push(room);
  announceMood(turn);
  describeRoom(turn);
  runAllRules(turn, 'enter');
}

export function describeRoom(turn: Turn): void {
  const { story, state } = turn;
  const room = story.rooms[state.room]!;
  turn.output.push({
    type: 'room',
    room: state.room,
    name: room.name,
    description: pickText(room.description, turn),
    exits: Object.keys(room.exits) as Direction[],
    ...(room.image && { image: room.image }),
  });
  for (const [id, item] of Object.entries(story.items)) {
    if (state.places[id] !== state.room) continue;
    say(turn, item.here === undefined ? `There is ${withA(item.names[0]!)} here.` : pickText(item.here, turn));
  }
  for (const [id, person] of Object.entries(story.characters)) {
    if (state.places[id] !== state.room) continue;
    const standard = `${capitalize(withA(person.names[0]!))} is here.`;
    say(turn, person.here === undefined ? standard : pickText(person.here, turn));
  }
}

export function announceMood(turn: Turn): void {
  const mood = currentMood(turn.story, turn.state);
  if (JSON.stringify(mood) === JSON.stringify(turn.state.mood)) return;
  turn.state.mood = mood;
  turn.output.push({ type: 'mood', mood });
}
