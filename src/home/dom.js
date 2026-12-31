import { language } from '../i18n.js';

export const line = (texts) => texts?.[language] ?? texts?.en ?? '';

export function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (typeof content === 'string') node.textContent = content;
  else if (content) node.append(...[content].flat());
  return node;
}

export function button(cls, content, press) {
  const node = el('button', cls, content);
  node.type = 'button';
  node.addEventListener('click', press);
  return node;
}

export function icon(markup) {
  const node = el('span', 'hm-icon');
  node.innerHTML = markup;
  return node;
}
