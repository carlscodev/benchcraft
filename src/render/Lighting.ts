import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { LAYOUT } from '../config/layout';
import { PALETTE } from '../config/palette';

export class Lighting {
  readonly root = new THREE.Group();
  readonly spot: THREE.SpotLight;
  readonly windowLight: THREE.RectAreaLight;
  private readonly environment: THREE.Texture;
  private readonly dust: THREE.Points;
  private readonly dustPositions: Float32Array;
  private dustTime = 0;
  private readonly dustSpeed: Float32Array;
  private readonly overheadTubes: THREE.Mesh[] = [];
  private readonly overheadSources: THREE.PointLight[] = [];
  private readonly overheadMaterial = new THREE.MeshStandardMaterial({
    color: 0x8e969f,
    emissive: 0xcfe0ff,
    emissiveIntensity: 0,
    roughness: 0.32,
    metalness: 0.18,
  });
  private roomLightEnabled = false;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    RectAreaLightUniformsLib.init();
    scene.environmentIntensity = 0.72;
    this.environment = this.buildEnvironment(renderer);
    scene.environment = this.environment;

    // Ambiente frío de ventana + rebote cálido del taller.
    const hemi = new THREE.HemisphereLight(0x6c87a8, 0x2a1b12, 0.58);
    this.root.add(hemi);

    const fill = new THREE.DirectionalLight(0x9db9e6, 0.56);
    fill.position.set(-4, 2.6, 1.4);
    fill.target.position.set(0.4, 0.9, -2.2);
    this.root.add(fill);
    this.root.add(fill.target);

    this.windowLight = new THREE.RectAreaLight(0x8fb6ee, 7.2, LAYOUT.window.width, LAYOUT.window.height);
    this.windowLight.position.set(LAYOUT.window.center.x + 0.02, LAYOUT.window.center.y, LAYOUT.window.center.z);
    this.windowLight.lookAt(0.2, 0.9, -2.2);
    this.root.add(this.windowLight);

    // Lámpara articulada: única fuente con sombras.
    this.spot = new THREE.SpotLight(0xffb26b, 58, 4.4, 0.66, 0.7, 2);
    this.spot.position.copy(LAYOUT.lamp.head);
    this.spot.target.position.copy(LAYOUT.lamp.target);
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.bias = -0.00035;
    this.spot.shadow.normalBias = 0.012;
    this.spot.shadow.radius = 3;
    this.spot.shadow.camera.near = 0.1;
    this.spot.shadow.camera.far = 4;
    this.root.add(this.spot);
    this.root.add(this.spot.target);

    const bulbGlow = new THREE.PointLight(0xffc286, 0.9, 1.6, 2);
    bulbGlow.position.copy(LAYOUT.lamp.head).add(new THREE.Vector3(0, -0.03, 0));
    this.root.add(bulbGlow);

    // Polvo suspendido en el haz de la lámpara.
    const count = 68;
    this.dustPositions = new Float32Array(count * 3);
    this.dustSpeed = new Float32Array(count);
    let seed = 1337;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      this.dustPositions[i * 3] = LAYOUT.lamp.target.x + (random() - 0.5) * 1.1;
      this.dustPositions[i * 3 + 1] = 0.82 + random() * 0.8;
      this.dustPositions[i * 3 + 2] = LAYOUT.lamp.target.z + (random() - 0.5) * 0.9;
      this.dustSpeed[i] = 0.008 + random() * 0.028;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMaterial = new THREE.PointsMaterial({
      color: 0xffd2a0,
      size: 0.0026,
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geometry, dustMaterial);
    this.dust.frustumCulled = false;
    this.root.add(this.dust);

    this.buildRoomLight();
    scene.add(this.root);
  }


  /** Dos tubos fluorescentes físicos + dos point lights sin sombras. */
  private buildRoomLight(): void {
    for (const position of [new THREE.Vector3(-0.85, 2.82, -1.55), new THREE.Vector3(1.25, 2.82, -1.55)]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.18), new THREE.MeshStandardMaterial({
        color: 0x4b5256,
        roughness: 0.63,
        metalness: 0.42,
      }));
      housing.position.copy(position);
      housing.castShadow = false;
      this.root.add(housing);
      for (const zOffset of [-0.045, 0.045]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 16), this.overheadMaterial);
        tube.rotation.z = Math.PI / 2;
        tube.position.copy(position).add(new THREE.Vector3(0, -0.053, zOffset));
        tube.layers.enable(1);
        this.overheadTubes.push(tube);
        this.root.add(tube);
      }
      const source = new THREE.PointLight(0xcfe0ff, 0, 5.2, 1.75);
      source.position.copy(position).add(new THREE.Vector3(0, -0.06, 0));
      source.castShadow = false;
      this.overheadSources.push(source);
      this.root.add(source);
    }
  }

  setRoomLight(enabled: boolean): void {
    if (this.roomLightEnabled === enabled) return;
    this.roomLightEnabled = enabled;
    this.overheadMaterial.emissiveIntensity = enabled ? 2.3 : 0;
    for (const source of this.overheadSources) source.intensity = enabled ? 8.2 : 0;
  }

  get roomLightOn(): boolean {
    return this.roomLightEnabled;
  }

  private buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
    const envScene = new THREE.Scene();
    const room = new THREE.Mesh(
      new THREE.BoxGeometry(12, 6, 12),
      new THREE.MeshBasicMaterial({ color: 0x15181b, side: THREE.BackSide }),
    );
    envScene.add(room);
    // Ventana fría.
    const cool = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 2.6),
      new THREE.MeshBasicMaterial({ color: 0x4f74a8, side: THREE.DoubleSide }),
    );
    cool.position.set(-5.9, 1.2, 0);
    cool.rotation.y = Math.PI / 2;
    envScene.add(cool);
    // Charco cálido de la lámpara.
    const warm = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xff9a4f, side: THREE.DoubleSide }),
    );
    warm.position.set(3.4, 2.4, -2.2);
    warm.rotation.x = Math.PI / 2;
    envScene.add(warm);
    // Techo tenue.
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshBasicMaterial({ color: 0x262e38, side: THREE.DoubleSide }),
    );
    ceiling.position.set(0, 2.9, 0);
    ceiling.rotation.x = Math.PI / 2;
    envScene.add(ceiling);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const texture = pmrem.fromScene(envScene, 0.08).texture;
    pmrem.dispose();
    envScene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
    });
    return texture;
  }

  setShadowQuality(size: number): void {
    if (this.spot.shadow.mapSize.width === size) return;
    this.spot.shadow.mapSize.set(size, size);
    this.spot.shadow.map?.dispose();
    this.spot.shadow.map = null;
    // El mapa se recompone en el siguiente frame marcado por Game.
  }

  update(dt: number): void {
    this.dustTime += dt;
    for (let i = 0; i < this.dustSpeed.length; i += 1) {
      const speed = this.dustSpeed[i] ?? 0.01;
      const yIndex = i * 3 + 1;
      this.dustPositions[yIndex] = (this.dustPositions[yIndex] ?? 1) + speed * dt;
      if ((this.dustPositions[yIndex] ?? 0) > 1.9) this.dustPositions[yIndex] = 0.82;
      const xIndex = i * 3;
      this.dustPositions[xIndex] = (this.dustPositions[xIndex] ?? 0) + Math.sin(this.dustTime * 0.3 + i) * 0.0009;
    }
    const attr = this.dust.geometry.getAttribute('position');
    attr.needsUpdate = true;
    // Parpadeo mínimo del filamento.
    const flicker = 1 + Math.sin(this.dustTime * 7.3) * 0.012 + Math.sin(this.dustTime * 23.1) * 0.005;
    this.spot.intensity = 58 * flicker;
  }

  dispose(): void {
    this.environment.dispose();
    this.dust.geometry.dispose();
    (this.dust.material as THREE.Material).dispose();
  }

  get palette(): typeof PALETTE {
    return PALETTE;
  }
}
