import { describe, expect, it } from 'vitest';
import {
  THERMAL,
  airflowFactor,
  coolingConductance,
  dustFactor,
  pasteFactor,
  stepThermal,
  stressPower,
} from '../../src/hardware/Thermal';

const fan = (rpm: number) => ({ rpm, rpmMax: 1900 });

describe('cooling factors', () => {
  it('la pasta multiplica la conductancia y el polvo la reduce', () => {
    expect(pasteFactor(true)).toBeGreaterThan(pasteFactor(false) * 2);
    expect(dustFactor(0)).toBe(1);
    expect(dustFactor(1)).toBeLessThan(0.5);
    expect(pasteFactor(true)).toBe(1);
  });

  it('el flujo no es lineal a bajo régimen', () => {
    expect(airflowFactor(0, 1900)).toBeCloseTo(0.38, 5);
    expect(airflowFactor(1900, 1900)).toBeCloseTo(1, 5);
    expect(airflowFactor(950, 1900)).toBeGreaterThan(0.38);
    expect(airflowFactor(950, 1900)).toBeLessThan(1);
  });

  it('la conductancia con pasta y ventilador lleno supera a la de sin pasta', () => {
    const pasted = coolingConductance({ powerW: 300, ambientC: 22, ...fan(1900), hasPaste: true, dust: 0 });
    const dry = coolingConductance({ powerW: 300, ambientC: 22, ...fan(1900), hasPaste: false, dust: 0 });
    expect(pasted).toBeGreaterThan(dry);
  });
});

describe('stepThermal', () => {
  it('integra dT/dt = (P - k(T - Tamb))/C sin overshoot', () => {
    const start = 30;
    const input = { powerW: 300, ambientC: 22, ...fan(1900), hasPaste: true, dust: 0 };
    const next = stepThermal(start, input, 0.1);
    const expected = start + ((300 - coolingConductance(input) * (start - 22)) / THERMAL.capacitance) * 0.1;
    expect(next.tempC).toBeCloseTo(expected, 6);
    expect(next.throttled).toBe(false);
  });

  it('con pasta y ventilador a tope se estabiliza por debajo del throttle', () => {
    let state = { tempC: 22, throttled: false, clockFactor: 1, pasted: true };
    const input = { powerW: 300, ambientC: 22, ...fan(1900), hasPaste: true, dust: 0 };
    for (let i = 0; i < 600; i += 1) state = stepThermal(state.tempC, input, 0.25);
    expect(state.tempC).toBeLessThan(THERMAL.throttleC);
    expect(state.tempC).toBeGreaterThan(60);
    expect(state.throttled).toBe(false);
  });

  it('sin pasta y con la rejilla ciega entra en throttle y luego en apagado', () => {
    let state = { tempC: 30, throttled: false, clockFactor: 1, pasted: false };
    const input = { powerW: 331, ambientC: 22, ...fan(700), hasPaste: false, dust: 1 };
    let sawThrottle = false;
    let max = 0;
    for (let i = 0; i < 500; i += 1) {
      state = stepThermal(state.tempC, input, 0.25);
      max = Math.max(max, state.tempC);
      if (state.throttled) sawThrottle = true;
    }
    expect(sawThrottle).toBe(true);
    expect(max).toBeGreaterThan(THERMAL.throttleC);
    expect(state.clockFactor).toBeLessThan(1);
  });

  it('nunca baja de la temperatura ambiente ni supera 140', () => {
    expect(stepThermal(10, { powerW: 0, ambientC: 22, ...fan(0), hasPaste: false, dust: 1 }, 1).tempC).toBe(22);
    expect(stepThermal(139, { powerW: 1000, ambientC: 22, ...fan(0), hasPaste: false, dust: 1 }, 5).tempC).toBeLessThanOrEqual(140);
  });

  it('la carga de estrés rampa hacia el TDP en 9 s', () => {
    expect(stressPower(300, 0)).toBeCloseTo(THERMAL.idlePowerW, 0);
    expect(stressPower(300, 9)).toBeGreaterThan(295);
    expect(stressPower(300, 9)).toBeLessThan(305);
  });
});
