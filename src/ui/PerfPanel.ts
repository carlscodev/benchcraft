import type { GovernorMetrics } from '../render/QualityGovernor';
import type { FrameStats } from '../app/Loop';

export interface PerfSnapshot {
  readonly frame: FrameStats;
  readonly governor: GovernorMetrics;
  readonly quality: string;
  readonly calls: number;
  readonly triangles: number;
  readonly textures: number;
  readonly geometries: number;
  readonly programs: number;
  readonly gpu: string;
  readonly audio: boolean;
  readonly physics: string;
}

export class PerfPanel {
  private readonly element: HTMLElement;
  visible = false;
  private lastUpdate = 0;
  private snapshot: PerfSnapshot | null = null;

  constructor() {
    const element = document.getElementById('perf');
    if (!element) throw new Error('Panel F3 no encontrado');
    this.element = element;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.element.hidden = !this.visible;
    if (this.visible && this.snapshot) this.render(this.snapshot);
  }

  update(snapshot: PerfSnapshot, now: number): void {
    this.snapshot = snapshot;
    if (!this.visible || now - this.lastUpdate < 220) return;
    this.lastUpdate = now;
    this.render(snapshot);
  }

  private render(snapshot: PerfSnapshot): void {
    const f = snapshot.frame;
    const g = snapshot.governor;
    const qualityClass = snapshot.quality === 'high' ? '' : snapshot.quality === 'medium' ? 'warn' : 'bad';
    const lines = [
      `FRAME  p50 ${f.p50.toFixed(1)}  p95 ${f.p95.toFixed(1)}  p99 ${f.p99.toFixed(1)}  max ${f.max.toFixed(1)} ms`,
      `FPS    ${f.fps.toFixed(1)}   ${f.frames} muestras   governor p95 ${g.p95.toFixed(1)}`,
      `CALIDAD <span class="${qualityClass}">${snapshot.quality.toUpperCase()}</span>   draw ${snapshot.calls}   tris ${(snapshot.triangles / 1000).toFixed(0)}k`,
      `GPU    ${snapshot.gpu}`,
      `MEM    tex ${snapshot.textures}  geo ${snapshot.geometries}  prog ${snapshot.programs}`,
      `AUDIO  ${snapshot.audio ? 'ON' : 'OFF (M)'}   FÍSICA ${snapshot.physics}`,
      `F3 ocultar · M silenciar`,
    ];
    this.element.innerHTML = lines.join('\n');
  }
}
