import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { readPngHeader, decodePng } from './png-lib.mjs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};

// Tiny encoder: `pix` is w*h*ch bytes; row y uses filter y % 5.
function encode({ w, h, colorType, pix, plte, depth = 8, interlace = 0 }) {
  const ch = { 2: 3, 3: 1, 6: 4 }[colorType];
  const stride = w * ch;
  const rows = [];
  for (let y = 0; y < h; y++) {
    const ft = y % 5;
    const row = Buffer.alloc(stride + 1);
    row[0] = ft;
    for (let x = 0; x < stride; x++) {
      const v = pix[y * stride + x];
      const a = x >= ch ? pix[y * stride + x - ch] : 0;
      const b = y > 0 ? pix[(y - 1) * stride + x] : 0;
      const c = x >= ch && y > 0 ? pix[(y - 1) * stride + x - ch] : 0;
      let p = 0;
      if (ft === 1) p = a;
      else if (ft === 2) p = b;
      else if (ft === 3) p = (a + b) >> 1;
      else if (ft === 4) {
        const q = a + b - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - b);
        const pc = Math.abs(q - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[1 + x] = (v - p) & 255;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth;
  ihdr[9] = colorType;
  ihdr[12] = interlace;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), ...(plte ? [chunk('PLTE', Buffer.from(plte))] : []), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const rnd = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + (i >> 2) * 11 + 5) & 255);

test('round trip for colour types 2, 3 and 6 with every filter', () => {
  const w = 7;
  const h = 6;
  const rgbPix = rnd(w * h * 3);
  const a = decodePng(encode({ w, h, colorType: 2, pix: rgbPix }));
  assert.deepEqual([...a.rgb], [...rgbPix]);
  const rgba = rnd(w * h * 4);
  const b = decodePng(encode({ w, h, colorType: 6, pix: rgba }));
  const want = [];
  for (let i = 0; i < w * h; i++) want.push(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  assert.deepEqual([...b.rgb], want);
  const plte = [10, 20, 30, 200, 100, 50, 0, 255, 0];
  const idx = Uint8Array.from({ length: w * h }, (_, i) => i % 3);
  const c = decodePng(encode({ w, h, colorType: 3, pix: idx, plte }));
  const wantP = [];
  for (const k of idx) wantP.push(plte[k * 3], plte[k * 3 + 1], plte[k * 3 + 2]);
  assert.deepEqual([...c.rgb], wantP);
  assert.deepEqual(readPngHeader(encode({ w, h, colorType: 2, pix: rgbPix })), { w, h, depth: 8, colorType: 2, interlace: 0 });
});

test('interlaced, 16-bit, wrong signature and truncated files throw', () => {
  const pix = rnd(4 * 4 * 3);
  assert.throws(() => decodePng(encode({ w: 4, h: 4, colorType: 2, pix, interlace: 1 })), /interlaced/);
  assert.throws(() => decodePng(encode({ w: 4, h: 4, colorType: 2, pix, depth: 16 })), /bit depth/);
  const ok = encode({ w: 4, h: 4, colorType: 2, pix });
  const bad = Buffer.from(ok);
  bad[1] = 0x51;
  assert.throws(() => readPngHeader(bad), /signature/);
  assert.throws(() => decodePng(ok.subarray(0, ok.length - 20)), /PNG/);
  assert.throws(() => readPngHeader(ok.subarray(0, 20)), /short/);
});
