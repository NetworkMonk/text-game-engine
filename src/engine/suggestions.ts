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
