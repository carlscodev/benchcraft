import * as THREE from 'three';
import type * as RAPIER from '@dimforge/rapier3d-compat';
import type { MaterialLibrary } from '../art/Materials';
import { screw } from '../art/Kit';
import { BENCH_TOP } from '../config/layout';
import type { PhysicsProp } from '../art/Workshop';

interface BodyLink {
  readonly mesh: THREE.Object3D;
  readonly body: RAPIER.RigidBody;
}

/**
 * Física exclusivamente decorativa. Ningún cuerpo de Rapier escribe en el
 * guardado ni en el grafo de ensamblaje: como mucho, un tornillo cae al banco.
 */
export class Physics {
  private world: RAPIER.World | null = null;
  private readonly links: BodyLink[] = [];
  private initialized = false;
  private rapier: typeof RAPIER | null = null;
  private failed = false;
  private readonly materials: MaterialLibrary;
  private readonly scene: THREE.Scene;
  private readonly accumulator = { value: 0 };

  constructor(materials: MaterialLibrary, scene: THREE.Scene) {
    this.materials = materials;
    this.scene = scene;
  }

  async init(props: readonly PhysicsProp[]): Promise<boolean> {
    if (this.initialized) return true;
    if (this.failed) return false;
    try {
      const RAPIER = await import('@dimforge/rapier3d-compat');
      await RAPIER.init();
      this.rapier = RAPIER;
      this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      this.world.timestep = 1 / 60;
      const ground = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(0, BENCH_TOP - 0.04, -2.3),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.04, 0.45), ground);
      const secondBench = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(2.35, BENCH_TOP - 0.04, -1.05),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.04, 0.5), secondBench);
      const floor = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.05, 0));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(3.2, 0.05, 2.9), floor);
      for (const prop of props) {
        prop.mesh.updateWorldMatrix(true, false);
        const position = prop.mesh.getWorldPosition(new THREE.Vector3());
        const quaternion = prop.mesh.getWorldQuaternion(new THREE.Quaternion());
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(position.x, position.y, position.z)
            .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
            .setLinearDamping(0.2)
            .setAngularDamping(0.4),
        );
        const collider =
          prop.shape === 'ball'
            ? RAPIER.ColliderDesc.ball(prop.halfExtents.x)
            : RAPIER.ColliderDesc.cuboid(
                prop.halfExtents.x,
                prop.halfExtents.y,
                prop.halfExtents.z,
              );
        this.world.createCollider(collider.setRestitution(0.15).setFriction(0.7), body);
        this.links.push({ mesh: prop.mesh, body });
      }
      this.initialized = true;
      return true;
    } catch (error) {
      this.failed = true;
      console.warn('[benchcraft] Rapier no disponible, física decorativa desactivada', error);
      return false;
    }
  }

  /** Cae un tornillo suelto al banco; nunca toca el estado del montaje. */
  dropScrew(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    const RAPIER = this.rapier;
    if (!this.world || !RAPIER) return;
    const group = screw(this.materials, { radius: 0.003, length: 0.008, thumbscrew: true });
    group.position.copy(position);
    group.quaternion.copy(quaternion);
    this.scene.add(group);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
        .setLinvel((Math.random() - 0.5) * 0.3, 0.1, (Math.random() - 0.5) * 0.3)
        .setAngvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 3 })
        .setLinearDamping(0.4)
        .setAngularDamping(0.6),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.003, 0.008, 0.003).setRestitution(0.25).setFriction(0.9),
      body,
    );
    this.links.push({ mesh: group, body });
  }

  step(dt: number): void {
    if (!this.world || !this.initialized) return;
    this.accumulator.value += Math.min(0.05, dt);
    let steps = 0;
    while (this.accumulator.value >= 1 / 60 && steps < 3) {
      this.world.step();
      this.accumulator.value -= 1 / 60;
      steps += 1;
    }
    for (const link of this.links) {
      if (link.body.isSleeping()) continue;
      const translation = link.body.translation();
      const rotation = link.body.rotation();
      link.mesh.position.set(translation.x, translation.y, translation.z);
      link.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    }
  }

  get status(): string {
    if (this.failed) return 'off';
    if (!this.initialized) return 'init';
    return `RAPIER ${this.links.length} cuerpos`;
  }

  get enabled(): boolean {
    return this.initialized;
  }

  dispose(): void {
    this.world?.free();
    this.world = null;
    this.initialized = false;
  }
}
