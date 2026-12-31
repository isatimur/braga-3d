import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { trialMessages } from '../src/locales/ui-trial.js';
import { trialGameTexts } from './app-trials.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const folder = resolve(process.argv[2] || join(ROOT, 'dist-phone'));
const plist = join(ROOT, 'app/ios/App/App/Info.plist');
const SHORT = 12;
const CODE = ['RTCPeerConnection', 'getUserMedia', 'SpeechRecognition', 'p3d-social', 'braga-scores.', 'braga-corrida.', 'braga-scores-key', 'social-', 'braga-social-v1', '/api/coder', '/api/guide', '/api/report', '/api/news', '/api/adsb', '/api/route', '/globe?lang=', 'globe_sent', 'kiosk-attract', 'route-editor', 'easter egg', 'Easter egg', 'пасхал', 'Пасхал'];
const games = JSON.parse(readFileSync(join(ROOT, 'data/rodovia.json'), 'utf8'));
const texts = [...Object.entries(trialMessages).flatMap(([ru, others]) => [ru, ...others]), ...trialGameTexts(games)].filter((text) => text.length >= SHORT);

if (!existsSync(join(folder, 'index.html'))) {
  console.error(`check-app-build: no app build in ${folder}`);
  process.exit(1);
}

const files = [];
const collect = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) collect(path);
    else if (/\.(js|css)$/.test(name) || path === join(folder, 'index.html') || path.includes('/cities/') || path.endsWith('/data/rodovia.json')) files.push(path);
  }
};
collect(folder);

const found = files.flatMap((path) => {
  const body = readFileSync(path, 'utf8');
  return [...CODE, ...texts].filter((mark) => body.includes(mark)).map((mark) => `${path.slice(folder.length + 1)}: ${mark}`);
});
if (existsSync(join(folder, 'corrida'))) found.push('corrida/: the website pages of the live run');
if (readFileSync(plist, 'utf8').includes('NSMicrophoneUsageDescription')) found.push('Info.plist: NSMicrophoneUsageDescription');

if (found.length) {
  console.error(`check-app-build: the app build holds trial features that its App Store page does not describe\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`check-app-build: OK, ${files.length} files, ${CODE.length + texts.length} marks, none found`);
