import * as THREE from 'three';
import { mulberry32 } from './Rng';
import { CSS } from '../config/palette';

const LABEL_FONT = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace';
const STENCIL_FONT = '"Arial Narrow", "Liberation Sans Narrow", "DejaVu Sans Condensed", sans-serif';

function canvas(width: number, height: number): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  return { el, ctx };
}

export function makeTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
): THREE.CanvasTexture {
  const { el, ctx } = canvas(width, height);
  draw(ctx);
  const texture = new THREE.CanvasTexture(el);
  texture.colorSpace = colorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function woodTexture(): THREE.CanvasTexture {
  const random = mulberry32(0x51ab);
  return makeTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#6b4a31';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 170; i += 1) {
      const y = random() * 1024;
      const shade = 34 + random() * 26;
      ctx.strokeStyle = `rgba(${shade + 40}, ${shade + 12}, ${shade - 12}, ${0.06 + random() * 0.12})`;
      ctx.lineWidth = 1 + random() * 4;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      for (let x = -20; x < 1044; x += 60) {
        ctx.lineTo(x, y + Math.sin((x + i * 17) * 0.012) * (4 + random() * 10));
      }
      ctx.stroke();
    }
    for (let i = 0; i < 22; i += 1) {
      const x = random() * 1024;
      const y = random() * 1024;
      const r = 8 + random() * 34;
      const gradient = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
      gradient.addColorStop(0, 'rgba(30, 18, 10, 0.35)');
      gradient.addColorStop(1, 'rgba(30, 18, 10, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.34, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = `rgba(255, 225, 190, ${random() * 0.03})`;
      ctx.fillRect(random() * 1024, random() * 1024, 1, 1 + random() * 2);
    }
  });
}

function concreteTexture(): THREE.CanvasTexture {
  const random = mulberry32(0x7744);
  return makeTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#2c2b28';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 7000; i += 1) {
      const value = 26 + random() * 34;
      ctx.fillStyle = `rgb(${value}, ${value - 1}, ${value - 3})`;
      const size = random() < 0.92 ? 1 : 2 + random() * 3;
      ctx.fillRect(random() * 512, random() * 512, size, size);
    }
    ctx.strokeStyle = 'rgba(15, 15, 14, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(512, 124);
    ctx.moveTo(0, 382);
    ctx.lineTo(512, 388);
    ctx.stroke();
  });
}

function pcbTexture(black = false): THREE.CanvasTexture {
  const random = mulberry32(black ? 0x9911 : 0x2233);
  return makeTexture(768, 768, (ctx) => {
    ctx.fillStyle = black ? '#14191b' : '#17402e';
    ctx.fillRect(0, 0, 768, 768);
    // Pistas: recorridos ortogonales con cambios a 45°.
    for (let i = 0; i < 260; i += 1) {
      const gold = random() < 0.18;
      ctx.strokeStyle = gold ? 'rgba(190, 150, 84, 0.42)' : 'rgba(116, 168, 132, 0.26)';
      ctx.lineWidth = gold ? 2 : 1 + Math.round(random());
      let x = Math.round(random() * 768);
      let y = Math.round(random() * 768);
      ctx.beginPath();
      ctx.moveTo(x, y);
      const legCount = 2 + Math.floor(random() * 5);
      for (let leg = 0; leg < legCount; leg += 1) {
        if (random() < 0.5) x += (random() - 0.5) * 160;
        else y += (random() - 0.5) * 160;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      if (gold) {
        ctx.fillStyle = 'rgba(220, 186, 116, 0.65)';
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Placas de cobre y serigrafía.
    for (let i = 0; i < 48; i += 1) {
      const x = random() * 730;
      const y = random() * 730;
      ctx.fillStyle = 'rgba(188, 142, 74, 0.22)';
      ctx.fillRect(x, y, 8 + random() * 16, 8 + random() * 16);
    }
    ctx.fillStyle = 'rgba(228, 224, 206, 0.72)';
    ctx.font = `10px ${LABEL_FONT}`;
    for (let i = 0; i < 24; i += 1) {
      const labels = ['J1', 'FAN_CPU', 'DDR5_A1', 'PCIE_1', 'M.2_1', 'SATA3', 'USB_3', 'CLR_CMOS', 'PUMP_FAN', 'ATX_12V'];
      const text = labels[Math.floor(random() * labels.length)] ?? 'J1';
      ctx.save();
      ctx.translate(random() * 720 + 10, random() * 720 + 10);
      if (random() < 0.4) ctx.rotate(Math.PI / 2);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(235, 231, 214, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(5, 5, 758, 758);
  });
}

function pcbBump(): THREE.CanvasTexture {
  const random = mulberry32(0x88aa);
  const texture = makeTexture(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 300; i += 1) {
        const shade = Math.round(90 + random() * 80);
        ctx.strokeStyle = `rgb(${shade}, ${shade}, ${shade})`;
        ctx.lineWidth = 1;
        let x = random() * 512;
        let y = random() * 512;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let leg = 0; leg < 4; leg += 1) {
          if (random() < 0.5) x += (random() - 0.5) * 100;
          else y += (random() - 0.5) * 100;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    THREE.NoColorSpace,
  );
  return texture;
}

function grilleAlpha(): THREE.CanvasTexture {
  return makeTexture(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#fff';
      const step = 16;
      for (let x = 0; x < 128; x += step) {
        for (let y = 0; y < 128; y += step) {
          ctx.beginPath();
          ctx.arc(x + step / 2, y + step / 2, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    THREE.NoColorSpace,
  );
}

function brushedMetalBump(): THREE.CanvasTexture {
  const random = mulberry32(0xacdc);
  return makeTexture(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4200; i += 1) {
        const shade = 96 + Math.floor(random() * 50);
        ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.35)`;
        ctx.fillRect(random() * 512, random() * 512, 4 + random() * 90, 1);
      }
    },
    THREE.NoColorSpace,
  );
}

export interface LabelOptions {
  background?: string;
  ink?: string;
  accent?: string;
  border?: boolean;
  align?: CanvasTextAlign;
  stencil?: boolean;
}

/** Etiqueta física reutilizable (PCB, PSU, foam, caja). */
export function labelTexture(
  title: string,
  lines: readonly string[],
  options: LabelOptions = {},
): THREE.CanvasTexture {
  const background = options.background ?? CSS.paper;
  const ink = options.ink ?? CSS.ink;
  const accent = options.accent ?? CSS.safety;
  return makeTexture(512, 256, (ctx) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.045)';
    for (let i = 0; i < 900; i += 1) ctx.fillRect(Math.random() * 512, Math.random() * 256, 1, 1);
    if (options.border !== false) {
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = accent;
    ctx.fillRect(10, 10, 492, 7);
    ctx.fillStyle = ink;
    ctx.font = `${options.stencil ? 700 : 500} ${options.stencil ? 34 : 30}px ${
      options.stencil ? STENCIL_FONT : LABEL_FONT
    }`;
    ctx.textAlign = options.align ?? 'left';
    const x = options.align === 'center' ? 256 : 28;
    ctx.fillText(title.toUpperCase(), x, 58);
    ctx.font = `18px ${LABEL_FONT}`;
    ctx.globalAlpha = 0.8;
    lines.forEach((line, index) => {
      ctx.fillText(line, x, 99 + index * 30);
    });
    ctx.globalAlpha = 1;
  });
}


export interface MaterialLibrary {
  readonly aluminium: THREE.MeshStandardMaterial;
  readonly aluminiumDark: THREE.MeshStandardMaterial;
  readonly steel: THREE.MeshStandardMaterial;
  readonly steelDark: THREE.MeshStandardMaterial;
  readonly blackPlastic: THREE.MeshStandardMaterial;
  readonly blackPlasticGloss: THREE.MeshStandardMaterial;
  readonly rubber: THREE.MeshStandardMaterial;
  readonly copper: THREE.MeshStandardMaterial;
  readonly nickel: THREE.MeshStandardMaterial;
  readonly gold: THREE.MeshStandardMaterial;
  readonly pcb: THREE.MeshStandardMaterial;
  readonly pcbBlack: THREE.MeshStandardMaterial;
  readonly ceramic: THREE.MeshStandardMaterial;
  readonly paper: THREE.MeshStandardMaterial;
  readonly cardboard: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly floor: THREE.MeshStandardMaterial;
  readonly wall: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly glassDark: THREE.MeshPhysicalMaterial;
  readonly ledCyan: THREE.MeshStandardMaterial;
  readonly ledAmber: THREE.MeshStandardMaterial;
  readonly ledRed: THREE.MeshStandardMaterial;
  readonly redAccent: THREE.MeshStandardMaterial;
  readonly screen: THREE.MeshBasicMaterial;
  readonly screenBezel: THREE.MeshStandardMaterial;
  readonly grille: THREE.MeshStandardMaterial;
  readonly label: THREE.MeshStandardMaterial;
  readonly sticker: THREE.MeshBasicMaterial;
  readonly solder: THREE.MeshStandardMaterial;
  readonly foam: THREE.MeshStandardMaterial;
  readonly thermalPaste: THREE.MeshStandardMaterial;
}

export function createMaterials(): MaterialLibrary {
  const brushed = brushedMetalBump();
  const grille = grilleAlpha();
  const pcbMap = pcbTexture(false);
  const pcbBlackMap = pcbTexture(true);
  const bump = pcbBump();

  const standard = (
    color: number,
    roughness: number,
    metalness: number,
    extra: THREE.MeshStandardMaterialParameters = {},
  ) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const materials: MaterialLibrary = {
    aluminium: standard(0xb4bac1, 0.34, 0.88, { bumpMap: brushed, bumpScale: 0.018 }),
    aluminiumDark: standard(0x626a72, 0.42, 0.82, { bumpMap: brushed, bumpScale: 0.016 }),
    steel: standard(0x8f959a, 0.48, 0.76, { bumpMap: brushed, bumpScale: 0.012 }),
    steelDark: standard(0x34383c, 0.52, 0.6, { bumpMap: brushed, bumpScale: 0.02 }),
    blackPlastic: standard(0x141619, 0.68, 0.08),
    blackPlasticGloss: standard(0x101214, 0.28, 0.22),
    rubber: standard(0x0c0d0e, 0.94, 0),
    copper: standard(0xb06c3d, 0.28, 0.94, { bumpMap: brushed, bumpScale: 0.008 }),
    nickel: standard(0xc4c2ba, 0.18, 0.96),
    gold: standard(0xd6a750, 0.24, 0.98),
    pcb: standard(0xffffff, 0.6, 0.12, { map: pcbMap, bumpMap: bump, bumpScale: 0.004 }),
    pcbBlack: standard(0xffffff, 0.54, 0.16, { map: pcbBlackMap, bumpMap: bump, bumpScale: 0.003 }),
    ceramic: standard(0x4a3f32, 0.72, 0.05),
    paper: standard(0xe4dcc8, 0.88, 0),
    cardboard: standard(0x9c7b55, 0.86, 0),
    wood: standard(0xffffff, 0.68, 0.02, { map: woodTexture(), bumpMap: brushed, bumpScale: 0.02 }),
    floor: standard(0xffffff, 0.9, 0.02, { map: concreteTexture() }),
    wall: standard(0x4a4843, 0.88, 0),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xdfe8e4,
      metalness: 0,
      roughness: 0.06,
      transmission: 0.95,
      thickness: 0.008,
      ior: 1.5,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
    }),
    glassDark: new THREE.MeshPhysicalMaterial({
      color: 0x1a2422,
      metalness: 0.1,
      roughness: 0.12,
      transmission: 0.5,
      thickness: 0.012,
      ior: 1.52,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
    ledCyan: standard(0x7bf0ff, 0.3, 0.1, { emissive: 0x5be6ff, emissiveIntensity: 2.4 }),
    ledAmber: standard(0xffb347, 0.3, 0.1, { emissive: 0xff9a2a, emissiveIntensity: 2.2 }),
    ledRed: standard(0xff5a4f, 0.3, 0.1, { emissive: 0xff2b1f, emissiveIntensity: 2.6 }),
    redAccent: standard(0xc63f2a, 0.46, 0.35),
    screen: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    screenBezel: standard(0x17191c, 0.52, 0.25),
    grille: new THREE.MeshStandardMaterial({
      color: 0x1a1c1f,
      roughness: 0.66,
      metalness: 0.4,
      alphaMap: grille,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }),
    label: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }),
    sticker: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    solder: standard(0x9aa0a4, 0.36, 0.9),
    foam: standard(0x202226, 0.96, 0),
    thermalPaste: standard(0xbfc2bd, 0.35, 0.1),
  };

  return materials;
}
