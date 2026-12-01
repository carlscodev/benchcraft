import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const BLUR_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    direction: { value: new THREE.Vector2(1, 0) },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 direction;
    uniform vec2 resolution;
    varying vec2 vUv;
    void main() {
      vec2 step = direction / resolution;
      vec3 color = texture2D(tDiffuse, vUv).rgb * 0.227027;
      color += texture2D(tDiffuse, vUv + step * 1.384615).rgb * 0.316216;
      color += texture2D(tDiffuse, vUv - step * 1.384615).rgb * 0.316216;
      color += texture2D(tDiffuse, vUv + step * 3.230769).rgb * 0.070270;
      color += texture2D(tDiffuse, vUv - step * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

const COMPOSITE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    strength: { value: 0.9 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    uniform float strength;
    varying vec2 vUv;
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      vec3 bloom = texture2D(tBloom, vUv).rgb;
      gl_FragColor = vec4(base + bloom * strength, 1.0);
    }
  `,
};

const VIGNETTE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    intensity: { value: 0.24 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float intensity;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      vec2 centered = (vUv - 0.5) * vec2(1.0, 1.12);
      float falloff = smoothstep(0.22, 0.78, length(centered));
      color.rgb *= 1.0 - falloff * intensity;
      gl_FragColor = color;
    }
  `,
};

/**
 * Bloom real por capas: la escena principal se renderiza completa; después se
 * renderiza SÓLO la capa 1 (pantalla, LEDs, ventana) sobre un target aparte,
 * se desenfoca en dos pasadas y se suma. Ningún objeto no emisivo contribuye.
 */
class SelectiveBloomPass extends Pass {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly emissiveTarget: THREE.WebGLRenderTarget;
  private readonly blurA: THREE.WebGLRenderTarget;
  private readonly blurB: THREE.WebGLRenderTarget;
  private readonly blurQuad: FullScreenQuad;
  private readonly compositeQuad: FullScreenQuad;
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  strength = 0.9;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
  ) {
    super();
    this.scene = scene;
    this.camera = camera;
    const halfWidth = Math.max(1, Math.floor(width / 2));
    const halfHeight = Math.max(1, Math.floor(height / 2));
    const targetOptions: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.emissiveTarget = new THREE.WebGLRenderTarget(halfWidth, halfHeight, targetOptions);
    this.blurA = new THREE.WebGLRenderTarget(halfWidth, halfHeight, targetOptions);
    this.blurB = new THREE.WebGLRenderTarget(halfWidth, halfHeight, targetOptions);
    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(BLUR_SHADER.uniforms),
      vertexShader: BLUR_SHADER.vertexShader,
      fragmentShader: BLUR_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.blurMaterial.uniforms['resolution']!.value.set(halfWidth, halfHeight);
    this.compositeMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(COMPOSITE_SHADER.uniforms),
      vertexShader: COMPOSITE_SHADER.vertexShader,
      fragmentShader: COMPOSITE_SHADER.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.blurQuad = new FullScreenQuad(this.blurMaterial);
    this.compositeQuad = new FullScreenQuad(this.compositeMaterial);
    this.needsSwap = true;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    const oldMask = this.camera.layers.mask;
    const oldAutoClear = renderer.autoClear;
    const oldBackground = this.scene.background;
    const oldFog = this.scene.fog;
    const oldClearColor = renderer.getClearColor(new THREE.Color());
    const oldClearAlpha = renderer.getClearAlpha();

    this.camera.layers.set(1);
    this.scene.background = null;
    this.scene.fog = null;
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.emissiveTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);

    this.camera.layers.mask = oldMask;
    this.scene.background = oldBackground;
    this.scene.fog = oldFog;
    renderer.autoClear = oldAutoClear;
    renderer.setClearColor(oldClearColor, oldClearAlpha);

    // Desenfoque separable, dos pasadas con radios distintos.
    const passes: Array<[THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, number, number]> = [
      [this.emissiveTarget, this.blurA, 1, 0],
      [this.blurA, this.blurB, 0, 1],
      [this.blurB, this.blurA, 1.8, 0],
      [this.blurA, this.blurB, 0, 1.8],
    ];
    for (const [source, destination, dx, dy] of passes) {
      this.blurMaterial.uniforms['tDiffuse']!.value = source.texture;
      this.blurMaterial.uniforms['direction']!.value.set(dx, dy);
      renderer.setRenderTarget(destination);
      renderer.clear();
      this.blurQuad.render(renderer);
    }

    this.compositeMaterial.uniforms['tDiffuse']!.value = readBuffer.texture;
    this.compositeMaterial.uniforms['tBloom']!.value = this.blurB.texture;
    this.compositeMaterial.uniforms['strength']!.value = this.strength;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.compositeQuad.render(renderer);
  }

  override setSize(width: number, height: number): void {
    const halfWidth = Math.max(1, Math.floor(width / 2));
    const halfHeight = Math.max(1, Math.floor(height / 2));
    this.emissiveTarget.setSize(halfWidth, halfHeight);
    this.blurA.setSize(halfWidth, halfHeight);
    this.blurB.setSize(halfWidth, halfHeight);
    this.blurMaterial.uniforms['resolution']!.value.set(halfWidth, halfHeight);
  }

  override dispose(): void {
    this.emissiveTarget.dispose();
    this.blurA.dispose();
    this.blurB.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.blurQuad.dispose();
    this.compositeQuad.dispose();
  }
}

export class PostFx {
  readonly composer: EffectComposer;
  readonly bloom: SelectiveBloomPass;
  readonly ssao: SSAOPass;
  readonly vignette: ShaderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(scene, camera));
    this.ssao = new SSAOPass(scene, camera, width, height);
    this.ssao.kernelRadius = 0.09;
    this.ssao.minDistance = 0.001;
    this.ssao.maxDistance = 0.18;
    this.ssao.enabled = false;
    this.composer.addPass(this.ssao);
    this.bloom = new SelectiveBloomPass(scene, camera, width, height);
    this.composer.addPass(this.bloom);
    this.vignette = new ShaderPass(VIGNETTE_SHADER);
    this.composer.addPass(this.vignette);
    this.composer.addPass(new OutputPass());
  }

  setBloom(enabled: boolean): void {
    this.bloom.enabled = enabled;
  }

  setSsao(enabled: boolean): void {
    this.ssao.enabled = enabled;
  }

  setPixelRatio(ratio: number): void {
    this.composer.setPixelRatio(ratio);
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  render(): void {
    this.composer.render();
  }
}
