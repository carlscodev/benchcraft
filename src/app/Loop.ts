export interface FrameStats {
  p50: number;
  p95: number;
  p99: number;
  max: number;
  fps: number;
  frames: number;
  elapsed: number;
}

/** Bucle RAF con medidor de percentiles y un único punto de render. */
export class Loop {
  private running = false;
  private lastTime = 0;
  private elapsed = 0;
  private readonly samples: number[] = [];
  private readonly scratch: number[] = [];
  private sampleIndex = 0;
  private filled = 0;
  private lastStats: FrameStats = {
    p50: 0,
    p95: 0,
    p99: 0,
    max: 0,
    fps: 0,
    frames: 0,
    elapsed: 0,
  };
  private stats: FrameStats = { ...this.lastStats };
  private readonly onFrame: (dt: number, elapsed: number, rawMs: number) => void;
  private readonly windowSize: number;

  constructor(onFrame: (dt: number, elapsed: number, rawMs: number) => void, windowSize = 240) {
    this.onFrame = onFrame;
    this.windowSize = windowSize;
    for (let i = 0; i < windowSize; i += 1) this.samples.push(0);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const rawMs = Math.max(0.001, now - this.lastTime);
    const dt = Math.min(0.1, rawMs / 1000);
    this.lastTime = now;
    this.elapsed += dt;
    this.samples[this.sampleIndex] = rawMs;
    this.sampleIndex = (this.sampleIndex + 1) % this.windowSize;
    this.filled = Math.min(this.windowSize, this.filled + 1);
    this.onFrame(dt, this.elapsed, rawMs);
    requestAnimationFrame(this.tick);
  };

  recordFrameTime(ms: number): void {
    this.samples[this.sampleIndex] = ms;
    this.sampleIndex = (this.sampleIndex + 1) % this.windowSize;
    this.filled = Math.min(this.windowSize, this.filled + 1);
    if (this.filled % 6 === 0) this.computeStats();
  }

  get statsSnapshot(): FrameStats {
    this.computeStats();
    return this.stats;
  }

  resetStats(): void {
    this.sampleIndex = 0;
    this.filled = 0;
  }

  private computeStats(): void {
    this.scratch.length = 0;
    for (let i = 0; i < this.filled; i += 1) {
      const value = this.samples[i];
      if (value !== undefined) this.scratch.push(value);
    }
    this.scratch.sort((a, b) => a - b);
    const percentile = (p: number): number => {
      if (this.scratch.length === 0) return 0;
      const index = Math.min(
        this.scratch.length - 1,
        Math.max(0, Math.ceil(p * this.scratch.length) - 1),
      );
      return this.scratch[index] ?? 0;
    };
    const p50 = percentile(0.5);
    this.stats = {
      p50,
      p95: percentile(0.95),
      p99: percentile(0.99),
      max: this.scratch[this.scratch.length - 1] ?? 0,
      fps: p50 > 0 ? 1000 / p50 : 0,
      frames: this.filled,
      elapsed: this.elapsed,
    };
    this.lastStats = this.stats;
  }
}
