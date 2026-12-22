// The one owner of the festas doc and the save braga-festas-v1
// (docs/specs/play-mobile-v2.md 5, 6.4). festas.js and caderneta.js import
// this same module, so they share one memory copy when storage is blocked.
// Imports only pure modules and reads no Vite env, so node imports it
// (scripts/festas.test.mjs); main.js passes url, dev and host.
import { SAVE_KEY, readFestasSave, emptySave } from './festas-core.js';
import { learnAllowed } from './learn-core.js';

// the doc, once per page: { doc, mark }; doc null on a gate refusal or a
// failed fetch (non-OK, not JSON), with one console.info
export async function loadFestasDoc({ url, dev, host, params, open = false }) {
  let doc;
  try {
    const r = await fetch(url); // main.js passes assetUrl(...): the URL carries the data version
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    doc = await r.json();
    if (!doc || typeof doc !== 'object') throw new Error('not a JSON object');
  } catch (e) {
    console.info(`[braga] festas: no data (${e?.message || e})`);
    return { doc: null, mark: false };
  }
  const gate = learnAllowed({ reviewed: doc.review?.status === 'reviewed', dev, host, params, open });
  if (!gate.start) {
    console.info('[braga] festas: not reviewed');
    return { doc: null, mark: false };
  }
  return { doc, mark: gate.mark };
}

// read() parses storage on every call, so no reader keeps a stale copy; once
// storage throws, one memory copy serves the rest of the page.
let memory = null;
let blocked = false;
let badCopied = false;
const ls = () => globalThis.localStorage;

function read() {
  if (!blocked) {
    try {
      const raw = ls().getItem(SAVE_KEY);
      const { save, bad } = readFestasSave(raw);
      if (bad != null && !badCopied) {
        badCopied = true;
        try { ls().setItem(`${SAVE_KEY}-bad`, bad); } catch { /* keep going */ }
      }
      return save;
    } catch {
      blocked = true;
    }
  }
  return (memory ??= emptySave());
}
function write(save) {
  if (!blocked) {
    try {
      ls().setItem(SAVE_KEY, JSON.stringify(save));
      return;
    } catch {
      blocked = true;
    }
  }
  memory = save;
}

export const store = {
  read,
  // reads, calls fn(save) (it changes save in place), writes, returns fn's result
  update(fn) {
    const save = read();
    const out = fn(save);
    write(save);
    return out;
  },
};

// tests only: forget the memory copy and the blocked state
export function resetStore() {
  memory = null;
  blocked = false;
  badCopied = false;
}
