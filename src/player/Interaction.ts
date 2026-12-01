import * as THREE from 'three';

export interface HoverResult {
  readonly id: string;
  readonly distance: number;
  readonly point: THREE.Vector3;
  readonly mesh: THREE.Mesh;
}

/**
 * Registro de hitboxes generosos e invisibles. El raycast se hace exclusivamente
 * contra ellos, así que los objetos decorativos nunca compiten por el cursor.
 */
export class Interaction {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitboxes = new Map<string, THREE.Mesh>();
  private readonly all: THREE.Mesh[] = [];
  private readonly active: THREE.Mesh[] = [];
  private readonly origin = new THREE.Vector2(0, 0);
  hovered: HoverResult | null = null;
  maxDistance = 2.6;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  register(root: THREE.Object3D): void {
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const id = child.userData['interaction'];
      if (typeof id !== 'string' || !child.userData['hitbox']) return;
      if (this.hitboxes.has(id)) return;
      this.hitboxes.set(id, child);
      this.all.push(child);
    });
  }

  setEnabled(id: string, enabled: boolean): void {
    const mesh = this.hitboxes.get(id);
    if (mesh) mesh.userData['enabled'] = enabled;
  }

  isEnabled(id: string): boolean {
    return this.hitboxes.get(id)?.userData['enabled'] !== false;
  }

  update(): HoverResult | null {
    this.camera.updateMatrixWorld();
    this.active.length = 0;
    for (const mesh of this.all) {
      if (mesh.userData['enabled'] === false) continue;
      mesh.updateWorldMatrix(true, false);
      this.active.push(mesh);
    }
    this.raycaster.setFromCamera(this.origin, this.camera);
    this.raycaster.far = this.maxDistance;
    const hits = this.raycaster.intersectObjects(this.active, false);
    const hit = hits[0];
    if (!hit) {
      this.hovered = null;
      return null;
    }
    const id = hit.object.userData['interaction'];
    if (typeof id !== 'string') {
      this.hovered = null;
      return null;
    }
    this.hovered = {
      id,
      distance: hit.distance,
      point: hit.point.clone(),
      mesh: hit.object as THREE.Mesh,
    };
    return this.hovered;
  }

  setAllDisabledExcept(ids: readonly string[]): void {
    const allow = new Set(ids);
    for (const mesh of this.all) {
      const id = mesh.userData['interaction'];
      if (typeof id === 'string') mesh.userData['enabled'] = allow.has(id);
    }
  }

  setAllEnabled(enabled: boolean): void {
    for (const mesh of this.all) mesh.userData['enabled'] = enabled;
  }

  get targets(): readonly THREE.Mesh[] {
    return this.all;
  }
}
