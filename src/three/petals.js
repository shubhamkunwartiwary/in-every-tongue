// Procedural typographic peony. Every petal is a curved surface cut from text.
import * as THREE from 'three';
import { makePetalTexture, mulberry32 } from './typography.js';

const HIGH_RINGS = [3, 4, 5, 6, 7, 8, 9, 10]; // 52 petals in 8 layers
const LOW_RINGS = [2, 3, 4, 5, 6, 7]; // 27 petals in 6 layers
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function makePetalSurface({ length, width, columns, rows, phase, asymmetry }) {
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3);
  const uvs = new Float32Array((columns + 1) * (rows + 1) * 2);
  const indices = [];

  const vertexPosition = (column, row) => {
    const u = column / columns;
    const v = row / rows;
    const across = u * 2 - 1;

    // Narrow at the base, broadest through the upper middle, softly rounded tip.
    const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.78))), 0.56);
    const tipRound = 1 - 0.20 * smoothstep(0.8, 1, v);
    const halfWidth = width * 0.5 * (0.08 + 0.92 * body) * tipRound;
    const x = across * halfWidth * (1 + asymmetry * across);

    const edgeWeight = Math.pow(Math.abs(across), 1.55);
    const ruffle = 0.062 * Math.pow(v, 3) *
      Math.sin(phase + across * 8.3 + v * 2.1) * edgeWeight;
    const y = length * v + ruffle;

    const cup = -0.215 * (1 - across * across) * Math.sin(Math.PI * v);
    const curl = 0.115 * v * v;
    const wobble = 0.045 * Math.sin(phase + v * 5.4 + across * 2.3) * Math.sin(Math.PI * v);
    const edgeLift = 0.045 * edgeWeight * Math.sin(phase + across * 7.1) * Math.pow(v, 2.2);
    const z = cup + curl + wobble + edgeLift;

    return [x, y, z];
  };

  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const vertex = row * (columns + 1) + column;
      positions.set(vertexPosition(column, row), vertex * 3);
      uvs[vertex * 2] = column / columns;
      uvs[vertex * 2 + 1] = row / rows;
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  // Fine glowing grid, without the triangulation diagonals.
  const linePositions = [];
  const pushSegment = (aColumn, aRow, bColumn, bRow) => {
    linePositions.push(
      ...vertexPosition(aColumn, aRow),
      ...vertexPosition(bColumn, bRow),
    );
  };
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column < columns; column++) pushSegment(column, row, column + 1, row);
  }
  for (let column = 0; column <= columns; column++) {
    for (let row = 0; row < rows; row++) pushSegment(column, row, column, row + 1);
  }

  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  wireGeometry.computeBoundingSphere();

  return { geometry, wireGeometry };
}

export function createBloom({ seed = 7, quality = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'Typographic bloom';

  const baseSeed = Number.isFinite(Number(seed)) ? Number(seed) >>> 0 : 7;
  const petalNodes = [];
  const petalGeometries = new Set();
  const petalMaterials = new Set();
  const petalTextures = new Set();

  let wireMaterial = null;
  let currentQuality = null;
  let disposed = false;
  let clock = 0;
  let targetOpenness = 0;
  let history = [{ time: 0, value: 0 }];
  let ringSprings = [];

  // Luminous heart, only glimpsed when the petals part.
  const centerGeometry = new THREE.SphereGeometry(0.12, 18, 14);
  const centerMaterial = new THREE.MeshStandardMaterial({
    color: 0x36e4c2,
    emissive: 0x13aa88,
    emissiveIntensity: 1.8,
    roughness: 0.3,
    metalness: 0.08,
  });
  const center = new THREE.Mesh(centerGeometry, centerMaterial);
  center.name = 'Emerald pistil';
  center.position.set(0, 0.38, 0);
  group.add(center);

  // A deep rose heart fills the gaps between the innermost petals so the
  // bloom never opens into empty darkness from above.
  const coreGeometry = new THREE.SphereGeometry(0.68, 28, 20);
  const coreMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xa82a5e,
    roughness: 0.64,
    metalness: 0,
    clearcoat: 0.12,
    sheen: 1,
    sheenColor: 0xff9dbc,
    sheenRoughness: 0.55,
    emissive: 0x45101f,
    emissiveIntensity: 0.85,
  });
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  core.name = 'Rose heart';
  core.scale.set(1.05, 0.62, 1.05);
  core.position.set(0, -0.12, 0);
  group.add(core);

  const filamentGeometry = new THREE.CylinderGeometry(0.006, 0.009, 0.12, 5);
  const tipGeometry = new THREE.SphereGeometry(0.022, 8, 6);
  const filamentMaterial = new THREE.MeshStandardMaterial({
    color: 0x8fe8c1,
    emissive: 0x276f5b,
    emissiveIntensity: 0.8,
    roughness: 0.42,
    metalness: 0.18,
  });
  const tipMaterial = new THREE.MeshStandardMaterial({
    color: 0xf1cd7e,
    emissive: 0x9d651c,
    emissiveIntensity: 0.85,
    roughness: 0.38,
    metalness: 0.48,
  });

  const centerRandom = mulberry32((baseSeed ^ 0x51a7e) >>> 0);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + (centerRandom() - 0.5) * 0.18;
    const radius = 0.075 + centerRandom() * 0.055;
    const height = 0.105 + centerRandom() * 0.045;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;

    const filament = new THREE.Mesh(filamentGeometry, filamentMaterial);
    filament.position.set(x * 0.72, 0.43 + height * 0.5, z * 0.72);
    filament.rotation.z = Math.sin(angle) * 0.18;
    filament.rotation.x = Math.cos(angle) * 0.18;
    group.add(filament);

    const tip = new THREE.Mesh(tipGeometry, tipMaterial);
    tip.position.set(x, 0.43 + height, z);
    group.add(tip);
  }

  function sampleHistory(sampleTime) {
    if (sampleTime <= history[0].time) return history[0].value;
    const last = history[history.length - 1];
    if (sampleTime >= last.time) return last.value;
    for (let i = history.length - 1; i > 0; i--) {
      const newer = history[i];
      const older = history[i - 1];
      if (sampleTime >= older.time) {
        const span = newer.time - older.time || 1;
        return THREE.MathUtils.lerp(older.value, newer.value, (sampleTime - older.time) / span);
      }
    }
    return last.value;
  }

  function clearPetals() {
    for (const node of petalNodes) group.remove(node);
    petalNodes.length = 0;
    for (const geometry of petalGeometries) geometry.dispose();
    for (const material of petalMaterials) material.dispose();
    for (const texture of petalTextures) texture.dispose();
    petalGeometries.clear();
    petalMaterials.clear();
    petalTextures.clear();
    if (wireMaterial) {
      wireMaterial.dispose();
      wireMaterial = null;
    }
  }

  function buildPetals(q) {
    clearPetals();
    currentQuality = q;

    const counts = q === 'low' ? LOW_RINGS : HIGH_RINGS;
    const columns = q === 'low' ? 10 : 14;
    const rows = q === 'low' ? 14 : 20;
    const random = mulberry32((baseSeed ^ (q === 'low' ? 0x10f : 0x71a9)) >>> 0);
    const ringCount = counts.length;

    wireMaterial = new THREE.LineBasicMaterial({
      color: 0xffa3c8,
      transparent: true,
      opacity: q === 'low' ? 0.13 : 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    ringSprings = Array.from({ length: ringCount }, () => ({
      value: targetOpenness,
      velocity: 0,
    }));

    for (let ring = 0; ring < ringCount; ring++) {
      const t = ring / (ringCount - 1);
      const textureSeed = (baseSeed + Math.imul(ring + 1, 0x9e3779b1)) >>> 0;
      const texture = makePetalTexture({
        seed: textureSeed,
        ring,
        width: q === 'low' ? 512 : 768,
        height: q === 'low' ? 683 : 1024,
      });
      petalTextures.add(texture);

      const material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: texture,
        side: THREE.DoubleSide,
        roughness: 0.56,
        metalness: 0,
        clearcoat: 0.24,
        clearcoatRoughness: 0.62,
        sheen: 1,
        sheenColor: 0xff8fb6,
        sheenRoughness: 0.5,
        emissive: new THREE.Color(0x520d25).multiplyScalar(1 - t * 0.22),
        emissiveIntensity: 0.58 + (1 - t) * 0.12,
        transparent: true,
        opacity: 0.98,
        depthWrite: true,
      });
      petalMaterials.add(material);

      const baseRadius = THREE.MathUtils.lerp(0.11, 0.82, t);
      const baseY = THREE.MathUtils.lerp(0.1, -0.3, t);
      const length = THREE.MathUtils.lerp(1.24, 2.08, t);
      const width = THREE.MathUtils.lerp(0.94, 2.06, t);
      const closedTilt = THREE.MathUtils.lerp(0.045, 0.3, t);
      const openTilt = THREE.MathUtils.lerp(0.74, 1.18, t);
      const count = counts[ring];

      for (let i = 0; i < count; i++) {
        const theta = (i / count) * Math.PI * 2 + ring * GOLDEN_ANGLE + (random() - 0.5) * 0.12;
        const phase = random() * Math.PI * 2;
        const asymmetry = (random() - 0.5) * 0.1;

        const pivot = new THREE.Group();
        pivot.name = `Petal r${ring} p${i}`;
        pivot.position.set(Math.sin(theta) * baseRadius, baseY, Math.cos(theta) * baseRadius);
        // YXZ order tilts the petal outward first, then turns it around the
        // flower axis. With the default XYZ order every petal would fan toward
        // +Z instead of forming a radial bloom.
        pivot.rotation.order = 'YXZ';
        pivot.rotation.y = theta;
        pivot.rotation.x = closedTilt;
        group.add(pivot);
        petalNodes.push(pivot);

        const { geometry, wireGeometry } = makePetalSurface({
          length, width, columns, rows, phase, asymmetry,
        });
        petalGeometries.add(geometry);
        petalGeometries.add(wireGeometry);

        const petal = new THREE.Mesh(geometry, material);
        petal.name = `Text petal r${ring} p${i}`;
        pivot.add(petal);

        if (q !== 'low' || ring % 2 === 0) {
          const wire = new THREE.LineSegments(wireGeometry, wireMaterial);
          wire.name = `Petal mesh r${ring} p${i}`;
          wire.renderOrder = 2;
          pivot.add(wire);
        } else {
          wireGeometry.dispose();
          petalGeometries.delete(wireGeometry);
        }

        pivot.userData.petalRig = {
          ring, theta, phase, closedTilt, openTilt, length, openness: targetOpenness,
        };
      }
    }
  }

  function setQuality(q) {
    if (disposed) return;
    const nextQuality = q === 'low' ? 'low' : 'high';
    if (nextQuality !== currentQuality) buildPetals(nextQuality);
  }

  function update(time, delta, state = {}) {
    if (disposed) return;
    const dt = clamp(Number.isFinite(delta) ? delta : 0, 0, 0.05);
    const safeTime = Number.isFinite(time) ? time : clock;
    const openness = clamp(Number(state.openness) || 0, 0, 1.08);
    const pointer = state.pointer || {};
    const pointerX = clamp(Number(pointer.x) || 0, -1, 1);
    const pointerY = clamp(Number(pointer.y) || 0, -1, 1);
    const wind = clamp(Number(state.wind ?? 0.6) || 0, 0, 1);
    const energy = clamp(Number(state.energy) || 0, 0, 1);

    targetOpenness = openness;
    clock += dt;
    history.push({ time: clock, value: targetOpenness });
    while (history.length > 2 && history[1].time < clock - 0.35) history.shift();

    for (let ring = 0; ring < ringSprings.length; ring++) {
      const spring = ringSprings[ring];
      const delayedTarget = sampleHistory(clock - ring * 0.025);
      const acceleration = 30 * (delayedTarget - spring.value) - 8 * spring.velocity;
      spring.velocity += acceleration * dt;
      spring.value += spring.velocity * dt;
      if (spring.value < -0.02 || spring.value > 1.08) {
        spring.value = clamp(spring.value, -0.02, 1.08);
        spring.velocity *= 0.35;
      }
    }

    group.rotation.x = pointerY * 0.022 + Math.sin(safeTime * 0.23) * 0.006;
    group.rotation.z = -pointerX * 0.024 + Math.sin(safeTime * 0.19) * 0.007;
    group.rotation.y = Math.sin(safeTime * 0.16) * 0.012;

    for (const pivot of petalNodes) {
      const rig = pivot.userData.petalRig;
      const ringOpen = ringSprings[rig.ring]?.value ?? openness;
      rig.openness = ringOpen;

      const breath = Math.sin(safeTime * 0.85 + rig.ring * 0.6) * 0.024 * openness;
      const flutter = Math.sin(safeTime * (1.1 + rig.phase) + rig.phase * 13) *
        0.014 * (0.5 + wind);
      const radialPointer = pointerX * Math.sin(rig.theta) + pointerY * Math.cos(rig.theta);
      const pointerLean = radialPointer * 0.036;

      // Outer petals flutter a little more than the sheltered inner ones.
      const outer = rig.ring / Math.max(1, ringSprings.length - 1);
      pivot.rotation.x = THREE.MathUtils.lerp(rig.closedTilt, rig.openTilt, clamp(ringOpen, 0, 1.06)) +
        breath * (0.7 + outer * 0.6) + flutter * (0.6 + outer * 0.75) + pointerLean;
      pivot.rotation.z = Math.sin(safeTime * (0.9 + rig.phase * 0.1) + rig.phase) *
        0.015 * (0.4 + wind) + Math.cos(safeTime * 0.67 + rig.phase) * energy * 0.004;

      const size = THREE.MathUtils.lerp(0.86, 1, clamp(ringOpen, 0, 1));
      const breathingScale = 1 + Math.sin(safeTime * 0.85 + rig.ring * 0.6) * 0.006 * openness;
      pivot.scale.setScalar(size * breathingScale);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearPetals();
    group.remove(center);
    group.remove(core);
    centerGeometry.dispose();
    centerMaterial.dispose();
    coreGeometry.dispose();
    coreMaterial.dispose();
    filamentGeometry.dispose();
    tipGeometry.dispose();
    filamentMaterial.dispose();
    tipMaterial.dispose();
    for (const child of [...group.children]) group.remove(child);
    history.length = 0;
  }

  buildPetals(quality === 'low' ? 'low' : 'high');
  return { group, setQuality, update, dispose };
}
