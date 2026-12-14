// Route editor, stage 1 (?edit=route): a panel beside the 3D map where a
// tourist office builds a route with no account and no server. The model, the
// validator and the file converters are in route-edit-core.js; this file is
// the DOM. All user text goes in with textContent or .value, never as markup.
//
// The draft saves to localStorage on each change. Export downloads a file in
// the data/routes.json format; import reads such a file back.
import './route-editor.css';
import {
  TEXT_LANGS, LIMITS, newDraft, addStop, removeStop, moveStop, setText, setStopNote, setStopField,
  toFile, previewRoute, checkDrafts, parseImport, loadState, formatErrors, slugify, uniqueId, nearestLandmark,
} from './route-edit-core.js';

const STORE = 'braga-route-editor-v1';
const POINT_RADIUS_M = 150;
const LANG_NAMES = { pt: 'Português', en: 'English', es: 'Español' };

const UI = {
  pt: {
    title: 'Editor de percursos', back: 'Voltar ao mapa', hint: 'Clique num monumento ou num ponto do mapa para juntar uma paragem. O rascunho fica guardado neste navegador.',
    route: 'Percurso', newRoute: 'Novo percurso', deleteRoute: 'Apagar percurso', textLang: 'Idioma do texto',
    name: 'Título', subtitle: 'Subtítulo', description: 'Descrição', color: 'Cor da linha', start: 'Hora de partida',
    stops: 'Paragens', noStops: 'Ainda não há paragens. Clique no mapa ou escolha uma abaixo.',
    stay: 'Minutos', note: 'Texto da paragem', up: 'Subir', down: 'Descer', remove: 'Remover', drag: 'Arrastar para mudar a ordem',
    addLabel: 'Juntar uma paragem', addBtn: 'Juntar', pick: 'Escolha um local',
    preview: 'Ver no mapa', play: 'Pré-visualizar em 3D', stopPlay: 'Parar a pré-visualização',
    export: 'Exportar JSON', import: 'Importar JSON', saved: 'Rascunho guardado.',
    notSaved: 'Não guardado neste navegador. Exporte o ficheiro agora.', routeDeleted: 'Percurso apagado.', undo: 'Anular',
    added: (n, k) => `${n} juntado como paragem ${k}.`, removed: (n) => `${n} removido.`, moved: (n, k, m) => `${n} está na posição ${k} de ${m}.`,
    far: `Nenhum monumento a menos de ${POINT_RADIUS_M} m desse ponto.`, same: 'A paragem anterior já é esse local.',
    exported: (n) => `Exportado: ${n} percurso(s).`, imported: (n) => `Importado: ${n} percurso(s).`,
    problems: 'Não é possível exportar ainda:', notFile: 'Ficheiro recusado:', tooBig: 'O ficheiro é demasiado grande.',
    stopN: (k) => `Paragem ${k}`, filled: (l) => `Texto em ${l}`,
  },
  en: {
    title: 'Route editor', back: 'Back to the map', hint: 'Click a landmark or a point on the map to add a stop. The draft is saved in this browser.',
    route: 'Route', newRoute: 'New route', deleteRoute: 'Delete route', textLang: 'Text language',
    name: 'Title', subtitle: 'Subtitle', description: 'Description', color: 'Line colour', start: 'Start time',
    stops: 'Stops', noStops: 'No stops yet. Click the map or choose one below.',
    stay: 'Minutes', note: 'Stop text', up: 'Move up', down: 'Move down', remove: 'Remove', drag: 'Drag to change the order',
    addLabel: 'Add a stop', addBtn: 'Add', pick: 'Choose a place',
    preview: 'Show on the map', play: 'Preview in 3D', stopPlay: 'Stop the preview',
    export: 'Export JSON', import: 'Import JSON', saved: 'Draft saved.',
    notSaved: 'Not saved in this browser. Export the file now.', routeDeleted: 'Route deleted.', undo: 'Undo',
    added: (n, k) => `${n} added as stop ${k}.`, removed: (n) => `${n} removed.`, moved: (n, k, m) => `${n} is now stop ${k} of ${m}.`,
    far: `No landmark within ${POINT_RADIUS_M} m of that point.`, same: 'The last stop is already that place.',
    exported: (n) => `Exported ${n} route(s).`, imported: (n) => `Imported ${n} route(s).`,
    problems: 'Export is not possible yet:', notFile: 'File rejected:', tooBig: 'The file is too large.',
    stopN: (k) => `Stop ${k}`, filled: (l) => `${l} text`,
  },
};

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

// landmarks: the app's localized landmarks (id, name, lat, lon).
// hooks: { show(route), play(route), stop(), clear() } the 3D scene side, in main.js.
export function installRouteEditor({ landmarks, city, language, bbox, hooks }) {
  const L = UI[language === 'pt' ? 'pt' : 'en'];
  const lmById = new Map(landmarks.map((l) => [l.id, l]));
  const nameOf = (id) => lmById.get(id)?.name || id;
  const ctx = { landmarks: landmarks.map((l) => ({ id: l.id, lat: l.lat, lon: l.lon })), bbox };
  const key = `${STORE}:${city}`;

  // no draft yet, a damaged one, or blocked storage: start with an empty route
  let state = loadState(() => localStorage.getItem(key)) || { routes: [newDraft('new-route')], current: 0 };
  let lang = TEXT_LANGS.includes(language) ? language : 'pt'; // the app has no es: the editor still writes it
  let playing = false;
  let saveTimer = 0;
  let focusAfter = null; // a selector to focus after the next render of the stops

  const draft = () => state.routes[state.current];
  const set = (next) => {
    state.routes[state.current] = next;
  };

  // ---- shell
  const status = h('p', { class: 're-status', role: 'status', 'aria-live': 'polite' });
  const problems = h('div', { class: 're-problems', role: 'alert', hidden: true });
  const stopsEl = h('ol', { class: 're-stops', 'aria-label': L.stops });
  const routeSel = h('select', { id: 're-route', onchange: () => { state.current = +routeSel.value; renderAll(); save(); redraw(); } });
  const nameIn = h('input', { id: 're-name', type: 'text', maxLength: 200, oninput: () => edit(setText(draft(), lang, 'name', nameIn.value), { structure: false }) });
  const subIn = h('input', { id: 're-sub', type: 'text', maxLength: 300, oninput: () => edit(setText(draft(), lang, 'subtitle', subIn.value), { structure: false }) });
  const descIn = h('textarea', { id: 're-desc', rows: 4, maxLength: LIMITS.text, oninput: () => edit(setText(draft(), lang, 'description', descIn.value), { structure: false }) });
  const colorIn = h('input', { id: 're-color', type: 'color', oninput: () => edit({ ...draft(), color: colorIn.value }, { structure: false, redraw: true }) });
  const startIn = h('input', { id: 're-start', type: 'time', onchange: () => { if (startIn.value) edit({ ...draft(), start: startIn.value, derived: null, stops: draft().stops.map((s) => ({ ...s, time: null })) }, { structure: false }); } });
  const addSel = h('select', { id: 're-add' });
  const langBar = h('div', { class: 're-langs', role: 'tablist', 'aria-label': L.textLang });
  const playBtn = h('button', { type: 'button', class: 're-btn re-primary', onclick: () => (playing ? stopPlay() : startPlay()) });
  const importIn = h('input', { type: 'file', accept: '.json,application/json', class: 're-file', id: 're-import', onchange: onImport });

  const field = (id, label, input) => h('div', { class: 're-field' }, h('label', { for: id }, label), input);
  const btn = (label, fn, cls = '') => h('button', { type: 'button', class: `re-btn ${cls}`.trim(), onclick: fn }, label);

  addSel.append(h('option', { value: '' }, L.pick));
  for (const l of [...landmarks].sort((a, b) => a.name.localeCompare(b.name, language))) addSel.append(h('option', { value: l.id }, l.name));

  const panel = h('aside', { class: 're-panel', id: 'route-editor', 'aria-labelledby': 're-title' },
    h('header', { class: 're-head' },
      h('h2', { id: 're-title' }, L.title),
      h('a', { class: 're-btn', href: `${location.pathname}${location.search.replace(/([?&])edit=route&?/, '$1').replace(/[?&]$/, '')}` }, L.back)),
    h('p', { class: 're-hint' }, L.hint),
    h('div', { class: 're-row' }, field('re-route', L.route, routeSel), btn(L.newRoute, newRoute), btn(L.deleteRoute, deleteRoute)),
    langBar,
    field('re-name', L.name, nameIn),
    field('re-sub', L.subtitle, subIn),
    field('re-desc', L.description, descIn),
    h('div', { class: 're-row' }, field('re-color', L.color, colorIn), field('re-start', L.start, startIn)),
    h('h3', {}, L.stops),
    stopsEl,
    h('div', { class: 're-row re-add' }, field('re-add', L.addLabel, addSel), btn(L.addBtn, () => { if (addSel.value) addLandmark(addSel.value); addSel.value = ''; })),
    h('div', { class: 're-row' }, btn(L.preview, () => showStatic(true)), playBtn),
    h('div', { class: 're-row' }, btn(L.export, doExport, 're-primary'), h('label', { class: 're-btn', for: 're-import' }, L.import), importIn),
    problems, status);
  document.body.append(panel);
  document.body.classList.add('is-route-editor');

  // ---- render
  function renderLangs() {
    langBar.replaceChildren(...TEXT_LANGS.map((l) => {
      const d = draft();
      const filled = d.text[l].name || d.text[l].description || d.stops.some((s) => s.note[l]);
      return h('button', {
        type: 'button', role: 'tab', class: 're-tab', id: `re-tab-${l}`, 'aria-selected': String(l === lang), tabIndex: l === lang ? 0 : -1,
        title: filled ? L.filled(LANG_NAMES[l]) : '',
        onclick: () => { lang = l; renderAll(); },
        onkeydown: (e) => {
          const i = TEXT_LANGS.indexOf(l) + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
          if (i === TEXT_LANGS.indexOf(l) || !TEXT_LANGS[i]) return;
          e.preventDefault();
          lang = TEXT_LANGS[i];
          renderAll();
          document.getElementById(`re-tab-${lang}`).focus();
        },
      }, `${l.toUpperCase()}${filled ? ' •' : ''}`);
    }));
  }

  function renderStops() {
    const d = draft();
    if (!d.stops.length) {
      stopsEl.replaceChildren(h('li', { class: 're-empty' }, L.noStops));
      return;
    }
    stopsEl.replaceChildren(...d.stops.map((s, i) => {
      const li = h('li', { class: 're-stop', 'data-i': i });
      const handle = h('span', { class: 're-handle', 'aria-hidden': 'true', title: L.drag, onpointerdown: () => { li.draggable = true; } }, '⠿');
      li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; li.classList.add('is-drag'); });
      li.addEventListener('dragend', () => { li.draggable = false; li.classList.remove('is-drag'); });
      li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('is-over'); });
      li.addEventListener('dragleave', () => li.classList.remove('is-over'));
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        li.classList.remove('is-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (Number.isInteger(from)) reorder(from, i);
      });
      const noteId = `re-note-${i}`;
      const stayId = `re-stay-${i}`;
      li.append(
        h('div', { class: 're-stop-head' }, handle,
          h('strong', {}, `${i + 1}. ${nameOf(s.landmark_id)}`),
          h('span', { class: 're-stop-btns' },
            h('button', { type: 'button', class: 're-icon', 'data-act': 'up', disabled: i === 0, 'aria-label': `${L.up}: ${nameOf(s.landmark_id)}`, onclick: () => reorder(i, i - 1, 'up') }, '↑'),
            h('button', { type: 'button', class: 're-icon', 'data-act': 'down', disabled: i === d.stops.length - 1, 'aria-label': `${L.down}: ${nameOf(s.landmark_id)}`, onclick: () => reorder(i, i + 1, 'down') }, '↓'),
            h('button', { type: 'button', class: 're-icon', 'aria-label': `${L.remove}: ${nameOf(s.landmark_id)}`, onclick: () => remove(i) }, '✕'))),
        h('div', { class: 're-stop-body' },
          h('label', { for: stayId }, L.stay),
          h('input', { id: stayId, type: 'number', min: 1, max: 1439, value: s.stay_min, onchange: (e) => edit(setStopField(draft(), i, { stay_min: e.target.value }), { structure: false }) }),
          h('label', { for: noteId }, `${L.note} (${lang.toUpperCase()})`),
          h('textarea', { id: noteId, rows: 2, maxLength: LIMITS.text, value: s.note[lang], oninput: (e) => edit(setStopNote(draft(), i, lang, e.target.value), { structure: false }) })));
      return li;
    }));
    if (focusAfter) {
      stopsEl.querySelector(focusAfter)?.focus();
      focusAfter = null;
    }
  }

  function renderRoutes() {
    // the label follows the text tab; a route with no title there shows another language's title
    const label = (r) => r.text[lang].name || r.text.pt.name || r.text.en.name || r.text.es.name || r.text.ru.name || r.id;
    routeSel.replaceChildren(...state.routes.map((r, i) => h('option', { value: i, selected: i === state.current }, label(r))));
  }

  function renderFields() {
    const d = draft();
    nameIn.value = d.text[lang].name;
    subIn.value = d.text[lang].subtitle;
    descIn.value = d.text[lang].description;
    colorIn.value = d.color;
    startIn.value = d.start;
    playBtn.textContent = playing ? L.stopPlay : L.play;
  }

  function renderAll() {
    renderRoutes();
    renderLangs();
    renderFields();
    renderStops();
  }

  // ---- state changes
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(state));
        if (!status.querySelector('.re-undo')) status.textContent = L.saved; // keep the Undo button for its 10 s
        panel.dataset.saved = String(Date.now());
      } catch {
        // storage is full or blocked: the draft lives until the page closes
        status.textContent = L.notSaved;
        delete panel.dataset.saved;
      }
    }, 300);
  }

  function edit(next, { structure = true, redraw: again = false } = {}) {
    set(next);
    if (structure) {
      renderStops();
      renderLangs();
    }
    if (!structure && next.text) {
      renderLangs();
      renderRoutes(); // the list label shows the title being typed
    }
    save();
    if (structure || again) redraw();
  }

  // the scene shows the route as the office edits it
  function redraw() {
    if (playing) stopPlay();
    const d = draft();
    if (d.stops.length >= 2) hooks.show(previewRoute(d, lmById, language));
    else hooks.clear();
  }

  function addLandmark(id) {
    const d = draft();
    if (!lmById.has(id)) return;
    if (d.stops.at(-1)?.landmark_id === id) {
      status.textContent = L.same;
      return;
    }
    edit(addStop(d, id));
    status.textContent = L.added(nameOf(id), draft().stops.length);
    focusAfter = `[data-i="${draft().stops.length - 1}"] textarea`;
  }

  function addPoint(lat, lon) {
    const l = nearestLandmark(lat, lon, landmarks, POINT_RADIUS_M);
    if (!l) status.textContent = L.far;
    else addLandmark(l.id);
  }

  function reorder(from, to, via) {
    const next = moveStop(draft(), from, to);
    if (next === draft()) return;
    const want = via ? `[data-i="${to}"] [data-act="${via}"]:not([disabled])` : null;
    focusAfter = want;
    edit(next);
    status.textContent = L.moved(nameOf(next.stops[to].landmark_id), to + 1, next.stops.length); // buttons and drag both say it
    // a button at the end of the list is disabled: fall back to the other one
    if (want && !stopsEl.querySelector(want)) stopsEl.querySelector(`[data-i="${to}"] [data-act]:not([disabled])`)?.focus();
  }

  function remove(i) {
    const name = nameOf(draft().stops[i].landmark_id);
    edit(removeStop(draft(), i));
    status.textContent = L.removed(name);
    (stopsEl.querySelector(`[data-i="${Math.min(i, draft().stops.length - 1)}"] .re-icon`) || addSel).focus();
  }

  function newRoute() {
    const id = uniqueId('new-route', state.routes.map((r) => r.id));
    state.routes.push(newDraft(id));
    state.current = state.routes.length - 1;
    renderAll();
    save();
    redraw();
    nameIn.focus();
  }

  // A deleted route stays in "undoable" for 10 seconds; the status line offers an Undo button.
  let undoTimer = 0;
  function deleteRoute() {
    const index = state.current;
    const [gone] = state.routes.splice(index, 1);
    if (!state.routes.length) state.routes.push(newDraft('new-route'));
    state.current = Math.min(index, state.routes.length - 1);
    renderAll();
    save();
    redraw();
    const undoBtn = h('button', {
      type: 'button',
      class: 're-btn re-undo',
      onclick: () => {
        clearTimeout(undoTimer);
        const only = state.routes.length === 1 ? state.routes[0] : null;
        // the empty route made when the last one went makes room again
        if (only && !only.stops.length && !only.text.pt.name && !only.text.en.name && !only.text.es.name) state.routes = [];
        gone.id = uniqueId(gone.id, state.routes.map((r) => r.id)); // a new route may have taken the id
        state.routes.splice(Math.min(index, state.routes.length), 0, gone);
        state.current = state.routes.indexOf(gone);
        renderAll();
        save();
        redraw();
        status.textContent = '';
      },
    }, L.undo);
    status.replaceChildren(`${L.routeDeleted} `, undoBtn);
    status.scrollIntoView({ block: 'nearest' }); // the status line sits below the buttons: bring the Undo button into view
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { if (status.contains(undoBtn)) status.textContent = ''; }, 10000);
  }

  // ---- preview
  function showStatic(fit) {
    const d = draft();
    if (d.stops.length < 2) return;
    hooks.show(previewRoute(d, lmById, language), { fit });
  }
  function startPlay() {
    const d = draft();
    if (d.stops.length < 2) return;
    playing = true;
    renderFields();
    hooks.play(previewRoute(d, lmById, language), () => { playing = false; renderFields(); });
  }
  function stopPlay() {
    playing = false;
    hooks.stop();
    renderFields();
  }

  // ---- export and import
  function ensureId(d) {
    return d.id === 'new-route' || d.id === 'route' ? { ...d, id: uniqueId(slugify(d.text.pt.name || d.text.en.name || d.text.es.name), state.routes.filter((r) => r !== d).map((r) => r.id)) } : d;
  }

  function doExport() {
    state.routes = state.routes.map(ensureId);
    const errors = checkDrafts(state.routes, ctx);
    if (errors.length) {
      problems.hidden = false;
      problems.replaceChildren(h('strong', {}, L.problems), h('ul', {}, formatErrors(errors).map((m) => h('li', {}, m))));
      problems.querySelector('strong').tabIndex = -1;
      problems.querySelector('strong').focus();
      return;
    }
    problems.hidden = true;
    const file = toFile(state.routes, lmById);
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 1)}\n`], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'routes.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = L.exported(file.routes.length);
    save();
  }

  async function onImport() {
    const f = importIn.files?.[0];
    importIn.value = '';
    if (!f) return;
    if (f.size > LIMITS.fileBytes) return showImportError({ message: L.tooBig, errors: [] });
    let text;
    try {
      text = await f.text();
    } catch {
      return showImportError({ message: L.notFile, errors: [] });
    }
    const r = parseImport(text, ctx);
    if (!r.ok) return showImportError(r);
    problems.hidden = true;
    const taken = state.routes.map((x) => x.id);
    // a draft that is still empty makes room for the file
    if (state.routes.length === 1 && !state.routes[0].stops.length && !state.routes[0].text.pt.name) state.routes = [];
    const base = state.routes.length;
    for (const d of r.routes) {
      d.id = uniqueId(d.id, [...taken, ...state.routes.map((x) => x.id)]);
      state.routes.push(d);
    }
    state.current = base;
    renderAll();
    save();
    redraw();
    status.textContent = [L.imported(r.routes.length), ...r.warnings].join(' ');
  }

  function showImportError(r) {
    problems.hidden = false;
    problems.replaceChildren(h('strong', { tabIndex: -1 }, `${L.notFile} ${r.message}`), r.errors.length ? h('ul', {}, r.errors.map((m) => h('li', {}, m))) : null);
    problems.querySelector('strong').focus();
  }

  renderAll();
  redraw();

  return {
    active: true,
    addLandmark,
    addPoint,
    get state() { return state; },
    get lang() { return lang; },
  };
}
