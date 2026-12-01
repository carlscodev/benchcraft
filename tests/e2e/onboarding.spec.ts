import { test, expect, type Page } from '@playwright/test';

interface OnboardingState {
  mode: string;
  page: string;
  wallet: number;
  guidance: { id: string; text: string };
  casePosition: number[];
  chair: { seated: boolean; x: number; z: number; height: number };
  calls: number;
}

interface Api {
  start(): void;
  openApp(name: string): void;
  enterSeat(): void;
  exitSeat(): void;
  focusMonitor(): void;
  state(): OnboardingState;
}

async function state(page: Page): Promise<OnboardingState> {
  return page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.state());
}

async function begin(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/', { waitUntil: 'load', timeout: 90_000 });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 60_000,
  });
  await page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.start());
  await page.waitForTimeout(500);
  return errors;
}

test('desktop, navegador offline y guía del capital de 800 CR', async ({ page }) => {
  const errors = await begin(page);
  let current = await state(page);
  expect(current.page).toBe('desktop');
  expect(current.wallet).toBe(800);
  expect(current.guidance.id).toBe('shop');
  expect(current.casePosition[0]).toBeGreaterThan(1.5);
  await page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.openApp('browser'));
  current = await state(page);
  expect(current.page).toBe('browser');
  await page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.focusMonitor());
  await page.waitForTimeout(550);
  await page.screenshot({ path: 'docs/screenshots/desktop-browser.png', fullPage: true });
  await page.keyboard.press('F1');
  await page.waitForTimeout(450);
  expect((await state(page)).page).toBe('order');
  expect(errors).toEqual([]);
});

test('la silla gaming rueda sentada y permite levantarse', async ({ page }) => {
  const errors = await begin(page);
  await page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.enterSeat());
  await page.waitForFunction(() => (window as unknown as { __benchcraft: Api }).__benchcraft.state().mode === 'chair', {
    timeout: 30_000,
  });
  const before = await state(page);
  const zBefore = before.chair.z;
  await page.keyboard.down('w');
  await page.waitForFunction((z: number) => (window as unknown as { __benchcraft: Api }).__benchcraft.state().chair.z < z - 0.1, zBefore, {
    timeout: 30_000,
  });
  await page.keyboard.up('w');
  const rolling = await state(page);
  expect(rolling.chair.seated).toBe(true);
  expect(rolling.chair.z).toBeLessThan(zBefore);
  expect(rolling.chair.height).toBeCloseTo(1.18, 1);
  expect(rolling.chair.z).toBeGreaterThanOrEqual(0.3); // no atraviesa la bancada
  await page.evaluate(() => (window as unknown as { __benchcraft: Api }).__benchcraft.exitSeat());
  await page.waitForFunction(() => (window as unknown as { __benchcraft: Api }).__benchcraft.state().mode === 'walk', {
    timeout: 30_000,
  });
  expect((await state(page)).chair.seated).toBe(false);
  expect(errors).toEqual([]);
});
