// The one owner of the save `braga-mochila-v1` (docs/specs/play-mobile-v3-phase-2.md,
// P2-D7 to P2-D9). Browser and node. While the visit guard is true, the store writes
// nothing: not an update, not the `-bad` copy. Each installer that can write calls
// setVisitGuard(isVisit) first.
import { SAVE_KEY, readMochilaSave, emptyMochila } from './mochila-core.js';

const BAD_KEY = SAVE_KEY + '-bad';
let mem = null, blocked = false, badCopied = false, guard = null;
const ls = () => globalThis.localStorage;
const inVisit = () => !!guard && !!guard();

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
  if (bad != null && !badCopied && !inVisit()) {
    badCopied = true;
    try { if (ls().getItem(BAD_KEY) == null) ls().setItem(BAD_KEY, bad); } catch { /* blocked */ }
  }
  mem = save;
  return save;
}

function update(fn) {
  if (inVisit()) return undefined;
  const save = read();
  const result = fn(save);
  try { ls().setItem(SAVE_KEY, JSON.stringify(save)); } catch { blocked = true; }
  mem = save;
  return result;
}

export const store = { read, update };
export const setVisitGuard = (isVisit) => { guard = isVisit; };
export function resetStore() { mem = null; blocked = false; badCopied = false; guard = null; }
