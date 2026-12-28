import { S } from './geo.js';

const WALKER_WITHIN_M = 30;
const WAVE_DELAY = 0.7;
const GROWTH_SECONDS = 1.8;
const BUD = 0.12;
const OVERSHOOT = 1.4;

const springOut = (t) => 1 + (OVERSHOOT + 1) * (t - 1) ** 3 + OVERSHOOT * (t - 1) ** 2;

export function bloomScale(seconds, wave) {
  const t = Math.min(1, Math.max(0, (seconds - wave * WAVE_DELAY) / GROWTH_SECONDS));
  return BUD + (1 - BUD) * springOut(t);
}

export function createBloom({ meshes, reducedMotion, awake = false }) {
  let seconds = reducedMotion ? Infinity : 0;
  let waits = !awake;
  let onFoot = null;
  let settled = false;
  const last = Math.max(0, ...meshes.map(({ userData }) => userData.wave)) * WAVE_DELAY + GROWTH_SECONDS;

  function pose() {
    for (const mesh of meshes) {
      const { wave, base } = mesh.userData;
      const scale = bloomScale(seconds, wave);
      mesh.scale.y = scale;
      mesh.position.y = base * S * (1 - scale);
    }
    settled = seconds >= last;
  }

  function closeForWalker() {
    seconds = 0;
    waits = true;
    pose();
  }

  pose();
  return {
    get settled() { return settled; },
    get started() { return seconds > 0; },
    update(metresToCentre, dt, walking) {
      const outside = walking && metresToCentre > WALKER_WITHIN_M;
      const setsOut = walking && onFoot === false;
      onFoot = walking;
      if (setsOut && outside && !reducedMotion) closeForWalker();
      if (settled || (seconds === 0 && outside && waits)) return;
      seconds += dt;
      pose();
    },
  };
}
