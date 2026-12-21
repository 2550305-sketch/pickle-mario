// One atmosphere for the whole valley: distance + height aerial perspective, a
// low valley mist that hugs the water, sun-side in-scattering and the fire that
// burns a warm clearing through the haze. Every lit shader (terrain, grass,
// trees, stone, cloth, water) calls the same function, so distance reads the
// same whichever surface it is laid over.
import * as THREE from '../vendor/three.module.min.js';

// ---------------------------------------------------------------- vertex side
// world position of the shaded sample, instancing included, so a clump of grass
// fogged by its own depth matches the hill behind it
export const ATMOS_VERT_WORLD = /* glsl */`
  vec4 atmW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    atmW = instanceMatrix * atmW;
  #endif
  vAtmWorld = (modelMatrix * atmW).xyz;
`;

// -------------------------------------------------------------- fragment side
export const ATMOS_PARS = /* glsl */`
  uniform vec3 uAtmSunDir;
  uniform vec3 uAtmSunCol;
  uniform vec3 uAtmHaze;
  uniform vec3 uAtmMist;
  uniform float uAtmHazeDensity;
  uniform float uAtmHazeHeight;
  uniform float uAtmHazeBase;
  uniform float uAtmMistDensity;
  uniform float uAtmMistHeight;
  uniform float uAtmMistBase;
  uniform float uAtmScatter;
  uniform float uAtmMieG;
  uniform float uAtmNight;
  uniform vec3 uAtmFirePos;
  uniform vec3 uAtmFireCol;
  uniform float uAtmFirePower;
  uniform vec3 uAtmGlowPos;
  uniform vec3 uAtmGlowCol;
  uniform float uAtmGlowPower;
  uniform float uAtmDrain;
  uniform float uAtmEnabled;

  // optical depth of an exponential density layer between the eye and a sample,
  // integrated along the straight segment instead of sampled at its ends
  float atmLayerDepth(float y0, float y1, float dist, float dens, float H, float base) {
    float a = max((y0 - base) / H, 0.0);
    float b = max((y1 - base) / H, 0.0);
    float x = b - a;
    float k = abs(x) < 0.002 ? 1.0 - 0.5 * x : (1.0 - exp(-x)) / x;
    return dens * exp(-a) * max(dist, 0.0) * k;
  }

  vec3 atmosphere(vec3 col, vec3 wpos) {
    if (uAtmEnabled < 0.5) return col;
    vec3 ray = wpos - cameraPosition;
    float dist = length(ray);
    if (dist < 0.05) return col;
    float th = atmLayerDepth(cameraPosition.y, wpos.y, dist, uAtmHazeDensity, uAtmHazeHeight, uAtmHazeBase);
    float tm = atmLayerDepth(cameraPosition.y, wpos.y, dist, uAtmMistDensity, uAtmMistHeight, uAtmMistBase);
    float fh = 1.0 - exp(-th);
    float fm = 1.0 - exp(-tm);

    // Henyey-Greenstein: looking toward the sun the air itself glows, looking away
    // it stays the cool colour the sky already gave us
    vec3 rd = ray / dist;
    float mu = dot(rd, uAtmSunDir);
    float g = uAtmMieG;
    float hg = max(1.0 + g * g - 2.0 * g * mu, 0.0015);
    float phase = (1.0 - g * g) / (12.566370614 * hg * sqrt(hg));
    float sunUp = clamp(uAtmSunDir.y * 5.0 + 0.25, 0.0, 1.0);
    vec3 inscatter = uAtmSunCol * phase * uAtmScatter * sunUp;

    // air higher up is thinner and cooler; the valley floor keeps the warm dust
    float alt = clamp((wpos.y - uAtmHazeBase) / 260.0, 0.0, 1.0);
    vec3 airH = uAtmHaze + inscatter;
    airH = mix(airH, airH * vec3(0.90, 0.97, 1.12), alt * 0.6);
    vec3 airM = uAtmMist + inscatter * 1.15;

    // the mist lies lowest and reads first, the broad haze closes over it
    col = mix(col, airM, fm * 0.92);
    col = mix(col, airH, fh);

    // aerial perspective drains the contrast of what sits behind it, which is
    // what separates a far ridge from the valley in front of it
    float drain = clamp(fh * 0.9 + fm * 0.5, 0.0, 1.0) * uAtmDrain;
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(lum), drain);

    // fire lights the air it burns through: a blast in the haze reads as a glow
    // hanging around it, not as a sprite pasted over a flat wall
    if (uAtmFirePower > 0.001) {
      float fd = distance(wpos, uAtmFirePos);
      float att = uAtmFirePower / (1.0 + fd * fd * 0.022);
      col += uAtmFireCol * att * clamp(fh + fm, 0.0, 1.0) * 0.55;
    }
    // a grove of glowing caps lights the air it stands in: cool, wide and slow
    if (uAtmGlowPower > 0.001) {
      float gd = distance(wpos, uAtmGlowPos);
      float gatt = uAtmGlowPower / (1.0 + gd * gd * 0.0016);
      col += uAtmGlowCol * gatt * clamp(fh + fm, 0.0, 1.0) * 0.28;
    }
    return col;
  }
`;

export const ATMOS_APPLY = /* glsl */`
  gl_FragColor.rgb = atmosphere(gl_FragColor.rgb, vAtmWorld);
`;

const _c = new THREE.Color();
const _night = new THREE.Color(0.014, 0.022, 0.050);
const _duskMist = new THREE.Color(0.92, 0.80, 0.70);
const _mistWhite = new THREE.Color(0.80, 0.85, 0.92);
const _air = new THREE.Color();

export class Atmosphere {
  constructor() {
    this.uniforms = {
      uAtmSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uAtmSunCol: { value: new THREE.Color(1, 0.7, 0.4) },
      uAtmHaze: { value: new THREE.Color(0.62, 0.70, 0.84) },
      uAtmMist: { value: new THREE.Color(0.74, 0.80, 0.88) },
      uAtmHazeDensity: { value: 0.00073 },
      uAtmHazeHeight: { value: 120.0 },
      uAtmHazeBase: { value: -8.0 },
      uAtmMistDensity: { value: 0.0026 },
      uAtmMistHeight: { value: 7.5 },
      uAtmMistBase: { value: 0.0 },
      uAtmScatter: { value: 0.42 },
      uAtmMieG: { value: 0.70 },
      uAtmNight: { value: 0.0 },
      uAtmFirePos: { value: new THREE.Vector3(0, -500, 0) },
      uAtmFireCol: { value: new THREE.Color(1.0, 0.44, 0.13) },
      uAtmFirePower: { value: 0.0 },
      uAtmGlowPos: { value: new THREE.Vector3(0, -500, 0) },
      uAtmGlowCol: { value: new THREE.Color(0.55, 1.0, 0.86) },
      uAtmGlowPower: { value: 0.0 },
      uAtmDrain: { value: 0.34 },
      uAtmEnabled: { value: 1 },
    };
    this.storm = 0;
    // tuning knobs, used by the verification harness and left at 1 in play
    this.tune = { hazeScale: 1, mistScale: 1, drainScale: 1, mistLift: 1, sat: 1, dark: 1 };
    this._haze = new THREE.Color();
    this._mist = new THREE.Color();
    this._sun = new THREE.Color();
  }

  // called once per frame with whatever the sky currently reports
  update({ timeOfDay = 0.5, sunDir, sunColor, nightMix = 0, fogColor, storm = 0, chill = 0 }) {
    const u = this.uniforms;
    if (this.frozen) return this;
    this.storm = storm;
    this.chill = chill;
    const low = Math.max(0, 1 - Math.min(1, Math.abs(sunDir.y) / 0.34));   // near the horizon
    const golden = THREE.MathUtils.smoothstep(sunDir.y, 0.34, 0.0) * THREE.MathUtils.smoothstep(sunDir.y, -0.16, -0.02);
    if (sunDir) u.uAtmSunDir.value.copy(sunDir);

    // airlight: the horizon colour the sky probe handed us. The probe reads the
    // bright band right on the horizon, and a distance misted with only that reads
    // as milk. The air instead keeps a fixed blue (never cyan) whose brightness
    // follows the hour, pulled most of the way toward that from the sky's own hue.
    this._haze.copy(fogColor || _c.setRGB(0.62, 0.70, 0.84));
    this._haze.lerp(_night, nightMix * 0.75);
    const pl = this._haze.r * 0.3 + this._haze.g * 0.59 + this._haze.b * 0.11;
    const t = Math.max(0.02, pl * 0.44) * (0.90 + 0.12 * nightMix) * this.tune.dark;
    _air.setRGB(0.60 * t, 0.82 * t, 1.20 * t);
    this._haze.multiplyScalar(0.90).lerp(_air, Math.min(0.9, 0.66 * this.tune.sat));
    this._haze.r = Math.min(0.95, this._haze.r);
    this._haze.g = Math.min(0.96, this._haze.g);
    this._haze.b = Math.min(0.97, this._haze.b);

    // the mist over the lake takes the colour of the hour: milky and warm at dusk,
    // cold and faintly blue at dawn, and it always sits above the distant air
    this._mist.copy(this._haze);
    // at night the mist is blue-black too, never a pale grey band
    this._mist.lerp(_mistWhite, 0.34 * this.tune.mistLift * (1 - 0.88 * nightMix));
    this._mist.multiplyScalar(1.0 + 0.26 * this.tune.mistLift * (1 - 0.65 * nightMix));
    this._mist.lerp(_duskMist, low * 0.30 * (1 - nightMix));

    this._sun.copy(sunColor || _c.setRGB(1, 0.7, 0.4));
    this._sun.multiplyScalar(0.62 + 0.55 * golden);

    u.uAtmHaze.value.copy(this._haze);
    u.uAtmMist.value.copy(this._mist);
    u.uAtmSunCol.value.copy(this._sun);
    u.uAtmNight.value = nightMix;
    u.uAtmScatter.value = (0.30 + 0.62 * low) * (1 - nightMix * 0.82);

    // thin, high air by day; a heavier blanket of it once the sun is low, and the
    // valley mist thickest exactly at dawn and dusk
    u.uAtmHazeDensity.value = 0.00073 * (1 - nightMix * 0.30) * (1 + storm * 3.2) * this.tune.hazeScale;
    u.uAtmMistDensity.value = 0.0026 * (0.55 + 0.85 * low * (1 - nightMix * 0.45)) * (1 + storm * 4.0) * this.tune.mistScale;
    u.uAtmDrain.value = (0.30 + 0.10 * low) * this.tune.drainScale;

    if (storm > 0.01) {
      this._dust = this._dust || new THREE.Color(0.52, 0.42, 0.28);
      u.uAtmHaze.value.lerp(this._dust, storm * 0.7);
      u.uAtmMist.value.lerp(this._dust, storm * 0.6);
    }
    // the frost ridge: colder, bluer air, a thicker veil and a mist shelf that
    // climbs off the valley floor to wrap the ridge shoulders
    if (chill > 0.001) {
      this._cold = this._cold || new THREE.Color(0.66, 0.78, 0.93);
      u.uAtmHaze.value.lerp(this._cold, 0.30 * chill);
      u.uAtmMist.value.lerp(this._cold, 0.34 * chill);
      u.uAtmHazeDensity.value *= 1 + 0.55 * chill;
      u.uAtmMistDensity.value *= 1 + 0.50 * chill;
      u.uAtmMistHeight.value = 7.5 + 34 * chill;
      u.uAtmMistBase.value = 0.0 + 40 * chill;
      u.uAtmDrain.value *= 1 + 0.18 * chill;
    } else {
      u.uAtmMistHeight.value = 7.5;
      u.uAtmMistBase.value = 0.0;
    }
    return this;
  }

  setFire(pos, power) {
    const u = this.uniforms;
    if (!pos || !(power > 0)) { u.uAtmFirePower.value = 0; return; }
    u.uAtmFirePos.value.copy(pos);
    u.uAtmFirePower.value = power * 0.10;
  }

  // the light of a glowing place carried by the same haze: the glowcap grove's
  // cool teal by default, or the World Tree's warm gold when a colour is passed
  setGlow(pos, power, color) {
    const u = this.uniforms;
    if (!pos || !(power > 0)) { u.uAtmGlowPower.value = 0; return; }
    u.uAtmGlowPos.value.set(pos.x, pos.y, pos.z);
    if (color === undefined) u.uAtmGlowCol.value.setRGB(0.55, 1.0, 0.86);
    else u.uAtmGlowCol.value.setHex(color);
    u.uAtmGlowPower.value = power * 0.55;
  }
}

// ------------------------------------------------------------------ injection
// MeshStandardMaterial / MeshPhysicalMaterial (and anything else that keeps the
// standard fog slot) gets the same call, whichever file built it
export function patchMaterial(mat, atmos) {
  if (!mat || mat.userData.atmosPatched) return mat;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev.call(mat, shader, renderer);
    Object.assign(shader.uniforms, atmos.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAtmWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + ATMOS_VERT_WORLD);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAtmWorld;\n' + ATMOS_PARS)
      .replace('#include <fog_fragment>', ATMOS_APPLY);
  };
  mat.userData.atmosPatched = true;
  mat.needsUpdate = true;
  return mat;
}

// every lit material the scene holds: trees, stone, cloth, skin, props
export function patchScene(scene, atmos) {
  let n = 0;
  scene.traverse((o) => {
    const m = o.material;
    if (!m) return;
    const list = Array.isArray(m) ? m : [m];
    for (const mat of list) {
      if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
        patchMaterial(mat, atmos);
        n++;
      }
    }
  });
  return n;
}
