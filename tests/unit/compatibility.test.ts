import { describe, expect, it } from 'vitest';
import { evaluateBuild, blockingIssues } from '../../src/hardware/Compatibility';
import { emptyBuildState, type BuildSnapshot } from '../../src/hardware/BuildState';

function assembled(overrides: Partial<BuildSnapshot> = {}): BuildSnapshot {
  return {
    ...emptyBuildState(),
    caseId: 'case-vela-m2',
    motherboardId: 'mb-nord-atx',
    cpuId: 'cpu-kestrel-780',
    coolerId: 'cooler-vertice-240',
    ramIds: ['ram-veda-16', 'ram-veda-16'],
    gpuId: 'gpu-halcon-12',
    storageIds: ['ssd-nvme-1t'],
    psuId: 'psu-forja-650',
    pasteApplied: true,
    cables: { atx24: true, eps8: true, pcie8: true },
    panelScrews: 2,
    motherboardScrews: 4,
    coolerScrews: 2,
    psuScrews: 4,
    gpuScrew: true,
    m2Screw: true,
    ...overrides,
  };
}

describe('evaluateBuild', () => {
  it('acepta un montaje completo y calcula consumos y totales', () => {
    const report = evaluateBuild(assembled());
    expect(report.ok).toBe(true);
    expect(blockingIssues(report)).toHaveLength(0);
    expect(report.totals.ramGb).toBe(32);
    expect(report.totals.storageGb).toBe(1000);
    expect(report.totals.vramGb).toBe(12);
    expect(report.totals.wattage).toBeGreaterThan(250);
    expect(report.totals.psuWatts).toBe(650);
  });

  it('bloquea el arranque sin 24-pin y sin RAM', () => {
    const report = evaluateBuild(
      assembled({
        cables: { atx24: false, eps8: true, pcie8: true },
        ramIds: [],
      }),
    );
    expect(report.ok).toBe(false);
    const codes = blockingIssues(report).map((entry) => entry.code);
    expect(codes).toContain('MISSING_ATX24');
    expect(codes).toContain('MISSING_RAM');
  });

  it('bloquea una GPU más larga que la caja', () => {
    const report = evaluateBuild(assembled({ gpuId: 'gpu-halcon-16' }));
    expect(report.ok).toBe(false);
    expect(blockingIssues(report).map((entry) => entry.code)).toContain('GPU_LENGTH');
    expect(report.totals.gpuLengthMm).toBe(358);
  });

  it('avisa (sin bloquear) de pasta ausente y panel abierto', () => {
    const report = evaluateBuild(assembled({ pasteApplied: false, panelScrews: 0 }));
    expect(report.ok).toBe(true);
    const codes = report.issues.map((entry) => entry.code);
    expect(codes).toContain('NO_PASTE');
    expect(codes).toContain('PANEL_OPEN');
  });

  it('bloquea cuando el consumo supera a la fuente', () => {
    const report = evaluateBuild(
      assembled({ psuId: 'psu-forja-450', gpuId: 'gpu-halcon-16' }),
    );
    expect(report.totals.psuWatts).toBe(450);
    expect(report.ok).toBe(false);
    expect(blockingIssues(report).map((entry) => entry.code)).toContain('PSU_POWER');
  });
});
