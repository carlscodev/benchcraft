import * as THREE from 'three';
import type { MaterialLibrary } from './Materials';
import { box, cylinder, mergeStaticChildren, mesh, roundedBox, torus } from './Kit';

function rod(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const direction = new THREE.Vector3().subVectors(end, start);
  const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), 12);
  const object = mesh(geometry, material);
  object.position.copy(start).add(end).multiplyScalar(0.5);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return object;
}

/** Silla gaming tipo racing, con pistón, cinco ruedas y costuras centrales. */
export function buildGamingChair(materials: MaterialLibrary): {
  readonly group: THREE.Group;
  readonly wheels: readonly THREE.Object3D[];
} {
  const group = new THREE.Group();
  group.name = 'gaming-chair';
  const wheels: THREE.Mesh[] = [];
  // Pata telescópica y cinco brazos metálicos.
  group.add(cylinder(0.047, 0.055, 0.22, materials.steelDark, 20, [0, 0.34, 0]));
  group.add(cylinder(0.075, 0.075, 0.048, materials.aluminiumDark, 20, [0, 0.45, 0]));
  group.add(cylinder(0.085, 0.09, 0.018, materials.blackPlasticGloss, 20, [0, 0.315, 0]));
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const caster = new THREE.Vector3(Math.cos(angle) * 0.335, 0.065, Math.sin(angle) * 0.335);
    group.add(rod(new THREE.Vector3(0, 0.3, 0), caster, 0.023, materials.aluminiumDark));
    const fork = roundedBox(0.036, 0.042, 0.044, materials.blackPlastic, 0.006, [caster.x, 0.053, caster.z]);
    group.add(fork);
    for (const side of [-1, 1]) {
      const wheel = cylinder(0.035, 0.035, 0.015, materials.blackPlasticGloss, 20);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.copy(caster);
      const tangent = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(side * 0.015);
      wheel.position.add(tangent);
      wheel.userData['noMerge'] = true;
      group.add(wheel);
      wheels.push(wheel);
      const hub = cylinder(0.012, 0.012, 0.016, materials.steel, 12);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      group.add(hub);
    }
  }

  // Cojín del asiento con bolsters laterales levantados.
  group.add(roundedBox(0.56, 0.095, 0.49, materials.blackPlastic, 0.095, [0, 0.51, -0.02]));
  group.add(roundedBox(0.43, 0.06, 0.37, materials.rubber, 0.07, [0, 0.562, -0.045]));
  for (const side of [-1, 1]) {
    const bolster = roundedBox(0.085, 0.075, 0.45, materials.blackPlasticGloss, 0.052, [side * 0.238, 0.587, -0.018]);
    bolster.rotation.z = side * -0.055;
    group.add(bolster);
  }
  // Respaldo con perfil real. Plano XY, extrusión y reclinado.
  const outline = new THREE.Shape();
  outline.moveTo(-0.205, 0);
  outline.bezierCurveTo(-0.25, 0.17, -0.235, 0.35, -0.25, 0.53);
  outline.bezierCurveTo(-0.257, 0.66, -0.209, 0.75, -0.17, 0.755);
  outline.lineTo(0.17, 0.755);
  outline.bezierCurveTo(0.209, 0.75, 0.257, 0.66, 0.25, 0.53);
  outline.bezierCurveTo(0.235, 0.35, 0.25, 0.17, 0.205, 0);
  outline.bezierCurveTo(0.19, -0.04, -0.19, -0.04, -0.205, 0);
  const back = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outline, { depth: 0.082, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 18 }),
    materials.blackPlastic,
  );
  back.rotation.x = -0.13;
  back.position.set(0, 0.57, 0.24);
  back.castShadow = true;
  back.receiveShadow = true;
  group.add(back);
  // Inserción textil central y filete naranja de competición.
  const insert = roundedBox(0.315, 0.48, 0.044, materials.rubber, 0.043, [0, 0.918, 0.186]);
  insert.rotation.x = -0.13;
  group.add(insert);
  const stripeSafety = new THREE.MeshStandardMaterial({ color: 0xc44628, roughness: 0.61, metalness: 0.08 });
  for (const side of [-1, 1]) {
    const stripe = roundedBox(0.014, 0.455, 0.007, stripeSafety, 0.004, [side * 0.166, 0.93, 0.164]);
    stripe.rotation.x = -0.13;
    stripe.rotation.z = side * 0.04;
    group.add(stripe);
  }
  // Costuras blancas sobre la zona lumbar y respaldo.
  for (let i = 0; i < 8; i += 1) {
    const stitch = box(0.003, 0.001, 0.003, materials.paper, [i * 0.018 - 0.063, 0.717, 0.14]);
    group.add(stitch);
  }
  // Reposacabezas y almohada lumbar protegida por correas.
  const headrest = roundedBox(0.31, 0.115, 0.095, materials.rubber, 0.047, [0, 1.23, 0.158]);
  headrest.rotation.x = -0.13;
  group.add(headrest);
  for (const side of [-1, 1]) {
    const strap = roundedBox(0.011, 0.14, 0.03, materials.blackPlasticGloss, 0.004, [side * 0.125, 1.23, 0.203]);
    strap.rotation.z = side * 0.15;
    group.add(strap);
  }
  const lumbar = roundedBox(0.365, 0.136, 0.072, materials.blackPlasticGloss, 0.05, [0, 0.774, 0.23]);
  lumbar.rotation.x = -0.13;
  group.add(lumbar);

  // Diadema marca bordada: triángulo de pintura, no un sprite externo.
  const badge = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.055, 3), new THREE.MeshStandardMaterial({
    color: 0xd7d1c2,
    roughness: 0.58,
    metalness: 0.04,
  }));
  badge.rotation.x = Math.PI / 2 + 0.13;
  badge.position.set(0, 1.21, 0.19);
  group.add(badge);

  // Brazos con regulación de altura y almohadilla.
  for (const side of [-1, 1]) {
    group.add(rod(new THREE.Vector3(side * 0.262, 0.53, 0.06), new THREE.Vector3(side * 0.31, 0.74, 0.06), 0.018, materials.steelDark));
    group.add(roundedBox(0.083, 0.045, 0.285, materials.rubber, 0.028, [side * 0.31, 0.775, -0.037]));
    group.add(box(0.009, 0.042, 0.009, materials.steel, [side * 0.319, 0.775, 0.042]));
  }
  // Pivote inferior y cable lateral.
  group.add(box(0.18, 0.005, 0.055, materials.blackPlastic, [0, 0.485, 0.1]));
  group.add(torus(0.008, 0.0025, materials.steelDark, 8, 14).rotateX(Math.PI / 2));
  group.children[group.children.length - 1]?.position.set(-0.042, 0.484, 0.115);

  mergeStaticChildren(group);
  return { group, wheels };
}
