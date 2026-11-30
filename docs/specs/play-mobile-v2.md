# Spec: Play mobile v2 — Caderneta, Achados, Tarefa do dia (`?hud=2&festas=1`)

Owner request (2026-11-29, word for word): "mobile first also for web and mobile improve UX HUD and also continue providing more game like approaches and also learning about braga traditions feira festivals and felizes and so on!!!!". This spec is the build spec for Part B of `docs/specs/play-mobile-v1.md` (Rev. 5.1, B.1–B.7). Part A of v1 (the HUD v2 shell) is the base.

Problem: the walk has missions but no reason to come back, the saves of four modes show nowhere together, and the city's traditions are not in the game. (Architecture: sections 3–7; Alternatives: 13; Risks: 14.)

Status: revision 5.1, 2026-11-30, accepted at the cap (5 rounds); Blockers+Majors per round 19, 14, 5, 6, 5. Main at `c28ab7b` (HUD v2 phases 0-3 merged). Read-only inputs: v1 Rev. 5.1, `docs/egm-review/play-mobile-v1-round1..5-resolution.md`, `docs/specs/learn-v1.md`, `docs/specs/calendar.md`, `docs/specs/walk-budget.md`, the code on `main`. No source file changed for this spec.

## 0. Decision summary

| Question | Decision | Section |
|---|---|---|
| What the player does | Walk to real places, pick up festa tokens (Achados), read a card with a pt-PT word and a sourced fact, finish a set of five, answer one quiz in the Caderneta for a gold or plain stamp, earn a seasonal stamp in the festival window, do one Tarefa do dia. All progress shows in one Caderneta. | 3 |
| Content | `data/festas.json`: 2 festive sets (`sao-joao`, `bracara`), 2 quiet sets (`semana-santa`, `romarias`, cards only), 6 words, 19 daily entries, 15 sources. Section 9 holds every row; v1 Part B is not needed to build (v1 B.5 stays the evidence record for the facts that 9.1 marks "as v1 B.5"). Every fact has a V source; a P or U fact cannot enter the file. | 4, 9 |
| Code | Pure rules in `src/festas-core.js` (node tests); the one owner of the doc and the save in `src/festas-store.js`; the book and the quiz in `src/caderneta.js`; walk play in `src/festas.js`. Small moves: `beam()` to `src/beam.js`, mission data to `src/street-missions-data.js`. | 5, 6, 7 |
| HUD | Two context actions (`festa-pick`, `festa-stamp`, key G), two objective kinds (`daily`, `set`), two sheets (`festa-card`, `caderneta`), one menu item, one tools button in map mode. | 3.8 |
| Budget | Festas draws at most 3 calls and 5 k triangles, counted from the scene objects, not from a noisy probe delta. The walk budget still passes with `festas=1`. | 3.9, 11.3 |
| Rollout | `?festas=1` needs `hud != null`. City key `festas_default` at G2, after a pt-PT reviewer signs the file. | 11.1 |

## 1. Current state

### 1.1 Code facts (main `c28ab7b` unless noted)

Line anchors hold on `c28ab7b`. Learn v1 and the calendar move them first, so the builder resolves each anchor by its symbol (`SAVE`, `PEOPLE`, `MISSIONS`, `SCOOTERS`, `beam`, …). Learn's extra missions (e.g. `galao`) are not in `MISSIONS`, so they cannot be `mission` daily refs.

- **HUD shell.** `createHud` (`src/hud.js:32`) returns, among others, `slot`, `menu`, `open`, `close`, `openId`, `say`, `status`, `banner`, `action`, `objective`, `setMode`, `state` (`:591-650`). `action.set({ id, label, name, kbd, priority, dist, onPress })` (`:269`); the icon is `ICONS[a.id]`, with `mission-talk` as fallback (`:254`). `objective.set({ id, kind, text, el, order, onTap })` (`:324`); with `onTap` the `tc` slot becomes a button (`:315-319`). `open(id, el, { height, title, onClose, focus })` (`:396`); `focus` defaults to `mode === 'walk'` (`:429`). `setMode` closes a sheet whose `SHEET_MODES[id]` differs from the new mode, so a sheet with no entry closes on every mode change (`:16`, `:579`); it clears actions, objectives and statuses (`:582-584`). `#hud` is `display: none` in map mode (`src/hud.css:52`); `#hud-sheets` is a separate layer (`hud.css:209`), so a sheet can open in map mode. Escape closes the menu, then a sheet, in any mode, unless a `<dialog>` is open (`hud.js:551-566`). Walk keys go to actions by `kbd` only in walk mode (`:567-572`).
- **HUD rules.** `pickAction` (`src/hud-core.js:78`): highest priority, then smallest `dist`, then newest. `pickObjective` uses `KINDS = { walk: ['mission'], game: ['game'], map: [] }` (`hud-core.js:90`). Action labels are 8 characters or fewer (v1 Settled 24).
- **Actions today.** `mission-off` F 50, `mission-talk` E 40, `coder-chat` T 30, `mission-ride` F 20 (`street-missions.js:419, 427, 431`; `balcony-coder.js:765`). Missions re-assert them on a 0.25 s tick (`street-missions.js:415-435, 482-487`). Talk range `TALK_M = 4.5` m, mount range `MOUNT_M = 2.5` m (`:36, :90`). A person moves up to 30 m from its `at` to find a free spot (`:176-186`); a scooter parks 2.2–4 m from its person's placed position, or at the person when no spot is free (`SCOOTERS`, a private list of four person ids, `:89, :235-245`). `PEOPLE` and `MISSIONS` are exported (`:42, :65`) from a module that imports three.js and its CSS (`:15-33`). `missions.state.people` and `.scooters` are world units (`:537`). `scripts/check-social.mjs:1328-1336` reads the mission `ask` lines from this file as text.
- **Beam.** `beam(color, radiusM, heightM)` is module-private (`street-missions.js:136`) and uses the module constant `M` (`:35`). It is an open 28-segment cylinder, additive, `frustumCulled = false`.
- **Burst.** `createGameVfx({ scene })` (`src/game-vfx.js:24`): one `Points` cloud, 800 slots, one draw call; `burst(x, y, z, { count, color, spread, up })` (`:54`). Point size 0.9 units (`:38`), horizontal speed `sp × 7` units/s (`:65-67`), gravity 22 units/s² (`:90`): game scale. One unit is 4 m (`METRES_PER_UNIT`, `geo.js:11`). The cloud is always visible (`:47-51`).
- **Saves.** Missions: `braga-street-missions-v1` (a private const), `{ [missionId]: bestPoints }` (`street-missions.js:38, 258, 354`). Routes: `braga-quests-<city>` through `migrateProgress` and `createQuestProgress` (`quest-progress.js:30, 93, 126`), which caches its first read (`:136-141`); `questSummary(stops, rp)` (`:204`); stops live in `data/quest.json` (2 routes, 5 stops each). Azulejo: `createGameProgress(city)`, key `braga-game-<city>`, `{ found, score, best, bestCombo }` (`game-progress.js:6-10`), which also caches its first read (`if (memory) return memory;`, `:11-12`), and `game.js:75` writes through its own instance; the total is the length of `data/game.json` `shards` (6). HUD: `braga-hud-v1`.
- **Clock.** `lisbonClock(date)` gives `ymd` as `yyyymmdd` and `weekday` with **Monday = 0, Tuesday = 1** (`traffic-model.js:46-68`). The live clock is `life.live.now()` and honours `?now=` (`live.js:286-300, 520`; `life.js:1367`). `life` is null until the life layer loads (`main.js:424, 2288`). A calendar visit sets that clock to the event day for the whole walk (`calendar.md:115, 278`), so festas read the wall clock instead (6.6).
- **Main wiring.** `HUD2` and `hud` are set inside `start()`; `hud` is known only after `debug.hud = hud` (`main.js:114-131`). Line numbers can drift, so 6.8 anchors by code. `debug.projection.metresPerUnit` exists (`:167`). The projection gives `project`, `heightAt`, `terrain`, and also `unproject` (`main.js:165-166`, `geo.js:33`). The walk `onEnter` sets the HUD mode, emits `walk_start` and lazy-loads missions on `/play` (`main.js:1432-1450`). The frame loop calls `missions?.update(dt)` (`main.js:2059`). `mountTool(node, group, { closes })` puts a button in the tools sheet (`ui.js:595`). `emit` has seven fixed keys (`events.js:31`).
- **Walk.** `walk.position`, `walk.active`, `walk.free(x, z)`, `walk.standAt(x, z)`, `walk.freeNear(x, z, maxM)`, `walk.teleport(x, z)`, `walk.riding` (`walk.js:967, :1001-1043`); all in world units. The surface index has a radius of 300 units around the walker and moves with it (`:138`). check-hud already teleports the walker (`scripts/check-hud.mjs:168`). Under `?guide=1`, `guide.js:198-203` takes KeyG in the capture phase. The HUD adds its capture listener first (`hud.js:574`; `createHud` at `main.js:126`, the guide at `:2425`) and does not stop the event, so both run (6.7).
- **Landmarks.** `data/landmarks.json` has `lat`, `lon`, `category`. Ten are `religious` (Sé, Bom Jesus, Sameiro, Santa Cruz, Tibães, Pópulo, São Frutuoso, Coimbras, Congregados, São Marcos). Centre distances from anchors to the nearest religious landmark: Avenida Central 80 m (Congregados), Theatro Circo 106 m (São Marcos), Fonte do Ídolo 130 m, Praça da República 137 m; Arco da Porta Nova is 1 m from the walk start `[41.55024, -8.42935]` (`cities/braga.json:11`). Sr. Joaquim stands about 22 m west and Avó Conceição about 25 m east of that start (`street-missions.js:45, 57`). The Capela de São João da Ponte is not a landmark; OSM `way/121590142` (centre `[41.54203, -8.41879]`, read 2026-11-30) is 140 m from `parque-ponte`.
- **Budget probe.** `perf/budgets.json:5` pins `probe.date` to 2026-05-13T12:00+01:00 and runs 5 runs; `frame-budget.mjs:160` sets it with `page.clock.setFixedTime`. `check-walk.mjs` takes `--query` (`:5-6`). Limits: desktop 329 calls / 3.36 M triangles, phone 191 / 1.59 M (v1 1.3).

### 1.2 Dependencies (checked 2026-11-30)

| Needed | State | Used for |
|---|---|---|
| HUD v2 braga-060 ("phases 0-3", `feature_list.json:1204`) | phases 0–3 on main (`c28ab7b`), passing behind `?hud=2` | the shell; needed from phase 0 |
| Learn v1 phases 2–3 (`learn-core.js` `learnAllowed`, `speech.js` `pickVoice`, `scripts/check-pt.mjs`) | `src/learn-core.js` and `src/speech.js` exist but are untracked; `check-pt.mjs` does not exist | grammar gate from phase 1; review gate and voice from phase 2 |
| Calendar phases 1–3 (`src/calendar-core.js` `listAt` and `data/calendar.json` in phase 1, `src/calendar.js` `loadCalendar` in phase 2; in phase 3 the visit (`__braga.calendar.visit`, `button#calendar-go`, `calendar.md:112, 223, 238`) and the ru footer key (`calendar.md:364`)) | not built: no file exists | windows from phase 3; a missing calendar is quiet (v1 Settled 13), so no token shows without it; the visit for `festas-daily` (6.9) and the footer key (10.2) |

**Order (AGENTS.md: one feature at a time).** Learn v1 and the calendar are separate features (`learn-v1.md:3`, `calendar.md:3`). Festas use only learn phases 2–3 and calendar phases 1–3, but festas phase 0 starts only when both features are `passing` in `feature_list.json` (matched by title: neither has an entry yet, and the ids their specs expect are taken), as B.2 asks. Festas then run phases 0–4 and G2 with no wait, and no other feature is left half done.

## 2. Goals and non-goals

### 2.1 Goals

| # | Goal | Measure (15) |
|---|---|---|
| G4 | The player sees all progress in one place, in walk and map mode. | M2 |
| G5 | Every find teaches a true, sourced fact and a pt-PT word with its article. | M5, M6 |
| G6 | Nothing gets slower; with `festas` off nothing changes. | M3, M4, M7 |
| G7 | Play feels like a game on a phone: a visible target, a one-tap pickup, a burst, a set to finish, a quiz with a stamp, a task each day. Respect rules hold (3.10). | M1, M2, M8 |

G1–G3 are v1 Part A goals (the HUD shell). M1 covers the section 8 answers.

### 2.2 Non-goals

- Everything in v1 B.4 (Postais, Feira de terça errand, Rusga walk, Natal lights, Gata route, stair count, Eras walk, shared sets, Noite Branca route, phrase-book link).
- Streaks, streak loss, countdowns, notifications, purchases, leaderboards, points summed across modes.
- Tokens, points, bursts or sound for religious events or the religious parts of mixed feasts.
- Festas in the forks or in Guimarães (no `data/<id>/festas.json`).
- New movement verbs.

### 2.3 Departures

- **Daily weekday numbers.** v1 B.5 gave `word-feira` `weekday: 2` for Tuesday. `lisbonClock` counts Monday as 0, so Tuesday is **1** (1.1). v2 uses 1.
- **Sameiro and Rei David cards reworded.** Both now state what the official 2026 programme announced, not a yearly rule (9.1).
- **The Caderneta writes quiz results.** v1 B.2 says it writes no save. In v2 the set quiz lives only in the Caderneta, so one renderer serves walk and map mode; it writes through `festas-store.js`, the one owner of the save (5). It writes no other save.
- **The Caderneta comes with festas.** v1 B.2 says "with or without festas". v2 installs it only under `FESTAS` (6.8): it is the festas entry point, and the flag keeps G6 simple.

## 3. The game loop

### 3.1 One walk

1. The walker enters walk mode. If a token lies within 400 m, a rose beam stands over the nearest one. The objective shows the Tarefa do dia until it is done, then the set: "São João · 2/5".
2. Within 2.5 m of a token the context button shows **Apanhar** (key G, except under `?guide=1`; the HUD shows the key chip only on a fine pointer). A tap gives a burst and the `festa-card` sheet at `peek`: the word with its article, the gloss, one sentence (pt, then the gloss language), the source host as a link (`a`, new tab), and Ouvir when a pt-PT voice exists (it speaks the pt word, then the pt sentence).
3. Any find card of a 5/5 set whose quiz has no stamp has a **Responder** button: it opens the Caderneta at the set row, where the quiz waits until it is answered. A right answer gives a gold stamp (first try) or a plain stamp.
4. In the set's festival window, each find point of the set is a stamp point until the set has this year's stamp: Apanhar on an unfound point stamps too; on a found point the button shows **Carimbar**.
5. The Caderneta (HUD menu in walk mode, tools sheet in map mode) shows every section (3.7).

### 3.2 Finds and tokens

- A token is an unfound find of a festive set. A found find has no look of its own (v1 Rev. 4 cut "outlines for found tokens"); it draws the same medal again only while it is a stamp point (3.3).
- `PICK_M = 2.5` m (plane distance). The pickup action is `festa-pick`, priority **25**, key **G** (no key under `?guide=1`, 6.7). Talk (E, 40) and coder (T, 30) keep their keys. Ride (F, 20) is lower than pickup. While `walk.riding`, festas set no action.
- Spacing (answers `design_critic-4-13`), so the pickup and Talk do not compete at a pick spot (a parked scooter and the coder's 25 m range fall outside it; the run-time check catches the scooter). **Static** (`festasErrors`, 4.2): a find lies at least `PERSON_M = 12` m from every `PEOPLE` `at` (4.5 talk + 2.5 pick + 4 scooter offset + 1). **Run-time** (`spacingErrors`, check-hud `festas-find`), because a person can move up to 30 m from its `at`: at least `TALK_M + PICK_M + 1 = 8` m from each placed person and `MOUNT_M + PICK_M + 1 = 6` m from each placed scooter.
- Other point rules (v1 B.2, kept): within 120 m of the anchor landmark, at least 30 m from every other find, at least 60 m from every `religious` landmark and every `avoid` point. `bracara/cidade` lies within 60 m of the walk start, so the first pickup comes early. The 10 points are fixed in 9.3.

### 3.3 Seasonal stamp (answers `structural-4-3`, `implementation_readiness-4-3`, `design_critic-4-5`)

- A calendar id is **open** when it has a `current` entry in `listAt(entries, ymd)`. `windowsAt` keys windows by calendar id, so sets, words and daily entries share them. The window year is that entry's `year` (Braga é Natal 2026 runs into January 2027 and is still 2026).
- While a set's `calendar_id` is open and the set has no stamp for that year, every find point of the set, found or not, is a **stamp point**.
- At a found stamp point the action is `festa-stamp`, label **Carimbar**, priority 25, key G (no key under `?guide=1`, 6.7). At an unfound point `festa-pick` does both.
- Feedback for a stamp: a burst, the `festa-card` of that find with the note "São João · Carimbo de 2026" (3.8 feedback line), the event `festa_find` with `type: 'stamp'`. A pickup that also stamps gives one burst, one card with that note and two events in this order: `type: 'find'`, then `type: 'stamp'`. A finished set from an earlier year therefore always has an action and feedback in each window.

### 3.4 Quiz (answers `implementation_readiness-4-5`)

- One `multiple_choice` quiz per festive set, in one place: the set row of the Caderneta, once the set has 5 finds. The fifth find card links to it (3.1).
- `stampQuiz` returns `'gold'` (right on the first try), `'plain'` (right later), `'wrong'`, or `null` (already stamped, the same token again, not a token). This mirrors `submit` (`quest-progress.js:182-193`). The quest renderer is internal to `createQuest` (v1 B.2), so the Caderneta has its own small one, with the quest class names.
- Option order (answers `implementation_readiness-5-1`): `quizOrder(quiz, ymd)` rotates the file order by `dayIndex % 3` (3.6), so the order is fixed for a day and the answer moves across days. In the file the answer is never first, and the two quizzes put it at different places (9.3). Each option button carries `data-token`, so checks click by token, not position.
- Wrong: the option gets `.is-tried` and `disabled` (as `quest.js:421-423`); a `role="status"` line reads "Ainda não. Tenta outra resposta." No toast, no penalty.
- Right: the option gets `.is-right`; all options lock; the line reads "Carimbo de ouro" or "Carimbo", then the source sentence. Event `festa_set_done`, `attempt` = the number of tries, `type` = `'gold' | 'plain'`.

### 3.5 Quiet windows

- `quiet` is true when a quiet set's `calendar_id` is current, when its `lead_days` before `start` cover today, when that id has no dated entry (`start` not null) for the Lisbon year of today, or when the calendar is missing or empty (fail closed). So without a Semana Santa 2028 entry, all of 2028 is quiet; rule 4.2.10 warns from 1 December 2027, fails each festas phase gate, and fails verify from 1 February 2028.
- `createFestas` awaits `Promise.all([docLoad, calendar])` before its first tick; until then `update` does nothing. `loadCalendar` never rejects (`calendar.md:216`), so a slow calendar delays tokens but never fixes a quiet task for the day.
- `semana-santa` has `lead_days: 1`: the 2026 programme holds the Trasladação do Senhor dos Passos on the Saturday before Palm Sunday, 21:30, outside its own "29 MARÇO A 5 ABRIL" range (9.1).
- While quiet: no token, no beam, no burst, no `festa-pick` or `festa-stamp`, `find` dailies skipped. Cards and the Caderneta still work.
- `romarias` has `calendar_id: null`; it never makes the walk quiet.

### 3.6 Tarefa do dia and the weekly count

- One task per Lisbon day. On each tick where `ymd` differs from `save.today.ymd` (the first walk of the day, or a walk across midnight), festas pick it and store `today: { ymd, id, done }` (`id: null` when `dailyFor` returns null); later walks that day reuse it, so finding the ref cannot change the task.
- Pick rule (`dailyFor`, pure; the caller stores the result): candidates are the entries with `calendar_id` null or open, `weekday` null or today's; minus `find` entries when quiet or when the ref is found; minus `mission` entries off `/play` (missions load only there, `main.js:1443`); minus seasonal entries whose `save.daily[id]` lies inside the open window (`start..end`, `'YYYY-MM-DD'` read as `yyyymmdd` by dropping the dashes); minus `word` entries whose word has a `window_year` other than the open year. Then: the first weekday entry for today; else the first seasonal entry; else `pool[dayIndex % pool.length]`, where `pool` is the remaining candidates with `calendar_id` and `weekday` both null, in file order, and `dayIndex = Date.UTC(y, m - 1, d) / 86400000`.
- `word-feira` comes back every Tuesday. This is intended: the fair is weekly. `visit-porta-nova` and `find-cidade` are done near the walk start; this is intended too: an easy day.
- Done: `visit` — the walker within `VISIT_M = 40` m of the landmark centre; `mission` — a `p3d:event` `mission_pass` with `route` = the ref, today; `word` — the word card opens (tap on the objective); `find` — `pickUp` of the ref today.
- On done: the objective shows "✓ " + the line for 4 s (summed `dt` of `update`, not `Date`, which check-hud pins), then clears for the day; feedback line "Tarefa feita · Dias esta semana: N" (3.8); event `daily_done`.
- **Weekly count:** the number of distinct days in the current Monday–Sunday Lisbon week with a done task. No streak, no loss message, no reminder. On Monday it starts again in silence.

### 3.7 Caderneta

Sections, in this order, with one row template each (strings in 10.2; parts join with " · "):

1. **Festas**: per festive set, `<set title> · <found>/5`, then `Carimbo de <year>` per stamp year, then `Carimbo de ouro` or `Carimbo` once the quiz is stamped. The row expands to the five find cards (an unfound find shows "—" for its word and sentence) and, at 5/5, to the quiz.
2. **Tradições**: one row per card of every set (Rei David, cascatas, Enterro do Senhor, Ecce Homo, Bom Jesus, Sameiro); it expands to the card text.
3. **Missões**: `<title> · Recorde: <best>`, or `<title> · —`.
4. **Percursos**: `<title> · <done>/<total> · Ouro: <gold>` (`questSummary`).
5. **Azulejo**: `Encontrados: <found> · Recorde: <best>`. No total: the Caderneta does not fetch `game.json`.
6. **Palavras**: `<word> · <gloss>` for the word of each found find and each word whose `word` daily entry is in `save.daily`.
7. **Esta semana** (phase 4; absent while `week` is null): today's line with "✓ " when done, only when `save.today.ymd` is today, else "—"; then `Dias esta semana: <n>`.

- It writes only quiz results, through `festas-store.js` (2.3). It never calls `dailyFor`. Scores of different modes are never added together (v1 B.2).
- It reads every save on each `open`: `store.read()`, a new `createQuestProgress` each time, a new `createGameProgress(city)` each time (both cache their first read, 1.1; answers `codebase_details-5-1`), and `MISSIONS_SAVE` (parsed; `{}` when bad). A find made a moment ago shows at once. While open, the sheet does not refresh; a pickup in walk mode opens `festa-card`, which replaces it (one sheet at a time).
- Without a festas doc (flag on but gate closed, fetch failed) the sections Festas, Tradições, Palavras and Esta semana are absent and their model fields are `null` (answers `structural-4-17`). Festas are Braga only: `FESTAS` requires `CITY.id === 'braga'`, as the quest guard (`main.js:148`).
- Rows expand in place (`aria-expanded`); no card sheet opens from map mode (v1 B.2 cut).
- Mission titles and `MISSIONS_SAVE` come from `src/street-missions-data.js`, so map mode never loads the missions chunk (answers `codebase_details-4-13`: three.js is already in the main bundle; the saving is that chunk).
- Routes: Caderneta fetches `data/quest.json` once on first open (`assetUrl(dataPath('quest.json'))`, `cache: 'no-cache'`, as `quest.js:53-64`) and reads it with `createQuestProgress(city, quest.legacy?.v2)` and `questSummary`.

### 3.8 HUD hooks (answers `implementation_readiness-4-6`)

| Piece | Id | Text template | Tap |
|---|---|---|---|
| Action | `festa-pick` | label "Apanhar"; `name` = the word, e.g. "o farnel" (none while `mark`) | `pickUp` |
| Action | `festa-stamp` | label "Carimbar"; `name` = set title (none while `mark`) | `pickUp` (stamp only), then that find's `festa-card` |
| Objective, kind `daily` | `festa-daily` | the entry `line` in the UI language; done: "✓ " + line; while `mark`: "Tarefa do dia" (done: "✓ Tarefa do dia") | `word`: opens the word card in `festa-card`; `visit`, `mission`, `find`: opens the Caderneta at Esta semana |
| Objective, kind `set` | `festa-set` | for the set of `beamTarget`: `<set title> · <found>/5`; at a stamp point `<set title> · Carimbo de <year>`; while `mark`, "Achados" replaces the set title | opens the Caderneta with the set row expanded |
| Sheet | `festa-card` | title = word or card title; `peek`; `focus: false` (walking continues); Responder as 3.1 step 3 | Close, Escape, the next pickup (not on phone-l: an open sheet hides `tr`, `rc` and `br`, `hud.css:275-277`), the walker 20 m from a find card's point, and the first tick where `hud.state.action` starts with `mission-` (a Talk or Ride is in range; at every size, so phone-l never hides it); Responder opens the Caderneta at the set |
| Sheet | `caderneta` | title "Caderneta"; `full`; `focus: true` | Close, Escape |
| Menu item | `caderneta` | "Caderneta", `modes: ['walk']` | `open('caderneta')` |
| Tools button | — | "Caderneta", `mountTool(btn, 'modes', { closes: true })` | `open('caderneta')` in map mode |

- Objective order: `KINDS.walk = ['mission', 'daily', 'set']`. A mission run outranks both; the daily outranks the set until it is done.
- Owners re-assert actions and objectives on their own 0.25 s tick (v1 Settled 17).
- `SHEET_MODES` gains `'festa-card': 'walk'`. `caderneta` has no entry, so today's rule closes it on every mode change (1.1); the rule itself does not change.
- The review mark (answers `implementation_readiness-4-8`) is the footer line `p.fc-foot` "Texto ainda não revisto por um falante nativo" (learn-v1 `not_reviewed`). When `mark` is true it closes every `festa-card` and every festas section of the Caderneta, in every UI language and in both modes; when `mark` is false there is no footer. Festas mount no pill: `tr` is at most 104 × 48 px on phone-p, holds the 44 px menu button, and v1 keeps the rest for the learn pill (`play-mobile-v1.md:137`). So while `mark` is true, the HUD outside a sheet (`tc`, the action `name`) shows only `ui.js` strings (the table above): every unreviewed text on screen sits in a card or the Caderneta, above its footer (answers `design_critic-5-2`).
- **Feedback line** (answers `implementation_readiness-4-1`). On phone-p an open sheet hides `bc`, the toast line, at both heights (`hud.css:254-256`). So festas never `say` while a sheet is open. With `festa-card` open, the line goes to the card's `p.fc-note` (lines join with " · "); with another sheet open, festas keep the newest line and `say` it (priority 1, 3.2 s) on the first tick with `hud.openId` null; with no sheet, they `say` it at once. Pickups and stamps open the card first, so their line is always in the note. A plain find has no line: the card shows the word and gloss.

### 3.9 Look and budget (answers `implementation_readiness-4-14`, `design_critic-4-18`, `design_critic-4-9`, `codebase_details-4-4`)

- Tokens: one `InstancedMesh` with capacity 12 (rule 4.2.6), `CylinderGeometry(0.35 * M, 0.35 * M, 0.06 * M, 24)` turned upright (a medal), `MeshBasicMaterial` colour `0xf2c14e`, `frustumCulled = false`. Instances = the `points()` within `ACTIVE_M`, pick and stamp kinds alike. Festas rebuild the list on the 0.25 s tick when that set of points changes; each instance takes `y = walk.standAt(x, z).y + 1.2 * M` at that rebuild, inside the walker's surface index (1.1). Spin 1 rad/s and bob ±0.1 m at 0.8 Hz; under reduced motion no spin and no bob. 96 triangles per instance.
- Beam: `beam(0xff7ac8, 0.8, 12)` from `src/beam.js`, over the `beamTarget`; alpha fades from 0.55 at 16 m to 0 at 6 m, as the mission person beam (`street-missions.js:448-453`): festas set `uAlpha` and advance `uTime` each frame; `beam.visible = alpha > 0`. 56 triangles.
- Burst: `createGameVfx({ scene: group, scale: M })`, so the `festas` group holds the cloud and hides it outside walk mode; festas set `points.name = 'festas-burst'`. The new optional `scale` (default 1) multiplies, once and inside the module, every length and speed: point size, `spread`, `up`, horizontal speed and gravity. Burst positions are world units and are not scaled. So festas pass the game defaults, read as metres: `burst(x, y, z, { count: 40, color: 0xf2c14e })` at the token centre (`y` = the token `y`, 1.2 m over the stand point). With `src/game-vfx.js:54-90` that gives a vertical start speed of 2.9–10.1 m/s, gravity 22 m/s², a peak rise of 0.2–2.3 m, a horizontal speed of 2.8–11.2 m/s and a sideways reach of up to about 19 m. `burst()` sets `points.visible = true` and `any = true`; `update()` returns at once while `any` is false (today `cursor !== 0` defeats that return, `:83`) and sets `visible` to `alive`, so an idle cloud draws and uploads nothing (the game gains the same). Under reduced motion there is no burst. `festas.update(dt)` calls `vfx.update(dt)`.
- `castShadow = receiveShadow = false` on all three; walk renders a shadow map, so this keeps the shadow pass unchanged. Scene names: group `festas`, tokens `festas-tokens`, beam `festas-beam`, burst `festas-burst` (the game's cloud keeps `game-vfx`, `game-vfx.js:48`).
- **Outside walk mode** (`!walk.active`, as `street-missions.js:439-443`): `update` hides the group, skips the tick, sets no action or objective, and reports `draw = { calls: 0, tris: 0 }`.
- **Direct count.** `festas.state.draw = { calls, tris }`: calls = (tokens visible with count > 0) + (beam visible) + (burst visible); tris = 96 × count + 56 × beam. Limit: calls ≤ 3, tris ≤ 5 000. This is exact, so run-to-run noise (`walk-budget.md:250`, spread up to 3 %) does not apply.
- **Absolute check.** `check-walk --budget only --query 'hud=2&festas=1&unreviewed=1'` passes the unchanged limits (`unreviewed=1` opens the gate on any host). Only when `--query` holds `festas=1`, check-walk waits after `waitWalk` up to 15 s for `__braga.festas?.state.tokens > 0`, else it FAILs `budget: festas drew no token` (a missing `__braga.festas` fails the same way). The probe stands at the walk start, 16 m from `bracara/cidade`. The probe date 2026-05-13 is outside every quiet window and, by the press dates of Braga Romana 2026 (20–24 May, P), outside the `bracara` window, so tokens draw and no stamp point shows.
- `beamTarget` (answers `implementation_readiness-4-4`): one list of candidate points = unfound tokens of every festive set + stamp points of open, unstamped sets. The nearest point within `ACTIVE_M = 400` m wins; ties go to the doc order of sets, then finds. Beyond 400 m: no beam and no `set` objective.

### 3.10 Respect rules (v1 B.5, kept)

- Semana Santa, romarias, processions and Masses: quiet sets, cards only; no tokens, points, burst, sound, or a daily task that collects anything religious.
- São João: tokens and words only from the popular customs (leek, little hammers, rusgas, music, packed meal). Rei David and the cascatas are reading cards.
- No token within 60 m of a `religious` landmark or an `avoid` point (the Capela de São João da Ponte is one).
- No caricature of farricocos, students or clergy.

## 4. Data: `data/festas.json`

### 4.1 Schema

```jsonc
{
  "_about": "Festas (src/festas.js, ?festas=1). pt is pt-PT, AO90. Every text is a line { pt, en, ru, reviewed }. A fact cites a source with status V. NOT reviewed until review.status is 'reviewed'. scripts/check-festas.mjs and check-pt.mjs check this file.",
  "v": 1,
  "review": { "status": "not-reviewed", "reviewer": null, "reviewed_on": null },
  "sources": [ { "id": "wiki-sao-joao", "url": "https://…", "status": "V", "read_on": "2026-11-30" } ],   // rows: 9.2
  "avoid": [ { "id": "capela-sao-joao-ponte", "at": [41.54203, -8.41879], "osm": "way/121590142" } ],
  "sets": [ {
    "id": "sao-joao", "kind": "festive",            // "festive" | "quiet"
    "calendar_id": "sao-joao", "lead_days": 0,      // calendar_id null: no window
    "title": Line,
    "finds": [ { "id": "alho-porro", "anchor": "avenida-central", "at": [41.0, -8.0],
                 "word": Line, "sentence": Line, "source": "wiki-sao-joao" } ],
    "cards": [ { "id": "rei-david", "title": Line, "text": Line, "source": "sj-cortejo" } ],
    "quiz": { "id": "sao-joao-noite", "question": Line,
              "options": [ { "token": "dezembro", "text": Line }, … ], "answer": "junho", "source": "wiki-sao-joao" }
  } ],
  "words": [ { "id": "feira", "word": Line, "sentence": Line, "source": "visitbraga-feira",
               "calendar_id": null, "window_year": null } ],
  "daily": [ { "id": "word-feira", "kind": "word", "ref": "feira", "calendar_id": null, "weekday": 1, "line": Line } ]
}
```

`Line = { "pt": string, "en": string, "ru": string, "reviewed": false }` (learn-v1 schema). A `word` line holds the word with its article in `pt` and the gloss in `en` and `ru`. Quiet sets have `finds: []` and `quiz: null`. `window_year` binds a dated word (the 2026 Natal programme) to the window of that calendar year; it is null otherwise.

### 4.2 `festasErrors(doc, ctx)` rules

`ctx = { landmarks: Map<id, { lat, lon, category }>, people: [{ id, at }], missionIds: Set<string>, start: [lat, lon], calendarIds: Set<string> | null, calendarYears: Map<id, Set<year>> | null, today: 'YYYY-MM-DD' }`; `calendarYears` holds the years of entries with a `start`. Unit fixtures pass every field. Distances are metres on an equirectangular plane, the formula of `toMetres` (`geo.js:25`: `cos(lat0) × 111 320` m per degree for x, `110 574` for z), with `lat0 = ctx.start[0]` in code and fixtures.

1. `v === 1`; `review.status` in `not-reviewed | reviewed`; `reviewed` needs `reviewer` and `reviewed_on`.
2. Ids are kebab case and unique per kind; find keys are `<set>/<find>` and unique.
3. Every line has non-empty `pt` and `en`; `ru` may be empty (the UI then shows `en`); `reviewed` is a boolean.
4. Every `source` names an entry of `sources` with `status: "V"`, an `https://` URL and `read_on <= today`. A P or U source cannot back a card, find, word or quiz. **This is how no U fact reaches a card.**
5. Each festive set has exactly 5 finds and one quiz whose `answer` is one of 3 option tokens and not the first. Each quiet set has `finds: []`, `quiz: null` and at least one card.
6. Finds: the anchor exists; ≤ 120 m from it; ≥ 30 m from every other find; ≥ 60 m from every `religious` landmark and every `avoid` point; ≥ 12 m from every `PEOPLE` `at`; `bracara/cidade` ≤ 60 m from `ctx.start`. At most 12 finds.
7. `daily`: `kind` in `visit | mission | word | find`; `ref` exists (a landmark id, an id in `ctx.missionIds`, a `words` id, or a `<set>/<find>` key); `weekday` null or 0–6 (Monday 0); `calendar_id` null or in `calendarIds` (skipped when `calendarIds` is null).
8. Every word has a `daily` entry with `kind: 'word'` (answers `structural-4-5`).
9. Every non-null set and word `calendar_id` is in `calendarIds` when `calendarIds` is not null.
10. Quiet years (3.5), only when `calendarYears` is not null, for the `calendar_id` of every quiet set that has one. No dated entry for the year of `today`: an error from 1 February, a warning in January. No dated entry for the next year: a warning from 1 December, nothing before. `festasWarnings(doc, ctx)` returns the warnings; `festasErrors` returns the error. So verify turns red on a date only once the deployed walk is already quiet.

`scripts/check-festas.mjs` builds `ctx` from `scripts/city-lib.mjs` (`loadLandmarks`, an array that it keys by id into the Map, and `start` = `CITY.walk_districts[0].start`, `cities/braga.json:11`), `src/street-missions-data.js` (`PEOPLE`, and `missionIds` from `MISSIONS`; pure, node-importable) and `data/calendar.json` when it exists (`calendarIds`, `calendarYears`; else both null); `today` is `--today YYYY-MM-DD` when given (as `calendar.md:186`), else the Lisbon date of the system clock, `new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())` (not `lisbonClock`: `traffic-model.js:18` imports `city.js`). It prints every error and warning, and exits 1 on any error; with `--strict` (each festas phase gate, 12) a warning also exits 1. It runs in `npm run verify` as ``{ name: 'festas', cmd: ['node', 'scripts/check-festas.mjs', '--city', CITY], needs: [`${dataDir}/festas.json`] }``; `package.json` gains `"check:festas": "node scripts/check-festas.mjs"`.

## 5. Save: `braga-festas-v1`

```jsonc
{ "v": 1,
  "finds":  { "sao-joao/alho-porro": 20261130 },     // first Lisbon ymd; a repeat keeps it
  "stamps": { "sao-joao": [2026] },                   // seasonal years, ascending, unique
  "quiz":   { "sao-joao-noite": { "tries": ["dezembro", "junho"], "stamp": "plain" } },
  "daily":  { "word-bolo-rei": 20261203 },            // last done ymd per entry; a done word daily = the word met
  "today":  { "ymd": 20261201, "id": "word-feira", "done": true },
  "days":   [20261130, 20261201] }                    // done days, unique, last 14 kept
```

- **One owner.** Only `src/festas-store.js` (6.4) reads or writes `braga-festas-v1`. `festas.js` and `caderneta.js` import the same module instance (Vite puts a shared module in one chunk), so they share one in-memory copy when storage is blocked.
- `read()` parses `globalThis.localStorage` on every call, so no reader keeps a stale copy. `update(fn)` reads, calls `fn(save)`, writes, and returns what `fn` returns. `fn` changes `save` in place and returns its result, e.g. `store.update((s) => pickUp(s, set, id, ymd, win))`.
- `readFestasSave(raw)` returns `{ save, bad }` as `migrateSave` (`learn-core.js:114-132`): `bad` is `raw` for a save that is not JSON or has `v !== 1`, else `null`. The store copies `bad` to `braga-festas-v1-bad` once per page load, on the first `read()` that sees it. Unknown keys and invalid values are dropped field by field: `finds` and `daily` keep integer `yyyymmdd` values; `stamps` keep sorted unique integer years; `quiz` keeps `tries` as a string array and `stamp` in `gold | plain | null`; `today` needs an integer `ymd`, a string or null `id` and a boolean `done`, else it is `null`; `days` keeps unique integers, the last 14.
- Nothing leaves the device.

## 6. Interfaces

### 6.1 `src/street-missions-data.js` (phase 0; pure)

`export const PEOPLE, MISSIONS, SCOOTERS, MISSIONS_SAVE` moved from `street-missions.js:38, 42-89`; `SCOOTERS` becomes exported, and the save const `SAVE` is renamed `MISSIONS_SAVE` (same value). `street-missions.js` imports them. No re-export: `main.js:1444` imports only `createStreetMissions`. `scripts/check-social.mjs` `longestAsk()` (`:1328-1336`) reads the new file instead, else run j throws "no mission ask line" (`:1536-1538`).

### 6.2 `src/beam.js` (phase 0)

`export function beam(color, radiusM, heightM) -> THREE.Mesh`, moved from `street-missions.js:136`; it imports `METRES_PER_UNIT` from `./geo.js` for `M` (answers `codebase_details-4-12`) and sets `castShadow = receiveShadow = false`.

### 6.3 `src/festas-core.js` (phases 1–4; pure, no DOM, no three; imports `listAt` from `calendar-core.js`)

```js
export const PICK_M = 2.5, ACTIVE_M = 400, VISIT_M = 40, PERSON_M = 12, FIND_GAP_M = 30, SACRED_M = 60, ANCHOR_M = 120;
export const RUN_PERSON_M = 8, RUN_SCOOTER_M = 6;                                  // 3.2 run-time spacing
export const SAVE_KEY = 'braga-festas-v1';
export function festasErrors(doc, ctx) -> string[]                                  // 4.2 (phase 1)
export function festasWarnings(doc, ctx) -> string[]                                // 4.2.10 (phase 1)
export function readFestasSave(raw) -> { save, bad }                               // 5 (phase 1)
export function windowsAt(doc, entries, ymd) -> { quiet, open: Map<calendarId, { year, start, end }> }  // 3.3, 3.5 (phase 1)
export function stampQuiz(save, quiz, token) -> 'gold' | 'plain' | 'wrong' | null  // 3.4 (phase 2)
export function quizOrder(quiz, ymd) -> token[]                                     // 3.4 (phase 2); rotation by dayIndex % 3
export function cadernetaModel({ doc, save, missions, missionSave, routes, game, ymd })  // 3.7 (phase 2)
// in:  missions = MISSIONS; missionSave = { [id]: best }; routes = [{ id, summary /* questSummary */ }];
//      game = createGameProgress(city).state ({ found: { [id]: 1 }, best, ... })
// out: { festas: [{ set, found, stamps: [year], quiz: 'gold' | 'plain' | null, finds: [{ id, found }] }],
//        traditions: [{ set, id }], words: [wordId],          // these three null without doc
//        week: null,                                         // phase 4: { today: { id, done } | null, days } | null
//        missions: [{ id, best: number | null }], routes: [{ id, done, total, gold }], azulejo: { found /* key count */, best } }
export function points(doc, save, win, xy) -> [{ set, find, x, z, kind: 'pick' | 'stamp' }]  // phase 3; xy(lat, lon) -> metres {x, z}
export function beamTarget(pts, pos) -> point | null                               // 3.9, nearest within ACTIVE_M (phase 3)
export function pickUp(save, set, findId, ymd, win) -> { found, stamped, complete } // phase 3; set = the doc set
export function spacingErrors(pts, people, scooters) -> string[]                   // phase 3; metres, RUN_PERSON_M, RUN_SCOOTER_M
export function dailyFor(doc, save, { ymd, weekday, win, play }) -> entry | null   // 3.6 (phase 4); writes nothing
export function markDaily(save, ymd) -> boolean                                    // phase 4; true when newly done
export function weekDays(save, ymd) -> number                                      // phase 4; Monday-Sunday week of ymd
```

`pickUp` (answers `implementation_readiness-4-2`): `found` is true only for a new find (its ymd is stored once); `stamped` is true when `win.open.get(set.calendar_id)` gives a year not yet in `stamps[set.id]`; a repeat find keeps its date and can add only the year; `complete` is true when this call made the set 5/5. It returns all false for an unknown find or while `win.quiet`. All core positions are metres. `festas.js` converts world to metres with `x / M` and metres to world with `x × M` (M = units per metre) for tokens, beam and burst; check-hud converts with `x × __braga.projection.metresPerUnit`.

### 6.4 `src/festas-store.js` (phase 2; shared module, node-importable)

```js
export function loadFestasDoc({ url, dev, host, params }) -> Promise<{ doc, mark }>  // once per page; doc null on gate refusal or fetch failure
export const store = { read() -> save, update(fn) -> fn's result }                  // 5; the only access to braga-festas-v1
```

- The module imports only `festas-core.js` and `learn-core.js`, both pure (through them `calendar-core.js`, `geo.js` and `terrain.js`, all node-safe), so `scripts/festas.test.mjs` imports it in plain node. It reads no `import.meta.env` and imports neither `data.js` nor `city.js`: `main.js` passes `url: assetUrl('data/festas.json')` (Braga only, as `game.js:127`), `dev: import.meta.env.DEV === true` and `host: location.hostname`.
- `loadFestasDoc` fetches `url` with `cache: 'no-cache'`; a non-OK or non-JSON reply gives `{ doc: null, mark: false }` with one `console.info`. It runs `learnAllowed({ reviewed: doc.review?.status === 'reviewed', dev, host, params })`; `start: false` gives `{ doc: null, mark: false }` and one `console.info('[braga] festas: not reviewed')`.

### 6.5 `src/caderneta.js` (phase 2; lazy chunk)

```js
export function installCaderneta({ hud, city, mountTool, docLoad, now, onEvent }) -> { open(section?, id?), model(), dispose() }
```

- It mounts the tools button and the menu item, and adds the footer when `mark` is true (3.8). Ouvir uses `onVoices` and `pickVoice(vs, 'pt-PT')` from `speech.js`, as 6.6. `open` awaits `docLoad` (a doc failure only hides the festas sections), fetches `data/quest.json` once (3.7), builds the body from `cadernetaModel` each time, and calls `hud.open('caderneta', body, { height: 'full', title: t('Кадернета'), focus: true })`. `open('festas', setId)` expands that row.
- DOM: `section.cad-sec[data-sec]` with an `h3`; `data-sec`, and the `section` of `open`, is one of `festas`, `traditions`, `missions`, `routes`, `azulejo`, `words`, `week`; `button.cad-row[aria-expanded]` (min 44 px, 15 px text); the expanded `div.cad-detail` holds card text, `a` to the source, Ouvir, and at 5/5 the quiz: one `button[data-token]` per option in `quizOrder` order (min 44 px) and the `role="status"` line (3.4). A tap runs `stampQuiz` inside `store.update`; on `gold` or `plain` it calls `onEvent('festa_set_done', { set, attempt, type })`.
- `main.js` sets `debug.caderneta` to the handle.

### 6.6 `src/festas.js` (phases 3–4; lazy chunk)

```js
export async function createFestas({ scene, walk, hud, project, landmarks, now, docLoad, calendar, play, keyG,
                                     reducedMotion, onEvent, openCaderneta, debug }) -> handle | null
// handle: { update(dt), openCard(kind /* 'find' (stamp tap) | 'word' (daily tap) */, id), state, dispose() }
// state:  { gate, mark, quiet, open: [calendarId], tokens /* count */, points /* metres */, beam /* point | null */,
//           action, today /* save.today */, draw: { calls, tris } }
```

- `docLoad` is the `festasDocLoad` promise of `main.js` (6.8); `openCaderneta(section, id)` opens the Caderneta (Responder, objective taps).
- `now` is `() => new Date()` from `main.js`, the wall clock, never `life.live.now()`. A calendar "Ir lá" sets the live clock to the event for the whole walk (1.1), so the scene clock would open São João in November and write visit dates into `finds`, `stamps`, `days` and `today`. `?now=` does not move festas; tests pin the clock with `page.clock` (13 row L). `ymd` and `weekday` come from `lisbonClock(now())` (answers `design_critic-4-19`: no own date helper). The Caderneta gets the same `now`.
- `keyG` is false under `?guide=1`; then both festa actions set `kbd: null` (6.7). The `festa-card` body: `.fc-word`, `.fc-text`, `button.fc-answer` (Responder), `button.fc-listen` (Ouvir), `p.fc-note` (feedback line, 3.8; `role="status"`), `p.fc-foot`.
- `calendar` is the `calendarLoad` promise of the calendar spec (`loadCalendar()`), not a second fetch (`design_critic-4-19`).
- `project` only; `unproject` is not needed, because festas project the anchors and points (closes `design_critic-4-20`).
- `createFestas` awaits `docLoad` and resolves `null` when `doc` is null; otherwise it resolves the handle at once and awaits `calendar` inside, so `update` does nothing until both resolve (3.5).
- `onEvent(name, d)` is the `festasEmit` wrapper of `main.js`, as `main.js:1445` (answers `implementation_readiness-4-13`). Payloads: `festa_find` `{ set, find, type }`, `daily_done` `{ daily, type }`, `festa_set_done` `{ set, attempt, type }`.
- Every save change goes through `store.update` with a core function (`pickUp`, `markDaily`, and in phase 4 the `today` pick).
- A `window` listener for `p3d:event` with `e.detail.name === 'mission_pass'` marks `mission` dailies.
- Voice: `onVoices((vs) => { voice = pickVoice(vs, 'pt-PT'); })`; no pt-PT voice hides Ouvir.
- `debug.festas = handle`; `debug.festas.state` is read by check-hud.

### 6.7 `src/hud.js`, `src/hud-core.js`, `src/game-vfx.js`

- `hud-core.js` (phase 3): `KINDS.walk = ['mission', 'daily', 'set']`.
- `hud.js` (phase 3): `SHEET_MODES['festa-card'] = 'walk'`; new `ICONS['festa-pick']`, `ICONS['festa-stamp']` (medal and stamp outlines, 24×24, `currentColor`). Nothing else: the `caderneta` sheet needs no entry (3.8).
- `game-vfx.js` (phase 0): `createGameVfx({ scene, scale = 1 })` scales size, spread, up, speed and gravity once (3.9); `points.visible` starts `false`, `burst()` sets it and `any` `true`, and `update()` returns while `any` is false, else sets `visible` to `alive`.
- `guide.js`: no change. The guide is parked and loads only under `?guide=1` (`main.js:2424-2426`). The HUD key listener runs before the guide's (1.1) and calls no `stopImmediatePropagation`, so the guide's call (`guide.js:200`) comes too late. Therefore festas set no `kbd` under `?guide=1` (`keyG` false, 6.6): G opens only the guide, and the pickup works by tap or click.

### 6.8 `src/main.js` (phases 2–3)

```js
// inside start(), after `debug.hud = hud;` (phase 2)
const FESTAS = !!hud && CITY.id === 'braga' && (params.get('festas') === '1' || (CITY.festas_default === true && params.get('festas') !== '0'));
let festas = null, festasLoad = null, festasDocLoad = null, cadernetaLoad = null;
const festasEmit = (name, d) => emit(name, { city: CITY.id, route: d.set ?? d.daily ?? null, stop: d.find ?? null, attempt: d.attempt ?? null, type: d.type ?? null, lang: language });
const festasNow = () => new Date(), festasKeyG = params.get('guide') !== '1';   // wall clock (6.6); G free (6.7)
// after `mountTool(walkBtn, 'modes', …)` (phase 2); outside any PLAY test, so map mode on / has it too
if (FESTAS) {
  festasDocLoad = import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/festas.json'), dev: import.meta.env.DEV === true, host: location.hostname, params })).catch(() => ({ doc: null, mark: false }));
  cadernetaLoad = import('./caderneta.js').then((m) => (debug.caderneta = m.installCaderneta({ hud, city: CITY.id, mountTool, docLoad: festasDocLoad, now: festasNow, onEvent: festasEmit }))).catch(() => null);
}
// walk onEnter, after the missions block, outside its `if (PLAY …)` (phase 3)
if (FESTAS && !festasLoad) festasLoad = import('./festas.js').then(({ createFestas }) => createFestas({ scene, walk, hud, project, landmarks, now: festasNow, docLoad: festasDocLoad, calendar: calendarLoad, play: PLAY, keyG: festasKeyG, reducedMotion, onEvent: festasEmit, openCaderneta: (s, id) => cadernetaLoad.then((c) => c?.open(s, id)), debug })).then((f) => { festas = f; }).catch(() => { festasLoad = null; });
// frame loop, after `missions?.update(dt)` (phase 3)
festas?.update(dt);
```

`hud` null (`?hud=1`, chunk failure) means no festas and no Caderneta. A failed `caderneta.js` chunk gives `null`, so Responder and objective taps do nothing and throw nothing. `calendarLoad` is the calendar spec's promise, set beside `questChunk` in `main.js`.

### 6.9 `scripts/check-hud.mjs` states (phases 2–4)

Each festas state except `festas-off` uses `?hud=2&festas=1&unreviewed=1`. `runGate` (`check-hud.mjs:297-355`) shares one context per size across languages and states, so `localStorage` and the clock would leak. Each festas state therefore opens its own context with `newCtx(browser, sizeId)` (`:208`) and closes it after; it seeds saves with `ctx.addInitScript`, pins the clock with `page.clock.setFixedTime(date)` before `goto`, and runs at the four sizes and en, pt, ru. Clock cells are Lisbon wall times; the check passes them with the offset (`2026-10-14T12:00:00+01:00`, `2027-03-20T22:00:00+00:00`). They pin dates, so the 2026 and 2027 rows of `data/calendar.json` must stay. Map-mode states reuse `gateMap` (`:1048`); walk states the `#walk` URL; `gateUrl` (`:290-296`) gains a per-state query and a map branch for `map-caderneta`, which also joins the map list of `isWalkState` (`:87`). Each state joins `GATE_STATES` (`:289`). Option taps select `button[data-token]` (3.4). The v1 assertions 1–11 apply to every state. `caderneta`, `map-caderneta` and `festas-find` assert the footer line (3.8) in the UI language; `festas-find` and `festas-stamp` an action label of 8 characters or fewer. A note check reads `p.fc-note` and asserts its text and that it is visible on screen. Distances from `missions.state` are world units; the check multiplies them by `__braga.projection.metresPerUnit` before `spacingErrors`.

| State | Clock | Seed | Checks |
|---|---|---|---|
| `festas-off` | 2026-10-14 12:00 | none | `?hud=2` without `festas`: no `festas.json` or `quest.json` request, no festas chunk, no Caderneta item or button; after a walk entry no `festa_*` or `daily_done` event |
| `caderneta` | 2026-10-14 12:00 | missions `{pasteis: 450}`, a quest stamp, 2 shards | menu item opens `caderneta`; sections in order; counts equal the saves; Escape closes; the missions, quest and game keys and the `finds`, `stamps` and `quiz` of `braga-festas-v1` are unchanged (phase 4 writes `today`) |
| `map-caderneta` | same | same + 5 `bracara` finds | tools button opens it in map mode; the `bracara` row holds the quiz; one wrong (`.is-tried`, status line), then right: `quiz['bracara-fundacao'].stamp` is `plain`, `festa_set_done` with `attempt: 2`; walk entry closes it |
| `festas-find` | 2026-10-14 12:00 (Wed) | empty | wait for `state.tokens > 0`; teleport to `bracara/cidade`; burst points not visible; `hud.state.action === 'festa-pick'`; the `.hud-key` chip reads `G · Apanhar` (UI language) at desktop and is hidden at the touch sizes; tap (key G at desktop): burst visible (read in the same `evaluate` as the tap), `festa-card` open, save has the find; `debug.caderneta.open('festas')` shows `bracara` 1/5; `draw.calls <= 3`, `draw.tris <= 5000`; tokens, beam and burst have `castShadow` false; every token point `walk.free`; `spacingErrors` empty (metres); `debug.festas.openCard('find', 'bracara/cidade')`, then teleport within 4.5 m of the placed `avo-minhota`: within 0.5 s `hud.openId` is null and `hud.state.action === 'mission-talk'` (19.6 m from `cidade`); after walk exit `draw.calls` 0 and no festa action |
| `festas-quiz` | same | 4 `bracara` finds (all but `cidade`) | pickup at `cidade`: the card has Responder; it opens the Caderneta at `bracara`; right on the first try: `gold` |
| `festas-stamp` | 2026-06-20 12:00; `calendar.json` held 2 s by `page.route` | 5 `sao-joao` finds dated 20250623 | while the calendar is held: `tokens` 0 and no festa action; after it: at the `farnel` point, action `festa-stamp`; tap: `stamps['sao-joao']` has 2026; the `farnel` card's note is the `sao-joao` title and the 10.2 stamp string in the UI language (pt "São João · Carimbo de 2026"); `festa_find` `type: 'stamp'`; then `state.beam` null and no festa action (the nearest `bracara` token is about 825 m away) |
| `festas-quiet` | 2027-03-20 22:00 | empty | `__braga.calendar.entries` not empty and `semana-santa` 2027 starts 2027-03-21, so quiet comes from the lead day; `quiet` true; `tokens` 0; no festa action |
| `festas-daily` | 2026-10-13 12:00 (Tue) | empty | objective `festa-daily` = `word-feira`, its text the UI-language "Tarefa do dia" (`mark` is true, 3.8); tap opens the card; `daily_done`; the card's note contains "Dias esta semana: 1" (UI language); objective then shows `set`; the Caderneta's Esta semana shows "✓ " + the line; then walk exit and `button#calendar-go` on the Braga é Natal 2026 card (`calendar.md:238`): while `__braga.calendar.visit` is set, `state.open` lacks `braga-e-natal`, `state.today.ymd` is 20261013 and the `braga-festas-v1` `days` is `[20261013]` |

## 7. Files

| File | Phase | Change |
|---|---|---|
| `src/street-missions-data.js` | 0 | new: `PEOPLE`, `MISSIONS`, `SCOOTERS`, `MISSIONS_SAVE` (6.1) |
| `src/street-missions.js` | 0 | import data and `beam` |
| `scripts/check-social.mjs` | 0 | `longestAsk()` reads `src/street-missions-data.js` |
| `src/beam.js` | 0 | new: `beam()` |
| `src/game-vfx.js` | 0 | `scale` option, `points.visible` (6.7) |
| `src/festas-core.js` | 1–4 | new (6.3) |
| `data/festas.json` | 1 | new (4, 9) |
| `data/calendar.json`, `docs/specs/calendar.md` section 5 | 1 | `semana-santa` `computed` rows (a copy of the 2027 row, dates moved, `source_note` naming that year's liturgical dates; one calendar.md section 5 source row each) for 2028 and every year up to the phase year + 1, so `check:festas --strict` passes: 2028 is 9–16 April (Easter 16 April), visit Friday 14 April 21:30 |
| `scripts/festas.test.mjs` | 1–4 | new unit tests (11.3) |
| `scripts/check-festas.mjs` | 1 | new (4.2) |
| `scripts/verify.mjs` | 1 | one step `festas` |
| `scripts/check-pt.mjs` | 1 | add `data/festas.json` as an input (learn-v1 8); word lines in the frame `Isto é <pt>.` |
| `data/lt-exceptions.json` | 1 | festas false positives (names such as "Theatro Circo", "Abade de Priscos"), each `{ rule, text, reason }` (learn-v1 8) |
| `package.json` | 1 | `check:festas` |
| `src/festas-store.js` | 2 | new (6.4) |
| `src/caderneta.js`, `src/caderneta.css` | 2 | new (6.5) |
| `src/hud.js`, `src/hud-core.js`, `scripts/hud-core.test.mjs` | 3 | 6.7 |
| `scripts/check-walk.mjs` | 3 | the festas token wait of 3.9, only with `festas=1` in `--query` |
| `src/festas.js`, `src/festas.css` | 3, 4 | new (6.6) |
| `src/main.js` | 2–3 | 6.8, about 15 lines |
| `src/locales/ui.js` | 2–4 | the strings of 10.2 |
| `src/events.js` | 2–4 | doc comment for `festa_set_done` (2), `festa_find` (3), `daily_done` (4); `stop` also holds a find id (11.2) |
| `scripts/check-hud.mjs` | 2–4 | the states of 6.9 |
| `src/EGM.md` | 2–4 | rows: `braga-festas-v1`, `-bad`, the `festas.json` fetch, the `quest.json` fetch from the Caderneta, `festas=1`, `__braga.festas`, `__braga.caderneta`; the `createGameVfx` `scale` option (`src/EGM.md:222`); also the missing `braga-street-missions-v1` row (v1 11) |
| `vercel.json` | 3 | `X-Robots-Tag: noindex` for `/data/festas.json` (as learn-v1 1) |
| `cities/braga.json` | G2 | `festas_default: true` |
| `AGENTS.md`, `feature_list.json`, `claude-progress.md` | each | command line, feature id (the next free id at phase 0), evidence |

## 8. Round 4 findings deferred by v1 (B.3), answered

| Finding | Answer | Where | Test |
|---|---|---|---|
| `structural-4-3`, `implementation_readiness-4-3`, `design_critic-4-5` | stamp points on found and unfound points; `festa-stamp`; card note, burst, `festa_find` `type: 'stamp'` | 3.3 | `pickUp` unit; `festas-stamp` |
| `implementation_readiness-4-2` | `pickUp` takes the doc set; a repeat keeps its date | 6.3 | `pickUp` unit |
| `implementation_readiness-4-4` | one candidate list, nearest within 400 m | 3.9 | `beamTarget` unit |
| `implementation_readiness-4-5` | `'wrong'` result and its feedback | 3.4 | `stampQuiz` unit; `map-caderneta` |
| `implementation_readiness-4-6` | templates and taps for `set` and `daily` | 3.8 | `festas-find`, `festas-daily` |
| `implementation_readiness-4-8` | `learnAllowed` with `dev`, `host`; `{ doc, mark }`; the footer is the mark | 3.8, 6.4 | `loadFestasDoc` unit; footer checks in `caderneta`, `map-caderneta`, `festas-find` |
| `design_critic-4-13` | key G, priority 25; 12 m static, 8 m and 6 m run-time | 3.2, 4.2 | `festasErrors`, `spacingErrors` units; `festas-find` |
| `codebase_details-4-4`, `implementation_readiness-4-10` | probe date; pinned clocks; quiet expects 0 tokens | 3.9, 6.9 | `festas-quiet`; budget run |
| `design_critic-4-9` | exact count, plus the absolute budget | 3.9 | `festas-find`; budget run |
| `structural-4-5` | `word-elevador` daily; rule 8 | 4.2, 9.3 | `festasErrors` unit |
| Nits `structural-4-9`, `-4-15`, `-4-17`; `implementation_readiness-4-13`, `-4-14`; `design_critic-4-18` | 8-character labels; Source columns; `null` fields; `emit` wrapper; token and beam values; no shadows | 3.7, 3.9, 6.8, 9.3, 10.2 | `cadernetaModel` unit; `festas-find` |
| S: Nits `design_critic-4-19`, `-4-20`; `codebase_details-4-12`, `-4-13` | `lisbonClock`, `loadCalendar()`; `project` only; `beam.js` imports `METRES_PER_UNIT`; the saving is the missions chunk | 3.7, 6.2, 6.6 | review |
| v1 N31, N32 | resolved by the brochure | 9.1 | `festasErrors` (sources) |

## 9. Content

### 9.1 Fact check, 2026-11-30

Status: **V** = read today or on 2026-11-29 on an official page or pt.wikipedia; **P** = press only; **U** = search snippet only or not found on the cited page. Only V facts enter `data/festas.json` (rule 4.2.4).

| Item | Result | Status |
|---|---|---|
| **N31** Semana Santa 2026 start | The official brochure cover reads "29 MARÇO A 5 ABRIL 2026". Its programme lists "Trasladação da imagem do Senhor dos Passos, Sábado, 28 março, 21h30", from the Igreja de Santa Cruz, "a preparar a Semana Santa". Both are true: the window is 29 Mar–5 Apr (Palm Sunday to Easter, as `calendar.md:372`); the first procession is the Saturday before. v1 section 11 is right about the procession. v2 adds `lead_days: 1` (3.5). | V (brochure PDF, pdftotext read) |
| **N32** "Ecce Homo since 1513" | The brochure intro: "as seculares procissões dos Passos (1597) e do Senhor Ecce Homo (1513)". The Misericórdia of Braga also gives 1513 as its founding year ("fundada em 1513", scmbraga.pt; its provedores page adds "1513 (?)"), and the Misericórdia organises the procession. pt.wikipedia says only "desde tempos antigos". The card attributes the year to the official programme. | V (brochure); Misericórdia founding P |
| Semana Santa 2027 | Easter 28 Mar; window 21–28 Mar; Trasladação Sat 20 Mar 2027 by the same rule. No 2027 programme yet. | computed; Trasladação 2027 U |
| Ecce Homo day and place | "Quinta-feira Santa, 2 abril, 21h30", "Sai da Igreja da Misericórdia", "Organizada pela Irmandade da Misericórdia" | V (brochure) |
| Enterro do Senhor | "Sexta-feira Santa, 3 abril, 21h30", "Sai da Catedral de Braga" | V (brochure) |
| São João peak, customs | "O culminar da festa é na noite de 23 para 24 de Junho"; "milhares de pessoas ocupam as ruas da cidade com martelinhos e o alho porro"; "em todas as aldeias, reunia-se um grupo de pessoas preparando-se para se pôr a caminho do arraial de S.João da Ponte. Viajavam a pé, carregados com o seu «farnel» e pelo caminho tocavam concertina e cavaquinhos"; "iam em cortejo até ao parque da Ponte"; "realiza-se actualmente o Cortejo das Rusgas na noite de S.João" | V (pt.wikipedia, re-read 2026-11-30; the page has a "no reliable sources" tag) |
| Rei David | Cortejo Sanjoanino "Carros das Ervas, Rei David e Pastores", "24 de Junho, 2026 - 09h00", from the Largo S. João do Souto. This is a programme page and no post-event report was read, so the card says what the programme announced | V (saojoaobraga.pt event page) |
| Cascatas 2026 | Official results page, 26 June 2026: "Já são conhecidos os vencedores desta iniciativa da Associação de Festas de São João de Braga, em parceria com o centro …"; the cascatas stood on the central staircase of the Braga Parque; 1.º prémio: Centro Cultural e Social de Santo Adrião. So the contest took place | V (saojoaobraga.pt results page) |
| Gigantones, manjerico, tapping heads with the leek, whistling martelinhos | not on the pt.wikipedia page | U |
| Bom Jesus | UNESCO 7 Jul 2019; Carlos Amarante, works 1 Jun 1784–1811; Pórtico, Cinco Sentidos, Três Virtudes | V (pt.wikipedia) |
| Bom Jesus "July celebrations" | not on the pt.wikipedia page | U |
| Elevador do Bom Jesus | opened 25 Mar 1882; water counterweight; 274 m; oldest in service in the world with a water counterweight | V (pt.wikipedia) |
| Sameiro pilgrimage | 2026: 7 June (diocese-braga.pt event page "07.06.2026, 07:00–13:00"; a programme page, so the card says the diocese set the date); 2025: 1 June (santuariodosameiro.pt). The rule "first Sunday of June" appears only in press citing the statutes. 8 Dec Imaculada Conceição. August pilgrimage: not found. | 2026 date V; rule P; August U |
| Feira semanal | Tuesday mornings (visitbraga.travel). Moved to the Forum Braga car park on 29 Sep 2026 (Diário do Minho 2026-03-25 and 2026-09-09; BragaTV). The mayor called it not permanent. | day V; place P |
| Noite Branca 2026 | 4–6 Sep; stages at Praça Municipal and Avenida Central; museums open late. A cm-braga.pt agenda PDF is listed in search, but the site refused the read (redirect loop). | P; official U |
| Braga Romana | XXII edition in 2026 (bragaromana.cm-braga.pt); "Fundação de Bracara Augusta em contexto augustano, em data exacta ainda discutida", timeline in the late 1st century BC. 20–24 May 2026 only from press and a yearless official line. | edition and era V; dates P |
| Braga é Natal 2026 | 1 Dec 2026–10 Jan 2027; lights 1 Dec 17:30, Avenida Central; Bolo-Rei Gigante 12 Dec 17:00, Praça Municipal; ice rink Campo da Vinha; Casa do Pai Natal and Mercado on the Avenida, 1 Dec–6 Jan | V (natal.braga.pt, re-read) |
| Bracara and pudim facts in 9.3 (`miliario`, `fonte`, `museu` 1918, `termas` 1977, `pudim`); Enterro da Gata, other gastronomy | 9.3 facts: v1 B.5 (`play-mobile-v1.md:688, 754-757, 775`, read 2026-11-29); the rest as v1 B.5, not re-read | 9.3 facts V (pt.wikipedia); the rest as v1 B.5 |

### 9.2 Sources (the `sources` array, exact rows)

| id | url | status | read_on | Backs |
|---|---|---|---|---|
| `wiki-sao-joao` | https://pt.wikipedia.org/wiki/Festa_de_S%C3%A3o_Jo%C3%A3o_em_Braga | V | 2026-11-30 | 5 `sao-joao` finds, quiz `sao-joao-noite` |
| `sj-cortejo` | https://www.saojoaobraga.pt/event/cortejo-sanjoanino/ | V | 2026-11-30 | `rei-david` |
| `sj-cascatas` | https://saojoaobraga.pt/2026/06/26/concurso-de-cascatas-sanjoaninas-distingue-criatividade-e-tradicao-das-festas-de-sao-joao-de-braga-2026/ | V | 2026-11-30 | `cascatas` |
| `ss-brochure` | https://semanasantabraga.com/wp-content/uploads/2026/02/Brochura_SemanaSantaBraga2026_Web.pdf | V | 2026-11-30 | `enterro`, `ecce-homo` |
| `braga-romana` | https://bragaromana.cm-braga.pt/ | V | 2026-11-30 | `bracara/cidade`, quiz `bracara-fundacao` |
| `wiki-museu` | https://pt.wikipedia.org/wiki/Museu_de_Arqueologia_Dom_Diogo_de_Sousa | V | 2026-11-29 | `miliario`, `museu` |
| `wiki-fonte` | https://pt.wikipedia.org/wiki/Fonte_do_%C3%8Ddolo | V | 2026-11-29 | `fonte` |
| `wiki-termas` | https://pt.wikipedia.org/wiki/Termas_romanas_de_Maximinos | V | 2026-11-29 | `termas` |
| `wiki-bom-jesus` | https://pt.wikipedia.org/wiki/Santu%C3%A1rio_do_Bom_Jesus_do_Monte | V | 2026-11-30 | `bom-jesus` |
| `diocese-sameiro` | https://diocese-braga.pt/evento/peregrinacao-arquidiocesana-ao-sameiro-2 | V | 2026-11-30 | `sameiro` |
| `visitbraga-feira` | https://visitbraga.travel/en/highlights/comercio-local/feira-semanal-de-braga/ | V | 2026-11-29 | word `feira` |
| `praca-horarios` | https://praca.cm-braga.pt/horarios/ | V | 2026-11-29 | word `mercado` |
| `wiki-pudim` | https://pt.wikipedia.org/wiki/Pudim_Abade_de_Priscos | V | 2026-11-29 | word `pudim` |
| `wiki-elevador` | https://pt.wikipedia.org/wiki/Elevador_do_Bom_Jesus | V | 2026-11-30 | word `elevador` |
| `natal-braga` | https://natal.braga.pt/ | V | 2026-11-30 | words `bolo-rei`, `luzes` |

P sources (scmbraga.pt, diariodominho.pt, bragatv.pt) stay out of the file. Daily `line` texts are prompts, not facts, and cite no source.

### 9.3 Draft content (pt and en; `ru` drafted by the builder; all `reviewed: false`)

`at` points: picked 2026-11-30 from `data/roads.json` pedestrian and footway centrelines by the rules of 4.2.6 with margins (≤ 100 m from the anchor, ≥ 70 m from religious and `avoid` points, ≥ 15 m from people and from the walk start except `cidade`). If a phase 3 run finds a point not `walk.free` or a `spacingErrors` entry, the fix is a data-only commit that moves it ≤ 10 m along its street and re-runs `check:festas`.

Set `title` lines (pt / en): `sao-joao` "São João" / "São João"; `bracara` "Bracara Augusta" / "Bracara Augusta"; `semana-santa` "Semana Santa" / "Holy Week"; `romarias` "Romarias" / "Pilgrimages".

**Set `sao-joao`** (festive, `calendar_id: sao-joao`, `lead_days: 0`; every source `wiki-sao-joao`):

| Find | Anchor | `at` | Word | Gloss | Sentence (pt) | Sentence (en) |
|---|---|---|---|---|---|---|
| `alho-porro` | `avenida-central` | 41.55171, -8.42080 | o alho-porro | leek | Na noite de São João, milhares de pessoas enchem as ruas com martelinhos e alho-porro. | On São João night, thousands of people fill the streets with little hammers and leeks. |
| `martelinho` | `praca-republica` | 41.55124, -8.42299 | o martelinho | little hammer | Milhares de pessoas saem à rua com martelinhos. | Thousands of people go out into the streets with little hammers. |
| `rusga` | `arco-porta-nova` | 41.55037, -8.42961 | a rusga | folk group | Hoje em dia, o Cortejo das Rusgas sai na noite de São João. | Nowadays the Cortejo das Rusgas parades on São João night. |
| `concertina` | `theatro-circo` | 41.54945, -8.42242 | a concertina | accordion | Pelo caminho, os grupos das aldeias tocavam concertina e cavaquinho. | On the way, the village groups played the accordion and the cavaquinho. |
| `farnel` | `parque-ponte` | 41.54109, -8.42040 | o farnel | packed meal | Os grupos das aldeias iam a pé ao arraial de São João da Ponte, com o seu farnel. | The village groups walked to the São João da Ponte fair with their packed meals. |

Cards: `rei-david` "O Rei David" / "King David": "O programa de 2026 tinha o Rei David no Cortejo Sanjoanino, a 24 de junho, a partir do Largo de São João do Souto." / "The 2026 programme had King David in the Cortejo Sanjoanino on 24 June, from the Largo de São João do Souto." (`sj-cortejo`). `cascatas` "Concurso de cascatas" / "The cascatas contest": "Em 2026, houve um concurso de cascatas sanjoaninas em Braga." / "In 2026, Braga held a contest of São João cascatas." (`sj-cascatas`). Quiz `sao-joao-noite`: "Em que noite é o ponto alto do São João de Braga?" / "Which night is the high point of São João de Braga?"; options in file order: `dezembro` "De 24 para 25 de dezembro" / "From 24 to 25 December", `junho` "De 23 para 24 de junho" / "From 23 to 24 June" (answer), `agosto` "De 14 para 15 de agosto" / "From 14 to 15 August".

**Set `bracara`** (festive, `calendar_id: braga-romana`, `lead_days: 0`):

| Find | Anchor | `at` | Word | Gloss | Sentence (pt) | Sentence (en) | Source |
|---|---|---|---|---|---|---|---|
| `cidade` | `arco-porta-nova` | 41.55014, -8.42921 (16 m from the start) | a cidade | city | Bracara Augusta foi fundada no final do século I a.C. | Bracara Augusta was founded at the end of the 1st century BC. | `braga-romana` |
| `miliario` | `avenida-central` | 41.55155, -8.42042 | o miliário | milestone | D. Diogo de Sousa pôs miliários no Campo de Sant'Ana, a atual Avenida Central. | Archbishop Diogo de Sousa set milestones in the Campo de Sant'Ana, today's Avenida Central. | `wiki-museu` |
| `fonte` | `fonte-idolo` | 41.54860, -8.42160 | a fonte | fountain | A Fonte do Ídolo tem figuras esculpidas num afloramento de granito. | The Fonte do Ídolo has figures carved into a granite outcrop. | `wiki-fonte` |
| `museu` | `diogo-sousa` | 41.54603, -8.42778 | o museu | museum | O museu de arqueologia de Braga foi criado em 1918. | Braga's archaeology museum was founded in 1918. | `wiki-museu` |
| `termas` | `termas-romanas` | 41.54619, -8.42976 | as termas | baths | Em 1977, escavações puseram a descoberto as termas romanas. | In 1977, excavations uncovered the Roman baths. | `wiki-termas` |

Quiz `bracara-fundacao` (`braga-romana`): "Quando foi fundada Bracara Augusta?" / "When was Bracara Augusta founded?"; options in file order: `seculo-xv` "No século XV" / "In the 15th century", `seculo-xix` "No século XIX" / "In the 19th century", `fim-seculo-i-ac` "No final do século I a.C." / "At the end of the 1st century BC" (answer). No card.

**Quiet set `semana-santa`** (`calendar_id: semana-santa`, `lead_days: 1`; `ss-brochure`): `enterro` "A Procissão do Enterro do Senhor" / "The Procession of the Burial of the Lord": "Na Sexta-feira Santa, a Procissão do Enterro do Senhor sai da Sé." / "On Good Friday, the Procession of the Burial of the Lord leaves the cathedral." `ecce-homo` "A Procissão do Ecce Homo" / "The Ecce Homo Procession": "Na Quinta-feira Santa, a Procissão do Ecce Homo sai da Igreja da Misericórdia. Segundo o programa oficial, vem de 1513." / "On Maundy Thursday, the Ecce Homo procession leaves the Misericórdia church. The official programme dates it to 1513."

**Quiet set `romarias`** (`calendar_id: null`, `lead_days: 0`): `bom-jesus` "O Bom Jesus do Monte" / "Bom Jesus do Monte": "O Bom Jesus do Monte é Património Mundial da UNESCO desde 2019." / "Bom Jesus do Monte has been a UNESCO World Heritage Site since 2019." (`wiki-bom-jesus`). `sameiro` "O Sameiro" / "Sameiro": "A Arquidiocese de Braga marcou a Peregrinação Arquidiocesana ao Sameiro de 2026 para 7 de junho." / "The archdiocese set the 2026 archdiocesan pilgrimage to Sameiro for 7 June." (`diocese-sameiro`).

**Words** (6). The two Natal words never show outside the 2026 window; a later year needs new sentences and sources.

| id | Word | Gloss | `calendar_id`, `window_year` | Sentence (pt) | Sentence (en) | Source |
|---|---|---|---|---|---|---|
| `feira` | a feira | market | null, null | Há feira semanal em Braga às terças-feiras de manhã. | Braga has a weekly market on Tuesday mornings. | `visitbraga-feira` |
| `mercado` | o mercado | market hall | null, null | O Mercado Municipal fecha ao domingo e à segunda-feira. | The municipal market is closed on Sunday and Monday. | `praca-horarios` |
| `pudim` | o pudim | pudding | null, null | O pudim Abade de Priscos é um doce de Braga. | The Abade de Priscos pudding is a sweet from Braga. | `wiki-pudim` |
| `elevador` | o elevador | funicular | null, null | O Elevador do Bom Jesus funciona com um contrapeso de água. | The Bom Jesus funicular works with a water counterweight. | `wiki-elevador` |
| `bolo-rei` | o Bolo-Rei | king cake | `braga-e-natal`, 2026 | O programa de 2026 marcou o Bolo-Rei gigante para 12 de dezembro, na Praça Municipal. | The 2026 programme set the giant king cake for 12 December, in the Praça Municipal. | `natal-braga` |
| `luzes` | as luzes | lights | `braga-e-natal`, 2026 | O programa de 2026 marcou o acender das luzes de Natal para 1 de dezembro. | The 2026 programme set the Christmas lights to come on on 1 December. | `natal-braga` |

**Daily pool** (19 entries; `weekday` Monday = 0). Changes from v1 B.5: `word-feira` has `weekday: 1` (was 2) and says "terça-feira"; `word-elevador` is new.

| id | kind | ref | `calendar_id` | weekday | Line (pt) | Line (en) |
|---|---|---|---|---|---|---|
| `visit-fonte-idolo` | visit | `fonte-idolo` | null | null | Hoje: visita a Fonte do Ídolo. | Today: visit the Fonte do Ídolo. |
| `visit-termas` | visit | `termas-romanas` | null | null | Hoje: visita as termas romanas. | Today: visit the Roman baths. |
| `visit-museu` | visit | `diogo-sousa` | null | null | Hoje: passa pelo Museu D. Diogo de Sousa. | Today: pass by the D. Diogo de Sousa Museum. |
| `visit-porta-nova` | visit | `arco-porta-nova` | null | null | Hoje: passa pelo Arco da Porta Nova. | Today: pass by the Arco da Porta Nova. |
| `visit-republica` | visit | `praca-republica` | null | null | Hoje: vai à Praça da República. | Today: go to the Praça da República. |
| `visit-theatro` | visit | `theatro-circo` | null | null | Hoje: vai ao Theatro Circo. | Today: go to the Theatro Circo. |
| `mission-pasteis` | mission | `pasteis` | null | null | Hoje: ajuda a Dona Rosa. | Today: help Dona Rosa. |
| `mission-guitarra` | mission | `guitarra` | null | null | Hoje: ajuda o Sr. Armando. | Today: help Sr. Armando. |
| `mission-chave` | mission | `chave` | null | null | Hoje: ajuda a Avó Conceição. | Today: help Avó Conceição. |
| `word-feira` | word | `feira` | null | 1 | Hoje é terça-feira: aprende «a feira». | It is Tuesday: learn «a feira». |
| `word-mercado` | word | `mercado` | null | null | Hoje: aprende «o mercado». | Today: learn «o mercado». |
| `word-pudim` | word | `pudim` | null | null | Hoje: aprende «o pudim». | Today: learn «o pudim». |
| `word-elevador` | word | `elevador` | null | null | Hoje: aprende «o elevador». | Today: learn «o elevador». |
| `find-cidade` | find | `bracara/cidade` | null | null | Hoje: encontra «a cidade» perto da Porta Nova. | Today: find «a cidade» near the Porta Nova. |
| `find-fonte` | find | `bracara/fonte` | null | null | Hoje: encontra «a fonte» na Rua do Raio. | Today: find «a fonte» on Rua do Raio. |
| `find-alho-porro` | find | `sao-joao/alho-porro` | `sao-joao` | null | Hoje: encontra «o alho-porro» na Avenida Central. | Today: find «o alho-porro» on the Avenida Central. |
| `find-farnel` | find | `sao-joao/farnel` | `sao-joao` | null | Hoje: encontra «o farnel» no Parque da Ponte. | Today: find «o farnel» in the Parque da Ponte. |
| `word-bolo-rei` | word | `bolo-rei` | `braga-e-natal` | null | Hoje: aprende «o Bolo-Rei». | Today: learn «o Bolo-Rei». |
| `word-luzes` | word | `luzes` | `braga-e-natal` | null | Hoje: aprende «as luzes». | Today: learn «as luzes». |

### 9.4 How each tradition appears

| Tradition | In v2 |
|---|---|
| São João | festive set, 2 cards, quiz, seasonal stamp (2027 needs a dated calendar entry), 2 `find` dailies in the window |
| Braga Romana, Bracara Augusta | festive set, quiz, seasonal stamp (needs a dated 2027 calendar entry) |
| Semana Santa | quiet set, 2 cards; its window and lead day hide tokens |
| Bom Jesus, Sameiro | quiet set, 2 cards; the `elevador` word |
| Feira semanal, Mercado, gastronomy | `word` dailies |
| Braga é Natal | 2 `word` dailies bound to the 2026 window (shipping after it, they wait for 2027 content) |
| Enterro da Gata, Noite Branca | calendar cards only (calendar spec) |

## 10. Language hooks (reuse learn-v1)

### 10.1 Rules

- One line schema, one gate (`learnAllowed`), one voice rule (`pickVoice(vs, 'pt-PT')`, exact only), one grammar gate (`npm run check:pt` reads `data/festas.json`; word lines in the frame `Isto é <pt>.`).
- Cards show pt first, then the gloss and the sentence in en or ru; in a pt UI the gloss is en.
- `ru` lines: the builder drafts them; `check-festas` requires none; the owner reads them before G2 (D17).

### 10.2 New `ui.js` rows (ru key → pt-PT, en)

| ru | pt-PT | en |
|---|---|---|
| Взять | Apanhar | Pick up |
| Отметить | Carimbar | Stamp |
| Ответить | Responder | Answer |
| Кадернета | Caderneta | Stamp book |
| Праздники / Традиции / Миссии / Азулежу / Слова / Эта неделя | Festas / Tradições / Missões / Azulejo / Palavras / Esta semana | Festivals / Traditions / Missions / Azulejo / Words / This week |
| Дней на этой неделе: {n} | Dias esta semana: {n} | Days this week: {n} |
| Рекорд: {n} / Найдено: {n} / Золото: {n} | Recorde: {n} / Encontrados: {n} / Ouro: {n} | Best: {n} / Found: {n} / Gold: {n} |
| Задание выполнено | Tarefa feita | Task done |
| Задание дня / Находки | Tarefa do dia / Achados | Daily task / Finds |
| Штамп {year} | Carimbo de {year} | {year} stamp |
| Золотой штамп / Штамп | Carimbo de ouro / Carimbo | Gold stamp / Stamp |
| Пока нет. Попробуйте другой ответ. | Ainda não. Tenta outra resposta. | Not yet. Try another answer. |
| Текст ещё не проверен носителем языка (reused: calendar phase 3 adds it, `calendar.md:364`) | Texto ainda não revisto por um falante nativo | Text not yet reviewed by a native speaker |
| Источник / Послушать | Fonte / Ouvir | Source / Listen |

Each ru cell is the literal key, and the ru UI shows it as is (`i18n.js:16`); every other key above is new to `ui.js` (checked 2026-11-30). The routes section reuses `'Маршруты'` → "Percursos" (`src/locales/ui.js:129`). The footer and Ouvir texts equal learn-v1's `not_reviewed` and `listen` strings (`docs/specs/learn-v1.md`). The count lines avoid plural forms. Action labels have 8 characters or fewer in every language: Взять 5, Отметить 8; Apanhar 7, Carimbar 8; Pick up 7, Stamp 5 (`Штамп` stays the noun).

## 11. Rollout, analytics, tests

### 11.1 Flags and gates

- `?festas=1` with `hud != null`. Without the flag: no fetch of `festas.json` or `quest.json` from the Caderneta, no chunk, no event (M7).
- Gate per `learnAllowed`: public visitors see festas only after `review.status` is `reviewed`; before that, local hosts, dev builds and `&unreviewed=1`, always with the mark.
- G2: `festas_default: true` in `cities/braga.json` after the reviewer signs and the owner tries it on a phone.

### 11.2 Analytics (`emit`, seven keys)

| name | route | stop | attempt | type |
|---|---|---|---|---|
| `festa_find` | set id | find id | null | `'find'` or `'stamp'` |
| `festa_set_done` | set id | null | quiz tries | `'gold'` or `'plain'` |
| `daily_done` | daily id | null | null | daily kind |

The other two keys, `city` and `lang`, are set on every event. On `festa_find`, `stop` holds a find id, not a landmark id; `events.js` documents the wider meaning.

### 11.3 Tests

**Unit (`scripts/festas.test.mjs`, `npm test`).** Each case enters in the phase of the function it tests (6.3, 6.4).
- `festasErrors`: the real file and the real calendar with `today` = the latest `read_on` in the file give no error and no warning; broken fixtures fail, at least these (a P source, a find 59 m from a religious landmark, 11 m from a person, 29 m from another find, `cidade` 61 m from `ctx.start`, a word without a daily, `weekday: 7`, an unknown mission ref).
- Rule 10, a calendar with `semana-santa` 2026 only: `today` 2026-11-30 gives nothing; 2026-12-01 one warning (2027); 2027-01-15 one warning (2027); 2027-02-01 one error. No `festasWarnings` case reads the system clock.
- `readFestasSave`: bad JSON and `v: 2` give `bad === raw`; a good save gives `bad === null`; field cleaning.
- `windowsAt` (fixture entries `sao-joao` 2026, `semana-santa` 2026 and 2027, `braga-e-natal` 2026): 20260620 opens `sao-joao` with `quiet` false; without the `semana-santa` 2026 entry, 20260620 is quiet while `open` still holds `sao-joao`; 20270320 is quiet by the lead day; 20270321 quiet; null and `[]` quiet; 20280601 quiet (no `semana-santa` 2028 entry); on 20270105 `open.get('braga-e-natal').year` is 2026.
- `pickUp` (`win` literals, e.g. `{ quiet: false, open: new Map([['sao-joao', { year: 2026 }]]) }`, not built by `windowsAt`): new find; repeat keeps the date; in window adds the year once; a pickup at an unfound stamp point gives `found` and `stamped` true; quiet returns all false; `complete` on the fifth.
- `festas-store.js` (plain node, a stub `globalThis.localStorage` and `fetch`): `update` returns `fn`'s result and a later `read` sees the change; blocked storage keeps one memory copy; `loadFestasDoc` with host `example.com`, `dev: false`, a `not-reviewed` doc and no `unreviewed` param gives `{ doc: null, mark: false }`; with `unreviewed=1` it gives `mark: true`.
- `points`, `beamTarget`: two sets, one stamp point nearer than a token wins; nothing beyond 400 m; tie by doc order.
- `stampQuiz`: gold, wrong then plain, repeat token null, after stamp null. `quizOrder`: same `ymd`, same order; three days in a row put the answer at three places.
- `dailyFor`: Tuesday 20261013 gives `word-feira`; stored `today` is reused after its ref is found; `find` skipped when quiet; `mission` skipped when `play` false; seasonal done once per window; a `window_year` 2026 word skipped in a 2027 window; same input, same output; the save is unchanged.
- `markDaily`: true once, then false; writes `daily[id]`, `today.done` and `days`; `days` stays unique and keeps the last 14.
- `weekDays`: Sunday and next Monday split the weeks.
- `cadernetaModel`: no doc gives `null` doc fields; mission and route counts equal the saves; points never summed; Palavras lists found-find words and done word dailies; `week` is null. Phase 4 adds: a stale `today` gives `week.today` null.
- `spacingErrors`: a person at 7.9 m fails, 8 m passes; a scooter at 5.9 m fails, 6 m passes.
- `hud-core.test.mjs`: `pickObjective` order `mission`, `daily`, `set`.

Out of test scope, checked in review: the held feedback line (said once `openId` is null), the 20 m close, and no motion under reduced motion (`newCtx` pins `no-preference`, `check-hud.mjs:213`).

**Browser:** the check-hud states of 6.9; `check-walk --budget only --query 'hud=2&festas=1&unreviewed=1'`; `check-walk --budget only` without flags (G6).

**Commands per phase** (from `~/Dev/braga-3d`; preview in the background, readiness by the `wait-for` skill or a Monitor until-loop, no `sleep`):

```sh
npm test && npm run verify
npm run check:pt                       # needs the local LanguageTool (learn-v1 8)
npm run build && npx vite preview --port 5471        # background
PLAYWRIGHT_CORE=<path> node scripts/check-hud.mjs --states <phase states>
PLAYWRIGHT_CORE=<path> node scripts/check-walk.mjs --budget only --query 'hud=2&festas=1&unreviewed=1'
```

### 11.4 Bundle budget

Gzip from the `vite build` report: `festas` chunk ≤ 12 kB, `caderneta` chunk ≤ 6 kB, each counted with the shared chunk Vite splits off for `festas-store.js` and `festas-core.js`; the main entry grows ≤ 1 kB. `data/festas.json` ≤ 25 kB raw.

## 12. Phases (one agent and one commit each; `npm run verify` passes after each)

| Phase | Starts after | Work | Gate |
|---|---|---|---|
| 0 | braga-060, learn v1 and calendar `passing` (1.2) | `street-missions-data.js`, `check-social` path, `beam.js`, `game-vfx` `scale` and `visible`; no behaviour change | `npm test`; verify; `npm run check:social`; check-hud `talk,mission,ride,game` as before; `check-walk --budget only` |
| 1 | phase 0 | `festas-core.js` (`festasErrors`, `readFestasSave`, `windowsAt`), `data/festas.json` from section 9, `semana-santa` calendar rows (7), `check-festas.mjs`, verify step, `check-pt` input, unit tests | `npm test`; `npm run check:festas -- --strict` exit 0; `npm run check:pt` exit 0; verify's `calendar` step (`check-calendar.mjs`, `calendar.md:106`) still passes |
| 2 | phase 1 | `festas-store.js`; `stampQuiz`, `cadernetaModel` (`week: null`); `caderneta.js` and css with the quiz; menu item, tools button, mark, `FESTAS` and the Caderneta lines of 6.8, strings, `festa_set_done` | `npm test`; check-hud `festas-off,caderneta,map-caderneta` at 4 sizes × 3 languages; bundle sizes |
| 3 | phase 2 | `festas.js`: tokens, beam, burst, pick, stamp, `festa-card` with Responder, `set` objective, events, `KINDS`, `SHEET_MODES`, icons; `points`, `beamTarget`, `pickUp`, `spacingErrors`; check-walk token wait | `npm test`; check-hud `festas-find,festas-quiz,festas-stamp,festas-quiet` and the phase 2 states; both budget runs; bundle sizes |
| 4 | phase 3 | `dailyFor`, `markDaily`, `weekDays`; Tarefa do dia, the `daily` objective, Esta semana and `week`, `daily_done` | `npm test`; check-hud `festas-daily` and all earlier states |
| G2 | phase 4 | owner phone test; reviewer signs `review`; `festas_default` | M1–M8; the festas feature `passing` |

Each phase uses only code from its own and earlier phases. Every festas phase gate from phase 1 on also runs `npm run check:festas -- --strict` (4.2.10); verify runs it without `--strict`. Section 7 gives the full file list per phase. A phase 3 failure of an `at` point goes back to the data (9.3).

## 13. Alternatives considered

v1 settled the content store, the quiz renderer and the habit form (`play-mobile-v1.md:630`); this table lists only the v2 rounds.

| Row | Option | Chosen? | Why |
|---|---|---|---|
| A | Pickup on E below Talk, with no spacing | no | Talk wins near the walk start (`design_critic-4-13`) |
| B | Pickup on G with its own priority and 12 m spacing | **yes** | no shared spot; a desktop key; touch shows one clear action |
| C | Seasonal stamp only when the set is completed in the window | no | a set finished last year has nothing to do |
| D | Stamp at any find point in the window | **yes** | every year gives one reason to walk to a known place |
| E | Budget by a delta of two probes | no | 3 calls sit inside the noise |
| F | Exact count from the scene objects, plus the absolute budget | **yes** | deterministic; the absolute run still catches side effects |
| G | Daily task by a hash each time | no | finding the ref would change the task mid-day |
| H | Store `today` in the save | **yes** | one stable task per day |
| I | Caderneta imports `street-missions.js` | no | loads the missions chunk in map mode |
| J | Mission data in a pure module | **yes** | also lets `check-festas` check spacing in node |
| K | Fixed test clock by `?now=` | no | festas read the wall clock (6.6), so `?now=` cannot pin them |
| L | `page.clock.setFixedTime` | **yes** | proven in `frame-budget.mjs:160` |
| M | Festas on the scene clock `life.live.now()` | no | a calendar visit (`visitAt`) moves it for the whole walk |
| N | Rule 4.2.10 as a verify error a year ahead | no | verify goes red on 1 January for unrelated work |
| O | Warn in verify; fail the festas phase gates (`--strict`) and verify from 1 February | **yes** | a festas phase adds the rows; nobody else is blocked |
| P | Patch `guide.js` or `hud.js` to share G | no | round 2 cut; no key under `?guide=1` is enough |
| Q | A `.hud-mark` pill in `tr` | no | `tr` (104 × 48 px on phone-p) holds the menu button, and v1 keeps the rest for the learn pill; while `mark`, `tc` and the action name show only `ui.js` strings, so every unreviewed text sits above a footer (3.8) |
| R | Toasts for stamp and daily while a sheet is open | no | an open sheet hides `bc` on phone-p; the card note shows at every size |

## 14. Risks, mitigations, rollback

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Calendar not built, so fail-closed hides every token | high now | high | festas phase 0 waits for the calendar feature (1.2) |
| A calendar visit moves the scene clock to the event day | certain | high | festas read the wall clock (6.6); `festas-daily` makes a visit and checks the save |
| No dated quiet entry for a year (Semana Santa 2028) | certain, each year | high | that year is quiet (3.5); phase 1 adds rows through the next year; rule 4.2.10 warns from 1 December, fails every festas phase gate, and fails verify from 1 February. Residual: if nobody runs verify, the deployed walk stays quiet with no signal; a many-year row list (7) delays that |
| No pt-PT reviewer | medium | high | the gate keeps text off the public site; D6 |
| Anyone can open unreviewed text with `&unreviewed=1` on the public site | medium | low | the footer always shows; `noindex` on `festas.json`; only V facts enter the file |
| LanguageTool not installed on the build machine | medium | medium | `check:pt` is outside verify (learn-v1 8); the phase 1 gate names it |
| A placed person or scooter moves next to a find | low | medium | run-time `spacingErrors` in `festas-find` |
| Content goes stale (Natal 2026, programmes) | high | medium | `window_year`; only dated V facts in cards; calendar freshness rule warns |
| The 2027 `sao-joao` and `braga-romana` calendar entries stay `to-verify` | high | low | no stamp point; tokens and words still work |
| Conflicts with learn or the guide on keys and the mark | low | low | G is free in walk keys (WASD, V, Shift, E, F, T, L); under the parked `?guide=1` guide, festas set no key and G goes to the guide only (6.7); learn-v1 keeps its own `.learn-badge`; festas mount no pill (3.8) |
| Coverage limits of v1 assertion 5 with a `peek` card | medium | medium | `festa-card` uses `peek` like the place sheet; check-hud runs assertion 5 |

**Rollback:** drop `?festas=1` (or `festas_default`); each phase is one revertable commit; `braga-festas-v1` is a separate key and no other save is written.

## 15. Testable success measures

| # | Measure |
|---|---|
| M1 | Every section 8 row whose Test column is not "review" names a test there, and that test passes. |
| M2 | The eight states of 6.9 pass at 4 sizes × 3 languages with v1 assertions 1–11. |
| M3 | `festas.state.draw` ≤ 3 calls and ≤ 5 000 triangles in `festas-find`. |
| M4 | Both budget runs pass with no limit raised. |
| M5 | `check-festas` passes: every card, find, word and quiz cites a V source. |
| M6 | `npm run check:pt` exits 0 with `data/festas.json` as an input. |
| M7 | `festas-off` passes: no `festas.json` request and no festa event without the flag. |
| M8 | In `festas-quiet` no token draws and no festa action shows. |

## 16. Open owner decisions

Defaults are taken unless the owner says otherwise.

Numbers follow v1 B.7, so the list has gaps; "decision N" in this spec means **D N**.

- **D5. "felizes"** read as "festas" (and "feiras"). Default: yes.
- **D6. pt-PT reviewer.** Festas cannot go public without one.
- **D7. Streak form.** Default: a weekly day count with no loss message.
- **D8. Religious events.** Default: cards only, also for the religious parts of São João.
- **D11. Calendar entries.** Add Enterro da Gata, the Sameiro pilgrimage (first Sunday of June is press only; a yearly dated entry works) and the weekly fair through the calendar spec? Default: yes, as dated yearly entries.
- **D12. v2 sets.** Default: São João and Bracara Augusta; Natal stays as two words.
- **D14. Phrase-book link.** Default: out of v2.
- **D17. ru text.** Default: the builder drafts ru; the owner reads it before G2.
- **D18. Natal words after 2026.** Default: they wait for a 2027 programme and new sentences.
- **D19. Quiz place** (new, Rev. 2). Default: the quiz lives only in the Caderneta; the fifth find card links to it.

## 17. Noticed, not touched

- v1 B.5 has `word-feira` `weekday: 2` (Wednesday under `lisbonClock`) and the `rusga` slip "Hoje, o Cortejo…" ("today"). Both are fixed in 9.3, not in v1.
- `calendar.md` section 5 gives no `lead_days`; the Trasladação falls outside the Semana Santa window in every year.
- `src/learn-core.js` and `src/speech.js` are untracked in the main checkout; a `git clean` would delete them.
- cm-braga.pt refuses automated reads (redirect loop), so official Noite Branca and agenda dates need a check by hand.

## 18. Change log

- **Rev. 5.1 (2026-11-30)**, round 5, accepted at the cap (`docs/egm-review/play-mobile-v2-round5-resolution.md`): a `festa-card` closes when a `mission-*` action is picked; while `mark`, the HUD outside sheets shows only `ui.js` strings; `tr` is 104 × 48 on phone-p; `quizOrder` and reordered quiz options with `data-token`; set titles in 9.3; a new `createGameProgress` on each Caderneta open; calendar phase 3 listed in 1.2; burst in the `festas` group as `festas-burst`; Nits.
- **Rev. 5 (2026-11-30)**, round 4 (`docs/egm-review/play-mobile-v2-round4-resolution.md`): rule 4.2.10 warns in verify and fails only the festas phase gates (`--strict`) and verify from 1 February; `--today`; phase 1 adds `semana-santa` calendar rows; burst `scale` applies once to every length and speed, inputs in metres; stamp and daily feedback go to the card note, never a hidden toast; the `.hud-mark` pill is cut, the footer is the mark; the key check reads `hud.state.action` and the key chip; `windowsAt` fixture has `semana-santa` 2026; Nits.
- **Rev. 4 (2026-11-30)**, round 3 (`docs/egm-review/play-mobile-v2-round3-resolution.md`): festas read the wall clock, never the calendar visit clock; a quiet id with no dated entry for the year is quiet, and rule 4.2.10 blocks verify; `cascatas` cites the official results page; festas phase 0 waits for the learn and calendar features; no festas key under `?guide=1`; anchors on `c28ab7b`; Nits.
- **Rev. 3 (2026-11-30)**, round 2 (`docs/egm-review/play-mobile-v2-round2-resolution.md`): Esta semana and `week` moved to phase 4; one check-hud context per festas state; `guide.js` change cut (the parked guide keeps G); festas idle outside walk mode; Azulejo shows found and best, no total; `farnel` sentence follows the recorded quote; `festas-store.js` node-importable with injected `url`, `dev`, `host`; mark, footer and gate tests; check-walk token wait; ru action key `Отметить`; Caderneta shapes and row templates; `missionIds`; `lt-exceptions.json`.
- **Rev. 2 (2026-11-30)**, round 1 (`docs/egm-review/play-mobile-v2-round1-resolution.md`): phases reordered so each uses only earlier code; `festas-store.js` owns the doc and the save; the quiz moved into the Caderneta (D19); windows keyed by calendar id; section 9 holds every content row, the 15 sources and the 10 `at` points; run-time spacing 8 m and 6 m; burst `scale`; exact `main.js` wiring; unique ru keys; `save.words` cut; states `festas-off` and the check-hud fixes.
- **Rev. 1 (2026-11-30)**: first draft from v1 Part B.
