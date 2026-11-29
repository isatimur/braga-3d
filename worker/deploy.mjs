#!/usr/bin/env node
// The only way to deploy p3d-social (docs/specs/social-v1.md 2f):
//
//   npm --prefix worker run deploy
//
// It refuses (exit 1) when the git tree has any change or untracked file, or
// the branch is not main, so a deploy ships only committed code from main and
// VERSION names the commit that holds the switch values of wrangler.jsonc.
// VERSION is the only --var; every switch comes from the file.
// Needs `npx wrangler login` once (owner action 1). This script never logs in.
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const git = (...a) => execFileSync('git', a, { cwd: HERE, encoding: 'utf8' }).trim();

function refuse(msg) {
  console.error(`deploy refused: ${msg}`);
  process.exit(1);
}

let dirty, branch, sha;
try {
  dirty = git('status', '--porcelain');
  branch = git('branch', '--show-current');
  sha = git('rev-parse', '--short', 'HEAD');
} catch (e) {
  refuse(`git failed (${String(e.message).split('\n')[0]})`);
}
if (dirty) refuse(`the tree has changes or untracked files:\n${dirty}`);
if (branch !== 'main') refuse(`the branch is "${branch || '(detached)'}", not main`);

console.log(`deploying p3d-social at ${sha} from main`);
const r = spawnSync('npx', ['wrangler', 'deploy', '--var', `VERSION:${sha}`], { cwd: HERE, stdio: 'inherit' });
process.exit(r.status ?? 1);
