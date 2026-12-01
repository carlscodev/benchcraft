import type { BuildSnapshot } from './BuildState';
import { getPart, isCable } from './Catalog';
import type { CableConnector } from './Catalog';

export type SocketId =
  | 'case'
  | 'motherboard'
  | 'cpu'
  | 'ram0'
  | 'ram1'
  | 'cooler'
  | 'm2'
  | 'gpu'
  | 'psu'
  | 'atx24'
  | 'eps8'
  | 'pcie8';

export interface SocketDefinition {
  readonly id: SocketId;
  readonly parent: SocketId | null;
  readonly category: string;
  readonly required: readonly ('cpu' | 'ram' | 'atx24' | 'eps8' | 'pcie8')[];
  readonly screwCount: number;
  readonly transform: readonly [number, number, number];
}

/** Topología explícita Case → Motherboard → CPU / RAM / M.2 / Cooler / GPU. */
export const SOCKETS: readonly SocketDefinition[] = [
  { id: 'case', parent: null, category: 'case', required: [], screwCount: 2, transform: [0, 0, 0] },
  { id: 'motherboard', parent: 'case', category: 'motherboard', required: [], screwCount: 4, transform: [-0.03, 0.005, -0.06] },
  { id: 'cpu', parent: 'motherboard', category: 'cpu', required: [], screwCount: 0, transform: [0.018, 0.036, 0.006] },
  { id: 'cooler', parent: 'cpu', category: 'cooler', required: [], screwCount: 2, transform: [0.018, 0.036, 0.012] },
  { id: 'ram0', parent: 'motherboard', category: 'ram', required: [], screwCount: 0, transform: [0.083, -0.028, 0.012] },
  { id: 'ram1', parent: 'motherboard', category: 'ram', required: [], screwCount: 0, transform: [0.105, -0.028, 0.012] },
  { id: 'm2', parent: 'motherboard', category: 'storage', required: [], screwCount: 1, transform: [0, -0.018, 0.004] },
  { id: 'gpu', parent: 'motherboard', category: 'gpu', required: [], screwCount: 1, transform: [0.145, -0.056, 0.03] },
  { id: 'psu', parent: 'case', category: 'psu', required: [], screwCount: 4, transform: [-0.035, -0.162, -0.075] },
  { id: 'atx24', parent: 'motherboard', category: 'cable', required: ['atx24'], screwCount: 0, transform: [0.134, -0.008, 0.014] },
  { id: 'eps8', parent: 'cpu', category: 'cable', required: ['eps8'], screwCount: 0, transform: [0.055, 0.116, 0.014] },
  { id: 'pcie8', parent: 'gpu', category: 'cable', required: ['pcie8'], screwCount: 0, transform: [0.01, -0.028, 0.074] },
];

const SOCKET_BY_ID = new Map(SOCKETS.map((socket) => [socket.id, socket]));

export function parentOf(socket: SocketId): SocketId | null {
  return SOCKET_BY_ID.get(socket)?.parent ?? null;
}

export function installedSockets(snapshot: BuildSnapshot): readonly CableConnector[] {
  return (['atx24', 'eps8', 'pcie8'] as const).filter((connector) => snapshot.cables[connector]);
}

/**
 * Grafo dirigido presente en memoria y referencia directa al snapshot persistido.
 * Los métodos sólo cambian componentes, jamás estado visual ni físico decorativo.
 */
export class AssemblyGraph {
  readonly snapshot: BuildSnapshot;

  constructor(snapshot: BuildSnapshot) {
    this.snapshot = snapshot;
  }

  has(socket: SocketId): boolean {
    const build = this.snapshot;
    switch (socket) {
      case 'case':
        return build.caseId !== null;
      case 'motherboard':
        return build.motherboardId !== null;
      case 'cpu':
        return build.cpuId !== null;
      case 'cooler':
        return build.coolerId !== null;
      case 'ram0':
        return Boolean(build.ramIds[0]);
      case 'ram1':
        return Boolean(build.ramIds[1]);
      case 'm2':
        return build.storageIds.length > 0;
      case 'gpu':
        return build.gpuId !== null;
      case 'psu':
        return build.psuId !== null;
      default:
        return build.cables[socket];
    }
  }

  canInstall(socket: SocketId): boolean {
    if (socket === 'pcie8') return this.has('gpu') && this.has('psu');
    if (socket === 'eps8') return this.has('cpu') && this.has('psu');
    if (socket === 'atx24') return this.has('motherboard') && this.has('psu');
    const parent = parentOf(socket);
    return parent === null || this.has(parent);
  }

  /** Devuelve false si no cumple topología o categoría. Lanza para id desconocido. */
  installPart(socket: SocketId, partId: string): boolean {
    const part = getPart(partId);
    const requiredCategory = SOCKET_BY_ID.get(socket)?.category;
    if (part.category !== requiredCategory || !this.canInstall(socket)) return false;
    const build = this.snapshot;
    if (isCable(part)) {
      build.cables[part.connector] = true;
      return true;
    }
    switch (socket) {
      case 'case':
        build.caseId = partId;
        break;
      case 'motherboard':
        build.motherboardId = partId;
        break;
      case 'cpu':
        build.cpuId = partId;
        break;
      case 'cooler':
        build.coolerId = partId;
        break;
      case 'ram0':
        build.ramIds[0] = partId;
        break;
      case 'ram1':
        build.ramIds[1] = partId;
        break;
      case 'm2':
        if (!build.storageIds.includes(partId)) build.storageIds.push(partId);
        break;
      case 'gpu':
        build.gpuId = partId;
        break;
      case 'psu':
        build.psuId = partId;
        break;
    }
    return true;
  }

  serialize(): BuildSnapshot {
    return this.snapshot;
  }
}
