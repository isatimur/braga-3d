# Spec: Social v1, walk together (`worker/`, `src/social.js`, `src/social-avatars.js`, `src/social-voice.js`)

Roadmap item 8. Owner request, 2026-11-28: "add realtime users so you can talk if you are close to each other, and also talk by audio over WebRTC". Rev. 5.1, 2026-11-28, accepted at the review cap after EGM rounds 1 to 5 (`docs/egm-review/social-v1-round1.md` to `social-v1-round5.md`; answers in the matching `-resolution.md` files). Round 5 left 0 Blockers; its 2 Majors and the churn Nit are fixed in 5.1; its other 16 Nits stay open for the implementer. Rev. 4 cut two things from v1: owner controls in invite rooms (remove, close) and the `bye` message. This spec also answers findings B2, B3, B4, B5, B6, B9, M1, M2, M3 and N4 of `docs/egm-review/next-program-round1.md`; the section "Review findings answered" lists each one.

## Problem

A visitor in walk mode is alone. Other visitors walk the same streets at the same time, but nobody sees them. The owner wants three things:

1. Other visitors show as walkers in real time.
2. Text chat with the people near you.
3. Voice with the people near you: louder when closer, cut off beyond a radius.

The next-program review (round 1) accepted social only with free text and voice in invite-link rooms (`next-program-round1-resolution.md:21`), because there are no visitor numbers. The same resolution narrows B2 to "Public rooms wait for analytics numbers" (`next-program-round1-resolution.md:20`). The owner now asks for open proximity talk. This spec keeps both accepted rules for G0 and G1: G1, the first public step, waits for a visitor figure. It changes the B3 rule at G2, behind measured criteria (section 5).

## Decision summary

| Question | Decision | Section |
|---|---|---|
| Transport | One Cloudflare Worker `p3d-social` with one Durable Object per room, WebSocket Hibernation API. The owner's existing Cloudflare account (the one that runs life-mcp) on Workers Paid ($5 a month), so no daily cap can stop life-mcp; the alternative is a separate free account (owner decision 4). No DNS in v1 (the `workers.dev` address). | 2, 2e |
| Voice | WebRTC P2P mesh, audio only, at most 6 peers. TURN relay only (`iceTransportPolicy: 'relay'`), so peers never see each other's IP address. TURN from Cloudflare Realtime, minted by the DO when a pair forms. Spatial audio with a `PannerNode` per peer. Mic toggle, off by default. Voice ends when the socket ends. | 3 |
| Rooms | One open room per city, cap 160, a 60 m grid inside it as an index. Invite rooms of up to 8, with a server-signed code that ends after 24 h. No owner controls in v1: everyone in the room can block and report (4d). | 4 |
| Rollout | `?social=1` gate first (G0). G1, after a visitor figure: public presence and preset phrases in the open room; free text and voice in invite rooms only. G2: free text and voice in the open room, after measured criteria. | 5 |
| Switches | `SOCIAL_ON` and `OPEN_TALK` live in `worker/wrangler.jsonc`, committed, default `"0"`. A switch flip is "edit, commit on `main`, deploy from a clean `main`"; a dashboard edit is the emergency path. | 2f |
| Safety | No accounts. Random names. Preset phrases for everyone; free text only where section 5 allows it, with a filter that blocks words, links, e-mails and phone numbers. Mute, block, report. Server-side proximity and speed checks. No storage of chat or audio. 16+ declaration for free text and voice. | 6 |
| Reuse | The Worker imports the pure helpers of `api/` (`_coder-core.js` link rules, `_telegram.js`, `_report-core.js` `safeText`) and the client reuses the `people.js` figure and the `crowd-models.js` loader. Rate limits use O(1) fixed-window counters in `room-core.js`, not `createRateLimiter` (6e). | 11 |

## Goals

1. In walk mode with `?social=1`, a visitor sees other walkers within 120 m, each with a name tag, in under 3 s after they come near.
2. A visitor reads text from walkers within 30 m and nobody else. The server decides who is near.
3. A visitor who turns on voice hears walkers within 25 m who also turned on voice, louder when closer and from their direction. Voice stops at 30 m.
4. Mute, block and report work in the same build as chat.
5. When the social server is down, full or switched off, the walk works as today, alone, with one line of text. Live voice stops within 2 s.
6. The walk stays inside `perf/budgets.json` with 24 other walkers in view.

## Non-goals (v1)

- Accounts, friends lists, profiles, avatars the visitor chooses, nicknames (every name is a random name; nicknames are a v2 option).
- Social in map (orbit) mode. Presence exists only in walk mode.
- Recording, chat history, chat storage on any server.
- Video. Screen share.
- Ports to Porto and the other maps. The Worker serves many cities by room key; item 9 copies the client.
- An SFU (section 3a, v2 path).
- Owner controls in invite rooms (remove a walker, close the room) and the owner key behind them. Cut in Rev. 4: they needed an owner key in `localStorage`, an owner header, a `closed` room state and a network ban with exemptions, and a block already hides a stranger both ways in a room of at most 8 (4d). A later spec can add them.
- A custom domain for the Worker. Vercel preview deployments as social clients (G0 trials run on production with `?social=1`).

## Facts (with evidence)

- Walk mode is created lazily in `src/main.js:1310` (`createWalk({...})`); `walk` is `null` until the first walk; `debug.walk = walk` at `src/main.js:1347`. Public members of the walk: `active` (`src/walk.js:849`), `position` → `{ x, z, yaw }` (869), `free(x, z)` (873), `standAt(x, z)` → `{ y, roofed }` (880), `mount`, `dismount`, `riding` → `{ speedKmh, heading }` or `null` (901), `teleport(x, z)` (905). `teleport` carries the comment "tests: put the walker at a point" (904), returns `false` when the point is blocked, and does not reset `vel` or dismount the scooter. `collider.freeNear(x, z, r, maxR, step)` finds a free point (used at `src/walk.js:342, 586, 713, 728`; 586 is the lane snap in `start()`, so a walk start can move the walker) but the walk does not expose it. The walk HUD root `.walk-hud` is created in `createWalk` (`src/walk.js:458-468`), so it exists only after the first walk.
- World units: `METRES_PER_UNIT = 4` (`src/geo.js:11`). Walk speed 1.4 m/s, run 4.2 m/s, scooter up to 11 m/s with Shift (`src/walk.js:30-49`).
- The frame loop calls `walk?.update(dt)` then `missions?.update(dt)` (`src/main.js:1944-1945`). `LITE = perf.lite` (`src/main.js:69`).
- Install pattern: `const report = installReport({...})` at `src/main.js:767`, returns `null` when its URL gate is off; `debug.report = report`.
- Key routing (`src/main.js:1533-1546`): the dispatcher returns on `e.defaultPrevented` (1534), on `dialog[open]` (1535), on focus in an input, textarea, select (not Escape) or contenteditable (1537), and on open header panels except for Escape (1539). `game.onKey` goes first (1541); in walk mode every other key goes to `walk.onKey` (1542). Walk keys: WASD, arrows, Shift, V, Escape (`src/walk.js:558-575`). Street missions use E, F, Escape (`src/street-missions.js:374-380`). The coder uses T (`src/balcony-coder.js:763`). M and Enter are free.
- Walk HUD (`src/style.css:2221-2308`, `src/report.css:79`): `.walk-hud` is `position: fixed; z-index: 30` (2221). `.walk-exit` top-left 14 px; `.walk-view` top-right 14 px; `.walk-report` top-right 68 px; `.walk-place` bottom-centre 64 px (200 px on touch); `.walk-hint` bottom-centre 18 px; `.walk-stick` bottom-left 64 px on touch. Missions (`src/street-missions.css`, root `.sm-root` z-index 40 at line 2): `.sm-bar` top-centre 74 px, `.sm-prompt` bottom-centre 132 px (170 px under 600 px wide), `.sm-dialog` bottom-centre 110 px (150 px), and the transient `.sm-banner` at `top: 34%`, full width, 30-64 px title (line 34-35). Coder (`src/balcony-coder.css`): `.bc-prompt` bottom-centre 186 px (214 px), `.bc-panel` bottom-right, z-index 60; `.bc-panel` is `right: 16px; bottom: 16px`, up to `min(520px, 100dvh - 96px)` tall (lines 12-13), so on desktop it reaches mid-height too (top at y 364 at 1440×900); under 600 px wide it is full width and up to 62 dvh tall (line 60). `.sm-root` and its children have `pointer-events: none`; `.sm-prompt` and `.sm-dialog` set `auto`, `.sm-banner` does not (`src/street-missions.css:2, 5, 10, 34`). `.walk-report` exists only with `?report=1`: `installReport` returns `null` without it (`src/report.js:35`), and the walk renders the button only when `onReport` is set (`src/walk.js:464`, `src/main.js:1321`); `docs/specs/public-reports.md` removes that gate at launch. Map items that stay in walk mode: `body.is-walk` hides `.scalebar` but not the compass in `.instruments` (`src/style.css:2210-2219`; `.compass` is 44 px with `pointer-events: auto`, line 952-962). In walk mode the compass shows the walker's heading: each frame the walk puts `rig.controls.target` 12 m ahead of the walker (`src/walk.js:696-697`, `AHEAD` at line 36), and `instruments.update(camera, rig.controls.target, …)` (`src/main.js:2035`) turns the rose by the camera-to-target bearing (`src/ui.js:926-932`); at 900 px wide or less `.instruments` moves to `right: 12px; bottom: calc(36vh + 12px)` (line 1018), so at 390×844 the compass covers y 484-528 at the right edge and at 844×390 y 194-238. `.guide-fab` stays too: `left: 332px; bottom: 76px` on desktop, `left: 12px; bottom: calc(36vh + 12px)` at 900 px or less (`src/guide.js:30, 74`); it exists only with `?guide=1`, because the guide is parked (`src/main.js:2306-2309`). The ODbL credit `.attribution` sits at the bottom-right corner, z-index 3, "in every mode" (`src/style.css:831-848`). So the right edge at mid-height is free of persistent HUD items on desktop only; on phones the compass sits there, the mission banner crosses it for a few seconds, and the open coder panel covers it on every device.
- `src/game-hud.js` is the azulejo game HUD (`.game`, z-index 4), not the walk HUD. It does not show in walk mode.
- Character models (`assets/characters/3d/crowd/passante-1..8.glb`): one skinned mesh, one material, about 6,200 triangles each (counted from the GLB accessors, 2026-11-28). `npm run check:models` (`scripts/count-tris.mjs`) counts the landmark models of `landmarks.json` only and never reads `assets/characters/`, so phase 5 adds its own counter (`scripts/count-crowd-tris.mjs`). `src/character-model.js:15-34` already has a module `GLTFLoader` and a `clipCache`; its `fitToHeight` changes the scale, sets `castShadow` and sets `position` outright from a box that already includes the current offset (41-60), so a second fit of the same scene resets `position` to about 0, loses the first offset, and the feet float or sink. `src/crowd-models.js` exports `PASSERS` (15) and `createCrowdModels(group)` (29), with `COPIES = 4` (26) and `root.userData.crowdBody = true` (54) hard-coded; it loads every GLB with its own `GLTFLoader`, fits the loaded scene itself (`fitToHeight(gltf.scene, p.h)`, 46) and uses it as copy 0 (48).
- `src/people.js` exports only `pedestrianDemand` (42), `DEMAND_MAX` (48) and `createPeople` (381). `buildGeometry` (59), `peopleMaterial` (210), `makePool` (357), `PIVOTS` and `SHIRTS` are private. Each `createPeople` owns `uniforms.uPTime` (382) and its `update` advances it. `people.stats.trianglesEach` is at 945. `createPeople` runs inside `src/streetscape.js:1723` with `shadows: !lite`; pools start with `castShadow = false` (365), and each frame sets `pool.mesh.castShadow = shadows && camDist < 160` (901). So on desktop the crowd pools cast shadows near the camera.
- Rigged crowd models exist only when `!lite` (`src/people.js:394`). The Medium class is `lite: true` (`src/perf-classes.js:74`). The `?quality=low` id is class S (`src/perf-classes.js:98-103`, id map at 159), `lite: true`, shadow casters landmarks only.
- Walk budget (`perf/budgets.json`): desktop 329 calls, 3.36 M triangles; phone 191 calls, 1.59 M triangles. `walk.probe` = `{ path: 'play', hash: '#walk&time=day&weather=clear&live=0', start: { x: -194.735, z: 1.659, yaw: 1.5708 } }`. Last measured (`claude-progress.md:566`): desktop 273 calls and 2.89 M, phone 160 and 1.39 M. Headroom: desktop 56 calls and 470 k triangles; phone 31 calls and 200 k triangles.
- `scripts/check-walk.mjs` accepts only `--base` (default `http://localhost:5471/`), `--out`, `--budget`, `--budget-file`, `--record` (lines 33-45). It starts no server: it needs a served build (`npm run build`, `npx vite preview`) and exits 77 when `PLAYWRIGHT_CORE` is unset (47-51). Its launch flags are macOS ANGLE/Metal (71). It builds the probe URL as `${BASE}${probe.path}?intro=0&lang=en&quality=${quality}${probe.hash}` (388). `scripts/frame-budget.mjs` exports `waitWalk`, `readPose`, `settle`, `sampleFrames`; `scripts/check-report.mjs` checks a walk HUD dialog with the same `--base` and `PLAYWRIGHT_CORE` rules.
- `api/_coder-core.js` (pure, no imports): private `CONTROL` (a `/g` regex), `FORMAT = /\p{Cf}/gu`, `LINK` (any scheme, `www.`, `t.me`, about 40 TLDs) and `MENTION` (lines 11-18); exported `cleanText` (25) and `createRateLimiter({ limit, windowMs, maxKeys, now })` (37). `createRateLimiter` keeps one timestamp per hit and filters the whole list on each call (37-51), so a call costs O(limit). `api/_telegram.js` exports `telegram(token, method, body)` with a 5 s timeout and an error that carries no token. `api/_report-core.js` (pure) has a private `HASH` (U+FF03, line 26), `safeText` (82) and a `CONTROL_RE` with bidi isolates (22); the coder bridge routes owner replies by a `#<sid>` tag (`api/_coder-core.js:70-86`). `api/report.js` limits 3 reports per IP per 10 minutes and 30 in total per hour (32-33) and reads the version from `VERCEL_GIT_COMMIT_SHA` (79).
- `t(source)` returns the Russian key itself in ru (`src/i18n.js:16`). These keys exist and are reused: 'Нет доступа к микрофону', 'Ссылка скопирована:' (with the colon, the link follows), 'Скопируйте ссылку:', 'Отправить', 'Закрыть', 'Отмена', 'Здесь нет улицы рядом. Выберите другое место.'. 'Продолжить' exists but reads "Resume" in English (`src/locales/ui.js:84`, the film player), so social adds a new key for "Continue".
- `scripts/frame-budget.mjs` `waitWalk` fixes the page clock with `page.clock.setFixedTime(new Date(probe.date))` (158-161), so `Date.now()` in the page stays at the probe date during a check.
- `vercel.json:15-28` redirects `www.braga-3d.com` and `braga-3d.vercel.app` to `https://braga-3d.com` for every path, so pages are served from `https://braga-3d.com` only; `vercel.json:29-31` rewrites `/play` to `/` on every host, and `vite preview` serves `/play` by its SPA fallback.
- `src/analytics.js` and `cities/braga.json` `"analytics": "vercel"` exist; only the Vercel dashboard toggle is missing. `src/game-audio.js:15` has the `AudioContext || webkitAudioContext` create-and-resume pattern. `cities/README.md` documents the city config shape. Node 22 or later (`package.json:7`) has a global `WebSocket` client. `.gitignore:1` `node_modules/` already covers `worker/node_modules/`.
- `docs/` is in `.gitignore`; specs are added with `git add -f`.
- The owner has a Cloudflare account with Workers on its `workers.dev` subdomain (life-mcp, live 2026-11-16). Free-plan daily limits apply per account, so on the Free plan social and life-mcp share one daily budget. life-mcp's daily figures were not read for this spec (no dashboard access); the Paid default (2e) makes them irrelevant to availability.
- Street missions expose `__braga.missions.talk(id)` (opens the dialog of a person at any distance) and `accept()` (clicks the dialog's primary button; accepting an errand raises the `.sm-banner` for 2.2 s, `src/street-missions.js:327, 478-479`). `.sm-dialog` is hidden with the `hidden` attribute (263, 281, 300). The coder exposes `__braga.coder.seat` (`{ x, z, y, nx, nz }`, the window and its outward normal, `src/balcony-coder.js:324`) and `state.prompt` (1002); the prompt shows within 25 m on the window side (42, 1017). The tower is about 1.8 km from `walk.probe.start`.
- Walk yaw: 0 looks north (−z), positive turns east; forward is `(sin yaw, −cos yaw)` (`src/walk.js:445, 637`). North is −z and east is +x (`src/geo.js:25`).

## Files changed

| File | Action | Phase | Change |
|---|---|---|---|
| `worker/src/room-core.js` | Create | 1 | pure room logic, contract in 11a |
| `worker/src/keys.js` | Create | 1 | `netHash`, `mintInvite`, `checkInvite` with `crypto.subtle` (Workers and Node 22), 11b |
| `worker/src/text-filter.js` | Create | 1 | `light`, `digits`, `normalise`, `filterText`, 11b and 6b |
| `worker/src/blocklist.js` | Create | 1 | en, pt, ru word lists, shape in 11b; LDNOOBW (CC BY 4.0, credit in the file header) plus our own additions |
| `worker/src/names.js` | Create | 1 | `pickName`, 6f |
| `worker/src/phrases.js` | Create | 1 | preset phrase and reaction ids, 7c |
| `worker/src/cities.js` | Create | 1 | allowed cities with `mpu` and a sanity box, 11b |
| `worker/src/forward.js` | Create | 1 | `forwardRequest`: the request the Worker sends to the DO, built from a new `Headers` (2b, 11b) |
| `src/social-ice.js` | Create | 1 | `icePolicy(host, policy)` (3b): pure, no browser API; `src/social-voice.js` (phase 4) and the unit tests import it |
| `api/_coder-core.js` | Modify | 1 | add `export` to `CONTROL`, `FORMAT`, `LINK`, `MENTION`; no behaviour change |
| `api/_report-core.js` | Modify | 1 | add `export` to `safeText`; no behaviour change |
| `scripts/social-dev-server.mjs` | Create | 1 | local server: Node `http` + `ws` around `room-core.js`, `keys.js` and `forward.js`, `--port N` (default 8787), `--bots N`, `--cap N` (default 160), `--open-talk`, `--invite-ttl-min N` (default 1440); prints `ready` when it listens, exits 1 when the port is busy (12a) |
| `scripts/social-core.test.mjs`, `scripts/text-filter.test.mjs`, `scripts/social-keys.test.mjs` | Create | 1 | unit tests, run by `npm test` (12b) |
| `package.json` | Modify | 1, 2 | phase 1: devDependency `ws` `^8`, script `social:dev`; phase 2: script `check:social` |
| `src/people.js` | Modify | 2 | new export `createFigurePool` (11c) |
| `src/social.js` | Create | 2, 3, 4 | `installSocial`, connection, lifecycle, presence store, column, the minimal People panel (phase 2); chat panel and People panel actions (phase 3); mic button (phase 4) (11d) |
| `src/social-avatars.js` | Create | 2, 3, 5 | figure pool use, interpolation, name tags (phase 2); bubbles (phase 3); rigged tier (phase 5) |
| `src/social.css` | Create (2), Modify (3, 4) | 2, 3, 4 | layout with the HUD tokens of `src/style.css`: column, tags, minimal People panel (phase 2); chat panel, phone sheet and its `--vvh` rule, bubbles, report and consent sheets (phase 3); the mic button and its ring (phase 4) |
| `src/main.js` | Modify | 2 | (1) `const social = installSocial({ city: CITY, scene, camera, getWalk: () => walk, language, lite: LITE })` right after `debug.report = report` (line 768), then `debug.social = social`; (2) `social?.update(dt)` after `missions?.update(dt)` (line 1945) |
| `src/locales/ui.js` | Modify | 2, 3, 4 | the strings of 7c, each phase adds its own |
| `scripts/check-social.mjs` | Create | 2, 3, 4, 5, 6 | the Playwright check of 12c; each phase adds its steps; phase 5 adds the feet check to step a; phase 6 adds `--server wrangler` and steps n, o, p |
| `scripts/check-walk.mjs` | Modify | 2 | flags `--query` and `--social-bots` (12d) |
| `src/EGM.md` | Modify | 2, 4 | side-effect registry: the WebSocket, `sessionStorage` key `braga-social-v1`, `window.__braga.social`, URL flags `social=1`, `room=`, `socialUrl=`, `stats=0` (phase 2); `getUserMedia` (phase 4) |
| `cities/README.md` | Modify | 2 | document `social.url` |
| `src/walk.js` | Modify | 3 | `freeNear(x, z, maxM)`; `teleport` also zeroes `vel`; its comment names "Go there" as a caller (11c) |
| `src/social-voice.js` | Create | 4 | lazy chunk: consent sheet, `getUserMedia`, peer connections, Web Audio graph, teardown |
| `src/crowd-models.js` | Modify | 5 | `createCrowdModels(group, opts)` options and a shared GLTF cache (11c) |
| `scripts/count-crowd-tris.mjs` | Create | 5 | reads the JSON chunk of each `assets/characters/3d/crowd/passante-*.glb`, sums indices count ÷ 3 per primitive (POSITION count ÷ 3 when not indexed), prints each, exits 1 when one is over 7,000 (the 6,200 of Facts plus margin, which the phase 5 row of section 10 assumes); no dependency |
| `worker/package.json` | Create | 6 | `"private": true`, `"type": "module"` (it becomes the nearest package file of `worker/src/*.js`), `wrangler` `^4` as its only devDependency, `worker/package-lock.json` committed; scripts `dev` (`wrangler dev`) and `deploy` (2f: refuses a dirty tree or a branch other than `main`, then `wrangler deploy --var VERSION:$(git rev-parse --short HEAD)`). Vercel installs the root only |
| `worker/wrangler.jsonc` | Create | 6 | name `p3d-social`, `main: src/index.js`, `workers_dev: true`, DO binding `ROOM` → class `Room`, migration `{ tag: 'v1', new_sqlite_classes: ['Room'] }` (SQLite-backed DOs work on both plans, so decision 4 does not change the config), `vars` `{ SOCIAL_ON: "0", OPEN_TALK: "0", OPEN_CAP: "160", ALLOWED_ORIGINS: "https://braga-3d.com" }`, `observability: { enabled: false }`; no `keep_vars` |
| `worker/src/index.js` | Create | 6 | `fetch`: routes of 2b, `/health`, `/stats` with `STATS_TOKEN`, `/test/*` only when `TEST_HOOKS` is `"1"` (never set in `wrangler.jsonc`) |
| `worker/src/room.js` | Create | 6 | the DO class `Room`: hibernation glue, the effects of 11a (WebSockets, SQLite, TURN, Telegram, alarm), the DO paths `/ws`, `/stats`, `/report`, `/test/*` (2b) |
| `.gitignore` | Modify | 6 | `worker/.wrangler/`, `worker/.dev.vars` |
| `cities/braga.json` | Modify | 6 | `"social": { "url": "wss://p3d-social.<subdomain>.workers.dev" }`, pasted after the first deploy |
| `feature_list.json`, `claude-progress.md` | Modify | every phase | feature id and progress entry (AGENTS.md) |

`src/streetscape.js` does not change: social builds its own figure pool and does not need the crowd's `people` handle.

The roadmap row said a new `p3d-live` repo. This spec puts the Worker in `braga-3d/worker/` instead: the dev server and the tests import the same `room-core.js`, the Worker imports the existing pure helpers from `../api/` (wrangler's esbuild bundles relative imports outside `worker/`), and `npm test` covers all of it. The Worker is city-agnostic, so it moves to its own repo when a second city gets the client; that move copies the three `api/` helpers. The name is `p3d-social`, not `live` (review N4: "live" already means real-time sun and weather).

## Design

### 1. Shape

```text
browser (walk mode, ?social=1)
  src/social.js ──WebSocket──► Worker p3d-social ──► DO "braga" (open room) or "braga~<code>" (invite room)
       │                                              room-core: who is near whom, chat delivery, voice pairs,
       │                                              signalling relay, rate limits, bans
  src/social-voice.js ◄──WebRTC audio, relay only──► Cloudflare TURN ◄──► the other browser
```

The DO is the only judge of distance. A client never receives text, pairing or signalling for a walker the DO did not place near it.

### 2. Transport

#### 2a. Alternatives

Sources accessed 2026-11-28. The date in brackets is the page's own last-updated date. Notes under the table give the numbers.

| Option | Cost at our scale | Ops and accounts | Fit | Verdict |
|---|---|---|---|---|
| **Cloudflare Worker + Durable Objects, Hibernation API** | Free plan covers about 9.6 average concurrent movers (note 1); v1 deploys on Workers Paid, $5 a month (2e) | existing owner account, `wrangler deploy`, no DNS | one single-threaded DO per room holds all positions (note 2) | **Chosen** |
| Vercel Functions WebSockets (Fluid compute) | Hobby overrun pauses the whole site; Pro about $15 a month per open instance (note 3) | Redis from the Marketplace, a new integration | needs Redis pub/sub for fan-out; forced reconnects every 5 or 13 minutes (note 3) | Rejected |
| LiveKit Cloud for voice only (presence on our DO) | 5,000 free WebRTC minutes a month, then $50 a month (note 4) | new account and API secret | an SFU: our DO would grant and stop tracks. Same role as the Cloudflare Realtime SFU, which needs no new account | Rejected for v1; the SFU path in v2 is Cloudflare's (3a) |
| Managed pub/sub (Supabase Realtime, Ably, Liveblocks) | not checked in this revision | new account | a channel delivers to every subscriber, so proximity still needs a server we write, or every client gets every walker's text (against B5) | Rejected |
| PartyKit (hosted) | — | shut down: deploys stopped 16 October 2026, platform off 23 October 2026 ([PartyKit post](https://blog.partykit.io/posts/hosted-platform-shutdown) [2026-10-09]) | its successor, PartyServer, is a library on our own DOs | Rejected: we write the DO by hand, no dependency, and the pure core runs in Node for the tests |

1. Free plan: 100,000 requests a day, 13,000 GB-s a day, SQLite-backed DOs only; over a daily limit, further calls fail until 00:00 UTC. Paid plan: $5 a month minimum, 1 M requests and 400,000 GB-s included, then $0.15 per million requests. Every 20 incoming WebSocket messages bill as one request; outgoing messages and protocol pings are free ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) [2026-11-13]). 100,000 × 20 ÷ 86,400 s ÷ 2.4 poses a second = 9.6 movers.
2. Soft limit 1,000 requests a second per DO ([DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/) [2026-11-13]). Per-connection state survives hibernation in an attachment of up to 16,384 bytes ([DO WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) [2026-11-18]).
3. Vercel WebSockets are available on all plans and bill as function time for the whole connection ([Vercel WebSockets](https://vercel.com/docs/functions/websockets) [2026-08-10]). Provisioned memory bills for the whole instance lifetime, I/O wait included. Hobby includes 360 GB-h a month at 2 GB per instance ([Fluid pricing](https://vercel.com/docs/functions/usage-and-pricing) [2026-06-16], [limits](https://vercel.com/docs/functions/limitations) [2026-08-24]). One instance open all month: 2 GB × 720 h = 1,440 GB-h, four times the allowance. A Hobby team over its allowance gets all deployments paused (503 `DEPLOYMENT_PAUSED`), so braga-3d.com goes down. Pro: iad1 $0.0106 per GB-h. A connection is pinned to one instance, and Vercel says to keep presence and pub/sub in an external store. Maximum duration 300 s on Hobby, 800 s on Pro.
4. LiveKit Build (free): 5,000 WebRTC minutes a month, 50 GB downstream, 100 concurrent connections; Ship $50 a month ([LiveKit pricing](https://livekit.com/pricing) [no date on page]).

#### 2b. Worker routes

- Route order in `index.js` (first match wins): `GET /health` → `ok`. `GET /stats?city=<city>` (below). `/test/*` only when `env.TEST_HOOKS === '1'` (below; else 404). `GET /ws/<city>` → DO `idFromName('<city>')` (the open room). `GET /ws/<city>/<code>` → DO `idFromName('<city>~<code>')` (an invite room). Any other path: 404. `<city>` must be in `worker/src/cities.js`; `<code>` must match `^[a-hj-km-np-z2-9]{21}$` (4d).
- Check order for `/ws` (first match wins): method and `Upgrade: websocket` (426) → `SOCIAL_ON !== '1'` (503) → `Origin` not in `ALLOWED_ORIGINS` (403) → city unknown or code malformed (404) → invite only: `checkInvite` fails or the code has ended (the Worker accepts a `WebSocketPair` and closes it at once with 4011, so the client can read the reason) → `net = netHash(...)` (2c) → forward to the DO with `forwardRequest` (below).
- **Forwarded identity (the client cannot set it).** `forwardRequest(incoming, { net, room, path })` in `worker/src/forward.js` builds a new `Request` to `https://room<path>` (`/ws`, `/stats` or `/test/<name>`), method `GET` (`POST` for `/test/reboot`), with a new `Headers` object. It copies only `Upgrade` from the incoming request. Every other incoming header is dropped: `Cookie`, `CF-Connecting-IP` and any client-sent `x-social-*`. Then it always sets `x-social-room` (JSON `{ city, kind, code, exp }`, `code` and `exp` `null` in the open room) and, for `/ws`, `x-social-net` (the hash). Every DO request carries `x-social-room`, `/stats` and `/test/*` included. The DO trusts these headers because only the Worker and other DOs of this Worker can reach it. Unit test: an incoming request with `x-social-net: abc` and a forged `x-social-room` gives the computed hash and the Worker's room; step h's raw client sends the same headers and gets `welcome.exp: null` in the open room.
- **DO paths** (`room.js` `fetch`, first match wins): `/ws` → `core.admit`, then `acceptWebSocket` (below). `/stats` → the `stats` rows as JSON; it does not build the core. `/report` (`POST`, open-room DO only, sent by an invite-room DO of the same city, 6d) → `core.relayReport(text)`. `/test/reboot` and `/test/rows` only when `env.TEST_HOOKS === '1'` (12c). Else 404. Each path except `/test/rows` first writes `meta` when the row is missing (below); `/test/rows` only reads, so it can show an empty invite DO after `exp`.
- `ALLOWED_ORIGINS` is a comma-separated list of exact origins (scheme, host and port, compared as strings; no wildcards). Production: `https://braga-3d.com` only; `www.braga-3d.com` and `braga-3d.vercel.app` redirect there and never serve a page (Facts). Local `wrangler dev` reads `worker/.dev.vars` (gitignored): `http://localhost:5471,http://localhost:5173`. The Origin check stops other web pages, not raw clients; the DO's rules (6c, 6e) are the real defence.
- **Room meta.** On any fetch the DO writes `meta(city, kind, code, exp)` from `x-social-room` into SQLite (one row), unless the row exists. The constructor runs one function, `boot()`: it reads `meta` synchronously, builds the core and calls `restore` with `ctx.getWebSockets()`; a DO with no `meta` row builds no core. `ensureCore()` runs `boot()` when `meta` exists and there is no core; `/ws` and `/report` call it after their `meta` write, so a DO whose `meta` came later (first from `/stats`, or from this `/ws`) gets its core. At `exp`, after `deleteAll` (2d), the glue clears the core's pending `setTimeout` and sets the core to `null`, so the close events that follow take the no-core path below and write nothing. `/test/reboot` clears the old core's pending `setTimeout` before it runs `boot()`. A socket event (`webSocketMessage`, `webSocketClose`, `webSocketError`) in a DO with no core closes that socket with 4011 and does nothing else: that is an invite DO after its `deleteAll` at `exp` (2d), and the open room always has `meta` once it has a socket.
- In the DO, `core.admit` first sweeps idle connections (4012, 6e), then decides before `acceptWebSocket` (6e has the numbers): invite only: the code has ended, `now >= exp` (4011) → network ban (4004) → open room only: open connections from the same network hash (4029) → connects a minute from the same network hash (4029) → the network hash is over its hourly message cap in this window (4029) → room at its cap (4003). The cap is `OPEN_CAP` (160) for the open room and the constant `INVITE_CAP` (8) in `room-core.js` for an invite room. A refused connection is accepted and closed at once with its code.
- `/stats?city=<city>` (default `braga`) with `Authorization: Bearer <STATS_TOKEN>` (its own secret, constant-time compare) forwards to the open-room DO of that city and answers `{ "city": "braga", "rows": [{ "day": "2026-11-28", "peak": 3, "sessions": 12, "full": 0, "reports": 0, "report_fail": 0, "bans": 0, "invites": 1 }] }`, newest first, at most 90 rows (6h). A wrong or missing token gives 401, a city not in `cities.js` gives 404. `/stats` does not read `SOCIAL_ON`, so the owner can read the figures while social is off.
- **Test hooks** (`TEST_HOOKS: "1"` only from the `wrangler dev` command line of 12c; `wrangler.jsonc` never sets it, and the `deploy` script uses the file): `POST /test/reboot?city=<city>[&code=<code>]` makes the DO drop its core and run `boot()` again, the same path as a wake from hibernation, with the sockets still open; `GET /test/rows?city=<city>[&code=<code>]` answers `{ meta, resume, bans }` row counts. For `/test/*` the Worker checks only the city and the code format, not `checkInvite`, so an ended code still works; it forwards with `exp` from `codeExp(code)` (11b). With `TEST_HOOKS` and no TURN secrets, `mintIce` resolves `{ servers: [], policy: 'all' }`, as the dev server does (12a).

#### 2c. Network hash

No code stores an IP address. `index.js` reads `CF-Connecting-IP` (when it is missing, as in some local `wrangler dev` runs, the literal `127.0.0.1`; the dev server reads `req.socket.remoteAddress` with a leading `::ffff:` removed), keeps the /24 (IPv4) or /48 (IPv6) prefix, and computes `net = HMAC-SHA-256(daySalt, prefix)`, cut to 16 hex characters. `daySalt = HMAC-SHA-256(SOCIAL_SECRET, 'YYYY-MM-DD' in UTC)`. So a hash links connections within one UTC day only. It is pseudonymous, not one-way: whoever holds `SOCIAL_SECRET` can rebuild it for every prefix. So `SOCIAL_SECRET` is used only inside the Worker (hashes, invite codes) and is never typed into a command; `/stats` uses the separate `STATS_TOKEN`, so a leaked operations token cannot forge invites or link hashes. Uses: connection limits, report counting, bans (30 min), and the network part of a block (6d).

#### 2d. Hibernation and timers

- The DO uses `ctx.acceptWebSocket(ws, [key])` with a random 8-character `key` as the socket tag. It is not billed while nobody sends.
- There is no periodic timer. The core keeps a list of due times and asks for one timeout (`fx.timer`) for the soonest. Every due time follows an incoming message or an `open`, and none is more than 10 s away:
  - the 250 ms pose flush (9a);
  - an owed `count`, at most 5 s (4c);
  - the end of a settling period, 5 s, so voice pairs form and `said` flows for a walker that stands still (6c);
  - a held ignored pose, at most 10 s, so a walker that stands still after an ignored jump re-syncs (6c);
  - the late-`hello` check, 5 s after `open` (6e).
  `flush()` runs every task that is due and asks for the next timeout. So a room where nobody sends hibernates at most 10 s after the last message. Long waits (the TURN re-mint at 25 minutes, idle sockets at 15 minutes) use no timer: the client asks for a re-mint (3b), and the idle sweep runs on `admit` and on flush (6e).
- Each connection's attachment holds `{ key, id, name, net, resume, resumed, stats, x, z, yaw, ride, voice, ack16, view, seen[], pairs[], iceAt, blocks[], blockedNets[{ net, until }], lines[{ at, s }], reports[{ net, at }], jumpAt, settleUntil, held, lastPoseAt, lastMsgAt, joinedAt, savedAt }`. Worst case about 5 kB, under the 16,384-byte limit: `lines` 5 × 140 code points at up to 4 bytes (2.8 kB), `blockedNets` at most 20 entries (0.9 kB), `blocks` at most 20 ids, `reports` one entry per network hash (at most 2: the third bans), `pairs` at most 6 ids, `seen` at most 24 ids (0.2 kB), and the fixed fields. A unit test serializes a worst-case attachment and checks that it is under 16,384 bytes. `resumed` is true when the connection arrived with a valid resume key (6d); `seen` holds the ids of its view set (4c); `pairs` holds the ids of its live pairs (3c); `iceAt` is the time of its last `ice` set (3b). The DO writes it on join, on each view-set change (the flush that sends the `join` or `leave`), on voice, pair, `ice`, block, text and report changes, at most every 2 s for the pose, and at least every 5 minutes while the connection lives (with the resume refresh, 8). Each write drops `blockedNets`, `lines` and `reports` entries that ended.
- After hibernation, `boot()` (2b) calls `core.restore` with `ctx.getWebSockets()` and their attachments. The grid, each view set (from `seen`; no `join` is sent again, so the next flush sends `join` or `leave` only for real changes under the 4c rule), the live pairs (from `pairs`, both sides; no `pair` message is sent again), `iceAt`, the report counts and the last text lines come back. Pending pairs (3c) and rate-limit windows live in memory and reset. A flood keeps the DO awake, so the brakes hold for floods; a slow sender that waits for hibernation between messages can get a fresh window, which costs money on Workers Paid, not service (2e).
- SQLite in every room DO: `meta` (2b), `resume` and `bans` (6h); the open room also has `stats`. One alarm per DO deletes rows that ended. The glue keeps `alarmAt` in memory: the constructor reads `ctx.storage.getAlarm()` inside `ctx.blockConcurrencyWhile` before `boot()`, and `alarm()` updates it. After each `resumePut` or `banPut` the glue calls `ctx.storage.setAlarm(t)` when `alarmAt` is null or later than `t`, with `t` = that row's `until`, and sets `alarmAt = t`. An invite DO sets the alarm to `exp` when it writes `meta`, and `t` never passes `exp`. The alarm runs `DELETE FROM resume WHERE until <= now` and the same for `bans`, then sets the alarm again for the next earliest `until` when rows remain (in an invite room, for `min(that until, exp)`, or for `exp` when no rows remain). In an invite room, an alarm at or after `exp` closes every socket of `ctx.getWebSockets()` with 4011, then calls `ctx.storage.deleteAll()`. So a resume row lives at most its 10 minutes plus the alarm delay of a few seconds, and an invite room ends for everyone inside it at `exp`. An alarm does not keep the DO awake. `alarm()` calls no core method.

#### 2e. Plan and account

- **Default: Workers Paid on the shared account, before any non-local deploy (owner decision 4).** The Free-plan daily limits (100,000 requests, 13,000 GB-s, 100,000 SQLite rows written) apply per account, and life-mcp runs on the same account (Facts). On the Free plan a social flood that "fails closed until 00:00 UTC" would also stop life-mcp for the rest of the day, and heavy life-mcp use would cut the social margin. Workers Paid has no daily cap: an overrun is billed, not refused. So no social load can stop life-mcp.
- **Blast radius on Paid.** The two services share the included amounts (1 M DO requests and 400,000 GB-s a month, 2a note 1) and one bill. Social at n = 10 costs about $5 a month, at n = 150 about $12 (9d). A flood from many networks costs $0.15 per million billed DO requests and $12.50 per million GB-s ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) [2026-11-13]): one invite DO kept awake for an hour is 450 GB-s, under 1 cent. The per-network caps (6e) bound one network; the owner sets a Cloudflare billing notification at $10 a month (Owner actions) and has the kill switch (2f).
- **Alternative: a separate free account for social**, made by the owner. Then life-mcp is out of the blast radius, and social fails closed until 00:00 UTC when a daily limit is hit: the client shows "Walking together is not available now." and walks alone, the site and the walk do not change. On that account the open room awake all day uses 10,800 of the 13,000 GB-s, which leaves about 4.9 h of awake invite-room time a day.
- SQLite: each `setAlarm()` and each deleted row counts as a row written. Writes per session: one `resume` row on `welcome`, one refresh per 5 minutes, one on close, one `stats` upsert, the later delete and at most two `setAlarm` calls, about 8 rows for a 10-minute session; inside the Paid allowance at every n of 9d.

#### 2f. Switches and deploys

- `SOCIAL_ON` and `OPEN_TALK` are `vars` in `worker/wrangler.jsonc`, committed with the safe default `"0"`. The file is the source of truth for production; no switch is ever set with `--var`. Local `wrangler dev` reads `worker/.dev.vars` (gitignored) on top of it, so a manual local test can flip `SOCIAL_ON` there without touching the file. The check of 12c passes its values with `--var` on the `wrangler dev` command line instead.
- To flip a switch (normal path): on a clean checkout of `main`, edit the value in `worker/wrangler.jsonc`, commit on `main`, then run `npm --prefix worker run deploy`. The `deploy` script runs `git status --porcelain` and `git branch --show-current` first and refuses (exit 1) when the tree has any change or untracked file, or the branch is not `main`. So a deploy ships only committed code from `main`, and `VERSION` names the commit that holds the switch value. About 1 minute per flip; every flip drops every socket.
- Emergency path (no clean tree, no `wrangler login`, or away from the machine): Cloudflare dashboard → Workers & Pages → `p3d-social` → Settings → Variables and Secrets → set `SOCIAL_ON` to `0` → Deploy. This makes a new version of the last deployed code with the new value, and drops every socket. Then, the same day, commit the same value in `worker/wrangler.jsonc` on `main`. The next `wrangler deploy` overwrites dashboard values with the file (the config has no `keep_vars`), so the file must match before that deploy. A second fallback is `npx wrangler rollback` to the last good version.
- `VERSION` is the only `--var`: the `deploy` script sets it to `git rev-parse --short HEAD` (the report text shows it). `wrangler dev` has no `VERSION`, so reports say `dev`.
- Every deploy restarts the DOs and drops every socket. Clients reconnect with backoff (11d) and read the new `welcome.caps`; with `SOCIAL_ON` at `"0"` they get 503 and walk alone. Live voice ends with the socket (3g). So no close code for "social off" is needed.

### 3. Voice

#### 3a. Topology

| Option | For | Against | Verdict |
|---|---|---|---|
| **P2P mesh, audio only, cap 6 peers, TURN relay only** | No media server. At 32 kbit/s Opus, 6 peers is 192 kbit/s up, fine on a phone. Proximity groups are small: 25 m is a café terrace. | A modified client can keep a peer connection open after it walks away; the honest side must close it (it does, see 3c). Above 6 near talkers, the farthest are not heard. | **Chosen** |
| Cloudflare Realtime SFU | Server-side track control: the DO can stop a track, not only ask a client to close. Scales past 6. Same 1,000 GB free pool as TURN. | Sessions and tracks API from the Worker, one more secret, more code. Not needed for groups of 6. | v2, when `/stats` shows clusters over 6 talkers |
| P2P with STUN only (`iceTransportPolicy: 'all'`) | No TURN bill. | Peers learn each other's public IP address from the ICE candidates. Fails behind some NATs. | Rejected for production: a stranger must not learn a visitor's IP address. The local dev server uses it, because both pages run on one machine. |

#### 3b. TURN

- Cloudflare Realtime TURN: $0.05 per GB from Cloudflare to the client, first 1,000 GB a month free (shared with the SFU), STUN at `stun.cloudflare.com:3478` free ([TURN](https://developers.cloudflare.com/realtime/turn/) [2026-09-25], [TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/) [2026-07-14]).
- Credentials: the DO calls `POST https://rtc.live.cloudflare.com/v1/turn/keys/<TURN_KEY_ID>/credentials/generate-ice-servers` with `Authorization: Bearer <TURN_KEY_API_TOKEN>` and `{ "ttl": 1800 }`, and sends the `iceServers` to the client in an `ice` message with `policy: 'relay'` ([generate credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/) [date not recorded]). The client drops the `:53` URLs (browsers block port 53).
- **ICE policy.** `ice.policy` is `'relay'` from the DO and `'all'` from the dev server and the `TEST_HOOKS` DO (2b, 12a), which send no servers. The client uses `icePolicy(location.hostname, ice.policy)`, exported from the pure module `src/social-ice.js` (phase 1; `src/social-voice.js` imports it in phase 4, and the phase 1 unit tests import it): it returns `'all'` only when `ice.policy` is `'all'` and the page host is `localhost` or `127.0.0.1` (the same host rule as `socialUrl`, 11d); on every other host it returns `'relay'`. So production never falls back to `all`, and the local checks can connect with no TURN.
- When: the DO mints a set for a connection only when that connection's first pair forms, not on `voice on`. It mints again when a new pair forms and the set is older than 25 minutes. For a pair that stays live, the client asks: 25 minutes after its last `ice`, while it has at least one live pair, it sends `{ t: 'ice' }` once; the DO mints and answers with `ice` only when that connection has a live pair, else it ignores the request. The trigger is the client's own timer, so it works when nobody moves. Limits (6e): 4 mints per connection per hour (a call that lasts an hour needs 3: at 0, 25 and 50 minutes) and 64 per network hash per hour (32 open connections × 2). Over a limit, the new pair does not form, or the re-mint does not happen, and the client gets `notice: 'voice-off'`; a live call then ends when its credentials run out.
- On a new set, the client calls `pc.setConfiguration({ iceServers, iceTransportPolicy: icePolicy(…) })` on every live peer connection and then `pc.restartIce()`, so the next allocation uses the fresh credentials.
- The TURN key never leaves the Worker. Without TURN secrets, the DO answers a pair attempt with `notice: 'voice-off'` and the client shows "Voice could not connect."

#### 3c. Pairing (the DO decides)

After each pose flush (9a), for each connection with `voice: true`:

1. Candidates: other `voice: true` connections within 25 m, not blocked in either direction (by id or by network hash), neither in the settling state (6c).
2. Sort by distance. A connection keeps at most 6 pairs, live and pending together; a new pair forms only when both sides have a free slot.
3. A new pair starts **pending** when either side has no fresh set (`iceAt` older than 25 minutes, or none). A pending pair holds a slot on both sides and sends nothing. The core calls `fx.mintIce()` for each side without a fresh set, unless a mint for that side is already in flight (one at a time per connection). When a mint resolves with a set and the connection is still open, the core sends `ice` to it and sets `iceAt`, even when the pair ended meanwhile (the client keeps the set). Then every pending pair whose two sides both have a fresh set goes **live**: `pair` to both. When a mint resolves `null`, or a mint limit refuses it (6e), the core drops that side's pending pairs, frees their slots on both sides, and sends `notice: 'voice-off'` to that side only. A pair with two fresh sides goes live in the same flush.
4. A pending or live pair ends when the distance passes 30 m (5 m hysteresis), when either side turns voice off, blocks, settles, or leaves. A pending pair ends with no message; a live pair ends with `unpair` to both. `pair` goes with `polite: true` to the side whose id is smaller in a plain JavaScript string compare (`a < b`, the "perfect negotiation" pattern).
5. The DO relays `sig` messages only between the two sides of a live pair. Any other `sig` is dropped and counted as a violation.

Each client closes its `RTCPeerConnection` on `unpair` and also on its own check: when the server-sent position of the peer is over 30 m away. A client stops sending its own audio to any peer the DO did not pair. So a modified client that ignores `unpair` still hears nothing: the honest speaker closes the connection.

#### 3d. Call order (client)

1. The visitor taps the mic button (or presses M). First time in the session: the voice consent sheet (7b). Confirm → `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })` in the same handler. No mic request ever happens without that gesture.
2. `AudioContext` created or resumed in the same gesture (iOS and Chrome need it), with the create-and-resume pattern of `src/game-audio.js:15`.
3. Send `{ t: 'voice', on: true, ack16: true }`. The DO stores `voice: true` at once, also while the walker settles; pairing skips settling walkers (3c) and runs again when settling ends (2d), so no resend is needed. No notice goes out for `voice on`.
4. On `pair { with, polite }` (the DO sends `ice` before it, 3c): `new RTCPeerConnection({ iceServers, iceTransportPolicy: icePolicy(location.hostname, ice.policy) })` (3b), `addTrack` of the local track, Opus `maxBitrate` 32,000 through `RTCRtpSender.setParameters`. The impolite side sends the offer. Offers, answers and candidates go as `sig` through the DO.
5. On `track`: the remote stream goes to a muted `<audio>` element (Chromium does not feed a remote WebRTC stream to Web Audio otherwise) and to `ctx.createMediaStreamSource(stream)` → `GainNode` (mute, block) → `PannerNode` → `ctx.destination`.

#### 3e. Spatial audio

- One `PannerNode` per peer: `panningModel: 'HRTF'` on desktop, `'equalpower'` when `lite` (CPU); `distanceModel: 'linear'`, `refDistance: 2`, `maxDistance: 25`, `rolloffFactor: 1`. Units are metres: the client multiplies world units by `welcome.mpu`.
- Every frame: the panner position is the peer's interpolated position (9b) at head height 1.6 m; the listener is the camera (`camera.position`, forward from `camera.getWorldDirection`, up `0,1,0`). Use `listener.positionX` and the other `AudioParam`s where they exist, else `setPosition` and `setOrientation` (Firefox).
- Beyond 25 m the linear model gives 0. The peer connection closes at 30 m. So voice is "louder when closer, cut off beyond a radius".
- A `GainNode` at 0 implements mute and block at once, before the peer connection closes.
- An `AnalyserNode` per peer drives the speaking ring on the name tag (RMS over 0.02 for 150 ms). Tests read the same value (11e).

#### 3f. Push-to-talk or open mic

Open mic while the toggle is on. Reasons: on a phone both thumbs are busy (stick and look), so hold-to-talk does not work; a toggle is one control on every device. Safeguards: the mic is off by default and off again at each walk start and page load; the button shows a red ring and "Microphone on" while it is on; the mic turns off on every event of 3g and after 10 minutes with no pair. When 3g turns the mic off and the visitor did not, the client shows "Voice stopped. Tap the microphone to turn it back on." once; it does not turn the mic back on by itself, because a new socket is a new consent point. Desktop key: M toggles (free in walk mode, see Facts). The consent sheet advises headphones (echo).

#### 3g. Teardown

| Event | Peer connections and graph | Local mic track |
|---|---|---|
| `unpair`, own 30 m check | close that one | keep |
| mic off | close all | stop |
| tab hidden for over 30 s | close all | stop |
| walk end (lingering, 11d) | close all | stop |
| socket `close` or `error`, a reconnect start, a `welcome` with another `v` | close all, at once, before any retry | stop |

So the kill switch (a deploy, 2f) or a server crash ends every live call within 2 s, and no audio flows without the moderation path. Check step l proves it. A lost network can leave a half-open socket that fires no `close` for a long time; the WebRTC connection then also fails on its own (ICE `disconnected`, then `failed`), and the client treats a peer `connectionState` of `failed`, or `disconnected` for over 5 s, as `unpair`. So the 2 s claim covers server-side ends; a lost network ends the call within about 10 s.

### 4. Rooms and scale

#### 4a. Open room

One DO per city, name `braga`. Cap 160 connections (`OPEN_CAP`). The cap comes from the DO soft limit and the allowed rate, not the usual rate: 160 walkers × 5 `p` a second (the limit in 6e) = 800 messages a second, plus `say` and `sig`, under 1,000. At the cap a new walker gets close code 4003 and the line "There are too many people here now. You walk alone." The client does not retry by itself; the People panel offers "Try again".

#### 4b. The grid is an index, not a set of rooms (review M1)

The DO keeps a `Map` from cell key to connections, cells 60 m square. A neighbour query reads the cells that a circle of the needed radius touches: 3 × 3 for 30 m (chat, voice), 5 × 5 for 120 m (view). Walkers in two cells 10 m apart see each other, because the query crosses cell edges. No socket moves between DOs.

#### 4c. View set and count

- Each client has a view set: the nearest `view` walkers within 120 m, where `view` comes from `hello` and the DO clamps it to 1-24. The client sends `view = min(24 on desktop or 16 when lite, the far-figure instance cap of section 10)`, so the DO never sends more walkers than the client can draw. The DO recomputes the set at each flush.
- `join { id, name, voice, x, z, yaw, ride }` goes out when a walker enters my view set. It carries the walker's last accepted pose, so a client draws a walker that stands still at once; `ps` then carries only later moves. `leave { id }` goes out when it leaves: beyond 130 m (10 m hysteresis), out of the nearest `view` by more than 10 m (a member stays until it is 10 m farther than the `view`-th nearest non-member, so a walker at the edge does not churn), disconnected, or blocked in either direction.
- `mic { id, on }` goes out to every client whose view set holds `id` when that walker turns voice on or off (or the DO turns it off), so the mic glyph on tags (7a) stays true.
- `ps` carries only walkers in my view set that moved since my last `ps`. `full: true` means the list is my whole view set and the client drops every figure not in it; the DO sets it on the first `ps` after `welcome` and on the first `ps` after my own accepted jump (6c).
- `count { n, near }`: `n` is the walker total in the room; `near` is computed by a scan of every connection in the room (n ≤ 160), at most once per 5 s per client; `near` is the direction and distance of the nearest walker beyond my view set, or `null`. `dir` is one of `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw` (north is −z, east is +x, Facts): with `a = atan2(dx, −dz)` in degrees from north, clockwise, in [0, 360), the octant is `round(a / 45) mod 8`, so `n` covers [337.5, 22.5). `m = max(100, round(d / 100) × 100)` with `d` in metres, so a walker under 150 m away shows as 100 m. `welcome` carries the first `count`. After that, a client is owed a new `count` when `n` or `near` changes; the DO sends it with a flush, at most once per 5 s per client, and when a count is owed with no flush coming it sets one timeout (2d). Two visitors in an empty city can find each other.

#### 4d. Invite rooms

- DO `braga~<code>`, cap 8. Free text and voice are on in every invite room at every step (5).
- The open-room DO mints a code on `{ t: 'invite' }` (limits in 6e: 3 per connection, 6 per network hash and 20 per city an hour) with `mintInvite(SOCIAL_SECRET, now, ttlMin)`: `code` = 8 random characters + the end time in minutes since the epoch (5 characters) + 8 characters of `HMAC(SOCIAL_SECRET, random|end)`, 21 characters, all from the 31-letter alphabet `abcdefghjkmnpqrstuvwxyz23456789`. Encoding: `end = ceil(now / 60,000) + ttlMin` (whole minutes, rounded up; `exp = end × 60,000`), written in base 31 with 5 digits, most significant first (31^5 minutes is about 54 years); a random character is `alphabet[byte % 31]` of one random byte; an HMAC character is `alphabet[byte % 31]` of the first 8 HMAC bytes; `random|end` is the 8 random characters, a `|` and the 5 end characters, as UTF-8. `ttlMin` is 1,440 (24 h) unless the var `INVITE_TTL_MIN` sets it; only the checks of 12c set it, to 1. So a code lives 24 h to 24 h 1 min.
- The Worker checks the code (2b): a forged or ended code gets 4011. At `exp` the room ends for everyone inside it: the alarm closes every socket with 4011 (2d), and as a backstop the core closes a connection with 4011 when it gets a message at or after `exp`. The client needs no timer of its own: 4011 is its "This invite has ended." path (11d).
- **No owner controls in v1** (Non-goals). In a room of at most 8, each walker can block a stranger, which hides both of them from each other in pose, text and voice (6d); 3 reports from 3 networks ban the stranger for 30 minutes; the inviter can leave and make a new link for the friends. A leaked link stays usable until `exp` (6d, what remains possible).
- Flows (link, join, leave, "Go there"): 7b.

#### 4e. Sharding

Past 160 in one city is out of v1. If `/stats` shows a peak over 120, the v2 step is a fixed grid of DOs (one per 500 m tile) with neighbour-tile subscription, designed then.

### 5. Rollout and the B2 and B3 tension

The owner asks for open proximity talk. The next-program review asked for a visitor figure before public social; its accepted resolution narrows B2 to "Public rooms wait for analytics numbers" and allows free text and voice only in invite rooms (B3). The build and the public launch are separate steps:

| Step | Who sees it | Open room | Invite rooms | Switches |
|---|---|---|---|---|
| **G0, build and trial** | only visitors with `?social=1` | presence, phrases, reactions | presence, phrases, reactions, free text, voice | client `?social=1`; `SOCIAL_ON: "1"`, `OPEN_TALK: "0"` |
| **G1, public** | every walker | presence, phrases, reactions | same as G0 | the `?social=1` check is removed (one line); `OPEN_TALK: "0"` |
| **G2, open talk** | every walker | adds free text and voice | same | `OPEN_TALK: "1"` |

The client learns what it may offer from `welcome.caps` (`text`, `voice`): in the open room both equal `OPEN_TALK === '1'`; in an invite room both are true. The switches live on the server only.

- G0 and G1 follow both accepted resolutions. G1 is the first public step (the open room shows to every walker), so it waits for analytics numbers, as the B2 narrowing asks. G2 changes the B3 resolution: it opens free text and voice to strangers in the open room. That is the owner's request of 2026-11-28, not compliance with the review, and it waits for the G2 criteria below. Owner trials of free text and voice in G0 run in invite rooms.
- **Before any non-local deploy (G0 included)**: the owner names the controller for the privacy line (owner decision 1), because G0 already processes network hashes and relays voice.
- **G1 needs**: (a) a visitor figure: Vercel Web Analytics on (owner decision 3) for at least 14 days, and the daily visitors to `/play` (the walk entry) written in `claude-progress.md`; any number meets the gate, because the gate is that a number exists (B2), not a threshold; (b) the owner is the moderator by default and gets reports in the Telegram chat; (c) all phases' checks pass; (d) one week of G0 trials with no open safety fault.
- **G2 needs**: (a) the open room's `/stats` shows a daily peak of 5 or more active walkers on at least 7 of 14 G1 days (below that, open voice would rarely find anyone and the risk buys nothing). `peak` counts only walkers with an accepted pose in the last 2 minutes, so idle and background tabs do not count (6h). G0 days do not count. The owner's own sessions open with `&stats=0`; the client sends `hello.stats: false` and the DO leaves them out of `peak` and `sessions`. This trusts honest clients only, which is all the owner's own sessions need; a modified client can still inflate the figure, so the owner reads it next to the Web Analytics visitors. `check:social` never runs against production (12c). (b) A named moderator who reads reports within 24 h; (c) G1 ran 14 days; (d) the kill switch was tested once on production, the emergency path included (2f).
- Invite rooms are the answer to "there are no visitors": people the visitor invites are there by definition. They are the fallback at every step.

### 6. Safety

#### 6a. Threat model

| Threat | Rule |
|---|---|
| A client lies about its position to read chat or hear voice elsewhere | The DO decides proximity from positions it checks (6c). Text, pairs and signals go only to walkers the DO places near. A listener must stand visibly in the place it listens to. |
| A client teleports around to scan | One accepted jump per 10 s, 5 s of settling with no chat and no voice after it, and 5 jump attempts in 60 s close the socket (6c). |
| Harassment in text | Preset phrases by default; free text only per section 5; filter; rate limits; mute, block, report. |
| Harassment in voice | Voice cannot be word-filtered. Voice is opt-in, off by default, 16+ declaration, open-room voice only at G2. Mute and block act at once (gain 0, then `unpair`). Report sends the recent text only, never audio. |
| Contact with minors (grooming) | Free text drops links, e-mail addresses, handles and phone numbers (6b). No private messages: everything said is heard by everyone near. Report reason "A child is at risk". |
| A leaked invite link | Anyone with the link joins a room with free text and voice. The code ends after 24 h for everyone inside (2d), the room holds 8, each walker can block, the inviter can leave and make a new link, and the filter and report still apply. |
| IP address leak to strangers | TURN relay only; no host or server-reflexive candidates leave the browser. |
| Spam, floods and quota exhaustion | Per-connection and per-network limits (6e); close 4008 or 4029. On Workers Paid a flood from many networks raises the bill and stops no service (2e, Risks). |
| TURN credential harvesting | Credentials only for a live pair, TTL 30 min, 4 mints per connection and 64 per network hash per hour (3b); the owner sets a Cloudflare usage notification (Owner actions). |
| Forged identity headers | The Worker builds the DO request from a new `Headers` object and always sets `x-social-net` and `x-social-room` itself (2b). |
| Idle sockets that fill the cap | The client closes after 5 minutes hidden; the DO closes a connection with no message for 15 minutes (6e). |
| Ban evasion | See 6d: what remains possible. |

#### 6b. Text

- Preset phrases and reactions (7c) for everyone at every step. A phrase travels as its id; each receiver reads it in their own language with the Portuguese line under it (pt-PT learning touch).
- Free text where `caps.text` is true. Where it is false, the client shows no text field; a text `say` from a modified client is dropped and counted as a violation (6e), with no notice. `filterText` (11b) works on four forms of the same message:
  - the delivered text: NFC, `CONTROL` to a space, `FORMAT` (bidi and zero-width) removed, spaces collapsed, trimmed. Length 1 to 140 code points of this form; one line. Receivers get this form.
  - `light(s)`: the delivered text in NFKC and lower case.
  - `digits(s)`: `light(s)` with `o→0`, `i→1`, `l→1`, for the phone rule only.
  - `normalise(s)`: `light(s)`, diacritics stripped (NFD, drop U+0300–U+036F), `0→o 1→i 3→e 4→a 5→s 7→t @→a $→s`, runs of 3+ equal letters collapsed to 2.
- `filterText` refuses, with a reason:
  - `link`: `LINK` or `MENTION` of `api/_coder-core.js` matches `light(s)` (any scheme, `www.`, `t.me`, about 40 TLDs, `@name`).
  - `contact`: an e-mail pattern, or 7+ digits with only spaces, dots, dashes and parentheses between them, in `light(s)` or in `digits(s)`.
  - `word`: an entry of any of the three lists matches a whole word (tokens split on `[^\p{L}\p{N}]+`) of `normalise(s)`, or, for entries marked `strict`, a substring of `normalise(s)` with spaces, dots, hyphens and underscores removed.
- A refused message goes nowhere. For `link`, `contact` and `word`, only the sender gets `notice: 'filtered'` and the line "Not sent: these words, links and numbers are not allowed here." The sender's own bubble does not show it. No shadow filter: the visitor learns the rule. The client prevents `empty` and `long`: the send button is disabled for an empty field, and the field's `input` handler cuts the text at 140 code points of the delivered form. A modified client that sends them anyway gets the message dropped and a violation (6e), with no notice.
- Blocklist source: LDNOOBW lists for en, pt, ru (CC BY 4.0), plus a short own list of slurs and sexual terms, reviewed by the owner and the pt-PT reviewer. The file states its source and date. Every message is checked against all three lists, whatever its language.
- False-positive cases that must pass (unit test list): en "Scunthorpe", "assistant", "classic", "therapist", "cocktail"; pt "computador", "disputa", "Onde é a Sé?", "Rua do Souto 12"; ru "употреблять", "страхуйте", "оскорблять". Leet cases that must fail: a phone number written with `o` for 0 and `l` for 1; `j0ao@gmail.c0m`; a spaced `strict` word.
- `strict` entries must not hit the must-pass list. `normalise` strips й to и, so "страхуйте" becomes "страхуите", and its substring "хуи" would match a `strict` entry for that root. So the entries of that ru root are whole-word only, not `strict`, and a unit test checks that no `strict` entry is a substring of a normalised must-pass word (with spaces, dots, hyphens and underscores removed, as the `strict` rule does).

#### 6c. Position checks (server)

- A pose is valid when `x`, `z`, `yaw` are finite numbers and `x`, `z` are inside the city's sanity box (`cities.js`). Otherwise it is dropped and counted as a violation.
- Speed, over a window: the reference is the oldest accepted pose of the last 2 s (or the last accepted pose when none is older). With `t` the server receive time, the budget is `15 m/s × max(t − t_ref, 0.25 s) + 3 m`. A pose within the budget is a step and is accepted. 15 m/s is the scooter boost (11 m/s) plus slack; the window and the 0.25 s floor absorb poses that arrive bunched.
- Over the budget is a jump (a new walk start, "Go there", a teleport). A jump is accepted when no jump was accepted in the last 10 s. After an accepted jump the walker settles for 5 s: it is drawn and shown to others, but gets no `said`, sends no `said` (its `say` gets `notice: 'settling'`), and has no voice pairs. A `voice on` while settling is stored (3d). When settling ends, a due task (2d) runs pairing and the view sets for that walker, so a walker that stands still gets its pairs without sending anything.
- A jump within 10 s of the last accepted jump is ignored: the DO keeps the old position and holds the ignored pose (`held` in the attachment, the newest one only). An ignored pose within the budget of the previous ignored pose continues the same attempt; any other ignored pose starts a new attempt. When 10 s have passed since the last accepted jump, the held pose is accepted as a jump (the walker re-syncs), by the next pose or by a due task at that moment (2d), whichever comes first. So a walker that jumps and then stands still re-syncs at 10 s. This also covers a walk start on a lingering socket, where `start()` can snap the walker to a lane (Facts) and the client does not know it jumped. 5 attempts within 60 s close the connection with 4008.
- So an honest double jump (walk start, then "Go there" 3 s later) is one attempt: others see the walker at the old place for up to 10 s, then at the new one. A scanner that jumps to a new place every 200 ms makes 5 attempts in 1 s and is closed.
- The first pose after `hello` is never a jump, but it starts a settling period, and it counts as an accepted jump for the 10 s window. So a jump in the first 10 s after `hello` is ignored and starts an attempt.

#### 6d. Mute, block, report

- **Mute** (client only): hides the walker's bubbles and sets its voice gain to 0 for me. The other walker does not know. Kept in `sessionStorage` by id for the session.
- **Block** (client and server): `{ t: 'block', id }`. The DO stores the id and, for 30 minutes, that connection's network hash in my attachment. From then on, in both directions: no pose, no `join`, no `said`, no pair; the other walker gets `leave` for me and no notice. The network part applies only to new connections from that hash that arrive without a valid resume key, so a family on the same Wi-Fi is hidden for 30 minutes at most. My client resends its blocked ids in `hello` after a reconnect.
- **Report**: `{ t: 'report', id, reason }`, reason in `abuse | sexual | spam | child | other`. The DO sends one plain-text Telegram message to the owner's chat with `telegram()` of `api/_telegram.js` (5 s timeout, no retry; no `parse_mode`, previews off). Every visitor-made part of the text goes through `safeText` of `api/_report-core.js` (`#` → `＃`):

  ```text
  [social] braga · open · child
  reported: Coruja Azul 27 (id 4f9k2m)  by: Raposa Verde 41
  cell 12,-3 · 2026-11-28 18:04 UTC · version <VERSION, or "dev">
  last lines of the reported walker (at most 5, at most 5 min old):
  > …
  ```

  No IP address, no network hash, no position beyond the cell. Each connection holds its own last 5 text lines in its attachment for 5 minutes only for this; phrases are logged as their English text.
- Telegram limits: one budget per city, at most 20 report messages an hour, a fixed-window counter in the open-room core (6e). The open-room core sends its own reports through `relayReport(text)`. An invite-room DO does not call Telegram: its `fx.telegram(text)` posts the text to the open-room DO of its city (`env.ROOM.get(env.ROOM.idFromName(city)).fetch('https://room/report', { method: 'POST', headers: { 'x-social-room': <open room> }, body: text })`, 2b), whose `/report` path calls `relayReport` and answers 200 with `{ "sent": true }` or `{ "sent": false }`; the invite DO's `fx.telegram` reads any other status, or a failed fetch, as `false`. The counter lives in the open-room core's memory, so the budget holds while the open-room DO is awake; after hibernation it starts at 0 (2d). `relayReport` counts `stats.reports`; over the cap, or when Telegram fails, no message goes out and `stats.report_fail` counts it. The report still counts for the automatic ban in its own room, and the reporter sees the same thanks line in every case.
- **Automatic ban**: reports against one connection from 3 different network hashes within 10 minutes (kept in the target's attachment, one entry per network hash with its latest time) close that connection (4004) and ban its network hash from this room for 30 minutes (SQLite `bans(net, until)`, rows deleted when read after `until`). The reporter limit is 3 reports a connection per 10 minutes.
- **Kill switches**: `SOCIAL_ON: "0"` stops all connects and drops every socket; `OPEN_TALK: "0"` turns off open-room text and voice. Both by "edit, commit on `main`, deploy from a clean `main`", or the dashboard emergency path (2f).

What remains possible (review M3): a visitor who changes network (mobile data, VPN) gets a new hash and a new id, so a block or ban does not follow them. The network hash changes at 00:00 UTC, so a block's network part or a ban can end early at the day rollover. A visitor can say something abusive in voice before the listener mutes. A group with 3 networks can get an innocent walker banned for 30 minutes. Mobile carrier NAT puts unrelated people on one /24, so a ban or a block's network part can hit them. A self-declared 16+ is not checked. A phone number or e-mail spelled out in words ("nove um dois…", "joao at gmail"), and Cyrillic letters that look Latin, pass the filter. A leaked invite link opens one room of 8 to strangers until its code ends (24 h); nobody can close it early, so the friends block the stranger or move to a new link (4d). We accept these for v1 because there are no private channels, every walker is visible where it talks, open voice waits for G2, and the owner reads every report.

#### 6e. Rate limits (per connection unless noted)

| Message | Limit | Over the limit |
|---|---|---|
| `hello` | first message, within 5 s of open (a due task 5 s after `open`, 2d) | close 4001 |
| `p` | 5 a second (the client sends at most 4) | dropped; 3 seconds over in 10 s → close 4008 |
| `say` | 1 per 2 s, 8 a minute | `notice: 'slow'` |
| `sig` | 60 per 10 s per pair, 8 kB each | dropped, violation |
| `block` | 20 per session | ignored |
| `report` | 3 per 10 min | ignored, `notice: 'slow'` |
| `invite` | 3 per hour; also 6 per network hash and 20 per city (the open-room DO) per hour | ignored, `notice: 'slow'` |
| `ice` (re-mint request) | 1 per 20 minutes; only with a live pair | ignored |
| TURN mints | 4 per connection per hour, 64 per network hash per hour (3b) | no new pair or no re-mint, `notice: 'voice-off'` |
| report messages to Telegram | 20 per city per hour, in the open-room core (`relayReport`) | counted, not sent (6d) |
| connects, per network hash | 40 a minute; open room only: 32 open at once | refused with 4029 at `admit` |
| all messages, per network hash | 600,000 an hour | the connection whose message crosses the cap is closed with 4029, and so is each later sender from that hash in the same window; silent sockets stay; `admit` refuses the hash until the window ends |
| no message at all | 15 minutes | close 4012 (idle), swept on `admit` and on each flush |
| any message | 8 kB; unknown `t` | dropped, violation; 10 violations → close 4008 |

- **Mechanism.** Every limit is a fixed-window counter in `room-core.js`: per key, `{ start, n }`; a hit with `now − start ≥ windowMs` resets to `{ now, 1 }`, else `n += 1`; over `limit` it refuses. Each check is O(1) in time and memory, whatever the limit, so the 600,000 hourly cap costs the same as the 1-second one. A fixed window lets up to 2 × `limit` through across a window edge; these limits are brakes, so that is accepted. `createRateLimiter` of `api/_coder-core.js` is not used in the Worker: it keeps one timestamp per hit (Facts), O(limit) per call. The `p` rule uses two counters: one for `p` in the current 1 s window (limit 5), and one for "seconds over the limit" in a 10 s window, raised once in each 1 s window in which the first counter refused; at 3 the connection closes with 4008. Phase 1's `--bots 200` run measures the CPU with these counters.
- **Shared networks.** A family, a café or a school class is one network hash. The per-connection limits are the main brake; the per-network numbers are sized so one class fits. A Portuguese school class has at most 28 pupils (2º and 3º ciclo; a class with pupils with special needs is smaller), so 32 open connections at once is a class plus its teachers, and it is 20 % of the 160 cap, so at least 5 networks are needed to fill the room. 40 connects a minute lets that class join at once and reconnect once after a deploy. 600,000 messages an hour is sized on the per-connection `p` limit, not on average movement: 32 walkers × 5 `p` a second × 3,600 s = 576,000, plus 4 % for `say`, `sig` and the rest. A class that walks all the time sends 32 × 4 × 3,600 = 460,800 and stays under it, so it acts as a flood trigger only. Unit test: 3 honest walkers that move for an hour on one hash stay open; 32 walkers that send `p` at 4 Hz for an hour stay open as well; the 33rd connect gets 4029.
- **Idle sockets.** The client closes its socket with 1000 after the tab is hidden for 5 minutes (11d). While the walk is active and the tab is visible, the client sends one unchanged `p` every 60 s even when the walker stands still (9a), so a present walker, for example two people in a voice call, is never idle and counts as active for `peak`. The DO closes a connection with no message of any kind for 15 minutes with 4012: a frozen, throttled or broken tab. That costs 160 messages a minute at the cap, 8 billed requests.

#### 6f. Names

`<animal> <colour> <nn>`, pt-PT words for every language (one name per walker, and it teaches two words): animals Andorinha, Gaivota, Coruja, Raposa, Lince, Golfinho, Melro, Pardal, Esquilo, Ouriço, Cegonha, Lontra; colours that do not change with gender: Azul, Verde, Laranja, Lilás, Turquesa; `nn` 10–99. That gives 5,400 names. The DO picks the name on join and skips names in use in the room; a reconnect with a valid resume key keeps it.

#### 6g. Minors and the 16+ declaration

Free text and voice ask once per session for "I am 16 or older" (a checkbox in the consent sheets, 7b). The client keeps it in `sessionStorage` (`braga-social-v1.ack16`) and sends it in every `hello` (`ack16: true`), so each new connection of the session (reconnect, deploy, invite switch, resume) carries it. The server keeps `ack16: true` on the connection when the `hello`, a `voice` or a text `say` carries it. A text `say` or a `voice on` without it is refused with `notice: 'ack16'`: the text goes nowhere, `voice` stays false, and the client clears its stored flag and opens the consent sheet again (no new string). Nothing checks the age. Phrases and reactions need no declaration. The owner checks this rule with counsel before G1 if a city body adopts the map.

#### 6h. Privacy

- What exists, and for how long:
  - In the DO memory and the connection's attachment (Cloudflare storage tied to the open socket), for the connection's life: id, random name, network hash, position, voice flag, blocks, the last 5 text lines (each kept 5 minutes) and the report counts against it.
  - A network hash also sits in other walkers' attachments while it matters: in a blocker's `blockedNets` for 30 minutes, and in a reported walker's `reports` for 10 minutes. Each attachment write drops ended entries, and the DO writes each attachment at least every 5 minutes (2d). So a hash lives while its connection lives and at most about 35 minutes after.
  - SQLite `resume(k, id, name, until)`: a random resume key, the id and the random name, until 10 minutes after the last write (8), so a reload keeps them. The DO alarm deletes ended rows within seconds of `until` (2d).
  - SQLite `bans(net, until)`: a network hash and an end time, 30 minutes, in every room. The same alarm deletes ended rows.
  - SQLite `stats` in the open-room DO only: `stats(day TEXT PRIMARY KEY, peak INT, sessions INT, full INT, reports INT, report_fail INT, bans INT, invites INT)`, numbers only. Written with `INSERT … ON CONFLICT(day) DO UPDATE`: `stat('peak', n)` keeps the larger of the stored value and `n`; every other `stat(field, n)` adds `n`. `sessions` +1 on each welcome; `peak` with `n` = connections that had an accepted pose in the last 2 minutes and did not send `stats: false`, counted on each flush and welcome; the core keeps today's peak in memory and calls `stat('peak', n)` only when `n` is above it, so a busy room writes a few rows a day, not one per flush (after hibernation the memory starts at 0, and the larger-value rule keeps the row right); `full` on 4003; `reports`, `report_fail`, `bans`, `invites` on their events. The first write of a day deletes rows older than 90 days. Invite DOs write no `stats`; `invites` counts them.
  - SQLite `meta(city, kind, code, exp)` in every room DO: no personal data. In an invite room it lives until the code ends (`deleteAll` at `exp`, 2d); in the open room it stays.
  - Telegram: report messages, until the owner deletes them (same rule as public reports).
  - Nothing else: no chat log, no audio anywhere (audio is DTLS-SRTP encrypted end to end through TURN), no IP address in our code (`index.js` removes `CF-Connecting-IP` before the DO).
- Logs: Workers observability off in `wrangler.jsonc`. `console.log` lines carry counts and close codes only. Cloudflare's edge sees IP addresses as the processor for transport.
- Processors: Cloudflare (Worker, DO, TURN), Telegram (reports). Vercel serves the page only.
- No cookie, no `localStorage`. `sessionStorage` key `braga-social-v1`: `{ resume: { [room]: key }, ack16, muted[], blocked[] }` (`room` is `open` or the invite code, so each room keeps its own resume key), gone when the tab closes.
- The privacy line shows in the People panel and in the consent sheets (7c).

### 7. UI

#### 7a. Placement (walk mode only)

| Element | Desktop | Phone (`pointer: coarse` or width ≤ 600 px) |
|---|---|---|
| Social column: People (with count badge), Chat, Mic | right edge, `right: 16px`, vertical centre, 44 px round buttons, 8 px gap (about 150 px tall); the desktop compass is bottom-left, clear | `right: 12px`, vertical centre; clear of `.walk-report` (top 68–112 px), `.sm-bar` (centred, top 74 px), the bottom-centre prompts and the stick (bottom-left). At 900 px wide or less, `body.is-walk.is-social .instruments { display: none }`: the compass moves to this right edge there (Facts) and overlaps the column at 390×844 (compass y 484-528, column about y 347-497) and at 844×390 (y 194-238, column about y 120-270). At 844×390 no other part of the right edge holds the 150 px column: 82 px are free between `.walk-report` (ends at 112 px) and the compass, and about 136 px between the compass and `.attribution`. Trade-off, accepted: while social is on, a phone walker loses the heading compass (in walk mode it shows the walker's heading, Facts). The walk view still shows where the walker faces; the direction words of the count line ("north-east") have no on-screen north on phones. While a mission talk is open, `body:has(.sm-dialog:not([hidden])) .social-col { display: none }` hides the column: the full-width dialog (`src/street-missions.css:11`, `bottom: 150px`, line 41) can reach the column's height at 390×844 with a long line |
| Chat panel (log, phrase chips, text field) | right, `right: 72px`, `top: 168px` (under `.walk-report`, which ends at 112 px, and `.sm-bar`, which ends at about 155 px), width 320 px, `max-height: max(220px, min(44vh, calc(100vh - 468px)))`, so its bottom stays at least 300 px above the screen bottom, over `.sm-dialog` (at least 176 px tall at `bottom: 110px`, `src/street-missions.css:10-16`, so its top is 286 px or more from the bottom), `.bc-prompt` and `.walk-place`; at 1024×768 it spans y 168-468. Below 688 px of height the 220 px floor wins and the panel can cover an open `.sm-dialog`; accepted, step j sizes are 768 px tall or more | bottom sheet, full width, its bottom edge 18 px above the screen bottom (or above the keyboard, `visualViewport`), so the ODbL `.attribution` line stays visible under it. `max-height: min(60dvh, calc(var(--vvh) - 186px))`, where `social.js` sets `--vvh` from `visualViewport.height` on each `resize` of the visual viewport, and 186 px is the 18 px bottom gap plus the 168 px top line of the desktop panel (under `.sm-bar`); at 844×390 that is 204 px. Inside, the header row keeps 44 px and the text field and its send button keep 48 px; the log takes what is left down to 64 px; below that the log hides first, then the phrase chips. While a sheet is open, `body.is-social-sheet` hides `.social-col`, `.walk-stick`, `.walk-hint`, `.walk-place`, `.sm-prompt`, `.sm-dialog`, `.bc-prompt` and `.guide-fab`. So the column never sits under the sheet, and the sheet's own "Close" button is the close path on a phone (no Escape key) |
| People panel (list, Mute, Block, Report, Go there, Invite, Leave, count line, "Try again", privacy line) | same place as the chat panel; one panel open at a time | same bottom sheet |
| Panel header (both panels, class `.social-panel`) | a header row with the panel title and a "Close" button (`Закрыть`, reused, 7c), 44 px tall | same, at the top of the sheet |
| Name tags | DOM labels over the 8 nearest walkers within 40 m, projected each frame, opacity by distance, a mic glyph when in voice, a ring when speaking | same, 12 px font |
| Bubbles | over the speaker's tag, 6 s, 2 lines, at most 8 on screen | same |
| Count and hint line | under the People button: "Walking now: 3 · the nearest is 300 m away, north-east" | inside the People panel only |
| Consent and report sheets | native `<dialog>` with `showModal()` (the key dispatcher already skips `dialog[open]`) | same |

- z-order: the social root is `position: fixed; z-index: 30`, the walk HUD's layer, added after `.walk-hud` in the DOM. `.walk-hud` exists only after the first walk (Facts), so `installSocial` creates the social root on the first walk start, not at page load, and appends it to `body` then. `body.is-social` is set while the root exists. Tags and bubbles 29 (under every HUD button). `.sm-root` (40) and `.bc-panel` (60) stack above the social root by design: the mission banner crosses the column for a few seconds, and the open coder panel covers it (on phones as a full-width sheet). Dialogs are native.
- Keys in walk mode. `installSocial` adds one `keydown` listener on `window` when `main.js` calls it at line 768, before the dispatcher listener at line 1533 exists; listeners run in the order they were added, so social sees each key first. The listener returns at once when `e.defaultPrevented`, a `dialog[open]` exists, focus is in an input, textarea, select or contenteditable, or `getWalk()?.active` is false. Then:
  - Enter: when focus is on a `button` or `a`, do nothing (the native click runs). Else open the chat panel, focus the field, `preventDefault()`.
  - M: only when `!e.repeat` and no Ctrl, Meta or Alt is held (as the walk handler does, `src/walk.js:564-565`): toggle the mic (3d), `preventDefault()`.
  - Escape: when a social panel is open, close it and `preventDefault()`, so the walk does not end. With no panel open, do nothing: the walk ends as today. The mission listener (`src/street-missions.js:371-384`, added on walk start) does not read `defaultPrevented`, so an Escape that closes a social panel during a mission talk also ends that talk (`hush()`). Accepted: both are "close" actions, and the visitor can talk again with E.
  - Escape in the text field closes the panel through the field's own handler (the dispatcher skips inputs, `src/main.js:1537`).
  - `preventDefault()` makes the dispatcher return at `src/main.js:1534`, so `walk.onKey` never sees a key that social handled. All three keys are handled this way.
- Tapping a name tag opens that walker's row in the People panel.
- The column shows only when `walk.active` and the state is `open` (after `welcome`, 11d). While connecting, nothing shows, so a server that is down never flashes the column. After a 4003, or when a retry series stops (11d), the column shows the People button alone; its panel holds the line of that close and "Try again". The lines of 11d also show once as a short toast over the column's place.
- `check-social` asserts the placement (12c, step j).

#### 7b. Flows

- **Voice consent** (first mic tap in the session): `<dialog>` with the title "Voice nearby", the voice text, the privacy line, the "I am 16 or older" checkbox, "Turn on the microphone" (disabled until the box is checked) and "Cancel". Confirm runs 3d step 1.
- **Text consent** (first focus of the text field where `caps.text`): the same dialog with the title "Write to people nearby", the privacy line, the checkbox, "Continue" (a new key, Facts) and "Cancel". Without consent the field stays closed and the phrase chips still work. The `ack16` goes with the first text `say` and in every later `hello` (6g).
- **Invite a friend** (People panel, open room only): the client sends `invite`. On `invite { code, exp }` it builds the link from the page origin: `location.origin + '/play?social=1&room=<code>&lang=<lang>#walk'` (in production that is `https://braga-3d.com/play?…`; on `localhost:5471` it stays local). It keeps the link in `state.inviteUrl` (11e), copies it with the clipboard API and shows "Link copied:" and the link (without the clipboard: "Copy this link:" and the link). Then it switches room (11d `switching`): `history.replaceState` adds `room=<code>` to the current URL, it closes its socket with 1000, and connects to the invite room. The walker stays where it stands; the first pose in the new room is not a jump.
- **Joining**: a page with `room=` connects to that invite room on walk start. On 4011 (at connect, or at `exp` while inside) it shows "This invite has ended.", removes `room` with `history.replaceState`, and connects to the open room once.
- **Removed** (4004 in an invite room, a ban after 3 reports, 6d): it shows "You were removed from the room.", removes `room` with `history.replaceState`, and connects to the open room once. A 4004 in the open room (a ban) ends social for this page session.
- **Leave the room** (People panel, invite room): `replaceState` removes `room`, then the `switching` path to the open room.
- **"Go there" timer**: the client starts its own 10 s timer at its walk start, at each room switch and at each "Go there" (the server does not send the settling state); the button is disabled while it runs.
- **Go there** (People panel, invite rooms only): disabled while the "Go there" timer runs (so an honest client rarely makes a jump attempt; when it does, the DO re-syncs it at 10 s, 6c). On tap: if `walk.riding`, `walk.dismount()`; then `p = walk.freeNear(x, z, 4)` around the point 2 m behind the target, `(x − 2 sin yaw / mpu, z + 2 cos yaw / mpu)` in world units (forward is `(sin yaw, −cos yaw)`, Facts); if `p` is `null`, show "No street near this point. Choose another place." (exists); else `walk.teleport(p.x, p.z)`. The DO treats the move as a jump (6c).

#### 7c. Strings (Russian key → pt-PT, en)

All pt strings are pt-PT and join item 4's `check:pt` pass and the pt-PT reviewer's read. Rows marked "(exists, reused)" are already in `src/locales/ui.js`.

| ru key | pt-PT | en |
|---|---|---|
| Гулять вместе | Passear juntos | Walk together |
| Люди рядом | Pessoas por perto | People nearby |
| Сейчас гуляют: {n} | A passear agora: {n} | Walking now: {n} |
| ближайший — в {m} м, {dir} | o mais próximo está a {m} m, a {dir} | the nearest is {m} m away, {dir} |
| север · северо-восток · восток · юго-восток · юг · юго-запад · запад · северо-запад (8 keys) | norte · nordeste · este · sudeste · sul · sudoeste · oeste · noroeste | north · north-east · east · south-east · south · south-west · west · north-west |
| Чат | Conversa | Chat |
| Фразы | Frases | Phrases |
| Написать… | Escrever… | Write… |
| Отправить (exists, reused) | Enviar | Send |
| Писать людям рядом | Escrever a quem está por perto | Write to people nearby |
| Далее | Continuar | Continue |
| Отмена (exists, reused) | Cancelar | Cancel |
| Закрыть (exists, reused) | Fechar | Close |
| Голос | Voz | Voice |
| Голос рядом | Voz por perto | Voice nearby |
| Вас слышат люди, чьи герои стоят рядом с вашим (до 25 м). Чем ближе, тем громче. Мы не записываем и не храним голос. Он идёт через зашифрованный ретранслятор Cloudflare. Лучше в наушниках. | Ouvem-no as pessoas cujas personagens estão perto da sua (até 25 m). Quanto mais perto, mais alto. Não gravamos nem guardamos a voz. A voz passa por um retransmissor cifrado da Cloudflare. É melhor usar auscultadores. | People whose walkers stand near yours (up to 25 m) hear you. The closer they are, the louder. We do not record or keep your voice. It goes through an encrypted Cloudflare relay. Headphones work best. |
| Мне 16 лет или больше | Tenho 16 anos ou mais | I am 16 or older |
| Включить микрофон | Ligar o microfone | Turn on the microphone |
| Выключить микрофон | Desligar o microfone | Turn off the microphone |
| Микрофон включён | Microfone ligado | Microphone on |
| Нет доступа к микрофону (exists, reused) | Sem acesso ao microfone | No access to the microphone |
| Голос не подключился. | Não foi possível ligar a voz. | Voice could not connect. |
| Голос выключен. Нажмите на микрофон, чтобы включить снова. | A voz foi desligada. Toque no microfone para a ligar de novo. | Voice stopped. Tap the microphone to turn it back on. |
| Без звука | Silenciar | Mute |
| Вернуть звук | Voltar a ouvir | Unmute |
| Заблокировать | Bloquear | Block |
| Вы больше не видите и не слышите друг друга. | Deixam de se ver e de se ouvir. | You no longer see or hear each other. |
| Пожаловаться | Denunciar | Report |
| Что случилось? | O que aconteceu? | What happened? |
| Оскорбления | Insultos | Abuse |
| Сексуальное содержание | Conteúdo sexual | Sexual content |
| Спам | Spam | Spam |
| Угроза ребёнку | Perigo para uma criança | A child is at risk |
| Другое | Outro | Other |
| Спасибо. Автор карты получит жалобу. | Obrigado. O autor do mapa vai receber a denúncia. | Thank you. The map's author will get the report. |
| Не отправлено: такие слова, ссылки и номера здесь нельзя. | Não enviado: aqui não são permitidas estas palavras, ligações nem números. | Not sent: these words, links and numbers are not allowed here. |
| Слишком часто. Подождите немного. | Demasiado depressa. Espere um pouco. | Too fast. Wait a moment. |
| Вы только что пришли. Подождите пару секунд. | Acabou de chegar. Espere uns segundos. | You just arrived. Wait a few seconds. |
| Сейчас здесь слишком много людей. Вы гуляете один. | Agora há demasiadas pessoas aqui. Continua a passear sem companhia. | There are too many people here now. You walk alone. |
| Совместная прогулка сейчас недоступна. | O passeio em conjunto não está disponível agora. | Walking together is not available now. |
| Попробовать снова | Tentar de novo | Try again |
| Пригласить друга | Convidar alguém | Invite a friend |
| Ссылка скопирована: (exists, reused) | Ligação copiada: | Link copied: |
| Скопируйте ссылку: (exists, reused) | Copie a ligação: | Copy this link: |
| Приглашение больше не действует. | Este convite já não é válido. | This invite has ended. |
| Вас убрали из комнаты. | Foi retirado da sala. | You were removed from the room. |
| Выйти из комнаты | Sair da sala | Leave the room |
| Подойти | Ir até lá | Go there |
| Здесь нет улицы рядом. Выберите другое место. (exists, reused) | Não há rua aqui perto. Escolha outro local. | No street near this point. Choose another place. |
| Совместная прогулка показывает вашего героя, случайное имя и то, что вы говорите людям рядом. Мы не храним чат и голос. Если на вас пожалуются, автор карты получит ваши последние строки чата. Чтобы останавливать нарушения, мы храним закодированный адрес вашей сети, пока вы на связи, и не больше часа после. Связать его с адресом можем только мы, с нашим ключом. | O passeio em conjunto mostra a sua personagem, um nome ao acaso e o que diz às pessoas por perto. Não guardamos a conversa nem a voz. Se alguém o denunciar, o autor do mapa recebe as suas últimas linhas da conversa. Para travar abusos, guardamos uma forma codificada do endereço da sua rede enquanto está ligado e até uma hora depois. Só nós, com a nossa chave, a podemos associar a um endereço. | Walking together shows your walker, a random name and what you say to people near you. We do not keep chat or voice. If someone reports you, the map's author gets your last chat lines. To stop abuse we keep a coded form of your network address while you are connected and for up to one hour after. Only we can link it to an address, with our key. |

Preset phrases (`worker/src/phrases.js` ids; texts in `ui.js` under the ru key):

| id | ru chip key | ru shown | pt-PT | en |
|---|---|---|---|---|
| `hello` | Привет! | same | Olá! | Hello! |
| `morning` | Доброе утро! | same | Bom dia! | Good morning! |
| `afternoon` | Добрый день! | same | Boa tarde! | Good afternoon! |
| `evening` | Добрый вечер! | same | Boa noite! | Good evening! |
| `thanks-m` | Спасибо! (м.) | Спасибо! | Obrigado! | Thank you! |
| `thanks-f` | Спасибо! (ж.) | Спасибо! | Obrigada! | Thank you! |
| `together` | Пойдём вместе? | same | Vamos juntos? | Shall we walk together? |
| `follow` | Иди за мной! | same | Segue-me! | Follow me! |
| `wait` | Подожди меня! | same | Espera por mim! | Wait for me! |
| `look` | Посмотри! | same | Olha para isto! | Look at this! |
| `beautiful` | Как красиво! | same | Que bonito! | How beautiful! |
| `sorry` | Извини! | same | Desculpa! | Sorry! |
| `yes` | Да | same | Sim | Yes |
| `no` | Нет | same | Não | No |
| `bye` | До встречи! | same | Até logo! | See you later! |

Display rule: a chip shows `t(chip)`. A bubble's main line shows `said` in ru and `t(chip)` in pt and en; the line under it shows `messages[chip][0]` (the pt-PT form) and is hidden for pt readers. `t()` returns the ru key itself (`src/i18n.js:16`), so the "(м.)" and "(ж.)" marks stay in the ru chip and the ru bubble shows "Спасибо!" from `said`. Reactions: `wave` 👋, `ok` 👍, `heart` ❤️, `laugh` 😄 (text in bubbles, no draw calls).

### 8. Message schema (`v: 1`)

JSON text frames. Positions in world units with 2 decimals (4 cm), yaw in radians with 2 decimals. The DO converts to metres with the city's `mpu`. A client that gets a `welcome` with another `v` shows "Walking together is not available now." and closes.

Client → server:

| `t` | Fields | Example |
|---|---|---|
| `hello` | `v`, `city`, `room` (code or `null`), `lang`, `resume` (or `null`), `view` (4c), `blocks` (ids), `ack16` (6g), `stats` (`false` with `&stats=0`, else omitted, section 5) | `{"v":1,"t":"hello","city":"braga","room":null,"lang":"pt","resume":null,"view":24,"blocks":[],"ack16":false}` |
| `p` | `x`, `z`, `yaw`, `ride` (0 or 1) | `{"t":"p","x":-194.74,"z":1.66,"yaw":1.57,"ride":0}` |
| `say` | one of `phrase`, `react`, `text`; `ack16` with the first text of the session | `{"t":"say","phrase":"hello"}` · `{"t":"say","text":"Onde é a Sé?","ack16":true}` |
| `voice` | `on`, `ack16` | `{"t":"voice","on":true,"ack16":true}` |
| `ice` | — (a re-mint request, 3b) | `{"t":"ice"}` |
| `sig` | `to`, one of `sdp`, `cand` | `{"t":"sig","to":"4f9k2m","sdp":{"type":"offer","sdp":"v=0…"}}` |
| `block` | `id` | `{"t":"block","id":"4f9k2m"}` |
| `report` | `id`, `reason` | `{"t":"report","id":"4f9k2m","reason":"abuse"}` |
| `invite` | — (open room only) | `{"t":"invite"}` |

There is no `bye` message: to leave, the client closes its socket with 1000, and the DO runs `closed(key)` as for any close.

Server → client:

| `t` | Fields | Example |
|---|---|---|
| `welcome` | `v`, `id`, `name`, `resume`, `caps` `{text, voice}`, `r` `{view, chat, voice, cut}` in metres, `mpu`, `exp` (invite rooms, ms), `count` | `{"t":"welcome","v":1,"id":"7h2q9x","name":"Coruja Azul 27","resume":"…","caps":{"text":false,"voice":false},"r":{"view":120,"chat":30,"voice":25,"cut":30},"mpu":4,"exp":null,"count":{"n":3,"near":null}}` |
| `join` | `id`, `name`, `voice`, `x`, `z`, `yaw`, `ride` (the last accepted pose, 4c) | `{"t":"join","id":"4f9k2m","name":"Raposa Verde 41","voice":false,"x":-190.12,"z":3.4,"yaw":1.2,"ride":0}` |
| `leave` | `id` | `{"t":"leave","id":"4f9k2m"}` |
| `mic` | `id`, `on` (4c) | `{"t":"mic","id":"4f9k2m","on":true}` |
| `ps` | `at` (server ms), `list` of `[id, x, z, yaw, ride]`, `full` (optional, `true` only, 4c) | `{"t":"ps","at":1764352800123,"list":[["4f9k2m",-190.12,3.4,1.2,0]]}` · `{"t":"ps","full":true,"at":1764352800373,"list":[]}` |
| `said` | `from`, one of `phrase`, `react`, `text` | `{"t":"said","from":"4f9k2m","phrase":"hello"}` |
| `ice` | `servers`, `policy` (`relay` or `all`, 3b) | `{"t":"ice","policy":"relay","servers":[{"urls":["turn:turn.cloudflare.com:3478?transport=udp"],"username":"…","credential":"…"}]}` |
| `pair` | `with`, `polite` | `{"t":"pair","with":"4f9k2m","polite":true}` |
| `unpair` | `with` | `{"t":"unpair","with":"4f9k2m"}` |
| `sig` | `from`, one of `sdp`, `cand` | as above |
| `count` | `n`, `near` `{dir, m}` or `null` | `{"t":"count","n":3,"near":{"dir":"ne","m":300}}` |
| `invite` | `code`, `exp` | `{"t":"invite","code":"…","exp":1764439260000}` |
| `notice` | `code`: `filtered` (6b), `slow` (6e), `settling` (a `say` while settling, 6c), `voice-off` (no TURN, or a mint limit, 3b), `ack16` (a text `say` or `voice on` without the declaration, 6g) | `{"t":"notice","code":"filtered"}` |

The client shows `filtered`, `slow`, `settling` and `voice-off` with the lines of 7c ("Not sent: …", "Too fast. …", "You just arrived. …", "Voice could not connect."). On `ack16` it opens the consent sheet of that action again.

Close codes: 4001 bad or late `hello`; 4003 room full; 4004 banned (3 reports, 6d); 4008 abuse of limits; 4011 invite code forged or ended; 4012 idle for 15 minutes; 4029 too many connections or messages from one network.

Ids, names and resume keys: an id is 6 characters from `abcdefghjkmnpqrstuvwxyz23456789` (31^6, about 887 million). The resume key is 16 random bytes in base64url, stored with the id and name in SQLite `resume` (6h), so a reload keeps both. **Write rule:** the core calls `resumePut(k, { id, name, until })` on `welcome`, again at most every 5 minutes while the connection lives (with the next message after 5 minutes; the 60 s keepalive makes one), and in `closed(key)`; each time `until = now + 10 minutes`. So the row stays valid for the whole session and for 10 minutes after a clean close; after a DO restart that runs no `closed`, it stays valid for 5 to 10 minutes. Resume keys belong to one DO, so a key from another room is unknown there and gets a new id. A resume key whose id is live (a duplicated tab copies `sessionStorage`) also gets a new id.

### 9. Rates, interpolation, bandwidth, load

#### 9a. Rates

- The client sends `p` at 4 Hz while the walker moves or turns (position change over 5 cm or yaw over 0.05 rad), one final `p` when it stops, then one unchanged `p` every 60 s while the walk is active and the tab is visible (6e, idle sockets). The WebSocket protocol ping keeps the line, and pings are not billed.
- The DO flushes `ps` on a received `p` when 250 ms have passed since the last flush; it builds one `ps` per client from the grid. After the last `p` of a burst it asks for one 250 ms timeout (`fx.timer`) so the final pose goes out. One outgoing message per client per flush, not one per pair: outgoing messages grow with n, not n² (review M2). Owed `count` messages ride on flushes (4c).

#### 9b. Interpolation (client)

- Clock: for each `ps`, `offset = min(offset, at − performance.now())` over the last 20 snapshots (the smallest offset is the one with the least network delay). Render time = `performance.now() + offset − 350 ms` (more than one 250 ms interval). This clock runs on even when `ps` stops, because nobody moves.
- Per remote walker, a ring of the last 4 snapshots `(at, x, z, yaw, ride)`. Linear interpolation of x and z; yaw on the shortest arc. Without a newer snapshot, extrapolate for at most 250 ms, then hold.
- A jump over 10 m between snapshots snaps (no slide through buildings).
- Height: the client puts feet on `walk.standAt(x, z).y`; the server sends no height.
- Walking clip speed from the interpolated ground speed, as `crowd-models.js` does (`WALK_MS = 1.4`).

#### 9c. Bandwidth per client

| Stream | Up | Down |
|---|---|---|
| Poses | 4 Hz × about 60 B = 0.24 kB/s (2 kbit/s), moving only | 4 Hz × (40 B + 32 B × k) for k walkers in view; k = 24 (the cap): 3.2 kB/s (26 kbit/s); k = 2: 0.4 kB/s |
| Chat | under 0.1 kB/s | under 0.1 kB/s |
| Voice | 32 kbit/s Opus per peer plus about 8 kbit/s overhead; 6 peers: 240 kbit/s | same |

#### 9d. Capacity and cost (review M2)

Model: n = average concurrent walkers over the month; each moves 60 % of the time (2.4 poses a second); one connect per 10-minute session; 20 % of walkers in voice with 2 peers each, so 0.2 n relayed pairs; a relayed pair uses about 36 MB an hour of TURN egress (2 directions × 40 kbit/s); for Worker egress, every walker has k = min(n − 1, 24) walkers in view (all in one cluster, the worst case). One open-room DO, awake whenever someone sends. n stays under the cap of 160. Prices and limits from 2a and 3b, accessed 2026-11-28.

| | n = 10 | n = 50 | n = 150 |
|---|---|---|---|
| Incoming messages a second | 24 | 120 | 360 |
| Outgoing messages a second (not billed) | 40 | 200 | 600 |
| Billed DO requests a month (messages ÷ 20 + connects) | 3.2 M (105 k a day) | 15.8 M | 47.3 M |
| DO duration a month (0.125 GB × awake time) | ≤ 324 k GB-s | ≤ 324 k GB-s | ≤ 324 k GB-s |
| Worker egress a month (no fee) | 34 GB | 420 GB | 1.26 TB |
| TURN egress a month | 52 GB | 259 GB | 778 GB (inside the free 1,000 GB) |
| USD a month | $5 (Workers Paid minimum, 2e; on a Free account this is at the edge of 100 k requests a day) | $5 + $2.2 = $7.2 | $5 + $6.9 = $11.9 |
| Vercel WebSockets, same load | Hobby: one always-open 2 GB instance is 1,440 GB-h vs 360 included → site paused. Pro: about $15 per instance + Redis | Pro: $15+ per instance + Redis | Pro: several instances + Redis |

v1 runs on Workers Paid (2e), so the table's dollar figures are the bill; a Free account would cover about 9.6 average concurrent movers (2a, note 1). Each invite DO that is awake adds its own duration, 450 GB-s an hour (2e). Each WebSocket upgrade is a request, refused ones too: at a kill-switch flip, each open tab tries 6 times (11d), so 100 open tabs cost about 600 requests, and each "Try again" 6 more; small next to the 1 M requests a month that Paid includes. The 60 s keepalive `p` (9a) adds 1,440 messages a day for a walker present all day, 72 requests.

#### 9e. Server load per 100 walkers

240 incoming and 400 outgoing messages a second, 24 % of the DO soft limit. Each flush reads at most 25 cells per client and writes one JSON of at most 24 entries (about 50 µs), so about 20 ms of CPU a second, 2 % of one core. `count.near` needs a scan of the whole room (100 distances) at most once per 5 s per client: 100 × 100 ÷ 5 = 2,000 distances a second, under 1 ms. Each rate-limit check is O(1) (6e). Memory about 2 kB per connection, 200 kB in total. Phase 1 measures this with `social-dev-server --bots 100` and `--bots 200` (cap 160, the extra 40 get 4003) and records the numbers in the commit message; the DO number is a Node proxy.

### 10. Avatars and the walk budget

- **Phase 2, every remote walker on every device: far figures.** One `InstancedMesh` from `createFigurePool` (11c): the `people.js` `adult` build (the `lite` build when `lite`), its walk-cycle attributes, a gold shirt, `castShadow = false` (unlike the crowd pools, which cast shadows near the camera on desktop), `frustumCulled = false` like the crowd pools. Up to 24 instances on desktop, 16 when `lite` (the view cap of 4c), 0–120 m. `social-avatars.js` advances the pool's own `uPTime` in `update(dt)`.
- **Phase 5, desktop only (`!lite`, the same gate as the crowd's rigged models at `src/people.js:394`): near walkers as rigged clones.** `createCrowdModels(group, { copies: 1, crowdBody: false, models: [0, 1, 2, 3, 4, 5, 7], tint })` (11c) gives one clone each of `passante-1..6` and `passante-8` (not `passante-7`, the child), from the GLTFs the crowd already loaded. The id hash picks a model; when its clone is in use, the next model in the list with a free clone; when none is free, the walker stays a far figure. At most 6 rigged walkers, the 6 nearest within 30 m. One material copy per model with a warm emissive tint, so a visitor reads apart from the crowd. `crowdBody: false`: other visitors do not block the walker (nobody can block a door). The Medium class is `lite` and gets far figures only.
- **Nothing beyond 120 m.** Tags and bubbles are DOM: 0 draw calls.

| Profile | Phase | Added calls | Added triangles | Total vs limit |
|---|---|---|---|---|
| desktop ultra | 2 | 1 instanced | 24 × t_adult | 274 of 329; 2.89 M + 24 × t_adult of 3.36 M |
| desktop ultra | 5 | 6 rigged × (1 main + 1 shadow) + 1 instanced = 13 | 6 × 12.4 k + 18 × t_adult | 286 of 329; 2.97 M + 18 × t_adult of 3.36 M |
| phone low | 2 | 1 instanced (no shadow casters but landmarks) | 16 × t_adult_lite | 161 of 191; 1.39 M + 16 × t_adult_lite of 1.59 M |

`t_adult` and `t_adult_lite` are the pool's `trianglesEach` (the same count as `people.stats.trianglesEach`, `src/people.js:945`). Phase 2 reads it and sets the instance cap so the added triangles stay under 150 k on desktop and 120 k on phone; if a cap falls under 12, the far figure uses the `lite` build on desktop too. The client sends this cap in `hello.view` when it is below 24 or 16 (4c). The gate is measured, not this table: `check-walk --budget only --query social=1 --social-bots 24` (12d) passes both profiles.

### 11. Interfaces

#### 11a. `worker/src/room-core.js`

Pure: no Cloudflare API, no Node API, no `await`. The DO (`room.js`), `social-dev-server.mjs` and the unit tests are its three users; each supplies the effects.

```js
export const V = 1;
export const R = { view: 120, chat: 30, voice: 25, cut: 30, cell: 60 }; // metres
export const INVITE_CAP = 8;

export function createRoom({
  city,    // an entry of cities.js: { id, mpu, box }
  kind,    // 'open' | 'invite'
  cap,     // OPEN_CAP (160) or INVITE_CAP
  caps,    // { text, voice } for this room (section 5)
  exp,     // invite rooms: the code's end time in ms; else null
  now,     // () => ms: Date.now in the DO, a fake clock in tests
  random,  // (n) => Uint8Array of n random bytes: crypto.getRandomValues, or a seeded one in tests
  fx,      // the effects below
}) → {
  admit({ net }),         // → { ok: true } | { ok: false, code: 4003 | 4004 | 4011 | 4029 }; sweeps idle connections (4012) first, then the order of 2b
  open(key, { net }),     // after acceptWebSocket
  message(key, frame),    // one text frame, a string; at or after exp: close 4011
  closed(key),            // webSocketClose or webSocketError; writes the resume row (8)
  restore(list),          // [{ key, att }] after hibernation: grid, view sets from seen (no join), live pairs (no pair message), iceAt, reports, lines; sends nothing
  flush(),                // the timeout asked for with fx.timer fired: runs every due task of 2d, then asks for the next
  relayReport(text),      // open room only: the city's Telegram budget (6d) → Promise<boolean>
  stats(),                // { n, cells, pairs, pending, voice } for tests and logs
}

// effects: every one is synchronous except the three that return a Promise
fx = {
  send(key, msg),         // msg is an object; the glue stringifies it
  close(key, code),
  save(key, att),         // serializeAttachment(att)
  timer(ms),              // call flush() once after ms; a call while one is pending keeps whichever fires sooner
  banGet(net),            // → until (ms) | 0          (SQLite bans; DO SQLite is synchronous)
  banPut(net, until),     // also sets or brings forward the cleanup alarm (2d)
  resumeGet(k),           // → { id, name, until } | null   (SQLite resume; a row past until reads as null)
  resumePut(k, rec),      // also sets or brings forward the cleanup alarm (2d)
  stat(field, n),         // open room: the stats row of today; 'peak' keeps the larger value, the rest add n; invite rooms: no-op
  mintIce(),              // → Promise<{ servers, policy } | null>   (null: no TURN secrets or a failed call)
  mintInvite(),           // → Promise<{ code, exp }>     (keys.js, with ttlMin, 4d)
  telegram(text),         // → Promise<boolean>  open room: the Bot API call; invite room: POST to the open-room DO's /report (6d)
  log(event),             // { kind, code, n }: counts and codes only
}
```

When a Promise effect resolves, the core checks that the connection still exists before it sends anything, and applies the pending-pair rules of 3c. The DO glue implements `timer` with one `setTimeout` (all due times are at most 10 s away, 2d) and the cleanup alarm with `ctx.storage.setAlarm` and the in-memory `alarmAt`; its `alarm()` handler runs the deletes of 2d, and at `exp` closes every socket with 4011 and calls `deleteAll`. It calls no core method. The dev server implements the effects with `Map`s, `setTimeout`, `console.log` for Telegram and `{ servers: [], policy: 'all' }` for TURN, and mirrors the `exp` alarm with one `setTimeout` per invite room that closes its sockets with 4011 and drops the room.

#### 11b. The other pure Worker modules

```js
// worker/src/keys.js (crypto.subtle: Workers and Node 22)
export async function netHash(secret, ip, nowMs)        // → 16 hex characters (2c)
export async function mintInvite(secret, nowMs, ttlMin = 1440) // → { code, exp } (4d)
export async function checkInvite(secret, code, nowMs)  // → { ok: true, exp } | { ok: false }
export function codeExp(code)                           // → exp in ms from the 5 end characters; no HMAC check (2b test hooks)

// worker/src/forward.js (pure; Request and Headers exist in Workers and Node 22)
export function forwardRequest(incoming, { net, room, path }) // → a new Request to https://room<path> (2b)

// worker/src/text-filter.js (imports CONTROL, FORMAT, LINK, MENTION from ../../api/_coder-core.js;
// CONTROL and FORMAT are global regexes, so it uses them with String.replace only, never .test)
export function light(s)       // 6b
export function digits(s)      // 6b
export function normalise(s)   // 6b
export function filterText(raw, lists = blocklist)
//   → { ok: true, text } | { ok: false, reason: 'empty' | 'long' | 'link' | 'contact' | 'word' }

// worker/src/blocklist.js (data; every entry already normalised: a test checks normalise(w) === w)
export default { en: [{ w: '…', strict: false }], pt: [ … ], ru: [ … ] };

// worker/src/names.js
export const ANIMALS, COLOURS;
export function pickName(random, taken)   // taken: Set of names in the room → 'Coruja Azul 27'

// worker/src/phrases.js
export const PHRASES   // { hello: { chip: 'Привет!', said: 'Привет!' }, 'thanks-m': { chip: 'Спасибо! (м.)', said: 'Спасибо!' }, … }
export const REACTIONS // { wave: '👋', ok: '👍', heart: '❤️', laugh: '😄' }

// worker/src/cities.js
export const CITIES = { braga: { id: 'braga', mpu: 4, box: { x0: -2750, x1: 2550, zN: -2250, zS: 2300 } } };
```

The Braga `box` is a sanity box in world units, not the walkable area: `wide_bbox` of `cities/braga.json:9` (41.47–41.63 N, 8.55–8.30 W) projected from the map origin (41.5503 N, 8.42 W, `cities/braga.json:7`, `src/geo.js:23-25`) at 4 m per unit. The origin is not the bbox centre: west -8.55 gives about x -2,708, east -8.30 about x +2,499, north 41.63 about z -2,203, south 41.47 about z +2,220. The box rounds each side out. A unit test checks that `walk.probe.start` of `perf/budgets.json` is inside it.

#### 11c. Client modules that change

```js
// src/people.js: new export; uses the private buildGeometry, makePool, peopleMaterial and PIVOTS
export function createFigurePool({ cap, lite, shirt = 0xd9a520 }) → {
  mesh,                       // InstancedMesh; castShadow false, frustumCulled false
  trianglesEach,
  set(i, x, y, z, yaw, speedMs, seed), // seed: the id hashed to [0, 1)
  //   yaw is the walk yaw (Facts); set writes (hx, hz) = (sin yaw, −cos yaw), because
  //   people.js figures face +z along (hx, hz) (people.js:51, 673). The crowd passes
  //   (sin yaw, cos yaw) for its own yaw (people.js:836, 843); copying that mirrors headings
  //   iAnim = (phase seed × 2π, walking min(1, speedMs / 1.4), seated 0,
  //            cadence clamp(speedMs / 1.4, 0.8, 1.6), or 1 while standing)
  //   iLook = trousers and skin picked from seed, as people.js does for its figures
  count,                      // number of instances drawn (settable); mesh.visible = count > 0
  update(dt),                 // advances this pool's own uPTime
  dispose(),
}
// receiveShadow stays true, as in makePool (people.js:366).

// src/crowd-models.js: options; the crowd looks and counts the same as today
export function createCrowdModels(group, { copies = COPIES, crowdBody = true, models = null, tint = null } = {})
// A module-level Map caches, per file, one promise of { base, walk }: the GLTF loaded
// once, its scene fitted once with fitToHeight(scene, p.h), and its in-place walk clip;
// the cache also covers heroi-idle.glb (crowd-models.js:25, 40). The fitted base is never
// added to a scene and never fitted again: every caller, the crowd included, makes each
// of its copies with cloneSkinned(base). So the crowd now has 4 clones per model where it
// had the base plus 3 clones (crowd-models.js:46-48), with the same look and draw calls.
// Clones keep the base's fit and castShadow. The crowd keeps show(key, kind, seed, …):
// take() picks from byKind[kind] (crowd-models.js:31-32, 77-94), unchanged. With the
// models option, take() reads the models list in place of byKind[kind], and social calls
// show(key, null, seed, x, y, z, sin yaw, −cos yaw, …) with an integer seed (the id hash);
// the loop that starts at seed and takes the model with the most free clones then gives,
// with copies: 1, "the model of the hash, else the next one in the list with a free
// clone" (section 10). show() sets rotation.y = atan2(hx, hz) (crowd-models.js:121), so
// the walk yaw goes in as (sin yaw, −cos yaw), as for createFigurePool. Call time: social
// calls createCrowdModels after the crowd's own call (people.js:394, streetscape.js:1723),
// when the first peer arrives. The order proof is a unit test, not a page check:
// scripts/social-figures.test.mjs builds the cache crowd-first and social-first with a stub
// GLTF and asserts the fitted base is the same object and the feet offset is applied once.
// Phase 5 page check (check-social step a, desktop): a social clone's lowest vertex sits
// within 1 cm of walk.standAt(x, z) at its own position.
// character-model.js keeps its own loader and clipCache (Facts); merging the caches is out of scope.

// src/walk.js
freeNear(x, z, maxM = 4)      // → { x, z } | null: collider.freeNear(x, z, BODY, maxM × M, 0.25 × M)
teleport(x, z)                // as today, and also vel.x = vel.z = 0; comment: "tests, and social 'Go there'"
```

#### 11d. `src/social.js` and the client lifecycle

```js
export function installSocial({ city, scene, camera, getWalk, language, lite }) → null | {
  update(dt),   // every frame, after missions?.update(dt)
  state,        // getter: the debug state of 11e
  send(msg),    // tests: sends one frame on the open socket (12c step o sends { t: 'ice' })
  dispose(),    // tests
}
```

- Gate: it returns `null` unless `?social=1` is in the URL and a server URL resolves. On a `localhost` or `127.0.0.1` page the URL is `ws://localhost:8787` by default; `?socialUrl=` overrides it with `prod` (then `city.social?.url`, when set) or with `ws://localhost:<port>` or `ws://127.0.0.1:<port>` (any other value is ignored, and the override is ignored on every other host). Elsewhere it is `city.social?.url`, or `null`.
- `update(dt)` reads `w = getWalk()`. It detects the walk start and end by comparing `!!w?.active` with the previous frame (walk.js has no event). While open, it sends `p` (9a), interpolates peers (9b), updates the avatars, tags and bubbles, and moves the panners (3e).
- Retries use the backoff 1, 2, 4, 8, 16, 30 s and stop after 6 tries (about 1 minute); then the People panel shows "Try again", which starts a new series.
- A browser WebSocket cannot read the HTTP status of a refused upgrade (503, 426, 403, 404): it gets `error`, then close 1006 before `open`. So every refusal before `open` is one row. A connection that opens but gets no `welcome` within 5 s counts as the same failure.
- Client time: the client uses `performance.now()` and server times (`ps.at`, `welcome.exp`, `invite.exp`) only, never its own `Date.now()` for social logic, so a fixed page clock in checks (`waitWalk`, Facts) does not matter.

| State | Trigger | Action | Retry |
|---|---|---|---|
| idle | page load | nothing | — |
| connecting | walk start, a retry, "Try again", the tab visible again after `hidden` | open the WebSocket, send `hello` | — |
| open | `welcome` with `v: 1` | show the column, send the first `p` | — |
| lingering | walk end | hide the column, teardown (3g); others keep my last pose; after 30 s close with 1000 | a walk start within 30 s goes back to open on the same socket |
| hidden | tab hidden for 30 s | teardown (3g); the socket stays open; after 5 minutes hidden, close with 1000 | when the tab is visible again and the walk is active: back to open, or `connecting` with the resume key when the socket was closed; no backoff |
| switching | invite made, invite link joined from the page, "Leave the room" | close the socket with 1000 when it is open, teardown (3g); then connect to the target room at once | none: a close that I started never starts a backoff |
| closed | an error or close before `open`, or no `welcome` within 5 s (server down, switched off, Origin refused, unknown city, malformed code) | teardown; "Walking together is not available now." | backoff |
| closed | close 1000, 1001, 1005, 1006, 1011, 1012 not started by me (network, deploy, restart) | teardown | backoff |
| closed | 4001 | teardown | one retry after 2 s, then stop |
| closed | 4003 | teardown; "There are too many people here now. You walk alone." | none; "Try again" |
| closed | 4004 in the open room, 4008 | teardown; "Walking together is not available now." | none in this page session |
| switching | 4004 in an invite room (a ban, 6d) | teardown; "You were removed from the room."; remove `room` | connect to the open room once |
| switching | 4011 (at connect, or at `exp` while inside, 4d) | teardown; "This invite has ended."; remove `room` | connect to the open room once |
| closed | 4012 (idle) | teardown | reconnect with the resume key at the next walk start or visible tab |
| closed | 4029 | teardown; "Walking together is not available now." | one retry after 60 s, then stop |
| closed | `welcome` with another `v` | teardown; "Walking together is not available now." | none |
| closed | any other code | teardown | backoff |

Lingering is not hidden: for up to 30 s others still see the walker stand where it left the walk, and it still receives `said`. Accepted for v1: the walker is visibly there, the window is short, and its client shows nothing while the walk is off.

#### 11e. Debug state (`__braga.social.state`)

```js
{
  conn: 'idle' | 'connecting' | 'open' | 'lingering' | 'hidden' | 'switching' | 'closed',
  code: null | number,             // the last close code
  url, room: null | string, id, name, caps: { text, voice },
  view: number,                    // the hello.view sent (4c)
  inviteUrl: null | string,        // the last invite link made (7b)
  n: 0, near: null | { dir, m },   // the last count
  mic: 'off' | 'on' | 'denied',
  track: null | 'live' | 'ended',  // the local mic track
  peers: {
    [id]: {
      name, x, z, yaw, ride,       // interpolated, world units
      tier: 'figure' | 'rigged', tag: true | false,
      voice: null | { state, rms, gain, panner: { x, y, z } }, // state: pc.connectionState; panner in metres
    },
  },
  notices: [],                     // the last 10 notice codes
}
```

### 12. Local dev server and tests (no vendor account)

#### 12a. Dev server

`npm run social:dev` starts `scripts/social-dev-server.mjs` on `ws://localhost:8787`; `--port N` picks another port, and the server exits 1 with "port N is busy" when it cannot listen. Node `http` + `ws` (the only user of the `ws` devDependency), the routes of 2b with `keys.js`, `forward.js` and a fixed secret, the same `room-core.js` with in-memory effects. No Origin check. `welcome.caps` all true in invite rooms, and in the open room with `--open-talk`. `ice` is `{ servers: [], policy: 'all' }` (both pages are on one machine; 3b). The network hash comes from `req.socket.remoteAddress` (2c). `--invite-ttl-min N` sets `ttlMin` (4d). Reports print to stdout instead of Telegram. `--bots N` adds N walkers that walk loops of radius 10–60 m around `walk.probe.start` (`perf/budgets.json`); `--cap N` sets the open-room cap (default 160, as `OPEN_CAP`). It prints `ready` on stdout when it listens.

#### 12b. Unit tests (`npm test`)

All with fake connections, a fake clock and seeded random bytes. `scripts/text-filter.test.mjs` holds the filter cases; `scripts/social-keys.test.mjs` the `keys.js` and `forward.js` cases; `scripts/social-core.test.mjs` everything else:

- join, welcome, cap and close 4003; a resume key keeps id and name; a resume key from another room gets a new id; a resume key whose id is live gets a new id; a resume row past its `until` reads as null; resume write rule (8): a reload after 15 minutes of walking keeps the id, a reload 11 minutes after a clean close gets a new id, and a close with 1000 writes the row; names in use are skipped; a silent connection closes 4001 at 5 s with no other traffic in the room (the due task, 2d);
- grid: two walkers 10 m apart across a cell edge see each other; 130 m apart they do not; the nearest-24 cap and the `view: 16` cap, and a `view: 9` from `hello` sends at most 9; `join` on entering (with the walker's pose: a still walker that newly enters my view set has its pose in `join` and sends no `p`) and `leave` on leaving the view set, with the 10 m hysteresis on distance and on the nearest-`view` edge (a 25th walker 1 m farther than the 24th does not churn); `mic` to view-set members on voice on and off; `full` after welcome and after an own jump; `count` and `near`: each of the 8 `dir` codes, the 337.5° and 22.5° edges, `m` 100 for 120 m and 300 for 260 m; `count` at most once per 5 s per client;
- chat near (29 m) delivered, far (31 m) not; blocked in either direction not delivered; the network part of a block ends after 30 minutes and does not apply to a valid resume key; settling sender and settling receiver not delivered;
- speed: 11 m/s for 10 s is a walk; two poses at 11 m/s that arrive 100 ms apart are steps; walk start then "Go there" 3 s later is one attempt, re-syncs at 10 s and does not close; a jump in the first 10 s after `hello` is ignored; jump, then stand still: re-synced within 11 s with no further pose (the held pose and its due task); a scanner that jumps 200 m every 200 ms gets no `said` and no `pair` and closes with 4008 on its fifth attempt;
- voice: pair at 25 m, keep at 29 m, unpair at 31 m; 7 talkers in 10 m give each at most 6 pairs; `polite` is the smaller id by string compare; `ice` before the first `pair`, none on `voice on`; pending pairs (3c): a pending pair holds slots and sends nothing until both mints resolve, then `ice` and `pair`; a pair that ends while pending sends no `pair`, and the resolved set still goes out as `ice`; a `null` mint frees both slots and sends `voice-off` to that side only; one mint in flight per connection; `voice on` while settling, both walkers stand still: the pair forms when settling ends, with no new message; a client `ice` request with a live pair gets a fresh set, without one it is ignored; the fifth mint in an hour from one connection gives `voice-off`, and the 65th from one network; `sig` to a non-pair is dropped; a text `say` or `voice on` without `ack16` gets `notice: 'ack16'` and no delivery or pair; `hello.ack16: true` on a new connection allows both; a text `say` where `caps.text` is false is dropped as a violation with no notice; `icePolicy('braga-3d.com', 'all')` is `'relay'`, `icePolicy('localhost', 'all')` is `'all'`, and `icePolicy(any, 'relay')` is `'relay'`;
- report: 3 networks in 10 minutes close and ban for 30 minutes; 2 do not; the Telegram text has `＃` for `#`, no IP address, at most 5 lines, none older than 5 minutes; `relayReport`: the 21st message in an hour for the city is not sent but counts, a failed `telegram()` still counts; an invite-room report goes through `fx.telegram` and never calls the Bot API from that core;
- invite: `mintInvite` and `checkInvite` round-trip; the `exp` minute rounds up and its 5 base-31 digits read back with `codeExp`; `ttlMin` 1 gives `exp` 1 to 2 minutes away; a changed character fails; an ended code fails; `admit` at or after `exp` gives 4011; a message at or after `exp` closes that connection with 4011; the 4th `invite` from one connection in an hour, the 7th from one network and the 21st in the city get `notice: 'slow'`;
- forward: `forwardRequest` drops client-sent `x-social-net`, `x-social-room`, `Cookie` and `CF-Connecting-IP`, keeps `Upgrade`, sets `x-social-room` on every path and `x-social-net` on `/ws`, and builds the URL `https://room<path>`;
- rate limits of 6e, each over-the-limit result; the counters are O(1) (a test of 600,000 hits on one key runs in under 100 ms); 3 honest walkers moving for an hour on one hash stay open, and 32 that send `p` at 4 Hz for an hour do too; the 33rd open connection from one hash gets 4029; the hourly message cap closes only the sender over it;
- idle: a connection with no message for 15 minutes closes 4012 at the next `admit` or flush; one with a `p` every 60 s stays; `peak` counts only walkers with an accepted pose in the last 2 minutes and leaves out `stats: false`;
- storage: the core calls `stat('peak', n)` only when `n` grows; the dev server's in-memory `stat` keeps the larger `peak` and adds the rest (the DO alarm of 2d is glue, checked by the `wrangler` steps of 12c);
- hibernation: rebuild the room from attachments, then the same neighbours, the same view sets, the same last lines and the same report counts; after the rebuild, the next flush sends no `join` or `leave` for walkers that did not move; a worst-case attachment serializes under 16,384 bytes (2d); pair, rebuild, then the client's `{ t: 'ice' }` gets a fresh set and no second `pair`, and an ICE-restart `sig` between the two still relays; `resumed` survives the rebuild;
- filter: each `word`, `link`, `contact` case in pt, en, ru, with leetspeak, diacritics, spaced letters for `strict` words, and the false-positive and leet lists of 6b; every blocklist entry is normalised; no `strict` entry is a substring of a normalised must-pass word (6b); the Braga box holds `walk.probe.start`.

#### 12c. `npm run check:social` (Playwright)

- Like `check-walk.mjs` and `check-report.mjs`: it needs a served build at `--base` (default `http://localhost:5471/`; `npm run build`, then `npx vite preview --port 5471`) and `PLAYWRIGHT_CORE`; without them it exits 77 (skip). It uses the macOS ANGLE/Metal flags of `check-walk.mjs:71` plus `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required`, and the `waitWalk`, `readPose` and `settle` helpers of `scripts/frame-budget.mjs`.
- Flags: `--base`, `--server internal|wrangler` (default `internal`), `--port N` (default 8787), `--steps <list>` (for example `a-c` or `a,b,k`; default every step of that server mode). The server URL is `ws://localhost:<port>`, and every page URL carries `&socialUrl=ws://localhost:<port>` (11d). It never runs against production.
- **Each step is self-contained.** Before each step the check starts a fresh server on the port and fresh browser contexts; after the step it closes the contexts and stops the server, on failure too. So no block, ban, resume row or counter carries over, and `--steps` can run any subset in any order. Before it starts a server, the check sends `GET /health` to the port and fails at once with "port N is busy" when anything answers. Then it waits until `/health` answers `ok` (20 s, else a fault).
  - `internal`: `node scripts/social-dev-server.mjs --open-talk --port <port>` plus the step's options.
  - `wrangler`: in `worker/`, `npx wrangler dev --port <port> --inspector-port <port + 1000> --persist-to <a new temp folder> --var SOCIAL_ON:1 --var OPEN_TALK:1 --var TEST_HOOKS:1 --var ALLOWED_ORIGINS:<the --base origin> --var SOCIAL_SECRET:<a fixed test value> --var STATS_TOKEN:<a fixed test value>`, where a step's own var replaces the base value of the same name (step n sets `SOCIAL_ON:0`). Local mode, no login, no TURN secrets (so `mintIce` gives policy `all`, 2b). The fresh `--persist-to` folder gives each step empty SQLite. `wrangler dev` also reads `worker/.dev.vars` (and `.env` files) on top of the `--var` values, so before the first step the check fails with a fault that names the file when `worker/.dev.vars` or a `worker/.env*` file exists: no TURN or Telegram secret, `TEST_HOOKS` or `INVITE_TTL_MIN` from a local file can reach a check run. The fault text tells the developer the fix: move the file aside for the run (`mv worker/.dev.vars worker/.dev.vars.off`) and back after it. The check never moves or deletes the file itself.
- Contexts A, B and C have separate `sessionStorage`, each on `/play?social=1&lang=en&socialUrl=…#walk` unless a step names another language. "Started" means: the page is loaded, `waitWalk` has run, `welcome` has arrived and 5.5 s have passed (settling). The raw client of step h uses Node's global `WebSocket`. The page clock is fixed by `waitWalk` (Facts); social logic does not read `Date.now()` (11d). All contexts share the 127.0.0.1 network hash; inside one step that matters only where a step says so.
- **Moves in the check obey the jump rules of 6c.** Walk starts are first poses, so a context counts as started only after settling (above). After that, the check never teleports a context in one jump, except in steps h and j: a helper `glide(page, x, z)` moves it with `__braga.walk.teleport` in steps of 4 m every 300 ms along a 60 m path from `walk.probe.start` whose points the check tests with `__braga.walk.free(x, z)` at start (it tries the 8 compass directions and fails with a clear message when none is free for 60 m) (budget 15 × 0.3 + 3 = 7.5 m per step, 6c), so every pose is a step and no settling or ignored jump happens. The 2-3 s deadlines of the steps start when `glide` ends.
- Steps. "Near" below means: A and B started, then B glides 10 m. "In a call" means: near, both turn voice on (the tap, then the sheet), and A has `peers[B].voice.state === 'connected'` within 8 s. Modes: `i` = internal, `w` = wrangler.
  - a. presence (en; i, w): A and B started; B glides 10 m; within 3 s each has the other in `state.peers` and a `.social-tag`. Then C starts while A and B stand still; within 3 s C has A and B in `peers` within 0.5 m of their poses (from `join`, 4c). B closes its page; within 2 s A has no peer B. From phase 5, in a desktop context (1440×900, not `lite`): the feet check of 11c (a social clone's lowest vertex within 1 cm of `walk.standAt`; the load-order proof is the unit test of 11c);
  - b. chat near (en and pt; i, w): A (en), B (en) and C (`lang=pt`) started; B and C glide 10 m along the path; B sends phrase `hello`; within 2 s A shows a bubble "Hello!" and C "Olá!";
  - c. chat far (en; i, w): A and B started; B glides 60 m away and sends; A gets no `said` frame within 3 s (A's WebSocket frames, `page.on('websocket')`);
  - d. voice near (en; i, w): in a call; RMS for B over 0.02, the panner within 0.5 m of B's interpolated position in metres, and B's tag shows the mic glyph (`mic`);
  - e. voice far (en; i, w): in a call; B glides 50 m farther; within 3 s after the glide A has `peers[B].voice === null`;
  - f. mute (en; i, w), two parts. Chat part (phase 3): near; A mutes B; B sends phrase `hello`, and the bubble does not show at A; B still sees A. Voice part (phase 4 adds it, same step, after the chat part): both turn voice on as in "in a call"; A has `peers[B].voice.state === 'connected'` and A's gain for B is 0;
  - g. block (en; i, w), two parts. Chat part (phase 3): near; A blocks B; within 2 s neither has the other in peers, and no bubbles either way. Voice part (phase 4 changes the setup to "in a call"): the same assertions, and within 2 s each has received `unpair` and neither has a peer connection to the other;
  - h. scanner (en; i, w): A started; a raw client opens `/ws/braga` with the `Origin` of `--base` and the forged upgrade headers `x-social-net: abc` and `x-social-room: {"city":"braga","kind":"invite","code":null,"exp":9e15}`, sends `hello`, then poses 200 m apart every 200 ms; its `welcome.exp` is `null`; it receives no `said` while A sends a phrase each second, and it is closed with 4008 within 2 s;
  - i. full (en; i with `--cap 2`, w with `--var OPEN_CAP:2`): A and B started; C sees "There are too many people here now. You walk alone." and its walk still moves;
  - j. layout (en, pt, ru; i only): one context per size, started, on the page URL with `&report=1` added, so `.walk-report` exists (Facts). Sizes 1440×900, 1024×768, 390×844 and 844×390. The two phone sizes run in contexts with `hasTouch: true` and `isMobile: true`, as `scripts/check-walk.mjs:384` does; each context asserts `matchMedia('(pointer: coarse)').matches` (true on phone sizes, false on desktop sizes) before any test, and `.walk-stick` is required at phone sizes (missing fails the step). In order: (1) the chat panel closed, then open, then the People panel open; (2) a mission dialog: `__braga.missions.talk(id)` with the giver whose `ask` line is longest in that language, with each panel state of (1); (3) the banner: `__braga.missions.accept()` raises `.sm-banner` for 2.2 s, and the banner test below runs at once; (4) the coder prompt: the check teleports the walker in one jump (layout only, so the jump rules do not matter) to the first free point at 8, 12, 16 or 20 m from `__braga.coder.seat` along its normal (`nx`, `nz`), waits up to 15 s for `__braga.coder.state.prompt`, and fails with a clear message when no point is free or the prompt does not show; then it opens the coder panel with T for the stacking test. In every state: no `.social-*` box intersects `.walk-exit`, `.walk-view`, `.walk-report`, `.walk-place`, `.walk-hint`, `.walk-stick`, `.sm-bar`, `.sm-prompt`, `.sm-dialog`, `.bc-prompt`, `.instruments` or `.attribution`, and on desktop `.social-col` does not intersect the open `.social-panel`. `.walk-report` must exist: the step fails with a clear message when it does not, so a lost `&report=1` cannot pass. Any other listed item that is not in the DOM in a state is named in the output and skipped. `.guide-fab` is not in the list: the guide is parked behind `?guide=1` (Facts), and the spec that turns it on adds it to step j. Where 7a hides an item by design (the phone sheet's hide list, `.social-col` included; `.instruments` at 900 px wide or less; the phone column while a mission dialog is open), the check asserts it is hidden (`display: none` or zero size) instead. With a sheet open on a phone size, the sheet's "Close" button is inside the window, `document.elementFromPoint` at its centre returns it, and a tap on it closes the sheet. The soft keyboard is out of scope (Playwright cannot open it); the `--vvh` rule of 7a is checked only at the four window sizes. The `.attribution` text stays visible with the sheet open. Stacking: with `.bc-panel` open, `document.elementFromPoint` at the centre of each overlap returns the panel. `.sm-banner` has `pointer-events: none` (Facts), so `elementFromPoint` skips it; for the banner, the check sets `pointer-events: auto` on `.sm-banner` only (not on `.sm-root`, which covers the whole screen), then makes the same `elementFromPoint` test, and says so in its output. Screenshots go to `output/check-social/`;
  - k. server down (en; i, w): the check starts no server for this step (after the busy-port probe); A loads; the walk starts and moves; the line "Walking together is not available now." shows; no page error;
  - l. voice teardown (en; i, w): in a call; the check stops the server; within 2 s both have no peer with `voice`, `mic === 'off'` and `track === 'ended'`;
  - m. invite and its end (en; i with `--invite-ttl-min 1`, w with `--var INVITE_TTL_MIN:1`): A started; A taps "Invite a friend"; the check reads the link from A's `state.inviteUrl` (no clipboard permission needed) and checks that it starts with the page origin (`http://localhost:5471/play?`); B opens it with `&socialUrl=…` added; both are in the invite room and see each other; A's invite-room WebSocket opened within 1 s of the close of its open-room socket, so no backoff ran (A's WebSocket events, `page.on('websocket')`). At `exp` (1 to 2 minutes after the invite; the check reads `exp` from the invite-room `welcome` frame captured with `page.on('websocket')`, and waits until then plus 10 s): both get 4011, show "This invite has ended.", have no `room` in their URLs and are `open` in the open room. Then C opens the link: "This invite has ended." and the open room. In `wrangler` mode, `GET /test/rows?city=braga&code=<code>` then gives `{ meta: 0, resume: 0, bans: 0 }` (the alarm's `deleteAll`, 2d);
  - n. switched off (en; w with `--var SOCIAL_ON:0`): A loads; the walk starts and moves; "Walking together is not available now." shows; no page error. This is the kill-switch check of the Gates;
  - o. hibernation wake (en; w): in a call, and B has sent one phrase; the check calls `POST /test/reboot?city=braga` (2b: the core is dropped and rebuilt from `meta` and the attachments, sockets open). Then: within 3 s no `leave` or `join` frame has reached A or B (the view sets came back from `seen`, 2d); A sends phrase `hello` and B shows the bubble within 2 s; `peers[B].voice.state` at A is still `connected`; A's `__braga.social.send({ t: 'ice' })` gets an `ice` frame within 3 s and no `pair` frame;
  - p. cleanup alarm and `/stats` (en; w): A started, then closes its page; `GET /test/rows?city=braga` gives `resume: 1`; `/stats?city=braga` with the test token gives the shape of 2b with today's `sessions` at 1, a wrong token 401, `?city=porto` 404; the check waits until 10 minutes 30 s after the close; `/test/rows` gives `resume: 0` (the alarm of 2d). This step takes about 11 minutes.
- Step sets: `internal` runs a–m (about 6 minutes, step m included); `wrangler` runs every step but j (about 20 minutes, step p included).

#### 12d. `scripts/check-walk.mjs` flags (phase 2)

- `--query <k=v&…>`: appended to the probe URL after `quality=…` with `&`, before the hash: `${BASE}${probe.path}?intro=0&lang=en&quality=${quality}&${query}${probe.hash}`.
- `--social-bots N`: needs `social=1` in `--query`. Starts `node scripts/social-dev-server.mjs --bots N --port 8790` (not 8787, so a running `social:dev` does not interfere), adds `&socialUrl=ws://localhost:8790` to the query, and fails at once when the port is busy. It waits for `ready`, and, before it samples frames, waits up to 20 s until `__braga.social.state.peers` holds `min(N, state.view)` peers for that profile (`state.view` is the `hello.view` the page sent, 4c), else a fault. It stops the server at exit, on failure too.
- `--record` with `--query` or `--social-bots` is refused (exit 2), so nobody pastes social-run limits into the solo baseline (`--record` only prints proposed limits, `scripts/check-walk.mjs:13-14, 497`).
- Without the two flags, `check-walk` behaves as today.

## Alternatives considered

- Transport: 2a (five options). Voice topology: 3a (three options). Push-to-talk or open mic: 3f. Repo layout: Files changed (the `worker/` folder against a new repo). PartyServer against a hand-written DO: 2a.
- Client-side proximity (every client gets every walker and filters locally): rejected, because a client would receive far walkers' text and signals (B5).
- Accounts instead of random names: rejected for v1 (Non-goals): they need storage, sign-in and more personal data, and the site has none today.
- A hosted moderation API instead of the word filter: rejected for v1, because it sends visitor text to one more processor. Presets, the filter and reports cover v1; G2 review revisits this if reports show misses.
- Kill switches in DO storage behind an admin route, against "edit, commit, deploy from a clean `main`": the file wins for v1 (no admin route to secure; the deploy drops sockets, which ends voice at once). Cost: about 1 minute per flip, and every flip disconnects every walker. The dashboard variable edit (2f) is the emergency path when the normal one cannot run.
- Owner controls in invite rooms (kick with a network ban, close): cut from v1 (Non-goals). A kick that bans the network locks out the owner and guests on the same Wi-Fi; exemptions for owner and resume keys add state. Block plus a new link covers v1.
- The Free plan on the shared account (social and life-mcp in one daily budget): rejected, because Free limits are per account and a social flood would also stop life-mcp (2e).

## Review findings answered (next-program round 1)

- **B2 (no visitor figure; accepted narrowing: "Public rooms wait for analytics numbers")**: the build does not need one; every public step does. G0 is behind `?social=1`. G1, the first public step, waits for Web Analytics numbers: 14 days on and the daily `/play` visitors written down (section 5). Open-room voice and free text (G2) wait for a measured figure: a daily peak of 5+ active walkers on 7 of 14 G1 days in `/stats`. The open room's `stats` table (6h) is the visitor figure for walk mode.
- **B3 (free text and voice only in invite rooms, accepted in round 1)**: G0 and G1 follow it. G2 changes it at the owner's request of 2026-11-28, after the G2 criteria (section 5). This is a change of the accepted decision, stated as one.
- **B4, B5 (accepted in round 1)**: filter, rate limits, mute, block and report ship in phase 3 with chat, and no non-local deploy happens before phases 1–4 pass (B4). The DO decides proximity, checks speed and jumps, sends text only to neighbours, pairs voice and relays signals only for pairs, and the scanner tests (unit and step h) prove it (B5).
- **B6 (decisions left open)**: Worker layout and wrangler config (Files, 2b, 2f), DO class `Room` and its core contract (11a), names (6f), message table with examples (8), pose units (8), room keys (2b, 4d), id, name and resume key (8), block keys and persistence (6d), voice call order and teardown (3d, 3g), report channel and retention (6d, 6h), filter file and match rule (6b, 11b), where the 16+ declaration lives (6g), which maps get the client (Braga only; Non-goals).
- **B9 (no alternatives)**: Alternatives considered, with 2a (five options), 3a (three options) and 3f.
- **M1 (sharding before visitors)**: one DO per city with cap 160 and a stated behaviour at the cap; the 60 m grid is an index inside that DO with neighbour-cell queries, so there are no socket moves and no cell-edge gaps (4b). Sharding waits for a measured peak over 120.
- **M2 (cost without source or model)**: dated sources (2a, 3b) and the table at 10, 50 and 150 (9d), with batched fan-out so outgoing messages grow with n (9a). The load test runs at and above the cap (phase 1: 100 and 200 bots against cap 160).
- **M3 (anonymous identity)**: a block keys on the server id and, for 30 minutes, the day's network hash; bans key on the network hash; the resume key keeps the id over a reload; 6d lists the abuse that remains.
- **N4**: the Worker is `p3d-social`, not `live`.

## Merge order

Social touches `main.js` (two lines), `people.js` (one new export), `walk.js` (phase 3), `crowd-models.js` (phase 5), `check-walk.mjs` (two flags), `api/_coder-core.js` and `api/_report-core.js` (exports only), `ui.js`, `package.json`, `.gitignore`, `cities/braga.json`, `cities/README.md`, `src/EGM.md`; the rest is new files. Proposed slot: after item 7, before items 5 and 6, in roadmap item numbers: items 2 → 2a → 3 → 11 → 4 → 7 → 8 → 5 → 6. Item 6 (HUD v2) then includes the `.social-*` boxes in its overlap test. Phase 1 has no visible client change and can merge at any time.

## Phases

Each phase takes the next free feature id in `feature_list.json` at its start (AGENTS.md) and adds a `claude-progress.md` entry; both files are in every phase's path list.

0. This spec accepted after its EGM review (no feature id).
1. **Server core.** Paths: `worker/src/room-core.js`, `keys.js`, `forward.js`, `text-filter.js`, `blocklist.js`, `names.js`, `phrases.js`, `cities.js`; `src/social-ice.js` (`icePolicy`, pure); `api/_coder-core.js`, `api/_report-core.js` (exports); `scripts/social-dev-server.mjs`; `scripts/social-core.test.mjs`, `scripts/text-filter.test.mjs`, `scripts/social-keys.test.mjs`; `package.json` (`ws`, `social:dev`). Load run: `--bots 100` and `--bots 200` with cap 160 (the extra 40 get 4003), CPU and memory in the commit message. `npm test` passes, the existing `coder-api` and `report-core` tests included.
2. **Presence.** Paths: `src/social.js` (gate, connection, lifecycle of 11d, presence store, column, and a minimal People panel: the list of names, the count line, "Try again" and the privacy line; on phones the count line lives there), `src/social-avatars.js` (far figures, tags), `src/social.css`, `src/people.js` (`createFigurePool`), `src/main.js`, `src/locales/ui.js` (presence strings), `scripts/check-social.mjs` (steps a, i, k, and j with the chat panel closed and the minimal People panel open; phase 2 can merge to `main`, so the panel it ships is checked), `scripts/check-walk.mjs` (12d), `package.json` (`check:social`), `src/EGM.md`, `cities/README.md`. `check-walk --budget only --query social=1 --social-bots 24` passes on desktop and phone.
3. **Chat, moderation and invite rooms (one phase, B4).** Paths: `src/social.js` (chat panel, phrases, reactions, free text where `caps.text`, text consent, People panel row actions: Mute, Block, Report, invite flows of 7b, "Go there"), `src/social-avatars.js` (bubbles), `src/social.css` (chat panel, phone sheet, bubbles, report and consent sheets), `src/walk.js` (11c), `src/locales/ui.js`, `scripts/check-social.mjs` (steps b, c, f and g chat parts, h, j with the chat panel open, m).
4. **Voice.** Paths: `src/social-voice.js` (lazy), `src/social.js` (mic button, M key, voice consent), `src/social.css` (mic button and its ring), `src/locales/ui.js`, `src/EGM.md` (`getUserMedia`), `scripts/check-social.mjs` (steps d, e, f and g voice parts, l). One phone measurement: CPU and battery drain for 10 minutes with 6 peers on the iPhone of the phase 6 live test; numbers in `claude-progress.md`.
5. **Near avatars (desktop).** Paths: `src/crowd-models.js` (11c), `src/social-avatars.js` (rigged tier), `scripts/count-crowd-tris.mjs`, `scripts/check-social.mjs` (the feet check in step a). `node scripts/count-crowd-tris.mjs` (the crowd GLB counter; `check:models` counts landmarks only), and `check-walk --budget only --query social=1 --social-bots 24` on desktop. This phase does not block phase 6.
6. **Deploy.** Paths: `worker/src/index.js`, `worker/src/room.js`, `worker/wrangler.jsonc`, `worker/package.json`, `worker/package-lock.json`, `.gitignore`, `cities/braga.json`, `scripts/check-social.mjs` (`--server wrangler`, steps n, o, p). Local end-to-end smoke: `npm run check:social -- --server wrangler` (optionally `--port N`; 12c). It starts `wrangler dev` in local mode itself, with no login, and runs every step but j against the real Worker and DO glue: forward and meta (a-c, h), pairs and the test ICE path (d-g, l), the invite `exp` alarm and `deleteAll` (m), the kill switch (n), a hibernation wake with live sockets (o), and the cleanup alarm and `/stats` (p). Then the owner actions (below), the `deploy` script from a clean `main` (2f), the `social.url` commit, and a live test on braga-3d.com with `?social=1`: a phone on mobile data and a desktop on Wi-Fi see each other, chat in an invite room, and talk through TURN (`chrome://webrtc-internals` shows a `relay` candidate pair). Then G0 trials.

## Gates

- Before any non-local deploy: phases 1–4 pass (`npm test`, `check:social` a–m), `check:social --server wrangler` passes (step n is the kill switch on the local `wrangler dev`), and owner decisions 1 and 4 are made. The same `--server wrangler` run is needed again before any deploy that changes `worker/` or the `api/` helpers it imports.
- Before voice on production: the phase 6 live TURN test passes.
- G1 and G2: section 5.
- Every merge: `npm run verify`, `npm test`, `npm run check:social` (internal mode), `node scripts/check-walk.mjs --budget only`, and `node scripts/check-walk.mjs --budget only --query social=1 --social-bots 24`. The browser checks need a served build and `PLAYWRIGHT_CORE`. A 77 (skip) is not a pass: it blocks the merge until the check runs.

## Owner actions

1. `cd worker && npx wrangler login` with the existing Cloudflare account (the one that runs life-mcp), after that account is on Workers Paid (decision 4); or with the new free account, if the owner picks that. Cloudflare dashboard → Billing → Notifications: a usage-based billing notification at $10 a month (2e).
2. Secrets: `npx wrangler secret put SOCIAL_SECRET` (a value from `openssl rand -base64 32`, pasted at the prompt, never used anywhere else), `STATS_TOKEN` (another `openssl rand -base64 32`; the only secret typed into `curl` for `/stats`), `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (the coder bot's values, already in Vercel env).
3. Cloudflare dashboard → Realtime → TURN: create a TURN key; `npx wrangler secret put TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. Cloudflare dashboard → Notifications: a usage notification for Realtime (TURN) egress at 500 GB a month.
4. Say "G0": the agent sets `SOCIAL_ON: "1"` in `worker/wrangler.jsonc`, commits on `main`, and runs `npm --prefix worker run deploy` from the clean `main` (2f). The owner sends the printed `wss://p3d-social.<subdomain>.workers.dev` address on the first deploy; the agent puts it in `cities/braga.json` and commits.
5. No DNS change and no Vercel env change in v1.

## Owner decisions

1. The controller name and contact for the privacy line (shared with public reports). Needed before the first non-local deploy (Gates).
2. Who reads reports within 24 h (default: the owner, in the Telegram chat).
3. Turn on Vercel Web Analytics in the Vercel dashboard (the code exists; needed 14 days before G1, section 5).
4. The Cloudflare plan and account, needed before the first non-local deploy (Gates). Default: Workers Paid ($5 a month) on the shared account; blast radius: one bill and shared included amounts with life-mcp, no outage of life-mcp (2e). Alternative: a separate free account for social, made by the owner; blast radius: social alone fails closed until 00:00 UTC on a heavy day. The agent takes the default unless the owner says otherwise, but cannot start the plan: it is a payment.
5. When to start G0 (`SOCIAL_ON: "1"`), G1 (remove the `?social=1` check) and G2 (`OPEN_TALK: "1"`).

## Risks, mitigations and rollback

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The open room is empty, so the feature looks dead | high | medium | invite rooms; the count and nearest-walker hint; G2 waits for numbers |
| Abuse in voice | medium | high | opt-in, 16+ declaration, open-room voice only at G2, mute and block at once, report, 30-minute ban, kill switch that ends live calls (3g) |
| A flood from many networks, or many awake invite rooms, raises the Cloudflare bill of the account shared with life-mcp | medium | low | Workers Paid has no daily cap, so life-mcp keeps running (2e); per-network limits and the invite mint caps (6e); the $10 billing notification; the kill switch (2f) |
| The owner picks a Free account against the default (decision 4) | low | medium | it must be a separate account, so life-mcp is out of the blast radius; social then fails closed to solo walk until 00:00 UTC on a heavy day (2e) |
| Slow senders that wait for hibernation reset in-memory windows (2d) | low | low | floods keep the DO awake, so the brakes hold for them; on Paid a slow sender costs cents, not service |
| TURN credential harvesting as a general relay | low | medium | credentials only for live pairs, TTL 30 min, 4 mints per connection and 64 per network hash per hour, the usage notification |
| Forged `x-social-*` headers give another network hash or another room's `exp` | low | high | `forwardRequest` builds the DO request from a new `Headers` object and always sets its headers (2b); unit test and step h |
| A school or family network hits the per-network caps | medium | low | caps sized for one class (32 open, 600,000 messages an hour, 6e); per-connection limits are the main brake |
| TURN not on the Free plan or not set | low | medium | voice says "Voice could not connect."; text and presence still work; phase 6 tests it live |
| Echo without headphones (Web Audio output and the browser's echo canceller) | medium | medium | consent sheet advises headphones; the live test checks two laptops on speakers; if echo shows, route the panned output through a `MediaStreamDestination` into the `<audio>` element |
| iOS switches the audio route when the mic opens | medium | low | live test on an iPhone in phase 6; note in `claude-progress.md` |
| Phone CPU or battery with 6 relayed peers and their analysers | medium | low | `equalpower` panning when `lite`; the phase 4 measurement |
| Budget overrun with many walkers | low | medium | caps of section 10, measured gate with 24 bots |
| DO overload in one city | low | medium | cap 160 × 5 poses a second under the 1,000 requests a second soft limit; batched fan-out |
| Carrier NAT: a ban or a block's network part hits unrelated people on one /24 | medium | low | bans and the network part of blocks last 30 minutes; the network part skips valid resume keys (6d) |
| Ban evasion by a network change; an innocent walker banned by 3 colluding networks | medium | medium | accepted for v1 (6d, what remains possible); the owner reads every report |
| The 16+ declaration is not checked | high | medium | free text and voice for strangers only at G2; counsel check before G1 if a city body adopts the map (6g) |
| Filter misses (spelled-out numbers, look-alike letters) and false positives | medium | medium | the test lists of 6b; report; the owner adds entries to `blocklist.js` |
| A leaked invite link | medium | medium | 24 h codes that end for everyone inside, cap 8, block, report and the 30-minute ban, a new link for the friends (4d); no owner controls in v1 |
| A flood of report messages to the owner's Telegram chat from many invite rooms | low | low | one budget of 20 an hour per city in the open-room DO while it is awake (6d); after hibernation the count starts at 0, so reports paced more than about 10 s apart into an empty open room can each pass, about 360 an hour at worst, each sender still held to 3 per 10 minutes; invite mint caps (6e) |
| Personal data | low | high | no IP address stored or forwarded to the DO, a day-salted network hash, no chat or audio storage, report text plain and limited, observability off |
| A modified client listens from afar | low | high | server proximity, speed and jump rules, relay of signals only for pairs, the honest side closes; step h and the scanner unit test |

Rollback: set `SOCIAL_ON: "0"` in `worker/wrangler.jsonc`, commit on `main`, deploy from the clean `main`; or, in an emergency, the dashboard variable edit, then the same commit (2f). Every socket drops, live voice ends within 2 s, clients get 503 and walk alone. Or remove `social.url` from `cities/braga.json`, or revert the client branch. The Worker has no data to migrate.

## Testable success measures

- `npm test`: every case in 12b.
- `npm run check:social`: steps a–m pass, each in the languages 12c names (step j in en, pt and ru).
- `npm run check:social -- --server wrangler`: every step but j passes against the local `wrangler dev`, n, o and p included.
- `check-walk --budget only --query social=1 --social-bots 24`: desktop ≤ 329 calls and 3.36 M triangles, phone ≤ 191 and 1.59 M.
- Phase 6 live test: presence, chat and voice through TURN between a phone on mobile data and a desktop.

## Noticed, not touched

- On a phone, `.sm-bar` (centred, top 74 px, up to the full width) may overlap `.walk-report` (top-right 68 px). Not measured. Item 6 (HUD v2) owns it.
- The roadmap row for item 8 still says "new `p3d-live` repo" and "preset-phrase chat" only; this spec changes both (Files changed, section 5). The roadmap index needs a one-line update when the spec is accepted.
- In walk mode a click on the compass still calls `rig.flyTo` (`src/main.js:2133-2139`), an orbit-mode action, while the walk sets the camera and `rig.controls.target` each frame (`src/walk.js:696-697`). What the click does in walk mode was not checked. Social hides the compass on phones while it is on (7a); the desktop case is not touched.
- `emit()` in `src/events.js:27` could carry social events (joins, phrases, voice minutes) to Web Analytics for the G2 figure. Not in v1: `/stats` is enough.
