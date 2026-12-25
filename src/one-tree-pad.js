import { t, language } from './i18n.js';
import { SHAPES, BALLS, INKS, SIZES, shapePath, shapeBase, paintOrnament } from './one-tree-shapes.js';
import './one-tree.css';

const PAD_PX = 512;
const EXPORT_PX = 256;
const NAME_MAX = 24;
const MIN_STROKES = 2;

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

function button(className, label, onClick) {
  const b = el('button', className);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.addEventListener('click', onClick);
  return b;
}

function shapeIcon(shape, color) {
  const c = el('canvas', 'ot-shape-icon');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.save();
  shapePath(g, shape, 64);
  g.clip();
  shapeBase(g, shape, 64, color);
  g.restore();
  return c;
}

const SHAPE_NAMES = { ball: 'Шар', star: 'Звезда', bell: 'Колокольчик', heart: 'Сердце', gift: 'Подарок', stocking: 'Носок' };

export function exportOrnament(state) {
  const c = document.createElement('canvas');
  c.width = c.height = EXPORT_PX;
  paintOrnament(c.getContext('2d'), EXPORT_PX, { ...state, scale: EXPORT_PX / PAD_PX });
  let img = c.toDataURL('image/webp', 0.82);
  if (!img.startsWith('data:image/webp')) img = c.toDataURL('image/png');
  return img;
}

const ERRORS = {
  slow_down: 'Слишком много игрушек, попробуйте позже',
  frozen: 'Ёлка закрыта до следующего Рождества',
  paused: 'Слишком много игрушек, попробуйте позже',
  too_simple: 'Нарисуйте ещё немного',
};

export function openOrnamentPad({ origin, room, toast }) {
  return new Promise((resolve) => {
    const state = { shape: 'ball', ball: BALLS[0], ink: INKS[0], size: SIZES[0], strokes: [] };
    let current = null;
    let sending = false;

    const dialog = el('dialog', 'ot-pad');
    dialog.lang = language === 'pt' ? 'pt-PT' : language;
    dialog.setAttribute('aria-labelledby', 'ot-pad-title');
    const title = el('h2', 'ot-title', t('Нарисуйте игрушку для ёлки Браги'));
    title.id = 'ot-pad-title';
    const canvas = el('canvas', 'ot-canvas');
    canvas.width = canvas.height = PAD_PX;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t('Холст для рисования'));
    const g = canvas.getContext('2d');

    const render = () => paintOrnament(g, PAD_PX, { ...state, scale: 1 });

    const shapes = el('div', 'ot-row');
    shapes.setAttribute('role', 'group');
    shapes.setAttribute('aria-label', t('Форма'));
    const balls = el('div', 'ot-row');
    balls.setAttribute('role', 'group');
    balls.setAttribute('aria-label', t('Цвет игрушки'));
    const inks = el('div', 'ot-row');
    inks.setAttribute('role', 'group');
    inks.setAttribute('aria-label', t('Кисть'));

    const pressed = (row, b) => {
      for (const x of row.querySelectorAll('button[aria-pressed]')) x.setAttribute('aria-pressed', String(x === b));
    };
    const refreshShapeIcons = () => {
      for (const b of shapes.querySelectorAll('button')) b.replaceChildren(shapeIcon(b.dataset.shape, state.ball));
    };

    for (const shape of SHAPES) {
      const b = button('ot-chip', t(SHAPE_NAMES[shape]), () => { state.shape = shape; pressed(shapes, b); render(); });
      b.dataset.shape = shape;
      b.setAttribute('aria-pressed', String(shape === state.shape));
      shapes.append(b);
    }
    refreshShapeIcons();
    for (const color of BALLS) {
      const b = button('ot-swatch', color, () => { state.ball = color; pressed(balls, b); refreshShapeIcons(); render(); });
      b.style.setProperty('--swatch', color);
      b.setAttribute('aria-pressed', String(color === state.ball));
      balls.append(b);
    }
    for (const color of INKS) {
      const b = button('ot-swatch ot-ink', color, () => { state.ink = color; pressed(inks, b); });
      b.style.setProperty('--swatch', color);
      b.setAttribute('aria-pressed', String(color === state.ink));
      inks.append(b);
    }
    const sizeBtn = button('ot-tool', t('Толщина кисти'), () => {
      state.size = state.size === SIZES[0] ? SIZES[1] : SIZES[0];
      sizeBtn.dataset.size = state.size === SIZES[0] ? 'thin' : 'thick';
    });
    sizeBtn.dataset.size = 'thin';
    sizeBtn.append(el('span', 'ot-dot'));
    inks.append(sizeBtn);

    const tools = el('div', 'ot-tools');
    const undo = el('button', 'ot-text-btn', t('Отменить штрих'));
    undo.type = 'button';
    const clear = el('button', 'ot-text-btn', t('Стереть всё'));
    clear.type = 'button';
    tools.append(undo, clear);

    const name = el('input', 'ot-name');
    name.type = 'text';
    name.maxLength = NAME_MAX;
    name.autocomplete = 'nickname';
    name.placeholder = t('Ваше имя (необязательно)');
    name.setAttribute('aria-label', t('Ваше имя (необязательно)'));

    const note = el('p', 'ot-note', t('Кнопка «Повесить на ёлку» отправит рисунок и имя в OpenAI на автоматическую проверку. Нажимая её, вы соглашаетесь. После проверки рисунок, имя и страна видны всем, здесь и на xmas-tree.online/r/braga'));
    const actions = el('div', 'ot-actions');
    const cancel = el('button', 'ot-cancel', t('Отмена'));
    cancel.type = 'button';
    const hang = el('button', 'ot-hang', t('Повесить на ёлку'));
    hang.type = 'button';
    actions.append(cancel, hang);

    const canHang = () => { hang.disabled = sending || state.strokes.length < MIN_STROKES; };
    undo.addEventListener('click', () => { state.strokes.pop(); render(); canHang(); });
    clear.addEventListener('click', () => { state.strokes = []; render(); canHang(); });

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * PAD_PX, ((e.clientY - r.top) / r.height) * PAD_PX];
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      current = { c: state.ink, w: state.size, pts: [pos(e)] };
      state.strokes.push(current);
      render();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!current) return;
      e.preventDefault();
      for (const ce of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) current.pts.push(pos(ce));
      render();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(ev, () => { if (current) { current = null; canHang(); } });
    }

    let result = null;
    const finish = () => { dialog.close(); };
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    cancel.addEventListener('click', finish);
    const report = el('button', 'ot-text-btn ot-report', t('Сообщить о плохой игрушке'));
    report.type = 'button';
    report.addEventListener('click', () => { result = { report: true }; finish(); });
    dialog.addEventListener('keydown', (e) => e.stopPropagation());

    hang.addEventListener('click', async () => {
      if (hang.disabled) return;
      sending = true;
      report.disabled = true;
      canHang();
      hang.textContent = t('Отправляем…');
      try {
        const res = await fetch(`${origin}/api/draw`, {
          method: 'POST',
          credentials: 'omit',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ room, kind: 'ornament', shape: state.shape, ball: state.ball, img: exportOrnament(state), strokes: state.strokes.length, name: name.value.trim().slice(0, NAME_MAX) }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.id) {
          result = { id: body.id, token: body.token };
          finish();
          return;
        }
        toast(t(ERRORS[body.error] ?? 'Не удалось отправить игрушку'), 4500);
      } catch {
        toast(t('Не удалось отправить игрушку'), 4500);
      }
      sending = false;
      report.disabled = false;
      hang.textContent = t('Повесить на ёлку');
      canHang();
    });

    dialog.append(title, canvas, shapes, balls, inks, tools, name, note, actions, report);
    document.body.append(dialog);
    render();
    canHang();
    dialog.showModal();
  });
}
