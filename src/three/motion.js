/**
 * Motion director: intro flight, staggered bloom, breathing, gentle auto-orbit
 * and a clean handoff when the visitor touches the flower.
 * Caller must call controls.update() after update().
 */
import * as THREE from 'three';

const INTRO_DURATION = 6.8;
const BLOOM_DELAY = 0.55;
const BLOOM_RISE_DURATION = 3.6;
const BLOOM_PEAK_TIME = 0.78;
const HEAD_CENTER = new THREE.Vector3(0, 1.65, 0);

const clamp01 = (value) => Math.max(0, Math.min(1, value));

function smoothstep(value) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(value) {
  const t = clamp01(value);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInOutSine(value) {
  return -(Math.cos(Math.PI * clamp01(value)) - 1) / 2;
}

function readVector(value, fallback) {
  return value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)
    ? value
    : fallback;
}

function introBloomCurve(elapsed) {
  if (elapsed <= BLOOM_DELAY) return 0.1;
  const t = clamp01((elapsed - BLOOM_DELAY) / BLOOM_RISE_DURATION);
  if (t <= BLOOM_PEAK_TIME) {
    const rise = 1 - Math.pow(1 - t / BLOOM_PEAK_TIME, 5);
    return 0.1 + (1.036 - 0.1) * rise;
  }
  const settle = smoothstep((t - BLOOM_PEAK_TIME) / (1 - BLOOM_PEAK_TIME));
  return 1.036 + (1 - 1.036) * settle;
}

export function createMotionDirector({ camera, controls, views, reducedMotion = false }) {
  if (!camera?.position || !controls?.target) {
    throw new TypeError('createMotionDirector requires a camera and OrbitControls.');
  }

  const fallbackPosition = camera.position;
  const fallbackTarget = controls.target;
  let currentViews = views ?? {};
  let heroPosition = readVector(currentViews.hero?.position, fallbackPosition);
  let heroTarget = readVector(currentViews.hero?.target, fallbackTarget);
  let introPosition = readVector(currentViews.intro?.position, heroPosition);
  let introTarget = readVector(currentViews.intro?.target, heroTarget);

  const pathPosition = new THREE.Vector3();
  const pathTarget = new THREE.Vector3();
  const lateral = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const introOffset = new THREE.Vector3();

  let isReducedMotion = Boolean(reducedMotion);
  let introActive = !isReducedMotion;
  let introElapsed = 0;
  let introProgress = isReducedMotion ? 1 : 0;
  let userInteracting = false;
  let idleSeconds = 0;
  let autoOrbitEnabled = true;

  let bloomElapsed = 0;
  let bloomTarget = 0.1;
  let bloomValue = 0.1;
  let bloomVelocity = 0;
  let bloomManuallyControlled = false;

  controls.autoRotate = false;
  if (introActive) {
    camera.position.copy(introPosition);
    controls.target.copy(introTarget);
  } else {
    camera.position.copy(heroPosition);
    controls.target.copy(heroTarget);
  }

  function setViews(nextViews) {
    currentViews = nextViews ?? {};
    heroPosition = readVector(currentViews.hero?.position, heroPosition);
    heroTarget = readVector(currentViews.hero?.target, heroTarget);
    introPosition = readVector(currentViews.intro?.position, introPosition);
    introTarget = readVector(currentViews.intro?.target, introTarget);
  }

  function finishIntro({ snapToHero = true } = {}) {
    introActive = false;
    introProgress = 1;
    if (snapToHero) {
      camera.position.copy(heroPosition);
      controls.target.copy(heroTarget);
    }
  }

  function replayIntro() {
    introElapsed = 0;
    introProgress = 0;
    bloomElapsed = 0;
    bloomManuallyControlled = false;
    bloomTarget = 1;
    bloomValue = 0.1;
    bloomVelocity = 0;
    idleSeconds = 0;
    controls.autoRotate = false;
    if (isReducedMotion) {
      introActive = false;
      introProgress = 1;
      camera.position.copy(heroPosition);
      controls.target.copy(heroTarget);
      return;
    }
    introActive = true;
    camera.position.copy(introPosition);
    controls.target.copy(introTarget);
  }

  function setBloom(open) {
    const numeric = Number(open);
    bloomTarget = Number.isFinite(numeric) ? Math.max(0, Math.min(1, numeric)) : 0;
    bloomManuallyControlled = true;
  }

  function toggleBloom() {
    setBloom(bloomTarget > 0.55 ? 0.16 : 1);
  }

  function skipIntro() {
    if (introActive) finishIntro();
  }

  function userStart() {
    userInteracting = true;
    idleSeconds = 0;
    controls.autoRotate = false;
    if (introActive) finishIntro({ snapToHero: false });
  }

  function userEnd() {
    userInteracting = false;
    idleSeconds = 0;
  }

  function setReducedMotion(flag) {
    isReducedMotion = Boolean(flag);
    if (isReducedMotion) {
      controls.autoRotate = false;
      if (introActive) finishIntro();
    }
  }

  function setAutoOrbit(enabled) {
    autoOrbitEnabled = Boolean(enabled);
    if (!autoOrbitEnabled || userInteracting || introActive || isReducedMotion) {
      controls.autoRotate = false;
    }
  }

  function updateIntro(dt) {
    if (!introActive) return;
    introElapsed = Math.min(INTRO_DURATION, introElapsed + dt);
    const raw = clamp01(introElapsed / INTRO_DURATION);
    introProgress = raw;

    const positionEase = easeInOutCubic(raw);
    const targetEase = easeInOutSine(raw);
    pathTarget.copy(introTarget).lerp(heroTarget, targetEase);
    pathPosition.copy(introPosition).lerp(heroPosition, positionEase);

    introOffset.copy(introPosition).sub(introTarget);
    lateral.set(-introOffset.z, 0, introOffset.x);
    if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0);
    else lateral.normalize();

    const arc = Math.sin(Math.PI * positionEase);
    pathPosition.addScaledVector(lateral, arc * 0.9);
    pathPosition.y += arc * 0.35;

    // Stay outside the bloom while still matching the supplied endpoints.
    if (raw > 0 && raw < 1) {
      radial.copy(pathPosition).sub(HEAD_CENTER);
      const distance = radial.length();
      if (distance > 1e-8 && distance < 3.15) {
        pathPosition.copy(HEAD_CENTER).addScaledVector(radial, 3.15 / distance);
      }
    }

    camera.position.copy(pathPosition);
    controls.target.copy(pathTarget);
    if (raw >= 1) finishIntro();
  }

  function updateBloom(dt, time) {
    if (!bloomManuallyControlled) bloomTarget = introBloomCurve(bloomElapsed);

    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 120);
      const closing = bloomTarget < bloomValue;
      const damping = closing ? 7.2 : 5.5;
      const acceleration = 14 * (bloomTarget - bloomValue) - damping * bloomVelocity;
      bloomVelocity += acceleration * step;
      bloomValue += bloomVelocity * step;
      remaining -= step;
    }

    const breathingScale = isReducedMotion ? 0.22 : 1;
    const breathing = Math.sin(time * 0.72) * 0.018 * breathingScale;
    return Math.max(0, bloomValue + breathing);
  }

  function update(time, delta) {
    const safeTime = Number.isFinite(time) ? time : 0;
    const safeDelta = Number.isFinite(delta) ? Math.max(0, delta) : 0;
    const dt = Math.min(safeDelta, 0.05);

    if (!userInteracting && !introActive) idleSeconds += dt;

    bloomElapsed += dt;
    updateIntro(dt);

    if (
      introActive || userInteracting || isReducedMotion ||
      !autoOrbitEnabled || idleSeconds < 7
    ) {
      controls.autoRotate = false;
    } else {
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.55;
    }

    const openness = updateBloom(dt, safeTime);
    const captionOpacity = isReducedMotion || !introActive
      ? 1
      : smoothstep((introProgress - 0.8) / 0.2);

    let hintOpacity;
    if (userInteracting) hintOpacity = 0;
    else if (isReducedMotion || !introActive) hintOpacity = 1;
    else if (introElapsed > 1.2) {
      const fade = smoothstep((introProgress - 0.18) / 0.62);
      hintOpacity = 0.7 + (0.4 - 0.7) * fade;
    } else hintOpacity = 1;

    return {
      openness,
      introProgress,
      introActive,
      captionOpacity,
      hintOpacity,
      idleSeconds,
      bloomOpen: bloomTarget > 0.55,
      bloomValue,
    };
  }

  return {
    update,
    replayIntro,
    toggleBloom,
    setBloom,
    skipIntro,
    userStart,
    userEnd,
    setViews,
    setReducedMotion,
    setAutoOrbit,
  };
}
