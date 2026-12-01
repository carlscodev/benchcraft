import {
  getPart,
  isCase,
  isCooler,
  isCpu,
  isGpu,
  isMotherboard,
  isPsu,
  isRam,
  isStorage,
} from './Catalog';
import type { BuildSnapshot } from './BuildState';

export type IssueSeverity = 'blocking' | 'warning';

export interface CompatIssue {
  readonly code: string;
  readonly severity: IssueSeverity;
  readonly message: string;
}

export interface CompatTotals {
  readonly wattage: number;
  readonly ramGb: number;
  readonly storageGb: number;
  readonly vramGb: number;
  readonly gpuLengthMm: number;
  readonly psuWatts: number;
}

export interface CompatibilityReport {
  readonly ok: boolean;
  readonly issues: readonly CompatIssue[];
  readonly totals: CompatTotals;
}

function issue(code: string, severity: IssueSeverity, message: string): CompatIssue {
  return { code, severity, message };
}

/**
 * Reglas de compatibilidad del grafo. No lanza: acumula bloqueos (no se puede
 * arrancar) y avisos (arranca, pero el cliente o la térmica se quejarán).
 */
export function evaluateBuild(build: BuildSnapshot): CompatibilityReport {
  const issues: CompatIssue[] = [];
  const casePart = build.caseId ? getPart(build.caseId) : null;
  const mb = build.motherboardId ? getPart(build.motherboardId) : null;
  const cpu = build.cpuId ? getPart(build.cpuId) : null;
  const cooler = build.coolerId ? getPart(build.coolerId) : null;
  const gpu = build.gpuId ? getPart(build.gpuId) : null;
  const psu = build.psuId ? getPart(build.psuId) : null;
  const ramParts = build.ramIds.map(getPart);
  const storageParts = build.storageIds.map(getPart);

  if (!casePart || !isCase(casePart)) {
    issues.push(issue('MISSING_CASE', 'blocking', 'No hay caja: la placa no tiene dónde ir.'));
  }
  if (!mb || !isMotherboard(mb)) {
    issues.push(issue('MISSING_MOTHERBOARD', 'blocking', 'Falta la placa base.'));
  }
  if (!cpu || !isCpu(cpu)) {
    issues.push(issue('MISSING_CPU', 'blocking', 'Falta la CPU. El socket está vacío.'));
  }
  if (ramParts.length === 0) {
    issues.push(issue('MISSING_RAM', 'blocking', 'Sin memoria: la placa no completará el POST.'));
  }
  if (!gpu || !isGpu(gpu)) {
    issues.push(issue('MISSING_GPU', 'blocking', 'Sin GPU no hay salida de vídeo para el POST.'));
  }
  if (!psu || !isPsu(psu)) {
    issues.push(issue('MISSING_PSU', 'blocking', 'Sin fuente no hay raíl de 12 V.'));
  }
  if (!build.cables.atx24) {
    issues.push(issue('MISSING_ATX24', 'blocking', 'El conector 24-pin no está conectado.'));
  }
  if (!build.cables.eps8) {
    issues.push(issue('MISSING_EPS8', 'blocking', 'Falta la alimentación EPS de 8 pines de la CPU.'));
  }
  if (gpu && isGpu(gpu) && gpu.powerConnector === '8pin' && !build.cables.pcie8) {
    issues.push(issue('MISSING_PCIE8', 'blocking', 'La GPU no tiene alimentación PCIe de 8 pines.'));
  }

  if (mb && isMotherboard(mb)) {
    if (casePart && isCase(casePart) && !casePart.formFactors.includes(mb.formFactor)) {
      issues.push(
        issue(
          'FORM_FACTOR',
          'blocking',
          `La placa ${mb.formFactor} no encaja en la caja (${casePart.formFactors.join('/')}).`,
        ),
      );
    }
    if (cpu && isCpu(cpu) && cpu.socket !== mb.socket) {
      issues.push(
        issue('CPU_SOCKET', 'blocking', `CPU ${cpu.socket} en placa ${mb.socket}: no entra.`),
      );
    }
    if (ramParts.length > mb.memorySlots) {
      issues.push(
        issue('RAM_SLOTS', 'blocking', `La placa sólo tiene ${mb.memorySlots} ranuras DIMM.`),
      );
    }
    for (const ram of ramParts) {
      if (!isRam(ram)) continue;
      if (ram.memoryType !== mb.memoryType) {
        issues.push(
          issue('RAM_TYPE', 'blocking', `${ram.name} es ${ram.memoryType}; la placa usa ${mb.memoryType}.`),
        );
      }
    }
    if (storageParts.length > mb.m2Slots) {
      issues.push(issue('M2_SLOTS', 'blocking', 'No quedan ranuras M.2 libres.'));
    }
  }

  if (cooler && isCooler(cooler)) {
    if (cpu && isCpu(cpu) && !cooler.sockets.includes(cpu.socket)) {
      issues.push(issue('COOLER_SOCKET', 'blocking', `El disipador no soporta ${cpu.socket}.`));
    }
    if (cpu && isCpu(cpu) && cooler.tdpCapacity < cpu.tdp) {
      issues.push(
        issue(
          'COOLER_CAPACITY',
          'warning',
          `Disipador de ${cooler.tdpCapacity} W para una CPU de ${cpu.tdp} W: se oirá.`,
        ),
      );
    }
  } else if (cpu && isCpu(cpu)) {
    issues.push(issue('MISSING_COOLER', 'warning', 'CPU sin disipador: no enciendas así.'));
  }

  if (gpu && isGpu(gpu) && casePart && isCase(casePart)) {
    if (gpu.lengthMm > casePart.maxGpuLengthMm) {
      issues.push(issue('GPU_LENGTH', 'blocking', `${gpu.lengthMm} mm de GPU no caben en la caja.`));
    }
  }

  const wattage =
    (cpu && isCpu(cpu) ? cpu.tdp : 0) +
    (gpu && isGpu(gpu) ? gpu.tdp : 0) +
    (mb && isMotherboard(mb) ? mb.tdp : 0) +
    (cooler && isCooler(cooler) ? cooler.tdp : 0) +
    ramParts.reduce((sum, ram) => sum + ram.tdp, 0) +
    storageParts.reduce((sum, part) => sum + part.tdp, 0) +
    35;
  const psuWatts = psu && isPsu(psu) ? psu.ratedWatts : 0;
  if (psu && isPsu(psu) && wattage > psu.ratedWatts) {
    issues.push(
      issue(
        'PSU_POWER',
        'blocking',
        `Consumo estimado ${wattage} W sobre fuente de ${psuWatts} W.`,
      ),
    );
  } else if (psu && isPsu(psu) && wattage > psu.ratedWatts * 0.8) {
    issues.push(issue('PSU_HEADROOM', 'warning', 'Fuente por encima del 80 % de carga.'));
  }

  if (!build.pasteApplied && build.cpuId && build.coolerId) {
    issues.push(
      issue('NO_PASTE', 'warning', 'CPU y disipador montados sin pasta térmica: la temperatura subirá.'),
    );
  }
  if (build.panelScrews < 2) {
    issues.push(issue('PANEL_OPEN', 'warning', 'El panel lateral no está cerrado.'));
  }

  const totals: CompatTotals = {
    wattage,
    ramGb: ramParts.reduce((sum, ram) => sum + (isRam(ram) ? ram.capacityGb : 0), 0),
    storageGb: storageParts.reduce((sum, part) => sum + (isStorage(part) ? part.capacityGb : 0), 0),
    vramGb: gpu && isGpu(gpu) ? gpu.vramGb : 0,
    gpuLengthMm: gpu && isGpu(gpu) ? gpu.lengthMm : 0,
    psuWatts,
  };

  const ok = issues.every((entry) => entry.severity !== 'blocking');
  return { ok, issues, totals };
}

export function blockingIssues(report: CompatibilityReport): readonly CompatIssue[] {
  return report.issues.filter((entry) => entry.severity === 'blocking');
}
