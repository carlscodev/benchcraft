import * as THREE from 'three';
import type { ChecklistItem } from './MonitorOS';

export interface ClipboardState {
  readonly wallet: number;
  readonly reputation: number;
  readonly checklist: readonly ChecklistItem[];
  readonly delivered: boolean;
  readonly message: string;
  readonly signature: string;
}

const W = 768;
const H = 1024;
const INK = '#171a1c';
const PAPER = '#e7dfcc';
const SAFETY = '#c63f2a';
const TECH = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace';
const LABEL = '"Arial Narrow", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif';

/** Hoja física del portapapeles. Se redibuja sólo cuando cambia la firma. */
export class Clipboard {
  private readonly mesh: THREE.Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private lastSignature = '';

  constructor(mesh: THREE.Mesh) {
    this.mesh = mesh;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Clipboard: sin contexto 2D');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const material = mesh.material;
    if (material instanceof THREE.MeshStandardMaterial) {
      material.map?.dispose();
      material.map = this.texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    }
  }

  update(state: ClipboardState): void {
    if (state.signature === this.lastSignature) return;
    this.lastSignature = state.signature;
    this.draw(state);
    this.texture.needsUpdate = true;
  }

  private draw(state: ClipboardState): void {
    const ctx = this.ctx;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 5000; i += 1) {
      ctx.fillStyle = `rgba(80, 70, 50, ${0.015 + (i % 4) * 0.006})`;
      ctx.fillRect((i * 53) % W, (i * 97) % H, 1, 1);
    }
    ctx.fillStyle = INK;
    ctx.font = `700 28px ${LABEL}`;
    ctx.fillText('BENCHCRAFT · TALLER 03', 54, 90);
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(54, 112);
    ctx.lineTo(714, 112);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = `700 62px ${LABEL}`;
    ctx.fillText('ORDEN #A-114', 54, 188);
    ctx.font = `22px ${TECH}`;
    ctx.fillStyle = 'rgba(11,13,15,0.7)';
    ctx.fillText('CLIENTE: ESTUDIO BRAULIO VIDAL', 54, 232);
    ctx.fillText('ENTREGA: HOY · 06:00', 54, 266);
    ctx.fillText(`CAJA: ${state.wallet} CR · REP ${state.reputation.toFixed(1)}`, 54, 300);

    ctx.strokeStyle = SAFETY;
    ctx.lineWidth = 4;
    ctx.strokeRect(54, 336, 660, 84);
    ctx.fillStyle = INK;
    ctx.font = `700 27px ${TECH}`;
    ctx.fillText('AM5 · 32 GB DDR5 · GPU 12 GB', 74, 376);
    ctx.fillText('NVME 1 TB · ≥ 4200 PTS', 74, 406);

    ctx.font = `700 24px ${TECH}`;
    ctx.fillText('CHECKLIST FÍSICA', 54, 474);
    ctx.font = `21px ${TECH}`;
    state.checklist.slice(0, 11).forEach((item, index) => {
      const y = 512 + index * 38;
      ctx.strokeStyle = 'rgba(11,13,15,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, y - 18, 20, 20);
      if (item.done) {
        ctx.strokeStyle = '#3f7d4e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(58, y - 8);
        ctx.lineTo(63, y - 2);
        ctx.lineTo(72, y - 15);
        ctx.stroke();
      }
      ctx.fillStyle = item.done ? 'rgba(11,13,15,0.88)' : 'rgba(11,13,15,0.38)';
      ctx.fillText(item.label, 90, y);
    });

    ctx.save();
    ctx.translate(54, 906);
    ctx.rotate(-0.03);
    ctx.fillStyle = state.delivered ? 'rgba(63,125,78,0.9)' : 'rgba(198, 63, 42, 0.8)';
    ctx.font = `700 30px ${LABEL}`;
    ctx.fillText(state.delivered ? 'ORDEN ENTREGADA' : 'NO SUBESTIMAR EL CIERRE DEL PANEL', 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(11,13,15,0.62)';
    ctx.font = `18px ${TECH}`;
    ctx.fillText(state.message.slice(0, 80), 54, 950);
    ctx.fillText('Recibido por: ______________________', 54, 988);
  }

  get paperMesh(): THREE.Mesh {
    return this.mesh;
  }
}
