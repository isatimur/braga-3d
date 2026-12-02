// Minimal PNG reader, no dependency (docs/specs/ms-gates-v2.md, 6.2).
// 8-bit, not interlaced; colour type 2 (RGB), 3 (palette) or 6 (RGBA, alpha ignored).
import { inflateSync } from 'node:zlib';

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function checkSignature(buf) {
  if (!buf || buf.length < 33) throw new Error('PNG: file too short');
  for (let i = 0; i < 8; i++) if (buf[i] !== SIG[i]) throw new Error('PNG: wrong signature');
}

export function readPngHeader(buf) {
  checkSignature(buf);
  if (buf.readUInt32BE(8) !== 13 || buf.toString('latin1', 12, 16) !== 'IHDR') throw new Error('PNG: IHDR missing');
  return {
    w: buf.readUInt32BE(16),
    h: buf.readUInt32BE(20),
    depth: buf[24],
    colorType: buf[25],
    interlace: buf[28],
  };
}

const CHANNELS = { 2: 3, 3: 1, 6: 4 };

export function decodePng(buf) {
  const hd = readPngHeader(buf);
  if (hd.depth !== 8) throw new Error(`PNG: bit depth ${hd.depth} not supported`);
  if (hd.interlace !== 0) throw new Error('PNG: interlaced files not supported');
  const ch = CHANNELS[hd.colorType];
  if (!ch) throw new Error(`PNG: colour type ${hd.colorType} not supported`);
  const { w, h } = hd;
  if (!(w > 0 && h > 0)) throw new Error('PNG: empty image');
  const idat = [];
  let plte = null;
  let sawEnd = false;
  for (let p = 8; p + 8 <= buf.length; ) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const end = p + 8 + len;
    if (end + 4 > buf.length) throw new Error('PNG: truncated chunk');
    if (type === 'IDAT') idat.push(buf.subarray(p + 8, end));
    else if (type === 'PLTE') plte = buf.subarray(p + 8, end);
    else if (type === 'IEND') {
      sawEnd = true;
      break;
    }
    p = end + 4;
  }
  if (!sawEnd) throw new Error('PNG: IEND missing (truncated file)');
  if (!idat.length) throw new Error('PNG: no IDAT');
  if (hd.colorType === 3 && (!plte || plte.length < 3)) throw new Error('PNG: palette missing');
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  if (raw.length !== (stride + 1) * h) throw new Error('PNG: data length does not match the header');
  const px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src + x];
      const a = x >= ch ? px[dst + x - ch] : 0;
      const b = y > 0 ? px[dst - stride + x] : 0;
      const c = x >= ch && y > 0 ? px[dst - stride + x - ch] : 0;
      let o;
      if (ft === 0) o = v;
      else if (ft === 1) o = v + a;
      else if (ft === 2) o = v + b;
      else if (ft === 3) o = v + ((a + b) >> 1);
      else if (ft === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        o = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw new Error(`PNG: filter type ${ft} not supported`);
      px[dst + x] = o & 255;
    }
  }
  const rgb = new Uint8Array(w * h * 3);
  if (hd.colorType === 2) rgb.set(px);
  else if (hd.colorType === 6) {
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      rgb[i * 3] = px[j];
      rgb[i * 3 + 1] = px[j + 1];
      rgb[i * 3 + 2] = px[j + 2];
    }
  } else {
    const n = plte.length / 3;
    for (let i = 0; i < w * h; i++) {
      const k = px[i];
      if (k >= n) throw new Error('PNG: palette index out of range');
      rgb[i * 3] = plte[k * 3];
      rgb[i * 3 + 1] = plte[k * 3 + 1];
      rgb[i * 3 + 2] = plte[k * 3 + 2];
    }
  }
  return { w, h, rgb };
}
