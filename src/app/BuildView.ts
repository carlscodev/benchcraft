import * as THREE from 'three';
import { LAYOUT, BENCH_TOP } from '../config/layout';
import type { BuildSnapshot } from '../hardware/BuildState';
import { emptyBuildState } from '../hardware/BuildState';
import { BOARD } from '../art/MotherboardMesh';
import { MotherboardMesh } from '../art/MotherboardMesh';
import { CaseMesh, CASE } from '../art/CaseMesh';
import { CableSystem } from '../hardware/Cables';
import type { CableConnector } from '../hardware/Catalog';
import { SCREW_SPECS, createScrew, stepScrew, type ScrewSpec, type ScrewState } from '../hardware/Screws';
import type { MaterialLibrary } from '../art/Materials';
import {
  buildCableCoil,
  buildCooler,
  buildCpu,
  buildDeliveryBox,
  buildGpu,
  buildM2,
  buildPasteBlob,
  buildPasteSyringe,
  buildPsu,
  buildRam,
  buildScrewdriver,
} from '../art/ComponentsMesh';
import { screw as screwMesh } from '../art/Kit';

export type PartKey =
  | 'motherboard'
  | 'cpu'
  | 'cooler'
  | 'ram0'
  | 'ram1'
  | 'm2'
  | 'gpu'
  | 'psu'
  | 'atx24'
  | 'eps8'
  | 'pcie8';

export const PART_KEYS: readonly PartKey[] = [
  'motherboard',
  'cpu',
  'cooler',
  'ram0',
  'ram1',
  'm2',
  'gpu',
  'psu',
  'atx24',
  'eps8',
  'pcie8',
];

export const CABLE_KEYS: readonly CableConnector[] = ['atx24', 'eps8', 'pcie8'];

export interface ScrewUpdate {
  readonly turned: boolean;
  readonly progress: number;
  readonly justSeated: boolean;
  readonly justLoosened: boolean;
  readonly seated: boolean;
}

interface PartView {
  readonly key: PartKey;
  readonly root: THREE.Object3D;
  readonly trayPosition: THREE.Vector3;
  readonly trayQuaternion: THREE.Quaternion;
  readonly targetParent: THREE.Object3D;
  readonly hitbox: THREE.Mesh;
  installed: boolean;
  available: boolean;
}

interface Tween {
  readonly owner: PartView;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  startPosition: THREE.Vector3;
  startQuaternion: THREE.Quaternion;
  progress: number;
  duration: number;
  stow: boolean;
  onDone?: () => void;
}

interface ScrewEntry {
  readonly id: string;
  readonly root: THREE.Object3D;
  readonly spec: ScrewSpec;
  readonly field: 'panel' | 'motherboard' | 'cooler' | 'psu' | 'gpu' | 'm2';
  state: ScrewState;
  readonly panel: boolean;
}

const HELD_POSE: Record<PartKey, { position: THREE.Vector3; rotation: THREE.Euler }> = {
  motherboard: { position: new THREE.Vector3(0.17, -0.2, -0.62), rotation: new THREE.Euler(0.32, 0.42, 0.1) },
  cpu: { position: new THREE.Vector3(0.1, -0.08, -0.3), rotation: new THREE.Euler(0.4, 0.2, 0) },
  cooler: { position: new THREE.Vector3(0.2, -0.25, -0.58), rotation: new THREE.Euler(0.18, -0.5, 0.1) },
  ram0: { position: new THREE.Vector3(0.13, -0.13, -0.36), rotation: new THREE.Euler(0.3, 0.2, 0.1) },
  ram1: { position: new THREE.Vector3(0.13, -0.13, -0.36), rotation: new THREE.Euler(0.3, 0.2, 0.1) },
  m2: { position: new THREE.Vector3(0.11, -0.08, -0.29), rotation: new THREE.Euler(0.22, 0.3, 0) },
  gpu: { position: new THREE.Vector3(0.15, -0.24, -0.6), rotation: new THREE.Euler(0.12, 0.16, 0) },
  psu: { position: new THREE.Vector3(0.18, -0.24, -0.6), rotation: new THREE.Euler(0.2, 0.52, 0) },
  atx24: { position: new THREE.Vector3(0.11, -0.13, -0.34), rotation: new THREE.Euler(0.3, 0.2, 0.1) },
  eps8: { position: new THREE.Vector3(0.11, -0.13, -0.34), rotation: new THREE.Euler(0.3, 0.2, 0.1) },
  pcie8: { position: new THREE.Vector3(0.11, -0.13, -0.34), rotation: new THREE.Euler(0.3, 0.2, 0.1) },
};

function makeHitbox(
  id: string,
  width: number,
  height: number,
  depth: number,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.userData['interaction'] = id;
  hit.userData['hitbox'] = true;
  if (position) hit.position.set(...position);
  return hit;
}

export class BuildView {
  readonly root = new THREE.Group();
  private readonly materials: MaterialLibrary;
  private readonly camera: THREE.PerspectiveCamera;
  readonly caseMesh: CaseMesh;
  readonly motherboard: MotherboardMesh;
  readonly cooler: ReturnType<typeof buildCooler>;
  readonly ram: readonly [ReturnType<typeof buildRam>, ReturnType<typeof buildRam>];
  readonly m2: THREE.Group;
  readonly gpu: ReturnType<typeof buildGpu>;
  readonly psu: THREE.Group;
  readonly cables: CableSystem;
  readonly parts = new Map<PartKey, PartView>();
  screwdriverView!: THREE.Group;
  pasteView!: THREE.Group;
  screwdriverProp!: THREE.Group;
  pasteProp!: THREE.Group;
  ringMaterial!: THREE.MeshBasicMaterial;
  pasteBlob!: THREE.Group;
  deliveryBox!: THREE.Group;
  deliveryHitbox!: THREE.Mesh;
  private readonly screws = new Map<string, ScrewEntry>();
  private readonly rings = new Map<PartKey, THREE.Mesh[]>();
  private held: PartKey | null = null;
  private panelOpen = false;
  private panelProgress = 0;
  private panelTarget = 0;
  private time = 0;
  private pasteProgress = 0;
  private deliveryPartId: string | null = null;
  private tween: Tween | null = null;
  private workbenchActive = false;
  hasScrewdriver = false;
  hasPaste = false;

  constructor(materials: MaterialLibrary, camera: THREE.PerspectiveCamera) {
    this.materials = materials;
    this.camera = camera;
    this.caseMesh = new CaseMesh(materials);
    this.motherboard = new MotherboardMesh(materials);
    this.cooler = buildCooler(materials);
    this.ram = [buildRam(materials, 0), buildRam(materials, 1)];
    this.m2 = buildM2(materials);
    this.gpu = buildGpu(materials);
    this.psu = buildPsu(materials);
    this.root.name = 'build';
    this.caseMesh.root.position.copy(LAYOUT.case.position);
    this.caseMesh.root.rotation.y = Math.PI;
    this.root.add(this.caseMesh.root);

    const cableEnd = (local: THREE.Vector3): { caseLocal: THREE.Vector3; orientation: THREE.Quaternion } => ({
      caseLocal: new THREE.Vector3(
        CASE.boardMount.x + local.z,
        CASE.boardMount.y + local.y,
        CASE.boardMount.z - local.x,
      ),
      orientation: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(1, 0, 0),
      ),
    });
    this.cables = new CableSystem(
      materials,
      {
        atx24: this.caseMesh.cableAnchors.psu24.clone(),
        eps8: this.caseMesh.cableAnchors.psuEps.clone(),
        pcie8: this.caseMesh.cableAnchors.psuPcie.clone(),
      },
      {
        atx24: cableEnd(BOARD.atx24),
        eps8: cableEnd(BOARD.eps8),
        pcie8: cableEnd(BOARD.gpuPower),
      },
    );
    this.caseMesh.root.add(this.cables.group);

    const mbPart = this.addPart('motherboard', this.motherboard.root, LAYOUT.parts.motherboard, new THREE.Euler(-Math.PI / 2, 0, 0), {
      hitbox: [0.34, 0.29, 0.06, [0, 0, 0.02]],
      targetParent: this.caseMesh.motherboardMount,
    });
    mbPart.root.name = 'part-motherboard';

    this.addPart('cpu', buildCpu(materials).group, LAYOUT.parts.cpu, new THREE.Euler(-Math.PI / 2, 0, 0), {
      hitbox: [0.075, 0.075, 0.035, [0, 0, 0.004]],
      targetParent: this.motherboard.cpuMount,
    });
    this.addPart('cooler', this.cooler.group, LAYOUT.parts.cooler, new THREE.Euler(-Math.PI / 2, 0.35, 0), {
      hitbox: [0.17, 0.15, 0.16, [0, 0.04, 0.05]],
      targetParent: this.motherboard.coolerMount,
    });
    this.addPart('ram0', this.ram[0].group, LAYOUT.parts.ram0, new THREE.Euler(-Math.PI / 2, 0, 0), {
      hitbox: [0.04, 0.15, 0.04, [0, 0.0675, 0]],
      targetParent: this.motherboard.ramMounts[0] ?? this.motherboard.root,
    });
    this.addPart('ram1', this.ram[1].group, LAYOUT.parts.ram1, new THREE.Euler(-Math.PI / 2, 0, 0), {
      hitbox: [0.04, 0.15, 0.04, [0, 0.0675, 0]],
      targetParent: this.motherboard.ramMounts[1] ?? this.motherboard.root,
    });
    this.addPart('m2', this.m2, LAYOUT.parts.m2, new THREE.Euler(-Math.PI / 2, 0, 0), {
      hitbox: [0.11, 0.05, 0.03, [0, 0, 0]],
      targetParent: this.motherboard.m2Mount,
    });
    this.addPart('gpu', this.gpu.group, LAYOUT.parts.gpu, new THREE.Euler(-Math.PI / 2, 0, 0.12), {
      hitbox: [0.33, 0.13, 0.09, [-0.14, 0, 0.03]],
      targetParent: this.motherboard.gpuMount,
    });
    this.addPart('psu', this.psu, LAYOUT.parts.psu, new THREE.Euler(0, 0, 0), {
      hitbox: [0.17, 0.11, 0.16, [0, 0, 0]],
      targetParent: this.caseMesh.psuMount,
    });

    const coilColors: Record<CableConnector, number> = { atx24: 0x17191c, eps8: 0x1d2023, pcie8: 0x23262a };
    for (const connector of CABLE_KEYS) {
      const coil = buildCableCoil(materials, connector, coilColors[connector]);
      const pos = LAYOUT.parts[connector];
      const view = this.addPart(connector, coil, pos, new THREE.Euler(0, connector === 'atx24' ? 0.2 : 0.5, 0), {
        hitbox: [0.13, 0.06, 0.13, [0.02, 0.01, 0.02]],
        targetParent: this.motherboard.root,
      });
      view.root.name = `part-${connector}`;
    }

    // Hitbox de la placa vacía y de la bahía de la fuente.
    const mbSocket = makeHitbox('socket-motherboard', 0.35, 0.29, 0.06, [0, 0, 0.03]);
    this.caseMesh.motherboardMount.add(mbSocket);
    const psuSocket = makeHitbox('socket-psu', 0.17, 0.11, 0.17, [0, 0, 0.01]);
    this.caseMesh.psuMount.add(psuSocket);

    this.setupScrews();
    this.setupRings();
    this.setupTools();
    this.setupPasteBlob();
    this.deliveryBox = buildDeliveryBox(materials);
    this.deliveryBox.position.set(2.94, BENCH_TOP, -0.72);
    this.deliveryBox.visible = false;
    this.deliveryHitbox = makeHitbox('open-delivery', 0.24, 0.18, 0.2, [0, 0.09, 0]);
    this.deliveryHitbox.userData['enabled'] = false;
    this.deliveryBox.add(this.deliveryHitbox);
    this.root.add(this.deliveryBox);

    this.reset(emptyBuildState(), () => true);
  }

  private addPart(
    key: PartKey,
    root: THREE.Object3D,
    trayPosition: THREE.Vector3,
    trayRotation: THREE.Euler,
    options: {
      hitbox: [number, number, number, THREE.Vector3Tuple];
      targetParent: THREE.Object3D;
    },
  ): PartView {
    const hitbox = makeHitbox(`take-${key}`, ...options.hitbox);
    root.add(hitbox);
    root.visible = false;
    this.root.add(root);
    const view: PartView = {
      key,
      root,
      trayPosition: trayPosition.clone(),
      trayQuaternion: new THREE.Quaternion().setFromEuler(trayRotation),
      targetParent: options.targetParent,
      hitbox,
      installed: false,
      available: false,
    };
    this.parts.set(key, view);
    return view;
  }

  private setupScrews(): void {
    const add = (
      id: string,
      root: THREE.Object3D,
      spec: ScrewSpec,
      field: ScrewEntry['field'],
      panel: boolean,
    ): void => {
      this.screws.set(id, { id, root, spec, field, state: panel ? createSeatedScrew() : createScrew(), panel });
    };
    this.caseMesh.panelScrews.forEach((anchor, index) => {
      add(`panel-screw-${index}`, anchor.root, SCREW_SPECS.panel, 'panel', true);
    });
    this.motherboard.screws.forEach((anchor, index) => {
      add(`mb-screw-${index}`, anchor.root, SCREW_SPECS.motherboard, 'motherboard', false);
    });
    this.cooler.screws.forEach((root, index) => {
      add(`cooler-screw-${index}`, root, SCREW_SPECS.cooler, 'cooler', false);
      const hit = makeHitbox(`cooler-screw-${index}`, 0.04, 0.04, 0.04, [-0.032 + index * 0.064, -0.038, 0.03]);
      this.motherboard.coolerMount.add(hit);
    });
    for (let index = 0; index < 4; index += 1) {
      const sx = index % 2 === 0 ? -1 : 1;
      const sy = index < 2 ? 1 : -1;
      const root = screwMesh(this.materials, { radius: 0.0024, length: 0.004 });
      root.rotation.z = -Math.PI / 2;
      root.position.set(0.078, sy * 0.028, sx * 0.048);
      root.visible = false;
      this.caseMesh.psuMount.add(root);
      add(`psu-screw-${index}`, root, SCREW_SPECS.psu, 'psu', false);
      const hit = makeHitbox(`psu-screw-${index}`, 0.045, 0.045, 0.045, [0.09, sy * 0.028, sx * 0.048]);
      this.caseMesh.psuMount.add(hit);
    }
    const gpuScrew = screwMesh(this.materials, { radius: 0.0024, length: 0.004 });
    gpuScrew.rotation.z = -Math.PI / 2;
    gpuScrew.position.set(0.012, 0.045, 0.02);
    gpuScrew.visible = false;
    this.motherboard.gpuMount.add(gpuScrew);
    add('gpu-screw', gpuScrew, SCREW_SPECS.gpuBracket, 'gpu', false);
    const gpuHit = makeHitbox('gpu-screw', 0.04, 0.04, 0.04, [0.012, 0.045, 0.02]);
    this.motherboard.gpuMount.add(gpuHit);

    const m2Screw = screwMesh(this.materials, { radius: 0.0018, length: 0.003 });
    m2Screw.rotation.x = Math.PI / 2;
    m2Screw.position.set(-0.036, BOARD.m2.y, 0.007);
    m2Screw.visible = false;
    this.motherboard.root.add(m2Screw);
    add('m2-screw', m2Screw, SCREW_SPECS.m2, 'm2', false);
    const m2Hit = makeHitbox('m2-screw', 0.03, 0.03, 0.03, [-0.036, BOARD.m2.y, 0.02]);
    this.motherboard.root.add(m2Hit);
  }

  private setupRings(): void {
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x7bf0ff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.ringMaterial.blending = THREE.AdditiveBlending;
    const addRing = (
      key: PartKey,
      parent: THREE.Object3D,
      position: THREE.Vector3Tuple,
      radius: number,
      rotation: THREE.EulerTuple = [0, 0, 0],
    ): void => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius, 40), this.ringMaterial);
      ring.position.set(...position);
      ring.rotation.set(...rotation);
      ring.layers.enable(1);
      ring.visible = false;
      parent.add(ring);
      const list = this.rings.get(key) ?? [];
      list.push(ring);
      this.rings.set(key, list);
    };
    addRing('motherboard', this.caseMesh.motherboardMount, [0, 0, 0.04], 0.115);
    addRing('cpu', this.motherboard.cpuMount, [0, 0, 0.006], 0.028);
    addRing('cooler', this.motherboard.coolerMount, [0, 0, 0.05], 0.052);
    addRing('ram0', this.motherboard.ramMounts[0] ?? this.motherboard.root, [0, 0.09, 0.025], 0.033);
    addRing('ram1', this.motherboard.ramMounts[1] ?? this.motherboard.root, [0, 0.09, 0.025], 0.033);
    addRing('m2', this.motherboard.m2Mount, [0, 0, 0.01], 0.032);
    addRing('gpu', this.motherboard.gpuMount, [0, 0, 0.06], 0.06);
    addRing('psu', this.caseMesh.psuMount, [0.085, 0, 0], 0.07, [0, Math.PI / 2, 0]);
    addRing('atx24', this.motherboard.root, [BOARD.atx24.x, BOARD.atx24.y, BOARD.atx24.z + 0.02], 0.025);
    addRing('eps8', this.motherboard.root, [BOARD.eps8.x, BOARD.eps8.y, BOARD.eps8.z + 0.02], 0.022);
    addRing('pcie8', this.motherboard.root, [BOARD.gpuPower.x, BOARD.gpuPower.y, BOARD.gpuPower.z + 0.02], 0.022);
  }

  private setupTools(): void {
    this.screwdriverProp = buildScrewdriver(this.materials);
    this.screwdriverProp.position.set(
      LAYOUT.parts.screwdriver.x,
      BENCH_TOP + 0.016,
      LAYOUT.parts.screwdriver.z,
    );
    this.screwdriverProp.rotation.y = 1.15;
    this.screwdriverProp.add(makeHitbox('take-screwdriver', 0.24, 0.05, 0.05));
    this.root.add(this.screwdriverProp);

    this.pasteProp = buildPasteSyringe(this.materials);
    this.pasteProp.position.set(LAYOUT.parts.paste.x, BENCH_TOP + 0.012, LAYOUT.parts.paste.z);
    this.pasteProp.rotation.y = 0.7;
    this.pasteProp.add(makeHitbox('take-paste', 0.1, 0.035, 0.1));
    this.root.add(this.pasteProp);

    this.screwdriverView = buildScrewdriver(this.materials);
    this.screwdriverView.position.set(0.19, -0.17, -0.34);
    this.screwdriverView.rotation.set(0.32, -1.1, 0.24);
    this.screwdriverView.visible = false;
    this.camera.add(this.screwdriverView);

    this.pasteView = buildPasteSyringe(this.materials);
    this.pasteView.position.set(0.17, -0.12, -0.3);
    this.pasteView.rotation.set(0.22, -0.85, 0);
    this.pasteView.visible = false;
    this.camera.add(this.pasteView);
  }

  private setupPasteBlob(): void {
    const paste = buildPasteBlob(this.materials);
    this.pasteBlob = paste.group;
    this.pasteBlob.position.set(0, 0, 0.004);
    this.pasteBlob.visible = false;
    this.motherboard.cpuMount.add(this.pasteBlob);
  }

  reset(build: BuildSnapshot, available: (part: PartKey) => boolean): void {
    this.held = null;
    this.tween = null;
    this.panelOpen = false;
    this.panelProgress = 0;
    this.panelTarget = 0;
    this.caseMesh.setPanelOpen(0);
    this.pasteProgress = build.pasteApplied ? 1 : 0;
    this.pasteBlob.visible = build.pasteApplied;
    this.pasteBlob.scale.setScalar(build.pasteApplied ? 1 : 0.001);
    this.screwdriverProp.visible = true;
    this.pasteProp.visible = true;
    this.hasScrewdriver = false;
    this.hasPaste = false;
    this.workbenchActive = false;
    this.updateHands();
    this.deliveryBox.visible = false;
    this.deliveryPartId = null;
    this.setDeliveryPart(null);

    for (const view of this.parts.values()) {
      view.installed = false;
      view.available = available(view.key);
      if (view.available) {
        view.root.parent?.remove(view.root);
        this.root.add(view.root);
        view.root.position.copy(view.trayPosition);
        view.root.quaternion.copy(view.trayQuaternion);
        view.root.visible = true;
      } else {
        view.root.visible = false;
      }
      view.hitbox.userData['enabled'] = view.available && !view.installed;
    }

    for (const connector of CABLE_KEYS) {
      if (build.cables[connector]) {
        this.mountCable(connector);
      } else {
        this.cables.hide(connector);
      }
    }

    const install = (key: PartKey, installed: boolean): void => {
      if (installed) this.mountInstalled(key);
    };
    install('motherboard', build.motherboardId !== null);
    install('cpu', build.cpuId !== null);
    install('cooler', build.coolerId !== null);
    install('ram0', build.ramIds[0] !== undefined);
    install('ram1', build.ramIds[1] !== undefined);
    install('m2', build.storageIds[0] !== undefined);
    install('gpu', build.gpuId !== null);
    install('psu', build.psuId !== null);

    // Tornillos según el guardado.
    this.setPanelScrewCount(build.panelScrews);
    this.setScrewCount('motherboard', build.motherboardScrews);
    this.setScrewCount('cooler', build.coolerScrews);
    this.setScrewCount('psu', build.psuScrews);
    this.setScrewCount('gpu', build.gpuScrew ? 1 : 0);
    this.setScrewCount('m2', build.m2Screw ? 1 : 0);
    this.refreshScrewVisibility();
    this.setHighlight(null);
    this.setDebugLed(null);
    this.setPowered(false);
  }

  private mountInstalled(key: PartKey): void {
    const view = this.parts.get(key);
    if (!view) return;
    view.targetParent.add(view.root);
    view.root.position.set(0, 0, 0);
    view.root.quaternion.identity();
    view.root.visible = true;
    view.installed = true;
    view.available = false;
    view.hitbox.userData['enabled'] = false;
    if (CABLE_KEYS.includes(key as CableConnector)) {
      this.mountCable(key as CableConnector, true);
    }
  }

  isInstalled(key: PartKey): boolean {
    return this.parts.get(key)?.installed ?? false;
  }

  isAvailable(key: PartKey): boolean {
    const view = this.parts.get(key);
    return (view?.available ?? false) && !(view?.installed ?? false);
  }

  setPartAvailable(key: PartKey, available: boolean): void {
    const view = this.parts.get(key);
    if (!view || view.installed) return;
    view.available = available;
    view.root.visible = available;
    view.hitbox.userData['enabled'] = available;
  }

  pickPart(key: PartKey): boolean {
    const view = this.parts.get(key);
    if (!view || view.installed || !view.available || this.held) return false;
    this.camera.add(view.root);
    const pose = HELD_POSE[key];
    view.root.position.copy(pose.position);
    view.root.quaternion.setFromEuler(pose.rotation);
    view.root.visible = true;
    view.hitbox.userData['enabled'] = false;
    this.held = key;
    this.screwdriverView.visible = false;
    this.pasteView.visible = false;
    this.setHighlight(key);
    if (CABLE_KEYS.includes(key as CableConnector)) {
      // La bobina va en la mano; el cable virtual muestra la ruta.
      this.cables.preview(key as CableConnector, true);
    }
    return true;
  }

  rotateHeld(): void {
    if (!this.held) return;
    const view = this.parts.get(this.held);
    if (!view) return;
    view.root.rotateY(Math.PI / 8);
  }

  stowHeld(): void {
    if (!this.held) return;
    const key = this.held;
    const view = this.parts.get(key);
    this.held = null;
    this.setHighlight(null);
    this.updateHands();
    if (CABLE_KEYS.includes(key as CableConnector)) this.cables.preview(key as CableConnector, false);
    if (!view) return;
    this.root.attach(view.root);
    this.tween = {
      owner: view,
      position: view.trayPosition,
      quaternion: view.trayQuaternion,
      startPosition: view.root.position.clone(),
      startQuaternion: view.root.quaternion.clone(),
      progress: 0,
      duration: 0.28,
      stow: true,
      onDone: () => {
        view.hitbox.userData['enabled'] = view.available && !view.installed;
      },
    };
  }

  installHeld(): boolean {
    if (!this.held) return false;
    const key = this.held;
    const view = this.parts.get(key);
    if (!view) return false;
    this.held = null;
    this.setHighlight(null);
    this.updateHands();
    if (CABLE_KEYS.includes(key as CableConnector)) {
      const connector = key as CableConnector;
      this.cables.preview(connector, false);
      this.mountCable(connector);
      view.installed = true;
      view.available = false;
      view.root.visible = false;
      view.hitbox.userData['enabled'] = false;
      this.refreshScrewVisibility();
      return true;
    }
    view.targetParent.attach(view.root);
    this.tween = {
      owner: view,
      position: new THREE.Vector3(0, 0, 0),
      quaternion: new THREE.Quaternion(),
      startPosition: view.root.position.clone(),
      startQuaternion: view.root.quaternion.clone(),
      progress: 0,
      duration: 0.38,
      stow: false,
      onDone: () => {
        view.installed = true;
        view.available = false;
        view.root.position.set(0, 0, 0);
        view.root.quaternion.identity();
        view.hitbox.userData['enabled'] = false;
        this.refreshScrewVisibility();
      },
    };
    this.refreshScrewVisibility();
    return true;
  }

  private mountCable(connector: CableConnector, immediate = false): void {
    const view = this.parts.get(connector);
    this.cables.install(connector, immediate);
    if (view) {
      view.installed = true;
      view.available = false;
      view.root.visible = false;
      view.hitbox.userData['enabled'] = false;
    }
  }

  previewCable(connector: CableConnector, enabled: boolean): void {
    this.cables.preview(connector, enabled);
  }

  setHighlight(key: PartKey | null): void {
    for (const [entry, meshes] of this.rings) {
      const visible = entry === key;
      for (const mesh of meshes) mesh.visible = visible;
    }
  }

  /** Aplica progreso 0–1 de pasta; el blob crece y queda pegado al IHS. */
  setPasteProgress(progress: number): void {
    this.pasteProgress = Math.min(1, Math.max(0, progress));
    this.pasteBlob.visible = this.pasteProgress > 0.01;
    const scale = this.pasteProgress < 0.01 ? 0.001 : 0.35 + this.pasteProgress * 0.65;
    this.pasteBlob.scale.setScalar(scale);
  }

  commitPaste(): void {
    this.setPasteProgress(1);
    this.hasPaste = false;
    this.pasteProp.visible = false;
    this.updateHands();
  }

  equipScrewdriver(): void {
    this.hasScrewdriver = true;
    this.screwdriverProp.visible = false;
    this.screwdriverProp.children.forEach((child) => {
      if (child.userData['hitbox']) child.userData['enabled'] = false;
    });
    this.updateHands();
  }

  equipPaste(): void {
    this.hasPaste = true;
    this.pasteProp.visible = false;
    this.pasteProp.children.forEach((child) => {
      if (child.userData['hitbox']) child.userData['enabled'] = false;
    });
    this.updateHands();
  }

  stowPasteIfUnused(): void {
    if (!this.hasPaste) return;
    this.pasteProp.visible = !this.pasteProgress;
    this.hasPaste = false;
    this.updateHands();
  }

  setWorkbenchActive(active: boolean): void {
    this.workbenchActive = active;
    this.updateHands();
  }

  private updateHands(): void {
    const showScrewdriver = this.workbenchActive && this.hasScrewdriver && !this.held && !this.hasPaste;
    const showPaste = this.workbenchActive && this.hasPaste && !this.held;
    this.screwdriverView.visible = showScrewdriver;
    this.pasteView.visible = showPaste;
  }

  tightenScrew(id: string, dt: number, engaged: boolean): ScrewUpdate | null {
    const entry = this.screws.get(id);
    if (!entry) return null;
    const direction: 1 | -1 = entry.panel && entry.state.seated ? -1 : 1;
    if (!entry.panel && entry.state.seated) {
      return { turned: false, progress: 1, justSeated: false, justLoosened: false, seated: true };
    }
    const previousSeated = entry.state.seated;
    const previousTheta = entry.state.theta;
    const step = stepScrew(entry.state, entry.spec, dt, direction, engaged);
    const changed = step.state.theta !== previousTheta;
    if (changed) entry.root.rotateY((step.state.theta - previousTheta) * direction);
    entry.state = step.state;
    const justLoosened = previousSeated && !step.state.seated && direction === -1;
    return {
      turned: changed,
      progress: step.state.theta / (entry.spec.turns * Math.PI * 2),
      justSeated: step.justSeated,
      justLoosened,
      seated: step.state.seated,
    };
  }

  screwSeated(id: string): boolean {
    return this.screws.get(id)?.state.seated ?? false;
  }

  private setPanelScrewCount(count: number): void {
    let remaining = count;
    for (const entry of this.screws.values()) {
      if (entry.field !== 'panel') continue;
      const seated = remaining > 0;
      entry.state = seated ? createSeatedScrew() : createScrew();
      if (seated) remaining -= 1;
    }
  }

  private setScrewCount(field: ScrewEntry['field'], count: number): void {
    let remaining = count;
    for (const entry of this.screws.values()) {
      if (entry.field !== field) continue;
      const seated = remaining > 0;
      entry.state = seated ? createSeatedScrew() : createScrew();
      if (seated) remaining -= 1;
    }
  }

  private refreshScrewVisibility(): void {
    const installed = (field: ScrewEntry['field']): boolean => {
      if (field === 'motherboard') return this.isInstalled('motherboard');
      if (field === 'cooler') return this.isInstalled('cooler');
      if (field === 'psu') return this.isInstalled('psu');
      if (field === 'gpu') return this.isInstalled('gpu');
      if (field === 'm2') return this.isInstalled('m2');
      return true;
    };
    for (const entry of this.screws.values()) {
      const visible = installed(entry.field) && (entry.field !== 'panel' || !this.panelOpen);
      entry.root.visible = visible;
    }
  }

  setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.panelTarget = open ? 1 : 0;
    this.refreshScrewVisibility();
  }

  get isPanelOpen(): boolean {
    return this.panelOpen;
  }

  get panelOpenProgress(): number {
    return this.panelProgress;
  }

  showDelivery(partId: string): void {
    this.deliveryPartId = partId;
    this.deliveryBox.visible = true;
    this.setDeliveryPart(partId);
  }

  private setDeliveryPart(partId: string | null): void {
    this.deliveryHitbox.userData['enabled'] = partId !== null;
    this.deliveryHitbox.userData['partId'] = partId;
    this.deliveryBox.userData['partId'] = partId;
  }

  hideDelivery(): void {
    this.deliveryBox.visible = false;
    this.deliveryPartId = null;
    this.setDeliveryPart(null);
  }

  get deliveryPart(): string | null {
    return this.deliveryPartId;
  }

  update(dt: number, coolerRpm = 0, gpuRpm = 0): void {
    this.time += dt;
    if (this.tween) {
      this.tween.progress = Math.min(1, this.tween.progress + dt / this.tween.duration);
      const t = this.tween.progress;
      const ease = 1 - Math.pow(1 - t, 3);
      const tween = this.tween;
      tween.owner.root.position.lerpVectors(tween.startPosition, tween.position, ease);
      tween.owner.root.quaternion.copy(tween.startQuaternion).slerp(tween.quaternion, ease);
      if (t >= 1) {
        tween.onDone?.();
        this.tween = null;
      }
    }
    if (this.panelProgress !== this.panelTarget) {
      const step = dt / 0.62;
      this.panelProgress =
        this.panelProgress < this.panelTarget
          ? Math.min(this.panelTarget, this.panelProgress + step)
          : Math.max(this.panelTarget, this.panelProgress - step);
      this.caseMesh.setPanelOpen(this.panelProgress);
    }

    const coolerSpeed = (coolerRpm / 60) * Math.PI * 2;
    this.cooler.rotor.rotation.z += coolerSpeed * dt;
    const gpuSpeed = (gpuRpm / 60) * Math.PI * 2;
    for (const rotor of this.gpu.rotors) rotor.rotation.z += gpuSpeed * dt;

    const pulse = 0.4 + Math.sin(this.time * 5) * 0.16;
    this.ringMaterial.opacity = pulse;
    this.ringMaterial.needsUpdate = false;

    this.cables.update(dt);
    this.motherboard.update();
  }

  get visibleScrewIds(): readonly string[] {
    return [...this.screws.values()].filter((entry) => entry.root.visible).map((entry) => entry.id);
  }

  get activePanelScrewCount(): number {
    let count = 0;
    for (const entry of this.screws.values()) {
      if (entry.field === 'panel' && entry.state.seated) count += 1;
    }
    return count;
  }

  get cameraHands(): THREE.Group {
    return this.screwdriverView;
  }

  /** Posición de mundo del monitor para el raycast virtual del ratón. */
  computeScreenUv(point: THREE.Vector3, screen: THREE.Mesh): THREE.Vector2 {
    const uv = new THREE.Vector2();
    const geometry = screen.geometry as THREE.PlaneGeometry;
    const width = geometry.parameters.width;
    const height = geometry.parameters.height;
    const local = screen.worldToLocal(point.clone());
    uv.set(local.x / width + 0.5, local.y / height + 0.5);
    return uv;
  }

  setDebugLed(led: 'CPU' | 'DRAM' | 'VGA' | 'BOOT' | null): void {
    this.motherboard.setDebugLed(led);
  }

  setPowered(powered: boolean, fault = false): void {
    this.caseMesh.setPowered(powered, fault);
  }

  toggleCpuLever(open: boolean): void {
    this.motherboard.toggleLever(open);
  }

  get pasteAmount(): number {
    return this.pasteProgress;
  }

  panelScrewWorld(index: number): THREE.Vector3 {
    const anchor = this.caseMesh.panelScrews[index];
    if (!anchor) return new THREE.Vector3();
    anchor.root.updateWorldMatrix(true, false);
    return anchor.root.getWorldPosition(new THREE.Vector3());
  }

  panelScrewQuaternion(index: number): THREE.Quaternion {
    const anchor = this.caseMesh.panelScrews[index];
    if (!anchor) return new THREE.Quaternion();
    anchor.root.updateWorldMatrix(true, false);
    return anchor.root.getWorldQuaternion(new THREE.Quaternion());
  }

  get panelPivot(): THREE.Group {
    return this.caseMesh.panelPivot;
  }

  get physicsTrayBox(): THREE.Group {
    return this.deliveryBox;
  }

  get caseLocalMatrix(): THREE.Matrix4 {
    this.caseMesh.root.updateWorldMatrix(true, false);
    return this.caseMesh.root.matrixWorld;
  }

  // Utilidades para la depuración / pruebas e2e.
  debugBoardLocalToWorld(local: THREE.Vector3): THREE.Vector3 {
    this.motherboard.root.updateWorldMatrix(true, false);
    return this.motherboard.root.localToWorld(local.clone());
  }


}

function createSeatedScrew(): ScrewState {
  const state = createScrew();
  return { ...state, theta: SCREW_SPECS.panel.turns * Math.PI * 2, seated: true, travelMm: 3.15 };
}
