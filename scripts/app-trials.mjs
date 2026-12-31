import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const STUB = resolve(ROOT, 'src/trials-off.js');
const STYLES = /[^{}]*(?:\.social-|is-kiosk|\.kiosk-)[^{}]*\{[^{}]*\}/g;
const KIOSK_PULSE = /@keyframes kiosk-pulse \{[^{}]*\{[^{}]*\}[^{}]*\}/g;
const CITY_TABLE = ['city', 'live', 'city_empty', 'join', 'join_how', 'joined', 'full', 'known_as', 'leave', 'left', 'city_place', 'passed'];

export const TRIAL_MODULES = ['social.js', 'report.js', 'guide.js', 'route-editor.js', 'kiosk.js', 'rodovia-live.js', 'scores-live.js', 'corrida/corrida.js', 'corrida/free.js', 'locales/ui-trial.js'];

export const WEBSITE_ONLY_IMPORTS = { 'liveair.js': 'life.js' };

export const withoutTrialStyles = (css) => css.replace(KIOSK_PULSE, '').replace(STYLES, '');

export function withoutTrialGameTexts({ live, ...doc }) {
  const boards = Object.fromEntries(Object.entries(doc.boards).filter(([key]) => !CITY_TABLE.includes(key)));
  return { ...doc, boards };
}

export function trialGameTexts({ live, boards }) {
  return [live, ...CITY_TABLE.map((key) => boards[key])].flatMap(function texts(value) {
    return typeof value === 'string' ? [value] : Object.values(value).flatMap(texts);
  });
}

function rewrite(file, change) {
  writeFileSync(file, `${JSON.stringify(change(JSON.parse(readFileSync(file, 'utf8'))))}\n`);
}

export function dropTrialData(outDir) {
  rmSync(resolve(outDir, 'corrida'), { recursive: true, force: true });
  const cities = resolve(outDir, 'cities');
  for (const name of readdirSync(cities)) rewrite(resolve(cities, name), ({ social, ...city }) => city);
  const games = resolve(outDir, 'data/rodovia.json');
  if (existsSync(games)) rewrite(games, withoutTrialGameTexts);
}

export function withoutTrials() {
  const source = (name) => resolve(ROOT, 'src', name);
  const onlyFrom = new Map(Object.entries(WEBSITE_ONLY_IMPORTS).map(([name, importer]) => [source(name), source(importer)]));
  const modules = [...TRIAL_MODULES.map(source), ...onlyFrom.keys()];
  const replaced = new Set();
  return {
    name: 'without-trials',
    enforce: 'pre',
    async resolveId(request, importer, options) {
      if (!importer || !request.startsWith('.')) return null;
      const found = await this.resolve(request, importer, { ...options, skipSelf: true });
      if (!found || !modules.includes(found.id)) return null;
      if (onlyFrom.has(found.id) && onlyFrom.get(found.id) !== importer) return null;
      replaced.add(found.id);
      return STUB;
    },
    transform(code, id) {
      return id.endsWith('.css') ? { code: withoutTrialStyles(code), map: null } : null;
    },
    buildEnd(error) {
      const missed = modules.filter((id) => !replaced.has(id));
      if (!error && missed.length) this.error(`trial modules that nothing imports any more, check TRIAL_MODULES: ${missed.join(', ')}`);
    },
  };
}
