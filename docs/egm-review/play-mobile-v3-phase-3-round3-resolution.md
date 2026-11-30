# Resolution of EGM round 3: Phase 3 spec (Mochila sheet, key B, Caderneta `buildModel`)

Target: `docs/specs/play-mobile-v3-phase-3.md`, now Rev. 4. Findings: `docs/egm-review/play-mobile-v3-phase-3-round3.md`. Earlier: `docs/egm-review/play-mobile-v3-phase-3-round1-resolution.md` and `docs/egm-review/play-mobile-v3-phase-3-round2-resolution.md`. Resolved 2026-11-30 on `spec/play-v3`. Only docs changed. Every finding was checked against the code first. Phase 2 was edited in the same pass (see `play-mobile-v3-phase-2-round3-resolution.md`).

Result: 2 Blockers FIXED. 3 Majors FIXED. 8 Nits FIXED. Nothing contested. 2 repeats were already settled and are not counted.

## Blockers

| Id | Result | Answer and evidence |
|---|---|---|
| implementation_readiness-3-1 (= codebase_details-3-1, design_critic-3-1), phone-p width, REOPENED | FIXED | The reviewers were right, and the round-2 fix read the wrong rule. `hud.css:243-247` gives the phone-p sheet side margins of `var(--g)` (12 px), which is the **peek** width, 366 px. `hud.css:249` (`.hud-sheet[data-height='full'] { … left: 0; right: 0; … }`) removes them, so a **full** sheet is 390 px. The Mochila opens `height: 'full'` (`hud.js:404`, option `height`; `hud.js:428`). The drag handle can snap it to peek (`hud.js:470-478`, a drag of 24 px or more), so both widths are real. Grid width W = sheet − 2 (border) − 32 (body padding) = sheet − 34. Columns = `floor((W + 8) / 72)` plain and `floor((W + 8) / 96)` captioned; slot width = `(W − 8 (c − 1)) / c`. Safe-area insets do not change the phone-p widths (full ignores them; `INSETS` has `l` and `r` 0 at phone-p). The new numbers are below. P3-R2 and Gate 3 step 4 now carry them. Step 4 asserts the sheet width, the first-row count and the slot width for every row, and at `phone-p` it runs twice (full, then `snap(page, false)` to peek, then back to full), using the existing `snap` helper of `check-hud.mjs:1040`. |
| implementation_readiness-3-2 (cross-spec), icon warn breaks `dressing.test.mjs` under `--strict` | FIXED (notice) | Verified: `scripts/dressing.test.mjs:507` and `:512` spawn `check-play3.mjs --strict` and assert exit 0; `check-play3.mjs:114` exits 1 on any warning under `--strict`. A missing-file warning would have failed `npm test` until the 32 images exist. Chose the smaller option: the missing-icon line is a **notice** (`note:`, exit 0, ignored by `--strict`), until Phase 11, which moves one line from `notices` to `warnings` after all 34 files exist. A file that exists and is wrong stays an error. `dressing.test.mjs` is not edited and is not in the Files table. The option "edit the test and list it" was rejected: it adds a write and four new assertions for a state that lasts until Phase 11. Phase 2's "does not change" sentence is qualified to say it holds in both phases. |

New grid numbers (from `hud.css` and the gate sizes; slot width in CSS px):

| Layout, height | Sheet | W | Plain: columns, width | Captioned: columns, width |
|---|---|---|---|---|
| `phone-p`, full | 390 | 356 | **5**, 64.8 | **3**, 113.3 |
| `phone-p`, peek | 366 | 332 | 4, 77.0 | 3, 105.3 |
| `phone-l` | 288 | 254 | 3, 79.3 | 2, 123.0 |
| `tablet` | 328 | 294 | 4, 67.5 | 3, 92.7 |
| `desktop` | 340 | 306 | 4, 70.5 | 3, 96.7 |

Postcards (30) are 6 rows of 5 at full, 8 rows of 4 at peek, 10 rows of 3 on `phone-l`, 8 rows of 4 on `tablet` and `desktop`. A 320 px phone: full W = 286, 4 plain (65.5 px) and 3 captioned (90 px); peek W = 262, 3 plain and 2 captioned. Five 64 px slots plus four 8 px gaps are 352 px, under 356, so the fifth column fits.

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| implementation_readiness-3-3 (cross-spec), icon-rule hook | FIXED | Call site: the `checkMochila` adapter that Phase 2 puts in `FILES` (`check-play3.mjs:78-83`). Phase 3 adds `iconIssues(doc, iconsDir)` in the same script and the adapter returns `errors: [...mochilaErrors, ...icons.errors]`, `warnings: []`, `notices: [...mochilaNotices, ...icons.notices]`, `summary` unchanged (Phase 2's pinned string stays as written). Path to the exit code: errors raise `errorCount` (exit 1); notices print `note:` and count for nothing; `warnCount` is untouched, so `--strict` is unaffected. A missing `assets/mochila/` is the empty set (one notice, no error). New option `--icons <dir>` (parsed like `--today`, `:25-26`) lets `mochila.test.mjs` run nine fixture cases. The Files rows for `check-play3.mjs` and `mochila.test.mjs` say so. |
| design_critic-3-2 (cross-spec), second `play3-off` pass | FIXED | Verified: the existing assert `__braga.play3 === undefined` (`check-hud.mjs:2277`) and the no-dressing-object assert cannot hold with `play3=dress` (`main.js:160`: `debug.play3` exists when `play3.size > 0`), and the request regex cannot either. Phase 3 now has a pass-by-pass assert table (point 8 of the `check-hud` edit points). Pass 2 asserts: at least one `/dressing` request (waited up to 10 s); no `/mochila` request; `__braga.play3.mochila === null`; `#mochila-toggle` null; no menu item; `KeyB` leaves `hud.openId` null; no page error. Skipped in pass 2: the combined regex, `play3 === undefined`, the dressing-object assert, the blockers assert. Gate 6 points at the table. Phase 2 says its regex applies to the one pass that exists on main. |
| codebase_details-3-3 (cross-spec), `doc.books` | FIXED | Both ways. Phase 2: rule M5 now pins `books` as exactly three rows `{ id, icon }` with ids `caderneta`, `guia`, `mapa` in that order; the model section says `model.books` has three rows in that order, built by id; the model test checks the ids. Phase 3: the Books table reads `book(id) = model.books.find((b) => b.id === id)`, no index. |

## Nits

| Id | Result | Answer |
|---|---|---|
| implementation_readiness-3-4, codebase_details-3-5 (`festasEmit` mapping) | FIXED | Verified `main.js:169`: `route: d.set ?? d.daily ?? null`, `stop: d.find`, `attempt: d.attempt`, `type: d.type`, plus `city` and `lang`. The Event text now says so. The `mochila_open` assertions hold. |
| implementation_readiness-3-5, codebase_details-3-4, codebase_details-3-6 (pointer owners, 6 000 B location) | FIXED | Verified: the 6 000 B text is in the Chunk budgets text (`play-mobile-v3.md:926`) and the phase rows (`:1093-1094`); the Limits table (`:1018-1032`) holds only the Backpack counts. The Bytes text, Pointer 9 and P2-R8 name the real places. Each spec now has an "Owners" paragraph: one owner per pointer, the other is a cross-reference. |
| implementation_readiness-3-6 (X can exceed its cap) | FIXED | One sentence in Bytes, item 2: the 3 349 B ceiling is a limit of Phase 2, not an allowance; with it the formula gives about 9 468 B and the 8 463 B cap lowers the sheet's share. Phase 2 repeats it. |
| design_critic-3-4 (stale `ui.open_caderneta`) | FIXED | "Null sources" now says `ui.no_caderneta`, with `ui.open_caderneta` kept as the label. |
| design_critic-3-5 (`mochila_open` in `type`) | FIXED | New Pointer 13: the parent says `stop` (`play-mobile-v3.md:614`); Phase 3 uses `type`, with `route` and `stop` null, because `festasEmit` maps `d.find` to `stop`. |
| design_critic-3-6 (cut list names `books` icons) | FIXED | Verified: `model.books` is `{ id, avail, count }`. Phase 2's cut-list item 2 now drops only `finds[].icon`. Phase 3's item 4 was already correct. |
| design_critic-3-7 (Files omits evidence) | FIXED | The Files row lists `shots/map-mochila.*.png` and `phase-3-walk-<pair>-ref.txt` and `…-play3.txt`. |
| design_critic-3-8 part b (`sw.js` cite) | FIXED | Verified: `cacheFirst` is `public/sw.js:47-54`. The text names the function and the right lines. |

## Settled, not counted

- `design_critic-3-8` (a): `ui.no_learn` on `/play` in map mode. Repeats CONTESTED `design_critic-1-4`. No change.
- `design_critic-3-8` (c): owner-chat attribution without a link in P3-D9. Repeats the contested part of `design_critic-2-4`. No change.

## Noticed, not touched

- A sheet drag to peek at `phone-p` leaves the 30-postcard grid in an 8-row layout inside a 220 px sheet. That is a hud-one behaviour, not a Phase 3 rule.
- `check-play3.mjs` accepts `--city` for braga only and exits 0 for other cities. The icon rule inherits that.
