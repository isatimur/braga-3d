export { carvers } from '../models/bomjesus-carving.js';

export const grove = {
  seed: 1722,
  centre: [0, 190],
  radiusM: 260,
  spacingM: 9,
  species: [
    { id: 2, share: 40, metres: [12, 20], reach: 0.27 },
    { id: 5, share: 18, metres: [13, 21], reach: 0.27 },
    { id: 6, share: 10, metres: [15, 23], reach: 0.3 },
    { id: 0, share: 8, metres: [16, 24], reach: 0.25 },
    { id: 3, share: 24, metres: [2, 4], reach: 0.5 },
  ],
  gardens: [
    [[-110, -60], [-38, -60], [-38, 52], [-110, 52]],
    [[14, -72], [70, -72], [70, -14], [40, -14], [20, -32]],
    [[18, 84], [70, 84], [70, 150], [18, 150]],
    [[-66, 84], [-40, 84], [-40, 150], [-66, 150]],
  ],
  openings: [
    { points: [[0, 160], [0, 230]], widthM: 16 },
    { points: [[-50, -14], [-50, -27]], widthM: 18 },
    { points: [[-44, 328], [-43, 352]], widthM: 22 },
  ],
};
