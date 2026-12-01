import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../../src/save/Settings';
import { migrateSave } from '../../src/save/Migrations';
import { applyDeadzone, readStandardPad } from '../../src/player/Gamepad';

const EPOCH = 1_790_000_000_000;

describe('settings v1', () => {
  it('ofrece ajustes visuales y de mando seguros por defecto', () => {
    expect(DEFAULT_SETTINGS.quality).toBe('auto');
    expect(DEFAULT_SETTINGS.roomLight).toBe(false);
    expect(DEFAULT_SETTINGS.invertY).toBe(false);
    expect(DEFAULT_SETTINGS.sensitivity).toBe(1);
    expect(DEFAULT_SETTINGS.contrast).toBe(0.88);
    expect(DEFAULT_SETTINGS.screenBrightness).toBe(0.82);
  });

  it('resetea valores de tipo desconocido a los defaults', () => {
    const result = sanitizeSettings({
      quality: 'extreme',
      contrast: 'brillante',
      screenBrightness: 'tenue',
      roomLight: true,
      invertY: 'yes',
      sensitivity: 0,
    });
    expect(result.quality).toBe('auto');
    expect(result.contrast).toBe(0.88);
    expect(result.screenBrightness).toBe(0.82);
    expect(result.roomLight).toBe(true);
    expect(result.invertY).toBe(false);
    expect(result.sensitivity).toBeGreaterThan(0);
    expect(result.sensitivity).toBeLessThanOrEqual(2);
  });

  it('limita magnitudes fuera de rango sin lanzar', () => {
    const result = sanitizeSettings({
      quality: 'low',
      contrast: 9,
      screenBrightness: 8,
      sensitivity: 12,
      invertY: true,
      roomLight: true,
    });
    expect(result.contrast).toBe(1.4);
    expect(result.screenBrightness).toBe(1.4);
    expect(result.sensitivity).toBe(2);
    expect(result.quality).toBe('low');
  });

  it('mueve guardados v1 antiguos a defaults y conserva ajustes válidos', () => {
    const old = migrateSave({ version: 1, wallet: 5 }, EPOCH);
    expect(old?.settings).toEqual(DEFAULT_SETTINGS);
    const changed = migrateSave(
      {
        version: 1,
        settings: { quality: 'low', roomLight: true, contrast: 0.85 },
      },
      EPOCH,
    );
    expect(changed?.settings.quality).toBe('low');
    expect(changed?.settings.roomLight).toBe(true);
    expect(changed?.settings.contrast).toBe(0.85);
    expect(changed?.settings.invertY).toBe(false);
  });
});

describe('gamepad estándar', () => {
  it('filtra la zona muerta sin romper signo ni resolución', () => {
    expect(applyDeadzone(0)).toBe(0);
    expect(applyDeadzone(0.07)).toBe(0);
    expect(applyDeadzone(-0.07)).toBe(0);
    expect(applyDeadzone(0.75)).toBeGreaterThan(0.6);
    expect(applyDeadzone(-0.75)).toBeLessThan(-0.6);
    expect(applyDeadzone(NaN)).toBe(0);
  });

  it('emite cross y triangle sólo en el flanco, dos veces no al mantenerlos', () => {
    const initial = readStandardPad(
      {
        ...padBase(),
        buttons: padButtons([0, 3]),
        axes: [0, 0, 0, 0, 0.25, 0.6],
      },
      {},
    );
    expect(initial.pressed[0]).toBe(true);
    expect(initial.pressed[3]).toBe(true);
    const held = readStandardPad(
      { ...padBase(), buttons: padButtons([0, 3]) },
      initial.previousButtons,
    );
    expect(held.pressed[0]).toBe(false);
    expect(held.pressed[3]).toBe(false);
    expect(held.down[0]).toBe(true);
    const release = readStandardPad({ ...padBase(), buttons: padButtons([]) }, held.previousButtons);
    expect(release.pressed[0]).toBe(false);
    expect(release.down[0]).toBe(false);
  });

  it('normaliza los gatillos analógicos R2 y L2', () => {
    const result = readStandardPad(
      { ...padBase(), axes: [0, 0, 0, 0, 0.3, 0.75] },
      {},
    );
    expect(result.axes.l2).toBeCloseTo(0.3);
    expect(result.axes.r2).toBeCloseTo(0.75);
  });
});

function padButtons(indices: readonly number[]): Array<{ pressed: boolean; value: number }> {
  return Array.from({ length: 18 }, (_, index) => ({
    pressed: indices.includes(index),
    value: indices.includes(index) ? 1 : 0,
  }));
}

function padBase(): {
  id: string;
  connected: boolean;
  mapping: string;
  axes: number[];
  buttons: Array<{ pressed: boolean; value: number }>;
} {
  return {
    id: 'Wireless Controller (STANDARD GAMEPAD Dualshock)',
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0, 0, 0],
    buttons: padButtons([]),
  };
}
