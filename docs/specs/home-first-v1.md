# Home first

A phone used to load the whole 3D city before a visitor could do anything. Now it opens a light home screen. In the end only the thing the visitor picks will load. In step 1 this is true for Learn and Today; Play, Walk and Map still load the whole city behind the picture.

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
| 1 | Home screen with Learn and Today | this document |
| 2 | Play loads only its own place | next |
| 3 | Walk and Map build around the visitor | after 2 |
| 4 | Start-up time limits in the automatic checks | after 3 |

## Targets

A slow phone here is an emulated Pixel 7 with a CPU four times slower and 10 Mbit/s.

| | Before | Step 1 | Target |
|---|---|---|---|
| First useful screen | 14.6 s | 1.1 s | 1 s |
| Learn or the list of games, after a tap | with the city | 0.2 s | 1 s |
| Map, after a tap | 14.6 s | 15.8 s | 5 s |
| Walk, after a tap | not measured | 21.3 s | 5 s |

These are not numbers from a real phone.
