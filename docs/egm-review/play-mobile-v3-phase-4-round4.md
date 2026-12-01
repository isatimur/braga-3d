# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-4.md` (Rev. 4, lines 1-433). Round 4, Mode: REVIEW.

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (`egm:egm-design`, feature-spec-standard) | completed |
| `implementation_readiness` (`egm:egm-implementation-readiness`, implementation-readiness-standard) | completed |
| `codebase_details` (`egm:egm-codebase-details`, no standard) | completed |

All three were fresh instances. None needed a retry.

## Counts

Unsettled: **0 Blockers, 4 Majors, 21 Nits** (23 raw Nits; two pairs merged). Settled: 1 Major (a repeat of the recorded owner default). REOPENED: 1 (Major 1 below).

**Clean: NO** (4 unsettled Majors).

## Settled list applied

Source: `play-mobile-v3-phase-4-round{1,2,3}-resolution.md`.

- `design_critic` M-1 (a festas priority-1 line replaces a postcard toast; called "rare") repeats the recorded owner default at the same scope: postcard, Natal and visit lines go through `hud.say` at priority 0 and a priority-1 line may replace them (round 3 M-1, P4-D4 accepted price 1, P4-R13). Settled. One residue goes to Nit 1: the word "rare" and the likelihood of P4-R13 are wrong, because the festas "visit landmark X" daily fires at the same 40 m crossing as the postcard.
- Far-place teleport (P4-R12) was not re-raised as a finding. Nothing else repeats a CONTESTED item or a recorded cut.

## Prioritized Findings (Blockers -> Major -> Nits)

None are Blockers.

### Burst toward the camera is under-analysed; no gate can fail on it - Severity: Major - REOPENED (round 2 M8 / R2-4, P4-R11)
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** P4-D5, P4-R11, Gates step 9, G4
* **Discrepancy Description**: `game-vfx.js:74-76` gives each point a horizontal speed of 2.8 to 11 m/s in a random direction. Third person: the camera is about 6.6 m from the burst (`walk.js:37` `BACK` 4.6 m plus 2 m). A fast point crosses that in about 0.6 s, with a fade factor of about 0.06 to 0.42, not "a quarter or less". A point that passes within about 1 m of the lens covers hundreds of px of additive glow. First person: the camera sits at the eye, 2 m from the burst. A point reaches the lens in 0.2 to 0.5 s at 80 to 90 % brightness. P4-R11 argues only the third-person case. About 4 of 40 points fly inside the cone that reaches the lens. Step 9 takes one screenshot 250 ms after the first visible frame and checks the centroid. It cannot catch a lens flash at 0.2 to 1.5 s. The risk has an owner check but nothing that can fail.
* **Rationale & Recommendation**: Round 2 closed M8 (FIXED, partial contest) with the centroid check and one screenshot. That fix does not detect this defect. Choose one. (a) Spawn at least 4 m ahead and bias away from the camera. (b) Add a sampler that records the minimum point-to-camera distance and the summed point px over the burst life, in first and third person, and fail above a limit. (c) Accept the risk in writing and put a three-timestamp first-person screenshot sequence in the evidence. Read each screenshot before the report.

### Part waits on the `game-vfx` chunk, against P4-D1 - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** P4-D1 (line 75) versus `main.js` wiring edit 4 (line 188)
* **Discrepancy Description**: P4-D1 says the part waits for the doc and the `play3-walk` chunk only, and the `game-vfx` chunk is "fetched beside them". Edit 4 puts `import('./game-vfx.js').catch(() => null)` inside the same `Promise.all`. `createPlay3Walk` runs only after all three resolve. `.catch` handles a rejection only. A slow or stalled `game-vfx` request delays every postcard and the Natal line, and a stalled fetch blocks them for good. The first-walk hint hides the stall from the player.
* **Rationale & Recommendation**: Pick one and write it down. (a) Reword D1 to "waits for three". (b) Take the fetch out of the `Promise.all`: `import('./game-vfx.js').then((m) => { vfxMod = m; ensureVfx(); }).catch(() => {})`. Option (b) matches the stated intent. If (b), make `ensureVfx` safe to call late and add a unit or gate line for "burst before the vfx arrives returns false and the grant still saves".

### Source-grep unit test is under-specified - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates 1 "sources" (line 340), Contracts (lines 111-155)
* **Discrepancy Description**: The test forbids `localStorage`, `setItem`, `three`, `priority`, `openId`, `hintUntil`, `hintSeen` and `heightAt` in `play3-walk.js`. It does not say whether the match is a substring, a word, or code only. A substring match flags the word "three" and `priority` in any comment. The Contracts prose explains `SAY` by "no `priority` key", and a builder will copy that into a comment. The repo has both conventions: `mochila.test.mjs:579-584` is strict, "comments included"; `events.test.mjs:41` strips comments first. The "no identifier `t` is assigned" check does not say whether it is a regex or an AST check.
* **Rationale & Recommendation**: State the exact rule. For example: "`import` lines must not name `three`; the other words are matched as `\bword\b` against the whole file, comments included, so the file's comments avoid them", or "comments stripped as in `events.test.mjs:41`". Give the regex for the `t` check.

### `place_visit` test and `events.js` edit are not specified - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Files table (line 299), Gates 1 (line 344), "Saves, events, strings" (line 225)
* **Discrepancy Description**: "`events.test.mjs`: `place_visit`" has no assertions. `events.js` has no registry, only a header comment, so "edit" has no text. The builder must decide the header wording, whether `type`, `route` and `attempt` are listed as null, and whether to add a source check. The model is the `mochila_open` test at `events.test.mjs:26-38`; the test at `:48` greps event names in sources.
* **Rationale & Recommendation**: Give the header line to insert, for example "`place_visit` a postcard granted (?play3=mochila; stop = the place id)". Give the test shape: emit through the `festasEmit` mapping with `{ find: id }`, assert `stop` equals the id and `route`, `attempt` and `type` are null, and assert `SOURCE.includes("'place_visit'")`.

## Nits

1. **P4-D4 "rare" and P4-R13 likelihood** (`design_critic`, residue of the settled item). The festas visit daily (`festas.js:101-110`, `:226-228`, same 40 m `VISIT_M`) co-triggers with a postcard on purpose. Say so, raise the likelihood from L to M, and record it as part of the accepted loss. No design change is asked.
2. **`walk.state` read until lanes appear** (`design_critic` N-1, `implementation_readiness` Nit 1). The "only until `laneAt` is set" rule is false when lanes never come or there is no dressing (`play3=mochila` alone). Guard: `laneAt < 0 && dressing() && !entrySaid && walk.state?.lanes > 0`. Fix the wording in P4-D7 and the Contracts loop.
3. **Natal-window numbers disagree** (`design_critic` N-2). P4-D7 says 19.5 s and 20.5 s; Gates 1 says `laneAt + 19 200` and `+20 200` with ticks at `+19 500`. Use the Gates numbers.
4. **G6 and CUJ 11 against P4-D6** (`design_critic` N-3). The visit line needs an unheld place in range. A visit player who holds every nearby place never sees it. State it, or tie the line to the first `isVisit()` tick.
5. **Recorder text and the quiet rule** (`design_critic` N-4). Edit point 3(b) says "two lines are 200 ms apart, so a null sample falls between equal texts". Gates 3 says the HUD queue shows the next line at the instant the current one expires. The 200 ms has no source. Say equal texts repeat only across a walk exit and re-entry.
6. **`game-vfx` fetched even when `r.doc` is null** (`design_critic` N-5). Chain the import after the doc check, or accept it in writing.
7. **Parent D10 pointer** (`design_critic` N-6). P4-D2 departs from D10's "given at 40 m" for sights (`r_m` 10 to 40, three sights at 20 or 25 m). Add a C-P pointer.
8. **First-run experience** (`design_critic` N-7, under P4-D16 and P4-D18; the defaults stay). The sparkles come about 1 to 2 s in and the explaining toast follows the 8 s hint. Log the measured gap in the evidence.
9. **S1 label overloaded** (`design_critic` N-8). S1 is the id rule and the check-context error. Use S0 or C1 for the context error so `only('S1', ...)` is unambiguous.
10. **Quotes labelled V** (`design_critic` N-9). They come from a summariser. Label them P until the builder's re-read.
11. **B at most 2 000 B has no estimate** (`design_critic` N-10). Add one rough byte estimate of the draft code.
12. **"No `try/catch`" wording** (`implementation_readiness` Nit 2, Contracts line 123). `store.update` catches only the `setItem` error; a throw from `fn` propagates (`mochila.test.mjs:455`). Add "`visit` cannot throw; a throw reaches the `main.js` guard".
13. **Sampler reads the "first 40 points"** (`implementation_readiness` Nit 3, edit point 3(d), postal step 1). True for the page's first burst only. Step 9 re-arms `__burstRec` and would read stale slots. Add "first burst of the page only; step 9 reads `visible` only".
14. **Quiet wait is a snapshot** (`implementation_readiness` Nit 4, Gates 3 steps 2, 4, 5, 6). Make the quiet wait mandatory at the start of those steps. Give step 6 at least 8 s.
15. **Edit point 3 packs five behaviours** (`implementation_readiness` Nit 5). Split into numbered sub-bullets. Say whether `play3OpenMap` repeats the `lite` assertion.
16. **`ui.js` test row position** (`implementation_readiness` Nit 6). Append `'Новая открытка: {name}'` after `'{have} из {total}'` in `rows`; `slice(1, 6)` stays. Otherwise the 12-char check hits "Postal novo: {name}".
17. **Bare line cites** (`implementation_readiness` Nit 7). `hud-core.js:34` and `mochila.js:221` cite lines only. Keep a symbol beside them.
18. **A lost priority-1 replace fails a gate with no remedy** (`implementation_readiness` Nit 8). Natal and postal steps wait for a line that is never re-said. Add: a missing line is retried once on a fresh page before it counts as a fault, and the evidence records it.
19. **Postal step 9 sentence is stale** (`codebase_details` N1, Gates 3 step 9). "On an empty save `santa-barbara` is the first such landmark" is false at step 9, because steps 1 to 7 ran first. Step 6 most likely grants `santa-barbara`. The first landmark with nothing within 120 m is then `estadio-braga`, about 1.4 km away, which is the P4-R12 far teleport. `santa-barbara` to `terceiros` is 125.6 m, a thin margin even on an empty save. Drop the sentence, name the place the step picks, or run step 9 on a fresh page.
20. **Identifier drift** (`codebase_details` N2, P4-D7). It says `walkEntry.n`; every other place says `walkEntries`.
21. **Smaller cite and text fixes** (`codebase_details` N3 to N5). `CTX` is at `mochila.test.mjs:494`, and `only` at `:497-501`. The postal heading URL needs `extra` to start with `&` (`play3Url`, `check-hud.mjs:2588`). P4-D7 should say `dressing.js:156` shows at most 1 site on lite and 2 otherwise, although four Natal sites lie within 350 m.

## Verified, no action

`codebase_details` checked about 90 cites, identifiers, signatures and data values and found no Blocker or Major. The checks included `hud-core.js:34`, `walk.js` `state`, `standAt`, `freeNear` and `teleport`, `game-vfx.js` constants, every `ui.toast` line number, and the sight and landmark distances (all recomputed within about 1 m). Not verifiable here (no git, build, network or browser): the base commit `68977d3`, the visitbraga and OSM re-read, the gzip sizes, and the stand-point candidate counts of 14 and 21.
