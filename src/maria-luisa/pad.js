import { createPadReader, isPadBusy, padMarks } from '../gamepad.js';
import { createStickSteps } from '../pad-panel.js';

const TURN_RAD_S = 1.8;
const TILT_RAD_S = 0.6;
const OUTSIDE = {
  pt: (m) => `${m.jump} entrar · ${m.off} voltar`,
  en: (m) => `${m.jump} go in · ${m.off} back`,
  ru: (m) => `${m.jump} войти · ${m.off} назад`,
};
const INSIDE = {
  pt: (m) => `◂ ▸ lugares · manípulo direito: olhar · ${m.view} 360° · ${m.off} sair`,
  en: (m) => `◂ ▸ seats · right stick: look · ${m.view} 360° · ${m.off} exit`,
  ru: (m) => `◂ ▸ места · правый стик: смотреть · ${m.view} 360° · ${m.off} выйти`,
};
const STEPS = { left: -1, right: 1 };

export function createCafePad({ hint, language, inside, busy, next, enter, outside, leave, spin, look, reader = createPadReader() }) {
  const steps = createStickSteps();
  const hide = () => { hint.hidden = true; };
  window.addEventListener('pointerdown', hide, true);
  window.addEventListener('keydown', hide, true);

  function press(name) {
    if (STEPS[name] && inside()) next(STEPS[name]);
    else if (name === 'cross' && !inside()) enter();
    else if (name === 'triangle' && inside()) spin();
    else if (name === 'circle') (inside() ? outside : leave)();
  }

  return {
    update(dt) {
      const now = reader.read();
      if (!now || now.lost) {
        if (now) hide();
        return;
      }
      if (isPadBusy(now)) hint.hidden = false;
      const line = (inside() ? INSIDE : OUTSIDE)[language](padMarks(now.playstation));
      if (hint.textContent !== line) hint.textContent = line;
      for (const name of now.pressed) press(name);
      const step = steps(now.move, dt);
      if (step && !busy()) press(step);
      if (inside() && !busy() && (now.look.x || now.look.y)) look(now.look.x * TURN_RAD_S * dt, now.look.y * TILT_RAD_S * dt);
    },
  };
}
