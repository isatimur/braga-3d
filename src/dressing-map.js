export const TARGET_NEAR_M = 700;
export const CAMERA_NEAR_M = 1600;

export function createDressingOnMap({ centre, metresPerUnit, sceneClock, inSeason, load }) {
  let askedYmd = null;
  let loading = false;
  const metresFromCentre = ({ x, z }) => Math.hypot(x - centre.x, z - centre.z) * metresPerUnit;
  const isNear = (target, camera) => metresFromCentre(target) < TARGET_NEAR_M
    && Math.hypot(metresFromCentre(camera), camera.y * metresPerUnit) < CAMERA_NEAR_M;

  return function update(target, camera) {
    if (loading || !isNear(target, camera)) return null;
    const ymd = sceneClock()?.ymd;
    if (!ymd || ymd === askedYmd) return null;
    askedYmd = ymd;
    loading = true;
    return Promise.resolve(inSeason(ymd))
      .then((on) => (on ? load() : null))
      .catch((e) => { console.warn('[braga] dressing on the map off', e); })
      .finally(() => { loading = false; });
  };
}
