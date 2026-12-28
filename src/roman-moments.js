import { S } from './geo.js';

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

const MOMENTS = {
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

export function createRomanMoments({ items, glow, getWalk, say, t, reducedMotion = false }) {
  const places = items.filter(({ data }) => MOMENTS[data.id]).map((item) => ({ item, moment: MOMENTS[item.data.id], told: false }));
  let seconds = 0;

  const metresTo = ({ item }, point) => item.fit.box.distanceToPoint(point) / S;

  function isInside({ item, moment: { room } }, { x, z }) {
    const { ex, ez } = item.fit.frame;
    const pivot = item.meshes[0].position;
    const [dx, dz] = [(x - pivot.x) / S, (z - pivot.z) / S];
    const along = dx * ex.x + dz * ex.z;
    const across = dx * ez.x + dz * ez.z;
    return along > room.south && along < room.north && across > room.west && across < room.east;
  }

  function shine({ item, moment }) {
    const { ex, ez } = item.fit.frame;
    const { x: ox, y: oy, z: oz } = item.meshes[0].position;
    moment.lights(seconds, reducedMotion).forEach(({ at: [x, y, z], reach, color }, i) => {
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
    say(t(place.moment.line));
  }

  return {
    update(eye, dt) {
      seconds += dt;
      const near = places.find((place) => place.item.ready && metresTo(place, eye) < SEEN_FROM_M);
      if (!near) {
        putOut();
        return;
      }
      shine(near);
      tell(near);
    },
  };
}
