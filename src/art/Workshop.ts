import * as THREE from 'three';
import { LAYOUT, BENCH_TOP, ASSEMBLY_BENCH } from '../config/layout';
import { CSS } from '../config/palette';
import type { MaterialLibrary } from './Materials';
import { labelTexture, makeTexture } from './Materials';
import {
  box,
  mergeStaticChildren,
  cylinder,
  labelPlane,
  mesh,
  plane,
  roundedBox,
  screw,
  torus,
} from './Kit';

export interface WorkshopObjects {
  readonly root: THREE.Group;
  readonly screenMaterial: THREE.MeshBasicMaterial;
  readonly screenMesh: THREE.Mesh;
  readonly clipboardPaper: THREE.Mesh;
  readonly clipboardGroup: THREE.Group;
  readonly physicsProps: readonly PhysicsProp[];
  readonly lampBulb: THREE.Mesh;
}

export interface PhysicsProp {
  readonly mesh: THREE.Object3D;
  readonly halfExtents: THREE.Vector3;
  readonly shape: 'box' | 'ball';
}

function rodBetween(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geo = new THREE.CylinderGeometry(radius, radius, length, 12);
  const rod = mesh(geo, material);
  rod.position.copy(start).add(end).multiplyScalar(0.5);
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return rod;
}

function keyboardLegendTexture(): THREE.CanvasTexture {
  return makeTexture(1024, 384, (ctx) => {
    ctx.clearRect(0, 0, 1024, 384);
    const rows: Array<Array<{ key: string; hot?: boolean }>> = [
      ['ESC', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'DEL'].map((key) => ({ key, hot: ['ESC', 'F1', 'F3'].includes(key) })),
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '"', 'BACK', 'HOME'].map((key) => ({ key })),
      ['TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'].map((key) => ({ key })),
      ['CAPS', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', '\'', 'END', 'ENTER'].map((key) => ({ key })),
      ['SHIFT', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'CTRL', 'AUX', '↑'].map((key) => ({ key })),
      ['CTRL', 'WIN', 'ALT', '', 'SPACE', 'FN'].map((key) => ({ key })),
    ];
    for (let row = 0; row < rows.length; row += 1) {
      const entries = rows[row];
      if (!entries) continue;
      for (let col = 0; col < entries.length; col += 1) {
        const entry = entries[col];
        if (!entry) continue;
        ctx.font = `${entry.hot ? 600 : 400} ${entry.key.length > 2 ? 12 : 15}px ui-monospace, Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = entry.hot ? '#ffb26b' : '#ede8d5';
        ctx.fillText(entry.key, 42 + col * 69, 48 + row * 60);
      }
    }
  });
}

function windowTexture(): THREE.CanvasTexture {
  return makeTexture(768, 512, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#111b2d');
    sky.addColorStop(0.55, '#2b3f5c');
    sky.addColorStop(0.82, '#6b6f78');
    sky.addColorStop(1, '#171a1f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 768, 512);
    // Luna sucia.
    ctx.fillStyle = 'rgba(214, 224, 238, 0.72)';
    ctx.beginPath();
    ctx.arc(604, 92, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 40, 55, 0.55)';
    ctx.beginPath();
    ctx.arc(586, 78, 9, 0, Math.PI * 2);
    ctx.fill();
    // Edificios y ventanas encendidas.
    let x = -20;
    while (x < 780) {
      const w = 40 + ((((x * 13) % 70) + 70) % 70);
      const h = 90 + ((x * 7) % 180);
      ctx.fillStyle = '#101419';
      ctx.fillRect(x, 400 - h, w, h + 120);
      for (let wy = 400 - h + 14; wy < 400; wy += 20) {
        for (let wx = x + 8; wx < x + w - 8; wx += 16) {
          const lit = (wx * wy) % 11 < 4;
          ctx.fillStyle = lit ? 'rgba(255, 196, 118, 0.75)' : 'rgba(28, 38, 52, 0.8)';
          ctx.fillRect(wx, wy, 6, 8);
        }
      }
      x += w + 10;
    }
    // Reflejo y suciedad del cristal.
    ctx.fillStyle = 'rgba(157, 185, 230, 0.055)';
    ctx.fillRect(0, 0, 768, 512);
    for (let i = 0; i < 80; i += 1) {
      ctx.fillStyle = `rgba(200, 220, 255, ${0.02 + (i % 5) * 0.012})`;
      ctx.fillRect((i * 97) % 768, (i * 61) % 512, 1 + (i % 3), 2 + (i % 7));
    }
  });
}

function pegboardTexture(): THREE.CanvasTexture {
  return makeTexture(768, 512, (ctx) => {
    ctx.fillStyle = '#35383a';
    ctx.fillRect(0, 0, 768, 512);
    ctx.fillStyle = '#1b1d1f';
    const step = 36;
    for (let x = 18; x < 768; x += step) {
      for (let y = 18; y < 512; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, (i * 41) % 512);
      ctx.lineTo(768, (i * 41 + 5) % 512);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(231, 223, 204, 0.24)';
    ctx.font = '600 18px "Arial Narrow", sans-serif';
    ctx.fillText('HERRAMIENTA · NO PRESTAR', 40, 480);
  });
}

function trayTexture(): THREE.CanvasTexture {
  return makeTexture(1024, 768, (ctx) => {
    ctx.fillStyle = '#1c1f23';
    ctx.fillRect(0, 0, 1024, 768);
    // Textura de espuma.
    for (let i = 0; i < 9000; i += 1) {
      const v = 24 + Math.floor((i * 37) % 16);
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.5)`;
      ctx.fillRect((i * 137) % 1024, (i * 83) % 768, 1, 1);
    }
    ctx.strokeStyle = 'rgba(231,223,204,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 1000, 744);
    ctx.font = '700 30px "Arial Narrow", "Liberation Sans Narrow", sans-serif';
    ctx.fillStyle = CSS.tungsten;
    ctx.fillText('BANDEJA DE MONTAJE · ORDEN A-114', 34, 48);
    ctx.font = '18px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(231,223,204,0.55)';
    ctx.fillText('NO MEZCLAR CON PIEZAS DE OTROS PEDIDOS', 34, 76);

    const slot = (x: number, y: number, w: number, h: number, title: string, sub: string) => {
      ctx.strokeStyle = 'rgba(231,223,204,0.26)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255,178,107,0.08)';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = CSS.paper;
      ctx.font = '700 22px "Arial Narrow", "Liberation Sans Narrow", sans-serif';
      ctx.fillText(title, x + 10, y + h - 34);
      ctx.font = '15px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(231,223,204,0.6)';
      ctx.fillText(sub, x + 10, y + h - 13);
    };
    slot(40, 108, 330, 290, 'PLACA BASE', 'ATX · AM5');
    slot(392, 108, 380, 130, 'GPU', '304 mm · 8-PIN');
    slot(40, 424, 200, 200, 'DISIPADOR', '240 · AM5');
    slot(266, 424, 210, 150, 'FUENTE', '650 W · MODULAR');
    slot(500, 270, 120, 330, 'RAM ×2', 'DDR5 16 GB');
    slot(650, 270, 160, 210, 'CABLES', '24 / EPS / PCIE');
    slot(650, 508, 160, 130, 'M.2 / CPU', '2280 · AM5');
    slot(838, 270, 150, 210, 'PASTA', 'MX-6');
    slot(838, 508, 150, 130, 'SSD', 'NVME 1 TB');
    ctx.strokeStyle = CSS.safety;
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 992, 736);
  });
}

function clipboardTexture(): THREE.CanvasTexture {
  return makeTexture(768, 1024, (ctx) => {
    ctx.fillStyle = '#e7dfcc';
    ctx.fillRect(0, 0, 768, 1024);
    // Fibra de papel.
    for (let i = 0; i < 5000; i += 1) {
      ctx.fillStyle = `rgba(80, 70, 50, ${0.015 + (i % 4) * 0.006})`;
      ctx.fillRect((i * 53) % 768, (i * 97) % 1024, 1, 1);
    }
    ctx.fillStyle = CSS.ink;
    ctx.font = '700 28px "Arial Narrow", "Liberation Sans Narrow", sans-serif';
    ctx.fillText('BENCHCRAFT · TALLER 03', 54, 90);
    ctx.strokeStyle = CSS.ink;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(54, 112);
    ctx.lineTo(714, 112);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = '700 62px "Arial Narrow", "Liberation Sans Narrow", sans-serif';
    ctx.fillText('ORDEN #A-114', 54, 188);
    ctx.font = '22px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(11,13,15,0.7)';
    ctx.fillText('CLIENTE: ESTUDIO BRAULIO VIDAL', 54, 232);
    ctx.fillText('ENTREGA: HOY · 06:00', 54, 266);
    ctx.fillText('PRESUPUESTO: 460 CR', 54, 300);

    ctx.strokeStyle = CSS.safety;
    ctx.lineWidth = 4;
    ctx.strokeRect(54, 336, 660, 84);
    ctx.fillStyle = CSS.ink;
    ctx.font = '700 27px ui-monospace, Consolas, monospace';
    ctx.fillText('AM5 · 32 GB DDR5 · GPU 12 GB', 74, 376);
    ctx.fillText('NVME 1 TB · ≥ 4200 PTS', 74, 406);

    ctx.font = '700 24px ui-monospace, Consolas, monospace';
    ctx.fillText('CHECKLIST FÍSICA', 54, 474);
    const items = [
      'PANEL LATERAL ATORNILLADO (2)',
      'PLACA BASE ATORNILLADA (4)',
      'CPU + PASTA + DISIPADOR (2)',
      'RAM A2 / B2 ASENTADA',
      'M.2 ATORNILLADO',
      'GPU EN PCIE + TORNILLO',
      'FUENTE ATORNILLADA (4)',
      '24-PIN · EPS · PCIE CONECTADOS',
      'POST OK + BENCHMARK ≥ 4200',
    ];
    ctx.font = '21px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(11,13,15,0.82)';
    items.forEach((item, index) => {
      const y = 512 + index * 38;
      ctx.strokeStyle = 'rgba(11,13,15,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(54, y - 18, 20, 20);
      ctx.fillText(item, 90, y);
    });

    ctx.save();
    ctx.translate(54, 914);
    ctx.rotate(-0.03);
    ctx.fillStyle = 'rgba(198, 63, 42, 0.8)';
    ctx.font = '700 30px "Arial Narrow", sans-serif';
    ctx.fillText('NO SUBESTIMAR EL CIERRE DEL PANEL', 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(11,13,15,0.5)';
    ctx.font = '18px ui-monospace, Consolas, monospace';
    ctx.fillText('Recibido por: ______________________', 54, 980);
  });
}

function antiStaticMatTexture(): THREE.CanvasTexture {
  return makeTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#1d2a2b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(120, 190, 180, 0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(231,223,204,0.3)';
    ctx.font = '14px ui-monospace, Consolas, monospace';
    ctx.fillText('ANTI-STATIC · CONNECT GROUND', 18, 492);
  });
}

export class Workshop {
  readonly root = new THREE.Group();
  readonly screenMaterial: THREE.MeshBasicMaterial;
  readonly screenMesh: THREE.Mesh;
  clipboardPaper!: THREE.Mesh;
  lightSwitchRocker!: THREE.Mesh;
  private lightSwitchIndicator!: THREE.Mesh;
  readonly clipboardGroup = new THREE.Group();
  readonly physicsProps: PhysicsProp[] = [];
  lampBulb!: THREE.Mesh;

  private readonly materials: MaterialLibrary;

  constructor(materials: MaterialLibrary) {
    this.materials = materials;
    this.root.name = 'workshop';
    this.buildRoom();
    this.buildBench();
    this.buildAssemblyBench();
    const monitor = this.buildMonitor();
    this.screenMaterial = monitor.material;
    this.screenMesh = monitor.mesh;
    this.buildKeyboardAndMouse();
    this.buildClipboard();
    this.buildLamp();
    this.buildShelfAndPegboard();
    this.buildTray();
    this.buildProps();
    this.buildLightSwitch();
    this.lampBulb = this.buildWindowAndLights();
  }

  private buildRoom(): void {
    const m = this.materials;
    const { width, depth, height, minZ } = LAYOUT.room;
    const floor = plane(width, depth, m.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (minZ + LAYOUT.room.maxZ) / 2);
    this.root.add(floor);
    // Paredes.
    const back = plane(width, height, m.wall, [0, height / 2, minZ]);
    this.root.add(back);
    const left = plane(depth, height, m.wall, [-width / 2, height / 2, minZ + depth / 2]);
    left.rotation.y = Math.PI / 2;
    this.root.add(left);
    const right = plane(depth, height, m.wall, [width / 2, height / 2, minZ + depth / 2]);
    right.rotation.y = -Math.PI / 2;
    this.root.add(right);
    const front = plane(width, height, m.wall, [0, height / 2, LAYOUT.room.maxZ]);
    front.rotation.y = Math.PI;
    this.root.add(front);
    // Techo oscuro.
    const ceiling = plane(width, depth, m.blackPlastic, [0, height, minZ + depth / 2]);
    ceiling.rotation.x = Math.PI / 2;
    this.root.add(ceiling);
    // Zócalos.
    this.root.add(box(width, 0.1, 0.02, m.steelDark, [0, 0.05, minZ + 0.01]));
    this.root.add(box(0.02, 0.1, depth, m.steelDark, [-width / 2 + 0.01, 0.05, minZ + depth / 2]));
    this.root.add(box(0.02, 0.1, depth, m.steelDark, [width / 2 - 0.01, 0.05, minZ + depth / 2]));
    // Mat antiestático bajo el banco.
    const mat = plane(2.2, 1.1, new THREE.MeshStandardMaterial({ map: antiStaticMatTexture(), roughness: 0.92 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0.4, 0.002, -1.7);
    this.root.add(mat);
    // Manchas y cajas en el suelo.
    for (const [x, z, w, d, rot] of [
      [-2.3, -1.2, 0.5, 0.4, 0.2],
      [2.4, -0.4, 0.42, 0.34, -0.3],
      [1.9, 1.9, 0.6, 0.5, 0.05],
    ] as const) {
      const cardboard = box(w, 0.008, d, m.cardboard, [x, 0.004, z]);
      cardboard.rotation.y = rot;
      this.root.add(cardboard);
    }
  }


  private buildAssemblyBench(): void {
    const m = this.materials;
    const { center, width, depth } = ASSEMBLY_BENCH;
    const group = new THREE.Group();
    this.root.add(group);
    group.add(roundedBox(width, 0.062, depth, m.wood, 0.014, [center.x, center.y + 0.03, center.z]));
    // Marco de acero de la bancada y faldón frontal.
    for (const x of [center.x - width / 2 + 0.13, center.x + width / 2 - 0.13]) {
      for (const z of [center.z - depth / 2 + 0.1, center.z + depth / 2 - 0.1]) {
        group.add(box(0.055, 0.74, 0.055, m.steelDark, [x, 0.38, z]));
      }
    }
    group.add(box(width - 0.04, 0.085, 0.022, m.steelDark, [center.x, center.y - 0.02, center.z + depth / 2 - 0.013]));
    group.add(box(width - 0.22, 0.028, 0.084, m.steelDark, [center.x, 0.18, center.z - 0.02]));
    // Cajón izquierdo con tirador y separadores marcados.
    group.add(roundedBox(0.43, 0.2, 0.7, m.steelDark, 0.008, [1.83, 0.64, -1.06]));
    group.add(box(0.12, 0.012, 0.018, m.steel, [1.83, 0.636, -0.715]));
    // Rótulo legible del trabajo, no una marca HTML flotante.
    const sign = labelTexture('BANCO B · ARMADO', ['PIEZAS / REPARACIÓN', 'ANTESTÁTICA · ESD'], {
      background: '#20272d',
      ink: '#e7dfcc',
      accent: '#ff6a2b',
    });
    const label = labelPlane(0.5, 0.115, sign);
    label.position.set(2.42, 0.66, -0.546);
    group.add(label);
    // Pequeño estante de herramienta y paños de trabajo en la esquina.
    group.add(roundedBox(0.19, 0.075, 0.35, m.blackPlastic, 0.009, [3.0, 0.85, -1.15]));
    const endLabel = labelTexture('B / 02', ['BANCO ESD'], {
      background: '#1c2329',
      ink: '#a9c4d8',
      accent: '#ffb26b',
    });
    const corner = labelPlane(0.115, 0.055, endLabel);
    corner.rotation.x = -Math.PI / 2;
    corner.position.set(2.975, 0.892, -1.15);
    group.add(corner);
    mergeStaticChildren(group);
  }

  private buildBench(): void {
    const m = this.materials;
    const { width, depth, height, center } = LAYOUT.bench;
    const top = new THREE.MeshStandardMaterial({
      color: 0x6e4f35,
      roughness: 0.62,
      metalness: 0.02,
      map: m.wood.map,
      bumpMap: m.wood.bumpMap,
      bumpScale: 0.03,
    });
    this.root.add(roundedBox(width, height, depth, top, 0.012, [center.x, center.y + height / 2, center.z]));
    // Faldón frontal metálico.
    this.root.add(box(width - 0.06, 0.12, 0.02, m.steelDark, [center.x, center.y - 0.02, center.z + depth / 2 - 0.01]));
    for (let i = 0; i < 4; i += 1) {
      const x = -width / 2 + 0.18 + i * ((width - 0.36) / 3);
      this.root.add(box(0.06, 0.72, 0.06, m.steelDark, [x, 0.37, center.z - 0.32]));
      this.root.add(box(0.06, 0.72, 0.06, m.steelDark, [x, 0.37, center.z + 0.32]));
    }
    // Estante inferior con cajas.
    this.root.add(box(width - 0.2, 0.03, 0.5, m.steelDark, [0, 0.22, center.z - 0.1]));
    for (let i = 0; i < 3; i += 1) {
      this.root.add(box(0.26, 0.18, 0.2, m.cardboard, [-1.1 + i * 0.4, 0.32, -2.28]));
      this.root.add(box(0.26, 0.04, 0.2, m.paper, [-1.1 + i * 0.4, 0.4, -2.28]));
    }
    // Regleta atornillada al faldón.
    const power = roundedBox(0.28, 0.045, 0.06, m.paper, 0.004, [0.9, 0.66, -1.89]);
    this.root.add(power);
    for (let i = 0; i < 4; i += 1) {
      this.root.add(box(0.03, 0.012, 0.004, m.blackPlastic, [0.81 + i * 0.055, 0.66, -1.918]));
    }
    const led = box(0.01, 0.005, 0.002, m.ledAmber, [1.02, 0.676, -1.918]);
    led.layers.enable(1);
    this.root.add(led);
    // Cable de la regleta al suelo.
    this.root.add(rodBetween(new THREE.Vector3(1.05, 0.65, -1.9), new THREE.Vector3(1.1, 0.02, -1.4), 0.006, m.rubber));
  }

  private buildMonitor(): { material: THREE.MeshBasicMaterial; mesh: THREE.Mesh } {
    const m = this.materials;
    const group = new THREE.Group();
    group.position.copy(LAYOUT.monitor.position);
    this.root.add(group);
    const width = LAYOUT.monitor.screenWidth;
    const height = LAYOUT.monitor.screenHeight;
    // Marco con bisel fino, trasera abombada y peana.
    group.add(roundedBox(width + 0.024, height + 0.026, 0.026, m.screenBezel, 0.006));
    const screenTexture = makeTexture(1024, 640, (ctx) => {
      ctx.fillStyle = '#0f0c08';
      ctx.fillRect(0, 0, 1024, 640);
      ctx.fillStyle = '#ffb347';
      ctx.font = '22px ui-monospace, Consolas, monospace';
      ctx.fillText('NORDA BIOS — INICIALIZANDO', 42, 60);
    });
    const material = new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    screen.position.z = 0.014;
    screen.layers.enable(1);
    group.add(screen);
    // LED y botones.
    const led = box(0.006, 0.003, 0.003, m.ledAmber, [width / 2 + 0.004, -height / 2 - 0.006, 0.014]);
    led.layers.enable(1);
    group.add(led);
    group.add(box(0.09, 0.008, 0.014, m.blackPlastic, [0, -height / 2 - 0.006, 0.012]));
    // Peana articulada.
    group.add(box(0.05, 0.2, 0.055, m.screenBezel, [0, -height / 2 - 0.11, -0.03]));
    group.add(roundedBox(0.28, 0.012, 0.2, m.screenBezel, 0.006, [0, -height / 2 - 0.21, 0.02]));
    // Marca.
    const badge = labelPlane(
      0.06,
      0.012,
      labelTexture('NORDA', ['27 · QHD'], {
        background: '#17191c',
        ink: '#8d949c',
        accent: '#454b50',
      }),
    );
    badge.position.set(0, -height / 2 - 0.006, 0.0145);
    group.add(badge);
    // Bisel inferior y superior con tornillos.
    for (const x of [-width / 2 + 0.01, width / 2 - 0.01]) {
      const bolt = screw(m, { radius: 0.0016, length: 0.003 });
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, height / 2 + 0.008, 0.014);
      group.add(bolt);
    }
    const hb = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.08, height + 0.1, 0.12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hb.userData['interaction'] = 'use-monitor';
    hb.userData['hitbox'] = true;
    hb.position.z = 0.04;
    group.add(hb);
    return { material, mesh: screen };
  }

  private buildKeyboardAndMouse(): void {
    const m = this.materials;
    const keyboard = new THREE.Group();
    keyboard.position.set(-0.9, BENCH_TOP + 0.012, -2.02);
    keyboard.rotation.y = -0.04;
    keyboard.add(roundedBox(0.3, 0.018, 0.11, m.blackPlastic, 0.005, [0, 0.009, 0]));
    const keyGeometry = new THREE.BoxGeometry(0.016, 0.006, 0.016);
    const keys = new THREE.InstancedMesh(keyGeometry, m.blackPlasticGloss, 84);
    let index = 0;
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 14; col += 1) {
        if (row === 5 && (col === 4 || col === 5 || col === 8 || col === 9)) continue;
        const matrix = new THREE.Matrix4();
        matrix.setPosition(-0.132 + col * 0.0203, 0.021, -0.039 + row * 0.0158);
        keys.setMatrixAt(index, matrix);
        index += 1;
      }
    }
    keys.count = index;
    keys.instanceMatrix.needsUpdate = true;
    keyboard.add(keys);
    const legends = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.11), new THREE.MeshBasicMaterial({ map: keyboardLegendTexture(), transparent: true, depthWrite: false, toneMapped: false }));
    legends.rotation.x = -Math.PI / 2;
    legends.position.y = 0.0244;
    keyboard.add(legends);
    this.root.add(keyboard);

    const mouse = new THREE.Group();
    mouse.position.set(-0.62, BENCH_TOP + 0.008, -2.03);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.blackPlasticGloss);
    shell.scale.set(1, 0.66, 1.6);
    mouse.add(shell);
    mouse.add(box(0.0015, 0.002, 0.03, m.steelDark, [0, 0.017, -0.004]));
    const cable = rodBetween(
      new THREE.Vector3(-0.62, BENCH_TOP + 0.01, -2.03),
      new THREE.Vector3(-0.6, BENCH_TOP + 0.004, -2.28),
      0.002,
      m.rubber,
    );
    this.root.add(mouse);
    this.root.add(cable);
    // Posavasos de tela.
    const pad = plane(0.4, 0.28, new THREE.MeshStandardMaterial({ color: 0x121619, roughness: 0.96 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(-0.76, BENCH_TOP + 0.002, -2.03);
    this.root.add(pad);
  }

  private buildClipboard(): void {
    const m = this.materials;
    this.clipboardGroup.position.copy(LAYOUT.clipboard.position);
    this.clipboardGroup.rotation.y = 0.13;
    this.root.add(this.clipboardGroup);
    this.clipboardGroup.add(roundedBox(LAYOUT.clipboard.width, 0.008, LAYOUT.clipboard.height, m.cardboard, 0.006));
    const paperMaterial = new THREE.MeshStandardMaterial({
      map: clipboardTexture(),
      roughness: 0.88,
      metalness: 0,
    });
    this.clipboardPaper = new THREE.Mesh(
      new THREE.PlaneGeometry(LAYOUT.clipboard.width - 0.025, LAYOUT.clipboard.height - 0.02),
      paperMaterial,
    );
    this.clipboardPaper.rotation.x = -Math.PI / 2;
    this.clipboardPaper.position.y = 0.0045;
    this.clipboardGroup.add(this.clipboardPaper);
    // Clip metálico y pinza.
    const clip = roundedBox(0.09, 0.008, 0.045, m.steel, 0.004, [0, 0.008, -LAYOUT.clipboard.height / 2 + 0.03]);
    this.clipboardGroup.add(clip);
    this.clipboardGroup.add(box(0.03, 0.012, 0.06, m.steelDark, [0, 0.013, -LAYOUT.clipboard.height / 2 + 0.03]));
    // Lápiz.
    const pencil = cylinder(0.0035, 0.0035, 0.15, m.paper, 8);
    pencil.rotation.z = Math.PI / 2;
    pencil.rotation.y = 0.4;
    pencil.position.set(0.06, 0.012, 0.05);
    this.clipboardGroup.add(pencil);
    const hb = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.06, 0.4),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hb.userData['interaction'] = 'use-clipboard';
    hb.userData['hitbox'] = true;
    hb.position.y = 0.035;
    this.clipboardGroup.add(hb);
  }

  private buildLamp(): void {
    const m = this.materials;
    const { base, joint, head, target } = LAYOUT.lamp;
    const group = new THREE.Group();
    group.add(roundedBox(0.12, 0.025, 0.12, m.steelDark, 0.01, [base.x, base.y, base.z]));
    group.add(cylinder(0.012, 0.014, 0.02, m.steel, 16, [base.x, base.y + 0.02, base.z]));
    group.add(rodBetween(base.clone().setY(base.y + 0.03), joint, 0.0085, m.steelDark));
    group.add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), m.aluminiumDark));
    const ball = group.children[group.children.length - 1];
    if (ball) ball.position.copy(joint);
    group.add(rodBetween(joint, head, 0.008, m.steelDark));
    const ball2 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), m.aluminiumDark);
    ball2.position.copy(head);
    group.add(ball2);
    // Pantalla cónica orientada al objetivo.
    const shadeDir = new THREE.Vector3().subVectors(target, head).normalize();
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.11, 28, 1, true), m.aluminiumDark);
    shade.material = new THREE.MeshStandardMaterial({
      color: 0x8d949c,
      roughness: 0.42,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    shade.position.copy(head).add(shadeDir.clone().multiplyScalar(0.05));
    shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), shadeDir);
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshStandardMaterial({
      color: 0xffd6a0,
      emissive: 0xffb26b,
      emissiveIntensity: 3.2,
      roughness: 0.4,
    }));
    bulb.position.copy(head).add(shadeDir.clone().multiplyScalar(0.07));
    bulb.layers.enable(1);
    this.lampBulb = bulb;
    group.add(bulb);
    // Cable colgando del brazo.
    group.add(rodBetween(joint, new THREE.Vector3(joint.x + 0.04, base.y, joint.z + 0.02), 0.003, m.rubber));
    this.root.add(group);
  }

  private buildShelfAndPegboard(): void {
    const m = this.materials;
    // Estantería en la pared trasera.
    for (let i = 0; i < 2; i += 1) {
      const y = 1.7 + i * 0.42;
      this.root.add(box(1.8, 0.03, 0.28, m.steel, [-1.95, y, -2.66]));
      this.root.add(box(0.03, 0.3, 0.26, m.steelDark, [-2.8, y + 0.13, -2.66]));
      this.root.add(box(0.03, 0.3, 0.26, m.steelDark, [-1.1, y + 0.13, -2.66]));
    }
    for (let i = 0; i < 5; i += 1) {
      const bin = box(0.22, 0.14, 0.2, i % 2 === 0 ? m.paper : m.blackPlastic, [-2.7 + i * 0.32, 1.78, -2.62]);
      this.root.add(bin);
      const label = labelPlane(
        0.16,
        0.04,
        labelTexture(['SSD', 'RAM', 'FAN', 'CABLE', 'PSU'][i] ?? 'PART', [`BIN ${i + 1}`], {
          background: '#d9d2c1',
          ink: '#1b1e22',
          accent: '#ff6a2b',
        }),
      );
      label.position.set(-2.7 + i * 0.32, 1.78, -2.515);
      this.root.add(label);
    }
    // Cajas y botes.
    this.root.add(roundedBox(0.3, 0.18, 0.24, m.cardboard, 0.005, [-2.45, 2.02, -2.64]));
    this.root.add(roundedBox(0.2, 0.12, 0.2, m.cardboard, 0.004, [-1.5, 1.98, -2.64]));
    const jar = cylinder(0.035, 0.035, 0.14, new THREE.MeshPhysicalMaterial({
      color: 0xbfd4cf,
      roughness: 0.1,
      transmission: 0.7,
      thickness: 0.01,
      transparent: true,
      opacity: 0.6,
    }), 20, [-1.22, 1.86, -2.58]);
    this.root.add(jar);
    for (let i = 0; i < 6; i += 1) {
      this.root.add(cylinder(0.002, 0.002, 0.02, m.steel, 6, [-1.24 + (i % 3) * 0.015, 1.81 + Math.floor(i / 3) * 0.012, -2.57]));
    }
    // Pegboard con herramientas.
    const pegMaterial = new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: 0.9 });
    const peg = plane(1.8, 1.1, pegMaterial, [2.15, 1.72, -2.785]);
    peg.rotation.y = 0;
    this.root.add(peg);
    // Herramientas colgadas: destornilladores, llaves y alicates.
    for (let i = 0; i < 5; i += 1) {
      const x = 1.45 + i * 0.16;
      const handle = cylinder(0.012, 0.012, 0.09, i % 2 === 0 ? m.redAccent : m.blackPlastic, 10, [x, 2.02, -2.77]);
      this.root.add(handle);
      const shaft = cylinder(0.0022, 0.0022, 0.17, m.steel, 8, [x, 1.88, -2.77]);
      this.root.add(shaft);
      this.root.add(box(0.045, 0.01, 0.01, m.steelDark, [x, 2.05, -2.75]));
    }
    const wrench = new THREE.Group();
    wrench.position.set(2.35, 1.55, -2.77);
    wrench.add(box(0.012, 0.2, 0.006, m.steel));
    for (const y of [0.1, -0.1]) {
      const jaw = torus(0.02, 0.004, m.steel, 8, 24);
      jaw.position.y = y;
      wrench.add(jaw);
    }
    wrench.rotation.z = 0.25;
    this.root.add(wrench);
    const pliers = new THREE.Group();
    pliers.position.set(2.02, 1.55, -2.77);
    pliers.add(box(0.006, 0.17, 0.008, m.redAccent, [0.01, 0, 0]));
    pliers.add(box(0.006, 0.17, 0.008, m.redAccent, [-0.01, 0, 0]));
    pliers.rotation.z = -0.2;
    this.root.add(pliers);

    // Póster y notas.
    const poster = labelTexture('NO DEVUELVAS', ['EL PANEL ABIERTO|FRÁGIL · ESTÁTICA|TURNO NOCHE'], {
      background: '#d5ccba',
      ink: '#181a1c',
      accent: '#c63f2a',
      border: true,
    });
    const posterPlane = plane(0.42, 0.6, new THREE.MeshStandardMaterial({ map: poster, roughness: 0.9 }), [-2.55, 1.5, -2.786]);
    posterPlane.rotation.z = 0.02;
    this.root.add(posterPlane);
    const note = labelPlane(
      0.24,
      0.16,
      labelTexture('RECADO', ['La GPU del pedido|está en la bandeja.', 'No la cambies sin|avisar al cliente.'], {
        background: '#d8d2c2',
        ink: '#1b1e22',
        accent: '#ff6a2b',
      }),
    );
    note.position.set(1.6, 1.42, -2.78);
    note.rotation.z = -0.04;
    this.root.add(note);
    // Reloj de pared.
    const clock = new THREE.Group();
    clock.position.set(0.4, 2.32, -2.79);
    clock.add(cylinder(0.14, 0.14, 0.025, m.blackPlasticGloss, 40));
    clock.rotation.x = Math.PI / 2;
    this.root.add(clock);
    const face = labelPlane(
      0.23,
      0.23,
      labelTexture('02:47', ['TALLER 03'], {
        background: '#17191b',
        ink: '#e7dfcc',
        accent: '#ff6a2b',
      }),
    );
    face.position.set(0.4, 2.32, -2.775);
    this.root.add(face);
  }

  private buildTray(): void {
    const m = this.materials;
    const { position, width, height } = LAYOUT.tray;
    const trayMat = new THREE.MeshStandardMaterial({ map: trayTexture(), roughness: 0.96, metalness: 0 });
    const base = roundedBox(width, 0.012, height, m.foam, 0.006, [position.x, position.y - 0.004, position.z]);
    this.root.add(base);
    const map = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.02, height - 0.02), trayMat);
    map.rotation.x = -Math.PI / 2;
    map.position.set(position.x, position.y + 0.0025, position.z);
    this.root.add(map);
    // Separadores de goma.
    for (let i = 0; i < 3; i += 1) {
      this.root.add(box(width - 0.03, 0.008, 0.008, m.rubber, [position.x, position.y + 0.006, position.z - 0.22 + i * 0.22]));
    }
    // Taza de tornillos.
    const cup = new THREE.Group();
    cup.position.set(1.72, BENCH_TOP, -0.58);
    cup.add(cylinder(0.04, 0.034, 0.05, m.cardboard, 24, [0, 0.025, 0]));
    for (let i = 0; i < 10; i += 1) {
      const bolt = screw(m, { radius: 0.0022, length: 0.006 });
      bolt.rotation.set((i * 1.3) % 3.14, 0, (i * 0.7) % 6.28);
      bolt.position.set(((i * 17) % 40) / 1000 - 0.02, 0.05 + (i % 3) * 0.004, ((i * 29) % 40) / 1000 - 0.02);
      cup.add(bolt);
    }
    this.root.add(cup);
  }

  private buildProps(): void {
    const m = this.materials;
    // Caja de entrega (aparece al comprar, se oculta al despejar).
    const boxGroup = new THREE.Group();
    boxGroup.name = 'delivery-box';
    this.root.add(boxGroup);
    // Cúpula de café frío.
    const mug = cylinder(0.04, 0.037, 0.085, m.paper, 24, [1.28, BENCH_TOP + 0.0425, -1.95]);
    this.root.add(mug);
    const coffee = new THREE.Mesh(
      new THREE.CircleGeometry(0.034, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.2, metalness: 0.1 }),
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(1.28, BENCH_TOP + 0.083, -1.95);
    this.root.add(coffee);
    const handle = torus(0.028, 0.004, m.paper, 8, 20);
    handle.position.set(1.32, BENCH_TOP + 0.045, -1.95);
    handle.rotation.y = Math.PI / 2;
    this.root.add(handle);
    // Trapo.
    const rag = roundedBox(0.16, 0.008, 0.12, m.paper, 0.01, [1.2, BENCH_TOP + 0.003, -2.16]);
    rag.rotation.y = 0.3;
    this.root.add(rag);
    // Tornillos sueltos y caja pequeña con física decorativa.
    for (let i = 0; i < 4; i += 1) {
      const loose = screw(m, { radius: 0.003, length: 0.009 });
      loose.position.set(1.86 + i * 0.025, BENCH_TOP + 0.0045, -0.62 + (i % 2) * 0.03);
      loose.rotation.z = Math.PI / 2;
      loose.rotation.y = (i * 1.57) % 6.28;
      this.root.add(loose);
      this.physicsProps.push({ mesh: loose, halfExtents: new THREE.Vector3(0.003, 0.006, 0.003), shape: 'box' });
    }
    const smallBox = roundedBox(0.1, 0.08, 0.08, m.cardboard, 0.004, [2.75, BENCH_TOP + 0.04, -0.62]);
    smallBox.name = 'physics-box';
    this.root.add(smallBox);
    this.physicsProps.push({ mesh: smallBox, halfExtents: new THREE.Vector3(0.05, 0.04, 0.04), shape: 'box' });
    const ping = cylinder(0.006, 0.006, 0.006, m.steel, 12);
    ping.position.set(-0.9, BENCH_TOP + 0.003, -2.58);
    this.root.add(ping);
    this.physicsProps.push({ mesh: ping, halfExtents: new THREE.Vector3(0.006, 0.006, 0.006), shape: 'ball' });

    // Cables colgando de la pared.
    for (let i = 0; i < 3; i += 1) {
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(1.5 + i * 0.12, 2.7, -2.78),
            new THREE.Vector3(1.52 + i * 0.12, 2.4, -2.72),
            new THREE.Vector3(1.55 + i * 0.12, 2.1, -2.76),
            new THREE.Vector3(1.6 + i * 0.12, 1.9 + i * 0.1, -2.7),
          ]),
          24,
          0.004,
          6,
        ),
        m.rubber,
      );
      this.root.add(cable);
    }

    // Bolsa antiestática arrugada.
    const bag = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 12),
      new THREE.MeshPhysicalMaterial({
        color: 0x9aa7ad,
        roughness: 0.24,
        metalness: 0.6,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
      }),
    );
    bag.scale.set(1.4, 0.12, 0.9);
    bag.position.set(1.35, BENCH_TOP + 0.02, -2.22);
    this.root.add(bag);
  }

  private buildWindowAndLights(): THREE.Mesh {
    const m = this.materials;
    const { center, width, height } = LAYOUT.window;
    const frameGroup = new THREE.Group();
    frameGroup.position.copy(center);
    frameGroup.rotation.y = Math.PI / 2;
    // Marco y parteluz.
    const glass = plane(width, height, new THREE.MeshBasicMaterial({ map: windowTexture(), toneMapped: false }), [0, 0, 0.002]);
    glass.layers.enable(1);
    frameGroup.add(glass);
    frameGroup.add(box(width + 0.1, 0.06, 0.07, m.steelDark, [0, height / 2 + 0.03, 0.02]));
    frameGroup.add(box(width + 0.1, 0.06, 0.07, m.steelDark, [0, -height / 2 - 0.03, 0.02]));
    frameGroup.add(box(0.06, height, 0.07, m.steelDark, [-width / 2 - 0.02, 0, 0.02]));
    frameGroup.add(box(0.06, height, 0.07, m.steelDark, [width / 2 + 0.02, 0, 0.02]));
    frameGroup.add(box(0.035, height, 0.04, m.steelDark, [0, 0, 0.03]));
    frameGroup.add(box(width, 0.035, 0.04, m.steelDark, [0, 0, 0.03]));
    // Polvo en el alféizar.
    frameGroup.add(box(width + 0.12, 0.04, 0.16, m.wood, [0, -height / 2 - 0.06, 0.06]));
    this.root.add(frameGroup);
    // Ventilador de suelo apagado (texto de taller).
    return this.lampBulb;
  }

  private buildLightSwitch(): void {
    const group = new THREE.Group();
    group.position.set(2.65, 1.26, -2.778);
    const base = roundedBox(0.12, 0.17, 0.026, this.materials.paper, 0.004, [0, 0, 0]);
    group.add(base);
    this.lightSwitchRocker = roundedBox(0.07, 0.09, 0.012, this.materials.blackPlasticGloss, 0.004, [0, 0, 0.018]);
    this.lightSwitchRocker.rotation.x = 0.24;
    group.add(this.lightSwitchRocker);
    this.lightSwitchIndicator = box(0.014, 0.022, 0.004, this.materials.ledCyan, [0.035, 0.052, 0.02]);
    this.lightSwitchIndicator.visible = false;
    this.lightSwitchIndicator.layers.enable(1);
    group.add(this.lightSwitchIndicator);
    const label = labelPlane(
      0.09,
      0.032,
      labelTexture('LUZ', ['TALLER'], {
        background: '#e7dfcc',
        ink: '#1b1e22',
        accent: '#ff6a2b',
      }),
    );
    label.position.set(-0.02, -0.045, 0.015);
    group.add(label);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.22, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    hb.userData['interaction'] = 'toggle-room-light';
    hb.userData['hitbox'] = true;
    hb.position.z = 0.045;
    group.add(hb);
    this.root.add(group);
  }

  setRoomLight(enabled: boolean): void {
    this.lightSwitchRocker.rotation.x = enabled ? -0.24 : 0.24;
    this.lightSwitchIndicator.visible = enabled;
  }

}
