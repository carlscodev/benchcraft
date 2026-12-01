import { SAVE_VERSION } from '../config/budgets';
import { emptyBuildState, type BuildSnapshot } from '../hardware/BuildState';
import { DEFAULT_SETTINGS, sanitizeSettings, type GameSettings } from './Settings';

export type GamePhase = 'build' | 'ready' | 'delivered';

export interface PersistedSave {
  version: number;
  savedAt: number;
  wallet: number;
  reputation: number;
  orderId: string;
  build: BuildSnapshot;
  inventory: string[];
  purchases: string[];
  phase: GamePhase;
  benchScore: number;
  benchSeconds: number;
  totalScrews: number;
  tutorialStep: number;
  settings: GameSettings;
}

export const SAVE_STORE = 'benchcraft';
export const SAVE_KEY = 'save';

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function strArray(value: unknown, fallback: string[] = []): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : fallback;
}

function sanitizeBuild(value: unknown): BuildSnapshot {
  const base = emptyBuildState();
  const source = asRecord(value);
  if (!source) return base;
  const cables = asRecord(source['cables']);
  return {
    caseId: typeof source['caseId'] === 'string' ? source['caseId'] : null,
    motherboardId: typeof source['motherboardId'] === 'string' ? source['motherboardId'] : null,
    cpuId: typeof source['cpuId'] === 'string' ? source['cpuId'] : null,
    coolerId: typeof source['coolerId'] === 'string' ? source['coolerId'] : null,
    ramIds: strArray(source['ramIds']).slice(0, 4),
    gpuId: typeof source['gpuId'] === 'string' ? source['gpuId'] : null,
    storageIds: strArray(source['storageIds']).slice(0, 2),
    psuId: typeof source['psuId'] === 'string' ? source['psuId'] : null,
    pasteApplied: bool(source['pasteApplied'], false),
    cables: {
      atx24: bool(cables?.['atx24'], false),
      eps8: bool(cables?.['eps8'], false),
      pcie8: bool(cables?.['pcie8'], false),
    },
    panelScrews: Math.max(0, Math.min(2, Math.round(num(source['panelScrews'], 0)))),
    motherboardScrews: Math.max(0, Math.min(4, Math.round(num(source['motherboardScrews'], 0)))),
    coolerScrews: Math.max(0, Math.min(2, Math.round(num(source['coolerScrews'], 0)))),
    psuScrews: Math.max(0, Math.min(4, Math.round(num(source['psuScrews'], 0)))),
    gpuScrew: bool(source['gpuScrew'], false),
    m2Screw: bool(source['m2Screw'], false),
  };
}

export function defaultSave(now = Date.now()): PersistedSave {
  const build = { ...emptyBuildState(), caseId: 'case-vela-m2', panelScrews: 2 };
  return {
    version: SAVE_VERSION,
    savedAt: now,
    wallet: 800,
    reputation: 3.2,
    orderId: 'A-114',
    build,
    inventory: [],
    purchases: [],
    phase: 'build',
    benchScore: 0,
    benchSeconds: 0,
    totalScrews: 0,
    tutorialStep: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

/**
 * Migración versionada. v0 era un prototipo con `credits/rep/parts/assembled`;
 * v1 normaliza el grafo de ensamblaje y el inventario. Devuelve `null` para
 * datos irrecuperables (se arranca una partida nueva) y nunca lanza.
 */
export function migrateSave(raw: unknown, now = Date.now()): PersistedSave | null {
  try {
    const source = asRecord(raw);
    if (!source) return null;
    const version = num(source['version'], 0);

    if (version === 0) {
      const legacyBuild = asRecord(source['build']);
      const assembled = bool(source['assembled'], false);
      const parts = strArray(source['parts']);
      const legacy: PersistedSave = {
        ...defaultSave(now),
        wallet: Math.max(0, num(source['credits'], 120)),
        reputation: Math.max(0, num(source['rep'], 3.2)),
        inventory: parts,
        build: assembled
          ? {
              ...emptyBuildState(),
              caseId: 'case-vela-m2',
              motherboardId: 'mb-nord-atx',
              cpuId: 'cpu-kestrel-780',
              coolerId: 'cooler-vertice-240',
              ramIds: ['ram-veda-16', 'ram-veda-16'],
              gpuId: 'gpu-halcon-12',
              storageIds: ['ssd-nvme-1t'],
              psuId: 'psu-forja-650',
              cables: { atx24: true, eps8: true, pcie8: true },
              panelScrews: 2,
              motherboardScrews: 4,
              coolerScrews: 2,
              psuScrews: 4,
              gpuScrew: true,
              m2Screw: true,
              pasteApplied: true,
            }
          : sanitizeBuild(legacyBuild),
        phase: assembled ? 'ready' : 'build',
        tutorialStep: assembled ? 99 : 0,
      };
      return legacy;
    }

    if (version === SAVE_VERSION) {
      const base = defaultSave(now);
      const phaseRaw = source['phase'];
      const phase: GamePhase =
        phaseRaw === 'ready' || phaseRaw === 'delivered' || phaseRaw === 'build' ? phaseRaw : 'build';
      return {
        version: SAVE_VERSION,
        savedAt: num(source['savedAt'], now),
        wallet: Math.max(0, num(source['wallet'], base.wallet)),
        reputation: Math.max(0, num(source['reputation'], base.reputation)),
        orderId: typeof source['orderId'] === 'string' ? source['orderId'] : base.orderId,
        build: sanitizeBuild(source['build']),
        inventory: strArray(source['inventory']),
        purchases: strArray(source['purchases']),
        phase,
        benchScore: Math.max(0, num(source['benchScore'], 0)),
        benchSeconds: Math.max(0, num(source['benchSeconds'], 0)),
        totalScrews: Math.max(0, Math.round(num(source['totalScrews'], 0))),
        tutorialStep: Math.max(0, Math.round(num(source['tutorialStep'], 0))),
        settings: sanitizeSettings(source['settings']),
      };
    }

    // Versión futura: no degradar datos a ciegas.
    return null;
  } catch {
    return null;
  }
}
