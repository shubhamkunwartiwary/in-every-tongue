// Connects every part of the rose to one render loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBloom } from './petals.js';
import { createStem } from './stem.js';
import { createAtmosphere } from './atmosphere.js';
import { createMotionDirector } from './motion.js';

const FOV = 38;
const HERO_TARGET_Y = -0.35;
const CLOSE_TARGET_Y = 1.55;

const clamp = THREE.MathUtils.clamp;
const damp = (current, target, lambda, delta) =>
  current + (target - current) * (1 - Math.exp(-lambda * delta));

/** Camera positions that fit the whole rose on any screen shape. */
export function computeViews(width, height) {
  const aspect = Math.max(0.35, width / Math.max(1, height));
  const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const halfHeight = 4.28; // world-space half height of the full flower + margins
  const halfWidth = aspect < 0.72 ? 3.28 : 3.55; // keep outer petals on screen
  const distance = Math.max(halfHeight / halfTan, halfWidth / (halfTan * aspect)) * 1.025;

  const target = new THREE.Vector3(0, HERO_TARGET_Y, 0);
  const polar = 1.36; // slightly above eye level
  const azimuth = 0.42; // gentle three-quarter view
  const position = new THREE.Vector3(
    target.x + Math.sin(azimuth) * Math.sin(polar) * distance,
    target.y + Math.cos(polar) * distance,
    target.z + Math.cos(azimuth) * Math.sin(polar) * distance,
  );

  return {
    distance,
    views: {
      hero: { position, target },
      intro: {
        position: new THREE.Vector3(1.45, 2.38, 2.85),
        target: new THREE.Vector3(0, 1.7, 0),
      },
    },
  };
}

export function createExperience({ canvas, onState, onReady, onFatal }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    onFatal?.(error);
    return { dispose() {}, replay() {}, toggleBloom() {}, setBloom() {} };
  }

  let width = window.innerWidth;
  let height = window.innerHeight;
  const quality = width < 720 ? 'low' : 'high';
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.5 : 2));
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x050106, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050106);

  const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 120);
  camera.position.set(1.45, 2.38, 2.85);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.78;
  controls.enablePan = false;
  controls.minDistance = 2.6;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = 2.02;
  controls.target.set(0, 1.7, 0);
  controls.autoRotate = false;

  let stage = computeViews(width, height);
  controls.maxDistance = stage.distance * 1.65;

  const motion = createMotionDirector({
    camera,
    controls,
    views: stage.views,
    reducedMotion,
  });

  // All five pieces from the sub-agents.
  const stem = createStem({ seed: 11, quality });
  scene.add(stem.group);

  const bloom = createBloom({ seed: 7, quality });
  bloom.group.position.set(0, 1.65, 0);
  scene.add(bloom.group);

  const atmosphere = createAtmosphere({ scene, camera, renderer, quality, seed: 23 });
  atmosphere.resize(width, height, renderer.getPixelRatio());

  let disposed = false;
  let elapsed = 0;
  let lastRaw = performance.now();
  let lastUiEmit = 0;
  let lastMotion = {
    openness: 0.1,
    introProgress: 0,
    introActive: !reducedMotion,
    captionOpacity: 0,
    hintOpacity: 1,
    bloomOpen: true,
    introElapsed: 0,
  };
  let introElapsedEstimate = 0;
  const pointer = { x: 0, y: 0 };
  const softPointer = { x: 0, y: 0 };
  let pointerDown = false;
  let releasedPointerOnLeave = false;
  const lastUi = {};

  function emitUi(force = false) {
    const now = performance.now();
    if (!force && now - lastUiEmit < 80) return;
    const next = {
      introActive: lastMotion.introActive,
      captionOpacity: Math.round(clamp(lastMotion.captionOpacity, 0, 1) * 20) / 20,
      hintOpacity: Math.round(clamp(lastMotion.hintOpacity, 0, 1) * 10) / 10,
      introProgress: Math.round(clamp(lastMotion.introProgress, 0, 1) * 40) / 40,
      bloomOpen: lastMotion.bloomOpen,
    };
    const changed =
      next.introActive !== lastUi.introActive ||
      next.captionOpacity !== lastUi.captionOpacity ||
      next.hintOpacity !== lastUi.hintOpacity ||
      next.introProgress !== lastUi.introProgress ||
      next.bloomOpen !== lastUi.bloomOpen;
    if (force || changed) {
      Object.assign(lastUi, next);
      lastUiEmit = now;
      onState?.(next);
    }
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    pointer.x = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    pointer.y = clamp(-(((event.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
  }

  function onPointerLeave() {
    if (releasedPointerOnLeave) return;
    releasedPointerOnLeave = true;
    pointer.x = 0;
    pointer.y = 0;
  }

  function onPointerEnter() {
    releasedPointerOnLeave = false;
  }

  function onControlStart() {
    pointerDown = true;
    motion.userStart();
    emitUi(true);
  }

  function onControlEnd() {
    pointerDown = false;
    motion.userEnd();
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerenter', onPointerEnter);
  controls.addEventListener('start', onControlStart);
  controls.addEventListener('end', onControlEnd);

  function handleResize() {
    if (disposed) return;
    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;
    if (nextWidth === width && nextHeight === height) return;

    const heroDistanceBefore = camera.position.distanceTo(controls.target);
    const overviewDistance = stage.distance;

    width = nextWidth;
    height = nextHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.5 : 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    atmosphere.resize(width, height, pixelRatio);

    stage = computeViews(width, height);
    controls.maxDistance = stage.distance * 1.65;
    motion.setViews(stage.views);

    // If the visitor was looking at the full rose (hero or auto-orbit), reframe
    // it for the new screen. Zoomed-in visitors keep their chosen close-up.
    const nearOverview =
      Math.abs(heroDistanceBefore - overviewDistance) / overviewDistance < 0.16;
    if (!lastMotion.introActive && !pointerDown && nearOverview) {
      camera.position.copy(stage.views.hero.position);
      controls.target.copy(stage.views.hero.target);
      controls.update();
    }
  }

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  function step(delta, shouldRender = true) {
    if (disposed) return;
    elapsed += delta;

    lastMotion = motion.update(elapsed, delta, pointer);

    controls.update();

    // As the visitor zooms toward the bloom, let the point of focus rise from
    // the full stem to the flower itself. Move the camera by the same amount as
    // the target so the zoom distance stays unchanged and the zoom never fights
    // the focus shift.
    if (!lastMotion.introActive) {
      const distance = camera.position.distanceTo(controls.target);
      const overview = THREE.MathUtils.smoothstep(distance, 5.4, 9.6);
      const desiredY = THREE.MathUtils.lerp(CLOSE_TARGET_Y, HERO_TARGET_Y, overview);
      const nextY = damp(controls.target.y, desiredY, 2.1, delta);
      const shiftY = nextY - controls.target.y;
      if (Math.abs(shiftY) > 1e-6) {
        controls.target.y = nextY;
        camera.position.y += shiftY;
        controls.update();
      }
    }

    softPointer.x = damp(softPointer.x, pointer.x, 3.4, delta);
    softPointer.y = damp(softPointer.y, pointer.y, 3.4, delta);

    const plantState = {
      openness: lastMotion.openness,
      pointer: softPointer,
      wind: 0.62,
      energy: lastMotion.introActive ? 0.35 : 0.2,
    };
    bloom.update(elapsed, delta, plantState);
    stem.update(elapsed, delta, plantState);
    atmosphere.update(elapsed, delta, {
      intro: lastMotion.introActive ? lastMotion.introProgress : 1,
      bloom: lastMotion.openness,
    });
    if (shouldRender) {
      atmosphere.render();
      emitUi();
    }
  }

  function frame() {
    if (disposed) return;
    const now = performance.now();
    const rawDelta = Math.max(0, (now - lastRaw) / 1000);
    lastRaw = now;
    step(Math.min(rawDelta, 0.05), true);
  }

  // First frame before revealing the page.
  frame();
  renderer.setAnimationLoop(frame);
  emitUi(true);

  const api = {
    replay() {
      motion.replayIntro();
      if (reducedMotion) lastMotion.captionOpacity = 1;
      emitUi(true);
    },
    toggleBloom() {
      motion.toggleBloom();
      emitUi(true);
    },
    setBloom(open) {
      motion.setBloom(open);
      emitUi(true);
    },
    // Development helper: advance the simulation deterministically. Useful for
    // previews in background tabs where requestAnimationFrame is paused.
    advance(seconds, stepSize = 1 / 30) {
      if (disposed) return;
      const dt = Math.min(Math.max(stepSize, 1 / 240), 0.05);
      const count = Math.max(1, Math.round(seconds / dt));
      for (let i = 0; i < count; i += 1) step(dt, i === count - 1);
      emitUi(true);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerenter', onPointerEnter);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      bloom.dispose();
      stem.dispose();
      atmosphere.dispose();
      renderer.dispose();
    },
  };

  if (import.meta.env.DEV) {
    window.__rose = {
      camera,
      controls,
      motion,
      bloom,
      stem,
      atmosphere,
      scene,
      renderer,
      getState: () => ({ ...lastMotion, elapsed }),
      advance: api.advance,
    };
  }

  onReady?.();
  return api;
}
