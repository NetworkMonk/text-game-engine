import AxeBuilder from '@axe-core/playwright';
import { zipSync } from 'fflate';
import { begin, expect, latest, openStory, openTiny, prompt, test, type } from './page.ts';

test('plays to the end by typing', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'say please', 'up', 'read logbook', 'close eyes', 'wave');
  await expect(latest(page).getByRole('heading', { name: 'Go Well' })).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.passage')).toHaveCount(1);
});

test('picks up where it left off after a reload', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'take paper lantern');
  await openTiny(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.past')).toContainText('You take the paper lantern.');
  await expect(latest(page)).toContainText('One room, one fire.');
  await type(page, 'inventory');
  await expect(latest(page)).toContainText('a paper lantern');
});

test('asks before forgetting a game in progress', async ({ page }) => {
  await begin(page);
  await type(page, 'north', 'new game');
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await type(page, 'look');
  await expect(latest(page)).toContainText('One room, one fire.');
  await type(page, 'new game');
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(latest(page)).toContainText('Wet boards');
});

test('the up arrow brings back earlier commands', async ({ page }) => {
  await begin(page);
  await type(page, 'look', 'north');
  await prompt(page).press('ArrowUp');
  await prompt(page).press('ArrowUp');
  await expect(prompt(page)).toHaveValue('look');
  await prompt(page).press('ArrowDown');
  await expect(prompt(page)).toHaveValue('north');
});

test('can be played by tapping', async ({ page, isMobile }) => {
  await begin(page);
  if (!isMobile) {
    await expect(page.locator('.link')).toHaveCount(0);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel('Tap words to act on them').check();
    await page.getByRole('button', { name: 'Done' }).click();
  }
  await latest(page).getByRole('button', { name: 'cottage' }).click();
  await latest(page).getByRole('button', { name: 'paper lantern' }).click();
  await page.getByRole('button', { name: 'Take' }).click();
  await expect(latest(page)).toContainText('You take the paper lantern.');
  await page.getByRole('button', { name: 'Look', exact: true }).click();
  await latest(page).getByRole('button', { name: 'Marta' }).click();
  await page.getByRole('button', { name: 'Ask about…' }).click();
  await expect(prompt(page)).toHaveValue('ask Marta about ');
});

test('has no accessibility problems a checker can find', async ({ page }) => {
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([]);
  };
  await page.goto('/');
  await check();
  await begin(page);
  await type(page, 'north');
  await expect(latest(page)).toContainText('Marta');
  await check();
  await page.getByRole('button', { name: 'Settings' }).click();
  await check();
});

test('fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await begin(page);
  // A long passage shows its beginning. After a short one, the prompt is in view.
  await type(page, 'north');
  await expect(latest(page).getByRole('heading', { name: 'Cottage' })).toBeInViewport();
  const menu = (await page.locator('.corner').boundingBox())!;
  await expect.poll(async () => (await latest(page).boundingBox())!.y).toBeGreaterThanOrEqual(menu.y + menu.height);
  await type(page, 'inventory');
  await expect(prompt(page)).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('comes with a shorter story, and keeps your place in both', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(latest(page)).toContainText('The platform');
  await page.getByRole('button', { name: 'Title' }).click();
  await page.getByRole('button', { name: 'Play a shorter story' }).click();
  await expect(page.getByRole('heading', { name: 'The Moonflower' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin' }).click();
  await type(page, 'lift flowerpot');
  await expect(latest(page)).toContainText('the key to the shed');
  await page.getByRole('button', { name: 'Title' }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.getByRole('button', { name: 'Play The Last Blossom' }).click();
  await expect(page.getByRole('heading', { name: 'The Last Blossom' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
});

test.describe('story files', () => {
  const story = {
    format: 1, id: 'mine', version: '1', title: 'Mine', author: 'Me', start: 'hall',
    rooms: { hall: { name: 'Hall', description: 'A bare hall.' } },
  };

  test('are played when they are sound', async ({ page }) => {
    await page.goto('/');
    await openStory(page, 'mine.json', story);
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible();
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText('A bare hall.');
  });

  test('can bring pictures in a ZIP', async ({ page }) => {
    // One pink pixel.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8P+/IfwAG5ALZ5BkTsAAAAABJRU5ErkJggg==',
      'base64',
    );
    const rooms = { hall: { ...story.rooms.hall, image: { src: 'assets/hall.png', alt: 'A pink hall' } } };
    const text = new TextEncoder().encode(JSON.stringify({ ...story, rooms }));
    await page.goto('/');
    await openStory(page, 'mine.zip', zipSync({ 'story.json': text, 'assets/hall.png': png }));
    await page.getByRole('button', { name: 'Begin' }).click();
    const picture = page.getByRole('img', { name: 'A pink hall' });
    await expect(picture).toBeVisible();
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  });

  test('are explained when they are not', async ({ page }) => {
    await page.goto('/');
    await openStory(page, 'broken.json', { ...story, start: 'hal' });
    await expect(page.getByRole('alert')).toContainText('there is no room called "hal". Did you mean "hall"?');
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText('The platform');
  });

  test('cannot add anything but text to the page', async ({ page }) => {
    const nasty = '<img src=x onerror="document.title=\'hacked\'"><script>document.title="hacked"</script>';
    const rooms = { hall: { name: nasty.slice(0, 70), description: nasty } };
    await page.goto('/');
    await openStory(page, 'nasty.json', { ...story, title: nasty, author: nasty, rooms });
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(latest(page)).toContainText(nasty);
    expect(await page.locator('#screen').locator('img, script').count()).toBe(0);
    expect(await page.title()).toBe(nasty);
  });
});
