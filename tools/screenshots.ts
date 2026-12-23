import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

/** Takes the pictures in the README from the running game, so they can be renewed whenever it changes. */
const address = process.argv[2] ?? 'http://localhost:5173';
const folder = fileURLToPath(new URL('../docs/images/', import.meta.url));
const wide = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 };
const LOOP = ['wave', 'close eyes'];

const shots = [
  { file: 'platform.png', device: wide, commands: ['look'] },
  { file: 'rain.png', device: wide, commands: [...LOOP, 'north'] },
  { file: 'phone.png', device: { ...devices['Pixel 7'], deviceScaleFactor: 1.5 }, commands: [...LOOP, ...LOOP, 'north', 'north'] },
];

mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all(
  shots.map(async ({ file, device, commands }) => {
    const page = await browser.newPage(device);
    await page.addInitScript(() => localStorage.setItem('text-game-engine:settings', '{"speed":"instant"}'));
    await page.goto(address);
    await page.getByRole('button', { name: 'Begin' }).click();
    const prompt = page.getByRole('textbox', { name: 'What do you do?' });
    for (const command of commands) {
      await prompt.fill(command);
      await prompt.press('Enter');
    }
    // Long enough for the colours to settle and the sky to fill.
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${folder}${file}` });
  }),
);
await browser.close();
