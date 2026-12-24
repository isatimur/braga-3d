# Mobile app v1, Stage 0: make phones acceptable

Status: Stage 0 done on branch feat/mobile-app (not pushed). Brief: concepts_brief-mobile-app.md.

## What the measurement says

The brief guessed that bytes and decode time were the cause. The numbers say otherwise.

- Bytes are small. Before the first full frame the page loads 2.0 MB in 36 requests (gzip, over the wire). The whole cold load to "ready" is 6 to 8 MB. The 103 MB dist, the 61 MB of photos and the 18 MB of raw JSON are not on the cold path. Photos load on demand already.
- The cost is main-thread CPU. At 4x CPU the boot view draws at 5.2 s, then the main thread builds the city until 16 s (terrain, landmark fits, roads, buildings, landmarks). The phases, in seconds at 4x: fits 3.3, roads 2.3, buildings 1.3 to 2.2, landmarks 2.8. No function holds more than 0.9 s of self time: the cost is spread over geometry building.
- Memory is the other cost. JS heap sits at 450 to 650 MB. GPU memory was 350 to 360 MB before the work (260 MB of it geometry buffers). Geometry by scene group at S: roads 130 MB, walls 95 MB, landmarks 77 MB, buildings 37 MB, schools 36 MB, mission characters 30 MB.
- Auto class on a phone profile is M (score 54, "phone cap 54"). The CI gate pins S, so the path a real phone takes was untested.

## Method

- Probe: `scripts/perf-phone.mjs` through `scripts/throttle-server.mjs` (Fast 4G: 9 Mbps, 165 ms RTT, one shared line, workers throttled too). Playwright iPhone 15 Pro profile at DPR 3, touch, CPU throttle 4x and 6x.
- GPU is the host Metal GPU: frame times are a floor for a phone (62 fps at 4x CPU is not a phone number). Bytes, requests, load time, GPU MB, JS heap, calls and long tasks carry over.
- The Mac was busy (load average 11 to 60: a simulator and Chrome ran beside the probe). Times move by about 10 percent between runs of the same build. Bytes, GPU MB, calls and class are exact.
- "Visible frame": the boot view draws sky, terrain and one pin per landmark, and the loader goes (`marks.firstFrame`). "Interactive": the first full frame, `__braga.frames > 0` (`marks.interactive`). Controls go live there.
- Auto class: no `?quality=`. Pinned S: `?quality=low`.
- Fixed in the probe: the throttle server cut gzip responses short (it dropped the tail of large files, so a page could hang). It now streams in order.
- Evidence: `docs/evidence/mobile/*.json`.

## Fixes

### a. Phones start in class S

`perf.js`: a phone (coarse pointer, short side under 820 px) starts in S whatever the chip says; the detected class (M on every iPhone) stays the governor ceiling, so the governor promotes only after 60 s of calm frames (`governor.js promoteCalmMs`). S now has no sun shadow pass (`shadow: 0`). `createRenderer` takes `phone`: no MSAA, default power preference. Tone mapping stays (one cheap curve, no composer at S). Anisotropy comes from the class (`aniso`: XL/L 8, M 4, S 2, P 1) through `src/aniso.js`. DPR cap stays 1.25 (the S value). Desktop is untouched: desktop auto picks L or XL, and the shadow, MSAA and anisotropy changes read the phone flag or the S table.

### b. Defer what the first frame does not need

The probe showed there is little to defer by bytes: 2.0 MB and 36 requests before the first full frame, photos already load on demand (`loading="lazy"`, gallery on open), the ring tiles and live data are off at S by the `compact` layer preset. What it did show:

- The eight mission characters (about 1 MB each, 30 MB of geometry, 32 MB of textures) loaded at the start of /play. On phone budgets (`lazyModels: LITE`) a person's model loads when the walker is within 80 m; until then the stand-in figure is hidden (its extra draw calls broke the phone call gate at first).
- Walls were 95 MB of geometry (5.7k walls, one vertex set per 8 m). On phone budgets a wall piece is 16 m (`pieceM`).

Not done, and why: the boot is CPU-bound in terrain, landmark fits, roads, buildings and landmarks. None of them is a file to defer; each needs its own work (lazy fits, a worker for JSON parse, freeing CPU-side geometry arrays after upload). That is Stage 1.

### c. Cache data, do not revalidate it

`cache: 'no-cache'` is gone from data fetches. `vite.config.js` hashes `data/` and `cities/` (paths and bytes) into `__DATA_V__`; `src/version.js` adds `?v=<hash>` to every data and cities URL (`assetUrl` and the three direct fetches). `vercel.json` gives a `?v=` data URL `immutable` for a year. A repeat visit loads the data from disk, and a data release changes the URL. `scripts/version.test.mjs` covers the query. Dev server: no hash, Vite's own no-cache headers.

### d. Service worker with three caches

`public/sw.js`: `braga-shell-v5` (page, manifest, icons; network first with a 4 s fallback to the cached shell), `braga-static-v1` (hashed bundles, cache first), `braga-data-v1` (`?v=` data and `/assets` cache first; unversioned data stale-while-revalidate; a new `?v=` replaces older copies of the same path). Activation deletes only old shell caches and the old `braga-v3`; a shell bump never wipes data. Checked in a browser: the three caches exist, no data entry lacks `?v=`, and an offline reload reaches the first frame with no page error.

### e. ?perf=1 overlay

The overlay and Export JSON existed. Added: a Copy JSON button (clipboard, with a text-area fallback; 40 px targets on touch), the first visible frame, the interactive frame, wire MB and requests before them, a viewport block in the JSON, and a guard for a missing `performance.memory` (Safari has none: the heap reads "-"). The owner opens `/play?perf=1`, walks for a minute, taps Copy JSON and pastes it. Screenshot: `docs/evidence/mobile/after-perf-overlay.png`.

## Before and after (auto class, iPhone 15 Pro profile, DPR 3, Fast 4G)

| | baseline 4x | after 4x | baseline 6x | after 6x |
| --- | --- | --- | --- | --- |
| class | M | S | M | S |
| visible frame (boot view) | 5.2 s | 5.4 s | 6.8 s | 7.0 s |
| interactive (first full frame) | 16.2 s | 16.7 s | 22.8 s | 23.9 s |
| ready | 22.2 s | 23.3 s | 32.6 s | 33.5 s |
| wire MB / requests before interactive | 2.0 / 36 | 2.0 / 37 | 2.0 / 36 | 2.0 / 37 |
| wire MB / requests, whole cold load | 5.9 / 51 | 4.3 / 51 | 7.7 / 58 | 4.3 / 51 |
| GPU MB (max over 4 poses) | 359 | 289 | 359 | 287 |
| of which textures MB | 91.5 | 44 | 91.5 | 44 |
| JS heap MB (max) | 497 | 466 | 645 | 620 |
| frame p50 / p95 max (host GPU) | 16 / 22 ms | 16 / 20 ms | 18 / 27 ms | 16 / 25 ms |
| long tasks (n / ms) in 40 s walk | 1 / 50 | 3 / 309 | 3 / 346 | 3 / 401 |
| draw calls at the 4 poses | 164, 100, 91, 86 | 135, 78, 85, 80 | 164, 100, 91, 109 | 128, 78, 85, 80 |
| repeat visit, wire before first frame | not measured | 0.17 MB / 2 req | not measured | 0.17 MB / 2 req |
| repeat visit, interactive | not measured | 14.1 s | not measured | 20.2 s |

Pinned S baseline (quality=low): interactive 16.0 s at 4x and 23.2 s at 6x, GPU 352 MB, 164, 84, 104, 86 calls.

Times move by about 10 percent between runs on this Mac (it was busy). Read them as equal. The bytes, GPU and call rows are exact.

What each fix bought (GPU MB at 4x, from the run logs):

| step | GPU MB | note |
| --- | --- | --- |
| baseline, auto class M | 359 | |
| a: class S, no MSAA, no shadow, aniso 2 | 325 to 337 | textures 91.5 to 76; run file not kept (its warm pass was broken) |
| b: lazy mission models, 16 m walls | 276 to 289 | textures 76 to 44; GLB wire 5.6 MB to 2.25 MB |
| c, d, e | none | repeat visits only; no cold-load effect |

## Targets

| target | result |
| --- | --- |
| at most 30 MB before first frame, cold | met: 2.0 MB (gzip, wire) |
| first frame within 6 s at 4x CPU, Fast 4G | visible frame 5.4 s: met. Interactive frame 16.7 s: not met |
| at least 30 fps p50 at 4x CPU | 62 fps on the host GPU, which is a floor only: not proven for a phone |
| GPU at most 250 MB on a phone | not met: 289 MB (359 before). Geometry buffers are 235 MB: roads 130, landmarks 77, buildings 37, schools 36 |

## Gates

- `npm test`: 524 pass.
- `npm run verify`: OK (one check skipped, data not produced).
- `node scripts/check-walk.mjs --budget only`: desktop 282 calls (limit 329), phone 132 calls (limit 191).
- `node scripts/check-hud.mjs --sizes phone-p,desktop --langs en --states map,walk,walk-menu,talk,mission,ride`: OK, 234 assertions.
- Screenshots (iPhone 15 Pro profile, DPR 3): `docs/evidence/mobile/before-start.png`, `before-praca.png`, `after-start.png`, `after-praca.png`. The after look has no sun shadows and hard edges (no MSAA); the scene, HUD and walker are intact.

## Next (Stage 1)

1. CPU: lazy landmark fits (3.3 s at 4x), JSON parse off the main thread, free CPU-side geometry arrays after upload (JS heap 450 to 650 MB is the iOS risk).
2. GPU: roads (130 MB) and landmarks (77 MB) need phone variants; schools 36 MB.
3. Owner: run `/play?perf=1` on the phone and send the JSON. Without it the real class, frame rate and memory stay unknown.

## Network adaptation

Branch feat/net-adapt. The app now knows the line it runs on, and adapts. The network class is separate from the device class: device = GPU and CPU (`src/perf-classes.js`), network = bandwidth and latency (`src/net-quality.js`, rules in `src/net-adapt.js`).

### Estimator

Sources, in order: `navigator.connection` (effectiveType, downlink, rtt, saveData, change event) where it exists; Resource Timing of our own requests everywhere else (iOS Safari has no connection API). Tile requests run in a worker, whose entries the page cannot see, so the worker sends each response's entry back with the tile. Measured values go through an EWMA (weight 0.3) and may lower a class the connection API gave: Chromium says "4g" on a throttled line too. With 200 KB or more behind it a measurement may also raise the class, to medium and no further: Chromium at times holds a downlink near 1.5 Mbps on a line that carries 25. A new connection type, or a downlink that falls by more than half, clears the measured speed.

- Throughput: bytes of responses over 50 KB, divided by the union of their body times (parallel downloads count once). A body that arrived in under 100 ms is ignored: it landed in one burst and says nothing about the line.
- RTT: lower quartile of requestStart to responseStart on responses under 50 KB, after at least 3 of them. Cache hits (0 bytes) and cross-origin entries without Timing-Allow-Origin (0 timings) are skipped.
- Online and offline events set `offline`. Three network failures in a row also count as offline (a dead Wi-Fi reports online); one success or an online event ends it.
- If nothing is known after boot, one request for `manifest.webmanifest` measures the RTT. Nothing else is downloaded for the estimate.
- `?net=offline|slow|medium|fast` forces a class (tests, support). `window.__braga.net` holds the estimator; `?perf=1` shows a `net` line and Copy JSON has a `network` block.

### Classes

| class | rule |
| --- | --- |
| offline | `navigator.onLine` false, or 3 failures in a row |
| slow | under 1.5 Mbps, or RTT over 400 ms, or effectiveType 3g or lower, or saveData. Leaving slow needs 20 percent more |
| medium | between slow and fast; also the answer while nothing is known |
| fast | 5 Mbps or more and RTT 250 ms or less |

### What each class changes

| | fast (old behaviour) | medium | slow | offline |
| --- | --- | --- | --- | --- |
| ring radius (tiles and MS ring) | x1 | x0.8 | x0.5 | x0.5 |
| concurrent tile requests (ring / MS ring) | 6 / 4 | 4 / 3 | 2 / 2 | 2 / 1 |
| tiles out of view and beyond 40 percent of the radius | loaded | loaded | not loaded (no prefetch ahead) | not loaded |
| first-byte timeout, retries | 20 s, 2 | 30 s, 3 | 60 s, 4 | 8 s, 0 |
| landmark photo, gallery thumbnails | at once | at once | tap to load (thumbnails wait, lightbox loads) | at once (service worker cache) |
| mission character GLBs, vehicle GLBs, crowd GLBs | load | load | stand-ins stay; load again if the class rises | load (cache) |
| ambient pad (game audio) | on | on | off | off |
| festas and pets extras | at once | after 2 s | after 8 s | at once |

Retries back off 0.5 s, 1 s, 2 s plus jitter, for network errors, timeouts and 5xx, never for 4xx. Offline: a failed tile does not use up its tries; it asks again after 10 s, and the online event retries the failed ones. Offline note: a toast "Offline – showing saved city" (pt: "Sem ligação – a mostrar a cidade guardada", ru: "Нет сети — показан сохранённый город") goes out through `ui.toast`, which the HUD shows in walk mode; "Back online" follows. Screenshot: `docs/evidence/net/offline-note.png`.

Photos have no lower-resolution variant in the repo, so slow uses tap-to-load only. Fast on Wi-Fi (not saveData) sets `net.prefetchOk`, and `canOfferOfflinePack()` in `net-adapt.js` is the hook for a later "Download Braga for offline" button. Nothing consumes either yet: the offline pack is a later stage, and desktop on fast Wi-Fi stays as it was.

### Before and after (iPhone 15 Pro profile, DPR 3, CPU 4x, auto class S, medians of two runs)

Profiles on `scripts/throttle-server.mjs --profile`: 3g 1 Mbps and 300 ms, fast4g 9 Mbps and 165 ms, wifi 30 Mbps and 20 ms. Walk: 10 s forward at the start pose, without waiting for tiles to settle. "after" runs used `NO_CLOCK=1` (Playwright's fixed clock empties Resource Timing in the page); "base" runs are main 270a94f with the fixed clock.

| profile | build | class found | visible frame | interactive | wire before interactive | cold load | walk p50 / p95 (host GPU) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3g | base | none | 20.0 s | 31.6 s | 1.96 MB / 37 req | 2.93 MB / 51 req | 16 / 18 ms |
| 3g | after | slow | 19.9 s | 31.2 s | 1.96 MB / 37 req | 2.83 MB / 47 req | 16.7 / 16.8 ms |
| fast4g | base | none | 5.3 s | 16.2 s | 1.96 MB / 37 req | 4.31 MB / 51 req | 16 / 20 ms |
| fast4g | after | fast | 5.2 s | 15.9 s | 1.96 MB / 37 req | 4.50 MB / 52 req | 16.7 / 16.8 ms |
| wifi | base | none | 4.1 s | 16.4 s | 1.96 MB / 37 req | 4.31 MB / 51 req | 16 / 19.5 ms |
| wifi | after | fast | 3.9 s | 14.7 s | 1.96 MB / 37 req | 4.63 MB / 52 req | 16.7 / 16.8 ms |
| 3g, ring on (`layers=standard`) | base | none | 19.9 s | 31.2 s | 1.96 MB / 37 req | 3.08 MB / 54 req | 16 / 18.5 ms |
| 3g, ring on | after | slow | 19.9 s | 31.3 s | 1.96 MB / 37 req | 2.86 MB / 51 req | 16.7 / 16.8 ms |

Read this honestly:

- The first frame does not move. The class is only known after the first bundles have arrived, and the boot to the first full frame is CPU-bound on a phone (see Stage 0). The adaptation acts on what comes after: slow saves 0.1 to 0.2 MB and 3 to 4 requests in the cold load (the vehicle and crowd GLBs and the ring tiles it does not ask for).
- Walk smoothness is equal (frame p50 16 ms, p95 under 21 ms on a host GPU, a floor for a phone) and the call gates are unchanged.
- The estimator found the right class in every run: slow 0.78 to 0.9 Mbps and RTT about 1.2 s under load on 3g; fast on fast4g (7.7 Mbps, 200 ms) and wifi (the connection API; bodies finish too fast to measure).
- The cold-load MB on fast4g and wifi read 0.2 to 0.3 MB above base in the probe. Compared file by file at the same moment, the two builds fetch the same data files. The gap comes from how long the probe waits before it reads the counter and from the clock switch, not from the adaptation. Not proven further.
- Offline visit (cold load, then one online reload so the worker fills its caches, then offline): the page reaches the first frame in 13.7 s, class `offline`, the note shows.

### Gates

- `npm test`: 542 pass (18 new: `scripts/net-quality.test.mjs`, `scripts/net-adapt.test.mjs`).
- `npm run verify`: OK (one check skipped, data not produced).
- `node scripts/check-walk.mjs --budget only`: desktop 282 calls (limit 329), phone 132 (limit 191).
- `node scripts/check-hud.mjs --sizes phone-p,desktop --langs en,pt --states map,walk,walk-menu`: OK, 168 assertions.
- Screenshots (Read): `docs/evidence/net/phone-3g-walk.png`, `phone-3g-walk-perf-overlay.png` (the `net slow [both]` line), `offline-note.png`.

## Stage 1 (branch feat/mobile-perf-2): memory

Measured with `scripts/perf-phone.mjs`, 4x CPU, Fast 4G, auto class S. Logs and JSON: `docs/evidence/mobile/base1.log`, `f1.log`, `perf-phone-base1-cpu4.json`, `perf-phone-f1-cpu4.json`.

| | base (Stage 0) | after Stage 1 |
| --- | --- | --- |
| GPU MB at the 4 poses | 282 to 289 | 203 to 212 (target 250: met) |
| JS heap MB at the 4 poses | 510, 429, 358, 416 | 304, 252, 171, 226 |
| draw calls at the 4 poses | 135, 78, 85, 80 | 129, 78, 85, 80 |
| first visible frame | 5.2 s | 5.2 s |
| interactive | 16.9 s | 16.9 s |

What bought the memory:

- Compact vertex formats on phones (Int8 normals, Uint8 colours, Int16 ids).
- Free the CPU copy of buildings, walls and schools after upload (`releaseOnUpload`; 176 arrays freed, `debug.releasedArrays`).
- Free the build arrays that closures kept alive (roads, walls, buildings, calcada): heap after GC 347 to 166 MB.
- Lighter school fences and wider yard cells on phones.
- A bucket table for the terrain grid lookup (same result, fewer steps).

Gates (Stage 1 commits): `npm test` 525 pass; `npm run verify` OK; `check-walk --budget only` desktop 282 calls (limit 329), phone 133 (limit 191); `check-hud --sizes phone-p,desktop --langs en --states map,walk,walk-menu,talk,mission,ride` 234 assertions OK; `check-play3 --strict` OK; the context-loss reload test reloads with no page error; the desktop start screenshot matches main (`stage1-main-desktop-start.png`, `stage1-branch-desktop-start.png`).

Boot did not move: it is CPU-bound in landmark fits, roads, buildings and landmarks (Part 2 below).

## Stage 1, part 2: boot time (walk start)

Target: interactive at most 8 s at 4x CPU. Result: about 10 s (from 15.3 to 16.0 s). Not met. Roads (2.4 s at 4x) are the largest piece left.

What changed:

1. `terrain.js addPad` drops only the cached ground nodes the pad reaches (it dropped all of them, so the roads re-sampled the whole city). `heightAtNoPads` gives late landmark fits the ground the early ones saw. Test: `scripts/terrain-pad-cache.test.mjs`.
2. Precomputed fits. `scripts/precompute-fits.mjs` (the `prebuild` step) fits every landmark in node and writes `data/landmark-fits.json`: the numbers of the fit (pad plan, base, box, plan, sizes) and a hash of the inputs (`scripts/fits-hash.mjs`: data, builders, fit, terrain, three version). `vite.config.js` injects the same hash as `__FITS_V__`; the app uses the file only when the hashes match and fits at boot otherwise (also with `?fits=0`). The model builders are 3.4 s of the 3.7 s of fits at 4x, so the file cannot hold the models: it lets the boot level every pad at once, build only the near models first and the others later. `src/fit-pre.js` (`packFit`, `liteFit`), `fit.js` split into `fitSite` and `fitModel`. Tests: `scripts/fit-pre.test.mjs` (the file is fresh; every landmark's runtime fit equals the file; a lite fit pads the ground like the full one).
3. Near first (a `#walk` start with a matching file). Built before the first full frame: the pads, the models whose box reaches within 300 m of the walk start, the houses within 300 m, roads (whole city), walls, monuments. Built after it, one task per piece: the other models nearest first (`landmarks.upgrade`), the houses in two rings (`buildBuildings` with `region` and `into`; same facade seeds, same stats), the schools. Nature and life wait for them. `walk.addSolids` hands the walker the far houses as they come. A map start (no `#walk`) and a stale file take the old path.
4. The boot view draws its first frame before the near fits (a missing `nextFrame` had moved it from 4.9 to 6.0 s).

Boot marks, seconds, 4x CPU, Fast 4G, iPhone profile, auto class S (two runs each; the Mac was busy from the third run on, so read the quiet runs):

| mark | before run 1 | before run 2 | after run 1 | after run 2 (quiet) |
| --- | --- | --- | --- | --- |
| data | 2.6 | 2.6 | 2.6 | 2.8 |
| ground | 4.6 | 4.6 | 4.6 | 5.3 |
| first visible frame | 5.0 | 4.9 | 4.7 | 5.5 |
| fits (before: all, after: lite) | 8.5 | 8.3 | 4.8 | 5.5 |
| pads | 9.2 | 9.0 | 5.2 | 6.0 |
| near fits | - | - | 6.0 | 7.0 |
| roads | 11.6 | 11.4 | 8.4 | 10.1 |
| buildings | 13.1 | 12.8 | 8.7 | 10.5 |
| landmarks | 15.6 | 14.9 | 9.9 | 12.1 |
| interactive | 16.0 | 15.3 | 10.2 | 12.6 |
| late models done | - | - | 16.1 | 20.9 |
| late houses done | - | - | 17.4 | 23.7 |
| far city done (schools) | - | - | 18.0 | 25.2 |
| nature | 18.1 | 17.5 | 20.0 | 27.3 |
| life | 19.7 | 19.1 | 20.3 | 27.6 |
| ready | 22.2 | 21.4 | 20.3 | 27.6 |

Interactive at 6x: 23.1 and 23.4 s before; 14.0 and 14.1 s after (an earlier build of the same change, quiet Mac), 15.1 to 24.3 s in the final runs under load. Logs: `docs/evidence/mobile/boot/`.

What each change bought at 4x, from the marks of the first run: precomputed fits with near-first models 2.9 s (first frame to pads done: 4.2 s before, fits 3.4 s + pads 0.8 s; after, pads 0.5 s + near fits 0.8 s = 1.3 s), near-first houses 1.1 s (1.4 s before, 0.3 s after), schools after the first frame about 0.5 s (profile), the missing first-frame yield 0 (it cost 1.1 s until fixed). The pad cache showed no gain on the roads (2.4 s before and after); it is kept because it is exact and cheap, and `heightAtNoPads` needs the same cache logic. `ready` is the same or later by up to 1 s: the work moved after interactive, the far pieces now sit between interactive and nature.

Cost and risk:

- Desktop `check-walk --budget`: 293 draw calls (282 before; limit 329). The near and far passes split the 1 km house tiles into more meshes. A desktop `#walk` start reaches interactive in 2.7 s instead of 4.1 to 4.3 s; ready 6.9 to 7.1 s against 6.5 to 6.9 s.
- For about 6 s at 4x after the first frame the models and houses beyond 300 m pop in, nearest first, and the walker collides with the far houses only as they arrive.
- Phone GPU stays 194 to 227 MB (the CPU copy of a late buffer is freed before its first draw).

Next to reach 8 s: roads (`buildNetwork`, `planCuts`: 1.1 s) by a near and far split of the network; the stone textures (0.5 s, a pure function of nothing: a worker or a baked file); the ground grid (1.8 s before the first frame).

## Stage 2 (branch perf/boot-8s): boot to 8 s

Target: interactive at most 8 s at 4x CPU (phone profile, Fast 4G, auto class S). Result: 7.9 to 8.4 s, median 8.2 s, against 10.1 to 10.2 s on main ad3030f. The target is missed by about 0.2 s. At 6x: 11.0 to 11.5 s against 13.8 to 14.2 s.

What changed:

1. `planCuts` rejects samples outside the approach box before the nearest-point scan, and keeps only the samples within reach of a portal (same cuts; `scripts/network-cuts-pin.test.mjs` pins a digest of the network from main).
2. Stone textures are a pure pixel function (`src/stone-data.js`), built in a worker from the start (same bytes; `scripts/stone-data.test.mjs`).
3. Ground AO within 1 km of a phone walk start is done before the first frame, the rest in 20 ms slices after the first full frame (same colours; `scripts/ground-ao.test.mjs`).
4. Lane markings, sidewalks and roundabout islands beyond 300 m of the start are built after the first full frame (`roadLayer.finishDetail`). The roundabout count comes from the network, so the stats do not change.
5. `scripts/probe-boot-teleport.mjs`: a "Go there" teleport at interactive and again at ready, for the Praça, the Avenida Central and the Arco. Late pieces join the collision and the surface index through `walk.addSolids` and `finishDetail`. All three targets succeed, never inside a solid, and the lift under the feet is equal early and late (0, 0.4, 0.5 m).

Boot marks, seconds, 4x CPU (two runs each; the Mac load average was 15 to 200 during these runs, caused by other jobs, so read the order, not the decimals):

| mark | main run 1 | main run 2 | branch run 1 | branch run 2 | after the last change, run 1 | run 2 |
| --- | --- | --- | --- | --- | --- | --- |
| data | 2.7 | 2.6 | 2.7 | 2.8 | 2.9 | 2.7 |
| ground | 4.7 | 4.6 | 3.9 | 4.0 | 4.1 | 3.9 |
| first frame | 4.8 | 4.7 | 4.0 | 4.1 | 4.2 | 4.0 |
| pads | 5.2 | 5.2 | 4.5 | 4.6 | 4.7 | 4.5 |
| near fits | 6.0 | 5.9 | 5.3 | 5.4 | 5.5 | 5.1 |
| network | - | - | 6.1 | 6.2 | 6.3 | 5.8 |
| roads | 8.4 | 8.3 | 6.8 | 6.9 | 7.0 | 6.5 |
| buildings | 8.6 | 8.6 | 7.1 | 7.2 | 7.3 | 6.9 |
| landmarks | 9.8 | 9.8 | 7.8 | 7.9 | 8.0 | 7.6 |
| interactive | 10.2 | 10.1 | 8.2 | 8.2 | 8.4 | 7.9 |
| far city done | 17.9 | 18.0 | 17.0 | 17.0 | 17.5 | 16.9 |
| ready | 20.2 | 20.2 | 19.3 | 19.4 | 19.9 | 19.3 |

Interactive at 6x: main 14.2 and 13.8 s; branch 11.5 and 11.5 s; after the last change 11.2 and 11.0 s. Load average (1 min) at the start of each run: 31, 31, 75, 58 (first set); 163, 209 (second set). Logs and screenshots: `docs/evidence/mobile/boot2/`.

What each change bought at 4x (from the marks): ground AO near first and the stone textures in a worker about 0.8 s (ground 4.7 to 3.9 s); roads beyond 300 m after the first frame and the first planCuts reject about 0.6 s (near fits to roads 2.4 s down to 1.5 s). The last planCuts change took 0.1 s on the desktop CPU profile (network 520 ms, from 700 ms), too small to read through the load noise.

Gates: `npm test` 579 pass; `npm run verify` OK; `check-walk --budget only` desktop 293 calls (limit 329), phone 139 (limit 191); `check-hud --sizes phone-p,desktop --langs en --states map,walk,walk-menu,talk,mission,ride` 234 assertions OK; `check-play3 --strict` OK; the boot teleport probe OK. The screenshots of the phone start, the Praça and the Arco, and the desktop start, match main (`branch-*.png`, `main-*.png`).

Next to reach 8 s with margin: the road network (`buildNetwork` 0.7 s at 4x; precompute it at build time with a content hash, a fallback and an equality test), or a cheaper ground grid before the first frame (1.0 s).

## Stage 3 (branch perf/boot-net-pre): network and ground

Target: interactive at most 8 s at 4x CPU, aim 7 s. Result: median 8.3 s (8.7 and 7.9) against 8.85 s on main 2af7737 (9.3 and 8.4). At 6x: 10.95 s (10.9, 11.0) against 11.55 s (11.8, 11.3). Not met: the gain is about 0.5 s, and this session's Mac ran at load average 360 to 430, so every run is slower than the Stage 2 runs (main was 8.2 s there, 8.4 to 9.3 s here). Read the difference between main and branch, not the absolute numbers.

What changed:

1. Precomputed tunnel cuttings (`src/network-pre.js`, `scripts/precompute-network.mjs`, `scripts/network-hash.mjs`, `data/network-pre.json`). A whole-network file is not possible: `buildNetwork` returns 14,000 ways that point into the roads object, closures and the traffic graph. The part that fits is `planCuts` (40 to 45 percent of the build): its answer is the height, hidden flag and cutting width of 421 points, 12 cuts and a few fields on portals and ways. The file holds that answer under a content hash (the fit inputs: roads, terrain, landmarks, footprints, dimensions, `cities/braga.json`, terrain, fit and model code, three version; plus `road-network.js`, `tunnel-cuts.js`, `network-pre.js`), computed on the ground the boot sees (every pad laid). `usableNetPre` rejects a stale file; `applyCuts` rejects a file that does not fit the point or portal count; both fall back to `planCuts`. `?netpre=0` turns it off. Size: 23.4 KB, 8.6 KB gzip, fetched in parallel with the other data. Tests: `scripts/network-pre.test.mjs` (the file is fresh; a network built from it has the same digest of heights, hidden flags, widths, cuts, portals and way flags as the runtime one; an unfit file is ignored).
2. Coarse far ground (`createGround` option `coarse`, phone walk start only). Heights are exact within 2.5 km of the start and on every 4th grid line; the rest is a bilinear fill. `refineAo` reads the true heights in 20 ms slices after the first full frame, then lights the whole grid once, then does the AO as before. Test: `scripts/ground-ao.test.mjs` (after refine, positions, normals and colours equal the full ground). The slice reads the axes, not the float32 positions: the ground is steep enough at some cells that a float32 x gave 8 mm of height error.

Boot marks, seconds, 4x CPU, Fast 4G, iPhone profile, auto class S (two runs each):

| mark | main run 1 | main run 2 | branch run 1 | branch run 2 |
| --- | --- | --- | --- | --- |
| data | 3.0 | 2.8 | 3.3 | 2.8 |
| ground | 4.4 | 4.0 | 4.4 | 3.8 |
| first frame | 4.6 | 4.1 | 4.5 | 3.9 |
| pads | 5.1 | 4.7 | 5.2 | 4.4 |
| near fits | 6.1 | 5.4 | 6.0 | 5.2 |
| network | 7.0 | 6.3 | 6.6 | 5.7 |
| roads | 7.8 | 7.1 | 7.4 | 6.4 |
| landmarks | 8.9 | 8.1 | 8.4 | 7.5 |
| interactive | 9.3 | 8.4 | 8.7 | 7.9 |
| far city done | 18.7 | 17.4 | 18.5 | 17.2 |
| ready | 21.1 | 19.8 | 20.9 | 19.7 |

Interactive at 6x: main 11.8 and 11.3 s; branch 10.9 and 11.0 s. Load average (1 min) at the start of each run: 361 (main 1), 400 (branch 1), 427 (main 2), 398 (branch 2). Logs: `docs/evidence/mobile/boot3/`.

What each change bought at 4x: the network step (near fits to network) took 0.9 s on main and 0.5 to 0.6 s on the branch, so the precomputed cuttings bought about 0.3 s. The ground step (atmosphere to ground) took 1.0 to 1.1 s on main and 0.8 to 0.9 s on the branch, so the coarse ground bought about 0.2 s (all ground heights cost 270 ms on the desktop CPU; a quiet Mac may show more). Together about 0.5 s, as the medians show.

Cost and risk: for the first seconds after interactive the ground beyond 2.5 km of the start is a smoothed stand-in; the walk surface reads the mesh, so a teleport beyond 2.5 km before `groundAo` stands on the stand-in (the three probe targets are inside 2.5 km). One task relights the whole grid after the height slices (about 100 ms on the desktop CPU).

Gates: `npm test` 613 pass; `npm run verify` OK; boot teleport probe OK (Praça lift 0, Avenida 0.4, Arco 0.5, early and late equal, never inside a solid); `check-walk --budget only` desktop 293 calls (limit 329), phone 139 (limit 191); `check-hud --sizes phone-p,desktop --langs en --states map,walk,walk-menu,talk,mission,ride` 234 assertions OK; `check-play3 --strict` OK. Screenshots: `docs/evidence/mobile/boot3/{main,branch}-{phone-start,phone-praca,desktop-start}.png`.

Next to reach 8 s with margin: the rest of `buildNetwork` (densify, heights, junction graph: about 0.5 s at 4x; it needs a typed-array network model that does not point into the roads object), and the `nearFits` step (0.8 s).

## Offline pack and iOS app (branch feat/offline-pack-app)

Offline pack (web). `scripts/pack-manifest.mjs` writes `pack-manifest.json` at build time: per file path, size and a SHA-256 prefix; a `.gz` file carries a fourth field, the hash of its unpacked bytes (a host that sends `Content-Encoding: gzip` unpacks it). Packs: core 29.9 MB (166 files: page, bundles, city data, models, tile indexes), ring 4.0 MB (620 tiles), photos 3.8 MB (small variants), photosFull 58.9 MB (optional). `public/sw-core.js` holds the engine (plan, download, hash check, content-addressed store, state); `public/sw.js` serves from the pack first. `src/pack-client.js` and `src/offline-ui.js` are the page side and the panel: sizes before the start, progress, pause, resume, update (changed files only), remove, `navigator.storage.persist()` on the tap and the storage estimate; en, pt-PT, ru. The entry sits in the HUD menu (Settings) and the header tools; a dot appears only when `canOfferOfflinePack()` is true, and nothing downloads without a tap. Check: `scripts/check-offline.mjs` (modes map, walk, pack): one visit, Download with a pause and a resume, every other cache deleted, offline reload in map and in `#walk`, a walk to a core place and a ring place that the first visit never loaded: 17,564 buildings, 0 tile errors, no page error. Screenshots (gitignored, local): `docs/evidence/mobile/offline/pack-panel-during.png`, `pack-panel-done.png`, `pack-offline-walk-ring.png`.

Gates: `npm test` 664 pass; `npm run verify` OK; `check-walk --budget only` desktop 293 calls (limit 329), phone 139 (limit 191); `check-hud --states map,walk,walk-menu --sizes phone-p,desktop --langs en,pt` 168 assertions OK (the expected menu now lists `offline` under Settings).

iOS app (Capacitor 8.6.3, `~/Dev/braga-3d-app`, local git, no remote). `npm run build:phone` (`vite build --mode phone`) writes `dist-phone/`: the same codebase, core pack only, `viewport-fit=cover`. `VITE_API_ORIGIN` sets the public site: `src/api-origin.js` sends `/api/*` calls there and downloads the ring and photo packs from it; empty, every call is an offline no-op (a quiet rejection). Fixed for `capacitor://`: guide, liveair (adsb and route), balcony-coder, report, discovery now use `apiFetch`. Local JSON content-type checks worked unchanged (the Capacitor handler serves `.json` as JSON). The Cache API takes only http(s) keys, so the shell keys the pack under `https://pack.braga.invalid/`. The shell treats its bundle as the installed core pack (its own manifest lists what is on the device; the site's page and code files are ignored). Simulator (iPhone 17 Pro, Xcode 26.6, no signing): first launch with the server unreachable shows the city and the walk at the Praça; the HUD menu and the panel open; with the server up the panel downloads ring and photos (7.8 MB) and shows Done.

Reading the pack in the shell (`src/pack-fetch.js`, test `scripts/pack-fetch.test.mjs`). WKWebView has no service worker for `capacitor://`, so the page resolves each ring tile (`tiles.js`, before it posts the load to the tile worker) and each photo (`loadPhoto`, the gallery) itself: the bundle's file if the bundle's manifest lists it, else a `blob:` URL of the downloaded pack's copy (read from the Cache API once per hash), else the same path on `VITE_API_ORIGIN`, else the old URL. On the web nothing changes. The site sends `Access-Control-Allow-Origin` for `/pack-manifest.json`, `/data`, `/assets`, `/cities` (`vercel.json`). Not yet checked in the simulator: an offline launch after a pack download (the Mac would have to go offline). Android: no SDK at `~/Library/Android/sdk`.

The app lives in this repo under `app/` (Capacitor project, `app/build-web.sh` builds the phone build into `app/www` and runs `cap sync ios`). CI job `ios-app` (`.github/workflows/ios-app.yml`, macOS) builds it for the simulator with no signing for a PR that changes `app/`, once a day on `main` and by hand, and keeps the `.app` as an artifact for 14 days. Signing, a real bundle id and the App Store need the owner's Apple Developer account.
