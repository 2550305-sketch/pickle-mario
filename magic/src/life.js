// The living side of the road — cooking & alchemy, fishing, foraging, the
// village boards and the research desk.
//
// One module owns everything a keeper does between fights:
//   · three hearths (버들개 화덕 · 숯골 가마솥 · 영지 화덕) that open the gothic
//     cooking & alchemy card (six dishes and five elixirs, each with a real
//     heal or a timed buff: guard · fire · speed · regen · fireCd)
//   · six fishing banks (four around 거울호수, 모래벌 오아시스, 포자 웅덩이), the
//     bobber on the water and the bite/reel timing minigame, eight fish of four
//     rarities, the codex and the occasional coin or treasure shard
//   · twelve forage patches (약초 · 발광 버섯 · 배추) that grow back
//   · two commission boards and the research desk at Asel's camp
//   · the skill tree (Research) and the daily board (Daily)
// All of it — fish, forage, pantry, buffs, codex, research nodes and the day's
// commissions — is kept in localStorage.
import * as THREE from '../vendor/three.module.min.js';
import { t } from './i18n.js';
import { sfx } from './sfx.js';
import { saveBag } from './harvest.js';
import { WORLD } from './world.js';
import { ESTATE } from './buildings.js';
import { townPoint } from './towns-data.js';
import { Research } from './research.js';
import { Daily } from './daily.js';

const STORE = 'aetheria.life';

// ------------------------------------------------------------------ fish
export const FISH = {
  minnow: { id: 'minnow', rarity: 'common', price: 4, cm: [8, 16], color: 0xa9c4d6 },
  crucian: { id: 'crucian', rarity: 'common', price: 6, cm: [15, 28], color: 0xc9a85c },
  sweetfish: { id: 'sweetfish', rarity: 'uncommon', price: 14, cm: [18, 30], color: 0xd9d2b0 },
  catfish: { id: 'catfish', rarity: 'uncommon', price: 16, cm: [35, 70], color: 0x6d6a63 },
  dunefish: { id: 'dunefish', rarity: 'uncommon', price: 12, cm: [10, 20], color: 0xe0b36a },
  mirrorcarp: { id: 'mirrorcarp', rarity: 'rare', price: 38, cm: [45, 90], color: 0xe8e2d2 },
  etherfish: { id: 'etherfish', rarity: 'rare', price: 60, cm: [30, 60], color: 0x7bf0ff },
  goldloach: { id: 'goldloach', rarity: 'legend', price: 120, cm: [20, 35], color: 0xffcf4a },
};
export const FISH_ORDER = ['minnow', 'crucian', 'sweetfish', 'catfish', 'dunefish', 'mirrorcarp', 'etherfish', 'goldloach'];
export const RARITY = {
  // the reel pointer swings at this pace (rad/s) so a phone thumb has a fair window
  common: { zone: 0.42, speed: 1.7 },
  uncommon: { zone: 0.34, speed: 1.9 },
  rare: { zone: 0.28, speed: 2.1 },
  legend: { zone: 0.22, speed: 2.4 },
};

const SPOT_DEFS = [
  { id: 'mirror-willow', nameKey: 'life.spot.mirror-willow', subKey: 'life.spot.mirror-willow.sub', angle: 0.874,
    table: { minnow: 40, crucian: 30, sweetfish: 20, mirrorcarp: 7, goldloach: 3 } },
  { id: 'mirror-north', nameKey: 'life.spot.mirror-north', subKey: 'life.spot.mirror-north.sub', angle: -1.15,
    table: { minnow: 34, crucian: 28, sweetfish: 22, catfish: 12, mirrorcarp: 4 } },
  { id: 'mirror-south', nameKey: 'life.spot.mirror-south', subKey: 'life.spot.mirror-south.sub', angle: 1.95,
    table: { crucian: 35, catfish: 30, minnow: 18, sweetfish: 12, mirrorcarp: 5 } },
  { id: 'mirror-west', nameKey: 'life.spot.mirror-west', subKey: 'life.spot.mirror-west.sub', angle: 3.05,
    table: { minnow: 30, crucian: 25, sweetfish: 20, catfish: 15, mirrorcarp: 8, goldloach: 2 } },
];

// ------------------------------------------------------------------ cooking
// need keys: anyFish (cheapest fish in the bag), fish:<id>, herb, mushroom,
// cabbage (the forage bag) and the seven materials (wood, stone, mana, iron,
// frost, sun, crystal).
export const RECIPES = [
  { id: 'gukbap', kind: 'food', icon: '🍲', need: { anyFish: 1, cabbage: 1, herb: 1, wood: 1 }, heal: 35, buff: { mods: { guard: 0.92 }, dur: 90 } },
  { id: 'skewer', kind: 'food', icon: '🍢', need: { anyFish: 1, mushroom: 1, wood: 1 }, heal: 22, buff: { mods: { fire: 1.12 }, dur: 90 } },
  { id: 'hotpot', kind: 'food', icon: '🍄', need: { mushroom: 2, herb: 1, cabbage: 1, anyFish: 1 }, heal: 45, buff: { mods: { regen: 1.6 }, dur: 60 } },
  { id: 'eotang', kind: 'food', icon: '🌶', need: { anyFish: 1, cabbage: 1, herb: 1, mushroom: 1 }, heal: 30, buff: { mods: { speed: 1.15 }, dur: 75 } },
  { id: 'carpStew', kind: 'food', icon: '🐟', need: { 'fish:mirrorcarp': 1, cabbage: 1, herb: 1 }, heal: 60, buff: { mods: { guard: 0.88 }, dur: 120 } },
  { id: 'namul', kind: 'food', icon: '🌿', need: { herb: 2, mushroom: 1, cabbage: 1 }, heal: 25, buff: { mods: { fireCd: 0.90 }, dur: 90 } },
  { id: 'healPotion', kind: 'elixir', icon: '🧪', need: { herb: 1, mana: 1, frost: 1 }, heal: 55 },
  { id: 'manaDraught', kind: 'elixir', icon: '⚗', need: { mana: 1, crystal: 1, herb: 1 }, buff: { mods: { fireCd: 0.82 }, dur: 120 } },
  { id: 'swiftElixir', kind: 'elixir', icon: '🪽', need: { herb: 1, sun: 1, mana: 1 }, buff: { mods: { speed: 1.25 }, dur: 120 } },
  { id: 'flameWard', kind: 'elixir', icon: '🛡', need: { frost: 2, crystal: 1, herb: 1 }, buff: { mods: { guard: 0.82 }, dur: 120 } },
  { id: 'emberFury', kind: 'elixir', icon: '🔥', need: { mana: 2, crystal: 1, sun: 1 }, buff: { mods: { fire: 1.25 }, dur: 120 } },
];
export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
const MAT_KEYS = ['wood', 'stone', 'mana', 'iron', 'frost', 'sun', 'crystal'];
const FORAGE_KEYS = ['herb', 'mushroom', 'cabbage'];

// what a need key is called in the dictionary, and how many the bag holds
function needName(key) {
  if (key === 'anyFish') return t('life.fish.any');
  if (key.startsWith('fish:')) return t(`life.fish.${key.slice(5)}.name`);
  if (MAT_KEYS.includes(key)) return t(`mat.${key}.name`);
  return t(`life.forage.${key}.name`);
}

// ------------------------------------------------------------------ stations
const STATION_DEFS = [
  { id: 'willow-hearth', kind: 'hearth', nameKey: 'life.station.willow', subKey: 'life.station.willow.sub', at: () => townPoint('willow', -23.8, -3.2) },
  { id: 'charcoal-cauldron', kind: 'cauldron', nameKey: 'life.station.charcoal', subKey: 'life.station.charcoal.sub', at: () => townPoint('charcoal', -6.4, -11.8) },
  { id: 'estate-cookfire', kind: 'cookfire', nameKey: 'life.station.estate', subKey: 'life.station.estate.sub', at: () => ({ x: ESTATE.x - 8.2, z: ESTATE.z + 5.4 }) },
];

const BOARD_DEFS = [
  { id: 'board-willow', kind: 'board', nameKey: 'daily.board.willow', subKey: 'daily.board.willow.sub', at: () => townPoint('willow', 6.2, -8.0) },
  { id: 'board-charcoal', kind: 'board', nameKey: 'daily.board.charcoal', subKey: 'daily.board.charcoal.sub', at: () => townPoint('charcoal', 2.4, -1.6) },
  { id: 'asel-desk', kind: 'research', nameKey: 'research.desk.name', subKey: 'research.desk.sub', at: () => ({ x: 38.6, z: 73.2 }) },
];

const FORAGE_DEFS = [
  { id: 'cabbage-1', kind: 'cabbage', at: () => ({ x: ESTATE.x - 9.6, z: ESTATE.z - 7.2 }) },
  { id: 'cabbage-2', kind: 'cabbage', at: () => ({ x: ESTATE.x - 0.4, z: ESTATE.z - 10.2 }) },
  { id: 'cabbage-3', kind: 'cabbage', at: () => ({ x: ESTATE.x + 5.2, z: ESTATE.z - 7.6 }) },
  { id: 'cabbage-4', kind: 'cabbage', at: () => ({ x: ESTATE.x - 4.6, z: ESTATE.z - 8.6 }) },
  { id: 'herb-1', kind: 'herb', at: () => ({ x: 40.5, z: 64.5 }) },
  { id: 'herb-2', kind: 'herb', at: () => ({ x: -44.0, z: 152.0 }) },
  { id: 'herb-3', kind: 'herb', at: () => townPoint('charcoal', 6.0, 12.0) },
  { id: 'herb-4', kind: 'herb', at: () => ({ x: 694.0, z: 170.0 }) },
  { id: 'mush-1', kind: 'mushroom', at: () => ({ x: -458.0, z: -462.0 }) },
  { id: 'mush-2', kind: 'mushroom', at: () => ({ x: -478.0, z: -490.0 }) },
  { id: 'mush-3', kind: 'mushroom', at: () => townPoint('charcoal', 12.5, 14.5) },
  { id: 'mush-4', kind: 'mushroom', at: () => ({ x: -202.0, z: -92.0 }) },
];

const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// ------------------------------------------------------------------ props
function makeMats() {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.86, metalness: o.metal ?? 0.0,
    emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 0,
  });
  return {
    stone: std(0x6f6a60), darkStone: std(0x4e4a44), wood: std(0x6b4a2f), darkWood: std(0x3f2c1c),
    iron: std(0x2b2a2c, { rough: 0.5, metal: 0.6 }), clay: std(0x8a5a32),
    ember: std(0xff7a2a, { emissive: 0xff5a12, ei: 1.5 }), flame: std(0xffb24a, { emissive: 0xff8a22, ei: 2.0 }),
    paper: std(0xd9c79a), cloth: std(0x8d3d2f), leaf: std(0x5f8a44), leaf2: std(0x7da653),
    cap: std(0x63d8c0, { emissive: 0x2fb8a6, ei: 0.9 }), capViolet: std(0xb49cff, { emissive: 0x7a66e0, ei: 0.9 }),
    stem: std(0xe6dcc4), gold: std(0xc9a35c, { metal: 0.5, rough: 0.4 }),
    bookA: std(0x6a2a24), bookB: std(0x2c4a5c), bookC: std(0x4a4030),
    bobRed: std(0xd94a2a, { emissive: 0x7a1c0c, ei: 0.5 }), bobWhite: std(0xe8e2d4),
  };
}

function box(g, w, h, d, m, x, y, z, ry = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function cyl(g, rt, rb, h, m, x, y, z, seg = 8, ry = 0) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function sph(g, r, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
  o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}

export class Life {
  constructor(game) {
    this.game = game;
    this.clock = 0;
    // ---- saved state
    this.fish = {};           // fish id → count in the bag
    this.forage = { herb: 0, mushroom: 0, cabbage: 0 };
    this.dishes = {};         // recipe id → count cooked
    this.buffs = {};          // recipe id → until (ms epoch)
    this.codex = {};          // fish id → { count, best, where }
    this.spots = {};          // spot id → { catches, best }
    this.stats = { cooked: 0, caught: 0, gathered: 0, sold: 0 };
    this.treasure = 0;
    this.load();
    this.research = new Research(game);
    this.daily = new Daily(game, this);
    this._shieldReadyAt = 0;
    this._burning = [];
    this.fishState = { active: false, phase: 'idle', t: 0, spot: null };

    this.mats = makeMats();
    this.root = new THREE.Group();
    this.root.name = 'life';
    game.scene.add(this.root);
    this.stations = [];
    this.spotsList = [];
    this.forageNodes = [];
    this.boards = [];
    this.bobber = null;
    this.buildStations();
    this.buildSpots();
    this.buildBoards();
    this.buildForage();
    this.buildBobber();
  }

  // ------------------------------------------------------------- persistence
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && typeof raw === 'object') {
        this.fish = raw.fish || {};
        this.forage = { herb: 0, mushroom: 0, cabbage: 0, ...(raw.forage || {}) };
        this.dishes = raw.dishes || {};
        this.buffs = raw.buffs || {};
        this.codex = raw.codex || {};
        this.spots = raw.spots || {};
        this.stats = { cooked: 0, caught: 0, gathered: 0, sold: 0, ...(raw.stats || {}) };
        this.treasure = Number(raw.treasure) || 0;
      }
    } catch (e) { /* private mode */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        v: 1, fish: this.fish, forage: this.forage, dishes: this.dishes, buffs: this.buffs,
        codex: this.codex, spots: this.spots, stats: this.stats, treasure: this.treasure,
      }));
    } catch (e) { /* ignore */ }
  }

  resetAll() {
    this.fish = {}; this.forage = { herb: 0, mushroom: 0, cabbage: 0 };
    this.dishes = {}; this.buffs = {}; this.codex = {}; this.spots = {};
    this.stats = { cooked: 0, caught: 0, gathered: 0, sold: 0 }; this.treasure = 0;
    this.save();
    this.research.reset();
    this.refreshAll();
  }

  // ------------------------------------------------------------------ world
  buildStations() {
    for (const def of STATION_DEFS) {
      const p = def.at();
      const y = this.game.field.sample(p.x, p.z);
      const g = new THREE.Group();
      g.position.set(p.x, y, p.z);
      g.rotation.y = (def.id.length * 0.77) % 6.28;
      const M = this.mats;
      // a ring of hearth stones for every station
      const nSt = def.kind === 'cookfire' ? 6 : 8;
      for (let i = 0; i < nSt; i++) {
        const a = (i / nSt) * Math.PI * 2;
        sph(g, 0.24 + (i % 2) * 0.05, i % 3 ? M.stone : M.darkStone, Math.cos(a) * 0.92, 0.12, Math.sin(a) * 0.92, 1.1, 0.7, 1.0);
      }
      for (let i = 0; i < 3; i++) {
        const o = cyl(g, 0.075, 0.09, 1.05, M.darkWood, 0, 0.22, 0, 6);
        o.rotation.z = Math.PI / 2; o.rotation.y = i * 0.95; o.position.y = 0.24;
      }
      sph(g, 0.24, M.ember, 0, 0.2, 0, 1.25, 0.55, 1.25);
      sph(g, 0.12, M.flame, 0.05, 0.34, 0.04, 0.8, 1.5, 0.8);
      // the iron pot over the fire: two posts, a crossbar and a hanging cauldron
      for (const sx of [-0.72, 0.72]) cyl(g, 0.055, 0.065, 1.75, M.darkWood, sx, 0.875, 0, 6);
      const bar = cyl(g, 0.045, 0.045, 1.6, M.iron, 0, 1.68, 0, 6); bar.rotation.z = Math.PI / 2;
      cyl(g, 0.018, 0.018, 0.42, M.iron, 0, 1.46, 0, 5);
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, 0.28, Math.PI * 0.72), M.iron);
      pot.position.set(0, 0.98, 0); pot.castShadow = true; g.add(pot);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 5, 16), M.iron);
      lip.rotation.x = Math.PI / 2; lip.position.set(0, 1.2, 0); g.add(lip);
      // a ladle resting on the rim, a stack of bowls beside the stones
      const ladle = cyl(g, 0.022, 0.022, 0.62, M.wood, 0.34, 1.33, 0.1, 5); ladle.rotation.z = -0.75;
      for (let i = 0; i < 3; i++) cyl(g, 0.16, 0.12, 0.07, i === 2 ? M.clay : M.stone, 1.35, 0.05 + i * 0.075, 0.35, 10);
      const light = new THREE.PointLight(0xff9a4a, 1.6, 9, 2);
      light.position.set(0, 0.7, 0); g.add(light);
      this.root.add(g);
      this.stations.push({
        ...def, x: p.x, z: p.z, y, group: g, light, fireY: y + 0.34,
      });
    }
  }

  // the shore of the lake where the scan first steps above the water line
  shoreSpot(angle) {
    const f = this.game.field;
    const lx = WORLD.lake.x, lz = WORLD.lake.z;
    for (let r = WORLD.lake.r * 0.42; r < WORLD.lake.r * 1.5; r += 1.2) {
      const x = lx + Math.cos(angle) * r, z = lz + Math.sin(angle) * r;
      const h = f.sample(x, z);
      if (h < 0.32) continue;
      const wx = lx + Math.cos(angle) * (r - 3.4), wz = lz + Math.sin(angle) * (r - 3.4);
      if (f.sample(wx, wz) > -0.35) continue;
      return { x, z, y: h, water: { x: wx, z: wz, y: WORLD.waterLevel } };
    }
    return null;
  }

  buildSpots() {
    const f = this.game.field;
    for (const def of SPOT_DEFS) {
      const sh = this.shoreSpot(def.angle);
      if (!sh) continue;
      this.addSpot({ ...def, ...sh, waterY: sh.water.y });
    }
    // the oasis spring in the ash dunes (pool centre 690, 148.5 · surface +0.12)
    {
      const base = f.sample(690, 150);
      const x = 690, z = 155.8;
      this.addSpot({
        id: 'oasis', nameKey: 'life.spot.oasis', subKey: 'life.spot.oasis.sub',
        x, z, y: f.sample(x, z),
        water: { x: 690, z: 152.5, y: base + 0.14 }, waterY: base + 0.14,
        table: { dunefish: 48, crucian: 22, catfish: 22, sweetfish: 6, goldloach: 2 },
      });
    }
    // the spore pool at the heart of the glowcap grove (pool -510, -506)
    {
      const py = f.sample(-510, -506);
      const x = -510, z = -499.4;
      this.addSpot({
        id: 'glowpool', nameKey: 'life.spot.glowpool', subKey: 'life.spot.glowpool.sub',
        x, z, y: f.sample(x, z),
        water: { x: -510, z: -502.3, y: py + 0.2 }, waterY: py + 0.2,
        table: { etherfish: 55, catfish: 20, crucian: 15, mirrorcarp: 8, goldloach: 2 },
      });
    }
  }

  addSpot(def) {
    const g = new THREE.Group();
    g.position.set(def.x, def.y, def.z);
    const M = this.mats;
    // the angler's post: a leaning rod, a creel basket and a small bucket by the bank
    const dx = def.water.x - def.x, dz = def.water.z - def.z;
    const dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl;
    const px = def.x - uz * 1.25, pz = def.z + ux * 1.25;
    const post = new THREE.Group(); post.position.set(px, def.y, pz);
    cyl(post, 0.07, 0.09, 1.5, M.darkWood, 0, 0.75, 0, 6);
    const rod = cyl(post, 0.022, 0.032, 2.3, M.wood, 0.1, 1.85, 0.18, 5);
    rod.rotation.x = 0.5; rod.rotation.z = -0.3;
    cyl(post, 0.24, 0.19, 0.4, M.clay, -0.5, 0.2, 0.1, 10);
    const basket = cyl(post, 0.26, 0.2, 0.34, M.wood, 0.56, 0.17, -0.14, 10);
    basket.rotation.z = 0.15;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 5, 14), M.gold);
    rim.rotation.x = Math.PI / 2; rim.position.set(0.56, 0.34, -0.14); post.add(rim);
    g.add(post);
    this.root.add(g);
    const spot = { ...def, group: g, prop: post };
    this.spotsList.push(spot);
  }

  buildBoards() {
    for (const def of BOARD_DEFS) {
      const p = def.at();
      const y = this.game.field.sample(p.x, p.z);
      const g = new THREE.Group();
      g.position.set(p.x, y, p.z);
      g.rotation.y = def.kind === 'board' ? 0.5 : -0.9;
      const M = this.mats;
      if (def.kind === 'board') {
        for (const sx of [-1.05, 1.05]) cyl(g, 0.1, 0.13, 2.5, M.darkWood, sx, 1.25, 0, 6);
        box(g, 2.55, 1.35, 0.12, M.wood, 0, 1.72, 0.02);
        box(g, 2.8, 0.12, 0.46, M.darkStone, 0, 2.5, 0.02);
        box(g, 2.7, 0.1, 0.4, M.darkWood, 0, 2.42, 0.02);
        // pinned errands: pale slips, one with a red seal
        box(g, 0.56, 0.66, 0.03, M.paper, -0.72, 1.78, 0.1, 0.04);
        box(g, 0.56, 0.66, 0.03, M.paper, 0.02, 1.74, 0.1, -0.03);
        box(g, 0.5, 0.56, 0.03, M.paper, 0.72, 1.8, 0.1, 0.05);
        sph(g, 0.07, M.cloth, 0.72, 1.92, 0.135, 1, 1, 0.4);
        box(g, 0.5, 0.08, 0.03, M.cloth, 0, 2.12, 0.1);
        cyl(g, 0.07, 0.07, 0.34, M.ember, 0, 0.1, 0.55, 8);
      } else {
        // the research desk at Asel's camp: a bench of books, a candle and a crystal
        box(g, 1.9, 0.1, 0.95, M.wood, 0, 0.9, 0);
        for (const sx of [-0.82, 0.82]) for (const sz of [-0.36, 0.36]) cyl(g, 0.05, 0.06, 0.9, M.darkWood, sx, 0.45, sz, 5);
        box(g, 0.62, 0.13, 0.46, M.bookA, -0.42, 1.0, 0.06, 0.18);
        box(g, 0.56, 0.11, 0.42, M.bookB, -0.36, 1.12, 0.04, -0.12);
        box(g, 0.5, 0.1, 0.4, M.bookC, 0.44, 0.99, -0.05, 0.35);
        cyl(g, 0.035, 0.04, 0.24, M.paper, 0.1, 1.07, 0.22, 8);
        sph(g, 0.05, M.flame, 0.1, 1.24, 0.22, 1, 1.4, 1);
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), M.cap);
        cr.position.set(0.72, 1.12, 0.18); g.add(cr);
        const light = new THREE.PointLight(0x7fe8d8, 1.2, 7, 2);
        light.position.set(0.5, 1.3, 0.2); g.add(light);
        this._deskCrystal = cr;
        this._deskLight = light;
      }
      this.root.add(g);
      this.boards.push({ ...def, x: p.x, z: p.z, y, group: g });
    }
  }

  buildForage() {
    const M = this.mats;
    for (const def of FORAGE_DEFS) {
      const p = def.at();
      const y = this.game.field.sample(p.x, p.z);
      const g = new THREE.Group();
      g.position.set(p.x, y, p.z);
      g.rotation.y = (def.id.charCodeAt(def.id.length - 1) * 0.7) % 6.28;
      if (def.kind === 'cabbage') {
        for (let i = 0; i < 4; i++) {
          const a = i * 1.5;
          sph(g, 0.3, i % 2 ? M.leaf : M.leaf2, Math.cos(a) * 0.32, 0.26, Math.sin(a) * 0.32, 1.0, 0.78, 1.0);
        }
        sph(g, 0.36, M.leaf2, 0, 0.36, 0, 0.95, 0.9, 0.95);
      } else if (def.kind === 'herb') {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.72, 5), i % 2 ? M.leaf : M.leaf2);
          leaf.position.set(Math.cos(a) * 0.16, 0.34, Math.sin(a) * 0.16);
          leaf.rotation.z = Math.cos(a) * 0.4; leaf.rotation.x = Math.sin(a) * 0.4;
          leaf.castShadow = true; g.add(leaf);
          sph(g, 0.065, M.paper, Math.cos(a) * 0.3, 0.68, Math.sin(a) * 0.3);
        }
      } else {
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1, r = i ? 0.42 : 0, h = i ? 0.34 : 0.5;
          cyl(g, 0.055, 0.07, h, M.stem, Math.cos(a) * r, h / 2, Math.sin(a) * r, 6);
          sph(g, 0.24 - i * 0.03, i === 1 ? M.capViolet : M.cap, Math.cos(a) * r, h + 0.02, Math.sin(a) * r, 1.25, 0.62, 1.25);
        }
        const light = new THREE.PointLight(0x65e0d0, 0.7, 5, 2);
        light.position.set(0, 0.8, 0); g.add(light);
      }
      this.root.add(g);
      this.forageNodes.push({
        id: def.id, kind: def.kind, x: p.x, z: p.z, y, group: g,
        ready: true, respawnAt: 0,
      });
    }
  }

  buildBobber() {
    const g = new THREE.Group();
    const M = this.mats;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), M.bobRed);
    ball.position.y = 0.12; g.add(ball);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 6), M.bobWhite);
    cap.position.y = 0.2; g.add(cap);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 5), M.paper);
    stem.position.y = 0.34; g.add(stem);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 26), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.7, 26), ringMat.clone());
    ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.02; ring2.visible = false; g.add(ring2);
    g.visible = false;
    this.game.scene.add(g);
    this.bobber = g;
    this.bobberRing = ring;
    this.bobberRing2 = ring2;
    this.bobberBall = ball;
  }

  // ------------------------------------------------------------------ lookups
  totalFish() {
    let n = 0;
    for (const k of Object.keys(this.fish)) n += this.fish[k] || 0;
    return n;
  }

  cheapestFish() {
    let best = null;
    for (const id of FISH_ORDER) {
      if ((this.fish[id] || 0) > 0 && (!best || FISH[id].price < FISH[best].price)) best = id;
    }
    return best;
  }

  countNeed(key) {
    if (key === 'anyFish') return this.totalFish();
    if (key.startsWith('fish:')) return this.fish[key.slice(5)] || 0;
    if (MAT_KEYS.includes(key)) return (this.game.materials || {})[key] || 0;
    return this.forage[key] || 0;
  }

  payNeed(key, n) {
    if (key === 'anyFish') {
      for (let i = 0; i < n; i++) {
        const id = this.cheapestFish();
        if (!id) return false;
        this.fish[id] -= 1;
        if (this.fish[id] <= 0) delete this.fish[id];
      }
      return true;
    }
    if (key.startsWith('fish:')) {
      this.fish[key.slice(5)] = Math.max(0, (this.fish[key.slice(5)] || 0) - n);
      return true;
    }
    if (MAT_KEYS.includes(key)) {
      this.game.materials[key] = Math.max(0, (this.game.materials[key] || 0) - n);
      saveBag(this.game.materials);
      return true;
    }
    this.forage[key] = Math.max(0, (this.forage[key] || 0) - n);
    return true;
  }

  missingFor(recipe) {
    const out = [];
    for (const k of Object.keys(recipe.need)) {
      const have = this.countNeed(k);
      if (have < recipe.need[k]) out.push({ key: k, name: needName(k), have, need: recipe.need[k] });
    }
    return out;
  }

  canCraft(recipe) { return this.missingFor(recipe).length === 0; }

  // ------------------------------------------------------------------ adding
  refreshAll() {
    const g = this.game;
    if (g.refreshBag) g.refreshBag();
    if (this.ui) this.ui.refresh();
    if (g.applyBuildingMods) g.applyBuildingMods(0);
  }

  addCoins(n = 0) {
    const g = this.game;
    g.coins = Math.max(0, g.coins + n);
    if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards);
    this.refreshAll();
    return g.coins;
  }

  addShards(n = 0) {
    const g = this.game;
    g.shards = Math.max(0, (g.shards || 0) + n);
    if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards);
    this.refreshAll();
    return g.shards;
  }

  addMat(k, n = 1) {
    const g = this.game;
    g.materials[k] = (g.materials[k] || 0) + n;
    saveBag(g.materials);
    this.refreshAll();
    return g.materials[k];
  }

  // ------------------------------------------------------------------ cooking
  craft(id) {
    const r = RECIPE_BY_ID[id];
    if (!r) return { ok: false, reason: 'unknown' };
    const miss = this.missingFor(r);
    if (miss.length) return { ok: false, reason: 'mats', missing: miss };
    for (const k of Object.keys(r.need)) this.payNeed(k, r.need[k]);
    this.dishes[id] = (this.dishes[id] || 0) + 1;
    this.stats.cooked += 1;
    this.save();
    const name = t(`life.r.${id}.name`);
    if (this.game.ui) this.game.ui.showToast(name, t('life.cook.toast', { name, left: this.dishes[id] }), 2800);
    if (sfx.cookDone) sfx.cookDone();
    if (this.game.spark) this.game.spark(this.game.player.pos.x, this.game.player.pos.y + 1.0, this.game.player.pos.z, 8, 1.0);
    const dch = this.daily.progress('cook', 1);
    this.afterDaily(dch);
    this.refreshAll();
    return { ok: true, id, left: this.dishes[id] };
  }

  useDish(id) {
    const r = RECIPE_BY_ID[id];
    if (!r || (this.dishes[id] || 0) <= 0) {
      if (this.game.ui) this.game.ui.hint(t('life.use.none'), 2200);
      return { ok: false, reason: 'none' };
    }
    this.dishes[id] -= 1;
    if (this.dishes[id] <= 0) delete this.dishes[id];
    const g = this.game;
    let healed = 0;
    if (r.heal) {
      const before = g.hp;
      g.hp = Math.min(g.hpMax, g.hp + r.heal);
      healed = Math.round(g.hp - before);
      if (g.ui && g.ui.setHp) g.ui.setHp(g.hp, g.hpMax);
    }
    let buff = null;
    if (r.buff) {
      const until = Date.now() + r.buff.dur * 1000;
      this.buffs[id] = until;
      buff = { id, dur: r.buff.dur, until };
    }
    this.save();
    const name = t(`life.r.${id}.name`);
    const effect = t(`life.r.${id}.effect`);
    if (g.ui) g.ui.showToast(name, healed > 0 ? t('life.use.toastHeal', { effect, hp: healed }) : t('life.use.toast', { effect }), 3200);
    if (sfx.eat) sfx.eat();
    this.refreshAll();
    return { ok: true, id, healed, buff, left: this.dishes[id] || 0 };
  }

  pruneBuffs() {
    const now = Date.now();
    let changed = false;
    for (const id of Object.keys(this.buffs)) {
      if (!(this.buffs[id] > now)) { delete this.buffs[id]; changed = true; }
    }
    if (changed) this.save();
  }

  activeBuffs() {
    this.pruneBuffs();
    const now = Date.now();
    const out = [];
    for (const id of Object.keys(this.buffs)) {
      out.push({
        id, name: t(`life.r.${id}.name`), effect: t(`life.r.${id}.effect`),
        left: Math.max(0, Math.ceil((this.buffs[id] - now) / 1000)),
      });
    }
    return out.sort((a, b) => a.left - b.left);
  }

  // every buff and every research node folded together
  mod() {
    this.pruneBuffs();
    const now = Date.now();
    const o = {
      speed: 1, fire: 1, fireCd: 1, guard: 1, regen: 0,
      fireRadius: 1, meteorRadius: 1, meteorDmg: 1, crit: 0, chain: 0, chainJump: 7,
      burnDur: 0, burnDps: 0, shield: 0, shieldCd: 14,
      updraft: 1, glideSpeed: 1, slideCd: 1,
    };
    for (const id of Object.keys(this.buffs)) {
      if (!(this.buffs[id] > now)) continue;
      const r = RECIPE_BY_ID[id];
      const mods = (r && r.buff && r.buff.mods) || {};
      for (const k of Object.keys(mods)) {
        if (k === 'regen') o.regen += mods[k];
        else o[k] = (o[k] || 1) * mods[k];
      }
    }
    const res = this.research.mod();
    o.fire *= res.fire; o.fireRadius *= res.fireRadius; o.meteorRadius *= res.meteorRadius; o.meteorDmg *= res.meteorDmg;
    o.fireCd *= res.fireCd; o.guard *= res.guard; o.crit += res.crit; o.chain = Math.max(o.chain, res.chain);
    o.chainJump = res.chainJump;
    o.burnDur = Math.max(o.burnDur, res.burnDur); o.burnDps = Math.max(o.burnDps, res.burnDps);
    o.shield = Math.max(o.shield, res.shield); o.shieldCd = res.shieldCd;
    o.updraft *= res.updraft; o.glideSpeed *= res.glideSpeed; o.slideCd *= res.slideCd; o.speed *= res.speed;
    return o;
  }

  // a blow reaches him: the flame shield (ward1) drinks up to its fill first
  absorb(taken, time) {
    const res = this.research.mod();
    if (!res.shield) return taken;
    if (time < this._shieldReadyAt) return taken;
    const ab = Math.min(res.shield, taken);
    this._shieldReadyAt = time + (res.shieldCd || 14);
    this._shieldAbsorbed = (this._shieldAbsorbed || 0) + ab;
    if (this.game.ui) {
      this.game.ui.showToast(t('research.n.ward1.name'), t('research.shield.toast', { n: Math.round(ab) }), 2200);
    }
    if (this.game.spark && this.game.player) this.game.spark(this.game.player.pos.x, this.game.player.pos.y + 1.2, this.game.player.pos.z, 10, 1.0);
    return taken - ab;
  }

  // ------------------------------------------------------------------ spell hooks
  onSpellImpact(pos, big) {
    const b = this.game.bandits;
    if (!b) return;
    const res = this.research.mod();
    const radius = big ? 7.5 * res.meteorRadius : 3.4 * res.fireRadius;
    // burn: everything caught in the burst keeps smouldering
    if (res.burnDur > 0) {
      for (const m of b.list) {
        if (m.dead) continue;
        const d = Math.hypot(m.pos.x - pos.x, m.pos.y + 1.0 - pos.y, m.pos.z - pos.z);
        if (d <= radius + 0.6) {
          m._burnUntil = this.game.time + res.burnDur;
          m._burnDps = res.burnDps || 5;
          m._burnAcc = m._burnAcc || 0;
        }
      }
    }
    // chain: the fireball leaps to the nearest body just outside the burst
    if (res.chain > 0 && !big) {
      let best = null, bd = Infinity;
      for (const m of b.list) {
        if (m.dead) continue;
        const d = Math.hypot(m.pos.x - pos.x, m.pos.y + 1.0 - pos.y, m.pos.z - pos.z);
        if (d > radius + 0.6 && d <= radius + res.chainJump && d < bd) { bd = d; best = m; }
      }
      if (best) {
        const dmg = 30 * (b.dmgScale || 1) * res.chain;
        const dir = new THREE.Vector3(best.pos.x - pos.x, 0, best.pos.z - pos.z).normalize();
        best.takeHit(dmg, dir);
        if (this.game.spark) this.game.spark(best.pos.x, best.pos.y + 1.1, best.pos.z, 8, 1.3);
        b.lastChain = { x: +best.pos.x.toFixed(1), z: +best.pos.z.toFixed(1), dmg: +dmg.toFixed(1) };
      }
    }
  }

  updateBurn(dt) {
    const b = this.game.bandits;
    if (!b) return;
    const now = this.game.time;
    for (const m of b.list) {
      if (m.dead) { m._burnUntil = 0; continue; }
      if (!m._burnUntil) continue;
      if (now >= m._burnUntil) { m._burnUntil = 0; m._burnAcc = 0; continue; }
      m._burnAcc = (m._burnAcc || 0) + (m._burnDps || 5) * dt;
      if (m._burnAcc >= 0.5) {
        const dmg = m._burnAcc; m._burnAcc = 0;
        m.takeHit(dmg, null);
        if (this.game.spark) this.game.spark(m.pos.x, m.pos.y + 1.2, m.pos.z, 3, 1.0);
      }
    }
  }

  // ------------------------------------------------------------------ fish
  rollFish(spot) {
    const table = spot.table;
    let total = 0;
    for (const k of Object.keys(table)) total += table[k];
    let r = Math.random() * total;
    for (const k of Object.keys(table)) { r -= table[k]; if (r <= 0) return k; }
    return Object.keys(table)[0];
  }

  beginFishing(spot) {
    if (!spot) return false;
    const fs = this.fishState;
    fs.active = true; fs.phase = 'cast'; fs.t = 0; fs.spot = spot; fs.wait = 0;
    fs.target = null; fs.reelT = 0; fs.pointer = 0.5; fs.zoneC = 0.5; fs.zoneW = 0.36; fs.speed = 4.6;
    fs.result = null; fs.info = null;
    if (this.bobber) {
      this.bobber.position.set(spot.water.x, spot.water.y, spot.water.z);
      this.bobber.visible = true;
      if (this.bobberRing2) this.bobberRing2.visible = false;
    }
    if (this.game.ui) this.game.ui.showPrompt(null);
    if (sfx.castLine) sfx.castLine();
    if (this.ui) this.ui.openFishing(spot);
    return true;
  }

  updateFishing(dt) {
    const fs = this.fishState;
    if (!fs.active) return;
    fs.t += dt;
    if (fs.phase === 'cast') {
      if (fs.t >= 0.7) { fs.phase = 'wait'; fs.t = 0; fs.wait = 1.25 + Math.random() * 1.5; }
    } else if (fs.phase === 'wait') {
      if (fs.t >= fs.wait) {
        fs.phase = 'bite'; fs.t = 0;
        fs.target = this.rollFish(fs.spot);
        const rar = RARITY[FISH[fs.target].rarity] || RARITY.common;
        fs.zoneW = rar.zone; fs.speed = rar.speed;
        fs.zoneC = 0.24 + Math.random() * 0.52;
        if (sfx.bite) sfx.bite();
      }
    } else if (fs.phase === 'bite') {
      if (fs.t >= 1.65) this.missFish('late');
    } else if (fs.phase === 'reel') {
      fs.reelT += dt;
      fs.pointer = 0.5 + 0.5 * Math.sin(fs.reelT * fs.speed);
      if (fs.reelT > 6.5) this.missFish('escape');
    }
    // the bobber on the water: a slow breath while waiting, a sharp dip on the bite
    if (this.bobber && this.bobber.visible) {
      const w = fs.spot.water;
      const t0 = this.clock;
      let y = w.y;
      let ringS = 1;
      if (fs.phase === 'cast') y = w.y + 0.12;
      else if (fs.phase === 'wait') { y = w.y + 0.02 + Math.sin(t0 * 2.3) * 0.02; ringS = 1 + Math.sin(t0 * 1.9) * 0.12; }
      else if (fs.phase === 'bite') { y = w.y - 0.16 + Math.sin(t0 * 24) * 0.03; ringS = 1.8 + (fs.t * 1.3); }
      else if (fs.phase === 'reel') { y = w.y + 0.04 + Math.sin(t0 * 9) * 0.05; ringS = 1.2; }
      else { y = w.y + 0.02; ringS = 1; }
      this.bobber.position.y = y;
      if (this.bobberRing) {
        this.bobberRing.scale.setScalar(ringS);
        this.bobberRing.material.opacity = fs.phase === 'bite' ? 0.85 : 0.5;
      }
      if (this.bobberRing2) {
        this.bobberRing2.visible = fs.phase === 'bite';
        if (fs.phase === 'bite') {
          const k = (fs.t * 1.6) % 1;
          this.bobberRing2.scale.setScalar(1 + k * 2.2);
          this.bobberRing2.material.opacity = 0.6 * (1 - k);
        }
      }
    }
  }

  fishingPress() {
    const fs = this.fishState;
    if (!fs.active) return { ok: false, phase: 'idle' };
    if (fs.phase === 'cast' || fs.phase === 'wait') {
      return { ok: false, early: true, phase: fs.phase };
    }
    if (fs.phase === 'bite') {
      fs.phase = 'reel'; fs.reelT = 0; fs.pointer = 0.5;
      if (sfx.reel) sfx.reel();
      return { ok: true, phase: 'reel' };
    }
    if (fs.phase === 'reel') {
      const hit = Math.abs(fs.pointer - fs.zoneC) <= fs.zoneW / 2;
      if (hit) { this.landFish(); return { ok: true, phase: 'result', result: 'catch' }; }
      this.missFish('slip');
      return { ok: false, phase: 'result', result: 'miss' };
    }
    if (fs.phase === 'result') {
      return { ok: true, phase: 'result', result: fs.result };
    }
    return { ok: false, phase: fs.phase };
  }

  landFish() {
    const fs = this.fishState;
    const def = FISH[fs.target];
    const spot = fs.spot;
    const cm = +(def.cm[0] + Math.random() * (def.cm[1] - def.cm[0])).toFixed(1);
    this.fish[fs.target] = (this.fish[fs.target] || 0) + 1;
    const c = this.codex[fs.target] || { count: 0, best: 0, where: '' };
    c.count += 1;
    if (cm > c.best) { c.best = cm; c.where = spot.id; }
    this.codex[fs.target] = c;
    const ss = this.spots[spot.id] || { catches: 0, best: 0 };
    ss.catches += 1;
    if (cm > ss.best) ss.best = cm;
    this.spots[spot.id] = ss;
    this.stats.caught += 1;
    let bonus = null;
    const roll = Math.random();
    if (roll < 0.14) {
      const coins = 6 + Math.floor(Math.random() * 13);
      bonus = { type: 'coins', coins };
    } else if (roll < 0.20) {
      this.treasure = (this.treasure || 0) + 1;
      bonus = { type: 'treasure', n: 1 };
    }
    this.save();
    if (bonus && bonus.type === 'coins') this.addCoins(bonus.coins);
    const rarity = def.rarity;
    fs.phase = 'result'; fs.result = 'catch';
    fs.info = {
      id: fs.target, name: t(`life.fish.${fs.target}.name`), rarity,
      rarityLabel: t(`life.rarity.${rarity}`), cm, price: def.price,
      bonus, bonusText: bonus ? (bonus.type === 'coins' ? t('life.fish.bonusCoins', { n: bonus.coins }) : t('life.fish.bonusTreasure')) : '',
      count: this.fish[fs.target], spotName: t(spot.nameKey),
    };
    if (sfx.catchFish) sfx.catchFish();
    if (this.ui) this.ui.onFishResult(fs.info);
    const dch = [...this.daily.progress('fish', 1), ...this.daily.progress('fishKind', 1, fs.target)];
    this.afterDaily(dch);
    this.refreshAll();
  }

  missFish(reason) {
    const fs = this.fishState;
    fs.phase = 'result'; fs.result = 'miss';
    fs.info = { miss: reason, text: t(reason === 'late' ? 'life.fish.missLate' : 'life.fish.missSlip') };
    if (sfx.miss) sfx.miss();
    if (this.ui) this.ui.onFishResult(fs.info);
  }

  closeFishing() {
    const fs = this.fishState;
    fs.active = false; fs.phase = 'idle'; fs.spot = null; fs.info = null;
    if (this.bobber) this.bobber.visible = false;
    if (this.ui) this.ui.closeFishing();
  }

  sellFish(id, n = 1) {
    const def = FISH[id];
    const have = this.fish[id] || 0;
    if (!def || have <= 0) return { ok: false, reason: 'none' };
    const k = Math.min(have, n);
    this.fish[id] = have - k;
    if (this.fish[id] <= 0) delete this.fish[id];
    const coins = def.price * k;
    this.stats.sold += k;
    this.save();
    this.addCoins(coins);
    return { ok: true, id, n: k, coins, left: this.fish[id] || 0 };
  }

  sellFishAll(id) {
    return this.sellFish(id, this.fish[id] || 0);
  }

  spendAnyFish(n) {
    for (let i = 0; i < n; i++) {
      const id = this.cheapestFish();
      if (!id) return false;
      this.fish[id] -= 1;
      if (this.fish[id] <= 0) delete this.fish[id];
    }
    return true;
  }

  // ------------------------------------------------------------------ forage
  gatherForage(node) {
    if (!node || !node.ready) return null;
    node.ready = false;
    node.respawnAt = this.clock + 60;
    if (node.group) node.group.visible = false;
    this.forage[node.kind] = (this.forage[node.kind] || 0) + 1;
    this.stats.gathered += 1;
    this.save();
    const name = t(`life.forage.${node.kind}.name`);
    if (this.game.ui) this.game.ui.showToast(name, t('life.gather.toast', { name, n: this.forage[node.kind] }), 2600);
    if (this.game.spark) this.game.spark(node.x, node.y + 0.5, node.z, 8, 0.8);
    if (sfx.pick) sfx.pick(node.kind);
    const dch = this.daily.progress('gather', 1, node.kind);
    this.afterDaily(dch);
    this.refreshAll();
    return { id: node.id, kind: node.kind, n: this.forage[node.kind] };
  }

  // ------------------------------------------------------------------ daily
  afterDaily(changed) {
    if (!changed || !changed.length) return;
    const done = changed.filter((c) => c.done);
    if (done.length && this.game.ui) {
      for (const c of done) {
        const it = this.daily.byId(c.id);
        if (!it) continue;
        this.game.ui.showToast(t('daily.ready.title'), t('daily.ready.sub', { title: this.daily.titleDesc(it).title }), 3600);
      }
      sfx.chime && sfx.chime(0.95);
    }
    if (this.ui) this.ui.refresh();
  }

  onBanditKill() {
    const ch = this.daily.progress('bandit', 1);
    this.afterDaily(ch);
  }

  uiResearchUnlock(id) {
    const res = this.research.unlock(id);
    if (!res.ok) {
      const key = res.reason === 'locked' ? 'research.err.locked'
        : res.reason === 'coins' ? 'research.err.coins'
          : res.reason === 'shards' ? 'research.err.shards'
            : res.reason === 'fragments' ? 'research.err.fragments'
              : res.reason === 'mats' ? 'research.err.mats' : 'research.err.other';
      if (this.game.ui) this.game.ui.hint(t(key), 2600);
      if (this.ui) this.ui.refresh();
      return res;
    }
    const node = this.research.snapshot().nodes.find((n) => n.id === id);
    const name = node ? node.name : id;
    if (this.game.ui) {
      this.game.ui.showToast(t('research.unlock.title', { name }), t('research.unlock.toast', { effect: node ? node.effect : '' }), 4200);
    }
    if (sfx.researchUnlock) sfx.researchUnlock();
    if (this.game.spark && this.game.player) this.game.spark(this.game.player.pos.x, this.game.player.pos.y + 1.2, this.game.player.pos.z, 16, 1.2);
    this.refreshAll();
    return res;
  }

  uiDailyAction(act, id) {
    let res = { ok: false };
    if (act === 'accept') {
      res = this.daily.accept(id);
      if (res.ok) {
        const it = this.daily.byId(id);
        if (this.game.ui) this.game.ui.showToast(t('daily.accept.title'), t('daily.accept.sub', { title: this.daily.titleDesc(it).title }), 3200);
        if (sfx.chime) sfx.chime(0.7);
      }
    } else if (act === 'deliver') {
      res = this.daily.deliver(id);
      if (res.ok) {
        if (this.game.ui) this.game.ui.showToast(t('daily.deliver.okTitle'), t('daily.deliver.okSub'), 2800);
        if (sfx.chime) sfx.chime(0.85);
      } else if (res.reason === 'have') {
        if (this.game.ui) this.game.ui.hint(t('daily.deliver.need', { have: res.have, need: res.need }), 2600);
      }
    } else if (act === 'claim') {
      const it = this.daily.byId(id);
      const title = it ? this.daily.titleDesc(it).title : '';
      res = this.daily.claim(id);
      if (res.ok) {
        if (this.game.ui) {
          this.game.ui.showToast(t('daily.claim.title', { title }),
            t('daily.claim.sub', { reward: this.daily.rewardText(res.reward) }), 4600);
        }
        if (sfx.chime) sfx.chime(1.15);
        if (this.game.spark && this.game.player) this.game.spark(this.game.player.pos.x, this.game.player.pos.y + 1.2, this.game.player.pos.z, 14, 1.1);
      }
    } else if (act === 'refresh') {
      this.daily.refresh();
      res = { ok: true };
      if (this.game.ui) this.game.ui.hint(t('daily.refresh.toast'), 2400);
      if (sfx.chime) sfx.chime(0.6);
    }
    this.refreshAll();
    return res;
  }

  // ------------------------------------------------------------------ prompts
  nearestInteract(pos) {
    let best = null, bd = Infinity;
    const take = (kind, ref, d, max) => {
      if (d <= max && d < bd) { bd = d; best = { kind, ref, dist: d }; }
    };
    if (this.fishState.active) return null;
    for (const st of this.stations) take('cook', st, dist2(pos.x, pos.z, st.x, st.z), 3.9);
    for (const sp of this.spotsList) take('fish', sp, dist2(pos.x, pos.z, sp.x, sp.z), 4.4);
    for (const n of this.forageNodes) if (n.ready) take('forage', n, dist2(pos.x, pos.z, n.x, n.z), 3.4);
    for (const b of this.boards) take(b.kind, b, dist2(pos.x, pos.z, b.x, b.z), 3.4);
    return best;
  }

  promptFor(it) {
    if (!it) return null;
    if (it.kind === 'cook') {
      return { text: t('life.prompt.cook', { name: t(it.ref.nameKey) }), button: t('life.btn.cook'), buttonKey: 'life.btn.cook' };
    }
    if (it.kind === 'fish') {
      return { text: t('life.prompt.fish', { name: t(it.ref.nameKey) }), button: t('life.btn.fish'), buttonKey: 'life.btn.fish' };
    }
    if (it.kind === 'forage') {
      const name = t(`life.forage.${it.ref.kind}.name`);
      return { text: t('life.prompt.forage', { name }), button: t('life.btn.forage'), buttonKey: 'life.btn.forage' };
    }
    if (it.kind === 'board') {
      return { text: t('daily.prompt.board'), button: t('daily.btn.board'), buttonKey: 'daily.btn.board' };
    }
    if (it.kind === 'research') {
      return { text: t('research.prompt.desk'), button: t('research.btn.desk'), buttonKey: 'research.btn.desk' };
    }
    return null;
  }

  press(it) {
    if (!it) return;
    if (it.kind === 'cook') { if (this.ui) this.ui.openCook(it.ref); return; }
    if (it.kind === 'fish') { this.beginFishing(it.ref); return; }
    if (it.kind === 'forage') { this.gatherForage(it.ref); return; }
    if (it.kind === 'board') { if (this.game.ui) this.game.ui.openQuestsTab('daily'); return; }
    if (it.kind === 'research') { if (this.game.ui) this.game.ui.openQuestsTab('research'); return; }
  }

  // map marks: the fishing banks and the hearths
  mapSpots() {
    const out = [];
    for (const sp of this.spotsList) out.push({ id: sp.id, kind: 'fish', x: sp.x, z: sp.z, nameKey: sp.nameKey, subKey: sp.subKey });
    for (const st of this.stations) out.push({ id: st.id, kind: 'hearth', x: st.x, z: st.z, nameKey: st.nameKey, subKey: st.subKey });
    return out;
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    this.clock += dt;
    if (this.fishState.active) this.updateFishing(dt);
    this.updateBurn(dt);
    // forage grows back
    for (const n of this.forageNodes) {
      if (!n.ready && this.clock >= n.respawnAt) {
        n.ready = true;
        if (n.group) n.group.visible = true;
      }
    }
    // the fires breathe
    for (const st of this.stations) {
      if (st.light) st.light.intensity = 1.45 + Math.sin(this.clock * 7.3 + st.x) * 0.25 + Math.sin(this.clock * 13.1) * 0.12;
    }
    if (this._deskCrystal) this._deskCrystal.rotation.y += dt * 0.8;
    if (this._deskLight) this._deskLight.intensity = 1.1 + Math.sin(this.clock * 3.1) * 0.2;
    this.daily.update(dt, this.game.player);
  }

  applyLocale() {
    if (this.ui) this.ui.refresh();
  }
}
