import type { Music } from '../engine/index.ts';
import { bell, chord, pitch } from './notes.ts';
import type { GeneratedMusic } from './notes.ts';
import type { Random, Weather } from './weather.ts';

const CROSSFADE = 3;
const CHORD_BEATS = 8;

/** Sounds are built on any audio context, so tests can render them without speakers. */
export interface Mixer {
  ctx: BaseAudioContext;
  music: GainNode;
  effects: GainNode;
  /** Send sounds here as well to place them in a large, soft room. */
  room: AudioNode;
}

export function createMixer(ctx: BaseAudioContext, random: Random): Mixer {
  const limiter = new DynamicsCompressorNode(ctx, { threshold: -12, ratio: 12, attack: 0.01, release: 0.3 });
  limiter.connect(ctx.destination);
  const music = new GainNode(ctx);
  const effects = new GainNode(ctx);
  music.connect(limiter);
  effects.connect(limiter);

  const seconds = 4;
  const echo = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = echo.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  const room = new ConvolverNode(ctx, { buffer: echo });
  room.connect(new GainNode(ctx, { gain: 0.5 })).connect(music);
  return { ctx, music, effects, room };
}

/** Writes a piece note by note. Call `compose` often enough to stay ahead of the clock. */
export function createPiece(mixer: Mixer, music: GeneratedMusic, output: AudioNode, startAt: number, random: Random) {
  const beat = 60 / music.tempo;
  const tone = new BiquadFilterNode(mixer.ctx, { type: 'lowpass', frequency: 300 + music.brightness * 1800 });
  tone.connect(output);
  let next = startAt;
  let count = 0;

  function pad(frequency: number, at: number): void {
    const length = CHORD_BEATS * beat;
    const volume = new GainNode(mixer.ctx, { gain: 0 });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.055, at + length * 0.45);
    volume.gain.linearRampToValueAtTime(0, at + length * 1.5);
    volume.connect(tone);
    // Two slightly mistuned voices drift against each other, which keeps a held note alive.
    for (const detune of [-5, 5]) {
      const voice = new OscillatorNode(mixer.ctx, { type: 'triangle', frequency, detune });
      voice.connect(volume);
      voice.start(at);
      voice.stop(at + length * 1.5);
    }
  }

  return {
    compose(until: number): void {
      for (; next < until; next += beat, count++) {
        if (count % CHORD_BEATS === 0) for (const frequency of chord(music, random)) pad(frequency, next);
        if (count > 1 && random() < music.density * 0.6) {
          strike(mixer, output, bell(music, random), next + random() * beat * 0.3, 0.035 + random() * 0.03);
        }
      }
    },
  };
}

/** A soft bell: a pure tone with a faint, quicker-fading overtone. */
export function strike(mixer: Mixer, output: AudioNode, frequency: number, at: number, loudness: number): void {
  for (const [ratio, level, seconds] of [[1, 1, 3.5], [2.76, 0.2, 1]] as const) {
    const voice = new OscillatorNode(mixer.ctx, { frequency: frequency * ratio });
    const volume = new GainNode(mixer.ctx, { gain: 0 });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(loudness * level, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    voice.connect(volume);
    volume.connect(output);
    voice.start(at);
    voice.stop(at + seconds);
  }
}

/** A looping bed of filtered noise for each kind of weather, silent until turned up. */
export function createWeatherNoise(mixer: Mixer, random: Random) {
  const { ctx } = mixer;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;

  function layer(filter: BiquadFilterOptions): GainNode {
    const noise = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    const volume = new GainNode(ctx, { gain: 0 });
    noise.connect(new BiquadFilterNode(ctx, filter)).connect(volume).connect(mixer.effects);
    noise.start();
    return volume;
  }
  const rain = layer({ type: 'bandpass', frequency: 2400, Q: 0.4 });
  const wind = layer({ type: 'lowpass', frequency: 320, Q: 1 });

  return (weather: Weather, intensity: number): void => {
    const windLevel = { none: 0, blossom: 0.05, rain: 0.06, snow: 0.16 }[weather];
    rain.gain.setTargetAtTime(weather === 'rain' ? 0.16 * intensity : 0, ctx.currentTime, CROSSFADE / 3);
    wind.gain.setTargetAtTime(windLevel * intensity, ctx.currentTime, CROSSFADE / 3);
  };
}

export interface Sound {
  /** Browsers allow sound only after a key or tap. Call this on the first one. */
  unlock(): void;
  setMusic(music: Music, file?: Uint8Array): void;
  setWeather(weather: Weather, intensity: number): void;
  setVolumes(music: number, effects: number): void;
  /** Marks the moment the loop starts again. */
  chime(): void;
}

/** The game's sound. If audio is unavailable, every call quietly does nothing. */
export function createSound(): Sound {
  let live: { ctx: AudioContext; mixer: Mixer; setNoise: ReturnType<typeof createWeatherNoise> } | undefined;
  let stopMusic = () => {};
  let playing = '';
  let music: { music: Music; file?: Uint8Array | undefined } | undefined;
  let weather: [Weather, number] = ['none', 0.5];
  let volumes: [number, number] = [0, 0];

  function apply(): void {
    if (!live) return;
    const { ctx, mixer, setNoise } = live;
    // Squared, because loudness is not heard in proportion.
    mixer.music.gain.setTargetAtTime(volumes[0] ** 2 * 2, ctx.currentTime, 0.1);
    mixer.effects.gain.setTargetAtTime(volumes[1] ** 2 * 2, ctx.currentTime, 0.1);
    setNoise(...weather);
    if (music && playing !== JSON.stringify(music.music)) {
      playing = JSON.stringify(music.music);
      stopMusic();
      stopMusic = start(ctx, mixer, music.music, music.file);
    }
  }

  return {
    unlock() {
      if (live) return;
      try {
        const ctx = new AudioContext();
        const mixer = createMixer(ctx, Math.random);
        mixer.music.gain.value = 0;
        mixer.effects.gain.value = 0;
        live = { ctx, mixer, setNoise: createWeatherNoise(mixer, Math.random) };
        document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
        apply();
      } catch {
        // No audio on this device. The game carries on in silence.
      }
    },
    setMusic(next, file) {
      music = { music: next, file };
      apply();
    },
    setWeather(...next) {
      weather = next;
      apply();
    },
    setVolumes(...next) {
      volumes = next;
      apply();
    },
    chime() {
      if (!live) return;
      const { ctx, mixer } = live;
      const root = music && !('file' in music.music) ? pitch(music.music, 0) : 146.83;
      [1, 1.5, 2].forEach((ratio, i) => strike(mixer, mixer.effects, root * ratio, ctx.currentTime + i * 0.35, 0.2));
    },
  };
}

/** Fades a piece in and returns how to fade it out. */
function start(ctx: AudioContext, mixer: Mixer, music: Music, file: Uint8Array | undefined): () => void {
  const output = new GainNode(ctx, { gain: 0 });
  output.gain.setTargetAtTime(1, ctx.currentTime, CROSSFADE / 3);
  output.connect(mixer.music);
  let stop: () => void;

  if ('file' in music) {
    let source: AudioBufferSourceNode | undefined;
    let stopped = false;
    // Decoding takes over the memory it is given, so it gets a copy.
    if (file) {
      ctx.decodeAudioData(file.slice().buffer as ArrayBuffer).then(
        (buffer) => {
          if (stopped) return;
          source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
          source.connect(output);
          source.start();
        },
        () => {
          // Not a sound file this browser can play. The game carries on without it.
        },
      );
    }
    stop = () => {
      stopped = true;
      source?.stop();
    };
  } else {
    output.connect(mixer.room);
    const piece = createPiece(mixer, music, output, ctx.currentTime + 0.1, Math.random);
    piece.compose(ctx.currentTime + 2);
    const timer = setInterval(() => piece.compose(ctx.currentTime + 2), 500);
    stop = () => clearInterval(timer);
  }
  return () => {
    output.gain.setTargetAtTime(0, ctx.currentTime, CROSSFADE / 3);
    setTimeout(() => {
      stop();
      output.disconnect();
    }, CROSSFADE * 2000);
  };
}
