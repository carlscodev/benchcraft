import { test, expect, type Page } from '@playwright/test';

interface ControllerSnapshot {
  mode: string;
  page: string;
  benchYaw: number;
  controller: { connected: boolean; id: string };
  player: { x: number; z: number; yaw: number; pitch: number };
  settings: {
    roomLight: boolean;
    contrast: number;
    screenBrightness: number;
    quality: 'auto' | 'low' | 'medium' | 'high';
  };
}

interface BenchApi {
  enterWorkbench(): void;
  setQualityPreset(preset: 'auto' | 'low' | 'medium' | 'high'): void;
  setContrast(value: number): void;
  setScreenBrightness(value: number): void;
  state(): ControllerSnapshot;
}

interface PadButtons {
  pressed: boolean;
  value: number;
}

interface PadMock {
  id: string;
  connected: boolean;
  mapping: string;
  timestamp: number;
  index: number;
  axes: number[];
  buttons: PadButtons[];
}

async function state(page: Page): Promise<ControllerSnapshot> {
  return page.evaluate(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state());
}

async function stick(page: Page, index: number, value: number): Promise<void> {
  await page.evaluate(({ axis, amount }) => {
    const pad = (window as unknown as { __padTest: PadMock }).__padTest;
    pad.axes[axis] = amount;
    pad.timestamp = performance.now();
  }, { axis: index, amount: value });
}

async function padButton(page: Page, index: number, down: boolean): Promise<void> {
  await page.evaluate(({ button, held }) => {
    const pad = (window as unknown as { __padTest: PadMock }).__padTest;
    const entry = pad.buttons[button];
    if (entry) {
      entry.pressed = held;
      entry.value = held ? 1 : 0;
    }
    pad.timestamp = performance.now();
  }, { button: index, held: down });
}

async function expectSavedSettings(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    const record = await new Promise<Record<string, unknown> | null>((resolve) => {
      const open = indexedDB.open('benchcraft', 1);
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('benchcraft', 'readonly');
        const request = transaction.objectStore('benchcraft').get('save');
        request.onsuccess = () => resolve(request.result as Record<string, unknown>);
        request.onerror = () => resolve(null);
      };
      open.onerror = () => resolve(null);
    });
    const settings = record?.['settings'] as Record<string, unknown> | undefined;
    return (
      settings?.['roomLight'] === true &&
      settings?.['quality'] === 'low' &&
      settings?.['screenBrightness'] === 0.65 &&
      settings?.['contrast'] === 0.65
    );
  }, { timeout: 30_000 });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 }));
    const pad: PadMock = {
      id: 'Wireless Controller (DualShock 4 USB)',
      connected: true,
      mapping: 'standard',
      timestamp: performance.now(),
      index: 0,
      axes: [0, 0, 0, 0, 0, 0],
      buttons,
    };
    (window as unknown as { __padTest: PadMock }).__padTest = pad;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [pad],
    });
  });
});

test('PS4 inicia la partida, mueve, orbita e ingressa a ajustes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/', { waitUntil: 'load', timeout: 120_000 });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 90_000,
  });
  await padButton(page, 0, true);
  await page.waitForFunction(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().mode === 'walk', {
    timeout: 30_000,
  });
  await padButton(page, 0, false);
  let current = await state(page);
  expect(current.mode).toBe('walk');
  expect(current.controller.connected).toBe(true);
  expect(current.controller.id).toMatch(/DualShock/i);

  await stick(page, 1, -0.95);
  await page.waitForFunction(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().player.z < 1.35, {
    timeout: 30_000,
  });
  await stick(page, 1, 0);
  current = await state(page);
  expect(current.player.z).toBeLessThan(1.35);

  await stick(page, 2, 0.75);
  await page.waitForFunction(() => Math.abs((window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().player.yaw) > 0.05, {
    timeout: 30_000,
  });
  current = await state(page);
  expect(Math.abs(current.player.yaw)).toBeGreaterThan(0.05);
  await stick(page, 2, 0);

  await page.evaluate(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.enterWorkbench());
  await page.waitForTimeout(1500);
  const initialYaw = (await state(page)).benchYaw;
  await stick(page, 2, 0.85);
  await page.waitForFunction(
    (initial) => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().benchYaw !== initial,
    initialYaw,
    { timeout: 30_000 },
  );
  await stick(page, 2, 0);
  expect((await state(page)).benchYaw).not.toBe(initialYaw);

  await padButton(page, 9, true);
  await page.waitForFunction(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().page === 'settings', {
    timeout: 30_000,
  });
  await padButton(page, 9, false);
  current = await state(page);
  expect(current.mode).toBe('monitor');
  expect(current.page).toBe('settings');
  expect(errors).toEqual([]);
});

test('R3 enciende techo, brillo y preset persisten al recargar', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load', timeout: 120_000 });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 90_000,
  });
  await padButton(page, 0, true);
  await page.waitForFunction(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().mode === 'walk', {
    timeout: 30_000,
  });
  await padButton(page, 0, false);
  await padButton(page, 11, true);
  await page.waitForTimeout(400);
  await padButton(page, 11, false);
  await page.waitForFunction(() => (window as unknown as { __benchcraft: BenchApi }).__benchcraft.state().settings.roomLight === true, {
    timeout: 30_000,
  });
  expect((await state(page)).settings.roomLight).toBe(true);
  await page.evaluate(() => {
    const api = (window as unknown as { __benchcraft: BenchApi }).__benchcraft;
    api.setScreenBrightness(0.65);
    api.setQualityPreset('low');
    api.setContrast(0.65);
  });
  const before = await state(page);
  expect(before.settings.screenBrightness).toBeCloseTo(0.65, 2);
  expect(before.settings.quality).toBe('low');
  expect(before.settings.contrast).toBe(0.65);
  await expectSavedSettings(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 90_000,
  });
  const loaded = await state(page);
  expect(loaded.settings.roomLight).toBe(true);
  expect(loaded.settings.screenBrightness).toBeCloseTo(0.65, 2);
  expect(loaded.settings.quality).toBe('low');
  expect(loaded.settings.contrast).toBe(0.65);
});
