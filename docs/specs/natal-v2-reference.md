# Natal v2: what the real Braga shows (owner photos, 2026-12-02)

Status: reference for the dream-loop target and the Natal dressing v2 spec. Not a spec.

Sources: 22 day photos taken by the owner (Praça da República, Avenida Central, Avenida da Liberdade), and 18 screenshots of the municipal Instagram post of the tree-lighting night (`municipio_de_braga`). All are stored only in the gitignored `.dream-loop/refs/` of the worktree `braga-3d-wt-dream`. Reference only: never ship, trace or commit them; the municipal images are not ours.

## What stands where (day photos)

| Item | Where | What it looks like |
|---|---|---|
| Christmas tree | centre of Praça da República, in front of the Arcada | tall green cone, silver baubles, large wire light spheres, a star; on a round red stage with steps, the band reads "BRAGA É NATAL" |
| Carousel | on the paved praça, between the market gate and the Turismo building | two-deck "Carrossel Veneziano de Falverca", red-white striped top, gold horse on the crown; crowd barriers and a red ticket kiosk ("BILHETEIRA") |
| Market gate | west entrance of the Avenida Central market, from the praça | timber gable frame, pine garland along the rafters, red bow at the apex, red sign "MERCADO DE NATAL", potted pines on both sides |
| Market chalets | both sides of the Avenida Central promenade, a long row | wooden chalets with dark roofs, pine garland on the gable, red bow, red name boards (Rabanadas, Sending Love, Boutique da Boleira, Garrafeira Grande Escolha) |
| Festoon lights | over the whole promenade | strings of warm bulbs in a zig-zag between tall poles |
| Ferris wheel | far (east) end of the promenade | white wheel, about 16 cabins, red pennants with sponsor logos |
| Nativity scene (presépio) | garden on the north side of the promenade | life-size figures, open timber stable, sheep, straw; cloud-pruned topiary, cactus beds, white and red gravel; railing with pine garland and red bows |
| Casa do Pai Natal | next to the presépio | yellow timber house front, pine arches, a bell, "SAÍDA" sign, white and brown reindeer, snowy fake pines, picket fence, red carpet and red skirt |
| Turismo building | Avenida da Liberdade 1, corner of the praça | white art-deco tower with a clock, blue "TURISMO" letters, curved canopy, granite ground floor (already a landmark question: check it is modelled) |
| Light/camera towers | beside the presépio and the tree | aluminium scaffold towers |

## What the night shows (municipal screenshots)

- The tree is covered in warm white lights; the wire spheres glow; the star is bright.
- Two crossed light garlands form a long glowing tunnel over the promenade towards the wheel.
- Light sculptures (large lit trees or shapes) line the promenade.
- The wheel glows red, blue and violet.
- The carousel is lit gold.
- Blue searchlight beams, artificial snow, a red-lit stage.
- Drone show: a reindeer with a sleigh, Santa's face, the words "BRAGA É NATAL".
- The Arcada and the Turismo building are lit in warm white and red.

## Gaps against `data/dressing.json` (set `natal`)

| Real | Model now | Action for v2 |
|---|---|---|
| Tree on a red round stage with "BRAGA É NATAL" | tree only (`natal/republica`) | add the stage (red drum, steps) |
| Carousel on the praça near the Turismo building | `carrossel` in `natal/avenida` (dx 4, dz 28) | move to the praça; add barriers and kiosk |
| Market gate | missing | new kind `portico-mercado` |
| Long chalet rows on both sides | 8 `banca` within ±20 m | extend the rows along the promenade; red name boards |
| Festoon lights, night light tunnel | missing (only `grinalda` in Rua do Souto) | new kind `festao`; the tunnel is six X pairs of `festao` (Rev. 3 of the spec: no `tunel-luz` kind) |
| Ferris wheel at the east end | `roda-gigante` (dx 12, dz 40) | check the place against the photos; night colours |
| Presépio in the north garden | missing | new kind `presepio` (stable, figures, sheep) |
| Casa do Pai Natal with reindeer | `casa-pai-natal` (dx 0, dz -30) | move beside the presépio; add reindeer and fence |
| Ice rink | moved to Praça do Município (rules 16-18) | not in the photos; keep until the owner says where |
| Searchlights, artificial snow, drone show | `sky` is `[]` and nothing draws it | out of v2 (Rev. 3 of the spec: Future Improvements) |

Every new or moved prop must pass dressing-check rules 16-19 and the walk budget (desktop ≤ 329, phone ≤ 191 calls). The spec's Baselines table has the measured numbers.

## Photo to feature map

Added in Rev. 3 of the spec. The photos are local; the numbers are committed. **Read** means a resolver looked at the image on 2026-12-02; **Rev. 2** means the number comes from Rev. 2 and was not re-read.

| Photo | Shows | Status |
|---|---|---|
| 41 | The market gate seen from the praça; the wheel far down the axis; planters at the gate | Read |
| 47 | The carousel on paved ground with barriers and the red ticket kiosk; the Turismo building behind | Read |
| 50 | The nativity railing with garland and red bows on the north side; the chalet row on the south; strings overhead; the wheel | Read |
| 51 | The Pai Natal house front, white and brown reindeer, picket fence, red skirt | Read |
| 58 | The municipal night aerial: the tree on a red stage with steps, the lit carousel, a ladder of crossed strings to the wheel | Read |
| 36, 39 | The Turismo building (entrance and tower). Not the promenade (Rev. 2 listed 36 there) | Read |
| 42, 48, 52, 62 | Nativity scene (42, 52), carousel (48), tree stage (62) | Rev. 2 |

The Turismo building is not a landmark in `data/landmarks.json`. No placement uses its corner.

## Next

1. Dream-loop target: the current Natal night screenshot of the praça plus these refs, through the image model.
2. Natal dressing v2 spec from the table above, then EGM review, then build. Subagents resume after the weekly limit resets (2026-12-06 04:00 Lisbon).
