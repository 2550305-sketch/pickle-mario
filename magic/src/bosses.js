// M6 · 동굴 던전 & 3단계 보스 체계 — AETHERIA
//
// Three tiers of guardians stand between the keeper and the source of the evil
// magic that burned the kingdom:
//
//   ① regional dungeon wardens — the frost warden in the crystal cavern's heart
//      (cave.js), the ash warden in the ash shrine ruin on the plateau and the
//      sandstone warden in the ruin court of the dunes. Each keeps a ward (frost
//      and ash: crystal/rune pillars; sand: sandstone armour broken by the bow),
//      attacks with telegraphed ground plates, bolt volleys and charges, and
//      falls into a groggy stagger when its ward is broken.
//   ② story wardens — the apostle Vael who sacks the forest road in chapter 2
//      and the ash sorcerer Kargon who holds the highland gate in chapter 3.
//      Killing them advances the main quest and unlocks a new spell:
//      화염 폭풍 (1) and 화염 창 (2).
//   ③ the final source — Arkheon in the abyss at the bottom of the gorge: two
//      phases, a letterboxed phase turn, clones and a barrier in the second
//      phase, with the companion commands, the beast-shard legendary weapon and
//      the research tree all counted into the fight, and a long ending.
//
// Everything here rides the game's own systems: game.cinematic for every
// letterbox, game.hurtPlayer for every blow, game.bandits' scaling factors for
// every spell, companions.js for the party's damage, bow.js for arrows,
// quests.js for the chapters, map.js for the parchment marks and
// localStorage('aetheria.bosses') for every defeat, title and spell learned.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { CAVE } from './cave.js';
import { t } from './i18n.js';
import { sfx } from './sfx.js';
import { saveBag } from './harvest.js';
import { applyPbr } from './pbrtex.js';

const STORE = 'aetheria.bosses';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ spells
export const SKILL_DEFS = {
  storm: {
    id: 'storm', slot: 1, key: '1', code: 'Digit1', nameKey: 'skill.storm', descKey: 'skill.storm.desc',
    cd: 6.0, dmg: 48, radius: 9.0,
  },
  lance: {
    id: 'lance', slot: 2, key: '2', code: 'Digit2', nameKey: 'skill.lance', descKey: 'skill.lance.desc',
    cd: 5.0, dmg: 95, length: 30, width: 2.8,
  },
};

// ------------------------------------------------------------------ bosses
// arena: the court the fight is held in (x, z, r) — cave:true means the crystal
// cavern's own rock is the floor and cave.js owns the darkness.
// gate / entry: the ruin door outside and where the keeper stands inside it.
// pillars: offsets from the arena centre; kind drives the model.
export const BOSS_DEFS = {
  frost: {
    id: 'frost', kind: 'regional', tier: 1, visual: 'frost', element: 'frost',
    nameKey: 'boss.frost.name', titleKey: 'boss.frost.title', kickerKey: 'boss.kicker.regional',
    weakKey: 'boss.weak.fire', weakFire: 1.5, wardKey: 'boss.status.wardFrost', wardish: true,
    arena: { x: -305.0, z: -381.1, r: 10.5, cave: true }, trigger: 9.0,
    hp: 340, phases: [{ hp: 340 }],
    patterns: ['plates', 'bolts', 'plates', 'charge'],
    plateElement: 'frost', plateKey: 'boss.plate.frost',
    pillars: [{ dx: -5.2, dz: 2.2, kind: 'ice' }, { dx: 4.6, dz: -2.6, kind: 'ice' }],
    shotDist: 6.4, shotHeight: 2.4, hitR: 1.8,
    rewards: { coins: 140, shards: 8, mats: { crystal: 5, frost: 5, mana: 3 }, title: 'boss.title.frost', trust: 8 },
  },
  ash: {
    id: 'ash', kind: 'regional', tier: 1, visual: 'ash', element: 'ash',
    nameKey: 'boss.ash.name', titleKey: 'boss.ash.title', kickerKey: 'boss.kicker.regional',
    weakKey: 'boss.weak.groggy', weakFire: 1.0, wardKey: 'boss.status.wardAsh', wardish: true,
    arena: { x: -856, z: -250, r: 18.0 }, gate: { x: -838.5, z: -235.5 }, entry: { x: -848, z: -243 }, trigger: 13.0,
    hp: 380, phases: [{ hp: 380 }],
    patterns: ['ring', 'plates', 'bolts', 'plates', 'charge'],
    plateElement: 'fire', plateKey: 'boss.plate.ash',
    pillars: [{ dx: -9.0, dz: 1.5, kind: 'rune' }, { dx: 8.4, dz: 3.3, kind: 'rune' }, { dx: 0.6, dz: -9.4, kind: 'rune' }],
    shotDist: 15, shotHeight: 5.0, hitR: 2.1,
    rewards: { coins: 180, shards: 10, mats: { iron: 6, sun: 4, mana: 4 }, title: 'boss.title.ash', trust: 8 },
  },
  sand: {
    id: 'sand', kind: 'regional', tier: 1, visual: 'sand', element: 'sand',
    nameKey: 'boss.sand.name', titleKey: 'boss.sand.title', kickerKey: 'boss.kicker.regional',
    weakKey: 'boss.weak.bow', weakFire: 0.85, weakArrow: 1.0, wardKey: 'boss.status.armor', armor: true,
    arena: { x: 648, z: -18, r: 18.0 }, gate: { x: 648, z: 2.0 }, entry: { x: 648, z: -9 }, trigger: 13.0,
    hp: 360, phases: [{ hp: 360 }],
    patterns: ['plates', 'bolts', 'charge', 'ring', 'plates'],
    plateElement: 'fire', plateKey: 'boss.plate.sand',
    pillars: [{ dx: -8.2, dz: 2.4, kind: 'sun' }, { dx: 8.2, dz: 2.4, kind: 'sun' }],
    shotDist: 15, shotHeight: 5.0, hitR: 2.0,
    rewards: { coins: 170, shards: 10, mats: { sun: 6, crystal: 4, mana: 3 }, title: 'boss.title.sand', trust: 8 },
  },
  mid2: {
    id: 'mid2', kind: 'mid', tier: 2, visual: 'mid', element: 'dark',
    nameKey: 'boss.mid2.name', titleKey: 'boss.mid2.title', kickerKey: 'boss.kicker.mid',
    weakKey: 'boss.weak.fire', weakFire: 1.25, chapterSeal: 2,
    arena: { x: -200, z: -102, r: 16.0 }, trigger: 24.0,
    hp: 300, phases: [{ hp: 300 }],
    patterns: ['bolts', 'plates', 'charge', 'bolts'],
    plateElement: 'dark', plateKey: 'boss.plate.dark',
    shotDist: 11, shotHeight: 3.6, hitR: 1.7,
    rewards: { coins: 160, shards: 6, mats: { mana: 4, crystal: 3 }, title: 'boss.title.mid2', skill: 'storm', trust: 10, quest: { chapter: 2, id: 'warlord' } },
  },
  mid3: {
    id: 'mid3', kind: 'mid', tier: 2, visual: 'ash', element: 'dark',
    nameKey: 'boss.mid3.name', titleKey: 'boss.mid3.title', kickerKey: 'boss.kicker.mid',
    weakKey: 'boss.weak.fire', weakFire: 1.2, chapterSeal: 3,
    arena: { x: -806, z: -142, r: 16.0 }, trigger: 22.0,
    hp: 340, phases: [{ hp: 340 }],
    patterns: ['ring', 'bolts', 'meteors', 'plates'],
    plateElement: 'fire', plateKey: 'boss.plate.ash',
    shotDist: 11, shotHeight: 3.8, hitR: 1.8,
    rewards: { coins: 200, shards: 8, mats: { mana: 5, sun: 4 }, title: 'boss.title.mid3', skill: 'lance', trust: 10, quest: { chapter: 3, id: 'warlord' } },
  },
  final: {
    id: 'final', kind: 'final', tier: 3, visual: 'final', element: 'dark',
    nameKey: 'boss.final.name', titleKey: 'boss.final.title', kickerKey: 'boss.kicker.final',
    weakKey: 'boss.weak.fire', weakFire: 1.25, chapterSeal: 4,
    arena: { x: 990, z: -165, r: 22.0 }, gate: { x: 926, z: -110 }, entry: { x: 990, z: -150 }, trigger: 15.0,
    hp: 460, phases: [{ hp: 460 }, { hp: 520 }],
    patterns: ['meteors', 'plates', 'bolts', 'ring', 'charge', 'plates'],
    plateElement: 'dark', plateKey: 'boss.plate.dark',
    pillars: [],
    shotDist: 18, shotHeight: 6.5, hitR: 2.8,
    rewards: { coins: 420, shards: 20, mats: { mana: 10, crystal: 8, sun: 6, frost: 6, iron: 8 }, title: 'boss.title.final', trust: 18, quest: { chapter: 4, id: 'final' } },
  },
};
export const BOSS_ORDER = ['frost', 'ash', 'sand', 'mid2', 'mid3', 'final'];

const VISUAL = {
  frost: { accent: 0x9fe8ff, emissive: 0x2e9fd8, dark: 0x1c2c3a, light: 0x74d8ff, ring: 0x7fdcff },
  ash: { accent: 0xffb066, emissive: 0xff5a14, dark: 0x2b2320, light: 0xff8a3c, ring: 0xff7a2c },
  sand: { accent: 0xffdf9a, emissive: 0xd8952e, dark: 0x4a3a26, light: 0xffc070, ring: 0xffcf80 },
  mid: { accent: 0xa9ff9b, emissive: 0x3fbf62, dark: 0x1d1a26, light: 0x8dff9a, ring: 0x66e07a },
  final: { accent: 0xffb878, emissive: 0xff4a1e, dark: 0x17131c, light: 0xff7a3c, ring: 0xff6a2a },
};

// ------------------------------------------------------------------ helpers
function segDist(a, b, px, py, pz) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len2 = dx * dx + dy * dy + dz * dz || 1e-6;
  let t = ((px - a.x) * dx + (py - a.y) * dy + (pz - a.z) * dz) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = a.x + dx * t, cy = a.y + dy * t, cz = a.z + dz * t;
  return Math.hypot(px - cx, py - cy, pz - cz);
}

function rgbOf(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

function glowCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.65, 'rgba(255,255,255,0.14)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}

let _glowTex = null;
function glowTex() { if (!_glowTex) _glowTex = glowCanvas(128); return _glowTex; }

function runeBandTexture(hex) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const col = '#' + (hex >>> 0).toString(16).padStart(6, '0');
  g.clearRect(0, 0, 256, 64);
  g.strokeStyle = col;
  g.fillStyle = col;
  g.globalAlpha = 0.75;
  g.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const x = i * 32 + 6;
    g.beginPath();
    if (i % 3 === 0) { g.moveTo(x, 12); g.lineTo(x + 16, 32); g.lineTo(x, 52); }
    else if (i % 3 === 1) { g.moveTo(x, 16); g.lineTo(x + 18, 16); g.moveTo(x + 9, 16); g.lineTo(x + 9, 48); g.moveTo(x, 48); g.lineTo(x + 18, 48); }
    else { g.arc(x + 9, 32, 10, 0, Math.PI * 2); g.moveTo(x + 9, 18); g.lineTo(x + 9, 46); }
    g.stroke();
  }
  g.globalAlpha = 0.28;
  g.fillRect(0, 0, 256, 4); g.fillRect(0, 60, 256, 4);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.wrapS = THREE.RepeatWrapping;
  tx.wrapT = THREE.ClampToEdgeWrapping;
  tx.repeat.set(3, 1);
  return tx;
}

// ============================================================================
// Models — every guardian is built from a few dozen primitives, one silhouette
// per kind, with a shared emissive core that flashes when struck.
// ============================================================================
function stdMat(color, opt = {}) {
  // M7: every guardian plate carries a procedural PBR surface — basalt/stony
  // armour with relief and roughness, or crystalline shards with facet veins
  const m = new THREE.MeshStandardMaterial({
    color, roughness: opt.roughness !== undefined ? opt.roughness : 0.72,
    metalness: opt.metalness !== undefined ? opt.metalness : 0.1,
    emissive: opt.emissive !== undefined ? opt.emissive : 0x000000,
    emissiveIntensity: opt.ei !== undefined ? opt.ei : 0,
    flatShading: !!opt.flat,
  });
  if (opt.pbr) {
    if (opt.pbr === 'crystal') applyPbr(m, 'crystal', { normal: 1.35, map: false, rough: 0 });
    else applyPbr(m, opt.pbr, { normal: opt.pbrScale !== undefined ? opt.pbrScale : 1.15 });
  }
  m.userData.baseEI = m.emissiveIntensity;
  return m;
}

function buildModel(def) {
  const vis = VISUAL[def.visual] || VISUAL.frost;
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const mats = [];
  const M = (c, o) => { const m = stdMat(c, o); mats.push(m); return m; };
  const accent = M(vis.accent, { emissive: vis.emissive, ei: 1.5, metalness: 0.35, roughness: 0.4, pbr: 'crystal' });
  const dark = M(vis.dark, { metalness: 0.28, roughness: 0.62, flat: false, pbr: 'stone', pbrScale: 1.25 });
  const coreMat = M(0xfff2d8, { emissive: vis.accent, ei: 2.8, roughness: 0.25, pbr: 'crystal' });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };

  let scale = 1.0;
  let coreY = 2.7;
  if (def.visual === 'frost') {
    scale = 1.08;
    add(new THREE.CylinderGeometry(0.95, 0.52, 2.0, 8), dark, 0, 2.45, 0);
    add(new THREE.IcosahedronGeometry(0.74, 0), accent, 0, 2.95, 0.08).scale.set(1.12, 1.45, 0.82);
    add(new THREE.ConeGeometry(1.05, 2.4, 8, 1, true), dark, 0, 1.15, 0, Math.PI, 0, 0);
    add(new THREE.ConeGeometry(0.5, 0.92, 6), dark, 0, 3.95, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      add(new THREE.ConeGeometry(0.15, 0.8 + (i % 2) * 0.42, 5), accent, Math.cos(a) * 0.42, 4.42 + (i % 2) * 0.12, Math.sin(a) * 0.42, 0, 0, Math.cos(a) * 0.22);
    }
    add(new THREE.IcosahedronGeometry(0.42, 0), accent, -1.26, 3.1, 0);
    add(new THREE.IcosahedronGeometry(0.42, 0), accent, 1.26, 3.1, 0);
    add(new THREE.ConeGeometry(0.22, 3.8, 6), accent, 1.72, 2.8, 0.3, 0, 0, -0.28);
    add(new THREE.ConeGeometry(0.34, 0.9, 6), dark, 1.92, 4.65, 0.3, 0, 0, -0.28);
    add(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 5), dark, 1.62, 2.55, 0.3, 0, 0, -0.28);
    for (let i = 0; i < 6; i++) {
      const m = add(new THREE.OctahedronGeometry(0.2 + (i % 3) * 0.07, 0), accent, 0, 2.6, 0);
      m.userData.orbit = { a: (i / 6) * TAU, r: 2.2 + (i % 2) * 0.5, y: 2.2 + (i % 3) * 0.55, s: 0.5 + (i % 2) * 0.3 };
    }
    // M7 detail: layered ice mail, spiked pauldrons and an icicle skirt
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      add(new THREE.BoxGeometry(0.5, 0.3, 0.14), dark, Math.cos(a) * 0.66, 1.85 + (i % 2) * 0.36, Math.sin(a) * 0.66, 0, -a + Math.PI / 2, 0);
    }
    for (const sx of [-1, 1]) {
      add(new THREE.ConeGeometry(0.24, 1.4, 5), dark, sx * 1.22, 3.62, 0.05, 0, 0, sx * 0.55);
      add(new THREE.OctahedronGeometry(0.28, 0), accent, sx * 1.05, 3.32, 0.28);
      add(new THREE.ConeGeometry(0.13, 0.95, 4), accent, sx * 0.86, 4.55, 0.0, 0, 0, sx * 0.4);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      add(new THREE.ConeGeometry(0.1, 0.6 + (i % 3) * 0.34, 4), accent, Math.cos(a) * 0.84, 1.92, Math.sin(a) * 0.84, Math.PI, 0, 0);
    }
    scale = 1.14;
    add(new THREE.DodecahedronGeometry(1.0, 0), dark, 0, 2.62, 0).scale.set(1.05, 1.3, 0.9);
    add(new THREE.ConeGeometry(1.15, 2.3, 7, 1, true), dark, 0, 1.1, 0, Math.PI, 0, 0);
    add(new THREE.CylinderGeometry(0.42, 0.52, 0.6, 7), dark, 0, 4.0, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      add(new THREE.ConeGeometry(0.16, 0.95, 5), dark, Math.cos(a) * 0.42, 4.5, Math.sin(a) * 0.42, Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3);
    }
    add(new THREE.BoxGeometry(0.35, 1.5, 0.35), accent, -1.3, 3.1, 0, 0, 0, 0.25);
    add(new THREE.BoxGeometry(0.35, 1.5, 0.35), accent, 1.3, 3.1, 0, 0, 0, -0.25);
    // the great hammer
    add(new THREE.CylinderGeometry(0.11, 0.13, 3.7, 6), dark, 1.72, 2.5, 0.35, 0, 0, -0.3);
    add(new THREE.BoxGeometry(1.15, 0.68, 0.7), dark, 2.3, 4.22, 0.35, 0, 0, -0.3);
    add(new THREE.BoxGeometry(1.19, 0.2, 0.74), accent, 2.3, 4.22, 0.35, 0, 0, -0.3);
    for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.14, 0.5, 4), accent, 2.3 + (i - 1.5) * 0.28, 4.68, 0.35, 0.2);
    // ember plates on its chest
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.62, 0.16, 0.3), accent, 0, 3.25 - i * 0.4, 0.82);
    for (let i = 0; i < 5; i++) {
      const m = add(new THREE.TetrahedronGeometry(0.2, 0), accent, 0, 2.6, 0);
      m.userData.orbit = { a: (i / 5) * TAU, r: 2.3, y: 1.8 + i * 0.42, s: 1.2 };
    }
    // M7 detail: riveted girdle bands, furnace vents and a jagged shoulder guard
    for (let i = 0; i < 4; i++) {
      const y = 2.05 + i * 0.42;
      const r = 0.86 - Math.abs(i - 1.5) * 0.07;
      const band = add(new THREE.TorusGeometry(r, 0.08, 6, 22), dark, 0, y, 0, Math.PI / 2 + (i - 1.5) * 0.14);
      band.scale.set(1, 0.82, 1);
    }
    for (const sx of [-1, 1]) {
      add(new THREE.DodecahedronGeometry(0.36, 0), dark, sx * 1.12, 3.5, 0).scale.set(1.2, 0.75, 1);
      add(new THREE.ConeGeometry(0.16, 0.9, 5), dark, sx * 1.34, 3.92, 0, 0, 0, sx * 0.85);
      for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(0.08, 0.5, 4), accent, sx * (1.3 + i * 0.1), 3.45 - i * 0.28, 0.3 - i * 0.3, 0, 0, sx * 0.9);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.2;
      add(new THREE.BoxGeometry(0.26, 0.12, 0.1), accent, Math.cos(a) * 0.78, 2.55, Math.sin(a) * 0.78, 0, -a + Math.PI / 2, 0);
    }
  } else if (def.visual === 'sand') {
    scale = 1.1;
    add(new THREE.BoxGeometry(1.55, 1.7, 1.0), dark, 0, 2.55, 0);
    add(new THREE.BoxGeometry(1.62, 0.28, 1.06), accent, 0, 3.35, 0);
    add(new THREE.BoxGeometry(1.3, 0.26, 0.98), accent, 0, 2.42, 0);
    add(new THREE.ConeGeometry(1.2, 2.2, 4, 1, true), dark, 0, 1.05, 0, Math.PI, Math.PI / 4, 0);
    add(new THREE.BoxGeometry(0.62, 0.72, 0.62), dark, 0, 3.92, 0);
    // the sun disc behind the head
    add(new THREE.TorusGeometry(1.35, 0.11, 8, 36), accent, 0, 3.75, -0.85);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      add(new THREE.ConeGeometry(0.12, 0.62, 4), accent, Math.cos(a) * 1.62, 3.75 + Math.sin(a) * 1.62, -0.85, 0, 0, a - Math.PI / 2);
    }
    add(new THREE.BoxGeometry(0.52, 0.52, 0.86), dark, -1.3, 3.1, 0.05);
    add(new THREE.BoxGeometry(0.52, 0.52, 0.86), dark, 1.3, 3.1, 0.05);
    // twin curved blades
    add(new THREE.BoxGeometry(0.16, 2.9, 0.42), accent, -1.72, 2.5, 0.2, 0, 0, 0.22);
    add(new THREE.BoxGeometry(0.16, 2.9, 0.42), accent, 1.72, 2.5, 0.2, 0, 0, -0.22);
    add(new THREE.ConeGeometry(0.2, 1.1, 4), accent, -2.02, 4.16, 0.2, 0, 0, 0.22);
    add(new THREE.ConeGeometry(0.2, 1.1, 4), accent, 2.02, 4.16, 0.2, 0, 0, -0.22);
    for (let i = 0; i < 5; i++) {
      const m = add(new THREE.TetrahedronGeometry(0.2, 0), accent, 0, 2.5, 0);
      m.userData.orbit = { a: (i / 5) * TAU, r: 2.5, y: 1.6 + i * 0.4, s: 0.4 };
    }
    // M7 detail: carved sandstone plate courses, a corbel collar and a scarab crest
    for (let i = 0; i < 5; i++) {
      add(new THREE.BoxGeometry(1.42 - i * 0.06, 0.14, 0.2), dark, 0, 1.95 + i * 0.36, 0.52 - i * 0.01);
      add(new THREE.BoxGeometry(1.42 - i * 0.06, 0.14, 0.2), dark, 0, 1.95 + i * 0.36, -0.52 + i * 0.01);
    }
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.24, 0.9, 0.94), dark, sx * 0.86, 2.62, 0);
      add(new THREE.ConeGeometry(0.2, 0.7, 4), accent, sx * 0.96, 3.28, 0.2, 0, 0, sx * -0.35);
      add(new THREE.ConeGeometry(0.2, 0.7, 4), accent, sx * 0.96, 3.28, -0.2, 0, 0, sx * -0.35);
    }
    for (let i = 0; i < 4; i++) {
      add(new THREE.ConeGeometry(0.13, 0.5, 4), dark, 0, 3.55 + i * 0.14, 0.42, 0.7 + i * 0.12);
    }
  } else if (def.visual === 'mid') {
    scale = 1.05;
    add(new THREE.ConeGeometry(1.15, 3.1, 9, 1, true), dark, 0, 1.55, 0);
    add(new THREE.ConeGeometry(0.72, 0.95, 8), dark, 0, 3.6, 0.02);
    add(new THREE.SphereGeometry(0.34, 10, 8), M(0x0a0a10, { roughness: 0.5 }), 0, 3.42, 0.28);
    add(new THREE.SphereGeometry(0.075, 6, 5), accent, -0.13, 3.47, 0.58);
    add(new THREE.SphereGeometry(0.075, 6, 5), accent, 0.13, 3.47, 0.58);
    add(new THREE.TorusGeometry(1.55, 0.08, 6, 30), accent, 0, 3.55, -0.5);
    add(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6), dark, 1.25, 2.35, 0.35, 0, 0, -0.2);
    add(new THREE.SphereGeometry(0.34, 10, 8), coreMat, 1.58, 4.02, 0.35);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      add(new THREE.ConeGeometry(0.1, 0.5, 4), accent, Math.cos(a) * 0.5, 3.3 + Math.sin(a) * 0.3, 0.1 + Math.sin(a) * 0.2);
    }
    for (let i = 0; i < 4; i++) {
      const m = add(new THREE.OctahedronGeometry(0.16, 0), accent, 0, 2.6, 0);
      m.userData.orbit = { a: (i / 4) * TAU, r: 1.9, y: 1.9 + i * 0.5, s: 0.8 };
    }
    // M7 detail: layered robe folds, a rune collar and hollow sleeve cuffs
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.5;
      add(new THREE.ConeGeometry(0.2, 1.5 + (i % 2) * 0.5, 4), dark, Math.cos(a) * 0.72, 1.5, Math.sin(a) * 0.72, Math.PI + Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16).scale.set(1, 1, 0.5);
    }
    add(new THREE.TorusGeometry(0.52, 0.07, 6, 20), accent, 0, 3.32, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.42, 0.06, 6, 18), dark, 0, 2.82, 0, Math.PI / 2);
    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(0.2, 0.07, 6, 12), accent, sx * 0.86, 2.62, 0.12, Math.PI / 2, 0, sx * 0.2);
    }
  } else {
    // final: the source — a towering horned shape with a burning heart
    scale = 1.62;
    coreY = 2.55;
    add(new THREE.ConeGeometry(1.7, 4.4, 10, 1, true), dark, 0, 1.75, 0);
    add(new THREE.DodecahedronGeometry(1.15, 0), dark, 0, 3.0, 0).scale.set(1.15, 1.25, 0.92);
    add(new THREE.CylinderGeometry(0.46, 0.6, 0.84, 8), dark, 0, 4.35, 0);
    // the crown of horns
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const h = i === 0 ? 1.5 : 0.9 + (i % 2) * 0.45;
      add(new THREE.ConeGeometry(0.16, h, 5), i % 2 ? accent : dark, Math.cos(a) * 0.56, 4.85 + h * 0.32, Math.sin(a) * 0.56, Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
    }
    add(new THREE.TorusGeometry(2.0, 0.1, 8, 40), accent, 0, 3.5, -0.8);
    // shoulders
    add(new THREE.DodecahedronGeometry(0.62, 0), dark, -1.6, 3.55, 0);
    add(new THREE.DodecahedronGeometry(0.62, 0), dark, 1.6, 3.55, 0);
    add(new THREE.ConeGeometry(0.18, 1.3, 5), accent, -1.95, 4.2, 0, 0, 0, 0.55);
    add(new THREE.ConeGeometry(0.18, 1.3, 5), accent, 1.95, 4.2, 0, 0, 0, -0.55);
    // claws of dark flame at either hand
    for (const sx of [-1, 1]) {
      add(new THREE.ConeGeometry(0.16, 2.7, 5), dark, 2.05 * sx, 2.3, 0.3, 0, 0, -0.25 * sx);
      add(new THREE.ConeGeometry(0.22, 0.95, 5), accent, 2.42 * sx, 3.66, 0.3, 0, 0, -0.25 * sx);
    }
    // wings: folded at first, spread for the second phase
    const wings = new THREE.Group();
    for (const sx of [-1, 1]) {
      const wing = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.6 - i * 0.45, 3), i % 2 ? accent : dark);
        blade.scale.z = 0.16;
        blade.position.set(sx * (0.6 + i * 0.52), 0.1 + i * 0.14, -0.1 - i * 0.08);
        blade.rotation.z = sx * (-0.95 - i * 0.17);
        blade.castShadow = true;
        wing.add(blade);
      }
      wing.position.set(sx * 1.3, 3.65, -0.6);
      wing.userData.sx = sx;
      wings.add(wing);
    }
    body.add(wings);
    body.userData.wings = wings;
    for (let i = 0; i < 6; i++) {
      const m = add(new THREE.TetrahedronGeometry(0.22, 0), accent, 0, 2.7, 0);
      m.userData.orbit = { a: (i / 6) * TAU, r: 2.8 + (i % 2) * 0.5, y: 1.6 + i * 0.42, s: 0.9 };
    }
    // M7 detail: rib-plate cuirass, a second horn tier and wing-joint talons
    for (let i = 0; i < 5; i++) {
      const a = (i / 5 - 0.5) * Math.PI * 1.1;
      add(new THREE.BoxGeometry(0.22, 0.95, 0.26), dark, Math.sin(a) * 0.92, 2.98, Math.cos(a) * 0.86 + 0.08, 0, a, 0).scale.set(1, 1.1, 1);
    }
    add(new THREE.TorusGeometry(1.24, 0.1, 8, 30), dark, 0, 2.42, 0, Math.PI / 2);
    for (const sx of [-1, 1]) {
      add(new THREE.ConeGeometry(0.2, 1.1, 5), dark, sx * 2.15, 3.72, -0.1, 0, 0, sx * 1.05);
      add(new THREE.ConeGeometry(0.14, 0.8, 5), accent, sx * 1.82, 5.2, 0.1, 0, 0, sx * -0.5);
      add(new THREE.OctahedronGeometry(0.24, 0), accent, sx * 1.62, 3.42, 0.5);
    }
  }

  // chest core, the bright point every guardian shares
  const core = add(new THREE.OctahedronGeometry(0.42, 1), coreMat, 0, coreY, 0.86);
  core.scale.set(1, 1.2, 0.8);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex(), color: vis.accent, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.set(4.6, 4.6, 1);
  halo.position.set(0, coreY, 0.6);
  body.add(halo);
  const light = new THREE.PointLight(vis.light, 0, 26, 2);
  light.position.set(0, coreY + 0.4, 0.5);
  body.add(light);
  group.scale.setScalar(scale);
  body.position.y = 1.15;
  return { group, body, core, halo, light, mats, accent, coreMat, dark, wings: body.userData.wings || null, scale, coreY };
}

function buildCloneModel(vis) {
  const g = new THREE.Group();
  const dark = stdMat(vis.dark, { roughness: 0.62, metalness: 0.2, pbr: 'stone' });
  const accent = stdMat(vis.accent, { emissive: vis.emissive, ei: 2.0, roughness: 0.4, pbr: 'crystal' });
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.66, 2.0, 7, 1, true), dark);
  robe.position.y = 1.0; robe.castShadow = true;
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.62, 7), dark);
  hood.position.y = 2.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), stdMat(0x0a0a10));
  head.position.y = 1.98; head.position.z = 0.1;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), accent); eyeL.position.set(-0.08, 2.0, 0.27);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), accent); eyeR.position.set(0.08, 2.0, 0.27);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accent); core.position.y = 1.45; core.position.z = 0.38;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: vis.accent, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(2.0, 2.0, 1); halo.position.y = 1.5;
  g.add(robe, hood, head, eyeL, eyeR, core, halo);
  return { group: g, core, halo, accent };
}

function buildPillarModel(kind, vis) {
  const g = new THREE.Group();
  const mats = [];
  const M = (c, o) => { const m = stdMat(c, o); mats.push(m); return m; };
  if (kind === 'ice') {
    const rock = M(0x2b3c4a, { flat: true, roughness: 0.8 });
    const cr = M(0x9fe8ff, { emissive: 0x2e9fd8, ei: 1.7, roughness: 0.32, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.95, 0.7, 7), rock); base.position.y = 0.35; g.add(base);
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 1.5, 6), rock); mid.position.y = 1.35; g.add(mid);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), cr); gem.scale.set(1, 2.0, 1); gem.position.y = 3.0; gem.castShadow = true; g.add(gem);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.3, 5), cr);
      shard.position.set(Math.cos(a) * 0.62, 1.3, Math.sin(a) * 0.62);
      shard.rotation.z = Math.cos(a) * 0.4; shard.rotation.x = -Math.sin(a) * 0.4;
      g.add(shard);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x8fe2ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(3.4, 3.4, 1); halo.position.y = 3.0; g.add(halo);
    return { group: g, mats, halo };
  }
  if (kind === 'rune') {
    const rock = M(0x2a2422, { flat: true, roughness: 0.82, metalness: 0.2 });
    const rune = M(0xffa14a, { emissive: 0xff5a14, ei: 2.0, roughness: 0.4 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.6, 6), rock); base.position.y = 0.3; g.add(base);
    const obel = new THREE.Mesh(new THREE.BoxGeometry(0.82, 3.1, 0.82), rock); obel.position.y = 2.15; obel.rotation.y = 0.4; obel.castShadow = true; g.add(obel);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.9, 4), rock); tip.position.y = 4.15; tip.rotation.y = 0.4; g.add(tip);
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.9), rune);
      band.position.y = 1.25 + i * 0.85; band.rotation.y = 0.4; g.add(band);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a4a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(3.2, 3.2, 1); halo.position.y = 2.7; g.add(halo);
    return { group: g, mats, halo };
  }
  // sun crystal
  const rock = M(0x5a462e, { flat: true, roughness: 0.82 });
  const sun = M(0xffe0a0, { emissive: 0xd8952e, ei: 1.9, roughness: 0.3, metalness: 0.35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.65, 7), rock); base.position.y = 0.32; g.add(base);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 0), sun); gem.scale.set(1, 2.1, 1); gem.position.y = 2.75; gem.castShadow = true; g.add(gem);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 6, 24), sun); ring.position.y = 2.8; ring.rotation.x = 0.4; g.add(ring);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd27a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(3.4, 3.4, 1); halo.position.y = 2.8; g.add(halo);
  return { group: g, mats, halo };
}

function buildGate(def) {
  // the ruin doorway: two broken posts, a lintel and a ring of black fire
  const vis = VISUAL[def.visual] || VISUAL.frost;
  const g = new THREE.Group();
  const stone = stdMat(def.visual === 'sand' ? 0x8a6a42 : def.visual === 'frost' ? 0x33414c : 0x3a3230, { flat: false, roughness: 0.9, pbr: 'stone' });
  const stoneDark = stdMat(def.visual === 'sand' ? 0x6d5334 : def.visual === 'frost' ? 0x252f39 : 0x272220, { flat: false, roughness: 0.92, pbr: 'stone' });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.0, 1.2), stone);
    post.position.set(sx * 2.2, 2.5, 0); post.rotation.y = sx * 0.05; post.castShadow = true; g.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.9, 4), stoneDark);
    cap.position.set(sx * 2.2, 5.4, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 1.26), stdMat(vis.accent, { emissive: vis.emissive, ei: 1.4 }));
    crack.position.set(sx * 2.2, 2.4, 0); g.add(crack);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.9, 1.3), stoneDark);
  lintel.position.set(0, 5.05, 0); lintel.castShadow = true; g.add(lintel);
  const ringMat = new THREE.MeshBasicMaterial({ color: vis.ring, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.13, 8, 32), ringMat);
  ring.position.set(0, 2.35, 0); g.add(ring);
  const veilMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: vis.accent, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const veil = new THREE.Mesh(new THREE.CircleGeometry(1.62, 28), veilMat);
  veil.position.set(0, 2.35, 0); g.add(veil);
  return { group: g, ring, veil, ringMat, veilMat, vis };
}

// ============================================================================
// The entity
// ============================================================================
class BossEntity {
  constructor(sys, def) {
    this.sys = sys;
    this.def = def;
    this.id = def.id;
    this.pos = new THREE.Vector3(def.arena.x, 0, def.arena.z);
    this.home = { x: def.arena.x, z: def.arena.z };
    this.yaw = 0;
    this.state = 'dormant';
    this.phase = 0;
    this.phases = def.phases || [{ hp: def.hp }];
    this.hpMax = this.phases[0].hp;
    this.hp = this.hpMax;
    this.dead = false;
    this.defeated = false;
    this.finished = false;
    this.ward = 0;
    this.armor = !!def.armor;
    this.barrier = false;
    this.barrierT = 0;
    this.stagger = 0;
    this.flash = 0;
    this.stateT = 0;
    this.attackT = 2.0;
    this.patternIdx = 0;
    this.timers = [];
    this.burnUntil = 0; this.burnDps = 0; this.burnAcc = 0;
    this.charge = null;
    this.lastHitBy = null;
    this.groggied = false;

    this.arenaY = sys.arenaY(def, def.arena.x, def.arena.z);
    const m = buildModel(def);
    this.model = m;
    this.model.group.visible = false;
    sys.scene.add(this.model.group);
    this.root = this.model.group;
    this.root.position.set(def.arena.x, this.arenaY + 1.0, def.arena.z);

    // static arena props (pillars, barrier, gate) live in one group
    this.props = new THREE.Group();
    sys.scene.add(this.props);
    this.pillars = [];
    for (const p of (def.pillars || [])) {
      const x = def.arena.x + p.dx, z = def.arena.z + p.dz;
      const y = sys.arenaY(def, x, z);
      const pm = buildPillarModel(p.kind, VISUAL[def.visual] || VISUAL.frost);
      pm.group.position.set(x, y, z);
      pm.group.visible = false;
      this.props.add(pm.group);
      this.pillars.push({ x, z, y, kind: p.kind, alive: true, hp: 1, r: 1.15, group: pm.group, mats: pm.mats, halo: pm.halo, shake: 0 });
    }
    this.ward = (def.wardish || def.armor) ? this.pillars.length : 0;

    // the barrier that seals the court while the fight runs
    this.barrierGroup = new THREE.Group();
    const r = def.arena.r;
    const bandMat = new THREE.MeshBasicMaterial({
      map: runeBandTexture((VISUAL[def.visual] || VISUAL.frost).ring), color: 0xffffff,
      transparent: true, opacity: 0.2, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.bandMat = bandMat;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 7.2, 64, 1, true), bandMat);
    band.position.y = 3.0;
    this.barrierGroup.add(band);
    const ringMat = new THREE.MeshBasicMaterial({ color: (VISUAL[def.visual] || VISUAL.frost).ring, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.5, r + 0.25, 72), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
    this.barrierGroup.add(ring);
    this.barrierRingMat = ringMat;
    this.barrierGroup.position.set(def.arena.x, this.arenaY, def.arena.z);
    this.barrierGroup.visible = false;
    this.props.add(this.barrierGroup);

    // the ruin door outside (surface dungeons only)
    this.gate = null;
    if (def.gate) {
      const gm = buildGate(def);
      const gy = sys.field.sample(def.gate.x, def.gate.z);
      gm.group.position.set(def.gate.x, gy, def.gate.z);
      gm.group.rotation.y = Math.atan2(def.arena.x - def.gate.x, def.arena.z - def.gate.z);
      this.props.add(gm.group);
      this.gate = gm;
    }
    // the way-out ring inside
    this.exitRing = null;
    if (def.entry) {
      const ey = sys.arenaY(def, def.entry.x, def.entry.z);
      const mat = new THREE.MeshBasicMaterial({ color: 0xd8c090, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.0, 36), mat);
      ring.rotation.x = -Math.PI / 2; ring.position.set(def.entry.x, ey + 0.14, def.entry.z);
      ring.visible = false;
      this.props.add(ring);
      this.exitRing = ring;
    }
  }

  get alive() { return !this.dead; }

  later(delay, fn) { this.timers.push({ t: delay, fn }); }

  setVisualPhase(two) {
    const m = this.model;
    if (!m.wings) return;
    m.wings.visible = true;
    for (const w of m.wings.children) {
      w.scale.setScalar(two ? 1.25 : 0.62);
      w.rotation.z = (two ? 0.25 : 0.85) * w.userData.sx;
    }
    if (two) {
      this.model.light.color.set(0xff6ad8);
      this.model.halo.material.color.set(0xff9ae8);
    }
  }

  onPillarHit(pl) {
    if (!pl.alive) return;
    pl.alive = false;
    pl.shake = 0.25;
    pl.group.visible = false;
    const sys = this.sys, g = sys.game;
    try { sfx.bossBreak(); } catch (e) { /* ignore */ }
    sys.burst(pl.x, pl.y + 2.4, pl.z, (VISUAL[this.def.visual] || VISUAL.frost).accent, 26, 1.2);
    if (g.camRig) g.camRig.addShake(0.24);
    this.ward = this.pillars.filter((p) => p.alive).length;
    if (this.def.id === 'sand') {
      if (this.ward === 0 && this.armor) { this.armor = false; if (this.state === 'fight') this.beginStagger(4.5); }
    } else if (this.ward === 0 && this.state === 'fight') {
      this.beginStagger(4.8);
    }
    // feedback that a pillar went down
    const pr = this.pillars.length;
    if (this.ward > 0 && g.ui) g.ui.hint(t('boss.pillar.down', { left: this.ward }), 2400);
  }

  breakArmor(how = 'arrow') {
    if (!this.armor) return;
    this.armor = false;
    for (const pl of this.pillars) { if (pl.alive) { pl.alive = false; pl.group.visible = false; this.sys.burst(pl.x, pl.y + 2.4, pl.z, 0xffd27a, 20, 1.2); } }
    this.ward = 0;
    try { sfx.bossBreak(); } catch (e) { /* ignore */ }
    if (this.state === 'fight') this.beginStagger(4.8);
  }

  beginStagger(sec = 4.6) {
    if (this.state !== 'fight' && this.state !== 'transition') return;
    if (this.state !== 'fight') return;
    this.state = 'stagger';
    this.stagger = sec;
    this.groggied = true;
    this.charge = null;
    this.flash = 0.3;
    try { sfx.bossBreak(); } catch (e) { /* ignore */ }
    const g = this.sys.game;
    if (g.camRig) g.camRig.addShake(0.34);
    if (g.ui) g.ui.hint(t('boss.groggy.hint'), 3000);
  }

  onDepleted() {
    if (this.def.kind === 'final' && this.phase === 0) {
      this.beginPhaseTransition();
      return;
    }
    this.die();
  }

  beginPhaseTransition() {
    if (this.state === 'transition') return;
    this.state = 'transition';
    this.stateT = 0;
    this.charge = null;
    this.barrier = false;
    this.barrierT = 0;
    this.sys.clearClones(this);
    this.sys.clearTelegraphsFor(this);
    this.sys.clearProjectiles();
    const sys = this.sys, g = sys.game, cin = g.cinematic;
    try { sfx.bossPhase(); } catch (e) { /* ignore */ }
    if (g.camRig) g.camRig.addShake(0.55);
    sys.burst(this.pos.x, this.pos.y + 3.0, this.pos.z, 0xff8a3c, 46, 1.7);
    const finish = () => {
      if (this.state !== 'transition') return;
      if (cin.active) cin.end();
      this.phase = 1;
      this.hpMax = this.phases[1].hp;
      this.hp = this.hpMax;
      this.state = 'fight';
      this.attackT = 1.4;
      this.patternIdx = 0;
      this.setVisualPhase(true);
      this.barrierT = 2.4;
      this.sys.mapRev++;
      if (g.ui) g.ui.hint(t('boss.final.phase2.hint'), 4200);
    };
    if (cin.active) cin.end();
    cin.beginPixel('boss_phase2', { duration: 3.8, visual: 'final', element: (g.prologue && g.prologue.element) || 'fire', hint: t('cine.skip') });
    cin.caption(t('boss.final.phase2.title'), t('boss.final.phase2.sub'));
    cin.cue(0.4, () => { if (this.state === 'transition') { try { sfx.bossRoar('final'); } catch (e) { /* ignore */ } if (g.camRig) g.camRig.addShake(0.4); } });
    cin.cue(1.3, () => { if (this.state === 'transition') sys.burst(this.pos.x, this.pos.y + 3.4, this.pos.z, 0xff6ad8, 38, 1.5); });
    cin.cue(3.2, finish);
    cin._finish = finish;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dying';
    this.stateT = 0;
    this.hp = 0;
    this.charge = null;
    this.barrier = false;
    this.sys.clearClones(this);
    this.sys.clearTelegraphsFor(this);
    this.sys.clearProjectiles();
    try { sfx.bossDeath(); } catch (e) { /* ignore */ }
    this.sys.playDefeatCutscene(this);
  }

  raiseBarrier() {
    if (this.state !== 'fight' || this.phase < 1) return;
    this.barrier = true;
    this.barrierT = 13.0;
    for (const ang of [0.6, 2.0, 3.4, 4.8].sort(() => Math.random() - 0.5).slice(0, 2)) this.sys.spawnClone(this, ang);
    try { sfx.bossCast('cast'); } catch (e) { /* ignore */ }
    const g = this.sys.game;
    if (g.ui) g.ui.hint(t('boss.final.barrier.hint'), 3600);
  }

  onCloneDown() {
    const left = this.sys.cloneList.filter((c) => c.owner === this && !c.dead).length;
    if (left === 0 && this.barrier) {
      this.barrier = false;
      if (this.state === 'fight') this.beginStagger(4.8);
    }
  }

  hitPillarAt(pos, radius) {
    let n = 0;
    for (const pl of this.pillars) {
      if (!pl.alive) continue;
      if (Math.hypot(pl.x - pos.x, pl.z - pos.z) <= radius + 0.9) { this.onPillarHit(pl); n++; }
    }
    return n;
  }

  // ---------------------------------------------------------------- damage
  takeDamage(dmg, dir, element = 'fire', opts = {}) {
    if (this.dead || this.state === 'dead' || this.state === 'dying' || this.state === 'dormant' || this.state === 'intro' || this.state === 'transition' || this.state === 'starting') return 0;
    const sys = this.sys, g = sys.game, def = this.def;
    let mul = 1;
    if (element === 'fire') mul *= (def.weakFire || 1);
    if (element === 'storm' || element === 'lance') mul *= (def.weakFire || 1);
    if (element === 'arrow') {
      mul *= (def.weakArrow || 1.0);
      if (def.id === 'sand' && this.armor) { this.breakArmor('arrow'); mul *= 1.2; }
    }
    if (this.state === 'stagger') mul *= 1.65;
    if (this.ward > 0) mul *= 0.42;
    else if (this.barrier) mul *= 0.12;
    if (def.id === 'final') mul *= sys.mobilizeMul();
    const applied = Math.max(1, dmg * mul);
    this.hp = Math.max(0, this.hp - applied);
    this.flash = 0.2;
    if (!opts.quiet) {
      g.hitstop = Math.max(g.hitstop || 0, Math.min(0.1, 0.035 + applied / 900));
      if (g.camRig) g.camRig.addShake(Math.min(0.34, 0.06 + applied / 420));
      if (g.spark) g.spark(this.pos.x + rand(-1.2, 1.2), this.pos.y + 2.4 + rand(-0.4, 0.6), this.pos.z + rand(-1.2, 1.2), 7, 1.25);
      try { sfx.hit(1.1); } catch (e) { /* ignore */ }
    }
    // research: smouldering burn after fire
    const res = sys.researchMod();
    if (res && res.burnDur > 0 && (element === 'fire' || element === 'storm' || element === 'lance')) {
      this.burnUntil = g.time + res.burnDur;
      this.burnDps = res.burnDps || 5;
    }
    if (g.bandits) { g.bandits.lastPlayerHitTarget = this; g.bandits.lastPlayerHitAt = g.time; }
    if (this.hp <= 0) this.onDepleted();
    return applied;
  }

  // companions.js strikes a body through this shape
  takeHit(dmg, dir) { return this.takeDamage(dmg, dir, 'ally', { quiet: dmg < 6 }); }

  // the keeper's own staff & galder
  setCharge(dx, dz) { this.charge = { phase: 'wind', t: 0.85, max: 0.85, dx, dz, hitDone: false, dur: 0.62, speed: 27 }; }

  // ---------------------------------------------------------------- per-frame
  update(dt, player, active) {
    const sys = this.sys, g = sys.game, def = this.def;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt);
    for (const pl of this.pillars) if (pl.shake > 0) pl.shake = Math.max(0, pl.shake - dt);
    // burn from the research tree
    if ((this.state === 'fight' || this.state === 'stagger') && this.burnUntil > g.time) {
      this.burnAcc = (this.burnAcc || 0) + (this.burnDps || 5) * dt;
      if (this.burnAcc >= 0.5) {
        const d = this.burnAcc; this.burnAcc = 0;
        if (g.spark) g.spark(this.pos.x + rand(-0.8, 0.8), this.pos.y + 2.4, this.pos.z + rand(-0.8, 0.8), 3, 1.0);
        this.takeDamage(d, null, 'fire', { quiet: true });
      }
    }
    // scheduled pattern callbacks
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      if (!active) continue;
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.warn('boss timer', e); } }
    }

    if (this.state === 'dormant' || this.state === 'dead' || this.state === 'dying' || this.state === 'intro' || this.state === 'transition' || this.state === 'starting') {
      // hover in place while the scene plays out
      if (this.model.group.visible) this.animate(dt);
      return;
    }
    if (this.state !== 'fight' && this.state !== 'stagger') {
      if (this.model.group.visible) this.animate(dt);
      return;
    }

    // hover animation always
    this.animate(dt);

    // face the keeper
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1e-4;
    const wantYaw = Math.atan2(dx, dz);
    let dyaw = wantYaw - this.yaw;
    while (dyaw > Math.PI) dyaw -= TAU;
    while (dyaw < -Math.PI) dyaw += TAU;
    this.yaw += dyaw * Math.min(1, (this.state === 'stagger' ? 1.5 : 4.0) * dt);

    if (this.state === 'stagger') {
      if (!active) return;
      this.stagger = Math.max(0, this.stagger - dt);
      if (this.stagger <= 0) {
        this.state = 'fight';
        this.attackT = 0.9;
        this.groggied = false;
      }
      return;
    }

    // charge motion
    if (this.charge) {
      const c = this.charge;
      if (!active) return;
      c.t += dt;
      if (c.phase === 'wind' && c.t >= c.max) {
        c.phase = 'dash'; c.t = 0;
        try { sfx.bossCast('charge'); } catch (e) { /* ignore */ }
      } else if (c.phase === 'dash') {
        const step = c.speed * dt;
        const nx = this.pos.x + Math.sin(this.yaw) * step, nz = this.pos.z + Math.cos(this.yaw) * step;
        // stay inside the court
        const dd = Math.hypot(nx - def.arena.x, nz - def.arena.z);
        if (dd < def.arena.r - 1.2) { this.pos.x = nx; this.pos.z = nz; }
        if (!c.hitDone) {
          const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
          if (pd < (def.hitR || 2.0) + 1.1) {
            c.hitDone = true;
            sys.hurtPlayer(17, this, this.pos.x, this.pos.z);
            if (g.camRig) g.camRig.addShake(0.35);
          }
        }
        if (c.t >= c.dur) {
          this.charge = null;
          try { sfx.bossSlam(0.8); } catch (e) { /* ignore */ }
          sys.burst(this.pos.x, this.pos.y + 0.6, this.pos.z, (VISUAL[def.visual] || VISUAL.frost).accent, 16, 1.1);
        }
      }
      return;
    }

    // drift back toward the heart of the court if knocked away
    const homeD = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    if (homeD > 1.5) {
      const k = Math.min(1, 2.2 * dt / homeD);
      this.pos.x = this.pos.x + (this.home.x - this.pos.x) * k;
      this.pos.z = this.pos.z + (this.home.z - this.pos.z) * k;
    }

    if (!active) return;
    // pattern clock
    this.attackT -= dt;
    if (this.attackT <= 0) this.runPattern();

    // the final boss's barrier cycle in the second phase
    if (def.id === 'final' && this.phase > 0 && !this.barrier) {
      this.barrierT -= dt;
      if (this.barrierT <= 0) this.raiseBarrier();
    }
  }

  animate(dt) {
    const g = this.sys.game;
    const m = this.model;
    const floorY = this.sys.arenaY(this.def, this.pos.x, this.pos.z);
    const t = g.time || this.sys.time;
    const bob = Math.sin(t * 1.6 + (this.id.length)) * 0.22;
    let lift = 1.15;
    if (this.state === 'stagger') lift = 0.55;
    if (this.state === 'intro' || this.state === 'starting') lift = 1.15 + Math.max(0, 1 - this.stateT / 1.2) * 1.4;
    if (this.state === 'dying') { lift = Math.max(0, 1.0 - this.stateT * 0.5); }
    this.pos.y = floorY;
    this.root.position.set(this.pos.x, floorY + lift + bob, this.pos.z);
    this.root.rotation.y = this.yaw;
    // body tilt when groggy
    m.body.rotation.z = this.state === 'stagger' ? Math.sin(t * 5.2) * 0.08 : 0;
    m.body.rotation.x = this.state === 'stagger' ? 0.16 : (this.charge && this.charge.phase === 'dash' ? 0.22 : 0);
    if (this.state === 'dying') {
      this.root.rotation.z = Math.sin(t * 14) * 0.04;
      this.root.scale.setScalar(Math.max(0.2, 1 - this.stateT * 0.22) * (m.scale || 1));
      m.body.position.y = 1.15;
    } else {
      this.root.scale.setScalar(m.scale || 1);
      m.body.position.y = 1.15 + Math.sin(t * 1.9) * 0.06;
    }
    // core pulse & flash
    const pulse = 0.86 + Math.sin(t * 4.4) * 0.14;
    m.core.scale.setScalar(1 + pulse * 0.12);
    m.halo.material.opacity = 0.55 + pulse * 0.3;
    const fl = this.flash > 0 ? this.flash / 0.2 : 0;
    for (const mt of m.mats) {
      if (mt === m.coreMat) continue;
      const base = mt.userData.baseEI || 0;
      mt.emissiveIntensity = base + fl * 3.4;
    }
    m.coreMat.emissiveIntensity = 2.8 + fl * 5;
    m.light.intensity = (this.state === 'stagger' ? 14 : 26) * (0.8 + pulse * 0.3) * (this.state === 'dormant' ? 0 : 1);
    // orbit shards (child meshes carry userData.orbit)
    for (const ch of m.body.children) {
      const o = ch.userData && ch.userData.orbit;
      if (!o) continue;
      const a = o.a + t * o.s;
      ch.position.set(Math.cos(a) * o.r, o.y + Math.sin(t * 2 + o.a) * 0.24, Math.sin(a) * o.r);
      ch.rotation.y = a * 1.6;
    }
    if (this.id === 'final' && m.wings) {
      for (const w of m.wings.children) w.rotation.x = Math.sin(t * 1.3 + w.userData.sx) * 0.08;
    }
  }

  targetPoint() {
    const g = this.sys.game;
    const taunt = g.bandits && g.bandits.taunt;
    if (taunt && taunt.until > g.time && Math.hypot(taunt.x - this.pos.x, taunt.z - this.pos.z) < taunt.r) {
      return { x: taunt.x, z: taunt.z };
    }
    return { x: g.player.pos.x, z: g.player.pos.z };
  }

  runPattern() {
    const def = this.def, sys = this.sys;
    const seq = def.patterns || ['plates', 'bolts', 'charge'];
    const name = seq[this.patternIdx % seq.length];
    this.patternIdx++;
    if (this.phase > 0) {
      // the second phase moves faster and adds one beat of every pattern
      if (this.patternIdx % 2 === 1) {
        const extra = seq[(this.patternIdx + 2) % seq.length];
        this.attackT = 1.15;
        if (extra === 'plates') this.patternPlates();
        else if (extra === 'bolts') this.patternBolts();
        return;
      }
    }
    let next = 3.2;
    if (name === 'plates') next = this.patternPlates();
    else if (name === 'bolts') next = this.patternBolts();
    else if (name === 'charge') next = this.patternCharge();
    else if (name === 'ring') next = this.patternRing();
    else if (name === 'meteors') next = this.patternMeteors();
    this.attackT = Math.max(1.3, next * (this.phase > 0 ? 0.72 : 1));
  }

  patternPlates() {
    const sys = this.sys, g = sys.game, tgt = this.targetPoint();
    const p = g.player.pos;
    const dmg = this.def.kind === 'final' ? 16 : 13;
    const r = this.def.kind === 'final' ? 3.1 : 2.7;
    const base = { dmg, element: this.def.plateElement || 'fire', boss: this };
    sys.addTelegraph({ ...base, x: p.x, z: p.z, r, delay: 1.3, kind: 'circle' });
    const a = rand(0, TAU);
    sys.addTelegraph({ ...base, x: tgt.x + Math.cos(a) * 4.4, z: tgt.z + Math.sin(a) * 4.4, r: r * 0.9, delay: 1.55, kind: 'circle' });
    sys.addTelegraph({ ...base, x: tgt.x - Math.cos(a) * 4.4, z: tgt.z - Math.sin(a) * 4.4, r: r * 0.9, delay: 1.78, kind: 'circle' });
    try { sfx.platePulse(this.def.plateElement || 'fire'); } catch (e) { /* ignore */ }
    return 4.0;
  }

  patternBolts() {
    const sys = this.sys, g = sys.game;
    const n = this.def.kind === 'final' ? (this.phase > 0 ? 9 : 7) : (this.phase > 0 ? 7 : 5);
    const dmg = this.def.kind === 'final' ? 12 : 10;
    this.later(0.55, () => {
      if (this.state !== 'fight') return;
      const tp = this.targetPoint();
      const ox = this.pos.x, oz = this.pos.z, oy = this.pos.y + 2.6;
      const base = Math.atan2(tp.x - ox, tp.z - oz);
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * (0.16 + (this.phase > 0 ? 0.02 : 0));
        const a = base + spread;
        sys.fireBolt(ox + Math.sin(a) * 1.1, oy, oz + Math.cos(a) * 1.1, Math.sin(a), Math.cos(a), (tp.x - ox), (tp.z - oz), 19 + (this.phase > 0 ? 3 : 0), dmg, this);
      }
      try { sfx.bossCast('bolt'); } catch (e) { /* ignore */ }
    });
    sys.addTelegraph({ x: this.pos.x, z: this.pos.z, r: 2.4, delay: 0.55, dmg: 0, element: 'flash', kind: 'flash', boss: this });
    return 3.3;
  }

  patternCharge() {
    this.setCharge(0, 0);
    try { sfx.bossCast('charge'); } catch (e) { /* ignore */ }
    this.sys.addTelegraph({ x: this.pos.x, z: this.pos.z, r: 3.2, delay: 0.8, dmg: 0, element: 'flash', kind: 'flash', boss: this });
    return 4.0;
  }

  patternRing() {
    const sys = this.sys, g = sys.game;
    const outer = this.def.id === 'final' ? 11.5 : 8.6;
    const inner = outer - 2.9;
    sys.addTelegraph({ x: this.pos.x, z: this.pos.z, r: outer, inner, delay: 1.3, dmg: 15, element: 'fire', kind: 'ring', boss: this });
    sys.addTelegraph({ x: this.pos.x, z: this.pos.z, r: 3.0, delay: 0.9, dmg: 0, element: 'flash', kind: 'flash', boss: this });
    try { sfx.platePulse('fire'); } catch (e) { /* ignore */ }
    return 4.4;
  }

  patternMeteors() {
    const sys = this.sys, g = sys.game;
    const p = g.player.pos;
    const n = this.def.id === 'final' ? (this.phase > 0 ? 6 : 5) : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(0, 1);
      const rr = i === 0 ? 0 : 3.0 + (i % 2) * 2.2;
      sys.addTelegraph({ x: p.x + Math.cos(a) * rr, z: p.z + Math.sin(a) * rr, r: 2.6, delay: 1.15 + i * 0.26, dmg: 15, element: 'fire', kind: 'circle', boss: this });
    }
    try { sfx.platePulse('fire'); } catch (e) { /* ignore */ }
    return 4.8;
  }

  snapshot() {
    return {
      id: this.id, kind: this.def.kind, state: this.state, hp: +this.hp.toFixed(1), hpMax: this.hpMax,
      phase: this.phase + 1, phases: this.phases.length, ward: this.ward, armor: this.armor, barrier: this.barrier,
      pillars: this.pillars.map((p) => ({ kind: p.kind, alive: p.alive, x: +p.x.toFixed(1), z: +p.z.toFixed(1) })),
      defeated: !!this.defeated, stagger: +this.stagger.toFixed(2),
      pos: [+this.pos.x.toFixed(1), +this.pos.y.toFixed(1), +this.pos.z.toFixed(1)],
      x: this.def.arena.x, z: this.def.arena.z,
      dist: +Math.hypot(this.sys.game.player.pos.x - this.def.arena.x, this.sys.game.player.pos.z - this.def.arena.z).toFixed(1),
    };
  }
}

// ============================================================================
// Clones of the final boss (phase 2)
// ============================================================================
class Clone {
  constructor(sys, owner, angle) {
    this.sys = sys; this.owner = owner;
    const a = owner.def.arena;
    const r = 7.0;
    this.home = { x: a.x + Math.cos(angle) * r, z: a.z + Math.sin(angle) * r };
    this.pos = new THREE.Vector3(this.home.x, 0, this.home.z);
    this.hp = 72; this.hpMax = 72; this.dead = false; this.state = 'chase';
    this.flash = 0; this.shootCd = 1.6 + Math.random() * 0.8; this.sway = Math.random() * TAU;
    this.vis = VISUAL.final;
    const m = buildCloneModel(this.vis);
    this.mesh = m.group; this.core = m.core; this.halo = m.halo;
    sys.scene.add(this.mesh);
  }
  takeHit(dmg, dir) {
    if (this.dead) return false;
    this.hp -= dmg;
    this.flash = 0.16;
    if (this.hp <= 0) {
      this.dead = true; this.state = 'dead';
      this.mesh.visible = false;
      const g = this.sys.game;
      this.sys.burst(this.pos.x, this.pos.y + 1.4, this.pos.z, 0xff9ae8, 22, 1.2);
      try { sfx.bossBreak(); } catch (e) { /* ignore */ }
      if (g.camRig) g.camRig.addShake(0.22);
      this.owner.onCloneDown();
      return true;
    }
    return false;
  }
  takeDamage(dmg) { if (this.dead) return 0; const before = this.hp; this.takeHit(dmg, null); return before - this.hp; }
  update(dt, active) {
    if (this.dead) return;
    const g = this.sys.game;
    this.flash = Math.max(0, this.flash - dt);
    const floorY = this.sys.arenaY(this.owner.def, this.pos.x, this.pos.z);
    const t = g.time;
    this.pos.y = floorY;
    this.mesh.position.set(this.pos.x, floorY + 0.9 + Math.sin(t * 2 + this.sway) * 0.16, this.pos.z);
    this.mesh.lookAt(g.player.pos.x, floorY + 1.6, g.player.pos.z);
    const fl = this.flash > 0 ? this.flash / 0.16 : 0;
    this.core.material.emissiveIntensity = 2 + fl * 4;
    this.halo.material.opacity = 0.45 + Math.sin(t * 5 + this.sway) * 0.15;
    if (!active || this.owner.state === 'dying' || this.owner.state === 'dead') return;
    // hover around the home point
    const dx = g.player.pos.x - this.pos.x, dz = g.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1e-4;
    if (d > 11) { this.pos.x += (dx / d) * 2.0 * dt; this.pos.z += (dz / d) * 2.0 * dt; }
    this.shootCd -= dt;
    if (this.shootCd <= 0 && d < 32) {
      this.shootCd = 2.4 + Math.random() * 0.8;
      const ox = this.pos.x, oz = this.pos.z, oy = this.pos.y + 1.5;
      this.sys.fireBolt(ox, oy, oz, dx / d, dz / d, dx, dz, 17, 9, this.owner);
      try { sfx.bossCast('bolt'); } catch (e) { /* ignore */ }
    }
  }
}

// ============================================================================
// The system
// ============================================================================
export class Bosses {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.field = game.field;
    this.cave = game.cave || null;
    this.time = 0;
    this.ents = {};
    this.list = [];
    this.telegraphs = [];
    this.projectiles = [];
    this.cloneList = [];
    this.fx = [];
    this.fxRings = [];
    this.skillCd = { storm: 0, lance: 0 };
    this.skills = { storm: false, lance: false };
    this.titles = {};
    this.defeated = {};
    this.rewards = {};
    this.ending = false;
    this.inDungeon = null;
    this.returnPoint = null;
    this.transition = null;
    this.mapRev = 0;
    this._projGeo = new THREE.OctahedronGeometry(0.26, 0);
    this._lastHudKey = '';
    this.load();
    for (const id of BOSS_ORDER) {
      const ent = new BossEntity(this, BOSS_DEFS[id]);
      this.ents[id] = ent;
      this.list.push(ent);
    }
    this.applyLoaded();
  }

  // ------------------------------------------------------------- persistence
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (!raw) return;
      this.defeated = raw.defeated || {};
      this.skills = { storm: false, lance: false, ...(raw.skills || {}) };
      this.titles = raw.titles || {};
      this.rewards = raw.rewards || {};
      this.ending = !!raw.ending;
    } catch (e) { /* private mode */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        v: 1, defeated: this.defeated, skills: this.skills, titles: this.titles,
        rewards: this.rewards, ending: this.ending,
      }));
    } catch (e) { /* ignore */ }
  }

  applyLoaded() {
    for (const id of BOSS_ORDER) {
      const b = this.ents[id];
      if (this.defeated[id]) {
        b.defeated = true; b.state = 'dead'; b.dead = true; b.model.group.visible = false;
        b.barrierGroup.visible = false;
        for (const pl of b.pillars) { pl.alive = false; pl.group.visible = false; }
        if (b.gate) { b.gate.ringMat.opacity = 0.16; b.gate.veilMat.opacity = 0.1; }
      }
    }
    // the highest title earned shows under the keeper's name
    let titleKey = null;
    for (const id of BOSS_ORDER) if (this.titles[id]) titleKey = this.titles[id];
    if (this.ending) titleKey = 'boss.title.final';
    if (titleKey && this.game.ui && this.game.ui.setTitle) this.game.ui.setTitle(titleKey);
    if (this.game.ui && this.game.ui.setBossSkills) this.game.ui.setBossSkills(this.skills);
  }

  // ------------------------------------------------------------- environment
  arenaY(def, x, z) {
    if (def.arena && def.arena.cave && this.cave) {
      const f = this.cave.floorAt ? this.cave.floorAt(x, z) : null;
      if (typeof f === 'number') return f;
      return this.cave.heart ? this.cave.heart.y : 40.5;
    }
    return this.field.sample(x, z);
  }

  groundYAt(x, z) {
    const g = this.game;
    if (g.cave && g.cave.inside) {
      const o = g.cave.groundOverride ? g.cave.groundOverride(x, z) : null;
      if (typeof o === 'number') return o;
    }
    return this.field.sample(x, z);
  }

  researchMod() {
    const g = this.game;
    return (g.life && g.life.research && g.life.research.mod) ? g.life.research.mod() : null;
  }

  researchCount() {
    const g = this.game;
    const nodes = g.life && g.life.research && g.life.research.nodes;
    if (!nodes) return 0;
    let n = 0;
    for (const k of Object.keys(nodes)) if (nodes[k]) n++;
    return n;
  }

  // the final fight counts the whole road behind the keeper
  mobilizeMul() {
    const g = this.game;
    let m = 1 + 0.02 * this.researchCount();
    if (g.relics && g.relics.crafted) {
      if (g.relics.crafted.weapon) m *= 1.08;
      if (g.relics.crafted.armor) m *= 1.05;
    }
    if (g.companions && g.companions.hasParty && g.companions.hasParty()) m *= 1.05;
    return m;
  }

  chapterState(n) {
    const q = this.game.quests;
    if (!q) return 'active';
    if (n === 2) return q.ch2 ? q.ch2.state : 'active';
    if (n === 3) return q.ch3 ? q.ch3.state : 'locked';
    if (n === 4) return q.ch4 ? q.ch4.state : 'locked';
    return 'active';
  }

  // ------------------------------------------------------------------ state
  inFight() {
    for (const b of this.list) {
      if (b.state === 'fight' || b.state === 'stagger' || b.state === 'transition') return true;
    }
    return false;
  }

  activeBoss() {
    let best = null;
    for (const b of this.list) {
      if (b.state === 'fight' || b.state === 'stagger' || b.state === 'transition') return b;
      if (b.state === 'dying' || b.state === 'intro' || b.state === 'starting') best = best || b;
    }
    return best;
  }

  fightBoss() {
    for (const b of this.list) {
      if (b.state === 'fight' || b.state === 'stagger') return b;
    }
    return null;
  }

  // the bodies companions.js and the life layer may target
  targets() {
    const out = [];
    for (const b of this.list) {
      if (b.state === 'fight' || b.state === 'stagger') { b.state = b.state; out.push(b); }
    }
    for (const c of this.cloneList) if (!c.dead) out.push(c);
    return out;
  }

  // ------------------------------------------------------------------ HUD
  hudInfo() {
    const b = this.activeBoss();
    if (!b) return null;
    const def = b.def;
    let statusKey = null, cls = '';
    if (b.state === 'stagger') { statusKey = 'boss.status.groggy'; cls = 'groggy'; }
    else if (b.barrier) { statusKey = 'boss.status.barrier'; cls = 'ward'; }
    else if (b.ward > 0) { statusKey = def.wardKey || 'boss.status.ward'; cls = 'ward'; }
    else if (def.id === 'sand' && b.armor) { statusKey = def.wardKey || 'boss.status.armor'; cls = 'ward'; }
    else if (b.phase > 0) { statusKey = 'boss.status.phase2'; cls = 'phase2'; }
    else if (def.kind === 'final') { statusKey = 'boss.status.source'; cls = 'ward'; }
    else { statusKey = 'boss.status.open'; cls = 'open'; }
    let status = t(statusKey);
    if (b.state === 'stagger') {
      status = `${t(statusKey)} ${Math.max(0, b.stagger).toFixed(1)}s`;
    }
    return {
      active: true, id: b.id, kind: def.kind, cls,
      name: t(def.nameKey), title: t(def.titleKey), kicker: t(def.kickerKey),
      phase: t('boss.phase', { p: b.phase + 1, total: b.phases.length }),
      hp: b.hp, hpMax: b.hpMax,
      weak: t('boss.weak', { weak: t(def.weakKey) }),
      status, statusCls: cls,
    };
  }

  syncHud() {
    const ui = this.game.ui;
    if (!ui || !ui.setBoss) return;
    const info = this.hudInfo();
    if (!info) {
      if (this._lastHudKey !== 'off') { this._lastHudKey = 'off'; ui.setBoss(null); }
      return;
    }
    const key = `${info.id}|${Math.round(info.hp)}|${info.phase}|${info.status}|${info.statusCls}|${info.name}`;
    if (key === this._lastHudKey) return;
    this._lastHudKey = key;
    ui.setBoss(info);
  }

  // ------------------------------------------------------------------ triggers
  checkTriggers() {
    const g = this.game, p = g.player ? g.player.pos : null;
    if (!p) return;
    for (const b of this.list) {
      if (b.defeated || b.state !== 'dormant') continue;
      const d = b.def;
      const dist = Math.hypot(p.x - d.arena.x, p.z - d.arena.z);
      if (d.id === 'frost') {
        if (g.cave && g.cave.inside && dist < (d.trigger || 9)) this.startIntro('frost');
      } else if (d.kind === 'mid') {
        if (d.chapterSeal && this.chapterState(d.chapterSeal) !== 'active') continue;
        if (dist < (d.trigger || 22)) this.startIntro(d.id);
      } else if (d.kind === 'final') {
        if (this.chapterState(4) !== 'active') continue;
        if (this.inDungeon === 'final' && dist < (d.trigger || 15)) this.startIntro('final');
      } else if (d.gate) {
        if (this.inDungeon === d.id && dist < (d.trigger || 13)) this.startIntro(d.id);
      }
    }
  }

  // ------------------------------------------------------------------ intro
  startIntro(id) {
    const b = this.ents[id];
    if (!b || b.state !== 'dormant' || b.defeated) return false;
    const g = this.game, def = b.def;
    const cin = g.cinematic;
    if (!cin) return false;
    b.state = 'intro';
    b.stateT = 0;
    b.phase = 0;
    b.hpMax = b.phases[0].hp;
    b.hp = b.hpMax;
    b.dead = false;
    b.finished = false;
    b.ward = (def.wardish || def.armor) ? b.pillars.length : 0;
    b.armor = !!def.armor;
    b.barrier = false;
    b.barrierT = 0;
    b.charge = null;
    b.burnUntil = 0;
    b.timers = [];
    for (const pl of b.pillars) { pl.alive = true; pl.group.visible = true; }
    b.arenaY = this.arenaY(def, def.arena.x, def.arena.z);
    b.pos.set(def.arena.x, b.arenaY, def.arena.z);
    b.model.group.visible = true;
    b.model.group.scale.setScalar(b.model.scale || 1);
    if (def.visual === 'final') b.setVisualPhase(false);
    b.model.light.color.set((VISUAL[def.visual] || VISUAL.frost).light);
    b.model.halo.material.color.set((VISUAL[def.visual] || VISUAL.frost).accent);
    try { sfx.bossWarn(); } catch (e) { /* ignore */ }
    const name = t(def.nameKey), title = t(def.titleKey);
    const finish = () => {
      if (b.state !== 'intro') return;
      b.state = 'starting';
      if (cin.active) cin.end();
      this.beginFight(b);
    };
    if (cin.active) cin.end();
    cin.beginPixel('boss_intro', {
      duration: def.kind === 'final' ? 4.4 : 3.7, visual: def.visual, kind: def.kind, id: def.id,
      element: (g.prologue && g.prologue.element) || 'fire', hint: t('cine.skip'),
    });
    cin.caption(name, title);
    cin.cue(0.3, () => { if (b.state === 'intro') { try { sfx.bossRoar(def.visual); } catch (e) { /* ignore */ } if (g.camRig) g.camRig.addShake(def.kind === 'final' ? 0.5 : 0.28); } });
    cin.cue(def.kind === 'final' ? 3.9 : 3.2, finish);
    cin._finish = finish;
    // the warning line in the world's own voice
    if (g.ui) g.ui.hint(t(def.kind === 'mid' ? 'boss.warn.mid' : def.kind === 'final' ? 'boss.warn.final' : 'boss.warn.dungeon', { name }), 4200);
    this.mapRev++;
    return true;
  }

  beginFight(b) {
    const g = this.game, def = b.def;
    b.state = 'fight';
    b.stateT = 0;
    b.attackT = 1.9;
    b.patternIdx = 0;
    b.phase = 0;
    b.hpMax = b.phases[0].hp;
    b.hp = b.hpMax;
    b.dead = false;
    b.barrierGroup.visible = true;
    if (b.exitRing) b.exitRing.visible = false;
    if (b.gate) { b.gate.ringMat.opacity = 0.7; b.gate.veilMat.opacity = 0.5; }
    if (def.kind === 'final') { b.setVisualPhase(false); }
    try { sfx.bossCast('start'); } catch (e) { /* ignore */ }
    const hintKey = def.wardKey || 'boss.fight.start';
    if (g.ui) g.ui.hint(t(hintKey, { name: t(def.nameKey) }), 4400);
    this.mapRev++;
  }

  // ------------------------------------------------------------------ cutscene helpers
  bossShot(b) {
    const def = b.def, a = def.arena;
    const cy = this.arenaY(def, a.x, a.z);
    const p = this.game.player.pos;
    const base = Math.atan2(p.z - a.z, p.x - a.x);
    const dist = def.shotDist || 12;
    const h = def.shotHeight || 4.5;
    return {
      at: (k) => {
        const ang = base + 0.9 + k * 0.55;
        const d = dist * (1.08 - k * 0.16);
        const px = a.x + Math.cos(ang) * d, pz = a.z + Math.sin(ang) * d;
        let py = cy + h * (0.82 + k * 0.22);
        if (!def.arena.cave) {
          let gmax = this.field.sample(px, pz);
          for (let i = 0; i < 6; i++) { const aa = (i / 6) * TAU; gmax = Math.max(gmax, this.field.sample(px + Math.cos(aa) * 4, pz + Math.sin(aa) * 4)); }
          py = Math.max(py, gmax + 2.6);
        }
        return { pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(b.pos.x, cy + 2.6, b.pos.z) };
      },
    };
  }

  playDefeatCutscene(b) {
    const g = this.game, cin = g.cinematic, def = b.def;
    if (!cin) { this.finishDefeat(b); return; }
    const finish = () => {
      if (b.finished) return;
      b.finished = true;
      if (cin.active) cin.end();
      this.finishDefeat(b);
    };
    if (cin.active) cin.end();
    const isFinal = def.kind === 'final';
    cin.beginPixel(isFinal ? 'ending' : 'boss_defeat', {
      duration: isFinal ? 5.0 : 3.2, isFinal, visual: def.visual,
      element: (g.prologue && g.prologue.element) || 'fire', hint: t('cine.skip'),
    });
    if (isFinal) {
      cin.caption(t('boss.final.ending1.title'), t('boss.final.ending1.sub'));
      cin.cue(0.3, () => { if (b.state === 'dying') { try { sfx.bossDeath(); } catch (e) { /* ignore */ } if (g.camRig) g.camRig.addShake(0.5); } });
      cin.cue(1.5, () => { if (b.state === 'dying') cin.caption(t('boss.final.ending2.title'), t('boss.final.ending2.sub')); });
      cin.cue(2.7, () => { if (b.state === 'dying') cin.caption(t('boss.final.ending3.title'), t('boss.final.ending3.sub')); });
      cin.cue(3.8, () => { if (b.state === 'dying') cin.caption(t('boss.final.ending4.title'), t('boss.final.ending4.sub')); });
      cin.cue(4.7, finish);
    } else {
      cin.caption(t('boss.victory.title'), t('boss.victory.sub', { name: t(def.nameKey) }));
      cin.cue(0.35, () => { if (b.state === 'dying') { try { sfx.bossDeath(); if (g.camRig) g.camRig.addShake(0.42); } catch (e) { /* ignore */ } } });
      cin.cue(2.7, finish);
    }
    cin._finish = finish;
  }

  finishDefeat(b) {
    const g = this.game, def = b.def;
    b.state = 'dead';
    b.dead = true;
    b.defeated = true;
    b.model.group.visible = false;
    b.barrierGroup.visible = false;
    if (b.exitRing) b.exitRing.visible = true;
    if (b.gate) { b.gate.ringMat.opacity = 0.18; b.gate.veilMat.opacity = 0.12; }
    this.defeated[b.id] = true;
    this.grantRewards(b);
    this.save();
    this.mapRev++;
    this.mapSync();
  }

  grantRewards(b) {
    const g = this.game, def = b.def, r = def.rewards || {};
    const coins = r.coins || 0, shards = r.shards || 0, mats = r.mats || {};
    g.coins += coins;
    g.shards += shards;
    if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards);
    for (const k of Object.keys(mats)) g.materials[k] = (g.materials[k] || 0) + mats[k];
    if (Object.keys(mats).length) {
      try { saveBag(g.materials); } catch (e) { /* ignore */ }
      if (g.refreshBag) g.refreshBag();
      if (g.ui && g.ui.setMaterials) g.ui.setMaterials(g.materials);
    }
    if (r.title) {
      this.titles[b.id] = r.title;
      if (g.ui && g.ui.setTitle) g.ui.setTitle(r.title);
    }
    if (g.ui && g.ui.hint) g.ui.hint(t('boss.defeat.sub', { name: t(def.nameKey), coins, shards }), 5600);
    if (r.trust && g.companions) g.companions.addTrustAll(r.trust, 'boss', true);
    let unlocked = null;
    if (r.skill) { unlocked = this.unlockSkill(r.skill, true); }
    if (r.quest && g.quests && g.quests.noteBoss) g.quests.noteBoss(r.quest.chapter, r.quest.id);
    this.rewards[b.id] = { coins, shards, mats: { ...mats }, title: r.title || null, skill: r.skill || null, at: Date.now() };
    if (def.kind === 'final') this.ending = true;
    // the toast: a spell learned outranks the plunder line
    if (g.ui && g.ui.showToast) {
      if (unlocked) {
        try { sfx.skillUnlock(); } catch (e) { /* ignore */ }
        g.ui.showToast(t('boss.skill.unlocked'), `${t(SKILL_DEFS[unlocked].nameKey)} · ${t('boss.skill.howto', { key: SKILL_DEFS[unlocked].key })}`, 6400);
      } else if (def.kind === 'final') {
        try { sfx.skillUnlock(); } catch (e) { /* ignore */ }
        g.ui.showToast(t('boss.ending.toastTitle'), t('boss.ending.toastSub', { name: t(def.nameKey) }), 6800);
      } else {
        g.ui.showToast(t('boss.defeat.title', { name: t(def.nameKey) }), t('boss.defeat.loot', { coins, shards }), 4800);
      }
    }
    // a little burst for the moment the bars lift
    this.burst(b.pos.x, b.pos.y + 2.6, b.pos.z, (VISUAL[def.visual] || VISUAL.frost).accent, 40, 1.6);
    if (g.camRig) g.camRig.addShake(0.4);
  }

  unlockSkill(id, silent = false) {
    if (!SKILL_DEFS[id] || this.skills[id]) return null;
    this.skills[id] = true;
    this.save();
    if (this.game.ui && this.game.ui.setBossSkills) this.game.ui.setBossSkills(this.skills);
    if (!silent && this.game.ui) {
      try { sfx.skillUnlock(); } catch (e) { /* ignore */ }
      this.game.ui.showToast(t('boss.skill.unlocked'), `${t(SKILL_DEFS[id].nameKey)} · ${t('boss.skill.howto', { key: SKILL_DEFS[id].key })}`, 5600);
    }
    return id;
  }

  // ------------------------------------------------------------------ map
  mapList() {
    return this.list.map((b) => ({
      id: b.id, x: b.def.arena.x, z: b.def.arena.z, defeated: !!this.defeated[b.id],
      tier: b.def.kind, kind: b.def.kind,
    }));
  }

  mapSync() {
    const g = this.game;
    if (g.map && g.map.setBosses) { g.map.setBosses(this.mapList()); }
  }

  // ------------------------------------------------------------------ portals
  portalNear(pos) {
    if (this.transition) return null;
    for (const b of this.list) {
      const d = b.def;
      if (!d.gate) continue;
      if (this.inDungeon === d.id) {
        if (b.state === 'dormant' || b.state === 'dead' || b.state === 'dying' || b.state === 'intro' || b.state === 'starting') {
          if (d.entry && Math.hypot(pos.x - d.entry.x, pos.z - d.entry.z) < 3.8) return { kind: 'exit', id: d.id };
        }
      } else if (!this.inDungeon) {
        if (Math.hypot(pos.x - d.gate.x, pos.z - d.gate.z) < 4.4) {
          const sealed = !!(d.chapterSeal && this.chapterState(d.chapterSeal) !== 'active');
          return { kind: 'enter', id: d.id, sealed };
        }
      }
    }
    return null;
  }

  promptFor(pos) {
    const p = this.portalNear(pos);
    if (!p) return null;
    const d = BOSS_DEFS[p.id];
    const place = t(d.nameKey);
    if (p.kind === 'exit') return { text: t('boss.exit.prompt'), button: t('boss.exit.btn'), key: 'boss.exit.btn' };
    if (p.sealed) return { text: t('boss.enter.sealed', { name: place }), button: t('boss.enter.btn'), key: 'boss.enter.btn' };
    return { text: t('boss.enter.prompt', { name: place }), button: t('boss.enter.btn'), key: 'boss.enter.btn' };
  }

  interact(pos) {
    if (!pos) pos = this.game.player.pos;
    const p = this.portalNear(pos);
    if (!p) return false;
    if (p.kind === 'exit') { this.beginExit(p.id); return true; }
    if (p.sealed) {
      const d = BOSS_DEFS[p.id];
      const need = d.chapterSeal;
      this.game.ui.hint(t('boss.sealed.hint', { chapter: need }), 4200);
      return true;
    }
    this.beginEnter(p.id);
    return true;
  }

  beginEnter(id) {
    if (this.transition || this.inDungeon) return false;
    const d = BOSS_DEFS[id];
    if (!d.gate || !d.entry) return false;
    const p = this.game.player;
    this.returnPoint = { x: p.pos.x, z: p.pos.z };
    this.transition = { kind: 'enter', phase: 'out', t: 0, id };
    if (this.game.ui && this.game.ui.caveFade) this.game.ui.caveFade(0.02);
    try { sfx.caveIn(0.7); } catch (e) { /* ignore */ }
    return true;
  }

  beginExit(id) {
    if (this.transition) return false;
    this.transition = { kind: 'leave', phase: 'out', t: 0, id };
    if (this.game.ui && this.game.ui.caveFade) this.game.ui.caveFade(0.02);
    return true;
  }

  stepTransition(dt) {
    const tr = this.transition;
    if (!tr) return;
    const g = this.game, ui = g.ui;
    tr.t += dt;
    if (tr.phase === 'out') {
      const k = Math.min(1, tr.t / 0.42);
      if (ui && ui.caveFade) ui.caveFade(k);
      if (k >= 1) {
        const p = g.player;
        if (tr.kind === 'enter') {
          const d = BOSS_DEFS[tr.id];
          const y = this.arenaY(d, d.entry.x, d.entry.z);
          p.pos.set(d.entry.x, y + 0.08, d.entry.z);
          p.vel.set(0, 0, 0); p.onGround = true;
          p.yaw = Math.atan2(d.arena.x - d.entry.x, d.arena.z - d.entry.z);
          if (g.camRig) { g.camRig.yaw = p.yaw + Math.PI; g.camRig.pitch = 0.16; if (g.camRig._smoothPos) g.camRig._smoothPos.set(p.pos.x - Math.sin(p.yaw) * 4, y + 2.8, p.pos.z - Math.cos(p.yaw) * 4); }
          this.inDungeon = tr.id;
          this.mapRev++;
        } else {
          const rp = this.returnPoint || { x: BOSS_DEFS[tr.id].gate.x, z: BOSS_DEFS[tr.id].gate.z + 4 };
          const y = this.field.sample(rp.x, rp.z);
          p.pos.set(rp.x, y + 0.08, rp.z);
          p.vel.set(0, 0, 0); p.onGround = true;
          this.inDungeon = null;
          this.mapRev++;
        }
        if (g.updateRegion) g.updateRegion(1);
        tr.phase = 'in'; tr.t = 0;
      }
    } else {
      const k = Math.min(1, tr.t / 0.5);
      if (ui && ui.caveFade) ui.caveFade(1 - k);
      if (k >= 1) {
        const kind = tr.kind, id = tr.id;
        this.transition = null;
        if (ui && ui.caveFade) ui.caveFade(0);
        if (kind === 'enter') this.startIntro(id);
      }
    }
  }

  abortFight(b) {
    if (!b) return;
    this.clearTelegraphsFor(b);
    this.clearClones(b);
    this.clearProjectiles();
    b.timers = [];
    b.charge = null;
    b.state = 'dormant';
    b.dead = false;
    b.barrier = false;
    b.barrierGroup.visible = false;
    b.model.group.visible = false;
    b.hpMax = b.phases[0].hp;
    b.hp = b.hpMax;
    b.phase = 0;
    b.ward = (b.def.wardish || b.def.armor) ? b.pillars.length : 0;
    b.armor = !!b.def.armor;
    for (const pl of b.pillars) { pl.alive = true; pl.group.visible = false; }
    if (b.gate) { b.gate.ringMat.opacity = 0.55; b.gate.veilMat.opacity = 0.42; }
    this._lastHudKey = '';
  }

  onPlayerDown() {
    for (const b of this.list) {
      if (b.state === 'fight' || b.state === 'stagger' || b.state === 'intro' || b.state === 'starting' || b.state === 'transition' || b.state === 'dying') {
        this.abortFight(b);
      }
    }
    if (this.transition) {
      this.transition = null;
      if (this.game.ui && this.game.ui.caveFade) this.game.ui.caveFade(0);
    }
    this.inDungeon = null;
    if (this.game.cave && this.game.cave.inside) { try { this.game.cave.leave(this.game); } catch (e) { /* ignore */ } }
  }

  // ------------------------------------------------------------------ hazards
  addTelegraph(o) {
    const def = BOSS_DEFS[o.boss.id] || o.boss.def;
    const y = this.arenaY(def, o.x, o.z);
    const g = new THREE.Group();
    const col = o.kind === 'flash' ? 0xffe2a8
      : o.element === 'frost' ? 0x8fe2ff
        : o.element === 'dark' ? 0xd06aff
          : o.element === 'fire' ? 0xff8a3c : 0xffc870;
    const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const inner = o.inner || o.r * 0.24;
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.2, o.inner || o.r * 0.8), o.r, 44), ringMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    const discMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(o.r, 36), discMat);
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.01;
    g.add(disc);
    g.position.set(o.x, y + 0.1, o.z);
    this.scene.add(g);
    this.telegraphs.push({
      boss: o.boss, x: o.x, z: o.z, y, r: o.r, inner: o.inner || 0, delay: o.delay, t: 0,
      dmg: o.dmg || 0, element: o.element || 'fire', kind: o.kind || 'circle', group: g, ringMat, discMat, ring, disc,
    });
  }

  updateTelegraphs(dt) {
    const g = this.game;
    const p = g.player.pos;
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.t += dt;
      const k = Math.min(1, tg.t / tg.delay);
      const pulse = 0.5 + 0.5 * Math.sin(tg.t * 16);
      tg.ringMat.opacity = 0.25 + 0.55 * k;
      tg.discMat.opacity = (0.05 + 0.26 * k) * (0.7 + 0.3 * pulse);
      tg.ring.scale.setScalar(1 - 0.12 * (1 - k));
      if (tg.t >= tg.delay) {
        // detonate
        const d = Math.hypot(p.x - tg.x, p.z - tg.z);
        const inRange = tg.kind === 'ring'
          ? (d >= (tg.inner || 0) - 0.4 && d <= tg.r + 0.4)
          : (d <= tg.r + 0.45);
        if (tg.dmg > 0 && inRange && !g.playerDown) {
          const dmg = tg.element === 'frost' ? tg.dmg * 0.8 : tg.dmg;
          this.hurtPlayer(dmg, tg.boss, tg.x, tg.z);
        }
        const col = tg.element === 'frost' ? 0x8fe2ff : tg.element === 'dark' ? 0xd06aff : 0xff8a3c;
        if (tg.kind !== 'flash') {
          this.burst(tg.x, tg.y + 0.5, tg.z, col, tg.kind === 'ring' ? 22 : 14, 1.0);
          if (tg.kind === 'ring') this.addFxRing(tg.x, tg.y + 0.3, tg.z, Math.max(1, tg.inner || 1), tg.r, col, 0.45);
          try { sfx.bossSlam(tg.kind === 'ring' ? 0.9 : 0.55); } catch (e) { /* ignore */ }
        } else {
          try { sfx.platePulse('fire'); } catch (e) { /* ignore */ }
        }
        this.scene.remove(tg.group);
        tg.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
        this.telegraphs.splice(i, 1);
      }
    }
  }

  clearTelegraphsFor(b) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      if (tg.boss !== b) continue;
      this.scene.remove(tg.group);
      this.telegraphs.splice(i, 1);
    }
  }

  fireBolt(x, y, z, dx, dz, tx, tz, speed, dmg, owner) {
    const g = this.game;
    const vis = VISUAL[(owner && owner.def && owner.def.visual) || 'final'] || VISUAL.final;
    const mat = new THREE.MeshBasicMaterial({ color: vis.accent });
    const mesh = new THREE.Mesh(this._projGeo, mat);
    const len = Math.hypot(tx - x, tz - z) || 1;
    const vel = new THREE.Vector3((tx - x) / len * speed, ((g.player.pos.y + 1.1) - y) / Math.max(1, len / speed), (tz - z) / len * speed);
    // clamp vertical so bolts fly mostly level
    vel.y = clamp(vel.y, -3.5, 3.5);
    mesh.position.set(x, y, z);
    mesh.scale.set(0.8, 0.8, 1.9);
    this.scene.add(mesh);
    this.projectiles.push({ pos: new THREE.Vector3(x, y, z), vel, life: 3.2, dmg, mesh, mat, owner, r: 0.7, element: owner && owner.def ? owner.def.plateElement : 'fire' });
  }

  updateProjectiles(dt) {
    const g = this.game, p = g.player.pos;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.y += dt * 6;
      const gy = this.groundYAt(pr.pos.x, pr.pos.z);
      let done = pr.life <= 0 || pr.pos.y < gy + 0.15;
      if (!done && !g.playerDown) {
        const d = Math.hypot(pr.pos.x - p.x, pr.pos.y - (p.y + 1.0), pr.pos.z - p.z);
        if (d < pr.r + 0.45) {
          this.hurtPlayer(pr.dmg, pr.owner, pr.pos.x, pr.pos.z);
          done = true;
        }
      }
      if (done) {
        this.scene.remove(pr.mesh);
        pr.mat.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  clearProjectiles() {
    for (const pr of this.projectiles) { this.scene.remove(pr.mesh); if (pr.mat) pr.mat.dispose(); }
    this.projectiles.length = 0;
  }

  spawnClone(owner, angle) {
    const c = new Clone(this, owner, angle);
    c.pos.y = this.arenaY(owner.def, c.pos.x, c.pos.z);
    this.cloneList.push(c);
    return c;
  }

  clearClones(owner) {
    for (let i = this.cloneList.length - 1; i >= 0; i--) {
      const c = this.cloneList[i];
      if (owner && c.owner !== owner) continue;
      this.scene.remove(c.mesh);
      c.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
      this.cloneList.splice(i, 1);
    }
  }

  updateClones(dt, active) {
    for (let i = this.cloneList.length - 1; i >= 0; i--) {
      const c = this.cloneList[i];
      if (c.dead) { this.scene.remove(c.mesh); this.cloneList.splice(i, 1); continue; }
      if (c.owner.state === 'dying' || c.owner.state === 'dead') { c.dead = true; c.mesh.visible = false; this.scene.remove(c.mesh); this.cloneList.splice(i, 1); continue; }
      c.update(dt, active);
    }
  }

  // ------------------------------------------------------------------ effects
  burst(x, y, z, color, n = 16, heat = 1) {
    const g = this.game;
    if (!g.magic || !g.magic.particles) return;
    const [r, gg, b] = rgbOf(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rand(1.0, 4.4) * heat;
      g.magic.particles.spawn(
        x, y + rand(-0.2, 0.4), z,
        Math.cos(a) * s, rand(1.0, 3.8) * heat, Math.sin(a) * s,
        r * 1.4, gg * 1.4, b * 1.4, rand(0.2, 0.44), rand(0.32, 0.7), 3.2, 1.15
      );
    }
  }

  addFxRing(x, y, z, r0, r1, color, dur = 0.45) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 56), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.fxRings.push({ mesh, mat, t: 0, dur, r0, r1 });
  }

  updateFx(dt) {
    for (let i = this.fxRings.length - 1; i >= 0; i--) {
      const f = this.fxRings[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.mesh.scale.setScalar(f.r0 + (f.r1 - f.r0) * k);
      f.mat.opacity = 0.85 * (1 - k);
      if (k >= 1) {
        this.scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mat.dispose();
        this.fxRings.splice(i, 1);
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      if (f.t >= f.dur) {
        this.scene.remove(f.mesh);
        if (f.mesh.geometry) f.mesh.geometry.dispose();
        if (f.mat) f.mat.dispose();
        this.fx.splice(i, 1);
      } else {
        const k = f.t / f.dur;
        if (f.mat) f.mat.opacity = (1 - k) * (f.alpha || 0.9);
        if (f.vel) f.mesh.position.addScaledVector(f.vel, dt);
      }
    }
  }

  // ------------------------------------------------------------------ damage from the keeper
  // the keeper's blast front: fireball & meteor explosions in main.js
  blast(pos, big = false) {
    const g = this.game, bnd = g.bandits;
    const radius = big ? 7.5 * ((bnd && bnd.meteorRadiusScale) || 1) : 3.4 * ((bnd && bnd.radiusScale) || 1);
    let base = (big ? 60 * ((bnd && bnd.meteorDmgScale) || 1) : 30) * ((bnd && bnd.dmgScale) || 1);
    if (bnd && bnd.critChance > 0 && Math.random() < bnd.critChance) base *= 1.5;
    let hit = 0;
    for (const b of this.list) {
      if (!(b.state === 'fight' || b.state === 'stagger')) continue;
      // ward pillars first
      b.hitPillarAt(pos, radius);
      const hr = (b.def.hitR || 2.0);
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z);
      if (d <= radius + hr) {
        const k = 1 - 0.32 * Math.min(1, d / (radius + hr));
        b.takeDamage(base * k, null, 'fire', { big });
        hit++;
      }
    }
    for (const c of this.cloneList) {
      if (c.dead) continue;
      if (Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) <= radius + 0.9) { c.takeHit(base * 0.9, null); hit++; }
    }
    return hit;
  }

  onProjectileHit(p) {
    if (!p._prev) return null;
    for (const b of this.list) {
      if (!(b.state === 'fight' || b.state === 'stagger')) continue;
      for (const pl of b.pillars) {
        if (!pl.alive) continue;
        if (segDist(p._prev, p.pos, pl.x, pl.y + 1.8, pl.z) < 1.2) return new THREE.Vector3(pl.x, pl.y + 1.9, pl.z);
      }
      const cy = b.pos.y + 2.4;
      if (segDist(p._prev, p.pos, b.pos.x, cy, b.pos.z) < (b.def.hitR || 2.0) + 0.55) {
        return new THREE.Vector3(b.pos.x, cy, b.pos.z);
      }
    }
    for (const c of this.cloneList) {
      if (c.dead) continue;
      if (segDist(p._prev, p.pos, c.pos.x, c.pos.y + 1.2, c.pos.z) < 1.25) return new THREE.Vector3(c.pos.x, c.pos.y + 1.2, c.pos.z);
    }
    return null;
  }

  // bow.js arrows in flight: returns true if an arrow found a body
  arrowHit(prev, pos) {
    const g = this.game;
    for (const c of this.cloneList) {
      if (c.dead) continue;
      if (segDist(prev, pos, c.pos.x, c.pos.y + 1.2, c.pos.z) < 1.3) {
        const base = 34 * (g.relics && g.relics.crafted && g.relics.crafted.weapon ? 1.5 : 1);
        c.takeHit(base, null);
        if (g.spark) g.spark(pos.x, pos.y, pos.z, 5, 1.1);
        try { sfx.arrowHit('wood'); } catch (e) { /* ignore */ }
        return true;
      }
    }
    const b = this.fightBoss();
    if (b) {
      const cy = b.pos.y + 2.4;
      if (segDist(prev, pos, b.pos.x, cy, b.pos.z) < (b.def.hitR || 2.0) + 0.3) {
        const relic = g.relics && g.relics.crafted && g.relics.crafted.weapon;
        const base = 30 * (relic ? 1.5 : 1);
        b.takeDamage(base, null, 'arrow');
        if (g.spark) g.spark(pos.x, pos.y, pos.z, 6, 1.15);
        try { sfx.arrowHit('stone'); } catch (e) { /* ignore */ }
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ the two spells
  castSkill(id) {
    const d = SKILL_DEFS[id];
    if (!d) return false;
    const g = this.game;
    if (!this.skills[id]) {
      if (g.ui) g.ui.hint(t('boss.skill.notYet'), 2400);
      return false;
    }
    if (this.skillCd[id] > 0 || g.playerDown || !g.started) return false;
    if (g.ui && (g.ui.settingsOpen || g.ui.questsOpen || g.ui.dialogOpen)) return false;
    if (g.cinematicLock || (g.cinematic && g.cinematic.active)) return false;
    if (g.buildings && g.buildings.placing) return false;
    if (g.cave && g.cave.transition) return false;
    this.skillCd[id] = d.cd;
    if (id === 'storm') this.doStorm(d);
    else this.doLance(d);
    return true;
  }

  doStorm(d) {
    const g = this.game, p = g.player, bnd = g.bandits;
    const cx = p.pos.x, cz = p.pos.z, cy = p.pos.y;
    const dmg = d.dmg * ((bnd && bnd.dmgScale) || 1);
    for (const b of this.list) {
      if (!(b.state === 'fight' || b.state === 'stagger')) continue;
      b.hitPillarAt({ x: cx, z: cz }, d.radius);
      const dd = Math.hypot(b.pos.x - cx, b.pos.z - cz);
      if (dd <= d.radius + (b.def.hitR || 2)) b.takeDamage(dmg, null, 'storm');
    }
    for (const c of this.cloneList) {
      if (c.dead) continue;
      if (Math.hypot(c.pos.x - cx, c.pos.z - cz) <= d.radius + 0.8) c.takeHit(dmg * 0.9, null);
    }
    if (bnd && bnd.list) {
      for (const e of bnd.list) {
        if (e.dead) continue;
        if (Math.hypot(e.pos.x - cx, e.pos.z - cz) <= d.radius) {
          bnd.lastPlayerHitTarget = e; bnd.lastPlayerHitAt = bnd.time;
          e.takeHit(dmg, new THREE.Vector3(e.pos.x - cx, 0, e.pos.z - cz).normalize());
        }
      }
    }
    this.addFxRing(cx, cy + 0.25, cz, 1.2, d.radius, 0xff8a3c, 0.5);
    this.addFxRing(cx, cy + 0.3, cz, 0.6, d.radius * 0.72, 0xffd28a, 0.42);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU;
      this.burst(cx + Math.cos(a) * d.radius * 0.55, cy + 0.4, cz + Math.sin(a) * d.radius * 0.55, 0xff8a3c, 1, 1.3);
    }
    g.hitstop = Math.max(g.hitstop || 0, 0.05);
    if (g.camRig) g.camRig.addShake(0.32);
    try { sfx.bossCast('storm'); } catch (e) { /* ignore */ }
  }

  doLance(d) {
    const g = this.game, p = g.player, bnd = g.bandits;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const ox = p.pos.x + fx * 1.4, oz = p.pos.z + fz * 1.4, oy = p.pos.y + 1.15;
    const dmg = d.dmg * ((bnd && bnd.dmgScale) || 1);
    const half = d.width / 2;
    const inLine = (tx, tz, rad) => {
      const dx = tx - ox, dz = tz - oz;
      const along = dx * fx + dz * fz;
      if (along < -0.5 || along > d.length) return false;
      const perp = Math.abs(dx * fz - dz * fx);
      return perp <= half + rad;
    };
    for (const b of this.list) {
      if (!(b.state === 'fight' || b.state === 'stagger')) continue;
      // pillars along the line shatter
      for (const pl of b.pillars) if (pl.alive && inLine(pl.x, pl.z, 0.9)) b.onPillarHit(pl);
      if (inLine(b.pos.x, b.pos.z, b.def.hitR || 2.0)) b.takeDamage(dmg, null, 'lance');
    }
    for (const c of this.cloneList) {
      if (c.dead) continue;
      if (inLine(c.pos.x, c.pos.z, 0.9)) c.takeHit(dmg, null);
    }
    if (bnd && bnd.list) {
      for (const e of bnd.list) {
        if (e.dead) continue;
        if (inLine(e.pos.x, e.pos.z, 0.8)) { bnd.lastPlayerHitTarget = e; bnd.lastPlayerHitAt = bnd.time; e.takeHit(dmg, new THREE.Vector3(fx, 0, fz)); }
      }
    }
    // the burning spear itself: a long glowing shard flying down the line
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const geo = new THREE.ConeGeometry(0.42, 3.2, 8);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(ox + fx * 2.0, oy, oz + fz * 2.0);
    mesh.lookAt(ox + fx * 10, oy, oz + fz * 10);
    mesh.rotateX(Math.PI / 2);
    this.scene.add(mesh);
    this.fx.push({ mesh, mat, t: 0, dur: 0.42, vel: new THREE.Vector3(fx * 62, 0, fz * 62), alpha: 0.95 });
    for (let i = 0; i < 26; i++) {
      const along = 1.5 + (i / 26) * d.length;
      this.burst(ox + fx * along, oy + rand(-0.3, 0.3), oz + fz * along, 0xffa14a, 1, 1.0);
    }
    g.hitstop = Math.max(g.hitstop || 0, 0.045);
    if (g.camRig) g.camRig.addShake(0.24);
    try { sfx.bossCast('lance'); } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ blows on the keeper
  hurtPlayer(dmg, boss, x, z) {
    const g = this.game;
    let d = dmg;
    // the legendary armour of the seven shards turns a little of every blow
    if (g.relics && g.relics.crafted && g.relics.crafted.armor) d *= 0.9;
    g.hurtPlayer(d, boss, { x, z });
  }

  // ------------------------------------------------------------------ update
  update(dt, ctx = {}) {
    const g = this.game;
    if (!g || !g.player) return;
    const active = ctx.active !== false && g.started && !g.playerDown && !this.transition;
    this.time += dt;

    if (this.transition) {
      this.stepTransition(dt);
      for (const b of this.list) if (b.model.group.visible) b.animate(dt);
      this.syncHud();
      return;
    }

    if (active) {
      for (const id of Object.keys(this.skillCd)) this.skillCd[id] = Math.max(0, this.skillCd[id] - dt);
      if (!(g.cinematic && g.cinematic.active) && !g.cinematicLock) this.checkTriggers();
    }

    for (const b of this.list) b.update(dt, g.player, active);

    if (active) {
      this.updateTelegraphs(dt);
      this.updateProjectiles(dt);
      this.updateClones(dt, active);
      this.pushBodies();
      // leaving the cavern (by any road) ends the cavern fight
      const fb = this.ents.frost;
      if ((fb.state === 'fight' || fb.state === 'stagger') && !(g.cave && g.cave.inside)) this.abortFight(fb);
    } else {
      // still breathe the models
      for (const b of this.list) if (b.model.group.visible && b.state !== 'dormant') b.animate(0);
    }
    this.updateFx(dt);

    // visibility culling for the surface bosses and the gate flames
    const p = g.player.pos;
    for (const b of this.list) {
      const d = b.def;
      if (b.model.group.visible) {
        const dist = Math.hypot(p.x - b.pos.x, p.z - b.pos.z);
        b.model.group.visible = dist < 150 || b.state === 'fight' || b.state === 'stagger';
      }
      if (b.gate) {
        const gp = b.gate.group;
        const gd = Math.hypot(p.x - d.gate.x, p.z - d.gate.z);
        gp.visible = gd < 160;
        if (gp.visible) {
          const tsec = this.time;
          b.gate.ring.rotation.z = tsec * (b.defeated ? 0.15 : 0.7);
          b.gate.ringMat.opacity = (b.defeated ? 0.16 : 0.42) + Math.sin(tsec * 2.2) * 0.1;
          b.gate.veilMat.opacity = (b.defeated ? 0.1 : 0.32) + Math.sin(tsec * 3.1) * 0.06;
        }
      }
      if (b.barrierGroup.visible) {
        b.bandMat.opacity = 0.16 + Math.sin(this.time * 3.4) * 0.05;
        b.barrierRingMat.opacity = 0.4 + Math.sin(this.time * 4.1) * 0.12;
      }
      if (b.exitRing) b.exitRing.material.opacity = 0.26 + Math.sin(this.time * 3) * 0.1;
    }
    this.syncHud();
  }

  // nobody stands inside a guardian or a standing pillar; nobody leaves the court mid-fight
  pushBodies() {
    const g = this.game, p = g.player.pos;
    for (const b of this.list) {
      if (!(b.state === 'fight' || b.state === 'stagger')) continue;
      const hr = (b.def.hitR || 2.0) * 0.72;
      const dx = p.x - b.pos.x, dz = p.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < hr && d > 1e-3) { p.x = b.pos.x + (dx / d) * hr; p.z = b.pos.z + (dz / d) * hr; }
      for (const pl of b.pillars) {
        if (!pl.alive) continue;
        const px = p.x - pl.x, pz = p.z - pl.z;
        const pd = Math.hypot(px, pz);
        if (pd < pl.r && pd > 1e-3) { p.x = pl.x + (px / pd) * pl.r; p.z = pl.z + (pz / pd) * pl.r; }
      }
      // the court's edge: a wall of fire-light that will not let the keeper walk out
      const ax = p.x - b.def.arena.x, az = p.z - b.def.arena.z;
      const ad = Math.hypot(ax, az);
      const lim = b.def.arena.r - 0.5;
      if (ad > lim && ad > 1e-3) { p.x = b.def.arena.x + (ax / ad) * lim; p.z = b.def.arena.z + (az / ad) * lim; }
    }
    // inside a dungeon court, the keeper stays inside its ring even between fights
    if (this.inDungeon) {
      const d = BOSS_DEFS[this.inDungeon];
      const ax = p.x - d.arena.x, az = p.z - d.arena.z;
      const ad = Math.hypot(ax, az);
      const lim = d.arena.r - 0.4;
      if (ad > lim && ad > 1e-3) { p.x = d.arena.x + (ax / ad) * lim; p.z = d.arena.z + (az / ad) * lim; }
    }
  }

  // ------------------------------------------------------------------ harness / read-only views
  snapshot(id) {
    if (id) return this.ents[id] ? { ...this.ents[id].snapshot(), weak: t(this.ents[id].def.weakKey), title: t(this.ents[id].def.titleKey), name: t(this.ents[id].def.nameKey) } : null;
    return {
      inDungeon: this.inDungeon,
      transition: this.transition ? { kind: this.transition.kind, phase: this.transition.phase, t: +this.transition.t.toFixed(2) } : null,
      skills: { ...this.skills }, skillCd: { storm: +this.skillCd.storm.toFixed(2), lance: +this.skillCd.lance.toFixed(2) },
      titles: { ...this.titles }, defeated: { ...this.defeated }, ending: this.ending,
      bosses: this.list.map((b) => b.snapshot()),
      clones: this.cloneList.filter((c) => !c.dead).map((c) => ({ hp: +c.hp.toFixed(0), x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1) })),
      telegraphs: this.telegraphs.map((tg) => ({ x: +tg.x.toFixed(1), z: +tg.z.toFixed(1), r: +tg.r.toFixed(1), inner: +(tg.inner || 0).toFixed(1), t: +tg.t.toFixed(2), delay: tg.delay, kind: tg.kind, dmg: tg.dmg })),
      projectiles: this.projectiles.length,
      mobilize: +this.mobilizeMul().toFixed(3), research: this.researchCount(),
    };
  }

  // a fast deterministic step for verification: drives the same update() with fixed dt
  tick(dt = 1 / 60) { this.update(dt, { active: true, paused: false }); }
}

// keep the imported CAVE name referenced for tree-shakers that read the file
void CAVE; void WORLD; void clamp;
