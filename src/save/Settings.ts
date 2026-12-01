export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';

export interface GameSettings {
  quality: QualityPreset;
  /** Exposición ACES (evita que la lámpara y los LED quemen la escena). */
  contrast: number;
  /** Multiplica emisión de la pantalla, independiente del toner del taller. */
  screenBrightness: number;
  sensitivity: number;
  invertY: boolean;
  roomLight: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'auto',
  contrast: 0.88,
  screenBrightness: 0.82,
  sensitivity: 1,
  invertY: false,
  roomLight: false,
};

const QUALITY_PRESETS: readonly QualityPreset[] = ['auto', 'low', 'medium', 'high'];

function readRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function bounded(value: unknown, fallback: number, min: number, max: number, steps: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped * steps) / steps;
}

/** Valida ajustes en el límite de guardado: no confía en JSON editado. */
export function sanitizeSettings(raw: unknown): GameSettings {
  const source = readRecord(raw);
  if (!source) return { ...DEFAULT_SETTINGS };
  const quality = QUALITY_PRESETS.includes(source['quality'] as QualityPreset)
    ? (source['quality'] as QualityPreset)
    : DEFAULT_SETTINGS.quality;
  return {
    quality,
    contrast: bounded(source['contrast'], DEFAULT_SETTINGS.contrast, 0.65, 1.4, 100),
    screenBrightness: bounded(source['screenBrightness'], DEFAULT_SETTINGS.screenBrightness, 0.55, 1.4, 100),
    sensitivity: bounded(source['sensitivity'], DEFAULT_SETTINGS.sensitivity, 0.35, 2, 100),
    invertY: typeof source['invertY'] === 'boolean' ? source['invertY'] : false,
    roomLight: typeof source['roomLight'] === 'boolean' ? source['roomLight'] : false,
  };
}
