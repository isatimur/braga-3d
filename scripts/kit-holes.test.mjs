// A landmark solid round a courtyard (kit.prism / kit.extrude with holes):
// the court walls face into the court, whichever way the outline and the
// holes wind. three.js ExtrudeGeometry left them facing into the solid when
// the outline came clockwise in shape space (the Congregados convent, the
// São Marcos hospital, Tibães, ...): culled from the court, only the window
// frames stood in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as kit from '../src/models/kit.js';

const { Kit } = kit;

// court: x -5..5, z -5..5 inside a 30 x 30 m block; every wall triangle
// (normal y ~ 0) whose centre lies on the court's edge must face inward
function courtFacing(geo) {
  const P = geo.attributes.position;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  let inward = 0;
  let outward = 0;
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i);
    b.fromBufferAttribute(P, i + 1);
    c.fromBufferAttribute(P, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    if (Math.abs(n.y) > 0.5) continue;
    const cx = (a.x + b.x + c.x) / 3;
    const cz = (a.z + b.z + c.z) / 3;
    if (Math.max(Math.abs(cx), Math.abs(cz)) > 5.01) continue; // an outer wall
    // into the court: toward its centre
    if (n.x * -cx + n.z * -cz > 0) inward++;
    else outward++;
  }
  return { inward, outward };
}

const sq = (h, ccw) => {
  const p = [[-h, -h], [h, -h], [h, h], [-h, h]];
  return ccw ? p : p.reverse();
};

for (const outerCcw of [true, false]) {
  for (const holeCcw of [true, false]) {
    test(`prism: outline ${outerCcw ? 'ccw' : 'cw'}, court ${holeCcw ? 'ccw' : 'cw'}: the court walls face the court`, () => {
      const k = new Kit(1);
      k.prism(sq(15, outerCcw), 0, 12, 'plaster', { holes: [sq(5, holeCcw)] });
      const { inward, outward } = courtFacing(k.parts[0]);
      assert.ok(inward >= 8, `court wall triangles facing in: ${inward}`);
      assert.equal(outward, 0, 'court wall triangles facing into the solid');
    });
  }
}

test('extrude: a clockwise shape with a clockwise hole gets the hole turned', () => {
  const s = new THREE.Shape(sq(15, false).map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path(sq(5, false).map(([x, y]) => new THREE.Vector2(x, y))));
  const f = kit.solidShape(s);
  const { shape, holes } = f.extractPoints(8);
  assert.ok(THREE.ShapeUtils.isClockWise(shape));
  assert.ok(!THREE.ShapeUtils.isClockWise(holes[0]));
  // a shape three.js handles already comes back as it was
  const ok = new THREE.Shape(sq(15, true).map(([x, y]) => new THREE.Vector2(x, y)));
  ok.holes.push(new THREE.Path(sq(5, true).map(([x, y]) => new THREE.Vector2(x, y))));
  assert.equal(kit.solidShape(ok), ok);
});
