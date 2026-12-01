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
    position: new Vector3(0.55, 1.038, -2.36),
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
    position: new Vector3(-0.05, 0.814, -2.3),
    width: 0.92,
    height: 0.66,
  },
  player: {
    spawn: new Vector3(0, 1.62, 1.35),
    eyeHeight: 1.62,
    radius: 0.26,
    bounds: { minX: -2.85, maxX: 2.85, minZ: -1.66, maxZ: 2.65 },
  },
  lamp: {
    base: new Vector3(1.25, 0.83, -2.52),
    joint: new Vector3(1.06, 1.32, -2.38),
    head: new Vector3(0.72, 1.5, -2.22),
    target: new Vector3(0.52, 0.98, -2.36),
  },
  window: {
    center: new Vector3(-3.185, 1.76, 0.45),
    width: 1.8,
    height: 1.25,
  },
  parts: {
    motherboard: new Vector3(-0.27, 0.82, -2.36),
    gpu: new Vector3(0.17, 0.828, -2.37),
    cooler: new Vector3(-0.29, 0.825, -2.08),
    psu: new Vector3(0.17, 0.858, -2.06),
    ram0: new Vector3(-0.42, 0.823, -2.06),
    ram1: new Vector3(-0.33, 0.823, -2.06),
    cpu: new Vector3(-0.08, 0.822, -2.055),
    m2: new Vector3(0.02, 0.822, -2.045),
    atx24: new Vector3(0.31, 0.824, -2.02),
    eps8: new Vector3(0.35, 0.824, -2.13),
    pcie8: new Vector3(0.24, 0.824, -2.19),
    paste: new Vector3(0.02, 0.824, -2.17),
    screwdriver: new Vector3(0.02, 0.798, -1.93),
  },
} as const;

export const BENCH_TOP = LAYOUT.bench.center.y + LAYOUT.bench.height / 2;
