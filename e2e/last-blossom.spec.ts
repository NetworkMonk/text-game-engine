import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, latest, test, type } from './page.ts';

async function arrive(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The Last Blossom' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Three days ago');
}

test('is the story you start with, and plays to the end', async ({ page, isMobile }) => {
  await arrive(page);
  await type(page, 'north', 'north', 'east', 'wait', 'talk to woman', 'west', 'south', 'west', 'say sparrow');
  await type(page, 'up', 'read receipt', 'down', 'east', 'north', 'read blue wish', 'south', 'east', 'talk to ren', 'look at lantern');
  await type(page, 'close eyes');
  if (isMobile) {
    await latest(page).getByRole('button', { name: 'train', exact: true }).last().click();
    await page.getByRole('button', { name: 'Wave' }).click();
  } else {
    await type(page, 'wave');
  }
  await expect(latest(page).getByRole('heading', { name: 'Goodbye' })).toBeVisible();
  await expect(latest(page)).toContainText("There's a train in the morning.");
});

test('reads the smudges on the letter aloud', async ({ page }) => {
  await arrive(page);
  await type(page, 'read letter');
  await expect(page.locator('[aria-live]')).toContainText('Please smudged come smudged bring me home.');
  await expect(latest(page).getByRole('img', { name: 'smudged' })).toHaveCount(7);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});
