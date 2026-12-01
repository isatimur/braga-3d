# Resolution: play-mobile-v3 Phase 4, EGM round 5 (the cap)

Target: `docs/specs/play-mobile-v3-phase-4.md`, Rev. 5 to **Rev. 5.1, accepted at the EGM cap (5 rounds)**. Findings: `docs/egm-review/play-mobile-v3-phase-4-round5.md` (0 Blockers, 5 Majors, 10 Nits; 2 REOPENED). Each finding was checked against the code in this worktree before the fix.

Totals: **15 entries (5 Majors, 10 Nits): 15 FIXED, 0 CONTESTED.** The cap of five rounds is reached. No sixth round runs. The spec is accepted for build, and the Review status line in the spec says so.

## Majors

| Id | Result | Answer and evidence |
|---|---|---|
| M1 spawn-height claim | FIXED | Checked: `game-vfx.js:72` jitters y by `(rand - 0.3) * r * 0.15`, `r` up to 16 m, so -0.72 to +1.68 m. P4-D5 now says: the cloud centre is 1.1 m above the eye and 1.18 m above the head; the lowest point is at 2.08 m above the feet, 0.46 m above the head and 0.38 m above the eye (about 0.2 m on a ride: `standAt().y` leaves out `RIDE_DECK`, `walk.js:54`). Lens safety rests on the 4 m of horizontal distance and the cone, not on height. The unit test compares with `>= 1.1 - 1e-9` (`2.8 - 1.7` is 1.0999999999999996) and does not claim 1.1 m for jittered points. The Facts row (line 19) now lists the vertical jitter. |
| M2 a throw in `burstAt` | FIXED | `burstAt` wraps its body in `try { ... } catch { return false }` (Contracts, `main.js` wiring, edit 2). The loop emits `place_visit` before the burst: save, line, event, burst. P4-D1 and edit 4 say that a failing `createGameVfx` costs the sparkles of that grant and nothing else; `vfxMod` stays set, each later `burstAt` retries and is caught. The unit test pins the order (`say`, `onEvent`, `burst`) and a throwing `burst` fake. `burstAt` itself is covered in the browser by `postal` step 10 (c). |
| M3 burst gate and the `dt` clamp | FIXED | Checked: `main.js:2247` clamps `dt` to 1/30 s. The sampler keeps `gt`, the clamped game time (`Math.min(Δ, 1/30)` per rAF frame), and `fps`. `play3BurstOk` (5) asserts `endAt !== null` and `gt <= 2.2` s, plus a fixed 20 s wall guard that holds above about 2.6 fps. `frames >= 5` becomes `frames >= 1`. Step 9 waits for `endAt` with a 20 s timeout. `play3Quiet`, the `p-day` text and P4-R3 state that a burst lasts up to six times longer in wall time at 5 fps (about 10 s) and where the 15 s helper times out (below about 3.4 fps, as a fault that prints the frame rate). `fps` and `gt` go to the evidence. The cut order if the sampler proves flaky is written down: keep the construction proof and `game-vfx.test.mjs`, drop assertions (3) to (5) first. |
| M4 (REOPENED, round 4 M2) step 10 and "not fetched" | FIXED | Checked: `main.js:130` and `:151` make `PLAY3_MORE` true for a `play3=` list with a part other than `dress`; that forces `FESTAS`; `main.js:1606` loads `festas.js`; `festas.js:15` imports `game-vfx.js` statically. The chunk is requested on every such page, reduced motion included. The false claims are gone from P4-D1, P4-D5, Contracts (The burst) and step 10. P4-D1 now says that `loadVfx` only gives the part its own handle that does not wait on festas, and that a stalled or aborted chunk stalls or rejects the `festas.js` import, which is harmless to the part. Step 10 keeps the URL with `festas=1`, drops "exactly one request", and tests three real failure modes on three loads: (a) a stalled route, (b) an aborted route, (c) a module fulfilled with `export function createGameVfx() { throw ... }` (`game-vfx.js:27` is its only export, so linking works). Each checks that the grant, the line and the event arrive, `bursts === 0`, `P.errors` is empty and `play3.walk` is still alive. (c) then makes a second grant at `casa-crivos` to pin that a repeated throw does not dispose the part. This needs no debug hook. |
| M5 (REOPENED, round 3 M-3) CUJ 7 reason | FIXED | Checked: `dressing.js:51` starts the clock at `TICK_S` and `:177` resets it while the walk is off, so the first `update` with `lanes > 0` ticks at once (`:183`) and fills `sets`. The Facts row (line 25), P4-D7 and CUJ 7 now say that. CUJ 7 says the two lines can fall in one tick or in two, and that the order follows chunk arrival and the in-tick rule (Natal first in one tick). The 1 s tick matters only when the dressing's calendar promise is late (`dressing.js:35-36`, `:145`). The unit pins at `laneAt + 19 200` and `+ 20 200` and the "assert no order" gate stay valid. |

## Nits

| # | Result | Answer |
|---|---|---|
| Reduced-motion wording | FIXED | P4-D5 and Contracts (The burst): `play3-walk` still calls `burst`; `burstAt` returns false before it makes the instance; no `play3Vfx.burst` call is made. |
| `centroid.distM <= 14` margin | FIXED | `play3BurstOk` (3) says: nominal 11.4 m, 14 is a first-frame margin, not a construction limit. |
| `game-vfx.test.mjs` (c) capture order | FIXED | The 8 default-path values are captured as test constants before the `aim` edit. |
| "Seen" holds at the default pitch only | FIXED | `play3BurstOk` (3) says the gate pins the default pitch (`walk.js:795`); the save and the line do not depend on it. |
| First-run burst occluded at the arch | FIXED | One sentence in P4-R11: the gate asserts the frustum, not occlusion; the owner reads `postal.phone-p.en.png` at ship-look. |
| Spec length and duplicate claims | ACCEPTED, no change | No further rules were added. The builder cuts duplicates at build time, as the report asks. |
| `game.js:22` cite | FIXED | Facts row: `game.js:74` (`createGameVfx({ scene })`, no `scale`); `:22` is the import. |
| CUJ 1 and CUJ 6 omit the review gate | FIXED | Checked `data/mochila.json:3`. Both CUJs say the part is off in production unless `unreviewed=1` or a dev host. |
| Badge rule range | FIXED | Facts row: `mochila-core.js:135-136` (checked: `:134` is `pet-level`). |
| Natal avenida distance | FIXED | Computed from `data/dressing.json` and `cities/braga.json`: about 823 m. P4-D7 says "about 820 m". |

## Noticed, not touched

- The line numbers in the spec cite `main` `68977d3`, as the spec says. The worktree matches for every line I checked (`game-vfx.js:72`, `festas.js:15`, `dressing.js:51`, `:177`, `:183`, `main.js:130`, `:151`, `:1606`, `:2247`).
- Step 10 (c) assumes the bundler keeps `game-vfx` in a chunk whose URL matches `/game-vfx/`. The new precondition makes a folded chunk a named fault, not a silent pass. The builder cannot know the layout before the first build.
- The spec is long (about 150 KB). The report asks for no new rules; a build-time cut is the only remedy.
