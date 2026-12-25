import { t, language } from './i18n.js';
import { sendReport } from './one-tree-core.js';
import './one-tree.css';

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function openReportDialog({ origin, ornaments, toast, closed = false }) {
  return new Promise((resolve) => {
    let chosen = null;
    let result = null;
    const dialog = el('dialog', 'ot-pad');
    dialog.lang = language === 'pt' ? 'pt-PT' : language;
    dialog.setAttribute('aria-labelledby', 'ot-report-title');
    const title = el('h2', 'ot-title', t('Сообщить о плохой игрушке'));
    title.id = 'ot-report-title';
    const note = el('p', 'ot-note', t('Выберите игрушку. Она исчезнет с вашей ёлки, а после нескольких жалоб — у всех.'));

    const cancel = el('button', 'ot-cancel', t('Отмена'));
    cancel.type = 'button';
    cancel.addEventListener('click', () => dialog.close());
    const send = el('button', 'ot-hang', t('Отправить жалобу'));
    send.type = 'button';
    send.disabled = true;

    const status = el('p', 'ot-note');
    status.setAttribute('role', 'status');
    const setSending = (sending) => {
      for (const button of [cancel, send, ...grid.children]) button.disabled = sending;
    };

    const grid = el('div', 'ot-report-grid');
    for (const { id, name, src } of ornaments) {
      const pick = el('button', 'ot-report-pick');
      pick.type = 'button';
      pick.setAttribute('aria-pressed', 'false');
      const image = el('img', 'ot-report-image');
      image.src = src;
      image.alt = '';
      pick.append(image, el('span', 'ot-report-name', name || t('Кто-то')));
      pick.addEventListener('click', () => {
        chosen = id;
        for (const other of grid.children) other.setAttribute('aria-pressed', String(other === pick));
        send.disabled = false;
      });
      grid.append(pick);
    }

    send.addEventListener('click', async () => {
      setSending(true);
      status.textContent = '';
      try {
        await sendReport(origin, chosen);
        result = chosen;
        toast(t('Спасибо, жалоба отправлена'), 4000);
        dialog.close();
      } catch {
        status.textContent = t('Не удалось отправить жалобу');
        setSending(false);
        send.focus();
      }
    });
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    dialog.addEventListener('cancel', (event) => { if (cancel.disabled) event.preventDefault(); });
    dialog.addEventListener('keydown', (event) => event.stopPropagation());

    const actions = el('div', 'ot-actions');
    actions.append(cancel, send);
    dialog.append(title);
    if (closed) dialog.append(el('p', 'ot-note', t('Ёлка закрыта до следующего Рождества')));
    dialog.append(note, grid, status, actions);
    document.body.append(dialog);
    dialog.showModal();
  });
}
