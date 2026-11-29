// The ICE transport policy of social voice (docs/specs/social-v1.md 3b).
// Pure, no browser API: src/social-voice.js and the unit tests import it.
//
// The server says 'relay' (production TURN) or 'all' (the local dev server,
// which sends no TURN servers). 'all' is used only on a local page, so a
// production page never shows its IP address to a stranger.

const LOCAL = new Set(['localhost', '127.0.0.1']);

export function icePolicy(host, policy) {
  return policy === 'all' && LOCAL.has(host) ? 'all' : 'relay';
}
