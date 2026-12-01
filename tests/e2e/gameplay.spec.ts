import { test, expect, type Page } from '@playwright/test';

interface DebugApi {
  start(): void;
  enterWorkbench(): void;
  focusMonitor(): void;
  exitFocus(): void;
  assemble(): void;
  power(): void;
  runBenchmark(): void;
  finishBenchmark(): void;
  buyMissingCable(): void;
  openDelivery(): void;
  deliver(): void;
  advance(seconds: number): void;
  openPanel(): void;
  setQuality(level: 'low' | 'medium' | 'high'): void;
  freezeGovernor(frozen: boolean): void;
  state(): Snapshot;
}

interface Snapshot {
  mode: string;
  started: boolean;
  ready: boolean;
  page: string;
  wallet: number;
  reputation: number;
  delivered: boolean;
  powered: boolean;
  osBooted: boolean;
  postPhase: string;
  postCanBoot: boolean | null;
  postLines: string[];
  benchRunning: boolean;
  benchScore: number;
  benchMaxTemp: number;
  mechanicalComplete: boolean;
  orderMet: boolean;
  quality: string;
  gpu: string;
  calls: number;
  triangles: number;
  physics: string;
  pending: string[];
  inventory?: string[];
  build: {
    caseId: string | null;
    motherboardId: string | null;
    cables: { atx24: boolean; eps8: boolean; pcie8: boolean };
    panelScrews: number;
    ramIds: string[];
  };
}

async function invoke(page: Page, method: string, seconds?: number): Promise<void> {
  await page.evaluate(({ name, value }) => {
    const api = (window as unknown as { __benchcraft: DebugApi & Record<string, unknown> }).__benchcraft;
    const fn = api[name];
    if (typeof fn !== 'function') throw new Error(`Método no encontrado: ${name}`);
    if (typeof value === 'number') (fn as (seconds: number) => void)(value);
    else (fn as () => void)();
  }, { name: method, value: seconds });
}

async function startGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  await page.goto('/', { waitUntil: 'load', timeout: 120_000 });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 90_000,
  });
  await invoke(page, 'start');
  await page.waitForTimeout(900);
  return errors;
}

test('abre el taller, entra al modo mesa y renderiza sin errores de consola', async ({ page }) => {
  const errors = await startGame(page);
  await invoke(page, 'enterWorkbench');
  await page.waitForTimeout(1700);
  const state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.mode).toBe('bench');
  expect(state.started).toBe(true);
  expect(state.calls).toBeGreaterThan(50);
  expect(state.triangles).toBeGreaterThan(50_000);
  expect(state.build.caseId).toBe('case-vela-m2');
  expect(state.build.panelScrews).toBe(2);
  await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.setQuality('medium'));
  await page.screenshot({ path: 'docs/screenshots/workbench.png', fullPage: true });
  await invoke(page, 'focusMonitor');
  await page.waitForTimeout(1200);
  const monitorState = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(monitorState.mode).toBe('monitor');
  expect(errors).toEqual([]);
});

test('compra la pieza faltante, entrega, POST, benchmark y cobro', async ({ page }) => {
  const errors = await startGame(page);
  await invoke(page, 'enterWorkbench');
  await page.waitForTimeout(900);
  await invoke(page, 'buyMissingCable');
  let state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.wallet).toBe(782);
  expect(state.pending).toEqual(['cable-atx24']);
  await invoke(page, 'openDelivery');
  state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.pending).toEqual([]);
  await invoke(page, 'assemble');
  await invoke(page, 'power');
  await invoke(page, 'advance', 5.2);
  state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.postCanBoot).toBe(true);
  expect(state.powered).toBe(true);
  expect(state.osBooted).toBe(true);
  expect(state.postPhase).toBe('bios');
  expect(state.postLines.join(' ')).toContain('32 GB');
  expect(state.postLines.join(' ')).toContain('POST OK');
  await invoke(page, 'focusMonitor');
  await page.waitForTimeout(800);
  await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.setQuality('medium'));
  await page.screenshot({ path: 'docs/screenshots/post-bios.png', fullPage: true });

  await invoke(page, 'runBenchmark');
  await invoke(page, 'advance', 15.8);
  state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.benchRunning).toBe(false);
  expect(state.benchScore).toBeGreaterThanOrEqual(4200);
  expect(state.benchMaxTemp).toBeLessThanOrEqual(96);
  expect(state.orderMet).toBe(true);
  await page.screenshot({ path: 'docs/screenshots/benchmark.png', fullPage: true });
  await invoke(page, 'deliver');
  await page.waitForTimeout(1000);
  state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.delivered).toBe(true);
  expect(state.wallet).toBe(1242);
  expect(state.reputation).toBeCloseTo(3.6, 2);
  expect(errors).toEqual([]);

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => (window as unknown as { __benchcraftReady?: boolean }).__benchcraftReady === true, {
    timeout: 90_000,
  });
  const persisted = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(persisted.delivered).toBe(true);
  expect(persisted.wallet).toBe(1242);
  expect(persisted.benchScore).toBeGreaterThanOrEqual(4200);
  expect(persisted.build.panelScrews).toBe(2);
});

test('arrancar sin componentes genera un fallo verificable y luego carga el montaje', async ({ page }) => {
  const errors = await startGame(page);
  await invoke(page, 'enterWorkbench');
  await page.waitForTimeout(900);
  await invoke(page, 'power');
  let state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.postCanBoot).toBe(false);
  expect(state.powered).toBe(false);
  expect(state.page).toBe('fault');
  expect(state.postPhase).toBe('fault');
  await invoke(page, 'assemble');
  await invoke(page, 'power');
  await invoke(page, 'advance', 5.2);
  state = await page.evaluate(() => (window as unknown as { __benchcraft: DebugApi }).__benchcraft.state());
  expect(state.postCanBoot).toBe(true);
  expect(state.osBooted).toBe(true);
  expect(errors).toEqual([]);
});
