// Builds the stone texture pixels off the main thread (textures.js
// warmStoneTextures). One message in ({ size }), one out, buffers transferred.
import { stoneData } from './stone-data.js';

self.onmessage = (ev) => {
  const d = stoneData(ev.data.size);
  self.postMessage(d, [d.detail.buffer, d.tone.buffer, d.normal.buffer]);
};
