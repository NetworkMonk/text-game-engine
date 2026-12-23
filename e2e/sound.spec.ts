import { expect, test } from './page.ts';

/** Renders sound without speakers and measures it. How it feels still needs ears. */
test('is present, gentle and never distorted', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the sound is the same on every screen size');
  await page.goto('/');
  const levels = await page.evaluate(async () => {
    const sound = await import(`${location.origin}/src/atmosphere/sound.ts`);
    const { BUILTIN_MUSIC } = await import(`${location.origin}/src/engine/index.ts`);

    async function measure(play: (mixer: any) => void) {
      const seconds = 20;
      const ctx = new OfflineAudioContext(2, seconds * 22050, 22050);
      const mixer = sound.createMixer(ctx, Math.random);
      play(mixer);
      const data = (await ctx.startRendering()).getChannelData(0);
      let peak = 0;
      let sum = 0;
      for (const sample of data) {
        peak = Math.max(peak, Math.abs(sample));
        sum += sample * sample;
      }
      return { peak, average: Math.sqrt(sum / data.length) };
    }

    return {
      silence: await measure(() => {}),
      music: await measure((mixer) => {
        const output = new GainNode(mixer.ctx);
        output.connect(mixer.music);
        output.connect(mixer.room);
        sound.createPiece(mixer, BUILTIN_MUSIC.still, output, 0, Math.random).compose(20);
      }),
      rain: await measure((mixer) => sound.createWeatherNoise(mixer, Math.random)('rain', 0.5)),
      chime: await measure((mixer) => [220, 330, 440].forEach((f, i) => sound.strike(mixer, mixer.effects, f, i * 0.35, 0.2))),
    };
  });
  console.log(JSON.stringify(levels));
  expect(levels.silence.peak).toBe(0);
  for (const { peak, average } of [levels.music, levels.rain, levels.chime]) {
    expect(average).toBeGreaterThan(0.003);
    expect(peak).toBeLessThan(0.9);
  }
});
