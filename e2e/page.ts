import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Every test fails if the page logs an error, which includes anything its security policy blocks.
 * Text appears at once unless a test is about the fade: `test.use({ fade: true })`.
 */
export const test = base.extend<{ fade: boolean }>({
  fade: [false, { option: true }],
  page: async ({ page, fade }, use) => {
    if (!fade) {
      await page.addInitScript(() => {
        const key = 'text-game-engine:settings';
        if (!localStorage.getItem(key)) localStorage.setItem(key, '{"speed":"instant"}');
      });
    }
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    page.setDefaultTimeout(8000);
    await use(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export const prompt = (page: Page) => page.getByRole('textbox', { name: 'What do you do?' });
/** The passage on show, once it has finished fading in. */
export const latest = (page: Page) => page.locator('.passage:last-child:not([aria-hidden])');

/** Most tests play the tiny story, so the words of the real one can change freely. */
export async function openTiny(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#story-file').setInputFiles('stories/tiny/story.json');
  await expect(page.getByRole('heading', { name: 'The Last Ferry' })).toBeVisible();
}

export async function begin(page: Page): Promise<void> {
  await openTiny(page);
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Wet boards');
}

export async function type(page: Page, ...commands: string[]): Promise<void> {
  for (const command of commands) {
    await prompt(page).fill(command);
    await prompt(page).press('Enter');
    await expect(page.locator('.passage:last-child .command')).toHaveText(`> ${command}`);
  }
}

export async function openStory(page: Page, name: string, story: object | Uint8Array): Promise<void> {
  const buffer = Buffer.from(story instanceof Uint8Array ? story : JSON.stringify(story));
  await page.locator('#story-file').setInputFiles({ name, mimeType: 'application/json', buffer });
}
