// Post-processing: one EffectComposer, linear HDR until the OutputPass.
//
//   RenderPass        scene into a half-float target with a depth texture
//   SunRaysPass       sun shafts (3d-sky-rays): bright open sky near the
//                     visible sun, marched radially toward it at half
//                     resolution, so towers, ridges and crowns cut the
//                     shafts (skipped when the sun is off screen or below
//                     the horizon); the same composite carries the faint
//                     summer heat haze over far ground
//
// setQuality('2x') renders two drawing-buffer pixels per CSS pixel
// (3d-retina-resolution): renderer, composer and every pass follow.
//   UnrealBloomPass   threshold 1.5 in linear HDR: only emissive things
//                     (gold pins, the main-street glow, routes, lamps, lit
//                     windows, the sun) pass it; sunlit stone stays below.
//                     At the city overview by day: threshold 1.58, weaker
//                     and tighter, so the pins stay small (update())
//   OutputPass        ACES tone mapping and sRGB, once
//   SMAAPass          anti-aliasing on the display-referred image
//   FinishPass        a soft vignette and fine film grain
//
// With effects off, main.js renders straight to the canvas instead.
import * as THREE from 'three';
import { deviceDpr } from './scene.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

const LAB_FLAGS = ['agx', 'punch', 'ao', 'ao-debug', 'grade'];
const LUMA = /* glsl */ `const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);`;
const METRES_PER_WORLD_UNIT = 4;
const AO_OFF_BEYOND = 900;

export function parseLab(text) {
  const flags = new Set();
  for (const word of String(text || '').split(',')) if (LAB_FLAGS.includes(word.trim())) flags.add(word.trim());
  if (flags.has('ao-debug')) flags.add('ao');
  return flags;
}

const DEFAULT_LAB = 'agx,punch';

function labFromUrl() {
  try {
    const asked = new URLSearchParams(location.search).get('lab');
    return parseLab(asked === null ? DEFAULT_LAB : asked);
  } catch {
    return parseLab(DEFAULT_LAB);
  }
}

const SceneContrastShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.14 },
    uSaturation: { value: 1.1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    ${LUMA}
    const float MID_GREY = 0.18;
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 rgb = max(c.rgb, 0.0);
      float l = dot(rgb, LUMA);
      float shaped = MID_GREY * pow(max(l, 1e-6) / MID_GREY, uContrast);
      rgb *= shaped / max(l, 1e-6);
      rgb = max(mix(vec3(shaped), rgb, uSaturation), 0.0);
      gl_FragColor = vec4(rgb, c.a);
    }`,
};

class ContactAOPass extends Pass {
  constructor(scene, camera, skyDepth) {
    super();
    this.needsSwap = false;
    this.camera = camera;
    this.gtao = new GTAOPass(scene, camera, 1, 1);
    this.gtao.output = GTAOPass.OUTPUT.Off;
    this.gtao.updateGtaoMaterial({ samples: 8, distanceFallOff: 1, scale: 1 });
    this.gtao.updatePdMaterial({ samples: 8 });
    this.active = true;
    this.result = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.quad = new FullScreenQuad();
    this.debugView = false;
    this.strength = 0.85;
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tAO: { value: null },
        tDepth: { value: null },
        uNearFar: { value: new THREE.Vector2(1, 16000) },
        uFade: { value: new THREE.Vector2(60, 150) },
        uStrength: { value: this.strength },
        uSkyDepth: skyDepth,
        uDebug: { value: 0 },
        uAOSize: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        ${LUMA}
        uniform sampler2D tDiffuse;
        uniform sampler2D tAO;
        uniform sampler2D tDepth;
        uniform vec2 uNearFar;
        uniform vec2 uFade;
        uniform float uStrength;
        uniform float uSkyDepth;
        uniform float uDebug;
        uniform vec2 uAOSize;
        varying vec2 vUv;
        float viewZ(float dz) {
          float n = uNearFar.x, f = uNearFar.y;
          return n * f / (f - dz * (f - n));
        }
        float depthAwareAO(float z) {
          vec2 texel = 1.0 / uAOSize;
          vec2 base = (floor(vUv * uAOSize - 0.5) + 0.5) * texel;
          float sum = 0.0;
          float weights = 0.0;
          for (int j = 0; j < 2; j++) {
            for (int i = 0; i < 2; i++) {
              vec2 uv = base + vec2(float(i), float(j)) * texel;
              vec2 bilinear = 1.0 - abs(vUv * uAOSize - (uv * uAOSize));
              float zi = viewZ(texture2D(tDepth, uv).x);
              float w = max(bilinear.x * bilinear.y, 1e-3) * exp(-abs(zi - z) / (0.02 * z + 0.05));
              sum += texture2D(tAO, uv).r * w;
              weights += w;
            }
          }
          return weights > 1e-5 ? sum / weights : 1.0;
        }
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          float dz = texture2D(tDepth, vUv).x;
          float z = viewZ(dz);
          float open = step(uSkyDepth, dz);
          float nearK = 1.0 - smoothstep(uFade.x, uFade.y, z);
          float lum = dot(c.rgb, LUMA);
          float shade = 1.0 - 0.55 * smoothstep(0.35, 1.2, lum);
          float emissive = smoothstep(1.3, 1.6, lum);
          float k = uStrength * nearK * shade * (1.0 - emissive) * (1.0 - open);
          float ao = k > 0.001 ? mix(1.0, depthAwareAO(z), k) : 1.0;
          gl_FragColor = uDebug > 0.5 ? vec4(vec3(ao), 1.0) : vec4(c.rgb * ao, c.a);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc;
        varying vec2 vUv;
        void main() { gl_FragColor = texture2D(tSrc, vUv); }`,
      depthTest: false,
      depthWrite: false,
    });
  }

  setSize(w, h) {
    const hw = Math.max(1, Math.floor(w / 2));
    const hh = Math.max(1, Math.floor(h / 2));
    this.gtao.setSize(hw, hh);
    this.compMat.uniforms.uAOSize.value.set(hw, hh);
    this.result.setSize(w, h);
  }

  aimAt(viewDistance) {
    this.active = viewDistance < AO_OFF_BEYOND;
    const metres = THREE.MathUtils.clamp(viewDistance * METRES_PER_WORLD_UNIT * 0.0007, 1.5, 8);
    const radius = metres / METRES_PER_WORLD_UNIT;
    this.gtao.gtaoMaterial.uniforms.radius.value = radius;
    this.gtao.gtaoMaterial.uniforms.thickness.value = radius * 3;
    this.compMat.uniforms.uFade.value.set(Math.max(60, viewDistance * 1.4), Math.max(150, viewDistance * 2.6));
  }

  useSceneDepth(depthTexture) {
    if (this.gtao.depthTexture === depthTexture) return;
    this.gtao.setGBuffer(depthTexture, undefined);
    this.gtao.gtaoMaterial.needsUpdate = true;
    this.gtao.pdMaterial.needsUpdate = true;
  }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.active && !this.debugView) return;
    this.useSceneDepth(readBuffer.depthTexture);
    this.gtao.render(renderer, null, readBuffer);
    const u = this.compMat.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tAO.value = this.gtao.pdRenderTarget.texture;
    u.tDepth.value = readBuffer.depthTexture;
    u.uNearFar.value.set(this.camera.near, this.camera.far);
    u.uStrength.value = this.strength;
    u.uDebug.value = this.debugView ? 1 : 0;
    this.quad.material = this.compMat;
    renderer.setRenderTarget(this.result);
    this.quad.render(renderer);
    this.copyMat.uniforms.tSrc.value = this.result.texture;
    this.quad.material = this.copyMat;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.gtao.dispose();
    this.result.dispose();
    this.compMat.dispose();
    this.copyMat.dispose();
    this.quad.dispose();
  }
}

// Sunlit pale stone facing a low sun reaches about 1.3 in linear HDR; the
// emissive things are pushed above 1.5 (pins 1.8, lamps, lit windows, sun)
export const BLOOM_THRESHOLD = 1.5;

const QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// ------------------------------------------------------------ sun rays
class SunRaysPass extends Pass {
  constructor() {
    super();
    this.needsSwap = true;
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.raysRT = new THREE.WebGLRenderTarget(1, 1, opts);
    this.sun = new THREE.Vector2(0.5, 0.5);
    this.strength = 0;
    this.tint = new THREE.Color(1, 0.85, 0.6);
    this.quad = new FullScreenQuad();
    // tuning (3d-sky-rays): energy threshold over the sky luminance, the
    // source falloff around the sun, what the foreground keeps of the shafts
    this.threshold = { value: 0.85 };
    this.nearK = { value: 14 };
    this.fore = { value: 0.36 };
    this.gain = 1.9;
    // the depth from which a pixel counts as open sky: 0.99999 on the map;
    // walk mode's short far plane (5 km) needs a value from the live
    // near/far (set every frame in update), or the whole far fade would read
    // as sky
    this.skyDepth = { value: 0.99999 };
    this.maskMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uSun: { value: this.sun }, uAspect: { value: 1 }, uThreshold: this.threshold, uNearK: this.nearK, uSkyDepth: this.skyDepth },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform vec2 uSun;
        uniform float uAspect;
        uniform float uThreshold;
        uniform float uNearK;
        uniform float uSkyDepth;
        varying vec2 vUv;
        void main() {
          // the sky is never written to the depth buffer: depth 1 is open
          // sky, anything nearer an occluder (hills, crowns, towers)
          float sky = step(uSkyDepth, texture2D(tDepth, vUv).x);
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          // energy of the bright sky only, capped (no single-pixel suns);
          // the golden-hour sky near the sun sits around 0.7 .. 1.4 linear
          float e = min(max(lum - uThreshold, 0.0), 2.0);
          vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
          float near = exp(-dot(d, d) * uNearK);
          gl_FragColor = vec4(c / max(lum, 1e-4) * e * sky * near, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uSun: { value: this.sun } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc;
        uniform vec2 uSun;
        varying vec2 vUv;
        const int N = 40;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec2 delta = (vUv - uSun) * 0.9 / float(N);
          // stable jitter against banding (no shimmer: it does not animate)
          vec2 uv = vUv - delta * hash(vUv * 731.0);
          vec3 sum = vec3(0.0);
          float w = 1.0;
          float ws = 0.0;
          for (int i = 0; i < N; i++) {
            uv -= delta;
            if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) sum += texture2D(tSrc, uv).rgb * w;
            ws += w;
            w *= 0.955;
          }
          gl_FragColor = vec4(sum / max(ws, 1e-4), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    // Summer heat haze rides on the same composite: far ground near the
    // horizon shimmers a fraction of a pixel (uHaze 0..1, seasons.js).
    this.haze = 0;
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tRays: { value: null },
        tDepth: { value: null },
        uStrength: { value: 0 },
        uTint: { value: this.tint },
        uHaze: { value: 0 },
        uTime: { value: 0 },
        uNearFar: { value: new THREE.Vector2(1, 16000) }, // the live camera's, every frame (update)
        uTexel: { value: new THREE.Vector2(1, 1) },
        uFore: this.fore,
        uSkyDepth: this.skyDepth,
      },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tRays;
        uniform sampler2D tDepth;
        uniform float uStrength;
        uniform vec3 uTint;
        uniform float uHaze;
        uniform float uTime;
        uniform vec2 uNearFar;
        uniform vec2 uTexel;
        uniform float uFore;
        uniform float uSkyDepth;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv;
          float dz = texture2D(tDepth, vUv).x;
          float sky = step(uSkyDepth, dz);
          if (uHaze > 0.001 && sky < 0.5) {
            // view distance from the perspective depth
            float n = uNearFar.x, f = uNearFar.y;
            float z = n * f / (f - dz * (f - n));
            float far = smoothstep(700.0, 2600.0, z);
            float w = sin(vUv.y / uTexel.y * 0.21 + uTime * 5.3) * sin(vUv.x / uTexel.x * 0.013 + vUv.y / uTexel.y * 0.05 - uTime * 1.7);
            uv.x += w * uTexel.x * 1.1 * far * uHaze;
          }
          vec4 c = texture2D(tDiffuse, uv);
          // foreground keeps its contrast: the shafts read in the air, not
          // as a wash over stone and leaves (3d-sky-rays)
          float k = mix(uFore, 1.0, sky);
          if (uStrength > 0.001) c.rgb += texture2D(tRays, vUv).rgb * uTint * uStrength * k;
          gl_FragColor = c;
        }`,
      depthTest: false,
      depthWrite: false,
    });
  }

  setSize(w, h) {
    const hw = Math.max(1, Math.floor(w / 2));
    const hh = Math.max(1, Math.floor(h / 2));
    this.maskRT.setSize(hw, hh);
    this.raysRT.setSize(hw, hh);
    this.maskMat.uniforms.uAspect.value = w / Math.max(1, h);
    this.compMat.uniforms.uTexel.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
  }

  render(renderer, writeBuffer, readBuffer) {
    // the ray buffers are skipped when only the heat haze is on
    if (this.strength > 0.001) {
      this.maskMat.uniforms.tDiffuse.value = readBuffer.texture;
      this.maskMat.uniforms.tDepth.value = readBuffer.depthTexture;
      this.quad.material = this.maskMat;
      renderer.setRenderTarget(this.maskRT);
      this.quad.render(renderer);

      this.blurMat.uniforms.tSrc.value = this.maskRT.texture;
      this.quad.material = this.blurMat;
      renderer.setRenderTarget(this.raysRT);
      this.quad.render(renderer);
    }

    this.compMat.uniforms.uHaze.value = this.haze;
    this.compMat.uniforms.tDiffuse.value = readBuffer.texture;
    this.compMat.uniforms.tRays.value = this.raysRT.texture;
    this.compMat.uniforms.tDepth.value = readBuffer.depthTexture;
    this.compMat.uniforms.uStrength.value = this.strength;
    this.quad.material = this.compMat;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.maskRT.dispose();
    this.raysRT.dispose();
    this.maskMat.dispose();
    this.blurMat.dispose();
    this.compMat.dispose();
    this.quad.dispose();
  }
}

// ------------------------------------------------------------ finish
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.035 },
    uVignette: { value: 0.22 },
    uAspect: { value: 1.6 },
    uGrade: { value: 0 },
  },
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uAspect;
    uniform float uGrade;
    varying vec2 vUv;
    float hash(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }
    float gamutLimit(float l, float d) {
      return d > 1e-5 ? (1.0 - l) / d : d < -1e-5 ? l / -d : 1e5;
    }
    vec3 vibranceInGamut(vec3 c) {
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      float boost = 0.22 * smoothstep(0.015, 0.06, chroma) * (1.0 - smoothstep(0.18, 0.5, chroma));
      vec3 d = c - vec3(l);
      float room = min(gamutLimit(l, d.r), min(gamutLimit(l, d.g), gamutLimit(l, d.b)));
      return vec3(l) + d * min(1.0 + boost, max(room, 1.0));
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (uGrade > 0.5) {
        c.rgb = vibranceInGamut(c.rgb);
      } else {
        // a light grade: a touch more colour and mid-tone contrast
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = clamp(mix(vec3(l), c.rgb, 1.08), 0.0, 1.0);
        c.rgb = c.rgb + (c.rgb - 0.5) * c.rgb * (1.0 - c.rgb) * 0.35;
      }
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      float v = smoothstep(0.35, 1.05, length(d));
      c.rgb *= 1.0 - uVignette * v;
      // grain: strongest in the mid-tones, never lifts the blacks
      float n = hash(vec3(gl_FragCoord.xy, floor(uTime * 24.0))) - 0.5;
      float mid = 4.0 * c.g * (1.0 - c.g);
      c.rgb += n * uGrain * mid;
      gl_FragColor = c;
    }`,
};

// ------------------------------------------------------------ public
export function createEffects(renderer, scene, camera, { reducedMotion = false, lazy = false } = {}) {
  // The pipeline allocates a half-float target with a depth texture and about
  // a dozen more full and half-size targets (bloom mips, SMAA, rays). A class
  // that draws straight to the canvas (lazy) never pays for them until the
  // user turns the effects on.
  let composer = null;
  let rays = null;
  let bloom = null;
  let smaa = null;
  let finish = null;
  let contactAO = null;
  let sceneContrast = null;
  let lab = labFromUrl();
  const baseToneMapping = renderer.toneMapping;
  let postLevel = 0; // the perf governor's post cost step (setPostLevel)
  function applyLab() {
    renderer.toneMapping = enabled && lab.has('agx') ? THREE.AgXToneMapping : baseToneMapping;
    if (!composer) return;
    contactAO.enabled = lab.has('ao');
    contactAO.debugView = lab.has('ao-debug');
    sceneContrast.enabled = lab.has('punch');
    finish.uniforms.uGrade.value = lab.has('grade') ? 1 : 0;
  }
  function build() {
    if (composer) return;
    const size = renderer.getSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x || 1, size.y || 1, {
      type: THREE.HalfFloatType,
      depthTexture: new THREE.DepthTexture(size.x || 1, size.y || 1),
    });
    composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(renderer.getPixelRatio());

    const renderPass = new RenderPass(scene, camera);
    rays = new SunRaysPass();
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x || 1, size.y || 1), 0.55, 0.55, BLOOM_THRESHOLD);
    const output = new OutputPass();
    smaa = new SMAAPass();
    finish = new ShaderPass(FinishShader);
    contactAO = new ContactAOPass(scene, camera, rays.skyDepth);
    sceneContrast = new ShaderPass(SceneContrastShader);
    composer.addPass(renderPass);
    composer.addPass(contactAO);
    composer.addPass(rays);
    composer.addPass(bloom);
    composer.addPass(sceneContrast);
    composer.addPass(output);
    composer.addPass(smaa);
    composer.addPass(finish);
    bloom.enabled = postLevel < 2;
    smaa.enabled = postLevel < 3;
    applyLab();
    drawRatio = 0;
    if (last) applySize(last.w, last.h, last.dpr, last.scale);
  }

  let enabled = false;
  const _p = new THREE.Vector3();
  const _v = new THREE.Vector3();
  let sunSource = null; // the visible sun (scene.js skySunDir), when set
  let haze = 0;

  // 0 at street and landmark distance, 1 at the city overview (camera to
  // orbit focus, world units; the default overview sits near 2950)
  function overviewK() {
    const f = camera.userData.focus;
    return THREE.MathUtils.smoothstep(f ? camera.position.distanceTo(f) : 300, 800, 2500);
  }

  // sun position on screen, and how much of the shafts to show. The source
  // is projected from the camera along the sun direction; behind the camera
  // it is rejected before its coordinates are used, and off screen it fades
  // out (a small overscan keeps a sun just above the frame).
  function aim(sunDir, night) {
    _v.copy(sunSource || sunDir);
    const facing = camera.getWorldDirection(_p).dot(_v);
    // a point toward the sun inside the far plane (walk mode's is 1250
    // units, walk-lod.js), or it projects behind it (z > 1) and the rays go off
    _p.copy(camera.position).addScaledVector(_v, Math.min(5000, 0.9 * camera.far)).project(camera);
    const inFront = facing > 0.05 && _p.z < 1;
    const off = Math.max(Math.abs(_p.x), Math.abs(_p.y));
    const fade = inFront ? 1 - THREE.MathUtils.smoothstep(off, 1.0, 1.45) : 0;
    const low = 1 - THREE.MathUtils.smoothstep(_v.y, 0.25, 0.7); // strongest near the horizon
    const s = fade * THREE.MathUtils.smoothstep(_v.y, -0.02, 0.06) * (1 - night) * (0.35 + 0.65 * low);
    rays.sun.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5);
    rays.strength = s * rays.gain;
    rays.haze = haze;
    rays.enabled = (s > 0.01 || haze > 0.001) && postLevel < 1;
  }

  // ---- quality: auto (the device pixel ratio, capped at 2 by main.js) or
  // a fixed 200 % (two drawing-buffer pixels per CSS pixel, 3d-retina-
  // resolution skill). main.js keeps sizing the canvas; setSize applies the
  // mode on top, so renderer, composer and every pass stay in step.
  let quality = 'auto';
  let last = null; // { w, h, dpr, scale } from the last setSize
  let drawRatio = 0; // the composer's pixel ratio (0: no composer yet)
  // the app's cap (scene.js DPR): 2, or 1.5 / 1.25 in light mode; main.js
  // passes it with or without the governor's scale
  const autoDpr = (dpr) => dpr === deviceDpr() || dpr === deviceDpr(1);
  function limitFor(w, h) {
    const gl = renderer.getContext();
    const maxRB = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
    const maxTex = renderer.capabilities.maxTextureSize || 4096;
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [maxRB, maxRB];
    const side = Math.min(maxRB, maxTex, vp[0], vp[1]);
    return side / Math.max(w, h, 1);
  }
  function ratioFor(w, h, dpr) {
    // an explicit ratio from a capture (share.js) is kept as it is
    if (quality !== '2x' || !autoDpr(dpr)) return dpr;
    return Math.min(2, Math.max(dpr, Math.floor(limitFor(w, h) * 100) / 100));
  }
  // scale: the governor's dynamic resolution, applied to the composer's
  // targets only (main.js keeps the canvas at the full ratio while the
  // effects are on: a canvas resize waits for the GPU, a render target does
  // not). The 2x mode, when it raises the ratio, draws at 2 as before.
  function applySize(w, h, dpr, scale = 1) {
    const r = ratioFor(w, h, dpr);
    if (renderer.getPixelRatio() !== r) {
      renderer.setPixelRatio(r);
      renderer.setSize(w, h, false);
    }
    if (composer) {
      const d = r !== dpr ? r : r * scale;
      if (d !== drawRatio || composer._width !== w || composer._height !== h) {
        drawRatio = d;
        composer.setPixelRatio(d);
        composer.setSize(w, h);
      }
      finish.uniforms.uAspect.value = w / Math.max(1, h);
    }
    return r;
  }

  const api = {
    get composer() {
      return composer;
    },
    get bloom() {
      return bloom;
    },
    get rays() {
      return rays;
    },
    get built() {
      return !!composer;
    },
    get enabled() {
      return enabled;
    },
    setEnabled(on) {
      enabled = !!on;
      if (enabled) build();
      applyLab();
    },
    // adaptive post cost: 0 all passes, 1 no sun rays, 2 no bloom, 3 no SMAA.
    // It only lowers the cost of a stack that is on; the user's fx toggle
    // (setEnabled) stays the master switch.
    setPostLevel(n) {
      postLevel = THREE.MathUtils.clamp(n | 0, 0, 3);
      if (bloom) bloom.enabled = postLevel < 2;
      if (smaa) smaa.enabled = postLevel < 3;
    },
    get postLevel() {
      return postLevel;
    },
    setLab(text) {
      lab = parseLab(text);
      applyLab();
      return [...lab].join(',');
    },
    get lab() {
      return [...lab].join(',');
    },
    // dpr: the canvas ratio; scale: the composer draws at dpr * scale
    setSize(w, h, dpr, scale = 1) {
      last = { w, h, dpr, scale };
      applySize(w, h, dpr, scale);
    },
    // the scene's drawing-buffer pixels per CSS pixel: the composer's ratio
    // while the effects are on, the canvas ratio otherwise
    get drawRatio() {
      return enabled && drawRatio ? drawRatio : renderer.getPixelRatio();
    },
    // 'auto' | '2x'. Returns the effective state: { mode, ratio, ok }. 2x is
    // refused (ok false) when the GPU cannot hold a 200 % buffer.
    setQuality(mode) {
      quality = mode === '2x' ? '2x' : 'auto';
      if (!last) return { mode: quality, ratio: renderer.getPixelRatio(), ok: true };
      const r = applySize(last.w, last.h, last.dpr, last.scale);
      const ok = quality !== '2x' || r >= 2;
      if (!ok) {
        quality = 'auto';
        applySize(last.w, last.h, last.dpr, last.scale);
      }
      return { mode: quality, ratio: renderer.getPixelRatio(), ok };
    },
    get quality() {
      return quality;
    },
    // the visible sun for the ray source (scene.js skySunDir)
    setSunSource(v) {
      sunSource = v;
    },
    // summer heat haze 0..1 (seasons.js)
    setHaze(k) {
      haze = k;
    },
    // night: 0..1; bloom a little stronger so lamps and windows glow
    // street: 0..1, the walker's eye height (walk.js). Lit shop windows fill
    // much of that frame, and a wide glow from them reads as a white haze:
    // there the bloom is weaker, tighter, and only for the brightest light.
    update(dt, sunDir, night, street = 0) {
      build();
      if (!reducedMotion) finish.uniforms.uTime.value += dt;
      if (!reducedMotion) rays.compMat.uniforms.uTime.value += dt;
      rays.compMat.uniforms.uNearFar.value.set(camera.near, camera.far);
      // open sky: on the map (far 16000 units) depth >= 0.99999 as before;
      // with a shorter far plane (walk mode) the perspective depth of 97 %
      // of the live far plane, so the faded far city is not read as sky
      {
        const n = camera.near, f = camera.far;
        rays.skyDepth.value = f >= 16000 ? 0.99999 : (f / (f - n)) * (1 - n / (0.97 * f));
      }
      aim(sunDir, night);
      if (contactAO.enabled) {
        const focus = camera.userData.focus;
        contactAO.aimAt(focus ? camera.position.distanceTo(focus) : 40);
      }
      // at the overview the glowing roads cover much of the frame and the
      // pins are a few pixels: a lower, tighter bloom with a slightly higher
      // threshold keeps the city crisp and the pins small (close-ups and
      // the night keep the full glow)
      const far = overviewK() * (1 - night);
      bloom.threshold = BLOOM_THRESHOLD + 0.08 * far + 0.5 * street;
      bloom.strength = (0.32 + 0.12 * night) * (1 - 0.35 * far) * (1 - 0.55 * street);
      bloom.radius = 0.45 + 0.1 * night - 0.2 * far - 0.3 * street;
    },
    render() {
      build();
      composer.render();
    },
    dispose() {
      composer?.dispose();
      rays?.dispose();
      contactAO?.dispose();
    },
  };
  if (!lazy) build();
  return api;
}
