import * as THREE from 'three';

export function paint(geometry, color, glow = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const tint = new THREE.Color(color);
  for (let i = 0; i < n; i++) tint.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  g.deleteAttribute('uv');
  return g;
}

export function box(w, h, d, x, y, z, color, glow = 0) {
  return paint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, glow);
}
