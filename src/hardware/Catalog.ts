import rawParts from '../config/parts.json';
import rawOrders from '../config/orders.json';

export type PartCategory =
  | 'case'
  | 'motherboard'
  | 'cpu'
  | 'cooler'
  | 'ram'
  | 'gpu'
  | 'storage'
  | 'psu'
  | 'cable'
  | 'paste';

export interface PartBase {
  readonly id: string;
  readonly name: string;
  readonly maker?: string;
  readonly category: PartCategory;
  readonly price: number;
  readonly tdp: number;
  readonly description: string;
}

export interface CasePart extends PartBase {
  readonly category: 'case';
  readonly formFactors: readonly string[];
  readonly maxGpuLengthMm: number;
}

export interface MotherboardPart extends PartBase {
  readonly category: 'motherboard';
  readonly socket: string;
  readonly formFactor: string;
  readonly memoryType: string;
  readonly memorySlots: number;
  readonly m2Slots: number;
  readonly pcieVersion: number;
  readonly screwCount: number;
}

export interface CpuPart extends PartBase {
  readonly category: 'cpu';
  readonly socket: string;
  readonly cores: number;
  readonly threads: number;
  readonly baseClockGhz: number;
  readonly boostClockGhz: number;
  readonly tdp: number;
}

export interface CoolerPart extends PartBase {
  readonly category: 'cooler';
  readonly sockets: readonly string[];
  readonly tdpCapacity: number;
  readonly rpmMax: number;
  readonly heightMm: number;
  readonly screws: number;
}

export interface RamPart extends PartBase {
  readonly category: 'ram';
  readonly memoryType: string;
  readonly capacityGb: number;
  readonly speedMt: number;
  readonly modules: number;
}

export interface GpuPart extends PartBase {
  readonly category: 'gpu';
  readonly lengthMm: number;
  readonly slots: number;
  readonly vramGb: number;
  readonly powerConnector: string;
  readonly pcieVersion: number;
  readonly tdp: number;
}

export interface StoragePart extends PartBase {
  readonly category: 'storage';
  readonly capacityGb: number;
  readonly interface: string;
  readonly lengthMm: number;
}

export interface PsuPart extends PartBase {
  readonly category: 'psu';
  readonly ratedWatts: number;
  readonly efficiency: string;
  readonly modular: boolean;
  readonly formFactor: string;
}

export type CableConnector = 'atx24' | 'eps8' | 'pcie8';

export interface CablePart extends PartBase {
  readonly category: 'cable';
  readonly connector: CableConnector;
  readonly lengthMm: number;
}

export interface PastePart extends PartBase {
  readonly category: 'paste';
}

export type PartSpec =
  | CasePart
  | MotherboardPart
  | CpuPart
  | CoolerPart
  | RamPart
  | GpuPart
  | StoragePart
  | PsuPart
  | CablePart
  | PastePart;

export interface Order {
  readonly id: string;
  readonly client: string;
  readonly title: string;
  readonly deadlineLabel: string;
  readonly spec: string;
  readonly requirements: {
    readonly socket: string;
    readonly minRamGb: number;
    readonly minVramGb: number;
    readonly minStorageGb: number;
    readonly minPsuWatts: number;
    readonly minBenchScore: number;
    readonly maxCpuTempC: number;
  };
  readonly payout: number;
  readonly reputation: number;
  readonly notes: readonly string[];
}

const CATEGORIES: readonly PartCategory[] = [
  'case',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'gpu',
  'storage',
  'psu',
  'cable',
  'paste',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`parts.json: "${key}" debe ser una cadena no vacía`);
  }
  return value;
}

function readNumber(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`parts.json: "${key}" debe ser un número finito`);
  }
  return value;
}

function readStringArray(source: Record<string, unknown>, key: string): readonly string[] {
  const value = source[key];
  if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
    throw new Error(`parts.json: "${key}" debe ser un array de cadenas`);
  }
  return value as string[];
}

function parsePart(value: unknown, index: number): PartSpec {
  if (!isRecord(value)) throw new Error(`parts.json: pieza ${index} inválida`);
  const category = readString(value, 'category');
  if (!CATEGORIES.includes(category as PartCategory)) {
    throw new Error(`parts.json: categoría desconocida "${category}"`);
  }
  const base = {
    id: readString(value, 'id'),
    name: readString(value, 'name'),
    category: category as PartCategory,
    price: readNumber(value, 'price'),
    tdp: readNumber(value, 'tdp'),
    description: readString(value, 'description'),
    ...(typeof value['maker'] === 'string' ? { maker: value['maker'] } : {}),
  };
  switch (category) {
    case 'case':
      return {
        ...base,
        category,
        formFactors: readStringArray(value, 'formFactors'),
        maxGpuLengthMm: readNumber(value, 'maxGpuLengthMm'),
      };
    case 'motherboard':
      return {
        ...base,
        category,
        socket: readString(value, 'socket'),
        formFactor: readString(value, 'formFactor'),
        memoryType: readString(value, 'memoryType'),
        memorySlots: readNumber(value, 'memorySlots'),
        m2Slots: readNumber(value, 'm2Slots'),
        pcieVersion: readNumber(value, 'pcieVersion'),
        screwCount: readNumber(value, 'screwCount'),
      };
    case 'cpu':
      return {
        ...base,
        category,
        socket: readString(value, 'socket'),
        cores: readNumber(value, 'cores'),
        threads: readNumber(value, 'threads'),
        baseClockGhz: readNumber(value, 'baseClockGhz'),
        boostClockGhz: readNumber(value, 'boostClockGhz'),
      };
    case 'cooler':
      return {
        ...base,
        category,
        sockets: readStringArray(value, 'sockets'),
        tdpCapacity: readNumber(value, 'tdpCapacity'),
        rpmMax: readNumber(value, 'rpmMax'),
        heightMm: readNumber(value, 'heightMm'),
        screws: readNumber(value, 'screws'),
      };
    case 'ram':
      return {
        ...base,
        category,
        memoryType: readString(value, 'memoryType'),
        capacityGb: readNumber(value, 'capacityGb'),
        speedMt: readNumber(value, 'speedMt'),
        modules: readNumber(value, 'modules'),
      };
    case 'gpu':
      return {
        ...base,
        category,
        lengthMm: readNumber(value, 'lengthMm'),
        slots: readNumber(value, 'slots'),
        vramGb: readNumber(value, 'vramGb'),
        powerConnector: readString(value, 'powerConnector'),
        pcieVersion: readNumber(value, 'pcieVersion'),
      };
    case 'storage':
      return {
        ...base,
        category,
        capacityGb: readNumber(value, 'capacityGb'),
        interface: readString(value, 'interface'),
        lengthMm: readNumber(value, 'lengthMm'),
      };
    case 'psu':
      return {
        ...base,
        category,
        ratedWatts: readNumber(value, 'ratedWatts'),
        efficiency: readString(value, 'efficiency'),
        modular: value['modular'] === true,
        formFactor: readString(value, 'formFactor'),
      };
    case 'cable': {
      const connector = readString(value, 'connector');
      if (connector !== 'atx24' && connector !== 'eps8' && connector !== 'pcie8') {
        throw new Error(`parts.json: conector desconocido "${connector}"`);
      }
      return { ...base, category, connector, lengthMm: readNumber(value, 'lengthMm') };
    }
    case 'paste':
      return { ...base, category };
    default:
      throw new Error(`parts.json: categoría no soportada "${category}"`);
  }
}

function parseCatalog(raw: unknown): readonly PartSpec[] {
  if (!isRecord(raw) || !Array.isArray(raw['parts'])) {
    throw new Error('parts.json: falta el array "parts"');
  }
  const parts = raw['parts'].map(parsePart);
  const ids = new Set(parts.map((part) => part.id));
  if (ids.size !== parts.length) throw new Error('parts.json: ids duplicados');
  return parts;
}

function parseOrders(raw: unknown): readonly Order[] {
  if (!isRecord(raw) || !Array.isArray(raw['orders'])) {
    throw new Error('orders.json: falta el array "orders"');
  }
  return raw['orders'].map((entry, index) => {
    if (!isRecord(entry) || !isRecord(entry['requirements'])) {
      throw new Error(`orders.json: orden ${index} inválida`);
    }
    return entry as unknown as Order;
  });
}

export const PARTS: readonly PartSpec[] = parseCatalog(rawParts);
export const ORDERS: readonly Order[] = parseOrders(rawOrders);

const PARTS_BY_ID = new Map(PARTS.map((part) => [part.id, part]));

export function getPart(id: string): PartSpec {
  const part = PARTS_BY_ID.get(id);
  if (!part) throw new Error(`Pieza desconocida: ${id}`);
  return part;
}

export function isMotherboard(part: PartSpec): part is MotherboardPart {
  return part.category === 'motherboard';
}

export function isCase(part: PartSpec): part is CasePart {
  return part.category === 'case';
}

export function isCpu(part: PartSpec): part is CpuPart {
  return part.category === 'cpu';
}

export function isCooler(part: PartSpec): part is CoolerPart {
  return part.category === 'cooler';
}

export function isRam(part: PartSpec): part is RamPart {
  return part.category === 'ram';
}

export function isGpu(part: PartSpec): part is GpuPart {
  return part.category === 'gpu';
}

export function isStorage(part: PartSpec): part is StoragePart {
  return part.category === 'storage';
}

export function isPsu(part: PartSpec): part is PsuPart {
  return part.category === 'psu';
}

export function isCable(part: PartSpec): part is CablePart {
  return part.category === 'cable';
}

/** Piezas que el jugador debe montar físicamente. */
export const BUILD_PART_IDS = [
  'case-vela-m2',
  'mb-nord-atx',
  'cpu-kestrel-780',
  'paste-mx',
  'cooler-vertice-240',
  'ram-veda-16',
  'ram-veda-16',
  'gpu-halcon-12',
  'ssd-nvme-1t',
  'psu-forja-650',
  'cable-atx24',
  'cable-eps8',
  'cable-pcie8',
] as const;

/** La orden inicial no incluye el 24-pin: hay que comprarlo en el monitor. */
export const INITIAL_MISSING_PART = 'cable-atx24';
