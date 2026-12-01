import { FRAME_BUDGET, QUALITY_LEVELS, type QualityLevel } from '../config/budgets';

export interface GovernorMetrics {
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
  readonly fps: number;
}

/**
 * Histéresis: baja tras 2 s con p95 por encima de 16,7 ms; sube tras 10 s con
 * p95 por debajo del 80 % del presupuesto (13,4 ms).
 */
export class QualityGovernor {
  level: number;
  private readonly samples: number[] = [];
  private readonly scratch: number[] = [];
  private sampleIndex = 0;
  private filled = 0;
  private timeAbove = 0;
  private timeBelow = 0;
  private cooldown = 0;
  private frames = 0;
  private lastMetrics: GovernorMetrics = { p50: 0, p95: 0, p99: 0, max: 0, fps: 0 };
  readonly onChange: (level: QualityLevel, index: number) => void;
  enabled = true;

  constructor(startLevel: number, onChange: (level: QualityLevel, index: number) => void) {
    this.level = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, startLevel));
    this.onChange = onChange;
    const window = FRAME_BUDGET.sampleWindow;
    for (let i = 0; i < window; i += 1) this.samples.push(0);
  }

  get current(): QualityLevel {
    return QUALITY_LEVELS[this.level] ?? QUALITY_LEVELS[0]!;
  }

  private percentile(sorted: number[], p: number): number {
    if (sorted.length === 0) return 0;
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
    return sorted[index] ?? 0;
  }

  push(frameMs: number): void {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;
    this.samples[this.sampleIndex] = frameMs;
    this.sampleIndex = (this.sampleIndex + 1) % this.samples.length;
    this.filled = Math.min(this.samples.length, this.filled + 1);
    this.frames += 1;
    if (this.frames % 12 !== 0 || this.filled < 30) return;

    this.scratch.length = 0;
    for (let i = 0; i < this.filled; i += 1) {
      const value = this.samples[i];
      if (value !== undefined) this.scratch.push(value);
    }
    this.scratch.sort((a, b) => a - b);
    const p50 = this.percentile(this.scratch, 0.5);
    const p95 = this.percentile(this.scratch, 0.95);
    const p99 = this.percentile(this.scratch, 0.99);
    const max = this.scratch[this.scratch.length - 1] ?? 0;
    this.lastMetrics = { p50, p95, p99, max, fps: p50 > 0 ? 1000 / p50 : 0 };

    if (!this.enabled || this.frames < FRAME_BUDGET.warmupFrames) return;
    const elapsedSeconds = (12 * p50) / 1000;

    if (p95 > FRAME_BUDGET.targetMs) {
      this.timeAbove += elapsedSeconds;
      this.timeBelow = 0;
    } else if (p95 < FRAME_BUDGET.targetMs * FRAME_BUDGET.upThresholdRatio) {
      this.timeBelow += elapsedSeconds;
      this.timeAbove = 0;
    } else {
      this.timeAbove = 0;
      this.timeBelow = 0;
    }

    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - elapsedSeconds);
      return;
    }

    if (this.timeAbove >= FRAME_BUDGET.downAfterMs / 1000) {
      this.changeLevel(-1, 'down');
    } else if (this.timeBelow >= FRAME_BUDGET.upAfterMs / 1000) {
      this.changeLevel(1, 'up');
    }
  }

  private changeLevel(direction: number, reason: 'down' | 'up'): void {
    const next = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, this.level + direction));
    this.timeAbove = 0;
    this.timeBelow = 0;
    if (next === this.level) {
      this.cooldown = 2;
      return;
    }
    this.level = next;
    this.filled = 0;
    this.sampleIndex = 0;
    this.cooldown = reason === 'down' ? 3 : 8;
    this.onChange(this.current, this.level);
  }

  metrics(): GovernorMetrics {
    if (this.filled === 0) return this.lastMetrics;
    return this.lastMetrics;
  }

  /** Vuelve a llenar la ventana sin cambiar de nivel (para capturas). */
  resetWindow(): void {
    this.filled = 0;
    this.sampleIndex = 0;
    this.timeAbove = 0;
    this.timeBelow = 0;
  }
}
