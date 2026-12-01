# Phase 6, Rev. 2 shader text (start formulas for the pose prototype)

Copied on 2026-12-01 from `docs/specs/play-mobile-v3-phase-6.md` at commit `9df0bb0` (Rev. 2), lines 263 to 292 (the sections "Tables of the shader" and "Vertex shader (the pose and motion formulas)"). Rev. 3 and Rev. 4 of the spec cut the walk, the gait, the blend and the wag. The builder may start the pose step of the shader from these formulas or replace them (spec P6-D13).

What Rev. 4 changed against this text, so that nobody reads it as current:

- Step 1 (Shape) is now fixed in the spec section "Shape transform" (the ear scales on three axes, the tail tip length is applied about the root's rear face, the pivots are given in the shaped coordinates).
- The tip curl column of `TAILS` is gone (no tip curl in Phase 6).
- The walk bob, the gait swing, the wag and `w` are gone. The pose is an integer index (`iPose`); there is no `mix` between two `POSE` rows.
- The idle terms use the roll and yaw helpers of the spec, with the signs written there.

## Tables of the shader

`EARS` (code: size factor, droop 0..1): 0 `prick` 1.00, 0.00 · 1 `prick-large` 1.45, 0.00 · 2 `half` 1.00, 0.50 · 3 `drop` 1.00, 0.90 · 4 `drop-small` 0.75, 0.85 · 5 `drop-long` 1.40, 0.95.

`TAILS` (code: lift −1..1, tip curl in rad, length factor): 0 `up` 0.80, 0.0, 1.0 · 1 `long-up` 0.85, 0.3, 1.5 · 2 `sickle` 0.55, 1.2, 1.0 · 3 `down` −0.80, 0.0, 1.0 · 4 `hook` −0.60, 0.9, 1.0 · 5 `curl` 1.00, 1.6, 1.0 · 6 `short` 0.30, 0.0, 0.45 · 7 `otter` −0.20, 0.0, 1.0.

`POSE` rows, in ladder order. `gap` is the height of the body bottom above ground (−1 means `L`). `hind` is the hind leg length (−1 means `L`). Angles are radians; a positive pitch lifts the nose, a positive fold swings the foot forward. These are start values.

| `p` | Pose | gap | pitch | head | foreMin | foreFold | hind | hindFold | tailK | tailYaw |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | stand | −1 | 0.00 | 0.00 | 0.00 | 0.00 | −1 | 0.00 | 1.0 | 0.00 |
| 1 | sit | 0.05 | 0.50 | −0.30 | 0.12 | 0.00 | 0.12 | 1.25 | 0.4 | 0.00 |
| 2 | lie | 0.02 | 0.00 | 0.10 | 0.22 | 1.45 | 0.14 | 1.35 | 0.3 | 0.35 |
| 3 | loaf | 0.02 | −0.04 | 0.05 | 0.05 | 0.00 | 0.05 | 0.00 | 0.0 | 1.10 |

## Vertex shader (the pose and motion formulas), Rev. 2

Let `v = position` in reference metres, `i = int(aPart)`, `ph = iLook.w × 6.2832`, `row = mix(POSE[i0], POSE[i0+1], f)` with `i0 = floor(min(p, 2.999))`, `f = p − i0`. Normals keep the rest orientation (as the crowd dog does).

1. **Shape.** `ls`, `L` from `iShape`. Body-anchored parts: `v.y += L − 0.25`, `v.z *= ls`. Ground-anchored legs: `v.z *= ls`. Front parts (F): `v.z += 0.30 (ls − 1)`. Tail (Y): `v.z −= 0.30 (ls − 1)`. Snout: `v.z = 0.50 + (v.z − 0.50) × snout`. Ears: `v.y` scaled about 0.68 by the `EARS` size.
2. **Trunk.** `gapV = row.gap < 0 ? L : row.gap`; `drop = gapV − L`. Add `drop` to every body-anchored part. Add breath `0.005 sin(2.4 uPetTime + ph)` and the walk bob `0.012 w sin(2 gait)`.
3. **Head.** Rotate F parts about the neck base (`y = L + 0.13`, `z = 0.22 + 0.30 (ls − 1)`) by `row.head + 0.05 w sin(2 gait − 0.5)`. Ears: rotate about their base by `droop × 1.35` outward (the sign of `v.x`), plus the twitch `0.25 pow(max(0, sin(0.7 uPetTime + 5 ph)), 20)`.
4. **Pitch.** Rotate every body-anchored part except Y about the rump pivot `(0, L + drop, −0.30 ls)` by `row.pitch`: `y' = dy cos + dz sin`, `z' = dz cos − dy sin`.
5. **Legs.** Fore leg: `yTop = L + drop + 0.60 ls sin(row.pitch)`, length `lf = max(yTop, row.foreMin)`, `z −= 0.60 ls (1 − cos(row.pitch))`. Hind leg: length `lh = row.hind < 0 ? L : row.hind`, `yTop = L + drop`. For both: `v.y = v.y × len / 0.25 + yTop − len`, then rotate about the top by `fold + swing`. `fold` is `row.foreFold` or `row.hindFold`. `swing = 0.6 w sin(gait + φ)`, with `φ` 0 for parts 6 and 9 and π for parts 7 and 8.
6. **Tail.** Length factor from `TAILS`, applied to `v.z` about the root. Base pitch `0.15 + 1.1 × lift × row.tailK` (positive lifts the tip). The tip adds `curl × row.tailK`. Yaw about the root: `row.tailYaw + 0.18 sin(1.3 uPetTime + ph) (1 − w) + wag × 0.6 sin(16 uPetTime + ph)`. Cats use 0.25 in place of 0.18.
7. **Varyings.** `vLocal` (the reference position before step 1) and `vPart` (flat) go to the fragment shader.
