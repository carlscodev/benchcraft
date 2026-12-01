import * as THREE from 'three';
import type { MaterialLibrary } from './Materials';
import { labelTexture } from './Materials';
import {
  box,
  connectorBlock,
  cylinder,
  fan,
  heatPipe,
  labelPlane,
  mesh,
  roundedBox,
  screw,
  torus,
} from './Kit';

export interface CpuView {
  readonly group: THREE.Group;
}

export function buildCpu(materials: MaterialLibrary): CpuView {
  const group = new THREE.Group();
  group.name = 'cpu';
  const substrate = roundedBox(0.04, 0.04, 0.0013, materials.ceramic, 0.0008, [0, 0, 0.00065]);
  group.add(substrate);
  // SMD alrededor del IHS.
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const part = box(0.0016, 0.0012, 0.0007, i % 3 === 0 ? materials.copper : materials.ceramic, [
      Math.cos(angle) * 0.0175,
      Math.sin(angle) * 0.0175,
      0.0017,
    ]);
    part.rotation.z = angle;
    group.add(part);
  }
  const ihs = roundedBox(0.028, 0.028, 0.0018, materials.nickel, 0.0015, [0, 0, 0.0024]);
  group.add(ihs);
  // Bisel e inscripción láser.
  const label = labelPlane(
    0.023,
    0.009,
    labelTexture('K7 780', ['KESTREL · AM5'], {
      background: 'rgba(0,0,0,0)',
      ink: '#464a4e',
      accent: 'rgba(0,0,0,0)',
      border: false,
    }),
  );
  label.position.set(0, 0.001, 0.0034);
  group.add(label);
  const notch = box(0.011, 0.011, 0.0008, materials.nickel, [-0.0085, -0.0085, 0.0033]);
  notch.rotation.z = Math.PI / 4;
  group.add(notch);
  // Contactos dorados en el canto.
  for (let i = 0; i < 4; i += 1) {
    group.add(box(0.031, 0.0012, 0.0008, materials.gold, [0, 0.0192 - i * 0.0009, 0.0002]));
  }
  return { group };
}

export interface CoolerView {
  readonly group: THREE.Group;
  readonly rotor: THREE.Group;
  readonly screws: THREE.Group[];
}

/**
 * Torre de 4 heatpipes en orientación de placa: el stack crece hacia +Z (fuera
 * de la placa) y el ventilador empuja aire en -X, como en una torre real.
 */
export function buildCooler(materials: MaterialLibrary): CoolerView {
  const group = new THREE.Group();
  group.name = 'cooler';
  const base = roundedBox(0.05, 0.05, 0.012, materials.copper, 0.0015, [0, 0, 0.006]);
  group.add(base);
  const basePlate = roundedBox(0.056, 0.024, 0.006, materials.aluminiumDark, 0.001, [0, -0.035, 0.008]);
  group.add(basePlate);
  // 4 heatpipes con codo real.
  for (let i = 0; i < 4; i += 1) {
    const x = -0.009 + i * 0.006;
    const pipe = heatPipe(
      materials,
      [
        [x, -0.012, 0.008],
        [x, -0.004, 0.03],
        [x, 0.006, 0.085],
        [x, 0.006, 0.116],
      ],
      0.0026,
    );
    group.add(pipe);
  }
  // Stack de 46 aletas instanciadas.
  const finCount = 46;
  const fins = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.13, 0.052, 0.0014),
    materials.aluminium,
    finCount,
  );
  for (let i = 0; i < finCount; i += 1) {
    const matrix = new THREE.Matrix4();
    matrix.setPosition(0, 0.004, 0.026 + i * 0.00195);
    fins.setMatrixAt(i, matrix);
  }
  fins.instanceMatrix.needsUpdate = true;
  fins.castShadow = true;
  fins.receiveShadow = true;
  group.add(fins);
  // Tapas laterales del stack.
  group.add(box(0.131, 0.0025, 0.094, materials.aluminiumDark, [0, 0.031, 0.075]));
  group.add(box(0.131, 0.0025, 0.094, materials.aluminiumDark, [0, -0.023, 0.075]));
  // Ventilador en el frontal del stack, eje X.
  const fanAssembly = fan(materials, 0.12, false);
  fanAssembly.group.rotation.y = Math.PI / 2;
  fanAssembly.group.position.set(-0.072, 0.004, 0.073);
  group.add(fanAssembly.group);
  // Clips de alambre.
  for (const y of [0.035, -0.027]) {
    const clip = heatPipe(
      materials,
      [
        [-0.088, y, 0.072],
        [-0.06, y, 0.078],
        [-0.05, y, 0.135],
      ],
      0.0012,
    );
    clip.material = materials.steel;
    group.add(clip);
  }
  // Tornillos de montaje con muelle.
  const screws: THREE.Group[] = [];
  for (let i = 0; i < 2; i += 1) {
    const root = new THREE.Group();
    root.position.set(i === 0 ? -0.032 : 0.032, -0.038, 0.008);
    const spring = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.004, 0.0007, 40, 6, 2, 5),
      materials.steel,
    );
    spring.scale.set(1, 1, 1.8);
    root.add(spring);
    const bolt = screw(materials, { radius: 0.0022, length: 0.005 });
    bolt.rotation.x = Math.PI / 2;
    bolt.position.z = 0.012;
    root.add(bolt);
    root.visible = false;
    group.add(root);
    screws.push(root);
  }
  return { group, rotor: fanAssembly.rotor, screws };
}

export interface RamView {
  readonly group: THREE.Group;
}

export function buildRam(materials: MaterialLibrary, index: number): RamView {
  const group = new THREE.Group();
  group.name = `ram-${index}`;
  // PCB en el plano YZ con contactos en la base.
  group.add(box(0.0065, 0.135, 0.0018, materials.pcbBlack, [0, 0.0675, 0.002]));
  for (let i = 0; i < 26; i += 1) {
    group.add(box(0.0052, 0.0016, 0.0006, materials.gold, [0, 0.002 + i * 0.0014, 0.003]));
  }
  // Difusor de aluminio cepillado a ambos lados.
  for (const z of [0.0045, -0.001]) {
    const spreader = roundedBox(0.009, 0.13, 0.005, materials.aluminium, 0.001, [0, 0.07, z]);
    group.add(spreader);
    for (let i = 0; i < 5; i += 1) {
      group.add(box(0.0105, 0.0012, 0.0042, materials.aluminiumDark, [0, 0.02 + i * 0.022, z]));
    }
  }
  const label = labelPlane(
    0.035,
    0.06,
    labelTexture('VEDA', [`16 GB · 6000`, `DDR5 · EXPO`], {
      background: '#2b2f33',
      ink: '#e7dfcc',
      accent: index === 0 ? '#9db9e6' : '#ff6a2b',
    }),
  );
  label.position.set(0.0047, 0.075, 0.0052);
  label.rotation.y = Math.PI / 2;
  label.rotation.z = Math.PI / 2;
  group.add(label);
  // Difusor RGB superior.
  const diffuser = box(0.0075, 0.006, 0.0075, materials.ledCyan, [0, 0.138, 0.002]);
  diffuser.layers.enable(1);
  group.add(diffuser);
  return { group };
}

export interface GpuView {
  readonly group: THREE.Group;
  readonly rotors: THREE.Group[];
}

/**
 * Tarjeta de 304 mm. Raíz en el bracket (extremo trasero); el cuerpo crece
 * hacia -X y la refrigeración hacia +Z.
 */
export function buildGpu(materials: MaterialLibrary): GpuView {
  const group = new THREE.Group();
  const rotors: THREE.Group[] = [];
  group.name = 'gpu';
  const length = 0.304;
  // PCB y backplate.
  group.add(box(length, 0.105, 0.0035, materials.pcbBlack, [-length / 2 + 0.004, 0, 0.012]));
  const backplate = roundedBox(length - 0.012, 0.1, 0.003, materials.aluminiumDark, 0.002, [
    -length / 2 + 0.004,
    0,
    0.008,
  ]);
  group.add(backplate);
  for (let i = 0; i < 8; i += 1) {
    group.add(box(0.018, 0.0012, 0.001, materials.steelDark, [-0.28 + i * 0.032, 0.048, 0.0068]));
  }
  // Disipador y shroud.
  const shroud = roundedBox(length, 0.112, 0.052, materials.blackPlastic, 0.005, [
    -length / 2 + 0.004,
    0,
    0.035,
  ]);
  group.add(shroud);
  for (let i = 0; i < 3; i += 1) {
    const fanAssembly = fan(materials, 0.088, false);
    fanAssembly.group.position.set(-0.06 - i * 0.095, 0, 0.064);
    group.add(fanAssembly.group);
    rotors.push(fanAssembly.rotor);
    // Aro del ventilador en el shroud.
    const ring = torus(0.045, 0.0028, materials.aluminiumDark, 8, 40);
    ring.position.set(-0.06 - i * 0.095, 0, 0.061);
    group.add(ring);
  }
  // Aletas laterales visibles.
  for (let i = 0; i < 14; i += 1) {
    group.add(box(0.002, 0.07, 0.038, materials.aluminiumDark, [-0.286 + i * 0.02, 0, 0.03]));
  }
  // Conector de alimentación de 8 pines en el canto superior.
  const power = connectorBlock(materials, 0.024, 0.011, 0.014, 8, 'black');
  power.position.set(-0.098, 0.059, 0.032);
  power.rotation.x = Math.PI;
  group.add(power);
  // Bracket trasero con salidas de vídeo.
  const bracket = box(0.005, 0.13, 0.045, materials.steel, [0.0025, -0.005, 0.028]);
  group.add(bracket);
  for (let i = 0; i < 3; i += 1) {
    const port = box(0.006, 0.014, 0.02, materials.blackPlastic, [0.003, -0.04 + i * 0.025, 0.03]);
    group.add(port);
    const portInner = box(0.001, 0.008, 0.013, materials.gold, [0.0005, -0.04 + i * 0.025, 0.03]);
    group.add(portInner);
  }
  // Serigrafía del logotipo en el lateral.
  const logo = labelPlane(
    0.1,
    0.025,
    labelTexture('HALCÓN', ['12 GB GDDR6X', 'CIRRUS WORKS'], {
      background: '#16181a',
      ink: '#d7d1c2',
      accent: '#ff6a2b',
    }),
  );
  logo.position.set(-0.18, 0.058, 0.035);
  logo.rotation.x = -Math.PI / 2;
  group.add(logo);
  // LED de estado.
  const led = box(0.03, 0.0018, 0.0018, materials.ledCyan, [-0.12, 0.057, 0.06]);
  led.layers.enable(1);
  group.add(led);
  // Placa de contacto PCIe.
  for (let i = 0; i < 22; i += 1) {
    group.add(box(0.003, 0.0018, 0.006, materials.gold, [-0.02 - i * 0.004, -0.054, 0.012]));
  }
  return { group, rotors };
}

export function buildM2(materials: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'm2';
  group.add(box(0.08, 0.022, 0.0016, materials.pcbBlack, [0, 0, 0]));
  const chips: Array<[number, number, number, number]> = [
    [-0.02, 0, 0.022, 0.014],
    [0.012, 0.003, 0.016, 0.012],
    [0.012, -0.007, 0.016, 0.005],
    [-0.038, 0, 0.007, 0.016],
  ];
  for (const [x, y, w, h] of chips) {
    group.add(roundedBox(w, h, 0.0014, materials.ceramic, 0.0006, [x, y, 0.0015]));
  }
  const label = labelPlane(
    0.045,
    0.014,
    labelTexture('NVMe 1 TB', ['M.2 2280 · PCIe 4.0'], {
      background: '#263440',
      ink: '#e7dfcc',
      accent: '#7bf0ff',
    }),
  );
  label.position.set(-0.002, -0.001, 0.0024);
  group.add(label);
  group.add(cylinder(0.0022, 0.0022, 0.0012, materials.steel, 12, [-0.036, 0, 0.001]));
  return group;
}

export function buildPsu(materials: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'psu';
  group.add(roundedBox(0.15, 0.086, 0.14, materials.blackPlastic, 0.004));
  // Etiqueta lateral.
  const label = labelPlane(
    0.11,
    0.06,
    labelTexture('FORJA 650', ['80+ BRONZE · MODULAR', '650 W CONTINUOS'], {
      background: '#202326',
      ink: '#ded8c8',
      accent: '#ff6a2b',
    }),
  );
  label.position.set(0.0752, 0.004, -0.018);
  label.rotation.y = Math.PI / 2;
  group.add(label);
  // Panel modular en +X.
  for (let i = 0; i < 3; i += 1) {
    const port = connectorBlock(materials, 0.03, 0.014, 0.008, 24, 'black');
    port.rotation.y = Math.PI / 2;
    port.position.set(0.077, -0.022 + i * 0.018, 0.04 - i * 0.032);
    group.add(port);
  }
  const smallPorts = [
    [0.077, -0.03, -0.045],
    [0.077, 0.025, 0.045],
  ] as const;
  for (const [x, y, z] of smallPorts) {
    const port = connectorBlock(materials, 0.022, 0.01, 0.007, 8, 'black');
    port.rotation.y = Math.PI / 2;
    port.position.set(x, y, z);
    group.add(port);
  }
  // Rejilla y ventilador inferior (orientado hacia abajo).
  const grille = mesh(
    new THREE.PlaneGeometry(0.12, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x222528,
      roughness: 0.8,
      alphaMap: materials.grille.alphaMap,
      transparent: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
    }),
    [0, -0.0435, -0.01],
  );
  grille.rotation.x = Math.PI / 2;
  group.add(grille);
  // Interruptor e IEC en la parte trasera.
  group.add(box(0.018, 0.012, 0.004, materials.blackPlasticGloss, [0.0, 0.02, -0.071]));
  group.add(box(0.026, 0.016, 0.006, materials.blackPlastic, [-0.04, -0.02, -0.071]));
  group.add(box(0.012, 0.006, 0.002, materials.steel, [-0.04, -0.02, -0.074]));
  // Tornillos de la carcasa.
  for (const [x, y] of [
    [-0.06, 0.032],
    [0.06, 0.032],
    [-0.06, -0.032],
    [0.06, -0.032],
  ] as const) {
    const bolt = screw(materials, { radius: 0.0018, length: 0.003 });
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(x, y, -0.073);
    group.add(bolt);
  }
  return group;
}

export function buildCableCoil(
  materials: MaterialLibrary,
  connector: 'atx24' | 'eps8' | 'pcie8',
  accent: number,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `cable-${connector}`;
  const wireMaterial = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.82, metalness: 0.02 });
  const coils = 3;
  for (let i = 0; i < coils; i += 1) {
    const coil = torus(0.035 + i * 0.003, 0.009, wireMaterial, 8, 32);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.008 + i * 0.004;
    group.add(coil);
  }
  // Mazo de cables que sale del rollo.
  for (let i = 0; i < 6; i += 1) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0018, 0.0018, 0.075, 6),
      wireMaterial,
    );
    cable.position.set(0.02 + i * 0.004, 0.014, 0.045);
    cable.rotation.z = Math.PI / 2 + (i - 3) * 0.06;
    group.add(cable);
  }
  const heads: Record<typeof connector, [number, number, number]> = {
    atx24: [0.07, 0.015, 0.055],
    eps8: [0.058, 0.014, 0.05],
    pcie8: [0.055, 0.014, 0.048],
  };
  const head = connectorBlock(
    materials,
    connector === 'atx24' ? 0.052 : 0.032,
    connector === 'atx24' ? 0.014 : 0.012,
    0.016,
    connector === 'atx24' ? 24 : 8,
    connector === 'atx24' ? 'black' : 'black',
  );
  head.position.set(...heads[connector]);
  group.add(head);
  // Brida.
  const tie = torus(0.013, 0.0018, materials.paper, 6, 20);
  tie.rotation.x = Math.PI / 2;
  tie.position.set(0.02, 0.019, 0.04);
  group.add(tie);
  return group;
}

export function buildScrewdriver(materials: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'screwdriver';
  // Eje +Z.
  const shaft = cylinder(0.0025, 0.0025, 0.1, materials.steel, 18, [0, 0, 0.055]);
  shaft.rotation.x = Math.PI / 2;
  group.add(shaft);
  const tip = box(0.006, 0.0012, 0.008, materials.steelDark, [0, 0, 0.108]);
  group.add(tip);
  const collar = cylinder(0.0048, 0.0048, 0.008, materials.aluminiumDark, 20);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = 0.006;
  group.add(collar);
  const handle = cylinder(0.011, 0.009, 0.062, materials.redAccent, 6, [0, 0, -0.028]);
  handle.rotation.x = Math.PI / 2;
  group.add(handle);
  const butt = cylinder(0.0095, 0.0095, 0.006, materials.blackPlastic, 24);
  butt.rotation.x = Math.PI / 2;
  butt.position.z = -0.061;
  group.add(butt);
  for (let i = 0; i < 6; i += 1) {
    const flute = box(0.002, 0.0012, 0.052, materials.blackPlastic);
    const a = (i / 6) * Math.PI * 2;
    flute.position.set(Math.cos(a) * 0.0102, Math.sin(a) * 0.0102, -0.028);
    flute.rotation.z = a;
    group.add(flute);
  }
  return group;
}

export function buildPasteSyringe(materials: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'paste';
  const barrel = cylinder(0.006, 0.006, 0.055, materials.paper, 24);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.015;
  group.add(barrel);
  const plunger = cylinder(0.0052, 0.0052, 0.03, materials.blackPlastic, 20);
  plunger.rotation.x = Math.PI / 2;
  plunger.position.z = -0.02;
  group.add(plunger);
  const cap = cylinder(0.004, 0.004, 0.008, materials.blackPlastic, 18);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.047;
  group.add(cap);
  const nozzle = cylinder(0.001, 0.0014, 0.012, materials.paper, 12);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = 0.057;
  group.add(nozzle);
  const label = labelPlane(
    0.032,
    0.014,
    labelTexture('MX-6', ['4 g · 6,5 W/mK'], {
      background: '#ded7c5',
      ink: '#202326',
      accent: '#c63f2a',
    }),
  );
  label.position.set(0, 0.0061, 0.015);
  label.rotation.x = -Math.PI / 2;
  group.add(label);
  return group;
}

export interface PasteBlobView {
  readonly group: THREE.Group;
}

/** Blob de pasta: se escala en Z al aplicar, sin recrear geometría. */
export function buildPasteBlob(materials: MaterialLibrary): PasteBlobView {
  const group = new THREE.Group();
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 20, 12), materials.thermalPaste);
  blob.scale.set(1.25, 1.1, 0.32);
  blob.castShadow = false;
  group.add(blob);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0026, 14, 8), materials.thermalPaste);
  dot.position.set(0.006, 0.004, 0);
  dot.scale.set(1, 0.9, 0.35);
  group.add(dot);
  group.scale.setScalar(0.001);
  return { group };
}

export function buildDeliveryBox(materials: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'delivery-box';
  const card = new THREE.MeshStandardMaterial({ color: 0x9b7b55, roughness: 0.9, metalness: 0 });
  const body = roundedBox(0.16, 0.09, 0.12, card, 0.003, [0, 0.045, 0]);
  group.add(body);
  for (const side of [-1, 1]) {
    const flap = box(0.16, 0.0025, 0.06, card, [0, 0.092, side * 0.06]);
    flap.rotation.x = side * 0.5;
    group.add(flap);
  }
  const label = labelPlane(
    0.07,
    0.035,
    labelTexture('BENCHCRAFT', ['PEDIDO A-114 · FRÁGIL'], {
      background: '#e2d8c3',
      ink: '#202326',
      accent: '#ff6a2b',
    }),
  );
  label.position.set(0, 0.055, 0.0605);
  group.add(label);
  const tape = box(0.03, 0.0008, 0.12, materials.paper, [0, 0.0915, 0]);
  group.add(tape);
  return group;
}
