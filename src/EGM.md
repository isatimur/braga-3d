# src

## Overview

Browser source of the Braga 3D city map: a Vite app on Three.js, written as ES
modules. `main.js` is the entry point. It loads the city config and data,
builds the scene in stages, wires the UI and the guided modes, and runs the
render loop. Each other module builds one layer or one feature and returns a
plain object API. Most layers have an `update(dt, ...)` method that `main.js`
calls each frame; they own no timer of their own.

Modules marked "pure" below run in Node too. The unit tests and check scripts
in `scripts/` import them.

## Interface

### Subdirectories

- [models](./models/EGM.md) - procedural landmark builders, the `Kit` geometry
  class and plan helpers. `models.js` is the registry for them.
- [locales](./locales/EGM.md) - UI string table and English and Portuguese
  landmark and route texts. `i18n.js` reads them.

### Entry point and boot

- `main.js` - no exports. Boot order: `initLanguage()`, `initPerf()`,
  `window.__braga` debug object, `loadCity()`, `applyCityShell()`,
  `loadCityModels(city.id)`, then `start()`. `start()` runs: loader, WebGL 2
  check, `createLayers`, `installPois`, `loadData`, `setLifeData`,
  `setTrafficAxes`, `createProjection`, `installAtmosphereFog`,
  `createRenderer`, `createAtmosphere`, `createGround`, boot view and intro,
  the `fitLandmark` loop, terrain pads, `buildRoads`, `buildBuildings`,
  `buildLandmarks`, `createRouteLayer`, `createEffects`, `createCameraRig`,
  `createUI`, `createSearch`, `createDiscovery`, `createPanorama`,
  `createSkyline`, `createCinema`, `createFlyKeys`, `createInstruments`,
  `createLayersUI`, first frame, then deferred layers (nature, life, seasons,
  `perf.start`), `applyHash()`, `installShare`.
  - URL query it reads: `?reduced`, `?intro=1|hold|0`, `?fx=1|0`, `?guide=1`.
  - URL hash it reads: `#quest`, `#quest=<id>`, `#route=<id>`, `#place=<id>`,
    `#cinema`, `#story`, `#game`, `#walk`, `#time=<name>`, `#weather=`,
    `#live=`, `#season=`.
  - Lazy chunks: `quest.js`, `story.js`, `game.js`, `walk.js`, `guide.js`.
- `city.js` - `resolveCityId`, `CITY_ID`, `CITY`, `loadCity(id)`,
  `dataPath(file)`, `cityName`, `cityT`, `cityQuery`, `applyCityShell`.
- `data.js` - `assetUrl(path)`, `loadStory()`, `loadData(onStep)` returns
  `{ landmarks, roads, routes, status, life, trafficAxes, terrain, footprints,
  buildings, nature }`.
- `i18n.js` - `supportedLanguages`, `resolveLanguage`, `language`, `locale`,
  `t(source)`, `initLanguage()`, `loadTranslations(lang, city)`,
  `localizeLandmark`, `localizeRoute`, `localizeRecord`.
- `placeholder-data.js` (pure data) - `PLACEHOLDER_LANDMARKS`,
  `PLACEHOLDER_ENRICH`, `PLACEHOLDER_ROUTES`, `PLACEHOLDER_ROADS`.
- `back-to-globe.js` - `backLink(search, cityId, lang)`,
  `mountBackToGlobe(doc, search, cityId)`.

### Coordinates, terrain and scene

- `geo.js` (pure) - `METRES_PER_UNIT = 4`, `S = 1 / 4`, `FIT_HALF_EXTENT`,
  `createProjection(origin, bbox, landmarks, terrainData)` returns
  `{ toMetres, project, terrain, heightAt, ... }`.
- `terrain.js` (pure) - `VERTICAL_EXAGGERATION`,
  `createTerrain(data, toMetres, S, opts)` returns `{ heightAt, groundMeshAt,
  addPad, pads, bounds, datum, ... }`.
- `scene.js` - `FOG_UNIFORMS`, `WEATHER_UNIFORMS`, `SHROUD_UNIFORMS`,
  `SEASON_GLSL`, `CLOUD_GLSL`, `installAtmosphereFog()`, `DPR`, `deviceDpr()`,
  `createRenderer(canvas, opts)`, `TIMES`, `DEFAULT_TIME`, `GROUND_HALF`,
  `groundAxes(terrain)`, `createAtmosphere(renderer, scene, opts)`,
  `createGround(terrain)`, `createShroud(bounds, opts)`.
- `camera.js` - `MIN_DISTANCE`, `FLY`, `createCameraRig(camera, dom, heightAt,
  opts)` returns `{ flyTo, frame, fitBox, drive, stopDrive, update,
  setFlyInput, cancelFlight, setGameMode, controls, ... }`.
- `effects.js` - `BLOOM_THRESHOLD`, `createEffects(renderer, scene, camera,
  opts)` returns `{ setEnabled, setPostLevel, setSize, setQuality,
  setSunSource, setHaze, update, render, dispose, ... }`.
- `bounds.js` - `setRingBounds(mesh, cx, cz, R, ylo, yhi, smax)`.
- `ground-blocks.js` - `blockIndex({ xs, zs, low, high, levels, out })`: the ground index in blocks, for the culler.
- `instances-in-view.js` - `drawInstancesInView(mesh)`: draws the instances in view; all cast shadows.
- `cell-runs.js` - `cellRuns(object, opts)`, `createCellCuller()`.
- `textures.js` - `createStoneTextures(size)`, `createAzulejoTexture(size)`.

### Buildings and landmarks

- `buildings.js` - `BUILDING_UNIFORMS`, `hash`, `buildingColors`,
  `extrudeBuilding(T, pts, h, k, areaM2, seedIndex, heightAt, roofOnly, attrs)`,
  `lastPlan`, `FADE_S`, `FADE_VERT_PARS`, `FADE_VERT`, `FADE_FRAG_PARS`,
  `FADE_FRAG`, `setBuildingsLite`, `createBuildingMaterial`, `attrsOf`,
  `buildBuildings(data, project, heightAt, masks)`.
- `buildings-ms.js` - `createMsBuildings(opts)` returns `{ update, idle,
  countNear, setEnabled, retry, mainMs, group, stats, tiles, wave, begun,
  solid }`; `solid` is the collider of the core houses, null until they are
  drawn and while the layer is off (walk.js `houses`).
- `buildings-pack.js` (pure) - `packBuildings(data)`, `unpackBuildings(buf)`.
- `facades.js` (pure) - `setFacadeConfig`, `getFacadeConfig`, `HIST_M`,
  `RING_M`, `STYLE`, `centreDist`, `hexLinear`, `facadeStyle`, `wallBase`,
  `roofBase`, `colourHex`, `osmExtras`, `minRect`, `normShape`, `roofPlan`,
  `extrudeRoofed(T, pts, plan, g)`, `FACADE_VERT_PARS`, `FACADE_VERT`,
  `FACADE_FRAG_PARS`, `FACADE_FRAG`.
- `models.js` - re-exports `PALETTE`, `MAT`, `triangleCount`; `LANDMARK_SPECS`,
  `MODEL_TYPES`, `registerModels({ builders, specs, monuments })`, `loadCityModels(id)`,
  `specFor`, `isMetric`, `builderRule`, `buildModel(type, landmarkId, site)`,
  `buildMonument(id)` returns `{ geometry, outline }` or null.
- `monuments.js` - `buildMonuments({ list, project, heightAt, material })`
  returns `{ group, polys, items }`: small models that are not landmarks
  (`cities/<id>.json` `monuments`); `polys` keep the walker and the crowd out.
- `fit.js` (no DOM) - `setDims(dims)`, `DEVIATION_WARN`, `DEVIATION_FAIL`,
  `SHRINK_MIN`, `shrinkCheck(fit)`, `FIT_RULES`, `dimsFor`, `dirOf`,
  `bearingOf`, `siteFrame`, `fitLandmark(l, ctx)`, `padFor(fit)`.
- `landmarks.js` - `buildLandmarks(list, fits, heightAt, outlines,
  onLabelClick)` returns `{ group, items, pins, updatePins,
  setHiddenCategories, setActive, pick, realScale, setResolution, ... }`.

### Roads, tiles and nature

- `road-network.js` (pure) - `CLASS`, `SURFACE_COLOR`, `surfaceOf`, `LANE_M`,
  `CLEAR_WATER`, `CLEAR_WAY`, `MIN_TUNNEL_M`,
  `buildNetwork(roads, project, heightAt)`, `VEHICLE`,
  `createFlow(net, opts)`.
- `road-structures.js` (pure) - `quad`, `orientedBox`, `bridgeGeometry`,
  `CUT_ORDER`, `cuttingGeometry`, `tunnelStructures`.
- `tunnel-cuts.js` (pure) - `rampDepth`, `rampLengths`, `planCuts(net)`,
  `cutStations`: tunnels under the ground, the cuttings down to their
  portals (net.cuts, net.Y0, net.CW).
- `passages.js` (pure) - `archOf`, `archY`, `passagePlan(data, project)`,
  `raisedOf`, `cutsOf(plan, pts, holes)`, `vaultGeometry`: the passages of
  data/passages.json cut through the drawn buildings at render time
  (buildings.js, facades.js `wallWithCuts`), the raised buildings, the walk
  corridors (walk-collide.js `open`).
- `structures.js` - `prism`, `structureGeometry`, `buildStructures(doc,
  opts)`: masts, floodlights, chimneys, towers, tanks, memorials of
  data/structures.json, one merged mesh.
- `roads.js` - `STYLE`, `SURFACE`, `LIFT`, `RIBBON_LIFT`, `asphaltGrain`,
  `MAX_SEG`, `STRUCTURE_COLORS`, `SIDEWALK_R`, `WALKED`, `sidewalkM`,
  `buildRoads(roads, project, heightAt, opts)`, `LAMP_HEIGHT_M`, `lampSites`,
  `lampGlow`.
- `routes.js` - `planRoute`, `MODE_RU`, `MODE_STYLE`, `BIRD_M`,
  `createRouteLayer(opts)`, `createFlyAlong(path, opts)`.
- `tiles.js` - `createTiles(opts)` returns `{ group, stats, update, wave,
  setEnabled, retry, setBudgetScale, idle, ... }`.
- `tile-worker.js` - Web Worker, no exports. Messages in: `init`
  (`origin`, `grid`, `axes`, `facade` and config) and `load`
  (`id`, `key`, `url`, `lod`, `extras`). Messages out: `ready` (`ms`), `tile`
  (`id`, `key`, `lod`, `mesh`, `extras`, `stats`) and `error`
  (`id`, `key`, `lod`, `error`).
- `slices.js` - `inSlices(steps)` runs a generator in short slices and returns
  its result. `buildNature`, `buildSchools`, `buildBuildingsSteps` and the
  street of `streetscape.js` are such generators; `buildBuildings` runs the
  same steps at once.
- `zero-area.js` - `dropZeroAreaTriangles(g)`. A triangle without area has no
  normal; the stone shader goes NaN there and bloom spreads it into black
  squares while the camera orbits.
- `fit-pool.js` - `createFitPool({ setUp, size, start })` builds landmark models
  in `fit-worker.js`; `fit-codec.js` packs a model for the way back
  (`packBuilt`, `completeFit`). A new geometry class or a new field of a fit
  must be added there; `scripts/fit-pool.test.mjs` compares every landmark.
- `nature.js` - `TREE_TABLES`, `buildNature(opts)`, `LEAF_GLSL`.
- `water.js` - `setWaterLite`, `setWaterLiteLive`, `waterUniforms`,
  `seekWater(t)`, `resumeWater()`, `getWaterTime()`, `createWaterMaterial`,
  `createWater({ data, areas, project, heightAt })`.
- `leaves.js` - `createLeaves({ field, capacity })`.
- `seasons.js` - `SEASONS`, `seasonForDate(d)`, `createSeasons(opts)`.
- `weather.js` - `WEATHERS`, `addScaled`, `createWeather(opts)`.

### City life

- `life.js` - `setLifeData(doc)`, `surfaceHeights(mesh, xs, zs, lo, hi)`,
  `createLife(ctx)` returns `{ update, setStreet, retryStreet, setLive, ... }`.
- `calcada-pattern.js` (pure) - `CALCADA`, `calcadaPatternOf(name, kind)`,
  `besideSquares(asked, x, z, slabSquares, reach)`.
- `streetscape.js` - `calcadaMaterial`, `createStreetscape(ctx)`; re-exports
  `calcada-pattern.js`.
- `hour-bell.js` - `strikesAt(hour)`, `createHourBell({ tower, metre, getWalk,
  hourNow, quiet, say, t, seconds })` returns `{ update }` (in walk mode the
  cathedral strikes the hour: loud on its square, faint across the town, silent
  while `quiet()`, which is the New Year show; the only hour bell of the app).
- `roof-shutter.js` - `createRoofShutters({ items, reducedMotion })` returns
  `{ update(eye, dt, walking) }`: a piece built with `shutter: { from }` rolls
  back towards `from` (local x in metres) while the map camera is near, and is
  shut in walk mode.
- `place-moments.js` - `createPlaceMoments({ items, glow, getWalk, say, t, lite,
  reducedMotion })` returns `{ update(eye, dt, night, focus) }`: moves the two lamps of
  `PLACE_GLOW` (`landmarks.js`, uniforms of the stone material) at the nearest
  of the places with lights (the Roman baths, the Fonte do Ídolo, the castle
  keep, the Santa Bárbara garden, the Arcada at night), and says one line to a
  walker who arrives there or on Avenida Central. A walker up on the bandstand
  starts the waltz.
- `bandstand-waltz.js` - `WALTZ`, `createBandstandWaltz(outlet)` returns
  `{ playing, update(onStage, metresAway) }`: plays two rounds, fades with the
  distance, and needs a new visit to the stage to start again.
- `subject-distance.js` - `metresToBox(item, eye)` says if a place is in range of
  the camera. `metresToOutline(item, focus)` chooses between places in range: it
  measures on the ground to the map outline, 0 inside. `focus` is the point the
  map camera looks at, or the camera itself on foot. The boxes of neighbours
  overlap (Praça, Avenida, castle keep); the outlines do not. A model that stands
  inside the outline of a neighbour names that spot in `rule.enclave` (a local
  ring in metres) and wins there: the bandstand of the Avenida on the Praça.
- `full-geometry.js` (pure) - `fullGeometry(mesh)`: the full model of a mesh
  while its light copy is on screen. Read floors and heights from it.
- `place-bloom.js` - `bloomScale(seconds, wave)`, `createBloom({ meshes,
  reducedMotion, awake })` returns `{ settled, started, update(metresToCentre, dt,
  walking) }`: the flower meshes of a near place (`userData: { wave, base }`)
  grow wave by wave. On the map they start at once. For a walker they close
  when the walk begins and start within 30 m of the first wave (the fountain),
  or from any distance when `awake` (the season changed on open flowers).
  `place-detail.js` makes one mesh of each `k.piece` that a carver draws and
  gives them to the bloom.
- `places/<id>.js` - the lazy part of a place: `carvers`, and for some `grove`
  or `look()`. When `look()` gives a new value (the season in the garden), the
  detail is carved again. Light devices carve the figures and
  what `k.carving(kind, { onPhones: true })` marks: the things a spoken line
  asks for.
- `polygon.js` (pure) - `pip(poly, x, z)`, `nearEdge(poly, x, z, reach)`,
  `withinReach(poly, x, z, reach)` for polygons of `{ x, z }` points.
- `demand.js` (pure) - `WEEKDAY`, `WEEKEND`, `CROWD_CURVES`, `lerpHour`,
  `pedestrianDemand(hour, weekend, crowd)` (crowd: a `CROWD_CURVES` key or
  null), `DEMAND_MAX`.
- `calendar-core.js` (pure, no imports) - `crowdAt(entries, ymd, hour)`,
  `listAt(entries, ymd)`, `calendarErrors(doc, ctx)`,
  `freshnessWarnings(doc, today)`, `SEASON_KEYS`, `TIME_KEYS`
  (`docs/specs/calendar.md` section 2).
- `calendar.js` - `loadCalendar()` (one fetch of `calendar.json`, never
  rejects), `calendarCrowdAt(ymd, hour)`, `mountCalendar(ctx)` (the "In the
  city" tool and panel).
- `people.js` - re-exports `pedestrianDemand(hour, weekend, crowd)` and
  `DEMAND_MAX` from `demand.js`, `createPeople(opts)`, `createFigurePool({ cap, lite, shirt })` (the
  social far figures: one instanced draw, its own `uPTime`, no shadow).
- `social.js` - `socialUrl(search, host, city)`, `installSocial({ city,
  scene, camera, getWalk, language, lite })` returns `null` without
  `?social=1`, else `{ update, state, send, openPanel, closePanel, dispose }`
  (`docs/specs/social-v1.md` 11d, 11e).
- `social-avatars.js` - `idSeed(id)`, `createAvatars({ scene, camera, lite,
  mpu, onTag })` returns `{ cap, trianglesEach, sync, clear, shown,
  setVisible, dispose }`.
- `social-ice.js` (pure) - `icePolicy(host, policy)`.
- `social-voice.js` (lazy chunk, imported by `social.js` on the first mic
  tap) - `createVoice({ ctx, stream, send, ice, lite, mpu, isMuted, onDrop })`
  returns `{ pair, unpair, close, sig, setIce, update, size, live, ids,
  speaking, info, stop }`.
- `learn.js` (lazy chunk, only with `?learn=1` on Braga's `/play`) -
  `createLearn({ walk, missions, street, landmarks, now, textGate, debug, hud })`
  resolves to `{ update, dispose }`, or to `null` when the review gate refuses
  (`docs/specs/learn-v1.md` 3). Under the HUD v2 shell it uses the
  `learn-look` action, the `learn` sheet, a menu item and the `tr` slot.
- `learn-core.js` (pure) - `INTERVALS`, `SESSION_MAX`, `STORE_KEY`, `dayNo`,
  `learnAllowed`, `inHours`, `greetFor`, `nearestOnOutline`,
  `buildCandidates`, `byDistance`, `pickNearest`, `ltMask`, `coversWrong`,
  `migrateSave`, `createStore`.
- `speech.js` (pure in Node, guarded in the browser) - `canSpeak`,
  `sameLang`, `pickVoice` (exact language only), `onVoices`, `speak`.
- `street-kinds.js` (pure data) - `SIGN_ICON`, `FURNITURE_TYPES`.
- `street-missions.js` - `PEOPLE`, `MISSIONS`, `createStreetMissions(opts)`
  returns `{ update, state, addExtra, talk, accept, setLeft, dispose }`.
- `pois.js` - `parseHours`, `openAt`, `isOpen`, `isOpenAtHour`, `loadPois()`,
  `installPois(debug)`, `SIGN_KINDS`, `createPoiSigns`, `guessOpen`.
- `traffic-model.js` - `setTrafficAxes(doc)`, `PRESET_HOUR`, `demandAt`,
  `lisbonClock`, `AXIS_IDS`, `decodeAxes`, `axisAt`, `optInKey`,
  `createTrafficModel(opts)`.
- `live.js` - `sunPosition`, `sunTimes`, `weatherFromCode`,
  `createLive(opts)`.
- `liveair.js` - `createHoverLabel(opts)`, `esc`, `plural`,
  `createLiveAir(opts)`.
- `livebus.js` - `createLiveBus(opts)`.

### UI and panels

- `ui.js` - `categoryLabel`, `placesWord`, `fmtDistance`, `fmtKm`,
  `fmtMinutes`, `createUI(landmarks, routes, h)`, `TOOL_GROUPS`,
  `mountTool(node, group, opts)`, `toolsSheet()`, `createAtmosphere()`,
  `createCallout`, `createInstruments`, `createLoader`.
- `search.js` - `fold`, `matchScore`, `IMPORTANCE`, `createSearch(opts)`.
- `discovery.js` - `createDiscovery({ landmarks, pois, onPlace, onPoi, toast })`.
- `discovery-state.js` (pure) - `dailyPlace`, `readSaved`, `osmLink`,
  `walkingLink`.
- `gallery.js` - `KIND_RU`, `creditText`, `creditNode`, `createLightbox()`,
  `renderGallery(host, gallery, lightbox)`.
- `video.js` - `renderVideos(host, videos)`, `stopVideos(host)`.
- `panorama.js` - `placeholderPanoramaUrl`, `panoramaThumbUrl`,
  `createPanorama(opts)`.
- `share.js` - `PRESETS`, `uiOff`, `embedded`, `shareLinks(placeIds)`,
  `installShare(ctx)`.
- `guide.js` - `createGuide(opts)`.
- `layer-defs.js` (pure) - `LAYERS`, `LAYER_IDS`, `PRESETS`, `PRESET_ORDER`,
  `CLASS_PRESET`, `presetLayers`, `defaultsFor`, `presetOf`,
  `resolveSelection`, `serializeSelection`, `urlSelection`, `selectionBytes`,
  `formatMB`.
- `layers.js` - `createLayers({ cls, cityId })`.
- `layers-ui.js` - `createLayersUI(opts)`.
- `load-status.js` (pure) - `DONE_SHOW_MS`, `createWave()`,
  `summarize(entries, opts)`.
- `events.js` - `EVENT = 'p3d:event'`, `emit(name, detail)`.

### Guided modes

- `intro.js` - `createIntro(opts)`.
- `tour.js` - `FLIGHT_CLEARANCE`, `easeInOut`, `createSkyline`, `flightCurve`,
  `CINEMA_ORDER`, `createCinema(ctx)`.
- `story.js` - `createStory(ctx)`.
- `quest.js` - `preloadQuest()`, `createQuest(ctx)`.
- `quest-progress.js` - `LEGACY_ROUTE`, `isToken`, `stopResult`,
  `migrateProgress`, `createQuestProgress(city, legacyV2)`, `questSummary`.
- `quest-tasks.js` (pure) - `TASK_TYPES`, `answerKey`, `taskErrors`,
  `questErrors`.
- `game.js` - `createGame(ctx)`.
- `game-hud.js` - `createGameHud(opts)`.
- `game-audio.js` - `createGameAudio()`.
- `game-vfx.js` - `createGameVfx({ scene, scale = 1 })` (`scale` multiplies
  point size, spread, up, speed and gravity once; the cloud is hidden while
  idle).
- `beam.js` - `beam(color, radiusM, heightM)` (the light column of missions
  and festas).
- `street-missions-data.js` (pure) - `PEOPLE`, `MISSIONS`, `SCOOTERS`,
  `MISSIONS_SAVE`.
- `festas-core.js` (pure; imports `calendar-core.js`) - `festasErrors`,
  `festasWarnings`, `readFestasSave`, `windowsAt`, `stampQuiz`, `quizOrder`,
  `cadernetaModel` (`docs/specs/play-mobile-v2.md` 6.3).
- `festas-store.js` (imports only `festas-core.js`, `learn-core.js`) -
  `loadFestasDoc({ url, dev, host, params, open })`, `store` (`read`, `update`).
- `caderneta.js` (lazy chunk, only with `?festas=1`) -
  `installCaderneta({ hud, city, mountTool, docLoad, now, onEvent })` returns
  `{ open(section, id), model, buildModel, dispose }`; `buildModel()` is the
  model with no render, null on a throw (the Mochila reads it).
- `festas.js` (lazy chunk, loaded on the first walk with `?festas=1`) -
  `createFestas({ scene, walk, hud, project, now, docLoad, calendar, play,
  keyG, reducedMotion, onEvent, openCaderneta, debug })` resolves to `{
  update, openCard, state, feedback, objects, dispose }`, or `null` without
  a doc. Group `festas` (`festas-tokens`, `festas-beam`, `festas-burst`), the
  `festa-pick` and `festa-stamp` actions (key G), the `set` objective, the
  `festa-card` sheet. `festas-core.js` adds `points`, `beamTarget`,
  `pickUp`, `spacingErrors`, `lisbonDay`.
- `dressing-core.js` (pure; imports `calendar-core.js` only) - the rules of
  the seasonal dressing (`docs/specs/play-mobile-v3.md`, Part `dress`):
  `addDays`, `setsAt`, `dayOn`, `whenOn`, `propOn`, `lightsOn`, `onProps`,
  `propAt`, `sitesNear`, and the distances (`SITE_NEAR_M`, `SITE_FAR_M`,
  `SWAP_M`, `M_LAT`, `M_LON`).
- `dressing-check.js` (node only, never requested by the browser; imports
  `festas-core.js`) - `dressingErrors` (rules 1-15), `dressingWarnings` (the
  one warn rule) and `dressingNotices` (the `hours_basis` notice), run by
  `scripts/check-play3.mjs`.
- `dressing-kit-kinds.js` (pure) - `KINDS`, the prop kinds a data file may
  name.
- `dressing-kit.js` - `BUILD[kind](body, bulbs, prop, { lite })`, one builder
  per kind, in metres, into two `Kit`s (the body and the bulbs; a bulb is an
  8-triangle octahedron; every body has a 0.6 m skirt below y = 0).
- `dressing.js` (lazy chunk, loaded on the first walk with `?play3=dress` or
  `?play3=1`) - `createDressing({ scene, project, heightAt, material, walk,
  entries, sceneClock, lite })` resolves to `{ update, state, placement,
  dispose }`. Group `dressing`; a site near the walker is two meshes in the
  landmarks' material, `dress-<site id>` and `dress-<site id>-lights` (drawn
  only while the set's lights are on). One site in light mode, two else; one
  build per 1 s tick. Each prop stands on `walk.standAt` of its own point.
  Solid props block the walker (`walk.addBlocker`). `state` is `{ sets, sites,
  siteAt, props, blockers, draw, siteTris, buildMs, lite }`. It reads
  `data/dressing.json` and shows no text.
- `mochila-core.js` (pure; imports nothing) - the Mochila of
  `docs/specs/play-mobile-v3-phase-2.md`: `readMochilaSave(raw)` (cleans the
  save `braga-mochila-v1` one field at a time), `levelOf`, `mochilaModel`,
  `badgesFor`, `normPt`, `souvenirWords` and the constants. `mochila.js` reads it.
- `mochila-rules.js` (pure; imports `festas-core.js` and the core) - the writer
  rules: `stroke`, `nightYmd`, `hash01`, `sorteTap`, `grant`, `visit`.
- `mochila-store.js` - the one owner of `braga-mochila-v1`: `store.read`,
  `store.update(fn)`, `setVisitGuard(isVisit)` (a visit writes nothing, the
  `-bad` copy included) and the test-only `resetStore`.
- `mochila-check.js` (node only, never requested by the browser) -
  `mochilaErrors` (rules M1-M13 and S1-S8) and `mochilaNotices`, run by
  `scripts/check-play3.mjs`.
- `play-flags.js` (pure) - `PLAY3_PARTS`, `playFlags(city, params, onPlayPage)`:
  which parts load, from the city file and the address. Braga turns on the
  Mochila, festas and the Caderneta everywhere and learn on `/play`; where this
  file says "only with `?play3=`, `?festas=1` or `?learn=1`", the Braga default
  counts too. `play3=0`, `festas=0`, `learn=0` switch off.
- `mochila.js` (lazy chunk, with the part `mochila`) - `installMochila`
  (`docs/specs/play-mobile-v3-phase-3.md`): the HUD sheet `mochila` with seven
  sections (books, souvenirs, finds, stamps, postcards, words, badges), the menu
  item (key B), the walk button `.hud-bag` in the `tr` slot and the tools
  button `#mochila-toggle`. It reads the Caderneta
  through `buildModel()` and `mochilaModel`, and writes no save. `main.js` loads
  it after `data/mochila.json` passes `loadFestasDoc`; `__braga.play3.mochila`
  is its handle, or null.
- `entry.js` - the page's first script. On a phone at the plain address it loads
  `home/home.js`; everywhere else it loads `main.js`. The rule is `opensHome` in
  `home/home-core.js`.
- `home/home.js` - `openHome({ loadCity })`: the home screen. It must import no
  3D code (`scripts/home.test.mjs` checks this). A choice sets `handoff.start`
  (`home/handoff.js`) and loads `main.js`, which calls `handoff.arrived()` when
  the map, the walk or the game is ready. `home/home-core.js` holds the pure
  rules; its `STARTS` says what each start builds first. `main.js` waits with
  the far city until `wantWholeCity()`. A walk in the old town builds the
  street before the trees: outside light mode `buildLand` (`nature.js`) then
  gives the street the green and wet ground it must not pave, and `life.landmarksReady()` sets the
  funicular and the fountains again when the far models exist.
  `home/words.js` holds the five phrases, `home/pictures/` the four skies from
  `scripts/make-home-pictures.mjs`. When the camera `OPENING` or the look of the
  old town changes, make the pictures again.
- `game-list.js` - names, lines and icons of the games, shared by the home screen
  and `games-menu.js`.
- `games-menu.js` (lazy chunk, with the park texts) - `installGamesMenu`: the HUD
  sheet `games`, its menu item (key J), the walk button `.hud-games` (slot `br`,
  or `tl` on a desktop with a mouse) and the tools button `#games-toggle`. A tap
  calls `visitGame` in `main.js`, which loads the park and then
  `rodoviaPlay.visit(id)`. `__braga.gamesMenu` is its handle.
- `locals.js` (lazy chunk) - `createLocals`: six invented neighbours of the
  centre in walk mode (`data/locals.json`). `main.js:updateLocals` loads it when
  the walker comes within `locals.load_m` of `locals.centre` (city file);
  `?locals=0` switches it off. It places the people, offers the action
  `local-talk` (key H), opens the HUD sheet `local` and keeps the save.
  `locals-core.js` (pure) holds the save, the directions, the clap judge and the
  keep-ups; `locals-figures.js` the models, poses and props; `locals-talk.js` the
  sheet and the six small games. `__braga.locals` is the handle (`state`,
  `talkTo(id)`).
- `mochila-icons.js` - `GLYPHS` (the fallback glyph of an icon image that fails),
  `glyphFor`, `BAG_SVG`. The images are `assets/mochila/<id>.webp?v=<icon_v>`.
- `mochila.css` - the sheet styles, loaded with the chunk.
- `game-progress.js` - `createGameProgress(city)`.
- `walk.js` - `EYE`, `NEAR`, `createWalk(opts)` (`addBlocker(shape)` takes a
  circle `{ x, z, r }` or a rectangle `{ x, z, w, d, ry }`, joins the collider
  through its `also` hook and returns the function that removes it;
  `state.blockers` is the count).
- `walk-collide.js` (pure) - `createCollider(polys, cell, also)`.
- `walk-figure.js` - `createFigure(colours)`.
- `fly.js` - `createFlyKeys(opts)`.

### Performance

- `perf-classes.js` (pure) - `CLASS_ORDER`, `CLASSES`, `QUALITY_MODES`,
  `parseQuality`, `modeToClass`, `classDown`, `classUp`, `GPU_RULES`,
  `gpuScore`, `classify(caps)`, `MOVES`, `MAX_PRESSURE`,
  `knobsFor(cls, pressure)`.
- `governor.js` (pure) - `createGovernor(opts)` returns `{ state, knobs,
  targetMs, setRefreshMs, setTargetFloor, force, setCeiling, setHidden, feed,
  changesPerMinute }`.
- `perf.js` - `detectCaps()`, `initPerf()`, `glMemory()`, `showNotice`,
  `QUALITY_MODES`.

### Styles

- `style.css` (imported by `main.js`) and `quest.css` (imported by `quest.js`).

## Invariants

### Units and frames

- `[geo.js:METRES_PER_UNIT]` 1 world unit = 4 m on all three axes.
  `S = 1 / 4` is world units per metre.
- `[geo.js:createProjection]` x points east. z points south; north is `-z`.
  y points up.
- `[road-network.js:S]`, `[road-structures.js:M]`, `[liveair.js:S]` Each holds
  its own copy of `1 / 4`. All copies must equal `geo.js` `S`.
- `[terrain.js:heightAt]` `heightAt` (bilinear plus pads) is the height datum
  for draped objects. The smooth mesh surface does not replace it.
- `[terrain.js:datum]` The DEM height at local (0, 0) is subtracted, so the
  city centre is at y = 0.
- `[terrain.js:hash2]` Terrain noise is deterministic in world coordinates, so
  `tile-worker.js` builds the same surface.
- `[models.js:header]` Metric model frame: origin at the centre of the OSM
  outline box, y = 0 at the base, local `+z` is the main front.
- `[fit.js:fitLandmark place()]` Landmarks get a rigid transform only; x, y
  and z all scale by `S`. `[landmarks.js:realScale]` checks that every
  landmark mesh keeps scale 1.
- `[fit.js:SHRINK_MIN]` A model must not be smaller than 0.97 of the real
  plan extent or height. `[fit.js:DEVIATION_WARN]` deviation above 0.1 logs a
  warning.

### Call order

- `[i18n.js:initLanguage]` Must run before the scene and the dynamic UI start.
- `[city.js:CITY]` Read `CITY` only after `loadCity()` resolves.
- `[models.js:loadCityModels]` Must run before the first `buildModel`.
- `[fit.js:setDims]` Must run before the first `fitLandmark`. `data.js:loadData`
  calls it.
- `[life.js:setLifeData]` Must run before `createLife`.
- `[scene.js:installAtmosphereFog]` Must run before the first material
  compiles. It runs once.
- `[scene.js:createShroud]` Needs the mask texture that `installAtmosphereFog`
  creates. Call `flush()` once per frame after stamping.
- `[water.js:setWaterLite]` Must run before the first water material is made.
- `[perf.js:initPerf]` Installs GL accounting before three.js creates its
  context. The governor exists only after `perf.start(applyKnobs)`.
- `[main.js:start]` Terrain pads are added only after the fit loop, then
  `ground.userData.applyPads()` runs.
- `[landmarks.js:buildLandmarks]` `fits` holds one entry per landmark, in list
  order.
- `[camera.js:update]` The caller calls `update` every frame. Order inside:
  tour, then flight, else keyboard flight, controls, clamp, parallax.

### Shared constants and enums

- `[scene.js:FOG_UNIFORMS]` Uniform values stay plain objects, not `Vector3`,
  so one write reaches every cloned material.
- `[facades.js:STYLE]` The numeric values must match the `bSt` comparisons in
  `FACADE_FRAG`.
- `[facades.js:extrudeRoofed]` `aWall.w` holds `style * 2 + seed`; `aWall.z`
  holds height, plus 1000 for a shop front.
- `[calcada-pattern.js:CALCADA]` `aPat.x` pattern ids: 1 waves, 2 net,
  3 sidewalk, 4 street, 5 slabs (Rossio da Sé); 0 means vertex colour.
- `[nature.js:SPECIES]` Species indices 0 to 4 keep their meaning;
  `tile-worker.js` picks from the same `TREE_TABLES`.
- `[road-structures.js:CUT_ORDER]` A cutting's inside (-4) and the traffic
  (-3) draw before its depth-only opening (-2), which draws before the
  ground (0). Anything in a cutting that draws after the opening (a new
  vehicle or a figure at renderOrder 0) is hidden by it.
- `[effects.js:BLOOM_THRESHOLD]` Bloom starts at 1.5 linear HDR. Emissive
  items that must glow sit above it.
- `[buildings-pack.js:MAGIC]` The binary magic is `BPB2`; `unpackBuildings`
  throws on any other value. A building holds at most 255 points.
- `[quest-tasks.js:TASK_TYPES]` Exactly five task types. `answerKey` tokens
  must match the token format in `quest-progress.js`.
- `[events.js:emit]` The detail object is frozen and has exactly the keys
  `name, city, route, stop, attempt, type, lang`.
- `[tile-worker.js:decode]`, `[buildings-pack.js:SCALE]` Coordinates are
  integers in 1e-5 degrees.

### Limits and guards

- `[main.js:start]` Without WebGL 2 the app shows a notice and stops.
- `[main.js:frame]` Frame `dt` is clamped to 1/30 s. The camera never goes
  below ground plus 2 units (0.38 in walk mode).
- `[main.js:applyKnobs]` The governor never turns effects on over the user's
  "off" choice.
- `[camera.js:MAP_LIMIT]` The orbit target stays within 1700 units of the
  centre. `[camera.js:GROUND_CLEARANCE]` The camera stays 3 units above
  terrain.
- `[scene.js:deviceDpr]` Pixel ratio is at least 0.5 and at most `DPR.cap`
  before `DPR.scale`.
- `[data.js:fetchJSON]`, `[city.js:loadCity]`, `[pois.js:fetchPois]`,
  `[quest.js:preloadQuest]`, `[streetscape.js:fetchStreet]`,
  `[tile-worker.js:getTile]`, `[layers.js:loadManifest]` A response counts
  only when it is OK and its content type includes `json`. The Vite dev server
  answers a missing file with HTML and status 200.
- `[data.js:loadData]` Placeholder landmarks, roads and routes apply only when
  `CITY.id` is `braga`.
- `[data.js:cleanRich]` URLs must be http(s). A YouTube id must match
  `/^[\w-]{6,20}$/`.
- `[city.js:ID_RE]` A city id must match `/^[a-z][a-z0-9-]*$/` and be in the
  known list, else the app falls back to `braga`.
- `[i18n.js:supportedLanguages]` Only `pt`, `en` and `ru`; any other value
  falls back to `pt`.
- `[buildings.js:MAX_TRIS]` Building budget is 1,500,000 triangles.
- `[tiles.js:MAX_INFLIGHT]` At most 6 tile requests in flight.
  `[tiles.js:MEM_CAP]` GPU cap 350 MB on desktop, 120 MB on mobile. A tile
  gives up after 3 errors.
- `[buildings-ms.js:constants]` At most 4 fetches at once and 1.5 ms of
  extrusion per frame.
- `[liveair.js:MAX]` At most 60 aircraft (40 on mobile).
  `[livebus.js:MAX]` At most 150 buses (80 on mobile).
- `[life.js:createLife]` Vehicle cap: 150 in lite mode, 300 on mobile, 600
  otherwise.
- `[pois.js:createPoiSigns]` At most 400 signs (120 in lite mode).
- `[guide.js:MAX_Q]` A guide question holds at most 300 characters. Source
  links must start with `https://`.
- `[discovery.js:loadHeadlines]` A news item shows only when its URL is https
  and its host is `ominho.pt`.
- `[video.js:renderVideos]` The YouTube iframe is created on click only.
- `[governor.js:feed]` Pressure stays in `0..MAX_PRESSURE`.
  `[perf-classes.js:classify]` A software GPU gives class `P`.
- `[quest-progress.js:createQuestProgress]`,
  `[game-progress.js:read, write]`, `[layers.js:createLayers]` Every storage
  access sits in try/catch; memory keeps the state when storage is blocked.
- `[streetscape.js:createStreetscape]`, `[pois.js:loadPois]` The `ready`
  promise never rejects.

### Purity

- `[layer-defs.js:header]`, `[perf-classes.js:header]` These files must stay
  DOM-free; Node scripts import them. The same holds for `geo.js`,
  `terrain.js`, `facades.js`, `road-network.js`, `road-structures.js`,
  `governor.js`, `load-status.js`, `quest-tasks.js`, `walk-collide.js`,
  `buildings-pack.js` and `discovery-state.js`, which hold no DOM code.

### Known mismatches between comments and code

- `[main.js:buildNatureLayer]` The comment says at most 2500 trees in light
  mode; the code uses 1200.
- `[models.js:header]` The comment says "all 16 are metric"; the registry
  lists 30 ids.
- `[weather.js:STATES]` The header says five states; the code has seven.
- `[game-audio.js:muted]` The header says muted until the first touch; the
  code starts with `muted = false`.
- `[search.js:flyStreet]` The comment says 100 m to 2.4 km; the code clamps
  to 25..600 units.
- `[road-network.js:createFlow]` The comment names `speedK` and `lorryShare`;
  the function does not read them.

## Side Effects

### Network

- `[city.js:loadCity]` `cities/<id>.json`.
- `[data.js:fetchJSON]` Under `CITY.data_dir`: landmarks, roads, routes,
  terrain, footprints, nature, dimensions, life, traffic-axes, story.
  `[data.js:fetchBuildings]` `buildings.bin.gz`, then `buildings.json`.
- `[buildings-ms.js]` `buildings-ms.json`, `tiles-ms/index.json`,
  `tiles-ms/<x>_<y>.json`.
- `[tiles.js:start]` `tiles/index.json`. `[tile-worker.js:getTile]`
  `tiles/<key>.json`.
- `[layers.js:loadManifest]` `layers.json`. `[pois.js:fetchPois]` `pois.json`.
  `[streetscape.js:fetchStreet]` `streetscape.json`.
  `[quest.js:preloadQuest]` `quest.json`. `[game.js:loadConfig]`
  `data/game.json`. `[livebus.js:load]` `gtfs/schedule.json`.
- Own API routes: `[guide.js:post]` `POST /api/guide`;
  `[liveair.js:poll]` `GET /api/adsb`; `[liveair.js:pump]` `GET /api/route`;
  `[discovery.js:loadHeadlines]` `GET api/news?city=braga`.
- Third parties: `[live.js:fetchWeather]` `api.open-meteo.com`;
  `[traffic-model.js:pollTomTom]` `api.tomtom.com` (only with an opt-in key);
  `[video.js]` `i.ytimg.com` thumbnails and a `youtube-nocookie.com` iframe on
  click.
- Outbound links: Google Maps directions (`ui.js`, `discovery-state.js`),
  OpenStreetMap (`discovery-state.js`), `globe.adsb.lol` (`liveair.js`),
  `portugal-3d.com` (`back-to-globe.js`).
- `[learn.js:loadData]` Only with `?learn=1` on Braga's `/play`:
  `data/learn.json` (`cache: 'no-cache'`, 5 s `AbortSignal.timeout`).
  `vercel.json` serves it with `X-Robots-Tag: noindex`.
- `[festas-store.js:loadFestasDoc]` Only with `?festas=1` on Braga:
  `data/festas.json` (`cache: 'no-cache'`), once per page.
- `[caderneta.js:open]` Only with `?festas=1`: `data/quest.json`
  (`cache: 'no-cache'`), once, on the first Caderneta open.
- `[share.js:module top level]` Registers `./sw.js` as a service worker in
  production builds.
- `[social.js:connect]` Only with `?social=1`: one WebSocket to
  `<socialUrl>/ws/<city>` or `/ws/<city>/<code>` (`ws://localhost:8787` on a
  local page, else `CITY.social.url`), opened at the first walk start; it
  sends the walker's pose (4 Hz while moving, one every 60 s while still) and
  receives the nearby walkers. Retries back off 1-30 s and stop after 6.
- `[social-voice.js:pair]` Only with `?social=1`, the mic on, and a `pair`
  from the room server: one `RTCPeerConnection` per pair (at most 6), audio
  only, ICE policy from `icePolicy` (`relay` everywhere but a local page).
  Offers, answers and candidates go as `sig` through the socket. Every call
  closes on `unpair`, at 30 m, on mic off, a walk end, 30 s hidden, and any
  socket close (`docs/specs/social-v1.md` 3g).

### Browser storage

- `localStorage` keys: `braga-language` (`i18n.js`), `braga-time` (`main.js`,
  `live.js`), `braga-fx` (`main.js`), `braga-quality`, `braga-class-last`,
  `braga-tier`, `braga-tier-probe` (`perf.js`, `seasons.js`), `braga-season`
  (`seasons.js`), `braga-weather`, `braga-live`, `<city>-live-weather`
  (`live.js`), `<city>-layers` (`layers.js`), `<city>-saved-places-v1`
  (`discovery.js`), `braga-quests-<city>` and legacy `braga-quest-<city>`
  (`quest-progress.js`), `braga-game-<city>` (`game-progress.js`),
  `braga-game-help` (`game.js`), `braga-guide-voice` (`guide.js`),
  `tomtomKey` and `tubKey` (`traffic-model.js:optInKey`; these hold
  user-supplied API keys), `braga-hud-v1` (`hud.js`, only with the HUD v2
  flag: `{ v: 1, hand: 'right' | 'left', hintSeen }`; the `braga-` prefix
  stays in every fork), `braga-street-missions-v1` (`street-missions.js`),
  `braga-learn-v1` (`learn-core.js:createStore`, only with `?learn=1`:
  `{ v: 1, items: { 'p:<id>' | 'g:<id>': { box, due, added, n, lapses } },
  errands: { <id>: { tries, passes } } }`) and `braga-learn-v1-bad` (one copy
  of a save that did not parse), `braga-festas-v1` (`festas-store.js`, the
  only owner, only with `?festas=1`: `{ v: 1, finds, stamps, quiz, daily,
  today, days }`, `docs/specs/play-mobile-v2.md` 5) and `braga-festas-v1-bad`
  (one copy of a save that did not parse). `braga-street-missions-v1` is
  `{ <mission id>: best points }`. `braga-locals-v1` (`locals-core.js`) is
  `{ v: 1, met: { <id>: yyyymmdd }, keepups, asked, told, party }`.
  `braga-scores-v1` (`scores-core.js`) is `{ v: 1, name, runs: { <game>:
  [{ n, ymd }] }, rivals: { <game>: [{ n, ymd, name }] } }`, and
  `braga-scores-key` (`scores-live.js`) is the random key of a player who
  joined the city table (`docs/specs/scores-v1.md`).
- Festas flags (`main.js:start`, `docs/specs/play-mobile-v2.md` 6.8, 11.1):
  `?festas=1` under the HUD v2 shell, Braga only, loads `festas-store.js`
  and `caderneta.js` and mounts the Caderneta (HUD menu item and tools
  button); `?unreviewed=1` opens the review gate on a public host, with the
  footer mark. `window.__braga.caderneta` is the Caderneta handle and
  `window.__braga.festas` the walk handle (`state`, `objects`, `openCard`),
  both unset without the flag. `vercel.json` serves `data/festas.json` with
  `X-Robots-Tag: noindex`.
- Learn flags (`main.js:start`, `learn.js`; `docs/specs/learn-v1.md` 1):
  `?learn=1` on Braga's `/play` loads learn (not saved); `?unreviewed=1`
  lets the review gate start on a public host, always with the "not
  reviewed" mark. `window.__braga.learn` is learn's debug handle (`state`,
  `lookup`, `candidates`, `dayNo`, `store`, `openBook`), unset without it.
  Without the HUD learn adds a capture-phase `keydown` listener on `window`
  (L opens the glossary card, Escape closes its panel) and a
  `voiceschanged` listener; `.learn-root` goes on `document.body`.
- HUD v2 flags (`main.js:start`, `docs/specs/play-mobile-v1.md` 4.4):
  `?hud=2` turns the shell on, `?hud=1` keeps today's HUD when a city sets
  `hud_default`. With the shell on, `window.__braga.hud` is the shell (null
  otherwise), `<html>` gets `data-hud` and `data-hud-any`, and the viewport
  meta gets `viewport-fit=cover` at run time.
- `sessionStorage` keys: `braga-intro` (`main.js`); `braga-social-v1`
  (`social.js`, only with `?social=1`): `{ resume: { [room]: key }, ack16,
  voice, muted[], blocked[] }` (`voice`: the voice consent of this session).

### URL and history

- `history.replaceState`: `[main.js:setHash]`, `[i18n.js:initLanguage]`,
  `[seasons.js:writeHash]`, `[traffic-model.js:optInKey]` (removes the key
  parameter from the URL), `[social.js:switchTo]` (removes `room=` when an
  invite has ended or the walker was removed).
- `[i18n.js:initLanguage]` A language change reloads the page.
  `[main.js]` A quality change that needs a rebuild reloads the page.
- Query flags read at import or creation: `facades=0` (`facades.js`),
  `ms=0|debug` (`buildings-ms.js`), `tiles=0` (`tiles.js`), `layers=`
  (`layers.js`), `keys=0` (`fly.js`), `demo`, `packed=0` (`data.js`),
  `quality=`, `perf` (`perf.js`), `ui=0`, `embed=1` (`share.js`), `city=`
  (`city.js`), `lang=` (`i18n.js`), `from=globe` (`back-to-globe.js`),
  `tomtom=` (`traffic-model.js`), `tubkey=` (`livebus.js`), `social=1`,
  `room=`, `socialUrl=` (local pages only: `prod` or
  `ws://localhost:<port>`), `stats=0` (`social.js`).

### Globals and events

- `[main.js]` Creates `window.__braga`, the shared debug object. Many modules
  write to it (`debug.life`, `debug.tiles`, `debug.ms`, `debug.pois`,
  `debug.guide`, `debug.game`, `debug.stats.*`). `debug.social` is
  `window.__braga.social` (`null` without `?social=1`; its `state` is the
  debug state of `docs/specs/social-v1.md` 11e).
- `[social.js:installSocial]` Adds a `keydown` listener on `window` before
  `main.js`'s dispatcher (Escape closes an open social panel, Enter opens the
  chat, M toggles the mic where the room allows voice) and a
  `visibilitychange` listener; only with `?social=1`.
- Window custom events: `p3d:event` (`events.js:emit`), `braga:view`
  (`ui.js:setView`; `discovery.js` listens), `braga:pois` (`pois.js`).
- `[perf.js:installGlAccounting]` Wraps `WebGL2RenderingContext.prototype`
  methods to count GPU bytes.
- `[scene.js:installAtmosphereFog]` Replaces `THREE.ShaderChunk` fog and light
  chunks and adds shared uniforms to every `THREE.ShaderLib` entry with fog.
- Module-level state other modules depend on: `CITY` (`city.js`), facade
  config (`facades.js`), `FIT_RULES` and dims (`fit.js`), model registry
  (`models.js`), `BUILDING_UNIFORMS` (`buildings.js`, clock written by
  `tiles.js`), `FOG_UNIFORMS`, `WEATHER_UNIFORMS`, `SHROUD_UNIFORMS`
  (`scene.js`), `waterUniforms` and the water clock (`water.js`), POI store
  (`pois.js`), traffic axes (`traffic-model.js`), life data (`life.js`), the
  network memo (`road-network.js`).
- Import-time effects: `back-to-globe.js` mounts its link; `share.js` adds a
  style element, sets `ui-off` and `is-embed` classes and registers the
  service worker; `i18n.js` resolves the language; `city.js` resolves the
  city id; `facades.js` reads the query string.

### DOM, timers and devices

- DOM: `main.js` and the UI modules read and write fixed element ids from
  `index.html` (for example `#scene`, `#app`, `#labels`, `#loader`, `#search`,
  `#pano`, `#lightbox`, `#cinema`, `#story`, `#callout`, `#tools-sheet`).
  Several modules append their own nodes to `document.body`: `#game`
  (`game-hud.js`), `#quest` (`quest.js`), `.walk-hud` (`walk.js`),
  `#load-status` and `#layers` (`layers-ui.js`), `#share-pop` (`share.js`),
  `.live-label` (`liveair.js`), `.perf-overlay` and `.gpu-notice` (`perf.js`),
  the guide panel (`guide.js`), `.social-root` and `.social-tags`
  (`social.js`, `social-avatars.js`, at the first walk start with
  `?social=1`).
- Body mode classes: `is-intro`, `is-cinema`, `is-story`, `is-quest`,
  `is-quest-picking`, `is-game`, `is-walk`, `is-guide-open`, `is-layers-open`,
  `is-tools-open`, `is-atmo-open`, `is-callout`, `is-search-open`,
  `is-social` (the social root exists; at 900 px or less it hides the
  compass in walk mode), `is-social-sheet` (the phone People sheet is open).
- Render loop: `[main.js:frame]` owns `requestAnimationFrame` and pauses on
  `visibilitychange`. `panorama.js` runs its own loop while open.
- Timers: `[layers-ui.js]` 250 ms interval; `[guide.js]` 800 ms interval;
  short timeouts in `ui.js`, `fly.js`, `game-hud.js`, `story.js`, `tour.js`;
  `social.js` timeouts for the welcome wait (5 s), retries, the 30 s linger
  after a walk ends and the hidden-tab close (30 s, 5 min).
- Workers: `[tiles.js:start]` creates module workers from `tile-worker.js`.
- GPU: `[scene.js:createRenderer]` creates the main WebGL renderer;
  `[panorama.js:build]` creates a second one and releases it on close; the
  layer modules create geometry, textures and materials.
- Audio and devices: `[game-audio.js]` Web Audio; `[guide.js]` speech
  synthesis and speech recognition; `[social.js:startMic]`
  `navigator.mediaDevices.getUserMedia({ audio })` and an `AudioContext`,
  only with `?social=1` and only inside a tap on the mic button (or M) after
  the voice consent sheet; the mic is off at every page load and walk start,
  and its track stops on every teardown of `docs/specs/social-v1.md` 3g;
  `[social-voice.js]` a muted `<audio>` element, a `GainNode`, a
  `PannerNode` and two `AnalyserNode`s per call; `[game.js:vibrate]` `navigator.vibrate`;
  `[panorama.js:toggleGyro]` device orientation; `[share.js]`, `[main.js]`,
  `[discovery.js]` clipboard and `navigator.share`.
- Console: modules log with a `[braga]` prefix through `console.warn` and
  `console.info`.

## Verification

- Run: `npm test`
- Run: `npm run verify`
