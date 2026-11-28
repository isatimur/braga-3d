# Spec: Social v1, walk together (`worker/`, `src/social.js`, `src/social-avatars.js`, `src/social-voice.js`)

Roadmap item 8. Owner request, 2026-11-28: "add realtime users so you can talk if you are close to each other, and also talk by audio over WebRTC". Rev. 1, 2026-11-28. Review findings B2, B6, B9, M1, M2, M3 of `docs/egm-review/next-program-round1.md` moved into this spec; section 12 answers each one.

## Problem

A visitor in walk mode is alone. Other visitors walk the same streets at the same time, but nobody sees them. The owner wants three things:

1. Other visitors show as walkers in real time.
2. Text chat with the people near you.
3. Voice with the people near you: louder when closer, cut off beyond a radius.

The earlier review (round 1) narrowed social to invite-link rooms, because there are no visitor numbers. The owner now asks for open proximity talk. Section 5 resolves this.

## Decision summary

| Question | Decision | Section |
|---|---|---|
| Transport | One Cloudflare Worker `p3d-social` with one Durable Object per room, WebSocket Hibernation API. The owner's existing Cloudflare account (the one that runs life-mcp). No new account. No DNS in v1 (the `workers.dev` address). | 2 |
| Voice | WebRTC P2P mesh, audio only, at most 6 peers. TURN relay only (`iceTransportPolicy: 'relay'`), so peers never see each other's IP address. TURN from Cloudflare Realtime, minted by the Worker. Spatial audio with a `PannerNode` per peer. Mic toggle, off by default. | 3 |
| Rooms | One open room per city, cap 200, a 60 m grid inside it as an index. Invite rooms of up to 8. | 4 |
| Rollout | `?social=1` gate first (G0). Public step G1: presence and preset phrases in the open room, free text and voice in invite rooms. Public step G2: free text and voice in the open room, after measured criteria. | 5 |
| Safety | No accounts. Random names. Preset phrases for everyone; free text only where section 5 allows it, with a filter that also blocks links, e-mails and phone numbers. Mute, block, report. Server-side proximity and speed checks. No storage of chat or audio. 16+ declaration for free text and voice. | 6 |

## Goal

1. In walk mode with `?social=1`, a visitor sees other walkers within 120 m, each with a name tag, in under 3 s after they come near.
2. A visitor reads text from walkers within 30 m and nobody else. The server decides who is near.
3. A visitor who turns on voice hears walkers within 25 m who also turned on voice, louder when closer and from their direction. Voice stops at 30 m.
4. Mute, block and report work in the same build as chat.
5. When the social server is down, full or over its free quota, the walk works as today, alone, with one line of text.
6. The walk stays inside `perf/budgets.json` with 24 other walkers in view.

## Non-goals (v1)

- Accounts, friends lists, profiles, avatars the visitor chooses.
- Social in map (orbit) mode. Presence exists only in walk mode.
- Recording, chat history, chat storage on any server.
- Video. Screen share.
- Ports to Porto and the other maps. The Worker serves many cities by room key; item 9 copies the client.
- An SFU (section 3, v2 path).
- A custom domain for the Worker.

## Facts (with evidence)

- Walk mode is created lazily in `src/main.js:1310` (`createWalk({...})`); `walk` is `null` until the first walk. `walk.active` (`src/walk.js:849`), `walk.position` → `{ x, z, yaw }` (`src/walk.js:869`), `walk.teleport(x, z)` (`src/walk.js:905`), `walk.free(x, z)` and `walk.standAt(x, z)` exist. `walk.riding` gives the scooter state.
- World units: `METRES_PER_UNIT = 4` (`src/geo.js:11`). Walk speed 1.4 m/s, run 4.2 m/s, scooter up to 11 m/s with Shift (`src/walk.js:30-49`).
- The frame loop calls `walk?.update(dt)` then `missions?.update(dt)` (`src/main.js:1944-1945`).
- Install pattern: `const report = installReport({...})` at `src/main.js:767`, returns `null` when its URL gate is off; `debug.report = report`.
- Key routing: `src/main.js:1533-1546`. The dispatcher returns for `dialog[open]` and for focus in an input or textarea; in walk mode every other key goes to `walk.onKey`. Walk keys: WASD, arrows, Shift, V, Escape (`src/walk.js:558-575`). Street missions use E, F, Escape (`src/street-missions.js:374-380`). The coder uses T (`src/balcony-coder.js:763`). M and Enter are free.
- Walk HUD positions (`src/style.css:2221-2308`, `src/report.css:79`): `.walk-exit` top-left 14 px; `.walk-view` top-right 14 px; `.walk-report` top-right 68 px; `.walk-place` bottom-centre 64 px (200 px on touch); `.walk-hint` bottom-centre 18 px; `.walk-stick` bottom-left 64 px on touch. Missions (`src/street-missions.css`): `.sm-bar` top-centre 74 px, `.sm-prompt` bottom-centre 132 px (170 px under 600 px wide), `.sm-dialog` bottom-centre 110 px (150 px). Coder (`src/balcony-coder.css`): `.bc-prompt` bottom-centre 186 px (214 px), `.bc-panel` bottom-right, z-index 60. The right edge at mid-height is free at every size.
- `src/game-hud.js` is the azulejo game HUD (`.game`, z-index 4), not the walk HUD. It does not show in walk mode.
- Character models (`assets/characters/3d/crowd/passante-1..8.glb`): one skinned mesh, one material, about 6,200 triangles each (counted from the GLB accessors, 2026-11-28). `src/crowd-models.js` pools 4 clones of each and lends them to the nearest people. `src/people.js` draws the rest as `InstancedMesh` pools with `castShadow = false`. On phone (`quality: 'low'`, `lite`) there are no rigged models and shadow casters are landmarks only (`src/perf-classes.js:76-77`).
- Walk budget (`perf/budgets.json`): desktop 329 calls, 3.36 M triangles; phone 191 calls, 1.59 M triangles. Last measured: desktop 273 and 2.89 M, phone 160 and 1.39 M. Headroom: desktop 56 calls and 470 k triangles; phone 31 calls and 200 k triangles.
- `api/_report-core.js` swaps `#` for `＃` (U+FF03) in text sent to the owner's Telegram chat, because the coder bridge routes replies by a `#<sid>` tag (`api/_coder-core.js:70-86`).
- `docs/` is in `.gitignore`; specs are added with `git add -f`.
- The owner has a Cloudflare account with Workers on its `workers.dev` subdomain (life-mcp, live 2026-11-16).

## Files changed

| File | Change |
|---|---|
| `worker/package.json` (new) | own package, `wrangler` as its only devDependency; scripts `dev`, `deploy`. Not installed by Vercel (Vercel installs the root only). |
| `worker/wrangler.jsonc` (new) | name `p3d-social`, `main: src/index.js`, `workers_dev: true`, DO binding `ROOM` → class `Room`, migration `{ tag: 'v1', new_sqlite_classes: ['Room'] }` (the Free plan allows SQLite-backed DOs only), vars `SOCIAL_ON`, `OPEN_TALK`, `ALLOWED_ORIGINS`, `CAP`, `observability: { enabled: false }` |
| `worker/src/index.js` (new) | `fetch`: `GET /ws/<city>` and `/ws/<city>/<code>` (Origin check, `SOCIAL_ON`, upgrade header, then `env.ROOM.idFromName(...)`), `GET /health`, `GET /stats` (Bearer `SOCIAL_SECRET`) |
| `worker/src/room.js` (new) | the DO class: hibernation glue (`ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose`, `serializeAttachment`), TURN credential call, Telegram report call, SQLite tables `bans` and `stats` |
| `worker/src/room-core.js` (new, pure, no Cloudflare API) | protocol, grid, proximity, speed rule, rate limits, block, report counting, voice pairing. Used by `room.js`, the dev server and the tests |
| `worker/src/text-filter.js` (new, pure) | `normalise`, `filterText` → `{ ok, reason }` |
| `worker/src/blocklist.js` (new, data) | en, pt, ru word lists from LDNOOBW (CC BY 4.0, credit in the file header) plus our own additions |
| `worker/src/names.js` (new, pure) | random names (section 6.6) |
| `worker/src/phrases.js` (new, data) | preset phrase and reaction ids (section 7a) |
| `worker/src/cities.js` (new, data) | allowed cities: `{ braga: { mpu: 4, bounds: { x0, x1, zN, zS } } }`; bounds copied from `terrain.bounds` |
| `src/social.js` (new) | `installSocial(...)`: gate, connection, presence store, chat UI, people panel, report sheet |
| `src/social-avatars.js` (new) | avatar pool, instanced far figures, interpolation, name tags, bubbles |
| `src/social-voice.js` (new, lazy chunk) | consent sheet, `getUserMedia`, peer connections, Web Audio graph |
| `src/social.css` (new) | layout with the HUD tokens in `src/style.css` |
| `src/main.js` | (1) `const social = installSocial({ city: CITY, scene, camera, heightAt, getWalk: () => walk, language })` after `report` (line 767 area), `debug.social = social`; (2) `social?.update(dt)` after `missions?.update(dt)` (line 1945) |
| `src/locales/ui.js` | the strings of section 7a |
| `cities/braga.json` | `"social": { "url": "wss://p3d-social.<subdomain>.workers.dev" }`, pasted after the first deploy |
| `src/EGM.md` | side-effect registry: the WebSocket, `sessionStorage` key `braga-social-v1`, `getUserMedia`, `window.__braga.social`, URL flags `social=1` and `room=` |
| `scripts/social-dev-server.mjs` (new) | local server: Node `http` + `ws` around `room-core.js`, port 8787, `--bots N`, `--cap N`, `--open-talk` |
| `scripts/social-core.test.mjs`, `scripts/text-filter.test.mjs` (new) | unit tests, run by `npm test` |
| `scripts/check-social.mjs` (new) | two-page Playwright check; `package.json` script `check:social` |
| `package.json` | devDependency `ws`; scripts `social:dev`, `check:social` |
| `.gitignore` | `worker/node_modules/`, `worker/.wrangler/` |

`src/walk.js` does not change. Social reads `walk.position`, `walk.active` and calls `walk.teleport` and `walk.free`, which exist. Its buttons live in their own root, not in the walk HUD template.

The roadmap row said a new `p3d-live` repo. This spec puts the Worker in `braga-3d/worker/` instead: the client, the dev server and the tests import the same `room-core.js`, and `npm test` covers it. The Worker is city-agnostic, so it moves to its own repo when a second city gets the client. The name is `p3d-social`, not `live` (review N4: "live" already means real-time sun and weather).

## Design

### 1. Shape

```
browser (walk mode, ?social=1)
  src/social.js ──WebSocket──► Worker p3d-social ──► DO "braga" (open room) or "braga~<code>" (invite room)
       │                                              room-core: who is near whom, chat delivery, voice pairs,
       │                                              signalling relay, rate limits, bans
  src/social-voice.js ◄──WebRTC audio, relay only──► Cloudflare TURN ◄──► the other browser
```

The DO is the only judge of distance. A client never receives text, pairing or signalling for a walker the DO did not place near it.

### 2. Transport

#### 2a. Alternatives

Sources accessed 2026-11-28. The date in brackets is the page's own last-updated date.

| Option | Cost at our scale | Ops and accounts | Fit | Verdict |
|---|---|---|---|---|
| **Cloudflare Worker + Durable Objects, Hibernation API** | Free plan: 100,000 requests a day, 13,000 GB-s a day, SQLite-backed DOs only; over a daily limit, further calls fail until 00:00 UTC. Paid plan: $5 a month minimum, 1 M requests and 400,000 GB-s included, then $0.15 per million requests. Every 20 incoming WebSocket messages bill as one request; outgoing messages and protocol pings are free ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) [2026-11-13]). | Existing owner account. `wrangler deploy`. A `workers.dev` address, no DNS. | One DO per room is a single-threaded server with all positions in memory: proximity, fan-out and signalling need no shared store. Soft limit 1,000 requests a second per DO ([DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/) [2026-11-13]). Per-connection state survives hibernation in an attachment of up to 16,384 bytes ([DO WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) [2026-11-18]). | **Chosen.** |
| Vercel Functions WebSockets (Fluid compute) | Available on all plans; billed as function time for the whole connection ([Vercel WebSockets](https://vercel.com/docs/functions/websockets) [2026-08-10]). Provisioned memory bills for the whole instance lifetime, I/O wait included. Hobby includes 360 GB-h a month; the Hobby memory size is 2 GB ([Fluid pricing](https://vercel.com/docs/functions/usage-and-pricing) [2026-06-16], [limits](https://vercel.com/docs/functions/limitations) [2026-08-24]). One instance kept open all month: 2 GB × 720 h = 1,440 GB-h, four times the Hobby allowance. A Hobby team over its allowance gets **all** deployments paused (503 `DEPLOYMENT_PAUSED`), so braga-3d.com itself goes down. Pro: about $15 a month per always-open instance (iad1 $0.0106 per GB-h) plus Redis. | No new account for the function, but a Redis store from the Marketplace is a new integration. | A connection is pinned to one instance; a new or reconnected client can land on another instance or deployment. Vercel says to keep presence, rooms and pub/sub in an external store. So every pose goes through Redis pub/sub per cell, and proximity is computed from shared state on each instance. Maximum duration 300 s on Hobby, 800 s on Pro: every client reconnects at least every 5 or 13 minutes. | Rejected: the quota failure takes down the whole site; fan-out needs Redis; forced reconnects. |
| LiveKit Cloud | Build (free): 5,000 WebRTC minutes a month, 50 GB downstream, 100 concurrent connections. Ship: $50 a month ([LiveKit pricing](https://livekit.com/pricing) [no date on page]). 5,000 minutes is 83 participant-hours a month if presence also runs through LiveKit. | New account and API secret. | An SFU with data channels. Proximity rules still need our own server that issues per-track grants. | Rejected: new account, small free tier, and we still need the proximity server. |
| PartyKit (hosted) | — | Shut down: deploys stopped 16 October 2026, platform off 23 October 2026 ([PartyKit post](https://blog.partykit.io/posts/hosted-platform-shutdown) [2026-10-09]). Its successor, PartyServer, is a library on our own Cloudflare DOs. | Same as the chosen option plus a dependency. | Rejected. We write the DO by hand: no dependency, and the pure core runs in Node for the tests. |

#### 2b. Worker routes

- `GET /ws/<city>` → DO `idFromName('<city>')` (the open room). `GET /ws/<city>/<code>` → DO `idFromName('<city>~<code>')` (an invite room). `<city>` must be in `worker/src/cities.js`; `<code>` must match `^[a-hj-km-np-z2-9]{8}$`.
- Check order (first match wins): method and `Upgrade: websocket` (426) → `SOCIAL_ON !== '1'` (503) → `Origin` not in `ALLOWED_ORIGINS` (403; the list is `https://braga-3d.com`, the Vercel preview pattern of the project, `http://localhost:*`) → city or code invalid (404) → forward to the DO.
- In the DO, before `acceptWebSocket`: network ban (close 4004) → more than 3 open connections from the same network hash (close 4029) → more than 6 connects a minute from the same network hash (close 4029) → room at `CAP` (close 4003). `CAP` is 200 for the open room and 8 for an invite room.
- `/health` answers `ok`. `/stats` answers the `stats` table (section 8) with `Authorization: Bearer <SOCIAL_SECRET>`, else 401.

#### 2c. Network hash

The DO never stores an IP address. It reads `CF-Connecting-IP`, keeps the /24 (IPv4) or /48 (IPv6) prefix, and computes `net = HMAC-SHA-256(daySalt, prefix)`, cut to 16 hex characters. `daySalt = HMAC-SHA-256(SOCIAL_SECRET, 'YYYY-MM-DD' in UTC)`. So a hash links connections within one day only. Uses: connection limits, report counting, bans (60 min), and the "blocked network" entry of a block (section 6.4).

#### 2d. Hibernation

The DO uses `ctx.acceptWebSocket(ws)`, so it is not billed while nobody sends. Each connection's attachment holds `{ id, name, net, room, x, z, yaw, ride, voice, ack16, blocks[], blockedNets[], joinedAt }` (under 2 kB). The DO writes it on join, on voice, block and report changes, and at most every 2 s for the pose. After hibernation the constructor rebuilds the grid from `ctx.getWebSockets()` and the attachments. Rate-limit windows and report counts live in memory and reset on hibernation; that is acceptable, because a hibernated room had no traffic.

#### 2e. Free-plan limit

On the Free plan a day over 100,000 requests makes further upgrades and messages fail until 00:00 UTC. The client then shows "Walking together is not available now." and walks alone. The site and the walk do not change. This is the main reason to prefer Cloudflare over Vercel Hobby, where the same overrun pauses the whole site. The owner moves to Workers Paid ($5 a month) when `/stats` shows the limit hit on more than two days in a week (owner decision 4).

### 3. Voice

#### 3a. Topology

| Option | For | Against | Verdict |
|---|---|---|---|
| **P2P mesh, audio only, cap 6 peers, TURN relay only** | No media server. At 32 kbit/s Opus, 6 peers is 192 kbit/s up, fine on a phone. Proximity groups are small: 25 m is a café terrace. | A modified client can keep a peer connection open after it walks away; the honest side must close it (it does, see 3c). Above 6 near talkers, the farthest are not heard. | **Chosen.** |
| Cloudflare Realtime SFU | Server-side track control: the DO can stop a track, not only ask a client to close. Scales past 6. Same 1,000 GB free pool as TURN. | Sessions and tracks API from the Worker, one more secret, more code. Not needed for groups of 6. | v2, when `/stats` shows clusters over 6 talkers. |
| P2P with STUN only (`iceTransportPolicy: 'all'`) | No TURN bill. | Peers learn each other's public IP address from the ICE candidates. Fails behind some NATs. | Rejected for production: a stranger must not learn a visitor's IP address. The local dev server uses it, because both pages run on one machine. |

#### 3b. TURN

- Cloudflare Realtime TURN: $0.05 per GB from Cloudflare to the client, first 1,000 GB a month free (shared with the SFU), STUN at `stun.cloudflare.com:3478` free ([TURN](https://developers.cloudflare.com/realtime/turn/) [2026-09-25], [TURN FAQ](https://developers.cloudflare.com/realtime/turn/faq/) [2026-07-14]).
- Credentials: the DO calls `POST https://rtc.live.cloudflare.com/v1/turn/keys/<TURN_KEY_ID>/credentials/generate-ice-servers` with `Authorization: Bearer <TURN_KEY_API_TOKEN>` and `{ "ttl": 3600 }`, and sends the `iceServers` to the client in an `ice` message ([generate credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/)). The client drops the `:53` URLs (browsers block port 53). The DO mints one set per connection on the first `voice on`, and a new one after 50 minutes.
- The TURN key never leaves the Worker. Without TURN secrets, the DO answers `voice on` with `notice: 'voice-off'` and the client shows "Voice could not connect."

#### 3c. Pairing (the DO decides)

After each pose flush (section 9), for each connection with `voice: true`:

1. Candidates: other `voice: true` connections within 25 m, not blocked in either direction (by id or by network hash), neither in the settling state (section 6.3).
2. Sort by distance. A connection keeps at most 6 pairs; a new pair forms only when both sides have a free slot.
3. A pair ends when the distance passes 30 m (5 m hysteresis), when either side turns voice off, blocks, settles, or leaves.
4. On a new pair the DO sends `pair` to both, with `polite: true` to the side with the lower id (the "perfect negotiation" pattern). On an end it sends `unpair` to both.
5. The DO relays `sig` messages only between the two sides of a live pair. Any other `sig` is dropped and counted as a violation.

Each client closes its `RTCPeerConnection` on `unpair` and also on its own check: when the server-sent position of the peer is over 30 m away. A client stops sending its own audio to any peer the DO did not pair. So a modified client that ignores `unpair` still hears nothing: the honest speaker closes the connection.

#### 3d. Call order (client)

1. The visitor taps the mic button. First time in the session: the consent sheet (section 7). Confirm → `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })` in the same tap handler. No mic request ever happens without that tap.
2. `AudioContext` created or resumed in the same tap (iOS and Chrome need a user gesture).
3. Send `{ t: 'voice', on: true, ack16: true }`. The DO answers `ice` (TURN servers).
4. On `pair { with, polite }`: `new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' })`, `addTrack` of the local track, Opus `maxBitrate` 32,000 through `RTCRtpSender.setParameters`. The impolite side sends the offer. Offers, answers and candidates go as `sig` through the DO.
5. On `track`: the remote stream goes to a muted `<audio>` element (Chromium does not feed a remote WebRTC stream to Web Audio otherwise) and to `ctx.createMediaStreamSource(stream)` → `GainNode` (mute, block) → `PannerNode` → `ctx.destination`.
6. On `unpair`, walk end, tab hidden for over 30 s, or mic off: close the peer connection, stop the graph nodes. Mic off also stops the local track, so the browser mic light goes off.

#### 3e. Spatial audio

- One `PannerNode` per peer: `panningModel: 'HRTF'` on desktop, `'equalpower'` on phone (CPU); `distanceModel: 'linear'`, `refDistance: 2`, `maxDistance: 25`, `rolloffFactor: 1`. Units are metres: the client multiplies world units by `METRES_PER_UNIT`.
- Every frame: the panner position is the peer's interpolated position (section 9b) at head height 1.6 m; the listener is the camera (`camera.position`, forward from `camera.getWorldDirection`, up `0,1,0`). Use `listener.positionX` and the other `AudioParam`s where they exist, else `setPosition` and `setOrientation` (Firefox).
- Beyond 25 m the linear model gives 0. The peer connection closes at 30 m. So voice is "louder when closer, cut off beyond a radius".
- A `GainNode` at 0 implements mute and block at once, before the peer connection closes.
- An `AnalyserNode` per peer drives the speaking ring on the name tag (RMS over 0.02 for 150 ms). Tests read the same value.

#### 3f. Push-to-talk or open mic

Open mic while the toggle is on. Reasons: on a phone both thumbs are busy (stick and look), so hold-to-talk does not work; a toggle is one control on every device. Safeguards: the mic is off by default and off again at each walk start and page load; the button shows a red ring and "Microphone on" while it is on; the mic turns off when the walk ends, when the tab is hidden for 30 s, and after 10 minutes with no pair. Desktop key: M toggles (free in walk mode, see Facts). The consent sheet advises headphones (echo).

### 4. Rooms and scale

- **Open room**: one DO per city, name `braga`. Cap 200 connections. At the cap a new walker gets close code 4003 and the line "There are too many people here now. You walk alone." The client does not retry by itself; the people panel offers "Try again". The cap comes from the DO soft limit: 200 walkers × 4 poses a second at full movement = 800 messages a second, under 1,000.
- **The grid is an index, not a set of rooms** (review M1). The DO keeps a `Map` from cell key to connections, cells 60 m square. A neighbour query reads the cells that a circle of the needed radius touches: 3 × 3 for 30 m (chat, voice), 5 × 5 for 120 m (view). Walkers in two cells 10 m apart see each other, because the query crosses cell edges. No socket moves between DOs.
- **View set**: each client gets the poses of at most 24 nearest walkers within 120 m. Beyond 120 m it gets only the count and a coarse hint: every 5 s, `count { n, near: { dir, m } }` with the walker total in the room, and the direction (8 compass points) and distance (rounded to 100 m) of the nearest walker beyond view. Two visitors in an empty city can find each other.
- **Invite room**: DO `braga~<code>`, cap 8, created by the first connect, gone when empty (no storage). `<code>` is 8 characters from `abcdefghjkmnpqrstuvwxyz23456789` from `crypto.getRandomValues` (about 40 bits). "Invite a friend" in the people panel makes the code, moves the inviter into the room, and copies `https://braga-3d.com/play?social=1&room=<code>&lang=<lang>#walk`. In an invite room each person in the people panel has "Go there": `walk.teleport` to the first free point (`walk.free`) on a 2 m ring around that walker. That jump puts the walker in the settling state like any jump.
- **Sharding** past 200 in one city is out of v1. If `/stats` shows a peak over 150, the v2 step is a fixed grid of DOs (one per 500 m tile) with neighbour-tile subscription, designed then.

### 5. Rollout and the B2 tension

The owner asks for open proximity talk. The review asked for a visitor figure before public social and for no free text or voice for anonymous strangers in v1. Both hold if the build and the public launch are separate steps:

| Step | Who sees it | Open room | Invite rooms | Switches |
|---|---|---|---|---|
| **G0, build and trial** | only visitors with `?social=1` | presence, phrases, reactions; free text and voice only while the owner sets `OPEN_TALK=1` for a trial | presence, phrases, free text, voice, nicknames | client `?social=1`; Worker `SOCIAL_ON=1`, `OPEN_TALK=0` by default |
| **G1, public** | every walker | presence, phrases, reactions | free text, voice, nicknames | the `?social=1` check is removed (one line); `OPEN_TALK=0` |
| **G2, open talk** | every walker | adds free text and voice | same | `OPEN_TALK=1` |

The client learns what it may offer from `welcome.caps` (`text`, `voice`), so the switches live on the server only.

- **G1 needs**: the owner names the controller for the privacy text (the same decision as public reports); the owner is the moderator by default and gets reports in the Telegram chat; all phases' checks pass; one week of G0 trials with no open safety fault.
- **G2 needs**: (a) a visitor figure: Vercel Web Analytics on, and the open room's `/stats` shows a daily peak of 5 or more concurrent walkers on at least 7 of 14 days (below that, open voice would rarely find anyone and the risk buys nothing); (b) a named moderator who reads reports within 24 h; (c) G1 ran 14 days; (d) the kill switch was tested once.
- Invite rooms are the answer to "there are no visitors": people the visitor invites are there by definition. They are the fallback at every step.

### 6. Safety

#### 6.1 Threat model

| Threat | Rule |
|---|---|
| A client lies about its position to read chat or hear voice elsewhere | The DO decides proximity from positions it checks (6.3). Text, pairs and signals go only to walkers the DO places near. A listener must stand visibly in the place it listens to. |
| A client teleports around to scan | Jumps are rate-limited and followed by 5 s of settling with no chat and no voice. |
| Harassment in text | Preset phrases by default; free text only per section 5; filter; rate limits; mute, block, report. |
| Harassment in voice | Voice cannot be word-filtered. Voice is opt-in, off by default, 16+ declaration, open-room voice only at G2. Mute and block act at once (gain 0, then `unpair`). Report sends the recent text only, never audio. |
| Contact with minors (grooming) | Free text drops links, e-mail addresses and phone numbers (6.2). No private messages: everything said is heard by everyone near. Report reason "A child is at risk". |
| IP address leak to strangers | TURN relay only; no host or server-reflexive candidates leave the browser. |
| Spam and floods | Per-connection and per-network limits (6.5); close 4008 on repeated violations. |
| Ban evasion | See 6.4: what remains possible. |

#### 6.2 Text

- Preset phrases and reactions (section 7a) for everyone at every step. A phrase travels as its id; each receiver reads it in their own language with the Portuguese line under it (pt-PT learning touch).
- Free text where `caps.text` is true: 1 to 140 code points after `normalise`; one line.
- `normalise(s)`: NFKC; lower case; strip diacritics (NFD, drop U+0300–U+036F); map `0→o 1→i 3→e 4→a 5→s 7→t @→a $→s`; drop zero-width and control characters; collapse runs of 3+ equal letters to 2; collapse spaces.
- `filterText(s)` refuses, with a reason:
  - `word`: a blocklist entry matches as a whole word in the normalised text, or as a substring after all spaces and dots are removed for entries marked `strict` in `blocklist.js`;
  - `link`: `https?://`, `www.`, or `\b[a-z0-9-]{2,}\.(com|pt|net|org|io|me|ly|gg|app|link|br|ru)\b`;
  - `contact`: an e-mail pattern, `@` followed by 3+ word characters (handles), or 7+ digits with at most spaces, dots, dashes and parentheses between them;
- A refused message goes nowhere. Only the sender gets `notice: 'filtered'` and the line "Not sent: these words, links and numbers are not allowed here." The sender's own bubble does not show it. No shadow filter: the visitor learns the rule.
- Nicknames (invite rooms only): 2 to 16 characters, letters, spaces and hyphens, through the same filter. In the open room every name is a random name.
- Blocklist source: LDNOOBW lists for en, pt, ru (CC BY 4.0), plus a short own list of slurs and sexual terms, reviewed by the owner and the pt-PT reviewer. The file states its source and date.

#### 6.3 Position checks (server)

- A pose is valid when `x`, `z`, `yaw` are finite numbers and `x`, `z` are inside the city's `bounds`. Otherwise it is dropped and counted as a violation.
- Speed: distance from the last accepted pose over time since it, with the time clamped to at least 100 ms. Up to 15 m/s (scooter boost 11 m/s plus slack) is a step.
- Faster is a jump (a new walk start, "Go there", a teleport). A jump is accepted at most once in 10 s. After a jump the walker settles for 5 s: it is drawn and shown to others, but gets no `said`, sends no `said`, and has no voice pairs. A second jump within 10 s is ignored (the DO keeps the old position); 5 ignored jumps close the connection with 4008.
- The first pose after `hello` is never a jump, but it starts a settling period too.

#### 6.4 Mute, block, report

- **Mute** (client only): hides the walker's bubbles and sets its voice gain to 0 for me. The other walker does not know. Kept in `sessionStorage` by id for the session.
- **Block** (client and server): `{ t: 'block', id }`. The DO stores the id and that connection's network hash in my attachment. From then on, in both directions: no pose, no join, no `said`, no pair. The other walker gets no notice; to them I leave their view (`leave`). The block also applies to new connections from the same network hash for the rest of the UTC day (the hash changes at midnight). My client resends its blocked ids in `hello` after a reconnect.
- **Report**: `{ t: 'report', id, reason }`, reason in `abuse | sexual | spam | child | other`. The DO sends one plain-text Telegram message to the owner's chat (no `parse_mode`, previews off, every `#` replaced by `＃`):

  ```
  [social] braga · open · child
  reported: Coruja Azul 27 (id 4f9k2m)  by: Gato Verde 03
  cell 12,-3 · 2026-11-28 18:04 UTC · version <first 7 of the Worker deploy, or "dev">
  last lines of the reported walker (at most 5, at most 5 min old):
  > …
  ```

  No IP address, no network hash, no position beyond the cell. Each connection holds its own last 5 text lines in memory for 5 minutes only for this; phrases are logged as their English text.
- **Automatic ban**: reports against one connection from 3 different network hashes within 10 minutes close that connection (4004) and ban its network hash from this room for 60 minutes (SQLite `bans(net, until)`, rows deleted when read after `until`). The reporter limit is 3 reports a connection per 10 minutes.
- **Kill switches**: `SOCIAL_ON=0` stops all connects; `OPEN_TALK=0` turns off open-room text and voice. Both are Worker vars: `npx wrangler deploy --var SOCIAL_ON:0`.

What remains possible (review M3): a visitor who changes network (mobile data, VPN) gets a new hash and a new id, so a block or ban does not follow them. A visitor can say something abusive in voice before the listener mutes. A group with 3 networks can get an innocent walker banned for 60 minutes. A self-declared 16+ is not checked. We accept these for v1 because there are no private channels, every walker is visible where it talks, open voice waits for G2, and the owner reads every report.

#### 6.5 Rate limits (per connection unless noted)

| Message | Limit | Over the limit |
|---|---|---|
| `hello` | first message, within 5 s of open | close 4001 |
| `p` | 8 a second | dropped; 3 seconds over in 10 s → close 4008 |
| `say` | 1 per 2 s, 8 a minute | `notice: 'slow'` |
| `sig` | 60 per 10 s per pair, 8 kB each | dropped, violation |
| `block` | 20 per session | ignored |
| `report` | 3 per 10 min | ignored, `notice: 'slow'` |
| connects | 6 a minute and 3 open per network hash | close 4029 |
| any message | 8 kB; unknown `t` | dropped, violation; 10 violations → close 4008 |

#### 6.6 Names

`<animal> <colour> <nn>`, pt-PT words for every language (one name per walker, and it teaches two words): animals Andorinha, Gaivota, Coruja, Raposa, Lince, Golfinho, Melro, Pardal, Esquilo, Ouriço, Cegonha, Lontra; colours that do not change with gender: Azul, Verde, Laranja, Lilás, Turquesa; `nn` 10–99. The DO picks the name on join; a reconnect with a valid token keeps it.

#### 6.7 Minors and the 16+ declaration

Free text and voice ask once per session for "I am 16 or older" (a checkbox in the consent sheet). The client keeps it in `sessionStorage` (`braga-social-v1.ack16`); the server keeps `ack16: true` on the connection when a `voice` or the first text `say` carries it, and refuses text and voice without it. Nothing checks the age. Phrases and reactions need no declaration. The owner checks this rule with counsel before G1 if a city body adopts the map.

#### 6.8 Privacy

- What exists, and for how long:
  - In the DO memory, for the connection's life: id, random name, network hash, position, voice flag, blocks. In the attachment (Cloudflare storage tied to the open socket): the same, gone when the socket closes.
  - In memory, 5 minutes: each walker's last 5 text lines, for reports.
  - SQLite `bans`: network hash and end time, at most 60 minutes. SQLite `stats`: per day and room, peak concurrent, sessions, reports, bans; numbers only, kept 90 days.
  - Telegram: report messages, until the owner deletes them (same rule as public reports).
  - Nothing else: no chat log, no audio anywhere (audio is DTLS-SRTP encrypted end to end through TURN), no IP address in our code.
- Logs: Workers observability off in `wrangler.jsonc`. `console.log` lines carry counts and close codes only. Cloudflare's edge sees IP addresses as the processor for transport.
- Processors: Cloudflare (Worker, DO, TURN), Telegram (reports). Vercel serves the page only.
- No cookie. `sessionStorage` key `braga-social-v1`: `{ token, ack16, muted[], blocked[] }`, gone when the tab closes.
- The privacy line shows in the people panel and in the consent sheet (section 7a).

### 7. UI

#### 7.1 Placement (walk mode only)

| Element | Desktop | Phone (`pointer: coarse` or width ≤ 600 px) |
|---|---|---|
| Social column: People (with count badge), Chat, Mic | right edge, `right: 16px`, vertical centre, 44 px round buttons, 8 px gap (about 150 px tall) | `right: 12px`, vertical centre; clear of `.walk-report` (top 68–112 px), `.sm-bar` (centred, top 74 px), the bottom-centre prompts and the stick (bottom-left) |
| Chat panel (log, phrase chips, text field) | right, `right: 72px`, vertical centre, width 320 px, max-height 44 vh | bottom sheet, full width, above the keyboard (`visualViewport`); while it is open `body.is-social-chat` hides `.walk-stick`, `.walk-hint`, `.sm-prompt` |
| People panel (list, Mute, Block, Report, Invite, privacy line) | same place as the chat panel; one panel open at a time | same bottom sheet |
| Name tags | DOM labels over the 8 nearest walkers within 40 m, projected each frame, opacity by distance, a mic glyph when in voice, a ring when speaking | same, 12 px font |
| Bubbles | over the speaker's tag, 6 s, 2 lines, at most 8 on screen | same |
| Count and hint line | under the People button: "Walking now: 3 · the nearest is 300 m away, north-east" | inside the People panel only |
| Consent and report sheets | native `<dialog>` with `showModal()` (the key dispatcher already skips `dialog[open]`) | same |

- z-index: the social root 30 (the walk HUD's layer), tags and bubbles 29 (under every HUD button), dialogs native. The coder panel (z-index 60) covers the column when open; that is intended.
- Keys in walk mode: Enter opens the chat panel and focuses the field; Escape in the field closes the panel only (the field owns its keys, `src/main.js:1537`); M toggles the mic. Both are handled in `social.js` before `walk.onKey` by one `keydown` listener that returns early for `dialog[open]`, inputs, and when `walk.active` is false.
- Tapping a name tag opens that walker's row in the People panel (Mute, Block, Report).
- The column shows only when `walk.active` and the connection is open or connecting. Social connects on walk start and disconnects 30 s after the walk ends (a quick re-entry keeps the id).
- `check-social` asserts no overlap (section 10, step j).

#### 7a. Strings (Russian key → pt-PT, en)

All pt strings are pt-PT and join item 4's `check:pt` pass and the pt-PT reviewer's read.

| ru key | pt-PT | en |
|---|---|---|
| Гулять вместе | Passear juntos | Walk together |
| Люди рядом | Pessoas por perto | People nearby |
| Сейчас гуляют: {n} | A passear agora: {n} | Walking now: {n} |
| ближайший — в {m} м, {dir} | o mais próximo está a {m} m, a {dir} | the nearest is {m} m away, {dir} |
| север · северо-восток · восток · юго-восток · юг · юго-запад · запад · северо-запад (8 keys) | norte · nordeste · este · sudeste · sul · sudoeste · oeste · noroeste | north · north-east · east · south-east · south · south-west · west · north-west |
| Чат | Conversa | Chat |
| Фразы | Frases | Phrases |
| Написать… | Escrever… | Write… |
| Отправить (exists, reused) | Enviar | Send |
| Голос | Voz | Voice |
| Голос рядом | Voz por perto | Voice nearby |
| Вас слышат люди, чьи герои стоят рядом с вашим (до 25 м). Чем ближе, тем громче. Мы не записываем и не храним голос. Он идёт через зашифрованный ретранслятор Cloudflare. Лучше в наушниках. | Ouvem-no as pessoas cujas personagens estão perto da sua (até 25 m). Quanto mais perto, mais alto. Não gravamos nem guardamos a voz. A voz passa por um retransmissor cifrado da Cloudflare. É melhor usar auscultadores. | People whose walkers stand near yours (up to 25 m) hear you. The closer they are, the louder. We do not record or keep your voice. It goes through an encrypted Cloudflare relay. Headphones work best. |
| Мне 16 лет или больше | Tenho 16 anos ou mais | I am 16 or older |
| Включить микрофон | Ligar o microfone | Turn on the microphone |
| Выключить микрофон | Desligar o microfone | Turn off the microphone |
| Микрофон включён | Microfone ligado | Microphone on |
| Нет доступа к микрофону | Sem acesso ao microfone | No access to the microphone |
| Голос не подключился | Não foi possível ligar a voz | Voice could not connect |
| Без звука | Silenciar | Mute |
| Вернуть звук | Voltar a ouvir | Unmute |
| Заблокировать | Bloquear | Block |
| Вы больше не видите и не слышите друг друга. | Deixam de se ver e de se ouvir. | You no longer see or hear each other. |
| Пожаловаться | Denunciar | Report |
| Что случилось? | O que aconteceu? | What happened? |
| Оскорбления | Insultos | Abuse |
| Сексуальное содержание | Conteúdo sexual | Sexual content |
| Спам | Spam | Spam |
| Угроза ребёнку | Perigo para uma criança | A child is at risk |
| Другое | Outro | Other |
| Спасибо. Автор карты получит жалобу. | Obrigado. O autor do mapa vai receber a denúncia. | Thank you. The map's author will get the report. |
| Не отправлено: такие слова, ссылки и номера здесь нельзя. | Não enviado: aqui não são permitidas estas palavras, ligações nem números. | Not sent: these words, links and numbers are not allowed here. |
| Слишком часто. Подождите немного. | Demasiado depressa. Espere um pouco. | Too fast. Wait a moment. |
| Сейчас здесь слишком много людей. Вы гуляете один. | Agora há demasiadas pessoas aqui. Continua a passear sem companhia. | There are too many people here now. You walk alone. |
| Совместная прогулка сейчас недоступна. | O passeio em conjunto não está disponível agora. | Walking together is not available now. |
| Попробовать снова | Tentar de novo | Try again |
| Пригласить друга | Convidar alguém | Invite a friend |
| Ссылка скопирована | Ligação copiada | Link copied |
| Подойти | Ir até lá | Go there |
| Ник (не обязательно) | Alcunha (opcional) | Nickname (optional) |
| Совместная прогулка показывает вашего героя, случайное имя и то, что вы говорите людям рядом. Мы не храним чат и голос. Если на вас пожалуются, автор карты получит ваши последние строки чата. Чтобы останавливать нарушения, мы до 24 часов храним необратимый код адреса вашей сети. | O passeio em conjunto mostra a sua personagem, um nome ao acaso e o que diz às pessoas por perto. Não guardamos a conversa nem a voz. Se alguém o denunciar, o autor do mapa recebe as suas últimas linhas da conversa. Para travar abusos, guardamos até 24 horas um código irreversível do endereço da sua rede. | Walking together shows your walker, a random name and what you say to people near you. We do not keep chat or voice. If someone reports you, the map's author gets your last chat lines. To stop abuse we keep a one-way code of your network address for up to 24 hours. |

Preset phrases (`worker/src/phrases.js` ids; texts in `ui.js` under the ru key):

| id | ru key | pt-PT | en |
|---|---|---|---|
| `hello` | Привет! | Olá! | Hello! |
| `morning` | Доброе утро! | Bom dia! | Good morning! |
| `afternoon` | Добрый день! | Boa tarde! | Good afternoon! |
| `evening` | Добрый вечер! | Boa noite! | Good evening! |
| `thanks-m` | Спасибо! (м.) | Obrigado! | Thank you! |
| `thanks-f` | Спасибо! (ж.) | Obrigada! | Thank you! |
| `together` | Пойдём вместе? | Vamos juntos? | Shall we walk together? |
| `follow` | Иди за мной! | Segue-me! | Follow me! |
| `wait` | Подожди меня! | Espera por mim! | Wait for me! |
| `look` | Посмотри! | Olha para isto! | Look at this! |
| `beautiful` | Как красиво! | Que bonito! | How beautiful! |
| `sorry` | Извини! | Desculpa! | Sorry! |
| `yes` | Да | Sim | Yes |
| `no` | Нет | Não | No |
| `bye` | До встречи! | Até logo! | See you later! |

The ru shows "Спасибо!" for both `thanks-*`; the "(м.)" and "(ж.)" marks are only in the chip label, so the chooser sees which Portuguese form they send. Reactions: `wave` 👋, `ok` 👍, `heart` ❤️, `laugh` 😄 (text in bubbles, no draw calls).

### 8. Message schema (`v: 1`)

JSON text frames. Positions in world units with 2 decimals (4 cm), yaw in radians with 2 decimals. The DO converts to metres with the city's `mpu`. A client that gets a `welcome` with another `v` shows "Walking together is not available now." and closes.

Client → server:

| `t` | Fields | Example |
|---|---|---|
| `hello` | `v`, `city`, `room` (code or `null`), `lang`, `token` (or `null`), `nick` (invite rooms), `blocks` (ids) | `{"v":1,"t":"hello","city":"braga","room":null,"lang":"pt","token":null,"blocks":[]}` |
| `p` | `x`, `z`, `yaw`, `ride` (0 or 1) | `{"t":"p","x":-194.74,"z":1.66,"yaw":1.57,"ride":0}` |
| `say` | one of `phrase`, `react`, `text`; `ack16` with the first text | `{"t":"say","phrase":"hello"}` · `{"t":"say","text":"Onde é a Sé?","ack16":true}` |
| `voice` | `on`, `ack16` | `{"t":"voice","on":true,"ack16":true}` |
| `sig` | `to`, one of `sdp`, `cand` | `{"t":"sig","to":"4f9k2m","sdp":{"type":"offer","sdp":"v=0…"}}` |
| `block` | `id` | `{"t":"block","id":"4f9k2m"}` |
| `report` | `id`, `reason` | `{"t":"report","id":"4f9k2m","reason":"abuse"}` |
| `bye` | — | `{"t":"bye"}` |

Server → client:

| `t` | Fields | Example |
|---|---|---|
| `welcome` | `v`, `id`, `name`, `token`, `caps` `{text, voice}`, `r` `{view, chat, voice, cut}` in metres, `mpu` | `{"t":"welcome","v":1,"id":"7h2q9x","name":"Coruja Azul 27","token":"…","caps":{"text":false,"voice":false},"r":{"view":120,"chat":30,"voice":25,"cut":30},"mpu":4}` |
| `join` | `id`, `name`, `voice` | `{"t":"join","id":"4f9k2m","name":"Gato Verde 03","voice":false}` |
| `leave` | `id` | `{"t":"leave","id":"4f9k2m"}` |
| `ps` | `full` (true on join and on a big move), `at` (server ms), `list` of `[id, x, z, yaw, ride]` for walkers that moved | `{"t":"ps","at":1764352800123,"list":[["4f9k2m",-190.12,3.4,1.2,0]]}` |
| `said` | `from`, one of `phrase`, `react`, `text` | `{"t":"said","from":"4f9k2m","phrase":"hello"}` |
| `ice` | `servers` | `{"t":"ice","servers":[{"urls":["turn:turn.cloudflare.com:3478?transport=udp"],"username":"…","credential":"…"}]}` |
| `pair` / `unpair` | `with`, `polite` | `{"t":"pair","with":"4f9k2m","polite":true}` |
| `sig` | `from`, one of `sdp`, `cand` | as above |
| `count` | `n`, `near` `{dir, m}` or `null` | `{"t":"count","n":3,"near":{"dir":"ne","m":300}}` |
| `notice` | `code`: `filtered`, `slow`, `settling`, `voice-off`, `text-off` | `{"t":"notice","code":"filtered"}` |

Close codes: 4001 bad or late `hello`, 4003 room full, 4004 banned, 4008 abuse of limits, 4029 too many connections, 4010 social off.

`token` = base64url of `id.name.issuedAt.HMAC(SOCIAL_SECRET, id|name|issuedAt|room)`, valid 10 minutes, so a reload keeps the id and name. A token for another room is refused (a new id is issued).

### 9. Rates, interpolation, bandwidth, load

#### 9a. Rates

- The client sends `p` at 4 Hz while the walker moves or turns (position change over 5 cm or yaw over 0.05 rad), one final `p` when it stops, then nothing. No heartbeat message: the WebSocket protocol ping keeps the line, and pings are not billed.
- The DO flushes `ps` without a timer: on a received `p`, when 250 ms have passed since the last flush, it builds one `ps` per client from the grid (only walkers that moved since that client's last `ps`). After the last `p` of a burst it sets one 250 ms timeout so the final pose goes out. One outgoing message per client per flush, not one per pair: outgoing messages grow with n, not n² (review M2).

#### 9b. Interpolation (client)

- Per remote walker, a ring of the last 4 snapshots `(at, x, z, yaw, ride)`. Render time = latest server `at` − 350 ms (more than one 250 ms interval). Linear interpolation of x and z; yaw on the shortest arc. Without a newer snapshot, extrapolate for at most 250 ms, then hold.
- A jump over 10 m between snapshots snaps (no slide through buildings).
- Height: the client puts feet on `walk.standAt(x, z).y`; the server sends no height.
- Walking clip speed from the interpolated ground speed, as `crowd-models.js` does (`WALK_MS = 1.4`).

#### 9c. Bandwidth per client

| Stream | Up | Down |
|---|---|---|
| Poses | 4 Hz × about 60 B = 0.24 kB/s (2 kbit/s), moving only | 4 Hz × (40 B + 32 B × k) for k walkers in view; k = 24 (the cap): 3.2 kB/s (26 kbit/s); k = 2: 0.4 kB/s |
| Chat | under 0.1 kB/s | under 0.1 kB/s |
| Voice | 32 kbit/s Opus per peer plus about 8 kbit/s overhead; 6 peers: 240 kbit/s | same |

#### 9d. Capacity and cost (review M2)

Model: n = average concurrent walkers over the month; each moves 60 % of the time (2.4 poses a second); one connect per 10-minute session; 20 % of walkers in voice with 2 peers each, so 0.2 n relayed pairs; a relayed pair uses about 36 MB an hour of TURN egress (2 directions × 40 kbit/s); for Worker egress, every walker has k = min(n − 1, 24) walkers in view (all in one cluster, the worst case). One open-room DO; it is awake whenever someone sends. Prices and limits from section 2a and 3b, accessed 2026-11-28.

| | n = 10 | n = 50 | n = 200 |
|---|---|---|---|
| Incoming messages a second | 24 | 120 | 480 |
| Outgoing messages a second (not billed) | 40 | 200 | 800 |
| Billed DO requests a month (messages ÷ 20 + connects) | 3.2 M (105 k a day) | 15.8 M | 63 M |
| DO duration a month (128 MB × awake time) | ≤ 324 k GB-s | ≤ 324 k GB-s | ≤ 324 k GB-s |
| Worker egress a month (no fee) | 34 GB | 420 GB | 1.7 TB |
| TURN egress a month | 52 GB | 259 GB | 1,037 GB |
| USD a month | Free plan at its edge (100 k requests a day); else $5 | $5 + $2.2 = $7.2 | $5 + $9.3 + $1.9 TURN = $16.2 |
| Vercel WebSockets, same load | Hobby: one always-open 2 GB instance is 1,440 GB-h vs 360 included → site paused. Pro: about $15 per instance + Redis | Pro: $15+ per instance + Redis | Pro: several instances + Redis |

The Free plan covers about 9.6 average concurrent movers (100,000 × 20 ÷ 86,400 ÷ 2.4). Peaks above that are fine as long as the daily total stays under the limit.

#### 9e. Server load per 100 walkers

240 incoming and 400 outgoing messages a second, 24 % of the DO soft limit. Each flush reads at most 25 cells and writes one JSON of at most 24 entries (about 50 µs), so about 20 ms of CPU a second, 2 % of one core. Memory about 2 kB per connection, 200 kB in total. Phase 1 measures this with `social-dev-server --bots 100` and records the numbers in the commit message; the DO number is a Node proxy.

### 10. Avatars and the walk budget

- **Near walkers (desktop, quality above `low`)**: rigged clones of `passante-1..6` and `passante-8` (not `passante-7`, the child), chosen from a hash of the id, from a social pool of 6 clones (`src/social-avatars.js`, the `crowd-models.js` borrow-and-return pattern, its own pool so the crowd keeps its 4 per model). One material copy per model with a warm emissive tint, so a visitor reads apart from the crowd. Shown for the 6 nearest within 30 m. No `crowdBody` flag: other visitors do not block the walker (nobody can block a door).
- **Far walkers, and every walker on phone**: one `InstancedMesh` with the `people.js` `adult` build and its walk-cycle attributes, a gold shirt, `castShadow = false`, `frustumCulled = false` like the crowd pools, up to 24 instances (16 on phone), 30–120 m on desktop and 0–120 m on phone.
- **Nothing beyond 120 m.** Tags and bubbles are DOM: 0 draw calls.

| Profile | Added calls | Added triangles | Total vs limit |
|---|---|---|---|
| desktop ultra | 6 rigged × (1 main + 1 shadow) + 1 instanced = 13 | 6 × 12.4 k + 18 × t_adult | 286 of 329; 2.97 M + 18 × t_adult of 3.36 M |
| phone low | 1 instanced (no shadow casters but landmarks) | 16 × t_adult_lite | 161 of 191; 1.39 M + 16 × t_adult_lite of 1.59 M |

`t_adult` is `people.stats.trianglesEach` (`src/people.js:945`). Phase 2 reads it and sets the instance cap so the added triangles stay under 150 k on desktop and 120 k on phone; if a cap falls under 12, the far figure uses the `lite` build on desktop too. The gate is measured, not this table: `check-walk --budget only` with `?social=1` and 24 dev-server bots around the `/play` start passes both profiles.

### 11. Local dev server and tests (no vendor account)

- `npm run social:dev` starts `scripts/social-dev-server.mjs` on `ws://localhost:8787`: Node `http` + `ws`, the same `room-core.js`, an in-memory `bans` map, a fixed secret, a fake clock only in unit tests. `welcome.caps` all true with `--open-talk`; `ice` is `{ servers: [] }` with policy `all` (both pages are on one machine). Reports print to stdout instead of Telegram. `--bots N` adds N walkers that walk loops around the `/play` start (`perf/budgets.json` `walk.probe.start`); `--cap N` sets the cap.
- On `localhost`, `installSocial` uses `ws://localhost:8787` unless `cities/braga.json` `social.url` is set and `?socialUrl=prod` is given.
- `npm test` (`scripts/social-core.test.mjs`, `scripts/text-filter.test.mjs`), all with fake connections and a fake clock:
  - join, welcome, cap and close 4003; token reuse keeps id and name; a token for another room gets a new id;
  - grid: two walkers 10 m apart across a cell edge see each other; 130 m apart they do not; the 24-nearest cap; `count` and `near` octant and rounding;
  - chat near (29 m) delivered, far (31 m) not; blocked in either direction not delivered; settling sender and settling receiver not delivered;
  - liar: a client that jumps 200 m every 200 ms gets no `said` and no `pair`; the second jump in 10 s is ignored; the fifth ignored jump closes with 4008;
  - speed: 11 m/s for 10 s is a walk, not a jump;
  - voice: pair at 25 m, keep at 29 m, unpair at 31 m; 7 talkers in 10 m give each at most 6 pairs; `sig` to a non-pair is dropped; `ack16` missing refuses voice and text;
  - report: 3 networks in 10 minutes close and ban; 2 do not; the Telegram text has `＃` for `#`, no IP address, at most 5 lines, none older than 5 minutes;
  - rate limits of 6.5, each over-the-limit result;
  - hibernation: rebuild the room from attachments, then the same neighbours;
  - filter: each `word`, `link`, `contact` case in pt, en, ru, with leetspeak, diacritics, spaced letters for `strict` words; harmless words that contain a short entry pass (a fixed list of false-positive cases).
- `npm run check:social` (Playwright, the same server start and launch flags as `check-walk.mjs` plus `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required`). It starts the dev server with `--open-talk`. Two browser contexts A and B (separate `sessionStorage`), both on `/play?social=1&lang=en#walk`, placed with `__braga.walk.teleport`:
  - a. presence: B 10 m from A; within 3 s each has the other in `__braga.social.state.peers` and a `.social-tag`; B closes; within 2 s A has no peer B;
  - b. chat near: B 10 m away sends phrase `hello`; A shows a bubble "Hello!" within 2 s; with A in `lang=pt`, "Olá!";
  - c. chat far: B 60 m away sends; A gets no `said` frame within 3 s (A's WebSocket frames, `page.on('websocket')`);
  - d. voice near: both turn voice on (the tap, then the sheet); within 8 s A has a connected peer for B, the analyser RMS for B over 0.02, and the panner position within 0.5 m of B's tag position;
  - e. voice far: B teleports 60 m away; within 3 s A has no peer connection for B and RMS 0;
  - f. mute: A mutes B; A's gain for B is 0 and B's bubble does not show at A; B still sees A;
  - g. block: A blocks B; within 2 s neither has the other in peers, no bubbles either way, no pair;
  - h. liar: a raw `ws` client in the check sends `hello` and then poses that jump next to A every 200 ms; it receives no `said` while A sends a phrase each second for 5 s;
  - i. full: a dev server with `--cap 2`; a third context sees "There are too many people here now. You walk alone." and the walk still moves;
  - j. layout: at 1440×900, 1024×768, 390×844 and 844×390, in en, pt, ru, with the chat panel closed and then open: no `.social-*` box intersects `.walk-exit`, `.walk-view`, `.walk-report`, `.walk-place`, `.walk-hint`, `.walk-stick`, `.sm-bar`, `.sm-prompt`, `.sm-dialog`, `.bc-prompt` (the phone sheet hides the bottom items by design; the check asserts they are hidden). Screenshots go to `output/check-social/`;
  - k. server down: no dev server; the walk starts and moves; the line "Walking together is not available now." shows; no page error.

### 12. Review findings answered

- **B2 (no visitor figure)**: the build does not need one; the public launch does. G0 is behind `?social=1`; G1 makes presence and phrases public plus invite rooms, which need no traffic; open-room voice and free text (G2) wait for a measured figure: Web Analytics on and a daily peak of 5+ concurrent walkers on 7 of 14 days in `/stats` (section 5). The Worker's `stats` table is the visitor figure for walk mode.
- **B3, B4, B5 (accepted in round 1)**: free text and voice stay out of the public open room until G2 (B3). Filter, rate limits, mute, block and report ship in phase 3 with chat, and no non-local deploy happens before phase 3 passes (B4). The DO decides proximity, checks speed and jumps, sends text only to neighbours, pairs voice and relays signals only for pairs, and the liar tests (unit and step h) prove it (B5).
- **B6 (decisions left open)**: Worker layout and wrangler config (Files, 2b), DO class `Room` and names (2b, 4), message table with examples (8), pose units (8), room keys (4), id, name and token (6.6, 8), block keys and persistence (6.4), voice call order (3d), report channel and retention (6.4, 6.8), filter file and match rule (6.2), where the 16+ declaration lives (6.7), which maps get the client (Braga only; Non-goals).
- **B9 (no alternatives)**: transport (2a, four options), voice topology (3a, three options), push-to-talk vs open mic (3f), repo layout (Files), PartyServer vs hand-written DO (2a).
- **M1 (sharding before visitors)**: one DO per city with cap 200 and a stated behaviour at the cap; the 60 m grid is an index inside that DO with neighbour-cell queries, so there are no socket moves and no cell-edge gaps (4). Sharding waits for a measured peak over 150.
- **M2 (cost without source or model)**: dated sources (2a, 3b) and the table at 10, 50 and 200 (9d), with batched fan-out so outgoing messages grow with n (9a). The load test runs at and above the cap (phase 1: 100 and 250 bots against cap 200).
- **M3 (anonymous identity)**: a block keys on the server id and the day's network hash; bans key on the network hash; the token keeps the id over a reload; section 6.4 lists the abuse that remains.
- **N4**: the Worker is `p3d-social`, not `live`.

## Merge order

Social touches `main.js` (two lines), `ui.js`, `package.json`, `.gitignore`, `cities/braga.json`, `src/EGM.md`; the rest is new files. Proposed slot: after item 7, before items 5 and 6: 2 → 2a → 3 → 11 → 4 → 7 → 8 → 5 → 6. Item 6 (HUD v2) then includes the `.social-*` boxes in its overlap test. Phase 1 has no client change and can merge at any time.

## Phases

Each phase takes the next free feature id in `feature_list.json` at its start (AGENTS.md) and adds a `claude-progress.md` entry.

0. This spec accepted after its EGM review (no feature id).
1. **next free braga-0xx (server core)**: `worker/src/room-core.js`, `text-filter.js`, `blocklist.js`, `names.js`, `phrases.js`, `cities.js`; `scripts/social-dev-server.mjs`; the unit tests. Load run: `--bots 100` and `--bots 250` with cap 200 (the extra 50 get 4003), CPU and memory in the commit message. `npm test` passes.
2. **next free braga-0xx (presence)**: `src/social.js` (connection, gate, reconnect with backoff 1, 2, 4 … 30 s), `src/social-avatars.js`, tags, count line, `main.js` lines, strings. `check:social` steps a, i, j (panels closed), k. `check-walk --budget only` with `?social=1` and 24 bots passes on desktop and phone.
3. **next free braga-0xx (chat and moderation, one phase, B4)**: chat panel, phrases, reactions, free text where `caps.text`, bubbles, People panel, Mute, Block, Report, invite rooms and "Go there". `check:social` steps b, c, f (chat part), g, h, j (panels open).
4. **next free braga-0xx (voice)**: `src/social-voice.js` (lazy), consent sheet, mic button, M key. `check:social` steps d, e, f, g (voice parts).
5. **next free braga-0xx (deploy)**: `worker/src/index.js`, `worker/src/room.js`, `wrangler.jsonc`, `worker/package.json`. Local smoke with `cd worker && npx wrangler dev` (local mode, no login) and `check:social` steps a–c against it. Then the owner actions (below), `npx wrangler deploy`, the `social.url` commit, and a live test on braga-3d.com with `?social=1`: a phone on mobile data and a desktop on Wi-Fi see each other, chat, and talk through TURN (`chrome://webrtc-internals` shows a `relay` candidate pair). Then G0 trials.

## Gates

- Before any non-local deploy: phases 1–3 pass (`npm test`, `check:social` a–c, f–k), and the kill switch works on the local `wrangler dev`.
- Before voice on production: phase 4 passes and the live TURN test passes.
- G1 and G2: section 5.
- Every merge: `npm run verify`, `npm test`, `npm run check:social`, `check-walk --budget only` (with and without `?social=1`).

## Owner actions

1. `cd worker && npx wrangler login` with the existing Cloudflare account (the one that runs life-mcp). No new account.
2. Secrets: `npx wrangler secret put SOCIAL_SECRET` (a value from `openssl rand -base64 32`), `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (the coder bot's values, already in Vercel env).
3. Cloudflare dashboard → Realtime → TURN: create a TURN key; `npx wrangler secret put TURN_KEY_ID` and `TURN_KEY_API_TOKEN`.
4. `npx wrangler deploy`, then send the printed `wss://p3d-social.<subdomain>.workers.dev` address; the agent puts it in `cities/braga.json` and commits.
5. No DNS change and no Vercel env change in v1.

## Owner decisions

1. The controller name and contact for the privacy line (shared with public reports). Until then social stays at G0.
2. Who reads reports within 24 h (default: the owner, in the Telegram chat).
3. Turn on Vercel Web Analytics (needed for G2).
4. Move to Workers Paid ($5 a month) when the Free limit is hit on more than two days in a week.
5. When to set `OPEN_TALK=1` for G0 trials, and G1 and G2.

## Risks, mitigations and rollback

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The open room is empty, so the feature looks dead | high | medium | invite rooms; the count and nearest-walker hint; G2 waits for numbers |
| Abuse in voice | medium | high | opt-in, 16+ declaration, open-room voice only at G2, mute and block at once, report, 60-minute ban, kill switch |
| Free-plan daily limit | medium | low | fails closed to solo walk; `/stats` shows it; decision 4 |
| TURN not on the Free plan or not set | low | medium | voice says "Voice could not connect"; text and presence still work; phase 5 tests it live |
| Echo without headphones (Web Audio output and the browser's echo canceller) | medium | medium | consent sheet advises headphones; the live test checks two laptops on speakers; if echo shows, route the panned output through a `MediaStreamDestination` into the `<audio>` element |
| iOS switches the audio route when the mic opens | medium | low | live test on an iPhone in phase 5; note in `claude-progress.md` |
| Budget overrun with many walkers | low | medium | caps of section 10, measured gate with 24 bots |
| DO overload in one city | low | medium | cap 200 below the 1,000 requests a second soft limit; batched fan-out |
| Personal data | low | high | no IP address stored, a day-salted network hash, no chat or audio storage, report text plain and limited, observability off |
| A modified client listens from afar | low | high | server proximity, speed and jump rules, relay of signals only for pairs, the honest side closes; tests h and the liar unit test |

Rollback: `npx wrangler deploy --var SOCIAL_ON:0` (every client falls back to solo walk at once), or remove `social.url` from `cities/braga.json`, or revert the client branch. The Worker has no data to migrate.

## Testable success measures

- `npm test`: every case in section 11.
- `npm run check:social`: steps a–k pass in en, pt, ru.
- `check-walk --budget only` with `?social=1` and 24 bots: desktop ≤ 329 calls and 3.36 M triangles, phone ≤ 191 and 1.59 M.
- Phase 5 live test: presence, chat and voice through TURN between a phone on mobile data and a desktop.

## Noticed, not touched

- On a phone, `.sm-bar` (centred, top 74 px, up to the full width) may overlap `.walk-report` (top-right 68 px). Not measured. Item 6 (HUD v2) owns it.
- The roadmap row for item 8 still says "new `p3d-live` repo" and "preset-phrase chat" only; this spec changes both (Files, section 5). The roadmap index needs a one-line update when the spec is accepted.
