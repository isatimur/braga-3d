import { createProjection } from './geo.js';
import { fitLandmark, setDims } from './fit.js';
import { packBuilt } from './fit-codec.js';
import { dropZeroAreaTriangles } from './zero-area.js';

let landmarks;
let context;

function setUp({ dims, origin, bbox, terrain, footprints, landmarks: places }) {
  setDims(dims);
  const { project, terrain: ground } = createProjection(origin, bbox, places, terrain);
  landmarks = places;
  context = { project, rawAt: ground.rawAt, heightAt: ground.heightAtNoPads, footprints };
}

self.onmessage = ({ data }) => {
  if (data.setUp) return setUp(data.setUp);
  try {
    const fit = fitLandmark(landmarks[data.index], context);
    for (const { geometry } of [fit, ...fit.pieces]) dropZeroAreaTriangles(geometry);
    const { built, buffers } = packBuilt(fit);
    self.postMessage({ index: data.index, built }, buffers);
  } catch (error) {
    self.postMessage({ index: data.index, error: String(error) });
  }
  return undefined;
};
