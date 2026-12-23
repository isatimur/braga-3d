# Spec: Play mobile v3 — Bichos, Palavras, Mochila, Cidade em festa (`?play3=1`)

Owner request (2026-11-30, in short): pets to stroke for "carinho"; every object teaches its Portuguese word; a backpack (mochila) with slots; the famous places of Braga highlighted; the city dressed by the real date (Braga é Natal, São João, Semana Santa); the São João martelinho, which raises "sorte". The owner said "don't ask": this spec takes defaults and lists them (Decisions).

Status: **Rev. 5.1 — accepted at the EGM cap (5 rounds)**, 2026-11-30. Main at `86efe4d`. This spec changes no source file; the build of Phases 0–1 runs on its own branch (Review status). Read-only inputs: [`play-mobile-v1.md`](play-mobile-v1.md) Rev. 5.1, [`play-mobile-v2.md`](play-mobile-v2.md) Rev. 5.1, [`hud-one-v1.md`](hud-one-v1.md) Rev. 5.1, [`learn-v1.md`](learn-v1.md), the code on `main`. Two more documents are local only: `calendar.md` and `walk-budget.md` sit in the main checkout (`~/Dev/braga-3d/docs/specs/`) and are not in git (`.gitignore` holds `docs/`; only files added with `git add -f` are tracked), so a worktree does not have them. **This spec needs nothing from them.** It takes the calendar rows from `data/calendar.json` and the budget limits from `perf/budgets.json`. `main.js` cites `calendar.md` (section 4.3, "Go there"), and `perf/budgets.json` cites `walk-budget.md` (section 6, the rule for raising a limit; v3 raises none).

Base: v1 gave the HUD shell, v2 gave festas (Caderneta, Achados, Tarefa do dia), hud-one-v1 gives one HUD for every feature. v3 adds play on top. It does not copy festas, learn or the calendar; it extends them.

Ids from other specs carry their spec name: "hud-one G7", "v2 §3.10". The ids G1–G9 in this spec are goals only. The two rollout gates are **ship-look** and **ship-text** (Rollout). "Gate" also names three other things: the phase gates (Detailed Implementation), the budget gates 1–3 (Budgets › Gates) and the check-hud "gate states". The word always comes with its qualifier.

## Change log

| Rev. | Date | Change |
|---|---|---|
| 1 | 2026-11-30 | First draft. |
| 2 | 2026-11-30 | EGM round 1: 3 Blockers, 57 Majors, 57 Nits resolved. Phases 0 and 1 made buildable (concrete points, site positions, the `when` grammar, the scene clock, the budget probe at the festival sites at night). Scope cut: the dog follow, the cascata and the Parque da Ponte site, the turning wheel, received taps as sorte, 34 unreachable words (3 colour words added), the 60 m pet rule. Changed defaults D1, D2, D5, D8, D12, D15, D17, D19, D21, D22, D24, D25; new defaults D26–D36. |
| 3 | 2026-11-30 | EGM round 2: 1 Blocker, 24 Majors, 25 Nits. Budget gates use absolute limits only (no baseline formula, no five-run baseline); one reference run with the same flags explains a failure. Solid props go into the walk collider (`walk.addBlocker`), not `shove()`. Per-prop ground height. `addDays` for date arithmetic; `peak` tests the real scene stamp. A prop that fails placement after 30 m is dropped and logged. `when` filters `sitesNear`; no empty merge. Flag-off and build-time gates made structural. New check-hud runner `runPlay3`. Phases 0–1 carry an audit checklist (now Appendix A). |
| 4 | 2026-11-30 | EGM round 3: 0 Blockers, 13 Majors, 23 Nits. Phase 0 poses are provisional; Phase 1 re-derives them after placement and updates `perf/budgets.json` `walk.sites`. `addBlocker` steps a walker out to extent + 2 m and grows by `RIDE_BODY`. One frame-conversion block (`propAt`, Kit `ry`, blocker). `sitesNear` has a full algorithm. A dropped tree or rink fails Phase 1. Budget runs wait for the scene (`--expect-play3`). Gate pairs list `--date` and `--time` with the scene hour. `dressingErrors` moves to `dressing-check.js`. The `manjerico` has one path (7 taps). CUJ 11 uses the Natal row. Dependencies list Phase 1. Every rejected Decision option has a reason. |
| 5 | 2026-11-30 | EGM round 4: 0 Blockers, 22 Majors, 22 Nits. **Phases 0–1 are the contract; Phases 2–11 are a plan.** Each of Phases 2–11 gets its own short spec and its own EGM review before it is built (Detailed Implementation › Per-phase review rule), and the round 4 findings on those phases are inputs to those reviews. Phases 0–1: the audit checklist and the Rev. 4 and Rev. 5 deltas are now in this file (Appendices A and B); `walk.addBlocker` has its own subsection; `PLAY3_CLOCK` is listed; the Phase 1 kit builders have dimensions, colour ids and bulb layouts; the 9 000 B chunk has a drop order; a hero prop that cannot be placed is waived for that site (Natal does not fail); build order, dispose and culling rules; a gate on the gap between prop base and ground at all five sites; the Rua do Souto source claim is narrowed. `pets` and `sorte` imply `dress`; `play3-fx.js` moves to Phase 4; the Depends-on table names the hud-one and learn APIs; Risks have severity and likelihood; D3, D5, D7, D15, D16, D17, D22, D25 have reasons. |
| 5.1 | 2026-11-30 | EGM round 5 (the cap): 0 Blockers, 7 Majors, 26 Nits; accepted at the cap after this fix. The per-phase review rule says which sections bind each of Phases 2–11, that deferred findings are inputs, and how a phase review ends at its cap ("Rev. X.1"). Phase 11, G1, CUJ 10, `play3-all` and `--strict` are conditional on Phase 10 (Open question 3). The blocker-survival test forces a real street rebuild (`walk.rebuildStreet`, test hook). Phase 0 names its pose tool (`check-walk.mjs --pose-search`) and the yaw convention. Hammer carriers are only drawn, moving walkers; the rest is per slot and generation. The `hours_basis` rule is a notice that `--strict` does not fail on. Details: Appendix B, "Rev. 5 → 5.1". |

## Review status

**Rev. 5.1 — accepted at the EGM cap (5 rounds).** EGM rounds 1 to 5 are done (`docs/egm-review/play-mobile-v3-round1.md` … `-round5.md`; rounds 1 to 5 each have a `-resolution.md` beside them; the files are tracked with `git add -f`). The cap is reached, so the owner's default applies: accept after the round 5 fix. No Blocker is open. Round 5 raised 7 Majors; all 7 are fixed in Rev. 5.1 (Appendix B, "Rev. 5 → 5.1"). **This file does not depend on those files.** The Phase 0–1 checklist and the changes by revision are in Appendices A and B.

**Build state.** Phases 0–1 are in progress as feature `braga-070` on `feat/play3-dress` (that branch holds the build; this branch, `spec/play-v3`, holds only the spec and has no `braga-070` row). Nothing of Phases 2–11 is built. The Phase 0–1 text below is the contract for that build; a builder runs Appendix A once against Rev. 5.1 and applies the Rev. 5 → 5.1 delta of Appendix B. Phases 2–11 are not a build contract until each has its own reviewed section (Detailed Implementation › Per-phase review rule).

**Open at acceptance (listed, not fixed).** These Nits are open. None blocks Phases 0–1.

- Phase 0–1 Nits left open: structural-5-11 (very large cells: R13, Placement step 4, `dress-natal` steps 1 and 5 are not split); structural-5-10 in part (a table and a paragraph at column 0 inside a list, a colon before prose, and the chunk byte budget under Phase 1 kit builders instead of Budgets are not moved); the minor naming items of round 5 (the heading "Goals and Non-Goals", the heading "CUJ, phase and gate state", bold lines in Appendix A, `learn=1` in Phase 1 against D1 "on `/play`") are kept.
- Nits and deferred findings that belong to Phases 2–11 are inputs to those reviews. The per-phase table in Detailed Implementation › Per-phase review rule holds them: design_critic-5-4, implementation_readiness-5-11 and codebase_details-5-2 (Phase 5); structural-5-9 (Phases 3, 7, 9); design_critic-5-7 (Phase 9); codebase_details-5-6 and structural-5-5 (Phase 8); structural-5-7, -5-8 and -5-11 (all). Rounds 1 to 3 deferred nothing; round 4 deferred the items that table lists.
- Settled in round 5 without a change, by an earlier scope decision: design_critic-5-1 (the 60 m rule was cut in round 1) and design_critic-5-2 (a reference run over a limit fails the gate by design, round 2).
- Round 5 Nits fixed in Rev. 5.1: structural-5-4, -5-5, -5-6, -5-8; design_critic-5-6, -5-8 (as an owner check at ship-look), -5-9, -5-10, -5-11 (R13 marked pending confirmation; the V and P rule is stated); implementation_readiness-5-3 to -5-9; codebase_details-5-3, -5-4, -5-5, -5-9; structural-5-10 in part (the two `osm` id forms). The round 5 resolution is `play-mobile-v3-round5-resolution.md`.

## Overview

v3 has five parts. Each part has a short name, used in the flag and in this text.

| Part | Name | What the player gets |
|---|---|---|
| Seasonal dressing | `dress` | The city wears the festival of the day: the Christmas tree and market, the São João lights, stalls, rusgas and gigantones, the Semana Santa processions. |
| Backpack | `mochila` | One sheet with slots: books, souvenirs, festa finds, stamps, pet friends, postcards of famous places, words, badges. |
| Words | `words` | Look (key L) works on many more objects: churches, crosses, street types, shops, food, pets, festival things. |
| Pets | `pets` | Cats and dogs live at fixed places. The player strokes them (Carinho), learns their names and becomes their friend. |
| Martelinho | `sorte` | In the São João window the player wishes luck with a toy hammer, and passers-by do the same. Sorte goes up when the player gives a tap. |

Everything is behind `?play3=1`. With the flag off, nothing changes: no fetch, no chunk, no draw call.

One finding changes the plan order. Braga é Natal 2026 runs from 1 December 2026 to 10 January 2027 (`data/calendar.json`, verified). That window opens the day after this spec. The `dress` part shows no text at all (no toast, no card, no label; D34), so it can ship at ship-look without the pt-PT reviewer. It comes first (Phases 0 and 1), and Phases 0 and 1 need no hud-one or festas phase.

## Problem Statement

1. The walk has people, missions and tokens, but no small, warm moments. Nothing in the street reacts to the player except eight mission people.
2. Look (learn-v1) knows 22 words. They cover shops, six kinds of street furniture (bench, tall lamp, lantern, umbrella, table, tree), terraces and two landmarks (`data/learn.json` `bind`). The player stands in front of a wayside cross, a fountain or a cat, and Look has no word.
3. Progress is a list of rows (the Caderneta). There are no things to own. A festa find is a medal, not a leek or a hammer.
4. The 30 landmarks are in the scene, but the walk does not point at them, and some famous places are not landmarks at all.
5. The calendar knows the festivals, and the crowd grows on São João night (`calendarCrowdAt`). The city itself looks the same on 23 June and on 13 May.
6. The best-known São João custom, the martelinho, is only a word on a card.

Cost of doing nothing: the game teaches dates and words, but the player cannot feel a festa or meet anything alive.

## Goals and Non-Goals

### Goals

| # | Goal | Measure |
|---|---|---|
| G1 | The city looks like the festival of the day, from data, with sources. | Gate states `dress-natal`, `dress-sao-joao`, and `dress-semana-santa` **only if Phase 10 runs (Open question 3)**: the expected sites and cortejos draw on the pinned dates and draw nothing on 2026-05-13. Without the owner's yes, G1 is met by the first two states and `semana-santa` is out of the data. |
| G2 | The player can stroke a pet in one tap on a phone and gets a clear, kind answer. | Gate state `pet-stroke` at four sizes, three languages. |
| G3 | Look has a word for 95 more glossary entries in 7 categories, every one reachable (`o pilarete` on desktop only, since `lite` draws no bollards; `check-learn` exempts that one bind from the phone run), and each new word reaches the phrase book. | `learn.summary().total === 117`; `check-learn` proves a source for every bind (Words by category); gate state `look-words`. |
| G4 | One backpack shows every collection. It stores only what no other module stores. | `mochilaModel` unit tests; gate state `mochila` asserts that the festas, learn, missions, quest and game saves are byte-equal before and after. |
| G5 | Every landmark of `data/landmarks.json` has a postcard, and the gaps are listed. | Gate state `postal`; the gap table in Content. |
| G6 | The martelinho is friendly and by consent. | Gate states `sorte-tap`, `sorte-off`; the word rules of Decisions D17. |
| G7 | Budgets hold: the absolute limits of `perf/budgets.json` (desktop ≤ 329 calls and ≤ 3.36 M triangles, phone ≤ 191 calls and ≤ 1.59 M triangles, p95), on a normal day and inside each festival window, at the walk start and at the festival sites, at night. No baseline raises a limit. | Budgets section: gate 1 (exact per part), gate 2 (walk start, five dates), gate 3 (three festival sites, six date-and-hour triples), all with the absolute limits. |
| G8 | No fact without a read source; no invented date. | `check:play3`; every claim prop and card names a `sources` row with status V. |
| G9 | With `play3` off nothing changes. | Gate state `play3-off`. |

### Non-Goals

- Money, shops, purchases, trading, streaks, countdowns, notifications. Leaderboards came later, by the owner's request (`docs/specs/scores-v1.md`). Scores of different modes are never added together (v2 rule).
- Tokens, points, bursts or sound for religious events (v2 §3.10). Semana Santa gets no souvenir, no badge, no martelinho, no pet hearts near a procession.
- New landmark models. The gap list (Content) names what is missing; each model is its own feature.
- Rigged or generated 3D models. All new geometry is built in code (Decisions D20).
- Changing the crowd's leashed dogs (`people.js`, `ND`). They stay scenery (D23).
- A pet that follows the walker (D33), a cascata or any image of São João Baptista (D22), a turning big wheel (D28), the São João site at the Parque da Ponte (its only source is a Wikipedia page with a "no sources" tag).
- Dressing for Braga Romana, Noite Branca, Enterro da Gata. Later.
- A claim that a pet lives where it stands. The 20 residents are invented characters at real places; G8 covers facts, not characters. No card says that a pet is real or that it lives there.
- The Parada de Natal, the Cortejo Sanjoanino (Rei David, Carro das Ervas, Auto do Carro dos Pastores) and the Cortejo Histórico as 3D parades. They stay reading cards; no route was read.
- Recorded music, a choir, a funeral march (D16).
- An avatar costume for the walker (D22).
- A phone-landscape budget probe (hud-one D13).
- play3 in Guimarães or Porto. The engine files sync to the forks, but each part mounts only when its data file exists.
- Making `hud=2`, `festas` or `play3` a default. The gates ship-look and ship-text decide (Rollout).

## Decisions (defaults)

The owner can change any default before the build. The default is in bold.

| # | Question | Options |
|---|---|---|
| D1 | The flag | **`?play3=1` turns on every part. `?play3=dress,pets` turns on a list of parts; an unknown name is dropped with one `console.warn`; `play3=0` is off. A list with any part other than `dress` implies `hud=2`, `festas=1` and, on `/play`, `learn=1`. `dress` alone implies nothing. `pets` and `sorte` also imply `dress`, because the quiet rule of D25 reads the dressing data.** / one flag per part (five flags to type, and a part without its HUD flags shows nothing) / no implication (the same silent failure) |
| D2 | Keys | **C stroke (Carinho), H martelinho (hammer), B backpack (bag). The game mode also reads C and H (`game.js:944` for C, `game.js:936` for H). The game sets no HUD action, and the HUD key handler runs only in walk mode (`hud.js`, the keydown handler; an action may still render in game mode, `hud.js` action render), so a HUD key never fires in the game and the key rule of hud-one is per mode; the `hud-core.test.mjs` fixture lists walk-mode keys only (`NON_HUD`: V, M, W, A, S, D).** / Q for the martelinho (next to WASD: a missed key taps instead of walking) / reuse E for stroke (breaks "one letter, one owner") |
| D3 | Stroke label | **"Carinho" (the owner's word, 7 letters).** / "Festinha" (pt-PT says "fazer festas a um cão", but "Festas" is the name of the festas feature in this game, so the label would clash with it; the pt-PT reviewer may still swap it at ship-text) |
| D4 | Where pets come from | **20 residents with a name and a fixed home, from `data/pets.json`.** / procedural pets at benches and terraces (no fixed place, so no name to befriend) / make the crowd's leashed dogs strokable (Alternatives) |
| D5 | Carinho rule | **One point per pet per Lisbon day (wall clock). Friendship level 1, 2, 3 when `d` (distinct days with a point) reaches 1, 3, 7. Nothing is ever lost.** / a point per stroke (invites grinding: one cat, a hundred taps) / streaks (a missed day would cost the player something; Non-Goals: no streaks) |
| D6 | Backpack and Caderneta | **The Mochila is a new sheet and the hub. The Caderneta stays as it is and is the first item in the Mochila.** / merge both into one sheet (rewrites a shipped, tested quiz sheet) / replace the Caderneta (Alternatives) |
| D7 | Saves | **One new save, `braga-mochila-v1`, owned by `src/mochila-store.js`. It holds souvenirs, pets, places and sorte. Every other section is a read-only view.** / one save per part (four more keys to clean, four more bad-copy paths, and the Mochila model would read saves that no one module owns) |
| D8 | Where new words live | **In `data/learn.json` `glossary`, with a `cat` field on all 117 entries and new `bind` kinds. Keys stay `g:<id>` in `braga-learn-v1`. No new entry may have the `pt` line of a festas find or word (`normPt` equal): those words stay festas words, so no stored `w:`/`f:` key loses its box (D36).** / a new words file and a new save (a second phrase book) |
| D9 | How souvenirs are earned | **By doing: an in-season Look at a festival prop, a first martelinho, a mission pass. Many are views of other saves.** / coins and a shop (Non-Goals: no money, no shop) |
| D10 | Famous places | **A postcard per landmark, given at 40 m. Gaps become `sights` (a point, a name, a source) with no model.** / wait for models (each model is its own feature, and a gap stays silent until then) |
| D11 | The Christmas tree | **Praça da República. natal.braga.pt says "a árvore de Natal está na Praça da República". The market, the Casa do Pai Natal, the carousel and the wheel are on the Avenida Central.** / the tree on the Avenida Central, as the request says (not what the 2026 programme says) |
| D12 | Which clock | **The look follows the scene clock: the date of `life.live.now()` (wall time, `?now=` or a visit) and the hour the scene shows (the live hour in live mode, else the preset hour of `PRESET_HOUR`, `traffic-model.js`). It is the clock the crowd already uses (`streetscape.js`, `crowdAt(clk.ymd, clk.hour)`), so the lights, the cortejos and the crowd always agree, and a night preset shows the night dressing. Every save follows the wall clock (`new Date()`), as festas do.** / `life.live.now()` for date and hour (rev. 1: the lights and the sky disagree when the preset differs from the clock) / wall clock for both (a visit shows no dressing) |
| D13 | Dressing in map mode | **Walk mode first. Map mode in the last phase, by the street-furniture rule (near the camera focus).** / both from Phase 1 (a camera-focus rule and a map-mode budget in the first build) / walk only (the map shows a plain city on a festival day) |
| D14 | "Marchas" | **Braga's programme has cortejos, not marchas (the brochures of 2019, 2023, 2024 and 2025 use only "cortejo"). v3 draws a rusga and a group of gigantones, cabeçudos and bombos, and uses the official words.** / a "marcha" as in Lisbon (not a Braga tradition by the sources read) |
| D15 | Semana Santa | **A silent procession that the player can watch. No action other than Look, no point, no sound within 40 m. Farricocos are plain figures. This relaxes v2 §3.10 from "cards only" to "cards and a silent tableau". A Look card on a procession figure is a card, so v2 allows it. This default relaxes a rule the owner wrote in v2, so "don't ask" does not release it: Phase 10 starts only after the owner answers Open question 3 with a yes. No earlier phase waits for it.** / cards only (the v2 rule in full: safe, but the best-known scene of Braga's Easter stays invisible in a game that dresses Natal and São João; it is the fallback if the owner says no) / with march and choir audio (no source names a band or a choir, and the rattles go silent; D16) |
| D16 | Sound | **Three procedural cues, no file: the martelinho squeak, a bombo beat near a rusga, a purr. No choir and no march: the sources read name no band or choir for the two processions, and say "As matracas dos farricocos vão silenciosas".** / a free-licensed recording with credit (no recording of a Braga procession or rusga was found, a download adds a request, and a wrong sound is worse than silence) / no sound at all (the bombo and the purr cost under 2 500 B with the fx module and carry most of the warmth) |
| D17 | Martelinho consent | **Only adults carry a hammer (crowd kinds 0 adult and 3 shopper; `lite` draws every kind as an adult, so a child or elderly kind never carries one). The player can tap only a carrier. A passer-by taps the player at most once in 20 s. A Settings switch turns it off. Words: "tocar", "martelinho", "sorte"; never "bater", "hit", "бить".** / tap anyone (a child or an elderly person would be tapped without a hammer in their hand: the consent rule is the point of D17) / no incoming taps (the custom is mutual, and the Settings switch already serves a player who dislikes it) |
| D18 | What sorte means | **A game word. Cards say only what official text says. "Each tap is a wish of good fortune" comes from a local blog (status P) and stays out of the data until an official source or the reviewer confirms it.** / state it as fact |
| D19 | São João 2027 | **Wait for a dated calendar row. `check:play3` warns from 60 days before the set's `usual_from` day (São João: 17 June, so from 18 April 2027) when the calendar has no dated row for that year (the one warn rule; Phase 1 adds it to `check-play3.mjs` with `dressingErrors`; the `hours_basis` notice of Part `dress` is not a warn).** / a `computed` row for 23–24 June (the feast day is fixed, the programme days are not: lights and fireworks could show on a day no source gives) |
| D20 | 3D assets | **All procedural, in the style of `src/models/kit.js`.** / generated models now (5 Tripo credits each; the credits are nearly spent) |
| D21 | Rollout gates | **Two gates. ship-look (the owner looks on a phone, every budget gate passes) can turn on `dress` alone: it shows no text. ship-text (the pt-PT reviewer signs) turns on the parts with text.** / one gate for all (the pt-PT review of text would hold back the Natal look, which has none) |
| D22 | São João figure | **None. No cascata and no image of São João Baptista: v2 §3.10 keeps the cascatas as reading cards. No costume for the walker.** / a cascata prop with a small statue (relaxes v2 §3.10, puts a religious figure in a game, and no source read gives its look; rev. 1) / a hat or a manjerico for the avatar (the walker has no costume slot: a new model part and a shader change for every avatar) |
| D23 | Crowd dogs | **Unchanged.** / give them the new pet geometry (breeds for free, more triangles) |
| D24 | Play in a calendar visit | **Actions work, nothing is saved, one toast says so. Every play3 write (pets, postcards, sorte, souvenirs, `learn.meet`) first asks `isVisit()` (`main.js` `visit`); in a visit it writes nothing. `?now=` without a visit changes only the scene clock: writes follow the wall clock as usual.** / no play in a visit (a visit is the calendar's try-it mode; play is the point of trying) |
| D25 | Pets during a procession | **Pets stay visible everywhere. Within `QUIET_M` (40 m) of a drawn cortejo of a quiet set, a pet shows no `pet-stroke` action, no hearts and no purr; a screen tap on it does nothing. There is no other quiet rule for pets (no 60 m landmark rule). Look cards work everywhere. Until the dressing chunk has loaded, `quietNear` is true (fail closed), so no part acts before the quiet rule can answer.** / also no hearts within 60 m of a religious landmark (rev. 1; it silenced five residents for ever) / hide pets in quiet windows (a pet that vanishes at 21:30 and returns at midnight reads as a bug, and it needs a second rule) |
| D26 | Natal lights | **The bulbs of a site are their own mesh, shown when the scene hour is inside the set's `lights` hours. Natal: 17:30–08:00 every evening of the window (17:30 is the programme hour of the first evening; the other evenings are not sourced, so the hour is a look rule). The lights follow the `when` wrap rule: the hours after midnight belong to the evening before, so on 1 December 00:00–08:00 no light shows (no evening of the window has started). The last evening, 10 January, ends at midnight: on 11 January the set is off, so the site is gone. That edge is accepted. No sunset table.** / from sunset each day (needs a sun table in the core) / always on (lit bulbs at noon look broken) |
| D27 | Scene clock in tests | **The budget probe and the gate states set the hour with the `time=` preset (`--time`, Budgets) and the date with the page clock. A cortejo window must contain a preset hour to be measurable: morning 8.5, day 13, sunset 19, night 23.5.** / live mode in tests (the weather fetch makes runs differ) |
| D28 | The big wheel | **Stands still, inside the merged site mesh. No extra call.** / turning on desktop as a fifth `dress` call (rev. 1; broke the 4-call site cap) |
| D29 | Rua do Souto in December | **Keep `natal/souto` as plain garlands (`claim: false`). No source read says that the Rua do Souto is lit: `natal-braga` backs the festival and its dates, not the look of the Souto. (The `braga-e-natal` row of `data/calendar.json` says "As luzes acendem-se na Avenida Central" and its `source_note` cites natal.braga.pt for lights on 1 December at 17h30 on the Avenida. That backs the Avenida lights, which `natal/avenida` already carries; it names no other street. Phase 0 checks that sentence on the page and records the quote in `sources.md`.) So the garlands are a look rule, with no text, no card and no claim (D34). Phase 0 reads natal.braga.pt again for a sentence about lit streets; if it finds one, the sentence goes into the `natal-braga` quote. The owner checks the street at ship-look; if it is not lit in 2026, one data edit removes the site.** / cut the site now (the walk start then has no Natal dressing) |
| D30 | Sorte day and taps | **Only taps the player gives count. A received tap gives the squeak, the sparkles and "Recebeste um martelinho." and no point. The sorte day is the festival night: `nightYmd = lisbonDay(wallNow − 8 h)`, so 23 June 23:00 and 24 June 01:00 are one day. Cap 15 points per night day.** / received taps count (rev. 1; a player standing still earned the badge in about 5 min) / Lisbon midnight (splits the peak night) |
| D31 | Hammers on carriers | **A hammer is a held prop at a body-fixed point: upright at the right shoulder (0.25 m right, 1.45 m up, along the walker's heading), the same for shader-animated and rigged walkers. It does not follow the arm swing.** / in the hand (needs the shader's arm angle on the CPU and a hook in each rigged model) |
| D32 | Cortejo size | **Each cortejo lists `roles` with a desktop count `n` and a phone count `n_lite`; Σ`n` ≤ 24 (desktop pool), Σ`n_lite` ≤ 12 (phone pool). Authored, not thinned at run time.** / thin by every second figure (drops the bier carriers) |
| D33 | Dog follow | **Cut. Every pet stays inside its home circle in every state.** / a follow state with a leash (new movement code and new tests) |
| D34 | Text of `dress` | **None. The walk-entry line ("Braga é Natal: a árvore está na Praça da República.") belongs to `play3-walk.js` (Phase 4, part `mochila`, ship-text).** / a toast in `dress` (rev. 1; unreviewed text at ship-look) |
| D35 | Burst and audio owners | **One module each: `src/play3-fx.js` (the shared `Points` cloud: hearts, sparkles, fireworks) and `src/play3-audio.js` (the three cues). `main.js` creates each lazily on the first part that asks.** / each part owns its own (more calls) |
| D36 | Words that cannot be reached | **Cut. 34 rev. 1 entries had no bind source, shared an anchor with a stronger word (`pickNearest` breaks ties by distance, then glossary order), or were festas words; 3 colour words join for the coat enums. 95 new entries remain.** / a rotation rule for shared anchors (new mechanism) |

## CUJs

### CUJ 1: Stroke a cat on a phone

- **Given**: phone-p 390×844, `/play?play3=1&unreviewed=1`, walk mode, the walker stands 1.5 m from the cat Tareco, never met.
- **When**: the player taps the context button "Carinho", or taps the cat on the screen.
- **Then**: the cat stands up and rubs for 2.5 s. Hearts rise (none under reduced motion). The `pet-card` sheet opens at peek: "o gato", the name "Tareco", the gloss, one sentence, Ouvir. The note reads "O Tareco gostou. Carinho +1". `braga-mochila-v1.pets.tareco` is `{ d: 1, last: <today>, n: 1 }`. The phrase book holds "o gato" at Nível 1.

### CUJ 2: A shy cat

- **Given**: the cat Mimi (`shy: true`), 6 m ahead.
- **When**: the player runs at her (speed over 3 m/s inside 5 m).
- **Then**: Mimi moves 3 m away inside her home circle. No action shows. The toast reads "A Mimi assustou-se. Chega devagar." When the player walks up slowly and stands for 1 s, Mimi looks at the walker and "Carinho" shows.

### CUJ 3: A second stroke the same day

- **Given**: Tareco was stroked today.
- **When**: the player strokes him again.
- **Then**: the animation plays, the toast reads "O Tareco ronrona." No point is added; `d` stays, `n` goes up by one.

### CUJ 4: Look at a wayside cross

- **Given**: `/play?play3=1&unreviewed=1`, the walker faces a cruzeiro 6 m away.
- **When**: the player presses L or taps "Ver".
- **Then**: the learn card opens with "o cruzeiro", the gloss and Ouvir. `braga-learn-v1.items['g:cruzeiro']` exists. In the Mochila, Palavras shows "Cidade · 1/19" (17 new `cidade` entries plus `se` and `arco`).

### CUJ 5: Open the backpack

- **Given**: walk mode, some finds, one stamp, two pets met, three postcards.
- **When**: the player presses B, or taps "⋯" then "Mochila".
- **Then**: the `mochila` sheet opens at full height. Sections in order: Livros, Lembranças, Achados, Carimbos, Amigos, Postais, Palavras, Emblemas. Empty slots show a dashed outline. A tap on a slot shows its detail line under the grid. A tap on "a Caderneta" opens the Caderneta sheet (one sheet at a time).

### CUJ 6: A postcard

- **Given**: the walker has never been near the Sé.
- **When**: the walker comes within 40 m of the landmark centre.
- **Then**: the toast reads "Postal novo: Sé de Braga". `places['se-braga']` holds today. No burst (a religious landmark). The Postais section shows the photo in its slot.

### CUJ 7: Christmas in the square

- **Given**: scene clock 2026-12-10 18:30 (live mode on that day, or any preset with an hour past 17:30: sunset, night), walk mode at the Praça da República.
- **When**: the walker looks at the tree and presses L.
- **Then**: the tree stands in the square with its lights on (the scene hour is past 17:30, D26). The card reads "a árvore de Natal". On the wall clock inside the window, the Mochila gets the souvenir "Natal em Braga 2026: a árvore". The stalls of the Mercado de Natal stand in the Avenida Central garden, about 250 m east of the tree (the site sits east of the Congregados, Seasonal dressing). On a phone only the nearest site draws, so from the square the market is not drawn.

### CUJ 8: São João night

- **Given**: wall clock 2027-06-23 23:00 (a dated `sao-joao` 2027 row exists), walk mode on the Avenida Central, `sorte` on.
- **When**: the walker enters the walk; a man with a hammer passes at 1 m; then the player faces a woman with a hammer at 2 m and presses H.
- **Then**: on entry the toast reads "É São João! Tens um martelinho." The man taps: a squeak, sparkles, "Recebeste um martelinho." and no point (D30). On H: a short hammer arc, a squeak, "Boa sorte! Sorte +1". The status chip reads "Sorte 1" (the points of this night day). At 3 the Mochila gets "o martelinho" with the year. A walker without a hammer never shows the action.

### CUJ 9: Turn the martelinhos off

- **Given**: the São João window.
- **When**: the player opens "⋯" and unchecks "Martelinhos".
- **Then**: no passer-by taps the player, no `sorte-tap` action shows, hammers stay visible in the crowd. `sorte.off` is true and holds across reloads.

### CUJ 10: The procession

**Conditional on Phase 10 (D15, Open question 3).** Without the owner's yes this CUJ is not built, and the CUJ, `play3-all` and `--strict` rows that name it drop out (Phase 11).

- **Given**: scene clock 2026-04-03 21:45 (Good Friday), walk mode by the Sé.
- **When**: the walker comes within 40 m of the Enterro do Senhor.
- **Then**: farricocos in dark tunics walk slowly from the Sé with their rattles held still, then figures in dark capes and the draped bier. There is no sound. No `pet-stroke`, `sorte-tap` or `festa-*` action shows (D25); Fiel by the west front shows no action. Look at a caped figure gives "a procissão", at a farricoco "o farricoco". Nothing is added to the Mochila.

### CUJ 11: A visit in November

- **Given**: wall clock 2026-11-30, map mode, "In the city" › Braga é Natal › "Go there". (The `braga-e-natal` 2026 row starts on 1 December, so it is listed as upcoming, with a visit. The `sao-joao` 2026 row ended on 24 June and has no list row on this date, and the 2027 row has no dates and no "Go there".)
- **When**: the visit walk starts. The scene date is 2026-12-01 (`visit.at` 18:30; `beginVisit` also sets the `night` preset, so with live mode on the hour is 18.5 and with it off 23.5; the lights are on at both).
- **Then**: the Avenida site and its lights show. The first action that would write (a stroke, a postcard) shows once "Visita: o progresso não fica guardado". `braga-mochila-v1` does not change, and play3 calls no `learn.meet` (D24). A Look in a visit adds its word as learn does today; that is learn's rule, not play3's. The same story for São João (a hammer, a tap) runs in Phase 9 with the page clock pinned inside the 2026 window (`visit-no-save`).

### CUJ 12: Flag off

- **Given**: `/play?hud=2&festas=1&learn=1`, no `play3`.
- **When**: the player walks for a minute.
- **Then**: no request for `pets.json`, `dressing.json` or `mochila.json`, no play3 chunk, no Mochila item, no new action, no `dressing` group in the scene, no walk blocker, `window.__braga.play3` undefined; the default `check-walk` run passes its absolute limits. The gate state `play3-off` proves it part by part: each phase that adds a data file, chunk, action or menu item adds it to the asserts of `play3-off` (Phase gates, item 7).

### CUJ, phase and gate state

One convention: "Needs phases" lists the phases whose output the CUJ shows or uses directly. It is not the transitive chain (the Phases table, "Depends on", has that). CUJ 8 is written with the 2027 form of the `sao-joao` row; the 2026 form (wall clock 2026-06-23) is the one the gate state `sorte-tap` runs.

| CUJ | Needs phases | Gate state that proves it |
|---|---|---|
| 1, 3 Stroke a cat; a second stroke | 1, 3, 4, 5, 6, 7 | `pet-stroke` (Phase 7) |
| 2 A shy cat | 6, 7 | `pet-shy` (Phase 7) |
| 4 Look at a wayside cross | 5 | `look-words` (Phase 5) |
| 5 Open the backpack | 2, 3 | `mochila` (Phase 3) |
| 6 A postcard | 3, 4 | `postal` (Phase 4) |
| 7 Christmas in the square | 1 (the tree, the lights), 5 (the card), 11 (the souvenir) | `dress-natal` (Phase 1), `look-words` (Phase 5), `dress-natal-item` (Phase 11) |
| 8 São João night | 8, 9 | `dress-sao-joao` (Phase 8), `sorte-tap` (Phase 9) |
| 9 Turn the martelinhos off | 9 | `sorte-off` (Phase 9) |
| 10 The procession (only if Phase 10 runs) | 10 | `dress-semana-santa` (Phase 10) |
| 11 A visit in November | 4 (no write in a visit), 9 (São João form), 11 (the Natal site in a visit) | `postal` visit step, `visit-no-save`, and the Natal visit step that Phase 11 adds to `play3-all` |
| 12 Flag off | every phase | `play3-off` (grows by Phase gates item 7; final run in Phase 11) |

## Proposed Architecture

### Principle

Each part is a pure core with node tests, a store or a data file with one owner, and a lazy chunk that talks to the HUD shell. No part writes another part's save.

```text
 data                      pure core (node tests)        lazy chunk (browser)         HUD
 ────                      ─────────────────────        ────────────────────         ───
 dressing.json  ─────────▶ dressing-core.js   ────────▶ dressing.js, cortejo.js ──▶ (scene only, no text)
 calendar.json  ─listAt──▶        ▲                      dressing-kit.js
 pets.json      ─────────▶ pets-core.js       ────────▶ pets.js ─────────────────▶ action pet-stroke (C), sheet pet-card
 learn.json     ─────────▶ learn-core.js (+extra) ────▶ learn.js (+providers) ───▶ action learn-look (L), sheet learn
 mochila.json   ─────────▶ mochila-core.js    ────────▶ mochila.js ──────────────▶ menu Mochila (B), sheet mochila
                                  ▲                      martelinho.js ──────────▶ action sorte-tap (H), status sorte
                                  │                      play3-walk.js ──────────▶ toasts: postcard, walk entry
 braga-mochila-v1 ◀── mochila-store.js (the one owner) ◀── pets.js, martelinho.js, play3-walk.js
 shared, lazy: play3-fx.js (one Points cloud), play3-audio.js (three cues)
 read-only views: braga-festas-v1 (festas-store), braga-learn-v1 (learn), missions, quests, game
```

### Flag and wiring (`src/main.js`)

`debug` below is `window.__braga` (`main.js`, `const debug = (window.__braga = …)`).

- `PLAY3_PARTS = ['dress', 'mochila', 'words', 'pets', 'sorte']`. `play3` is a `Set`: empty when the city is not Braga or `play3=0`; all parts for `play3=1`; the listed parts for a comma list (unknown names dropped, one `console.warn`); else `CITY.play3_default` (an array, absent today; only `main.js` reads it, as `hud_default` and `festas_default`; no check validates the keys of `cities/*.json`, so the Rollout edit needs no check change). `PLAY` (the `/play` path) is not required: every part works in walk mode on `/` and `/play`; on `/` learn is never created, so words and the pet card's phrase-book line are absent there.
- `play3` from the query holds a part other than `dress`: `HUD2` is true, `FESTAS` is true, and on `/play` `LEARN` is true (D1). The review gates of festas and learn still run (`learnAllowed`). After the parse, if the set holds `pets` or `sorte`, `dress` joins it (D1; the quiet rule). `pets.js` and `martelinho.js` are created only after `dressingLoad` (the promise of the dressing chunk) resolves with a dressing object; if the dressing chunk fails, those two parts stay off, since they cannot ask the quiet rule.
- `dress` needs no HUD, no festas and no learn. The other parts need `hud`; without it they stay off.
- Chunks load on the first walk entry, after the festas line (`main.js`, `onEnter` of the walk), each with its own `catch` that leaves the part off. `mochila.js` installs at boot under `hud` (as the Caderneta), so map mode has it.
- Frame loop, after `festas?.update(dt)`: `dressing?.update(dt); pets?.update(dt); martelinho?.update(dt); play3Walk?.update(dt); play3Fx?.update(dt);`.
- `debug.play3` exists only when the `play3` set is non-empty. `main.js` assigns it at boot, right after the parse, with getters, because each part loads later: `if (play3.size) debug.play3 = { get dressing() { return dressing; }, get pets() { return pets; }, get mochila() { return mochila; }, get martelinho() { return martelinho; }, get fx() { return play3Fx; }, get draw() { … } }`. `draw` sums `{ calls, tris }` of the parts' `state.draw`; a part that is off or not loaded adds nothing. With `play3` off, `window.__braga.play3` is `undefined`: the assignment sits inside `if (play3.size)`, so `debug.play3` is never `{}` (`debug` itself is built at `main.js:90`, before the parse).
- Shared helpers in `main.js`, passed to every part that needs them: `sceneClock`, `wallNow`, `isVisit = () => !!visit` (`main.js`, `let visit`), `quietNear = (x, z) => (dressing ? dressing.quietNear(x, z) : true)` (fail closed: true until the dressing exists; `dressing.quietNear` is added in Phase 7 and returns false while no quiet set is in the data, and Phase 10 gives it the real rule), `getFx = () => (play3Fx ??= createPlay3Fx(…))` and `getAudio`.

### Clocks (D12, D27)

- `sceneClock = () => { const c = life?.model?.clock, s = life?.model?.state; return c && s ? { ymd: c.ymd, hour: s.hour } : null; }`. `life.model` is the traffic model (`life.js` api `model`); `clock.ymd` is the Lisbon date of `live.now()`, `state.hour` is the live hour or `PRESET_HOUR[atmosphere.time]` (`traffic-model.js`). The model updates once a second. `null` (no model): the dressing shows nothing. Used by: dressing, cortejos, fireworks, the hammers in the crowd.
- `wallNow = () => new Date()`: every write to `braga-mochila-v1`, with `lisbonDay(wallNow())` from `festas-core.js`.
- `earn(calendarId)`: `windowsAt(festasDoc, entries, lisbonDay(wallNow()).ymd).open.has(calendarId)`. A windowed write (souvenir, sorte) needs `earn` true and `isVisit()` false. A write with no window (stroke, postcard) needs `isVisit()` false. Otherwise the action gives its feedback and writes nothing (D24).

### Saves

| Key | Owner (the only reader-writer) | Used by v3 |
|---|---|---|
| `braga-festas-v1` | `src/festas-store.js` | read, through `store.read()` and `cadernetaModel` |
| `braga-learn-v1` | `createStore` in `learn-core.js`, held by `learn.js` | new `g:` keys go through learn's own `add`; the Mochila reads `learn.summary()` |
| `braga-street-missions-v1`, `braga-quests-braga`, `braga-game-braga` | their modules | read, as the Caderneta does |
| `braga-hud-v1` | `hud.js` | not touched |
| **`braga-mochila-v1`** (new) | **`src/mochila-store.js`** | `pets.js`, `martelinho.js`, the postcard tick and the souvenir rule write through `store.update(fn)` with a core function |

```jsonc
{ "v": 1,
  "items":  { "martelinho": { "first": 20270623, "years": [2027] } },   // only items with no other source (Content, "Stored" column)
  "pets":   { "tareco": { "d": 3, "last": 20261203, "n": 9 } },          // d: distinct Lisbon days with a point; n: strokes ever
  "places": { "se-braga": 20261201 },                                    // first visit, Lisbon ymd; landmark ids and sight ids
  "sorte":  { "off": false, "day": { "ymd": 20270623, "n": 9 },        // day: the night day (D30) and its given taps
              "years": { "2027": { "total": 12, "best": 9 } } },         // best: the highest day count of that year
  "seen":   { "sorte": true, "visit": true } }                           // one-time hints
```

- `readMochilaSave(raw) -> { save, bad }`, as `readFestasSave`: bad JSON or `v !== 1` gives an empty save and `bad`; the store copies `bad` once to `braga-mochila-v1-bad`. Fields are cleaned one by one; unknown ids stay (the data may change) and drop out of the model.
- `store.read()` parses storage on each call. `store.update(fn)` reads, calls `fn(save)`, writes, returns `fn`'s result. Blocked storage keeps one memory copy.
- Carinho total, friendship level and badges are never stored. `mochilaModel` derives them; the badge `sao-joao-<year>` reads `sorte.years[year].best >= 15`.
- The save never leaves the device. The product events of v3 (`pet_stroke`, `sorte_tap`, `place_visit`, `mochila_open`; Analytics) go through `emit` (`events.js`), which sends nothing by itself; a provider sees them only when the city config names one.

### HUD hooks

| Piece | Id | Text (pt / en / ru) | Key | Priority | Notes |
|---|---|---|---|---|---|
| Action | `pet-stroke` | Carinho / Pet / Гладить; `name` = the pet name (none while `mark`) | C | 15 | range 1.8 m; not while riding; not in a mission run; not within 40 m of a quiet cortejo (D25) |
| Action | `sorte-tap` | Sorte! / Luck! / Удачи! | H | 15 | range 2.2 m, target in a 60° cone; only in the window; not while riding |
| Action | `learn-look` (exists) | Ver / Look / Смотреть | L | 10 | new candidates through providers |
| Sheet | `pet-card` | title = the species word | — | — | peek, `focus: false`; closes at 12 m from the pet |
| Sheet | `mochila` | Mochila / Backpack / Рюкзак | — | — | full, `focus: true`; no `SHEET_MODES` entry, so it closes on a mode change |
| Menu item | `mochila` | Mochila / Backpack / Рюкзак | B | — | group `play`, order 5 (before the Caderneta), walk mode |
| Menu item | `sorte-off` | Martelinhos / Little hammers / Молоточки | — | — | group `settings`, `checked`; `menu.add` has no visibility predicate (`hud.js`), so `martelinho.js` adds the item when the window opens and calls its `off()` when it closes |
| Tools button | — | Mochila | — | — | map mode, `mountTool(btn, 'modes', { closes: true })` |
| Status | `sorte` | "Sorte 4": the given taps of the current night day (D30) | — | — | `hud.status('sorte', …)` in the window; null outside |
| Toast | — | pet, postcard and sorte lines | — | 1 | the festas rule: never `say` while a sheet is open; the line goes to the card note or waits |

- With equal priority the nearer target wins (`pickAction`). `mission-off` (50, `street-missions.js`), talk (40), `coder-chat` (30, `balcony-coder.js`), pick (25), `festa-stamp` (25, `festas.js:271`; it shares key G with pick) and ride (20) outrank both new actions, so missions and festas keep their button on touch. `learn-look` (10) is the lowest.
- **Look on a phone.** One context button shows one action, so `pet-stroke` and `sorte-tap` (15) hide `learn-look` (10) while they are on. Look stays reachable by three rules. (1) `pet-stroke` shows only within 1.8 m of a calm pet and `sorte-tap` only within 2.2 m of a carrier in the cone, so one step back gives the button to Look. (2) After a stroke, the pet shows no action for `PET_REST_S` = 8 s (its `greet` lasts 2.5 s), and a carrier has its 60 s rest per slot after a tap, so Look returns at once. (3) Gate states `pet-stroke` and `sorte-tap` each run one step on `phone-p`: a pet (or a carrier) and a Look target stand in range together; the button holds the play3 action; after the rest or one step back it holds `learn-look`, and a press opens the card. A second Look path (a screen tap through `walk.onTap`) is not added: Look targets are chosen by the cone, not by the screen, and a new tap path would need a new learn call.
- A key fires its own action even when another action is on top (`hud.js:578-580`), so C, H, L, G, E all work side by side on a keyboard.
- No new objective kind. Discovery uses one toast on walk entry in a window ("Braga é Natal: a árvore está na Praça da República.") and the empty slots of the Mochila. The toast is owned by `play3-walk.js` (Phase 4, part `mochila`): once per walk entry, when `setsAt` on the scene clock gives the set `natal` (line `ui.entry_natal` of `data/mochila.json`). `dress` shows no text (D34). The São João entry line "É São João! Tens um martelinho." is owned by `martelinho.js` (Phase 9). Semana Santa has no entry line.
- Review mark: one `.hud-foot` at the end of `pet-card` and `mochila` when a shown line has `reviewed: false` (hud-one D7). While `mark`, an action shows no `name`.

### Shell additions (generic, engine rule of hud-one-v1)

| Addition | Where | Why |
|---|---|---|
| `menu.add({ kbd })`: in the item's modes the key opens the item; the menu draws the letter on a fine pointer; the pair joins `kbdSeen` | `hud.js` | B for the Mochila; `keyClashes` covers it |
| **Needs hud-one Phase 3, not added here:** `menu.add({ group, order })` and `menuModel(items, mode)` (the item rows of HUD hooks use `group` and `order`). `src/hud.js:536` today takes `{ id, label, icon, modes, checked, onPress }` only, and `caderneta.js:47` adds its item with no group. hud-one Phase 3 adds the options and groups the Caderneta item | `hud.js`, `caderneta.js` | the Mochila item sits in group `play` before the Caderneta; the `sorte-off` item sits in group `settings` |
| `action.set({ icon })`: an SVG string from the caller; `ICONS[id]` stays the fallback | `hud.js` | no feature name in the shell for `pet-stroke`, `sorte-tap` |
| `walk.onTap(cb) -> off`: a look pointer that moved under 8 px and lasted under 350 ms calls `cb(clientX, clientY)`; the first `cb` that returns true wins | `walk.js` | tap a pet or a person directly |
| `walk.addBlocker(shape) -> off`: a hard obstacle in the walk collider; the full algorithm is the next subsection, `walk.addBlocker`. `walk.state.blockers` counts the installed shapes. | `walk.js`, `walk-collide.js` | the tree, stalls, the wheel and the rink are solid (Phase 1) |
| `createFigurePool().set(…, { scale, shirt } = {})`: `shirt` writes `instanceColor` for that index and flags `instanceColor.needsUpdate` (`makePool` already allocates it) | `people.js` | gigantones (scale 2.1) and tunic colours (Phase 8) |
| `people.near(x, z, rU, out) -> n`: the **drawn, moving** walkers inside a radius as `[i, x, y, z, hx, hz, kind, gen]`, scene units. `i` is the crowd slot; `gen` is the slot's re-seat counter. A walker is *drawn* when the last draw loop of `people.js` wrote it to a pool or a rigged model (the `n++` branches, after the cap, frustum and radius culls); the loop stamps `drawn[i] = frame`, and `near` returns a slot only when `drawn[i]` is the last completed frame (at most one frame old). A walker that `place()` re-seated, or that a cap or cull skipped, is not drawn. The people who stay (the spot loop: crowd spots, market stalls) never get the stamp, so `near` never returns them. `place(i)` adds 1 to `gen[i]`. It reuses `locate(i)` as `sampleWalkers()` does, but writes into `out` (no allocation) and adds heading, kind and `gen` | `people.js` | hammer carriers and tap targets (Phase 9); reached as `life.street.built.people` (`life.js`) |

#### `walk.addBlocker`

**Units.** `walk.js` defines `M = 1 / METRES_PER_UNIT` = 0.25 scene units per metre (the `S` of `geo.js`; one scene unit is 4 m), `BODY = 0.3 · M` and `RIDE_BODY = 0.4 · M`. Every number below is in scene units; a figure in metres is multiplied by `M`. `E + 2 * M` is the extent plus 2 m, and `0.25 * M` is a 0.25 m step.

1. **Shape.** `shape` is `{ x, z, r }` (a circle) or `{ x, z, w, d, ry }` (a rectangle; `ry` in radians, the Kit angle of Frames; `w` is the extent along the shape's local x, across its heading; `d` along its local z, along the heading).
2. **Hook.** The collider already blocks open water through `also`. Both `createCollider` calls of `walk.js` (at load and in `readStreet()`) pass `also = (x, z) => wetAt(x, z) || inBlocker(x, z)`. `inBlocker` is true inside any installed shape grown by `GROW = RIDE_BODY` (`walk.js:53`). `also` is tested at the body centre only (`walk-collide.js` `blocked`), so the growth stands in for the rim test; the ride uses `RIDE_BODY`, so a scooter rider that touches the grown edge does not overlap the prop.
3. **Hit test.** The pure function `shapeHit(shape, x, z, grow)` is exported by `walk-collide.js` (no three.js; cases in `scripts/walk-collide.test.mjs`). A circle hits at `hypot(x − cx, z − cz) ≤ r + grow`. A rectangle hits when, with `a = x − cx`, `b = z − cz`, `lx = a·cos(ry) − b·sin(ry)` and `lz = a·sin(ry) + b·cos(ry)`, both `|lx| ≤ w/2 + grow` and `|lz| ≤ d/2 + grow`.
4. **Lifetime.** The installed shapes live in one array in the `walk.js` closure, outside `readStreet()`. `inBlocker` reads that array, and both `createCollider` calls get the same `also`, so a street rebuild keeps every blocker and no outline index is rebuilt. **When the rebuild happens.** `readStreet()` rebuilds the collider only when `street()` returns an object other than the one it saw (`built !== streetSeen`, `walk.js:321-323`); no distance triggers it, and `teleport` does not call it. In practice this is once, when the street layer first appears (the surface tick calls `readStreet()` every 2 s, `walk.js:939`). `walk.state.lanes` reads `street()` live, so it can be above 0 up to one tick before the rebuild. A blocker installed in that gap is already in the first collider (its `also` is the same closure) and stays in the second. `off()` removes the shape. `move`, `blocked`, `free`, `freeNear`, `teleport`, the ride and the camera all read the collider, so all of them see it. Nothing is added to `shove()`.
5. **Step-out.** Order: (a) push the shape on the array; (b) if `active` and `inBlocker(pos.x, pos.z)` (the walker is inside the grown shape), run `collider.freeNear(pos.x, pos.z, BODY, E + 2 * M, 0.25 * M)`, where `E` is the extent (`r`, or half the diagonal of `w × d`) plus `GROW`; it sees the shape because the shape is already in the array; (c) on a point, move the walker there; on null, splice the shape out again (item 6). When the walker is not `active`, or is outside the shape, step (b) does not run. The `readStreet()` rule (4 m, `walk.js:347-350`) is too short for the 6 m wheel or the 12 × 20 m rink and stays as it is.
6. **Null.** When the step-out search returns null, the shape is spliced out and not installed: `addBlocker` returns a no-op `off`, `walk.state.blockers` does not count it, and the prop stands without a blocker until the next rebuild of its site. A walker is never trapped.
7. **Result.** The walker's centre stays at least `r + GROW` from a circle's centre.
8. **Tests.** `walk-collide.test.mjs` covers `shapeHit` (Frames). Phase 1 `dress-natal` step 5 covers the step-out in each large solid prop and the survival of blockers over a rebuild. A teleport cannot trigger a rebuild, so the test forces one with a test-only method, `walk.rebuildStreet()` (new in Phase 1, next to `teleport` and `bodies`; body: `streetSeen = null; readStreet();`, so the next `readStreet()` sees a "different" object and builds a new collider). The test: install the blocker (a circle of 3.5 m at a free point); assert `walk.free(cx, cz)` is false and `walk.state.blockers` is 1; call `walk.rebuildStreet()`; assert `walk.free(cx, cz)` is still false, a point 5 m outside the shape is still free, and `walk.state.blockers` is still 1; `off()` and assert `walk.free(cx, cz)` is true again. The test fails if `also` was baked into the first collider only, which a mutation check confirms (the agent runs it once with `inBlocker` removed from the second `createCollider` call and sees it fail; the result goes to `phase-1.json`). The claim "a 150 m teleport rebuilds the street layer" is dropped, and so is the "rebuild distance" evidence field.

Keys table rows to add (hud-one "Keys"; fixture `KEYS_HUD` in `scripts/hud-core.test.mjs`, Phase 3): `pet-stroke` C; `sorte-tap` H; menu `mochila` B. `NON_HUD` (V, M, W, A, S, D) is the walk-mode list; game-mode keys (H, C in `game.js`) live in another mode (D2). No row takes V, M, Enter, Escape or a movement key.

### Part `dress`: `dressing-core.js`, `dressing.js`, `dressing-kit.js`, `cortejo.js`

Data `data/dressing.json`:

Schema excerpt: the head of the Phase 1 file with one site of five. The full Phase 1 data is the table of Seasonal dressing › Set `natal` (five sites, every prop, `when` and `year`); the `points` serve the municipal and souto sites there. The São João and Semana Santa sets join in Phases 8 and 10; the schema holds for all.

```jsonc
{ "v": 1,
  "sources": [ { "id": "natal-braga", "url": "https://natal.braga.pt/", "status": "V", "read_on": "<Phase 0 date>",
                 "quote": "a árvore de Natal está na Praça da República e a pista de gelo no Campo da Vinha" } ],
  "points": [                                                       // named places that are not landmarks
    { "id": "campo-da-vinha",  "name": "Campo da Vinha",     "at": [41.551735, -8.428701], "osm": "way/287120520" },   // garden centroid, data/footprints.json
    { "id": "praca-municipal", "name": "Praça do Município", "at": [41.551108, -8.427766], "osm": "way/32198178" },    // square centroid, data/streetscape.json areas
    { "id": "rua-do-souto",    "name": "Rua do Souto",       "at": [41.550651, -8.425402], "osm": "way/22745037" } ],  // the node shared by the two pedestrian ways, data/roads.json
  "sets": [ {
    "id": "natal", "calendar_id": "braga-e-natal", "quiet": false, "usual_from": "12-01",
    "lights": { "from": "17:30", "to": "08:00" },                   // D26
    "sources_for_streets": "natal-braga",                           // the V source of the festival: it backs the dates of the claim:false decoration, not its look
    "sites": [
      { "id": "natal/republica", "anchor": "praca-republica", "at": [41.551283, -8.422872], "heading_deg": 82,
        "props": [ { "kind": "arvore-natal", "dx": 0, "dz": 0, "ry": 0, "solid_r": 7, "claim": true, "source": "natal-braga" } ] } ],
    "cortejos": [], "sky": [] } ] }
```

#### Field rules

- **Set.** `id`; `calendar_id`; `quiet` (true: the respect rules of v2 §3.10 apply; the term matches festas `kind: 'quiet'`); `usual_from` (`MM-DD`, for the one warn rule); `lights` (`{ from, to }` hours, or absent: no lights mesh); `sources_for_streets` (a V source id with a non-empty `quote`, needed when any prop has `claim: false`; it backs that the festival and its dates exist, and it never backs the look of a street: only a quote that says so does, as `sj-luz` does for São João); `hours_basis` (optional, quiet sets: "2026 programme" when the hours repeat an older programme; `check:play3` prints a notice, below the rules).
- **Two id forms.** A `points[].osm` is the OSM object the point comes from, in the form `way/N` (a note for the reader; no check resolves it). A prop's `on_way` is the id of `data/roads.json`, the form `wN`, and `ctx.ways` is keyed by it (rule 12). The two never mix.
- A set is **on** when its `calendar_id` has a `current` entry in `listAt(entries, sceneYmd)`. No entry, no dressing: a year without a dated row shows nothing (D19).
- **Site.** `id` (`<set>/<name>`); one `anchor` (a landmark id or a `points` id); `at` ([lat, lon], the site origin); `heading_deg` (compass bearing of the site's +z axis, 0 north, 90 east); `props`; optional `near_ok: [{ "landmark": id, "source": id }]` (this site may stand within 60 m of that religious landmark; the source places the real thing there).
- **Prop.** `kind` (a `KINDS` id of `dressing-kit.js`); `dx`, `dz` (metres in the site frame: +z along `heading_deg`, +x to its right); `ry` (degrees, relative to the heading); optional `solid_r` (metres, a circle blocker) or `solid_wd` (`[w, d]` metres, a rectangle blocker along the site frame, turned by `ry`; at most one of the two); optional `size` (kind-specific numbers, e.g. `{ "w_m": 8 }` for a garland's span); optional `on_way` (an OSM way id of `data/roads.json`, e.g. `"w22745037"`; rule 12); `claim`; `source` (when `claim`); optional `when`; optional `year` (needed when `when` names a full date).
- **`when`.** `{ day, from, to }`; absent means every day of the window, all hours.
  - `day` is one single-day form or a range. Single-day forms: `all`; `peak`; `start`, `start+N`; `end`, `end-N` (days from the entry's `start` or `end`, by `addDays`); a full date `YYYY-MM-DD`. Range: `{ "from": <single-day form>, "to": <single-day form> }`, both ends inclusive; `peak` and `all` are not allowed as a range end (rule 6). A full date in either form needs the prop's `year` (the entry year it belongs to) and a `source`: it is a fact of one programme, and the prop is off for an entry of another year.
  - `peak` is an instant test, not a day test: it holds when the real scene stamp `stampAt(sceneYmd, sceneHour)` (`calendar-core.js`) lies in `[stampNum(entry.peak.from), stampNum(entry.peak.to))`, the test of `crowdAt`. The wrap below never shifts it. An entry with `peak: null` (Natal) gives false. São João 2026 (peak 2026-06-23T12:00 to 2026-06-24T08:00) with `{ day: "peak", from: "21:00", to: "02:00" }`: 23 June 21:00 on; 24 June 01:00 on; 24 June 21:00 off (after the peak); 22 June 23:00 off; 23 June 11:00 off (the hours fail).
  - `from`, `to` are `HH:MM` scene hours, `from` inclusive, `to` exclusive. Absent: all day. `to` ≤ `from` wraps past midnight: the hours from 00:00 to `to` belong to the night of the day before, so every day form except `peak` is tested on `addDays(ymd, −1)` for them. `to: "00:00"` means until midnight (no wrapped part).
  - Dates are integer yyyymmdd. All day arithmetic goes through `addDays(ymd, n)` of `dressing-core.js` (`Date.UTC(y, m − 1, d + n)`, then back to yyyymmdd from the UTC fields); never `ymd ± n`.
- `claim: true` means the prop puts a named real thing at a real place. It needs a V source. `claim: false` (a garland, a pot at a door) needs none, but its set must name `sources_for_streets`.
- **Cortejo** (Phase 8): `id`, `kind`, `route` ([[lat, lon], …]), `roles` (D32: `[{ "role": "farricoco", "n": 8, "n_lite": 4, "prop": "matraca" }]`, in walking order), `speed_ms`, `when`, `claim`, `source`, `route_basis` (`"look"`: no source gives the route; no card names its streets), `sound` (false in a quiet set).
- **Sky** (Phase 8): `id`, `kind: "fireworks"`, `at` (a points id or a landmark id), `when`, `year`, `source`.

#### Frames: heading, `ry`, `propAt`

One convention for every angle and unit of a prop. The scene plane is `geo.js`: x east, z south (north is −z), y up, a right-handed frame. Metres to lat/lon use the constants of `geo.js` and `planeM` (`geo.js` keeps them private, so `dressing-core.js` names them `M_LAT = 110574` and `M_LON = 111320`; `lat0` is the city origin).

| Quantity | Unit and zero | Meaning |
|---|---|---|
| `heading_deg` `H` (site) | degrees, compass: 0 north, 90 east, clockwise | where the site's +z axis points |
| `dx`, `dz` (prop) | metres | `dz` along `H`, `dx` to the right of `H` (at `H` = 0, `dx` is east) |
| `ry` (data) | degrees, clockwise, relative to `H` | the prop's own heading is `H + ry` |
| `ry` (Kit and blocker) | radians, the three.js rotation about +y | `ry_kit = π − (H + ry)·π/180` |
| `w`, `d` (`solid_wd`, blocker) | metres in the data, scene units in the blocker | `w` across the prop's heading (its local x), `d` along it (its local z) |

- `propAt(site, prop, lat0)`: with `h = H·π/180`, `east = dz·sin h + dx·cos h` and `north = dz·cos h − dx·sin h` (metres); the result is `[site.at[0] + north / M_LAT, site.at[1] + east / (M_LON·cos(lat0·π/180))]`.
- A builder authors a prop with its front on local +z. Under `ry_kit` local +z points along the prop's compass heading `H + ry`, and local +x points to the prop's left. The Kit position is the `project()` of the `propAt` point (never `dx`, `dz` pushed through the rotation), so the handedness is fixed once, in `propAt`.
- `solid_wd` and the rectangle blocker take `ry = ry_kit` of the prop; the circle `solid_r` needs no angle. The extent used by rules 13 and 14 is `solid_r`, or half the diagonal `hypot(w, d)/2`.
- Unit tests (`dressing.test.mjs`, `walk-collide.test.mjs`): `propAt` at `H` = 0, 82 and 90 for `(dx, dz)` = (0, 10), (10, 0): at 0 the point is 10 m north, then 10 m east; at 90 it is 10 m east, then 10 m south; at 82 it is (9.90 m east, 1.39 m north), then (1.39 m east, 9.90 m south) (±0.05 m); `planeM(site.at, propAt(…), lat0)` equals `hypot(dx, dz)` (±0.05 m). `shapeHit` with the rink `{ w: 12, d: 20 }`: at `H` = 0 it hits 9.9 m north of the centre and not 6.5 m east (grow 0); at `H` = 90 it hits 9.9 m east and not 6.5 m north; at `H` = 82 it hits the point 9.9 m along the heading. A mirrored or rotated rink fails at least one of these.

#### Pure core

`src/dressing-core.js`:

```text
import { listAt, stampAt, stampNum, dateNum } from './calendar-core.js';       // the calendar list rule and the stamp (festas-core is not imported here: the browser part needs neither SACRED_M nor planeM)
export const SITE_NEAR_M = 350, SITE_FAR_M = 450, SWAP_M = 60, QUIET_M = 40, POOL = 24, POOL_LITE = 12;
export function addDays(ymd, n) -> ymd                                         // calendar-aware; Date.UTC
export function setsAt(doc, entries, ymd) -> [{ set, entry }]                // listAt(entries, ymd).current, doc order
export function dayOn(day, entry, ymd, stamp) -> boolean                       // the single-day forms and the range; stamp: the real scene stamp, read by `peak` only
export function whenOn(when, entry, ymd, hour) -> boolean                      // dayOn + the hours, with the midnight wrap
export function lightsOn(lights, entry, ymd, hour) -> boolean                  // whenOn({ day: { from: "start", to: "end" }, from, to }, …); false when lights is absent
export function onProps(site, entry, ymd, hour) -> [index]                     // the indices of the props whose `when` holds (no `when`: on)
export function propAt(site, prop, lat0) -> [lat, lon]                         // the site frame to lat/lon (Frames); M_LAT, M_LON named here
export function sitesNear(sites, posM, shownIds, { max }) -> [site]           // sites: [{ site, xm, zm }] with at least one on prop, metres = project(at) / S; posM: { x, z }, the walker in the same metres; shownIds: [site id]; returns the `site` objects, nearest first
export function cortejosAt(on, ymd, hour) -> [{ set, cortejo }]               // Phase 8
export function cortejoCount(cortejo, lite) -> n                               // Σ n or Σ n_lite (Phase 8)
export function cortejoPose(cortejo, routeM, tSec, i) -> { x, z, yaw, on }    // metres; a stream (Phase 8)
```

`dressingErrors(doc, ctx) -> string[]` is node-only and lives in its own file, `src/dressing-check.js` (it imports `SACRED_M`, `planeM`, `PICK_M`, `PERSON_M` from `festas-core.js`, and `propAt` and `dayOn` from `dressing-core.js`, and the browser never requests it), so its bytes, and `festas-core`, stay out of the 9 000 B chunk budget of `play3=dress`. `check-play3.mjs` and the tests import it from there.

- Distances use `planeM` of `festas-core.js` (the plane of `geo.js`, `lat0` = the city origin). The 60 m rules measure to the landmark's `lat`/`lon` (its centre), as festas do.
- `sitesNear(sites, posM, shownIds, { max })`: the caller passes only the sites of the on sets that have at least one on prop (`onProps(…).length > 0` on the scene clock), so a shown site that loses its last on prop is simply absent from the input and leaves. `max` is 1 on `lite`, 2 else. With `d` = the distance from `posM` to a site's `(xm, zm)` (`hypot`), the algorithm is:
  1. Sort all input sites by `d`, nearest first; a tie keeps the input (document) order.
  2. `keep` = the input sites whose id is in `shownIds` and whose `d ≤ SITE_FAR_M`, nearest first, cut to `max`. A shown site farther than `SITE_FAR_M` is dropped.
  3. For each site not in `shownIds`, nearest first, with `d ≤ SITE_NEAR_M` (a site beyond `SITE_NEAR_M` never joins): if `keep` has fewer than `max` sites, add it. Else let `far` be the farthest site in `keep` (by `d`); if `d + SWAP_M ≤ far.d`, replace `far` with it. Otherwise skip it.
  4. Return the `site` objects of `keep`, nearest first.
  So a walk between two sites 250 m apart swaps once, not back and forth, and a site with no prop on that day (`natal/municipal` outside 12 December) never takes a slot.
- `whenOn` order: no `when`, true; the hours fail, false; then `dayOn(day, entry, d, stampAt(ymd, hour))` with `d = ymd`, or `d = addDays(ymd, −1)` when the hour lies in the wrapped part.
- `addDays` unit cases: `addDays(20261201, −1) = 20261130`; `addDays(20270101, −1) = 20261231`; `addDays(20261231, 1) = 20270101`; `addDays(20240301, −1) = 20240229`; `addDays(20230301, −1) = 20230228`; `addDays(20270110, −4) = 20270106`.

`dressingErrors(doc, ctx)` (`src/dressing-check.js`), with `ctx = { calendarIds, landmarks: [{ id, lat, lon, category }], avoid: [[lat, lon]], finds: [[lat, lon]], people: [[lat, lon]], ways: { [osmId]: [[lat, lon], …] }, poses: { [id]: { x, z } }, today, lat0 }`. `check-play3.mjs` resolves the city as `check-festas.mjs` does (`CITY`, `dataPath`, `loadLandmarks` of `scripts/city-lib.mjs`; `--city`, default braga) and prints "play3: no data" and exits 0 for a city other than Braga. It reads `calendar.json`, `landmarks.json`, `festas.json` (`avoid`, and every find `at` for `finds`), `learn.json`, `roads.json` (`ways[osm]` is the concatenation of `pts` of every feature with that `osm` id, in `seg` order, since one way can have several `seg`; the id is the `wN` string of the file, as in `on_way`, not `way/N` or a bare number), `perf/budgets.json` `walk.sites` (`poses`, scene units × `METRES_PER_UNIT` of `geo.js`, so metres on the `planeM` plane), and `PEOPLE` of `src/street-missions-data.js` for `people`. `lat0` is `CITY.origin.lat` (41.5503; `data/roads.json` `origin` holds the same value). Rules:

1. `v === 1`; ids unique across sources, points, sets, sites, cortejos and sky.
2. Every `calendar_id` is in `ctx.calendarIds`; `usual_from` is a valid `MM-DD`.
3. Every `anchor` and sky `at` is a landmark id or a `points` id; every point has `id`, `name`, `at` and `osm`.
4. A site's `at` lies within 200 m of its anchor.
5. Every source row has a non-empty `quote` and a `read_on`. Every `claim: true` names a source with status V and `read_on <= today`; every set with a `claim: false` prop names `sources_for_streets`, a V source (its non-empty `quote` is the check that something was read).
6. A `when` with a full date has the prop's `year` and a `source`. `when.day` parses; a range end is not `peak` or `all`; `from` and `to` parse as `HH:MM`.
7. No prop carries a `word` field. A glossary entry reaches a prop by its kind, through `bind.decor` (Part `words`), so the data has one binding path. (`check-learn` proves that every kind named in a `bind.decor` is in `KINDS`.)
8. A quiet set has no `sky`, no `lights`, every cortejo has `sound: false`, and no prop gives an item (Mochila items name no quiet set).
9. A non-quiet set keeps every prop with `claim` (at `propAt`) and every cortejo route (sampled every 5 m) at least `SACRED_M` from each `religious` landmark and each festas `avoid` point, except a site's `near_ok` landmark with a V source.
10. Route length 60–400 m; Σ`n` ≤ `POOL`, Σ`n_lite` ≤ `POOL_LITE` (D32).
11. Prop and role prop kinds are in `KINDS` (`dressing-kit.js` exports `KINDS` as a plain list, so node imports it without three.js: `dressing-kit-kinds.js`, a 10-line file).
12. A prop with `on_way` has its centre (`propAt`) within 3 m of that way's polyline in `ctx.ways`, and the way exists.
13. Every pose of `ctx.poses` keeps at least the prop's extent + 1 m from the centre of every solid prop of every site (extent: `solid_r`, or half the diagonal of `solid_wd`), so a blocker never appears on a probe pose.
14. Every solid prop keeps at least `PICK_M + extent` (festas-core, 2.5 m + extent) from every festas find in `ctx.finds`, and at least `PERSON_M` (12 m) from every mission person in `ctx.people`.
15. A prop has at most one of `solid_r` and `solid_wd`.

`check:play3` warn rule (the only warn; D19). Let `U` be the first date on or after today that has the set's `usual_from` (`MM-DD`), `Y` the year of `U`, and `n` the days from today to `U` (0 when today is `U`). A set **warns** when `n ≤ 60` and `data/calendar.json` has no row of year `Y` for the set's `calendar_id` that has `start` and `end` dates (a `computed` row has dates and counts as dated). `node scripts/check-play3.mjs` exits 1 on an error and 0 on a warning; `--strict` exits 1 on a warning too. Phase gates run it without `--strict`; only Phase 11 and a phase that edits the warned set run `--strict`.

**`hours_basis` notice (not a warn).** A quiet set with `hours_basis` (`"<Y0> programme"`) repeats the hours of the programme of year `Y0`. With `U`, `Y` and `n` as above, `check-play3` prints one line `note: <set> hours repeat the <Y0> programme; no programme of <Y> read` when `n ≤ 60` and `Y ≠ Y0`. It is printed in the same 60-day window as the warn, ignores the calendar row's status, exits 0, and **`--strict` does not fail on it**. It clears when a person reads the programme of year `Y`, checks the hours, and sets `hours_basis` to `"<Y> programme"` (a data edit made when the programme exists, never to make a check pass). Phase 11 copies any notice that prints on its run date into its evidence and into Review status; a notice does not block Phase 11. So `--strict` is satisfiable on any date with no hand edit, as long as no set lacks a dated row. Unit tests (`dressing.test.mjs`, with fixtures, since `semana-santa` is not in the Phase 1 data): `natal` with no 2027 row warns on 2027-10-02 and not on 2027-10-01; with the `computed` 2027 row it does not warn; a fixture quiet set with `hours_basis: "2026 programme"`, `usual_from: "03-20"` and a computed 2027 row prints the note on 2027-02-01 and not on 2027-01-10, and exits 0 under `--strict`.

#### Browser part

- `dressing-kit.js`: one builder per prop kind, `BUILD[kind](body, bulbs, prop, { lite })` where `body` and `bulbs` are two `Kit`s, in metres with `Kit` (`src/models/kit.js`), as `wayside.js` does (`k.push({ x, y, z, ry })`, the kind's boxes and cones, `k.pop()`). Each builder writes its body into the body kit and its bulbs into the lights kit. A bulb is `k.add(new THREE.OctahedronGeometry(r, 0), color, { emit: 1 })`, 8 triangles (Kit has no octahedron method; `k.ico(r, 0)` is 20 triangles and is not used for bulbs). On `lite` a builder draws at most half the bulbs. Every body builder that stands on the ground (all but `grinalda`) extends its base 0.6 m below its local `y = 0` (a plinth or skirt), so a slope of up to 0.6 m under the footprint shows no gap. Triangle targets per kind (body + bulbs, desktop / `lite`; a node unit test builds each kind with a Kit and asserts it stays at or under its row):

| Kind | Body, desktop / `lite` | Bulbs (8 triangles each), desktop / `lite` | Total, desktop / `lite` |
|---|---|---|---|
| `arvore-natal` | 2 300 / 1 200 (body, plus the lit skin, lit strings, gate glow and star in the lights mesh) | 1 200 / 600 → 9 600 / 4 800 | 11 900 / 6 000 (was 4 600 / 2 400; the 28 m tree of Natal v2 rev. 2; measured 11 804 / 5 988) |
| `contorno-porta-nova` | 300 / 300 (body: two footings, the crown, two rods; the lit crown bars in the lights mesh) | 536 / 268 → 4 288 / 2 144 | 4 588 / 2 444 (measured 4 504 / 2 360) |
| `grinalda` | 60 / 40 | 16 / 8 → 128 / 64 | 188 / 104 |
| `banca` | 300 / 200 | 12 / 6 → 96 / 48 | 396 / 248 |
| `casa-pai-natal` | 600 / 400 | 0 | 600 / 400 |
| `carrossel` | 2 500 / 1 200 | 48 / 24 → 384 / 192 | 2 884 / 1 392 |
| `roda-gigante` | 4 000 / 2 000 | 64 / 32 → 512 / 256 | 4 512 / 2 256 |
| `pista-gelo` | 400 / 300 | 8 / 4 → 64 / 32 | 464 / 332 |
| `bolo-rei-gigante` | 800 / 400 | 0 | 800 / 400 |

Per site, with these targets: avenida 11 956 / 6 528 (the densest), souto (13 garlands) 2 444 / 1 400 (measured 2 444 desktop), republica 11 900 / 6 000 (measured 11 804 / 5 988), porta-nova 4 588 / 2 444 (measured 4 504 / 2 360), municipal (the rink and the cake; the rink moved from the vinha site) 800 / 400 before the rink, to be re-measured with it. A site's total must stay ≤ 30 000 on desktop and ≤ 12 000 on `lite` (the `dress` sites row of Budgets, per site). The model of each Phase 1 kind (dimensions, Kit colour ids, bulb layout, footprint) is the table of the subsection Phase 1 kit builders below. Sizes are model choices, not claims.
- `dressing.js`: `createDressing({ scene, project, heightAt, material, walk, entries, sceneClock, lite, reducedMotion, debug }) -> { update(dt), state, dispose() }`. Phase 5 adds `candidates(pos)`; Phase 7 adds `quietNear(x, z)` (false while no quiet set is in the data); Phase 8 adds cortejos and sky; Phase 10 gives `quietNear` the real rule. `entries` is `calendarLoad` (`main.js`, a promise of calendar entries; until it resolves nothing draws, as festas do). `material` is `marks.material`, the landmarks' material (`main.js` passes it to `buildWayside`). The chunk fetches `data/dressing.json` itself with `assetUrl('data/dressing.json')` (`import { assetUrl } from './data.js'`), once. The walker position is `walk.position` (`{ x, z, yaw }`, scene units).
  - Nothing builds until `walk.state.lanes > 0` (the street layer is in, so the ground below is the drawn paving, not the bare terrain).
  - **Order on a 1 s tick.** (1) Read `sceneClock()`, `setsAt`, `onProps` for each site of the on sets, then `sitesNear` around the walker. (2) **Leave:** every shown site that is not in the `sitesNear` result, or has no on prop, is disposed (no limit per tick). (3) **Rebuild first:** if a shown site's set of on prop indices changed, rebuild it, nearest first. (4) **New:** only if (3) built nothing, build the nearest site that is in the result and not shown. So at most one build or rebuild per tick, a visible site never keeps stale props while a new site waits, and the others wait for the next tick. Phase 1 builds synchronously on the tick; there is no idle callback and no build at walk load.
  - A site builds from its on props only. Each prop is pushed at its own place, as `buildWayside` does per item: `c = project(...propAt(site, prop, lat0))`, `y = walk.standAt(c.x, c.z).y` (the drawn surface a walker stands on, `walk.js`), `k.push({ x: c.x / S, y: y / S, z: c.z / S, ry: ry_kit })`, with `ry_kit` from Frames (`import { S } from './geo.js'`; `S` is world units per metre, 0.25). The Kit works in world metres around the origin. After `build()` the geometry is scaled once, `g.scale(S, S, S)` (as `wayside.js:78` does), so the geometry is in scene units; the mesh stays at the origin with scale 1. `aLid` is filled with −1 as `buildWayside` does. Two meshes: the body (`dress-<site id>`) and the bulbs (`dress-<site id>-lights`). An empty Kit is never built: no on prop, no site; no bulb among the on props, no lights mesh (`mergeGeometries([])` fails, `kit.js` `build`).
  - A shown site rebuilds when its set of on prop indices changes (checked on the tick; e.g. the avenida props end on 2027-01-06), and leaves when none is on. **Dispose rules.** A site that leaves or rebuilds: removes its two meshes from the `dressing` group; calls `geometry.dispose()` on the body and the lights geometry; calls the `off()` of each of its blockers; and **never** calls `material.dispose()` or touches `material.map`, since `material` is `marks.material`, shared with the landmarks and the wayside layer. The `dressing` group's own `dispose()` does the same for every shown site and nothing more. A rebuild disposes the old meshes before it adds the new ones, in the same tick.
  - **Culling.** The merged geometry holds each prop at its scene position (scaled by `S` after `build()`, above), so its bounding sphere is the site's own extent, in scene units, not a sphere about the origin. `dressing.js` calls `geometry.computeBoundingSphere()` once after each `build()` (after the scale) and leaves `frustumCulled` at `true`; it sets neither a manual sphere nor `frustumCulled = false`. The gate asserts, for every built site, that the sphere centre of the body mesh lies within `100 · S` = 25 scene units (100 m) of `siteAt` and that its radius is under `150 · S` = 37.5 scene units (150 m); the longest site, `natal/souto`, spans 180 m, so its radius is about 95 m (23.8 units). A sphere about the origin would sit kilometres from the site and fail both.
  - Lights: the bulbs glow by `aEmit` in the landmarks' material, which is not night-gated (`landmarks.js:305`, `totalEmissiveRadiance += min(vColor.rgb * vEmit * 0.5, vec3(0.8))`; the clamp caps a bulb's glow at 0.8). So the lights mesh is a separate mesh, visible only while `lightsOn(set.lights, entry, ymd, hour)` (D26). A site is 1 call by day and 2 at night when it has bulbs, 1 at any hour when it has none (`natal/municipal`).
  - `castShadow = false`; `receiveShadow = false`. Scene names: group `dressing`, meshes as above.
  - Solid props call `walk.addBlocker` (`solid_r` as a circle `{ x, z, r }`; `solid_wd` as a rectangle `{ x, z, w, d, ry: ry_kit }`; all in scene units, so metres × `S`) when the site shows, and the returned `off()` when it leaves.
  - `state = { sets: [ids], sites: [ids], siteAt: { [site id]: { x, z } }, props: [{ site, kind, x, z, y }], blockers, draw: { calls, tris }, siteTris: { [site id]: tris }, buildMs, lite }`, counted from the visible objects. `siteAt` gives the scene-unit point of the `at` of every site in the data, on or not (`project`), so a gate state can walk to a site before it shows. `props` lists the built props (scene units, `y` the base used). `buildMs` is the last site build time (`performance.now()` around the two `build()` calls), recorded as evidence, not gated (R6). `lite` is the option passed in.
  - `placement()` (test only): for every site of every set in the data, on or not, the solid props as `{ site, kind, x, z, r, w, d, ry }` in scene units, computed with `propAt` and `project`, without building anything. The placement gate reads it.
- `cortejo.js` (Phase 8): `createCortejo({ scene, project, heightAt, lite, reducedMotion })`. One `createFigurePool({ cap: lite ? POOL_LITE : POOL, lite })` (one call; `cortejo.js` sets `receiveShadow = false` and `castShadow = false` on its mesh, since `makePool` turns receive on; it renames the pool mesh `cortejo-figures`, since `createFigurePool` names it `social-figures` and `check-social.mjs` finds pools by that name; the figures are not walk bodies: no `crowdBody`, not under the `people` root, so `shove()` ignores them) and one **dynamic merged props mesh** (one call): each prop is a small template (20–80 triangles) that the CPU writes at its figure's body-fixed point each frame (chest for drums and concertinas, right shoulder for poles, lanterns and rattles, D31). No instancing by kind, so the triangle count is exact. Figures take `y` from `heightAt` samples made when the route is built. Under reduced motion the group stands still at the route's middle.
- Sky (Phase 8): fireworks are bursts of the shared cloud (`getFx().burst('firework', …)`), 120–200 m above the source point. None under reduced motion.
- Outside walk mode (until the map phase): on every tick `dressing.js` sets `group.visible = walk.active` (`walk.js:967`). While `walk.active` is false, `state.draw` is `{ calls: 0, tris: 0 }` and no site is built or rebuilt. Meshes are hidden, not disposed, and blockers stay installed (the walker cannot move in map mode, and the next walk entry finds the same collider). `onExit` of the walk is not used. The 1 s tick does nothing else while hidden; the first tick after the next walk entry runs the full order (leave, rebuild, new).

#### Phase 1 kit builders

Rules for every builder: colours are `PALETTE` ids of `src/models/kit.js` (no hex value); bulbs are octahedra of radius 0.06 m, colour `window`, `emit: 1`; the local frame has +z at the front and y up; the base skirt reaches 0.6 m below `y = 0` for every kind that stands on the ground (not `grinalda`, which hangs); `lite` uses the half-count named in the table. **Kit methods.** Every "cylinder" and every round tier is `Kit.cyl(rTop, rBot, h, seg, color, x, y, z, o)` (top radius first; `kit.js:267`); the tree tiers are `cyl(topR, bottomR, h, 24, …)` with the table's bottom radius as `rBot`. `Kit.frustum(wb, db, wt, dt, h, …)` (`kit.js:360`) is four-sided and is not used. Boxes are `Kit.box`, spheres `Kit.ico(r, 0)`, the cake ring `Kit.lathe`, the gable roof an extruded triangle (the builder may use any Kit method that gives the stated shape). **No daytime glow.** The Kit gives `gold` a default emission of 0.42 (`kit.js:72`, `EMIT`), and the body mesh is not hour-gated, so a body part in `gold` or `glass` would glow by day. Every body part of these builders in `gold` or `glass` is added with `{ emit: 0 }` (the star, the ornaments, the carousel pole, posts and ball, the wheel hub, the cabin windows); only the bulbs glow, and they sit in the hour-gated lights mesh. `S` scaling, `ry_kit` and the position are the job of `dressing.js` (Frames), never of a builder. The sizes are model choices, not claims. One footprint per kind, and it is the `solid_r` or `solid_wd` of the Set `natal` table (the ground that a blocker covers); a part that overhangs it (the wheel ring, a roof) is at 2.7 m or higher above the ground, so a walker (1.7 m) cannot meet it outside the footprint.

| Kind | Footprint | Model (metres) | Colour ids | Bulbs on desktop (`lite`: every second one) |
|---|---|---|---|---|
| `arvore-natal` | circle 7.0 (Natal v2 rev. 2; the model cells here are the first pass, the current model is the Natal v2 look paragraph below) | A plinth cylinder r 3.4, y −0.6 to 0. A trunk cylinder r 0.5, y 0 to 2.5 (12 sides). Five frustum tiers (bottom r / top r / height / base y): 3.5 / 2.4 / 4.5 / 2.0, 2.9 / 1.8 / 4.0 / 5.5, 2.3 / 1.2 / 3.6 / 8.6, 1.7 / 0.7 / 3.2 / 11.5, 1.1 / 0 / 3.2 / 14.2 (24 sides; 12 on `lite`). A star (ico r 0.4, detail 0) at y 17.6, so the top is 18.0 (`TREE_H`, a look choice: no source gives a height). 20 ornaments (ico r 0.2, detail 0), 10 on `lite`, at every 12th bulb position, 0.15 m further out. | plinth, trunk `wood`; tiers alternate `foliageDark`, `foliage`; star `gold`; ornaments alternate `flowerRed`, `gold` | 240 on a helix of 10 turns: bulb `j` (0 to 239) has `t = j/239`, height `2.3 + 14.7·t`, angle `t·10·2π`, radius `R(y) + 0.1`, where `R(y)` is the largest tier radius at that height |
| `grinalda` | none | A wire of 5 boxes (0.04 × 0.04 m; 3 on `lite`) along the sag curve across the local x axis: `w` = `size.w_m` (default 8), ends at y 5.5, `y(u) = 5.5 − 3.2·u·(1 − u)` for `u` from 0 to 1, so the middle hangs 0.8 m lower | wire `iron` | 16 at `u = (j + 0.5)/16`, 0.1 m below the wire |
| `banca` | circle 1.8 | A floor slab 3.0 × 0.8 × 2.0 (y −0.6 to 0.2). Four posts 0.1 × 2.3 × 0.1 at (±1.4, ±0.9). A back wall 3.0 × 2.0 × 0.08 at z −0.96. A counter 3.0 × 0.9 × 0.5 at z +0.75. A roof slab 3.4 × 0.12 × 2.4 at y 2.3. An awning of 6 stripes (0.57 × 0.05 × 0.8) at y 2.2, z +1.2. Three goods boxes 0.4 × 0.3 × 0.4 on the counter. | slab, posts, wall, counter `wood`; roof `maroon`; stripes alternate `white`, `maroon`; goods `flowerRed`, `gold`, `cream` | 12 along the roof front edge: `x = −1.5 + j·(3/11)`, y 2.2, z +1.25 |
| `casa-pai-natal` | circle 2.5 | A slab 4.0 × 0.8 × 3.0 (y −0.6 to 0.2). Walls 4.0 × 2.4 × 3.0 (y 0.2 to 2.6). A gable roof: the triangle (−2.2, 2.6), (2.2, 2.6), (0, 4.2) extruded 3.4 m along z. A door 0.9 × 1.9 × 0.06 at the front; two windows 0.7 × 0.7 × 0.06; a chimney 0.4 × 1.2 × 0.4 at (1.2, 3.0, −0.6). | slab, door `wood`; walls `cream`; roof `maroon`; windows `glass`; chimney `brick` | none |
| `carrossel` | circle 4.5 | A platform cylinder r 4.5, y −0.6 to 0.4 (24 sides; 12 on `lite`). A pole r 0.35, y 0.4 to 3.8. Eight posts r 0.08, height 3.0, at radius 3.8, every 45°. Eight horses (boxes 0.5 × 0.8 × 1.0, long side along the tangent) at radius 3.0, y 0.9 (4 on `lite`). A roof cone r 4.7, height 1.8, base y 3.8 (24 sides; 12 on `lite`). A top ball (ico r 0.3) at y 5.7. | platform `white`; pole, posts, ball `gold`; horses alternate `cream`, `terracotta`; roof `maroon` | 48: 24 at radius 4.6, y 3.75, every 15°; 24 at radius 4.55, y 0.45, every 15° plus 7.5° |
| `roda-gigante` | circle 6 | The ring plane is the local x–y plane (the wheel faces along the heading). Hub at (0, 13.0, 0), a cylinder r 0.6 along z. A ring of radius 11.5 made of 32 boxes (0.3 × 0.3 × 2.4; 16 on `lite`). 16 spokes (0.12 × 11.5 × 0.12, numbered 0 to 15 round the ring; 8 on `lite`: spokes 0, 2, 4 … 14) from the hub to the ring. An A-frame of four legs (0.35 × 0.35 sections, from the pads at (±5.0, 0, ±0.7) to the hub), four pads 1.2 × 0.8 × 1.2 (y −0.6 to 0.2). 16 cabins 1.2 × 1.2 × 1.2 (8 on `lite`) at every 22.5°, centred 0.9 m below the ring point. The ring top is 24.5 m (the "25 m" wheel). The farthest pad corner is 5.75 m from the centre, inside the 6.0 m circle; the ring is 2.7 m or more above the ground wherever it is outside that circle. | ring, spokes, legs `steel`; hub `gold`; pads `granite`; cabins cycle `flowerRed`, `flowerYellow`, `white`, `doorBlue` | 64: one on each ring box (outer face, radius 11.55) and two on each spoke (at 1/3 and 2/3 of its length). On `lite` (32): the bulb of each of the 16 kept ring boxes (ring boxes 0, 2, 4 …, so 16) and both bulbs of each of the 8 kept spokes (spokes 0, 2, 4 …, so 16) |
| `pista-gelo` | rectangle 12 × 20 | A slab 12 × 0.7 × 20 (y −0.6 to 0.1). A rail at y 1.0: four boxes 0.1 × 0.08 m along the edges, and 16 posts 0.12 × 1.1 × 0.12 every 4 m round the edge (8 on `lite`). A hut 3.0 × 2.4 × 1.5 at (0, 0.1, −8.2) with a roof slab 3.3 × 0.1 × 1.8 at y 2.5. | slab `white`; rail, posts `wood`; hut `cream`; roof `maroon` | 8 along the hut roof front edge: `x = −1.4 + j·0.4`, y 2.45, z −7.35 |
| `bolo-rei-gigante` | circle 2 | Four table legs (r 0.1, y −0.6 to 0.78) at radius 1.6. A table top cylinder r 2.0, y 0.78 to 0.9. A cake ring by lathe at y 0.9, profile (r, y): (0.65, 0), (1.85, 0), (1.85, 0.8), (1.6, 0.95), (0.9, 0.95), (0.65, 0.8), 24 sides (12 on `lite`). 12 candied fruits (ico r 0.18, detail 0; 6 on `lite`) on the ring at radius 1.25, every 30°. | legs `wood`; top `white`; cake `terracotta`; fruit cycle `flowerRed`, `gold`, `foliage` | none |

A node unit test builds each kind with a Kit on desktop and on `lite`, and asserts two things: the triangle count is at or under its row of the per-kind table, and the bulb count (octahedra, by position count ÷ 24) is 1 200, 536, 16, 12, 0, 48, 64, 8, 0 on desktop (`arvore-natal`, `contorno-porta-nova`, `grinalda`, `banca`, ...) and half of each on `lite`.

**Natal v2 look (braga-070, from the owner's 2025 video; it replaces the model cells of `arvore-natal`, `banca` and `bolo-rei-gigante` above and adds `arco-natal`).** Source: owner reference video, Braga é Natal 2025; these are look choices, not claims. **Rev. 2 (tree and arch).** The first v2 tree (18 m, r 3.5) was too small against the video, and the generic `arco-natal` was not the real gate; both are replaced. `arvore-natal` (circle `solid_r` 7.0, was 3.5): one smooth dark-green dome-cone from the ground (eight stacked frusta, bottom r 6.5, tip at y 27.2, profile `r0·(1−t)^0.8`), a plinth r 6.4, 12 dark cream strings (6 on `lite`), 20 ornaments (10), a gold star (top 28.1, `TREE_H`), and a gate of two piers (x ±1.9, 4.0 m) and an arch whose front plane is 6.6 m in front of the axis (inside the circle). The lights mesh holds a warm-white skin (emit 0.55), 24 lit vertical strings (12 on `lite`), a lit gate doorway 3.4 m wide, a lit star, 20 gate bulbs (10) and 1 180 bulbs (590) on a 26-turn helix at equal arc spacing (bulb r 0.3 m); so by night it reads as a dense cone of warm-white lights, 13 m across and 28 m high. Placement: the tree stands 1.7 m clear of the Praça's fountain rim, 18 m from its centre (rim 9.3 m + 7.0 m + margin), and 9.5 m or more from the sao-joao find (rule 14); `natal/republica` `at` moves from `[41.55131, -8.42297]` to `[41.551283, -8.422872]` (5.9 m). The `praca-republica` walk pose is re-derived by the pose tool: 75 m from the tree on bearing 160° (`perf/budgets.json`), because a 28 m tree overflows the level phone view at 50 m; the screenshots look up by 0.3 rad. The step-out and approach tests of the gates use 7.0 m. **`contorno-porta-nova`** (kind, no footprint, claim false) replaces `arco-natal`: it outlines the real Arco da Porta Nova (landmark `arco-porta-nova`, model `src/models/arco.js`) with bulbs on both faces, in the model's own frame (x across the 7.9 m gate, +z the richer west face, opening 3.7 m wide to 7.1 m, entablature 8.5 m, pinnacles 12 m, statue 13.5 m): the round arch and its jambs, the outer edges of the piers, the cornice, the two concave pediments and the crest, the statue line, the four pinnacles and four strings up the piers; 268 bulbs per face (134 on `lite`, so 536 and 268), bulb r 0.28 m. Under the opening hangs a crown of gold bars (body, `emit 0`) on two iron rods at 3.6 to 5.1 m, with lit bars and bulbs on both sides; no text glyphs. It is a new site `natal/porta-nova` (anchor the landmark `arco-porta-nova`, `at` the footprint centroid `[41.550238, -8.429338]`, heading 265.9°, the footprint bearing 175.9° turned to face west), one prop `{ kind: contorno-porta-nova, dx 0, dz 0, ry 0, claim: false }`, no `solid_*` (the landmark's own footprint blocks). It stands about 330 m west of the Rua do Souto site, inside the 350 m draw range of a walker on the street. `natal/souto` goes back to 13 garlands (the garland at `dz` −75 returns); the generic arch is dropped, not kept. The old text of the first v2 pass, kept for the record: `arvore-natal` five frusta r 3.5 to y 17.4, 380 bulbs on 16 turns; `arco-natal` 64 bulbs on a generic portal. `banca`: a wooden hut with a maroon pitched roof, red-and-white valance (8 boxes, 4 on `lite`) and red-and-white front posts; the 12 bulbs sit on the eave above the valance. `bolo-rei-gigante`: footprint rectangle 8 × 2.2 (`solid_wd`), a long table with a white cloth on trestles, a red runner, six trays of cut slices (two on `lite`) and the ring cake (outer r 0.98, 12 fruits) in the middle; the data row changes from `solid_r` 2 to `solid_wd` [8, 2.2].

**Chunk byte budget for Phase 1 (≤ 9 000 B gzip).** The estimate, to be replaced by the measure: `dressing-core` 2.0 kB, `dressing-kit-kinds` 0.2 kB, `dressing-kit` 3.6 kB, `dressing` 2.6 kB, about 8.4 kB in all (a guess; Phase 1 records the real sizes in `phase-1.json`). **Measure first.** Before it builds the browser part in full, the agent writes a stub of `dressing-kit.js` with the two largest builders (`arvore-natal`, `roda-gigante`), builds, gzips it by the Chunk budgets command, and extrapolates to the eight builders; the figure goes to `phase-1.json`. If the extrapolated sum passes 9 000 B, the cuts below start at once, not after the full build. All four cuts are acceptable for Natal 2026, because a missing prop states nothing false. Cuts 1 and 2 remove sourced props (`bolo-rei-gigante`, `casa-pai-natal`, both backed by `natal-braga`), so they head the owner's ship-look list; cuts 3 and 4 only simplify two models. If the sum passes 9 000 B, the agent cuts in this order and stops at the first cut that fits: (1) the `natal/municipal` site and the `bolo-rei-gigante` builder (one day only; a data edit and one file section); (2) the `casa-pai-natal` builder and its prop (the source says the Casa stands in the Avenida; a missing hut states nothing false, and the kind returns in a later phase); (3) the carousel horses and posts (a platform, a pole, a roof); (4) the wheel cabins and spokes (a ring on legs). Each cut is a data or builder edit written in `phase-1.json` under `byte_cuts`. If all four cuts leave more than 9 000 B, Phase 1 stops and reports; the limit is not raised.

### Part `mochila`: `mochila-core.js`, `mochila-store.js`, `mochila.js`

Data `data/mochila.json`: `{ v, review, sources, ui: { … Lines }, items: [ … ], badges: [ … ], sights: [ … ] }`. Lines are `{ pt, en, ru, reviewed }` (learn-v1 schema).

- `ui` keys (each a Line; `mochilaErrors` rejects a missing or unknown key): `no_learn` ("Abre o guia de conversação em /play."), `open_book` ("Guia de conversação"), `open_caderneta` ("Abrir a Caderneta"), `open_map` ("Ver no mapa"), `due` ("{n} para rever"), `level` ("Nível {n}"), `years` ("Anos: {list}"), `empty` ("Ainda não tens isto."), `where` ("Onde: {place}"), `visit_line` ("Visita: o progresso não fica guardado"; the same text as the `ui.js` row of Phase 4, here for the detail line), `entry_natal` (Phase 4; HUD hooks). Section titles and slot counts are `ui.js` rows (the table under Content), not `ui` keys.
- One item row with every field: `{ "id": "natal-arvore", "word": { "pt": "a árvore de Natal", "en": "Christmas tree", "ru": "рождественская ёлка", "reviewed": false }, "gloss": Line, "sentence": Line, "source": "natal-braga", "how": "look", "set": "natal", "prop_kind": "arvore-natal", "years": true, "icon": "tree" }`. `how` is one of `mission` (with `mission`), `errand` (with `errand`), `game` (the azulejo), `look` (with `set` and `prop_kind`), `taps` (with `taps`: 3 or 7), `festas-daily` (with `daily`); `years` is the `grant` rule; `source` is null for an item that states no fact.
- Icons: `icon` names a key of `ICONS` in `src/mochila-icons.js` (new, Phase 3): one inline SVG string per key, 24 × 24 view box, a single `path` with `stroke="currentColor"`, `fill="none"`, stroke width 1.75, the style of `hud.js` `ICONS`. Phase 3 draws them by hand; no image file and no download. Finds, stamps, badges and an empty slot use the keys `find`, `stamp`, `badge`, `empty`; a pet slot draws the pet's coat colours on the `cat` or `dog` key; a postcard slot shows the landmark photo (`landmarks.json` `image`) or the `postcard` key for a sight.

```text
// src/mochila-core.js (pure)
import { VISIT_M } from './festas-core.js';                                   // 40 m, the postcard radius
export const SAVE_KEY = 'braga-mochila-v1', DAY_SORTE_MAX = 15, NIGHT_SHIFT_H = 8, LEVEL_DAYS = [1, 3, 7];
export function readMochilaSave(raw) -> { save, bad }
export function stroke(save, petId, ymd) -> { point, level, levelUp }          // point: first stroke of that pet on that ymd
export function levelOf(d) -> 0 | 1 | 2 | 3                                     // d >= 7: 3; >= 3: 2; >= 1: 1
export function nightYmd(date) -> ymd                                           // lisbonDay(date − 8 h).ymd (D30)
export function hash01(i, seed) -> number                                      // [0, 1), the carrier hash (Part `sorte`)
export function sorteTap(save, nightYmd, year) -> { gained, n, best, milestone } // given taps only; milestone 3 | 7 | 15 | null, once per night day
export function grant(save, itemId, ymd, year) -> boolean                       // see below
export function visit(save, placeId, ymd) -> boolean                           // true on the first visit only
export function mochilaModel({ doc, save, caderneta, learn, petsDoc, festasDoc, landmarks, ymd }) -> model
export function badgesFor(model) -> [{ id, have }]
export function mochilaErrors(doc, ctx) -> string[]
```

- festas-core's distance constants are imported where a rule shares them, never copied: `VISIT_M` (40, postcards), `PERSON_M` (12, pets from mission people), `SACRED_M` (60, the religious rule of `dressing-check.js` and `martelinho.js`). Rev. 1 redefined them.
- `grant(save, itemId, ymd, year)`: an item whose data row has `years: true` keeps `{ first, years: [...] }` and returns true when `year` is new; an item with `years: false` keeps `{ first }` and returns true only the first time. `year` is ignored for it.
- `sorteTap` updates `sorte.day` (a new `nightYmd` resets `n` to 0), adds 1 when `n < DAY_SORTE_MAX`, and updates `years[year].total` and `years[year].best = max(best, n)`. At the cap it returns `gained: false`.
- `caderneta` is the output of `cadernetaModel` (`festas-core.js`), built by the Caderneta's own readers. Those readers are private to `installCaderneta`, and its `model()` is null before the first open. So Phase 3 adds `buildModel() -> Promise<model>` to the object `installCaderneta` returns: the body of `open()` up to `cadernetaModel(…)`, with no render, factored out and used by `open()` too. `learn` is `learn.summary()` or null. So the Mochila parses no festas or learn save itself.
- `model = { books: [...], items: [{ id, have, n, years, from }], finds: [{ set, id, have }], stamps: [{ set, years, quiz }], friends: [{ id, d, level }], places: [{ id, have, kind }], words: { total, have, byCat } | null, badges: [...] }`.
- `mochila.js`: `installMochila({ hud, city, mountTool, docLoad, wallNow, isVisit, cadernetaModel: () => cadernetaLoad.then((c) => c?.buildModel() ?? null), learn: () => learn, petsDoc: () => petsDocLoad, onEvent, openCaderneta: () => cadernetaLoad.then((c) => c?.open()), openPhraseBook: () => learn?.openBook() }) -> { open(section?), model(), words(), dispose() }`. Every source is a getter, since learn and the Caderneta load later than the Mochila (`main.js`: learn is created with the missions chunk on `/play` only). It builds the body on each `open`, as the Caderneta does. With no learn (on `/`, or before the first walk), Palavras shows the category rings at 0 with the line "Abre o guia de conversação em /play." and no button. `learn.openBook` is added by hud-one (`hud-one-v1.md`, Content joins).
- `words()` gives `[{ key, line }]` for the words that the Mochila knows and learn may not: the coat words of met pets that are not glossary entries (none today: every coat word is one, Words by category) and the souvenir words. Keys are `m:<item or word id>`, so they never meet festas' `f:` and `w:` keys. Learn pulls them through hud-one's `festasWords` option; no learn contract changes: `main.js` passes `festasWords: () => [...(festas?.words() ?? []), ...(mochila?.words() ?? [])]` and calls `learn?.syncWords()` when the Mochila model changes. `byCat` rule for fed keys (new in v3; hud-one has none): a fed line that maps to a `g:` key counts under that entry's `cat`; a fed key that stays `f:`, `w:` or `m:` counts in no category and not in `total`.
- DOM: `section.mo-sec[data-sec]` with an `h3`; `ul.mo-grid`; `button.mo-slot[data-id][aria-pressed]`, at least 64 × 64 px, with an inline SVG icon and a count; `div.mo-detail[role="status"]` under the grid: the pt word with its article, the gloss, one sentence, the source link, Ouvir, and one button when the item opens something. Columns: 4 on phone-p, 6 on phone-l and tablet, 8 on desktop.
- The postcard tick lives in `src/play3-walk.js` (Phase 4, part `mochila`, small, lazy): `createPlay3Walk({ walk, hud, project, landmarks, sights, store, sceneClock, wallNow, isVisit, dressingDoc, ui, getFx, onEvent }) -> { update(dt), looked(id), dispose() }`. Every 0.5 s it tests the walker against the landmark centres and the `sights` points (`VISIT_M`), calls `visit` through the store (not in a visit), says the toast line, and bursts at a non-religious landmark. It also says the walk-entry line (HUD hooks) and, from Phase 11, takes `looked(id)` for in-season souvenirs.

### Part `words`: `learn-core.js`, `learn.js`, `data/learn.json`

- Every glossary entry (the 22 of learn-v1 and the 95 new) gets `cat`, one of `rua`, `cidade`, `lojas`, `comida`, `animais`, `festa`, `natureza`. The 22 existing entries: `lojas` for the 15 with a `poi` bind (café … supermercado); `rua` for `esplanada`, `candeeiro`, `guarda-sol`, `mesa`; `natureza` for `arvore`; `cidade` for `se` and `arco`.
- New `bind` keys, each with one source and one owner (no other kind is allowed; `check-learn` rejects an unknown key):

| Bind key | Values | Source in the code | Provider owner | Rank |
|---|---|---|---|---|
| `road` | `['Rua', 'Avenida', 'Praça', 'Largo', 'Travessa', 'Campo', 'Rossio']` | the first word of the `t.name` of the nearest `data/roads.json` feature within 6 m of the walker | `main.js` static provider | 1 |
| `area` | `['waves', 'net']` | the walker inside a `data/streetscape.json` `areas` polygon whose pattern (`streetscape.js` `CALCADA`) is waves or net | `main.js` static provider | 1 |
| `wayside` | `['cross', 'shrine']` | `data/churches.json` `wayside` (`t`), as `wayside.js` reads it | `main.js` static provider | 0 |
| `monument` | `[ids]` | `cities/braga.json` `monuments` | `main.js` static provider | 0 |
| `pet` | `[breed ids]` or `['cat']` | the shown residents of `pets.js` | `pets.candidates` | 0 |
| `coat` | `[colour or pattern ids]` | never a Look target: the pet card calls `learn.meet(id)` for the coat words of the pet it shows | `pets.js` | — |
| `decor` | `[prop kinds]` | the props of the shown sites with that `kind` | `dressing.candidates` | 0 |
| `cortejo` | `[role ids]` | the figures of the drawn cortejo with that role | `dressing.candidates` | 0 |
| `sky` | `['fireworks']` | a firework burst alive | `dressing.candidates` | 2 |
| `ambient` | `['rain', 'snow', 'fog', 'night']` | `life.weather.name`; `night` when `sceneClock().hour` ≥ 21 or < 6 | `main.js` static provider | 2 |
| `menu` | `[poi kinds]` | not a Look target: see the `menu` rule | `learn.js` | — |
| `meet` | `true` | not a Look target: one named call of `learn.meet(id)` (`sorte`: the first given tap) | the caller named in the word table | — |

- **One binding path for props (Rev. 5).** A word reaches a prop only through the glossary entry's `bind.decor` (or `bind.cortejo` for a role): `dressing.candidates` emits one candidate for each shown prop whose `kind` is in some entry's list. A prop row in `data/dressing.json` has no `word` field (`dressingErrors` rule 7). The kind `banca` is used only by the set `natal` (San João uses `banca-sj`), so "decor `banca`" is unambiguous and needs no set test. Example entry of `data/learn.json` (the existing shape of `glossary`, plus `cat` and `bind`): `{ "id": "mercado-natal", "article": "o", "word": "mercado de Natal", "cat": "festa", "line": { "pt": "o mercado de Natal", "en": "Christmas market", "ru": "рождественский рынок", "reviewed": false }, "note": null, "bind": { "decor": ["banca"] } }`. A prop kind with no entry (a garland, a stand-in) has no word. The Phase 5 review checks the rule against `check-learn` and `dressing.candidates`.
- `buildCandidates({ …, extra })`: `extra` is a list of `{ id, x, z, rank }` from providers, `x` and `z` in scene units (the units of `project()`, as the built layers); an unknown glossary id is dropped. `rank` comes from the bind key (the table), never from the entry. `pickNearest` compares `rank` first, then distance, so a ground word shows only when no object is in the cone.
- One anchor, one word: no two entries bind the same landmark, monument, prop kind or role. `check-learn` asserts it, since `pickNearest` breaks ties by distance, then glossary order (`learn-core.js`), and the second word could never show. `o monumento` binds every landmark id of category other than `street` that no other entry binds; `check-learn` asserts that each such landmark has exactly one word.
- `createLearn({ …, providers: [fn], onLook })` (the option `festasWords` of hud-one stays as it is). A provider is `fn(pos) -> extra[]`. The dressing and pets chunks load after learn or before it, so `learn` also gets `addProvider(fn) -> off`; `main.js` calls it when each chunk resolves and when learn resolves, for the parts already loaded. `onLook(id)` is called by `openCard` after a Look (not from the phrase book) with the glossary id; `main.js` passes `(id) => play3Walk?.looked(id)` (Phase 11).
- `menu` words: a POI card shows the entry and, under it, the next word of that POI kind's `menu` list that is not in the save, and `learn.meet`s it. One new food word per Look. So ten cafés teach ten words.
- `learn.summary() -> { total, have, due, byCat: { [cat]: { total, have } }, errands: { [id]: { passes } } }`: `total` and `have` count `g:` keys of the glossary only (phrases are not words); `errands` copies `save.errands[id].passes` (`learn-core.js`), so the Mochila reads the `galao` pass without the learn save. `learn.meet(id) -> boolean` adds `g:<id>` with no card. Both join the `api`, with `addProvider`; hud-one adds `syncWords` and `openBook`.
- The store, the Leitner boxes, the review screen and the save do not change.
- On `/` there is no learn (`main.js` creates it in the missions chunk of `/play`): no Look, no `meet`, no phrase book. Pets and the dressing work without it.

### Part `pets`: `pets-core.js`, `pets.js`, `data/pets.json`

Data `data/pets.json`: `{ v, review, sources, ui: { liked, purr, wag, shy, closer, level, days }, breeds: [ { id, species: 'cat' | 'dog', label: Line, word: { m, f } /* glossary ids; a breed word with no feminine form repeats it */, shape: { h, len, leg, ears, tail, coat, snout } } ], residents: [ { id, name, sex: 'm' | 'f', breed, coat: { base, second, pattern }, collar, at: [lat, lon], home_m: 4, perch_m: 0, pose: 'sit' | 'lie' | 'loaf' | 'stand', shy: false } ] }`. `liked`, `purr`, `wag` and `shy` are `{ m: Line, f: Line }` (the article by sex); the others are one Line. `perch_m` is the height of the pet's feet above the drawn ground, in metres: the pet's `y` is `walk.standAt(x, z).y + perch_m × S`; 0 on the ground, on a step or lying. `mimi` has 1.1 (the sill); the two bench cats `nata` and `lua` have 0.45; every other resident 0. The home circle and `walk.free` apply to the ground point under the pet. Section titles such as "Amigos" are `ui.js` rows, not pet lines.

Coat enums (fixed; `petsErrors` rejects any other value): `base` and `second` are colour ids `preto`, `branco`, `cinzento`, `laranja`, `castanho`, `fulvo` (`second` may be null for `plain`); `pattern` is `plain`, `stripes`, `patches`, `tuxedo`, `calico`, `points` or `socks`. Every colour id and the pattern words `tigrado` (stripes), `malhado` (patches) and `tricolor` (calico) are glossary entries (`coat` bind); `tuxedo`, `points` and `socks` have no word.

```text
// src/pets-core.js (pure)
import { PERSON_M } from './festas-core.js';                                  // 12 m from mission people
export const STROKE_M = 1.8, NOTICE_M = 6, SHOW_M = 60, SHY_SPEED = 3, SHY_M = 5, FIND_M = 6, PET_GAP_M = 4, COME_STOP_M = 1.2, PET_REST_S = 8;
export function petsErrors(doc, ctx) -> string[]
export function step(pet, walker, dt, rnd) -> pet        // rest → notice → calm → greet; shy → away → rest; friend → come
export function clampHome(pet, x, z) -> [x, z]           // every state: inside the home circle
export function nearest(pets, walker) -> { pet, d } | null
export function shown(pets, walker, cap) -> pet[]       // within SHOW_M, nearest first
```

- `petsErrors(doc, ctx)`, `ctx = { people: [[lat, lon]], finds: [[lat, lon]], glossaryIds }`: ids unique; breed exists; at most 24 residents; each `at` at least `PERSON_M` from every mission person, `FIND_M` from every festa find, `PET_GAP_M` from every other pet; `home_m` ≤ 6; every breed `word.m` and `word.f` and every coat word is in `glossaryIds` (so Phase 6 needs Phase 5); the coat enums above.
- One `InstancedMesh`, one geometry: a **parametric quadruped** of 12 boxes (body, neck, head, snout, two ears, four legs, two tail parts), 144 triangles. Per instance: `iShape` (leg length, body length, ear drop, tail lift), `iAnim` (phase, pose blend, wag, walk), `iLook` (second colour and pattern id), `instanceColor` (base coat). The vertex shader scales each part by `aPart` and `iShape` and plays the pose; the fragment shader paints socks, bib, tuxedo, points, stripes and patches from `aPart`, the local position and the pattern id. One program, one draw call, no shadow.
- Capacity: 8 on `lite`, 16 else. Only residents within 60 m of the walker are written. State runs at 4 Hz on the CPU. The program compiles during the walk load (`renderer.compile` on the pets mesh, hidden), so the first pet in view costs no frame (R6).
- Behaviour: `rest` (the authored pose); `notice` (turns to the walker inside 6 m); `calm` after the walker stands or walks slowly for 1 s (then the action shows: the pet chooses); `greet` for 2.5 s after a stroke; `away` for a shy pet when the walker runs at it (up to 3 m away); `come` for a friend of level 2 or more (walks toward the walker and stops at `COME_STOP_M` from the walker). In every state the pet stays inside its home circle (`clampHome`, `home_m` ≤ 6) and on `walk.free` cells; a target outside the circle stops at its edge. There is no follow (D33). Level 3 changes only the look: the pet runs to greet at a trot.
- `createPets({ scene, project, heightAt, walk, hud, store, doc, lite, reducedMotion, learn: () => learn, quietNear, isVisit, wallNow, getFx, getAudio, onEvent, ui }) -> { update(dt), candidates(pos), state, dispose() }`; `state = { shown, draw: { calls, tris } }`.
- A stroke calls `store.update((s) => stroke(s, id, lisbonDay(wallNow()).ymd))` (not in a visit), opens `pet-card` on the first meeting, calls `learn().meet(word)` and `meet` for the coat words, and shows the note or toast. Hearts are one burst of 12 points (`getFx().burst('hearts', …)`). The purr is `getAudio().play('purr')`.
- Quiet (D25): while `quietNear(petX, petZ)` is true the pet shows no action, no hearts and no purr, and a tap on it does nothing.
- `walk.onTap`: the module projects its shown pets to the screen and takes the nearest inside 36 px. In range it strokes; from 1.8 m to 8 m it says "Chega mais perto".

### Part `sorte`: `martelinho.js` (rules in `mochila-core.js`)

- `createMartelinho({ scene, people: () => life?.street?.built?.people ?? null, walk, hud, store, sceneClock, wallNow, isVisit, earn, entries, landmarks, avoid, quietNear, getFx, getAudio, lite, reducedMotion, onEvent, ui }) -> { update(dt), state, dispose() }`.
- On when the set `sao-joao` is on (scene clock) and `sorte.off` is false. Writing needs `earn('sao-joao')` and no visit (D24).
- Carriers: a crowd slot `i` of kind 0 (adult) or 3 (shopper) carries a hammer when `hash01(i, nightSeed) < share`. `hash01(i, seed) -> [0, 1)` is a pure function of `mochila-core.js`: `h = imul(seed ^ imul(i + 1, 0x9E3779B1), 0x85EBCA6B); h ^= h >>> 13; h = imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 4294967296` (`imul` is `Math.imul`; node tests pin three values). `nightSeed` is an integer yyyymmdd: the scene's night day, `hour < NIGHT_SHIFT_H ? addDays(ymd, −1) : ymd` for the scene clock `{ ymd, hour }` (the rule of D30 on the scene clock). So the carriers change each night; `share` is 0.3 in the window and 0.6 inside the `peak`. Kinds 1, 2 and 4 (child, elderly, cyclist) never carry (D17), so on `lite`, where every kind is drawn as an adult, a drawn hammer is always on a tappable carrier. **Who carries (Rev. 5.1).** Only a walker that `people.near` returns carries: a *drawn, moving* walker. A walker that is not drawn (the cap bites on `lite`, the frustum or the radius culls it, `place()` just re-seated it) carries no hammer, gives no tap and takes none, so a hammer on screen is always on a person who can answer. The people who stay (crowd spots, stalls) are never carriers. **Slot and re-seat rule.** The carrier flag is a pure function of the slot: `hash01(i, nightSeed) < share`, so it is deterministic and does not change when the slot is re-seated. The rest is keyed on the pair `(i, gen)`: `place(i)` adds 1 to `gen[i]`, so a person who re-seats elsewhere is a new person with no rest, and the 60 s rest and the "never the same slot twice in a row" rule both compare `(i, gen)`, not `i`. A slot that is reused for another walker therefore never inherits the rest of the walker that left.
- Hammers in the crowd: the carriers within 25 m (from `people.near`), at most 12 on `lite` and 24 else, drawn by one dynamic merged mesh (40 triangles each) at the body-fixed shoulder point (D31). This works the same for shader-animated walkers and for the rigged models within 35 m (`people.js` `MODEL_NEAR`), since both share the walker's position and heading.
- Give: target = the nearest carrier within 2.2 m and 60° of the facing; a 60 s rest per slot; never the same slot twice in a row. On H: a 0.4 s arc of one hammer mesh above the target's head, a squeak, sparkles, the toast, `sorteTap`. The target does not hop (there is no per-walker animation hook); the sparkles rise from it.
- Get: a carrier that passes within 1.2 m while the walker stands or walks (not running, not riding, no sheet open, no mission run), at most once in 20 s. Feedback only; no point (D30).
- Never inside `SACRED_M` of a `religious` landmark centre or a festas `avoid` point, and never while `quietNear` is true or a quiet set is on.
- Milestones of one night day (D30): 3 gives the souvenir `martelinho` with the year; 7 gives `manjerico`; 15 sets `best` to 15, which gives the badge of that year. The day cap is 15. The first given tap calls `learn().meet('sorte')`.
- Look: no recoil, no "pow". Words: D17.

### Shared modules (D35)

- `src/play3-fx.js` (Phase 4; the postcard burst is its first user, Phase 7 hearts, Phase 8 fireworks, Phase 9 sparkles at a tap): `createPlay3Fx({ scene, reducedMotion, lite }) -> { burst(kind, x, y, z), update(dt), state, dispose() }`. One `Points` cloud with a fixed pool (256 points), visible only while a burst lives; `kind` is `hearts`, `sparkles` or `firework`. Under reduced motion `burst` does nothing. `state.draw` is `{ calls: 0 | 1, tris: 0 }`.
- `src/play3-audio.js` (Phase 7): `createPlay3Audio() -> { play(cue, { gain = 1 } = {}), dispose() }`, `cue` is `purr` (Phase 7), `bombo` (Phase 8), `squeak` (Phase 9). WebAudio oscillators and noise, no file. Muted until the first user gesture; muted while the page is hidden.

### Analytics

New `emit` names (`events.js` keeps its seven keys; `stop` carries the id): `mochila_open` (Phase 3, `stop` = the section or null), `place_visit` (Phase 4, `stop` = the place id), `pet_stroke` (Phase 7, `stop` = the pet id), `sorte_tap` (Phase 9, `type` = `give`). Each phase that adds a name documents it in the `events.js` header and `scripts/events.test.mjs`. `dress` emits nothing. No event in a quiet set.

## Content

**Status rule.** V means: the page was read, and the quoted claim stands on the page. P means a page whose claim is not checkable on the page itself (`wiki-sao-joao` carries a "no sources" tag; a local blog). `wiki-semana-santa` is V as read on 2026-11-30: the quoted sentence ("artisticamente decorada por arcos de rua, pendões, painéis e outdoors") is on the page and no "no sources" tag was seen. A Wikipedia page is V only on those two conditions. Phase 0 checks the tag again for both pages; a page that carries one moves to P (R12), and the Phase 10 review then needs an official source for the street decoration.

All pt text below is a draft, `reviewed: false`, pt-PT AO90. `ru` is drafted by the builder. **Rule for text not written here (Rev. 5).** The 95 glossary lines, the 12 souvenir rows, the 10 badges and most `ui` strings are not authored in this file. Their phases (2 and 5) author them in their own reviewed sections. Until then a builder may draft only by this rule: every Line has `reviewed: false`; `ru` is a literal translation of the pt line; a glossary `line.en` is the gloss in the Words table; `sentence` is null; `note` is null unless a `sources` row backs it (a `note` that states a fact needs one); a souvenir takes its word and gloss from the Souvenirs table, with `sentence` null; a badge title is its name in the Badges list. Facts marked V were read on 2026-11-30 by the research pass for this spec; two pages were read a second time by the author (natal.braga.pt, semanasantabraga.com/programa/procissoes/). Phase 0 reads every URL again before a row enters a data file.

### Sources

| id | URL | Status | Backs |
|---|---|---|---|
| `natal-braga` (exists in festas) | https://natal.braga.pt/ | V | "De 1 de dezembro de 2026 a 10 de janeiro de 2027"; "O Mercado de Natal e a Casa do Pai Natal estão na Avenida Central de 1 de dezembro a 6 de janeiro"; "com o carrossel e a roda gigante; a árvore de Natal está na Praça da República e a pista de gelo no Campo da Vinha"; the giant bolo-rei "12 de dezembro, na Praça Municipal" (the festas `bolo-rei` sentence; Phase 0 finds it on this page again or the `natal/municipal` site leaves the data, R12); Parada de Natal, centro histórico. **It backs no sentence about the Rua do Souto, lit streets in general, or garlands (D29)**; the `braga-e-natal` calendar row cites it for lights on the Avenida Central, and Phase 0 reads the page again for that sentence and for any other street, and only a found quote changes this row |
| `sj-luz` | https://saojoaobraga.pt/event/faca-se-luz-2026/ | V | "o acender das luzes das ornamentações que dão cor às ruas da cidade"; 17 June 2026, 22h00, Avenida Central |
| `sj-n24` | https://saojoaobraga.pt/2026/06/24/milhares-viveram-a-maior-noite-do-ano-sao-joao-de-braga-fez-se-entre-tradicao-musica-e-alhos-porros/ | V | "Por entre martelos, manjericos e alhos-porros, os bracarenses e visitantes percorreram as ruas da cidade"; "os Grupos de Bombos, Grupos de Zés P'reiras, Gaiteiros, Gigantones, Cabeçudos e Grupos Folclóricos deram vida às ruas e praças de Braga"; fireworks from the Picoto at 01h00 |
| `sj-brochuras` | https://saojoaobraga.pt/wp-content/uploads/2026/07/Brochura_Sao_Joao_Braga_2025.pdf | V | the 2025 brochure; Phase 0 adds the 2019, 2023 and 2024 brochures as rows `sj-brochura-2019` … with their own URLs. Quotes: the cortejo names (Histórico, Gigantones e Cabeçudos, Etnográfico, Abertura, Rusgas, Sanjoanino); "noitada de São João onde as marteladas e os alhos porros não faltam" (2019); the cascata: "A figura de São João Baptista, a água e as tradições de São João são indispensáveis" (2024); "01H00 — MONTE PICOTO FOGO DA PONTE" (2025) |
| `sj-farturas` | https://saojoaobraga.pt/2026/06/22/churraria-yolanda-e-a-fartura-das-festas-de-sao-joao-de-braga-2026/ | V | "doze roulotes de farturas" |
| `sj-programa` | https://www.saojoaobraga.pt/programa/todo-o-programa/ | V | the closing fireworks on the Avenida Central, 24 June 2026, 23h30 (the `sao-joao` 2026 row of `data/calendar.json` read this page; Phase 0 reads it again) |
| `wiki-sao-joao` | https://pt.wikipedia.org/wiki/Festa_de_S%C3%A3o_Jo%C3%A3o_em_Braga | **P** in `dressing.json` (the page has a "no sources" tag; festas keeps its own rating) | "A cidade é extensamente decorada, desde as mais importantes ruas do centro histórico …"; concertina and cavaquinhos. Backs no `claim` prop; it may be a set's `sources_for_streets` only together with `sj-luz` |
| `ss-procissoes` | https://semanasantabraga.com/programa/procissoes/ | V | farricocos "com grosseiras vestes de penitência, descalços e encapuçados", "uns empunhando matracas e outros alçando fogaréus"; Ecce Homo "Quinta-feira Santa, 21h30, sai da igreja da Misericórdia"; Enterro "Sexta-feira Santa, 21h30, sai da Sé catedral"; "As matracas dos farricocos vão silenciosas" |
| `wiki-semana-santa` | https://pt.wikipedia.org/wiki/Semana_Santa_de_Braga | V | "artisticamente decorada por arcos de rua, pendões, painéis e outdoors"; who walks in the Enterro |
| `visitbraga-monumentos` | https://visitbraga.travel/highlights/monumentos/ | V | the official list of monuments (gap table) |
| `webraga-martelinhos` | https://webraga.pt/blog/o-sao-joao-as-suas-origens-pagas-e-os-martelinhos/ | **P** | "cada martelada deve ser levada a bem, e vista como um desejo de boa fortuna" — a local blog; stays out of the data (D18) |

festas already has `sj-cortejo`, `sj-cascatas`, `ss-brochure` and `natal-braga` (`data/festas.json` `sources`). The rows above sit beside them in `data/dressing.json` and `data/mochila.json`; none replaces a festas row. `wiki-cascata` (rev. 1) is dropped with the cascata (D22). The `sources_for_streets` of the set `sao-joao` is `sj-luz` ("as ornamentações que dão cor às ruas da cidade").

Not found in any source read (status U; nothing in v3 states them): a tap "on the head" in official text; the manjerico with a paper flower and a verse, for Braga; named streets for the São João arches; sardines, caldo verde or broa in an official Braga programme; fireworks at midnight (the official hour is 01h00); "marchas" in Braga; a public presépio; rabanadas; a band or a choir in the two processions; purple drapes; any 2027 date for São João, Semana Santa or Braga Romana; the itinerary of either procession; the height of the tree.

### Pets

Breeds (`shape` values are model sizes, not text claims; `h` is the shoulder height in metres):

| Breed id | Species | Label on the card (`label` Line) | Glossary word (`word`) | h | Body | Ears | Tail | Coat |
|---|---|---|---|---|---|---|---|---|
| `gato` | cat | o gato / a gata | `gato`, `gata` (by sex) | 0.24 | short | prick | long, up | short |
| `podengo` | dog | o podengo | `podengo` | 0.45 | lean | prick, large | sickle | short |
| `castro-laboreiro` | dog | o cão de Castro Laboreiro | `cao`, `cadela` | 0.58 | strong | drop | down | short |
| `serra-da-estrela` | dog | o cão da Serra da Estrela | `cao`, `cadela` | 0.68 | heavy | drop, small | down, hook | long |
| `cao-de-agua` | dog | o cão de água | `cao-de-agua` | 0.52 | square | drop | curl | curly |
| `rafeiro-alentejo` | dog | o rafeiro do Alentejo | `cao`, `cadela` | 0.72 | heavy | drop | down | short |
| `perdigueiro` | dog | o perdigueiro | `perdigueiro` | 0.54 | square | drop, long | short | short |
| `barbado` | dog | o barbado da Terceira | `cao`, `cadela` | 0.52 | square | drop | curl | long |
| `teckel` | dog | o teckel | `cao`, `cadela` | 0.22 | long, short legs | drop, long | down | short |
| `labrador` | dog | o labrador | `cao`, `cadela` | 0.56 | strong | drop | otter | short |
| `rafeiro` | dog | o rafeiro (a mixed-breed dog) | `rafeiro` | 0.40 | middle | half drop | up | short |

The card title is the glossary word; the breed label is a second line. A breed with no glossary word of its own teaches "o cão" or "a cadela". In `data/pets.json` every `word` is `{ m, f }`: `gato` is `{ m: "gato", f: "gata" }`, `castro-laboreiro` is `{ m: "cao", f: "cadela" }`, `podengo` is `{ m: "podengo", f: "podengo" }`.

The card's coat line names the base colour word and, for stripes, patches and calico, the pattern word ("cinzento, tigrado"); both are `learn.meet` on the first meeting.

Residents (20). Exact `at` values are picked in Phase 6 by one rule: start at the zone's anchor (the landmark point, or the named street's middle node in `data/roads.json`), take the nearest point on a footway or pedestrian centreline of `data/roads.json` that is `walk.free` and passes every `petsErrors` rule, and record it with its source way id. A check-hud run proves each point `walk.free`. Every dog wears a collar, so no dog reads as a stray. Coat is `base / second / pattern` (enums under Part `pets`).

| id | Name | Sex | Breed | Coat | Zone (anchor) | Pose | Shy |
|---|---|---|---|---|---|---|---|
| `tareco` | Tareco | m | gato | castanho / preto / stripes | Arco da Porta Nova, within 40 m of the walk start | loaf on a step | no |
| `mimi` | Mimi | f | gato | branco / laranja / calico | Rua Dom Diogo de Sousa | sit on a sill, 1.1 m | yes |
| `farrusco` | Farrusco | m | gato | preto / — / plain | Rua do Souto, west | sit | no |
| `nata` | Nata | f | gato | branco / — / plain | Rua do Souto, east | sit on a bench | yes |
| `riscas` | Riscas | m | gato | cinzento / preto / stripes | by the Sé, north side | lie on a step | no |
| `pantufa` | Pantufa | f | gato | preto / branco / tuxedo | Jardim de Santa Bárbara | lie | no |
| `bolacha` | Bolacha | m | gato | laranja / — / plain | Praça da República, by the Arcada | sit | no |
| `lua` | Lua | f | gato | branco / castanho / points | Avenida Central, the garden | sit on a bench | yes |
| `tigre` | Tigre | m | gato | laranja / castanho / stripes | Parque da Ponte | sit | no |
| `mel` | Mel | f | gato | laranja / branco / patches | Bom Jesus, the stairs | sit on a step | yes |
| `piloto` | Piloto | m | podengo | fulvo / branco / patches | Rua do Souto, by a café terrace | sit | no |
| `bolinha` | Bolinha | f | rafeiro | castanho / branco / socks | by the Arco da Porta Nova | lie | no |
| `fiel` | Fiel | m | castro-laboreiro | castanho / preto / stripes | by the Sé, west front | lie | no |
| `estrela` | Estrela | f | serra-da-estrela | fulvo / — / plain | Jardim de Santa Bárbara | sit | no |
| `pipoca` | Pipoca | f | cao-de-agua | preto / — / plain | Avenida Central | stand | no |
| `bobi` | Bobi | m | rafeiro-alentejo | branco / castanho / patches | Praça da República | lie | no |
| `faisca` | Faísca | m | perdigueiro | fulvo / — / plain | Parque da Ponte | stand | no |
| `salsicha` | Salsicha | f | teckel | castanho / — / plain | by the Theatro Circo | sit | no |
| `max` | Max | m | labrador | preto / — / plain | Bom Jesus, the top terrace | sit | no |
| `trovao` | Trovão | m | barbado | cinzento / — / plain | Sameiro | lie | no |

Pet lines (`data/pets.json` `ui`; `{o}` is the article by sex, "O" or "A"; ru drafted by the builder in Phase 7):

| Key | pt | en | ru |
|---|---|---|---|
| `liked` | {o} {name} gostou. Carinho +1 | {name} liked that. Carinho +1 | {name} понравилось. Ласка +1 |
| `purr` (cat) | {o} {name} ronrona. | {name} purrs. | {name} мурлычет. |
| `wag` (dog) | {o} {name} abana a cauda. | {name} wags its tail. | {name} виляет хвостом. |
| `shy` | {o} {name} assustou-se. Chega devagar. | {name} got a fright. Come slowly. | {name} испугался. Подходи медленно. |
| `closer` | Chega mais perto. | Come closer. | Подойди ближе. |
| `level` | Amizade: nível {n} | Friendship: level {n} | Дружба: уровень {n} |
| `days` | Dias juntos: {n} | Days together: {n} | Дней вместе: {n} |

A breed card may carry one fact sentence only with a V source (for example the standard on cpc.pt); the draft has none.

### Words by category

New glossary entries: **95**. With the 22 of learn-v1 the total is **117** (G3, Phase 5). The table gives the pt word with its article, the en gloss and the bind (Part `words`, the bind table). Words that festas already teach (`o martelinho`, `o alho-porro`, `a concertina`, `a rusga`, `o farnel`, `o Bolo-Rei`, `as luzes`, `a feira`, `o mercado`, `o pudim`, `o elevador`, `a cidade`, `o miliário`, `a fonte`, `o museu`, `as termas`; `data/festas.json` finds and `words`) are not glossary entries, except `o museu`, which learn-v1 already has; they keep one card through `feedWords`. A prop kind or role whose word is a festas word has no glossary entry, so no Look candidate.

| Category (new / with learn-v1) | Words (pt — en · bind) |
|---|---|
| `rua` (9 / 13) | a rua — street · road `Rua`; a avenida — avenue · road `Avenida`; a praça — square · road `Praça`; o largo — small square · road `Largo`; a travessa — lane · road `Travessa`; o campo — field, an old open square · road `Campo`; o rossio — common, old square · road `Rossio`; a calçada — stone paving · area `waves`, `net`; o pilarete — bollard · furniture `bollard` (not drawn on `lite`, so desktop only) |
| `cidade` (17 / 19) | a igreja — church · landmark `santa-cruz`, `populo`, `congregados`, `sao-marcos`, monument `sao-vicente`; a capela — chapel · `coimbras`, `sao-frutuoso`; o santuário — sanctuary · `bom-jesus`, `sameiro`; o mosteiro — monastery · `tibaes`; o jardim — garden · `santa-barbara`; a arcada — arcade · `praca-republica`; a torre — tower · `torre-menagem`; o teatro — theatre · `theatro-circo`; o palácio — palace · `palacio-raio`, `biscainhos`; o estádio — stadium · `estadio-braga`, `estadio-1-maio`; a universidade — university · `uminho-gualtar`, `ucp-braga`; a escola — school · `dmaria-ii`, `leonardo-da-vinci`; o parque — park · `parque-ponte`; o chafariz — ornamental fountain · monument `fonte-pelicano`; o cruzeiro — wayside cross · wayside `cross`; as alminhas — wayside shrine · wayside `shrine`; o monumento — monument · every other landmark not of category `street` (one anchor, one word) |
| `lojas` (6 / 21) | o bar — bar · poi `bar`; o pub — pub · poi `pub`; o snack-bar — snack bar · poi `fast_food`; a loja de lembranças — souvenir shop · poi `gift`; a galeria — gallery · poi `gallery`; a garrafeira — wine shop · poi `wine` (`data/pois.json` has 21, 4, 42, 5, 3 and 1 of them) |
| `comida` (23 / 23) | menu `cafe`: o galão, a meia de leite — milky coffee, o pingo — espresso with a drop of milk, a torrada — toast, o pastel de nata — custard tart, o sumo de laranja — orange juice, a água — water; menu `pastry`: o pastel — pastry, o bolo — cake, o pão de ló — sponge cake; menu `bakery`: o pão — bread, a broa — maize bread; menu `restaurant`: a sopa — soup, o prato do dia — dish of the day, o bacalhau — salt cod, o arroz — rice, a sobremesa — dessert, o vinho verde — vinho verde; menu `ice_cream`: o gelado — ice cream; menu `supermarket`: a fruta — fruit, o queijo — cheese, o leite — milk; decor: a fartura — fried dough · decor `roulote-farturas` |
| `animais` (17 / 17) | o gato, a gata, o cão — dog, a cadela — female dog, o rafeiro — mixed-breed dog, o podengo, o cão de água, o perdigueiro (pet, by breed and sex); preto, branco, cinzento, laranja, castanho, fulvo (coat colours); tigrado — tabby, malhado — patched, tricolor — calico (coat patterns) |
| `festa` (19 / 19) | Natal: a árvore de Natal · decor `arvore-natal`; o mercado de Natal · decor `banca` (the kind of the set `natal` only); a casa do Pai Natal · decor `casa-pai-natal`; o carrossel · decor `carrossel`; a roda gigante · decor `roda-gigante`; a pista de gelo · decor `pista-gelo`. São João: a banca — stall · decor `banca-sj`; as ornamentações — festive lights · decor `arco-luz`; o manjerico — basil pot · decor `manjerico`; o gigantone — giant figure · cortejo role and decor `gigantone`; o cabeçudo — big-head figure · role and decor `cabecudo`; o bombo — bass drum · role `bombo` (the Zés P'reiras and the rusga drummers); o cavaquinho — small guitar · role `cavaquinho`; a gaita de foles — bagpipe · role `gaiteiro`; o fogo de artifício — fireworks · sky; a sorte — luck · meet (the first given tap). Semana Santa: a procissão — procession · roles `lanterna`, `capa`, `carregador`; o farricoco — penitent (Braga) · role `farricoco`; o pendão — banner · decor `pendao` |
| `natureza` (4 / 5) | a chuva — rain; a neve — snow; o nevoeiro — fog; a noite — night (all `ambient`, rank 2) |

Rev. 2 count: 126 − 34 cut + 3 added colour words (laranja, castanho, fulvo, needed by the coat enums) = 95. Cut (D36, 34 entries): no bind source in the code (o passeio, a passadeira, a paragem, a ponte, o túnel, a passagem, a muralha, o rio, a folha, a trotinete, o autocarro, o táxi, o prédio, o pombo, a trela, o gatinho, o cachorro); a second word on an anchor that a first word holds (a escadaria, o azulejo, o granito, o sino, o claustro, o miradouro, a estrela, a coleira, a cauda, a pata, o pelo, o cortejo, a roulote, o fogaréu, a matraca); the cascata (D22); and `o bolo-rei` (a festas word). The categories `transportes` and `casa` are empty and dropped. A later spec can bring a word back with a bind source.

New phrases (9): "Posso fazer-lhe festas?" — May I pet him?; "Como se chama?" — What is its name?; "É manso?" — Is he friendly?; "Que giro!" — How cute!; "Boa sorte!" — Good luck!; "Bom São João!" — Happy São João!; "Feliz Natal!" — Merry Christmas!; "Boas Festas!" — Season's greetings!; "Onde fica a Sé?" — Where is the cathedral? The first three hang on the `cão` entry: they are what a visitor says to a dog's owner.

A word is not a fact, so a glossary line needs no source. A `note` that states a fact ("o pingo" is northern; "o farricoco" is from Braga) needs a `sources` row or the reviewer's sign-off; without it the note is null.

### Backpack: sections, slots, items

| Section (pt / en) | Slots | Source | Stored in `braga-mochila-v1` |
|---|---|---|---|
| Livros / Books | 3: a Caderneta; o guia de conversação · N due; o mapa (exit to the map) | none | no |
| Lembranças / Souvenirs | 12 (table below) | mixed | only the rows marked "stored" |
| Achados / Finds | 10: the finds of the festive sets, drawn as things (a leek, a hammer, a concertina, a packed meal, a milestone…) | `braga-festas-v1.finds` | no |
| Carimbos / Stamps | per festive set: quiz stamp, one slot per stamp year; per route: gold count; azulejo shards | festas, quest and game saves through `cadernetaModel` | no |
| Amigos / Friends | 20 pets; a met pet shows its coat colours and level | `pets` | yes |
| Postais / Postcards | 30 landmarks + the sights | `places` | yes |
| Palavras / Words | 7 category rings with have/total; button "Guia de conversação" | `learn.summary()` | no |
| Emblemas / Badges | 10 (table below) | derived by `badgesFor` | no |

Souvenirs:

| Item id | pt / en | How the player gets it | Stored |
|---|---|---|---|
| `pastel` | o pastel / pastry | mission `pasteis` has a best score | no (missions save) |
| `galao` | o galão / milky coffee | learn errand `galao` passed once: `learn.summary().errands.galao.passes > 0` | no (`learn.summary()`) |
| `guitarra` | a guitarra / guitar | mission `guitarra` has a best score | no |
| `chave` | a chave / key | mission `chave` has a best score | no |
| `azulejo` | o azulejo / tile | one azulejo shard found | no (game save) |
| `martelinho` | o martelinho / little hammer | 3 given taps in one night day of the São João window | stored, with years |
| `manjerico` | o manjerico / basil pot | 7 given taps in one night day (`how: taps`, `taps: 7`; one path only, so a row has one `how`; a Look at a `banca-sj` stall teaches its word and gives no item) | stored, with years |
| `fartura` | a fartura / fried dough | in-season Look at the farturas van | stored, without years |
| `natal-arvore` | a árvore de Natal / Christmas tree | in-season Look at the tree | stored, with years |
| `natal-mercado` | o mercado de Natal / Christmas market | in-season Look at a market stall | stored, with years |
| `natal-gelo` | a pista de gelo / ice rink | in-season Look at the rink | stored, with years |
| `bolo-rei` | o bolo-rei / king cake | the festas word daily `word-bolo-rei` is done | no (festas save) |

"In-season" is the wall-clock window (D12) and no visit (D24). Semana Santa gives no item. In `data/mochila.json` each item row has `years: true | false` (the `grant` rule).

Badges (derived): `amigo-dos-bichos` (5 pets met); `melhor-amigo` (one pet at level 3); `passeante` (10 postcards); `conhece-braga` (every landmark postcard); `palavras-25`; `palavras-100` (of the 117 glossary entries); `natal-<year>` (the three Natal items of one year); `sao-joao-<year>` (`sorte.years[year].best >= 15`); `caderneta-cheia` (every festive set has its quiz stamp); `todas-as-missoes` (every mission has a best score).

### Famous places

Present as landmarks (30, `data/landmarks.json`): Bom Jesus, Sameiro, Sé, Arco da Porta Nova, Jardim de Santa Bárbara, Praça da República (with the Arcada and the Lapa front), Theatro Circo, Palácio do Raio, Torre de Menagem, Santa Cruz, Estádio Municipal, Termas Romanas, Fonte do Ídolo, Tibães, Biscainhos, Avenida Central, Pópulo, UCP, Estádio 1.º de Maio, Parque da Ponte, Forum Braga, UMinho Gualtar, Liceu D. Maria II, São Frutuoso, Museu D. Diogo de Sousa, Capela dos Coimbras, Congregados, Museu Nogueira da Silva, São Marcos, Colégio Leonardo da Vinci. Each gets a postcard. Landmarks have `name_pt` and `name_ru` and no English name: the postcard line uses `name_ru` in ru and `name_pt` in pt and en (proper nouns stay Portuguese, as the place cards do).

Highlight in v3: the postcard toast at 40 m, the Postais slots (an empty slot shows the name, so the player knows where to go), a new `visit` daily for each (festas daily pool, later), and the landmark's common noun through Look.

Gaps. "Official" means the name is on `visitbraga-monumentos`.

| Place | Official | In the repo today | v3 | Later |
|---|---|---|---|---|
| Igreja da Misericórdia | yes | no (it stands by the Sé) | sight; origin point of the Ecce Homo | model, priority 1 |
| Igreja dos Terceiros de São Francisco | yes | no | sight | model |
| Igreja de São Lázaro | yes | no | sight | model |
| Cerca urbana medieval | yes | `walls.json` draws walls | word "a muralha" | a marked stretch |
| Teatro Romano, Domus da Escola Velha da Sé, Ruínas das Frigideiras do Cantinho, Casa Romana do Ex-Albergue | yes | no | sights (one Bracara group) | a Bracara route |
| Balneário Pré-Romano, Mamoa de Lamas, Castro do Monte da Consolação | yes | no | out of the walk area: not in v3 | — |
| Capela da Glória, Capela de São Geraldo | yes | parts of the Sé model | covered by the Sé postcard | — |
| Posto de Turismo | yes | POI | glossary word (exists) | — |
| Miradouro do Picoto | yes (o que visitar) | no | point `monte-picoto` for the fireworks; sight | — |
| Paço Arquiepiscopal and Largo do Paço | not on the page read | no | sight | model, priority 2 |
| Casa dos Crivos | not on the page read | no | sight (a Natal venue in the 2026 programme) | model |
| A Brasileira | not on the page read | POI | sight | — |
| Mercado Municipal | not on the page read | festas word `mercado` | sight | model |
| Igreja de São Vicente, Fonte do Pelicano | not on the page read | monument models (`cities/braga.json`) | sights | promote to landmarks |
| Capela de São João da Ponte | — | festas `avoid` point | no sight (the 60 m rule) | — |
| Sete Fontes, Falperra, Santa Marta | not on the page read | no | not in v3 | — |

The "not on the page read" rows need an official source before they enter `sights` (Phase 4 reads visitbraga's "espaços culturais" page, which this pass did not open). `mochilaErrors` rule: a sight has a name, an `at` within the map bounds, an `osm` id and a V source.

### Seasonal dressing

Positions below come from the repo data (`data/landmarks.json`, `data/roads.json`, `data/streetscape.json` `areas`, `data/footprints.json`), measured on 2026-11-30 with `planeM`. `dressingErrors` checks the rules; check-hud checks that the walker can reach each site.

#### Placement rule (Phases 1, 8, 10)

**Ground assumption.** `cities/braga.json` `walk_districts[0]` (`porta-nova-souto`) spans s 41.5496, n 41.5511, w −8.4305, e −8.4258. Its ground has a grid line every 2 m (`stepM`), so heights follow the smooth surface. Outside it, `terrain.js` draws 30 m facets with a 40 m fade (`terrain.js:69-79`), and `heightAt` reads those facets. All five Natal sites lie on or outside the district edge: `natal/municipal` on the north edge (about 1 m north), `natal/souto` about 33 m east of it (inside the fade), `natal/republica` about 240 m east, `natal/avenida` about 480 m east. So the only answer to a slope under a prop is the 0.6 m skirt of the kit, and step 6 below measures whether it is enough.

1. The test runs against the collider with no play3 blocker in it: page clock 2026-05-13 (no set on), `/play?play3=dress`, after `walk.state.lanes > 0`; the gate first asserts `walk.state.blockers === 0`. It reads `__braga.play3.dressing.placement()` (every solid prop of every set, on or not).
2. A solid prop passes when `walk.free(x, z)` is true at its centre and at 8 points on its outline (a circle of `solid_r`; for `solid_wd` the 4 corners and 4 edge midpoints). `walk.free` already holds buildings, open water, café seats and the solid street furniture (lamps, benches, tables, bollards, trees: `walk.js` `SOLID`), so a prop that passes stands clear of all of them.
3. A prop that fails: the agent moves the site's `at` along `heading_deg` in 5 m steps, forward then back (5, −5, 10, −10 … up to ±30 m), and keeps the first offset at which every solid prop of the site passes. A moved site must pass `dressingErrors` again (rules 4, 9, 12, 13, 14).
4. When no offset within 30 m passes, the agent removes the failing prop from `data/dressing.json` (not the site) and writes `{ site, kind, dx, dz, why }` in `docs/evidence/play-mobile-v3/phase-<n>.json` `dropped`. The phase does not fail for it; a dropped claim prop other than a hero prop is listed for the owner at ship-look. **Hero props**: the `arvore-natal` of `natal/republica` and the `pista-gelo` of `natal/municipal` get a wider search first: step 3 widens to ±60 m along `heading_deg` and then ±60 m across it (5 m steps, the same order), still tested with `dressingErrors`. **Hero fallback (Rev. 5).** If no offset passes, the hero prop is waived for that site: the agent removes the prop from the data (and the site too, when it was the site's only prop, as `natal/republica` is), and writes `{ site, kind, dx, dz, why, hero: true }` in `phase-1.json` under `dropped` and under `hero_waivers`. Phase 1 does not fail for it: the other four Natal sites still ship, and a site is never held back by one prop. The waiver goes first on the owner's list at ship-look (the owner may pick a point inside the square or the programme's own place, as a data edit). The gate state `dress-natal` skips the steps that need the waived prop and the evidence says which steps it skipped; the one thing that fails the phase is a hero prop that is missing from the data with no entry in `hero_waivers`. The tree point (the `praca-republica` landmark point) lies 14.2 m from the centre of the fountain of the Praça (basin radius about 9.3 m); the tree's outline reaches 10.7 m, so it clears the rim by about 1.4 m and the rule is expected to pass at offset 0. `walk.free` blocks buildings and open water, but `wetAt` does not block water under a drawn paving (`pavedAt`), and the fountain basin lies inside the paved square, so `walk.free` may not see the basin. The measured clearance above, not the collider, keeps the tree off the rim; a moved site (step 3) keeps the tree centre at least 13 m from the fountain centre (basin 9.3 m + tree 3.5 m), and `phase-1.json` records that distance. The fountain way is `w132951673` in `data/footprints.json`.
5. Every move or drop is a data edit, recorded in the phase evidence, not a decision.
6. **Ground gap.** For each solid prop of every site (on or not), `phase-1.json` records `gap` = the largest `|standAt(p).y − standAt(centre).y|` over the centre and the 8 outline points `p`, and `hgap` = the same over `heightAt` (the terrain facets). A prop with `gap` or `hgap` over 0.6 m (the skirt) counts as failed: step 3 moves its site by the same 5 m steps, and a hero prop gets the wider search and the fallback of step 4. A non-hero prop with no passing offset is dropped. The `dress-natal` gate states the assumption and checks it at all five sites (step 4), not only at the Praça.

Not tested by the rule, and accepted (R14): the crowd's walk lanes (`people.js`) and the nature-layer trees (`nature.js`) are not in the collider, so a passer-by may walk through a stall and a prop may stand in a garden tree's crown. The placement gate counts, per solid prop, the lane points (`__braga.life.street.built.lanes`, arrays `X`, `Z`) inside its outline and writes the counts to the evidence.

#### Set `natal`

(`calendar_id: braga-e-natal`, `usual_from: "12-01"`, `lights` 17:30–08:00 (D26); 2026 row: 1 December 2026–10 January 2027, verified; source `natal-braga`). Phase 1 builds all five sites.

| Site | Anchor, `at`, heading | Props (kind, `dx`, `dz` in metres, `solid_r`) | `when` | Claim, source |
|---|---|---|---|---|
| `natal/republica` | `praca-republica`; `[41.551283, -8.422872]` (6 m south-east of the landmark point `[41.55131, -8.42297]`, so that the 7.0 m tree clears the fountain rim; Natal v2 rev. 2); 82° | `arvore-natal` 0, 0, 7.0 | — | claim, `natal-braga` ("a árvore de Natal está na Praça da República") |
| `natal/avenida` | `avenida-central`; `[41.55156, -8.42000]` (note A1); 82° | 10 `banca` at `dx` ±6, `dz` −20, −10, 0, 10, 20, `solid_r` 1.8; `casa-pai-natal` 0, −30, 2.5; `carrossel` 0, 30, 4.5; `roda-gigante` 0, 45, 6 (still, D28) | every prop: `{ "day": { "from": "start", "to": "2027-01-06" } }`, `year` 2026 | claim, `natal-braga` ("na Avenida Central de 1 de dezembro a 6 de janeiro", "com o carrossel e a roda gigante") |
| `natal/municipal` | point `praca-municipal`; its `at`; 0° | `pista-gelo` at the dressing-check offset, `solid_wd` [12, 20] (the slab and its rail are solid; 12 m across, 20 m along the heading; the rink moved here from `natal/vinha`: Campo da Vinha has no free paved 12 x 20 m area, dressing-check rules 16-18); `bolo-rei-gigante` 8, 0, 2 (note M1) | `pista-gelo`: —; `bolo-rei-gigante`: `{ "day": "2026-12-12" }`, `year` 2026, all day (the source gives the day, not the hour) | claim, `natal-braga` (festas `bolo-rei` sentence: "12 de dezembro, na Praça Municipal"); the rink keeps its `natal-braga` claim, and the owner checks its place at ship-look |
| `natal/souto` | point `rua-do-souto`; its `at`; 82° (the street bearing, west end to east end) | 13 `grinalda` at `dx` 0, `dz` −90 to 90 every 15, `size.w_m` 8, no `solid_r`; each `on_way`: `w22745037` for `dz` < 0, `w654254882` for `dz` ≥ 0 (note S1) | — | `claim: false`; `sources_for_streets` `natal-braga` backs the festival only, not the lit street (D29); the owner checks the street at ship-look |
| `natal/porta-nova` (Natal v2 rev. 2, the sixth site) | landmark `arco-porta-nova`; `[41.550238, -8.429338]` (the footprint centroid); 265.9° | `contorno-porta-nova` 0, 0, no `solid_*` | — | `claim: false`, as the garlands (a look rule; the video shows the outline in 2025) |

Site notes (the normative detail that the table cells point to):

- **A1.** The avenida `at` is the middle of the garden between the north carriageway (lat 41.5518) and the south footway (41.5513), 68 m east of the landmark point. The heading 82° is the garden axis, from OSM way 363797403.
- **M1.** The cake stands 8 m east of the square centroid. At 0, 0 it would stand 5.9 m from the centre of the Fonte do Pelicano, whose basin outline (a 4.55 m circle with four lobes out to about 6.0 m) is in the collider, so the cake would overlap it. At `dx` 8 it stands 13.9 m from the centre, inside the square polygon and about 20 m from its east edge, and rules 9 and 14 still hold.
- **S1.** The two garland ways run 101 m west and 108 m east of the node at 81.5° and 81.7°, so the line at 82° stays within 3 m of them (rule 12).

Measured spacing: the avenida site's nearest prop (`casa-pai-natal`, `dz` −30) is 96 m from the Congregados centre, so rule 9 holds without `near_ok` (rev. 1 placed the market on the landmark point, 80 m from the Congregados, and the stalls would have come within 60 m). The republica and avenida sites are about 250 m apart; the walk start (`cities/braga.json` `walk_districts[0].start`) is 163 m from `natal/municipal` and 332 m from `natal/souto`, and 544 m from the tree. `natal/municipal` has a prop on 12 December only, so on any other day it takes no slot (`sitesNear` gets only sites with an on prop). So at the walk start a desktop shows municipal (the rink) and souto, and a phone shows municipal.

Accepted edge: the avenida props end on 6 January, the date the source gives for the market, while the window runs to 10 January, so the Avenida site is dark from 7 to 10 January. A prop with no `when` and no source for a later date would claim more than the source says.

Lights: one lights mesh per site, on 17:30–08:00 scene time (D26). The tree has 240 bulbs (120 on `lite`), a garland 16 (8), the carousel 48 (24), the wheel 64 (32), a stall 12 (6), the rink hut 8 (4).

#### Set `sao-joao`

(Phase 8; `calendar_id: sao-joao`, `usual_from: "06-17"`, `lights` 21:00–06:00, `sources_for_streets` `sj-luz`; 2026 row: 17–24 June, press; peak 23 June 12:00–24 June 08:00; 2027 row: no dates yet):

| Site or cortejo | Anchor, `at` | Props or roles (n / n_lite) | `when` | Claim, source |
|---|---|---|---|---|
| `sao-joao/avenida` | `avenida-central`; the `natal/avenida` `at` | 8 `arco-luz` across the garden every 12 m, 4 `banca-sj` (manjerico pots and hammer bins), 2 `roulote-farturas` | — | arches `claim: false` (`sj-luz`); stalls claim, `sj-n24` ("Por entre martelos, manjericos e alhos-porros"); vans claim, `sj-farturas` |
| `sao-joao/republica` | `praca-republica`; the landmark point | a standing group: 4 `gigantone`, 4 `cabecudo` (props, not figures) | — | claim, `sj-n24` (the groups "deram vida às ruas e praças") |
| `sao-joao/souto` | point `rua-do-souto` | `arco-luz` every 20 m (`dz` −80 to 80), `manjerico` pots at 6 doors | — | `claim: false` (`sj-luz`) |
| cortejo `rusga` | a 200 m loop in the Avenida garden, all of it east of lon −8.4204 (so at least 60 m from the Congregados) | `concertina` 2/2, `cavaquinho` 2/2, `bombo` 2/2, `bailador` 4/4 | `{ "day": "peak", "from": "21:00", "to": "02:00" }` | claim, `sj-brochuras` (the "Rusgas" cortejo name); instruments `look`; `route_basis: look` |
| cortejo `bombos` | Praça da República → Rua do Souto east end → the `rua-do-souto` point, about 220 m on footway centrelines | `gigantone` 4/2 (scale 2.1), `cabecudo` 4/2, `bombo` 4/4, `gaiteiro` 1/1 | `{ "day": "all", "from": "17:00", "to": "20:00" }` | claim, `sj-n24`; hours and route `look` |
| sky `fogo-picoto` | point `monte-picoto` (Phase 8 adds it from the OSM peak "Monte do Picoto", with its id) | fireworks | `{ "day": "2026-06-24", "from": "01:00", "to": "01:20" }`, `year` 2026 | `sj-n24`, `sj-brochuras` |
| sky `fogo-encerramento` | `avenida-central` | fireworks | `{ "day": "2026-06-24", "from": "23:30", "to": "23:45" }`, `year` 2026 | `sj-programa` |

Cut from rev. 1: the `sao-joao/ponte` site (its only source, `wiki-sao-joao`, has a "no sources" tag, and it needed a `near_ok` by the Capela de São João da Ponte) and the cascata (D22). Reading cards stay the way to meet the Rei David, the Carro das Ervas, the Auto do Carro dos Pastores and the cascatas (v2).

#### Set `semana-santa`

(Phase 10; `calendar_id: semana-santa`, `quiet: true`, `usual_from: "03-20"`, no `lights`; rows 2026 verified, 2027 and 2028 computed; `hours_basis: "2026 programme"`):

| Site or cortejo | Anchor, `at` | Props or roles (n / n_lite) | `when` | Claim, source |
|---|---|---|---|---|
| `semana-santa/souto` | point `rua-do-souto` | 3 plain `arco-rua`, 6 `pendao` on poles; dark cloth | — | `claim: false`; `sources_for_streets` `wiki-semana-santa` ("artisticamente decorada por arcos de rua, pendões, painéis"); the colour is the reviewer's to confirm |
| `semana-santa/se` | `se-braga`; a free cell 20–40 m west of the landmark point, in front of the west front | 4 `pendao` | — | the same |
| cortejo `ecce-homo` | from point `misericordia` (Phase 10 adds it from the OSM church "Igreja da Misericórdia", beside the Sé, with its id), the first 200 m of its street | `farricoco` + `matraca` 4/2, `farricoco` + `fogareu` 4/2, `lanterna` 14/8 | `{ "day": "end-3", "from": "21:30", "to": "00:00" }` | `ss-procissoes` (the start hour and place); the end hour and the route `look` |
| cortejo `enterro` | from `se-braga`, the first 200 m | `farricoco` + `matraca` (held still) 6/4, `carregador` 4/4 (they carry the `esquife`, a draped bier with four lanterns, no figure on it), `capa` 12/4, `pendao` 2/0 | `{ "day": "end-2", "from": "21:30", "to": "00:00" }` | `ss-procissoes`, `wiki-semana-santa` |

Rules for this set: `sound: false`; no burst; no item; no badge; figures have the crowd's plain build, no face, no joke; the `esquife` shows cloth and lanterns only. The end hour 00:00 is a look rule, chosen so that the night preset (23:30) shows the procession in the gate. For 2027 and 2028 the hours repeat the 2026 programme (`hours_basis`), and `check:play3` prints the `hours_basis` notice (Part `dress`) in the 60 days before 20 March until a programme of that year is read. The notice never fails `--strict`.

### Assets that a generated model would improve later

All are optional. Tripo text-to-3D costs 5 Higgsfield credits per model. A generated model must pass `check:models` (4 000–40 000 triangles) and replaces one procedural builder with no other change.

| Asset | Credits | Why |
|---|---|---|
| The Christmas tree | 5 | the hero of December |
| A gigantone pair (man, woman) | 10 | faces and costumes are the point of a gigantone |
| A cabeçudo | 5 | the same |
| The carousel | 5 | curved roofs and horses are costly in code |
| The big wheel | 5 | — |
| A cat and a dog in a sit pose | 10 | only as close-up portraits; they are not rigged, so the walking pets stay procedural |

Total 40 credits. `check:models` also caps the total at 600 000 triangles (`count-tris.mjs` `MAX_TOTAL`); today's total is 535 360 (`feature_list.json`, 2026-11-29), so at most about 64 000 triangles of new models fit, not eight models at the per-model maximum. Order: tree, gigantones, carousel. The martelinho, manjerico, stalls, arches, banners and instruments stay procedural.

### `ui.js` rows (ru key → pt-PT, en)

Rows that exist are reused (`Находки`, `Слова`, `Смотреть`). New rows, each added by the phase that first shows it (`src/locales/ui.js`):

| ru key | pt-PT | en | Phase |
|---|---|---|---|
| Рюкзак | Mochila | Backpack | 3 |
| Книги | Livros | Books | 3 |
| Сувениры | Lembranças | Souvenirs | 3 |
| Штампы | Carimbos | Stamps | 3 |
| Друзья | Amigos | Friends | 3 |
| Открытки | Postais | Postcards | 3 |
| Значки | Emblemas | Badges | 3 |
| Открыть | Abrir | Open | 3 |
| Новая открытка: {name} | Postal novo: {name} | New postcard: {name} | 4 |
| Визит: прогресс не сохраняется | Visita: o progresso não fica guardado | Visit: progress is not saved | 4 |
| Гладить | Carinho | Pet | 7 |
| Удачи! | Sorte! | Luck! | 9 |
| Молоточки | Martelinhos | Little hammers | 9 |
| Удача {n} | Sorte {n} | Luck {n} | 9 |
| Удача +1 | Sorte +1 | Luck +1 | 9 |
| Сегодня Сан-Жуан! У тебя есть молоточек. | É São João! Tens um martelinho. | It is São João! You have a little hammer. | 9 |
| Тебе пожелали удачи молоточком. | Recebeste um martelinho. | Someone wished you luck with a hammer. | 9 |

The Natal entry line is data, not a `ui.js` row: `data/mochila.json` `ui.entry_natal` = { pt: "Braga é Natal: a árvore está na Praça da República.", en: "Braga é Natal: the tree is in the Praça da República.", ru: "В Браге Рождество: ёлка на Праса-да-Република.", reviewed: false } (Phase 4). Every action label is 8 characters or fewer in each language.

## Budgets

Today (`claude-progress.md`, 2026-11-30): 282 desktop and 167 phone with no flag; 285 and 170 with every flag and 3 social bots. Triangles with festas: 3.03 M of 3.36 M (desktop), 1.47 M of 1.59 M (phone).

### Caps

Each part counts its own calls and triangles from its scene objects (`state.draw`, the festas method), so the caps are exact and free of probe noise.

| Part | Calls, phone (`lite`) | Calls, desktop | Triangles, phone | Triangles, desktop | How |
|---|---|---|---|---|---|
| `pets` | 1 | 1 | 1 200 | 2 400 | one instanced mesh, 144 triangles each, 8 or 16 shown |
| `dress` sites | 2 | 4 | 12 000 | 60 000 | 1 site (phone) or 2; per site one body mesh and one lights mesh (night only); the wheel is in the body mesh (D28) |
| `dress` cortejo | 2 | 2 | 7 100 | 14 100 | one figure pool (504 triangles each: 12 or 24 figures, D32) and one merged props mesh (≤ 80 triangles per figure) |
| `sorte` | 2 | 2 | 600 | 1 100 | crowd hammers (one merged mesh, 12 or 24 × 40) and the tap arc |
| shared burst (`play3-fx.js`: hearts, sparkles, fireworks) | 1 | 1 | 0 | 0 | one `Points` cloud, visible only while a burst lives |
| `words`, `mochila`, postcards | 0 | 0 | 0 | 0 | DOM |
| **Total cap** | **8** | **10** | **20 900** | **77 600** | |

These caps are the worst case: no part can draw more calls than its row (rev. 1 let a turning wheel add a fifth `dress` call). At the walk start on 13 May by day, with every flag: 170 + 8 = 178 of 191 on the phone, 285 + 10 = 295 of 329 on desktop; the phone triangle room there is about 120 000, and the cap uses 17 %. At the festival sites at night the room is not known: the reference runs of Phase 0 (Natal) and of Phases 8 and 10 (São João, Enterro) measure it. A `dress` site row is per site: ≤ 30 000 triangles on desktop and ≤ 12 000 on `lite` (the per-kind table of Part `dress`).

Rules:

- Nothing in play3 casts or receives a shadow.
- Only one cortejo draws at a time (the nearest whose `when` holds). A cortejo beyond 150 m does not draw.
- Pets, sites and hammers are written only near the walker (60 m, 350 m, 25 m).
- Outside walk mode every part reports `draw = { calls: 0, tris: 0 }` (until the map phase).

### Chunk budgets (gzip -9)

The command: `npm run build`, then `gzip -9 -c <file> | wc -c` for each named file in `dist/assets/`. A part's bytes are the sum over every JS file that the browser requests with the part on and not with it off (the request lists of the part's gate state and of `play3-off`), so a shared chunk that only the part pulls (for example `festas-core` under `play3=pets` with festas off) counts toward the part. A chunk that a flag implies (`dress` under `pets`) counts toward the implied part, not the implying one. Node-only files (`dressing-check.js`) are never requested and count nowhere. Main entry: +1 000 B per phase at most (hud-one G7). New lazy chunks: `dressing` + `dressing-kit` + `cortejo` ≤ 14 000 B (Phase 1 alone ≤ 9 000 B, with the drop order of Phase 1 kit builders); `pets` ≤ 7 000 B; `mochila` ≤ 6 000 B; `martelinho` ≤ 4 000 B; `play3-walk` ≤ 2 000 B; `play3-fx` (Phase 4) ≤ 1 500 B and `play3-fx` + `play3-audio` ≤ 2 500 B. New CSS (`mochila.css`, `pets.css`) ≤ 2 000 B. `dressing-core`, `pets-core`, `mochila-core` ride in those chunks, not in the main entry. The test-only `pin()` of Phase 8 is not built out of production: it is one assignment and counts in the 14 000 B.

### Probe options (Phase 0; `--expect-play3` in Phase 1)

`scripts/check-walk.mjs` gets three options in Phase 0 and one in Phase 1; `--record` refuses each of them and exits 2 (the limits stay the walk-start, 13 May, daytime numbers). The pure part lives in `scripts/frame-budget.mjs` (check-walk runs code at import: it parses argv, may `process.exit`, and ends with `if (BUDGET !== 'off') await walkBudget();` followed by `process.exit` (`check-walk.mjs:682-684`), so a test cannot import it):

```text
export function probeFor(probe, { date, time, site } = {}, sites = {}) -> { probe, fault }
// probe: a copy of walk.probe with date = `date` when given; hash with its time=<value> replaced by `time` when given;
//        start = sites[site] when `site` is given, else probe.start. No option: a deep-equal copy.
// fault: null, or a message for an unknown `time` (not morning | day | sunset | night), an unknown `site`, or a `date` that new Date() cannot read.
// check-walk prints the fault and exits 2, as it does for a bad --budget value.
```

- `--date <ISO instant>`: the page clock (`page.clock.setFixedTime`, `frame-budget.mjs` `waitWalk`). It sets the wall clock and so the scene date (`live.now()`). With `live=0` it sets no hour: a pair's clock time (18:30) only fixes the date and the wall clock; the scene hour comes from `--time`.
- `--time <morning|day|sunset|night>`: replaces `time=` in `probe.hash`. It sets the scene hour (`PRESET_HOUR`: 8.5, 13, 19, 23.5; D27).
- `--site <id>`: after `waitWalk` and after the festas token wait (when `--query` holds `festas=1`), before the start check: `walk.teleport(pose.x, pose.z)` (a `false` return is a fault: "pose <id> is blocked"), then `walk.turn(pose.yaw, 0)`. The start check then compares with the pose (2 m, 0.02 rad) instead of `probe.start`, and the view is turned to `pose.yaw`. Poses live in `perf/budgets.json` `walk.sites`: `"sites": { "<site id>": { "x": number, "z": number, "yaw": number } }` (scene units; `yaw` as in `probe.start`; the ids are `praca-republica`, `avenida-central`, `se-braga`), and no limit changes.
- `--expect-play3` (Phase 1): needs `play3=` in `--query` (else exit 2). After the start check and before the governor freeze, wait for the dressing to stand: `__braga.play3.draw.calls > 0` (at most 15 s), then until `__braga.play3.draw` has the same `{ calls, tris }` on three polls 1 s apart (the build queue is empty: one site builds per tick, and after a `--site` teleport the new site swaps in through `sitesNear`). If the first part never comes, the run is a fault `budget: play3 drew nothing in 15 s` (as `budget: festas drew no token`). The run records `run.play3 = { calls, tris }` and prints one `info <profile>: play3 draw <calls> calls, <tris> triangles` line beside the summary line. Every pair and triple of gates 2 and 3 passes it, except the 13 May pair before Phase 6 (no part draws then). A reference run (no play3) does not.
- The three poses, picked in Phase 0 by one rule and recorded with their inputs: from the point P, walk along the bearing B in 1 m steps and take the first point that is `walk.free` and at least the extent + 1 m from the centre of every solid prop of every set (rule 13 of `dressingErrors`); the yaw faces the target T. **Yaw convention** (`walk.js:665`): 0 looks north (−z), positive turns east; for a pose at (x, z) and a target at (tx, tz), `yaw = atan2(tx − x, −(tz − z))`, in radians, scene units. **Tool (Phase 0): `node scripts/check-walk.mjs --pose-search <input.json>`**, a browser step of `check-walk.mjs` (not a probe run; it refuses `--budget`, `--record`, `--query`, `--site`, `--expect-play3` with exit 2). It runs `waitWalk` with the default probe and reads `__braga.project(lat, lon)` and `__braga.walk.free(x, z)` in the page. Input, `docs/evidence/play-mobile-v3/phase-0-pose-input.json`, made by hand from the Set `natal` table: `{ "solids": [ { "id", "at": [lat, lon], "extent_m" } ], "poses": [ { "id", "P": [lat, lon], "B": degrees, "T": [lat, lon] } ] }` (`at` is the by-hand `propAt` of each solid prop; `extent_m` is `solid_r` or half the diagonal of `solid_wd`). For each pose: project P and T; for `k` = 0, 1, 2 … 200 take the point `P + k m` along compass B (`x = Px + k·S·sin B`, `z = Pz − k·S·cos B`); the first point with `walk.free` true and `hypot` to every solid centre at least `(extent_m + 1)·S` wins; if none within 200 m the run exits 1 for that pose. Output, `phase-0-poses.json`: `{ "<id>": { "x", "z", "yaw", "k", "P", "B", "T" } }`, which Phase 0 copies into `perf/budgets.json` `walk.sites`. Phase 1 re-runs the tool with `at` and `extent_m` taken from `dressing.placement()` on the final data. **Provisional until Phase 1.** Phase 0 has no placement, no `data/dressing.json` and no `propAt`, so it applies the rule to the props of the Set `natal` table as written (the table's `dx`, `dz`, extents and headings, with `propAt` done by hand). Phase 0 records these poses in `walk.sites` and runs its reference runs from them. Placement in Phase 1 can move a site by up to 30 m or drop a prop (Placement rule), which can change the answer. So Phase 1 re-derives all three poses by the same rule after placement, on the final data; updates `perf/budgets.json` `walk.sites`; and re-runs the reference runs of its gates from the final poses (Phase 1, Budgets). The Phase 0 runs stay in the evidence as the pre-placement record and are not compared with Phase 1 numbers. `praca-republica`: P = the `natal/republica` `at`, B = 262° (west, away from the Avenida), T = the tree. `avenida-central`: P = the `natal/avenida` `at` moved 55 m along 262° (west of the `casa-pai-natal` at `dz` −30), B = 262°, T = the `natal/avenida` `at`. `se-braga`: P = the `se-braga` landmark point, B = 270° (west), T = the landmark point.

### Gates

All three gates judge the absolute limits of `perf/budgets.json` (`judge()` of `frame-budget.mjs`, unchanged: calls and triangles on p95, the floors on p50). No baseline, no tolerance, no cap is added to a limit.

1. **Exact.** In each gate state the check reads `__braga.play3.draw` and each part's `state.draw` and asserts the row of the Budgets table for the parts built so far.
2. **Absolute at the walk start.** `check-walk --budget only --query <Q> --expect-play3 --date <d> --time <t>` at five pairs. `--date` sets only the page clock (the wall clock and the scene date; with `live=0` it sets no hour); `--time` sets the scene hour by `PRESET_HOUR` (D27). Each pair is therefore two options, and the table gives the scene they make:

   | Pair | `--date` | `--time` | Scene date, hour | What the scene holds |
   |---|---|---|---|---|
   | `p-day` | `2026-05-13T12:00+01:00` | `day` | 20260513, 13 | no festival; pets (no `--expect-play3` before Phase 6) |
   | `p-natal` | `2026-12-10T18:30+00:00` | `night` | 20261210, 23.5 | Natal on, lights on (17:30–08:00); the municipal rink and souto on desktop |
   | `p-sj-day` | `2026-06-20T18:00+01:00` | `sunset` | 20260620, 19 | São João window, the `bombos` cortejo (17:00–20:00) |
   | `p-sj-peak` | `2026-06-23T23:00+01:00` | `night` | 20260623, 23.5 | São João peak (the big crowd), lights on (21:00–06:00) |
   | `p-enterro` | `2026-04-03T21:45+01:00` | `night` | 20260403, 23.5 | the Enterro (21:30–00:00) |

   The clock time in a `--date` (18:30, 18:00, 23:00, 21:45) is not the scene hour. The scene hour is the last-but-one column, always from `--time`.
3. **Absolute at the festival sites.** `check-walk --budget only --query <Q> --expect-play3 --site <id> --date <d> --time <t>` at six triples, each a pose with a pair of gate 2: `praca-republica` × `p-natal`, `p-sj-day`, `p-sj-peak`; `avenida-central` × `p-natal`, `p-sj-peak`; `se-braga` × `p-enterro`. The evidence file names are `phase-<n>-walk-<pair or triple>-<ref|play3>.txt` with these ids; a triple id is `<site id>_<pair id>`, for example `phase-1-walk-praca-republica_p-natal-play3.txt`, and a pair id is the pair's own (`phase-1-walk-p-natal-ref.txt`).

The query `<Q>`: while only `dress` is built (Phase 1), `play3=dress` (it implies nothing, D1). From Phase 2, `play3=1&hud=2&festas=1&learn=1&unreviewed=1`, with the implied flags written out.

**Reference run.** Each phase that runs gate 2 or 3 at a pair or triple also runs it once without play3, with the same `--date`, `--time`, `--site` and the same query minus `play3=…` (Phase 1: no `--query`; from Phase 2: `hud=2&festas=1&learn=1&unreviewed=1`). check-walk runs one probe per profile without `--record` (`check-walk.mjs`, `n = RECORD ? walk.probe.runs : 1`). The output of both runs goes to the evidence with `| tee docs/evidence/play-mobile-v3/phase-<n>-walk-<pair or triple>-<ref|play3>.txt`. The reference run decides nothing; it shows whether a failure belongs to play3 (the reference passes, the play3 run fails) or to the scene (both fail). Phase 0 runs the reference runs for the Natal pair and the two Natal triples only; Phases 6, 8 and 10 run their own.

A reference run over a limit is a finding for the calendar crowd feature, written down in the phase evidence. The play3 gate at that pair or triple still uses the absolute limit, so it fails, and the part does not ship until the scene fixes its count; no phase raises a limit. Natal has `peak: null` (`data/calendar.json`), so the Natal nights use the normal crowd; São João peak (Phase 8) is the likely case.

## Alternatives Considered

| Alternative | Why not |
|---|---|
| Put pets, sorte and souvenirs into `braga-festas-v1` | festas-store would own things that are not festas, and a festas schema change would touch a shipped save. One new save keeps `v: 1` of festas. |
| A second phrase book for the new words | Two word lists were finding F7 of [`hud-one-v1.md`](hud-one-v1.md) (the festas words never reach the phrase book). One glossary, one store. |
| Mochila replaces the Caderneta | The Caderneta is shipped, tested and holds the quiz. A hub that opens it costs one row. |
| Make the crowd's dogs the pets | They walk at 1.4 m/s with an owner; a stroke would need the pair to stop, inside the lane simulation of `people.js`. Phones draw no crowd dogs at all (`ND = lite ? 0`). |
| Reuse the crowd's dog geometry and material (`people.js` `dogGeometry()`, `dogMaterial()`) for the pets | Saves a shader, but that dog is one fixed shape with a walk cycle: no breeds, no sit, lie or loaf pose, no coat patterns. The pets need `iShape` and `iLook`. A later spec may move the crowd dogs onto the pet geometry instead (D23). |
| One instanced mesh per species or per prop kind | More draw calls. A parametric shape (pets) and a CPU-merged mesh (props) cost one call each. |
| Collapse unused prop kinds in the vertex shader of one instanced mesh | The renderer still counts every triangle of every kind per instance. A merged dynamic mesh counts only what shows. |
| Dressing by the wall clock only | "Go there" from the calendar would show a plain street on a festival night. The look follows the scene clock; the saves do not. |
| Generated GLB models now | 5 credits each and the credits are nearly spent; a GLB per prop also adds a draw call and a download. |
| A "marcha" with arches and costumes, as in Lisbon | Not in any Braga programme read. Braga has cortejos, rusgas, gigantones and bombos. |
| Recorded choir or march for the processions | The sources name none, and the rattles go silent. A wrong sound is worse than silence. |
| A new objective chip for the festival | `tc` already holds mission, daily and set, with a "+n" mark. One toast and the Mochila slots guide the player. |
| A real raycast for taps | Projecting at most 16 pet centres and a few people to the screen is cheaper and needs no scene traversal. |
| Props in the hand of a walking figure | The arm swing runs in the vertex shader (`people.js` `peopleMaterial`) and close walkers are rigged models; the CPU knows neither arm. A body-fixed point needs neither (D31). |
| Solid props as a push in `shove()` (Rev. 2) | `shove()` is a soft push (`give` 0.25 for people) and does nothing when the pushed point is blocked; `move`, `free`, `freeNear`, `teleport` and the camera read only the collider. A walker could be pushed or teleported into the tree. |
| Solid props as outlines in the collider's polygon list (as street furniture, `readStreet()` `extra`) | Correct, but every site change would rebuild the index of every building outline. The `also` hook (the open-water rule) gives the same hard stop for a handful of shapes with no rebuild. |
| Gate 3 as `max(limit, baseline × 1.05 + cap)` over a five-run baseline (Rev. 2) | No code reads a baseline or applies the formula (`judge()` knows only the fixed limits), check-walk repeats runs only under `--record`, and the bound lets a phone pass above 191. Absolute limits need no new tooling and keep G7 true. |
| A separate probe script for the festival sites | A second copy of the probe steps (settle, freeze, sample, drift). Three options on check-walk reuse them, with the pure part in `frame-budget.mjs`. |
| Phases 0–1 after festas and One HUD finish (the AGENTS.md order) | The Natal window opens on 2026-12-01 and closes on 2027-01-10; waiting misses it. Phases 0–1 need neither feature (Dependencies) and touch `main.js` in a few lines (R13). |

## Risks & Mitigations

Sev = severity if it happens, Lik = likelihood before the mitigation (H high, M medium, L low). The Risk column is the failure mode: what goes wrong for the player or the owner.

| # | Sev | Lik | Risk | Mitigation |
|---|---|---|---|---|
| R1 | H | M | A tradition is shown wrong (the request and the programme differ: the tree, the marchas, the choirs). | The spec follows the read source and records each difference (D11, D14, D16). Every claim prop needs a V source (`dressingErrors`). The owner lives near Braga and looks at ship-look. |
| R2 | H | L | The Semana Santa tableau reads as a game. | A quiet set: no action, sound, burst, item or badge; plain figures; the bier is abstract; the pt-PT reviewer and the owner see it before any default. Rollback: `quiet` sets keep sites and drop cortejos by one data edit. |
| R3 | H | M | The martelinho reads as hitting. | Words and look rules (D17); only willing adults; a switch; no recoil animation; the reviewer checks the three languages. |
| R4 | M | H | A window with no dated calendar row shows nothing (São João 2027, Natal 2027). | `check:play3` warns from 60 days before the set's `usual_from` (the one warn rule, Part `dress`); `--strict` fails only in Phase 11 and in a phase that edits that set; the Mochila shows last year's items; D19 gives the option. |
| R5 | M | H | The budget probe does not see a festival (it is pinned to 13 May, daytime, at the walk start). | `--date`, `--time` and `--site`: gate 2 at five pairs, gate 3 at six triples at the festival sites at night; exact counts per part. |
| R6 | M | M | A site build stalls a frame (a Kit merge of up to 12 000 triangles on `lite`, 30 000 on desktop), or a first shader compile does (pets). | At most one site builds per 1 s tick; the per-kind triangle table bounds each build; `lite` props have half the bulbs. `dressing.state.buildMs` is recorded in the Phase 1 evidence for every site, desktop and phone profile; it is not a gate, since the probe's phone profile runs on the desktop CPU with no throttle. If the owner sees a hitch at ship-look, the fix is a split build (body one tick, lights the next). Pets compile their program during the walk load. |
| R7 | M | M | Pets or props sit inside a wall or on a road. | Authored points come from footway and square data; the placement rule (Seasonal dressing) tests every solid prop against the collider with no play3 blocker in it, moves the site up to 30 m, else drops the prop and logs it; check-hud asserts `walk.free` for every pet. A fix is a data-only commit. |
| R8 | M | M | Too many actions on one touch button. | Priorities keep missions and festas on top; pets keep 12 m from mission people and 6 m from finds; the direct tap reaches a pet when another action holds the button. |
| R9 | M | H | 95 new unreviewed pt entries delay ship-text. | `dress` ships at ship-look with no text. The other parts stay in preview until the reviewer signs `learn.json`, `pets.json`, `mochila.json`. `check:pt` covers all three. |
| R10 | H | M | `people.js` and `walk.js` are shared with social and the crowd (impact radius: `main.js`, `social-avatars.js`, `streetscape.js`, `social.js`, `life.js`, `roads.js`). | The changes are additive (new optional arguments, new methods). Phases that touch them run `check-social` and the full `check-walk`. `scripts/frame-budget.mjs`, its test and `perf/budgets.json` are engine-shared files too: Phase 0 edits them additively, and until the next sync a fork has no `walk.sites` (its `--site` is the fault "unknown site"). |
| R11 | L | M | The forks get code for parts with no data. | Every part mounts only for Braga and only when its data file loads. The forks hold `scripts/sync-engine.sh` (`~/Dev/guimaraes-3d`, `~/Dev/porto-3d`; AGENTS.md, Engine Lineage), not this repo; whether it copies `data/` is checked there before the first sync after Phase 1. The same check covers `scripts/frame-budget.mjs` and `scripts/frame-budget.test.mjs`: they diverge from the forks from Phase 0 until that sync, and the sync must not overwrite a fork's own `perf/budgets.json` limits. |
| R12 | H | M | A subagent's source reading was wrong. | Phase 0 reads every URL again and stores `read_on`; a row that fails moves to U and its prop leaves the data. |
| R13 | H | M | Schedule: the Natal window opens on 2026-12-01, while `braga-065` and `braga-066` stay `in-progress`, and hud-one Phases 3–8 rewrite `main.js` and `hud.js`. | Phases 0–1 run as `braga-070` on `feat/play3-dress` (**the approval, as recorded; pending the owner's confirmation:** no message of the owner is linked in this repo, so the quote comes from the session that wrote this spec. In that work the owner said, in these words, "don't ask, take defaults" and "use all resources". The spec reads that as the owner's yes to start Phases 0–1 now, beside the two in-progress features, which is an exception to the AGENTS.md rule "one feature at a time". It is a reading of general words, not an answer to a question about that rule. It differs from D15, which relaxes a content rule that the owner wrote in v2 about a religious subject and cannot be undone by a data edit; this exception only changes the order of work, and the next sentence is its undo. **Fallback:** if the owner objects, `feat/play3-dress` is parked unmerged. Nothing is lost on `main`, because `dress` is behind a flag that no city file sets (`play3_default` is absent) and the branch merges nothing until ship-look. 065 and 066 then continue alone, and `dress` ships for Natal 2027 or by the cut-off rule below). Conflict surface: `main.js` only (the `play3` parse, `sceneClock`, the lazy import, one `update` line, `debug.play3`); Phase 1 does not touch `hud.js`. `braga-070` merges first; the hud-one branch rebases onto it, and its agent resolves the conflict. Cut-down plan if Phase 1 is late: ship the sites in this order, each a data edit: `natal/republica`, then `natal/avenida`, then the rest. Cut-off: if the Phase 1 gates do not pass by 2026-12-20, `dress` stays off for Natal 2026 and ships for Natal 2027. If only the blocker work (`walk.addBlocker`) is late, the owner may allow Phase 1 to ship its sites with `walk.addBlocker` absent: `dressing.js` then calls it as `walk.addBlocker?.(shape)`, the props are walk-through, and the blocker asserts of `dress-natal` (steps 2 and 5) move to a follow-up commit. A hero prop that cannot be placed is waived for its site, not for Natal (Placement rule step 4). |
| R14 | L | H | Props clash with things outside the collider: crowd walkers pass through stalls and the tree; a prop may stand in a nature-layer tree. | Accepted for Phase 1. The placement gate writes the lane points inside each solid prop to the evidence; the owner judges the look at ship-look. A later fix drops lane points inside blockers in `people.js`. Path width is not gated: the placement checks the centre and 8 outline points, not a corridor, so the 12 × 20 m rink, the wheel, the carousel and ten stalls can narrow a path. At ship-look the owner walks round the avenida site and the rink, and names any choke point; the fix is a data edit (a prop `dx`, `dz` or a site `at`). |
| R15 | L | L | Security and privacy: `?play3`, `?now=` and `unreviewed=1` are public query flags; `localStorage` can be edited by hand. | The flags change only what the player's own browser draws and which local save keys it writes; none reaches a server. `?now=` moves the scene clock only; writes follow the wall clock (D24, D12), so a link cannot award a souvenir out of season. `readMochilaSave` cleans every field, so a tampered save gives at worst a changed local view. `emit` sends nothing unless the city config names a provider, and `dress` emits nothing. The data files are public and carry `X-Robots-Tag: noindex`. No personal data is stored or sent. |

Rollback: each part has its name in the flag list, so `?play3=` or `play3_default` can drop one part. Each phase is one commit. No phase changes a shipped save.

### Limits

These numbers are hard. The data checks fail above them; nothing is thinned at run time.

| What | Limit | Where it is checked |
|---|---|---|
| Residents | 24 in `pets.json`; 16 drawn on desktop, 8 on `lite`; 60 m show radius | `petsErrors`; `pets-core` `shown` |
| Sites drawn | 2 on desktop, 1 on `lite`, within 350 m (dropped at 450 m, swap margin 60 m); ≤ 30 000 triangles per site on desktop, ≤ 12 000 on `lite` | `sitesNear`; kit test; gate 1 |
| Calls | `dress` 4 on desktop and 2 on `lite` for sites, 2 for a cortejo; total play3 cap 10 and 8 | gate 1 |
| Cortejo figures | Σ`n` ≤ 24 on desktop, Σ`n_lite` ≤ 12; one cortejo drawn at a time, none beyond 150 m | `dressingErrors` rule 10 |
| Hammers | 12 on `lite`, 24 on desktop, within 25 m | `martelinho.js` |
| Burst points | 256 in one pool | `play3-fx.js` |
| Cortejo route | 60–400 m | `dressingErrors` rule 10 |
| Chunk bytes | Chunk budgets | `npm run build` and gzip, every phase |
| Backpack | 3 books, 12 souvenirs, 10 finds, 20 pets, 30 landmarks and the sights, 7 categories, 10 badges | `mochilaErrors` |

## Detailed Implementation

Feature id: `braga-070` for Phases 0–1 (in progress, Review status); the next free id at Phase 2 for the rest. Branch `feat/play3-dress` for Phases 0–1, `feat/play3` for the rest. One phase is one agent and one commit (two commits for Phase 5 when it splits into 5a and 5b). `npm test` and `npm run verify` pass after each phase.

### Dependencies

Festas (`braga-065`) and One HUD (`braga-066`) are `in-progress` today. The Depends-on column of the Phases table lists direct dependencies on earlier phases of this spec, and the next column lists what each phase needs from other features, by feature and phase (`066/3` is hud-one-v1 Phase 3). Phases 0 and 1 need neither feature (no menu group, no word feed, no HUD). Every other phase needs 065 and 066 `passing` as the table says. Every phase from 2 on lists Phase 1, because each uses something Phase 1 builds: the `play3` parse and `debug.play3` in `main.js`, `runPlay3` and `play3-off` in check-hud, `check-play3.mjs` with its `…Errors` slots, `--expect-play3`, `data/dressing.json`, `dressing.js` (`setsAt`, `candidates`, `placement`) or `walk.addBlocker`. Phase 0 is implied by Phase 1 and is listed only where Phase 1 is not. AGENTS.md says "one feature at a time". Default (Open question 1, taken; R13 records the approval and the fallback): Phases 0 and 1 run now, as their own feature `braga-070` `in-progress`, because the Natal window opens on 1 December; 065 and 066 resume after Phase 1, and Phases 2–11 wait for them.

APIs that v3 uses and that exist today only in a hud-one plan (checked on `main`: `src/hud.js:536` `menu.add` takes `{ id, label, icon, modes, checked, onPress }`; `src/learn.js:411` `api = { update, dispose }`, with `openBook` on `debug.learn` only):

| API | Added by | Used by v3 in |
|---|---|---|
| `menu.add({ group, order })`, `menuModel(items, mode)`; the Caderneta item grouped | hud-one Phase 3 (`066/3`) | Phase 3 (Mochila item, group `play`), Phase 9 (`sorte-off`, group `settings`) |
| `learn.syncWords()`, `learn.openBook()` in the learn `api`, and `createLearn({ festasWords })` | hud-one Phase 5 (`066/5`, finding F7) | Phase 3 (the Palavras button; `words()` feed), Phase 5 |
| The review footer `.hud-foot` and `mark` | hud-one Phase 5 (`066/5`) | Phases 3, 7 (card and sheet footers) |
| `learn.summary()`, `learn.meet(id)`, `learn.addProvider(fn)`, `createLearn({ providers, onLook })`, the `extra` and rank in `buildCandidates` | v3 Phase 5 itself (Part `words`) | Phase 3 reads `learn.summary` when it exists and shows the null case (rings at 0, no button) until Phase 5; Phases 6, 7, 9, 11 |
| `installCaderneta(…).buildModel()` | v3 Phase 3 | Phases 3, 11 |

### Phase gates (every phase)

1. `npm test`, `npm run verify`.
2. `node scripts/check-play3.mjs` (from Phase 0; errors fail, warnings print). `--strict` only in Phase 11 and in a phase that edits a warned set (Part `dress`, the warn rule; `--strict` fails on a warn, never on the `hours_basis` notice).
3. `node scripts/check-hud.mjs` gate mode with the default states at four sizes and three languages, plus the phase's own states.
4. Budgets: gate 1 of Budgets for the phase's parts; gates 2 and 3 at the pairs and triples the phase can change, each with its reference run (Budgets › Gates); the chunk sizes by the command of Chunk budgets.
5. A phase that touches `src/walk.js` or `src/people.js` also runs the full `node scripts/check-walk.mjs` (not only `--budget only`) and `node scripts/check-social.mjs` (R10).
6. Evidence in `docs/evidence/play-mobile-v3/phase-<n>.json` and screenshots that the agent has read. `docs/` is git-ignored: every evidence file is added with `git add -f`.
7. `play3-off` grows with the parts. A phase that adds a play3 data file (`mochila.json`, `pets.json`), a lazy chunk, an action, a menu item, a status chip or a scene object adds it to the structural asserts of `play3-off` (no request for the file or chunk, no such object, no such `hud` entry with `play3` off). Phase 2 adds `mochila.json`, Phase 3 the Mochila menu item and tools button, Phase 4 the `play3-walk` and `play3-fx` chunks, Phase 5 that no static Look provider is registered (so none of the new binds gives a candidate), Phase 6 `pets.json` and the `pets` mesh, Phase 7 the `pet-stroke` action, Phase 9 the `sorte-tap` action, the `sorte` status and the `sorte-off` item. Phase 11 runs `play3-off` once more with every row. CUJ 12 and G9 are true when every added row passes.

### Phases

| # | Name | Depends on (phases) | Needs from other features | Parts |
|---|---|---|---|---|
| 0 | Gate, facts, reference runs | — | none | none (no app change) |
| 1 | Dressing engine and Natal | 0 | none | `dress` |
| 2 | Mochila core, store, data | 1 | 065 `passing` (`festas-core` constants) | `mochila` (no UI) |
| 3 | Mochila sheet | 1, 2 | 065; `066/3` (menu `group`, `order`); `066/5` (`openBook`, `syncWords`, `mark` footer) | `mochila` |
| 4 | Postcards, sights, the shared fx | 1, 3 | `066/3` | `mochila` |
| 5 | Words everywhere (5a code, 5b data when the diff passes 400 lines) | 1, 3 | 065; `066/5` (`festasWords`, `syncWords`, `openBook`) | `words` |
| 6 | Pets in the scene | 1, 5 | none beyond Phase 5 | `pets` (no play) |
| 7 | Pet play | 1, 3, 4, 5, 6 | `066/3`, `066/5` | `pets` |
| 8 | São João dressing and cortejos | 1, 4, 7 | none (`getFx` from Phase 4; `play3-audio.js` from Phase 7) | `dress` |
| 9 | Martelinho and sorte | 1, 3, 4, 5, 7, 8 | `066/3` (group `settings`, `checked`) | `sorte` |
| 10 | Semana Santa (**conditional**: only after the owner's yes) | 1, 3, 5, 7, 8 | the owner's yes to Open question 3 | `dress` |
| 11 | Souvenirs, map mode, final gate | 1 to 9, and 10 only if it ran | everything above that was built | all built parts |

**Phase 11 without Phase 10.** If the owner has not said yes to Open question 3 (or says no) when Phase 11 starts, Phase 10 is cut and "all" reads "all except 10": `semana-santa` is out of `data/dressing.json`; CUJ 10 and its row, the gate state `dress-semana-santa`, the triple `se-braga` × `p-enterro` and the pair `p-enterro` leave `play3-all`, the budget gates and G1; `quietNear` stays "false while no quiet set is in the data"; `check-play3 --strict` runs on the data that exists (no `semana-santa`, so no `hours_basis` notice either). The owner's later yes adds Phase 10 as its own reviewed phase and a re-run of Phase 11's final gate.

Phase 9 lists 1 (the `play3` parse, `debug.play3`, `runPlay3`, `play3-off`, `check-play3`), 3 (the Mochila and the `H` row of `KEYS_HUD`), 4 (`getFx`), 5 (`learn.meet`), 7 (`getAudio`, `squeak`, `quietNear`) and 8 (the set `sao-joao` and the crowd that carries hammers). Phase 8 lists 7 only for `play3-audio.js`; the fx file now comes from Phase 4.

#### Per-phase review rule

**Phases 0 and 1 are the contract of this file. Phases 2–11 are a plan.** Before any of Phases 2–11 is built, its agent writes a short spec of its own (`docs/specs/play-mobile-v3-phase-<n>.md`, tracked with `git add -f`) from the summary below, and that spec goes through its own EGM review until it has no open Major, at most five rounds, as for this file. Only then does the build start. The summary of a phase in this file lists scope, files and gate states; it is not a build contract. Where it and the phase spec differ after the review, the phase spec wins, and the agent adds a one-line pointer to this file.

**Ids.** A finding id is `<reviewer>-<round>-<n>`. The reviewer is `structural`, `design_critic`, `implementation_readiness` (`impl` in short) or `codebase_details`. So `impl-4-3` is `implementation_readiness`, round 4, finding 3. Each row below says what the finding is, so the tables are complete without the report files.

**What binds each phase (Rev. 5.1).** Unless a phase review changes it, and records the change in the phase spec and as a one-line pointer here, the following bind every phase from 2 to 11: the Decisions (D1–D36, so each phase checks the rows named below, and the others are context); the Non-Goals; Flag and wiring, Clocks, Saves and HUD hooks (ids, keys, priorities, ranges); the Part sections for the parts the phase builds (signatures, constants such as `hash01`, `QUIET_M`, `STROKE_M`, the 144-triangle quadruped, `PET_REST_S`); Budgets (Caps, Chunk budgets, Probe options, Gates); and Limits. The phase summaries below, the Risks and the `ui.js` row table are drafts: a phase review may change them. The Content tables bind as data the phase must use or replace by a reviewed table (rule for text not written here). In the table, the parts, content, budget rows and D-rows are the ones the phase review checks first.

| Phase | Parts (Proposed Architecture) | Content tables | Budgets and Limits rows | D-rows |
|---|---|---|---|---|
| 2 | `mochila` core, Saves, Analytics (no event yet) | Backpack: sections, slots, items; Sources | `mochila` chunk ≤ 6 000 B; Limits "Backpack" | D5, D6, D7, D9, D24, D30 |
| 3 | `mochila` sheet, HUD hooks (sheet, menu, tools button), Shell additions (`menu.add`, `action.set`) | Backpack; Famous places (slots); `ui.js` rows (Phase 3) | `mochila` ≤ 6 000 B, CSS ≤ 2 000 B, main +1 000 B; `mochila` is DOM (0 calls) | D2, D6, D7, D21 |
| 4 | `mochila` (`play3-walk`), Shared modules (`play3-fx`), Analytics (`place_visit`) | Famous places and the gap table; Sources; `ui.js` rows (Phase 4) | `play3-walk` ≤ 2 000 B, `play3-fx` ≤ 1 500 B; shared burst row (1 call, 0 triangles); 256 burst points | D10, D24, D34, D35 |
| 5 | `words` (the bind table, `buildCandidates`, `summary`, `meet`) | Words by category; Sources (none new) | `words` is DOM (0 calls); main +1 000 B | D1 (learn flag), D8, D12, D36 |
| 6 | `pets` (geometry, shader, placement) | Pets (breeds, residents) | `pets` row (1 call; 1 200 / 2 400 triangles); `pets` ≤ 7 000 B; Limits residents (24, 16, 8, 60 m) | D4, D20, D23, D33 |
| 7 | `pets` (play), HUD hooks (`pet-stroke`, `pet-card`, Look on a phone), Shared modules (`play3-audio`) | Pets; `ui.js` row (Phase 7) | `play3-fx` + `play3-audio` ≤ 2 500 B | D2, D3, D5, D16, D24, D25, D33 |
| 8 | `dress` (cortejo, sky), Frames, Field rules | Seasonal dressing › `sao-joao`; Sources | `dress` cortejo row (2 calls); `dressing` + `kit` + `cortejo` ≤ 14 000 B; gate 2 at both São João pairs, gate 3 at three triples; Limits figures and route | D14, D16, D22, D26, D27, D28, D32, D35 |
| 9 | `sorte`, HUD hooks (`sorte-tap`, status, `sorte-off`), Shell additions (`people.near`) | Sources (`webraga-martelinhos` stays out); `ui.js` rows (Phase 9) | `sorte` row (2 calls); `martelinho` ≤ 4 000 B; Limits hammers (12, 24, 25 m) | D2, D17, D18, D24, D25, D30, D31 |
| 10 | `dress` (quiet set, `quietNear`), Field rules (`hours_basis` notice) | Seasonal dressing › `semana-santa`; Sources | gate 3 `se-braga` × `p-enterro`; the cortejo row | D15, D16, D25, D32 |
| 11 | all built parts, Rollout | Souvenirs (Backpack); `ui.js` rows | gate 2 and gate 3 at every pair and triple that exists; `play3-off` final | D13, D21 (Rollout) |

**Deferred findings are inputs.** Every finding of rounds 1 to 5 that an earlier resolution deferred to a phase is an input to that phase's review: the phase spec lists how it settles each, or why it does not apply. Rounds 1 to 3 deferred nothing (every finding was fixed or contested). The deferred items are:

| Phase | Findings the phase review must settle |
|---|---|
| all of 2–11 | structural-5-7 (the phase summaries omit the `play3-off` extension that Phase gates item 7 requires: the phase spec lists it); structural-5-8 (ids are decoded above); structural-5-11 (split very large cells in the phase spec) |
| 2 | impl-4-3 (text of the souvenir rows, badges and `ui` strings; the draft rule of Content applies until then) |
| 3 | structural-4-14 (one canonical table for the `ui.js` rows; today three lists); impl-4-3 (Mochila strings); structural-5-9 (UI strings with no canonical table; the toast "Boa sorte! Sorte +1" drifts from the `ui.js` rows); `hud.js` `menu.add` options after `066/3`; `KEYS_HUD` and `NON_HUD` live in `scripts/hud-core.test.mjs` (not in `hud-core.js`), and the keys table of hud-one |
| 4 | the `natal-entry` and `postal` states with `play3-fx` now created here |
| 5 | impl-4-2 (the one binding path and its example entry; `check-learn` proof); design_critic-4-9 (the `pet` bind lists breed ids but the word depends on sex: how `check-learn` proves that `cadela` is reachable, which needs female residents); impl-4-3 (the 95 lines, the 9 phrases); design_critic-5-4 (reachability of words: the `road` rank against the `ambient` rank, the fireworks word); implementation_readiness-5-11 (the `o gato` / `a gata` bind to the same pet, and the one-anchor-one-word conflict it creates); codebase_details-5-2 (the bind table says "no other kind is allowed" but omits `poi`, `furniture`, `landmark` and `terrace`, which all 22 shipped entries carry: the table must list them, or `check-learn` rejects shipped data) |
| 6 | impl-4-4 (the pet shader: a per-part table of the 12 boxes, offsets, the pose transforms for sit, lie, loaf and stand, wag timing, `iLook` ids, the map from `h` to `leg` and `len`) |
| 7 | impl-4-4 (pose and wag timing in play); design_critic-4-12 (`walk.onTap`: the hook point in `walk.js`, no theft of taps from look-drag, ride or person select; a walk test); the phone step of the Look rule (HUD hooks); structural-5-9 (pets `{ m, f }` against the `{o}` placeholder of the strings) |
| 8 | impl-4-5 (cortejo routes as coordinates or a derivation rule recorded in evidence; `cortejoPose` stream semantics: entry, exit, loop, spacing, `speed_ms` with `n`, `on`); design_critic-4-11 (`pin()` in the production chunk); codebase_details-5-6 (the "504 triangles each" of a cortejo figure has no cited source: use `createFigurePool().trianglesEach`, `people.js:385`, or record it in the evidence); structural-5-5 (CUJ 8 is written in its 2027 form; restate it in the 2026 form that the gate runs) |
| 9 | impl-4-6 (carrier hash; the function and seed are now named in Part `sorte`, so the review checks the gates); `menu.add` of the `sorte-off` item; Phase 9 `hud.js` edit list; design_critic-5-3 (settled in Rev. 5.1: drawn, moving carriers only; the review checks the `people.near` stamp and the `gen` rule on the code); design_critic-5-7 (incoming taps are on by default and the first can come before any hint: receive none until the player has given one, or show the hint first, or justify it); structural-5-9 (the toast text) |
| 10 | impl-4-5 (the two procession routes); D15 and Open question 3 (the owner's yes); the `hours_basis` notice (Part `dress`) |
| 11 | structural-4-15 (the Natal visit step of `play3-all`); the CUJ table of Proposed Architecture; Phase 11 without Phase 10 (Phases table) |

**Outcome at the cap of a phase review.** A phase review has at most five rounds. If a Major is still open after round 5, the phase spec is accepted at the cap, as this file is: it is marked "Rev. X.1 — accepted at the EGM cap (5 rounds)" (X is its last revision), its own "Review status" section lists every open Major and Nit, and the build may start. There is no waiver and no cut by the agent. Two limits: (1) a Blocker is never accepted at the cap: the owner decides whether the phase is rewritten or cut; (2) an open Major that would raise a budget limit, drop a Non-Goal, or relax a rule the owner wrote (D15) is not accepted either: that part of the phase is cut and listed. Each open finding of a phase spec is an input to the gate that proves the phase (the gate state names it) and to the owner at ship-look or ship-text.

#### Phase 0 — gate, facts, reference runs

No app change. This phase and Phase 1 are the build contract; the checklist of Appendix A tests the build against it.

- Files:
  - `scripts/frame-budget.mjs`: `probeFor` (Budgets › Probe options), exported, pure. `waitWalk(page, url, probe)` is unchanged; it reads `probe.date` of the copy it gets.
  - `scripts/check-walk.mjs`: the options `--date`, `--time`, `--site`, parsed by `probeFor`; a fault exits 2. `--record` with any of them exits 2 with a message, as `--record` with `--query` does today. `--site`: the teleport, the turn and the start check against the pose (Probe options). `--pose-search <input.json>`: the pose tool (Probe options, "Tool (Phase 0)"; the input and output files are `docs/evidence/play-mobile-v3/phase-0-pose-input.json` and `phase-0-poses.json`). No `--runs`, no `--json`, no baseline mode.
  - `scripts/frame-budget.test.mjs`: `probeFor` cases: no option gives a deep-equal copy; `time: 'night'` turns `#walk&time=day&weather=clear&live=0` into `#walk&time=night&weather=clear&live=0`; `time: 'dusk'` is a fault; `site: 'praca-republica'` sets `start` to that pose; `site: 'nowhere'` is a fault; `date` replaces `probe.date` and a bad date is a fault; the input probe is not changed.
  - `perf/budgets.json`: `walk.sites` with the three poses of the pose rule, recorded as provisional (Probe options; Phase 1 re-derives them after placement). No limit changes. `frame-budget.mjs`, its test and `perf/budgets.json` are engine files that the forks sync (R11): the Phase 0 edits are additive, and a fork without `walk.sites` gets the fault "unknown site" for `--site`.
  - `scripts/check-play3.mjs` (new): resolves the city through `scripts/city-lib.mjs` (`--city`, default braga) and exits 0 with "play3: no data" for any other city; reads `data/dressing.json`, `data/mochila.json` and `data/pets.json` when each exists. In Phase 0 it has only the file loop and prints "play3: no data"; Phase 1 adds `dressingErrors` and the warn rule (D19), later phases their own `…Errors`.
  - `package.json`: `"check:play3": "node scripts/check-play3.mjs"`.
  - `scripts/verify.mjs`: a step `{ name: 'play3', cmd: ['node', 'scripts/check-play3.mjs', '--city', CITY], needs: [] }`. `needs` must be empty: `verify.mjs` skips a step when any listed file is missing, and the script itself handles absent files.
  - `feature_list.json`: `braga-070` "Play v3 phases 0–1: budget probe at festival sites, Natal dressing behind ?play3=dress (docs/specs/play-mobile-v3.md rev. 5.1)", `in-progress`.
  - `docs/evidence/play-mobile-v3/sources.md`: each URL of Sources read again, with the quote, the status and `read_on`; for each Wikipedia row, whether the page carries a "no sources" tag (Sources, Status rule). A row that fails moves to U, and its prop leaves the plan (R12). For `natal-braga` it also records the sentence about lights on the Avenida Central that the calendar row cites (D29), and whether the page holds any sentence about the Rua do Souto, other lit streets or garlands; with none for the Souto, its garlands stay a look rule.
  - `docs/evidence/play-mobile-v3/phase-0-walk-*.txt`: the reference runs (no play3, no `--query`) at the pair `p-natal` and the two triples `praca-republica` × `p-natal` and `avenida-central` × `p-natal` (Gates; `--date 2026-12-10T18:30+00:00 --time night`, scene hour 23.5), one run each, both profiles, the check-walk output saved by `tee`. The two triples run from the provisional poses; they are the pre-placement record (Phase 1 repeats them from the final poses). Evidence files are added with `git add -f` (`docs/` is ignored).
- Gate: `npm test` and `npm run verify` pass; the default `check-walk` run (no new option) passes unchanged; each of the three reference runs printed a summary line per profile (no fault); a reference run over a limit is written in `docs/evidence/play-mobile-v3/phase-0.json` as a finding (Budgets › Gates). There is no `baseline.json`.

#### Phase 1 — dressing engine and Natal

Part `dress` only; no text, no HUD, no festas, no learn.

- Files:
  - `src/dressing-core.js` (pure, the API under Part `dress`: `addDays`, `setsAt`, `dayOn`, `whenOn`, `lightsOn`, `onProps`, `propAt`, `sitesNear`; the cortejo functions come in Phase 8). It imports `calendar-core.js` only.
  - `src/dressing-check.js` (node-only: `dressingErrors`, with the imports of Pure core; never in a browser chunk).
  - `src/dressing-kit-kinds.js` (the `KINDS` list, node-safe) and `src/dressing-kit.js` (builders `arvore-natal`, `grinalda`, `banca`, `casa-pai-natal`, `carrossel`, `roda-gigante`, `pista-gelo`, `bolo-rei-gigante`; octahedron bulbs; the base skirt; the per-kind triangle table; the models of the subsection Phase 1 kit builders).
  - `src/dressing.js` (`createDressing`, Part `dress`, with `placement()`).
  - `data/dressing.json`: the three points, the source `natal-braga`, the set `natal` with its five sites (Seasonal dressing), `on_way` on the garlands, `solid_wd` on the rink. No `word` fields yet (the glossary words arrive in Phase 5).
  - `src/walk.js`: `addBlocker` through the `also` hook, `state.blockers` (Shell additions: `GROW`, the step-out of extent + 2 m, no install on a null step-out), and the test-only `rebuildStreet()` (`walk.addBlocker` item 8). `src/walk-collide.js`: the pure `shapeHit(shape, x, z, grow)`; `scripts/walk-collide.test.mjs`: its cases (Frames).
  - `scripts/check-walk.mjs`: `--expect-play3` (Probe options).
  - `perf/budgets.json`: `walk.sites` re-derived after placement (Probe options, provisional poses). `docs/evidence/play-mobile-v3/phase-1.json` (with `dropped`, `hero_waivers`, `byte_cuts`, the `gap` and `hgap` of each solid prop, the real chunk sizes, the result of the rebuild mutation check, the placement lane counts, the re-derived poses with P, B, T and the old poses; key shapes: `dropped`, `hero_waivers`: `[{ site, kind, dx, dz, why, hero? }]`; `byte_cuts`: `[{ cut, bytes_before, bytes_after }]`; `gap`, `hgap`: `{ "<site id>/<kind>/<index>": metres }`; `lanes`: `{ "<site id>/<kind>/<index>": count }`; `poses`: `{ "<site id>": { old: { x, z, yaw }, new: { x, z, yaw }, P, B, T } }`), the `phase-1-walk-*` tee outputs, `feature_list.json` (`braga-070` stays `in-progress` until Phase 1 passes, then `passing`). Evidence is added with `git add -f`.
  - `src/main.js`: the `play3` parse (D1, Flag and wiring, including the implications: a part other than `dress` implies `hud=2`, `festas=1` and `learn=1`; `pets` and `sorte` add `dress`), `sceneClock`, `debug.play3` with getters at boot when `play3` is non-empty, the lazy `import('./dressing.js')` on the first walk entry with `{ scene, project, heightAt, material: marks.material, walk, entries: calendarLoad, sceneClock, lite: LITE, reducedMotion, debug }` and its own `catch`, `dressing?.update(dt)` after `festas?.update(dt)`.
  - `scripts/dressing.test.mjs`, `scripts/check-play3.mjs` (imports `dressingErrors` from `dressing-check.js`; adds the warn rule), `scripts/check-hud.mjs` (`runPlay3` and the states `play3-off`, `dress-natal`), `vercel.json` (an `X-Robots-Tag: noindex` row for `/data/dressing.json`, as `learn.json` and `festas.json` have), `src/EGM.md` (the new files).
- Unit tests (`scripts/dressing.test.mjs`):
  - `addDays`: the six cases under Pure core (month ends, year end, leap and common February).
  - `setsAt`: on at 20261201 and 20270110, off at 20261130 and 20270111; off in 2027-12 (the 2027 row has no dates, D19).
  - `dayOn`: `all`; `start`, `start+2` (20261203); `end`, `end-2` (20270108); a full date of the entry's year and of another year (off); a range `{ from: "start", to: "2027-01-06" }` on 20270106 (on) and 20270107 (off); `peak` with the São João 2026 fixture at the five stamps under Field rules (on, on, off, off, and the hours case through `whenOn`); `peak` on an entry with `peak: null` is false.
  - `whenOn`: hours `from` inclusive, `to` exclusive; a wrap 21:00–02:00 at 01:00 tests `addDays(ymd, −1)` (a `day` that held yesterday and not today is on); the wrap on the 1st of a month (`{ day: "2026-11-30" }` with `year` 2026, 21:00–02:00, at 20261201 01:00 is on); `to: "00:00"` means until midnight.
  - `lightsOn` with the Natal 2026 entry and 17:30–08:00: 20261210 at 13 (off), 19 (on), 23.5 (on), 8.5 (off); 20261201 at 2 (off: no evening of the window yet); 20261202 at 2 (on).
  - `onProps`: the avenida site on 20270106 (all props) and 20270107 (none); the municipal site on 20261212 (one) and 20261210 (none).
  - `propAt` at headings 0, 82 and 90, and the `shapeHit` cases of `walk-collide.test.mjs`: the cases under Frames.
  - `sitesNear`: order; ties keep the input order; `max`; a site beyond `SITE_NEAR_M` (350 m) never joins; a shown site stays at 400 m and is dropped at 460 m; hysteresis against the farthest kept site (a new site 70 m nearer than the farthest replaces it when the cap is full; one 50 m nearer does not); a shown site absent from the input (no on prop) leaves.
  - Kit triangles (`dressing-kit.js` in node, as `kit-holes.test.mjs` imports three): each Phase 1 kind, desktop and `lite`, at or under its row of the per-kind table.
  - The warn rule and the `hours_basis` notice (Part `dress`): the four fixture cases listed after the rules, on pinned dates.
  - `dressingErrors`: one failing fixture per rule 1–15, and the real `data/dressing.json` gives `[]`. Rule 9 on the real data: moving `natal/avenida` to the landmark point fails it. Rule 12 on the real data: moving `natal/souto` 10 m north fails it.
- check-hud: a runner `runPlay3(sizeId, lang, state, tag)`, dispatched like `runFestas` (`PLAY3_STATES = ['play3-off', 'dress-natal']`, joined to `GATE_STATES`). Its URL builder does not add `hud=2` and does not use the fixed `HASH`: `${BASE}play?intro=0&lang=${lang}&quality=${q}${extra}#walk&time=${time}&weather=clear&live=0`, with `q = 'low'` on `phone-p` and `phone-l` and `q = 'ultra'` on `tablet` and `desktop`. The clock is pinned per step with `page.clock.setFixedTime` before `goto` (`PLAY3_CLOCK`). Poses come from `perf/budgets.json` `walk.sites`. It skips the HUD asserts of the walk states (`__braga.hud`, the layout class). The play3 states run at `phone-p` and `desktop`, language `en` only: `dress` shows no text (D34). `runGate` loops `SIZE_IDS × LANGS × states` and calls `runPlay3` for each play3 state; `runPlay3` returns at once, with no page load and no counted fault, unless `sizeId` is `phone-p` or `desktop` and `lang` is `en`. "Phone" in the asserts below means `__braga.perfSystem.lite === true`, which the runner asserts first (and `false` on desktop).
- `PLAY3_CLOCK` (check-hud constant: step id → page clock for `page.clock.setFixedTime`, and the `time=` value in the hash). The scene date comes from the clock and the scene hour from `time=` (`PRESET_HOUR`: morning 8.5, day 13, sunset 19, night 23.5; D27):

  | Step | Page clock (ISO instant) | `time=` | Scene date, hour | Why |
  |---|---|---|---|---|
  | `play3-off` | `2026-12-10T18:30:00+00:00` | `night` | 20261210, 23.5 | a Natal night: a leak would show |
  | `dress-natal` 1 and 2 | `2026-12-10T18:30:00+00:00` | `night` | 20261210, 23.5 | Natal on, lights on |
  | `dress-natal` 3 | `2026-12-10T18:30:00+00:00` | `day` | 20261210, 13 | lights off by day |
  | `dress-natal` 4 | `2026-12-12T18:30:00+00:00` | `night` | 20261212, 23.5 | the one day when `natal/municipal` has its prop |
  | `dress-natal` 5 | `2026-05-13T12:00:00+01:00` | `night` | 20260513, 23.5 | no set on: zero draw, and the placement rule runs with no blocker |
  | later states | named in their phase | | | Phases 8, 9 and 10 list their own steps |
- Gate state `play3-off` (CUJ 12, dress part): `extra = '&hud=2&festas=1&learn=1'`, no `play3`, clock `2026-12-10T18:30:00+00:00`, `time=night`. Asserts, all structural: no request URL matches `/dressing/` (no `dressing.json`, no `dressing*` chunk); `window.__braga.play3 === undefined`; `__braga.scene.getObjectByName('dressing')` is undefined; `__braga.walk.state.blockers` is 0 or absent. No draw-call comparison (the absolute limits of the default `check-walk` run cover the count).
- Gate state `dress-natal`, `extra = '&play3=dress'`. Each step is its own page load:
  1. Clock `2026-12-10T18:30:00+00:00`, `time=night`, teleport to the `praca-republica` pose, then wait until `state.sites` holds `natal/republica` (at most 5 s). `state.sets` is `['natal']`. Phone: `draw.calls` is 2 (one site, body and lights). Desktop: `draw.calls` ≤ 4. `siteTris['natal/republica']` ≤ 12 000 on the phone and ≤ 30 000 on desktop. The scene holds `dress-natal/republica` and `dress-natal/republica-lights`, both `castShadow` and `receiveShadow` false; the lights mesh is visible. `state.props` holds an `arvore-natal` for `natal/republica` (the hero prop is present). If `phase-1.json` `hero_waivers` lists the tree (Placement rule step 4), the site is not in the data: this step, step 2 and the tree part of step 5 are skipped, the evidence names them as skipped, and the first step then runs at the `avenida-central` pose on `natal/avenida`. For each built site the body mesh's bounding sphere centre is within 100 m of `siteAt` and its radius is under 150 m (Browser part, Culling). Heights, in metres (scene units × 4): for every entry of `state.props`, `|y − walk.standAt(x, z).y|` ≤ 0.3, with a fresh `standAt` call (the build may have read a surface that moved), and the body mesh's `geometry.boundingBox.min.y` is within 0.1 of the lowest `y − 0.6` of its props (the Kit really sits where the state says; this is not a re-read of the same number). For each solid prop the evidence records the spread of `standAt` over its centre and its 8 outline points (`gap`) and the same spread over `heightAt` (`hgap`; Placement rule step 6); a value over 0.6 (the skirt) fails.
  2. The solid tree, same page. The tree centre is the `state.props` entry of kind `arvore-natal` (`tree.x`, `tree.z`, scene units). `walk.teleport(tree.x, tree.z)` returns false. Approach: the start point is `walk.freeNear(q.x, q.z, 3)` (it returns `{ x, z }` or null; null is a fault), where `q` is the tree centre plus 6 m along compass 262° (the bearing of the pose rule: `q = tree + 6 · S · (sin 262°, −cos 262°)` in scene units); `walk.teleport` to it, `walk.turn(Math.atan2(tree.x − p.x, −(tree.z − p.z)), 0)` (the yaw convention of `walk.js`), then `walk.setInput(0, 1)` for 3 s (as check-walk drives a walk). The walking speed is `SPEED` = 1.4 m/s (`walk.js:30`), so 3 s is 4.2 m, twice the 2.1 m that the walker needs from 6 m to the stop at 3.9 m; a slower speed than 0.7 m/s would fail the step, and the step then lengthens to 6 s. The walker's distance to the tree centre ends ≥ 3.5 m and ≤ 4.5 m (it reached the tree and stopped at `r + GROW` = 3.9 m).
  3. Clock as step 1, `time=day`, the same pose: the lights mesh is hidden; phone `draw.calls` is 1.
  4. Clock `2026-12-12T18:30:00+00:00`, `time=night`: one teleport per site, to `walk.freeNear(a.x, a.z, 40)` with `a = state.siteAt[site id]` (null is a fault); wait until the site is in `state.sites`. Every one of the five sites builds; `natal/municipal` has no lights mesh. Per site `siteTris` within its cap; the per-prop height assert of step 1, including `gap` and `hgap` for every solid prop of the site (the five sites lie on or outside the walk district: Placement rule, Ground assumption); the bounding-sphere assert of step 1. Each garland centre of `natal/souto` is `walk.free`.
  5. Clock `2026-05-13T12:00:00+01:00`, `time=night`: `state.sets` is empty; `draw` is `{ calls: 0, tris: 0 }`; `walk.state.blockers` is 0. Then the placement rule (Seasonal dressing) on `dressing.placement()`; the lane-point counts go to the evidence. A hero prop (`arvore-natal`, `pista-gelo`) that is missing from the data must have an entry in `hero_waivers` of `phase-1.json`; a hero prop missing with no entry fails the phase (Placement rule step 4). A waiver does not fail it. Then the step-out test, for each solid prop of `placement()` with an extent of 3 m or more (the tree, the wheel, the carousel, the rink): `walk.teleport` to its centre (free, by the placement rule), `const off = walk.addBlocker(shape)` with the placement shape, and assert that the walker's position is outside `shapeHit(shape, …, GROW)` and `walk.free` is true there, then `off()` and `walk.state.blockers` is 0. A walker caught inside the rink or the wheel is not trapped. The rebuild test of `walk.addBlocker` (item 8 there) also runs here. The `byte_cuts` of the chunk budget, if any, are in the evidence.
  6. Screenshots at night of the tree, the market and the Rua do Souto garlands, read by the agent. **Where the owner walks at ship-look.** At the walk start a phone shows only the rink of `natal/municipal`, and the tree is 544 m away and the market about 480 m, so the start can read as "almost no Christmas". The ship-look note tells the owner to teleport to the `praca-republica` and `avenida-central` poses (or use "Go there" on the Natal row, which faces the market after Phase 11), and to walk the Rua do Souto east end to west end. One screenshot of the tree from the edge of the square, with the Arcada in view, for the proportion of a 28 m tree to the square (`TREE_H`, a look choice): the owner judges it at ship-look, and the height is one constant in `dressing-kit.js`. `state.buildMs` of every site, both profiles, goes to the evidence (not gated, R6).
- Budgets: gate 1 for `dress` sites; gate 2 at `p-natal` and gate 3 at the two Natal triples (`praca-republica` × `p-natal`, `avenida-central` × `p-natal`), each with `--query 'play3=dress' --expect-play3` and its reference run (no `--query`, no `--expect-play3`), run from the poses as re-derived after placement; all against the absolute limits. The play3 run prints `play3 draw` (a run that drew nothing is a fault, not a pass). Chunk bytes by the command of Chunk budgets (Phase 1 ≤ 9 000 B; the drop order is in Phase 1 kit builders). Phase 1 runs the full `check-walk` and `check-social` (it touches `walk.js`).
- After the gate: ship-look may turn on `play3_default: ["dress"]` for December 2026 (Rollout).

#### Phase 2 — Mochila core, store, data

Files: `src/mochila-core.js`, `src/mochila-store.js`, `data/mochila.json` (items, badges, `ui`; `sights` empty), `scripts/mochila.test.mjs`, `scripts/check-play3.mjs` (`mochilaErrors`), `scripts/check-pt.mjs` (the new file as an input), `data/lt-exceptions.json`, `vercel.json` (`noindex` for `/data/mochila.json`). Unit tests: `readMochilaSave` (bad JSON, wrong `v`, each bad field); `stroke` (first of the day, repeat, next day, levels at `d` 1, 3, 7); `nightYmd` (23 June 23:00 and 24 June 01:00 give 20270623; 24 June 09:00 gives 20270624); `sorteTap` (cap 15, milestones once per night day, a new night day resets `n`, `best` keeps the maximum); `grant` (new, repeat, new year with `years: true`; a second year with `years: false` returns false); `visit`; `mochilaModel` with every source null and with full fixtures; `badgesFor` (`sao-joao-2027` from `best` 15); the store with blocked storage.

#### Phase 3 — Mochila sheet

Built as `docs/specs/play-mobile-v3-phase-3.md` (Rev. 5.1, feature braga-073); where that file differs from this section, it wins (seven sections until Phase 6, image icons with a glyph fallback, the chunk ceiling X of its Bytes rule, the section id of `mochila_open` in `type`).

Files: `src/mochila.js`, `src/mochila.css`, `src/caderneta.js` (`buildModel()`, Part `mochila`), `src/hud.js` (`menu.add({ kbd })`, `action.set({ icon })`), `scripts/hud-core.test.mjs` (the fixtures `KEYS_HUD` and `NON_HUD` live here, not in `src/hud-core.js`: `KEYS_HUD` gains `pet-stroke` C, `sorte-tap` H, `mochila` B; `NON_HUD` unchanged, D2), `src/hud-core.js` only if the keys table of hud-one needs a row, `src/main.js` (install with the getters of Part `mochila`, the tools button), `src/locales/ui.js` (the Phase 3 rows), `src/events.js` (`mochila_open`), `scripts/check-hud.mjs` (states `mochila`, `map-mochila`). `mochila`: seeded festas, missions, quest, game and mochila saves; the menu item and key B open the sheet; the eight sections in order; counts equal the saves; a slot tap shows the detail; "a Caderneta" opens the Caderneta; every other save is byte-equal after; slots are 64 px or more; the footer shows while `mark`. `map-mochila`: the tools button opens it; with a place card open first, `LEGACY_PANELS` is null (hud-one G4).

#### Phase 4 — postcards and sights

Files: `src/play3-walk.js` (`createPlay3Walk`: the visit tick, the Natal entry line), `src/play3-fx.js` (the shared `Points` cloud with its three burst kinds; moved here from Phase 7 because the postcard burst needs it first; Shared modules), `src/main.js` (the lazy imports on walk entry under `mochila`, `getFx`, `play3Walk?.update(dt)`, `play3Fx?.update(dt)`), `data/mochila.json` (`sights`, each with a source read in this phase; `ui.entry_natal`), `src/locales/ui.js` (the Phase 4 rows), `scripts/check-hud.mjs` (states `postal`, `natal-entry`), `src/events.js` (`place_visit`). `postal`: teleport to 45 m and then 35 m from the Sé: no toast, then the toast in the UI language and `places['se-braga']`; no burst at a religious landmark, a burst at the Arco da Porta Nova (`getFx().state.draw` is `{ calls: 1, tris: 0 }` while it lives, 0 after; no burst under reduced motion); a second visit writes nothing; in a visit nothing is written and the visit line shows once. `natal-entry`: scene clock 2026-12-10, `/play?play3=1`: the entry line shows once; with `play3=dress` alone it does not.

#### Phase 5 — words everywhere

Files: `src/learn-core.js` (`extra`, the rank by bind key), `src/learn.js` (`providers`, `addProvider`, `onLook`, `summary`, `meet`, the `menu` rule; the `learn-look` action drops `name` while `mark`, as the Review mark rule of HUD hooks says — today it always sets it), `data/learn.json` (the 95 entries, the 9 phrases, `cat` on all 117), `src/dressing.js` (`candidates(pos)`: one candidate per shown prop whose kind a `bind.decor` names), `src/main.js` (the static-layer provider, `addProvider` calls, `festasWords` joined with `mochila.words`), `scripts/learn.test.mjs`, `scripts/check-learn.mjs` (the bind table, one anchor one word, no festas `pt`, every `cat`), `scripts/check-pt.mjs` run, `scripts/check-hud.mjs` (state `look-words`). Unit tests: `buildCandidates` with `extra`; rank order in `pickNearest`; an unknown id dropped; `summary` by category and `errands`; the `menu` rule gives the next word not in the save; `addProvider` returns an `off` that removes it. `look-words`: Look at a cruzeiro, at the Arcada, on a "Rua" with nothing in the cone, at a café twice (two food words), at the Natal tree (scene clock 2026-12-10); `learn.summary().total === 117`; for each new entry, one fixture or gate step reaches it (a list in the evidence; `coat`, `menu` and `meet` words through their caller).

#### Phase 6 — pets in the scene

Files: `src/pets-core.js`, `src/pets.js` (geometry, shader, placement, `rest` and `notice`, the program compiled at walk load), `data/pets.json`, `src/main.js` (the lazy import under `pets` with the `createPets` options, `pets?.update(dt)`), `scripts/pets.test.mjs`, `scripts/check-play3.mjs` (`petsErrors`), `scripts/check-hud.mjs` (state `pets-scene`), `vercel.json` (`noindex` for `/data/pets.json`). Unit tests: every `petsErrors` rule; `shown` cap and order; `step` for `rest` and `notice`; `clampHome`. `pets-scene`: at the walk start `pets.state.shown >= 1`; every resident point `walk.free`; `draw` is `{ calls: 1, tris: 144 × shown }`; no shadow. Budget: gate 2 at 13 May. Screenshots of a cat and three breeds, read by the agent.

#### Phase 7 — pet play

Files: `src/pets.js` (states `calm`, `greet`, `away`, `come`; the action; the card; the burst; the `PET_REST_S` rest), `src/pets.css`, `src/play3-audio.js` (`purr`), `src/dressing.js` (`quietNear`, false while no quiet set is in the data), `src/walk.js` (`onTap`), `src/main.js` (`getAudio`, `quietNear` as in Flag and wiring; `getFx` exists since Phase 4), `src/locales/ui.js` (the Phase 7 row), `src/events.js` (`pet_stroke`), `scripts/pets.test.mjs` (`come` stops at the home edge and at `COME_STOP_M`), `scripts/check-hud.mjs` (states `pet-stroke`, `pet-shy`). `pet-stroke`: CUJ 1 and CUJ 3 with a pinned clock; the chip reads "C · Carinho" on desktop; the label is 8 characters or fewer; the phrase book holds "o gato"; the Amigos slot shows level 1; then the page clock moves one day and Tareco is stroked, then one more day and stroked again: `d` is 3 and the level is 2 (D5). `pet-shy`: CUJ 2. Both assert that a `mission-talk` in range wins the button and that a screen tap still strokes. Each also runs the phone step of the Look rule (HUD hooks): a pet and a Look target in range; the button holds `pet-stroke`; after the rest or one step back it holds `learn-look`. In a visit the stroke plays and writes nothing.

#### Phase 8 — São João dressing and cortejos

Files: `src/cortejo.js`, `src/dressing-core.js` (`cortejosAt`, `cortejoCount`, `cortejoPose`), `src/dressing-kit.js` (props `arco-luz`, `banca-sj`, `manjerico`, `roulote-farturas`, `gigantone`, `cabecudo`; role props `concertina`, `cavaquinho`, `bombo`, `gaita`), `src/people.js` (`set` options), `src/dressing.js` (cortejos, sky, a test-only `pin({ ymd, hour } | null)` that overrides `sceneClock` for gate states; it ships in the production chunk and counts in the 14 000 B, Chunk budgets), `data/dressing.json` (set `sao-joao`, point `monte-picoto`, sources), `src/play3-audio.js` (`bombo`), `scripts/dressing.test.mjs`, `scripts/check-hud.mjs` (state `dress-sao-joao`). Unit tests: `cortejosAt`; `cortejoCount` per profile; `cortejoPose` (a figure enters, walks, leaves; spacing; the still pose under reduced motion); rule 9 on the rusga loop. `dress-sao-joao` at 2026-06-23, `time=night`, on the Avenida: the site and the rusga draw; `draw.calls <= 4` on the phone; then `pin({ ymd: 20260624, hour: 1.08 })`: the burst cloud is visible, and not under reduced motion. Also `check-social` (the figure pool is shared). Budget: gate 2 at both São João pairs; gate 3 at the three São João triples.

#### Phase 9 — martelinho and sorte

Files: `src/martelinho.js`, `src/people.js` (`near` with the drawn stamp and `gen`; `place()` adds 1 to `gen[i]`; Shell additions), `src/main.js` (the lazy import under `sorte` with the `createMartelinho` options), `src/play3-audio.js` (`squeak`), `src/locales/ui.js` (the Phase 9 rows), `src/events.js` (`sorte_tap`), `scripts/mochila.test.mjs` (more `sorteTap` cases), `scripts/check-hud.mjs` (states `sorte-tap`, `sorte-off`, `visit-no-save`). `sorte-tap` (page clock and scene date 2026-06-23, `time=night`): the entry toast; a carrier in range gives the action "H · Sorte!"; a walker with no hammer gives none; no child, elderly or cyclist slot carries; no staying person and no walker that is not drawn carries (a node test on a stub pool: `near` omits a slot with no stamp; a `place(i)` call raises `gen[i]` and clears its rest while `hash01` still gives the same flag); a received tap gives the line and no point; three given taps give the souvenir; the status reads "Sorte 3"; no action within 60 m of the Congregados. `sorte-tap` also runs the phone step of the Look rule (a carrier and a Look target in range: the button holds `sorte-tap`; after the rest holds `learn-look`). `sorte-off`: CUJ 9. `visit-no-save`: the São João form of CUJ 11. Page clock `2026-06-22T12:00+01:00` (inside the 2026 window, so the `sao-joao` 2026 row is current, "Go there" shows, and the wall-clock window is open: only the visit can stop a write). Open the calendar, "Go there" on São João (scene clock 2026-06-23 23:00), give a tap: the "Visita: o progresso não fica guardado" line shows once, and `braga-mochila-v1` is byte-equal before and after.

#### Phase 10 — Semana Santa

Starts only after the owner answers Open question 3 with a yes (D15). Files: `src/dressing-kit.js` (props `pendao`, `arco-rua`, `esquife`; role props `fogareu`, `matraca`, `lanterna`), `data/dressing.json` (set `semana-santa`, point `misericordia`), `src/dressing.js` (`quietNear(x, z)`: a drawn cortejo of a quiet set has a figure within `QUIET_M`), `src/main.js` (no change: `quietNear` already reads `dressing.quietNear`), `scripts/check-hud.mjs` (state `dress-semana-santa`). `dress-semana-santa` at 2026-04-03, `time=night`, by the Sé: the cortejo `enterro` draws; no audio node plays; within 40 m `hud.state.action` is null or `learn-look`, and Fiel shows no action; the Mochila is unchanged after a Look; at 2026-04-02 the `ecce-homo` draws from the `misericordia` point. The owner and the reviewer look at screenshots before the phase is marked done.

#### Phase 11 — souvenirs, map mode, final gate

Files: `src/play3-walk.js` (`looked(id)`: when `id` is a glossary entry whose `bind.decor` names the kind of a prop of a shown site, `earn(set)` holds and no visit, `grant` the matching item), `src/dressing.js` (map mode by the camera focus, D13), `data/calendar.json` (one value: `braga-e-natal` 2026 `place.heading_deg` 257 to 77, so that "Go there" faces east along the garden toward the market instead of west away from it; then `node scripts/check-calendar.mjs` runs, and `npm run verify` covers it), `scripts/check-hud.mjs` (states `dress-natal-item`, `dress-map`, `play3-all`), `data/festas.json` and `src/festas-core.js` only if the owner takes Open question 6 (a `pet` daily), `claude-progress.md`, `feature_list.json`. `dress-natal-item`: an in-season Look at the tree gives `natal-arvore` with 2026; the same Look in a visit gives nothing. `dress-map` (built 2026-12-23: the map loads the dressing itself when the view comes to the centre in season, `src/dressing-map.js`; no walk is needed first): map mode, page clock 2026-12-10, `time=night`, the camera focused on the Praça: the tree site draws while the camera focus is within `SITE_NEAR_M` (350 m) of the site `at` (`sitesNear` with the focus in place of the walker), and not when the focus is 2 km away. `play3-all` (every part that was built; Phase 10 only if it ran, see the Phases table): every flag, four sizes, three languages, zero faults by the hud-one measure in walk rows; plus the Natal visit step of CUJ 11 (the page clock 2026-11-30, map mode, "In the city" › Braga é Natal › "Go there": the Avenida site and its lights draw, and `braga-mochila-v1` is byte-equal after a stroke or a postcard). All budget pairs and triples pass (without `p-enterro` and the `se-braga` triple when Phase 10 did not run); `check-play3 --strict` (it fails on a warn only; the `hours_basis` notice does not fail it). Then ship-look and ship-text.

### Pointers from the phase specs

One line each. The phase spec wins where it differs from the text above. A pointer is cited as `A-P<n>` for Phase 2 (`play-mobile-v3-phase-2.md`, "Pointers for the parent") and `B-P<n>` for Phase 3, so the two lists never collide.

- A-P1: `mochilaErrors` and `mochilaNotices` live in `src/mochila-check.js` (node only), not in `mochila-core.js`.
- A-P2: `grant(save, item, ymd, year)` takes the item row; `year` is the festival season, the `year` of the calendar row.
- A-P3: `mochilaModel` takes no `ymd`.
- A-P4: item rows have `hint`; the file has `icons`, `books`, `finds`; its `ui` object has 12 keys (`no_learn`, `open_book`, `open_caderneta`, `no_caderneta`, `open_map`, `due`, `level`, `years`, `empty`, `where`, `visit_line`, `entry_natal`); this file lists 11 and lacks `no_caderneta`; rule M3 enforces the 12.
- A-P5: badges are ten families; year families repeat per year; `badgesFor(model, doc)` reads the thresholds from the data.
- A-P6: `model.stamps` is `{ sets, routes, shards }`.
- A-P7: the learn `summary()` contract is `{ total, have, due, byCat, errands }` (Phase 2 P2-R1).
- A-P8: item icons are images (`assets/mochila/<id>.webp`, Phase 3), not hand-drawn SVG.
- A-P9: `normPt` is exported by `mochila-core.js`; Phase 5 builds `glossaryPt` with it and calls `souvenirWords`.
- A-P10: the store refuses writes, the `-bad` copy included, while its visit guard is true; every installer that can write calls `setVisitGuard(isVisit)` first (Phase 11 goes through the Phase 4 installer).
- A-P11: a pet point needs a strictly later Lisbon day; a night day never reopens once a later night is stored.
- A-P12: the Phase 5 learn `summary()` test runs the Phase 2 model test against the real `summary()` (the `errands.galao.passes` key).
- A-P13: the figure `mochila` at most 6 000 B gzip (Chunk budgets text above; phase rows) is replaced by the measured ceilings of Phases 2 and 3. Phase 2 measured 2 598 B for core and store (ceiling 3 349 B) and 815 B for the rules (ceiling 1 101 B). The owner may restate the limit.
- A-P14: `mochila-core.js` keeps the model and the save cleaning; the writer rules (`stroke`, `nightYmd`, `hash01`, `sorteTap`, `grant`, `visit`) are in `mochila-rules.js`. The text "`mochila-core` rides in the chunk" means the core and the store.
- A-P15: `data/mochila.json` has `icon_v`, the cache version of the images; the owner raises it in the same commit that adds or replaces any icon image.
- A-P16 (round 5, Nit P2-5-9): the byte measures of Chunk budgets read the built files in `dist/static`, the Vite output directory (`vite.config.js`), not `dist/assets/`.
- C-P1 to C-P14 (Phase 4, built as `braga-074`): the pointers of `play-mobile-v3-phase-4.md`, "Pointers for the parent", are binding where they differ from the text above: the burst is `createGameVfx` (no `play3-fx.js`, no `getFx`), `createPlay3Walk` takes the named arguments listed there, the sights rules are S0 to S8, the Postais section holds 30 + N postcards, and a sight may carry `r_m`.
- P6-P1 (Phase 6, `docs/specs/play-mobile-v3-phase-6.md`, built on `feat/pets`): Phase 6 stops at static pets. `createPets` takes `{ scene, project, walk, doc, lite, reducedMotion, compile }` and returns `{ update, state, dispose }`. The amble, `glide`, `step`, notice, `force`, `candidates`, `headAt` and the quiet rule move to Phase 7.
- P6-P2: the parent gate `shown >= 1` is `>= 2` (the walk start has two pets). `state` is `{ shown, cap, draw, cpuMs, compileMs, programs, time, idle, pets }`. Pet triangles are `144 x shown`, not 150 per pet.
- P6-P3: `data/pets.json` residents add `zone`, `yaw_deg`, `seed`; the file adds `palette` and `fiction`; `shape` has `fur`; `ears` and `tail` are enums. There is no `perch_m`.
- P6-P4: `faisca` and `pipoca` change coats. P6-P5: Amigos ships with all tiles unmet; it needs `play3=mochila,pets`; the Mochila takes a `petsDoc` option. P6-P6: the instance scale is `k = 4 h (1 - leg)` and the matrix carries `S`.
- P6-P7: `E9` is a notice until Phase 5 merges (`PHASE5_TOTAL` in `src/pets-check.js`), then an error. P6-P8: `FIND_M` and `PET_GAP_M` live in `scripts/place-pets.mjs`; five residents changed place for the lane radius (P6-D9), and five more moved again in the build, out of cells that are roofed or blocked in the browser (`EXTRA_SOLIDS` in `scripts/place-pets.mjs`).
- P6-P9: `petsErrors` lives in node-only `src/pets-check.js` and returns `{ errors, notices }`. P6-P10: `quietNear` still has no caller. P6-P11: the `pets` chunk ceiling is 5 000 B here (7 000 B in the Phases table); `home_m` is 1 to 5. P6-P12: Phase 7 may add `perch_m` and relax rule E5. P6-P13: `state.pets` is `{ id, x, y, z, pose, slot }` in scene units; the group is `pets`, the mesh `pets-mesh`.

### Rollout

| Gate | Who | Turns on |
|---|---|---|
| ship-look | the owner on a phone (including the Rua do Souto check, D29), plus every budget gate of the phases built | `cities/braga.json` `play3_default: ["dress"]` (needs no HUD). Allowed after Phase 1 for Natal 2026. |
| ship-text | a pt-PT native reviewer signs `learn.json`, `pets.json`, `mochila.json`; the owner reads the ru lines | the other parts join `play3_default`, together with `hud_default` and `festas_default` when their own gates pass |

State on 2026-12-21: `dress` shipped at ship-look (PR #26). The owner then asked for the whole game on `main`, and PR #28 set `play3_default` to all five parts before ship-text. The pt-PT review of `learn.json`, `pets.json` and `mochila.json` is still owed; until it is signed, the Portuguese lines of those parts are public unreviewed. To take a part back, remove its name from `play3_default`.

State on 2026-12-22: PR #28 did not do what the line above says. The parts were on in the city file, but the Mochila, the Caderneta and the phrase book still waited for `play3=` in the address, and the review gate hid their texts. Now the city default turns them on (`src/play-flags.js`): the Mochila and the Caderneta on every page, the phrase book on `/play`. The city key `show_unreviewed` opens the review gate, always with the "not reviewed" mark. `play3=0`, `festas=0`, `learn=0` and `unreviewed=0` turn things off for one visit. The Mochila has its own button next to "⋯" in the walk.

## Open questions for the owner

The owner said "don't ask". Each question below has its default taken; the build does not wait for an answer. An answer changes one Decision row.

1. **Order.** Taken: Phases 0 and 1 run now, before festas and One HUD finish (Detailed Implementation, Dependencies). The approval is the owner's own words, "don't ask, take defaults" and "use all resources", read as a yes (R13 records the reading and the fallback). If the owner says "park it", `feat/play3-dress` waits and nothing on `main` changes.
2. **The tree.** Taken: the programme, the Praça da República (D11).
3. **Semana Santa.** Taken: a silent tableau, shown to the reviewer first (D15). This is the one question that is not released by "don't ask": it relaxes a rule the owner wrote in v2 §3.10, so Phase 10 waits for a yes. Phases 0–9 do not. Without the yes, Phase 10 is cut and Phase 11 runs "all except 10" (Phases table, "Phase 11 without Phase 10"): `semana-santa` is out of the data, and G1, CUJ 10, `play3-all` and `--strict` shrink to match.
4. **"Marchas".** Taken: cortejos by their Braga names (D14).
5. **Sorte.** Is "luck" your own reading of the custom, or do you have a source? Taken: a game word (D18).
6. **A pet daily.** Taken: not in v3.
7. **Lights on Rua do Souto in December.** Taken: keep the garlands as a look rule (no source read backs them); you check at ship-look (D29).
8. **São João 2027.** Taken: wait for the programme (D19).

## Noticed, not touched

The first three items come from the research pass; read the pages again before a data change.

- `data/calendar.json` `sao-joao` 2026 has status `press` for 17–24 June. The official site backs both ends by parts: "Esta quarta-feira, arrancaram as Festas" (18 June 2026 news; Wednesday is 17 June) and the closing fireworks on 24 June. The row could move to `verified`.
- `data/calendar.json` `braga-romana` 2026 is `press`. The official programme PDF (`BR26_ProgramaDigital.pdf`) gives "20 de maio … Abertura oficial" and "20 a 24 de maio". The row could move to `verified`.
- Two sources give two build dates for the Capela de São João da Ponte (pt.wikipedia: 16th century; the 2019 brochure: 1616). No card should state either.
- `people.js` draws no dogs on phones (`ND = lite ? 0`). With v3 pets on, a phone has pets but no leashed dogs.
- `hud.js` `ICONS` and `SHEET_MODES` hold feature ids (`festa-pick`, `festa-card`), against the engine rule of hud-one-v1. v3 adds the `icon` option and no new id; the old ids stay.
- The walk budget was never measured on a festival night. Phase 0 does it.
- `data/landmarks.json` has no English name (`name_en`); place lines use `name_pt` in English (Famous places).
- The landmarks' material glows `aEmit` by day as well as by night (`landmarks.js`); lit windows of the landmark models do the same.

## Appendix A: Phase 0–1 audit checklist (state of Rev. 5.1)

The build of Phases 0–1 started from Rev. 2 on `feat/play3-dress`. Run these checks against that build, once, against Rev. 5.1. Each check names the file, the contract and the test. A failing check is a fix in that branch. The section in brackets holds the contract. Appendix B lists what changed in each revision.

**Phase 0**

1. `scripts/frame-budget.mjs` exports a pure `probeFor(probe, { date, time, site } = {}, sites = {}) -> { probe, fault }`. `check-walk.mjs` exports nothing new, and no test imports it (`grep -n "check-walk" scripts/*.test.mjs` is empty). [Budgets › Probe options]
2. `node --test scripts/frame-budget.test.mjs` covers: no option gives a deep-equal copy; `time: 'night'` turns `time=day` into `time=night` in the hash; `time: 'dusk'` is a fault; a known site sets `start`; `site: 'nowhere'` is a fault; `date` replaces `probe.date` and a bad date is a fault; the input probe is not changed. [Phase 0]
3. Refusals exit 2. Without `PLAYWRIGHT_CORE`, `node scripts/check-walk.mjs --record --date 2026-12-10T18:30+00:00` and `… --budget only --time dusk` exit 2 (not 77): these checks sit beside the `--record`/`--query` refusal, before the `PLAYWRIGHT_CORE` check. `… --budget only --site nowhere` exits 2 before any probe starts (the site list needs `perf/budgets.json`, so this check may run after the core check). [Phase 0; Probe options]
4. `--site` order in `probeRun`: `waitWalk`, the festas token wait, `walk.teleport(pose)` (a `false` return is the fault "pose <id> is blocked"), `walk.turn(pose.yaw, 0)`, then the start check against the pose (2 m, 0.02 rad); the sampled view turns to `pose.yaw`. [Probe options]
5. No baseline machinery: no `baseline.json`, no `--runs`, `--json`, `--against` or `--cap`; `judge()` and `computeLimits()` are unchanged (`git diff main -- scripts/frame-budget.mjs` touches only `probeFor` and its helpers). [Gates]
6. `git diff main -- perf/budgets.json` adds only `walk.sites`, `{ "<site id>": { "x", "z", "yaw" } }` for `praca-republica`, `avenida-central`, `se-braga`; no limit changes. [Probe options]
7. The three poses come from `node scripts/check-walk.mjs --pose-search docs/evidence/play-mobile-v3/phase-0-pose-input.json` (a browser step with `__braga.project` and `__braga.walk.free`; 1 m steps along B up to 200 m; the first free point at least extent + 1 m from every solid centre; `yaw = atan2(tx − x, −(tz − z))`), provisional in Phase 0; `phase-0-poses.json` records P, B, T, the step count `k` and the result for each; the tool exits 2 when combined with `--budget`, `--record`, `--query`, `--site` or `--expect-play3`. [Probe options]
8. `scripts/check-play3.mjs` resolves the city through `scripts/city-lib.mjs`; `node scripts/check-play3.mjs --city guimaraes` prints "play3: no data" and exits 0. The Phase 0 version has the file loop only. The verify step has `needs: []`. [Phase 0; D19]
9. `feature_list.json` `braga-070` cites "rev. 5.1" and is `in-progress`. [Phase 0]
10. Evidence in `docs/evidence/play-mobile-v3/`: `phase-0-walk-*.txt` holds three reference runs (no play3, no `--query`): the pair `p-natal` and the triples `praca-republica` × `p-natal` and `avenida-central` × `p-natal`, all with `--date 2026-12-10T18:30+00:00 --time night` (scene hour 23.5), a summary line for desktop and for phone in each; a run over a limit is a finding in `phase-0.json`. `sources.md` shows whether the bolo-rei sentence was found on natal.braga.pt, and whether any sentence about lit streets or garlands was. Every evidence file is added with `git add -f`. [Phase 0; Sources; D29]

**Phase 1: pure core and data**

11. `src/dressing-core.js` exports `addDays`, `setsAt`, `dayOn(day, entry, ymd, stamp)`, `whenOn`, `lightsOn(lights, entry, ymd, hour)`, `onProps`, `propAt`, `sitesNear`. It imports `calendar-core.js` only (`listAt`, `stampAt`, `stampNum`, `dateNum`). `dressingErrors` lives in node-only `src/dressing-check.js` (imports `festas-core.js`); `check-play3.mjs` and `dressing.test.mjs` import it from there. No integer date arithmetic outside `addDays`: `grep -nE "ymd ?[-+] ?[0-9]" src/dressing-core.js` finds nothing. [Pure core]
12. `addDays` uses `Date.UTC(y, m − 1, d + n)` and passes the six cases: 20261201 −1 → 20261130; 20270101 −1 → 20261231; 20261231 +1 → 20270101; 20240301 −1 → 20240229; 20230301 −1 → 20230228; 20270110 −4 → 20270106. [Pure core]
13. `peak` is an instant test on `stampAt(sceneYmd, hour)` against `[stampNum(peak.from), stampNum(peak.to))`, never shifted by the wrap. With the São João 2026 entry and `{ day: "peak", from: "21:00", to: "02:00" }`: 23 June 21:00 on; 24 June 01:00 on; 24 June 21:00 off; 22 June 23:00 off; 23 June 11:00 off. `peak: null` gives false. [Field rules › `when`]
14. `whenOn` tests every day form except `peak` on `addDays(ymd, −1)` in the wrapped hours; `{ day: "2026-11-30" }`, `year` 2026, 21:00–02:00, at 20261201 01:00 is on; `to: "00:00"` has no wrapped part. [Field rules; Phase 1 tests]
15. `lightsOn` with the Natal 2026 entry, 17:30–08:00: 20261210 at 13 off, 19 on, 23.5 on, 8.5 off; 20261201 at 2 off; 20261202 at 2 on. [D26]
16. `onProps`: avenida on 20270106 all props, on 20270107 none; municipal on 20261212 one, on 20261210 none. `dressing.js` passes `sitesNear` only sites with at least one on prop. [Pure core; Browser part]
17. `sitesNear` follows the four-step algorithm: order, tie keeps input order, `max` 1 on `lite` and 2 else, a site beyond 350 m never joins, a shown site stays at 400 m and is dropped at 460 m, hysteresis against the farthest kept site (70 m nearer replaces; 50 m does not), a shown site absent from the input leaves. [Pure core]
18. `propAt` at headings 0, 82, 90 for (dx, dz) = (0, 10) and (10, 0), `planeM` round trip within 0.05 m, `ry_kit = π − (H + ry)·π/180`, `M_LAT = 110574`, `M_LON = 111320`; `shapeHit` on the 12 × 20 m rink at 0, 82 and 90 (`walk-collide.test.mjs`). [Frames]
19. `dressingErrors` has a failing fixture for each rule 1–15, including rule 5 (a source row with an empty `quote`) and rule 7 (a prop with a `word` field); the real `data/dressing.json` gives `[]`; rule 9: `natal/avenida` moved to the landmark point fails; rule 12: `natal/souto` moved 10 m north fails. [Phase 1 tests]
20. `data/dressing.json`: five sites as in the Set `natal` table; avenida props `{ "day": { "from": "start", "to": "2027-01-06" } }` with `year` 2026; municipal `bolo-rei-gigante` at `dx` 8, `dz` 0 with `{ "day": "2026-12-12" }` and `year` 2026; the rink `solid_wd: [12, 20]` and no `solid_r`; each garland `on_way` `w22745037` for `dz` < 0 and `w654254882` for `dz` ≥ 0; no `word` on any prop. The `natal-braga` source has a non-empty `quote`. [Seasonal dressing]

**Phase 1: browser part and walk**

21. `src/dressing-kit.js` follows the table of Phase 1 kit builders: bulbs are `OctahedronGeometry(r, 0)` with `emit: 1`, not `ico`; every ground-standing builder has the 0.6 m skirt; `lite` draws the half-counts of the table; colours are `PALETTE` ids; tiers and cylinders use `Kit.cyl(rTop, rBot, …)`, never `Kit.frustum`; body parts in `gold` or `glass` have `emit: 0`. A node test asserts, per kind, desktop and `lite`, the triangle row and the bulb count (240, 16, 12, 0, 48, 64, 8, 0 on desktop). [Browser part; Phase 1 kit builders]
22. `src/dressing.js` places each prop at `walk.standAt(c.x, c.z).y` of its own `project(propAt(…))` point; builds nothing until `walk.state.lanes > 0`; follows the tick order (leave, rebuild first, then one new site, at most one build per tick); fetches with `assetUrl('data/dressing.json')`; reads the walker from `walk.position`. On leave or rebuild it disposes both geometries and calls each blocker's `off()`, and never disposes `marks.material`; it calls `computeBoundingSphere()` after each build and leaves `frustumCulled` true. [Browser part]
23. No empty merge: `dressing.js` never calls `build()` on a Kit with no parts; a site with no bulb among its on props has no lights mesh. [Browser part]
24. `dressing.state` has `sets`, `sites`, `siteAt` (every site of the data), `props: [{ site, kind, x, z, y }]`, `blockers`, `draw`, `siteTris`, `buildMs`, `lite`; `dressing.placement()` returns every solid prop of every set (on or not) without building. [Browser part]
25. `src/walk.js` `addBlocker` and `src/walk-collide.js` `shapeHit` follow the eight items of the subsection `walk.addBlocker`: grow by `GROW = RIDE_BODY`; one `also` closure in both `createCollider` calls; blockers kept outside `readStreet()`; step-out in the order push, `freeNear(pos.x, pos.z, BODY, E + 2 * M, 0.25 * M)` (only when `active` and inside the shape), splice out on null; null installs nothing; test-only `rebuildStreet()` (`streetSeen = null; readStreet()`); no change inside `shove()` (`git diff main -- src/walk.js` shows only `addBlocker`, `state.blockers`, `rebuildStreet` and the `also` hook). [Shell additions; `walk.addBlocker`]
26. `src/main.js`: the `play3` parse with its implications (a part other than `dress` implies `hud=2`, `festas=1`, and on `/play` `learn=1`; `pets` and `sorte` add `dress`; `dress` alone implies nothing; an unknown part gives one `console.warn`); `debug.play3` is assigned at boot only when `play3.size > 0`, with getters (`get dressing()`, `get draw()`), never `{}`; `dressing?.update(dt)` follows `festas?.update(dt)`; the lazy import has its own `catch`. [Flag and wiring]
27. `scripts/check-walk.mjs --expect-play3`: needs `play3=` in `--query` (else exit 2); waits for `__braga.play3.draw.calls > 0` (15 s) then three equal polls 1 s apart; fault `budget: play3 drew nothing in 15 s`; prints the `play3 draw` info line; `--record` refuses it. [Probe options]

**Phase 1: gates**

28. `scripts/check-hud.mjs` has `runPlay3(sizeId, lang, state, tag)` and `PLAY3_STATES = ['play3-off', 'dress-natal']` in `GATE_STATES`, dispatched like `runFestas`; its URL has no `hud=2` and no fixed `HASH`; `quality=low` on phone sizes, `ultra` on tablet and desktop; the clock is pinned per step before `goto` from the `PLAY3_CLOCK` table; poses come from `perf/budgets.json` `walk.sites`; the states run at `phone-p` and `desktop`, language `en`; the runner asserts `__braga.perfSystem.lite` first. [Phase 1]
29. `play3-off` asserts only structure (no request matching `/dressing/`; `window.__braga.play3 === undefined`; no `dressing` group in the scene; `walk.state.blockers` 0 or absent); no "±0 draw calls" assert remains. [Phase 1]
30. `dress-natal` runs the six steps, each its own page load, with the `PLAY3_CLOCK` times: night at the `praca-republica` pose (2 calls on phone, ≤ 4 on desktop; site triangles ≤ 12 000 and ≤ 30 000; named meshes with no shadow; lights visible; every prop base within 0.3 m of a fresh `standAt`; the tree in `state.props`; bounding sphere asserts); the solid tree (`teleport` into it returns false; after 3 s of `setInput(0, 1)` from 6 m, 3.5–4.5 m from its centre); day (lights hidden, 1 call on phone); 2026-12-12 night with all five sites (municipal with no lights mesh; garland centres `walk.free`; `gap` and `hgap` at every solid prop); 2026-05-13 (no set, zero draw, zero blockers, placement rule, hero waivers, the step-out test, and the rebuild test with `walk.rebuildStreet()`: the blocker still blocks after the forced rebuild, and the mutation check fails when `inBlocker` is removed from the second `createCollider`); screenshots read. [Phase 1]
31. Placement runs with no play3 blocker (`walk.state.blockers === 0` asserted first, clock 2026-05-13), on `dressing.placement()`, testing the centre and 8 outline points with `walk.free`. A failing prop moves its site along `heading_deg` (±5 … ±30 m) and `check-play3` passes again; a hero prop gets ±60 m and then the waiver; any other prop with no passing offset is removed and listed in `phase-1.json` `dropped`. Lane counts, `gap` and `hgap` are in the evidence. [Placement rule]
32. No build-time gate: `grep -n "buildMs" scripts/check-hud.mjs` shows only evidence writes. [R6]
33. Gate 2 at `p-natal` and gate 3 at the two Natal triples run with `--query 'play3=dress' --expect-play3`, each beside a reference run with the same `--date`, `--time night`, `--site` and no `--query`, from the poses re-derived after placement; outputs saved by `tee`; every play3 run passes the absolute limits (no formula, no tolerance). [Budgets › Gates]
34. Chunk bytes: `npm run build`, then `gzip -9 -c <file> | wc -c` over every JS file requested in `dress-natal` and not in `play3-off`: ≤ 9 000 B; the real sizes and any `byte_cuts` are in `phase-1.json`. [Chunk budgets; Phase 1 kit builders]
35. `vercel.json` has an `X-Robots-Tag: noindex` row for `/data/dressing.json`; `src/EGM.md` lists the new files; the full `node scripts/check-walk.mjs` and `node scripts/check-social.mjs` passed. [Phase 1]
36. The warn rule (D19) and the `hours_basis` notice are in `check-play3.mjs`: the warn is `n ≤ 60` against the next `usual_from` with no dated row of that year; the notice never fails `--strict`; the four fixture cases pass on pinned dates (natal warns on 2027-10-02, not on 2027-10-01; a computed row clears the warn; the quiet fixture notes on 2027-02-01, not on 2027-01-10, exit 0 under `--strict`). `node scripts/check-play3.mjs` exits 0 on today's data, and `--strict` exits 0 too (no Natal warning before 2027-10-02). [D19; Part `dress`]

## Appendix B: Phase 0–1 changes by revision

Appendix A holds the final state; this appendix says what moved, so a builder who started from an older revision can find the edits.

**Rev. 2 to Rev. 3 (round 2).** Absolute limits only, no baseline machinery; one reference run per pair or triple; solid props go through `walk.addBlocker`, not `shove()`; per-prop ground height from `walk.standAt`; `addDays` for day arithmetic; `peak` tests the real scene stamp; a prop that fails placement after 30 m is dropped and logged; `when` filters `sitesNear`; no empty merge; `runPlay3` in check-hud; flag-off and build-time gates made structural. Appendix A items 1–36 cover all of it.

**Rev. 3 to Rev. 4 (round 3).** Each line names the Appendix A item that carries the change.

1. `perf/budgets.json` `walk.sites` holds three **provisional** poses from Phase 0 (the Set `natal` table as written); Phase 1 re-derives them after placement, updates `walk.sites`, and writes the old and new poses with P, B, T in `phase-1.json`. (6, 7, 33)
2. `feature_list.json` row `braga-070`. (9)
3. Reference runs are named by pair and triple id (`p-natal`, `praca-republica` × `p-natal`, `avenida-central` × `p-natal`) with `--date 2026-12-10T18:30+00:00 --time night`. (10)
4. Evidence files are added with `git add -f`. (10)
5. `dressingErrors` moved to node-only `src/dressing-check.js`; `dressing-core.js` imports `calendar-core.js` only. (11)
6. Frames: `propAt` with `M_LAT`, `M_LON`; `ry_kit = π − (H + ry)·π/180`; tests at 0, 82 and 90. (18)
7. `walk.addBlocker`: grow by `RIDE_BODY`; step-out `freeNear(…, E + 2 * M, 0.25 * M)`; null installs nothing. (25)
8. `sitesNear`: the four-step algorithm and its tests. (17)
9. `state.siteAt` for every site of the data. (24)
10. `check-walk.mjs --expect-play3`. (27)
11. After placement, Phase 1 re-derives the poses and runs its gates 2 and 3 from them. (33)
12. `natal/municipal` `bolo-rei-gigante` at `dx` 8, `dz` 0. (20)
13. Hero props `arvore-natal` and `pista-gelo` get the ±60 m search. (31; Rev. 5 changes the failure result)
14. `dress-natal`: fresh `standAt` and bounding box in step 1; the `standAt` spread; the approach point on compass 262° by `walk.freeNear`; sites reached through `state.siteAt`; the step-out test in each solid prop of 3 m or more. (30)
15. Gates 2 and 3 run with `--expect-play3` and give `--date` plus `--time` explicitly. (33)
16. `ctx.ways[osm]` concatenates `pts` of every `roads.json` feature with that `osm` (`wN`), in `seg` order. (19)

**Rev. 4 to Rev. 5 (round 4).** What a builder of Rev. 4 changes:

1. **Appendices A and B** are new. Nothing else outside this file is needed to read the contract.
2. **`walk.addBlocker`** is its own subsection with units (`M`, scene units), the survival of blockers over a `readStreet()` rebuild, and the ride. The code does not change; a test for the rebuild is new (25, 30).
3. **`PLAY3_CLOCK`** has a table of values per step. (28)
4. **Kit builders** have dimensions, colour ids, bulb layouts and one footprint per kind (the wheel is a circle of 6 m with pads at ±5 m; the ring is 24.5 m high and 2.7 m or more above the ground outside the circle). (21)
5. **Chunk budget:** the Phase 1 limit of 9 000 B has an estimate and a drop order of four cuts; `phase-1.json` records `byte_cuts` and the real sizes. (34)
6. **Hero fallback:** a hero prop with no placement within ±60 m is waived for its site and recorded in `hero_waivers`; Phase 1 no longer fails for it. A hero prop missing with no entry still fails. (30, 31)
7. **Tick order, dispose, culling:** leave, rebuild first, then one new site; dispose never touches `marks.material`; `computeBoundingSphere()` after each build; a bounding-sphere gate. (22, 30)
8. **Ground gap:** the Placement rule states that all five sites lie on or outside the walk district; `gap` and `hgap` are recorded for every solid prop at all five sites, and a value over 0.6 m moves the site like a failed placement. (30, 31)
9. **Rua do Souto source:** `natal-braga` backs the festival and its dates only, not lit streets. `sources_for_streets` needs a non-empty `quote` (`dressingErrors` rule 5 gains that check). Phase 0 searches the page again. The data row does not change. (10, 19)
10. **No `word` field on a prop** (`dressingErrors` rule 7 now says so; `ctx.glossaryIds` leaves the dressing check). The binding is by kind, in Part `words`. (19, 20)
11. **Flag parse:** `pets` and `sorte` add `dress`. (26)
12. **Smaller fixes:** the `walk.sites` schema; `SPEED` 1.4 m/s in the tree step (6 s fallback); the `check-walk.mjs:682-684` wording; the proportion screenshot of the tree; `scripts/hud-core.test.mjs` as the path; `scripts/check-calendar.mjs` after the Phase 11 heading edit.
13. **Not a Phase 0–1 change:** `play3-fx.js` and `getFx` move from Phase 7 to Phase 4; `quietNear` returns true until the dressing exists; the Depends-on table is rebuilt; Phases 2–11 get their own reviews.

**Rev. 5 → 5.1 Phase 0–1 delta (round 5, the cap).** What a builder of Rev. 5 changes. Each line names the Appendix A item.

1. **Blocker survival test (Phase 1).** A teleport never rebuilds the street collider (`readStreet()` rebuilds only when `street()` returns a new object, `walk.js:321-323`). The "150 m teleport" test and the "rebuild distance" evidence are dropped. Add the test-only `walk.rebuildStreet()` (`streetSeen = null; readStreet();`); the test installs a blocker, forces the rebuild, and asserts the blocker still blocks; a mutation check (remove `inBlocker` from the second `createCollider`) must fail it. (25, 30)
2. **Step-out order (Phase 1).** Push the shape, then `freeNear` (only when `active` and inside the shape), then splice out on null. (25)
3. **Pose tool (Phase 0).** `node scripts/check-walk.mjs --pose-search <input.json>`, a browser step with `__braga.project` and `__braga.walk.free`; input `phase-0-pose-input.json`, output `phase-0-poses.json`; the yaw convention `atan2(tx − x, −(tz − z))` is stated in Phase 0. (7; Phase 0 file list)
4. **Warn rule (Phase 1).** The warn is unambiguous: `n ≤ 60` days before the next `usual_from` and no dated row of that year. The `hours_basis` line is a notice, never a warn, and `--strict` does not fail on it; four fixture tests on pinned dates. (36)
5. **Kit builders (Phase 1).** Round tiers and cylinders are `Kit.cyl(rTop, rBot, …)`; `Kit.frustum` is not used. Body parts in `gold` or `glass` take `{ emit: 0 }`. Wheel `lite`: ring boxes 0, 2, 4 … and spokes 0, 2, 4 …. The geometry is scaled once by `S` after `build()`; the mesh stays at the origin; the sphere gate is in scene units (25 and 37.5). Outside walk mode `group.visible = walk.active`. (21, 22, 30)
6. **Chunk budget (Phase 1).** Measure a stub with the two largest builders first; all four cuts are acceptable for Natal 2026; cuts 1 and 2 head the owner's list. (34)
7. **Smaller (Phase 0–1).** `runPlay3` returns at once unless size and language match; `phase-1.json` key shapes; the triple evidence names; two `osm` id forms; the Phase 0 reads of `natal-braga` (Avenida lights), the Wikipedia tags; ship-look note on where to walk; path width is an owner check; R13 marked pending the owner's confirmation. (10, 28, 33)
8. **Not a Phase 0–1 change:** the per-phase review rule (what binds each phase, deferred findings as inputs, outcome at the cap); Phase 11, G1, CUJ 10, `play3-all` and `--strict` conditional on Phase 10; hammer carriers are drawn, moving walkers only (`people.near` stamp and `gen`; Phase 9); `hud-core.test.mjs` as the home of `KEYS_HUD` and `NON_HUD`; the triangle room of `check:models` (535 360).

## Natal v2 (from the owner's 2025 video)

Source for every item below: **owner reference video, Braga é Natal 2025** (`braga-e-natal-2025.mp4`, given by the owner; not a web source and not a V source for `dressing.json`). It shows what the 2025 festival looked like. **Every date and place below must be re-checked against natal.braga.pt for 2026 before any row ships;** the video backs the look only. Built now (braga-070, Phase 1 kit): the tree as a 28 m cone of warm-white lights with a gate, the `contorno-porta-nova` light outline of the Arco da Porta Nova (site `natal/porta-nova`), red-and-white wooden stalls, the long bolo-rei table (see Natal v2 look under Browser part). Not built now:

| Item | Where it goes | What the video shows | Re-check for 2026 |
|---|---|---|---|
| Toy-soldier parade with a drum band | Phase 8, the cortejo engine (`cortejo.js`): a cortejo row, roles `soldado-chumbo` (red coat, white cross-belts, tall black shako) and `tambor` | Soldiers marching in a street of the old town, a bass-drum player, children on the pavement | Day, hour, route |
| New Year fireworks | New Natal-v2 phase, a `sky` row of set `natal`: 31 Dec 00:00, at Avenida Central (`avenida-central` point); `year` and `source` needed (rule 6) | Fireworks over the city, seen from above, after the countdown | Date and hour (the night of 31 Dec to 1 Jan), the launch place |
| São Silvestre run | New Natal-v2 phase: a cortejo of runners (many figures, bibs, a start arch) in a square or street | A crowd of runners at night under a start gantry | Date, start place, route |
| Stage tent ("Braga é Natal" shows) | New Natal-v2 phase: a new kit kind `tenda-palco` (a big white tent, stage, lights) | A large white tent with a lit stage and a seated crowd | Place, dates |
| Transparent dome tent (New Year concert) | New Natal-v2 phase: a new kit kind `tenda-cupula` (a glass-like dome of arches, a stage, confetti burst) | A clear dome over a concert crowd, confetti, then the fireworks | Place, date |

The new phase also owns the sources rows (status V only after a read of natal.braga.pt for 2026), the `when` of each row, the kit table rows with their triangle caps, and the budget gates at the new sites. It adds nothing to `play3_default` by itself.
