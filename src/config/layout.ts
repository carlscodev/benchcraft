import { Vector3 } from 'three';

/** Coordenadas maestras del taller. Todo el juego comparte estas medidas. */
export const LAYOUT = {
  room: {
    width: 6.4,
    depth: 5.8,
    height: 3.1,
    minZ: -2.8,
    maxZ: 3.0,
    minX: -3.2,
    maxX: 3.2,
  },
  bench: {
    center: new Vector3(0, 0.78, -2.3),
    width: 3.0,
    depth: 0.9,
    height: 0.06,
    frontZ: -1.85,
    topY: 0.81,
  },
  case: {
    position: new Vector3(2.65, 1.038, -1.11),
    scale: 1,
  },
  monitor: {
    position: new Vector3(-0.86, 1.20, -2.43),
    screenWidth: 0.58,
    screenHeight: 0.355,
    focusOffset: new Vector3(0, 0.015, 0.72),
  },
  clipboard: {
    position: new Vector3(-0.62, 0.817, -2.0),
    width: 0.23,
    height: 0.32,
  },
  tray: {
    position: new Vector3(2.0, 0.814, -1.05),
    width: 0.92,
    height: 0.66,
  },
  player: {
    spawn: new Vector3(1.55, 1.62, 1.5),
    eyeHeight: 1.62,
    radius: 0.26,
    bounds: { minX: -2.85, maxX: 2.85, minZ: -1.66, maxZ: 2.65 },
  },
  lamp: {
    base: new Vector3(3.0, 0.83, -1.45),
    joint: new Vector3(2.78, 1.32, -1.3),
    head: new Vector3(2.32, 1.5, -0.97),
    target: new Vector3(2.63, 0.98, -1.11),
  },
  window: {
    center: new Vector3(-3.185, 1.76, 0.45),
    width: 1.8,
    height: 1.25,
  },
  parts: {
    motherboard: new Vector3(1.78, 0.82, -1.11),
    gpu: new Vector3(2.22, 0.828, -1.12),
    cooler: new Vector3(1.76, 0.825, -0.83),
    psu: new Vector3(2.22, 0.858, -0.81),
    ram0: new Vector3(1.63, 0.823, -0.81),
    ram1: new Vector3(1.72, 0.823, -0.81),
    cpu: new Vector3(1.97, 0.822, -0.805),
    m2: new Vector3(2.07, 0.822, -0.795),
    atx24: new Vector3(2.36, 0.824, -0.77),
    eps8: new Vector3(2.4, 0.824, -0.88),
    pcie8: new Vector3(2.29, 0.824, -0.94),
    paste: new Vector3(2.07, 0.824, -0.92),
    screwdriver: new Vector3(2.07, 0.798, -0.68),
  },
} as const;

export const BENCH_TOP = LAYOUT.bench.center.y + LAYOUT.bench.height / 2;

export const ASSEMBLY_BENCH = {
  center: new Vector3(2.35, 0.78, -1.05),
  width: 1.5,
  depth: 1.0,
};

export const SOLID_BENCHES = [
  { minX: -1.5, maxX: 1.5, minZ: -2.85, maxZ: -1.85 },
  { minX: 1.55, maxX: 3.05, minZ: -1.55, maxZ: -0.5 },
] as const;
