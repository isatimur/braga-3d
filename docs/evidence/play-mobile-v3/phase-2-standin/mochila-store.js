// STAND-IN for src/mochila-store.js (Phase 2 spec, Rev. 5). Not shipped. See mochila-core.js.
// One difference from Rev. 5: the spec's read() skips the `-bad` copy while the visit guard is true
// (one more condition, measured on a copy: 2 582 B against 2 576 B, inside the 30 % margin). This stand-in has no such check,
// so its measure (2 576 B) is the figure the ceilings were computed from.
import { SAVE_KEY, readMochilaSave, emptyMochila } from './mochila-core.js';

const BAD_KEY = SAVE_KEY + '-bad';
let mem = null, blocked = false, badCopied = false, guard = null;
const ls = () => globalThis.localStorage;

function read() {
  if (blocked) return (mem ||= emptyMochila());
  let raw = null;
  try {
    raw = ls().getItem(SAVE_KEY);
  } catch {
    blocked = true;
    return (mem ||= emptyMochila());
  }
  const { save, bad } = readMochilaSave(raw);
  if (bad != null && !badCopied) {
    badCopied = true;
    try { if (ls().getItem(BAD_KEY) == null) ls().setItem(BAD_KEY, bad); } catch { /* blocked */ }
  }
  mem = save;
  return save;
}

function update(fn) {
  if (guard && guard()) return undefined;
  const save = read();
  const result = fn(save);
  try { ls().setItem(SAVE_KEY, JSON.stringify(save)); } catch { blocked = true; }
  mem = save;
  return result;
}

export const store = { read, update };
export const setVisitGuard = (isVisit) => { guard = isVisit; };
export function resetStore() { mem = null; blocked = false; badCopied = false; guard = null; }
