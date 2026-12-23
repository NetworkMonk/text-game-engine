import { expect, latest, openTiny, prompt, test } from './page.ts';

test.use({ fade: true });

test('finishes by itself', async ({ page }) => {
  await openTiny(page);
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('.letter').first()).toBeAttached();
  await expect(latest(page)).toContainText('Wet boards', { timeout: 10_000 });
});

test('is completed by any key, and the letter is kept', async ({ page }) => {
  await openTiny(page);
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('.letter').first()).toBeAttached();
  await prompt(page).blur();
  await page.keyboard.press('n');
  await expect(page.locator('.letter')).toHaveCount(0);
  await expect(prompt(page)).toHaveValue('n');
});

test('does not make screen readers wait', async ({ page }) => {
  await openTiny(page);
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('[aria-live]')).toContainText('A cottage stands to the north.');
  await expect(page.locator('.letter').first()).toBeAttached();
});

test('is off, along with the weather, when the device asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTiny(page);
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('Wet boards');
  await expect(page.locator('.letter')).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByLabel('Falling blossom, rain and snow')).not.toBeChecked();
});
