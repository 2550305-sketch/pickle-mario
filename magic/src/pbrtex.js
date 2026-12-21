// M7 · shared procedural PBR library for the whole world.
//
// Every object the mage can walk up to — a trunk, a boulder, a hanok wall, a
// cave shrine, a brigand's cuirass, the staff in his own hand — asks for its
// surface here instead of settling for a flat colour. One height field per
// material yields three maps at once: a colour detail map (near-white, so the
// mesh's own colour or vertex colour still tints it), a tangent normal map
// derived from that same height field, and a roughness map. Everything is
// generated once, lazily, and cached; the texture size follows the quality tier
// so a phone in low mode pays a quarter of the texels a desktop does.
import * as THREE from '../vendor/three.module.min.js';
import { noise2, clamp } from './noise.js';

const TAU = Math.PI * 2;

// texture edge in texels by tier (high / medium / low)
let RES = 192;
export function setPbrTier(tierName) {
  RES = tierName === 'ultra' ? 48 : tierName === 'low' ? 80 : tierName === 'medium' ? 128 : 192;
  return RES;
}
export function pbrResolution() { return RES; }

const SETS = new Map();
const VARIANTS = new Map();
let generatedPx = 0, generatedMs = 0;

function texFromData(data, w, h, srgb) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// fn(u, v, x, y) -> { h, r, g, b, ro }. h is the height field the normal and
// the shading are taken from, ro the roughness 0..1, r/g/b the colour 0..255.
function pattern(size, fn, normalStrength = 7) {
  const t0 = performance.now();
  const h = new Float32Array(size * size);
  const col = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = fn(u, v, x, y);
      const i = y * size + x;
      h[i] = o.h;
      col[i * 4] = clamp(o.r, 0, 255);
      col[i * 4 + 1] = clamp(o.g, 0, 255);
      col[i * 4 + 2] = clamp(o.b, 0, 255);
      col[i * 4 + 3] = 255;
      const ro = Math.round(clamp(o.ro === undefined ? 0.82 : o.ro, 0, 1) * 255);
      rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = ro;
      rough[i * 4 + 3] = 255;
    }
  }
  const nrm = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x];
      const d = h[((y + 1) % size) * size + x];
      const dx = (r - l) * normalStrength;
      const dy = (d - u) * normalStrength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nrm[i * 4] = ((-dx * inv) * 0.5 + 0.5) * 255;
      nrm[i * 4 + 1] = ((-dy * inv) * 0.5 + 0.5) * 255;
      nrm[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
      nrm[i * 4 + 3] = 255;
    }
  }
  generatedPx += size * size;
  generatedMs += performance.now() - t0;
  return {
    map: texFromData(col, size, size, true),
    normalMap: texFromData(nrm, size, size, false),
    roughnessMap: texFromData(rough, size, size, false),
  };
}

// seamless-in-both-directions noise sampled on a torus. fu / fv let a pattern
// stretch (bark, wood grain and thatch run long along v).
function tf(u, v, fu, fv = fu, oct = 3, seed = 0) {
  const a = u * TAU, b = v * TAU;
  const x0 = Math.cos(a) * fu, y0 = Math.sin(a) * fu;
  const z0 = Math.cos(b) * fv, w0 = Math.sin(b) * fv;
  let sum = 0, amp = 1, norm = 0, ff = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x0 * ff + z0 * 0.61 * ff + seed + i * 13.1, y0 * ff + w0 * 0.61 * ff - seed - i * 7.3);
    norm += amp; amp *= 0.5; ff *= 2.03;
  }
  return sum / norm;              // ~[-1, 1]
}
const n01 = (v) => v * 0.5 + 0.5;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ the library
const GEN = {
  // bark: furrowed plates, deep vertical cracks, knots and pale lichen
  bark: (S) => pattern(S, (u, v) => {
    const big = tf(u, v, 3.2, 1.6, 3, 3.1);
    const warp = tf(u, v, 7.0, 2.4, 2, 11.7);
    // long fissures: eight around the trunk, wavering with the warp
    const fur = Math.abs(Math.sin(u * Math.PI * 8 + big * 2.6 + warp * 1.1));
    const crack = sstep(0.26, 0.02, fur);
    // plate breaks across the grain
    const band = Math.abs(Math.sin(v * TAU * 7 + warp * 3.0 + big * 2.0));
    const cut = sstep(0.13, 0.0, band) * 0.55;
    const fine = tf(u, v, 26, 12, 2, 5.2);
    let h = 0.55 + big * 0.22 + warp * 0.12 - crack * 0.62 - cut * 0.30 + fine * 0.10;
    const li = sstep(0.20, 0.48, tf(u, v, 2.1, 1.3, 3, 21.3));
    const l = 196 + big * 22 + warp * 14 + fine * 16;
    let r = l - crack * 92 - cut * 34;
    let g = l - crack * 88 - cut * 30;
    let b = l * 0.90 - crack * 78 - cut * 28;
    // pale lichen dusting on the ridges
    r = mix(r, 206, li * 0.5); g = mix(g, 214, li * 0.55); b = mix(b, 176, li * 0.38);
    return { h, r, g, b, ro: clamp(0.86 + crack * 0.12 - li * 0.06 + fine * 0.05, 0, 1) };
  }, 9),

  // stone: weathered blocks with hairline cracks, pits and moss/lichen bloom
  stone: (S) => pattern(S, (u, v) => {
    const big = tf(u, v, 2.4, 2.4, 3, 2.2);
    const mid = tf(u, v, 6.0, 6.0, 3, 9.4);
    // cracks: zero-crossings of a slow noise become dark seams
    const j = Math.abs(tf(u, v, 3.1, 3.1, 2, 17.5));
    const crack = sstep(0.055, 0.0, j);
    const j2 = Math.abs(tf(u, v, 7.3, 7.3, 2, 31.1));
    const crack2 = sstep(0.045, 0.0, j2) * 0.6;
    const pit = Math.max(0, tf(u, v, 19, 19, 2, 5.8) - 0.35) * 1.2;
    const grain = tf(u, v, 34, 34, 2, 7.7);
    let h = 0.55 + big * 0.26 + mid * 0.16 + grain * 0.06 - crack * 0.55 - crack2 * 0.32 - pit * 0.25;
    const li = sstep(0.18, 0.5, tf(u, v, 2.6, 2.0, 3, 43.2));
    const l = 208 + big * 20 + mid * 14 + grain * 10;
    let r = l - crack * 88 - crack2 * 52 - pit * 30;
    let g = l - crack * 86 - crack2 * 50 - pit * 28;
    let b = l * 0.97 - crack * 80 - crack2 * 46 - pit * 26;
    r = mix(r, 196, li * 0.45); g = mix(g, 212, li * 0.5); b = mix(b, 170, li * 0.35);
    return { h, r, g, b, ro: clamp(0.92 - li * 0.04 - grain * 0.03 + pit * 0.08, 0, 1) };
  }, 8),

  // wood: long grain, growth rings around a couple of knots
  wood: (S) => pattern(S, (u, v) => {
    const grain = tf(u, v, 18, 1.8, 3, 4.4);
    const slow = tf(u, v, 3.0, 1.0, 2, 12.9);
    const rings = Math.abs(Math.sin(u * Math.PI * 10 + grain * 3.4 + slow * 2.2));
    const seam = sstep(0.10, 0.0, rings) * 0.7;
    const fine = tf(u, v, 42, 9, 2, 2.6);
    const knot = sstep(0.55, 0.85, tf(u, v, 1.7, 2.6, 2, 27.7));
    let h = 0.55 + grain * 0.22 + slow * 0.14 - seam * 0.28 + fine * 0.08 - knot * 0.2;
    const l = 212 + grain * 18 + slow * 16 + fine * 8;
    let r = l - seam * 58 - knot * 44, g = l * 0.94 - seam * 56 - knot * 42, b = l * 0.84 - seam * 52 - knot * 40;
    return { h, r, g, b, ro: 0.82 + seam * 0.08 + fine * 0.04 };
  }, 6),

  // giwa: half-round roof tiles down the slope (along v), lapped rows across it
  tile: (S) => pattern(S, (u, v) => {
    const col = u * 6;                       // six tile columns
    const cu = col - Math.floor(col);
    const prof = Math.sin(cu * Math.PI);     // 0 at the pan, 1 on the crown
    const row = v * 8;
    const rv = row - Math.floor(row);
    const lap = sstep(0.0, 0.10, rv) * (1 - sstep(0.88, 1.0, rv) * 0.85);
    const wear = tf(u, v, 7, 5, 3, 6.3);
    const grain = tf(u, v, 24, 18, 2, 8.8);
    let h = 0.22 + prof * 0.55 + lap * 0.20 + wear * 0.07 + grain * 0.03;
    const l = 150 + prof * 62 + wear * 16 + grain * 8 - (1 - lap) * 40;
    const li = sstep(0.3, 0.7, tf(u, v, 3.1, 2.7, 2, 13.1));
    const r = mix(l * 0.94, 168, li * 0.25), g = mix(l * 0.96, 176, li * 0.3), b = mix(l, 152, li * 0.22);
    return { h, r, g, b, ro: clamp(0.78 - prof * 0.12 + grain * 0.06, 0, 1) };
  }, 8),

  // thatch: combed straw, long strands down the slope, lapped courses
  thatch: (S) => pattern(S, (u, v) => {
    const s1 = tf(u, v, 26, 2.6, 2, 3.7);
    const s2 = tf(u, v, 52, 4.0, 2, 19.2);
    const course = v * 6;
    const cv = course - Math.floor(course);
    const lap = 1 - sstep(0.78, 1.0, cv) * 0.7;
    const clump = tf(u, v, 4.5, 2.0, 2, 9.1);
    let h = 0.45 + s1 * 0.26 + s2 * 0.16 + clump * 0.14 + lap * 0.14;
    const l = 198 + s1 * 26 + s2 * 14 + clump * 14 - (1 - lap) * 44;
    return { h, r: l, g: l * 0.93, b: l * 0.76, ro: clamp(0.95 + s2 * 0.04, 0, 1) };
  }, 7),

  // plaster: lime wash, sand grain, hairline craquelure and old rain stains
  plaster: (S) => pattern(S, (u, v) => {
    const wash = tf(u, v, 2.0, 2.0, 3, 1.9);
    const sand = tf(u, v, 40, 40, 2, 6.2);
    const j = Math.abs(tf(u, v, 5.1, 5.1, 2, 22.4));
    const crack = sstep(0.035, 0.0, j);
    const stain = sstep(0.25, 0.6, tf(u, v, 1.8, 3.0, 3, 14.8));
    let h = 0.55 + wash * 0.10 + sand * 0.05 - crack * 0.35;
    const l = 226 + wash * 10 + sand * 8 - crack * 70 - stain * 26;
    return { h, r: l, g: l * 0.985, b: l * 0.955, ro: clamp(0.90 + sand * 0.05, 0, 1) };
  }, 4),

  // leather: pebbled grain, creases and scars
  leather: (S) => pattern(S, (u, v) => {
    const peb = Math.pow(Math.abs(tf(u, v, 26, 26, 2, 4.1)), 0.7);
    const peb2 = tf(u, v, 12, 12, 2, 15.3);
    const crease = -Math.pow(Math.max(0, tf(u, v, 4.2, 2.6, 2, 6.6) - 0.20), 1.3) * 1.6;
    let h = 0.5 + peb * 0.42 + peb2 * 0.22 + crease * 0.5;
    const l = 214 + peb * 16 + peb2 * 10 + crease * 40;
    return { h, r: l, g: l * 0.97, b: l * 0.93, ro: clamp(0.66 + peb2 * 0.1 + crease * 0.2, 0, 1) };
  }, 8),

  // brushed metal: fine parallel polish lines, dents and a few scratches
  metal: (S) => pattern(S, (u, v) => {
    const brush = tf(u, v, 3.0, 40, 2, 2.8);
    const brush2 = tf(u, v, 5.0, 80, 2, 8.1);
    const dent = tf(u, v, 5.0, 5.0, 3, 16.4);
    const scratch = -Math.pow(Math.max(0, tf(u, v, 2.0, 34, 2, 23.9) - 0.42), 2) * 2.0;
    let h = 0.5 + brush * 0.28 + brush2 * 0.18 + dent * 0.16 + scratch * 0.4;
    const l = 218 + brush * 10 + brush2 * 6 + dent * 12;
    return { h, r: l, g: l, b: l, ro: clamp(0.36 + brush * 0.12 + dent * 0.10 - scratch * 0.1, 0, 1) };
  }, 5),

  // woven cloth: warp and weft with soft folds and stray fibres
  fabric: (S) => pattern(S, (u, v) => {
    const weave = Math.sin(u * TAU * 22) * Math.sin(v * TAU * 22) * 0.5 + 0.5;
    const fold = tf(u, v, 4.5, 2.5, 3, 5.5);
    const fibre = tf(u, v, 30, 12, 2, 11.2);
    let h = 0.45 + weave * 0.16 + fold * 0.34 + fibre * 0.10;
    const l = 212 + fold * 22 + (weave - 0.5) * 16 + fibre * 10;
    return { h, r: l, g: l, b: l, ro: clamp(0.94 - weave * 0.04, 0, 1) };
  }, 7),

  // foliage: overlapping leaf clusters with dark gaps between them
  leaf: (S) => pattern(S, (u, v) => {
    const c1 = tf(u, v, 5.0, 5.0, 3, 2.4);
    const c2 = tf(u, v, 11.0, 11.0, 2, 9.7);
    const c3 = tf(u, v, 22.0, 22.0, 2, 17.9);
    // leaf clump cells: sharp valleys where two blobs meet
    const cell = Math.abs(tf(u, v, 6.5, 6.5, 2, 30.2));
    const gap = sstep(0.10, 0.0, cell);
    let h = 0.5 + c1 * 0.30 + c2 * 0.22 + c3 * 0.12 - gap * 0.55;
    const l = 214 + c1 * 34 + c2 * 26 + c3 * 16 - gap * 128;
    return { h, r: l * 0.94, g: l, b: l * 0.86, ro: clamp(0.86 + c3 * 0.06 + gap * 0.08, 0, 1) };
  }, 10),

  // moss: soft cushions with a velvet grain
  moss: (S) => pattern(S, (u, v) => {
    const c1 = tf(u, v, 6, 6, 3, 1.2);
    const c2 = tf(u, v, 30, 30, 2, 7.7);
    let h = 0.5 + c1 * 0.34 + c2 * 0.18;
    const l = 206 + c1 * 26 + c2 * 14;
    return { h, r: l * 0.9, g: l, b: l * 0.8, ro: 0.95 };
  }, 7),

  // crystal: hard facets with bright inner veins (used as colour + emissive)
  crystal: (S) => pattern(S, (u, v) => {
    // quantised facet planes give flat hard faces with crisp edges
    const a = Math.floor(tf(u, v, 4.0, 4.0, 1, 3.3) * 3.0 + 3.0) / 3.0;
    const b = Math.floor(tf(u, v, 6.5, 6.5, 1, 9.1) * 4.0 + 4.0) / 4.0;
    const frac = tf(u, v, 5.0, 5.0, 2, 3.3) * 3.0 + 3.0 - Math.floor(tf(u, v, 5.0, 5.0, 2, 3.3) * 3.0 + 3.0);
    const vein = sstep(0.07, 0.0, Math.abs(frac - 0.5)) + sstep(0.05, 0.0, Math.abs(tf(u, v, 7.7, 7.7, 1, 12.2) * 4.0 + 4.0 - Math.round(tf(u, v, 7.7, 7.7, 1, 12.2) * 4.0 + 4.0)));
    let h = 0.5 + a * 0.26 + b * 0.22;
    const l = 200 + a * 30 + b * 24 + vein * 70;
    return { h, r: clamp(l + vein * 30, 0, 255), g: clamp(l + vein * 36, 0, 255), b: 255, ro: clamp(0.16 + b * 0.05, 0, 1) };
  }, 10),

  // snow: wind-packed crust with sparkle pits (Korean winter ridges)
  snow: (S) => pattern(S, (u, v) => {
    const drift = tf(u, v, 3.2, 2.2, 3, 2.6);
    const crust = tf(u, v, 18, 18, 2, 11.4);
    let h = 0.5 + drift * 0.26 + crust * 0.10;
    const l = 236 + drift * 12 + crust * 8;
    return { h, r: l, g: l + 4, b: l + 10, ro: clamp(0.72 + crust * 0.1, 0, 1) };
  }, 6),
};

export function pbr(kind) {
  let s = SETS.get(kind);
  if (!s) {
    const gen = GEN[kind];
    if (!gen) throw new Error('pbr: unknown material ' + kind);
    s = gen(RES);
    s.kind = kind; s.res = RES;
    SETS.set(kind, s);
  }
  return s;
}

// a texture sharing the same texel data with its own repeat
function variant(tex, rx, ry) {
  if (rx === 1 && ry === 1) return tex;
  const key = tex.uuid + '|' + rx + '|' + ry;
  let t = VARIANTS.get(key);
  if (!t) {
    t = tex.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    VARIANTS.set(key, t);
  }
  return t;
}

// Dress an existing MeshStandardMaterial with a PBR set. A material that has
// no colour map gets the kind's detail map (near-white, so its `color` or the
// mesh's vertex colour still decides the hue); one that already carries a
// hand-painted map (hanok plaster, giwa tile) keeps it and only gains the
// matching normal and roughness relief.
export function applyPbr(mat, kind, opts = {}) {
  if (!mat || mat.isMeshBasicMaterial) return mat;
  const set = pbr(kind);
  const rx = opts.rx !== undefined ? opts.rx : (opts.repeat !== undefined ? opts.repeat : 1);
  const ry = opts.ry !== undefined ? opts.ry : (opts.repeat !== undefined ? opts.repeat : 1);
  if (!mat.map && opts.map !== false) mat.map = variant(set.map, rx, ry);
  if (!mat.normalMap && opts.normal !== 0) {
    mat.normalMap = variant(set.normalMap, rx, ry);
    const ns = opts.normalScale !== undefined ? opts.normalScale : (opts.normal !== undefined ? opts.normal : 1);
    mat.normalScale = new THREE.Vector2(ns, ns);
  }
  if (!mat.roughnessMap && opts.rough !== 0) mat.roughnessMap = variant(set.roughnessMap, rx, ry);
  if (opts.roughness !== undefined) mat.roughness = opts.roughness;
  if (opts.metalness !== undefined) mat.metalness = opts.metalness;
  mat.userData.pbr = kind;
  mat.needsUpdate = true;
  return mat;
}

// create a fresh textured standard material in one call
export function pbrMat(kind, params = {}, opts = {}) {
  const m = new THREE.MeshStandardMaterial(params);
  applyPbr(m, kind, opts);
  return m;
}

export function pbrStats() {
  return {
    resolution: RES, kinds: [...SETS.keys()], sets: SETS.size,
    megapixels: +(generatedPx / 1e6).toFixed(2), genMs: Math.round(generatedMs),
  };
}
