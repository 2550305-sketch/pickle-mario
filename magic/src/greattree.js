// The World Tree: the elder trunk that holds up the sky on the north-west summit.
//
// One field of numbers (greattreeWeight) decides where the sanctuary begins,
// where the blackmoss wood thins to give it room, where the music changes and
// where the sanctuary air lifts the mage. The tree itself is one lathe trunk
// with a buttressed root skirt, a handful of giant roots (two of them walkable
// from the ground to the first bough and on up the spiral root to the second),
// a crown of boughs and leaf masses, a rune ring on the root terrace, ancient
// stones with glowing runes, light shafts through the crown and a drift of
// golden leaves that never quite settles.
//
// What the mage can stand on is a list of walkable platforms (ramp segments
// along the roots and discs on the terrace and boughs) that player.js reads in
// groundAt(); the trunk itself is a soft cylindrical blocker.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, smoothstep, clamp, mulberry32 } from './noise.js';
import { applyPbr } from './pbrtex.js';

export const GREAT = { x: -630, z: -600, r: 104 };
export const TRUNK_H = 160;        // trunk height above the root shelf
export const CROWN_TOP = 238;      // top of the leaf crown above the base

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- the field
// 0..1: how much a point belongs to the World Tree sanctuary (the trait, the
// music and the updraft field all read this)
export function greattreeWeight(x, z) {
  const warp = 1 + 0.20 * noise2(x * 0.0062 + 3.3, z * 0.0062 - 7.1);
  const d = Math.hypot(x - GREAT.x, z - GREAT.z) * warp;
  let w = smoothstep(GREAT.r, GREAT.r * 0.40, d);
  const edge = 0.80 + 0.36 * (noise2(x * 0.017 - 2.7, z * 0.017 + 5.4) * 0.5 + 0.5);
  return clamp(w * edge, 0, 1);
}

// 0..1: how open the wood should be kept around the trunk and its roots
export function greattreeOpen(x, z) {
  const d = Math.hypot(x - GREAT.x, z - GREAT.z);
  return smoothstep(94, 36, d);
}

// 0..1: the hard clearing the glowcap grove gives back to the World Tree
// (no giant cap stands inside the sanctuary; the grove closes in again past it)
export function greattreeClear(x, z) {
  const d = Math.hypot(x - GREAT.x, z - GREAT.z);
  return smoothstep(150, 88, d);
}

// small helpers
const polar = (r, a) => ({ x: GREAT.x + Math.cos(a) * r, z: GREAT.z + Math.sin(a) * r });
const samp = (arr, t) => {
  const n = arr.length - 1;
  const f = clamp(t, 0, 1) * n;
  const i = Math.min(n - 1, Math.floor(f));
  const k = f - i;
  return arr[i] * (1 - k) + arr[i + 1] * k;
};

// ------------------------------------------------------------ canvas textures
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// a deep, furrowed bark drawn once and tiled around the trunk and roots
function barkTexture() {
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const lcg = mulberry32(1371);
  // base tone: warm grey-brown, slightly darker to the bottom
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#6b5845');
  base.addColorStop(0.5, '#7a644c');
  base.addColorStop(1, '#66523e');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);

  // vertical plates: long, slightly wavering strips that tile left-right
  const plates = 26;
  for (let i = 0; i < plates; i++) {
    const x0 = (i / plates) * W + (lcg() - 0.5) * 12;
    const w = W / plates * (0.55 + lcg() * 0.55);
    const tone = 0.82 + lcg() * 0.34;
    g.fillStyle = `rgba(${Math.round(86 * tone)},${Math.round(68 * tone)},${Math.round(50 * tone)},0.85)`;
    g.beginPath();
    const amp = 3 + lcg() * 7;
    const fr = 1 + lcg() * 2.5;
    const ph = lcg() * 6.28;
    for (let y = -4; y <= H + 4; y += 12) {
      const x = x0 + Math.sin(y * 0.022 * fr + ph) * amp;
      if (y === -4) g.moveTo(x - w * 0.5, y); else g.lineTo(x - w * 0.5, y);
    }
    for (let y = H + 4; y >= -4; y -= 12) {
      const x = x0 + Math.sin(y * 0.022 * fr + ph) * amp;
      g.lineTo(x + w * 0.5, y);
    }
    g.closePath();
    g.fill();
    // wrap the plate across the seam
    if (x0 < 40 || x0 > W - 40) {
      g.save();
      g.translate(x0 < 40 ? W : -W, 0);
      g.fill();
      g.restore();
    }
  }

  // deep cracks between the plates
  for (let i = 0; i < 46; i++) {
    const x0 = lcg() * W;
    const yStart = lcg() * H;
    const len = 60 + lcg() * 240;
    const amp = 2 + lcg() * 6;
    const fr = 0.7 + lcg() * 2.6;
    const ph = lcg() * 6.28;
    g.strokeStyle = `rgba(26,18,12,${0.42 + lcg() * 0.4})`;
    g.lineWidth = 1.2 + lcg() * 2.6;
    g.lineCap = 'round';
    for (let pass = -1; pass <= 1; pass++) {
      g.beginPath();
      for (let y = 0; y <= len; y += 8) {
        const yy = (yStart + y) % H;
        const x = x0 + pass * W + Math.sin(y * 0.03 * fr + ph) * amp + Math.sin(y * 0.11 + ph * 2.0) * 1.6;
        if (y === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }

  // short cross-hatching and moss-flecked lichen
  for (let i = 0; i < 420; i++) {
    const x = lcg() * W, y = lcg() * H;
    const len = 4 + lcg() * 22;
    g.strokeStyle = lcg() < 0.5 ? 'rgba(28,20,13,0.34)' : 'rgba(150,130,102,0.24)';
    g.lineWidth = 1 + lcg() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (lcg() - 0.5) * 6, y + len);
    g.stroke();
  }
  for (let i = 0; i < 220; i++) {
    const x = lcg() * W, y = lcg() * H, r = 2 + lcg() * 9;
    g.fillStyle = `rgba(${118 + lcg() * 26 | 0},${132 + lcg() * 24 | 0},${92 + lcg() * 20 | 0},${0.10 + lcg() * 0.16})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  // fine grain (wraps automatically as it is random)
  for (let i = 0; i < 7000; i++) {
    const x = lcg() * W, y = lcg() * H;
    g.fillStyle = lcg() < 0.5 ? 'rgba(20,14,9,0.10)' : 'rgba(210,190,155,0.07)';
    g.fillRect(x, y, 1 + lcg() * 2, 1 + lcg() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// a band of ancient runes for the ring on the root terrace (u wraps around)
function runeBandTexture() {
  const W = 1024, H = 96;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const lcg = mulberry32(4411);
  g.strokeStyle = 'rgba(255, 222, 150, 0.9)';
  g.fillStyle = 'rgba(255, 226, 160, 0.92)';
  // two guide circles
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 12); g.lineTo(W, 12); g.stroke();
  g.beginPath(); g.moveTo(0, H - 12); g.lineTo(W, H - 12); g.stroke();
  g.lineWidth = 1.4;
  const marks = 34;
  for (let i = 0; i < marks; i++) {
    const cx = ((i + 0.5) / marks) * W;
    const cy = H / 2;
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = `rgba(255, ${214 + (lcg() * 30 | 0)}, ${140 + (lcg() * 50 | 0)}, 0.9)`;
    g.lineWidth = 2.4;
    // each glyph is a small rune of straight staves and a diagonal
    g.beginPath();
    const kind = Math.floor(lcg() * 5);
    if (kind === 0) { g.moveTo(-7, -22); g.lineTo(-7, 22); g.moveTo(-7, -12); g.lineTo(8, -22); g.moveTo(-7, 2); g.lineTo(8, -8); }
    else if (kind === 1) { g.moveTo(0, -24); g.lineTo(0, 24); g.moveTo(-9, -10); g.lineTo(9, 10); g.moveTo(9, -10); g.lineTo(-9, 10); }
    else if (kind === 2) { g.moveTo(-8, -22); g.lineTo(0, 0); g.lineTo(8, -22); g.moveTo(0, 0); g.lineTo(0, 24); g.moveTo(-8, 12); g.lineTo(8, 12); }
    else if (kind === 3) { g.moveTo(-9, -20); g.lineTo(9, 0); g.lineTo(-9, 20); g.moveTo(9, -20); g.lineTo(9, 20); }
    else { g.moveTo(-8, -22); g.lineTo(-8, 22); g.lineTo(8, 10); g.lineTo(8, -22); g.moveTo(-8, 0); g.lineTo(8, 0); }
    g.stroke();
    g.restore();
    // a small diamond between glyphs
    g.fillStyle = 'rgba(255, 226, 160, 0.85)';
    g.beginPath();
    const dx = (i / marks) * W;
    g.moveTo(dx, cy - 5); g.lineTo(dx + 4, cy); g.lineTo(dx, cy + 5); g.lineTo(dx - 4, cy); g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// a single vertical column of runes for the standing stones
function runeGlyphTexture() {
  const W = 96, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  const lcg = mulberry32(9821);
  g.strokeStyle = 'rgba(255, 226, 160, 0.95)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  const n = 5;
  for (let i = 0; i < n; i++) {
    const cy = H * (0.12 + 0.19 * i);
    g.save();
    g.translate(W / 2, cy);
    const kind = Math.floor(lcg() * 4);
    g.beginPath();
    if (kind === 0) { g.moveTo(0, -18); g.lineTo(0, 18); g.moveTo(-11, -9); g.lineTo(11, 9); g.moveTo(11, -9); g.lineTo(-11, 9); }
    else if (kind === 1) { g.moveTo(-10, -18); g.lineTo(-10, 18); g.lineTo(10, 4); g.moveTo(10, -18); g.lineTo(10, 18); }
    else if (kind === 2) { g.moveTo(0, -20); g.lineTo(11, 0); g.lineTo(0, 20); g.lineTo(-11, 0); g.closePath(); g.moveTo(0, -10); g.lineTo(0, 10); }
    else { g.moveTo(-11, 16); g.lineTo(0, -18); g.lineTo(11, 16); g.moveTo(-6, 2); g.lineTo(6, 2); }
    g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a small golden leaf sprite for the drifting drift of leaves
function leafTexture() {
  const S = 64;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const grad = g.createLinearGradient(S * 0.2, 0, S * 0.8, S);
  grad.addColorStop(0, 'rgba(255,222,130,1)');
  grad.addColorStop(0.5, 'rgba(250,180,74,1)');
  grad.addColorStop(1, 'rgba(186,116,44,0.95)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(S * 0.5, S * 0.06);
  g.bezierCurveTo(S * 0.92, S * 0.3, S * 0.86, S * 0.72, S * 0.5, S * 0.94);
  g.bezierCurveTo(S * 0.14, S * 0.72, S * 0.08, S * 0.3, S * 0.5, S * 0.06);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,248,220,0.6)';
  g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(S * 0.5, S * 0.1); g.lineTo(S * 0.5, S * 0.9); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a soft radial halo texture for the light pools on the ground
function radialGlowTexture(size = 128) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      // a ring of light: dark at the trunk, bright on the rune band, fading out
      const ring = Math.exp(-Math.pow((r - 0.62) / 0.20, 2));
      const soft = Math.max(0, 1 - r) * 0.55;
      const a = Math.min(1, ring * 0.85 + soft);
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(Math.max(0, a) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------- geometry
function weathered(geo, amp = 0.2, freq = 0.6, seed = 1.3) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * freq + seed, z * freq - seed) * amp + noise2(y * freq * 1.6 + seed, x * freq * 1.2) * amp * 0.55;
    p.setXYZ(i, x * n, y + noise2(x * 0.5 + seed, z * 0.5) * amp * 0.4, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

// a leaf mass: one deformed icosphere with baked bottom-to-top shading
function leafBlobGeometry(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.24 * noise2(x * 1.9 + seed, z * 1.9 - seed) + 0.14 * noise2(y * 2.4 + seed * 2, x * 2.1);
    x *= n; y *= n * 0.72; z *= n;
    p.setXYZ(i, x, y, z);
    const up = smoothstep(-0.8, 1.0, y);
    const v = 0.48 + 0.52 * up;
    col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v * 0.94;
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// a geometry accumulator so every root and bough is merged into one draw call
class TubeAcc {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.idx = []; }
  // centers: Vector3[], radii: number[], options
  add(centers, radii, opts = {}) {
    const curve = new THREE.CatmullRomCurve3(centers, false, 'catmullrom', 0.5);
    const length = curve.getLength();
    const segs = opts.segs || clamp(Math.round(length / (opts.step || 2.2)), 5, 140);
    const radial = opts.radial || 10;
    const ridge = opts.ridge === undefined ? 0.055 : opts.ridge;
    const ribs = opts.ribs || 5;
    const uRep = opts.uRep || 2;
    const vScale = opts.vScale || 9;
    const mossAmt = opts.moss === undefined ? 0.55 : opts.moss;
    const seed = opts.seed || 1.7;
    const up = new THREE.Vector3(0, 1, 0);
    const T = new THREE.Vector3(), side = new THREE.Vector3(), upN = new THREE.Vector3();
    const base = this.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const P = curve.getPointAt(t);
      curve.getTangentAt(t, T).normalize();
      side.crossVectors(T, up);
      if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
      side.normalize();
      upN.crossVectors(side, T).normalize();
      const R0 = samp(radii, t);
      for (let k = 0; k < radial; k++) {
        const a = (k / radial) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const ridgeF = 1 + ridge * (
          Math.sin(a * ribs + t * length * 0.12 + seed) * 0.62
          + 0.38 * noise2(ca * 2.1 + seed, sa * 2.1 + t * length * 0.07)
        );
        const rr = Math.max(0.05, R0 * ridgeF);
        this.pos.push(
          P.x + side.x * ca * rr + upN.x * sa * rr,
          P.y + side.y * ca * rr + upN.y * sa * rr,
          P.z + side.z * ca * rr + upN.z * sa * rr
        );
        this.uv.push((k / radial) * uRep, (t * length) / vScale);
        // bark tint with moss on the upward face
        const upness = sa * upN.y + ca * side.y;
        const mn = noise2(P.x * 0.085 + 3.1 + t * 2.0, P.z * 0.085 - 2.2);
        const m = clamp(smoothstep(0.25, 0.95, upness) * (0.30 + 0.75 * (mn * 0.5 + 0.5)) * mossAmt, 0, 0.9);
        const ao = 0.80 + 0.20 * (0.5 + 0.5 * Math.sin(a * ribs + t * length * 0.12 + seed + 1.2));
        const rC = (0.98 * (1 - m) + 0.56 * m) * ao;
        const gC = (0.98 * (1 - m) + 0.74 * m) * ao;
        const bC = (0.98 * (1 - m) + 0.40 * m) * ao;
        this.col.push(rC, gC, bC);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let k = 0; k < radial; k++) {
        const a = base + i * radial + k;
        const b = base + i * radial + ((k + 1) % radial);
        const c = base + (i + 1) * radial + k;
        const d = base + (i + 1) * radial + ((k + 1) % radial);
        this.idx.push(a, c, b, b, c, d);
      }
    }
    return { curve, length };
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

// a flat ribbon ring that follows a circle at a fixed height, uv u around
function ringRibbon(inner, outer, segs, y) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    pos.push(GREAT.x + ca * inner, y, GREAT.z + sa * inner);
    pos.push(GREAT.x + ca * outer, y, GREAT.z + sa * outer);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const SHAFT_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vN;
  void main(){
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const SHAFT_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vN;
  void main(){
    vec3 toEye = normalize(cameraPosition - vW);
    float facing = abs(dot(normalize(vN), toEye));
    float body = pow(facing, 1.8);
    // the beam thins from the crown to the ground and is broken by drifting leaf shadow
    float a = sin(vUv.y * 3.14159);
    a = pow(max(a, 0.0), 0.65);
    float bands = 0.72 + 0.28 * sin(vUv.y * 42.0 - uTime * 0.55 + vUv.x * 9.0);
    float k = body * a * bands * uStrength * 0.55;
    if (k < 0.002) discard;
    gl_FragColor = vec4(uColor * k, k);
  }
`;
const POOL_VERT = /* glsl */`
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec4 wp = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
    #endif
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * wp;
  }
`;
const POOL_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uPower;
  varying vec2 vUv;
  void main(){
    float r = length(vUv - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - r), 1.8) * uPower;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor * a, a);
  }
`;
const LEAF_VERT = /* glsl */`
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSpan;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aSway;
  uniform float uTime;
  uniform float uPixel;
  varying vec3 vColor;
  varying float vA;
  void main(){
    float h = fract(aPhase + uTime * aSpeed);
    float y = position.y - h * aSpan;
    float sw = aSway * (0.35 + h * 0.65);
    float x = position.x + sin(uTime * 0.52 + aPhase * 31.0 + h * 7.0) * sw
      + sin(uTime * 0.21 + aPhase * 13.0) * sw * 0.55;
    float z = position.z + cos(uTime * 0.43 + aPhase * 23.0 + h * 6.0) * sw
      + cos(uTime * 0.17 + aPhase * 9.0) * sw * 0.5;
    vec4 mv = modelViewMatrix * vec4(x, y, z, 1.0);
    gl_PointSize = aSize * uPixel * 640.0 / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    vA = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.86, 1.0, h));
    vColor = aColor;
  }
`;
const LEAF_FRAG = /* glsl */`
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vA;
  void main(){
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = t.a * vA;
    if (a < 0.02) discard;
    gl_FragColor = vec4(t.rgb * vColor * 1.18, a * 0.92);
  }
`;

const TIER = {
  ultra: { foliage: 44, blossoms: 8, leaves: 40, lights: 1, shafts: 1, crystals: 8 },
  low: { foliage: 118, blossoms: 26, leaves: 160, lights: 1, shafts: 4, crystals: 26 },
  medium: { foliage: 156, blossoms: 46, leaves: 280, lights: 2, shafts: 6, crystals: 40 },
  high: { foliage: 192, blossoms: 70, leaves: 420, lights: 3, shafts: 6, crystals: 56 },
};

export class GreatTree {
  constructor(scene, field, tier = 'medium') {
    this.scene = scene;
    this.field = field;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];
    this.state = {
      here: 0, foliage: 0, blossoms: 0, leaves: 0, lights: 0, crystals: 0,
      strength: 0, updraft: 0, platform: null,
    };
    this.rng = mulberry32(20261218);
    this.root = new THREE.Group();
    this.root.name = 'worldTree';
    scene.add(this.root);

    this.G = field.sample(GREAT.x, GREAT.z);

    // shared materials
    this.barkTex = barkTexture();
    this.barkMat = new THREE.MeshStandardMaterial({
      map: this.barkTex, bumpMap: this.barkTex, bumpScale: 1.6,
      roughness: 0.94, metalness: 0.0, vertexColors: true,
    });
    applyPbr(this.barkMat, 'bark', { map: false, normal: 1.5 });
    this.burlMat = new THREE.MeshStandardMaterial({
      map: this.barkTex, bumpMap: this.barkTex, bumpScale: 1.4, color: 0xcdbfa8, roughness: 0.95, metalness: 0.0,
    });
    applyPbr(this.burlMat, 'bark', { map: false, normal: 1.3 });
    this.stoneMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0x7c8176, roughness: 0.95, metalness: 0.02 }), 'stone', { normal: 1.2 });
    this.runeTex = runeBandTexture();
    this.glyphTex = runeGlyphTexture();
    this.runeMat = new THREE.MeshBasicMaterial({
      map: this.runeTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false, color: 0xffe4ac,
    });
    this.glyphMat = new THREE.MeshBasicMaterial({
      map: this.glyphTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false, color: 0xffe4ac,
    });

    // scratch
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._m = new THREE.Matrix4();
    this._up = new THREE.Vector3(0, 1, 0);

    this._layout();
    this._buildTrunk();
    this._buildSkirt();
    this._buildRoots();
    this._buildCrown();
    this._buildFoliageInstances();
    this._buildSanctuary();
    this._buildShafts();
    this._buildLeaves();
    this._buildLights();
    this.setTier(this.tierName);
  }

  // ---------------------------------------------------------------- the layout
  // Every walkable root, terrace, bough and the updrafts are settled here first,
  // so the geometry and the physics read the same numbers.
  _layout() {
    const field = this.field;
    const G = this.G;
    const C = GREAT;

    // ---- the approach root (R0): from the SE ground up to the root terrace
    const r0 = [];
    const s0 = polar(74, 0.72);
    const startTerr = field.sample(s0.x, s0.z);
    const terraceTarget = G + 15.0;
    const N0 = 12;
    let maxTop = terraceTarget;
    for (let i = 0; i <= N0; i++) {
      const t = i / N0;
      const ang = 0.72 + 0.35 * t * t;
      const rad = 74 - (74 - 26.5) * t;
      const p = polar(rad, ang);
      const terr = field.sample(p.x, p.z);
      const smooth = terrainSmooth(startTerr, terraceTarget, t);
      const top = Math.max(smooth, terr + 0.85);
      r0.push({ x: p.x, z: p.z, y: top, w: 3.4 + 1.8 * t, r: (3.4 + 1.8 * t) / 0.82 });
      maxTop = Math.max(maxTop, top);
    }
    // a root only rises: carry the running maximum and crown the terrace at the top
    for (let i = 1; i <= N0; i++) r0[i].y = Math.max(r0[i].y, r0[i - 1].y);
    this.terraceY = Math.max(maxTop, r0[N0].y);
    r0[N0].y = this.terraceY;
    // gently ease the last two points onto the terrace
    if (N0 >= 2) r0[N0 - 1].y = Math.min(r0[N0 - 1].y, this.terraceY);

    const platforms = [];
    const blockers = [];
    const tree = (p, id, kind) => ({ ...p, id, tree: kind });

    // R0 ramp segments
    for (let i = 0; i < N0; i++) {
      const a = r0[i], b = r0[i + 1];
      platforms.push(tree({
        kind: 'ramp', id: 'root0-' + i, ax: a.x, az: a.z, bx: b.x, bz: b.z,
        ay: a.y, by: b.y, w: (a.w + b.w) * 0.5, camber: 0.22 * ((a.r + b.r) * 0.5),
      }, 'root0-' + i, 'root'));
    }

    // ---- the root terrace: 20 overlapping discs ringing the trunk
    const TERR_N = 20;
    const TERR_RAD = 26.0;
    const TERR_DISC_R = 6.8;
    const dy = this.terraceY - 0.05;
    for (let k = 0; k < TERR_N; k++) {
      const a = 1.07 + (k / TERR_N) * TAU;
      const p = polar(TERR_RAD, a);
      platforms.push(tree({
        kind: 'disc', id: 'terrace-' + k, x: p.x, z: p.z, r: TERR_DISC_R, y: dy, dome: 0.22,
      }, 'terrace-' + k, 'terrace'));
    }

    // ---- the spiral root (R1): from the terrace up 36 m to the lower bough
    const R1_START = 1.07 + TAU / TERR_N;
    const R1_TURNS = 0.90;
    const R1_N = 28;
    const R1_RISE = 36.0;
    const r1 = [];
    for (let i = 0; i <= R1_N; i++) {
      const t = i / R1_N;
      const ang = R1_START + R1_TURNS * TAU * t;
      const rad = 26.2 - 2.2 * smoothstep(0, 1, t);
      const p = polar(rad, ang);
      const w = 2.6 + 0.5 * t;
      r1.push({ x: p.x, z: p.z, y: dy + R1_RISE * smoothstep(0, 1, t) + 0.35 * Math.sin(t * 9.0) * (1 - t), w, r: w / 0.82, ang });
    }
    // exact joins: first point sits on the terrace, last point is the bough height
    r1[0].y = dy;
    r1[R1_N].y = dy + R1_RISE;
    for (let i = 0; i < R1_N; i++) {
      const a = r1[i], b = r1[i + 1];
      platforms.push(tree({
        kind: 'ramp', id: 'root1-' + i, ax: a.x, az: a.z, bx: b.x, bz: b.z,
        ay: a.y, by: b.y, w: (a.w + b.w) * 0.5, camber: 0.22 * ((a.r + b.r) * 0.5),
      }, 'root1-' + i, 'root'));
    }
    this.spiralTop = r1[R1_N];

    // ---- lower bough (B1): disc at the end of the spiral + short connector
    const B1 = { rad: 43, ang: 0.80 };
    const b1p = polar(B1.rad, B1.ang);
    const b1Y = dy + R1_RISE + 0.55;
    platforms.push(tree({ kind: 'disc', id: 'bough1', x: b1p.x, z: b1p.z, r: 8.0, y: b1Y, dome: 0.9 }, 'bough1', 'bough'));
    // connector from the spiral end to the bough disc
    const connStart = { x: r1[R1_N].x, z: r1[R1_N].z, y: dy + R1_RISE };
    const connEnd = polar(B1.rad - 5.6, B1.ang + 0.02);
    const connEndY = b1Y - 0.9 * Math.pow(5.6 / 8.0, 2);
    const CN = 4;
    this._linkPath = [{ x: connStart.x, z: connStart.z, y: connStart.y }];
    let prevC = connStart;
    for (let i = 1; i <= CN; i++) {
      const t = i / CN;
      const cx = connStart.x + (connEnd.x - connStart.x) * t;
      const cz = connStart.z + (connEnd.z - connStart.z) * t;
      const cy = connStart.y + (connEndY - connStart.y) * t;
      platforms.push(tree({
        kind: 'ramp', id: 'bough1-link-' + i, ax: prevC.x, az: prevC.z, bx: cx, bz: cz,
        ay: prevC.y, by: cy, w: 3.1, camber: 0.5,
      }, 'bough1-link-' + i, 'root'));
      prevC = { x: cx, z: cz, y: cy };
      this._linkPath.push({ x: cx, z: cz, y: cy });
    }

    // ---- the second bough (B2): a climbing limb curling out to the south-west
    const B2 = { rad: 58, ang: 1.95 };
    const b2p = polar(B2.rad, B2.ang);
    const b2Y = b1Y + 18.5;
    platforms.push(tree({ kind: 'disc', id: 'bough2', x: b2p.x, z: b2p.z, r: 7.2, y: b2Y, dome: 0.6 }, 'bough2', 'bough'));
    const C2_N = 12;
    const c2 = [];
    for (let i = 0; i <= C2_N; i++) {
      const t = i / C2_N;
      const ang = B1.ang + (B2.ang - B1.ang) * t;
      const rad = (B1.rad - 2.0) + (B2.rad - (B1.rad - 2.0)) * t;
      const p = polar(rad, ang);
      const w = 2.7 + 0.7 * t;
      c2.push({ x: p.x, z: p.z, y: b1Y + (b2Y - b1Y) * smoothstep(0, 1, t) + 0.25 * Math.sin(t * 6.0) * (1 - t), w, r: w / 0.82 });
    }
    c2[0].y = b1Y; c2[C2_N].y = b2Y;
    this._c2Path = c2;
    for (let i = 0; i < C2_N; i++) {
      const a = c2[i], b = c2[i + 1];
      platforms.push(tree({
        kind: 'ramp', id: 'bough2-' + i, ax: a.x, az: a.z, bx: b.x, bz: b.z,
        ay: a.y, by: b.y, w: (a.w + b.w) * 0.5, camber: 0.22 * ((a.r + b.r) * 0.5),
      }, 'bough2-' + i, 'bough'));
    }

    // ---- the crown perch: highest branch platform, reached on the wing
    const PERCH = { rad: 46, ang: 3.15 };
    const pp = polar(PERCH.rad, PERCH.ang);
    const perchY = G + 108;
    platforms.push(tree({ kind: 'disc', id: 'perch', x: pp.x, z: pp.z, r: 7.6, y: perchY, dome: 0.9 }, 'perch', 'perch'));

    this.platforms = platforms;
    this.r0 = r0;
    this.r1 = r1;
    // the walkable path centre lines (kept for the verification harness)
    this.walkPaths = { r0, r1, link: this._linkPath, c2: this._c2Path };
    this.bough1 = { x: b1p.x, z: b1p.z, y: b1Y, r: 8.0 };
    this.bough2 = { x: b2p.x, z: b2p.z, y: b2Y, r: 7.2 };
    this.perch = { x: pp.x, z: pp.z, y: perchY, r: 7.6 };

    // ---- the trunk as a soft cylinder blocker, four bands tall
    const tr = (rel) => trunkRadius(rel) * 1.04;
    blockers.push({ x: C.x, z: C.z, r: tr(14.5), y0: G - 20, y1: G + 40, id: 'trunk0' });
    blockers.push({ x: C.x, z: C.z, r: tr(46), y0: G + 40, y1: G + 80, id: 'trunk1' });
    blockers.push({ x: C.x, z: C.z, r: tr(100), y0: G + 80, y1: G + 125, id: 'trunk2' });
    blockers.push({ x: C.x, z: C.z, r: tr(140), y0: G + 125, y1: G + 240, id: 'trunk3' });
    this.blockers = blockers;

    // ---- the draughts: one beside the trunk at the sanctuary floor, one on the upper bough
    const u1 = polar(36, 1.93);
    const u1y = field.sample(u1.x, u1.z);
    this.updraftSites = [
      {
        id: 'treeSanctuary', x: u1.x, z: u1.z, baseY: u1y + 0.5,
        radius: 8.0, height: 152, lift: 15.6, colour: 0xffe2a0,
      },
      {
        id: 'treeBough', x: b2p.x, z: b2p.z, baseY: b2Y + 0.35,
        radius: 5.6, height: 74, lift: 15.0, colour: 0xffecb4,
      },
    ];
    this.sanctuaryUpdraft = { x: u1.x, z: u1.z, y: u1y };
  }

  // ------------------------------------------------------------------- trunk
  trunkCols = 44;
  trunkRows = 70;

  _trunkRadius(y) { return trunkRadius(y); }

  _buildTrunk() {
    const cols = this.trunkCols, rows = this.trunkRows;
    const G = this.G;
    const C = GREAT;
    const pos = [], uv = [], col = [], idx = [];
    // a few burls on the trunk: [angle, height, amp, spread]
    const burls = [
      [0.6, 26, 1.8, 0.34], [2.2, 44, 1.5, 0.28], [3.6, 70, 2.0, 0.30],
      [4.9, 33, 1.7, 0.30], [5.7, 95, 1.4, 0.26], [1.5, 108, 1.6, 0.28],
      [3.1, 20, 1.5, 0.26], [0.2, 72, 1.3, 0.24],
    ];
    for (let j = 0; j <= rows; j++) {
      const y = (j / rows) * TRUNK_H;
      const R = trunkRadius(y);
      const twist = y * 0.0105;
      const butt = 0.06 + 0.13 * Math.exp(-y / 26);
      for (let i = 0; i < cols; i++) {
        const th = (i / cols) * TAU;
        // big twisting buttress flutes, then a finer bark ridge, then burls
        const n1 = Math.sin(7 * (th - twist) + 0.9 * Math.sin(y * 0.031) + 0.4);
        const n2 = noise2(Math.cos(th) * 2.2 + twist * 1.4, Math.sin(th) * 2.2 + y * 0.038);
        const fine = 0.020 * Math.sin(21 * (th - twist * 0.6) + y * 0.22);
        let r = R * (1 + butt * (0.60 * n1 + 0.40 * n2 * 1.6) + fine);
        for (const b of burls) {
          let da = th - b[0];
          da = Math.atan2(Math.sin(da), Math.cos(da));
          const dy = (y - b[1]) / 5.5;
          r += b[2] * Math.exp(-(da * da) / (2 * b[3] * b[3]) - dy * dy);
        }
        // hollows: shallow clefts where the bark has split over the centuries
        const cleft = Math.max(0, noise2(th * 1.7 + twist, y * 0.05 + 2.1));
        r -= 0.9 * cleft * cleft;
        const x = C.x + Math.cos(th) * r;
        const z = C.z + Math.sin(th) * r;
        pos.push(x, G + y, z);
        uv.push((i / cols) * 10, y / 16);
        // colour: darker roots, moss creeping up the base and into the flutes
        const shade = 0.70 + 0.30 * smoothstep(0, 30, y);
        const fluteShade = 0.80 + 0.20 * (0.5 + 0.5 * n1);
        const baseV = shade * fluteShade;
        const mn = noise2(th * 2.1 + 7.3, y * 0.052);
        const moss = clamp(smoothstep(0.05, 0.70, mn) * smoothstep(85, 6, y) * 0.8
          + smoothstep(0.35, 0.8, mn) * 0.18, 0, 0.85);
        col.push(
          (baseV * (1 - moss) + 0.55 * moss),
          (baseV * (1 - moss) + 0.73 * moss),
          (baseV * (1 - moss) + 0.40 * moss)
        );
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * cols + i;
        const b = j * cols + ((i + 1) % cols);
        const c = (j + 1) * cols + i;
        const d = (j + 1) * cols + ((i + 1) % cols);
        idx.push(a, c, b, b, c, d);
      }
    }
    // cap over the cut top (hidden under the crown)
    const topBase = pos.length / 3;
    for (let i = 0; i < cols; i++) {
      const th = (i / cols) * TAU;
      pos.push(C.x + Math.cos(th) * 13.8, G + TRUNK_H, C.z + Math.sin(th) * 13.8);
      uv.push((i / cols) * 10, TRUNK_H / 16);
      col.push(0.7, 0.7, 0.7);
    }
    const cIdx = topBase + cols;
    pos.push(C.x, G + TRUNK_H + 1.2, C.z); uv.push(0.5, TRUNK_H / 16); col.push(0.65, 0.65, 0.65);
    for (let i = 0; i < cols; i++) idx.push(topBase + i, topBase + ((i + 1) % cols), cIdx);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.trunkMesh = new THREE.Mesh(g, this.barkMat);
    this.trunkMesh.castShadow = true;
    this.trunkMesh.receiveShadow = true;
    this.root.add(this.trunkMesh);

    // burls as one instanced set of lumpy knots
    const bg = weathered(new THREE.IcosahedronGeometry(1, 2), 0.22, 1.1, 4.1);
    this.burlMesh = new THREE.InstancedMesh(bg, this.burlMat, burls.length);
    for (let i = 0; i < burls.length; i++) {
      const [ang, y, amp] = burls[i];
      const R = trunkRadius(y);
      const x = C.x + Math.cos(ang) * (R * 1.01), z = C.z + Math.sin(ang) * (R * 1.01);
      this._e.set(0, -ang, 0);
      this._q.setFromEuler(this._e);
      this._v.set(x, G + y, z);
      this._m.compose(this._v, this._q, new THREE.Vector3(amp * 2.1, amp * 2.6, amp * 1.5));
      this.burlMesh.setMatrixAt(i, this._m);
    }
    this.burlMesh.castShadow = true;
    this.burlMesh.receiveShadow = true;
    this.burlMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.burlMesh);
  }

  // -------------------------------------------------------------- root skirt
  _buildSkirt() {
    const cols = 64, rows = 12;
    const C = GREAT, G = this.G, ty = this.terraceY;
    const pos = [], uv = [], col = [], idx = [];
    // root lobes give the skirt big buttress shoulders aligned with the roots
    const lobeAngles = [0.12, 1.25, 1.85, 2.45, 3.05, 3.65, 4.25, 4.85, 5.45, 6.05, 6.55];
    const lobeAt = (th) => {
      let s = 0;
      for (const a of lobeAngles) {
        let da = th - a; da = Math.atan2(Math.sin(da), Math.cos(da));
        s = Math.max(s, Math.exp(-(da * da) / (2 * 0.12 * 0.12)));
      }
      return s;
    };
    for (let i = 0; i < cols; i++) {
      const th = (i / cols) * TAU;
      const lobe = lobeAt(th);
      const Rout = 42 + 6.5 * lobe + 3.5 * noise2(Math.cos(th) * 2.4 + 4.1, Math.sin(th) * 2.4 - 2.2);
      const po = polar(Rout, th);
      const gOut = this.field.sample(po.x, po.z);
      const endY = Math.min(ty - 4, gOut);
      const rFlat = 31.0;
      for (let k = 0; k <= rows; k++) {
        const t = k / rows;
        let r, y;
        if (t <= 0.55) {
          const u = t / 0.55;
          r = 22.0 + (rFlat - 22.0) * u;
          y = ty - 0.12 - 0.05 * u + 0.16 * noise2(Math.cos(th) * 5 + 2.2, r * 0.21) * (0.4 + 0.6 * u);
        } else {
          const u = (t - 0.55) / 0.45;
          r = rFlat + (Rout - rFlat) * u;
          y = (ty - 0.2) + (endY - (ty - 0.2)) * Math.pow(u, 1.35)
            + 0.9 * u * (1 - u) * noise2(th * 3.1 + 6.2, r * 0.18) * (1 + 1.4 * lobe);
        }
        // buttress lobes bulge the radius out
        const rr = r * (1 + 0.055 * lobe * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        const x = C.x + Math.cos(th) * rr;
        const z = C.z + Math.sin(th) * rr;
        pos.push(x, y, z);
        uv.push((i / cols) * 14, r / 9);
        // bark shading, moss on the flat shoulder and the toe
        const top = 1 - smoothstep(0.0, 0.62, t);
        const mn = noise2(th * 3.3 + 1.7, r * 0.15);
        const moss = clamp((top * 0.55 + (1 - top) * 0.30) * (0.4 + 0.8 * (mn * 0.5 + 0.5)), 0, 0.8);
        const v = 0.72 + 0.24 * top;
        col.push(v * (1 - moss) + 0.52 * moss, v * (1 - moss) + 0.72 * moss, v * (1 - moss) + 0.38 * moss);
      }
    }
    const stride = rows + 1;
    for (let i = 0; i < cols; i++) {
      for (let k = 0; k < rows; k++) {
        const a = i * stride + k;
        const b = ((i + 1) % cols) * stride + k;
        const c = i * stride + k + 1;
        const d = ((i + 1) % cols) * stride + k + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.barkMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.root.add(mesh);
    this.skirtMesh = mesh;
  }

  // ------------------------------------------------------------------- roots
  _buildRoots() {
    const C = GREAT, G = this.G, field = this.field, ty = this.terraceY;
    const acc = new TubeAcc();
    const rng = mulberry32(7781);

    const walkWay = (pts) => {
      // pts: {x,z,y(top),r} -> centre points so the tube's top surface is y
      const centers = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const tx = b.x - a.x, tz = b.z - a.z;
        const tl = Math.hypot(tx, tz) || 1;
        const ty2 = (b.y - a.y) / tl;
        const upNy = Math.sqrt(Math.max(0.55, 1 - ty2 * ty2));
        centers.push(new THREE.Vector3(pts[i].x, pts[i].y - pts[i].r * upNy, pts[i].z));
      }
      return centers;
    };

    // ---- walkable roots: the approach and the spiral (bough ramps too)
    const addWalk = (pts, opts) => {
      const centers = walkWay(pts);
      acc.add(centers, pts.map((p) => p.r), { radial: 12, ridge: 0.045, ribs: 6, moss: 0.5, ...opts });
    };
    addWalk(this.r0, { seed: 1.3, uRep: 2, vScale: 8, step: 2.4 });
    addWalk(this.r1, { seed: 2.9, radial: 10, uRep: 2, vScale: 7, step: 2.6 });
    // bough1 connector (mirrors _layout)
    const cStart = this.r1[this.r1.length - 1];
    const linkPts = [];
    {
      const B1 = { rad: 43, ang: 0.80 };
      const connEnd = polar(B1.rad - 5.6, B1.ang + 0.02);
      const connEndY = this.bough1.y - 0.9 * Math.pow(5.6 / 8.0, 2);
      const CS = { x: cStart.x, z: cStart.z, y: this.r1[this.r1.length - 1].y + 0 };
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        linkPts.push({
          x: CS.x + (connEnd.x - CS.x) * t, z: CS.z + (connEnd.z - CS.z) * t,
          y: cStart.y + (connEndY - cStart.y) * t, r: 3.1 / 0.82,
        });
      }
      addWalk(linkPts, { seed: 4.2, radial: 10, uRep: 2, vScale: 6, step: 2.2 });
    }
    // bough2 limb (mirrors _layout)
    {
      const B1 = { rad: 43, ang: 0.80 }, B2 = { rad: 58, ang: 1.95 };
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const ang = B1.ang + (B2.ang - B1.ang) * t;
        const rad = (B1.rad - 2.0) + (B2.rad - (B1.rad - 2.0)) * t;
        const p = polar(rad, ang);
        const w = 2.7 + 0.7 * t;
        pts.push({
          x: p.x, z: p.z,
          y: this.bough1.y + (this.bough2.y - this.bough1.y) * smoothstep(0, 1, t)
            + 0.25 * Math.sin(t * 6.0) * (1 - t),
          r: w / 0.82,
        });
      }
      pts[0].y = this.bough1.y; pts[12].y = this.bough2.y;
      addWalk(pts, { seed: 5.6, radial: 12, uRep: 2, vScale: 7, step: 2.4 });
    }

    // ---- the crown boughs the root builder also carries (decor, no collision)
    const boughDefs = [
      { ang: 0.30, y0: 132, len: 62, rise: 58 }, { ang: 1.15, y0: 124, len: 70, rise: 64 },
      { ang: 2.00, y0: 138, len: 58, rise: 52 }, { ang: 2.85, y0: 128, len: 66, rise: 70 },
      { ang: 3.70, y0: 122, len: 74, rise: 62 }, { ang: 4.55, y0: 136, len: 60, rise: 56 },
      { ang: 5.40, y0: 126, len: 68, rise: 66 }, { ang: 6.10, y0: 142, len: 46, rise: 44 },
    ];
    this.boughTips = [];
    for (let bi = 0; bi < boughDefs.length; bi++) {
      const b = boughDefs[bi];
      const pts = [], radii = [];
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const rad = 11 + b.len * Math.pow(t, 0.92);
        const ang = b.ang + 0.16 * Math.sin(t * 2.4 + bi);
        const yy = G + b.y0 + b.rise * Math.pow(t, 1.25) + 3.0 * Math.sin(t * 3.0 + bi * 1.7) * t;
        const p = polar(rad, ang);
        pts.push(new THREE.Vector3(p.x, yy, p.z));
        radii.push(4.6 * Math.pow(1 - t, 0.8) + 0.9);
      }
      acc.add(pts, radii, { radial: 9, ridge: 0.05, ribs: 5, moss: 0.35, seed: 10 + bi, uRep: 2, vScale: 7, step: 2.8 });
      this.boughTips.push({ pts, ang: b.ang, end: pts[n] });
    }
    // the perch branch: a limb reaching out west for the crown perch platform
    {
      const pr = this.perch;
      const pts = [], radii = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const rad = 12 + 34 * t;
        const ang = 3.15 + 0.10 * Math.sin(t * 2.6);
        const yy = G + 132 + (pr.y - (G + 132)) * Math.pow(t, 1.1);
        const p = polar(rad, ang);
        pts.push(new THREE.Vector3(p.x, yy, p.z));
        radii.push(4.0 * Math.pow(1 - t, 0.8) + 1.2);
      }
      acc.add(pts, radii, { radial: 9, ridge: 0.05, ribs: 5, moss: 0.4, seed: 31, uRep: 2, vScale: 7, step: 2.8 });
    }

    // ---- great roots crawling out from the trunk and down the hillsides
    const rootDefs = [
      { ang: 0.12, len: 88, r0: 6.4, arch: 5 }, { ang: 1.25, len: 80, r0: 6.8, arch: 7 },
      { ang: 1.85, len: 66, r0: 5.6, arch: 9 }, { ang: 2.45, len: 78, r0: 6.6, arch: 6 },
      { ang: 3.05, len: 72, r0: 6.0, arch: 8 }, { ang: 3.65, len: 84, r0: 6.8, arch: 5 },
      { ang: 4.25, len: 76, r0: 6.0, arch: 7 }, { ang: 4.85, len: 70, r0: 5.8, arch: 4 },
      { ang: 5.45, len: 82, r0: 6.2, arch: 6 }, { ang: 6.05, len: 74, r0: 6.4, arch: 7 },
      { ang: 6.55, len: 70, r0: 5.8, arch: 6 },
    ];
    this.rootDefs = rootDefs;
    for (let ri = 0; ri < rootDefs.length; ri++) {
      const rd = rootDefs[ri];
      const pts = [], radii = [];
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const rad = 17 + rd.len * Math.pow(t, 0.94);
        const ang = rd.ang + 0.22 * Math.sin(t * 3.4 + ri * 1.3) * t + 0.10 * Math.sin(t * 7.1 + ri);
        const p = polar(rad, ang);
        const terr = field.sample(p.x, p.z);
        // the root leaves the trunk high on the skirt, dives to the ground, then
        // arches and undulates along the land and over the cliff edges
        const attach = Math.max(terr + 4, ty + 1.0 - 6.0 * t);
        const groundFollow = terr + 0.55 * (radii[0] || rd.r0);
        const d = (1 - smoothstep(0, 0.34, t));
        const baseH = groundFollow * (1 - d) + attach * d;
        const arch = rd.arch * Math.pow(Math.sin(Math.PI * clamp((t - 0.30) / 0.62, 0, 1)), 1.6)
          * (0.55 + 0.6 * (noise2(rd.ang * 3 + t * 2.1, ri * 1.7) * 0.5 + 0.5));
        const dive = -3.0 * smoothstep(0.92, 1.0, t);
        const yy = baseH + arch + dive;
        pts.push(new THREE.Vector3(p.x, yy, p.z));
        const rr = rd.r0 * Math.pow(1 - t, 0.62) + 0.75 + 0.5 * Math.sin(t * 9 + ri) * t;
        radii.push(Math.max(0.55, rr));
      }
      acc.add(pts, radii, { radial: 10, ridge: 0.06, ribs: 6, moss: 0.6, seed: 20 + ri, uRep: 2, vScale: 8, step: 2.6 });
      // side rootlets branching off near the ground
      for (let s = 0; s < 2; s++) {
        const tt = 0.35 + rng() * 0.4;
        const base = this._samplePt(pts, tt);
        const dir = 0.7 + (rng() - 0.5) * 1.4 + (s ? Math.PI * 0.6 : -Math.PI * 0.55);
        const L = 8 + rng() * 12;
        const rp = [base.clone()], rr = [1.2 * (1 - tt) + 0.5];
        for (let k = 1; k <= 4; k++) {
          const u = k / 4;
          const x = base.x + Math.cos(rd.ang + dir) * L * u + Math.cos(rd.ang + dir + 1.2) * 2.5 * Math.sin(u * 3 + s);
          const z = base.z + Math.sin(rd.ang + dir) * L * u + Math.sin(rd.ang + dir + 1.2) * 2.5 * Math.sin(u * 3 + s);
          const gy = field.sample(x, z);
          const y = Math.max(gy + 0.25, base.y + (gy - base.y) * u - 1.2 * Math.sin(Math.PI * u));
          rp.push(new THREE.Vector3(x, y, z));
          rr.push(Math.max(0.18, rr[0] * (1 - u) + 0.16));
        }
        acc.add(rp, rr, { radial: 6, ridge: 0.04, ribs: 4, moss: 0.45, seed: 40 + ri * 3 + s, uRep: 1, vScale: 5, step: 2.2 });
      }
    }
    const rootGeo = acc.build();
    this.rootsMesh = new THREE.Mesh(rootGeo, this.barkMat);
    this.rootsMesh.castShadow = true;
    this.rootsMesh.receiveShadow = true;
    this.root.add(this.rootsMesh);

    // a stub branch under the crown perch so the disc rests on wood
    const pr = this.perch;
    const stubAcc = new TubeAcc();
    stubAcc.add([
      new THREE.Vector3(pr.x + 6, pr.y - 6.8, pr.z), new THREE.Vector3(pr.x + 2, pr.y - 6.2, pr.z + 0.3),
      new THREE.Vector3(pr.x - 5, pr.y - 6.6, pr.z - 0.5), new THREE.Vector3(pr.x - 10, pr.y - 9.5, pr.z - 1.2),
    ], [5.6, 5.0, 4.4, 2.6], { radial: 10, ridge: 0.05, ribs: 5, moss: 0.45, seed: 51, uRep: 2, vScale: 7, step: 2.4 });
    const stub = new THREE.Mesh(stubAcc.build(), this.barkMat);
    stub.castShadow = true; stub.receiveShadow = true;
    this.root.add(stub);
    // a matching stub under bough1 and bough2 so their discs sit on a limb
    const limbAcc = new TubeAcc();
    const b1 = this.bough1, b2 = this.bough2;
    const limbLine = (b, ang) => {
      const pts = [], radii = [];
      const endRad = Math.hypot(b.x - C.x, b.z - C.z) - 6;
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const rad = 14 + (endRad - 14) * t;
        const p = polar(rad, ang + 0.10 * Math.sin(t * 2.5));
        // the limb grows out of the trunk a little below the bough, not from high above it
        const yStart = b.y - 15;
        const yEnd = b.y - 4.2;
        pts.push(new THREE.Vector3(p.x, yStart + (yEnd - yStart) * Math.pow(t, 1.15), p.z));
        radii.push(4.6 * (1 - t) + 2.0);
      }
      // extend a little past the disc as a broken bough tip
      pts.push(new THREE.Vector3(b.x + Math.cos(ang) * 11, b.y - 4.6, b.z + Math.sin(ang) * 11));
      radii.push(1.4);
      limbAcc.add(pts, radii, { radial: 10, ridge: 0.05, ribs: 5, moss: 0.4, seed: 60 + ang, uRep: 2, vScale: 7, step: 2.6 });
    };
    limbLine(b1, 0.80);
    limbLine(b2, 1.95);
    const limbs = new THREE.Mesh(limbAcc.build(), this.barkMat);
    limbs.castShadow = true; limbs.receiveShadow = true;
    this.root.add(limbs);

    // the visible tops of the bough discs: solid mossy knots the mage stands on
    this._buildPad(b1.x, b1.z, b1.y, b1.r, 0.9, 3.1);
    this._buildPad(b2.x, b2.z, b2.y, b2.r, 0.6, 7.4);
    this._buildPad(this.perch.x, this.perch.z, this.perch.y, this.perch.r, 0.9, 11.7);
  }

  _samplePt(pts, t) {
    const f = clamp(t, 0, 1) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    return pts[i].clone().lerp(pts[i + 1], f - i);
  }

  // a solid, mossy bough pad: the visible top of a disc platform. The top surface
  // follows the same dome the physics reads (y - dome*(r/R)^2) so the mage's feet
  // rest on wood, not on air.
  _buildPad(x, z, y, r, dome, seed) {
    const cols = 30;
    const rows = 10;
    const pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;             // 0 = crown of the pad, 1 = underside
      for (let i = 0; i < cols; i++) {
        const th = (i / cols) * TAU;
        let rr, yy;
        if (t <= 0.52) {
          const u = t / 0.52;
          rr = u * r;
          yy = -dome * u * u;
        } else if (t <= 0.72) {
          const u = (t - 0.52) / 0.20;
          rr = r + 0.5 * u;
          yy = -dome - 0.9 * u;
        } else {
          const u = (t - 0.72) / 0.28;
          rr = (r + 0.5) * (1 - 0.55 * u * u);
          yy = -dome - 0.9 - 3.2 * u;
        }
        const rim = t > 0.45 ? 1 + 0.06 * noise2(Math.cos(th) * 3.1 + seed, Math.sin(th) * 3.1 - seed) * Math.min(1, (t - 0.45) * 4) : 1;
        pos.push(x + Math.cos(th) * rr * rim, y + yy, z + Math.sin(th) * rr * rim);
        uv.push((i / cols) * 6, rr / 5 + t * 0.4);
        const mossTop = clamp(smoothstep(0.62, 0.15, t) * (0.45 + 0.7 * (noise2(Math.cos(th) * 2.2 + seed, Math.sin(th) * 2.2) * 0.5 + 0.5)), 0, 0.75);
        const v = 0.78 + 0.16 * Math.cos(t * 3.1);
        col.push(v * (1 - mossTop) + 0.55 * mossTop, v * (1 - mossTop) + 0.74 * mossTop, v * (1 - mossTop) + 0.40 * mossTop);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * cols + i;
        const b = j * cols + ((i + 1) % cols);
        const c = (j + 1) * cols + i;
        const d = (j + 1) * cols + ((i + 1) % cols);
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.barkMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  // ------------------------------------------------------------------- crown
  _buildCrown() {
    // foliage positions along the boughs, around the trunk top and over the dome
    const rng = mulberry32(5151);
    const G = this.G;
    const C = GREAT;
    const clusters = [];
    // around the trunk top
    for (let i = 0; i < 26; i++) {
      const a = rng() * TAU, r = 4 + rng() * 24;
      clusters.push({
        x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r,
        y: G + 152 + rng() * 24, s: 8 + rng() * 7, v: i % 3,
      });
    }
    // along each bough: the outer two thirds carry the leaf masses
    for (let bi = 0; bi < this.boughTips.length; bi++) {
      const tip = this.boughTips[bi];
      for (let k = 0; k < 9; k++) {
        const t = 0.38 + rng() * 0.62;
        const p = this._samplePt(tip.pts, t);
        const side = (rng() - 0.5) * 14;
        const ang = tip.ang + Math.PI * 0.5;
        clusters.push({
          x: p.x + Math.cos(ang) * side + (rng() - 0.5) * 5,
          z: p.z + Math.sin(ang) * side + (rng() - 0.5) * 5,
          y: p.y + 2 + rng() * 11,
          s: 8 + rng() * 8.5 * (0.6 + 0.5 * t), v: Math.floor(rng() * 3),
        });
      }
      // a crown tuft at the tip
      const end = tip.end;
      clusters.push({ x: end.x, z: end.z, y: end.y + 3, s: 10 + rng() * 6, v: bi % 3 });
    }
    // the crowning dome over the whole top
    for (let i = 0; i < 68; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 64;
      const dome = 1 - Math.pow(r / 68, 1.7);
      clusters.push({
        x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r,
        y: G + 184 + dome * 44 + (rng() - 0.5) * 10,
        s: 8.5 + rng() * 9, v: Math.floor(rng() * 3),
      });
    }
    // a ring of lower hanging masses under the dome edge
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU + rng() * 0.2;
      const r = 44 + rng() * 28;
      clusters.push({
        x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r,
        y: G + 148 + rng() * 36, s: 7 + rng() * 7, v: Math.floor(rng() * 3),
      });
    }
    // biggest first so a lower tier keeps the silhouette
    clusters.sort((a, b) => b.s - a.s);
    this.clusters = clusters;

    // blossom / aether-fruit spots inside the crown
    const blossoms = [];
    for (let i = 0; i < 90; i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * 58;
      blossoms.push({
        x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r,
        y: G + 150 + rng() * 72, s: 0.55 + rng() * 0.95,
      });
    }
    this.blossomSpots = blossoms;
  }

  _buildFoliageInstances() {
    const blob = leafBlobGeometry(2.3);
    const cols = [0x4d7233, 0x60883a, 0xa0944c];
    this.foliageMats = cols.map((c) => applyPbr(new THREE.MeshStandardMaterial({
      color: new THREE.Color(c), vertexColors: true, roughness: 0.86, metalness: 0.0,
      emissive: new THREE.Color(0x2a3a18), emissiveIntensity: 0.10,
    }), 'leaf', { normal: 1.2 }));
    const counts = [0, 0, 0];
    for (const c of this.clusters) counts[c.v]++;
    this.foliageMeshes = this.foliageMats.map((mat, v) => {
      const m = new THREE.InstancedMesh(blob, mat, Math.max(1, counts[v]));
      m.castShadow = false; m.receiveShadow = true;
      return m;
    });
    const idx = [0, 0, 0];
    const tint = new THREE.Color();
    for (let i = 0; i < this.clusters.length; i++) {
      const c = this.clusters[i];
      const k = idx[c.v]++;
      const rng = mulberry32(1000 + i * 17);
      this._e.set(rng() * 0.6 - 0.3, rng() * TAU, rng() * 0.6 - 0.3);
      this._q.setFromEuler(this._e);
      this._v.set(c.x, c.y, c.z);
      this._m.compose(this._v, this._q, new THREE.Vector3(c.s * 1.18, c.s * 0.86, c.s * 1.05));
      this.foliageMeshes[c.v].setMatrixAt(k, this._m);
      const shade = 0.82 + 0.36 * rng();
      tint.setRGB(shade, shade * (0.95 + 0.10 * rng()), shade * 0.92);
      this.foliageMeshes[c.v].setColorAt(k, tint);
    }
    this.foliageCounts = counts;
    this.foliageMeshes.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      this.root.add(m);
    });

    // glowing blossoms
    const bgeo = new THREE.OctahedronGeometry(1, 0);
    this.blossomMat = new THREE.MeshStandardMaterial({
      color: 0xffe6a8, emissive: 0xffc45e, emissiveIntensity: 1.0, roughness: 0.3, metalness: 0.1,
    });
    this.blossomMesh = new THREE.InstancedMesh(bgeo, this.blossomMat, this.blossomSpots.length);
    for (let i = 0; i < this.blossomSpots.length; i++) {
      const b = this.blossomSpots[i];
      this._e.set(i * 0.7, i * 1.3, i * 0.4);
      this._q.setFromEuler(this._e);
      this._v.set(b.x, b.y, b.z);
      this._m.compose(this._v, this._q, new THREE.Vector3(b.s, b.s * 1.25, b.s));
      this.blossomMesh.setMatrixAt(i, this._m);
    }
    this.blossomMesh.instanceMatrix.needsUpdate = true;
    this.blossomMesh.frustumCulled = true;
    this.root.add(this.blossomMesh);
  }

  // ------------------------------------------------------------- sanctuary
  _buildSanctuary() {
    const C = GREAT, G = this.G, ty = this.terraceY, field = this.field;
    const rng = mulberry32(9153);

    // the rune ring inlaid on the root terrace
    const ringGeo = ringRibbon(22.3, 30.4, 112, ty + 0.085);
    this.runeRing = new THREE.Mesh(ringGeo, this.runeMat);
    this.runeRing.renderOrder = 3;
    this.root.add(this.runeRing);
    // a thin inner guide ring
    this.runeMat2 = this.runeMat.clone();
    this.runeMat2.map = null;
    this.runeMat2.color = new THREE.Color(0xffe0a0);
    this.runeMat2.opacity = 0.22;
    const inner = new THREE.Mesh(ringRibbon(21.6, 21.95, 96, ty + 0.09), this.runeMat2);
    inner.renderOrder = 3;
    this.root.add(inner);
    this.innerRing = inner;

    // the light the ring throws on the terrace floor: a warm halo that grows at dusk
    this.glowTex = radialGlowTexture(128);
    this.haloMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: 0xffcf86, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.floorHalo = new THREE.Mesh(new THREE.CircleGeometry(37.5, 48), this.haloMat);
    this.floorHalo.rotation.x = -Math.PI / 2;
    this.floorHalo.position.set(C.x, ty - 0.02, C.z);
    this.floorHalo.renderOrder = 2;
    this.root.add(this.floorHalo);
    this.haloMeshes = [];

    // standing stones on the terrace ring, each with a glowing rune column
    const stones = [];
    const stoneAngles = [];
    for (let i = 0; i < 8; i++) stoneAngles.push(1.07 + 0.82 + (i / 8) * (TAU - 1.64));
    // keep the approach and the spiral start clear of stones
    for (const a of [1.07, 1.07 + TAU / 20, 1.07 - TAU / 20]) {
      for (let i = stoneAngles.length - 1; i >= 0; i--) {
        const da = Math.atan2(Math.sin(stoneAngles[i] - a), Math.cos(stoneAngles[i] - a));
        if (Math.abs(da) < 0.28) stoneAngles.splice(i, 1);
      }
    }
    const geo = new THREE.CylinderGeometry(0.52, 0.95, 1, 7, 4, false);
    this.stoneGroup = new THREE.Group();
    this.stoneGroup.name = 'sanctuaryStones';
    for (const a of stoneAngles) {
      const p = polar(30.6, a);
      const h = 3.0 + rng() * 1.6;
      const m = new THREE.Mesh(weathered(geo.clone(), 0.12, 0.9, a * 3.1), this.stoneMat);
      m.scale.set(0.9 + rng() * 0.3, h, 0.9 + rng() * 0.3);
      m.position.set(p.x, ty + h * 0.5 - 0.15, p.z);
      m.rotation.y = rng() * TAU;
      m.rotation.z = (rng() - 0.5) * 0.12;
      m.castShadow = true; m.receiveShadow = true;
      this.stoneGroup.add(m);
      // rune column on the inward face
      const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, h * 0.62), this.glyphMat);
      gp.position.set(p.x - Math.cos(a) * 0.82, ty + h * 0.55, p.z - Math.sin(a) * 0.82);
      gp.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
      gp.renderOrder = 4;
      this.stoneGroup.add(gp);
      stones.push({ x: p.x, z: p.z, y: ty + h * 0.6, light: true });
    }

    // the gate: two tall stones flanking the foot of the approach root
    const r0 = this.r0;
    const g0 = r0[0], g1 = r0[1];
    let tx = g1.x - g0.x, tz = g1.z - g0.z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const px = -tz, pz = tx;
    this.gateStones = [];
    for (const s of [-1, 1]) {
      const gx = g0.x + px * 5.4 * s - tx * 1.2, gz = g0.z + pz * 5.4 * s - tz * 1.2;
      const gy = field.sample(gx, gz);
      const h = s < 0 ? 5.6 : 4.9;
      const m = new THREE.Mesh(weathered(geo.clone(), 0.14, 0.8, s * 2.3 + 4), this.stoneMat);
      m.scale.set(1.4, h, 1.4);
      m.position.set(gx, gy + h * 0.5 - 0.35, gz);
      m.rotation.y = Math.atan2(tx, tz) + s * 0.2;
      m.rotation.z = s * 0.07;
      m.castShadow = true; m.receiveShadow = true;
      this.stoneGroup.add(m);
      const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.8, h * 0.6), this.glyphMat);
      const face = s > 0 ? 1 : -1;
      gp.position.set(gx - px * 1.05 * face, gy + h * 0.55, gz - pz * 1.05 * face);
      gp.rotation.y = Math.atan2(-px * face, -pz * face);
      gp.renderOrder = 4;
      this.stoneGroup.add(gp);
      this.gateStones.push({ x: gx, z: gz, y: gy + h * 0.6 });
      stones.push({ x: gx, z: gz, y: gy + h * 0.6, light: true });
    }
    // a low lintel-ish stone between the gate stones, half sunk
    const lint = new THREE.Mesh(weathered(new THREE.BoxGeometry(2.6, 0.8, 0.9), 0.08, 0.8, 9.1), this.stoneMat);
    lint.position.set(g0.x - tx * 1.2 + px * 0.4, field.sample(g0.x - tx * 1.2, g0.z - tz * 1.2) + 0.25, g0.z - tz * 1.2 + pz * 0.4);
    lint.rotation.y = Math.atan2(tx, tz) + 0.15;
    lint.castShadow = true; lint.receiveShadow = true;
    this.stoneGroup.add(lint);

    this.root.add(this.stoneGroup);
    this.lightStones = stones;

    // glowing aether crystals tucked among the roots on the terrace
    const cgeo = new THREE.OctahedronGeometry(1, 0);
    this.crystalMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xfff1c4, emissive: 0xffc766, emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.1,
    }), 'crystal', { normal: 1.4 });
    if (this.crystalMat.map) this.crystalMat.emissiveMap = this.crystalMat.map;
    const spots = [];
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      const r = 23.4 + rng() * 6.4;
      const p = polar(r, a);
      spots.push({
        x: p.x, z: p.z, y: ty + 0.25 + rng() * 0.75,
        s: 0.22 + rng() * 0.42, rot: rng() * TAU, tilt: rng() * 0.8 - 0.4,
      });
    }
    // a few at the gate, on the ground
    for (let i = 0; i < 8; i++) {
      const gx = g0.x + px * (rng() - 0.5) * 12 + tx * rng() * 6;
      const gz = g0.z + pz * (rng() - 0.5) * 12 + tz * rng() * 6;
      spots.push({
        x: gx, z: gz, y: field.sample(gx, gz) + 0.15 + rng() * 0.3,
        s: 0.2 + rng() * 0.35, rot: rng() * TAU, tilt: rng() * 0.8 - 0.4,
      });
    }
    this.crystalSpots = spots;
    this.crystalMesh = new THREE.InstancedMesh(cgeo, this.crystalMat, spots.length);
    for (let i = 0; i < spots.length; i++) {
      const c = spots[i];
      this._e.set(c.tilt, c.rot, c.tilt * 0.6);
      this._q.setFromEuler(this._e);
      this._v.set(c.x, c.y, c.z);
      this._m.compose(this._v, this._q, new THREE.Vector3(c.s, c.s * 1.7, c.s));
      this.crystalMesh.setMatrixAt(i, this._m);
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    this.root.add(this.crystalMesh);

    // on the crown perch: a small stone plinth holding a seed of the World Tree
    const pr = this.perch;
    const plinth = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.9, 1.3, 1.2, 9, 2), 0.1, 0.8, 5.5), this.stoneMat);
    plinth.position.set(pr.x + 1.5, pr.y + 0.35, pr.z - 0.8);
    plinth.castShadow = true; plinth.receiveShadow = true;
    this.root.add(plinth);
    this.seedMat = new THREE.MeshStandardMaterial({
      color: 0xfff4cf, emissive: 0xffcf72, emissiveIntensity: 1.7, roughness: 0.22, metalness: 0.1,
    });
    const seed = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), this.seedMat);
    seed.position.set(pr.x + 1.5, pr.y + 2.35, pr.z - 0.8);
    seed.scale.set(1, 1.45, 1);
    this.root.add(seed);
    this.seed = seed;

    // the small trunk-side stone bowl at the sanctuary updraft
    const u = this.sanctuaryUpdraft;
    const bowl = new THREE.Mesh(weathered(new THREE.CylinderGeometry(2.0, 2.7, 0.9, 12, 2), 0.1, 0.7, 8.8), this.stoneMat);
    bowl.position.set(u.x, u.y, u.z);
    bowl.castShadow = true; bowl.receiveShadow = true;
    this.root.add(bowl);
    this.bowlGlow = new THREE.Mesh(
      new THREE.CircleGeometry(1.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    this.bowlGlow.rotation.x = -Math.PI / 2;
    this.bowlGlow.position.set(u.x, u.y + 0.48, u.z);
    this.root.add(this.bowlGlow);

    // small pools of rune light on the ground at the gate and around the seed on the perch
    const pool = (x, y, z, rad) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(rad, 24), this.haloMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.renderOrder = 2;
      this.root.add(m);
      this.haloMeshes.push(m);
    };
    for (const gs of this.gateStones) pool(gs.x, this.field.sample(gs.x, gs.z) + 0.16, gs.z, 6.0);
    pool(pr.x + 1.5, pr.y + 0.07, pr.z - 0.8, 4.6);

    // nodes on the ring where the pool of real point lights sits (they follow the mage)
    this.lightNodes = [];
    for (let k = 0; k < 8; k++) {
      const a = 1.07 + (k / 8) * TAU;
      const p = polar(25.5, a);
      this.lightNodes.push({ x: p.x, z: p.z, y: ty + 1.7 });
    }
  }

  // ----------------------------------------------------------- light shafts
  _buildShafts() {
    const C = GREAT, G = this.G, ty = this.terraceY;
    const defs = [
      { ang: 0.25, rad: 27, top: 168 }, { ang: 1.35, rad: 24, top: 162 },
      { ang: 2.35, rad: 29, top: 176 }, { ang: 3.55, rad: 25, top: 170 },
      { ang: 4.75, rad: 28, top: 164 }, { ang: 5.75, rad: 23, top: 172 },
    ];
    this.shaftUniforms = { uTime: { value: 0 }, uStrength: { value: 0.3 }, uColor: { value: new THREE.Color(0xffe8b4) } };
    this.poolUniforms = { uPower: { value: 0.3 }, uColor: { value: new THREE.Color(0xffdf9a) } };
    this.shafts = [];
    const posCenter = new THREE.Vector3(), posTop = new THREE.Vector3(), dir = new THREE.Vector3();
    const poolGeo = new THREE.CircleGeometry(1, 24);
    poolGeo.rotateX(-Math.PI / 2);
    this.shaftPools = new THREE.InstancedMesh(poolGeo, new THREE.ShaderMaterial({
      vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, uniforms: this.poolUniforms,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }), defs.length);
    this.shaftPools.renderOrder = 3;
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      const bp = polar(d.rad, d.ang);
      const by = ty + 0.05;
      const tp = polar(d.rad - 6.5, d.ang + 0.04);
      posCenter.set(bp.x, by, bp.z);
      posTop.set(tp.x, G + d.top, tp.z);
      dir.copy(posTop).sub(posCenter);
      const len = dir.length();
      dir.normalize();
      const geo = new THREE.CylinderGeometry(4.4 + (i % 3) * 1.3, 2.4 + (i % 2) * 0.8, 1, 14, 1, true);
      geo.translate(0, 0.5, 0);
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG,
        uniforms: { uColor: this.shaftUniforms.uColor, uTime: this.shaftUniforms.uTime, uStrength: this.shaftUniforms.uStrength },
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(posCenter);
      this._q.setFromUnitVectors(this._up, dir);
      mesh.quaternion.copy(this._q);
      mesh.scale.set(1, len, 1);
      mesh.renderOrder = 5;
      mesh.frustumCulled = false;
      this.shafts.push(mesh);
      this.root.add(mesh);
      // the pool of light where the shaft meets the terrace / ground
      this._e.set(0, d.ang, 0);
      this._q.setFromEuler(this._e);
      this._v.set(bp.x, Math.max(by + 0.1, this.field.sample(bp.x, bp.z) + 0.14), bp.z);
      this._m.compose(this._v, this._q, new THREE.Vector3(4.2 + (i % 3) * 1.1, 1, 4.2 + (i % 3) * 1.1));
      this.shaftPools.setMatrixAt(i, this._m);
    }
    this.shaftPools.instanceMatrix.needsUpdate = true;
    this.root.add(this.shaftPools);
  }

  // --------------------------------------------------------- golden leaves
  _buildLeaves() {
    const max = TIER.high.leaves;
    const rng = mulberry32(314159);
    const pos = new Float32Array(max * 3);
    const col = new Float32Array(max * 3);
    const size = new Float32Array(max);
    const phase = new Float32Array(max);
    const speed = new Float32Array(max);
    const span = new Float32Array(max);
    const sway = new Float32Array(max);
    const c = new THREE.Color();
    const G = this.G;
    for (let i = 0; i < max; i++) {
      const a = rng() * TAU;
      const r = Math.sqrt(rng()) * 88;
      const x = GREAT.x + Math.cos(a) * r;
      const z = GREAT.z + Math.sin(a) * r;
      const high = rng() < 0.72;
      const yTop = high ? G + 70 + rng() * 95 : G + 14 + rng() * 40;
      const sp = high ? 60 + rng() * 95 : 25 + rng() * 45;
      pos[i * 3] = x; pos[i * 3 + 1] = yTop; pos[i * 3 + 2] = z;
      const kind = i % 5;
      if (kind === 0) c.setHex(0xf5c257);          // gold
      else if (kind === 1) c.setHex(0xe89b3c);     // amber
      else if (kind === 2) c.setHex(0xf7e09a);     // pale sunlit gold
      else if (kind === 3) c.setHex(0xa9cf7c);     // aether pale green
      else c.setHex(0xd9ae4c);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      size[i] = 0.55 + rng() * 0.75;
      phase[i] = rng();
      speed[i] = 0.008 + rng() * 0.016;
      span[i] = sp;
      sway[i] = 1.6 + rng() * 3.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    geo.setAttribute('aSpan', new THREE.BufferAttribute(span, 1));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(GREAT.x, G + 110, GREAT.z), 190);
    this.leafUniforms = { uMap: { value: leafTexture() }, uPixel: { value: 1 }, uTime: { value: 0 } };
    this.leafMat = new THREE.ShaderMaterial({
      vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG, uniforms: this.leafUniforms,
      transparent: true, depthWrite: false, toneMapped: true,
    });
    this.leaves = new THREE.Points(geo, this.leafMat);
    this.leaves.frustumCulled = true;
    this.root.add(this.leaves);
    this.leafMax = max;
  }

  // ------------------------------------------------------------- the lights
  _buildLights() {
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffd48a, 0, 52, 2.0);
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
    // foliage counts per variant: keep the biggest clusters (already sorted)
    const keep = this.cfg.foliage;
    const total = this.clusters.length;
    const used = [0, 0, 0];
    let kept = 0;
    for (let i = 0; i < total && kept < keep; i++) { used[this.clusters[i].v]++; kept++; }
    for (let v = 0; v < 3; v++) this.foliageMeshes[v].count = used[v];
    this.blossomMesh.count = Math.min(this.cfg.blossoms, this.blossomSpots.length);
    this.crystalMesh.count = Math.min(this.cfg.crystals, this.crystalSpots.length);
    if (this.leaves) this.leaves.geometry.setDrawRange(0, Math.min(this.leafMax, this.cfg.leaves));
    for (let i = 0; i < this.lights.length; i++) this.lights[i].visible = i < this.cfg.lights;
    for (let i = 0; i < this.shafts.length; i++) this.shafts[i].visible = i < this.cfg.shafts;
    if (this.shaftPools) this.shaftPools.count = Math.min(this.cfg.shafts, this.shafts.length);
    this.state.foliage = kept;
    this.state.blossoms = this.blossomMesh.count;
    this.state.leaves = Math.min(this.leafMax, this.cfg.leaves);
    this.state.crystals = this.crystalMesh.count;
  }

  setPixelRatio(r) {
    if (this.leafUniforms) this.leafUniforms.uPixel.value = r;
  }

  // the lift a draught gives at a point, in m/s (0 outside)
  liftAt(x, y, z) {
    let best = 0;
    for (const s of this.updraftSites) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d > s.radius) continue;
      if (y < s.baseY - 2.5 || y > s.baseY + s.height) continue;
      const radial = 1 - smoothstep(s.radius * 0.35, s.radius, d);
      const top = 1 - smoothstep(s.baseY + s.height * 0.72, s.baseY + s.height, y);
      best = Math.max(best, radial * Math.max(0.30, top) * s.lift);
    }
    return best;
  }

  columnAt(x, y, z) {
    for (const s of this.updraftSites) {
      if (Math.hypot(x - s.x, z - s.z) > s.radius) continue;
      if (y < s.baseY - 2.5 || y > s.baseY + s.height) continue;
      return s;
    }
    return null;
  }

  update(dt, ctx = {}) {
    const { camera, playerPos, night = 0, tier } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    const here = playerPos ? greattreeWeight(playerPos.x, playerPos.z) : 0;
    this.state.here = +here.toFixed(3);
    const near = playerPos ? Math.hypot(playerPos.x - GREAT.x, playerPos.z - GREAT.z) : 9999;
    const G = this.G;

    // ---- glow follows the hour: runes burn brighter as night falls
    const nightGlow = smoothstep(0.05, 0.85, night);
    const glow = 0.35 + 0.65 * nightGlow;
    this.state.strength = +glow.toFixed(3);
    this.runeMat.opacity = 0.32 + 0.62 * glow;
    this.runeMat2.opacity = 0.14 + 0.30 * glow;
    this.glyphMat.opacity = 0.46 + 0.50 * glow;
    this.haloMat.opacity = 0.14 + 0.72 * glow;
    this.crystalMat.emissiveIntensity = 0.85 + 1.55 * glow;
    this.blossomMat.emissiveIntensity = 0.55 + 1.15 * glow;
    this.seedMat.emissiveIntensity = 0.9 + 1.3 * glow;
    if (this.bowlGlow) this.bowlGlow.material.opacity = 0.16 + 0.40 * glow;
    if (this.seed && camera) this.seed.rotation.y += dt * 0.35;

    // ---- shafts and their pools of light
    this.time = (this.time || 0) + dt;
    const shaftT = this.time;
    this.leafUniforms.uTime.value = shaftT;
    this.shaftUniforms.uTime.value = shaftT;
    this.shaftUniforms.uStrength.value = (0.10 + 0.42 * (1 - night * 0.72)) * (0.9 + 0.1 * Math.sin(shaftT * 0.31));
    this.poolUniforms.uPower.value = (0.08 + 0.34 * (1 - night * 0.65)) * (0.9 + 0.1 * Math.sin(shaftT * 0.24 + 1.1));

    // ---- the light the runes throw on the ground and the mage
    const lights = this.lights.filter((l) => l.visible);
    if (lights.length && playerPos && near < 190) {
      // the ring's point lights follow the mage around the trunk: the nearest
      // nodes of the rune circle carry them, so the bark, the floor and the cloak
      // catch the rune-light wherever they stand
      const cand = this.lightNodes
        .map((s) => ({ s, d: Math.hypot(s.x - playerPos.x, s.z - playerPos.z) }))
        .sort((a, b) => a.d - b.d);
      // the nearest nodes can be close together; keep the lamps spaced around the ring
      const picked = [];
      for (const c of cand) {
        if (picked.every((q) => Math.hypot(q.x - c.s.x, q.z - c.s.z) > 12)) picked.push(c.s);
        if (picked.length >= lights.length) break;
      }
      while (picked.length < lights.length) picked.push(cand[picked.length % cand.length].s);
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const c = picked[i];
        if (!c) { l.intensity = 0; continue; }
        l.position.set(c.x, c.y, c.z);
        l.distance = 48;
        const fall = 1 - smoothstep(80, 150, Math.hypot(c.x - playerPos.x, c.z - playerPos.z));
        // by day the lamp is only a hint; at night it really lights the bark and the floor
        l.intensity = (0.4 + 1700.0 * nightGlow) * fall;
        this.state.lights = i + 1;
      }
      if (this.onGlow) {
        const l0 = lights[0];
        this.onGlow(l0 && l0.intensity > 0.2
          ? { x: l0.position.x, y: l0.position.y, z: l0.position.z, power: 0.10 + 0.46 * glow * (0.35 + here) }
          : null);
      }
    } else if (here < 0.02 && this._glowWasOn) {
      if (this.onGlow) this.onGlow(null);
    }
    this._glowWasOn = !!(lights.length && playerPos && near < 190 && here > 0.02);
    this.state.updraft = this.updraftHere || 0;
  }

  snapshot() {
    return {
      here: this.state.here, base: +this.G.toFixed(1), terraceY: +this.terraceY.toFixed(1),
      foliage: this.state.foliage, blossoms: this.state.blossoms, leaves: this.state.leaves,
      crystals: this.state.crystals, lights: this.state.lights, glow: this.state.strength,
      platforms: this.platforms.length, blockers: this.blockers.length,
      bough1: { x: +this.bough1.x.toFixed(1), z: +this.bough1.z.toFixed(1), y: +this.bough1.y.toFixed(1) },
      bough2: { x: +this.bough2.x.toFixed(1), z: +this.bough2.z.toFixed(1), y: +this.bough2.y.toFixed(1) },
      perch: { x: +this.perch.x.toFixed(1), z: +this.perch.z.toFixed(1), y: +this.perch.y.toFixed(1), r: this.perch.r },
      sites: this.updraftSites.map((s) => ({ id: s.id, x: +s.x.toFixed(1), z: +s.z.toFixed(1), baseY: +s.baseY.toFixed(1), h: s.height, r: s.radius, lift: s.lift })),
      root0: { start: [+this.r0[0].x.toFixed(1), +this.r0[0].y.toFixed(1), +this.r0[0].z.toFixed(1)], end: [+this.r0[this.r0.length - 1].x.toFixed(1), +this.r0[this.r0.length - 1].y.toFixed(1), +this.r0[this.r0.length - 1].z.toFixed(1)] },
      spiralTop: { x: +this.spiralTop.x.toFixed(1), y: +this.spiralTop.y.toFixed(1), z: +this.spiralTop.z.toFixed(1) },
    };
  }
}

// trunk radius by height above the root shelf (metres)
export function trunkRadius(y) {
  const table = [
    [0, 31.0], [3, 27.4], [8, 23.6], [15, 21.0], [25, 19.0], [40, 17.2],
    [60, 15.2], [85, 13.4], [110, 12.2], [135, 11.6], [150, 12.4], [160, 14.2],
  ];
  if (y <= 0) return table[0][1];
  if (y >= TRUNK_H) return table[table.length - 1][1];
  for (let i = 1; i < table.length; i++) {
    if (y <= table[i][0]) {
      const [y0, r0] = table[i - 1], [y1, r1] = table[i];
      const t = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * (t * t * (3 - 2 * t));
    }
  }
  return table[table.length - 1][1];
}

// terrain unchanged at the ends: smoothstep interpolation
function terrainSmooth(a, b, t) {
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s;
}
