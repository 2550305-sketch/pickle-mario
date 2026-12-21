// The wild harvest of Arden: the wood, the stone and the ether crystal that
// stand beside the roads and in the clearings.
//
// One field of nodes feeds every part of gathering:
//   · the prompt and the E key (main.js asks nearestNode)
//   · a fireball, a meteor or an arrow that lands within reach
//   · the bag (materials.wood / stone / mana), which is saved in localStorage
//   · the journal's materials page
// The nodes are drawn as a handful of instanced meshes per 500 m cell, so a
// hundred logs, boulders and crystal clusters cost a few draw calls and the
// cells far from the mage stop drawing altogether.
//
// The trees the world already owns (the towns' willows, the blackmoss wood, the
// World Tree, the glowcap grove) are never touched: a node is only planted on
// open, gently sloping ground away from those places, and a node that has been
// cut grows back after a while so the wood never runs out.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, inPalaceCourt } from './world.js';
import { clamp, mulberry32 } from './noise.js';
import { sfx } from './sfx.js';
import { regionAt } from './traits.js';
import { TOWNS, SOTDAE } from './towns-data.js';
import { GROVE } from './mushroom.js';
import { GREAT } from './greattree.js';
import { PLACES } from './roads.js';
import { applyPbr, pbr } from './pbrtex.js';

// ---------------------------------------------------------------- the bag
// The building stock lives in one record: the three gathered kinds and the
// four ores the older regions already give. A reload keeps every count.
export const BAG_STORE = 'aetheria.materials';
export const BAG_DEFAULTS = { wood: 0, stone: 0, mana: 0, iron: 0, frost: 0, sun: 0, crystal: 0 };

export function loadBag() {
  const out = { ...BAG_DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(BAG_STORE) || 'null');
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(BAG_DEFAULTS)) {
        const v = Number(raw[k]);
        if (Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
      }
    }
  } catch (e) { /* private mode */ }
  return out;
}

export function saveBag(mats) {
  if (!mats) return;
  const out = {};
  for (const k of Object.keys(BAG_DEFAULTS)) out[k] = Math.max(0, Math.floor(Number(mats[k]) || 0));
  try { localStorage.setItem(BAG_STORE, JSON.stringify(out)); } catch (e) { /* private mode */ }
}

// ---------------------------------------------------------------- the kinds
const KINDS = {
  wood: { key: 'wood', mat: 'wood', regen: 44, sound: 'chopWood', nameKey: 'mat.wood.name' },
  stone: { key: 'stone', mat: 'stone', regen: 58, sound: 'breakStone', nameKey: 'mat.stone.name' },
  mana: { key: 'mana', mat: 'mana', regen: 78, sound: 'etherCrystal', nameKey: 'mat.mana.name' },
};

const CELL = 500;          // metres of one draw-call cell
const CULL = 340;          // a cell further than this stops drawing
const TIER = {
  ultra: { cull: 90, crown: 0.35 },
  low: { cull: 210, crown: 0.55 },
  medium: { cull: 280, crown: 0.8 },
  high: { cull: 340, crown: 1 },
};

// ---------------------------------------------------------------- textures
function barkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6a5137';
  g.fillRect(0, 0, 128, 128);
  // long vertical fibres, darker fissures and pale scars
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const h = 8 + Math.random() * 54;
    const w = 0.6 + Math.random() * 2.1;
    const t = Math.random();
    g.fillStyle = t < 0.42 ? 'rgba(52,38,25,0.55)' : t < 0.78 ? 'rgba(122,96,64,0.42)' : 'rgba(150,130,98,0.30)';
    g.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${70 + Math.random() * 30 | 0},${84 + Math.random() * 26 | 0},${46 + Math.random() * 20 | 0},0.28)`;
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, 1.5 + Math.random() * 4.5, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function barkBump() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 220; i++) {
    const v = 60 + Math.random() * 130 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 0.7 + Math.random() * 2.4, 6 + Math.random() * 48);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.28, 'rgba(210,190,255,0.75)');
  grd.addColorStop(1, 'rgba(150,120,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- geometry
function rockGeometry(seed = 5) {
  const rng = mulberry32(seed);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const p = geo.getAttribute('position');
  const jit = 0.82 + rng() * 0.34;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let n = 1 + 0.22 * Math.sin(x * 3.1 + y * 1.7) + 0.14 * Math.cos(z * 2.6 - y * 2.2);
    // erosion fissures and a bit of fine chipping so the boulder is not a ball
    const fis = Math.abs(Math.sin(x * 4.3 + z * 3.1) + Math.cos(y * 3.7 - x * 2.2) * 0.6);
    n -= Math.max(0, 0.5 - fis) * 0.22;
    n += Math.sin(x * 9.2 + z * 7.4 + y * 5.1) * 0.03;
    p.setXYZ(i, x * n, y * 0.82 * n * jit, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function crownGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.20 * Math.sin(x * 4.2 + z * 2.1) + 0.12 * Math.cos(y * 3.7);
    p.setXYZ(i, x * n, y * 0.72 * n, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- the field
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _rot = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _col = new THREE.Color();

// the clearings the country keeps: a first patch by the camp, a bank at the
// lake, the wood, the ridge, the gorge — each with its own kind of standing
const HAND_SITES = [
  { x: 52, z: 58, r: 26, kind: 'wood', n: 4 },      // the camp meadow: the first felled log
  { x: 16, z: 80, r: 24, kind: 'stone', n: 3 },
  { x: 64, z: 96, r: 24, kind: 'mana', n: 1 },
  { x: -40, z: 156, r: 34, kind: 'wood', n: 4 },     // the lake's near bank
  { x: -208, z: 122, r: 34, kind: 'stone', n: 3 },
  { x: -196, z: -84, r: 32, kind: 'wood', n: 4 },   // the mossy glade
  { x: -170, z: -36, r: 24, kind: 'mana', n: 2 },
  { x: -286, z: -134, r: 30, kind: 'wood', n: 4 },  // the charcoal wood
  { x: 292, z: -52, r: 40, kind: 'stone', n: 4 },   // the ash road at the arch
  { x: 92, z: -468, r: 40, kind: 'stone', n: 4 },   // the foot of the frost ridge
  { x: 786, z: 126, r: 44, kind: 'stone', n: 3 },   // the dunes' sandstone
  { x: 902, z: -34, r: 40, kind: 'stone', n: 4 },   // the gorge
  { x: -688, z: 646, r: 56, kind: 'wood', n: 4 },   // the downs
  { x: 252, z: 646, r: 40, kind: 'wood', n: 3 },    // the south road
  { x: 124, z: 320, r: 40, kind: 'stone', n: 3 },   // the hidden shrine
  { x: -744, z: -196, r: 40, kind: 'stone', n: 3 }, // the high country
  { x: -452, z: -436, r: 38, kind: 'mana', n: 2 },  // the ether at the grove's edge
];

export class WildHarvest {
  constructor(scene, field, tierName, roads) {
    this.field = field;
    this.roads = roads;
    this.tierName = TIER[tierName] ? tierName : 'medium';
    this.cfg = TIER[this.tierName];
    this.time = 0;
    this.nodes = [];
    this.groups = new Map();
    this.state = { nodes: 0, wood: 0, stone: 0, mana: 0, broken: 0, standing: 0, regen: 0, here: 0 };
    this._hinted = {};
    this._cullT = 0;
    this._hereT = 0;

    this.root = new THREE.Group();
    this.root.name = 'harvest';
    scene.add(this.root);

    this._geo = {
      wood: new THREE.CylinderGeometry(0.76, 1, 1, 9, 1),
      crown: crownGeometry(),
      rock: rockGeometry(17),
      crystal: new THREE.OctahedronGeometry(1, 0),
      glow: glowTexture(),
    };
    const bark = barkTexture();
    const bump = barkBump();
    this._mat = {
      wood: new THREE.MeshStandardMaterial({
        color: 0xffffff, map: bark, bumpMap: bump, bumpScale: 0.055,
        roughness: 0.92, metalness: 0.02, flatShading: false,
      }),
      crown: new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.95, metalness: 0.0, flatShading: false,
      }),
      rock: new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.95, metalness: 0.02, flatShading: false,
      }),
      crystal: new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.14, metalness: 0.16, flatShading: true,
        emissive: 0x6c4cd6, emissiveIntensity: 0.9,
      }),
      glow: new THREE.PointsMaterial({
        size: 1.15, map: this._geo.glow, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
        opacity: 0.75, toneMapped: false,
      }),
    };
    // M7: PBR relief on every gather node — bark grain, leaf clusters, eroded
    // stone and facet veins that glow through the ether crystal
    applyPbr(this._mat.wood, 'bark', { map: false, ry: 2 });
    applyPbr(this._mat.crown, 'leaf', { normal: 1.1 });
    applyPbr(this._mat.rock, 'stone', { normal: 1.2 });
    applyPbr(this._mat.crystal, 'crystal', { normal: 1.4, rough: 0 });
    if (this._mat.crystal.map) {
      this._mat.crystal.emissiveMap = this._mat.crystal.map;
      this._mat.crystal.needsUpdate = true;
    }

    this._build();
  }

  // ---------------------------------------------------------------- planning
  _build() {
    const rng = mulberry32(9170331);
    const spots = [];
    const taken = [];
    const free = (x, z, gap = 3.4) => !taken.some((p) => Math.abs(p.x - x) < gap && Math.abs(p.z - z) < gap
      && Math.hypot(p.x - x, p.z - z) < gap);

    const groundOk = (x, z) => {
      if (Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z) < WORLD.lake.r + 2) return false;
      const h = this.field.sample(x, z);
      if (h < 1.6) return false;
      if (this.field.slope(x, z) > 0.34) return false;
      // the towns, the sotdae hill and the two sanctuaries own their ground
      for (const t of TOWNS) if (Math.hypot(x - t.x, z - t.z) < t.r + 5) return false;
      if (Math.hypot(x - SOTDAE.x, z - SOTDAE.z) < SOTDAE.r + 4) return false;
      if (Math.hypot(x - GROVE.x, z - GROVE.z) < 96) return false;
      if (Math.hypot(x - GREAT.x, z - GREAT.z) < GREAT.r + 14) return false;
      // not in the middle of a ruin or the prologue's own ground
      if (Math.hypot(x - PLACES.palace.x, z - PLACES.palace.z) < 22) return false;
      if (inPalaceCourt(x, z)) return false;
      if (Math.hypot(x - PLACES.camp.x, z - PLACES.camp.z) < 15) return false;
      if (Math.hypot(x - PLACES.cave.x, z - PLACES.cave.z) < 13) return false;
      if (Math.hypot(x - PLACES.altar.x, z - PLACES.altar.z) < 15) return false;
      if (Math.hypot(x - PLACES.arch.x, z - PLACES.arch.z) < 15) return false;
      // off the tread itself, so nothing grows out of the paving
      if (this.roads && this.roads.walkAt(x, z) > 0.30) return false;
      return true;
    };

    // 1) the hand-set clearings
    for (const site of HAND_SITES) {
      let placed = 0, tries = 0;
      while (placed < site.n && tries < 90) {
        tries++;
        const a = rng() * Math.PI * 2;
        const rr = 4 + Math.sqrt(rng()) * site.r;
        const x = Math.round((site.x + Math.cos(a) * rr) * 10) / 10;
        const z = Math.round((site.z + Math.sin(a) * rr) * 10) / 10;
        if (!groundOk(x, z) || !free(x, z)) continue;
        taken.push({ x, z });
        spots.push({ x, z, kind: site.kind, rich: rng() < (site.kind === 'mana' ? 0.25 : 0.34) });
        placed++;
      }
    }

    // 2) the verges of the roads: every twenty-odd metres a little off the tread,
    //    the kind chosen by the country it stands in
    if (this.roads) {
      for (const path of this.roads.paths) {
        const pts = path.pts;
        const step = path.kind === 'main' ? 11 : 9;
        for (let i = 5; i < pts.length - 4; i += step) {
          const roll = rng();
          const chance = path.kind === 'main' ? 0.40 : 0.30;
          if (roll > chance) continue;
          const a = pts[i - 2], b = pts[i + 2];
          const dx = b.x - a.x, dz = b.z - a.z;
          const l = Math.hypot(dx, dz) || 1;
          const nx = -dz / l, nz = dx / l;
          const side = rng() < 0.5 ? 1 : -1;
          const off = 3.6 + rng() * 6.4;
          const x = Math.round((pts[i].x + nx * side * off + (rng() - 0.5) * 2.2) * 10) / 10;
          const z = Math.round((pts[i].z + nz * side * off + (rng() - 0.5) * 2.2) * 10) / 10;
          if (!groundOk(x, z) || !free(x, z)) continue;
          const reg = regionAt(x, z).key;
          const k = rng();
          let kind;
          if (reg === 'forest' || reg === 'charcoal') kind = k < 0.72 ? 'wood' : k < 0.955 ? 'stone' : 'mana';
          else if (reg === 'mountain') kind = k < 0.62 ? 'stone' : k < 0.94 ? 'wood' : 'mana';
          else if (reg === 'desert' || reg === 'canyon') kind = k < 0.77 ? 'stone' : k < 0.96 ? 'wood' : 'mana';
          else if (reg === 'highland') kind = k < 0.62 ? 'stone' : 'wood';
          else kind = k < 0.56 ? 'wood' : k < 0.955 ? 'stone' : 'mana';
          taken.push({ x, z });
          spots.push({ x, z, kind, rich: rng() < 0.3 });
        }
      }
    }

    // ---- one node record per spot: its own little stand of props
    let id = 0;
    for (const s of spots) {
      const y = this.field.sample(s.x, s.z);
      const node = {
        id: id++, kind: s.kind, x: s.x, y, z: s.z,
        rot: rng() * Math.PI * 2, scale: 0.86 + rng() * 0.34,
        rich: s.rich, variant: s.kind,
        broken: false, hidden: false, falling: 0, fallAxis: null, how: null, regen: 0,
        parts: [], propList: [], glint: -1, group: null,
      };
      if (s.kind === 'wood') {
        const v = rng();
        node.variant = v < 0.50 ? 'tree' : v < 0.80 ? 'log' : 'stump';
      }
      this.nodes.push(node);
    }
    for (const n of this.nodes) this._props(n, rng);

    // ---- one cell of instanced meshes per 500 m square
    for (const n of this.nodes) {
      const gk = `${Math.floor(n.x / CELL)},${Math.floor(n.z / CELL)}`;
      let g = this.groups.get(gk);
      if (!g) {
        g = { key: gk, nodes: [], batches: { wood: [], crown: [], rock: [], crystal: [] }, root: new THREE.Group(), meshes: {}, glown: [] };
        g.root.name = 'harvest-' + gk;
        this.groups.set(gk, g);
        this.root.add(g.root);
      }
      n.group = g;
      g.nodes.push(n);
      for (const p of n.propList) g.batches[p.mesh].push({ node: n, local: p.local, color: p.color || null, idx: -1 });
    }

    for (const g of this.groups.values()) this._buildGroup(g);

    this.state.nodes = this.nodes.length;
    this.state.wood = this.nodes.filter((n) => n.kind === 'wood').length;
    this.state.stone = this.nodes.filter((n) => n.kind === 'stone').length;
    this.state.mana = this.nodes.filter((n) => n.kind === 'mana').length;
    this.state.standing = this.nodes.length;
  }

  // the local props of one node, measured from its foot
  _props(n, rng) {
    const push = (mesh, local, color) => n.propList.push({ mesh, local, color: color || null });
    const S = n.scale;
    if (n.kind === 'wood') {
      if (n.variant === 'tree') {
        const h = (n.rich ? 7.4 : 6.0) * S + rng() * 0.7;
        const r = (n.rich ? 0.34 : 0.27) * S;
        push('wood', new THREE.Matrix4().compose(
          new THREE.Vector3(0, h * 0.5, 0),
          new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.05, n.rot, (rng() - 0.5) * 0.05)),
          new THREE.Vector3(r, h, r)
        ));
        // two boughs leaning out of the upper trunk
        for (let i = 0; i < 2; i++) {
          const a = n.rot + i * 2.4 + rng() * 0.5;
          const bh = 1.7 + rng() * 1.1;
          const by = h * (0.62 + i * 0.16);
          _e.set(0, a, 0.72 + rng() * 0.30);
          _q.setFromEuler(_e);
          push('wood', new THREE.Matrix4().compose(
            new THREE.Vector3(Math.cos(a) * 0.55, by, Math.sin(a) * 0.55),
            _q, new THREE.Vector3(r * 0.42, bh, r * 0.42)
          ));
        }
        // a crown of three dark leaf masses
        const blobs = n.rich ? 3 : 2;
        for (let i = 0; i < blobs; i++) {
          const a = n.rot + i * 2.1;
          const rr = i === 0 ? 0 : 0.9 + rng() * 0.5;
          const br = (1.25 + rng() * 0.5) * (n.rich ? 1.15 : 1) * S;
          push('crown', new THREE.Matrix4().compose(
            new THREE.Vector3(Math.cos(a) * rr, h * (0.94 - i * 0.05), Math.sin(a) * rr),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)),
            new THREE.Vector3(br, br * 0.8, br)
          ), i === 0 ? 0x53693c : 0x445a33);
        }
      } else if (n.variant === 'log') {
        const len = (n.rich ? 4.6 : 3.4) * S + rng() * 0.4;
        const r = (n.rich ? 0.50 : 0.42) * S;
        _e.set(0, n.rot, Math.PI * 0.5 + (rng() - 0.5) * 0.08);
        _q.setFromEuler(_e);
        push('wood', new THREE.Matrix4().compose(
          new THREE.Vector3(0, r * 0.94, 0), _q, new THREE.Vector3(r, len, r)
        ));
        // a cut stump beside it, and one split billet
        push('wood', new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(n.rot) * 0.9, 0.32, Math.sin(n.rot) * 0.9),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, n.rot, 0)),
          new THREE.Vector3(0.52 * S, 0.64, 0.52 * S)
        ));
        push('wood', new THREE.Matrix4().compose(
          new THREE.Vector3(-Math.sin(n.rot) * 1.4, 0.16, Math.cos(n.rot) * 1.4),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, n.rot + 0.7, 1.45)),
          new THREE.Vector3(0.20 * S, 0.9, 0.20 * S)
        ));
      } else {
        push('wood', new THREE.Matrix4().compose(
          new THREE.Vector3(0, 0.36, 0),
          new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.10, n.rot, (rng() - 0.5) * 0.10)),
          new THREE.Vector3(0.56 * S, 0.72, 0.56 * S)
        ));
        // bark shavings and a wedge at the foot
        for (let i = 0; i < 2; i++) {
          const a = n.rot + i * 2.6;
          push('wood', new THREE.Matrix4().compose(
            new THREE.Vector3(Math.cos(a) * 0.7, 0.10, Math.sin(a) * 0.7),
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 1.5)),
            new THREE.Vector3(0.14 * S, 0.8, 0.14 * S)
          ));
        }
      }
    } else if (n.kind === 'stone') {
      const chunks = (n.rich ? 6 : 4) + Math.floor(rng() * 2);
      for (let i = 0; i < chunks; i++) {
        const a = (i / chunks) * Math.PI * 2 + rng() * 0.9;
        const rr = i === 0 ? 0 : 0.45 + rng() * 0.95;
        const sx = (0.52 + rng() * 0.62) * S * (n.rich ? 1.2 : 1);
        const sy = sx * (0.62 + rng() * 0.4);
        const sz = sx * (0.76 + rng() * 0.4);
        _e.set((rng() - 0.5) * 0.7, rng() * 6.3, (rng() - 0.5) * 0.7);
        _q.setFromEuler(_e);
        const shade = 0x7f8288 + (Math.floor(rng() * 3) * 0x0a0a0a);
        push('rock', new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * rr, sy * 0.52, Math.sin(a) * rr), _q,
          new THREE.Vector3(sx, sy, sz)
        ), shade);
      }
      // a lighter quartz seam at the top of the pile
      push('rock', new THREE.Matrix4().compose(
        new THREE.Vector3(0.12, S * (n.rich ? 1.25 : 1.0), -0.16),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, n.rot, 0.3)),
        new THREE.Vector3(0.30 * S, 0.34 * S, 0.24 * S)
      ), 0xb9bcbf);
    } else {
      // the ether cluster: a low dark base of rock, the crystals standing out of it
      for (let i = 0; i < 2; i++) {
        const a = n.rot + i * 2.8;
        push('rock', new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * 0.44, 0.24, Math.sin(a) * 0.44),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, a, 0.2)),
          new THREE.Vector3(0.62 * S, 0.40 * S, 0.58 * S)
        ), 0x5f5b6b);
      }
      const shards = (n.rich ? 6 : 4) + Math.floor(rng() * 2);
      for (let i = 0; i < shards; i++) {
        const a = (i / shards) * Math.PI * 2 + rng() * 0.8;
        const rr = i === 0 ? 0 : 0.22 + rng() * 0.52;
        const h = (n.rich ? 1.5 : 1.05) * S * (0.62 + rng() * 0.72);
        _e.set((rng() - 0.5) * 0.42, rng() * 6.3, (rng() - 0.5) * 0.42);
        _q.setFromEuler(_e);
        const t = rng();
        push('crystal', new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * rr, h * 0.62, Math.sin(a) * rr), _q,
          new THREE.Vector3(0.16 * S, h * 0.5, 0.16 * S)
        ), t < 0.5 ? 0xc4b0ff : t < 0.82 ? 0xa892ff : 0xa6d6ff);
      }
    }
  }

  _buildGroup(g) {
    for (const kind of ['wood', 'crown', 'rock', 'crystal']) {
      const list = g.batches[kind];
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(this._geo[kind], this._mat[kind], list.length);
      mesh.castShadow = kind !== 'crystal';
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        it.idx = i;
        this._nodeMatrix(it.node, it.local, _m);
        mesh.setMatrixAt(i, _m);
        if (it.color && mesh.setColorAt) {
          _col.setHex(it.color);
          mesh.setColorAt(i, _col);
        }
        it.node.parts.push({ mesh: kind, idx: i, local: it.local });
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      g.meshes[kind] = mesh;
      g.root.add(mesh);
    }
    // the ether light: two specks over each cluster, one draw call per cell
    const mana = g.nodes.filter((n) => n.kind === 'mana');
    if (mana.length) {
      const pos = new Float32Array(mana.length * 2 * 3);
      const col = new Float32Array(mana.length * 2 * 3);
      mana.forEach((n, i) => {
        n.glint = i;
        for (let k = 0; k < 2; k++) {
          const j = (i * 2 + k) * 3;
          pos[j] = n.x + (k ? 0.34 : -0.28);
          pos[j + 1] = n.y + 0.95 + k * 0.55 + (n.rich ? 0.4 : 0);
          pos[j + 2] = n.z + (k ? -0.22 : 0.30);
          col[j] = k ? 0.72 : 0.85; col[j + 1] = k ? 0.58 : 0.72; col[j + 2] = 1.0;
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(geo, this._mat.glow);
      pts.frustumCulled = false;
      g.glints = { geo, col, base: col.slice() };
      g.root.add(pts);
    }
    g.root.visible = true;
  }

  _nodeMatrix(node, local, out) {
    return out.makeTranslation(node.x, node.y, node.z).multiply(local);
  }

  // put every prop of a node back where it grew (angle 0), tipped by `angle`
  // around its foot, or away out of sight
  _applyNode(node, angle) {
    const g = node.group;
    if (!g) return;
    for (const part of node.parts) {
      const mesh = g.meshes[part.mesh];
      if (!mesh) continue;
      if (angle === null) {
        _m.makeTranslation(0, -700, 0).multiply(_m2.makeScale(0.0001, 0.0001, 0.0001));
      } else if (!angle) {
        this._nodeMatrix(node, part.local, _m);
      } else {
        _rot.makeRotationAxis(node.fallAxis, angle);
        _m.makeTranslation(node.x, node.y, node.z).multiply(_rot).multiply(part.local);
      }
      mesh.setMatrixAt(part.idx, _m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  _setGlint(node, on) {
    const g = node.group;
    if (!g || !g.glints || node.glint < 0) return;
    const { col, base, geo } = g.glints;
    for (let k = 0; k < 2; k++) {
      const j = (node.glint * 2 + k) * 3;
      col[j] = on ? base[j] : 0;
      col[j + 1] = on ? base[j + 1] : 0;
      col[j + 2] = on ? base[j + 2] : 0;
    }
    geo.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- queries
  nearestNode(pos, maxDist = 3.9) {
    let best = null, bestD = maxDist;
    for (const n of this.nodes) {
      if (n.broken) continue;
      const dy = n.y - pos.y;
      if (dy > 3.2 || dy < -2.2) continue;
      const d = Math.hypot(n.x - pos.x, n.z - pos.z);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  nodeAt(x, z, y, r = 1.7) {
    for (const n of this.nodes) {
      if (n.broken) continue;
      if (Math.abs(n.y - y) > 2.6) continue;
      if (Math.hypot(n.x - x, n.z - z) < r) return n;
    }
    return null;
  }

  // ---------------------------------------------------------------- harvest
  harvestNode(node, how = 'hand') {
    if (!node || node.broken) return false;
    node.broken = true;
    node.how = how;
    const k = KINDS[node.kind];
    node.regen = k.regen * (node.rich ? 1.18 : 1);
    this.state.standing = Math.max(0, this.state.standing - 1);
    this.state.broken = this.nodes.filter((n) => n.broken).length;
    // a standing trunk goes over before it is taken; the rest are simply gone
    if (node.kind === 'wood' && node.variant === 'tree') {
      node.falling = 0.0001;
      node.fallAxis = new THREE.Vector3(Math.cos(node.rot), 0, Math.sin(node.rot)).normalize();
    } else {
      this._applyNode(node, null);
      node.hidden = true;
    }
    if (node.kind === 'mana') this._setGlint(node, false);
    try { sfx[k.sound](how); } catch (e) { /* ignore */ }
    if (this.onDebris) this.onDebris(node.kind, node.x, node.y, node.z, how, node.rich);
    if (this.onHarvest) this.onHarvest(node, how);
    return true;
  }

  // a spell burst: every node within its reach gives up its stock
  blast(pos, big = false) {
    const r = big ? 7.0 : 3.9;
    let got = 0;
    for (const n of this.nodes) {
      if (n.broken) continue;
      const d = Math.hypot(n.x - pos.x, n.y + 0.4 - pos.y, n.z - pos.z);
      if (d < r + 0.8) {
        if (this.harvestNode(n, big ? 'meteor' : 'spell')) got++;
      }
    }
    return got;
  }

  // a fireball flying into a stand bursts on it, not behind it
  onProjectileHit(p) {
    for (const n of this.nodes) {
      if (n.broken) continue;
      const dy = Math.abs(n.y + 0.7 - p.y);
      if (dy > 2.6) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < (n.kind === 'wood' ? 2.0 : 2.3)) {
        return new THREE.Vector3(n.x, n.y + 0.7, n.z);
      }
    }
    return null;
  }

  // an arrow that lands in a stand takes it, from a step away
  arrowHit(pos) {
    const n = this.nodeAt(pos.x, pos.z, pos.y, 1.8);
    if (n) { this.harvestNode(n, 'arrow'); return n; }
    return null;
  }

  // ---------------------------------------------------------------- frame
  update(dt, ctx = {}) {
    const { camera, playerPos, night = 0, active = true, tier } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    if (!active) return;
    this.time += dt;
    // the ether crystals breathe with the dark
    this._mat.crystal.emissiveIntensity = 0.75 + night * 1.55;
    this._mat.glow.opacity = 0.48 + night * 0.5;

    // the trunks that were cut go over, then are gone under the leaf litter
    let falling = false;
    for (const n of this.nodes) {
      if (!n.falling) continue;
      falling = true;
      n.falling += dt;
      const t = Math.min(1.25, n.falling / 0.58);
      const angle = 1.5 * Math.pow(t, 1.55);
      if (n.falling < 1.15) {
        this._applyNode(n, angle);
      } else {
        this._applyNode(n, null);
        n.hidden = true;
        n.falling = 0;
        if (this.onFall) this.onFall(n);
      }
    }
    // what was cut comes back
    for (const n of this.nodes) {
      if (!n.broken) continue;
      n.regen -= dt;
      if (n.regen <= 0) {
        n.broken = false;
        n.how = null;
        n.falling = 0;
        n.hidden = false;
        this._applyNode(n, 0);
        if (n.kind === 'mana') this._setGlint(n, true);
        this.state.standing++;
        if (this.onRegen) this.onRegen(n);
      }
    }
    this.state.regen = this.nodes.filter((n) => n.broken).length;
    this.state.broken = this.state.regen;

    // how near the mage is to a stand of stock, for the HUD's own use
    this._hereT -= dt;
    if (this._hereT <= 0 && playerPos) {
      this._hereT = 0.35;
      let here = 0;
      for (const n of this.nodes) if (!n.broken && Math.hypot(n.x - playerPos.x, n.z - playerPos.z) < 18) here++;
      this.state.here = here;
    }
    // distance culling, a few times a second
    this._cullT -= dt;
    if (this._cullT <= 0 && camera) {
      this._cullT = 0.3;
      const c = camera.position;
      const reach = Math.max(CULL, this.cfg.cull);
      for (const g of this.groups.values()) {
        let d = Infinity;
        for (const n of g.nodes) {
          const dd = Math.hypot(n.x - c.x, n.z - c.z);
          if (dd < d) d = dd;
        }
        g.root.visible = d < reach;
      }
    }
  }

  setTier(name) {
    this.tierName = TIER[name] ? name : 'medium';
    this.cfg = TIER[this.tierName];
    // low and medium keep the crowns thinner, never the wood itself
    for (const g of this.groups.values()) {
      g.root.visible = true;
    }
  }

  snapshot() {
    return {
      nodes: this.state.nodes, wood: this.state.wood, stone: this.state.stone, mana: this.state.mana,
      standing: this.state.standing, broken: this.state.broken, here: this.state.here,
      groups: this.groups.size,
      calls: [...this.groups.values()].reduce((n, g) => n + Object.keys(g.meshes).length, 0),
      list: this.nodes.map((n) => ({
        id: n.id, kind: n.kind, variant: n.variant, x: +n.x.toFixed(1), z: +n.z.toFixed(1),
        rich: n.rich, broken: n.broken, regen: +Math.max(0, n.regen).toFixed(1), how: n.how || null,
      })),
    };
  }
}
