// The resident pets (docs/specs/play-mobile-v3-phase-6.md, Part `pets`): 20 fixed
// pets in one InstancedMesh of 12 boxes (144 triangles each, one draw call, no
// shadow). The vertex shader shapes the body from the breed, puts it in its
// pose and adds a small idle; the fragment shader paints the coat. A pet does
// not move: it keeps its place, yaw and pose from data/pets.json.
//
// createPets({ scene, project, walk, doc, lite, reducedMotion, compile })
//   -> { update(dt), state, dispose() }
import * as THREE from 'three';
import { S } from './geo.js';
import { CAP, CAP_LITE, PET_PERIOD, PARTS, POSE, EARS, TAILS, COAT_HEX, COLLAR_HEX, shapeOf, makePet, rowsOf, shown as pickShown, mirror } from './pets-core.js';
import { store } from './mochila-store.js';

const TICK_S = 0.25;
const STROKE_M = 2.6;
const JOY_S = 1.6;
const HEARTS = 6;
const lisbonDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());

function heartTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ff4f6d';
  g.beginPath();
  g.moveTo(32, 56);
  g.bezierCurveTo(4, 36, 4, 10, 20, 10);
  g.bezierCurveTo(28, 10, 32, 16, 32, 22);
  g.bezierCurveTo(32, 16, 36, 10, 44, 10);
  g.bezierCurveTo(60, 10, 60, 36, 32, 56);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const f = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));
const arr = (type, rows) => `${type}[${rows.length}](${rows.join(', ')})`;
const vec = (r) => `vec${r.length}(${r.map(f).join(', ')})`;

export function petGeometry() {
  const P = [], N = [], A = [];
  PARTS.forEach(([x0, x1, y0, y1, z0, z1], part) => {
    const faces = [
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]],
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
    ];
    for (const [a, b, c, d, n] of faces) for (const p of [a, b, c, a, c, d]) { P.push(...p); N.push(...n); A.push(part); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1));
  return g;
}

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map((v) => v.toFixed(5)); };

const VERT_COMMON = `#include <common>
attribute float aPart;
attribute vec4 iShape;
attribute vec4 iLook;
attribute float iPose;
uniform float uPetTime;
uniform float uPetIdle;
varying vec3 vBase;
varying vec4 vLook;
varying vec3 vLocal;
varying float vPart;
varying float vTop;
const vec2 EARS[6] = ${arr('vec2', EARS.map(vec))};
const vec2 TAILS[8] = ${arr('vec2', TAILS.map(vec))};
const vec4 POSE_A[4] = ${arr('vec4', POSE.map((r) => vec(r.slice(0, 4))))};
const vec4 POSE_B[4] = ${arr('vec4', POSE.map((r) => vec(r.slice(4, 8))))};
const float POSE_YAW[4] = ${arr('float', POSE.map((r) => f(r[8])))};
vec2 petRoll(vec2 p, vec2 pv, float a) {
  float c = cos(a), s = sin(a);
  return vec2(pv.x + (p.x - pv.x) * c + (p.y - pv.y) * s, pv.y + (p.y - pv.y) * c - (p.x - pv.x) * s);
}
vec2 petYaw(vec2 p, vec2 pv, float a) {
  float c = cos(a), s = sin(a);
  return vec2(pv.x + (p.x - pv.x) * c - (p.y - pv.y) * s, pv.y + (p.y - pv.y) * c + (p.x - pv.x) * s);
}
vec2 petPitch(vec2 yz, vec2 pv, float a) {
  float c = cos(a), s = sin(a);
  float dy = yz.x - pv.x, dz = yz.y - pv.y;
  return vec2(pv.x + dy * c + dz * s, pv.y + dz * c - dy * s);
}`;

const VERT_BODY = `vec3 v = position;
int pi = int(aPart + 0.5);
float L = iShape.x;
float ls = iShape.y;
float dL = L - 0.25;
float dz = 0.30 * (ls - 1.0);
vec2 EA = EARS[int(iShape.z + 0.5)];
vec2 TL = TAILS[int(iShape.w + 0.5)];
float dog = step(7.5, iLook.y);
float ph = uPetIdle * iLook.w * 6.2832;
float t = uPetTime;
float sg = v.x > 0.0 ? 1.0 : -1.0;
if (pi == 0) { v.y += dL; v.z *= ls; }
else if (pi <= 2) { v.y += dL; v.z += dz; }
else if (pi == 3) { v.y += dL; v.z = 0.50 + (v.z - 0.50) * iLook.z + dz; }
else if (pi <= 5) {
  vec3 pe = vec3(sg * 0.0525, 0.68, 0.36);
  v = pe + (v - pe) * EA.x;
  v.xy = petRoll(v.xy, pe.xy, sg * EA.y * 1.35);
  v.y += dL; v.z += dz;
}
else if (pi <= 9) { v.y *= L / 0.25; v.z *= ls; }
else if (pi == 10) { v.y += dL; v.z -= dz; }
else { v.y += dL; v.z = -0.36 + (v.z + 0.36) * TL.y - dz; }
if (pi >= 10) {
  v.xz = petYaw(v.xz, vec2(0.0, -0.30 * ls), mix(0.25, 0.18, dog) * sin(1.3 * t + ph));
} else if (pi == 4 || pi == 5) {
  v.xy = petRoll(v.xy, vec2(sg * 0.0525, 0.68 + dL), sg * 0.25 * pow(max(0.0, sin(0.7 * t + 5.0 * ph)), 20.0));
}
int po = int(iPose + 0.5);
vec4 pa = POSE_A[po];
vec4 pb = POSE_B[po];
float gap = pa.x < 0.0 ? L : pa.x;
float drop = gap - L;
float pitch = pa.y;
vec2 rump = vec2(L + drop, -0.30 * ls);
if (pi <= 5) {
  v.y += drop;
  if (pi >= 1) v.yz = petPitch(v.yz, vec2(L + drop + 0.13, 0.22 + dz), pa.z);
  v.yz = petPitch(v.yz, rump, pitch);
} else if (pi <= 9) {
  bool fore = pi <= 7;
  float zc = (fore ? 0.195 : -0.195) * ls;
  float dz0 = zc + 0.30 * ls;
  float top = L + drop + dz0 * sin(pitch);
  float zt = -0.30 * ls + dz0 * cos(pitch);
  float fold = fore ? pb.x : pb.z;
  float len = max(top / max(cos(fold), 0.15), fore ? pa.w : max(pb.y, 0.0));
  float k = v.y / L;
  vec2 d = vec2((k - 1.0) * len, v.z - zc);
  float c = cos(fold), s = sin(fold);
  v.y = top + d.x * c + d.y * s;
  v.z = zt + d.y * c - d.x * s;
} else {
  vec2 root = vec2(0.46 + dL + drop, -0.30 * ls);
  v.y += drop;
  float lift = TL.x;
  v.yz = petPitch(v.yz, root, -(0.15 + 1.1 * lift * pb.w));
  v.xz = petYaw(v.xz, vec2(0.0, root.y), POSE_YAW[po]);
  vec2 moved = petPitch(root, rump, pitch);
  v.yz += moved - root;
}
if (pi <= 5 || pi >= 10) v.y += 0.005 * sin(2.4 * t + ph);
vBase = instanceColor;
vLook = iLook;
vLocal = position;
vPart = aPart;
vTop = normal.y;
vec3 transformed = v;`;

const FRAG_COMMON = `#include <common>
varying vec3 vBase;
varying vec4 vLook;
varying vec3 vLocal;
varying float vPart;
varying float vTop;
const vec3 PAL[6] = ${arr('vec3', Object.values(COAT_HEX).map((h) => `vec3(${lin(h).join(', ')})`))};
const vec3 COLLAR = vec3(${lin(COLLAR_HEX).join(', ')});
float petCell(vec3 c, float seed) { return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719)) + 91.7 * seed) * 43758.5453); }
vec3 petPaint(vec3 base, vec4 lk, vec3 lc, float part) {
  int sec = int(floor(lk.x + 0.5));
  int pat = int(mod(floor(lk.y + 0.5), 8.0));
  bool collar = lk.y >= 7.5;
  int p = int(floor(part + 0.5));
  float seed = lk.w;
  vec3 second = sec < 6 ? PAL[sec] : base;
  vec3 col = base;
  bool leg = p >= 6 && p <= 9;
  bool paw = leg && lc.y < 0.12;
  bool tip = p == 11;
  if (pat == 1) {
    bool on = p == 0 || p == 1 || p == 2 || leg || p >= 10;
    if (on && sin(lc.z * 38.0 + lc.y * 4.0 + 6.28 * seed) > 0.2) col = second;
  } else if (pat == 2) {
    if (p != 3 && !paw && petCell(floor(lc * 9.0), seed) < 0.38) col = second;
  } else if (pat == 3) {
    if (p == 3 || (p == 0 && lc.y < 0.31) || (p == 1 && lc.y < 0.50) || paw) col = second;
  } else if (pat == 4) {
    float h = petCell(floor(lc * 9.0), seed);
    col = PAL[1];
    if (h < 0.28) col = second; else if (h < 0.5) col = PAL[0];
  } else if (pat == 5) {
    if (p == 3 || p == 4 || p == 5 || (leg && lc.y < 0.15) || tip) col = second;
  } else if (pat == 6) {
    if ((leg && lc.y < 0.12) || tip) col = second;
  }
  if (collar && p == 1 && lc.y > 0.44 && lc.y < 0.48) col = COLLAR;
  return col;
}`;

export function createPets({ scene, project, walk, doc, lite = false, reducedMotion = false, compile = null, hud = null, t = (s) => s, language = 'en' }) {
  const cap = lite ? CAP_LITE : CAP;
  const uniforms = { uPetTime: { value: 0 }, uPetIdle: { value: reducedMotion ? 0 : 1 } };
  const geo = petGeometry();
  const tris = geo.attributes.position.count / 3;
  const iShape = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iLook = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iPose = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iShape', iShape);
  geo.setAttribute('iLook', iLook);
  geo.setAttribute('iPose', iPose);

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.customProgramCacheKey = () => 'pets-v1';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPetTime = uniforms.uPetTime;
    sh.uniforms.uPetIdle = uniforms.uPetIdle;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_COMMON).replace('#include <begin_vertex>', VERT_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAG_COMMON).replace('#include <color_fragment>', 'diffuseColor.rgb = petPaint(vBase, vLook, vLocal, vPart);')
      // a small lift so a black coat keeps its shape in shade: more on faces that look up
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.02 + 0.03 * max(vTop, 0.0));');
  };

  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.name = 'pets-mesh';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const group = new THREE.Group();
  group.name = 'pets';
  group.visible = false;
  group.add(mesh);
  scene.add(group);

  // the residents: the core pets (metres), and the shape of each (scale k, fur width fw)
  const pets = doc.residents.map((r, i) => {
    const b = doc.breeds.find((x) => x.id === r.breed);
    const c = project(r.at[0], r.at[1]);
    return makePet(r, i, b, c.x / S, c.z / S);
  });
  const shapes = pets.map((p) => shapeOf(doc.breeds.find((b) => b.id === doc.residents[p.index].breed)));

  const state = {
    shown: 0, cap, cpuMs: 0, compileMs: 0, programs: 0, strokes: 0, lastFriend: null,
    get near() { return near ? near.id : null; },
    get time() { return uniforms.uPetTime.value; },
    get idle() { return uniforms.uPetIdle.value; },
    get draw() { return group.visible && mesh.visible && mesh.count > 0 ? { calls: 1, tris: tris * mesh.count } : { calls: 0, tris: 0 }; },
    get pets() { return mirror(pets, S); },
  };

  // the program is built at load, with the real scene, so the first visible frame does not stall
  if (compile) {
    const keep = [group.visible, mesh.visible, mesh.count];
    group.visible = true; mesh.visible = true; mesh.count = 1;
    const t0 = performance.now();
    try { state.programs = compile(); } catch (e) { console.warn('[braga] pets compile', e); }
    state.compileMs = performance.now() - t0;
    [group.visible, mesh.visible, mesh.count] = keep;
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let list = [];
  let ready = false, acc = TICK_S, time = 0;
  const costs = [];

  function writeRows() {
    list.forEach((p, slot) => {
      const rw = rowsOf(p, doc);
      iShape.array.set(rw.shape, slot * 4);
      iLook.array.set(rw.look, slot * 4);
      iPose.array[slot] = rw.pose;
      col.set(rw.base);
      mesh.instanceColor.array.set([col.r, col.g, col.b], slot * 3);
    });
    iShape.needsUpdate = iLook.needsUpdate = iPose.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }

  const heartTex = heartTexture();
  const heartMat = new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false });
  const hearts = Array.from({ length: HEARTS }, () => {
    const s = new THREE.Sprite(heartMat);
    s.visible = false;
    s.scale.setScalar(0.32 * S);
    group.add(s);
    return s;
  });
  let near = null;
  let joy = null;
  let lastWalker = null;
  let walkerSpeed = 0;

  function placePet(p, slot, lift = 0) {
    const sh = shapes[p.index];
    sc.set(sh.k * sh.fw * S, sh.k * S, sh.k * S);
    q.setFromAxisAngle(up, Math.PI - p.yaw);
    pos.set(p.x * S, p.y + lift * S, p.z * S);
    m4.compose(pos, q, sc);
    mesh.setMatrixAt(slot, m4);
  }

  const residentOf = (p) => doc.residents[p.index];
  const fill = (row, p, extra = {}) => {
    const r = residentOf(p);
    const text = row?.[language] ?? row?.en ?? '';
    return text.replace('{o}', r.sex === 'f' ? 'A' : 'O').replace('{name}', r.name).replace(/\{(\w+)\}/g, (_, k) => extra[k] ?? '');
  };

  const withMark = (line) => (doc.review?.status === 'reviewed' ? line : `${line} · ${t('Не проверено')}`);

  function stroke(p) {
    if (!p || joy) return false;
    const r = residentOf(p);
    if (r.shy && walkerSpeed > 0.6) {
      hud?.say(withMark(fill(doc.ui.shy, p)), { priority: 1, ms: 2600 });
      return false;
    }
    const w = walk.position;
    p.yaw = Math.atan2(w.x / S - p.x, -(w.z / S - p.z));
    joy = { p, t: 0 };
    hearts.forEach((h, i) => {
      h.userData.dx = (Math.random() - 0.5) * 0.5;
      h.userData.dz = (Math.random() - 0.5) * 0.5;
      h.userData.delay = i * 0.12;
    });
    walk.audio?.animal?.(p.species);
    let friend = null;
    store.update((save) => {
      const today = lisbonDay();
      const e = save.pets[p.id] || { d: 0, n: 0, last: today };
      e.n += 1;
      if (e.d === 0 || e.last !== today) { e.d += 1; e.last = today; }
      save.pets[p.id] = e;
      friend = e;
    });
    const line = fill(doc.ui.liked, p);
    const mood = fill(p.species === 'cat' ? doc.ui.purr : doc.ui.wag, p);
    hud?.say(withMark([line, mood].filter(Boolean).join(' · ')), { priority: 1, ms: 3200 });
    state.strokes += 1;
    state.lastFriend = friend ? { id: p.id, ...friend } : null;
    return true;
  }

  function stepJoy(dt) {
    if (!joy) return;
    joy.t += dt;
    const p = joy.p;
    const k = joy.t / JOY_S;
    const lift = p.slot >= 0 ? Math.max(0, Math.sin(Math.min(1, joy.t / 0.5) * Math.PI)) * 0.22 + Math.max(0, Math.sin(joy.t * 9)) * 0.04 * (1 - k) : 0;
    if (p.slot >= 0) {
      placePet(p, p.slot, lift);
      mesh.instanceMatrix.needsUpdate = true;
    }
    hearts.forEach((h) => {
      const tt = joy.t - h.userData.delay;
      h.visible = tt > 0 && tt < 1.2;
      if (!h.visible) return;
      const a = tt / 1.2;
      h.position.set((p.x + h.userData.dx) * S, p.y + (0.5 + a * 0.9) * S, (p.z + h.userData.dz) * S);
      h.material.opacity = 1 - a;
    });
    if (joy.t >= JOY_S) {
      hearts.forEach((h) => { h.visible = false; });
      if (p.slot >= 0) { placePet(p, p.slot, 0); mesh.instanceMatrix.needsUpdate = true; }
      joy = null;
    }
  }

  function syncNear() {
    const w = walk.position;
    let best = null, bestD = STROKE_M;
    for (const p of list) {
      const d = Math.hypot(p.x - w.x / S, p.z - w.z / S);
      if (d < bestD) { bestD = d; best = p; }
    }
    near = walk.riding || walk.seated ? null : best;
    if (!hud) return;
    if (near) hud.action.set({ id: 'pet-stroke', label: t('Погладить'), name: residentOf(near).name, kbd: 'G', priority: 35, dist: Math.round(bestD * 10) / 10, onPress: () => stroke(near) });
    else hud.action.clear('pet-stroke');
  }

  const onKey = (e) => {
    if (hud || !walk.active || e.repeat || e.code !== 'KeyG' || !near || e.target?.closest?.('input, textarea')) return;
    e.preventDefault();
    stroke(near);
  };
  window.addEventListener('keydown', onKey);

  function tick() {
    ready = walk.state?.lanes > 0;
    if (!ready) return;
    const wp = walk.position;
    if (lastWalker) walkerSpeed = Math.hypot(wp.x - lastWalker.x, wp.z - lastWalker.z) / S / TICK_S;
    lastWalker = { x: wp.x, z: wp.z };
    const w = walk.position;
    const next = pickShown(pets, { x: w.x / S, z: w.z / S }, cap, list);
    const same = next.length === list.length && next.every((p, i) => p === list[i]);
    for (const p of pets) p.slot = -1;
    list = next;
    list.forEach((p, slot) => { p.slot = slot; });
    if (!same) writeRows();
    list.forEach((p, slot) => {
      p.y = walk.standAt(p.x * S, p.z * S).y;
      if (joy?.p !== p) placePet(p, slot);
    });
    mesh.instanceMatrix.needsUpdate = true;
    const had = mesh.count > 0;
    mesh.count = list.length;
    state.shown = list.length;
    if (had !== list.length > 0) mesh.visible = list.length > 0; // only on a 0 / more change, so a gate may hide the mesh
    syncNear();
  }

  return {
    update(dt) {
      const t0 = performance.now();
      if (!walk?.active) {
        group.visible = false;
        acc = TICK_S;
        if (near) { near = null; hud?.action.clear('pet-stroke'); }
        return;
      }
      if (!reducedMotion) {
        time = (time + dt) % PET_PERIOD;
        uniforms.uPetTime.value = time;
      }
      acc += dt;
      if (acc >= TICK_S) { acc = 0; tick(); }
      stepJoy(dt);
      group.visible = ready;
      costs.push(performance.now() - t0);
      if (costs.length > 60) costs.shift();
      state.cpuMs = costs.reduce((a, b) => a + b, 0) / costs.length;
    },
    state,
    stroke: (id) => stroke(id ? list.find((p) => p.id === id) : near),
    dispose() {
      window.removeEventListener('keydown', onKey);
      hud?.action.clear('pet-stroke');
      scene.remove(group);
      geo.dispose();
      mat.dispose();
      heartMat.dispose();
      heartTex.dispose();
    },
  };
}
