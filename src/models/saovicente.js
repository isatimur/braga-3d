// Igreja de São Vicente (Braga): its Baroque front and its bell tower, a
// monument (cities/braga.json monuments, src/monuments.js) on the generic
// church of the city fabric. The nave stays the generic church (OSM way
// 283614112, buildings.js: gable roof, arched side windows); this model
// stands on its entrance front and replaces the generic door, rose window,
// bell-cote and cross (scripts/fetch-buildings.mjs marks the building
// tw = 2 from the monument's `front_of`).
//
// Sources (cities/braga.json monuments[].sources):
// - OSM way 283614112 (building=church, "Igreja de São Vicente"): the
//   south-west end is the front, 16.75 m wide, bearing 48 deg from the
//   long side; the north-east end the chancel.
// - pt.wikipedia "Igreja de São Vicente (São Vicente)": the front finished
//   in 1717, Braga's first Baroque front, "like a retable", attributed to
//   Frei Luís de São José, master Manuel Fernandes da Silva; St Vincent in
//   a niche at the top; a papal (two-barred) cross on it; the bell tower
//   behind the chancel, rebuilt in 1812; Property of Public Interest 1986.
// - Wikimedia Commons, Category:Igreja de São Vicente (Braga): "Igreja de
//   São Vicente in Braga 01.jpg", "Igreja de S.Vicente.JPG", "Igreja de
//   São Vicente - Braga - Portugal (3657930124).jpg", "Vincent of
//   Saragossa church in Braga (1).jpg". Read from them (estimates): a
//   granite frame on whitewash; wide corner pilasters and two inner ones
//   round the door bay; the green double door in a granite frame under a
//   broken pediment and a tall carved crest; two square barred windows in
//   carved frames, carved tablets under them; the entablature at about
//   12 m; the frontispiece about 4 m higher: a middle block with the niche
//   and statue, side panels, pinnacles, scrolls down to two corner
//   pedestals with statues, the cross over a ball at about 19.5 m. The
//   tower: whitewashed panels in granite, an arched belfry, a balustrade
//   with pinnacles, a ribbed dome and lantern; its height (about 31 m) is
//   an estimate from the photos and the text ("once the tallest building
//   of the city").
//
// Frame: metres, origin = the middle of the front at the local ground,
// world axes (+x east, +z south); the front is drawn in its own frame,
// turned FRONT_RY (local +x along the front, +z out of it).
import { MAT } from './kit.js';
import { win, tablet, scrollCrest, cartouche } from './parts.js';
import { bellTower } from './parts.js';

const W = 16.75; // the front's width (OSM)
const FRONT_RY = -(48.04 * Math.PI) / 180; // local +x -> along the front edge (OSM)
const ENT = 12; // the entablature's foot
const G = 'granite';
const GL = 'graniteLight';
const WASH = 'plaster';
const DOOR = 0x2f5a46; // the green door (photos)
// the tower: behind the chancel, in the front's frame (OSM outline's north-east end)
const TOWER = { x: -1.5, z: -42, w: 5.4 };

function front(k) {
  const hw = W / 2;
  const base = -1.6; // into the ground on the low side
  // the wall: whitewash, 0.6 m proud of the generic wall behind it
  k.box(W, ENT - base, 0.6, WASH, 0, base, 0.15, { mat: MAT.render });
  k.box(W + 0.3, 0.9 - base, 0.85, G, 0, base, 0.2); // plinth
  // corner and inner pilasters
  for (const s of [-1, 1]) {
    k.box(1.5, ENT - base, 0.95, G, s * (hw - 0.75), base, 0.3);
    k.box(0.95, ENT - base, 0.85, G, s * 2.35, base, 0.3);
    // capitals
    k.box(1.8, 0.35, 1.15, GL, s * (hw - 0.75), ENT - 0.55, 0.35);
    k.box(1.2, 0.35, 1.05, GL, s * 2.35, ENT - 0.55, 0.35);
  }
  // entablature: architrave, frieze with modillion blocks, cornice
  k.box(W + 0.4, 0.45, 1.0, G, 0, ENT - 0.2, 0.35);
  k.box(W + 0.4, 0.55, 0.95, GL, 0, ENT + 0.25, 0.3);
  for (let i = 0; i < 15; i++) k.box(0.28, 0.4, 0.25, G, -hw + 0.6 + (i * (W - 1.2)) / 14, ENT + 0.3, 0.85);
  k.box(W + 1.0, 0.4, 1.5, G, 0, ENT + 0.8, 0.45);
  // the door in its frame, a broken pediment and the carved crest over it
  win(k, 0, 0, 2.2, 3.7, 0.5, { pane: DOOR, trim: G, bw: 0.45, depth: 0.45 });
  k.box(0.04, 3.6, 0.05, 'dark', 0, 0.05, 0.56);
  k.box(3.6, 0.5, 0.75, G, 0, 4.15, 0.55);
  scrollCrest(k, 3.8, 1.3, 0.45, G, 0, 4.65, 0.6);
  cartouche(k, 2.0, 3.0, 0.4, GL, 0, 6.0, 0.6);
  k.box(0.9, 0.9, 0.4, GL, 0, 8.9, 0.6);
  // two square barred windows in carved frames, carved tablets under them
  for (const s of [-1, 1]) {
    const x = s * 5.0;
    win(k, x, 6.6, 1.5, 1.8, 0.45, { trim: G, bw: 0.32, depth: 0.35, bars: true });
    k.box(2.6, 0.3, 0.5, G, x, 6.1, 0.55);
    cartouche(k, 1.3, 1.2, 0.3, GL, x, 8.75, 0.55);
    tablet(k, 1.8, 1.25, 0.25, G, x, 2.6, 0.6, { face: GL, lines: 3 });
    cartouche(k, 1.1, 1.0, 0.3, GL, x, 4.3, 0.55);
  }
  // the frontispiece over the cornice
  const y0 = ENT + 1.2;
  // side parts: scroll walls down to the corner pedestals
  for (const s of [-1, 1]) {
    k.box(1.4, 1.6, 0.9, G, s * (hw - 0.8), y0, 0.3);
    k.statue(1.9, GL, s * (hw - 0.8), y0 + 1.6, 0.35, { pose: s > 0 ? 'hold' : 'raise' });
    k.box(2.6, 1.0, 0.7, WASH, s * 5.1, y0, 0.15, { mat: MAT.render });
    k.box(2.6, 0.25, 0.85, G, s * 5.1, y0 + 1.0, 0.2);
    k.pinnacle(1.4, G, s * 3.9, y0 + 1.25, 0.3);
  }
  // middle block: pilasters, panels, the niche with St Vincent
  k.box(7.2, 3.2, 0.7, WASH, 0, y0, 0.15, { mat: MAT.render });
  for (const x of [-3.3, -1.25, 1.25, 3.3]) k.box(0.6, 3.2, 0.9, G, x, y0, 0.25);
  for (const s of [-1, 1]) k.box(1.0, 1.9, 0.75, GL, s * 2.3, y0 + 0.6, 0.2); // carved panels
  win(k, 0, y0 + 0.35, 1.3, 2.2, 0.45, { pane: 'dark', trim: G, bw: 0.28, depth: 0.4, arch: 'round' });
  k.statue(1.7, GL, 0, y0 + 0.4, 0.15, { pose: 'hold' });
  k.box(7.8, 0.35, 1.0, G, 0, y0 + 3.2, 0.3);
  for (const x of [-3.3, 3.3, -1.25, 1.25]) k.pinnacle(1.5, G, x, y0 + 3.55, 0.35);
  // the crest: scrolls, a ball and the papal cross
  scrollCrest(k, 3.0, 1.4, 0.45, G, 0, y0 + 3.55, 0.3);
  k.sphere(0.32, G, 0, y0 + 5.15, 0.4, { seg: 8, rings: 5 });
  const yc = y0 + 5.45;
  k.box(0.2, 1.9, 0.2, 'iron', 0, yc, 0.4);
  k.box(0.9, 0.16, 0.16, 'iron', 0, yc + 1.15, 0.4);
  k.box(0.6, 0.16, 0.16, 'iron', 0, yc + 1.55, 0.4);
}

function saoVicente(k) {
  k.push({ ry: FRONT_RY });
  front(k);
  bellTower(k, {
    x: TOWER.x,
    y: -3,
    z: TOWER.z,
    w: TOWER.w,
    hBody: 20.5,
    hBelfry: 4.0,
    body: 'white',
    trim: G,
    cap: 'dome',
    capColor: G,
    urns: 'pinnacle',
    balustrade: true,
    windows: 1,
    sideWindows: false,
    openings: 1,
  });
  k.pop();
}
// no walk outline of its own: the generic church under it is the obstacle
saoVicente.outline = () => [];

export default { 'sao-vicente': saoVicente };
