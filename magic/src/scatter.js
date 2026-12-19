// Trees, rocks, bushes and reed clumps scattered on the landscape — and, in the
// blackmoss wood, a real stand: emergent giants, a closed canopy roof, a second
// layer of younger trunks, fallen logs, mossy boulders, ferns and litter.
//
// The wood reads one field (forestDensity in forest.js), which the shade map,
// the light shafts, the fire's fuel and the map's canopy all share.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, mulberry32 } from './noise.js';
import { biomeWeights, inPalaceCourt } from './world.js';
import { PROLOGUE_PAGE } from './mode.js';
import { forestDensity, canopyHeight, gapAt } from './forest.js';
import { groveOpen, GROVE } from './mushroom.js';
import { greattreeOpen, greattreeClear, GREAT } from './greattree.js';
import { mountainWeight } from './mountain.js';
import { LANDMARKS } from './landmarks.js';
import { applyPbr, pbr } from './pbrtex.js';

// ------------------------------------------------------------------ helpers
function mergeGeoms(list) {
  let vcount = 0, icount = 0;
  for (const g of list) {
    vcount += g.getAttribute('position').count;
    icount += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(vcount * 3);
  const nor = new Float32Array(vcount * 3);
  const col = new Float32Array(vcount * 3);
  const uvs = new Float32Array(vcount * 2);
  const bark = new Float32Array(vcount);
  let hasUV = false;
  for (const g of list) if (g.getAttribute('uv')) { hasUV = true; break; }
  const idx = new Uint32Array(icount);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    const u = g.getAttribute('uv');
    const bk = g.getAttribute('aBark');
    for (let i = 0; i < p.count; i++) {
      pos[(vo + i) * 3] = p.getX(i); pos[(vo + i) * 3 + 1] = p.getY(i); pos[(vo + i) * 3 + 2] = p.getZ(i);
      if (n) { nor[(vo + i) * 3] = n.getX(i); nor[(vo + i) * 3 + 1] = n.getY(i); nor[(vo + i) * 3 + 2] = n.getZ(i); }
      if (c) { col[(vo + i) * 3] = c.getX(i); col[(vo + i) * 3 + 1] = c.getY(i); col[(vo + i) * 3 + 2] = c.getZ(i); }
      if (u) { uvs[(vo + i) * 2] = u.getX(i); uvs[(vo + i) * 2 + 1] = u.getY(i); }
      bark[vo + i] = bk ? bk.getX(i) : 0;
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
      io += g.index.count;
    } else {
      for (let i = 0; i < p.count; i++) idx[io + i] = i + vo;
      io += p.count;
    }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aBark', new THREE.BufferAttribute(bark, 1));
  if (hasUV) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// 1 = bark/wood surface (bark PBR set), 0 = foliage / straw (leaf PBR set)
function markBark(geo, v) {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('aBark', new THREE.BufferAttribute(new Float32Array(n).fill(v), 1));
  return geo;
}
function uvScale(geo, su, sv) {
  const uv = geo.getAttribute('uv');
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

function paint(geo, color, variance = 0.08, rng = Math.random) {
  const p = geo.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const v = 1 + (rng() - 0.5) * 2 * variance;
    c[i * 3] = base.r * v; c[i * 3 + 1] = base.g * v; c[i * 3 + 2] = base.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

// a lumpy foliage blob: sphere-ish, noise displaced, with leafy normal jitter
function blob(rng, radius, detail, color, squash = 0.8) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.getAttribute('position');
  const seedX = rng() * 100, seedZ = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * 1.6 + seedX, z * 1.6 + seedZ) * 0.22 + noise2(y * 3.1 + seedZ, x * 3.1) * 0.12;
    p.setXYZ(i, x * n, y * n * squash, z * n);
  }
  g.computeVertexNormals();
  markBark(g, 0);
  return paint(g, color, 0.13, rng);
}

function trunkGeo(rng, height, rBase, rTop, color, seg = 9) {
  const g = new THREE.CylinderGeometry(rTop, rBase, height, seg, 3, true);
  g.translate(0, height / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / height;
    const bend = noise2(i * 0.7, y * 2.1) * 0.09 * height * y * y;
    p.setX(i, p.getX(i) + bend);
    p.setZ(i, p.getZ(i) + bend * 0.6);
  }
  g.computeVertexNormals();
  markBark(g, 1);
  uvScale(g, Math.max(1, Math.round(rBase * 3)), Math.max(1, height / 2.6));
  return paint(g, color, 0.06, rng);
}

function branchGeo(rng, len, r0, r1, angle, azimuth, color) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
  g.translate(0, len / 2, 0);
  const m = new THREE.Matrix4()
    .makeRotationY(azimuth)
    .multiply(new THREE.Matrix4().makeRotationZ(angle));
  g.applyMatrix4(m);
  g.translate(0, len * 0.4, 0);
  markBark(g, 1);
  uvScale(g, 1, Math.max(1, len / 1.8));
  return paint(g, color, 0.06, rng);
}

// --------------------------------------------------------------- tree species
function broadleaf(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = (7.5 + rng() * 4.5) * scale;
  const bark = new THREE.Color(0x5a4433).lerp(new THREE.Color(0x6f5b45), rng()).getHex();
  parts.push(trunkGeo(rng, H * 0.72, 0.34 * scale, 0.19 * scale, bark));
  const crowns = 4 + Math.floor(rng() * 3);
  const leafBase = 0x4f7a33;
  for (let i = 0; i < crowns; i++) {
    const a = rng() * Math.PI * 2;
    const r = (0.35 + rng() * 0.85) * H * 0.2;
    const y = H * (0.58 + rng() * 0.38);
    const rad = (0.55 + rng() * 0.6) * H * 0.23;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const tone = new THREE.Color(leafBase).lerp(new THREE.Color(0x7ba04a), rng() * 0.55).getHex();
    const b = blob(rng, rad, 1, tone, 0.66 + rng() * 0.34);
    b.rotateY(rng() * 6.28);
    b.rotateZ((rng() - 0.5) * 0.5);
    b.translate(cx, y, cz);
    parts.push(b);
    // overlapping leaf clusters breaking the outline of the crown
    for (let k = 0; k < 2; k++) {
      const ta = rng() * Math.PI * 2;
      const tr = rad * (0.62 + rng() * 0.42);
      const tb = blob(rng, rad * (0.38 + rng() * 0.2), 0, new THREE.Color(tone).lerp(new THREE.Color(0x86a852), rng() * 0.5).getHex(), 0.72);
      tb.translate(cx + Math.cos(ta) * tr, y + (rng() - 0.35) * rad * 0.75, cz + Math.sin(ta) * tr);
      parts.push(tb);
    }
    // asymmetric limbs reaching into the crown
    if (i < 4) {
      parts.push(branchGeo(rng, H * (0.30 + rng() * 0.14), 0.10 * scale, 0.035 * scale, 0.45 + rng() * 0.55, a + (rng() - 0.5) * 0.5, bark));
    }
  }
  return mergeGeoms(parts);
}

function conifer(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = (9 + rng() * 6) * scale;
  const bark = 0x4a3a2c;
  parts.push(trunkGeo(rng, H * 0.9, 0.28 * scale, 0.10 * scale, bark));
  const tiers = 7;
  const dark = new THREE.Color(0x22421f), lite = new THREE.Color(0x43663a);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = H * (0.16 + t * 0.74);
    const rad = (1.9 - t * 1.45) * scale * (0.85 + rng() * 0.3);
    const g = new THREE.ConeGeometry(rad, H * 0.3, 11, 2, true);
    // roughen the cone so the silhouette is not a clean triangle
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), yy = p.getY(k);
      const n = 1 + noise2(x * 2.2 + i, z * 2.2 - i) * 0.24;
      p.setXYZ(k, x * n, yy + noise2(x * 2.4, z * 2.4) * 0.22, z * n);
    }
    g.computeVertexNormals();
    markBark(g, 0);
    paint(g, dark.clone().lerp(lite, rng() * 0.5).getHex(), 0.1, rng);
    g.translate(0, y + H * 0.15, 0);
    parts.push(g);
  }
  return mergeGeoms(parts);
}

// the old trees of the wood: a heavy trunk, a wide crown far overhead and moss
// hanging off the limbs
function giantTree(seed) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = 20 + rng() * 9;
  const bark = new THREE.Color(0x4d3b2c).lerp(new THREE.Color(0x62503e), rng()).getHex();
  const trunk = trunkGeo(rng, H * 0.82, 1.05, 0.48, bark, 12);
  parts.push(trunk);
  const crowns = 5;
  const leafBase = new THREE.Color(0x38562b), leafLite = new THREE.Color(0x5d7f3c);
  for (let i = 0; i < crowns; i++) {
    const a = (i / crowns) * Math.PI * 2 + rng() * 0.6;
    const r = (0.5 + rng() * 1.1) * H * 0.22;
    const y = H * (0.72 + rng() * 0.24);
    const rad = (2.3 + rng() * 1.6);
    const b = blob(rng, rad, 1, leafBase.clone().lerp(leafLite, 0.2 + rng() * 0.6).getHex(), 0.55 + rng() * 0.2);
    b.translate(Math.cos(a) * r, y, Math.sin(a) * r);
    parts.push(b);
    // a limb running out to the crown
    parts.push(branchGeo(rng, H * 0.4, 0.22, 0.09, 0.42 + rng() * 0.4, a, bark));
    // moss beards hanging from the underside
    if (i % 2 === 0) {
      const moss = new THREE.ConeGeometry(0.22, 1.6 + rng() * 2.2, 5, 1, true);
      markBark(moss, 0);
      paint(moss, new THREE.Color(0x4a6a34).lerp(new THREE.Color(0x6b8650), rng()).getHex(), 0.12, rng);
      moss.rotateX(Math.PI);
      moss.translate(Math.cos(a) * r * 0.8, y - rad * 0.5, Math.sin(a) * r * 0.8);
      parts.push(moss);
    }
  }
  return mergeGeoms(parts);
}

// the bulk of a stand: a bare stem and two leaf masses, ~90 triangles, so a wood
// can hold thousands of trunks without paying for each one
function standTree(seed, pine = false) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = pine ? 9 + rng() * 6 : 7.5 + rng() * 5;
  const bark = pine ? 0x453729 : new THREE.Color(0x503d2d).lerp(new THREE.Color(0x6a5844), rng()).getHex();
  parts.push(trunkGeo(rng, H * 0.86, (pine ? 0.22 : 0.30), 0.10, bark, 5));
  const n = pine ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    if (pine) {
      // three worn tiers rather than one clean cone
      const rad = (1.55 - i * 0.34) * (0.8 + rng() * 0.4);
      const g = new THREE.ConeGeometry(rad, H * (0.30 - i * 0.03), 10, 2, true);
      const p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), z = p.getZ(k);
        const nn = 1 + noise2(x * 2.4 + i * 3.1, z * 2.4 - i) * 0.26;
        p.setX(k, x * nn); p.setZ(k, z * nn);
      }
      g.computeVertexNormals();
      markBark(g, 0);
      paint(g, new THREE.Color(0x20391f).lerp(new THREE.Color(0x39543a), rng()).getHex(), 0.12, rng);
      g.translate(0, H * (0.34 + i * 0.22), 0);
      parts.push(g);
    } else {
      const b = blob(rng, 1.4 + rng() * 1.1, 0, new THREE.Color(0x33552a).lerp(new THREE.Color(0x54743b), rng()).getHex(), 0.78);
      b.translate(Math.cos(a) * 0.5, H * (0.70 + i * 0.17), Math.sin(a) * 0.5);
      parts.push(b);
    }
  }
  return mergeGeoms(parts);
}

// a young trunk under the old ones: one thin stem and a small crown
function sapling(seed) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = 2.6 + rng() * 2.6;
  const bark = new THREE.Color(0x5b4a37).getHex();
  parts.push(trunkGeo(rng, H * 0.8, 0.075, 0.045, bark, 6));
  const n = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const b = blob(rng, 0.42 + rng() * 0.42, 0, new THREE.Color(0x4d7434).lerp(new THREE.Color(0x6f9648), rng()).getHex(), 0.8);
    b.translate(Math.cos(a) * 0.3, H * (0.55 + rng() * 0.35), Math.sin(a) * 0.3);
    parts.push(b);
  }
  return mergeGeoms(parts);
}

// a roof tile of leaves: broad and flat, hung at canopy height. These carry the
// closed roof of the wood and its shade.
function canopyLeaf(seed) {
  const rng = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const sx = rng() * 50, sz = rng() * 50;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * 1.9 + sx, z * 1.9 + sz) * 0.30 + noise2(y * 3.7, x * 3.7 + sz) * 0.18;
    // a clump of leaves, not a plate: it keeps some depth on every side
    p.setXYZ(i, x * n, y * n * 0.58 + Math.sin(x * 2.2 + sz) * 0.10, z * n);
  }
  g.computeVertexNormals();
  markBark(g, 0);
  const c = new THREE.Color(0x243a1e).lerp(new THREE.Color(0x3d5528), rng() * 0.7).getHex();
  return paint(g, c, 0.18, rng);
}

function bush(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const n = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 0.7 * scale;
    const b = blob(rng, (0.55 + rng() * 0.6) * scale, 1, [0x43682e, 0x53793a, 0x3a5c28][i % 3], 0.75);
    b.translate(Math.cos(a) * r, (0.35 + rng() * 0.35) * scale, Math.sin(a) * r);
    parts.push(b.clone());
  }
  return mergeGeoms(parts);
}

function rockGeo(seed, scale = 1, detail = 1) {
  const rng = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(1 * scale, detail);
  const p = g.getAttribute('position');
  const sx = rng() * 40, sz = rng() * 40;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let n = 0.80 + noise2(x * 1.3 + sx, z * 1.3 + sz) * 0.34 + noise2(y * 2.4, x * 2.4 + sz) * 0.14;
    // erosion: a few deep fissures cut across the shoulder instead of a round lump
    const fis = Math.abs(noise2(x * 2.1 + sx, y * 2.1 - sz) + noise2(z * 1.9 - sx, y * 1.9 + sz) * 0.6);
    n -= smoothstepLocal(0.16, 0.02, fis) * 0.14;
    n += noise2(x * 5.2 - sz, z * 5.2 + sx) * 0.045;
    p.setXYZ(i, x * n * (0.9 + rng() * 0.2), y * n * 0.62, z * n * (0.9 + rng() * 0.2));
  }
  g.computeVertexNormals();
  const c = new THREE.Color(0x6f6a60).lerp(new THREE.Color(0x8a8276), rng()).getHex();
  paint(g, c, 0.12, rng);
  // lichen on the flanks and a cap of pale moss/snow on the crown
  const nrm = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const cap = new THREE.Color(0xa9a495), lichen = new THREE.Color(0x8f9a7a);
  for (let i = 0; i < p.count; i++) {
    const up = nrm.getY(i);
    const m = noise2(p.getX(i) * 2.3 + 7.7, p.getZ(i) * 2.3 - 3.3) * 0.5 + 0.5;
    const t = Math.max(0, (up - 0.42) / 0.5) * (0.35 + 0.65 * m);
    if (t > 0.02) {
      const k = Math.min(0.72, t);
      col.setXYZ(i, col.getX(i) * (1 - k) + cap.r * k, col.getY(i) * (1 - k) + cap.g * k, col.getZ(i) * (1 - k) + cap.b * k);
    }
    if (m > 0.62 && up < 0.3) {
      const k = (m - 0.62) * 0.9;
      col.setXYZ(i, col.getX(i) * (1 - k) + lichen.r * k, col.getY(i) * (1 - k) + lichen.g * k, col.getZ(i) * (1 - k) + lichen.b * k);
    }
  }
  col.needsUpdate = true;
  return g;
}
const smoothstepLocal = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// a boulder with moss grown over its shoulders
function mossRock(seed, scale = 1) {
  const rng = mulberry32(seed);
  const g = rockGeo(seed, scale);
  const p = g.getAttribute('position');
  const col = g.getAttribute('color');
  const moss = new THREE.Color(0x4c6a34), dark = new THREE.Color(0x3a5230);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const up = nrm.getY(i);
    const n = noise2(p.getX(i) * 1.7 + 3.3, p.getZ(i) * 1.7 - 1.1) * 0.5 + 0.5;
    const t = Math.max(0, (up - 0.15) / 0.7) * (0.45 + 0.75 * n);
    if (t > 0.02) {
      const m = moss.clone().lerp(dark, rng() * 0.6);
      col.setXYZ(i,
        col.getX(i) * (1 - Math.min(1, t)) + m.r * Math.min(1, t),
        col.getY(i) * (1 - Math.min(1, t)) + m.g * Math.min(1, t),
        col.getZ(i) * (1 - Math.min(1, t)) + m.b * Math.min(1, t));
    }
  }
  col.needsUpdate = true;
  return g;
}

// a trunk that came down and never got up: bark, broken ends, a mossy top
function fallenLog(seed) {
  const rng = mulberry32(seed);
  const L = 4.5 + rng() * 6.5;
  const r = 0.28 + rng() * 0.42;
  const parts = [];
  const bark = new THREE.Color(0x4b3a2b).lerp(new THREE.Color(0x5f4c39), rng()).getHex();
  const g = new THREE.CylinderGeometry(r * 0.85, r, L, 9, 3, true);
  g.rotateZ(Math.PI / 2);
  g.translate(0, r * 0.72, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const k = noise2(x * 0.9, i * 0.3) * 0.10;
    p.setY(i, p.getY(i) + Math.max(0, p.getY(i)) * k);
  }
  g.computeVertexNormals();
  paint(g, bark, 0.08, rng);
  markBark(g, 1);
  uvScale(g, 2, Math.max(1, L / 2.2));
  // moss along the top of the trunk
  const col = g.getAttribute('color');
  const nrm = g.getAttribute('normal');
  const moss = new THREE.Color(0x506b38);
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, (nrm.getY(i) - 0.2) / 0.8);
    if (t > 0.03) {
      const m = moss.clone().multiplyScalar(0.85 + rng() * 0.3);
      col.setXYZ(i, col.getX(i) * (1 - t * 0.8) + m.r * t * 0.8,
        col.getY(i) * (1 - t * 0.8) + m.g * t * 0.8,
        col.getZ(i) * (1 - t * 0.8) + m.b * t * 0.8);
    }
  }
  col.needsUpdate = true;
  parts.push(g);
  // a broken stump and a stub of branch
  const stub = new THREE.CylinderGeometry(r * 0.5, r * 0.9, L * 0.2, 6, 1, true);
  stub.rotateZ(Math.PI / 2);
  stub.rotateY(0.7);
  stub.translate(L * 0.42, r * 0.9, r * 0.6);
  paint(stub, bark, 0.06, rng);
  markBark(stub, 1);
  parts.push(stub);
  const out = mergeGeoms(parts);
  // the log lies at an arbitrary heading: bake it flat to the ground
  return out;
}

// reeds at the water's edge: thin blades in clusters
function reeds(seed) {
  const rng = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.7 + rng() * 0.9;
    const g = new THREE.CylinderGeometry(0.012, 0.03, h, 4, 1, true);
    g.translate(0, h / 2, 0);
    g.rotateZ((rng() - 0.5) * 0.35);
    g.translate((rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5);
    paint(g, new THREE.Color(0x6c7d3a).lerp(new THREE.Color(0x8f9a4e), rng()).getHex(), 0.1, rng);
    markBark(g, 0);
    parts.push(g);
  }
  return mergeGeoms(parts);
}

// ----------------------------------------------------------------- undergrowth
// ferns and low leaves as three crossed cards: cheap enough to cover the floor
// of a whole wood, dense enough to read as undergrowth from inside it
function fernTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  const rnd = mulberry32(4242);
  const frond = (x0, y0, x1, y1, bend, width, col) => {
    const steps = 14;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const x = x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend;
      const y = y0 + (y1 - y0) * t;
      const leaflet = Math.sin(t * Math.PI) * width * (1 - t * 0.55);
      // leaflets down both sides of the midrib
      for (const side of [-1, 1]) {
        const len = leaflet * (0.7 + rnd() * 0.5);
        g.strokeStyle = col;
        g.lineWidth = Math.max(1, size * 0.012);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + side * len, y - len * 0.42);
        g.stroke();
      }
    }
    g.strokeStyle = col;
    g.lineWidth = Math.max(1, size * 0.012);
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + bend, (y0 + y1) * 0.5, x1, y1);
    g.stroke();
  };
  const nF = 5;
  for (let i = 0; i < nF; i++) {
    const a = -Math.PI * 0.5 + (i - (nF - 1) / 2) * 0.42 + (rnd() - 0.5) * 0.16;
    const len = size * (0.38 + rnd() * 0.16);
    const x0 = size * 0.5, y0 = size * 0.99;
    const x1 = x0 + Math.cos(a) * len * 0.9;
    const y1 = y0 + Math.sin(a) * len;
    const col = `rgba(${Math.round(52 + rnd() * 30)},${Math.round(96 + rnd() * 40)},${Math.round(40 + rnd() * 22)},1)`;
    frond(x0, y0, x1, y1, Math.sin(a) * len * 0.3, size * 0.052, col);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function cardCluster(w, h, cards = 3) {
  const parts = [];
  for (let i = 0; i < cards; i++) {
    const g = new THREE.PlaneGeometry(w, h, 1, 1);
    g.translate(0, h * 0.5, 0);
    g.rotateY((i / cards) * Math.PI);
    // the texture supplies the look; the colour stays white
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  }
  return mergeGeoms(parts);
}

// ----------------------------------------------------------------- placement
// Renders foliage with its own leaf-cluster map/normal/roughness while the
// same mesh's wood vertices use the bark maps bound on the material itself.
function patchWoodLeaf(mat) {
  const leaf = pbr('leaf');
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prev) prev(shader, renderer);
    shader.uniforms.uLeafMap = { value: leaf.map };
    shader.uniforms.uLeafNormal = { value: leaf.normalMap };
    shader.uniforms.uLeafRough = { value: leaf.roughnessMap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBark;\nvarying float vBark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBark = aBark;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBark;\nuniform sampler2D uLeafMap;\nuniform sampler2D uLeafNormal;\nuniform sampler2D uLeafRough;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 barkCol = texture2D( map, vMapUv );
        vec4 leafCol = texture2D( uLeafMap, vMapUv * 1.7 );
        diffuseColor *= mix( leafCol, barkCol, step( 0.5, vBark ) );
      #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
      #ifdef USE_ROUGHNESSMAP
        vec4 brR = texture2D( roughnessMap, vRoughnessMapUv );
        vec4 lfR = texture2D( uLeafRough, vRoughnessMapUv * 1.7 );
        roughnessFactor *= mix( lfR.g, brR.g, step( 0.5, vBark ) );
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if defined( USE_NORMALMAP_TANGENTSPACE )
        if ( vBark < 0.5 ) {
          vec3 leafN = texture2D( uLeafNormal, vNormalMapUv * 1.7 ).xyz * 2.0 - 1.0;
          leafN.xy *= normalScale;
          normal = normalize( tbn * leafN );
        }
      #endif`);
  };
  mat.customProgramCacheKey = () => 'pbr-wood-leaf';
  mat.needsUpdate = true;
  return mat;
}

export function createScatter(field, quality, roads) {
  const group = new THREE.Group();
  group.name = 'scatter';
  // M7: every trunk, bough, leaf mass and reed now carries a procedural PBR
  // surface. One material serves wood and foliage together: a `aBark` vertex
  // attribute picks the bark set (trunks, limbs, logs) or the leaf-cluster set
  // (blobs, needles, moss, reeds), so instancing and draw calls stay as they were.
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0,
    flatShading: false, side: THREE.DoubleSide,
  });
  applyPbr(mat, 'bark');
  patchWoodLeaf(mat);
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  applyPbr(rockMat, 'stone', { normal: 1.15 });
  const fernSet = pbr('leaf');
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTexture(128), vertexColors: true, alphaTest: 0.42,
    roughness: 0.88, metalness: 0, side: THREE.DoubleSide,
    transparent: false, depthWrite: true,
    normalMap: fernSet.normalMap, roughnessMap: fernSet.roughnessMap,
  });
  fernMat.normalScale = new THREE.Vector2(0.7, 0.7);
  const rockDetail = (quality.trees || 0) > 1000 ? 2 : 1;

  const species = {
    broad: [broadleaf(11, 1.0), broadleaf(23, 0.85), broadleaf(37, 1.15)],
    pine: [conifer(51, 1.0), conifer(67, 0.8)],
    giant: [giantTree(131), giantTree(149)],
    stand: [standTree(211), standTree(227), standTree(233, true), standTree(239, true)],
    sap: [sapling(157), sapling(163)],
    canopy: [canopyLeaf(173), canopyLeaf(179)],
    bush: [bush(71, 1.0), bush(83, 0.8)],
    rock: [rockGeo(91, 1.0, rockDetail), rockGeo(97, 1.4, rockDetail), rockGeo(103, 0.7, rockDetail)],
    moss: [mossRock(181, 0.9), mossRock(191, 1.3)],
    log: [fallenLog(197), fallenLog(199)],
    fern: [cardCluster(1.15, 0.95, 3)],
    reed: [reeds(113)],
  };

  const rng = mulberry32(4242);
  const bw = { meadow: 1, forest: 0, desert: 0 };

  // everything is bucketed into 320 m chunks so the woods can be culled by
  // distance: the continent is 3.2 km wide, the pictures only need what is near
  const CH = 320;
  const NCH = Math.ceil(WORLD.size / CH);
  const buckets = new Map();
  const chunkOf = (x, z) => {
    const cx = Math.max(0, Math.min(NCH - 1, Math.floor((x + WORLD.size / 2) / CH)));
    const cz = Math.max(0, Math.min(NCH - 1, Math.floor((z + WORLD.size / 2) / CH)));
    return cx + ',' + cz;
  };
  const bucket = (x, z) => {
    const k = chunkOf(x, z);
    let b = buckets.get(k);
    if (!b) {
      b = {
        trees: [], bushes: [], rocks: [], reeds: [], sap: [], canopy: [], moss: [], logs: [], ferns: [], giants: [], stand: [],
        cx: Math.floor((x + WORLD.size / 2) / CH), cz: Math.floor((z + WORLD.size / 2) / CH),
      };
      buckets.set(k, b);
    }
    return b;
  };

  const MAX_TREES = quality.trees;
  const MAX_BUSH = quality.bushes || 400;
  const MAX_ROCK = quality.rocks || 400;
  const F_TREES = quality.forestTrees || 0;
  const F_STAND = quality.standTrees || 0;
  const F_GIANTS = quality.giants || 0;
  const F_CANOPY = quality.canopy || 0;
  const F_FERNS = quality.ferns || 0;
  const F_LOGS = quality.logs || 0;
  const F_MOSS = quality.mossRocks || 0;
  const lim = WORLD.radius * 0.99;

  // clearings kept for the big ruins and the landmarks (they have their own sky)
  // the estate is left out: its own building check keeps trees off a raised roof
  const clearings = LANDMARKS.filter((l) => l.id !== 'estate').map((l) => ({ x: l.x, z: l.z, r: (l.clear || Math.min(30, l.r)) + 5 }));
  // the glowcap grove: the caps need open sky, so the wood keeps clear of them
  clearings.push({ x: GROVE.x, z: GROVE.z, r: GROVE.r * 1.02 });
  // the World Tree: its trunk, roots and root terrace stand in their own clearing
  clearings.push({ x: GREAT.x, z: GREAT.z, r: 90 });
  // the 4x royal palace on the prologue page owns its whole levelled court
  if (PROLOGUE_PAGE) clearings.push({ x: 46, z: -40, r: 122 });

  // ---- pass 1: the open country, as it was, with the counts the tier allows
  const grid = 11.5;
  let trees = 0, bushes = 0, rocks = 0;
  for (let gx = -lim; gx < lim; gx += grid) {
    for (let gz = -lim; gz < lim; gz += grid) {
      const jx = gx + rng() * grid;
      const jz = gz + rng() * grid;
      if (Math.hypot(jx, jz) > lim) continue;
      if (inPalaceCourt(jx, jz)) continue;          // the palace court stays clear
      const h = field.sample(jx, jz);
      if (h > 330) continue;                       // no woods on the high rock
      const onRoad = roads ? roads.at(jx, jz) : 0;
      // no trunk on the bed, and no canopy closing over it either: the verge is
      // checked a couple of metres either side so the road stays open to the sky
      if (onRoad > 0.08) continue;
      if (roads && (roads.at(jx + 2.4, jz) > 0.20 || roads.at(jx - 2.4, jz) > 0.20
        || roads.at(jx, jz + 2.4) > 0.20 || roads.at(jx, jz - 2.4) > 0.20)) continue;
      const dSpawn = Math.hypot(jx - WORLD.spawn.x, jz - WORLD.spawn.z);
      if (dSpawn < 26) continue;
      // the wind altar keeps its stone ring clear of woods and boulders
      if (Math.hypot(jx - 120, jz + 8) < 15) continue;
      biomeWeights(jx, jz, bw);
      const forest = noise2(jx * 0.0042 + 3.1, jz * 0.0042 - 8.8) * 0.5 + 0.5;
      const nearLake = Math.hypot(jx - WORLD.lake.x, jz - WORLD.lake.z);
      const e = 1.2;
      const nx = field.sample(jx - e, jz) - field.sample(jx + e, jz);
      const nz = field.sample(jx, jz - e) - field.sample(jx, jz + e);
      const slope = Math.hypot(nx, nz) / (2 * e);
      const r = rng();

      if (h > WORLD.waterLevel + 0.4 && slope < 0.8) {
        // trees cluster into woods — but not under the giant glowcaps or around the World Tree
        const gopen = Math.max(groveOpen(jx, jz), greattreeOpen(jx, jz), greattreeClear(jx, jz), 0.62 * mountainWeight(jx, jz));
        const treeChance = (forest * 0.58 * (0.35 * bw.meadow + 1.55 * bw.forest + 0.05 * bw.desert) + forest * 0.12) * (1 - 0.9 * gopen);
        if (r < treeChance && trees < MAX_TREES) {
          const coniferBias = Math.min(1, Math.max(0, (h - 18) / 90 + forest * 0.3));
          const isPine = rng() < coniferBias * 0.7 + bw.meadow * 0.1 - bw.forest * 0.15;
          bucket(jx, jz).trees.push({
            pine: isPine,
            x: jx, y: h, z: jz,
            s: 0.8 + rng() * (isPine ? 0.5 : 0.6),
            rot: rng() * Math.PI * 2,
          });
          trees++;
        } else if (r < 0.34 + bw.forest * 0.2 - bw.desert * 0.27) {
          if (onRoad > 0.16) continue;
          if (bushes >= MAX_BUSH) continue;
          bucket(jx, jz).bushes.push({ x: jx, y: h, z: jz, s: 0.7 + rng() * 0.8, rot: rng() * 6.28 });
          bushes++;
        } else if (r < 0.44 + bw.desert * 0.22 && slope > 0.10 - bw.desert * 0.08) {
          if (onRoad > 0.26) continue;
          if (rocks >= MAX_ROCK) continue;
          bucket(jx, jz).rocks.push({ x: jx, y: h, z: jz, s: 0.5 + rng() * 1.6, rot: rng() * 6.28, v: Math.floor(rng() * 3) });
          rocks++;
        }
        if (rng() < 0.05 && slope < 0.5 && onRoad < 0.18 && rocks < MAX_ROCK) {
          bucket(jx, jz).rocks.push({ x: jx + 2, y: h, z: jz - 2, s: 0.3 + rng() * 0.5, rot: rng() * 6.28, v: Math.floor(rng() * 3) });
          rocks++;
        }
      }
      // reeds hug the shoreline
      if (h > WORLD.waterLevel - 0.55 && h < WORLD.waterLevel + 0.5 && nearLake < WORLD.lake.r * 1.25) {
        bucket(jx, jz).reeds.push({ x: jx, y: Math.max(h, WORLD.waterLevel - 0.15), z: jz, s: 0.8 + rng() * 1.1, rot: rng() * 6.28 });
      }
    }
  }

  // ---- pass 2: the stand itself. A finer grid over the wood, in a shuffled
  // order so the budget runs out evenly instead of leaving one side bare.
  const cells = [];
  for (let x = -980; x <= 240; x += 6.4) {
    for (let z = -920; z <= 260; z += 6.4) {
      const d = forestDensity(x, z);
      if (d < 0.14) continue;
      cells.push({ x: x + (rng() - 0.5) * 6.2, z: z + (rng() - 0.5) * 6.2, d });
    }
  }
  // deterministic shuffle
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = cells[i]; cells[i] = cells[j]; cells[j] = t;
  }

  let fTrees = 0, fStand = 0, fGiants = 0, fCanopy = 0, fFerns = 0, fLogs = 0, fMoss = 0;
  for (const c of cells) {
    const { x, z, d } = c;
    const h = field.sample(x, z);
    if (h < WORLD.waterLevel + 0.45) continue;
    // a landmark keeps its clearing; the road keeps its sky
    let blocked = false;
    for (const cl of clearings) {
      const dx = x - cl.x, dz = z - cl.z;
      if (dx * dx + dz * dz < cl.r * cl.r) { blocked = true; break; }
    }
    if (blocked) continue;
    const onRoad = roads ? roads.at(x, z) : 0;
    if (onRoad > 0.10) continue;
    if (roads && (roads.at(x + 3.0, z) > 0.24 || roads.at(x - 3.0, z) > 0.24
      || roads.at(x, z + 3.0) > 0.24 || roads.at(x, z - 3.0) > 0.24)) continue;
    if (Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z) < 30) continue;
    const e = 1.2;
    const nx = field.sample(x - e, z) - field.sample(x + e, z);
    const nz = field.sample(x, z - e) - field.sample(x, z + e);
    const slope = Math.hypot(nx, nz) / (2 * e);
    const r = rng();
    const b = bucket(x, z);

    // the roof: leaves hung over the whole stand, thickest where the wood is
    if (fCanopy < F_CANOPY && r < 0.62 * d && slope < 1.1) {
      b.canopy.push({
        x, y: h + canopyHeight(x, z) * (0.78 + rng() * 0.26), z,
        s: 1.2 + rng() * 1.6, rot: rng() * 6.28, v: Math.floor(rng() * 2),
      });
      fCanopy++;
    }

    // the stand: cheap trunks first, so the wood has wood in it everywhere
    if (fStand < F_STAND && r < 0.30 + 0.60 * d && slope < 1.0) {
      b.stand.push({
        x, y: h, z, s: 0.8 + rng() * 0.55, rot: rng() * 6.28,
        v: Math.floor(rng() * 4), pine: rng() < 0.34,
      });
      fStand++;
    }

    if (fTrees < F_TREES && rng() < 0.16 + 0.22 * d && slope < 0.86) {
      const roll = rng();
      if (roll < 0.06 && fGiants < F_GIANTS) {
        b.giants.push({ x, y: h, z, s: 0.9 + rng() * 0.35, rot: rng() * 6.28, v: Math.floor(rng() * 2) });
        fGiants++;
      } else if (roll < 0.34) {
        b.sap.push({ x, y: h, z, s: 0.8 + rng() * 0.7, rot: rng() * 6.28, v: Math.floor(rng() * 2) });
      } else {
        const pine = rng() < 0.34;
        b.trees.push({
          pine, x, y: h, z,
          s: 0.75 + rng() * (pine ? 0.5 : 0.55),
          rot: rng() * Math.PI * 2,
        });
        fTrees++;
      }
    }

    // the floor: ferns, low leaves, fallen wood and mossy stone
    if (fFerns < F_FERNS && rng() < 0.55 + 0.4 * d && slope < 1.25) {
      b.ferns.push({ x, y: h, z, s: 0.7 + rng() * 0.85, rot: rng() * 6.28 });
      fFerns++;
    }
    if (fLogs < F_LOGS && rng() < 0.012 + 0.02 * d && slope < 0.5) {
      b.logs.push({ x, y: h, z, s: 0.8 + rng() * 0.6, rot: rng() * 6.28, v: Math.floor(rng() * 2) });
      fLogs++;
    }
    if (fMoss < F_MOSS && rng() < 0.055 + 0.05 * d && slope > 0.06) {
      b.moss.push({ x, y: h, z, s: 0.5 + rng() * 1.3, rot: rng() * 6.28, v: Math.floor(rng() * 2) });
      fMoss++;
    }
    if (bushes < MAX_BUSH && rng() < 0.05 * d) {
      b.bushes.push({ x, y: h, z, s: 0.6 + rng() * 0.6, rot: rng() * 6.28 });
      bushes++;
    }
  }

  // ---- instanced meshes, one set per species per chunk
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const makeInst = (geo, material, list, shadow, yOff) => {
    if (!list.length) return null;
    const inst = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((t, k) => {
      pv.set(t.x, t.y + (yOff || 0), t.z);
      q.setFromAxisAngle(up, t.rot);
      sc.set(t.s, t.s, t.s);
      m.compose(pv, q, sc);
      inst.setMatrixAt(k, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = shadow;
    inst.userData.castAllowed = shadow;
    inst.receiveShadow = true;
    inst.frustumCulled = true;
    inst.computeBoundingSphere();
    return inst;
  };

  const chunkList = [];
  let nTrees = 0, nBushes = 0, nRocks = 0, nReeds = 0, nFerns = 0, nGiants = 0, nCanopy = 0, nStand = 0;

  // the tree index: a coarse grid so the fire can ask "what is burning here"
  const QC = 48;
  const treeIndex = new Map();
  const addTreeIndex = (t, kind) => {
    const key = Math.floor(t.x / QC) + ',' + Math.floor(t.z / QC);
    let a = treeIndex.get(key);
    if (!a) { a = []; treeIndex.set(key, a); }
    a.push({ x: t.x, y: t.y, z: t.z, s: t.s, h: kind === 'giant' ? 24 : 10, kind });
  };

  for (const b of buckets.values()) {
    const g = new THREE.Group();
    const cx = b.cx * CH - WORLD.size / 2 + CH / 2;
    const cz = b.cz * CH - WORLD.size / 2 + CH / 2;
    g.position.set(0, 0, 0);
    g.userData.center = { x: cx, z: cz };
    const broad = [[], [], []];
    const pine = [[], []];
    for (const t of b.trees) {
      const arr = t.pine ? pine[Math.floor(rng() * pine.length)] : broad[Math.floor(rng() * broad.length)];
      arr.push(t);
      nTrees++;
      addTreeIndex(t, 'tree');
    }
    broad.forEach((arr, i) => { const o = makeInst(species.broad[i], mat, arr, true, -0.08); if (o) g.add(o); });
    pine.forEach((arr, i) => { const o = makeInst(species.pine[i], mat, arr, true, -0.08); if (o) g.add(o); });
    // the bulk stand
    const stand = [[], [], [], []];
    for (const t of b.stand) {
      const idx = (t.pine ? 2 : 0) + (t.v % 2);
      stand[idx].push(t); nStand++;
      addTreeIndex(t, t.pine ? 'pine' : 'tree');
    }
    stand.forEach((arr, i) => { const o = makeInst(species.stand[i], mat, arr, true, -0.08); if (o) g.add(o); });
    // giants, the old roof of the wood
    const giants = [[], []];
    for (const t of b.giants) { giants[t.v % 2].push(t); nGiants++; addTreeIndex(t, 'giant'); }
    giants.forEach((arr, i) => { const o = makeInst(species.giant[i], mat, arr, true, -0.15); if (o) g.add(o); });
    // the leaf roof
    const canopy = [[], []];
    for (const t of b.canopy) { canopy[t.v % 2].push(t); nCanopy++; }
    canopy.forEach((arr, i) => { const o = makeInst(species.canopy[i], mat, arr, true, 0); if (o) g.add(o); });
    // young trunks
    const sap = [[], []];
    for (const t of b.sap) sap[t.v % 2].push(t);
    sap.forEach((arr, i) => { const o = makeInst(species.sap[i], mat, arr, false, 0); if (o) g.add(o); });
    // the floor
    nFerns += b.ferns.length;
    const fe = makeInst(species.fern[0], fernMat, b.ferns, false, 0);
    if (fe) g.add(fe);
    const logs = [[], []];
    for (const t of b.logs) logs[t.v % 2].push(t);
    logs.forEach((arr, i) => { const o = makeInst(species.log[i], mat, arr, true, 0); if (o) g.add(o); });
    const moss = [[], []];
    for (const t of b.moss) moss[t.v % 2].push(t);
    moss.forEach((arr, i) => { const o = makeInst(species.moss[i], mat, arr, true, 0); if (o) g.add(o); });
    const rockB = [[], [], []];
    for (const r of b.rocks) { rockB[r.v % 3].push(r); nRocks++; }
    rockB.forEach((arr, i) => { const o = makeInst(species.rock[i], rockMat, arr, true, 0); if (o) g.add(o); });
    const bushB = [[], []];
    for (const r of b.bushes) { bushB[rng() < 0.5 ? 0 : 1].push(r); nBushes++; }
    bushB.forEach((arr, i) => { const o = makeInst(species.bush[i], mat, arr, true, 0); if (o) g.add(o); });
    nReeds += b.reeds.length;
    const re = makeInst(species.reed[0], mat, b.reeds, false, 0);
    if (re) g.add(re);
    if (g.children.length) {
      group.add(g);
      chunkList.push(g);
    }
  }

  const maxDist = (quality.scatterCull || 1050);

  return {
    group,
    counts: {
      trees: nTrees, bushes: nBushes, rocks: nRocks, reeds: nReeds,
      forestTrees: fTrees, stand: nStand, giants: nGiants, canopy: nCanopy, ferns: nFerns, logs: fLogs, mossRocks: fMoss,
    },
    positions: { trees: [], rocks: [] },
    chunks: chunkList.length,
    // what the fire looks for: trunks within a few metres of a burning floor
    treesNear(x, z, r = 6) {
      const out = [];
      const r2 = r * r;
      const i0 = Math.floor((x - r) / QC), i1 = Math.floor((x + r) / QC);
      const j0 = Math.floor((z - r) / QC), j1 = Math.floor((z + r) / QC);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const a = treeIndex.get(i + ',' + j);
          if (!a) continue;
          for (const t of a) {
            const dx = t.x - x, dz = t.z - z;
            if (dx * dx + dz * dz <= r2) out.push(t);
          }
        }
      }
      return out;
    },
    // the woods are culled at a distance the tier can afford, and only the near
    // trunks cast into the shadow maps
    update(camera, tier) {
      const far = (tier && tier.scatterCull) || maxDist;
      const cx = camera.position.x, cz = camera.position.z;
      const f2 = far * far;
      const sh2 = (tier && tier.scatterShadow) ? tier.scatterShadow * tier.scatterShadow : 170 * 170;
      for (const g of chunkList) {
        const c = g.userData.center;
        const dx = c.x - cx, dz = c.z - cz;
        const d2 = dx * dx + dz * dz;
        const vis = d2 < f2;
        if (g.visible !== vis) g.visible = vis;
        if (vis) {
          const cast = d2 < sh2;
          for (const o of g.children) {
            if (o.isInstancedMesh && o.userData.castAllowed !== false) o.castShadow = cast;
          }
        }
      }
    },
  };
}
