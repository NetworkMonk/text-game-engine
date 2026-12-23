import { advance, clearSky, draw, isLit } from './weather.ts';
import type { Weather } from './weather.ts';

const FRAME = 1000 / 30;
/** Keeps drawing this long after a change, so colours can finish blending. */
const SETTLE = 4000;

export interface SkyCanvas {
  setWeather(weather: Weather, intensity: number): void;
  /** Call when colours are about to change. */
  refresh(): void;
}

/** Draws the sky on a small canvas that CSS scales up. Its colour comes from CSS `color`. */
export function createSkyCanvas(canvas: HTMLCanvasElement): SkyCanvas {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setWeather() {}, refresh() {} };
  const sky = clearSky();
  const glow = document.createElement('canvas');
  const tint = glow.getContext('2d')!;
  let last = performance.now();
  let settleUntil = 0;
  let frame = 0;

  function resize(): void {
    const scale = innerWidth < 700 ? 3 : 4;
    canvas.width = glow.width = Math.ceil(innerWidth / scale);
    canvas.height = glow.height = Math.ceil(innerHeight / scale);
    tint.clearRect(0, 0, glow.width, glow.height);
    tint.globalCompositeOperation = 'source-over';
    for (let y = 0; y < glow.height; y++) {
      for (let x = 0; x < glow.width; x++) if (isLit(x, y, glow.height)) tint.fillRect(x, y, 1, 1);
    }
    refresh();
  }

  function tick(now: number): void {
    frame = 0;
    if (document.hidden) return;
    if (now - last >= FRAME) {
      // After a pause, carry on from where the sky was and don't jump ahead.
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      advance(sky, seconds, canvas.width, canvas.height, Math.random);
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      const colour = getComputedStyle(canvas).color;
      tint.globalCompositeOperation = 'source-in';
      tint.fillStyle = colour;
      tint.fillRect(0, 0, glow.width, glow.height);
      ctx!.globalAlpha = 0.07;
      ctx!.drawImage(glow, 0, 0);
      ctx!.fillStyle = colour;
      draw(ctx!, sky);
    }
    if (sky.weather !== 'none' || sky.particles.length > 0 || now < settleUntil) request();
  }

  function request(): void {
    frame ||= requestAnimationFrame(tick);
  }

  function refresh(): void {
    settleUntil = performance.now() + SETTLE;
    request();
  }

  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', request);
  resize();

  return {
    setWeather(weather, intensity) {
      sky.weather = weather;
      sky.intensity = intensity;
      refresh();
    },
    refresh,
  };
}
