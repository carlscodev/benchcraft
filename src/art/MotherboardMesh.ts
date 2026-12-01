import * as THREE from 'three';
import type { MaterialLibrary } from './Materials';
import { labelTexture } from './Materials';
import {
  box,
  connectorBlock,
  cylinder,
  heatPipe,
  labelPlane,
  mergeStaticChildren,
  roundedBox,
  screw,
  torus,
} from './Kit';

export const BOARD = {
  width: 0.305,
  height: 0.244,
  thickness: 0.0035,
  cpu: new THREE.Vector3(0.018, 0.036, 0.006),
  cooler: new THREE.Vector3(0.018, 0.036, 0.012),
  ramX: [0.083, 0.106] as const,
  ramBaseY: -0.028,
  ramZ: 0.012,
  m2: new THREE.Vector3(0.0, -0.018, 0.004),
  gpu: new THREE.Vector3(0.145, -0.056, 0.03),
  atx24: new THREE.Vector3(0.134, -0.008, 0.014),
  eps8: new THREE.Vector3(0.055, 0.116, 0.014),
  gpuPower: new THREE.Vector3(0.01, -0.028, 0.074),
} as const;

export interface BoardScrewAnchor {
  readonly index: number;
  readonly root: THREE.Group;
}

function hitbox(width: number, height: number, depth: number, id: string): THREE.Mesh {
  const object = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  object.userData['interaction'] = id;
  object.userData['hitbox'] = true;
  return object;
}

export class MotherboardMesh {
  readonly root = new THREE.Group();
  readonly cpuMount = new THREE.Group();
  readonly coolerMount = new THREE.Group();
  readonly ramMounts: THREE.Group[] = [];
  readonly m2Mount = new THREE.Group();
  readonly gpuMount = new THREE.Group();
  readonly screws: BoardScrewAnchor[] = [];
  readonly lever = new THREE.Group();
  readonly frontPanelHeader = new THREE.Group();
  readonly pasteTarget: THREE.Mesh;

  private readonly materials: MaterialLibrary;
  private readonly debugLeds = new Map<string, THREE.Mesh>();
  private readonly cpuSocketFrame = new THREE.Group();
  private leverOpen = 0;

  constructor(materials: MaterialLibrary) {
    this.materials = materials;
    this.root.name = 'motherboard';
    this.buildBoard();
    this.buildSocket();
    this.buildVrm();
    this.buildRamSlots();
    this.buildExpansion();
    this.buildHeaders();
    this.buildVirtualLabels();
    this.buildDebugLeds();
    this.buildMounts();
    this.buildScrews();

    this.pasteTarget = hitbox(0.05, 0.05, 0.022, 'socket-paste');
    this.pasteTarget.position.set(BOARD.cpu.x, BOARD.cpu.y, BOARD.cpu.z + 0.02);
    this.pasteTarget.userData['enabled'] = false;
    this.root.add(this.pasteTarget);
    mergeStaticChildren(this.root);
  }

  private buildBoard(): void {
    const m = this.materials;
    const board = roundedBox(BOARD.width, BOARD.height, BOARD.thickness, m.pcb, 0.002);
    board.receiveShadow = true;
    this.root.add(board);
    // Borde biselado y esquinas.
    this.root.add(box(BOARD.width, 0.0015, 0.001, m.pcbBlack, [0, BOARD.height / 2 - 0.0005, 0.002]));
    this.root.add(box(0.0015, BOARD.height, 0.001, m.pcbBlack, [BOARD.width / 2 - 0.0005, 0, 0.002]));
    // Taladros de montaje.
    for (const [x, y] of [
      [-0.142, 0.107],
      [0.142, 0.107],
      [-0.142, -0.107],
      [0.142, -0.107],
    ] as const) {
      const ring = torus(0.0042, 0.0012, m.gold, 8, 18);
      ring.position.set(x, y, 0.003);
      this.root.add(ring);
    }
    // Zócalo trasero de I/O.
    const shroud = roundedBox(0.095, 0.05, 0.034, m.aluminiumDark, 0.004);
    shroud.position.set(0.105, 0.088, 0.017);
    this.root.add(shroud);
    for (let i = 0; i < 7; i += 1) {
      const fin = box(0.0012, 0.042, 0.026, m.steelDark);
      fin.position.set(0.07 + i * 0.009, 0.088, 0.019);
      this.root.add(fin);
    }
    const ioLabel = labelPlane(
      0.06,
      0.018,
      labelTexture('NORDA', ['B650 · ATX'], {
        background: '#262a2d',
        ink: '#e7dfcc',
        accent: '#9db9e6',
      }),
    );
    ioLabel.position.set(0.105, 0.088, 0.0345);
    this.root.add(ioLabel);

    // Serigrafía del PCB.
    const silk = labelTexture('NORDA B650', ['REV 1.02', 'MADE FOR BENCHCRAFT'], {
      background: 'rgba(0,0,0,0)',
      ink: '#dfe5d7',
      accent: 'rgba(0,0,0,0)',
      border: false,
    });
    const silkMat = new THREE.MeshBasicMaterial({ map: silk, transparent: true, opacity: 0.5 });
    const silkMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.045), silkMat);
    silkMesh.position.set(-0.08, 0.092, 0.0022);
    this.root.add(silkMesh);

    // Condensadores y chokes soldados (instanciados por material).
    const caps = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.0022, 0.0022, 0.006, 10),
      m.aluminiumDark,
      24,
    );
    const random = (seed: number) => Math.abs(Math.sin(seed * 91.37)) * 1;
    for (let i = 0; i < 24; i += 1) {
      const angle = random(i) * Math.PI * 2;
      const radius = 0.035 + random(i + 7) * 0.055;
      const matrix = new THREE.Matrix4();
      matrix.compose(
        new THREE.Vector3(BOARD.cpu.x + Math.cos(angle) * radius, BOARD.cpu.y + Math.sin(angle) * radius, 0.006),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
        new THREE.Vector3(1, 1, 1),
      );
      caps.setMatrixAt(i, matrix);
    }
    caps.instanceMatrix.needsUpdate = true;
    this.root.add(caps);
  }

  private buildSocket(): void {
    const m = this.materials;
    this.root.add(roundedBox(0.052, 0.052, 0.005, m.blackPlastic, 0.001, [
      BOARD.cpu.x,
      BOARD.cpu.y,
      0.004,
    ]));
    const frame = roundedBox(0.047, 0.047, 0.006, m.steel, 0.0015, [
      BOARD.cpu.x,
      BOARD.cpu.y,
      0.01,
    ]);
    this.cpuSocketFrame.add(frame);
    this.root.add(this.cpuSocketFrame);

    // Rejilla LGA: 900 contactos dorados en una sola draw call.
    const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0005, 0.0005, 0.0008), m.gold, 900);
    let index = 0;
    for (let row = 0; row < 30; row += 1) {
      for (let col = 0; col < 30; col += 1) {
        const matrix = new THREE.Matrix4();
        matrix.setPosition(
          BOARD.cpu.x - 0.019 + col * 0.00131,
          BOARD.cpu.y - 0.019 + row * 0.00131,
          0.0072,
        );
        pins.setMatrixAt(index, matrix);
        index += 1;
      }
    }
    pins.instanceMatrix.needsUpdate = true;
    this.root.add(pins);

    // Palanca de retención.
    this.lever.position.set(BOARD.cpu.x + 0.027, BOARD.cpu.y - 0.02, 0.012);
    const rod = heatPipe(
      m,
      [
        [0, 0, 0],
        [-0.004, 0.025, 0.004],
        [-0.012, 0.045, 0.006],
        [-0.03, 0.052, 0.004],
      ],
      0.0011,
    );
    rod.material = m.steel;
    this.lever.add(rod);
    this.root.add(this.lever);

    const leverHit = hitbox(0.05, 0.07, 0.03, 'cpu-lever');
    leverHit.position.set(BOARD.cpu.x + 0.03, BOARD.cpu.y, 0.015);
    leverHit.userData['enabled'] = true;
    this.root.add(leverHit);

    // Zócalo de la CPU: la pieza se monta aquí.
    this.cpuMount.position.copy(BOARD.cpu);
    this.root.add(this.cpuMount);

    // Cuatro tornillos de retención decorativos del socket.
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bolt = screw(m, { radius: 0.0012, length: 0.0025 });
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(BOARD.cpu.x + Math.cos(a) * 0.025, BOARD.cpu.y + Math.sin(a) * 0.025, 0.013);
      this.root.add(bolt);
    }
  }

  private buildVrm(): void {
    const m = this.materials;
    // Disipadores con aletas reales.
    const makeFinStack = (
      width: number,
      height: number,
      depth: number,
      count: number,
      position: THREE.Vector3Tuple,
      rotated = false,
    ) => {
      const group = new THREE.Group();
      group.position.set(...position);
      group.add(roundedBox(width, height, depth, m.aluminiumDark, 0.001));
      for (let i = 0; i < count; i += 1) {
        const fin = box(
          rotated ? 0.002 : width * 0.92,
          rotated ? height * 0.92 : 0.002,
          depth * 1.04,
          m.aluminium,
        );
        if (rotated) {
          fin.position.set(-width / 2 + (i / Math.max(1, count - 1)) * width, 0, 0);
        } else {
          fin.position.set(0, -height / 2 + (i / Math.max(1, count - 1)) * height, 0);
        }
        group.add(fin);
      }
      return group;
    };
    this.root.add(makeFinStack(0.105, 0.032, 0.026, 7, [0.07, 0.116, 0.02]));
    this.root.add(makeFinStack(0.028, 0.09, 0.026, 7, [-0.054, 0.06, 0.02], true));
    this.root.add(makeFinStack(0.045, 0.03, 0.024, 4, [0.058, 0.005, 0.02]));
    // Chipset con logotipo.
    const chipset = roundedBox(0.052, 0.052, 0.018, m.aluminiumDark, 0.003);
    chipset.position.set(-0.09, -0.055, 0.012);
    this.root.add(chipset);
    for (let i = 0; i < 5; i += 1) {
      const groove = box(0.04, 0.0016, 0.002, m.steelDark, [-0.09, -0.073 + i * 0.009, 0.022]);
      this.root.add(groove);
    }
    const logo = labelPlane(
      0.036,
      0.015,
      labelTexture('NORDA', ['B650'], {
        background: '#2e3235',
        ink: '#e7dfcc',
        accent: '#9db9e6',
      }),
    );
    logo.position.set(-0.09, -0.045, 0.0215);
    this.root.add(logo);

    // Chokes.
    for (let i = 0; i < 8; i += 1) {
      const choke = roundedBox(0.009, 0.009, 0.007, m.steelDark, 0.001);
      choke.position.set(-0.02 + i * 0.011, 0.104, 0.015);
      this.root.add(choke);
    }
    // Batería CR2032.
    const battery = cylinder(0.0095, 0.0095, 0.0028, m.nickel, 30);
    battery.rotation.x = Math.PI / 2;
    battery.position.set(-0.125, -0.02, 0.006);
    this.root.add(battery);
    const batteryLabel = labelPlane(
      0.022,
      0.01,
      labelTexture('CR2032', ['3 V'], { background: '#c8c5ba', ink: '#1b1e22', accent: '#b06c3d' }),
    );
    batteryLabel.position.set(-0.125, -0.02, 0.0082);
    this.root.add(batteryLabel);
  }

  private buildRamSlots(): void {
    const m = this.materials;
    const slotYs = BOARD.ramBaseY + 0.0675;
    for (let i = 0; i < 4; i += 1) {
      const x = 0.072 + i * 0.011;
      const slot = roundedBox(0.006, 0.14, 0.011, i % 2 === 0 ? m.blackPlastic : m.steelDark, 0.001, [
        x,
        slotYs,
        0.011,
      ]);
      this.root.add(slot);
      // Muescas y latches.
      for (const end of [-1, 1]) {
        const latch = box(0.008, 0.012, 0.012, m.blackPlastic, [x, slotYs + end * 0.075, 0.014]);
        latch.rotation.x = end * 0.18;
        this.root.add(latch);
      }
      const notch = box(0.007, 0.012, 0.013, m.steel, [x, slotYs - 0.015, 0.014]);
      this.root.add(notch);
    }

    for (let i = 0; i < 2; i += 1) {
      const slotX = BOARD.ramX[i];
      if (slotX === undefined) continue;
      const mount = new THREE.Group();
      mount.position.set(slotX, BOARD.ramBaseY, BOARD.ramZ);
      this.ramMounts.push(mount);
      this.root.add(mount);
      const hb = hitbox(0.055, 0.17, 0.06, `socket-ram-${i}`);
      hb.position.set(slotX, slotYs, 0.03);
      hb.userData['enabled'] = false;
      this.root.add(hb);
    }
  }

  private buildExpansion(): void {
    const m = this.materials;
    // PCIe x16 reforzado.
    const slot = roundedBox(0.09, 0.009, 0.013, m.blackPlastic, 0.001, [0.065, -0.056, 0.012]);
    this.root.add(slot);
    for (let i = 0; i < 18; i += 1) {
      const contact = box(0.002, 0.004, 0.002, m.gold, [0.024 + i * 0.0047, -0.056, 0.018]);
      this.root.add(contact);
    }
    const latch = box(0.01, 0.012, 0.014, m.steel, [0.113, -0.048, 0.016]);
    latch.rotation.z = -0.15;
    this.root.add(latch);
    this.root.add(box(0.012, 0.09, 0.009, m.steel, [0.105, -0.056, 0.01]));
    // Ranuras secundarias.
    for (let i = 0; i < 2; i += 1) {
      this.root.add(roundedBox(0.09, 0.008, 0.012, m.blackPlastic, 0.001, [0.05, -0.108 - i * 0.03, 0.01]));
    }

    this.gpuMount.position.copy(BOARD.gpu);
    this.root.add(this.gpuMount);

    // M.2 2280 con tornillo de retención.
    this.root.add(roundedBox(0.09, 0.03, 0.006, m.blackPlastic, 0.001, [BOARD.m2.x, BOARD.m2.y, 0.004]));
    const m2Contact = box(0.014, 0.002, 0.002, m.gold, [-0.036, BOARD.m2.y, 0.008]);
    this.root.add(m2Contact);
    const m2Standoff = cylinder(0.003, 0.003, 0.005, m.steel, 12);
    m2Standoff.rotation.x = Math.PI / 2;
    m2Standoff.position.set(0.045, BOARD.m2.y, 0.006);
    this.root.add(m2Standoff);
    this.m2Mount.position.set(BOARD.m2.x, BOARD.m2.y, BOARD.m2.z);
    this.root.add(this.m2Mount);

    const m2Hit = hitbox(0.11, 0.05, 0.03, 'socket-m2');
    m2Hit.position.set(BOARD.m2.x, BOARD.m2.y, 0.018);
    m2Hit.userData['enabled'] = false;
    this.root.add(m2Hit);

    // Bracket y target de la GPU.
    const gpuHit = hitbox(0.1, 0.09, 0.12, 'socket-gpu');
    gpuHit.position.set(0.095, BOARD.gpu.y, 0.075);
    gpuHit.userData['enabled'] = false;
    this.root.add(gpuHit);

    // Target de alimentación PCIe (en la GPU montada).
    const gpuPowerHit = hitbox(0.045, 0.04, 0.045, 'socket-gpu-power');
    gpuPowerHit.position.set(BOARD.gpuPower.x, BOARD.gpuPower.y, BOARD.gpuPower.z);
    gpuPowerHit.userData['enabled'] = false;
    this.root.add(gpuPowerHit);
  }

  private buildHeaders(): void {
    const m = this.materials;
    // 24-pin ATX.
    const atx = connectorBlock(m, 0.052, 0.012, 0.011, 24, 'black');
    atx.position.set(BOARD.atx24.x, BOARD.atx24.y, BOARD.atx24.z);
    atx.rotation.z = Math.PI / 2;
    this.root.add(atx);
    const atxHit = hitbox(0.04, 0.06, 0.035, 'socket-atx24');
    atxHit.position.set(BOARD.atx24.x, BOARD.atx24.y, 0.028);
    this.root.add(atxHit);

    // EPS 8-pin.
    const eps = connectorBlock(m, 0.032, 0.011, 0.011, 8, 'black');
    eps.position.set(BOARD.eps8.x, BOARD.eps8.y, BOARD.eps8.z);
    this.root.add(eps);
    const epsHit = hitbox(0.045, 0.035, 0.035, 'socket-eps8');
    epsHit.position.set(BOARD.eps8.x, BOARD.eps8.y, 0.028);
    this.root.add(epsHit);

    // Front panel header y USB internos.
    this.frontPanelHeader.position.set(0.125, -0.075, 0.012);
    const fp = connectorBlock(m, 0.03, 0.009, 0.009, 10, 'black');
    this.frontPanelHeader.add(fp);
    this.root.add(this.frontPanelHeader);

    for (let i = 0; i < 3; i += 1) {
      const header = connectorBlock(m, 0.022, 0.007, 0.008, 4, 'white');
      header.position.set(-0.06 + i * 0.04, -0.112, 0.012);
      this.root.add(header);
    }
    // Cables de audio y USB ya conectados (visual).
    for (let i = 0; i < 2; i += 1) {
      const header = connectorBlock(m, 0.026, 0.009, 0.009, 8, 'black');
      header.position.set(-0.115, -0.03 + i * 0.02, 0.012);
      this.root.add(header);
    }
    // LEDs de la placa.
    for (let i = 0; i < 3; i += 1) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 6), m.ledAmber);
      led.position.set(0.135, 0.12 - i * 0.012, 0.009);
      led.layers.enable(1);
      this.root.add(led);
    }
  }

  private buildVirtualLabels(): void {
    const m = this.materials;
    const labels: Array<[string, string, THREE.Vector3Tuple, number]> = [
      ['DIMM_A1', 'DIMM_A2', [0.07, 0.115, 0.0025], 0.045],
      ['PCIE_1', 'x16', [0.015, -0.074, 0.0025], 0.03],
      ['M.2_1', 'NVMe', [0.012, -0.036, 0.0025], 0.026],
      ['FAN_CPU', '4-pin', [0.1, 0.105, 0.0025], 0.026],
    ];
    for (const [title, subtitle, position, width] of labels) {
      const plane = labelPlane(
        width,
        width * 0.35,
        labelTexture(title, [subtitle], {
          background: 'rgba(0,0,0,0)',
          ink: '#dfe5d7',
          accent: 'rgba(0,0,0,0)',
          border: false,
        }),
      );
      plane.position.set(...position);
      this.root.add(plane);
    }
    // Tornillería del socket y VRM (visual).
    for (let i = 0; i < 6; i += 1) {
      const bolt = screw(m, { radius: 0.0016, length: 0.003 });
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(-0.045 + i * 0.018, 0.128, 0.02);
      this.root.add(bolt);
    }
  }

  private buildDebugLeds(): void {
    const m = this.materials;
    const names = ['CPU', 'DRAM', 'VGA', 'BOOT'];
    const colors = [m.ledRed, m.ledAmber, m.ledAmber, m.ledCyan];
    for (let i = 0; i < 4; i += 1) {
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.002), colors[i] ?? m.ledAmber);
      led.position.set(0.136, 0.072 - i * 0.007, 0.0045);
      led.layers.enable(1);
      led.userData['noMerge'] = true;
      this.root.add(led);
      this.debugLeds.set(names[i] ?? 'BOOT', led);
    }
    for (let i = 0; i < 4; i += 1) {
      const label = labelPlane(
        0.018,
        0.0045,
        labelTexture(names[i] ?? 'LED', [], {
          background: 'rgba(0,0,0,0)',
          ink: '#dfe5d7',
          accent: 'rgba(0,0,0,0)',
          border: false,
        }),
      );
      label.position.set(0.118, 0.072 - i * 0.007, 0.0046);
      this.root.add(label);
    }
  }

  private buildMounts(): void {
    this.coolerMount.position.copy(BOARD.cooler);
    this.root.add(this.coolerMount);

    const cpuHit = hitbox(0.065, 0.065, 0.05, 'socket-cpu');
    cpuHit.position.set(BOARD.cpu.x, BOARD.cpu.y, BOARD.cpu.z + 0.022);
    cpuHit.userData['enabled'] = false;
    this.root.add(cpuHit);

    const coolerHit = hitbox(0.15, 0.15, 0.13, 'socket-cooler');
    coolerHit.position.set(BOARD.cooler.x, BOARD.cooler.y, BOARD.cooler.z + 0.07);
    coolerHit.userData['enabled'] = false;
    this.root.add(coolerHit);

    // Tornillos del disipador.
    for (let i = 0; i < 2; i += 1) {
      const bolt = screw(this.materials, { radius: 0.0022, length: 0.004 });
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(
        BOARD.cooler.x + (i === 0 ? -0.032 : 0.032),
        BOARD.cooler.y - 0.038,
        0.015,
      );
      this.root.add(bolt);
    }
  }

  private buildScrews(): void {
    for (let i = 0; i < 4; i += 1) {
      const signX = i % 2 === 0 ? -1 : 1;
      const signY = i < 2 ? 1 : -1;
      const root = screw(this.materials, { radius: 0.003, length: 0.005 });
      root.rotation.x = Math.PI / 2;
      root.position.set(signX * 0.142, signY * 0.107, 0.003);
      root.visible = false;
      this.root.add(root);
      this.screws.push({ index: i, root });
    }
  }

  setScrewInstalled(index: number, installed: boolean): void {
    const anchor = this.screws[index];
    if (anchor) anchor.root.visible = installed;
  }

  toggleLever(open: boolean): void {
    this.leverOpen = open ? 1 : 0;
    this.lever.rotation.z = -0.7 * this.leverOpen;
  }

  setDebugLed(led: 'CPU' | 'DRAM' | 'VGA' | 'BOOT' | null): void {
    for (const [name, mesh] of this.debugLeds) {
      mesh.visible = name === led;
    }
  }

  update(): void {
    // Las aspas del disipador y la GPU se animan desde BuildView.
  }
}
