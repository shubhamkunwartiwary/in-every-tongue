// Light, floating phrases, pollen and bloom for the stage.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makePhraseTexture } from './typography.js';
import { LANGUAGES } from '../data/languages.js';

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, value) {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function createAtmosphere({ scene, camera, renderer, quality = 'high', seed = 23 } = {}) {
  if (!scene || !camera || !renderer) {
    throw new TypeError('createAtmosphere requires scene, camera, and renderer.');
  }

  // Fresh random seed on every load, so the floating languages change each visit.
  const random = mulberry32((Math.random() * 0xffffffff) >>> 0);
  const isHigh = quality !== 'low';
  const group = new THREE.Group();
  group.name = 'Atmosphere';
  const previousFog = scene.fog;
  scene.fog = new THREE.FogExp2(0x070208, 0.028);
  scene.add(group);

  const lights = {
    hemisphere: new THREE.HemisphereLight(0xffd9e8, 0x240414, 1.1),
    key: new THREE.DirectionalLight(0xfff0e6, 2.5),
    fill: new THREE.DirectionalLight(0xff6b9d, 1.45),
    rim: new THREE.PointLight(0xff2f7d, 150, 0, 2),
    glow: new THREE.PointLight(0xffc4d4, 10, 10, 2),
    teal: new THREE.PointLight(0x58ffd0, 5.5, 9, 2),
  };
  lights.key.position.set(5, 8, 7);
  lights.glow.position.set(1.2, 3.7, 3.3);
  lights.fill.position.set(-7, 2.5, 4);
  lights.rim.position.set(-3, 4.5, -7);
  lights.teal.position.set(1.4, -2.1, 1.7);
  for (const light of Object.values(lights)) scene.add(light);

  const halo = new THREE.Group();
  halo.name = 'Phrase halo';
  group.add(halo);

  const phraseTextures = new Set();
  const phraseMaterials = new Set();
  const phrases = [];
  const placedByParent = new Map();
  const colors = ['#ffe8ef', '#ffc7da', '#d6ffec'];

  const entries = [...LANGUAGES];
  for (let i = entries.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }

  // Hero camera frame, used to place every floating phrase in screen space so
  // words stay inside the view, clear of the rose and clear of each other.
  const HERO_AZIMUTH = 0.42;
  const HERO_POLAR = 1.36;
  const HERO_TARGET_Y = -0.35;
  const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(19));
  const HERO_ASPECT = Math.max(0.35, Number.isFinite(camera.aspect) ? camera.aspect : 1.6);
  const HERO_DISTANCE = Math.max(4.28 / TAN_HALF_FOV, 3.28 / (TAN_HALF_FOV * HERO_ASPECT)) * 1.025;
  const camPos = new THREE.Vector3(
    Math.sin(HERO_AZIMUTH) * Math.sin(HERO_POLAR) * HERO_DISTANCE,
    HERO_TARGET_Y + Math.cos(HERO_POLAR) * HERO_DISTANCE,
    Math.cos(HERO_AZIMUTH) * Math.sin(HERO_POLAR) * HERO_DISTANCE,
  );
  const camForward = new THREE.Vector3(-Math.sin(HERO_AZIMUTH) * Math.sin(HERO_POLAR), -Math.cos(HERO_POLAR), -Math.cos(HERO_AZIMUTH) * Math.sin(HERO_POLAR)).normalize();
  const camRight = new THREE.Vector3(Math.cos(HERO_AZIMUTH), 0, -Math.sin(HERO_AZIMUTH));
  const camUp = new THREE.Vector3().crossVectors(camRight, camForward).normalize();
  const rel = new THREE.Vector3();

  function projectToHero(x, y, z) {
    rel.set(x - camPos.x, y - camPos.y, z - camPos.z);
    const depth = Math.max(0.1, rel.dot(camForward));
    const tanScale = TAN_HALF_FOV * depth;
    return {
      u: rel.dot(camRight) / (tanScale * HERO_ASPECT),
      v: rel.dot(camUp) / tanScale,
      unitsPerScreen: tanScale,
    };
  }

  function addPhrase(entry, parent, {
    radiusMin, radiusMax, yMin, yMax, heightMin, heightMax,
    opacityMin, opacityMax, bobAmount, foreground = false, keepClear = true,
  }) {
    const color = colors[Math.floor(random() * colors.length)];
    const result = makePhraseTexture(entry, {
      width: 1024,
      height: 256,
      color,
      weight: random() < 0.5 ? 500 : 600,
      italic: random() < 0.22,
    });
    if (!result?.texture) return;

    const { texture, aspect } = result;
    phraseTextures.add(texture);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: opacityMin + random() * (opacityMax - opacityMin),
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      rotation: (random() * 2 - 1) * (foreground ? 0.08 : 0.1),
      toneMapped: false,
    });
    phraseMaterials.add(material);

    const sprite = new THREE.Sprite(material);
    const placed = placedByParent.get(parent) ?? [];
    placedByParent.set(parent, placed);

    let angle = 0;
    let radius = radiusMin;
    let y = yMin;
    let height = heightMin;
    let best = null;

    // Choose a spot in screen space. Every candidate is inside the frame, away
    // from the rose and caption, then scored against placed neighbours. The
    // best spot wins; if two words still come close, they stay separated by
    // the vertical gap.
    for (let attempt = 0; attempt < 2000; attempt += 1) {
      angle = random() * Math.PI * 2;
      if (keepClear) {
        let delta = Math.abs(angle - HERO_AZIMUTH);
        delta = Math.min(delta, Math.PI * 2 - delta);
        if (delta <= 0.72) continue;
      }
      radius = radiusMin + random() * (radiusMax - radiusMin);
      y = yMin + random() * (yMax - yMin);
      height = heightMin + random() * (heightMax - heightMin);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const p = projectToHero(x, y, z);
      const halfW = height * aspect * 0.5;
      const halfH = height * 0.5;
      const uHalf = halfW / (p.unitsPerScreen * HERO_ASPECT);
      const vHalf = halfH / p.unitsPerScreen;

      // Stay inside the frame, below the header and above the caption.
      if (Math.abs(p.u) + uHalf > 0.95) continue;
      if (p.v + vHalf > 0.8 || p.v - vHalf < -0.54) continue;
      // Keep the rose, stem and caption column clear.
      if (Math.abs(p.u) - uHalf * 0.45 < 0.25 && p.v + vHalf > -0.62) continue;
      // Keep the top-left title and top-right hint clear.
      if (p.v + vHalf > 0.58 && (p.u - uHalf < 0.15 || p.u + uHalf > 0.15)) continue;

      let overlap = 0;
      for (const other of placed) {
        const gapU = Math.abs(p.u - other.u) - (uHalf + other.uHalf);
        const gapV = Math.abs(p.v - other.v) - (vHalf + other.vHalf);
        if (gapU < 0.025 && gapV < 0.02) {
          overlap += (0.025 - gapU) * (0.02 - gapV);
        }
      }

      const candidate = { angle, radius, y, height, x, z, u: p.u, v: p.v, uHalf, vHalf };
      if (!best || overlap < best.overlap) best = { ...candidate, overlap };
      if (overlap === 0) break;
    }

    if (!best) {
      // No free spot in this frame; skip the phrase instead of crowding others.
      material.dispose();
      phraseMaterials.delete(material);
      texture.dispose();
      phraseTextures.delete(texture);
      return;
    }

    angle = best.angle;
    radius = best.radius;
    y = best.y;
    height = best.height;
    placed.push({ u: best.u, v: best.v, uHalf: best.uHalf, vHalf: best.vHalf });

    sprite.position.set(best.x, y, best.z);
    sprite.scale.set(height * aspect, height, 1);
    sprite.userData = {
      baseX: sprite.position.x,
      baseY: y,
      phase: random() * Math.PI * 2,
      bobAmount,
      baseOpacity: material.opacity,
      foreground,
    };
    parent.add(sprite);
    phrases.push(sprite);
  }

  const haloCount = isHigh ? 40 : 22;
  for (let i = 0; i < haloCount; i += 1) {
    addPhrase(entries[i % entries.length], halo, {
      radiusMin: 5.2, radiusMax: 9.2, yMin: -1.7, yMax: 4.9,
      heightMin: 0.44, heightMax: 0.88, opacityMin: 0.1, opacityMax: 0.23, bobAmount: 0.1,
    });
  }

  // Larger, faint foreground phrases fill the open space near the bloom.
  const foregroundCount = isHigh ? 10 : 4;
  for (let i = 0; i < foregroundCount; i += 1) {
    addPhrase(entries[(haloCount + i) % entries.length], group, {
      radiusMin: 3.3, radiusMax: 4.6, yMin: 0.35, yMax: 3.0,
      heightMin: 0.8, heightMax: 1.35, opacityMin: 0.06, opacityMax: 0.14,
      bobAmount: 0.16, foreground: true,
    });
  }

  // Pollen dust.
  const particleCount = isHigh ? 440 : 200;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleSizes = new Float32Array(particleCount);
  const particlePhases = new Float32Array(particleCount);
  const particleColors = new Float32Array(particleCount * 3);
  const particleAlphas = new Float32Array(particleCount);
  const palette = [0xff7aa8, 0xffe3cf, 0x8effd2].map((hex) => new THREE.Color(hex));

  for (let i = 0; i < particleCount; i += 1) {
    const theta = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const radial = 4.7 * Math.cbrt(random());
    const horizontal = Math.sqrt(1 - z * z);
    const offset = i * 3;
    particlePositions[offset] = radial * horizontal * Math.cos(theta);
    particlePositions[offset + 1] = 0.4 + radial * z;
    particlePositions[offset + 2] = radial * horizontal * Math.sin(theta);
    particleSizes[i] = 0.02 + Math.pow(random(), 2.1) * 0.065;
    particlePhases[i] = random() * Math.PI * 2;
    particleAlphas[i] = 0.35 + random() * 0.65;
    const color = palette[Math.floor(random() * palette.length)];
    particleColors[offset] = color.r;
    particleColors[offset + 1] = color.g;
    particleColors[offset + 2] = color.b;
  }

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleGeometry.setAttribute('aSize', new THREE.BufferAttribute(particleSizes, 1));
  particleGeometry.setAttribute('aPhase', new THREE.BufferAttribute(particlePhases, 1));
  particleGeometry.setAttribute('aColor', new THREE.BufferAttribute(particleColors, 3));
  particleGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(particleAlphas, 1));

  const particleMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio?.() ?? 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * 0.15 + aPhase;
        p.x += sin(t) * 0.14;
        p.y += sin(t * 0.73 + aPhase) * 0.18;
        p.z += cos(t * 0.81 + aPhase) * 0.14;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = min(aSize * 1050.0 * uPixelRatio / max(0.1, -mvPosition.z), 26.0 * uPixelRatio);
        vColor = aColor;
        vAlpha = aAlpha;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float disc = 1.0 - smoothstep(0.08, 0.5, d);
        if (disc <= 0.001) discard;
        gl_FragColor = vec4(vColor, disc * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const pollen = new THREE.Points(particleGeometry, particleMaterial);
  pollen.name = 'Pollen';
  pollen.frustumCulled = false;
  group.add(pollen);

  const initialWidth = Math.max(1, renderer.domElement?.width || 1);
  const initialHeight = Math.max(1, renderer.domElement?.height || 1);
  const baseStrength = isHigh ? 0.5 : 0.34;
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(initialWidth, initialHeight), baseStrength, 0.72, 0.64);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  let disposed = false;

  function update(time = 0, delta = 0, state = {}) {
    if (disposed) return;
    const safeTime = Number.isFinite(time) ? time : 0;
    const safeDelta = THREE.MathUtils.clamp(Number.isFinite(delta) ? delta : 0, 0, 0.1);
    const intro = THREE.MathUtils.clamp(Number.isFinite(state?.intro) ? state.intro : 1, 0, 1);
    const bloom = THREE.MathUtils.clamp(Number.isFinite(state?.bloom) ? state.bloom : 1, 0, 1);

    halo.rotation.y = Math.sin(safeTime * 0.035) * 0.08;
    particleMaterial.uniforms.uTime.value = safeTime;

    const foregroundFade = 1 - smoothstep(0.5, 1, intro);
    for (const sprite of phrases) {
      const data = sprite.userData;
      sprite.position.y = data.baseY + Math.sin(safeTime * 0.35 + data.phase) * data.bobAmount;
      if (data.foreground) {
        sprite.position.x = data.baseX + Math.sin(safeTime * 0.16 + data.phase) * 0.22;
        sprite.material.opacity = data.baseOpacity * foregroundFade;
      } else {
        sprite.material.opacity = data.baseOpacity * (0.88 + 0.12 * Math.sin(safeTime * 0.7 + data.phase));
      }
    }

    bloomPass.strength = baseStrength * (0.86 + bloom * 0.28);
  }

  function resize(width, height, pixelRatio = renderer.getPixelRatio?.() ?? 1) {
    if (disposed) return;
    const w = Math.max(1, Number.isFinite(width) ? width : 1);
    const h = Math.max(1, Number.isFinite(height) ? height : 1);
    const ratio = Math.max(0.1, Number.isFinite(pixelRatio) ? pixelRatio : 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    bloomPass.resolution.set(w * ratio, h * ratio);
    particleMaterial.uniforms.uPixelRatio.value = ratio;
  }

  function render() {
    if (!disposed) composer.render();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(group);
    for (const light of Object.values(lights)) scene.remove(light);
    if (scene.fog?.isFogExp2) scene.fog = previousFog;
    composer.dispose();
    particleGeometry.dispose();
    particleMaterial.dispose();
    for (const material of phraseMaterials) material.dispose();
    for (const texture of phraseTextures) texture.dispose();
    phrases.length = 0;
  }

  return { group, lights, composer, update, resize, render, dispose };
}
