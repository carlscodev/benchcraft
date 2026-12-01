import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialLibrary } from './Materials';

/**
 * Funde sólo los Mesh estáticos e inmediatos de un grupo. Los subgrupos (rotores,
 * mounts, paneles) permanecen intactos, al igual que hitboxes e instancing.
 * Mantiene los mismos materiales por índice, layers/flags, y conserva las
 * referencias a cualquier Mesh marcado con `userData.noMerge`.
 */
export function mergeStaticChildren(group: THREE.Group): void {
  const buckets = new Map<
    string,
    { material: THREE.Material; geometries: THREE.BufferGeometry[]; cast: boolean; receive: boolean; layers: number }
  >();
  const remove: THREE.Mesh[] = [];
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh)) continue;
    if (child instanceof THREE.InstancedMesh) continue;
    if (Array.isArray(child.material)) continue;
    if (child.userData['noMerge'] || child.userData['hitbox']) continue;
    if (child.material.visible === false) continue;
    child.updateMatrix();
    let geometry: THREE.BufferGeometry = child.geometry.clone().applyMatrix4(child.matrix);
    if (geometry.index) geometry = geometry.toNonIndexed();
    const count = geometry.getAttribute('position').count;
    const normalized = new THREE.BufferGeometry();
    normalized.setAttribute('position', geometry.getAttribute('position'));
    normalized.setAttribute('normal', geometry.getAttribute('normal'));
    const uv = geometry.getAttribute('uv');
    normalized.setAttribute(
      'uv',
      uv ?? new THREE.BufferAttribute(new Float32Array(count * 2), 2),
    );
    geometry.dispose();
    const finalGeometry: THREE.BufferGeometry = normalized;
    const key = `${child.material.uuid}:${child.layers.mask}:${child.castShadow}:${child.receiveShadow}:${child.renderOrder}`;
    const bucket: { material: THREE.Material; geometries: THREE.BufferGeometry[]; cast: boolean; receive: boolean; layers: number } = buckets.get(key) ?? {
      material: child.material,
      geometries: [],
      cast: child.castShadow,
      receive: child.receiveShadow,
      layers: child.layers.mask,
    };
    bucket.geometries.push(finalGeometry);
    buckets.set(key, bucket);
    remove.push(child);
  }
  if (remove.length < 2) return;
  for (const child of remove) group.remove(child);
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;
    const geometry = mergeGeometries(bucket.geometries, false);
    if (!geometry) continue;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const merged = mesh(geometry, bucket.material);
    merged.castShadow = bucket.cast;
    merged.receiveShadow = bucket.receive;
    merged.layers.mask = bucket.layers;
    group.add(merged);
  }
  for (const child of remove) child.geometry.dispose();
}

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = true;
  object.receiveShadow = true;
  if (position) object.position.set(...position);
  return object;
}

export function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(width, height, depth), material, position);
}

export function roundedBox(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  radius = 0.002,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  const geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
  return mesh(geometry, material, position);
}

export function cylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  material: THREE.Material,
  segments = 24,
  position?: THREE.Vector3Tuple,
  openEnded = false,
): THREE.Mesh {
  return mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1, openEnded),
    material,
    position,
  );
}

export function plane(
  width: number,
  height: number,
  material: THREE.Material,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  const object = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  if (position) object.position.set(...position);
  object.receiveShadow = true;
  return object;
}

export function torus(
  radius: number,
  tube: number,
  material: THREE.Material,
  radialSegments = 12,
  tubularSegments = 48,
): THREE.Mesh {
  return mesh(new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments), material);
}

export function labelPlane(
  width: number,
  height: number,
  texture: THREE.Texture,
  position?: THREE.Vector3Tuple,
): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.82,
    metalness: 0.02,
    toneMapped: true,
  });
  return plane(width, height, material, position);
}

/** Tornillo M3 genérico, eje +Y, cabeza en y=0. */
export function screw(
  materials: MaterialLibrary,
  options: { radius?: number; length?: number; thumbscrew?: boolean } = {},
): THREE.Group {
  const radius = options.radius ?? 0.0028;
  const length = options.length ?? 0.009;
  const group = new THREE.Group();
  const headRadius = options.thumbscrew ? radius * 3.2 : radius * 1.9;
  const headHeight = options.thumbscrew ? 0.006 : 0.0024;
  const head = cylinder(headRadius, headRadius, headHeight, materials.steel, options.thumbscrew ? 18 : 24, [
    0,
    headHeight / 2,
    0,
  ]);
  group.add(head);
  const shaft = cylinder(radius, radius * 0.86, length, materials.steel, 14, [
    0,
    -length / 2,
    0,
  ]);
  group.add(shaft);
  for (let i = 0; i < 4; i += 1) {
    const ring = torus(radius * 0.95, radius * 0.14, materials.steelDark, 6, 18);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -length * 0.16 - i * (length * 0.18);
    group.add(ring);
  }
  // Ranura fresada.
  const slot = box(headRadius * 1.55, 0.0012, headRadius * 0.34, materials.steelDark, [
    0,
    headHeight + 0.0002,
    0,
  ]);
  slot.castShadow = false;
  group.add(slot);
  if (options.thumbscrew) {
    for (let i = 0; i < 12; i += 1) {
      const knurl = box(0.0012, headHeight * 0.72, 0.0012, materials.steelDark);
      const a = (i / 12) * Math.PI * 2;
      knurl.position.set(Math.cos(a) * headRadius, headHeight / 2, Math.sin(a) * headRadius);
      knurl.rotation.y = a;
      knurl.castShadow = false;
      group.add(knurl);
    }
  }
  mergeStaticChildren(group);
  group.name = 'screw';
  return group;
}

function roundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

export interface FanAssembly {
  readonly group: THREE.Group;
  readonly rotor: THREE.Group;
}

/**
 * Ventilador de 120 mm en el plano XY, eje +Z. Las aspas se fusionan en una
 * sola malla para mantener las draw calls bajas.
 */
export function fan(materials: MaterialLibrary, size = 0.12, accent = false): FanAssembly {
  const group = new THREE.Group();
  const thickness = 0.025;
  const frameShape = roundedRectShape(size, size, 0.012);
  const hole = new THREE.Path();
  hole.absarc(0, 0, size * 0.455, 0, Math.PI * 2, true);
  frameShape.holes.push(hole);
  const frameGeometry = new THREE.ExtrudeGeometry(frameShape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.0012,
    bevelThickness: 0.0012,
    bevelSegments: 1,
    curveSegments: 36,
  });
  frameGeometry.translate(0, 0, -thickness / 2);
  group.add(mesh(frameGeometry, accent ? materials.blackPlasticGloss : materials.blackPlastic));

  // Marco interior con radios.
  for (let i = 0; i < 4; i += 1) {
    const spoke = box(0.004, size * 0.44, 0.004, materials.blackPlastic);
    spoke.position.z = -thickness * 0.36;
    spoke.rotation.z = (i / 4) * Math.PI * 2 + Math.PI / 4;
    group.add(spoke);
  }

  const rotor = new THREE.Group();
  rotor.name = 'rotor';
  const bladeGeometries: THREE.BufferGeometry[] = [];
  const hubRadius = size * 0.14;
  const tipRadius = size * 0.445;
  for (let i = 0; i < 9; i += 1) {
    const shape = new THREE.Shape();
    shape.moveTo(hubRadius, -0.002);
    shape.bezierCurveTo(hubRadius + 0.01, 0.012, tipRadius * 0.8, 0.03, tipRadius, 0.006);
    shape.bezierCurveTo(tipRadius * 0.86, -0.008, hubRadius + 0.02, -0.022, hubRadius, -0.002);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.0018,
      bevelEnabled: false,
      curveSegments: 10,
    });
    geometry.rotateX(-0.42);
    geometry.rotateZ((i / 9) * Math.PI * 2);
    bladeGeometries.push(geometry);
  }
  const blades = mergeGeometries(bladeGeometries, false);
  if (blades) {
    blades.computeVertexNormals();
    const bladeMesh = mesh(blades, accent ? materials.steelDark : materials.blackPlasticGloss);
    rotor.add(bladeMesh);
  }
  const hub = cylinder(hubRadius, hubRadius, 0.017, materials.blackPlastic, 28, [0, 0, 0.002]);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  const cap = cylinder(hubRadius * 0.72, hubRadius * 0.72, 0.0015, accent ? materials.redAccent : materials.steel, 28, [
    0,
    0,
    0.0115,
  ]);
  cap.rotation.x = Math.PI / 2;
  rotor.add(cap);
  group.add(rotor);

  for (let i = 0; i < 4; i += 1) {
    const mount = cylinder(0.0032, 0.0032, thickness + 0.002, materials.rubber, 10);
    mount.rotation.x = Math.PI / 2;
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    mount.position.set(Math.cos(a) * size * 0.43, Math.sin(a) * size * 0.43, 0);
    group.add(mount);
  }
  mergeStaticChildren(rotor);
  mergeStaticChildren(group);
  return { group, rotor };
}

/** Rejilla de ventilador con aletas reales (no textura) para el frontal. */
export function ventSlats(
  width: number,
  height: number,
  count: number,
  material: THREE.Material,
  axis: 'x' | 'y' = 'y',
): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const ratio = count === 1 ? 0.5 : i / (count - 1);
    if (axis === 'y') {
      const slat = box(width, 0.0028, 0.004, material);
      slat.position.set(0, -height / 2 + ratio * height, 0);
      slat.rotation.x = -0.28;
      group.add(slat);
    } else {
      const slat = box(0.0028, height, 0.004, material);
      slat.position.set(-width / 2 + ratio * width, 0, 0);
      slat.rotation.y = 0.28;
      group.add(slat);
    }
  }
  return group;
}

/** Carcasa de conector de plástico con pines dorados visibles. */
export function connectorBlock(
  materials: MaterialLibrary,
  width: number,
  height: number,
  depth: number,
  pins: number,
  color: 'black' | 'white' = 'black',
): THREE.Group {
  const group = new THREE.Group();
  const housing = roundedBox(
    width,
    height,
    depth,
    color === 'black' ? materials.blackPlastic : materials.paper,
    0.0015,
  );
  group.add(housing);
  const columns = Math.min(8, pins);
  const rows = Math.ceil(pins / columns);
  for (let i = 0; i < pins; i += 1) {
    const pin = box(0.0016, 0.0016, depth * 0.52, materials.gold);
    const col = i % columns;
    const row = Math.floor(i / columns);
    pin.position.set(
      -width * 0.38 + (col / Math.max(1, columns - 1)) * width * 0.76,
      height * 0.32 - (row / Math.max(1, rows - 1)) * height * 0.64,
      depth * 0.24,
    );
    group.add(pin);
  }
  const clip = box(width * 0.25, height * 0.18, depth * 0.2, materials.paper, [
    0,
    -height * 0.62,
    -depth * 0.1,
  ]);
  group.add(clip);
  mergeStaticChildren(group);
  return group;
}

/** Tubo de heatpipe con codo real, no una varilla recta. */
export function heatPipe(materials: MaterialLibrary, points: THREE.Vector3Tuple[], radius = 0.003): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geometry = new THREE.TubeGeometry(curve, 32, radius, 10, false);
  return mesh(geometry, materials.copper);
}

export function disposeGroup(group: THREE.Object3D): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material.dispose();
    }
  });
}
