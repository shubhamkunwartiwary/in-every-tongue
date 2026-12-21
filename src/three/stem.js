// Emerald stem, typographic leaves and sepals, all swaying from one root.
import * as THREE from 'three';
import { makeStemTexture, makeLeafTexture } from './typography.js';

const BASE_Y = -4.3;
const STEM_HEIGHT = 4.3;
const clamp01 = (value) => THREE.MathUtils.clamp(Number.isFinite(value) ? value : 0, 0, 1);

// The stem is a little thicker near the bloom so it visibly holds the flower.
const stemRadiusAt = (t) => 0.082 + 0.048 * t * t;
const stemTextRadiusAt = (t) => stemRadiusAt(t) + 0.018;

// Green calyx cup that wraps the base of the bloom, in world-like y values.
const CALYX_RINGS = [
  [0.105, 1.0],
  [0.15, 1.032],
  [0.24, 1.072],
  [0.35, 1.112],
  [0.46, 1.16],
  [0.52, 1.225],
];

function makeCalyxGeometry(radialSegments) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i < CALYX_RINGS.length; i += 1) {
    const [radius, y] = CALYX_RINGS[i];
    for (let j = 0; j <= radialSegments; j += 1) {
      const angle = (j / radialSegments) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      uvs.push(j / radialSegments, i / (CALYX_RINGS.length - 1));
    }
  }
  const row = radialSegments + 1;
  for (let i = 0; i < CALYX_RINGS.length - 1; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeCalyxWireGeometry(radialSegments) {
  const lines = [];
  const ringPoint = (ring, j) => {
    const [radius, y] = CALYX_RINGS[ring];
    const angle = (j / radialSegments) * Math.PI * 2;
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  };
  for (let i = 0; i < CALYX_RINGS.length; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      lines.push(...ringPoint(i, j), ...ringPoint(i, j + 1));
    }
  }
  const spokes = 12;
  for (let s = 0; s < spokes; s += 1) {
    const j = Math.round((s / spokes) * radialSegments);
    for (let i = 0; i < CALYX_RINGS.length - 1; i += 1) {
      lines.push(...ringPoint(i, j), ...ringPoint(i + 1, j));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function makeTaperedTubeGeometry(curve, tubularSegments, radialSegments, radiusAt, yOffset = 0) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    curve.getPointAt(t, point);
    point.y += yOffset;
    const radius = radiusAt(t);
    for (let j = 0; j <= radialSegments; j += 1) {
      const u = j / radialSegments;
      const angle = u * Math.PI * 2;
      normal.copy(frames.normals[i]).multiplyScalar(Math.cos(angle));
      binormal.copy(frames.binormals[i]).multiplyScalar(Math.sin(angle));
      positions.push(
        point.x + radius * (normal.x + binormal.x),
        point.y + radius * (normal.y + binormal.y),
        point.z + radius * (normal.z + binormal.z),
      );
      // X runs along the stem, Y wraps around it. The phrase strip is wide, so
      // words run lengthwise in three lanes around the tube.
      uvs.push(t, u);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeLeafGeometry(length, width, lengthSegments, widthSegments) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= lengthSegments; i += 1) {
    const v = i / lengthSegments;
    const silhouette = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.9))), 0.72);
    const curl = v * v;
    for (let j = 0; j <= widthSegments; j += 1) {
      const u = j / widthSegments;
      const across = u * 2 - 1;
      const x = across * width * 0.5 * silhouette;
      const fold = Math.sin(Math.PI * v) * (0.05 * (1 - Math.abs(across)) - 0.03 * Math.abs(across));
      const z = fold - 0.075 * curl;
      positions.push(x, length * v - length * 0.09 * curl, z);
      uvs.push(u, v);
    }
  }

  const row = widthSegments + 1;
  for (let i = 0; i < lengthSegments; i += 1) {
    for (let j = 0; j < widthSegments; j += 1) {
      const a = i * row + j;
      const b = a + 1;
      const c = (i + 1) * row + j + 1;
      const d = (i + 1) * row + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function findCurvePointAtY(curve, y) {
  const point = new THREE.Vector3();
  let best = curve.getPoint(0, new THREE.Vector3());
  let bestDistance = Math.abs(best.y - y);
  for (let i = 1; i <= 160; i += 1) {
    curve.getPoint(i / 160, point);
    const distance = Math.abs(point.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best.copy(point);
    }
  }
  return best;
}

export function createStem({ seed = 11, quality = 'high' } = {}) {
  const isLow = quality === 'low';
  const radialSegments = isLow ? 14 : 30;
  const tubularSegments = isLow ? 48 : 90;
  const leafLengthSegments = isLow ? 9 : 15;
  const leafWidthSegments = isLow ? 7 : 11;
  const leafCount = isLow ? 3 : 4;

  const group = new THREE.Group();
  group.name = 'Typographic stem';

  // Origin at the stem base, so stem sway carries every attached leaf.
  const swayRig = new THREE.Group();
  swayRig.name = 'Stem sway rig';
  swayRig.position.y = BASE_Y;
  group.add(swayRig);

  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const leafPivots = [];
  let disposed = false;

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -4.3, 0),
    new THREE.Vector3(0.12, -2.8, 0.05),
    new THREE.Vector3(-0.08, -1.2, 0),
    new THREE.Vector3(0.05, 0.7, 0.02),
    new THREE.Vector3(0.02, 1.2, 0.01),
    new THREE.Vector3(0, 1.72, 0),
  ], false, 'catmullrom', 0.45);

  const stemGeometry = makeTaperedTubeGeometry(
    stemCurve, tubularSegments, radialSegments,
    stemRadiusAt, STEM_HEIGHT,
  );
  geometries.add(stemGeometry);
  const stemMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0d4131,
    roughness: 0.4,
    clearcoat: 0.4,
    clearcoatRoughness: 0.4,
    emissive: 0x0a3326,
    emissiveIntensity: 0.65,
  });
  materials.add(stemMaterial);
  const stemMesh = new THREE.Mesh(stemGeometry, stemMaterial);
  stemMesh.name = 'Emerald stem';
  swayRig.add(stemMesh);

  const stemTexture = makeStemTexture({ seed });
  textures.add(stemTexture);
  stemTexture.wrapS = THREE.RepeatWrapping;
  stemTexture.wrapT = THREE.RepeatWrapping;
  stemTexture.repeat.set(2.4, 1);
  stemTexture.needsUpdate = true;

  const stemTextMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: stemTexture,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  materials.add(stemTextMaterial);
  const stemTextGeometry = makeTaperedTubeGeometry(
    stemCurve, tubularSegments, radialSegments,
    stemTextRadiusAt, STEM_HEIGHT,
  );
  geometries.add(stemTextGeometry);
  const stemText = new THREE.Mesh(stemTextGeometry, stemTextMaterial);
  stemText.name = 'Stem mint type';
  stemText.renderOrder = 2;
  swayRig.add(stemText);

  const leafTexture = makeLeafTexture({ seed });
  textures.add(leafTexture);
  leafTexture.wrapS = THREE.ClampToEdgeWrapping;
  leafTexture.wrapT = THREE.ClampToEdgeWrapping;
  leafTexture.needsUpdate = true;

  const leafMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x115a44,
    roughness: 0.48,
    clearcoat: 0.28,
    clearcoatRoughness: 0.5,
    emissive: 0x0a3a29,
    emissiveIntensity: 0.62,
    side: THREE.DoubleSide,
  });
  materials.add(leafMaterial);
  const leafTextMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: leafTexture,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  materials.add(leafTextMaterial);
  const veinMaterial = new THREE.LineBasicMaterial({
    color: 0x9fffd4,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  materials.add(veinMaterial);

  const leafSpecs = isLow
    ? [
        { y: -0.45, direction: new THREE.Vector3(0.9, 0.12, 0.34), phase: 0.3, length: 1.6, width: 0.68 },
        { y: -1.85, direction: new THREE.Vector3(-0.72, -0.1, -0.65), phase: 2.4, length: 1.55, width: 0.66 },
        { y: -3.1, direction: new THREE.Vector3(0.74, 0.08, -0.62), phase: 4.1, length: 1.4, width: 0.6 },
      ]
    : [
        { y: -0.42, direction: new THREE.Vector3(0.92, 0.16, 0.36), phase: 0.3, length: 1.65, width: 0.7 },
        { y: -1.35, direction: new THREE.Vector3(-0.74, -0.08, -0.67), phase: 1.8, length: 1.75, width: 0.74 },
        { y: -2.25, direction: new THREE.Vector3(0.74, 0.1, 0.67), phase: 3.2, length: 1.55, width: 0.66 },
        { y: -3.1, direction: new THREE.Vector3(-0.9, -0.04, 0.4), phase: 4.7, length: 1.42, width: 0.62 },
      ];

  for (let i = 0; i < leafCount; i += 1) {
    const spec = leafSpecs[i];
    const anchor = findCurvePointAtY(stemCurve, spec.y);
    const pivot = new THREE.Group();
    pivot.name = `Leaf pivot ${i + 1}`;
    pivot.position.set(anchor.x, anchor.y + STEM_HEIGHT, anchor.z);
    const direction = spec.direction.clone().normalize();
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    pivot.rotation.order = 'YXZ';
    const baseRotation = pivot.rotation.clone();
    swayRig.add(pivot);

    const petioleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.025, 0.07, 0.008),
      new THREE.Vector3(0, 0.16, 0),
    ]);
    const petioleGeometry = new THREE.TubeGeometry(
      petioleCurve, isLow ? 5 : 8, 0.018, isLow ? 5 : 7, false,
    );
    geometries.add(petioleGeometry);
    const petiole = new THREE.Mesh(petioleGeometry, stemMaterial);
    pivot.add(petiole);

    const leafGeometry = makeLeafGeometry(spec.length, spec.width, leafLengthSegments, leafWidthSegments);
    geometries.add(leafGeometry);
    const leafMesh = new THREE.Mesh(leafGeometry, leafMaterial);
    leafMesh.position.y = 0.16;
    pivot.add(leafMesh);

    const textMesh = new THREE.Mesh(leafGeometry, leafTextMaterial);
    textMesh.position.set(0, 0.16, 0.003);
    textMesh.renderOrder = 2;
    pivot.add(textMesh);

    // The same words on the back, turned so they read correctly from behind.
    const backTextMesh = new THREE.Mesh(leafGeometry, leafTextMaterial);
    backTextMesh.position.set(0, 0.16, -0.003);
    backTextMesh.rotation.y = Math.PI;
    backTextMesh.renderOrder = 2;
    pivot.add(backTextMesh);

    const veinSource = makeLeafGeometry(spec.length, spec.width, isLow ? 5 : 8, isLow ? 4 : 6);
    const veinGeometry = new THREE.WireframeGeometry(veinSource);
    veinSource.dispose();
    geometries.add(veinGeometry);
    const veinMesh = new THREE.LineSegments(veinGeometry, veinMaterial);
    veinMesh.position.set(0, 0.16, 0.005);
    veinMesh.renderOrder = 3;
    pivot.add(veinMesh);

    leafPivots.push({ pivot, baseRotation, phase: spec.phase });
  }

  // Green calyx cup at the stem top that wraps the base of the bloom. The red
  // heart sits inside it, so the flower reads as part of the stem.
  const calyxGeometry = makeCalyxGeometry(radialSegments);
  geometries.add(calyxGeometry);
  const calyx = new THREE.Mesh(calyxGeometry, leafMaterial);
  calyx.name = 'Calyx cup';
  calyx.position.y = STEM_HEIGHT;
  swayRig.add(calyx);
  const calyxText = new THREE.Mesh(calyxGeometry, leafTextMaterial);
  calyxText.name = 'Calyx mint type';
  calyxText.position.y = STEM_HEIGHT;
  calyxText.scale.set(1.015, 1, 1.015);
  calyxText.renderOrder = 2;
  swayRig.add(calyxText);
  const calyxWireGeometry = makeCalyxWireGeometry(radialSegments);
  geometries.add(calyxWireGeometry);
  const calyxWire = new THREE.LineSegments(calyxWireGeometry, veinMaterial);
  calyxWire.name = 'Calyx mesh';
  calyxWire.position.y = STEM_HEIGHT;
  calyxWire.scale.set(1.03, 1, 1.03);
  calyxWire.renderOrder = 3;
  swayRig.add(calyxWire);

  // Sepals splay out from the calyx rim under the bloom.
  const sepalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x0f4f3a,
    roughness: 0.46,
    clearcoat: 0.24,
    clearcoatRoughness: 0.5,
    emissive: 0x0a3426,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  materials.add(sepalMaterial);
  const sepalTextMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: leafTexture,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  materials.add(sepalTextMaterial);

  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.24;
    const direction = new THREE.Vector3(
      Math.cos(angle) * 0.93,
      0.34 + 0.05 * Math.sin(angle * 2),
      Math.sin(angle) * 0.93,
    ).normalize();
    const sepalPivot = new THREE.Group();
    // World y is the curve y (the rig sits at BASE_Y). The rim sits at y 1.21.
    sepalPivot.position.set(Math.cos(angle) * 0.5, 1.21 + STEM_HEIGHT, Math.sin(angle) * 0.5);
    sepalPivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    swayRig.add(sepalPivot);

    const length = 0.82 + 0.08 * Math.sin(i * 2.1);
    const sepalGeometry = makeLeafGeometry(length, 0.3, isLow ? 8 : 12, isLow ? 6 : 8);
    geometries.add(sepalGeometry);
    const sepal = new THREE.Mesh(sepalGeometry, sepalMaterial);
    sepalPivot.add(sepal);

    const sepalText = new THREE.Mesh(sepalGeometry, sepalTextMaterial);
    sepalText.position.z = 0.002;
    sepalText.renderOrder = 2;
    sepalPivot.add(sepalText);

    const sepalBackText = new THREE.Mesh(sepalGeometry, sepalTextMaterial);
    sepalBackText.position.z = -0.002;
    sepalBackText.rotation.y = Math.PI;
    sepalBackText.renderOrder = 2;
    sepalPivot.add(sepalBackText);
  }

  let stemRotationX = 0;
  let stemRotationZ = 0;

  function update(time, delta, state = {}) {
    if (disposed) return;
    const t = Number.isFinite(time) ? time : 0;
    const dt = THREE.MathUtils.clamp(Number.isFinite(delta) ? delta : 0, 0, 0.05);
    const smoothing = dt > 0 ? 1 - Math.exp(-dt * 8) : 0;
    const wind = clamp01(state.wind ?? 0.6);
    const openness = clamp01(state.openness);
    const pointer = state.pointer || {};
    const pointerX = THREE.MathUtils.clamp(Number.isFinite(pointer.x) ? pointer.x : 0, -1, 1);
    const pointerY = THREE.MathUtils.clamp(Number.isFinite(pointer.y) ? pointer.y : 0, -1, 1);

    const targetZ = Math.sin(t * 0.72) * (0.008 + 0.004 * wind);
    const targetX = Math.cos(t * 0.58 + 0.7) * (0.006 + 0.004 * wind);
    stemRotationZ = THREE.MathUtils.lerp(stemRotationZ, targetZ, smoothing);
    stemRotationX = THREE.MathUtils.lerp(stemRotationX, targetX, smoothing);
    swayRig.rotation.set(stemRotationX, 0, stemRotationZ);

    for (const leaf of leafPivots) {
      const sway = Math.sin(t * 0.75 + leaf.phase) * 0.038 * Math.sqrt(wind);
      const targetX = leaf.baseRotation.x + sway + openness * 0.025 - pointerY * 0.018;
      const targetZ = leaf.baseRotation.z + Math.cos(t * 0.63 + leaf.phase) * 0.013 * Math.sqrt(wind) +
        pointerX * 0.02;
      leaf.pivot.rotation.x = THREE.MathUtils.lerp(leaf.pivot.rotation.x, targetX, smoothing);
      leaf.pivot.rotation.z = THREE.MathUtils.lerp(leaf.pivot.rotation.z, targetZ, smoothing);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    geometries.clear();
    materials.clear();
    textures.clear();
    group.clear();
  }

  return { group, update, dispose };
}
