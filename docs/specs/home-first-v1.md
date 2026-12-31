# Home first

A phone used to load the whole 3D city before a visitor could do anything. Now it opens a light home screen. Learn and Today load no city at all. Walk, Map and the games that have their own place build that place first and show it; the rest of the city follows. Three games need the whole city first: the tile hunt, the history routes and the New Year raisins.

## Rules

1. The home screen loads no 3D code. It works for Learn and Today without the city.
2. It opens on a phone (up to 600 px) at the plain address. Desktop, embeds, other cities and every shared link go straight to the 3D city.
3. There is no loading screen. The picture of the city stays until the real city can take its place from the same camera.
4. Back returns to the home screen. The home screen offers to continue the last thing.
5. Without WebGL 2, after an error in the city or after 90 seconds, the home screen leaves and shows what is under it. When the city code cannot be downloaded, it stays and offers to try again.

## The screen

- Four pictures of our own 3D city from one camera: morning, day, sunset, night. `scripts/make-home-pictures.mjs` makes them.
- The visitor drags the sun, and Braga goes from morning to night. The city then opens at that time of day. Without a drag, the sky follows the clock and the season in Braga.
- Play, Walk, Map, Learn, and one line for today's event.
- A walk begins on the street that leads to the cathedral doors.

## Steps

| Step | What | State |
|---|---|---|
| 1 | Home screen with Learn and Today | done |
| 2 | Play loads only its own place | done |
| 3 | Walk and Map build around the visitor | done |
| 4 | Start-up limits in the automatic checks | done |

## What is built first

`STARTS` in `src/home/home-core.js` says what each start builds first. A game that is not in it waits for the whole city.

| Start | Before the picture leaves | After it |
|---|---|---|
| Map | houses and landmarks within 900 m | the far city, trees, street life |
| Walk and the old-town games | houses within 1,450 m of the paved centre, then the street | the far city, trees |
| Park games | houses within 500 m and the park | nothing, until the visitor opens the map or a panel, or walks 400 m away; near the New Year's midnight it comes at once |

- On a phone, a link to a landmark builds that landmark and the houses within 900 m of it first. A link to a route, a story, the cinema or the tile hunt builds the whole city.
- Web workers build the landmark models (`src/fit-pool.js`), up to four at a time. If a worker fails, the page builds the model itself.
- Long builds are cut into slices of 10 ms, so the visitor can move while the city grows (`src/slices.js`). Behind the picture a slice is 70 ms. The ground detail of the roads is still one block.
- A walk waits up to five seconds for the character, so nobody sees the simple figure first.
- `perf/budgets.json` (`start`) limits the download, the time and the work done before arrival. `scripts/check-home.mjs` checks it in CI.

## Targets

A slow phone here is an emulated Pixel 7 with a CPU four times slower and 10 Mbit/s.

| | Before | Step 1 | Steps 2 to 4 | Target |
|---|---|---|---|---|
| First useful screen | 14.6 s | 1.1 s | 1.1 s | 1 s |
| Learn or the list of games, after a tap | with the city | 0.2 s | 0.2 s | 1 s |
| Map, after a tap | 14.6 s | 14.2 s | 6.2 s | 5 s |
| Walk, after a tap | not measured | 18.5 s | 11.8 s | 5 s |
| Climbing, after a tap | not measured | 26.3 s | 11.9 s | 5 s |
| Chestnuts, after a tap | not measured | 25.1 s | 13.4 s | 5 s |

For the map, the walk and the two games, the numbers of step 1 and of steps 2 to 4 come from one run on 2026-12-31. It measured both builds in turn on a busy Mac. It was the calmer of two runs; in the other one every start was slower, and the new build was faster in all four. These are not numbers from a real phone. Chrome cannot slow down the workers, so a real slow phone gains less than the table shows. Walk and the games still miss the target.
