import * as THREE from 'three';
import { SceneManager } from '../render/Scene';
import { Lighting } from '../render/Lighting';
import { PostFx } from '../render/PostFx';
import { QualityGovernor } from '../render/QualityGovernor';
import { QUALITY_LEVELS } from '../config/budgets';
import { Loop } from './Loop';
import { createMaterials, type MaterialLibrary } from '../art/Materials';
import { Workshop } from '../art/Workshop';
import { BuildView, CABLE_KEYS, PART_KEYS, type PartKey, type ScrewUpdate } from './BuildView';
import { FpsController } from '../player/FpsController';
import { WorkbenchCamera } from '../player/WorkbenchCamera';
import { Interaction, type HoverResult } from '../player/Interaction';
import { Reticle } from '../ui/Reticle';
import { MonitorOS, type MonitorPage, type MonitorState, type ShopItemView } from '../ui/MonitorOS';
import { Clipboard } from '../ui/Clipboard';
import { PerfPanel } from '../ui/PerfPanel';
import { SoundSynth } from '../audio/SoundSynth';
import { Storage } from '../save/Storage';
import { defaultSave, type PersistedSave } from '../save/Migrations';
import { SAVE_VERSION } from '../config/budgets';
import type { evaluatePower } from '../hardware/Diagnostics';
import { Diagnostics } from '../hardware/Diagnostics';
import { THERMAL, stressPower, stepThermal } from '../hardware/Thermal';
import { evaluateBuild, type CompatibilityReport } from '../hardware/Compatibility';
import { getPart, isCooler, isCpu, isGpu, isMotherboard, ORDERS } from '../hardware/Catalog';
import { Physics } from './Physics';
import { AssemblyGraph } from '../hardware/AssemblyGraph';
import { DEFAULT_SETTINGS, type GameSettings } from '../save/Settings';
import { GamepadReader, PAD_BUTTON } from '../player/Gamepad';
import { getGuidance } from '../ui/Guidance';
import { buildGamingChair } from '../art/GamingChair';
import { LAYOUT, SOLID_BENCHES } from '../config/layout';
import { resolveHorizontal } from '../player/Collision';

type GameMode = 'boot' | 'walk' | 'bench' | 'monitor' | 'clipboard' | 'chair' | 'returning';

const PART_CATALOG_ID: Record<PartKey, string> = {
  motherboard: 'mb-nord-atx',
  cpu: 'cpu-kestrel-780',
  cooler: 'cooler-vertice-240',
  ram0: 'ram-veda-16',
  ram1: 'ram-veda-16',
  m2: 'ssd-nvme-1t',
  gpu: 'gpu-halcon-12',
  psu: 'psu-forja-650',
  atx24: 'cable-atx24',
  eps8: 'cable-eps8',
  pcie8: 'cable-pcie8',
};

const PART_NAMES: Record<PartKey, string> = {
  motherboard: 'placa base',
  cpu: 'CPU',
  cooler: 'disipador',
  ram0: 'módulo RAM A2',
  ram1: 'módulo RAM B2',
  m2: 'SSD M.2',
  gpu: 'GPU',
  psu: 'fuente de poder',
  atx24: 'cable 24-pin',
  eps8: 'cable EPS 8-pin',
  pcie8: 'cable PCIe 8-pin',
};

const SOCKET_FOR_PART: Record<PartKey, string> = {
  motherboard: 'socket-motherboard',
  cpu: 'socket-cpu',
  cooler: 'socket-cooler',
  ram0: 'socket-ram-0',
  ram1: 'socket-ram-1',
  m2: 'socket-m2',
  gpu: 'socket-gpu',
  psu: 'socket-psu',
  atx24: 'socket-atx24',
  eps8: 'socket-eps8',
  pcie8: 'socket-gpu-power',
};

const SOCKET_ACTION: Record<string, string> = {
  'socket-motherboard': 'Instalar placa base',
  'socket-cpu': 'Asentar CPU en el socket AM5',
  'socket-cooler': 'Montar disipador',
  'socket-ram-0': 'Insertar RAM en DIMM_A2',
  'socket-ram-1': 'Insertar RAM en DIMM_B2',
  'socket-m2': 'Instalar SSD M.2',
  'socket-gpu': 'Insertar GPU en PCIe x16',
  'socket-psu': 'Colocar fuente en su bahía',
  'socket-atx24': 'Conectar 24-pin a la placa',
  'socket-eps8': 'Conectar EPS de 8 pines',
  'socket-gpu-power': 'Conectar PCIe a la GPU',
  'socket-paste': 'Aplicar pasta sobre el IHS',
};

const SHOP_ITEM_IDS = ['cable-atx24', 'cable-eps8', 'cable-pcie8'];

interface DebugApi {
  start(): void;
  enterWorkbench(): void;
  focusMonitor(): void;
  focusClipboard(): void;
  exitFocus(): void;
  assemble(): void;
  power(): void;
  runBenchmark(): void;
  finishBenchmark(): void;
  deliver(): void;
  buyMissingCable(): void;
  openDelivery(): void;
  advance(seconds: number): void;
  openPanel(): void;
  setQuality(level: 'low' | 'medium' | 'high'): void;
  freezeGovernor(frozen: boolean): void;
  resetMetrics(): void;
  openApp(name: 'desktop' | 'browser' | 'order' | 'shop' | 'settings'): void;
  openSettings(): void;
  enterSeat(): void;
  exitSeat(): void;
  toggleRoomLight(): void;
  setQualityPreset(preset: 'auto' | 'low' | 'medium' | 'high'): void;
  setContrast(contrast: number): void;
  setScreenBrightness(value: number): void;
  state(): unknown;
}

declare global {
  interface Window {
    __benchcraft?: DebugApi;
    __benchcraftReady?: boolean;
  }
}

function damp(current: number, target: number, speed: number, dt: number): number {
  return THREE.MathUtils.damp(current, target, speed, dt);
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private rendererManager!: SceneManager;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private materials!: MaterialLibrary;
  private lighting!: Lighting;
  private workshop!: Workshop;
  private buildView!: BuildView;
  private fps!: FpsController;
  private focus!: WorkbenchCamera;
  private interaction!: Interaction;
  private reticle!: Reticle;
  private monitor!: MonitorOS;
  private clipboard!: Clipboard;
  private perf!: PerfPanel;
  private audio!: SoundSynth;
  private storage!: Storage;
  private postfx!: PostFx;
  private governor!: QualityGovernor;
  private physics!: Physics;
  private diagnostics!: Diagnostics;
  private loop!: Loop;
  private save!: PersistedSave;
  private graph!: AssemblyGraph;
  private mode: GameMode = 'boot';
  private started = false;
  private page: MonitorPage = 'desktop';
  private hover: HoverResult | null = null;
  private heldPart: PartKey | null = null;
  private heldScrew: string | null = null;
  private pasting = false;
  private lmbDown = false;
  private powered = false;
  private osBooted = false;
  private biosHandoff = -1;
  private lastEvaluation: ReturnType<typeof evaluatePower> | null = null;
  private thermalFault = false;
  private tempC = 26;
  private cpuRpm = 0;
  private caseRpm = 0;
  private gpuRpm = 0;
  private clockFactor = 1;
  private thermalSamples: number[] = [];
  private thermalSampleTimer = 0;
  private benchRunning = false;
  private benchElapsed = 0;
  private benchMaxTemp = 0;
  private benchScore = 0;
  private benchPassed = false;
  private benchClockSum = 0;
  private benchClockSamples = 0;
  private benchStartAt = 14;
  private lastMessage = 'Tienes 800 CR de capital. Abre el monitor y usa TIENDA → ATAJO 24-PIN.';
  private shopPage = 0;
  private pendingDeliveries: string[] = [];
  private delivered = false;
  private lastPrompt = '';
  private saveDebounce = -1;
  private clock = 0;
  private wasTransitioning = false;
  private readonly order = ORDERS[0]!;
  private gpuRenderer = 'desconocida';
  private shadowTimer = 0;
  private shadowsDirty = true;
  private gameReady = false;
  private touchStart = { x: 0, y: 0, pinch: 0 };
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private readonly gamepad = new GamepadReader();
  private chair!: ReturnType<typeof buildGamingChair>;
  private readonly chairPosition = new THREE.Vector3(1.85, 0, 1.25);
  private readonly chairVelocity = new THREE.Vector3();
  private browserTab: MonitorState['browserTab'] = 'home';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  async init(): Promise<void> {
    this.rendererManager = new SceneManager(this.canvas);
    this.rendererManager.renderer.shadowMap.autoUpdate = false;
    this.rendererManager.renderer.shadowMap.needsUpdate = true;
    this.scene = this.rendererManager.scene;
    this.camera = this.rendererManager.camera;
    this.scene.add(this.camera);
    this.materials = createMaterials();
    this.lighting = new Lighting(this.scene, this.rendererManager.renderer);
    this.workshop = new Workshop(this.materials);
    this.scene.add(this.workshop.root);
    this.buildView = new BuildView(this.materials, this.camera);
    this.scene.add(this.buildView.root);
    this.fps = new FpsController(this.camera);
    this.fps.enabled = false;
    this.focus = new WorkbenchCamera(this.camera);
    this.interaction = new Interaction(this.camera);
    this.interaction.register(this.workshop.root);
    this.interaction.register(this.buildView.root);
    this.buildChair();
    this.reticle = new Reticle();
    this.reticle.setHidden(true);
    this.monitor = new MonitorOS(this.rendererManager.renderer);
    this.workshop.screenMaterial.map = this.monitor.texture;
    this.workshop.screenMaterial.needsUpdate = true;
    this.clipboard = new Clipboard(this.workshop.clipboardPaper);
    this.perf = new PerfPanel();
    this.audio = new SoundSynth();
    this.storage = new Storage();
    this.diagnostics = new Diagnostics({
      onBeep: (beep) => this.audio.beep(beep.kind, beep.count),
      onLine: () => this.monitor.invalidate(),
      onPhase: (phase) => {
        if (phase === 'bios') this.biosHandoff = 1.4;
      },
    });
    this.postfx = new PostFx(
      this.rendererManager.renderer,
      this.scene,
      this.camera,
      window.innerWidth,
      window.innerHeight,
    );
    this.governor = new QualityGovernor(1, (level) => this.applyQuality(level));
    this.applyQuality(this.governor.current);
    this.shadowsDirty = true;
    this.physics = new Physics(this.materials, this.scene);
    void this.physics.init(this.workshop.physicsProps);
    this.lastEvaluation = null;

    const loaded = await this.storage.load();
    this.applyLoadedSave(loaded ?? defaultSave());
    this.readGpu();
    this.bindEvents();
    this.loop = new Loop((dt, _elapsed, rawMs) => this.frame(dt, rawMs));
    this.loop.start();
    this.exposeDebugApi();
    this.gameReady = true;
    window.__benchcraftReady = true;
    this.refreshInteractionStates();
  }

  private applyLoadedSave(loaded: PersistedSave): void {
    this.save = loaded;
    this.graph = new AssemblyGraph(loaded.build);
    this.delivered = loaded.phase === 'delivered';
    this.benchScore = loaded.benchScore;
    this.benchPassed = loaded.benchScore >= this.order.requirements.minBenchScore;
    this.pendingDeliveries = SHOP_ITEM_IDS.filter(
      (id) => loaded.purchases.includes(id) && !loaded.inventory.includes(id),
    );
    this.buildView.reset(loaded.build, (key) => this.partAvailable(key));
    const first = this.pendingDeliveries[0];
    if (first) this.buildView.showDelivery(first);
    this.settings = loaded.settings;
    this.page = 'desktop';
    this.applySettings();
    this.refreshChecklists();
  }

  private readGpu(): void {
    try {
      const gl = this.rendererManager.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null;
      if (ext) {
        this.gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
      } else {
        this.gpuRenderer = String(gl.getParameter(gl.RENDERER));
      }
    } catch {
      this.gpuRenderer = 'WebGL2 (sin info)';
    }
  }

  private applyQuality(level: (typeof QUALITY_LEVELS)[number]): void {
    this.rendererManager.setPixelRatio(level.pixelRatioCap);
    this.rendererManager.renderer.shadowMap.enabled = true;
    this.lighting.setShadowQuality(level.shadowMapSize);
    this.postfx.setBloom(level.bloom);
    this.postfx.setSsao(level.ssao);
    this.postfx.setPixelRatio(this.rendererManager.renderer.getPixelRatio());
    this.postfx.setSize(window.innerWidth, window.innerHeight);
  }

  private exposeDebugApi(): void {
    window.__benchcraft = {
      start: () => this.startGame(false),
      enterWorkbench: () => this.enterWorkbench(),
      focusMonitor: () => this.enterMonitor(),
      focusClipboard: () => this.enterClipboard(),
      exitFocus: () => this.exitFocus(),
      assemble: () => this.assembleForTest(),
      power: () => this.powerButton(),
      runBenchmark: () => this.startBench(),
      finishBenchmark: () => {
        if (!this.benchRunning) this.startBench();
        this.advance(15.8);
      },
      buyMissingCable: () => this.buyPart('cable-atx24'),
      openDelivery: () => this.openDelivery(),
      deliver: () => this.deliverOrder(),
      advance: (seconds) => this.advance(seconds),
      openPanel: () => {
        this.buildView.setPanelOpen(true);
        this.refreshInteractionStates();
      },
      setQuality: (level) => this.setQualityPreset(level),
      setQualityPreset: (preset) => this.setQualityPreset(preset),
      openSettings: () => this.openSettings(),
      openApp: (name) => this.applyMonitorAction(`app:${name}`),
      setContrast: (contrast) => this.setContrast(contrast),
      setScreenBrightness: (value) => this.setScreenBrightness(value),
      toggleRoomLight: () => this.toggleRoomLight(),
      enterSeat: () => this.enterChair(),
      exitSeat: () => this.exitChair(),
      freezeGovernor: (frozen) => {
        this.governor.enabled = !frozen;
      },
      resetMetrics: () => {
        this.loop.resetStats();
        this.governor.resetWindow();
      },
      state: () => this.snapshot(),
    };
  }

  private snapshot(): Record<string, unknown> {
    const stats = this.loop.statsSnapshot;
    const render = this.rendererManager.rendererInfo;
    return {
      mode: this.mode,
      started: this.started,
      ready: this.gameReady,
      page: this.page,
      wallet: this.save.wallet,
      reputation: this.save.reputation,
      delivered: this.delivered,
      powered: this.powered,
      osBooted: this.osBooted,
      postPhase: this.diagnostics.phase,
      postCanBoot: this.lastEvaluation?.canBoot ?? null,
      postLines: this.diagnostics.visibleLines.map((line) => line.text),
      benchRunning: this.benchRunning,
      benchScore: this.benchScore,
      benchMaxTemp: this.benchMaxTemp,
      benchProgress: this.benchElapsed / this.benchStartAt,
      mechanicalComplete: this.mechanicalComplete(),
      orderMet: this.orderMet(),
      quality: this.governor.current.name,
      settings: { ...this.settings },
      controller: { connected: this.gamepad.connected, id: this.gamepad.controllerId },
      player: { x: this.fps.position.x, z: this.fps.position.z, yaw: this.fps.yaw, pitch: this.fps.pitch },
      benchYaw: this.focus.orbitYawRadians,
      guidance: this.guidance(),
      casePosition: this.buildView.caseMesh.root.position.toArray(),
      chair: { seated: this.mode === 'chair', x: this.chairPosition.x, z: this.chairPosition.z, height: this.camera.position.y },
      gpu: this.gpuRenderer,
      calls: render.calls,
      triangles: render.triangles,
      memory: {
        textures: this.rendererManager.renderer.info.memory.textures,
        geometries: this.rendererManager.renderer.info.memory.geometries,
        programs: this.rendererManager.renderer.info.programs?.length ?? 0,
      },
      postLed: this.lastEvaluation?.led ?? null,
      tempC: this.tempC,
      frame: stats,
      governor: this.governor.metrics(),
      physics: this.physics.status,
      build: this.save.build,
      pending: this.pendingDeliveries,
      interactionEnabled: this.interaction.targets.filter((mesh) => mesh.userData['enabled'] !== false).map((mesh) => mesh.userData['interaction']),
    };
  }

  private advance(seconds: number): void {
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 0; i < steps; i += 1) this.simulate(0.05, false);
  }

  private frame(dt: number, rawMs: number): void {
    this.simulate(dt, true);
    const info = this.rendererManager.rendererInfo;
    this.perf.update(
      {
        frame: this.loop.statsSnapshot,
        governor: this.governor.metrics(),
        quality: this.governor.current.name,
        calls: info.calls,
        triangles: info.triangles,
        textures: this.rendererManager.renderer.info.memory.textures,
        geometries: this.rendererManager.renderer.info.memory.geometries,
        programs: this.rendererManager.renderer.info.programs?.length ?? 0,
        gpu: this.gpuRenderer,
        audio: this.audio.isInitialized && !this.audio.isMuted,
        physics: this.physics.status,
      },
      this.clock,
    );
    this.shadowTimer += dt;
    if (this.shadowsDirty || this.shadowTimer > 0.75) {
      this.rendererManager.renderer.shadowMap.needsUpdate = true;
      this.shadowTimer = 0;
      this.shadowsDirty = false;
    }
    this.rendererManager.renderer.info.reset();
    this.postfx.render();
    this.governor.push(rawMs);
  }

  private simulate(dt: number, renderReady: boolean): void {
    this.clock += dt;
    if (this.mode === 'walk' && this.started) {
      this.fps.update(dt);
    } else if (this.mode !== 'boot') {
      this.focus.update(dt);
      if (this.mode === 'chair') this.rollChair(dt);
    }

    if (this.focus.transitioning !== this.wasTransitioning) {
      this.wasTransitioning = this.focus.transitioning;
      if (!this.wasTransitioning) this.refreshInteractionStates();
    }
    if (this.mode === 'returning' && !this.focus.isReturning && !this.focus.transitioning) {
      this.mode = 'walk';
      this.fps.enabled = this.started;
      this.fps.apply();
      this.reticle.setHidden(false);
      this.refreshInteractionStates();
    }

    this.updateHoverAndPrompt();
    this.updateScrewInput(dt);
    this.updatePasteInput(dt);
    this.updateGamepad(dt);
    this.diagnostics.update(dt);
    if (this.biosHandoff > 0) {
      this.biosHandoff -= dt;
      if (this.biosHandoff <= 0) {
        this.osBooted = true;
        if (this.page === 'bios') this.page = 'os';
      }
    }
    this.updateThermal(dt);
    this.updateBench(dt);
    this.buildView.update(dt, this.cpuRpm, this.gpuRpm);
    this.buildView.caseMesh.update(dt, this.caseRpm);
    this.physics.step(dt);
    this.lighting.update(dt);
    this.updateMonitorAndClipboard();
    if (renderReady && this.saveDebounce > 0) {
      this.saveDebounce -= dt;
      if (this.saveDebounce <= 0) this.persistNow();
    }
  }

  private updateThermal(dt: number): void {
    if (!this.powered) return;
    const cpu = this.save.build.cpuId ? getPart(this.save.build.cpuId) : null;
    const gpu = this.save.build.gpuId ? getPart(this.save.build.gpuId) : null;
    const cooler = this.save.build.coolerId ? getPart(this.save.build.coolerId) : null;
    const cpuTdp = cpu && isCpu(cpu) ? cpu.tdp : 0;
    const gpuTdp = gpu && isGpu(gpu) ? gpu.tdp : 0;
    const rpmMax = cooler && isCooler(cooler) ? cooler.rpmMax : 1900;
    const targetRpm = cooler
      ? THREE.MathUtils.lerp(850, rpmMax, THREE.MathUtils.clamp((this.tempC - 34) / 48, 0, 1))
      : 0;
    this.cpuRpm = damp(this.cpuRpm, targetRpm, 2.2, dt);
    this.caseRpm = damp(this.caseRpm, cooler ? 840 + Math.max(0, this.tempC - 35) * 13 : 0, 2, dt);
    this.gpuRpm = damp(this.gpuRpm, this.benchRunning ? 1500 : 620, 2, dt);

    const powerW = this.benchRunning
      ? stressPower(cpuTdp + gpuTdp * 0.9, this.benchElapsed)
      : 28 + (gpuTdp > 0 ? 12 : 0);
    const next = stepThermal(
      this.tempC,
      {
        powerW: Math.max(6, powerW),
        ambientC: THERMAL.ambientC,
        rpm: this.cpuRpm,
        rpmMax,
        hasPaste: this.save.build.pasteApplied,
        dust: 0.06,
      },
      dt,
    );
    this.tempC = next.tempC;
    this.clockFactor = next.clockFactor;
    this.audio.setFanRpm(Math.max(this.cpuRpm, this.caseRpm * 0.7));
    this.thermalSampleTimer += dt;
    if (this.thermalSampleTimer > 0.2) {
      this.thermalSampleTimer = 0;
      this.thermalSamples.push(this.tempC);
      if (this.thermalSamples.length > 100) this.thermalSamples.shift();
    }
    if (this.benchRunning) {
      this.benchMaxTemp = Math.max(this.benchMaxTemp, this.tempC);
      this.benchClockSum += this.clockFactor;
      this.benchClockSamples += 1;
    }
    if (this.tempC >= THERMAL.shutdownC) {
      this.lastMessage = 'APAGADO TÉRMICO: la CPU superó 105 °C. Revisa pasta y ventilación.';
      this.thermalFault = true;
      this.audio.error();
      this.powerOff('thermal');
    } else if (this.tempC >= THERMAL.throttleC && !this.benchRunning) {
      this.lastMessage = 'Throttled activo: la CPU se protege. Mejora la refrigeración.';
    }
  }

  private updateBench(dt: number): void {
    if (!this.benchRunning || !this.powered) return;
    const duration = 14;
    this.benchElapsed += dt;
    if (this.benchElapsed >= duration) {
      const report = evaluateBuild(this.save.build);
      const cpu = this.save.build.cpuId ? getPart(this.save.build.cpuId) : null;
      const gpu = this.save.build.gpuId ? getPart(this.save.build.gpuId) : null;
      const cooler = this.save.build.coolerId ? getPart(this.save.build.coolerId) : null;
      const ramGb = report.totals.ramGb;
      const vram = gpu && isGpu(gpu) ? gpu.vramGb : 0;
      const cores = cpu && isCpu(cpu) ? cpu.cores : 0;
      const capacity = cooler && isCooler(cooler) ? cooler.tdpCapacity : 0;
      const base = 4600 + ramGb * 22 + vram * 90 + cores * 55 + capacity * 3 + (this.save.build.pasteApplied ? 400 : 0) + (this.save.build.panelScrews >= 2 ? 150 : 0);
      const avgClock = this.benchClockSamples > 0 ? this.benchClockSum / this.benchClockSamples : 0.5;
      const thermalPenalty = Math.max(0.35, 1 - Math.max(0, this.benchMaxTemp - 88) / 34);
      const score = Math.round(base * avgClock * thermalPenalty);
      this.benchScore = score;
      this.benchPassed = score >= this.order.requirements.minBenchScore && this.benchMaxTemp <= this.order.requirements.maxCpuTempC;
      this.benchRunning = false;
      this.page = 'os';
      this.save.benchScore = score;
      this.save.benchSeconds = duration;
      this.lastMessage = this.benchPassed
        ? `Benchmark ${score} puntos · ${this.benchMaxTemp.toFixed(1)} °C máx. Listo para entregar.`
        : `Benchmark ${score} puntos · revísalo: ${this.benchMaxTemp.toFixed(1)} °C o score insuficiente.`;
      if (this.benchPassed) this.audio.success();
      else this.audio.error();
      this.scheduleSave();
      this.monitor.invalidate();
      this.refreshInteractionStates();
    }
  }

  private updateHoverAndPrompt(): void {
    if (!this.started || this.mode === 'boot' || this.mode === 'returning') {
      this.hover = null;
      this.reticle.hidePrompt();
      return;
    }
    if (this.mode === 'chair' && !this.focus.transitioning) {
      this.setPrompt('', 'E LEVANTARTE · WASD RODAR · MIRAR CON EL RATÓN');
      return;
    }
    if (this.mode === 'monitor') {
      this.reticle.setHidden(true);
      this.setPrompt('', 'RMB SALIR · RATÓN MOVER · LMB PULSAR');
      return;
    }
    if (this.mode === 'clipboard') {
      this.reticle.setHidden(true);
      this.setPrompt('', 'RMB SALIR · LA ORDEN QUEDA EN TU MANO');
      return;
    }
    if (this.focus.transitioning) {
      this.hover = null;
      this.reticle.hidePrompt();
      return;
    }
    this.hover = this.interaction.update();
    let prompt = '';
    if (this.mode === 'walk') {
      if (this.hover?.id === 'enter-bench') prompt = '[E] TRABAJAR EN LA MESA';
      else if (this.hover?.id === 'use-monitor') prompt = '[E] USAR MONITOR';
      else if (this.hover?.id === 'use-clipboard') prompt = '[E] LEER EL PEDIDO';
      else if (this.hover?.id === 'toggle-room-light') prompt = this.settings.roomLight ? '[E] APAGAR LUZ DEL TALLER' : '[E] ENCENDER LUZ DEL TALLER';
    } else if (this.mode === 'bench') {
      prompt = this.benchPrompt(this.hover?.id ?? null);
    }
    this.setPromptRaw(prompt);
  }

  private benchPrompt(id: string | null): string {
    if (this.heldPart) {
      if (id && id === SOCKET_FOR_PART[this.heldPart]) return `[LMB] ${SOCKET_ACTION[id] ?? 'Instalar pieza'}`;
      return 'R ROTAR PIEZA · E DEJAR';
    }
    if (this.buildView.hasPaste && !id) return 'E GUARDAR JERINGA · LMB EN LA CPU APLICA PASTA';
    if (!id) return '';
    if (id === 'take-screwdriver') return '[E] COGER DESTORNILLADOR';
    if (id === 'take-paste') return '[E] COGER JERINGA MX-6';
    if (id === 'open-delivery') return '[E] ABRIR CAJA DE ENTREGA';
    if (id === 'open-panel') return '[E] ABRIR PANEL LATERAL';
    if (id === 'close-panel') return '[E] CERRAR PANEL';
    if (id === 'power-button') return this.powered ? '[E] APAGAR EQUIPO' : '[E] ENCENDER EQUIPO';
    if (id.startsWith('take-')) {
      const key = id.slice(5) as PartKey;
      const name = PART_NAMES[key] ?? 'pieza';
      const prereq = this.prereqReason(key);
      return prereq ? `[E] ${prereq}` : `[E] COGER ${name}`;
    }
    if (id === 'panel-screw-0' || id === 'panel-screw-1') {
      const seated = this.buildView.screwSeated(id);
      return `[LMB] ${seated ? 'AFLOJAR' : 'ATORNILLAR'} TORNILLO DEL PANEL`;
    }
    if (
      id.startsWith('mb-screw-') ||
      id.startsWith('cooler-screw-') ||
      id.startsWith('psu-screw-') ||
      id === 'gpu-screw' ||
      id === 'm2-screw'
    ) {
      return '[LMB] ATORNILLAR (MANTENER)';
    }
    if (id.startsWith('socket-')) {
      if (id === 'socket-paste') return '[LMB] APLICAR PASTA TÉRMICA';
      if (SOCKET_ACTION[id]) return `[LMB] ${SOCKET_ACTION[id]}`;
    }
    return '';
  }

  private setPromptRaw(prompt: string): void {
    if (this.gamepad.connected) prompt = this.asControllerPrompt(prompt);
    if (prompt === this.lastPrompt) return;
    this.lastPrompt = prompt;
    this.reticle.setHovered(prompt.length > 0);
    if (!prompt) {
      this.reticle.hidePrompt();
      return;
    }
    const match = /^\[([^\]]+)\]\s*(.*)$/.exec(prompt);
    if (match) this.reticle.showPrompt(match[1] ?? '', match[2] ?? '');
    else this.reticle.showPrompt('', prompt);
  }

  private setPrompt(key: string, label: string): void {
    if (this.gamepad.connected) {
      const mapped = this.asControllerPrompt(`[${key}] ${label}`);
      const match = /^\[([^\]]+)\]\s*(.*)$/.exec(mapped);
      this.reticle.showPrompt(match?.[1] ?? '', match?.[2] ?? mapped);
      return;
    }
    this.reticle.showPrompt(key, label);
  }

  private asControllerPrompt(prompt: string): string {
    return prompt
      .replaceAll('[E]', '[X]')
      .replaceAll('[LMB]', '[□]')
      .replaceAll('[RMB]', '[○]')
      .replaceAll('R ROTAR', 'Δ ROTAR')
      .replaceAll('E DEJAR', 'X DEJAR')
      .replaceAll('RMB SALIR', '○ VOLVER')
      .replaceAll('LMB PULSAR', '□ PULSAR')
      .replaceAll('RATÓN MOVER', 'STICK DERECHO MOVER');
  }

  private prereqReason(key: PartKey): string | null {
    const build = this.save.build;
    if (key === 'motherboard' || key === 'psu') return null;
    if (key === 'cpu') return build.motherboardId ? null : 'MONTA LA PLACA BASE ANTES';
    if (key === 'cooler') return build.cpuId ? null : 'PRIMERO LA CPU';
    if (key === 'ram0' || key === 'ram1') return build.motherboardId ? null : 'MONTA LA PLACA BASE ANTES';
    if (key === 'm2') return build.motherboardId ? null : 'MONTA LA PLACA BASE ANTES';
    if (key === 'gpu') return build.motherboardId ? null : 'MONTA LA PLACA BASE ANTES';
    if (key === 'atx24' || key === 'eps8') return build.psuId && build.motherboardId ? null : 'PSU Y PLACA PRIMERO';
    if (key === 'pcie8') return build.psuId && build.gpuId ? null : 'NECESITAS PSU Y GPU';
    return null;
  }

  private refreshInteractionStates(): void {
    const walkEnabled = ['enter-bench', 'use-monitor', 'use-clipboard', 'toggle-room-light'];
    if (this.mode !== 'bench') {
      this.interaction.setAllDisabledExcept(this.mode === 'walk' || this.mode === 'chair' ? walkEnabled : []);
      return;
    }
    if (this.focus.transitioning) {
      this.interaction.setAllDisabledExcept([]);
      return;
    }
    const enabled: string[] = ['power-button'];
    const poweredOff = !this.powered;
    const build = this.save.build;
    if (poweredOff && !this.heldPart) {
      if (!this.buildView.hasScrewdriver) enabled.push('take-screwdriver');
      if (!this.buildView.hasPaste && !build.pasteApplied && this.save.build.cpuId) enabled.push('take-paste');
      if (this.buildView.deliveryPart) enabled.push('open-delivery');
      if (this.buildView.isPanelOpen) enabled.push('close-panel');
      else {
        if (build.panelScrews === 0) enabled.push('open-panel');
        enabled.push('panel-screw-0', 'panel-screw-1');
      }
      if (build.motherboardId) enabled.push('mb-screw-0', 'mb-screw-1', 'mb-screw-2', 'mb-screw-3');
      if (build.coolerId) enabled.push('cooler-screw-0', 'cooler-screw-1');
      if (build.psuId) enabled.push('psu-screw-0', 'psu-screw-1', 'psu-screw-2', 'psu-screw-3');
      if (build.gpuId) enabled.push('gpu-screw');
      if (build.storageIds.length > 0) enabled.push('m2-screw');

      if (!this.buildView.hasPaste) {
        for (const key of PART_KEYS) {
          if (this.buildView.isAvailable(key) && !this.prereqReason(key)) enabled.push(`take-${key}`);
        }
      }
    }
    const socket = this.heldPart ? SOCKET_FOR_PART[this.heldPart] : null;
    if (socket && poweredOff && !this.prereqReason(this.heldPart!)) enabled.push(socket);
    if (!this.heldPart && this.buildView.hasPaste && build.cpuId && !build.pasteApplied && !this.powered) {
      enabled.push('socket-paste');
    }
    this.interaction.setAllDisabledExcept(enabled);
  }

  private handleKey(code: string, down: boolean): void {
    if (code === 'F1' && down) {
      this.openHelp();
      return;
    }
    if (code === 'F3') {
      if (down) this.perf.toggle();
      return;
    }
    if (code === 'KeyM') {
      if (down) this.audio.toggleMuted();
      return;
    }
    if (code === 'KeyL' && down) {
      this.toggleRoomLight();
      return;
    }
    if (code === 'KeyR' && down) {
      this.rotateHeld();
      return;
    }
    if (code === 'KeyE' && down) {
      this.useHovered();
      return;
    }
    if (this.mode === 'walk' || this.mode === 'chair') this.fps.handleKey(code, down);
  }

  private onMouseDown(button: number): void {
    if (button === 2) {
      this.exitFocus();
      return;
    }
    if (button !== 0) return;
    this.lmbDown = true;
    if (this.mode === 'chair' && !this.focus.transitioning) {
      this.setPrompt('', 'E LEVANTARTE · WASD RODAR · MIRAR CON EL RATÓN');
      return;
    }
    if (this.mode === 'monitor') {
      const action = this.monitor.click();
      if (action) this.applyMonitorAction(action);
      return;
    }
    if (this.mode !== 'bench' || this.focus.transitioning) return;
    const id = this.hover?.id;
    if (!id) return;
    if (this.isScrewId(id)) {
      if (!this.buildView.hasScrewdriver) this.equipScrewdriver();
      this.heldScrew = id;
      return;
    }
    if (id === 'socket-paste') {
      if (!this.buildView.hasPaste) this.buildView.equipPaste();
      this.pasting = true;
      return;
    }
    if (this.heldPart && id === SOCKET_FOR_PART[this.heldPart]) this.installHeldPart();
  }

  private isScrewId(id: string): boolean {
    return (
      id.startsWith('panel-screw-') ||
      id.startsWith('mb-screw-') ||
      id.startsWith('cooler-screw-') ||
      id.startsWith('psu-screw-') ||
      id === 'gpu-screw' ||
      id === 'm2-screw'
    );
  }

  private updateScrewInput(dt: number): void {
    if (!this.heldScrew || !this.lmbDown) return;
    const result = this.buildView.tightenScrew(this.heldScrew, dt, true);
    if (!result) return;
    if (result.turned) this.audio.ratchet(result.progress);
    if (result.justSeated || result.justLoosened) this.applyScrewResult(this.heldScrew, result);
  }

  private applyScrewResult(id: string, result: ScrewUpdate): void {
    const build = this.save.build;
    if (id.startsWith('panel-screw-')) {
      if (result.justSeated) build.panelScrews = Math.min(2, build.panelScrews + 1);
      if (result.justLoosened) {
        build.panelScrews = Math.max(0, build.panelScrews - 1);
        const index = Number(id.slice(-1));
        if (Number.isFinite(index)) {
          this.physics.dropScrew(this.buildView.panelScrewWorld(index), this.buildView.panelScrewQuaternion(index));
          this.audio.latch();
        }
      }
    } else if (id.startsWith('mb-screw-')) {
      build.motherboardScrews = Math.min(4, build.motherboardScrews + 1);
    } else if (id.startsWith('cooler-screw-')) {
      build.coolerScrews = Math.min(2, build.coolerScrews + 1);
    } else if (id.startsWith('psu-screw-')) {
      build.psuScrews = Math.min(4, build.psuScrews + 1);
    } else if (id === 'gpu-screw') {
      build.gpuScrew = true;
    } else if (id === 'm2-screw') {
      build.m2Screw = true;
    }
    this.save.totalScrews += result.justSeated ? 1 : 0;
    this.audio.torque();
    this.lastMessage = result.justLoosened ? 'Tornillo retirado. El panel ya se puede abrir.' : 'Asiento de torque alcanzado. Bien hecho.';
    this.scheduleSave();
    this.monitor.invalidate();
    this.refreshInteractionStates();
  }

  private updatePasteInput(dt: number): void {
    if (!this.pasting || !this.lmbDown || !this.buildView.hasPaste) return;
    if (this.hover?.id !== 'socket-paste') return;
    const amount = Math.min(1, this.buildView.pasteAmount + dt / 0.9);
    this.buildView.setPasteProgress(amount);
    if (Math.floor(amount * 8) !== Math.floor((amount - dt / 0.9) * 8)) this.audio.paste();
    if (amount >= 1) {
      this.save.build.pasteApplied = true;
      this.buildView.commitPaste();
      this.pasting = false;
      this.lastMessage = 'Una gota centrada y uniforme. Contacto térmico asegurado.';
      this.audio.latch();
      this.scheduleSave();
      this.refreshInteractionStates();
    }
  }

  private useHovered(): void {
    if (!this.started) return;
    if (this.mode === 'chair' && !this.hover) {
      this.exitChair();
      return;
    }
    if (this.mode === 'walk' || this.mode === 'chair') {
      const id = this.hover?.id;
      if (id === 'enter-bench') this.enterWorkbench();
      else if (id === 'use-monitor') this.enterMonitor();
      else if (id === 'use-clipboard') this.enterClipboard();
      else if (id === 'toggle-room-light') this.toggleRoomLight();
      else if (id === 'use-chair') this.enterChair();
      return;
    }
    if (this.mode !== 'bench' || this.focus.transitioning) return;
    if (this.heldPart) {
      this.stowHeld();
      return;
    }
    const id = this.hover?.id;
    if (!id) {
      if (this.buildView.hasPaste) {
        this.buildView.stowPasteIfUnused();
        this.pasting = false;
        this.refreshInteractionStates();
      }
      return;
    }
    if (id.startsWith('take-')) {
      const key = id.slice(5);
      if (key === 'screwdriver') this.equipScrewdriver();
      else if (key === 'paste') this.equipPasteTool();
      else this.pickPart(key as PartKey);
      return;
    }
    if (id === 'open-panel') this.togglePanel(true);
    else if (id === 'close-panel') this.togglePanel(false);
    else if (id === 'power-button') this.powerButton();
    else if (id === 'open-delivery') this.openDelivery();
  }

  private equipScrewdriver(): void {
    this.buildView.equipScrewdriver();
    this.audio.click();
    this.lastMessage = 'Destornillador en mano: mantén LMB sobre el tornillo.';
    this.refreshInteractionStates();
  }

  private equipPasteTool(): void {
    if (!this.save.build.cpuId || this.save.build.pasteApplied) return;
    this.buildView.equipPaste();
    this.audio.click();
    this.lastMessage = 'Una gota de 2 mm sobre el centro del IHS, sin burbujas.';
    this.refreshInteractionStates();
  }

  private pickPart(key: PartKey): void {
    const reason = this.prereqReason(key);
    if (reason) {
      this.audio.error();
      this.lastMessage = reason;
      return;
    }
    if (this.buildView.pickPart(key)) {
      this.heldPart = key;
      this.audio.plug();
      this.lastMessage = `${PART_NAMES[key]} en la mano. R lo gira, E lo deja.`;
      this.refreshInteractionStates();
    }
  }

  private stowHeld(): void {
    if (!this.heldPart) return;
    this.buildView.stowHeld();
    this.heldPart = null;
    this.audio.latch();
    this.refreshInteractionStates();
  }

  private rotateHeld(): void {
    if (!this.heldPart) return;
    this.buildView.rotateHeld();
    this.audio.click();
  }

  private installHeldPart(): void {
    const key = this.heldPart;
    if (!key) return;
    if (!this.buildView.installHeld()) return;
    this.applyInstallToState(key);
    this.heldPart = null;
    this.audio.latch();
    if (CABLE_KEYS.includes(key as 'atx24' | 'eps8' | 'pcie8')) this.audio.plug();
    this.lastMessage = `${PART_NAMES[key]} instalado. Buen encaje.`;
    this.scheduleSave();
    this.monitor.invalidate();
    this.shadowsDirty = true;
    this.refreshInteractionStates();
  }

  private applyInstallToState(key: PartKey): void {
    const build = this.save.build;
    if (!build.caseId) this.graph.installPart('case', 'case-vela-m2');
    this.graph.installPart(key, PART_CATALOG_ID[key]);
    if (key === 'cpu') this.buildView.toggleCpuLever(true);
  }

  private togglePanel(open: boolean): void {
    if (!open && !this.buildView.isPanelOpen) return;
    if (open && this.save.build.panelScrews > 0) return;
    this.buildView.setPanelOpen(open);
    this.shadowsDirty = true;
    this.audio.plug();
    this.lastMessage = open ? 'Panel abierto: cuidado con el cable de señal del vidrio.' : 'Panel cerrado: alinea los dos tornillos cautivos.';
    this.refreshInteractionStates();
  }

  private powerButton(): void {
    if (this.powered) {
      this.lastMessage = 'Equipo apagado. Los componentes son editables de nuevo.';
      this.powerOff('user');
      return;
    }
    this.lmbDown = false;
    this.pasting = false;
    const result = this.diagnostics.start(this.save.build);
    this.lastEvaluation = result;
    this.thermalFault = false;
    this.buildView.setDebugLed(result.led);
    this.audio.power();
    if (result.canBoot) {
      this.powered = true;
      this.osBooted = false;
      this.biosHandoff = -1;
      this.tempC = 27;
      this.caseRpm = 0;
      this.cpuRpm = 0;
      this.audio.fanStart();
      this.buildView.setPowered(true);
      this.page = 'bios';
      this.benchElapsed = 0;
      this.benchMaxTemp = 0;
      this.benchClockSum = 0;
      this.benchClockSamples = 0;
      this.lastMessage = 'Pitido corto de relé. POST en curso, no toques nada.';
    } else {
      this.powered = false;
      this.osBooted = false;
      this.audio.fanStop();
      this.buildView.setPowered(false, true);
      this.page = 'fault';
      this.lastMessage = result.faults[0]?.headline ?? 'Sin raíl de standby. Rechazo físico detectado.';
    }
    this.refreshInteractionStates();
    this.monitor.invalidate();
  }

  private powerOff(reason: 'user' | 'thermal'): void {
    this.powered = false;
    this.osBooted = false;
    this.benchRunning = false;
    this.biosHandoff = -1;
    this.diagnostics.reset();
    this.buildView.setDebugLed(null);
    this.buildView.setPowered(false, reason === 'thermal');
    this.audio.fanStop();
    this.cpuRpm = 0;
    this.caseRpm = 0;
    this.gpuRpm = 0;
    if (reason === 'user') {
      this.lastEvaluation = null;
      this.page = 'desktop';
      this.thermalFault = false;
    } else {
      this.page = 'fault';
      this.lastEvaluation = null;
    }
    this.refreshInteractionStates();
    this.monitor.invalidate();
  }

  private startBench(): void {
    if (!this.powered || !this.osBooted || this.benchRunning) return;
    this.benchRunning = true;
    this.benchElapsed = 0;
    this.benchStartAt = 14;
    this.benchMaxTemp = this.tempC;
    this.benchClockSum = 0;
    this.benchClockSamples = 0;
    this.benchScore = 0;
    this.benchPassed = false;
    this.page = 'stress';
    this.lastMessage = 'Carga sostenida: 14 segundos de estrés sintético.';
    this.monitor.invalidate();
  }

  private buyPart(id: string): boolean {
    const item = this.shopItems().find((entry) => entry.id === id);
    const part = getPart(id);
    if (!item || item.state !== 'available') return false;
    this.save.wallet -= part.price;
    this.save.purchases.push(id);
    this.pendingDeliveries.push(id);
    if (this.pendingDeliveries.length === 1) this.buildView.showDelivery(id);
    this.lastMessage = `${part.name} en ruta: abre la caja física en la bandeja.`;
    this.audio.delivery();
    this.scheduleSave();
    this.monitor.invalidate();
    this.refreshInteractionStates();
    return true;
  }

  private openDelivery(): void {
    const current = this.pendingDeliveries[0];
    if (!current) return;
    const key = this.shopKeyForId(current);
    this.pendingDeliveries.shift();
    this.save.inventory.push(current);
    if (key) this.buildView.setPartAvailable(key, true);
    this.buildView.hideDelivery();
    const next = this.pendingDeliveries[0];
    if (next) this.buildView.showDelivery(next);
    this.audio.delivery();
    this.lastMessage = 'Entrega abierta. Ya está en la bandeja de montaje.';
    this.scheduleSave();
    this.monitor.invalidate();
    this.refreshInteractionStates();
  }

  private shopKeyForId(id: string): PartKey | null {
    for (const key of PART_KEYS) {
      if (PART_CATALOG_ID[key] === id) return key;
    }
    return null;
  }

  private partAvailable(key: PartKey): boolean {
    if (this.buildView.isInstalled(key)) return false;
    if (key === 'atx24') return this.save.inventory.includes(PART_CATALOG_ID.atx24);
    return true;
  }

  private shopItems(): ShopItemView[] {
    return SHOP_ITEM_IDS.map((id): ShopItemView => {
      const part = getPart(id);
      const key = this.shopKeyForId(id);
      const installed = key ? this.buildView.isInstalled(key) : false;
      const owned = installed || this.save.inventory.includes(id) || this.save.purchases.includes(id);
      const state = owned || id !== 'cable-atx24'
        ? 'owned'
        : this.save.wallet < part.price
          ? 'poor'
          : 'available';
      return {
        id,
        name: part.name,
        detail: part.description,
        price: part.price,
        state,
      };
    });
  }

  private applyMonitorAction(action: string): void {
    this.audio.click();
    if (action === 'app:desktop') this.page = 'desktop';
    else if (action === 'app:order') this.page = 'order';
    else if (action === 'app:shop') this.page = 'shop';
    else if (action === 'app:system') this.page = this.osBooted ? 'os' : this.diagnostics.phase === 'off' ? 'desktop' : 'bios';
    else if (action === 'app:settings') this.page = 'settings';
    else if (action === 'app:browser') {
      this.page = 'browser';
      this.browserTab = 'home';
    } else if (action === 'app:start') this.monitor.toggleStartMenu();
    else if (action.startsWith('browser:')) {
      const tab = action.slice('browser:'.length);
      this.page = 'browser';
      this.browserTab = tab === 'guide' ? 'guide' : tab === 'parts' ? 'parts' : tab === 'post' ? 'post' : 'home';
      this.monitor.toggleStartMenu();
    }
    else if (action.startsWith('app:')) this.monitor.closeStartMenu();
    else if (action === 'page:order') this.page = 'order';
    else if (action === 'page:shop') this.page = 'shop';
    else if (action === 'page:system') this.page = this.osBooted ? 'os' : this.diagnostics.phase === 'off' ? 'order' : 'bios';
    else if (action === 'page:settings') this.page = 'settings';
    else if (action === 'shop:prev') this.shopPage = Math.max(0, this.shopPage - 1);
    else if (action === 'shop:next') this.shopPage = Math.min(1, this.shopPage + 1);
    else if (action === 'settings:quality') this.cycleQuality();
    else if (action === 'settings:contrast-minus') this.setContrast(Math.max(0.65, this.settings.contrast - 0.04));
    else if (action === 'settings:contrast-plus') this.setContrast(Math.min(1.4, this.settings.contrast + 0.04));
    else if (action === 'settings:screen-minus') this.setScreenBrightness(Math.max(0.55, this.settings.screenBrightness - 0.05));
    else if (action === 'settings:screen-plus') this.setScreenBrightness(Math.min(1.4, this.settings.screenBrightness + 0.05));
    else if (action === 'settings:room') this.toggleRoomLight();
    else if (action === 'settings:invert') {
      this.settings.invertY = !this.settings.invertY;
      this.applySettings();
      this.persistNow();
    } else if (action === 'settings:sensitivity-minus') this.setSensitivity(Math.max(0.35, this.settings.sensitivity - 0.1));
    else if (action === 'settings:sensitivity-plus') this.setSensitivity(Math.min(2, this.settings.sensitivity + 0.1));
    else if (action.startsWith('buy:')) this.buyPart(action.slice(4));
    else if (action === 'bench') this.startBench();
    else if (action === 'deliver') this.deliverOrder();
    this.monitor.invalidate();
  }

  private mechanicalComplete(): boolean {
    const b = this.save.build;
    return (
      b.panelScrews >= 2 &&
      !this.buildView.isPanelOpen &&
      b.motherboardScrews >= 4 &&
      b.coolerScrews >= 2 &&
      b.psuScrews >= 4 &&
      b.gpuScrew &&
      b.m2Screw &&
      b.pasteApplied &&
      b.cables.atx24 &&
      b.cables.eps8 &&
      b.cables.pcie8 &&
      b.motherboardId !== null &&
      b.cpuId !== null &&
      b.coolerId !== null &&
      b.gpuId !== null &&
      b.psuId !== null &&
      b.ramIds.length >= 2 &&
      b.storageIds.length > 0
    );
  }

  private orderMet(): boolean {
    const req = this.order.requirements;
    const report = evaluateBuild(this.save.build);
    if (!report.ok || !this.mechanicalComplete()) return false;
    const mb = this.save.build.motherboardId ? getPart(this.save.build.motherboardId) : null;
    return (
      (mb && isMotherboard(mb) && mb.socket === req.socket) === true &&
      report.totals.ramGb >= req.minRamGb &&
      report.totals.vramGb >= req.minVramGb &&
      report.totals.storageGb >= req.minStorageGb &&
      report.totals.psuWatts >= req.minPsuWatts &&
      this.benchScore >= req.minBenchScore &&
      this.benchMaxTemp <= req.maxCpuTempC &&
      this.benchPassed
    );
  }

  private deliverOrder(): void {
    if (!this.orderMet() || this.delivered) {
      this.lastMessage = 'Aún no: cierra la mecánica completa y supera el benchmark de la orden.';
      this.audio.error();
      return;
    }
    this.save.wallet += this.order.payout;
    this.save.reputation += this.order.reputation;
    this.save.phase = 'delivered';
    this.delivered = true;
    this.page = 'order';
    this.lastMessage = `Entregado: +${this.order.payout} CR y +${this.order.reputation.toFixed(1)} reputación.`;
    this.audio.success();
    this.scheduleSave();
    this.monitor.invalidate();
    this.refreshChecklists();
  }

  private compatibility(): CompatibilityReport {
    return evaluateBuild(this.save.build);
  }

  private checklist(): MonitorState['checklist'] {
    const b = this.save.build;
    return [
      { label: 'PANEL LATERAL ATORNILLADO', done: b.panelScrews >= 2 && !this.buildView.isPanelOpen },
      { label: 'PLACA BASE ATORNILLADA', done: b.motherboardScrews >= 4 },
      { label: 'CPU ASENTADA', done: b.cpuId !== null },
      { label: 'PASTA TÉRMICA APLICADA', done: b.pasteApplied },
      { label: 'DISIPADOR ATORNILLADO', done: b.coolerScrews >= 2 },
      { label: 'RAM A2 / B2 ASENTADA', done: b.ramIds.length >= 2 },
      { label: 'M.2 + GPU ATORNILLADOS', done: b.storageIds.length > 0 && b.m2Screw && b.gpuId !== null && b.gpuScrew },
      { label: 'FUENTE ATORNILLADA', done: b.psuScrews >= 4 },
      { label: '24-PIN · EPS · PCIE CONECTADOS', done: b.cables.atx24 && b.cables.eps8 && b.cables.pcie8 },
      { label: 'BENCHMARK ≥ 4200 · 96 °C', done: this.orderMet() },
    ];
  }


  private applySettings(): void {
    this.rendererManager.renderer.toneMappingExposure = this.settings.contrast;
    this.workshop.screenMaterial.color.setScalar(this.settings.screenBrightness);
    this.lighting.setRoomLight(this.settings.roomLight);
    this.workshop.setRoomLight(this.settings.roomLight);
    const presetIndex = QUALITY_LEVELS.findIndex((entry) => entry.name === this.settings.quality);
    if (this.settings.quality === 'auto') {
      this.governor.enabled = true;
      this.applyQuality(this.governor.current);
    } else {
      this.governor.enabled = false;
      if (presetIndex >= 0) this.governor.level = presetIndex;
      this.applyQuality(this.governor.current);
    }
    this.monitor.invalidate();
  }

  private setQualityPreset(preset: GameSettings['quality']): void {
    this.settings.quality = preset;
    this.applySettings();
    this.lastMessage = `Calidad ${preset.toUpperCase()}: aplicada de inmediato.`;
    this.persistNow();
  }

  private cycleQuality(): void {
    const order: readonly GameSettings['quality'][] = ['auto', 'low', 'medium', 'high'];
    const current = order.indexOf(this.settings.quality);
    this.setQualityPreset(order[(current + 1) % order.length] ?? 'auto');
  }

  private setContrast(contrast: number): void {
    this.settings.contrast = Math.min(1.4, Math.max(0.65, Math.round(contrast * 100) / 100));
    this.applySettings();
    this.lastMessage = `Contraste ${this.settings.contrast.toFixed(2)}. Los LEDs dejan de verse menos quemados.`;
    this.persistNow();
  }

  private setScreenBrightness(value: number): void {
    this.settings.screenBrightness = Math.min(1.4, Math.max(0.55, Math.round(value * 100) / 100));
    this.applySettings();
    this.lastMessage = `Brillo de pantalla ${(this.settings.screenBrightness * 100).toFixed(0)} %.`;
    this.persistNow();
  }

  private setSensitivity(value: number): void {
    this.settings.sensitivity = Math.min(2, Math.max(0.35, Math.round(value * 100) / 100));
    this.applySettings();
    this.lastMessage = `Sensibilidad ${this.settings.sensitivity.toFixed(1)}×.`;
    this.persistNow();
  }

  private toggleRoomLight(): void {
    this.settings.roomLight = !this.settings.roomLight;
    this.applySettings();
    this.lastMessage = this.settings.roomLight ? 'Luz del taller encendida: los dos tubos del techo están operativos.' : 'Luz de techo apagada: queda sólo la lámpara de mesa.';
    this.audio.click();
    this.persistNow();
    this.monitor.invalidate();
  }


  private updateGamepad(dt: number): void {
    const frame = this.gamepad.update();
    if (!frame.connected) return;
    if (frame.pressed[PAD_BUTTON.CROSS] && !this.started) {
      this.startGame(false);
      return;
    }
    if (!this.started) return;
    this.fps.setGamepadAxes(frame.axes.leftX, -frame.axes.leftY);

    const sensitivity = frame.axes.rightX * 760 * dt * this.settings.sensitivity;
    const vertical = frame.axes.rightY * 760 * dt * (this.settings.invertY ? -1 : 1) * this.settings.sensitivity;
    if (this.mode === 'walk' || this.mode === 'chair') this.fps.look(sensitivity, vertical);
    else if (this.mode === 'bench') {
      this.focus.look(sensitivity, vertical);
      this.focus.zoom((frame.axes.l2 - frame.axes.r2) * 135 * dt);
    } else if (this.mode === 'monitor') {
      this.monitor.moveCursor(frame.axes.rightX * 760 * dt, frame.axes.rightY * 760 * dt);
      if (frame.down[PAD_BUTTON.UP]) this.monitor.moveCursor(0, -380 * dt);
      if (frame.down[PAD_BUTTON.DOWN]) this.monitor.moveCursor(0, 380 * dt);
    }

    if (frame.pressed[PAD_BUTTON.CROSS]) {
      if (this.mode === 'monitor') this.onMouseDown(0);
      else this.useHovered();
    }
    if (frame.pressed[PAD_BUTTON.SQUARE]) this.onMouseDown(0);
    if (!frame.down[PAD_BUTTON.SQUARE] && this.lmbDown) {
      this.lmbDown = false;
      this.heldScrew = null;
      this.pasting = false;
    }
    if (frame.pressed[PAD_BUTTON.TRIANGLE] || frame.pressed[PAD_BUTTON.LEFT] || frame.pressed[PAD_BUTTON.RIGHT]) {
      if (this.mode === 'bench') this.rotateHeld();
      else if (this.mode === 'monitor') this.cycleMonitorPages(frame.pressed[PAD_BUTTON.RIGHT] ? 1 : -1);
    }
    if (frame.pressed[PAD_BUTTON.CIRCLE]) this.exitFocus();
    if (frame.pressed[PAD_BUTTON.SHARE]) this.perf.toggle();
    if (frame.pressed[PAD_BUTTON.OPTIONS]) this.openSettings();
    if (frame.pressed[PAD_BUTTON.R3]) this.toggleRoomLight();
  }

  private cycleMonitorPages(direction: number): void {
    const pages: readonly MonitorPage[] = ['desktop', 'order', 'shop', 'browser', 'os', 'settings'];
    const index = pages.indexOf(this.page);
    this.page = pages[(index + direction + pages.length) % pages.length] ?? 'order';
    this.monitor.invalidate();
  }

  private openHelp(): void {
    if (this.mode === 'walk' || this.mode === 'bench') this.enterMonitor();
    this.page = 'order';
    this.monitor.setFocused(true);
    this.lastMessage = `Siguiente paso: ${this.guidance().text}`;
    this.monitor.invalidate();
  }

  private openSettings(): void {
    if (this.mode === 'walk' || this.mode === 'bench') this.enterMonitor();
    this.monitor.setFocused(true);
    this.page = 'settings';
    this.monitor.invalidate();
  }


  private guidance(): ReturnType<typeof getGuidance> {
    return getGuidance({
      build: this.save.build,
      inventory: this.save.inventory,
      pendingDeliveries: this.pendingDeliveries,
      panelOpen: this.buildView.isPanelOpen,
      powered: this.powered,
      osBooted: this.osBooted,
      benchScore: this.benchScore,
      benchMaxTemp: this.benchMaxTemp,
      benchOrderMet: this.orderMet(),
      delivered: this.delivered,
    });
  }

  private refreshChecklists(): void {
    this.monitor?.invalidate();
  }

  private updateMonitorAndClipboard(): void {
    const report = this.compatibility();
    const evaluation = this.lastEvaluation;
    const state: MonitorState = {
      page: this.page,
      wallet: this.save.wallet,
      reputation: this.save.reputation,
      orderId: this.order.id,
      client: this.order.client,
      spec: this.order.spec,
      deadline: this.order.deadlineLabel,
      payout: this.order.payout,
      checklist: this.checklist(),
      warnings: report.issues.filter((issue) => issue.severity === 'warning').map((issue) => issue.message),
      blocking: report.issues.filter((issue) => issue.severity === 'blocking').map((issue) => issue.message),
      postLines: this.thermalFault
        ? [{ at: 0, tone: 'fault', text: 'EMERGENCIA TÉRMICA · APAGADO INMEDIATO' }, { at: 0.1, tone: 'warn', text: `TCPU ${this.tempC.toFixed(1)} °C · VRM PROTEGIDO` }]
        : [...this.diagnostics.visibleLines],
      postLed: this.thermalFault ? 'CPU' : (evaluation?.led ?? null),
      postFault: this.thermalFault ? 'APAGADO TÉRMICO · 105 °C' : (evaluation?.faults[0]?.headline ?? null),
      postCanBoot: evaluation?.canBoot ?? false,
      thermalTemp: this.tempC,
      thermalRpm: this.cpuRpm,
      thermalThrottled: this.tempC >= THERMAL.throttleC,
      thermalSample: this.thermalSamples,
      powered: this.powered,
      benchRunning: this.benchRunning,
      benchProgress: Math.min(1, this.benchElapsed / 14),
      benchElapsed: this.benchElapsed,
      benchScore: this.benchScore,
      benchMaxTemp: this.benchMaxTemp,
      benchPassed: this.benchPassed,
      benchOrderMet: this.orderMet(),
      delivered: this.delivered,
      shopItems: this.shopItems().slice(this.shopPage * 4, this.shopPage * 4 + 4),
      shopPage: this.shopPage,
      shopPages: Math.max(1, Math.ceil(SHOP_ITEM_IDS.length / 4)),
      clock: this.clockLabel(),
      lastMessage: this.lastMessage,
      qualityPreset: this.settings.quality,
      contrast: this.settings.contrast,
      screenBrightness: this.settings.screenBrightness,
      sensitivity: this.settings.sensitivity,
      invertY: this.settings.invertY,
      roomLight: this.settings.roomLight,
      controllerConnected: this.gamepad.connected,
      controllerId: this.gamepad.controllerId,
      guide: this.guidance().text,
      guideId: this.guidance().id,
      browserTab: this.browserTab,
    };
    this.monitor.update(1 / 60, state);
    this.clipboard.update({
      wallet: this.save.wallet,
      reputation: this.save.reputation,
      checklist: state.checklist,
      delivered: this.delivered,
      message: this.lastMessage,
      signature: `${this.save.wallet}-${this.save.reputation}-${this.delivered}-${state.checklist.map((item) => (item.done ? 1 : 0)).join('')}-${this.lastMessage}`,
    });
  }

  private clockLabel(): string {
    const total = 2 * 3600 + 47 * 60 + Math.floor(this.clock);
    const hours = Math.floor(total / 3600) % 24;
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }


  private buildChair(): void {
    this.chair = buildGamingChair(this.materials);
    this.chair.group.position.copy(this.chairPosition);
    this.chair.group.rotation.y = -0.22;
    this.scene.add(this.chair.group);
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.85), new THREE.MeshBasicMaterial({ visible: false }));
    hitbox.userData['interaction'] = 'use-chair';
    hitbox.userData['hitbox'] = true;
    hitbox.position.y = 0.67;
    this.chair.group.add(hitbox);
    this.interaction.register(this.chair.group);
  }

  private rollChair(dt: number): void {
    const input = this.fps.movementInput();
    const desiredX = input.strafe;
    const desiredZ = -input.forward;
    const forwardX = -Math.sin(this.fps.yaw);
    const forwardZ = -Math.cos(this.fps.yaw);
    const rightX = Math.cos(this.fps.yaw);
    const rightZ = -Math.sin(this.fps.yaw);
    const desired = new THREE.Vector3();
    desired.set(
      (forwardX * desiredZ + rightX * desiredX) * 1.32,
      0,
      (forwardZ * desiredZ + rightZ * desiredX) * 1.32,
    );
    this.chairVelocity.lerp(desired, 1 - Math.exp(-5 * dt));
    if (this.chairVelocity.lengthSq() < 0.0005) this.chairVelocity.set(0, 0, 0);
    const distance = this.chairVelocity.length() * dt;
    const next = {
      x: this.chairPosition.x + this.chairVelocity.x * dt,
      z: this.chairPosition.z + this.chairVelocity.z * dt,
    };
    const safe = resolveHorizontal(next, this.chairPosition, 0.42, SOLID_BENCHES, LAYOUT.player.bounds);
    this.chairPosition.set(safe.x, 0, safe.z);
    this.chair.group.position.copy(this.chairPosition);
    this.chair.group.rotation.y = -0.22;
    if (distance > 0.0001) {
      for (const wheel of this.chair.wheels) wheel.rotateY(distance * 6);
    }
    this.focus.setChairPose(this.chairPosition, this.fps.yaw, this.fps.pitch);
  }

  private enterChair(): void {
    if (this.mode !== 'walk') return;
    this.mode = 'chair';
    this.fps.enabled = true;
    this.focus.setChairPose(this.chairPosition, this.fps.yaw, this.fps.pitch);
    this.focus.enter('chair');
    this.refreshInteractionStates();
  }

  private exitChair(): void {
    if (this.mode !== 'chair') return;
    this.fps.position.set(this.chairPosition.x, LAYOUT.player.eyeHeight, this.chairPosition.z);
    this.mode = 'returning';
    this.focus.returnToWalk(this.fps.eyePosition, this.optionalReducedQuat());
    this.interaction.setAllDisabledExcept([]);
  }


  private standFromChairImmediately(): void {
    this.fps.position.set(this.chairPosition.x, LAYOUT.player.eyeHeight, this.chairPosition.z);
    this.fps.apply();
    this.mode = 'walk';
  }

  private enterWorkbench(): void {
    if (!this.started) return;
    if (this.mode === 'chair') this.standFromChairImmediately();
    if (this.mode !== 'walk') return;
    this.fps.enabled = false;
    this.mode = 'bench';
    this.focus.enter('bench');
    this.buildView.setWorkbenchActive(true);
    this.reticle.setHidden(false);
    this.refreshInteractionStates();
  }

  private enterMonitor(): void {
    if (this.mode === 'chair') this.standFromChairImmediately();
    if (!this.started || (this.mode !== 'walk' && this.mode !== 'bench')) return;
    this.fps.enabled = false;
    this.buildView.setWorkbenchActive(false);
    this.mode = 'monitor';
    this.focus.enter('monitor');
    this.monitor.setFocused(true);
    this.monitor.invalidate();
    this.reticle.setHidden(true);
    this.interaction.setAllDisabledExcept([]);
  }

  private enterClipboard(): void {
    if (this.mode === 'chair') this.standFromChairImmediately();
    if (!this.started || this.mode !== 'walk') return;
    this.fps.enabled = false;
    this.mode = 'clipboard';
    this.focus.enter('clipboard');
    this.reticle.setHidden(true);
    this.interaction.setAllDisabledExcept([]);
  }

  private exitFocus(): void {
    if (!this.started) return;
    if (this.mode === 'walk' || this.mode === 'boot' || this.mode === 'returning') return;
    if (this.mode === 'chair') {
      this.exitChair();
      return;
    }
    if (this.heldPart) this.stowHeld();
    if (this.buildView.hasPaste) this.buildView.stowPasteIfUnused();
    this.lmbDown = false;
    this.heldScrew = null;
    this.pasting = false;
    if (this.mode === 'monitor' || this.mode === 'clipboard') {
      this.monitor.setFocused(false);
    }
    this.buildView.setWorkbenchActive(false);
    this.mode = 'returning';
    this.focus.returnToWalk(this.fps.eyePosition, this.optionalReducedQuat());
    this.interaction.setAllDisabledExcept([]);
    this.reticle.setHidden(true);
  }

  private optionalReducedQuat(): THREE.Quaternion {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(this.fps.pitch, this.fps.yaw, 0, 'YXZ'));
  }

  private assembleForTest(): void {
    const b = this.save.build;
    b.caseId = 'case-vela-m2';
    b.motherboardId = 'mb-nord-atx';
    b.cpuId = 'cpu-kestrel-780';
    b.coolerId = 'cooler-vertice-240';
    b.ramIds = ['ram-veda-16', 'ram-veda-16'];
    b.gpuId = 'gpu-halcon-12';
    b.storageIds = ['ssd-nvme-1t'];
    b.psuId = 'psu-forja-650';
    b.pasteApplied = true;
    b.cables = { atx24: true, eps8: true, pcie8: true };
    b.panelScrews = 2;
    b.motherboardScrews = 4;
    b.coolerScrews = 2;
    b.psuScrews = 4;
    b.gpuScrew = true;
    b.m2Screw = true;
    this.heldPart = null;
    this.buildView.reset(b, (key) => this.partAvailable(key));
    this.shadowsDirty = true;
    this.buildView.setPanelOpen(false);
    this.buildView.toggleCpuLever(false);
    this.page = 'order';
    this.thermalFault = false;
    this.lastMessage = 'Montaje completo cargado: botón de encendido para POST.';
    this.scheduleSave();
    this.monitor.invalidate();
    this.refreshInteractionStates();
  }

  private scheduleSave(): void {
    this.saveDebounce = 0.35;
  }

  private persistNow(): void {
    this.save.version = SAVE_VERSION;
    this.save.savedAt = Date.now();
    void this.storage.save(this.save);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Tab') return;
      if (event.code === 'Space') event.preventDefault();
      this.handleKey(event.code, true);
    });
    window.addEventListener('keyup', (event) => this.handleKey(event.code, false));
    this.canvas.addEventListener('mousedown', (event) => {
      event.preventDefault();
      this.onMouseDown(event.button);
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) {
        this.lmbDown = false;
        this.heldScrew = null;
      }
      if (event.button === 0) this.pasting = false;
    });
    window.addEventListener('mousemove', (event) => {
      if (!this.started) return;
      const dx = event.movementX;
      const dy = event.movementY;
      const lookY = this.settings.invertY ? -dy : dy;
      const sensitivity = this.settings.sensitivity;
      if (this.mode === 'walk' || this.mode === 'chair') this.fps.look(dx * sensitivity, lookY * sensitivity);
      else if (this.mode === 'bench') this.focus.look(dx * sensitivity, lookY * sensitivity);
      else if (this.mode === 'monitor') this.monitor.moveCursor(dx, dy);
    });
    window.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener(
      'wheel',
      (event) => {
        if (this.mode === 'bench') this.focus.zoom(event.deltaY);
      },
      { passive: true },
    );
    window.addEventListener('resize', () => {
      this.rendererManager.resize();
      this.postfx.setSize(window.innerWidth, window.innerHeight);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.persistNow();
    });
    window.addEventListener('beforeunload', () => this.persistNow());
    this.canvas.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (!locked && this.started) {
        // Dejamos la escena intacta; al volver, continúa exactamente donde estaba.
        this.reticle.hidePrompt();
      }
    });
    // Inspección táctil: no se promete el montaje móvil, pero la mesa puede
    // explorarse con un dedo y pellizco. La entrada táctil no emula PointerLock.
    this.canvas.addEventListener(
      'touchstart',
      (event) => {
        const a = event.touches[0];
        const b = event.touches[1];
        this.touchStart.x = a?.clientX ?? 0;
        this.touchStart.y = a?.clientY ?? 0;
        this.touchStart.pinch = a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
      },
      { passive: true },
    );
    this.canvas.addEventListener(
      'touchmove',
      (event) => {
        if (!this.started) return;
        const a = event.touches[0];
        const b = event.touches[1];
        if (!a) return;
        event.preventDefault();
        if (a && b) {
          const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const delta = this.touchStart.pinch - distance;
          this.touchStart.pinch = distance;
          if (this.mode === 'bench') this.focus.zoom(delta * 2.4);
        } else if (this.touchStart.x || this.touchStart.y) {
          const dx = a.clientX - this.touchStart.x;
          const dy = a.clientY - this.touchStart.y;
          this.touchStart.x = a.clientX;
          this.touchStart.y = a.clientY;
          if (this.mode === 'bench') this.focus.look(dx * 1.2, dy * 1.2);
          else if (this.mode === 'walk') this.fps.look(dx, dy);
        }
      },
      { passive: false },
    );
    const enter = document.getElementById('enter');
    enter?.addEventListener('click', () => this.startGame(true));
  }

  private startGame(pointer: boolean): void {
    if (this.started) return;
    this.started = true;
    this.mode = 'walk';
    this.fps.enabled = true;
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.fps.apply();
    this.audio.init();
    if (pointer && typeof this.canvas.requestPointerLock === 'function') {
      this.canvas.focus();
      try {
        const request = this.canvas.requestPointerLock();
        if (request) void request.catch(() => undefined);
      } catch {
        // Vista móvil / navegadores sin PointerLock. Continúa inspección táctil.
      }
    }
    document.getElementById('boot')?.classList.add('is-hidden');
    this.reticle.setHidden(false);
    this.lastMessage = this.delivered ? 'Orden entregada y cobrada. Puedes seguir aprendiendo en el taller.' : 'Capital inicial: 800 CR. Abre TIENDA en el monitor y usa ATAJO 24-PIN para empezar. F1 te guía.';
    this.refreshInteractionStates();
    if (pointer && navigator.maxTouchPoints > 0) this.enterWorkbench();
  }
}
