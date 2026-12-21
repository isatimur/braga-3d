export const SHAPES = ['ball', 'star', 'bell', 'heart', 'gift', 'stocking'];
export const STRING_TOP = { ball: 0.01, star: 0.03, bell: 0.08, heart: 0.24, gift: 0.08, stocking: 0.06 };
export const BALLS = ['#b3263a', '#1f5fa8', '#1d7a4a', '#c9962e', '#6b3fa0', '#e8eef7'];
export const INKS = ['#ffffff', '#ffd36b', '#ff6b8b', '#7fd3ff', '#3ddc84', '#1a1a1a'];
export const SIZES = [9, 20];

function rounded(g, x, y, w, h, r) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function shapePath(g, shape, s, x = 0, y = 0) {
  const k = s / 100;
  const P = (px, py) => [x + px * k, y + py * k];
  g.beginPath();
  switch (shape) {
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 ? 24 : 49) * k, a = -Math.PI / 2 + i * Math.PI / 5;
        g.lineTo(x + 50 * k + Math.cos(a) * r, y + 54 * k + Math.sin(a) * r);
      }
      g.closePath();
      break;
    }
    case 'heart': {
      g.moveTo(...P(50, 93));
      g.bezierCurveTo(...P(10, 66), ...P(1, 42), ...P(11, 22));
      g.bezierCurveTo(...P(22, 4), ...P(45, 6), ...P(50, 25));
      g.bezierCurveTo(...P(55, 6), ...P(78, 4), ...P(89, 22));
      g.bezierCurveTo(...P(99, 42), ...P(90, 66), ...P(50, 93));
      g.closePath();
      break;
    }
    case 'bell': {
      g.moveTo(...P(50, 7));
      g.bezierCurveTo(...P(74, 7), ...P(80, 30), ...P(80, 52));
      g.bezierCurveTo(...P(80, 68), ...P(86, 76), ...P(95, 81));
      g.lineTo(...P(95, 87));
      g.lineTo(...P(5, 87));
      g.lineTo(...P(5, 81));
      g.bezierCurveTo(...P(14, 76), ...P(20, 68), ...P(20, 52));
      g.bezierCurveTo(...P(20, 30), ...P(26, 7), ...P(50, 7));
      g.closePath();
      g.moveTo(...P(56, 93));
      g.arc(x + 50 * k, y + 93 * k, 6 * k, 0, Math.PI * 2);
      break;
    }
    case 'gift': {
      rounded(g, x + 9 * k, y + 25 * k, 82 * k, 70 * k, 6 * k);
      g.moveTo(...P(50, 15));
      g.ellipse(x + 38 * k, y + 15 * k, 12 * k, 8 * k, 0, 0, Math.PI * 2);
      g.moveTo(...P(74, 15));
      g.ellipse(x + 62 * k, y + 15 * k, 12 * k, 8 * k, 0, 0, Math.PI * 2);
      break;
    }
    case 'stocking': {
      g.moveTo(...P(28, 5));
      g.lineTo(...P(66, 5));
      g.lineTo(...P(66, 56));
      g.bezierCurveTo(...P(66, 68), ...P(76, 71), ...P(86, 73));
      g.bezierCurveTo(...P(99, 76), ...P(99, 95), ...P(84, 95));
      g.lineTo(...P(44, 95));
      g.bezierCurveTo(...P(24, 95), ...P(20, 80), ...P(28, 66));
      g.closePath();
      break;
    }
    default:
      g.arc(x + 50 * k, y + 50 * k, 49.5 * k, 0, Math.PI * 2);
  }
}

export function shapeBase(g, shape, s, color) {
  const k = s / 100;
  g.fillStyle = color;
  g.fillRect(0, 0, s, s);
  const shade = g.createRadialGradient(s * 0.35, s * 0.3, s * 0.05, s * 0.5, s * 0.5, s * 0.62);
  shade.addColorStop(0, 'rgba(255,255,255,0.28)');
  shade.addColorStop(0.55, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = shade;
  g.fillRect(0, 0, s, s);
  if (shape === 'gift') {
    g.fillStyle = 'rgba(255,214,110,0.9)';
    g.fillRect(45 * k, 25 * k, 10 * k, 70 * k);
    g.fillRect(9 * k, 52 * k, 82 * k, 10 * k);
  } else if (shape === 'stocking') {
    g.fillStyle = 'rgba(246,249,255,0.96)';
    g.fillRect(0, 0, s, 21 * k);
  } else if (shape === 'bell') {
    g.fillStyle = 'rgba(255,224,138,0.85)';
    g.fillRect(0, 80 * k, s, 8 * k);
  }
}

export function shapeGloss(g, shape, s) {
  const k = s / 100;
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  if (shape === 'ball') g.ellipse(34 * k, 24 * k, 16 * k, 8 * k, -0.6, 0, 7);
  else if (shape === 'bell') g.ellipse(36 * k, 30 * k, 6 * k, 14 * k, 0.25, 0, 7);
  else if (shape === 'heart') g.ellipse(28 * k, 28 * k, 9 * k, 5 * k, -0.7, 0, 7);
  else if (shape === 'star') g.ellipse(44 * k, 36 * k, 7 * k, 4 * k, -0.6, 0, 7);
  g.fill();
}

export function paintOrnament(g, size, { shape, ball, strokes, scale }) {
  g.clearRect(0, 0, size, size);
  g.save();
  shapePath(g, shape, size);
  g.clip();
  shapeBase(g, shape, size, ball);
  paintStrokes(g, strokes, scale);
  shapeGloss(g, shape, size);
  g.restore();
}

export function paintStrokes(g, strokes, k) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of strokes) {
    g.strokeStyle = s.c;
    g.fillStyle = s.c;
    g.lineWidth = s.w * k;
    const p = s.pts;
    if (p.length === 1) {
      g.beginPath();
      g.arc(p[0][0] * k, p[0][1] * k, (s.w * k) / 2, 0, 7);
      g.fill();
      continue;
    }
    g.beginPath();
    g.moveTo(p[0][0] * k, p[0][1] * k);
    for (let i = 1; i < p.length - 1; i++) {
      const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
      g.quadraticCurveTo(p[i][0] * k, p[i][1] * k, mx * k, my * k);
    }
    const last = p[p.length - 1];
    g.lineTo(last[0] * k, last[1] * k);
    g.stroke();
  }
}
