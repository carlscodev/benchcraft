import * as THREE from 'three';
import { LAYOUT } from '../config/layout';

const KEY_MAP: Record<string, string> = {
  KeyW: 'forward',
  KeyS: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

export class FpsController {
  readonly position = LAYOUT.player.spawn.clone();
  yaw = 0;
  pitch = -0.04;
  enabled = true;
  private velocity = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private readonly camera: THREE.PerspectiveCamera;
  private bobTime = 0;
  private padStrafe = 0;
  private padForward = 0;
  private readonly reducedMotion: boolean;
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.apply();
  }

  setGamepadAxes(strafe: number, forward: number): void {
    this.padStrafe = strafe;
    this.padForward = forward;
  }

  handleKey(code: string, down: boolean): boolean {
    const action = KEY_MAP[code];
    if (!action) return false;
    if (down) this.keys.add(action);
    else this.keys.delete(action);
    return true;
  }

  look(dx: number, dy: number): void {
    if (!this.enabled) return;
    const sensitivity = 0.0021;
    this.yaw -= dx * sensitivity;
    this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch - dy * sensitivity));
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const forwardInput = Math.max(-1, Math.min(1, (this.keys.has('forward') ? 1 : 0) - (this.keys.has('back') ? 1 : 0) + this.padForward));
    const rightInput = Math.max(-1, Math.min(1, (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0) + this.padStrafe));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.tmpForward.set(-sin, 0, -cos);
    this.tmpRight.set(cos, 0, -sin);
    const desired = new THREE.Vector3()
      .addScaledVector(this.tmpForward, forwardInput)
      .addScaledVector(this.tmpRight, rightInput);
    if (desired.lengthSq() > 1) desired.normalize();
    const speed = 2.15;
    desired.multiplyScalar(speed);
    const smoothing = 1 - Math.exp(-12 * dt);
    this.velocity.lerp(desired, smoothing);
    if (this.velocity.lengthSq() < 0.0001) this.velocity.set(0, 0, 0);

    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const bounds = LAYOUT.player.bounds;
    const radius = LAYOUT.player.radius;
    let resolvedX = Math.max(bounds.minX, Math.min(bounds.maxX, nextX));
    let resolvedZ = Math.max(-2.35, Math.min(bounds.maxZ, nextZ));
    // El banco es sólido: no se atraviesa desde el frente.
    const benchHalf = LAYOUT.bench.width / 2;
    if (
      resolvedZ < LAYOUT.bench.frontZ + radius &&
      resolvedZ > LAYOUT.bench.frontZ - 0.5 &&
      Math.abs(resolvedX - LAYOUT.bench.center.x) < benchHalf + radius
    ) {
      resolvedZ = LAYOUT.bench.frontZ + radius;
    }
    // No atravesar la estantería lateral.
    if (resolvedX < -2.7 && resolvedZ < -2.1) resolvedX = -2.7;
    this.position.x = resolvedX;
    this.position.z = resolvedZ;
    this.position.y = LAYOUT.player.eyeHeight;

    const moving = this.velocity.lengthSq() > 0.04;
    if (moving && !this.reducedMotion) {
      this.bobTime += dt * 8.2 * Math.min(1, this.velocity.length() / 2.15);
    } else {
      this.bobTime = 0;
    }
    this.apply();
  }

  apply(): void {
    const bob = this.reducedMotion ? 0 : Math.sin(this.bobTime) * 0.006;
    this.camera.position.set(this.position.x, this.position.y + bob, this.position.z);
    this.euler.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this.euler);
  }

  get eyePosition(): THREE.Vector3 {
    return this.position.clone().setY(LAYOUT.player.eyeHeight);
  }

  get quaternion(): THREE.Quaternion {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
  }

  reset(): void {
    this.position.copy(LAYOUT.player.spawn);
    this.yaw = 0;
    this.pitch = -0.04;
    this.velocity.set(0, 0, 0);
    this.apply();
  }
}
