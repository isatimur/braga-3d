# Progress Log

<!--
Agent-agnostic repository-local session log. Any coding agent reads it at
startup and updates it before handoff when AGENTS.md tells it to. No agent
updates it automatically.
-->

## Current Verified State

- Repository root: `~/Dev/braga-3d`
- Standard startup path: `./init.sh`
- Standard verification path: `npm run verify`
- Current local work: none open. `main` is 052b1d0 (era filter, route points, analytics hook, Session 021) plus one log commit; 052b1d0 is pushed. Production serves 052b1d0 since 2026-11-22 (bundle `index-CgrUdiqF.js`; era filter checked on braga-3d.com with a phone profile). Web Analytics is not enabled for the Vercel project yet, so nothing is counted. The three lines below describe the state before Session 020.
- Latest check: 2026-11-21. `node --test scripts/*.test.mjs` (79/79), `npm run verify` and `scripts/check-walk.mjs` (desktop and Pixel 7 profile) passed on `main` ed509ca.
- Production state: braga-3d.com serves `main` ed509ca (bundle `index-C8RfbSf7.js`), deployed by the owner with `vercel --prod` on 2026-11-21; `scripts/check-walk.mjs --base https://braga-3d.com` passed after the deploy.

## Session Log

### Measured heights for the whole centre (2027-01-02, branch lidar-centre)
- All 16 tiles from 174 to 177 by 508 to 511 are in, surface and terrain. 11,972 houses are measured (4,447 before) and 11,537 differ from the old tag or estimate; 4,542 of those by more than 3 m. About 3,500 replaced a number of floors in OSM.
- The DGT terrain model still holds some roofs: under a few blocks it climbs 20 to 35 m, and the house comes out far too low. Where the terrain inside an outline stands more than 3 m over the open terrain around it, the open terrain counts (`level_under`), unless a quarter of the bare ground beside the house is as high and smooth: then it is a terrace over a retaining wall, and real. Without the correction building 6097 comes out at 10 m; with it at 41 m, and OSM says 13 floors.
- Left at their old height: a "roof" that is rough like a tree or a crane (`is_smooth`; one crane made a small house 29.5 m high), houses where the survey is blurred (the cavalry barracks, tile 175511 and the edge of 175510), canopies higher than 12 m, and outlines under 100 m² where less than 45 % lies on one level.
- An outline under 100 m² that lies half under the next tower gets the height of its own lower part (`annex_height`), when that part is at least 35 % of it. Only the cells on the chosen level decide whether a roof is smooth.
- Against a second estimate by a reviewer, written without our code (11,703 houses): the old heights were off by 2.5 m in the median and 43 % by more than 3 m; now 0.55 m and 4 %. 81 houses are more than 3 m further from it than #79 had them, mostly small outlines on two levels.
- A roof on two levels could get a height between them, on neither. About 65 houses did, many of them in one estate where each outline holds a garage of 3 m and a house of 8 m. Now such a house gets the upper level when that is at least 35 % of the roof (`off_the_step_between_levels`).
- 114 houses that #79 had changed move again by more than 3 m. Many of them lost their measurement to the stricter rules and went back to the old height; two of the four old tiles also have a real terrain model now.
- A house across a step in the ground (street in front, higher yard behind) is measured from the ground under most of it, unless `level_under` takes that ground for a roof. A reviewer found a few houses on real slopes where it does, so they stand 3 to 5 m too tall (7892 and 7872 in `data/buildings.json`).
- Two houses of that estate (9615, 9655) still stand as low as their garage.
- `--check`: 11,996 houses, mean difference 0.52 m, 86 % within 1 m, 0.9 % off by more than 3 m. It compares two ways to find the ground; where the survey holds a roof, both use the open ground, so it cannot show an error there.
- To repeat: put the 32 files in one folder, restore the heights of 2a83fb1 in `data/buildings.json` and `data/buildings-ms.json`, then measure, apply, pack and `npm run prebuild`. Houses that lost their measurement would otherwise keep the last one.
- Next: landmark heights and trees from the same tiles.

### Measured house heights from the DGT LiDAR survey (2027-01-01, branch lidar-heights)
- 4,447 houses in four tiles of 1 km² (174508, 175509, 175510, 176509) now stand as tall as the survey of 2024-2025 saw them; 4,308 of them changed. Blocks drawn 7 to 12 m high are 26 to 44 m. Outlines, order, colours and the bell towers are untouched.
- A measured height wins over an OSM tag: about 1,500 of the changed houses had one (nearly all a number of floors, 13 a height). The `height` tags mostly agree with the survey within 2 m. One house tagged with 16 floors has a roof at 17 m.
- The hosts of São Vicente's front and of the Turismo corner keep their height, because those models were made for it (`monuments` in `cities/braga.json`, `host`). The survey shows the Turismo house at about 16 m, 3 m more than we draw.
- `scripts/measure-lidar-heights.py cities/braga.json <folder with tiles>` writes `data/overrides/lidar-heights.json` (height by a hash of the outline). `scripts/apply-lidar-heights.mjs` puts them into both building files. Run it, then `pack-buildings`, after every `fetch-buildings` or `fetch-ms-buildings`; a unit test fails when they are missing.
- The height is the wall height: the median of a band 1 to 2.5 m inside the outline, less the slope of the roof. It stays within 2 m of the typical roof (3 m for a church); where the roof stands more than 3 m over that band (a tower on a podium, sheds at the edge), the roof counts. A roof on two levels gets the larger one. Houses the scan shows as mostly empty ground keep their estimate.
- Tiles 174508 and 176509 came without a terrain model. Their street level comes from the surface between the mapped houses. Tested on the 2,716 houses of the two centre tiles, where the terrain is known: 83 % within 1 m, 1.5 % off by more than 3 m (`--check` prints this).
- Limits: a tree over a small shed can raise it (about 24 houses in the centre tiles stand mostly under leaves); an open canopy is measured only when 70 % of it lies on one level. One house has one height, so a hall with a tower in one outline shows only one of them. The DGT point clouds were used to check, not to measure.

### iPhone app, build 3 (2026-12-31, branch app-build-3)
- The app gets the light home screen, the faster start, the rebuilt landmarks, the ring run and the New Year show.
- The live-run pages (`src/corrida/`, `public/corrida/`) stay out of the app. They have no button, and Apple rejected build 1 for hidden features (guideline 2.5.19). `TRIAL_MODULES` and `check-app-build.mjs` now cover them.
- The review notes in `app/APP-STORE.md` describe the new first screen and fit the 4,000 characters of App Store Connect.
- Checked in the iPhone 17 Pro Max simulator: the map, a walk and climbing open from the home screen, and the workers build the landmarks. A real iPhone was not tried.

### The city starts where the visitor is (2026-12-31, branch start-fast)
- Steps 2 to 4 of `docs/specs/home-first-v1.md`. Map, Walk and the games with their own place build that place first. The far city follows, and a park game does not load it until the visitor opens the map or a panel, or walks 400 m away.
- Web workers build the landmark models. Schools, trees, the street and the far houses are built in short slices.
- Emulated slow phone, old build against new: map 14.2 to 6.2 s, walk 18.5 to 11.8 s, climbing 26.3 to 11.9 s, chestnuts 25.1 to 13.4 s. The workers were not slowed, so a real phone gains less.
- `scripts/check-home.mjs` now fails when a start downloads too much, takes too long or builds the far city too early.
- The finished city was compared with the old build, layer by layer: the same houses, landmarks, trees, fountains and funicular. Only some paving 1.5 to 2.5 km from the centre now runs a little way under the houses.
- The sound starts 1.2 s after a walk begins, because opening the audio device blocked the page for most of a second.
- Limits: no real phone was tried. The road detail is still one block of about 0.8 s after arrival on that slow phone.

### A home screen before the 3D city (2026-12-31, branch home-first)
- First step of `docs/specs/home-first-v1.md`. A phone at the plain address opens a light home screen: a picture of Braga at the present time of day, a sun to drag from morning to night, and four doors: Play, Walk, Map, Learn.
- `src/entry.js` is the new first script. It loads `src/home/` or `src/main.js`. A choice loads the city behind the picture, and the picture leaves when the real place is ready. The map opens from the same camera, a walk opens on the street before the cathedral.
- Emulated slow phone: home in 1.1 s with 0.5 MB, against 14.6 s before the city could be used. The map (15.8 s) and a walk (21.3 s) are not faster yet: steps 2 and 3.
- Limits: no real phone was tried. The new Portuguese texts wait for a native reader. The installed iPhone app gets this only with a new build.

### Praça da República and Avenida Central rebuilt (2026-12-29, branch places-squares)
- Fifth step of `docs/specs/places-wow-v1.md`. The Praça has the Arcada with its 19 arches, stencilled tiles, balconies and iron rings, the Lapa church, its bell tower, the café terraces, and the fountain of 1994–1995 with the marble whale. The Avenida follows two drone photos of 2018, laid on the OSM plan: lawns, trees by kind, basins, café, playground, four monuments, and the bandstand of 1868.
- A walker can climb the bandstand. Up there a waltz begins (`src/bandstand-waltz.js`). It is our own tune, made in the browser. At night the Arcada glows from inside.
- The paving is a grid of large slabs (`CALCADA.plaza`). The model gives the outline of its paved squares, and `streetscape.js` lays them exactly to it. The old map copies of three squares and their outline ribbons fold away (`foldPedestrian` in `src/roads.js`).
- Congregados stood 2.95 m under the avenue, because it took the lowest ground as its base. `src/fit.js` now accepts `base: { area }`; the church takes the mean of its forecourt.
- Two older faults: `life.js` and `walk.js` read floors from the light copy of a model when that copy was on screen. Both now read the full one (`src/full-geometry.js`).
- The close detail, the lamps and the arrival line go to the place at the point a visitor looks at, measured to its map outline (`metresToOutline` in `src/subject-distance.js`). By box alone the Praça took them from the castle keep. The bandstand stands inside the outline of the Praça, so the Avenida names that spot in `rule.enclave` and wins within 25 m of it.
- Texts corrected in three languages: the arcade goes back to the 16th century and its building to 1885, only part of Avenida da Liberdade was rebuilt in 2023–2024, the tunnel was extended in 2009.
- Limits: heights and plants come from photos. A fifth monument in the garden, the memorial of 16 November 2026, is not drawn: we have no exact position. The waltz was not heard by ear. The new Portuguese texts wait for a native reader. A real phone was not tried.

### Corrida dos Anéis, a ring run through the old town (2026-12-28, branch feat/rooftop-trials)
- New walk-mode game in Jogos: eleven rings over 541 m from the Arcada along Rua do Souto, past the Sé, to the Arco da Porta Nova. Logic in `src/ring-run-core.js`, scene and HUD in `src/ring-run.js`, lazy-loaded from `src/main.js`.
- The best run is kept in localStorage as a ghost with the route signature, so a moved route drops old ghosts. Each ring shows the gap to the ghost.
- Rings that fall in blocked space snap to the nearest free spot when they become the next target, because far collider areas read as blocked until they stream in. Leaving the route is measured to the leg between rings.
- League entry `aneis` (lower time wins, 60 to 3600 s). The scores worker must be redeployed before the city board accepts it.
- Rooftop running was the first idea; the walk surface holds paving only, so it waits for roofs in the walk surface.
- Limits: medal times come from a scripted run, not a person. The Portuguese texts wait for a native reader. A real phone was not tried.

### Santa Bárbara garden, the old palace and the castle keep rebuilt (2026-12-28, branch places-garden-tower)
- Fourth step of `docs/specs/places-wow-v1.md`. The garden follows drone photos of 27 April 2019: two levels, eight paths, 23 beds with box hedges, clipped trees, the stepped fountain with the statue of 2023, the retaining wall with its steps, the four moved arches and the carved stones by the path. The palace has its medieval range, tower and tiled wings.
- Near the garden the page loads about 210,000 triangles of flowers, leaves and stone (`src/models/garden-carving.js`). The flowers take the colours of the season. On the map they open at once; for a walker they wait, and open outwards from the fountain when the walker is within 30 m of it (`src/place-bloom.js`).
- The keep follows the photogrammetric survey in Rocha 2023 (CC BY 4.0): 26 m to the merlons, the door, stair and royal arms on the east face, stone courses, and 533 masons' marks. The counts per face are the survey's; the places of the marks on the wall are ours. A walker can climb to the door.
- When the season changes, `src/place-detail.js` carves the garden again, so a visitor who stays there sees the new flowers. Phones do not draw the near flowers; they draw the masons' marks, the vara and the Roman stones, because the spoken lines ask for them.
- `src/roman-moments.js` is now `src/place-moments.js`, with the keep and the garden.
- The ground under the garden and beside it is lower, so that the mapped city paths do not cross the beds. Two pets moved from flower beds to the paving round the fountain.
- Texts corrected: the garden was laid out in the early 1950s (1955 is the year of its name), the arches were moved in the 1930s, the keep is about 26 m high with a solid base and three floors. The Story tab now says the same.
- Limits: the heights of the palace, the arches and the fountain come from photos. The new Portuguese texts wait for a native reader. A real phone was not tried.

### Roman baths and Fonte do Ídolo rebuilt, and shadows that touch the ground (2026-12-28, branch places-roman)
- Third step of `docs/specs/places-wow-v1.md`. The baths follow the plan of the 2005 monograph (Martins): walls, brick piers, reused column shafts and two furnaces in a real pit, under the red steel hall with its portal and walkways. The theatre walls show outside. The fountain is now a carved rock in a stone pit inside the Corten building, with its inscriptions, the niche and the robed figure. A walker can go in from Rua do Raio.
- Both roofs roll back when the map camera is within 240 m (`src/roof-shutter.js`). In walk mode they are shut.
- `src/roman-moments.js`: a low side light moves over the inscriptions, and a glow shows how the heat moved from the furnaces under the floors. Both are two extra lamps in the shader of the landmarks.
- The shadow camera is 6,000 units deep and its bias was a fixed share of that, 2.4 m: a visitor, a porch or a roof cast nothing on what stood closer. The bias now follows the size of a shadow texel (`shadowBias` in `src/scene.js`), and the loss at street level is about 0.2 m under a high sun. It grows when the sun is low (0.4 m on a large shadow map at 12 degrees, 1.4 m on the smallest) and never passes the old 2.4 m. The depth stays, because hills and a low sun need it. This changes every scene.
- Texts corrected: the spring lay outside the Roman city, scholars disagree about which figure is the god, the building opened on 11 January 2006, the baths closed at the end of the 4th century. The main photo of the fountain showed a map panel; it now shows the rock.
- Limits: the height of the hall, the depth of the pit and the street front of the fountain come from photos. The new Portuguese texts wait for a native reader. A real phone was not tried.

### Sé de Braga rebuilt after the plan and photos (2026-12-28, branch places-se)
- Second step of `docs/specs/places-wow-v1.md`. The model is new: a Gothic porch with its iron screen, two towers with stone crowns, two square lanterns (the old model had a dome that does not exist), the Porta do Sol, the sacristy, the Manueline apse, the cloister and the chapels. The parts are in `src/models/se-*.js`.
- Near the cathedral the page loads 143,000 triangles of carving (`src/models/se-carving.js`). The far model has 31,462.
- The Rossio da Sé has its own paving: rough stones in a grid of slabs (`CALCADA.slabs`). The pavement and the street along the square take the same paving.
- `src/hour-bell.js`: a walker on the square hears the bell strike the hour, once on arrival and then at each new hour. Across the town the new hour is faint. It replaces the hour bell of `walk-audio.js`, which had no place and used the clock of the device. It is silent during the New Year show and the raisin game (checked in Chrome at `?now=2026-12-31T23:59:20`).
- Texts corrected from SIPA and the cathedral's site: no dome, no remake of the front in 1688, who built the organs, visiting hours from 09:30, a late Gothic porch, a Manueline vault, and no claim that Mass is said in the Braga rite today. New: the rebuilding of 1118–1137, the stone clock without hands on the north tower and the sundial on the south one, the moved iron screen, fruit on the altars on 5 December.
- Limits: the heights come from photos, checked against each other, not from a survey. The new Portuguese texts wait for a native reader. The bell was not heard by ear, and a real phone was not tried.

### Bom Jesus rebuilt after the survey (2026-12-28, branch places-wow)
- First of ten steps in `docs/specs/places-wow-v1.md`: every landmark is worked over from published drawings and photos. The research is for looking only. No reference picture ships.
- Bom Jesus: the church has its measured heights and a tiled lantern in place of the dome, the two curved stairs and the Pelican fountain stand under the Adro, the senses and virtues fountains have their own figures, the woods grow round the stair, and a walker can climb from the Pórtico to the church door.
- `src/place-detail.js` loads close detail (carvings, trees with leaves) near a place and frees it when the visitor leaves. A model draws a cheap shape and calls `k.carving(kind, data)`; the carver of that kind in `src/models/bomjesus-carving.js` draws the fine one.
- The funicular has 7 m cars. In walk mode the hand bell counts: one ring is five people and 500 litres of water. The number of rings is made up for each departure; the rule is the real one.
- All 30 landmarks have floodlit stone at night, as the other churches already had (`src/landmarks.js`).
- Limits: the terrain data is coarse, so the hill rises about 106 m, not 116 m. The new Portuguese texts wait for a native reader. A real phone was not tried.

### São Silvestre course and live run (2026-12-27, branch sao-silvestre)
- `/corrida` shows the 10 km course of the 48th São Silvestre at night: a fly-over, a run at the pace of a chosen finish time, breathing and spoken cues for each kilometre. `scripts/make-corrida-route.py` builds `src/corrida/route.json` from `data/roads.json` and the streets in the race rules.
- With `?r=<view id>` the page follows a real runner. `corrida-worker/` takes GPS points from the phone, turns them into distance on the course and throws the coordinates away. It is open from 18:50 to 21:15 on the day.
- Two secrets live only in Cloudflare: `RUN_KEY` (send) and `VIEW_ID` (watch). The Worker is deployed by hand: `npx wrangler deploy` in `corrida-worker/`.
- `/corrida/enviar.html#<key>` is the runner's own page: it sets up OwnTracks and can send from the browser.
- `/?live=<trail id>` shows the same person anywhere on the map, outside the race: a marker, a trail and a camera that follows. The Worker keeps the last 720 raw points in a second object (`Trail`) for one day after the last point. Third secret: `TRAIL_ID` (watch). The phone sends to `/free` with the same `RUN_KEY`; `/send` stays for the race and stores no coordinates. A pause over 15 minutes starts a new trail. `{stop:true}` to `/free` deletes the trail and refuses new points until `{start:true}`; the sender page sends both. Points closer than 5 s to the last one are skipped, so 720 points cover an hour or more. The sender page is `/corrida/enviar.html?free#<key>`.
- Not checked: a real phone and OwnTracks on it, the voices by ear. The start, the finish and the last turn are approximate.

### Midnight in the square (2026-12-27, branch new-year)
- New game "Twelve raisins" in the Games sheet while the Christmas set is in season: a raisin on each of twelve chimes, then fireworks. More raisins make a longer show.
- On 31 December the show runs by itself at midnight in Lisbon. It is a function of the clock only (`src/midnight-core.js`), so every page draws the same burst at the same second and no server takes part. Within a day of midnight the page asks its own server for the time once, and corrects a device clock that is more than 1.5 s wrong.
- See it on any day: open the site with `?now=2026-12-31T23:59:30`.
- All sparks are one draw (`src/midnight-sky.js`), moved in the shader. The desktop has about 71,000 points in it, the phone 22,000.
- At most three bursts start in one second (a test holds it). With reduced motion there are no fireworks and the raisins stay.
- Deploy the scores worker after the merge: the table has a new game, `passas`.
- Not checked: the sound by ear, a real phone.

### Lighter carousel horses from afar (2026-12-26, branch lighter-far)
- Beyond about 24 m on foot (42 m on the map, whose lens is longer) the carousel draws each horse with 1,248 triangles, not 5,000. `assets/props/carousel-horse-far.bin` lists which points of the full model to join, so the two share their points and texture. A zoomed lens brings the full horse back.
- Make the file again after a change of the model: `node scripts/make-far-horse.mjs`. `scripts/prop-far.test.mjs` fails when it is stale. Give both files a new name then: `/assets` is cached for a year.
- The market stall was tried and left alone: its surface is cut in 1,579 pieces by texture seams and hard edges. The versions made with the same tool showed a dark gash in the roof, or saved almost nothing. It needs a new model.

### Draw less of what is out of view (2026-12-26, branch draw-less)
- The ground was one draw of the whole window around the walker (165,000 triangles) and of the whole map (592,000), also behind the camera. `src/ground-blocks.js` now writes the same triangles in blocks, and `cell-runs.js` draws the blocks in view, in at most five draws.
- The roads, sidewalks and markings are culled in 500 m cells (were 1 km), still in at most three draws.
- The market stalls and other prop models draw only the ones in view (`src/instances-in-view.js`). All of them still cast shadows.
- Checked in one frozen frame, drawn lean and in full, in 8 directions at four places: the pictures differ no more than two equal frames do.

### Snow globe card (2026-12-25, branch snow-globe-card)
- New page `/globe`: the houses around Praça da República in a snow globe. A visitor shakes it, writes two names, picks one of five wishes and sends a link. The receiver opens a wrapped gift with snow, music and a heart firework. Texts in pt, en and ru, not reviewed by a native speaker.
- The names live only in the part of the link after `#`. They never reach a server, and `beforeSend` cuts them from the analytics address.
- `src/globe/city.json` holds the houses, cut from the map data. Heights are stretched, and the page says so.
- The website's games list links to the page while the Christmas set is in season. The iPhone app has neither the page nor the link; `scripts/check-app-build.mjs` looks for both.
- Without WebGL the page still shows the wish and the names.
- Not checked: a real phone, the shake of a real phone, the music by ear.

### iPhone app: photos, video and postcard (2026-12-25, branch app-photos-postcard)
- Found in the iPhone simulator, not in the browser tests: no place photo and no ring tile outside the bundle loaded. `relOf` in `src/pack-fetch.js` compared full paths with the build's relative base `./`. The old tests ran with the base `/`. A new test uses `./`.
- The extra houses (`src/buildings-ms.js`) did not use `resolveAsset` at all. They do now.
- YouTube answers an app page with error 153, because it sends no web address. The app now plays videos through `public/video/index.html` on braga-3d.com (`src/video-src.js`). The page must be online before the app build goes to Apple.
- iOS refuses the share sheet when the postcard takes too long. The app said "Postcard saved" and saved nothing. It now shows a "Save or send" button that opens the sheet.
- On phones, the place details panel sits above the map buttons, and the "place of the day" card steps aside. The compass no longer covers the close button of the menu.
- Checked in the simulator with taps: photo, video, 360 list, share sheet, "Save Image" and the picture in Photos.

### iPhone app: no hidden features (2026-12-25, branch app-no-hidden-features)
- Apple rejected build 1 on 2026-12-17 under guideline 2.5.19: the app held the voice chat of "Walk together", a trial that only a link opens, and the listing did not describe it.
- The phone build now leaves out every website feature that app users cannot open: "Walk together" (chat and voice), the talking guide, the map report form, the online score table, live climbing races, the route editor and the kiosk mode. `scripts/app-trials.mjs` holds the list. It also takes their texts, styles and server addresses out of the app's data. The microphone permission is gone. The website build keeps all of them.
- The window chat never reached Telegram from the app, because `/api/coder` sends no CORS header. The app now has only the scripted replies.
- The app ships its own `cities/braga.json` and `data/rodovia.json`, so the offline panel compared them with the website's and always offered an update. `src/pack-client.js` now takes the app's own entry for each file that the app ships.
- `scripts/check-app-build.mjs` runs in `app/build-web.sh` and stops an app build that holds one of these. The build itself fails when a listed module is no longer imported.
- The Share panel sits in `#app` again, so its white card style applies (it was see-through over the map buttons).
- The drawing pad names OpenAI's safety check above the button and asks the user to agree by tapping it (guideline 5.1.2(i)).
- `app/APP-STORE.md`, the privacy page and the About page say what the app has and what only the website has. Build number 2.
- A downloaded map tile now opens offline also when the website has newer data than the app (`src/pack-fetch.js`).
- Aircraft, flight routes and news never loaded in the app, for the same CORS reason. The app no longer has them. `src/app-build.js` tells the code that it runs in the app build.
- In the app, "Share" and the postcard copied a link to the app's own address, which opens nowhere. They now give the website's address (`publicUrl` in `src/share.js`).
- New on the website and in the app: "Report an ornament" in the drawing pad of the Christmas tree. The ornament goes at once for the person who reports it. The tree service hides it for everyone after three reports.
- The app no longer asks for the motion sensors, because no place has a picture panorama. It can now save a postcard to the photos: before, iOS had no permission text for it.
- Known: `?tomtom=` and `?tubkey=` still exist in the app code, without a key. A user cannot delete an ornament in the app, only ask by e-mail: a delete button needs a change in the tree service.

### The missing rows of houses (2026-12-25, branch missing-houses)
- Whole blocks of the centre were empty ground, because neither OpenStreetMap nor Microsoft has their houses. The DGT "Mapa de Construções LiDAR 2024" (CC BY 4.0, no account) has their outlines, but neighbours are merged and there are no heights.
- `scripts/street-rows.mjs` walks along every street, cuts the missing row into lots about 5.5 to 9 m wide that share their walls, and puts lower back buildings behind. It works in the 134 core cells of 100 m where we drew too little, and 800 m around the Sé. A lot stays only when it stands in a row of three or more, off parks and streets, with no footpath through it (some fronts reach over the edge of a mapped sidewalk, mostly under 0.5 m), and when the 2025 photo shows a roof and not leaves or shade.
- Result: 1,373 street houses and 706 back buildings. OpenStreetMap, the landmarks and the outlines traced by hand always win. Where a rough Microsoft outline covered the same row, the new houses replace it, and the parts of it that stand clear of them stay as buildings of 40 m² or more. Thin edges of the old outlines are gone: 1.8 ha of ground that the survey calls built is now empty, against 16 ha of empty ground filled. 1,077 of the new buildings stand mostly on ground that was empty; the others replace rough outlines.
- The outlines come from the survey. The widths of single houses and all heights are estimates.
- To run again: `node scripts/street-rows.mjs --lidar <outlines> --gaps <cells>`, then `trace-buildings`, `fetch-ms-buildings --build`, `fetch-roofs`, `pack-buildings`, `npm run prebuild`. The two inputs are extracts of the DGT file and are not in the repo.
- Four survey outlines are a car park, a forecourt, a path and a paved garden on the 2025 photo. They are left out by hand (`NO_BUILDING_ON_PHOTO` in `scripts/street-rows.mjs`); the other 35 largest were checked on the photo.
- The extra houses are solid now, the Microsoft ones too. Before, a walker went through their walls. `src/buildings-ms.js` keeps a collider of the core houses, and `src/walk.js` asks it through `houses`. They become solid when they are drawn. A walker or a rider who stands where a house appears steps out to the street: 62 of 62 on foot and 62 of 62 on a scooter could go on. With the houses, 155 of 49,769 street points within 850 m can no longer be reached, mostly at the edge of the tested box. The streamed tiles outside the core stay open.
- Known: a café terrace at 41.54925,-8.41819 and two street lamps stand inside real houses, because the street layer does not know these houses. The game sees them only from outside.
- Tigre the cat moved 15 m on the Campo da Vinha: a house stands on the old spot.

### Hot chestnut run: a street game through the old town (2026-12-25, branch castanhas)
- The owner asked for more fun. Fausto the chestnut seller now gives you five paper cones to take to the five other neighbours on your ride. The cones cool all the time, a crash spills some, and each cone is worth the heat that is left (500 points at most, medals at 120, 260 and 380). Start it from the Games sheet or from Fausto.
- Glowing embers lie along the streets, about 50 of them, and each one warms the cones. Without them the cones go cold in 90 s. The full round is about 1 km.
- The arrow follows the streets. `scripts/make-castanhas-ways.mjs` finds the ways between the neighbours on the collision map of a running build and writes `data/castanhas.json`. Run it again when a neighbour or a street moves. The rules and the street graph are in `src/castanhas-core.js`, the models in `src/castanhas-props.js`.
- Every ride in the city feels better: a glancing touch now scrapes along the wall, only a real hit bounces, and a slow ride still turns (`touchWall`, `steerBite` in `src/rides-core.js`).
- Bug found on the way: a walker could pass through the walls of the Paço beside the Santa Bárbara garden, because an open landmark kept none of its buildings solid. `walk_solid_parts` in `cities/braga.json` now works for open landmarks too.
- A run cannot start while the neighbours still stand at the song of Marta: they go home first. A slow load never pulls you out of something else you began.
- Six new Portuguese lines are recorded. The texts are not yet read by a native speaker.
- `scripts/check-castanhas.mjs` rides the whole round by following the arrow, and checks the phone.
- The city table needs a deploy of `scores-worker/` after the merge, or it refuses the new game.

### Real roof colours from the 2025 aerial photo (2026-12-25, branch real-roofs)
- The owner asked for the most realistic open data about the city. Roof colours were a random choice of 8 tile shades, except on 413 buildings that OpenStreetMap tags.
- `scripts/fetch-roofs.mjs` reads the Ortofotos 2025 of the DGT (CC BY 4.0, open WMS, 28 sheets at 0.75 m, cached in `data/.cache/ortos2025`). Each roof takes the mean of its sunlit pixels, away from its edge and without leaves. Haze is removed, tiles get their warmth back, and 64 colours remain. 99 % of the core OpenStreetMap buildings and 97 % of the Microsoft ones have a colour.
- One byte per building travels inside `buildings.json`, `buildings.bin.gz` (+17 KB) and `buildings-ms.json`. After `fetch-buildings` or `fetch-ms-buildings`, run `fetch-roofs` and `pack-buildings` again; a unit test fails when the counts differ.
- Only the core has real roofs. The streamed tiles round it still draw invented colours.
- In December the city still looked grey: winter put a blue-white dusting on every roof and pavement. Snow almost never lies in the centre of Braga, so the dusting is gone (`src/scene.js`, `src/seasons.js`). Snow stays on the high ground (Sameiro, the top of Bom Jesus), and flakes still fall.
- Other open sources checked: the DGT "Mapa de Construções LiDAR 2024" (CC BY, no account, outlines without heights) shows 136 cells of 100 m where we draw too little, 32 in the centre: next step. Contours of the DGT are 1:50 000, too coarse. GlobalBuildingAtlas heights are for non-commercial use only. LiDAR terrain and surface models (50 cm, CC BY) still need an account.

### Feet on the ground, fewer twins, round bulbs (2026-12-25, branch polish-trio)
- The people and scooters of the street missions took their height once, before the paving had loaded. The taxi driver stood 23 cm deep and his scooter 33 cm. `src/street-missions.js` now reads the ground again every 0.5 s. A scooter that the player rode away only rises, by less than one step, so it never falls through a porch.
- Two passers-by with the same face could walk side by side. A new person now takes the face whose nearest wearer is farthest away (`src/passer-choice.js`). There are two older people and one child among the models, so repeats still happen in a crowd.
- The Christmas bulbs were diamonds and hearts when seen from the side. The landmark shader now cuts the corners off each bulb from its raw normal, so it is round or nearly round from any side, with the same 8 triangles. Far away, where a bulb is a pixel, nothing is cut.
- Production builds do not report shader errors. A first version failed to compile in the flat-shaded variant, and only the browser's `useProgram` warnings showed it. The `/play` step of `scripts/check-walk.mjs` now fails on them, and on a scooter under the paving.

### A lighter walk, and people with faces on every good line (2026-12-24, branch lighter-walk)
- The owner asked for better performance and better people. In some visits the live site showed the simple people without faces for the whole visit. Chromium's `downlink` stood near 1.5 Mbps on a line that carries 25, so the class was "slow", which loads no models. A measurement of our own with 200 KB behind it may now raise the class to medium (`src/net-quality.js`).
- The town floor (`street-plate`, 182 thousand triangles in each pass) and the paving of the squares were drawn whole in each view, also behind the camera. They now draw by cells (`src/cell-runs.js`), each frame, beside the roads.
- The horses and poles of the carousel, the market stalls and the other Christmas models are culled when out of view. Beyond 160 m from the walker the horses are not drawn; the carousel itself stays.
- Walk budget: triangles 90 % on a desktop (was 94 %) and 77 % on a phone (was 79 %); draw calls 83 % (was 81 %) and 64 % (was 63 %). No limit changed.
- Known and left: when every file arrives within 0.1 s the page has no measurement of its own, and a false estimate of Chromium stands until it changes.

### The song without a name (2026-12-24, branch song-without-name)
- The owner asked for more story. Marta, the street musician, has a tune with no words and no name. Each of the five other neighbours gives one line. Then the player picks one of three names, and the name changes the concert: its speed, its rhythm, the colour of the sparks and what Marta says after. The neighbours come and stand around her, and it is evening.
- `data/locals.json` holds the texts (`song`), `src/locals-song.js` the rules and the score, `src/locals-talk.js` the talk and the concert. The save lies beside the other neighbour data; an old save stays valid.
- The evening is on loan. The link, the storage and the time buttons keep the player's own time. The day comes back when the player is 90 m away or leaves the walk; closing the sheet stops the music only. A morning, day or sunset picked by hand during the concert stays; the walk itself shows no time buttons.
- 19 new recordings with the same voices. Each was written down again by a speech recogniser and compared with its text.
- `nightMaterials` leaves vertex-coloured materials alone: its lift turned the props of the neighbours white.
- Known and left: nobody from Portugal has read the texts or judged the voices. The lines of the song are shown, not sung.

### Passers-by notice the player (2026-12-24, branch passers-react)
- The owner asked for a livelier street. A passer-by within 6 m of the walker turns the head to the walker, and one who walks straight at the walker steps aside. Now and then one of them waves and says good morning, good afternoon or good evening in a small bubble.
- `src/street-manners.js` holds the rules: who greets, how often (one person at a time, 8 s apart, the same person not again for 90 s), how far the head turns, how far a person steps. A step stays inside the band of the lane that was tested clear, so nobody walks into a wall; on a narrow pavement a person gives the room there is.
- `src/greeting-bubble.js` shows the text over the head of the person. The bubble is hidden from screen readers, because it repeats often and says nothing new.
- An animation clip that stands still does not write its bones again, so a head turn added each frame would wind up. The pose takes back its last turn first.
- Known and left: people who cross between two lanes do not step aside. With reduced motion the crowd stands still, and so does this. On a slow device the bubble follows the camera a little late.

### The Christmas evening is warm and busy (2026-12-24, branch night-life)
- The owner asked for better people, objects and passers-by, day and night. At night the passers-by near the walker were black shapes. Their materials now get the same small lift as the hero (`nightMaterials` in `src/walk-night.js`).
- Only the tree warmed the night, so the stalls on the Avenida Central stood in the dark. The stalls, the rides, the rink and the light tunnels now warm the ground near them too: `src/festive-light.js` holds the reach per kind. Garlands alone do not. Only the tree frees the bloom, because the stalls made a haze.
- Within 220 m of a lit stall the street follows the crowd curve `market-evening` (`litStalls` in `src/dressing-core.js`, on or off screen). The crowd grows and leaves over some seconds. A festival night still comes first.
- The dark patches in the paving of Praça da República are closed. A floor cell with no model surface and no roof over it is paved, the paving that meets a landmark floor is cut finer at the seam, and each square has a 2 m hem that runs on under its neighbours (`hemQuads`, `uncoveredQuads` in `src/carpet-edge.js`). A first hem, cut exactly at each neighbour, took the desktop walk to 100 % of the triangle budget; now 94 %, as before.
- Known and left: the bulbs of the strings look square from the side, because an octahedron does; the triangle table of the props allows 8 triangles per bulb. A few short pieces of the wave pattern end at the seams of the paving. Two passers-by with the same face can meet.

### People sit at the cafés, and the square is whole (2026-12-24, branch seated-people)
- The owner asked for better people, objects and passers-by. Within 22 m the guests at the café tables and on the benches are now the same detailed people who walk by. They were figures without a face. They turn their heads and take turns to talk with a hand.
- `src/seated-pose.js` works out the pose once per clone and holds every bone while the person sits: the idle clip turns the hips up to 80 degrees, so the legs swept through the chair.
- The café has real chairs and cups. A chair costs 60 triangles; the first version, with boxes for legs, took the desktop walk to 98 % of the triangle budget. Now 94 % (92 % before the change).
- The paving of a landmark square skipped each 2 m cell that crosses the outline, so a strip of grass lay between Praça da República and Avenida Central. `src/carpet-edge.js` cuts those cells at the outline.
- The basin near the town hall has a stone rim, and nobody walks into the water. The city file names such basins (`basin_rims`). A rule by size put walls across the Rio Este and round water that is not there, so there is no rule.
- The globes and lanterns of the squares are dim by day and bright at night (`LAMP_EMIT` in `src/models/kit.js`).
- Known and left: a phone keeps the simple figures. The Christmas stalls and the ground of the Avenida Central are still dark at night.

### An invited friend starts beside the host (2026-12-24, branch invite-place)
- Found on production after the trial started: the invite link said only `#walk`, so the friend began at the default place, 800 m from the host, out of the 120 m view.
- The link now says `#walk=<lat>,<lon>,<degrees>`: 2 m behind the host, looking the same way. Known and left: the link keeps the place where it was made; an invite made in the Rodovia park still leads to the park entrance; a reload starts at the default place. "Go there" in the People panel helps in each case. `walkPlace` accepts only numbers with a place inside `core_bbox`; anything else starts the walk at the default place, as before.
- `check-social` step m starts A 500 m from the default place and measures the distance of the friend.

### The trial of live play, G0 (2026-12-24, branch live-trial)
- The owner answered "go go go" to the question about a trial on the free Cloudflare plan, only by a link with `?social=1`. `SOCIAL_ON` is `"1"`, `OPEN_TALK` stays `"0"`: strangers get ready phrases only; text and voice work in invite rooms.
- The Worker runs on the account of the score tables and the tree. The free limits are shared, so a flood could stop all three until 00:00 UTC. The switch back is `SOCIAL_ON: "0"` and a deploy.
- Reports go to the chat of the window coder's bot, on the owner's word. The TURN key is not set yet: without it voice does not connect.

### The people of the walk speak (2026-12-24, branch street-voices)
- The owner asked for voices, listened to samples and chose them. The six neighbours and the eight mission people say their lines aloud: the call on the street, the talk, the answers in the small games, the missions, the errand at Dona Rosa. They speak Portuguese in every language of the site; the text on the screen is the translation.
- The walk menu has a switch, "Character voices". The sound switch of the walk mutes them too. While somebody speaks, the street and the radio are lower.
- `src/voices-core.js` finds the recording by the speaker and the exact Portuguese words, `src/voices.js` plays it. A line with a number that has no limit has a shorter spoken form, the field `voice` in `data/locals.json`.
- After a change of a Portuguese line `scripts/voices.test.mjs` fails until `scripts/make-voices.mjs` records the new line (it needs `ELEVENLABS_API_KEY` and `ffmpeg`, and records only what is missing). A clip is named after its bytes, so a new take gets a new address; browsers keep the old one for a year. The file of a changed line stays; the test names it.
- Faults found on the way: the class "slow" of `net-quality.js` starts at 1.5 Mbps, and Chrome's estimate falls under it for a moment on a good line. A voice is 10 to 75 KB, so only data saving blocks it. The street sounds still wait for a faster line, which may be why they were silent in the first minutes after their release. The review mark that `learn.js` adds to Tiago's text hid his recording; the spoken words now come from the clean line. On foot, the thanks at the end of a mission closed after one frame, because a mission ends at 5 m and a talk closed beyond 4.5 m; a talk now stays open up to 6 m.
- Known and left: the rhythm game and the keep-ups give their rules as text only, because a voice would cover the beat. The radio does not get lower on an iPhone, because iOS does not let a page set its volume. A visitor who opens the walk by a link and touches nothing hears no voice, because browsers allow sound only after a tap or a key. Before this change only the scene, the walk keys and the sound buttons counted as that tap; now the stick and every button do. Nobody from Portugal has judged the accent. The designed voice of Avó Conceição is no longer saved in the ElevenLabs account (one free slot); a new line for her needs that voice saved again.

### Street sounds (2026-12-24, branch street-sounds)
- The owner missed sounds on the streets. Fountains, café terraces, the market stalls and the busy roads now sound when the walker comes near, louder as they get closer and from their own side.
- The places come from the data: fountains (not one that a festival prop covers), POIs with a terrace, primary and secondary roads outside tunnels, the stalls of the Christmas dressing. Cafés are silent at night, the market sounds from 10:00 to 23:00, traffic is quieter at night.
- `src/street-sounds-core.js` holds the numbers and the places, `src/street-sounds.js` plays the loops through the walk's own sound switch. A loop loads only near its first place; a slow connection or data saving loads none. A loop that already plays still follows the walker when the signal is lost.
- The four loops are made with ElevenLabs (`data/CREDITS.md`), 112 KB each. They are not recordings of Braga.
- Known and left: no sound for the playground, because the data has none. The levels are not judged on a real phone.

### Four rides in the walk (2026-12-24, branch street-rides)
- The owner missed other transport than the skateboard. The walk menu has a new line, "Transport" (key K): a skateboard, an e-scooter, a bicycle and an e-bike. The ride appears under the hero anywhere in the city. After "Off" it stays parked there, with a button to get on again. A new ride replaces the old one.
- Each ride has its own speed, turn and sound. The rider holds the bars, sits on the saddle and turns the pedals; the ride takes the size of the hero, so a boy reaches the pedals. Only the skateboard hops; Space rings the bell on the others.
- `src/rides-core.js` holds the numbers, `src/ride-meshes.js` the models, `src/rides.js` the sheet and the rider. The bicycle and the e-bike are the models the cyclists already use. No new model was made.
- Fault found on the way: a vehicle model that failed to load once never loaded again until a reload. `loadVehicle` now forgets a failed load.
- `scripts/check-rides.mjs` checks the sheet on a desktop and a phone profile, a lost connection, every ride, a change of the hero on a bicycle, and a simulated gamepad.
- Known and left: friends in live play see the walker without the ride. Cars, buses and the traffic do not react to a rider. The new Portuguese lines are not checked by a native reader.

### A person no longer hides the skateboard (2026-12-24, branch hero-choice)
- The owner's report: near a person the button to get on the board is gone. The HUD had one action button, and "Talk" has a higher priority than "Ride". Every parked board stands beside a person, so on a phone the ride was out of reach there.
- The HUD now shows up to two more actions beside the main one: small round buttons on a phone, chips with their key for a mouse, the arrow down for a gamepad. While riding, in a talk and inside a park game the main action stays alone. An action whose key is taken by a shown one stays hidden.
- `scripts/check-controls.mjs --only rideKeys,rideTouch,ridePad` checks it on `/play`. The boards and the eight mission people are only on `/play`, not on the main page.

### The visitor chooses the main character (2026-12-24, branch hero-choice)
- The owner's family asked for it. The walk menu has a new line, "Character". It opens a sheet with nine people: the traveller and the eight passers-by the site already has. No new model was made.
- The choice changes the walker at once, also in the middle of a game, and stays on the device (`braga-hero`). Nothing is sent anywhere. If the model does not load, the hero stays and a message says so.
- `src/heroes-core.js` holds the list, the saved choice and the rule "the last tap wins". `src/heroes.js` is the sheet. `scripts/make-hero-portraits.mjs` makes the pictures from the models (run it against a dev server).
- Fault found on the way: the borrowed standing and running clips carried the bone lengths of their own model, so a boy of 1.40 m stood and ran as tall as an adult, and passers-by grew when they stopped. `clipForBody` keeps the turns of the clip and the size of the body, for the hero and for the crowd.
- `scripts/check-heroes.mjs` checks the sheet on a desktop and a phone profile, the saved choice, a lost connection, and five park games with three people of different height.
- Known and left: only the traveller wears the backpack on the back; the backpack of the interface works for everyone. Friends in live play still see the standard figures. A neighbour or a passer-by can look like the chosen hero. The new Portuguese lines are not checked by a native reader.

### The iPhone build runs daily, not on every PR (2026-12-24, branch ios-app-daily)
- The owner's decision. GitHub often had no macOS machine, and a site PR waited hours for the `ios-app` job.
- `.github/workflows/ios-app.yml` builds the app for a PR that changes `app/`, once a day on `main` (04:17 UTC), and by hand. A site change that breaks the app shows within a day, not on its PR. Before an App Store release, run it by hand.
- `walk-budget` still runs on macOS for every PR, so it can still wait for a machine.

### Live play is ready for its first trial (2026-12-24, branch live-play)
- Owner's ask: start live play. The Worker is still not deployed and `SOCIAL_ON` stays `"0"`; the word for the trial (G0) and the Cloudflare plan are the owner's.
- `check-social` failed on `main` in steps f, g, i, j, k and m. It looked for the Close button, the message line and the report button from before the HUD sheets. It now reads the HUD. Step j is new: the column, the sheets, a talk, the banner and the coder, in three languages and four screen sizes.
- Faults for players: the block, report, removal, end-of-invite and microphone messages could be hidden by a park game, and on a phone by the open People sheet. They now have the highest priority, and with a sheet open they show inside it. "Voice stopped" waits for a player whose tab was hidden. Step g blocks on a phone; step m ends an invite in the middle of a game.
- Known and left: starting a park game clears the messages on the screen. A full-height sheet on a phone covers the map credit while it is open, like every full sheet of the HUD.
- The controller for the privacy text is named on `public/about/index.html` already.

### A live table and a rating under every game (2026-12-23, branch leaderboards)
- Owner's ask: a tournament table and ratings under each game, live, on a Cloudflare Worker with a database. Spec: `docs/specs/scores-v1.md`.
- Under every scored game in the Games sheet: medals, a rating from 0 to 100, the city table (live) and a table of the player and friends (on the device). A challenge link brings a friend's result into the table.
- The Worker `braga-scores` (`scores-worker/`) is deployed on the free plan: one SQLite Durable Object for the city. It is apart from `p3d-social`, whose switch for chat and voice stays off. Joining takes one tap and gives a random name; "Remove me" deletes the player at once.
- The server climbs the daily route again, move by move. The other games send a number, so a person with browser tools can send a false one. The owner can remove a player after `wrangler secret put ADMIN_TOKEN`; the secret is not set yet.
- "Remove me" is remembered on the device and repeated until the server confirms it, so a broken connection cannot bring the player back.
- Four reviews found, among others: two tabs that left a player in the table for good, a name list that was full after 5,400 players, one page that could use up the free writes of a day, and IPv6 addresses that passed the limits. All fixed, with tests.
- The iPhone app keeps its tables on the device.

### One HUD for the gamepad, the phone and the keys (2026-12-23, branch best-controls)
- Owner's ask: the game must work well with the DualSense, on the phone and in the browser. An audit with a simulated DualSense found that the map and the café ignored it, that ○ left only two of the five park games, and that hints named keys to a player with a pad.
- The HUD follows the device used last (`hud.setPad`, `hud.input`, `hud.onInput`): a pad button shows pad marks, a click, a touch or a key brings the old ones back. The touch stick hides while a pad is in use.
- Map (`src/map-pad.js`): left stick flies, right stick turns, R2 and L2 change the height, ✕ walks, □ opens the nearest place, L1 and R1 step through places, △ opens the games, Options opens the menu, ○ goes back. The café page has its own small map of buttons (`src/maria-luisa/pad.js`).
- Panels (`src/pad-panel.js`): the stick or the d-pad moves to the neighbour in that direction, the right stick scrolls, and the walker stands still while a panel is open.
- Every park game has one way out for every device: ○, Q or the button on the right. The button is now made once, in `src/rodovia-play.js`. Leaving the skate park early keeps a line with points. In the Living Tower, space and ✕ now grab the hold above; they dropped the climber before.
- A jump to another place put the hero up to 125 m below the ground for half a second, because the height eased in. `walk.teleport` now sets the height at once.
- With a Bluetooth speaker the sound comes about 0.17 s late. Marta's lights now follow the sound the player hears; before, a player who clapped with the lights got 0 of 8.
- Two reviews found a held ✕ that sent the player from the map back to the street, no way from the walk to the map with a pad (now "Map" in the menu), and weather, share and route panels that ignored the pad. All fixed.
- `scripts/check-controls.mjs` checks the map, the panels, the story, the café, every park game on three devices and the jump in Chrome (about 50 s). Not tested: a real DualSense and a real phone.

### The café door opens from the street (2026-12-23, branch cafe-door)
- Owner's ask: visitors should be able to walk into bars. The Maria Luísa café is the first interior, and only the map led to it. Now the walk has an "Enter" button (key I) within 8 m of the café (`src/cafe-door.js`), and the Games sheet has a line that brings the visitor to the door.
- The café gets `from=walk` in its address, so its way out leads to `#walk=maria-luisa`: the walk starts at the door again. Before it leaves, the map writes the same address into its own history entry, so the Back button of the browser ends there too.
- The café's own exit link goes back in history when the visitor came through the door, so the page (`/play`), the room of friends, the time and the weather stay. A copied café address has no such history: its link leads to the door on the map page.
- `meet=parque` leaves the address at the door. Without that, the way back would end in the park.

### Six neighbours in the old town (2026-12-23, branch local-people)
- Six invented characters stand in the centre, and each has a small game: Marta (clap to the cavaquinho), Avô Albino (feed the pigeons, get a proverb), Fausto (a cone of chestnuts), Duarte (a history question), Dona Lurdes (directions with a column of light) and Dinis (keep-ups). Meet all six for a small celebration. No character is a real person.
- The Games sheet has a "Neighbours" line. One tap brings the visitor to the nearest character they have not met.
- On the phone map the Games button stood only in the menu behind the brand tile. It is now the first button of the right column.
- `src/locals.js` with `locals-core.js`, `locals-figures.js`, `locals-talk.js` and `locals.css`; texts and places in `data/locals.json`. The city key `locals` sets the centre and the load radius; `?locals=0` switches them off. Key H talks. Save: `braga-locals-v1`.
- They use the crowd models that are already in the build, with code-built props. Desktop shows up to six within 75 m, a phone up to two within 45 m. A phone loads only those two; a figure 150 m away is freed. One character in view adds 2 to 7 draw calls.
- All texts are `reviewed: false` and show the "not reviewed" mark in the sheet. They need a native reader.
- `cities/braga.json` is an input of the fits hash, so the build wrote new hashes into `data/landmark-fits.json` and `data/network-pre.json`. The data in both files is the same.

### Workouts on the park bars (2026-12-23, branch park-workout)
- Owner's ask: the bars next to the climbing tower should work. OpenStreetMap has the place (way 1324390113) and the park model already had the bars, so the three stations use the measured bars; a test holds the hands to them.
- `src/workout-core.js` has the rhythm rules, `src/workout-game.js` the poses. The Games sheet lists the three exercises with their stars. "Let go" (Q, circle) ends a set early and keeps its count.
- `figure-pose.js` got `straighten`: the idle animation turns the upper body, and a plank needs it straight.
- A game picked in the sheet now shows its own Play button at once. Before, the button of the last game stayed for up to 0.2 s and could start the wrong one.

### Christmas in the Games sheet (2026-12-23, branch park-workout)
- The Games sheet starts with "Christmas on the square" while the tree, the carousel and the wheel all stand there (1 December to 6 January). One tap, from the map or from a walk, brings the visitor to one of them and starts it (`src/natal-games.js`).
- All three in one season give fireworks over the tree, once. They wait until the visitor steps off the ride. If the page closes first, the next ride of the season sets them off.
- `src/salute.js` draws the fireworks and turns the view up to the tree while they fly; the stick or jump ends that view. By day the sparks blend normally, because added light does not show on a bright sky.
- The marks live in `braga-natal-v1`, by season. No storage, or a broken one, does not stop the game.
- The section needs the scene date: out of season the sheet looks as before.

### The Christmas square stands on the map (2026-12-23, branch natal-on-the-map)
- The owner reported that the tree, the wheel and the carousel were gone. They stood in walk mode, but the map only drew them after a first walk: `loadDressing` ran from the walk entry alone, so a visitor who opened the map saw a plain square.
- `src/dressing-map.js` now loads them when the map view comes within 700 m of the Praça and the camera within 1600 m, on a date with a festive set. The whole-city view and the rest of the year load nothing.
- `walk.prepareGround` reads the paving in slices before the first prop is built, so the map and the walk put the props at the same height.
- New state `dress-map` in `scripts/check-hud.mjs`. It fails on the build before this change and passes on this one, phone and desktop.

### The park and the games for every visitor (2026-12-23, branch rodovia-for-everyone)
- Owner's ask: everything in the main interface. The city key `rodovia_default` puts the park in Braga with no flag; `?rodovia=0` takes it away. The park texts pass the same open gate as the backpack, with the "not reviewed" mark.
- New Games sheet, `src/games-menu.js`: a walk button (above the view button on phones, under the radio on a desktop; the top right corner keeps its 104 px limit), key J, the first line of the walk menu and a tool on the map. It lists the park games with the best results, the azulejo game and the history routes. One tap loads the park and puts the walker at the Play button of that game (`rodoviaPlay.visit`).
- `data/network-pre.json` is now computed with the park in place (`bootWorld`), so the boot keeps its precomputed streets. With `?rodovia=0` the page computes them itself.
- On the map the park loads by the point the visitor looks at, not only by the camera. Before, a high tilted view showed an empty lawn.
- A failed park download can be tried again from the sheet. Closing the sheet, or walking away, cancels the visit.

### The Maria Luísa café is in main (2026-12-23, branch maria-luisa-cafe)
- The café visit was live from 2026-12-14, deployed straight from a working copy. It never reached `main`, so a later Git deployment removed it: `/maria-luisa/` answered 404 on 2026-12-23.
- This brings the files in as they were on 2026-12-15: the page `/maria-luisa/` (street, room, window, counter, 360° turn), the pin on the map, the entry in the search, the shortcut in Discovery, `#place=maria-luisa`, and the link from the Fonte do Ídolo.
- The pin hides when the camera is more than 1 km away. In the whole-city view it covered the "Centro" and "Estádio 1º de Maio" labels.
- An embedded map shows no pin. Offline, the café address no longer gets the page of the map (`isOwnPage` in `public/sw-core.js`). The iPhone app link names `index.html`; not tested on a device.
- The dimensions of the room are estimates from the owner's photographs. The photographs appear only when WebGL fails.

### The backpack for every visitor (2026-12-22, branch backpack-for-everyone)
- The owner did not find the backpack on braga-3d.com. Two causes: `main.js` ignored the city's `play3_default` for festas, learn and the Mochila, and the review gate hid their texts on the public host.
- `src/play-flags.js` now decides every part from the city file and the address, with tests. The city key `show_unreviewed` opens the gate, always with the "not reviewed" mark. No text was marked as reviewed.
- The walk has a backpack button next to "⋯". Before, the backpack was only in the menu and on key B.
- On phones the radio buttons are 44 px, the radio hides under an open sheet, and the task pill is as wide as its text. This keeps the hero visible and the screen coverage inside the limits.
- `check-hud`: the default menu now holds Mochila, Caderneta and the phrase book; the festas states switch the default parts off. The 404 routes match the `?v=` addresses again.
- `check-learn` tests the old HUD, so it now asks for `hud=1`; without it 21 checks failed since the new HUD became the default. `check-hud` covers learn in the new HUD.
- Toasts with unreviewed lines (Natal, a visit, a sight, a pet) end with "Not reviewed". A film, story or route closes an open sheet on the map. The park texts stay behind `rodovia=1&unreviewed=1`.
- Results: `check-hud` 1778 and 877 assertions OK; `check-walk --budget only`: desktop 252 of 329 calls and 3.05 M of 3.36 M triangles, phone 114 of 191 and 1.25 M of 1.59 M.
- Not verified: a real phone. The Portuguese texts still need a native reader.

### Three climbing routes, limb by limb (2026-12-22, branch rodovia-crux)
- Torre Viva has three fixed routes next to the daily one: Rio Este, A Cobra, O Teto. The idea comes from the owner's Rodovia-Crux; the code is new. One move is one hand or one foot. Tap a hold, or pick it with the stick and press the button.
- `src/crux-core.js` holds the rules (no three.js), `src/crux-game.js` the holds, the rope and the body. `scripts/make-crux.mjs` puts the holds on the tower mesh and writes `assets/rodovia/crux.json`; `--check` compares.
- The holds are one instanced mesh of 120, always on the tower. The save keeps the best points and stars in `crux`.
- The easy route proposes the next move; on the other two the player picks every hold. "Let go", Q or the pad circle ends a climb.
- When two games are in reach, the Play button now offers the nearest one, and the status line names it.
- `hud.status(..., { first: true })` keeps the strength above ordinary toasts. The action button of a park game is refreshed every frame: with the old 0.2 s tick, a press right after a direction was lost.
- Checks: `node --test scripts/crux-core.test.mjs`, `PLAYWRIGHT_CORE=... node scripts/check-rodovia-play.mjs --only crux,cruxPhone,spots`.
- Not verified: a real phone, a real pad, and how hard the routes feel to a person. The texts are not reviewed.

### The skate park, stage 4, solo part (2026-12-22, branch rodovia-skate, on top of rodovia-live)
- "A Linha" is a real skate game now: 90 s on the ramps, the rail and the ledge of the park model. The stick pushes, brakes and steers. One button jumps on the ground and does a trick in the air: the stick picks a kickflip, a heelflip, a shove or a grab. Grinds start when the board comes down on a rail. Different tricks in one line multiply; a fall loses the line. The ring game is gone.
- The best line of the day stays on the concrete as a glowing trail, also outside the game. `best.skate` and `line` in the park save hold it.
- `src/skate-park.js` is the exact shape of the park, `src/skate-core.js` the physics and the score (no three.js), `src/skate-game.js` the rider, the camera and the sound, `src/skate-trail.js` the trail.
- The texts of the game are new and not reviewed; the review gate of `data/rodovia.json` holds them.
- Checks: `node --test scripts/skate-core.test.mjs`, `PLAYWRIGHT_CORE=... node scripts/check-rodovia-play.mjs --only skate,skatePhone` (a bot rides a line of ledge, rail and tricks).
- Not built: the live part of stage 4 (other skaters' tricks, a server judge, "copy me"). Not verified: a real phone, and how the game feels to a person. In the park model `rail_a` runs through the funbox.

### Live climbing, stage 3 (2026-12-22, branch rodovia-live)
- With `?rodovia=1&social=1` friends race up Torre Viva. The first climber near other walkers opens a race with an 8 s countdown; up to four join with the same Play button. A climber with nobody near starts at once. Each page shows the others as climbing figures with their own jacket colour, and the place at the top.
- New message `climb`, only after a welcome with `climb: 1`, so old pages and old servers are not affected. Page to server: `{day}`, `{hold, ms}`, `{end}`. Server to page: `{id, race, in, hold, ms}` at a start, `{id, race, hold, ms}` for each hold, `{id, race, over, ms}` with `top`, `fall` or `off`.
- `worker/src/climb-judge.js` checks each hold: reach, move time, grip and the day's route. The room checks the clock (1.5 s of lag at most) and the distance to the tower. A refused climb goes on alone on the page. The state sits in the socket attachment, so it survives hibernation. Nothing new is stored after a visit.
- `src/rodovia-live.js` follows the others, `src/climb-body.js` is the climbing body of the hero and of the friends, `src/jacket.js` recolours the yellow jacket.
- An invitation made in the park carries `meet=parque`: the friend arrives beside the tower, and the live link opens only after the arrival, because the room refuses a second jump within 10 s.
- Checks: `node --test scripts/rodovia-live.test.mjs`, `PLAYWRIGHT_CORE=... node scripts/check-rodovia-live.mjs` (about 1 minute; `--wrangler` runs the real Worker on this machine, after `npm ci` in `worker/`). Do not run it beside the unit suite: a race runs on the real clock, and an overloaded machine makes the climbers fall.
- Not live: `SOCIAL_ON` is `"0"`, the Worker is not deployed and `cities/braga.json` has no `social.url`. The owner must decide the privacy contact, the Cloudflare plan and the moment. Not verified: real phones on mobile data.

### The Christmas market stands on the paving (2026-12-22, branch natal-market)
- Owner's ask: the stalls and the string poles of the Avenida Central stood on the lawns. All 30 stalls, 25 strings and the light tunnel follow the paved walkway now. The table is in `docs/specs/natal-v2.md`, "Market on the paving".
- Rule 20 of `src/dressing-check.js` covers stalls, strings and the tunnel, so `npm run check:play3` fails when one stands on green ground again.
- A desktop draws two sites at a time (the budget is four draw calls). East of the wheel it draws the wheel and the south row, not the middle rows.

### Gamepad control in walk mode (2026-12-22, branch gamepad)
- Owner's ask: walk with a DualSense. Any pad with the browser's standard layout works: left stick walks, right stick looks, R2 runs by its depth, L3 keeps the run, L1 and R1 zoom, R3 looks ahead of the walker.
- Buttons: cross jumps (and is the one button of every park game), square does the action of the chip, triangle changes the view, Options opens the menu, circle closes a panel or stands up. D-pad: up radio, right next station, down sounds; in a menu it moves the focus and the cross picks.
- `src/gamepad.js` reads the pad (dead zone, one press per push, rumble). `readPad` in `src/walk.js` turns it into the inputs the keys already use. `hud.setPad` and `hud.padPress` own the chip and the panels.
- The browser shows a pad to the page only after its first button press, so that press never acts.
- Checks: `node --test scripts/gamepad.test.mjs`, `PLAYWRIGHT_CORE=... node scripts/check-gamepad.mjs --base <url>` (a simulated DualSense).
- Not verified: a real DualSense. The three hint lines in Portuguese need a native reader.

### Rodovia park, solo games, words and gifts (2026-12-22, branch rodovia-play)
- Three solo games under `?rodovia=1`: Torre Viva (a daily route over the 599 real holds, grip, ghost of the own best climb), A Linha (10 rings on the skateboard, 60 s, combo), Penáltis (5 shots, a keeper who learns the favourite side). Eight word spots, four bridges and six gifts. The HUD menu entry "Parque da Rodovia" brings the walker there.
- `src/rodovia-play-core.js` holds the rules and the save (`braga-parque-v1`). `src/rodovia-games.js` draws the games, `src/rodovia-play.js` holds the spots, cards and gifts, `src/figure-pose.js` puts hands and feet on the holds. `walk.sit` takes a third argument for a game that reads the stick and poses the figure.
- Texts are in `data/rodovia.json` with the same review gate as `learn.json`. They are not reviewed, so on the live site the games need `?unreviewed=1`. Do not set `reviewed` without a native reader.
- The backpack shows a park section; the phrase book gets the park words with the key prefix `r:`. `mochila.json` did not change.
- `node scripts/export-rodovia-holds.mjs` writes `assets/rodovia/holds.json` from the workshop project.
- Checks: `node --test scripts/rodovia-play.test.mjs`, `PLAYWRIGHT_CORE=... node scripts/check-rodovia-play.mjs`.
- Not verified: a real phone, and how hard the games feel to a person (a script played them). Next: live play, stage 3.

### Rodovia park, stage 1 of the games plan (2026-12-22, worktree braga-3d-wt-rodovia, branch rodovia-games)
- `?rodovia=1` puts Parque da Rodovia in the city: climbing tower, skate park, 10 pitches, pond and river, 4 bridges, 178 trees, lamps. Without the flag the city asks for no park file. Spec: `docs/specs/rodovia-games-v1.md`. Plan: `docs/superpowers/plans/2026-12-22-rodovia-park.md`.
- `src/rodovia-core.js` holds the outline, the sloped floor and the rules that clear old paths, squares, trees and water inside the park. Buildings are never removed from the list, because facade colours depend on the index; `keepClear` masks them. `streetscape.js` fetches its own data, so it takes a `clearStreet` function through `life.js`.
- `node scripts/export-rodovia.mjs` makes `assets/rodovia/` (2.4 MB) from the workshop project `~/Dev/rodovia-3d`. No reference photo ships.
- `PLAYWRIGHT_CORE=... node scripts/check-rodovia.mjs` walks the park on desktop and phone sizes. `perf/budgets.json` has two new poses, `rodovia-west` and `rodovia-east`; the limits did not change.
- Not verified: a real phone. Next: stage 2, climbing.

### Trust pages, review fixes (2026-12-14, PR #11, branch feat/trust-pages)
- About, Privacy and Accessibility pages in pt-PT, en and ru. `/privacy#support`, `#apoio` and `#podderzhka` scroll to the support heading of the chosen language (`public/trust/lang.js`, tested). Privacy now names the campaign labels, the opt-in TomTom flow and the outside links. In-app links use explicit file paths.
- `scripts/trust-pages.test.mjs` fails on purpose until the owner fills in the operator details on the About page. Do not merge before that.
- Verified: `node --test scripts/trust-pages.test.mjs` 25 of 26 pass (only the placeholder test fails); `npm run build` OK; `npm run check:a11y -- --static` 0 violations on 3 pages at desktop and phone. Not verified here: the map view in axe (no WebGL) and the in-app links inside the iPhone shell (device check needed). CI runs the rest.

### Learn review packet, review fixes (2026-12-14, PR #10, branch feat/learn-review-packet)
- `scripts/learn-review-import.mjs` checks the new text before it writes (`verifyApplied`), then writes a `.tmp` file and renames it. It reports a duplicate key, a missing `reviewed` key, a control character or changed `{placeholders}` in a corrected text. A fingerprint mismatch only warns.
- A partial import no longer sets `review.reviewer` and `review.reviewed_on`; the full import does. The review page starts already-reviewed lines as OK. The answer builder is one function shared by the page and the tests.
- Verified: `node --test scripts/learn-review.test.mjs scripts/learn.test.mjs` 73/73. CI runs the rest.

### MS roof gate, PR A (2026-12-02, worktree braga-3d-wt-roof, branch feat/ms-roof-shadow)
- Built from docs/specs/ms-gates-v2.md Rev. 3: png-lib, ms-roof-lib, ms-ortho-cache, fetch-ms-ortho, ms-roof-fit, ms-roof-replay, `--roof off|shadow|on` and `--roof-cells` in fetch-ms-buildings, `--tag` in ms-overlay-score, `--exclude` in ms-label-sample.
- Verified: `npm test` 634/634; `npm run verify` OK; check-roads and check-coverage exit 0; `--roof off` build leaves `data/` and `counts` equal to main; `--roof-cells` runs with no cache and no model (82 739 outlines, 1 370 cells).
- Blocked: the DGT WMS host did not accept connections. No cell is cached. Next: `MS_ORTHO_CACHE=<dir> node scripts/fetch-ms-ortho.mjs --ids docs/evidence/osm-buildings/sample.json`, then `--features`, `--fit`, the replay (PASS or STOP), `--cells output/ms-roof-cells.json`, shadow build and report.

### Session 001

- Date: 2026-10-03
- Goal: Install the harness pack (instructions, state, verification, scope, lifecycle) for the engine source of truth.
- Completed:
  - Added `AGENTS.md` (+ `CLAUDE.md` pointer) — map, not manual; notes Braga is upstream for the forks.
  - Added `feature_list.json` — 8 features derived from commits and current checks.
  - Added `scripts/verify.mjs` + `npm run verify` — the single gate, `--city` aware (`data/` = braga, `data/<id>/` = other cities).
  - Added individual `check:*` npm scripts.
  - Added `init.sh`, `.nvmrc` (22) and `engines.node >=22`.
  - Added `.github/workflows/verify.yml`.
  - Added this progress log.
- Verification run: `npm run verify`
  - PASS build, data contract, geo, dimensions, 1:1 fit, traffic, models
  - Result: `verify: OK — 7 passed`
- Evidence captured: verify summary above; `feature_list.json` statuses.
- Commits: `braga-3d: harness pack — AGENTS.md, feature_list, progress, init.sh, verify gate, CI`.
- Files or artifacts updated: AGENTS.md, CLAUDE.md, feature_list.json, claude-progress.md,
  init.sh, .nvmrc, scripts/verify.mjs, package.json, .github/workflows/verify.yml.
- Known risk or unresolved issue:
  - 71 files are uncommitted in the working tree from other sessions (content/models/guimaraes); this session did not touch them.
  - README is 585 lines (Russian) and duplicates much of what AGENTS.md now indexes — candidate for later trimming; not done here to avoid clobbering.
  - Total triangle budget 513,554 / 600,000 — little headroom for new models.
- Next best step: keep this repo green as the forks land changes; port any engine fix here first.

### Session 002

- Date: 2026-10-03
- Goal: Build and harden the Azulejo discovery game mode (`#game`) on the live city.
- Completed:
  - `src/game.js` — fog-of-war reveal, six shards, scan/combo/medals, XP/levels, echo (`X`), orbit (`C`), overview (`V`, lifts the fog), sky-ring chain, exploration sparks placed on real streets, best score.
  - Fog of war in the shared fog shader (`src/scene.js` `SHROUD_UNIFORMS` + `createShroud`): one mask texture shared by every lit material via a `clone()` that returns itself.
  - HUD (`src/game-hud.js`), Web Audio cues + ambient pad (`src/game-audio.js`), pooled pickup sparks (`src/game-vfx.js`), localStorage save (`src/game-progress.js`), `data/game.json`, styles, RU/EN/PT strings.
  - **Flight fix (reported bug):** a plain left-drag now turns the view in game mode (`src/camera.js` `setGameMode`); the full-screen `.game-bursts` overlay was eating every drag, so turning never worked — it is now `pointer-events: none`.
  - Generated azulejo art (mural + six tiles) and saved as small JPEGs; verification screenshots switched to JPEG to stay well under the payload limit.
  - README section «Игра «Азулежу»»; `feature_list.json` braga-009.
- Verification run: `npm run verify`
  - PASS build, data contract, geo, dimensions, 1:1 fit, traffic, models
  - Result: `verify: OK`
- Evidence captured: `docs/game/*.jpg`, `docs/game/mobile/*.jpg`; `docs/game/game-verify.mjs` (turn −63.6°, orbit, overview, echo, rings, sparks, exit).
- Commits: none this session (changes left uncommitted alongside other sessions' work).
- Files or artifacts updated: src/game*.js, src/scene.js, src/camera.js, src/main.js, src/style.css,
  src/locales/ui.js, data/game.json, assets/game/*.jpg, docs/game/*, README.md, feature_list.json, claude-progress.md.
- Known risk or unresolved issue:
  - Mobile has no free-flight input (keyboard only); the «К осколку» button is the mobile path. On-screen thumbstick is a possible follow-up.
  - The game adds no committed tests beyond `docs/game/game-verify.mjs` (Playwright, manual run).
- Next best step: optional — on-screen flight stick for touch, and a persisted achievements/collection screen.

### Session 005

- Date: 2026-10-04
- Goal: Continue to a live release (user: "continue your work").
- Completed:
  - Found PR #1 already merged (`bd15fdc`, merged 22:43 UTC); `gh pr create` correctly refused a duplicate.
  - Synced local `main` to `origin/main`, deployed via `vercel --prod --yes`; aliased to https://braga-3d.com in ~31 s.
  - Live verification: fresh HTML (Last-Modified 2026-10-04 22:53 UTC, bundle `index-qWs7iU95.js`, search-input/atmo/callout present); `/api/adsb` 200 with live aircraft; `/api/news?city=braga` 200 with fresh items.
- Evidence captured: deployment output (Production URL + `Aliased: https://braga-3d.com`); curl header/body checks above.
- Files or artifacts updated: claude-progress.md (this entry).
- Known risk or unresolved issue: none for the release; mobile game touch flight remains keyboard-only by design.
- Next best step: whatever the user picks next; `./init.sh` remains the baseline.

### Session 003

- Date: 2026-10-04
- Goal: Inspect the latest Braga interface work and complete its keyboard interaction behavior (braga-010).
- Repository evidence: fetched origin; HEAD and origin/main both 71115b0 (0 ahead / 0 behind). Latest five commits are harness/CI changes. The search, atmosphere, callout, streetscape and game work was already present as uncommitted edits and new files.
- Reproduced before fixing:
  - Pressing W in Atmosphere put KeyW into the flight input.
  - ArrowRight in the language selector navigated from the cathedral to Arco da Porta Nova.
- Completed:
  - Main key dispatcher respects consumed events and leaves header/select keys with their controls; Escape still closes the menu from the select.
  - Flight input clears when focus enters an input, dialog, search or menu, preventing held movement from continuing while interacting with controls.
  - Search shortcut is disabled during game mode so it cannot focus the hidden map interface.
  - Added scripts/check-interface.browser.js, a repeatable Playwright CLI regression with failing assertions.
  - init.sh synchronized the lockfile's existing Node >=22 engine metadata.
- Verification:
  - ./init.sh: PASS; npm run verify after code changes: PASS all seven gates.
  - Browser regression PASS at 1440x900 and 390x844 with quality=low; zero JavaScript page errors. Covers search, detail opening, language-select arrows, Escape, focus return, time presets, keyboard flight, focus reset, routes and game entry/exit.
  - Additional PT/RU -> EN switch checks preserved the cathedral deep link and produced the English title.
  - Screenshots: output/playwright/{search,map}-{1440,390}.png.
  - Known existing model warnings: torre-menagem 14%, leonardo-da-vinci 13%; both within the verification tolerance. Build retains its existing large-chunk warning.
- Production evidence: https://braga-3d.com returned HTTP 200, Last-Modified 2026-10-01; HTML uses index-v20MZTRp.js and has no search-input, atmo or callout. This proves the current local redesign is not the production HTML, not that live APIs were verified.
- Acceptance: braga-010 accepted for local desktop/mobile interaction behavior. No claim of a complete production release or physical-phone performance testing.
- Remaining work / risks:
  - Publish and remotely verify the new interface; live APIs were not exercised in this session.
  - Previously documented mobile game free-flight controls are still absent; the existing Go to shard button remains its touch navigation.
  - Existing uncommitted engine, game, generated Braga/Guimaraes data and README changes were preserved. No commit was created because this narrow fix is interleaved with that broader unfinished release; no user changes were stashed or discarded.
- Restart: ./init.sh remains the baseline. Local Vite preview available at http://127.0.0.1:5173/ while its process runs.

### Session 004

- Date: 2026-10-04
- Goal: Finish and ship the discover release (user: "finish and ship").
- Completed:
  - Reviewed the full changeset on `codex/braga-discover-release` (was 0 commits ahead, all work uncommitted): 66 modified + 26 new files; benign config diffs (gitignore, vercelignore, engines metadata, local /api/news shim, discovery check in the gate); tile JSON churn is pipeline output; secret scan clean; `dist/`, `docs/`, `output/`, `.playwright-cli/` stay ignored.
  - `npm run verify` → OK (build, data contract, geo, dimensions, 1:1 fit, traffic, models).
  - Committed as `53b6c20` ("braga-3d: discover release — ...", 92 files, +10275/−352) and pushed to `origin/codex/braga-discover-release` via explicit refspec (no upstream config change, no PR created — not requested).
- Evidence captured: verify OK output; `git log` shows 53b6c20 on top of 71115b0; push confirmed `new branch HEAD -> codex/braga-discover-release`.
- Files or artifacts updated: claude-progress.md (this entry).
- Known risk or unresolved issue:
  - Not merged to main and not deployed; braga-3d.com still serves the old interface.
  - PR creation left to the user: https://github.com/isatimur/braga-3d/pull/new/codex/braga-discover-release
- Next best step: open the PR, merge, deploy to Vercel, then remotely verify the live interface and APIs.

### Session 006

- Date: 2026-10-05
- Goal: Repair the history in a separate worktree and fix deploy hygiene.
- Repository evidence: local `main` (ff52a90) was 2 ahead and 3 behind `origin/main` (bd15fdc). The working tree had 70 uncommitted paths; every one is byte-identical to `origin/main` (the discover release was committed from that tree), so none is new work.
- Completed (branch `repair/sync-origin`, worktree `~/Dev/braga-3d-sync`, built on `origin/main`):
  - Cherry-picked "stop tracking Guimarães" (modify/delete conflicts on `data/guimaraes/*` resolved as deletion) and the session 005 log (progress-log conflict resolved to the newer text).
  - `.gitignore` keeps `data/guimaraes/`, `assets/img/guimaraes/`, `cities/guimaraes.json`, `src/models/index.guimaraes.js` out.
  - Known-city allow-list: `vite.config.js` defines `__KNOWN_CITIES__` (build: `VITE_CITIES`, else `VITE_CITY`, else braga; dev: every `cities/*.json`) and copies only those configs into `dist/cities/`; `src/city.js` and `api/_city.js` apply the same list. `?city=guimaraes` now falls back to Braga.
  - `make-og.mjs --pages` now writes `robots.txt`, `sitemap.xml` (home + 30 `/p/` pages), JSON-LD and hreflang on every share page; `index.html` has JSON-LD and hreflang; added `public/favicon.ico` and a branded `public/404.html`.
  - Fit drift: leonardo-da-vinci height 13.3 % -> 5.5 % (house skirt 0.6 m, `heightRel`); torre-menagem 13.7 % documented in its rule note (external stair and crown stand outside the OSM outline).
  - Photos: Commons re-checked (API, categories, geosearch 300 m); no free photo found for leonardo-da-vinci, none new for dmaria-ii (see `data/CREDITS.md`).
- Verification run: `npm run build`, `npm run verify` -> `verify: OK`; `dist/cities/` holds `braga.json` only.
- Known risk or unresolved issue: not deployed; the Vercel project must not set `VITE_CITIES` to include other cities. Engine port plan is in `/tmp/review/engine-port-plan.md`.
- Next best step: adopt the branch (see `/tmp/review/braga-history-fix.md`), push, deploy, then curl the checks listed under braga-011.

### Session 007

- Date: 2026-10-06
- Goal: Port the guimaraes-3d engine waves 6-8 and the porto-3d perf governor into `repair/sync-origin` (plan: `/tmp/review/engine-port-plan.md`). Nothing is deployed.
- Finding that changes the plan: Braga's `facades.js`, `buildings.js`, `buildings-ms.js`, `nature.js`, `water.js` and `life.js` predate guimaraes wave 5 (the plan's "conflict hunks" are mostly missing wave-5 code, not Braga edits). A three-way merge against wave 5 therefore pulls in wave-5 features Braga never had. Each step ported only what its wave added.
- Completed, one commit each (all green: build, verify, check:fit, check:traffic 100 %):
  - Relief (`terrain.js`, `tile-worker.js`, `scene.js` createGround uses `groundMeshAt`). The Penha scarp is opt-in (`createTerrain(..., { scarp })`), off for Braga.
  - Crowd (`people.js`; `life.js` market hook gated on `LIFE.market.stalls`, which Braga lacks, so no market crowd yet).
  - Moving water (`water.js`, fountain splash rings, mist and side arcs in `life.js`, `debug.water.seek/resume` in `main.js`). Weirs left out (no data, and they need wave-5 `sampleLines`).
  - Vegetation (`nature.js`, `leaves.js`, `seasons.js`): chestnut, plane, poplar, willow, reeds along `river|stream` lines, hedgerows, meadows, per-species timing. Penha terraces, boulders and altitude pines not ported. `VALLEY_Y` is 10 for Braga.
  - Governor (`main.js`, `effects.js` `setPostLevel`, `tiles.js` `setBudgetScale`). Pauses during intro, tour, cinema, story and the game; the fx toggle stays the master switch. `__braga.setGovernorLevel(0..3)` forces a level.
  - Sky lift (`scene.js` morning and sunset presets), scaled to Braga's brighter base values.
- Blocked: building typology (`facades.js`, `buildings.js`, `buildings-ms.js`). Replacing the three files with guimaraes `eb39ba1` was denied by the auto-mode classifier, so I did not retry. To do it, review and run from the worktree: `for f in facades buildings buildings-ms; do git -C ~/Dev/guimaraes-3d show eb39ba1:src/$f.js > src/$f.js; done`, then change the `[guimaraes]` log tags back to `[braga]` (two files) and run the gate. Expect the wave-5 street detail (balconies, shutters, awnings, arcades, cornices, chimneys, dormers) to arrive with it.
- Pending by request: road surfaces, forecourts and gardens (need authored grounds), city buses.
- Frame stats (1280x800, 60 fps): overview 248 -> 245 calls; Praca da Republica 235 -> 255 calls (+8.5 %), Bom Jesus 157 -> 171 calls (+8.9 %); triangles within +-2 %. The machine was heavily loaded at the end (load average over 60), so later fps readings of 30 were the governor reacting, not a regression.
- Known risks: the unmerged `~/Dev/braga-3d` working tree was not touched; `tile-worker.js` still scatters only species 0..8 by the new mixes without the river rule; `LAND_PX` stays at 64.

### Session 008

- Date: 2026-10-06
- Goal: port the porto-3d real-time weather fix (`ed0db10`) to Braga.
- Done: weather states `drizzle` and `downpour` (the old full `rain` dials) added, `rain` is now moderate; `weatherFromCode` picks the state by WMO code and precipitation; menu, preset popover (`index.html`) and guide labels list the new states; `"default_live": true` in `cities/braga.json` turns live mode on for first visits (`braga-live`, `#live=0`, `#weather=` and `#time=` still win).
- Verification: `npm run build`, `npm run verify` green; headless fresh visit shows live badge (18 deg, thunderstorm) that matches Open-Meteo; one screenshot per state (clear, partly, overcast, drizzle, rain, downpour, fog) is distinct and ordered by intensity.
- Known gap: thunderstorm (WMO 95+) still maps to the moderate `rain` state, as in Porto.

### Session 009

- Date: 2026-10-13
- Branch: `engine-port-perf` (on top of the perf port 9b9bbb8). Nothing is pushed or deployed.
- Goal: streets in the streamed ring (braga-013), ported from porto-3d `6cd058b`.
- Cause: `tile-worker.js` read every tile v2 street record `[kind, hw, flags, ly, pts, j]` as v1, so every point was NaN. The ring had no ribbons, no lines and no tree occupancy (all 13,357 records in `data/tiles` are v2).
- Done: v2 decode with a v1 fallback; tunnels dropped; bridges on a straight deck never below the ground; near-LOD ribbons in the building mesh, no service roads or tracks, none in the far LOD; ribbon quads and line segments merged within tolerance. In `tiles.js`, ring rivers and primary lines join the core's line geometry (no glow out there), and the secondary lines get one body-only line mesh in place of the old ring river line.
- Frame stats (1440x900, class XL, headless): overview 220 -> 220 calls, +1.9 % triangles; two ring poses +8 and +9 calls (tile meshes with streets pass culling more often), +1.6 % and +1.0 % triangles.
- Verification: `npm run verify` OK.
- Loader (porto-3d `4ba38a6`): after 12 s on the loader, a slow-connection hint and a Lite mode button. Braga has no lite scene (`src/lite/` is not ported), so the button reloads with `?quality=potato`: the full scene at class P. In Braga today that is the Low build (phone module budgets, no post-processing) plus: no sun shadows, DPR capped at 1, a smaller tile and tree radius near the ground, half the label and simulation rates. The `trees`, `cars` and `people` fields of the class table are not read yet, so Potato and Low draw the same overview (215 calls, 1.41M triangles, class P vs S, headless). `perf.js` saves that choice in `braga-quality`, so later visits stay on Potato until the quality menu or `?quality=auto` changes it. Checked on the build with the bundle held 16 s: hint and button at 13 s, the click reloads at class P (`reason: url`).

### Session 010

- Date: 2026-11-05
- Goal: first mobile-usability improvement toward making Braga 3D stand out among browser-based city maps.
- Finding: Azulejo mode had touch buttons for abilities and flying to a shard, but free flight still required a keyboard.
- Done locally: added a touch directional stick and hold-to-climb/descend buttons; touch axes combine with keyboard flight input, and blur/game exit clear the controls. Added Portuguese and English labels for the new controls. Tracked as braga-014, still in progress.
- Verification: `npm run build` passed. The full repository verification gate and touch-device interaction checks were not run in this turn; braga-014 remains in progress until those checks pass.
- Files updated: `src/fly.js`, `src/game-hud.js`, `src/game.js`, `src/locales/ui.js`, `src/main.js`, `src/style.css`, `feature_list.json`.
- Next step: run `npm run verify` and the documented browser checks at portrait and landscape phone sizes, then tune the controls from the result.

### Session 011

- Date: 2026-11-07
- Goal: improve first-visit loading while continuing the mobile controls work.
- Finding: the Azulejo game, story mode, and development-only talking guide were all bundled into the initial app entry even though they are opened only on demand.
- Done locally: those modules now load dynamically when requested. Added a request token so a slow mode import cannot start after the user switches to another mode, and added translated load-error messages.
- Build result: `npm run build` passed. The entry chunk changed from 1,239.25 kB / 427.86 kB gzip to 862.61 kB / 335.70 kB gzip. The shared Three and geometry chunks are still eagerly preloaded, so the full initial module graph is about 7.4 kB gzip smaller; game (11.91 kB gzip), story (3.76 kB), and guide (6.71 kB) are separate chunks and are deferred on ordinary visits. `git diff --check` passed.
- Browser checks for `#game`, `#story`, `#cinema`, mode switching during a load, and `?guide=1` remain pending. No production deploy was made.
- Files updated: `src/main.js`, `src/locales/ui.js`, `feature_list.json` (alongside the braga-014 mobile-control changes).
- Next step: run the project verification and interaction checks when verification is requested, then continue with the biggest remaining visitor-facing gap.

### Session 012

- Date: 2026-11-15
- Branch: `feat/touch-and-lazy-modes`, merged into `main` with `--no-ff`. Nothing is pushed or deployed.
- Goal: run the pending browser checks for braga-014 and braga-015, fix what fails, commit.
- Method: headless Chromium (playwright-core) against `vite preview` of the production build; phone sizes with touch emulation and CDP touch events. "Before" is a build of `84321c5` from a temporary worktree. Emulation only, no physical phone.
- Passed:
  - `#game`, `#story`, `#cinema` open with no console errors at 1440x900, 390x844 and 844x390.
  - A plain visit fetches no game, story or guide chunk. `?guide=1` loads the guide.
  - With the mode chunk held 3.5 s: game->cinema, game->story, story->game, story->cinema never start the stale mode.
  - Game at 390x844 and 844x390: the stick moves the camera (forward, strafe), climb and descend work, stick plus climb work with two fingers, release stops the drone, blur and game exit clear the input, a new game starts with clear input. No key is needed for free flight.
  - The opening view without a mode matches the `84321c5` build at all three sizes (same camera, same DOM layout, screenshots compared).
- Fixed (found by the checks):
  - `src/style.css`: in portrait the descend button sat on the clue panel. The controls now sit 196px above the bottom and the clue panel takes the full width (its `left: 50%` had capped it at half the screen). In landscape up to 900px wide the panel starts right of the controls and stops before the action column. Checked with every clue in EN, PT and RU at six phone sizes.
  - `src/game-hud.js`: blur cleared the flight input but left the knob off-centre; blur and a hidden tab now reset the stick and the lift buttons.
  - `src/main.js`: `__braga.story` stayed null after the lazy load. Escape, opening a place or a route, or a hash without a mode during a slow import let the mode start later; `cancelModeLoad()` now drops the pending request. The mode writes its hash again after it starts.
- Still open:
  - After a failed import, a second try in the same page does not refetch in Chromium (the browser keeps the failed module). The toast shows and the map stays usable; a reload recovers. The feature text no longer claims recovery.
  - Older than these features, not changed: the compass covers the mute/help (portrait) or echo/mute (landscape) action buttons in the game; at 932x430 the clue panel overlaps the action row (same at `84321c5`).
  - Not explained: early in the session the desktop game lost `#game` from the address (empty hash, or `#weather=drizzle`) while live weather was drizzle. Later runs on this build and on `84321c5`, with real and with mocked drizzle weather, kept `#game`. The game itself ran in every case.
- Verification: `node --test scripts/*.test.mjs` passed; `npm run verify` passed.
- Evidence: screenshots and the check script (`check.mjs`) are in `/tmp/braga-touch/`; they are not in the repository.
- Next step: decide on a deploy; then the compass and action-button overlap in the game on phones.

### Session 013

- Date: 2026-11-16
- Branch: `feat/discover-route`. Nothing is pushed or deployed.
- Goal: a guided history route for a demo to the tourism office, schools and culture bodies (braga-016).
- Done:
  - `src/quest.js` (lazy chunk, with `src/quest.css`), `src/quest-progress.js`, `data/quest.json`. Entry: Menu > Modes > History route, or `#quest` (demo link `https://braga-3d.com/?lang=pt#quest`). The id is `quest`, because the left panel already has a «Discover» view.
  - Stops, in time order: Termas Romanas do Alto da Cividade, Sé de Braga, Arco da Porta Nova, Palácio do Raio, Bom Jesus do Monte. Every history, answer and visit line is a verbatim excerpt of the place card in that language; `scripts/quest.test.mjs` checks it, and checks that visit lines carry no opening hours.
  - `src/main.js`: the mode joins `startMode`, `applyHash`, the intro deep-link rule, the key dispatcher, map clicks, label clustering, the governor pause and the search block. Its stops win the label declutter while it runs.
  - `src/locales/pt.js`: Palácio do Raio year 1752–1755 -> 1752–1754, as its own text and the ru/en data say.
- Verification: `node --test scripts/*.test.mjs` 16/16; `npm run verify` OK. Browser checks with `/tmp/braga-discover/check.mjs` (headless Chromium, `vite preview` of the build): the full route at 1280x800 and 390x844 in pt and en, and behaviour checks (no chunk on a plain visit, menu entry, focus and Tab, inert map chrome, fly keys off, map clicks off, Esc restores the map, resume and start again, place card from the end, reduced motion cuts, Esc during the data load).
- First load: entry JS +1,665 bytes (+475 gzip); CSS and HTML unchanged.
- Known limits: the route keeps the visitor's light. Live mode (the default) follows the real sun, so at night the stops are dark; a forced preset would switch live mode off for good, so the route does not set one. Not checked on a physical phone or with a screen reader. The overview hides some stop labels where they collide. (Session 014 replaced this light rule.)

### Session 014

- Date: 2026-11-16
- Branch: `feat/quest-round-2`, merged into `main` when the checks pass. Nothing is pushed or deployed.
- Goal: history routes, round 2 (braga-017).
- Done:
  - Daylight: `src/live.js` `hold()` pauses the real sun and weather and keeps a preset from leaving live mode, with no storage write. `src/quest.js` keeps the visitor's time, live mode and weather, shows `day` and `clear`, and restores them on exit; `main.js` `currentHash` uses `quest.heldLight`, so the URL never carries the override; `deferLayers` calls `quest.lifeReady()` when life.js arrives during a route; it puts day and clear back at once, since life.js sets the live sun and saved weather at once (a browser check forced this order and first saw a night and rain flash, now gone). A `time=` hash edit during the route is the visitor's and stays.
  - Retry: `src/quest-progress.js` v2 save `braga-quests-<city>` (per route id, every pick kept). The round-1 save `braga-quest-<city>` is read once into `two-thousand-years`; an old wrong answer becomes a plain stamp.
  - Routes: `data/quest.json` `routes[]`; chooser; `#quest` (chooser, the only route, or the route in progress) and `#quest=<id>`. Second route `old-town-on-foot`: Biscainhos, Arco da Porta Nova, Sé, Santa Bárbara (the old archbishops' palace is the same landmark), Torre de Menagem.
  - Text version: `scripts/route-pages.mjs`, run by `make-og.mjs --pages`, writes `public/route/`; sitemap; verify step «route pages»; links from the intro, the chooser and the no-WebGL notice.
  - Events: `src/events.js` `emit()` -> `p3d:event` on window; fired from the route.
- Verification: `node --test scripts/*.test.mjs` 27/27; `npm run verify` OK. Browser checks with `/tmp/braga-quest-2/check.mjs` (sections light, late, retry, flow, behave, text; `run-all.sh` runs them on the build served by `vite preview --port 4874`): 273 checks pass, no console errors; screenshots in `/tmp/braga-quest-2/`.
- First load against round 1: entry JS +647 bytes (+267 gzip), CSS +75 (+22 gzip), HTML unchanged. Lazy: quest JS 15.1 kB (6.5 kB gzip), quest CSS 8.2 kB, data/quest.json 45.0 kB (13.5 kB gzip).
- Behaviour to know: while a route runs the hash also carries the visitor's own light (for example `#quest=old-town-on-foot&time=live&live=1`), never the daylight override. A `#quest` hash edit while a route is open goes back to the chooser.
- Known limits: story, cinema and the game still appear to end live mode on exit (read in the code, not tested). A `#quest&live=1` link loses `live=1` (older: `startMode` rewrites the hash before life.js reads it). The menu label is still «History route» and its title says «five places, five questions». Not checked on a physical phone or with a screen reader.

### Session 015

- Date: 2026-11-17
- Branch: `feat/quest-task-types`, merged into `main` when the checks pass. Nothing is pushed or deployed.
- Goal: history routes, round 3: task types, so the route uses the 3D map (braga-018).
- Done:
  - Task model: `src/quest-tasks.js` (types, the answer token of each, a shape check used by the route and the test). Each stop in `data/quest.json` has one `task` with a stable `id` and a `type`; options and sequence items have ids. Types: `multiple_choice`, `true_false`, `find_on_map`, `sequence`, `visual_detail`.
  - Routes: two-thousand-years = Termas (multiple choice), Sé (true/false, true), Arco da Porta Nova (find on the map), Palácio do Raio (multiple choice), Bom Jesus (sequence 1373/1629/1784/1882). old-town-on-foot = Biscainhos (multiple choice), Arco (true/false, false), Sé (find on the map), Santa Bárbara (sequence 1112/1336/1866/1934), Torre de Menagem (visual detail: the battlements). Stop order unchanged. Where a sequence stop's history lines held the dates, other lines of the same card replace them.
  - Find on the map: the camera shows the candidates (the route's stops and neighbours) as «?» markers; a click on a model, pin or marker picks (`main.js` asks `quest.pickable`, `landmarks.js` `pick(raycaster, only)`); a wrong pick names the place; after two, the place's marker pulses (a still ring with reduced motion); the card lists the same candidates as buttons. The history text waits until the place is found, then the camera goes to it. Every screen change, Esc and exit end the picking.
  - Progress v3 (`src/quest-progress.js`): tries by task id as id tokens, stamps by stop. The round-2 save (option indices) and the round-1 save migrate through `legacy.v2` in the data: every stamp stays, a kept question keeps its tries.
  - Events: `quest_step_completed` carries `type` (seven keys now).
  - Text pages: the intro's task sentence is left out, as the question sentence was.
- Verification: `node --test scripts/*.test.mjs` 37/37; `npm run verify` OK. Browser checks on the build served by `vite preview --host 127.0.0.1 --port 4874`: `/tmp/braga-quest-3/run-all.sh` runs `check.mjs` (flow: both routes, every stop solved by click, tap or keyboard, wrong then right, 1280x800 and 390x844, pt and en, events with the type; find: a real canvas click and a label click, a non-candidate click, the hint, a reload in the middle, Tab and the list, Esc in the middle, reduced motion cuts and a still hint; seq: focus, Tab, a reload after a check; migrate: round-1 and round-2 saves; matrix: multiple choice, true/false and visual detail with reduced motion, keyboard only and a reload in the middle, a sequence cut, the end-screen event, a category filtered out before the route) and the round-2 `check-r2.mjs` sections light, late, behave and text: 559 checks pass, no console errors.
- First load against round 2: entry JS +206 bytes (+101 gzip), CSS and HTML unchanged. Lazy: quest JS 24.2 kB (9.5 kB gzip), quest CSS 11.0 kB, data/quest.json 54.4 kB (16.2 kB gzip).
- Known limits: the find-on-map view is wide on a phone (the models are small; the markers and the list carry the task). The visual detail rests on one model (the keep), checked by eye in screenshots. Not checked on a physical phone or with a screen reader.

### Session 016

- Date: 2026-11-17
- Branch: `perf/visible-only` from `main` 08ce468. Not merged, not pushed, not deployed.
- Goal: port porto-3d perf round 3 ("draw only what is in view", porto `b0b713b..fc5545f`, porto-027) to Braga (braga-019).
- Method: headless Chromium (chrome-headless-shell), **ANGLE on Metal (Apple M1 Max) for every number**; builds served by porto's `perf-serve.mjs` (brotli, Vercel cache headers); porto's profiles `desktop-gpu` (1440x900, DPR 2, class XL) and `phone-low` (360x740, DPR 2, 6x CPU, Fast 3G, Mali-G52 string: class S). Views uncapped, governor pinned at 0, `#time=day&weather=clear&live=0`. Main and the branch measured in turn. The machine was shared (load average up to 28): frame times move between runs; draw calls and primitives do not. Scripts in `/tmp/braga-perf/bench/` (not in the repository).
- Done, one commit each:
  - `21e7d36` road cells: `src/cell-runs.js` (porto's, plus an explicit geometry), `roads.js` `prepareCells`/`updateCells`, `main.js` `cullCells()` before each render and the sort after `ready`, one object per idle slot; the postcard culls for its own aspect (`share.js` `beforeRender`). Braga adaptation: `tiles.js` joins the ring's streets to the core's primary (and water) line by giving it a new geometry; such a line draws whole, as before (cell-runs.js; two new tests). Ten road objects are culled.
  - `6c50a52` bounds: `src/bounds.js`; near tree species (`nature.js` partition) and street furniture (`streetscape.js` fillLayer) get the bounds of their ring instead of `frustumCulled = false`; an empty tree species is hidden. Braga has no tram rails.
  - `a3e2864` early route card: a `#quest` link fetches `quest.js` and `quest.json` with the map's data; the card opens once the landmarks exist; `attach()` hands it the rig, the skyline and the UI hooks. Braga builds the rest of the scene and the UI in one task after the landmarks, so `start()` yields two frames there on such a link. A find-on-map task opened early answers from the card's list (no map labels exist before the first full frame); after `attach()` its labels and the canvas pick again (`pickLabels`). The visitor's time waits behind the route's daylight (`holdTime`, the `applyHash` guard).
- Numbers, main -> branch (main-pass primitives; calls):
  - desktop-gpu: overview 2.04 -> 2.05 M (242 -> 241 calls, shadow 14 -> 2); old town 2.46 -> 2.10 M (151 -> 166); Bom Jesus 1.71 -> 1.11 M (96 -> 97); route stop (Arco) 1.99 -> 1.29 M (102 -> 109); old town at night 2.00 -> 1.37 M (108 -> 119). p50 unchanged within noise (pixel-bound).
  - phone-low: overview 1.53 -> 1.26 M (126 -> 129); old town 1.82 -> 1.19 M (105 -> 110); Bom Jesus 1.30 -> 0.60 M (74 -> 72); route stop 1.79 -> 1.04 M (96 -> 91); night 1.63 -> 0.88 M (86 -> 83).
  - Route card on `/?lang=pt&intro=0#quest=old-town-on-foot` (two interleaved runs): desktop 2.67 / 2.72 -> 2.26 / 2.34 s; phone-low 27.3 / 29.0 -> 20.5 / 21.8 s. First frame, interactive and ready unchanged. KB until the card 1307 -> 1184..1310.
  - The cell sort after `ready`: 36 ms on the desktop, 175 ms at 6x CPU in all, tasks of 50 to 90 ms; it ends 0.4 s (desktop) and 3 to 4.5 s (phone-low) after `ready`. Long-task time in the 9 s after `ready` on phone-low: main 2758 / 3027 ms, branch 2092 / 3099 ms (a 1.6 to 2.0 s task after `ready` is in both builds).
  - Entry JS +7.7 kB (+2.8 kB gzip); quest chunk +0.5 kB.
- Look: culled against whole in one JS task (`measure.mjs exact`: the frame drawn 8 times culled and 8 times with the roads whole and `frustumCulled = false` on the trees and furniture): 48 poses at desktop size and 48 at phone size (six spots, 45 degree steps, the ring view included): identical on every pixel that is stable across the 8 draws of its mode. The unstable pixels (tens to a thousand per frame) lie on z-fighting kerb edges and differ between two culled draws as well. Postcards at 9:16 and 16:9: roads to the frame edges, the only differences are distant streamed buildings.
- Checks: `node --test scripts/*.test.mjs` 45/45; `npm run verify` OK (10 steps); `/tmp/braga-perf/bench/qcheck.mjs` 45/45 (early card on desktop and phone-low, find-on-map answered from the card before the first full frame and by a label tap and a canvas click after it, `&time=night`, Esc while early, `?quality=potato`, `#quest` chooser, the menu path, console clean); the round-3 quest suite of Session 015 (a copy in `/tmp/braga-perf/q3/`) 559/559 on the branch build (flow 388, find 26, seq 4, migrate 9, matrix 38, light 50, late 8, behave 14, text 22). On `perf-serve.mjs`, which has no `/api`, nine "console clean" checks fail on the `/api/news` and `/api/adsb` 404s; on `vite preview` (as in Session 015) they pass. Game, story chapter 2 and route stop screenshots of main and the branch match (differences: streamed buildings and moving pins).
- Known limits: the tree bounds rarely cull in the main view (the camera is inside the ball around it); their gain is the hidden empty species and the shadow pass. The core primary line draws whole once ring tiles show (about 76 k primitives at Bom Jesus); porto's separate ring lines in `tiles.js` would fix it (+1 to +2 calls in ring views, no round caps on far primary lines). The early card gains less than in Porto because Braga builds its landmarks after the roads and buildings. Not checked: physical phones, other GPUs, Safari, Firefox.

### Session 017

- Date: 2026-11-18
- Branch: `ux/route-mobile-pass` from `main` 85d978d. Not merged, not pushed, not deployed.
- Goal: a mobile and UX pass on the history routes (braga-020). Bar: a tourist on a phone, in the street, one hand, sunlight.
- Method: headless Chromium (ANGLE Metal) and WebKit, the production build on `vite preview`, outside requests blocked. Each route walked whole (chooser, intro, every stop with a wrong and a right answer, end, leave) at 320x568, 375x667, 390x844, 412x915, 844x390, 768x1024 (touch) and 1280x800 in pt, en and ru; WebKit at 390x844 en, 320x568 ru, 844x390 pt. Measured: boxes against the viewport, hit areas, computed font sizes, CSS contrast, pixel contrast over photos and the map, each find-on-map marker (shown, on top, size, overlap). Scripts in `/tmp/braga-route-pass/tools/` (not in the repository).
- Found and fixed, one commit each:
  - `bf0f8ac` find on the map: the hidden header (opacity 0) still muted the labels under its parts; 3 of 7 «?» markers were gone on most phones, 4 of 7 at 320x568, the place itself and its hint among them. `body.is-quest .topbar > * { display: none }`; markers 30x26 -> 44x44 px.
  - `a3d2196` a phone on its side (844x390) got a bottom sheet: 106 px of text, 63 px on a find task (no question, no list), over a 164 px strip of map. Now a full-height card on the left; `quest.js` frames the map to its right (`side` media query). Under 400 px wide the two buttons share one row.
  - `c6dde23` 44 px targets (close 34, buttons 42, list 40, arrows 40, links 24-28 px), 12 px text (kicker, labels, credit, sources were 10.5-11.5 px), `--text-3` 4.1:1 -> 5.4:1, the photo credit over a bright photo.
  - `b37b7bd`, `0bc9db0` the verdict stays in view (a solved sequence and a 320 px answer scrolled «Right!» away); only the text box scrolls (scrollIntoView also scrolled the card and hid its head); a find task's question shows on a short sheet.
  - `12af4cc` a two-word route title keeps both words beside the stamps under 400 px. `c055d34` the hinted marker lies over a tried one.
  - `dab7774` text pages: language and back links 18 -> 44 px tall, map button 41 -> 45 px (pages regenerated, no text changed).
- Checks: `node --test scripts/*.test.mjs` 46/46 (new: quest.css targets and text sizes; red on the old stylesheet); `npm run verify` OK. New `scripts/check-route-mobile.browser.js` (playwright-cli run-code): fails on main, passes on the branch in Chromium; in WebKit every size check passes, the run ends on an aborted `buildings.json` fetch that WebKit reports as a page error when the check navigates away. Route matrix after: 0 card targets under 44 px, 0 texts under 12 px, 0 CSS contrast failures, 0 hidden markers, every target tap lands, every verdict in view, console clean (24 runs). Reload and rotation checks 17/17. The round-3 suite of Session 015 (copy in `/tmp/braga-route-pass/q3/`): 551/559; the 8 failures are one find step in the phone flow whose «click a wrong place's building on bare canvas» precondition no longer holds: a 44 px marker now covers that building's centre.
- Open decision (owner): with 44 px markers, a marker can cover a neighbour's building. 2 of 14 candidate buildings' centres lie under another place's marker at 390x844, 5 of 14 at 320x568, 1 of 14 at 1280x800. On «The old town on foot» at 320x568 the target itself is covered: one real tap on the Sé's building centre picked Arco da Porta Nova («Not this one»), so a visitor who taps the building as the prompt says loses the gold stamp (`/tmp/braga-route-pass/fixed/tap-building-320x568.jpg`; at 390x844 the same tap is right). Before the branch that building took the tap, but the Sé's own marker and its hint did not show at all. Options: smaller markers on narrow phones, 44 px only for a coarse pointer, or a pick that prefers the model under the finger; none was chosen here.
- Known limits: A reload lands on the route's intro with «Resume (n of 5)», not on the stop (existing design). Text page route titles (27 px) and source links (20 px) stay small. No `viewport-fit=cover`, so safe-area insets are 0 (Safari letterboxes). Not checked: a physical phone, sunlight, a screen reader, Firefox.

### Session 018

- Date: 2026-11-18
- Branch: `feat/layers-and-loading` from `main` 20547c0, `main` merged in at cb3f93f (place card icon buttons, `.vercelignore`; no conflict). Not merged, not pushed, not deployed.
- Goal: port lisboa-3d's layers and loading status (its Sessions 003 and 005, final state 805a229) to Braga (braga-021).
- What the visitor gets: a «Map layers» panel (menu, or «Layers» in the pill) with four layers: the ring of tiles around the centre, the Microsoft buildings, street level (calçada, lamps, people, terraces, signs) and aircraft and TUB buses. Each row shows its size (measured from `dist/` into `data/layers.json`) and its state. A layer that is off is never requested. A status pill under the header counts the ring and MS tiles of the current camera move together («Loading this area… 3 of 6»), then says «Area loaded», or «Map areas that failed to load: n» with Retry. Presets: Light (no layers) on class S and P, Full on the others. Braga has no photo-texture layer, so Standard equals Full and the panel shows two presets. Every new string is in pt, en and ru.
- Commits: `5ee3526` definitions, manifest and status logic with tests; `95b378b` engine hooks (`tiles.js` `setEnabled` and `begun`, `buildings-ms.js` `begun`, `life.js`, `streetscape.js`); `1b11136` panel and pill; `4096b1a` `scripts/check-layers.mjs`; `27a625d` its panel screenshots wait for the fade-in; `b3300b6` the failed pill on a phone puts Retry and Layers on a second row (in pt, «Zonas do mapa que falharam: 6» beside «Tentar de novo» and «Camadas» had 88 px at 360 px and lost its count; check-layers runs in en only); `d8c9abd` makes `layers-manifest.mjs --check` accept sizes within 1 % or 4 KB (a chunk imports the main chunk by its hash, so any app change moved the live layer by 4 bytes and failed verify).
- Braga differences from Lisbon: `pois.json` stays core (Discovery and the search read it); the live layer also gates `data/gtfs/`; the ring's trees live in `nature.js` and go with the ring; the MS buildings fade in by a clock `main.js` runs while the ring is off; the pill and the panel stay away from the history routes, the game, story and cinema (`body.is-quest` hides the header and puts «?» markers at the top of a phone, so the pill is hidden for a route, not moved); 44 px pill buttons on a touch screen; the line wraps to two rows under 480 px rather than lose its count.
- Checks: `node --test scripts/*.test.mjs` 70/70; `npm run build` OK; `npm run verify` OK (12 steps, new: layers manifest). `scripts/check-layers.mjs` on `vite preview`: five runs in a row at 1440x900 (40/40 each) and at 360x740 (42/42 each), on the final build (after `d8c9abd`); the same counts after the merge, before the pill fix. `scripts/check-route-mobile.browser.js` passes at 320x568, 390x844 and 844x390 in Light, Full and the class default (Light). A modes check (`/tmp/braga-layers/tools/modes.mjs`, not in the repository) at 1440x900 default and 360x740 Light and Full, 22/22 each: both routes open, the route card shows before the scene is ready on a `#quest` deep link, `#game`, `#story` and `#cinema` run with the pill hidden and the panel refused, the place card opens with its two icon buttons, road lines are culled by cell, GTFS buses run with live on (89 running, 80 routes) and are not requested with live off, `?guide=1` loads its chunk, no console errors.
- Measured on the phone-low profile (360x740, DPR 2, CPU 6x, Fast 3G, class S; brotli server; two runs each, branch built before the merge): main 2.43 MB in 38 requests, ready 25.4-28.1 s, network quiet at 30.7-33.6 s; branch Light 1.96 MB in 24 requests, ready 24.8-25.7 s, quiet at 25.3-26.2 s; branch `?layers=full` 2.43 MB in 36 requests, ready 25.3-25.6 s, quiet at 30.4-32.9 s. The optional layers load after ready, so ready does not move beyond noise; Light saves 470 KB (19 %) and ends the downloads 5-7 s sooner. Saved: MS 273 KB, live 139 KB (GTFS 127 KB), street 42 KB, ring 16-22 KB in the first view.
- What a phone visitor loses by default (screenshots `/tmp/braga-layers/views2/`, three views on main and Light): the Microsoft buildings (whole blocks in the eastern districts), the calçada on the squares (Praça da República shows bare ground), people, café terraces, lamps and shop signs, the ring beyond the centre, aircraft and buses. Landmarks, OSM buildings, roads, routes and the place card stay.
- Frame cost in the same three views (class S, main -> Light): old town 99 -> 88 draw calls, 0.95 -> 0.84 M triangles; east 93 -> 83, 0.92 -> 0.88 M; overview 143 -> 132, 1.25 -> 1.20 M. Light draws about 10 % less, not more than that.
- Pill and languages: the failed line and the longest loading line show whole in pt, ru and en at 360x740 and 320x568 (`/tmp/braga-layers/tools/pill-lang.mjs`); the panel opens in each language with no clipped text (at 320x568 it scrolls).
- Open decision (owner): Light on phones drops the MS buildings, which Braga's suburbs depend on, and the calçada of the central squares. Street level is 42 KB. Options: keep the Lisbon rule; or make the phone default Light plus street level, or plus MS; each needs a frame-time check on a weak phone, not only bytes.
- Known limits: the pill is hidden during a route, so a visitor whose ring tiles fail mid-route sees no Retry until the route ends (the tiles retry three times on their own). The measurements count transfer; the profile's competing GPU load was not applied; ring tiles come through a worker the throttle does not reach. Not checked: a physical phone, Safari, Firefox.

### Session 025 (2026-11-25, walk shadows at half rate; braga-030)

- Port of porto-033. `renderer.shadowMap.autoUpdate` is off; `atmosphere.update` fits the shadow camera and sets `needsUpdate` every `shadowEvery` frames (walk 2, else 1); `share.js` asks for a shadow update before each postcard draw.
- /play, 4 s walking, governor level 0 (`/tmp/porto-live/gpu-b.mjs`): average main-pass triangles 3,303,499 live → 2,873,235 on the branch; draw calls 265.1 → 223.3. The map at /: 241 shadow passes in 242 frames.
- Screenshots viewed: `/tmp/porto-live/braga-walk-local.png` against `braga-walk-live.png` (same shadows at the Arco da Porta Nova start), `braga-map.png`.
- `npm test` 92/92, `npm run verify` OK, `scripts/check-walk.mjs` all passed.
- Plan for the next steps (walk-mode LOD, far plane, shadow casters by walker distance): `concepts_brief.md` in the repo root (not committed; reviewed by seven reviewers).

### Session 024 (2026-11-24, walk polish and a lighter street level; braga-029)

- Branch `fix/walk-polish`. Owner asked: "continue improving the whole experience", then "really slow on my laptop".
- Solid furniture on /play: `walk.start()` read the street layer once, before it arrived, so seats and furniture never joined the collider (solids 0). `readStreet()` now runs with the surface re-read until the street object is in, and a walker or a scooter rider inside a new obstacle steps to free ground. Measured: solids 0 -> 4235, seats 0 -> 2159 within 4 s.
- Night haze: it came from the bloom over shop windows that filled the street frame (gone with `?fx=0`). At street level the bloom is weaker, tighter and has a higher threshold (`effects.update(..., street)`); lit windows within ~40 m are dimmed and a shop window's light follows its room (shelves, ceiling, woodwork). The overview at night is unchanged (beyond 60 m the dim factor is 1).
- Scooters: each one is parked along the longest open line through its spot, not along the district heading.
- Frame cost at the walk start (1440x900, DPR 2): 4.01 M -> 3.35 M triangles. The instanced crowd drew ~1100 people (each twice with the shadow) within 600 m although houses hide all but the near streets; at street level (camera under 15 m) the crowd now lives within 300 m with 30 % of the walkers (same density). With the CPU slowed 4x, frames were ~33-50 ms and mostly CPU (three.js render loop, matrix updates); the build skips the shader error check (sync wait on each new program). The real cause on the owner's laptop is not measured.
- Checks: 92/92 unit tests; `check-walk` all passed; `npm run verify` OK; mission bot won guitarra 60/110 s, pasteis 92/130 s, corrida 180/240 s with the furniture solid; day and night screenshots viewed.

### Session 023, part 6 (2026-11-24, walk through the Arco da Porta Nova)

- Owner (screenshot at the arch): "I cannot pass through". The arch's landmark outline (8 x 3 m across the street) was one solid block in the walk collider. Now `gatePiers()` (`src/walk-collide.js`) keeps only the two piers (the outer quarters of the long side) for ids in `GATES` (`src/main.js`, only `arco-porta-nova`); the middle half is the passage.
- Proof: `/tmp/arch.mjs` on braga-3d.com before: the middle is blocked, the walker stops 1.8 m short in both directions; on the served build after: the middle is free, the walker passes it westward and eastward; screenshot viewed (the walker between the piers). New unit test (a turned gate: piers block, the passage is free, a walk through it does not hit); 92/92 unit tests; `check-walk` all passed; `verify` OK.

### Session 023, part 5 (2026-11-24, the crowd as models; missions that can be won)

- Owner: "make the crowd models like the mission characters" and "work the obstacles so we can pass; now the missions are nearly impossible"; then "I cannot reach Amélia".
- Crowd: eight new passers-by (Higgsfield `gpt_image_2_6` -> `meshy_v7_image_to_3d`, 6k triangles, "Casual_Walk"; 512 px WebP; 0.55-0.64 MB each, 4.7 MB in `assets/characters/3d/crowd/`; about 600 credits, balance 1706 after). `src/crowd-models.js`: 4 clones of each (SkeletonUtils), a person within 35 m of the camera borrows one of its kind (adult, child, elderly, shopper; the least-used model first) and returns it when far; walk clip speed follows the person's speed; a standing person plays the walker's idle clip; seated people and cyclists stay instanced. Loads once the view is close (`camDist < 40`), never in lite. `src/people.js` skips the instanced figure for a person drawn as a model. `fitToHeight` and `inPlace` are now exported from `src/character-model.js`.
- Obstacles, measured (grid of `walk.free`, BFS between mission people): every leg was reachable, but the walkable route is far longer than the straight line and the timers were set by the straight line (pastéis 340 m in 80 s, corrida 700 m in 75 s, chave 860 m in 120 s). Changes in `src/walk.js`: body radius 0.45 -> 0.3 m, scooter 0.6 -> 0.4 m, a seated person's square 0.55 -> 0.3 m, pedestrians give way (radius 0.22 m, a quarter of the overlap undone per frame) and the model passers-by are bodies too; the walk starts on a lane point 2 m from any wall (the camera has room behind). Timers in `src/street-missions.js` follow the route: 130 / 240 / 110 / 180 s. Amélia stood in a niche of the Sé wall: each mission person now stands where it is free all round within 1.5 m.
- Finding: in /play the street furniture and seats never enter the collider (`solids: 0, seats: 0`): only buildings block. Not changed.
- Proof (served build): a bot (`/tmp/mission-bot.mjs`) ran W+Shift along a grid path through the live crowd and won three missions: guitarra 61 s of 110 (Amélia reached), pastéis about 96 s of 130, corrida 173 s of 240. 4-11 passers-by are skinned models near the walker, 88-120 fps under machine load, screenshots viewed; `check-walk` all passed (the pedestrian check now follows the same body for 30 frames: 0.51-0.87 m out); 91/91 unit tests; `verify` OK.
- Not done: chave (scooter) was not played by the bot; seated people are still the simple figure.

### Session 023, part 4 (2026-11-24, textured people: mission characters and the walker)

- Deploy of part 3 found a live 404 on /play: with `cleanUrls` the rewrite target `/index.html` is redirected (308) and never served. Fixed to `/` (plus `/play/`); live /play, /play/ and / return 200; the /play e2e passed on braga-3d.com.
- Owner: "make all people beautiful as on the Higgsfield images". Done for the eight mission characters and the walker; the crowd is not done (see below).
- Pipeline (Higgsfield): each portrait -> `gpt_image_2_6` full length in an A-pose, no props -> `meshy_v7_image_to_3d` (10k triangles, textured, rigged, "Idle" clip). The walker is an original traveller from a text prompt; two Meshy jobs on one drawing give the walk ("Casual_Walk", own clip) and run ("Run_02") clips. All Meshy rigs share bone names, so clips move between models. Files go through glTF-Transform: texture 2048 -> 1024 WebP, `quantize` (KHR_mesh_quantization, no decoder needed). About 0.9 MB per person, 8.4 MB in `assets/characters/3d/`; only /play loads the mission people; the walker (1.2 MB with clips) loads when walk mode starts, on / too. About 390 credits.
- Code: `src/character-model.js` (`loadCharacter(url, heightM, clips)`: fits the skinned box to the height, feet on the origin, faces -z; own clip or idle/walk/run blended by speed with timeScale following the ground speed; hips held in place). `src/street-missions.js` and `src/walk.js` keep the simple figure until the model loads, then swap. The mission beam fades within 6-16 m (it tinted the person yellow).
- Proof (served build): all 8 mission people are skinned models; the walker blends idle 1 -> walk 1 -> run 1 with W and Shift; screenshots viewed; `check-walk` all passed; 91/91 unit tests; `verify` OK; no page errors.
- Not done: the crowd (hundreds of instanced figures in `src/people.js`) is still the simple shape. A route: skinned models for the nearest 20-30 people, instanced figures beyond. The teleport in tests shows a walk frame for an instant (a jump counts as a step).

### Session 023, part 3 (2026-11-24, the /play page and e-scooters)

- Owner: keep the game apart from the map ("maybe under a different domain... you decide"). Decision: not a second repo or domain (it would fork the engine), but its own page on the same build: `braga-3d.com/play` (vercel.json rewrite to index.html; `PLAY` in `src/main.js`). It opens in walk mode at the district's `start` (cities/braga.json: start, headingDeg), skips the intro, and only it loads the street missions. The map at `/` has no missions again. A separate domain can later point at /play without code.
- E-scooters: four parked along the street beside Dona Rosa, Inês, Sr. Armando and Avó Conceição (`scooterMesh()` in `src/street-missions.js`). F rides and gets off; the riding is in `src/walk.js` (`mount`, `dismount`, `riding`; `rideStep`: throttle and brake, steering that bites with speed, reverse, Shift boost, max 30 km/h or 40 with boost, a bump off walls, a chase camera at 6.5 m). Escape or "Go up" while riding leaves the scooter parked. The prompt shows the speed.
- Fourth mission, Grandma's key (Avó Conceição to Rúben and back, 120 s): too far to run, made for the scooter.
- Proof (served build): `/` has no missions; `/play` starts at the arch facing east with missions; mount, 2.5 s of throttle reaches 30.6 km/h, then the scooter hits café tables on Rua do Souto and bounces (steering needed); Grandma's key passed on the scooter (+1175); all four missions pass and a timed-out run fails on /play; no page errors; screenshots viewed. `node --test` 91/91, `check-walk` all passed, `verify` OK.
- Found and fixed: parked scooters faced north into a wall (heading 0); they now park along the street (district headingDeg).
- Not done: cars, chases, wanted levels, a minimap; the walk hint still names the walking keys while riding; one frame shot at the live time of day (no time=day) right after a bump looked washed out in fog, not examined.

### Session 023, part 2 (2026-11-23, street missions)

- Asked for (owner): game action in the street "like GTA VI", and generated Portuguese faces, including Cristiano Ronaldo, a former president and the mayor of Braga. Declined: a copy of GTA VI (only the genre's mechanics), and the likeness of any real person (personality rights and defamation risk on a public site). Built original characters instead.
- Characters: eight fictional people of Braga, portraits generated with Higgsfield `gpt_image_2_6` (8 x 0.75 credits), saved as WebP in `assets/characters/` (240 KB in all), credited in `data/CREDITS.md`.
- Street missions (`src/street-missions.js`, `src/street-missions.css`, loaded when walk mode starts in a city with `walk_districts`): each person stands under a gold column of light as a figure (`walk-figure.js`, clothes after the portrait) that turns to the walker; E or the Talk button opens a dialogue with the portrait. Three timed missions: Hot pastéis (Dona Rosa to Sr. Joaquim, 80 s), The academic race (Inês, Rúben and back, 75 s), The forgotten guitar (Sr. Armando: Tiago, then Amélia at the cathedral, 95 s). The next stop is a blue column; the bar shows the goal, an arrow with the distance, the clock. Pass: banner, points (base + 5 per second left), the receiver's thank-you, best score saved in localStorage `braga-street-missions-v1`. Fail: banner when the clock runs out. Events `mission_start`, `mission_pass`, `mission_fail` on the `p3d:event` bus. Texts in pt, en, ru. `walk.position` and `walk.free(x, z)` added to the walk API.
- Proof: `/tmp/mission-e2e.mjs` (pt: near, prompt, dialogue, accept, bar "← 255 m 1:19", passed +690) and `/tmp/mission-all.mjs` (en: all three missions passed, a timed-out run failed, no page errors); screenshots viewed. A person placed inside the cathedral outline was moved: people now look up to 30 m for free ground. `node --test` 91/91, `check-walk` all passed, `verify` OK. Frame time unchanged (8.3 ms p50); draw calls 151 -> 222 in the district (the figures are not merged).
- Not done: driving, chases and wanted levels; voice; a minimap; missions outside the district; a phone check (the Talk button exists, not tried on a device).

### Session 023 (2026-11-23, walk district: Arco da Porta Nova to Rua do Souto)

- Goal (owner): the places are good, the rest is ugly and imprecise at eye height. Prove one street can reach place quality: Rua Dom Diogo de Sousa, from the arch east (OSM line 41.55021,-8.42967 → 41.55052,-8.42661). DGT LiDAR 50 cm is not used: every DGT download needs a signed-in account.
- Root cause of the slabs and steps, measured with a vertical-line surface stack across the street: up to four `street-minor` ribbons overlap at one point (the street, the square, the joins), each at its own way's centre-line height plus its cross slope: 0.44-0.76 m over the ground at one spot, so their edges are 10-30 cm steps. Ribbon quads span a whole way segment and do not bend with the ground near a pad (the arch). The 3 m frontage probes give saw teeth. The coarse ground grid (30 x 25 m in the core) was not the main cause; a finer grid alone changed nothing visible.
- Change: `walk_districts` in `cities/braga.json` (s, w, n, e, stepM). In a district: the ground mesh gets a grid line every 2 m (`withDetail` in `src/terrain.js`) and no microrelief (`paved`); every paving layer drapes on `heightAt` per vertex at one shared lift (`net.drapeY` in `src/road-network.js`, read by `strip()` in `src/roads.js`, frontage and the town plate in `src/streetscape.js`); ribbons are cut into 2 m pieces, the narrower way a few mm over the wider; the town plate is calçada (pattern `sidewalk`) wall to wall and the frontage strips are off. Outside a district nothing changes (one piece per segment, same heights). The test rides on `heightAt.inWalkDistrict`; the district also goes to the tile worker (`tiles.js` init grid).
- Measured (surface stack, local build): at the arch the ribbons 0.46-0.54 m over the ground (before 0.44-0.76); mid-street ribbon 0.49, squares 0.46, plate 0.36-0.42. Cost: ground build +170 ms, pads +75 ms, triangles drawn in the district 2.22 M -> 2.51 M, frame time unchanged (8.3 ms p50, 9.3 ms p95, headless Metal).
- Checks: `node --test scripts/*.test.mjs` 91/91 (two new tests in `terrain-surface.test.mjs`); `scripts/check-walk.mjs` all passed; `npm run verify` OK. Eye-height shots along the OSM line (`/tmp/street-shots.mjs`, volatile), before (live) and after, viewed.
- Not fixed: Rua Dom Frei Caetano Brandão (sett) is one flat tan colour with no stone pattern; a crossing street at the east end lies 10 cm under the district lift; a small light ledge by the blank wall near Rua do Souto; blank windowless walls; one shop front repeated; café umbrellas in the walking line. The ground grid lines cross the whole map (+127k ground vertices). Not checked on a phone. The forks do not have this.

### Session 022 (2026-11-23, heightAt is the drawn ground)

- Goal (owner): fix paving that looks tilted and roads that lie under the grass (seen in barcelos-3d; the cause is in the shared engine).
- Root cause: since `db41d79` (2026-10-06) the ground mesh is drawn from the smoothed DEM (`groundMeshAt`, Catmull-Rom), while `heightAt`, the datum of roads, paving, houses and landmarks, stayed bilinear. The DEM cell is about 120 x 100 m, so the two surfaces part by metres inside a cell. Measured over the core on a 2 m grid: drawn ground more than 0.48 m (`RIBBON_LIFT`) above `heightAt` on 22.7 % of the area, more than 0.5 m below on 23.4 %; extremes -9.9 m and +6.3 m.
- Change: `heightAt` in `src/terrain.js` now reads the triangles of the ground mesh (grid lines from `terrain.groundAxes()`, vertex heights `groundMeshAt`, the same diagonal as `createGround`). Vertex heights are filled on first use and dropped by `addPad`. `dataAt` is the old bilinear read with pads; `elevationAt` uses it. `axisLines`, `GROUND_HALF` and `groundAxes` moved from `src/scene.js` to `src/terrain.js`; `scene.js` re-exports them.
- Measured in the served app against the ground mesh (share of vertices under the ground, live site -> new build): `street-minor` 19.7 % -> 0.6 %, `street-secondary` 16.7 % -> 0.7 %, `street-primary` 7.3 % -> 1.2 %, `calcada-squares` 12.6 % -> 0 %, `lane-markings` 14.4 % -> 0 %.
- Checks: `node --test scripts/*.test.mjs` 89/89 (new `scripts/terrain-surface.test.mjs`, 3 tests); `scripts/check-walk.mjs` all passed on both profiles; `npm run verify` OK. Screenshots viewed: walk start and street at eye height, the overhead view of the centre, Bom Jesus hillside (the road the ground used to cut into pieces is whole).
- Known limits: about 1 % of road vertices are still under the ground (a road is graded along its length and level across; the ground is not cut to it). `street-plate` and `sidewalks` show 12 % below the ground by design (side walls). `scripts/verify.mjs` does not run `check-walk.mjs`. The forks other than barcelos-3d do not have this change.

### Session 021 (2026-11-22, eras, route points, analytics hook)

- Asked for: the three gaps against the owner's product specification (eras, analytics, points).
- Era filter: `src/eras.js` reads the dates in each place's `year` text and gives date-range eras (roman, medieval, early-modern, modern). The names are date ranges, not styles. A second chip row in the Places tab (`src/ui.js`) filters the list; `marks.setEra` (`src/landmarks.js`) hides pins and names, never a model. The full assignment of the 30 places is written out in `scripts/eras.test.mjs`; a new place must be added there.
- Route points: `questPoints` in `src/quest-progress.js` (100 a solved stop, 200 once for a whole route, max 700). Computed from the stamps, never stored. Shown on the route result screen (`points` string in `data/quest.json`).
- Analytics: `src/analytics.js` attaches Vercel Web Analytics to the existing `p3d:event` bus when `cities/braga.json` says `"analytics": "vercel"`; off on local hosts. New events: `city_opened`, `landmark_selected`. Nothing is sent until the owner enables Web Analytics for the project in the Vercel dashboard; until then the script path answers 404 on the live site.
- Proof: 86/86 unit tests, `scripts/check-walk.mjs` "all passed", `npm run verify` OK; headless run on the served build: 30 places, Roman era 2, Middle Ages 4, "Points: 300 of 700" with three seeded stamps, events `city_opened` and `landmark_selected`, no page errors.
- Not done: custom events need a Vercel plan that includes them (page views do not); no era data beyond dates (styles such as Baroque need a source per place); phone layout of the era row not checked.

### Session 021, part 2 (2026-11-22, walker under the terrain)

- Fault, seen in the Barcelos fork: the walker stood waist-deep in a hillside. At that spot the drawn terrain was 0.87 m above the road surface under the feet, and `surfaceAt` (`src/walk.js`) treated anything more than 0.6 m up as overhead.
- Fix: the terrain mesh (`ground`) is never overhead. When it is higher than the surface chosen, the walker stands on it. Bridges are not affected: there the terrain is below the deck.
- Proof: Braga 86/86 unit tests, `check-walk` "all passed", `verify` OK. Barcelos (same file copied): feet moved from 0.93 m to 1.85 m over `heightAt`, 5 cm over the drawn terrain; screenshot viewed; 53 tests pass, 27 skipped, `verify` OK.
- Not fixed: in Barcelos the path ribbons on that slope lie at four heights over one spot (4.55 m to 7.01 m below datum), so the paving looks tilted and part of it is under the grass. Roads follow `heightAt`; the drawn terrain is a smoother surface, and on a steep bank the two differ by up to 1.8 m.

### Session 020 (2026-11-22, walk look loop)

A loop over five open items for the walking-height look. One item per iteration; each is merged into `main` locally, never pushed or deployed by the agent.

- Before the loop, `0a18dcc` (merge `0ae6fb4`): rivers and streams drawn from a centreline block the walker (`lineRings()` in `src/nature.js` joins `waterRings`); the bank foam is ten times finer within about 50 m of the eye (`wNear` in `src/water.js`). Cause: the owner's screenshot showed white "cracks" on the water and the walker could stand chest deep in the Este.
- Item 1, ground detail: DONE. `GROUND_COLOR` and `GROUND_NORMAL` in `src/scene.js` add three finer noise octaves (2 m, 0.5 m, 0.1 m) and small bumps within 20-65 world units of the camera. The view from the air is unchanged, because each octave fades out with distance. Viewed at 1.7 m on a lawn beside a pond, third and first person. Checks: 79/79 unit tests, `check-walk` all passed, `npm run verify` OK.
- Item 2, houses sunk into slopes: BLOCKED in one iteration, measured. Of 17,012 core houses, the terrain under one footprint differs by 0.94 m (median), 2.8 m (90th percentile), 6.2 m (99th). With today's floor rule (`gmin` in `extrudeBuilding`), 3,601 houses have the uphill corner more than 0.5 m under the terrain, 1,585 more than 1 m, 620 more than 2 m. A floor at the plain mean changes that to 3,587 / 1,492 / 362 and gives 346 houses a plinth over 3 m, so the floor rule is not the lever. Cause: one level floor on terrain that is not levelled under the house; a real town terraces each plot. Route for a later session: level the ground per building block (terrain pads as the landmarks have, or extend `street-plate` to every house front and under the house), which needs a finer ground mesh in town than the 30 m quads. New debug handle `__braga.footprints` (house outlines in world units) for such checks; the measurement script was `/tmp/walk-spike/sink.mjs` (volatile). No visual change this iteration.
- Item 3, road surface under water at bridges: CLOSED, not a fault as described; no code change. The dark wedge in the shot at the Este (near world 219, 75) has the asphalt texture and hides the water behind it, so it lies above the water, not under it. The data explains it: inside that water outline the Rio Este has a piece tagged tunnel, layer -1 (a culvert), and three footbridges cross above; no car road in the data is under the water level. Most likely it is the street that crosses the river over the culvert, seen between two footbridge parapets. Two attempts were made and discarded, because neither changed the picture: a pond level held under the lowest street that crosses it, and a lower limit (2 m, was 8 m) for "this water area is level". Real open point for a later session: a river bed mapped as an area is drawn level when the terrain under its outline varies by less than 8 m (`flat` in `createWater`, `src/water.js`), and the centreline ribbon is drawn over the same reach at another height, so two water surfaces overlap there.
- Item 4, rounded kerb corners and sidewalk steps at sloped junctions: BLOCKED in one iteration; no code change. It is one piece of work with three coupled parts, and a partial version leaves holes at every junction. Design for a fresh session, from reading `sidewalk()` and `carriageways()` in `src/roads.js`:
  1. Corner piece. At each junction node with two or more car arms (`net.nodeWays[node]`, as `zebras()` reads it), sort the arms by angle. For each neighbouring pair, the two kerb lines (offset `half` towards each other) meet at the sharp corner P0. Put a circle of radius R (3 m, less when the corner is tight or an arm is short) tangent to both kerb lines, with its centre in the block. Build: the kerb face along the arc, a kerb stone ring 0.25 m wide, and the walk as a fan from the meeting point of the two outer sidewalk edges to the arc.
  2. Trim. Each arm's sidewalk must end at its tangent point (R / tan(angle / 2) from P0), not at the crossing street's kerb line as now. `sidewalk()` drops whole 3 m steps through `keep[]`; the trim needs an exact end station instead, or the corner piece and the straight piece leave a gap or overlap.
  3. Heights. Today each arm takes its own surface height (`net.surfaceY`), so on a sloped junction the two sidewalks meet as a step. The corner piece must take the height of arm A at its tangent point, of arm B at its tangent point, and blend along the arc; that removes the step.
  The area between the arc and P0 becomes carriageway; in town the `street-plate` sheet lies there, outside town it needs an asphalt fill. Checks to add: no sidewalk triangle inside another street's carriageway, and the walker's feet height across a corner (the measurement is in `/tmp/walk-spike/feet.mjs`, volatile).
- Item 5, default walk start on an empty dark square at night: DONE. Cause: `walk.start()` takes the orbit target; from the city overview (a link straight to `#walk`) that target lay 1.2 km out of the centre (world -314, -68) on a wide empty square. Now, when the camera is more than 250 world units from its target, `startMode('walk')` in `src/main.js` starts at the map origin (0, 0), the middle of the old town; a zoomed-in view starts where the visitor looks, as before. Viewed: `/?lang=ru#walk` starts at (0.1, 1.1) between old-town houses with the garden ahead. The night itself is still dark at street level; that is lighting, not the start point. Checks: 79/79 unit tests, `check-walk` all passed, `npm run verify` OK.
- Loop result: items 1 and 5 done, item 3 closed as not a fault, items 2 and 4 blocked with a measured cause and a route.
- Also this session: `EGM.md` contract files for the root, `src/`, `src/models/`, `src/locales/`, `scripts/`, `api/`, `public/` (untracked); a review of `docs/plan-walk-social-events.md` in `docs/egm-review/` (the plan does not pass; see `consolidated_review_report.md`).

### Session 019

- Date: 2026-11-21
- Branch: short branches merged into `main` one by one; `main` ends at ed509ca. Deployed by the owner after each merge. Not pushed.
- Goal (owner): from above the map looks good, at walking height the road layers do not. Rework the street level to be precise; then review the walk engine and its physics.
- Root cause: the roads lie about 0.5 m over the terrain (`RIBBON_LIFT`, a smoothed grade, level across) on a terrain grid of about 120 m per cell. From above this does not show. At eye height every road and sidewalk edge was a ledge, sidewalks were flat strips that ran across the crossing street, houses stood at the lowest terrain corner of their footprint, and the walker's height came from a model of its own.
- Commits:
  - `71df205` sidewalks are kerbed bodies (kerb face, kerb stone, walk 12 cm up, side wall) and end at a crossing street's carriageway (`sidewalk()`, `carriageways()` in `src/roads.js`).
  - `e0f75d9` town ground at street level (`street-plate` in `src/streetscape.js`: 5 m grid within 24 m of a street, off in lite, drawn only near the ground; `nature.openAt` keeps it off parks, fields and water), paved frontage between a walk and the house fronts, uncut sidewalk steps merged (838k -> 232k triangles).
  - `7653c0b` house floors at street level (`STREET_UP` and the mean ground in `extrudeBuilding`, `src/buildings.js`); `asphaltGrain()` on the carriageways and the town ground.
  - `1e5e9b9` the walker stands on the top drawn triangle (`readSurface()`, `surfaceAt()` in `src/walk.js`) and slides along a wall at any angle (`TURNS` in `src/walk-collide.js`).
  - `6243efb` open water blocks the walker, except under a drawn street, sidewalk or paved square (`wetAt`, `nature.waterRings`); `scripts/check-walk.mjs` tests the middle of every water area.
  - `3823620` zebra crossings at junctions with three arms or more (`zebras()` in `src/roads.js`; placed by rule, the data has no crossing points).
- Measured: feet against the top drawn triangle, 41 points across each of five streets: before 20-80 cm over the town ground, up to 30 cm over a carriageway, up to 57 cm sunk; after 0 cm at four of five spots. Slide along a wall at 45 degrees: 7 % of the speed before, 100 % after (unit test). Triangles near the ground on desktop: 1.85 M -> 2.11 M with the town ground; phone profile 732k -> 784k. Surface index rebuild: about 110 ms on desktop.
- Checks: `node --test scripts/*.test.mjs` 79/79; `scripts/check-walk.mjs` all passed on both profiles, locally and on braga-3d.com; `npm run verify` OK. Screenshots at 1.7 m eye height at Avenida da Liberdade, a residential street and a ring-road junction, and the overhead views of the centre, viewed before each merge.
- Known limits: kerb corners are square; on a sloped junction the sidewalk corners meet as small steps; beside a park the sidewalk drops to the lawn; a zebra has no dropped kerb; on a steep street the uphill end of a long house still sinks; streams drawn as lines, fountains, fences and landmark model parts do not block; vehicles do not stop for the walker; no stairs or jumping; one spot near a roundabout (41.5455, -8.4268) shows a ramp with a 29-54 cm gap under the feet, not examined. Not checked: a physical phone, Safari, Firefox, frame time on a real device. The forks (guimaraes-3d, porto-3d) do not have these changes.


### 2026-11-26 — walk surface index built in slices (branch fix/walk-surface-hitch, feature braga-031)

- Port of porto-038: `readSurface(x, z, now)` in `src/walk.js` starts a generator (`buildSurface`) and `pumpSurface()` runs it 3 ms per frame while the old index still covers the walker; meshes out of `SURF_R` are skipped.
- Measured: the CPU profile no longer shows `readSurface` in long tasks. The long tasks left (7 in 40 s, live and branch alike) are in the load phase: shader compile and one update function.
- Checks: npm test 92/92, check-walk all passed, npm run verify OK.

### 2026-11-26 — the coder on a balcony (branch feat/balcony-coder, feature braga-034)

- Easter egg: the site's builder sits on a 5th-floor corner balcony of the 20-sided tower by the roundabout (41.55309, -8.40728), coding on a laptop. Click him on the map, or press T within 25 m in walk mode, and a Claude Code style chat opens.
- Files: `src/balcony-coder.js` (balcony, posed figure, chair, laptop, panel, prompt), `src/balcony-coder.css`, `src/balcony-coder-replies.js` (pure reply engine: 17 intents, 54 lines per language in en, pt, ru), `scripts/balcony-coder.test.mjs`, UI strings in `src/locales/ui.js`, `balcony_coder` in `cities/braga.json`. `src/main.js`: four small hooks (state var, lazy import after the life layer, `coder?.update(dt)`, `coder?.pick(raycaster)` before the landmark pick).
- Placement: world (267.42, -74.64) corner, floor y 1.51 units; seat at (267.63, -74.42). Hidden in the game and the intro.
- Checks: npm test 97/97, check-walk all passed, npm run verify OK. Screenshots of the tower, close-ups, walk mode with the prompt and the chat in three languages (desktop and Pixel 7) viewed.
- Known limits: from below the slab hides most of him; the laptop's glowing screen faces him, so from the street you see the lid; a click through the tower from the far side can still hit his pick box; the forks do not have it (they have no config).

### 2026-11-26 — the coder behind a lit window (branch feat/window-coder, feature braga-035)

- Owner's change: not a balcony; a man at a laptop inside a window on the opposite side of the tower. The balcony, railing and balcony chair are gone. `src/balcony-coder.js` now builds a room behind a 5th-floor window of the west facade: window centre world (261.80, 1.81, -77.42), normal (-1, 0). File names and the `balcony_coder` config key stay; `corner` now names the corner the window faces away from.
- The room shows through the flat facade by depth order, not stencil: room first (renderOrder -2), an invisible depth-only quad 4 cm in front of the opening (renderOrder -1), then the building wall fails the depth test there. Interior materials drop the scene light and take three lamps (screens, a curtain lit from behind, window daylight), brighter at night (`getNight: () => atmosphere.night` from `src/main.js`). Beyond ~110 m the pane takes the room's warm light, so the window reads on the map; at night a glow rings the frame.
- Interior after the owner's photos: dark room, curtain glow on the right wall, fern, desk with two laptops (a lake wallpaper, this map) and a monitor with yellow, green and red code lines, a white mug. The figure: crowd passante-5 recoloured by bone weights (navy top with white piping, dark trousers), dark hair with grey, full beard, black over-ear headphones; typing, a slow nod, a glance at the window every 11 s.
- Fixes: the pose aimed `Spine` at its parent (the chain is Hips > Spine02 > Spine01 > Spine > neck > Head) and folded the torso; reply marks are a CSS circle (`.bc-rec`), as few fonts have U+23FA; the pick needs the ray to start at least 1 m out of the window's wall; the walk prompt needs the walker on the window's side. Title and four replies no longer say balcony (en, pt, ru).
- Checks: node --test scripts/balcony-coder.test.mjs 5/5, npm test 97/97, check-walk all passed, npm run verify OK. Screenshots viewed: close-ups day and night, the window at 24 m, walk mode with the prompt day and night, the map day and night, the chat.
- Known limits: from straight in front of him the laptops show their lids (their screens face him); the face is stylised (no photo texture) and small from the street; from the street below the sill hides the desk and you see mostly the lit ceiling; the forks have no config, so no coder.

### 2026-11-26 — the coder chat on Telegram (branch feat/coder-telegram, feature braga-037)

- `api/coder.js` (pure part in `api/_coder-core.js`): `GET /api/coder` -> `{ on }`; `POST { sid, text, lang, city }` -> sendMessage to `TELEGRAM_CHAT_ID` as `🏙 Braga · #<sid> · <lang>\n<text>`; `GET ?sid=&after=` -> the owner's Telegram replies to that #sid from getUpdates (no offset, so nothing is consumed; cached 3 s). No env -> `off`, and the site is unchanged.
- Client (`src/balcony-coder.js`): one probe on the first open; when on, the note warns that messages go to Telegram, each message is POSTed, a dim sent line shows, polls every 4 s while open (3 min after the last message), scripted reply after 12 s without a live one, live replies get a LIVE badge. `src/main.js` passes `city: CITY.id`.
- Owner setup: `TELEGRAM_BOT_TOKEN=… node scripts/telegram-whoami.mjs` prints the chat ids; then `vercel env add TELEGRAM_BOT_TOKEN production` and `vercel env add TELEGRAM_CHAT_ID production`, and redeploy.
- Checks: npm test 110/110 (coder-api 13), check-walk all passed, npm run verify OK. Screenshots viewed (fake API via page.route): scripted fallback, live reply with badge, off, no API.
- Limits: getUpdates keeps 100 updates / 24 h; the bot must have no webhook; rate limits are per instance; visitors' text goes to Telegram (the note says so).

### 2026-11-26 — walk mode level of detail, stage 1a (branch feat/walk-lod, feature braga-032)

- Port of porto-034: one walk profile, applied in walk mode's onEnter and reverted on every exit (`walkProfile` in `src/main.js`, shared state and the shadow rule `walkCasts` in `src/walk-lod.js`). Camera far 5 km with a fade into the fog colour (`FOG_UNIFORMS.fogFarFade`); ring, MS buildings and OSM core within 1.5 km, far boxes from 1 km, roofs only from 1.5 km; shadows only from meshes within 400 m; the governor ignores 2 s after the switch. `?walklod=0` keeps the old walk.
- Braga only: a ground window (`setWalkWindow` in `src/scene.js`). The 34 km ground grid is one draw call, so it draws the full grid within 1.5 km of the walker and coarser squares outward; `src/walk.js` reads the whole grid.
- Measured (gpu-b.mjs, governor 0, DPR 2): main-pass triangles 2.77-2.88 M on main -> 2.27 M on the branch; draw calls 210-221 -> 215 (no change). 40 s walk (hitch-b.mjs, two runs each): p50 8.4 ms both, long tasks in the load phase on both. The map at /: overview 2.051 M -> 2.055 M triangles, centre view 3.73 M -> 3.71 M.
- Screenshots viewed at walk height (Avenida, Sé, Arcada, a residential street, Parque da Ponte, Bom Jesus terrace) and the map at /: the same apart from the passers-by.
- Checks: npm test 92/92, check-walk all passed (incl. the profile on, the revert and walklod=0), npm run verify OK.
- Left: draw calls. At the start most of the frame is near the walker: street plate, ground window, crowds and the road run cells (never frustum-culled). Next stages: cut the road run cells, occlusion, HLOD.

### 2026-11-26 — governor resolution steps no longer resize the canvas (branch fix/walk-periodic-hitch, feature braga-033)

- Cause: the perf governor steps every ~3.5 s (3 s cool-down plus its evaluation window, `src/governor.js`). Each step set `DPR.scale`, and `resize()` in `src/main.js` then called `renderer.setPixelRatio`/`setSize`. A canvas resize waits for the GPU to finish the frames in flight: 54-62 ms long tasks, 9-28 ms of them in `WebGLRenderer.setSize`.
- Fix: with the effects on, the canvas keeps the full ratio (`deviceDpr(1)`) and `fx.setSize(w, h, dpr, scale)` applies the governor's scale to the composer targets only (`src/effects.js`). `DPR.draw` and `sceneBufferSize()` (`src/scene.js`) give the real scene buffer, so point sizes in `life.js`, `liveair.js` and `seasons.js` stay the same. Toggling the effects re-runs `resize()`.
- Measured: governor log, main: long tasks start at the same ms as three governor steps; branch: none at eight steps. 40 s walks, long tasks over 50 ms after 15 s: main 3, 0, 3, 0; branch 1 (819 ms during host contention), 0, 0, 2. Profile after: no `setSize`, last long task at 18 s.
- Checks: npm test 92/92, check-walk all passed (desktop and phone), npm run verify OK; walk-height screenshot viewed.
- Left: shader compiles (`getProgramParameter`, up to 198 ms) and the character load (`loadCharacter`/`fitToHeight`) in the first 10 s; with the effects off a governor step still resizes the canvas.


### 2026-11-26 — walk camera zoom (branch feat/walk-zoom, feature braga-036)

- The mouse wheel scales the third-person camera distance (0.4x-1.6x), start 0.8x. Measured: 3.52 m start, 1.76 m in, 7.03 m out. Checks: npm test, check-walk.

### 2026-11-27 — walk budget in check-walk (branch feat/walk-budget, feature braga-038)

- Spec: `docs/specs/walk-budget.md` (roadmap item 2). `scripts/frame-budget.mjs` (pure rules and page steps, engine-shared) and `scripts/check-walk.mjs` `walkBudget()`: at the /play start with a fixed clock (2026-05-13 noon), desktop `quality=ultra` (XL, 1280x800, DPR 1) and phone `quality=low` (S, Pixel 7), the governor frozen at level 0, a settled scene and 240 app frames, it FAILs when p95 calls or triangles pass the limits in `perf/budgets.json` `walk`, or p50 drops under the floors. `--budget on|off|only`, `--budget-file`, `--record`.
- Baseline (`--record`, load 13.4, ANGLE Metal on Apple M1 Max): desktop p50 272 / p95 274 calls, 2.78 / 2.79 M triangles; phone 159 calls, 1.32 M triangles (S has no ring tiles and no alternating shadow). Spread 0.0 % in all four, start agreed in 10 of 10 runs. Limits: desktop 329 calls, 3.36 M triangles, floors 136 and 1.38 M; phone 191, 1.59 M, floors 79 and 0.66 M.
- Why desktop is above the spec's expected range (230-260 calls, 2.3-2.6 M): the frames alternate 274 (with the shadow pass) and 200 (without), measured frame by frame. p95 is the shadow frame by design. Exactly half the frames are shadow frames, so p50 (index 120 of 240) also lands on a shadow frame. The roadmap's 215 calls / 2.27 M were means of the main pass over a 4 s walk (gpu-b.mjs); the mean of 274 and 200 is 237. The extra triangles are the shadow pass at XL (2.79 M with it). braga-033 to braga-037 also landed after the braga-032 figures.
- Braga's walk always starts with `walk.state.lanes` 0 (the street is not built yet), so the start is `collider.freeNear()`, not a lane point. It is the same place in every run, so the check holds; the "start moved" fault text adds the lane note every time in Braga.
- Proof: default check-walk exit 0, both budget lines at 83 %, 1:55 wall time (1:25 with `--budget off`, which prints the same 78 lines as main's check-walk). Negative tests, each exit 1: limits at 0.9 x baseline (`FAIL budget desktop: calls p95 274 > limit 246`), `minCalls` = `calls` (`scene is broken (calls p50 272 < floor 329)`), start moved 2.5 units (`start moved 10.0 m`). npm test 125/125, npm run verify OK. Load average 12-14 during the runs.
- Porto: the same files (porto-044); `scripts/sync-engine.sh` there excludes `scripts/check-walk.mjs`.

### 2026-11-28 — verify runs the unit tests (branch chore/verify-runs-tests, feature braga-039)

- Roadmap item 2a. `scripts/verify.mjs` runs `npm test` as its first step. Before, CI ran only verify, so a failing unit test never failed a build.
- Proof: `npm run verify` OK, 13 steps PASS. With a temporary failing `scripts/zz-fail.test.mjs`: `FAIL unit tests (exit 1)`, the other 12 PASS, `verify: FAILED`, exit 1. The temporary test was deleted.

### 2026-11-28 — walk into squares; stand on landmark paving (branch fix/walk-open-landmarks, feature braga-040)

- Owner report (screenshots): Amélia and the walker waist-deep in paving by the Sé; the walker on a scooter could not pass from the street into the wave-paved Praça da República.
- Causes, measured on braga-3d.com: (1) every landmark outline was a wall in the walk collider, including the open ones (Praça da República 228 x 90 m, Avenida Central 410 x 77 m, gardens, Parque da Ponte); (2) `WALKABLE` in `src/walk.js` left out the landmark models, so their floors (the Sé porch at +0.5 m) were drawn but not stood on; (3) `street-missions.js` put people at `heightAt + RIBBON_LIFT`, and its spot search accepted a point under the Sé porch roof.
- Fix (ported from Porto): `walk_open_landmarks` in `cities/braga.json` (praça, avenida, Santa Bárbara, Parque da Ponte, Bom Jesus, Roman baths); `landmark-*` meshes in `WALKABLE` with a 1.8 m climb onto their floors; `walk.standAt(x, z)` returns the drawn surface and whether a surface hangs over it; mission people, scooters and stops stand on it and never under a roof.
- Proof: check-walk all passed with two new checks; flood fill reaches every mission person; screenshots viewed (walker on the praça's wave paving, Amélia on open paving by the Sé). Budget unchanged. Full surface read 165 to 215 ms (start and teleport only).
- Not done: open landmarks have no solid parts (fountain, kiosks, statues), as in Porto.

### 2026-11-27 — "Fix the map" public reports (branch feat/public-reports, feature braga-041)

- Roadmap item 11, spec `docs/specs/public-reports.md` (rev. 5, EGM rounds 1-5). With `?report=1`, a «Исправить карту» button in the share group and in the walk HUD opens a `<dialog>` (`src/report.js`, `src/report.css`): category, text, optional e-mail, a hidden `x_note` honeypot. The place is the view centre (map) or the walker (walk), read once in `open()` via the new `proj.unproject`. Send posts to `/api/report` (`api/report.js`), which sends plain text to the coder's Telegram chat. Data faults also offer an OSM note (text copied to the clipboard). On 403/413/5xx/network/timeout, or a 400 on a field the visitor cannot see, the dialog keeps the text and shows the OSM note and a public GitHub issue link marked public.
- Gates: no `?report=1`, no button; `REPORTS_ON` not `1` (or no Telegram env), the endpoint answers 503. Both are off until owner decision 1 (privacy controller name).
- Moved, no behaviour change: `crossOrigin`/`readBody` to `api/_http.js` (guide), `telegram()` to `api/_telegram.js` (coder). `_city.js` returns `wide_bbox`. `street-missions.js` and `balcony-coder.js` keydowns skip while a dialog is open.
- Round 5 Nits taken: body cap 8 kB (1000 emoji fit; tested); missing or non-string `city` is 400 `city`; place read once in `open()`; `ISSUES` constant; `report.js` imports `report.css`; 502 tested with a rejecting fetch and a Telegram error; `exitPointerLock` marked defensive; "a 502 uses a rate slot" stated as intended in `api/report.js`. The design-5-1 Nit (answer reports by e-mail, not in the chat) is already in the spec's Risks.
- Focus after close: the menu button sits in the tools sheet, which closes on the click and takes no focus; focus then goes to the menu toggle (`#tools-toggle`). The walk HUD button gets focus back directly.
- Proof: npm test 148/148; `npm run check:report` all passed (map pt, walk en + Escape, phone ru 503 fallback, gate off), screenshots viewed; npm run verify OK; check-walk `--budget only` unchanged (desktop 272/274 calls, 2.78/2.79 M; phone 159, 1.32 M).
- Left for the owner: phase 5 (one live report with `?report=1` and `REPORTS_ON=1`, then delete it), owner decision 1, and the pt-PT review of the strings with item 4's `check:pt`.

### 2026-11-27 — the Praça fountain is a fountain again (branch fix/praca-fountain, feature braga-042, issue #2)

- Visitor report from walk mode at 41.55135, -8.42295: "the fountain is looking like mess of textures". Item 3 in `docs/plan-next-program-2026-11-27.md` expected braga-042; this fix took the id, so item 3 takes the next free one.
- Causes, measured with a vertical ray through the pool and by hiding layers one by one: (1) the Praça is a landmark floor, and the model's water lay only 0.14 m over its paving, so the floor test took the pool as paving and the calçada carpet (`calcada-squares`, +0.43 m over the terrain) ran over it from 5 m to the rim; the rim top (+0.42 m) met the carpet in one plane. (2) `water.js` drew the OSM pond w132951673 as a flat octagon at +0.78 m, over the rim: the white speckled slab. (3) The particle emitter found the top of the opaque central jet and threw the spray from +6.72 m. (4) The pool was floor, so the walker, 15 lane samples and 2 standing spots were in it.
- Fix: `praca.js` stands the fountain on the calçada (STREET = 0.6 m over the model's zero here): rim with a coping 0.45 m over the paving, water 0.23 m under the rim top, a bronze nozzle, 22 thin 5 cm streams and 18 thin jets; no opaque spray disc and no central tube. `main.js` reads each landmark's OSM water parts (pools); on an open landmark they are walk colliders. `streetscape.js` landmarkFloors: `at()` is NaN in a pool (no lanes, spots or furniture), and under a basin that stands above the paving the carpet runs on, so its edge is the rim. `cities/braga.json` `model_water` lists OSM water a model draws itself; `nature.js` keeps it out of `water.js`. check-walk checks that the pool blocks the walker.
- Proof: before/after screenshots at three walk positions and one map view, viewed; probe: walk.free() false at the centre, 2 m and 6 m in, true 3 m outside the rim; 0 lane samples, spots and people in the pool; npm test 148/148; npm run verify OK; check-walk all passed; `--budget only` desktop 274/278 calls, 2.77/2.80 M; phone 159, 1.32 M.
- Risk: STREET is measured for this site. If the walk district's ground or `RIBBON_LIFT` changes, re-probe the fountain.

### 2026-11-27 — OSM roads audit (branch fix/osm-roads-audit, feature braga-043)

- Owner report: the map misses many ways and roads do not match OSM. Audit in `docs/osm-audit-2026-11-27.md` (one fresh Overpass request, per-class table, accuracy, before/after/OSM images).
- Causes: `fetch-roads.mjs` kept footway classes only on bridges and `roads.js` drew only those, so 218 km of the centre's 350 km of OSM ways never reached the map; the 5 m simplify tolerance and r5 rounding put street lines up to 6 m off. The car network itself was complete and two months of OSM edits moved almost nothing.
- Fix: every footway, path, cycleway, steps, track and service way within 2.1 km of the origin (not indoor, underground, raised or private); 1 m tolerance and 6 decimals there; `sub` and `wd` tags; `footWidthM()` in `road-network.js`; `roads.js` draws the foot ways. Junction ids and the traffic graph are counted as before.
- Proof: npm test 148/148; npm run verify OK; check-walk `--budget only` desktop 274 calls / 2.89 M (was 274 / 2.79 M), phone 160 / 1.40 M (was 159 / 1.32 M), no limit raised; `--budget off` all passed. roads.json gzip 226 -> 514 KB.
- braga-042 left free for the parallel fix/praca-fountain branch.
- Follow-up (same day, merged with fix/praca-fountain in a scratch branch): the footways drew grey strips over the paved squares (the Praça da República waves), with z-fighting edges. In OSM a footway on a square is a line on its paving. Now no foot ribbon where the ground is paved for walking: `roads.js` cuts it on the pedestrian streets and on the carriageway plus kerbed sidewalk of the streets that get one (a `sub: sidewalk` way up to 2.5 m further out); `streetscape.js` cuts it on the squares and pedestrian areas, on a landmark's paving (not its lawn: `surfaceHeights` now reports the kit material, `MAT.leaf` is grass) and on the walk district's plate. Cut per metre along each quad (`clipQuads`); a quad with nothing left folds to a point, so the index and the cell runs stay as they are. Bridges and tunnels are never cut. The Avenida Central garden paths and the park paths stay; the ring round the Fonte do Pelicano lies on the Praça do Município calçada and goes (owner to confirm).
- Proof (scratch merge with fix/praca-fountain): npm test 148/148; npm run verify OK; check-walk full all passed (the random-traffic 'vehicle pushes the walker out' check failed once on phone, passed on the rerun); desktop 272 calls / 2.88 M, phone 160 / 1.40 M, no limit raised. Merging with fix/praca-fountain conflicts once in `landmarkFloors` (`floors.push`): keep both `lawn` and `pools: wet`.

### 2026-11-27 — fountains polish and the OSM credit (branch fix/fountains-attribution, feature braga-044)

- Fonte do Pelicano: OSM way 471758019 (amenity=fountain, no natural=water) was in no data file, so nothing drew it. Now a monument: `cities/braga.json` `monuments`, `src/monuments.js` (engine: one mesh with the landmarks' stone material, lid -1; returns the plans the walker and the crowd keep out of), `src/models/pelicano.js` via `models.js buildMonument`. Tank = circle 4.55 m + four 1.4 m lobes, fitted to the 53 OSM points (mean 0.04 m). Form from pt.wikipedia and three Commons photos (sources in `data/CREDITS.md` and in the city entry). It stands on the calçada (STREET 0.43 m, measured). Static water streams only; no particles (life.json fountains belong to landmarks).
- Sprays: `life.js buildFountains` searched up to 12 m (3 world units) for the highest model surface. Now it uses the nearest `fountain-*` marker of the fountain's landmark within the marker's r + 1.5 m, raised by `data.nozzle` (praca 0.14, santabarbara 1.12, tibaes h + 0.7); without a marker it searches 1.5 m at most. `fetch-funicular.mjs` picks the Tibães cloister fountain the model draws (n11236952966); the old point lies under the model's roof. life.json regenerated (only that fountain changed).
- w132951676: a lawn (OSM dropped water=reflecting_pool; drone photo). `cities/braga.json` `not_water`; `nature.js` skips it for ponds and the walker's water rings.
- Credit line `#attribution` in `index.html` (OSM, EU-DEM, Microsoft), bottom-right; hints moved up 6 px; on phone it rides on the bottom sheet's top edge, the instruments and a docked place card step up 6 px.
- Proof: before/after screenshots of every life.json fountain (walk + map) and close-ups of the changed ones, the Pelicano and the pond (in /tmp/pel/shots); credit checked in 18 states with no overlap; npm test 148/148; npm run verify OK; check-walk full all passed on the third run (runs 1 and 2 each failed one known random check: vehicle push; the scooter taxi driver's paving height), desktop 273 calls / 2.89 M, phone 160 / 1.39 M, no limit raised.
- Next: the avenida-central life.json fountain (OSM n11280978633) sprays from a lawn 212 m east of the model's estimated basin; the Evangelistas basin is under the DEM; Lago, Castelos and the Largo de Santa Bárbara fountains have no model.

### 2026-11-27 — fountains meet their sprays (branch fix/avenida-fountain, feature braga-046)

- Avenida Central: the spray was right. OSM (one Overpass request) puts node 11280978633 and its pool w472584071 (a circle 3.3 m across) in the Largo da Senhora-a-Branca, 38 m past the garden's east end. `avenida.js` drew an estimated basin 212 m west in the garden. Now the pool is a footprint part (`data/footprints.json`, `fetch-footprints.mjs` include) and the model draws it there: granite rim 0.45 m, water, a bronze nozzle, the marker. life.json h 3 -> 1.8, r 3 -> 1.1 (the spray stays in the pool). As an OSM water part of an open landmark the pool blocks the walker (`main.js` pools).
- The avenue's pad is now `rule.pad: { parts: ['garden'], margin: 3.3 }`: the old box pad came from the model's box and would have stretched over the Largo with the pool in it. Pad numbers match main within 0.3 world units.
- `fit.js` `footprint.drawn(x, z)`: the drawn ground mesh (ctx.heightAt, passed by `main.js`) plus the landmark's part pad. `ground()` is the raw DEM and was 1-2 m off at the pool and at Bom Jesus, so the first pass sank both basins.
- Fonte dos Castelos (`santabarbara.js`): on its OSM node in the Largo do Paço, form from pt.wikipedia "Chafariz dos Castelos" (twelve-sided plinth of three steps, polylobed tank, putti with a hexagonal bowl, six castle spouts joined by a wall, stepped crenellated tower, crowned city, armillary sphere, patriarchal cross); sizes are estimates. Marker with the nozzle at the bowl.
- Bom Jesus (`bomjesus.js`): the Evangelistas basin is a level ring over the highest ground under its rim (a solid drum hid its water and its uphill half was under the slope); the Fonte do Lago gets a plain round basin (OSM has a point and a name only), life.json r 1.5 -> 1.1.
- Not done: the Largo de Santa Bárbara fountain (w167195708, 14 x 15 m natural=water on Rua Francisco Sanches) stays as water.js draws it, flush with the paving; no source on its form.
- Proof: before/after walk and map shots and after close-ups in /tmp/avc/shots, viewed; npm test 148/148; npm run verify OK; check-walk full all passed (first run); budget desktop 273 calls / 2.89 M, phone 160 / 1.39 M, no limit raised; triangles total 514106 -> 517346.

### 2026-11-27 — OSM fidelity Phase 0: measure (branch feat/osm-measure, feature braga-045)

- Plan: `concepts_brief-osm-fidelity.md` "Phased plan", row 0. The map does not change.
- `scripts/geo-lib.mjs`: `overpass()` takes `tries` (1 = one request), `full: true` returns `{ elements, osm_base }` (`osm3s.timestamp_osm_base`), and a mirror that answers 429 is not asked again. `OVERPASS_URL` picks the first mirror. `readReply()` reads old (array) and new raw caches.
- `scripts/fetch-roads.mjs`: roads.json v3 adds `built`, `osm_base`, and on every feature `osm` ('w<id>') and `seg` (run index inside the way). `--once` with `--fetch`: one request. Readers unchanged.
- `scripts/check-osm.mjs` + `npm run check:osm` (math in `scripts/osm-measure.mjs`, tests in `scripts/osm-measure.test.mjs`): an independent pull of every `highway=*` way in the walk districts, cached in `data/.cache/osm-check-raw.json.gz`; per class drawn/OSM length, share by way id, p95 and max distance from drawn points to OSM. `--source osmapi` uses the OSM API map call. verify runs it when the cache exists (CI skips it).
- CI: job `walk-budget` in `.github/workflows/verify.yml` on `macos-15`: build, `vite preview`, `check-walk --budget only` with playwright-core 1.65.1 installed `--no-save`. Not Linux: SwiftShader drew the /play start at 0.4 frames/s locally, and the probe never settled.
- Baseline (porta-nova-souto, OSM API 2026-11-27T20:45Z; roads.json osm_base 2026-11-27T20:41Z):

  | class | OSM m | drawn m | drawn/OSM | by id | p95 m | max m |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | footway | 2016 | 2004 | 99.4 % | 100.0 % | 0.57 | 1.01 |
  | pedestrian | 1765 | 1763 | 99.9 % | 100.0 % | 0.38 | 0.98 |
  | residential | 682 | 683 | 100.0 % | 100.0 % | 0.19 | 0.38 |
  | steps | 31 | 31 | 99.1 % | 100.0 % | 0.05 | 0.06 |
  | service | 22 | 22 | 99.7 % | 100.0 % | 0.04 | 0.04 |
  | all | 4517 | 4502 | 99.7 % | 100.0 % | 0.45 | 1.01 |

- Proof: 14034 of 14034 features carry `osm` and `seg`, all unique; two runs on the same cache give the same ids (sha1 48aa3ee0) and the same file apart from `built`. Against main, 14033 features are equal apart from the new fields; 1 changed by a fresh OSM edit (Rua do Montinho, west edge). Render at the /play start, main roads.json vs this one: desktop 341 meshes / 4097845 triangles both, frame p95 271 calls / 2876030 triangles both; phone 350 / 3732725 both, p95 160 / 1387328 both. npm test 154/154; npm run verify OK; `check-walk --budget only` all passed (desktop 273 calls / 2.89 M, phone 160 / 1.39 M); with limits 246 and 150 calls it FAILs both. roads.json gzip 514 -> 579 KB.
- Overpass: the roads query answered at once; for check-osm three mirrors gave 504, 502, 504 (one request each), so the baseline pull is from the OSM API. `docs/` is gitignored, so `docs/osm-baseline-2026-11-27.md` is local; the table above is the tracked copy.
- Not seen: a GitHub run of the new job. If the macOS runner has no usable Metal, it fails with "scene did not settle", not a false pass.

### 2026-11-28 — land and buildings: measure, walls, fresh core buildings, GLO-30 hills (branch feat/land-buildings, feature braga-047)

- Owner request: "more accurate landscape, and the amount of buildings and structures". Measure first, then the largest gaps.
- `scripts/check-land.mjs` (new; the roads twin is check-osm): one Overpass request over the wide bbox (buildings with geometry, structures, every `ele` node), cached in `data/.cache/land-check-raw.json.gz`. Per zone (centre <= 1 km, ring 1-3 km, outskirts) OSM buildings vs what the map draws (buildings.json, tiles, MS core and tiles, landmark parts), real vs default heights, structures without a layer, and OSM spot heights vs the map's DEM, `--dem` the full-resolution EU-DEM, `--app` heightAt in a served build. Baseline in `docs/land-baseline-2026-11-28.md`, after in `docs/land-after-2026-11-28.md` (local; numbers below).
- Baseline: buildings were nearly complete (99.4 % of the 770 ha of OSM outlines drawn, 444 missing, most newer than the September caches); heights 20 % real, 80 % default, and OSM had a newer height tag for 2 drawn buildings only, so no height fix. The gaps: (1) 6308 OSM walls, 242 km, no wall layer; (2) the ground is 13 m low on average at the 80 OSM spot heights (mean abs 14.0 m; app heightAt 13.2 m); the EU-DEM itself is 11 m low there, the Copernicus GLO-30 4 m.
- Walls: `scripts/fetch-walls.mjs` (one Overpass request: walls in the core bbox plus the gate nodes on them) -> `data/walls.json` (5719 runs, 173 km, 71 KB gzip). Gaps of 1.6 m round each gate/entrance node and 1.8 m where a roads.json line crosses; walls inside a landmark outline or part are left to the model; height from the tag (2480 ways) else 1.6 m. `src/walls.js`: one merged mesh in the landmarks' stone material (granite ashlar, 22 % lime render), every corner on heightAt, 0.6 m skirt, cell culling (cell-runs.js) against a camera whose far plane is 600 m (+1.5 x the orbit distance), hidden beyond 900 units of camera distance. Walls are walk colliders and crowd footprints (`solidPolys`). Loaded through `data.js` (optional, like the other tables).
- Buildings: the core cache seeded from the check-land pull (17801 elements, osm_base 2026-11-28T21:00Z), then fetch-buildings (17039 -> 17612), pack-buildings, fetch-ms-buildings --build; only `buildings-ms.json` kept (15941 -> 15776, MS outlines now under OSM ones). `data/tiles-ms` came out different in 132 outskirts tiles for reasons outside this change, so they stay as on main.
- Terrain: `scripts/fetch-terrain-glo30.mjs` + `scripts/geotiff-lite.mjs` (a 120-line float32 COG reader). One GLO-30 tile (N41 W009, 37 MB, AWS open data) into `.cache/glo30/`. Same lattice; within 1 km of the origin bit for bit (datum 189.4 m, walk district, the centre's pads and fountains); GLO-30 eases in to 1.4 km. A node within 12 m of a building takes the median GLO-30 - EU-DEM difference of its clean neighbours (DSM roofs). EU-DEM base kept in `.cache/terrain-eudem.json`. Sanity: centre 189, Bom Jesus 408 -> 414, Sameiro 559 -> 568. Credit line: "© Copernicus DEM"; `data/CREDITS.md` and `share.js` name GLO-30.
- After: OSM buildings not drawn 444 -> 129 (all in the September ring tiles); spot heights map - OSM mean -13.4 -> -8.3 m, mean abs 14.0 -> 9.1 m, over 5 m 61 -> 46; app heightAt mean abs 13.2 -> 8.2 m.
- Proof: before/after map and walk screenshots in /tmp/land/shots (walls-se, walls-east, walls-paio, sameiro, picoto, bomjesus, newbld), viewed; npm test 154/154; npm run verify OK; check-walk full all passed (first run); budget desktop 277 calls / 2.91 M (was 273 / 2.89 M), phone 161 / 1.41 M (was 160 / 1.39 M), no limit raised. Before the 600 m wall cull the walls cost 132 k triangles at the walk start (desktop 3.03 M, phone 1.49 M = 94 %).
- Next: refresh the ring tiles (122 newer outskirts buildings, needs ~320 tile requests); walls for the ring tiles; summits still sit 5-30 m low where the 110 m lattice misses a narrow top (Picoto -29 m) — a finer lattice in the hills or survey-point corrections; masts and towers have no layer.

### 2026-11-28 — schools (branch feat/schools, feature braga-048)

- Owner request: "fix all the schools in Braga, Colégio Leonardo da Vinci first; then the churches, museums, theatres and other landmarks". This pass is the schools; the others come next on their own branch.
- Inventory: one Overpass request (overpass-api.de, osm_base 2026-11-28T22:54Z; maps.mail.ru answered 504 twice first): 105 school sites with an outline in the core (80 school, 19 kindergarten, 4 university, 2 college) plus node-only schools (Leonardo da Vinci among them), 245 buildings inside them (67 with a height or levels tag), 32 pitches, 10 playgrounds, 1 track line, 18 fences, 40 building=roof. Cached in `data/.cache/schools-raw.json.gz` (the script's own query).
- Survey (before, served main build, map and walk shots of 52 schools in /tmp/schools/shots): every school yard bare ground; no pitch, playground, fence or covered yard anywhere (building=roof drawn as a solid 3.5 m box); school blocks at the house default 7 m (building=yes) or 12 m (building=school) whatever the school, in house or modern facades, some with shop fronts; Leonardo da Vinci: street front a rendered house with a blue canopy and board, the yard red rubber, the polo house blue.
- `scripts/fetch-schools.mjs` (new) -> `data/schools.json` (55 KB, gzip 15 KB): sites with a school level from the name (`scripts/school-heights.mjs`), pitches, playgrounds, tracks, fences and covered yards per site; sites inside a landmark outline are flagged (D. Maria II, UMinho). In the pipeline before `buildings` (`scripts/city.mjs`).
- `scripts/fetch-buildings.mjs`: a building on a school site is kind `school` (houses and sheds keep theirs), takes the school default height without a tag (4 / 6.5 / 7.5 / 10.5 m by level, 9 m sports hall, 3.5 m small kinds), no shop fronts; building=roof on a site is left to the school layer (17612 -> 17572 buildings). `SCHOOL_OVERRIDES`: Sá de Miranda's two blocks 13 m, kind public, cream (Commons photo File:Escola_Sa_de_Miranda.JPG; en.wikipedia "three-floor facade").
- `src/facades.js` STYLE.SCHOOL (7), outside the historic centre only (in it a school is an old house and keeps the centre's facade): school palette, classroom windows 3.4-4 m wide with three lights and a transom from a 0.9 m sill, painted plinth; a small regular school (<= 700 m², <= 9 m) gets a tiled hip roof, the blocks are flat. `src/buildings.js`: the flat-roof colour for the bigger school blocks. `scripts/check-geo.mjs` knows the kind.
- `src/schools.js` (new): one merged mesh in the landmark material, by cells (cell-runs, 2 runs), hidden past 2400 units of orbit distance: paved yards (8 m cells, 4 m where a green area cuts in; less nature's green areas, buildings and landmark outlines; not on university campuses or sites over 6 ha), pitches in their surface colour with lines and futsal goals / hoops / a net, playgrounds in rubber, a track line as four tartan lanes, covered yards as a thin roof on posts, fences as posts and three rails. Loaded through `data.js` (optional).
- Colégio Leonardo da Vinci (`src/models/leonardo.js`), from the school's own photos (sobre-nos page, reference only) and aerial imagery: the street front is a narrow block 8.5 x 12 m, 14.5 m high, at the west end of the street edge (its shadow falls north-west on the imagery), cream tiles, framed door and window, balcony on three corbels, the black CLV banner, a four-light band, the letters, a glazed top storey; the old house keeps the rest of the street edge; the yard is synthetic turf with the blue court under nets and a covered half with the red slide (was red rubber, a blue sail); the polo house pale mauve with warm granite (was blue azulejo); the flagpole removed (no evidence). `data/dimensions.json`: `height_m.street_front` 14.5 and `elements.street_front_width_m` 8.5 with their reasoning. 8978 -> 9026 triangles.
- Proof: before (main build) and after map shots of 52 schools, walk shots of 11 views, Leonardo close-ups, contact sheets in /tmp/schools, viewed; npm test 158/158; npm run verify OK; check-walk full all passed (first run); budget desktop 278 calls / 2.95 M (was 277 / 2.91 M), phone 162 / 1.44 M (was 161 / 1.41 M), no limit raised.
- Seen for the next pass (churches, museums, theatres): the 87 OSM churches outside the landmark list are drawn as blank pale boxes, no windows, no doors, no tower or bell-cote, a flat or plain hip roof (buildings.js: `church` has no window grid; facades.js roofPlan: churches flat unless OSM tags a shape).
- Not done: the polo stays three storeys (the school's text says "dois pisos", its photo shows three rows of windows); no new landmark model for the other big schools — Sá de Miranda got the override, the rest the school style; fences are not walk colliders; the outskirts tiles (data/tiles) do not know the school kind.

### 2026-11-29 — churches, museums, theatres, wayside crosses (branch feat/churches-museums, feature braga-051)

- Owner request (2026-11-28): after the schools, "all the churches, museums, theatres and lots of other landmarks". Built on feat/schools (braga-048).
- Inventory: one Overpass request (maps.mail.ru, osm_base 2026-11-28T23:34Z): 165 places of worship (132 with an outline; 40 inside landmark models), 12 towers, 22 museums/galleries, 14 theatres/arts centres/cinemas, 28 libraries/town halls, 31 wayside crosses and shrines, 20 monuments/memorials, other historic=*. Cached in `data/.cache/churches-raw.json.gz` (the script's own query).
- Survey (before, branch build, map shots of 190 items and walk shots of 63 within 1 km): the generic churches blank pale boxes 12 m high whatever their size (a 14 m2 chapel a 12 m pillar), flat roofs with rooftop boxes, no door, window, tower, bell-cote or cross; museums, libraries and theatres as offices or houses; wayside shrines mapped as buildings stood 12 m high; 292 building=roof outside schools solid 3.5 m boxes; the Seminário/Pio XII, São Lázaro and Santa Teresa blocks flat grey slabs.
- `scripts/fetch-churches.mjs` (new, before `buildings` in `scripts/city.mjs`) -> `data/churches.json` (2 tower parts, 18 civic points, 30 wayside props).
- `scripts/fetch-buildings.mjs`: kinds `civic` (museum, gallery, theatre, arts centre, cinema, library, town hall, convent, palace by building value or use, a mosque or temple; a building >= 150 m2 holding a museum/theatre/library point; a "church" outline over 2500 m2), `tower` (man_made=tower bell/clock, campanile; the tower parts), `roof`; church heights by floor area without a tag (5.5 / 7 / 9.5 / 12 / 14 m), civic 10 m without a tag; `b.f` the church front (the short end nearest a street in front of it), `b.tw` 1 with a tower against it, 2 when a monument draws the front; wayside outlines left out. 80 churches, 10 towers, 29 civic, 292 roofs. `src/buildings-pack.js` packs f and tw; `scripts/check-geo.mjs` knows the kinds.
- `src/facades.js`: STYLE.CHURCH (aWall.w >= 64, own wall coordinates: x from the wall's start, z = 2000 x length x 4 + 1000 x front + eave) and its shader branch: granite pilasters, plinth, cornice; arched windows every 5.5 m high on the sides; on the front an arched door in a granite frame, a rose window with tracery (in the gable on a low front), two more arched windows on a wide front; a tower's belfry openings and a slit window; faint warm windows at night. Church roof: gable along the nave (hip on a square chapel), 30-34 deg, ridge up to 8 m; tower: 52 deg pyramid. `churchExtras`: a granite bell-cote with one or two bells and a cross on the front gable, a cross alone beside an OSM tower, a cross on a spire (into T.near: hidden with the pitched roofs at the middle LOD). STYLE.CIVIC: 4.8 m dressed-granite ground floor with courses, tall windows and portals, two-light windows in stone surrounds, a deep cornice, tiled hip (flat over 3000 m2).
- `src/buildings.js`: the church options, `frontEdge`, canopies (building=roof: a 0.4 m roof, fascia, soffit, steel posts; not in the walker's obstacles).
- `src/wayside.js` (new): 14 cruzeiros (steps, pedestal, shaft, cross) and 16 alminhas (niche on a plinth, pediment, cross), one merged mesh in the landmark material, hidden beyond 1600 units of orbit distance. Loaded through `data.js` (churches.json).
- Igreja de São Vicente (`src/models/saovicente.js`, a monument in cities/braga.json with `front_of`): the 1717 front (corner and inner pilasters, entablature, door under a broken pediment and crest, two barred windows in carved frames, tablets, the frontispiece with St Vincent in the niche, corner statues, pinnacles, the papal cross) and the domed bell tower behind the chancel, 8841 triangles; sources pt.wikipedia and five Commons photos (data/CREDITS.md); heights are estimates.
- `scripts/churches.test.mjs` (new, 5 tests).
- Merged main (social phases 1-2) into the branch; conflicts only in this file and feature_list.json, both sides kept.
- Proof (merged build): npm test 237/237; npm run verify OK (1 check skipped, data not produced yet); check-walk full all passed (85 ok, first run); budget desktop 281 calls / 2.98 M (main 278 / 2.95 M), phone 163 / 1.44 M (main 162 / 1.44 M); with `--query social=1 --social-bots 24` desktop 282 max / 2.99 M (24 figures), phone 164 / 1.45 M (16 figures); no limit raised. Before (feat/schools build) and after map shots of 190 items, walk shots of 63, São Vicente front and tower; pair sheets /tmp/churches/shots/pp-map-1..16.jpg, pp-walk-1..6.jpg, pp-sv-map-1.jpg, pp-sv-walk-1.jpg, all viewed.
- Not done: the big flat slabs of the Seminário/Pio XII block (n1444950860, n7106500078), the Igreja Presbiteriana, Santo Adrião parish church (w914802540), Espaço Vita and Convento de Montariol stay flat-roofed (OSM outlines or tags give no pitched roof); civic facade replaces the azulejo street fronts of some juntas and museums in the centre; São Vicente is a monument, so `npm run check:models` does not count its 8841 triangles.

### 2026-11-28 — social v1 phase 1: server core (branch feat/social-p1, feature braga-049)

- Spec: `docs/specs/social-v1.md` Rev. 5.1, phase 1. No page change. Feature id 049, not 048: another agent on feat/schools may take 048.
- `worker/src/room-core.js`: the pure room core of 11a (`createRoom` with the effects object; `admit`, `open`, `message`, `closed`, `restore`, `flush`, `relayReport`, `stats`). 60 m grid index, view sets with 10 m hysteresis, one `ps` per client per flush, `count` with the nearest walker, chat within 30 m, voice pairs (pending until both TURN sets, at most 6), the `sig` relay, jump and speed checks, every limit of 6e as an O(1) fixed-window counter, block, report, ban, idle and hello sweeps, `peak`, the attachment and its rebuild after hibernation. One timeout for the soonest due time; no periodic timer.
- `keys.js` (network hash, invite codes), `forward.js` (the DO request from a new Headers), `text-filter.js` + `blocklist.js` (LDNOOBW en/pt/ru, CC BY 4.0, plain Braga words taken out, own additions to review), `names.js`, `phrases.js`, `cities.js`; `src/social-ice.js` (`icePolicy`). `api/_coder-core.js` exports `CONTROL`, `FORMAT`, `LINK`, `MENTION`; `api/_report-core.js` exports `safeText`; nothing else changed there.
- `scripts/social-dev-server.mjs` + `npm run social:dev`: Node http + `ws` (new devDependency `ws ^8`), routes of 2b, `--port`, `--bots`, `--cap`, `--open-talk`, `--invite-ttl-min`, `ready` line, exit 1 on a busy port. Bots run in the process, straight through the core, one network hash each.
- Deviations: invite codes count the end minute from 2026-01-01 (from 1970, 5 base-31 digits ran out in 2024); the phone rule maps o, i, l to digits only where no letter touches them and needs 3 real digits ("oi oi oi oi" passed as a phone number otherwise); `createRoom` takes an optional `version`; a 4004 or 4008 close writes no resume row. Round 5 Nits applied: e-mails resolve as `link`, the last pose of a burst is saved within 2 s, tests filed by module.
- Load (M1 Max, Node 22.22.0, bots at 4 Hz, steady 10 s windows): 100 bots cpu 1.9-2.5 % of one core, rss 85-100 MB, heap 10-19 MB, 395 in/s, 630-650 out/s; 200 bots at cap 160: 160 in, 40 refused 4003, cpu 6.3-6.9 %, rss 96-102 MB, heap 14-27 MB, 585-613 in/s, 1160-1200 out/s. First windows (start-up) 5.7 % and 9.5 %.
- Proof: npm test 228/228 (was 154); coder-api and report-core 22/22; npm run verify OK; a smoke run with real `ws` clients (forged headers ignored, chat, pair, invite, 4011, 4003, /stats 200/401/404, 426, busy port).
- Next: phase 2 (presence client, `createFigurePool`, check-social a, i, k, j).

### 2026-11-29 — social v1 phase 2: presence (branch feat/social-p2, feature braga-050)

- Spec: `docs/specs/social-v1.md` Rev. 5.1, phase 2. Everything sits behind `?social=1`; without it `installSocial` returns `null` (no socket, no DOM, no mesh; check step g proves it).
- `src/social.js`: the gate and server URL of 11d (`localhost` pages: `ws://localhost:8787` or `?socialUrl=`), the lifecycle table of 11d (connecting, open, lingering 30 s, hidden 30 s / close at 5 min, switching on 4011 and 4004 in an invite room, closed with the backoff 1-30 s and stop after 6, 4001 once, 4003 "Try again", 4029 once after 60 s), the 5 s welcome wait, `hello.view` from the figure cap, the pose sender of 9a (4 Hz moving, a final pose, 60 s keepalive), the presence store with the 9b interpolation (min offset of 20 snapshots, 350 ms behind, 250 ms extrapolation, 10 m snap, feet on `walk.standAt`), the column (People button with a count badge), the count line `.social-count`, the toast, and the minimal People panel (names with distances, the count line, the status line, "Try again", the privacy line; a bottom sheet on phones with `--vvh`). Escape closes the panel before the walk sees it. `__braga.social.state` is the 11e state plus `line` and `shown`.
- `src/social-avatars.js`: one `createFigurePool` instance per remote walker (cap 24 desktop, 16 lite; 504 triangles each, so the triangle caps of section 10 never bind) and DOM name tags over the 8 nearest within 40 m; a tap on a tag opens the People panel on that row.
- `src/people.js`: `createFigurePool({ cap, lite, shirt })`, the adult build with its own `uPTime`, gold shirt, no shadow; scale 0.92-1.08 and stature 0.96-1.05 from the id hash.
- `src/social.css`, `src/main.js` (two lines and the import), `src/locales/ui.js` (presence strings of 7c in pt-PT and en, incl. the 8 directions, the invite-ended and removed lines the lifecycle uses), `src/EGM.md`, `cities/README.md` (`social.url`), `package.json` (`check:social`).
- `scripts/check-social.mjs`: steps g (gate, added), a, i, j, k in internal mode; each step starts its own `social-dev-server.mjs --port` after a busy-port probe and stops it after. `scripts/check-walk.mjs`: `--query`, `--social-bots N` (server on 8790, waits for min(N, view) peers), `--record` with either refused.
- Deviations: no straight 60 m free path at `walk.probe.start` (54 m west at most), so `glide` takes the longest straight run of 16 directions and checks the length the step needs; step j stands the walker 2-3.5 m from the mission giver first (the missions close a talk out of range) and opens the People panel through `openPanel()` while a phone hides the column during a talk; name tags are left out of the j overlap test. Round 5 Nits applied: structural-5-6 (column hidden during a talk on phones only), implementation_readiness-5-2 (`.social-count` right 72 px, hidden with a panel open, checked in j), implementation_readiness-5-3 (scale and stature). Accepted as the spec states, not changed: design_critic-5-4 (a hidden tab stays visible to others up to 5 minutes).
- Proof: npm test 228/228; npm run verify OK; check:social g, a, i, j, k all passed (221 ok); check-walk --budget only desktop 277 calls / 2.91 M, phone 161 / 1.41 M (same as the phase 1 build); with `--query social=1 --social-bots 24` desktop 278 / 2.92 M (24 figures), phone 162 / 1.42 M (16 figures); full check-walk all passed. Screenshots of two pages seeing each other (desktop and 390x844 touch) and of 24 bots, viewed.
- Next: phase 3 (chat, moderation, invite rooms; check-social b, c, f, g, h, m and j with the chat panel). Step c needs 60 m of glide: a path along the walk lanes, not a straight line.

### 2026-11-29 — Colégio Leonardo da Vinci on its two sites (branch fix/leonardo-two-sites, feature braga-053)

- Owner correction (2026-11-29): the school is two buildings, one right by the roundabout, the other opposite Sá de Miranda. braga-048 had put the "polo house" 50 m behind the sede, on a Microsoft footprint that is not the school's, with one yard joining the two.
- Sources: colegioldvinci.com home, sobre-nos and contactos (checked 2026-11-29): sede Rua Conselheiro Bento Miguel 10 (pre-school), polo Rua de Santa Margarida 75 (1st to 3rd cycle), "dois edifícios ... a poucos passos um do outro, junto à Escola Secundária Sá de Miranda"; Correio do Minho 2016-09-16 (the polo is the former Colégio de S. Geraldo of the Irmãs Adoradoras, opened September 2016); Anuário Católico (the Adoradoras at Rua de Santa Margarida 77). One Overpass request (overpass-api.de, osm_base 2026-11-29T01:32Z): the school node n2806164031 sits at the south-east of the Largo de Infías roundabout (w239598122, w1465795018 and others); Sá de Miranda (w108315658) runs along the west side of Rua de Santa Margarida. On ESRI World Imagery (reference only) the polo is the hip-roofed house east of the street, across from Sá de Miranda's east wing, with a box parterre between it and the street, the turf pitch north of it and a white block east of the pitch: the scenes of the school's photos "polo-fachada-jardim" and "campus-campo-vista". OSM and the Microsoft layer map no building of the polo on its own (one Microsoft blob merged the house with its neighbours).
- `scripts/leonardo-parts.mjs` (new, idempotent, the dmaria-parts.mjs pattern): drops the three wrong parts (ms:3 house, ms:4 outbuilding, the sketched garden east of them), gives ms:3 and ms:4 back to `data/buildings-ms.json` as plain buildings (area-class heights 10 m and 4 m, as `fetch-ms-buildings.mjs --build` would), adds the polo site traced from the imagery (house 25 x 18.8 m, garden, pitch, white block 9.5 m, south wing 6 m) and drops the Microsoft blob under the house. Updates the entry's verify and height notes.
- `src/models/leonardo.js`: the sede, its CLV front, yard with the blue court, covered half and slide stay at the roundabout; the polo house now faces west to the street over its walled box garden (lamp posts, box balls, the broadleaf and the conifer); new `poloPitch` (turf, lines, futsal goals, mesh fence); `annex` takes storey rows; the orchard, vegetable beds and the Dom Diogo de Sousa fence of the old polo garden are gone (no evidence at either site). Rule: the pad levels the sede site only (the polo drapes on its own ground 110 m south), `frame` keeps the label, pin and card camera on the sede, `extent` includes the pitch. 11006 triangles (was 9026).
- Card: en, pt and ru `long` say two buildings, the sede by the Largo de Infías roundabout and the polo (2016) across from Sá de Miranda; the Correio do Minho article is a card source. `data/dimensions.json` and `data/CREDITS.md` cite the sites.
- Proof: before (live braga-3d.com) and after (served build) shots, 4 map views with the roundabout and Sá de Miranda in frame and 3 walk views (sede front, polo from the street, polo from the lot north of the pitch), contact sheet /tmp/ldv2/sheet-ldv2.jpg, viewed; npm test 232/232; npm run verify OK (1 check skipped, data not produced yet); check:fit leonardo 0.6 % site / 4.0 % main / 5.5 % height; check-walk full all passed (first run), budget desktop 278 calls / 2.95 M, phone 162 / 1.44 M (same as braga-048).
- Not done: the polo house is not a walk collider (as before: walk colliders are landmark outlines and the drawn buildings, and the outline is the sede); `data/new/leonardo-da-vinci.footprint.json` (an older fragment no script reads) still has the braga-048 polo; the card history still says a plot lies "behind" the polo house (the garden is in front).

### 2026-11-29 — social v1 phase 3: chat, moderation and invite rooms (branch feat/social-p3, feature braga-052)

- Spec: `docs/specs/social-v1.md` Rev. 5.1, phase 3. Still behind `?social=1` (check step z: no socket, no DOM, no mesh without it). The server core needed no change.
- `src/social.js`: the Chat button and panel (log of 40 lines, 15 phrase chips and 4 reactions, the text field where `welcome.caps.text`, cut at 140 code points of the delivered form, Send disabled when empty), the 16+ text consent `<dialog>` on the first tap on the field (`ack16` in `sessionStorage`, sent with the first text and in every `hello`; `notice: 'ack16'` opens it again), my own line shows after 450 ms unless a refusing notice comes (6b), notices `filtered`, `slow`, `settling` as a line in the panel. People rows: Mute (client only, `sessionStorage`), Block (`{ t: 'block' }`, the peer goes at once, resent in `hello`), Report (a `<dialog>` with the 5 reasons, then the thanks line), "Go there" in invite rooms (10 s timer from walk start, room switch and each tap; `walk.freeNear` 2 m behind the target, else the "no street" line). Invite flows of 7b: "Invite a friend" sends `invite`, builds the link from the page origin, copies it, switches room with no backoff and opens the People panel with the link line; "Leave the room"; 4011 and 4004 in an invite room go back to the open room once. Enter opens the chat. On phones the sheet hides the log below 229 px and the chips below 151 px (7a, from `visualViewport`).
- `src/social-avatars.js`: bubbles over the name tag, 6 s, the newest line wins, 2 lines, at most 8; muted or blocked walkers' bubbles go at once.
- `src/walk.js` (11c): `freeNear(x, z, maxM)`; `teleport` also zeroes the velocity.
- `src/social.css` (chat panel, chips, phone sheet, bubbles, consent and report sheets), `src/locales/ui.js` (the phase 3 strings of 7c and the 15 phrases in pt-PT and en).
- `scripts/check-social.mjs`: steps b, c, f and g (chat parts), h, m, and j with the chat panel open; the phase 2 gate step moved from g to z.
- Deviations: step c walks a breadth-first path over free walk points until it is 60 m away in a straight line (61 m of path, 60.1 m away); step b glides C 5 m of B's path; step m checks the "Go there" timer after a tap, because the walk-start timer can end while a slow page loads (the first full run failed there; the rerun passed); the invite link shows in the People panel, not in a toast (the toast sat over the panel and the URL ran off the screen).
- Proof: npm test 228/228; npm run verify OK (1 check skipped, data not produced yet); full check-walk all passed (85 ok); check:social z, a, b, c, f, g, h, i, j, k all passed in one run (340 ok), m passed on its rerun; check-walk --budget only desktop 277 calls / 2.91 M, phone 161 / 1.41 M; with `--query social=1 --social-bots 24` desktop 278 / 2.92 M (24 figures), phone 162 / 1.41 M (16 figures). Screenshots viewed: near chat (en and pt bubbles), far chat (nothing received), text consent, filtered line, report sheet, invite room, phone sheets at 390x844 and 844x390.
- Next: phase 4 (voice; check-social d, e, l and the voice parts of f and g).

### 2026-11-29 — social v1 phase 4: voice (branch feat/social-p4, feature braga-054)

- Spec: `docs/specs/social-v1.md` Rev. 5.1, phase 4. Still behind `?social=1`; step z also proves no getUserMedia, no peer connection and no `social-voice` chunk without it. The server core needed no change.
- `src/social-voice.js` (new, a lazy chunk of 4.9 kB, imported on the first mic tap): one `RTCPeerConnection` per `pair` (at most 6), the impolite side offers, later offers use perfect negotiation, `sig` through the socket, `icePolicy` for the ICE policy, `:53` TURN URLs dropped, `setIce` restarts ICE on a fresh set, Opus `maxBitrate` 32 000 through `setParameters` once the sender has encodings. Remote stream to a muted `<audio>` and to source → GainNode (mute, block) → PannerNode (HRTF, equalpower when lite; linear, ref 2, max 25) → destination; the listener is the camera, units metres. Own checks: close at 30 m, `failed`, or `disconnected` for 5 s.
- `src/social.js`: the mic button (only where `welcome.caps.voice`), M, the voice consent sheet (title, voice text, privacy line, 16+ box, "Turn on the microphone"). The confirm click itself creates or resumes the AudioContext and calls getUserMedia. `voice on` goes with `ack16`. `ice`, `pair`, `unpair`, `sig` and `voice-off` are handled. Teardown (3g) runs on mic off, walk end, 30 s hidden, every socket teardown, and after 10 minutes with no pair; "Voice stopped…" shows when 3g ends it in walk mode. A `{ t: 'ice' }` re-mint goes out 25 minutes after the last set while a call is live. The speaking ring on the tag is RMS over 0.02, held 150 ms. Debug state: `peers[id].voice` `{ state, rms, gain, panner, level, d }`, `peers[id].mic`, `calls`, `voiceLoaded`.
- Phase 3 fix: one phrase chip per distinct label, so en shows "Thank you!" once; pt-PT keeps Obrigado!/Obrigada!; ru keeps both marked chips.
- `src/social.css` (mic button, red ring, the "Microphone on" pill, speaking ring), `src/social-avatars.js` (ring class), `src/locales/ui.js` (the 8 voice strings of 7c), `src/EGM.md` (getUserMedia, AudioContext, the peer connections, the new storage field, M).
- `scripts/check-social.mjs`: steps d, e, l and the voice parts of f and g. Contexts get the microphone permission. An init script records every RTCPeerConnection and getUserMedia track, so l and g prove that they closed, not only the debug state. Step d also moves B to about 24 m and checks that the level after A's panner drops.
- Deviations: the debug state adds `level` (RMS after the panner) and `d` (listener to panner) to 11e's voice object; "RMS over 0.02 for 150 ms" is read as a hold, because the fake mic beeps; step e walks the lanes to 45 m from A (no straight 50 m run), step g now runs in a call as 12c asks; the voice consent also sets `ack16`; the phone CPU and battery measure (10 minutes, 6 peers, iPhone) is not done: there is no iPhone here; it belongs with the phase 6 live test.
- Measured (fake mic, 400 Hz beeps): A's RMS for B before the gain 0.41; level after A's panner 0.18 at 12.6 m and 0.017 at 23.9 m (linear model 0.54 and 0.05); far (45 m) no pair, no samples; muted: gain 0, level 0 while B's RMS reads 0.38. Server stop: both pages' peer connections closed and mic tracks ended 44 ms later.
- Proof: npm test 237/237; npm run verify OK (1 check skipped, data not produced yet); check:social z, a-m all passed in one run (368 ok); check-walk --budget only desktop 281 calls / 2.99 M, phone 163 / 1.44 M; with `--query social=1 --social-bots 24` desktop 282 / 3.00 M (24 figures), phone 164 / 1.45 M (16 figures); full check-walk all passed (85 ok). The solo numbers are above phase 3's 277 / 2.91 M because the base now holds the churches and Leonardo merges; voice adds no draw call. Screenshots viewed: mic off, consent sheet, two pages in a call with mic glyphs and the speaking ring, the far page.
- Next: phase 5 (near avatars on desktop) or phase 6 (deploy, wrangler steps, the live TURN test and the phone measure).

### 2026-11-29 — landmark polish after braga-051 and braga-053 (branch fix/landmark-polish, feature braga-055)

- Owner follow-ups on braga-051 (churches, museums) and braga-053 (Leonardo da Vinci). Built on merge/churches-ldv (bb45948).
- Azulejo fronts lost in the centre: two causes. (1) The facade seed was the building's place in data/buildings.json; braga-051 left out 7 wayside outlines and added tower parts, so every building after the first gap took a new seed: 360 of the 2794 centre buildings lost their azulejo and 369 gained one (the Carmo street row, Rua do Raio, Lar Conde de Agrolongo turned yellow or white). `scripts/fetch-buildings.mjs` now counts a seed for a left-out wayside outline and writes the seeds no building takes as `gaps`; `src/buildings.js` seedOf, `src/buildings-pack.js` carries `gaps` in the header. All centre buildings have their live (braga-048) seed again but 2 duplicate outlines. (2) The civic front: in the historic centre `scripts/fetch-buildings.mjs` 3a sends a civic building back to the centre facade, shop fronts and height when more than 20 % of its outline runs along another building's wall within 0.8 m (a street row; not a tower over 16 m), or when only a museum or library point inside made it civic. 5 buildings: Junta da União w207757484 (share 0.36), Museu do Traje / Videoteca w146342994 (point), Seminário de Santiago r10537692 with Pio XII and Galeria Henrique Medina (point), Casa Rolão w363504378 (point), Islamic Center w398341062 (0.76). Churches over 2500 m2 keep the civic front. A museum point no longer makes a shop, mall or warehouse civic (Bracara Team w605563211: commercial again, flat).
- Flat slabs on big religious and civic buildings: the OSM multipolygons have inner rings (courtyards) the pipeline dropped, so the courts were roofed over. `b.in` now carries them (70 courts on 57 buildings); `src/facades.js` draws walls round each court and, where the style pitches (centre houses, civic, churches) or OSM tags a pitched roof, a roof over the wings (courtRoof: height = tan(pitch) x distance to the nearest wall, capped 4.5 m; a Delaunay net of wall points every 2.2 m, ridge points and a 3.2 m grid, 1.45 x coarser on phones; each triangle takes the normal of its slope); flat otherwise (blocks of flats), the court open. Seminário de Santiago, Seminário da Conceição (Espaço Vita r3766474), Convento de Montariol r2270329, Lar Conde de Agrolongo, Antigo Convento do Carmo and others now have tiled wings round open courts. ESRI World Imagery (reference only, 2026-11-29) shows tiled pitched wings round courts at the Seminário de Santiago, the Seminário da Conceição and Montariol. Montariol also had office windows: on its slope the wall height passed 30 m, so it lost the civic style; the civic test now takes the building's own height. Not changed, per the imagery: Santo Adrião w914802540 (a dark grey ribbed roof, not tile; OSM roof:colour kept), the Igreja Presbiteriana (a unit in a flat-roofed commercial block, w825473230), Bracara Team (a pale metal hall roof).
- Leonardo da Vinci polo: `src/main.js` makes a landmark's synthetic parts (traced for the model, no OSM building behind) outside its outline walk solids: the polo house, its east block, south wing and the yard annex. The card history (en, pt, ru) now says the walled garden lies in front of the polo, on the Rua de Santa Margarida side.
- São Vicente: a church whose front a monument draws (`tw` 2) takes its roof clipped to the outline, not the eave rectangle, so no eave runs out past the model's front (nor 12 m past the narrower chancel). `npm run check:models` now counts the monuments (pelicano 7968, São Vicente 8841).
- Videoteca: the dark slabs were the civic ground-floor windows (flat near-black panes) seen from 1 m; the building (w146342994, with the Museu do Traje) is a Rua do Raio row house again, with shop fronts. Not a canopy or wall artefact.
- `scripts/polish.test.mjs` (new, 4 tests): court roof and walls, flat court block, monument-front roof, seed gaps and the pack.
- Proof: npm test 241/241; npm run verify OK (1 check skipped, data not produced yet); check:models total 536565 (landmarks 519756, monuments 16809), budget 600000; check-walk full all passed (85 ok, first run), budget desktop 281 calls / 3.00 M (base 281 / 2.98 M), phone 163 / 1.45 M (base 163 / 1.44 M), no limit raised. The court roofs add 13.3 k triangles to the core and about 0.1-0.2 s to its build on an M1 Max (Node: 0.83 s vs 0.62 s without the courts). Walk probe: before, walk.free() at the polo, its east block and south wing was free; after, blocked, and a walker from the garden stops at the polo door. Before (bb45948 build) and after shots of 24 items and 2 São Vicente corners, map and walk: pair sheets /tmp/polish2/pp-map-1..3.jpg, pp-walk-1..3.jpg, pp-sv.jpg, all viewed; imagery crops /tmp/polish2/ref/sheet-a,b,d.jpg.
- Not done: the 30 OSM building parts outside other landmark outlines (Sé chapels, Sameiro, UCP, São Marcos, Coimbras ...) are still not walk solids (each model would need checking that it draws them); a regular footprint elsewhere still takes its roof on the eave rectangle, which can overhang a narrower end; civic ground-floor windows are flat dark panes up close.

### 2026-11-29 — social v1 phase 6, local part: Worker, room DO, wrangler check (branch feat/social-p6, feature braga-056)

- Spec: `docs/specs/social-v1.md` Rev. 5.1, phase 6, the part that needs no Cloudflare account. Built on merge/voice-polish (7f0fd55). No `wrangler login`, `deploy` or `secret put` was run; `SOCIAL_ON` stays `"0"`. `room-core.js` and the other phase 1 modules did not change.
- `worker/src/index.js`: the Worker. Routes of 2b in order (`/health`, `/stats` with `STATS_TOKEN` compared in constant time, `/test/*` only with `TEST_HOOKS` "1", `/ws/<city>` and `/ws/<city>/<code>`), the `/ws` check order (426, 503 for `SOCIAL_ON`, 403 for `Origin`, 404, a socket closed at once with 4011 for a bad or ended code), the day-salted network hash, `forwardRequest` to the DO. Every room DO gets `locationHint: 'weur'` (round 5 Nit design_critic-5-5). A missing `SOCIAL_SECRET` answers 503 (fail closed).
- `worker/src/room.js`: the DO class `Room`. Hibernation API (`acceptWebSocket` with an 8-letter key as the tag, `serializeAttachment` for `fx.save`), `boot()` (read `meta`, build the core, `restore` from `getWebSockets()`), `ensureCore()`, one `setTimeout` for `fx.timer` (cleared before a reboot or at `exp`), SQLite `meta`, `resume`, `bans` and (open room) `stats` with the peak-keeps-larger upsert and the 90-day trim, the cleanup alarm (`alarmAt` read in `blockConcurrencyWhile`, brought forward on every resume or ban write, never past `exp`; at `exp` it closes every socket with 4011 and calls `deleteAll`; it calls no core method), the DO paths `/ws`, `/stats`, `/report`, `/test/reboot`, `/test/rows`. Readers check that a table exists, so an ended invite DO reads 0 rows (round 5 Nit design_critic-5-2). `mintIce`: Cloudflare Realtime TURN (ttl 1800, 5 s timeout, policy `relay`) when both TURN secrets exist; `{ servers: [], policy: 'all' }` with `TEST_HOOKS`; else `null`. Telegram: the open room calls `api/_telegram.js` (plain text, previews off); an invite room posts to the open-room DO's `/report`.
- `worker/wrangler.jsonc` (name `p3d-social`, `main: src/index.js`, `workers_dev`, DO `ROOM` → `Room`, migration `v1` `new_sqlite_classes`, vars `SOCIAL_ON` "0", `OPEN_TALK` "0", `OPEN_CAP` "160", `ALLOWED_ORIGINS` "https://braga-3d.com", observability off, compatibility date 2026-11-01, no secrets, no `keep_vars`); `worker/package.json` (`"type": "module"`, `wrangler` pinned at 4.169.0, scripts `dev` and `deploy`); `worker/package-lock.json`; `worker/deploy.mjs` (2f: refuses any change or untracked file, and any branch but `main`; then `wrangler deploy --var VERSION:<short sha>`); `.gitignore` (`worker/.wrangler/`, `worker/.dev.vars`).
- `scripts/check-social.mjs --server wrangler [--port N]`: per step a fresh `wrangler dev --local` in `worker/` with `--inspector-port N+1000`, a new temp `--persist-to`, the base vars of 12c plus the step's own (`OPEN_CAP:2` for i, `INVITE_TTL_MIN:1` for m, `SOCIAL_ON:0` for n), no `CLOUDFLARE_*` env, metrics off, wrangler's log in the temp folder; a login prompt in the output is a fault. It refuses to start while `worker/.dev.vars` or a `worker/.env*` file exists and names the `mv` to run (it never moves the file). Steps: z, a-i, k-m against the real Worker and DO, and the new n (kill switch, plus a raw upgrade gets 503 and `/stats` still answers), o (`/test/reboot` with live sockets: no join, leave, pair or unpair in 3 s, a phrase both ways, the call stays connected, `{ t: 'ice' }` gets `ice` and no `pair`, and a report after the wake carries B's line from before it: round 5 Nit structural-5-7), p (resume 1, `/stats` shape and `sessions` 1, 401, 404, resume 0 at 10 min 30 s). Step m also reads `/test/rows` for the ended code.
- Bug found by the wrangler run: a hibernatable socket does not answer the visitor's close frame, so the browser's `close` event never fired after a 1000 close (step m). `webSocketClose` now echoes the code (1000, or 3000-4999; else 1000). Step m now reads the page's own WebSocket log for the "no backoff" gap, because Playwright's socket `close` follows the TCP connection, which the local proxy holds open.
- Deviations: the report stand-in (TEST_HOOKS and no Telegram secrets: the text goes to the log and counts as sent) is not in the spec; it lets step f run unchanged. `TEST_HOOKS` decides the `all` ICE policy, as 2b says, not the page host. The deploy script is `worker/deploy.mjs`, run by `npm --prefix worker run deploy`. The `.dev.vars` refusal stays (round 5 design_critic-5-6): `--env-file` exists in this wrangler, but the spec asks for the refusal and the move-aside line.
- Proof: npm test 241/241; npm run verify OK (1 check skipped, data not produced yet); `npm run check:social -- --server wrangler --port 8821` all passed (z, a-i, k-p, 120 ok; m 136 s, p 656 s; voice calls closed 117 ms after the server stop); `npm run check:social -- --port 8822` (internal) z, a-m all passed (368 ok); check-walk --budget only desktop 281 calls / 3.00 M, phone 163 / 1.45 M (unchanged). Screenshot o-after-wake viewed: the peer's tag with the mic glyph, "Walking now: 2", mic on. The deploy script's refusal was not run here: the auto-mode classifier blocked `npm --prefix worker run deploy`, so the owner runs it once on this branch to see "deploy refused".
- Owner commands for the live deploy (in this order; the agent runs none of them):
  1. Plan (owner decision 4): Cloudflare dashboard → Workers Paid on the account that runs life-mcp ($5 a month). Billing → Notifications: usage-based billing at $10 a month. Owner decision 1 (controller name for the privacy line) before step 4.
  2. Merge feat/social-p6 to `main`, then on a clean `main`: `npm --prefix worker ci` and `npm run check:social -- --server wrangler` (the Gate; about 20 minutes).
  3. `cd worker && npx wrangler login` (browser sign-in to that account).
  4. First deploy, social still off: `npm --prefix worker run deploy` from the clean `main`. It prints `https://p3d-social.<subdomain>.workers.dev`. Check: `curl https://p3d-social.<subdomain>.workers.dev/health` → `ok`.
  5. Secrets (each prompts for the value; never type a value into the command line):
     `openssl rand -base64 32 | npx wrangler secret put SOCIAL_SECRET` (piped, so the value is never seen or reused);
     `openssl rand -base64 32` (copy it to the password manager), then `npx wrangler secret put STATS_TOKEN` and paste;
     `npx wrangler secret put TELEGRAM_BOT_TOKEN` and `npx wrangler secret put TELEGRAM_CHAT_ID` (the coder bot's values, as in Vercel env).
  6. TURN: dashboard → Realtime → TURN → Create a TURN key; then `npx wrangler secret put TURN_KEY_ID` and `npx wrangler secret put TURN_KEY_API_TOKEN`. Dashboard → Notifications: Realtime (TURN) egress at 500 GB a month.
  7. Check `/stats`: `curl -H "Authorization: Bearer <STATS_TOKEN>" "https://p3d-social.<subdomain>.workers.dev/stats?city=braga"` → `{"city":"braga","rows":[]}`.
  8. Say "G0": the agent sets `"SOCIAL_ON": "1"` in `worker/wrangler.jsonc`, commits on `main`, runs `npm --prefix worker run deploy` from the clean `main`, then adds `"social": { "url": "wss://p3d-social.<subdomain>.workers.dev" }` to `cities/braga.json` and commits on `main` (a push to `main` deploys the site).
  9. Live test on braga-3d.com with `?social=1`: a phone on mobile data and a desktop on Wi-Fi see each other, chat in an invite room, talk through TURN (`chrome://webrtc-internals` shows a `relay` pair); the iPhone CPU and battery measure of phase 4.
  10. Kill switch: normal path `"SOCIAL_ON": "0"`, commit on `main`, `npm --prefix worker run deploy`; emergency path: dashboard → Workers & Pages → p3d-social → Settings → Variables and Secrets → `SOCIAL_ON` = `0` → Deploy, then the same commit that day; or `npx wrangler rollback`.
- Next: the owner actions above, then the live TURN test; phase 5 (near avatars) is independent.

### 2026-11-29 — building fidelity: the empty block by Fonte do Ídolo, open sources checked (branch feat/buildings-fidelity, feature braga-057)

- Owner screenshot: grass and paving with one lone house, upper left the Fonte do Ídolo label. Located with the app: the block between Rua do Raio and the Avenida Central, east of the Congregados (centre about 41.5505, -8.4199).
- Why it is empty: OSM maps only 6 buildings in that block (live Overpass, 2026-11-29). Imagery (ESRI, reference only) shows the full Avenida Central row, a long wing, a white hall, a pitch. Microsoft has the block as one 27 000 m² outline (dropped, right) plus a real 1 900 m² wing that `fetch-ms-buildings.mjs` dropped as a "centre blob" (any MS outline over 1 200 m² within 700 m of the Sé).
- Fix: the centre-blob rule now drops a big centre outline only when it is block-sized (over 6 000 m²) or a quarter of it lies on an OSM open space (park, garden, grass, water, pedestrian area, square). 9 real buildings come back in the centre (all checked on imagery: the Raio wing, a sports hall south of the Sé, two L-shaped blocks, rows); 22 stay out (20 block-sized, 2 squares). `--why` lists them.
- Seeds: an MS facade seed is its index in its file. The MS layer was stale (a plain re-run moved 19 899 ring houses and 1 407 core houses to a new index). `build()` now keeps every written building at its index, tests written buildings first for duplicates, and puts new ones last: 0 of 15 777 core and 0 of 66 824 ring houses move. The re-run also adds 272 ring houses and updates 358 core MS heights (the OSM neighbour mean changed since the last MS build).
- Third footprint source: none added; no open source has more for Braga. Overture 2026-11-18.0 here is OSM (26 455) plus Microsoft (77 154), no other dataset, no heights beyond OSM. 3D-GloBFP (CC BY 4.0, grid 666) uses the Microsoft outlines (98 958 of 99 061 match). GlobalBuildingAtlas polygons beyond OSM/MS and its heights are CC BY-NC. DGT CartTop and municipal maps: restricted or behind a login; CM Braga publishes no vector buildings.
- Heights: none filled; every open candidate is worse than the defaults when checked against the 5 318 OSM-tagged buildings. 3D-GloBFP: MAE 9.8 m, bias +9.2 m (defaults 4.9 m). GHSL GHS-BUILT-H ANBH 2018 (100 m, CC BY 4.0): MAE 6.5 m, 5.1 m after a linear fit (defaults 5.1 m); only the outskirts gain (2.0 m vs 3.4 m). Urban Atlas Building Height 2012 covers capitals only; its 2021 successor needs a CLMS login, and the EEA servers refused connections. INE BGRI 2021 (open) gives only "1-2 floors" vs "3 or more" per census block. Scripts: /tmp/bld/validate.mjs, validate-ghsl.mjs (volatile).
- `check-land.mjs` gains a height-source table: share of drawn floor area by real OSM tag, OSM default, Microsoft area class, landmark model.
- Proof: npm test 241/241; npm run verify OK (1 skipped); check:models 536 565 / 600 000; check-walk --budget only desktop 281 calls / 3.00 M, phone 163 / 1.45 M (unchanged). buildings-ms.json 1 928 200 → 1 931 042 bytes; tiles-ms 2 448 188 → 2 457 431 bytes (870 KB gzip), largest tile 28 KB. Before/after pairs from one camera pose: /tmp/bld/ba-raio.jpg, ba-sw.jpg, ba-north.jpg, ba-south.jpg (viewed); recovered outlines on imagery /tmp/bld/recovered.jpg.
- Not done: the Avenida Central row and most of that block remain empty; only OSM mapping (or a licensed municipal dataset) can add them. 80 % of OSM outlines still use a default height.

### 2026-11-29 — passages through houses, raised buildings, structures (branch feat/passages-tunnels, feature braga-058)

- Owner ask: arches, roads, tunnels, schools "as real 3D maps do". Built on main 1e8be1f.
- Before: 99 roads.json pieces tagged tunnel=building_passage ran into solid houses (the street ended at a wall; the walker stopped there); 61 OSM buildings on a raised floor (min_level, min_height) stood on the ground over streets and squares (Largo de São Paulo); masts, chimneys, towers, tanks and memorials had no layer.
- `scripts/fetch-passages.mjs` (new, one Overpass request, cached `passages-raw.json.gz`) → `data/passages.json`: 105 passages outside landmarks (Arco da Porta Nova's way is the landmark's), 61 raised buildings, the gates and arches for the report. `src/passages.js` (new, pure): the passage plan, `raisedOf` (matched by centre both ways, so a redrawn building keeps its match), `cutsOf` (an opening per wall crossed, the vault path, the walk corridor; a way OSM maps only inside the house runs on 8 m to find its walls, for the house its end is in only), `vaultGeometry` (side walls and an elliptic vault, faces in). `src/facades.js` `wallWithCuts` draws a cut wall as columns from the arch (or a raised floor) to the top; `src/buildings.js` passes cuts, the raised floor and a soffit; `buildBuildings` returns `solids` (no raised buildings) and `corridors`; `src/walk-collide.js` `open` outlines and `src/walk.js` `open` keep the passages free. Building data, fetch-buildings and the facade seeds are untouched (cut at render time).
- `scripts/fetch-structures.mjs` (new, from the check-land cache) → `data/structures.json`: 278 items over the wide bbox (92 radio masts, 143 floodlights, 2 antennas, 7 chimneys, 5 towers, 2 water towers, 10 tanks, 1 silo, 1 obelisk, 15 memorials); skipped: building tag 39, in a landmark 13, rooftop/wall/underground 84, bell and clock towers, plaques. `src/structures.js` (new): one merged mesh, 7.4 k triangles, 1 draw call, bases are walk solids.
- Checks: `check-land` has a "drawn by a layer" column (structures.json, churches.json wayside, walls.json in the core) and a passages section (`scripts/passage-measure.mjs`, shared); `check-osm` prints "roads over and under things"; `check-walk` walks through the Norton de Matos passage; `city.mjs` steps passages and structures.
- Audited, not changed: road tunnels are hidden inside and 17 of 64 portals are drawn; the other 47 have a ground-level street within 2.5 m of the mouth (the terrain has no cuttings, so the tunnel road stays at ground level and a hood would stand in that street). Bridges: 255 decks on piers, as before. Schools: 128 OSM education amenities in the core, 105 drawn as school sites, 3 inside a site or landmark, 20 points in mixed-use buildings (flats, shops) left as they are; 8 building=school/kindergarten/college/university outlines outside a site are drawn as kind `public` (fetch-buildings maps the tag to `public`: buildings agent's file).
- Proof: npm test 249/249; npm run verify OK; check-walk full all passed; budget desktop 284 calls / 3.03 M, phone 164 / 1.47 M (base 281 / 3.00 M and 163 / 1.45 M); check:models unchanged 536565. Sheets viewed: /tmp/pass/before-p.jpg, after-p.jpg, inside.jpg, portals.jpg, before-tb.jpg, after-tb.jpg, after-s.jpg.
- Not done: depressed tunnel approaches (needs a terrain mask for cuttings); 17 passages lie on no drawn building (some under a building OSM does not join to the passage, e.g. Travessa Conselheiro Lobato meets a shop block the street runs through); walls outside the core bbox (about 1000 ways in the ring and outskirts); man_made=bridge outlines (decks come from the road ways).

### 2026-11-29 — lone school buildings, solid landmark parts (branch fix/schools-solid-parts, feature braga-059)

- Built on main 86679c0. Follow-ups from braga-058 (schools audit) and braga-055 (OSM parts outside landmark outlines).
- Schools: `scripts/fetch-buildings.mjs` maps building=school/kindergarten/college/university outside a school site to kind `school` (not `public`), with the school default height when OSM has none (`schoolLevel` from the name, kg for kindergarten, higher for college and university), no shop fronts, and `b.sc = 1`. `src/buildings-pack.js` carries `sc`; `src/buildings.js` attrsOf passes it; `src/facades.js` gives STYLE.SCHOOL to `sc` buildings inside HIST_M too (a site school there keeps the centre front). The audit's 8 (w525884711 A Minhota, w549737967, w570795457, w588139924, w591783411 ETeSP, w761697614, w761697616, w1301945641) plus 10 it missed: the 7 rings of r9077421 (west), w150359337 (university, centre), w1289182495 (Conservatório Bomfim).
- Cache gotcha: the building tiles in ~/Dev/braga-3d/data/.cache are from September; a re-run with them rewrites the whole file. The fresh tiles (one r0c0 file, the rest empty) are in ~/Dev/braga-3d-wt-polish2/data/.cache, with churches/schools/walls raw caches; with those, a plain re-run reproduces buildings.json byte for byte.
- Seed diff (/tmp/solid/seed-diff.mjs): 17567 buildings before and after, same gaps, every seed equal; 18 records changed, all the lone schools.
- Parts: 73 parts lie outside their outline; 33 in Bom Jesus (a walk_open landmark), 3 in other open ones or the Porta Nova gate, 4 synthetic (already solid), 31 OSM. A ray probe (/tmp/solid/probe-parts.mjs: a grid inside each part, top hit and its height) plus a shot per part: 24 drawn (landmark mass 72-100 %, median 5-20 m), the 7 Sameiro parts not drawn (ground only; the Cripta is a 0.2 m plaza). `cities/braga.json` walk_solid_parts lists the 24; `src/main.js` partSolids takes them. Pópulo, Congregados and São Marcos have open cloisters inside the solid outline; the walls close them, so no walker reaches them anyway.
- `scripts/check-walk.mjs`: a walker 9 m out walks at 4 parts (Sé chapel w953084304, Igreja dos Jesuítas, Casa dos Coimbras, São Marcos) and must stop at the wall. It fails on the main build (walker inside, centre free) and passes here (0.3 m from the wall). The first version gave up after 6 s, before the walker (1.4 m/s) reached the wall: now 10 s.
- Proof: npm test 250/250; npm run verify OK; check-walk full all passed (89 ok); budget desktop 284 / 3.03 M, phone 164 / 1.47 M (unchanged); check:models 536565. Sheets viewed: /tmp/solid/shots/schools-sheet-1.jpg, schools-sheet-2.jpg, parts-sheet-1..3.jpg, walk-before/after-ucp-braga.jpg, walk-before/after-sao-marcos.jpg.
- Not done: the Bom Jesus chapels (inside a walk_open landmark: their outline is not a wall); Escola Condução A Minhota is a driving school OSM tags building=school, so it takes the school front.

### 2026-11-29 — HUD v2 phase 0: check-hud report, baseline (branch feat/hud-v2, feature braga-060)

- braga-056 (social v1 phase 6): parked: local part done and merged in 1e8be1f; live launch waits on owner account steps (Workers Paid, wrangler login, secrets). Status stays in_progress.
- Spec: `docs/specs/play-mobile-v1.md` Rev. 5.1 (accepted at the EGM cap), committed with `git add -f` (docs/ is gitignored); the review files stay untracked. Owner defaults taken for every decision of section 10.
- `scripts/check-hud.mjs` (new, `npm run check:hud`): `--report` runs map, map-place, walk, walk-menu, walk-place, talk, mission, ride, game, chat at 390×844, 844×390 (touch, DPR 2), 820×1180 (touch), 1440×900 in en, pt and ru, with the iPhone insets of spec 3.8 and Europe/Lisbon; one row per state, size and language; JSON to `docs/evidence/play-mobile-v1/baseline.json`. The chat state starts the local social server on port 8790. Exit 77 without PLAYWRIGHT_CORE.
- Evidence archive (`docs/evidence/play-mobile-v1/`, forced into git like the spec): the four fault JSON files and the 12 screenshots spec 1.2 names, copied from /tmp/play-spec with the same names.
- Roadmap: row 6 of `docs/plan-next-program-2026-11-27.md` (in the main checkout; untracked, docs/ is gitignored) now points to this spec and braga-060; new row 12 "Festas" (Part B, play-mobile-v2.md).
- Baseline (base build f498a15, `node scripts/check-hud.mjs --base http://localhost:5481/ --report`): 120 rows, 0 failed to load. Means per state and size (targets under 44 px / overlaps / text under 12 px / coverage):

  | State | phone-p | phone-l | tablet | desktop |
  |---|---|---|---|---|
  | map | 24 / 0 / 6 / 42 % | 21 / 0 / 3 / 43 % | 29 / 0 / 11 / 38 % | 0 / 0 / 15.7 / 22 % |
  | map-place | 10 / 0 / 4 / 5 % | 13 / 0 / 4 / 5 % (3 off screen) | 10 / 0 / 4 / 2 % | 0 / 0 / 15.7 / 21 % |
  | game | 7.3 / 1.3 / 6 / 18 % | 7.3 / 2.3 / 6 / 23 % | 7.3 / 0 / 6 / 7 % | 0 / 0 / 6 / 4 % |
  | talk | 2 / 0 / 0 / 37 % | 2 / 0 / 0 / 47 % | 2 / 0 / 0 / 16 % | 0 / 0 / 0 / 11 % |
  | mission | 0 / 0 / 0 / 27 % | 0 / 0 / 0 / 24 % | 0 / 0 / 0 / 9 % | 0 / 0 / 0 / 6 % |
  | ride | 1 / 0 / 0 / 16 % | 1 / 0 / 0 / 16 % | 1 / 0 / 0 / 5 % | 0 / 0 / 0 / 3 % |
  | walk, chat | 0 / 0 / 0 / 16 % | 0 / 0 / 0 / 16 % | 0 / 0 / 0 / 5 % | 0 / 0 / 0 / 4 % |

  The chat row loads `?social=1` but opens no panel. Top faults match spec 1.2: map-mode targets (F5), the landscape place card (F6), the game HUD (F4), the talk dialogue on a landscape phone (F2, 47 % covered), the ride prompt (F3).

### 2026-11-29 — HUD v2 phase 1: the shell behind ?hud=2 (branch feat/hud-v2, feature braga-060)

- `src/hud-core.js` (pure): `layoutFor`, `createToastQueue` (cap 3, drop rule of 3.6), `pickAction`, `pickObjective`, `readHudSave`, `sheetInset`; `scripts/hud-core.test.mjs` (11 tests).
- `src/hud.js` + `src/hud.css` (own chunk, loaded only with the flag): the grid of seven slots per layout class, the HUD menu popover ("⋯", Left-handed, Report with ?report=1), the context button and the fine-pointer key chip, one toast line, the status line (text or a node), the objective, the banner (ends and becomes a toast when a sheet opens), one non-modal sheet (peek, full, the side panel; drag handle on phone-p), the capture-phase key handler of 3.9, `braga-hud-v1`, `--vvh`, the view inset events, mode scope by `data-hud-mode`.
- `src/walk.js` with `hud`: exit, view (eye icon), place chip and stick mount into tl, br, bc, bl; the place chip opens the `place` sheet (line, "Show on the map", photo) and the walk goes on; Report becomes a menu item; the touch run ramp (stick.r, gold border, run gait); the hint once per device as an 8 s toast; `setViewInset` (eased offset, cleared at walk end), `screenPoint()`, `state.speedM` and `state.runZone`. Without `hud` every path is today's.
- `src/main.js`: `HUD2` from `?hud=2` or `CITY.hud_default` (off everywhere); dynamic import of hud.js; `viewport-fit=cover` at run time; walk gets `hud` and `placeInfo`; `hud.onInset` → `walk.setViewInset`; `setMode('walk')` and `walk_start` (type = layout class or 'legacy') in the walk onEnter; `setMode('map')` on walk and game exit. `walls.js`, `schools.js` culling proxies copy `camera.view`; `share.js` clears the offset for the postcard. `events.js` and `src/EGM.md` document `walk_start`, `braga-hud-v1` and the flags. Three new strings in `src/locales/ui.js` (3.15).
- Proof: npm test 261/261; check-hud gate OK (564 assertions, screenshots /tmp/check-hud-gate, read: walk, walk-banner, walk-menu, walk-menu-left, walk-place-peek/full/panel per size); flag off: check-hud report rows equal to baseline.json except a map header flip that the base build shows too; check-walk full all passed (91 ok); budgets in feature_list.json.
- Deviations: the header and list-sheet safe-area rules live in `hud.css` (loaded only with the flag) instead of `style.css`; the place sheet puts the photo under the button so a peek sheet shows the button; on phone-p the peek sheet's bottom sits 8 px above the higher of `bl` and `br` (with no context action `br` is only 48 px tall, and the sheet covered the stick); `hud.hintSeen` (get/set) is an addition to the 4.2 API; "at the ring" in the ramp test is 0.99 radii.
- Not in phase 1 (later phases): missions, social, coder, learn and the game HUD in slots; `ui.setToastSink`; assertions 11 and 12 beyond the walk, menu and place states.

### 2026-11-29 — one paving on the Largo do Pópulo (branch fix/populo-square, feature braga-061)

- Owner report: "igreja populo still awful: 2 layers one above another" (live, /play, winter day). Built on fix/schools-solid-parts (main 86679c0 + braga-059).
- Measured (surface stack with vertical rays, served build): two pavings on the square. (1) `calcada-squares` (streetscape.js, OSM w363504384) at heightAt + 0.43 m. (2) the populo model's own paving (`drapePoly` on the same way, 8 m cells, the tile grid the owner saw) plus its parterre, walks, trees and benches, 4.0-5.4 m over the drawn ground. The walker stayed on the calçada and walked under the slab; in walk view the benches hung in the air.
- Why: populo had no `rule.pad`, so `fit.js` levelled the model box after the build. The square lies uphill of the church base: the drawn ground there is a level pad (-7.0 m, 4-5 m under the raw DEM at the east edge). `footprint.ground` stayed the raw DEM, so every model piece on the square floated by that much. History: a8edb83 (2026-09-30, scripts/add-populo-square.mjs) added the model paving; the calçada layer came on 2026-10-04 (53b6c20) on the same OSM way, and nothing removed the model's copy. It never worked.
- Fix: `populo.rule.pad = { parts: [church, convent, square, garden] }` (the same pad, now known before the build, so `footprint.ground` is the level ground); the model draws no paving on the Largo; the parterre, walks, trees and benches stand on the calçada (`PAVE` 0.432 m, kept in step with RIBBON_LIFT by the test); `insetBed` simplifies the OSM ring (Douglas-Peucker 6 m) before the 9 m inset (the raw offset folded and put grass and trees over the street and the church forecourt); `fit.js` `rule.cityDrawn` counts the Largo in the plan size (the never-shrink check). Benches now stand on the bed (they floated 0.6 m over it).
- Same fault elsewhere: `nogueira.js` draped its garden on the raw DEM over a default pad (up to 5.7 m: a raised slab with hedge walls); same fix (`rule.pad` parts house + garden; pad 44.0 x 151.3 m, was 44.4 x 152.3). Every other builder on `footprint.ground` already declares its pad. No other landmark model paves a city square (the new test checks every model over every central square; Santa Bárbara's Fonte dos Castelos on the Largo do Paço covers 4 %, a fountain).
- `scripts/landmark-squares.test.mjs` (new): PAVE matches the calçada; insetBed stays inside; no model surface off the calçada band over more than 10 % of a city square; every builder on `footprint.ground` declares its pad. Fails on main (populo 1342/1349 samples, 5.44 m; nogueira undeclared), passes here.
- Proof: npm test 253/253; npm run verify OK; check:models 535 360 (populo 24 775 → 23 570); check-walk full all passed (91 ok); budget desktop 282 calls / 3.01 M (was 284 / 3.03 M), phone 164 / 1.47 M. Walker across the square on three lines: 0.43 / 0.51 / 0.55 m, largest step 0.08 m. Screenshots (viewed): /tmp/populo/{before,after}-{owner,oblique,top,walk,nogueira}.jpg.
- Not done: the walker can climb a model bench (0.45 m, under the 0.6 m step); the Campo da Vinha strip (OSM park w287120520) lies under the street ribbons and the town plate, so its grass shows only as a thin edge; the level pad itself digs the square up to 4.5 m under the raw DEM and ramps out east (unchanged, the streets agree with it).

### 2026-11-30 — HUD v2 phase 2: missions, social and the coder in the shell (branch feat/hud-v2, feature braga-060)

- Branch fast-forwarded to main 237d388 (phases 0-1 and braga-061) before this work was committed.
- `src/street-missions.js` with `hud`: every inner node cached at creation; no `.sm-prompt`, no keydown listener; a 4 Hz tick sets `mission-talk` (E, 40), `mission-ride` (F, 20), `mission-off` (F, 50), the `ride` status ("23 km/h") and the `mission` objective (`.sm-bar` in tc); the dialogue opens as the `mission` sheet (title = speaker; a second `say()` keeps the sheet); `hush()` closes it; banners through `hud.banner` (pass and fail 2.2 s); the hurry clock adds " !". Missions take Roboto Flex (owner decision 10 default).
- `src/social.js` / `social.css` with `hud`: the column in `rc`; People (`peek`) and Chat (`full` on phone-p) as sheets, in the order hud.open → show → focus; `closePanel()` closes the sheet; toasts via `hud.say`; no `--vvh` write; `.is-short` / `.is-tiny` from the open sheet body's height; no `is-social-sheet`; today's phone sheet rules scoped to `html:not([data-hud])`.
- `src/balcony-coder.js` with `hud`: the `coder-chat` action (T, 30) instead of `.bc-prompt` and its T listener; in walk mode the panel opens as the `coder` sheet (`full`, focus on the input), `hide()` closes it.
- `src/ui.js`: `setToastSink`; `main.js` sets `hud.say` as the sink on walk start and clears it on walk end; missions, social and the coder get `hud`. New strings Falar / Descer / Montar (3.15).
- `scripts/check-hud.mjs`: gate states talk, mission, mission-pass, ride, chat (the chat state opens its panel; People at peek with a touch drag on the stick), coder checks inside talk; learn skipped with a note (no `src/learn*.js`). Coverage now counts the exact union of boxes (1 px cells): 5 px cells rounded each box outward and put chat phone-l ru at 45.5 % against the 45 % limit (box sum 44.5 %); exact, it is 44.1 %.
- Proof: npm test 264/264; check-hud gate (walk, walk-menu, walk-place, talk, mission, mission-pass, ride, chat; 4 sizes x en, pt, ru) 1737 ok, 1 fail (chat phone-l ru coverage, the 5 px rounding above); rerun of chat at phone-l with the exact measure OK (74 assertions; 44.2 / 43.4 / 44.1 %). Screenshots /tmp/hud2.

### 2026-11-30 — tunnel portals in a sunken cutting (branch fix/tunnel-portal, feature braga-062)

- Owner report "fix tunnel" (live, Praça da República, spring day): a grey box with a sloped front out of a raised grass block on the pavement, a road and a yellow line running into it. Built on main 237d388.
- What it was: `portalGeometry` in the `road-structures` mesh at the Túnel da Avenida Central (way secondary_link, layer -1): a 7.4 m head wall and wing walls (the wedge) with an 11 m hood under an earth-and-grass roof (the grass block), all at the road's ground level: the terrain has no cuttings, so the tunnel road stayed on the ground (braga-058 audit). The 127 m approach is an untagged secondary_link (the real ramp). All 17 drawn portals stood on flat ground (0-1.3 m relief). The yellow line is the Avenida Central landmark outline (map overlay). The walker could stand inside the hood.
- Fix: `src/tunnel-cuts.js` (new, pure) `planCuts`: every road tunnel 5.6 m under the ground and hidden; a cutting where the approach runs free (one car way on, no bridge, no other car way within the cutting plus its width; a footway may run along the parapet; a street over the mouth moves the face out): ramp 48-64 m, 10 % (14 % at most), 8 m vertical curves. `net.Y0`, `net.CW`, `net.cuts`; `surfaceY` gives the floor across the carriageway and the old ground beyond (sidewalks, lamps stay up). `road-structures.js` `cuttingGeometry`/`tunnelStructures` replace `portalGeometry`: floor with edge lines, retaining walls, the face with a framed dark opening and 10 m of dark mouth (inside, renderOrder -4), a depth-only opening at the walls' top (-2), parapets 1 m (structure mesh). The traffic meshes draw at -3 (`life.js`), so cars on a ramp show. Cutting outlines are walk and crowd solids (`roads.js` api.polys → `main.js` extraPolys). `check-traffic` exempts cutting ways from "below the ground" and counts cuttings.
- Result: 12 cuttings (portals 7, 8, 9, 10, 13 Avenida Central, 20 Liberdade, 25, 32, 33, 38, 40, 59); 52 portals undrawn, among them 10 that had a box (twin bores side by side, a junction at the mouth, a short approach): list in feature_list.json.
- `scripts/tunnel-cuts.test.mjs` (new): ramp grade; the cut rim over the ground layers; nothing of a cutting above the ground but parapets on its outline; the Avenida Central cutting exists, vehicles drive the floor, the tunnel is under the ground, no car way crosses an opening. Fails 4/4 on main, passes here.
- Proof: npm test 268/268; npm run verify OK; check-walk full all passed (91 ok); budget desktop 282 / 3.02 M, phone 167 / 1.47 M (main 282 / 164); walker teleport into the cutting fails (succeeds on main). Screenshots (viewed): /tmp/tun/final/ba-owner.jpg, ba-top.jpg, ba-walk.jpg, sheet-cuts.jpg, sheet-gone.jpg.
- Not done: twin-bore cuttings side by side (one wide cutting with a middle wall); live buses (`livebus.js`) drive at heightAt and ignore tunnels and cuttings; the far-view road lines on a ramp lie under the ground (a gap in the line at distance).

### 2026-11-30 — HUD v2 phase 3: the game HUD and map mode; braga-060 passing behind ?hud=2 (branch feat/hud-v2)

- `src/game-hud.js` with `shell` (spec 3.4, 4.3): Exit and (tablet, desktop) the tile panel in `tl`; one score chip in `tr` left of "⋯" (phones: score, level, shard count, combo over 1; tablet and desktop: level track, discovery and best, combo under the chip); `.game-mission` as the `game` objective (phones: arrow and distance, a tap opens the new `game-clue` sheet; tablet and desktop: clue too, Go inside `tc`); Orbit, Overview, Echo as round icon buttons in `br` (phones a 2x2 grid with Go beside the lift column; tablet and desktop a column, lift beside the stick in `bl`); flight and scan as `bc` status nodes (the scan wins while it runs); Sound and Help as menu items; help (`peek`; touch rows on a coarse pointer, key rows on a fine one, new lift row), finale (`full`, closes with its 7 s timer) and clue as sheets; the game banner through `hud.banner(…, { s: 2.6 })`. Every slot node carries `data-hud-mode="game"`; inner nodes cached before the move. `src/game.js` passes `shell` and exposes `game.hud` for tests; `main.js` gives `shell: hud` and calls `hud.setMode('game')` in the game onEnter. String 'Звук' → Som / Sound.
- `src/style.css` (map, F5 and F6, only under `html[data-hud]`): 44 px header buttons, search, time drop-down, menu toggle, chips, list rows, tabs, Layers / Retry, place-card buttons and a 44x44 close; 12 px for `.place-tag`, `.hbtn-label`, the scale label, the search key and the card meta; the list sheet peeks at 30 dvh on phones with the chips in one scrolling row; the loading pill under the header; on phone-l the place card is a right panel `min(340px, 40vw)` and the list a 290 px left panel.
- `scripts/check-hud.mjs`: gate states map, map-place (assertions 1-4 over the page's own targets, F6 geometry at phone-l) and game (every piece in its slot, chip size, centre third, banner, scan / flight status, the menu items, help rows per pointer, Escape and "Got it", the clue sheet and W flying with it open, the finale closing in about 7.5 s, game → walk → game mode scope).
- Proof: npm test 264/264; npm run verify OK (1 skipped, data not produced yet); check-hud gate, every state at 4 sizes x en, pt, ru: OK, 2320 assertions (phone-p 699, the rest 1621; build served from /tmp/hud3-mine-dist on 5571). npm run check:social (internal, port 8797) all passed, 368 ok. Flag off: check-hud --report vs baseline.json 120 rows, 109 equal, 11 map rows differ only by the Layers pill position (the phase 1 load-time flip); check-walk full all passed (91 ok). Budget (--budget only): no flag desktop 282 / 3.01 M, phone 164 / 1.47 M; hud=2 the same.
- An earlier gate run had one fail, talk phone-l en "[12] objective back in 504 ms (≤ 500)", while two other Playwright runs shared the machine; the quiet rerun passed. The 0.5 s budget is tight under load.
- Screenshots (read): /tmp/hud3-final/{talk-peek,mission,game,chat-full}.phone-p.en.png, {talk-panel,mission,game,chat-panel}.phone-l.en.png, {talk-panel,mission,game,chat-panel}.desktop.en.png, map.phone-p.en.png, game-help-peek and game-finale phone-p.
- Deviations: on phone-l the map list is a left panel, not a 30 dvh sheet (one row would not fit under the tabs and chips); on a desktop with a mouse `br` shows in game mode (the actions need a home; spec 3.2 shows `br` only with `anyCoarse`); the map fixes also cover the scale label, search key, Layers / Retry and the card meta, all on the phase 0 list.

### 2026-11-30 — Learning v1 phase 0: id, anchors, gzip baseline (branch feat/learn-v1, feature braga-063)

- Spec: `docs/specs/learn-v1.md` revision 4 (EGM rounds 1-5; round 5's two Majors are in the text: line 532 skips the data cases without `data/learn.json`, line 571 runs `check-walk.mjs --budget off`), committed with `git add -f` (docs/ is gitignored); the review files stay untracked in the main checkout.
- Prerequisites: roadmap items 2 (walk budget), 2a (verify runs the unit tests: `scripts/verify.mjs` step "unit tests" runs `npm test` first) and 3 (perf port) are merged in main 2234178.
- Feature id: braga-063 (the spec expected braga-041; braga-062 was the last id, no branch claims 063).
- Anchors found again by code text on 2234178 (spec line → now):
  - `main.js`: `const LITE = perf.lite` :67 → :74; `const PLAY` :74 → :84; `let missions` / `let missionsLoad` :723 → :821-822; walk `street: () => life?.street?.built ?? null` :1299 → :1419; the missions loader `if (PLAY && CITY.walk_districts?.length && !missionsLoad)` :1312-1316 → :1443-1448 (now passes `hud`); `debug.walk = walk` :1327 → :1460; page keydown :1514 → :1647, `walk.onKey` hand-off :1522 → :1656; `missions?.update(dt)` :1925 → :2059; `debug.frames` :1961 → :2096; `createLife({ ... lite: LITE ... })` :2150 → :2288; `outlines` :256 → :285.
  - `life.js`: `get street()` :1372; `setStreet(on)` :1334-1338 → :1380-1384 (`street.object.visible = !!on`); `retryStreet()` :1341-1344 → :1387-1390.
  - `street-missions.js` (HUD v2 changed it): `MISSIONS` :65; `UI.close` :119; `say()` :289; `hush()` :314; `talk()` :319 (find at :325); `start()` :339; `end()` :348; walk-away rule :481; run block :499-526 (`stopBeam.visible = true` :502, `dist` :505, reach :519); `state` :536.
  - `streetscape.js`: `FURNITURE` :486; `built = build(...)` :573; `const F = {}` / key loop :1341-1342; `KEEP` :1622. `pois.js`: `ICON` :297, `SIGN_KINDS` :299. `check-walk.mjs`: options :44-51 (`BUDGET` default `on`), `PLAYWRIGHT_CORE` :64-66, lane check :131.
- Gzip baseline (success measure 6), `npm run build` on 2234178: `dist/static/index-B8pCjYvO.js` 1,087.21 kB, vite gzip 415.81 kB; `gzip -9c | wc -c` 410 967 bytes (the spec's 370 323 is from 2026-11-26).
- Proof: npm test 268/268; npm run verify OK (1 check skipped, data not produced yet).

### 2026-11-30 — Learning v1 phase 1: street kinds, the errand engine in street-missions.js, check-learn step 8 (branch feat/learn-v1, braga-063)

- `src/street-kinds.js` (new, no imports): `SIGN_ICON` (the old `ICON` of `pois.js`) and `FURNITURE_TYPES` in `FURNITURE` key order. `pois.js` imports `SIGN_ICON as ICON`; `streetscape.js` builds `F` from `FURNITURE_TYPES`. No change in behaviour.
- `src/street-missions.js` (spec 4, re-anchored on the HUD v2 code): `addExtra(mission, hooks, onError) -> detach | null`; `all()` in `talk()`; `callHook` guards every hook (one `console.error`, `drop`, `onError`); `drop(id)` ends a running extra with its `dropped` line; `end(ok, why)` calls `pass()` after `run = null`; untimed runs (`seconds: null`: no clock, no time fail, gain = points, `setLeft` a no-op, `.sm-clock` hidden per start); `advance()`; a `dialog_at` stop sets `run.waiting`, hides the stop beam within 5 m and calls `open(person, ctx)` on foot with no dialogue open; the dialogue stays open within `REACH_M`; `talk()` reopens it while waiting and shows the give-up dialogue (`giveup-close`, `giveup`) to the giver of an untimed run; `say(p, text, actions, { sub, card })` with rich actions (`sub`, `data` → `data-learn`); `state.run` adds `waiting` and `beam`. Under `?hud=2` the dialogue is still the `mission` sheet (say/hush unchanged in that part).
- `src/street-missions.css`: `.sm-sub`, `.sm-card`, `.sm-btn-sub`, their `[hidden]` rules, and a scroll limit on the legacy dialogue (`.sm-root > .sm-dialog`, 100dvh − 300 px; the HUD sheet scrolls on its own).
- `scripts/check-learn.mjs` (new): options `--base`, `--out`, `--profile`; exit 77 without `PLAYWRIGHT_CORE`; profiles desktop, phone (Pixel 7), small (360×740 touch); every context Europe/Lisbon, ru-RU, `serviceWorkers: 'block'`; the speech stub init script; `goNear`; step 8 only.
- Beyond the spec text (round 4/5 nits, cheap): `addExtra` also refuses an unknown giver or person stop (5-8); Accept starts a mission only while it is still in `all()` and no run exists, and `drop` hushes the giver's open offer (5-13); `onError` is called inside a try.
- Proof (build of this phase, preview on :5491): npm test 268/268; npm run verify OK; `check-learn.mjs` step 8 ok on desktop and phone (pasteis 950 points, clock shown, no learn element, no page or shader error; small has no phase 1 step); `check-hud.mjs --states mission,talk --query hud=2` OK, 510 assertions; `check-walk.mjs` full all passed (91 ok) with the budget: desktop 282 calls / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191), as on main. Screenshots (read): /tmp/learn-p1/step8-pass.{desktop,phone}.jpg, /tmp/learn-hud/mission.phone-p.ru.png, talk-panel.desktop.en.png.

### 2026-11-30 — Learning v1 phase 2: learn-core.js, speech.js, unit tests (branch feat/learn-v1, braga-063)

- `src/speech.js` (spec 6): `canSpeak`, `sameLang` (`_` → `-`), `pickVoice` (exact language only), `onVoices`, `speak`; every browser call guarded; Node imports it.
- `src/learn-core.js` (spec 1, 2, 3, 5, 7): `INTERVALS`, `SESSION_MAX`, `STORE_KEY`, `dayNo`, `learnAllowed` (first row wins), `inHours`, `greetFor`, `nearestOnOutline`, `buildCandidates`, `byDistance`, `pickNearest`, `ltMask`, `coversWrong`, `migrateSave`, `createStore`. Imports only `METRES_PER_UNIT` from `geo.js`; no `import.meta`, no global.
- `scripts/learn.test.mjs`: street kinds (and that `FURNITURE` keeps the `FURNITURE_TYPES` order), gate, greetings, mask and cover, pick, byDistance, candidates (lite, night, no table, no street), dayNo, store (boxes, due order and cap, unknown keys, errands, blocked and flaky storage, bad JSON / v 2 / bad items), speech. The data cases are in the same file and skip without `data/learn.json` (the fork case).
- Deviations: the tie rule compares whole centimetres (`Math.round(d * 100)`), because "within 0.01 m" is not transitive for a sort (round 5 nit 5-15); `tryKind(kind, errandId)` takes the errand id (round 4 nit 4-9; the core holds no errand id); `migrateSave` also resets a non-object `errands` and repairs `tries` (kinds only, last 20) and `passes` (round 4 nit 4-8); `list()` returns `[{ key, box, due, added, n, lapses }]` for known keys in add order; `add` and `answer` return whether they changed the save. The draft files in the main checkout (src/learn-core.js, src/speech.js, scripts/learn.test.mjs, 2026-11-29) were read, not reused: the draft `migrateSave` dropped keys not of the p:/g: form and ignored `known`, and its tie compare was not transitive.
- Proof: npm test without data/learn.json: 297 tests, 286 pass, 11 skipped (the data cases), 0 fail.

### 2026-11-30 — Learning v1 phase 3: data/learn.json, check:pt (branch feat/learn-v1, braga-063)

- `data/learn.json` (new): the section 9 tables word for word (16 UI labels, the mission, the errand, 22 glossary entries, 13 phrases), every line `reviewed: false`, `review.status` "not-reviewed". `data/lt-exceptions.json`: `[]` (no false positive needed). `deliberate_error.rule` = `GENERAL_GENDER_AGREEMENT_ERRORS`, so the main error "uma galão" stays; the fallback "um galões" is not used.
- `scripts/check-pt.mjs` (new, `npm run check:pt`): spec 8; the matched text is `sent.slice(offset, offset + length)` of the sent text and glossary offsets shift by `'Isto é '.length` (round 5 nit 5-16); it also sends each `deliberate_error.right` in the glossary frame (round 5 nit 5-20).
- LanguageTool: 6.6 (build 2025-03-27), from https://languagetool.org/download/LanguageTool-stable.zip, zip sha256 53600506b399bb5ffe1e4c8dec794fd378212f14aaf38ccef9b6f89314d11631 (also in ~/.cache/languagetool/lt.zip.sha256); unpacked at ~/.cache/languagetool/current (390 MB). Started with `java -cp ~/.cache/languagetool/current/languagetool-server.jar org.languagetool.server.HTTPServer --port 8081` (localhost only), stopped after the runs. Canaries unchanged: "Estou tocando no ônibus." (AVOID_GERUND, MORFOLOGIK_RULE_PT_PT_DIALECT), "A resposta está correcta." (PT_AGREEMENT_REPLACE_CORRECTA).
- `scripts/learn.test.mjs`: the data cases of spec 10 (lines, review state, ids, glossary binds, references, choices and masked spans, greetings, no answer leaks, UI, mission, pt-BR guard).
- Proof: `npm run check:pt` exit 0 ("81 texts sent", "check:pt: OK", server http://127.0.0.1:8081, LanguageTool 6.6, the deliberate error caught by GENERAL_GENDER_AGREEMENT_ERRORS, "calendar: no data/calendar.json, skipped"); `LT_URL=http://example.com:8081` exit 2 "refused: not local"; no server exit 2 with the install steps. npm test 297/297; npm run verify OK (1 skipped). Main chunk gzip -9 411 028 bytes (baseline 410 967; +61 from the street-kinds module; no learn chunk yet, nothing imports learn-core.js or speech.js). On this build (preview :5491): `check-walk.mjs --budget only` desktop 282 calls / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191); check-learn step 8 ok on desktop and phone (screenshot read: /tmp/learn-p3/step8-pass.desktop.jpg).
- pt-PT: LanguageTool checks grammar and spelling only. Native questions 1-9 of the spec stay open; doubts I share: «a gelataria» (pt-PT usually «geladaria», question 8), «junta» vs «acrescenta» in the impolite note (question 1), "Boa noite" from 19:00 all year (question 3). The ru notes of EGM round 5 (Потише → Спокойно, Отказаться → Сдаться, «Мне галао» loses the politeness of «Queria») are not applied: the spec text was kept.
- Next: phase 4 (src/learn.js, src/learn.css, the main.js lines, the vercel.json header, check-learn steps 1-7 and 9-11, src/EGM.md, AGENTS.md, the check:learn script, then the feature to passing).

### 2026-11-30 — Learning v1 phase 4: learn.js, HUD v2, check:learn; braga-063 passing (branch feat/learn-v1)

- `src/learn.js` (lazy chunk) and `src/learn.css`: spec 1, 3, 4, 5, 7. Fetch with a 5 s timeout, the review gate, `addExtra` for the galão errand (states choose, wrong, right, farewell; replies shuffled once per run; `.learn-fix`; footer on every card while marked), the glossary scan every 0.25 s on drawn layers only, the chip, the glossary card, the phrase book (session of at most 20, review cards with `data-key`), speech only with an exact pt-PT voice, `debug.learn`. `main.js`: `LEARN` (in `start()`, because `CITY` is loaded there), `let learn`, the loader of spec 1 (plus `hud`), `learn.update` in try/catch. `vercel.json`: `X-Robots-Tag: noindex` on `/data/learn.json`. `npm run check:learn`. `src/EGM.md`, `AGENTS.md`.
- HUD v2 (`?hud=2`): no chip, no book button, no key listener; the chip is the `learn-look` action (L, priority 10, label Смотреть / Ver / Look, new string in `ui.js`), the panel the `learn` sheet (peek, title = word or book), the book a walk menu item "<book> · <due>" (re-added when the count changes), the "not reviewed" pill in `tr` (two lines, not an ellipsis). The errand runs in the `mission` sheet like every mission dialogue.
- Bug from phase 3 fixed (`street-missions.js`): a dialogue stop opens its dialogue once per arrival (`run.held`); a close within REACH_M (the sheet's Close, Escape) holds until the walker leaves REACH_M; "Talk" still opens it. `state.run.held` added. check-hud `learn` checks it at every size and language.
- `scripts/check-hud.mjs`: the `learn` state runs when `src/learn.js` exists: the pill in tr, no own chip or book, the menu item opens the learn sheet, Look at a sign or object (key chip / context button label), one press opens the card once, L does nothing with the errand sheet open, the errand in the mission sheet, the hold rule and the reopen after 9 m; assertions 1-6, 8, 9, 11 at each sheet height.
- pt-PT decisions (data changed once):
  1. «gelataria» → «geladaria» (id, word, line). Priberam has both (https://dicionario.priberam.org/geladaria, /gelataria: "Estabelecimento onde se fabricam ou vendem gelados"); its usage note calls gelataria (from Italian gelato) less preferable, and Ciberdúvidas recommends geladaria (gelado + -aria; https://ciberduvidas.iscte-iul.pt/consultorio/perguntas/geladaria-outra-vez/9915). LanguageTool 6.6 does not know "geladaria" (MORFOLOGIK_RULE_PT_PT): one entry in `data/lt-exceptions.json` with that reason. Spec table row updated.
  2. «junta» kept. Priberam "juntar" sense 3: "Acrescentar (algo) a. = ADICIONAR" (https://dicionario.priberam.org/juntar); "acrescentar" is defined as "Juntar uma coisa a outra" (https://dicionario.priberam.org/acrescentar). Both are right; the naturalness question stays with the native reviewer (spec question 1).
  3. "Boa noite" from 19:00 all year kept. Priberam: boa-noite "Cumprimento de chegada ou despedida que se faz a alguém à noite"; tarde "Espaço do dia compreendido entre o meio-dia e o anoitecer"; noite "Tempo compreendido entre o crepúsculo vespertino e o matutino". So the switch is dusk, which in Braga moves from about 17:30 (December) to about 21:30 (June); the schema has whole fixed hours, and 19:00 sits in the middle. Seasonal hours stay a reviewer question (spec question 3).
  `npm run check:pt` exit 0 after the change (local LanguageTool 6.6 on 127.0.0.1:8081, started for the run and stopped; port free afterwards).
- Deviations: `learn.js` does not import `data.js` or `traffic-model.js` (a local `assetUrl` from `import.meta.env.BASE_URL` and a Lisbon-hour `Intl` formatter): importing them made Rollup move `city.js` from a shared chunk into the main chunk, +1 494 bytes gzip (over the 1 kB limit); now +292. `createLearn` takes `hud`. The book panel's count has no `data-learn` (the spec makes `due` the book button's child, unique). check-learn step 2 asserts the fixed clock on `about:blank`; step 7 uses `page.reload()` (a goto that differs only in the hash stays in the document); step 10 uses `#walk&live=1` (a `weather=` key turns live mode off, so `setNow` would not move the sun), answers the weather fetch with 503, and tries 20 candidates spread over the sorted list (the nearest 20 all lie by the Arco da Porta Nova, where `.walk-place` shows); `--steps` filters steps. `book` refreshes on open (`openBook`).
- Proof (build of this phase, preview :5591): npm test 297/297; npm run verify OK (1 skipped); `npm run check:learn` all passed, 189 ok; check-hud `--states learn,mission,talk` OK 1179 assertions, `learn` again after the pill change OK 669; check-walk full all passed (91 ok); `--budget only` desktop 282 calls / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191), same with `--query "hud=2&learn=1"`; main chunk gzip -9 411 259 bytes (baseline 410 967, +292), `dist/static/learn-*.js` 13.9 kB (5.9 kB gzip). Without `?learn=1`: check-learn step 1 (no learn request, no `.learn-root`) and step 8 pass, check-walk full and the budget unchanged.
- Screenshots (read): /tmp/learn-p4/errand-error.phone.jpg, errand-error.desktop.jpg, review.phone.jpg, overlap-chip.small.ru.jpg; /tmp/hud-learn2/learn-errand-peek.phone-p.ru.png, learn-errand-panel.phone-l.en.png, learn-errand-panel.desktop.pt.png, learn-look.phone-p.en.png.
- Not done / noticed: the native pt-PT review (questions 1-9 of the spec) blocks going public; the legacy learn panel (bottom 140 px) can sit over the place button and the stick on a phone (the spec's overlap list does not include the panel); the HUD start banner turns into a toast that stays in `bc` while the errand sheet is open on phone-l.

### 2026-11-30 — Calendar phase 1: data/calendar.json, calendar-core.js, demand.js (branch feat/calendar, braga-064)

- `data/calendar.json` (new): 11 entries. Semana Santa 2026 (verified), 2027 and 2028 (computed from Easter: 21-28 Mar 2027, 9-16 Apr 2028); Braga Romana 2026 (press; the official site has the year but not the days), 2027 to-verify; São João 2026 (press for the range; the 24 June closing fireworks read on saojoaobraga.pt), 2027 to-verify with its feast-day peak; Noite Branca 2026 and 2027 (verified on noitebranca.braga.pt: "3 a 5 de setembro de 2027" is new since the spec); Braga é Natal 2026 (verified), 2027 to-verify. Every `verified_on` is 2026-11-30 (re-read that day with WebSearch/WebFetch; cm-braga.pt not opened).
- Blurb fixes from the source check: São João no longer says the Avenida lights go on on 23 June (they go on on 17 June, "Faça-se Luz!"); it names the Picoto fireworks of the 23rd-24th night and the Avenida fireworks on the 24th. pt-PT: «ficam abertos até tarde», «ganha um mercado de Natal», «cortejos». All texts keep `reviewed: false`.
- `src/calendar-core.js` (pure): `crowdAt`, `listAt`, `calendarErrors` (unknown entry keys are errors; a missing `peak` or `place.at` counts as null), `freshnessWarnings`, `SEASON_KEYS`, `TIME_KEYS`. `src/demand.js`: the curves moved from `people.js` unchanged, `SAO_JOAO` is `CROWD_CURVES['festival-night']`, the date test kept for phase 1. `people.js` re-exports `pedestrianDemand` and `DEMAND_MAX`.
- `scripts/check-calendar.mjs`, the `calendar` step in `verify.mjs`, `scripts/calendar.test.mjs` (phase 1 tests; the key test matches `export const SEASONS = [...]` by regex, round 5 design-5-5).
- Deviation: the spec checkpoint `check-calendar --today 2026-11-27` now fails by design (verified_on 2026-11-30 is after that day); it runs with `--today 2026-11-30`. The listAt test asserts the first two "upcoming" rows, because Noite Branca 2027 is now dated and joins "upcoming".
- Proof (preview :5577): npm test 310/310; npm run verify OK with RUN/PASS calendar; check-calendar --today 2026-11-30: 11 entries, 0 warnings; check-walk full all passed, budget desktop 282 calls / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191).

### 2026-11-30 — Calendar phase 2: the São João crowd from data (branch feat/calendar, braga-064)

- `demand.js`: `pedestrianDemand(hour, weekend, crowd = null)`; the date test is gone. `calendar.js`: `loadCalendar()` (one fetch, `cache: 'no-cache'`; a 404, the SPA fallback, a rejected fetch or a body without `entries` resolves `[]`), `calendarCrowdAt`. `main.js`: `calendarLoad` beside the quest preload, `__braga.calendar = { entries, crowdAt }`, `crowdAt: calendarCrowdAt` into `createLife`; `life.js` hands it to `createStreetscape`; `streetscape.js` defaults it to `() => null` and records `live.crowd`. `EGM.md`, the `people.js` header. The "[1] only" test is replaced by the phase 2 tests.
- `scripts/check-calendar-ui.mjs` step 1 (`--steps`, `--profiles`). Preset cases use `#walk&live=0&time=sunset` (round 5 design-5-1) and `intro=0`.
- Proof (preview :5577): npm test 311/311; verify OK (PASS calendar); check-calendar-ui step 1 all passed on desktop and phone; check-walk full all passed, budget unchanged (desktop 282 / 3.03 M, phone 167 / 1.47 M).

### 2026-11-30 — Calendar phase 3: the "In the city" tool, "Go there" visits, the live-mode walk exit fix (branch feat/calendar, braga-064)

- `calendar.js` `mountCalendar`: `#calendar-toggle` in the Menu's modes group (an SVG calendar icon, label "Na cidade"), `section#calendar` with the groups current / upcoming / to-verify, cards with `#calendar-go`, `p.calendar-source`, `p.calendar-unconfirmed` (press, computed), `p.calendar-unreviewed`. Opening always shows the list. Esc in a capture listener. `calendar.css`: porcelain like `.detail` (round 5 codebase-5-1), its geometry, z-index 3.
- `live.js`: `wallInstant` (the `?now=` parse), `visitAt`, `endVisit`. `seasons.js`: `chosen`, `apply(..., { visit })`, the hash keeper on `chosen`, `setSeason(name, { visit })`, `get chosen`. `main.js`: `visit`, `cal`, `guide`; `goThere`, `beginVisit`, `endVisit`, `closeOthers`; `startMode` closes the panel without a focus move and its walk branch takes `{ at, heading }` and returns whether the walk started; `select` and `openRoute` close the panel; `currentHash` keeps the visitor's time and season; `applyHash` ends a visit first; `modeCtx.onExit` skips `setTime` in live mode (the pre-existing bug: a walk in live mode ended live mode); the walk `onExit` ends the visit; the walk `onEnter` closes the panel (round 5 readiness-5-1); `__braga.calendar.visit`. `locales/ui.js`: the 4.4 strings.
- HUD v2: the map topbar and its Menu are the same under `?hud=2`, so the tool is reachable in both HUDs; in walk mode the topbar is hidden in both (no calendar in walk mode, as the spec says).
- pt-PT changes from the spec table, after a review: «Fonte: {source}, consultada em {date}» (fonte is feminine), «Ao sair do passeio, volta o dia de hoje.» (the spec line «Sair do passeio volta a hoje» is awkward). «Ir lá» kept (the reviewer would prefer «Ir até lá»; the spec and festas name «Ir lá»).
- `check-calendar-ui.mjs` steps 2-10 (`--viewports`, `--profiles`, `--steps`, `--query`); profiles use `intro=0` (round 5 design-5-2); step 5 also asserts the scene date 2026-12-01; step 9 uses `.callout.is-open` (the place card).
- Proof (preview :5577): npm test 312/312; verify OK (PASS calendar); check-calendar --today 2026-11-30 0 warnings; check-calendar-ui all steps, desktop and phone, L and P: all passed, 134 ok (step 3 in L is the live-mode exit fix: atmosphere stays `live`, `braga-live` stays `1`); steps 2-10 with `--query hud=2`: all passed, 110 ok; check-hud `--states map,map-place --query hud=2` OK (159 assertions); check-learn all passed (189 ok); check-walk full all passed (91 ok), budget desktop 282 / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191). braga-064 passing.
- Screenshots (read): /tmp/cal-ui/{list,card,visit}.{desktop,phone}.{L,P}.jpg; /tmp/cal-ui-hud2/list.desktop.L.jpg, visit.phone.L.jpg.
- Noticed, not touched: in profile P a plain walk exit writes an empty hash (`live=0` was only in the link and is not saved), so a reload turns live mode back on; the legacy walk toast covers the walk hint line on a desktop; `check-walk.mjs` loses a `/play` hash (round 5 design-5-1); the spec's section 5 tables in the main checkout (docs/, gitignored) do not list Semana Santa 2028 or Noite Branca 2027 yet.

### 2026-11-30 — Festas phase 0: moves with no behaviour change (branch feat/festas, braga-065)

- Gate: braga-060, braga-063 and braga-064 are `passing` on main 68d3b0c; braga-065 is the next free id.
- `src/street-missions-data.js` (new, pure): `PEOPLE`, `MISSIONS`, `SCOOTERS` (now exported), `MISSIONS_SAVE` (was the private `SAVE`, same value), moved byte for byte from `street-missions.js`. `src/beam.js` (new): `beam()` moved, imports `METRES_PER_UNIT`, sets `castShadow = receiveShadow = false`. `street-missions.js` imports both. `scripts/check-social.mjs` `longestAsk()` reads the data file.
- `src/game-vfx.js`: `createGameVfx({ scene, scale = 1 })` scales point size, spread, up, horizontal speed and gravity once; the cloud starts hidden, `burst()` shows it and sets `any`, `update()` returns while `any` is false and sets `visible` to `alive`.
- Proof (preview :5531, phase 0 build): npm test 312/312; npm run verify OK (1 skipped); check-social `--port 8797` all passed (8787 is another process); check-hud `--states talk,mission,ride,game` OK (1131 assertions); check-walk `--budget only` desktop 282 calls / 3.03 M (limit 329), phone 167 / 1.47 M (limit 191).

### 2026-11-30 — Festas phase 1: data/festas.json, festas-core.js, check-festas (branch feat/festas, braga-065)

- `data/festas.json` (new): every row of spec 9.2-9.3 (4 sets, 10 finds, 4 cards, 2 quizzes, 6 words, 19 daily entries, 15 sources, 1 avoid point); pt and en word for word; ru drafted (D17); all `reviewed: false`, review `not-reviewed`. 23.5 kB raw (limit 25 kB).
- `src/festas-core.js` (new, pure, imports `calendar-core.js`): constants, `festasErrors` (rules 1-10), `festasWarnings`, `readFestasSave`, `windowsAt`, `planeM`, `dayIndex`. The phase 2 pure functions (`stampQuiz`, `quizOrder`, `cadernetaModel`) and their tests sit in the same files and land with this commit.
- `scripts/check-festas.mjs` (`--city`, `--today`, `--strict`), verify step `festas` (errors fail; warnings print), `check:festas` in package.json. `scripts/check-pt.mjs` reads `data/festas.json`; word lines go in the frame "Isto é <pt>.". `scripts/festas.test.mjs` (new).
- Calendar rows reconciled: `data/calendar.json` already holds `semana-santa` 2026, 2027 and 2028 (calendar feature), which covers the phase year + 1, so no row was added. `docs/specs/calendar.md` is gitignored and its section 5 still lacks a 2028 source row (not committable here).
- `data/lt-exceptions.json`: 8 rows, each with a reason: "Sexta-feira"/"Quinta-feira" (holy-day names, AO90 Base XIX; this also clears the calendar's three Semana Santa blurbs, which failed check:pt on main), "Homo" (Ecce Homo, a proper name), "Arquidiocesana" (event name), "Priscos", "Theatro" (proper names), "visita a"/"visita as" (imperative + direct object, no crase).
- Proof: npm test 340/340; `check:festas -- --strict` exit 0 (0 warnings); `check:pt` exit 0 on a local LanguageTool 6.6 (178 texts; server stopped after); verify OK with PASS calendar (0 warnings) and PASS festas.

### 2026-11-30 — Festas phase 2: festas-store.js, the Caderneta (branch feat/festas, braga-065)

- `src/festas-store.js` (new; imports only `festas-core.js` and `learn-core.js`): `loadFestasDoc({ url, dev, host, params })` (gate by `learnAllowed`; a refusal or a failed fetch gives `{ doc: null, mark: false }` and one `console.info`), `store.read()` (parses storage each call; a bad save is copied once to `braga-festas-v1-bad`), `store.update(fn)`; blocked storage keeps one memory copy. `resetStore()` for tests.
- `src/caderneta.js` + `caderneta.css` (lazy chunk): `installCaderneta({ hud, city, mountTool, docLoad, now, onEvent })`; HUD menu item (walk) and `#caderneta-toggle` in the tools sheet (map mode too); sections festas, traditions, missions, routes, azulejo, words (`week` is phase 4); rows `button.cad-row[aria-expanded]`; the set quiz at 5/5 with `button[data-token]` in `quizOrder` order, `.is-tried`/`.is-right`, a `role="status"` line, `festa_set_done`; the footer `p.fc-foot` closes each festas section while `mark`. A new quest and game reader on each open; `data/quest.json` fetched once on the first open. The sheet is opaque (`#1a1510`): in map mode the place list showed through the glass.
- `main.js`: `FESTAS`, `festasEmit`, `festasNow` after `debug.hud = hud`; the store and Caderneta imports after the walk button. `locales/ui.js`: every 10.2 row. `events.js`: `festa_set_done`. `EGM.md`: modules, the two fetches, `braga-festas-v1`, `-bad`, the missions save shape, the flags, the `scale` option.
- check-hud: states `festas-off`, `caderneta`, `map-caderneta`, each in its own context with seeded saves and `page.clock.setFixedTime` (Lisbon wall time with offset).
- Deviation (bundle budget): `caderneta.js` imports no `data.js`, `city.js` or `traffic-model.js`. Importing them pulled `city.js` into the main entry (+1.6 kB gzip, limit 1 kB). The quest URL is `BASE_URL + 'data/quest.json'` (festas are Braga only) and the Lisbon date comes from `lisbonDay()` in `festas-core.js` (an `Intl` copy of `lisbonClock`'s date part, unit-tested), not `lisbonClock`.
- Proof (preview :5531): npm test 341/341; verify OK (PASS festas); check-hud `--states festas-off,caderneta,map-caderneta` 4 sizes x 3 languages OK (519 assertions); main entry gzip 419.76 kB (+0.47 kB), caderneta 3.28 kB + festas-store 1.87 kB (5.15 kB, limit 6).
- Screenshots (read): /tmp/festas-hud/caderneta.phone-p.pt.png, caderneta.phone-l.en.png, caderneta.desktop.pt.png, map-caderneta.phone-p.pt.png, map-caderneta.desktop.ru.png.

### 2026-11-30 — Festas phase 3: tokens, beam, burst, pickup and stamp (branch feat/festas, braga-065)

- `festas-core.js`: `points`, `beamTarget`, `pickUp`, `spacingErrors` (+ unit tests). `hud-core.js`: `KINDS.walk = ['mission', 'daily', 'set']` (+ test). `hud.js`: `SHEET_MODES['festa-card']`, icons `festa-pick`, `festa-stamp`.
- `src/festas.js` + `festas.css` (lazy chunk on the first walk): group `festas` with `festas-tokens` (InstancedMesh, capacity 12, 96 tris each), `festas-beam` (`beam.js`, fades 16 m to 6 m), `festas-burst` (`createGameVfx({ scene: group, scale: M })`); no shadows; spin and bob, none under reduced motion. `festa-pick` (Apanhar) and `festa-stamp` (Carimbar), priority 25, key G (none under `?guide=1`), no `name` while `mark`; the `set` objective ("Achados" while `mark`); the `festa-card` peek sheet (word, sentence, source link, Responder at 5/5 with no stamp, Ouvir with a pt-PT voice, `p.fc-note`, footer). The card closes at 20 m from its point and when a `mission-*` action is picked. Feedback goes to the card note, else waits for no sheet. Idle outside walk mode (`draw` 0). Wall clock via `lisbonDay(now())`. `state.draw` counted from the objects.
- `main.js`: the festas import in the walk `onEnter` (outside the PLAY test), `festas?.update(dt)` after the missions. `check-walk.mjs`: with `festas=1` in `--query` it waits 15 s for tokens, else FAILs "budget: festas drew no token". `vercel.json`: `noindex` for `/data/festas.json`. `events.js`: `festa_find`. `EGM.md`.
- check-hud states `festas-find`, `festas-quiz`, `festas-stamp`, `festas-quiet`. Deviation: `festas-stamp` holds `calendar.json` until the check has read "tokens 0, no festa action", not for a fixed 2 s: the walk takes longer than 2 s to start, so a 2 s hold would end before the check could look.
- Proof (preview :5531): npm test 346/346; verify OK; all seven festas states at 4 sizes x 3 languages: 1088 ok and 4 FAIL, all one check bug (a Latin set-title regex in `festas-find` under ru), fixed, `festas-find` ru at 4 sizes re-run OK (99); budget with `hud=2&festas=1&unreviewed=1` desktop 284 / 3.03 M, phone 169 / 1.47 M; without flags 282 / 167 (unchanged); main entry +0.67 kB gzip, festas chunk 5.95 kB with the shared store chunk (limit 12).
- Screenshots (read): /tmp/festas-hud/festa-card.desktop.en.png, festas-stamp.desktop.en.png (burst, note "São João · 2026 stamp"), /tmp/festas-hud3/festa-card.phone-p.pt.png.
- End checks on the phase 3 build: check-walk full all passed (91 ok); check-learn all passed (189 ok); check-calendar-ui all steps all passed (134 ok).
- Noticed, not touched: on phone-l the first-walk hint toast runs under an open sheet and is cut off; after a pickup the `set` objective moves to the next nearest set at once, so "Achados · 0/5" can follow a Bracara find (spec behaviour, may read oddly); the São João stamp card (5/5, quiz unstamped) shows Responder, as 3.1 says.
- Next: phase 4 (Tarefa do dia, `daily` objective, Esta semana, `daily_done`, `festas-daily`), then G2 (pt-PT reviewer, owner phone test, `festas_default`).

### 2026-11-30 — Festas phase 4: Tarefa do dia, Esta semana (branch feat/festas, braga-065)

- `src/festas-walk.js` (new, pure): `dailyFor`, `markDaily`, and the phase 3 `points`, `beamTarget`, `pickUp` moved from `festas-core.js`. `festas-core.js`: `weekDays`; `cadernetaModel` fills `week` (`today` null when stale). Unit tests for all three.
- `festas.js`: picks and stores `today` on the first tick of a Lisbon day (wall clock); the `daily` objective ("Tarefa do dia" while `mark`, "✓ " for 4 s of summed `dt` when done, then cleared for the day); done by a visit (40 m of the landmark), a `mission_pass` event, the word card, or the find pickup; feedback "Tarefa feita · Dias esta semana: N"; `daily_done`. Taps: a word opens its card, the rest open the Caderneta at Esta semana. `main.js` passes `landmarks`.
- `caderneta.js`: the Esta semana section with the footer. `events.js`: `daily_done`.
- Fixes: after a pickup the `set` objective keeps the set just played (its card open, or while it has points left), and the beam prefers it within 400 m, so "Achados · 0/5" no longer follows a Bracara find; the long walk hint toast wraps on phone-l and desktop instead of being cut under an open sheet; a tappable objective (`tc[role=button]`) now takes pointer events (before, only a tap on its text worked) and is 44 px tall on phone-l; `p.fc-note` moved under the word so a peek card on phone-p shows the feedback line (the stamp note sat below the fold); `openCard` sets `card` after `hud.open`, which closes the old card and cleared it.
- check-hud: `festas-daily` (objective, tap, `daily_done`, card note, set after 4 s, a cidade pickup shows "Achados · 1/5", Esta semana, a calendar visit leaves `today` and `days` alone); `caderneta` sections include `week`; card notes must be inside the sheet body's visible box; `festas-find` checks a shown toast fits.
- Deviation (bundle budget): the walk-only rules live in `festas-walk.js`, not `festas-core.js` (spec 6.3). In `festas-core.js` they sat in the chunk the Caderneta shares: 3.39 + 2.97 = 6.36 kB gzip, over the 6 kB limit.
- ru lines in `data/festas.json` made more natural: `visit-theatro`, `visit-museu`, `visit-fonte-idolo`, `find-fonte`.
- Proof (preview :5541): npm test 353/353; verify OK (PASS festas; osm coverage skipped, no cache); `check:festas -- --strict` exit 0; `check:pt` OK (LanguageTool 6.6, 178 texts); check-hud all eight festas states at 4 sizes x 3 languages OK (1458 assertions); the other gate states (map, map-place, walk, walk-menu, walk-place, talk, mission, mission-pass, ride, game, learn) OK (2688); check-walk `--budget only` with `hud=2&festas=1&unreviewed=1` desktop 284 / 3.03 M, phone 169 / 1.47 M, without flags 282 / 167; full check-walk all passed (91 ok). Bundle gzip: main 419.96 kB (unchanged), festas 4.82 + 2.22 = 7.04 kB, caderneta 3.39 + 2.22 = 5.61 kB.
- Screenshots (read): /tmp/festas-p4/festas-daily.phone-p.pt.png, festas-daily-done.phone-p.pt.png, festas-week.phone-p.pt.png, festas-daily.phone-l.en.png, festas-week.phone-l.en.png, festas-daily.desktop.ru.png, festas-week.desktop.ru.png, festa-card.phone-l.en.png (the hint wraps).
- Next: G2 (pt-PT reviewer, owner reads the ru lines, owner phone test, `festas_default`).

### 2026-11-30 — One HUD, phase 0: the baseline (branch feat/hud-integration, braga-066)

- `scripts/check-hud.mjs` only (no app change): `ALL_QUERY` and the six `-all` report states (own seeded, clocked context each; the social server starts for them), the `outside` column for walk rows (`OUTSIDE_EXEMPT = '.attribution, #labels'`), `--zero` (refuses map states, exit 2), `STATE_FLAGS`, the `/api/guide` stub, the map Menu helper, `isWalkState` by prefix. The report loop moved into `runReport()` at the end of the file, because the `-all` states read `FESTAS_SEED`, which is declared below the old loop.
- Baseline (preview :5561): `docs/evidence/hud-one-v1/phase-0.json`, 72 rows, 0 failed, 12 skipped (`calendar-all`: no In the city item, F5). Totals over 12 rows each: `walk-all` outside 12; `walk-menu-all` over 15, outside 12; `guide-all` over 15, tiny 9, offscreen 6, outside 105; `map-guide-all` over 33, tiny 9, offscreen 12; `map-calendar-all` small 24, over 89, offscreen 20. Every walk-row `outside` entry maps to Phase 2 (F1 legacy guide panel, F3 `.guide-fab`, D12 the answer opens the place card in walk), so Phase 0 does not stop. Game baseline `phase-0-game.json`: outside empty in all 12 rows.
- Proof: npm test 353/353; verify OK (1 skipped); regression gate 4140 ok + chat 301 ok, three timing fails under load (walk phone-p en run speed, festas-find tablet pt/ru card close) each OK alone; check-walk budget 282 / 167 calls, all flags + 3 bots 285 / 170; bundle main 415 152 + 21 845 B.

### 2026-11-30 — One HUD, phase 1: F2 and keys (branch feat/hud-integration, braga-066)

- `hud-core.js`: `chipFor(a)`, `keyClashes(pairs)` (entries without a key are skipped) + tests (the Keys table fixture, a G clash, F with one owner, no non-HUD key). `hud.js`: `renderAction` uses `chipFor`, so every top action shows its chip on a fine pointer; `action.set` records `kbdSeen`; `state.keyClashes`.
- `festas.js`: no `keyG`; festas always hold G. `main.js`: `festasKeyG` gone; `createGuide` gets `hud`, `getMode`, `getWalkPos`. `guide.js`: under `hud`, G only in map mode and only when nothing took the key. `social.js`: M by `e.code === 'KeyM'`. `check-social.mjs` step d: KeyM with "ь" toggles, KeyN with "m" does not.
- check-hud: gate state `festas-find-guide`; `openToolsSheet` waits for the Menu sheet slide before a tool tap (map-caderneta failed on the tablet under load).
- Proof: npm test 358/358; verify OK; festas-find-guide 99 ok; check-social d all passed; regression phones 2440 + tablet/desktop 1937 + chat 135 ok (load-timing fails OK alone); phase-1.json; budget 282 / 167, all flags 285 / 170; main +8 B.

### 2026-11-30 — One HUD, phase 2: the guide in the HUD (branch feat/hud-integration, braga-066)

- `hud.js`: `onSheet(cb)`. `guide.js` under `hud`: no floating button; the panel is `section.guide-sheet` (no head, no role), never in `<body>`, opened with `hud.open('guide', …, { height: 'full' })`; the walk menu item Ask the guide (group city, order 20, MIC icon); the tool has no `aria-controls`; the shell's Esc closes it; an answer never calls `showOnMap`; "Show on the map" only in map mode; in walk the context is the walker (`getWalkPos`, no `placeId`, the no-place questions); the opaque sheet CSS with one scroller (`.guide-log`); `unproject` in the debug api.
- `main.js`: the map exclusion rule (`onSheet` → `closeOthers` in map mode; `closeSheet()` in `select`, `openRoute` and the search `onOpen`); `closeOthers` skips the guide under `hud`; the map key guard skips `#hud-sheets`. `search.js`: the `onOpen` option.
- check-hud: gate states `guide`, `map-guide` (`gateGuideSheet`), the G4 assertion in `map-caderneta`; the report's `offscreen` scrolls a target in a scrolling container into view first, as the gate's [4] does.
- Deviation: the question chips take `max-width: 100%` and wrap; the en chip "Where can I have a coffee in the centre?" was wider than the phone-l sheet body and failed [4].
- Proof: npm test 358/358; verify OK; the four guide-related states 990 ok; regression tablet/desktop 2300 ok, phones 2657 ok (2 fails fixed above), chat 301 ok; phase-2.json `--zero guide-all` clean; budget 282 / 167, all flags 285 / 170; main +98 B, guide chunk 7 382 B.
- Next: Phase 3 (F5, F15, F8 pill, F14 menu).

### 2026-11-30 — Street vehicles as models (branch feat/vehicles, braga-067)

- Assets: `assets/vehicles/{hatchback,van,bicycle,ebike,cargo-ebike}.glb`, 121-141 kB each, 2200-2400 triangles, one 512 px WebP colour map. Source: five Higgsfield `tripo_3d` jobs (25 credits; prompts and job ids in `data/CREDITS.md`). `scripts/optimise-vehicle.py` (Blender, `--length --flip --tris --tex --seat`) makes each file from the raw GLB.
- `src/vehicle-models.js`: `loadVehicle(name)` (cached, world units) and `createBikes(group)` (one instanced draw per bike type, a hue code per bike turns the map's channels).
- `life.js` `buildTraffic`: within 140 m (60 m in light mode) a car or a van is a model (`traffic-cars-near`, `traffic-vans-near`; at most 40 + 16, light mode 12 + 6), else today's box. `modelMaterial` keeps the night lamps; `iRoof` paints a taxi's roof. The flow and its random sequence did not change.
- `people.js`: the cyclist's plain bike is part 12; `uPBike` hides it once the bike models are ready; the rider sits `lift` metres higher.
- Not done: parked bikes (the data has no bike racks); a new mission e-scooter (no model generated); cyclists in light mode.
- Proof: npm test 369/369; verify OK; check-walk all passed; budget desktop 286 / phone 167 calls (limits 329 / 191), triangles 3.04 M / 1.47 M; screenshots in `/tmp/vehicles-shots/`.

### 2026-11-30 — Play v3 phases 0-1: probe options and the Natal dressing (branch feat/play3-dress, braga-070)

- Built to `docs/specs/play-mobile-v3.md` Rev. 3, after an audit of the Rev. 2 partial build against the 34-check list in `docs/egm-review/play-mobile-v3-round2-resolution.md`. Misses fixed: `shove()` blocker (now `walk.addBlocker` through the collider's `also` hook, circles and rectangles grown by BODY); baseline.json, `--runs`, `--json`, `--baseline` and the `baseline × 1.05 + cap` formula (removed; absolute limits through the unchanged `judge()`); `probeFor` returns `{ probe, fault }` and check-walk exits 2 before the core check; `debug.play3` only with the flag, with getters; `ymd − 1` (now `addDays` on `Date.UTC`, six unit cases plus year-end and 1st-of-month wrap); `peak` as an instant test on the real stamp; `lightsOn(lights, entry, ymd, hour)`; `onProps`; rules 12-15 of `dressingErrors`; one ground height per site (now `walk.standAt` per prop, 0.6 m skirt, no FOOT); the idle callback and the empty-Kit merge; play3 check-hud states through `runPlay3` (own URL, no hud=2, no fixed HASH, no build-time or "same draw calls" assert); bulbs `OctahedronGeometry(r, 0)`; the per-kind triangle table as a node test; `data/dressing.json` (rink `solid_wd`, `on_way` on the garlands, spec positions); `check-play3 --city <other>` prints "play3: no data".
- Phase 0 poses are provisional; Phase 1 re-derived them by the pose rule on the placed data (unchanged) and `perf/budgets.json` `walk.sites` keeps them.
- Placement: the Bolo-Rei moved 5 m north along its heading (4 of 9 points blocked at the point); nothing dropped.
- Proof: npm test 416/416; npm run verify OK; check-hud `play3-off,dress-natal` at phone-p and desktop 158 ok; check-walk Natal pair and the two Natal triples with `--query play3=dress` and their reference runs in `docs/evidence/play-mobile-v3/` all inside the absolute limits (night pair 262 / 166 calls); full check-walk 91 ok (desktop 282, phone 167 calls); dressing chunk 6 166 B gzip (limit 9 000); screenshots of each site by day and night, desktop and phone, in `/tmp/play3-site-shots/`.
- Not done: `play3_default` stays off; Phases 2-11 wait for braga-065 and braga-066.

### 2026-11-30 — braga-070 Rev. 5.1 delta (branch feat/play3-dress)

- Applied Appendix A of `docs/specs/play-mobile-v3.md` Rev. 5.1 to the Rev. 3 build. Fixed: 3-7 (`--pose-search`, phase-0 input and poses files), 11 (`dressingErrors` moved to node-only `src/dressing-check.js`; `dressing-core.js` imports `calendar-core.js` only), 19 (rule 5 empty quote, rule 7 no `word`), 20 (Bolo-Rei at `dx` 8; Souto source wording in the data note and `sources.md`), 21 (kit rebuilt to the table: `Kit.cyl` tiers, `emit: 0` gold and glass, wheel lite layout, per-kind bulb counts), 22 (tick order: leave, rebuild first, one new site), 24 (`state.siteAt`), 25 (`GROW`, `shapeHit`, step-out `E + 2 m`, null installs nothing, `walk.rebuildStreet()`), 26 (`pets` and `sorte` imply `dress`; `quietNear` fails closed), 27 (`--expect-play3`), 28-30 (`PLAY3_CLOCK`, `runPlay3` early return, bounding sphere, `standAt` spread, gap and hgap, step-out and rebuild tests, `siteAt`), 31 (ground-gap placement), 33 (evidence names), 36 (warn rule on start and end dates; `hours_basis` is a notice).
- Placement under the gap rule: `natal/avenida` +30 m east (two stalls dropped), `natal/vinha` +5 m north, `natal/municipal` back on its point. Poses re-derived by the tool; `avenida-central` moved.
- Night look: bulbs 0.2 m (0.28 m lite) at the 0.8 glow clamp, warm panels on the stalls, so the market reads from 60 m. Screenshots: `/tmp/play3-rev51/`.
- Proof: npm test green; verify OK; check-play3 and `--strict` OK; check-hud play3-off,dress-natal phone-p,desktop 242 ok; mutation check fails the rebuild test; walk gates pass (p-natal 262/166 calls, republica 209/110, avenida 197/103); full check-walk 91 ok (282/167). Chunk 4 680 B.
- Open: the tree body is near black at night (only its bulbs show); `check-social` not re-run.

### 2026-11-30 — Complete buildings (branch feat/complete-buildings, braga-068)

- Owner report: an empty lawn next to Avenida Central and the Congregados Basilica. Three causes. (1) OSM maps about 6 buildings in that block; Microsoft has one 27 028 m² outline, which the build drops as block-sized; Overture holds nothing more. (2) The app hid every house whose centre lies in the fitted model box of a landmark; the box of the open site `avenida-central` is 449.6 x 74.4 m and hid 12 OSM houses. (3) `makeMasks` read the open street lines of a landmark as closed polygons.
- Fix in the app: `src/main.js` `buildingPlans` leaves out sites with `exclude_outline: false`; `src/buildings-ms.js` skips parts with `closed === false`.
- Fix in the pipeline: `scripts/remainder.mjs` (+ 6 tests). A Microsoft outline dropped as a duplicate keeps the part that stands clear of every drawn building (1 m raster, 2 m margin, 3 m opening, pieces of 80 m² or more, at least 25 % of the outline, no twin, outlines up to 6 000 m²). 438 pieces, 19.2 ha.
- New source: 64 outlines traced by hand over the DGT Ortofotos 2021 (CC BY 4.0, open WMS). Sources in `data/traced/*.json`, tool `scripts/trace-buildings.mjs` (`--view` draws the window with a grid), merged by `fetch-ms-buildings.mjs --build` with `k: "dgt"`. OSM and the landmarks win over a traced outline; a traced outline wins over a Microsoft one. New records stand last, so no index moves (0 moved, 0 gone; a second run changes nothing).
- `scripts/check-coverage.mjs` (`npm run check:coverage`): 100 m cells, drawn area against OSM, Microsoft and optional sources (`--overture`, `--extra`). A report, not a gate. All zones, before -> after: empty 44 -> 43, thin 190 -> 177, short 488 -> 436; centre short 39 -> 22. GHSL (10 m built-up surface) counts yards, paving and cemeteries, so most of the cells that only GHSL shows are not buildings.
- Sources checked and not used: DGT LiDAR 2024-25 (CC BY 4.0, the download needs an account), OrtoSat 2023 (view only), INE BGE (not open), Overture (OSM + Microsoft only here).
- Proof: npm test 375/375; verify OK; check-walk budget desktop 278 calls / 3.01 M, phone 167 / 1.48 M; full check-walk all passed (91 ok); screenshots read: /tmp/cb/shots/ba-{owner,row,chaos,bus}.jpg.
- Open: outlines over 6 000 m² outside the traced blocks; 173 OSM buildings newer than `data/tiles` (needs `fetch-tiles`); the heights of traced buildings are estimates; a plain re-run of the MS build on main already changes 6 heights by 0.5 m.

### 2026-11-30 — Landmark boxes and the OSM refresh (branch data/osm-refresh, braga-069)

- Landmark boxes (575a811, 642fa3d): a house in a model box is hidden only when the model stands over it. Checked with screenshots of nogueira-silva, coimbras, sao-marcos, forum-braga, populo, congregados, tibaes: the houses around each model show, none pokes through a model.
- OSM refresh: `fetch-tiles.mjs` got `--stale <date>`, `--blocks` (8 queries, not 312), `--serial`, `--fresh`, and refuses a mirror whose database is over 7 days old (`staleBase` in geo-lib). `scripts/stable-order.mjs` (+ 7 tests) keeps the index of every building the written tile has; new ones go last. The same rule now closes gaps in the `fetch-ms-buildings.mjs` ring tiles.
- Result: tile buildings 9 370 -> 9 716. Index proof: of 9 370 old records, 9 353 are equal at the same index; the other 17 are 6 redrawn in place, 7 gone from OSM, 4 moved to close a gap. MS ring: 248 outlines dropped (OSM now draws them); records that moved 3 893 -> 233. check-coverage: OSM gap cells 22 -> 12, drawn 2229.5 -> 2232.0 ha.
- Drift of braga-068: the MS core and tile 4_7 did not change on a re-run here (buildings-ms.json untouched). `data/layers.json` was stale after the refresh; rebuilt with `npm run layers` (verify checks it).
- Proof: npm test 387/387; verify OK; check:models OK; check-walk budget desktop 282 calls / 3.03 M, phone 167 / 1.48 M; full check-walk all passed. Screenshots: /tmp/osm-shots/{before,after}-north2.jpg, after-<landmark>.jpg.

### 2026-11-30 — One HUD, phase 3: menu groups, icons, note (branch feat/hud-integration, braga-066)

- `hud-core.js`: `menuModel(items, mode)` (group play, city, settings; then order; then insertion; empty groups out). `hud.js`: `menu.add({ group, order, icon })`, group titles only with two or more groups (`t('Играть')`, `t('Город')`, `t('Настройки')`), an icon box on every item, `data-menu-id`, `menu.note(key, text)`, `maxHeight` in JS; Left-handed is settings 10. `hud.css`: the menu rules of the spec, `overflow-y: auto`.
- Callers: Stamp book play 10 (+ the festas note), Phrase book play 20 (`BOOK_ICON`), game Sound/Controls settings 20/30, Fix the map settings 30. `learn.js` under `hud`: no `tr` badge, `markNote()`, the D7 suffix on the mission lines. Strings: `Играть`, `Настройки`, `Предпросмотр: часть текстов не проверена`.
- check-hud: the top-layer rule in `measure` and `probe`; `walk-menu` extended, `walk-menu-learn` new; `openCadMenu` and `openGuide` tap by `data-menu-id`; `gateLearn` asserts the note and the D7 suffix, and lets the start banner's toast end before the walk.
- Deviations: the D7 suffix only under `hud` (the spec's code changed the legacy bar and failed check-learn); `openGuide` by `data-menu-id`; the `gateLearn` wait.
- Proof: npm test 373/373; verify OK; menu states 440 ok; regression 5572 ok (3 learn phone-l [5] fails, cause and fix in docs/evidence/hud-one-v1/README.md), learn re-run 705 ok; check-learn all passed; phase-3.json `--zero guide-all,walk-menu-all` clean; budget 282 / 167, all flags 285 / 170; main +100 B.
- Next: Phase 4 (calendar sheet).

### 2026-11-30 — One HUD, phase 4: the calendar as a HUD sheet (branch feat/hud-integration, braga-066)

- `calendar.js`: `mountCalendar` takes `hud` and `getMode`. Under `hud` the `.calendar-body` node is the sheet (`calendar-sheet`), opened with `hud.open('calendar', …, { height: 'peek' })`; `onClose` keeps `open` and `aria-expanded` true to the shell (× / Esc / one-sheet rule / setMode), so the next tap opens it again; the walk menu item In the city (group city, order 10, `CAL` icon); the own Esc listener steps aside; "Go there" only in map mode. `calendar.css`: the `.calendar-sheet` block (one scroller). `main.js`: passes `hud` and `getMode`. Without `?hud=2` the legacy panel is unchanged.
- Map gap (G4): the map exclusion rule (`onSheet` → `closeOthers`) now covers the calendar, so the guide or calendar sheet and a legacy map panel never show together; `closeOthers` never closes the calendar sheet itself.
- `hud.js` (generic): the menu `max-height` also subtracts `--sa-b`. With the City group the learn menu grew to six rows and its last item sat in the bottom inset on phone-l.
- check-calendar-ui: `HUD`, `ROOT`, `calOpen`; step 4 sheet asserts under `hud=2`. check-hud: gate states `calendar`, `map-calendar` (`gateCalendarSheet`: one scroller, R13, Natal card, D9, G4, Go there); `walk-menu` states list the City group; the report's overlap test uses boxes clipped by scrolling ancestors (a list row below the sheet fold was counted as overlapping the walk-view button).
- Deviation: the report change above lowers the `over` counts of earlier phases' `-all` rows only where a clipped row was counted; Phase 0–3 JSON stay as recorded.
- Proof (preview :5601): npm test 373/373; verify OK; check-calendar-ui all passed without a query and with `--query hud=2`; check-hud gate (all default states, 4 sizes x en, pt, ru) 6295 ok, 0 FAIL; phase-4.json `--zero guide-all,walk-menu-all,calendar-all` clean; check-walk `--budget only` desktop 282 / 3.03 M, phone 167 / 1.47 M; with all flags + 3 bots both runs all passed (phone 170 / 1.47 M); bundle main js 415 552 + css 22 027 (Phase 3: 415 358 + 21 845, +376 B), hud chunk 6 870 / 4 753. Screenshots read: /tmp/hud-p4c/{walk-menu-learn.phone-p.pt,walk-menu-learn.desktop.ru,calendar-card.phone-l.en,map-calendar-list.phone-p.pt}.png.
- Next: Phase 5 (footers). Not started.

### 2026-11-30 — Natal dressing polish before the ship-look (branch feat/play3-dress, braga-070; `play3_default` stays unset)

- Tree at night: a night skin in the lights mesh (the five tiers again, 0.07 m wider, open ended, palette greens x1.5, emit 1) and a lit star; hour-gated, so by day the tree is unchanged. Tree triangles, body + lights: desktop 996 + 1 920 -> 996 + 2 180 (row 4 920); lite 532 + 960 -> 532 + 1 100 (row 2 460). No new call.
- Proof: npm test 438/438; verify OK; check-play3 --strict OK; check-hud play3-off,dress-natal phone-p,desktop 242 ok; night gates with --expect-play3 (limits 329 / 191): p-natal desktop 262 calls, phone 165-166; praca-republica desktop 188, phone 98 (play3 4 calls 5 620 tris, 2 calls 1 632 tris); avenida-central desktop 197, phone 103 (4 calls 8 252 tris, 2 calls 3 356 tris).
- Bulbs: each octahedron turns a face normal to the viewer (a hexagon, not a diamond; same 8 triangles, same counts). Lite radius 0.28 -> 0.22 m, tree bulbs on lite 1.0 x (was 1.2 x).
- Rink: pale blue ice and a faint lit film at night (12 triangles in the lights mesh).
- Pose `praca-republica`: the walker stands 30 m from the tree (bearing 160 deg, tree 3.5 m left of the aim). The third-person camera is level and 4.6 m behind the head, so an 18 m tree needs about 30 m: at 25 m its top is 33 deg up and the view holds 31. New input in `phase-1-pose-input.json`, tool run, `perf/budgets.json` and `phase-1.json` updated.
- Seen and not fixed: the bolo-rei and the market stalls are dark bodies at night (no lights mesh by spec: `bolo-rei-gigante` has no bulbs); the wheel is a dark frame with lit bulbs; the Natal garlands are bare black wires by day.
- Screenshots (owner): /tmp/play3-shiplook/ (five sites, night and day, phone and desktop, `?play3=dress&now=2026-12-15T21:00` and `T12:00`; municipal at 2026-12-12, the one day its prop is on).

### 2026-11-30 — Buildings off the street, storeys that fit (branch fix/buildings-on-roads, braga-071)

- Owner report: "buildings standing right on the road", wrong windows, towers by the Praça do Município. Place found: the three 38 m towers at 41.5476, -8.4120 (Avenida Central east) and the white chamfered corner house beside them.
- Cause 1: Microsoft outlines (and braga-068 remainder pieces) covered carriageways. The ML model outlines a row and the street between its houses. The old `inCorridor` test dropped only an outline mostly on a main road. Measured against the roads at the width the map draws (`scripts/road-overlap.mjs`): 818 MS core and 1 867 MS ring outlines stood on a street (>= 15 m2 and 15 %, or >= 60 m2), 0 traced; OSM 156 core and 10 tile buildings (left as they are).
- Fix: `fetch-ms-buildings.mjs` cuts every candidate and every remainder piece at the street (raster cut by `remainderRings`, 0.5 m kerb, pieces under 40 m2 go). The core is now ordered by `stable-order.mjs` like the ring. `check-roads.mjs` (`npm run check:roads`, a verify step) fails when an MS or traced outline is on a street.
- Cause 2 (windows): a fixed floor height (3.0-3.3 m) against heights of 3.2 m per level left a bare band under the roof of towers and cut the top row at the cornice. The shader now fits a whole number of floors between the ground floor and the eave (floor height moves at most 15 %).
- Proof: see feature_list.json braga-071. Screenshots: /tmp/roads-shots/{before,after}-{owner,spotA,spotB,spotC}.jpg.
- Open: OSM buildings on streets (156 core): a 14 068 m2 outline over a pedestrian way at 41.5655, -8.4310; OSM tower parts over a pedestrian way at 41.5610, -8.4089 (a passage?). Windows on very short wall pieces still show cut cells.

### 2026-11-30 — Natal look from the owner's 2025 video (branch feat/play3-dress, braga-070; `play3_default` stays unset)

- Source: owner reference video, Braga é Natal 2025 (look only; dates and places of 2026 to re-check on natal.braga.pt).
- `arvore-natal`: one smooth dark-green cone, 12 cream light strings, gold star, gate of two piers and an arch at the foot. By night: warm-white skin (emit 0.55), lit doorway and star, 380 helix bulbs at equal arc spacing plus 20 gate bulbs (was 240). Tree 4 548 / 2 372 triangles (desktop / lite), row 4 600 / 2 400 (was 4 920 / 2 460).
- New kind `arco-natal` (light portal, lit star crown, no text): one at `natal/souto` `dz` -75 in place of a garland. 1 020 / 596 triangles. Souto site 3 276 / 1 796.
- `banca`: wooden hut, maroon pitched roof, red-white valance and posts, bulbs on the eave. 384 / 228 (row 396 / 248). `bolo-rei-gigante`: 8 m table, cloth, runner, trays of slices, ring cake; `solid_r` 2 -> `solid_wd` [8, 2.2]. 792 / 384 (row 800 / 400).
- Spec: kit table rows, Natal v2 look paragraph, new section "Natal v2 (from the owner's 2025 video)" (parade to Phase 8; fireworks, São Silvestre run, stage and dome tents to a new Natal-v2 phase).
- Seen and not touched: the arch has bulbs on its +z face only (the back is bare bulbs seen edge-on); the tree is narrower than the video's (r 3.5 is the footprint of the spec).
- Screenshots and side-by-sides: /tmp/play3-natal2/.

- Next: Phase 5 (footers).

### 2026-11-30 — One HUD, phase 5: the phrase book feed and one footer per sheet (branch feat/hud-integration, braga-066)

- `learn-core.js`: `feedWords`, `normPt`, `needsMark` (pure, exported). `festas.js`: `words()` (finds, then done word dailies; the rule of `cadernetaModel`), class `hud-foot` on the card footer. `learn.js`: `festasWords` option, `fed`, `ptKeys`, `lineOf` reads `fed` first, `footer(keys)` through `needsMark`, `markNote()` counts fed lines, `syncWords()` and `openBook` in `api`, backfill at the end of `createLearn`. `main.js`: `festasWords`, `learn?.syncWords()` when festas resolves and on `festa_find` (find) and `daily_done` (word), `openPhraseBook` and `hasPhraseBook` (walk mode) to `installCaderneta`. `caderneta.js`: `button.cad-btn.cad-phrasebook` at the end of Words, one `foot(root)`. `calendar.js`: `hud-foot` on the card footer. `hud.css`: the one `.hud-foot` rule (it was missing). `locales/ui.js`: `Разговорник`.
- Tests: 6 new `learn.test.mjs` cases (feed, reload, own key, skips, f: kept out of `list()`, `needsMark`). check-hud: `festas-find-learn`, `caderneta-learn`; `[F7]`/`[F8]` assertions in `caderneta`, `map-caderneta`, `festas-find`, `learn`, `calendar`.
- Proof (preview :5601): npm test 438/438; verify OK; check-hud new states 4 sizes x en, pt, ru green; regression gate (four parallel size runs) 6 587 ok, only load fails (chat port clash, talk phone-l [12], festas-find tablet 0.5 s), each re-run alone OK; phase-5.json `--zero guide-all,walk-menu-all,calendar-all` clean; check-learn all passed; check-walk 282 / 167, all flags + 3 bots phone 170, all passed; bundle main js 419 681 (+101 B on b62a63d), caderneta 3 550 + 2 251 = 5 801 (limit 6 000). Screenshots read: /tmp/hudint-shots2/{phrasebook-fed.phone-p.pt,caderneta-phrasebook.desktop.ru}.png.
- Next: Phase 5a (Q9 spike), then Phase 6.

### 2026-11-30 — One HUD, phase 5a: Q9 spike (branch feat/hud-integration, braga-066)

- No app change. Root cause of the scrolled learn card: the one shared `.hud-sheet-body` keeps its `scrollTop` from the sheet before it (book, Caderneta, calendar, guide), and `hud.open` never resets it (`hud.js:430`); `hud.open` also returns early for the same sheet, so a second card keeps the offset. Focus (a) and the `:has` rule (c) leave `scrollTop` at 0. Reproduced at phone-p: book scrolled to 73 px, closed, card opened: `scrollTop` 39, word top -29 px. Evidence `docs/evidence/hud-one-v1/q9.md`; spec Rev. 6 (change log, Q9, Phase 5a result, Phase 6 text).
- Next: Phase 6 (reset the body scroll in `learn.js` `showPanel`; sheet-tied action; no serif; one close control).

### 2026-11-30 — One HUD, phase 6: the learn card (branch feat/hud-integration, braga-066)

- `learn.js`: `showPanel` resets the sheet body `scrollTop` on a new open or a new card or book (Q9); `learn-look` passes `sheet: 'learn'`; `closeBtn()` is null under `hud` (the sheet × is the one close control). `hud-core.js`: `pickAction` skips an action whose `sheet` equals `openId`; `hud.js`: `action.set({ sheet })`, stored and compared. `learn.css`: word and title in `var(--sans)` inside `#hud-sheets`. Test: `hud-core.test.mjs` sheet rule.
- check-hud: gate state `learn` runs `learnCardF12` after the card opens and after a scrolled book (the Q9 repro); the card closes with the sheet ×.
- Deviation: the body Close button is dropped in the book and review screens too (all of `learn.js`'s sheet bodies), not only on the card, so each learn sheet has one close control.
- Proof (preview :5601): npm test 439/439; verify OK; regression gate (four parallel size runs) 6 658 ok, only load fails, each re-run alone OK; phase-6.json `--zero guide-all,walk-menu-all,calendar-all` clean; check-learn all passed; check-walk 282 / 167, all flags + 3 bots 285 / 170; bundle main js 419 680, hud js 6 890, learn js 4 520. Screenshots read: /tmp/q9-spike/{BEFORE,AFTER}-fix-phone-p-en.png.
- Next: Phase 7 (done below).

### 2026-12-01 — One HUD, phase 7: social tags, Chat icon, objective "+n", chip-row hint (branch feat/hud-integration, braga-066)

- F9: `createAvatars` makes a `div` tag (no listener) when `onTag` is null; `social.js` passes no `onTag` under `hud`; `html[data-hud] .social-tag { pointer-events: none }`. F10: two-bubble Chat icon. F17: `.is-scroll-start` and `.is-scroll-end` edge fades on `.social-phrases` (`hud.onLayout` listener, disposed with social); the room button and invite line lead the People body. F11: `objectiveMore` (hud-core), `.hud-objective-more` mark and announce, `objective.onMore`, Enter and Space on `tc`, `state.kinds`; `festas.js` opens the Caderneta at This week. Key `Ещё целей: {n}`.
- Phase 7 addition (spec, Phase 7 list): `hud.open` resets the shared `.hud-sheet-body` scrollTop when `openId !== id`, after the sheet shows (a hidden box ignores scrollTop; the first try failed the gate for that reason).
- check-hud: `chat` runs with 3 bots in gate mode; `mission-daily` joins `FESTAS_STATES`; `walk` asserts the scrollTop reset; `tcText` leaves out the "+n" mark.
- Proof: see the phase 7 line in `feature_list.json` (npm test 475/475, verify OK, chat 373 ok, mission-daily 111 ok, regression subset 859 ok, phase-7.json zero clean, check-walk budgets pass).
- Next: Phase 8 (done below).

### 2026-12-01 — One HUD, phase 8: Map exit, map Menu 44 px, place card wrap, final gate (branch feat/hud-integration, braga-066)

- F16: the walk exit reads "Map" under `hud` (`walk.js`). F18: on touch the map Menu tools and `#tools-close` are 44 px, group titles 12 px (`style.css`, `html[data-hud]`). F13: `.callout-acts` wraps under `hud`; the phone-l duplicate is deleted; the desktop Save/Share-on-photo rule (126a1c6) is untouched. G1 game check compares `outside` with `phase-0-game.json`.
- Deviation: the phone-p compass offset under an open place card moves 200 px -> 284 px (the wrapped card is 218 px high; the first run showed the close button over the compass).
- check-hud: `gateMap` adds F18 (phone-p, phone-l) and F13 (phone-p, phone-l); `gateWalk` adds F16; `gateGame` adds G1.
- Proof (preview :5601): npm test 482/482; verify OK; map, map-place, walk, game 809 ok + 2 fails fixed, map-place re-run 99 ok; final gate (`--zero walk-all,walk-menu-all,guide-all,calendar-all`) exit 0, 72 rows; regression subset 1 032 ok; chat phone-p 113 ok; check-walk 282 / 167, all flags + 3 bots 170, passed. Evidence `docs/evidence/hud-one-v1/phase-8.json`, README.
- hud-one-v1 is complete (spec Rev. 7). `hud_default` is NOT on. Before it can go on for Braga: the owner plays Braga on a phone with `?hud=2`, then one commit sets `"hud_default": true` in `cities/braga.json` (play-mobile-v1 6.1 G1).

### 2026-11-30 — Play v3 phase 2: Mochila core, store and data, no UI (branch feat/mochila, braga-072)

- Added `src/mochila-core.js` (save cleaning, model, badges, `normPt`, `souvenirWords`), `mochila-rules.js` (writer rules), `mochila-store.js` (one owner of `braga-mochila-v1`; the visit guard blocks `update` and the `-bad` copy), `mochila-check.js` (rules M1-M14, node only), `data/mochila.json` (12 items, 10 finds, 10 badge families, 34 icon ids, 3 sources, all Lines `reviewed: false`) and `scripts/mochila.test.mjs` (24 tests). `check-play3` reads the file through `checkMochila`; `check-pt` sends it; `play3-off` also rejects a `mochila` request; `vercel.json` marks it noindex. Nothing imports the new files, so the player sees no change.
- Bytes (rolldown, `gzip -9`): core + store 2 598 B (ceiling 3 349), rules 815 B (ceiling 1 101). No cut needed. Main entry gzip 419 818 B, same as main.
- Proof: npm test 467/467; verify OK; check-play3 and --strict OK; check:pt OK against local LanguageTool 6.6 (two exceptions added: `play`, `roulote`); check-hud play3-off 12 ok, default gate phone-p en 744 ok, 0 FAIL; the full 4 sizes x 3 languages run did not finish (the preview server died in phone-p pt; the build is byte-identical to main, so a rerun on a stable server is the open step). Evidence in `docs/evidence/play-mobile-v3/phase-2.json`.
- Round 5 Nits fixed in code or data: P2-5-3 (`sorte.years` keys go through `yearOk`), P2-5-6 (`bolo-rei` hint says "no Natal"), P2-5-9 and P2-5-10 (the parent pointers are cited `A-P<n>`, plus one for `dist/static`). Spec text Nits P2-5-4, -5-5, -5-7 left: the Phase 2 spec file is not in the allowlist.
- Next: Phase 3 (the sheet). Not started.

### 2026-12-01 — Natal v2 rev. 2: the 28 m tree and the real Arco da Porta Nova (branch feat/play3-dress, braga-070; `play3_default` stays unset)

- Tree: dome-cone 28 m high, 13 m across (r 6.5 from the ground, `r0·(1−t)^0.8`), gate of two piers and an arch at its foot, 24 lit vertical strings, 1 180 helix bulbs (590 on lite, 26 turns) plus 20 gate bulbs. `solid_r` 3.5 -> 7.0. Tree 11 804 / 5 988 triangles (desktop / lite).
- Placement: `natal/republica` `at` moved 5.9 m to `[41.551283, -8.422872]`: the 7 m tree must clear the fountain rim (centre 18 m away) and the sao-joao find (rule 14, needs 9.5 m). Pose `praca-republica` re-derived with the pose tool: 75 m from the tree (at 50 m a level view cut the top). Step-out and approach tests of check-hud use 7 m.
- Arch: kind `arco-natal` is gone. New kind `contorno-porta-nova` and site `natal/porta-nova` (anchor landmark `arco-porta-nova`, footprint centroid, heading 265.9) outline the model of `src/models/arco.js` with bulbs on both faces (arch, jambs, pier edges, cornice, pediments, crest, statue, four pinnacles, strings up the piers) and hang a lit gold crown under the opening. 4 504 / 2 360 triangles. `natal/souto` is back to 13 garlands (generic arch dropped, not kept).
- Spec: kit rows, per-site line, Natal v2 look rev. 2 paragraph, Set natal table (site 6, tree row), pose note. Tests: kit table, rule 9/13/14 numbers, six sites.
- Seen and not touched: bulbs on `lite` phone are chunky at 26 m (0.28 m octahedra); the arch is not lit at night by the landmark's own model, so the outline floats 0.3 m in front of dark stone; the video's facade has dense light rows, ours are single lines.
- Screenshots and side-by-sides: /tmp/play3-natal3/ (compare-tree-night.png, compare-porta-nova.png, tree-night-phone.png, tree-day-phone.png, porta-nova-night-phone.png).

### 2026-12-01 — Play v3 phase 3: the Mochila sheet (branch feat/mochila, braga-073)

- New `src/mochila.js` (lazy chunk, `?play3=mochila`), `mochila-icons.js`, `mochila.css`. Seven sections with empty slots and one detail at a time; key B and the "⋯" menu item in walk mode, `#mochila-toggle` in map mode. `hud.js` `menu.add({ kbd })` and `hud-core.js` `menuKeyTarget`; `caderneta.js` `buildModel()`; `learn.js` `openBook` returns a boolean; `check-play3` icon rule and `--icons`. The sheet writes no save.
- Bytes (gzip -9): mochila chunk 6 213 B (X 7 690, cap 8 463), css 908 B, main entry +263 B. Proof: npm test 481/481, verify OK, check-hud new states 927 ok, play3-off 34 ok, regression 239 ok, check-walk budgets within limits. Evidence `docs/evidence/play-mobile-v3/phase-3.json`.
- Next: Phase 4 (not started).

### 2026-12-01 — Play v3 Phase 6: static pets and the Amigos tiles (branch feat/pets, braga-075)

- New `src/pets-core.js`, `src/pets.js` (one InstancedMesh of 12 boxes, shape, pose and idle in the vertex shader, coat in the fragment shader), `src/pets-check.js` (E1-E10), `data/pets.json` (20 residents from the placement evidence), `scripts/pets.test.mjs`. Edited: `main.js` (load chain, update, `debug.play3.pets`, draw sum, Amigos fifth element), `mochila.js` (Amigos), `ui.js`, `check-play3.mjs`, `check-pt.mjs`, `check-hud.mjs` (`pets-scene`, `mochila-pets`, play3-off asserts), `place-pets.mjs` (EXTRA_SOLIDS), `vercel.json`.
- The browser tour found five residents on roofed or blocked cells (Farrusco, Bolacha, Lua, Pipoca, Salsicha); a 1 m scan became 143 EXTRA_SOLIDS squares and the placement reran. Bolacha-Piloto now lies in the 59.9-66.1 m band (the unit test lists four pairs).
- Pose loop: sit row and a leg rule that puts every foot on the ground; a small emissive lift keeps black coats readable. Pose sheet 20 of 20 pass, cats margin 1.38, dogs 1.10. Black pets are nearly invisible at night.
- Desktop does not compile the pets program at load: it builds a srgb program, the fx target needs srgb-linear (spec R1). The phone compiles (one program).
- Proof: npm test 494/494; verify OK; pets-scene 86 ok; play3-off + dress-natal 292 ok; mochila-pets + mochila 1371 ok; check-walk pets arm 12 loads inside limits (phone max 171/191, desktop 285/329, pets draw 1 call); default check-walk passes. Bytes: pets chunk 4 734 B, mochila +128 B, main +337 B. Evidence `docs/evidence/play-mobile-v3/phase-6-*`.
- Open: art for `cat.webp` and `dog.webp` (owner); check:pt not run (no LanguageTool); Phase 7 inputs are in the spec.

### 2026-12-01 — Play v3 Phase 4 finish: postcards, Rev. 5.2 radii (branch feat/postal, braga-074)

- Gate step 8 found that `walk.freeNear(centre, r - 2)` returned null for `estadio-braga`, `estadio-1-maio`, `uminho-gualtar` and `diogo-sousa` (the centre lies inside a large footprint). Owner default applied: a per-landmark grant radius, `max(40, footprint circumradius + 15)`, in a new `landmark_r_m` object in `data/mochila.json` (150, 142, 620, 108 m). `createPlay3Walk` takes `landmarkR`; `main.js` passes it; `mochila-check.js` rule S9; `check-hud.mjs` `play3Places` reads it, so the stand-point helper and step 8 use the same radius. Spec Rev. 5.2 note and the S9 row. Unit tests: `play3-walk.test.mjs` (36 places, 6 candidates each at the new radii, the four outside their own footprint) and S9 cases in `mochila.test.mjs`.
- The Arco-line flake of postal step 1 on desktop (2 of 5 solo runs failed) was a harness race, not the app: the 50 ms live poll saw the toast before the 50 ms recorder did, and at 12 fps (cold desktop) the reads that followed ran before the recorder. The step now waits for the recorder to hold the line. Six solo desktop runs in a row passed (and eight with a 400 ms probe).
- Proof (preview on :5681): npm test 522/522; check-play3 --strict OK; postal phone-p pt/en/ru + desktop en 175 ok, 0 FAIL, step 8 reach_all 36 of 36, no fault; natal-entry + play3-off phone-p and desktop en 87 ok; regression (mochila, mochila-pets, pets-scene, dress-natal, walk-menu-learn) phone-p and desktop en/pt/ru 1179 ok. Budgets: p-day desktop 285/329, phone 170/191; p-natal desktop 265, phone 171; praca-republica desktop 191, phone 100; avenida-central desktop 200, phone 106. play3 draw equals the Phase 4 lines plus the Phase 6 pets (1 call, 288 triangles at the Arco and avenida poses). Bytes (gzip -9): play3-walk 1 149 (B, limit 2 000), mochila 4 417 + mochila-store 2 235 = R1 6 652 (cap 8 463), R0 6 339 (main e4ee697), R1 - R0 313 (limit 400), total 1 462 (limit 2 400), main entry +543 (limit 1 000). check:pt not run (no LanguageTool on 127.0.0.1:8081). Evidence `docs/evidence/play-mobile-v3/phase-4-rev52-*`, shots in `docs/evidence/play-mobile-v3/shots/`.
- Seen, not touched: the `uminho-gualtar` radius of 620 m is a wide grant (the footprint spans 800 m); `phase-4.json` is not written (the PLAY3_EVIDENCE lines are in `phase-4-rev52-postal-evidence.txt`); the R chunk list is by file name, not by request URL.

### 2026-12-01 — OSM buildings v1: S1 exclusion list and S3 per-ring landmark rule (branch feat/ms-gates, spec Rev. 3.1, braga-076)

- S1: `data/overrides/buildings-exclude.json` (empty), `scripts/ms-gates.mjs`, `scripts/ms-exclude-add.mjs`, filter in front of every duplicate test in `fetch-ms-buildings.mjs`, stale-entry throw, `placeViolations` check before any write. Empty list: `data/` byte-identical. Fixture proof: 1 entry gives `excluded 1`, core 15 902; second rebuild byte-identical (core file and all of `data/tiles-ms/`); 15 entries, same; stale entry exits with an error and `data/` stays; `ms-exclude-add.mjs` on an OSM building prints "OSM building: cannot exclude", exit 1. No real neighbour case (an excluded outline with a `dupMs` twin) was found in the fixture; the model test 9 covers it.
- S3 commit 1 (no data change): `--from-land`, `stableSeeds`, `classifyGap`, `idShapes`, audit classes. `fetch-buildings.mjs --from-land` plus `pack-buildings.mjs` and an MS rebuild leave `data/` byte-identical. Audit before: gaps 86, byClass outsideGrid 13, wayside 7, schoolRoof 40, tooSmall 23, real 3.
- S3 commit 2: three rings re-included (`r19915703` Forum 1 938 m2, `r11244034` Termas 77 m2, `w823903849` Casa dos Capelaes 270 m2), appended as the last three records (seeds after the largest written seed); `gaps` equal; the other 17 567 records identical. Audit after: gaps 83, 7 917 m2, real 0. `data/buildings-ms.json` and `data/tiles-ms/` byte-identical to the baseline, whole `counts` object equal. Rebuild twice byte-identical.
- Proof: npm test 541/541; verify OK; check-coverage and check-roads OK; check-walk --budget only desktop 282 of 329, phone 167 of 191.
- Seen, not touched: `bom-jesus` part 51 (stale 67 m2 shape beside the new 270 m2 ring).

### 2026-12-01 — OSM audit and the open-ground rule for small MS outlines (branch feat/osm-audit, issue #3)

- Added `scripts/audit-osm.mjs`. It measures the drawn map against OSM in four tests: open ground, OSM coverage, heights and carriageways. It writes `docs/evidence/osm-audit/audit.json`; `audit-before.json` holds the run before the rule. It measures only and never fails on the numbers.
- Added `scripts/open-space.mjs`, the open-ground rule shared by the MS build and the audit. An MS outline of up to 200 m2 goes when half of it lies on an OSM park, garden, grass, water or pedestrian area. An outline of up to 150 m2 goes when a footway runs through it. Larger outlines stay. Traced outlines are only reported.
- The rule removes 198 drawn buildings (104 core, 94 ring), among them the 9 m octagon on the grass footway by Rua Orfeao de Braga. Before and after: `docs/evidence/osm-audit/issue3-before.png`, `issue3-after.png`.
- Commits on main: `f0ae3a6` (audit), `da92593` (rule, "Fixes #3").

### 2026-12-01 — osm-buildings v1: S4 labelled sample and S2 crown gate (branch fix/buildings-s2s4, braga-076)

- S4: label tooling in `scripts/ms-label-sample.mjs` and `scripts/ms-label-lib.mjs` (draw the sample, fetch the crops, review sheet, score). Three label passes; passes 2 and 3 are resolved. Pooled false rate 18.2 %. Evidence: `docs/evidence/osm-buildings/sample.json`, `labels*.json`, `resolved.json`, `score.json`, `sheet.html`.
- S2: the crown census is labelled, 26 of 28 real buildings. The crown gate runs in shadow. Decision: report-only. Evidence: `crown-shadow.json`, `*-crown.json`, `crown-decision.json`, `sheet-crown.html`.
- Commits on main: `05b6a51`, `b49c27a`, `f579619`.

### 2026-12-01 — osm-buildings v1: overlay re-measure, Bom Jesus part 51, terrain mask (branch fix/ms-label-overlay, braga-076)

- Overlay re-measure: outlines drawn on the crops (`scripts/ms-overlay.mjs`, `ms-overlay-lib.mjs`, `ms-overlay-score.mjs`). MS false rate 21.6 %, offset 10.4 %. Evidence: `docs/evidence/osm-buildings/overlay-score.json`, `overlay/`. Commit `71d03aa`.
- Bom Jesus: the stale Casa dos Capelaes part 51 (67 m2) is dropped, so the OSM ring (270 m2) is the only one drawn. This closes the item left open in the S3 entry above. Commit `a7b0da9`.
- Terrain: the GLO-30 building mask is rebuilt from the current buildings (S3 rings and tile refreshes since 2026-11-28); landmark fits are refreshed. Commit `862da38`.

### 2026-12-02 — ms-gates-v2 Rev. 3 accepted; roof gate PR A on main with no outline dropped (branch feat/ms-roof-shadow, ms-roof-gate)

- Spec `docs/specs/ms-gates-v2.md` Rev. 3 is accepted (answers EGM round 2). Commit `b3f60f4`, merged as `c169d02`.
- PR A is on main: `d2c0a60` (PNG decoder and roof gate library), `a08b0df` (imagery cache tool; `--roof off|shadow|on`, `--roof-cells`, `--tag`, `--exclude`), `9fa8f5e` (roof fit and replay scripts), `57f433c` (`--fit` with its own `--features` file), `0739734` (overlay labels file). No build drops an outline by the roof gate yet. PR B is open.
- Imagery is blocked on the branch. Commit `a602638` (feat/ms-roof-shadow, not on main) adds `--delay` to `fetch-ms-ortho`, because the DGT WMS refused back-to-back requests. The run cached 101 of 197 cells (105 MB) and failed 3 more; the run log stopped at cell 104 of 197. The top entry of this file (no cell cached) is older and stale.
- Next: resume the fetch with `--delay`, then `--features`, `--fit`, the replay (PASS or STOP), the cell list and the shadow build with report.

### 2026-12-01 — Mobile app v1, stages 0-3: phones in class S, memory, boot, precomputed fits and cuts (docs/specs/mobile-app-v1.md)

- Stage 0 (feat/mobile-app): phones start in class S (no MSAA, no shadows at S, anisotropy by class), lazy mission models and 16 m walls on phone budgets, the `?perf=1` overlay with Copy JSON, data caches with a content-hash `?v=`, three service worker caches. Result: 2.0 MB on the wire before the first frame (target 30 MB: met); visible frame 5.4 s at 4x CPU (met); interactive 16.7 s (not met); GPU 289 MB (target 250 MB: not met).
- Stage 1 (feat/mobile-perf-2): compact vertex formats on phones, CPU copies freed after upload, build arrays freed. GPU 203 to 212 MB at four poses (met). JS heap 171 to 304 MB (was 358 to 510 MB). Interactive stays at 16.9 s; the boot work moved to stage 2.
- Stage 1 part 2 and stage 2 (perf/boot-8s): boot-time work (near-first ground AO, stone textures in a worker, roads beyond 300 m after the first frame, `planCuts` reject before the scan). Interactive 7.9 to 8.4 s, median 8.2 s, against 10.1 to 10.2 s on main at 4x CPU. The 8 s target is missed by about 0.2 s. At 6x: 11.0 to 11.5 s against 13.8 to 14.2 s.
- Landmark fits precomputed (`fbf4178`): `src/fit-pre.js`, `scripts/precompute-fits.mjs`, `scripts/fits-hash.mjs`, `data/landmark-fits.json`, read only when the hash matches. The walker is interactive once the ground, the houses and the models within 300 m of the start exist.
- Stage 3 (perf/boot-net-pre): precomputed tunnel cuttings (`src/network-pre.js`, `scripts/precompute-network.mjs`, `scripts/network-hash.mjs`, `data/network-pre.json`) and a coarse far ground on a phone walk start. Median 8.3 s against 8.85 s on main, measured under a load average of 360 to 430. The 8 s target is not met. At 6x: 10.95 s against 11.55 s.
- Next, from the spec: the rest of `buildNetwork` (about 0.5 s at 4x; needs a typed-array network model) and `nearFits` (0.8 s).
- Evidence: `docs/evidence/mobile/` (base1, f1, a1 logs; `perf-phone-*.json`; `boot`, `boot2`, `boot3` folders), `docs/evidence/mobile/stage1-*.png`.

### 2026-12-01 — Network adaptation: estimator and loader rules (branch feat/net-adapt)

- `src/net-quality.js` estimates the line from `navigator.connection`, else from Resource Timing of our own requests. EWMA weight 0.3. Classes: offline, slow, medium, fast. `?net=offline|slow|medium|fast` forces a class.
- `src/net-adapt.js` holds the rules the loaders read: tiles, models, photos, extras, retries and the offline note. Three failures in a row count as offline.
- Commits: `066f925`, `38b5fd5`, `805096a`, `c8444cb`, `6ff6b74`, `7191b53`, `1eee5f3`, `a95f9e5` (fast class allows RTT up to 250 ms).
- Tests: `scripts/net-quality.test.mjs`, `scripts/net-adapt.test.mjs`. Spec section "Network adaptation" in `docs/specs/mobile-app-v1.md`. Evidence: `docs/evidence/net/phone-3g-walk.png`, `phone-3g-walk-perf-overlay.png`, `offline-note.png`.

### 2026-12-01 — Offline after the first visit (branches fix/offline-tiles, fix/offline-walk)

- Service worker (`public/sw.js`, rules in `public/sw-core.js`): shell cache `braga-shell-v5` (network first, cached shell after 4 s), `braga-static-v1` (hashed bundles, cache first), `braga-data-v1` (`?v=` data cache first; unversioned data stale-while-revalidate), `braga-photos-v1` (newest 60 kept).
- First-visit precache with a second pass; core data first; a tile cap; old static files pruned; the `?v=` immutable rule moved last. Commits `1a9982f`, `8ce5e3e`, `97537b5`, `828f33d`, `d00317a`, `79e53b9`.
- `scripts/check-offline.mjs` reloads offline in map mode and in `#walk`. It requires the same city (core buildings drawn, side panel filled in map mode, no page error). Commit `418fc3c`.
- Tests: `scripts/sw-core.test.mjs`.

### 2026-12-01 — Small photo variants in every view; walk start waits for the street (branches perf/photo-small, fix/photo-slow-all)

- `scripts/make-photo-variants.mjs` writes `assets/img/<name>.sm.webp` for every JPEG: 480 px wide, quality 70 and lower until 60 KB. A source hash in `assets/img/sm-manifest.json` marks what is stale. `npm run prebuild` runs it. Commit `dc1a9c9`.
- On a slow line or `saveData`, every view loads the small variant (`src/net-adapt.js` `loadPhoto`). Tap-for-full-photo button in `src/photo-variant.js`. `scripts/check-photo-slow.mjs` fails on any full JPEG request under `?net=slow`. Commit `d7c2a9e`.
- Walk start: a start with no chosen place waits for the street level (8 s at most), for the origin start only. A walk district start (`/play`) stays at its authored point. Commits `4240194`, `14b65d7`.

### 2026-12-01 — Natal dressing: level bases, placement rules 16-18, rink and carousel moved (branches fix/floating-deck, feat/play3-dress, braga-070)

- Props stand on a level base: the base sits at the highest ground under the footprint, the skirt reaches the lowest. The rink gets a granite plinth. Commit `758675d`; `1669513` regenerates the landmark fits.
- Placement rules 16-18 in `src/dressing-check.js`: 16 no part of the footprint on a carriageway; 17 no street tree trunk within the footprint plus `TREE_GAP_M`; 18 the footprint overlaps no building or landmark outline. `scripts/dressing-world.mjs` loads the world the rules test against. Props that broke a rule moved. Commit `66f6860`.
- The rink moves from the Campo da Vinha carriageway to the Praça do Município (`natal/municipal`). The carousel and the wheel step off the avenue road and a lime trunk. Specs: `872de8a`.
- `check-hud` dress-natal checks the level-base contract; the wheel moves to flatter ground. Commit `40b6197`.
- braga-070 stays in-progress. `play3_default` stays unset.

### 2026-12-01 — CI: walk budget stays on macOS; manual SwiftShader job; fits-hash scope (branch fix/ci-sw-docs)

- `walk-budget` stays on `macos-15` with a 30 minute timeout. A manual job `walk-budget-software` (workflow_dispatch only, Ubuntu, `WALK_GL=swiftshader`, 45 minutes) runs `check-walk` on software GL. Commit `134b4be`.
- `scripts/fits-hash.mjs` no longer reads `package.json`; script edits made the fits stale. The three.js version is hashed already. Commit `52e70d4`.
- `scripts/fits-hash.mjs` skips other cities' `index.<city>.js`, so the hash matches CI. Commit `6f992e0`.

