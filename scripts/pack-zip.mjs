#!/usr/bin/env node
// The kiosk ZIP: the whole built site plus a tiny launcher, for a PC with no
// internet (a tourist office, a school). Unzip, double-click start.command (macOS)
// or start.bat (Windows), and the browser opens Braga from a local static server.
//
//   npm run pack:zip            builds the site, then dist/braga-3d-offline.zip
//   node scripts/pack-zip.mjs [dist-dir] [out.zip]     zip an existing build
//
// Layout of the zip:
//   braga-3d-offline/start.command  start.bat  README.txt
//   braga-3d-offline/site/...       the files of dist (the files the offline pack lists)
//
// The site uses relative URLs (vite base './'), so it runs from the root of any
// static server. The online-only pages (share cards og/ p/, route pages, sitemap)
// stay out.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify } from './pack-manifest.mjs';
import { writeZip } from './zip-lib.mjs';
import { walkFiles } from './pack-walk.mjs';

export const ROOT_DIR = 'braga-3d-offline';
export const ZIP_NAME = 'braga-3d-offline.zip';

// Which files of dist go into site/: what the offline pack lists, plus the two pages a browser asks for by name.
// The worker files stay in: the page asks for them by name, and a 404 would only fill the console.
export const inSite = (rel) => classify(rel) !== null || ['favicon.ico', 'privacy.html', 'sw.js', 'sw-core.js'].includes(rel);

const crlf = (s) => s.replace(/\r?\n/g, '\r\n');

export const START_COMMAND = `#!/bin/bash
# Braga 3D, offline kiosk: serves the folder "site" on this computer and opens the browser.
cd "$(dirname "$0")/site" || exit 1
if command -v python3 >/dev/null 2>&1; then
  PORT=$(python3 -c "import socket; s=socket.socket(); s.bind(('127.0.0.1', 0)); print(s.getsockname()[1])")
  SERVER="python3 -m http.server $PORT --bind 127.0.0.1"
elif command -v npx >/dev/null 2>&1; then
  PORT=$(( 20000 + RANDOM % 20000 ))
  SERVER="npx --yes serve -l $PORT ."
else
  echo "Braga 3D needs Python 3 or Node.js to run. See README.txt."
  read -r -p "Press Enter to close. " _
  exit 1
fi
echo "Braga 3D is running at http://localhost:$PORT/  (close this window to stop it)"
(sleep 2; open "http://localhost:$PORT/" 2>/dev/null || xdg-open "http://localhost:$PORT/" 2>/dev/null) &
$SERVER
`;

export const START_BAT = crlf(`@echo off
rem Braga 3D, offline kiosk: serves the folder "site" on this computer and opens the browser.
cd /d "%~dp0site" || exit /b 1
set PORT=
set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY where python >nul 2>nul && set PY=python
if defined PY (
  for /f %%p in ('%PY% -c "import socket; s=socket.socket(); s.bind(('127.0.0.1', 0)); print(s.getsockname()[1])"') do set PORT=%%p
)
if defined PORT (
  echo Braga 3D is running at http://localhost:%PORT%/  (close this window to stop it)
  start "" "http://localhost:%PORT%/"
  %PY% -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)
where npx >nul 2>nul
if errorlevel 1 (
  echo Braga 3D needs Python 3 or Node.js to run. See README.txt.
  pause
  exit /b 1
)
set PORT=8080
echo Braga 3D is running at http://localhost:%PORT%/  (close this window to stop it)
start "" "http://localhost:%PORT%/"
npx --yes serve -l %PORT% .
`);

export const README = crlf(`Braga 3D - offline copy
=======================

This folder holds the whole Braga 3D map. It needs no internet.

To start
--------
1. Unzip the file. Keep the folder together.
2. macOS:   double-click "start.command".
   Windows: double-click "start.bat".
3. Your browser opens Braga 3D. Keep the black window open while you use it.
4. To stop, close the black window.

What you need
-------------
- A recent Chrome, Edge, Firefox or Safari.
- Python 3 (python.org), or Node.js (nodejs.org). The start file uses Python first
  and Node.js ("npx serve") if there is no Python.

If macOS says it cannot open "start.command": right-click it, choose Open, then
choose Open again. Or run "chmod +x start.command" in Terminal once.

If nothing opens, start the server by hand from the "site" folder:
    python3 -m http.server 8080
and visit http://localhost:8080/ in the browser.

Notes
-----
- Do not open index.html by double-click. The browser blocks the map data
  when a page is opened from a file. Use the start file.
- Without internet, the web fonts, the live bus times, the news and the weather
  are not available. The map, the buildings, the routes and the photos are.
- Map data (c) OpenStreetMap contributors. See site/data/CREDITS.md.
`);

// Entries of the zip, in a stable order.
export function* zipEntries(dist) {
  yield { name: `${ROOT_DIR}/start.command`, data: Buffer.from(START_COMMAND), mode: 0o755 };
  yield { name: `${ROOT_DIR}/start.bat`, data: Buffer.from(START_BAT) };
  yield { name: `${ROOT_DIR}/README.txt`, data: Buffer.from(README) };
  for (const rel of walkFiles(dist)) {
    if (inSite(rel)) yield { name: `${ROOT_DIR}/site/${rel}`, data: readFileSync(join(dist, rel)) };
  }
}

export function buildZip(dist, out) {
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`no build in ${dist}: run "npm run build" first`);
  return writeZip(out, zipEntries(dist));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] || 'dist');
  const out = resolve(process.argv[3] || join(dist, ZIP_NAME));
  const r = buildZip(dist, out);
  console.log(`[pack-zip] ${out}: ${r.count} files, ${(r.bytes / 1e6).toFixed(1)} MB`);
}
