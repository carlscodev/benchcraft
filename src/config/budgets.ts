/** Presupuestos de rendimiento y escalones del gobernador de calidad. */
export interface QualityLevel {
  readonly name: 'low' | 'medium' | 'high';
  readonly pixelRatioCap: number;
  readonly bloom: boolean;
  readonly ssao: boolean;
  readonly shadowMapSize: number;
  readonly anisotropy: number;
}

export const QUALITY_LEVELS: readonly QualityLevel[] = [
  {
    name: 'low',
    pixelRatioCap: 1,
    bloom: false,
    ssao: false,
    shadowMapSize: 512,
    anisotropy: 2,
  },
  {
    name: 'medium',
    pixelRatioCap: 1.25,
    bloom: true,
    ssao: false,
    shadowMapSize: 1024,
    anisotropy: 4,
  },
  {
    name: 'high',
    pixelRatioCap: 1.5,
    bloom: true,
    ssao: true,
    shadowMapSize: 2048,
    anisotropy: 8,
  },
] as const;

export const FRAME_BUDGET = {
  /** 60 FPS. */
  targetMs: 16.7,
  /** Percentil usado para decidir. */
  percentile: 'p95' as const,
  /** p95 por encima del presupuesto 2 s consecutivos → bajar calidad. */
  downAfterMs: 2000,
  /** p95 por debajo del 80 % del presupuesto 10 s consecutivos → subir. */
  upAfterMs: 10_000,
  upThresholdRatio: 0.8,
  sampleWindow: 180,
  warmupFrames: 45,
} as const;

export const SAVE_VERSION = 1;
