const nothing = () => null;

export {
  nothing as installSocial,
  nothing as installReport,
  nothing as installRouteEditor,
  nothing as installKiosk,
  nothing as createGuide,
  nothing as createLiveClimb,
  nothing as createLiveAir,
  nothing as createCorrida,
  nothing as createFree,
  nothing as liveUrl,
};
export const trialMessages = {};
export const KEY_NAME = '';
export const createScoresLive = () => ({
  state: { open: false, boards: null, mine: {}, name: null, full: false },
  mineIn: nothing,
  joined: false,
  watch: nothing,
  unwatch: nothing,
  played: nothing,
  join: nothing,
  forget: nothing,
  finishLeaving: nothing,
  keyChanged: nothing,
});
