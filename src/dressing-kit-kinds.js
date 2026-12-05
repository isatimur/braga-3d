// The prop kinds of the seasonal dressing (docs/specs/play-mobile-v3.md, Part
// `dress`). A plain list with no import, so node (dressing-core.js,
// scripts/check-play3.mjs) reads it without three.js. dressing-kit.js holds
// one builder per kind. Phase 1: the Braga é Natal kinds.
export const KINDS = [
  'arvore-natal',
  'contorno-porta-nova',
  'grinalda',
  'banca',
  'casa-pai-natal',
  'carrossel',
  'roda-gigante',
  'pista-gelo',
  'bolo-rei-gigante',
  'palco-arvore',
  'portico-mercado',
  'festao',
  'tunel-luz',
  'presepio',
  'rena',
];
// kinds that stand on two ground points (dx2, dz2): rule 19.
export const TWO_ANCHOR = ['festao', 'portico-mercado', 'tunel-luz'];
