# Spec: Play mobile v3 — Bichos, Palavras, Mochila, Cidade em festa (`?play3=1`)

Owner request (2026-11-30, in short): pets to stroke for "carinho"; every object teaches its Portuguese word; a backpack (mochila) with slots; the famous places of Braga highlighted; the city dressed by the real date (Braga é Natal, São João, Semana Santa); the São João martelinho, which raises "sorte". The owner said "don't ask": this spec takes defaults and lists them (Decisions).

Status: draft 1, 2026-11-30. Not reviewed (no EGM round yet). Main at `86efe4d`. No source file changed for this spec. Read-only inputs: `play-mobile-v1.md` Rev. 5.1, `play-mobile-v2.md` Rev. 5.1, `hud-one-v1.md` Rev. 5.1, `learn-v1.md`, `calendar.md`, `walk-budget.md`, the code on `main`.

Base: v1 gave the HUD shell, v2 gave festas (Caderneta, Achados, Tarefa do dia), hud-one-v1 gives one HUD for every feature. v3 adds play on top. It does not copy festas, learn or the calendar; it extends them.

## Overview

v3 has five parts. Each part has a short name, used in the flag and in this text.

| Part | Name | What the player gets |
|---|---|---|
| Seasonal dressing | `dress` | The city wears the festival of the day: the Christmas tree and market, the São João lights, stalls, rusgas and gigantones, the Semana Santa processions. |
| Backpack | `mochila` | One sheet with slots: books, souvenirs, festa finds, stamps, pet friends, postcards of famous places, words, badges. |
| Words | `words` | Look (key L) works on many more objects: churches, crosses, street types, shops, food, pets, festival things. |
| Pets | `pets` | Cats and dogs live at fixed places. The player strokes them (Carinho), learns their names and becomes their friend. |
| Martelinho | `sorte` | In the São João window the player wishes luck with a toy hammer, and passers-by do the same. Sorte goes up. |

Everything is behind `?play3=1`. With the flag off, nothing changes: no fetch, no chunk, no draw call.

One finding changes the plan order. Braga é Natal 2026 runs from 1 December 2026 to 10 January 2027 (`data/calendar.json`, verified). That window opens the day after this spec. The `dress` part has no text to review, so it comes first (Phase 1).

## Problem

1. The walk has people, missions and tokens, but no small, warm moments. Nothing in the street reacts to the player except eight mission people.
2. Look (learn-v1) knows 22 words. They cover shops, four kinds of street furniture and two landmarks (`data/learn.json`). The player stands in front of a wayside cross, a fountain or a cat, and Look has no word.
3. Progress is a list of rows (the Caderneta). There are no things to own. A festa find is a medal, not a leek or a hammer.
4. The 30 landmarks are in the scene, but the walk does not point at them, and some famous places are not landmarks at all.
5. The calendar knows the festivals, and the crowd grows on São João night (`calendarCrowdAt`). The city itself looks the same on 23 June and on 13 May.
6. The best-known São João custom, the martelinho, is only a word on a card.

Cost of doing nothing: the game teaches dates and words, but the player cannot feel a festa or meet anything alive.

## Goals

| # | Goal | Measure |
|---|---|---|
| G1 | The city looks like the festival of the day, from data, with sources. | Gate states `dress-natal`, `dress-sao-joao`, `dress-semana-santa`: the expected sites and cortejos draw on the pinned dates and draw nothing on 2026-05-13. |
| G2 | The player can stroke a pet in one tap on a phone and gets a clear, kind answer. | Gate state `pet-stroke` at four sizes, three languages. |
| G3 | Look has a word for at least 120 more glossary entries in 9 categories, and each new word reaches the phrase book. | `learn.summary().total >= 142`; gate state `look-words`. |
| G4 | One backpack shows every collection. It stores only what no other module stores. | `mochilaModel` unit tests; gate state `mochila` asserts that the festas, learn, missions, quest and game saves are byte-equal before and after. |
| G5 | Every landmark of `data/landmarks.json` has a postcard, and the gaps are listed. | Gate state `postal`; the gap table in Content. |
| G6 | The martelinho is friendly and by consent. | Gate states `sorte-tap`, `sorte-off`; the word rules of Decisions D17. |
| G7 | Budgets hold: desktop ≤ 329 calls, phone ≤ 191 calls (`perf/budgets.json`), on a normal day and inside each festival window. | Budgets section; `check-walk --budget only` at five dates. |
| G8 | No fact without a read source; no invented date. | `check:play3`; every claim prop and card names a `sources` row with status V. |
| G9 | With `play3` off nothing changes. | Gate state `play3-off`. |

## Non-Goals

- Money, shops, purchases, trading, streaks, countdowns, notifications, leaderboards. Scores of different modes are never added together (v2 rule).
- Tokens, points, bursts or sound for religious events (v2 §3.10). Semana Santa gets no souvenir, no badge, no martelinho, no pet hearts near a procession.
- New landmark models. The gap list (Content) names what is missing; each model is its own feature.
- Rigged or generated 3D models. All new geometry is built in code (Decisions D20).
- Changing the crowd's leashed dogs (`people.js:718`). They stay scenery (D23).
- Dressing for Braga Romana, Noite Branca, Enterro da Gata. Later.
- The Parada de Natal, the Cortejo Sanjoanino (Rei David, Carro das Ervas, Auto do Carro dos Pastores) and the Cortejo Histórico as 3D parades. They stay reading cards; no route was read.
- Recorded music, a choir, a funeral march (D16).
- An avatar costume for the walker (D22).
- A phone-landscape budget probe (hud-one D13).
- play3 in Guimarães or Porto. The engine files sync to the forks, but each part mounts only when its data file exists.
- Making `hud=2`, `festas` or `play3` a default. Gates G-look and G2 decide (Rollout).

## Decisions (defaults)

The owner can change any default before the build. The default is in bold.

| # | Question | Options |
|---|---|---|
| D1 | The flag | **`?play3=1` turns on every part and implies `hud=2`, `festas=1` and, on `/play`, `learn=1`. `?play3=dress,pets` turns on a list of parts.** / one flag per part / no implication |
| D2 | Keys | **C stroke (Carinho), H martelinho (hammer), B backpack (bag).** / Q for the martelinho (next to WASD) / reuse E for stroke (breaks "one letter, one owner") |
| D3 | Stroke label | **"Carinho" (the owner's word, 7 letters).** / "Festinha" (pt-PT says "fazer festas a um cão"); the pt-PT reviewer decides at G2 |
| D4 | Where pets come from | **20 residents with a name and a fixed home, from `data/pets.json`.** / procedural pets at benches and terraces / make the crowd's leashed dogs strokable |
| D5 | Carinho rule | **One point per pet per Lisbon day. Friendship level 1, 2, 3 after 1, 3, 7 days. Nothing is ever lost.** / a point per stroke (invites grinding) / streaks |
| D6 | Backpack and Caderneta | **The Mochila is a new sheet and the hub. The Caderneta stays as it is and is the first item in the Mochila.** / merge both into one sheet / replace the Caderneta |
| D7 | Saves | **One new save, `braga-mochila-v1`, owned by `src/mochila-store.js`. It holds souvenirs, pets, places and sorte. Every other section is a read-only view.** / one save per part |
| D8 | Where new words live | **In `data/learn.json` `glossary`, with a `cat` field and new `bind` kinds. Keys stay `g:<id>` in `braga-learn-v1`.** / a new words file and a new save (a second phrase book) |
| D9 | How souvenirs are earned | **By doing: an in-season Look at a festival prop, a first martelinho, a mission pass. Many are views of other saves.** / coins and a shop |
| D10 | Famous places | **A postcard per landmark, given at 40 m. Gaps become `sights` (a point, a name, a source) with no model.** / wait for models |
| D11 | The Christmas tree | **Praça da República. natal.braga.pt says "a árvore de Natal está na Praça da República". The market, the Casa do Pai Natal, the carousel and the wheel are on the Avenida Central.** / the tree on the Avenida Central, as the request says (not what the 2026 programme says) |
| D12 | Which clock | **The look follows the scene clock (`life.live.now()`), so a calendar visit and `?now=` show a festival. Every save follows the wall clock (`new Date()`), as festas do.** / wall clock for both (a visit shows no dressing) |
| D13 | Dressing in map mode | **Walk mode first. Map mode in the last phase, by the street-furniture rule (near the camera focus).** / both from Phase 1 / walk only |
| D14 | "Marchas" | **Braga's programme has cortejos, not marchas (the brochures of 2019, 2023, 2024 and 2025 use only "cortejo"). v3 draws a rusga and a group of gigantones, cabeçudos and bombos, and uses the official words.** / a "marcha" as in Lisbon (not a Braga tradition by the sources read) |
| D15 | Semana Santa | **A silent procession that the player can watch. No action, no point, no sound within 40 m. Farricocos are plain figures. This relaxes v2 §3.10 from "cards only" to "cards and a silent tableau".** / cards only (v2 rule in full) / with march and choir audio |
| D16 | Sound | **Three procedural cues, no file: the martelinho squeak, a bombo beat near a rusga, a purr. No choir and no march: the sources read name no band or choir for the two processions, and say "As matracas dos farricocos vão silenciosas".** / a free-licensed recording with credit / no sound at all |
| D17 | Martelinho consent | **The player can tap only adults who carry a hammer. A passer-by taps the player at most once in 20 s. A Settings switch turns it off. Words: "tocar", "martelinho", "sorte"; never "bater", "hit", "бить".** / tap anyone / no incoming taps |
| D18 | What sorte means | **A game word. Cards say only what official text says. "Each tap is a wish of good fortune" comes from a local blog (status P) and stays out of the data until an official source or the reviewer confirms it.** / state it as fact |
| D19 | São João 2027 | **Wait for a dated calendar row; `check:play3` warns from 1 May 2027.** / a `computed` row for 23–24 June (the feast day is fixed, the programme days are not) |
| D20 | 3D assets | **All procedural, in the style of `src/models/kit.js`.** / generated models now (5 Tripo credits each; the credits are nearly spent) |
| D21 | Rollout gates | **Two gates. G-look (owner looks on a phone, budgets pass) can turn on `dress` alone: it has no text. G2 (pt-PT reviewer) turns on the parts with text.** / one gate for all |
| D22 | São João figure | **A small statue of São João Baptista inside the cascata prop (the contest rule names it). No costume for the walker.** / a hat or a manjerico for the avatar |
| D23 | Crowd dogs | **Unchanged.** / give them the new pet geometry (breeds for free, more triangles) |
| D24 | Play in a calendar visit | **Actions work, nothing is saved, one toast says so.** / no play in a visit |
| D25 | Pets and words during a quiet window | **Pets stay. Hearts and the purr are off inside 60 m of a religious landmark and inside 40 m of a procession. Look cards work everywhere.** / hide pets in quiet windows |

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
- **Then**: the learn card opens with "o cruzeiro", the gloss and Ouvir. `braga-learn-v1.items['g:cruzeiro']` exists. In the Mochila, Palavras shows "Cidade · 1/25".

### CUJ 5: Open the backpack

- **Given**: walk mode, some finds, one stamp, two pets met, three postcards.
- **When**: the player presses B, or taps "⋯" then "Mochila".
- **Then**: the `mochila` sheet opens at full height. Sections in order: Livros, Lembranças, Achados, Carimbos, Amigos, Postais, Palavras, Emblemas. Empty slots show a dashed outline. A tap on a slot shows its detail line under the grid. A tap on "a Caderneta" opens the Caderneta sheet (one sheet at a time).

### CUJ 6: A postcard

- **Given**: the walker has never been near the Sé.
- **When**: the walker comes within 40 m of the landmark centre.
- **Then**: the toast reads "Postal novo: Sé de Braga". `places['se-braga']` holds today. No burst (a religious landmark). The Postais section shows the photo in its slot.

### CUJ 7: Christmas in the square

- **Given**: scene clock 2026-12-10 18:30, walk mode at the Praça da República.
- **When**: the walker looks at the tree and presses L.
- **Then**: the tree stands by the Arcada with its lights on. The card reads "a árvore de Natal". On the wall clock inside the window, the Mochila gets the souvenir "Natal em Braga 2026: a árvore". The stalls of the Mercado de Natal stand on the Avenida Central, 250 m east.

### CUJ 8: São João night

- **Given**: wall clock 2027-06-23 23:00 (a dated `sao-joao` 2027 row exists), walk mode on the Avenida Central, `sorte` on.
- **When**: the walker enters the walk; a man with a hammer passes at 1 m; then the player faces a woman with a hammer at 2 m and presses H.
- **Then**: on entry the toast reads "É São João! Tens um martelinho." The man taps: a squeak, sparkles, "Recebeste um martelinho. Sorte +1". On H: a short hammer arc, a squeak, "Boa sorte! Sorte +1". The status chip reads "Sorte 2". At 3 the Mochila gets "o martelinho" with the year. A walker without a hammer never shows the action.

### CUJ 9: Turn the martelinhos off

- **Given**: the São João window.
- **When**: the player opens "⋯" and unchecks "Martelinhos".
- **Then**: no passer-by taps the player, no `sorte-tap` action shows, hammers stay visible in the crowd. `sorte.off` is true and holds across reloads.

### CUJ 10: The procession

- **Given**: scene clock 2026-04-03 21:45 (Good Friday), walk mode by the Sé.
- **When**: the walker comes within 40 m of the Enterro do Senhor.
- **Then**: figures in dark tunics walk slowly from the Sé, some with fire bowls. There is no sound. No `pet-stroke`, `sorte-tap` or `festa-*` action shows. Look gives "a procissão" with a sourced sentence. Nothing is added to the Mochila.

### CUJ 11: A visit in November

- **Given**: wall clock 2026-11-30, map mode, "In the city" › São João › "Go there".
- **When**: the visit walk starts (scene clock 2026-06-23 23:00).
- **Then**: the lights and the rusga show. The player has a hammer and can tap. The first tap shows once "Visita: o progresso não fica guardado". `braga-mochila-v1` does not change.

### CUJ 12: Flag off

- **Given**: `/play?hud=2&festas=1&learn=1`, no `play3`.
- **When**: the player walks for a minute.
- **Then**: no request for `pets.json`, `dressing.json` or `mochila.json`, no play3 chunk, no Mochila item, no new action, the same draw calls.

## Architecture

### Principle

Each part is a pure core with node tests, a store or a data file with one owner, and a lazy chunk that talks to the HUD shell. No part writes another part's save.

```text
 data                      pure core (node tests)        lazy chunk (browser)         HUD
 ────                      ─────────────────────        ────────────────────         ───
 dressing.json  ─────────▶ dressing-core.js   ────────▶ dressing.js, cortejo.js ──▶ (scene only)
 calendar.json  ─listAt──▶        ▲                      dressing-kit.js
 pets.json      ─────────▶ pets-core.js       ────────▶ pets.js ─────────────────▶ action pet-stroke (C), sheet pet-card
 learn.json     ─────────▶ learn-core.js (+extra) ────▶ learn.js (+providers) ───▶ action learn-look (L), sheet learn
 mochila.json   ─────────▶ mochila-core.js    ────────▶ mochila.js ──────────────▶ menu Mochila (B), sheet mochila
                                  ▲                      martelinho.js ──────────▶ action sorte-tap (H), status sorte
 braga-mochila-v1 ◀── mochila-store.js (the one owner) ◀── pets.js, martelinho.js, postais tick, dressing looks
 read-only views: braga-festas-v1 (festas-store), braga-learn-v1 (learn), missions, quests, game
```

### Flag and wiring (`src/main.js`)

- `PLAY3_PARTS = ['dress', 'mochila', 'words', 'pets', 'sorte']`. `play3` is a `Set`: empty when the city is not Braga or `play3=0`; all parts for `play3=1`; the listed parts for a comma list; else `CITY.play3_default` (an array, absent today).
- `play3.size > 0` and the query has `play3`: `HUD2` is true, `FESTAS` is true, and on `/play` `LEARN` is true (D1). The review gates of festas and learn still run (`learnAllowed`).
- `dress` needs no HUD. The other parts need `hud`.
- Chunks load on the first walk entry, after the festas line, each with its own `catch` that leaves the part off. `mochila.js` installs at boot under `hud` (as the Caderneta), so map mode has it.
- Frame loop, after `festas?.update(dt)`: `dressing?.update(dt); pets?.update(dt); martelinho?.update(dt); play3Walk?.update(dt);`.
- `debug.play3 = { dressing, pets, mochila, martelinho, get draw() }`. `draw` sums the `state.draw` of the parts.

### Clocks (D12)

- `lookNow = () => life?.live.now() ?? new Date()`: dressing, cortejos, fireworks, the hammers in the crowd.
- `wallNow = () => new Date()`: every write to `braga-mochila-v1`, with `lisbonDay(wallNow())` from `festas-core.js`.
- `earn = (calendarId) => windowsAt(...)` on the wall clock. In a visit (`look` window open, `earn` window closed) actions give feedback and write nothing (D24).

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
  "sorte":  { "off": false, "total": 12, "day": { "ymd": 20270623, "n": 9 }, "years": { "2027": 12 } },
  "seen":   { "sorte": true, "visit": true } }                           // one-time hints
```

- `readMochilaSave(raw) -> { save, bad }`, as `readFestasSave`: bad JSON or `v !== 1` gives an empty save and `bad`; the store copies `bad` once to `braga-mochila-v1-bad`. Fields are cleaned one by one; unknown ids stay (the data may change) and drop out of the model.
- `store.read()` parses storage on each call. `store.update(fn)` reads, calls `fn(save)`, writes, returns `fn`'s result. Blocked storage keeps one memory copy.
- Carinho total, friendship level and badges are never stored. `mochilaModel` derives them.
- Nothing leaves the device.

### HUD hooks

| Piece | Id | Text (pt / en / ru) | Key | Priority | Notes |
|---|---|---|---|---|---|
| Action | `pet-stroke` | Carinho / Pet / Гладить; `name` = the pet name (none while `mark`) | C | 15 | range 1.8 m; not while riding; not in a mission run |
| Action | `sorte-tap` | Sorte! / Luck! / Удачи! | H | 15 | range 2.2 m, target in a 60° cone; only in the window; not while riding |
| Action | `learn-look` (exists) | Ver / Look / Смотреть | L | 10 | new candidates through providers |
| Sheet | `pet-card` | title = the species word | — | — | peek, `focus: false`; closes at 12 m from the pet |
| Sheet | `mochila` | Mochila / Backpack / Рюкзак | — | — | full, `focus: true`; no `SHEET_MODES` entry, so it closes on a mode change |
| Menu item | `mochila` | Mochila | B | — | group `play`, order 5 (before the Caderneta), walk mode |
| Menu item | `sorte-off` | Martelinhos | — | — | group `settings`, `checked`, shown only in the window |
| Tools button | — | Mochila | — | — | map mode, `mountTool(btn, 'modes', { closes: true })` |
| Status | `sorte` | "Sorte 4" | — | — | `hud.status('sorte', …)` in the window; null outside |
| Toast | — | pet, postcard and sorte lines | — | 1 | the festas rule: never `say` while a sheet is open; the line goes to the card note or waits |

- With equal priority the nearer target wins (`pickAction`). Talk (40), pick (25) and ride (20) outrank both new actions, so missions and festas keep their button on touch.
- A key fires its own action even when another action is on top (`hud.js:578-580`), so C, H, L, G, E all work side by side on a keyboard.
- No new objective kind. Discovery uses one toast on walk entry in a window ("Braga é Natal: a árvore está na Praça da República.") and the empty slots of the Mochila.
- Review mark: one `.hud-foot` at the end of `pet-card` and `mochila` when a shown line has `reviewed: false` (hud-one D7). While `mark`, an action shows no `name`.

### Shell additions (generic, engine rule of hud-one-v1)

| Addition | Where | Why |
|---|---|---|
| `menu.add({ kbd })`: in the item's modes the key opens the item; the menu draws the letter on a fine pointer; the pair joins `kbdSeen` | `hud.js` | B for the Mochila; `keyClashes` covers it |
| `action.set({ icon })`: an SVG string from the caller; `ICONS[id]` stays the fallback | `hud.js` | no feature name in the shell for `pet-stroke`, `sorte-tap` |
| `walk.onTap(cb) -> off`: a look pointer that moved under 8 px and lasted under 350 ms calls `cb(clientX, clientY)`; the first `cb` that returns true wins | `walk.js` | tap a pet or a person directly |
| `walk.addBlocker({ x, z, r }) -> off`: a circle the walker cannot enter, next to the `crowdBody` test (`walk.js:375`) | `walk.js` | the tree, stalls and the wheel are solid |
| `createFigurePool().set(…, { scale, shirt } = {})` | `people.js` | gigantones (scale 2.1) and tunic colours |
| `people.near(x, z, rU, out) -> n`: walkers inside a radius as `[i, x, y, z, hx, hz, kind]` | `people.js` | hammer carriers and tap targets |

Keys table rows to add (hud-one "Keys"; fixture in `hud-core.test.mjs`): `KeyC` → `pet-stroke`; `KeyH` → `sorte-tap`; `KeyB` → menu `mochila`. No row takes V, M, Enter, Escape or a movement key.

### Part `dress`: `dressing-core.js`, `dressing.js`, `dressing-kit.js`, `cortejo.js`

Data `data/dressing.json`:

```jsonc
{ "v": 1,
  "sources": [ { "id": "natal-braga", "url": "https://natal.braga.pt/", "status": "V", "read_on": "2026-11-30" } ],
  "points":  [ { "id": "campo-da-vinha", "at": [41.0, -8.0], "osm": "way/…" } ],          // named places that are not landmarks
  "sets": [ {
    "id": "natal", "calendar_id": "braga-e-natal", "quiet": false,
    "sites": [ { "id": "natal/republica", "anchor": "praca-republica", "at": [41.0, -8.0], "heading_deg": 56,
                 "props": [ { "kind": "arvore-natal", "dx": 0, "dz": 0, "ry": 0, "solid_r": 3.5,
                              "word": "arvore-de-natal", "claim": true, "source": "natal-braga",
                              "when": null } ] } ],
    "cortejos": [ { "id": "rusga", "kind": "rusga", "route": [[41.0, -8.0], [41.0, -8.0]], "figures": 10, "speed_ms": 0.8,
                    "when": { "day": "peak", "from": "21:00", "to": "02:00" },
                    "claim": true, "source": "wiki-sao-joao", "route_basis": "look" } ],
    "sky": [ { "id": "fogo-picoto", "kind": "fireworks", "at": "monte-picoto", "year": 2026,
               "when": { "day": "2026-06-24", "from": "01:00", "to": "01:20" }, "source": "sj-n24" } ] } ] }
```

- A set is **on** when its `calendar_id` has a `current` entry in `listAt(entries, ymd)` on the look clock. No entry, no dressing: a year without a dated row shows nothing (D19).
- `when.day` is `all`, `peak` (inside the entry's `peak`), `start+N`, `end-N` (days from the entry's `start` or `end`), or a full date. A full date needs `year` and a `source`: it is a fact of one programme. `from` and `to` are Lisbon hours; `to` below `from` wraps past midnight.
- `claim: true` means the prop puts a named real thing at a real place. It needs a V source. `claim: false` (a garland, a pot at a door) needs none, but its set must have one V source for "the streets are decorated".
- `route_basis: "look"` marks a route that no source gives. The card of that cortejo never names streets.
- `word` is a glossary id of `data/learn.json`; the prop is then a Look candidate.

Pure core `src/dressing-core.js`:

```js
export const SITE_NEAR_M = 350, SITE_FAR_M = 450, QUIET_M = 40;
export function setsAt(doc, entries, ymd) -> [{ set, entry }]
export function whenOn(when, entry, stamp) -> boolean                    // stamp = stampAt(ymd, hour), calendar-core.js
export function sitesNear(on, posM, { max }) -> [site]                    // nearest first, hysteresis by the caller
export function cortejosAt(on, stamp) -> [{ set, cortejo }]
export function cortejoPose(cortejo, routeM, tSec, i) -> { x, z, yaw, on } // metres; a stream: in at the start, out at the end
export function dressingErrors(doc, ctx) -> string[]
```

`dressingErrors` rules: `v === 1`; ids unique; every `calendar_id` is in `ctx.calendarIds`; every `anchor` is a landmark or a `points` id; a site lies within 200 m of its anchor; every `claim` names a V source with `read_on <= today`; a full-date `when` has `year` and a source; a `quiet` set has no `sky`, no prop with `word` of category `festa` that gives a souvenir, and every cortejo has `sound: false`; a non-quiet set keeps every cortejo route and every prop with `claim` at least 60 m from each `religious` landmark and each festas `avoid` point, except props listed in `near_ok` with a source (the arraial at the Parque da Ponte); route length 60–400 m; `figures` ≤ 40; prop kinds are known to `dressing-kit.js` (`KINDS` exported as a plain list for node).

Browser part:

- `dressing-kit.js`: one builder per prop kind, `build(kit, prop, { lite })`, in metres with `Kit` (`src/models/kit.js`), as `wayside.js` does. Bulbs are small octahedra with `aEmit = 1`.
- `dressing.js`: `createDressing({ scene, project, heightAt, material, walk, calendar, lookNow, lite, learnProvider, debug }) -> { update(dt), state, candidates(pos), dispose() }`.
  - On a 1 s tick: `setsAt`, then `sitesNear` around the walker (`max` 1 on `lite`, 2 else). A new site builds one merged mesh (Kit `build()`), scaled by `S`, at `project(at)` and `heightAt`. A site leaves at `SITE_FAR_M`; its geometry is disposed.
  - Material: the landmarks' material, passed in as `wayside.js` gets it. Phase 1 checks that `aEmit` glows at night in that material. If it does not, the bulbs of a site go to one extra `MeshBasicMaterial` mesh (one more call per site; the budget has room for it).
  - `castShadow = false`; `receiveShadow = false`. Scene names: group `dressing`, meshes `dress-<site id>`, `dress-<site id>-lights`.
  - Solid props call `walk.addBlocker` when the site shows and remove it when it leaves.
  - `state.draw = { calls, tris }`, counted from the objects.
- `cortejo.js`: `createCortejo({ scene, lite, reducedMotion })`. One `createFigurePool({ cap })` (one call) and one **dynamic merged props mesh** (one call): each prop is a small template (20–80 triangles) that the CPU writes at its figure's hand or shoulder each frame. No instancing by kind, so the triangle count is exact. Figures take `y` from `heightAt` samples made when the route is built. Under reduced motion the group stands still at the route's middle.
- Sky: fireworks are one `Points` cloud (`createGameVfx({ scene: group, scale: M })`), bursts 120–200 m above the source point. None under reduced motion.
- Outside walk mode (until the map phase): the group is hidden and `draw` is zero.

### Part `mochila`: `mochila-core.js`, `mochila-store.js`, `mochila.js`

Data `data/mochila.json`: `{ v, review, sources, ui: { … Lines }, items: [ … ], badges: [ … ], sights: [ … ] }`. Lines are `{ pt, en, ru, reviewed }` (learn-v1 schema).

```js
// src/mochila-core.js (pure)
export const SAVE_KEY = 'braga-mochila-v1', VISIT_M = 40, DAY_SORTE_MAX = 15, LEVEL_DAYS = [1, 3, 7];
export function readMochilaSave(raw) -> { save, bad }
export function stroke(save, petId, ymd) -> { point, level, levelUp }          // point: first stroke of that pet today
export function levelOf(d) -> 0 | 1 | 2 | 3
export function sorteTap(save, ymd, year) -> { gained, day, total, milestone }  // milestone: 3 | 7 | 15 | null; capped per day
export function grant(save, itemId, ymd, year) -> boolean                       // true when new or a new year
export function visit(save, placeId, ymd) -> boolean
export function mochilaModel({ doc, save, caderneta, learn, pets, festasDoc, landmarks, ymd }) -> model
export function badgesFor(model) -> [{ id, have }]
export function mochilaErrors(doc, ctx) -> string[]
```

- `caderneta` is the output of `cadernetaModel` (`festas-core.js:305`), built with the Caderneta's own readers. `learn` is `learn.summary()` or null. So the Mochila parses no festas or learn save itself.
- `model = { books: [...], items: [{ id, have, n, years, from }], finds: [{ set, id, have }], stamps: [{ set, years, quiz }], friends: [{ id, d, level }], places: [{ id, have, kind }], words: { total, have, byCat } | null, badges: [...] }`.
- `mochila.js`: `installMochila({ hud, city, mountTool, docLoad, now, caderneta, learn, petsDoc, onEvent, openCaderneta, openPhraseBook }) -> { open(section?), model(), words(), dispose() }`. It builds the body on each `open`, as the Caderneta does.
- `words()` gives `[{ key, line }]` for the words that the Mochila knows and learn may not: species and breed words of met pets, words of souvenirs. `learn.js` pulls them through `feedWords` (hud-one D5); `main.js` passes `wordSources: [festas.words, mochila.words]`. A fed line whose `pt` equals a glossary line adds that `g:` key, so there is one card per word.
- DOM: `section.mo-sec[data-sec]` with an `h3`; `ul.mo-grid`; `button.mo-slot[data-id][aria-pressed]`, at least 64 × 64 px, with an inline SVG icon and a count; `div.mo-detail[role="status"]` under the grid: the pt word with its article, the gloss, one sentence, the source link, Ouvir, and one button when the item opens something. Columns: 4 on phone-p, 6 on phone-l and tablet, 8 on desktop.
- The postcard tick lives in `src/play3-walk.js` (small, lazy): every 0.5 s it tests the walker against the landmark centres and the `sights` points, calls `visit` through the store, and says the toast line.

### Part `words`: `learn-core.js`, `learn.js`, `data/learn.json`

- Glossary entries get `cat` (one of `rua`, `cidade`, `lojas`, `comida`, `animais`, `festa`, `natureza`, `transportes`, `casa`) and may use new `bind` keys: `wayside: ['cross' | 'shrine']`, `road: ['Rua', 'Avenida', …]` (the first word of the OSM street name), `monument: [ids]`, `area: ['waves' | 'net']`, `stop: true`, `vehicle: ['scooter']`, `pet: ['cat' | 'dog' | breed id]`, `decor: [prop kinds]`, `ambient: ['rain' | 'snow' | 'night' | 'fog']`, `menu: [poi kinds]`.
- `buildCandidates({ …, extra })`: `extra` is a list of `{ id, kind, x, z, rank }` from providers; an unknown glossary id is dropped. `rank` 0 is an object, 1 the ground under the walker (street type, paving), 2 the air (weather). `pickNearest` compares `rank` first, then distance, so a ground word shows only when no object is in the cone.
- `createLearn({ …, providers: [fn], wordSources: [fn] })`. A provider is `fn(pos) -> extra[]`. Providers and their owners: `dressing.candidates` (props with `word`), `pets.candidates` (pets, by species), and one in `main.js` for the static layers (wayside crosses, monuments, the road under the walker, bus stops, parked scooters, calçada areas, weather).
- `menu` words: a POI card shows the entry and, under it, the next unlearned word of that POI kind's menu list. One new food word per Look. So ten cafés teach ten words.
- `learn.summary() -> { total, have, due, byCat: { [cat]: { total, have } } }` and `learn.meet(id) -> boolean` (adds `g:<id>` with no card) join the `api`.
- The store, the Leitner boxes, the review screen and the save do not change.

### Part `pets`: `pets-core.js`, `pets.js`, `data/pets.json`

Data `data/pets.json`: `{ v, review, sources, ui: { liked: { m: Line, f: Line }, purr: {…}, shy: {…}, closer: Line, friends: Line }, breeds: [ { id, species: 'cat' | 'dog', label: Line, word: { m: 'gato', f: 'gata' } /* glossary ids */, shape: { h, len, leg, ears, tail, coat, snout } } ], residents: [ { id, name, sex: 'm' | 'f', breed, coat: { base, second, pattern }, collar, at: [lat, lon], home_m: 4, perch_m: 0, pose: 'sit' | 'lie' | 'loaf' | 'stand', shy: false } ] }`.

```js
// src/pets-core.js (pure)
export const STROKE_M = 1.8, NOTICE_M = 6, SHOW_M = 60, SHY_SPEED = 3, SHY_M = 5, PET_PERSON_M = 12, PET_FIND_M = 6;
export function petsErrors(doc, ctx) -> string[]
export function step(pet, walker, dt, rnd) -> pet        // rest → notice → calm → greet; shy → away → rest; friend → come
export function nearest(pets, walker) -> { pet, d } | null
export function shown(pets, walker, cap) -> pet[]       // within SHOW_M, nearest first
```

- `petsErrors`: ids unique; breed exists; at most 24 residents; each `at` at least 12 m from every `PEOPLE` `at`, 6 m from every festa find, 4 m from every other pet; `home_m` ≤ 6; a `word` is a glossary id.
- One `InstancedMesh`, one geometry: a **parametric quadruped** of 12 boxes (body, neck, head, snout, two ears, four legs, two tail parts), 144 triangles. Per instance: `iShape` (leg length, body length, ear drop, tail lift), `iAnim` (phase, pose blend, wag, walk), `iLook` (second colour and pattern id), `instanceColor` (base coat). The vertex shader scales each part by `aPart` and `iShape` and plays the pose; the fragment shader paints socks, bib, tuxedo, points, stripes and patches from `aPart`, the local position and the pattern id. One program, one draw call, no shadow.
- Capacity: 8 on `lite`, 16 else. Only residents within 60 m of the walker are written. State runs at 4 Hz on the CPU.
- Behaviour: `rest` (the authored pose); `notice` (turns to the walker inside 6 m); `calm` after the walker stands or walks slowly for 1 s (then the action shows: the pet chooses); `greet` for 2.5 s after a stroke; `away` for a shy pet when the walker runs at it; `come` for a friend of level 2 or more (walks up to 4 m toward the walker); level 3 dogs walk beside the walker for up to 40 m, then go home. A pet moves only on `walk.free` cells inside its home circle.
- A stroke calls `store.update((s) => stroke(s, id, ymd))`, opens `pet-card` on the first meeting, and shows the note or toast. Hearts are one burst of 12 points from the shared play3 `Points` cloud.
- Quiet (D25): `hearts` and `purr` are off inside 60 m of a `religious` landmark and inside `QUIET_M` of a cortejo of a quiet set.
- `walk.onTap`: the module projects its shown pets to the screen and takes the nearest inside 36 px. In range it strokes; from 1.8 m to 8 m it says "Chega mais perto".

### Part `sorte`: `martelinho.js` (rules in `mochila-core.js`)

- On when `sao-joao` is on (look clock) and `sorte.off` is false. Earning needs the wall-clock window (D24).
- Carriers: a walker `i` carries a hammer when `hash(i, nightSeed) < share`; `share` is 0.3 in the window and 0.6 inside the `peak`. Children and the elderly carry one too, but only adults (crowd kinds 0 and 3) can be tapped by the player.
- Hammers in the crowd: the carriers within 25 m, at most 12 on `lite` and 24 else, drawn by one dynamic merged mesh (40 triangles each), as the cortejo props.
- Give: target = the nearest adult carrier within 2.2 m and 60° of the facing; a 60 s rest per target; never the same target twice in a row. On H: a 0.4 s arc of one hammer mesh above the target's head, a squeak, sparkles, the toast, `sorteTap`.
- Get: a carrier that passes within 1.2 m while the walker stands or walks (not running, not riding, no sheet open, no mission run), at most once in 20 s.
- Never inside 60 m of a `religious` landmark or a festas `avoid` point, and never while a quiet set is on.
- Milestones of one Lisbon day: 3 gives the souvenir `martelinho` with the year; 7 gives `manjerico`; 15 gives the badge of that year. The day cap is 15.
- Look: no recoil, no "pow". The target hops once and sparkles rise. Words: D17.

### Budget of the chunks (gzip -9)

Main entry: +1 000 B per phase at most (hud-one G7). New lazy chunks: `dressing` + `dressing-kit` + `cortejo` ≤ 14 000 B; `pets` ≤ 7 000 B; `mochila` ≤ 6 000 B; `martelinho` ≤ 4 000 B; `play3-walk` ≤ 2 000 B. `dressing-core`, `pets-core`, `mochila-core` ride in those chunks, not in the main entry.

## Content

All pt text below is a draft, `reviewed: false`, pt-PT AO90. `ru` is drafted by the builder. Facts marked V were read on 2026-11-30 by the research pass for this spec; two pages were read a second time by the author (natal.braga.pt, semanasantabraga.com/programa/procissoes/). Phase 0 reads every URL again before a row enters a data file.

### Sources

| id | URL | Status | Backs |
|---|---|---|---|
| `natal-braga` (exists in festas) | https://natal.braga.pt/ | V | "De 1 de dezembro de 2026 a 10 de janeiro de 2027"; "O Mercado de Natal e a Casa do Pai Natal estão na Avenida Central de 1 de dezembro a 6 de janeiro"; "com o carrossel e a roda gigante; a árvore de Natal está na Praça da República e a pista de gelo no Campo da Vinha"; Parada de Natal, centro histórico |
| `sj-luz` | https://saojoaobraga.pt/event/faca-se-luz-2026/ | V | "o acender das luzes das ornamentações que dão cor às ruas da cidade"; 17 June 2026, 22h00, Avenida Central |
| `sj-n24` | https://saojoaobraga.pt/2026/06/24/milhares-viveram-a-maior-noite-do-ano-sao-joao-de-braga-fez-se-entre-tradicao-musica-e-alhos-porros/ | V | "Por entre martelos, manjericos e alhos-porros, os bracarenses e visitantes percorreram as ruas da cidade"; "os Grupos de Bombos, Grupos de Zés P'reiras, Gaiteiros, Gigantones, Cabeçudos e Grupos Folclóricos deram vida às ruas e praças de Braga"; fireworks from the Picoto at 01h00 |
| `sj-brochuras` | https://saojoaobraga.pt/wp-content/uploads/2026/07/Brochura_Sao_Joao_Braga_2025.pdf (and 2019, 2023, 2024) | V | the cortejo names (Histórico, Gigantones e Cabeçudos, Etnográfico, Abertura, Rusgas, Sanjoanino); "noitada de São João onde as marteladas e os alhos porros não faltam" (2019); the cascata: "A figura de São João Baptista, a água e as tradições de São João são indispensáveis" (2024); "01H00 — MONTE PICOTO FOGO DA PONTE" (2025) |
| `sj-farturas` | https://saojoaobraga.pt/2026/06/22/churraria-yolanda-e-a-fartura-das-festas-de-sao-joao-de-braga-2026/ | V | "doze roulotes de farturas" |
| `wiki-sao-joao` (exists) | pt.wikipedia, Festa de São João em Braga | V (the page has a "no sources" tag) | "A cidade é extensamente decorada, desde as mais importantes ruas do centro histórico, passando pela … Avenida da Liberdade, e culminando no parque da Ponte"; concertina and cavaquinhos |
| `wiki-cascata` | https://pt.wikipedia.org/wiki/Cascata_de_São_João | V | "um tipo de altar ou retábulo, de origem popular, dedicado a São João Batista" |
| `ss-procissoes` | https://semanasantabraga.com/programa/procissoes/ | V | farricocos "com grosseiras vestes de penitência, descalços e encapuçados", "uns empunhando matracas e outros alçando fogaréus"; Ecce Homo "Quinta-feira Santa, 21h30, sai da igreja da Misericórdia"; Enterro "Sexta-feira Santa, 21h30, sai da Sé catedral"; "As matracas dos farricocos vão silenciosas" |
| `wiki-semana-santa` | https://pt.wikipedia.org/wiki/Semana_Santa_de_Braga | V | "artisticamente decorada por arcos de rua, pendões, painéis e outdoors"; who walks in the Enterro |
| `visitbraga-monumentos` | https://visitbraga.travel/highlights/monumentos/ | V | the official list of monuments (gap table) |
| `webraga-martelinhos` | https://webraga.pt/blog/o-sao-joao-as-suas-origens-pagas-e-os-martelinhos/ | **P** | "cada martelada deve ser levada a bem, e vista como um desejo de boa fortuna" — a local blog; stays out of the data (D18) |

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

The card title is the glossary word; the breed label is a second line. A breed with no glossary word of its own teaches "o cão" or "a cadela".

Coat words (they teach colours; the pattern id is in brackets): preto (plain), branco (plain), cinzento (plain), laranja (plain), castanho (plain), tigrado (stripes), malhado (patches), preto e branco (tuxedo), tricolor (calico; the pet is "a gata"), siamês (points), fulvo (plain, pale), meias brancas (socks).

Residents (20). Exact `at` values are picked in Phase 6 from footway centrelines by the `petsErrors` rules, and a check-hud run proves each point `walk.free`. Every dog wears a collar, so no dog reads as a stray.

| id | Name | Sex | Breed | Coat | Zone (anchor) | Pose | Shy |
|---|---|---|---|---|---|---|---|
| `tareco` | Tareco | m | gato | tigrado | Arco da Porta Nova, within 40 m of the walk start | loaf on a step | no |
| `mimi` | Mimi | f | gato | tricolor | Rua Dom Diogo de Sousa | sit on a sill, 1.1 m | yes |
| `farrusco` | Farrusco | m | gato | preto | Rua do Souto, west | sit | no |
| `nata` | Nata | f | gato | branco | Rua do Souto, east | sit on a bench | yes |
| `riscas` | Riscas | m | gato | cinzento tigrado | by the Sé, north side | lie on a step | no |
| `pantufa` | Pantufa | f | gato | preto e branco | Jardim de Santa Bárbara | lie | no |
| `bolacha` | Bolacha | m | gato | laranja | Praça da República, by the Arcada | sit | no |
| `lua` | Lua | f | gato | siamês | Avenida Central, the garden | sit on a bench | yes |
| `tigre` | Tigre | m | gato | laranja tigrado | Parque da Ponte | sit | no |
| `mel` | Mel | f | gato | laranja e branco | Bom Jesus, the stairs | sit on a step | yes |
| `piloto` | Piloto | m | podengo | fulvo e branco | Rua do Souto, by a café terrace | sit | no |
| `bolinha` | Bolinha | f | rafeiro | castanho, meias brancas | by the Arco da Porta Nova | lie | no |
| `fiel` | Fiel | m | castro-laboreiro | tigrado escuro | by the Sé, west front | lie | no |
| `estrela` | Estrela | f | serra-da-estrela | fulvo | Jardim de Santa Bárbara | sit | no |
| `pipoca` | Pipoca | f | cao-de-agua | preto | Avenida Central | stand | no |
| `bobi` | Bobi | m | rafeiro-alentejo | branco malhado | Praça da República | lie | no |
| `faisca` | Faísca | m | perdigueiro | amarelo | Parque da Ponte | stand | no |
| `salsicha` | Salsicha | f | teckel | castanho | by the Theatro Circo | sit | no |
| `max` | Max | m | labrador | preto | Bom Jesus, the top terrace | sit | no |
| `trovao` | Trovão | m | barbado | cinzento | Sameiro | lie | no |

Pet lines (`data/pets.json` `ui`; `{o}` is the article by sex, "O" or "A"): liked "{o} {name} gostou. Carinho +1" / "{name} liked that. Carinho +1"; purr (cat) "{o} {name} ronrona." / "{name} purrs."; wag (dog) "{o} {name} abana a cauda." / "{name} wags its tail."; shy "{o} {name} assustou-se. Chega devagar." / "{name} got a fright. Come slowly."; closer "Chega mais perto." / "Come closer."; level "Amizade: nível {n}" / "Friendship: level {n}"; days "Dias juntos: {n}" / "Days together: {n}". A breed card may carry one fact sentence only with a V source (for example the standard on cpc.pt); the draft has none.

### Words by category

New glossary entries: 126. With the 22 of learn-v1 the total is 148. The table gives the pt word with its article, the en gloss and the bind. Words that festas already teach (`o martelinho`, `o alho-porro`, `a concertina`, `a rusga`, `o farnel`, `o bolo-rei`, `as luzes`, `o museu`, `a fonte`, `as termas`, `o elevador`) keep one card through `feedWords`.

| Category | Words (pt — en · bind) |
|---|---|
| `rua` (16) | a rua — street · road `Rua`; a avenida — avenue · road `Avenida`; a praça — square · road `Praça`; o largo — small square · road `Largo`; a travessa — lane · road `Travessa`; o campo — field, an old open square · road `Campo`; o rossio — common, old square · road `Rossio`; a calçada — stone paving · area `waves`, `net`; o passeio — pavement · sidewalk lane; a passadeira — zebra crossing · road marks (cut if no data); o pilarete — bollard · furniture `bollard`; a paragem — bus stop · stop; a ponte — bridge · structures; o túnel — tunnel · tunnel cuttings; a passagem — passage · `passages.json`; a escadaria — stairway · landmark `bom-jesus` |
| `cidade` (23) | a igreja — church · `santa-cruz`, `populo`, `congregados`, `sao-marcos`, monument `sao-vicente`; a capela — chapel · `coimbras`, `sao-frutuoso`; o santuário — sanctuary · `bom-jesus`, `sameiro`; o mosteiro — monastery · `tibaes`; o jardim — garden · `santa-barbara`; a arcada — arcade · `praca-republica`; a torre — tower · `torre-menagem`; o teatro — theatre · `theatro-circo`; o palácio — palace · `palacio-raio`, `biscainhos`; o estádio — stadium · `estadio-braga`, `estadio-1-maio`; a universidade — university · `uminho-gualtar`, `ucp-braga`; a escola — school · `dmaria-ii`, `leonardo-da-vinci`; o parque — park · `parque-ponte`; o chafariz — ornamental fountain · monument `fonte-pelicano`; o cruzeiro — wayside cross · wayside `cross`; as alminhas — wayside shrine · wayside `shrine`; a muralha — city wall · `walls.json`; o azulejo — painted tile · `palacio-raio`; o granito — granite · `se-braga` (rank 1); o sino — bell · `congregados`; o claustro — cloister · `tibaes`; o miradouro — viewpoint · `sameiro`, `bom-jesus` (rank 1); o monumento — monument · any landmark with no nearer word (rank 1) |
| `lojas` (6) | o bar — bar · poi `bar`; o pub — pub · poi `pub`; o snack-bar — snack bar · poi `fast_food`; a loja de lembranças — souvenir shop · poi `gift`; a galeria — gallery · poi `gallery`; a garrafeira — wine shop · poi `wine` |
| `comida` (24) | menu `cafe`: o galão, a meia de leite — milky coffee, o pingo — espresso with a drop of milk, a torrada — toast, o pastel de nata — custard tart, o sumo de laranja — orange juice, a água — water; menu `pastry`: o pastel — pastry, o bolo — cake, o pão de ló — sponge cake; menu `bakery`: o pão — bread, a broa — maize bread; menu `restaurant`: a sopa — soup, o prato do dia — dish of the day, o bacalhau — salt cod, o arroz — rice, a sobremesa — dessert, o vinho verde — vinho verde; menu `ice_cream`: o gelado — ice cream; menu `supermarket`: a fruta — fruit, o queijo — cheese, o leite — milk; decor: a fartura — fried dough (São João stall), o bolo-rei (festas word) |
| `animais` (22) | o gato, a gata, o gatinho — kitten, o cão — dog, a cadela — female dog, o cachorro — puppy, o rafeiro — mixed-breed dog, o podengo, o cão de água, o perdigueiro, a trela — lead · the crowd's leashed dogs, a coleira — collar, a cauda — tail, a pata — paw, o pelo — fur, preto, branco, cinzento, tigrado — tabby, malhado — patched, tricolor — calico, o pombo — pigeon · birds |
| `festa` (25) | Natal: a árvore de Natal — Christmas tree, o mercado de Natal — Christmas market, a casa do Pai Natal — Santa's house, o carrossel — carousel, a roda gigante — big wheel, a pista de gelo — ice rink, a estrela — star, a banca — stall; São João: as ornamentações — festive lights, o manjerico — basil pot, a cascata — São João cascade (a small altar scene), o gigantone — giant figure, o cabeçudo — big-head figure, o bombo — bass drum, o cavaquinho — small guitar, a gaita de foles — bagpipe, o cortejo — parade, o fogo de artifício — fireworks, a roulote — food van, a sorte — luck; Semana Santa: a procissão — procession, o farricoco — penitent (Braga), o fogaréu — fire bowl, a matraca — wooden rattle, o pendão — banner |
| `natureza` (6) | o rio — river · water rings; a chuva — rain; a neve — snow; o nevoeiro — fog; a noite — night; a folha — leaf · autumn (all `ambient`, rank 2) |
| `transportes` (3) | a trotinete — scooter · parked mission scooters; o autocarro — bus · bus stop within 6 m (rank 1); o táxi — taxi · the person `taxista` |
| `casa` (1) | o prédio — building · the nearest house wall when nothing else is in the cone (rank 1) |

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
| Palavras / Words | 9 category rings with have/total; button "Guia de conversação" | `learn.summary()` | no |
| Emblemas / Badges | 10 (table below) | derived by `badgesFor` | no |

Souvenirs:

| Item id | pt / en | How the player gets it | Stored |
|---|---|---|---|
| `pastel` | o pastel / pastry | mission `pasteis` has a best score | no (missions save) |
| `galao` | o galão / milky coffee | learn errand `galao` passed once | no (`learn.summary()`) |
| `guitarra` | a guitarra / guitar | mission `guitarra` has a best score | no |
| `chave` | a chave / key | mission `chave` has a best score | no |
| `azulejo` | o azulejo / tile | one azulejo shard found | no (game save) |
| `martelinho` | o martelinho / little hammer | sorte 3 in one day of the São João window | stored, with years |
| `manjerico` | o manjerico / basil pot | sorte 7 in one day, or an in-season Look at the manjerico stall | stored, with years |
| `fartura` | a fartura / fried dough | in-season Look at the farturas van | stored |
| `natal-arvore` | a árvore de Natal / Christmas tree | in-season Look at the tree | stored, with years |
| `natal-mercado` | o mercado de Natal / Christmas market | in-season Look at a market stall | stored, with years |
| `natal-gelo` | a pista de gelo / ice rink | in-season Look at the rink | stored, with years |
| `bolo-rei` | o bolo-rei / king cake | the festas word daily `word-bolo-rei` is done | no (festas save) |

"In-season" is the wall-clock window (D12). Semana Santa gives no item.

Badges (derived): `amigo-dos-bichos` (5 pets met); `melhor-amigo` (one pet at level 3); `passeante` (10 postcards); `conhece-braga` (every landmark postcard); `palavras-25`; `palavras-100`; `natal-<year>` (the three Natal items of one year); `sao-joao-<year>` (sorte 15 in one day); `caderneta-cheia` (every festive set has its quiz stamp); `todas-as-missoes` (every mission has a best score).

### Famous places

Present as landmarks (30, `data/landmarks.json`): Bom Jesus, Sameiro, Sé, Arco da Porta Nova, Jardim de Santa Bárbara, Praça da República (with the Arcada and the Lapa front), Theatro Circo, Palácio do Raio, Torre de Menagem, Santa Cruz, Estádio Municipal, Termas Romanas, Fonte do Ídolo, Tibães, Biscainhos, Avenida Central, Pópulo, UCP, Estádio 1.º de Maio, Parque da Ponte, Forum Braga, UMinho Gualtar, Liceu D. Maria II, São Frutuoso, Museu D. Diogo de Sousa, Capela dos Coimbras, Congregados, Museu Nogueira da Silva, São Marcos, Colégio Leonardo da Vinci. Each gets a postcard.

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

Positions are given as an anchor and a place rule. Phase 0 picks each `at` from OSM (a square's polygon in `data/streetscape.json` `areas`, a road centreline in `data/roads.json`) and `dressingErrors` checks it.

**Set `natal`** (`calendar_id: braga-e-natal`; 2026 row: 1 December 2026–10 January 2027, verified; source `natal-braga`):

| Site | Anchor | Props | Claim, source |
|---|---|---|---|
| `natal/republica` | `praca-republica`, the middle of the square, clear of the fountain | `arvore-natal` (a cone of five tiers, bulbs, a star; model height 18 m, a model size), four light strings to the lamp posts | claim, V |
| `natal/avenida` | `avenida-central`, the garden axis | 10 `banca` stalls (wood huts) in two rows, `casa-pai-natal`, `carrossel`, `roda-gigante` (stands still on `lite`, turns on desktop as one more mesh) | claim, V |
| `natal/vinha` | point `campo-da-vinha` | `pista-gelo` (a white slab, a rail, a hut) | claim, V |
| `natal/municipal` | point `praca-municipal` | `bolo-rei-gigante`, `when: 2026-12-12`, 17:00–20:00 | claim, V (festas `natal-braga`, 2026 only) |
| `natal/souto` | Rua do Souto, the walk district | `grinalda` light strings across the street, every 15 m | no claim; the owner confirms by eye that the street is lit (else the site is cut) |

Lights are on from 17:30 on the first day (the programme hour) and from sunset on the other days (`time` state night or sunset). Props with `when` to 6 January: the market and the Casa do Pai Natal.

**Set `sao-joao`** (`calendar_id: sao-joao`; 2026 row: 17–24 June, press; peak 23 June 12:00–24 June 08:00; 2027 row: no dates yet):

| Site or cortejo | Anchor | Props or figures | Claim, source |
|---|---|---|---|
| `sao-joao/avenida` | `avenida-central` | 8 `arco-luz` (light arches over the walk), 4 `banca` with `manjerico` pots and `martelinho` bins, 2 `roulote-farturas` | lights V (`sj-luz`: lit on the first day at 22:00); the arch shape is the artist's; manjericos and martelos V (`sj-n24`); farturas V |
| `sao-joao/republica` | `praca-republica` | a standing group: 4 `gigantone`, 4 `cabecudo` | claim, V (`sj-n24`: the Rodopiada at the Praça da República) |
| `sao-joao/ponte` | `parque-ponte` | `arco-luz` ×4, stalls, one `cascata` (rocks, running water, a small São João Baptista, a lamb, a mill) | decoration V (`wiki-sao-joao`); cascata V (`sj-brochuras`, `wiki-cascata`); `near_ok` for the park; the cascata gives a Look card and no item |
| `sao-joao/souto` | Rua do Souto | `arco-luz` every 20 m, `manjerico` pots at doors | no claim; the set has V for "as mais importantes ruas do centro histórico" |
| cortejo `rusga` | a 200 m loop on the Avenida Central | 10 figures: 2 concertinas, 2 cavaquinhos, 2 bombos, 4 dancers; `when`: peak, 21:00–02:00 | the rusgas, concertina and cavaquinhos V (`wiki-sao-joao`); `route_basis: look` |
| cortejo `bombos` | Praça da República to Rua do Souto, 250 m | 4 gigantones (scale 2.1), 4 cabeçudos, 4 Zés P'reiras with bombos, 1 gaiteiro; `when`: all days, 17:00–20:00 | groups V (`sj-n24`); hours and route `look` |
| sky `fogo-picoto` | point `monte-picoto` | fireworks, 24 June 01:00–01:20 | V for 2025 and 2026 (`sj-brochuras`, `sj-n24`); `year` bound |
| sky `fogo-encerramento` | `avenida-central` | fireworks, 24 June 23:30–23:45 | V for 2026 (`data/calendar.json` source note); `year` bound |

Reading cards stay the way to meet the Rei David, the Carro das Ervas and the Auto do Carro dos Pastores (v2).

**Set `semana-santa`** (`calendar_id: semana-santa`, `quiet: true`; rows 2026 verified, 2027 and 2028 computed):

| Site or cortejo | Anchor | Props or figures | Claim, source |
|---|---|---|---|
| `semana-santa/centro` | Rua do Souto and the Sé front | `pendao` banners on poles and 3 plain `arco-rua`; dark cloth, no lights | V (`wiki-semana-santa`: "arcos de rua, pendões, painéis"); the colour is not sourced, the reviewer confirms it |
| cortejo `ecce-homo` | from point `misericordia`, the first 200 m of its street | 8 farricocos in front (black tunic, hood, rope belt, bare feet; 4 `matraca`, 4 `fogareu`), then 14 figures with `lanterna`; `when`: `end-3`, 21:30–23:30 | V (`ss-procissoes`); the end hour and the route are `look` |
| cortejo `enterro` | from `se-braga`, the first 200 m | 6 farricocos (rattles held still), 16 figures in dark capes, 2 `pendao`, one `esquife` (a draped bier with four lanterns; no figure on it); `when`: `end-2`, 21:30–23:30 | V (`ss-procissoes`, `wiki-semana-santa`) |

Rules for this set: `sound: false`; no burst; no item; no badge; figures have the crowd's plain build, no face, no joke; the `esquife` shows cloth and lanterns only. For 2027 and 2028 the hours repeat the 2026 programme; the data marks them `hours_basis: "2026 programme"` and `check:play3` warns until a programme of that year is read.

### Assets that a generated model would improve later

All are optional. Tripo text-to-3D costs 5 Higgsfield credits per model. A generated model must pass `check:models` (4 000–40 000 triangles) and replaces one procedural builder with no other change.

| Asset | Credits | Why |
|---|---|---|
| The Christmas tree | 5 | the hero of December |
| A gigantone pair (man, woman) | 10 | faces and costumes are the point of a gigantone |
| A cabeçudo | 5 | the same |
| The carousel | 5 | curved roofs and horses are costly in code |
| The big wheel | 5 | — |
| The cascata | 5 | a small scene with many parts |
| A cat and a dog in a sit pose | 10 | only as close-up portraits; they are not rigged, so the walking pets stay procedural |

Total 45 credits. Order: tree, gigantones, carousel. The martelinho, manjerico, stalls, arches, banners and instruments stay procedural.

### `ui.js` rows (ru key → pt-PT, en)

Rows that exist are reused (`Находки`, `Слова`, `Смотреть`). New rows: Рюкзак → Mochila, Backpack; Гладить → Carinho, Pet; Удачи! → Sorte!, Luck!; Молоточки → Martelinhos, Little hammers; Книги → Livros, Books; Сувениры → Lembranças, Souvenirs; Штампы → Carimbos, Stamps; Друзья → Amigos, Friends; Открытки → Postais, Postcards; Значки → Emblemas, Badges; Открыть → Abrir, Open; Новая открытка: {name} → Postal novo: {name}, New postcard: {name}; Удача {n} → Sorte {n}, Luck {n}; Удача +1 → Sorte +1, Luck +1; Сегодня Сан-Жуан! У тебя есть молоточек. → É São João! Tens um martelinho., It is São João! You have a little hammer.; Тебе пожелали удачи молоточком. → Recebeste um martelinho., Someone wished you luck with a hammer.; Визит: прогресс не сохраняется → Visita: o progresso não fica guardado, Visit: progress is not saved; Браге — Рождество: ёлка на Праса-да-Република. → Braga é Natal: a árvore está na Praça da República., Braga é Natal: the tree is in the Praça da República. Every action label is 8 characters or fewer in each language.

## Budgets

Today (`claude-progress.md`, 2026-11-30): 282 desktop and 167 phone with no flag; 285 and 170 with every flag and 3 social bots. Triangles with festas: 3.03 M of 3.36 M (desktop), 1.47 M of 1.59 M (phone).

Each part counts its own calls and triangles from its scene objects (`state.draw`, the festas method), so the caps are exact and free of probe noise.

| Part | Calls, phone (`lite`) | Calls, desktop | Triangles, phone | Triangles, desktop | How |
|---|---|---|---|---|---|
| `pets` | 1 | 1 | 1 200 | 2 400 | one instanced mesh, 144 triangles each, 8 or 16 shown |
| `dress` sites | 2 | 4 | 12 000 | 60 000 | 1 site (phone) or 2; one merged mesh per site, plus a lights mesh if `aEmit` cannot glow |
| `dress` cortejo | 2 | 2 | 8 000 | 22 000 | one figure pool (504 triangles each: 12 or 36 figures) and one merged props mesh |
| `sorte` | 2 | 2 | 600 | 1 100 | crowd hammers (one merged mesh) and the tap arc |
| shared burst (hearts, sparkles, fireworks) | 1 | 1 | 0 | 0 | one `Points` cloud, visible only while a burst lives |
| `words`, `mochila`, postcards | 0 | 0 | 0 | 0 | DOM |
| **Total cap** | **8** | **10** | **21 800** | **85 500** | |

Worst case with every flag: 170 + 8 = 178 of 191 on the phone, 285 + 10 = 295 of 329 on desktop. The phone triangle room is about 120 000; the cap uses 18 %.

Rules:

- Nothing in play3 casts or receives a shadow.
- Only one cortejo draws at a time (the nearest whose `when` holds). A cortejo beyond 150 m does not draw.
- Pets, sites and hammers are written only near the walker (60 m, 350 m, 25 m).
- Outside walk mode every part reports `draw = { calls: 0, tris: 0 }` (until the map phase).

Gates:

1. **Exact.** In each gate state the check reads `__braga.play3.draw` and each part's `state.draw` and asserts the row of the table.
2. **Absolute at the walk start.** `check-walk --budget only --query 'play3=1&unreviewed=1' --date <d>` passes the unchanged limits of `perf/budgets.json` at five dates: `2026-05-13T12:00+01:00` (no festival; pets), `2026-12-10T18:30+00:00` (Natal), `2026-06-20T18:00+01:00` (São João day, bombos), `2026-06-23T23:00+01:00` (São João peak, the big crowd), `2026-04-03T21:45+01:00` (Enterro). `--date` is a new option that replaces `probe.date`; `--record` refuses it.
3. **Other places, report only.** Phase 0 records the baseline with no play3 at the Praça da República, the Avenida Central and the Sé on the same dates. With play3 the count there may not pass `max(limit, baseline + cap)`.

Phase 0 runs gate 2 with no play3 first. If the São João peak crowd alone is over a limit, that is a finding for the calendar feature; play3 then gates that date by rule 3.

## Risks & Mitigations

| # | Risk | Mitigation |
|---|---|---|
| R1 | A tradition is shown wrong (the request and the programme differ: the tree, the marchas, the choirs). | The spec follows the read source and records each difference (D11, D14, D16). Every claim prop needs a V source (`dressingErrors`). The owner lives near Braga and looks at G-look. |
| R2 | The Semana Santa tableau reads as a game. | A quiet set: no action, sound, burst, item or badge; plain figures; the bier is abstract; the pt-PT reviewer and the owner see it before any default. Rollback: `quiet` sets keep sites and drop cortejos by one data edit. |
| R3 | The martelinho reads as hitting. | Words and look rules (D17); only willing adults; a switch; no recoil animation; the reviewer checks the three languages. |
| R4 | A window with no dated calendar row shows nothing (São João 2027, Natal 2027). | `check:play3` warns 60 days before the usual month and fails `--strict`; the Mochila shows last year's items; D19 gives the option. |
| R5 | The budget probe does not see a festival (it is pinned to 13 May). | `--date` and five probe dates; exact counts per part. |
| R6 | A site build stalls a frame (Kit merge of 12 000 triangles). | Build the nearest site while the walk loads; build others in an idle callback; `lite` props have fewer bulbs. Measure in Phase 1 (`performance.now()` around `build()`, limit 50 ms on the phone profile). |
| R7 | Pets or props sit inside a wall or on a road. | Authored points come from footway and square data; check-hud asserts `walk.free` for every pet and every solid prop; a fix is a data-only commit. |
| R8 | Too many actions on one touch button. | Priorities keep missions and festas on top; pets keep 12 m from mission people and 6 m from finds; the direct tap reaches a pet when another action holds the button. |
| R9 | 126 new unreviewed pt entries delay G2. | `dress` ships at G-look with no text. The other parts stay in preview until the reviewer signs `learn.json`, `pets.json`, `mochila.json`. `check:pt` covers all three. |
| R10 | `people.js` and `walk.js` are shared with social and the crowd (impact radius: `main.js`, `social-avatars.js`, `streetscape.js`, `social.js`, `life.js`, `roads.js`). | The changes are additive (new optional arguments, new methods). Phases that touch them run `check-social` and the full `check-walk`. |
| R11 | The forks get code for parts with no data. | Every part mounts only for Braga and only when its data file loads; `sync-engine.sh` does not copy `data/`. |
| R12 | A subagent's source reading was wrong. | Phase 0 reads every URL again and stores `read_on`; a row that fails moves to U and its prop leaves the data. |

Rollback: each part has its name in the flag list, so `?play3=` or `play3_default` can drop one part. Each phase is one commit. No phase changes a shipped save.

## Alternatives

| Alternative | Why not |
|---|---|
| Put pets, sorte and souvenirs into `braga-festas-v1` | festas-store would own things that are not festas, and a festas schema change would touch a shipped save. One new save keeps `v: 1` of festas. |
| A second phrase book for the new words | Two word lists were finding F7 of the HUD audit. One glossary, one store. |
| Mochila replaces the Caderneta | The Caderneta is shipped, tested and holds the quiz. A hub that opens it costs one row. |
| Make the crowd's dogs the pets | They walk at 1.4 m/s with an owner; a stroke would need the pair to stop, inside the lane simulation of `people.js`. Phones draw no crowd dogs at all (`ND = lite ? 0`). |
| One instanced mesh per species or per prop kind | More draw calls. A parametric shape (pets) and a CPU-merged mesh (props) cost one call each. |
| Collapse unused prop kinds in the vertex shader of one instanced mesh | The renderer still counts every triangle of every kind per instance. A merged dynamic mesh counts only what shows. |
| Dressing by the wall clock only | "Go there" from the calendar would show a plain street on a festival night. The look follows the scene clock; the saves do not. |
| Generated GLB models now | 5 credits each and the credits are nearly spent; a GLB per prop also adds a draw call and a download. |
| A "marcha" with arches and costumes, as in Lisbon | Not in any Braga programme read. Braga has cortejos, rusgas, gigantones and bombos. |
| Recorded choir or march for the processions | The sources name none, and the rattles go silent. A wrong sound is worse than silence. |
| A new objective chip for the festival | `tc` already holds mission, daily and set, with a "+n" mark. One toast and the Mochila slots guide the player. |
| A real raycast for taps | Projecting at most 16 pet centres and a few people to the screen is cheaper and needs no scene traversal. |

## Detailed Implementation

Feature id: the next free id at Phase 0 (expected `braga-067`). Branch `feat/play3`. One phase is one agent and one commit. `npm test` and `npm run verify` pass after each phase.

Dependencies: festas (`braga-065`) and One HUD (`braga-066`, phases 3–8: menu groups, `feedWords`, the "+n" mark) are `in-progress` today. Phases 2–11 need both `passing`. Phases 0 and 1 use neither a menu group nor a word feed; the owner may run them first to catch the Natal window (Open question 1). AGENTS.md says one feature at a time, so that choice is the owner's.

### Phase gates (every phase)

1. `npm test`, `npm run verify`.
2. `node scripts/check-play3.mjs --strict` (from Phase 0).
3. `node scripts/check-hud.mjs` gate mode with the default states at four sizes and three languages, plus the phase's own states.
4. Budgets: gate 1 of Budgets for the phase's parts; gate 2 at the dates the phase can change; the bundle command of hud-one G7.
5. Evidence in `docs/evidence/play-mobile-v3/phase-<n>.json` and screenshots that the agent has read.

### Phases

| # | Name | Depends on | Parts |
|---|---|---|---|
| 0 | Gate, facts, baseline | — | none (no app change) |
| 1 | Dressing engine and Natal | 0 | `dress` |
| 2 | Mochila core, store, data | 0, 065, 066 | `mochila` (no UI) |
| 3 | Mochila sheet | 2 | `mochila` |
| 4 | Postcards and sights | 3 | `mochila` |
| 5 | Words everywhere | 3 | `words` |
| 6 | Pets in the scene | 0 | `pets` (no play) |
| 7 | Pet play | 3, 5, 6 | `pets` |
| 8 | São João dressing and cortejos | 1 | `dress` |
| 9 | Martelinho and sorte | 3, 8 | `sorte` |
| 10 | Semana Santa | 8 | `dress` |
| 11 | Souvenirs, map mode, final gate | all | all |

**Phase 0 — gate, facts, baseline.** Files: `scripts/check-walk.mjs`, `scripts/frame-budget.mjs` (`--date`); `scripts/check-play3.mjs` (new; reads the data files that exist, passes when none does); `package.json` (`check:play3`); `scripts/verify.mjs` (step `play3`, `needs` any of the three data files); `feature_list.json`; `docs/evidence/play-mobile-v3/sources.md` (each URL of Sources read again, with the quote and `read_on`), `baseline.json` (five dates at the walk start, three other places, with no play3). Tests: `--date` rejects `--record`; the default run is unchanged. Gate: the five baseline runs are recorded; a date that fails with no play3 is written down as a finding and gated by Budgets rule 3.

**Phase 1 — dressing engine and Natal.** Files: `src/dressing-core.js`, `src/dressing-kit.js` (props `arvore-natal`, `grinalda`, `banca`, `casa-pai-natal`, `carrossel`, `roda-gigante`, `pista-gelo`, `bolo-rei-gigante`), `src/dressing.js`, `data/dressing.json` (set `natal`, points `campo-da-vinha`, `praca-municipal`), `scripts/dressing.test.mjs`, `src/walk.js` (`addBlocker`), `src/main.js` (flag parse, the `dress` chunk, the frame call), `scripts/check-play3.mjs` (`dressingErrors`), `scripts/check-hud.mjs` (states `play3-off`, `dress-natal`), `src/EGM.md`, `vercel.json` (`noindex` for `/data/dressing.json`). Unit tests: `setsAt` on, off and at the window edges (1 December, 10 January, 11 January); `whenOn` with `start+N`, `end-N`, a full date, a wrap past midnight; `sitesNear` order and `max`; every `dressingErrors` rule with a failing fixture. `dress-natal` (clock 2026-12-10 18:30, teleport to the Praça da República): the site `natal/republica` is in the scene, `draw.calls <= 2`, the tree's blocker stops the walker, `castShadow` false; at 2026-05-13 the group is empty. Budget: gate 2 at the Natal date. This phase has no text and no HUD use.

**Phase 2 — Mochila core, store, data.** Files: `src/mochila-core.js`, `src/mochila-store.js`, `data/mochila.json` (items, badges, `ui`; `sights` empty), `scripts/mochila.test.mjs`, `scripts/check-play3.mjs` (`mochilaErrors`), `scripts/check-pt.mjs` (the new file as an input), `data/lt-exceptions.json`. Unit tests: `readMochilaSave` (bad JSON, wrong `v`, each bad field); `stroke` (first of the day, repeat, next day, levels at 1, 3, 7); `sorteTap` (cap 15, milestones once per day, a new day); `grant` (new, repeat, new year); `visit`; `mochilaModel` with every source null and with full fixtures; `badgesFor`; the store with blocked storage.

**Phase 3 — Mochila sheet.** Files: `src/mochila.js`, `src/mochila.css`, `src/hud.js` (`menu.add({ kbd })`, `action.set({ icon })`), `src/hud-core.js` and `scripts/hud-core.test.mjs` (the Keys fixture with B, C, H), `src/main.js` (install, the tools button), `src/locales/ui.js`, `src/events.js` (`mochila_open`), `scripts/check-hud.mjs` (states `mochila`, `map-mochila`). `mochila`: seeded festas, missions, quest, game and mochila saves; the menu item and key B open the sheet; the eight sections in order; counts equal the saves; a slot tap shows the detail; "a Caderneta" opens the Caderneta; every other save is byte-equal after; slots are 64 px or more; the footer shows while `mark`. `map-mochila`: the tools button opens it; with a place card open first, `LEGACY_PANELS` is null (hud-one G4).

**Phase 4 — postcards and sights.** Files: `src/play3-walk.js` (the visit tick), `data/mochila.json` (`sights`, each with a source read in this phase), `scripts/check-hud.mjs` (state `postal`), `src/events.js` (`place_visit`). `postal`: teleport to 45 m and then 35 m from the Sé: no toast, then the toast in the UI language and `places['se-braga']`; no burst at a religious landmark, a burst at the Arco da Porta Nova; a second visit writes nothing.

**Phase 5 — words everywhere.** Files: `src/learn-core.js` (`extra`, `rank`), `src/learn.js` (`providers`, `wordSources`, `summary`, `meet`, the `menu` rule), `data/learn.json` (the 126 entries, the 9 phrases, `cat` on all 148), `src/main.js` (the static-layer provider), `scripts/learn.test.mjs`, `scripts/check-learn.mjs`, `scripts/check-pt.mjs` run, `scripts/check-hud.mjs` (state `look-words`). Unit tests: `buildCandidates` with `extra`; `rank` order in `pickNearest`; an unknown id dropped; `summary` by category; the `menu` rule gives the next unlearned word. `look-words`: Look at a cruzeiro, at the Arcada, on a "Rua" with nothing in the cone, at a café twice (two food words); `learn.summary().total >= 142`. This phase may split in two commits (5a code, 5b data) if the diff passes 400 lines.

**Phase 6 — pets in the scene.** Files: `src/pets-core.js`, `src/pets.js` (geometry, shader, placement, `rest` and `notice`), `data/pets.json`, `scripts/pets.test.mjs`, `scripts/check-play3.mjs` (`petsErrors`), `scripts/check-hud.mjs` (state `pets-scene`), `vercel.json`. Unit tests: every `petsErrors` rule; `shown` cap and order; `step` for `rest` and `notice`. `pets-scene`: at the walk start `pets.state.shown >= 1`; every resident point `walk.free`; `draw` is `{ calls: 1, tris: 144 × shown }`; no shadow. Budget: gate 2 at 13 May. Screenshots of a cat and three breeds, read by the agent.

**Phase 7 — pet play.** Files: `src/pets.js` (states `calm`, `greet`, `away`, `come`; the action; the card; the burst), `src/pets.css`, `src/walk.js` (`onTap`), `src/main.js` (`wordSources` with `mochila.words`), `src/events.js` (`pet_stroke`), `scripts/check-hud.mjs` (states `pet-stroke`, `pet-shy`). `pet-stroke`: CUJ 1 and CUJ 3 with a pinned clock; the chip reads "C · Carinho" on desktop; the label is 8 characters or fewer; the phrase book holds "o gato"; the Amigos slot shows level 1; then the clock moves three days and the level is 2. `pet-shy`: CUJ 2. Both assert that a `mission-talk` in range wins the button and that a screen tap still strokes.

**Phase 8 — São João dressing and cortejos.** Files: `src/cortejo.js`, `src/dressing-kit.js` (props `arco-luz`, `manjerico`, `martelinho`, `roulote-farturas`, `cascata`, `gigantone`, `cabecudo`; hand props `concertina`, `cavaquinho`, `bombo`, `gaita`), `src/people.js` (`set` options), `src/dressing.js` (cortejos, sky), `data/dressing.json` (set `sao-joao`), `src/game-audio.js` or a small `src/play3-audio.js` (the bombo beat, muted until a gesture), `scripts/dressing.test.mjs`, `scripts/check-hud.mjs` (state `dress-sao-joao`). Unit tests: `cortejosAt`; `cortejoPose` (a figure enters, walks, leaves; spacing; the still pose under reduced motion); the 60 m rule and `near_ok`. `dress-sao-joao` at 2026-06-23 23:00 on the Avenida Central: the site and the rusga draw; `draw.calls <= 4` on the phone; at 2026-06-24 01:05 the burst cloud is visible, and not under reduced motion. Also `check-social` (the figure pool is shared). Budget: gate 2 at both São João dates.

**Phase 9 — martelinho and sorte.** Files: `src/martelinho.js`, `src/people.js` (`near`), `src/main.js`, `src/locales/ui.js`, `src/events.js` (`sorte_tap`), `scripts/mochila.test.mjs` (more `sorteTap` cases), `scripts/check-hud.mjs` (states `sorte-tap`, `sorte-off`, `visit-no-save`). `sorte-tap` (wall and scene clock 2026-06-23 23:00): the entry toast; a carrier in range gives the action "H · Sorte!"; a walker with no hammer gives none; a child carrier gives none; three taps give the souvenir; the status reads "Sorte 3"; no action within 60 m of the Congregados. `sorte-off`: CUJ 9. `visit-no-save`: CUJ 11, `braga-mochila-v1` byte-equal.

**Phase 10 — Semana Santa.** Files: `src/dressing-kit.js` (props `pendao`, `arco-rua`, `esquife`; hand props `fogareu`, `matraca`, `lanterna`), `data/dressing.json` (set `semana-santa`, point `misericordia`), `src/dressing.js` (the quiet rule: `state.quietNear`), `src/pets.js` and `src/martelinho.js` (read `quietNear`), `scripts/check-hud.mjs` (state `dress-semana-santa`). `dress-semana-santa` at 2026-04-03 21:45 by the Sé: the cortejo `enterro` draws; no audio node plays; within 40 m `hud.state.action` is null or `learn-look`; the Mochila is unchanged after a Look; at 2026-04-02 21:45 the `ecce-homo` draws from the `misericordia` point. The owner and the reviewer look at screenshots before the phase is marked done.

**Phase 11 — souvenirs, map mode, final gate.** Files: `src/play3-walk.js` (the in-season Look rule through `learn`'s card open event), `src/dressing.js` (map mode by the camera focus, D13), `data/festas.json` and `src/festas-core.js` only if the owner takes Open question 6 (a `pet` daily), `claude-progress.md`, `feature_list.json`. Gate states `dress-natal-item` (an in-season Look at the tree gives `natal-arvore` with 2026; the same Look in a visit gives nothing) and `play3-all` (every flag, four sizes, three languages, zero faults by the hud-one measure in walk rows). All five budget dates pass. Then G-look and G2.

### Rollout

| Gate | Who | Turns on |
|---|---|---|
| G-look | the owner on a phone, plus all budget gates | `cities/braga.json` `play3_default: ["dress"]` (needs no HUD) |
| G2 | a pt-PT native reviewer signs `learn.json`, `pets.json`, `mochila.json`; the owner reads the ru lines | the other parts join `play3_default`, together with `hud_default` and `festas_default` when their own gates pass |

## Open questions for the owner

1. **Order.** Run Phases 0 and 1 (Natal dressing) now, before festas G2 and the rest of One HUD, so that December has a tree? The default in this spec: yes, because they share no file with those features except `main.js` and `check-hud.mjs`.
2. **The tree.** The request puts it on the Avenida Central; natal.braga.pt puts it in the Praça da República. Default: the programme (D11).
3. **Semana Santa.** A silent tableau relaxes the v2 rule "cards only". Default: build it, show it to the reviewer first (D15). The request asked for marches and choirs; the sources name none.
4. **"Marchas".** Default: cortejos by their Braga names (D14).
5. **Sorte.** Is "luck" your own reading of the custom, or do you have a source? The only source found is a local blog (D18).
6. **A pet daily.** Add "Hoje: faz uma festinha a um gato." to the Tarefa do dia pool? It adds a `pet` kind to `festas-core.js`. Default: not in v3.
7. **Lights on Rua do Souto in December.** No source names the street. Do you see them there? If not, the site `natal/souto` is cut and the walk start has no Natal dressing.
8. **São João 2027.** Wait for the programme (default), or add a computed row for 23–24 June so that the night works even if the row is late?

## Noticed, not touched

The first three items come from the research pass; read the pages again before a data change.

- `data/calendar.json` `sao-joao` 2026 has status `press` for 17–24 June. The official site backs both ends by parts: "Esta quarta-feira, arrancaram as Festas" (18 June 2026 news; Wednesday is 17 June) and the closing fireworks on 24 June. The row could move to `verified`.
- `data/calendar.json` `braga-romana` 2026 is `press`. The official programme PDF (`BR26_ProgramaDigital.pdf`) gives "20 de maio … Abertura oficial" and "20 a 24 de maio". The row could move to `verified`.
- Two sources give two build dates for the Capela de São João da Ponte (pt.wikipedia: 16th century; the 2019 brochure: 1616). No card should state either.
- `people.js` draws no dogs on phones (`ND = lite ? 0`). With v3 pets on, a phone has pets but no leashed dogs.
- `hud.js` `ICONS` and `SHEET_MODES` hold feature ids (`festa-pick`, `festa-card`), against the engine rule of hud-one-v1. v3 adds the `icon` option and no new id; the old ids stay.
- The walk budget was never measured on a festival night. Phase 0 does it.
