// The crystal cavern — the depth under the frost cave's throat.
//
// One centreline runs from the mouth down into the hill: a throat, a first hall
// where the crystals begin, a passage hung with stone teeth, a chasm crossed by
// a broken bridge, a black pool, and at the bottom the crystal heart. The tunnel
// is one ring-swept shell (floor, walls, ceiling) so every surface the staff
// light touches is a real surface; the floor it stands on is the same centreline
// read back analytically, which is what keeps the mage walking on rock instead
// of on the heightfield above him.
//
// Light is the whole point: the sun and the sky are shut out by depth, four
// crystal clusters carry small point lights, and the mage's staff is the lamp
// he explores with. Every mined cluster leaves its glow behind in the dark.
import * as THREE from '../vendor/three.module.min.js';
import { fbm, smoothstep, clamp, lerp, mulberry32, noise2 } from './noise.js';
import { rockDetail } from './textures.js';
import { sfx } from './sfx.js';
import { applyPbr } from './pbrtex.js';

// the throat of the frost cave (landmarks.js 'cave'), and the survey plan of the
// passages below it. y is metres above the water line; w is half width, h is the
// roof height over the floor.
export const CAVE = {
  mouth: { x: -318, z: -296 },
  portal: { x: -318.6, z: -294.4, r: 2.8 },
  outside: { x: -319.6, z: -291.6 },
  entryS: 5.0,
  exitS: 0.9,
};
export const CAVE_MOUTH_Y = 82.95;

// x, z, floor y, half width, roof height
const NODES = [
  { x: -316.5, z: -297.4, y: 77.4, w: 2.3, h: 3.0 },
  { x: -318.4, z: -299.6, y: 76.4, w: 2.8, h: 3.8 },
  { x: -321.6, z: -302.0, y: 75.8, w: 3.6, h: 4.8 },
  { x: -326.2, z: -304.4, y: 73.2, w: 5.4, h: 7.2 },
  { x: -331.6, z: -306.6, y: 70.2, w: 8.6, h: 10.2 },
  { x: -337.4, z: -309.0, y: 67.0, w: 8.0, h: 9.4 },
  { x: -342.2, z: -312.6, y: 63.6, w: 5.4, h: 7.0 },
  { x: -345.6, z: -317.6, y: 60.4, w: 4.0, h: 6.0 },
  { x: -348.0, z: -323.4, y: 57.4, w: 4.4, h: 6.4 },
  { x: -349.6, z: -329.8, y: 54.6, w: 5.6, h: 7.4 },
  { x: -350.2, z: -336.6, y: 52.4, w: 6.4, h: 8.2 },
  { x: -349.0, z: -343.4, y: 51.2, w: 6.6, h: 8.4 },
  { x: -346.2, z: -350.0, y: 50.4, w: 5.8, h: 8.0 },
  { x: -341.8, z: -356.0, y: 48.8, w: 6.0, h: 7.8 },
  { x: -336.0, z: -361.4, y: 47.0, w: 9.2, h: 10.6 },
  { x: -328.6, z: -365.6, y: 45.4, w: 8.4, h: 9.6 },
  { x: -321.0, z: -369.0, y: 43.8, w: 5.2, h: 6.6 },
  { x: -312.6, z: -372.2, y: 42.4, w: 7.6, h: 9.4 },
  { x: -304.0, z: -375.6, y: 41.0, w: 10.6, h: 12.4 },
  { x: -296.0, z: -379.0, y: 40.2, w: 8.2, h: 10.0 },
];

// the survey line the parchment map draws once the cavern has been found
const CAVE_PLAN = NODES.map((n) => [n.x, n.z]);
export { CAVE_PLAN };

const CHASM = { from: 11, to: 12, depth: 19.5, half: 1.75 };
const POOL = { from: 14, to: 15, r: 6.6 };
const HEART = { from: 18, to: 19, r: 7.4 };

const TIER = {
  ultra: { shards: 1, teeth: 16, rubble: 12, mist: 40, lights: 1, halos: 4 },
  low: { shards: 1, teeth: 34, rubble: 26, mist: 120, lights: 1, halos: 10 },
  medium: { shards: 1, teeth: 62, rubble: 48, mist: 260, lights: 2, halos: 16 },
  high: { shards: 1, teeth: 92, rubble: 74, mist: 440, lights: 3, halos: 24 },
};

const PROFILE = [
  // floor, right to left, with a shallow dish worn in the middle
  [0.90, 0.000], [0.60, 0.012], [0.28, 0.020], [0.0, 0.022], [-0.28, 0.020], [-0.60, 0.012], [-0.90, 0.000],
  // left wall
  [-0.98, 0.10], [-1.00, 0.28], [-0.975, 0.50],
  // roof
  [-0.84, 0.70], [-0.58, 0.86], [-0.29, 0.955], [0.0, 0.99], [0.29, 0.955], [0.58, 0.86], [0.84, 0.70],
  // right wall
  [0.975, 0.50], [1.00, 0.28], [0.98, 0.10],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function glowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.22, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// the crystal families: a cold blue-white seam, a violet one and an ember one
const FAMILIES = [
  { color: 0x9fe8ff, emissive: 0x2e9fd8, light: 0x74d8ff },
  { color: 0xc9a8ff, emissive: 0x7b45d8, light: 0xa07bff },
  { color: 0xffd39a, emissive: 0xd87a24, light: 0xffb060 },
];

export class CrystalCavern {
  constructor(scene, field, tier = 'medium', roads = null) {
    this.scene = scene;
    this.field = field;
    this.roads = roads;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];

    this.onHarvest = null;
    this.onEnter = null;
    this.onLeave = null;
    this.onFall = null;
    this.onFirst = null;
    this.onSpark = null;
    this.onDust = null;

    this.inside = false;
    this.depth = 0;             // 0 at the mouth, 1 at the heart
    this.darkness = 0;          // how much of the sun is shut out, 0..1
    this.transition = null;
    this.time = 0;
    this.echo = 0;
    this.firstSeen = false;
    this.state = {
      here: 0, depth: 0, dark: 0, crystals: 0, harvested: 0, lights: 0,
      steps: 0, drips: 0, fell: 0, minted: 0, echo: 0,
      underground: true, portal: false, atExit: false,
    };

    this.root = new THREE.Group();
    this.root.name = 'crystalCavern';
    this.root.visible = false;
    scene.add(this.root);

    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3();
    this.rng = mulberry32(20261223);

    this.path = this._buildPath();
    const ns = this.nodeS;
    this.gap = {
      s0: ns[CHASM.from],
      s1: ns[CHASM.to],
      deck: (this._sampleIndex(ns[CHASM.from]).y + this._sampleIndex(ns[CHASM.to]).y) * 0.5 + 0.12,
    };
    this.length = this.path[this.path.length - 1].s;
    this.lastSafe = { x: CAVE.mouth.x, y: CAVE_MOUTH_Y, z: CAVE.mouth.z };

    this._buildShell();
    this._buildCrystals();
    this._buildTeeth();
    this._buildPool();
    this._buildBridge();
    this._buildProps();
    this._buildMist();
    this._buildLights();
    this.setTier(this.tierName);
  }

  // ------------------------------------------------------------------ path
  _buildPath() {
    const out = [];
    const step = 1.55;
    const marks = [];
    for (let i = 0; i < NODES.length - 1; i++) {
      const a = NODES[Math.max(0, i - 1)], b = NODES[i];
      const c = NODES[i + 1], d = NODES[Math.min(NODES.length - 1, i + 2)];
      const seg = Math.hypot(c.x - b.x, c.z - b.z);
      const n = Math.max(1, Math.round(seg / step));
      marks.push(out.length);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        out.push({
          x: catmull(a.x, b.x, c.x, d.x, t),
          z: catmull(a.z, b.z, c.z, d.z, t),
          y: catmull(a.y, b.y, c.y, d.y, t),
          w: catmull(a.w, b.w, c.w, d.w, t),
          h: catmull(a.h, b.h, c.h, d.h, t),
          s: 0, dx: 0, dz: 1, rx: 1, rz: 0,
        });
      }
    }
    out.push({ ...NODES[NODES.length - 1], s: 0, dx: 0, dz: 1, rx: 1, rz: 0 });
    marks.push(out.length - 1);
    let s = 0;
    for (let i = 0; i < out.length; i++) {
      if (i > 0) s += Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
      out[i].s = s;
    }
    this.nodeS = marks.map((i) => out[Math.min(i, out.length - 1)].s);
    for (let i = 0; i < out.length; i++) {
      const p = out[Math.max(0, i - 1)], n = out[Math.min(out.length - 1, i + 1)];
      let dx = n.x - p.x, dz = n.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      out[i].dx = dx; out[i].dz = dz;
      out[i].rx = dz; out[i].rz = -dx;
    }
    return out;
  }

  // the ring nearest an arc length (both ends included)
  _sampleIndex(s) {
    const P = this.path;
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (P[mid].s <= s) lo = mid; else hi = mid;
    }
    return (P[hi].s - s) < (s - P[lo].s) ? P[hi] : P[lo];
  }

  // the sample at an arc length, interpolated between the two nearest rings
  sampleAt(s) {
    const P = this.path;
    s = clamp(s, 0, this.length);
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (P[mid].s <= s) lo = mid; else hi = mid;
    }
    const a = P[lo], b = P[hi];
    const t = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return {
      x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t),
      w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), s,
      dx: lerp(a.dx, b.dx, t), dz: lerp(a.dz, b.dz, t),
      rx: lerp(a.rx, b.rx, t), rz: lerp(a.rz, b.rz, t),
    };
  }

  // the ring standing at a plan node
  node(i) {
    return this._sampleIndex(this.nodeS[i]);
  }

  // the nearest ring to a point, with the signed lateral offset and arc length
  nearest(x, z) {
    const P = this.path;
    let best = null, bestD = Infinity;
    for (let i = 0; i < P.length; i++) {
      const dx = x - P[i].x, dz = z - P[i].z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = P[i]; }
    }
    if (!best) return null;
    const dx = x - best.x, dz = z - best.z;
    return {
      x: best.x, z: best.z, y: best.y, w: best.w, h: best.h, s: best.s,
      lat: dx * best.rx + dz * best.rz,
      dist: Math.sqrt(bestD),
      dx: best.dx, dz: best.dz, rx: best.rx, rz: best.rz,
    };
  }

  _rubble(x, z) {
    return (fbm(x * 0.30 + 4.4, z * 0.30 - 2.2, 2, 2.0, 0.5) * 0.5) * 0.26;
  }

  _pitAt(s) {
    const g = this.gap;
    if (!g) return 0;
    const a = smoothstep(g.s0 - 1.2, g.s0 + 2.2, s);
    const b = smoothstep(g.s1 + 1.2, g.s1 - 2.2, s);
    return CHASM.depth * Math.min(a, b);
  }

  // where the rock floor is under a point inside the cavern
  floorAt(x, z) {
    const q = this.nearest(x, z);
    if (!q) return null;
    if (Math.abs(q.lat) > q.w * 1.02) return null;
    let y = q.y + this._rubble(x, z);
    if (q.s > this.gap.s0 - 0.4 && q.s < this.gap.s1 + 0.4) {
      if (Math.abs(q.lat) <= CHASM.half) y = Math.max(y, this.gap.deck);
      else y = q.y - this._pitAt(q.s) + this._rubble(x, z);
    }
    return y;
  }

  // the rock floor under a point while the mage is inside: the tunnel floor,
  // clamped to the walkable width so a step past the wall still lands on stone
  groundOverride(x, z) {
    if (!this.inside) return null;
    const q = this.nearest(x, z);
    if (!q) return null;
    const lat = clamp(q.lat, -q.w + 0.4, q.w - 0.4);
    const f = this.floorAt(q.x + q.rx * lat, q.z + q.rz * lat);
    return typeof f === 'number' ? f : q.y;
  }

  ceilingAt(x, z) {
    const q = this.nearest(x, z);
    if (!q) return null;
    return q.y + q.h * 0.94;
  }

  // the walkable point on the centreline closest to a place, for placing things
  at(s, lat = 0, up = 0) {
    const p = this.sampleAt(s);
    return {
      x: p.x + p.rx * lat, y: p.y + up, z: p.z + p.rz * lat,
      p, lat, up,
    };
  }

  // ----------------------------------------------------------------- shell
  _buildShell() {
    const P = this.path;
    const rings = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const warp = fbm(p.x * 0.085 + 3.1, p.z * 0.085 - 1.7, 3, 2.0, 0.5);
      const w = p.w * (0.92 + 0.16 * (warp * 0.5 + 0.5));
      const h = p.h * (0.90 + 0.18 * (fbm(p.x * 0.07 - 5.2, p.z * 0.07 + 4.1, 3, 2.0, 0.5) * 0.5 + 0.5));
      const pit = this._pitAt(p.s);
      const ring = [];
      for (let k = 0; k < PROFILE.length; k++) {
        const [u, v] = PROFILE[k];
        const n = fbm(p.x * 0.16 + u * 2.3, p.z * 0.16 + v * 2.3, 3, 2.1, 0.5);
        const n2 = fbm(p.x * 0.42 - u * 1.1, p.z * 0.42 + v * 1.4, 2, 2.0, 0.5);
        const uu = u * (1 + n * 0.10 + n2 * 0.035);
        let x = p.x + p.rx * uu * w;
        let z = p.z + p.rz * uu * w;
        let y;
        if (v <= 0.03) {
          // the floor: the same rubble the walker stands on
          y = p.y + this._rubble(x, z) - pit;
        } else {
          const vv = v * (1 + n * 0.12 + n2 * 0.05);
          y = p.y + vv * h;
          // the pit walls fall away under the floor line
          if (pit > 0.01 && v < 0.16) y -= pit * (1 - smoothstep(0.0, 0.16, v));
        }
        ring.push([x, y, z, u, v, w, h, p.s]);
      }
      rings.push(ring);
    }

    const n = PROFILE.length;
    const pos = [], uv = [], col = [], idx = [];
    const c = new THREE.Color();
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      for (let k = 0; k < n; k++) {
        const [x, y, z, u, v, w, h, s] = ring[k];
        pos.push(x, y, z);
        uv.push((s / 7.0) + u * 0.22, v * 0.9 + (s % 13) * 0.03);
        // damp dark stone low down, a colder sheen on the roof, a little ochre
        const damp = 1 - smoothstep(0.05, 0.42, v);
        const shade = 0.72 + 0.28 * (fbm(x * 0.5 + 2.2, z * 0.5 - 3.3, 2, 2.0, 0.5) * 0.5 + 0.5);
        c.setRGB(0.52 * shade - damp * 0.14, 0.50 * shade - damp * 0.12, 0.47 * shade - damp * 0.10);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        const a = i * n + k, b = i * n + k2, cc = (i + 1) * n + k, d = (i + 1) * n + k2;
        idx.push(a, cc, b, b, cc, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // the tunnel is seen from inside: turn every normal that faces out of the rock
    const nrm = geo.getAttribute('normal');
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      let cx = 0, cz = 0, cy = 0;
      for (let k = 0; k < n; k++) { cx += ring[k][0]; cy += ring[k][1]; cz += ring[k][2]; }
      cx /= n; cy /= n; cz /= n;
      for (let k = 0; k < n; k++) {
        const vi = i * n + k;
        const dx = ring[k][0] - cx, dy = ring[k][1] - cy, dz = ring[k][2] - cz;
        if (nrm.getX(vi) * dx + nrm.getY(vi) * dy + nrm.getZ(vi) * dz > 0) {
          nrm.setXYZ(vi, -nrm.getX(vi), -nrm.getY(vi), -nrm.getZ(vi));
        }
      }
    }
    nrm.needsUpdate = true;
    geo.computeBoundingSphere();

    const map = rockDetail(512);
    map.repeat.set(6, 2.4);
    const bump = rockDetail(256);
    bump.repeat.set(11, 4);
    const mat = new THREE.MeshStandardMaterial({
      map, bumpMap: bump, bumpScale: 1.15, vertexColors: true,
      color: 0x8f8b81, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide,
    });
    applyPbr(mat, 'stone', { map: false, rx: 2, ry: 1, normal: 1.2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'cavernShell';
    this.root.add(mesh);
    this.shell = mesh;
    this.ringCount = rings.length;
  }

  // --------------------------------------------------------------- crystals
  _buildCrystals() {
    const rng = mulberry32(7717);
    const spots = [];
    const push = (s, lat, up, scale, fam) => spots.push({ s, lat, up, scale, fam });
    // the first hall: the first glow the mage ever sees down here
    push(this.nodeS[4] - 2.5, -this.node(4).w * 0.72, 1.1, 1.15, 0);
    push(this.nodeS[5] + 1.0, this.node(5).w * 0.70, 2.6, 1.0, 0);
    push(this.nodeS[6], -this.node(6).w * 0.62, 3.4, 0.8, 1);
    // the passage of teeth
    for (let i = 7; i <= 10; i += 1) {
      const p = this.node(i);
      push(this.nodeS[i] + rng() * 2.2, (i % 2 ? 1 : -1) * p.w * 0.68, 1.4 + rng() * 3.2, 0.72 + rng() * 0.35, (i + 1) % 3);
    }
    // the high ledge above the chasm, where the bridge is first seen
    push(this.nodeS[11] - 1.0, -this.node(11).w * 0.80, 5.6, 1.25, 0);
    push(this.nodeS[12] + 0.6, this.node(12).w * 0.78, 1.0, 0.9, 2);
    // the pool chamber: a ring of them around the black water
    const pc = this.node(14);
    const pcS = this.nodeS[14];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      push(pcS + Math.sin(a) * 4.2, Math.cos(a) * pc.w * 0.7, 0.6 + rng() * 1.2, 0.85 + rng() * 0.5, i % 3);
    }
    // the heart: the biggest seam of all, and two flanking walls
    const hc = this.node(18);
    const hcS = this.nodeS[18];
    push(hcS + 1.2, hc.w * 0.52, 0.4, 2.4, 0);
    push(hcS - 2.6, -hc.w * 0.74, 2.2, 1.4, 1);
    push(hcS + 3.2, hc.w * 0.76, 3.0, 1.5, 2);
    push(hcS + 5.0, -hc.w * 0.62, 1.2, 1.1, 0);
    push(hcS - 0.4, hc.w * 0.30, 0.35, 1.05, 2);
    push(this.nodeS[19] - 1.0, 0, 0.3, 1.9, 2);

    this.spots = spots;
    const defs = [];
    const shardParts = [[], [], []];
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const a = this.at(sp.s, sp.lat, sp.up);
      const node = {
        id: i, x: a.x, y: a.y, z: a.z, s: sp.s, lat: sp.lat, up: sp.up,
        fam: sp.fam, scale: sp.scale, mined: false, amount: 1 + (i % 3 === 0 ? 1 : 0),
        r: 2.4, parts: [],
      };
      const count = 4 + Math.floor(rng() * 4);
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + rng() * 0.8;
        const rr = 0.12 + rng() * 0.42;
        const px = a.x + Math.cos(ang) * rr;
        const pz = a.z + Math.sin(ang) * rr;
        const hgt = (0.45 + rng() * 1.05) * sp.scale;
        const py = a.y + hgt * 0.32;
        shardParts[sp.fam].push({
          x: px, y: py, z: pz, s: hgt,
          rot: rng() * 6.3, tilt: (rng() - 0.5) * 0.7, node: i,
        });
      }
      defs.push(node);
    }
    this.crystals = defs;

    this.crystalMats = [];
    this.crystalMeshes = [];
    for (let f = 0; f < 3; f++) {
      const parts = shardParts[f];
      const mat = applyPbr(new THREE.MeshStandardMaterial({
        color: FAMILIES[f].color, emissive: FAMILIES[f].emissive, emissiveIntensity: 1.5,
        roughness: 0.22, metalness: 0.14, flatShading: true,
      }), 'crystal', { normal: 1.4 });
      if (mat.map) mat.emissiveMap = mat.map;
      const geo = new THREE.OctahedronGeometry(1, 0);
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, parts.length));
      mesh.castShadow = false; mesh.receiveShadow = true;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        this._e.set(p.tilt, p.rot, p.tilt * 0.6);
        this._q.setFromEuler(this._e);
        this._v.set(p.x, p.y, p.z);
        this._s.set(p.s * 0.22, p.s * 0.80, p.s * 0.22);
        this._m.compose(this._v, this._q, this._s);
        mesh.setMatrixAt(i, this._m);
        defs[p.node].parts.push({ fam: f, idx: i });
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
      this.crystalMats.push(mat);
      this.crystalMeshes.push(mesh);
    }

    // the halo each seam throws into the dark: one point per cluster
    const hpos = new Float32Array(defs.length * 3);
    const hcol = new Float32Array(defs.length * 3);
    const hsize = new Float32Array(defs.length);
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      hpos[i * 3] = d.x; hpos[i * 3 + 1] = d.y + 0.35 * d.scale; hpos[i * 3 + 2] = d.z;
      const col = new THREE.Color(FAMILIES[d.fam].light);
      hcol[i * 3] = col.r; hcol[i * 3 + 1] = col.g; hcol[i * 3 + 2] = col.b;
      hsize[i] = 1.1 + d.scale * 0.9;
    }
    const hgeo = new THREE.BufferGeometry();
    hgeo.setAttribute('position', new THREE.BufferAttribute(hpos, 3));
    hgeo.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
    this.haloBase = hcol.slice();
    this.haloGeo = hgeo;
    const hmat = new THREE.PointsMaterial({
      size: 1.15, map: glowTexture(), vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, opacity: 0.34,
    });
    this.halos = new THREE.Points(hgeo, hmat);
    this.haloMat = hmat;
    this.root.add(this.halos);
    this.haloSize = hsize;
  }

  // ----------------------------------------------------- stone teeth and ribs
  _buildTeeth() {
    const rng = mulberry32(4242);
    const up = [], down = [], rock = [];
    const P = this.path;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const s = p.s;
      // the chasm keeps no teeth: nothing grows over the drop
      if (s > this.gap.s0 - 0.6 && s < this.gap.s1 + 0.6) continue;
      // teeth keep clear of the middle of the passage: the chase camera rides
      // there, and a three-metre spike at the lens is a wall, not a cave
      const nUp = 1 + Math.floor(rng() * 2.4);
      for (let k = 0; k < nUp; k++) {
        const side = rng() < 0.5 ? -1 : 1;
        const lat = side * p.w * (0.42 + rng() * 0.40);
        const len = 0.55 + rng() * 1.7;
        up.push({ s: s + (rng() - 0.5) * 1.4, lat, len, rad: 0.10 + rng() * 0.26 });
      }
      const nDn = rng() < 0.72 ? 1 : 0;
      for (let k = 0; k < nDn; k++) {
        const side = rng() < 0.5 ? -1 : 1;
        const lat = side * p.w * (0.56 + rng() * 0.26);
        const len = 0.30 + rng() * 1.15;
        down.push({ s: s + (rng() - 0.5) * 1.4, lat, len, rad: 0.12 + rng() * 0.30 });
      }
      if (rng() < 0.30) {
        rock.push({ s, lat: (rng() < 0.5 ? -1 : 1) * p.w * 0.84, r: 0.26 + rng() * 0.7 });
      }
    }
    const rockMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0x767065, roughness: 0.97, metalness: 0.0 }), 'stone', { normal: 1.2 });
    this.stoneMat = rockMat;
    // hanging teeth
    const geo = new THREE.ConeGeometry(1, 1, 6, 1, false);
    geo.translate(0, 0.5, 0);
    const mk = (arr, dir) => {
      const mesh = new THREE.InstancedMesh(geo, rockMat, Math.max(1, arr.length));
      for (let i = 0; i < arr.length; i++) {
        const t = arr[i];
        const a = this.at(t.s, t.lat, 0);
        const ceil = a.y + a.p.h * 0.86;
        const y = dir > 0 ? a.y + 0.02 : ceil;
        this._e.set(Math.PI * (dir > 0 ? 0 : 1) + (this.rng() - 0.5) * 0.12, this.rng() * 6.3, (this.rng() - 0.5) * 0.12);
        this._q.setFromEuler(this._e);
        this._v.set(a.x, y, a.z);
        this._s.set(t.rad, t.len, t.rad);
        this._m.compose(this._v, this._q, this._s);
        mesh.setMatrixAt(i, this._m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.root.add(mesh);
      return mesh;
    };
    this.teethUp = mk(down, 1);
    this.teethDown = mk(up, -1);
    // loose stone on the floor
    const rgeo = new THREE.IcosahedronGeometry(1, 0);
    const rmesh = new THREE.InstancedMesh(rgeo, rockMat, Math.max(1, rock.length));
    for (let i = 0; i < rock.length; i++) {
      const t = rock[i];
      const a = this.at(t.s, t.lat, 0);
      this._e.set(this.rng() * 3, this.rng() * 6, this.rng() * 3);
      this._q.setFromEuler(this._e);
      this._v.set(a.x, a.y + t.r * 0.35, a.z);
      this._s.set(t.r, t.r * 0.62, t.r * 0.9);
      this._m.compose(this._v, this._q, this._s);
      rmesh.setMatrixAt(i, this._m);
    }
    rmesh.instanceMatrix.needsUpdate = true;
    rmesh.computeBoundingSphere();
    this.root.add(rmesh);
    this.rubble = rmesh;
    this.teethCount = up.length + down.length;
  }

  // ------------------------------------------------------------------- pool
  _buildPool() {
    const a = this.node(POOL.from), b = this.node(POOL.to);
    const cx = (a.x + b.x) * 0.5, cz = (a.z + b.z) * 0.5;
    const y = Math.min(a.y, b.y) + 0.16;
    this.pool = { x: cx, y, z: cz, r: POOL.r };
    const geo = new THREE.CircleGeometry(POOL.r, 40);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0d2b33, roughness: 0.42, metalness: 0.12,
      emissive: 0x0b3c46, emissiveIntensity: 0.22, transparent: true, opacity: 0.94,
    });
    const disc = new THREE.Mesh(geo, mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(cx, y, cz);
    this.root.add(disc);
    this.poolMesh = disc;
    // a ring of wet stone where the water meets the floor
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(POOL.r * 0.96, POOL.r * 1.12, 40),
      new THREE.MeshStandardMaterial({ color: 0x2c2a26, roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, y - 0.02, cz);
    this.root.add(ring);
  }

  // ----------------------------------------------------------------- bridge
  _buildBridge() {
    const s0 = this.gap.s0 - 0.4, s1 = this.gap.s1 + 0.4;
    const a = this.at(s0, 0, 0), b = this.at(s1, 0, 0);
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 1.6;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const g = new THREE.Group();
    g.position.set((a.x + b.x) / 2, this.gap.deck, (a.z + b.z) / 2);
    g.rotation.y = yaw;
    const stone = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6e695f, roughness: 0.93, metalness: 0.0 }), 'stone', { normal: 1.15 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, len), stone);
    deck.position.y = -0.17;
    deck.receiveShadow = true;
    g.add(deck);
    // two low stone ribs under the deck, and worn posts at its ends
    for (const sgn of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.5), stone);
      rib.position.set(0, -0.48, sgn * (len * 0.22));
      rib.rotation.z = 0.06;
      g.add(rib);
      for (const sx of [-1.5, 1.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.25, 7), stone);
        post.position.set(sx, 0.55, sgn * (len * 0.44));
        g.add(post);
      }
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, len * 0.86), stone);
    rail.position.set(-1.5, 0.98, 0);
    g.add(rail);
    const rail2 = rail.clone();
    rail2.position.x = 1.5;
    g.add(rail2);
    this.root.add(g);
    this.bridge = g;
  }

  // ------------------------------------------------------------------ props
  _buildProps() {
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95, metalness: 0.0 });
    // an old working: a beam frame and a broken cart rail by the first hall
    // the old working stands against the wall, its posts clear of the walkway
    const a = this.at(this.nodeS[6] + 2.0, -this.node(6).w * 0.74, 0);
    const frame = new THREE.Group();
    frame.position.set(a.x, a.y, a.z);
    frame.rotation.y = Math.atan2(a.p.dx, a.p.dz) + Math.PI / 2;
    for (const sx of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.22), wood);
      post.position.set(sx, 1.3, 0);
      post.rotation.z = sx * 0.03;
      frame.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.26, 0.30), wood);
    beam.position.y = 2.35;
    frame.add(beam);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.18), wood);
    brace.position.set(0.2, 1.35, 0.1);
    brace.rotation.z = 0.36;
    frame.add(brace);
    this.root.add(frame);

    // a fallen plank and a bucket by the pool
    const p = this.at(this.nodeS[14] + 2.0, this.node(14).w * 0.45, 0);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.42), wood);
    plank.position.set(p.x, p.y + 0.08, p.z);
    plank.rotation.set(0.06, 0.7, 0.10);
    this.root.add(plank);

    // the heart: a low altar of stone under the great seam, with rune marks
    // the altar stands off the walkway, against the wall of the chamber
    const h = this.at(this.nodeS[18] + 1.2, this.node(18).w * 0.52, 0);
    const stone = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6b665c, roughness: 0.94 }), 'stone', { normal: 1.15 });
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 0.85, 9), stone);
    altar.position.set(h.x, h.y + 0.42, h.z);
    this.root.add(altar);
    const runeMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.55 });
    const rune = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.045, 4, 40), runeMat);
    rune.rotation.x = Math.PI / 2;
    rune.position.set(h.x, h.y + 0.02, h.z);
    this.root.add(rune);
    this.runeMat = runeMat;
    this.heart = { x: h.x, y: h.y, z: h.z };
  }

  // ------------------------------------------------------------------- mist
  _buildMist() {
    const max = 440;
    const pos = new Float32Array(max * 3);
    const seed = mulberry32(9091);
    for (let i = 0; i < max; i++) {
      const p = this.path[Math.floor(seed() * this.path.length)];
      pos[i * 3] = p.x + (seed() - 0.5) * p.w * 1.6;
      pos[i * 3 + 1] = p.y + 0.2 + seed() * p.h * 0.8;
      pos[i * 3 + 2] = p.z + (seed() - 0.5) * p.w * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.07, color: 0xbcd8e6, map: glowTexture(64), transparent: true, opacity: 0.16,
      blending: THREE.NormalBlending, depthWrite: false, sizeAttenuation: true,
    });
    this.mist = new THREE.Points(geo, mat);
    this.mistMat = mat;
    this.mistBase = pos.slice();
    this.root.add(this.mist);
  }

  // ----------------------------------------------------------------- lights
  _buildLights() {
    this.lights = [];
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0x8fd8ff, 0, 22, 2.0);
      l.position.set(0, -500, 0);
      this.root.add(l);
      this.lights.push(l);
    }
    // the staff: the one lamp the mage brought with him
    this.staffLight = new THREE.PointLight(0xffa04a, 0, 26, 1.55);
    this.staffLight.position.set(0, -500, 0);
    this.root.add(this.staffLight);
    this.staffBase = 8.5;
    this.staff = 0;
    // the daylight that still reaches the throat
    this.shaftLight = new THREE.PointLight(0xbcd8ff, 0, 16, 2.0);
    this.shaftLight.position.set(0, -500, 0);
    this.root.add(this.shaftLight);
  }

  // ------------------------------------------------------------------ tiers
  setTier(tier) {
    const name = TIER[tier] ? tier : 'medium';
    this.tierName = name;
    this.cfg = TIER[name];
    const n = Math.min(this.teethDown.count, this.cfg.teeth / 2);
    this.teethDown.count = Math.max(1, Math.round(n));
    this.teethUp.count = Math.max(1, Math.round(n));
    if (this.rubble) this.rubble.count = Math.min(this.rubble.count, this.cfg.rubble);
    if (this.mist) this.mist.geometry.setDrawRange(0, this.cfg.mist);
    this.halos.geometry.setDrawRange(0, Math.min(this.crystals.length, this.cfg.halos));
    for (let i = 0; i < this.lights.length; i++) this.lights[i].visible = i < this.cfg.lights;
    this.state.lights = Math.min(this.cfg.lights, this.lights.length);
  }

  setPixelRatio(r) { this.dpr = r; }

  // --------------------------------------------------------------- entering
  portalNear(pos, maxDist = 4.2) {
    if (!pos || this.inside) return false;
    const d = Math.hypot(pos.x - CAVE.portal.x, pos.z - CAVE.portal.z);
    return d < maxDist;
  }

  atThroat(pos) {
    if (!pos || this.inside) return false;
    return Math.hypot(pos.x - CAVE.portal.x, pos.z - CAVE.portal.z) < 1.35;
  }

  atExit(pos) {
    if (!pos || !this.inside) return false;
    const p = this.at(CAVE.exitS, 0, 0);
    return Math.hypot(pos.x - p.x, pos.z - p.z) < 1.35 && Math.abs(pos.y - p.y) < 2.6;
  }

  // the mage steps through the throat: the rock swallows him (a short fade)
  beginEnter(game) {
    if (this.inside || this.transition) return false;
    this.transition = { kind: 'enter', phase: 'out', t: 0, game };
    if (game && game.ui && game.ui.caveFade) game.ui.caveFade(0.02);
    return true;
  }

  beginLeave(game) {
    if (!this.inside || this.transition) return false;
    this.transition = { kind: 'leave', phase: 'out', t: 0, game };
    if (game && game.ui && game.ui.caveFade) game.ui.caveFade(0.02);
    return true;
  }

  _place(player, x, y, z, yaw) {
    player.pos.set(x, y, z);
    player.vel.set(0, 0, 0);
    player.onGround = true;
    player.onPlatform = null;
    if (yaw !== undefined) player.yaw = yaw;
  }

  _cameraTo(game, player, back = 4.2) {
    const rig = game.camRig;
    if (!rig) return;
    // the boom rides behind him: the camera sits opposite the way he faces
    const yaw = player.yaw + Math.PI;
    rig.yaw = yaw;
    if (rig.target) rig.target.set(player.pos.x, player.pos.y + 1.46, player.pos.z);
    if (rig._smoothPos) {
      rig._smoothPos.set(
        player.pos.x + Math.sin(yaw) * back,
        player.pos.y + 2.6,
        player.pos.z + Math.cos(yaw) * back
      );
    }
  }

  enter(game, opts = {}) {
    if (this.inside) return false;
    const player = game.player;
    const s = opts.s !== undefined ? opts.s : CAVE.entryS;
    const p = this.at(s, 0, 0);
    const fwd = this.at(Math.min(this.length, s + 6), 0, 0);
    const yaw = Math.atan2(fwd.x - p.x, fwd.z - p.z);
    this._place(player, p.x, p.y + 0.06, p.z, yaw);
    this.inside = true;
    this.firstSeen = !!opts.seen;
    this.darkness = 1;
    this.depth = clamp(s / this.length, 0, 1);
    this.root.visible = true;
    this.lastSafe = { x: p.x, y: p.y, z: p.z };
    this._cameraTo(game, player, 3.4);
    sfx.caveIn(1);
    if (this.onEnter) this.onEnter(game);
    return true;
  }

  leave(game) {
    if (!this.inside) return false;
    this.inside = false;
    this.transition = null;
    const player = game.player;
    const out = this.at(1.2, 0, 0);
    const yawOut = Math.atan2(CAVE.outside.x - out.x, CAVE.outside.z - out.z);
    const y = this.field.sample(CAVE.outside.x, CAVE.outside.z) + 0.1;
    this._place(player, CAVE.outside.x, y, CAVE.outside.z, yawOut);
    this._cameraTo(game, player, 4.6);
    this.darkness = 0;
    this.state.atExit = false;
    this.root.visible = false;
    if (game.ui && game.ui.caveFade) game.ui.caveFade(0);
    if (this.onLeave) this.onLeave(game);
    return true;
  }

  _stepTransition(dt, game) {
    const tr = this.transition;
    if (!tr) return;
    tr.t += dt;
    if (tr.phase === 'out') {
      const k = Math.min(1, tr.t / 0.42);
      if (game.ui && game.ui.caveFade) game.ui.caveFade(k);
      if (k >= 1) {
        if (tr.kind === 'enter') {
          this.enter(game, { seen: this.firstSeen });
          if (this.onEnterNow) this.onEnterNow(game);
        } else {
          this.leave(game);
          this.transition = null;
          return;
        }
        tr.phase = 'in';
        tr.t = 0;
      }
    } else {
      const k = Math.min(1, tr.t / 0.5);
      if (game.ui && game.ui.caveFade) game.ui.caveFade(1 - k);
      if (k >= 1) {
        this.transition = null;
        if (game.ui && game.ui.caveFade) game.ui.caveFade(0);
        if (this.onSettled) this.onSettled(game);
      }
    }
  }

  // ------------------------------------------------------------- interaction
  nearestCrystal(pos, maxDist = 3.8) {
    let best = null, bestD = maxDist;
    for (const c of this.crystals) {
      if (c.mined) continue;
      if (Math.abs(c.y - pos.y) > 5.5) continue;
      const d = Math.hypot(c.x - pos.x, c.z - pos.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  blast(pos, big = false) {
    if (!this.inside) return { mined: 0 };
    const r = big ? 6.6 : 3.6;
    let mined = 0;
    for (const c of this.crystals) {
      if (c.mined) continue;
      const d = Math.hypot(c.x - pos.x, c.y + 0.4 - pos.y, c.z - pos.z);
      if (d < r + 0.7) {
        if (this.harvestCrystal(c, big ? 'meteor' : 'spell')) mined++;
      }
    }
    return { mined };
  }

  onProjectileHit(pr) {
    if (!this.inside) return null;
    const p = pr.pos;
    for (const c of this.crystals) {
      if (c.mined) continue;
      const d = Math.hypot(c.x - p.x, c.y + 0.4 - p.y, c.z - p.z);
      if (d < (pr.kind === 'meteor' ? 3.4 : 2.4)) {
        return new THREE.Vector3(c.x, c.y + 0.5, c.z);
      }
    }
    return null;
  }

  harvestCrystal(node, how = 'hand') {
    if (!node || node.mined) return false;
    node.mined = true;
    node.how = how;
    this.state.harvested++;
    for (const part of node.parts) {
      const mesh = this.crystalMeshes[part.fam];
      this._e.set(0, 0, 0);
      this._q.setFromEuler(this._e);
      this._v.set(0, -400, 0);
      this._s.set(0.0001, 0.0001, 0.0001);
      this._m.compose(this._v, this._q, this._s);
      mesh.setMatrixAt(part.idx, this._m);
      mesh.instanceMatrix.needsUpdate = true;
    }
    const col = this.haloGeo.getAttribute('color');
    col.setXYZ(node.id, 0, 0, 0);
    col.needsUpdate = true;
    sfx.caveCrystal(how);
    if (this.onSpark) this.onSpark(node.x, node.y + 0.5, node.z, 13, 0.9);
    if (this.onDust) this.onDust(node.x, node.y + 0.2, node.z, 3);
    if (this.onHarvest) this.onHarvest(node, how);
    return true;
  }

  // ------------------------------------------------------------------ frame
  update(dt, ctx = {}) {
    const { camera, playerPos, player, game, tier, active = true } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    this.time += dt;
    if (game && this.transition) this._stepTransition(dt, game);

    const q = playerPos ? this.nearest(playerPos.x, playerPos.z) : null;
    // a keeper who leaves the rock by other means (a fall, a dream, a respawn at
    // the camp) must not keep the cavern's dark and its camera clamp with him
    if (this.inside && !this.transition && q && q.dist > 26) {
      this.inside = false;
      this.echo = 0;
    }
    const here = this.inside ? 1 : 0;
    this.state.here = here;

    // the cavern is only ever drawn from inside it: nothing of it shows above
    // ground, so the rock and its lamps enter the frame exactly at the fade
    this.root.visible = this.inside;

    // the sun is shut out by the rock: the depth below the mouth decides how much
    let want = 0;
    if (this.inside && q) {
      const below = Math.max(0, CAVE_MOUTH_Y - q.y);
      want = clamp(0.30 + below / 26 + (q.s / this.length) * 0.85, 0, 1);
    }
    this.darkness += (want - this.darkness) * Math.min(1, dt * 2.4);
    if (this.darkness < 0.002) this.darkness = 0;
    this.depth = this.inside && q ? clamp(q.s / this.length, 0, 1) : 0;
    this.state.depth = +this.depth.toFixed(3);
    this.state.dark = +this.darkness.toFixed(3);
    this.state.crystals = this.crystals.length;
    this.state.harvested = this.crystals.filter((c) => c.mined).length;

    // the light the place gives back: the seams breathe, and hand-picked ones dim
    const pulse = 0.82 + 0.18 * Math.sin(this.time * 1.7);
    for (let f = 0; f < 3; f++) {
      this.crystalMats[f].emissiveIntensity = (1.25 + 0.55 * pulse) * (0.55 + 0.45 * this.darkness);
    }
    if (this.haloMat) this.haloMat.size = 0.9 + 0.45 * pulse;

    if (!this.root.visible) {
      this.staffLight.intensity = 0;
      for (const l of this.lights) l.intensity = 0;
      this.shaftLight.intensity = 0;
      if (this.echo > 0.01) this.echo = 0;
      return;
    }

    // ---- the staff and the crystal lights: the only light down here
    const px = playerPos ? playerPos.x : 0, py = playerPos ? playerPos.y : 0, pz = playerPos ? playerPos.z : 0;
    const yaw = player ? player.yaw : 0;
    const flick = 0.88 + 0.12 * Math.sin(this.time * 9.3) + 0.05 * Math.sin(this.time * 21.7);
    this.staff = (0.35 + 0.65 * this.darkness) * this.staffBase * flick;
    // the flame rides above his shoulder, a step behind him: it lights the rock
    // ahead, the floor he walks on and the back of the cloak the camera sees
    this.staffLight.position.set(px - Math.sin(yaw) * 0.55, py + 1.95, pz - Math.cos(yaw) * 0.55);
    this.staffLight.intensity = this.inside ? this.staff : 0;

    // the four nearest seams take the four real lights
    if (this.inside && this.crystals.length) {
      const order = [];
      for (const c of this.crystals) {
        if (c.mined) continue;
        order.push({ c, d: Math.hypot(c.x - px, c.z - pz) + Math.abs(c.y - py) * 0.4 });
      }
      order.sort((a, b) => a.d - b.d);
      const live = this.lights.filter((l) => l.visible);
      for (let i = 0; i < live.length; i++) {
        const l = live[i];
        const o = order[i];
        if (!o || o.d > 60) { l.intensity = 0; continue; }
        const fam = FAMILIES[o.c.fam];
        l.color.setHex(fam.light);
        l.position.set(o.c.x, o.c.y + 0.55 * o.c.scale, o.c.z);
        l.intensity = (15 + 11 * o.c.scale) * pulse * clamp(1.6 - o.d / 44, 0.25, 1);
        l.distance = 24 + o.c.scale * 10;
        this.state.lights = i + 1;
      }
    } else {
      for (const l of this.lights) l.intensity = 0;
      this.state.lights = 0;
    }

    // the daylight that still reaches the throat, and the shade of it on the rock
    const entry = this.at(CAVE.entryS + 0.2, 0, 0);
    this.shaftLight.position.set(entry.x, entry.y + 1.6, entry.z);
    this.shaftLight.intensity = this.inside ? 5.5 * (1 - clamp(this.depth * 6, 0, 1)) : 0;

    // ---- mist drifting in the beam, and the drip of water somewhere ahead
    if (this.mist) {
      const arr = this.mist.geometry.getAttribute('position');
      const base = this.mistBase;
      for (let i = 0; i < this.cfg.mist; i++) {
        const o = i * 3;
        arr.array[o] = base[o] + Math.sin(this.time * 0.22 + i * 1.7) * 0.4;
        arr.array[o + 1] = base[o + 1] + Math.sin(this.time * 0.35 + i * 0.9) * 0.16;
        arr.array[o + 2] = base[o + 2] + Math.cos(this.time * 0.19 + i * 2.3) * 0.4;
      }
      arr.needsUpdate = true;
      this.mistMat.opacity = 0.05 + 0.13 * this.darkness;
    }
    if (this.inside && active) {
      this._drip = (this._drip || 2.5) - dt;
      if (this._drip <= 0) {
        this._drip = 3.2 + this.rng() * 6.5;
        this.state.drips++;
        sfx.drip(this.depth);
      }
    }
    if (this.runeMat) this.runeMat.opacity = 0.30 + 0.32 * pulse * clamp(this.depth * 1.4, 0, 1);
    if (this.poolMesh) this.poolMesh.material.emissiveIntensity = 0.22 + 0.22 * pulse;

    if (!this.inside) return;

    // ---- the floor is rock: the mage is kept in the tunnel, under its roof
    if (player) this._constrain(player, dt);
    this.state.portal = this.atThroat(playerPos);
    this.state.atExit = this.atExit(playerPos);
    this.state.echo = +this.echo.toFixed(2);
  }

  _constrain(player, dt) {
    const p = player.pos;
    const q = this.nearest(p.x, p.z);
    if (!q) return;
    const lim = q.w - 0.55;
    if (Math.abs(q.lat) > lim) {
      const push = Math.abs(q.lat) - lim;
      const sgn = Math.sign(q.lat);
      p.x -= q.rx * sgn * push;
      p.z -= q.rz * sgn * push;
      const vn = player.vel.x * q.rx * sgn + player.vel.z * q.rz * sgn;
      if (vn > 0) {
        player.vel.x -= vn * q.rx * sgn;
        player.vel.z -= vn * q.rz * sgn;
      }
    }
    const ceil = q.y + q.h * 0.90;
    const headroom = 1.72;
    if (p.y > ceil - headroom) {
      p.y = ceil - headroom;
      if (player.vel.y > 0) player.vel.y = 0;
    }
    // a fall into the pit below the bridge is caught: he wakes on the safe side
    const floor = this.floorAt(p.x, p.z);
    if (floor !== null && p.y < this.gap.deck - 4.2 && q.s > this.gap.s0 - 1 && q.s < this.gap.s1 + 1) {
      this.state.fell++;
      p.set(this.lastSafe.x, this.lastSafe.y + 0.1, this.lastSafe.z);
      player.vel.set(0, 0, 0);
      player.onGround = true;
      if (this.onFall) this.onFall();
    } else if (player.onGround && floor !== null && p.y > floor - 0.8 &&
      !(q.s > this.gap.s0 && q.s < this.gap.s1)) {
      this.lastSafe.x = p.x; this.lastSafe.y = floor; this.lastSafe.z = p.z;
    }
  }

  // footsteps on wet stone, spaced by how fast he moves
  stepDistance(player, dt) {
    if (!this.inside || !player || !player.onGround) return 0;
    const sp = player.speed || 0;
    if (sp < 0.4) return 0;
    this._stepAcc = (this._stepAcc || 0) + sp * dt;
    const stride = sp > 6.2 ? 2.5 : 1.85;
    if (this._stepAcc >= stride) {
      this._stepAcc = 0;
      this.state.steps++;
      sfx.step(sp > 6.2 ? 1.15 : 0.85, this.depth);
      return 1;
    }
    return 0;
  }

  // the camera must not leave the rock: pull the boom in until it is inside
  clampCamera(camera, player) {
    if (!this.inside || !camera || !player) return;
    const head = this._v.set(player.pos.x, player.pos.y + 1.5, player.pos.z);
    const cp = camera.position;
    const q = this.nearest(cp.x, cp.z);
    if (!q) return;
    const insideHere = Math.abs(q.lat) < q.w - 1.05 && cp.y < q.y + q.h - 0.75 && cp.y > q.y + 0.55;
    if (insideHere) return;
    let bestT = 0;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const x = lerp(head.x, cp.x, t), y = lerp(head.y, cp.y, t), z = lerp(head.z, cp.z, t);
      const qq = this.nearest(x, z);
      if (!qq) break;
      if (Math.abs(qq.lat) > qq.w - 1.05) break;
      if (y > qq.y + qq.h - 0.75 || y < qq.y + 0.55) break;
      bestT = t;
    }
    const t = Math.max(0.22, bestT);
    cp.set(lerp(head.x, cp.x, t), lerp(head.y, cp.y, t), lerp(head.z, cp.z, t));
    camera.lookAt(head);
  }

  // the cavern shuts the sun out of the shading of everything above it
  applyOcclusion(sky) {
    if (!sky || this.darkness <= 0.001) return;
    const d = this.darkness;
    if (sky.sun) sky.sun.intensity *= 1 - 0.972 * d;
    if (sky.hemi) sky.hemi.intensity *= 1 - 0.80 * d;
    if (sky.fill) sky.fill.intensity *= 1 - 0.95 * d;
  }

  // the score and the echo bus follow the depth
  audioDepth() {
    if (!this.inside) return 0;
    return clamp(0.35 + this.depth * 0.65, 0, 1);
  }

  // --------------------------------------------------------------- cutscene
  // the first time he stands inside: a shot down the passage, then the map
  buildShot() {
    const a = this.at(CAVE.entryS + 2.0, 0, 0);
    const b = this.at(CAVE.entryS + 26, 0, 0);
    const head = { x: a.x, y: a.y + 1.35, z: a.z };
    const look = { x: b.x, y: b.y + 1.0, z: b.z };
    return {
      at: (k) => ({
        pos: new THREE.Vector3(head.x - (b.x - head.x) * 0.03, head.y + 0.12 - k * 0.1, head.z - (b.z - head.z) * 0.03),
        look: new THREE.Vector3(look.x, look.y + k * 0.4, look.z),
      }),
    };
  }

  // ------------------------------------------------------------------ state
  snapshot() {
    const und = this._undergroundCheck ? this._undergroundCheck() : null;
    return {
      inside: this.inside, firstSeen: this.firstSeen,
      depth: +this.depth.toFixed(3), dark: +this.darkness.toFixed(3),
      crystals: this.crystals.length,
      harvested: this.crystals.filter((c) => c.mined).length,
      lights: this.state.lights,
      staff: +this.staffLight.intensity.toFixed(2),
      echo: +this.echo.toFixed(2),
      steps: this.state.steps, drips: this.state.drips, fell: this.state.fell,
      rings: this.ringCount, length: +this.length.toFixed(1),
      bridge: { s0: +this.gap.s0.toFixed(1), s1: +this.gap.s1.toFixed(1), deck: +this.gap.deck.toFixed(2) },
      pool: { x: +this.pool.x.toFixed(1), y: +this.pool.y.toFixed(2), z: +this.pool.z.toFixed(1) },
      heart: { x: +this.heart.x.toFixed(1), y: +this.heart.y.toFixed(2), z: +this.heart.z.toFixed(1) },
      teeth: this.teethDown.count + this.teethUp.count,
      mist: this.cfg.mist,
      underground: und,
      transition: this.transition ? this.transition.kind + ':' + this.transition.phase : null,
    };
  }

  // dev guard: every ring of the roof must sit under the land above it
  _undergroundCheck() {
    let worst = 999;
    for (let i = 0; i < this.path.length; i += 2) {
      const p = this.path[i];
      const roof = p.y + p.h;
      const land = this.field.sample(p.x, p.z);
      worst = Math.min(worst, land - roof);
    }
    return +worst.toFixed(2);
  }
}
