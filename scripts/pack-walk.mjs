// List the files under a directory as sorted posix paths relative to it.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export function walkFiles(root, dir = root, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walkFiles(root, p, out);
    else out.push(relative(root, p).split(sep).join('/'));
  }
  return out;
}
