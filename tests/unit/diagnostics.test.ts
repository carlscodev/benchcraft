import { describe, expect, it, vi } from 'vitest';
import { Diagnostics, evaluatePower } from '../../src/hardware/Diagnostics';
import { emptyBuildState, type BuildSnapshot } from '../../src/hardware/BuildState';

function goodBuild(overrides: Partial<BuildSnapshot> = {}): BuildSnapshot {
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

describe('evaluatePower', () => {
  it('sin 24-pin no hay standby ni pitidos', () => {
    const result = evaluatePower(goodBuild({ cables: { atx24: false, eps8: true, pcie8: true } }));
    expect(result.standby).toBe(false);
    expect(result.canBoot).toBe(false);
    expect(result.led).toBe('BOOT');
    expect(result.faults).toHaveLength(1);
  });

  it('sin CPU dispara 5 pitidos cortos y LED CPU', () => {
    const result = evaluatePower(goodBuild({ cpuId: null }));
    expect(result.standby).toBe(true);
    expect(result.canBoot).toBe(false);
    expect(result.led).toBe('CPU');
    expect(result.beeps).toEqual([{ kind: 'short', count: 5 }]);
    expect(result.lines.some((line) => line.text.includes('CPU no detectada'))).toBe(true);
  });

  it('sin RAM dispara 3 largos y LED DRAM', () => {
    const result = evaluatePower(goodBuild({ ramIds: [] }));
    expect(result.led).toBe('DRAM');
    expect(result.beeps).toEqual([{ kind: 'long', count: 3 }]);
  });

  it('GPU sin PCIe dispara pitido de vídeo y LED VGA', () => {
    const result = evaluatePower(goodBuild({ cables: { atx24: true, eps8: true, pcie8: false } }));
    expect(result.canBoot).toBe(false);
    expect(result.led).toBe('VGA');
    expect(result.beeps[0]).toEqual({ kind: 'long', count: 1 });
  });

  it('sin EPS también bloquea con LED CPU', () => {
    const result = evaluatePower(goodBuild({ cables: { atx24: true, eps8: false, pcie8: true } }));
    expect(result.led).toBe('CPU');
  });

  it('un montaje completo arranca y emite una secuencia POST real', () => {
    const result = evaluatePower(goodBuild());
    expect(result.canBoot).toBe(true);
    expect(result.faults).toHaveLength(0);
    expect(result.led).toBeNull();
    expect(result.lines.length).toBeGreaterThanOrEqual(7);
    expect(result.lines.at(-1)?.tone).toBe('ok');
    expect(result.lines.map((line) => line.text).join(' ')).toContain('POST OK');
    expect(result.lines.map((line) => line.text).join(' ')).toContain('32 GB');
  });
});

describe('Diagnostics', () => {
  it('revela líneas progresivamente y llega a BIOS tras 3,3 s', () => {
    const onLine = vi.fn();
    const onPhase = vi.fn();
    const diagnostics = new Diagnostics({ onLine, onPhase });
    diagnostics.start(goodBuild());
    expect(diagnostics.phase).toBe('posting');
    expect(diagnostics.visibleLines).toHaveLength(0);
    diagnostics.update(1.0);
    expect(diagnostics.visibleLines.length).toBeGreaterThanOrEqual(3);
    diagnostics.update(2.5);
    expect(diagnostics.phase).toBe('bios');
    expect(onLine).toHaveBeenCalled();
    expect(onPhase).toHaveBeenCalledWith('posting');
    expect(onPhase).toHaveBeenCalledWith('bios');
  });

  it('en fallo emite los pitidos una sola vez y no pasa a BIOS', () => {
    const onBeep = vi.fn();
    const diagnostics = new Diagnostics({ onBeep });
    diagnostics.start(goodBuild({ ramIds: [] }));
    expect(diagnostics.phase).toBe('fault');
    diagnostics.update(2);
    diagnostics.update(2);
    expect(onBeep).toHaveBeenCalledTimes(1);
    expect(diagnostics.phase).toBe('fault');
  });

  it('reset vuelve a off', () => {
    const diagnostics = new Diagnostics();
    diagnostics.start(goodBuild());
    diagnostics.reset();
    expect(diagnostics.phase).toBe('off');
    expect(diagnostics.evaluation).toBeNull();
  });
});
