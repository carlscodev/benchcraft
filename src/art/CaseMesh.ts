import * as THREE from 'three';
import type { MaterialLibrary } from './Materials';
import { labelTexture } from './Materials';
import {
  box,
  cylinder,
  fan,
  labelPlane,
  mesh,
  mergeStaticChildren,
  screw,
  ventSlats,
  type FanAssembly,
} from './Kit';

export const CASE = {
  width: 0.26,
  height: 0.48,
  depth: 0.46,
  glassX: 0.128,
  boardMount: new THREE.Vector3(-0.03, 0.005, -0.06),
  psuMount: new THREE.Vector3(-0.035, -0.162, -0.075),
} as const;

export interface ScrewAnchor {
  readonly index: number;
  readonly root: THREE.Group;
  readonly hitbox: THREE.Mesh;
}

export interface CableAnchors {
  readonly psu24: THREE.Vector3;
  readonly psuEps: THREE.Vector3;
  readonly psuPcie: THREE.Vector3;
}

function hitbox(width: number, height: number, depth: number, id: string): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ visible: false });
  const object = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  object.userData['interaction'] = id;
  object.userData['hitbox'] = true;
  return object;
}

export class CaseMesh {
  readonly root = new THREE.Group();
  readonly panelPivot = new THREE.Group();
  readonly motherboardMount = new THREE.Group();
  readonly psuMount = new THREE.Group();
  readonly panelScrews: ScrewAnchor[] = [];
  readonly fans: FanAssembly[] = [];
  readonly powerButton = new THREE.Group();
  readonly cableAnchors: CableAnchors;
  readonly stickerTexture: THREE.CanvasTexture;

  private readonly materials: MaterialLibrary;
  private readonly powerLed: THREE.Mesh;
  private readonly panelHitbox: THREE.Mesh;
  private readonly powerHitbox: THREE.Mesh;
  private readonly psuBoardMount: THREE.Group;
  private readonly boardScrewHitboxes: THREE.Mesh[] = [];
  private powered = false;
  private openProgress = 0;

  constructor(materials: MaterialLibrary) {
    this.materials = materials;
    this.root.name = 'case';
    this.buildShell();
    this.buildInterior();
    this.buildGlassPanel();
    this.buildTopAndFront();
    this.buildRear();
    this.buildFeet();

    this.motherboardMount.position.copy(CASE.boardMount);
    this.motherboardMount.rotation.y = Math.PI / 2;
    this.root.add(this.motherboardMount);

    this.psuMount.position.copy(CASE.psuMount);
    this.root.add(this.psuMount);

    this.psuBoardMount = new THREE.Group();
    this.psuBoardMount.name = 'psu-bay';
    this.root.add(this.psuBoardMount);

    this.cableAnchors = {
      psu24: new THREE.Vector3(0.041, -0.152, -0.142),
      psuEps: new THREE.Vector3(0.041, -0.148, -0.108),
      psuPcie: new THREE.Vector3(0.041, -0.145, -0.05),
    };

    // Hitboxes de tornillos de placa (se activan cuando la placa está montada).
    for (let i = 0; i < 4; i += 1) {
      const hb = hitbox(0.035, 0.035, 0.035, `mb-screw-${i}`);
      const signX = i % 2 === 0 ? -1 : 1;
      const signY = i < 2 ? 1 : -1;
      hb.position.set(0.006, signY * 0.107, signX * 0.142);
      hb.rotation.y = Math.PI / 2;
      hb.position.add(CASE.boardMount);
      hb.rotation.y = Math.PI / 2;
      this.root.add(hb);
      this.boardScrewHitboxes.push(hb);
    }

    this.stickerTexture = labelTexture('HIERRO NORTE · VELA M2', ['CASE / MID TOWER', 'ATX · mATX', 'No cubrir filtros'], {
      background: '#d8d2c2',
      ink: '#16181a',
      accent: '#c63f2a',
    });
    const sticker = labelPlane(0.11, 0.055, this.stickerTexture);
    sticker.position.set(-0.131, -0.185, 0.03);
    sticker.rotation.y = -Math.PI / 2;
    this.root.add(sticker);

    this.powerLed = new THREE.Mesh(new THREE.CircleGeometry(0.0036, 20), materials.ledCyan);
    this.powerLed.position.set(-0.103, 0.2425, 0.142);
    this.powerLed.rotation.x = -Math.PI / 2;
    this.powerLed.layers.enable(1);
    this.powerLed.userData['noMerge'] = true;
    this.root.add(this.powerLed);

    this.powerButton.position.set(0.025, 0.2415, 0.15);
    this.powerHitbox = hitbox(0.055, 0.02, 0.055, 'power-button');
    this.powerHitbox.position.set(0.025, 0.25, 0.15);
    this.root.add(this.powerHitbox);
    this.buildPowerButton();

    this.panelHitbox = hitbox(0.06, 0.5, 0.46, 'open-panel');
    this.panelHitbox.position.set(0.1, 0, 0);
    this.root.add(this.panelHitbox);

    // Entrar al modo mesa desde la primera persona.
    const enter = hitbox(0.42, 0.62, 0.56, 'enter-bench');
    enter.position.set(0.02, 0.01, 0);
    this.root.add(enter);

    // Cerrar el panel desde el propio panel abierto.
    const closePanel = hitbox(0.05, 0.38, 0.34, 'close-panel');
    closePanel.position.set(0.02, 0, -(CASE.depth / 2 - 0.012) - 0.1);
    this.panelPivot.add(closePanel);
    mergeStaticChildren(this.root);
    mergeStaticChildren(this.panelPivot);
  }

  private buildShell(): void {
    const m = this.materials;
    const { width: W, height: H, depth: D } = CASE;
    // Chapa estructural.
    this.root.add(box(0.012, H, D, m.steelDark, [-W / 2 + 0.006, 0, 0]));
    this.root.add(box(W, 0.012, D, m.steelDark, [0, -H / 2 + 0.006, 0]));
    this.root.add(box(W, 0.012, D, m.steelDark, [0, H / 2 - 0.006, 0]));
    this.root.add(box(W, H, 0.01, m.steelDark, [0, 0, -D / 2 + 0.005]));
    this.root.add(box(W, H, 0.01, m.steelDark, [0, 0, D / 2 - 0.005]));

    // Costillas verticales y bandeja de placa.
    this.root.add(box(0.006, H - 0.02, 0.02, m.steel, [W / 2 - 0.02, 0, -D / 2 + 0.015]));
    this.root.add(box(0.006, H - 0.02, 0.02, m.steel, [W / 2 - 0.02, 0, D / 2 - 0.015]));
    this.root.add(box(0.004, 0.28, 0.36, m.steelDark, [-0.043, 0.02, -0.06]));
    this.root.add(box(0.004, 0.07, 0.12, m.steelDark, [-0.043, -0.1, 0.06]));

    // Separadores de la placa.
    const corners: Array<[number, number]> = [
      [-0.145, 0.108],
      [0.145, 0.108],
      [-0.145, -0.108],
      [0.145, -0.108],
    ];
    for (const [zLocal, y] of corners) {
      const standoff = cylinder(0.005, 0.005, 0.004, m.steel, 12);
      standoff.rotation.z = Math.PI / 2;
      standoff.position.set(-0.037, CASE.boardMount.y + y, CASE.boardMount.z - zLocal);
      this.root.add(standoff);
    }

    // Pasacables de goma.
    for (const [z, y, rot] of [
      [0.05, -0.02, 0],
      [-0.14, -0.04, 0.2],
      [0.08, -0.1, 0],
    ] as const) {
      const grommet = box(0.01, 0.032, 0.055, m.rubber, [-0.046, y, z]);
      grommet.rotation.x = rot;
      this.root.add(grommet);
      const slot = box(0.012, 0.018, 0.04, m.blackPlastic, [-0.047, y, z]);
      slot.rotation.x = rot;
      this.root.add(slot);
    }

    // Riel de la fuente y topes.
    this.root.add(box(0.22, 0.004, 0.16, m.steelDark, [-0.02, -0.118, -0.075]));
    this.root.add(box(0.006, 0.03, 0.18, m.steel, [0.07, -0.19, -0.075]));
  }

  private buildInterior(): void {
    const m = this.materials;
    // Placa trasera de la zona inferior con recorte para ver la fuente.
    this.root.add(box(0.24, 0.005, 0.34, m.blackPlastic, [0, -0.235 + 0.01, -0.02]));
    // Cubierta superior de la fuente: deja la etiqueta visible por el lateral.
    this.root.add(box(0.22, 0.006, 0.16, m.steelDark, [-0.005, -0.113, -0.08]));
    // Ventilador trasero y frontal.
    const rear = fan(m, 0.12);
    rear.group.rotation.y = Math.PI;
    rear.group.position.set(0, 0.12, -CASE.depth / 2 + 0.04);
    this.root.add(rear.group);
    this.fans.push(rear);

    const frontA = fan(m, 0.12, true);
    frontA.group.position.set(0, 0.075, CASE.depth / 2 - 0.055);
    this.root.add(frontA.group);
    this.fans.push(frontA);
    const frontB = fan(m, 0.12, true);
    frontB.group.position.set(0, -0.06, CASE.depth / 2 - 0.055);
    this.root.add(frontB.group);
    this.fans.push(frontB);

    // Filtro de polvo y marco frontal.
    const filter = mesh(
      new THREE.PlaneGeometry(0.235, 0.34),
      new THREE.MeshStandardMaterial({
        color: 0x1b1d20,
        roughness: 0.94,
        transparent: true,
        alphaMap: this.materials.grille.alphaMap,
        alphaTest: 0.2,
        side: THREE.DoubleSide,
      }),
      [0, 0.005, CASE.depth / 2 - 0.008],
    );
    this.root.add(filter);

    // Tira LED tenue en el borde superior.
    const strip = box(0.16, 0.0018, 0.0018, m.ledCyan, [0.02, 0.226, -0.1]);
    strip.castShadow = false;
    strip.layers.enable(1);
    this.root.add(strip);

    // Herrajes y etiquetas de la fuente.
    this.root.add(box(0.002, 0.028, 0.03, m.steel, [0.074, -0.19, 0.06]));
    const psuLabel = labelPlane(
      0.1,
      0.045,
      labelTexture('FORJA 650', ['80+ BRONZE', '650 W · MODULAR'], {
        background: '#202326',
        ink: '#ded8c8',
        accent: '#ff6a2b',
      }),
    );
    psuLabel.position.set(0.0728, -0.168, -0.075);
    psuLabel.rotation.y = Math.PI / 2;
    this.root.add(psuLabel);
  }

  private buildGlassPanel(): void {
    const m = this.materials;
    const { depth: D } = CASE;
    this.panelPivot.position.set(CASE.glassX, 0, D / 2 - 0.012);
    this.root.add(this.panelPivot);

    const panelCenterZ = -(D / 2 - 0.012);
    const glass = box(0.005, 0.442, D - 0.035, m.glass, [0, 0, panelCenterZ]);
    glass.castShadow = false;
    this.panelPivot.add(glass);

    const frameMaterial = m.aluminiumDark;
    this.panelPivot.add(box(0.014, 0.012, D - 0.02, frameMaterial, [0.001, 0.225, panelCenterZ]));
    this.panelPivot.add(box(0.014, 0.012, D - 0.02, frameMaterial, [0.001, -0.225, panelCenterZ]));
    this.panelPivot.add(box(0.014, 0.44, 0.012, frameMaterial, [0.001, 0, -D + 0.03]));
    this.panelPivot.add(box(0.014, 0.44, 0.012, frameMaterial, [0.001, 0, -0.006]));
    // Tirador.
    this.panelPivot.add(box(0.01, 0.05, 0.018, m.blackPlastic, [0.013, 0.1, -D + 0.055]));

    for (let i = 0; i < 2; i += 1) {
      const root = screw(m, { radius: 0.0045, length: 0.008, thumbscrew: true });
      root.rotation.z = -Math.PI / 2;
      root.position.set(0.012, i === 0 ? 0.175 : -0.175, -D + 0.055);
      this.panelPivot.add(root);
      const hb = hitbox(0.04, 0.04, 0.04, `panel-screw-${i}`);
      hb.position.copy(root.position);
      hb.position.x += 0.02;
      hb.userData['screwIndex'] = i;
      this.panelPivot.add(hb);
      this.panelScrews.push({ index: i, root, hitbox: hb });
    }
  }

  private buildTopAndFront(): void {
    const m = this.materials;
    const { width: W, depth: D, height: H } = CASE;
    // Rejilla superior.
    const top = ventSlats(W - 0.04, D - 0.12, 11, m.blackPlastic, 'x');
    top.position.set(0, H / 2 + 0.002, -0.03);
    top.rotation.x = -Math.PI / 2;
    this.root.add(top);
    this.root.add(box(W - 0.01, 0.004, 0.02, m.steel, [0, H / 2 + 0.002, D / 2 - 0.03]));

    // Frontal con montantes y rejilla de barras.
    this.root.add(box(0.015, H - 0.03, 0.018, m.steel, [-W / 2 + 0.016, 0, D / 2 - 0.01]));
    this.root.add(box(0.015, H - 0.03, 0.018, m.steel, [W / 2 - 0.016, 0, D / 2 - 0.01]));
    const slats = ventSlats(W - 0.04, H - 0.05, 15, m.steelDark, 'y');
    slats.position.set(0, 0, D / 2 + 0.002);
    this.root.add(slats);
    this.root.add(box(W - 0.02, 0.02, 0.02, m.blackPlastic, [0, H / 2 - 0.02, D / 2 - 0.005]));
  }

  private buildRear(): void {
    const m = this.materials;
    const { width: W, depth: D, height: H } = CASE;
    // Recorte de I/O y rejilla del ventilador trasero.
    this.root.add(box(0.09, 0.052, 0.004, m.blackPlastic, [-0.02, 0.126, -D / 2 - 0.001]));
    const rearGrille = mesh(
      new THREE.PlaneGeometry(0.13, 0.13),
      new THREE.MeshStandardMaterial({
        color: 0x24272a,
        roughness: 0.7,
        metalness: 0.4,
        alphaMap: m.grille.alphaMap,
        transparent: true,
        alphaTest: 0.3,
        side: THREE.DoubleSide,
      }),
      [0, 0.12, -D / 2 - 0.006],
    );
    rearGrille.rotation.y = Math.PI;
    this.root.add(rearGrille);

    // Tapas PCIe y tornillos.
    for (let i = 0; i < 4; i += 1) {
      this.root.add(box(0.11, 0.013, 0.005, m.steel, [0.045, -0.045 - i * 0.024, -D / 2 - 0.004]));
      const screwHead = cylinder(0.003, 0.003, 0.003, m.steel, 10);
      screwHead.rotation.x = Math.PI / 2;
      screwHead.position.set(-0.025, -0.045 - i * 0.024, -D / 2 - 0.007);
      this.root.add(screwHead);
    }
    for (let i = 0; i < 3; i += 1) {
      const plate = box(0.11, 0.012, 0.004, m.steelDark, [0.045, -0.145 - i * 0.022, -D / 2 - 0.004]);
      this.root.add(plate);
    }

    // Puertos I/O reales (dos USB, audio, RJ45) visibles por detrás.
    const io = new THREE.Group();
    io.position.set(-0.02, 0.116, -D / 2 - 0.012);
    const portMat = m.steel;
    io.add(box(0.016, 0.006, 0.012, portMat, [-0.026, 0.012, 0]));
    io.add(box(0.016, 0.006, 0.012, portMat, [-0.002, 0.012, 0]));
    io.add(box(0.016, 0.006, 0.012, portMat, [0.022, 0.012, 0]));
    io.add(box(0.012, 0.008, 0.012, portMat, [0.021, -0.008, 0]));
    io.add(box(0.012, 0.01, 0.012, portMat, [-0.018, -0.008, 0]));
    io.add(box(0.018, 0.012, 0.012, portMat, [0.045, -0.008, 0]));
    this.root.add(io);

    // Tornillos de la tapa trasera.
    for (const [x, y] of [
      [-W / 2 + 0.02, H / 2 - 0.03],
      [-W / 2 + 0.02, -H / 2 + 0.03],
      [W / 2 - 0.02, H / 2 - 0.03],
    ] as const) {
      const bolt = screw(m, { radius: 0.0024, length: 0.004 });
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, y, -D / 2 - 0.008);
      this.root.add(bolt);
    }
  }

  private buildPowerButton(): void {
    const m = this.materials;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0025, 10, 30), m.aluminium);
    ring.rotation.x = -Math.PI / 2;
    this.root.add(ring);
    ring.position.set(0.025, 0.2415, 0.15);
    const cap = cylinder(0.0095, 0.0095, 0.003, m.blackPlasticGloss, 28);
    cap.position.set(0.025, 0.244, 0.15);
    this.powerButton.add(cap);
    // Símbolo de encendido dibujado con dos arcos y una barra.
    const glyph = new THREE.Mesh(
      new THREE.RingGeometry(0.0038, 0.0048, 24, 1, Math.PI * 0.25, Math.PI * 1.5),
      m.ledCyan,
    );
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.set(0.025, 0.2458, 0.15);
    glyph.layers.enable(1);
    glyph.userData['noMerge'] = true;
    this.root.add(glyph);
    const bar = box(0.0012, 0.0008, 0.0045, m.ledCyan, [0.025, 0.2458, 0.146]);
    bar.layers.enable(1);
    this.root.add(bar);
    this.root.add(this.powerButton);
  }

  private buildFeet(): void {
    const m = this.materials;
    for (const x of [-0.09, 0.09]) {
      for (const z of [-0.16, 0.16]) {
        this.root.add(cylinder(0.012, 0.014, 0.012, m.rubber, 16, [x, -CASE.height / 2 - 0.006, z]));
      }
    }
  }

  /** 0 = cerrado, 1 = abierto. */
  setPanelOpen(progress: number): void {
    this.openProgress = Math.min(1, Math.max(0, progress));
    const ease = this.openProgress * this.openProgress * (3 - 2 * this.openProgress);
    this.panelPivot.rotation.y = -1.92 * ease;
  }

  get panelOpenAmount(): number {
    return this.openProgress;
  }

  setScrewVisible(index: number, visible: boolean): void {
    const anchor = this.panelScrews[index];
    if (anchor) anchor.root.visible = visible;
  }

  setPowered(powered: boolean, fault = false): void {
    this.powered = powered;
    const material = fault ? this.materials.ledRed : this.materials.ledCyan;
    this.powerLed.material = material;
    this.powerLed.visible = powered || fault;
    const glyph = this.root.children.find(
      (child) => child instanceof THREE.Mesh && child.geometry instanceof THREE.RingGeometry,
    );
    if (glyph && glyph instanceof THREE.Mesh) {
      glyph.material = powered ? this.materials.ledCyan : this.materials.steelDark;
    }
  }

  setBoardScrewHitboxes(enabled: boolean): void {
    for (const hb of this.boardScrewHitboxes) {
      hb.userData['enabled'] = enabled;
    }
  }

  setPanelHitbox(enabled: boolean): void {
    this.panelHitbox.userData['enabled'] = enabled;
  }

  setPowerHitbox(enabled: boolean): void {
    this.powerHitbox.userData['enabled'] = enabled;
  }

  get psuBoardMountGroup(): THREE.Group {
    return this.psuBoardMount;
  }

  get boardScrewTargets(): readonly THREE.Mesh[] {
    return this.boardScrewHitboxes;
  }

  update(dt: number, fanRpm: number, gpuRpm = 0): void {
    const speed = (fanRpm / 60) * Math.PI * 2;
    for (const assembly of this.fans) {
      assembly.rotor.rotation.z += speed * dt;
    }
    const ledPulse = this.powered ? 0.85 + Math.sin(performance.now() * 0.0016) * 0.15 : 0.25;
    (this.materials.ledCyan as THREE.MeshStandardMaterial).emissiveIntensity = 2.4 * ledPulse;
    if (gpuRpm > 0) {
      // El ventilador de la GPU se anima desde su propio componente; aquí sólo
      // se mantiene la referencia para el gobernador.
    }
  }
}
