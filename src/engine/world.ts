import { defaultAction, FREE_ACTIONS } from './actions.ts';
import { parse } from './parser.ts';
import type { Command, ParseContext } from './parser.ts';
import type { Direction, Story } from './schema.ts';
import { createState, holds, pickText, thingsElsewhere, thingsHere } from './state.ts';
import type { State } from './state.ts';
import { announceMood, describeRoom, newTurn, openLoop, runAllRules, runFirstRule, say, startNewLoop, StoryError } from './turn.ts';
import type { OutputEvent, Turn } from './turn.ts';
import { verbTable } from './vocabulary.ts';

export interface StepResult {
  state: State;
  output: OutputEvent[];
}

const MAX_INPUT = 200;

/** Starts a new game. */
export function begin(story: Story): StepResult {
  const state = createState(story);
  return guard(state, () => {
    const turn = newTurn(story, state);
    say(turn, pickText(story.intro, turn));
    openLoop(turn);
    return finish(turn);
  });
}

/** Describes where the player is, for picking up a saved game. Nothing in the story moves on. */
export function resume(story: Story, state: State): OutputEvent[] {
  const turn = newTurn(story, { ...structuredClone(state), mood: null, arrival: 'never' });
  announceMood(turn);
  if (!state.ended) describeRoom(turn);
  return turn.output;
}

/** Carries out one line of input. Pure: the state passed in is never changed. */
export function step(story: Story, state: State, input: string): StepResult {
  return guard(state, () => {
    const turn = newTurn(story, structuredClone(state));
    const context = parseContext(story, turn.state);
    turn.state.pending = null;
    const result = parse(input.slice(0, MAX_INPUT), context);

    if (result.kind !== 'command') {
      if (state.ended) say(turn, endedMessage(story, state), 'note');
      else say(turn, result.message, 'note');
      if (result.kind === 'question') turn.state.pending = result.pending;
      return finish(turn);
    }
    if (result.corrections.length > 0) say(turn, `(Reading that as "${result.corrections.join(' ')}".)`, 'note');

    const { command } = result;
    turn.command = command;
    remember(turn.state, story, command);
    if (command.action === 'restart') {
      startNewLoop(turn, pickText(story.loop?.restart?.text, turn));
    } else if (Object.hasOwn(FREE_ACTIONS, command.action)) {
      FREE_ACTIONS[command.action]!(turn);
    } else {
      turn.state.turns += 1;
      turn.defaultAction = () => defaultAction(turn);
      if (!runFirstRule(turn, 'action')) defaultAction(turn);
      if (!turn.halted) runAllRules(turn, 'turn');
    }
    return finish(turn);
  });
}

function parseContext(story: Story, state: State): ParseContext {
  const verbs = verbTable(story);
  if (state.ended) {
    const allowed = state.ended.final ? ['new_game', 'settings'] : ['restart', 'new_game', 'settings'];
    return {
      verbs: Object.fromEntries(Object.entries(verbs).filter(([id]) => allowed.includes(id))),
      here: [], elsewhere: [], exits: [],
    };
  }
  if (!state.restartUnlocked) delete verbs['restart'];
  return {
    verbs,
    here: thingsHere(story, state),
    elsewhere: thingsElsewhere(story, state),
    exits: Object.entries(story.rooms[state.room]!.exits).map(([direction, exit]) => ({
      direction: direction as Direction,
      names: exit.names ?? [],
    })),
    pending: state.pending,
    recent: state.recent,
    back: wayBack(story, state),
  };
}

/** Notes what "it" and "her" will mean in the next command. */
function remember(state: State, story: Story, command: Command): void {
  for (const id of [command.target, command.with]) {
    if (id === undefined) continue;
    state.recent = Object.hasOwn(story.characters, id)
      ? { ...state.recent, person: id }
      : { ...state.recent, thing: id };
  }
}

function wayBack(story: Story, state: State): Direction | undefined {
  const exits = Object.entries(story.rooms[state.room]!.exits);
  return exits.find(([, exit]) => exit.to === state.previous)?.[0] as Direction | undefined;
}

function endedMessage(story: Story, state: State): string {
  const restart = verbTable(story)['restart']?.words[0]?.toUpperCase();
  return state.ended!.final || !restart
    ? 'The story has ended. Type NEW GAME to play again.'
    : `Type ${restart} to go back, or NEW GAME to forget everything.`;
}

function finish(turn: Turn): StepResult {
  const { story, state } = turn;
  if (!state.ended) {
    const here = thingsHere(story, state).map((thing) => thing.id);
    state.met = [...new Set([...state.met, ...here])];
    const restart = story.loop?.restart;
    if (restart && !state.restartUnlocked && holds(restart.when, { story, state })) {
      state.restartUnlocked = true;
      say(turn, pickText(restart.introduce, turn));
    }
  }
  return { state, output: turn.output };
}

/** If the story misbehaves, the player keeps the state they had before the command. */
function guard(before: State, run: () => StepResult): StepResult {
  try {
    return run();
  } catch (cause) {
    if (!(cause instanceof StoryError)) throw cause;
    const text = `There is a mistake in this story: ${cause.message}. Your last command was undone.`;
    return { state: before, output: [{ type: 'text', style: 'error', text }] };
  }
}
