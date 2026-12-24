#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { CAST, MOODS, readAs } from './voice-cast.mjs';
import { voiceLines } from './voice-lines.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOC = join(ROOT, 'data/voices.json');
const DIR = join(ROOT, 'assets/voices');
const ENDPOINT = 'https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_128';
const TAKES_AT_ONCE = 3;
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
const LEVEL = 'loudnorm=I=-18:TP=-2:LRA=7';
const run = promisify(execFile);

const { values: options } = parseArgs({ options: {
  speaker: { type: 'string', multiple: true },
  again: { type: 'string', multiple: true, default: [] },
  voice: { type: 'string', multiple: true, default: [] },
  dry: { type: 'boolean', default: false },
} });
const designed = Object.fromEntries(options.voice.map((pair) => pair.split('=')));
const key = process.env.ELEVENLABS_API_KEY;
if (!options.dry && !key) {
  console.error('set ELEVENLABS_API_KEY, or use --dry');
  process.exit(2);
}

if (!options.dry) await run('ffmpeg', ['-version']);

const ABOUT = 'Which recording says which Portuguese line. Written by scripts/make-voices.mjs; the file is assets/voices/<clip>.mp3, named after its own bytes, because browsers keep a file for a year.';
const known = existsSync(DOC) ? JSON.parse(readFileSync(DOC, 'utf8')).clips : {};
const fileOf = (clip) => join(DIR, `${clip}.mp3`);
const lines = voiceLines();
const clipOf = ({ speaker, text }) => known[speaker]?.[text];
const missing = (line) => options.again.includes(clipOf(line)) || !clipOf(line) || !existsSync(fileOf(clipOf(line)));
const jobs = lines.filter((line) => missing(line) && (!options.speaker || options.speaker.includes(line.speaker)));
const scratch = mkdtempSync(join(tmpdir(), 'braga-voices-'));
const failures = [];

function save() {
  const clips = {};
  for (const line of lines) if (clipOf(line)) (clips[line.speaker] ??= {})[line.text] = clipOf(line);
  writeFileSync(DOC, `${JSON.stringify({ _about: ABOUT, v: 1, clips }, null, 2)}\n`);
}

function keep({ speaker, text }, take) {
  const clip = `${speaker}-${createHash('sha256').update(readFileSync(take)).digest('hex').slice(0, 8)}`;
  const old = clipOf({ speaker, text });
  copyFileSync(take, fileOf(clip));
  (known[speaker] ??= {})[text] = clip;
  save();
  if (old && old !== clip) rmSync(fileOf(old), { force: true });
  return clip;
}

async function record({ speaker, text }, n) {
  const voice_id = designed[speaker] ?? CAST[speaker].voice;
  if (!voice_id) throw new Error(`pass --voice ${speaker}=<voice id>`);
  const words = `[${MOODS[text] ?? CAST[speaker].mood}] ${readAs(text)}`;
  const answer = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': key },
    body: JSON.stringify({ model_id: 'eleven_v4', language_code: 'pt', inputs: [{ text: words, voice_id }] }),
  });
  if (!answer.ok) throw new Error(`${answer.status} ${(await answer.text()).slice(0, 200)}`);
  const raw = join(scratch, `${n}-raw.mp3`), take = join(scratch, `${n}.mp3`);
  writeFileSync(raw, Buffer.from(await answer.arrayBuffer()));
  await run('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', `${TRIM},${LEVEL}`, '-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', take]);
  return keep({ speaker, text }, take);
}

async function takeJobs() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    await record(job, jobs.length).then((clip) => console.log(`ok   ${clip}  ${job.text}`), (error) => {
      failures.push(job.text);
      console.log(`FAIL ${job.speaker}  ${job.text}  ${error.message}`);
    });
  }
}

if (options.dry) {
  for (const { speaker, text } of jobs) console.log(`${speaker}  ${readAs(text)}`);
  console.log(`${jobs.length} of ${lines.length} lines to record`);
} else {
  mkdirSync(DIR, { recursive: true });
  await Promise.all(Array.from({ length: TAKES_AT_ONCE }, takeJobs));
  save();
}
rmSync(scratch, { recursive: true, force: true });
process.exit(failures.length ? 1 : 0);
