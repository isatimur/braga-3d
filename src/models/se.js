import { offset } from './geom.js';
import { TRIM } from './se-parts.js';
import { westFront } from './se-front.js';
import { churchBody } from './se-body.js';
import { northChapels, northSide } from './se-north.js';

function seBraga(k, { footprint }) {
  k.begin('main');
  k.prism(offset(footprint.outline, 0.1), -1.2, 1.3, TRIM);
  westFront(k);
  churchBody(k);
  northSide(k, footprint);
  k.end('main');
  northChapels(k, footprint);
}
seBraga.metric = true;
seBraga.rule = {
  extent: [/church/, /tower/],
  note: 'west front snapped to the galilee edge (258 deg); chapels and the NW range stand on their own OSM parts outside the outline',
};

export default { 'se-braga': seBraga };
