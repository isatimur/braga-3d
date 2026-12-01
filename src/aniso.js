// One anisotropy ceiling for every texture: the class sets it (perf-classes.js
// `aniso`), main.js applies it at boot. A texture asks for the level it wants
// (`anisotropy(8)`) and gets the lesser of that and the ceiling. Anisotropic
// filtering costs texture bandwidth, which a phone GPU has little of.
let cap = 8;
export const setAnisotropyCap = (n) => {
  cap = Math.max(1, n | 0);
};
export const anisotropy = (want) => Math.min(want, cap);
