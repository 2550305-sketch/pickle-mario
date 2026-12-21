// The royal seat of Arden, at the head of the King's Road.
//
// The hall the king still holds is not a burnt shell: it is the palace as it
// stood before the long dusk — a high, light-filled marble hall on a marble
// podium, two tiers of tall arched windows down each side, a gallery above the
// arcade, a coffered ceiling of gilded ribs, and a throne of gold under a
// sunburst on the apse wall. The front opens through a portico onto a
// balustraded terrace, and that terrace looks out and down over the roofs of
// the village and the King's Road: from the windows of the hall the village is
// always below.
//
// Everything is procedural — marble, gilt and glass are generated here — and the
// whole thing is one group the prologue can open, light and shoot a camera
// through. Heights are local: y = 0 is the ground at the palace pad, +z is south
// (the gate, the road, the village), +x is east.
//
// 4x: the whole seat has been raised fourfold. Every architectural measure below
// (walls, windows, columns, towers, gates, throne, roof, chandeliers) is still
// written in the hall's own design measure and built into `arch`, a child group
// scaled by SCALE about the gate axis and the hall floor: the gatehouse stays at
// the head of the King's Road (z = 34) and the palace grows north, east and west
// from it — the facade now stands at z = -30 and the apse at z = -114. The
// people who stand in it (the king on his throne, the two guards) keep their own
// normal size and are placed in world space beside the scaled hall.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, noise2, fbm } from './noise.js';
import { buildHumanoid } from './humanoid.js';
import { PLACES } from './roads.js';
import { applyPbr } from './pbrtex.js';

export const PALACE = {
  x: PLACES.palace.x,          // 60 (design anchor)
  z: PLACES.palace.z,          // 10
  gateZ: 30,                   // the gatehouse stands on the fork of the road
  throne: { x: PLACES.palace.x, z: PLACES.palace.z - 7 },
  yard: { x: PLACES.palace.x, z: PLACES.palace.z + 10 },
};

// ---------------------------------------------------------------- 4x the seat
export const SCALE = 4;                 // every architectural measure ×4
export const AXIS_X = 46;               // world x of the palace axis (clear of the wind altar)
export const PIVOT_Z = 34;               // world z of the gatehouse (unchanged, on the King's Road)
const DESIGN_X = PALACE.x, DESIGN_Z = PALACE.z;

// ---------------------------------------------------------------- the measure
const H = {
  hx: 13.6,        // side wall centre line (half width of the hall)
  zF: 8.0,         // front wall centre line (local z)
  zB: -13.0,       // back wall centre line
  t: 0.9,          // wall thickness
  top: 15.6,       // head of the walls
  floor: 0.05,     // hall floor surface: a hand's step above the court, so no grass shows through
  gallery: 8.9,    // mezzanine floor
  cornice: 9.7,    // the band between the two window tiers
};
const TOWER = { x: 16.9, z: 5.2, w: 5.9, top: 22.6 };
const TERRACE = { z0: 8.5, z1: 15.4, x: 14.8, h: 1.08 };
const GATE = { z: PALACE.gateZ - PALACE.z + 4, towerX: 7.4, w: 15.0, h: 7.9, towerH: 10.2 };

const RM = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ palette
const C = {
  marble: 0xe0d8c7,        // the walls: warm ivory marble
  marbleDeep: 0xcfc6b2,
  floor: 0xd9d1be,         // polished floor
  ivory: 0xf0e9d9,         // plaster and ceiling
  gold: 0xd8b063,
  goldDeep: 0xa9822f,
  goldLight: 0xf0d9a2,
  blue: 0x2c3f78,          // Arden's royal blue
  crimson: 0x8e2434,       // the throne cushion
  slate: 0x5a6a7d,         // the roof: blue slate
  glass: 0xcfe4f2,
  skin: 0xd2a583,
};

// ---------------------------------------------------------------- textures
// A veined marble: a warm base, soft broad clouding, and thin dark veins that
// wander the tile, so a wall reads as one quarried block rather than a colour.
function marbleTexture(size, base, veinAmt) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const cloud = fbm(u * 3.2 + 1.7, v * 3.2 - 4.1, 4, 2.0, 0.5) * 0.5 + 0.5;
      const fine = noise2(u * 190 + 3.3, v * 190 - 7.1) * 0.5 + 0.5;
      const field = fbm(u * 2.1 - 5.3, v * 2.1 + 2.6, 3, 2.1, 0.55);
      const wav = Math.sin((u * 2.4 + v * 1.1) * Math.PI * 2.0 + field * 7.0);
      const vein = Math.pow(1 - Math.abs(wav), 26) * veinAmt;
      const vein2 = Math.pow(1 - Math.abs(Math.sin((u * 5.1 - v * 2.3) * Math.PI * 2 + field * 9.0)), 40) * veinAmt * 0.4;
      const shade = 1 - vein * 0.10 - vein2 * 0.06 + (cloud - 0.5) * 0.035 + (fine - 0.5) * 0.03;
      const i = (y * size + x) * 4;
      d[i] = Math.max(0, Math.min(255, base[0] * shade));
      d[i + 1] = Math.max(0, Math.min(255, base[1] * shade));
      d[i + 2] = Math.max(0, Math.min(255, base[2] * shade * 0.995));
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// A shallow sky probe, so gilt and polished marble have something to reflect:
// pale zenith, a warm band at the horizon, cream floor below.
function interiorEnv(size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size / 2;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, size / 2);
  grd.addColorStop(0.0, '#e8f0fa');
  grd.addColorStop(0.42, '#fff4e0');
  grd.addColorStop(0.52, '#ffe9c4');
  grd.addColorStop(0.62, '#e6d6b8');
  grd.addColorStop(1.0, '#c9b795');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size / 2);
  g.fillStyle = 'rgba(255,255,246,0.8)';
  for (const x of [0.10, 0.36, 0.62, 0.86]) g.fillRect(size * x, size * 0.30, size * 0.07, size * 0.20);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

// ---------------------------------------------------------------- materials
function makeMaterials(detail) {
  const tile = detail > 0.6 ? 512 : 256;
  const wallMap = marbleTexture(tile, [243, 236, 221], 0.7);
  // the seat is built at SCALE and the map repeats are in design units: the
  // veined marble keeps the density it had before the hall was raised fourfold
  wallMap.repeat.set(0.36 * SCALE, 0.36 * SCALE);
  const floorMap = marbleTexture(tile, [248, 243, 233], 0.5);
  floorMap.repeat.set(0.13 * SCALE, 0.13 * SCALE);
  const env = interiorEnv(64);
  const marble = new THREE.MeshStandardMaterial({
    map: wallMap, color: C.marble, roughness: 0.62, metalness: 0.0,
    envMap: env, envMapIntensity: 0.16,
  });
  const marbleDeep = new THREE.MeshStandardMaterial({
    map: wallMap, color: C.marbleDeep, roughness: 0.7, metalness: 0.0,
    envMap: env, envMapIntensity: 0.12,
  });
  const floor = new THREE.MeshStandardMaterial({
    map: floorMap, color: C.floor, roughness: 0.3, metalness: 0.04,
    envMap: env, envMapIntensity: 0.26,
  });
  const ivory = new THREE.MeshStandardMaterial({
    color: C.ivory, roughness: 0.86, metalness: 0.0, emissive: 0x14100a, emissiveIntensity: 1.0,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: C.gold, roughness: 0.3, metalness: 0.92, envMap: env, envMapIntensity: 0.9,
  });
  const goldDeep = new THREE.MeshStandardMaterial({
    color: C.goldDeep, roughness: 0.42, metalness: 0.85, envMap: env, envMapIntensity: 0.7,
  });
  const goldGlow = new THREE.MeshStandardMaterial({
    color: C.goldLight, roughness: 0.34, metalness: 0.8, envMap: env, envMapIntensity: 1.0,
    emissive: 0x3a2a0c, emissiveIntensity: 0.6,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: C.glass, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.11,
    envMap: env, envMapIntensity: 1.0, depthWrite: false, side: THREE.DoubleSide,
  });
  const blue = new THREE.MeshStandardMaterial({ color: C.blue, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
  const crimson = new THREE.MeshStandardMaterial({ color: C.crimson, roughness: 0.9, metalness: 0.05 });
  const slate = new THREE.MeshStandardMaterial({ color: C.slate, roughness: 0.6, metalness: 0.15, flatShading: true });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x7d5f33, roughness: 0.5, metalness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.95, metalness: 0.0 });
  const windowDark = new THREE.MeshStandardMaterial({
    color: 0x2f3b4a, roughness: 0.16, metalness: 0.25, envMap: env, envMapIntensity: 1.1, side: THREE.DoubleSide,
  });
  // M7: veined marble, gilt bronze and royal cloth get the shared PBR relief —
  // repeated SCALE times so the grain stays as fine on the 4x walls and velvet
  const P4 = { repeat: SCALE };
  applyPbr(marble, 'stone', { map: false, normal: 0.55, ...P4 });
  applyPbr(marbleDeep, 'stone', { map: false, normal: 0.55, ...P4 });
  applyPbr(floor, 'stone', { map: false, normal: 0.45, ...P4 });
  applyPbr(ivory, 'plaster', { normal: 0.5, ...P4 });
  applyPbr(gold, 'metal', { normal: 0.55, ...P4 });
  applyPbr(goldDeep, 'metal', { normal: 0.55, ...P4 });
  applyPbr(goldGlow, 'metal', { normal: 0.55, ...P4 });
  applyPbr(bronze, 'metal', { normal: 0.7, ...P4 });
  applyPbr(blue, 'fabric', P4);
  applyPbr(crimson, 'fabric', P4);
  applyPbr(slate, 'stone', { normal: 1.1, ...P4 });
  applyPbr(dark, 'stone', { normal: 0.8, ...P4 });
  slate.flatShading = false; slate.needsUpdate = true;
  return { env, marble, marbleDeep, floor, ivory, gold, goldDeep, goldGlow, glass, blue, crimson, slate, bronze, dark, windowDark };
}

// ---------------------------------------------------------------- geometry
// A wall with arched openings cut clean through it: one extruded slab, so a
// whole façade is one draw call and the windows are real holes with the light —
// and the village — beyond them.
function piercedWall(w, h, t, holes) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.lineTo(-w / 2, 0);
  for (const o of holes) {
    const p = new THREE.Path();
    if (o.circle) {
      p.absarc(o.x, o.y, o.r, 0, Math.PI * 2, true);
    } else {
      const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2;
      p.moveTo(x0, o.sill);
      p.lineTo(x0, o.spring);
      p.absarc(o.x, o.spring, o.w / 2, Math.PI, 0, true);
      p.lineTo(x1, o.sill);
      p.lineTo(x0, o.sill);
    }
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10, steps: 1 });
  g.translate(0, 0, -t / 2);
  return g;
}

// A hipped roof: ridge along x, four slopes.
function hipRoof(w, d, rise) {
  const x = w / 2, z = d / 2, y = rise;
  const rx = Math.max(0, x - z);
  const v = [
    -x, 0, z, x, 0, z, rx, y, 0, -rx, y, 0,
    x, 0, -z, -x, 0, -z, -rx, y, 0, rx, y, 0,
    -x, 0, z, -rx, y, 0, -x, 0, -z, -rx, y, 0,
    x, 0, -z, rx, y, 0, x, 0, z, rx, y, 0,
  ];
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 3, 8, 3, 10, 11, 12, 13, 11, 13, 14];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// One instanced mesh from a list of {p, s, r}: the way the palace keeps a
// hundred balusters, mullions and coffer ribs down to a few draw calls.
function instanced(geo, mat, items, cast = true) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  items.forEach((it, i) => {
    e.set(it.r ? it.r[0] : 0, it.r ? it.r[1] : 0, it.r ? it.r[2] : 0);
    q.setFromEuler(e);
    p.set(it.p[0], it.p[1], it.p[2]);
    s.set(it.s ? it.s[0] : 1, it.s ? it.s[1] : 1, it.s ? it.s[2] : 1);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast;
  im.receiveShadow = true;
  return im;
}

// ---------------------------------------------------------------- figures
// the king: older, gaunt, a crown of slim gold, seated on the throne
function makeKing() {
  const rig = buildHumanoid({
    cloth: 0x2f3f74, clothDark: 0x1c2748, gold: C.gold, skin: C.skin,
    hair: 0x9a9186, height: 1.74, hood: false, robe: true, cloak: true,
    leather: 0x4a3a26, steel: 0xa9aeb6, detail: 0.85, build: 1.0,
  });
  const s = rig.scale;
  rig.hips.position.y = 0.60 * s;
  rig.hips.rotation.y = 0.04;
  rig.spine.rotation.x = 0.10;
  rig.neck.rotation.x = 0.03;
  rig.head.rotation.x = -0.02;
  for (const [leg, spread] of [[rig.legL, -0.12], [rig.legR, 0.14]]) {
    leg.hip.rotation.x = -1.42;
    leg.hip.rotation.z = spread;
    leg.knee.rotation.x = 1.30;
    leg.ankle.rotation.x = 0.12;
  }
  rig.armL.shoulder.rotation.x = -0.72;
  rig.armL.shoulder.rotation.z = -0.16;
  rig.armL.elbow.rotation.x = -1.05;
  rig.armR.shoulder.rotation.x = -0.68;
  rig.armR.shoulder.rotation.z = 0.18;
  rig.armR.elbow.rotation.x = -1.02;
  rig.setEyeOpen(1);
  rig.hoodGroup.visible = false;

  const crown = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.28, metalness: 0.95 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.012, 6, 22), goldMat);
  band.rotation.x = Math.PI / 2;
  crown.add(band);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.082, 4), goldMat);
    pt.position.set(Math.cos(a) * 0.094, 0.052, Math.sin(a) * 0.094);
    crown.add(pt);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0),
    new THREE.MeshStandardMaterial({ color: 0x2f5ba8, emissive: 0x14305e, emissiveIntensity: 1.1, roughness: 0.2 }));
  gem.position.set(0, 0.012, 0.108);
  crown.add(gem);
  crown.position.set(0, 0.128, 0.005);
  crown.rotation.x = -0.06;
  rig.head.add(crown);
  return { rig, crown };
}

// a royal guard of the palace: ivory cloak, gilt helm, a tall halberd
function makeGuard(side) {
  const rig = buildHumanoid({
    cloth: 0xe6e1d2, clothDark: 0xb9b2a0, gold: C.gold, skin: 0xc79c78,
    hair: 0x2f2823, height: 1.82, hood: false, robe: false, cloak: true,
    leather: 0x6b5236, steel: 0xb7bcc4, detail: 0.6, build: 1.08,
  });
  const shaft = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.85 });
  const halberd = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.7, 7), shaft);
  pole.position.y = 1.35;
  pole.castShadow = true;
  halberd.add(pole);
  const axe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xc3c9d2, roughness: 0.32, metalness: 0.75 }));
  axe.position.set(0, 2.48, 0.14);
  halberd.add(axe);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 4),
    new THREE.MeshStandardMaterial({ color: 0xd7dce4, roughness: 0.28, metalness: 0.8 }));
  spike.position.y = 2.86;
  halberd.add(spike);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 5, 12),
    new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.3, metalness: 0.9 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.16;
  halberd.add(collar);
  halberd.position.set(0.36 * side, 0, 0.06);
  halberd.rotation.z = -0.05 * side;
  return { rig, spear: halberd };
}

// a banner that breathes with the wind — hung clean, blue with a gold emblem
function driftingBanner(w, h, color, phase) {
  const geo = new THREE.PlaneGeometry(w, h, 6, 10);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.0, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  const base = geo.getAttribute('position').array.slice();
  return {
    mesh,
    update(t) {
      const q = geo.getAttribute('position');
      for (let i = 0; i < q.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        const w2 = (x / w + 0.5);
        const k = (0.5 - y / h) * 0.85 + 0.15;
        q.setZ(i, Math.sin(t * 1.5 + phase + y * 1.5 + x * 2.0) * 0.13 * w2 * k);
      }
      q.needsUpdate = true;
    },
  };
}

function radialSprite(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  for (const [at, col] of stops) grd.addColorStop(at, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ------------------------------------------------------------------ palace
export function createPalace(scene, field, tier = {}) {
  const group = new THREE.Group();
  group.name = 'palace';
  scene.add(group);

  const ox = PALACE.x, oz = PALACE.z;
  const groundY = field.sample(AXIS_X, PIVOT_Z);
  // children are placed in world x/z with local heights; the group carries the
  // ground level of the palace pad
  group.position.set(0, groundY, 0);
  const yAt = (x, z) => field.sample(x, z) - groundY;

  const rng = mulberry32(7301);
  const detail = Math.max(0.3, tier.charDetail || 0.75);
  const maxLights = Math.max(1, Math.min(3, tier.lights || 2));
  const mat = makeMaterials(detail);
  const flameTex = radialSprite([
    [0, 'rgba(255,255,240,1)'], [0.32, 'rgba(255,205,120,0.95)'],
    [0.66, 'rgba(255,120,40,0.5)'], [1, 'rgba(150,40,0,0)'],
  ]);
  const glowTex = radialSprite([
    [0, 'rgba(255,250,232,1)'], [0.34, 'rgba(255,222,158,0.6)'], [1, 'rgba(255,170,80,0)'],
  ]);

  const flames = [];
  const lights = [];
  const banners = [];
  const glows = [];

  const floorY = yAt(ox, oz) + H.floor;      // local height of the floor surface
  const fx = ox, fz = oz;

  // ---- the 4x seat --------------------------------------------------------
  // every architectural piece below is built in the old design measure inside
  // `arch`, which scales it SCALE-fold about the gate axis (x = AXIS_X,
  // z = PIVOT_Z) and the hall floor (y = floorY): the floor surface stays where
  // a walker's feet are, the gatehouse stays at the head of the road, and the
  // hall soars to the north and both sides.
  const arch = new THREE.Group();
  arch.name = 'palaceArch';
  arch.scale.setScalar(SCALE);
  arch.position.set(AXIS_X - SCALE * DESIGN_X, floorY - SCALE * floorY, PIVOT_Z - SCALE * PIVOT_Z);
  group.add(arch);
  const wx = (dx) => AXIS_X + SCALE * (dx - DESIGN_X);
  const wy = (dy) => floorY + SCALE * (dy - floorY);          // y relative to the outer group
  const wz = (dz) => PIVOT_Z + SCALE * (dz - PIVOT_Z);
  const wY = (dy) => groundY + wy(dy);                         // world y (for scene lights)

  const add = (mesh, x, y, z, ry = 0, parent = arch) => {
    mesh.position.set(x, y, z);
    if (ry) mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (m, w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

  // instanced accumulators — everything gilt and every repeated small stone
  const strips = [];        // mouldings, sills, jambs, ribs, rails
  const rings = [];         // the arch over each opening
  const balusters = [];
  const muntins = [];
  const ribs = [];          // coffered ceiling
  const panes = [];         // glazing
  const reveals = [];       // the dark reveal behind a lit window
  const pilasters = [];     // the piers that break up a long wall
  const chCandles = [];
  const chRings = [];
  const chDrops = [];

  // ------------------------------------------------------------ the podium
  // a marble platform under the hall, deep enough that the falling ground south
  // of the pad never shows a gap under the floor
  add(box(mat.marbleDeep, 34, 5.4, 30), fx, floorY - 2.7, fz - 1.6);
  add(box(mat.floor, 28.6, 0.22, 22.4), fx, floorY - 0.11, fz - 2.5);
  add(box(mat.marbleDeep, 29.4, 0.3, 23.2), fx, floorY - 0.2, fz - 2.5);
  for (const side of [-1, 1]) {
    strips.push({ p: [fx + side * 5.6, floorY + 0.005, fz - 2.4], s: [0.14, 0.03, 19.4] });
  }
  // a gilt inlay on the floor: the hall's own border, and a medallion on the axis
  for (const side of [-1, 1]) {
    strips.push({ p: [fx + side * 10.6, floorY + 0.012, fz - 2.5], s: [0.09, 0.02, 17.4] });
    strips.push({ p: [fx, floorY + 0.012, fz - 2.5 + side * 8.6], s: [21.2, 0.02, 0.09] });
  }
  {
    const med = new THREE.Mesh(new THREE.RingGeometry(2.45, 2.7, 40), mat.goldDeep);
    med.rotation.x = -Math.PI / 2;
    med.position.set(fx, floorY + 0.014, fz + 4.4);
    arch.add(med);
    const star = new THREE.Mesh(new THREE.CircleGeometry(2.45, 40), mat.marbleDeep);
    star.rotation.x = -Math.PI / 2;
    star.position.set(fx, floorY + 0.01, fz + 4.4);
    arch.add(star);
  }

  // The hall stands on one level shelf now (the court pad), so no bedrock skirt
  // is needed: the podium and the terrace are the only walls the floor meets.

  // ------------------------------------------------------------ the walls
  // both long walls: five bays with a tall arched window, and a clerestory tier
  // above the gallery. One slab each, with real openings.
  const bayZ = [-10.4, -6.4, -2.4, 1.6, 5.6];
  const wallLen = H.zF - H.zB;               // 21
  const wallMidZ = (H.zF + H.zB) / 2;        // -2.5
  const sideHoles = [];
  for (const z of bayZ) {
    const x = z - wallMidZ;
    sideHoles.push({ x, w: 2.6, sill: 2.6, spring: 6.9 });
    sideHoles.push({ x, w: 1.9, sill: 10.9, spring: 12.7 });
  }
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(piercedWall(wallLen, H.top, H.t, sideHoles), mat.marble);
    mesh.position.set(fx + side * H.hx, floorY, fz + wallMidZ);
    mesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    arch.add(mesh);
    for (const yy of [2.3, H.cornice - 0.4, H.top - 0.45]) {
      strips.push({ p: [fx + side * (H.hx - H.t * 0.5 - 0.04), floorY + yy, fz + wallMidZ], s: [0.1, 0.15, wallLen - 0.2] });
    }
  }

  // the front wall: a great portal, two windows either side, a rose window above
  const frontW = H.hx * 2 + H.t;             // 28.1
  const frontHoles = [{ x: 0, w: 5.4, sill: 0.16, spring: 6.6 }];
  for (const x of [-5.8, -9.9, 5.8, 9.9]) frontHoles.push({ x, w: 2.2, sill: 2.6, spring: 6.9 });
  for (const x of [-5.8, -9.9, 5.8, 9.9]) frontHoles.push({ x, w: 1.6, sill: 10.9, spring: 12.5 });
  frontHoles.push({ circle: true, x: 0, y: 13.1, r: 1.8 });
  {
    const mesh = new THREE.Mesh(piercedWall(frontW, H.top, H.t, frontHoles), mat.marble);
    mesh.position.set(fx, floorY, fz + H.zF);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    arch.add(mesh);
    // the rose: a gilt ring and its tracery, inside and out
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI;
        strips.push({ p: [fx, floorY + 13.1, fz + H.zF + dir * (H.t * 0.5 + 0.03)], s: [0.05, 3.6, 0.05], r: [0, 0, a] });
      }
    }
  }

  // the back wall: the apse behind the throne, a tall window either side
  const backHoles = [];
  for (const x of [-6.9, 6.9]) backHoles.push({ x, w: 2.9, sill: 2.2, spring: 8.2 });
  for (const x of [-6.9, 6.9]) backHoles.push({ x, w: 1.9, sill: 10.9, spring: 12.8 });
  {
    const mesh = new THREE.Mesh(piercedWall(frontW, H.top, H.t, backHoles), mat.marble);
    mesh.position.set(fx, floorY, fz + H.zB);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    arch.add(mesh);
  }

  // window dress: a gilt sill, jambs, an arch and slim muntins at every opening
  // — on both faces of a wall, so the joinery reads from inside and out
  const dress = (holes, opts) => {
    const along = opts.along;                       // 'x' runs with the wall
    const dir = opts.dir;                           // which way the face looks
    for (const o of holes) {
      const cx = along === 'x' ? fx + o.x : fx + opts.plane;
      const cz = along === 'x' ? fz + opts.plane : fz + (opts.off || 0) + o.x;
      const off = dir * (H.t * 0.5 + 0.05);
      const px = cx + (along === 'x' ? 0 : off);
      const pz = cz + (along === 'x' ? off : 0);
      if (o.circle) {
        rings.push({ p: [px, floorY + o.y, pz], s: [o.r, o.r, 1], r: [0, along === 'x' ? 0 : Math.PI / 2, 0], full: true });
        continue;
      }
      const door = o.sill < 0.4;
      if (!door) {
        strips.push({ p: [px, floorY + o.sill - 0.06, pz], s: [along === 'x' ? o.w + 0.5 : 0.34, 0.16, along === 'x' ? 0.34 : o.w + 0.5] });
      }
      rings.push({ p: [px, floorY + o.spring, pz], s: [o.w / 2, o.w / 2, 1], r: [0, along === 'x' ? 0 : Math.PI / 2, 0] });
      for (const side of [-1, 1]) {
        const jx = along === 'x' ? px + side * (o.w / 2 + 0.06) : px;
        const jz = along === 'x' ? pz : pz + side * (o.w / 2 + 0.06);
        strips.push({ p: [jx, floorY + (o.sill + o.spring) / 2, jz], s: [along === 'x' ? 0.13 : 0.08, o.spring - o.sill, along === 'x' ? 0.08 : 0.13] });
      }
      if (door) continue;
      const midY = floorY + (o.sill + o.spring + o.w / 2) / 2;
      if (detail > 0.45) {
        muntins.push({ p: [px, midY, pz], s: [along === 'x' ? 0.055 : 0.05, o.spring + o.w / 2 - o.sill, along === 'x' ? 0.05 : 0.055] });
        muntins.push({ p: [px, floorY + o.spring - 0.35, pz], s: [along === 'x' ? o.w : 0.05, 0.05, along === 'x' ? 0.05 : o.w] });
      }
      if (dir > 0) {
        panes.push({ p: [px, midY, pz], s: [o.w, o.spring + o.w / 2 - o.sill, 1], r: [0, along === 'x' ? 0 : Math.PI / 2, 0] });
      }
    }
  };
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      dress(sideHoles, { along: 'z', plane: side * H.hx, off: wallMidZ, dir });
    }
  }
  for (const dir of [-1, 1]) dress(frontHoles, { along: 'x', plane: H.zF, dir });
  for (const dir of [-1, 1]) dress(backHoles, { along: 'x', plane: H.zB, dir });

  // pilasters between the bays, inside and out, with gilt capitals: the rhythm
  // that keeps a long white wall from reading as a blank slab
  {
    const piersZ = [];
    for (let i = 0; i < bayZ.length - 1; i++) piersZ.push((bayZ[i] + bayZ[i + 1]) / 2);
    piersZ.push(bayZ[0] - 2.0);
    for (const side of [-1, 1]) {
      for (const face of [-1, 1]) {
        const px = fx + side * (H.hx + face * (H.t * 0.5 + 0.1));
        for (const pz of piersZ) {
          pilasters.push({ p: [px, floorY + 4.4, fz + pz], s: [0.22, 8.2, 0.62] });
          strips.push({ p: [px + face * 0.03, floorY + 8.55, fz + pz], s: [0.34, 0.26, 0.82] });
          strips.push({ p: [px + face * 0.03, floorY + 0.28, fz + pz], s: [0.3, 0.3, 0.8] });
        }
      }
      // a base course along the foot of the wall
      strips.push({ p: [fx + side * (H.hx + H.t * 0.5 + 0.06), floorY + 0.22, fz + wallMidZ], s: [0.2, 0.44, wallLen] });
    }
    // and along the front and back
    for (const zz of [H.zF, H.zB]) {
      for (const dir of [-1, 1]) {
        strips.push({ p: [fx, floorY + 0.22, fz + zz + dir * (H.t * 0.5 + 0.06)], s: [frontW, 0.44, 0.2] });
      }
    }
  }

  // ------------------------------------------------------------ the roof
  {
    add(box(mat.marbleDeep, frontW + 1.6, 0.7, wallLen + 1.6), fx, floorY + H.top + 0.2, fz + wallMidZ);
    const roof = new THREE.Mesh(hipRoof(frontW + 1.2, wallLen + 1.2, 5.3), mat.slate);
    roof.position.set(fx, floorY + H.top + 0.55, fz + wallMidZ);
    roof.castShadow = true;
    roof.receiveShadow = true;
    arch.add(roof);
    strips.push({ p: [fx, floorY + H.top + 5.86, fz + wallMidZ], s: [frontW - wallLen + 0.8, 0.16, 0.2] });
    // a gilt lantern on the ridge
    const lant = new THREE.Group();
    lant.add(box(mat.marble, 2.6, 1.5, 2.6).translateY(0.75));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 6), mat.gold);
      col.position.set(Math.cos(a) * 1.2, 0.75, Math.sin(a) * 1.2);
      lant.add(col);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.gold);
    cap.position.y = 1.5;
    cap.scale.y = 0.6;
    lant.add(cap);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.9, 6), mat.goldGlow);
    spire.position.y = 2.85;
    lant.add(spire);
    lant.position.set(fx, floorY + H.top + 5.8, fz + wallMidZ);
    lant.children.forEach((m) => { m.castShadow = true; });
    arch.add(lant);
  }

  // ------------------------------------------------------------ the interior
  // the ceiling: an ivory field on gilt ribs
  add(box(mat.ivory, frontW - 1.0, 0.5, wallLen - 1.0), fx, floorY + H.top - 0.55, fz + wallMidZ);
  {
    const nx = 5, nz = 6;
    for (let i = 0; i <= nx; i++) {
      ribs.push({ p: [fx + RM(-12.4, 12.4, i / nx), floorY + H.top - 0.86, fz + wallMidZ], s: [0.26, 0.3, 19.4] });
    }
    for (let j = 0; j <= nz; j++) {
      ribs.push({ p: [fx, floorY + H.top - 0.86, fz + RM(-11.6, 6.6, j / nz)], s: [24.6, 0.3, 0.26] });
    }
  }

  // the gallery: a marble walk above the arcade, with a gilt balustrade
  for (const side of [-1, 1]) {
    add(box(mat.marble, 2.3, 0.34, wallLen - 0.6), fx + side * (H.hx - H.t * 0.5 - 1.15), floorY + H.gallery, fz + wallMidZ);
    const rx = fx + side * (H.hx - H.t * 0.5 - 2.3);
    strips.push({ p: [rx, floorY + H.gallery + 0.28, fz + wallMidZ], s: [0.34, 0.16, wallLen - 0.8] });
    strips.push({ p: [rx, floorY + H.gallery + 1.28, fz + wallMidZ], s: [0.42, 0.14, wallLen - 0.8] });
    const n = Math.round((wallLen - 1) / (detail > 0.6 ? 0.42 : 0.8));
    for (let i = 0; i < n; i++) {
      balusters.push({ p: [rx, floorY + H.gallery + 0.18, fz + RM(-10.2, 7.4, n > 1 ? i / (n - 1) : 0.5)], s: [0.9, 1.62, 0.9] });
    }
  }

  // the sanctuary: the north end of the hall is one raised marble platform, the
  // throne standing on it. This is the one piece the king and the mage stand on,
  // so it is built in its own group at 1.5x the old measure (a 2 m dais, a 5 m
  // throne) instead of the hall's 4x: the hall soars, the seat stays a seat.
  const THRONE_S = 1.5;
  const throneZ = fz + (PALACE.throne.z - PALACE.z);   // design -7
  const throneWZ = wz(throneZ);                        // world z of the throne
  const platformFront = fz + H.zB + 10.6;              // design z of the dais' south edge
  const throneG = new THREE.Group();
  throneG.name = 'palaceThrone';
  throneG.scale.setScalar(THRONE_S);
  // local origin of the group: the hall floor on the axis, at the throne's z
  throneG.position.set(AXIS_X, floorY, throneWZ);
  group.add(throneG);
  // a part in the throne's own design measure (x/z design, y above the hall floor)
  const tp = (mesh, x, y, z) => {
    mesh.position.set(x - fx, y - floorY, z - throneZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    throneG.add(mesh);
    return mesh;
  };
  tp(box(mat.marble, H.hx * 2 - H.t, 1.3, 10.7), fx, floorY + 0.25, fz + H.zB + 5.35);
  for (let i = 0; i < 3; i++) {
    tp(box(mat.marbleDeep, H.hx * 2 - H.t, 0.3, 0.55), fx, floorY + 0.75 - i * 0.3, platformFront + 0.28 + i * 0.55);
  }
  tp(box(mat.gold, H.hx * 2 - H.t - 0.3, 0.06, 0.08), fx, floorY + 0.61, platformFront + 0.02);
  const daisY = floorY + 0.9;

  // the throne: white marble, gilt posts, crimson velvet, a crest above
  {
    tp(box(mat.marble, 2.3, 0.34, 1.9), fx, daisY + 1.02, throneZ);
    const back = box(mat.marble, 2.3, 3.2, 0.34);
    back.rotation.x = -0.08;
    tp(back, fx, daisY + 2.5, throneZ - 0.86);
    for (const side of [-1, 1]) {
      tp(box(mat.marble, 0.3, 0.64, 1.7), fx + side * 1.16, daisY + 1.34, throneZ);
      tp(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), mat.gold), fx + side * 1.16, daisY + 1.78, throneZ + 0.78);
      tp(box(mat.gold, 0.16, 3.2, 0.22), fx + side * 1.13, daisY + 2.5, throneZ - 0.86);
    }
    tp(box(mat.crimson, 2.06, 0.2, 1.56), fx, daisY + 1.28, throneZ + 0.02);
    tp(box(mat.crimson, 1.9, 2.1, 0.16), fx, daisY + 2.42, throneZ - 0.66);
    for (const side of [-1, 1]) {
      tp(box(mat.gold, 0.07, 2.2, 0.06), fx + side * 0.98, daisY + 2.42, throneZ - 0.56);
    }
    tp(box(mat.gold, 2.04, 0.07, 0.06), fx, daisY + 3.5, throneZ - 0.56);
    tp(box(mat.gold, 2.04, 0.07, 0.06), fx, daisY + 1.34, throneZ - 0.56);
    tp(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 6, 22), mat.gold), fx, daisY + 4.35, throneZ - 0.8);
    tp(new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mat.goldGlow), fx, daisY + 4.35, throneZ - 0.76);
    // a crimson runner down the dais steps
    tp(box(mat.crimson, 1.6, 0.03, 1.2), fx, daisY + 0.87, throneZ + 1.55);
  }
  // the sunburst on the apse wall, behind and above the king
  {
    const cy = daisY + 5.2;
    const wallZ = fz + H.zB + H.t * 0.5;
    const sun = new THREE.Mesh(new THREE.CircleGeometry(1.12, 28), mat.goldGlow);
    sun.position.set(fx, cy, wallZ + 0.01);
    arch.add(sun);
    const n = detail > 0.6 ? 40 : 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const len = 0.95 + (i % 2 ? 0.85 : 0.3);
      strips.push({
        p: [fx + Math.cos(a) * (1.2 + len / 2), cy + Math.sin(a) * (1.2 + len / 2), wallZ + 0.02],
        s: [0.085, len, 0.06], r: [0, 0, a - Math.PI / 2],
      });
    }
  }

  // the king and his guards — people, so they keep their own size and stand in
  // world space on the 4x floor: the king on the velvet cushion of the throne
  // (its seat now 4.8 m up on the dais), the guards at the foot of the steps
  // v39: the throne stands 1.5x the old measure in a 4x hall, so a life-size
  // (1.74 m) king read as a doll on a giant's chair. He is now 2.5x — seated
  // about 3.3 m tall under a 7.5 m backrest — and sits deeper on the cushion.
  const KING_SCALE = 2.5;
  const KING_SIT = 0.82;
  const king = makeKing();
  const seatTopW = groundY + floorY + THRONE_S * (daisY - floorY + 1.38);
  const kingRootWY = seatTopW - 0.18 * KING_SCALE;
  king.rig.root.scale.setScalar(KING_SCALE);
  king.rig.root.position.set(AXIS_X, kingRootWY - groundY, throneWZ - 0.22);
  king.rig.root.rotation.y = 0;      // he faces south, down the hall
  group.add(king.rig.root);
  const kingAnchor = new THREE.Vector3(AXIS_X, kingRootWY + 1.42 * KING_SCALE, throneWZ);
  const kingHeadY = kingRootWY + 1.62 * KING_SCALE;

  const guards = [];
  for (const side of [-1, 1]) {
    const gd = makeGuard(side);
    gd.rig.root.scale.setScalar(2.05);
    gd.rig.root.position.set(AXIS_X + side * 9.9, floorY, throneWZ + THRONE_S * 6.4);
    gd.rig.root.rotation.y = side * -0.14;
    gd.rig.root.add(gd.spear);
    group.add(gd.rig.root);
    guards.push(gd);
  }

  // the carpet: royal blue with gilt borders, from the portal up to the steps
  add(box(mat.blue, 4.6, 0.04, 8.2), fx, floorY + 0.025, 13.7);
  for (const side of [-1, 1]) {
    strips.push({ p: [fx + side * 2.2, floorY + 0.045, 13.7], s: [0.16, 0.02, 8.2] });
  }

  // gilt candelabra down both sides of the carpet
  for (const side of [-1, 1]) {
    for (const cz of [throneZ + 9.6, throneZ + 12.6, throneZ + 15.6]) {
      const cx = fx + side * 3.7;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 2.5, 8), mat.gold), cx, floorY + 1.25, cz);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.18, 0.16, 10), mat.gold), cx, floorY + 2.5, cz);
      for (const a of [0, 2.09, 4.18]) {
        const cxo = cx + Math.cos(a) * 0.28, czo = cz + Math.sin(a) * 0.28;
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.24, 6), mat.ivory), cxo, floorY + 2.66, czo);
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, color: 0xffe0b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        gl.scale.setScalar(0.5);
        gl.position.set(cxo, floorY + 2.84, czo);
        arch.add(gl);
        glows.push(gl);
      }
    }
  }

  // the chandeliers: three tiers of gilt branches, candles and crystal drops
  {
    const zs = [throneZ + 3.2, throneZ + 8.0, throneZ + 12.6];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      const y0 = floorY + 12.3;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), mat.gold);
      chain.position.set(fx, y0 + 1.55, z);
      arch.add(chain);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat.goldGlow);
      finial.position.set(fx, y0 - 0.2, z);
      arch.add(finial);
      const tiers = [[1.5, 0.55], [1.05, 1.15], [0.62, 1.7]];
      for (const [r, ty] of tiers) {
        chRings.push({ p: [fx, y0 + ty, z], s: [r, r, r], r: [Math.PI / 2, 0, 0] });
        const n = Math.max(5, Math.round(r * (detail > 0.6 ? 9 : 6)));
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          chCandles.push({ p: [fx + Math.cos(a) * r, y0 + ty + 0.15, z + Math.sin(a) * r], s: [1, 1, 1] });
        }
        // one warm haze per tier stands in for the candle flames
        const haze = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex, color: 0xffdda8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        haze.scale.setScalar(r * 2.6);
        haze.position.set(fx, y0 + ty + 0.25, z);
        arch.add(haze);
        glows.push(haze);
      }
      if (i < maxLights) {
        // the hall's own warm light: hung well below the scaled chandelier so it
        // pools on the floor of a 62 m-high hall instead of blowing out the roof
        const l = new THREE.PointLight(0xffe6bc, 0, 30 * SCALE, 1.75);
        l.position.set(wx(fx), wY(floorY + 4.0), wz(z));
        scene.add(l);
        lights.push(l);
      }
    }
  }

  // wall sconces on the piers: a glow in a gilt cup
  for (const side of [-1, 1]) {
    for (const z of bayZ) {
      const x = fx + side * (H.hx - H.t * 0.5 - 0.12);
      const cup = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 8, 1, true), mat.gold);
      cup.rotation.x = Math.PI;
      cup.position.set(x, floorY + 6.1, fz + z + 2.0);
      arch.add(cup);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xffd9a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      gl.scale.setScalar(1.4);
      gl.position.set(x, floorY + 6.35, fz + z + 2.0);
      arch.add(gl);
      glows.push(gl);
    }
  }

  // the banners either side of the apse
  for (const side of [-1, 1]) {
    const x = fx + side * 10.4, z = fz + H.zB + 0.9;
    const b = driftingBanner(2.3, 9.0, C.blue, side * 1.3);
    b.mesh.position.set(x, floorY + 7.8, z);
    arch.add(b.mesh);
    banners.push(b);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 6), mat.gold);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(x, floorY + 12.35, z);
    arch.add(rod);
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 5, 18), mat.goldGlow);
    emblem.position.set(x, floorY + 9.7, z + 0.14);
    arch.add(emblem);
  }

  // ------------------------------------------------------------ the terrace
  // the front of the hall opens through a portico onto a balustraded terrace;
  // beyond it the ground falls away to the road and the village below
  {
    const tz0 = fz + TERRACE.z0, tz1 = fz + TERRACE.z1;
    const tw = TERRACE.x * 2;
    add(box(mat.floor, tw, 0.34, tz1 - tz0), fx, floorY - 0.16, (tz0 + tz1) / 2);
    add(box(mat.marbleDeep, tw, 3.4, tz1 - tz0), fx, floorY - 2.0, (tz0 + tz1) / 2);
    // the balustrade is the one piece a walker stands right beside: it is built
    // in world space at a human height (1.28 m) instead of the 4x architecture,
    // so the parapet reads as a railing and the village stays in view over it
    {
      const ly0 = floorY;                          // hall floor, local to the group
      const zFront = wz(tz1), zBack = wz(tz0);
      const xW0 = wx(fx - TERRACE.x + 0.2), xW1 = wx(fx + TERRACE.x - 0.2);
      const gap0 = wx(fx - 3), gap1 = wx(fx + 3);   // the portal's own opening (24 m)
      const railH = 1.28, curbH = 0.22;
      const worldBals = [];
      const run = (ax, az, bx, bz) => {
        const len = Math.hypot(bx - ax, bz - az);
        const ry = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        add(box(mat.marbleDeep, len, curbH, 0.55), mx, ly0 + curbH / 2, mz, ry, group);
        add(box(mat.marbleDeep, len + 0.4, 0.2, 0.72), mx, ly0 + railH, mz, ry, group);
        const n = Math.max(2, Math.round(len / 0.95));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
          worldBals.push({ p: [px, ly0 + curbH, pz], s: [0.86, 1.02, 0.86] });
        }
        // newel posts at both ends
        for (const [px, pz] of [[ax, az], [bx, bz]]) {
          add(box(mat.marble, 0.7, railH + 0.45, 0.7), px, ly0 + (railH + 0.45) / 2, pz, 0, group);
          add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), mat.gold), px, ly0 + railH + 0.62, pz, 0, group);
        }
      };
      run(xW0, zFront, gap0, zFront);
      run(gap1, zFront, xW1, zFront);
      run(xW0, zFront, xW0, zBack);
      run(xW1, zFront, xW1, zBack);
      const balGeo = new THREE.LatheGeometry([
        new THREE.Vector2(0.12, 0.0), new THREE.Vector2(0.17, 0.08), new THREE.Vector2(0.11, 0.24),
        new THREE.Vector2(0.19, 0.58), new THREE.Vector2(0.11, 0.86), new THREE.Vector2(0.16, 1.0),
      ], 8);
      const balMesh = instanced(balGeo, mat.marble, worldBals);
      if (balMesh) group.add(balMesh);
    }
    // the court is one level shelf: the terrace opens straight onto the
    // forecourt through the gap in the balustrade (no stair to sink into the pad)
    // urns with bay trees either side of that opening, on the forecourt ground
    for (const side of [-1, 1]) {
      const ux = fx + side * 4.9, uz = tz1 + 0.8;
      const urn = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0.30, 0.0), new THREE.Vector2(0.36, 0.16), new THREE.Vector2(0.44, 0.42),
        new THREE.Vector2(0.34, 0.72), new THREE.Vector2(0.22, 0.86), new THREE.Vector2(0.30, 0.94),
        new THREE.Vector2(0.30, 1.0),
      ], 14), mat.goldDeep);
      urn.position.set(ux, floorY - 0.05, uz);
      urn.scale.setScalar(0.72);
      urn.castShadow = true;
      arch.add(urn);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 6), mat.bronze);
      trunk.position.set(ux, floorY + 0.48, uz);
      arch.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1),
        new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.9, flatShading: true }));
      crown.position.set(ux, floorY + 0.98, uz);
      crown.scale.set(1, 1.3, 1);
      crown.castShadow = true;
      arch.add(crown);
    }
  }

  // the portico across the front of the hall: four columns and a gilt entablature
  {
    const cz = fz + H.zF + 2.4;
    for (const x of [-10.4, -5.6, 5.6, 10.4]) {
      const h = 9.4;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, h, 14, 1), mat.marble), fx + x, floorY + h / 2, cz);
      add(box(mat.marbleDeep, 1.5, 0.3, 1.5), fx + x, floorY + 0.15, cz);
      add(box(mat.gold, 1.42, 0.34, 1.42), fx + x, floorY + h + 0.1, cz);
    }
    add(box(mat.marble, 20.8, 1.1, 3.2), fx, floorY + 10.0, cz);
    add(box(mat.gold, 21.0, 0.3, 3.35), fx, floorY + 10.6, cz);
    strips.push({ p: [fx, floorY + 11.0, cz + 1.5], s: [20.6, 0.14, 0.4] });
    const n = Math.round(20 / 0.5);
    for (let i = 0; i < n; i++) {
      balusters.push({ p: [fx + RM(-10.0, 10.0, i / (n - 1)), floorY + 10.62, cz + 1.5], s: [0.9, 0.78, 0.9] });
    }
  }

  // ------------------------------------------------------------ the towers
  // twin towers flanking the front: three storeys of windows, a gilt cornice,
  // a pale dome and a spire — the silhouette that says palace from the road
  const towers = [];
  for (const side of [-1, 1]) {
    const tx = fx + side * TOWER.x, tz = fz + TOWER.z;
    const base = yAt(tx, tz) - 2.5;
    add(box(mat.marble, TOWER.w, TOWER.top - base, TOWER.w), tx, (base + TOWER.top) / 2, tz);
    for (let i = 0; i < 5; i++) {
      strips.push({ p: [tx, floorY + 4 + i * 4.2, tz], s: [TOWER.w + 0.14, 0.14, TOWER.w + 0.14] });
    }
    // windows on the three faces a road can see
    for (const face of [0, 1, 2]) {
      for (let row = 0; row < 3; row++) {
        const y = floorY + 6.4 + row * 5.0;
        for (const s2 of [-1, 1]) {
          const off = s2 * 1.35;
          let px = tx, pz = tz, ry = 0;
          if (face === 0) { pz = tz + TOWER.w / 2 + 0.03; px = tx + off; }
          else if (face === 1) { px = tx - TOWER.w / 2 - 0.03; pz = tz + off; ry = Math.PI / 2; }
          else { px = tx + TOWER.w / 2 + 0.03; pz = tz + off; ry = Math.PI / 2; }
          panes.push({ p: [px, y, pz], s: [1.1, 2.7, 1], r: [0, ry, 0] });
          const inX = face === 1 ? 0.02 : (face === 2 ? -0.02 : 0);
          const inZ = face === 0 ? -0.02 : 0;
          reveals.push({ p: [px + inX, y, pz + inZ], s: [1.5, 3.05, 1], r: [0, ry, 0] });
          strips.push({ p: [px, y - 1.42, pz], s: [face === 0 ? 1.4 : 0.16, 0.14, face === 0 ? 0.16 : 1.4] });
          strips.push({ p: [px, y + 1.42, pz], s: [face === 0 ? 1.4 : 0.16, 0.14, face === 0 ? 0.16 : 1.4] });
        }
      }
    }
    // the crown: cornice, balustrade, dome
    add(box(mat.marbleDeep, TOWER.w + 0.7, 0.6, TOWER.w + 0.7), tx, floorY + TOWER.top + 0.2, tz);
    const crownY = floorY + TOWER.top + 0.72;
    const per = Math.round(TOWER.w / 0.55);
    for (let i = 0; i < per; i++) {
      for (const e of [-1, 1]) {
        const t2 = RM(-TOWER.w / 2 + 0.3, TOWER.w / 2 - 0.3, i / (per - 1));
        balusters.push({ p: [tx + t2, crownY, tz + e * (TOWER.w / 2 - 0.12)], s: [0.9, 1.2, 0.9] });
        balusters.push({ p: [tx + e * (TOWER.w / 2 - 0.12), crownY, tz + t2], s: [0.9, 1.2, 0.9] });
      }
    }
    strips.push({ p: [tx, crownY + 0.62, tz], s: [TOWER.w + 0.2, 0.12, TOWER.w + 0.2] });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(TOWER.w / 2 - 0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.gold);
    dome.position.set(tx, floorY + TOWER.top + 0.95, tz);
    dome.scale.y = 0.92;
    dome.castShadow = true;
    arch.add(dome);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 2.2, 6), mat.goldGlow);
    spike.position.set(tx, floorY + TOWER.top + 3.6, tz);
    arch.add(spike);
    towers.push({ x: wx(tx), z: wz(tz), top: wY(floorY + TOWER.top + 4.7) });
  }

  // ------------------------------------------------------------ the gate
  // the gatehouse on the fork of the road: a marble arch with a gilt attic, a
  // portcullis that lifts, and two slim towers with torches
  const gz = fz + GATE.z;
  const gateY = yAt(ox, gz);
  const gate = new THREE.Group();
  arch.add(gate);
  {
    const mesh = new THREE.Mesh(piercedWall(GATE.w, GATE.h, 1.4, [{ x: 0, w: 7.6, sill: 0.02, spring: 3.9 }]), mat.marble);
    mesh.position.set(fx, gateY, gz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    gate.add(mesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.22, 6, 26, Math.PI), mat.gold);
    ring.position.set(fx, gateY + 3.9, gz + 0.75);
    gate.add(ring);
    const attic = box(mat.marble, GATE.w + 1.6, 1.7, 2.0);
    attic.position.set(fx, gateY + GATE.h + 0.7, gz);
    attic.castShadow = true;
    gate.add(attic);
    const frieze = box(mat.gold, GATE.w + 1.8, 0.26, 2.15);
    frieze.position.set(fx, gateY + GATE.h + 0.1, gz);
    gate.add(frieze);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 22), mat.goldGlow);
    crest.position.set(fx, gateY + GATE.h + 0.9, gz + 1.1);
    gate.add(crest);
    for (const side of [-1, 1]) {
      const tX = fx + side * GATE.towerX;
      add(box(mat.marble, 3.4, GATE.towerH, 3.6), tX, gateY + GATE.towerH / 2, gz, 0, gate);
      add(box(mat.marbleDeep, 3.9, 0.42, 4.1), tX, gateY + GATE.towerH + 0.1, gz, 0, gate);
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 1.1, 12), mat.marble), tX, gateY + GATE.towerH + 0.8, gz, 0, gate);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat.gold);
      dome.position.set(tX, gateY + GATE.towerH + 1.35, gz);
      dome.scale.y = 0.8;
      dome.castShadow = true;
      gate.add(dome);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.2, 6), mat.goldGlow);
      spike.position.set(tX, gateY + GATE.towerH + 2.6, gz);
      gate.add(spike);
      for (const wy of [3.6, 6.6]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.7), mat.glass);
        win.position.set(tX, gateY + wy, gz + 1.82);
        gate.add(win);
      }
      const torch = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      torch.scale.setScalar(0.9);
      torch.position.set(tX - side * 1.9, gateY + 4.2, gz + 2.0);
      gate.add(torch);
      flames.push({ sprites: [torch], x: tX - side * 2.1, y: gateY + 4.2, z: gz + 2.0, phase: rng() * 6 });
    }
  }
  // the portcullis: gilt bars that lift when the hall opens
  const port = new THREE.Group();
  {
    for (let i = 0; i < 8; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 7.0, 6), mat.goldDeep);
      bar.position.set(fx - 3.5 + i * 1.0, 3.5, gz + 0.35);
      port.add(bar);
    }
    for (let i = 0; i < 4; i++) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.09, 0.09), mat.goldDeep);
      cross.position.set(fx, 1.0 + i * 1.8, gz + 0.35);
      port.add(cross);
    }
    port.position.y = gateY;
    gate.add(port);
  }
  const gateLight = new THREE.PointLight(0xffb066, 0, 24 * SCALE, 1.8);
  gateLight.position.set(wx(ox), wY(floorY + 3.4), wz(gz + 1.6));
  scene.add(gateLight);
  lights.push(gateLight);

  // the stone jangseung at the roadside: the village guardians of the gate
  const jang = [];
  for (const side of [-1, 1]) {
    const x = fx + side * 6.2, z = gz + 3.6;
    const gy = yAt(x, z);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 2.8, 9, 2), mat.marbleDeep), x, gy + 1.4, z);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat.marbleDeep);
    head.scale.set(1, 0.72, 1);
    add(head, x, gy + 2.92, z);
    const carve = new THREE.MeshStandardMaterial({ color: 0x6f685c, roughness: 1 });
    for (const ex of [-0.14, 0.14]) {
      add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), carve), x + ex, gy + 2.22, z + 0.32);
    }
    add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.12), carve), x, gy + 2.05, z + 0.35);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.1), carve), x, gy + 1.88, z + 0.36);
    jang.push({ x: wx(x), z: wz(z) });
  }

  // ------------------------------------------------------------ fire
  // the braziers stand where a walker stands: world-space, a little over two
  // metres to the bowl, so the fire is a hand's reach above the eye
  const brazier = (x, z, base, h) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, h, 8), mat.goldDeep), x, base + h / 2, z, 0, group);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.28, 0.4, 12), mat.gold), x, base + h, z, 0, group);
    const sprites = [];
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.scale.setScalar(0.9 - i * 0.18);
      sp.position.set(x, base + h + 0.34 + i * 0.05, z);
      group.add(sp);
      sprites.push(sp);
    }
    flames.push({ sprites, x, y: base + h + 0.3, z, phase: rng() * 6.28 });
    return { x, y: groundY + base + h, z };
  };
  const braziers = [
    brazier(AXIS_X - 55, -2.2, floorY, 1.9),
    brazier(AXIS_X + 55, -2.2, floorY, 1.9),
    brazier(AXIS_X - 20, 41.0, 0, 2.1),
    brazier(AXIS_X + 20, 41.0, 0, 2.1),
  ];
  // each brazier carries a small warm light of its own: by night the terrace
  // and the gatehouse stand in firelight instead of going dark
  const brazierLights = [];
  for (const b of braziers) {
    const l = new THREE.PointLight(0xff9a48, 0, 20 * 3, 1.8);
    l.position.set(b.x, b.y + 1.6, b.z);
    scene.add(l);
    brazierLights.push(l);
  }

  // ------------------------------------------------------------ the dressing
  {
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const stripMesh = instanced(unit, mat.gold, strips);
    if (stripMesh) arch.add(stripMesh);
    const archMesh = instanced(new THREE.TorusGeometry(1, 0.032, 5, 20, Math.PI), mat.gold,
      rings.filter((it) => !it.full).map((it) => ({ p: it.p, s: [it.s[0], it.s[1], 1], r: it.r })));
    if (archMesh) arch.add(archMesh);
    const roseMesh = instanced(new THREE.TorusGeometry(1, 0.028, 5, 22), mat.gold,
      rings.filter((it) => it.full).map((it) => ({ p: it.p, s: [it.s[0], it.s[1], 1], r: [0, Math.PI / 2, 0] })));
    if (roseMesh) arch.add(roseMesh);
    const muntinMesh = instanced(unit, mat.goldDeep, muntins);
    if (muntinMesh) arch.add(muntinMesh);
    const ribMesh = instanced(unit, mat.goldDeep, ribs, false);
    if (ribMesh) arch.add(ribMesh);
    const balGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.055, 0.0), new THREE.Vector2(0.075, 0.05), new THREE.Vector2(0.05, 0.14),
      new THREE.Vector2(0.09, 0.30), new THREE.Vector2(0.05, 0.44), new THREE.Vector2(0.07, 0.5),
    ], 8);
    const balMesh = instanced(balGeo, mat.marble, balusters);
    if (balMesh) arch.add(balMesh);
    const pilMesh = instanced(unit, mat.marble, pilasters);
    if (pilMesh) arch.add(pilMesh);
    if (reveals.length) {
      const revMesh = instanced(new THREE.PlaneGeometry(1, 1), mat.windowDark, reveals, false);
      if (revMesh) arch.add(revMesh);
    }
    if (panes.length) {
      const paneMesh = instanced(new THREE.PlaneGeometry(1, 1), mat.glass, panes, false);
      if (paneMesh) arch.add(paneMesh);
    }
    if (chRings.length) {
      const ringMesh = instanced(new THREE.TorusGeometry(1, 0.028, 5, 16), mat.gold, chRings, false);
      if (ringMesh) arch.add(ringMesh);
    }
    if (chCandles.length) {
      const candleMesh = instanced(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 6), mat.ivory, chCandles, false);
      if (candleMesh) arch.add(candleMesh);
      const dropGeo = new THREE.OctahedronGeometry(0.055, 0);
      const drops = [];
      const nDrop = detail > 0.6 ? 150 : 50;
      for (let i = 0; i < nDrop; i++) {
        const a = rng() * Math.PI * 2;
        const c = chRings[Math.floor(rng() * chRings.length)];
        const r = c.s[0] * (0.35 + rng() * 0.6);
        drops.push({ p: [c.p[0] + Math.cos(a) * r, c.p[1] - 0.18 - rng() * 0.3, c.p[2] + Math.sin(a) * r], s: [1, 1, 1] });
      }
      const dropMat = new THREE.MeshStandardMaterial({
        color: 0xf7f4ee, roughness: 0.08, metalness: 0.1, envMap: mat.env, envMapIntensity: 1.4,
      });
      const dropMesh = instanced(dropGeo, dropMat, drops, false);
      if (dropMesh) arch.add(dropMesh);
    }
  }

  // ------------------------------------------------------------ state
  let openT = 0, opening = false, gateOpen = false;
  const tmp = new THREE.Vector3();

  // the world-side anchors (the scaled architecture lives in `arch`)
  const floorW = groundY + floorY;
  const throneW = { x: AXIS_X, z: throneWZ, y: groundY + floorY + THRONE_S * (daisY - floorY) };
  const frontWZ = wz(fz + H.zF);                 // the portal wall
  const terraceW = {
    x0: wx(fx - TERRACE.x), x1: wx(fx + TERRACE.x),
    z0: wz(fz + TERRACE.z0), z1: wz(fz + TERRACE.z1), y: floorW,
  };
  return {
    group, arch, king: king.rig, kingAnchor, kingHeadY, kingScale: KING_SCALE, guards, braziers, jang, towers,
    scale: SCALE, axisX: AXIS_X,
    gate: { x: AXIS_X, z: PIVOT_Z, y: wY(gateY), towers },
    throne: throneW,
    floorY: floorW,
    portal: { x: AXIS_X, z: frontWZ, y: floorW },
    terrace: terraceW,
    // the forecourt right before the terrace: reaching it starts the audience
    court: { x: AXIS_X, z: terraceW.z1 + 10, hw: 36 },
    // where the village lies from this hall: a camera that wants to look down
    // at it aims here
    villageView: { x: PLACES.market.x, z: PLACES.market.z },
    openGate() {
      if (gateOpen || opening) return;
      opening = true;
    },
    get gateOpen() { return gateOpen; },
    resetGate() {
      gateOpen = false; opening = false; openT = 0;
      port.position.y = gateY;
    },
    kingLook(out = new THREE.Vector3()) {
      return out.set(kingAnchor.x, kingAnchor.y, kingAnchor.z);
    },
    update(dt, opts = {}) {
      const t = opts.time || 0;
      for (const f of flames) {
        for (let i = 0; i < f.sprites.length; i++) {
          const sp = f.sprites[i];
          const k = 0.86 + Math.sin(t * (7.1 + i * 2.3) + f.phase) * 0.16 + Math.sin(t * 3.2 + f.phase + i) * 0.10;
          sp.scale.setScalar((0.86 - i * 0.16) * k * (opts.fireScale || 1));
          sp.position.y = f.y + 0.1 + 0.07 * Math.sin(t * 5.1 + f.phase + i);
        }
      }
      const flick = 0.9 + Math.sin(t * 2.7) * 0.05 + Math.sin(t * 9.1) * 0.04;
      const night = opts.night ?? 0;
      // by night the hall burns brighter: the chandeliers, the sconces and the
      // gate torches turn from warm light into the palace's own beacon
      for (const l of lights) {
        // the hall now spans 4x the distance and its floor is pale marble: the
        // chandeliers light the room warmly instead of blowing it out
        // v39: the night is a dark blue-black now, so the place keeps its
        // torches warm without flooding the forecourt into daylight
        const base = l === gateLight ? 26 * 1.5 : 62 * 0.8;
        l.intensity = base * flick * (opts.lightScale ?? 1) * (1 + 0.30 * night);
      }
      for (let i = 0; i < brazierLights.length; i++) {
        const bl = brazierLights[i];
        bl.intensity = (3 + night * 5) * 2.2 * (0.82 + 0.18 * Math.sin(t * 8.4 + i * 1.7));
      }
      // the tower and front windows glow from within after dark, as if the
      // hall behind them were lit for the king; the great glass panes take a
      // warm light of their own so the whole facade burns softly from the road
      mat.windowDark.emissive.setHex(0xffa24a);
      mat.windowDark.emissiveIntensity = 1.75 * night + 0.06;
      mat.glass.emissive.setHex(0xffb060);
      mat.glass.emissiveIntensity = 0.5 * night;
      for (const g of glows) {
        g.material.opacity = (0.55 + 0.16 * Math.sin(t * 3.1 + g.position.z)) * (0.85 + 0.45 * night);
      }
      for (const b of banners) b.update(t);
      king.rig.spine.rotation.x = 0.10 + Math.sin(t * 0.9) * 0.012;
      king.rig.head.rotation.y = Math.sin(t * 0.23) * 0.09;
      if (opts.lookAt) {
        tmp.copy(opts.lookAt);
        const want = Math.atan2(tmp.x - kingAnchor.x, tmp.z - kingAnchor.z);
        let d = want - king.rig.root.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        king.rig.root.rotation.y += d * Math.min(1, dt * 1.6);
      }
      if (opening) {
        openT = Math.min(1, openT + dt / 1.8);
        port.position.y = gateY + openT * 6.6;
        if (openT >= 1) { opening = false; gateOpen = true; }
      }
    },
  };
}
