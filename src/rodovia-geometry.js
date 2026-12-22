const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(...v);
  return l > 1e-9 ? v.map((n) => n / l) : [0, 1, 0];
};
const mixPoint = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function randomFrom(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return (s & 0xffffff) / 0xffffff;
  };
  next.between = (low, high) => low + (high - low) * next();
  next.direction = () => {
    const y = next.between(-1, 1), a = next.between(0, Math.PI * 2), r = Math.sqrt(1 - y * y);
    return [r * Math.cos(a), y, r * Math.sin(a)];
  };
  return next;
}

export function createBuilder() {
  const positions = [], normals = [], colors = [], uvs = [], indices = [];
  const b = {
    positions,
    normals,
    colors,
    uvs,
    indices,
    get count() {
      return positions.length / 3;
    },
    vertex(p, n, c, uv = [0, 0]) {
      positions.push(p[0], p[1], p[2]);
      normals.push(n[0], n[1], n[2]);
      colors.push(c[0], c[1], c[2]);
      uvs.push(uv[0], uv[1]);
      return positions.length / 3 - 1;
    },
    quad(corners, normal, color, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const first = b.count;
      corners.forEach((p, i) => b.vertex(p, normal, color, uv[i]));
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    },
    flatQuad(corners, color, uv) {
      b.quad(corners, unit(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]))), color, uv);
    },
    limb(from, to, r0, r1, sides, color) {
      const axis = unit(sub(to, from));
      const side = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const other = cross(axis, side);
      const first = b.count;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const out = [0, 1, 2].map((k) => side[k] * Math.cos(a) + other[k] * Math.sin(a));
        b.vertex([0, 1, 2].map((k) => from[k] + out[k] * r0), out, color, [i / sides, 0]);
        b.vertex([0, 1, 2].map((k) => to[k] + out[k] * r1), out, color, [i / sides, 1]);
      }
      for (let i = 0; i < sides; i++) {
        const a = first + i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    },
    cuboid(centre, half, yaw, color) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const turn = (v) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
      const faces = [
        [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
        [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
      ];
      for (const [n, u, v] of faces) {
        const corner = (p, q) => {
          const local = turn([0, 1, 2].map((k) => (n[k] + u[k] * p + v[k] * q) * half[k]));
          return [0, 1, 2].map((k) => centre[k] + local[k]);
        };
        b.quad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], turn(n), color);
      }
    },
    append(part, { x = 0, y = 0, z = 0, yaw = 0, sx = 1, sy = 1, sz = 1 } = {}) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const first = b.count;
      for (let i = 0; i < part.positions.length; i += 3) {
        const px = part.positions[i] * sx, py = part.positions[i + 1] * sy, pz = part.positions[i + 2] * sz;
        const n = unit([part.normals[i] / sx, part.normals[i + 1] / sy, part.normals[i + 2] / sz]);
        b.vertex(
          [x + px * c + pz * s, y + py, z - px * s + pz * c],
          [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c],
          [part.colors[i], part.colors[i + 1], part.colors[i + 2]],
        );
      }
      for (const i of part.indices) indices.push(first + i);
    },
  };
  return b;
}

const STEEL = [0.018, 0.02, 0.021];
const POST_GAP_M = 5;
const LINK_M = 0.55;

export function fencePanels(b, runs) {
  for (const [ax, az, bx, bz, height] of runs) {
    const length = Math.hypot(bx - ax, bz - az);
    b.flatQuad([[ax, 0, az], [bx, 0, bz], [bx, height, bz], [ax, height, az]], [1, 1, 1], [[0, 0], [length / LINK_M, 0], [length / LINK_M, height / LINK_M], [0, height / LINK_M]]);
  }
}

export function fencePosts(b, runs, sides = 5) {
  for (const [ax, az, bx, bz, height] of runs) {
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / POST_GAP_M));
    for (let i = 0; i <= bays; i++) {
      const p = mixPoint([ax, 0, az], [bx, 0, bz], i / bays);
      b.limb(p, [p[0], height + 0.1, p[2]], 0.045, 0.045, sides, STEEL);
    }
    for (const y of [0.08, height]) b.limb([ax, y, az], [bx, y, bz], 0.022, 0.022, 4, STEEL);
  }
}

export function plankFence(b, planks) {
  const random = randomFrom(4242);
  for (const [x, z, angle] of planks) {
    const height = random.between(1.25, 1.75), tone = random.between(0.75, 1.15);
    b.cuboid([x, height / 2 - 0.05, z], [0.035, height / 2, 0.085], -angle, [0.36 * tone, 0.125 * tone, 0.045 * tone]);
  }
}

export function quayWall(b, line) {
  const profile = [[-0.5, 0.02], [-0.45, 0.14], [0.1, 0.14], [1.75, -2.5]];
  const towardWater = (i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const side = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    return side[1] < 0 ? [-side[0], -side[1]] : side;
  };
  let travelled = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const length = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    let climbed = 0;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [a, ya] = profile[k], [c, yc] = profile[k + 1];
      const at = (n, offset, y) => {
        const t = towardWater(n);
        return [line[n][0] + t[0] * offset, y, line[n][1] + t[1] * offset];
      };
      const height = Math.hypot(c - a, yc - ya);
      const corners = [at(i, a, ya), at(i, c, yc), at(i + 1, c, yc), at(i + 1, a, ya)];
      const uv = [[travelled, climbed], [travelled, climbed + height], [travelled + length, climbed + height], [travelled + length, climbed]];
      const up = cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]))[1] > 0;
      b.flatQuad(up ? corners : [...corners].reverse(), [0.25, 0.225, 0.185], up ? uv : [...uv].reverse());
      climbed += height;
    }
    travelled += length;
  }
}
