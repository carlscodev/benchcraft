import * as THREE from 'three';
import { LAYOUT } from '../config/layout';

export type FocusMode = 'bench' | 'monitor' | 'clipboard' | 'chair';

const EASE = (t: number): number => {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
};

/**
 * Cámara de enfoque: órbita suave sobre la caja, primer plano del monitor o del
 * portapapeles. Todas las entradas comparten un slerp de cuaterniones y lerp de
 * posición de ~480 ms; nunca hay un corte seco.
 */
export class WorkbenchCamera {
  mode: FocusMode | null = null;
  transitioning = false;
  private readonly camera: THREE.PerspectiveCamera;
  private startPosition = new THREE.Vector3();
  private startQuaternion = new THREE.Quaternion();
  private startFov = 62;
  private destinationPosition = new THREE.Vector3();
  private destinationQuaternion = new THREE.Quaternion();
  private destinationFov = 52;
  private progress = 1;
  private duration = 0.48;
  private returning = false;
  private returnMode: FocusMode | null = null;
  private orbitYaw = -0.64;
  private readonly chairFocus = new THREE.Vector3(1.85, 0, 1.25);
  private chairYaw = -0.22;
  private chairPitch = -0.04;
  private orbitPitch = 0.16;
  private orbitDistance = 1.02;
  private targetDistance = 1.02;
  private readonly orbitTarget = new THREE.Vector3(
    LAYOUT.case.position.x,
    1.06,
    LAYOUT.case.position.z,
  );
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpLook = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  setChairPose(position: THREE.Vector3, yaw: number, pitch: number): void {
    this.chairFocus.copy(position);
    this.chairYaw = yaw;
    this.chairPitch = pitch;
  }

  private focusPose(mode: FocusMode): { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number } {
    const portrait = this.camera.aspect < 0.85;
    if (mode === 'chair') {
      const position = new THREE.Vector3(this.chairFocus.x, 1.18, this.chairFocus.z + 0.08);
      const target = position.clone().add(
        new THREE.Vector3(-Math.sin(this.chairYaw), Math.sin(this.chairPitch) * 0.7, -Math.cos(this.chairYaw)),
      );
      return { position, quaternion: this.lookQuaternion(position, target), fov: portrait ? 64 : 58 };
    }
    if (mode === 'bench') {
      const position = this.orbitTarget.clone().add(
        new THREE.Vector3(
          Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDistance * (portrait ? 1.42 : 1),
          Math.sin(this.orbitPitch) * this.orbitDistance * (portrait ? 1.42 : 1) + 0.02,
          Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDistance * (portrait ? 1.42 : 1),
        ),
      );
      return {
        position,
        quaternion: this.lookQuaternion(position, this.orbitTarget),
        fov: portrait ? 68 : 52,
      };
    }
    if (mode === 'monitor') {
      const focus = LAYOUT.monitor.focusOffset.clone().multiplyScalar(portrait ? 1.5 : 1);
      const position = LAYOUT.monitor.position.clone().add(focus);
      const target = LAYOUT.monitor.position.clone();
      return { position, quaternion: this.lookQuaternion(position, target), fov: portrait ? 58 : 46 };
    }
    const position = LAYOUT.clipboard.position.clone().add(new THREE.Vector3(0.0, 0.42, 0.26));
    const target = LAYOUT.clipboard.position.clone().add(new THREE.Vector3(0, 0.01, -0.02));
    return { position, quaternion: this.lookQuaternion(position, target), fov: portrait ? 58 : 48 };
  }

  private lookQuaternion(position: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
    this.tmpMatrix.lookAt(position, target, new THREE.Vector3(0, 1, 0));
    return this.tmpQuat.setFromRotationMatrix(this.tmpMatrix);
  }

  enter(mode: FocusMode): void {
    if (mode === 'bench') {
      this.orbitYaw = -0.64;
      this.orbitPitch = 0.16;
      this.orbitDistance = 1.02;
      this.targetDistance = 1.02;
    }
    const pose = this.focusPose(mode);
    this.beginTransition(pose.position, pose.quaternion, pose.fov, mode === 'monitor' ? 0.42 : mode === 'chair' ? 0.58 : 0.5);
    this.mode = mode;
    this.returning = false;
  }

  returnToWalk(position: THREE.Vector3, quaternion: THREE.Quaternion, fov = 62): void {
    this.returnMode = this.mode;
    this.mode = null;
    this.returning = true;
    this.beginTransition(position, quaternion, fov, 0.42);
  }

  private beginTransition(
    position: THREE.Vector3,
    quaternion: THREE.Quaternion,
    fov: number,
    duration: number,
  ): void {
    this.startPosition.copy(this.camera.position);
    this.startQuaternion.copy(this.camera.quaternion);
    this.startFov = this.camera.fov;
    this.destinationPosition.copy(position);
    this.destinationQuaternion.copy(quaternion);
    this.destinationFov = fov;
    this.progress = 0;
    this.duration = duration;
    this.transitioning = true;
  }

  look(dx: number, dy: number): void {
    if (this.mode !== 'bench' || this.transitioning) return;
    const sensitivity = 0.0026;
    this.orbitYaw = Math.max(-1.15, Math.min(1.35, this.orbitYaw - dx * sensitivity));
    this.orbitPitch = Math.max(-0.45, Math.min(0.72, this.orbitPitch + dy * sensitivity));
  }

  zoom(delta: number): void {
    if (this.mode !== 'bench' || this.transitioning) return;
    this.targetDistance = Math.max(0.48, Math.min(1.65, this.targetDistance + delta * 0.0016));
  }

  update(dt: number): void {
    if (!this.transitioning) {
      if (this.mode === 'bench' || this.mode === 'chair') {
        this.orbitDistance = THREE.MathUtils.damp(this.orbitDistance, this.targetDistance, 8, dt);
        const pose = this.focusPose(this.mode);
        this.camera.position.copy(pose.position);
        this.camera.quaternion.copy(pose.quaternion);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, pose.fov, 9, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }
    this.progress = Math.min(1, this.progress + dt / this.duration);
    const eased = EASE(this.progress);
    this.camera.position.lerpVectors(this.startPosition, this.destinationPosition, eased);
    this.camera.quaternion.copy(this.startQuaternion).slerp(this.destinationQuaternion, eased);
    this.camera.fov = THREE.MathUtils.lerp(this.startFov, this.destinationFov, eased);
    this.camera.updateProjectionMatrix();
    if (this.progress >= 1) {
      this.transitioning = false;
      if (this.returning) {
        this.returning = false;
        this.returnMode = null;
      }
    }
  }

  get orbitYawRadians(): number {
    return this.orbitYaw;
  }

  get isReturning(): boolean {
    return this.returning;
  }

  get activeMode(): FocusMode | null {
    return this.mode ?? this.returnMode;
  }

  /** Vector de mirada actual, útil para el raycast en modo mesa. */
  get forward(): THREE.Vector3 {
    return this.camera.getWorldDirection(this.tmpLook.clone());
  }
}
