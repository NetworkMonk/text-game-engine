import type { Music } from '../engine/index.ts';
import type { Random } from './weather.ts';

export type GeneratedMusic = Exclude<Music, { file: string }>;

const SCALES: Record<GeneratedMusic['scale'], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
};
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Frequency of a scale step, counting up from the root and on into higher octaves. */
export function pitch({ scale, root }: GeneratedMusic, step: number): number {
  const steps = SCALES[scale];
  const semitones = steps[step % steps.length]! + 12 * Math.floor(step / steps.length);
  const midi = NOTES.indexOf(root.slice(0, -1)) + 12 * (Number(root.at(-1)) + 1) + semitones;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Three notes, a step apart each time, that sit well together in any of the scales. */
export function chord(music: GeneratedMusic, random: Random): number[] {
  const low = Math.floor(random() * SCALES[music.scale].length);
  return [low, low + 2, low + 4].map((step) => pitch(music, step));
}

/** One high note, two octaves or so above the chords. */
export function bell(music: GeneratedMusic, random: Random): number {
  const { length } = SCALES[music.scale];
  return pitch(music, 2 * length + Math.floor(random() * (length + 2)));
}
