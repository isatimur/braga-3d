# Spec: Learning v1 — café errand, sign glossary, phrase book (braga-3d, `?learn=1`)

Roadmap item 4 in `docs/plan-next-program-2026-11-27.md`. Answers review findings M16, M17 and M11 in `docs/egm-review/next-program-round1.md`. Status: revision 4, 2026-11-27, after EGM round 3 (`docs/egm-review/learn-v1-round3.md`, resolution in `-round3-resolution.md`; rounds 1 and 2 in the same folder, each with a `-resolution.md`). Feature id: the next free id in `feature_list.json` at phase 0, expected **braga-041** (plan `:37`: walk budget took braga-038, and item 3 merges before this item).

## Goal

A separate phrase app teaches words out of context. In the street game the words sit on the signs, objects and people the walker meets, so each word has a place and a use. That is why v1 puts the lessons inside `/play`.

The owner learns European Portuguese (pt-PT, not Brazilian) in the street game on `/play`. Version 1 is small:

1. **One café errand.** Tiago, the street musician, asks the walker to buy him a galão from Dona Rosa. At Dona Rosa the walker picks one of three replies: the right phrase, a grammatical but impolite phrase, and a phrase with a deliberate, marked error. A card explains each wrong reply. Only the right reply moves the errand on.
2. **A sign and object glossary.** Near a shop sign or a street object that has an entry, the walker sees the Portuguese word with its article (o/a). A card gives the gloss in English or Russian. Speech plays only with a voice whose language is exactly pt-PT; otherwise the card shows text only.
3. **A phrase book** with a fixed spaced-repetition rule, stored on the device only.

Everything sits behind `?learn=1` on `/play`. Without the flag, nothing loads and nothing changes. With the flag, the feature starts only under the review gate in section 1.

Roadmap decision 1 reads, word for word: "A native pt-PT reviewer for the learning lines (item 4 cannot go public without one)." The roadmap table gives the gate of item 4 as "spec review + owner names a pt-PT reviewer before it goes public". This spec reads "public" as "served to visitors without a visible 'not reviewed' mark". Under that reading, the gate in section 1 keeps unreviewed text off the public site: it shows only on a local host or with `&unreviewed=1`, and always with the mark. The owner confirms or rejects this reading in open question 4.

Non-goals for v1: new walker actions (sit, jump, bike, tram; finding M11), tradition cards (they belong to the calendar, `docs/specs/calendar.md`), pre-recorded audio, free-text input, accounts, any network call except the fetch of `data/learn.json`.

## Prerequisites (roadmap)

- **Roadmap merge order** for the Braga items: "2 → 2a → 3 → 4 → 7 → 5 → 6" (plan `:33`). Item 2 (budget probe) changes `scripts/check-walk.mjs`, and `scripts/check-learn.mjs` copies its frame (CLI, `PLAYWRIGHT_CORE`, profiles). Item 3 (map-mode savings, `docs/specs/perf-port.md`) edits `main.js` and `life.js`, so the line anchors in those files move. So this branch starts from a `main` that has items 2, 2a and 3; `check-learn.mjs` copies the merged `check-walk.mjs`; phase 0 finds each `main.js` and `life.js` anchor again by its code text.
- **Roadmap item 2a** (`npm run verify` runs the unit tests) is its own small feature and merges **before** this one, as the roadmap says ("before 4", plan `:27`). After 2a, `scripts/learn.test.mjs` is a verify and CI gate. This feature does not change `scripts/verify.mjs`.
- **Roadmap item 2b** (the guide speaks only with a pt-PT voice) is its own small feature, "after 4 (own branch from main)" (plan `:28`). AGENTS.md allows one feature at a time per repo, and the phases below are commits on this feature's branch, not merges. So 2b branches from `main` after this feature merges, and switches `src/guide.js:322` to `pickVoice`. `speech.js` is stable from phase 2 on, so 2b can be planned then. This feature does not change `src/guide.js`.

## Facts (with evidence)

- `/play` opens walk mode in the first walk district, Porta Nova to Rua do Souto (`src/main.js:74-78`, `cities/braga.json:10-12`). Street missions load only on `/play` when walk mode starts (`src/main.js:1312-1316`). A failure in that loader drops the missions: `.catch(() => { missionsLoad = null; })` (`src/main.js:1316`).
- `MISSIONS` stores `{ pt, en, ru }` per line (`src/street-missions.js:65-86`). In this repo `pt` means pt-PT: `locale` maps `pt` to `pt-PT` (`src/i18n.js:15`). `L(o)` picks the line for the UI language (`src/street-missions.js:39`).
- A giver has at most one mission: `MISSIONS.find((q) => q.giver === p.id)` (`src/street-missions.js:302`). Four people give missions (pasteleira, estudante, taxista, avo-minhota). Tiago (`musico`, `src/street-missions.js:51-52`) gives none. He stands about 90 m from Dona Rosa (`pasteleira`, `:43-44`).
- Talk range is `TALK_M = 4.5` m; a stop is reached within `REACH_M = 5` m (`src/street-missions.js:36-37`, `:451`). 1 world unit is 4 m (`METRES_PER_UNIT`, `src/geo.js:11`; `M`, `src/street-missions.js:35`).
- `update()` closes any open dialogue when the person leaves talk range: `if (talking && !riding && (!near || near.id !== talking.id)) hush();` (`src/street-missions.js:423`). The test hook `talk(id)` opens a dialogue at any distance, so it closes on the next frame unless the walker stands within `TALK_M`.
- The clock always runs: `start()` sets `left: m.seconds` (`:317`); `update()` decrements it (`:436`), draws the clock and the `sm-hurry` class (`:448-450`) and fails the mission at zero (`:455-457`). `end(true)` adds `Math.round(run.left) * 5` to the points (`:329`). `end(false)` always shows `L(UI.late)` (`:336`). `end()` emits the event and only then sets `run = null` (`:338-339`). The `state` getter calls `run.left.toFixed(1)` (`:469`). There is no dialogue choice at a stop today.
- `update()` sets `stopBeam.visible = true` on every frame of a run (`:438`). The person beams fade as the walker comes near (`:394-395`); the stop beam does not.
- `main.js` calls `missions?.update(dt)` with no try/catch (`src/main.js:1925`). `main.js` has a frame counter, `__braga.frames` (`:1961`).
- The dialogue DOM (`.sm-dialog`, `:257-260`) and `say()`/`hush()` (`:273-295`) are private to `createStreetMissions`. `say()` draws only plain-text buttons. `accept()` clicks the first `.sm-primary` button (`:472`).
- Escape during a mission dialogue leaves walk mode. The page dispatcher hands every key to `walk.onKey` while walking (`src/main.js:1522`); `walk.onKey` calls `stop()` on Escape (`src/walk.js:545-547`), which sets `active = false` at once (`:612`). The Escape branch in `street-missions.js:373` then returns early, because `walk.active` is false (`:366`).
- The walker has test hooks `teleport(x, z)` (world units; returns false on a blocked point, `src/walk.js:868-876`) and `turn(toYaw, toPitch = 0)` (sets the facing at once, `:893-896`), exposed as `window.__braga.walk` (`src/main.js:1327`).
- The mission save is its own key, `braga-street-missions-v1` (`src/street-missions.js:38`, `:248-250`). `game-progress.js` is the Azulejo drone game's save (`src/game-progress.js:1-6`). Finding M16's "reuse game-progress storage" therefore means "reuse the guarded storage pattern", not the key. The closest pattern is `src/quest-progress.js:93-149`: a versioned `v`, a pure `migrateProgress`, a guarded read and write, and unit tests.
- The mission object has test hooks `talk(id)`, `accept()`, `setLeft(s)`, `state` (`src/street-missions.js:465-480`), exposed as `window.__braga.missions` (`src/main.js:1315`). The `mission_*` events carry `route: data.id` (`src/main.js:1314`); the new mission adds the route value `galao`.
- Speech exists only inside `createGuide` (`src/guide.js:308-325`). It guards the API (`canSpeak`, `:124`; `addEventListener?.('voiceschanged')`, `:314`), but its voice choice falls back to **any** voice whose language starts with `pt` (`:322`). On a machine with only a pt-BR voice, the guide speaks Brazilian Portuguese. Finding M17 names this fault; roadmap 2b fixes it.
- Sign kinds: `ICON` in `src/pois.js:297` (not exported); `SIGN_KINDS = Object.keys(ICON)` is exported (`:299`). `pois.js` imports `three`, `./city.js` and `./traffic-model.js` (`:28-30`); `city.js` reads `import.meta.env.VITE_CITY` at load (`src/city.js:33`), so `node --test` cannot import `pois.js`. Each sign item is `{ poi, icon, x, y, z, open }` in world units (`src/pois.js:458-466`).
- Street furniture types are the keys of `FURNITURE` (`src/streetscape.js:446-480`, not exported): `tall`, `lantern`, `bench`, `bollard`, `table`, `umbrella`, `tree`. `streetscape.js` builds `F` from them (`const F = {}` at `:1281`, the loop at `:1282`). The built street is `{ ..., signs, terraces, spots, furniture: F }` (`:1803`). `furniture[type]` is a flat array with stride 6, `[x, y, z, yaw, scale, colour]` (`:1283`, `:1801`; read by `src/walk.js:319-321`). A terrace is `{ poi, open, seats }`, where `seats` holds indices into `spots.x` / `spots.z` (`:1470`, `:1532-1555`). Walk mode reads the built street through `street: () => life?.street?.built ?? null` (`src/main.js:1299`); it is null until the deferred life layer loads (`src/main.js:325`, `:2150`). The street data is built once per streetscape (`built = build(...)`, `src/streetscape.js:533`); after that `signs`, `terraces`, `spots` and `furniture` do not change. Only the instanced draw ring is refilled around the camera (`:13-15`, `fillLayer`). `life.street` itself is replaced by a layer retry (`retryStreet()`, `src/life.js:1341-1344`) or created by a first switch-on (`setStreet(true)`, `:1334-1338`).
- Not every furniture type is drawn. In lite mode (`LITE = perf.lite`, `src/main.js:67`, passed as `lite` to `createLife` at `:2150`) the streetscape draws only `KEEP = ['tall', 'lantern', 'table', 'umbrella']` (`src/streetscape.js:1562`); `bench`, `bollard` and `tree` stay in `furniture` but get no mesh. A type with no items gets no mesh either (`:1565`). The layers are `built.layers` (`:1590`, returned at `:1803`). A layer is on screen only while `l.mesh.visible`: `fillLayer` sets it when the ring around the camera has items (`:1642`), and parasols hide at night (`night < 0.6` is required, `:1740`). Switching the Street layer off only sets `street.object.visible = false` (`src/life.js:1337`); `built` stays non-null.
- Landmark items carry `data.id` and `center` (`src/main.js:269-270`, `:1298`); their outlines in world units are `outlines[i]` (`src/main.js:256`).
- The scene clock: `life.live.now()` gives the Lisbon wall clock, or the `?now=` instant (`src/live.js:286-300`). `lisbonClock(date).hour` turns it into the Lisbon hour, a fractional number (`src/traffic-model.js:43`, `:47`).
- No key handler in `src/` binds `KeyL` or `e.key === 'l'` (grep, 2026-11-27). Physical keys (`e.code`) work on the Russian layout.
- Hand-written content data with an `_about` string and a unit test: `data/quest.json` and `scripts/quest.test.mjs`. This file follows that pattern.
- `npm test` runs `node --test scripts/*.test.mjs` (`package.json:14`). Until roadmap 2a lands, `npm run verify` does not run it (`scripts/verify.mjs`) and CI runs only verify (`.github/workflows/verify.yml`).
- Browser checks use `playwright-core` through the `PLAYWRIGHT_CORE` path and exit 77 without it (`scripts/check-walk.mjs:24-28`). Their options are `--base` (default `http://localhost:5471/`) and `--out` (default empty: no screenshots) (`:18-23`). The repo has no `@playwright/test`. No browser check covers street missions today.
- The service worker serves `/data/*.json` network first (`public/sw.js:67-68`), so a slow network delays every data fetch; nothing times it out.
- The build copies all of `data/` into `dist/` (`copyRuntimeData`, `vite.config.js:42-71`), so every file in `data/` is fetchable on the live site. `vercel.json:42-44` sets cache headers for `/data/(.*)`. `public/robots.txt` allows everything.
- The build puts the bundle in `dist/static/` (`vite.config.js:80`); the main chunk is `dist/static/index-<hash>.js`. Reference size (the `dist/` of 2026-11-26, before HEAD): 370 323 bytes with `gzip -9`.
- `src/events.js` is the analytics bus; it must not grow (finding B7). The errand reuses `mission_start`, `mission_pass` and `mission_fail` through `onEvent` (`src/street-missions.js:322`, `:338`). Nothing new is emitted.
- Java 21 and Docker are present on the owner's machine (owner's report, 2026-11-27; not checked by this revision). LanguageTool is not installed.

## Files changed

| File | Change |
|---|---|
| `data/learn.json` | **new.** All learning text: mission, errand, glossary, phrases, UI labels. Schema in section 2. |
| `data/lt-exceptions.json` | **new.** LanguageTool false positives: `[{ "rule", "text", "reason" }]`. Starts as `[]`. |
| `src/street-kinds.js` | **new.** Side-effect-free data: `SIGN_ICON` (the old `ICON` map) and `FURNITURE_TYPES`. Node can import it. |
| `src/pois.js` | Add `import { SIGN_ICON as ICON } from './street-kinds.js';` at line 31, after the other imports (`:28-30`); delete the `ICON` literal at line 297. No change in behaviour. |
| `src/streetscape.js` | Add `import { FURNITURE_TYPES } from './street-kinds.js';` after the imports (`:28-37`). Line 1282: `for (const k of FURNITURE_TYPES) F[k] = [];`. `FURNITURE_TYPES` keeps the `FURNITURE` key order (`tall, lantern, bench, bollard, table, umbrella, tree`), because `Object.entries(F)` (`:1563`) sets the layer order. `KEEP` (`:1562`) does not change. A `FURNITURE` key that is missing from the list makes `put()` throw inside `build()`. The streetscape's own catch (`:535-541`) then marks the street layer failed, so the street level is empty for every visitor. CI does not see this, but `check-walk.mjs:87` (more than 1000 lane points) fails on it. |
| `src/learn.js` | **new.** Lazy chunk, browser only. Loads `data/learn.json`, applies the review gate, attaches the errand to the missions, runs the errand dialogue, the glossary scan, the chip, the cards and the phrase book. Interface in section 3. |
| `src/learn-core.js` | **new.** Pure functions, no DOM, no `import.meta`, no browser globals. Imports only `METRES_PER_UNIT` from `./geo.js`; never `traffic-model.js`, `city.js` or `three`. Unit tested. Exports in section 3. |
| `src/speech.js` | **new.** `canSpeak()`, `sameLang`, `pickVoice(voices, lang)` (exact match only), `speak(text, voice, lang)`, `onVoices(cb)`. Every browser call is guarded. Node can import it. |
| `src/street-missions.js` | `addExtra()` for extra missions and their hooks; untimed missions; a stop that opens a dialogue and waits; a give-up option for untimed missions; every hook call guarded; `say()` takes rich actions and a card; `state.run` adds `waiting`. Section 4. |
| `src/street-missions.css` | Rules for `.sm-card`, `.sm-sub`, `.sm-btn-sub` (a button's second line) and a scroll limit on the dialogue. |
| `src/learn.css` | **new**, imported by `learn.js` (so it lands in the learn chunk). The rules in section 3, "DOM and CSS". |
| `src/main.js` | Reads `?learn=1` on `/play`; declares `let learn = null`; starts the learn chunk with the missions chunk and attaches learn after the missions start; ticks it in try/catch. About 20 lines. Section 1. |
| `src/EGM.md` | The side-effect registry: the `localStorage` keys `braga-learn-v1` and `braga-learn-v1-bad`, the fetch of `data/learn.json`, `window.__braga.learn`, the URL flags `learn=1` and `unreviewed=1`, and the modules `learn.js`, `learn-core.js`, `speech.js`, `street-kinds.js`. |
| `vercel.json` | One header entry: `X-Robots-Tag: noindex` on `/data/learn.json`. |
| `scripts/check-pt.mjs` | **new.** The grammar gate, `npm run check:pt`. |
| `scripts/pt-markers.mjs`, `scripts/check-pt-markers.mjs` | **new.** The pt-BR marker rules, the register advice and their checker, `npm run check:pt-markers`. Tests: `pt-markers.test.mjs`, `check-pt-markers.test.mjs`, `check-pt.test.mjs`. |
| `scripts/learn.test.mjs` | **new.** Data contract, core and speech unit tests (part of `npm test`). |
| `scripts/check-learn.mjs` | **new.** Browser learner test with a fixed clock (`npm run check:learn`). |
| `package.json` | Three scripts: `check:pt`, `check:pt-markers`, `check:learn`. No new dependency. |
| `AGENTS.md` | One line each for `check:pt`, `check:pt-markers` and `check:learn` in the command list. |
| `feature_list.json`, `claude-progress.md` | Feature entry under the id taken at phase 0 (expected braga-041), and evidence. |

Not changed: `src/events.js`, `src/guide.js` (roadmap 2b), `src/game-progress.js`, `scripts/verify.mjs` (roadmap 2a), `vite.config.js` (see section 1).

## Design

### 1. The flag and the review gate

`main.js` sets `const LEARN = PLAY && CITY.id === 'braga' && new URLSearchParams(location.search).get('learn') === '1';` (learn is Braga-only; Porto and the town maps copy this engine). The flag is not saved: a reload without `?learn=1` turns it off. When `LEARN` is false, `learn.js` and `data/learn.json` are never requested.

When `LEARN` is true, `learn.js` fetches the data and then applies the gate. `learnAllowed` in `learn-core.js` is pure: it takes every input as an argument and reads no global. `learn.js` calls it as `learnAllowed({ reviewed: data.review?.status === 'reviewed', dev: import.meta.env.DEV === true, host: location.hostname, params })`. The first matching row of the table wins. Only `learn.js` reads `import.meta.env`; Vite replaces it at build, and Node never imports `learn.js`.

| Condition | Learn starts | "Not reviewed" mark |
|---|---|---|
| `reviewed` is true | yes | no |
| `host` is `localhost`, `127.0.0.1` or `[::1]` (the value of `location.hostname` for IPv6), or `dev` is true | yes | yes |
| `params.get('unreviewed') === '1'` (any host, for the owner's phone and preview deploys) | yes | yes |
| `open` is true (the city key `show_unreviewed`, Braga since 2026-12-22) and `unreviewed` is not `0` | yes | yes |
| none of these | no: `createLearn` logs one `console.info('[braga] learn: not reviewed')` and resolves to `null`; the missions run without the errand | — |

The mark is a pill `.learn-badge` above the phrase-book button (ui key `badge_unreviewed`) and the footer line `not_reviewed` on every learn card and on the errand dialogue. Both stay while the gate gave "mark". Tiago's lines (the mission `ask`, `done`, `giveup`, `dropped`) and the mission bar go through the old `say()` path of `street-missions.js` and carry no footer; the badge stays on screen for the whole walk, so the mark is still visible while they show.

**The copy into `dist/`.** `data/learn.json` is copied into `dist/` like every data file and is fetchable at `/data/learn.json` on every deploy. This revision keeps that, because `&unreviewed=1` on the live site needs the file. The file states its own status (`review.status`, `_about`), nothing links to it, and `vercel.json` adds `X-Robots-Tag: noindex` for it, so search engines do not index the unreviewed text. `data/lt-exceptions.json` is copied too; it holds only rule ids, short quoted texts and reasons, and nothing reads it at run time. `vite.config.js` does not change. Open question 4 asks the owner to confirm this.

**Load and failure isolation.** Street missions never wait for learn. The missions start as today; learn attaches to them when its own load resolves.

- The fetch is `fetch(assetUrl('data/learn.json'), { cache: 'no-cache', signal })`, then `(r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))`, the pattern of `src/game.js:127-128`, with `signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(5000) : undefined`. The 5 s limit covers the response and the body. It is not `dataPath`, because learn is Braga-only.
- `main.js` declares `let learn = null; // learning v1 (learn.js), only with ?learn=1` beside `let missionsLoad` (`src/main.js:723`), and `const LEARN = ...` (above) beside `PLAY`.
- The missions loader in `onEnter` (`src/main.js:1312-1316`) becomes, written out in full:

```js
if (PLAY && CITY.walk_districts?.length && !missionsLoad) {
  // the learn chunk loads with the missions chunk; the missions never wait for it
  const learnMod = LEARN ? import('./learn.js').catch((e) => { console.warn('[braga] learn off', e); return null; }) : null;
  missionsLoad = import('./street-missions.js').then(({ createStreetMissions }) => {
    missions = createStreetMissions({ scene, walk, project, heightAt, heading: (CITY.walk_districts[0].headingDeg ?? 90) * (Math.PI / 180), onEvent: (name, data) => emit(name, { city: CITY.id, route: data.id, lang: language }) });
    debug.missions = missions;
    learnMod?.then((m) => m && m.createLearn({
      walk, missions, debug,
      street: () => (life?.street?.object?.visible ? life.street.built : null),
      landmarks: () => marks.items.map((it, i) => ({ id: it.data.id, outline: outlines[i] ?? null })),
      now: () => life?.live.now() ?? new Date(),
      params: new URLSearchParams(location.search),
    })).then((l) => { learn = l ?? null; }).catch((e) => { console.warn('[braga] learn off', e); });
  }).catch(() => { missionsLoad = null; });
}
```

- Learn is created only after `createStreetMissions` returned. If that throws, no learn exists, `missionsLoad` is reset as today, and the next `onEnter` tries again with nothing to leak. After a success `missionsLoad` stays set, so `createLearn` runs at most once per page.
- A gate refusal resolves to `null` with only the `console.info`. A learn failure (network, timeout, JSON, any throw in `createLearn`) logs one `console.warn('[braga] learn off', e)`. In both cases the missions keep running without the errand.
- In the frame loop, after `missions?.update(dt)` (`src/main.js:1925`): `if (learn) try { learn.update(dt); } catch (e) { console.error('[braga] learn failed', e); try { learn.dispose(); } catch {} learn = null; }`. `update()` does nothing after `dispose()`.
- Errand hooks run inside `missions.update()`, which has no try/catch in `main.js`. So `street-missions.js` guards every hook call (section 4): a throw ends the errand once with the `mission.dropped` banner, logs one `console.error('[braga] learn hook failed', e)`, removes the errand and calls the `onError` that learn passed, which disposes learn.
- `learn.dispose()` detaches the errand: a running errand ends once with the `mission.dropped` banner, so the walker never stands at Dona Rosa with a dead dialogue.

A fault in learn never stops the frame loop or the missions.

### 2. Data: `data/learn.json`

A **line** is `{ "pt": string, "en": string, "ru": string, "reviewed": false }`. Every Portuguese text in the file is the `pt` of a line, so `check:pt` and the unit test find all of them by walking the tree for objects with a `pt` key. Optional line fields:

- `"deliberate_error": { "wrong": "uma galão", "right": "um galão", "rule": "<LanguageTool rule id>" }`: the line has an intended error. `wrong` occurs exactly once in the line's `pt`. `check:pt` requires a LanguageTool match that covers `wrong` (defined below), with `rule` once it is recorded. `rule` is `null` until the first run. A line with `deliberate_error` has no `lt_ignore`, so match offsets refer to the line's own `pt`.
- `"lt_ignore": ["uma galão"]`: spans that quote an error (in an explanation). `check:pt` masks them before it sends the line (below). Each must occur in the line as a whole span.
- `"ptbr_ok": [{ "rule": "celular", "reason": "membrana celular is pt-PT" }]`: excuses a pt-BR marker hit of that rule on this line (`check:pt-markers`, section 8). Each entry needs a known rule id and a non-empty reason.

**Masking (`ltMask(pt, ignore)` in `learn-core.js`).** For each span `s` of `ignore`, in order: `pt = pt.replace(new RegExp('(?<![\\p{L}\\p{N}])' + escapeRe(s) + '(?![\\p{L}\\p{N}])', 'gu'), 'isto')`, with `escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`. The match is case-sensitive and only whole: the letters or digits right before and right after the span must not be letters or digits. So `eu quer` does not match inside `eu quero`, and the result never has `isto` glued to a letter. The unit test and `check:pt` call the same function.

**A match that covers `wrong` (`coversWrong(match, pt, wrong)` in `learn-core.js`).** Let `ws = pt.indexOf(wrong)` and `we = ws + wrong.length`. A LanguageTool match `{ offset, length }` covers `wrong` when `length > 0`, `offset < we` and `offset + length > ws`: its span overlaps the `wrong` span by at least one character. A match on the article only ("uma") or on the noun only ("galão") covers it; so does a match that runs a little past it. The unit test and `check:pt` call the same function.

**Ids.** Every `id` value in the file is unique across the whole file and is kebab case. The store (section 7) keeps only two kinds of key: `p:<phrase id>` and `g:<glossary id>`. Nothing else enters the store. An errand element that teaches a phrase points at it through `phrase` (what the walker says) or `reply_phrase` (what Dona Rosa says); then the phrase's `pt` occurs in the element's `pt`. Either field may be `null` (no phrase). A glossary entry lists the phrases its card shows in `phrases[]`; those phrases need not occur in the entry's line.

```json
{
  "_about": "Learning v1 (src/learn.js, /play?learn=1). pt is pt-PT, AO90 spelling. Every Portuguese text is a line { pt, en, ru, reviewed }. Ids are unique in the whole file. Store keys are p:<phrase id> and g:<glossary id>. NOT reviewed by a native speaker until review.status is 'reviewed'. scripts/learn.test.mjs and scripts/check-pt.mjs check this file.",
  "v": 1,
  "pt_variant": "pt-PT",
  "review": { "status": "not-reviewed", "reviewer": null, "reviewed_on": null },
  "ui": { "try_again": "<line>", "...": "<line>" },
  "mission": { "id": "galao", "giver": "musico", "stops": ["pasteleira", "musico"], "seconds": null, "points": 200, "dialog_at": 0,
               "title": "<line>", "ask": "<line>", "goal": "<line>", "done": "<line>", "giveup": "<line>", "dropped": "<line>" },
  "errand": {
    "speaker": "pasteleira",
    "greet": [ { "id": "greet-morning", "from_h": 6, "to_h": 13, "line": "<line>", "phrase": "bom-dia" } ],
    "choices": [ { "id": "order-right", "kind": "right", "say": "<line>", "reply": "<line>", "note": "<line>",
                   "phrase": "queria-galao", "reply_phrase": null } ],
    "thanks": [ { "id": "thanks-m", "say": "<line>", "phrase": "obrigado" } ],
    "thanks_note": "<line>",
    "farewell": { "id": "farewell", "line": "<line>", "phrase": "ate-a-proxima" }
  },
  "glossary": [ { "id": "farmacia", "article": "a", "word": "farmácia",
                  "line": { "pt": "a farmácia", "en": "pharmacy", "ru": "аптека", "reviewed": false },
                  "note": null, "cognate": false, "phrases": [],
                  "bind": { "poi": ["pharmacy"], "furniture": [], "landmark": [], "terrace": false } } ],
  "phrases": [ { "id": "obrigado", "line": "<line>", "hint": { "en": "a man says this", "ru": "говорит мужчина" }, "keep": [] } ]
}
```

- `ui`: the keys in the table "UI labels" (section 9). Each value is a line.
- `greet[]`: `from_h` and `to_h` are whole Lisbon hours, 0-24. The range is half-open. If `from_h < to_h`, it matches `from_h <= h < to_h`. If `from_h > to_h`, it wraps past midnight and matches `h >= from_h || h < to_h`. Every hour 0-23 matches exactly one entry (no gap, no overlap).
- `choices[].kind`: one of `right`, `impolite`, `error`.
- `choices[].phrase` is `queria-galao` for `right` and `null` for the other two; `reply_phrase` is `repetir` for `error` and `null` for the other two.
- glossary `line.en` / `line.ru` are the glosses. `cognate: true` allows the gloss to contain the word (en "hotel"). `phrases` lists phrase ids the card shows.
- phrase `accept` (optional): the answers a typed card takes; the first is `line.pt` (section 10b).
- phrase `hint`: a short remark shown under the review prompt (for example to tell "Obrigado" from "Obrigada"). `keep`: pt words that may appear in the gloss (loanwords such as "galão").
- Glosses (`en`, `ru` of glossary lines and phrase lines) hold no remarks: no «», no parentheses. Remarks go in `hint` or `note`.

### 3. `src/learn.js` interface

```js
export async function createLearn({ walk, missions, street, landmarks, now, params, debug })
// resolves to { update(dt), dispose() } when learn starts, to null on a gate refusal;
// rejects on a fetch, timeout or parse failure, or on any throw while it starts
```

| Input | Used for | While it is null or not ready |
|---|---|---|
| `walk` | `walk.position` (x, z, yaw; `src/walk.js:854-856`), `walk.active` (hide all learn UI outside walk), `walk.riding` (hide the chip) | never null: learn is created after walk mode starts |
| `missions` | `missions.addExtra(mission, hooks, onError)` (section 4) | never null: learn is created after the missions |
| `street()` | the built street: `signs.items`, `furniture`, `terraces`, `spots`, `layers` | null until the life layer loads, and null while the Street layer is off (`main.js` returns `built` only when `life.street.object.visible`): no sign, furniture or terrace candidates; landmarks still work |
| `landmarks()` | `[{ id, outline }]`; `outline` is an array of `{ x, z }` points in world units (`project()` results, `src/main.js:256`, `src/geo.js:27-30`) | an entry with a null outline is skipped |
| `now()` | the scene clock for the greeting: `greetFor(greet, lisbonClock(now()).hour)` | `life` null: `new Date()`, read in Lisbon time by `lisbonClock` |
| `params` | the gate (`unreviewed=1`) | — |
| `debug` | sets `debug.learn` (below) | — |

The greeting follows the scene clock, so `?now=` changes it. The phrase-book day follows the device clock (`Date.now()`), on purpose: `?now=` previews a scene, and it must not move the learner's reviews. The browser test fixes both with `page.clock`.

While it starts, after the gate, `createLearn` calls `const detach = missions.addExtra(data.mission, { open, pass }, () => dispose())`. If `addExtra` refuses (it returns `null`), the glossary and the book still run, without the errand. If anything throws after `addExtra`, `createLearn` calls `detach()` and removes its DOM before it rejects, so a failed start leaves no errand behind.

Returned:

- `update(dt)`: called every frame by `main.js`. It hides the learn root when `!walk.active`; it closes `.learn-panel` when `.sm-dialog` is visible; every 0.25 s it runs the glossary scan and updates the chip. It does nothing after `dispose()`.
- `dispose()`: calls `detach()` (a running errand ends with the `mission.dropped` banner), removes the DOM and the key and voice listeners, and sets `debug.learn = null`. A second call does nothing.

`debug.learn` (tests and debugging): `state` (`{ gate, mark, voice, items, due, drawn }`: `voice` is the chosen voice's `lang` or `null`, `items` and `due` are the counts of known and due items, `drawn` is the list of furniture types on screen, section 5), `lookup(id)` (opens the glossary card of `id`), `candidates(radiusM)` (all bound objects within `radiusM` of the walker, in the order of `byDistance` below: `{ id, kind, type, x, z, d }`, where `kind` is `sign`, `furniture`, `terrace` or `landmark`, `type` is the POI kind or the furniture type (else `null`), `x`, `z` are world units and `d` is metres), `dayNo(ms)`, `store()` (a copy of the stored object), `openBook()`.

**`src/learn-core.js` exports.** All are pure; none reads a global. World units in, metres where named.

```js
export const INTERVALS = [1, 3, 7, 14, 30];
export const SESSION_MAX = 20;
export const STORE_KEY = 'braga-learn-v1';
export function dayNo(ms) -> integer                                    // section 7
export function learnAllowed({ reviewed, dev, host, params }) -> { start: boolean, mark: boolean }  // section 1
export function inHours(fromH, toH, hour) -> boolean                    // section 2, greet[]
export function greetFor(greet, hour) -> greet entry | null             // floors the fractional hour; the first entry that matches
export function nearestOnOutline(outline, x, z) -> { x, z } | null      // outline: [{ x, z }], closest point on its edges
export function buildCandidates({ glossary, built, drawn, landmarks, pos }) -> [{ id, kind, type, x, z, g, k }]
  // built: street() or null; drawn: Set of drawn furniture types; landmarks: [{ id, outline }]; pos: { x, z }
  // g: index of the entry in glossary[]; k: index in the list, built in the order signs, furniture, terraces, landmarks
export function byDistance(cands, pos) -> [{ ...cand, d }]              // d in metres; sorted by d, then g, then k
export function pickNearest(cands, pos, { maxM = 10, halfDeg = 50 } = {}) -> cand | null  // pos: { x, z, yaw }
export function ltMask(pt, ignore) -> string                            // section 2
export function coversWrong(match, pt, wrong) -> boolean                // section 2
export function migrateSave(raw, known) -> { save, bad }                // section 7; raw: the stored string or null
export function createStore(storage, known) -> store                    // section 7
```

`createStore(storage, known)`: `storage` is an object with `getItem(key)` and `setItem(key, value)`, or `null`. `known` is the `Set` of valid store keys (`p:<phrase id>`, `g:<glossary id>`). The store returns `{ data(), add(key, today), answer(key, knew, today), due(today, max = SESSION_MAX), dueCount(today), list(), tryKind(kind), pass(errandId) }`; `due` returns keys in review order. `learn.js` passes the browser storage through a guard, because reading `window.localStorage` can itself throw: `let storage = null; try { storage = window.localStorage; } catch {}`. The unit test passes a plain object, or one whose methods throw.

**DOM and CSS.** Learn owns its own root `.learn-root` (`position: fixed; inset: 0; pointer-events: none; z-index: 41`) with the chip, the book button, the badge and one panel `.learn-panel` for the glossary card and the book. It reads the missions' prompt and dialogue only to hide the chip and close the panel: `.sm-root .sm-prompt` and `.sm-root .sm-dialog`, looked up once at start (the missions exist before learn). The errand dialogue itself is drawn through the `show()` function that `street-missions.js` passes in (section 4). Learn draws every text from `learn.json` with `textContent`, never `innerHTML`. `src/learn.css`:

```css
.learn-root[hidden], .learn-root [hidden] { display: none; }
.learn-chip, .learn-book, .learn-panel { pointer-events: auto; }
.learn-chip { position: absolute; left: 50%; bottom: 132px; transform: translateX(-50%); }   /* the place of .sm-prompt */
.learn-book { position: absolute; right: 16px; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); min-height: 36px; }
.learn-badge { position: absolute; right: 16px; bottom: calc(108px + env(safe-area-inset-bottom, 0px)); }
.learn-panel { position: absolute; right: 16px; bottom: calc(140px + env(safe-area-inset-bottom, 0px));
  width: min(360px, calc(100vw - 32px)); max-height: 60vh; overflow-y: auto; }
@media (max-width: 600px) { .learn-chip { bottom: 170px; } }
@media (pointer: coarse) { .learn-chip { bottom: calc(196px + env(safe-area-inset-bottom, 0px)); max-width: min(70vw, 280px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }   /* above .walk-stick: 64 + 116 = 180 px (style.css:2245-2250) */
  .learn-book { max-width: 40vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
```

Colours, fonts and radii copy `.sm-prompt` and `.sm-dialog` (`src/street-missions.css:4-14`). The badge is not a button.

**`data-learn` values** (the tests use only these; each is unique while its panel or dialogue shows):

| Value | Element | Where |
|---|---|---|
| `chip` | the chip | `.learn-root` |
| `book` | the book button; its count is in a child `<span data-learn="due">` | `.learn-root` |
| `panel-close` | "Close" on the glossary card and on the book | `.learn-panel` |
| `speak` | speak button of the main pt line: the word on the glossary card, the revealed line on a review card | `.learn-panel` |
| `speak-<phrase id>` | speak button of a phrase on the glossary card | `.learn-panel` |
| `review`, `show`, `knew`, `did-not` | the book's "Review"; on a review card (`data-key="<key>"`) "Show", "I knew it", "I did not know" | `.learn-panel` |
| `choice-right`, `choice-impolite`, `choice-error`, `try-again`, `thanks-m`, `thanks-f`, `close` | the errand buttons (section 4) | `.sm-dialog` |
| `giveup`, `giveup-close` | "Give up" and "Close" in the give-up dialogue (section 4) | `.sm-dialog` |

A rich action's `data` field (section 4) becomes its `data-learn` attribute. Every speak button has the label of ui key `listen`.

Keys: `KeyL` (physical key) opens the glossary card while the chip shows; it does nothing while a text field has focus or a mission dialogue is open. Escape closes `.learn-panel` when it is open: learn listens on `window` in the capture phase and calls `preventDefault()` and `stopPropagation()`, so the page dispatcher (`src/main.js:1514`, it skips handled events) and walk mode do not see it. With no learn panel open, Escape keeps today's meaning (it leaves walk mode).

### 4. The café errand and the change to `street-missions.js`

**Flow.**

1. Tiago gives the `galao` mission (Accept or Not now, as today).
2. The mission bar shows the title and goal. `seconds: null`: the clock is hidden, the mission cannot fail on time, and the pass gives exactly `points` (200).
3. At stop 0, when the walker comes within `REACH_M` (5 m) of Dona Rosa, the mission does **not** advance. It sets `run.waiting = true` (riding or not) and, when the walker is not riding and no dialogue is open, calls the `open(dona, ctx)` hook of the errand. Within `REACH_M` of her the stop beam is hidden (it would tint Dona Rosa, as `:394` says of the person beams); farther away it shows, so it leads a walker back. The distance shows as usual.
4. The dialogue stays open while the walker is within `REACH_M` of Dona Rosa, even between 4.5 m and 5 m. Beyond 5 m it closes (`hush()`); `run.waiting` stays true and learn keeps the dialogue state. When the walker comes back within 5 m, the dialogue opens again at the same state. "E · Talk" on Dona Rosa while waiting also opens it.
5. The dialogue states, kept by learn per run (`ctx.run` is a run number; a new number resets the state):

| State | Text (Dona Rosa, pt; the UI-language line under it, smaller, except in the pt UI) | Card | Buttons |
|---|---|---|---|
| `choose` | the greeting for the Lisbon hour, fixed at the first open of the run | only the footer (while marked) | the three replies, **pt only**, in an order shuffled once per run and kept on reopen and after "Try again"; `data-learn="choice-<kind>"`; none is primary |
| `wrong` (impolite or error) | that choice's `reply` | the `note`; for `error` also `.learn-fix` (below) | "Try again" (primary, `data-learn="try-again"`) → `choose` |
| `right` | the right choice's `reply` | the `note` | "Obrigado!" and "Obrigada!" (`data-learn="thanks-m"`, `thanks-f`), pt only |
| `farewell` | `farewell.line` | `thanks_note` | "Close" (primary, `data-learn="close"`): calls `ctx.done()` |

`.learn-fix` holds two rows: `<span class="learn-fix-label">` with ui `your_reply`, then `<s class="learn-fix-wrong">` with `deliberate_error.wrong`; `<span class="learn-fix-label">` with ui `right_form`, then `<b class="learn-fix-right">` with `deliberate_error.right`.

Learn always passes a card node, and the card ends with the `not_reviewed` footer while the gate gave "mark", so the footer shows in every state. Only the "Close" click in `farewell` calls `ctx.done()`. A walk-away in any state, `farewell` included, leaves the errand waiting.

6. `ctx.done()` advances to stop 1 (Tiago) with the existing banner. At Tiago the mission passes as today (`end(true)`), he says `done`, and after the run has ended `end(true)` calls the `pass()` hook.
7. Phrase-book adds (box 0, due tomorrow; section 7): the `error` reply shown → `p:repetir`; the `right` reply → `p:queria-galao` and the greeting's phrase (`p:bom-dia`, `p:boa-tarde` or `p:boa-noite`); a thank-you click → `p:obrigado` or `p:obrigada`; the farewell shown → `p:ate-a-proxima`.
8. Give up: talking to Tiago during his own untimed run shows `mission.ask` with "Close" (`{ label: L(UI.close), primary: true, data: 'giveup-close', onClick: hush }`: «Fechar», "Close", «Закрыть», `street-missions.js:119`) and `mission.giveup` (`data: 'giveup'`, `onClick: () => { hush(); end(false, L(run.m.dropped)); }`). Give up closes the dialogue and ends the run without a pass: the bar and beam hide, the banner shows `UI.failed` with the `mission.dropped` line under it (kept on purpose: the small line is soft, and no new label is needed), and `mission_fail` is emitted (an existing event). Without this, an untimed errand could block the other four missions until a reload.

**Change to `street-missions.js`, in shape.**

- Signature: `createStreetMissions(...)` does not change. A new method on the returned object, `addExtra(mission, hooks, onError) -> detach | null`:
  - It refuses, with one `console.warn` and `null`, when a mission in `MISSIONS` or an earlier extra has the same `giver` or the same `id`. Else it appends the mission to a private `extra` list and stores `hooks` (`{ open(person, ctx), pass() }`) and `onError` under `mission.id`.
  - `const all = () => [...MISSIONS, ...extra]` replaces `MISSIONS` in `talk()` (`:302`).
  - `detach()` calls `drop(mission.id)` (below). A second call does nothing.
  - The four missions keep their code path: no `dialog_at`, `seconds` set, no hook.
- `drop(id)`: if `run?.m.id === id`, it calls `hush()` and `end(false, L(run.m.dropped))`; then it removes the extra, its hooks and its `onError`. It runs at most once per id.
- `callHook(m, name, ...args)` makes every hook call: `const h = hooks[m.id]; if (!h) return; try { h[name]?.(...args); } catch (e) { console.error('[braga] learn hook failed', e); const f = errs[m.id]; drop(m.id); f?.(e); }`. So a throw ends the errand once (with the `mission.dropped` banner), logs once, removes the errand, and calls learn's `onError`, which disposes learn. After a `callHook` in `update()`, the frame does not read `run` again.
- `end(ok, why)`: the fail banner shows `why ?? L(UI.late)` (`:336`). The order becomes: save, banner, on a pass `say(last, L(m.done), …)` as today (`:333-334`), `onEvent(...)`, `run = null`, and only then `if (ok) callHook(m, 'pass')`. A throw in `pass()` therefore cannot leave `run` set.
- Untimed, every reader of `run.left`:
  - `start()` (`:317`): `const timed = m.seconds != null; run = { m, stop: 0, left: timed ? m.seconds : null, waiting: false, n: ++runNo };` and `$('.sm-clock').hidden = !timed;` (reset on every start, so a timed mission shows its clock again).
  - `update()` (`:436`): `if (timed) run.left -= dt;` where `timed = run.m.seconds != null`.
  - clock text and `sm-hurry` (`:448-450`): only when `timed`.
  - fail check (`:455`): `else if (timed && run.left <= 0) end(false);`.
  - gain (`:329`): `m.points + (timed ? Math.round(run.left) * 5 : 0)`.
  - `state` getter (`:469`): `left: run.left == null ? null : +run.left.toFixed(1)`, plus `waiting: run.waiting` and `beam: stopBeam.visible`.
  - `setLeft(s)` (`:473`): does nothing on an untimed run.
- A shared `advance()` replaces the body at `:452-454`: `run.stop++; if (run.stop >= run.m.stops.length) end(true); else showBanner(L(UI.next), stopAt(run.m, run.stop).name || '', 1.4);`.
- The stop beam: `const hooked = run.m.dialog_at === run.stop && !!hooks[run.m.id];` replaces `stopBeam.visible = true` (`:438`), and after `dist` is known (`:441`): `stopBeam.visible = !(hooked && dist < REACH_M);`. The four missions keep a visible beam.
- The reach block (`:451`): if `dist < REACH_M` and `hooked`: `run.waiting = true;` and, when `!talking && !walk.riding`, `callHook(run.m, 'open', s, makeCtx())`. If `dist < REACH_M` and not `hooked`: `advance()`. Else the timed fail check.
- The walk-away rule (`:423`): `const keep = run?.waiting && talking === stopAt(run.m, run.stop) && Math.hypot(talking.x - w.x, talking.z - w.z) < REACH_M * M;` and `if (talking && !riding && !keep && (!near || near.id !== talking.id)) hush();`. `w` is `walk.position`, read at `:388`.
- `talk(p)` (`:296`): if `run?.waiting` and `p` is the stop person, call `callHook(run.m, 'open', p, makeCtx())` and return. If `run` is untimed and `p` is its giver, show the give-up dialogue (flow step 8). Else as today.
- `makeCtx()` returns `{ show, done, run: run.n }` for the current run, with `const n = run.n`:
  - `show({ text, sub, card, actions })` calls the extended `say(p, text, actions, { sub, card } = {})` for the stop person: `text` in `.sm-text`; `sub` (optional) as a smaller second line `.sm-sub`; `card` (optional DOM node) in a new `.sm-card` slot between text and actions; every `say()` empties and hides `.sm-sub` and `.sm-card` first. `actions` are `[{ label, sub, primary, data, onClick }]`: `sub` becomes a second line `<span class="sm-btn-sub">` in the button, `data` becomes `data-learn` (the old `[label, fn, primary]` arrays still work). It sets `talking` to that person, so the E prompt hides as today (`:427`).
  - `done()`: `if (!run || run.n !== n || !run.waiting) return; run.waiting = false; hush(); advance();`. A second call, or a call from the ctx of an older run, does nothing.
- `accept()` still clicks the first `.sm-primary`: in the errand that is "Try again" or "Close". Tests click the `data-learn` buttons instead.
- Escape: no change (it leaves walk mode). The run stays, and the dialogue stays open (hidden with the root), because `update()` returns before the walk-away rule while walk mode is off (`:381-385`). When walk mode starts again within 5 m of Dona Rosa it is still open; farther away the walk-away rule closes it.

### 5. The glossary

- **Scan.** Every 0.25 s in walk mode (not riding), learn calls `buildCandidates` with fresh reads of `street()` and `landmarks()`. The street data is built once per streetscape, but `life.street` can be replaced by a layer retry or a first switch-on, so learn reads `street()` on every tick and keeps no reference to it across ticks. `drawn = new Set(built.layers.filter((l) => l.mesh.visible).map((l) => l.type))`, read on every tick (so parasols drop out at night); only drawn objects become candidates:
  - signs: `built.signs.items` whose `poi.kind` is in an entry's `bind.poi`, at `(x, z)`;
  - furniture: for each type in an entry's `bind.furniture` that is in `drawn`, `built.furniture[type]`, stride 6, `x = a[k]`, `z = a[k + 2]`;
  - terraces (entries with `bind.terrace`, only when `drawn` has `table`): each `built.terraces[t]`, at the mean of `spots.x[s]`, `spots.z[s]` over its `seats`;
  - landmarks in `bind.landmark`: the nearest point of the landmark's outline to the walker (`nearestOnOutline`; so a large building counts from its wall, not its centre).

  So in lite mode `banco` binds only the bank signs and `arvore` has no candidate, and with the Street layer off (`street()` is null) only landmarks remain.
- **Pick** (`pickNearest` in `learn-core.js`): distance in metres is the world distance × `METRES_PER_UNIT` (4). Keep candidates with distance ≤ 10 m whose bearing from the walker differs from the facing by at most 50° (a half-angle; the cone is 100° wide). Facing is `(sin yaw, -cos yaw)` (`src/walk.js:852-853`). Pick the smallest distance. Tie (distances within 0.01 m): the smaller `g` (the entry that comes first in `glossary[]`), then the smaller `k` (the candidate that comes first in the list order above). `byDistance` sorts with the same rule. The work is at most a few thousand distance checks per tick.
- **Chip.** A button `.learn-chip` with `data-learn="chip"`: `L · a farmácia` on a fine pointer, `a farmácia` on a coarse pointer. It sits at the place of `.sm-prompt` (bottom 132 px; 170 px at `max-width: 600px`) and shows only when `.sm-prompt`, `.sm-dialog` and `.walk-place` are all hidden. So the chip never shares the bottom centre with another prompt. Priority: talk or ride prompt, then the place button, then the chip.
- **Card.** `L` or a tap on the chip opens the glossary card in `.learn-panel`: the article and word (large); the gloss in the UI language (the pt UI shows the English gloss, because the pt gloss is the word itself); the note in the UI language, if any; a speak button (`data-learn="speak"`, only with a pt-PT voice); the entry's phrases, each with its pt line, gloss and speak button (`data-learn="speak-<phrase id>"`); a "Close" button (`data-learn="panel-close"`); and the `not_reviewed` footer while the gate gave "mark". Opening the card adds `g:<id>` and each listed `p:<phrase id>` to the phrase book (if absent). There is no separate "Add" button.

### 6. Speech: `src/speech.js`

```js
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
export const sameLang = (v, lang) => (v?.lang || '').replace('_', '-').toLowerCase() === lang.toLowerCase();
export function pickVoice(voices, lang) { return (voices || []).find((v) => sameLang(v, lang)) || null; } // exact only
export function onVoices(cb) { if (!canSpeak()) return () => {}; const f = () => cb(safeVoices()); speechSynthesis.addEventListener?.('voiceschanged', f); f(); return () => speechSynthesis.removeEventListener?.('voiceschanged', f); }
export function speak(text, voice, lang) { if (!canSpeak() || !voice) return false; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang || String(voice.lang || '').replace('_', '-'); u.voice = voice; speechSynthesis.speak(u); return true; } catch { return false; } }
// safeVoices(): try { return speechSynthesis.getVoices() || []; } catch { return []; }
```

Learn calls `onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); redraw(); })` and `speak(text, voice, 'pt-PT')`. Roadmap 2b can pass `'en-GB'` or `'ru-RU'` with a voice of that language; `speech.js` holds no pt-only constant. With no match, every speak button is hidden and nothing calls `speechSynthesis.speak`. There is no fallback to `pt-BR` or to `pt`. Android may report `pt_PT`; `sameLang` normalises the underscore. Roadmap 2b reuses `pickVoice` in the guide.

### 7. Phrase book, spaced repetition and the save

`src/learn-core.js`, pure functions plus a guarded store in the pattern of `src/quest-progress.js:93-149` (a versioned `v`, a pure migration, a guarded read and write). Unlike `quest-progress.js`, the store gets its storage as an argument (`createStore(storage, known)`, section 3), so the unit test can pass a storage that throws.

- **Day number:** `dayNo(ms) = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)` with `d = new Date(ms)`: the device's local calendar day, safe across summer time. Reviews fall due by day, not by hour.
- **Boxes and intervals:** box 0..4, `INTERVALS = [1, 3, 7, 14, 30]` days.
- **Add** (the events in sections 4 and 5): if the key is absent, `{ box: 0, due: today + 1, added: today, n: 0, lapses: 0 }`. Meeting it again changes nothing.
- **Due:** `due <= today`. Order: `due` ascending, then `added` ascending, then the key in string order. A **session** is one press of "Review" in the book; it shows at most 20 cards.
- **Review card:** `data-key="<key>"` on the card. The prompt is the gloss in the UI language (pt UI: English), plus the phrase `hint` if any. "Show" (`data-learn="show"`) reveals the pt line and the speak button (`data-learn="speak"`). Then "I knew it" (`knew`) / "I did not know" (`did-not`):
  - knew: `box = min(box + 1, 4)`, `due = today + INTERVALS[box]`, `n++`.
  - did not: `box = 0`, `due = today + 1`, `lapses++`, `n++`.
- **Storage key** `braga-learn-v1`:

```json
{ "v": 1,
  "items": { "p:queria-galao": { "box": 0, "due": 20425, "added": 20424, "n": 0, "lapses": 0 } },
  "errands": { "galao": { "tries": ["error", "impolite", "right"], "passes": 1 } } }
```

- **Lifecycle.** Read once in `createLearn`. Write after every change: an add, a review answer, a reply click (its kind appends to `tries`, which keeps the last 20 across runs), and a pass (the `pass()` hook adds 1 to `passes`).
- **Corrupt or foreign saves** (`migrateSave(raw, known)`). JSON that does not parse, a `v` other than 1, or `items` that is not an object: learn starts from an empty save and first copies the raw string to `braga-learn-v1-bad` (one copy, overwritten), so nothing is lost silently. Missing `items` or `errands` keys get empty defaults. An item whose `box` is not an integer 0..4, or whose `due`, `added`, `n` or `lapses` is not a finite integer, is dropped. A key that is not in `known` stays in the save, because the data may change, but it is excluded from the due count, the session and the book list.
- **Blocked storage:** memory for the page, as `game-progress.js`. Any throw of `getItem` or `setItem` switches the store to memory for the rest of the page.
- **Button:** `.learn-book` with `data-learn="book"` (CSS in section 3), label "<ui book> · <due count>", the count in `<span data-learn="due">`. The book shows the due count, a "Review" button (`data-learn="review"`) when it is above 0, a list of every known item with its pt line and its level (ui `box`, shown as box + 1: 1-5), and "Close" (`data-learn="panel-close"`). After the last card of a session it shows ui `review_done`; with nothing due, ui `empty`.

Nothing leaves the device. No analytics event is added.

### 8. The grammar gate: `npm run check:pt`

- **What it checks:** the `pt` of every line (an object with a `pt` key) in `data/learn.json`, and in `data/calendar.json`, `data/festas.json`, `data/mochila.json` and `data/pets.json` when they exist. The list is `PT_FILES` in `scripts/pt-markers.mjs`, shared with `check:pt-markers`. A missing optional file is skipped. Calendar, festas, mochila and pets false positives go in the same `data/lt-exceptions.json`. The calendar's UI strings (`src/locales/ui.js`) are not covered: one pass over all existing pt text is roadmap item 10. A glossary line, a festas word, a mochila item word and a pets breed label go in the frame `Isto é <pt>.` (`isFramed(path)` in `scripts/pt-markers.mjs`), so a lower-case article does not trip the sentence-start rule. A match outside the `<pt>` span fails as a frame error.
- **Server:** a LanguageTool server on this machine. `LT_URL` defaults to `http://127.0.0.1:8081`. The script refuses a host other than `127.0.0.1`, `localhost` or `[::1]` (compared with `new URL(LT_URL).hostname`; exit 2, "refused: not local"). No text goes to an outside service.
- **Install, once** (printed by the script when it cannot connect). The zip is large; check `df -h ~` first (the stable zip is about 250 MB and unpacks to more; figure not measured):

```sh
mkdir -p ~/.cache/languagetool
curl -fL -o ~/.cache/languagetool/lt.zip https://languagetool.org/download/LanguageTool-stable.zip
unzip -q ~/.cache/languagetool/lt.zip -d ~/.cache/languagetool
mv ~/.cache/languagetool/LanguageTool-*/ ~/.cache/languagetool/current   # one pinned path
rm ~/.cache/languagetool/lt.zip
```

- **Start:** `java -cp ~/.cache/languagetool/current/languagetool-server.jar org.languagetool.server.HTTPServer --port 8081` (without `--public` it listens on localhost only). Docker alternative: `docker run --rm -p 127.0.0.1:8081:8010 erikvl87/languagetool@sha256:<digest>` (a community image; the builder pins the digest and records it in `claude-progress.md`).
- **Request:** `POST /v2/check` with `language=pt-PT`, `text=<line>`, default rules. The script prints the server address and the version from the reply.
- **Canary first.** Before the data, the script sends two lines that must each get at least one match: a pt-BR line, `Estou tocando no ônibus.`, and a pre-AO90 line, `A resposta está correcta.`. If either gets none, the script exits 1 with "server does not check pt-PT AO90". If LanguageTool does not flag one of these, the builder picks another canary line of the same kind, changes it in the script, and records the old line, the new line and the reason in `claude-progress.md`.
- **Rules:**
  1. An unmarked line with any match fails, unless `data/lt-exceptions.json` has an entry with the same `rule` and the exact matched `text`, with a `reason`.
  2. A `deliberate_error` line must have a match that covers `wrong` (`coversWrong`, section 2); once `rule` is set, that match must have that rule id. No such match fails ("deliberate error not caught: use the fallback error"). Any match that does not cover `wrong` also fails, as rule 1. The first run prints the rule ids so the builder can fill `rule`.
  3. `lt_ignore` spans are masked with `ltMask` (section 2) before sending; a span that does not occur as a whole span fails.
- **Exit codes:** 0 pass; 1 hits or a failed canary; 2 no local server or a non-local `LT_URL`. There is no skip: the command runs only on purpose.
- **Not in `npm run verify`.** Verify needs no Java or Docker. In CI the check runs in its own job, `check-pt` in `.github/workflows/verify.yml`: a LanguageTool service container, pinned by image digest (tag `6.6-dockerupdate-2`), and `LT_URL=http://localhost:8081`. The builder also runs `check:pt` on every change to a `pt` line and records the output in `claude-progress.md`.
- **Spelling:** AO90, the official pt-PT spelling ("correta", "ação").

#### `npm run check:pt-markers`

A second gate that needs no server. It runs in `npm run verify` (Braga only) and on its own.

- **What it reads:** the same files as `check:pt`. `data/learn.json` must exist. If it is missing, or the run sees no `pt` line, the check fails. The other files may be missing.
- **Rules:** `PTBR_RULES` in `scripts/pt-markers.mjs`. Each rule has an id, a pattern, a reason and the pt-PT form. They catch clearly Brazilian forms: `estar` + gerund ("estou tocando"), ônibus, trem, café da manhã, banheiro, celular, geladeira, sorvete, suco, xícara, carteira de motorista. "você" is not a marker, because pt-PT uses it too. A hit fails.
- **Opt-out:** a line may carry `ptbr_ok: [{ "rule": "<rule id>", "reason": "<why>" }]`. It excuses a hit of that rule on that line. An unknown rule id or an empty reason fails. Use it when the word has a valid pt-PT sense (`celular` in "membrana celular").
- **Register (advice only, exit 0):** the data has no register field, so the check prints each line that mixes "tu" forms with "você / o senhor" forms, and each speaker who does.
- **Exit codes:** 0 pass; 1 a marker, a bad `ptbr_ok`, a missing `data/learn.json` or no line seen.

### 9. The pt-PT lines

Every line below is **not reviewed by a native speaker**. All have `reviewed: false` in the data, and `review.status` stays `"not-reviewed"`. LanguageTool checks grammar and spelling, not naturalness, register or regional use. The open native questions are listed after the tables.

**Mission (Tiago, `musico`)** — paths in `mission`

| path | pt (pt-PT) | en | ru |
|---|---|---|---|
| title | Um galão para o Tiago | A galão for Tiago | Галао для Тиагу |
| ask | Estou a tocar desde as nove e ainda não tomei nada. Vais à pastelaria da Dona Rosa buscar-me um galão? Mas pede com educação: ela repara nisso! | I have been playing since nine and have not had a thing. Will you go to Dona Rosa's pastry shop and get me a galão? Ask politely, though: she notices! | Я играю с девяти и ещё ничего не пил. Сходишь в кондитерскую доны Розы за галао для меня? Только попроси вежливо: она это замечает! |
| goal | Pede um galão à Dona Rosa e leva-o ao Tiago | Order a galão from Dona Rosa and take it to Tiago | Закажи галао у доны Розы и отнеси Тиагу |
| done | Ah, que bem que sabe! Obrigado, fico a dever-te uma. | Ah, that tastes good! Thanks, I owe you one. | Ах, как вкусно! Спасибо, я твой должник. |
| giveup | Desistir | Give up | Отказаться |
| dropped | Fica para a próxima. | Maybe next time. | В другой раз. |

**At Dona Rosa (`pasteleira`)** — ids in `errand`

| id / path | pt (pt-PT) | en | ru |
|---|---|---|---|
| greet-morning (6→13, phrase `bom-dia`) | Bom dia! O que vai ser? | Good morning! What will it be? | Доброе утро! Что будете? |
| greet-afternoon (13→19, phrase `boa-tarde`) | Boa tarde! O que vai ser? | Good afternoon! What will it be? | Добрый день! Что будете? |
| greet-evening (19→6, wraps, phrase `boa-noite`) | Boa noite! O que vai ser? | Good evening! What will it be? | Добрый вечер! Что будете? |
| order-right.say (phrase `queria-galao`) | Queria um galão, por favor. | I would like a galão, please. | Мне галао, пожалуйста. |
| order-right.reply | Com certeza. Aqui tem o seu galão. | Certainly. Here is your galão. | Конечно. Вот ваш галао. |
| order-right.note | «Queria» é o imperfeito de «querer». Ao balcão, soa mais delicado do que «quero». | «Queria» is the imperfect of «querer» (to want). At the counter it sounds softer than «quero» (I want). | «Queria» — имперфект глагола «querer» (хотеть). У стойки это звучит мягче, чем «quero» (хочу). |
| order-impolite.say | Quero um galão. E depressa! | I want a galão. And make it quick! | Хочу галао. И побыстрее! |
| order-impolite.reply | Calma! Aqui pede-se por favor. | Easy now! Here we say «por favor». | Потише! У нас говорят «por favor». |
| order-impolite.note | A frase está correta, mas é uma exigência: «quero» sem «por favor», e «e depressa» soa a ordem. Diz «queria» e junta «por favor». | The sentence is correct, but it is a demand: «quero» with no «por favor», and «e depressa» sounds like an order. Say «queria» and add «por favor». | Фраза построена правильно, но это требование: «quero» без «por favor», а «e depressa» звучит как приказ. Скажи «queria» и добавь «por favor». |
| order-error.say (**deliberate error**: `wrong` "uma galão", `right` "um galão") | Queria uma galão, por favor. | I would like a galão, please. | Мне галао, пожалуйста. |
| order-error.reply (reply_phrase `repetir`) | Desculpe? Pode repetir? | Sorry? Could you say that again? | Простите? Можете повторить? |
| order-error.note (`lt_ignore`: "uma galão") | «Galão» é masculino: diz-se «um galão», não «uma galão». O artigo concorda com o nome. | «Galão» is masculine: say «um galão», not «uma galão». The article agrees with the noun. | «Galão» — мужского рода: говорят «um galão», а не «uma galão». Артикль согласуется с существительным. |
| thanks-m (phrase `obrigado`) | Obrigado! | Thank you! | Спасибо! |
| thanks-f (phrase `obrigada`) | Obrigada! | Thank you! | Спасибо! |
| thanks_note | Um homem diz «obrigado» e uma mulher diz «obrigada». A palavra concorda com quem agradece. | A man says «obrigado» and a woman says «obrigada». The word agrees with the person who gives thanks. | Мужчина говорит «obrigado», женщина — «obrigada». Слово согласуется с тем, кто благодарит. |
| farewell (phrase `ate-a-proxima`) | De nada. Até à próxima! | You are welcome. See you next time! | Не за что. До встречи! |

The reply buttons show the pt line only, so no button gives away its kind. The `en` and `ru` of the error line equal those of the right line; the card explains the difference.

Register: in-world speech keeps its own register (Dona Rosa says «o seu galão» and «pode repetir» to a customer, so her ru lines use вы). Everything that speaks to the learner (the notes, the hints and the UI labels) uses ты in ru and «tu» in pt («Diz», «A tua resposta»).

**Fallback error.** If LanguageTool does not flag "uma galão", the error line becomes a number-agreement error inside the taught «Queria …» frame, so it stays consistent with the impolite card (which teaches «queria» over «quero»):

| id / path | pt (pt-PT) | en | ru |
|---|---|---|---|
| order-error.say (**deliberate error**: `wrong` "um galões", `right` "um galão") | Queria um galões, por favor. | I would like a galão, please. | Мне галао, пожалуйста. |
| order-error.note (`lt_ignore`: "um galões") | «Galões» é o plural de «galão». Com «um», diz-se «um galão», não «um galões». | «Galões» is the plural of «galão». With «um», say «um galão», not «um galões». | «Galões» — множественное число от «galão». С «um» говорят «um galão», а не «um galões». |

The reply stays "Desculpe? Pode repetir?". If LanguageTool flags neither "uma galão" nor "um galões", the builder records both runs in `claude-progress.md` and asks the owner; the builder does not invent a third error.

**Phrases** — ids in `phrases` (store keys `p:<id>`)

| id | pt (pt-PT) | en | ru | hint (en / ru) | reached through |
|---|---|---|---|---|---|
| queria-galao | Queria um galão, por favor. | I would like a galão, please. | Мне галао, пожалуйста. | — (keep: galão) | right reply |
| um-cafe | Um café, por favor. | An espresso, please. | Эспрессо, пожалуйста. | — | glossary `cafe` |
| a-conta | A conta, se faz favor. | The bill, please. | Счёт, пожалуйста. | — | glossary `cafe`, `restaurante` |
| para-levar | É para levar. | It's to take away. | Это с собой. | — | glossary `cafe` |
| onde-casa-de-banho | Onde é a casa de banho? | Where is the toilet? | Где туалет? | — | glossary `casa-de-banho` |
| pequeno-almoco | A que horas é o pequeno-almoço? | What time is breakfast? | Во сколько завтрак? | — | glossary `hotel` |
| repetir | Pode repetir? | Could you say that again? | Можете повторить? | — | error reply |
| ate-a-proxima | Até à próxima! | See you next time! | До встречи! | — | farewell |
| obrigado | Obrigado! | Thank you! | Спасибо! | a man says this / говорит мужчина | thanks-m |
| obrigada | Obrigada! | Thank you! | Спасибо! | a woman says this / говорит женщина | thanks-f |
| bom-dia | Bom dia! | Good morning! | Доброе утро! | — | greeting |
| boa-tarde | Boa tarde! | Good afternoon! | Добрый день! | — | greeting |
| boa-noite | Boa noite! | Good evening! | Добрый вечер! | also said when you leave at night: good night / так ещё прощаются на ночь: спокойной ночи | greeting |

**Glossary (22 entries)** — ids in `glossary` (store keys `g:<id>`)

| id | pt | en | ru | bind | phrases | note (pt / en / ru) |
|---|---|---|---|---|---|---|
| cafe | o café | coffee shop; also an espresso | кафе; а ещё эспрессо | poi: cafe | um-cafe, a-conta, para-levar | Ao balcão, «um café» é um expresso. No Norte também se diz «um cimbalino»; em Lisboa, «uma bica». / At the counter, «um café» is an espresso. In the North people also say «um cimbalino»; in Lisbon, «uma bica». / У стойки «um café» — это эспрессо. На севере Португалии ещё говорят «um cimbalino», а в Лиссабоне — «uma bica». |
| pastelaria | a pastelaria | pastry shop | кондитерская | poi: pastry | — | — |
| padaria | a padaria | bakery | пекарня | poi: bakery | — | — |
| restaurante | o restaurante | restaurant | ресторан | poi: restaurant | a-conta | — |
| farmacia | a farmácia | pharmacy | аптека | poi: pharmacy | — | — |
| banco | o banco | bank; also a bench | банк; а ещё скамейка | poi: bank; furniture: bench | — | «Banco» quer dizer as duas coisas: o banco da esquina e o banco do jardim. / «Banco» means both: the bank on the corner and the park bench. / «Banco» значит и то и другое: банк на углу и скамейку в парке. |
| multibanco | o multibanco | cash machine | банкомат | poi: atm | — | Em Portugal, a máquina de levantar dinheiro chama-se «multibanco». / In Portugal the cash machine is a «multibanco». / В Португалии банкомат называют «multibanco». |
| casa-de-banho | a casa de banho | toilet | туалет | poi: toilets | onde-casa-de-banho | Em Portugal, pergunta-se: «Onde é a casa de banho?» / In Portugal you ask: «Onde é a casa de banho?» / В Португалии спрашивают: «Onde é a casa de banho?» |
| geladaria (phase 4: was gelataria; Priberam lists both, its usage note and Ciberdúvidas prefer geladaria) | a geladaria | ice-cream shop | кафе-мороженое | poi: ice_cream | — | — |
| livraria | a livraria | bookshop | книжный магазин | poi: books | — | Atenção: a livraria vende livros; a biblioteca empresta-os. / Careful: a «livraria» sells books; a library is a «biblioteca». / Осторожно: «livraria» продаёт книги, а библиотека — это «biblioteca». |
| museu | o museu | museum | музей | poi: museum | — | — |
| hotel (`cognate: true`) | o hotel | hotel | гостиница | poi: hotel | pequeno-almoco | Em «hotel», o «h» não se lê. / In «hotel», the «h» is silent. / В слове «hotel» буква «h» не читается. |
| posto-de-turismo | o posto de turismo | tourist office | туристический центр | poi: information | — | — |
| loja-de-roupa | a loja de roupa | clothes shop | магазин одежды | poi: clothes | — | — |
| supermercado | o supermercado | supermarket | супермаркет | poi: supermarket | — | — |
| esplanada | a esplanada | café terrace | уличная терраса кафе | terrace | — | — |
| candeeiro | o candeeiro | street lamp | фонарь | furniture: tall, lantern | — | — |
| guarda-sol | o guarda-sol | parasol | зонт от солнца | furniture: umbrella | — | — |
| mesa | a mesa | table | стол | furniture: table | — | — |
| arvore | a árvore | tree | дерево | furniture: tree | — | — |
| se | a Sé | the cathedral | кафедральный собор | landmark: se-braga | — | Chama-se «Sé» à catedral de uma diocese. / «Sé» is the name for a diocese's cathedral. / «Sé» — так называют кафедральный собор епархии. |
| arco | o arco | arch | арка | landmark: arco-porta-nova | — | — |

**UI labels** — keys in `ui`

| key | pt (pt-PT) | en | ru |
|---|---|---|---|
| try_again | Tentar outra vez | Try again | Попробовать ещё раз |
| close | Fechar | Close | Закрыть |
| show | Mostrar | Show | Показать |
| knew | Já sabia | I knew it | Помню |
| did_not | Não sabia | I did not know | Не помню |
| book | Guia de conversação | Phrase book | Разговорник |
| review | Rever | Review | Повторить |
| due | Para rever hoje | Due today | На сегодня |
| box | Nível | Level | Уровень |
| empty | Nada para rever hoje. | Nothing to review today. | Сегодня повторять нечего. |
| review_done | Revisão concluída. | Review done. | Повторение закончено. |
| listen | Ouvir | Listen | Послушать |
| your_reply | A tua resposta | Your reply | Твой ответ |
| right_form | Forma correta | Right form | Правильная форма |
| not_reviewed | Texto ainda não revisto por um falante nativo | Text not yet reviewed by a native speaker | Текст ещё не проверен носителем языка |
| badge_unreviewed | Não revisto | Not reviewed | Не проверено |

Placement: `listen` labels every speak button; `your_reply` and `right_form` label the two rows of `.learn-fix` (section 4); `box` labels the level of each item in the book list; `due` heads the due count in the book; `empty` and `review_done` are the book's two end messages (section 7). The `not_reviewed` text equals the calendar's card footer (`docs/specs/calendar.md:364`). The display rule differs: the calendar hides it in the ru UI (`:253`); learn shows it in every UI language, because the pt lines show in every language.

**Open native questions** (for the reviewer; none blocks the build, all block `review.status = 'reviewed'`):

1. `order-impolite`: does "Quero um galão. E depressa!" read as clearly impolite but grammatical, and do "Calma! Aqui pede-se por favor." and the note ("«e depressa» soa a ordem") name the same reasons naturally? Would «Calma! Aqui diz-se «por favor».» match the en line better, and «acrescenta «por favor»» read better than «junta»? Is an explicit «Eu quero …» also marked at a counter?
2. `order-error.reply`: is "Desculpe? Pode repetir?" a believable reaction to "uma galão" (or to the fallback "um galões")? Is the phrase "Pode repetir?" a good item to learn alone?
3. Greeting hours: is 13→19 for "Boa tarde" and 19→6 for "Boa noite" right all year, given early winter nightfall? Is "O que vai ser?" typical in Braga, or "Diga" / "Faz favor"? Is the `boa-noite` hint ("also said when you leave at night") right?
4. `farewell`: "De nada" or "Obrigada eu" from a shopkeeper after the customer's thanks?
5. The fallback error ("Queria um galões, por favor.") and its note, if it is used.
6. `cafe` note: in Braga, is «um cimbalino» the useful northern word, and is «uma bica» right for Lisbon? Is the note worth keeping?
7. UI labels: "Guia de conversação" (or "As minhas frases", since the book holds the learner's own phrases), "Já sabia" / "Não sabia", "Tentar outra vez", "Rever", "Nível", "Revisão concluída.", "Forma correta", "revisto".
8. `guarda-sol`: is «o chapéu de sol» as common, and should the card name both? `gelataria`: is «a geladaria» the usual pt-PT form? Should the order or the reply say «para levar», since the galão goes to Tiago?
9. Every line, as roadmap decision 1 requires. For the owner (ru): «Сходишь к доне Розе в кондитерскую, возьмёшь мне галао?» and «она на это обращает внимание» (`ask`); «Спокойнее!» for «Потише!»; «так же прощаются вечером — спокойной ночи» (`boa-noite` hint); «так говорит мужчина / женщина»; «туристический информационный центр».

### 10. Unit test: `scripts/learn.test.mjs`

It imports `data/learn.json`, `src/learn-core.js`, `src/speech.js` and `src/street-kinds.js` (all side-effect free), and `data/landmarks.json`. The engine sync copies `scripts/` into Porto and the town forks, where `data/learn.json` does not exist, so the data cases skip when it is absent, as `scripts/quest.test.mjs:14-18` does (`const HAS = existsSync(new URL('data/learn.json', root))`; `test = HAS ? nodeTest : (name) => nodeTest(name, { skip: 'no data/learn.json here' }, () => {})`). The core, gate, pick and speech cases do not read the file and always run.

- **Lines.** Every object with a `pt` key has non-empty `pt`, `en`, `ru` strings and a boolean `reviewed`.
- **Review state.** `review.status` is `not-reviewed` or `reviewed`. If `reviewed`, every line has `reviewed: true` and `reviewer` and `reviewed_on` are set. If any line has `reviewed: false`, the status is `not-reviewed`.
- **Ids.** Every `id` value in the file is unique and matches `^[a-z0-9]+(-[a-z0-9]+)*$`.
- **Glossary.** `article` is `o` or `a`; `line.pt === article + ' ' + word`; at least one bind; every `bind.poi` value is a key of `SIGN_ICON`; every `bind.furniture` value is in `FURNITURE_TYPES`; every `bind.landmark` value is an id in `data/landmarks.json`; `bind.terrace` is a boolean.
- **References.** Errand `phrase` and `reply_phrase` are `null` or a phrase id; when set, the phrase's `pt` occurs in the referring element's `pt` (`say`, `reply` or `line`). Glossary `phrases[]` values are phrase ids; the test checks only that each exists. The right choice's `say` equals its phrase's line (`pt`, `en`, `ru`).
- **Choices.** Exactly one `right`, one `impolite`, one `error`. Only the error choice's `say` has `deliberate_error`; its `wrong` occurs exactly once in that `pt`; that line has no `lt_ignore`. Every `lt_ignore` span occurs in its line as a whole span (the regex of `ltMask` finds it), and after `ltMask` no `isto` touches a letter: `/\p{L}isto|isto\p{L}/u` does not match.
- **Mask and cover.** `ltMask('«eu quer», não «eu quero»', ['eu quer'])` gives `'«isto», não «eu quero»'`. `coversWrong` is true for a match on "uma" only, on "galão" only, and on "uma galão, por"; false for a match on "por favor" and for `length: 0`.
- **Greetings.** For every hour 0-23, exactly one `greet` entry matches under the rule in section 2 (`greetFor` from `learn-core.js`); `greetFor` gives `greet-afternoon` at 18.99 and `greet-evening` at 19.
- **No answer leaks.** No gloss (glossary `line.en` / `line.ru`, phrase `line.en` / `line.ru`) contains «, », ( or ). A glossary gloss does not contain its `word` as a whole word (accent- and case-insensitive) unless `cognate`. A phrase gloss does not contain a whole word of 4 or more letters from its `pt`, except words in `keep`.
- **UI.** Every key in the UI table exists and is a line.
- **Mission.** `id`, `giver`, `stops`, `seconds === null`, `dialog_at` within `stops`, and the lines `title`, `ask`, `goal`, `done`, `giveup`, `dropped`.
- **pt-BR guard.** No `pt` matches, for any word `w` of `ônibus`, `banheiro`, `café da manhã`, `trem`, `celular`, `sorvete`, `você`, the regex `new RegExp('(?<!\\p{L})' + w + '(?!\\p{L})', 'iu')`; and no `pt` matches the gerund pattern `/(?<!\p{L})(estou|está|estamos|estão|estava)\s+\p{L}+ndo(?!\p{L})/iu`. (JS `\b` is ASCII-only even with the `u` flag, so it is not used.) The test also checks that the gerund pattern matches «Ele está tocando» and does not match «Estou a tocar». A cheap guard that runs without LanguageTool.
- **Core.** `add` sets box 0, due tomorrow; `knew` from box 0 gives box 1, due +3; `knew` at box 4 stays at box 4, due +30; `did not` gives box 0, due +1, `lapses + 1`; a re-add does not reset; due order is (due, added, key) and stops at 20; a key not in `known` is not in `due`, `dueCount` or `list`. `dayNo(new Date(2026, 11, 2, 23, 59).getTime()) + 1 === dayNo(new Date(2026, 11, 3, 0, 1).getTime())` (local date parts, so the test does not depend on the machine's time zone). `createStore` with a plain-object storage reads and writes `braga-learn-v1`; with a storage whose `getItem` and `setItem` throw, and with `null`, it works from memory; it starts empty on bad JSON and on `v: 2` and keeps the raw string under `braga-learn-v1-bad`; it drops an item with `box: 7`.
- **Gate.** `learnAllowed({ reviewed, dev, host, params })` for each row of the table in section 1, including `host: '[::1]'`, `dev: true` on a public host, `params: new URLSearchParams('unreviewed=1')`, and `reviewed` on `localhost` (start, no mark: the first row wins). The test reads the source of `learn-core.js` and asserts it has no `import.meta`.
- **Pick.** `pickNearest`: a candidate at 9 m dead ahead is picked; at 11 m it is not; at 49° it is, at 51° it is not; behind the walker it is not; two at equal distance give the earlier glossary entry; distance uses 4 m per unit. `byDistance` sorts by distance, then `g`, then `k`.
- **Candidates.** `buildCandidates` with a fake `built` that has `tree` and `bench` items but `drawn = new Set(['tall', 'lantern', 'table', 'umbrella'])` returns no `tree` or `bench` candidate; with `umbrella` missing from `drawn` (night) it returns no parasol; with `built: null` it returns only landmark candidates; a landmark candidate lies on its outline (`nearestOnOutline`).
- **Speech.** `pickVoice([{ lang: 'pt-BR' }], 'pt-PT')` is null; `[{ lang: 'pt_PT' }]` matches; `[{ lang: 'pt' }]` is null; `canSpeak()` is false in Node.

### 10b. B5: typed answers (production cards)

Besides "I knew it", the learner can type the Portuguese for a review card. The rules live in `src/learn-typing.js` (pure, no DOM, no import) and are tested in `scripts/learn-typing.test.mjs`. The learn gate (`learnAllowed`) does not change.

- **The `accept` field.** A phrase may carry `"accept": ["<canonical>", "<alternative>", ...]`: every answer the card takes as right. The first item is the canonical answer and equals `line.pt` (the unit test checks it, and that there are no duplicates). Without the field, the card accepts `line.pt` alone. Glossary cards and festas words accept their line. Only `queria-galao` has the field today (`Queria um galão, por favor.` and `Queria um galão, se faz favor.`); further alternatives wait for the native reviewer.
- **Normalising.** Both sides are NFC, lower-cased (`pt-PT`), split on spaces; punctuation around a word (final `.` `!` `?`, commas, quotes) is dropped; hyphens and apostrophes inside a word stay. NFD input equals NFC input.
- **Result kinds** (`compareAnswer(input, accept)`, closest accepted answer wins, an exact hit anywhere passes): `exact` (right; `alt` is true when it is not the canonical one), `accent` (same letters, marks differ: names the missing mark as til, acento agudo, acento grave, acento circunflexo or cedilha, or says the accents are not right when a mark is wrong or extra), `hyphen` (a hyphen or space differs), `article` (one article differs in place; the data gives the gender and definiteness: o, a, os, as, um, uma, uns, umas; named as gender, definite or indefinite, or number), `article_missing`, `order` (same words, other order), `typo` (one word of 5 letters or more with Damerau-Levenshtein distance 1, accents ignored), `extra` / `missing` (words named), `wrong`, `empty` (not scored).
- **Feedback.** `feedback(result, T)` fills templates; `T` is `ui[key]` in the UI language (`ui.fb_*`, `ui.mark_*`, `ui.type_*`, `ui.next`, all `reviewed: false` lines in `data/learn.json`). `order`, `extra`, `missing` and `wrong` also return a two-line word diff (`you` and `right`, each word `ok` or not); the card draws both lines.
- **Scheduling.** Right goes to `store.answer(key, true)`, wrong to `store.answer(key, false)`: the same Leitner rule as "I knew it" and "I did not know". An empty answer is not scored. One check scores the card once; the learner then presses Next.
- **UI.** A "Type it" toggle (`aria-pressed`) on the review card, kept for the session. The input has `lang="pt-PT"`, `autocapitalize="off"`, `autocorrect="off"`, `spellcheck="false"`. A row of `ã õ á é í ó ú â ê ô à ç` buttons inserts at the cursor and keeps focus in the input; it is hidden on touch screens, whose keyboards have their own. Enter checks. The feedback is in a `role="status"` `aria-live="polite"` node. "Show" still opens the old flow.

## Build phases

Each phase is one commit on the feature branch, builds and passes its checkpoint before the next starts.

| Phase | Work | Checkpoint (commands and expected result) |
|---|---|---|
| 0 | Roadmap items 2, 2a and 3 merged (the branch starts from that `main`). Take the next free feature id (expected braga-041). Find each `main.js` and `life.js` anchor of this spec again by its code text. Record the gzip baseline on `main` (success measure 6). | `npm run verify` runs the unit tests; the id, the moved anchors and the baseline in `claude-progress.md`. |
| 1 | `src/street-kinds.js`, the `pois.js` and `streetscape.js` one-line changes; `street-missions.js` and `.css` changes (`addExtra`, guarded hooks, untimed, waiting, give up, `end(ok, why)`, rich `say()`); `scripts/check-learn.mjs` with its frame (options, profiles, `goNear`, init script) and step 8 only (the `pasteis` regression). | See "Phase 1 checkpoint" below. |
| 2 | `src/learn-core.js`, `src/speech.js`, the core, gate, pick and speech parts of `learn.test.mjs`. Roadmap 2b can be planned from here. | `npm test` passes. |
| 3 | `data/learn.json`, `data/lt-exceptions.json`, `scripts/check-pt.mjs`, the data parts of `learn.test.mjs`, the `check:pt` script. | `npm test` passes; `npm run check:pt` exits 0 and prints the server version and the recorded `rule`. |
| 4 | `src/learn.js`, `src/learn.css`, the `main.js` lines, the `vercel.json` header, the rest of `check-learn.mjs`, `src/EGM.md`, `AGENTS.md`, `package.json`, feature entry. | Every success measure below. |

**Phase 1 checkpoint**, from `~/Dev/braga-3d`. The `check:learn` npm script comes only in phase 4, so phase 1 calls the script with `node`. Agents start the preview with `run_in_background` and wait on the probe with the `wait-for` skill or a Monitor until-loop; no `sleep`. One `dist/` at a time (the disk is small).

```sh
npm test && npm run verify                                  # both exit 0
npm run build                                               # dist/ for the preview
npx vite preview --port 5471                                # background
curl -sf http://localhost:5471/ >/dev/null                  # probe: ready when it exits 0
PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs node scripts/check-walk.mjs --budget off   # passes (the budget probe is item 2's gate, not this regression check)
PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs node scripts/check-learn.mjs           # step 8 prints ok on each profile; exit 0
```

`<path>` is a `playwright-core` install outside the repo (the repo has none); without `PLAYWRIGHT_CORE` both scripts exit 77, which does not count as a pass. `check-learn.mjs` options, as `check-walk.mjs:18-23`: `--base <url>` (default `http://localhost:5471/`), `--out <dir>` (default empty: no screenshots), and `--profile desktop|phone|small` (default: all three).

## Alternatives weighed

| Choice | Chosen | Rejected, and why |
|---|---|---|
| Where the text lives | `data/learn.json` | Inline in `street-missions.js` like `MISSIONS`: the grammar gate and the unit test would have to import browser code, and every `/play` visitor would download it. |
| Errand engine | Extend `street-missions.js` (one new mission, a dialogue stop, a `show()` for rich content) | A separate overlay owned by learn: the E prompt, the walk-away rule and the portrait would need a second copy. |
| Walk-away rule at a dialogue stop | Stay open within `REACH_M`; reopen on return | Open only within `TALK_M` and teleport the walker in play: moves the walker, which `street-missions.js` never does (`:13-14`). |
| Errand giver | Tiago (`musico`), no mission today | Dona Rosa: she already gives `pasteis`, and one giver has one mission (`:302`). A new character: needs a portrait and a model. |
| Timed errand | Untimed (`seconds: null`), with give up | A clock while reading a grammar card punishes reading. |
| Spaced repetition | Fixed Leitner boxes, days 1, 3, 7, 14, 30 | SM-2 with ease factors: more state, harder to test, no gain at about 40 items. |
| Storage | New key `braga-learn-v1`, the guarded, versioned pattern of `quest-progress.js`, with the storage passed in | Inside `braga-game-<city>` or `braga-street-missions-v1`: mixes saves of different features; a reset of one would wipe the other. |
| Review gate | Reviewed, or local host, or `&unreviewed=1`, with a visible mark | Exclude `learn.json` from the production copy: the owner could not test on the phone against the live site. |
| Speech | Web Speech, exact `pt-PT` voice only, else text | Any `pt*` voice: ships Brazilian pronunciation (M17). Cloud TTS: network, key, cost, privacy. Native recordings: best quality; v2 once a reviewer exists. |
| Grammar check | Local LanguageTool, outside `verify` | Public LanguageTool API: sends text to an outside service. Inside `verify`: makes Java or Docker a dependency of every verify run and of CI (M17). An LLM check: not deterministic, and an outside service. |
| Pointing at a sign | Proximity and facing (10 m, 50° half-angle), `L` key or tap | Raycast from the screen centre: sign quads are small and instanced; a miss rate on phones. Click on the sign: no hit-testing on the instanced sign mesh today. |
| Kinds for the unit test | Side-effect-free `src/street-kinds.js` | Parse `pois.js` and `streetscape.js` source text: breaks on any reformat. |
| Browser test runner | `scripts/check-learn.mjs` on `playwright-core`, like `check-walk.mjs` | `@playwright/test` with `npx playwright test`: a new dev dependency and config for one test in a repo that has none. See open question 2. |

## Risks, mitigations and rollback

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Wrong or unnatural pt-PT is taught | medium | high | `reviewed: false` on every line; the review gate (section 1) with a visible mark; the native questions list; not public without the mark until the reviewer signs `review` (roadmap decision 1, as read in the Goal; open question 4). |
| Unreviewed text is indexed from `/data/learn.json` | low | medium | `X-Robots-Tag: noindex`; the file states its status; open question 4. |
| A learn fault breaks the missions or the frame loop | low | high | Learn attaches only after the missions start, and its load resolves to null or logs on any failure; `update` runs in try/catch and disposes learn on a throw; `street-missions.js` guards every hook call, ends the errand once and disposes learn; `pass()` runs after `run = null`. `check-learn.mjs` steps 1 and 8 run with and without the flag. |
| A slow or stalled `learn.json` delays the missions | medium on a phone network | high | The missions never wait for learn: `createLearn` runs only after `createStreetMissions` (section 1); the fetch has a 5 s `AbortSignal.timeout`. `check-learn.mjs` step 11 holds `learn.json` for 8 s and asserts the timeout and the warning. |
| The glossary names an object that is not drawn | medium in lite mode and at night | low | Only types of visible layers become candidates, and `street()` is null while the Street layer is off (section 5); unit test "Candidates"; check-learn step 10 checks types against `state.drawn`, also at night. |
| LanguageTool misses the deliberate error | medium | low | `check:pt` fails; swap to the fallback error in section 9; if that is missed too, the builder asks the owner. |
| LanguageTool flags proper names or quotes | medium | low | `data/lt-exceptions.json` with rule, exact text and reason; `lt_ignore` per line; the glossary frame sentence. |
| The server does not really check pt-PT | low | medium | The two canary lines must be flagged before any data line counts. |
| No pt-PT voice (Chrome desktop ships pt-BR only) | high | low | Text only, by design; tested with a stubbed speech API. |
| The dialogue stop breaks the four existing missions | low | medium | They keep their path (no `dialog_at`, no hook, `seconds` set); `check-learn.mjs` step 8 runs `pasteis` to a pass. |
| Day boundary or time zone confuses "due" | low | low | Day numbers from local date parts; the unit test uses local date parts; the browser test pins `timezoneId: 'Europe/Lisbon'` and reads `dayNo` in the page. |
| A learn element overlaps the HUD on a 360 px phone | medium | low | The chip shows only when the other bottom-centre prompts are hidden; `check-learn.mjs` step 10 asserts no overlap at 360 × 740 (the HUD v2 overlap test, roadmap item 6, comes later). Panel max height 60 vh, scrolls. |
| Storage blocked (private mode) or corrupt | low | low | Memory fallback; corrupt saves start empty and keep a copy. |

**Rollback:** remove the `LEARN` lines in `src/main.js` (one commit) and the feature is gone for every visitor; `data/learn.json` and the new modules are inert without it, and `street-missions.js` with no `addExtra()` call behaves as today. A full revert of the feature commits restores `street-missions.js`; the `street-kinds.js` move has no behaviour change and may stay. Then run `npm run verify` and `node scripts/check-walk.mjs --budget off`.

## Testable success measures

1. `npm run check:learn` prints `ok` for every step of each profile (desktop 1280×800: steps 1-9 and 11; phone, Pixel 7: 1-9; small 360×740: 1, 2, 3, 4, 6, 10) and exits 0.
2. `npm run check:pt` exits 0: both canaries flagged, zero unmarked hits, every `deliberate_error` caught by its recorded rule, and the log shows the local server address and version.
3. `npm test` passes, including `scripts/learn.test.mjs`; after roadmap 2a, `npm run verify` runs it.
4. Without `?learn=1`: no request for `learn.json` or the learn chunk (step 1), and `node scripts/check-walk.mjs --budget off` passes unchanged.
5. With only a pt-BR voice, no speak button is visible and `speechSynthesis.speak` is called 0 times.
6. Main chunk growth under 1 kB gzip, and the learn code in its own chunk. Measure, on `main` before phase 1 and on the branch after phase 4 (one `dist/` at a time; each build is about 150 MB):

```sh
npm run build 2>&1 | grep -E 'static/index-[A-Za-z0-9_-]+\.js'   # vite prints the gzip size
gzip -9c dist/static/index-*.js | wc -c                           # exact bytes; record both runs
ls dist/static | grep -E '^learn-.*\.js$'                         # the learn chunk exists
```

## Test plan

Exact commands, from `~/Dev/braga-3d`. Agents start the two servers with `run_in_background` and wait with the `wait-for` skill or a Monitor until-loop on the probe; no `sleep`.

```sh
npm test                                                   # unit: learn.test.mjs with the rest
java -cp ~/.cache/languagetool/current/languagetool-server.jar org.languagetool.server.HTTPServer --port 8081   # background
curl -sf http://127.0.0.1:8081/v2/languages >/dev/null     # probe: ready when it exits 0
npm run check:pt                                           # grammar gate, local only
npm run verify                                             # the gate; must still pass
npm run build
npx vite preview --port 5471                               # background
curl -sf http://localhost:5471/ >/dev/null                 # probe
PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs npm run check:learn -- --out /tmp/learn-shots
PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs node scripts/check-walk.mjs --budget off
PLAYWRIGHT_CORE=<path>/playwright-core/index.mjs node scripts/check-walk.mjs --budget only   # merge proof (plan notes, item 2)
```

`scripts/check-learn.mjs` follows `check-walk.mjs`: exit 77 without `PLAYWRIGHT_CORE`; options `--base`, `--out`, `--profile` (Phase 1 checkpoint). The test reads `data/learn.json` from disk, so its text assertions follow the data (for example the fallback error). Profiles: desktop `{ viewport: 1280×800 }`, phone `devices['Pixel 7']`, small `{ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }`. Every context: `{ timezoneId: 'Europe/Lisbon', locale: 'ru-RU', serviceWorkers: 'block' }`. The preview is a production build, so `src/share.js:114` registers `public/sw.js`, and `page.route` does not see requests that a service worker handles (`scripts/check-layers.mjs:83` blocks it for this reason). The preview runs on `localhost`, so the gate gives "start, with mark".

Helper `goNear(target, metres = 2, minM = metres - 1)`. `target` is a person id (its `{ x, z }` comes from `__braga.missions.state.people`) or a point `{ x, z }`; both are world units. For a radius `m`, `r = m / 4` (`METRES_PER_UNIT`); try the 24 points `(x + r·sin(k·15°), z − r·cos(k·15°))` for `k = 0..23`, in that order, and call `__braga.walk.teleport(px, pz)` until one returns true. Start with `m = metres`; if all 24 are blocked, step inward, `m − 0.1` each time, while `m ≥ minM`. It never goes past `metres`, so a call within `REACH_M` stays within it. The 4.8 m calls pass `minM = 4.6` (above `TALK_M`). If no point is free, fail the step with `goNear(<target>, <metres>): no free point in <minM>-<metres> m`. Return the point used. Then wait until `__braga.frames` has grown by 2.

Init script (all profiles), a stub of the whole speech API so that a plain voice object is valid:

```js
await ctx.addInitScript(() => {
  window.__voices = [{ lang: 'pt-BR', name: 'BR', voiceURI: 'BR', localService: true, default: false }];
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
  if (!window.speechSynthesis) Object.defineProperty(window, 'speechSynthesis', { value: new EventTarget(), configurable: true });
  const synth = window.speechSynthesis;
  synth.getVoices = () => window.__voices;
  synth.speak = (u) => { window.__spoken.push({ text: u.text, lang: u.lang, voiceLang: u.voice?.lang ?? null }); };
  synth.cancel = () => {};
});
// later: await page.evaluate(() => { window.__voices = [{ lang: 'pt-PT', name: 'PT' }]; speechSynthesis.dispatchEvent(new Event('voiceschanged')); });
```

Steps (desktop: 1-9 and 11; phone: 1-9; small: 1, 2, 3, 4, 6, 10). Steps 2-7 run in order in one page; step 4 needs the clock of step 2 and the page of step 3, step 6 needs `__braga.learn`.

1. **Flag off.** Open `/play?lang=ru`; wait for `__braga.missions`. Assert no request URL contains `learn`. Assert no `.learn-root` element.
2. **Fixed clock.** `T0 = 2026-12-02T10:00:00Z` (10:00 in Lisbon). Before the first learn navigation: `await page.clock.setFixedTime(T0)`. It fixes `Date.now()` and `new Date()` and keeps timers and `requestAnimationFrame` real, so the WebGL loop runs. Assert `await page.evaluate(() => Date.now()) === T0`.
3. **Gate.** Open `/play?lang=ru&learn=1`; wait for `__braga.learn`. Assert `__braga.learn.state.mark === true` and `.learn-badge` is visible. Read `__braga.frames`, wait 2 s, and assert it grew by at least 10, so frames still run under the fixed clock.
4. **Errand.** `E` is the `errand` object of `data/learn.json`, read from disk; `err = E.choices.find((c) => c.kind === 'error')`.
   - `goNear('musico')`; `missions.talk('musico')`; `missions.accept()`. Assert the bar shows the title, `.sm-clock` is hidden and `missions.state.run.left === null`.
   - `goNear('pasteleira', 4.8, 4.6)`; assert `.sm-dialog` is visible with "Bom dia! O que vai ser?", `state.run.waiting === true` and `state.run.beam === false`; wait 1 s; assert it is still open (the 4.5-5 m rule).
   - Assert the three `[data-learn^="choice-"]` buttons show pt text only.
   - Click `[data-learn="choice-error"]`: assert `.learn-fix-wrong` has the text `err.say.deliberate_error.wrong`, `.learn-fix-right` has `err.say.deliberate_error.right`, and the card shows `err.note.ru`. (This holds for the main error and for the fallback.)
   - Walk-away: `goNear('pasteleira', 10)`; assert `.sm-dialog` is hidden, `state.run.waiting === true` and `state.run.beam === true`. `goNear('pasteleira')`; assert the dialogue is back with the same error card.
   - Click `try-again`; click `choice-impolite`: assert its `reply.pt` from `E`. Click `try-again`; click `choice-right`; click `thanks-m`; assert "De nada. Até à próxima!"; click `close`; assert `state.run.stop === 1` and `state.run.waiting === false`.
   - `goNear('musico')`; assert `missions.state.run === null` and `missions.state.saved.galao === 200`; assert `store().errands.galao.passes === 1` and `tries` ends with `["error", "impolite", "right"]`.
   - Give up: `missions.talk('musico')`; `missions.accept()` (a new run); `missions.talk('musico')`; click `[data-learn="giveup"]`; assert `state.run === null`, `.sm-dialog` is hidden, `.sm-banner-small` shows the `mission.dropped` line, and no page error.
5. **Phrase book, day 0.** `const d0 = await page.evaluate(() => __braga.learn.dayNo(Date.now()))`. In `__braga.learn.store().items`, assert `p:repetir`, `p:queria-galao`, `p:bom-dia`, `p:obrigado`, `p:ate-a-proxima` exist with `box 0` and `due === d0 + 1`, and no other key. Click `[data-learn="book"]`: `[data-learn="due"]` shows 0. Click `[data-learn="panel-close"]`.
6. **Glossary.** `__braga.learn.lookup('farmacia')`: the card shows "a farmácia" and "аптека"; `.learn-panel [data-learn="speak"]` is hidden; `__spoken.length === 0`. Switch `__voices` to pt-PT and fire `voiceschanged` (init script note); click `panel-close`; `lookup('farmacia')` again; the speak button shows; click it; `__spoken.length === 1`, its `lang === 'pt-PT'` and `voiceLang === 'pt-PT'`. Assert `g:farmacia` is in the store. Click `panel-close`.
7. **+1 day.** `await page.clock.setFixedTime(T0 + 86400e3)`; reload; assert `Date.now()` equals the new value. Click `book`: `[data-learn="due"]` shows 6. Click `[data-learn="review"]`. For each card `[data-key]`, click `show`, then `knew` or `did-not` inside that card: `p:queria-galao` `knew`, `g:farmacia` `did-not`, the rest `knew`. Assert the cards came in the order `g:farmacia, p:ate-a-proxima, p:bom-dia, p:obrigado, p:queria-galao, p:repetir`. Assert `p:queria-galao` has `box 1`, `due === d0 + 4`; `g:farmacia` has `box 0`, `due === d0 + 2`, `lapses 1`.
8. **Regression.** In a fresh page without `learn=1`: `goNear('pasteleira')`, `talk('pasteleira')`, `accept()`, `goNear('pescador')`; assert a pass (`state.saved.pasteis > 0`). Assert no page errors and no shader errors in the whole run (as `check-walk.mjs`).
9. **Languages.** Repeat step 6 with `?lang=en` (gloss "pharmacy") and `?lang=pt` (gloss in English, per section 5).
10. **Overlap at 360 px** (small profile, a fresh context with empty storage and `page.clock.setFixedTime(T0)`, day; `?lang=ru&learn=1` and `?lang=pt&learn=1`).
    - Wait (up to 30 s) until `__braga.learn.candidates(200)` holds a candidate of kind `sign` or `furniture`; landmarks and terraces are skipped, so the start district's arch (`arco-porta-nova`, where `.walk-place` shows) is never the target. Assert every `furniture` candidate's `type` is in `__braga.learn.state.drawn`, and that `state.drawn` holds `umbrella` (the start district has café parasols by day; if not, the step fails with "no parasol in the day pass", so the night check cannot pass on an empty scene). Night: the page runs in Braga's default live mode (`cities/braga.json` `default_live`), whose sun moves only every 60 s of `performance.now` (`SUN_EVERY`, `src/live.js:27`), which `setFixedTime` does not advance. So call `__braga.life.live.setNow(T0 + 12 h)` (22:00 Lisbon; `src/live.js:534` ticks the sun at once in live mode), wait 60 frames; assert `state.drawn` has no `umbrella` and no candidate has type `umbrella`; then `setNow(T0)` and wait 60 frames.
    - Take those candidates in the returned order (ascending distance, then `g`, then `k`). For each, up to 20: `p = goNear({ x: c.x, z: c.z }, 3)`; `__braga.walk.turn(Math.atan2(c.x - p.x, -(c.z - p.z)))`; wait until `__braga.frames` grew by 30 (more than two scan ticks). If `.sm-prompt` or `.walk-place` is visible (a person within talk range, or a place button), take the next candidate. Else assert `.learn-chip` is visible and stop. After 20 candidates with no chip, fail the step.
    - Collect the rectangles of the visible elements among `.learn-chip`, `.learn-book`, `.learn-badge`, `.sm-bar`, `.sm-prompt`, `.walk-exit`, `.walk-view`, `.walk-place`, `.walk-hint`, `.walk-stick`. Assert that no learn element intersects another listed element and that each learn element lies inside the viewport.
    - Repeat with the errand dialogue open (start the errand as in step 4, `goNear('pasteleira', 4.8, 4.6)`; `.sm-dialog` added to the list; the chip and `.learn-panel` are hidden).
11. **Slow data** (desktop, fresh context, no fixed clock). `let released = false; await page.route('**/data/learn.json', async (r) => { await new Promise((ok) => setTimeout(ok, 8000)); released = true; await r.continue().catch(() => {}); })` (the wait runs in the test process, not in a shell). Open `/play?lang=ru&learn=1`. Wait for `__braga.missions`, then until `released === true` and 1 s more; assert `__braga.learn` is unset (the 5 s timeout fired first), one console warning starts with `[braga] learn off`, and `__braga.missions.state.people` still lists `pasteleira` and `musico`.

Screenshots of the errand card, the glossary card and the book on each profile go to `--out`; the builder views each one before reporting.

## Open questions

1. **pt-PT reviewer.** Who reviews the lines, and in what form (a pull request on `data/learn.json`, or a printed table)? Default: a table export the reviewer marks up; the builder applies it, sets `reviewed: true` per line and fills `review`.
2. **Test runner.** The owner's global rule names `npx playwright test` or `npm run test:e2e` for e2e tests. This repo runs browser checks as plain `playwright-core` scripts. Default: follow the repo (`npm run check:learn`). Alternative: add `@playwright/test` and a config repo-wide in its own feature.
3. **Gender for the thank-you.** v1 offers both "Obrigado" and "Obrigada" and accepts both. Should the phrase book remember the owner's choice and drop the other? Default: keep both.
4. **What "public" means, and `/data/learn.json` on the live site.** Roadmap decision 1: "A native pt-PT reviewer for the learning lines (item 4 cannot go public without one)." This spec reads "public" as "served to visitors without a visible 'not reviewed' mark". Under that reading, the feature may merge to `main` and deploy before a reviewer is named: unreviewed text shows only on a local host or with `&unreviewed=1`, always with the mark, and `/data/learn.json` is fetchable, not linked, `noindex` and self-labelled as not reviewed. Does the owner confirm this reading? Default: yes. Alternatives: (a) exclude `learn.json` from production builds in `vite.config.js` and test only on preview deploys and locally; (b) make "the owner has named a reviewer" a precondition of the merge to `main`.

## Noticed, not touched

- `src/guide.js:322` picks any `pt*` voice, so the guide can speak pt-BR on a pt page (roadmap 2b).
- `data/game.json:23` has a pt grammar error: "Duas torres e um rosa" should be "uma rosa" (roadmap item 10).
- Escape in a mission dialogue leaves walk mode instead of closing the dialogue: `src/main.js:1522` hands the key to `walk.onKey` (`src/walk.js:545`) before `src/street-missions.js:373` sees it, so that branch never runs.
- On a phone, `.sm-prompt` (bottom 170 px at `max-width: 600px`, about 38 px tall) and `.walk-place` (bottom 200 px under `pointer: coarse`) can overlap by a few pixels when both show (`src/street-missions.css:41`, `src/style.css:2229`). Not checked in a browser.
