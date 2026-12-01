import { describe, expect, it } from 'vitest';
import { SCREW_SPECS, createScrew, screwProgress, stepScrew } from '../../src/hardware/Screws';

const spec = SCREW_SPECS.panel;

describe('stepScrew', () => {
  it('avanza axialmente según theta y el paso de rosca', () => {
    const step = stepScrew(createScrew(), spec, 0.05, 1, true);
    const turns = step.state.theta / (Math.PI * 2);
    expect(step.state.travelMm).toBeCloseTo(turns * spec.pitchMm, 6);
    expect(step.state.seated).toBe(false);
  });

  it('no avanza si no se mantiene pulsado', () => {
    const start = createScrew();
    expect(stepScrew(start, spec, 0.05, 1, false).state).toEqual(start);
  });

  it('se detiene en el tope y emite torque una sola vez', () => {
    let state = createScrew();
    let torques = 0;
    let justSeated = false;
    for (let i = 0; i < 400; i += 1) {
      const step = stepScrew(state, spec, 0.05, 1, true);
      state = step.state;
      if (step.torqued) torques += 1;
      if (step.justSeated) justSeated = true;
    }
    expect(state.seated).toBe(true);
    expect(state.travelMm).toBeCloseTo(spec.turns * spec.pitchMm, 6);
    expect(screwProgress(state, spec)).toBe(1);
    expect(torques).toBeGreaterThanOrEqual(1);
    expect(justSeated).toBe(true);
    expect(stepScrew(state, spec, 0.05, 1, true).justSeated).toBe(false);
  });

  it('se puede aflojar hasta cero', () => {
    let state = createScrew();
    for (let i = 0; i < 400; i += 1) state = stepScrew(state, spec, 0.05, 1, true).state;
    for (let i = 0; i < 800; i += 1) state = stepScrew(state, spec, 0.05, -1, true).state;
    expect(state.theta).toBe(0);
    expect(state.travelMm).toBe(0);
    expect(state.seated).toBe(false);
  });

  it('acota un dt gigante para no teletransportar el tornillo', () => {
    const step = stepScrew(createScrew(), spec, 10, 1, true);
    expect(step.state.theta).toBeLessThanOrEqual(0.05 * 5.6 + 1e-9);
  });
});
