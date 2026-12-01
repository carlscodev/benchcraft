export interface ScrewSpec {
  readonly id: string;
  /** Avance por vuelta, en milímetros. M3 = 0,5 mm. */
  readonly pitchMm: number;
  /** Vueltas necesarias hasta el tope. */
  readonly turns: number;
  /** Par nominal, sólo para la respuesta sonora/visual. */
  readonly torqueNm: number;
}

export interface ScrewState {
  /** Ángulo acumulado en radianes. */
  readonly theta: number;
  /** Avance axial en milímetros. */
  readonly travelMm: number;
  readonly seated: boolean;
}

export const SCREW_SPECS = {
  panel: { id: 'panel', pitchMm: 0.7, turns: 4.5, torqueNm: 0.5 },
  motherboard: { id: 'motherboard', pitchMm: 0.5, turns: 3.5, torqueNm: 0.35 },
  cooler: { id: 'cooler', pitchMm: 0.6, turns: 4, torqueNm: 0.45 },
  gpuBracket: { id: 'gpuBracket', pitchMm: 0.5, turns: 3, torqueNm: 0.3 },
  psu: { id: 'psu', pitchMm: 0.6, turns: 3.5, torqueNm: 0.4 },
  m2: { id: 'm2', pitchMm: 0.4, turns: 3, torqueNm: 0.15 },
} as const;

export function createScrew(): ScrewState {
  return { theta: 0, travelMm: 0, seated: false };
}

export interface ScrewStep {
  readonly state: ScrewState;
  /** Se ha alcanzado el tope en este paso (dispara el clic de torque). */
  readonly torqued: boolean;
  readonly justSeated: boolean;
}

/**
 * theta += omega·dt; z = pitch·theta/2π. Apretar sólo avanza; aflojar permite
 * retroceder. El tope corta el avance y emite `torqued` una sola vez.
 */
export function stepScrew(
  state: ScrewState,
  spec: ScrewSpec,
  dtSeconds: number,
  direction: 1 | -1,
  engaged: boolean,
): ScrewStep {
  if (!engaged || state.seated && direction === 1) {
    return { state, torqued: false, justSeated: false };
  }
  const maxTheta = spec.turns * Math.PI * 2;
  const dt = Math.min(0.05, Math.max(0, dtSeconds));
  const omega = 5.6;
  const nextTheta = Math.max(0, Math.min(maxTheta, state.theta + omega * dt * direction));
  const travelMm = Math.min(spec.turns * spec.pitchMm, (nextTheta / (Math.PI * 2)) * spec.pitchMm);
  const seated = nextTheta >= maxTheta - 1e-6;
  const justSeated = seated && !state.seated;
  const torqued = justSeated || (state.seated && direction === 1 && nextTheta === state.theta);
  return {
    state: { theta: nextTheta, travelMm, seated },
    torqued,
    justSeated,
  };
}

/** Progreso 0–1 para la UI diegética (no hay barra en pantalla: se ve el tornillo). */
export function screwProgress(state: ScrewState, spec: ScrewSpec): number {
  return Math.min(1, state.theta / (spec.turns * Math.PI * 2));
}
