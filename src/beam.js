// A column of light: an open cylinder that fades upward, additive. Shared by
// the street missions (people and stops) and festas (the nearest token).
// Sizes are metres; the mesh is in world units. Callers drive uAlpha and uTime.
import * as THREE from 'three';
import { METRES_PER_UNIT } from './geo.js';

const M = 1 / METRES_PER_UNIT; // world units per metre

export function beam(color, radiusM, heightM) {
  const g = new THREE.CylinderGeometry(radiusM * M, radiusM * M, heightM * M, 28, 1, true);
  g.translate(0, (heightM * M) / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uAlpha: { value: 0.55 } },
    vertexShader: 'varying float vH; void main() { vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uTime; uniform float uAlpha; varying float vH; void main() { float a = pow(1.0 - vH, 1.6) * (0.75 + 0.25 * sin(uTime * 3.0 + vH * 8.0)); gl_FragColor = vec4(uColor * a * uAlpha, 1.0); }',
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}
