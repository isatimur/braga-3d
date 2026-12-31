import * as THREE from 'three';

const BUILT = ['geometry', 'glass', 'pieces', 'markers', 'groups', 'localBox'];
const KIND = '$three';

function walker(convert) {
  const seen = new Map();
  const walk = (value) => {
    if (value === null || typeof value !== 'object' || ArrayBuffer.isView(value)) return value;
    if (seen.has(value)) return seen.get(value);
    const keep = (out) => {
      seen.set(value, out);
      return out;
    };
    const special = convert(value, walk, keep);
    if (special) return special;
    if (Array.isArray(value)) {
      const out = keep([]);
      for (const item of value) out.push(walk(item));
      return out;
    }
    const out = keep({});
    for (const [key, item] of Object.entries(value)) if (typeof item !== 'function') out[key] = walk(item);
    return out;
  };
  return walk;
}

const packAttribute = ({ array, itemSize, normalized }) => ({ array, itemSize, normalized });
const unpackAttribute = ({ array, itemSize, normalized }) => new THREE.BufferAttribute(array, itemSize, normalized);
const mapValues = (object, change) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, change(value)]));

export function packBuilt(fit) {
  const buffers = new Set();
  const own = (attribute) => {
    if (!attribute.isBufferAttribute) throw new Error('a landmark model holds an attribute that cannot travel');
    buffers.add(attribute.array.buffer);
    return packAttribute(attribute);
  };
  const walk = walker((value, inner, keep) => {
    if (value.isBufferGeometry) {
      const out = keep({ [KIND]: 'geometry' });
      return Object.assign(out, {
        attributes: mapValues(value.attributes, own),
        index: value.index ? own(value.index) : null,
        groups: value.groups,
        boundingBox: inner(value.boundingBox),
        boundingSphere: inner(value.boundingSphere),
        userData: inner(value.userData),
      });
    }
    if (value.isBox3) return keep({ [KIND]: 'box', min: value.min.toArray(), max: value.max.toArray() });
    if (value.isSphere) return keep({ [KIND]: 'sphere', center: value.center.toArray(), radius: value.radius });
    if (value.isMatrix4) return keep({ [KIND]: 'matrix', elements: value.toArray() });
    if (value.isVector3) return keep({ [KIND]: 'vector', at: value.toArray() });
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) throw new Error(`a landmark model holds a ${value.constructor?.name} that cannot travel`);
    return null;
  });
  const built = walk(Object.fromEntries(BUILT.map((key) => [key, fit[key]])));
  return { built, buffers: [...buffers] };
}

const REVIVE = {
  box: ({ min, max }) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)),
  sphere: ({ center, radius }) => new THREE.Sphere(new THREE.Vector3(...center), radius),
  matrix: ({ elements }) => new THREE.Matrix4().fromArray(elements),
  vector: ({ at }) => new THREE.Vector3(...at),
};

function unpackBuilt(built) {
  return walker((value, inner, keep) => {
    const kind = value[KIND];
    if (kind === 'geometry') {
      const geometry = keep(new THREE.BufferGeometry());
      for (const [name, attribute] of Object.entries(value.attributes)) geometry.setAttribute(name, unpackAttribute(attribute));
      if (value.index) geometry.setIndex(unpackAttribute(value.index));
      for (const { start, count, materialIndex } of value.groups) geometry.addGroup(start, count, materialIndex);
      geometry.boundingBox = inner(value.boundingBox);
      geometry.boundingSphere = inner(value.boundingSphere);
      geometry.userData = inner(value.userData);
      return geometry;
    }
    return kind ? keep(REVIVE[kind](value)) : null;
  })(built);
}

export function completeFit(lite, built) {
  const { lite: _, ...fit } = lite;
  return Object.assign(fit, unpackBuilt(built));
}
