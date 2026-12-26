import * as THREE from 'three';

const frustum = new THREE.Frustum();
const projection = new THREE.Matrix4();
const matrix = new THREE.Matrix4();
const sphere = new THREE.Sphere();

export function drawInstancesInView(mesh) {
  let matrices = [];
  let shown = '';

  mesh.onBeforeShadow = () => { mesh.count = matrices.length; };
  mesh.onAfterShadow = () => { mesh.count = mesh.userData.inView; };

  function fill(inView) {
    const order = [...matrices.keys()].sort((a, b) => inView[b] - inView[a]);
    order.forEach((from, to) => mesh.setMatrixAt(to, matrices[from]));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData.inView = inView.reduce((n, on) => n + on, 0);
    mesh.count = mesh.userData.inView;
  }

  return {
    get total() { return matrices.length; },
    place(next) {
      matrices = next.map((m) => m.clone());
      shown = '';
      fill(matrices.map(() => 1));
      mesh.computeBoundingSphere();
    },
    cull(camera) {
      if (!matrices.length) return;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const inView = matrices.map((m) => {
        sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix.multiplyMatrices(mesh.matrixWorld, m));
        return frustum.intersectsSphere(sphere) ? 1 : 0;
      });
      const key = inView.join('');
      if (key === shown) return;
      shown = key;
      fill(inView);
    },
  };
}
