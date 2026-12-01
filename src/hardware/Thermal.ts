export interface ThermalInput {
  /** Potencia disipada por CPU + GPU en W. */
  readonly powerW: number;
  readonly ambientC: number;
  readonly rpm: number;
  readonly rpmMax: number;
  readonly hasPaste: boolean;
  /** 0 = limpio; 1 = rejilla ciega de polvo. */
  readonly dust: number;
}

export interface ThermalState {
  readonly tempC: number;
  readonly throttled: boolean;
  /** 0.55–1.0 */
  readonly clockFactor: number;
  readonly pasted: boolean;
}

export const THERMAL = {
  ambientC: 22,
  throttleC: 95,
  shutdownC: 105,
  /** Capacidad térmica efectiva del montaje CPU+disipador, J/K. */
  capacitance: 170,
  /** Conductancia base con pasta fresca y ventilador a tope, W/K. */
  kCoolBase: 5.6,
  idlePowerW: 28,
} as const;

export function pasteFactor(hasPaste: boolean): number {
  return hasPaste ? 1 : 0.34;
}

export function dustFactor(dust: number): number {
  return 1 - 0.58 * Math.min(1, Math.max(0, dust));
}

export function airflowFactor(rpm: number, rpmMax: number): number {
  const normalized = Math.min(1, Math.max(0, rpmMax > 0 ? rpm / rpmMax : 0));
  // A bajo régimen la convección natural importa: no escala linealmente.
  return 0.38 + 0.62 * Math.pow(normalized, 0.72);
}

export function coolingConductance(input: ThermalInput): number {
  return (
    THERMAL.kCoolBase *
    pasteFactor(input.hasPaste) *
    airflowFactor(input.rpm, input.rpmMax) *
    dustFactor(input.dust)
  );
}

/** dT/dt = (P - k_cool·(T - T_amb)) / C_th, integrado explícitamente. */
export function stepThermal(
  tempC: number,
  input: ThermalInput,
  dtSeconds: number,
): ThermalState {
  const dt = Math.min(0.25, Math.max(0, dtSeconds));
  const kCool = coolingConductance(input);
  const dissipation = kCool * (tempC - input.ambientC);
  const delta = ((input.powerW - dissipation) / THERMAL.capacitance) * dt;
  const next = Math.min(140, Math.max(input.ambientC, tempC + delta));
  const throttled = next >= THERMAL.throttleC;
  const clockFactor = throttled
    ? Math.max(
        0.55,
        Math.min(1, 1 - (next - THERMAL.throttleC) / (THERMAL.shutdownC - THERMAL.throttleC)),
      )
    : 1;
  return { tempC: next, throttled, clockFactor, pasted: input.hasPaste };
}

/** Simulación de estrés: la potencia sube con el tiempo hasta el TDP combinado. */
export function stressPower(basePowerW: number, elapsedSeconds: number): number {
  const ramp = Math.min(1, elapsedSeconds / 9);
  const oscillation = 1 + Math.sin(elapsedSeconds * 0.7) * 0.012;
  return (THERMAL.idlePowerW + (basePowerW - THERMAL.idlePowerW) * ramp) * oscillation;
}
