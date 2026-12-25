import * as THREE from 'three';
import './globe.css';
import CITY from './city.json';
import { attachAnalytics } from '../analytics.js';
import { emit } from '../events.js';
import { cardLink, pickLanguage, plateLines, readCard, WISHES } from './card.js';
import { WORDS } from './words.js';

const $ = (id) => document.getElementById(id);
const language = pickLanguage(location.search, navigator.languages);
const words = WORDS[language];
const gift = readCard(location.hash);
const SQUARE = 'walk=41.55085,-8.42305,0';

THREE.ColorManagement.enabled = false;
const canvas = document.getElementById('globe');
say();
const renderer = (() => {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (error) {
    if (gift) $('title').textContent = words.came(gift.from);
    $('hint').textContent = `${plateLines(gift, language).join('. ')}. ${words.noGlobe}`;
    document.querySelector('.row').hidden = true;
    document.body.classList.add('is-flat');
    throw error;
  }
})();
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 50, 4000);
const globe = new THREE.Group();
const inside = new THREE.Group();
scene.add(globe);
globe.add(inside);

const RADIUS = 215, GROUND = -62, STRETCH = 1.55;
const TREE = { x: -17.8, z: -10.3, height: 74, radius: 19 };
const uniforms = { uSnow: { value: 0.9 }, uTime: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uPulse: { value: 0 } };
const random = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(20261225);

const LIGHT = `
uniform float uSnow, uTime, uPulse; uniform vec3 uFlash;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 lit(vec3 base, vec3 n, vec3 p){
  float moon = max(dot(n, normalize(vec3(-.45,.75,.5))), 0.);
  vec3 c = base * (vec3(.30,.32,.46) + moon * vec3(.52,.56,.72));
  vec3 toTree = vec3(${TREE.x.toFixed(1)}, ${(GROUND + 26).toFixed(1)}, ${TREE.z.toFixed(1)}) - p;
  float d = length(toTree);
  c += base * vec3(1.,.66,.30) * (1.15 + uPulse) * (.35 + .65 * max(dot(n, toTree / d), 0.)) / (1. + d * d / 2100.);
  return c + base * uFlash * (.35 + .65 * max(n.y, 0.));
}`;

function buildHouses() {
  const position = [], normal = [], color = [], wall = [], index = [];
  const tint = new THREE.Color();
  const plaster = ['#efe4d2', '#e9d8bb', '#f3eee4', '#dcc3a0', '#e6cfc0', '#cfd3cf', '#f0dcae'];
  const push = (x, y, z, nx, ny, nz, c, u, v, seed) => { position.push(x, y, z); normal.push(nx, ny, nz); color.push(c.r, c.g, c.b); wall.push(u, v, seed); return position.length / 3 - 1; };
  const triangle = (a, b, c, col) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    if (n.y < 0) { n.negate(); [b, c] = [c, b]; }
    index.push(push(a.x, a.y, a.z, n.x, n.y, n.z, col, 0, 0, -1), push(b.x, b.y, b.z, n.x, n.y, n.z, col, 0, 0, -1), push(c.x, c.y, c.z, n.x, n.y, n.z, col, 0, 0, -1));
  };
  function house(flat, height, roof, walls, windows = true) {
    let ring = [];
    for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i], -flat[i + 1]));
    if (ring[0].distanceTo(ring.at(-1)) < 0.2) ring.pop();
    if (ring.length < 3) return;
    if (THREE.ShapeUtils.area(ring) < 0) ring.reverse();
    const top = GROUND + height * STRETCH, seed = random();
    let along = 0, turnsLeft = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], c = ring[(i + 2) % ring.length], length = a.distanceTo(b);
      if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < -0.5) turnsLeft++;
      if (length < 0.05) return;
      const nx = (b.y - a.y) / length, nz = -(b.x - a.x) / length, s = windows ? seed : -1;
      tint.set(walls);
      const q = [push(a.x, GROUND, a.y, nx, 0, nz, tint, along, 0, s), push(b.x, GROUND, b.y, nx, 0, nz, tint, along + length, 0, s), push(b.x, top, b.y, nx, 0, nz, tint, along + length, height, s), push(a.x, top, a.y, nx, 0, nz, tint, along, height, s)];
      index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      along += length;
    });
    tint.set(roof).multiplyScalar(1.15);
    const centre = ring.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(ring.length);
    const span = Math.max(...ring.map((p) => p.distanceTo(centre)));
    if (turnsLeft === 0 && span < 26) {
      const rise = top + Math.min(span * 0.42, 7), peak = new THREE.Vector3(centre.x, rise, centre.y);
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; triangle(new THREE.Vector3(a.x, top, a.y), new THREE.Vector3(b.x, top, b.y), peak, tint); });
    } else {
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring, [])) triangle(new THREE.Vector3(ring[i].x, top, ring[i].y), new THREE.Vector3(ring[j].x, top, ring[j].y), new THREE.Vector3(ring[k].x, top, ring[k].y), tint);
    }
  }
  const square = (x, n, w) => [x - w, n - w, x + w, n - w, x + w, n + w, x - w, n + w];
  for (const [h, roof, flat] of CITY.b) house(flat, h, roof || '#98593f', plaster[Math.floor(random() * plaster.length)]);
  for (const [id, h, flat] of CITY.l) {
    if (id === 'praca-republica') continue;
    if (id === 'torre-menagem') {
      house(flat, h, '#8d8a84', '#a9a294', false);
      for (const [x, n] of [[-89, 9], [-85.5, 10.5], [-82, 11.5], [-80.5, 8], [-79.5, 5], [-83, 3.5], [-86.5, 2]]) house(square(x, n, 1), h + 3.2, '#8d8a84', '#a9a294', false);
    } else if (id === 'congregados') {
      house(flat, 17, '#98593f', '#e8dfcf');
      for (const n of [-17.5, -36]) house(square(121.5, n, 4), 31, '#b9b2a4', '#d9d0bf');
    } else house(flat, h, '#98593f', '#efe4d2');
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('wall', new THREE.Float32BufferAttribute(wall, 3));
  g.setIndex(index);
  const m = new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 tint, wall; varying vec3 vN, vP, vC, vW; void main(){ vN=normal; vP=position; vC=tint; vW=wall; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: LIGHT + `varying vec3 vN, vP, vC, vW;
    void main(){
      vec3 base = vC, glow = vec3(0.);
      if (vN.y < .2) {
        base *= mix(.72, 1., smoothstep(0., 5., vW.y));
        if (vW.z >= 0.) {
          vec2 cell = floor(vec2(vW.x / 3.1, vW.y / 3.4)), f = fract(vec2(vW.x / 3.1, vW.y / 3.4));
          float pane = step(.28,f.x)*step(f.x,.72)*step(.22,f.y)*step(f.y,.80);
          float on = step(.52, hash(cell + vW.z * 91.));
          base = mix(base, vec3(.13,.13,.20), pane * .85);
          glow = pane * on * mix(vec3(1.,.62,.22), vec3(1.,.82,.50), hash(cell * 3.7 + vW.z)) * (.88 + .12 * sin(uTime * 2. + hash(cell) * 60.));
        }
      } else {
        float cover = smoothstep(.0, .35, uSnow * 1.35 - noise(vP.xz * .22) * .55 - noise(vP.xz * .9) * .25);
        base = mix(base, vec3(.94,.96,1.), cover);
      }
      gl_FragColor = vec4(lit(base, normalize(vN), vP) + glow, 1.);
    }` });
  inside.add(new THREE.Mesh(g, m));
}

function buildGround() {
  const size = 2048, paper = document.createElement('canvas');
  paper.width = paper.height = size;
  const c = paper.getContext('2d'), reach = Math.sqrt(RADIUS ** 2 - GROUND ** 2), k = size / (reach * 2);
  c.fillStyle = '#6d6a62'; c.fillRect(0, 0, size, size);
  c.translate(size / 2, size / 2); c.scale(k, k); c.lineCap = c.lineJoin = 'round';
  for (const kind of [1, 0]) for (const [t, pts] of CITY.r) if (t === kind) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], -pts[i + 1]);
    c.strokeStyle = kind ? '#37363c' : '#a79a86'; c.lineWidth = kind ? 7 : 3.2; c.stroke();
  }
  const paving = CITY.l.find(([id]) => id === 'praca-republica')[2];
  c.fillStyle = '#b7a78f'; c.beginPath();
  for (let i = 0; i < paving.length; i += 2) c.lineTo(paving[i], -paving[i + 1]);
  c.fill(); c.clip();
  c.strokeStyle = '#4e4840'; c.lineWidth = 1.2;
  for (let r = 26; r < 190; r += 7) { c.beginPath(); c.arc(-17.8, -10.3, r, 0, 7); c.stroke(); }
  const map = new THREE.CanvasTexture(paper);
  map.anisotropy = 8;
  const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, map: { value: map } },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=(modelMatrix*vec4(position,1.)).xyz; vP=vec3(position.x,${GROUND.toFixed(1)},-position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: LIGHT + `uniform sampler2D map; varying vec2 vUv; varying vec3 vP;
    void main(){ vec3 base = texture2D(map, vUv).rgb; float road = max(smoothstep(.34,.18,base.r), .55 * smoothstep(.58,.64,base.r) * step(base.r,.69));
      float cover = smoothstep(0., .4, uSnow * 1.25 - road * .92 - noise(vP.xz * .12) * .5 - noise(vP.xz * .7) * .22);
      gl_FragColor = vec4(lit(mix(base, vec3(.74,.78,.88), cover), vec3(0,1,0), vP), 1.); }` });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(reach, 96), m);
  disc.rotation.x = -Math.PI / 2; disc.position.y = GROUND;
  inside.add(disc);
}

const dot = (() => {
  const s = document.createElement('canvas'); s.width = s.height = 64;
  const c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(s);
})();
function lights(list, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((l) => l.at), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap((l) => new THREE.Color(l.color).toArray()), 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: size * 3, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}
function glow(color, size, x, y, z, parent = inside, opacity = 0.55) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s);
  return s;
}

const treeLights = [];
let treeGlow = null, star = null;
const treeHit = new THREE.Mesh(new THREE.ConeGeometry(TREE.radius * 1.5, TREE.height * 1.15, 10), new THREE.MeshBasicMaterial({ visible: false }));
function buildTree() {
  const tree = new THREE.Group();
  tree.position.set(TREE.x, GROUND, TREE.z);
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(24, 25, 4, 40), new THREE.MeshStandardMaterial({ color: '#b3202f', roughness: 0.6 }));
  stage.position.y = 2; tree.add(stage);
  for (let i = 0; i < 7; i++) {
    const f = i / 7, r = TREE.radius * (1 - f * 0.86), h = 17 - f * 6;
    const tier = new THREE.Mesh(new THREE.ConeGeometry(r, h, 22), new THREE.MeshStandardMaterial({ color: i % 2 ? '#1d6b3c' : '#175730', roughness: 0.9, emissive: '#0c2c14' }));
    tier.position.y = 11 + f * (TREE.height - 13); tree.add(tier);
  }
  const hues = ['#ffd27a', '#ff5a4d', '#ffe9b8', '#59b6ff', '#ffb03a', '#ff7fb2'];
  for (let group = 0; group < 3; group++) {
    const list = [];
    for (let i = group; i < 420; i += 3) {
      const f = i / 420, a = i * 2.39996, r = (TREE.radius + 2.6) * (1 - f * 0.93);
      list.push({ at: [Math.cos(a) * r, 5 + f * (TREE.height - 6), Math.sin(a) * r], color: hues[(i * 7) % hues.length] });
    }
    const p = lights(list, 3.4); tree.add(p); treeLights.push(p);
  }
  const points = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 2.4 : 6; points.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
  star = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 1.6, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: '#ffe08a' }));
  star.position.y = TREE.height + 3; tree.add(star);
  glow('#ffcf6a', 46, 0, TREE.height + 3, 0, tree, 0.8);
  treeGlow = glow('#ff9d42', 150, 0, 30, 0, tree, 0.3);
  treeHit.position.y = TREE.height / 2; tree.add(treeHit);
  inside.add(tree);
}

const wheel = new THREE.Group(), carousel = new THREE.Group();
function buildFair() {
  wheel.position.set(148, GROUND + 33, -24);
  wheel.rotation.y = Math.PI / 2 - 0.5;
  const steel = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.5, emissive: '#4a3a30' });
  const turning = new THREE.Group(); wheel.add(turning); wheel.userData.turning = turning;
  for (const z of [-2, 2]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(27, 0.7, 6, 60), steel); rim.position.z = z; turning.add(rim); }
  const bulbs = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 27), steel);
    spoke.position.set(Math.cos(a) * 13.5, Math.sin(a) * 13.5, 0); spoke.rotation.z = a - Math.PI / 2; turning.add(spoke);
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), new THREE.MeshStandardMaterial({ color: ['#d8323c', '#f2b632', '#2e7fc1', '#2f9a5b'][i % 4], emissive: '#331512' }));
    cabin.position.set(Math.cos(a) * 27, Math.sin(a) * 27, 0); turning.add(cabin);
    for (let j = 1; j < 7; j++) bulbs.push({ at: [Math.cos(a) * j * 4.3, Math.sin(a) * j * 4.3, 0], color: j % 2 ? '#ffd27a' : '#ff6a5a' });
  }
  for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2; bulbs.push({ at: [Math.cos(a) * 27, Math.sin(a) * 27, 0], color: '#ffe9b8' }); }
  turning.add(lights(bulbs, 5));
  for (const [x, z] of [[-12, 5], [12, 5], [-12, -5], [12, -5]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 35.5), steel);
    leg.position.set(x / 2, -16.5, z / 2 + Math.sign(z) * 1.5); leg.rotation.z = Math.atan2(x, 33) ; wheel.add(leg);
  }
  glow('#ffb86a', 95, 0, 0, 0, wheel, 0.28);
  carousel.position.set(17, GROUND, 28);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.6, 28), new THREE.MeshStandardMaterial({ color: '#c93a44' })); disc.position.y = 1; carousel.add(disc);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 13), new THREE.MeshStandardMaterial({ color: '#f5dfa6', emissive: '#6a4a1a' })); pole.position.y = 7.5; carousel.add(pole);
  const roof = [new THREE.MeshStandardMaterial({ color: '#d8323c', emissive: '#4a1216' }), new THREE.MeshStandardMaterial({ color: '#fff0d6', emissive: '#5a4a34' })];
  for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(12.5, 7, 2, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6), roof[i % 2]); s.material.side = THREE.DoubleSide; s.position.y = 16.5; carousel.add(s); }
  const ring = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push({ at: [Math.cos(a) * 12.4, 13, Math.sin(a) * 12.4], color: i % 2 ? '#ffd27a' : '#fff' }); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, horse = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 2.6, 4, 8), new THREE.MeshStandardMaterial({ color: ['#fff', '#f2b632', '#7ab8e6'][i % 3], emissive: '#3a3028' })); horse.position.set(Math.cos(a) * 8, 5, Math.sin(a) * 8); horse.rotation.set(Math.PI / 2, 0, a); carousel.add(horse); }
  carousel.add(lights(ring, 5)); glow('#ffc070', 60, 0, 9, 0, carousel, 0.35);
  inside.add(wheel, carousel);
}
function buildLamps() {
  const list = [];
  for (const [, pts] of CITY.r) {
    let left = 14;
    for (let i = 2; i < pts.length; i += 2) {
      const dx = pts[i] - pts[i - 2], dn = pts[i + 1] - pts[i - 1], length = Math.hypot(dx, dn);
      for (; left < length; left += 27) list.push({ at: [pts[i - 2] + (dx * left) / length, GROUND + 8, -(pts[i - 1] + (dn * left) / length)], color: '#ffb258' });
      left -= length;
    }
  }
  inside.add(lights(list, 5));
}

function buildGlassAndBase() {
  const shell = new THREE.SphereGeometry(RADIUS, 96, 64);
  const glass = (side, strength) => new THREE.Mesh(shell, new THREE.ShaderMaterial({ side, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN, vV; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec3 vN, vV; void main(){ vec3 n=normalize(vN)*${side === THREE.BackSide ? '-1.' : '1.'}; float f=pow(1.-abs(dot(n,vV)),3.);
      vec3 h1=normalize(vec3(-.55,.72,.62)), h2=normalize(vec3(.72,.30,.62));
      float a=smoothstep(.965,.995,dot(n,h1))*.42 + smoothstep(.985,.998,dot(n,h2))*.25;
      gl_FragColor=vec4(mix(vec3(.72,.80,1.),vec3(1.),a), clamp(f*${strength}+a,0.,.9)); }` }));
  const night = new THREE.Mesh(new THREE.SphereGeometry(RADIUS * 0.995, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms,
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uFlash; varying vec3 vP; void main(){ float h=clamp((vP.y+62.)/270.,0.,1.); gl_FragColor=vec4(mix(vec3(.33,.27,.42),vec3(.07,.09,.21),pow(h,.6))+uFlash*.18,1.); }` }));
  night.renderOrder = -1;
  const front = glass(THREE.FrontSide, '.85'); front.renderOrder = 20;
  const reach = Math.sqrt(RADIUS ** 2 - GROUND ** 2);
  const bank = new THREE.Mesh(new THREE.CylinderGeometry(reach, reach - 6, 22, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#c9cfe6', roughness: 1, emissive: '#2b2c45' }));
  bank.position.y = GROUND - 11;
  globe.add(night, front, bank);
  const profile = [[0, -74], [205, -74], [214, -70], [222, -82], [226, -100], [218, -112], [232, -128], [250, -158], [256, -186], [248, -196], [0, -196]].map(([x, y]) => new THREE.Vector2(x, y));
  const wood = new THREE.Mesh(new THREE.LatheGeometry(profile.slice(1).reverse(), 96), new THREE.MeshStandardMaterial({ color: '#4b2115', roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }));
  const gold = new THREE.MeshStandardMaterial({ color: '#e0ab4a', roughness: 0.3, metalness: 0.35, emissive: '#3c2608' });
  globe.add(wood);
  for (const [r, y, w] of [[216, -72, 4], [222, -112, 3], [254, -190, 3.4]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, 96), gold); t.rotation.x = Math.PI / 2; t.position.y = y; globe.add(t); }
}
const plate = document.createElement('canvas');
plate.width = 1024; plate.height = 288;
const brass = new THREE.CanvasTexture(plate);
brass.anisotropy = 8;
function engrave(card) {
  const x = plate.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 288), [wish, names] = plateLines(card, language);
  x.clearRect(0, 0, 1024, 288);
  g.addColorStop(0, '#f6d58c'); g.addColorStop(0.5, '#d9a441'); g.addColorStop(1, '#b67d28');
  x.fillStyle = g; x.beginPath(); x.roundRect(6, 6, 1012, 276, 60); x.fill();
  x.strokeStyle = '#6b3d12'; x.lineWidth = 5; x.beginPath(); x.roundRect(22, 22, 980, 244, 46); x.stroke();
  x.fillStyle = '#4a2208'; x.textAlign = 'center';
  const line = (text, font, size, y) => {
    x.font = font(size);
    const wide = x.measureText(text).width;
    if (wide > 900) x.font = font(Math.floor((size * 900) / wide));
    x.fillText(text, 512, y);
  };
  line(wish, (px) => `${px}px "Berkshire Swash", Georgia, serif`, 118, 138);
  line(names, (px) => `600 ${px}px Figtree, sans-serif`, 78, 230);
  brass.needsUpdate = true;
}
function plaque() {
  const arc = 0.84, m = new THREE.Mesh(new THREE.CylinderGeometry(238, 264, 58, 40, 1, true, -arc / 2, arc), new THREE.MeshBasicMaterial({ map: brass, transparent: true }));
  m.position.y = -156; m.renderOrder = 2;
  return m;
}

buildGround(); buildHouses(); buildTree(); buildFair(); buildLamps(); buildGlassAndBase();
const stand = new THREE.Group(); scene.add(stand);
engrave(gift);
stand.add(plaque());
Promise.all([document.fonts.load('112px "Berkshire Swash"'), document.fonts.load('600 58px Figtree')]).catch(() => {}).then(() => { engrave(sheetCard() ?? gift); fit(); });
scene.add(new THREE.HemisphereLight('#ffe2cf', '#4a1220', 1.5));
const key = new THREE.DirectionalLight('#fff0dc', 2.2); key.position.set(-300, 500, 600); scene.add(key);

const FLAKES = 2600;
const flakes = { p: new Float32Array(FLAKES * 3), v: new Float32Array(FLAKES * 3) };
const LIMIT = RADIUS - 6;
function drop(i, anywhere) {
  const a = Math.random() * Math.PI * 2, y = anywhere ? GROUND + Math.random() * (LIMIT - GROUND - 8) : 60 + Math.random() * 130;
  const r = Math.sqrt(Math.random()) * Math.sqrt(Math.max(LIMIT ** 2 - y ** 2, 0)) * 0.96;
  flakes.p.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); flakes.v.set([0, -8, 0], i * 3);
}
for (let i = 0; i < FLAKES; i++) { drop(i, true); if (i > 750) flakes.p[i * 3 + 1] = GROUND - 30; }
const flakeGeometry = new THREE.BufferGeometry();
flakeGeometry.setAttribute('position', new THREE.BufferAttribute(flakes.p, 3));
const snow = new THREE.Points(flakeGeometry, new THREE.PointsMaterial({ size: 9, map: dot, color: '#fff', transparent: true, depthWrite: false, opacity: 0.95 }));
snow.frustumCulled = false; snow.renderOrder = 10; inside.add(snow);
let storm = 0;
function moveSnow(dt, t) {
  const { p, v } = flakes;
  let settled = 0;
  for (let i = 0; i < FLAKES; i++) {
    const k = i * 3;
    if (p[k + 1] < GROUND - 1) { if (i < 750) drop(i, false); continue; }
    const swirl = storm * 42, x = p[k], y = p[k + 1], z = p[k + 2];
    v[k] += ((-z / 110) * swirl + Math.sin(t * 0.9 + i) * 7 - v[k]) * dt * 1.6;
    v[k + 2] += ((x / 110) * swirl + Math.cos(t * 0.8 + i * 1.7) * 7 - v[k + 2]) * dt * 1.6;
    v[k + 1] += (-15 - (i % 7) * 1.6 + storm * 34 * Math.sin(t * 2.2 + i * 0.7) - v[k + 1]) * dt * 1.5;
    p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
    const d = Math.hypot(p[k], p[k + 1], p[k + 2]);
    if (d > LIMIT) { const s = LIMIT / d; for (let j = 0; j < 3; j++) { p[k + j] *= s; v[k + j] *= -0.25; } }
    if (p[k + 1] < GROUND + 0.5) { if (storm > 0.25) v[k + 1] = 30 + Math.random() * 40; else { p[k + 1] = GROUND - 30; settled++; } }
  }
  uniforms.uSnow.value = Math.min(0.92, uniforms.uSnow.value + settled * 0.00034 + dt * 0.012);
  flakeGeometry.attributes.position.needsUpdate = true;
  storm = Math.max(0, storm - dt * 0.33);
}

const tilt = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 };
let turn = 1.05, turnSpeed = 0, pitch = 0.36, due = [];
function shake(power = 1) {
  storm = Math.min(1.25, storm + 1.1 * power);
  uniforms.uSnow.value = Math.max(0.05, uniforms.uSnow.value - 0.85 * power);
  for (let i = 0; i < FLAKES; i++) {
    const k = i * 3;
    if (flakes.p[k + 1] < GROUND - 1) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 190; flakes.p.set([Math.cos(a) * r, GROUND + 3, Math.sin(a) * r], k); }
    flakes.v[k] += (Math.random() - 0.5) * 260 * power; flakes.v[k + 1] += (60 + Math.random() * 230) * power; flakes.v[k + 2] += (Math.random() - 0.5) * 260 * power;
  }
  if (!calm) { tilt.vz += (Math.random() < 0.5 ? -1 : 1) * 3.4 * power; tilt.vx += 1.6 * power; tilt.vy += 240 * power; }
  const now = uniforms.uTime.value;
  due = [2.2, 3.1, 3.7, 4.6, 5.2].map((s) => now + s);
}

const bursts = Array.from({ length: 8 }, () => {
  const n = 110, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 19, map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.frustumCulled = false; m.visible = false; m.renderOrder = 8; inside.add(m);
  return { m, n, v: new Float32Array(n * 3), age: 9 };
});
function firework(heart = false) {
  const b = bursts.find((x) => !x.m.visible) ?? bursts[0], p = b.m.geometry.attributes.position.array;
  const spread = heart ? 0 : 1, x = TREE.x * spread + (Math.random() - 0.5) * 170 * spread, y = heart ? 104 : 70 + Math.random() * 55, z = TREE.z * spread + (Math.random() - 0.5) * 120 * spread;
  b.age = 0; b.life = heart ? 3.6 : 2.1; b.m.material.size = heart ? 34 : 19; b.m.visible = true; b.m.material.color.setHSL(heart ? 0.97 : Math.random(), 0.95, 0.66);
  for (let i = 0; i < b.n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = 52 + Math.random() * 22, r = Math.sqrt(1 - u * u);
    p.set([x, y, z], i * 3);
    if (heart) {
      const c = (i / b.n) * Math.PI * 2, wide = 16 * Math.sin(c) ** 3 * 5.4, high = (13 * Math.cos(c) - 5 * Math.cos(2 * c) - 2 * Math.cos(3 * c) - Math.cos(4 * c)) * 5.4;
      b.v.set([Math.cos(turn) * wide, high + 10, Math.sin(turn) * wide], i * 3);
    } else b.v.set([Math.cos(a) * r * s, u * s, Math.sin(a) * r * s], i * 3);
  }
  uniforms.uFlash.value.copy(b.m.material.color).multiplyScalar(calm ? 0.12 : 0.4);
}
function moveFireworks(dt) {
  uniforms.uFlash.value.multiplyScalar(Math.exp(-dt * 2.6));
  for (const b of bursts) {
    if (!b.m.visible) continue;
    b.age += dt; const p = b.m.geometry.attributes.position.array, drag = Math.exp(-dt * 1.3);
    for (let i = 0; i < p.length; i += 3) { b.v[i + 1] -= (b.life > 3 ? 4 : 16) * dt; for (let j = 0; j < 3; j++) { b.v[i + j] *= drag; p[i + j] += b.v[i + j] * dt; } }
    b.m.geometry.attributes.position.needsUpdate = true;
    b.m.material.opacity = Math.max(0, 1 - (b.age / b.life) ** (b.life > 3 ? 3 : 1));
    if (b.age > b.life) b.m.visible = false;
  }
}

const N = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77 };
const MELODY = 'G4 1.5 A4 .5 G4 1 E4 3 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 B4 3 C5 2 C5 1 G4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 A4 2 A4 1 C5 1.5 B4 .5 A4 1 G4 1.5 A4 .5 G4 1 E4 3 D5 2 D5 1 F5 1.5 D5 .5 B4 1 C5 3 E5 3 C5 1.5 G4 .5 E4 1 G4 1.5 F4 .5 D4 1 C4 6'.split(' ');
const CHORDS = 'CCCCGGCCFFCCFFCCGGCCCGCC', TRIADS = { C: [48, 55, 64], F: [53, 57, 60], G: [55, 59, 65] }, BEAT = 0.62;
const button = $('music');
let audio = null, playing = false, songEnd = 0, timers = [];
function pluck(midi, when, loud) {
  const f = 440 * 2 ** ((midi - 69) / 12), out = audio.createGain();
  out.gain.setValueAtTime(0, when); out.gain.linearRampToValueAtTime(loud, when + 0.004); out.gain.exponentialRampToValueAtTime(0.0004, when + 1.9);
  out.connect(audio.bus);
  for (const [ratio, level] of [[1, 1], [3.01, 0.22], [5.4, 0.07]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f * ratio; g.gain.value = level; o.connect(g).connect(out); o.start(when); o.stop(when + 2); }
}
function playSong() {
  const start = audio.currentTime + 0.15; let at = 0;
  for (let i = 0; i < MELODY.length; i += 2) {
    pluck(N[MELODY[i]] + 12, start + at * BEAT, 0.2);
    timers.push(setTimeout(() => { uniforms.uPulse.value = 0.8; }, (at * BEAT + 0.15) * 1000));
    at += Number(MELODY[i + 1]);
  }
  [...CHORDS].forEach((c, bar) => TRIADS[c].forEach((m, k) => pluck(m + 12, start + (bar * 3 + k) * BEAT, 0.07)));
  songEnd = start + 24 * 3 * BEAT + 1.5;
  timers.push(setTimeout(playSong, (songEnd - audio.currentTime) * 1000));
}
async function toggleMusic() {
  playing = !playing;
  button.textContent = playing ? words.stop : words.play;
  timers.forEach(clearTimeout); timers = [];
  if (!playing) { audio?.close(); audio = null; return; }
  let box = null;
  try {
    box = audio = new AudioContext();
    const echo = audio.createDelay(1), back = audio.createGain(); audio.bus = audio.createGain();
    echo.delayTime.value = 0.27; back.gain.value = 0.28;
    audio.bus.connect(audio.destination); audio.bus.connect(echo); echo.connect(back).connect(echo); back.connect(audio.destination);
    await box.resume();
    if (audio === box) playSong();
  } catch {
    if (audio !== box) return;
    playing = false; button.textContent = words.mute;
  }
}

$('shake').addEventListener('click', () => shake());
button.addEventListener('click', toggleMusic);
canvas.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) shake(); }
  if (e.code === 'ArrowLeft') turnSpeed = -1.2;
  if (e.code === 'ArrowRight') turnSpeed = 1.2;
  if (e.code === 'Enter') firework();
});
let held = null, taps = 0;
const ray = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); held = { x: e.clientX, y: e.clientY, t: performance.now(), far: 0, speed: 0, flips: 0, way: 0 }; });
canvas.addEventListener('pointermove', (e) => {
  if (!held) return;
  const now = performance.now(), dx = e.clientX - held.x, dy = e.clientY - held.y, gap = Math.max(now - held.t, 1);
  held.far += Math.hypot(dx, dy); held.speed = held.speed * 0.6 + (Math.hypot(dx, dy) / gap) * 0.4;
  if (Math.abs(dx) > 3 && Math.sign(dx) !== held.way) { held.way = Math.sign(dx); if (held.speed > 0.7) held.flips++; }
  turn += dx * 0.006; turnSpeed = (dx / gap) * 2.2; pitch = Math.min(0.95, Math.max(0.1, pitch + dy * 0.004));
  held.x = e.clientX; held.y = e.clientY; held.t = now;
  if (held.flips >= 4) { shake(); held.flips = 0; }
});
const release = (e) => {
  if (!held) return;
  if (held.far < 8 && e.type === 'pointerup') {
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    if (ray.intersectObject(treeHit).length) { firework(++taps % 3 === 0); const now = uniforms.uTime.value; due.push(now + 0.5, now + 1.1); }
  } else if (held.speed > 2.4 && performance.now() - held.t < 60) shake(0.8);
  held = null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

function fit() {
  const writing = !$('sheet').hidden, top = writing ? 12 : document.querySelector('header').offsetHeight, bottom = (writing ? $('sheet') : document.querySelector('footer')).offsetHeight, room = Math.max(innerHeight - top - bottom, 160);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  camera.userData.distance = Math.max((272 * innerHeight) / (tan * room), 276 / (tan * camera.aspect * 0.97));
  camera.setViewOffset(innerWidth, innerHeight, 0, (bottom - top) / 2, innerWidth, innerHeight);
}
let heartAt = 0;
function sheetCard() {
  if ($('sheet').hidden) return null;
  return { to: $('to').value, from: $('from').value, wish: Number(new FormData($('sheet')).get('wish') ?? 0) };
}
const cleanSheet = () => readCard(new URL(cardLink(sheetCard(), language, location.origin)).hash) ?? { to: '', from: '', wish: sheetCard().wish };

function say() {
  document.documentElement.lang = language === 'pt' ? 'pt-PT' : language;
  document.title = words.title;
  $('title').textContent = words.title;
  canvas.setAttribute('aria-label', words.canvas);
  const labels = { hint: 'hint', shake: 'shake', music: 'play', send: gift ? 'makeOne' : 'send', square: 'square', credit: 'credit', open: 'open', 'sheet-title': 'sheet', 'to-label': 'to', 'from-label': 'from', 'wish-label': 'wish', share: 'share', said: 'kept' };
  for (const [id, key] of Object.entries(labels)) $(id).textContent = words[key];
  $('close').setAttribute('aria-label', words.close);
  $('square').href = `/?lang=${language}#${SQUARE}`;
  WISHES.forEach((wish, i) => {
    const label = document.createElement('label'), choice = document.createElement('input'), text = document.createElement('span');
    Object.assign(choice, { type: 'radio', name: 'wish', value: String(i), checked: i === 0 });
    text.textContent = wish[language];
    label.append(choice, text);
    $('wishes').append(label);
  });
}

function wrap() {
  $('gift-from').textContent = words.came(gift.from);
  $('gift-to').textContent = words.forYou(gift.to);
  $('gift').hidden = false;
  canvas.tabIndex = -1;
  document.body.classList.add('is-wrapped');
  $('open').focus();
}
function unwrap() {
  $('gift').hidden = true;
  canvas.tabIndex = 0;
  $('plate').textContent = plateLines(gift, language).join('. ');
  document.body.classList.remove('is-wrapped');
  $('title').textContent = words.forYou(gift.to);
  fit();
  $('title').focus({ preventScroll: true });
  shake();
  heartAt = uniforms.uTime.value + 2.4;
  toggleMusic();
  setTimeout(() => document.body.classList.add('is-asking'), 14000);
  emit('globe_gift_opened', { lang: language });
}

function write(open) {
  $('sheet').hidden = !open;
  canvas.tabIndex = open ? -1 : 0;
  document.body.classList.toggle('is-writing', open);
  document.body.classList.remove('is-asking');
  if (open) { turnSpeed = 0; pitch = 0.2; engrave(cleanSheet()); } else { $('send').focus(); engrave(gift); }
  fit();
}
async function send(event) {
  event.preventDefault();
  const card = cleanSheet(), said = $('said');
  if (!card.to && !card.from) { said.textContent = words.empty; $('to').focus(); return; }
  const url = cardLink(card, language, location.origin);
  const sent = () => emit('globe_sent', { lang: language, type: String(card.wish) });
  firework(true);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text: words.message(card.to), url }); sent(); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${words.message(card.to)} ${url}`); said.textContent = words.copied; sent(); } catch { said.textContent = `${words.copy} ${url}`; }
}
$('open').addEventListener('click', unwrap);
$('send').addEventListener('click', () => { write(true); $('to').focus({ preventScroll: true }); });
$('close').addEventListener('click', () => write(false));
$('sheet').addEventListener('submit', send);
$('sheet').addEventListener('input', () => { if ($('said').textContent !== words.kept) $('said').textContent = words.kept; engrave(cleanSheet()); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) write(false); });
addEventListener('hashchange', () => location.reload());

let shakenAt = 0;
if (typeof globalThis.DeviceMotionEvent?.requestPermission !== 'function') addEventListener('devicemotion', ({ acceleration: a }) => {
  if (Math.hypot(a?.x ?? 0, a?.y ?? 0, a?.z ?? 0) < 16 || performance.now() - shakenAt < 1200 || !$('gift').hidden) return;
  shakenAt = performance.now();
  shake();
});

if (gift) wrap();
addEventListener('resize', fit); fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  const t = (uniforms.uTime.value += dt);
  moveSnow(dt, t); moveFireworks(dt);
  while (due.length && due[0] < t) { due.shift(); firework(); }
  if (heartAt && heartAt < t) { heartAt = 0; firework(true); }
  uniforms.uPulse.value *= Math.exp(-dt * 4);
  treeLights.forEach((p, i) => { p.material.opacity = 0.62 + 0.38 * Math.sin(t * 2.6 + i * 2.1) + uniforms.uPulse.value * 0.3; });
  treeGlow.material.opacity = 0.3 + uniforms.uPulse.value * 0.25;
  star.rotation.y = t * 0.8;
  wheel.userData.turning.rotation.z = t * 0.22; carousel.rotation.y = -t * 0.7;
  if (!held) { turnSpeed += ((calm ? 0 : 0.12) - turnSpeed) * dt * 1.4; turn += turnSpeed * dt; }
  tilt.vx += (-tilt.x * 90 - tilt.vx * 6) * dt; tilt.vz += (-tilt.z * 90 - tilt.vz * 6) * dt; tilt.vy += (-tilt.y * 90 - tilt.vy * 8) * dt;
  tilt.x += tilt.vx * dt; tilt.z += tilt.vz * dt; tilt.y += tilt.vy * dt;
  inside.rotation.y = turn;
  globe.rotation.set(tilt.x, 0, tilt.z); globe.position.y = tilt.y; stand.rotation.copy(globe.rotation); stand.position.copy(globe.position);
  const d = camera.userData.distance;
  camera.position.set(0, Math.sin(pitch) * d, Math.cos(pitch) * d); camera.lookAt(0, -18, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.va = window.va || ((...args) => { (window.vaq = window.vaq || []).push(args); });
window.va('beforeSend', (sent) => ({ ...sent, url: sent.url.split('#')[0] }));
attachAnalytics('vercel');
window.snowGlobe = { shake, firework, look: (a, b) => { turn = a; pitch = b; }, uniforms };
