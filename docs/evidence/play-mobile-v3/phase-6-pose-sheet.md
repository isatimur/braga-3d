# Phase 6, Gate 7: the pose sheet

Read by the agent on 2026-12-01. Playwright, desktop 1440 x 900, device scale 2, day clock (2026-05-13T12:00+01:00), `?play3=pets&hud=2&festas=1&learn=1&unreviewed=1`, first-person camera by the formula of the spec. Every shot was read with Read: the 20 close crops as one contact sheet, the phone shots as one sheet, the night shots one by one. The images in this folder are JPEG (quality 72) copies of the 400 x 400 CSS pixel clips (`phase-6-pose-<id>.desktop.jpg`, `.phone-p.jpg` for the six representatives, `.night.jpg` for the three night frames). The PNG originals are kept out of git for size (16 MB).

## The loop (C4)

Round 1 (start values of the spec, copied Rev. 2 formulas for the pose step): cats and dogs read as animals, paws on the ground, coat colours right. Two faults. (1) Sit: the pet looked like a handstand. The body was pitched 0.5 rad, the hind legs were 0.12 long stubs with a fold of 1.25, so the rump hung about a third of a leg above the ground. (2) A black coat (Max, Farrusco) was a flat black silhouette in shade.

Fixes:

- The leg length is now the length that puts the foot on the ground: `len = max(top / max(cos(fold), 0.15), minLen)`, with `top` the height of the leg root after the body pitch. The `hind` column of `POSE` is a minimum length. This fixes the hanging hind legs for every pose with one rule (stand gives `len = L`, lie gives the minimum).
- `POSE[1]` (sit) changed. Before: `gap 0.05, pitch 0.50, head -0.30, foreMin 0.12, foreFold 0, hind 0.12, hindFold 1.25, tailK 0.4, tailYaw 0`. After: `gap 0.05, pitch 0.70, head -0.55, foreMin 0.12, foreFold 0, hind 0.12, hindFold 1.00, tailK 0.4, tailYaw 0`. The other three rows are unchanged (stand, lie, loaf).
- A small emissive lift in the fragment shader, `0.02 + 0.03 * max(normal.y, 0)`, so a black coat keeps its shape in shade.
- Round 2 added nothing else. Side views from a free camera (a debug render, not part of the gate) confirmed that the feet of all 20 pets touch the ground and that the head sits on the neck.

Two departures from the text of the gate, both about the V5 line. (a) The mask is the largest connected region that has a pixel within 90 px of the clip centre, not the largest region of the whole clip, because a bike and a walker crossed the frame (Tareco: a bike gave r = 4.1). (b) A shot with no region near the centre, or r of 3 or more, is taken again (up to 6 times); Nata needed 2 attempts.

## Per pet (desktop)

Candidate is the first of the list of the spec that passed: all 20 used (3.5 m, +40) except Riscas and Mel (3.0 m, +40) and Fiel (3.5 m, -40). `r` is the size-free ratio of the V5 line.

| id | pose | species | coat drawn against the data | r | V1 | V2 | V3 | V4 | V5 |
|---|---|---|---|---|---|---|---|---|---|
| tareco | loaf | cat | brown with black stripes (castanho / preto / stripes) | 0.896 | pass | pass | pass | pass | pass |
| mimi | sit | cat | white with orange and black patches (calico) | 1.538 | pass | pass | pass | pass | pass |
| farrusco | sit | cat | black, plain (shade lifts the faces a little) | 1.509 | pass | pass | pass | pass | pass |
| nata | sit | cat | white, plain (blue-grey in shade) | 1.538 | pass | pass | pass | pass | pass |
| riscas | lie | cat | grey with black stripes | 1.068 | pass | pass | pass | pass | pass |
| pantufa | lie | cat | black with white snout, belly and paws (tuxedo) | 1.071 | pass | pass | pass | pass | pass |
| bolacha | sit | cat | ginger, plain | 1.519 | pass | pass | pass | pass | pass |
| lua | sit | cat | white with brown ears, snout, legs and tail tip (points) | 1.529 | pass | pass | pass | pass | pass |
| tigre | sit | cat | orange with brown stripes | 1.704 | pass | pass | pass | pass | pass |
| mel | sit | cat | orange with white patches | 1.477 | pass | pass | pass | pass | pass |
| piloto | sit | dog | tan with white patches, red collar | 1.672 | pass | pass | pass | pass | pass |
| bolinha | lie | dog | brown with white socks, red collar | 1.069 | pass | pass | pass | pass | pass |
| fiel | lie | dog | brown with black stripes, red collar | 1.140 | pass | pass | pass | pass | pass |
| estrela | sit | dog | tan, plain, red collar (the camera is close, the head is at the top of the crop) | 1.663 | pass | pass | pass | pass | pass |
| pipoca | stand | dog | black with white patches, red collar | 1.267 | pass | pass | pass | pass | pass |
| bobi | lie | dog | white with brown patches, red collar | 1.149 | pass | pass | pass | pass | pass |
| faisca | stand | dog | tan with white snout, belly and paws (tuxedo), red collar | 1.458 | pass | pass | pass | pass | pass |
| salsicha | sit | dog | brown, plain, red collar, long low body | 2.273 | pass | pass | pass | pass | pass |
| max | sit | dog | black, plain, red collar | 1.435 | pass | pass | pass | pass | pass |
| trovao | lie | dog | grey, plain, red collar | 1.141 | pass | pass | pass | pass | pass |

Drop-ear dogs (Fiel, Bobi, Trovão, Bolinha, Salsicha) show their ears as flaps that point out to the sides, because the spec's ear roll is at most 1.28 rad. They read as floppy ears at 3.5 m. No change.

## The V5 line

Margins per species, `min r (sit, stand) / max r (lie, loaf)`:

- Cats: min over sit = 1.477 (Mel), max over lie and loaf = 1.071 (Pantufa). Margin 1.379. Pass.
- Dogs: min over sit and stand = 1.267 (Pipoca), max over lie = 1.149 (Bobi). Margin 1.103. Pass, and not under the 1.10 mark for "narrow", but close: the agent compared Pipoca (stand) with Bobi (lie) by eye and they differ clearly (legs against a flat body).

## Phone (phone-p), the six representatives

Mimi 1.568, Riscas 1.095, Tareco 0.934, Piloto 1.694, Fiel 1.087, Pipoca 1.284 (all candidates (3.5 m, +40) except Riscas (3.0 m, +40) and Fiel (3.5 m, -40)). The cat line holds (1.568 against 1.095) and the dog line holds (1.284 against 1.087). The phone quality tier draws flat light; the shapes and the colours read the same.

## Night frames (the Nit of round 5)

Desktop, clock 2026-12-10T18:30+00:00, `time=night`. Nata (white cat) 1.529: reads as a pale grey cat on a dark street. Bobi (white dog, lie) 0.993: pale and readable. Max (black dog) 0.054: only the collar and the top faces show; the scene itself is very dark at night, and a black coat is nearly invisible. Recorded as a finding, not a failure of V4 (the coat is `preto`). A brighter lift would make pale pets glow at night, so the lift stays at 0.02 to 0.05.

## POSE table

Before: stand `-1 0 0 0 0 -1 0 1.0 0`, sit `0.05 0.5 -0.3 0.12 0 0.12 1.25 0.4 0`, lie `0.02 0 0.1 0.22 1.45 0.14 1.35 0.3 0.35`, loaf `0.02 -0.04 0.05 0.05 0 0.05 0 0 1.1`. After: only the sit row changed, as above.

Gate 7: pass (20 of 20, five checks each, both lines).
