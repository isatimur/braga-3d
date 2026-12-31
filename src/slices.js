import { handoff } from './home/handoff.js';

export const SLICE_MS = 10;
export const HIDDEN_SLICE_MS = 70;
const rest = () => new Promise((resolve) => setTimeout(resolve, 0));
const sliceMs = () => (handoff.start && !handoff.over ? HIDDEN_SLICE_MS : SLICE_MS);

export async function inSlices(steps, { pause = rest, now = () => performance.now() } = {}) {
  let from = now();
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    if (now() - from >= sliceMs()) {
      await pause();
      from = now();
    }
  }
}
