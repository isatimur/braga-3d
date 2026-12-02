// Precomputed tunnel cuttings (docs/specs/mobile-app-v1.md, Stage 3).
//
// planCuts() (tunnel-cuts.js) is 40 to 45 percent of buildNetwork's time: it
// walks every approach to every portal against every nearby street. Its answer
// is small. It changes the height, the hidden flag and the cutting width of a
// few thousand points, and it writes the cuts and a few fields on the portals
// and ways. scripts/precompute-network.mjs runs it at build time on the ground
// the app sees at boot (all landmark pads laid) and writes that answer to
// data/network-pre.json under a content hash (scripts/network-hash.mjs). The
// rest of buildNetwork (densify, heights, graph) still runs at boot: it keeps
// references into the roads object and closures, which a file cannot hold.
//
// The heights are stored as the float32 values planCuts wrote (a stored delta
// differs in the last bit). The ground at boot may differ from the build's by
// float noise (the pads are order dependent at 1e-6 units, 4e-6 m). A file that
// does not fit the network (other point or portal count) is ignored and
// planCuts runs.

// The compact answer of one planCuts run. `Y0` is the surface before it.
export function packCuts({ cuts, Y0, CW }, { Y, HID, portals, ways }) {
  const idx = [];
  const ys = [];
  const hid = [];
  const cw = [];
  for (let i = 0; i < Y.length; i++) {
    if (Y[i] === Y0[i] && !HID[i] && !CW[i]) continue;
    idx.push(i);
    ys.push(Y[i]);
    hid.push(HID[i]);
    cw.push(Number.isFinite(CW[i]) ? Math.fround(CW[i]) : -1); // -1: Infinity (a tunnel)
  }
  return JSON.parse(
    JSON.stringify({
      np: Y.length,
      idx,
      ys,
      hid,
      cw,
      cuts,
      portals: portals.map((p) => [p.cut, p.over ?? null, p.beside ?? null, p.room ?? null]),
      cutting: ways.flatMap((w, i) => (w.cutting ? [i] : [])),
    }),
  );
}

// Apply a packed answer: the same effects as planCuts. Returns { cuts, Y0, CW },
// or null (nothing touched) when the file does not fit this network.
export function applyCuts(pre, { Y, HID, portals, ways }) {
  if (!pre || pre.np !== Y.length || !Array.isArray(pre.portals) || pre.portals.length !== portals.length) return null;
  const Y0 = Float32Array.from(Y);
  const CW = new Float32Array(Y.length);
  const { idx, ys, hid, cw } = pre;
  for (let k = 0; k < idx.length; k++) {
    const i = idx[k];
    Y[i] = ys[k];
    HID[i] = hid[k];
    CW[i] = cw[k] < 0 ? Infinity : cw[k];
  }
  portals.forEach((p, k) => {
    const [cut, over, beside, room] = pre.portals[k];
    p.cut = cut;
    if (over !== null) p.over = over;
    if (beside !== null) p.beside = beside;
    if (room !== null) p.room = room;
  });
  for (const i of pre.cutting) ways[i].cutting = true;
  return { cuts: pre.cuts, Y0, CW };
}

// The file's entry when its hash is this build's, else null.
export function usableNetPre(file, hash) {
  if (!file || typeof file !== 'object' || !hash || file.hash !== hash || !file.pre) return null;
  return file.pre;
}
