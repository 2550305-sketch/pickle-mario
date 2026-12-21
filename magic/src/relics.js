// The seven hidden gemstones — one in each land — and the bow that claims them.
//
// The keeper's own design: a gem lies small in a place you have to look for, and
// the only way to take it is to put an arrow through it ("맵 한 곳에 작게 숨겨져
// 있는 보석 같은 걸 활에 꽂고 던져야"). Each one breaks into a shard of the beast
// that keeps that land, and seven shards become a legendary bow and a suit of
// armour at the forge.
//
// A gem is a faceted stone with its own light, set in a thin rune ring so it reads
// from a few dozen paces without being obvious. It is claimed once: the state is
// kept in localStorage, a claimed gem shows as an empty socket, and the map draws
// what is left and what was taken.
import * as THREE from '../vendor/three.module.min.js';
import { terrainHeight } from './world.js';
import { clamp } from './noise.js';
import { CAVE } from './cave.js';

const STORE = 'aetheria.relics';

function glowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.20, 'rgba(255,255,255,0.60)');
  grd.addColorStop(0.50, 'rgba(255,255,255,0.16)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let GLOW = null;

// ---------------------------------------------------------------- the relics
// x/z are the places themselves; y is measured from the ground there. The cave's
// gem is set from the cavern's own centreline at load.
export const RELICS = [
  { id: 'ent', beast: 'ent', region: 'forest', color: 0x8fe07a, light: 0x74d85a, x: -522, z: -196, y: 1.7 },
  { id: 'whale', beast: 'whale', region: 'mushroom', color: 0x7bf0ff, light: 0x4cd8f0, x: -533, z: -521, y: 2.1 },
  { id: 'bird', beast: 'bird', region: 'greattree', color: 0xffd88a, light: 0xffbd52, x: -600, z: -552, y: 1.9 },
  { id: 'dragon', beast: 'dragon', region: 'mountain', color: 0xbfe8ff, light: 0x78ccff, x: 120, z: -660, y: 1.7 },
  { id: 'crab', beast: 'crab', region: 'desert', color: 0xffc27a, light: 0xff9a3a, x: 860, z: 110, y: 1.7 },
  { id: 'lizard', beast: 'lizard', region: 'cave', color: 0xb9a8ff, light: 0x8f6bff, x: 0, z: 0, y: 0, cave: true },
  { id: 'serpent', beast: 'serpent', region: 'lake', color: 0x9affe0, light: 0x50ffc0, x: -57, z: 82, y: 2.75, water: true, hitR: 1.0 },
];

// the two things seven shards make
export const RECIPES = {
  weapon: { need: 3, iron: 12, crystal: 6, key: 'weapon' },
  armor: { need: 4, frost: 12, sun: 6, key: 'armor' },
};

const GEO = {
  gem: new THREE.OctahedronGeometry(0.42, 0),
  gemLow: new THREE.OctahedronGeometry(0.42, 0),
  ring: new THREE.TorusGeometry(0.78, 0.035, 5, 24),
  shard: new THREE.TetrahedronGeometry(0.13, 0),
};

export class Relics {
  constructor(scene, field, tierName = 'medium', opts = {}) {
    this.scene = scene;
    this.field = field;
    this.tier = tierName;
    this.cave = opts.cave || null;
    this.onCollect = null;
    this.onShatter = null;
    this.onCraft = null;
    this.time = 0;
    this.playerPos = null;

    this.root = new THREE.Group();
    this.root.name = 'relics';
    scene.add(this.root);

    const raw = this.load();
    this.found = raw.found || {};
    this.crafted = raw.crafted || {};
    this.spent = raw.spent || 0;

    this.items = RELICS.map((r) => this.build(r));
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && typeof raw === 'object') return raw;
    } catch (e) { /* private mode */ }
    return { found: {}, crafted: {}, spent: 0 };
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ found: this.found, crafted: this.crafted, spent: this.spent }));
    } catch (e) { /* private mode */ }
  }

  reset() {
    this.found = {}; this.crafted = {}; this.spent = 0;
    this.save();
    for (const it of this.items) this.dress(it);
  }

  // where the cave gem sits: on a shelf of the first hall, off the wall
  caveSpot() {
    const cave = this.cave;
    if (!cave || !cave.path || !cave.path.length) {
      return { x: CAVE.mouth.x, y: CAVE_MOUTH_TOP(), z: CAVE.mouth.z };
    }
    const P = cave.path;
    const target = Math.min(cave.length * 0.22, 34);
    let i = 0;
    while (i < P.length - 1 && P[i + 1].s < target) i++;
    const a = P[i], c = P[Math.min(P.length - 1, i + 1)];
    const k = clamp((target - a.s) / Math.max(0.001, c.s - a.s), 0, 1);
    const x = a.x + (c.x - a.x) * k, z = a.z + (c.z - a.z) * k;
    const floor = a.y + (c.y - a.y) * k;
    const w = a.w + (c.w - a.w) * k;
    const tx = c.x - a.x, tz = c.z - a.z;
    const tl = Math.hypot(tx, tz) || 1;
    // the right-hand wall, a pace off it and shoulder high
    const nx = -tz / tl, nz = tx / tl;
    return { x: x + nx * (w - 1.35), y: floor + 2.35, z: z + nz * (w - 1.35) };
  }

  build(def) {
    const g = new THREE.Group();
    const spot = def.cave ? this.caveSpot() : { x: def.x, z: def.z };
    let gy = 0;
    if (def.cave) gy = spot.y;
    else gy = (def.water ? 0 : terrainHeight(spot.x, spot.z)) + def.y;
    const pos = new THREE.Vector3(spot.x, gy, spot.z);

    const core = new THREE.MeshStandardMaterial({
      color: def.color, emissive: def.light, emissiveIntensity: 1.9,
      roughness: 0.18, metalness: 0.35, flatShading: true,
    });
    const gem = new THREE.Mesh(GEO.gem, core);
    gem.scale.set(0.72, 1.35, 0.72);
    gem.castShadow = false;
    g.add(gem);

    const ringMat = new THREE.MeshStandardMaterial({
      color: def.color, emissive: def.light, emissiveIntensity: 1.2,
      roughness: 0.3, metalness: 0.7, transparent: true, opacity: 0.9,
    });
    const ring = new THREE.Mesh(GEO.ring, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(0.9, 0.9, 0.9);
    g.add(ring);
    const ring2 = new THREE.Mesh(GEO.ring, ringMat);
    ring2.rotation.set(Math.PI / 2, 0.7, 0.3);
    ring2.scale.set(0.6, 0.6, 0.6);
    g.add(ring2);

    // the light it gives off: enough to be found, not enough to be a beacon
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW || (GLOW = glowTexture()), color: def.color, transparent: true,
      opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.setScalar(2.6);
    g.add(halo);

    const light = new THREE.PointLight(def.light, ((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 0 : 5.5, 28, 1.8);
    light.position.y = 0.15;
    // a light only while someone is near: the world's shaders stay cheap, and a
    // gem across the continent costs nothing
    light.visible = false;
    g.add(light);

    // the socket left behind once it has been claimed
    const socket = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 16), new THREE.MeshStandardMaterial({
      color: 0x3a3630, roughness: 0.9, metalness: 0.2,
    }));
    socket.rotation.x = Math.PI / 2;
    socket.visible = false;
    g.add(socket);

    // a stone plinth under the ground ones, so the gem is not floating in air
    if (!def.cave && !def.water) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.5, 7), new THREE.MeshStandardMaterial({
        color: 0x6a6156, roughness: 0.95,
      }));
      plinth.position.y = -0.9;
      plinth.castShadow = (this.tier !== 'low' && this.tier !== 'ultra');
      g.add(plinth);
    }
    if (def.water) {
      // a wet black rock in the shallows with the gem on top
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 0), new THREE.MeshStandardMaterial({
        color: 0x40484a, roughness: 0.55, metalness: 0.15,
      }));
      rock.position.y = -1.95;
      rock.scale.set(1.1, 1.0, 1.0);
      rock.castShadow = (this.tier !== 'low' && this.tier !== 'ultra');
      g.add(rock);
    }

    g.position.copy(pos);
    g.visible = false;
    this.root.add(g);

    const item = {
      id: def.id, def, group: g, pos, gem, ring, ring2, halo, light, socket,
      found: !!this.found[def.id],
    };
    this.dress(item);
    return item;
  }

  dress(item) {
    const on = !item.found;
    item.gem.visible = on;
    item.ring.visible = on;
    item.ring2.visible = on;
    item.halo.visible = on;
    item.light.visible = on && (this.tier !== 'low' && this.tier !== 'ultra');
    item.light.intensity = on ? (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 0 : 5.5) : 0;
    item.socket.visible = !on;
  }

  // an arrow that reaches a gem: it breaks, and the shard is his
  tryHit(from, to) {
    // the segment an arrow travelled this frame, against each gem's little sphere
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len2 = dx * dx + dy * dy + dz * dz;
    const best = { d: 9e9, item: null };
    for (const it of this.items) {
      if (it.found) continue;
      const r = it.def.hitR || (it.def.cave ? 0.75 : 0.82);
      const px = it.pos.x - from.x, py = it.pos.y - from.y, pz = it.pos.z - from.z;
      const t = len2 > 0 ? clamp((px * dx + py * dy + pz * dz) / len2, 0, 1) : 0;
      const cx = px - dx * t, cy = py - dy * t, cz = pz - dz * t;
      const d = Math.sqrt(cx * cx + cy * cy + cz * cz);
      if (d < r && t < best.d) { best.d = t; best.item = it; }
    }
    return best.item;
  }

  collect(id) {
    const it = this.items.find((x) => x.id === id);
    if (!it || it.found) return false;
    it.found = true;
    this.found[id] = Date.now();
    this.save();
    this.dress(it);
    if (this.onShatter) this.onShatter(it);
    if (this.onCollect) this.onCollect(it);
    return true;
  }

  get total() { return this.items.length; }
  get claimed() { return this.items.filter((x) => x.found).length; }
  get fragments() { return Math.max(0, this.claimed - (this.spent || 0)); }

  canCraft(kind, materials = {}) {
    const r = RECIPES[kind];
    if (!r || this.crafted[kind]) return false;
    if (this.fragments < r.need) return false;
    if ((materials.iron || 0) < (r.iron || 0)) return false;
    if ((materials.crystal || 0) < (r.crystal || 0)) return false;
    if ((materials.frost || 0) < (r.frost || 0)) return false;
    if ((materials.sun || 0) < (r.sun || 0)) return false;
    return true;
  }

  craft(kind, gen) {
    const r = RECIPES[kind];
    if (!r || !gen || this.crafted[kind]) return null;
    if (!this.canCraft(kind, gen.materials)) return null;
    this.spent += r.need;
    gen.materials.iron = Math.max(0, (gen.materials.iron || 0) - (r.iron || 0));
    gen.materials.crystal = Math.max(0, (gen.materials.crystal || 0) - (r.crystal || 0));
    gen.materials.frost = Math.max(0, (gen.materials.frost || 0) - (r.frost || 0));
    gen.materials.sun = Math.max(0, (gen.materials.sun || 0) - (r.sun || 0));
    this.crafted[kind] = true;
    this.save();
    // the armour is worn at once: the keeper's life grows with it
    if (kind === 'armor' && gen.hpMax !== undefined) {
      gen.hpMax = 100 + (gen.towns && gen.towns.save && gen.towns.save.ward ? gen.towns.save.ward * 20 : 0)
        + (gen.towns && gen.towns.mod ? gen.towns.mod().maxhp : 0) + 40;
      gen.hp = Math.min(gen.hpMax, gen.hp + 40);
      if (gen.ui) gen.ui.setHp(gen.hp, gen.hpMax);
    }
    if (this.onCraft) this.onCraft(kind);
    return { kind, spent: this.spent, left: this.fragments };
  }

  // the legendary bow flies its arrows harder and flatter once it is forged
  get bowBonus() { return this.crafted.weapon ? 1.32 : 1.0; }

  update(dt, ctx = {}) {
    this.time += dt;
    this.playerPos = ctx.playerPos || this.playerPos;
    const active = ctx.active !== false;
    if (!active) return;
    const p = this.playerPos;
    for (const it of this.items) {
      const d = p ? Math.hypot(p.x - it.pos.x, p.z - it.pos.z) : 9999;
      const near = d < (it.def.cave ? 120 : 380);
      it.group.visible = near && (it.def.cave ? !!(this.cave && this.cave.inside) : true);
      if (!it.group.visible) continue;
      const t = this.time + it.pos.x * 0.01;
      if (!it.found) {
        it.gem.rotation.y = t * 0.7;
        it.ring.rotation.z = t * 0.5;
        it.ring2.rotation.y = t * 0.4;
        it.gem.position.y = Math.sin(t * 1.3) * 0.10;
        const pulse = 0.75 + 0.25 * Math.sin(t * 2.1);
        it.halo.material.opacity = 0.62 * pulse;
        it.halo.scale.setScalar(2.3 + 0.35 * pulse);
        it.light.visible = d < 90 && (this.tier !== 'low' && this.tier !== 'ultra');
        it.light.intensity = (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 0 : 5.0) * pulse;
      }
    }
  }

  // a place to stand where the gem can be seen and shot: for the harness and
  // for anyone who wants a fair line at it
  approach(id, dist = 16) {
    const it = this.items.find((x) => x.id === id);
    if (!it) return null;
    if (it.def.cave && this.cave && this.cave.path) {
      const P = this.cave.path;
      let bi = 0, bd = 1e9;
      for (let i = 0; i < P.length; i++) {
        const d = Math.hypot(P[i].x - it.pos.x, P[i].z - it.pos.z);
        if (d < bd) { bd = d; bi = i; }
      }
      const j = Math.max(0, bi - 6);
      return { x: P[j].x, y: P[j].y + 0.1, z: P[j].z };
    }
    let best = null;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = it.pos.x + Math.cos(a) * dist;
      const z = it.pos.z + Math.sin(a) * dist;
      const gy = terrainHeight(x, z);
      if (it.def.water && (gy < -0.35 || gy > 8)) continue;   // stand on the low bank, not in the lake
      if (!it.def.water && gy + 0.9 > it.pos.y + 0.4 && Math.abs(gy - it.pos.y) > 3) continue;
      // a clear line to the gem: no hilltop standing in front of it
      let blocked = false;
      const eye = new THREE.Vector3(x, gy + 1.56, z);
      for (let i = 1; i < 14; i++) {
        const k2 = i / 14;
        const px = eye.x + (it.pos.x - eye.x) * k2;
        const pz = eye.z + (it.pos.z - eye.z) * k2;
        const py = eye.y + (it.pos.y - eye.y) * k2;
        if (terrainHeight(px, pz) > py + 0.25) { blocked = true; break; }
      }
      if (blocked) continue;
      const score = Math.abs(gy + 1.4 - it.pos.y) + Math.abs(terrainHeight(x, z) - gy);
      if (!best || score < best.score) best = { x, y: gy + 0.15, z, score };
    }
    return best ? { x: best.x, y: best.y, z: best.z } : null;
  }

  snapshot() {
    return {
      claimed: this.claimed, total: this.total, fragments: this.fragments,
      spent: this.spent || 0, crafted: { ...this.crafted },
      items: this.items.map((it) => ({
        id: it.id, found: it.found,
        pos: it.pos.toArray().map((v) => +v.toFixed(1)),
        dist: this.playerPos ? +Math.hypot(this.playerPos.x - it.pos.x, this.playerPos.z - it.pos.z).toFixed(1) : null,
      })),
    };
  }
}

function CAVE_MOUTH_TOP() { return 82.95; }
