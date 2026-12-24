import { fill } from './locals-core.js';

export const VOICES_DOC = 'data/voices.json';
export const NEAR_M = 4;
export const FAR_M = 24;
const FAR_LEVEL = 0.2;
const WIDEST_PAN = 0.6;

export const spoken = (line, values) => fill(line.voice ?? line.pt, values);
export const localSpeaker = (id) => `local-${id}`;
export const missionSpeaker = (id) => `mission-${id}`;
export const wayWords = (play, side) => spoken(play.answer, { side: side.pt });
export const clipFile = (clip) => `assets/voices/${clip}.mp3`;

export function clipsFor(doc, speaker, lines) {
  const known = doc?.clips?.[speaker] ?? {};
  const clips = lines.map((line) => known[line]);
  return clips.every(Boolean) ? clips : [];
}

export function voiceAt({ x, z, yaw }, from, metre) {
  const dx = from.x - x, dz = from.z - z;
  const metres = Math.hypot(dx, dz) / metre;
  if (metres > FAR_M) return null;
  const far = Math.max(0, (metres - NEAR_M) / (FAR_M - NEAR_M));
  const side = metres > 0 ? (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / (metres * metre) : 0;
  return { level: 1 - far * (1 - FAR_LEVEL), pan: side * WIDEST_PAN * Math.min(1, metres / NEAR_M) };
}
