import type { Direction } from './schema.ts';
import { DIRECTION_WORDS, NEVER_CORRECT, PERSON_WORDS, THING_WORDS } from './vocabulary.ts';
import type { VerbSpec } from './vocabulary.ts';
import { capitalize, correct, keywords, sameWords, tokenize, withThe } from './words.ts';

export interface Nameable {
  id: string;
  kind: 'item' | 'scenery' | 'character';
  names: string[];
  adjectives?: string[] | undefined;
  topics?: Record<string, { names: string[] }> | undefined;
}

export interface Command {
  action: string;
  target?: string;
  with?: string;
  /** A topic id when the character knows the topic, otherwise the player's own words. */
  topic?: string;
  direction?: Direction;
}

export interface ParseContext {
  verbs: Record<string, VerbSpec>;
  /** What the player can refer to right now. */
  here: Nameable[];
  /** Things met before that are not here. Anything unmet must be left out, so its name can't leak. */
  elsewhere: Nameable[];
  exits: { direction: Direction; names: string[] }[];
  pending?: Pending | null;
  /** What "it" and "her" mean. */
  recent?: Recent;
  /** The way back to the room the player came from, if there is one. */
  back?: Direction | undefined;
}

/** The last thing and the last person a command mentioned. */
export interface Recent {
  thing: string | null;
  person: string | null;
}

/** A command split into its parts, before names are matched to things. */
interface Parts {
  action: string;
  target: string[];
  second: string[] | null;
  chosen: { target?: string; with?: string };
}

/** A question the player has been asked, which their next input may answer. */
export interface Pending extends Parts {
  slot: 'target' | 'with';
  choices: string[];
}

export type ParseResult =
  | { kind: 'command'; command: Command; corrections: string[] }
  | { kind: 'question'; message: string; pending: Pending }
  | { kind: 'failure'; reason: FailureReason; message: string };

export type FailureReason =
  | 'empty' | 'unknown_verb' | 'unknown_pronoun' | 'unknown_thing' | 'not_here' | 'missing_object' | 'unknown_exit';

export function parse(input: string, context: ParseContext): ParseResult {
  const words = keywords(input);
  if (words.length === 0) return failure('empty', 'Type what you want to do, or HELP for ideas.');

  if (context.pending) {
    const { choices, slot, ...parts } = context.pending;
    const options = context.here.filter((thing) => choices.includes(thing.id));
    const matches = options.filter((thing) => words.every((word) => vocabulary(thing).has(word)));
    if (matches.length === 1) {
      const chosen = { ...parts.chosen, [slot]: matches[0]!.id };
      return resolve({ ...parts, chosen }, context, []);
    }
    if (matches.length > 1) return question(parts, slot, matches);
  }

  const typed = [...words];
  const corrections: string[] = [];
  let verb = matchVerb(words, context.verbs);
  if (!verb) {
    const known = [
      ...Object.values(context.verbs).flatMap((v) => v.words.map((phrase) => keywords(phrase)[0]!)),
      ...Object.keys(DIRECTION_WORDS),
    ];
    const fixed = NEVER_CORRECT.has(words[0]!) ? undefined : correct(words[0]!, known);
    if (fixed) {
      words[0] = fixed;
      verb = matchVerb(words, context.verbs);
      if (verb) corrections.push(fixed);
    }
  }
  if (!verb) {
    return failure('unknown_verb', `I don't know how to "${words[0]}". Type HELP for things you can do.`);
  }

  const { action, rest } = verb;
  const spec = context.verbs[action]!;
  if (action === 'back') {
    if (!context.back) return failure('unknown_exit', "You can't go back from here.");
    return { kind: 'command', command: { action: 'go', direction: context.back }, corrections };
  }
  if (spec.object === 'none') return { kind: 'command', command: { action }, corrections };
  if (spec.object === 'exit') return resolveExit(action, rest, context, corrections);
  if (spec.object === 'text') {
    // Speech keeps its filler words: "say please" is not "say".
    const verbEnd = typed[typed.length - rest.length - 1]!;
    const all = tokenize(input);
    return resolveSpeech(action, all.slice(all.indexOf(verbEnd) + 1), context, corrections);
  }
  if (action === 'look' && rest.length > 0) {
    return resolve({ action: 'examine', target: rest, second: null, chosen: {} }, context, corrections);
  }
  if (action === 'talk' && rest.includes('about')) {
    return resolve({ action: 'ask', ...split(rest, context.verbs['ask']!), chosen: {} }, context, corrections);
  }
  return resolve({ action, ...split(rest, spec), chosen: {} }, context, corrections);
}

/** Finds the longest verb phrase the input starts with. A bare direction counts as "go". */
function matchVerb(
  words: string[],
  verbs: Record<string, VerbSpec>,
): { action: string; rest: string[] } | undefined {
  let best: { action: string; length: number } | undefined;
  for (const [action, spec] of Object.entries(verbs)) {
    for (const phrase of spec.words) {
      const verb = keywords(phrase);
      if (verb.length > (best?.length ?? 0) && sameWords(verb, words.slice(0, verb.length))) {
        best = { action, length: verb.length };
      }
    }
  }
  if (best) return { action: best.action, rest: words.slice(best.length) };
  if (words.length === 1 && Object.hasOwn(DIRECTION_WORDS, words[0]!) && verbs['go']) {
    return { action: 'go', rest: words };
  }
  return undefined;
}

function split(words: string[], spec: VerbSpec): { target: string[]; second: string[] | null } {
  const { second } = spec;
  if (!second) return { target: words, second: null };
  const isLink = (word: string) => second.after.includes(word);
  // "give letter to hana to ren": the last link word is the one that matters, except in "ask".
  const at = second.kind === 'topic' ? words.findIndex(isLink) : words.findLastIndex(isLink);
  if (at === -1) return { target: words, second: null };
  return { target: words.slice(0, at), second: words.slice(at + 1) };
}

function resolve(parts: Parts, context: ParseContext, corrections: string[]): ParseResult {
  const { action } = parts;
  const spec = context.verbs[action]!;
  const command: Command = { action };

  const target = resolveSlot('target', parts.target, spec.object === 'required');
  if (typeof target === 'object') return target;
  if (target !== undefined) command.target = target;

  if (spec.second?.kind === 'thing') {
    const other = resolveSlot('with', parts.second ?? [], spec.second.required || parts.second !== null);
    if (typeof other === 'object') return other;
    if (other !== undefined) command.with = other;
  }
  if (spec.second?.kind === 'topic') {
    const person = context.here.find((thing) => thing.id === command.target);
    if (!parts.second?.length) {
      const whom = person ? withThe(person.names[0]!) : 'them';
      return failure('missing_object', `What do you want to ask ${whom} about?`);
    }
    command.topic = matchTopic(parts.second, person);
  }
  return { kind: 'command', command, corrections };

  function resolveSlot(slot: 'target' | 'with', words: string[], required: boolean) {
    const chosen = parts.chosen[slot];
    if (chosen !== undefined) return chosen;
    if (words.length === 0) {
      if (!required) return undefined;
      const people = context.here.filter((thing) => thing.kind === 'character');
      if (spec.person === slot && people.length === 1) return people[0]!.id;
      return failure('missing_object', missingObject(action, slot, spec));
    }
    const found = matchThing(words, context, corrections);
    if (Array.isArray(found)) return question(parts, slot, found);
    return found;
  }
}

/** Returns the id of the one match, several matches to choose from, or a failure. */
function matchThing(
  words: string[],
  context: ParseContext,
  corrections: string[],
): string | Nameable[] | Extract<ParseResult, { kind: 'failure' }> {
  const { here, elsewhere } = context;
  if (words.length === 1) {
    const meant = matchPronoun(words[0]!, context);
    if (meant) return meant;
  }
  const known = [...here, ...elsewhere].flatMap((thing) => [...vocabulary(thing)]);
  const fixed = words.map((word) => (known.includes(word) ? word : (correct(word, known) ?? word)));
  const newCorrections = fixed.filter((word, i) => word !== words[i]);

  const matches = here.filter((thing) => fits(fixed, thing));
  if (matches.length > 0) {
    corrections.push(...newCorrections);
    if (matches.length === 1) return matches[0]!.id;
    const exact = matches.filter((thing) => thing.names.some((name) => sameWords(keywords(name), fixed)));
    return exact.length === 1 ? exact[0]!.id : matches;
  }
  const away = elsewhere.find((thing) => fits(fixed, thing));
  if (away) {
    const verb = away.kind === 'scenery' ? `can't see ${withThe(away.names[0]!)}` : undefined;
    const message = verb ? `You ${verb} from here.` : `${capitalize(withThe(away.names[0]!))} isn't here.`;
    return failure('not_here', message);
  }
  return failure('unknown_thing', `You don't see any "${words.join(' ')}" here.`);
}

/** "it" is the last thing mentioned. "her" is the last person, or the only one here. */
function matchPronoun(
  word: string,
  { here, recent }: ParseContext,
): string | Extract<ParseResult, { kind: 'failure' }> | undefined {
  if (!PERSON_WORDS.has(word) && !THING_WORDS.has(word)) return undefined;
  const isHere = (id: string | null | undefined) => here.some((thing) => thing.id === id);
  if (PERSON_WORDS.has(word)) {
    if (isHere(recent?.person)) return recent!.person!;
    const people = here.filter((thing) => thing.kind === 'character');
    if (people.length === 1) return people[0]!.id;
  }
  if (THING_WORDS.has(word) && isHere(recent?.thing)) return recent!.thing!;
  return failure('unknown_pronoun', `It isn't clear who or what "${word}" is.`);
}

/** Every word must belong to the thing, and at least one must be a noun: "paper" alone isn't a lantern. */
function fits(words: string[], thing: Nameable): boolean {
  const nouns = new Set(thing.names.map((name) => keywords(name).at(-1)!));
  const all = vocabulary(thing);
  return words.every((word) => all.has(word)) && words.some((word) => nouns.has(word));
}

function vocabulary(thing: Nameable): Set<string> {
  return new Set([...thing.names, ...(thing.adjectives ?? [])].flatMap(keywords));
}

function matchTopic(words: string[], person: Nameable | undefined): string {
  for (const [id, topic] of Object.entries(person?.topics ?? {})) {
    if (topic.names.some((name) => sameWords(keywords(name), words))) return id;
  }
  return words.join(' ');
}

/** "say sparrow to ito" speaks to Mrs Ito, but "say welcome to nowhere" is just speech. */
function resolveSpeech(
  action: string,
  words: string[],
  context: ParseContext,
  corrections: string[],
): ParseResult {
  if (words.length === 0) return failure('missing_object', 'What do you want to say?');
  const at = words.lastIndexOf('to');
  if (at > 0) {
    const listener = keywords(words.slice(at + 1).join(' '));
    const listeners = context.here.filter((thing) => fits(listener, thing));
    if (listeners.length === 1) {
      const command = { action, topic: words.slice(0, at).join(' '), target: listeners[0]!.id };
      return { kind: 'command', command, corrections };
    }
  }
  return { kind: 'command', command: { action, topic: words.join(' ') }, corrections };
}

function resolveExit(
  action: string,
  words: string[],
  context: ParseContext,
  corrections: string[],
): ParseResult {
  if (words.length === 0) return failure('missing_object', 'Which way do you want to go?');
  const exitWords = context.exits.flatMap((exit) => exit.names.flatMap(keywords));
  const known = [...exitWords, ...Object.keys(DIRECTION_WORDS)];
  const fixed = words.map((word) => (known.includes(word) ? word : (correct(word, known) ?? word)));

  let directions: Direction[] = [];
  if (fixed.length === 1 && Object.hasOwn(DIRECTION_WORDS, fixed[0]!)) {
    directions = [DIRECTION_WORDS[fixed[0]!]!];
  } else {
    directions = context.exits
      .filter((exit) => exit.names.some((name) => fits(fixed, { id: '', kind: 'scenery', names: [name] })))
      .map((exit) => exit.direction);
  }
  if (directions.length === 1) {
    corrections.push(...fixed.filter((word, i) => word !== words[i]));
    return { kind: 'command', command: { action, direction: directions[0]! }, corrections };
  }
  if (directions.length > 1) {
    return failure('unknown_exit', `Do you mean ${list(directions)}?`);
  }
  return failure('unknown_exit', `You don't see a way to "${words.join(' ')}" from here.`);
}

function question(parts: Parts, slot: 'target' | 'with', things: Nameable[]): ParseResult & { kind: 'question' } {
  const { action, target, second, chosen } = parts;
  return {
    kind: 'question',
    message: `Which do you mean, ${list(things.map((thing) => withThe(thing.names[0]!)))}?`,
    pending: { action, target, second, chosen, slot, choices: things.map((thing) => thing.id) },
  };
}

function missingObject(action: string, slot: 'target' | 'with', spec: VerbSpec): string {
  const people: Record<string, string> = { talk: 'talk to', ask: 'ask', give: 'give it to', show: 'show it to' };
  if (spec.person === slot) return `Who do you want to ${people[action] ?? action}?`;
  if (slot === 'with') return `What do you want to ${action} it ${spec.second?.after[0] ?? 'with'}?`;
  return `What do you want to ${spec.words[0]}?`;
}

function failure(reason: FailureReason, message: string): Extract<ParseResult, { kind: 'failure' }> {
  return { kind: 'failure', reason, message };
}

function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`;
}
