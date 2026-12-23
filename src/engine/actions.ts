import { PLAYER } from './schema.ts';
import { holds, pickText } from './state.ts';
import { describeRoom, enterRoom, say } from './turn.ts';
import type { Turn } from './turn.ts';
import { capitalize, withA, withThe } from './words.ts';

type Action = (turn: Turn) => void;

/** What each verb does when no rule in the story says otherwise. */
const ACTIONS: Record<string, Action> = {
  go(turn) {
    const { story, state, command } = turn;
    const exit = story.rooms[state.room]!.exits[command!.direction!];
    if (!exit) return say(turn, "You can't go that way.");
    if (!holds(exit.when, turn)) return say(turn, pickText(exit.blocked, turn) || "You can't go that way.");
    enterRoom(turn, exit.to);
  },

  /** Asking to look always gives the full description, not the short one for a room you know. */
  look(turn) {
    const { arrival } = turn.state;
    turn.state.arrival = 'never';
    describeRoom(turn);
    turn.state.arrival = arrival;
  },

  examine(turn) {
    const { description, name } = target(turn);
    say(turn, pickText(description, turn) || `You see nothing special about ${name}.`);
  },

  take(turn) {
    const { story, state, command } = turn;
    const { name, kind } = target(turn);
    const id = command!.target!;
    if (state.places[id] === PLAYER) return say(turn, `You already have ${name}.`);
    if (kind !== 'item' || !story.items[id]!.carry) return say(turn, `You can't take ${name}.`);
    state.places[id] = PLAYER;
    say(turn, `You take ${name}.`);
  },

  drop(turn) {
    const { state, command } = turn;
    const { name } = target(turn);
    if (state.places[command!.target!] !== PLAYER) return say(turn, `You don't have ${name}.`);
    state.places[command!.target!] = state.room;
    say(turn, `You put down ${name}.`);
  },

  open: (turn) => say(turn, `You can't open ${target(turn).name}.`),
  close: (turn) => say(turn, `You can't close ${target(turn).name}.`),
  use: (turn) => say(turn, `You can't see how ${target(turn).name} would help.`),

  read(turn) {
    const { read, name } = target(turn);
    say(turn, pickText(read, turn) || `There is nothing to read on ${name}.`);
  },

  give: refuseOffer,
  show: refuseOffer,

  talk(turn) {
    const { greeting, name } = target(turn);
    say(turn, pickText(greeting, turn) || `${capitalize(name)} has nothing to say.`);
  },

  ask(turn) {
    const { name, topics, unknown } = target(turn);
    const topic = turn.command!.topic!;
    const known = topics && Object.hasOwn(topics, topic) ? topics[topic] : undefined;
    say(turn, pickText(known?.reply, turn) || pickText(unknown, turn) || `${capitalize(name)} can't tell you about that.`);
  },

  say: (turn) => say(turn, `You say "${turn.command!.topic}". Nothing happens.`),
  wait: (turn) => say(turn, 'Time passes.'),
};

/** Free commands: they never use a turn. */
export const FREE_ACTIONS: Record<string, Action> = {
  inventory(turn) {
    const { story, state } = turn;
    const carried = Object.entries(story.items).filter(([id]) => state.places[id] === PLAYER);
    const names = carried.map(([, item]) => withA(item.names[0]!)).join(', ');
    say(turn, names ? `You are carrying ${names}.` : 'You are carrying nothing.', 'note');
  },

  help(turn) {
    const restart = turn.state.restartUnlocked ? turn.story.loop?.restart?.words[0] : undefined;
    const lines = [
      'Type what you want to do. For example: LOOK, NORTH, EXAMINE DOOR, TAKE KEY, READ LETTER, TALK TO GUARD, ASK GUARD ABOUT KEY, WAIT.',
      'INVENTORY lists what you carry. HINT gives you a nudge.',
      ...(restart ? [`${restart.toUpperCase()} begins again with everything you remember.`] : []),
      'NEW GAME forgets everything.',
    ];
    say(turn, lines.join('\n'), 'note');
  },

  hint(turn) {
    const hint = turn.story.hints.find((h) => holds(h.when, turn));
    say(turn, hint?.text ?? 'There are no hints right now.', 'note');
  },

  save: (turn) => say(turn, 'Your progress is saved as you play.', 'note'),
  settings: (turn) => void turn.output.push({ type: 'request', what: 'settings' }),
  new_game: (turn) => void turn.output.push({ type: 'request', what: 'new_game' }),
};

export function defaultAction(turn: Turn): void {
  const { action } = turn.command!;
  if (Object.hasOwn(ACTIONS, action)) return ACTIONS[action]!(turn);
  say(turn, pickText(turn.story.verbs[action]?.reply, turn) || 'Nothing happens.');
}

function refuseOffer(turn: Turn): void {
  const { state, command } = turn;
  const { name } = target(turn);
  if (state.places[command!.target!] !== PLAYER) return say(turn, `You don't have ${name}.`);
  const other = describe(turn, command!.with!);
  say(turn, `${capitalize(other.name)} ${other.kind === 'character' ? "isn't interested" : "doesn't react"}.`);
}

function target(turn: Turn) {
  return describe(turn, turn.command!.target!);
}

function describe(turn: Turn, id: string) {
  const { story, state } = turn;
  if (Object.hasOwn(story.characters, id)) {
    const { names, description, greeting, topics, unknown } = story.characters[id]!;
    return { kind: 'character', name: withThe(names[0]!), description, greeting, topics, unknown } as const;
  }
  const isItem = Object.hasOwn(story.items, id);
  const { names, description, read } = isItem ? story.items[id]! : story.rooms[state.room]!.scenery[id]!;
  const kind: 'item' | 'scenery' = isItem ? 'item' : 'scenery';
  return {
    kind, name: withThe(names[0]!), description, read,
    greeting: undefined, topics: undefined, unknown: undefined,
  };
}
