import { createBandstandWaltz } from './bandstand-waltz.js';
import { S } from './geo.js';
import { BANDSTAND } from './models/avenida-plan.js';
import { ARCADA, STREET } from './models/praca-plan.js';
import { metresToBox, metresToOutline } from './subject-distance.js';

const SEEN_FROM_M = 160;
const SWEEP_SECONDS = 18;
const HEAT_SECONDS = 9;
const DARK = { at: [0, 0, 0], reach: 0, color: [0, 0, 0] };

const mix = (a, b, share) => a.map((value, axis) => value + (b[axis] - value) * share);
const scaled = (color, power) => color.map((value) => value * power);

function alongRoute(route, share) {
  const legs = route.length - 1;
  const leg = Math.min(legs - 1, Math.floor(share * legs));
  return mix(route[leg], route[leg + 1], share * legs - leg);
}

export function springLights(seconds, still) {
  const side = still ? 0.7 : Math.cos((seconds / SWEEP_SECONDS) * Math.PI * 2);
  return [
    { at: [1.2, 5.2, -0.4], reach: 13, color: [0.62, 0.56, 0.46] },
    { at: [-1.75, 1.75, side * 2.7], reach: 3.6, color: [2.6, 2.1, 1.35] },
  ];
}

const WARM_ROOMS = [[3.7, 0.3, -9.6], [3.2, 0.3, -6.4], [7.5, 0.3, -5.6], [7.6, 0.3, -2.8]];
const CHANGING_ROOM = [[-12, 0.35, -2.4], [-5.4, 0.35, -2.4]];
const FIRE = [2.9, 1.15, 0.32];

export function furnaceLights(seconds, still) {
  return [[WARM_ROOMS, 0], [CHANGING_ROOM, 0.5]].map(([route, delay]) => {
    const share = still ? 0.5 : (seconds / HEAT_SECONDS + delay) % 1;
    const power = still ? 1 : Math.min(1, share * 5, (1 - share) * 5) * (0.88 + 0.12 * Math.sin(seconds * 9 + delay * 7));
    return { at: alongRoute(route, share), reach: 5, color: scaled(FIRE, power) };
  });
}

const SOUTH_WALL = [[-6.6, 2.6, 0.6], [-6.6, 2.6, -4.4]];
const WEST_WALL = [[-4.2, 3.4, -6.6], [4.2, 3.4, -6.6]];

export function markLights(seconds, still) {
  const share = still ? 0.5 : 0.5 - 0.5 * Math.cos((seconds / SWEEP_SECONDS) * Math.PI * 2);
  return [SOUTH_WALL, WEST_WALL].map((route) => ({ at: alongRoute(route, share), reach: 4.2, color: [1.9, 1.45, 0.85] }));
}

const FOUNTAIN_LIGHT = { at: [-0.6, 3.6, -0.6], reach: 7, color: [0.3, 0.25, 0.16] };
const ARCADE_LIGHT = { at: [-7, 2, -38.6], reach: 11, color: [0.42, 0.33, 0.2] };

const ARCADE_LAMPS = Object.values(ARCADA.centres).map((x) => [x, STREET + 3.4, ARCADA.front - ARCADA.gallery * 0.4]);
const LAMP_ORANGE = [2.6, 1.15, 0.3];

function arcadeLights(seconds, still, night) {
  return ARCADE_LAMPS.map((at) => ({ at, reach: 17, color: scaled(LAMP_ORANGE, night) }));
}

const MOMENTS = {
  'praca-republica': {
    lights: arcadeLights,
    room: { south: -8, north: 82, west: -90, east: -36 },
    line: 'Найдите три вещи: мраморного кита в фонтане, железные кольца на парапете Аркады и колокольню, которая стоит на башне старого замка.',
  },
  'avenida-central': {
    room: { south: -34, north: 34, west: -165, east: 190 },
    line: 'Найдите три вещи: лиру на крыше эстрады, три каменных холма Браги и диск в память о визите папы. А если подняться на эстраду, заиграет вальс.',
    stage: { at: BANDSTAND.at, radius: 3.4, above: 2.4 },
  },
  'santa-barbara': {
    lights: () => [FOUNTAIN_LIGHT, ARCADE_LIGHT],
    room: { south: -21, north: 21, west: -29, east: 27 },
    withFlowers: 'Весной и летом на этих клумбах разные цветы.',
    line: 'Найдите три вещи: статую 2023 года на старом фонтане, гербы у дорожки и римские камни, выпуклые, как подушка, в стене дворца.',
  },
  'torre-menagem': {
    lights: markLights,
    room: { south: -16, north: 13, west: -13, east: 8 },
    line: 'На этих стенах 533 знака каменщиков. Найдите арбалет, ключ и лилию. А на западной стене, на высоте пяти метров, вырезана вара: мерка торговцев длиной 110 сантиметров.',
  },
  'fonte-idolo': {
    lights: springLights,
    room: { south: -16, north: 14.3, west: -3.3, east: 3.4 },
    line: 'Смотрите, как боковой свет проявляет буквы. Имя слева начинается с ICVS: начало CEL отбито. Полностью подпись Целика есть у ниши.',
  },
  'termas-romanas': {
    lights: furnaceLights,
    room: { south: -15.2, north: 15.3, west: -12, east: 12.6 },
    line: 'Огонёк показывает путь тепла: от печи под полом, между кирпичными столбиками. Раздевалку тоже грели.',
  },
};

export function createPlaceMoments({ items, glow, getWalk, say, t, lite = false, reducedMotion = false }) {
  const places = items.filter(({ data }) => MOMENTS[data.id]).map((item) => ({ item, moment: MOMENTS[item.data.id], told: false }));
  let seconds = 0;

  const waltz = createBandstandWaltz(() => {
    const audio = getWalk()?.audio;
    return { context: audio?.context, out: audio?.out, muted: audio?.sfxMuted };
  });

  const lit = places.filter(({ moment }) => moment.lights);

  function nearest(among, eye, focus) {
    let found = null;
    let reach = Infinity;
    for (const place of among) {
      if (!place.item.ready || metresToBox(place.item, eye) >= SEEN_FROM_M) continue;
      const metres = metresToOutline(place.item, focus);
      if (metres < reach) [found, reach] = [place, metres];
    }
    return found;
  }

  function placeOf(item, { x, z }) {
    const { ex, ez } = item.fit.frame;
    const pivot = item.meshes[0].position;
    const [dx, dz] = [(x - pivot.x) / S, (z - pivot.z) / S];
    return { along: dx * ex.x + dz * ex.z, across: dx * ez.x + dz * ez.z };
  }

  function isInside({ item, moment: { room } }, position) {
    const { along, across } = placeOf(item, position);
    return along > room.south && along < room.north && across > room.west && across < room.east;
  }

  function playOnStage() {
    const walk = getWalk();
    const band = places.find(({ item, moment }) => moment.stage && item.ready);
    if (!band || !walk) return;
    if (!walk.active) {
      waltz.update(false, Infinity);
      return;
    }
    const { stage } = band.moment;
    const { along, across } = placeOf(band.item, walk.position);
    const metres = Math.hypot(along - stage.at[0], across - stage.at[1]);
    const above = (walk.feetY - band.item.meshes[0].position.y) / S;
    waltz.update(metres < stage.radius && above > stage.above, metres);
  }

  function shine({ item, moment }, night) {
    const { ex, ez } = item.fit.frame;
    const { x: ox, y: oy, z: oz } = item.meshes[0].position;
    putOut();
    moment.lights(seconds, reducedMotion, night).forEach(({ at: [x, y, z], reach, color }, i) => {
      glow.uGlowAt.value[i].set(ox + (x * ex.x + z * ez.x) * S, oy + y * S, oz + (x * ex.z + z * ez.z) * S, reach * S);
      glow.uGlowColor.value[i].set(...color);
    });
  }

  function putOut() {
    glow.uGlowAt.value.forEach((at, i) => {
      at.set(...DARK.at, DARK.reach);
      glow.uGlowColor.value[i].set(...DARK.color);
    });
  }

  function tell(place) {
    const walk = getWalk();
    if (place.told || !walk?.active || !isInside(place, walk.position)) return;
    place.told = true;
    const { withFlowers, line } = place.moment;
    say([!lite && withFlowers, line].filter(Boolean).map((text) => t(text)).join(' '));
  }

  return {
    update(eye, dt, night = 0, focus = eye) {
      seconds += dt;
      playOnStage();
      const glowing = nearest(lit, eye, focus);
      if (glowing) shine(glowing, night);
      else putOut();
      const near = nearest(places, eye, focus);
      if (near) tell(near);
    },
  };
}
