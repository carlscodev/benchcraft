import { describe, expect, it } from 'vitest';
import { defaultSave, migrateSave } from '../../src/save/Migrations';
import { SAVE_VERSION } from '../../src/config/budgets';

const now = 1_780_000_000_000;

describe('migrateSave', () => {
  it('devuelve null para datos irrecuperables', () => {
    expect(migrateSave(null, now)).toBeNull();
    expect(migrateSave('nope', now)).toBeNull();
    expect(migrateSave({ version: 99 }, now)).toBeNull();
    expect(migrateSave([], now)).toBeNull();
  });

  it('migra v0 con créditos, reputación y piezas al grafo v1', () => {
    const migrated = migrateSave(
      {
        version: 0,
        credits: 88,
        rep: 4.1,
        parts: ['ram-veda-16'],
        assembled: false,
        build: { panelScrews: 1 },
      },
      now,
    );
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(SAVE_VERSION);
    expect(migrated?.wallet).toBe(88);
    expect(migrated?.reputation).toBe(4.1);
    expect(migrated?.inventory).toEqual(['ram-veda-16']);
    expect(migrated?.build.panelScrews).toBe(1);
    expect(migrated?.build.cables).toEqual({ atx24: false, eps8: false, pcie8: false });
    expect(migrated?.phase).toBe('build');
  });

  it('migra v0 ensamblado a ready con el montaje completo', () => {
    const migrated = migrateSave({ version: 0, assembled: true, credits: 10 }, now);
    expect(migrated?.phase).toBe('ready');
    expect(migrated?.build.cpuId).toBe('cpu-kestrel-780');
    expect(migrated?.build.cables.atx24).toBe(true);
    expect(migrated?.build.panelScrews).toBe(2);
  });

  it('sanea v1: recorta arrays, acota enteros y normaliza nulos', () => {
    const migrated = migrateSave(
      {
        version: 1,
        wallet: -50,
        reputation: 2,
        orderId: 'A-114',
        build: {
          ramIds: ['a', 'b', 'c', 'd', 'e'],
          storageIds: 'no',
          panelScrews: 99,
          motherboardScrews: -4,
          cables: { atx24: 'yes', eps8: true },
        },
        inventory: ['x', 4, null],
        phase: 'invented',
      },
      now,
    );
    expect(migrated?.wallet).toBe(0);
    expect(migrated?.build.ramIds).toHaveLength(4);
    expect(migrated?.build.storageIds).toEqual([]);
    expect(migrated?.build.panelScrews).toBe(2);
    expect(migrated?.build.motherboardScrews).toBe(0);
    expect(migrated?.build.cables.atx24).toBe(false);
    expect(migrated?.build.cables.eps8).toBe(true);
    expect(migrated?.inventory).toEqual(['x']);
    expect(migrated?.phase).toBe('build');
  });

  it('es idempotente sobre un guardado por defecto', () => {
    const base = defaultSave(now);
    const first = migrateSave(base, now);
    const second = migrateSave(first, now);
    expect(second).toEqual(first);
  });
});
