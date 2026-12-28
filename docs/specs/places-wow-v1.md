# Places that make you say wow, v1

Owner's request, 2026-12-28: "work on each of the points of interest, use all available on internet information to rework it and have the best out of the best 3D and info, so the representation should be wow."

Scope: the 30 landmarks in `data/landmarks.json`. The 1,080 small points in `data/pois.json` (cash machines, cafés) are out of scope.

## What the audit found

Photos of all 30 places, from the map and from the street, are in `output/places/before/` (contact sheets in `output/places/sheets/`). The pictures and the script that takes them (`output/places/shoot.mjs`) are on the owner's Mac only, not in git.

Size and position are already right (`check:fit`). The weak points are these:

| Place | What a visitor sees today |
| --- | --- |
| bom-jesus | Good from the air. At the foot of the stairs: blank white walls, a plain fountain, flat grass |
| fonte-idolo | The Roman fountain is hidden. From the map and the street you see a row of shops |
| sao-frutuoso | The chapel is a small roof behind a plain convent. The street view is an empty wall |
| se-braga | Good tower. The side walls are blank and the street view found no good standing point |
| torre-menagem | Hidden behind a shop row from the street |
| termas-romanas | The roof is good. The ruins are flat sand shapes, and the walker's feet sink in the ground |
| santa-barbara, avenida-central, parque-ponte | Trees and hedges are faceted lumps with black square trunks |
| tibaes, sameiro | Large plain ground around a good building |
| estadio-braga | Plain concrete. The rock wall, the best part of the real place, is weak |
| biscainhos, ucp-braga, dmaria-ii, uminho-gualtar, diogo-sousa | No good view from the street was found by the script |

The street view of `dmaria-ii`, `uminho-gualtar` and `diogo-sousa` failed (no free standing point), so those three pictures show the place before them in the list.

Numbers: 541,250 of 600,000 triangles are used in total, and `bom-jesus` holds 34,632 of its 40,000. In `data/dimensions.json`, half or more of the values for most places are estimates. All places have a history text and 29 have photos.

To check first: the pictures were taken with `?now=2026-05-13`, but snow fell and Sameiro was white. Find out if that is the Christmas set on purpose or a bug.

## What each place gets

1. **Research file.** Published dimensions, building history, materials and colours, each with a URL. Replace estimates in `data/dimensions.json` where a source exists. Never invent a number: an estimate stays marked as an estimate.
2. **The one view.** Name the view people travel for. Set the arrival camera and the walking start point there.
3. **Close detail.** A second set of parts that loads only near the place and is freed when the visitor leaves. The far model and all budgets stay as they are.
4. **Real surfaces.** Granite, plaster, azulejo and moss, drawn by us or taken from free sources with a licence. Reference photos are for looking only and never ship.
5. **Setting.** Ground, trees and water right around the place.
6. **Three things to find.** Short facts in pt, en and ru, each with a source, placed on the exact spot they describe. New texts stay `reviewed: false`.
7. **One moment.** Something that happens only there, such as the water funicular at Bom Jesus or the bells at the Sé.

## Order, one pull request each

1. bom-jesus. It is the pilot and builds the close-detail loader that the rest use
2. se-braga
3. fonte-idolo and termas-romanas (Roman Braga)
4. santa-barbara and torre-menagem, with better trees for all parks
5. praca-republica and avenida-central
6. sao-frutuoso and tibaes
7. sameiro and estadio-braga
8. arco-porta-nova, palacio-raio, theatro-circo
9. santa-cruz, sao-marcos, congregados, populo, coimbras
10. biscainhos, nogueira-silva, diogo-sousa, parque-ponte, and the modern places

## Limits

- Never raise a budget (`scripts/count-tris.mjs`, `perf/budgets.json`) and never weaken a check.
- No city logos, no brands, no real private people.
- No paid generation without the owner's yes.
- Never hand-edit generated geodata.

## Done means

- The same pictures as before, taken again and compared side by side, next to a real reference photo.
- `npm run verify` passes, two fresh reviews are clean, and the live site is checked after the merge.
- The parts not checked (a real phone, a native Portuguese reader) are named.
