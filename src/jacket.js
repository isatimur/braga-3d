import * as THREE from 'three';

export const JACKETS = [0x2f8fe0, 0xe0485a, 0x35a869, 0x8f5bd6, 0xe8ecef, 0xe06fb0];

export function recolourJacket(root, hex) {
  const jacket = { value: new THREE.Color(hex) };
  root.traverse((o) => {
    for (const m of [].concat(o.material || [])) {
      if (!m.map) continue;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uJacket = jacket;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uJacket;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            float jacketMask = smoothstep(3.0, 6.0, diffuseColor.g / max(diffuseColor.b, 0.004)) * smoothstep(0.02, 0.08, diffuseColor.g);
            diffuseColor.rgb = mix(diffuseColor.rgb, uJacket * dot(diffuseColor.rgb, vec3(0.8, 1.4, 0.2)), jacketMask);`);
      };
      m.customProgramCacheKey = () => 'jacket';
      m.needsUpdate = true;
    }
  });
}
