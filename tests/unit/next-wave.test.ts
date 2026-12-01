import { describe, expect, it } from 'vitest';
import { getGuidance, type GuidanceInput } from '../../src/ui/Guidance';
import { defaultSave } from '../../src/save/Migrations';
import { resolveHorizontal, type Rect } from '../../src/player/Collision';

function initial(overrides: Partial<GuidanceInput> = {}): GuidanceInput {
  const data = defaultSave();
  return {
    build: data.build,
    inventory: [],
    pendingDeliveries: [],
    panelOpen: false,
    powered: false,
    osBooted: false,
    benchScore: 0,
    benchMaxTemp: 0,
    benchOrderMet: false,
    delivered: false,
    ...overrides,
  };
}

describe('tutorial de primer montaje', () => {
  it('empieza del dinero al punto de contacto correcto', () => {
    expect(defaultSave().wallet).toBe(800);
    expect(getGuidance(initial()).id).toBe('shop');
    expect(getGuidance(initial({ pendingDeliveries: ['cable-atx24'] })).id).toBe('delivery');
    expect(getGuidance(initial({ inventory: ['cable-atx24'] })).id).toBe('loosen');
  });

  it('abre el panel antes de instalar la placa', () => {
    expect(getGuidance(initial({ inventory: ['cable-atx24'] })).id).toBe('loosen');
    const open = initial({
      inventory: ['cable-atx24'],
      panelOpen: true,
      build: { ...defaultSave().build, panelScrews: 0 },
    });
    expect(getGuidance(open).id).toBe('motherboard');
  });

  it('no salta al disipador antes de pasta o CPU', () => {
    const withoutCpu = initial({ panelOpen: true, inventory: ['cable-atx24'], build: { ...defaultSave().build, panelScrews: 0, motherboardId: 'mb-nord-atx', motherboardScrews: 4 } });
    expect(getGuidance(withoutCpu).id).toBe('cpu');
    const withoutPaste = initial({
      panelOpen: true,
      inventory: ['cable-atx24'],
      build: { ...defaultSave().build, panelScrews: 0, motherboardId: 'mb-nord-atx', motherboardScrews: 4, cpuId: 'cpu-kestrel-780' },
    });
    expect(getGuidance(withoutPaste).id).toBe('paste');
  });

  it('termina en power y monitor, no te manda a cumplir fuera de orden', () => {
    const b = defaultSave().build;
    const full = {
      ...b,
      motherboardId: 'mb-nord-atx',
      motherboardScrews: 4,
      cpuId: 'cpu-kestrel-780',
      coolerId: 'cooler-vertice-240',
      coolerScrews: 2,
      ramIds: ['ram-veda-16', 'ram-veda-16'],
      m2Screw: true,
      gpuId: 'gpu-halcon-12',
      gpuScrew: true,
      psuId: 'psu-forja-650',
      psuScrews: 4,
      storageIds: ['ssd-nvme-1t'],
      pasteApplied: true,
      cables: { atx24: true, eps8: true, pcie8: true },
      panelScrews: 2,
    };
    expect(getGuidance(initial({ inventory: ['cable-atx24'], build: full })).id).toBe('power');
    expect(getGuidance(initial({ inventory: ['cable-atx24'], build: full, powered: true, osBooted: true })).id).toBe('bench');
    expect(getGuidance(initial({ inventory: ['cable-atx24'], build: full, powered: true, osBooted: true, benchScore: 4500, benchMaxTemp: 80, benchOrderMet: true })).id).toBe('deliver');
    expect(getGuidance(initial({ inventory: ['cable-atx24'], build: full, delivered: true })).id).toBe('done');
  });
});

describe('colisiones banco A y banco B', () => {
  const secondary: Rect = { minX: 1.55, maxX: 3.05, minZ: -1.55, maxZ: -0.5 };
  it('impide atravesar la segunda mesa de frente', () => {
    const resolved = resolveHorizontal(
      { x: 2.35, z: -0.95 },
      { x: 2.35, z: 0.15 },
      0.42,
      [secondary],
      { minX: -2.85, maxX: 2.85, minZ: -2.35, maxZ: 2.65 },
    );
    expect(resolved.z).toBeCloseTo(-0.08, 5);
    expect(resolved.x).toBeCloseTo(2.35);
  });

  it('elige la salida correcta al atravesar desde el otro lado', () => {
    const resolved = resolveHorizontal(
      { x: 1.6, z: -1.05 },
      { x: 1.4, z: -1.05 },
      0.42,
      [secondary],
      { minX: -2.85, maxX: 2.85, minZ: -2.35, maxZ: 2.65 },
    );
    expect(resolved.x).toBeCloseTo(1.13, 5);
    expect(resolved.z).toBeCloseTo(-1.05);
  });
});
