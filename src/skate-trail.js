import * as THREE from 'three';

const HALF_M = 0.12;
const OVER_M = 0.05;
const COLOR = 0xff9a1f;

export function createSkateTrail(scene, world) {
  const material = new THREE.MeshBasicMaterial({
    color: COLOR, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'skate-trail';
  mesh.visible = false;
  scene.add(mesh);
  let clock = 0;
  return {
    mesh,
    show(points) {
      mesh.geometry.dispose();
      mesh.geometry = new THREE.BufferGeometry();
      mesh.visible = points.length > 2;
      if (!mesh.visible) return;
      const positions = [], colors = [], index = [];
      const [ox, oy, oz] = points[0];
      const origin = world({ x: ox, y: oy, z: oz });
      points.forEach(([x, y, z], i) => {
        const [ax, , az] = points[Math.max(0, i - 1)], [bx, , bz] = points[Math.min(points.length - 1, i + 1)];
        const long = Math.hypot(bx - ax, bz - az) || 1;
        const side = [(-(bz - az) / long) * HALF_M, ((bx - ax) / long) * HALF_M];
        const fade = Math.min(1, i / 8, (points.length - 1 - i) / 8);
        for (const way of [-1, 1]) {
          positions.push(...world({ x: x + side[0] * way, y: y + OVER_M, z: z + side[1] * way }).sub(origin).toArray());
          colors.push(1, 1, 1, fade);
        }
        if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      mesh.position.copy(origin);
      mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
      mesh.geometry.setIndex(index);
    },
    update(dt) {
      clock += dt;
      material.opacity = 0.76 + Math.sin(clock * 2.2) * 0.18;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
