import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';

const ORIGIN = process.env.BENCHCRAFT_ORIGIN ?? 'http://127.0.0.1:4180';
const SHOT_TIMEOUT = 1500;

async function serverReady() {
  try {
    const response = await fetch(ORIGIN, { signal: AbortSignal.timeout(3000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

let serverProcess;
if (!(await serverReady())) {
  serverProcess = spawn('npm', ['run', 'dev'], { cwd: process.cwd(), stdio: 'pipe' });
  serverProcess.stdout.on('data', () => {});
  serverProcess.stderr.on('data', () => {});
  for (let i = 0; i < 30 && !(await serverReady()); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

await mkdir('docs/screenshots', { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--disable-dev-shm-usage',
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

async function invoke(method, ...args) {
  await page.evaluate(({ name, values }) => {
    const api = window.__benchcraft;
    if (!api || typeof api[name] !== 'function') throw new Error(`API no disponible: ${name}`);
    api[name](...values);
  }, { name: method, values: args });
}

async function ready() {
  await page.goto(ORIGIN, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForFunction(() => window.__benchcraftReady === true, { timeout: 90_000 });
}

async function snap(file) {
  await page.screenshot({ path: `docs/screenshots/${file}`, fullPage: true });
  console.log(`captura ${file}`);
}

try {
  await ready();
  await invoke('start');
  await invoke('setQuality', 'medium');
  await invoke('enterWorkbench');
  await invoke('assemble');
  await invoke('openPanel');
  await page.waitForTimeout(2600);
  await snap('case-open.png');

  await invoke('assemble');
  await invoke('power');
  await invoke('advance', 1.45);
  await invoke('focusMonitor');
  await page.waitForTimeout(SHOT_TIMEOUT);
  await snap('post-bios.png');
  await invoke('advance', 4.8);
  await invoke('runBenchmark');
  await invoke('advance', 15.8);
  await page.waitForTimeout(SHOT_TIMEOUT);
  await snap('benchmark.png');

  await invoke('openSettings');
  await invoke('setQualityPreset', 'low');
  await invoke('setContrast', 0.84);
  await invoke('setScreenBrightness', 0.72);
  await page.waitForTimeout(SHOT_TIMEOUT);
  await snap('settings.png');
  await invoke('toggleRoomLight');
  await invoke('exitFocus');
  await page.waitForTimeout(1800);
  await snap('room-light-on.png');
  await invoke('exitFocus');
  await page.waitForTimeout(1300);
  await snap('workshop.png');

  const results = [];
  for (const level of ['low', 'medium', 'high']) {
    await invoke('setQuality', level);
    await invoke('freezeGovernor', true);
    await page.waitForTimeout(1800);
    await invoke('resetMetrics');
    await page.waitForTimeout(5000);
    const state = await page.evaluate(() => window.__benchcraft.state());
    results.push({
      scene: 'Fase 1 · taller y PC montado · vista FPS',
      level: state.quality,
      frame: state.frame,
      calls: state.calls,
      triangles: state.triangles,
      memory: state.memory,
      governor: state.governor,
    });
    console.log(`${level}: p50 ${state.frame.p50.toFixed(1)} / p95 ${state.frame.p95.toFixed(1)} / p99 ${state.frame.p99.toFixed(1)} / max ${state.frame.max.toFixed(1)} ms · calls ${state.calls} · tris ${state.triangles}`);
  }

  await invoke('freezeGovernor', false);
  await page.waitForTimeout(12000);
  const auto = await page.evaluate(() => window.__benchcraft.state());
  results.push({
    scene: 'Gobernador automático desde HIGH tras 12 s',
    level: auto.quality,
    frame: auto.frame,
    calls: auto.calls,
    triangles: auto.triangles,
    memory: auto.memory,
    governor: auto.governor,
  });

  const environment = {
    timestampUtc: new Date().toISOString(),
    renderer: auto.gpu,
    browser: `Chromium ${browser.version()} headless · flags --use-angle=swiftshader`,
    cpu: `${os.cpus()[0]?.model ?? 'CPU desconocida'} · ${os.cpus().length} hilos`,
    platform: `${os.platform()} ${os.release()}`,
    node: process.version,
    viewport: '1440×900 CSS px · DPR 1',
    caveats: [
      'La GPU de este contenedor es software (SwiftShader), así que estas métricas no representan una GPU integrada ni dedicada real.',
      'Los frame times se toman de RAF no acotado. La simulación sí limita dt para estabilidad, pero no la medición.',
      'Cada nivel tiene 1,8 s de warmup para compilar shaders; después se reinicia la ventana y se mide 5 s. La medición automática es continua.',
      'Draw calls y triángulos se acumulan de todos los pases de render del frame (belleza, transmisión, emisivos, bloom y SSAO cuando corresponda); las sombras se actualizan sólo cuando cambia la escena o cada 750 ms.',
      'Un objetivo de 60 FPS en GPU integrada o gama media requiere validación adicional en hardware real.',
    ],
  };
  await writeFile('docs/screenshots/perf.json', JSON.stringify({ environment, results }, null, 2) + '\n', 'utf8');
  let table = '| Escena / calidad | p50 | p95 | p99 | max | FPS p50 | Draw calls | Triángulos |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n';
  for (const result of results) {
    table += `| ${result.scene} · ${result.level} | ${result.frame.p50.toFixed(1)} ms | ${result.frame.p95.toFixed(1)} ms | ${result.frame.p99.toFixed(1)} ms | ${result.frame.max.toFixed(1)} ms | ${result.frame.fps.toFixed(1)} | ${result.calls} | ${result.triangles.toLocaleString('es-ES')} |\n`;
  }
  const report = `# Rendimiento — medición real\n\n- **Fecha:** ${environment.timestampUtc}\n- **GPU:** ${environment.renderer}\n- **CPU:** ${environment.cpu}\n- **Navegador:** ${environment.browser}\n- **Viewport:** ${environment.viewport}\n- **Escena:** taller procedural, mesa con caja montada, ventiladores, cables y monitor.\n\n${table}\n## Limitaciones\n\n${environment.caveats.map((caveat) => `- ${caveat}`).join('\n')}\n\nEste documento se genera con \`npm run shots\` y utiliza \`page.evaluate(window.__benchcraft.state())\`, sin números estimados. FPS mostrado es 1000/p50.\n`;
  await writeFile('docs/PERFORMANCE.md', report, 'utf8');
  console.log(report);
  if (errors.length > 0) {
    console.error('Errores de navegador:', errors);
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  if (serverProcess) serverProcess.kill();
}
