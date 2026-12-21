// The blackmoss wood: how thick the stand is, the cool shade that lies under
// its canopy, and the sunlight that comes down in shafts through the gaps.
//
// One field of numbers decides all of it (forestDensity), and the trees the
// scatter plants, the canopy cover the map draws, the shade on the ground and
// the shafts of light all read the same field — so what the eye sees and what
// the fire system thinks is fuel are the same wood.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, biomeWeights } from './world.js';
import { noise2, smoothstep, clamp } from './noise.js';
import { groveOpen } from './mushroom.js';
import { greattreeOpen } from './greattree.js';
import { townOpen } from './towns-data.js';

const _bw = { meadow: 1, forest: 0, desert: 0 };

// the biome weight of the wood at a point (0..1)
export function forestWeight(x, z) {
  biomeWeights(x, z, _bw);
  return _bw.forest;
}

// 0..1: how deep inside a real stand a point is. Glades, verges and the two
// ruins keep holes in it, so the wood has rooms instead of one green mass.
export function forestDensity(x, z) {
  const w = forestWeight(x, z);
  if (w < 0.16) return 0;
  const clump = noise2(x * 0.0068 + 11.3, z * 0.0068 - 4.4) * 0.5 + 0.5;
  const open = noise2(x * 0.0125 - 3.7, z * 0.0125 + 8.2) * 0.5 + 0.5;
  const clearing = smoothstep(0.24, 0.78, open);
  let d = w * (0.62 + 0.62 * clump) * (0.30 + 0.95 * clearing);
  // the mossy shrine and the broken tower keep a clearing of their own
  d *= 0.30 + 0.70 * smoothstep(8, 30, Math.hypot(x + 160, z + 60));
  d *= 0.35 + 0.65 * smoothstep(10, 36, Math.hypot(x + 235, z + 150));
  // the glowcap grove keeps its own room: the stand thins out under the caps so
  // the giant mushrooms are not planted inside the trees
  d *= 1 - 0.84 * groveOpen(x, z);
  // and the World Tree keeps a wide clearing for its roots and sanctuary
  d *= 1 - 0.95 * greattreeOpen(x, z);
  // a town keeps its own sky: the wood thins to a verge at the charcoal
  // burners' clearing instead of closing over their roofs
  d *= 1 - 0.92 * townOpen(x, z);
  return clamp(d, 0, 1);
}

// how high the leaves hang over a point of the wood
export function canopyHeight(x, z) {
  return 10.5 + 8.5 * (noise2(x * 0.009 + 4.2, z * 0.009 - 7.1) * 0.5 + 0.5);
}

// 0..1: how open the roof is right here — the shafts come down through these
export function gapAt(x, z) {
  const n = noise2(x * 0.019 + 2.3, z * 0.019 - 5.8) * 0.5 + 0.5;
  const m = noise2(x * 0.047 - 8.1, z * 0.047 + 3.4) * 0.5 + 0.5;
  return smoothstep(0.52, 0.90, n * 0.62 + m * 0.38);
}

// --------------------------------------------------------------- the shade map
// a small world-space texture: red = canopy cover (0..1). The terrain shader
// multiplies its light by it, so the forest floor is cool and dark in one call
// instead of a decal per tree.
const SHADE_N = 192;

function buildShadeTexture() {
  const n = SHADE_N;
  const data = new Uint8Array(n * n * 4);
  const span = WORLD.size;
  for (let j = 0; j < n; j++) {
    const z = (j / (n - 1) - 0.5) * span;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) - 0.5) * span;
      const d = forestDensity(x, z);
      // the cover is a little wider than the stand: crowns lean over the edge
      const cover = clamp(Math.pow(d, 0.85) * 1.22, 0, 1);
      const k = (j * n + i) * 4;
      data[k] = Math.round(cover * 255);
      data[k + 1] = Math.round(gapAt(x, z) * 255);
      data[k + 2] = 0; data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------- the light
const SHAFT_VERT = /* glsl */`
  attribute float aAlpha;
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;
  varying vec3 vN;
  varying vec3 vW;
  varying float vAlpha;
  void main(){
    vUv = uv;
    vSeed = aSeed;
    vec4 wp = vec4(position, 1.0);
    vec3 nrm = normal;
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      nrm = mat3(instanceMatrix) * nrm;
    #endif
    wp = modelMatrix * wp;
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * nrm);
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
// aAlpha is declared in the vertex shader only; the fragment reads it as a varying
const SHAFT_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  varying vec3 vN;
  varying vec3 vW;
  varying float vAlpha;
  void main(){
    vec3 toEye = normalize(cameraPosition - vW);
    float facing = abs(dot(normalize(vN), toEye));
    // the cone is a volume, not a surface: it stays soft at its silhouette and
    // is strongest through the middle, so no hard edge ever shows
    float core = 0.30 + 0.70 * pow(facing, 2.0);
    // fade at the roof and at the ground so no hard cap shows
    float ends = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    // dust in the air: two slow bands crossing the beam
    float w1 = 0.70 + 0.30 * sin(vUv.x * 13.0 + uTime * 0.45 + vSeed * 6.28);
    float w2 = 0.78 + 0.22 * sin(vUv.x * 5.0 - uTime * 0.27 + vSeed * 12.0);
    float a = core * ends * w1 * w2 * vAlpha * uStrength * 1.35;
    if (a < 0.002) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const MOTE_VERT = /* glsl */`
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;
  uniform float uPixel;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixel * 260.0 / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    vAlpha = aAlpha;
  }
`;
const MOTE_FRAG = /* glsl */`
  uniform sampler2D uMap;
  varying float vAlpha;
  void main(){
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = t.a * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(t.rgb * a, a);
  }
`;

function softSprite(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx, ny);
      const n = 0.55 + 0.45 * Math.sin(x * 0.7 + y * 1.3);
      const a = Math.max(0, 1 - r * 1.05) ** 2 * n;
      img.data[i] = 255; img.data[i + 1] = 250; img.data[i + 2] = 232;
      img.data[i + 3] = Math.min(255, a * 235);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TIER_CFG = {
  ultra: { shafts: 12, motes: 0, shaftDist: 44, moteDist: 16 },
  low: { shafts: 44, motes: 0, shaftDist: 70, moteDist: 26 },
  medium: { shafts: 130, motes: 90, shaftDist: 100, moteDist: 38 },
  high: { shafts: 240, motes: 240, shaftDist: 138, moteDist: 48 },
};

export class ForestCanopy {
  constructor(scene, field, tier = 'medium', opts = {}) {
    this.scene = scene;
    this.field = field;
    this.cfg = TIER_CFG[tier] || TIER_CFG.medium;
    this.shadeTex = buildShadeTexture();
    this.uniforms = {
      uCanopyMap: { value: this.shadeTex },
      uCanopySpan: { value: WORLD.size },
      uCanopyStrength: { value: 1.0 },
      uCanopyCool: { value: 1.0 },
    };
    this.state = { shafts: 0, motes: 0, strength: 0, lit: 0, sunY: 0, here: 0 };

    // ---- shafts: one instanced cone, all beams in a single draw call
    const geo = new THREE.CylinderGeometry(0.5, 1.0, 1.0, 14, 1, true);
    this.shaftCount = this.cfg.shafts;
    const alphas = new Float32Array(this.shaftCount);
    const seeds = new Float32Array(this.shaftCount);
    geo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alphas, 1));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color(1.0, 0.86, 0.62) },
        uStrength: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    });
    this.shafts = new THREE.InstancedMesh(geo, this.mat, this.shaftCount);
    this.shafts.frustumCulled = false;
    this.shafts.renderOrder = 4;
    this.shafts.castShadow = false; this.shafts.receiveShadow = false;
    scene.add(this.shafts);
    this.poses = [];

    // where the light lands: a warm patch of sun on the forest floor under each
    // open gap, which is what the eye reads as light coming through the leaves
    const poolGeo = new THREE.CircleGeometry(1, 18);
    poolGeo.rotateX(-Math.PI / 2);
    const pa = new Float32Array(this.shaftCount);
    poolGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(pa, 1));
    this.poolMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */`
        attribute float aAlpha;
        varying vec2 vUv; varying float vA;
        void main(){
          vUv = uv; vA = aAlpha;
          vec4 wp = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uStrength;
        varying vec2 vUv; varying float vA;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.12, r) * vA * uStrength * 0.55;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor * a, a);
        }`,
      uniforms: { uColor: { value: new THREE.Color(1.0, 0.82, 0.55) }, uStrength: { value: 0 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
    });
    this.pools = new THREE.InstancedMesh(poolGeo, this.poolMat, this.shaftCount);
    this.pools.frustumCulled = false;
    this.pools.renderOrder = 3;
    this.pools.castShadow = false; this.pools.receiveShadow = false;
    scene.add(this.pools);

    // ---- dust drifting in the beams
    this.moteCount = this.cfg.motes;
    if (this.moteCount > 0) {
      const p = new Float32Array(this.moteCount * 3);
      const sz = new Float32Array(this.moteCount);
      const al = new Float32Array(this.moteCount);
      for (let i = 0; i < this.moteCount; i++) {
        p[i * 3] = (Math.random() - 0.5) * 90;
        p[i * 3 + 1] = Math.random() * 16 + 2;
        p[i * 3 + 2] = (Math.random() - 0.5) * 90;
        sz[i] = 0.10 + Math.random() * 0.16;
        al[i] = 0.25 + Math.random() * 0.5;
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      mg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      mg.setAttribute('aAlpha', new THREE.BufferAttribute(al, 1));
      mg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
      this.moteUniforms = { uMap: { value: softSprite(64) }, uPixel: { value: 1 } };
      this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({
        vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, uniforms: this.moteUniforms,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      this.motes.frustumCulled = false;
      scene.add(this.motes);
      this.moteBase = p.slice();
    } else {
      this.motes = null;
    }

    // where the beams must stand: the open cells of the wood, in a fixed order
    this.slots = [];
    this._buildSlots();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._pos = new THREE.Vector3();
    this._scl = new THREE.Vector3();
    this._dir = new THREE.Vector3(0, -1, 0);
  }

  _buildSlots() {
    let seed = 20261216;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    // every gap in the roof that could carry a beam; the nearest of these to the
    // eye are the ones that get drawn, so the light travels with the mage
    const cells = [];
    for (let x = -980; x <= 220; x += 5) {
      for (let z = -900; z <= 220; z += 5) {
        const d = forestDensity(x, z);
        if (d < 0.24) continue;
        const gap = gapAt(x, z);
        if (gap < 0.26) continue;
        const w = d * gap;
        if (w < 0.10) continue;
        cells.push({
          x: x + (rnd() - 0.5) * 4.4,
          z: z + (rnd() - 0.5) * 4.4,
          w,
          seed: rnd(),
          rad: 0.9 + rnd() * 1.9,
          len: 0.8 + rnd() * 0.5,
        });
      }
    }
    this.candidates = cells;
    this.active = [];
    this.pickT = 0;
    this.state.shafts = Math.min(cells.length, this.shaftCount);
  }

  // take the beams nearest the eye: a burning arc of light wherever he stands
  _pickNear(cx, cz, maxD, fx = 0, fz = 0) {
    const lim = maxD * maxD;
    const best = [];
    let inFront = 0;
    for (const c of this.candidates) {
      const dx = c.x - cx, dz = c.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > lim) continue;
      const dist = Math.sqrt(d2) || 0.001;
      const align = (dx * fx + dz * fz) / dist;
      // beams behind the eye are no use; the front half of the view comes first
      if (align < 0.30) continue;
      inFront++;
      const key = d2 / (0.45 + c.w);
      if (best.length < this.shaftCount) {
        best.push({ c, d2, key });
        if (best.length === this.shaftCount) best.sort((a, b) => a.key - b.key);
      } else if (key < best[best.length - 1].key) {
        best[best.length - 1] = { c, d2, key };
        best.sort((a, b) => a.key - b.key);
      }
    }
    // a clearing ahead must still have light on its floor: allow the shoulders
    if (inFront < 4) {
      for (const c of this.candidates) {
        const dx = c.x - cx, dz = c.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > lim) continue;
        const dist = Math.sqrt(d2) || 0.001;
        const align = (dx * fx + dz * fz) / dist;
        if (align < -0.25 || align >= 0.30) continue;
        const key = d2 / (0.45 + c.w);
        if (best.length < this.shaftCount) best.push({ c, d2, key });
        else if (key < best[best.length - 1].key) best[best.length - 1] = { c, d2, key };
      }
      best.sort((a, b) => a.key - b.key);
    }
    best.sort((a, b) => a.key - b.key);
    this.active = best.map((b) => b.c);
  }

  setTier(tier) {
    // a new tier changes how many beams and motes the picture can afford
    this.cfg = TIER_CFG[tier] || TIER_CFG.medium;
    const n = Math.min(this.shaftCount, this.cfg.shafts);
    this.shafts.count = n;
    this.state.shafts = Math.min(this.candidates ? this.candidates.length : n, n);
    if (this.motes) this.motes.visible = this.cfg.motes > 0;
    this.mat.uniforms.uStrength.value = 0;
  }

  patch(material) {
    if (!material || this._patched === material) return material;
    const prev = material.onBeforeCompile;
    const uniforms = this.uniforms;
    material.onBeforeCompile = (shader, renderer) => {
      if (prev) prev(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCanopyWorld;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vec4 cvW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            cvW = instanceMatrix * cvW;
          #endif
          vCanopyWorld = (modelMatrix * cvW).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vCanopyWorld;
          uniform sampler2D uCanopyMap;
          uniform float uCanopySpan;
          uniform float uCanopyStrength;
          uniform float uCanopyCool;
          float canopyCover(vec3 wp) {
            vec2 uv = wp.xz / uCanopySpan + 0.5;
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
            return texture2D(uCanopyMap, uv).r * uCanopyStrength;
          }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float cCan = canopyCover(vCanopyWorld);
          reflectedLight.directDiffuse *= mix(1.0, 0.78, cCan);
          reflectedLight.directSpecular *= mix(1.0, 0.55, cCan);
          reflectedLight.indirectDiffuse *= mix(1.0, 0.84, cCan);
          reflectedLight.indirectSpecular *= mix(1.0, 0.70, cCan);`)
        .replace('#include <tonemapping_fragment>', `
          {
            float cCan2 = canopyCover(vCanopyWorld);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.90, 0.96, 1.05), cCan2 * 0.26 * uCanopyCool);
          }
          #include <tonemapping_fragment>`);
    };
    material.customProgramCacheKey = () => 'canopy';
    material.needsUpdate = true;
    this._patched = material;
    return material;
  }

  setPixelRatio(r) { if (this.moteUniforms) this.moteUniforms.uPixel.value = r; }

  // per frame: the beams bend to the sun, only the near ones are drawn, and the
  // whole system fades away outside the wood
  update(dt, ctx) {
    const { camera, playerPos, sunDir, sunColor, night = 0, tier } = ctx || {};
    if (!camera || !sunDir) return;
    this.mat.uniforms.uTime.value += dt;
    const sunY = sunDir.y;
    // golden hour slant is what makes a shaft read; the noon sun is short, and
    // at night only a faint moonlit haze is left
    const golden = smoothstep(0.62, 0.10, sunY) * smoothstep(-0.06, 0.05, sunY);
    const day = smoothstep(-0.03, 0.16, sunY);
    const shape = day * (0.30 + 0.85 * golden);
    const here = playerPos ? forestDensity(playerPos.x, playerPos.z) : 0;
    const inWood = smoothstep(0.08, 0.5, here);
    const col = this.mat.uniforms.uColor.value;
    const sc = sunColor || null;
    if (sc) {
      // warm daylight, never a saturated beam: sun colour pulled toward white
      col.setRGB(
        clamp(sc.r * 0.55 + 0.42, 0, 1.6),
        clamp(sc.g * 0.55 + 0.40, 0, 1.6),
        clamp(sc.b * 0.50 + 0.30, 0, 1.6)
      );
      if (night > 0.4) col.lerp(new THREE.Color(0.55, 0.66, 1.0), Math.min(1, (night - 0.4) * 1.6));
    }
    const strength = shape * inWood * (1 - night * 0.85) + night * inWood * 0.05;
    this.mat.uniforms.uStrength.value = strength;
    this.state.strength = +strength.toFixed(3);
    this.state.here = +here.toFixed(3);
    this.state.sunY = +sunY.toFixed(3);

    if (strength < 0.004) {
      this.shafts.visible = false;
      if (this.pools) this.pools.visible = false;
      if (this.motes) this.motes.visible = false;
      this.state.lit = 0;
      return;
    }
    this.shafts.visible = true;
    if (this.pools) this.pools.visible = true;

    // a shaft is drawn as the eye remembers it: a column of light leaning a
    // little toward the sun, from the floor of the gap up through the leaves.
    // (A literally sun-aligned ray lies almost flat at golden hour and reads as
    // a glowing tube through the trunks instead of a shaft of light.)
    const ax = -sunDir.x, az = -sunDir.z;
    const al = Math.hypot(ax, az) || 1;
    const lean = 0.40 + 0.25 * (1 - golden);
    this._dir.set((ax / al) * lean, 1, (az / al) * lean).normalize();
    this._q.setFromUnitVectors(this._up, this._dir);
    const cx = camera.position.x, cz = camera.position.z;
    const maxD = (TIER_CFG[tier] || this.cfg).shaftDist;
    const alphaAttr = this.shafts.geometry.getAttribute('aAlpha');
    const seedAttr = this.shafts.geometry.getAttribute('aSeed');
    const poolAlpha = this.pools ? this.pools.geometry.getAttribute('aAlpha') : null;
    const ident = this._ident || (this._ident = new THREE.Quaternion());
    let lit = 0;
    const count = this.shafts.count;
    // the beams are chosen from the gaps around the eye, so the wood always has
    // light in it wherever the mage walks
    this.pickT -= dt;
    if (this.pickT <= 0) {
      this.pickT = 0.35;
      const fwd = this._fwd || (this._fwd = new THREE.Vector3());
      camera.getWorldDirection(fwd);
      const fl = Math.hypot(fwd.x, fwd.z) || 1;
      this._pickNear(cx, cz, maxD, fwd.x / fl, fwd.z / fl);
    }
    const n = Math.min(count, this.active.length);
    for (let i = 0; i < count; i++) {
      if (i >= n) {
        this._scl.set(0, 0, 0);
        this._pos.set(cx, -900, cz);
        this._m.compose(this._pos, this._q, this._scl);
        this.shafts.setMatrixAt(i, this._m);
        alphaAttr.setX(i, 0);
        continue;
      }
      const s = this.active[i];
      const dxp = s.x - cx, dzp = s.z - cz;
      const d2 = dxp * dxp + dzp * dzp;
      if (d2 > maxD * maxD) {
        this._scl.set(0, 0, 0);
        this._pos.set(s.x, -900, s.z);
        this._m.compose(this._pos, this._q, this._scl);
        this.shafts.setMatrixAt(i, this._m);
        alphaAttr.setX(i, 0);
        seedAttr.setX(i, s.seed);
        continue;
      }
      const groundY = this.field ? this.field.sample(s.x, s.z) : 0;
      const roof = canopyHeight(s.x, s.z);
      // from the floor of the gap up to a little past the leaves
      const len = (roof * 1.28 / Math.max(0.55, this._dir.y)) * s.len;
      const rad = s.rad * (1.6 + 1.1 * golden);
      this._pos.set(
        s.x + this._dir.x * len * 0.5,
        groundY + this._dir.y * len * 0.5,
        s.z + this._dir.z * len * 0.5
      );
      this._scl.set(rad, len, rad);
      this._m.compose(this._pos, this._q, this._scl);
      this.shafts.setMatrixAt(i, this._m);
      // the sun patch under the same gap, laid flat on the floor
      if (this.pools) {
        this._pos.set(s.x, groundY + 0.07, s.z);
        this._scl.set(rad * 2.6, 1, rad * 2.6);
        this._m.compose(this._pos, ident, this._scl);
        this.pools.setMatrixAt(i, this._m);
      }
      const dist = Math.sqrt(d2);
      const near = smoothstep(1.4, 7.0, dist) * (1 - smoothstep(maxD * 0.72, maxD, dist));
      const a = near * s.w * (0.55 + 0.45 * Math.sin(this.mat.uniforms.uTime.value * 0.7 + s.seed * 9.0));
      alphaAttr.setX(i, Math.max(0, a));
      if (poolAlpha) poolAlpha.setX(i, Math.max(0, a * (0.5 + 0.8 * golden)));
      seedAttr.setX(i, s.seed);
      if (a > 0.02) lit++;
    }
    this.shafts.instanceMatrix.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;
    if (this.pools) {
      this.pools.instanceMatrix.needsUpdate = true;
      if (poolAlpha) poolAlpha.needsUpdate = true;
      this.poolMat.uniforms.uStrength.value = strength;
      this.pools.count = n;
    }
    this.state.lit = lit;
    this.state.shafts = n;

    // dust in the beams: a small drifting cloud that always surrounds the mage
    if (this.motes) {
      this.motes.visible = lit > 0 && this.cfg.motes > 0;
      if (this.motes.visible) {
        const p = this.motes.geometry.getAttribute('position');
        const arr = p.array;
        const t = this.mat.uniforms.uTime.value;
        const px = playerPos ? playerPos.x : cx, pz = playerPos ? playerPos.z : cz;
        const half = this.cfg.moteDist;
        const base = this.moteBase;
        for (let i = 0; i < this.moteCount; i++) {
          const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
          let x = bx + Math.sin(t * 0.13 + i) * 1.6 + t * 0.22;
          let z = bz + Math.cos(t * 0.11 + i * 1.7) * 1.6;
          let y = by + Math.sin(t * 0.17 + i * 0.7) * 0.8 + t * 0.06;
          // wrap the cloud around the mage
          x = ((x + half) % (half * 2)) - half;
          z = ((z + half) % (half * 2)) - half;
          y = ((y) % 15);
          arr[i * 3] = px + x;
          arr[i * 3 + 1] = (playerPos ? playerPos.y : 0) + 1.4 + y;
          arr[i * 3 + 2] = pz + z;
        }
        p.needsUpdate = true;
        this.moteUniforms.uPixel.value = this.moteUniforms.uPixel.value || 1;
      }
    }
    this.state.motes = this.motes && this.motes.visible ? this.moteCount : 0;
  }

  snapshot() {
    return {
      shafts: this.state.shafts, lit: this.state.lit, motes: this.state.motes || 0,
      strength: this.state.strength, here: this.state.here, sunY: this.state.sunY,
      cover: 0,
    };
  }
}
