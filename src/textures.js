// Procedural textures for the landmark shader (browser only).
//
// createStoneTextures() -> { detail, tone, normal }, all 512 x 512, tiling.
// The pixels come from stone-data.js (see there for the channels). They are
// a pure function that costs 0.5 s on a phone at 4x, so warmStoneTextures()
// builds them in a worker while the data loads; createStoneTextures() takes
// the warm result, or computes them here when the worker is not done or not
// there (the pixels are the same).
// createAzulejoTexture(): the blue-and-white pattern tile of the Palácio do
// Raio façade (sRGB canvas), 8 x 8 tiles.
import * as THREE from 'three';
import { anisotropy } from './aniso.js';
import { lcg, stoneData } from './stone-data.js';

function dataTexture(data, size) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy(8);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const warm = new Map(); // size -> { data, promise }

// Start the worker. Resolves when the pixels are in (or are known to come
// from the main thread instead); never rejects.
export function warmStoneTextures(size = 512) {
  if (warm.has(size)) return warm.get(size).promise;
  const entry = { data: null, promise: null };
  warm.set(size, entry);
  entry.promise = new Promise((resolve) => {
    let w;
    try {
      w = new Worker(new URL('./stone-worker.js', import.meta.url), { type: 'module' });
    } catch {
      resolve(false);
      return;
    }
    w.onmessage = (ev) => {
      entry.data = ev.data;
      w.terminate();
      resolve(true);
    };
    w.onerror = () => {
      w.terminate();
      resolve(false);
    };
    w.postMessage({ size });
  });
  return entry.promise;
}

export function createStoneTextures(size = 512) {
  const e = warm.get(size);
  const d = e?.data || stoneData(size);
  if (e) e.data = null; // the textures own the arrays now
  return { detail: dataTexture(d.detail, size), tone: dataTexture(d.tone, size), normal: dataTexture(d.normal, size) };
}

// 8 x 8 tiles of the Raio pattern (the façade reads cobalt with a white
// lattice from the square): every tile carries a white four-point star
// quartered at its corners (so stars form where four tiles meet), a small
// white cross-flower in the middle, thin white diagonals joining them;
// glaze varies a little from tile to tile.
export function createAzulejoTexture(size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const n = 8;
  const t = size / n;
  const rnd = lcg(5);
  const star = (cx, cy, r) => {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const rr = k % 2 ? r * 0.32 : r;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = i * t;
      const y = j * t;
      const v = Math.floor(232 + rnd() * 16);
      const white = `rgb(${v - 6},${v - 2},${v})`;
      const b = rnd();
      const blue = `rgb(${58 + b * 16},${86 + b * 20},${168 + b * 28})`;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, t, t);
      ctx.clip();
      ctx.fillStyle = blue;
      ctx.fillRect(x, y, t, t);
      // glaze: a soft lighter pool in each tile
      const gl = ctx.createRadialGradient(x + t * 0.4, y + t * 0.35, 1, x + t / 2, y + t / 2, t * 0.75);
      gl.addColorStop(0, 'rgba(255,255,255,0.12)');
      gl.addColorStop(1, 'rgba(0,0,40,0.1)');
      ctx.fillStyle = gl;
      ctx.fillRect(x, y, t, t);
      ctx.fillStyle = white;
      for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]]) star(cx, cy, t * 0.3);
      ctx.strokeStyle = white;
      ctx.lineWidth = t * 0.035;
      ctx.beginPath();
      ctx.moveTo(x + t * 0.18, y + t * 0.18);
      ctx.lineTo(x + t * 0.82, y + t * 0.82);
      ctx.moveTo(x + t * 0.82, y + t * 0.18);
      ctx.lineTo(x + t * 0.18, y + t * 0.82);
      ctx.stroke();
      // centre: a small four-petal flower, blue heart
      const mx = x + t / 2;
      const my = y + t / 2;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.ellipse(mx + Math.cos(a) * t * 0.09, my + Math.sin(a) * t * 0.09, t * 0.08, t * 0.045, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(mx, my, t * 0.04, 0, Math.PI * 2);
      ctx.fillStyle = blue;
      ctx.fill();
      ctx.restore();
      // grout
      ctx.fillStyle = 'rgba(205,205,200,0.8)';
      ctx.fillRect(x, y, t, 1.5);
      ctx.fillRect(x, y, 1.5, t);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy(8);
  return tex;
}
