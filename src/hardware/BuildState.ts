import type { CableConnector } from './Catalog';

/** Fotografía JSON-safe del PC. Es la única fuente de verdad para POST y guardado. */
export interface BuildSnapshot {
  caseId: string | null;
  motherboardId: string | null;
  cpuId: string | null;
  coolerId: string | null;
  ramIds: string[];
  gpuId: string | null;
  storageIds: string[];
  psuId: string | null;
  pasteApplied: boolean;
  cables: Record<CableConnector, boolean>;
  panelScrews: number;
  motherboardScrews: number;
  coolerScrews: number;
  psuScrews: number;
  gpuScrew: boolean;
  m2Screw: boolean;
}

export function emptyBuildState(): BuildSnapshot {
  return {
    caseId: null,
    motherboardId: null,
    cpuId: null,
    coolerId: null,
    ramIds: [],
    gpuId: null,
    storageIds: [],
    psuId: null,
    pasteApplied: false,
    cables: { atx24: false, eps8: false, pcie8: false },
    panelScrews: 0,
    motherboardScrews: 0,
    coolerScrews: 0,
    psuScrews: 0,
    gpuScrew: false,
    m2Screw: false,
  };
}
