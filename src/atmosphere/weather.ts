export type Weather = 'none' | 'blossom' | 'rain' | 'snow';
type Falling = Exclude<Weather, 'none'>;

/** Positions are in canvas pixels, which are drawn several screen pixels wide. */
export interface Particle {
  kind: Falling;
  x: number;
  y: number;
  /** 0 is far away: smaller, slower and fainter. 1 is close. */
  depth: number;
  phase: number;
  /** 0 to 1. Rises as it appears and falls as it leaves. */
  presence: number;
  leaving: boolean;
}

export interface Sky {
  particles: Particle[];
  weather: Weather;
  intensity: number;
}

export type Random = () => number;

/** Particles per 1000 canvas pixels at full intensity, and movement in canvas pixels per second. */
const KINDS: Record<Falling, { density: number; fall: number; drift: number; sway: number }> = {
  blossom: { density: 1.3, fall: 9, drift: 5, sway: 7 },
  rain: { density: 3.2, fall: 170, drift: -14, sway: 0 },
  snow: { density: 2.6, fall: 11, drift: 1.5, sway: 4 },
};

const FADE_SECONDS = 1.5;
/** How long a new kind of weather takes to fill the sky. */
const BUILD_SECONDS = 3;

export function clearSky(): Sky {
  return { particles: [], weather: 'none', intensity: 0.5 };
}

export function advance(sky: Sky, seconds: number, width: number, height: number, random: Random): void {
  const { weather } = sky;
  const wanted = weather === 'none' ? 0 : Math.round((KINDS[weather].density * sky.intensity * width * height) / 1000);
  let staying = 0;
  for (const p of sky.particles) {
    if (p.kind !== weather || staying >= wanted) p.leaving = true;
    if (!p.leaving) staying++;
  }
  if (weather !== 'none') {
    const most = Math.ceil((wanted * seconds) / BUILD_SECONDS);
    for (let i = Math.min(most, wanted - staying); i > 0; i--) {
      sky.particles.push({
        kind: weather,
        x: random() * width,
        y: random() * height,
        depth: random(),
        phase: random() * Math.PI * 2,
        presence: 0,
        leaving: false,
      });
    }
  }
  for (const p of sky.particles) {
    const { fall, drift, sway } = KINDS[p.kind];
    const pace = 0.5 + p.depth * 0.5;
    p.phase += seconds * (0.6 + p.depth);
    p.y += fall * pace * seconds;
    p.x += (drift * pace + Math.sin(p.phase) * sway) * seconds;
    p.presence = clamp(p.presence + (p.leaving ? -seconds : seconds) / FADE_SECONDS);
    if (p.y > height) {
      p.y = -4;
      p.x = random() * width;
    }
    p.x = (p.x + width) % width;
  }
  sky.particles = sky.particles.filter((p) => !p.leaving || p.presence > 0);
}

/** A petal seen from different sides as it turns. Each shape is [x, y, width, height] blocks. */
const PETAL: [number, number, number, number][][] = [
  [[1, 0, 3, 1], [0, 1, 4, 1], [0, 2, 2, 1]],
  [[1, 0, 1, 1], [0, 1, 3, 1], [0, 2, 3, 1], [1, 3, 1, 1]],
  [[0, 0, 2, 1], [0, 1, 4, 1], [2, 2, 2, 1]],
  [[0, 0, 4, 1], [1, 1, 2, 1]],
];

export function draw(ctx: CanvasRenderingContext2D, sky: Sky): void {
  for (const p of sky.particles) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const near = p.depth > 0.5;
    ctx.globalAlpha = p.presence * (p.kind === 'rain' ? 0.12 + p.depth * 0.2 : 0.2 + p.depth * 0.45);
    if (p.kind === 'rain') {
      ctx.fillRect(x, y, 1, near ? 5 : 3);
    } else if (p.kind === 'snow') {
      ctx.fillRect(x, y, p.depth > 0.8 ? 2 : 1, p.depth > 0.8 ? 2 : 1);
    } else if (near) {
      const shape = PETAL[Math.floor(p.phase) % PETAL.length]!;
      for (const [dx, dy, w, h] of shape) ctx.fillRect(x + dx, y + dy, w, h);
    } else {
      ctx.fillRect(x, y, 2, Math.floor(p.phase) % 2 === 0 ? 1 : 2);
    }
  }
  ctx.globalAlpha = 1;
}

/** Threshold pattern for dithering: the same trick old machines used to fake extra shades. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Whether a pixel of the dithered glow along the horizon is lit. */
export function isLit(x: number, y: number, height: number): boolean {
  const start = height * 0.62;
  if (y < start) return false;
  const strength = (y - start) / (height - start);
  return strength * 0.8 > (BAYER[(y % 4) * 4 + (x % 4)]! + 1) / 16;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
