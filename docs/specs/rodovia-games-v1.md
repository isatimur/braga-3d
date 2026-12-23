# Spec: Rodovia games v1, the park that remembers you

Status: draft, 2026-12-22. Waiting for the owner's approval. No code exists yet.

## Why

The owner wants Parque da Rodovia inside braga-3d, in top quality, with games in many places: climbing, skate and football. Real-time play and social contact matter most.

## The idea

Everything a player does in the park leaves a mark that others see. A record climb becomes a ghost on the wall. The best skate line glows on the concrete. The winning team colours the tower. So the park has life even when one person is there.

## Goals

1. A player walks from the city into the park with the same hero, sound and HUD. There is no new page.
2. Two friends with one link meet in the park and race up the tower.
3. Every game is fun alone, without a network, against ghosts or bots.
4. One thumb is enough on a phone.
5. The park looks as good as the Rust test scene, or better, from the same camera positions.
6. Each game teaches a few Portuguese words in pt-PT.

## Not in v1

- Accounts, real names, friend lists, private messages, money, prizes.
- Free text or voice between strangers. The social v1 rules stay.
- Basketball, pump track and workout games. They are good later additions.
- Porto and the other cities.

## What exists today

| Part | State |
|---|---|
| Park models, `~/Dev/rodovia-3d` | 17 GLB files, 52,048 triangles, 199 draw calls before merging; plus the tower faces and holds in `facets.json` |
| Park data | 499 trees, 11 pitches, 27 lamps, 25 benches, water, quay, reeds |
| Place on the map | near x 361, z -96 in world units; 1 unit is 4 m |
| Hero | walk, run, jump, sit, skateboard; walls stop the hero |
| Live walkers | `worker/` and `src/social.js`: 160 in the open room, 8 in a friend room, chat, voice, block, report |
| Live limits | 4 position updates a second, 15 m/s, no height, no scores; score tables live in their own Worker, `docs/specs/scores-v1.md` |
| Live status | off: `SOCIAL_ON` is `"0"` in `worker/wrangler.jsonc` |
| Phone limit | 191 draw calls and 1.59 million triangles in `perf/budgets.json` |

## Approaches

| | Good | Bad |
|---|---|---|
| **A. The park is a zone of braga-3d** (chosen) | one hero, one social system, one app; the city and the park connect | the water, trees and light must be rebuilt in three.js |
| B. The Rust park is its own page | keeps today's look | 12.6 MB more to download; a second hero, second controls and second live client |

The owner answered "ok" to the recommendation of A on 2026-12-22. The Rust project stays as the workshop: it makes the models and baked images, and its screenshots are the quality target.

## The park

- The zone loads when the walker comes near, and unloads when the walker leaves. Nobody else pays for it.
- Meshes merge by material. Trees, lamps, benches and reeds are instances.
- Tree crowns get gaps, soft edges and light through the leaves. Willows hang over the water. No leaves float.
- The riverbank gets tall grass, bushes and fallen leaves.
- Water uses the baked mirror image from the test scene.
- The city already draws ground, trees or buildings in this area. The build must find and remove doubles inside the park outline.
- Walls, the tower, ramps and the river edge are solid.
- Reference photos, the film and city logos never ship.

## Climbing: Torre Viva

**Feel:** calm hands, rising tension, a bell at the top.

- Walk to the mat and press the action button. The camera moves out and shows the wall.
- Aim with the stick or tap a hold. The hero reaches for it. Small holds cost more grip.
- Grip drains while you hang and returns on large holds. At zero you fall softly on the mat.
- A new route lights up each day at midnight in Lisbon. The date makes the route, so everyone gets the same one, also offline.
- Three levels: easy, medium, hard. A checker proves that each route can be climbed.
- Together: up to four climbers race after a shared countdown. You see the others live.
- Alone: you race your own best ghost, and the best ghosts of the day.
- The bell rings for everyone near the tower.

**Routes, limb by limb (added on 2026-12-22, after the owner's Rodovia-Crux):** three fixed routes on three faces of the same tower: Rio Este (easy), A Cobra (medium) and O Teto (hard). The player moves one hand or one foot at a time. Feet give strength back, red holds are slippery for hands, gold holds give points. The rope is clipped at rows 7 and 13; a clip counts when both hands reach the row. A fall ends at the last clip, or at the start before the first one, and the third fall ends the climb. The easy route proposes the next move; on the other two the player picks every hold. The player can let go at any time. Three stars: no fall, all the gold with a hand, and the time (60, 50 and 40 s). The daily route and the race stay as they are.

## Skate: A Linha

**Feel:** flow. One mistake ends the line, so every trick is a choice.

- Jump, flip, grind on rails, ride the bowl. Two buttons and the stick make all tricks.
- Tricks in one line multiply. A fall drops the line. Rolling away banks it.
- The best line of the day stays on the concrete as a glowing trail. Others can ride along it.
- Together: "copy me". One player does a trick, the others copy it. Five misses and you are out.
- The skateboard needs real slopes: today's ride code has flat ground and simple jumps only.
- Built on 2026-12-22, solo: one button is enough (jump on the ground, trick in the air), so the same game works on a phone. A ride lasts 90 s. Not built yet: other skaters, the server judge and "copy me".

## Bars: Treino nas barras

Added on 2026-12-23 after the owner's ask: exercises on the bars next to the tower.

- Three sets on the real bars: pull-ups, push-ups on the low rail, and leg raises. A set lasts 40 s.
- One button. A big ring closes on a small one; a press on the beat is a repetition. Good timing saves strength, a loose press costs more, an early or a missed beat costs strength and gives nothing. The beat gets faster.
- 8 repetitions win. Stars at 8, 16 and 24. The best result stays on the device.
- Not built: other people at the bars, a shared board.

## Football: Três contra Três

**Feel:** a short street match under floodlights.

- Three against three, three minutes, on one small pitch. Bots fill empty places.
- Pass, shoot, tackle, sprint. The hero turns to the ball by itself on phones.
- The winners stay on. People at the fence can cheer and join next.
- A penalty mode for one or two players is the simple version, and it ships first.

## Together

- **The canopy** is the meeting point. A board shows who is here, open games and today's best.
- **One join button** at each game. No menus to search.
- **Neighbourhood teams:** São Vicente, São Victor, Maximinos, Sé, São Lázaro. A player picks one freely; we never use location. The winner's colour lights the tower for a week.
- **Floodlight hour:** each evening at 21:00 in Lisbon, points count double. This brings people in at the same time.
- **Ready phrases** in Portuguese with a translation: "Boa!", "Passa a bola!", "Outra vez?".

## How live play works

The game rules live in pure modules with no browser and no Cloudflare code. The page, the server and the tests use the same rules, as `room-core.js` does today.

| Game | Who decides | Messages |
|---|---|---|
| Climbing | the page moves the hero; the server checks the finished climb | each new hold, sent to walkers near |
| Skate | the page moves the board; the server checks trick times and points | each trick and landing |
| Football | the server moves the ball and players | 20 updates a second, in a match room of its own |

- Positions gain height, so climbers appear on the wall. Old clients keep working.
- Climbers and skaters use the room they are already in. Football opens one Durable Object per match and closes it after the match, so the ball never slows down the city room.
- Football shows your own player at once and corrects it from the server. The ball always follows the server.
- A ghost is a list of holds or tricks with times, not a video. The server refuses reaches that are too long and times that are too short.
- If the network fails in climbing or skate, the game goes on alone. A lost football player becomes a bot and has 20 seconds to come back.

## Safety and privacy

- Names stay random. Strangers get ready phrases only. Friend rooms keep their text and voice rules.
- Block and report work inside every game. A blocked player's ghost is hidden too.
- New storage: a random name, team, score and ghost. Daily records go after 48 hours and weekly totals after 30 days. `public/privacy.html` must say so before launch.
- The public opening follows the steps of `social-v1.md` section 5: first `?social=1` with friends, then everybody.

## Build order

Each stage ships by itself. On 2026-12-23 the owner asked for everything in the main interface: the park and its solo games are on for every visitor (`rodovia_default` in `cities/braga.json`), and `?rodovia=0` takes them away. Live play stays behind `?social=1`.

The way in is the Games sheet (`src/games-menu.js`): a walk button (above the view button on phones, under the radio on a desktop), key J, the first line of the walk menu, and a tool on the map. One tap on a game loads the park and puts the walker at that game's Play button. The sheet also opens the azulejo game and the history routes.

| Stage | Result | Done when |
|---|---|---|
| 1. The park | walk from the city into the park | screenshots match the Rust scene and photos; walls work; phone limits hold |
| 2. Climbing | the daily route, ghosts of your own | route checker passes for 365 days; one full climb by touch and by keyboard |
| 3. Live climbing | friends race on the wall | two browsers finish one race on the local server; lost network is tested |
| 4. Skate | tricks, the glowing line, copy me | the same line gives the same points on page and server |
| 5. Football | penalties, then three against three | six test players finish a match with 150 ms delay and 2% loss |
| 6. Teams and evenings | weekly colour, floodlight hour | a simulated week gives the right winner |

Live play comes before skate on purpose: climbing is the easiest game to make live, and it proves the server early.

## Limits every stage must keep

- `perf/budgets.json` does not go up. The park gets its own test position, with 8 players near.
- The whole park downloads at most 4 MB, and only near the park.
- `npm run verify` passes. New text exists in pt-PT, English and Russian.
- Every visible change is proven with screenshots from the running app, on desktop and phone sizes. Stages 1 to 3 also need a test on a real phone.

## Main risks

| Risk | Answer |
|---|---|
| Nobody is online | ghosts, bots, friend links, one fixed evening hour |
| The park is too heavy for phones | stage 1 measures first; fewer trees and no reflections on weak phones |
| Football feels slow on mobile data | penalties first; three against three ships only if the delay test feels good |
| The hero has no climbing or football moves | simple arm and leg poses made in code first; bought or generated animations only with the owner's go |
| Cheating | the server checks every record; there are no prizes |

## The owner decides

Needed before stage 3 goes online. Stages 1 and 2, and the local build of stage 3, do not wait.

1. The name and contact for the privacy page.
2. Cloudflare Workers Paid, $5 a month at least, on the account that also runs life-mcp. This is the default in `social-v1.md`.
3. The word to switch live play on.
4. The team names. A Braga local should check them.

## Calls made in this draft

The game rules, the five team names, 21:00, the storage times, the 4 MB limit and the build order are proposals. The owner has not chosen them yet.
