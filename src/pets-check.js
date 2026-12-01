// The content rules E1-E10 of data/pets.json (docs/specs/play-mobile-v3-phase-6.md,
// `petsErrors`). Node only: scripts/check-play3.mjs and scripts/pets.test.mjs
// import it; the browser never requests it.
// ctx = { anchors: Set, glossaryIds: Set | null, glossaryTotal: number, placement: string[], zones: string[] }
// Returns { errors, notices }.

// The glossary size of Phase 5 (the parent's 95 new entries plus the 22 of learn-v1). The Phase 5
// merge owns this number and deletes the notice branch of E9 in the same change.
export const PHASE5_TOTAL = 117;

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (s) => typeof s === 'string' && s.trim() !== '';
const COLOURS = ['preto', 'branco', 'cinzento', 'laranja', 'castanho', 'fulvo'];
const PATTERNS = ['plain', 'stripes', 'patches', 'tuxedo', 'calico', 'points', 'socks'];
const EARS = ['prick', 'prick-large', 'half', 'drop', 'drop-small', 'drop-long'];
const TAILS = ['up', 'long-up', 'sickle', 'down', 'hook', 'curl', 'short', 'otter'];
const FURS = ['short', 'long', 'curly'];
const POSES = ['stand', 'sit', 'lie', 'loaf'];
const COAT_WORDS = ['tigrado', 'malhado', 'tricolor'];
const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isLine = (l) => isObj(l) && str(l.pt) && str(l.en) && str(l.ru);

// the 17 ids of E9: every breed word and the coat words
export const wordIds = (doc) => [...new Set([...(doc.breeds || []).flatMap((b) => [b.word?.m, b.word?.f]), ...COLOURS, ...COAT_WORDS].filter(Boolean))];

export function petsErrors(doc, ctx) {
  const errors = [];
  const notices = [];
  const e = (rule, msg) => errors.push(`${rule}: ${msg}`);
  const breeds = Array.isArray(doc.breeds) ? doc.breeds : [];
  const residents = Array.isArray(doc.residents) ? doc.residents : [];

  // E1
  if (doc.v !== 1) e('E1', `v is ${doc.v}, want 1`);
  if (doc.fiction !== true) e('E1', 'fiction is not true');
  for (const [k, l] of Object.entries(doc.ui || {})) if (!isLine(l)) e('E1', `ui.${k} lacks pt, en or ru`);
  for (const b of breeds) if (!isLine(b.label)) e('E1', `breed ${b.id}: label lacks pt, en or ru`);

  // E2
  const dup = (list) => list.filter((x, i) => list.indexOf(x) !== i);
  for (const d of dup(residents.map((r) => r.id))) e('E2', `resident id ${d} is not unique`);
  for (const d of dup(breeds.map((b) => b.id))) e('E2', `breed id ${d} is not unique`);
  const breedOf = Object.fromEntries(breeds.map((b) => [b.id, b]));
  for (const r of residents) if (!breedOf[r.breed]) e('E2', `${r.id}: breed ${r.breed} does not exist`);
  if (residents.length > 24) e('E2', `${residents.length} residents, at most 24`);

  // E3
  for (const r of residents) {
    const c = r.coat || {};
    if (!COLOURS.includes(c.base)) e('E3', `${r.id}: coat.base ${c.base} is not a colour`);
    if (c.second !== null && !COLOURS.includes(c.second)) e('E3', `${r.id}: coat.second ${c.second} is not a colour or null`);
    if (!PATTERNS.includes(c.pattern)) e('E3', `${r.id}: coat.pattern ${c.pattern} is not a pattern`);
    if (c.second === null && c.pattern !== 'plain') e('E3', `${r.id}: second is null but the pattern is ${c.pattern}`);
    if (c.pattern === 'calico' && !c.second) e('E3', `${r.id}: calico needs a second colour`);
  }

  // E4
  for (const b of breeds) {
    const s = b.shape || {};
    if (!['cat', 'dog'].includes(b.species)) e('E4', `${b.id}: species ${b.species}`);
    if (!inRange(s.h, 0.15, 0.9)) e('E4', `${b.id}: h ${s.h} outside 0.15-0.9`);
    if (!inRange(s.leg, 0.3, 0.7)) e('E4', `${b.id}: leg ${s.leg} outside 0.3-0.7`);
    if (!inRange(s.len, 0.9, 1.9)) e('E4', `${b.id}: len ${s.len} outside 0.9-1.9`);
    if (!inRange(s.snout, 0.2, 1.4)) e('E4', `${b.id}: snout ${s.snout} outside 0.2-1.4`);
    if (!EARS.includes(s.ears)) e('E4', `${b.id}: ears ${s.ears}`);
    if (!TAILS.includes(s.tail)) e('E4', `${b.id}: tail ${s.tail}`);
    if (!FURS.includes(s.fur)) e('E4', `${b.id}: fur ${s.fur}`);
  }

  // E5
  for (const r of residents) {
    const sp = breedOf[r.breed]?.species;
    if (sp === 'dog' && r.collar !== true) e('E5', `${r.id}: a dog needs collar true`);
    if (sp === 'cat' && r.collar) e('E5', `${r.id}: a cat has no collar`);
    if (!POSES.includes(r.pose)) e('E5', `${r.id}: pose ${r.pose}`);
    if (!inRange(r.home_m, 1, 5)) e('E5', `${r.id}: home_m ${r.home_m} outside 1-5`);
    if (!(Number.isInteger(r.yaw_deg) && r.yaw_deg >= 0 && r.yaw_deg <= 359)) e('E5', `${r.id}: yaw_deg ${r.yaw_deg} outside 0-359`);
    if (typeof r.shy !== 'boolean') e('E5', `${r.id}: shy is not a boolean`);
    if (!(ctx.zones || []).includes(r.zone)) e('E5', `${r.id}: zone ${r.zone} is not in the zone table`);
    if ('perch_m' in r) e('E5', `${r.id}: perch_m is not allowed in Phase 6`);
  }

  // E6-E8: the placement strings of scripts/place-pets.mjs, "<id>: P<n> ..."
  const rule = { P3: 'E6', P4: 'E6', P6: 'E6', P7: 'E6', P5: 'E7', P1: 'E8', P2: 'E8', P8: 'E8', P9: 'E8' };
  for (const s of ctx.placement || []) {
    const m = /\b(P[1-9])\b/.exec(s);
    errors.push(`${m ? rule[m[1]] : 'E8'}: ${s}`);
  }
  errors.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

  // E9
  if (!ctx.glossaryIds) {
    notices.push('pets words: data/learn.json did not parse, E9 not run');
  } else {
    const ids = wordIds(doc);
    const missing = ids.filter((id) => !ctx.glossaryIds.has(id));
    const merged = ctx.glossaryTotal >= PHASE5_TOTAL || missing.length < ids.length;
    if (!merged) {
      if (missing.length) notices.push(`pets words: ${missing.length} of ${ids.length} ids missing in data/learn.json (Phase 5 is not merged)`);
    } else if (missing.length) {
      const why = ctx.glossaryTotal >= PHASE5_TOTAL ? `glossary has ${ctx.glossaryTotal} entries (>= PHASE5_TOTAL in src/pets-check.js)` : `${ids.length - missing.length} of ${ids.length} ids are present`;
      e('E9', `pets words: ${missing.join(', ')} missing in data/learn.json; ${why}`);
    }
  }

  // E10
  for (const r of residents) if (!(ctx.anchors || new Set()).has(r.seed?.anchor)) e('E10', `${r.id}: seed.anchor ${r.seed?.anchor} is not a landmark, a dressing point or a poi`);
  return { errors, notices };
}
