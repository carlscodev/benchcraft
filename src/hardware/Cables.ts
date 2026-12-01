import * as THREE from 'three';
import type { MaterialLibrary } from '../art/Materials';
import { connectorBlock } from '../art/Kit';
import type { CableConnector } from './Catalog';

const SUBSTEPS = 2;
const FIXED_DT = 1 / 120;

interface CableDefinition {
  readonly connector: CableConnector;
  readonly start: THREE.Vector3;
  readonly end: THREE.Vector3;
  readonly color: number;
  readonly connectorSize: number;
  /** Canal de gestión: curva de servicio y brida real en el lateral. */
  readonly midpoint: THREE.Vector3;
}

export interface CableEnd {
  readonly caseLocal: THREE.Vector3;
  readonly orientation: THREE.Quaternion;
}

export const CABLE_COLORS: Record<CableConnector, number> = {
  atx24: 0x4c535c,
  eps8: 0x5b554d,
  pcie8: 0x665947,
};

/**
 * Cable flexible con integración Verlet. La geometría del tubo se actualiza
 * escribiendo en buffers preasignados: cero `new` durante el juego.
 */
class FlexibleCable {
  readonly group = new THREE.Group();
  readonly points: THREE.Vector3[];
  private readonly previous: THREE.Vector3[];
  private readonly pinStart: THREE.Vector3;
  private pinEnd: THREE.Vector3;
  private readonly restLength: number;
  private readonly mesh: THREE.Mesh;
  private readonly positionAttribute: THREE.BufferAttribute;
  private readonly normalAttribute: THREE.BufferAttribute;
  private readonly connector: THREE.Group;
  private targetEnd: THREE.Vector3 | null = null;
  private readonly pinMid: THREE.Vector3;
  private readonly midIndex: number;
  private readonly restSegment: number;
  private endQuaternion = new THREE.Quaternion();
  private readonly segments = 28;
  private readonly radial = 6;
  private readonly tubeRadius = 0.0062;
  private readonly tmpA = new THREE.Vector3();
  private readonly pA = new THREE.Vector3();
  private readonly pB = new THREE.Vector3();
  private readonly pSample = new THREE.Vector3();
  private readonly tangent = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly upY = new THREE.Vector3(0, 1, 0);
  private readonly upX = new THREE.Vector3(1, 0, 0);
  private accumulator = 0;
  readonly connectorType: CableConnector;

  constructor(
    definition: CableDefinition,
    materials: MaterialLibrary,
  ) {
    this.connectorType = definition.connector;
    this.pinStart = definition.start.clone();
    this.pinEnd = definition.end.clone();
    this.pinMid = definition.midpoint.clone();
    this.points = [];
    this.previous = [];
    const count = 22;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const point = new THREE.Vector3();
      if (t < 0.5) point.lerpVectors(this.pinStart, this.pinMid, t * 2);
      else point.lerpVectors(this.pinMid, this.pinEnd, (t - 0.5) * 2);
      point.y -= Math.sin(t * Math.PI) * 0.026;
      this.points.push(point);
      this.previous.push(point.clone());
    }
    this.midIndex = Math.floor(count / 2);
    this.restLength = this.pinStart.distanceTo(this.pinMid) + this.pinMid.distanceTo(this.pinEnd);
    this.restSegment = this.restLength / (count - 1);
    const wireMaterial = new THREE.MeshStandardMaterial({
      color: definition.color,
      roughness: 0.5,
      metalness: 0.08,
    });
    const vertexCount = (this.segments + 1) * (this.radial + 1);
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const indices: number[] = [];
    for (let s = 0; s < this.segments; s += 1) {
      for (let r = 0; r < this.radial; r += 1) {
        const a = s * (this.radial + 1) + r;
        const b = (s + 1) * (this.radial + 1) + r;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    geometry.setIndex(indices);
    this.positionAttribute = new THREE.BufferAttribute(positions, 3);
    this.normalAttribute = new THREE.BufferAttribute(normals, 3);
    geometry.setAttribute('position', this.positionAttribute);
    geometry.setAttribute('normal', this.normalAttribute);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.8);
    this.mesh = new THREE.Mesh(geometry, wireMaterial);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    // Conector en el extremo de destino.
    this.connector = connectorBlock(
      materials,
      definition.connectorSize,
      definition.connectorSize * 0.32,
      0.016,
      definition.connector === 'atx24' ? 24 : 8,
      'black',
    );
    this.connector.position.copy(this.pinEnd);
    this.group.add(this.connector);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0021, 6, 16), materials.rubber);
    tie.position.copy(this.pinMid);
    tie.rotation.z = Math.PI / 2;
    tie.castShadow = false;
    this.group.add(tie);
    this.group.visible = false;
    this.updateTube();
  }

  get installed(): boolean {
    return this.targetEnd !== null;
  }

  connect(end: CableEnd, initial: boolean): void {
    this.targetEnd = end.caseLocal.clone();
    this.pinEnd.copy(end.caseLocal);
    this.endQuaternion.copy(end.orientation);
    if (initial) {
      this.pinEnd.copy(this.targetEnd);
      for (let i = 0; i < this.points.length; i += 1) {
        const t = i / (this.points.length - 1);
        const point = this.points[i];
        if (!point) continue;
        if (t < 0.5) point.lerpVectors(this.pinStart, this.pinMid, t * 2);
        else point.lerpVectors(this.pinMid, this.pinEnd, (t - 0.5) * 2);
        point.y -= Math.sin(t * Math.PI) * 0.026;
        const prev = this.previous[i];
        if (prev) prev.copy(point);
      }
    }
    this.group.visible = true;
  }

  preview(end: THREE.Vector3 | null): void {
    if (!end) {
      if (!this.targetEnd) this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.pinEnd.copy(end);
  }

  hide(): void {
    this.group.visible = false;
  }

  private solve(dt: number): void {
    const gravity = -0.82;
    const damping = 0.995;
    for (let i = 1; i < this.points.length - 1; i += 1) {
      const point = this.points[i];
      const prev = this.previous[i];
      if (!point || !prev) continue;
      const vx = (point.x - prev.x) * damping;
      const vy = (point.y - prev.y) * damping;
      const vz = (point.z - prev.z) * damping;
      prev.copy(point);
      point.x += vx;
      point.y += vy + gravity * dt * dt;
      point.z += vz;
    }
    // Extremos anclados.
    const first = this.points[0];
    if (first) first.copy(this.pinStart);
    const last = this.points[this.points.length - 1];
    if (last) last.copy(this.pinEnd);
    const middle = this.points[this.midIndex];
    if (middle) middle.copy(this.pinMid);

    const spacing = this.restSegment;
    for (let iteration = 0; iteration < 4; iteration += 1) {
      for (let i = 0; i < this.points.length - 1; i += 1) {
        const a = this.points[i];
        const b = this.points[i + 1];
        if (!a || !b) continue;
        this.tmpA.subVectors(b, a);
        const distance = this.tmpA.length();
        if (distance < 1e-6) continue;
        const correction = (distance - spacing) / distance;
        this.tmpA.multiplyScalar(correction * 0.5);
        if (i !== 0 && i !== this.midIndex) a.add(this.tmpA);
        if (i + 1 !== this.points.length - 1 && i + 1 !== this.midIndex) b.sub(this.tmpA);
      }
      // Colisión simple con las paredes interiores de la caja.
      for (let i = 1; i < this.points.length - 1; i += 1) {
        const point = this.points[i];
        if (!point) continue;
        point.x = Math.min(0.115, Math.max(-0.12, point.x));
        point.z = Math.min(0.21, Math.max(-0.21, point.z));
        point.y = Math.min(0.225, Math.max(-0.225, point.y));
        // La bandeja de la placa y la fuente desvían el cable.
        if (point.x < -0.03 && point.y > -0.11 && point.y < 0.14 && Math.abs(point.z + 0.06) < 0.16) {
          point.x = -0.03 + 0.012;
        }
      }
    }
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.accumulator += Math.min(0.05, dt);
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 8) {
      for (let i = 0; i < SUBSTEPS; i += 1) this.solve(FIXED_DT / SUBSTEPS);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
    this.updateTube();
    const end = this.points[this.points.length - 1];
    const beforeEnd = this.points[this.points.length - 2];
    if (end && beforeEnd) {
      this.connector.position.copy(end);
    }
    this.connector.quaternion.copy(this.endQuaternion);
  }

  private updateTube(): void {
    const positions = this.positionAttribute.array as Float32Array;
    const normals = this.normalAttribute.array as Float32Array;
    const segments = this.segments;
    const radial = this.radial;
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      this.sampleInto(t, this.pSample);
      this.sampleInto(Math.min(1, t + 0.02), this.pA);
      this.sampleInto(Math.max(0, t - 0.02), this.pB);
      this.tangent.subVectors(this.pA, this.pB).normalize();
      const up = Math.abs(this.tangent.y) > 0.9 ? this.upX : this.upY;
      this.side.crossVectors(this.tangent, up).normalize();
      this.normal.crossVectors(this.side, this.tangent).normalize();
      for (let r = 0; r <= radial; r += 1) {
        const angle = (r / radial) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const index = (s * (radial + 1) + r) * 3;
        positions[index] = this.pSample.x + (this.normal.x * cos + this.side.x * sin) * this.tubeRadius;
        positions[index + 1] = this.pSample.y + (this.normal.y * cos + this.side.y * sin) * this.tubeRadius;
        positions[index + 2] = this.pSample.z + (this.normal.z * cos + this.side.z * sin) * this.tubeRadius;
        normals[index] = this.normal.x * cos + this.side.x * sin;
        normals[index + 1] = this.normal.y * cos + this.side.y * sin;
        normals[index + 2] = this.normal.z * cos + this.side.z * sin;
      }
    }
    this.positionAttribute.needsUpdate = true;
    this.normalAttribute.needsUpdate = true;
  }

  /** Muestreo por interpolación lineal sin reservar vectores. */
  private sampleInto(t: number, target: THREE.Vector3): void {
    const count = this.points.length - 1;
    const scaled = Math.max(0, Math.min(0.9999, t)) * count;
    const index = Math.floor(scaled);
    const fraction = scaled - index;
    const a = this.points[index];
    const b = this.points[Math.min(count, index + 1)];
    if (!a || !b) {
      target.set(0, 0, 0);
      return;
    }
    target.lerpVectors(a, b, fraction);
  }
}

export class CableSystem {
  readonly group = new THREE.Group();
  private readonly cables = new Map<CableConnector, FlexibleCable>();
  private readonly connectors: Record<CableConnector, CableEnd>;

  constructor(
    materials: MaterialLibrary,
    anchors: Record<CableConnector, THREE.Vector3>,
    ends: Record<CableConnector, CableEnd>,
  ) {
    this.connectors = ends;
    const definitions: CableDefinition[] = [
      {
        connector: 'atx24',
        start: anchors.atx24,
        end: ends.atx24.caseLocal,
        color: CABLE_COLORS.atx24,
        connectorSize: 0.052,
        midpoint: new THREE.Vector3(0.092, -0.145, -0.13),
      },
      {
        connector: 'eps8',
        start: anchors.eps8,
        end: ends.eps8.caseLocal,
        color: CABLE_COLORS.eps8,
        connectorSize: 0.032,
        midpoint: new THREE.Vector3(0.102, -0.025, -0.025),
      },
      {
        connector: 'pcie8',
        start: anchors.pcie8,
        end: ends.pcie8.caseLocal,
        color: CABLE_COLORS.pcie8,
        connectorSize: 0.032,
        midpoint: new THREE.Vector3(0.098, -0.115, -0.018),
      },
    ];
    for (const definition of definitions) {
      const cable = new FlexibleCable(definition, materials);
      this.cables.set(definition.connector, cable);
      this.group.add(cable.group);
    }
  }

  install(connector: CableConnector, snap = true): void {
    const cable = this.cables.get(connector);
    const end = this.connectors[connector];
    cable?.connect(end, snap);
  }

  preview(connector: CableConnector, enabled: boolean): void {
    const cable = this.cables.get(connector);
    if (!cable) return;
    cable.preview(enabled ? this.connectors[connector].caseLocal : null);
  }

  hide(connector: CableConnector): void {
    this.cables.get(connector)?.hide();
  }

  update(dt: number): void {
    for (const cable of this.cables.values()) cable.update(dt);
  }
}
