import * as THREE from 'three';
import type { PostLine } from '../hardware/Diagnostics';

export type MonitorPage = 'order' | 'shop' | 'bios' | 'fault' | 'os' | 'stress' | 'settings';

export interface ChecklistItem {
  readonly label: string;
  readonly done: boolean;
}

export interface ShopItemView {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly price: number;
  readonly state: 'available' | 'owned' | 'delivered' | 'poor';
}

export interface MonitorState {
  page: MonitorPage;
  wallet: number;
  reputation: number;
  orderId: string;
  client: string;
  spec: string;
  deadline: string;
  payout: number;
  checklist: ChecklistItem[];
  warnings: string[];
  blocking: string[];
  postLines: PostLine[];
  postLed: string | null;
  postFault: string | null;
  postCanBoot: boolean;
  thermalTemp: number;
  thermalRpm: number;
  thermalThrottled: boolean;
  thermalSample: number[];
  powered: boolean;
  benchRunning: boolean;
  benchProgress: number;
  benchElapsed: number;
  benchScore: number;
  benchMaxTemp: number;
  benchPassed: boolean;
  benchOrderMet: boolean;
  delivered: boolean;
  shopItems: ShopItemView[];
  shopPage: number;
  shopPages: number;
  clock: string;
  lastMessage: string;
  qualityPreset: 'auto' | 'low' | 'medium' | 'high';
  contrast: number;
  screenBrightness: number;
  sensitivity: number;
  invertY: boolean;
  roomLight: boolean;
  controllerConnected: boolean;
  controllerId: string;
}

interface Hotspot {
  x: number;
  y: number;
  w: number;
  h: number;
  action: string;
  enabled: boolean;
}

const W = 1024;
const H = 640;
const AMBER = '#ffb347';
const AMBER_DIM = 'rgba(255, 179, 71, 0.46)';
const AMBER_FAINT = 'rgba(255, 179, 71, 0.16)';
const GREEN = '#8fe0a2';
const RED = '#ff6a5f';
const COLD = '#9db9e6';
const TECH = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace';
const LABEL = '"Arial Narrow", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif';

function fmt(value: number, digits = 0): string {
  return value.toFixed(digits);
}

export class MonitorOS {
  readonly texture: THREE.CanvasTexture;
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scanPattern: CanvasPattern | null;
  private readonly noise: HTMLCanvasElement;
  private hotspots: Hotspot[] = [];
  private cursorX = W / 2;
  private cursorY = H / 2;
  private focused = false;
  private dirty = true;
  private timer = 0;
  private state: MonitorState | null = null;
  private blink = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('MonitorOS: sin contexto 2D');
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;

    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = 4;
    scanCanvas.height = 4;
    const scanCtx = scanCanvas.getContext('2d');
    if (scanCtx) {
      scanCtx.fillStyle = 'rgba(0,0,0,0.16)';
      scanCtx.fillRect(1, 0, 4, 1);
    }
    this.scanPattern = this.ctx.createPattern(scanCanvas, 'repeat');

    this.noise = document.createElement('canvas');
    this.noise.width = 256;
    this.noise.height = 160;
    const noiseCtx = this.noise.getContext('2d');
    if (noiseCtx) {
      const image = noiseCtx.createImageData(256, 160);
      let seed = 0x9e3779b9;
      for (let i = 0; i < image.data.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = seed & 0xff;
        image.data[i] = v;
        image.data[i + 1] = v;
        image.data[i + 2] = v;
        image.data[i + 3] = 20;
      }
      noiseCtx.putImageData(image, 0, 0);
    }
  }

  setFocused(focused: boolean): void {
    this.focused = focused;
    if (focused) this.cursorX = W / 2;
    this.dirty = true;
  }

  setCursorUv(u: number, v: number): void {
    this.cursorX = Math.max(8, Math.min(W - 8, u * W));
    this.cursorY = Math.max(8, Math.min(H - 8, (1 - v) * H));
    this.dirty = true;
  }

  moveCursor(dx: number, dy: number): void {
    this.cursorX = Math.max(10, Math.min(W - 10, this.cursorX + dx * 1.0));
    this.cursorY = Math.max(10, Math.min(H - 10, this.cursorY + dy * 1.0));
    this.dirty = true;
  }

  invalidate(): void {
    this.dirty = true;
  }

  update(dt: number, state: MonitorState): void {
    this.state = state;
    this.timer += dt;
    this.blink += dt;
    const animated =
      state.page === 'bios' ||
      state.page === 'fault' ||
      (state.page === 'stress' && state.benchRunning) ||
      (state.page === 'os' && state.benchRunning);
    if (this.dirty || (animated && this.timer > 0.085) || (this.focused && this.timer > 0.5)) {
      this.timer = 0;
      this.draw();
    }
  }

  /** Devuelve la acción bajo el cursor o null. */
  click(): string | null {
    const action = this.hotspotAt(this.cursorX, this.cursorY);
    this.dirty = true;
    return action;
  }

  private hotspotAt(x: number, y: number): string | null {
    for (const spot of this.hotspots) {
      if (x >= spot.x && x <= spot.x + spot.w && y >= spot.y && y <= spot.y + spot.h) {
        return spot.enabled ? spot.action : null;
      }
    }
    return null;
  }

  private text(
    value: string,
    x: number,
    y: number,
    size: number,
    color = AMBER,
    weight: 400 | 500 | 600 | 700 = 400,
    align: CanvasTextAlign = 'left',
    family = TECH,
    glow = true,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 5;
    }
    ctx.fillText(value, x, y);
    ctx.restore();
  }

  private label(
    value: string,
    x: number,
    y: number,
    size: number,
    color = AMBER,
    weight: 600 | 700 = 600,
    align: CanvasTextAlign = 'left',
  ): void {
    this.text(value.toUpperCase(), x, y, size, color, weight, align, LABEL, false);
  }

  private line(x1: number, y1: number, x2: number, y2: number, color = AMBER_FAINT): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }

  private button(
    action: string,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    enabled = true,
    tone: 'normal' | 'good' | 'danger' = 'normal',
  ): void {
    const ctx = this.ctx;
    const hovered = this.hotspotAt(this.cursorX, this.cursorY) === action && enabled;
    const color = enabled ? (tone === 'good' ? GREEN : tone === 'danger' ? RED : AMBER) : AMBER_DIM;
    ctx.save();
    ctx.strokeStyle = hovered ? color : enabled ? 'rgba(255,179,71,0.45)' : 'rgba(255,179,71,0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
    if (hovered) {
      ctx.fillStyle = 'rgba(255,179,71,0.12)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
    this.text(title, x + w / 2, y + h / 2 + 5, 16, color, 600, 'center');
    this.hotspots.push({ x, y, w, h, action, enabled });
  }

  private panel(x: number, y: number, w: number, h: number, title?: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,179,71,0.26)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,179,71,0.025)';
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    if (title) {
      ctx.save();
      ctx.fillStyle = '#100d09';
      ctx.fillRect(x + 14, y - 8, Math.min(w - 28, title.length * 9 + 18), 15);
      this.label(title, x + 20, y + 4, 12, AMBER_DIM, 600);
      ctx.restore();
    }
  }

  private draw(): void {
    const state = this.state;
    if (!state) return;
    const ctx = this.ctx;
    this.hotspots = [];
    const fault = state.page === 'fault';
    const bg = fault ? '#170b08' : '#100d09';
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Viñeta y reflejo.
    const gradient = ctx.createRadialGradient(W * 0.5, H * 0.42, H * 0.15, W * 0.5, H * 0.5, H * 0.9);
    gradient.addColorStop(0, 'rgba(60, 42, 20, 0.14)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Cabecera.
    this.text('BENCHCRAFT // TALLER 03', 40, 42, 14, AMBER, 500);
    this.text(`ORDEN ${state.orderId}`, W / 2, 42, 14, AMBER_DIM, 400, 'center');
    this.text(state.clock, W - 40, 42, 14, AMBER, 500, 'right');
    this.line(40, 58, W - 40, 58);
    this.text(`CR ${fmt(state.wallet)}`, W - 40, 82, 18, GREEN, 500, 'right');
    this.text(`REP ${state.reputation.toFixed(1)}`, W - 160, 82, 14, AMBER_DIM, 400, 'right');

    if (state.page === 'order') this.drawOrder(state);
    else if (state.page === 'shop') this.drawShop(state);
    else if (state.page === 'bios' || state.page === 'fault') this.drawPost(state, fault);
    else if (state.page === 'os') this.drawOs(state);
    else if (state.page === 'stress') this.drawStress(state);
    else this.drawSettings(state);

    this.drawFooter(state);
    this.overlay();
  }

  private drawFooter(state: MonitorState): void {
    this.line(40, 588, W - 40, 588);
    const pages: Array<[string, string, MonitorPage]> = [
      ['PEDIDO', 'page:order', 'order'],
      ['TIENDA', 'page:shop', 'shop'],
      ['SISTEMA', 'page:system', 'os'],
      ['AJUSTES', 'page:settings', 'settings'],
    ];
    let x = 40;
    for (const [label, action, page] of pages) {
      const active = state.page === page || (page === 'os' && (state.page === 'stress' || state.page === 'bios' || state.page === 'fault'));
      const w = 92;
      this.hotspots.push({ x, y: 600, w, h: 26, action, enabled: true });
      this.text(`[ ${label} ]`, x + 8, 620, 13, active ? AMBER : AMBER_DIM, active ? 600 : 400);
      x += w;
    }
    this.text(
      'RATÓN  MOVER / [LMB] PULSAR / [RMB] SALIR',
      W - 40,
      620,
      12,
      AMBER_DIM,
      400,
      'right',
    );
  }

  private drawOrder(state: MonitorState): void {
    const delivered = state.delivered;
    this.text(delivered ? 'ORDEN CERRADA' : 'ORDEN DE TRABAJO', 40, 106, 12, AMBER_DIM, 500);
    this.text(`#${state.orderId}`, 40, 160, 58, AMBER, 500, 'left', LABEL, false);
    this.text(state.client, 40, 194, 19, '#e7dfcc', 400);
    this.text(state.spec, 40, 226, 15, COLD, 400);
    this.text(`ENTREGA ${state.deadline}`, 40, 256, 14, AMBER_DIM);
    this.text(`PRESUPUESTO  ${state.payout} CR`, 40, 282, 15, GREEN);
    this.line(40, 304, 620, 304);

    const notes = [
      'El cliente renderiza con CPU y abre planos de 2 GB.',
      'Deja el panel de vidrio accesible: va bajo una mesa.',
      'Pago contra entrega. Reputación en juego.',
    ];
    notes.forEach((note, index) => {
      this.text('—', 40, 336 + index * 26, 14, AMBER_DIM);
      this.text(note, 62, 336 + index * 26, 14, 'rgba(231,223,204,0.66)');
    });

    this.panel(40, 424, 580, 136, 'ESTADO DEL SISTEMA');
    if (state.blocking.length > 0) {
      this.text('BLOQUEO FÍSICO', 58, 458, 12, RED, 600);
      this.text(state.blocking[0] ?? '', 58, 484, 14, RED);
      if (state.blocking[1]) this.text(state.blocking[1], 58, 506, 13, 'rgba(255,106,95,0.8)');
    } else if (state.warnings.length > 0) {
      this.text('AVISOS', 58, 458, 12, AMBER, 600);
      this.text(state.warnings[0] ?? '', 58, 484, 14, AMBER);
      if (state.warnings[1]) this.text(state.warnings[1], 58, 506, 13, AMBER_DIM);
    } else {
      this.text('MONTAJE SIN AVISOS', 58, 458, 12, GREEN, 600);
      this.text('Pulsa el botón físico de la caja para hacer POST.', 58, 484, 14, 'rgba(231,223,204,0.66)');
    }
    this.text(state.lastMessage, 58, 540, 12, AMBER_DIM);

    this.panel(652, 96, 332, 508, 'CHECKLIST');
    state.checklist.slice(0, 11).forEach((item, index) => {
      const y = 132 + index * 39;
      const ctx = this.ctx;
      ctx.strokeStyle = item.done ? GREEN : 'rgba(255,179,71,0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(672, y - 14, 16, 16);
      if (item.done) {
        ctx.strokeStyle = GREEN;
        ctx.beginPath();
        ctx.moveTo(676, y - 6);
        ctx.lineTo(680, y - 2);
        ctx.lineTo(688, y - 12);
        ctx.stroke();
      }
      this.text(item.label, 700, y, 13, item.done ? 'rgba(231,223,204,0.88)' : 'rgba(231,223,204,0.42)');
    });

    // El footer ocupa la zona inferior; los botones viven sobre el panel.
    if (!delivered) {
      this.button('page:shop', 470, 540, 140, 34, 'TIENDA DE PIEZAS');
    } else {
      this.text('ENTREGADO · COBRADO', 470, 558, 14, GREEN, 600, 'right');
    }
  }

  private drawShop(state: MonitorState): void {
    this.text('SUMINISTROS', 40, 108, 28, AMBER, 500, 'left', LABEL, false);
    this.text('ENTREGA INMEDIATA EN BANDEJA · SIN DEVOLUCIONES', 40, 130, 12, AMBER_DIM);
    this.button('page:order', 40, 146, 110, 30, 'VOLVER');
    this.text(`PÁGINA ${state.shopPage + 1} / ${Math.max(1, state.shopPages)}`, W - 110, 166, 12, AMBER_DIM, 400, 'right');
    this.hotspots.push({ x: W - 210, y: 146, w: 80, h: 26, action: 'shop:prev', enabled: state.shopPage > 0 });
    this.hotspots.push({ x: W - 130, y: 146, w: 80, h: 26, action: 'shop:next', enabled: state.shopPage < state.shopPages - 1 });
    this.text('<', W - 176, 166, 18, state.shopPage > 0 ? AMBER : AMBER_DIM, 600, 'center');
    this.text('>', W - 96, 166, 18, state.shopPage < state.shopPages - 1 ? AMBER : AMBER_DIM, 600, 'center');

    state.shopItems.forEach((item, index) => {
      const y = 204 + index * 94;
      this.panel(40, y, W - 80, 78);
      this.text(item.name, 62, y + 27, 18, '#e7dfcc', 500);
      this.text(item.detail, 62, y + 50, 12, AMBER_DIM);
      this.text(`${item.price} CR`, 690, y + 30, 16, item.state === 'poor' ? RED : GREEN, 500, 'right');
      if (item.state === 'owned' || item.state === 'delivered') {
        this.text(item.state === 'owned' ? 'EN BANDEJA' : 'ENTREGADO', 700, y + 52, 12, GREEN, 600, 'right');
      } else {
        this.button(
          `buy:${item.id}`,
          760,
          y + 18,
          140,
          40,
          item.state === 'poor' ? 'SIN SALDO' : 'COMPRAR',
          item.state === 'available',
          item.state === 'poor' ? 'danger' : 'normal',
        );
      }
    });
    this.text(state.lastMessage, 40, 586, 12, AMBER_DIM);
  }

  private drawPost(state: MonitorState, fault: boolean): void {
    this.text(fault ? 'DIAGNÓSTICO · SIN ARRANQUE' : 'NORDA UEFI · POST', 40, 112, 24, fault ? RED : AMBER, 500, 'left', LABEL, false);
    this.line(40, 126, W - 40, 126);
    this.panel(40, 152, 640, 396, fault ? 'DEBUG' : 'SECUENCIA');
    state.postLines.slice(-14).forEach((line, index, all) => {
      const y = 196 + index * 24;
      const color = line.tone === 'fault' ? RED : line.tone === 'ok' ? GREEN : line.tone === 'warn' ? AMBER : 'rgba(255,179,71,0.82)';
      this.text(line.text, 62, y, line.tone === 'normal' ? 14 : 15, color, line.tone === 'ok' ? 600 : 400);
      if (index === all.length - 1 && !state.postCanBoot) {
        const cursor = this.blink % 1 < 0.55 ? '█' : ' ';
        this.text(cursor, 64 + this.ctx.measureText(line.text).width, y, 14, color);
      }
    });
    this.text(`LED ${state.postLed ?? '—'}`, 720, 200, 18, state.postLed ? RED : GREEN, 600);
    const leds = ['CPU', 'DRAM', 'VGA', 'BOOT'];
    leds.forEach((led, index) => {
      const y = 240 + index * 30;
      const active = state.postLed === led;
      this.ctx.fillStyle = active ? RED : 'rgba(255,179,71,0.15)';
      this.ctx.fillRect(720, y - 12, 10, 10);
      this.text(led, 742, y - 2, 13, active ? RED : AMBER_DIM, active ? 600 : 400);
    });
    if (state.postFault) {
      this.text(state.postFault, 720, 388, 14, RED, 500);
    }
    if (state.postCanBoot) {
      this.text('POST OK · 0x00', 720, 430, 15, GREEN, 600);
      this.text('HANDOFF AL SISTEMA', 720, 454, 13, GREEN);
    } else if (fault) {
      this.text('PULSA EL BOTÓN FÍSICO', 720, 430, 13, AMBER);
      this.text('DE LA CAJA PARA REPETIR', 720, 450, 13, AMBER);
    }
    this.text('EL SISTEMA ARRANCARÁ SOLO CUANDO EL MONTAJE SEA VÁLIDO', 40, 578, 12, AMBER_DIM);
  }

  private drawOs(state: MonitorState): void {
    this.text('SISTEMA OPERATIVO', 40, 108, 24, AMBER, 500, 'left', LABEL, false);
    this.line(40, 122, W - 40, 122);
    this.panel(40, 148, 500, 300, 'INVENTARIO');
    const items = state.checklist.slice(0, 8);
    items.forEach((item, index) => {
      const y = 188 + index * 30;
      this.text(item.done ? 'OK' : '—', 62, y, 13, item.done ? GREEN : AMBER_DIM, 600);
      this.text(item.label, 106, y, 14, item.done ? 'rgba(231,223,204,0.9)' : 'rgba(231,223,204,0.44)');
    });
    this.panel(568, 148, 416, 300, 'TÉRMICA');
    const tempColor = state.thermalTemp > 95 ? RED : state.thermalTemp > 82 ? AMBER : GREEN;
    this.text(`${fmt(state.thermalTemp, 1)} °C`, 600, 236, 54, tempColor, 500, 'left', LABEL, false);
    this.text(`VENTILADOR CPU ${fmt(state.thermalRpm)} RPM`, 600, 270, 13, AMBER_DIM);
    this.text(state.thermalThrottled ? 'THROTTLE ACTIVO' : 'FRECUENCIA NOMINAL', 600, 296, 13, state.thermalThrottled ? RED : GREEN, 600);
    this.drawSparkline(600, 330, 340, 86, state.thermalSample, tempColor);
    this.text('POST OK · 3,3 s · UEFI v1.7.3', 600, 434, 11, AMBER_DIM);

    if (state.benchRunning) {
      this.button('bench', 40, 474, 320, 52, 'BENCHMARK EN CURSO…', false);
      this.text(`${Math.round(state.benchProgress * 100)} %`, 700, 508, 16, AMBER, 600, 'right');
    } else if (!state.powered) {
      this.button('bench', 40, 474, 320, 52, 'BENCHMARK (SISTEMA APAGADO)', false);
    } else {
      this.button('bench', 40, 474, 320, 52, 'EJECUTAR ESTRÉS / BENCHMARK', true);
    }

    if (state.benchScore > 0) {
      this.panel(392, 474, 592, 92);
      this.text(`${state.benchScore}`, 420, 522, 44, state.benchPassed ? GREEN : RED, 600, 'left', LABEL, false);
      this.text('PTS', 550, 520, 14, AMBER_DIM);
      this.text(`TEMP MÁX ${fmt(state.benchMaxTemp, 1)} °C`, 620, 506, 13, AMBER_DIM);
      this.text(state.benchOrderMet ? 'CUMPLE LA ORDEN' : 'NO CUMPLE LA ORDEN', 620, 528, 13, state.benchOrderMet ? GREEN : RED, 600);
      if (state.benchOrderMet && !state.delivered) {
        this.button('deliver', 800, 486, 160, 44, 'ENTREGAR EQUIPO', true, 'good');
      }
    }
    if (state.delivered) {
      this.text(`ORDEN COMPLETADA · +${state.payout} CR`, W - 40, 570, 16, GREEN, 600, 'right');
    }
    this.text(state.lastMessage, 40, 584, 12, AMBER_DIM);
  }

  private drawStress(state: MonitorState): void {
    this.text('BENCHMARK · CARGA SOSTENIDA', 40, 108, 22, AMBER, 500, 'left', LABEL, false);
    this.line(40, 122, W - 40, 122);
    this.text(`${Math.round(state.benchProgress * 100)} %`, 40, 220, 64, AMBER, 500, 'left', LABEL, false);
    this.ctx.strokeStyle = 'rgba(255,179,71,0.36)';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(40, 246, 640, 16);
    this.ctx.fillStyle = AMBER;
    this.ctx.fillRect(42, 248, 636 * Math.min(1, state.benchProgress), 12);
    const tempColor = state.thermalTemp > 95 ? RED : state.thermalTemp > 82 ? AMBER : GREEN;
    this.text(`${fmt(state.thermalTemp, 1)} °C`, 720, 224, 50, tempColor, 500, 'left', LABEL, false);
    this.text(`${fmt(state.thermalRpm)} RPM`, 720, 252, 14, AMBER_DIM);
    this.text(state.thermalThrottled ? 'THROTTLE' : 'ESTABLE', 720, 280, 14, state.thermalThrottled ? RED : GREEN, 600);
    this.panel(40, 300, 944, 220, 'TEMPERATURA · 10 S');
    this.drawSparkline(64, 330, 896, 164, state.thermalSample, tempColor);
    this.text('NO TOQUES NADA. EL ESTRÉS MIDE ESTABILIDAD TÉRMICA.', 40, 560, 12, AMBER_DIM);
    this.text(state.lastMessage, 40, 584, 12, AMBER_DIM);
  }


  private drawSettings(state: MonitorState): void {
    this.text('AJUSTES DE TALLER', 40, 110, 28, AMBER, 500, 'left', LABEL, false);
    this.text('Cambios inmediatos sobre hardware real. Se guardan contigo.', 40, 136, 13, AMBER_DIM);
    this.line(40, 154, W - 40, 154);
    this.panel(40, 172, 604, 158, 'GRÁFICA');
    this.text('CALIDAD', 64, 208, 13, AMBER_DIM);
    this.button('settings:quality', 272, 188, 228, 44, `CALIDAD: ${state.qualityPreset.toUpperCase()}`);
    this.text('LOW: 0,85 DPR · SIN BLOOM · SIN SSAO', 64, 256, 12, AMBER_DIM);
    this.button('settings:contrast-minus', 272, 238, 46, 34, '−');
    this.button('settings:contrast-plus', 326, 238, 46, 34, '+');
    this.text(`CONTRASTE ${state.contrast.toFixed(2)}`, 64, 306, 14, GREEN, 500);
    this.text('BRILLO PANTALLA:', 518, 216, 10, AMBER_DIM);
    this.button('settings:screen-minus', 518, 244, 60, 34, '− PANTALLA');
    this.button('settings:screen-plus', 584, 244, 60, 34, '+');
    this.panel(40, 354, 604, 146, 'EXPOSICIÓN Y CONTROL');
    this.text(`PANTALLA: ${(state.screenBrightness * 100).toFixed(0)} %`, 64, 390, 15, GREEN);
    this.text(`SENSIBILIDAD: ${state.sensitivity.toFixed(1)}×`, 64, 420, 14, AMBER);
    this.button('settings:sensitivity-minus', 264, 398, 42, 32, '−');
    this.button('settings:sensitivity-plus', 312, 398, 42, 32, '+');
    this.button('settings:invert', 368, 398, 244, 32, state.invertY ? 'INVERTIR Y: SÍ' : 'INVERTIR Y: NO');
    this.button('settings:room', 40, 468, 310, 44, state.roomLight ? 'LUZ DEL TALLER: SÍ' : 'LUZ DEL TALLER: NO', true, state.roomLight ? 'good' : 'normal');
    this.text(
      state.controllerConnected ? 'MANDO: PS4 / STANDARD · LISTO' : 'MANDO: SIN CONEXIÓN',
      372,
      490,
      14,
      state.controllerConnected ? GREEN : AMBER_DIM,
      500,
    );
    this.text('CONTROL PS4: X USAR · CUADRADO ATORNILLAR · TRIÁNGULO ROTAR', 40, 532, 12, AMBER_DIM);
    this.text('CÍRCULO VOLVER · R3 LUZ DEL TALLER · OPTIONS AJUSTES', 40, 554, 12, AMBER_DIM);
  }

  private drawSparkline(
    x: number,
    y: number,
    w: number,
    h: number,
    samples: number[],
    color: string,
  ): void {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(255,179,71,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const yy = y + (i / 4) * h;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + w, yy);
      ctx.stroke();
    }
    if (samples.length < 2) {
      this.text('SIN MUESTRAS', x + w / 2, y + h / 2, 12, AMBER_DIM, 400, 'center');
      return;
    }
    const min = 20;
    const max = 110;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    samples.forEach((value, index) => {
      const px = x + (index / (samples.length - 1)) * w;
      const py = y + h - ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * h;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    this.text('20 °C', x, y + h + 16, 10, AMBER_DIM);
    this.text('110 °C', x + w, y + h + 16, 10, AMBER_DIM, 400, 'right');
  }

  private overlay(): void {
    const ctx = this.ctx;
    if (this.scanPattern) {
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = this.scanPattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.drawImage(this.noise, 0, 0, W, H);
    ctx.restore();
    // Reflejo del cristal.
    const glare = ctx.createLinearGradient(0, 0, W, H);
    glare.addColorStop(0, 'rgba(200, 220, 255, 0.035)');
    glare.addColorStop(0.35, 'rgba(200, 220, 255, 0)');
    glare.addColorStop(0.65, 'rgba(200, 220, 255, 0.02)');
    glare.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,179,71,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    if (this.focused) {
      const hovered = this.hotspotAt(this.cursorX, this.cursorY);
      const target = this.hotspots.find((spot) => spot.action === hovered);
      if (target) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,179,71,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(target.x - 3, target.y - 3, target.w + 6, target.h + 6);
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = AMBER;
      ctx.strokeStyle = '#100d09';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.cursorX, this.cursorY);
      ctx.lineTo(this.cursorX + 12, this.cursorY + 4);
      ctx.lineTo(this.cursorX + 5, this.cursorY + 7);
      ctx.lineTo(this.cursorX + 3, this.cursorY + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    this.texture.needsUpdate = true;
  }
}
