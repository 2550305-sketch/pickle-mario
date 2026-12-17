// The towns of the continent: 버들개 on the lake road and 숯골 in the blackmoss
// wood, with the sotdae ridge above them. Korean country architecture — stone
// plinths, timber posts, plaster between them, deep tiled eaves with lifted
// corners, thatch, jar terraces, stone walls, bird poles, a charcoal kiln and a
// potter's kiln — and the people who keep the shops, the inns and the fires.
//
// Two things are separate from the still shapes: the keepers (humanoid rigs that
// breathe, turn to the mage and work at their trade) and the lights that come up
// at night (lanterns, the forge, the hearths). Everything else is merged into a
// handful of meshes per building so a whole town costs few draw calls.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, noise2 } from './noise.js';
import { WORLD } from './world.js';
import { buildHumanoid } from './humanoid.js';
import { TOWNS, SOTDAE, SERVICES, TOWN_BY_ID } from './towns-data.js';
import { t, getLocale } from './i18n.js';

// ------------------------------------------------------------------ textures
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const cv = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };

  // 기와: half-round tiles running down the slope, rows stepped along it
  const tc = cv(256, 256);
  const tg = tc.getContext('2d');
  tg.fillStyle = '#4a5058';
  tg.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const g = tg.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, '#333941');
    g.addColorStop(0.22, '#565d66');
    g.addColorStop(0.5, '#6b737d');
    g.addColorStop(0.78, '#565d66');
    g.addColorStop(1, '#2e343b');
    tg.fillStyle = g;
    tg.fillRect(x, 0, 32, 256);
  }
  for (let y = 0; y < 256; y += 42) {
    tg.fillStyle = 'rgba(20,24,28,0.45)';
    tg.fillRect(0, y, 256, 3);
    tg.fillStyle = 'rgba(190,200,210,0.10)';
    tg.fillRect(0, y + 3, 256, 2);
  }
  // weathering: lichen and rain stain
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    tg.fillStyle = Math.random() < 0.5 ? 'rgba(120,130,110,0.10)' : 'rgba(30,34,38,0.12)';
    tg.beginPath(); tg.arc(x, y, 1 + Math.random() * 4, 0, 6.3); tg.fill();
  }
  const tile = new THREE.CanvasTexture(tc);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.colorSpace = THREE.SRGBColorSpace;
  tile.anisotropy = 4;

  // 회벽: lime plaster with straw flecks and a wash of age
  const pc = cv(256, 256);
  const pg = pc.getContext('2d');
  pg.fillStyle = '#d8cdb7';
  pg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const a = Math.random() * 0.10;
    pg.fillStyle = Math.random() < 0.6 ? `rgba(255,250,236,${a})` : `rgba(120,104,80,${a})`;
    pg.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    pg.strokeStyle = 'rgba(150,132,102,0.16)';
    pg.lineWidth = 0.7;
    pg.beginPath(); pg.moveTo(x, y); pg.lineTo(x + (Math.random() - 0.5) * 12, y + 10 + Math.random() * 14); pg.stroke();
  }
  const plaster = new THREE.CanvasTexture(pc);
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
  plaster.colorSpace = THREE.SRGBColorSpace;

  // 목재: weathered timber grain
  const wc = cv(256, 256);
  const wg = wc.getContext('2d');
  wg.fillStyle = '#5e4229';
  wg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    wg.strokeStyle = `rgba(${30 + Math.random() * 40 | 0},${20 + Math.random() * 26 | 0},12,${0.10 + Math.random() * 0.22})`;
    wg.lineWidth = 0.6 + Math.random() * 2.2;
    wg.beginPath();
    wg.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 16) wg.lineTo(x + Math.sin(y * 0.05 + i) * 2.4, y);
    wg.stroke();
  }
  const wood = new THREE.CanvasTexture(wc);
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.colorSpace = THREE.SRGBColorSpace;

  // 초가: straw thatch, combed down the slope
  const sc = cv(256, 256);
  const sg = sc.getContext('2d');
  sg.fillStyle = '#9c8454';
  sg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const l = 6 + Math.random() * 22;
    sg.strokeStyle = `rgba(${150 + Math.random() * 80 | 0},${128 + Math.random() * 60 | 0},${70 + Math.random() * 40 | 0},${0.20 + Math.random() * 0.35})`;
    sg.lineWidth = 0.8 + Math.random() * 1.2;
    sg.beginPath(); sg.moveTo(x, y); sg.lineTo(x + (Math.random() - 0.5) * 3, y + l); sg.stroke();
  }
  const thatch = new THREE.CanvasTexture(sc);
  thatch.wrapS = thatch.wrapT = THREE.RepeatWrapping;
  thatch.colorSpace = THREE.SRGBColorSpace;

  // 돌담: stacked field stone
  const rc = cv(256, 256);
  const rg = rc.getContext('2d');
  rg.fillStyle = '#6f6a60';
  rg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 26) {
    let x = (y % 52 === 0) ? 0 : -18;
    while (x < 256) {
      const w = 26 + Math.random() * 30;
      rg.fillStyle = `rgb(${96 + Math.random() * 34 | 0},${92 + Math.random() * 30 | 0},${84 + Math.random() * 26 | 0})`;
      rg.beginPath();
      rg.ellipse(x + w / 2, y + 13, w / 2 - 1.4, 11 - Math.random() * 2, 0, 0, 6.3);
      rg.fill();
      rg.strokeStyle = 'rgba(48,44,38,0.5)';
      rg.lineWidth = 1.4;
      rg.stroke();
      x += w + 1.5;
    }
  }
  const stone = new THREE.CanvasTexture(rc);
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.colorSpace = THREE.SRGBColorSpace;

  // 마당: packed earth trodden into a round yard, its edge fading into grass
  const yc = cv(256, 256);
  const yg = yc.getContext('2d');
  yg.clearRect(0, 0, 256, 256);
  const rad = yg.createRadialGradient(128, 128, 40, 128, 128, 124);
  rad.addColorStop(0, 'rgba(120,101,74,1)');
  rad.addColorStop(0.62, 'rgba(112,94,70,0.98)');
  rad.addColorStop(0.86, 'rgba(104,88,66,0.75)');
  rad.addColorStop(1, 'rgba(100,84,62,0)');
  yg.fillStyle = rad;
  yg.beginPath(); yg.arc(128, 128, 126, 0, 6.3); yg.fill();
  for (let i = 0; i < 1800; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 120;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    const k = Math.random();
    yg.fillStyle = k < 0.55 ? `rgba(${150 + Math.random() * 40 | 0},${132 + Math.random() * 34 | 0},${104 + Math.random() * 26 | 0},${0.16 + Math.random() * 0.24})`
      : `rgba(${64 + Math.random() * 30 | 0},${52 + Math.random() * 24 | 0},${38 + Math.random() * 20 | 0},${0.14 + Math.random() * 0.26})`;
    yg.beginPath(); yg.arc(x, y, 0.7 + Math.random() * 2.2, 0, 6.3); yg.fill();
  }
  const yard = new THREE.CanvasTexture(yc);
  yard.colorSpace = THREE.SRGBColorSpace;

  TEX = { tile, plaster, wood, thatch, stone, yard };
  return TEX;
}

// ------------------------------------------------------------------ geometry
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 12, 9),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  torus: new THREE.TorusGeometry(1, 0.12, 4, 12),
};

// a bag of parts in one material each; they are merged into one mesh per material
class Parts {
  constructor() {
    this.items = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
  }
  add(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz));
    this.items.push({ geo, mat, m: this.m.clone() });
    return this;
  }
  box(w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    return this.add(G.box, mat, x, y, z, rx, ry, rz, w, h, d);
  }
  cyl(r, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = G.cyl8, rb = r) {
    return this.add(new THREE.CylinderGeometry(rb, r, h, seg === G.cyl6 ? 6 : seg === G.cyl12 ? 12 : 8), mat, x, y, z, rx, ry, rz, 1, 1, 1);
  }
  bake(extra = null) {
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
        if (extra) g.applyMatrix4(extra);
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

// the ground under a bench, a jar or a post: the field's own height
function gy(field, x, z) { return field.sample(x, z); }

// a tiled roof with a sagging slope and lifted corners, plus a ridge and rafters
function giwaRoof(w, d, rise, o = {}) {
  const mat = o.mat;
  const lift = o.lift !== undefined ? o.lift : 0.55;
  const nx = 10, nz2 = 10;
  const pos = [], uvs = [];
  const at = (x, z) => {
    const zn = Math.abs(z) / (d / 2);
    let y = rise * Math.pow(1 - Math.min(1, zn), 1.35);
    // eaves lift at the corners, the way a hanok roof turns up
    y += lift * Math.pow(Math.min(1, Math.abs(x) / (w / 2)), 3.2) * Math.pow(zn, 2.4);
    return { x, y, z };
  };
  const uvOf = (p) => [(p.x / w + 0.5) * (w / 3.6), (Math.abs(p.z) / (d / 2)) * (d / 3.2)];
  for (let j = 0; j < nz2; j++) {
    const z0 = -d / 2 + (j / nz2) * d;
    const z1 = -d / 2 + ((j + 1) / nz2) * d;
    for (let i = 0; i < nx; i++) {
      const x0 = -w / 2 + (i / nx) * w;
      const x1 = -w / 2 + ((i + 1) / nx) * w;
      const a = at(x0, z0), b = at(x1, z0), c = at(x1, z1), e = at(x0, z1);
      // wound so the face looks up out of the roof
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
  // a thin under-face so the eave is not a paper edge seen from below
  const under = new THREE.Mesh(geo.clone(), o.underMat || mat);
  under.position.y = -0.12;
  under.scale.multiplyScalar(0.994);
  under.receiveShadow = true;
  const g = new THREE.Group();
  g.add(slab, under);
  // ridge and its end ornaments
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.99, 0.30, 0.34), o.ridgeMat || mat);
  ridge.position.y = rise + 0.13;
  ridge.castShadow = true;
  g.add(ridge);
  for (const sx of [-1, 1]) {
    const orn = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.26, 8), o.ridgeMat || mat);
    orn.rotation.z = Math.PI / 2;
    orn.position.set(sx * w * 0.495, rise + 0.2, 0);
    orn.castShadow = true;
    g.add(orn);
  }
  return g;
}

// 초가 roof: a rounded thatch shell with a ridge rope
function thatchRoof(parts, w, d, h, mat) {
  const geo = new THREE.CylinderGeometry(0.22, Math.hypot(w, d) * 0.60, h, 4, 1);
  const roof = new THREE.Mesh(geo, mat);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(Math.hypot(w, d) * 0.585, Math.hypot(w, d) * 0.62, 0.42, 4, 1, true), mat);
  skirt.rotation.y = Math.PI / 4;
  skirt.position.y = -h / 2 + 0.2;
  skirt.castShadow = true;
  const g = new THREE.Group();
  g.add(roof, skirt);
  void parts;
  return g;
}

// a canvas signboard on a wooden frame: the words are repainted on a language change
function signboard(key, w = 1.7, h = 0.62, opts = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 180;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.0 });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  panel.castShadow = false;
  const draw = () => {
    const g = c.getContext('2d');
    g.fillStyle = opts.bg || '#2c211a';
    g.fillRect(0, 0, 512, 180);
    g.strokeStyle = 'rgba(201,163,92,0.75)';
    g.lineWidth = 7;
    g.strokeRect(10, 10, 492, 160);
    g.fillStyle = opts.ink || '#f0d29a';
    g.font = `700 ${opts.size || 84}px "Noto Serif KR", "Batang", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t(key), 256, 96);
    tex.needsUpdate = true;
  };
  draw();
  return { panel, draw, key, tex, mat };
}

function lantern(size = 0.32) {
  // the paper body alone carries the glow; the cap and cord ride with it as one
  // small dark mesh so a lantern costs two draws, not four
  const g = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({
    color: 0xd8493a, emissive: 0xff6a2a, emissiveIntensity: 0.55, roughness: 0.85,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), paper);
  body.scale.y = 1.22;
  body.castShadow = true;
  g.add(body);
  const parts = new Parts();
  parts.add(G.cyl8, LANTERN_DARK, 0, size * 1.2, 0, 0, 0, 0, size * 0.48, size * 0.18, size * 0.48);
  parts.add(G.cyl6, LANTERN_DARK, 0, size * 1.55, 0, 0, 0, 0, 0.012, size * 0.7, 0.012);
  g.add(parts.bake());
  return { group: g, paper, light: null };
}
const LANTERN_DARK = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.9 });

// ------------------------------------------------------------------ the town
export function createTowns(scene, field, roads, tier = {}, game = null) {
  const root = new THREE.Group();
  root.name = 'towns';
  scene.add(root);
  const T = textures();
  const detail = Math.max(0.35, tier.charDetail || 0.75);
  const rng = mulberry32(20261217);

  // ---- shared materials
  const M = {
    plaster: new THREE.MeshStandardMaterial({ color: 0xd9cdb6, map: T.plaster, roughness: 1 }),
    plasterDim: new THREE.MeshStandardMaterial({ color: 0xa89a84, map: T.plaster, roughness: 1 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5734, map: T.wood, roughness: 0.92 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x4a3524, map: T.wood, roughness: 0.95 }),
    red: new THREE.MeshStandardMaterial({ color: 0x7e3527, map: T.wood, roughness: 0.88 }),
    tile: new THREE.MeshStandardMaterial({ color: 0x8f979f, map: T.tile, roughness: 0.82, metalness: 0.04 }),
    tileDark: new THREE.MeshStandardMaterial({ color: 0x565d64, roughness: 0.86, metalness: 0.05 }),
    thatch: new THREE.MeshStandardMaterial({ color: 0x9c8a63, map: T.thatch, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8b857a, map: T.stone, roughness: 1 }),
    stoneFlat: new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 1, flatShading: true }),
    paper: new THREE.MeshStandardMaterial({
      color: 0xf3e3bd, emissive: 0xffb45e, emissiveIntensity: 0.0, roughness: 0.95,
    }),
    clay: new THREE.MeshStandardMaterial({ color: 0x6d4a33, roughness: 0.75, metalness: 0.02 }),
    glaze: new THREE.MeshStandardMaterial({ color: 0x3d2a1f, roughness: 0.34, metalness: 0.08 }),
    glazeRed: new THREE.MeshStandardMaterial({ color: 0x5a2c1e, roughness: 0.36, metalness: 0.08 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8e959c, roughness: 0.42, metalness: 0.7 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a46, roughness: 0.42, metalness: 0.65 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8f7d5a, roughness: 1, side: THREE.DoubleSide }),
    clothRed: new THREE.MeshStandardMaterial({ color: 0x8d3d2f, roughness: 1, side: THREE.DoubleSide }),
    clothBlue: new THREE.MeshStandardMaterial({ color: 0x3e4b5e, roughness: 1, side: THREE.DoubleSide }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x4e6a34, roughness: 1 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x39512a, roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 }),
    ember: new THREE.MeshStandardMaterial({ color: 0xff7a28, emissive: 0xff5a12, emissiveIntensity: 2.6, roughness: 0.6 }),
    chili: new THREE.MeshStandardMaterial({ color: 0xa3261c, roughness: 0.6 }),
    persimmon: new THREE.MeshStandardMaterial({ color: 0xd9772a, roughness: 0.55 }),
    cabbage: new THREE.MeshStandardMaterial({ color: 0x7d9a4e, roughness: 0.9 }),
    charcoal: new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.95 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a35c, roughness: 0.4, metalness: 0.7 }),
  };

  const signs = [];
  const animated = { lanterns: [], fires: [], smokes: [], npcs: [], hearths: [], pots: [] };
  const blockers = [];

  // ---------------------------------------------------------------- pieces
  // 한옥: stone plinth, timber frame, plaster bays, lattice windows, tiled eaves
  function hanok(o = {}) {
    const w = o.w || 6.4, d = o.d || 4.8, wallH = o.wallH || 2.4;
    const parts = new Parts();
    const base = 0.42;
    parts.box(w + 0.6, base, d + 0.6, M.stone, 0, base / 2, 0);
    // steps at the front
    parts.box(1.5, 0.2, 0.5, M.stoneFlat, 0, 0.1, d / 2 + 0.55);
    // posts
    const bays = o.bays || 3;
    const postH = wallH;
    for (let i = 0; i <= bays; i++) {
      const x = -w / 2 + (i / bays) * w;
      for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) {
        parts.cyl(0.13, postH, o.postMat || M.wood, x, base + postH / 2, z, 0, 0, 0, G.cyl8);
      }
    }
    // sill and lintel beams
    for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) {
      parts.box(w + 0.1, 0.16, 0.18, M.woodDark, 0, base + 0.16, z);
      parts.box(w + 0.1, 0.22, 0.20, M.woodDark, 0, base + postH - 0.1, z);
    }
    // back and side walls: plaster between the posts
    parts.box(w, wallH - 0.3, 0.12, M.plaster, 0, base + (wallH - 0.3) / 2, -d / 2 + 0.16);
    for (const sx of [-1, 1]) {
      parts.box(0.12, wallH - 0.3, d, M.plaster, sx * (w / 2 - 0.06), base + (wallH - 0.3) / 2, 0);
    }
    // the front: a door bay and paper windows in the others
    const bayW = w / bays;
    const doorBay = o.doorBay === undefined ? Math.floor(bays / 2) : o.doorBay;
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + bayW * (i + 0.5);
      if (i === doorBay) {
        parts.box(bayW * 0.62, 1.82, 0.09, M.woodDark, x, base + 0.95, d / 2 - 0.02);
        // door frame and ring
        parts.box(bayW * 0.70, 0.10, 0.12, M.wood, x, base + 1.9, d / 2 - 0.0);
        parts.cyl(0.05, 0.05, M.brass, x + bayW * 0.18, base + 1.0, d / 2 + 0.05, Math.PI / 2, 0, 0, G.cyl8);
      } else if (o.openFront) {
        // an open bay: only the paper above the beam stays
        parts.box(bayW * 0.9, 0.5, 0.10, M.paper, x, base + 1.62, d / 2 - 0.02);
      } else {
        parts.box(bayW * 0.66, 0.95, 0.06, M.paper, x, base + 1.28, d / 2 - 0.02);
        // the lattice over it
        for (let k = -2; k <= 2; k++) {
          parts.box(0.05, 0.98, 0.08, M.woodDark, x + k * bayW * 0.13, base + 1.28, d / 2 + 0.01);
        }
        for (let k = -1; k <= 1; k++) {
          parts.box(bayW * 0.64, 0.05, 0.08, M.woodDark, x, base + 1.28 + k * 0.30, d / 2 + 0.01);
        }
      }
    }
    // the roof
    const oh = o.overhang || 1.25;
    const roofH = o.roofH || 2.35;
    const roof = o.thatch ? null : giwaRoof(w + oh * 2, d + oh * 1.7, roofH, {
      mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: o.lift !== undefined ? o.lift : 0.34,
    });
    if (roof) roof.position.y = base + wallH;
    const thatch = o.thatch ? thatchRoof(new Parts(), w + oh * 1.4, d + oh * 1.2, roofH * 0.82, M.thatch) : null;
    if (thatch) thatch.position.y = base + wallH + (roofH * 0.82) / 2 - 0.42;
    // rafters under the eaves, part of the same timber mesh
    for (let i = 0; i < 11; i++) {
      const x = -w / 2 - oh * 0.5 + (i / 10) * (w + oh);
      for (const sz of [-1, 1]) {
        parts.add(G.cyl6, M.woodDark, x, base + wallH - 0.06, sz * (d / 2 + oh * 0.42),
          sz * (Math.PI / 2 - 0.22), 0, 0, 0.058, oh * 1.05, 0.058);
      }
    }
    // the gable boards at both ends, stepped up to the ridge
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const zz = d * (0.86 - k * 0.16);
        parts.box(0.14, 0.52, zz, M.woodDark, sx * (w / 2 - 0.02), base + wallH + 0.28 + k * 0.5, 0);
      }
    }
    // the eave beam
    parts.box(w + oh * 1.6, 0.14, 0.16, M.woodDark, 0, base + wallH - 0.1, d / 2 + oh * 0.55);
    parts.box(w + oh * 1.6, 0.14, 0.16, M.woodDark, 0, base + wallH - 0.1, -d / 2 - oh * 0.55);
    const group = parts.bake();
    if (roof) group.add(roof);
    if (thatch) group.add(thatch);
    return { group, base, wallH, w, d, eaveY: base + wallH };
  }

  // 주막: an inn with an open 마루, tables, lanterns and a hanging sign
  function inn(o = {}) {
    const w = o.w || 8.4, d = o.d || 5.6;
    const house = hanok({ w, d, wallH: 2.55, bays: 4, doorBay: 0, openFront: true, overhang: 1.5, roofH: 2.1 });
    const g = new THREE.Group();
    g.add(house.group);
    const parts = new Parts();
    // the raised wooden floor across the open front
    parts.box(w * 0.94, 0.18, 1.5, M.wood, 0, house.base + 0.30, d / 2 - 0.6);
    for (let i = 0; i < 6; i++) {
      parts.box(0.09, 0.34, 0.09, M.woodDark, -w * 0.44 + i * w * 0.176, house.base + 0.15, d / 2 + 0.1);
    }
    // low tables and sitting mats on the floor
    for (const [tx, tz] of [[-1.9, d / 2 - 0.7], [1.8, d / 2 - 0.6]]) {
      parts.box(1.0, 0.07, 0.62, M.woodDark, tx, house.base + 0.72, tz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        parts.box(0.06, 0.34, 0.06, M.woodDark, tx + sx * 0.42, house.base + 0.55, tz + sz * 0.24);
      }
      parts.box(0.9, 0.03, 0.54, M.clothBlue, tx, house.base + 0.40, tz - 0.42);
    }
    // jars by the step and a fire bowl
    parts.add(G.cyl12, M.glaze, -w / 2 + 0.7, house.base + 0.55, d / 2 + 0.5, 0, 0, 0, 0.34, 0.7, 0.34);
    parts.box(1.0, 0.34, 1.0, M.stoneFlat, w / 2 - 1.0, house.base + 0.17, d / 2 + 0.9);
    const group = parts.bake();
    for (const m of group.children) g.add(m);
    // the sign over the door and two lanterns
    const sign = signboard(o.signKey || 'sign.willowInn', 2.3, 0.78, { size: 96 });
    sign.panel.position.set(0, house.eaveY - 0.15, d / 2 + 1.45);
    signs.push(sign);
    g.add(sign.panel);
    const lan = [];
    for (const sx of [-1, 1]) {
      const l = lantern(0.30);
      l.group.position.set(sx * w * 0.38, house.eaveY - 0.75, d / 2 + 0.95);
      g.add(l.group);
      lan.push(l);
    }
    // the hearth inside, seen through the open front
    const hearth = new THREE.PointLight(0xff9a4a, 0, 13, 2);
    hearth.position.set(0, house.base + 1.1, d / 2 - 1.4);
    g.add(hearth);
    animated.hearths.push(hearth);
    return { group: g, w, d, eaveY: house.eaveY, lanterns: lan, base: house.base };
  }

  // 잡화상: an open stall under a tiled roof, with goods and a sign
  function shopStall(o = {}) {
    const w = o.w || 5.2, d = o.d || 3.0;
    const parts = new Parts();
    const base = 0.24;
    parts.box(w + 0.4, base, d + 0.3, M.stoneFlat, 0, base / 2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.cyl(0.11, 2.5, M.wood, sx * (w / 2 - 0.2), base + 1.25, sz * (d / 2 - 0.15), 0, 0, 0, G.cyl8);
    }
    // the counter and its shelves
    parts.box(w * 0.86, 0.12, 0.78, M.wood, 0, base + 0.95, d / 2 - 0.5);
    parts.box(w * 0.86, 0.9, 0.1, M.woodDark, 0, base + 0.5, d / 2 - 0.88);
    parts.box(w * 0.9, 0.1, 0.7, M.woodDark, 0, base + 1.55, -d / 2 + 0.55);
    // goods: bottles, bolts of cloth, crates, hanging herbs
    for (let i = 0; i < 5; i++) {
      const x = -w * 0.34 + i * w * 0.17;
      parts.add(G.cyl8, i % 2 ? M.glaze : M.glazeRed, x, base + 1.13, d / 2 - 0.55, 0, 0, 0, 0.085, 0.24, 0.085);
      parts.add(G.sphere, M.brass, x, base + 1.26, d / 2 - 0.55, 0, 0, 0, 0.06, 0.06, 0.06);
    }
    for (let i = 0; i < 3; i++) {
      parts.box(0.5, 0.18, 0.34, i === 1 ? M.clothRed : M.cloth, -w * 0.3 + i * 0.6, base + 1.7, -d / 2 + 0.55);
    }
    parts.box(0.7, 0.55, 0.6, M.woodDark, -w * 0.3, base + 0.28, d / 2 - 0.1);
    parts.box(0.6, 0.45, 0.5, M.woodDark, w * 0.28, base + 0.23, d / 2 - 0.05, 0, 0.3, 0);
    // a scale: brass pan and beam
    parts.cyl(0.05, 0.9, M.woodDark, w * 0.22, base + 1.45, d / 2 - 0.75, 0, 0, 0, G.cyl6);
    parts.box(0.7, 0.04, 0.04, M.brass, w * 0.22, base + 1.9, d / 2 - 0.75);
    for (const sx of [-1, 1]) {
      parts.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), M.brass, w * 0.22 + sx * 0.34, base + 1.6, d / 2 - 0.75);
    }
    // dried herbs hung from the beam
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.4 + i * 0.52;
      parts.cyl(0.05, 0.5, M.leafDark, x, base + 2.15, d / 2 - 0.25, 0, 0, 0, G.cyl6, 0.08);
    }
    const group = parts.bake();
    const roof = giwaRoof(w + 1.1, d + 1.0, 1.0, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.35 });
    roof.position.y = base + 2.5;
    group.add(roof);
    // the awning cloth under the eave, a splash of colour
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, 0.9, 6, 2), M.clothRed);
    aw.position.set(0, base + 2.3, d / 2 + 0.55);
    aw.rotation.x = -0.5;
    aw.castShadow = true;
    group.add(aw);
    const sign = signboard(o.signKey || 'sign.willowShop', 1.9, 0.66, { size: 92 });
    sign.panel.position.set(0, base + 2.62, d / 2 + 1.15);
    signs.push(sign);
    group.add(sign.panel);
    return { group, w, d, base };
  }

  // 대장간: an open shed with a stone forge, an anvil, a quench barrel and tools
  function smithy(o = {}) {
    const w = o.w || 5.0, d = o.d || 4.2;
    const parts = new Parts();
    const base = 0.2;
    parts.box(w + 0.4, base, d + 0.4, M.stoneFlat, 0, base / 2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.cyl(0.14, 2.6, M.woodDark, sx * (w / 2 - 0.2), base + 1.3, sz * (d / 2 - 0.2), 0, 0, 0, G.cyl8);
    }
    // the forge: stone body, clay hood, glowing coals
    parts.box(2.0, 0.9, 1.5, M.stoneFlat, -w * 0.24, base + 0.45, -d * 0.22);
    parts.box(1.4, 0.16, 1.0, M.ember, -w * 0.24, base + 0.94, -d * 0.22);
    parts.add(new THREE.CylinderGeometry(0.55, 0.85, 1.5, 8), M.clay, -w * 0.24, base + 1.9, -d * 0.22);
    parts.add(new THREE.CylinderGeometry(0.30, 0.55, 0.7, 8), M.clay, -w * 0.24, base + 2.9, -d * 0.22);
    // anvil
    parts.box(0.55, 0.32, 0.9, M.steel, w * 0.26, base + 0.86, d * 0.05);
    parts.box(0.4, 0.7, 0.4, M.woodDark, w * 0.26, base + 0.35, d * 0.05);
    parts.add(G.cone4, M.steel, w * 0.26 + 0.42, base + 0.95, d * 0.05, 0, Math.PI / 4, -Math.PI / 2, 0.18, 0.34, 0.18);
    // hammer resting on it
    parts.cyl(0.03, 0.6, M.wood, w * 0.26, base + 1.15, d * 0.05, 0, 0, Math.PI / 2, G.cyl6);
    parts.box(0.18, 0.12, 0.12, M.steel, w * 0.26 + 0.3, base + 1.15, d * 0.05);
    // quench barrel
    parts.add(new THREE.CylinderGeometry(0.42, 0.36, 0.8, 10), M.wood, w * 0.34, base + 0.6, -d * 0.32);
    parts.add(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 10), M.clothBlue, w * 0.34, base + 0.95, -d * 0.32);
    // tool rack: tongs, hammers, bars
    parts.box(1.8, 0.08, 0.08, M.woodDark, 0, base + 1.9, -d / 2 + 0.25);
    for (let i = 0; i < 5; i++) {
      parts.cyl(0.022, 0.55 + (i % 2) * 0.2, M.steel, -0.7 + i * 0.36, base + 1.62, -d / 2 + 0.25, 0, 0, 0.04, G.cyl6);
    }
    // ore basket and ingots
    parts.box(0.7, 0.4, 0.5, M.woodDark, -w * 0.35, base + 0.2, d * 0.34);
    for (let i = 0; i < 3; i++) parts.add(G.sphere, M.stoneFlat, -w * 0.42 + i * 0.12, base + 0.44, d * 0.34, 0, 0, 0, 0.1, 0.09, 0.1);
    const group = parts.bake();
    const roof = giwaRoof(w + 1.4, d + 1.2, 1.1, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.3 });
    roof.position.y = base + 2.6;
    group.add(roof);
    const sign = signboard(o.signKey || 'sign.willowSmith', 1.7, 0.6, { size: 88 });
    sign.panel.position.set(0, base + 2.35, d / 2 + 0.9);
    signs.push(sign);
    group.add(sign.panel);
    const forgeLight = new THREE.PointLight(0xff7a28, 0, 11, 2);
    forgeLight.position.set(-w * 0.24, base + 1.1, -d * 0.22);
    group.add(forgeLight);
    animated.fires.push({ light: forgeLight, base: 12 });
    return { group, base, forgeLight };
  }

  // 장독대: a stone terrace of glazed onggi jars
  function jangdokdae(o = {}) {
    const parts = new Parts();
    const base = 0.3;
    parts.box(4.6, base, 2.6, M.stoneFlat, 0, base / 2, 0);
    const shape = [];
    shape.push(new THREE.Vector2(0.26, 0));
    shape.push(new THREE.Vector2(0.44, 0.16));
    shape.push(new THREE.Vector2(0.56, 0.46));
    shape.push(new THREE.Vector2(0.54, 0.74));
    shape.push(new THREE.Vector2(0.42, 0.92));
    shape.push(new THREE.Vector2(0.40, 0.98));
    const jarGeo = new THREE.LatheGeometry(shape, 14);
    const n = o.count || 7;
    for (let i = 0; i < n; i++) {
      const s = 0.85 + (i % 3) * 0.16;
      const x = -1.7 + (i % 4) * 1.13;
      const z = -0.6 + Math.floor(i / 4) * 1.2;
      parts.add(jarGeo, i % 3 === 1 ? M.glazeRed : M.glaze, x, base, z, 0, (i * 1.7) % 6.28, 0, s, s, s);
      if (i % 4 !== 2) {
        parts.add(new THREE.CylinderGeometry(0.42, 0.46, 0.09, 12), M.clay, x, base + 0.98 * s, z);
      }
    }
    // a thatched roof over half of them, held on two posts
    for (const sx of [-1, 1]) parts.cyl(0.09, 2.0, M.woodDark, sx * 1.9, base + 1.0, -0.9, 0, 0, 0, G.cyl6);
    parts.box(4.2, 0.10, 1.4, M.woodDark, 0, base + 2.0, -0.9);
    const group = parts.bake();
    const thatch = thatchRoof(parts, 4.4, 1.6, 0.8, M.thatch);
    thatch.position.set(0, base + 2.35, -0.9);
    thatch.scale.z = 0.55;
    group.add(thatch);
    return { group, base };
  }

  // a low stone wall along a polyline, with a gate gap where asked
  function stoneWall(points, h = 0.95, thick = 0.5) {
    const parts = new Parts();
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i], [x1, z1] = points[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(len / 1.6));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const cx = x0 + (x1 - x0) * ((t0 + t1) / 2);
        const cz = z0 + (z1 - z0) * ((t0 + t1) / 2);
        const y = gy(field, cx, cz);
        parts.box(thick, h, len / n + 0.04, M.stone, cx, y + h / 2, cz, 0, ang, 0);
        // a capstone course
        parts.box(thick * 1.1, 0.12, len / n + 0.06, M.stoneFlat, cx, y + h + 0.05, cz, 0, ang, 0);
      }
    }
    return parts.bake();
  }

  // a sotdae: a tall pole with a carved wooden bird on top
  function sotdaePole(o = {}) {
    const h = o.h || 10;
    const g = new THREE.Group();
    const parts = new Parts();
    parts.cyl(0.16, h, M.woodDark, 0, h / 2, 0, 0, 0, 0, G.cyl8, 0.24);
    // rope bindings
    for (const y of [h * 0.3, h * 0.55]) {
      parts.add(G.torus, M.cloth, 0, y, 0, Math.PI / 2, 0, 0, 0.20, 0.20, 0.20);
    }
    // the bird: body, neck, head, beak, wings, tail
    const by = h + 0.28;
    parts.add(G.sphere, M.wood, 0, by, 0, 0, 0, 0, 0.17, 0.14, 0.34);
    parts.add(G.sphere, M.wood, 0, by + 0.20, 0.18, 0.4, 0, 0, 0.10, 0.14, 0.10);
    parts.add(G.sphere, M.wood, 0, by + 0.32, 0.26, 0, 0, 0, 0.085, 0.085, 0.11);
    parts.add(G.cone4, M.brass, 0, by + 0.31, 0.40, Math.PI / 2, 0, 0, 0.05, 0.16, 0.05);
    for (const sx of [-1, 1]) {
      parts.box(0.03, 0.16, 0.34, M.wood, sx * 0.15, by + 0.05, -0.02, 0, 0, sx * 0.25);
    }
    parts.box(0.10, 0.04, 0.34, M.wood, 0, by + 0.02, -0.34, 0.3, 0, 0);
    g.add(parts.bake());
    // the stone footing
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.4, 10), M.stoneFlat);
    foot.position.y = 0.2;
    foot.castShadow = true;
    g.add(foot);
    return g;
  }

  // 서낭당: a small stone shrine with candles and cloth strips
  function shrine(o = {}) {
    const parts = new Parts();
    parts.box(2.4, 0.3, 2.0, M.stoneFlat, 0, 0.15, 0);
    parts.box(1.5, 1.5, 1.3, M.stone, 0, 1.05, 0);
    parts.box(0.8, 1.05, 0.2, M.woodDark, 0, 0.78, 0.7);
    parts.box(1.9, 0.18, 1.7, M.woodDark, 0, 1.9, 0);
    const group = parts.bake();
    const roof = giwaRoof(2.5, 2.1, 0.7, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.3 });
    roof.position.y = 2.0;
    group.add(roof);
    // candles in the mouth of the shrine
    for (let i = 0; i < 3; i++) {
      const x = -0.24 + i * 0.24;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8), M.paper);
      candle.position.set(x, 0.36, 0.86);
      group.add(candle);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), M.ember);
      flame.position.set(x, 0.50, 0.86);
      group.add(flame);
    }
    // cloth strips tied to a post
    parts.cyl(0.05, 1.6, M.woodDark, 1.05, 0.8, 0.8, 0, 0, 0, G.cyl6);
    void o;
    return group;
  }

  // 정자: a raised open pavilion with a railing and upturned eaves
  function pavilion(o = {}) {
    const w = o.w || 3.6, d = o.d || 3.2;
    const parts = new Parts();
    parts.box(w + 0.6, 0.55, d + 0.6, M.stoneFlat, 0, 0.27, 0);
    // the wooden floor
    parts.box(w, 0.16, d, M.wood, 0, 0.62, 0);
    // columns
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.cyl(0.11, 2.4, M.wood, sx * (w / 2 - 0.2), 0.7 + 1.2, sz * (d / 2 - 0.2), 0, 0, 0, G.cyl8);
    }
    // railing on three sides
    for (const [ax, az] of [[0, -1], [1, 0], [-1, 0]]) {
      const len = ax === 0 ? w - 0.4 : d - 0.4;
      const cx = ax * (w / 2 - 0.2), cz = az * (d / 2 - 0.2);
      parts.box(ax === 0 ? len : 0.07, 0.08, ax === 0 ? 0.07 : len, M.wood, cx, 1.35, cz);
      for (let i = 0; i < 5; i++) {
        const t2 = (i / 4 - 0.5) * len;
        parts.box(0.05, 0.62, 0.05, M.woodDark, ax === 0 ? cx + t2 : cx, 1.02, ax === 0 ? cz : cz + t2);
      }
    }
    const group = parts.bake();
    const roof = giwaRoof(w + 1.6, d + 1.4, 1.35, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.7 });
    roof.position.y = 3.05;
    group.add(roof);
    return group;
  }

  function well() {
    const parts = new Parts();
    parts.cyl(1.1, 0.95, M.stone, 0, 0.47, 0, 0, 0, 0, G.cyl12, 1.2);
    parts.add(G.cyl12, new THREE.MeshStandardMaterial({ color: 0x0f1418, roughness: 0.2, metalness: 0.2 }), 0, 0.72, 0, 0, 0, 0, 1.0, 0.04, 1.0);
    for (const sx of [-1, 1]) parts.box(0.12, 2.0, 0.12, M.woodDark, sx * 1.0, 1.0, 0);
    parts.box(2.3, 0.12, 0.12, M.woodDark, 0, 1.95, 0);
    parts.cyl(0.16, 0.5, M.woodDark, 0.4, 1.7, 0, 0, 0, Math.PI / 2, G.cyl8);
    // a bucket and a rope
    parts.cyl(0.05, 0.9, M.cloth, 0, 1.3, 0, 0, 0, 0, G.cyl6);
    parts.cyl(0.20, 0.26, M.wood, 0, 0.9, 0, 0, 0, 0, G.cyl8, 0.16);
    return parts.bake();
  }

  function millstoneSet() {
    const parts = new Parts();
    parts.cyl(0.55, 0.18, M.stoneFlat, 0, 0.09, 0, 0, 0, 0, G.cyl12);
    parts.cyl(0.5, 0.16, M.stone, 0, 0.26, 0, 0, 0, 0, G.cyl12);
    parts.cyl(0.06, 0.6, M.woodDark, 0.35, 0.42, 0, 0, 0, Math.PI / 2.2, G.cyl6);
    parts.box(0.5, 0.1, 0.5, M.wood, 0, 0.02, 0.75);
    return parts.bake();
  }

  function woodpile() {
    const parts = new Parts();
    for (let i = 0; i < 12; i++) {
      const row = Math.floor(i / 4);
      const x = -0.6 + (i % 4) * 0.4;
      parts.cyl(0.14, 1.2, M.bark, x, 0.16 + row * 0.28, 0, 0, 0, Math.PI / 2, G.cyl8);
    }
    parts.box(1.8, 0.1, 1.0, M.woodDark, 0, 0.06, 0);
    return parts.bake();
  }

  function dryingRack(o = {}) {
    const parts = new Parts();
    for (const sx of [-1, 1]) parts.cyl(0.06, 1.7, M.woodDark, sx * 1.0, 0.85, 0, 0, 0, 0, G.cyl6);
    parts.box(2.2, 0.07, 0.07, M.woodDark, 0, 1.62, 0);
    parts.box(2.2, 0.07, 0.07, M.woodDark, 0, 1.15, 0);
    // strings of red peppers and dried persimmons
    for (let i = 0; i < 7; i++) {
      const x = -0.9 + i * 0.3;
      parts.cyl(0.012, 0.42, M.cloth, x, 1.4, 0, 0, 0, 0, G.cyl6);
      if (i % 2 === 0) {
        for (let k = 0; k < 3; k++) {
          parts.add(G.sphere, M.chili, x, 1.24 - k * 0.09, 0.02, 0.3, 0, 0, 0.035, 0.06, 0.035);
        }
      } else {
        for (let k = 0; k < 2; k++) {
          parts.add(G.sphere, M.persimmon, x, 1.30 - k * 0.14, 0.02, 0, 0, 0, 0.065, 0.055, 0.065);
        }
      }
    }
    void o;
    return parts.bake();
  }

  function bench(o = {}) {
    const parts = new Parts();
    parts.box(1.8, 0.1, 0.42, M.wood, 0, 0.45, 0);
    for (const sx of [-1, 1]) parts.box(0.1, 0.42, 0.34, M.woodDark, sx * 0.7, 0.21, 0);
    void o;
    return parts.bake();
  }

  function garden(o = {}) {
    const w = o.w || 7.0, d = o.d || 4.4;
    const parts = new Parts();
    // tilled rows
    for (let r = 0; r < 5; r++) {
      parts.box(w, 0.16, 0.34, M.clay, 0, 0.08, -d / 2 + 0.4 + r * (d - 0.8) / 4);
      for (let k = 0; k < 7; k++) {
        const x = -w / 2 + 0.55 + k * (w - 1.1) / 6;
        const z = -d / 2 + 0.4 + r * (d - 0.8) / 4;
        parts.add(G.sphere, M.cabbage, x, 0.24, z, 0, 0, 0, 0.20, 0.17, 0.20);
        parts.add(G.sphere, M.leafDark, x + 0.05, 0.20, z + 0.05, 0, 0, 0, 0.16, 0.12, 0.16);
      }
    }
    // a low stone border
    parts.box(w + 0.5, 0.28, 0.3, M.stone, 0, 0.14, -d / 2 - 0.2);
    parts.box(w + 0.5, 0.28, 0.3, M.stone, 0, 0.14, d / 2 + 0.2);
    parts.box(0.3, 0.28, d + 0.7, M.stone, -w / 2 - 0.2, 0.14, 0);
    parts.box(0.3, 0.28, d + 0.7, M.stone, w / 2 + 0.2, 0.14, 0);
    // a scarecrow with a straw hat
    parts.cyl(0.06, 1.7, M.woodDark, w * 0.2, 0.85, 0, 0, 0, 0, G.cyl6);
    parts.box(1.1, 0.08, 0.08, M.woodDark, w * 0.2, 1.35, 0);
    parts.box(0.5, 0.7, 0.22, M.cloth, w * 0.2, 1.3, 0);
    parts.add(G.cone8, M.thatch, w * 0.2, 1.76, 0, 0, 0, 0, 0.42, 0.18, 0.42);
    return parts.bake();
  }

  // 옹기 가마: a tunnel kiln with a chimney and a heap of pots
  function potterKiln() {
    const parts = new Parts();
    parts.box(3.2, 0.4, 2.2, M.stoneFlat, 0, 0.2, 0);
    parts.add(new THREE.CylinderGeometry(0.9, 1.25, 3.4, 10), M.clay, 0, 1.2, 0, 0, 0, Math.PI / 2, 1, 1, 1);
    parts.add(new THREE.CylinderGeometry(0.34, 0.44, 1.6, 8), M.clay, 1.5, 1.9, 0);
    parts.box(0.7, 0.7, 0.1, M.charcoal, -1.6, 0.6, 0);
    // finished jars waiting
    for (let i = 0; i < 5; i++) {
      const x = -1.4 + i * 0.62;
      parts.add(G.cyl12, M.glaze, x, 0.72, 1.1, 0, 0, 0, 0.24, 0.44, 0.24);
    }
    return parts.bake();
  }

  // 숯가마: an earth mound kiln, smoking, with charcoal sacks and stacked wood
  function charcoalKiln() {
    const parts = new Parts();
    parts.add(G.sphere, M.clay, 0, 0.9, 0, 0, 0, 0, 2.6, 1.5, 2.4);
    parts.add(G.cyl8, M.charcoal, 0, 1.1, 2.2, Math.PI / 2, 0, 0, 0.36, 0.5, 0.36);
    parts.add(G.cyl8, M.clay, 0, 2.5, -0.4, 0, 0, 0, 0.26, 0.9, 0.26);
    // sacks of charcoal
    for (let i = 0; i < 4; i++) {
      const x = 2.6 + (i % 2) * 0.6, z = -1.0 + Math.floor(i / 2) * 0.7;
      parts.add(G.sphere, M.cloth, x, 0.30, z, 0, i * 0.7, 0, 0.36, 0.32, 0.3);
      parts.add(G.cyl8, M.charcoal, x, 0.44, z, 0, 0, 0, 0.1, 0.1, 0.1);
    }
    return parts.bake();
  }

  function lanternPost() {
    const parts = new Parts();
    parts.cyl(0.07, 2.6, M.woodDark, 0, 1.3, 0, 0, 0, 0, G.cyl6);
    parts.box(0.62, 0.06, 0.06, M.woodDark, 0.28, 2.5, 0);
    return parts.bake();
  }

  // the village notice board: papers pinned under a small plank roof
  function noticeBoard() {
    const parts = new Parts();
    for (const sx of [-1, 1]) parts.cyl(0.07, 1.9, M.woodDark, sx * 0.85, 0.95, 0, 0, 0, 0, G.cyl6);
    parts.box(1.9, 1.05, 0.08, M.wood, 0, 1.25, 0);
    parts.box(2.1, 0.08, 0.5, M.woodDark, 0, 1.82, 0);
    for (let i = 0; i < 5; i++) {
      parts.box(0.30, 0.22, 0.02, M.paper, -0.62 + (i % 3) * 0.6, 1.45 - Math.floor(i / 3) * 0.35, 0.055, 0, 0, (i % 2 ? 0.04 : -0.03));
    }
    return parts.bake();
  }

  // 볏짚 더미: a straw rick, roped down, for the winter thatch and the cows
  function strawStack() {
    const parts = new Parts();
    parts.add(G.cone8, M.thatch, 0, 1.05, 0, 0, 0, 0, 1.25, 1.5, 1.25);
    parts.add(G.cyl8, M.thatch, 0, 0.35, 0, 0, 0, 0, 1.15, 0.7, 1.15);
    for (const y of [0.5, 1.15]) parts.add(G.torus, M.cloth, 0, y, 0, Math.PI / 2, 0, 0, 1.0 + y * 0.2, 1.0 + y * 0.2, 1.0 + y * 0.2);
    return parts.bake();
  }

  // 물동이: water jars and a carrying yoke by the well
  function waterStand() {
    const parts = new Parts();
    for (let i = 0; i < 3; i++) {
      parts.add(G.cyl12, i === 1 ? M.glazeRed : M.glaze, -0.5 + i * 0.5, 0.26, 0, 0, 0, 0, 0.22, 0.5, 0.22);
    }
    parts.box(1.5, 0.06, 0.1, M.wood, 0, 0.62, 0.45);
    for (const sx of [-1, 1]) parts.cyl(0.02, 0.4, M.cloth, sx * 0.6, 0.42, 0.45, 0, 0, 0, G.cyl6);
    return parts.bake();
  }

  // a packed-earth yard under the square, its edge worn away into the grass
  function yardDisc(radius) {    const mat = new THREE.MeshStandardMaterial({
      map: T.yard, transparent: true, roughness: 1, metalness: 0,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 44), mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.045;
    disc.receiveShadow = true;
    return disc;
  }

  // ---------------------------------------------------------------- one town
  const townState = {};
  for (const town of TOWNS) {
    const c = Math.cos(town.yaw), s = Math.sin(town.yaw);
    const at = (dx, dz) => ({ x: town.x + dx * c + dz * s, z: town.z - dx * s + dz * c });
    const yaw = town.yaw;
    const y0 = field.sample(town.x, town.z);
    const tg = new THREE.Group();
    tg.name = `town-${town.id}`;
    root.add(tg);
    // a building's front (+z) is turned toward the square at the town's centre
    const faceYaw = (dx, dz) => Math.atan2(-dx, -dz);
    const put = (obj, dx, dz, extraYaw = 0, yOff = 0) => {
      const p = at(dx, dz);
      obj.position.set(p.x, field.sample(p.x, p.z) + yOff, p.z);
      obj.rotation.y = yaw + extraYaw;
      tg.add(obj);
      return obj;
    };

    const state = { id: town.id, key: town.key, group: tg, y0, lanterns: [], cio: [] };
    townState[town.id] = state;
    // the trodden yard of the square first, so every prop stands on it
    {
      const yard = yardDisc(town.id === 'willow' ? 17 : 12);
      const yp = at(0, 1.0);
      yard.position.set(yp.x, field.sample(yp.x, yp.z) + 0.06, yp.z);
      tg.add(yard);
    }

    if (town.id === 'willow') {
      // ---- the square: pavilion, well, the old zelkova
      put(pavilion({ w: 3.8, d: 3.4 }), -2.5, 5.0, 0.1);
      put(well(), 6.0, 1.5, 0.2);
      // the big tree at the heart, with a bench ring around it
      const tree = new THREE.Group();
      {
        const parts = new Parts();
        parts.cyl(0.55, 4.6, M.bark, 0, 2.3, 0, 0, 0, 0, G.cyl12, 0.9);
        parts.cyl(0.32, 2.6, M.bark, 1.0, 4.0, 0.3, 0, 0, 0.5, G.cyl8, 0.4);
        parts.cyl(0.28, 2.4, M.bark, -1.1, 4.2, -0.2, 0, 0, -0.55, G.cyl8, 0.36);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const r = 1.2 + (i % 4) * 0.75;
          parts.add(G.sphere, i % 2 ? M.leaf : M.leafDark,
            Math.cos(a) * r, 5.4 + Math.sin(i * 1.7) * 0.9 + (i % 3) * 0.4, Math.sin(a) * r,
            0, a, 0, 1.5 + (i % 3) * 0.4, 1.1 + (i % 2) * 0.3, 1.5 + (i % 3) * 0.4);
        }
        tree.add(parts.bake());
      }
      put(tree, -9.5, 1.0, 0.4);
      put(bench(), -6.0, 3.4, 0.3);
      put(bench(), -11.5, 3.6, -0.6);
      put(dryingRack(), 12.2, 12.0, 0.5);
      put(millstoneSet(), 2.0, 8.4, 0.6);
      put(woodpile(), 15.5, 11.5, 1.2);
      put(noticeBoard(), -5.2, -6.4, faceYaw(-5.2, -6.4));
      put(strawStack(), 19.0, 13.0, 0.4);
      put(waterStand(), 7.2, 3.0, 0.5);

      // ---- the inn on the east side of the square, facing it
      const innP = at(10.5, -9.5);
      const innObj = inn({ signKey: 'sign.willowInn' });
      innObj.group.position.set(innP.x, field.sample(innP.x, innP.z), innP.z);
      innObj.group.rotation.y = yaw + faceYaw(10.5, -9.5);
      tg.add(innObj.group);
      for (const l of innObj.lanterns) state.lanterns.push(l);
      blockers.push({ x: innP.x, z: innP.z, r: 4.6, y0: gy(field, innP.x, innP.z), y1: gy(field, innP.x, innP.z) + 6 });

      // ---- grandma's house and her jar terrace
      const gh = at(-17.0, -3.0);
      const ghObj = hanok({ w: 6.0, d: 4.4, wallH: 2.3, bays: 3, doorBay: 1 });
      ghObj.group.position.set(gh.x, field.sample(gh.x, gh.z), gh.z);
      ghObj.group.rotation.y = yaw + faceYaw(-17.0, -3.0);
      tg.add(ghObj.group);
      // the clay flue of the ondol
      {
        const parts = new Parts();
        parts.add(G.cyl8, M.clay, 0, 0.9, 0, 0, 0, 0, 0.22, 1.8, 0.22);
        const flue = parts.bake();
        const p = at(-19.0, -5.2);
        flue.position.set(p.x, field.sample(p.x, p.z), p.z);
        tg.add(flue);
      }
      blockers.push({ x: gh.x, z: gh.z, r: 3.8, y0: gy(field, gh.x, gh.z), y1: gy(field, gh.x, gh.z) + 5 });
      put(jangdokdae({ count: 7 }).group, -13.0, -1.0, 1.15);
      // a low wall between the yard and the lane
      const wallPts = [[-20, 2], [-14.5, 3.2], [-11.5, 4.4]];
      const W = [];
      for (const [dx, dz] of wallPts) { const p = at(dx, dz); W.push([p.x, p.z]); }
      tg.add(stoneWall(W, 0.9, 0.45));

      // ---- the shop on the north side, facing the square
      const sp = at(-2.0, -15.5);
      const shopObj = shopStall({ signKey: 'sign.willowShop' });
      shopObj.group.position.set(sp.x, field.sample(sp.x, sp.z), sp.z);
      shopObj.group.rotation.y = yaw + faceYaw(-2.0, -15.5);
      tg.add(shopObj.group);
      blockers.push({ x: sp.x, z: sp.z, r: 3.4, y0: gy(field, sp.x, sp.z), y1: gy(field, sp.x, sp.z) + 4 });
      // the storehouse behind the stall
      const st = at(-2.0, -19.4);
      const stObj = hanok({ w: 4.4, d: 3.2, wallH: 2.1, bays: 2, doorBay: 0 });
      stObj.group.position.set(st.x, field.sample(st.x, st.z), st.z);
      stObj.group.rotation.y = yaw + faceYaw(-2.0, -19.4);
      tg.add(stObj.group);
      blockers.push({ x: st.x, z: st.z, r: 2.7, y0: gy(field, st.x, st.z), y1: gy(field, st.x, st.z) + 5 });

      // ---- the smithy at the east edge, its fire turned away from the roofs
      const sm = at(18.0, 6.5);
      const smObj = smithy({ signKey: 'sign.willowSmith' });
      smObj.group.position.set(sm.x, field.sample(sm.x, sm.z), sm.z);
      smObj.group.rotation.y = yaw + faceYaw(18.0, 6.5);
      tg.add(smObj.group);
      blockers.push({ x: sm.x, z: sm.z, r: 3.4, y0: gy(field, sm.x, sm.z), y1: gy(field, sm.x, sm.z) + 4 });

      // ---- houses around the lane
      const houses = [
        [-21.0, 11.0, 5.6, 4.2, 0.9], [-14.0, 17.0, 5.2, 4.0, 0.5], [1.5, 18.5, 5.4, 4.2, -0.2],
        [13.0, 16.0, 5.0, 3.9, -0.7], [-22.0, -12.5, 5.2, 4.0, 1.9], [20.0, -6.0, 5.4, 4.2, 2.5],
      ];
      for (let i = 0; i < houses.length; i++) {
        const [dx, dz, w, d, ry] = houses[i];
        const hp = at(dx, dz);
        const hObj = hanok({ w, d, wallH: 2.25, bays: i % 3 === 2 ? 2 : 3, doorBay: 1, thatch: i === 1 });
        hObj.group.position.set(hp.x, field.sample(hp.x, hp.z), hp.z);
        hObj.group.rotation.y = yaw + faceYaw(dx, dz) + ry * 0.12;
        tg.add(hObj.group);
        blockers.push({ x: hp.x, z: hp.z, r: Math.max(w, d) * 0.52, y0: gy(field, hp.x, hp.z), y1: gy(field, hp.x, hp.z) + 4.5 });
      }

      // ---- the vegetable garden with its wall, and the potter's kiln beyond
      put(garden({ w: 6.6, d: 4.2 }), -13.0, 22.0, 0.18);
      const gwall = [[-17.5, 18.6], [-8.5, 19.2]];
      const GW = gwall.map(([dx, dz]) => { const p = at(dx, dz); return [p.x, p.z]; });
      tg.add(stoneWall(GW, 0.8, 0.4));
      const kiln = potterKiln();
      const kp = at(22.0, -4.0);
      kiln.position.set(kp.x, field.sample(kp.x, kp.z), kp.z);
      kiln.rotation.y = yaw + 0.8;
      tg.add(kiln);
      blockers.push({ x: kp.x, z: kp.z, r: 2.6, y0: gy(field, kp.x, kp.z), y1: gy(field, kp.x, kp.z) + 3 });

      // ---- the lane gate and a pair of sotdae at the north entrance
      {
        const gp = at(0.4, -22.4);
        const gate = new THREE.Group();
        const parts = new Parts();
        for (const sx of [-1, 1]) parts.cyl(0.17, 3.0, M.woodDark, sx * 1.8, 1.5, 0, 0, 0, 0, G.cyl8);
        parts.box(4.2, 0.22, 0.22, M.woodDark, 0, 2.9, 0);
        parts.box(3.4, 0.14, 0.16, M.woodDark, 0, 2.35, 0);
        gate.add(parts.bake());
        const roof = giwaRoof(5.0, 1.6, 0.7, { mat: M.tile, ridgeMat: M.tileDark, underMat: M.woodDark, lift: 0.4 });
        roof.position.y = 3.1;
        gate.add(roof);
        gate.position.set(gp.x, field.sample(gp.x, gp.z), gp.z);
        gate.rotation.y = yaw;
        tg.add(gate);
        blockers.push({ x: gp.x + Math.cos(yaw) * 1.8, z: gp.z - Math.sin(yaw) * 1.8, r: 0.5, y0: gy(field, gp.x, gp.z), y1: gy(field, gp.x, gp.z) + 4 });
        blockers.push({ x: gp.x - Math.cos(yaw) * 1.8, z: gp.z + Math.sin(yaw) * 1.8, r: 0.5, y0: gy(field, gp.x, gp.z), y1: gy(field, gp.x, gp.z) + 4 });
      }
      put(sotdaePole({ h: 8.4 }), 3.2, -22.0, 0);
      put(sotdaePole({ h: 7.2 }), -3.0, -22.2, 0);

      // ---- lantern posts along the lane
      for (const [dx, dz] of [[4.6, -17.5], [-6.4, -11.0], [10.5, 10.5], [-4.0, 14.0]]) {
        put(lanternPost(), dx, dz, 0.4);
        const l = lantern(0.26);
        const p = at(dx + 0.56, dz);
        l.group.position.set(p.x, field.sample(p.x, p.z) + 2.35, p.z);
        tg.add(l.group);
        state.lanterns.push(l);
      }
    }

    if (town.id === 'charcoal') {
      // the clearing in the wood: kiln, inn, herb stall, two houses, the shrine stone
      const kp = at(-10.0, -10.0);
      const kiln = charcoalKiln();
      kiln.position.set(kp.x, field.sample(kp.x, kp.z), kp.z);
      kiln.rotation.y = yaw + 0.4;
      tg.add(kiln);
      blockers.push({ x: kp.x, z: kp.z, r: 2.8, y0: gy(field, kp.x, kp.z), y1: gy(field, kp.x, kp.z) + 3.4 });

      const innP = at(8.2, -6.4);
      const innObj = inn({ w: 6.0, d: 4.4, signKey: 'sign.charcoalInn' });
      innObj.group.position.set(innP.x, field.sample(innP.x, innP.z), innP.z);
      innObj.group.rotation.y = yaw + faceYaw(8.2, -6.4);
      tg.add(innObj.group);
      for (const l of innObj.lanterns) state.lanterns.push(l);
      blockers.push({ x: innP.x, z: innP.z, r: 3.6, y0: gy(field, innP.x, innP.z), y1: gy(field, innP.x, innP.z) + 5 });

      // the herb stall
      const sp = at(-4.0, 4.6);
      const shopObj = shopStall({ w: 4.2, d: 2.6, signKey: 'sign.charcoalShop' });
      shopObj.group.position.set(sp.x, field.sample(sp.x, sp.z), sp.z);
      shopObj.group.rotation.y = yaw + faceYaw(-4.0, 4.6);
      tg.add(shopObj.group);
      blockers.push({ x: sp.x, z: sp.z, r: 2.9, y0: gy(field, sp.x, sp.z), y1: gy(field, sp.x, sp.z) + 4 });

      // two thatched houses
      for (const [dx, dz, ry, w, d] of [[-15.0, 5.0, 0.7, 4.6, 3.6], [12.5, 8.0, -0.5, 4.4, 3.4]]) {
        const hp = at(dx, dz);
        const hObj = hanok({ w, d, wallH: 2.0, bays: 2, doorBay: 0, thatch: true });
        hObj.group.position.set(hp.x, field.sample(hp.x, hp.z), hp.z);
        hObj.group.rotation.y = yaw + faceYaw(dx, dz) + ry * 0.15;
        tg.add(hObj.group);
        blockers.push({ x: hp.x, z: hp.z, r: Math.max(w, d) * 0.52, y0: gy(field, hp.x, hp.z), y1: gy(field, hp.x, hp.z) + 4 });
      }
      put(woodpile(), 2.0, -13.0, 0.2);
      put(woodpile(), 3.4, -13.6, 1.1);
      put(dryingRack(), -1.0, 9.0, 0.3);
      put(bench(), 4.2, -1.6, 0.9);
      put(millstoneSet(), -4.0, -1.0, 0.4);
      put(strawStack(), 5.0, 5.4, 0.7);
      put(waterStand(), -5.6, 1.0, 0.2);
      put(noticeBoard(), -1.6, -2.8, faceYaw(-1.6, -2.8));

      // the shrine stone at the edge of the clearing
      const shp = at(16.0, -12.0);
      const shr = shrine();
      shr.position.set(shp.x, field.sample(shp.x, shp.z), shp.z);
      shr.rotation.y = yaw - 0.9;
      shr.scale.setScalar(0.72);
      tg.add(shr);

      // the lane gate: two plain posts and a branch lintel
      const gp = at(-2.0, -17.6);
      const gate = new THREE.Group();
      const parts = new Parts();
      for (const sx of [-1, 1]) parts.cyl(0.14, 2.6, M.woodDark, sx * 1.6, 1.3, 0, 0, 0, 0, G.cyl8);
      parts.box(3.7, 0.18, 0.2, M.woodDark, 0, 2.5, 0);
      gate.add(parts.bake());
      gate.position.set(gp.x, field.sample(gp.x, gp.z), gp.z);
      gate.rotation.y = yaw;
      tg.add(gate);
      put(sotdaePole({ h: 6.4 }), 3.0, -17.2, 0);

      for (const [dx, dz] of [[1.0, -8.0], [-8.0, 1.0], [11.0, -12.0]]) {
        put(lanternPost(), dx, dz, -0.3);
        const l = lantern(0.24);
        const p = at(dx + 0.56, dz);
        l.group.position.set(p.x, field.sample(p.x, p.z) + 2.35, p.z);
        tg.add(l.group);
        state.lanterns.push(l);
      }
    }
  }

  // ------------------------------------------------------------ the sotdae ridge
  {
    const s = SOTDAE;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    const at = (dx, dz) => ({ x: s.x + dx * c + dz * sn, z: s.z - dx * sn + dz * c });
    const tg = new THREE.Group();
    tg.name = 'sotdae-ridge';
    root.add(tg);
    const put = (obj, dx, dz, ry = 0, yOff = 0) => {
      const p = at(dx, dz);
      obj.position.set(p.x, field.sample(p.x, p.z) + yOff, p.z);
      obj.rotation.y = s.yaw + ry;
      tg.add(obj);
      return obj;
    };
    // three great poles, the tallest in the middle
    {
      const yard = yardDisc(10.5);
      const yp = at(0, 0.6);
      yard.position.set(yp.x, field.sample(yp.x, yp.z) + 0.06, yp.z);
      tg.add(yard);
    }
    put(sotdaePole({ h: 12.5 }), 0, 0, 0.2);    put(sotdaePole({ h: 9.6 }), -3.4, 1.4, -0.3);
    put(sotdaePole({ h: 8.2 }), 3.6, 1.1, 0.6);
    // the shrine and its candles
    const shr = shrine();
    shr.scale.setScalar(0.85);
    put(shr, -1.6, -3.6, 0.5);
    // the cairn: stones piled by every passing walker
    {
      const parts = new Parts();
      const rr = mulberry32(4411);
      for (let i = 0; i < 22; i++) {
        const a = rr() * 6.28, r = rr() * 0.9;
        const y = (i / 22) * 1.5;
        parts.add(G.sphere, i % 3 ? M.stoneFlat : M.stone,
          Math.cos(a) * r * (1 - y / 2.2), 0.16 + y, Math.sin(a) * r * (1 - y / 2.2),
          rr(), rr(), rr(), 0.20 + rr() * 0.12, 0.14 + rr() * 0.08, 0.20 + rr() * 0.12);
      }
      put(parts.bake(), 4.6, -1.6, 0.2);
    }
    // a low wall that bows around the terrace
    {
      const pts = [[-6.0, -5.6], [-6.4, -1.0], [-5.6, 3.4], [0, 5.4], [5.6, 3.4]];
      const W = pts.map(([dx, dz]) => { const p = at(dx, dz); return [p.x, p.z]; });
      tg.add(stoneWall(W, 0.75, 0.4));
    }
    put(bench(), -4.2, 2.2, 1.2);
    put(dryingRack(), 6.4, 3.0, 0.8);
    // strips of cloth tied to a rope between two posts: a wish line
    {
      const parts = new Parts();
      const pa = at(-4.4, -6.2), pb = at(4.8, -5.6);
      parts.cyl(0.05, 1.8, M.woodDark, 0, 0.9, 0, 0, 0, 0, G.cyl6);
      put(parts.bake(), -4.4, -6.2, 0.1);
      const parts2 = new Parts();
      parts2.cyl(0.05, 1.8, M.woodDark, 0, 0.9, 0, 0, 0, 0, G.cyl6);
      put(parts2.bake(), 4.8, -5.6, 0.1);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, Math.hypot(pb.x - pa.x, pb.z - pa.z), 4), M.cloth);
      rope.position.set((pa.x + pb.x) / 2, field.sample(pa.x, pa.z) + 1.7, (pa.z + pb.z) / 2);
      rope.rotation.z = Math.PI / 2;
      rope.rotation.y = -Math.atan2(pb.z - pa.z, pb.x - pa.x);
      tg.add(rope);
      const cloths = new Parts();
      for (let i = 0; i < 12; i++) {
        const t2 = 0.08 + (i / 11) * 0.84;
        const x = pa.x + (pb.x - pa.x) * t2, z = pa.z + (pb.z - pa.z) * t2;
        const y = field.sample(x, z) + 1.42;
        cloths.box(0.16, 0.34, 0.02, i % 3 === 0 ? M.clothRed : i % 3 === 1 ? M.cloth : M.clothBlue, x, y - 0.17, z, 0, -Math.atan2(pb.z - pa.z, pb.x - pa.x), 0);
      }
      tg.add(cloths.bake());
    }
  }

  // ---------------------------------------------------------------- keepers
  const npcList = [];
  const FOLK = {
    willowShop: {
      name: 'npc.folk.willowShop.name', title: 'npc.folk.willowShop.title',
      colors: { cloth: 0x4e5a6a, clothDark: 0x2c3440, skin: 0xd0a988, hair: 0x2c231d, height: 1.66 },
      shop: {
        buy: [
          { id: 'potion', nameKey: 'item.potion.name', descKey: 'item.potion.desc', price: 8, kind: 'heal', amount: 35 },
          { id: 'potionBig', nameKey: 'item.potionBig.name', descKey: 'item.potionBig.desc', price: 18, kind: 'healFull' },
          { id: 'ward', nameKey: 'item.ward.name', descKey: 'item.ward.desc', price: 30, kind: 'maxhp', amount: 20, max: 5 },
        ],
        sell: [
          { mat: 'iron', nameKey: 'mountain.ore.iron', price: 4 },
          { mat: 'frost', nameKey: 'mountain.ore.frost', price: 6 },
          { mat: 'sun', nameKey: 'desert.crystal.name', price: 5 },
          { mat: 'crystal', nameKey: 'cave.crystal.name', price: 7 },
        ],
      },
    },
    willowInn: {
      name: 'npc.folk.willowInn.name', title: 'npc.folk.willowInn.title',
      colors: { cloth: 0x6a4a52, clothDark: 0x3a2830, skin: 0xd6ae8c, hair: 0x3b2c22, height: 1.7 },
      inn: { room: 10, yard: 30 }, talk: 'willowInn',
    },
    willowSmith: {
      name: 'npc.folk.willowSmith.name', title: 'npc.folk.willowSmith.title',
      colors: { cloth: 0x4a4038, clothDark: 0x2b2620, skin: 0xb98a63, hair: 0x2a221c, height: 1.78, build: 1.08 },
      talk: 'willowSmith', forge: true,
    },
    willowGrandma: {
      name: 'npc.folk.willowGrandma.name', title: 'npc.folk.willowGrandma.title',
      colors: { cloth: 0xc9bda6, clothDark: 0x8e846f, skin: 0xc9a385, hair: 0xd8d2c6, height: 1.52, robe: true },
      talk: 'willowGrandma',
    },
    willowChild: {
      name: 'npc.folk.willowChild.name', title: 'npc.folk.willowChild.title',
      colors: { cloth: 0x8a6a3e, clothDark: 0x4e3a22, skin: 0xd8b294, hair: 0x241c18, height: 1.14 },
      talk: 'willowChild', child: true,
    },
    charcoalShop: {
      name: 'npc.folk.charcoalShop.name', title: 'npc.folk.charcoalShop.title',
      colors: { cloth: 0x4a5a44, clothDark: 0x2a3428, skin: 0xc49c7c, hair: 0x2f2620, height: 1.64 },
      shop: {
        buy: [
          { id: 'potion', nameKey: 'item.potion.name', descKey: 'item.potion.desc', price: 7, kind: 'heal', amount: 35 },
          { id: 'tonic', nameKey: 'item.tonic.name', descKey: 'item.tonic.desc', price: 14, kind: 'heal', amount: 60 },
          { id: 'ward', nameKey: 'item.ward.name', descKey: 'item.ward.desc', price: 34, kind: 'maxhp', amount: 20, max: 5 },
        ],
        sell: [
          { mat: 'iron', nameKey: 'mountain.ore.iron', price: 4 },
          { mat: 'frost', nameKey: 'mountain.ore.frost', price: 7 },
          { mat: 'sun', nameKey: 'desert.crystal.name', price: 5 },
          { mat: 'crystal', nameKey: 'cave.crystal.name', price: 8 },
        ],
      },
    },
    charcoalInn: {
      name: 'npc.folk.charcoalInn.name', title: 'npc.folk.charcoalInn.title',
      colors: { cloth: 0x5a4a3e, clothDark: 0x332a22, skin: 0xcaa182, hair: 0x33281f, height: 1.69 },
      inn: { room: 8, yard: 30 }, talk: 'charcoalInn',
    },
    charcoalBurner: {
      name: 'npc.folk.charcoalBurner.name', title: 'npc.folk.charcoalBurner.title',
      colors: { cloth: 0x3c3a35, clothDark: 0x232220, skin: 0xa07a5a, hair: 0x241c18, height: 1.74, build: 1.05 },
      talk: 'charcoalBurner', jige: true,
    },
  };

  for (const svc of SERVICES) {
    const f = FOLK[svc.key];
    if (!f) continue;
    const y = field.sample(svc.npcX, svc.npcZ);
    const rig = buildHumanoid({
      cloth: f.colors.cloth, clothDark: f.colors.clothDark, gold: 0x8a7038,
      skin: f.colors.skin, hair: f.colors.hair, height: f.colors.height,
      hood: false, robe: !!f.colors.robe, cloak: false, leather: 0x4a3626, steel: 0x8d9298,
      detail: detail * 0.5, build: f.colors.build || 1.0,
    });
    rig.root.position.set(svc.npcX, y, svc.npcZ);
    rig.root.rotation.y = svc.facing;
    root.add(rig.root);
    // a straw hat for the trades, a headscarf for the grandmother
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xc4a86a, map: T.thatch, roughness: 1, side: THREE.DoubleSide });
    if (svc.role === 'talk' && svc.key !== 'willowGrandma') {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.22, 12, 1, true), hatMat);
      hat.position.y = 1.62 * (f.colors.height / 1.78) + 0.02;
      rig.head.add(hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 12, 1, true), hatMat);
      brim.position.y = 1.55 * (f.colors.height / 1.78);
      rig.head.add(brim);
    }
    if (svc.key === 'willowGrandma') {
      const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 1 }));
      scarf.position.set(0, 0.06, -0.02);
      scarf.scale.set(1.02, 0.88, 1.05);
      rig.head.add(scarf);
    }
    if (f.jige) {
      // the A-frame carrier on the woodcutter's back
      const parts = new Parts();
      parts.cyl(0.04, 1.5, M.woodDark, -0.16, 0.1, -0.24, 0.25, 0, 0.1, G.cyl6);
      parts.cyl(0.04, 1.5, M.woodDark, 0.16, 0.1, -0.24, 0.25, 0, -0.1, G.cyl6);
      parts.box(0.5, 0.04, 0.5, M.woodDark, 0, -0.4, -0.42);
      const jige = parts.bake();
      jige.position.set(0, 0.95, 0);
      rig.spine.add(jige);
    }
    // a work prop at the hand: hammer, ladle, basket, staff
    if (svc.key === 'willowSmith') {
      const parts = new Parts();
      parts.cyl(0.028, 0.5, M.wood, 0, -0.25, 0, 0, 0, 0, G.cyl6);
      parts.box(0.7, 0.7, 0.7, M.steel, 0, -0.52, 0);
      const hammer = parts.bake();
      hammer.rotation.z = 0.4;
      rig.armR.wrist.add(hammer);
    }
    if (svc.key === 'willowGrandma') {
      const parts = new Parts();
      parts.cyl(0.03, 1.5, M.woodDark, 0, -0.7, 0, 0, 0, 0, G.cyl6);
      const cane = parts.bake();
      cane.position.set(0.16, 0.0, 0.06);
      rig.root.add(cane);
    }
    npcList.push({
      ...f, id: svc.id, key: svc.key, role: svc.role, svc,
      x: svc.npcX, z: svc.npcZ, y, facing: svc.facing,
      rig, anim: rng() * 9, dist: 0, talking: false, home: { x: svc.npcX, z: svc.npcZ },
    });
    blockers.push({ x: svc.npcX, z: svc.npcZ, r: 0.55, y0: y, y1: y + 2 });
  }

  // ------------------------------------------------------------- the memory
  const STORE = 'aetheria.towns';
  const load = () => {
    const base = { v: 1, ward: 0, folk: {}, flags: {}, met: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && raw.v) return { ...base, ...raw, folk: { ...(raw.folk || {}) }, flags: { ...(raw.flags || {}) }, met: { ...(raw.met || {}) } };
    } catch (e) { /* private mode */ }
    return base;
  };
  const saveData = load();
  const persist = () => {
    try { localStorage.setItem(STORE, JSON.stringify(saveData)); } catch (e) { /* ignore */ }
  };

  // ------------------------------------------------------------ folk tongues
  const FOLK_NODES = {
    willowSmith: {
      hello: { text: 'dlg.willowSmith.hello', options: ['forge', 'ore', 'bye'] },
      again: { text: 'dlg.willowSmith.again', options: ['forge', 'ore', 'bye'] },
      forge: {
        text: 'dlg.willowSmith.forge',
        options: [{ id: 'ore', key: 'dlg.willowSmith.opt.ore' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      ore: {
        text: 'dlg.willowSmith.ore',
        options: [{ id: 'forge', key: 'dlg.willowSmith.opt.forge' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.willowSmith.bye', options: ['close'] },
    },
    willowGrandma: {
      hello: { text: 'dlg.willowGrandma.hello', options: ['jars', 'recipe', 'village', 'bye'] },
      again: { text: 'dlg.willowGrandma.again', options: ['jars', 'recipe', 'village', 'bye'] },
      jars: {
        text: 'dlg.willowGrandma.jars',
        options: [{ id: 'recipe', key: 'dlg.willowGrandma.opt.recipe' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      recipe: {
        text: (c) => (c.flags.grandmaRecipe ? 'dlg.willowGrandma.recipe.known' : 'dlg.willowGrandma.recipe'),
        set: (c) => { if (!c.flags.grandmaRecipe) { c.flags.grandmaRecipe = true; saveData.flags = c.flags; persist(); } },
        options: [{ id: 'village', key: 'dlg.willowGrandma.opt.village' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      village: {
        text: 'dlg.willowGrandma.village',
        options: [{ id: 'jars', key: 'dlg.willowGrandma.opt.jars' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.willowGrandma.bye', options: ['close'] },
    },
    willowChild: {
      hello: { text: 'dlg.willowChild.hello', options: ['birds', 'wish', 'bye'] },
      again: { text: 'dlg.willowChild.again', options: ['birds', 'wish', 'bye'] },
      birds: {
        text: 'dlg.willowChild.birds',
        options: [{ id: 'wish', key: 'dlg.willowChild.opt.wish' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      wish: {
        text: 'dlg.willowChild.wish',
        options: [{ id: 'birds', key: 'dlg.willowChild.opt.birds' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.willowChild.bye', options: ['close'] },
    },
    charcoalBurner: {
      hello: { text: 'dlg.charcoalBurner.hello', options: ['kiln', 'forest', 'bye'] },
      again: { text: 'dlg.charcoalBurner.again', options: ['kiln', 'forest', 'bye'] },
      kiln: {
        text: 'dlg.charcoalBurner.kiln',
        options: [{ id: 'forest', key: 'dlg.charcoalBurner.opt.forest' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      forest: {
        text: 'dlg.charcoalBurner.forest',
        options: [{ id: 'kiln', key: 'dlg.charcoalBurner.opt.kiln' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.charcoalBurner.bye', options: ['close'] },
    },
    willowInn: {
      hello: { text: 'dlg.willowInn.hello', options: ['story', 'room', 'bye'] },
      again: { text: 'dlg.willowInn.again', options: ['story', 'room', 'bye'] },
      story: {
        text: 'dlg.willowInn.story',
        options: [{ id: 'room', key: 'inn.room' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      room: {
        text: 'dlg.willowInn.room',
        options: [{ id: 'story', key: 'dlg.story.opt.story' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.willowInn.bye', options: ['close'] },
    },
    charcoalInn: {
      hello: { text: 'dlg.charcoalInn.hello', options: ['story', 'room', 'bye'] },
      again: { text: 'dlg.charcoalInn.again', options: ['story', 'room', 'bye'] },
      story: {
        text: 'dlg.charcoalInn.story',
        options: [{ id: 'room', key: 'inn.room' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      room: {
        text: 'dlg.charcoalInn.room',
        options: [{ id: 'story', key: 'dlg.story.opt.story' }, { id: 'bye', key: 'dlg.common.bye' }],
      },
      bye: { text: 'dlg.charcoalInn.bye', options: ['close'] },
    },
  };
  const OPT_LABEL = {
    forge: 'dlg.willowSmith.opt.forge', ore: 'dlg.willowSmith.opt.ore',
    jars: 'dlg.willowGrandma.opt.jars', recipe: 'dlg.willowGrandma.opt.recipe',
    village: 'dlg.willowGrandma.opt.village',
    birds: 'dlg.willowChild.opt.birds', wish: 'dlg.willowChild.opt.wish',
    kiln: 'dlg.charcoalBurner.opt.kiln', forest: 'dlg.charcoalBurner.opt.forest',
    story: 'dlg.story.opt.story', room: 'inn.room',
    bye: 'dlg.common.bye', close: 'dlg.common.close',
  };

  let talk = null; // { npc, node }

  function folkView() {
    if (!talk) return null;
    const npc = talk.npc;
    const table = FOLK_NODES[npc.talk];
    const node = table[talk.node];
    if (!node) return null;
    const met = saveData.met[npc.talk] || 0;
    const c = { flags: saveData.flags, met };
    // the words are chosen by what was true before this talk, then the choice
    // is written: asking for the recipe shows the promise, the next visit the
    // reminder
    const textKey = typeof node.text === 'function' ? node.text(c) : node.text;
    if (node.set) node.set(c);
    const opts = [];
    for (const o of node.options) {
      if (o === 'close') { opts.push({ id: 'close', label: t('dlg.common.close') }); continue; }
      const id = typeof o === 'string' ? o : o.id;
      const key = typeof o === 'string' ? OPT_LABEL[id] : o.key;
      const next = typeof o === 'string' ? id : o.next || o.id;
      opts.push({ id, label: t(key), next });
      if (opts.length >= 3) break;
    }
    return {
      node: talk.node,
      speaker: t(npc.name),
      title: t(npc.title),
      text: t(textKey),
      face: npc.key,
      options: opts.map((o) => ({ id: o.id, label: o.label })),
      talks: met,
      textKey,
    };
  }

  function folkStart(npc) {
    const met = saveData.met[npc.talk] || 0;
    saveData.met[npc.talk] = met + 1;
    persist();
    talk = { npc, node: met > 0 ? 'again' : 'hello' };
    npc.talking = true;
    return folkView();
  }

  function folkPick(id) {
    if (!talk) return null;
    const npc = talk.npc;
    const table = FOLK_NODES[npc.talk];
    const node = table[talk.node];
    if (!node) { talk = null; return null; }
    if (id === 'close') { folkEnd(); return null; }
    const opt = node.options.find((o) => (typeof o === 'string' ? o === id : o.id === id));
    if (!opt) return folkView();
    const next = typeof opt === 'string' ? opt : opt.next || opt.id;
    if (!table[next]) { folkEnd(); return null; }
    talk.node = next;
    return folkView();
  }

  function folkEnd() {
    if (talk && talk.npc) talk.npc.talking = false;
    talk = null;
  }

  // --------------------------------------------------------------- the shop
  function spend(game, coins) {
    game.coins -= coins;
    if (game.ui) game.ui.setPurse(game.coins, game.shards);
  }

  function buyItem(item, game) {
    if (!game) return { ok: false, reason: 'none' };
    if (item.kind === 'maxhp' && saveData.ward >= item.max) return { ok: false, reason: 'max' };
    if (item.kind !== 'maxhp' && game.hp >= game.hpMax) return { ok: false, reason: 'full' };
    if (game.coins < item.price) return { ok: false, reason: 'coins' };
    spend(game, item.price);
    if (item.kind === 'heal') {
      game.hp = Math.min(game.hpMax, game.hp + item.amount);
      game.ui.setHp(game.hp, game.hpMax);
    } else if (item.kind === 'healFull') {
      game.hp = game.hpMax;
      game.ui.setHp(game.hp, game.hpMax);
    } else if (item.kind === 'maxhp') {
      saveData.ward += 1;
      persist();
      game.hpMax = 100 + saveData.ward * item.amount;
      game.hp = game.hpMax;
      game.ui.setHp(game.hp, game.hpMax);
    }
    return { ok: true, ward: saveData.ward, hp: game.hp, hpMax: game.hpMax, coins: game.coins };
  }

  function sellMat(entry, game) {
    if (!game) return { ok: false };
    const have = game.materials[entry.mat] || 0;
    if (have <= 0) return { ok: false, reason: 'none', materials: { ...game.materials } };
    game.materials[entry.mat] = have - 1;
    game.coins += entry.price;
    game.shards += 0;
    if (game.ui) game.ui.setPurse(game.coins, game.shards);
    return { ok: true, coins: game.coins, materials: { ...game.materials }, got: entry.price };
  }

  // ----------------------------------------------------------------- the inn
  let sleeping = false;
  function rest(kind, game) {
    if (!game || sleeping) return { ok: false, reason: 'busy' };
    if (kind === 'yard') {
      if (game.hp >= game.hpMax) return { ok: false, reason: 'full' };
      const before = game.hp;
      game.hp = Math.min(game.hpMax, game.hp + 30);
      game.ui.setHp(game.hp, game.hpMax);
      return { ok: true, hp: game.hp, healed: game.hp - before };
    }
    // a room: pay, sleep through the dark, wake at dawn with everything mended
    if (game.coins < 10) return { ok: false, reason: 'coins' };
    spend(game, 10);
    sleeping = true;
    game.ui.caveFade(1);
    setTimeout(() => {
      game.hp = game.hpMax;
      game.timeOfDay = 0.27;
      game.sky.setTimeOfDay(0.27);
      if (game.ui.el.tod) game.ui.el.tod.value = 27;
      game.ui.setHp(game.hp, game.hpMax);
      game.ui.caveFade(0);
      if (game.cinematic) {
        game.cinematic.playMoment(t('inn.morning'), t('inn.morningSub'), 3200);
      }
      if (game.ui) game.ui.showToast(t('inn.morning'), t('inn.morningSub'), 4200);
      setTimeout(() => { sleeping = false; }, 1200);
    }, 900);
    return { ok: true, sleeping: true, coins: game.coins };
  }

  // ------------------------------------------------------------- each frame
  const tmpV = new THREE.Vector3();
  function update(dt, player, night = 0) {
    const want = Math.min(1, Math.max(0, night));
    // the lanterns come up as the sun goes down
    const lv = 0.10 + want * 0.9;
    for (const l of animated.lanterns) {
      l.paper.emissiveIntensity = 0.25 + want * 2.4;
      if (l.light) l.light.intensity = lv * 6.5;
    }
    for (const st of Object.values(townState)) {
      for (const l of st.lanterns) {
        l.paper.emissiveIntensity = 0.3 + want * 2.6;
      }
    }
    for (const f of animated.fires) {
      f.light.intensity = (f.base || 10) * (0.7 + Math.sin(performance.now() * 0.004) * 0.18) * (0.55 + want * 0.45);
    }
    for (const h of animated.hearths) {
      h.intensity = (0.8 + want * 4.4) * (0.85 + Math.sin(performance.now() * 0.0021) * 0.12);
    }
    // the paper windows come alight at night too
    const paperGlow = 0.05 + want * 1.15;
    if (Math.abs((M.paper.emissiveIntensity || 0) - paperGlow) > 0.01) M.paper.emissiveIntensity = paperGlow;

    // the keepers: breath, a look at the mage, the work of their hands
    for (const n of npcList) {
      n.anim += dt;
      const t2 = n.anim;
      const d = Math.hypot(player.pos.x - n.x, player.pos.z - n.z);
      n.dist = d;
      // a keeper is drawn only when he can be seen: two towns and their people
      // never cost the frame at once
      const vis = d < 90 || n.talking;
      if (n.rig.root.visible !== vis) n.rig.root.visible = vis;
      const wantYaw = Math.atan2(player.pos.x - n.x, player.pos.z - n.z);
      let diff = wantYaw - n.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (d < 11 && !n.talking) n.rig.root.rotation.y += diff * Math.min(1, 3.2 * dt);
      // breathing and a slow weight shift
      n.rig.spine.rotation.x = 0.04 + Math.sin(t2 * 1.05 + n.x) * 0.013;
      n.rig.head.rotation.y = Math.sin(t2 * 0.33 + n.z) * 0.18;
      n.rig.legL.hip.rotation.x = Math.sin(t2 * 0.4 + n.x) * 0.03;
      n.rig.legR.hip.rotation.x = -Math.sin(t2 * 0.4 + n.x) * 0.03;
      if (n.forge) {
        // the hammer: a slow lift and a strike, with the arm following
        const ph = (t2 * 1.35) % 1;
        const swing = ph < 0.55 ? -0.9 - ph * 1.4 : -0.2 + Math.sin((ph - 0.55) / 0.45 * Math.PI) * 0.9;
        n.rig.armR.shoulder.rotation.x = swing;
        n.rig.armR.elbow.rotation.x = -0.5 + Math.sin(t2 * 1.35) * 0.2;
        n.rig.spine.rotation.x = 0.08 + (ph < 0.55 ? 0.1 : -0.02);
      } else if (n.role === 'shop') {
        n.rig.armL.shoulder.rotation.x = -0.5 + Math.sin(t2 * 0.9) * 0.18;
        n.rig.armR.shoulder.rotation.x = -0.25 + Math.sin(t2 * 0.7 + 1.2) * 0.12;
      } else if (n.role === 'inn') {
        n.rig.armR.shoulder.rotation.x = -0.55 + Math.sin(t2 * 1.1) * 0.22;
        n.rig.armR.elbow.rotation.x = -0.8 + Math.sin(t2 * 1.1 + 0.4) * 0.3;
      } else if (n.talk === 'willowChild') {
        n.rig.armL.shoulder.rotation.x = -0.3 + Math.sin(t2 * 1.6) * 0.3;
        n.rig.armR.shoulder.rotation.x = -0.3 - Math.sin(t2 * 1.6) * 0.3;
        n.rig.root.position.y = n.y + Math.abs(Math.sin(t2 * 1.6)) * 0.035;
      } else {
        n.rig.armL.shoulder.rotation.x = -0.12 + Math.sin(t2 * 0.8) * 0.05;
        n.rig.armR.shoulder.rotation.x = -0.12 - Math.sin(t2 * 0.8) * 0.05;
      }
    }
    void tmpV;
  }

  function nearestNpc(pos, r = 3.6) {
    let best = null, bd = r;
    for (const n of npcList) {
      const d = Math.hypot(pos.x - n.x, pos.z - n.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  // the sign over each shop and inn, repainted in the tongue that is on now
  function applyLocale() {
    for (const s of signs) s.draw();
  }

  function snapshot() {
    return {
      towns: TOWNS.map((t) => ({
        id: t.id, x: +t.x.toFixed(1), z: +t.z.toFixed(1), r: t.r, y: +field.sample(t.x, t.z).toFixed(1),
        region: game && game.region,
      })),
      npcs: npcList.map((n) => ({
        id: n.id, key: n.key, role: n.role, x: +n.x.toFixed(1), z: +n.z.toFixed(1),
        dist: +(n.dist || 0).toFixed(1), talking: !!n.talking,
      })),
      ward: saveData.ward,
      met: { ...saveData.met },
      flags: { ...saveData.flags },
      talk: talk ? { npc: talk.npc.key, node: talk.node } : null,
      signs: signs.map((s) => ({ key: s.key, text: t(s.key) })),
      locale: getLocale(),
    };
  }

  return {
    root, towns: TOWNS, npcs: npcList, blockers, update, nearestNpc,
    shop: { buyItem, sellMat },
    inn: { rest },
    talk: { start: folkStart, pick: folkPick, end: folkEnd, view: folkView, get active() { return !!talk; } },
    save: saveData, persist,
    applyLocale, snapshot,
    get sleeping() { return sleeping; },
  };
}
