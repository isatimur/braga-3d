// The request the Worker sends to a room DO (docs/specs/social-v1.md 2b).
// It is built from a new Headers object: only Upgrade is copied from the
// visitor's request, so Cookie, CF-Connecting-IP and any client-sent
// x-social-* header never reach the DO. The Worker always sets
// x-social-room, and x-social-net on /ws. Pure: Request and Headers exist in
// Workers and in Node 22.

export function forwardRequest(incoming, { net, room, path }) {
  const headers = new Headers();
  const upgrade = incoming.headers.get('Upgrade');
  if (upgrade) headers.set('Upgrade', upgrade);
  headers.set('x-social-room', JSON.stringify({ city: room.city, kind: room.kind, code: room.code ?? null, exp: room.exp ?? null }));
  if (path === '/ws') headers.set('x-social-net', String(net));
  return new Request(`https://room${path}`, { method: path === '/test/reboot' ? 'POST' : 'GET', headers });
}
