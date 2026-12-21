// The Ash Dunes: the eastern sand sea past the Arch of Ash.
//
// One field of numbers (desertWeight) decides where the dunes begin: the trait
// line, the heat gauge, the sandstorm, the sandstone crags, the dry thorn
// shrubs and the score theme all read it.
//
// On the dunes three things happen that happen nowhere else:
//   · the heat: under a high sun the mage's heat climbs; sandstone shade, the
//     oasis and the cool of night bring it down. Over the threshold his legs
//     and his casting slow and the sun itself starts to burn him
//   · the sandstorm: every so often a wall of sand rolls in — wind first, then
//     the storm: thickened air, a flood of sand on the wind, and a wind that
//     drags at his steps. It warns, blows and clears on its own clock
//   · sun crystal: gold spires break out of the rock and dunes; harvest them
//     with E or shatter them with a spell, and the crystal goes to the store
//     for the days of building (game.materials.sun)
import * as THREE from '../vendor/three.module.min.js';
import { biomeWeights } from './world.js';
import { noise2, smoothstep, clamp, mulberry32 } from './noise.js';
import { sfx } from './sfx.js';
import { applyPbr } from './pbrtex.js';

export const DESERT = { x: 740, z: 70, r: 430 };
export const OASIS = { x: 690, z: 150, r: 26, shadeR: 24 };

// big sandstone outcrops that throw a usable shade on the open dunes
export const SHADE_ROCKS = [
  { id: 0, x: 590, z: 30, r: 10.5, s: 1.05 },
  { id: 1, x: 720, z: -84, r: 10.0, s: 1.0 },
  { id: 2, x: 800, z: 228, r: 11.5, s: 1.15 },
  { id: 3, x: 560, z: 172, r: 9.5, s: 0.9 },
  { id: 4, x: 848, z: -120, r: 10.5, s: 1.05 },
];

const _bw = { meadow: 1, forest: 0, desert: 0 };

// 0..1: how much a point belongs to the Ash Dunes
export function desertWeight(x, z) {
  const warp = 1 + 0.18 * noise2(x * 0.0052 + 2.3, z * 0.0052 - 6.1);
  const d = Math.hypot((x - DESERT.x) * 0.92, (z - DESERT.z) * 1.02) * warp;
  let w = smoothstep(DESERT.r, DESERT.r * 0.40, d);
  // only where the land itself is sand: the field fades at the edge of the dunes
  const bw = biomeWeights(x, z, _bw);
  w *= smoothstep(0.24, 0.58, bw.desert);
  // a ragged edge, so the dunes do not read as one circle
  const edge = 0.82 + 0.36 * (noise2(x * 0.016 - 2.7, z * 0.016 + 5.1) * 0.5 + 0.5);
  return clamp(w * edge, 0, 1);
}

const TIER = {
  ultra: { rocks: 50, shrubs: 140, sand: 140, crystals: 6 },
  low: { rocks: 150, shrubs: 520, sand: 520, crystals: 12 },
  medium: { rocks: 300, shrubs: 1000, sand: 1000, crystals: 14 },
  high: { rocks: 520, shrubs: 1700, sand: 1500, crystals: 16 },
};

// the heat beats: rises under a high sun, falls in shade / at night
const HEAT_RISE = 0.028;       // per second at full sun, full desert
const HEAT_OVER = 0.72;        // past this the mage is scorched
const HEAT_SAFE = 0.55;        // and cools back below this
const SCORCH_EVERY = 1.5;      // seconds between sun burns while overheated
const SCORCH_DMG = 5;

// the storm's clock (seconds)
const STORM_FIRST = 26;
const STORM_WARN = 5.5;
const STORM_MIN = 19;
const STORM_MAX = 25;
const STORM_CLEAR = 3.0;
const STORM_CALM_MIN = 24;
const STORM_CALM_MAX = 36;

// ---------------------------------------------------------------- textures
function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 16;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 64, 0);
  grd.addColorStop(0, 'rgba(255,240,210,0)');
  grd.addColorStop(0.35, 'rgba(255,232,190,0.75)');
  grd.addColorStop(0.7, 'rgba(255,220,170,0.55)');
  grd.addColorStop(1, 'rgba(255,216,160,0)');
  g.fillStyle = grd;
  g.fillRect(0, 5, 64, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,250,230,1)');
  grd.addColorStop(0.22, 'rgba(255,226,150,0.8)');
  grd.addColorStop(0.55, 'rgba(255,190,90,0.16)');
  grd.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,246,214,0.85)';
  g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- the class
export class DesertWastes {
  constructor(scene, field, tier = 'medium', roads = null) {
    this.scene = scene;
    this.field = field;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];
    this.roads = roads;
    this.onSpark = null;
    this.onDust = null;
    this.onHarvest = null;
    this.onOverheat = null;
    this.onCooled = null;
    this.onScorch = null;
    this.onShade = null;
    this.onStormWarn = null;
    this.onStormStart = null;
    this.onStormEnd = null;
    this.onStormGust = null;

    this.state = {
      here: 0, heat: 0, overheated: false, crystalCount: 0, harvested: 0,
      stormPhase: 'calm', stormLevel: 0, storms: 0, warns: 0,
      scorchTicks: 0, shade: 'none', mode: 'none',
      rocks: 0, shrubs: 0, sand: 0,
    };

    this.root = new THREE.Group();
    this.root.name = 'ashDunes';
    scene.add(this.root);

    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3();

    this.time = 0;
    this.heat = 0;
    this.overheated = false;
    this.scorchT = 0.6;
    this.heatMode = 'none';
    this.heatHere = 0;
    this.shadeKind = null;
    this._shadeHinted = false;

    // storm machine
    this.phase = 'calm';
    this.timer = STORM_FIRST;
    this.warnT = 0;
    this.stormT = 0;
    this.stormDur = 0;
    this.clearT = 0;
    this.stormLevel = 0;
    this.stormCount = 0;
    this.warnCount = 0;
    this.gustT = 0;
    this.rng = mulberry32(20261221);
    this.windX = 0.86; this.windZ = 0.51;

    this.crystals = [];
    this.spots = [];          // crystal positions (for the harness / placement)
    this.shadeZones = SHADE_ROCKS.map((s) => ({ ...s }));
    this.shadeZones.push({ id: 'oasis', x: OASIS.x, z: OASIS.z, r: OASIS.shadeR, s: 0 });

    this._trail = this._trailPoints();
    this._buildCrystals();
    this._buildRocks();
    this._buildShrubs();
    this._buildSand();
    this.setTier(this.tierName);
  }

  _trailPoints() {
    const a = this.roads && this.roads.nodes ? this.roads.nodes.sandtrail : null;
    const b = this.roads && this.roads.nodes ? this.roads.nodes.ash : null;
    return { trail: a && a.pts ? a.pts : null, road: b && b.pts ? b.pts : null };
  }

  _offRoad(x, z, m = 2.6) {
    if (!this.roads) return 0;
    return this.roads.walkAt ? this.roads.walkAt(x, z) : 0;
  }

  // ---------------------------------------------------------------- sun crystal
  _buildCrystals() {
    const rng = mulberry32(31337);
    const cand = [];
    // two beside the oasis so the first crystals are found where the shade is
    cand.push([OASIS.x + 20, OASIS.z - 13], [OASIS.x - 21, OASIS.z + 9]);
    // one hiding on the shaded side of every big sandstone crag
    for (const s of SHADE_ROCKS) cand.push([s.x + 6.5, s.z - 5.5]);
    // along the sand trail that leaves the Ash Road for the oasis
    const tr = this._trail && this._trail.trail;
    if (tr) {
      for (let i = 10; i < tr.length - 4; i += 11) {
        const a = tr[i - 1], b = tr[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        const side = (cand.length % 2 === 0) ? 1 : -1;
        const off = 3.8 + rng() * 1.8;
        cand.push([tr[i].x + nx * side * off, tr[i].z + nz * side * off]);
      }
    }
    // a few more outcrops along the Ash Road itself through the dunes
    const rd = this._trail && this._trail.road;
    if (rd) {
      for (let i = 4; i < rd.length - 4; i += 13) {
        const p = rd[i];
        if (p.x < 440 || p.x > 900) continue;
        if (desertWeight(p.x, p.z) < 0.4) continue;
        const a = rd[i - 1], b = rd[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        const side = (cand.length % 2 === 0) ? 1 : -1;
        const off = 4.6 + rng() * 1.4;
        cand.push([p.x + nx * side * off, p.z + nz * side * off]);
      }
    }

    const spots = [];
    for (const [cx, cz] of cand) {
      if (desertWeight(cx, cz) < 0.34) continue;
      if (Math.hypot(cx - OASIS.x, cz - OASIS.z) < 12) continue;
      if (this._offRoad(cx, cz) > 0.10) continue;
      if (spots.some((s) => Math.hypot(s.x - cx, s.z - cz) < 11)) continue;
      spots.push({ x: Math.round(cx * 10) / 10, z: Math.round(cz * 10) / 10 });
    }
    // if the network was not there, scatter a ring of them across the dunes
    if (!spots.length) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.4;
        const rr = 40 + (i % 4) * 26;
        const x = DESERT.x + Math.cos(a) * rr * 1.15, z = DESERT.z + Math.sin(a) * rr;
        if (desertWeight(x, z) > 0.4) spots.push({ x: Math.round(x), z: Math.round(z) });
      }
    }
    this.spots = spots.slice(0, 18);

    const parts = [];
    const defs = [];
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      const y = this.field.sample(s.x, s.z);
      const node = {
        id: i, kind: 'sun', x: s.x, y, z: s.z, r: 2.4,
        amount: (i % 3 === 2) ? 2 : 1,
        mined: false, discovered: false, parts: [],
      };
      const count = 5 + Math.floor(rng() * 3);
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + rng() * 0.9;
        const rr = 0.20 + rng() * 0.58;
        const px = s.x + Math.cos(a) * rr, pz = s.z + Math.sin(a) * rr;
        const py = this.field.sample(px, pz);
        const h = 0.72 + rng() * 1.05;
        parts.push({
          px, py: py + h * 0.34, pz, s: h,
          rot: rng() * 6.3, tilt: (rng() - 0.5) * 0.62, vein: i,
        });
      }
      defs.push(node);
    }
    this.crystalDefs = defs;

    const geo = new THREE.OctahedronGeometry(1, 0);
    const mat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xffb24a, roughness: 0.22, metalness: 0.18, flatShading: true,
      emissive: 0xe0701a, emissiveIntensity: 0.5,
    }), 'crystal', { normal: 1.4 });
    if (mat.map) mat.emissiveMap = mat.map;
    this.crystalMat = mat;
    this.crystalMesh = new THREE.InstancedMesh(geo, mat, Math.max(1, parts.length));
    this.crystalMesh.castShadow = true; this.crystalMesh.receiveShadow = true;
    this.crystalParts = parts;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      this._e.set(p.tilt, p.rot, p.tilt * 0.5);
      this._q.setFromEuler(this._e);
      this._v.set(p.px, p.py, p.pz);
      this._s.set(p.s * 0.23, p.s * 0.78, p.s * 0.23);
      this._m.compose(this._v, this._q, this._s);
      this.crystalMesh.setMatrixAt(i, this._m);
      defs[p.vein].parts.push({ idx: i, s: p.s });
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    this.crystalMesh.computeBoundingSphere();
    this.root.add(this.crystalMesh);

    // glints: two warm sparks above every seam still standing
    const gcount = defs.length * 2;
    const gpos = new Float32Array(gcount * 3);
    const gcol = new Float32Array(gcount * 3);
    const index = [];
    for (let i = 0; i < defs.length; i++) {
      const c = defs[i];
      index.push({ a: i * 2, b: i * 2 + 1 });
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k;
        gpos[j * 3] = c.x + (k ? 0.55 : -0.5);
        gpos[j * 3 + 1] = c.y + 0.95 + k * 0.55;
        gpos[j * 3 + 2] = c.z + (k ? -0.42 : 0.5);
        gcol[j * 3] = 1.0; gcol[j * 3 + 1] = 0.80; gcol[j * 3 + 2] = 0.42;
      }
    }
    const ggeo = new THREE.BufferGeometry();
    ggeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    ggeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    const gmat = new THREE.PointsMaterial({
      size: 0.86, map: glintTexture(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
      opacity: 0.95, toneMapped: false,
    });
    this.glintMat = gmat;
    this.glintGeo = ggeo;
    this.glintCol = gcol;
    this.glintBase = gcol.slice();
    this.glintIndex = index;
    this.glints = new THREE.Points(ggeo, gmat);
    this.glints.frustumCulled = false;
    this.root.add(this.glints);

    this.crystals = defs;
    this.state.crystalCount = defs.length;
  }

  // ---------------------------------------------------------------- sandstone
  _buildRocks() {
    const rng = mulberry32(5501);
    // small weathered sandstone: hard-edged strata, flat top, warm ochre
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const strata = 1 + 0.16 * Math.sin(y * 5.2 + noise2(x * 1.6 + 2.1, z * 1.6) * 2.0);
      const n = strata * (1 + 0.18 * noise2(x * 1.9 + 3.3, z * 1.9 - 1.7) + 0.10 * noise2(y * 2.3, x * 1.1));
      p.setXYZ(i, x * n, y * 0.70 * n, z * n);
    }
    geo.computeVertexNormals();

    const rockSpots = [];
    const want = 560;
    let tries = 0;
    while (rockSpots.length < want && tries < 9000) {
      tries++;
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * DESERT.r * 0.92;
      const x = DESERT.x + Math.cos(a) * rr * 1.05;
      const z = DESERT.z + Math.sin(a) * rr * 0.95;
      const w = desertWeight(x, z);
      if (w < 0.24) continue;
      if (Math.hypot(x - OASIS.x, z - OASIS.z) < 30) continue;
      if (this._offRoad(x, z) > 0.10) continue;
      if (this.shadeZones.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 5)) continue;
      if (this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 4.5)) continue;
      const s = 0.4 + Math.pow(rng(), 1.7) * 1.9;
      const y = this.field.sample(x, z);
      rockSpots.push({
        x, y: y - s * 0.22, z, s,
        sx: s * (0.85 + rng() * 0.5), sy: s * (0.62 + rng() * 0.5), sz: s * (0.85 + rng() * 0.5),
        rot: rng() * 6.3, tiltX: (rng() - 0.5) * 0.3, tiltZ: (rng() - 0.5) * 0.3,
      });
    }
    this.rockSpots = rockSpots;
    const rockMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xb07b4c, roughness: 0.95, metalness: 0.01,
    }), 'stone', { normal: 1.2 });
    this.rockMat = rockMat;
    this.rockMesh = new THREE.InstancedMesh(geo, rockMat, Math.max(1, rockSpots.length));
    this.rockMesh.castShadow = true; this.rockMesh.receiveShadow = true;
    for (let i = 0; i < rockSpots.length; i++) {
      const r = rockSpots[i];
      this._e.set(r.tiltX, r.rot, r.tiltZ);
      this._q.setFromEuler(this._e);
      this._v.set(r.x, r.y, r.z);
      this._s.set(r.sx, r.sy, r.sz);
      this._m.compose(this._v, this._q, this._s);
      this.rockMesh.setMatrixAt(i, this._m);
    }
    this.rockMesh.instanceMatrix.needsUpdate = true;
    this.rockMesh.computeBoundingSphere();
    this.root.add(this.rockMesh);

    // the big crags: mesas of bedded sandstone whose lee side is the shade
    const bigGeo = new THREE.IcosahedronGeometry(1, 2);
    const bp = bigGeo.getAttribute('position');
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      // layered ledges: the widest shelf steps in above the base
      const band = Math.floor((y + 1) * 3.2) / 3.2 - 1;
      const shelf = 1 - 0.18 * Math.abs(Math.sin(y * 7.0 + noise2(x * 1.2, z * 1.2) * 1.4));
      const n = shelf * (1 + 0.14 * noise2(x * 1.5 + 1.1, z * 1.5 - 4.2) + 0.08 * noise2(y * 2.0, x * 1.4));
      bp.setXYZ(i, (x * 0.82 + band * 0.10) * n, (y * 0.72 + 0.22) * n, z * 0.86 * n);
    }
    bigGeo.computeVertexNormals();
    const bigMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xbb8a5b, roughness: 0.96, metalness: 0.01,
    }), 'stone', { normal: 1.25, rx: 2, ry: 2 });
    this.bigMat = bigMat;
    this.cragGroup = new THREE.Group();
    this.cragGroup.name = 'sandstoneCrags';
    for (const s of SHADE_ROCKS) {
      const y = this.field.sample(s.x, s.z);
      const g = new THREE.Group();
      const R = 11.0 * s.s;
      const main = new THREE.Mesh(bigGeo, bigMat);
      main.scale.set(R * 1.15, R * 0.78, R);
      main.position.y = R * 0.34;
      main.castShadow = true; main.receiveShadow = true;
      g.add(main);
      // a lower shoulder and a few fallen blocks at the foot
      const sh = new THREE.Mesh(bigGeo, bigMat);
      sh.scale.set(R * 0.62, R * 0.46, R * 0.58);
      sh.position.set(-R * 0.72, R * 0.14, R * 0.30);
      sh.rotation.y = 1.1;
      sh.castShadow = true; sh.receiveShadow = true;
      g.add(sh);
      const brng = mulberry32(700 + s.id * 17);
      for (let k = 0; k < 7; k++) {
        const a = brng() * Math.PI * 2, rr = R * (0.72 + brng() * 0.55);
        const bs = 0.8 + brng() * 1.9;
        const b = new THREE.Mesh(geo, rockMat);
        b.position.set(Math.cos(a) * rr, bs * 0.30, Math.sin(a) * rr);
        b.scale.set(bs * 1.1, bs * 0.7, bs);
        b.rotation.set(brng() * 0.6, brng() * 6.3, brng() * 0.6);
        b.castShadow = true; b.receiveShadow = true;
        g.add(b);
      }
      g.position.set(s.x, y - 0.3, s.z);
      g.rotation.y = s.id * 1.37 + 0.4;
      this.cragGroup.add(g);
    }
    this.root.add(this.cragGroup);
  }

  // ---------------------------------------------------------------- dry thorn
  _buildShrubs() {
    const rng = mulberry32(8821);
    const spots = [];
    let tries = 0;
    while (spots.length < 1900 && tries < 30000) {
      tries++;
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * DESERT.r * 0.90;
      const x = DESERT.x + Math.cos(a) * rr * 1.06;
      const z = DESERT.z + Math.sin(a) * rr * 0.94;
      const w = desertWeight(x, z);
      if (w < 0.20) continue;
      if (Math.hypot(x - OASIS.x, z - OASIS.z) < 14) continue;
      if (this._offRoad(x, z) > 0.08) continue;
      if (this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.2)) continue;
      spots.push({ x, z, s: 0.55 + rng() * 0.75, rot: rng() * 6.3, v: rng() });
    }
    this.shrubSpots = spots;
    // four crossed dry branches per shrub, each its own instanced mesh
    const mat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0x8f6b40, roughness: 0.96, metalness: 0.0,
    }), 'wood', { normal: 1.0 });
    this.shrubMat = mat;
    const branches = [
      { geo: new THREE.ConeGeometry(0.045, 1.15, 4), ry: 0.0, tilt: 0.28 },
      { geo: new THREE.ConeGeometry(0.040, 0.98, 4), ry: 1.7, tilt: 0.46 },
      { geo: new THREE.ConeGeometry(0.038, 0.88, 4), ry: 3.1, tilt: 0.34 },
      { geo: new THREE.ConeGeometry(0.034, 0.74, 4), ry: 4.6, tilt: 0.58 },
    ];
    this.shrubMeshes = [];
    for (let b = 0; b < branches.length; b++) {
      const br = branches[b];
      br.geo.translate(0, 0.52, 0);
      const mesh = new THREE.InstancedMesh(br.geo, mat, Math.max(1, spots.length));
      mesh.castShadow = false; mesh.receiveShadow = false;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const y = this.field.sample(s.x, s.z);
        const sc = s.s * (0.8 + 0.5 * ((i + b * 3) % 5) / 5);
        this._e.set(Math.sin(s.rot + b) * br.tilt, br.ry + s.rot, Math.cos(s.rot * 1.7 + b) * br.tilt);
        this._q.setFromEuler(this._e);
        this._v.set(s.x + Math.cos(s.rot + b * 1.6) * 0.1 * sc, y - 0.04, s.z + Math.sin(s.rot + b * 1.6) * 0.1 * sc);
        this._s.set(sc, sc, sc);
        this._m.compose(this._v, this._q, this._s);
        mesh.setMatrixAt(i, this._m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
      this.shrubMeshes.push(mesh);
    }
  }

  // ---------------------------------------------------------------- sand on the wind
  _buildSand() {
    const rng = mulberry32(9431);
    const n = 1500;
    this.sandCount = n;
    this.sandSeeds = [];
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.sandSeeds.push({
        ox: (rng() - 0.5) * 64, oy: rng() * 26, oz: (rng() - 0.5) * 64,
        sp: 0.65 + rng() * 0.85, ph: rng() * 6.3, bob: 0.4 + rng() * 1.2,
      });
      pos[i * 3] = 0; pos[i * 3 + 1] = -999; pos[i * 3 + 2] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.72, map: streakTexture(), transparent: true, depthWrite: false,
      opacity: 0, color: 0xf2d09a, sizeAttenuation: true, blending: THREE.NormalBlending,
      toneMapped: false,
    });
    this.sandMat = mat;
    this.sandGeo = geo;
    this.sand = new THREE.Points(geo, mat);
    this.sand.frustumCulled = false;
    this.sand.visible = false;
    this._sandDrift = 0;
    this.root.add(this.sand);
  }

  _updateSand(dt, playerPos, level) {
    const n = this.cfg.sand;
    this.sandGeo.setDrawRange(0, n);
    if (level <= 0.02 || !playerPos) {
      this.sand.visible = false;
      this.state.sand = 0;
      return;
    }
    this.sand.visible = true;
    this.state.sand = n;
    // the whole grain field rides the wind; it wraps in a box around the mage
    const speed = 19 + 16 * level;
    this._sandDrift += speed * dt;
    const wx = this.windX, wz = this.windZ;
    const wl = Math.hypot(wx, wz) || 1;
    const ux = wx / wl, uz = wz / wl;
    const arr = this.sandGeo.attributes.position.array;
    const half = 32;
    for (let i = 0; i < n; i++) {
      const s = this.sandSeeds[i];
      const tt = this.time * s.sp + s.ph;
      const along = (s.ox * ux + s.oz * uz + this._sandDrift * s.sp + 640) % 64 - 32;
      const across = (-s.ox * uz + s.oz * ux + Math.sin(tt * 0.7) * 1.4 + 640) % 64 - 32;
      const dy = ((s.oy + Math.sin(tt * 1.3) * s.bob) % 26 + 26) % 26 - 1.5;
      arr[i * 3] = playerPos.x + ux * along - uz * across;
      arr[i * 3 + 1] = playerPos.y + dy + 0.8;
      arr[i * 3 + 2] = playerPos.z + uz * along + ux * across;
    }
    this.sandGeo.attributes.position.needsUpdate = true;
    this.sandMat.opacity = clamp(level * 0.96, 0, 0.95);
    this.sandMat.size = 0.58 + 0.42 * level;
    void half;
  }

  // ---------------------------------------------------------------- shade
  // 'oasis' under the palms and pavilion, 'rock' in the lee of a sandstone crag
  shadeAt(pos) {
    if (!pos) return null;
    if (Math.hypot(pos.x - OASIS.x, pos.z - OASIS.z) < OASIS.shadeR) return 'oasis';
    for (const s of SHADE_ROCKS) {
      if (Math.hypot(pos.x - s.x, pos.z - s.z) < s.r) return 'rock';
    }
    return null;
  }

  // ---------------------------------------------------------------- crystal API
  blast(pos, big = false) {
    const r = big ? 7.2 : 4.0;
    let mined = 0;
    for (const v of this.crystals) {
      if (v.mined) continue;
      const d = Math.hypot(v.x - pos.x, v.y + 0.4 - pos.y, v.z - pos.z);
      if (d < r + 0.8) {
        if (this.harvestCrystal(v, big ? 'meteor' : 'spell')) mined++;
      }
    }
    return { mined };
  }

  onProjectileHit(pr) {
    const p = pr.pos;
    for (const v of this.crystals) {
      if (v.mined) continue;
      const d = Math.hypot(v.x - p.x, v.y + 0.5 - p.y, v.z - p.z);
      if (d < (pr.kind === 'meteor' ? 3.0 : 2.2)) {
        return new THREE.Vector3(v.x, v.y + 0.6, v.z);
      }
    }
    return null;
  }

  nearestCrystal(pos, maxDist = 3.6) {
    let best = null, bestD = maxDist;
    for (const v of this.crystals) {
      if (v.mined) continue;
      const dy = v.y - pos.y;
      if (Math.abs(dy) > 4.5) continue;
      const d = Math.hypot(v.x - pos.x, v.z - pos.z);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  harvestCrystal(node, how = 'hand') {
    if (!node || node.mined) return false;
    node.mined = true;
    node.how = how;
    this.state.harvested++;
    for (const part of node.parts) {
      this._e.set(0, 0, 0);
      this._q.setFromEuler(this._e);
      this._v.set(0, -500, 0);
      this._s.set(0.0001, 0.0001, 0.0001);
      this._m.compose(this._v, this._q, this._s);
      this.crystalMesh.setMatrixAt(part.idx, this._m);
      this.crystalMesh.instanceMatrix.needsUpdate = true;
    }
    const gi = this.glintIndex[node.id];
    if (gi) {
      for (const j of [gi.a, gi.b]) {
        this.glintBase[j * 3] = 0; this.glintBase[j * 3 + 1] = 0; this.glintBase[j * 3 + 2] = 0;
        this.glintCol[j * 3] = 0; this.glintCol[j * 3 + 1] = 0; this.glintCol[j * 3 + 2] = 0;
      }
      this.glintGeo.attributes.color.needsUpdate = true;
    }
    sfx.sunMine(how);
    if (this.onSpark) this.onSpark(node.x, node.y + 0.8, node.z, 11, 1.0);
    if (this.onDust) this.onDust(node.x, node.y + 0.4, node.z, 3);
    if (this.onHarvest) this.onHarvest(node, how);
    return true;
  }

  // ---------------------------------------------------------------- storm API
  // used by the verification harness: pull the storm forward
  triggerStorm(immediate = false) {
    if (this.phase === 'storm') return { phase: this.phase, level: this.stormLevel };
    this.phase = 'warn';
    this.warnT = immediate ? 0.02 : STORM_WARN;
    if (this.onStormWarn && !immediate) this.onStormWarn();
    return { phase: this.phase, warnT: this.warnT };
  }

  _beginStorm() {
    this.phase = 'storm';
    this.stormDur = STORM_MIN + this.rng() * (STORM_MAX - STORM_MIN);
    this.stormT = this.stormDur;
    this.stormCount++;
    this.state.storms = this.stormCount;
    this.gustT = 0;
    if (this.onStormStart) this.onStormStart();
  }

  // ---------------------------------------------------------------- update
  setTier(tier) {
    const name = TIER[tier] ? tier : 'medium';
    this.tierName = name;
    this.cfg = TIER[name];
    if (this.rockMesh) { this.rockMesh.count = Math.min(this.cfg.rocks, this.rockSpots.length); }
    if (this.shrubMeshes) {
      for (const m of this.shrubMeshes) m.count = Math.min(this.cfg.shrubs, this.shrubSpots.length);
    }
    this.crystalMesh.count = this.crystalParts.length;
    this.state.rocks = this.rockMesh ? this.rockMesh.count : 0;
    this.state.shrubs = this.shrubMeshes ? this.shrubMeshes[0].count : 0;
    this.state.sand = this.sand.visible ? this.cfg.sand : 0;
  }

  setPixelRatio(r) {
    this.dpr = r;
  }

  update(dt, ctx = {}) {
    const {
      camera, playerPos, player, night = 0, sunY = 0.8, tier,
      active = true, windX = 0.86, windZ = 0.51,
    } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    this.time += dt;
    if (windX || windZ) {
      const wl = Math.hypot(windX, windZ) || 1;
      this.windX = windX / wl; this.windZ = windZ / wl;
    }
    const here = playerPos ? desertWeight(playerPos.x, playerPos.z) : 0;
    this.heatHere = here;
    this.state.here = +here.toFixed(3);

    // ---- quiet visuals always run: the crystals breathe with the hour
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 2.1);
    if (this.crystalMat) this.crystalMat.emissiveIntensity = 0.42 + 0.22 * pulse + night * 0.30;
    if (this.glints) {
      const c = this.glintCol, b = this.glintBase;
      const k = 0.68 + 0.32 * Math.sin(this.time * 3.1);
      for (let i = 0; i < c.length; i++) c[i] = b[i] * k;
      this.glintGeo.attributes.color.needsUpdate = true;
      this.glintMat.size = 0.78 + 0.26 * Math.sin(this.time * 2.0);
      this.glints.visible = here > 0.02;
    }

    // ---- while the world is not live (title screen, a cutscene, a menu, or
    // the mage lying fallen) the heat holds, the storm clock stops and the sand
    // hangs where it was. Only the quiet glow above keeps going.
    if (!active) {
      this.state.heat = +this.heat.toFixed(3);
      this.state.overheated = this.overheated;
      this.state.stormPhase = this.phase;
      this.state.stormLevel = +this.stormLevel.toFixed(3);
      this.state.mode = 'paused';
      this.state.shade = this.shadeKind || 'none';
      if (playerPos) this._updateSand(dt * 0.25, playerPos, this.stormLevel * 0.6 * clamp(here * 1.2, 0, 1));
      return;
    }

    // ---- the storm clock
    let raw = 0;
    if (this.phase === 'calm') {
      if (here > 0.30) {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.phase = 'warn';
          this.warnT = STORM_WARN;
          this.warnCount++;
          this.state.warns = this.warnCount;
          if (this.onStormWarn) this.onStormWarn();
        }
      }
    } else if (this.phase === 'warn') {
      this.warnT -= dt;
      raw = 0.16 * (1 - Math.max(0, this.warnT) / STORM_WARN);
      if (this.warnT <= 0) {
        this._beginStorm();
      }
    } else if (this.phase === 'storm') {
      this.stormT -= dt;
      const age = this.stormDur - this.stormT;
      raw = Math.min(1, age / 2.2) * Math.min(1, Math.max(0, this.stormT) / 4.0);
      if (this.stormT <= 0) {
        this.phase = 'clear';
        this.clearT = STORM_CLEAR;
        if (this.onStormEnd) this.onStormEnd();
      }
      // the howl of the wind: a gust every few seconds
      this.gustT -= dt;
      if (this.gustT <= 0 && raw > 0.25) {
        this.gustT = 2.1 + this.rng() * 1.1;
        if (this.onStormGust) this.onStormGust(raw);
      }
    } else if (this.phase === 'clear') {
      this.clearT -= dt;
      raw = 0;
      if (this.clearT <= 0) {
        this.phase = 'calm';
        this.timer = STORM_CALM_MIN + this.rng() * (STORM_CALM_MAX - STORM_CALM_MIN);
      }
    }
    const hereVis = clamp(here * 1.35, 0, 1);
    const wantLevel = raw * hereVis;
    // the sand does not snap: it thickens and thins with a short lag
    this.stormLevel += (wantLevel - this.stormLevel) * Math.min(1, dt * (wantLevel > this.stormLevel ? 2.6 : 1.4));
    if (this.stormLevel < 0.002) this.stormLevel = 0;
    this.state.stormPhase = this.phase;
    this.state.stormLevel = +this.stormLevel.toFixed(3);

    // ---- the heat
    const shade = this.shadeAt(playerPos);
    this.shadeKind = shade;
    this.state.shade = shade || 'none';
    const sun = clamp((sunY - 0.08) / 0.42, 0, 1) * (1 - 0.8 * this.stormLevel) * (1 - night * 0.9);
    let delta = 0, mode = 'none';
    if (here > 0.06) {
      if (shade === 'oasis') { delta = -0.07 * here - 0.015; mode = 'oasis'; }
      else if (shade === 'rock') { delta = -0.05 * here; mode = 'shade'; }
      else if (this.stormLevel > 0.3) { delta = -0.04 * here; mode = 'storm'; }
      else if (sun < 0.05) { delta = -0.05 * here; mode = 'night'; }
      else { delta = HEAT_RISE * here * sun; mode = 'sun'; }

      // standing in cooling shade while the blood is still hot: say it once
      if ((mode === 'oasis' || mode === 'shade') && this.heat > 0.18) {
        if (!this._shadeHinted) {
          this._shadeHinted = true;
          if (this.onShade) this.onShade(mode);
        }
      } else if (mode === 'sun' && this.heat < 0.12) {
        this._shadeHinted = false;
      }
    } else {
      delta = -0.09;
      mode = 'away';
      if (this.heat <= 0.001) this._shadeHinted = false;
    }
    this.heat = clamp(this.heat + delta * (delta > 0 ? (this.heatScale || 1) : 1) * dt, 0, 1);
    this.heatMode = mode;

    if (!this.overheated && this.heat >= HEAT_OVER) {
      this.overheated = true;
      this.scorchT = 0.5;
      if (this.onOverheat) this.onOverheat();
    }
    if (this.overheated) {
      this.scorchT -= dt;
      if (this.scorchT <= 0) {
        this.scorchT = SCORCH_EVERY;
        this.state.scorchTicks++;
        if (this.onScorch) this.onScorch(SCORCH_DMG);
      }
      if (this.heat <= HEAT_SAFE) {
        this.overheated = false;
        if (this.onCooled) this.onCooled();
      }
    }

    this.state.heat = +this.heat.toFixed(3);
    this.state.overheated = this.overheated;
    this.state.mode = mode;

    // ---- sand in the air
    if (playerPos) this._updateSand(dt, playerPos, this.stormLevel);
  }

  snapshot() {
    return {
      here: this.state.here,
      heat: +this.heat.toFixed(3),
      overheated: this.overheated,
      mode: this.heatMode,
      shade: this.shadeKind || 'none',
      stormPhase: this.phase,
      stormLevel: +this.stormLevel.toFixed(3),
      stormTimer: +Math.max(0, this.timer).toFixed(1),
      stormT: +Math.max(0, this.stormT).toFixed(1),
      warnT: +Math.max(0, this.warnT).toFixed(1),
      storms: this.stormCount,
      warns: this.warnCount,
      scorchTicks: this.state.scorchTicks,
      crystals: this.crystals.length,
      harvested: this.state.harvested,
      crystalList: this.crystals.map((v) => ({
        id: v.id, x: +v.x.toFixed(1), y: +v.y.toFixed(1), z: +v.z.toFixed(1), amount: v.amount,
        mined: v.mined, how: v.how || null,
      })),
      rocks: this.state.rocks,
      shrubs: this.state.shrubs,
      sand: this.state.sand,
      shadeRocks: SHADE_ROCKS.map((s) => ({ id: s.id, x: s.x, z: s.z, r: s.r })),
    };
  }
}
