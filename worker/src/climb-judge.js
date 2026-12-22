import { lisbonDay } from '../../src/festas-core.js';
import { atTop, climbOptions, dailyRoute, gripAfter, holdLinks, MOVE_COST, MOVE_S, readHolds } from '../../src/rodovia-play-core.js';

export const MOVE_MS = Math.round(MOVE_S * 1000);
const EARLY_MS = 60;
const GRIP_SLACK_S = 0.1;
const MIDNIGHT_MS = 5 * 60_000;
const ROUTES_KEPT = 3;

export function createClimbJudge(rows) {
  const holds = readHolds(rows);
  const links = holdLinks(holds);
  const routes = new Map();
  const routeOf = (ymd) => {
    if (!routes.has(ymd)) {
      if (routes.size >= ROUTES_KEPT) routes.delete(routes.keys().next().value);
      routes.set(ymd, dailyRoute(holds, links, ymd));
    }
    return routes.get(ymd);
  };
  return {
    isToday: (ymd, now) => [-MIDNIGHT_MS, MIDNIGHT_MS].some((shift) => lisbonDay(new Date(now + shift)).ymd === ymd),
    start(ymd) {
      const route = routeOf(ymd);
      return route ? { ymd, hold: route.start, ms: 0, grip: 1, moves: 0, over: null } : null;
    },
    move(climb, hold, ms) {
      const { rests } = routeOf(climb.ymd);
      const from = holds[climb.hold];
      const held = ms - climb.ms - (climb.moves ? MOVE_MS : 0);
      if (held < -EARLY_MS || !Object.values(climbOptions(holds, links, climb.hold)).includes(hold)) return false;
      const grip = gripAfter(climb.grip, from, rests, Math.max(0, held / 1000 - (rests.has(from.id) ? -GRIP_SLACK_S : GRIP_SLACK_S)));
      if (grip === 0) return false;
      Object.assign(climb, { hold, ms, grip: Math.max(0, grip - MOVE_COST), moves: climb.moves + 1 });
      if (atTop(holds[hold])) climb.over = 'top';
      return true;
    },
  };
}
