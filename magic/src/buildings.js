// The homestead of Arden (M3 · 집 짓기): the glowing ground beside the camp
// where the keeper raises a hut, a workbench, an ether rune circle, a watchtower
// and a forge out of the timber, stone, ether and iron gathered in the wild.
//
// One record feeds everything downstream:
//   · localStorage 'aetheria.estate' — the buildings raised and the pieces made
//     at the bench and the forge (a clean state for the next milestone's map ink
//     and NPC visits: site, buildings[], upgrades{}, seq)
//   · the placement check (estate boundary, slope, road, town/ruin, harvest node,
//     tree, overlap) and the ghost preview
//   · the magic construction (rune circle on the ground, rising ether/gold
//     motes, base → walls → roof → props assembly in 2.2 s, its own sound)
//   · what the buildings do every frame: resting at the hut, the rune circle's
//     aura, the watchtower's survey and its light bolts at nearby bandits, the
//     forge's fire and the bench/forge upgrades folded into one modifier set
import * as THREE from '../vendor/three.module.min.js';
import { t, onLocale } from './i18n.js';
import { sfx } from './sfx.js';
import { clamp, mulberry32 } from './noise.js';
import { TOWNS, SOTDAE } from './towns-data.js';
import { applyPbr, pbr } from './pbrtex.js';
import { WORLD } from './world.js';

export const ESTATE_STORE = 'aetheria.estate';
export const ESTATE = { x: 58, z: 120, r: 58, anchor: 2.4 };
export const BUILD_ORDER = ['hut', 'bench', 'rune', 'tower', 'forge'];
export const BUILD_TIME = 2.2;
// the estate rises in rank as it is built up: a bare plot, the first ember, a
// lantern-lit homestead, and the radiant seat of Arden once all five stand
export const ESTATE_RANKS = ['estate.rank.0', 'estate.rank.1', 'estate.rank.2', 'estate.rank.3'];
// the guests who come up the plain to see the homestead (visitors.js owns them)
export const VISITOR_IDS = ['asel', 'merchant', 'smith', 'grandma', 'burner'];

export const BUILD_TYPES = {
  hut: { id: 'hut', icon: '⌂', radius: 2.9, maxSpread: 1.2, maxSlope: 0.17, placeDist: 6.8, cost: { wood: 8, stone: 4 } },
  bench: { id: 'bench', icon: '⚒', radius: 2.4, maxSpread: 1.05, maxSlope: 0.17, placeDist: 6.2, cost: { wood: 6, stone: 3, iron: 2 } },
  rune: { id: 'rune', icon: '✦', radius: 3.4, maxSpread: 1.35, maxSlope: 0.18, placeDist: 7.6, cost: { stone: 8, mana: 5 } },
  tower: { id: 'tower', icon: '♜', radius: 2.2, maxSpread: 1.1, maxSlope: 0.17, placeDist: 6.0, cost: { wood: 6, stone: 10, iron: 4, mana: 3 } },
  forge: { id: 'forge', icon: '♨', radius: 2.5, maxSpread: 1.15, maxSlope: 0.17, placeDist: 6.4, cost: { stone: 8, iron: 4, wood: 4 } },
};

// what the bench and the forge make: each piece folds into the keeper's numbers
export const STATION_RECIPES = {
  bench: [
    { id: 'ember', nameKey: 'build.rec.ember.name', descKey: 'build.rec.ember.desc', cost: { mana: 2, wood: 2 }, max: 1 },
    { id: 'arrow', nameKey: 'build.rec.arrow.name', descKey: 'build.rec.arrow.desc', cost: { iron: 3, wood: 2 }, max: 1 },
    { id: 'ward', nameKey: 'build.rec.ward.name', descKey: 'build.rec.ward.desc', cost: { stone: 3, mana: 1 }, max: 1 },
  ],
  forge: [
    { id: 'blade', nameKey: 'build.rec.blade.name', descKey: 'build.rec.blade.desc', cost: { iron: 2, stone: 1 }, max: 3 },
    { id: 'bulwark', nameKey: 'build.rec.bulwark.name', descKey: 'build.rec.bulwark.desc', cost: { stone: 3, iron: 1 }, max: 2 },
    { id: 'meteor', nameKey: 'build.rec.meteor.name', descKey: 'build.rec.meteor.desc', cost: { wood: 3, mana: 2 }, max: 2 },
  ],
};

// the rune circle's reach and what standing inside it gives
export const AURA_RADIUS = 7.5;

// ---------------------------------------------------------------- the record
function freshSave() {
  return {
    v: 2,
    site: { x: ESTATE.x, z: ESTATE.z, r: ESTATE.r },
    buildings: [],
    upgrades: { bench: {}, forge: {} },
    seq: 0,
    counters: { built: 0, rests: 0, towerShots: 0 },
    met: {},
    // the estate's own record: whether its ground has been found and inked on
    // the parchment map, which rank it has risen to, and how often guests came
    estate: { discovered: false, inscribed: false, level: 0, since: 0, visits: 0 },
    // who has come up the plain to see it: visits, talks, gifts, the last day
    visitors: {},
  };
}

function freshVisitor() {
  return { visits: 0, talks: 0, gifts: 0, lastVisitAt: 0, lastGiftAt: 0, lastGiftDay: '', lastTalkAt: 0 };
}

export function loadEstate() {
  const out = freshSave();
  try {
    const raw = JSON.parse(localStorage.getItem(ESTATE_STORE) || 'null');
    if (raw && (raw.v === 1 || raw.v === 2)) {
      if (Array.isArray(raw.buildings)) {
        for (const b of raw.buildings) {
          if (!b || !BUILD_TYPES[b.type]) continue;
          if (!Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
          out.buildings.push({
            id: Math.floor(Number(b.id) || out.buildings.length + 1),
            type: b.type, x: b.x, z: b.z, rot: Number(b.rot) || 0, built: b.built !== false,
          });
        }
      }
      if (raw.upgrades && typeof raw.upgrades === 'object') {
        for (const st of ['bench', 'forge']) {
          const src = raw.upgrades[st] || {};
          for (const r of STATION_RECIPES[st]) {
            const n = Math.max(0, Math.min(r.max, Math.floor(Number(src[r.id]) || 0)));
            if (n > 0) out.upgrades[st][r.id] = n;
          }
        }
      }
      out.seq = Math.max(Number(raw.seq) || 0, out.buildings.reduce((m, b) => Math.max(m, b.id), 0));
      if (raw.counters && typeof raw.counters === 'object') {
        out.counters.built = Math.floor(Number(raw.counters.built) || 0);
        out.counters.rests = Math.floor(Number(raw.counters.rests) || 0);
        out.counters.towerShots = Math.floor(Number(raw.counters.towerShots) || 0);
      }
      if (raw.met && typeof raw.met === 'object') out.met = { ...raw.met };
      if (raw.estate && typeof raw.estate === 'object') {
        const e = raw.estate;
        out.estate.discovered = !!e.discovered;
        out.estate.inscribed = !!e.inscribed;
        out.estate.level = Math.max(0, Math.min(ESTATE_RANKS.length - 1, Math.floor(Number(e.level) || 0)));
        out.estate.since = Math.floor(Number(e.since) || 0);
        out.estate.visits = Math.floor(Number(e.visits) || 0);
      }
      if (raw.visitors && typeof raw.visitors === 'object') {
        for (const id of VISITOR_IDS) {
          const src = raw.visitors[id];
          if (!src || typeof src !== 'object') continue;
          const v = freshVisitor();
          v.visits = Math.floor(Number(src.visits) || 0);
          v.talks = Math.floor(Number(src.talks) || 0);
          v.gifts = Math.floor(Number(src.gifts) || 0);
          v.lastVisitAt = Math.floor(Number(src.lastVisitAt) || 0);
          v.lastGiftAt = Math.floor(Number(src.lastGiftAt) || 0);
          v.lastGiftDay = typeof src.lastGiftDay === 'string' ? src.lastGiftDay.slice(0, 16) : '';
          v.lastTalkAt = Math.floor(Number(src.lastTalkAt) || 0);
          out.visitors[id] = v;
        }
      }
    }
  } catch (e) { /* private mode */ }
  return out;
}

// a visitor's own record inside the estate save (created on first use)
export function visitorRecord(save, id) {
  if (!save.visitors) save.visitors = {};
  if (!save.visitors[id]) save.visitors[id] = freshVisitor();
  return save.visitors[id];
}

function persist(state) {
  try { localStorage.setItem(ESTATE_STORE, JSON.stringify(state)); } catch (e) { /* private mode */ }
}

// ---------------------------------------------------------------- textures
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function texOf(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeStoneTex(rng) {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#6d7176';
  g.fillRect(0, 0, 256, 256);
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y0 = (r / rows) * 256, hh = 256 / rows;
    const off = (r % 2) * 0.5;
    for (let i = -1; i < 4; i++) {
      const x0 = (i + off) * (256 / 3);
      const ww = 256 / 3 - 3;
      const shade = 114 + Math.floor(rng() * 34);
      g.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
      g.fillRect(x0 + 2, y0 + 2, ww, hh - 4);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(x0 + 3, y0 + 3, ww, 3);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x0 + 2, y0 + hh - 5, ww, 3);
    }
  }
  for (let i = 0; i < 1900; i++) {
    const x = rng() * 256, y = rng() * 256, a = rng() * 0.11;
    g.fillStyle = rng() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(18,20,24,${a})`;
    g.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  for (let i = 0; i < 38; i++) {
    g.fillStyle = `rgba(${68 + rng() * 28 | 0},${90 + rng() * 34 | 0},${52 + rng() * 20 | 0},${0.07 + rng() * 0.12})`;
    g.beginPath(); g.arc(rng() * 256, rng() * 256, 2 + rng() * 10, 0, 6.3); g.fill();
  }
  return texOf(c);
}

function makePlasterTex(rng) {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#d6cab4';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * 256, y = rng() * 256, a = rng() * 0.10;
    g.fillStyle = rng() < 0.6 ? `rgba(255,250,236,${a})` : `rgba(116,100,78,${a})`;
    g.fillRect(x, y, 1 + rng() * 2, 1 + rng() * 2);
  }
  for (let i = 0; i < 24; i++) {
    const x = rng() * 256, y = rng() * 256;
    g.strokeStyle = 'rgba(146,128,98,0.16)';
    g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 12, y + 10 + rng() * 14); g.stroke();
  }
  return texOf(c);
}

function makeWoodTex(rng) {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#60442b';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 170; i++) {
    const x = rng() * 256;
    g.strokeStyle = `rgba(${28 + rng() * 40 | 0},${18 + rng() * 26 | 0},10,${0.10 + rng() * 0.24})`;
    g.lineWidth = 0.6 + rng() * 2.2;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 2.4, y);
    g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    g.fillStyle = 'rgba(30,20,12,0.5)';
    g.beginPath(); g.ellipse(rng() * 256, rng() * 256, 2 + rng() * 3, 1 + rng() * 2, rng() * 3, 0, 6.3); g.fill();
  }
  return texOf(c);
}

function makeThatchTex(rng) {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#9a8353';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * 256, y = rng() * 256, l = 6 + rng() * 24;
    g.strokeStyle = `rgba(${150 + rng() * 80 | 0},${128 + rng() * 60 | 0},${68 + rng() * 44 | 0},${0.20 + rng() * 0.36})`;
    g.lineWidth = 0.8 + rng() * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 3, y + l); g.stroke();
  }
  // darker bands where the thatch was bound in rows
  for (let y = 30; y < 256; y += 54) {
    g.fillStyle = 'rgba(60,44,22,0.22)';
    g.fillRect(0, y, 256, 4);
    g.fillStyle = 'rgba(230,200,140,0.12)';
    g.fillRect(0, y + 4, 256, 3);
  }
  return texOf(c);
}

function makeTileTex(rng) {
  const c = cv(256, 256), g = c.getContext('2d');
  g.fillStyle = '#4a5058';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, '#30363e');
    gr.addColorStop(0.24, '#565d66');
    gr.addColorStop(0.5, '#6c747e');
    gr.addColorStop(0.78, '#565d66');
    gr.addColorStop(1, '#2b3138');
    g.fillStyle = gr;
    g.fillRect(x, 0, 32, 256);
  }
  for (let y = 0; y < 256; y += 42) {
    g.fillStyle = 'rgba(16,20,24,0.48)';
    g.fillRect(0, y, 256, 3);
    g.fillStyle = 'rgba(190,200,210,0.10)';
    g.fillRect(0, y + 3, 256, 2);
  }
  for (let i = 0; i < 200; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(118,128,106,0.10)' : 'rgba(28,32,36,0.12)';
    g.beginPath(); g.arc(rng() * 256, rng() * 256, 1 + rng() * 4, 0, 6.3); g.fill();
  }
  return texOf(c);
}

// 한지 lattice window: cream paper with a dark wooden grid, reused for the emissive map
function makePaperTex() {
  const c = cv(128, 128), g = c.getContext('2d');
  g.fillStyle = '#f2dca8';
  g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 78);
  gr.addColorStop(0, 'rgba(255,246,210,0.85)');
  gr.addColorStop(0.6, 'rgba(240,200,120,0.15)');
  gr.addColorStop(1, 'rgba(120,84,40,0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(46,32,20,0.9)';
  g.lineWidth = 7;
  for (let i = 0; i <= 128; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  g.lineWidth = 9;
  g.strokeRect(4, 4, 120, 120);
  return texOf(c);
}

// the rune circle the builder draws on the ground (and the rune altar keeps)
function makeRuneCircleTex() {
  const c = cv(512, 512), g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.translate(256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.lineCap = 'round';
  g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 240, 0, 6.283); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 222, 0, 6.283); g.stroke();
  g.bezierCurveTo(-110, 110, 110, 110, 110, -110); g.stroke();
  g.beginPath(); g.arc(0, 0, 148, 0, 6.283); g.stroke();
  g.beginPath(); g.arc(0, 0, 70, 0, 6.283); g.stroke();
  // tick marks around the outer ring
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * 6.283;
    const r1 = i % 4 === 0 ? 210 : 216, r2 = 230;
    g.lineWidth = i % 4 === 0 ? 4 : 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    g.stroke();
  }
  // twelve rune glyphs between the rings
  const rng = mulberry32(44711);
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate((i / 12) * 6.283 + Math.PI / 12);
    g.translate(0, -184);
    g.lineWidth = 4.5;
    for (let k = 0; k < 5; k++) {
      const x1 = (rng() - 0.5) * 30, y1 = (rng() - 0.5) * 34;
      const x2 = (rng() - 0.5) * 30, y2 = (rng() - 0.5) * 34;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    if (i % 2 === 0) { g.beginPath(); g.arc(0, 0, 9, 0, 6.283); g.stroke(); }
    g.restore();
  }
  // the two interlocked triangles and the inner sigil
  g.lineWidth = 4;
  for (const off of [Math.PI / 2, Math.PI / 2 + Math.PI / 3]) {
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = off + (i / 3) * 6.283;
      const x = Math.cos(a) * 112, y = Math.sin(a) * 112;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.stroke();
  }
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    g.moveTo(0, 0); g.lineTo(Math.cos(a) * 66, Math.sin(a) * 66);
  }
  g.stroke();
  g.beginPath(); g.arc(0, 0, 20, 0, 6.283); g.fill();
  const tex = texOf(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// a column of small runes for the standing stones and the tower's slits
function makeRuneStripTex() {
  const c = cv(64, 256), g = c.getContext('2d');
  g.clearRect(0, 0, 64, 256);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.strokeRect(10, 8, 44, 240);
  const rng = mulberry32(90211);
  for (let i = 0; i < 7; i++) {
    const cy = 30 + i * 32;
    g.save();
    g.translate(32, cy);
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo((rng() - 0.5) * 26, (rng() - 0.5) * 22);
      g.lineTo((rng() - 0.5) * 26, (rng() - 0.5) * 22);
      g.stroke();
    }
    g.restore();
  }
  const tex = texOf(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeGlowTex() {
  const c = cv(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBeamTex() {
  const c = cv(32, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 128);
  const tex = texOf(c, false);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}


// ---------------------------------------------------------------- the palette
function makePalette() {
  const rng = mulberry32(20261218);
  const T = {
    stone: makeStoneTex(rng),
    plaster: makePlasterTex(rng),
    wood: makeWoodTex(rng),
    thatch: makeThatchTex(rng),
    tile: makeTileTex(rng),
    paper: makePaperTex(),
    rune: makeRuneCircleTex(),
    runeStrip: makeRuneStripTex(),
    glow: makeGlowTex(),
    beam: makeBeamTex(),
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    stone: std({ map: T.stone, color: 0xb9bdc3, roughness: 0.92, metalness: 0.02 }),
    stoneFlat: std({ map: T.stone, color: 0xa4a8ae, roughness: 0.95, metalness: 0.02 }),
    stoneDark: std({ map: T.stone, color: 0x7f848c, roughness: 0.95, metalness: 0.02 }),
    plaster: std({ map: T.plaster, color: 0xffffff, roughness: 0.93 }),
    wood: std({ map: T.wood, color: 0xffffff, roughness: 0.88 }),
    woodDark: std({ map: T.wood, color: 0x7c6a58, roughness: 0.9 }),
    thatch: std({ map: T.thatch, color: 0xffffff, roughness: 0.96 }),
    tile: std({ map: T.tile, color: 0xc4c9d0, roughness: 0.82, metalness: 0.06 }),
    tileDark: std({ map: T.tile, color: 0x8a8f98, roughness: 0.85, metalness: 0.06 }),
    iron: std({ color: 0x3b4048, roughness: 0.46, metalness: 0.78 }),
    brass: std({ color: 0xb98a42, roughness: 0.34, metalness: 0.85 }),
    clay: std({ color: 0x7c4d35, roughness: 0.82 }),
    cloth: std({ color: 0x8a2f24, roughness: 0.9 }),
    coal: std({ color: 0x1c1a19, roughness: 0.95 }),
    water: std({ color: 0x335e7a, roughness: 0.18, metalness: 0.3, emissive: 0x0a1a2a, emissiveIntensity: 0.35 }),
    paper: std({
      map: T.paper, color: 0xffffff, emissive: 0xffb050, emissiveMap: T.paper,
      emissiveIntensity: 0.12, roughness: 0.9,
    }),
    crystal: std({ color: 0xa79aff, emissive: 0x7a5cff, emissiveIntensity: 1.0, roughness: 0.18, metalness: 0.2, flatShading: true }),
    crystalCyan: std({ color: 0x9be6ff, emissive: 0x45b8ff, emissiveIntensity: 1.1, roughness: 0.18, metalness: 0.2, flatShading: true }),
    coalGlow: std({ color: 0xff9838, emissive: 0xff5a14, emissiveIntensity: 1.5, roughness: 0.6 }),
    runeViolet: std({ color: 0x4a3c7a, emissive: 0x9a7cff, emissiveIntensity: 1.3, roughness: 0.5 }),
    runeCyan: std({ color: 0x2a4a66, emissive: 0x62d0ff, emissiveIntensity: 1.3, roughness: 0.5 }),
    runeGold: std({ color: 0x6a5226, emissive: 0xffc46a, emissiveIntensity: 1.2, roughness: 0.5 }),
  };
  // M7: the estate's five buildings gain the shared PBR relief (stone joints,
  // lime wash, timber grain, thatch straw, giwa tiles, iron, brass, clay, cloth)
  const pbrOf = {
    stone: ['stone', 1.2], stoneFlat: ['stone', 1.2], stoneDark: ['stone', 1.2], plaster: ['plaster', 1],
    wood: ['wood', 1], woodDark: ['wood', 1], thatch: ['thatch', 1], tile: ['tile', 1.15], tileDark: ['tile', 1.15],
    iron: ['metal', 0.85], brass: ['metal', 0.7], clay: ['stone', 0.55], cloth: ['fabric', 1], coal: ['stone', 0.6],
  };
  for (const k of Object.keys(pbrOf)) applyPbr(M[k], pbrOf[k][0], { normal: pbrOf[k][1] });
  for (const k of ['crystal', 'crystalCyan']) {
    applyPbr(M[k], 'crystal', { normal: 1.4, map: false, rough: 0 });
  }
  return { T, M };
}

// ---------------------------------------------------------------- geometry kit
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 12, 9),
  sphereLo: new THREE.SphereGeometry(1, 8, 6),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  torus: new THREE.TorusGeometry(1, 0.14, 6, 16),
  octa: new THREE.OctahedronGeometry(1, 0),
  ico: new THREE.IcosahedronGeometry(1, 0),
};
const CYL_CACHE = new Map();
function cylGeo(rt, rb, h, seg) {
  const k = `${rt.toFixed(3)}|${rb.toFixed(3)}|${h.toFixed(3)}|${seg}`;
  let g = CYL_CACHE.get(k);
  if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); CYL_CACHE.set(k, g); }
  return g;
}
// a jar profile: lathed clay pot, height 1, widest radius 0.5
let JAR_GEO = null;
function jarGeo() {
  if (JAR_GEO) return JAR_GEO;
  const pts = [
    new THREE.Vector2(0.01, 0), new THREE.Vector2(0.26, 0.02), new THREE.Vector2(0.42, 0.2),
    new THREE.Vector2(0.5, 0.5), new THREE.Vector2(0.42, 0.78), new THREE.Vector2(0.26, 0.92),
    new THREE.Vector2(0.33, 1.0), new THREE.Vector2(0.3, 1.02),
  ];
  JAR_GEO = new THREE.LatheGeometry(pts, 12);
  return JAR_GEO;
}

class Parts {
  constructor() {
    this.items = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
  }
  add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.p.set(x, y, z);
    this.s.set(sx, sy, sz);
    this.m.compose(this.p, this.q, this.s);
    this.items.push({ geo, mat, m: this.m.clone() });
    return this;
  }
  box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    return this.add(G.box, mat, x, y, z, rx, ry, rz, w, h, d);
  }
  cyl(rt, rb, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 8) {
    return this.add(cylGeo(rt, rb, h, seg), mat, x, y, z, rx, ry, rz, 1, 1, 1);
  }
  jar(x, y, z, r, h, mat) {
    return this.add(jarGeo(), mat, x, y, z, 0, 0, 0, r * 2, h, r * 2);
  }
  bake() {
    const byMat = new Map();
    for (const it of this.items) {
      if (!byMat.has(it.mat)) byMat.set(it.mat, []);
      byMat.get(it.mat).push(it);
    }
    const group = new THREE.Group();
    for (const [mat, list] of byMat) {
      let vc = 0;
      const geos = list.map((it) => {
        let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
        g.applyMatrix4(it.m);
        vc += g.attributes.position.count;
        return g;
      });
      const pos = new Float32Array(vc * 3);
      const nor = new Float32Array(vc * 3);
      const uv = new Float32Array(vc * 2);
      let o = 0;
      for (const g of geos) {
        const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
        pos.set(p.array, o * 3);
        if (n) nor.set(n.array, o * 3);
        if (u) uv.set(u.array, o * 2);
        o += p.count;
        g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.items.length = 0;
    return group;
  }
}

// a rectangular frustum: top half-sizes (hwt, hdt), bottom (hwb, hdb), height h
function rectFrustum(hwt, hdt, hwb, hdb, h, tileU = 1, tileV = 1) {
  const geo = new THREE.CylinderGeometry(Math.SQRT2, Math.SQRT2, h, 4, 1);
  geo.rotateY(Math.PI / 4);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0.0001) { p.setX(i, p.getX(i) * hwt); p.setZ(i, p.getZ(i) * hdt); }
    else if (y < -0.0001) { p.setX(i, p.getX(i) * hwb); p.setZ(i, p.getZ(i) * hdb); }
    else { p.setX(i, p.getX(i) * (hwt + hwb) * 0.5); p.setZ(i, p.getZ(i) * (hdt + hdb) * 0.5); }
  }
  const u = geo.getAttribute('uv');
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * tileU, u.getY(i) * tileV);
  geo.computeVertexNormals();
  return geo;
}

// a thatched heap: main frustum, an eave skirt, ridge roll and straw bands
function thatchRoof(w, d, h, M) {
  const g = new THREE.Group();
  const main = new THREE.Mesh(rectFrustum(0.42, 0.42, w * 0.53, d * 0.53, h, 1, 1.4), M.thatch);
  main.position.y = 0.18 + h / 2;
  main.castShadow = true; main.receiveShadow = true;
  g.add(main);
  const skirt = new THREE.Mesh(rectFrustum(w * 0.50, d * 0.50, w * 0.56, d * 0.56, 0.46, 1, 0.8), M.thatch);
  skirt.position.y = 0.0;
  skirt.castShadow = true;
  g.add(skirt);
  const p = new Parts();
  // dark eave under-line
  p.box(w * 0.93, 0.12, d * 0.93, M.woodDark, 0, 0.14, 0);
  // ridge roll with rope bands and a crossed straw cap
  p.cyl(0.22, 0.24, Math.min(w, d) * 0.42, M.thatch, 0, 0.18 + h + 0.05, 0, 0, 0, Math.PI / 2, 10);
  for (const x of [-0.3, 0, 0.3]) p.box(0.09, 0.5, 0.56, M.woodDark, x, 0.18 + h + 0.05, 0, 0, 0, 0);
  p.box(1.25, 0.13, 0.16, M.thatch, 0, 0.18 + h + 0.34, 0, 0, 0, 0.5);
  p.box(1.25, 0.13, 0.16, M.thatch, 0, 0.18 + h + 0.34, 0, 0, 0, -0.5);
  // a little smoke-hat on the crown
  p.cyl(0.05, 0.34, 0.34, M.thatch, 0, 0.18 + h + 0.52, 0, 0, 0, 0, 8);
  // straw fringe tucked along the eave line
  for (let i = 0; i < 9; i++) {
    const t2 = (i / 8) * 2 - 1;
    p.box(0.36, 0.15, 0.12, M.thatch, t2 * w * 0.42, -0.09, d * 0.535, 0, 0, (i % 2 ? 0.10 : -0.08));
    p.box(0.36, 0.15, 0.12, M.thatch, t2 * w * 0.42, -0.09, -d * 0.535, 0, 0, (i % 2 ? -0.10 : 0.08));
  }
  g.add(p.bake());
  return g;
}

// a tiled giwa roof with a sagging slope and lifted corners, plus a ridge
function giwaRoof(w, d, rise, o = {}) {
  const mat = o.mat, lift = o.lift !== undefined ? o.lift : 0.5;
  const nx = 8, nz = 8;
  const pos = [], uvs = [];
  const at = (x, z) => {
    const zn = Math.abs(z) / (d / 2);
    let y = rise * Math.pow(1 - Math.min(1, zn), 1.35);
    y += lift * Math.pow(Math.min(1, Math.abs(x) / (w / 2)), 3.2) * Math.pow(zn, 2.4);
    return { x, y, z };
  };
  const uvOf = (p) => [(p.x / w + 0.5) * (w / 2.6), (Math.abs(p.z) / (d / 2)) * (d / 2.4)];
  for (let j = 0; j < nz; j++) {
    const z0 = -d / 2 + (j / nz) * d, z1 = -d / 2 + ((j + 1) / nz) * d;
    for (let i = 0; i < nx; i++) {
      const x0 = -w / 2 + (i / nx) * w, x1 = -w / 2 + ((i + 1) / nx) * w;
      const a = at(x0, z0), b = at(x1, z0), c = at(x1, z1), e = at(x0, z1);
      for (const p of [a, c, b, a, e, c]) {
        pos.push(p.x, p.y, p.z);
        const uv = uvOf(p);
        uvs.push(uv[0], uv[1]);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const slab = new THREE.Mesh(geo, mat);
  slab.castShadow = true; slab.receiveShadow = true;
  const under = new THREE.Mesh(geo.clone(), o.underMat || mat);
  under.position.y = -0.13;
  under.scale.multiplyScalar(0.993);
  under.receiveShadow = true;
  const g = new THREE.Group();
  g.add(slab, under);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.28, 0.34), o.ridgeMat || mat);
  ridge.position.y = rise + 0.12;
  ridge.castShadow = true;
  g.add(ridge);
  for (const sx of [-1, 1]) {
    const orn = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.26, 8), o.ridgeMat || mat);
    orn.rotation.z = Math.PI / 2;
    orn.position.set(sx * w * 0.49, rise + 0.19, 0);
    orn.castShadow = true;
    g.add(orn);
  }
  return g;
}

function glowSprite(tex, color, scale, opacity = 0.8) {
  const m = new THREE.SpriteMaterial({
    map: tex, color, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, opacity,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

// ================================================================ builders
// Each builder returns { stages:[g0,g1,g2,g3], blockers:[{x,z,r,h}], light, anim }
// local +Z is the front (door, hearth, the side the keeper approaches from).

function buildHut(pal) {
  const { M } = pal;
  const S = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  const base = 0.52, wallH = 2.25;
  // ---- stage 0: stone plinth and front step
  {
    const p = new Parts();
    p.box(5.4, 0.95, 4.4, M.stoneFlat, 0, 0.06, 0);        // -0.415 .. 0.535, sunk into the slope
    p.box(5.65, 0.16, 4.65, M.stoneDark, 0, 0.46, 0);
    p.box(1.9, 0.3, 0.7, M.stoneFlat, 0, 0.1, 2.62);
    p.box(2.3, 0.34, 0.5, M.stoneDark, 0, 0.03, 2.98);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.6, 0.5, 0.6, M.stoneDark, sx * 2.45, 0.34, sz * 1.95);
    // a few footpath slabs to the step
    for (let i = 0; i < 3; i++) p.box(0.9 - i * 0.1, 0.1, 0.55, M.stoneFlat, (i % 2 ? 0.25 : -0.2), 0.03 - i * 0.015, 3.7 + i * 0.7);
    S[0].add(p.bake());
  }
  // ---- stage 1: posts, plaster walls, door and paper windows
  {
    const p = new Parts();
    for (const x of [-2.3, -0.62, 0.62, 2.3]) {
      for (const z of [-1.86, 1.86]) p.cyl(0.12, 0.16, wallH, M.wood, x, base + wallH / 2, z, 0, 0, 0, 8);
    }
    // sill and lintel timbers
    for (const z of [-1.86, 1.86]) {
      p.box(4.95, 0.2, 0.24, M.woodDark, 0, base + 0.12, z);
      p.box(5.05, 0.24, 0.28, M.woodDark, 0, base + wallH - 0.1, z);
    }
    for (const x of [-2.32, 2.32]) {
      p.box(0.22, 0.18, 3.95, M.woodDark, x, base + 0.12, 0);
      p.box(0.26, 0.24, 4.0, M.woodDark, x, base + wallH - 0.1, 0);
    }
    // back and side plaster
    p.box(4.5, wallH - 0.34, 0.16, M.plaster, 0, base + wallH / 2, -1.85);
    for (const sx of [-1, 1]) {
      p.box(0.16, wallH - 0.34, 3.58, M.plaster, sx * 2.3, base + wallH / 2, 0);
      // wainscot boards along the base
      p.box(0.18, 0.42, 3.62, M.woodDark, sx * 2.31, base + 0.38, 0);
    }
    // front bays either side of the door: plaster, wainscot, lattice paper window
    for (const sx of [-1, 1]) {
      p.box(1.42, wallH - 0.3, 0.15, M.plaster, sx * 1.46, base + wallH / 2, 1.85);
      p.box(1.5, 0.42, 0.19, M.woodDark, sx * 1.46, base + 0.38, 1.86);
      p.box(0.74, 0.8, 0.06, M.paper, sx * 1.46, base + 1.52, 1.925);
      for (let k = -1; k <= 1; k++) p.box(0.05, 0.86, 0.085, M.woodDark, sx * 1.46 + k * 0.21, base + 1.52, 1.955);
      for (let k = -2; k <= 2; k++) p.box(0.8, 0.045, 0.085, M.woodDark, sx * 1.46, base + 1.52 + k * 0.19, 1.955);
      p.box(0.9, 0.1, 0.14, M.wood, sx * 1.46, base + 1.98, 1.94);
      p.box(0.9, 0.12, 0.18, M.wood, sx * 1.46, base + 1.06, 1.93);
    }
    p.box(1.12, 0.5, 0.15, M.plaster, 0, base + wallH - 0.36, 1.85);
    // the door: planks, iron straps, brass ring
    p.box(1.08, 1.86, 0.1, M.woodDark, 0, base + 0.98, 1.9);
    for (let k = -1; k <= 1; k++) p.box(0.32, 1.8, 0.05, M.wood, k * 0.34, base + 0.98, 1.965);
    for (const y of [0.5, 1.45]) p.box(1.0, 0.09, 0.06, M.iron, 0, base + y, 1.99);
    p.cyl(0.055, 0.055, 0.06, M.brass, 0.34, base + 1.02, 2.02, Math.PI / 2, 0, 0, 10);
    p.box(0.16, 1.95, 0.24, M.wood, -0.6, base + 1.0, 1.9);
    p.box(0.16, 1.95, 0.24, M.wood, 0.6, base + 1.0, 1.9);
    p.box(1.42, 0.18, 0.28, M.woodDark, 0, base + 2.02, 1.9);
    // side windows
    for (const sx of [-1, 1]) {
      p.box(0.06, 0.66, 0.88, M.paper, sx * 2.39, base + 1.56, 0.2);
      for (let k = -1; k <= 1; k++) p.box(0.08, 0.72, 0.045, M.woodDark, sx * 2.42, base + 1.56, 0.2 + k * 0.23);
      for (let k = -2; k <= 2; k++) p.box(0.08, 0.045, 0.92, M.woodDark, sx * 2.42, base + 1.56 + k * 0.16, 0.2);
      p.box(0.1, 0.1, 1.0, M.wood, sx * 2.42, base + 1.94, 0.2);
      p.box(0.1, 0.12, 1.0, M.wood, sx * 2.42, base + 1.18, 0.2);
    }
    S[1].add(p.bake());
  }
  // ---- stage 2: thatched roof and rafters
  {
    const roof = thatchRoof(6.0, 4.7, 2.0, M);
    roof.position.y = base + wallH - 0.44;
    S[2].add(roof);
    const p = new Parts();
    for (let i = 0; i < 9; i++) {
      const x = -2.6 + i * 0.65;
      for (const sz of [-1, 1]) {
        p.add(G.cyl6, M.woodDark, x, base + wallH - 0.02, sz * 2.0, sz * (Math.PI / 2 - 0.16), 0, 0, 0.055, 0.86, 0.055);
      }
    }
    S[2].add(p.bake());
  }
  // ---- stage 3: jars, firewood, bench, lantern post
  {
    const p = new Parts();
    p.jar(2.85, 0.16, 1.05, 0.34, 0.78, M.clay);
    p.jar(3.35, 0.16, 0.35, 0.28, 0.62, M.clay);
    p.jar(2.6, 0.16, 0.15, 0.24, 0.52, M.clay);
    // firewood stack under the side eave
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
      p.cyl(0.11, 0.11, 1.25, M.wood, -2.95, 0.14 + r * 0.2 + 0.11, 0.15 + i * 0.24 + r * 0.12, Math.PI / 2, 0, 0, 7);
    }
    // a low bench by the door and a water bucket
    p.box(1.25, 0.09, 0.38, M.wood, 1.65, 0.62, 2.9);
    for (const sx of [-1, 1]) p.box(0.12, 0.42, 0.3, M.woodDark, 1.65 + sx * 0.46, 0.36, 2.9);
    p.cyl(0.2, 0.17, 0.34, M.woodDark, -1.25, 0.4, 2.75, 0, 0, 0, 10);
    // lantern post
    p.cyl(0.075, 0.09, 2.2, M.woodDark, 1.55, 1.1, 2.72, 0, 0, 0, 7);
    p.box(0.55, 0.08, 0.08, M.woodDark, 1.33, 2.16, 2.72);
    p.box(0.26, 0.36, 0.26, M.paper, 1.08, 1.95, 2.72);
    p.box(0.3, 0.05, 0.3, M.woodDark, 1.08, 2.15, 2.72);
    p.box(0.3, 0.05, 0.3, M.woodDark, 1.08, 1.76, 2.72);
    S[3].add(p.bake());
  }
  return {
    stages: S,
    blockers: [{ x: 0, z: 0, r: 2.55, h: 5 }],
    light: { x: 0.4, y: 1.75, z: 2.3, color: 0xffb060, dist: 14, power: 5.5, day: 0.12 },
    anim: { id: 'hut' },
  };
}

function buildBench(pal) {
  const { M } = pal;
  const S = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  const base = 0.26;
  // ---- stage 0
  {
    const p = new Parts();
    p.box(4.0, 0.62, 3.2, M.stoneFlat, 0, -0.02, 0);   // sunk base -0.33..0.29
    p.box(4.25, 0.12, 3.45, M.stoneDark, 0, 0.2, 0);
    p.box(1.8, 0.14, 0.8, M.stoneFlat, 0, 0.02, 2.15);
    S[0].add(p.bake());
  }
  // ---- stage 1: four posts, beams, bench and tool board
  {
    const p = new Parts();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      p.box(0.18, 2.36, 0.18, M.wood, sx * 1.72, base + 1.18, sz * 1.28);
      p.box(0.3, 0.16, 0.3, M.stoneDark, sx * 1.72, base + 0.06, sz * 1.28);
    }
    for (const sz of [-1, 1]) p.box(3.7, 0.18, 0.2, M.woodDark, 0, base + 2.34, sz * 1.28);
    for (const sx of [-1, 1]) p.box(0.2, 0.18, 2.75, M.woodDark, sx * 1.72, base + 2.34, 0);
    // diagonal braces
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      p.box(0.1, 0.72, 0.1, M.woodDark, sx * 1.72, base + 2.05, sz * 1.05, sz * 0.62, 0, 0);
    }
    // the workbench: thick top, legs, lower shelf
    p.box(2.3, 0.14, 0.88, M.wood, 0, base + 0.92, -0.5);
    p.box(2.36, 0.07, 0.94, M.woodDark, 0, base + 0.83, -0.5);
    for (const sx of [-1, 1]) for (const sz of [-0.82, -0.18]) p.box(0.13, 0.84, 0.13, M.woodDark, sx * 1.02, base + 0.42, sz);
    p.box(2.05, 0.08, 0.72, M.wood, 0, base + 0.36, -0.5);
    // iron vise at the left front corner
    p.box(0.22, 0.18, 0.2, M.iron, -0.95, base + 1.08, -0.22);
    p.cyl(0.035, 0.035, 0.5, M.iron, -0.95, base + 1.12, -0.1, Math.PI / 2, 0, 0, 6);
    p.box(0.4, 0.06, 0.06, M.iron, -0.95, base + 1.12, 0.14);
    // tool board at the back
    p.box(2.35, 1.05, 0.09, M.woodDark, 0, base + 1.72, -1.28);
    p.box(2.45, 0.1, 0.14, M.wood, 0, base + 2.24, -1.28);
    // tools hung on the board: hammer, saw, three chisels, tongs
    p.box(0.06, 0.5, 0.05, M.wood, -0.85, base + 1.78, -1.21);
    p.box(0.28, 0.12, 0.09, M.iron, -0.85, base + 2.02, -1.21);
    p.box(0.62, 0.18, 0.03, M.iron, -0.28, base + 1.86, -1.21, 0, 0, -0.2);
    p.box(0.1, 0.24, 0.09, M.wood, -0.02, base + 1.94, -1.21);
    for (let i = 0; i < 3; i++) {
      p.box(0.05, 0.42, 0.05, M.iron, 0.38 + i * 0.17, base + 1.8, -1.21);
      p.box(0.08, 0.14, 0.07, M.woodDark, 0.38 + i * 0.17, base + 2.0, -1.21);
    }
    p.box(0.06, 0.56, 0.05, M.iron, 1.0, base + 1.78, -1.21, 0, 0, 0.12);
    S[1].add(p.bake());
  }
  // ---- stage 2: tiled roof with lifted corners
  {
    const roof = giwaRoof(4.5, 3.6, 1.15, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.34 });
    roof.position.y = base + 2.38;
    S[2].add(roof);
    const p = new Parts();
    for (let i = 0; i < 7; i++) {
      const x = -1.95 + i * 0.65;
      for (const sz of [-1, 1]) p.add(G.cyl6, M.woodDark, x, base + 2.34, sz * 1.82, sz * (Math.PI / 2 - 0.2), 0, 0, 0.05, 0.9, 0.05);
    }
    S[2].add(p.bake());
  }
  // ---- stage 3: grindstone, tools on the bench, planks, lantern, jars
  {
    const p = new Parts();
    // grindstone wheel on a timber frame
    p.cyl(0.46, 0.46, 0.17, M.stoneFlat, 1.45, base + 0.78, 0.9, 0, 0, Math.PI / 2, 14);
    p.box(0.16, 0.66, 0.5, M.woodDark, 1.45, base + 0.36, 0.9);
    p.box(0.5, 0.1, 0.66, M.woodDark, 1.45, base + 0.05, 0.9);
    p.cyl(0.03, 0.03, 0.6, M.iron, 1.45, base + 0.78, 0.9, 0, 0, Math.PI / 2, 6);
    // tools on the bench: mallet, block of wood, shavings, oil jar
    p.box(0.34, 0.12, 0.14, M.wood, 0.35, base + 1.07, -0.42, 0, 0.3, 0);
    p.box(0.1, 0.36, 0.1, M.woodDark, 0.35, base + 1.22, -0.42, 0, 0.3, 0);
    p.box(0.5, 0.2, 0.34, M.wood, 0.75, base + 1.1, -0.62);
    p.box(0.24, 0.07, 0.12, M.wood, -0.2, base + 1.05, -0.35, 0, 0.8, 0);
    p.jar(0.95, base + 0.99, -0.25, 0.11, 0.22, M.clay);
    // planks leaning on the right post and a basket
    for (let i = 0; i < 3; i++) p.box(0.26, 1.7, 0.07, M.wood, -1.86 - i * 0.02, base + 0.85, 0.1 + i * 0.26, 0, 0, -0.12);
    p.cyl(0.3, 0.24, 0.42, M.woodDark, -1.35, base + 0.22, 1.15, 0, 0, 0, 10);
    // hanging lantern at the front beam
    p.box(0.04, 0.3, 0.04, M.iron, 0, base + 2.2, 1.28);
    p.box(0.28, 0.36, 0.28, M.paper, 0, base + 1.86, 1.28);
    p.box(0.32, 0.05, 0.32, M.woodDark, 0, base + 2.06, 1.28);
    p.box(0.32, 0.05, 0.32, M.woodDark, 0, base + 1.66, 1.28);
    S[3].add(p.bake());
  }
  return {
    stages: S,
    blockers: [{ x: 0, z: -0.25, r: 1.55, h: 5 }, { x: 1.45, z: 0.9, r: 0.5, h: 2 }],
    light: { x: 0, y: 2.0, z: 1.3, color: 0xffc070, dist: 12, power: 4.5, day: 0.1 },
    anim: { id: 'bench' },
  };
}

function buildRune(pal) {
  const { M, T } = pal;
  const S = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  // ---- stage 0: the two-step round dais of stone
  {
    const p = new Parts();
    p.cyl(3.95, 4.1, 0.52, M.stoneDark, 0, -0.14, 0, 0, 0, 0, 24);   // -0.4..0.12
    p.cyl(3.25, 3.4, 0.32, M.stoneFlat, 0, 0.24, 0, 0, 0, 0, 24);    // 0.08..0.4
    p.cyl(2.35, 2.5, 0.2, M.stone, 0, 0.42, 0, 0, 0, 0, 24);
    // eight radial slabs on the outer ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      p.box(0.9, 0.1, 0.72, M.stone, Math.cos(a) * 3.55, 0.14, Math.sin(a) * 3.55, 0, -a, 0);
    }
    S[0].add(p.bake());
  }
  // ---- stage 1: pedestal and six rune obelisks
  {
    const p = new Parts();
    // central octagonal pedestal
    p.cyl(0.86, 1.0, 0.92, M.stoneDark, 0, 0.92, 0, 0, 0.39, 0, 8);
    p.cyl(1.05, 0.95, 0.16, M.stoneFlat, 0, 1.46, 0, 0, 0.39, 0, 8);
    p.cyl(0.7, 0.78, 0.14, M.stone, 0, 1.6, 0, 0, 0.39, 0, 8);
    // a brass ring set into the pedestal top
    p.add(G.torus, M.brass, 0, 1.68, 0, Math.PI / 2, 0, 0, 0.46, 0.46, 0.46);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + Math.PI / 6;
      const x = Math.cos(a) * 3.05, z = Math.sin(a) * 3.05;
      const tilt = 0.07;
      p.box(0.52, 0.22, 0.46, M.stoneDark, x, 0.46, z, 0, -a, 0);
      p.box(0.42, 1.75, 0.36, M.stone, x, 1.4, z, 0, -a, 0);
      // pyramid capstone
      p.add(G.cone4, M.stoneFlat, x, 2.42, z, 0, -a + Math.PI / 4, 0, 0.36, 0.36, 0.36);
      void tilt;
    }
    S[1].add(p.bake());
  }
  // ---- stage 2: floating crystal, orbit shards and the glowing rings
  {
    const p = new Parts();
    p.add(G.octa, M.brass, 0, 1.78, 0, 0, 0.4, 0, 0.62, 0.12, 0.62);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283;
      p.box(0.08, 0.62, 0.08, M.brass, Math.cos(a) * 0.52, 2.05, Math.sin(a) * 0.52, Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2);
    }
    S[2].add(p.bake());
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), M.crystal);
    crystal.scale.set(0.9, 1.85, 0.9);
    crystal.position.y = 2.75;
    crystal.castShadow = true;
    S[2].add(crystal);
    const shards = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), M.crystalCyan);
      s.scale.set(0.8, 1.5, 0.8);
      s.position.set(Math.cos(i * 2.1) * 1.05, 2.2 + i * 0.35, Math.sin(i * 2.1) * 1.05);
      S[2].add(s);
      shards.push(s);
    }
    // ground rune rings: two additive discs that turn against each other
    const ringMat = new THREE.MeshBasicMaterial({
      map: T.rune, color: 0xb49cff, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, opacity: 0.82, side: THREE.DoubleSide, toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.535;
    ring.scale.setScalar(6.9);
    S[2].add(ring);
    const ringMat2 = ringMat.clone();
    ringMat2.color.setHex(0x86d8ff); ringMat2.opacity = 0.55;
    const ring2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat2);
    ring2.rotation.x = -Math.PI / 2;
    ring2.rotation.z = 0.7;
    ring2.position.y = 0.545;
    ring2.scale.setScalar(3.4);
    S[2].add(ring2);
    S[2].userData.anim = { crystal, shards, ring, ringMat, ring2, ringMat2, crystalY: 2.75 };
  }
  // ---- stage 3: the runes on the obelisks and the glow
  {
    const p = new Parts();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + Math.PI / 6;
      const x = Math.cos(a) * 3.05, z = Math.sin(a) * 3.05;
      // rune strip on the inward face (a thin glowing box, readable from the dais)
      const rx = Math.cos(a) * 0.20, rz = Math.sin(a) * 0.20;
      p.box(0.16, 1.05, 0.06, M.runeViolet, x - rx, 1.5, z - rz, 0, -a + Math.PI / 2, 0);
      p.box(0.1, 0.14, 0.1, M.runeCyan, x, 2.72, z);
    }
    // rune band around the pedestal
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      p.box(0.12, 0.2, 0.05, M.runeCyan, Math.cos(a) * 0.93, 1.05, Math.sin(a) * 0.93, 0, -a, 0);
    }
    S[3].add(p.bake());
    const glow = glowSprite(T.glow, 0x9a80ff, 4.2, 0.7);
    glow.position.y = 2.75;
    S[3].add(glow);
    const glowC = glowSprite(T.glow, 0x7fd8ff, 2.2, 0.55);
    glowC.position.y = 1.8;
    S[3].add(glowC);
    S[3].userData.glow = glow;
  }
  const cr = { x: 0, z: 0, r: 1.25, h: 6 };
  const blockers = [cr];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + Math.PI / 6;
    blockers.push({ x: Math.cos(a) * 3.05, z: Math.sin(a) * 3.05, r: 0.36, h: 3 });
  }
  return {
    stages: S,
    blockers,
    light: { x: 0, y: 2.6, z: 0, color: 0xa48cff, dist: 17, power: 7.5, day: 0.5 },
    anim: { id: 'rune' },
  };
}

function buildTower(pal) {
  const { M, T } = pal;
  const S = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  // ---- stage 0: stone plinth and steps
  {
    const p = new Parts();
    p.box(3.9, 0.95, 3.9, M.stoneFlat, 0, 0.02, 0);     // -0.45..0.5
    p.box(4.15, 0.14, 4.15, M.stoneDark, 0, 0.44, 0);
    p.box(1.5, 0.24, 0.7, M.stoneFlat, 0, 0.1, 2.3);
    p.box(1.8, 0.3, 0.45, M.stoneDark, 0, 0.02, 2.72);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.62, 0.55, 0.62, M.stoneDark, sx * 1.75, 0.32, sz * 1.75);
    S[0].add(p.bake());
  }
  // ---- stage 1: lower and middle tiers (tapering stone shaft), door, gallery deck
  {
    const p = new Parts();
    // lower tier: 2.5 × 2.5 from y 0.5 to 3.5
    p.box(2.56, 3.0, 2.56, M.stone, 0, 2.0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.42, 3.05, 0.42, M.stoneDark, sx * 1.22, 2.0, sz * 1.22);
    p.box(2.95, 0.22, 2.95, M.stoneFlat, 0, 3.52, 0);
    // front door: timber arch
    p.box(0.92, 1.5, 0.14, M.woodDark, 0, 1.28, 1.30);
    p.box(0.8, 1.38, 0.07, M.wood, 0, 1.26, 1.36);
    p.box(0.07, 1.38, 0.09, M.woodDark, 0, 1.26, 1.40);
    p.box(1.25, 0.24, 0.28, M.stoneDark, 0, 2.12, 1.30);
    p.cyl(0.05, 0.05, 0.06, M.brass, 0.26, 1.2, 1.42, Math.PI / 2, 0, 0, 8);
    // middle tier: 1.98 × 1.98 from y 3.63 to 5.9
    p.box(2.0, 2.3, 2.0, M.stone, 0, 4.78, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.34, 2.32, 0.34, M.stoneDark, sx * 0.94, 4.78, sz * 0.94);
    // timber gallery deck under the lantern house
    p.box(3.0, 0.18, 3.0, M.woodDark, 0, 6.02, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.12, 0.72, 0.12, M.wood, sx * 1.36, 6.36, sz * 1.36);
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      p.box(2.8, 0.09, 0.1, M.wood, 0, 6.66, a * 1.36);
      p.box(0.1, 0.09, 2.8, M.wood, b * 1.36, 6.66, 0);
    }
    for (const sx of [-1, 0, 1]) { p.box(0.08, 0.62, 0.08, M.wood, sx * 1.34, 6.36, 1.36); p.box(0.08, 0.62, 0.08, M.wood, sx * 1.34, 6.36, -1.36); }
    // corner brackets holding the gallery
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.12, 0.8, 0.12, M.woodDark, sx * 1.02, 5.72, sz * 1.02, sz * 0.55, 0, -sx * 0.55);
    // ladder up the right side of the lower tier
    for (let i = 0; i < 6; i++) p.box(0.5, 0.07, 0.07, M.wood, 1.32, 0.95 + i * 0.46, 0.35, 0, 0, 0);
    p.box(0.07, 2.9, 0.07, M.woodDark, 1.32, 2.0, 0.08, 0, 0, 0.04);
    p.box(0.07, 2.9, 0.07, M.woodDark, 1.32, 2.0, 0.62, 0, 0, 0.04);
    S[1].add(p.bake());
  }
  // ---- stage 2: lantern house, tiled roof, finial and banner
  {
    const p = new Parts();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(0.3, 1.2, 0.3, M.stoneDark, sx * 0.68, 6.72, sz * 0.68);
    p.box(1.86, 0.16, 1.86, M.stone, 0, 7.33, 0);
    // banner hanging from the gallery rail
    p.box(0.06, 1.35, 0.46, M.cloth, 1.52, 5.4, 0.52);
    p.box(0.07, 0.12, 0.5, M.brass, 1.52, 6.06, 0.52);
    S[2].add(p.bake());
    const roof = giwaRoof(3.25, 3.25, 1.55, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.56 });
    roof.position.y = 7.4;
    S[2].add(roof);
    const fin = new Parts();
    fin.cyl(0.06, 0.12, 1.1, M.brass, 0, 9.5, 0, 0, 0, 0, 8);
    fin.add(G.sphere, M.brass, 0, 9.0, 0, 0, 0, 0, 0.2, 0.2, 0.2);
    fin.add(G.torus, M.brass, 0, 9.32, 0, Math.PI / 2, 0, 0, 0.2, 0.2, 0.2);
    fin.add(G.torus, M.brass, 0, 9.55, 0, Math.PI / 2, 0, 0, 0.14, 0.14, 0.14);
    S[2].add(fin.bake());
  }
  // ---- stage 3: the rune orb, cage, slits, beacon beam
  {
    const p = new Parts();
    // arrow slits glowing with rune light, four faces of each tier
    for (const [x, z, ry] of [[0, 1.295, 0], [0, -1.295, 0], [1.295, 0, Math.PI / 2], [-1.295, 0, Math.PI / 2]]) {
      p.box(0.1, 0.62, 0.05, M.runeCyan, x, 1.9, z, 0, ry, 0);
    }
    for (const [x, z, ry] of [[0, 1.015, 0], [0, -1.015, 0], [1.015, 0, Math.PI / 2], [-1.015, 0, Math.PI / 2]]) {
      p.box(0.08, 0.5, 0.05, M.runeCyan, x, 4.6, z, 0, ry, 0);
    }
    // brass cage around the orb
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      p.box(0.05, 0.9, 0.05, M.brass, Math.cos(a) * 0.34, 6.85, Math.sin(a) * 0.34);
    }
    p.add(G.torus, M.brass, 0, 7.18, 0, Math.PI / 2, 0, 0, 0.36, 0.36, 0.36);
    S[3].add(p.bake());
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), M.crystalCyan);
    orb.position.y = 6.88;
    S[3].add(orb);
    const glow = glowSprite(T.glow, 0x86dcff, 3.2, 0.75);
    glow.position.y = 6.88;
    S[3].add(glow);
    // the beacon beam rising into the sky
    const beamMat = new THREE.MeshBasicMaterial({
      map: T.beam, color: 0x86dcff, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, opacity: 0.25, toneMapped: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.16, 28, 14, 1, true), beamMat);
    beam.position.y = 6.9 + 14;
    S[3].add(beam);
    S[3].userData.anim = { orb, glow, beam, beamMat };
  }
  return {
    stages: S,
    blockers: [{ x: 0, z: 0, r: 2.1, h: 10 }],
    light: { x: 0, y: 6.88, z: 0, color: 0x8fdcff, dist: 22, power: 9, day: 0.35 },
    anim: { id: 'tower' },
  };
}

function buildForge(pal) {
  const { M } = pal;
  const S = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  // ---- stage 0: stone base
  {
    const p = new Parts();
    p.box(4.1, 0.72, 3.3, M.stoneFlat, 0, -0.02, 0);    // -0.38..0.34
    p.box(4.35, 0.12, 3.55, M.stoneDark, 0, 0.28, 0);
    p.box(1.9, 0.14, 0.85, M.stoneFlat, 0, 0.04, 2.15);
    S[0].add(p.bake());
  }
  const base = 0.34;
  // ---- stage 1: furnace block, fire mouth, arch lintel
  {
    const p = new Parts();
    p.box(2.1, 2.0, 1.75, M.stone, -0.55, base + 1.0, -0.35);      // 0.34..2.34
    for (const sx of [-1, 1]) p.box(0.34, 2.05, 0.34, M.stoneDark, -0.55 + sx * 1.02, base + 1.02, 0.45);
    p.box(2.35, 0.2, 2.0, M.stoneDark, -0.55, base + 2.06, -0.35);
    // the fire mouth: recessed dark throat, glowing coals, arch
    p.box(1.0, 0.95, 0.3, M.coal, -0.55, base + 0.78, 0.52);
    p.box(0.86, 0.16, 0.34, M.coalGlow, -0.55, base + 0.42, 0.62);
    p.box(0.72, 0.16, 0.3, M.coalGlow, -0.55, base + 0.7, 0.56);
    p.box(1.24, 0.26, 0.32, M.stoneDark, -0.55, base + 1.32, 0.56);
    p.box(0.24, 0.75, 0.3, M.stoneDark, -1.05, base + 0.95, 0.56);
    p.box(0.24, 0.75, 0.3, M.stoneDark, -0.05, base + 0.95, 0.56);
    // side oven mouth (a second, smaller glowing arch on the right face)
    p.box(0.3, 0.6, 0.66, M.coal, 0.52, base + 0.72, -0.2);
    p.box(0.12, 0.42, 0.5, M.coalGlow, 0.62, base + 0.56, -0.2);
    S[1].add(p.bake());
  }
  // ---- stage 2: hood and chimney
  {
    const p = new Parts();
    p.box(1.5, 0.7, 1.2, M.stoneDark, -0.55, base + 2.5, -0.3);
    p.add(G.cone4, M.stoneDark, -0.55, base + 3.1, -0.3, 0, Math.PI / 4, 0, 1.1, 0.6, 0.9);
    p.box(0.82, 1.8, 0.82, M.stone, -0.55, base + 4.2, -0.3);      // 3.64..5.44
    p.box(1.0, 0.16, 1.0, M.tileDark, -0.55, base + 5.18, -0.3);
    p.cyl(0.2, 0.26, 0.28, M.stoneDark, -0.55, base + 5.36, -0.3, 0, 0, 0, 8);
    S[2].add(p.bake());
  }
  // ---- stage 3: anvil, stump, trough, tools, coal heap
  {
    const p = new Parts();
    // stump and anvil
    p.cyl(0.3, 0.36, 0.5, M.woodDark, 1.25, base + 0.24, 0.55, 0, 0, 0, 9);
    p.box(0.54, 0.12, 0.34, M.iron, 1.25, base + 0.55, 0.55);
    p.box(0.28, 0.22, 0.22, M.iron, 1.25, base + 0.72, 0.55);
    p.box(0.78, 0.15, 0.3, M.iron, 1.25, base + 0.9, 0.55);
    p.add(G.cone4, M.iron, 1.72, base + 0.9, 0.55, 0, 0, Math.PI / 2, 0.14, 0.42, 0.14);
    p.box(0.12, 0.3, 0.12, M.woodDark, 1.25, base + 1.16, 0.55);
    // quench trough
    p.box(1.1, 0.42, 0.5, M.woodDark, 1.25, base + 0.28, -0.6);
    p.box(0.94, 0.06, 0.34, M.water, 1.25, base + 0.46, -0.6);
    p.box(1.2, 0.09, 0.58, M.wood, 1.25, base + 0.48, -0.6);
    // coal heap beside the furnace
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      p.add(G.ico, M.coal, 0.95 + Math.cos(a) * 0.28, base + 0.12 + (i % 2) * 0.12, 0.95 + Math.sin(a) * 0.24, i, a, i * 0.7, 0.2, 0.17, 0.2);
    }
    // tool rack on the left flank: tongs and hammers hanging from a bar
    p.box(0.1, 0.1, 1.3, M.wood, -1.78, base + 1.85, -0.3);
    for (let i = 0; i < 3; i++) {
      p.box(0.05, 0.62, 0.06, M.iron, -1.78, base + 1.52, -0.75 + i * 0.36);
      if (i === 1) p.box(0.07, 0.14, 0.3, M.iron, -1.78, base + 1.82, -0.39);
    }
    // bellows by the furnace
    p.box(0.7, 0.14, 0.46, M.woodDark, -1.75, base + 0.4, 0.4, 0, 0, 0.12);
    p.box(0.6, 0.05, 0.34, M.cloth, -1.75, base + 0.5, 0.4, 0, 0, 0.12);
    // bucket
    p.cyl(0.19, 0.15, 0.32, M.wood, 0.2, base + 0.16, 1.55, 0, 0, 0, 10);
    S[3].add(p.bake());
  }
  return {
    stages: S,
    blockers: [{ x: -0.45, z: -0.25, r: 1.65, h: 6 }, { x: 1.25, z: 0.55, r: 0.5, h: 2 }],
    light: { x: -0.55, y: base + 1.05, z: 0.95, color: 0xff7a2a, dist: 14, power: 7.5, day: 0.55 },
    anim: { id: 'forge', smokeY: base + 5.5, smokeX: -0.55, smokeZ: -0.3 },
  };
}

const BUILDERS = { hut: buildHut, bench: buildBench, rune: buildRune, tower: buildTower, forge: buildForge };

// ================================================================ the system
export class Buildings {
  constructor(scene, field, roads, tierName, game) {
    this.scene = scene;
    this.field = field;
    this.roads = roads;
    this.tierName = tierName || 'medium';
    this.game = game;
    this.pal = makePalette();
    const { T, M } = this.pal;
    this.tex = T;
    this.root = new THREE.Group();
    this.root.name = 'buildings';
    scene.add(this.root);
    this.recs = [];
    this.beams = [];
    this.blockers = [];
    this.placing = null;
    this.ghost = null;
    this.time = 0;
    this.save = loadEstate();
    this.seq = this.save.seq || 0;
    this.mapRev = 1;
    this.anchorY = 0;
    this._auraOn = false;
    this._resting = false;
    this._forgeSmoke = 0;
    this._runeMote = 0;
    this._shots = 0;
    this._built = 0;

    this.ghostMat = new THREE.MeshStandardMaterial({
      color: 0x9ff0b0, emissive: 0x2f8a4a, emissiveIntensity: 0.7,
      roughness: 0.6, transparent: true, opacity: 0.55, depthWrite: false,
    });
    this.ghostRingMat = new THREE.MeshBasicMaterial({
      map: T.rune, color: 0x9ff0b0, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.ghostRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ghostRingMat);
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.visible = false;
    this.root.add(this.ghostRing);

    this.signs = [];
    this.buildSite();
    this.spawnSaved();

    // a hidden palette holder: the boot's shadow cascades and atmosphere patch
    // every shared material in place, so buildings raised later inherit them
    const holder = new THREE.Group();
    holder.position.set(0, -400, 0);
    holder.visible = false;
    for (const key of Object.keys(M)) holder.add(new THREE.Mesh(G.box, M[key]));
    this.root.add(holder);

    onLocale(() => this.applyLocale());
  }

  // ---------------------------------------------------------------- the site
  buildSite() {
    const { M, T } = this.pal;
    const g = new THREE.Group();
    g.name = 'estate-site';
    const ay = this.field.sample(ESTATE.x, ESTATE.z);
    this.anchorY = ay;
    g.position.set(ESTATE.x, ay, ESTATE.z);
    // the anchor waystone: a weathered menhir with rune light and a small brazier
    {
      const p = new Parts();
      p.cyl(0.36, 0.62, 2.7, M.stoneDark, 0, 1.25, 0, 0, 0.3, 0.04, 6);
      p.cyl(0.5, 0.7, 0.42, M.stoneFlat, 0, -0.02, 0, 0, 0.3, 0, 6);
      p.add(G.cone4, M.stone, 0.02, 2.72, 0, 0, 0.78, 0.04, 0.42, 0.42, 0.42);
      // rune band on the four faces
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        p.box(0.34, 1.15, 0.05, M.runeCyan, Math.sin(a) * 0.42, 1.5, Math.cos(a) * 0.42, 0, a, 0);
      }
      // lintel stone across the top and a hanging lantern on the side
      p.box(1.3, 0.2, 0.34, M.stone, 0, 2.28, 0.44, 0, 0, 0);
      p.box(0.24, 0.34, 0.24, M.paper, 0.72, 1.72, 0.3);
      p.box(0.28, 0.05, 0.28, M.woodDark, 0.72, 1.92, 0.3);
      p.box(0.1, 0.34, 0.1, M.woodDark, 0.72, 2.14, 0.3);
      // timber posts carrying the signboard on both faces
      for (const zz of [0.92, -0.92]) {
        for (const sx of [-0.62, 0.62]) p.box(0.1, 1.52, 0.1, M.woodDark, sx, 0.66, zz);
        p.box(1.42, 0.08, 0.12, M.woodDark, 0, 1.32, zz);
      }
      g.add(p.bake());
      const glow = glowSprite(T.glow, 0x7fd8ff, 3.0, 0.6);
      glow.position.set(0, 1.9, 0);
      g.add(glow);
      // the ground ring under the anchor
      const ringMat = new THREE.MeshBasicMaterial({
        map: T.rune, color: 0x86d8ff, transparent: true, opacity: 0.62,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      });
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      ring.scale.setScalar(5.4);
      g.add(ring);
      this.anchorRing = ring;
      this.anchorRingMat = ringMat;
      this.anchorGlow = glow;
      // signboard on two faces: repainted when the tongue changes
      const c = document.createElement('canvas');
      c.width = 512; c.height = 180;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0 });
      const draw = () => {
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#2a1f17';
        ctx.fillRect(0, 0, 512, 180);
        ctx.strokeStyle = 'rgba(201,163,92,0.8)';
        ctx.lineWidth = 7;
        ctx.strokeRect(9, 9, 494, 162);
        ctx.fillStyle = '#f0d29a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 66px "Noto Serif KR", "Batang", serif';
        ctx.fillText(t('build.estate.name'), 256, 76);
        ctx.font = '600 30px "Noto Serif KR", "Batang", serif';
        ctx.fillStyle = '#c9a35c';
        ctx.fillText(t('build.estate.sub'), 256, 138);
        tex.needsUpdate = true;
      };
      draw();
      this.signs.push({ draw });
      for (const [zz, ry] of [[0.985, 0], [-0.985, Math.PI]]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.52), mat);
        panel.position.set(0, 0.98, zz);
        panel.rotation.y = ry;
        g.add(panel);
      }
      // the anchor's own blocker
      this.blockers.push({ x: ESTATE.x, z: ESTATE.z, r: 1.15, y0: ay - 1, y1: ay + 4, bld: true });
    }
    // boundary stones around the buildable ground
    {
      const p = new Parts();
      const rng = mulberry32(8128);
      const lms = (this.game && this.game.landmarks) || [];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.12;
        const x = ESTATE.x + Math.cos(a) * ESTATE.r;
        const z = ESTATE.z + Math.sin(a) * ESTATE.r;
        if (this.roads && this.roads.walkAt(x, z) > 0.06) continue;
        let bad = false;
        for (const lm of lms) {
          if (lm.id === 'estate') continue;
          if (Math.hypot(x - lm.x, z - lm.z) < (lm.r || 10) * 0.9) { bad = true; break; }
        }
        for (const tw of TOWNS) if (Math.hypot(x - tw.x, z - tw.z) < tw.r + 2) { bad = true; break; }
        if (bad) continue;
        const h = this.field.sample(x, z);
        const sz = 0.8 + rng() * 0.55;
        const lx = x - ESTATE.x, lz = z - ESTATE.z;
        p.box(0.46 * sz, 1.15 * sz, 0.32, M.stoneDark, lx, h - ay + 0.5 * sz, lz, 0.05 * (rng() - 0.5), -a + Math.PI / 2, 0.06 * (rng() - 0.5));
        p.box(0.64, 0.26, 0.5, M.stoneFlat, lx, h - ay + 0.08, lz, 0, -a, 0);
        // a small cyan rune mark facing inward
        p.box(0.16, 0.3, 0.05, M.runeCyan, lx - Math.cos(a) * 0.17, h - ay + 0.78 * sz, lz - Math.sin(a) * 0.17, 0, -a + Math.PI / 2, 0);
      }
      g.add(p.bake());
    }
    this.siteGroup = g;
    this.root.add(g);
  }

  applyLocale() {
    for (const s of this.signs) s.draw();
  }

  // ---------------------------------------------------------------- saved state
  spawnSaved() {
    for (const b of this.save.buildings) {
      const rec = this.makeRecord(b.id, b.type, b.x, b.z, b.rot);
      rec.built = true;
      rec.t = 1;
      this.recs.push(rec);
      this.addModel(rec);
      for (const st of rec.model.stages) { st.position.y = 0; st.scale.set(1, 1, 1); }
      this.addBlockersFor(rec);
    }
    this._built = this.recs.filter((r) => r.built).length;
    // a save written before the rank existed (or by hand) still reads its rank
    this.syncEstate(false);
  }

  makeRecord(id, type, x, z, rot) {
    const y = this.field.sample(x, z);
    return {
      id, type, x, z, y, rot, built: false, t: 0, r: BUILD_TYPES[type].radius,
      model: null, light: null, fx: null, timer: 1.4, shots: 0, smoke: 0, mote: 0, lastT: 0,
    };
  }

  addModel(rec) {
    const builder = BUILDERS[rec.type];
    const model = builder(this.pal);
    const root = new THREE.Group();
    root.name = `bld-${rec.type}-${rec.id}`;
    for (const st of model.stages) root.add(st);
    let light = null;
    if (model.light) {
      light = new THREE.PointLight(model.light.color, 0, model.light.dist, 2);
      light.position.set(model.light.x, model.light.y, model.light.z);
      root.add(light);
    }
    // how far each stage has to drop to be wholly underground at the start of
    // the construction: its own lowest point plus a margin, so the roof waits
    // under the ground until its turn instead of peeking out beside the walls
    // (measured while the root is still at the origin: this is local height)
    const stageRise = model.stages.map((s) => {
      s.position.set(0, 0, 0); s.scale.set(1, 1, 1);
      const box = new THREE.Box3().setFromObject(s);
      const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
      return Math.max(0.6, Math.min(9.5, minY + 1.1));
    });
    root.position.set(rec.x, rec.y - 0.16, rec.z);
    root.rotation.y = rec.rot;
    this.root.add(root);
    rec.model = { root, stages: model.stages, light: model.light, anim: model.anim || {}, blockers: model.blockers || [], user: model.stages.map((s) => s.userData), stageRise };
    rec.light = light;
  }

  addBlockersFor(rec) {
    const def = BUILD_TYPES[rec.type];
    if (!rec.model) return;
    const c = Math.cos(rec.rot), s = Math.sin(rec.rot);
    for (const bl of rec.model.blockers) {
      const wx = rec.x + bl.x * c + bl.z * s;
      const wz = rec.z - bl.x * s + bl.z * c;
      const b = { x: wx, z: wz, r: bl.r, y0: rec.y - 1.5, y1: rec.y + (bl.h || 5), bld: true };
      this.blockers.push(b);
      if (this.game && this.game.player && this.game.player.blockers) this.game.player.blockers.push(b);
    }
    void def;
  }

  attachPlayer(player) {
    if (!player) return;
    if (!player.blockers) player.blockers = [];
    for (const b of this.blockers) if (!player.blockers.includes(b)) player.blockers.push(b);
  }

  saveState() {
    this.save.site = { x: ESTATE.x, z: ESTATE.z, r: ESTATE.r };
    this.save.buildings = this.recs.map((r) => ({
      id: r.id, type: r.type, x: +r.x.toFixed(2), z: +r.z.toFixed(2), rot: +r.rot.toFixed(3), built: !!r.built,
    }));
    this.save.seq = this.seq;
    this.save.counters.built = this.save.counters ? (this.save.counters.built || 0) : 0;
    this.save.v = 2;
    persist(this.save);
    this.mapRev = (this.mapRev || 1) + 1;
  }

  // ---------------------------------------------------------------- the estate's own record
  // the rank the estate has risen to from what stands on it: nothing yet, the
  // first ember, a lantern-lit homestead (three roofs or three kinds), and the
  // radiant seat of Arden when all five kinds of building stand
  estateLevel() {
    const built = this.recs.filter((r) => r.built);
    if (!built.length) return 0;
    const kinds = new Set(built.map((r) => r.type));
    if (kinds.size >= BUILD_ORDER.length) return 3;
    if (built.length >= 3 || kinds.size >= 3) return 2;
    return 1;
  }

  estateRank() {
    const level = Math.max(0, Math.min(ESTATE_RANKS.length - 1, this.save.estate.level || 0));
    return { level, nameKey: ESTATE_RANKS[level], name: t(ESTATE_RANKS[level]) };
  }

  // called whenever the ground changes: a rise in rank is kept, and the rest of
  // the game hears about it once (main raises the promotion toast and inks the map)
  syncEstate(notify = true) {
    const level = this.estateLevel();
    const prev = this.save.estate.level || 0;
    if (level !== prev) {
      this.save.estate.level = level;
      this.save.estate.since = Date.now();
      this.saveState();
      if (notify && this.onEstatePromoted) {
        try { this.onEstatePromoted(level, prev); } catch (e) { /* ignore */ }
      }
    }
    return { level, prev };
  }

  markDiscovered() {
    if (!this.save.estate.discovered) { this.save.estate.discovered = true; this.saveState(); }
  }

  // the place-inking cutscene has reached the map: written down so a reload knows
  markInscribed() {
    this.save.estate.discovered = true;
    if (!this.save.estate.inscribed) { this.save.estate.inscribed = true; this.saveState(); }
    else this.saveState();
    if (this.onInscribed) { try { this.onInscribed(); } catch (e) { /* ignore */ } }
  }

  anchorNear(pos, maxDist = 4.4) {
    if (!pos) return false;
    if (Math.abs((pos.y || 0) - this.anchorY) > 6) return false;
    return Math.hypot(pos.x - ESTATE.x, pos.z - ESTATE.z) <= maxDist;
  }

  // what the map needs to draw the estate: its rank, and every building raised
  mapInfo() {
    const built = this.recs.filter((r) => r.built);
    const counts = {};
    for (const r of built) counts[r.type] = (counts[r.type] || 0) + 1;
    return {
      x: ESTATE.x, z: ESTATE.z, r: ESTATE.r,
      level: this.save.estate.level || 0,
      inscribed: !!this.save.estate.inscribed,
      built: built.map((r) => ({ type: r.type, x: +r.x.toFixed(1), z: +r.z.toFixed(1) })),
      counts,
    };
  }

  // the estate's share of the keeper's numbers, gathered in one list for the ledger:
  // max life, fireball rest, fire damage, ward, meteor rest, arrow, and what each
  // standing building keeps doing for him
  estateEffects() {
    const up = this.save.upgrades || {};
    const b = up.bench || {}, f = up.forge || {};
    const out = [];
    if (b.ward) out.push({ key: 'estate.effect.maxhp', vars: { n: 15 * b.ward } });
    if (b.ember) out.push({ key: 'estate.effect.firecd', vars: { n: 8 * b.ember } });
    if (b.arrow) out.push({ key: 'estate.effect.arrow', vars: { n: 12 * b.arrow } });
    if (f.blade) out.push({ key: 'estate.effect.fire', vars: { n: 8 * f.blade } });
    if (f.bulwark) out.push({ key: 'estate.effect.guard', vars: { n: 5 * f.bulwark } });
    if (f.meteor) out.push({ key: 'estate.effect.meteor', vars: { n: 10 * f.meteor } });
    if (this.countBuilt('rune')) out.push({ key: 'estate.effect.aura', vars: {} });
    if (this.countBuilt('hut')) out.push({ key: 'estate.effect.hut', vars: {} });
    if (this.countBuilt('bench')) out.push({ key: 'estate.effect.bench', vars: {} });
    if (this.countBuilt('tower')) out.push({ key: 'estate.effect.tower', vars: {} });
    if (this.countBuilt('forge')) out.push({ key: 'estate.effect.forge', vars: {} });
    return out;
  }

  // ---------------------------------------------------------------- costs
  costState(type, mats) {
    const g = this.game;
    const m = mats || (g && g.materials) || {};
    const def = BUILD_TYPES[type];
    const out = [];
    for (const k of Object.keys(def.cost)) {
      const need = def.cost[k], have = Math.max(0, Math.floor(Number(m[k]) || 0));
      out.push({ mat: k, need, have, ok: have >= need });
    }
    return out;
  }

  canAfford(type) {
    return this.costState(type).every((c) => c.ok);
  }

  canAffordCost(cost) {
    const m = (this.game && this.game.materials) || {};
    for (const k of Object.keys(cost)) if ((m[k] || 0) < cost[k]) return false;
    return true;
  }

  // ---------------------------------------------------------------- placement
  canPlace(type, x, z) {
    const def = BUILD_TYPES[type];
    if (!def) return { ok: false, reason: 'zone' };
    const r = def.radius;
    const dc = Math.hypot(x - ESTATE.x, z - ESTATE.z);
    if (dc + r * 0.6 > ESTATE.r) return { ok: false, reason: 'zone' };
    const gy = this.field.sample(x, z);
    if (gy < 2.2) return { ok: false, reason: 'water' };
    if (Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z) < WORLD.lake.r * 0.95 + r) return { ok: false, reason: 'water' };
    if (this.field.slope(x, z) > def.maxSlope) return { ok: false, reason: 'slope' };
    let mn = gy, mx = gy;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.2832;
      const px = x + Math.cos(a) * r * 0.85, pz = z + Math.sin(a) * r * 0.85;
      const h = this.field.sample(px, pz);
      mn = Math.min(mn, h); mx = Math.max(mx, h);
      if (this.field.slope(px, pz) > def.maxSlope + 0.09) return { ok: false, reason: 'slope' };
      if (this.roads && this.roads.walkAt(px, pz) > 0.12) return { ok: false, reason: 'road' };
    }
    if (mx - mn > def.maxSpread) return { ok: false, reason: 'slope' };
    if (this.roads && this.roads.walkAt(x, z) > 0.07) return { ok: false, reason: 'road' };
    if (dc < r + ESTATE.anchor + 1.0) return { ok: false, reason: 'ruin' };
    const lms = (this.game && this.game.landmarks) || [];
    for (const lm of lms) {
      if (lm.id === 'estate') continue;
      const lr = (lm.r || 12) * 0.72 + r + 1.5;
      if (Math.hypot(x - lm.x, z - lm.z) < lr) return { ok: false, reason: 'ruin' };
    }
    for (const tw of TOWNS) if (Math.hypot(x - tw.x, z - tw.z) < tw.r + r + 2) return { ok: false, reason: 'ruin' };
    if (Math.hypot(x - SOTDAE.x, z - SOTDAE.z) < SOTDAE.r + r + 2) return { ok: false, reason: 'ruin' };
    for (const rec of this.recs) {
      const rr = BUILD_TYPES[rec.type].radius;
      if (Math.hypot(x - rec.x, z - rec.z) < r + rr + 1.15) return { ok: false, reason: 'overlap' };
    }
    const h = this.game && this.game.harvest;
    if (h) {
      for (const n of h.nodes) {
        if (n.broken) continue;
        if (Math.abs(n.y - gy) > 4.5) continue;
        if (Math.hypot(x - n.x, z - n.z) < r + 1.4) return { ok: false, reason: 'node' };
      }
    }
    const sc = this.game && this.game.scatter;
    if (sc && sc.treesNear) {
      if (sc.treesNear(x, z, r + 0.9).length > 0) return { ok: false, reason: 'tree' };
    }
    return { ok: true, reason: null };
  }

  startPlacement(type) {
    if (!BUILD_TYPES[type] || !this.canAfford(type)) return null;
    if (this.placing) this.cancelPlacement();
    const model = BUILDERS[type](this.pal);
    const g = new THREE.Group();
    for (const st of model.stages) g.add(st);
    g.traverse((o) => {
      if (o.isSprite) o.visible = false;
      else if (o.isMesh) o.material = this.ghostMat;
      if (o.isLight) o.visible = false;
    });
    this.ghost = g;
    this.root.add(g);
    this.placing = { type, rot: 0, x: 0, z: 0, valid: false, reason: 'zone', rotSet: false };
    this.ghostRing.visible = true;
    this.ghostRing.scale.setScalar(BUILD_TYPES[type].radius * 2.6);
    this.updatePreview();
    return this.placing;
  }

  updatePreview() {
    const pl = this.placing;
    if (!pl || !this.ghost) return;
    const g = this.game;
    if (!g || !g.player) return;
    const p = g.player;
    const yaw = g.camRig ? g.camRig.yaw : p.yaw + Math.PI;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const dist = BUILD_TYPES[pl.type].placeDist;
    const x = p.pos.x + fx * dist, z = p.pos.z + fz * dist;
    pl.x = x; pl.z = z;
    if (!pl.rotSet) {
      pl.rot = Math.atan2(p.pos.x - x, p.pos.z - z);
      pl.rotSet = true;
    }
    const chk = this.canPlace(pl.type, x, z);
    pl.valid = chk.ok; pl.reason = chk.reason;
    const gy = this.field.sample(x, z);
    this.ghost.position.set(x, gy + 0.02, z);
    this.ghost.rotation.y = pl.rot;
    this.ghostMat.color.setHex(pl.valid ? 0x9ff0b0 : 0xff6a5a);
    this.ghostMat.emissive.setHex(pl.valid ? 0x2f8a4a : 0x8a2a22);
    this.ghostRing.position.set(x, gy + 0.12, z);
    this.ghostRingMat.color.setHex(pl.valid ? 0x9ff0b0 : 0xff6a5a);
    if (this.onPreview) this.onPreview(pl);
  }

  rotatePreview(dir = 1) {
    if (!this.placing) return null;
    this.placing.rot = (this.placing.rot + dir * Math.PI / 12) % (Math.PI * 2);
    this.placing.rotSet = true;
    this.updatePreview();
    return this.placing;
  }

  cancelPlacement() {
    if (this.ghost) { this.root.remove(this.ghost); this.ghost = null; }
    this.ghostRing.visible = false;
    this.placing = null;
  }

  confirmPlacement() {
    const pl = this.placing;
    if (!pl) return { ok: false, reason: 'none' };
    const def = BUILD_TYPES[pl.type];
    const chk = this.canPlace(pl.type, pl.x, pl.z);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    const g = this.game;
    const mats = g.materials;
    if (!this.canAfford(pl.type)) return { ok: false, reason: 'mats' };
    for (const k of Object.keys(def.cost)) mats[k] = Math.max(0, (mats[k] || 0) - def.cost[k]);
    if (g.refreshBag) g.refreshBag(); else if (g.saveBag) g.saveBag(mats);

    const id = ++this.seq;
    const rec = this.makeRecord(id, pl.type, pl.x, pl.z, pl.rot);
    rec.t = 0; rec.built = false; rec.lastT = 0;
    this.recs.push(rec);
    this.addModel(rec);
    this.beginConstructionFx(rec);
    // clear the ghost
    if (this.ghost) { this.root.remove(this.ghost); this.ghost = null; }
    this.ghostRing.visible = false;
    this.placing = null;
    try { sfx.buildRise(); } catch (e) { /* ignore */ }
    if (g.camRig) g.camRig.addShake(0.1);
    this.saveState();
    return { ok: true, id, type: rec.type, x: +rec.x.toFixed(2), z: +rec.z.toFixed(2), rot: +rec.rot.toFixed(2) };
  }

  // ---------------------------------------------------------------- the magic construction
  beginConstructionFx(rec) {
    const { T } = this.pal;
    const root = rec.model.root;
    const ringMat = new THREE.MeshBasicMaterial({
      map: T.rune, color: 0xcfe4ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.62, 0);
    ring.renderOrder = 3;
    root.add(ring);
    const ring2Mat = new THREE.MeshBasicMaterial({
      map: T.rune, color: 0xffd68a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const ring2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.set(0, 0.66, 0);
    ring2.renderOrder = 3;
    root.add(ring2);
    const beamMat = new THREE.MeshBasicMaterial({
      map: T.beam, color: 0xffe2a8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.05, 7.2, 20, 1, true), beamMat);
    beam.position.set(0, 3.7, 0);
    beam.renderOrder = 2;
    root.add(beam);
    rec.fx = { ring, ringMat, ring2, ring2Mat, beam, beamMat };
  }

  stepConstruction(rec, dt) {
    rec.t += dt / BUILD_TIME;
    const t01 = clamp(rec.t, 0, 1);
    const win = [[0, 0.32], [0.16, 0.56], [0.34, 0.8], [0.56, 1.0]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = win[i];
      const p = clamp((t01 - a) / (b - a), 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      const st = rec.model.stages[i];
      const rise = rec.model.stageRise ? rec.model.stageRise[i] : (1.0 + i * 0.55);
      st.position.y = -(1 - e) * rise;
      const sc = 0.86 + 0.14 * e;
      st.scale.set(sc, 0.8 + 0.2 * e, sc);
    }
    const fx = rec.fx;
    const g = this.game;
    if (fx) {
      const ringP = Math.min(1, t01 / 0.55);
      const grow = 0.32 + 0.95 * (1 - Math.pow(1 - ringP, 2));
      const rad = Math.max(rec.r, 2.2);
      const fadeOut = t01 > 0.8 ? Math.max(0, (1 - t01) / 0.2) : 1;
      fx.ring.scale.setScalar(rad * 5.2 * grow);
      fx.ring.rotation.z += dt * 0.9;
      fx.ringMat.opacity = Math.min(1, t01 / 0.08) * (0.85 + 0.15 * Math.sin(this.time * 9)) * fadeOut;
      fx.ring2.scale.setScalar(rad * 2.5 * (0.5 + 0.6 * grow));
      fx.ring2.rotation.z -= dt * 1.5;
      fx.ring2Mat.opacity = Math.min(1, t01 / 0.12) * 0.95 * fadeOut;
      const pulse = Math.sin(Math.PI * Math.min(1, t01 * 1.08));
      fx.beamMat.opacity = pulse * 0.62;
      const bs = 0.55 + 0.75 * t01;
      fx.beam.scale.set(bs, 0.6 + 0.55 * (1 - Math.pow(1 - t01, 2)), bs);
      if (rec.light) rec.light.intensity = pulse * 42;
      if (g && g.magic && g.magic.particles) {
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * 6.283;
          const rr = rad * (0.3 + Math.random() * 0.75);
          const px = rec.x + Math.cos(a) * rr, pz = rec.z + Math.sin(a) * rr;
          const py = rec.y + 0.12 + Math.random() * 0.5 + t01 * 1.4;
          const gold = Math.random() < 0.55;
          g.magic.particles.spawn(
            px, py, pz,
            Math.cos(a) * 0.5, 1.7 + Math.random() * 2.8, Math.sin(a) * 0.5,
            gold ? 2.6 : 0.8, gold ? 1.8 : 1.25, gold ? 0.75 : 2.6,
            0.10 + Math.random() * 0.13, 0.55 + Math.random() * 0.65, -0.35, 1.15
          );
        }
      }
      const marks = [0.32, 0.56, 0.8];
      for (let i = 0; i < marks.length; i++) {
        if (rec.lastT < marks[i] && t01 >= marks[i]) {
          if (g && g.camRig) g.camRig.addShake(0.07);
          try { sfx.buildTick(i); } catch (e) { /* ignore */ }
        }
      }
    }
    rec.lastT = t01;
    if (t01 >= 1) this.finishConstruction(rec);
  }

  finishConstruction(rec) {
    rec.built = true; rec.t = 1; rec.lastT = 1;
    for (const st of rec.model.stages) { st.position.y = 0; st.scale.set(1, 1, 1); }
    if (rec.fx) {
      rec.model.root.remove(rec.fx.ring, rec.fx.ring2, rec.fx.beam);
      rec.fx.ringMat.dispose(); rec.fx.ring2Mat.dispose(); rec.fx.beamMat.dispose();
      rec.fx = null;
    }
    this.addBlockersFor(rec);
    this._built = this.recs.filter((r) => r.built).length;
    this.save.counters.built = (this.save.counters.built || 0) + 1;
    this.saveState();
    // the first roof (or the third, or the fifth kind) raises the estate's rank
    const rank = this.syncEstate(true);
    const g = this.game;
    if (g) {
      if (g.camRig) g.camRig.addShake(0.26);
      if (g.spark) g.spark(rec.x, rec.y + 1.0, rec.z, 26, 0.95);
      const name = t(`build.${rec.type}.name`);
      if (g.ui) {
        g.ui.showToast(name, t('build.toast.done', { name }), 4200);
        g.ui.hint(t(`build.hint.${rec.type}`), 5600);
      }
      void rank;
    }
    try { sfx.buildDone(); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- frame
  update(dt, ctx = {}) {
    const { camera, playerPos, night = 0, active = true } = ctx;
    if (!active) return;
    this.time += dt;
    const want = clamp(night, 0, 1);
    const { M, T } = this.pal;
    // shared emissive surfaces follow the hour
    M.paper.emissiveIntensity = 0.18 + want * 2.4;
    M.crystal.emissiveIntensity = 0.9 + want * 1.2;
    M.crystalCyan.emissiveIntensity = 1.0 + want * 1.25;
    M.runeViolet.emissiveIntensity = 0.85 + want * 1.1 + Math.sin(this.time * 2.2) * 0.12;
    M.runeCyan.emissiveIntensity = 0.85 + want * 1.15 + Math.sin(this.time * 2.6 + 1) * 0.1;
    M.coalGlow.emissiveIntensity = 1.3 + Math.sin(this.time * 11) * 0.22;
    // the anchor breathes
    if (this.anchorRingMat) {
      this.anchorRingMat.opacity = 0.42 + want * 0.45 + Math.sin(this.time * 1.8) * 0.08;
      this.anchorRing.rotation.z += dt * 0.12;
    }
    if (this.anchorGlow) this.anchorGlow.material.opacity = 0.35 + want * 0.5;

    if (this.placing) this.updatePreview();

    for (const rec of this.recs) {
      if (!rec.built) this.stepConstruction(rec, dt);
      if (rec.built) this.animateBuilding(rec, dt, want);
    }
    this.stepBeams(dt);
    if (ctx.active !== false) this.stepTowers(dt);
    this.stepAmbient(dt, camera, want);

    // the rune circle's aura: one word on entering its light
    const aura = this.auraHere(playerPos);
    if (aura && !this._auraOn) {
      this._auraOn = true;
      if (this.game && this.game.started && this.game.ui) this.game.ui.hint(t('build.aura.on'), 4200);
    } else if (!aura) {
      this._auraOn = false;
    }
  }

  animateBuilding(rec, dt, want) {
    const m = rec.model;
    const a = m.anim;
    const lt = m.light;
    if (lt && rec.light) {
      let k = lt.day + want * (1 - lt.day);
      if (a.id === 'forge') {
        k *= 1 + Math.sin(this.time * 9.3) * 0.14 + Math.sin(this.time * 17.1) * 0.07;
        rec.light.intensity = lt.power * (0.65 + want * 0.35) * k;
      } else if (a.id === 'rune') {
        rec.light.intensity = lt.power * (0.55 + want * 0.45) * (0.9 + Math.sin(this.time * 2.1) * 0.1);
      } else if (a.id === 'tower') {
        rec.light.intensity = lt.power * (0.4 + want * 0.6) * (0.9 + Math.sin(this.time * 3.3) * 0.1);
      } else {
        rec.light.intensity = lt.power * k * (0.92 + Math.sin(this.time * 4.6 + rec.id) * 0.08);
      }
    }
    if (a.id === 'rune') {
      const [u2, u3] = [m.user[2] || {}, m.user[3] || {}];
      if (u2.crystal) {
        u2.crystal.rotation.y += dt * 0.7;
        u2.crystal.position.y = u2.crystalY + Math.sin(this.time * 1.6) * 0.14;
      }
      if (u2.shards) {
        for (let i = 0; i < u2.shards.length; i++) {
          const s = u2.shards[i];
          const ang = this.time * 0.9 + i * 2.1;
          s.position.set(Math.cos(ang) * 1.05, 2.2 + i * 0.35 + Math.sin(this.time * 2.2 + i) * 0.1, Math.sin(ang) * 1.05);
          s.rotation.y += dt * 1.4;
        }
      }
      if (u2.ring) { u2.ring.rotation.z += dt * 0.16; u2.ringMat.opacity = 0.55 + want * 0.35 + Math.sin(this.time * 2) * 0.06; }
      if (u2.ring2) { u2.ring2.rotation.z -= dt * 0.32; u2.ring2Mat.opacity = 0.35 + want * 0.28; }
      if (u3.glow) u3.glow.material.opacity = 0.45 + want * 0.35 + Math.sin(this.time * 2.4) * 0.08;
    } else if (a.id === 'tower') {
      const u3 = m.user[3] || {};
      if (u3.orb) {
        const s = 1 + Math.sin(this.time * 3.1) * 0.06;
        u3.orb.scale.setScalar(s);
        u3.orb.rotation.y += dt * 0.8;
      }
      if (u3.beamMat) u3.beamMat.opacity = 0.07 + want * 0.4 + Math.sin(this.time * 1.9) * 0.03;
      if (u3.glow) u3.glow.material.opacity = 0.4 + want * 0.4 + Math.sin(this.time * 3.0) * 0.07;
    }
  }

  stepAmbient(dt, camera, want) {
    const g = this.game;
    if (!g || !g.magic) return;
    const cp = camera ? camera.position : null;
    // forge smoke from the chimney
    this._forgeSmoke -= dt;
    if (this._forgeSmoke <= 0) {
      this._forgeSmoke = 0.42;
      for (const rec of this.recs) {
        if (!rec.built || rec.type !== 'forge') continue;
        if (cp && Math.hypot(cp.x - rec.x, cp.z - rec.z) > 95) continue;
        const a = rec.model.anim;
        const c = Math.cos(rec.rot), s = Math.sin(rec.rot);
        const wx = rec.x + a.smokeX * c + a.smokeZ * s;
        const wz = rec.z - a.smokeX * s + a.smokeZ * c;
        const wy = rec.y + a.smokeY;
        g.magic.smoke.spawn(
          wx + (Math.random() - 0.5) * 0.3, wy, wz + (Math.random() - 0.5) * 0.3,
          0.25 + Math.random() * 0.3, 1.25 + Math.random() * 0.6, -0.2 + Math.random() * 0.2,
          0.36, 0.34, 0.32, 0.95, 1.9 + Math.random() * 0.8, -0.08, 0.35
        );
      }
    }
    // ether motes drifting up from the rune circles
    this._runeMote -= dt;
    if (this._runeMote <= 0) {
      this._runeMote = 0.22;
      for (const rec of this.recs) {
        if (!rec.built || rec.type !== 'rune') continue;
        const a = Math.random() * 6.283, rr = 1.0 + Math.random() * 2.2;
        const px = rec.x + Math.cos(a) * rr, pz = rec.z + Math.sin(a) * rr;
        const cyan = Math.random() < 0.5;
        g.magic.particles.spawn(
          px, rec.y + 0.6 + Math.random() * 0.6, pz,
          Math.cos(a) * 0.2, 0.7 + Math.random() * 0.9, Math.sin(a) * 0.2,
          cyan ? 0.55 : 0.75, cyan ? 0.85 : 0.65, 1.0, 0.08 + Math.random() * 0.07,
          1.2 + Math.random() * 0.9, -0.12, 0.5
        );
      }
    }
    void want;
  }

  // ---------------------------------------------------------------- the watchtower
  stepTowers(dt) {
    const g = this.game;
    if (!g || !g.bandits) return;
    const list = g.bandits.list;
    if (!list || !list.length) return;
    for (const rec of this.recs) {
      if (!rec.built || rec.type !== 'tower') continue;
      rec.timer -= dt;
      if (rec.timer > 0) continue;
      let best = null, bd = 30;
      for (const b of list) {
        if (b.dead) continue;
        const d = Math.hypot(b.pos.x - rec.x, b.pos.z - rec.z);
        if (d > bd) continue;
        if (Math.abs(b.pos.y - rec.y) > 16) continue;
        bd = d; best = b;
      }
      if (!best) { rec.timer = 0.9; continue; }
      rec.timer = 2.4;
      rec.shots++;
      this._shots++;
      this.save.counters.towerShots = (this.save.counters.towerShots || 0) + 1;
      const dir = new THREE.Vector3(best.pos.x - rec.x, 0, best.pos.z - rec.z).normalize();
      const from = new THREE.Vector3(rec.x, rec.y + 6.9, rec.z);
      const to = new THREE.Vector3(best.pos.x, best.pos.y + 1.05, best.pos.z);
      this.spawnBeam(from, to, 0x9fe8ff);
      best.takeHit(22, dir);
      if (g.spark) g.spark(best.pos.x, best.pos.y + 1.1, best.pos.z, 10, 0.9);
      try { sfx.towerShot(); } catch (e) { /* ignore */ }
      if (!this._towerFiredOnce) {
        this._towerFiredOnce = true;
        if (g.ui) g.ui.hint(t('build.tower.fire'), 3600);
      }
    }
  }

  spawnBeam(from, to, color) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length() || 1;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 6, 1, true), mat);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.scale.set(1, len, 1);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.beams.push({ mesh, mat, t: 0, life: 0.22 });
  }

  stepBeams(dt) {
    for (const b of this.beams) {
      b.t += dt;
      b.mat.opacity = Math.max(0, 1 - b.t / b.life) * 0.95;
      if (b.t >= b.life) {
        this.root.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        b.dead = true;
      }
    }
    this.beams = this.beams.filter((b) => !b.dead);
  }

  towerReport(rec) {
    const g = this.game;
    if (!g) return null;
    let nodes = 0, foes = 0;
    if (g.harvest) for (const n of g.harvest.nodes) if (!n.broken && Math.hypot(n.x - rec.x, n.z - rec.z) < 46) nodes++;
    if (g.bandits) for (const b of g.bandits.list) if (!b.dead && Math.hypot(b.pos.x - rec.x, b.pos.z - rec.z) < 46) foes++;
    if (g.ui) {
      g.ui.hint(foes > 0 || nodes > 0 ? t('build.tower.report', { nodes, foes }) : t('build.tower.none'), 5200);
    }
    return { nodes, foes };
  }

  // ---------------------------------------------------------------- the rune aura
  auraHere(pos) {
    if (!pos) return false;
    for (const rec of this.recs) {
      if (!rec.built || rec.type !== 'rune') continue;
      if (Math.abs((pos.y || 0) - rec.y) > 5) continue;
      if (Math.hypot(pos.x - rec.x, pos.z - rec.z) <= AURA_RADIUS) return true;
    }
    return false;
  }

  // the buildings' mark on the mage: upgrades made at the bench and the forge,
  // and the rune circle's aura while he stands inside it
  mod(pos) {
    const up = this.save.upgrades || {};
    const b = up.bench || {}, f = up.forge || {};
    const m = { fire: 1, guard: 1, fireCd: 1, meteorCd: 1, arrow: 1, maxhp: 0, speed: 1, regen: 0, aura: false };
    if (b.ember) m.fireCd *= 0.92;
    if (b.arrow) m.arrow *= 1.12;
    if (b.ward) m.maxhp += 15 * b.ward;
    if (f.blade) m.fire *= 1 + 0.08 * f.blade;
    if (f.bulwark) m.guard *= Math.max(0.5, 1 - 0.05 * f.bulwark);
    if (f.meteor) m.meteorCd *= Math.max(0.5, 1 - 0.10 * f.meteor);
    if (this.auraHere(pos)) {
      m.aura = true;
      m.fireCd *= 0.78;
      m.meteorCd *= 0.85;
      m.regen += 2.0;
    }
    return m;
  }

  // ---------------------------------------------------------------- stations
  stationList(type) {
    return STATION_RECIPES[type] || [];
  }

  stationState(type, recipe) {
    const up = (this.save.upgrades || {})[type] || {};
    const level = up[recipe.id] || 0;
    const maxed = level >= recipe.max;
    const cost = [];
    let ok = !maxed;
    const mats = (this.game && this.game.materials) || {};
    for (const k of Object.keys(recipe.cost)) {
      const have = Math.max(0, Math.floor(Number(mats[k]) || 0));
      const good = have >= recipe.cost[k];
      if (!good) ok = false;
      cost.push({ mat: k, need: recipe.cost[k], have, ok: good });
    }
    return { level, max: recipe.max, maxed, can: ok && !maxed, cost };
  }

  craft(stationType, recipeId) {
    const list = STATION_RECIPES[stationType];
    if (!list) return { ok: false, reason: 'none' };
    const r = list.find((x) => x.id === recipeId);
    if (!r) return { ok: false, reason: 'none' };
    const up = this.save.upgrades[stationType] || (this.save.upgrades[stationType] = {});
    const cur = up[r.id] || 0;
    if (cur >= r.max) return { ok: false, reason: 'max' };
    const st = this.stationState(stationType, r);
    if (!st.can) return { ok: false, reason: 'mats' };
    const mats = this.game.materials;
    for (const k of Object.keys(r.cost)) mats[k] = Math.max(0, (mats[k] || 0) - r.cost[k]);
    up[r.id] = cur + 1;
    if (this.game.refreshBag) this.game.refreshBag();
    this.saveState();
    try { sfx.stationMake(); } catch (e) { /* ignore */ }
    if (this.game.ui) this.game.ui.showToast(t(r.nameKey), t('build.station.made', { name: t(r.nameKey) }), 3200);
    if (this.game.applyBuildingMods) this.game.applyBuildingMods(0);
    return { ok: true, id: r.id, level: up[r.id], max: r.max, mod: this.mod(this.game.player ? this.game.player.pos : null) };
  }

  // ---------------------------------------------------------------- resting
  rest(rec) {
    const g = this.game;
    if (!g) return { ok: false, reason: 'none' };
    if (this._resting) return { ok: false, reason: 'busy' };
    this._resting = true;
    g.ui.caveFade(1);
    setTimeout(() => {
      try {
        g.hp = g.hpMax;
        g.timeOfDay = 0.27;
        g.autoTod = g.autoTod;
        g.sky.setTimeOfDay(0.27);
        if (g.ui.el.tod) g.ui.el.tod.value = 27;
        g.ui.setHp(g.hp, g.hpMax);
        g.ui.caveFade(0);
        if (g.cinematic) g.cinematic.playMoment(t('build.rest.title'), t('build.rest.sub'), 3000);
        g.ui.showToast(t('build.rest.title'), t('build.rest.sub'), 4200);
        this.save.counters.rests = (this.save.counters.rests || 0) + 1;
        this.saveState();
        rec.lastRest = this.time;
      } catch (e) { /* ignore */ }
      setTimeout(() => { this._resting = false; }, 900);
    }, 700);
    return { ok: true, sleeping: true };
  }

  // ---------------------------------------------------------------- queries
  nearestInteractive(pos, maxDist = 3.9) {
    let best = null, bd = maxDist;
    for (const rec of this.recs) {
      if (!rec.built) continue;
      if (rec.type === 'rune') continue;
      const d = Math.hypot(pos.x - rec.x, pos.z - rec.z);
      if (d < bd) { bd = d; best = rec; }
    }
    return best;
  }

  countBuilt(type) {
    let n = 0;
    for (const rec of this.recs) if (rec.built && rec.type === type) n++;
    return n;
  }

  // a full wipe (verification harness): buildings, upgrades, blockers, storage
  reset() {
    this.cancelPlacement();
    for (const rec of this.recs) {
      if (rec.model && rec.model.root) this.root.remove(rec.model.root);
      if (rec.fx) {
        rec.fx.ringMat.dispose(); rec.fx.ring2Mat.dispose(); rec.fx.beamMat.dispose();
      }
    }
    this.recs = [];
    for (const b of this.beams) { this.root.remove(b.mesh); }
    this.beams = [];
    if (this.game && this.game.player && this.game.player.blockers) {
      this.game.player.blockers = this.game.player.blockers.filter((b) => !b.bld);
    }
    this.blockers = this.blockers.filter((b) => b.bld && Math.hypot(b.x - ESTATE.x, b.z - ESTATE.z) < 1.5);
    this.save = freshSave();
    this.seq = 0;
    this._built = 0; this._shots = 0; this._auraOn = false; this._resting = false;
    try { localStorage.removeItem(ESTATE_STORE); } catch (e) { /* ignore */ }
    // the verification wipe also takes the estate off the map and calls its guests home
    if (this.game && this.game.map) {
      const m = this.game.map;
      if (m.found && m.found.has('estate')) { m.found.delete('estate'); m.save(); }
      if (m.ink && m.ink.id === 'estate') m.ink = null;
      m.estate = null;
    }
    if (this.game && this.game.visitors && this.game.visitors.reset) this.game.visitors.reset();
    this.saveState();
  }

  snapshot() {
    return {
      site: { x: ESTATE.x, z: ESTATE.z, r: ESTATE.r },
      count: this.recs.length,
      built: this.recs.filter((r) => r.built).length,
      buildings: this.recs.map((r) => ({
        id: r.id, type: r.type, x: +r.x.toFixed(1), z: +r.z.toFixed(1), rot: +r.rot.toFixed(2),
        built: !!r.built, t: +(r.t || 0).toFixed(2), shots: r.shots || 0,
        light: r.light ? +r.light.intensity.toFixed(1) : 0,
      })),
      placing: this.placing ? {
        type: this.placing.type, x: +this.placing.x.toFixed(2), z: +this.placing.z.toFixed(2),
        rot: +this.placing.rot.toFixed(2), valid: this.placing.valid, reason: this.placing.reason,
      } : null,
      upgrades: JSON.parse(JSON.stringify(this.save.upgrades || {})),
      mod: this.mod(this.game && this.game.player ? this.game.player.pos : null),
      aura: this.auraHere(this.game && this.game.player ? this.game.player.pos : null),
      blockers: this.blockers.length,
      beams: this.beams.length,
      seq: this.seq,
      estate: { ...this.save.estate },
      rank: this.estateRank(),
      visitors: JSON.parse(JSON.stringify(this.save.visitors || {})),
      anchor: { x: ESTATE.x, z: ESTATE.z, y: +this.anchorY.toFixed(1), near: this.game && this.game.player ? this.anchorNear(this.game.player.pos, 4.4) : false },
      mapRev: this.mapRev,
      saved: (() => { try { return !!localStorage.getItem(ESTATE_STORE); } catch (e) { return false; } })(),
    };
  }
}
