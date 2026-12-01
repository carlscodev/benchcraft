import { getPart, isCooler, isCpu, isGpu, isMotherboard, isRam, isStorage } from './Catalog';
import type { BuildSnapshot } from './BuildState';

export type DebugLed = 'CPU' | 'DRAM' | 'VGA' | 'BOOT';
export type PostTone = 'normal' | 'ok' | 'warn' | 'fault';
export type BeepKind = 'short' | 'long';

export interface PostLine {
  readonly text: string;
  readonly tone: PostTone;
  readonly at: number;
}

export interface Beep {
  readonly kind: BeepKind;
  readonly count: number;
}

export interface PostFault {
  readonly code: string;
  readonly led: DebugLed;
  readonly headline: string;
  readonly beeps: readonly Beep[];
  readonly lines: readonly PostLine[];
}

export interface PowerEvaluation {
  /** Hay 5 V standby (fuente conectada y 24-pin puesto). */
  readonly standby: boolean;
  readonly canBoot: boolean;
  readonly faults: readonly PostFault[];
  readonly warnings: readonly string[];
  readonly led: DebugLed | null;
  readonly beeps: readonly Beep[];
  readonly lines: readonly PostLine[];
}

function line(text: string, tone: PostTone, at: number): PostLine {
  return { text, tone, at };
}

function fault(
  code: string,
  led: DebugLed,
  headline: string,
  beeps: readonly Beep[],
  lines: readonly PostLine[],
): PostFault {
  return { code, led, headline, beeps, lines };
}

/**
 * Verificación previa al arranque. Los bloqueos reproducen el comportamiento de
 * una placa AM5: standby, LED de diagnóstico y pitidos, sin llegar a BIOS.
 */
export function evaluatePower(build: BuildSnapshot): PowerEvaluation {
  if (!build.psuId) {
    return {
      standby: false,
      canBoot: false,
      faults: [],
      warnings: ['No hay fuente instalada. El botón no hace nada.'],
      led: null,
      beeps: [],
      lines: [line('Sin raíl de 5 V standby. Revisa la fuente.', 'fault', 0.2)],
    };
  }
  if (!build.cables.atx24) {
    const noPower = fault('NO_ATX24', 'BOOT', 'Sin 24-pin', [], [
      line('Power button pulsado. Relé sin respuesta.', 'warn', 0.1),
      line('5 V standby ausente. Conecta el 24-pin ATX.', 'fault', 0.6),
    ]);
    return {
      standby: false,
      canBoot: false,
      faults: [noPower],
      warnings: [],
      led: 'BOOT',
      beeps: [],
      lines: noPower.lines,
    };
  }

  const faults: PostFault[] = [];
  const warnings: string[] = [];
  const cpu = build.cpuId ? getPart(build.cpuId) : null;
  const mb = build.motherboardId ? getPart(build.motherboardId) : null;
  const gpu = build.gpuId ? getPart(build.gpuId) : null;
  const cooler = build.coolerId ? getPart(build.coolerId) : null;

  if (!build.motherboardId) {
    faults.push(
      fault('NO_BOARD', 'BOOT', 'Sin placa base', [], [
        line('5 V presentes en el conector de 24 pines.', 'ok', 0.2),
        line('No hay placa base: la fuente no arranca en vacío.', 'fault', 0.8),
      ]),
    );
  } else if (!mb || !isMotherboard(mb)) {
    faults.push(fault('BAD_BOARD', 'BOOT', 'Placa no válida', [], []));
  }

  if (!cpu || !isCpu(cpu)) {
    faults.push(
      fault('NO_CPU', 'CPU', 'Sin CPU', [{ kind: 'short', count: 5 }], [
        line('NORDA UEFI v1.7.3 — diagnóstico', 'normal', 0.2),
        line('POST: CPU no detectada en socket AM5.', 'fault', 0.7),
        line('LED CPU encendido. 5 pitidos cortos.', 'fault', 1.1),
      ]),
    );
  } else if (!build.cables.eps8) {
    faults.push(
      fault('NO_EPS8', 'CPU', 'Falta EPS 8-pin', [{ kind: 'long', count: 1 }, { kind: 'short', count: 2 }], [
        line('CPU: KESTREL K7 780 detectada.', 'normal', 0.2),
        line('VRM sin alimentación EPS: raíl de 12 V ausente.', 'fault', 0.7),
        line('Código 0x55 · LED CPU.', 'fault', 1.1),
      ]),
    );
  }

  if (build.ramIds.length === 0) {
    faults.push(
      fault('NO_RAM', 'DRAM', 'Sin memoria', [{ kind: 'long', count: 3 }], [
        line('Memory training: ninguna DIMM presente.', 'fault', 0.2),
        line('LED DRAM encendido. 3 pitidos largos.', 'fault', 0.55),
      ]),
    );
  }

  if (!gpu || !isGpu(gpu)) {
    faults.push(
      fault('NO_GPU', 'VGA', 'Sin GPU', [{ kind: 'long', count: 1 }, { kind: 'short', count: 2 }], [
        line('Buscando salida de vídeo…', 'normal', 0.2),
        line('PCIe x16 vacío. LED VGA encendido.', 'fault', 0.6),
      ]),
    );
  } else if (gpu.powerConnector === '8pin' && !build.cables.pcie8) {
    faults.push(
      fault('NO_PCIE8', 'VGA', 'GPU sin alimentación', [{ kind: 'long', count: 1 }, { kind: 'short', count: 2 }], [
        line('GPU: HALCÓN 12 GB detectada.', 'normal', 0.2),
        line('Conector PCIe 8-pin vacío. GPU en protección.', 'fault', 0.65),
      ]),
    );
  }

  if (build.ramIds.length > 0) {
    const ramCount = build.ramIds.filter(Boolean).length;
    if (ramCount === 1) warnings.push('Un solo módulo: canal simple, ancho de banda a la mitad.');
  }
  if (!cooler || !isCooler(cooler)) {
    warnings.push('Sin disipador. La CPU alcanzará el apagado térmico en segundos.');
  }
  if (!build.pasteApplied) warnings.push('Pasta térmica sin aplicar.');
  if (build.motherboardScrews < 4) warnings.push('Placa base sin atornillar del todo.');

  if (faults.length > 0) {
    const first = faults[0];
    return {
      standby: true,
      canBoot: false,
      faults,
      warnings,
      led: first ? first.led : null,
      beeps: first ? first.beeps : [],
      lines: faults.flatMap((entry) => entry.lines),
    };
  }

  const ramGb = build.ramIds
    .map(getPart)
    .filter(isRam)
    .reduce((sum, part) => sum + part.capacityGb, 0);
  const storage = build.storageIds.map(getPart).filter(isStorage)[0];
  const ramCount = build.ramIds.length;
  const cpuName = cpu && isCpu(cpu) ? cpu.name : 'CPU';
  const gpuName = gpu && isGpu(gpu) ? gpu.name : 'GPU';
  const mbName = mb && isMotherboard(mb) ? mb.name : 'NORDA';

  const lines: readonly PostLine[] = [
    line(`${mbName} — UEFI BIOS v1.7.3`, 'normal', 0.1),
    line(`CPU: ${cpuName} · ${cpu?.category === 'cpu' ? cpu.cores : 8} núcleos`, 'normal', 0.45),
    line('Memory training…', 'normal', 0.85),
    line(`DIMM: ${ramCount}× DDR5-6000 · ${ramGb.toFixed(0)} GB`, 'normal', 1.35),
    line(`NVMe: ${storage ? storage.name : 'sin unidad'} · ${storage ? (storage.capacityGb / 1000).toFixed(0) : 0} TB`, 'normal', 1.8),
    line(`GPU: ${gpuName} · PCIe 4.0 x16`, 'normal', 2.2),
    line('Inicializando ventiladores… CPU 1180 RPM · Caja 980 RPM', 'normal', 2.6),
    line('POST OK · 0x00 · Handoff a OS', 'ok', 3.0),
  ];

  if (build.panelScrews < 2) warnings.push('Panel lateral abierto: flujo de aire comprometido.');
  if (build.coolerScrews < 2) warnings.push('Disipador sin apretar: contacto irregular.');

  return {
    standby: true,
    canBoot: true,
    faults: [],
    warnings,
    led: null,
    beeps: [],
    lines,
  };
}

export type PostPhase = 'off' | 'standby' | 'posting' | 'bios' | 'fault';

export interface PostEvents {
  onBeep?: (beep: Beep) => void;
  onLine?: (line: PostLine) => void;
  onPhase?: (phase: PostPhase) => void;
}

/** Secuenciador temporal del POST. Las líneas se revelan a su `at` en segundos. */
export class Diagnostics {
  phase: PostPhase = 'off';
  evaluation: PowerEvaluation | null = null;
  elapsed = 0;
  visibleLines: PostLine[] = [];
  events: PostEvents;

  constructor(events: PostEvents = {}) {
    this.events = events;
  }

  start(build: BuildSnapshot): PowerEvaluation {
    this.elapsed = 0;
    this.visibleLines = [];
    this.evaluation = evaluatePower(build);
    this.setPhase(this.evaluation.standby && this.evaluation.canBoot ? 'posting' : 'fault');
    this.beeped = !this.evaluation.canBoot;
    if (this.beeped) {
      for (const beep of this.evaluation.beeps) this.events.onBeep?.(beep);
    }
    return this.evaluation;
  }

  reset(): void {
    this.phase = 'off';
    this.evaluation = null;
    this.elapsed = 0;
    this.visibleLines = [];
    this.events.onPhase?.('off');
  }

  update(dt: number): void {
    if (this.phase !== 'posting' && this.phase !== 'fault') return;
    const evaluation = this.evaluation;
    if (!evaluation) return;
    this.elapsed += dt;
    const allLines = evaluation.lines;
    let next = this.visibleLines;
    for (const entry of allLines) {
      if (entry.at <= this.elapsed && !next.includes(entry)) {
        next = [...next, entry];
        this.events.onLine?.(entry);
      }
    }
    this.visibleLines = next;

    if (this.phase === 'posting') {
      const beeps = evaluation.beeps;
      if (beeps.length > 0 && !this.beeped) {
        this.beeped = true;
        for (const beep of beeps) this.events.onBeep?.(beep);
      }
      if (evaluation.canBoot && this.elapsed >= 3.35) {
        this.setPhase('bios');
      }
    }
  }

  private beeped = false;

  private setPhase(phase: PostPhase): void {
    this.phase = phase;
    this.events.onPhase?.(phase);
  }
}
