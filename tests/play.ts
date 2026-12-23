import type { Story } from '../src/engine/schema.ts';
import type { State } from '../src/engine/state.ts';
import type { OutputEvent } from '../src/engine/turn.ts';
import { begin, step } from '../src/engine/world.ts';

export interface Play {
  state: State;
  /** The events from the last command only. */
  output: OutputEvent[];
  /** The words from the last command only. */
  text: string;
}

/** Plays a new game through a list of commands. */
export function play(story: Story, ...commands: string[]): Play {
  let { state, output } = begin(story);
  for (const command of commands) ({ state, output } = step(story, state, command));
  return { state, output, text: words(output) };
}

export function words(output: OutputEvent[]): string {
  return output
    .flatMap((event) => {
      if (event.type === 'room') return [event.name, event.description];
      return 'text' in event ? [event.text] : [];
    })
    .join('\n');
}
