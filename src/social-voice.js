// Walk together, voice (docs/specs/social-v1.md 3, phase 4). A lazy chunk:
// src/social.js imports it on the first mic tap, never at page load.
//
// One RTCPeerConnection per pair the room server made (3c), audio only, at
// most 6. The impolite side sends the offer; later offers (an ICE restart)
// use the "perfect negotiation" pattern. Offers, answers and candidates go
// as `sig` through the server. Each remote stream goes to a muted <audio>
// element (Chromium feeds a remote WebRTC stream to Web Audio only then) and
// to source -> GainNode (mute, block) -> PannerNode -> destination, with an
// AnalyserNode on the source for the speaking ring (3e).
//
// social.js owns the AudioContext and the mic stream (both start in the
// user's gesture, 3d) and every teardown event of 3g; this module closes
// what it is told to close.
import { icePolicy } from './social-ice.js';

const MAX_BITRATE = 32000; // Opus, 3d
const HEAD_M = 1.6; // the panner sits at head height (3e)
const CUT_M = 30; // own check: close beyond 30 m (3c)
const FAIL_MS = 5000; // `disconnected` this long counts as unpair (3g)
const SPEAK_RMS = 0.02;
const SPEAK_HOLD_MS = 150;
const MAX_PEERS = 6;

// browsers block port 53: drop those TURN URLs (3b)
function cleanServers(servers) {
  const out = [];
  for (const s of Array.isArray(servers) ? servers : []) {
    if (!s || !s.urls) continue;
    const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => typeof u === 'string' && !/:53(\?|$)/.test(u));
    if (urls.length) out.push({ ...s, urls });
  }
  return out;
}

// ctx: a running AudioContext; stream: the local mic MediaStream;
// send(msg): one frame on the socket; ice: the last `ice` message or null;
// lite: the perf class (equalpower panning); mpu: metres per world unit;
// isMuted(id): muted or blocked; onDrop(id): a call this side ended on its
// own check (30 m, failed), for the caller's bookkeeping.
export function createVoice({ ctx, stream, send, ice, lite, mpu, isMuted, onDrop }) {
  const track = stream.getAudioTracks()[0] || null;
  let servers = cleanServers(ice?.servers);
  let policy = icePolicy(location.hostname, ice?.policy);
  const calls = new Map(); // id -> call
  const buf = new Float32Array(1024);
  const listener = ctx.listener;
  let stopped = false;
  let lpos = null; // the listener, metres

  const config = () => ({ iceServers: servers, iceTransportPolicy: policy });

  function rmsOf(an) {
    an.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  function graph(c, remote) {
    if (c.src) return;
    // the muted element keeps the remote stream flowing into Web Audio
    const el = new Audio();
    el.muted = true;
    el.srcObject = remote;
    el.play?.().catch(() => {});
    c.el = el;
    c.src = ctx.createMediaStreamSource(remote);
    c.an = ctx.createAnalyser();
    c.an.fftSize = 1024;
    c.gain = ctx.createGain();
    c.gain.gain.value = isMuted(c.id) ? 0 : 1;
    c.panner = new PannerNode(ctx, {
      panningModel: lite ? 'equalpower' : 'HRTF',
      distanceModel: 'linear',
      refDistance: 2,
      maxDistance: 25,
      rolloffFactor: 1,
    });
    // after the panner: the level this listener hears (tests read it)
    c.out = ctx.createAnalyser();
    c.out.fftSize = 1024;
    c.src.connect(c.an);
    c.src.connect(c.gain);
    c.gain.connect(c.panner);
    c.panner.connect(ctx.destination);
    c.panner.connect(c.out);
  }

  async function negotiate(c) {
    const pc = c.pc;
    try {
      c.makingOffer = true;
      await pc.setLocalDescription();
      if (c.closed) return;
      send({ t: 'sig', to: c.id, sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    } catch {
      /* a later negotiationneeded retries */
    } finally {
      c.makingOffer = false;
    }
  }

  function capBitrate(c) {
    if (c.capped || !c.sender) return;
    const p = c.sender.getParameters();
    if (!p.encodings || !p.encodings.length) return;
    p.encodings[0].maxBitrate = MAX_BITRATE;
    c.capped = true;
    c.sender.setParameters(p).catch(() => {
      c.capped = false;
    });
  }

  // pair { with, polite } (3d step 4)
  function pair(id, polite) {
    if (stopped || !track || calls.has(id) || calls.size >= MAX_PEERS) return;
    const pc = new RTCPeerConnection(config());
    const c = { id, polite: !!polite, pc, sender: null, makingOffer: false, ignoreOffer: false, chain: Promise.resolve(), closed: false, src: null, an: null, gain: null, panner: null, out: null, el: null, rms: 0, level: 0, loudAt: -1e9, badAt: 0, capped: false, pos: null };
    calls.set(id, c);
    c.sender = pc.addTrack(track, stream);
    pc.onicecandidate = (e) => {
      if (e.candidate && !c.closed) send({ t: 'sig', to: id, cand: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => graph(c, e.streams[0] || new MediaStream([e.track]));
    // the impolite side sends the first offer; after the first exchange
    // either side may offer (an ICE restart), and collisions resolve politely
    pc.onnegotiationneeded = () => {
      if (c.closed) return;
      if (c.polite && !pc.currentRemoteDescription) return;
      negotiate(c);
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') capBitrate(c);
      if (s === 'disconnected') c.badAt = c.badAt || performance.now();
      else if (s !== 'failed') c.badAt = 0;
      if (s === 'failed') drop(id);
    };
    pc.onsignalingstatechange = () => {
      if (pc.signalingState === 'stable') capBitrate(c);
    };
  }

  // sig { from, sdp | cand }, in arrival order per call
  function sig(m) {
    const c = calls.get(m.from);
    if (!c) return;
    c.chain = c.chain.then(async () => {
      if (c.closed) return;
      const pc = c.pc;
      try {
        if (m.sdp && typeof m.sdp.type === 'string') {
          const collision = m.sdp.type === 'offer' && (c.makingOffer || pc.signalingState !== 'stable');
          c.ignoreOffer = !c.polite && collision;
          if (c.ignoreOffer) return;
          await pc.setRemoteDescription(m.sdp);
          if (m.sdp.type === 'offer' && !c.closed) {
            await pc.setLocalDescription();
            send({ t: 'sig', to: c.id, sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
          }
        } else if (m.cand) {
          try {
            await pc.addIceCandidate(m.cand);
          } catch (e) {
            if (!c.ignoreOffer) throw e;
          }
        }
      } catch {
        /* a broken exchange ends as failed (3g) */
      }
    });
  }

  function close(id) {
    const c = calls.get(id);
    if (!c) return false;
    c.closed = true;
    calls.delete(id);
    try {
      c.pc.close();
    } catch {}
    for (const n of [c.src, c.an, c.gain, c.panner, c.out]) n?.disconnect();
    if (c.el) {
      c.el.pause?.();
      c.el.srcObject = null;
    }
    return true;
  }

  function drop(id) {
    if (close(id)) onDrop?.(id);
  }

  // a new TURN set (3b): every live call takes it and restarts ICE
  function setIce(m) {
    servers = cleanServers(m?.servers);
    policy = icePolicy(location.hostname, m?.policy);
    for (const c of calls.values()) {
      try {
        c.pc.setConfiguration(config());
        c.pc.restartIce();
      } catch {}
    }
  }

  function setParam(p, v, t) {
    if (p) p.setTargetAtTime(v, t, 0.03);
  }

  // every frame: listener at the camera, each panner at its walker's head
  // (metres); the own 30 m check and the `disconnected` timer (3g).
  // camera: three.js camera; dir: its world direction (a Vector3);
  // me: { x, z } of the walker, world units; peerAt(id): { x, y, z } feet
  // in world units or null.
  function update(camera, dir, me, peerAt) {
    const now = performance.now();
    const t = ctx.currentTime;
    const lx = camera.position.x * mpu, ly = camera.position.y * mpu, lz = camera.position.z * mpu;
    lpos = { x: lx, y: ly, z: lz };
    if (listener.positionX) {
      setParam(listener.positionX, lx, t);
      setParam(listener.positionY, ly, t);
      setParam(listener.positionZ, lz, t);
      setParam(listener.forwardX, dir.x, t);
      setParam(listener.forwardY, dir.y, t);
      setParam(listener.forwardZ, dir.z, t);
      setParam(listener.upX, 0, t);
      setParam(listener.upY, 1, t);
      setParam(listener.upZ, 0, t);
    } else {
      listener.setPosition(lx, ly, lz);
      listener.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0);
    }
    for (const c of [...calls.values()]) {
      const at = peerAt(c.id);
      if (at && Math.hypot(at.x - me.x, at.z - me.z) * mpu > CUT_M) {
        drop(c.id);
        continue;
      }
      if (c.badAt && now - c.badAt > FAIL_MS && c.pc.connectionState === 'disconnected') {
        drop(c.id);
        continue;
      }
      if (c.panner && at) {
        const px = at.x * mpu, py = at.y * mpu + HEAD_M, pz = at.z * mpu;
        c.pos = { x: px, y: py, z: pz };
        if (c.panner.positionX) {
          setParam(c.panner.positionX, px, t);
          setParam(c.panner.positionY, py, t);
          setParam(c.panner.positionZ, pz, t);
        } else c.panner.setPosition(px, py, pz);
      }
      if (c.gain) {
        const g = isMuted(c.id) ? 0 : 1;
        if (c.gain.gain.value !== g) c.gain.gain.value = g;
      }
      if (c.an) {
        c.rms = rmsOf(c.an);
        c.level = rmsOf(c.out);
        if (c.rms > SPEAK_RMS) c.loudAt = now;
      }
    }
  }

  return {
    pair,
    unpair: close,
    close,
    sig,
    setIce,
    update,
    get size() {
      return calls.size;
    },
    // live calls (a pair whose peer connection connected)
    get live() {
      let n = 0;
      for (const c of calls.values()) if (c.pc.connectionState === 'connected') n += 1;
      return n;
    },
    ids: () => [...calls.keys()],
    // the ring on the name tag: RMS over 0.02, held 150 ms (3e)
    speaking(id) {
      const c = calls.get(id);
      return !!c && performance.now() - c.loudAt < SPEAK_HOLD_MS;
    },
    // 11e: { state, rms, gain, panner } (+ level: RMS after the panner;
    // d: metres from the listener to the panner)
    info(id) {
      const c = calls.get(id);
      if (!c) return null;
      const r = (n) => Math.round(n * 10000) / 10000;
      return {
        state: c.pc.connectionState,
        rms: r(c.rms),
        level: r(c.level),
        gain: c.gain ? c.gain.gain.value : isMuted(id) ? 0 : 1,
        panner: c.pos && { x: Math.round(c.pos.x * 100) / 100, y: Math.round(c.pos.y * 100) / 100, z: Math.round(c.pos.z * 100) / 100 },
        d: c.pos && lpos ? Math.round(Math.hypot(c.pos.x - lpos.x, c.pos.y - lpos.y, c.pos.z - lpos.z) * 100) / 100 : null,
      };
    },
    // close every call (3g); the mic track is the caller's
    stop() {
      stopped = true;
      for (const id of [...calls.keys()]) close(id);
    },
  };
}
