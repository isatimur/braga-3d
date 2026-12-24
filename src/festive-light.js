const TREE = 'arvore-natal';
const REACH_M = {
  [TREE]: { full: 60, end: 160 },
  banca: { full: 14, end: 45 },
  carrossel: { full: 15, end: 50 },
  'roda-gigante': { full: 20, end: 70 },
  'pista-gelo': { full: 16, end: 50 },
  'tunel-luz': { full: 8, end: 30 },
};
const STALL_SHARE = 0.75;
const MARKET_M = 220;

export const isTree = (light) => light.kind === TREE;
export const givesFestiveLight = (kind) => Object.hasOwn(REACH_M, kind);

export function festiveGlow(lit, x, z, metresPerUnit) {
  let glow = 0;
  for (const light of lit) {
    const share = isTree(light) ? 1 : STALL_SHARE;
    const { full, end } = REACH_M[light.kind];
    const away = Math.hypot(x - light.x, z - light.z) * metresPerUnit;
    glow = Math.max(glow, share * Math.min(1, (end - away) / (end - full)));
  }
  return glow;
}

export const nearMarket = (stalls, x, z, metresPerUnit) => stalls.some((stall) => Math.hypot(x - stall.x, z - stall.z) * metresPerUnit < MARKET_M);
