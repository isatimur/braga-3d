# Goldfish Review Report

**Target:** `docs/specs/play-mobile-v3-phase-4.md` (Rev. 5, lines 1-487). Round 5 of 5 (final, at the cap).

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `design_critic` (egm:egm-design, feature-spec-standard) | completed |
| `implementation_readiness` (egm:egm-implementation-readiness, implementation-readiness-standard) | completed |
| `codebase_details` (egm:egm-codebase-details, no standard) | completed |

All three were fresh instances. None needed a retry.

## Counts

0 Blockers, 5 Majors, 10 Nits (after dedup; the spawn-height claim was reported by all three lenses and is merged into Major 1). Settled items applied from rounds 1 to 4: priority-0 lines via `hud.say`, the additive `aim`/`cone` on `game-vfx.js`, P4-R10, P4-R11 residuals, P4-R13, the Arco start grant and the byte rules. No finding was dropped as settled. **Clean: no** (5 unsettled Majors).

## Prioritized Findings (Blockers -> Major -> Nits)

### Spawn-height claim is false by floating point and by jitter - Severity: Major
* **Reviewer Lens:** `implementation_readiness` (also `design_critic`, `codebase_details`)
* **Affected Scope:** P4-D5 (line 79); Gates 1, `play3-walk.test.mjs` burst-call case (about line 390)
* **Discrepancy Description**: The unit test asserts a spawn "at least 1.1 m above `standAt(...).y + 1.7 * M`". `2.8 - 1.7` is 1.0999999999999996 in doubles, so a `>= 1.1 * M` check fails on its first run. The prose "more than 1.1 m above both head and eye" also holds only for the cloud centre: `game-vfx.js:72` jitters y by `(rand - 0.3) * r * 0.15` (-0.72 to +1.68 m), so the lowest point is 2.08 m above the feet (0.46 m above the head, 0.38 m above the eye; about 0.2 m above the eye while riding, since `standAt().y` excludes `RIDE_DECK`). The Facts row (line 19) describes the jitter horizontally only.
* **Rationale & Recommendation**: Assert `BURST_Y_M - 1.7 >= 1.1 - 1e-9` on the constants. Reword to "the centre is 1.1 m above the eye; the lowest point is 0.38 m above it". Lens safety rests on the 4 m horizontal distance, not on height.

### A throw inside `burstAt` disposes the part and loses the grant event - Severity: Major
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Contracts, `main.js` wiring edits 2 and 5; loop body (lines 144-148)
* **Discrepancy Description**: The loop order is `store.update`, `hud.say`, `burst(...)`, `onEvent('place_visit')`. If `createGameVfx` throws (canvas `getContext` null, three failure), `vfxMod` stays set and `play3Vfx` stays null. Each later `burstAt` calls `ensureVfx()` and throws out of `update()`. The edit-5 frame guard then disposes `play3Walk` for the session, and the grant's `place_visit` event is never emitted. This contradicts P4-D1 and edit 4 ("a failed fetch leaves the part on").
* **Rationale & Recommendation**: Wrap the `burstAt` body in `try { ... return true } catch { return false }`, and also move `onEvent('place_visit', ...)` above `burst`. Add a unit case with a throwing `burst` fake that pins the event order.

### Burst gate wall-time bounds ignore the `dt` clamp - Severity: Major
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 405 (`postal` step 1, `play3BurstOk` items 2 and 5); line 372 (`play3Quiet`, 15 s); lines 427-428 (`p-day` reasoning); P4-R3 (line 446)
* **Discrepancy Description**: `main.js:2247` clamps `dt` to 1/30 s and `play3Vfx.update(dt)` uses it, so a burst lives its nominal 1.7 s in frame time, not wall time. At 10 fps it lasts about 5.1 s, at 6 fps about 8.5 s, at 5 fps about 10 s. `rec.endAt - rec.at <= 6000` fails below about 8 fps. `frames >= 5` in 1.5 s fails below about 3.4 fps. Headless software-GL runs with four cells can sit there. The retry rule (line 399) does not cover burst assertions.
* **Rationale & Recommendation**: Use a fixed 20 s upper bound (guards only against a point that never dies) or divide 6 s by the clamp ratio. Drop `frames >= 5` or lower it to 3. State in `play3Quiet` and the `p-day` text that the burst lasts up to 6 times longer in wall time at 5 fps. Name the cut order if the sampler proves flaky: keep the construction proof plus `game-vfx.test.mjs`.

### `postal` step 10 and the "chunk is not fetched" claims contradict the code - Severity: Major (REOPENED: round 4 M2, FIXED)
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** line 79 (end of P4-D5); line 175 (Contracts, The burst); line 414 (`postal` step 10)
* **Discrepancy Description**: `main.js:130` and `:151` make `PLAY3_MORE` true for any `play3=` list with a part other than `dress`, which forces `FESTAS` true with or without `festas=1`. `main.js:1606` then loads `festas.js` on every walk entry, and `festas.js:15` statically imports `./game-vfx.js`. So the chunk is fetched on every `play3=mochila` page, reduced motion included. "The chunk is not fetched" is false (only `loadVfx` skips it). Step 10's premise (drop `festas=1` so no other module asks) changes nothing. A stalled route also stalls the `festas.js` import, and an aborted route rejects it into the `festasLoad = null` catch at `main.js:1606`. The "exactly one request" assertion passes only because the browser fetches one module URL once.
* **Rationale & Recommendation**: Correct the three statements: `festas.js` fetches the chunk anyway and `loadVfx` only avoids a second consumer. Drop the "without `festas=1`" instruction and the "builder drops the flag" clause from step 10. State that `festas.js` stalls or fails with the chunk and that this is harmless to the part.

### The dressing fills `state.sets` at once, not after a 1 s tick - Severity: Major (REOPENED: round 3 M-3 CUJ 7 explanation, FIXED)
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** Facts row line 25; P4-D7 (line 81); CUJ 7 (line 103)
* **Discrepancy Description**: `dressing.js:51` starts with `clock = TICK_S` and `:177` resets it while the walk is off. The first `update(dt)` with `walk.state.lanes > 0` ticks immediately and sets `state.sets` at `:146`. The stated reason that "the Arco line normally arrives first" is therefore wrong. With both chunks in, the Arco grant and the Natal line can fall in one tick, with Natal first by the Contracts order. The unit pins at `laneAt + 19 200` and `+ 20 200` and the "assert no order" gate stay valid.
* **Rationale & Recommendation**: Drop the "1 s tick" wording in all three places. Say `sets` appears at the first dressing update after the street layer is in, and that the order depends on which chunk arrives first.

### Reduced-motion wording - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** P4-D5; P4-D17; Contracts, The burst
* **Discrepancy Description**: "`burst` is not called under reduced motion" is wrong: the module calls `burstAt`, which returns false before it makes the instance.
* **Rationale & Recommendation**: Say "`burstAt` returns false and no `play3Vfx.burst` call is made".

### `centroid.distM <= 14` has little margin - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** `play3BurstOk` item 3
* **Discrepancy Description**: The nominal bound is 4 m plus up to 7.4 m of back-off, 11.4 m, and jitter adds to it at the largest zoom.
* **Rationale & Recommendation**: Keep 14 and note it is a first-frame margin, not a construction limit.

### `game-vfx.test.mjs` (c) capture order is implicit - Severity: Nit
* **Reviewer Lens:** `implementation_readiness`
* **Affected Scope:** Gates 1, `game-vfx.test.mjs` (c)
* **Discrepancy Description**: The 8 default-path position values must come from the unedited file, and nothing says to capture them before the `aim` edit.
* **Rationale & Recommendation**: Add "capture the 8 values as test constants before the `aim` edit".

### "Seen" assertion holds only at the default pitch - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** line 405, item 3
* **Discrepancy Description**: In third person `e = clamp(TILT - pitch, 0.02, 1.3)` (`walk.js:795`). A player looking down raises the camera, and the burst can leave the frustum.
* **Rationale & Recommendation**: State that the gate pins the default pitch and that the save and the line are unaffected.

### First-run burst may be occluded at the arch - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** P4-D5, P4-D16, P4-R6 or P4-R11
* **Discrepancy Description**: The new-player burst is at the Arco in a street canyon. The gate asserts frustum position, not occlusion. If the start yaw faces the arch wall, the reward may not show.
* **Rationale & Recommendation**: One line in the risk row. The owner reads the screenshot at ship-look.

### Spec length and duplicated Contracts claims - Severity: Nit
* **Reviewer Lens:** `design_critic`
* **Affected Scope:** whole spec (about 140 KB for a module of about 60 lines)
* **Discrepancy Description**: Several claims repeat across P4-D4, P4-D5, P4-D7, Pointers and Gates.
* **Rationale & Recommendation**: No further rule additions; cut duplicates at build time.

### Wrong cite: `game.js:22` - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** line 19
* **Discrepancy Description**: `game.js:22` is the import. The instance is `game.js:74`, `createGameVfx({ scene })`, with no `scale`.
* **Rationale & Recommendation**: Cite `:74`.

### CUJ 6 and CUJ 1 omit the review gate - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** CUJ 6 (line 102); CUJ 1
* **Discrepancy Description**: `data/mochila.json:3` has `review.status: "not-reviewed"`, so the walk part is off in production unless `unreviewed=1` or a dev host. CUJ 7 says so; CUJ 6 does not.
* **Rationale & Recommendation**: Add one clause to CUJ 6 and CUJ 1.

### Badge rule line range - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** line 15
* **Discrepancy Description**: The `places` and `places-all` rules are at `mochila-core.js:135-136`; `:134` is `pet-level`.
* **Rationale & Recommendation**: Cite `:135-136`.

### Natal avenida distance - Severity: Nit
* **Reviewer Lens:** `codebase_details`
* **Affected Scope:** P4-D7 (line 81)
* **Discrepancy Description**: "About 800 m" is about 820 m. It is still outside the 350 m range.
* **Rationale & Recommendation**: Write "about 820 m".

## REOPENED flags

* Major "`postal` step 10 and the chunk claims" reopens round 4 M2 (FIXED).
* Major "dressing fills `sets` at once" reopens round 3 M-3, the CUJ 7 ordering explanation (FIXED).
