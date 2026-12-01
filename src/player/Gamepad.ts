export const PAD_BUTTON = {
  CROSS: 0,
  CIRCLE: 1,
  SQUARE: 2,
  TRIANGLE: 3,
  L1: 4,
  R1: 5,
  L2: 6,
  R2: 7,
  SHARE: 8,
  OPTIONS: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
  LOGO: 16,
  TOUCHPAD: 17,
} as const;

export interface PadCandidate {
  readonly id: string;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly (number | undefined)[];
  readonly buttons: readonly ({ readonly pressed: boolean; readonly value: number } | undefined)[];
}

export interface PadAxes {
  readonly leftX: number;
  readonly leftY: number;
  readonly rightX: number;
  readonly rightY: number;
  readonly l2: number;
  readonly r2: number;
}

export interface PadFrame {
  readonly id: string;
  readonly connected: boolean;
  readonly axes: PadAxes;
  readonly down: Record<number, boolean>;
  readonly pressed: Record<number, boolean>;
  readonly previousButtons: Record<number, boolean>;
}

export const DEADZONE = 0.16;

/** Filtro consistente para sticks: no hay deriva al soltar. */
export function applyDeadzone(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const abs = Math.abs(value);
  if (abs <= DEADZONE) return 0;
  const sign = value < 0 ? -1 : 1;
  return sign * Math.min(1, (abs - DEADZONE) / (1 - DEADZONE));
}

function readButton(candidate: PadCandidate, index: number): boolean {
  const button = candidate.buttons[index];
  if (!button) return false;
  return button.pressed || button.value > 0.5;
}

/** Mapeo W3C índices PS/Sony: 0-3 acciones, 6-7 gatillos, 9 options, 11 R3. */
export function readStandardPad(
  candidate: PadCandidate,
  previousButtons: Readonly<Record<number, boolean>>,
): PadFrame {
  const down: Record<number, boolean> = {};
  const pressed: Record<number, boolean> = {};
  const next: Record<number, boolean> = {};
  for (let i = 0; i < 18; i += 1) {
    const downNow = readButton(candidate, i);
    const wasDown = previousButtons[i] ?? false;
    down[i] = downNow;
    next[i] = downNow;
    pressed[i] = downNow && !wasDown;
  }
  return {
    id: candidate.id,
    connected: candidate.connected,
    axes: {
      leftX: applyDeadzone(candidate.axes[0] ?? 0),
      leftY: applyDeadzone(candidate.axes[1] ?? 0),
      rightX: applyDeadzone(candidate.axes[2] ?? 0),
      rightY: applyDeadzone(candidate.axes[3] ?? 0),
      l2: Math.min(1, Math.max(0, candidate.axes[4] ?? 0)),
      r2: Math.min(1, Math.max(0, candidate.axes[5] ?? 0)),
    },
    down,
    pressed,
    previousButtons: next,
  };
}

function emptyFrame(): PadFrame {
  return readStandardPad({ id: '', connected: false, mapping: 'standard', axes: [], buttons: [] }, {});
}

export class GamepadReader {
  private previous: Record<number, boolean> = {};
  connected = false;
  controllerId = '';
  frame: PadFrame = emptyFrame();

  /** Lee cualquier navegador con gamepad API; no requiere PointerLock. */
  update(): PadFrame {
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const frame = readStandardPad(pad, this.previous);
      this.previous = frame.previousButtons;
      this.frame = frame;
      this.connected = true;
      this.controllerId = pad.id;
      return this.frame;
    }
    this.previous = {};
    this.connected = false;
    this.controllerId = '';
    this.frame = emptyFrame();
    return this.frame;
  }
}
