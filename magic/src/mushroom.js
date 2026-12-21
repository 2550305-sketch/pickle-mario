// The glowcap forest: the giant luminous mushroom stand on the north-west
// shoulder of the blackmoss wood, and the spore-lit air around it.
//
// One field of numbers (groveWeight) decides all of it: where the giant caps
// stand, where the wood thins to make the grove's room, where the spore air
// hangs, where the updrafts rise and where the music changes. The caps are
// instanced by colour family, the air is one point cloud, and the ground under
// them is lit by a small pool of real point lights that follow the mage — so
// the caps actually light the terrain, the stones and the cloak at night
// instead of merely glowing themselves.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, smoothstep, clamp, mulberry32 } from './noise.js';
import { greattreeClear } from './greattree.js';
import { applyPbr } from './pbrtex.js';

// ------------------------------------------------------------------ the field
export const GROVE = { x: -522, z: -520, r: 122 };

// small stands beyond the main grove so the caps do not stop at one circle
const SATELLITES = [
  { x: -600, z: -468, r: 40 },
  { x: -598, z: -578, r: 34 },
];

// 0..1: how much a point belongs to the glowcap grove
export function groveWeight(x, z) {
  const warp = 1 + 0.24 * noise2(x * 0.0061 + 7.3, z * 0.0061 - 2.6);
  const d = Math.hypot(x - GROVE.x, z - GROVE.z) * warp;
  let w = smoothstep(GROVE.r, GROVE.r * 0.40, d);
  for (const s of SATELLITES) {
    const dd = Math.hypot(x - s.x, z - s.z) * (1 + 0.2 * noise2(x * 0.011 + 1.7, z * 0.011 - 5.2));
    w = Math.max(w, smoothstep(s.r, s.r * 0.34, dd) * 0.82);
  }
  // a ragged fringe: the caps thin out into the wood instead of stopping at a line
  const edge = 0.78 + 0.42 * (noise2(x * 0.019 - 3.1, z * 0.019 + 6.4) * 0.5 + 0.5);
  // the World Tree takes back the ground under its skirt: no caps inside its clearing
  return clamp(w * edge * (1 - 0.97 * greattreeClear(x, z)), 0, 1);
}

// 0..1: how open the roof over a point should be (the wood gives the grove room)
export function groveOpen(x, z) {
  const d = Math.hypot(x - GROVE.x, z - GROVE.z);
  return smoothstep(GROVE.r * 1.28, GROVE.r * 0.46, d);
}

// the pool of spores at the heart of the grove: flat, dark, and full of light
export const SPORE_POOL = { x: -510, z: -506, r: 5.4 };

// where the elder cap stands, and the cap the mage can stand on
export const ELDER = { x: -538, z: -534, h: 33, capR: 14.5 };

const CAP_FAMILIES = [
  { cap: 0x1d8f7c, emissive: 0x16c79b, halo: 0x7bffe0 },   // teal
  { cap: 0x6c46b8, emissive: 0x7b3fe0, halo: 0xc8a8ff },   // violet
  { cap: 0x2f9e68, emissive: 0x2fd38a, halo: 0xb6ffdc },   // aether mint
];

const STEM_TINT = 0xd8d2c4;

// --------------------------------------------------------------- the shapes
function noiseRim(geo, amp = 0.05, freq = 2.6, seed = 1.7) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const n = 1 + amp * (noise2(Math.cos(a) * freq + seed, Math.sin(a) * freq - seed)
      + 0.5 * noise2(y * 3.1 + seed, a * 1.7));
    p.setXYZ(i, x * n, y * (1 + amp * 0.5 * noise2(a * 2.2 + seed, y * 2.0)), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

// the dome: a cap that swells from the crown and curls under at the rim
function capGeometry() {
  const prof = [
    [0.000, 0.860], [0.060, 0.856], [0.135, 0.842], [0.230, 0.812],
    [0.330, 0.766], [0.430, 0.704], [0.525, 0.626], [0.615, 0.534],
    [0.700, 0.432], [0.775, 0.326], [0.845, 0.222], [0.905, 0.130],
    [0.955, 0.062], [0.990, 0.018], [1.000, -0.014], [0.982, -0.048], [0.944, -0.060],
  ];
  const pts = prof.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const g = new THREE.LatheGeometry(pts, 30);
  noiseRim(g, 0.045, 2.2, 3.4);
  // a cap is deeper at the rim and paler at the crown, so the light has a shape
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.min(1, Math.hypot(x, z));
    const up = smoothstep(0.0, 0.75, y + 0.1);
    const v = 0.40 + 0.46 * up - 0.16 * r;
    col[i * 3] = v; col[i * 3 + 1] = v * 1.02; col[i * 3 + 2] = v * 1.04;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// the stem: a foot that spreads on the ground, a waist, and a shoulder under the cap
function stemGeometry() {
  const prof = [
    [0.62, 0.00], [0.50, 0.035], [0.40, 0.12], [0.345, 0.28],
    [0.315, 0.46], [0.305, 0.64], [0.330, 0.80], [0.395, 0.92],
    [0.470, 0.985], [0.470, 1.0], [0.001, 1.0],
  ];
  const pts = prof.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const g = new THREE.LatheGeometry(pts, 22);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const n = 1 + 0.055 * noise2(Math.cos(a) * 2.1 + 4.2, y * 3.6 - 1.1);
    p.setXYZ(i, x * n, y, z * n);
  }
  g.computeVertexNormals();
  // pale flesh, warmer toward the foot, with faint rings up the stem
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(STEM_TINT);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const ring = 0.90 + 0.10 * Math.sin(y * 34.0);
    const foot = 1 - 0.16 * smoothstep(0.22, 0.0, y);
    col[i * 3] = base.r * ring * foot;
    col[i * 3 + 1] = base.g * ring * foot * 0.99;
    col[i * 3 + 2] = base.b * ring * foot * 0.98;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// a small mushroom: one merged silhouette (stem + cap) for the clusters on the floor
function clusterGeometry() {
  const parts = [];
  const stem = new THREE.LatheGeometry([
    new THREE.Vector2(0.30, 0.0), new THREE.Vector2(0.20, 0.10),
    new THREE.Vector2(0.17, 0.34), new THREE.Vector2(0.20, 0.48), new THREE.Vector2(0.001, 0.48),
  ].map((v) => v), 12);
  parts.push(stem);
  const cap = new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.80), new THREE.Vector2(0.22, 0.775), new THREE.Vector2(0.42, 0.720),
    new THREE.Vector2(0.58, 0.630), new THREE.Vector2(0.68, 0.520), new THREE.Vector2(0.72, 0.440),
    new THREE.Vector2(0.70, 0.400), new THREE.Vector2(0.62, 0.392),
  ], 14);
  parts.push(cap);
  // merge by hand: both are non-indexed lathes with the same attribute layout
  let n = 0;
  for (const g of parts) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    const p = g.getAttribute('position'), nr = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos[(o + i) * 3] = p.getX(i); pos[(o + i) * 3 + 1] = p.getY(i); pos[(o + i) * 3 + 2] = p.getZ(i);
      nor[(o + i) * 3] = nr.getX(i); nor[(o + i) * 3 + 1] = nr.getY(i); nor[(o + i) * 3 + 2] = nr.getZ(i);
    }
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (let i = 0; i < n; i++) {
    const y = pos[i * 3 + 1];
    const v = y > 0.50 ? 0.92 : 0.62;
    col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v;
  }
  return out;
}

// a soft round halo, drawn as a billboard per cap
function glowTexture(size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const a = Math.max(0, 1 - r) ** 2.6;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const HALO_VERT = /* glsl */`
  attribute float aAlpha;
  varying vec2 vUv;
  varying float vA;
  void main(){
    vUv = uv;
    vA = aAlpha;
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float s = length((instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    center.xy += position.xy * s;
    gl_Position = projectionMatrix * center;
  }
`;
const HALO_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uPower;
  varying vec2 vUv;
  varying float vA;
  void main(){
    float r = length(vUv - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - r), 2.4) * vA * uPower;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const SPORE_VERT = /* glsl */`
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vA;
  uniform float uPixel;
  uniform float uFade;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixel * 300.0 / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    vColor = aColor;
    vA = uFade;
  }
`;
const SPORE_FRAG = /* glsl */`
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vA;
  void main(){
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = t.a * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor * a * 1.25, a);
  }
`;

function softDot(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const a = Math.max(0, 1 - r) ** 1.8;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TIER = {
  ultra: { giants: 5, mid: 10, cluster: 50, spores: 40, lights: 1, halos: 4, updrafts: 2 },
  low: { giants: 12, mid: 30, cluster: 170, spores: 180, lights: 2, halos: 12, updrafts: 2 },
  medium: { giants: 20, mid: 48, cluster: 320, spores: 420, lights: 3, halos: 18, updrafts: 3 },
  high: { giants: 26, mid: 68, cluster: 480, spores: 760, lights: 4, halos: 24, updrafts: 3 },
};

export class MushroomGrove {
  constructor(scene, field, tier = 'medium') {
    this.scene = scene;
    this.field = field;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];
    this.rng = mulberry32(20261217);
    this.state = {
      giants: 0, mid: 0, cluster: 0, spores: 0, lights: 0, strength: 0, here: 0, updraft: 0,
    };
    this.sporeUniforms = {
      uMap: { value: softDot(64) },
      uPixel: { value: 1 },
      uFade: { value: 1 },
      uPlayer: { value: new THREE.Vector3() },
      uPush: { value: 0 },
    };
    this.waves = [];
    this.root = new THREE.Group();
    this.root.name = 'glowcapGrove';
    scene.add(this.root);

    // matrix scratch, needed from the first instance on
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();

    this._place();
    this._build();
    this._buildSpores();
    this._buildPool();
    this._buildLights();
    this.setTier(this.tierName);
  }

  // ------------------------------------------------------------ where they stand
  _place() {
    const field = this.field;
    const rng = this.rng;
    const cand = [];
    const step = 8.5;
    for (let x = GROVE.x - 165; x <= GROVE.x + 165; x += step) {
      for (let z = GROVE.z - 165; z <= GROVE.z + 165; z += step) {
        const jx = x + (rng() - 0.5) * step * 0.9;
        const jz = z + (rng() - 0.5) * step * 0.9;
        const w = groveWeight(jx, jz);
        if (w < 0.16) continue;
        const h = field.sample(jx, jz);
        if (h < WORLD.waterLevel + 1.0) continue;
        const slope = field.slope(jx, jz);
        if (slope > 0.52) continue;
        const d = Math.hypot(jx - GROVE.x, jz - GROVE.z);
        if (d < 9) continue;                          // the heart is the pool's
        if (Math.hypot(jx - SPORE_POOL.x, jz - SPORE_POOL.z) < SPORE_POOL.r + 4.5) continue;
        if (Math.hypot(jx - ELDER.x, jz - ELDER.z) < ELDER.capR * 0.9) continue;
        cand.push({ x: jx, z: jz, h, w, slope, d });
      }
    }
    // deterministic shuffle so the tier budget spreads over the whole grove
    for (let i = cand.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = cand[i]; cand[i] = cand[j]; cand[j] = t;
    }

    const giants = [];
    const mids = [];
    const clusters = [];
    const taken = [];
    const far = (x, z, r) => taken.some((t) => Math.hypot(t.x - x, t.z - z) < r);

    // the stands: five knots of tall caps with open floor between them, so the
    // grove reads as colonies under one roof rather than a field of umbrellas
    const knots = [];
    for (let i = 0; i < 1400 && knots.length < 7; i++) {
      const a = rng() * Math.PI * 2;
      const r = 34 + rng() * 74;
      const kx = GROVE.x + Math.cos(a) * r, kz = GROVE.z + Math.sin(a) * r;
      if (groveWeight(kx, kz) < 0.5) continue;
      if (this.field.slope(kx, kz) > 0.40) continue;
      if (knots.some((k) => Math.hypot(k.x - kx, k.z - kz) < 40)) continue;
      if (Math.hypot(kx - ELDER.x, kz - ELDER.z) < 30) continue;
      knots.push({ x: kx, z: kz });
    }
    const knotNear = (x, z) => knots.some((k) => Math.hypot(k.x - x, k.z - z) < 21);

    // the elder: one colossal cap over the heart of the grove
    const elder = {
      x: ELDER.x, z: ELDER.z, h: this.field.sample(ELDER.x, ELDER.z),
      H: ELDER.h, capR: ELDER.capR, fam: 0, tilt: 0.03, rot: 0.6, elder: true,
    };
    giants.push(elder);
    taken.push({ x: ELDER.x, z: ELDER.z, r: ELDER.capR * 1.05 });

    for (const c of cand) {
      if (giants.length < 27 && c.w > 0.36 && c.d > 16 && knotNear(c.x, c.z) && !far(c.x, c.z, 14)) {
        // the tall ones stand in the middle of the stand, smaller ones toward the rim
        const near = 1 - smoothstep(GROVE.r * 0.35, GROVE.r * 1.0, c.d);
        const H = (12 + 15 * rng()) * (0.72 + 0.42 * near) * (0.85 + 0.3 * c.w);
        const capR = H * (0.36 + 0.16 * rng());
        giants.push({
          x: c.x, z: c.z, h: c.h, H, capR, fam: Math.floor(rng() * 3),
          tilt: (rng() - 0.5) * 0.13, rot: rng() * Math.PI * 2,
        });
        taken.push({ x: c.x, z: c.z, r: Math.max(7, capR * 0.8) });
        continue;
      }
      if (mids.length < 72 && c.w > 0.22 && !far(c.x, c.z, 8.5)) {
        const H = 2.6 + rng() * 5.2;
        mids.push({
          x: c.x, z: c.z, h: c.h, H, capR: H * (0.40 + 0.2 * rng()),
          fam: Math.floor(rng() * 3), tilt: (rng() - 0.5) * 0.2, rot: rng() * Math.PI * 2,
        });
        taken.push({ x: c.x, z: c.z, r: 5.0 });
        continue;
      }
      if (clusters.length < 520 && !far(c.x, c.z, 2.4)) {
        const s = 0.5 + rng() * 1.5 * (0.6 + 0.6 * c.w);
        clusters.push({
          x: c.x + (rng() - 0.5) * 4, z: c.z + (rng() - 0.5) * 4,
          h: field.sample(c.x, c.z), s, rot: rng() * Math.PI * 2,
          fam: Math.floor(rng() * 3), tilt: (rng() - 0.5) * 0.3,
        });
        taken.push({ x: c.x, z: c.z, r: 2.0 });
      }
    }
    // biggest first: a lower tier keeps the stands that carry the silhouette,
    // and the elder always stands at the head of the list
    giants.sort((a, b) => b.capR - a.capR);
    const others = giants.filter((g) => !g.elder);
    giants.length = 0;
    giants.push(elder, ...others);
    mids.sort((a, b) => b.capR - a.capR);
    clusters.sort((a, b) => b.s - a.s);
    this.giants = giants;
    this.mids = mids;
    this.clusters = clusters;
    this.elder = elder;

    // the cap the mage can stand on: the first giant tall enough, away from the elder
    const standing = others.find((g) => g.capR > 6.5 && g.H > 14
      && Math.hypot(g.x - GROVE.x, g.z - GROVE.z) < 82
      && Math.hypot(g.x - ELDER.x, g.z - ELDER.z) > 34);
    this.standingCap = standing || others[0] || null;
    if (this.standingCap) {
      this.standingCap.updraft = true;
      this.standingCap.platform = true;
    }

    // the updrafts: the pool at the heart, the elder's crown, and one giant cap
    this.updraftSites = [
      {
        id: 'pool', x: SPORE_POOL.x, z: SPORE_POOL.z,
        baseY: field.sample(SPORE_POOL.x, SPORE_POOL.z) + 0.4,
        radius: SPORE_POOL.r + 7.4, height: 78, lift: 16.5, colour: 0x7bffd8,
      },
    ];
    const elderTop = this.elder.h + this.elder.H * 0.99 + this.elder.capR * 0.86;
    this.updraftSites.push({
      id: 'elder', x: this.elder.x, z: this.elder.z, baseY: elderTop,
      radius: this.elder.capR * 0.80, height: 62, lift: 14.5, colour: 0xb8a0ff,
    });
    if (this.standingCap && this.standingCap !== this.elder) {
      const top = this.standingCap.h + this.standingCap.H * 0.99 + this.standingCap.capR * 0.86;
      this.updraftSites.push({
        id: 'cap', x: this.standingCap.x, z: this.standingCap.z, baseY: top,
        radius: this.standingCap.capR * 0.78, height: 52, lift: 13.0, colour: 0x9bffd0,
      });
    }

    // the discs the mage may land on: the two caps that carry an updraft
    this.platforms = [];
    for (const g of giants) {
      if (!g.platform) continue;
      this.platforms.push({
        x: g.x, z: g.z, r: g.capR * 0.86,
        y: g.h + g.H * 0.99 + g.capR * 0.84,
        // the dome falls away toward its rim, so the walkable top is a shallow dish
        dome: g.capR * 0.36,
      });
    }
    this.platforms.push({
      x: elder.x, z: elder.z, r: elder.capR * 0.84,
      y: elder.h + elder.H * 0.99 + elder.capR * 0.84, dome: elder.capR * 0.36,
    });
  }

  // ------------------------------------------------------------------ the props
  _build() {
    const fams = CAP_FAMILIES;
    const stemGeo = stemGeometry();
    const capGeo = capGeometry();

    const stemMat = applyPbr(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.92, metalness: 0.0, flatShading: false,
    }), 'bark', { normal: 1.1 });
    this.stemMat = stemMat;

    // one instanced stem across all giants
    this.stems = new THREE.InstancedMesh(stemGeo, stemMat, this.giants.length);
    this.stems.castShadow = true;
    this.stems.receiveShadow = true;

    this.capMeshes = fams.map((f) => {
      const mat = applyPbr(new THREE.MeshStandardMaterial({
        color: new THREE.Color(f.cap), vertexColors: true,
        roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide,
        emissive: new THREE.Color(f.emissive), emissiveIntensity: 0.75,
      }), 'leaf', { normal: 0.9 });
      const mesh = new THREE.InstancedMesh(capGeo, mat, this.giants.length + 1);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      return mesh;
    });

    // the bright rim of each cap: a thin luminous ring around the rim
    const rimGeo = new THREE.TorusGeometry(0.955, 0.028, 6, 34);
    rimGeo.rotateX(Math.PI / 2);
    this.rimMeshes = fams.map((f) => {
      const mat = new THREE.MeshBasicMaterial({
        color: f.halo, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      });
      const mesh = new THREE.InstancedMesh(rimGeo, mat, this.giants.length);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.rimMat = this.rimMeshes.map((m) => m.material);

    // the halo over each cap: what the bloom would do, drawn as a billboard
    const haloGeo = new THREE.PlaneGeometry(1, 1);
    const ha = new Float32Array(this.giants.length);
    this.haloAttr = new THREE.InstancedBufferAttribute(ha, 1);
    haloGeo.setAttribute('aAlpha', this.haloAttr);
    this.haloMat = new THREE.ShaderMaterial({
      vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
      uniforms: { uColor: { value: new THREE.Color(0x9be8d8) }, uPower: { value: 0 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      toneMapped: false,
    });
    this.halos = new THREE.InstancedMesh(haloGeo, this.haloMat, this.giants.length);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 4;
    this.haloAlpha = ha;

    // mid-sized mushrooms: their own stem and cap, instanced in three families
    this.midStems = new THREE.InstancedMesh(stemGeo, stemMat, this.mids.length);
    this.midStems.castShadow = true;
    this.midStems.receiveShadow = true;
    this.midCaps = fams.map((f) => {
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(f.cap), vertexColors: true,
        roughness: 0.66, metalness: 0.02, side: THREE.DoubleSide,
        emissive: new THREE.Color(f.emissive), emissiveIntensity: 0.7,
      });
      const mesh = new THREE.InstancedMesh(capGeo, mat, this.mids.length);
      mesh.castShadow = true;
      return mesh;
    });

    // the light the caps throw on the floor: one soft disc under each giant, so
    // the ground around a cap is actually lit at night, not only the cap itself
    const gGeo = new THREE.CircleGeometry(1, 28);
    gGeo.rotateX(-Math.PI / 2);
    const aAlpha = new Float32Array(this.giants.length);
    const aCol = new Float32Array(this.giants.length * 3);
    this.glowAlphaAttr = new THREE.InstancedBufferAttribute(aAlpha, 1);
    this.glowColorAttr = new THREE.InstancedBufferAttribute(aCol, 3);
    gGeo.setAttribute('aAlpha', this.glowAlphaAttr);
    gGeo.setAttribute('aColor', this.glowColorAttr);
    this.floorGlowMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */`
        attribute float aAlpha;
        attribute vec3 aColor;
        varying vec2 vUv;
        varying float vA;
        varying vec3 vC;
        void main(){
          vUv = uv; vA = aAlpha; vC = aColor;
          vec4 wp = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform float uPower;
        varying vec2 vUv;
        varying float vA;
        varying vec3 vC;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = pow(max(0.0, 1.0 - r), 1.7) * vA * uPower * 0.30;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vC * a, a);
        }`,
      uniforms: { uPower: { value: 0 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.floorGlow = new THREE.InstancedMesh(gGeo, this.floorGlowMat, this.giants.length);
    this.floorGlow.frustumCulled = false;
    this.floorGlow.renderOrder = 3;
    this.root.add(this.floorGlow);

    // the floor: clusters of little caps, one geometry, three families
    const clGeo = clusterGeometry();
    this.clusterMeshes = fams.map((f) => {
      const mat = applyPbr(new THREE.MeshStandardMaterial({
        color: new THREE.Color(f.cap), vertexColors: true,
        roughness: 0.7, metalness: 0.0,
        emissive: new THREE.Color(f.emissive), emissiveIntensity: 0.85,
      }), 'leaf', { normal: 0.9 });
      const mesh = new THREE.InstancedMesh(clGeo, mat, this.clusters.length);
      return mesh;
    });

    for (const m of [this.stems, ...this.capMeshes, ...this.rimMeshes, this.halos,
      this.midStems, ...this.midCaps, ...this.clusterMeshes]) {
      this.root.add(m);
    }

    this._fillGiants();
    this._fillMids();
    this._fillClusters();
  }

  _mat(x, y, z, rotY, sx, sy, sz, tiltZ = 0) {
    this._e.set(0, rotY, tiltZ);
    this._q.setFromEuler(this._e);
    this._v.set(x, y, z);
    this._s.set(sx, sy, sz);
    return this._m.compose(this._v, this._q, this._s).clone();
  }

  _fillGiants() {
    const capCount = this.capMeshes.map(() => 0);
    const rimCount = this.rimMeshes.map(() => 0);
    // how many giants of each family are among the first N: a lower tier keeps
    // the biggest caps, and the instance counts follow that prefix
    const prefix = this.capMeshes.map(() => [0]);
    for (const g of this.giants) {
      for (let f = 0; f < 3; f++) {
        const prev = prefix[f][prefix[f].length - 1];
        prefix[f].push(prev + (g.fam === f ? 1 : 0));
      }
    }
    this.famPrefix = prefix;
    const tint = new THREE.Color();
    for (let i = 0; i < this.giants.length; i++) {
      const g = this.giants[i];
      const stemR = Math.max(1.35, g.capR * 0.56);
      this.stems.setMatrixAt(i, this._mat(g.x, g.h - 0.3, g.z, g.rot, stemR, g.H * 0.99, stemR, g.tilt));
      const capY = g.h + g.H * 0.99;
      const capMesh = this.capMeshes[g.fam];
      const k = capCount[g.fam]++;
      capMesh.setMatrixAt(k, this._mat(g.x, capY, g.z, g.rot, g.capR, g.capR * 1.12, g.capR, g.tilt));
      // a little hue variation per cap so a stand never looks stamped
      const v = 0.86 + 0.28 * ((i * 37) % 100) / 100;
      tint.setRGB(v, v * (0.97 + 0.06 * ((i * 13) % 7) / 7), v);
      capMesh.setColorAt(k, tint);
      const rim = this.rimMeshes[g.fam];
      const rk = rimCount[g.fam]++;
      rim.setMatrixAt(rk, this._mat(g.x, capY - g.capR * 0.005, g.z, g.rot, g.capR, g.capR * 1.12, g.capR, g.tilt));
      // the halo sits a little above the crown
      const haloMesh = this.halos;
      const hs = g.capR * (2.6 + (g.elder ? 0.6 : 0));
      haloMesh.setMatrixAt(i, this._mat(g.x, capY + g.capR * 0.74, g.z, 0, hs, hs, hs));
      this.haloAlpha[i] = 0.55 + 0.45 * ((i * 29) % 11) / 11;
      // the pool of light on the ground under the same cap
      const fam = CAP_FAMILIES[g.fam];
      const c = new THREE.Color(fam.halo);
      const ground = this.field.sample(g.x, g.z) + 0.07;
      this.floorGlow.setMatrixAt(i, this._mat(g.x, ground, g.z, 0, g.capR * 2.3, 1, g.capR * 2.3));
      this.glowAlphaAttr.setX(i, 0.55 + 0.45 * ((i * 17) % 9) / 9);
      this.glowColorAttr.setXYZ(i, c.r, c.g, c.b);
      // remember the cap's light for the point-light pool
      g.capY = capY;
    }
    this.capCounts = capCount;
    this.rimCounts = rimCount;
    this.haloAttr.needsUpdate = true;
    this.glowAlphaAttr.needsUpdate = true;
    this.glowColorAttr.needsUpdate = true;
    for (const m of [this.floorGlow, this.stems, ...this.capMeshes, ...this.rimMeshes, this.halos]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (m.computeBoundingSphere) m.computeBoundingSphere();
    }
  }

  _fillMids() {
    const capCount = this.midCaps.map(() => 0);
    for (let i = 0; i < this.mids.length; i++) {
      const m = this.mids[i];
      const stemR = Math.max(0.32, m.capR * 0.36);
      this.midStems.setMatrixAt(i, this._mat(m.x, m.h - 0.16, m.z, m.rot, stemR, m.H * 0.99, stemR, m.tilt));
      const k = capCount[m.fam]++;
      this.midCaps[m.fam].setMatrixAt(k, this._mat(m.x, m.h + m.H * 0.98, m.z, m.rot, m.capR, m.capR * 1.1, m.capR, m.tilt));
      m.capY = m.h + m.H * 0.98;
    }
    this.midCapCounts = capCount;
    this.midStems.instanceMatrix.needsUpdate = true;
    for (const m of this.midCaps) {
      m.instanceMatrix.needsUpdate = true;
      if (m.computeBoundingSphere) m.computeBoundingSphere();
    }
  }

  _fillClusters() {
    const counts = this.clusterMeshes.map(() => 0);
    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      const k = counts[c.fam]++;
      this.clusterMeshes[c.fam].setMatrixAt(k, this._mat(c.x, c.h - 0.06, c.z, c.rot, c.s, c.s * (0.9 + 0.5 * c.s), c.s, c.tilt));
    }
    this.clusterCounts = counts;
    for (const m of this.clusterMeshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.computeBoundingSphere) m.computeBoundingSphere();
    }
  }

  // --------------------------------------------------------------- the spore air
  _buildSpores() {
    const rng = mulberry32(771203);
    const max = TIER.high.spores;
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    const size = new Float32Array(max);
    const phase = new Float32Array(max);
    const c = new THREE.Color();
    const deck = [];
    for (let i = 0; i < max; i++) {
      // a random point in the grove's air, hugging the ground and the caps
      let x = 0, z = 0, w = 0, g = 0;
      for (let k = 0; k < 6; k++) {
        x = GROVE.x + (rng() - 0.5) * 300;
        z = GROVE.z + (rng() - 0.5) * 300;
        w = groveWeight(x, z);
        if (w > 0.18) { g = w; break; }
      }
      if (g <= 0.18) { x = GROVE.x + (rng() - 0.5) * 120; z = GROVE.z + (rng() - 0.5) * 120; g = 0.3; }
      const ground = this.field.sample(x, z);
      const y = ground + 0.6 + Math.pow(rng(), 1.7) * (7 + 20 * g);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      c.setHex(i % 3 === 0 ? 0xa2e8ff : i % 5 === 0 ? 0xd3b6ff : 0xa9ffe0);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      size[i] = 0.26 + rng() * 0.62;
      phase[i] = rng() * Math.PI * 2;
      deck.push({ i, ground, phase: phase[i] });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(GROVE.x, 320, GROVE.z), 260);
    this.spores = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: SPORE_VERT, fragmentShader: SPORE_FRAG, uniforms: this.sporeUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.spores.frustumCulled = true;
    this.root.add(this.spores);
    this.sporeBase = pos.slice();
    this.sporePhase = phase;
    this.sporeDeck = deck;
    this.sporeMax = max;
  }

  // ------------------------------------------------------------- the spore pool
  _buildPool() {
    const g = new THREE.Group();
    const y = this.field.sample(SPORE_POOL.x, SPORE_POOL.z);
    this.poolY = y;
    // the water: a dark disc with a luminous rim, lit from below
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(SPORE_POOL.r, 40),
      new THREE.MeshStandardMaterial({
        color: 0x0b2a2c, roughness: 0.18, metalness: 0.1,
        emissive: new THREE.Color(0x2fe3c0), emissiveIntensity: 0.55,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(SPORE_POOL.x, y + 0.16, SPORE_POOL.z);
    disc.receiveShadow = true;
    g.add(disc);
    this.poolDisc = disc;
    // the glow ring at the water's edge
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(SPORE_POOL.r * 0.94, SPORE_POOL.r * 1.02, 48),
      new THREE.MeshBasicMaterial({
        color: 0x9dffe6, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(SPORE_POOL.x, y + 0.19, SPORE_POOL.z);
    g.add(ring);
    this.poolRing = ring;
    // stones around the rim
    const stoneMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6a6c66, roughness: 0.95 }), 'stone', { normal: 1.15 });
    const rng = mulberry32(991);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rng() * 0.2;
      const r = SPORE_POOL.r + 0.9 + rng() * 1.4;
      const s = 0.4 + rng() * 0.9;
      const st = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), stoneMat);
      const sx = SPORE_POOL.x + Math.cos(a) * r, sz = SPORE_POOL.z + Math.sin(a) * r;
      st.position.set(sx, this.field.sample(sx, sz) + s * 0.35, sz);
      st.scale.y = 0.65;
      st.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      st.castShadow = true; st.receiveShadow = true;
      g.add(st);
      // a small glowcap on the stone, like a lamp left burning
      if (i % 3 === 0) {
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.22 + rng() * 0.14, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.6),
          new THREE.MeshStandardMaterial({ color: 0xc9ffef, emissive: 0x63ffcf, emissiveIntensity: 1.1, roughness: 0.5 })
        );
        lamp.scale.y = 0.7;
        lamp.position.set(sx, st.position.y + s * 0.5, sz);
        g.add(lamp);
      }
    }
    // the elder's foot: roots of stone-grey mycelium reaching from the cap
    const myc = applyPbr(new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.9 }), 'plaster', { normal: 0.8 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const len = 6 + rng() * 5;
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.34, len, 5, 1, true), myc);
      const rr = 6 + rng() * 3;
      const sx = ELDER.x + Math.cos(a) * rr, sz = ELDER.z + Math.sin(a) * rr;
      root.position.set(sx, this.field.sample(sx, sz) + 0.12, sz);
      root.rotation.z = Math.PI / 2;
      root.rotation.y = a + 1.2;
      root.castShadow = true;
      g.add(root);
    }
    this.root.add(g);
    this.poolGroup = g;
  }

  // --------------------------------------------------------- the light it gives
  _buildLights() {
    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0x8effe0, 0, 46, 2.0);
      l.castShadow = false;
      l.visible = false;
      this.root.add(l);
      this.lights.push(l);
    }
  }

  setTier(tier) {
    const name = TIER[tier] ? tier : 'medium';
    this.tierName = name;
    this.cfg = TIER[name];
    const gi = Math.min(this.giants.length, this.cfg.giants);
    this.stems.count = gi;
    this.halos.count = Math.min(gi, this.cfg.halos);
    if (this.floorGlow) this.floorGlow.count = gi;
    // the families are written in cap-size order, so the first N giants are the
    // biggest N and each family keeps its own share of that prefix
    for (let f = 0; f < 3; f++) {
      const n = this.famPrefix ? this.famPrefix[f][gi] : 0;
      this.capMeshes[f].count = n;
      this.rimMeshes[f].count = n;
    }
    // the mid mushrooms and the floor clusters are one geometry each: they all stay
    this.midStems.count = this.mids.length;
    for (let f = 0; f < 3; f++) this.midCaps[f].count = this.midCapCounts ? this.midCapCounts[f] : this.mids.length;
    for (let f = 0; f < 3; f++) this.clusterMeshes[f].count = this.clusterCounts ? this.clusterCounts[f] : this.clusters.length;
    if (this.spores) {
      const n = Math.min(this.sporeMax, this.cfg.spores);
      this.spores.geometry.setDrawRange(0, n);
      this.sporeDrawn = n;
    }
    for (let i = 0; i < this.lights.length; i++) this.lights[i].visible = i < this.cfg.lights;
    this.state.giants = gi;
    this.state.spores = this.sporeDrawn || 0;
  }

  setPixelRatio(r) {
    this.sporeUniforms.uPixel.value = r;
  }

  // a spell cast near the grove sends a ring through the spore air
  wave(pos, power = 1) {
    if (!pos) return;
    if (groveWeight(pos.x, pos.z) < 0.10) return;
    this.waves.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, power: Math.min(2.4, power) });
    if (this.waves.length > 5) this.waves.shift();
  }

  // the lift an updraft gives at a point, in m/s (0 outside)
  liftAt(x, y, z) {
    let best = 0;
    for (const s of this.updraftSites) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d > s.radius) continue;
      if (y < s.baseY - 2.5 || y > s.baseY + s.height) continue;
      const radial = 1 - smoothstep(s.radius * 0.35, s.radius, d);
      const top = 1 - smoothstep(s.baseY + s.height * 0.70, s.baseY + s.height, y);
      best = Math.max(best, radial * Math.max(0.30, top) * s.lift);
    }
    return best;
  }

  // the draught a point stands in, if any: the mage's wings read the axis from it
  columnAt(x, y, z) {
    for (const s of this.updraftSites) {
      if (Math.hypot(x - s.x, z - s.z) > s.radius) continue;
      if (y < s.baseY - 2.5 || y > s.baseY + s.height) continue;
      return s;
    }
    return null;
  }

  // where the mage stands on a cap, if he is over one: {y, dome} or null
  platformAt(x, y, z) {
    if (!this.platforms) return null;
    for (const p of this.platforms) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (!(d <= p.r)) continue;
      // the top of a dome falls away toward its rim
      const top = p.y - p.dome * Math.pow(d / p.r, 2);
      if (y >= top - 1.1) return { y: top, d };
    }
    return null;
  }

  update(dt, ctx = {}) {
    const { camera, playerPos, night = 0, sunColor = null, tier, playerSpeed = 0 } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    const here = playerPos ? groveWeight(playerPos.x, playerPos.z) : 0;
    this.state.here = +here.toFixed(3);
    if (here < 0.02 && this.root.visible === false) return;

    const near = playerPos ? Math.hypot(playerPos.x - GROVE.x, playerPos.z - GROVE.z) : 9999;
    const show = near < 420;
    this.root.visible = show;
    if (!show) return;
    this.state.strength = +here.toFixed(3);

    // the caps burn brighter as the sun goes: by day they are coloured stone,
    // at night they are the light of the place
    const glow = 0.42 + 0.58 * smoothstep(0.05, 0.85, night);
    for (const m of this.capMeshes) m.material.emissiveIntensity = 0.30 + 0.78 * glow;
    for (const m of this.midCaps) m.material.emissiveIntensity = 0.28 + 0.72 * glow;
    for (const m of this.clusterMeshes) m.material.emissiveIntensity = 0.32 + 0.86 * glow;
    if (this.poolDisc) this.poolDisc.material.emissiveIntensity = 0.35 + 0.55 * glow;
    if (this.poolRing) this.poolRing.material.opacity = 0.26 + 0.40 * glow;
    for (const m of this.rimMat) m.opacity = 0.20 + 0.46 * glow;
    // the halos are what the eye reads at a distance
    this.haloMat.uniforms.uPower.value = 0.05 + 0.30 * glow;
    this.floorGlowMat.uniforms.uPower.value = 0.15 + 1.55 * glow;
    if (sunColor) {
      // a faint warm cast on the halos by day so they never read as pasted-on
      this.haloMat.uniforms.uColor.value.setHex(0x9be8d8).lerp(new THREE.Color(0xfff0d0), Math.max(0, 1 - night) * 0.18);
    }

    // ---- the light the caps throw on the ground, the stones and the mage
    const lights = this.lights.filter((l) => l.visible);
    if (lights.length && playerPos) {
      // the nearest caps to the mage, biggest first: the light stays with him
      const cand = [];
      for (const g of this.giants) {
        const d = Math.hypot(g.x - playerPos.x, g.z - playerPos.z);
        if (d < 90) cand.push({ g, d: d - g.capR * 0.7 });
      }
      cand.sort((a, b) => a.d - b.d);
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const c = cand[i];
        if (!c) { l.intensity = 0; continue; }
        l.position.set(c.g.x, (c.g.capY || c.g.h + c.g.H) + c.g.capR * 0.25, c.g.z);
        l.color.setHex(CAP_FAMILIES[c.g.fam].emissive).lerp(new THREE.Color(0xffffff), 0.18);
        l.distance = 42 + c.g.capR * 3.4;
        const fall = 1 - smoothstep(60, 105, Math.hypot(c.g.x - playerPos.x, c.g.z - playerPos.z));
        l.intensity = (3.0 + 26.0 * glow) * fall * (1.0 + c.g.capR * 0.06);
        this.state.lights = i + 1;
      }
      // spill on the air itself: the haze around the grove takes the cap colour
      if (this.onGlow) {
        const l0 = lights[0];
        this.onGlow(l0 && l0.intensity > 0.2
          ? { x: l0.position.x, y: l0.position.y, z: l0.position.z, power: 0.10 + 0.42 * glow * (0.4 + here) }
          : null);
      }
    }

    // ---- the spore air: a slow rise and drift, and a shiver where he passes
    if (this.spores && this.spores.visible !== false) {
      const n = this.sporeDrawn || this.cfg.spores;
      const p = this.spores.geometry.getAttribute('position');
      const arr = p.array;
      const t = this.time || (this.time = 0);
      this.time = t + dt;
      const px = playerPos ? playerPos.x : 0, pz = playerPos ? playerPos.z : 0;
      const py = playerPos ? playerPos.y : 0;
      const speed = playerSpeed || 0;
      this.sporeUniforms.uPush.value = Math.min(1, (this.sporeUniforms.uPush.value || 0) * 0.92 + speed * 0.02);
      // age the spell rings
      for (const w of this.waves) w.t += dt;
      this.waves = this.waves.filter((w) => w.t < 2.2);
      const base = this.sporeBase;
      for (let i = 0; i < n; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
        const ph = this.sporePhase[i];
        const tt = this.time;
        let x = bx + Math.sin(tt * 0.19 + ph) * 2.6 + Math.sin(tt * 0.07 + ph * 2.3) * 1.4;
        let z = bz + Math.cos(tt * 0.17 + ph * 1.3) * 2.6 + Math.cos(tt * 0.05 + ph) * 1.2;
        // the air rises through the grove and starts again from the ground
        const span = 14 + 12 * ((i % 7) / 7);
        let y = by + ((tt * (0.42 + (i % 5) * 0.07) + ph * 3) % span);
        // the mage parts the air as he walks through it
        const dx = x - px, dz = z - pz, dy = y - (py + 1.1);
        const d2 = dx * dx + dz * dz + dy * dy;
        if (d2 < 12.25) {
          const d = Math.sqrt(d2) || 0.001;
          const k = (1 - d / 3.5) * 2.6;
          x += (dx / d) * k; z += (dz / d) * k; y += (dy / d) * k * 0.6;
        }
        // a cast sends a ring outward through the spore air
        for (const w of this.waves) {
          const wd = Math.hypot(x - w.x, y - w.y, z - w.z);
          const ring = w.t * 17;
          const band = 1 - Math.min(1, Math.abs(wd - ring) / 4.5);
          if (band > 0) {
            const k = band * (1 - w.t / 2.2) * 2.2 * w.power;
            const nx = (x - w.x) / (wd || 1), ny = (y - w.y) / (wd || 1), nz = (z - w.z) / (wd || 1);
            x += nx * k; y += ny * k; z += nz * k;
          }
        }
        arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
      }
      p.needsUpdate = true;
      this.sporeUniforms.uPlayer.value.set(px, py, pz);
      this.state.spores = n;
    }
    this.state.updraft = this.updraftHere || 0;
  }

  snapshot() {
    return {
      here: this.state.here, giants: this.state.giants, mid: this.mids ? this.mids.length : 0,
      cluster: this.clusters ? this.clusters.length : 0, spores: this.state.spores,
      lights: this.state.lights, halo: +this.haloMat.uniforms.uPower.value.toFixed(3),
      updrafts: this.updraftSites ? this.updraftSites.length : 0,
      platforms: this.platforms ? this.platforms.map((p) => ({ x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(1), r: +p.r.toFixed(1) })) : [],
      standing: this.standingCap ? { x: +this.standingCap.x.toFixed(1), z: +this.standingCap.z.toFixed(1), H: +this.standingCap.H.toFixed(1) } : null,
      elder: this.elder ? { x: +this.elder.x.toFixed(1), z: +this.elder.z.toFixed(1), H: this.elder.H, capR: this.elder.capR } : null,
      pool: { x: SPORE_POOL.x, z: SPORE_POOL.z, y: +(this.poolY || 0).toFixed(1) },
      sites: (this.updraftSites || []).map((s) => ({ id: s.id, x: +s.x.toFixed(1), z: +s.z.toFixed(1), baseY: +s.baseY.toFixed(1), h: s.height, r: +s.radius.toFixed(1), lift: s.lift })),
      waves: this.waves.length,
    };
  }
}
