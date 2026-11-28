// A small GeoTIFF reader for the Copernicus DEM GLO-30 COG tiles: one
// float32 band, tiled, DEFLATE with the floating-point predictor (3) or
// none, a WGS 84 grid (ModelPixelScale + ModelTiepoint), little-endian.
// Node 22, no dependencies. readGeoTiff(buffer) -> { W, H, data, at(lat, lon) }
// at(): bilinear, NaN outside the raster.
import { inflateSync } from 'node:zlib';

export function readGeoTiff(b) {
  if (b.toString('latin1', 0, 2) !== 'II') throw new Error('geotiff-lite: only little-endian TIFF');
  const u16 = (o) => b.readUInt16LE(o);
  const u32 = (o) => b.readUInt32LE(o);
  const f64 = (o) => b.readDoubleLE(o);
  const ifd = u32(4);
  const n = u16(ifd);
  const t = {};
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12;
    const tag = u16(e);
    const type = u16(e + 2);
    const cnt = u32(e + 4);
    t[tag] = { type, cnt, val: type === 3 && cnt === 1 ? u16(e + 8) : u32(e + 8) };
  }
  const W = t[256].val;
  const H = t[257].val;
  if (t[258].val !== 32 || (t[339] && t[339].val !== 3)) throw new Error('geotiff-lite: only float32');
  const comp = t[259].val;
  const pred = t[317]?.val ?? 1;
  if (comp !== 8 && comp !== 1) throw new Error(`geotiff-lite: compression ${comp}`);
  if (!t[322]) throw new Error('geotiff-lite: only tiled TIFF');
  const TW = t[322].val;
  const TH = t[323].val;
  const arr = (tag) => {
    const { cnt, val, type } = t[tag];
    if (cnt === 1) return [val];
    const out = [];
    for (let i = 0; i < cnt; i++) out.push(type === 3 ? u16(val + 2 * i) : u32(val + 4 * i));
    return out;
  };
  const offs = arr(324);
  const cnts = arr(325);
  const scale = [f64(t[33550].val), f64(t[33550].val + 8)];
  const tie = [f64(t[33922].val + 24), f64(t[33922].val + 32)];
  // GeoKey 1025 GTRasterTypeGeoKey: 2 = PixelIsPoint (tie at a pixel centre)
  let isPoint = false;
  if (t[34735]) {
    const k = [];
    for (let j = 0; j < t[34735].cnt; j++) k.push(u16(t[34735].val + 2 * j));
    for (let j = 4; j + 3 < k.length; j += 4) if (k[j] === 1025) isPoint = k[j + 3] === 2;
  }
  const half = isPoint ? 0 : 0.5;
  const tx = Math.ceil(W / TW);
  const data = new Float32Array(W * H);
  const tmp = Buffer.alloc(4);
  for (let k = 0; k < offs.length; k++) {
    let raw = b.subarray(offs[k], offs[k] + cnts[k]);
    if (comp === 8) raw = inflateSync(raw);
    const row = TW * 4;
    for (let r = 0; r < TH; r++) {
      const gy = Math.floor(k / tx) * TH + r;
      const s = raw.subarray(r * row, (r + 1) * row);
      if (pred === 3) for (let i = 1; i < row; i++) s[i] = (s[i] + s[i - 1]) & 255;
      if (gy >= H) continue;
      for (let c = 0; c < TW; c++) {
        const gx = (k % tx) * TW + c;
        if (gx >= W) continue;
        if (pred === 3) {
          tmp[0] = s[c];
          tmp[1] = s[TW + c];
          tmp[2] = s[2 * TW + c];
          tmp[3] = s[3 * TW + c];
          data[gy * W + gx] = tmp.readFloatBE(0);
        } else data[gy * W + gx] = s.readFloatLE(c * 4);
      }
    }
  }
  const at = (lat, lon) => {
    const fx = (lon - tie[0]) / scale[0] - half;
    const fy = (tie[1] - lat) / scale[1] - half;
    if (fx < 0 || fy < 0 || fx > W - 1 || fy > H - 1) return NaN;
    const x0 = Math.min(W - 2, Math.floor(fx));
    const y0 = Math.min(H - 2, Math.floor(fy));
    const u = fx - x0;
    const v = fy - y0;
    const i = y0 * W + x0;
    const a = data[i] + (data[i + 1] - data[i]) * u;
    const c = data[i + W] + (data[i + W + 1] - data[i + W]) * u;
    return a + (c - a) * v;
  };
  return { W, H, scale, tie, isPoint, data, at };
}
