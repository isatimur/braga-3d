import { loadCharacter } from './character-model.js';
import { createClimbBody } from './climb-body.js';
import { createPose } from './figure-pose.js';
import { JACKETS, recolourJacket } from './jacket.js';
import { besideOthers, rankOf } from './rodovia-live-core.js';
import { MOVE_S } from './rodovia-play-core.js';
import { idSeed } from './social-avatars.js';
import { FIRST_HERO } from './heroes-core.js';
import { prepareNight } from './walk-night.js';

const ANSWER_MS = 1500;
const BUFFER_S = 0.35;
const CHEER_S = 1.4;
const FIGURES = 3;
const FIGURE_M = 1.75;
const INVITE_MS = 2000;

export function createLiveClimb({ link, scene, holds, world, night, whereAmI, onInvite, onTop, onLost }) {
  const climbs = new Map();
  let asked = null;
  let mine = null;
  let figures = 0;

  async function dress(c) {
    if (figures >= FIGURES) return;
    figures++;
    c.dressed = true;
    try {
      const figure = await loadCharacter(FIRST_HERO.url, FIGURE_M, { idle: FIRST_HERO.clips.idle });
      if (c.gone) {
        figure.dispose();
        return;
      }
      recolourJacket(figure.root, JACKETS[Math.floor(idSeed(c.id) * JACKETS.length)]);
      figure.root.visible = false;
      scene.add(figure.root);
      c.nightFx = prepareNight(figure.root);
      c.nightFx.blob.visible = false;
      c.figure = figure;
      c.pose = createPose(figure.root);
    } catch (e) {
      console.warn('[braga] a friend on the wall has no figure', e);
    }
  }
  function undress(c) {
    if (c.gone) return;
    c.gone = true;
    if (c.dressed) figures--;
    if (c.figure) {
      c.figure.root.removeFromParent();
      c.nightFx.dispose();
      c.figure.dispose();
      c.figure = null;
    }
  }

  function begin(m) {
    const old = climbs.get(m.id);
    if (old) undress(old);
    const c = {
      id: m.id, race: m.race, name: link.name(m.id) ?? '', startAt: performance.now() + m.in, trail: [[m.ms / 1000, m.hold]],
      step: 0, over: null, ms: m.ms, cheer: 0, gone: false, dressed: false, figure: null, pose: null, body: null,
    };
    climbs.set(m.id, c);
    if (m.id === link.id) {
      c.gone = true;
      mine = c;
      asked?.(c);
      return;
    }
    c.shift = { x: 0, z: 0 };
    c.body = createClimbBody(holds, m.hold, (p) => world({ x: p.x + c.shift.x, y: p.y, z: p.z + c.shift.z }));
    dress(c);
    if (m.in > INVITE_MS && (!mine || mine.over)) onInvite(c.name);
  }
  function hear(m) {
    if (Number.isFinite(m.in)) {
      if (holds[m.hold]) begin(m);
      return;
    }
    if (m.id === link.id && m.over === 'off') {
      if (asked) asked(null);
      else if (mine && !mine.over) {
        mine.over = 'off';
        onLost();
      }
      return;
    }
    const c = climbs.get(m.id);
    if (!c || c.race !== m.race) return;
    if (m.over) {
      c.over = m.over;
      c.ms = m.ms;
      if (m.over === 'top') onTop(c.name, m.ms / 1000 + MOVE_S, c === mine);
    } else if (holds[m.hold]) {
      c.ms = m.ms;
      c.trail.push([m.ms / 1000, m.hold]);
    }
  }
  const offLink = link.on(hear);
  link.place = (id) => {
    const c = climbs.get(id);
    if (!c || c.gone || !c.body) return null;
    const p = c.body.place(c.over === 'fall');
    return { x: p.x, y: p.y, z: p.z, yaw: c.body.face(), hidden: !!c.figure };
  };

  function advance(c, dt) {
    const clock = (performance.now() - c.startAt) / 1000 - BUFFER_S;
    while (c.step + 1 < c.trail.length && c.trail[c.step + 1][0] <= clock) {
      c.body.reachFrom(holds[c.trail[c.step][1]], holds[c.trail[c.step + 1][1]]);
      c.step++;
    }
    const [since, at] = c.trail[c.step];
    const moving = c.step ? Math.max(0, MOVE_S - (clock - since)) : 0;
    const finished = c.step === c.trail.length - 1 && moving === 0;
    if (c.over === 'top' && finished) c.cheer += dt;
    const falling = c.over === 'fall', lowering = c.cheer > CHEER_S;
    if (falling || lowering) {
      if (c.body.drop(dt, falling)) undress(c);
    } else c.body.move(dt, holds[at], moving);
    if (!c.figure) return;
    const p = c.body.place(falling);
    c.figure.root.visible = true;
    c.figure.root.position.copy(p);
    c.figure.root.rotation.y = -c.body.face();
    c.figure.step(0, dt);
    c.nightFx.apply(night());
    if (c.pose && !falling) c.body.pose(c.pose, !lowering);
  }

  return {
    climbs,
    get ready() { return link.open; },
    join(ymd) {
      if (!link.open) return Promise.resolve(null);
      mine = null;
      return new Promise((done) => {
        const answer = (c) => {
          clearTimeout(timer);
          asked = null;
          done(c && {
            startAt: c.startAt,
            hold: (id, ms) => link.send({ hold: id, ms }),
            end: () => {
              if (c.over || c.ending) return;
              c.ending = true;
              link.send({ end: true });
            },
            rank: (ms) => rankOf([...climbs.values()].filter((o) => o.race === c.race && o !== c), ms),
          });
        };
        const timer = setTimeout(() => answer(null), ANSWER_MS);
        asked = answer;
        if (!link.send({ day: ymd })) answer(null);
      });
    },
    update(dt) {
      if (mine && !mine.over && !link.open) {
        mine.over = 'off';
        onLost();
      }
      const placed = [whereAmI()].filter(Boolean);
      for (const c of climbs.values()) {
        if (c.gone) continue;
        if (c.over === 'off' || !link.open || link.name(c.id) === null) {
          undress(c);
          continue;
        }
        const wanted = besideOthers(c.body.where(), placed);
        const ease = 1 - Math.exp(-dt * 6);
        c.shift.x += (wanted.x - c.shift.x) * ease;
        c.shift.z += (wanted.z - c.shift.z) * ease;
        placed.push({ ...c.body.where(), x: c.body.where().x + wanted.x, z: c.body.where().z + wanted.z });
        advance(c, dt);
      }
    },
    dispose() {
      offLink();
      link.place = null;
      for (const c of climbs.values()) undress(c);
      climbs.clear();
    },
  };
}
