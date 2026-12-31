import { t, language, locale, initLanguage } from './i18n.js';
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import './style.css';
import './phone-v2.css';
import { installPhoneV2 } from './phone-v2.js';
import { startData, loadStory } from './data.js';
import { emit, setCampaign } from './events.js';
import { initCampaign } from './campaign.js';
import { attachAnalytics } from './analytics.js';
import { createProjection, METRES_PER_UNIT } from './geo.js';
import { installAtmosphereFog, createRenderer, createAtmosphere, createGround, FOG_UNIFORMS, TIMES, DEFAULT_TIME, DPR, deviceDpr } from './scene.js';
import { setWaterLite, setWaterLiteLive, seekWater, resumeWater } from './water.js';
import { initPerf, showNotice } from './perf.js';
import { netProfile, loadPhoto, PROFILES } from './net-adapt.js';
import { setAnisotropyCap } from './aniso.js';
import { CLASSES, MAX_PRESSURE, knobsFor, modeToClass } from './perf-classes.js';
import { buildRoads } from './roads.js';
import { buildNetwork } from './road-network.js';
import { PLACE_GLOW, buildLandmarks } from './landmarks.js';
import { warmStoneTextures } from './textures.js';
import { buildMonuments } from './monuments.js';
import { createFountainCover } from './fountain-cover.js';
import { createDressingOnMap } from './dressing-map.js';
import { festiveGlow, isTree, nearMarket } from './festive-light.js';
import { createGreetingBubble } from './greeting-bubble.js';
import { createFunicularNotice } from './funicular-notice.js';
import { createHourBell } from './hour-bell.js';
import { createPlaceMoments } from './place-moments.js';
import { buildWalls } from './walls.js';
import { pavedGardens, solidsOfFit, stripsOfFits, terracesOfFits } from './wall-cuts.js';
import { basinRims } from './basins.js';
import { compactGeometry, releaseOnUpload, released as releasedArrays } from './cpu-release.js';
import { buildStructures } from './structures.js';
import { buildSchools } from './schools.js';
import { buildWayside } from './wayside.js';
import { buildBuildings, buildBuildingsSteps, BUILDING_UNIFORMS, setBuildingsLite } from './buildings.js';
import { inSlices } from './slices.js';
import { createCellCuller } from './cell-runs.js';
import { WALK_LOD, WALK_FAR_U, WALK_GROUND, walkTiersU, walkCasts } from './walk-lod.js';
import { buildLand, buildNature } from './nature.js';
import { createEffects } from './effects.js';
import { createIntro } from './intro.js';
import { createInstruments } from './ui.js';
import { fitLandmark, padFor } from './fit.js';
import { liteFit, usablePre } from './fit-pre.js';
import { usableNetPre } from './network-pre.js';
import { modelCover, MASS_M } from './model-cover.js';
import { createCameraRig } from './camera.js';
import { createSkyline, createCinema } from './tour.js';
import { createUI, createLoader, placesWord, mountTool } from './ui.js';
import { createSearch, IMPORTANCE } from './search.js';
import { createDiscovery } from './discovery.js';
import { placeBehind, walkAddress, walkPlace, walkRequest } from './walk-aim.js';
import { assetUrl } from './data.js';
import { createRouteLayer, createFlyAlong } from './routes.js';
import { createPanorama } from './panorama.js';
import { LIVE_NAME } from './layer-defs.js';
import { copyText, embedded, installShare, publicUrl, SITE } from './share.js';
import { CAFE_ID, cafeHref, doorAddress } from './maria-luisa/link.js';
import { GLOBE_DOOR } from './globe/door.js';
import { IN_APP } from './app-build.js';
import { createCafeDoor } from './cafe-door.js';
import { createMapPad } from './map-pad.js';
import { readDuel } from './scores-core.js';
import { liveUrl } from './scores-live.js';
import { parseKiosk, HOME_FLY_SEC, homeDelayMs } from './kiosk-core.js';
import { installReport } from './report.js';
import { installSocial } from './social.js';
import { installLocate } from './locate.js';
import { createLife } from './life.js';
import { loadCalendar, calendarCrowdAt, mountCalendar } from './calendar.js';
import { createSeasons } from './seasons.js';
import { createFlyKeys } from './fly.js';
import { createTiles } from './tiles.js';
import { createMsBuildings } from './buildings-ms.js';
import { CITY, loadCity, applyCityShell } from './city.js';
import { loadCityModels } from './models.js';
import { setLifeData } from './life.js';
import { streetReach } from './streetscape.js';
import { setTrafficAxes } from './traffic-model.js';
import { installPois } from './pois.js';
import { createLayers } from './layers.js';
import { createLayersUI } from './layers-ui.js';
import { PLAY3_PARTS, playFlags } from './play-flags.js';
import { GAME_ICONS } from './game-list.js';
import { handoff } from './home/handoff.js';
import { CATHEDRAL_STREET, needsWholeCity, OPENING, opensHome, PHONE, startOf, STARTS } from './home/home-core.js';
import { completeFit } from './fit-codec.js';
import { createFitPool, poolSize, workerCity } from './fit-pool.js';

initLanguage();

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  || new URLSearchParams(location.search).has('reduced');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
// phones and small tablets
const MOBILE = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;

// ------------------------------------------------------------ quality class
// Light mode (classes M, S, P): the phone budgets of every module (`mobile`
// below: trees, traffic, birds, leaves, tiles and MS radius), no
// post-processing, a 1024 shadow map cast by the landmarks only, a simpler
// water shader. The class is a device class (perf-classes.js: P potato,
// S low, M medium, L high, XL ultra). perf.js scores the device and picks
// it: ?quality= beats the saved menu choice, which beats the class an
// earlier visit ended in, which beats detection. The governor (governor.js)
// then moves inside the class and, when needed, down. `TIER.tier` stays
// 'low' for the phone-budget classes and 'high' for L and XL, so the module
// budgets that read `LITE` keep their meaning. The old ?quality=low|high
// URLs and the saved braga-tier choice still work (low is class S, high L).
const perf = initPerf();
// network class (net-quality.js): the festas and pets extras start later on a weak line
const netLater = () => new Promise((r) => setTimeout(r, netProfile().extrasMs));
const TIER = { tier: perf.lite ? 'low' : 'high', reason: perf.reason, weak: perf.cls === 'S' || perf.cls === 'P', cls: perf.cls, score: perf.detected.score };
// light mode: every module gets its phone budget through `mobile`
const LITE = perf.lite;
const M = 1 / METRES_PER_UNIT; // world units per metre (as festas.js:22, walk.js:27, beam.js:7)
DPR.cap = perf.cfg.dprCap;
setAnisotropyCap(perf.cfg.aniso);
if (LITE || perf.cfg.waterLite) {
  setWaterLite(true);
  setBuildingsLite(LITE);
}

// The game page (/play, vercel.json rewrite): the same map, but it opens in
// walk mode in the first walk district, with the street missions and the
// e-scooters (street-missions.js). The map at / has none of them.
const PLAY = /^\/play\/?$/.test(location.pathname);
const params = new URLSearchParams(location.search);
const RODOVIA_LOAD_M = 700;
const VISIT_STAY_M = 25;
const { azulejo: AZULEJO_SVG, neighbours: NEIGHBOURS_SVG, passas: RAISINS_SVG, aneis: RINGS_SVG, castanhas: CHESTNUT_SVG, history: QUEST_SVG } = GAME_ICONS;
const CAFE_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.500 6h8.500v3.500a3.500 3.500 0 0 1-3.500 3.500H6a3.500 3.500 0 0 1-3.500-3.500zM11 6.800h1a1.700 1.700 0 0 1 0 3.400h-1M5.200 2.300v1.700M8.200 2.300v1.700" /></svg>';
initCampaign(window, setCampaign); // utm_* from a printed QR ride on the product events, then leave the address bar
if (PLAY && !/(^|[#&])walk(=|&|$)/.test(location.hash.slice(1))) history.replaceState(null, '', `${location.pathname}${location.search}#walk`);

// Exposed for tests and debugging: renderer.info, ready flags, flight count.
const debug = (window.__braga = { ready: false, flights: 0, dataStatus: null, play: PLAY });
debug.tier = { ...TIER, dprCap: DPR.cap };
// Load phases in ms since navigation (docs/perf, /tmp/perf/measure.mjs)
debug.timing = {};
let stopBoot = null; // set while the boot view runs (start)
// without WebGL: the text version of the history routes (scripts/route-pages.mjs)
const textRoutes = () => CITY.id === 'braga' && { href: `/route/${language === 'pt' ? '' : `${language}/`}`, text: t('Текстовая версия исторических маршрутов') };
const mark = (name) => {
  debug.timing[name] = Math.round(performance.now());
};

async function start() {
  // the opening flight (makeIntro) starts with the boot view; the rig
  // takes the camera when it ends (introDoneHook, set once the rig exists)
  let intro = null;
  let introDoneHook = null;
  const loader = createLoader();
  if (!perf.caps.webgl2) {
    // three.js needs WebGL 2: say so plainly instead of a blank page
    loader.done();
    showNotice(t('Нужен WebGL 2'), t('Этот браузер или видеокарта не поддерживает WebGL 2, поэтому 3D-карта здесь не откроется. Попробуйте свежий Chrome, Firefox, Edge или Safari на другом устройстве.'), { link: textRoutes() });
    return;
  }
  loader.set(0.08, t('Загружаем данные'));

  const flags = playFlags(CITY, params, PLAY);
  const play3 = flags.parts;
  const RODOVIA = flags.rodovia;
  if (flags.unknown.length) console.warn(`[braga] play3: unknown part in "${params.get('play3')}" (known: ${PLAY3_PARTS.join(', ')})`);
  const textGate = { dev: import.meta.env.DEV === true, host: location.hostname, params, open: CITY.show_unreviewed === true };
  let hud = null;
  if (flags.hud) {
    // safe areas come alive on iOS (3.8); phase 4 moves this into index.html
    const meta = document.querySelector('meta[name=viewport]');
    if (meta && !/viewport-fit/.test(meta.content)) meta.content += ', viewport-fit=cover';
    try {
      const { createHud } = await import('./hud.js');
      hud = createHud({ reducedMotion });
    } catch {
      hud = null; // the chunk failed to load: today's HUD
    }
  }
  debug.hud = hud;
  const LEARN = flags.learn && (!!hud || params.get('learn') === '1');
  const FESTAS = !!hud && flags.festas;
  const MOCHILA = !!hud && flags.mochila;
  let festas = null, festasLoad = null, festasDocLoad = null, cadernetaLoad = null;
  let mochila = null, mochilaLoad = null;
  // play v3: the seasonal dressing (src/dressing.js), a lazy chunk on the
  // first walk entry; __braga.play3 exists only with the flag
  let dressing = null, dressingLoad = null, fountainCover = null, fountainCovered = false, carousel = null, ferris = null, dressingModels = null, oneTree = null;
  // play v3, part mochila, Phase 4: the postcard tick (src/play3-walk.js) and its burst, which is
  // createGameVfx (src/game-vfx.js) loaded outside the gate of the part (P4-D1, P4-D17)
  let mochilaDocLoad = null, play3Walk = null, play3WalkLoad = null, vfxLoad = null, vfxMod = null, play3Vfx = null, walkEntries = 0;
  const ensureVfx = () => { // idle and hidden: points.visible is false until a burst
    if (!vfxMod || reducedMotion) return false;
    if (!play3Vfx) { play3Vfx = vfxMod.createGameVfx({ scene, scale: M }); play3Vfx.points.name = 'play3-burst'; play3Vfx.points.castShadow = play3Vfx.points.receiveShadow = false; }
    return true;
  };
  const burstAt = (x, y, z, yaw) => { // false until the chunk is in, and on any throw: the grant is already saved, said and emitted
    try {
      if (!ensureVfx()) return false;
      play3Vfx.burst(x, y, z, { count: LITE ? 20 : 40, color: 0xf2c14e, aim: yaw - Math.PI / 2, cone: Math.PI / 3 });
      return true;
    } catch (e) { console.warn('[braga] play3 burst off', e); return false; }
  };
  const loadVfx = () => { // fire and forget: nothing awaits it, nothing gates on it
    if (vfxLoad || reducedMotion) return;
    vfxLoad = import('./game-vfx.js').then((m) => { vfxMod = m; ensureVfx(); }).catch(() => null);
  };
  // play v3, part pets (src/pets.js): twenty fixed residents, one draw call; the doc serves the Mochila too
  let pets = null, petsLoad = null, petsDocLoad = null;
  const loadPetsDoc = () => (petsDocLoad ||= fetch(assetUrl('data/pets.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  // the program is built with the real scene so the first frame with a pet does not stall; counts pets-v1 programs only
  const compilePets = () => { const before = renderer.info.programs.length; renderer.compile(scene, camera); debug.petsCompile = { before, after: renderer.info.programs.length }; return renderer.info.programs.filter((p) => p.cacheKey.includes('pets-v1')).length; };
  // shared helper of the later parts (D25): fails closed, true until the dressing exists;
  // dressing.quietNear arrives in Phase 7 and gives false while no quiet set is in the data
  // eslint-disable-next-line no-unused-vars
  const quietNear = (x, z) => (dressing ? dressing.quietNear?.(x, z) ?? false : true);
  if (play3.size) {
    debug.play3 = {
      get dressing() { return dressing; },
      get carousel() { return carousel; },
      get ferris() { return ferris; },
      get models() { return dressingModels; },
      get oneTree() { return oneTree; },
      get mochila() { return mochila; },
      get walk() { return play3Walk; },
      get burst() { return play3Vfx?.points ?? null; },
      get pets() { return pets; },
      get draw() {
        const d = dressing?.state.draw, p = pets?.state.draw;
        return { calls: (d?.calls ?? 0) + (p?.calls ?? 0) + (play3Vfx?.points.visible ? 1 : 0), tris: (d?.tris ?? 0) + (p?.tris ?? 0) };
      },
    };
  }
  const festasEmit = (name, d) => emit(name, { city: CITY.id, route: d.set ?? d.daily ?? null, stop: d.find ?? null, attempt: d.attempt ?? null, type: d.type ?? null, lang: language });
  const festasNow = () => new Date(); // the wall clock, never the scene clock (6.6)

  mark('start');
  const stoneWarm = warmStoneTextures(); // 0.5 s of pure arithmetic: off the main thread
  // The optional layers (layer-defs.js, from lisboa-3d): ?layers= > the
  // saved choice > the device class default. A layer that is off is never
  // fetched; the Layers panel (layers-ui.js) switches them later without a
  // reload. The core (and pois.json, below) always loads.
  const layers = createLayers({ cls: perf.cls, cityId: CITY.id });
  debug.layers = layers;
  debug.buildingClock = () => BUILDING_UNIFORMS.uClock.value; // check-layers: the MS fade clock runs
  // the history routes (quest.js, data/quest.json): a lazy chunk, made on
  // the first #quest or menu click; Braga's data only. A #quest deep link
  // fetches the chunk and the route data now, beside the map's data, and
  // opens the route's card as soon as the landmarks exist (below): the card
  // is HTML over the canvas and does not wait for the rest of the city.
  let quest = null;
  let questLoad = null;
  const hasQuest = CITY.id === 'braga'; // data/quest.json exists for Braga only
  const questChunk = hasQuest && /(^|[#&])quest(=|&|$)/.test(location.hash) ? import('./quest.js') : null;
  questChunk?.then((m) => m.preloadQuest()).catch(() => {}); // a failure shows when the route opens
  // the calendar of traditions and events (calendar.js, <data dir>/calendar.json):
  // one fetch once the city is known; it never rejects. The festival crowd
  // (streetscape.js, through createLife) and the "In the city" tool read it.
  const calendarLoad = loadCalendar();
  debug.calendar = { entries: [], crowdAt: calendarCrowdAt };
  calendarLoad.then((e) => { debug.calendar.entries = e; });
  // __braga.pois (pois.js): the POI list with opening hours, for the search
  // and the Discovery panel (core in Braga, whatever the layer choice)
  installPois(debug);
  const mapParams = new URLSearchParams(location.search);
  const cafe = CITY.id === 'braga' && !embedded && !mapParams.has('kiosk') && mapParams.get('edit') !== 'route' ? {
    id: CAFE_ID, kind: 'cafe', name: 'Maria Luísa', lat: 41.5490233, lon: -8.4212293,
    opening_hours: 'Mo-Su 09:30-19:00', address: 'Rua do Raio 355',
    source: 'https://goodcup.coffee/cafe/maria-luisa-braga', checked: '2026-12-14',
  } : null;
  if (cafe) debug.pois.list.push(cafe);
  // Stage 4: the ground, the fits and the pads need the core files only; the
  // roads and the rest download while they are built (data.js startData).
  // ?early=0 waits for everything first, as before.
  const earlyData = new URLSearchParams(location.search).get('early') !== '0' && !!CITY.origin;
  const dataLoad = startData(() => loader.set(0.35, t('Данные получены')));
  // The renderer and the sky need no data: they are made while the core
  // downloads (the CPU is idle then).
  // the shared height fog replaces the stock chunks before any shader exists
  installAtmosphereFog();
  const canvas = document.getElementById('scene');
  const renderer = createRenderer(canvas, { phone: perf.caps.mobile });
  const scene = new THREE.Scene();
  // near follows the orbit distance in the render loop (0.5 .. 6 units)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 16000);
  debug.renderer = renderer;
  debug.scene = scene;
  debug.camera = camera;

  const atmosphere = createAtmosphere(renderer, scene, { reducedMotion, shadowSize: perf.cfg.shadow || 1024 });
  if (!perf.cfg.shadow) atmosphere.sun.castShadow = false; // class P: no shadow pass at all
  debug.atmosphere = atmosphere;
  // the warm fill of a lit Natal square: an ambient light that stays in the scene at intensity 0 (so no shader
  // recompiles when it turns on), lifted by night near the lit tree, stalls and rides
  const warmFill = new THREE.AmbientLight(0xffb86b, 0);
  let marketIsOn = false;
  scene.add(warmFill);

  mark('atmosphere');
  let loaded = await (earlyData ? dataLoad.core : dataLoad.all);
  mark('data');
  // data.js returns landmarks and routes already localized
  const { landmarks, terrain: terrainData, footprints } = loaded;
  if (!landmarks.length) loader.set(0.4, `${CITY.name[language] || CITY.name.en}: ${t('пока без достопримечательностей')}`);
  await nextFrame();

  // walk districts (cities/<id>.json): a fine ground grid under their streets (terrain.js)
  const proj = createProjection(earlyData ? CITY.origin : loaded.roads.origin, earlyData ? CITY.core_bbox : loaded.roads.bbox, landmarks, terrainData && { ...terrainData, walkDistricts: CITY.walk_districts || [] });
  const { project, heightAt, terrain } = proj;
  debug.projection = { S: proj.S, metresPerUnit: METRES_PER_UNIT, terrain: terrain.source, datum: +terrain.datum.toFixed(1) };
  debug.heightAt = heightAt;
  debug.project = project;

  // ------------------------------------------------------------ boot view
  // Progressive start: the sky, the terrain and one gold pin per landmark
  // are drawn (and the intro flies) before the heavy layers exist. The
  // ground is built on the raw DEM first; the landmark pads are patched in
  // once the fits are done (ground.userData.applyPads, scene.js).
  // __braga.ready still means "fully built and interactive".
  loader.set(0.45, t('Строим рельеф'));
  const tb = terrain.bounds;
  const STREET_HOUSES_M = 1450;
  const STREET_LAND_MARGIN = 100;
  const WALK_NEAR_M = 300;
  const ROAD_DETAIL_M = 300;
  const BEHIND_PICTURE_MS = 60000;
  const wantsWalk = /(^|[#&])walk(=|&|$)/.test(location.hash);
  const homeStart = handoff.start && startOf(handoff.start);
  const phoneMap = perf.caps.mobile && !wantsWalk;
  if (wantsWalk) import('./walk.js').catch(() => {});
  if (homeStart?.park) Promise.all([import('./rodovia.js'), import('./rodovia-play.js')]).catch(() => {});
  const startD = PLAY ? CITY.walk_districts?.[0] : null;
  const backAtDoor = !!cafe && new URLSearchParams(location.hash.slice(1)).get('walk') === CAFE_ID;
  const showsWholeCity = /(^|[#&])(route|story|cinema|game|quest)(=|&|$)/.test(location.hash);
  const linkedLandmark = phoneMap && landmarks.find(({ id }) => id === new URLSearchParams(location.hash.slice(1)).get('place'));
  const linked = linkedLandmark || walkPlace(new URLSearchParams(location.hash.slice(1)).get('walk'), CITY.core_bbox);
  const startAt = backAtDoor ? project(cafe.lat, cafe.lon) : linked ? project(linked.lat, linked.lon) : startD?.start ? project(startD.start[0], startD.start[1]) : phoneMap ? { x: OPENING.look[0], z: OPENING.look[2] } : handoff.start?.kind === 'walk' ? { x: CATHEDRAL_STREET.look[0], z: CATHEDRAL_STREET.look[2] } : { x: 0, z: 0 };
  const pavedCentre = Array.isArray(CITY.ms_centre) ? project(...CITY.ms_centre) : { x: 0, z: 0 };
  const streetFirst = wantsWalk && Math.hypot(startAt.x - pavedCentre.x, startAt.z - pavedCentre.z) < streetReach(LITE);
  const nearAt = streetFirst ? pavedCentre : startAt;
  const nearM = streetFirst ? STREET_HOUSES_M : homeStart?.nearM ?? (wantsWalk ? WALK_NEAR_M : phoneMap && !showsWholeCity ? STARTS.map.nearM : Infinity);
  const aoLate = perf.caps.mobile;
  const ground = createGround(terrain, aoLate ? { aoNear: { x: startAt.x, z: startAt.z, r: 1000 * proj.S }, coarse: { x: startAt.x, z: startAt.z, r: 2500 * proj.S } } : {});
  scene.add(ground);
  // light mode: only the landmarks cast shadows; the hill-shadow proxy goes
  const groundShadow = ground.getObjectByName('ground-shadow');
  if (LITE && groundShadow) groundShadow.visible = false;
  mark('ground');
  // beyond the DEM rectangle the land fades into the haze
  Object.assign(FOG_UNIFORMS.fogRect.value, { x: terrain.bounds.x0, y: terrain.bounds.zN, z: terrain.bounds.x1, w: terrain.bounds.zS });

  // the landmark positions before the fits: the centre of the OSM outline's
  // box (the fit's pivot), else the point itself
  const bootPts = landmarks.map((l) => {
    const o = footprints?.[l.id]?.outline;
    if (o?.length) {
      const p = o.map((q) => project(q[0], q[1]));
      const x = (Math.min(...p.map((v) => v.x)) + Math.max(...p.map((v) => v.x))) / 2;
      const z = (Math.min(...p.map((v) => v.z)) + Math.max(...p.map((v) => v.z))) / 2;
      return { id: l.id, x, z };
    }
    const c = project(l.lat, l.lon);
    return { id: l.id, x: c.x, z: c.z };
  });
  const home = homeFrom(bootPts);
  const fromHome = { map: OPENING, walk: CATHEDRAL_STREET }[handoff.start?.kind];
  const opening = fromHome ? { position: new THREE.Vector3(...fromHome.eye), target: new THREE.Vector3(...fromHome.look) } : home;
  camera.position.copy(opening.position);
  camera.lookAt(opening.target);
  const boot = createBootView(bootPts);
  intro = makeIntro();
  boot.start();
  // a build step that throws later stops the boot view (see the .catch below)
  stopBoot = () => {
    boot.stop();
    intro?.skip();
  };

  // Fit every landmark to its footprint: the fits level the ground under
  // them (terrain pads), and everything after reads that ground. Yield
  // every ~60 ms, so the boot view keeps drawing.
  const fits = [];
  const fitCtx = { project, rawAt: terrain.rawAt, heightAt: terrain.heightAt, footprints };
  const preFits = usablePre(loaded.fits, typeof __FITS_V__ === 'string' ? __FITS_V__ : '');
  const nearFirst = !!preFits && landmarks.every((l) => preFits[l.id]);
  const openFitPool = () => createFitPool({
    size: poolSize(perf.caps.cores),
    setUp: workerCity({ city: CITY, dims: loaded.dims, terrain: terrainData, footprints, landmarks }),
  });
  let fitPool = nearFirst ? openFitPool() : null;
  const closeFitPool = () => {
    fitPool?.close();
    fitPool = null;
  };
  debug.nearFirst = nearFirst;
  debug.startAt = startAt;
  debug.fitMs = {}; // per landmark: where the boot time goes (?perf=1, checks)
  if (nearFirst) {
    // a model fitted late must see the ground the early ones saw: no pads
    fitCtx.heightAt = terrain.heightAtNoPads;
    for (const l of landmarks) fits.push(liteFit(l, fitCtx, preFits[l.id]));
    await nextFrame(); // the boot view draws its first frame (the legacy loop yields too)
  } else {
    let tYield = performance.now();
    for (const l of landmarks) {
      const t0 = performance.now();
      fits.push(fitLandmark(l, fitCtx));
      debug.fitMs[l.id] = +(performance.now() - t0).toFixed(1);
      if (performance.now() - tYield > 60) {
        await nextFrame();
        tYield = performance.now();
      }
    }
  }
  mark('fits');
  const rodoviaCore = RODOVIA ? await import('./rodovia-core.js') : null;
  const rodoviaZone = rodoviaCore?.createZone(project, proj.S) ?? null;
  if (rodoviaZone) terrain.addPad(rodoviaZone.pad);
  for (const f of fits) if (!f.fallback) terrain.addPad(padFor(f));
  ground.userData.applyPads();
  mark('pads');

  const nearU = nearM * proj.S;
  const boxDist = (b) => Math.hypot(Math.max(b.min.x - nearAt.x, 0, nearAt.x - b.max.x), Math.max(b.min.z - nearAt.z, 0, nearAt.z - b.max.z));
  const lateFits = []; // landmark indices still lite, nearest first
  const nearFits = [];
  const LONGEST_FIT_MS = 20000;
  const buildFit = async (i) => {
    const t0 = performance.now();
    let slow;
    try {
      const late = new Promise((_, reject) => { slow = setTimeout(reject, LONGEST_FIT_MS, new Error('a landmark worker is too slow')); });
      fits[i] = completeFit(fits[i], await Promise.race([fitPool.build(i), late]));
    } catch (e) {
      console.info(`[braga] ${landmarks[i].id} is built on the page: ${e.message}`);
      fits[i] = fitLandmark(landmarks[i], fitCtx);
    } finally {
      clearTimeout(slow);
    }
    debug.fitMs[landmarks[i].id] = +(performance.now() - t0).toFixed(1);
  };
  if (nearFirst) {
    const byDistance = fits.map((f, i) => ({ i, away: boxDist(f.box) })).sort((a, b) => a.away - b.away);
    for (const { i, away } of byDistance) {
      const late = away > nearU;
      (late ? lateFits : nearFits).push(i);
      if (!late || !homeStart?.park) fitPool.build(i);
    }
  }
  const planOf = (f) => ({
    ...f.plan,
    id: f.id,
    box: { x0: f.box.min.x, x1: f.box.max.x, z0: f.box.min.z, z1: f.box.max.z }, // the whole model
    cover: modelCover(f.geometry.attributes.position.array, f.geometry.index?.array ?? null, f.pivot, heightAt, MASS_M / METRES_PER_UNIT),
  });
  const planned = (f) => !f.lite && !f.fallback && footprints?.[f.id]?.exclude_outline !== false;

  // the rest of the data (roads, buildings, nature, tables)
  if (earlyData) loaded = await dataLoad.all;
  if (rodoviaZone) loaded = { ...rodoviaCore.clearCity(loaded, rodoviaZone, project), netPre: CITY.rodovia_default === true ? loaded.netPre : null };
  mark('dataAll');
  const { routes, roads, status, buildings } = loaded;
  debug.dataStatus = status;
  setLifeData(loaded.life);
  setTrafficAxes(loaded.trafficAxes);
  if (earlyData && (roads.origin.lat !== CITY.origin.lat || roads.origin.lon !== CITY.origin.lon)) {
    // the early projection used the city file's origin: it must be the roads' own
    const u = new URL(location.href);
    u.searchParams.set('early', '0');
    location.replace(u.href);
    throw new Error('roads.json origin differs from the city origin; reloading without ?early');
  }
  loader.set(0.6, t('Прокладываем улицы'));
  await nextFrame();
  roads.netPre = usableNetPre(loaded.netPre, typeof __NET_V__ === 'string' ? __NET_V__ : '');
  buildNetwork(roads, project, heightAt); // memoized: buildRoads reads the same network
  mark('network');
  const detailLate = nearFirst && perf.caps.mobile;
  const roadLayer = buildRoads(roads, project, heightAt, { waterRibbon: !loaded.nature, lite: LITE, detailNear: detailLate ? { x: startAt.x, z: startAt.z, r: Math.min(nearM, ROAD_DETAIL_M) * proj.S } : null });
  scene.add(roadLayer.group);
  if (perf.caps.mobile) compactGeometry(roadLayer.group); // phones: smaller vertex formats
  // The glowing road lines and the gold outlines of the places belong to
  // the map view. From the street they hang in the air, so walk mode hides
  // them. The water line and the tunnel hint keep their own rule (roads.js:
  // setWaterLine, setViewDistance).
  const mapLines = (on) => {
    marks.outlineMaterial.visible = on;
    for (const o of roadLayer.group.children) {
      if (o.isLineSegments2 && o.name !== 'road-water' && o.name !== 'road-tunnel-hint') o.visible = on;
    }
  };
  debug.roadSegments = roadLayer.counts;
  debug.roadCells = () => roadLayer.cellStats; // per object: cells, runs, drawn of total
  // The road layer's city-wide meshes draw only their cells in view
  // (cell-runs.js): right before each render, with this frame's camera and
  // shadow camera (three.js would update both inside render, too late here).
  let groundCells = null;
  function cullCells() {
    camera.updateMatrixWorld();
    const sun = atmosphere.sun;
    let shadowCam = null;
    if (sun?.castShadow && renderer.shadowMap.enabled) {
      // the sun follows the focus: this frame's position, not the last one's
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      shadowCam = sun.shadow.camera;
    }
    if (!groundCells) {
      groundCells = createCellCuller();
      groundCells.add(ground, { maxRuns: 5, gapShare: 0.03, liveCells: () => ground.userData.cells });
      debug.groundCells = () => groundCells.stats[0];
      debug.cullCells = cullCells;
    }
    groundCells.update(camera);
    dressingModels?.cull(camera);
    carousel?.cull(camera);
    roadLayer.updateCells(camera, shadowCam);
    walls.updateCells(camera, shadowCam);
    schools?.updateCells(camera);
    life?.street?.updateCells(camera);
  }
  mark('roads');

  loader.set(0.72, t('Возводим здания'));
  await nextFrame();
  const outlines = landmarks.map((l) => footprints?.[l.id]?.outline?.map((q) => project(q[0], q[1])) ?? null);
  const keepClear = [...outlines.filter(Boolean), ...(rodoviaZone ? [rodoviaZone.outline] : [])];
  // the pools of a landmark (its OSM water parts, a fountain basin): the
  // walker and the crowd keep out of them, also on an open square
  const pools = landmarks.map((l) => (footprints?.[l.id]?.parts || []).filter((p) => p.tag === 'water' && p.pts?.length > 2).map((p) => p.pts.map((q) => project(q[0], q[1]))));
  // the buildings a landmark model draws outside its outline (the second
  // site of a school): solid for the walker too. Only the parts traced for
  // the model (`synth`, no OSM building behind them), which the model draws
  // by construction; an OSM part outside an outline only when
  // cities/<id>.json walk_solid_parts lists it (checked: the model draws a
  // mass there, braga-059); the others stay walkable.
  const SOLID_PART = new Set(['building', 'church', 'tower']);
  const solidOsm = CITY.walk_solid_parts || {};
  const inOutline = (x, z, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const partSolids = landmarks.map((l, i) => {
    const o = outlines[i];
    if (!o) return [];
    return (footprints?.[l.id]?.parts || [])
      .filter((p) => SOLID_PART.has(p.tag) && ((p.synth && !p.osm) || solidOsm[l.id]?.includes(p.osm)) && p.closed !== false && p.pts?.length > 2)
      .map((p) => p.pts.map((q) => project(q[0], q[1])))
      .filter((poly) => {
        let cx = 0;
        let cz = 0;
        for (const q of poly) {
          cx += q.x / poly.length;
          cz += q.z / poly.length;
        }
        return !inOutline(cx, cz, o);
      });
  });
  // The plan of a landmark is the box of its model: a house whose centre
  // lies in it is left to the model. An open site (a square, a garden, the
  // avenue: footprints `exclude_outline: false`) is no box: its model is the
  // ground and the trees, and its box takes in the fronts of the houses
  // around it (the whole south row of the Avenida Central). There the
  // outline alone masks.
  // The box is larger than the model: a house in a corner of the box that
  // the model does not stand over is drawn (plan.cover, model-cover.js).
  // (nearFirst: only the models built so far have a cover; a landmark still
  // lite has no box in the near circle, so no house there is masked by it)
  for (const i of nearFits) await buildFit(i);
  if (homeStart?.park) closeFitPool();
  mark('nearFits');
  const buildingPlans = fits.filter(planned).map(planOf);
  debug.buildingPlans = buildingPlans; // checks: which house a model box masks, and why
  const city = buildBuildings(buildings, project, heightAt, {
    outlines: keepClear,
    plans: buildingPlans,
  }, loaded.passages, nearFirst && nearU < Infinity ? { region: { x: nearAt.x, z: nearAt.z, r0: 0, r1: nearU } } : {});
  scene.add(city.group);
  debug.buildings = city.stats;
  debug.footprints = city.footprints; // outlines in world units (checks measure how a house meets the ground)
  mark('buildings');

  // during a history route a label click is a find-on-map pick (quest.js)
  await stoneWarm; // the stone pixels, built in a worker since the start
  const marks = buildLandmarks(landmarks, fits, heightAt, outlines, (i) => (routeEditor?.active ? routeEditor.addLandmark(landmarks[i].id) : quest?.active ? quest.mapPick(i) : select(i)));
  scene.add(marks.group);
  // small models that are not landmarks (the Fonte do Pelicano): the walker
  // and the crowd keep out of their plans, as out of a house
  const monuments = buildMonuments({ list: CITY.monuments || [], project, heightAt, material: marks.material });
  scene.add(monuments.group);
  debug.monuments = monuments.items;
  // the free-standing walls (data/walls.json): granite in the stone
  // material; the walker and the crowd keep out of them, as out of a house
  const rims = basinRims(loaded.nature?.areas, { project, heightAt, ids: CITY.basin_rims });
  const walls = buildWalls(loaded.walls, { project, heightAt, material: marks.material, pieceM: LITE ? 16 : 8, rims, ownGround: stripsOfFits(fits, 1 / METRES_PER_UNIT) });
  scene.add(walls.group);
  debug.walls = walls;
  // the school grounds (data/schools.json): yards, pitches, covered yards,
  // fences, in the same material; the yard keeps off the buildings, the
  // landmarks and nature's green areas
  // (nearFirst: after the first full frame, once every house exists: the
  // yards keep off them)
  let schools = null;
  const makeSchools = async () => {
    schools = await inSlices(buildSchools(loaded.schools, {
      project,
      heightAt,
      material: marks.material,
      nature: loaded.nature,
      holes: [...city.footprints, ...keepClear],
      lite: !!perf.caps.mobile,
    }));
    scene.add(schools.group);
    debug.schools = schools;
  };
  if (!nearFirst) await makeSchools();
  // phones: the CPU copy of the geometry nothing reads again goes after upload
  // (the walker reads the roads, the ground and the landmark models: those stay)
  const lightenForPhone = () => {
    if (!perf.caps.mobile) return;
    const t0 = performance.now();
    const roots = [city.group, walls.group, schools?.group, marks.group].filter(Boolean);
    for (const g of roots) compactGeometry(g);
    for (const g of roots) if (g !== marks.group) releaseOnUpload(g);
    debug.phoneGeoMs = +((debug.phoneGeoMs || 0) + performance.now() - t0).toFixed(1);
    debug.releasedArrays = releasedArrays; // how many CPU copies upload has freed so far
  };
  lightenForPhone();
  // the wayside crosses and shrines (data/churches.json), same material
  const wayside = buildWayside(loaded.churches, { project, heightAt, material: marks.material });
  scene.add(wayside.group);
  debug.wayside = wayside;
  // masts, chimneys, towers, tanks, memorials (data/structures.json)
  const structures = buildStructures(loaded.structures, { project, heightAt, material: marks.material });
  scene.add(structures.group);
  debug.structures = structures.stats;
  const extraPolys = [...monuments.polys, ...walls.polys, ...structures.polys, ...(roadLayer.polys || [])];
  // the walker and the crowd pass under a raised building (src/passages.js)
  const citySolids = city.solids || city.footprints;
  const solidPolys = nearFirst || extraPolys.length ? [...citySolids, ...extraPolys] : citySolids; // nearFirst: the far houses join later
  debug.landmarks = marks.items.map((it) => ({
    id: it.data.id,
    type: it.type,
    size_m: [+it.fit.sizeM.long.toFixed(1), +it.fit.sizeM.short.toFixed(1), +it.fit.sizeM.height.toFixed(1)],
    bearing: +it.fit.target.bearing.toFixed(1),
    front: +it.fit.frontDeg.toFixed(1),
    uniform: it.fit.uniform,
    height_source: it.fit.heightSource,
    x: +it.x.toFixed(1),
    z: +it.z.toFixed(1),
    base: +it.base.toFixed(2),
    top: +it.top.toFixed(2),
    plan: it.fit.fallback ? null : it.fit.plan, // the building mask rectangle (world units)
  }));

  mark('landmarks');

  let wantWholeCity;
  const wholeCityWanted = new Promise((resolve) => { wantWholeCity = resolve; });
  let streetIsLaid;
  const streetLaid = new Promise((resolve) => { streetIsLaid = resolve; });
  if (!handoff.start) (streetFirst ? streetLaid : Promise.resolve()).then(wantWholeCity);
  else if (needsWholeCity(handoff.start)) wantWholeCity();
  const finishCity = async () => {
    // one task per piece: the browser draws a frame between two pieces (an
    // idle callback waited too long: ready came 1.5 s later on a desktop)
    const idle = () => new Promise((r) => setTimeout(r, 0));
    try {
      await wholeCityWanted;
      mark('wholeCity');
      if (lateFits.length) fitPool ??= openFitPool();
      for (const i of lateFits) fitPool.build(i);
      for (const i of lateFits) {
        await idle();
        await buildFit(i);
        marks.upgrade(i, fits[i]);
        lightenForPhone(); // before the first frame that draws it: a buffer uploaded already keeps its CPU copy
      }
      closeFitPool();
      mark('lateFits');
      const plans = fits.filter(planned).map(planOf);
      buildingPlans.splice(0, buildingPlans.length, ...plans);
      let r0 = nearU;
      // two rings: every ring splits the 1 km tiles it crosses into one more mesh (draw call)
      for (const m of [900, Infinity]) {
        if (m * proj.S <= r0) continue;
        await idle();
        const before = city.solids.length;
        await inSlices(buildBuildingsSteps(buildings, project, heightAt, { outlines: keepClear, plans }, loaded.passages, { region: { x: nearAt.x, z: nearAt.z, r0, r1: m * proj.S }, into: city }));
        lightenForPhone();
        const added = city.solids.slice(before);
        for (const p of added) solidPolys.push(p);
        walk?.addSolids?.(added);
        r0 = m * proj.S;
      }
      mark('lateBuildings');
      if (detailLate) {
        await idle();
        roadLayer.finishDetail((ms) => ms.forEach((m) => compactGeometry(m)));
        mark('lateRoadDetail');
      }
      await idle();
      await makeSchools();
      lightenForPhone();
      mark('farDone');
    } catch (e) {
      closeFitPool();
      console.error('[braga] the far city failed', e);
    }
  };
  let farDone = Promise.resolve();

  // #quest deep link: the route's card opens now, over the boot view. Its
  // camera flights, the UI hooks and the skyline come with attach() once the
  // UI is built (after ensureQuest below); until then the card reads and
  // answers (a find-on-map task takes its answer from the card's list). If
  // the chunk is late, the usual path (applyHash) opens the route instead.
  let questEarly = !!questChunk;
  questChunk
    ?.then(({ createQuest }) => {
      if (quest || !questEarly) return;
      const id = new URLSearchParams(location.hash.replace(/^#/, '')).get('quest');
      quest = createQuest({
        camera,
        items: marks.items,
        home,
        reducedMotion,
        city: CITY.id || 'braga',
        atmosphere,
        getLife: () => null,
        setTime: (name) => atmosphere.setTime(name, { animate: !reducedMotion }),
        onExit: () => history.replaceState(null, '', location.pathname + location.search),
        onError: (e) => console.warn('[braga] the history route could not open early', e),
      });
      debug.quest = quest;
      mark('questEarly');
      return quest.start(() => questEarly, id).then(() => quest.active && mark('questOpen'));
    })
    .catch(() => {});
  // Braga builds the rest of the scene and the UI in one task from here to
  // the first full frame: give the card (when its chunk and data are in)
  // the chance to open and paint first. Two frames: the card is made in the
  // first yield and painted at the end of the first frame.
  if (questChunk) {
    await nextFrame();
    await nextFrame();
  }
  // Woods, parks and water from OSM, the streamed tiles around the core, and
  // life and the seasons on top: built after the first full frame, when the
  // browser is idle (deferLayers below). Until then they are null.
  let nature = null;
  let places = null;
  let tiles = null;
  let life = null;
  let seasons = null;
  // play v3 (D12): the scene clock, the one the crowd uses: the Lisbon date of
  // live.now() and the hour the scene shows (the live hour, else the preset's).
  // null until the traffic model exists; the dressing then shows nothing.
  const sceneClock = () => {
    const c = life?.model?.clock, s = life?.model?.state;
    return c && s ? { ymd: c.ymd, hour: s.hour } : null;
  };
  // the calendar (calendar.js): a running "Go there" visit ({ time, debugTime },
  // section 4.3 of docs/specs/calendar.md), the panel handle, the guide handle
  let visit = null;
  let cal = null;
  let guide = null;
  Object.defineProperty(debug.calendar, 'visit', { get: () => (visit ? { ...visit } : null) });
  const coreRect = { x0: tb.x0, zN: tb.zN, x1: tb.x1, zS: tb.zS };
  let streetLand = null;
  async function buildStreetLand() {
    const around = { ...pavedCentre, r: streetReach(LITE) + STREET_LAND_MARGIN };
    if (loaded.nature?.areas) streetLand = await inSlices(buildLand({ data: loaded.nature, project, rect: coreRect, around }));
  }
  async function buildNatureLayer() {
    // Trees keep off streets, buildings, water and every landmark
    // (outline, fitted plan and model box).
    nature = await inSlices(buildNature({
      data: loaded.nature,
      project,
      heightAt,
      rect: coreRect,
      roads,
      buildings: city.footprints,
      avoid: {
        outlines: keepClear,
        plans: fits.filter((f) => !f.fallback).map((f) => f.plan),
        boxes: marks.items.map((it) => it.realBox || it.box).filter(Boolean),
      },
      // light mode: at most 2500 tree clumps in all, core and streamed tiles
      budget: LITE ? 1200 : 5000,
      streamCap: LITE ? 1000 : undefined,
      mobile: LITE,
    }));
    scene.add(nature.group);
    if (nature.landcover) ground.userData.setLandcover(nature.landcover, nature.landRect);
    debug.nature = nature.stats;
    debug.waterRings = nature.waterRings;
    // seek-safe water clock: cinema / story scrubbing and deterministic shots
    debug.water = { seek: seekWater, resume: resumeWater };
    nature.setNearRadius(perf.knobs.natureNearM);
    mark('nature');
    // the city around the core, streamed in once the core is on screen
    // (tiles.js); only when its layer is on
    if (layers.on('ring')) startRing();
  }
  // The ring needs nature (its land cover and stream trees): a switch-on
  // before nature exists waits for buildNatureLayer.
  function startRing() {
    if (tiles || !nature) return;
    tiles = createTiles({ renderer, scene, camera, terrain, heightAt, proj, roadLayer, nature, ground, mobile: LITE, debug });
    tiles.setBudgetScale(perf.knobs.radius); // the governor's current radius
    if (WALK_LOD.on) tiles.setWalkProfile(walkTiersU()); // started during a walk
  }
  // Microsoft footprints in the OSM gaps, core and ring (buildings-ms.js;
  // ?ms=0 off), when their layer is on
  const msPlans = buildingPlans;
  const createMs = () => {
    const m = createMsBuildings({ scene, camera, terrain, heightAt, proj, footprints, plans: msPlans, osm: city.footprints, mobile: LITE, lite: LITE, debug });
    if (WALK_LOD.on) m.setWalkProfile(walkTiersU()); // switched on during a walk
    return m;
  };
  let ms = layers.on('ms') ? createMs() : null;
  const lightInfo = { dir: atmosphere.sunDir, color: new THREE.Color(), ambient: new THREE.Color() };
  const _amb = new THREE.Color();

  const routeLayer = createRouteLayer({ project, heightAt, landmarks, items: marks.items });
  scene.add(routeLayer.group);

  const labelRenderer = new CSS2DRenderer({ element: document.getElementById('labels') });

  // The exact home view from the fitted landmarks. The boot view framed the
  // outline centres (a few units off at most): the same `home` object is
  // updated in place, so a running intro lands on the exact view, and a
  // camera still resting at the boot home moves with it.
  {
    const exact = homeFrom(marks.items);
    debug.homeShift = +home.position.distanceTo(exact.position).toFixed(2);
    const atHome = !intro?.active && camera.position.distanceTo(home.position) < 0.01;
    home.target.copy(exact.target);
    home.position.copy(exact.position);
    if (atHome) {
      camera.position.copy(home.position);
      camera.lookAt(home.target);
    }
  }

  // Overview: fit Tibães (west) to Sameiro (east), seen from the south.
  // The target sits left of the landmark centre so the map clears the list.
  // (a city without landmarks yet frames its core bbox instead)
  // pts: [{ x, z, id | data.id }] (boot positions or marks.items)
  function homeFrom(pts) {
    const coreBox = loaded.roads?.bbox || CITY.core_bbox; // the roads arrive after the boot view's first call
    const coreSW = project(coreBox.s, coreBox.w);
    const coreNE = project(coreBox.n, coreBox.e);
    const xs = pts.length ? pts.map((it) => it.x) : [coreSW.x, coreNE.x];
    const zs = pts.length ? pts.map((it) => it.z) : [coreSW.z, coreNE.z];
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    const span = Math.max(...xs) - Math.min(...xs);
    // Phones and other narrow portrait screens start much closer: on the
    // historic centre (cathedral), seen from the west with the eastern hills
    // (Bom Jesus, Sameiro) behind it. The full west-to-east span is
    // unreadable on a 390 px wide screen. The target sits 350 units (1.4 km)
    // in front of the cathedral, so the cathedral lands in the middle of the
    // map strip above the bottom sheet and both sanctuaries clear the header
    // (checked at 390 x 844: cathedral at y 305 of the 47..540 strip).
    const narrow = window.innerWidth <= 900 || window.innerHeight > window.innerWidth;
    // (cities/<id>.json start_view.narrow_landmark: the Sé for Braga)
    const centreId = CITY.start_view.narrow_landmark || CITY.start_view.landmark;
    const centre = pts.find((it) => (it.id ?? it.data?.id) === centreId);
    const phone = narrow && centre;
    const homeOffset = phone
      ? new THREE.Vector3().setFromSphericalCoords(span * 0.3, 1.3, -1.55) // camera west, a little south
      : new THREE.Vector3().setFromSphericalCoords(span * 1.3, 1.0, 0.1);
    const homeTarget = phone
      ? new THREE.Vector3(centre.x, 0, centre.z).addScaledVector(new THREE.Vector3(homeOffset.x, 0, homeOffset.z).normalize(), 350)
      : new THREE.Vector3(midX - span * 0.1, 0, midZ - 60);
    return { target: homeTarget, position: homeTarget.clone().add(homeOffset) };
  }

  // The boot view: its own small render loop (sky, terrain, whatever layer
  // is already built, a gold pin per landmark) until the full loop starts.
  // dt is clamped to 1/30 s, so a long build step slows the intro down
  // instead of making it jump.
  function createBootView(pts) {
    const pinGeo = new THREE.OctahedronGeometry(1, 0);
    pinGeo.scale(0.3, 0.5, 0.3); // unit height, as the landmark pins
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xffc862, transparent: true, opacity: 0.92 });
    pinMat.toneMapped = false;
    const pins = new THREE.InstancedMesh(pinGeo, pinMat, Math.max(1, pts.length));
    pins.count = pts.length;
    pins.frustumCulled = false;
    pins.name = 'boot-pins';
    scene.add(pins);
    const base = pts.map((p) => heightAt(p.x, p.z) + 12); // about a roof above the ground
    const app = document.getElementById('app');
    const _m = new THREE.Matrix4();
    const _p = new THREE.Vector3();
    const _q = new THREE.Quaternion();
    const _s = new THREE.Vector3();
    const _up = new THREE.Vector3(0, 1, 0);
    let raf = 0;
    let last = performance.now();
    let clockB = 0;
    let firstB = true;
    let bw = 0;
    let bh = 0;
    function tick() {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(Math.max(0, (now - last) / 1000), 1 / 30);
      last = now;
      clockB += dt;
      const w = app.clientWidth;
      const h = app.clientHeight;
      if (w && h && (w !== bw || h !== bh)) {
        bw = w;
        bh = h;
        renderer.setPixelRatio(deviceDpr());
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      renderer.info.reset();
      intro?.update(dt);
      const camDist = camera.position.distanceTo(home.target);
      const near = THREE.MathUtils.clamp(camDist * 0.004, 0.5, 6);
      if (Math.abs(near - camera.near) > camera.near * 0.1) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      camera.userData.focus = home.target;
      atmosphere.update(dt, camera);
      for (let i = 0; i < pts.length; i++) {
        _p.set(pts[i].x, base[i], pts[i].z);
        const H = Math.max(0.05, camera.position.distanceTo(_p) * 0.018);
        _p.y += H * 0.9 + (reducedMotion ? 0 : Math.sin(clockB * 1.6 + i * 1.3) * H * 0.12);
        _q.setFromAxisAngle(_up, reducedMotion ? i : clockB * 0.6 + i);
        _m.compose(_p, _q, _s.set(H, H, H));
        pins.setMatrixAt(i, _m);
      }
      pins.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
      debug.calls = renderer.info.render.calls;
      debug.triangles = renderer.info.render.triangles;
      if (firstB) {
        firstB = false;
        mark('firstFrame');
        loader.set(1, t('Готово'));
        loader.done();
      }
    }
    return {
      start() {
        if (!raf) raf = requestAnimationFrame(tick);
      },
      stop() {
        cancelAnimationFrame(raf);
        raf = 0;
        scene.remove(pins);
        pinGeo.dispose();
        pinMat.dispose();
      },
    };
  }

  // The opening flight: once per browser session, never over a deep link
  // or under reduced motion. ?intro=1 forces it, ?intro=0 skips it. It
  // starts with the boot view, before the city is built.
  function makeIntro() {
    if (handoff.start) return null;
    const param = new URLSearchParams(location.search).get('intro');
    const deep = PLAY || /(^|[#&])((place|route|quest)=|(cinema|story|quest)(&|$))/.test(location.hash);
    let seen = false;
    try {
      seen = sessionStorage.getItem('braga-intro') === '1';
    } catch {
      seen = false;
    }
    if (!(param === '1' || param === 'hold' || (param !== '0' && !reducedMotion && !deep && !seen))) return null;
    debug.introDone = false;
    // high over the Cávado side, north of the data edge, looking steeply
    // down across the city: the frame's lower edge still lands on real
    // ground. The swing to the southern overview passes the west.
    const D = tb.zS - tb.zN;
    const startTarget = new THREE.Vector3(home.target.x + 150, 0, tb.zN + 0.35 * D);
    const it = createIntro({
      camera,
      home,
      heightAt,
      start: {
        position: new THREE.Vector3(home.target.x - 420, 2600, tb.zN - 650),
        target: startTarget,
      },
      onDone: () => {
        debug.introDone = true;
        introDoneHook?.();
      },
    });
    debug.intro = it;
    // ?intro=hold: frozen at the start, for tests (debug.intro.seek(k))
    if (param === 'hold') it.seek(0);
    try {
      sessionStorage.setItem('braga-intro', '1');
    } catch {
      // without storage the intro may play again on reload
    }
    return it;
  }

  // ------------------------------------------------------------ effects
  // On by default on desktop; off on phones and under reduced motion.
  // ?fx=1 / ?fx=0 forces it (tests, screenshots). The user's own choice is
  // saved; the automatic low-end downgrade below never is.
  // (classes that draw straight to the canvas never allocate the post targets
  // until the user turns the effects on: effects.js `lazy`)
  const fx = createEffects(renderer, scene, camera, { reducedMotion, lazy: !perf.cfg.fx });
  debug.fxLab = (text) => fx.setLab(text);
  const fxParam = new URLSearchParams(location.search).get('fx');
  let fxSaved = null;
  try {
    fxSaved = localStorage.getItem('braga-fx');
  } catch {
    fxSaved = null;
  }
  const fxForced = fxParam === '1' || fxParam === '0';
  // classes M, S and P: no post-processing unless ?fx=1; L and XL: on, unless
  // the user saved "off" or prefers reduced motion (a saved "on" waits for L)
  const fxWanted = fxForced ? fxParam === '1' : perf.cfg.fx ? (fxSaved ? fxSaved === 'on' : !MOBILE && !reducedMotion) : false;
  const fxButton = document.getElementById('fx-toggle');
  // Emissive things need linear HDR values above the bloom threshold; with
  // effects off they are drawn untone-mapped and keep their plain colours.
  const glowBoost = [];
  function registerGlow(material, k) {
    if (!material?.color || glowBoost.some((g) => g.material === material)) return;
    glowBoost.push({ material, base: material.color.clone(), k });
  }
  registerGlow(marks.pins?.material, 2.8);
  // the gold OSM outlines stay gold under tone mapping instead of going white
  registerGlow(marks.outlineMaterial, 0.62);
  let sized = false; // resize() below has run: the canvas ratio follows the effects switch
  function setFx(on, { save = false, reason = '' } = {}) {
    fx.setEnabled(on);
    if (sized) resize();
    atmosphere.setLinearOutput(on);
    for (const g of glowBoost) g.material.color.copy(g.base).multiplyScalar(on ? g.k : 1);
    roadLayer.setBloom?.(on);
    routeLayer?.setBloom?.(on);
    if (fxButton) {
      fxButton.setAttribute('aria-pressed', String(on));
      fxButton.querySelector('.fx-state').textContent = on ? t('вкл') : t('выкл');
    }
    if (save) {
      try {
        localStorage.setItem('braga-fx', on ? 'on' : 'off');
      } catch {
        // storage may be blocked; the choice lasts for this page
      }
    }
    debug.fx = { enabled: on, reason: reason || (fxForced ? 'url' : fxSaved ? 'saved' : 'default') };
  }
  let userFx = false; // the user's own switch: the governor leaves the effects alone from then on
  fxButton?.addEventListener('click', () => {
    userFx = true;
    setFx(!fx.enabled, { save: true, reason: 'user' });
  });

  // ------------------------------------------------------------ quality knobs
  // The loop that decides is governor.js (p95 frame time, one `pressure` dial
  // from the least visible cut to the most visible; perf.js wires it). This
  // applies what it decides. Every knob has a runtime setter, so moving
  // inside a class, or to the class below, never rebuilds the scene. The
  // structural budgets (tree count, the phone module budgets) follow the
  // class the visit started in. Braga rules: the user's fx switch is the
  // master (the governor may turn post off and back on, never on over the
  // user's "off"), the loop holds while a scripted camera or the game runs
  // (perf.paused below), and ?quality= is the ceiling. Ported from porto-3d.
  const rates = { labelHz: perf.knobs.labelHz, simHz: perf.knobs.simHz };
  let fxGovOff = false; // the governor, not the user, turned the effects off
  function applyKnobs(k, why = '') {
    DPR.cap = perf.cfg.dprCap;
    DPR.scale = k.res; // dynamic resolution: the fastest and least visible cut
    atmosphere.setShadowSize(k.shadow);
    nature?.setNearRadius(k.natureNearM);
    tiles?.setBudgetScale(k.radius);
    setWaterLiteLive(k.waterLite || LITE);
    fx.setPostLevel(Math.min(3, k.post));
    if (!userFx && !fxForced && !(fxSaved === 'off')) {
      // post level 4: no composer at all, straight to the canvas
      if (k.post >= 4 && fx.enabled) {
        fxGovOff = true;
        setFx(false, { reason: 'governor' });
      } else if (k.post < 4 && fxGovOff) {
        fxGovOff = false;
        setFx(true, { reason: 'governor' });
      }
    }
    rates.labelHz = k.labelHz;
    rates.simHz = k.simHz;
    debug.governor = { level: k.pressure, cls: perf.cls, res: k.res, dpr: +(k.dpr).toFixed(2), shadow: k.shadow, radiusK: k.radius, post: k.post, geo: k.geo, why };
    if (why) resize();
  }
  debug.governor = { level: 0, cls: perf.cls, res: 1, dpr: perf.cfg.dprCap, shadow: perf.cfg.shadow, radiusK: perf.cfg.tileScale, post: perf.cfg.postLevel };
  // test/debug hook: force a pressure level (0 full .. MAX_PRESSURE cheapest)
  debug.setGovernorLevel = (n) => {
    const p = Math.max(0, Math.min(MAX_PRESSURE, n | 0));
    if (perf.gov) perf.gov.force(perf.cls, p, performance.now());
    else {
      perf.knobs = knobsFor(perf.cls, p);
      applyKnobs(perf.knobs, 'forced');
    }
  };
  debug.perfSystem = perf;
  perf.marks = () => debug.timing; // the ?perf=1 overlay reads the first-frame mark from here
  // scripted cameras (intro, tour, cinema, story) and the game cause frame
  // spikes that are not load: the governor holds while they run
  const cityIsGrowing = () => !!debug.timing.wholeCity && !debug.ready;
  perf.paused = () => !!(cityIsGrowing() || intro?.active || tour || cinema?.active || story?.active || game?.active || quest?.active);
  applyKnobs(perf.knobs); // the class's own baseline, before the first full frame

  // The menu: Auto / Ultra / High / Medium / Low / Potato. A choice inside the
  // same module budget (L with XL, or M with S and P) applies live; across
  // that line the scene is built again, which a reload does cleanly.
  const qualitySel = document.getElementById('quality');
  if (qualitySel) {
    qualitySel.value = perf.mode;
    qualitySel.addEventListener('change', () => {
      const mode = perf.setMode(qualitySel.value);
      const url = new URL(location.href);
      url.searchParams.delete('quality'); // the saved choice must win after a reload
      history.replaceState(null, '', url);
      const target = modeToClass(mode) || perf.detected.cls;
      if (!perf.gov || CLASSES[target].lite !== LITE) {
        setTimeout(() => location.reload(), 150);
        return;
      }
      perf.mode = mode;
      perf.reason = mode === 'auto' ? 'detected' : 'menu';
      perf.gov.setCeiling(mode === 'auto' ? perf.detected.cls : target, mode === 'auto');
      perf.gov.force(target, 0, performance.now());
    });
  }

  // A lost WebGL context (a phone under memory pressure, a driver reset, a
  // GPU switch): three.js stops drawing and rebuilds its state when the
  // browser hands a context back; what lives only in GPU memory (the
  // environment map) is made again here.
  let lostNotice = null;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lostNotice ??= showNotice('', t('Видеокарта остановилась. Восстанавливаем сцену…'), { toast: true });
    debug.contextLost = (debug.contextLost || 0) + 1;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    // buffers whose CPU copy was freed (cpu-release.js) cannot be uploaded again
    if (releasedArrays() > 0) return void location.reload();
    lostNotice?.remove();
    lostNotice = null;
    atmosphere.rebuildEnv();
    debug.contextRestored = (debug.contextRestored || 0) + 1;
  });

  const indexById = new Map(landmarks.map((l, i) => [l.id, i]));
  const routeById = new Map(routes.map((r) => [r.id, r]));
  let active = -1; // landmark index in the detail panel
  let route = null; // { route, plan, path, box, stopIdx: [] } while a route is shown
  let corrida = null;
  let tour = null; // fly-along driver while it plays
  let cinema = null; // cinema and story modes, created further down
  let routeEditorFitted = false; // the first drawing fits the camera; edits after it leave the view alone
  let routeEditor = null; // ?edit=route only (route-editor.js): a click on the map adds a stop
  let kiosk = null; // ?kiosk=1 only (kiosk.js)
  let kioskEnded = false; // the film ended before kiosk.js loaded: replay it on install
  const kioskCfg = parseKiosk(location.search, landmarks.map((l) => l.id));
  let story = null;
  let storyLoad = null;
  let game = null; // the Azulejo discovery game (game.js)
  let gameLoad = null;
  let walk = null; // walk mode: the street at eye height (walk.js)
  let natalGames = null;
  let salute = null;
  let midnight = null;
  let hourBell = null;
  const withSalute = async (use) => {
    if (reducedMotion) return;
    try {
      use(await import('./salute.js'));
    } catch (e) {
      console.warn('[braga] fireworks off', e);
    }
  };
  const NATAL_DONE = { onetree_sent: 'tree', carousel_ride: 'carousel', ferris_ride: 'wheel' };
  const natalEvent = (name, d) => {
    emit(name, { city: CITY.id, lang: language, ...d });
    if (NATAL_DONE[name]) natalGames?.done(NATAL_DONE[name]);
  };
  let festiveLoad = null;
  const loadFestive = () => {
    festiveLoad ??= Promise.all([import('./dressing-core.js'), fetch(assetUrl('data/dressing.json')).then((r) => r.json()), calendarLoad])
      .catch((e) => { festiveLoad = null; throw e; });
    return festiveLoad;
  };
  const festiveOn = async (ymd) => {
    const [{ setsAt }, doc, entries] = await loadFestive();
    return setsAt(doc, entries, ymd).length > 0;
  };
  const loadDressing = () => {
    if (!play3.has('dress') || dressingLoad || !walk) return;
    const modelsLoad = import('./dressing-models.js')
      .then((mod) => mod.loadDressingModels().then((models) => ({ mod, models })))
      .catch((e) => { console.warn('[braga] dressing models off', e); return null; });
    dressingLoad = Promise.all([import('./dressing.js'), modelsLoad])
      .then(([{ createDressing }, loaded]) => createDressing({ scene, project, heightAt, material: marks.material, walk, entries: calendarLoad, sceneClock, lite: LITE, reducedMotion, debug, modelKinds: loaded ? Object.keys(loaded.models) : [] }).then((d) => {
        if (loaded) dressingModels = loaded.mod.createDressingModels({ scene, dressing: d, models: loaded.models });
        return d;
      }))
      .then((d) => { dressing = d; return Promise.all([import('./carousel.js'), import('./ferris.js')]); })
      .then(([{ createCarousel }, { createFerris }]) => {
        carousel = createCarousel({ scene, dressing, walk, hud, lite: LITE, onEvent: natalEvent });
        ferris = createFerris({ scene, dressing, walk, hud, lite: LITE, onEvent: natalEvent });
        return import('./one-tree.js');
      })
      .then(({ createOneTree }) => {
        oneTree = createOneTree({ scene, dressing, walk, hud, lite: LITE, toast: (m, ms) => ui.toast(m, ms), getViewer: () => (walk?.active ? walk.position : camera.position), onEvent: natalEvent });
      })
      .catch((e) => {
        if (!dressing) dressingLoad = null;
        console.warn('[braga] play3 dress off', e);
      });
  };
  const festiveCentre = play3.has('dress') ? marks.items[indexById.get('praca-republica')]?.center : null;
  const dressTheMap = festiveCentre && createDressingOnMap({
    centre: festiveCentre,
    metresPerUnit: METRES_PER_UNIT,
    sceneClock,
    inSeason: festiveOn,
    load: () => ensureWalk().then(loadDressing),
  });
  const natalPlay = (doc) => (festiveCentre && doc ? import('./natal-games.js') : Promise.resolve(null)).then((m) => {
    if (!m) return null;
    natalGames = m.createNatalGames({
      store: m.openNatalStore(() => globalThis.localStorage),
      season: () => m.seasonOf(sceneClock().ymd),
      isOn: async () => {
        const clock = sceneClock();
        return !!clock && m.everyStopOpen(...await loadFestive(), clock);
      },
      square: { x: festiveCentre.x, z: festiveCentre.z },
      getWalk: () => walk,
      startWalk: async (at) => {
        const came = await startMode('walk', { at });
        if (came) hud.say(doc.opening[language] ?? doc.opening.en, { priority: 2, ms: 4000 });
        return came;
      },
      loadDressing,
      propOf: (kind) => dressing?.state.props.find((p) => p.kind === kind) ?? null,
      activities: {
        tree: { ready: () => !!oneTree?.state.site, start: () => { oneTree.openPad(); } },
        carousel: { ready: () => !!carousel?.state.site, start: () => carousel.ride() },
        wheel: { ready: () => !!ferris?.state.site, start: () => ferris.ride() },
      },
      metre: M,
      celebrate: () => hud.say(doc.all[language] ?? doc.all.en, { priority: 3, ms: 7000 }),
      watch: (tree, seconds) => withSalute((kit) => kit.watchSky(walk, tree, seconds)),
      burst: (x, y, z, color) => withSalute((kit) => {
        salute ??= kit.createSalute({ scene, metre: M, sparks: LITE ? 90 : 220, night: () => atmosphere.night });
        salute.launch(x, y, z, color);
      }),
    });
    debug.natalGames = natalGames;
    return natalGames;
  });
  const MIDNIGHT_STAND = { x: -55.9, z: -16.1, yaw: -0.3663 };
  let midnightLeft = null;
  let newYearIsNear = null;
  const sayAnywhere = (line) => (walk?.active ? hud.say(line, { priority: 3, ms: 5000 }) : ui.toast(line, 5000));
  const placeMoments = createPlaceMoments({ items: marks.items, glow: PLACE_GLOW, getWalk: () => walk, say: (line) => (hud ? hud.say(line, { priority: 3, ms: 9000 }) : ui.toast(line, 9000)), t, lite: LITE, reducedMotion });
  const loadMidnight = async (doc) => {
    const [{ createMidnight }, { countdown, EVE_OPENS_S, sinceMidnight }, { text }] = await Promise.all([import('./midnight.js'), import('./midnight-core.js'), import('./locals-talk.js')]);
    const now = () => life?.live.now() ?? new Date();
    newYearIsNear = () => Math.abs(sinceMidnight(now().getTime())) < 2 * EVE_OPENS_S;
    midnightLeft = () => {
      const { days, clock } = countdown(-sinceMidnight(now().getTime()));
      return sinceMidnight(now().getTime()) < 0 ? text(doc.midnight.menu, { days, time: clock }) : '';
    };
    midnight = debug.midnight = createMidnight({
      scene, camera, doc: doc.midnight, hud, stand: MIDNIGHT_STAND, metre: M, heightAt, now, lite: LITE, reducedMotion,
      getWalk: () => walk,
      startWalk: (at) => startMode('walk', { at }),
      night: () => atmosphere.night,
      evening: concertEvening,
      clearStage: () => locals?.goHome(),
      say: sayAnywhere,
      tell: (id, n) => rodoviaText?.boards?.tell(id, n),
      stopWord: text(doc.ui.stop),
    });
  };
  const startMidnight = async () => {
    if (!(await midnight?.start())) sayAnywhere(rodoviaText.doc.midnight.closed[language] ?? rodoviaText.doc.midnight.closed.en);
  };
  let rodovia = null;
  let rodoviaLoad = null;
  let rodoviaTried = false;
  let rodoviaSolid = false;
  let rodoviaText = null;
  let rodoviaPlay = null;
  let rodoviaPlayLoad = null;
  let duel = null;
  if (RODOVIA && hud && params.has('duel')) {
    duel = readDuel(params.get('duel'));
    const address = new URL(location.href);
    address.searchParams.delete('duel');
    history.replaceState(history.state, '', address);
  }
  let meetInPark = RODOVIA && !!hud && params.get('meet') === 'parque';
  const rodoviaTextLoad = RODOVIA && hud
    ? Promise.all([import('./festas-store.js'), import('./rodovia-play-core.js'), import('./rodovia-live-core.js')])
      .then(async ([m, core, { meetingParams }]) => {
        const { doc, mark: unreviewed } = await m.loadFestasDoc({ url: assetUrl('data/rodovia.json'), ...textGate });
        if (!doc) return null;
        rodoviaText = { doc, mark: unreviewed, store: core.openStore(doc), words: core.parkWords, arrival: rodoviaZone.toWorld(...core.ARRIVAL) };
        rodoviaText.meeting = () => meetingParams(params, !!walk?.active && rodoviaZone.contains(walk.position.x, walk.position.z));
        rodoviaText.arrive = () => core.walkIntoPark(walk, rodoviaZone);
        const [{ installGamesMenu }, { createBoards }, natal] = await Promise.all([
          import('./games-menu.js'),
          import('./game-boards.js'),
          natalPlay(doc.natal).catch((e) => { console.warn('[braga] christmas games off', e); return null; }),
        ]);
        if (festiveCentre && doc.midnight) await loadMidnight(doc).catch((e) => { console.warn('[braga] midnight off', e); });
        rodoviaText.boards = debug.scoreBoards = createBoards({ doc, readSave: rodoviaText.store.read, now: festasNow, hud, site: SITE, copy: copyText, url: liveUrl(CITY.id, location) });
        rodoviaText.menu = debug.gamesMenu = installGamesMenu({ hud, mountTool, doc, mark: unreviewed, readSave: rodoviaText.store.read, visit: visitGame, natal, boards: rodoviaText.boards, others: [
          ...(CITY.id === 'braga' && doc.aneis ? [{ id: 'aneis', label: doc.boards.names.aneis[language] ?? doc.boards.names.aneis.en, about: doc.ui.rings, icon: RINGS_SVG, press: startRingRun, scored: ['aneis'] }] : []),
          ...(LOCALS ? [{ id: 'neighbours', label: doc.ui.neighbours[language] ?? doc.ui.neighbours.en, about: doc.ui.greet, icon: NEIGHBOURS_SVG, press: visitNeighbour, scored: ['claps', 'keepups'] }] : []),
          ...(LOCALS ? [{ id: 'castanhas', label: doc.boards.names.castanhas[language] ?? doc.boards.names.castanhas.en, about: doc.ui.chestnuts, icon: CHESTNUT_SVG, press: startDelivery, scored: ['castanhas'] }] : []),
          ...(midnight ? [{ id: 'passas', label: doc.boards.names.passas[language] ?? doc.boards.names.passas.en, about: doc.midnight.about, icon: RAISINS_SVG, press: startMidnight, scored: ['passas'], best: midnightLeft, inSeason: async () => { const clock = sceneClock(); return !!clock && festiveOn(clock.ymd); } }] : []),
          ...(natal && !IN_APP ? [{ id: 'globe', label: GLOBE_DOOR.label[language], about: GLOBE_DOOR.about, icon: GLOBE_DOOR.icon, inSeason: async () => { const clock = sceneClock(); return !!clock && festiveOn(clock.ymd); }, press: () => { location.href = `/globe?lang=${language}`; } }] : []),
          ...(cafe ? [{ id: 'cafe', label: cafe.name, about: doc.ui.cafe, icon: CAFE_SVG, press: visitCafe }] : []),
          { id: 'azulejo', label: t('Азулежу'), about: doc.ui.shards, icon: AZULEJO_SVG, press: () => startMode('game') },
          ...(hasQuest ? [{ id: 'history', label: t('Исторические маршруты'), about: doc.ui.history, icon: QUEST_SVG, press: () => startMode('quest') }] : []),
        ] });
        return rodoviaText;
      })
      .catch((e) => { console.warn('[braga] rodovia games off', e); return null; })
      .then((found) => {
        if (!found) meetInPark = false;
        return found;
      })
    : null;
  const rodoviaWords = () => (rodoviaText ? rodoviaText.words(rodoviaText.store.read(), rodoviaText.doc) : []);
  const loadRodovia = () => {
    rodoviaTried = true;
    rodoviaLoad ??= import('./rodovia.js')
      .then(({ createRodovia }) => createRodovia({ scene, zone: rodoviaZone, ground, atmosphere, lite: LITE }))
      .then((park) => { rodovia = debug.rodovia = park; })
      .catch((e) => {
        rodoviaLoad = null;
        console.warn('[braga] rodovia off', e);
      });
    return rodoviaLoad;
  };
  const openRodovia = () => {
    if (!rodovia || !walk?.active || rodoviaSolid) return;
    rodoviaSolid = true;
    walk.addSolids(rodovia.solids);
    if (hud) loadRodoviaPlay();
  };
  const visitGame = async (id, wanted) => {
    const fromMap = !walk?.active;
    if (fromMap && !(await startMode('walk', { at: rodoviaText.arrival }))) return null;
    const { x, z } = walk.position;
    if (fromMap && !rodoviaPlay) hud.say(rodoviaText.doc.ui.opening[language] ?? rodoviaText.doc.ui.opening.en, { priority: 2, ms: 4000 });
    await loadRodovia();
    openRodovia();
    if (rodovia) await loadRodoviaPlay();
    const movedOn = !walk.active || (fromMap && (walk.riding || walk.seated || Math.hypot(walk.position.x - x, walk.position.z - z) > VISIT_STAY_M * M));
    if (movedOn || !wanted()) return null;
    return rodoviaPlay ? rodoviaPlay.visit(id) : false;
  };
  const loadRodoviaPlay = () => {
    rodoviaPlayLoad ??= Promise.all([rodoviaTextLoad, import('./rodovia-play.js')])
      .then(async ([found, { createRodoviaPlay }]) => {
        if (!found) return;
        rodoviaPlay = debug.rodoviaPlay = await createRodoviaPlay({ scene, camera, dom: canvas, zone: rodoviaZone, layout: rodovia.layout, walk, hud, doc: found.doc, mark: found.mark, store: found.store, tell: found.boards.tell, now: festasNow, onWords: () => learn?.syncWords(), link: social?.live ?? null, night: () => atmosphere.night });
      })
      .catch((e) => {
        rodoviaPlayLoad = null;
        console.warn('[braga] rodovia games off', e);
      });
    return rodoviaPlayLoad;
  };
  const updateRodovia = (dt) => {
    if (!rodoviaZone) return;
    if (meetInPark && rodoviaText && debug.ready && walk?.active) {
      rodoviaText.arrive();
      meetInPark = false;
    }
    if (duel && rodoviaText?.menu && debug.ready && walk?.active && !hud.openId) {
      rodoviaText.menu.challenge(duel);
      duel = null;
    }
    const near = ({ x, z }) => rodoviaZone.distanceM(x, z) < RODOVIA_LOAD_M;
    if (!rodoviaTried && debug.ready && (near(camera.position) || (!walk?.active && near(rig.controls.target)))) loadRodovia();
    openRodovia();
    rodovia?.update(dt, camera);
    rodoviaPlay?.update(dt);
  };
  const LOCALS = hud && params.get('locals') !== '0' ? CITY.locals : null;
  let locals = null;
  let localsLoad = null;
  let localsWait = null;
  let ridesLoad = null;
  let delivery = null;
  const LOCALS_RETRY_MS = 30000;
  let timeBeforeConcert = null;
  const concertEvening = (on) => {
    if (on && !visit && atmosphere.time !== 'night' && atmosphere.night < 0.5) {
      timeBeforeConcert = atmosphere.time;
      life?.live.hold(true);
      modeTime('night');
    } else if (!on && timeBeforeConcert != null) {
      const untouched = atmosphere.time === 'night';
      if (untouched && TIMES.includes(timeBeforeConcert)) modeTime(timeBeforeConcert);
      life?.live.hold(false, untouched);
      timeBeforeConcert = null;
    }
  };
  const retryLocals = () => setTimeout(() => { localsLoad = null; }, LOCALS_RETRY_MS);
  const loadLocals = () => {
    localsLoad ??= Promise.all([import('./locals.js'), import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/locals.json'), ...textGate }))])
      .then(([{ createLocals }, { doc, mark: unreviewed }]) => {
        if (!doc) throw new Error('no locals.json');
        locals = debug.locals = createLocals({ scene, walk, hud, project, landmarks, doc, mark: unreviewed, lite: LITE, reducedMotion, onEvent: festasEmit, tell: (id, n) => rodoviaText?.boards?.tell(id, n), voices: () => debug.voices, evening: concertEvening, night: () => atmosphere.night, deliver: startDelivery });
      })
      .catch((e) => {
        console.warn('[braga] locals off', e);
        retryLocals();
      });
    return localsLoad;
  };
  const stepLocals = (dt) => {
    try {
      locals.update(dt);
    } catch (e) {
      console.error('[braga] locals failed', e);
      try { locals.dispose(); } catch (again) { console.error('[braga] locals failed to close', again); }
      delivery?.dispose();
      delivery = debug.delivery = null;
      locals = debug.locals = null;
      retryLocals();
    }
  };
  const watchPlayer = (stayM) => {
    const { x, z } = walk.position, riding = !!walk.riding, seated = !!walk.seated, request = modeRequest;
    return () => !walk.active || request !== modeRequest || !!walk.riding !== riding || !!walk.seated !== seated || Math.hypot(walk.position.x - x, walk.position.z - z) > stayM * M;
  };
  const sayAway = () => hud.say(rodoviaText.doc.ui.away[language] ?? rodoviaText.doc.ui.away.en, { priority: 2, ms: 4000 });
  const DELIVERY_STAY_M = 60;
  const beginDelivery = async () => {
    if (!walk?.active && !(await startMode('walk', { at: project(...LOCALS.centre) }))) return;
    const movedOn = watchPlayer(DELIVERY_STAY_M);
    await Promise.all([loadLocals(), ridesLoad]);
    if (movedOn()) return;
    if (!locals) {
      sayAway();
      return;
    }
    const { lines, sound, vfx } = locals;
    let started = false;
    try {
      const [{ createDelivery }, { ways }] = await Promise.all([import('./castanhas-run.js'), fetch(assetUrl('data/castanhas.json')).then((r) => r.json())]);
      if (movedOn()) return;
      locals.goHome();
      delivery ??= debug.delivery = createDelivery({ scene, camera, project, ways, walk, hud, rides: debug.rides, locals: () => locals, lines, sound, vfx, reducedMotion, tell: (id, n) => rodoviaText?.boards?.tell(id, n) });
      started = await delivery.start();
    } catch (e) {
      console.warn('[braga] chestnut run off', e);
    }
    if (!started && walk.active) hud.say(lines.off[language] ?? lines.off.en, { priority: 3, ms: 4000 });
  };
  let deliveryStart = null;
  const startDelivery = () => (deliveryStart ??= beginDelivery().finally(() => { deliveryStart = null; }));
  let ringRun = null;
  let ringRunStart = null;
  const beginRingRun = async () => {
    const lines = rodoviaText?.doc?.aneis;
    if (!lines) return;
    const request = modeRequest, wasWalking = !!walk?.active;
    const [{ createRingRun }, { RING_ROUTE }] = await Promise.all([import('./ring-run.js'), import('./ring-run-core.js')]);
    if (request !== modeRequest || (wasWalking && !walk?.active)) return;
    if (!walk?.active &&!(await startMode('walk', { at: project(...RING_ROUTE[0]) }))) return;
    ringRun ??= debug.ringRun = createRingRun({ scene, project, walk, hud, lines, language, reducedMotion, tell: (id, n) => rodoviaText?.boards?.tell(id, n) });
    if (!ringRun.start()) hud.say(lines.off[language] ?? lines.off.en, { priority: 3, ms: 4000 });
  };
  const startRingRun = () => (ringRunStart ??= beginRingRun().catch((e) => {
    console.warn('[braga] ring run off', e);
    const off = rodoviaText?.doc?.aneis?.off;
    if (off) hud.say(off[language] ?? off.en, { priority: 3, ms: 4000 });
  }).finally(() => { ringRunStart = null; }));
  const updateLocals = (dt) => {
    if (locals) delivery?.update(dt);
    if (locals) return stepLocals(dt);
    if (!LOCALS || localsWait || localsLoad || !walk?.active || !debug.ready) return;
    const centre = project(...LOCALS.centre);
    if (Math.hypot(centre.x - walk.position.x, centre.z - walk.position.z) > LOCALS.load_m * M) return;
    localsWait = netLater().then(loadLocals).finally(() => { localsWait = null; });
  };
  const visitNeighbour = async () => {
    if (!walk?.active && !(await startMode('walk', { at: project(...LOCALS.centre) }))) return;
    const movedOn = watchPlayer(VISIT_STAY_M);
    await loadLocals();
    if (movedOn()) return;
    if (!locals?.visitNext()) sayAway();
  };
  let cafeDoor = null;
  const enterCafe = () => {
    history.replaceState(null, '', doorAddress(location, currentHash()));
    location.href = cafeHref(language, undefined, true);
  };
  const openCafeDoor = () => {
    if (!cafe || !hud || !walk) return null;
    cafeDoor ??= createCafeDoor({ at: cafePosition, name: cafe.name, language, walk, hud, metre: M, open: enterCafe });
    return cafeDoor;
  };
  const DOOR_STAY_M = 2;
  const visitCafe = async () => {
    meetInPark = false;
    if (!walk?.active && !(await startMode('walk', { at: cafePosition }))) return;
    const movedOn = watchPlayer(DOOR_STAY_M);
    await farDone;
    if (!movedOn()) openCafeDoor()?.visit();
  };
  let walkLoad = null;
  let missions = null; // street missions in the walk districts (street-missions.js)
  let missionsLoad = null;
  let learn = null; // learning v1 (learn.js), only with ?learn=1
  let coder = null; // easter egg: the coder behind a tower window (balcony-coder.js), cities with "balcony_coder"
  // (quest, questLoad, hasQuest: at the top of start())
  // startMode() numbers each request; a mode whose chunk arrives after a
  // newer request (or after the visitor left, cancelModeLoad) does not start
  let modeRequest = 0;
  let modeLoading = null;
  function cancelModeLoad() {
    if (!modeLoading) return false;
    modeLoading = null;
    modeRequest++;
    setHash(currentHash());
    return true;
  }
  let flyKeys = null;
  let mapPad = null;

  const rig = createCameraRig(camera, canvas, heightAt, {
    reducedMotion,
    bounds: terrain.bounds, // keyboard flight keeps near the terrain rectangle
    onFlightEnd: () => {
      debug.flights++;
    },
    // a click or wheel on the map ends whatever drove the camera
    onTourCancel: () => {
      cinema?.stop();
      story?.stop();
      finishTour();
    },
  });
  rig.controls.target.copy(opening.target);
  rig.controls.update();
  debug.rig = rig; // scripted views for screenshots: __braga.rig.flyTo(pos, target, s)
  // "Fix the map" (src/report.js): null unless the URL has ?report=1
  const report = installReport({ cityId: CITY.id, proj, getTarget: () => rig.controls.target, getWalk: () => walk, language });
  debug.report = report;
  // "Walk together" (src/social.js): null unless the URL has ?social=1
  const invitePlace = () => {
    if (!walk?.active) return 'walk';
    const { x, z } = placeBehind(walk.position, 2 * M);
    return walkAddress(proj.unproject(x, z), walk.position.yaw);
  };
  const social = installSocial({ city: CITY, scene, camera, getWalk: () => walk, language, lite: LITE, hud, inviteParams: () => rodoviaText?.meeting() ?? {}, invitePlace, arrived: () => !meetInPark });
  debug.social = social;
  // "You are here" (src/locate.js): asks for the position only after a tap; nothing stored or sent
  debug.locate = installLocate({ scene, camera, rig, project, heightAt, city: CITY, origin: CITY.origin, toast: (m, ms) => ui.toast(m, ms), lang: language, emit: (name, d) => emit(name, { city: CITY.id, lang: language, ...d }) });

  const ui = createUI(landmarks, routes, {
    onSelect: (i) => select(i),
    onClose: () => close(),
    onBack: () => close(),
    onStep: (d) => step(d),
    onFilter: (hidden) => {
      marks.setHiddenCategories(hidden);
      if (active >= 0 && hidden.has(landmarks[active].category)) close();
    },
    onEra: (era) => marks.setEra(era),
    onRouteSelect: (id) => openRoute(id),
    onRouteClose: () => exitRoute(),
    onStopClick: (k) => select(route.stopIdx[k]),
    onPlayToggle: () => (tour ? stopTour() : startTour()),
    onPanorama: (p, from) => panorama.open(p, from),
    onShare: () => share(),
    // callout card: «Подробнее» opens the full panel; «360°» the viewer
    // (an image) or the panel's 360° tab (a video)
    onMore: () => showPanel(),
    onWalkHere: (place) => walkHere(place),
    onPanoCallout: (p, from) => {
      if (p.type === 'image') panorama.open(p, from);
      else {
        showPanel();
        ui.selectTab('pano');
      }
    },
  });

  // ------------------------------------------------------------ search
  const search = createSearch({
    landmarks,
    routes,
    roads,
    project,
    heightAt,
    scene,
    camera,
    rig,
    renderer,
    reducedMotion,
    onPlace: (i) => {
      if (route) exitRoute();
      select(i);
    },
    onRoute: (id) => openRoute(id),
    onOpen: closeSheet,
    toast: (msg, ms) => ui.toast(msg, ms),
    isBlocked: () => !!(cinema?.active || story?.active || intro?.active || game?.active || quest?.active || walk?.active),
  });
  debug.search = search;
  const cafePin = cafe && document.createElement('a');
  const cafePosition = cafe && project(cafe.lat, cafe.lon);
  const projectedCafe = new THREE.Vector3();
  const CAFE_PIN_FAR = 250, CAFE_PIN_SIDE = 84, CAFE_PIN_TOP = 130;
  if (cafe) {
    const visit = {ru:'Войти в кофейню',en:'Enter the café',pt:'Entrar no café'}[language] || 'Entrar no café';
    cafePin.id = 'maria-luisa-pin';
    cafePin.hidden = true;
    cafePin.href = cafeHref(language);
    cafePin.title = cafe.name + ' · ' + cafe.address + ' · ' + visit;
    cafePin.setAttribute('aria-label', cafePin.title);
    cafePin.innerHTML = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 9h2a3 3 0 0 1 0 6h-2M7 3v2m5-2v2"/></svg><span>Maria Luísa</span><strong>↗</strong>';
    canvas.parentElement.append(cafePin);
  }
  function placeCafePin() {
    if (!cafe) return;
    const {x,z} = cafePosition;
    projectedCafe.set(x, heightAt(x,z) + 2.8, z).project(camera);
    const px = (projectedCafe.x + 1) * size.w / 2;
    const py = (1 - projectedCafe.y) * size.h / 2;
    const overview = Math.hypot(camera.position.x - x, camera.position.y, camera.position.z - z) > CAFE_PIN_FAR;
    cafePin.hidden = overview || Math.abs(projectedCafe.z) > 1 || px < CAFE_PIN_SIDE || px > size.w - CAFE_PIN_SIDE || py < CAFE_PIN_TOP || py > size.h ||
      !!(walk?.active || game?.active || quest?.active || cinema?.active || story?.active || intro?.active);
    if (!cafePin.hidden) cafePin.style.transform = 'translate(' + Math.round(px) + 'px,' + Math.round(py) + 'px) translate(-50%, -100%)';
  }
  const discovery = createDiscovery({
    landmarks, pois: debug.pois,
    onPlace: i => { if (route) exitRoute(); select(i); },
    onPoi: poi => { if (route) exitRoute(); if (active >= 0) close(); search.showPoi(poi); },
    onWalk: place => walkHere(place),
    toast: msg => ui.toast(msg),
    canShare: !kioskCfg, // a public screen: no share button on the place card
  });
  if (cafe) {
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'discover-button';
    show.textContent = '☕ Maria Luísa · ' + ({ru:'На карте', en:'Show on map', pt:'Ver no mapa'}[language] || 'Ver no mapa');
    show.addEventListener('click', () => {
      closeSheet();
      if (location.hash === '#place=maria-luisa') search.showPoi(cafe);
      else location.hash = 'place=maria-luisa';
    });
    document.querySelector('#view-discover .discover-intro')?.after(show);
  }
  if (CITY.id === 'braga' && !location.hash) ui.setView('discover');

  // ------------------------------------------------------------ render loop control
  let paused = false;
  const panorama = createPanorama({
    reducedMotion,
    onOpen: () => pauseLoop(),
    onClose: () => resumeLoop(),
  });

  // ------------------------------------------------------------ hash
  function setHash(h) {
    const url = location.pathname + location.search + (h ? `#${h}` : '');
    if (url !== location.pathname + location.search + location.hash) history.replaceState(null, '', url);
  }
  // #place=<id> or #route=<id>, plus time= and the weather (weather= or
  // live=1, from live.js) when they differ from the default
  function currentHash() {
    const parts = [];
    // the history routes keep #quest=<id> (or #quest) while they run (a reload resumes)
    if (walk?.active) parts.push('walk');
    else if (quest?.active) parts.push(quest.hash);
    else if (route) parts.push(`route=${route.route.id}`);
    else if (active >= 0) parts.push(`place=${landmarks[active].id}`);
    // the route shows daylight but the link keeps the visitor's own light
    const held = quest?.heldLight;
    // a calendar visit keeps the visitor's own time mode in the link
    const time = held ? held.time : visit ? visit.time : atmosphere.time === 'night' && timeBeforeConcert ? timeBeforeConcert : atmosphere.time;
    if (time !== DEFAULT_TIME || time === handoff.start?.chosenSky) parts.push(`time=${time}`);
    // until life and the seasons exist (deferLayers), keep what the link said
    const was = life && seasons ? null : new URLSearchParams(location.hash.replace(/^#/, ''));
    if (life) {
      const h = held ? held.hash : debug.life?.live.hash;
      if (h) parts.push(h);
    } else for (const k of ['weather', 'live']) if (was.has(k)) parts.push(`${k}=${was.get(k)}`);
    if (seasons) {
      // the visitor's own season (a calendar visit shows another)
      const own = seasons.chosen ?? debug.season;
      if (own && own !== debug.seasons?.today) parts.push('season=' + (own === 'fall' ? 'autumn' : own));
    } else if (was.has('season')) parts.push(`season=${was.get('season')}`);
    return parts.join('&');
  }
  function applyHash() {
    const q = new URLSearchParams(location.hash.replace(/^#/, ''));
    // the hash never carries a visit: a navigated hash ends it first, so it
    // compares with the visitor's own state
    if (visit) endVisit();
    const tm = q.get('time');
    // (while a history route shows daylight, the hash carries the visitor's
    // held light: that one is not a new choice)
    const heldTime = quest?.heldLight?.time;
    if (tm && TIMES.includes(tm) && tm !== atmosphere.time && tm !== heldTime) setTime(tm, { writeHash: false });
    // #cinema, #story, #game and #quest open the guided modes
    if (q.has('cinema')) return void (cinema.active || startMode('cinema'));
    if (q.has('story')) return void (story?.active || startMode('story'));
    if (q.has('game')) return void (game?.active || startMode('game'));
    if (cafe && q.get('walk') === CAFE_ID) return void visitCafe();
    const place = walkPlace(q.get('walk'), CITY.core_bbox);
    if (q.has('walk')) return void (walk?.active || startMode('walk', place && { at: project(place.lat, place.lon), heading: place.heading }));
    walk?.stop(); // the link no longer says #walk (Back)
    if (q.has('quest') && hasQuest) return void (quest?.active ? quest.open(q.get('quest')) : startMode('quest', q.get('quest')));
    cancelModeLoad();
    const r = q.get('route');
    const p = q.get('place');
    if (r) {
      if (routeById.has(r)) {
        if (route?.route.id !== r) openRoute(r);
      } else console.warn(`[braga] #route=${r}: no such route`);
    } else if (p) {
      if (cafe && p === cafe.id) {
        if (route) exitRoute();
        if (active >= 0) close();
        search.showPoi(cafe);
      } else if (!indexById.has(p)) console.warn(`[braga] #place=${p}: no such place`);
      else if (indexById.get(p) !== active) select(indexById.get(p));
    }
  }

  // Real scale is the only view: every model is 1:1 (fit.js), never scaled.
  // The key of the old diorama switch is dropped.
  try {
    localStorage.removeItem('braga-scale');
  } catch {
    // storage may be blocked
  }

  // ------------------------------------------------------------ time of day
  // morning, day, sunset (default: golden hour), night. Saved in
  // localStorage and, when not the default, in the hash as time=.
  const timeButtons = [...document.querySelectorAll('#time-switch [data-time]')];
  function setTime(name, { animate = !reducedMotion, writeHash = true, keep = true } = {}) {
    if (!TIMES.includes(name)) name = DEFAULT_TIME;
    for (const b of timeButtons) b.setAttribute('aria-pressed', String(b.dataset.time === name));
    atmosphere.setTime(name, { animate });
    try {
      if (keep) localStorage.setItem('braga-time', name);
    } catch {
      // storage may be blocked; the hash still carries the choice
    }
    debug.time = name;
    if (writeHash) setHash(currentHash());
  }
  for (const b of timeButtons) b.addEventListener('click', () => setTime(b.dataset.time));
  {
    let saved = null;
    try {
      saved = localStorage.getItem('braga-time');
    } catch {
      saved = null;
    }
    const fromHash = new URLSearchParams(location.hash.replace(/^#/, '')).get('time');
    const initial = handoff.start?.sky ?? (TIMES.includes(fromHash || saved) ? fromHash || saved : DEFAULT_TIME);
    if (quest?.heldLight) {
      // an early history route already shows daylight: the visitor's own
      // light waits behind it and comes back on exit
      for (const b of timeButtons) b.setAttribute('aria-pressed', String(b.dataset.time === initial));
      quest.holdTime(initial);
    } else setTime(initial, { animate: false, writeHash: false, keep: !handoff.start || !!handoff.start.chosenSky });
  }
  debug.setTime = setTime;

  async function share() {
    if (kioskCfg) return; // a public screen: no link to copy
    const url = publicUrl().href.split('#')[0].replace(/\?$/, '') + (currentHash() ? `#${currentHash()}` : '');
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // fallback for browsers without the async clipboard or without permission
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.append(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    debug.lastShare = url;
    ui.toast(ok ? `${t('Ссылка скопирована:')} ${url.replace(/^https?:\/\//, '')}` : `${t('Скопируйте ссылку:')} ${url}`, ok ? 2600 : 6000);
  }

  // ------------------------------------------------------------ places
  function stopPos(i) {
    if (!route) return null;
    const k = route.stopIdx.indexOf(i);
    return k >= 0 ? `${k + 1} / ${route.stopIdx.length}` : null;
  }

  // A place opens as the callout card next to its building (C1). The full
  // panel comes with «Подробнее», and stays while it is open (arrows step
  // through it). Inside a route the panel opens at once, as before: the
  // route panel holds the right-hand side.
  function select(i) {
    if (i == null || i < 0) return;
    cal?.close();
    closeSheet();
    cancelModeLoad();
    if (tour) stopTour();
    if (i !== active) emit('landmark_selected', { city: CITY.id, stop: landmarks[i].id, lang: language });
    active = i;
    discovery.select(i);
    marks.setActive(i);
    if (route || ui.isOpen()) showPanel();
    else {
      ui.callout.show(landmarks[i]);
      ui.markActive(i);
    }
    frameActive();
    setHash(currentHash()); // a shown route keeps #route=, else #place=
  }

  function showPanel() {
    if (active < 0) return;
    const vis = ui.visibleIndices();
    ui.callout.hide();
    ui.show(active, {
      pos: stopPos(active) || `${vis.indexOf(active) + 1} / ${vis.length}`,
      back: route ? t('к маршруту') : null,
    });
  }

  // Where the subject should land on screen. Callout, desktop: in the free
  // map between the list and the card's side; phones: in the strip above
  // the docked card. With the full panel: the old framing.
  function calloutFocus() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!ui.callout.open) return null;
    if (W <= 900) {
      const cardTop = H - (ui.callout.size.h || 170) - 24;
      return { x: W / 2, y: 70 + (cardTop - 70) * 0.5, fill: Math.max(0.3, (cardTop - 90) / H) };
    }
    const side = document.querySelector('.side')?.getBoundingClientRect();
    const left = (side?.right ?? 0) + 16;
    const cardW = (ui.callout.size.w || 360) + 64;
    return { x: left + (W - 24 - cardW - left) * 0.55, y: H * 0.54, fill: 0.62 };
  }

  function frameActive() {
    const it = marks.items[active];
    if (!it) return;
    rig.frame(it.box, { panelOpen: true, bearing: it.viewBearing, elevation: it.fit.rule?.elevation, base: it.draped ? null : it.base, focus: calloutFocus(), orbit: (15 * Math.PI) / 180 });
  }

  function close() {
    if (active < 0) return;
    active = -1;
    discovery.select(-1);
    ui.hide();
    ui.callout.hide();
    marks.setActive(-1);
    if (route) ui.reopenRoute();
    setHash(currentHash());
  }

  function step(d) {
    const vis = route ? route.stopIdx : ui.visibleIndices();
    if (!vis.length) return;
    const pos = vis.indexOf(active);
    const next = pos < 0 ? (d > 0 ? 0 : vis.length - 1) : (pos + d + vis.length) % vis.length;
    select(vis[next]);
  }

  // ------------------------------------------------------------ routes
  // The part of the screen the panels leave for the map, in CSS px.
  // Desktop: between the side list and the right panel, below the header.
  // Mobile: above the bottom sheet.
  function freeView() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const side = document.querySelector('.side').getBoundingClientRect();
    if (W > 900) return { left: side.right + 12, right: W - 440, top: 90, bottom: H - 20 };
    return { left: 0, right: W, top: 70, bottom: H * 0.36 };
  }

  function setDim(onRoute) {
    for (const it of marks.items) it.labelEl.classList.toggle('is-dim', !!onRoute && !onRoute.has(it.index));
    // model and pin dimming lives in landmarks.js; use it when it exists
    marks.setDimmed?.(onRoute);
  }

  function openRoute(id) {
    const r = routeById.get(id);
    if (!r) return;
    cal?.close();
    closeSheet();
    cancelModeLoad();
    if (tour) stopTour();
    ui.callout.hide();
    if (active >= 0) {
      active = -1;
      ui.hide();
      marks.setActive(-1);
    }
    const built = routeLayer.show(r);
    route = { ...built, stopIdx: r.stops.map((s) => indexById.get(s.landmark_id)) };
    setDim(new Set(route.stopIdx));
    ui.setView('routes');
    ui.showRoute(r, built.plan);
    rig.fitBox(built.box, freeView());
    setHash(currentHash()); // route=, plus time= / weather= when set
    debug.route = { id, stops: route.stopIdx.length, total: +built.path.total.toFixed(0), points: built.path.xyz.length, lines: routeLayer.group.children.filter((c) => c.isLine2).length };
  }

  function exitRoute() {
    if (!route) return;
    if (tour) stopTour();
    route = null;
    routeLayer.clear();
    setDim(null);
    ui.callout.hide();
    if (active >= 0) {
      active = -1;
      ui.hide();
      marks.setActive(-1);
    }
    ui.hideRoute();
    setHash(currentHash());
    debug.route = null;
  }

  function pulseLabel(i) {
    for (const it of marks.items) it.labelEl.classList.toggle('is-pulse', it.index === i);
  }

  function startTour() {
    if (!route) return;
    if (active >= 0) close();
    ui.reopenRoute();
    tour = createFlyAlong(route.path, {
      reducedMotion,
      heightAt,
      lateral: window.innerWidth > 900 ? 0.3 : 0,
      onStop: (k) => {
        ui.setStopActive(k);
        if (!reducedMotion) {
          routeLayer.pulse(k);
          pulseLabel(route.stopIdx[k]);
        }
        debug.tourStops = (debug.tourStops || 0) + 1;
      },
      onEnd: () => finishTour(),
    });
    rig.drive(tour);
    ui.setPlaying(true);
    debug.tour = tour;
    debug.tourStops = 0;
  }

  function finishTour() {
    if (!tour) return;
    tour = null;
    ui.setPlaying(false);
    routeLayer.pulse(-1);
    pulseLabel(-1);
  }

  function stopTour() {
    rig.stopDrive();
    finishTour();
  }

  // ------------------------------------------------------------ cinema, story
  // Two guided modes that drive the camera through the rig (tour.js,
  // story.js). Both hide the panels, change the time of day as they go and
  // put it back on exit; the hash says #cinema or #story while they run.
  const sky = createSkyline({ buildings, project, heightAt, boxes: marks.items.map((it) => it.realBox) });
  const modeTime = (name) => {
    atmosphere.setTime(name, { animate: !reducedMotion });
    debug.time = name;
  };
  // ---- the calendar's "Go there" (calendar.js, docs/specs/calendar.md 4.3):
  // a walk at the event's place that shows its season, time and date on top
  // of the visitor's own state, saves nothing, and puts that state back when
  // the walk ends or a hashchange comes
  async function goThere(entry) {
    if (!life || !seasons || !entry?.visit || walk?.active) return false;
    const l = landmarks[indexById.get(entry.place?.landmark)];
    if (!l) return false;
    const [lat, lon] = entry.place.at ?? [l.lat, l.lon];
    const ok = await startMode('walk', { at: project(lat, lon), heading: (entry.place.heading_deg * Math.PI) / 180 });
    if (!ok || !walk?.active) return false;
    beginVisit(entry.visit);
    return true;
  }
  function beginVisit(v) {
    visit = { time: atmosphere.time, debugTime: debug.time };
    life.live.hold(true); // first: the preset below must not end live mode
    life.live.visitAt(v.at);
    seasons.setSeason(v.season, { visit: true });
    modeTime(v.time);
  }
  // safe to call twice; the caller writes the hash
  function endVisit() {
    if (!visit) return;
    const v = visit;
    visit = null;
    life.live.endVisit(); // the clock
    seasons.setSeason(seasons.chosen, { visit: true }); // the visitor's season
    if (TIMES.includes(v.time)) modeTime(v.time); // a preset before: put it back
    debug.time = v.debugTime;
    life.live.hold(false, true); // live mode: ticks the sun back; a preset: only clears held
  }
  // the calendar panel opens: the place card, a route, the search and the guide close
  function closeOthers() {
    if (active >= 0) close();
    if (route) exitRoute();
    search.close();
    if (!hud) guide?.setOpen(false, { focus: false }); // under the HUD the one-sheet rule closes it
  }
  // the map exclusion rule (docs/specs/hud-one-v1.md, Map mode, G4): a HUD
  // sheet and a legacy map panel never show at once. A sheet that opens in
  // map mode closes the place card, the route and the search; one of those
  // that opens closes the sheet. A declaration, so it is hoisted: the search
  // reads it before this line.
  function closeSheet() {
    if (hud?.mode === 'map' && hud.openId) hud.close(hud.openId);
  }
  hud?.onSheet((id) => {
    if (id && hud.mode === 'map') closeOthers();
  });
  const modeCtx = {
    camera,
    rig,
    items: marks.items,
    sky,
    home,
    reducedMotion,
    setTime: modeTime,
    getTime: () => atmosphere.time,
    onExit: () => {
      // buttons and storage follow a preset; in live mode they already hold
      // the visitor's preset, and setTime would end live mode
      if (atmosphere.time !== 'live') setTime(atmosphere.time, { writeHash: false });
      setHash(currentHash());
    },
  };
  cinema = createCinema({ ...modeCtx, places: kioskCfg?.places, onEnd: () => (kiosk ? kiosk.filmEnded() : (kioskEnded = !!kioskCfg)) });
  const storyLabels = (ids) => {
    const on = new Set(ids);
    for (const it of marks.items) it.labelEl.classList.toggle('is-story-focus', on.has(it.data.id));
  };
  async function ensureStory() {
    if (story) return story;
    if (!storyLoad) {
      storyLoad = import('./story.js').then(({ createStory }) => {
        story = createStory({
          ...modeCtx,
          load: loadStory,
          onFocus: storyLabels,
          onExit: () => {
            storyLabels([]);
            modeCtx.onExit();
          },
          onError: () => {
            ui.toast(t('Не удалось загрузить историю'), 4000);
            setHash(currentHash());
          },
        });
        debug.story = story;
        return story;
      }).catch((error) => {
        storyLoad = null;
        throw error;
      });
    }
    return storyLoad;
  }
  async function ensureGame() {
    if (game) return game;
    if (!gameLoad) {
      gameLoad = import('./game.js').then(({ createGame }) => {
        game = createGame({
          scene,
          camera,
          rig,
          heightAt,
          items: marks.items,
          terrain,
          sky,
          roads,
          project,
          atmosphere,
          ui,
          home,
          reducedMotion,
          debug,
          city: CITY.id || 'braga',
          onTouchFlight: (input) => flyKeys?.setPadInput(input),
          setTime: (name) => modeTime(name),
          // HUD v2 (?hud=2): the game HUD mounts into the shell's slots (3.4)
          shell: hud,
          onEnter: () => {
            document.body.classList.add('is-game');
            // before the game HUD's show(), which sets the objective (3.3)
            hud?.setMode('game');
          },
          onExit: () => {
            document.body.classList.remove('is-game');
            hud?.setMode('map');
            modeCtx.onExit();
          },
        });
        return game;
      }).catch((error) => {
        gameLoad = null;
        throw error;
      });
    }
    return gameLoad;
  }
  const gameBtn = document.createElement('button');
  gameBtn.type = 'button';
  gameBtn.className = 'tool mode-btn';
  gameBtn.id = 'game-toggle';
  gameBtn.setAttribute('aria-controls', 'game');
  gameBtn.title = t('Азулежу: охота за осколками по городу');
  gameBtn.innerHTML = `${AZULEJO_SVG}<span class="mode-label">${t('Игра')}</span>`;
  mountTool(gameBtn, 'modes', { closes: true });
  gameBtn.addEventListener('click', () => (game?.active ? game.stop() : startMode('game')));
  // The walk profile (braga-032, walk-lod.js): what walk mode changes for
  // speed, applied in onEnter and reverted in onExit. Every way out of the
  // walk runs walk.stop(), which calls onExit; revert() is idempotent, and
  // the frame loop reverts it too when the walk ended by another path.
  // ?walklod=0 keeps the old behaviour.
  //   - the ring, the MS buildings and the core: a 1.5 km radius, far boxes
  //     from 1 km, roof-only houses from 1.5 km (instead of 3 / 4 / 6 km);
  //   - the camera far plane at 5 km (from 64 km), everything fading into
  //     the fog colour from 0.6 to 0.95 of it (scene.js fogFarFade, which
  //     the atmosphere never rewrites); the sky sphere inside it;
  //   - shadows only from meshes within 400 m of the walker (walkCasts);
  //   - the governor ignores the 2 s after the switch (the tile refetch).
  const WALK_LOD_OFF = new URLSearchParams(location.search).get('walklod') === '0';
  const walkProfile = {
    saved: null,
    apply() {
      if (WALK_LOD_OFF || this.saved) return;
      this.saved = { far: camera.far, sky: atmosphere.sky.scale.x };
      const p = walk?.active ? walk.position : camera.position;
      Object.assign(WALK_LOD, { on: true, x: p.x, z: p.z });
      camera.far = WALK_FAR_U;
      camera.updateProjectionMatrix();
      Object.assign(FOG_UNIFORMS.fogFarFade.value, { x: 0.6 * WALK_FAR_U, y: 0.95 * WALK_FAR_U, z: 1 });
      atmosphere.sky.scale.setScalar(0.9 * WALK_FAR_U);
      ground.userData.setWalkWindow(p.x, p.z, WALK_GROUND);
      const tiers = walkTiersU();
      tiles?.setWalkProfile(tiers);
      ms?.setWalkProfile(tiers);
      city.group.userData.setFarTier?.(tiers);
      perf.holdGovernor?.(2000);
      debug.walkLod = true;
    },
    revert() {
      if (!this.saved) return;
      const s = this.saved;
      this.saved = null;
      WALK_LOD.on = false;
      camera.far = s.far;
      camera.updateProjectionMatrix();
      Object.assign(FOG_UNIFORMS.fogFarFade.value, { x: 0, y: 0, z: 0 });
      atmosphere.sky.scale.setScalar(s.sky);
      ground.userData.setWalkWindow(null);
      tiles?.setWalkProfile(null);
      ms?.setWalkProfile(null);
      city.group.userData.setFarTier?.(null);
      perf.holdGovernor?.(2000);
      debug.walkLod = false;
    },
  };
  debug.walkProfile = walkProfile;
  // tests: the settings the walk profile touches, to compare before and after
  debug.lodSnapshot = () => ({
    far: camera.far,
    farFade: { ...FOG_UNIFORMS.fogFarFade.value },
    sky: atmosphere.sky.scale.x,
    groundTris: ground.userData.drawnTris(),
    walkLod: WALK_LOD.on,
    tiles: tiles?.lodSettings ?? null,
    ms: ms?.lodSettings ?? null,
    core: city.group.userData.farTier?.() ?? null,
  });
  // Walk mode: the street at eye height (walk.js). The walker stops at the
  // outlines of the buildings and of the landmark models.
  async function ensureWalk() {
    if (walk) return walk;
    if (!walkLoad) {
      walkLoad = Promise.all([import('./walk.js'), import('./walk-collide.js')]).then(([{ createWalk }, { gatePiers }]) => {
        // a gate over a street blocks only at its piers: the walker goes through
        const GATES = { 'arco-porta-nova': 0.5 }; // id -> share of the long side open
        // a landmark people walk on (a square, an avenue, a garden, a park, a
        // stairway) is not solid: its outline was a wall round the whole
        // Praça da República and Avenida Central (cities/braga.json)
        const WALK_OPEN = new Set(CITY.walk_open_landmarks || []);
        // ... but its fountain basin is (issue #2: walkers stood in the Praça's pool)
        // and the landmark's own buildings outside its outline (on an open one too: the palace beside the garden)
        const walkPolys = landmarks.flatMap((l, i) => (!outlines[i] ? [] : WALK_OPEN.has(l.id) ? [...pools[i], ...partSolids[i], ...solidsOfFit(fits[i], 1 / METRES_PER_UNIT)] : GATES[l.id] ? gatePiers(outlines[i], GATES[l.id]) : [outlines[i], ...partSolids[i]]));
        walk = createWalk({
          camera,
          rig,
          heightAt,
          dom: canvas,
          scene,
          polys: [...solidPolys, ...walkPolys],
          houses: () => ms?.solid ?? null,
          // the passages through houses stay open (src/passages.js)
          open: city.corridors,
          places: () => marks.items.map((it, i) => ({ i, name: it.labelEl.textContent, x: it.center.x, z: it.center.z, outline: outlines[i] })),
          street: () => life?.street?.built ?? null,
          // the card belongs to the map view: the walk ends, then the place opens
          onPlace: (i) => select(i),
          onReport: report ? () => report.open() : undefined,
          // HUD v2: the place chip opens a sheet built from the landmark
          hud,
          placeInfo: hud ? (i) => {
            const l = landmarks[i];
            // namePt: the Portuguese name the speaker button says (empty when the data has none)
            return l ? { name: l.name, namePt: l.name_pt || (language === 'pt' ? l.name : ''), short: l.short || '', image: l.image ? assetUrl(l.image) : null, fallback: !!l.textFallback } : null;
          } : null,
          reducedMotion,
          night: () => atmosphere.night,
          bounds: terrain.bounds,
          water: () => nature?.waterRings ?? null,
          onEnter: () => {
            // the calendar panel is closed on walk entry, also when it was
            // reopened while the walk chunk loaded (round 5 readiness-5-1)
            cal?.close({ focus: false });
            document.body.classList.add('is-walk');
            hud?.setMode('walk');
            // walk-mode toasts go to the HUD toast line (4.3)
            if (hud) ui.setToastSink((msg, o) => hud.say(msg, o));
            emit('walk_start', { city: CITY.id, type: hud?.layout ?? 'legacy', lang: language });
            mapLines(false);
            // at a walk's pace a shadow map every other frame is not seen
            atmosphere.setShadowEvery(2);
            walkProfile.apply();
            // street missions: people of the walk district give timed errands
            if (PLAY && CITY.walk_districts?.length && !missionsLoad) {
              // the learn chunk loads with the missions chunk; the missions never wait for it
              const learnMod = LEARN ? import('./learn.js').catch((e) => { console.warn('[braga] learn off', e); return null; }) : null;
              missionsLoad = import('./street-missions.js').then(({ createStreetMissions }) => {
                missions = createStreetMissions({ scene, walk, project, heightAt, heading: (CITY.walk_districts[0].headingDeg ?? 90) * (Math.PI / 180), onEvent: (name, data) => emit(name, { city: CITY.id, route: data.id, lang: language }), hud, lazyModels: LITE, voices: () => debug.voices, speedShown: () => debug.rides?.speedShown ?? true });
                debug.missions = missions;
                learnMod?.then((m) => m && m.createLearn({
                  walk, missions, debug, hud,
                  festasWords: () => [...(festas?.words() ?? []), ...rodoviaWords()],
                  street: () => (life?.street?.object?.visible ? life.street.built : null),
                  landmarks: () => marks.items.map((it, i) => ({ id: it.data.id, outline: outlines[i] ?? null })),
                  now: () => life?.live.now() ?? new Date(),
                  textGate,
                })).then((l) => { learn = l ?? null; }).catch((e) => { console.warn('[braga] learn off', e); });
              }).catch(() => { missionsLoad = null; });
            }
            // festas (play-mobile-v2 6.8): tokens, beam, pickup; outside the PLAY test
            if (FESTAS && !festasLoad) festasLoad = netLater().then(() => import('./festas.js')).then(({ createFestas }) => createFestas({ scene, walk, hud, project, landmarks, now: festasNow, docLoad: festasDocLoad, calendar: calendarLoad, play: PLAY, reducedMotion, onEvent: (name, d) => { festasEmit(name, d); if ((name === 'festa_find' && d.type === 'find') || (name === 'daily_done' && d.type === 'word')) learn?.syncWords(); }, openCaderneta: (s, id) => cadernetaLoad.then((c) => c?.open(s, id)), debug })).then((f) => { festas = f; learn?.syncWords(); }).catch(() => { festasLoad = null; });
            // play v3, part dress: the city wears the festival of the scene date; a failed load leaves the part off
            loadDressing();
            // play v3, part mochila, Phase 4: the postcard tick; the burst chunk is not awaited (P4-D1)
            walkEntries++;
            if (MOCHILA) loadVfx();
            if (MOCHILA && mochilaDocLoad && !play3WalkLoad) play3WalkLoad = Promise.all([mochilaDocLoad, import('./play3-walk.js')]).then(([r, w]) => { if (!r?.doc) return; play3Walk = w.createPlay3Walk({ walk, hud, project, landmarks, sights: r.doc.sights, landmarkR: r.doc.landmark_r_m || {}, ui: r.doc.ui, wallNow: festasNow, isVisit: () => !!visit, dressing: () => dressing, burst: burstAt, onEvent: festasEmit, entry: () => walkEntries, nowMs: () => performance.now(), t, lang: language, M, mark: r.mark }); }).catch((e) => { play3Walk = null; console.warn('[braga] play3 walk off', e); });
            // play v3, part pets: beside the dressing, not after it; onEnter runs on every walk entry.
            // Desktop renders through the fx target (srgb-linear): a compile builds the other variant and a second
            // program appears (spec R1), so only the phone compiles at load; on desktop the first frame builds it.
            if (play3.has('pets') && !petsLoad) petsLoad = Promise.all([netLater().then(() => import('./pets.js')), loadPetsDoc()]).then(([m, doc]) => { if (!doc) throw new Error('no pets.json'); pets = m.createPets({ scene, project, walk, doc, lite: LITE, reducedMotion, compile: LITE ? compilePets : null, hud, t, language }); }).catch((e) => { console.warn('[braga] play3 pets off', e); });
          },
          onExit: () => {
            endVisit(); // a calendar visit ends with the walk
            concertEvening(false);
            walkProfile.revert();
            if (hud) ui.setToastSink(null);
            hud?.setMode('map');
            document.body.classList.remove('is-walk');
            mapLines(true);
            atmosphere.setShadowEvery(1);
            modeCtx.onExit();
          },
        });
        debug.walk = walk;
        if (hud) import('./heroes.js').then(({ installHeroes }) => { debug.heroes = installHeroes({ hud, walk, assetUrl }); }).catch((e) => console.warn('[braga] heroes off', e));
        if (hud) ridesLoad = import('./rides.js').then(({ installRides }) => { debug.rides = installRides({ hud, walk, scene }); }).catch((e) => console.warn('[braga] rides off', e));
        netLater().then(() => import('./voices.js')).then(({ createVoices }) => { debug.voices = createVoices({ walk, hud, t, assetUrl }); }).catch((e) => console.warn('[braga] voices off', e));
        netLater().then(() => import('./street-sounds.js')).then(({ createStreetSounds }) => { debug.streetSounds = createStreetSounds({ walk, project, fountains: loaded.life?.fountains ?? [], pois: debug.pois.ready, roads: roads.features, assetUrl, dressing: () => dressing, sceneClock }); }).catch((e) => console.warn('[braga] street sounds off', e));
        hud?.onInset((r) => walk?.setViewInset(r));
        return walk;
      }).catch((error) => {
        walkLoad = null;
        throw error;
      });
    }
    return walkLoad;
  }
  if (opensHome({ pathname: '/', search: '', hash: '', phone: window.matchMedia(PHONE).matches, embedded, city: CITY.id })) {
    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'tool mode-btn';
    homeBtn.id = 'home-door';
    homeBtn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.500 7.600 8 2.800l5.500 4.800M4 6.600v6.600h3v-3.600h2v3.600h3V6.600" /></svg><span class="mode-label">${t('Главный экран')}</span>`;
    homeBtn.addEventListener('click', () => location.assign(`/?lang=${language}`));
    mountTool(homeBtn, 'modes', { closes: true });
  }
  const walkBtn = document.createElement('button');
  walkBtn.type = 'button';
  walkBtn.className = 'tool mode-btn';
  walkBtn.id = 'walk-toggle';
  walkBtn.title = t('Прогулка по улицам на уровне глаз');
  walkBtn.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8.6" cy="2.9" r="1.4" /><path d="M8.2 5.2 6.4 9l1.9 1.6.6 3.4M6.4 9l-1.5 4.9M8.2 5.2l2.4 1.9 1.6.3M7.6 6.3 5.4 7.2l-.6 1.9" /></svg><span class="mode-label">${t('Пешком')}</span>`;
  mountTool(walkBtn, 'modes', { closes: true });
  walkBtn.addEventListener('click', () => (walk?.active ? walk.stop() : startMode('walk')));
  // the Caderneta: the HUD menu in walk mode and a tools button, also in map mode on /
  if (FESTAS) {
    festasDocLoad = import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/festas.json'), ...textGate })).catch(() => ({ doc: null, mark: false }));
    cadernetaLoad = import('./caderneta.js').then((m) => (debug.caderneta = m.installCaderneta({ hud, city: CITY.id, mountTool, docLoad: festasDocLoad, now: festasNow, onEvent: festasEmit, openPhraseBook: () => learn?.openBook(), hasPhraseBook: () => !!learn && hud.mode === 'walk' }))).catch(() => null);
  }
  // the Mochila sheet (play3=mochila): installs only when data/mochila.json loads and is reviewed
  if (MOCHILA) {
    mochilaDocLoad = import('./festas-store.js').then((m) => m.loadFestasDoc({ url: assetUrl('data/mochila.json'), ...textGate }));
    mochilaLoad = Promise.all([
      mochilaDocLoad,
      festasDocLoad,
      cadernetaLoad,
      import('./mochila.js'),
      // Amigos (play3=pets): a stalled fetch delays the sheet by 3 s at most, then the section is absent this session
      play3.has('pets') ? Promise.race([loadPetsDoc(), new Promise((res) => setTimeout(() => res(null), 3000))]) : null,
    ]).then(([r, fd, cad, m, pd]) => {
      if (!r?.doc) { console.info('[braga] mochila: no doc'); return null; }
      return m.installMochila({
        hud, mountTool, doc: r.doc, mark: r.mark, festasDoc: fd?.doc ?? null, caderneta: cad, landmarks, petsDoc: pd,
        getLearn: () => learn, goMap: () => { if (walk?.active) walk.stop(); },
        assetUrl, isVisit: () => !!visit, onEvent: festasEmit,
        getPark: async () => { const found = await rodoviaTextLoad; return found && { doc: found.doc, save: found.store.read() }; },
      });
    }).then((m) => { mochila = m; }).catch((e) => { mochila = null; console.warn('[braga] mochila off', e); });
  }
  // History routes: a few landmarks each, one question per stop (quest.js, data/quest.json)
  const questCtx = () => ({
    ...modeCtx,
    city: CITY.id || 'braga',
    atmosphere,
    getLife: () => life,
    // the route puts the visitor's light back itself (live mode too)
    onExit: () => setHash(currentHash()),
    onFocus: storyLabels,
    onEnter: () => {
      ui.callout.hide();
      if (active >= 0) close();
    },
    onPlace: (i) => select(i),
    onRoute: () => setHash(currentHash()),
    onError: () => {
      ui.toast(t('Не удалось загрузить маршрут'), 4000);
      setHash(currentHash());
    },
  });
  async function ensureQuest() {
    if (quest) return quest;
    if (!questLoad) {
      questLoad = (questChunk || import('./quest.js')).then(({ createQuest }) => {
        quest ??= createQuest(questCtx());
        debug.quest = quest;
        return quest;
      }).catch((error) => {
        questLoad = null;
        throw error;
      });
    }
    return questLoad;
  }
  // an early route (#quest deep link) gets the camera, the skyline and the
  // UI hooks now; a chunk that comes after this point takes the usual path
  questEarly = false;
  quest?.attach(questCtx());
  if (hasQuest) {
    const questBtn = document.createElement('button');
    questBtn.type = 'button';
    questBtn.className = 'tool mode-btn';
    questBtn.id = 'quest-toggle';
    questBtn.setAttribute('aria-controls', 'quest');
    questBtn.title = t('Откройте историческую Брагу: маршруты с заданием на каждой остановке');
    questBtn.innerHTML = `${QUEST_SVG}<span class="mode-label">${t('Исторические маршруты')}</span>`;
    mountTool(questBtn, 'modes', { closes: true });
    questBtn.addEventListener('click', () => (quest?.active ? quest.stop() : startMode('quest')));
  }
  // "Walk here" on a place card, the daily card or a nearby stop: walk mode at
  // the nearest free lane to the place, facing it (walk.start snaps to a lane)
  function walkHere(place) {
    const req = walkRequest(place, project);
    if (!req) return Promise.resolve(false);
    return startMode('walk', { at: req.at });
  }
  debug.walkHere = walkHere;
  // arg: the history route's id (#quest=<id>); for walk, { at, heading }
  // from the calendar's "Go there". The walk branch returns a promise of
  // whether the walk started (false on a newer request or a load error).
  function startMode(name, arg) {
    const request = ++modeRequest;
    closeSheet();
    cal?.close({ focus: false }); // walk mode hides #tools-toggle: no focus move
    modeLoading = name === 'cinema' ? null : name;
    if (intro?.active) intro.skip();
    if (tour) stopTour();
    if (active >= 0) close();
    if (route) exitRoute();
    ui.setLegend(false);
    ui.tools.set(false, { focus: false });
    ui.atmo.close();
    search.close();
    flyKeys.reset();
    if (name !== 'quest') quest?.stop();
    if (name !== 'walk') walk?.stop();
    // walk, cinema and story hide the "You are here" button: turn the marker and the watch off
    if (name === 'walk' || name === 'cinema' || name === 'story') debug.locate?.stop();
    if (name === 'quest') {
      cinema.stop();
      story?.stop();
      game?.stop();
      setHash(arg ? `${name}=${arg}` : name);
      ensureQuest().then((instance) => {
        if (request !== modeRequest) return;
        // modeLoading stays set until quest.json is in: Esc still cancels
        return instance.start(() => request === modeRequest, arg).then(() => {
          if (request !== modeRequest) return;
          modeLoading = null;
          if (instance.active) setHash(currentHash());
        });
      }).catch(() => {
        if (request === modeRequest) {
          modeLoading = null;
          ui.toast(t('Не удалось загрузить маршрут'), 4000);
          setHash(currentHash());
        }
      });
      return;
    } else if (name === 'walk') {
      cinema.stop();
      story?.stop();
      game?.stop();
      return ensureWalk().then(async (instance) => {
        if (request !== modeRequest) return false; // a newer mode request: no toast
        // A start with no chosen place (a cold #walk link) snaps to the nearest
        // street lane; the lanes come with the street level, built lazily after
        // boot. Without them the walker stood on bare grass at the origin.
        // Only the origin start: a walk district start (the /play page) is an
        // authored point and stays where it is.
        const originStart = !arg?.at && !(PLAY && CITY.walk_districts?.[0]?.start);
        if (originStart && layers.on('street')) {
          const longest = handoff.start && !handoff.over ? BEHIND_PICTURE_MS : 8000;
          const until = (p) => Promise.race([p, new Promise((r) => setTimeout(r, longest))]);
          const t0 = performance.now();
          while (!life && performance.now() - t0 < longest) await new Promise((r) => setTimeout(r, 100));
          if (life?.street?.ready) await until(life.street.ready).catch(() => {});
          if (request !== modeRequest) return false;
        }
        modeLoading = null;
        let at, heading;
        if (arg?.at) {
          at = arg.at;
          heading = arg.heading ?? null;
        } else {
          // From the city overview (a link straight to #walk, or the button
          // before any zoom) the view target is no chosen place: it lay 1.2 km
          // out of the centre, on a wide empty square. Then the walk starts at
          // the map origin, which is the middle of the old town.
          const overview = camera.position.distanceTo(rig.controls.target) > 250;
          // the game page starts where its first walk district says
          const d = PLAY && overview ? CITY.walk_districts?.[0] : null;
          at = d?.start ? project(d.start[0], d.start[1]) : overview ? { x: 0, z: 0 } : null;
          heading = d?.start ? d.headingDeg * (Math.PI / 180) : null;
        }
        const ok = instance.start(at, heading);
        if (!ok) ui.toast(t('Здесь нет улицы рядом. Выберите другое место.'), 4000);
        setHash(currentHash());
        return ok;
      }).catch(() => {
        if (request === modeRequest) {
          modeLoading = null;
          ui.toast(t('Не удалось загрузить прогулку'), 4000);
          setHash(currentHash());
        }
        return false;
      });
    } else if (name === 'game') {
      cinema.stop();
      story?.stop();
      setHash(name);
      ensureGame().then((instance) => {
        if (request !== modeRequest) return;
        modeLoading = null;
        instance.start();
        setHash(name); // the wait for the chunk let other writers replace #game
      }).catch(() => {
        if (request === modeRequest) {
          modeLoading = null;
          ui.toast(t('Не удалось загрузить игру'), 4000);
          setHash(currentHash());
        }
      });
      return;
    } else if (name === 'cinema') {
      story?.stop();
      game?.stop();
      cinema.start();
    } else {
      cinema.stop();
      game?.stop();
      setHash(name);
      ensureStory().then((instance) => {
        if (request !== modeRequest) return;
        modeLoading = null;
        instance.start();
        setHash(name);
      }).catch(() => {
        if (request === modeRequest) {
          modeLoading = null;
          ui.toast(t('Не удалось загрузить историю'), 4000);
          setHash(currentHash());
        }
      });
      return;
    }
    setHash(name);
  }
  document.getElementById('cinema-toggle')?.addEventListener('click', () => startMode('cinema'));
  document.getElementById('story-toggle')?.addEventListener('click', () => startMode('story'));
  debug.cinema = cinema;
  debug.story = story;
  debug.sky = sky;

  // ------------------------------------------------------------ keys
  // One dispatcher. Open dialogs (panorama, lightbox) own their keys. Then
  // Esc peels one layer: fly-along, detail (back to the route), route.
  // Then the fly keys (fly.js): WASD, Q/E, arrows. While a place is open and
  // no other fly key is held, ← / → still step through the places.
  flyKeys = createFlyKeys({
    rig,
    debug,
    // the intro, the route fly-along and the guided modes own the camera
    isBlocked: () => !!(intro?.active || tour || cinema?.active || story?.active || quest?.active || walk?.active),
    placeOpen: () => active >= 0,
  });
  const onMap = () => !(intro?.active || tour || cinema?.active || story?.active || quest?.active || walk?.active || game?.active);
  function openNearestPlace() {
    const { x, z } = rig.controls.target;
    const farTo = (i) => {
      const at = project(landmarks[i].lat, landmarks[i].lon);
      return Math.hypot(at.x - x, at.z - z);
    };
    const [nearest] = ui.visibleIndices().sort((a, b) => farTo(a) - farTo(b));
    if (nearest !== undefined) select(nearest);
  }
  const [mouseHint, flyHint] = document.querySelectorAll('.hint');
  const keyHints = [mouseHint.textContent, flyHint.textContent];
  const padHints = () => [t('Левый стик — полёт · правый — поворот · {rise} и {sink} — высота'), t('{jump} — на улицу · {act} — место рядом · {view} — игры · {menu} — меню')]
    .map((line) => line.replace(/\{(\w+)\}/g, (_, mark) => hud.marks[mark]));
  hud?.onInput(() => {
    [mouseHint.textContent, flyHint.textContent] = hud.marks ? padHints() : keyHints;
  });
  mapPad = hud && !embedded ? createMapPad({
    hud, rig, fly: flyKeys.setPadInput, isMap: onMap,
    canFly: () => onMap() || !!game?.active,
    greet: () => hud.marks && !flyHint.getClientRects().length && ui.toast(padHints().join(' · '), 6000),
    actions: {
      cross: () => startMode('walk'),
      square: openNearestPlace,
      triangle: () => debug.gamesMenu?.open(),
      options: () => document.getElementById('tools-toggle')?.click(),
      l1: () => step(-1),
      r1: () => step(1),
    },
  }) : null;
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || (t instanceof HTMLSelectElement && e.key !== 'Escape') || t?.isContentEditable) return;
    // Header panels own their keys; Escape still dismisses the top panel.
    if (e.key !== 'Escape' && (ui.tools.open || ui.atmo.isOpen || t.closest?.('.search, .share-pop, #hud-sheets'))) return;
    // cinema and story own every key while they play
    if (game?.active && game.onKey(e)) return;
    if (walk?.active) return void walk.onKey(e); // walk owns the keys; Esc goes up
    if (cinema?.active) return void cinema.onKey(e);
    if (story?.active) return void story.onKey(e);
    // the history route: Esc leaves; Tab, Enter and Space stay with its buttons
    if (quest?.active) return void quest.onKey(e);
    if (e.key === 'Escape') {
      if (cancelModeLoad()) return; // a mode still loading: stay on the map
      if (ui.tools.open) ui.tools.set(false); // the phone's tools sheet first
      else if (tour) stopTour();
      else if (active >= 0) close();
      else if (route) exitRoute();
      else ui.setLegend(false);
      return;
    }
    if (flyKeys.down(e)) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    if (t instanceof Element && t.closest('[role="tablist"]')) return; // tabs use arrows
    if (tour) return;
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  });

  // Click picking: ignore drags.
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  const toNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    if (game?.active || walk?.active) return; // the game and the walk own the map
    toNdc(e);
    raycaster.setFromCamera(ndc, camera);
    // the route editor: a landmark, or the ground point nearest a landmark, becomes a stop
    if (routeEditor?.active) {
      const hit = marks.pick(raycaster);
      if (hit != null) return void routeEditor.addLandmark(landmarks[hit].id);
      const p = groundPoint(raycaster.ray);
      if (p) routeEditor.addPoint(p.lat, p.lon);
      return;
    }
    // the route owns it too: only a find-on-map task's candidates pick
    if (quest?.active) return void quest.mapPick(marks.pick(raycaster, quest.pickable));
    if (coder?.pick(raycaster)) return;
    const hit = marks.pick(raycaster);
    if (hit != null) select(hit);
  });
  // where a ray meets the terrain: a march in 2-unit steps (8 m), then lat/lon
  function groundPoint(ray) {
    const p = new THREE.Vector3();
    for (let d = 0; d < 6000; d += 2) {
      ray.at(d, p);
      if (p.y <= heightAt(p.x, p.z)) return proj.unproject(p.x, p.z);
    }
    return null;
  }
  let hoverQueued = false;
  canvas.addEventListener('pointermove', (e) => {
    if (quest?.active && !quest.pickable.size) return void setHover(-1);
    if (hoverQueued || e.buttons || game?.active || walk?.active) return;
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      toNdc(e);
      raycaster.setFromCamera(ndc, camera);
      setHover(marks.pick(raycaster, quest?.active ? quest.pickable : null) ?? -1);
    });
  });
  canvas.addEventListener('pointerleave', () => setHover(-1));
  canvas.addEventListener('pointerdown', () => canvas.classList.add('is-dragging'));
  window.addEventListener('pointerup', () => canvas.classList.remove('is-dragging'));

  // Hover: pointer cursor, the pin pulses, its label lifts.
  let hover = -1;
  let hoverT = 0;
  function setHover(i) {
    if (i === hover) return;
    marks.items[hover]?.labelEl.classList.remove('is-hover');
    hover = i;
    hoverT = 0;
    marks.items[hover]?.labelEl.classList.add('is-hover');
    canvas.style.cursor = hover >= 0 ? 'pointer' : '';
  }
  // labels double as hover targets
  for (const it of marks.items) {
    it.labelEl.addEventListener('pointerenter', () => setHover(it.index));
    it.labelEl.addEventListener('pointerleave', () => setHover(-1));
  }
  const _hm = new THREE.Matrix4();
  const _hs = new THREE.Matrix4();
  function pulseHoverPin(dt) {
    if (hover < 0 || !marks.pins?.getMatrixAt) return;
    hoverT += dt;
    // one soft swell, then a slow breathing pulse
    const k = 1 + 0.28 * Math.min(1, hoverT * 6) + (reducedMotion ? 0 : 0.08 * Math.sin(hoverT * 6.5));
    marks.pins.getMatrixAt(hover, _hm);
    const e = _hm.elements;
    _hs.makeScale(k, k, k);
    // scale about the pin's own position
    const px = e[12];
    const py = e[13];
    const pz = e[14];
    _hm.setPosition(0, 0, 0).premultiply(_hs).setPosition(px, py, pz);
    marks.pins.setMatrixAt(hover, _hm);
    marks.pins.instanceMatrix.needsUpdate = true;
  }

  // Resize: CSS owns the size; renderer, labels and line widths follow.
  const container = document.getElementById('app');
  let size = { w: 0, h: 0, dpr: 0, draw: 0 };
  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    // capped by the tier and scaled by the governor (scene.js DPR). With the
    // effects on, the governor's scale goes to the effect targets and the
    // canvas keeps the full ratio: a canvas resize waits for the GPU to
    // finish the frames in flight, a 40-80 ms hitch on every governor step.
    const draw = deviceDpr();
    const dpr = fx.enabled ? deviceDpr(1) : draw;
    if (!w || !h || (w === size.w && h === size.h && dpr === size.dpr && draw === size.draw)) return;
    const canvasChanged = w !== size.w || h !== size.h || dpr !== size.dpr;
    size = { w, h, dpr, draw };
    if (canvasChanged) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      labelRenderer.setSize(w, h);
    }
    roadLayer.setResolution(w, h, draw);
    routeLayer.setResolution(w, h);
    fx.setSize(w, h, dpr, draw / dpr);
    DPR.draw = fx.drawRatio / renderer.getPixelRatio();
    // after fx: the 2x quality mode may have raised the buffer ratio (far LOD)
    marks.setResolution(w, h, fx.drawRatio);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();
  sized = true;

  // ------------------------------------------------------------ labels
  // Labels without clutter (every 120 ms):
  //  - priority: the active place, then route stops, then importance
  //    (search.js IMPORTANCE, 3 for a place not in it) over distance;
  //  - collision: a label that overlaps a higher-priority one hides;
  //  - far zoom (orbit distance over CLUSTER_FROM): labels closer than
  //    CLUSTER_PX on screen merge into one bubble «Центр · 18 мест»; a click
  //    flies in, and the bubble splits as the zoom spreads its places;
  //    never with a route shown or in story mode (their labels must stay);
  //  - close up: a label shows a small photo of the place (THUMB_MAX at once).
  const _v = new THREE.Vector3();
  const CLUSTER_FROM = 1100; // world units (4.4 km)
  const CLUSTER_PX = 70;
  const THUMB_UNDER = 380; // camera to label, world units (1.5 km)
  const THUMB_MAX = 6;
  const clusterLayer = document.getElementById('clusters');
  const centreItem = marks.items.find((it) => it.data.id === (CITY.start_view?.narrow_landmark || CITY.start_view?.landmark));
  for (const it of marks.items) {
    it.rank = IMPORTANCE[it.data.id] ?? 3;
    const el = it.labelEl;
    const name = el.textContent;
    const thumb = document.createElement('span');
    thumb.className = 'map-label-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'map-label-text';
    text.textContent = name;
    el.replaceChildren(thumb, text);
    el.dataset.rank = String(it.rank);
  }
  let clusters = []; // [{ members: [it], el }]
  const clusterPool = [];
  function clusterEl(k) {
    let b = clusterPool[k];
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'cluster';
      b.tabIndex = -1;
      b.addEventListener('click', () => {
        const c = clusters.find((cl) => cl.el === b);
        if (!c) return;
        const box = new THREE.Box3();
        for (const it of c.members) box.union(it.box);
        rig.fitBox(box, freeView());
      });
      clusterLayer?.append(b);
      clusterPool[k] = b;
    }
    return b;
  }
  // «Центр» for the first (largest) bubble around the centre landmark; any
  // other bubble takes the name of its most important place
  function clusterName(members, centreFree) {
    const top = members.reduce((a, b) => (b.rank > a.rank ? b : a));
    if (centreItem && centreFree) {
      const cx = members.reduce((s, it) => s + it.center.x, 0) / members.length;
      const cz = members.reduce((s, it) => s + it.center.z, 0) / members.length;
      if (Math.hypot(cx - centreItem.center.x, cz - centreItem.center.z) < 320) return t('Центр');
    }
    return top.data.name;
  }
  let lastDeclutter = 0;
  function declutter(now, camDist) {
    if (now - lastDeclutter < 120) return;
    lastDeclutter = now;
    const placed = [];
    const onRoute = route ? new Set(route.stopIdx) : null;
    // the history route: its own stops win over the labels it hides
    const routeFocus = quest?.active ? (it) => it.labelEl.classList.contains('is-story-focus') : () => false;
    const rank = (it) => (it.index === active ? 2 : onRoute?.has(it.index) || routeFocus(it) ? 1 : 0);
    const order = marks.items
      .filter((it) => it.label.visible)
      .map((it) => {
        _v.copy(it.label.position).project(camera);
        const d = camera.position.distanceTo(it.label.position);
        return { it, sx: (_v.x * 0.5 + 0.5) * size.w, sy: (-_v.y * 0.5 + 0.5) * size.h, d, behind: _v.z > 1, score: it.rank / Math.max(1, d / 400) };
      })
      .sort((a, b) => rank(b.it) - rank(a.it) || b.score - a.score || a.d - b.d);

    // far zoom: greedy clusters around the highest-priority labels
    const clustering = camDist > CLUSTER_FROM && !route && !story?.active && !cinema?.active && !quest?.active;
    const seeds = [];
    if (clustering) {
      for (const o of order) {
        if (o.behind || o.it.index === active) continue;
        const s = seeds.find((c) => Math.hypot(c.sx - o.sx, c.sy - o.sy) < CLUSTER_PX);
        if (s) s.members.push(o);
        else seeds.push({ sx: o.sx, sy: o.sy, members: [o] });
      }
      // two bubbles never sit on each other: groups whose centres are
      // closer than two radii merge (bubbles are wider than a label)
      const mid = (s) => [s.members.reduce((a, o) => a + o.sx, 0) / s.members.length, s.members.reduce((a, o) => a + o.sy, 0) / s.members.length];
      for (let merged = true; merged; ) {
        merged = false;
        for (let a = 0; a < seeds.length && !merged; a++) {
          for (let b = a + 1; b < seeds.length; b++) {
            if (seeds[a].members.length < 3 || seeds[b].members.length < 3) continue;
            const [ax, ay] = mid(seeds[a]);
            const [bx, by] = mid(seeds[b]);
            if (Math.abs(ax - bx) < CLUSTER_PX * 2.4 && Math.abs(ay - by) < CLUSTER_PX * 0.8) {
              seeds[a].members.push(...seeds[b].members);
              seeds.splice(b, 1);
              merged = true;
              break;
            }
          }
        }
      }
    }
    const inCluster = new Set();
    const next = [];
    for (const s of seeds) {
      if (s.members.length < 3) continue;
      for (const o of s.members) inCluster.add(o.it);
      next.push({ members: s.members.map((o) => o.it) });
    }
    next.sort((a, b) => b.members.length - a.members.length);
    let centreFree = true;
    next.forEach((c, k) => {
      c.el = clusterEl(k);
      const n = c.members.length;
      c.el.textContent = '';
      const name = document.createElement('span');
      name.className = 'cluster-name';
      name.textContent = clusterName(c.members, centreFree);
      if (name.textContent === t('Центр')) centreFree = false;
      const count = document.createElement('span');
      count.className = 'cluster-count';
      count.textContent = `${n} ${placesWord(n)}`;
      c.el.append(name, count);
      c.el.title = c.members.map((it) => it.data.name).join(', ');
      c.el.hidden = false;
    });
    for (let k = next.length; k < clusterPool.length; k++) clusterPool[k].hidden = true;
    clusters = next;
    placeClusters();

    // thumbnails: the nearest shown labels, when close
    let thumbs = 0;
    for (const o of order) {
      const el = o.it.labelEl;
      const want = !o.behind && !inCluster.has(o.it) && o.d < THUMB_UNDER && thumbs < THUMB_MAX && !!o.it.data.image && !route;
      if (want) {
        thumbs++;
        const th = el.firstChild;
        if (th && !th.firstChild) {
          const img = document.createElement('img');
          img.alt = '';
          img.decoding = 'async';
          img.loading = 'lazy';
          th.append(img);
          loadPhoto(img, assetUrl(o.it.data.image), { host: th, quiet: true, prof: PROFILES.slow });
        }
      }
      el.classList.toggle('has-thumb', want);
    }

    // the UI is in the way too: a label under the header, the list or a
    // card hides (the callout names the active place itself)
    blocks = obstacles();
    const hits = (box) => blocks.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
    for (const o of order) {
      const el = o.it.labelEl;
      if (inCluster.has(o.it) || (o.it.index === active && ui.callout.open)) {
        el.classList.add('is-muted');
        continue;
      }
      const w = el.offsetWidth || 120;
      const h = (el.offsetHeight || 22) + 10;
      const box = { l: o.sx - w / 2 - 4, r: o.sx + w / 2 + 4, t: o.sy - h - 2, b: o.sy + 2 };
      const clash = placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
      const offEdge = box.l < 0 || box.r > size.w || box.t < 0; // a clipped name reads as a typo
      // a find-on-map candidate's small «?» marker shows even where it touches another
      const show = !o.behind && (!clash || o.it.index === active || el.classList.contains('is-quest-candidate')) && !hits(box) && !offEdge;
      el.classList.toggle('is-muted', !show);
      if (show) placed.push(box);
    }
    // a bubble hides the labels it overlaps too
    for (const c of clusters) {
      const r = c.el.getBoundingClientRect();
      for (const o of order) {
        if (inCluster.has(o.it) || o.it.index === active || o.it.labelEl.classList.contains('is-muted')) continue;
        if (o.sx > r.left - 50 && o.sx < r.right + 50 && o.sy > r.top - 4 && o.sy < r.bottom + 30) o.it.labelEl.classList.add('is-muted');
      }
    }
  }
  let blocks = [];
  function obstacles() {
    const out = [];
    const add = (el) => {
      if (!el || el.hidden) return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.bottom > 0 && r.top < size.h) out.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
    };
    for (const el of document.querySelectorAll('.topbar > .brand, .topbar > .search, .topbar > .modes, .topbar > .tools-toggle, .topbar > .life-badge')) add(el);
    const side = document.querySelector('.side');
    if (side && getComputedStyle(side).opacity !== '0') add(side);
    if (ui.isOpen()) add(document.getElementById('detail'));
    if (ui.routeOpen()) add(document.getElementById('route-panel'));
    if (ui.callout.open) add(document.querySelector('#callout .callout-inner'));
    return out;
  }
  // bubbles sit on the members' mean screen point, every frame
  function placeClusters() {
    for (const c of clusters) {
      let x = 0;
      let y = 0;
      let n = 0;
      for (const it of c.members) {
        _v.copy(it.label.position).project(camera);
        if (_v.z > 1) continue;
        x += (_v.x * 0.5 + 0.5) * size.w;
        y += (-_v.y * 0.5 + 0.5) * size.h;
        n++;
      }
      const cx = x / Math.max(1, n);
      const cy = y / Math.max(1, n) - 16;
      const blocked = blocks.some((p) => cx > p.l - 40 && cx < p.r + 40 && cy > p.t - 10 && cy < p.b + 10);
      c.el.classList.toggle('is-off', !n || blocked);
      if (n) c.el.style.transform = `translate(${(x / n).toFixed(1)}px, ${(y / n).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // The callout follows its pin: projected each frame, kept in the free
  // part of the screen (below the header, right of the list).
  const _pin = new THREE.Vector3();
  function placeCallout() {
    if (!ui.callout.open) return;
    const it = marks.items[active];
    if (!it) return;
    _pin.set(it.center.x, it.pinY ?? it.top, it.center.z).project(camera);
    const x = (_pin.x * 0.5 + 0.5) * size.w;
    const y = (-_pin.y * 0.5 + 0.5) * size.h;
    const on = _pin.z < 1 && x > -20 && x < size.w + 20 && y > -20 && y < size.h + 20;
    const side = sideRect();
    ui.callout.place({ x, y, on }, { left: (side ? side.right : 0) + 16, top: 84, right: size.w - 16, bottom: size.h - 16 });
  }
  let sideBox = null;
  let sideBoxAt = 0;
  function sideRect() {
    const now = performance.now();
    if (!sideBox || now - sideBoxAt > 500) {
      const s = document.querySelector('.side');
      const r = s?.getBoundingClientRect();
      sideBox = r && r.width && getComputedStyle(s).opacity !== '0' ? r : { right: 0 };
      sideBoxAt = now;
    }
    return sideBox;
  }

  // Render loop; paused while the tab is hidden or the panorama is open,
  // time base reset on return.
  let raf = 0;
  let first = true;
  let last = performance.now();
  let clock = 0; // not `t`: that name is the translation function
  let cityCasts = true;
  let castWalk = false; // walk-lod.js rule in force on the last frame
  let simAcc = 0; // time owed to the simulations (life.js) at a reduced rate
  let lastLabelPass = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    // a 120 Hz panel below Ultra draws every other frame (perf.js): half the
    // GPU work and heat for the same 60 fps
    if (perf.shouldSkip(now, last)) return;
    const rawDt = Math.max(0, (now - last) / 1000);
    last = now;
    const dt = Math.min(rawDt, 1 / 30);
    clock += dt;
    renderer.info.reset();
    if (!walk?.active) mapPad?.update(dt);
    // the intro owns the camera while it plays; then the rig does
    // (walk mode owns it while it is on, and stands lower than the orbit floor)
    if (!intro?.update(rawDt) && !walk?.update(dt)) rig.update(dt, now, rawDt);
    missions?.update(dt);
    debug.rides?.update(dt);
    debug.streetSounds?.update(dt);
    debug.voices?.update(dt);
    festas?.update(dt);
    const mapTarget = walk?.active || game?.active || intro?.active ? null : rig.controls.target;
    if (!dressingLoad && debug.ready && mapTarget) dressTheMap?.(mapTarget, camera.position);
    dressing?.update(dt, mapTarget);
    dressingModels?.update(dt);
    carousel?.update(dt);
    ferris?.update(dt);
    oneTree?.update(dt);
    if (dressing) { // the Natal stage over the Praça fountain: hide the basin and the jet while it stands
      fountainCover ??= createFountainCover({ items: marks.items, onCover: (on) => { fountainCovered = on; } });
      fountainCover.sync(dressing.state.covers);
      if (life?.fountains) life.fountains.control.cover = fountainCovered;
    }
    if (play3Walk) try { play3Walk.update(); } catch (e) { console.warn('[braga] play3 walk failed', e); try { play3Walk.dispose(); } catch { /* gone */ } play3Walk = null; }
    play3Vfx?.update(dt);
    salute?.update(dt);
    if (debug.ready && hourBell) try { hourBell.update(); } catch (e) { console.error('[braga] hour bell failed', e); hourBell = null; }
    if (debug.ready && midnight) try { midnight.update(dt); } catch (e) { console.error('[braga] midnight failed', e); try { midnight.dispose(); } catch { midnight = null; } midnight = null; }
    pets?.update(dt);
    if (learn) try { learn.update(dt); } catch (e) { console.error('[braga] learn failed', e); try { learn.dispose(); } catch { /* gone */ } learn = null; }
    social?.update(dt);
    updateRodovia(dt);
    updateLocals(dt);
    ringRun?.update(dt);
    openCafeDoor()?.update();
    coder?.update(dt);
    // never below the ground, whoever moved the camera (parallax included)
    const floorY = heightAt(camera.position.x, camera.position.z) + (walk?.active || corrida?.onFoot ? 0.38 : 2);
    if (camera.position.y < floorY) camera.position.y = floorY;
    const camDist = intro?.active ? camera.position.distanceTo(home.target) : camera.position.distanceTo(rig.controls.target);
    // near plane follows the orbit distance: 0.5 units (2 m) in a close-up,
    // up to 6 units over the whole city, for depth precision far away
    // walk mode: 0.3 m, so a wall beside the walker is not cut open
    const near = walk?.active || corrida?.onFoot ? 0.075 : THREE.MathUtils.clamp(camDist * 0.004, 0.5, 6);
    if (Math.abs(near - camera.near) > camera.near * 0.1) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.userData.focus = rig.controls.target;
    // the walk profile follows the walker; a walk that ended by any path
    // the onExit hook missed (a failed start) still gets it reverted
    if (WALK_LOD.on) {
      if (walk?.active || corrida?.onFoot) {
        const p = walk?.active ? walk.position : camera.position;
        WALK_LOD.x = p.x;
        WALK_LOD.z = p.z;
        ground.userData.setWalkWindow(p.x, p.z, WALK_GROUND); // rebuilt after 375 m of walking
      } else walkProfile.revert();
    }
    // building shadows only when they can be seen: from far away they are
    // sub-pixel and cost one draw call per tile in the shadow pass.
    // Walk mode: only the meshes near the walker (walkCasts, the same rule
    // tiles.js and buildings-ms.js apply), every 15 frames as it moves.
    const castCity = camDist < 4000;
    const castTick = WALK_LOD.on !== castWalk || (WALK_LOD.on && (debug.frames || 0) % 15 === 7);
    castWalk = WALK_LOD.on;
    if (castCity !== cityCasts || castTick) {
      cityCasts = castCity;
      for (const m of city.group.children) m.castShadow = castCity && walkCasts(m);
    }
    debug.frames = (debug.frames || 0) + 1;
    atmosphere.update(rawDt, camera);
    const night = atmosphere.night;
    BUILDING_UNIFORMS.uNight.value = night;
    roadLayer.setNight(night);
    roadLayer.setWaterLine(camDist > 320);
    roadLayer.setViewDistance(camDist);
    walls.setViewDistance(walk?.active ? 0 : camDist);
    schools?.setViewDistance(walk?.active ? 0 : camDist);
    wayside.setViewDistance(walk?.active ? 0 : camDist);
    lightInfo.color.copy(atmosphere.sun.color).multiplyScalar(atmosphere.sun.intensity);
    lightInfo.ambient.copy(atmosphere.state.mid).multiplyScalar(0.35 * atmosphere.state.env);
    lightInfo.ambient.add(_amb.copy(atmosphere.hemi.color).multiplyScalar(atmosphere.hemi.intensity * 0.5));
    // nature, tiles, life and seasons are null until deferLayers built them
    const onFoot = !!(walk?.active || corrida?.onFoot);
    const seesAsRunner = corrida?.onFoot && rig.touring;
    const placeFocus = walk?.active || seesAsRunner ? camera.position : rig.controls.target;
    places?.update(camera.position, dt, onFoot, placeFocus);
    placeMoments.update(camera.position, dt, night, placeFocus);
    nature?.update(reducedMotion ? 0 : dt, camera, lightInfo); // no sway or ripples under reduced motion
    // tiles.js advances the fade clock the MS buildings read; while the ring
    // layer is off (no tiles), this loop does, or MS buildings never fade in
    if (tiles) tiles.update(rawDt);
    else BUILDING_UNIFORMS.uClock.value += rawDt;
    ms?.update(rawDt);
    // traffic, birds, funicular, fountains, weather (life.js) at the class's
    // simulation rate: the time of the skipped frames is handed over at once
    simAcc = Math.min(simAcc + dt, 0.25);
    if (rates.simHz >= 58 || simAcc >= 1 / rates.simHz - 0.001) {
      life?.update(simAcc, camDist);
      simAcc = 0;
    }
    seasons?.update(rawDt); // season blend, leaves, snow, quality (seasons.js)
    marks.updatePins(clock, !reducedMotion, camera.position);
    pulseHoverPin(rawDt);
    game?.update(dt); // Azulejo: fog reveal, beacons, scanning, combo (game.js)
    // light mode: the landmarks are the only shadow casters. Several modules
    // turn casting back on by view distance, so this runs every frame.
    if (LITE) {
      if (debug.frames % 60 === 1) liteNoCast = scene.children.filter((c) => LITE_NO_CAST.has(c.name));
      for (const g of liteNoCast) g.traverse(noCast);
      // ... and only those within 1200 units (4.8 km) of the camera
      for (const m of marks.group.children) {
        if (!m.isMesh) continue;
        m.userData.liteCast ??= m.castShadow;
        m.castShadow = m.userData.liteCast && camDist < 4000 && m.position.distanceToSquared(camera.position) < 1200 * 1200 && walkCasts(m);
      }
    }
    cullCells();
    // Natal lights on, night, the walker near the lit props (festive-light.js): warm fill; near the tree also a freer bloom
    let natalK = 0, treeK = 0;
    marketIsOn = !!walk?.active && nearMarket(dressing?.state.stalls ?? [], walk.position.x, walk.position.z, METRES_PER_UNIT);
    if (walk?.active && dressing?.state.lit?.length) {
      const wp = walk.position;
      const dark = Math.min(1, night * 1.5);
      natalK = festiveGlow(dressing.state.lit, wp.x, wp.z, METRES_PER_UNIT) * dark;
      treeK = festiveGlow(dressing.state.lit.filter(isTree), wp.x, wp.z, METRES_PER_UNIT) * dark;
    }
    warmFill.intensity = 0.35 * natalK; // ambient irradiance is times albedo / pi: 0.35 adds about a ninth of the albedo, warm
    if (fx.enabled) {
      fx.update(rawDt, atmosphere.sunDir, night, walk?.active ? 1 - 0.8 * treeK : 0);
      fx.render();
    } else {
      renderer.render(scene, camera);
    }
    // labels project and write their styles at the class's label rate (30 Hz
    // on High, 10 Hz on Low); the declutter pass keeps its own cadence
    if (now - lastLabelPass >= 1000 / rates.labelHz - 2) {
      lastLabelPass = now;
      labelRenderer.render(scene, camera);
      placeCafePin();
      placeClusters();
      fadeLabels(camDist);
      instruments.update(camera, rig.controls.target, size.h);
    }
    declutter(now, camDist);
    placeCallout();
    debug.calls = renderer.info.render.calls;
    debug.triangles = renderer.info.render.triangles;
    if (first) {
      // the boot view drew the first frame and hid the loader; this is the
      // first full frame (controls live). __braga.ready follows the deferred
      // layers (deferLayers).
      first = false;
      mark('interactive');
      debug.interactive = true;
      if (handoff.start) arriveFromHome(handoff.start);
      emit('city_opened', { city: CITY.id, lang: language });
    }
    perf.frame(now, rawDt * 1000);
    if (debug.frames % 30 === 0) debug.frameMs = perf.stats().p50;
    if (debug.frames === 3) logStats();
  }

  // light mode: the scene groups that never cast (all but the landmarks)
  const LITE_NO_CAST = new Set(['buildings', 'buildings-ms', 'tiles', 'nature', 'life', 'roads']);
  let liteNoCast = [];
  const noCast = (o) => {
    o.castShadow = false;
  };

  // Labels fade with distance relative to the view: in a close-up, far
  // landmarks give way; over the whole city every label stays.
  const _lp = new THREE.Vector3();
  function fadeLabels(camDist) {
    const lim = Math.max(camDist * 2.4, 900);
    for (const it of marks.items) {
      const d = camera.position.distanceTo(_lp.copy(it.label.position));
      const f = it.index === active ? 1 : 1 - THREE.MathUtils.smoothstep(d, lim, lim * 1.7);
      if (Math.abs((it._fade ?? -1) - f) > 0.02) {
        it._fade = f;
        it.labelEl.style.setProperty('--fade', f.toFixed(2));
        it.labelEl.classList.toggle('is-far', f < 0.05);
      }
    }
  }

  // Once after load: what the first views cost, and what the scene holds.
  function logStats() {
    let sceneTris = 0;
    let meshes = 0;
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || /-run\d$/.test(o.name)) return;
      meshes++;
      const g = o.geometry;
      sceneTris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    });
    const stats = {
      drawCalls: renderer.info.render.calls,
      frameTriangles: renderer.info.render.triangles,
      sceneTriangles: Math.round(sceneTris),
      meshes,
      buildings: city.stats,
      landmarks: marks.report,
      nature: nature?.stats ?? null,
      lamps: roadLayer.counts.lamps,
      fx: fx.enabled,
      time: atmosphere.time,
      shadowMap: atmosphere.sun.shadow.mapSize.x,
      metresPerUnit: METRES_PER_UNIT,
      terrain: { source: terrain.source, datumM: +terrain.datum.toFixed(1), pads: terrain.pads.length },
    };
    debug.stats = stats;
    console.info(
      `[braga] stats: ${stats.drawCalls} draw calls, ${stats.frameTriangles} triangles this frame; scene ${stats.sceneTriangles} triangles in ${meshes} meshes; buildings ${city.stats.built} in ${city.stats.tiles} tiles (${city.stats.triangles} tris), skipped ${city.stats.skippedOutline + city.stats.skippedPlan} under landmarks`,
    );
    console.table(marks.report);
  }
  function pauseLoop() {
    paused = true;
    debug.loopPaused = true;
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function resumeLoop() {
    paused = false;
    debug.loopPaused = false;
    if (document.hidden || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    const sounds = walk?.audio.context;
    (document.hidden ? sounds?.suspend() : sounds?.resume())?.catch(() => {});
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf && !paused) {
      last = performance.now(); // reset the time base after the pause
      raf = requestAnimationFrame(frame);
    }
  });

  // Compass (click: north up) and scale bar.
  const instruments = createInstruments({
    onNorth: () => {
      const tgt = rig.controls.target;
      const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(tgt));
      if (Math.abs(s.theta) < 0.01) return;
      rig.flyTo(tgt.clone().add(new THREE.Vector3().setFromSphericalCoords(s.radius, s.phi, 0)), tgt, 0.9);
    },
  });

  mark('ui');
  setFx(fxWanted);
  // the intro (made with the boot view) hands the camera to the rig
  introDoneHook = () => {
    rig.controls.target.copy(home.target);
    rig.controls.update();
    // the first stats were taken at the intro's first pose: log the overview
    requestAnimationFrame(() => requestAnimationFrame(() => logStats()));
  };

  // Nature, the streamed tiles, life and the seasons: after the full loop
  // runs, when the browser is idle (each one is a long task on a phone, so
  // they wait for the intro to land, 6 s at most). __braga.ready after them.
  const until = async (test) => {
    while (!test()) await nextFrame();
  };
  const begun = async (name, isActive) => {
    await until(() => handoff.over || isActive() || (modeRequest > 0 && modeLoading !== name));
    return !handoff.over && !!isActive();
  };
  const wholeCity = () => until(() => debug.ready || handoff.over);
  const dressed = () => {
    const from = performance.now();
    return until(() => walk.hero || handoff.over || performance.now() - from > DRESS_WAIT_MS);
  };
  async function arriveFromHome({ kind, game: wanted }) {
    try {
      if (kind === 'walk') {
        if (await begun('walk', () => walk?.active)) {
          walk.turn(CATHEDRAL_STREET.yaw, CATHEDRAL_STREET.pitch);
          await dressed();
        }
      } else if (wanted === 'history') {
        if (await begun('quest', () => quest?.active)) await wholeCity();
      } else if (wanted === 'azulejo') {
        if (await begun('game', () => game?.active)) await wholeCity();
      } else if (kind === 'play' && await begun('walk', () => walk?.active)) {
        if (needsWholeCity({ kind, game: wanted })) await wholeCity();
        if (streetFirst) await streetLaid;
        await Promise.race([rodoviaTextLoad, until(() => handoff.over)]);
        if (!handoff.over) await rodoviaText?.menu.start(wanted);
        await dressed();
      }
    } catch (e) {
      console.warn(`[braga] ${wanted ?? kind} did not start from home`, e);
    }
    handoff.arrived();
    if (homeStart?.park && walk?.active) {
      startGovernor();
      await until(leavesThePark);
    } else await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    wantWholeCity();
  }
  const SETTLE_MS = 700;
  const DRESS_WAIT_MS = 5000;
  const GOVERNOR_WARM_UP_MS = 2500;
  const LONGEST_STREET_MS = 20000;
  const leavesThePark = () => !walk?.active || !!hud?.openId || Math.hypot(walk.position.x - startAt.x, walk.position.z - startAt.z) > nearU * 0.8 || !!newYearIsNear?.();
  let governed = false;
  const startGovernor = () => {
    if (governed) {
      perf.holdGovernor(GOVERNOR_WARM_UP_MS);
      return;
    }
    governed = true;
    perf.marks = () => debug.timing;
    perf.scene = () => ({ tris: debug.triangles, calls: debug.calls });
    perf.start(applyKnobs);
    perf.warmUntil = performance.now() + GOVERNOR_WARM_UP_MS;
  };
  async function deferLayers() {
    const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 300 }) : setTimeout(r, 60)));
    const t0 = performance.now();
    while (intro?.active && performance.now() - t0 < 6000) await nextFrame();
    const step = async (name, fn) => {
      await idle();
      try {
        await fn();
      } catch (e) {
        console.error(`[braga] ${name} failed`, e);
      }
    };
    const buildPlants = () => step('nature', buildNatureLayer);
    const buildPlaceDetails = () => nature && import('./place-detail.js').then(({ createPlaceDetails }) => {
      places = createPlaceDetails({ items: marks.items, material: marks.material, nature, heightAt, project, buildings: city.footprints, roads: roads.features, lite: LITE, reducedMotion, debug });
    }).catch((e) => console.warn('[braga] close detail off', e));
    const buildLife = () => step('life', async () => {
      // footprints, outlines: where the people of streetscape.js may not walk
      life = createLife({ renderer, scene, camera, atmosphere, project, heightAt, roads, items: marks.items, nature: nature ?? { data: loaded.nature, openAt: (x, z) => (nature ?? streetLand)?.openAt(x, z) ?? false }, fx, reducedMotion, mobile: LITE, lite: LITE, debug, setHash: () => setHash(currentHash()), footprints: solidPolys, outlines, pools, gardens: pavedGardens(fits, outlines, 1 / METRES_PER_UNIT), terraces: terracesOfFits(fits, 1 / METRES_PER_UNIT), roadGroup: roadLayer.group, crowdAt: (ymd, hour) => calendarCrowdAt(ymd, hour) ?? (marketIsOn ? 'market-evening' : null), hero: () => (walk?.active ? walk.position : null), showGreeting: createGreetingBubble(camera), onFunicularRing: createFunicularNotice({ metre: 1 / METRES_PER_UNIT, getWalk: () => walk, say: sayAnywhere, t }), clearStreet: rodoviaZone ? (street) => rodoviaCore.clearStreetscape(street, rodoviaZone, project) : null, layers: { street: layers.on('street'), live: layers.on('live') } });
      const cathedral = debug.landmarks.find((mark) => mark.id === 'se-braga');
      if (cathedral) hourBell = createHourBell({ tower: cathedral, metre: 1 / METRES_PER_UNIT, getWalk: () => walk, hourNow: () => sceneClock()?.hour ?? null, quiet: () => { const show = midnight?.state; return !!(show?.eve || show?.round); }, say: sayAnywhere, t });
      // the status pill follows the first load of the two life layers
      if (layers.on('street')) track('street', life.setStreet(true));
      if (layers.on('live')) track('live', life.setLive(true));
      quest?.lifeReady();
      if (streetFirst) await Promise.race([life.street?.ready, new Promise((resolve) => setTimeout(resolve, LONGEST_STREET_MS))]);
    });
    if (streetFirst && nearFirst) {
      if (!LITE && layers.on('street')) await step('street land', buildStreetLand);
      await buildLife();
      mark('street');
      streetIsLaid();
      await farDone;
      life?.landmarksReady();
      await buildPlants();
    } else {
      await farDone;
      await buildPlants();
      await buildLife();
      streetIsLaid();
    }
    buildPlaceDetails();
    await step('seasons', () => {
      seasons = createSeasons({ renderer, scene, camera, atmosphere, nature, fx, weather: life?.weather, terrain, ui, reducedMotion, mobile: LITE, lite: LITE, debug });
    });
    mark('life');
    // the "In the city" tool: once life and the seasons exist, so the list
    // reads the scene clock and "Go there" never waits for the city
    if (life && seasons) calendarLoad.then((entries) => {
      if (entries.length) cal = mountCalendar({ entries, now: () => life.live.now(), onGo: goThere, onOpen: closeOthers, toast: ui.toast, hud, getMode: () => hud?.mode ?? 'map' });
      if (entries.length && !handoff.start) import('./event-nudge.js').then(({ initEventNudge }) => {
        debug.eventNudge = initEventNudge({ entries, now: () => life.live.now(), onGo: goThere, kiosk: !!kioskCfg, play: PLAY, isBusy: () => !debug.ready || !!(debug.firstRun?.active || intro?.active || walk?.active || game?.active) });
      }).catch(() => {});
    });
    if (CITY.balcony_coder) {
      import('./balcony-coder.js').then(({ createBalconyCoder }) => {
        coder = createBalconyCoder({ scene, camera, project, heightAt, footprints: city.footprints, config: CITY.balcony_coder, city: CITY.id, hud, getWalk: () => walk, getNight: () => atmosphere.night, isHidden: () => !!(game?.active || intro?.active) });
        debug.coder = coder;
      }).catch((e) => console.warn('[braga] balcony coder failed', e));
    }
    await nextFrame();
    mark('ready');
    debug.ready = true;
    if (params.has('live')) {
      const [{ createFree }, { areaOf }] = await Promise.all([import('./corrida/free.js'), import('./locate-core.js')]);
      debug.free = createFree({ scene, camera, rig, project, heightAt, metre: M, bbox: areaOf(CITY), id: params.get('live') });
      return;
    }
    if (params.has('corrida')) {
      const { createCorrida } = await import('./corrida/corrida.js');
      corrida = debug.corrida = createCorrida({ scene, camera, rig, project, heightAt, atmosphere, walkProfile, metre: M, liveId: params.get('r') });
      return;
    }
    // first visit only: a short skippable guide, never before the scene is ready
    if (!handoff.start) import('./first-run.js').then(({ initFirstRun }) => {
      debug.firstRun = initFirstRun({ kiosk: !!kioskCfg, play: PLAY, isReady: () => !intro?.active });
    }).catch(() => {});
    if (new URLSearchParams(location.search).get('edit') === 'route') {
      import('./route-editor.js').then(({ installRouteEditor }) => {
        const stopPreview = () => {
          if (!tour) return;
          rig.stopDrive();
          tour = null;
          routeLayer.pulse(-1);
        };
        routeEditor = debug.routeEditor = installRouteEditor({
          landmarks,
          city: CITY.id,
          language,
          bbox: CITY.wide_bbox,
          hooks: {
            show: (r, { fit = false } = {}) => {
              stopPreview();
              const built = routeLayer.show(r);
              if (fit || !routeEditorFitted) rig.fitBox(built.box, freeView());
              routeEditorFitted = true;
              debug.editPreview = { id: r.id, stops: r.stops.length, total: +built.path.total.toFixed(0) };
            },
            // the fly-along of the app's own route tour, on the draft
            play: (r, onEnd) => {
              stopPreview();
              const built = routeLayer.show(r);
              tour = createFlyAlong(built.path, {
                reducedMotion,
                heightAt,
                lateral: window.innerWidth > 900 ? 0.3 : 0,
                onStop: (k) => { if (!reducedMotion) routeLayer.pulse(k); debug.tourStops = (debug.tourStops || 0) + 1; },
                onEnd: () => { tour = null; routeLayer.pulse(-1); onEnd(); },
              });
              rig.drive(tour);
              debug.tour = tour;
              debug.tourStops = 0;
            },
            stop: stopPreview,
            clear: () => { stopPreview(); routeLayer.clear(); },
          },
        });
      }).catch((e) => console.warn('[braga] route editor off', e));
    }
    if (kioskCfg) {
      import('./kiosk.js').then(({ installKiosk }) => {
        kiosk = debug.kiosk = installKiosk({
          config: kioskCfg,
          startLoop: () => startMode('cinema'),
          stopFilm: () => cinema.stop(),
          // close what the visitor opened, each through its owner, then fly
          // home: the film flies in from the camera, and from a far corner
          // that takes long
          goHome: () => {
            cinema.stop(); // a clean start for the loop; stop() does not fire onEnd
            for (const m of [quest, walk, story, game]) m?.stop();
            cancelModeLoad();
            closeOthers();
            closeSheet();
            cal?.close({ focus: false });
            panorama.close();
            ui.lightbox.close();
            debug.offline?.close();
            ui.setLegend(false);
            ui.tools.set(false, { focus: false });
            ui.atmo.close();
            rig.flyTo(home.position, home.target, HOME_FLY_SEC);
            return homeDelayMs();
          },
        });
        if (kioskEnded) kiosk.filmEnded();
      }).catch((e) => console.warn('[braga] kiosk off', e));
    }
    // "Download Braga for offline" (src/offline-ui.js): an entry in the menu; it never downloads by itself
    import('./offline-ui.js').then((m) => { debug.offline = m.installOffline({ hud, mountTool }); }).catch((e) => console.warn('[braga] offline panel off', e));
    // network (net-quality.js): the note goes out as a toast, which the HUD shows
    // in walk mode; when nothing is known yet, one small request measures the RTT
    debug.net = perf.net;
    perf.net.on((cls, prev) => {
      if (cls === 'offline') ui.toast(t('Нет сети — показан сохранённый город'), 6000);
      else if (prev === 'offline') ui.toast(t('Сеть снова есть'), 3000);
    });
    if (!perf.net.online) ui.toast(t('Нет сети — показан сохранённый город'), 6000);
    perf.net.probeIfUnknown(`${import.meta.env.BASE_URL}manifest.webmanifest`);
    // from here the governor judges frames (after a 2.5 s warm-up for the
    // shader compiles and the first tile batches)
    startGovernor();
    // The road layer's cell order (cell-runs.js), one object per idle slot,
    // inside the governor's warm-up: it would hold the first full frame and
    // `ready` back (porto-3d measured 60 ms on a desktop, 350 ms at 6x CPU).
    // Until an object is sorted it draws whole.
    try {
      while (roadLayer.prepareCells(1) > 0) await idle();
      mark('roadCells');
    } catch (e) {
      console.error('[braga] road cells failed', e);
    }
  }

  // ------------------------------------------------------------ layers
  // From lisboa-3d. The load of a switched-on layer that has one promise
  // (street, live): { active, error, endedAt } for the status pill and the
  // panel.
  const tasks = {};
  function track(id, promise) {
    const task = (tasks[id] = { active: true, error: false, endedAt: 0 });
    Promise.resolve(promise)
      .then((ok) => {
        task.active = false;
        task.error = ok === false;
        task.endedAt = Date.now();
      })
      .catch(() => {
        task.active = false;
        task.error = true;
        task.endedAt = Date.now();
      });
  }
  const LAYER_LABEL = { street: 'Уровень улицы', live: LIVE_NAME };
  function stateOf(id) {
    if (!layers.on(id)) return 'off';
    if (id === 'ring' || id === 'ms') {
      const src = id === 'ring' ? tiles : ms;
      if (!src) return 'waiting';
      // switched on, its index on the way, no tile asked for yet: loading,
      // not "loaded" (it said loaded for the first half second)
      if (!src.begun || src.wave.snapshot().active) return 'loading';
      return src.stats.stuck > 0 ? 'failed' : 'ready';
    }
    const task = tasks[id];
    if (!task) return 'waiting';
    return task.active ? 'loading' : task.error ? 'failed' : 'ready';
  }
  // what the pill reads: one entry for the area (ring and MS tiles of this
  // camera move together), one per layer load
  function sources() {
    const out = [];
    const waves = [layers.on('ring') && tiles, layers.on('ms') && ms].filter(Boolean).map((s) => ({ w: s.wave.snapshot(), stuck: s.stats.stuck || 0 }));
    if (waves.length) {
      out.push({
        id: 'area',
        kind: 'area',
        active: waves.some((x) => x.w.active),
        // a finished wave of one source does not count into the other's
        done: waves.reduce((a, x) => a + (x.w.active ? x.w.done : 0), 0),
        total: waves.reduce((a, x) => a + (x.w.active ? x.w.total : 0), 0),
        stuck: waves.reduce((a, x) => a + x.stuck, 0),
        endedAt: Math.max(0, ...waves.map((x) => x.w.endedAt)),
      });
    }
    for (const id of ['street', 'live']) {
      const task = tasks[id];
      if (task && layers.on(id)) out.push({ id, kind: 'layer', label: LAYER_LABEL[id], active: task.active, done: 0, total: 0, error: task.error, endedAt: task.endedAt });
    }
    return out;
  }
  function retryLayer(id) {
    if (id === 'area') {
      tiles?.retry();
      ms?.retry();
    } else if (id === 'street' && life) track('street', life.retryStreet());
    else if (id === 'live' && life) track('live', life.setLive(true));
  }
  layers.onChange((id, on) => {
    if (id === 'ring') {
      if (!on) tiles?.setEnabled(false);
      else if (tiles) tiles.setEnabled(true);
      else startRing(); // waits for nature when it does not exist yet
    } else if (id === 'ms') {
      if (!on) ms?.setEnabled(false);
      else if (ms) ms.setEnabled(true);
      else ms = createMs();
    } else if (id === 'street') {
      // before life exists, deferLayers reads the switch itself
      if (life && on) track('street', life.setStreet(true));
      else if (life) life.setStreet(false);
    } else if (id === 'live') {
      if (life && on) track('live', life.setLive(true));
      else if (life) life.setLive(false);
    }
  });
  const layersUI = createLayersUI({ layers, stateOf, sources, retry: retryLayer, reducedMotion });
  debug.layersUI = layersUI;
  // the phone map screen (<= 600 px): one bottom sheet and one column of round buttons
  debug.phone = installPhoneV2();

  loader.set(0.95, t('Первый кадр'));
  await nextFrame();
  mark('preFrame');
  boot.stop();
  stopBoot = null;
  frame();
  if (nearFirst) farDone = finishCity();
  if (aoLate) {
    // the far ground AO, in 20 ms slices between frames
    const refine = () => (ground.userData.refineAo(20) ? setTimeout(refine, 0) : mark('groundAo'));
    wholeCityWanted.then(refine);
  }
  deferLayers();

  applyHash();
  window.addEventListener('hashchange', applyHash);

  Object.assign(debug, { select, close, openRoute, exitRoute, startTour, stopTour, ui, panorama, routes, rig, landmarksRealScale: marks.realScale, shrink: marks.shrink });
  Object.defineProperty(debug, 'touring', { get: () => !!tour });
  installShare({ renderer, scene, camera, fx, setFx, atmosphere, roadLayer, routeLayer, marks, landmarks, routes, ui, getSize: () => size, beforeRender: cullCells });
  // the talking guide (guide.js, api/guide.js) is parked until later; ?guide=1 turns it on for testing
  if (new URLSearchParams(location.search).get('guide') === '1') {
    import('./guide.js').then(({ createGuide }) => {
      guide = createGuide({ landmarks, select, getActive: () => active, project, rig, reducedMotion, debug, hud, getMode: () => hud?.mode ?? 'map', getWalkPos: () => (walk?.active ? walk.position : null) });
    }).catch(() => ui.toast(t('Не удалось загрузить гида'), 4000));
  }
}

// The city config first (cities/<id>.json), then its model registry, then
// the scene. The static shell is Braga's; applyCityShell() renames it.
loadCity()
  .then(async (city) => {
    debug.city = city;
    mark('city');
    attachAnalytics(city.analytics); // off on local hosts and for a city that names no provider
    applyCityShell();
    await loadCityModels(city.id);
    mark('models');
    return start();
  })
  .catch((err) => {
    console.error('[braga] start failed', err);
    stopBoot?.();
    handoff.arrived();
    const msg = t('Не удалось запустить карту. Нужен браузер с поддержкой WebGL.');
    const text = document.getElementById('loader-text');
    const loaderEl = document.getElementById('loader');
    const link = textRoutes();
    if (text && loaderEl && !loaderEl.classList.contains('is-done')) {
      text.textContent = msg;
      if (link) text.append(' ', Object.assign(document.createElement('a'), link));
      loaderEl.classList.add('is-error');
    } else if (!debug.interactive) {
      // the boot view already removed the loader: say it over the map
      const box = document.createElement('p');
      box.setAttribute('role', 'alert');
      box.textContent = msg;
      box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99;max-width:min(90vw,420px);margin:0;padding:14px 18px;border-radius:10px;background:rgba(20,16,12,0.88);color:#e8a35a;font:14px/1.4 system-ui,sans-serif;text-align:center';
      document.body.append(box);
    }
  });
