import * as THREE from 'three';

export const WATER_LEVEL_M = -1.75;

const NOISE = /* glsl */ `
varying vec3 vPark;
uniform float uTime;
uniform float uNight;
float rHash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float rNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float rFbm(vec2 p) { return rNoise(p) * 0.55 + rNoise(p * 2.13 + 17.1) * 0.3 + rNoise(p * 4.31 + 5.7) * 0.15; }
vec3 rBump(vec2 p, float k) {
  float h = rFbm(p);
  return normalize(vec3((h - rFbm(p + vec2(0.35, 0.0))) * k, 1.0, (h - rFbm(p + vec2(0.0, 0.35))) * k));
}
`;

const CLIP = /* glsl */ `
if (texture2D(tInside, (vPark.xz - uRect.xy) / (uRect.zw - uRect.xy)).r < 0.5) discard;
`;

const TURF_PARS = /* glsl */ `
float rTurf(vec3 c) {
  return smoothstep(1.35, 1.7, c.g / max(c.b, 0.004)) * smoothstep(0.72, 0.84, c.g / max(c.r, 0.004));
}
vec3 rFreshen(vec3 c) {
  float dry = smoothstep(0.88, 1.12, c.r / max(c.g, 0.004));
  return mix(c, c * vec3(0.6, 0.86, 0.72), dry);
}
`;

const GROUND_COLOR = /* glsl */ `
{
  vec2 p = vPark.xz;
  float px = max(length(dFdx(p)), length(dFdy(p)));
  float fine = clamp(1.0 - px * 9.0, 0.0, 1.0), mid = clamp(1.0 - px * 1.6, 0.0, 1.0);
  vec3 c = diffuseColor.rgb;
  float green = rTurf(c);
  rGrass = max(green, smoothstep(-0.1, -0.4, vPark.y));
  c = mix(c, rFreshen(c), green);
  float patches = rFbm(p * 0.11), tufts = rFbm(p * 2.6);
  vec3 grass = c * mix(0.72, 1.3, patches) * mix(1.0, mix(0.62, 1.42, tufts), mid) * mix(1.0, mix(0.6, 1.5, rNoise(p * vec2(46.0, 39.0))), fine);
  vec3 grain = c * mix(0.9, 1.1, rFbm(p * 0.35)) * mix(1.0, mix(0.8, 1.2, rNoise(p * 31.0)), fine);
  vec3 dry = vec3(0.22, 0.19, 0.07) * mix(0.7, 1.2, tufts);
  c = mix(grain, mix(grass, dry, smoothstep(0.56, 0.82, patches) * 0.4), green);
  float wet = smoothstep(-0.7, -1.7, vPark.y);
  c = mix(c, vec3(0.045, 0.04, 0.022) * mix(0.7, 1.4, tufts), wet);
  diffuseColor.rgb = c;
  rSoft = rBump(p * mix(9.0, 5.0, green), mix(0.25, 1.1, green)) ;
  rSoftK = mid * 0.7;
}
`;

const PITCH_COLOR = /* glsl */ `
{
  vec2 p = vPark.xz;
  float px = max(length(dFdx(p)), length(dFdy(p)));
  float fine = clamp(1.0 - px * 9.0, 0.0, 1.0), mid = clamp(1.0 - px * 1.6, 0.0, 1.0);
  float sand = step(0.5, vSand);
  float turf = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 12.0, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.62) * vec3(1.12, 0.94, 0.9), turf);
  rGrass = max(turf, vSand);
  float pile = mix(rNoise(p * vec2(63.0, 71.0)), rNoise(p * 40.0), sand);
  diffuseColor.rgb *= mix(0.9, 1.09, rFbm(p * mix(0.23, 0.8, sand))) * mix(1.0, mix(0.7, 1.36, pile), fine);
  rSoft = rBump(p * mix(21.0, 2.4, sand), mix(0.7, 1.3, sand));
  rSoftK = mix(fine, mid, sand);
}
`;

const QUAY_COLOR = /* glsl */ `
{
  float px = max(length(dFdx(vRun)), length(dFdy(vRun)));
  float fine = clamp(1.0 - px * 9.0, 0.0, 1.0);
  float stains = rFbm(vec2(vRun.x * 0.9, vRun.y * 0.25)) * 0.6 + rFbm(vRun * 0.35) * 0.4;
  float joint = smoothstep(0.02, 0.05, abs(fract(vRun.x / 4.2) - 0.5) * 4.2);
  float above = vPark.y - (${WATER_LEVEL_M.toFixed(2)});
  float damp = 1.0 - smoothstep(0.12, 0.55, above + (stains - 0.5) * 0.7);
  float moss = (1.0 - smoothstep(0.3, 1.3, above)) * smoothstep(0.42, 0.7, stains);
  vec3 c = diffuseColor.rgb * mix(0.62, 1.22, stains) * mix(1.0, mix(0.8, 1.18, rNoise(vRun * 34.0)), fine) * mix(0.55, 1.0, joint);
  diffuseColor.rgb = mix(c, vec3(0.07, 0.10, 0.03), moss * 0.65) * mix(1.0, 0.38, damp);
}
`;

function mirrorCode(steps) {
  return /* glsl */ `
vec4 rMirror(vec3 from, vec3 dir) {
  dir = normalize(vec3(dir.x, max(dir.y, 0.015), dir.z));
  float gone = 0.5;
  for (int i = 0; i < ${steps}; i++) {
    vec3 at = from + dir * gone;
    vec2 uv = (at.xz - uMirrorRect.xy) / (uMirrorRect.zw - uMirrorRect.xy);
    float high = textureLod(tMirrorHeight, uv, 0.0).r;
    float climb = at.y - from.y, top = high * 40.0;
    if (climb < top && high > 0.02) {
      float shade = mix(0.45, 1.0, clamp(climb / max(top, 1.0), 0.0, 1.0)) * mix(0.55, 1.35, rNoise(at.xz * 1.1 + at.y * 1.7));
      return vec4(textureLod(tMirror, uv, 0.0).rgb * shade, smoothstep(0.0, 1.8, top - climb) * smoothstep(1.0, 6.0, gone) * 0.94);
    }
    gone *= ${steps > 20 ? '1.22' : '1.42'};
  }
  return vec4(0.0);
}
float rRipple(vec2 p) {
  return rFbm(p * vec2(0.9, 1.4) + vec2(uTime * 0.35, uTime * 0.12)) * 0.6 + rFbm(p * 3.1 - vec2(uTime * 0.25, -uTime * 0.42)) * 0.4;
}
`;
}

const WATER_NORMAL = /* glsl */ `
{
  vec2 p = vPark.xz;
  float mid = clamp(1.0 - max(length(dFdx(p)), length(dFdy(p))) * 1.6, 0.0, 1.0);
  float h = rRipple(p);
  vec2 slope = vec2(rRipple(p + vec2(0.12, 0.0)) - h, rRipple(p + vec2(0.0, 0.12)) - h) / 0.12;
  rWave = normalize(vec3(-slope.x * 0.05 * mid, 1.0, -slope.y * 0.05 * mid));
  normal = normalize((viewMatrix * vec4(rWave, 0.0)).xyz);
}
`;

const WATER_OUT = /* glsl */ `
{
  vec3 toEye = normalize(uEye - vPark);
  float facing = clamp(dot(rWave, toEye), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec4 seen = rMirror(vPark, reflect(-toEye, rWave));
  float day = mix(0.7, 0.05, uNight);
  float glare = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
  outgoingLight /= 1.0 + 0.7 * max(0.0, glare - 0.6);
  outgoingLight = mix(outgoingLight, diffuseColor.rgb * day * 0.5 + seen.rgb * day * fresnel, seen.a);
}
`;

const LEAF_VERTEX = /* glsl */ `
#ifdef USE_INSTANCING
  float card = color.g;
  float roll = fract(sin(card * 12.9898 + aLeaf.w * 78.233) * 43758.5453);
  float kept = 1.0;
  #ifdef USE_FOG
    kept = 1.0 - seasonW.w * 0.42;
  #endif
  if (roll > kept) transformed = vec3(0.0, -50.0, 0.0);
  float gust = sin(uTime * 1.3 + aLeaf.w * 40.0 + position.x * 0.7) + 0.6 * sin(uTime * 2.9 + position.z * 1.9 + card);
  transformed.x += gust * 0.022 * clamp(position.y * 0.16, 0.0, 1.6);
  transformed.z += gust * 0.016 * clamp(position.y * 0.16, 0.0, 1.6);
  vLight = color.r;
  vLeaf = aLeaf.rgb;
  vTurn = aLeaf.w;
#endif
`;

const LEAF_COLOR = /* glsl */ `
#include <map_fragment>
{
  vec2 texel = fwidth(vMapUv) * vec2(1024.0, 512.0);
  diffuseColor.a *= 1.0 + 0.3 * max(0.0, log2(max(texel.x, texel.y)));
  vec3 fresh = vec3(0.13, 0.2, 0.045) * mix(0.8, 1.25, vTurn);
  float turned = 1.0;
  #ifdef USE_FOG
    turned = clamp(seasonW.z + seasonW.w * 0.9, 0.0, 1.0);
  #endif
  diffuseColor.rgb = (0.3 + diffuseColor.rgb * 0.8) * mix(fresh, vLeaf, turned) * vLight * 1.1;
}
`;

const LEAF_GLOW = /* glsl */ `
#include <emissivemap_fragment>
{
  float back = pow(max(dot(-normalize(vViewPosition), uSunView), 0.0), 2.5);
  totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (0.08 + back * 0.4) * vLight;
}
`;

const LAMP_LIGHT = /* glsl */ `
#include <emissivemap_fragment>
if (uNight > 0.01) {
  float lamp = texture2D(tLamps, (vPark.xz - uLampRect.xy) / (uLampRect.zw - uLampRect.xy)).r;
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.78, 0.5) * lamp * uNight * 1.5 * (1.0 - smoothstep(4.5, 7.5, vPark.y));
}
`;

function patch(material, shared, edit) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPark;\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPark = transformed;\n#ifdef USE_INSTANCING\nvPark = (instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tLamps;\nuniform vec4 uLampRect;\n${NOISE}`);
    edit(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', LAMP_LIGHT);
  };
  material.customProgramCacheKey = () => `rodovia-${material.name}`;
  return material;
}

const SOFT_NORMAL = '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, (viewMatrix * vec4(rSoft, 0.0)).xyz, rSoftK));';
const SOFT_PARS = 'vec3 rSoft = vec3(0.0, 1.0, 0.0);\nfloat rSoftK = 0.0;\nfloat rGrass = 0.0;';
const CLIP_PARS = 'uniform sampler2D tInside;\nuniform vec4 uRect;';

const NEVER_PUDDLES = new Set(['water', 'blades', 'lawn', 'litter', 'leaf', 'lamp']);
const DRY_TURF = '#include <lights_physical_fragment>\nmaterial.roughness = mix(material.roughness, max(material.roughness, 0.78), rGrass);';

export function createSurfaces(shared, { lite = false } = {}) {
  const standard = (name, options, edit) => {
    const material = new THREE.MeshStandardMaterial({ metalness: 0, ...options });
    material.name = name;
    material.defines = { ...material.defines, BRG_NO_DUST: '' };
    if (NEVER_PUDDLES.has(name)) material.defines.BRG_WATER = '';
    return patch(material, shared, edit);
  };
  const ground = standard('ground', { map: shared.tGround.value, roughness: 0.96 }, (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${CLIP_PARS}\n${SOFT_PARS}\n${TURF_PARS}`)
      .replace('#include <map_fragment>', `${CLIP}\n#include <map_fragment>\n${GROUND_COLOR}`)
      .replace('#include <lights_physical_fragment>', DRY_TURF)
      .replace('#include <normal_fragment_maps>', SOFT_NORMAL);
  });
  const pitch = standard('pitch', { map: shared.tPitches.value, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSand;\nvarying float vSand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = aSand;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vSand;\n${SOFT_PARS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${PITCH_COLOR}`)
      .replace('#include <lights_physical_fragment>', DRY_TURF)
      .replace('#include <normal_fragment_maps>', SOFT_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.96, 0.88) * uNight * 0.55 * (1.0 - vSand);');
  });
  const solid = standard('solid', { vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.9, 1.08, rFbm(vPark.xz * 1.7 + vPark.y * 2.3));');
  });
  const quay = standard('quay', { vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRun;\nvarying vec2 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = aRun;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRun;').replace('#include <color_fragment>', `#include <color_fragment>\n${QUAY_COLOR}`);
  });
  const water = standard('water', { color: new THREE.Color(0.02, 0.028, 0.016), roughness: 0.08 }, (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${CLIP_PARS}\nuniform sampler2D tMirror;\nuniform sampler2D tMirrorHeight;\nuniform vec4 uMirrorRect;\nuniform vec3 uEye;\nvec3 rWave = vec3(0.0, 1.0, 0.0);`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${mirrorCode(lite ? 12 : 26)}`)
      .replace('#include <map_fragment>', `${CLIP}\n#include <map_fragment>\ndiffuseColor.rgb *= mix(0.7, 1.5, rFbm(vPark.xz * 0.2));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${WATER_NORMAL}`)
      .replace('#include <opaque_fragment>', `${WATER_OUT}\n#include <opaque_fragment>`);
  });
  const blades = standard('blades', { vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
transformed.x += sin(uTime * 1.6 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.4) * 0.09 * position.y * position.y;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.75));');
  });
  const lawn = standard('lawn', { roughness: 1, side: THREE.DoubleSide }, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tGround;\nuniform vec4 uRect;\nuniform vec3 uEye;\nuniform float uLawnRadius;\nvarying vec3 vTurf;\n${TURF_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vec2 root = instanceMatrix[3].xz;
vec3 turf = texture2D(tGround, (root - uRect.xy) / (uRect.zw - uRect.xy)).rgb;
float grows = step(0.6, rTurf(turf));
turf = rFreshen(turf);
float near = 1.0 - smoothstep(uLawnRadius * 0.45, uLawnRadius * 0.95, distance(root, uEye.xz));
transformed.x += sin(uTime * 1.9 + root.x * 0.8 + root.y * 0.5) * 0.12 * position.y * position.y;
transformed *= grows * near;
vTurf = turf * mix(0.5, 1.75, clamp(position.y, 0.0, 1.0));
#endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurf;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vTurf;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  });
  const litter = standard('litter', { vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, () => {});
  const mesh = (name, color, opacity) => standard(name, { map: shared.tMesh.value, color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.7 }, () => {});
  const bark = standard('bark', { color: 0x5c5042, roughness: 0.95 }, () => {});
  const leaf = standard('leaf', { map: shared.tLeaf.value, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.35 }, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color;\nattribute vec4 aLeaf;\nvarying float vLight;\nvarying vec3 vLeaf;\nvarying float vTurn;\n#ifdef USE_FOG\nuniform vec4 seasonW;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LEAF_VERTEX}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLight;\nvarying vec3 vLeaf;\nvarying float vTurn;\nuniform vec3 uSunView;\nuniform vec3 uSunColor;')
      .replace('#include <map_fragment>', LEAF_COLOR)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', LEAF_GLOW);
  });
  const lamp = standard('lamp', { color: 0xd8d8d4, side: THREE.DoubleSide }, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.82, 0.58) * 2.6 * uNight;');
  });
  return { lamp, ground, pitch, solid, quay, water, blades, lawn, litter, bark, leaf, fence: mesh('fence', 0x2a2e2e, 0.85), net: mesh('net', 0xefefec, 0.9) };
}
