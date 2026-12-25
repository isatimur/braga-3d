export const BOARD = { id: 'board', maxMps: 7.5, boostMps: 10, accMps2: 4.5, turn: 2.4, deckM: 0.12, stance: 0.3, hops: true, sound: 'board' };

const CYCLE_POSE = { saddle: [0.98, -0.02], bars: [0.27, 1.0, -0.6], crank: [0.34, -0.21], arm: 0.15, lean: -0.42 };
const EBIKE_POSE = { saddle: [0.9, 0.02], bars: [0.33, 1.07, -0.6], crank: [0.24, -0.25], arm: 0, lean: -0.14 };

export const RIDES = [
  { ...BOARD, name: 'Скейт' },
  { id: 'scooter', name: 'Самокат', maxMps: 7, boostMps: 8.5, accMps2: 3.6, turn: 2.1, deckM: 0.15, stance: 0, hops: false, sound: 'scooter' },
  { id: 'bicycle', name: 'Велосипед', maxMps: 8, boostMps: 11.5, accMps2: 3.2, turn: 1.8, deckM: 0, stance: 0, hops: false, sound: 'bicycle', saddle: CYCLE_POSE },
  { id: 'ebike', name: 'Электровелосипед', maxMps: 9.5, boostMps: 12.5, accMps2: 4.2, turn: 1.7, deckM: 0, stance: 0, hops: false, sound: 'scooter', saddle: EBIKE_POSE },
];

export const GEAR_M = 4.6;
export const crankTurn = (metres) => (metres / GEAR_M) * Math.PI * 2;
export const pedalAt = ({ crank, arm }, turn, side) => {
  const angle = turn + (side > 0 ? 0 : Math.PI);
  return [crank[0] + Math.cos(angle) * arm, crank[1] - Math.sin(angle) * arm];
};

const ROLLS_MPS = 0.3;
const SLOW_BITE = 0.5;
const GLANCE = 0.6;
const SCRAPE = 5;
const ALIGN = 4;
const BOUNCE = -0.25;
export const steerBite = (mps, topMps) => Math.min(1, Math.abs(mps) < ROLLS_MPS ? (Math.abs(mps) / ROLLS_MPS) * SLOW_BITE : Math.max(SLOW_BITE, Math.abs(mps) / topMps));

export function touchWall({ speed, heading, wantX, wantZ, gotX, gotZ, dt }) {
  const want = Math.hypot(wantX, wantZ), got = Math.hypot(gotX, gotZ), share = want ? got / want : 1;
  if (share < GLANCE) return { bounced: true, speed: speed * BOUNCE, heading };
  const along = Math.atan2(gotX * Math.sign(speed), -gotZ * Math.sign(speed));
  const off = Math.atan2(Math.sin(along - heading), Math.cos(along - heading));
  return { bounced: false, speed: speed * (1 - (1 - share) * Math.min(1, SCRAPE * dt)), heading: heading + off * Math.min(1, ALIGN * dt) };
}
