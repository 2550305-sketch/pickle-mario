// The seven beasts of the continent: one for each land, and no two alike.
//
// The keeper asked for it plainly — "다 거인이면 너무 지루해" — so each beast is
// its own silhouette, its own skin and its own way of moving: a wood giant that
// walks, an air whale that swims through spore light, a guardian bird that beats
// its wings between the World Tree's boughs, a frost dragon that glides over the
// ridge, a sand crustacean that ploughs under the dunes and breaks out of them, a
// crystal lizard that crawls the cavern's walls and roof, and a lake serpent that
// swims below the water and only now and then shows its head.
//
// Every one of them reads the land it belongs to from the same fields the rest of
// the world uses (world.js terrain, GROVE, GREAT, MOUNTAIN, DESERT, CAVE), so it
// stands on real ground and never wanders into a town, a road or a shrine. They
// are frozen while the title or a cutscene holds the camera, culled by distance,
// and thinned by quality tier so seven giants cost next to nothing.
import * as THREE from '../vendor/three.module.min.js';
import { terrainHeight, WORLD } from './world.js';
import { clamp, lerp, smoothstep, noise2 } from './noise.js';
import { GROVE } from './mushroom.js';
import { GREAT } from './greattree.js';
import { MOUNTAIN } from './mountain.js';
import { DESERT } from './desert.js';
import { CAVE } from './cave.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- materials
const matCache = new Map();
function mat(color, o = {}) {
  const key = color + '|' + (o.rough ?? 0.85) + '|' + (o.metal ?? 0) + '|' + (o.emissive || 0) + '|' + (o.ei || 0) + '|' + (o.op ?? 1) + '|' + (o.flat ? 1 : 0);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0,
      emissive: o.emissive || 0x000000, emissiveIntensity: o.ei || 0,
      transparent: (o.op ?? 1) < 1, opacity: o.op ?? 1,
      flatShading: !!o.flat, side: o.side || THREE.FrontSide,
    });
    matCache.set(key, m);
  }
  return m;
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
let GLOW = null;
function glow() { return GLOW || (GLOW = glowTexture()); }

function halo(color, size, opacity = 0.7) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.setScalar(size);
  return s;
}

function tube(a, b, r0, r1, material, seg = 6) {
  const dir = b.clone().sub(a);
  const len = dir.length() || 0.001;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg, 1), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

// the loop each walker follows, sampled from the heightfield
function loopPath(cx, cz, r, n = 8, phase = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * TAU;
    const rr = r * (1 + 0.16 * noise2(Math.cos(a) * 2.3 + cx * 0.01, Math.sin(a) * 2.3 + cz * 0.01));
    const x = cx + Math.cos(a) * rr;
    const z = cz + Math.sin(a) * rr;
    pts.push({ x, z, y: terrainHeight(x, z) });
  }
  return pts;
}

function sampleLoop(pts, u) {
  const n = pts.length;
  const f = ((u % 1) + 1) % 1 * n;
  const i = Math.floor(f), k = f - i;
  const a = pts[i % n], b = pts[(i + 1) % n];
  return {
    x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), y: lerp(a.y, b.y, k),
    tx: b.x - a.x, tz: b.z - a.z,
  };
}

// where each beast keeps to: the map and the relics read this table too
export const BEASTS = {
  ent: { x: -550, z: -172, r: 44, cull: 620, key: 'ent' },
  whale: { x: GROVE.x, z: GROVE.z, r: 70, cull: 520, key: 'whale' },
  bird: { x: GREAT.x, z: GREAT.z, r: 86, cull: 700, key: 'bird' },
  dragon: { x: MOUNTAIN.x, z: MOUNTAIN.z, r: 104, cull: 820, key: 'dragon' },
  crab: { x: 826, z: 44, r: 62, cull: 480, key: 'crab' },
  lizard: { x: -345, z: -352, r: 30, cull: 260, key: 'lizard' },
  serpent: { x: WORLD.lake.x, z: WORLD.lake.z, r: 58, cull: 460, key: 'serpent' },
};

// ===================================================================== the ent
function buildEnt(tier) {
  const g = new THREE.Group();
  const bark = mat(0x4a3a29, { rough: 0.98 });
  const barkDark = mat(0x33261b, { rough: 1.0 });
  const moss = mat(0x3d5330, { rough: 0.95 });
  const mossLit = mat(0x4f6b3a, { rough: 0.9, emissive: 0x1b2a12, ei: 0.35 });
  const leaf = mat(0x2c4024, { rough: 0.9, flat: true });
  const leaf2 = mat(0x3b562c, { rough: 0.9, flat: true });
  const eyeMat = mat(0xffb45a, { emissive: 0xff8a2a, ei: 2.2, rough: 0.3 });

  const body = new THREE.Group();
  body.position.y = 5.4;
  g.add(body);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 3.1, 15.5, 9, 3), bark);
  trunk.position.y = 3.2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  body.add(trunk);
  // bark ridges
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.32, 12.5, 4), barkDark);
    ridge.position.set(Math.cos(a) * 2.1, 3.1, Math.sin(a) * 2.1);
    ridge.rotation.z = Math.cos(a) * 0.06;
    ridge.rotation.x = -Math.sin(a) * 0.06;
    body.add(ridge);
  }
  // moss patches
  for (let i = 0; i < (tier === 'low' ? 5 : 9); i++) {
    const a = (i * 2.39) % TAU;
    const y = 1.0 + (i % 5) * 2.4;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.55 + (i % 3) * 0.22, 6, 4), i % 2 ? moss : mossLit);
    p.position.set(Math.cos(a) * 2.35, y, Math.sin(a) * 2.35);
    p.scale.set(1, 0.55, 1);
    body.add(p);
  }
  // the hollow face: a dark mouth of wood with two burning eyes
  const face = new THREE.Mesh(new THREE.SphereGeometry(1.55, 10, 8), barkDark);
  face.position.set(0, 10.2, 1.45);
  face.scale.set(1, 1.15, 0.55);
  body.add(face);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 1.0), bark);
  brow.position.set(0, 11.1, 1.75);
  brow.rotation.x = 0.12;
  body.add(brow);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), eyeMat);
    e.position.set(s * 0.62, 10.3, 2.06);
    body.add(e);
    eyes.push(e);
    if (tier !== 'low') {
      const h = halo(0xffa050, 1.5, 0.55);
      h.position.copy(e.position);
      body.add(h);
    }
  }
  // the crown: a dark canopy the wood itself would mistake for its own
  const crown = new THREE.Group();
  crown.position.y = 11.6;
  body.add(crown);
  const blobs = tier === 'low' ? 7 : tier === 'medium' ? 11 : 15;
  for (let i = 0; i < blobs; i++) {
    const a = (i * 2.399) % TAU;
    const rr = 1.4 + (i % 4) * 1.05;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 + (i % 3) * 0.55, 1), i % 3 ? leaf : leaf2);
    b.position.set(Math.cos(a) * rr, 0.6 + (i % 5) * 0.85, Math.sin(a) * rr * 0.9);
    b.castShadow = tier !== 'low';
    crown.add(b);
  }
  // arms: two long boughs ending in three twig fingers
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 2.2, 8.6, 0);
    body.add(shoulder);
    const upper = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 1.2, -4.6, 0.3), 0.62, 0.42, bark, 7);
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.set(s * 1.2, -4.6, 0.3);
    shoulder.add(elbow);
    const fore = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.5, -4.2, 0.9), 0.40, 0.24, bark, 6);
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.set(s * 0.5, -4.2, 0.9);
    elbow.add(hand);
    for (let f = 0; f < 3; f++) {
      const a = (f - 1) * 0.55;
      const fin = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.sin(a) * 0.9, -1.3, Math.cos(a) * 0.7), 0.15, 0.05, barkDark, 5);
      hand.add(fin);
    }
    arms.push({ shoulder, elbow, s });
  }
  // legs: root legs with splayed toes
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 1.35, 0.6, 0);
    g.add(hip);
    const thigh = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.35, -2.9, 0.1), 1.05, 0.72, bark, 7);
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.set(s * 0.35, -2.9, 0.1);
    hip.add(knee);
    const shin = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -2.6, -0.2), 0.70, 0.5, bark, 6);
    knee.add(shin);
    const foot = new THREE.Group();
    foot.position.set(0, -2.6, -0.2);
    knee.add(foot);
    for (let f = 0; f < 4; f++) {
      const a = (f - 1.5) * 0.42;
      const toe = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.sin(a) * 0.95, -0.25, Math.cos(a) * 1.05), 0.30, 0.12, barkDark, 5);
      foot.add(toe);
    }
    legs.push({ hip, knee, s });
  }
  // hanging moss below the arms
  if (tier !== 'low') {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.6 + (i % 3) * 0.7), moss);
      m.position.set(-2.6 + (i % 4) * 1.7, 8.2 - (i % 3) * 0.6, 1.6);
      m.rotation.y = (i % 2 ? 0.3 : -0.2);
      m.material = moss;
      body.add(m);
    }
  }

  return {
    group: g, body, crown, arms, legs, eyes,
    height: 19.5,
  };
}

// ================================================================== air whale
function buildWhale(tier) {
  const g = new THREE.Group();
  const skin = mat(0x2a4a56, { rough: 0.62, emissive: 0x0d2b30, ei: 0.55 });
  const skinDark = mat(0x1a333c, { rough: 0.7 });
  const belly = mat(0x8fd8c8, { rough: 0.55, emissive: 0x2c8a7a, ei: 0.45 });
  const glowMat = mat(0x9bffe8, { emissive: 0x63f0c8, ei: 2.0, rough: 0.3 });
  const finMat = mat(0x4a8a8c, { rough: 0.6, emissive: 0x12383a, ei: 0.4, op: 0.96 });

  const root = new THREE.Group();
  g.add(root);
  const body = new THREE.Group();
  root.add(body);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(3.0, 11.0, 8, 14), skin);
  torso.rotation.z = Math.PI / 2;
  torso.castShadow = tier !== 'low';
  body.add(torso);
  // the head swells and the jaw runs down the front
  const head = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 10), skin);
  head.position.x = 7.6;
  head.scale.set(1.15, 0.95, 1.0);
  body.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), belly);
  jaw.position.set(8.1, -1.1, 0);
  jaw.scale.set(1.25, 0.55, 0.9);
  body.add(jaw);
  // eyes
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), glowMat);
    e.position.set(8.4, 0.7, s * 2.35);
    body.add(e);
  }
  // the glowing underside: a line of spots from jaw to fluke
  for (let i = 0; i < (tier === 'low' ? 6 : 12); i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.30 + (i % 3) * 0.06, 6, 5), belly);
    p.position.set(5.4 - i * 1.05, -2.35 + (i % 2) * 0.10, Math.sin(i * 1.7) * 0.55);
    body.add(p);
  }
  // whiskers: long luminous threads off the jaw
  const whiskers = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const w = tube(new THREE.Vector3(8.9, -1.7, 0), new THREE.Vector3(9.7 + Math.cos(a) * 1.4, -1.3 + Math.sin(a) * 1.0, Math.sin(a) * 1.8), 0.07, 0.02, glowMat, 4);
    body.add(w);
    whiskers.push(w);
  }
  // pectoral fins
  const fins = [];
  for (const s of [-1, 1]) {
    const fin = new THREE.Group();
    fin.position.set(2.2, -0.9, s * 2.5);
    body.add(fin);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.4, 5), finMat);
    blade.rotation.z = Math.PI / 2;
    blade.rotation.x = s * 0.5;
    blade.position.set(-2.0, -0.9, s * 2.4);
    blade.scale.set(1, 0.28, 1);
    fin.add(blade);
    fins.push({ fin, s });
  }
  // the fluke: two fans on a stalk, beating up and down
  const fluke = new THREE.Group();
  fluke.position.x = -8.2;
  body.add(fluke);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 2.6, 8), skinDark);
  stalk.rotation.z = Math.PI / 2;
  stalk.position.x = -1.1;
  fluke.add(stalk);
  for (const s of [-1, 1]) {
    const fan = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.4, 4), finMat);
    fan.rotation.z = Math.PI / 2;
    fan.rotation.x = s * 0.22;
    fan.position.set(-3.0, 0, s * 1.5);
    fan.scale.set(0.5, 1, 1);
    fluke.add(fan);
  }
  const light = new THREE.PointLight(0x63f0c8, 0, 90, 1.6);
  light.position.set(0, -1.5, 0);
  root.add(light);

  return { group: g, body, root, fins, fluke, whiskers, light, fireflies: [], length: 20 };
}

// ===================================================================== the bird
function buildBird(tier) {
  const g = new THREE.Group();
  const feather = mat(0xc9a24a, { rough: 0.55, metal: 0.25, emissive: 0x5a3a10, ei: 0.55 });
  const feather2 = mat(0xe8c878, { rough: 0.5, metal: 0.3, emissive: 0x6a4a14, ei: 0.7 });
  const aether = mat(0x8ce8ff, { emissive: 0x2aa8c8, ei: 1.4, rough: 0.35, op: 0.85 });
  const beak = mat(0x3a2e22, { rough: 0.5, metal: 0.5 });
  const eyeMat = mat(0xffe9a8, { emissive: 0xffc040, ei: 2.4, rough: 0.2 });

  const body = new THREE.Group();
  g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 9), feather);
  torso.scale.set(1.5, 1.0, 0.95);
  torso.castShadow = tier !== 'low';
  body.add(torso);
  const neck = tube(new THREE.Vector3(2.6, 0.5, 0), new THREE.Vector3(4.4, 2.0, 0), 1.0, 0.72, feather2, 8);
  body.add(neck);
  const head = new THREE.Group();
  head.position.set(4.9, 2.35, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 9), feather2);
  head.add(skull);
  const bill = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.7, 8), beak);
  bill.rotation.z = -Math.PI / 2;
  bill.position.set(1.25, -0.1, 0);
  head.add(bill);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 5), eyeMat);
    e.position.set(0.55, 0.28, s * 0.58);
    head.add(e);
  }
  // crest
  for (let i = 0; i < 4; i++) {
    const c = tube(new THREE.Vector3(-0.4, 1.0, 0), new THREE.Vector3(-1.4 - i * 0.5, 1.9 + i * 0.45, (i - 1.5) * 0.28), 0.11, 0.02, aether, 4);
    head.add(c);
  }
  // tail: five long feathers trailing behind
  const tail = new THREE.Group();
  tail.position.set(-3.4, 0.3, 0);
  body.add(tail);
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.36, 6.4 + (i % 2) * 2.0, 4), i % 2 ? aether : feather2);
    f.rotation.z = Math.PI / 2;
    f.rotation.y = (i - 2) * 0.16;
    f.position.set(-3.4, 0.1 + (i % 2) * 0.2, (i - 2) * 0.55);
    f.scale.set(0.8, 1, 0.28);
    tail.add(f);
  }
  // wings: three feather blades on a bone arm, one joint, a big slow beat
  const wings = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.4, 1.2, s * 2.1);
    body.add(sh);
    const arm = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.4, 0.4, s * 5.4), 0.5, 0.35, feather, 6);
    sh.add(arm);
    const tip = new THREE.Group();
    tip.position.set(-0.4, 0.4, s * 5.4);
    sh.add(tip);
    const arm2 = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-1.3, 0.3, s * 6.2), 0.33, 0.2, feather, 6);
    tip.add(arm2);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(1.05, 7.2 + i * 1.3, 4), i === 0 ? aether : feather2);
      f.rotation.z = Math.PI / 2;
      f.rotation.x = s * (0.15 + i * 0.10);
      f.position.set(-4.2 - i * 1.1, -0.3 - i * 0.25, s * (5.6 + i * 0.9));
      f.scale.set(1, 1, 0.16);
      tip.add(f);
    }
    wings.push({ sh, tip, s });
  }
  const light = new THREE.PointLight(0xffcf7a, 0, 120, 1.5);
  light.position.set(0, 0, 0);
  g.add(light);
  return { group: g, body, head, wings, tail, light, span: 24 };
}

// ================================================================== frost dragon
function buildDragon(tier) {
  const g = new THREE.Group();
  const scale = mat(0x6d8595, { rough: 0.55, metal: 0.35, emissive: 0x10202c, ei: 0.5 });
  const scaleDark = mat(0x41525f, { rough: 0.6, metal: 0.3 });
  const ice = mat(0xbff2ff, { emissive: 0x62c8ff, ei: 1.5, rush: 0.3, rough: 0.25 });
  const membrane = mat(0x8fb6c8, { rough: 0.6, op: 0.62, side: THREE.DoubleSide, emissive: 0x1c3a4a, ei: 0.5 });
  const eyeMat = mat(0x9fe8ff, { emissive: 0x48c8ff, ei: 2.6, rough: 0.2 });

  const body = new THREE.Group();
  g.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 6.4, 8, 12), scale);
  torso.rotation.z = Math.PI / 2;
  torso.castShadow = tier !== 'low';
  body.add(torso);
  // a ridge of ice spines down the back
  for (let i = 0; i < (tier === 'low' ? 5 : 9); i++) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5 + (i % 3) * 0.5, 4), ice);
    s.position.set(3.0 - i * 0.85, 2.2 - (i % 2) * 0.15, 0);
    s.rotation.x = 0.12;
    body.add(s);
  }
  // neck: three vertebrae rising to the head
  const neck = new THREE.Group();
  neck.position.set(3.4, 0.8, 0);
  body.add(neck);
  let px = 0, py = 0;
  const joints = [];
  for (let i = 0; i < 3; i++) {
    const nx = px + 1.7, ny = py + 0.95 - i * 0.12;
    const seg = tube(new THREE.Vector3(px, py, 0), new THREE.Vector3(nx, ny, 0), 1.15 - i * 0.22, 0.9 - i * 0.2, scale, 8);
    neck.add(seg);
    joints.push({ x: nx, y: ny });
    px = nx; py = ny;
  }
  const head = new THREE.Group();
  head.position.set(px, py, 0);
  neck.add(head);
  const skull = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.2, 8), scale);
  skull.rotation.z = -Math.PI / 2;
  skull.scale.set(1, 1, 0.85);
  skull.position.x = 0.8;
  head.add(skull);
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 6), scaleDark);
  jaw.rotation.z = -Math.PI / 2;
  jaw.position.set(0.9, -0.5, 0);
  head.add(jaw);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.9, 6), ice);
    horn.position.set(-0.4, 0.55, s * 0.55);
    horn.rotation.x = -s * 0.3;
    horn.rotation.z = 0.6;
    head.add(horn);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.15, 7, 5), eyeMat);
    e.position.set(0.75, 0.28, s * 0.5);
    head.add(e);
  }
  // tail: six tapering segments
  const tail = new THREE.Group();
  tail.position.set(-4.2, 0.2, 0);
  body.add(tail);
  const tailSegs = [];
  let tx = 0, ty = 0;
  for (let i = 0; i < 6; i++) {
    const nx = tx - (1.9 - i * 0.18), ny = ty - 0.10 - i * 0.03;
    const seg = tube(new THREE.Vector3(tx, ty, 0), new THREE.Vector3(nx, ny, 0), 1.05 - i * 0.15, 0.9 - i * 0.14, scale, 7);
    tail.add(seg);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 4), ice);
    fin.position.set(nx, ny + 0.7, 0);
    tail.add(fin);
    tailSegs.push(seg);
    tx = nx; ty = ny;
  }
  // wings: bone arm, membrane sail, spread wide and holding the air
  const wings = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.5, 1.6, s * 2.0);
    body.add(sh);
    const arm = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.3, 0.8, s * 7.2), 0.55, 0.38, scaleDark, 6);
    sh.add(arm);
    const elbow = new THREE.Group();
    elbow.position.set(0.3, 0.8, s * 7.2);
    sh.add(elbow);
    const fore = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-1.6, 0.5, s * 8.4), 0.36, 0.16, scaleDark, 6);
    elbow.add(fore);
    // the sail: two triangles from the bones to the flank
    for (let k = 0; k < 2; k++) {
      const geo = new THREE.BufferGeometry();
      const p0 = new THREE.Vector3(0.2, 0.7, s * 6.4);
      const p1 = new THREE.Vector3(-1.4, 0.5, s * 8.0);
      const p2 = new THREE.Vector3(-2.2 - k * 1.2, -1.6 - k * 0.5, s * (0.4 + k * 2.4));
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
      ], 3));
      geo.computeVertexNormals();
      const sail = new THREE.Mesh(geo, membrane);
      sh.add(sail);
    }
    wings.push({ sh, elbow, s });
  }
  const light = new THREE.PointLight(0x74d8ff, 0, 100, 1.4);
  g.add(light);
  return { group: g, body, neck, head, tail, wings, light, span: 34 };
}

// ============================================================ sand crustacean
function buildCrab(tier) {
  const g = new THREE.Group();
  const shell = mat(0x9a6836, { rough: 0.78, metal: 0.1, emissive: 0x2a1505, ei: 0.25 });
  const shellDark = mat(0x6b4423, { rough: 0.85 });
  const sandMat = mat(0xb89a6a, { rough: 1.0 });
  const eyeMat = mat(0xffd27a, { emissive: 0xff9a2a, ei: 2.2, rough: 0.25 });
  const under = mat(0xc9a878, { rough: 0.8 });

  const body = new THREE.Group();
  g.add(body);
  // carapace: a wide dome, ridged and spined
  const cara = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 9, 0, TAU, 0, Math.PI * 0.58), shell);
  cara.scale.set(1.25, 0.72, 0.95);
  cara.castShadow = tier !== 'low';
  body.add(cara);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(3.8, 12, 7, 0, TAU, Math.PI * 0.5, Math.PI * 0.5), under);
  belly.scale.set(1.22, 0.55, 0.92);
  belly.position.y = -0.1;
  body.add(belly);
  for (let i = 0; i < (tier === 'low' ? 6 : 11); i++) {
    const a = (i / 11) * TAU;
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2 + (i % 3) * 0.55, 5), shellDark);
    s.position.set(Math.cos(a) * 4.1, 1.9 + (i % 2) * 0.2, Math.sin(a) * 3.0);
    s.rotation.z = -Math.cos(a) * 0.5;
    s.rotation.x = Math.sin(a) * 0.5;
    body.add(s);
  }
  // the shell ridges
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(3.4 - i * 0.6, 0.16, 5, 18), shellDark);
    r.rotation.x = Math.PI / 2;
    r.position.y = 0.6 + i * 0.55;
    r.scale.set(1.1, 1, 0.85);
    body.add(r);
  }
  // eyes on stalks
  for (const s of [-1, 1]) {
    const stalk = tube(new THREE.Vector3(s * 1.5, 1.4, 2.6), new THREE.Vector3(s * 1.9, 3.4, 3.2), 0.18, 0.14, shellDark, 5);
    body.add(stalk);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.30, 8, 6), eyeMat);
    e.position.set(s * 1.9, 3.5, 3.2);
    body.add(e);
  }
  // claws: a heavy pair the size of a door
  const claws = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 3.2, 0.6, 3.0);
    body.add(sh);
    const arm = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 1.4, 0.2, 3.4), 0.55, 0.45, shell, 6);
    sh.add(arm);
    const claw = new THREE.Group();
    claw.position.set(s * 1.4, 0.2, 3.4);
    sh.add(claw);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), shellDark);
    palm.scale.set(1.0, 0.9, 1.3);
    claw.add(palm);
    const upper = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 6), shell);
    upper.rotation.x = -Math.PI / 2;
    upper.position.set(0, 0.5, 1.6);
    claw.add(upper);
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.50, 2.2, 6), shellDark);
    lower.rotation.x = -Math.PI / 2;
    lower.position.set(0, -0.45, 1.5);
    claw.add(lower);
    claws.push({ sh, claw, s });
  }
  // legs: six, jointed, raking the sand
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const hip = new THREE.Group();
      hip.position.set(s * 3.6, 0.1, -1.4 + i * 1.5);
      body.add(hip);
      const thigh = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 2.2, -0.9, 0), 0.38, 0.30, shellDark, 5);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.set(s * 2.2, -0.9, 0);
      hip.add(knee);
      const shin = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 1.4, -2.0, 0.3), 0.28, 0.14, shellDark, 5);
      knee.add(shin);
      legs.push({ hip, knee, s, i });
    }
  }
  // the sand it pushes ahead of it: a mound and a wake ring
  const mound = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 6, 0, TAU, 0, Math.PI * 0.5), sandMat);
  mound.scale.set(1.2, 0.5, 1.1);
  mound.position.y = -1.2;
  g.add(mound);
  const wake = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.35, 6, 22), sandMat);
  wake.rotation.x = Math.PI / 2;
  wake.position.y = 0.08;
  g.add(wake);
  return { group: g, body, mound, wake, claws, legs, length: 12 };
}

// ================================================================ crystal lizard
function buildLizard(tier) {
  const g = new THREE.Group();
  const hide = mat(0x3f3a4e, { rough: 0.85, emissive: 0x0d1020, ei: 0.3 });
  const hide2 = mat(0x514a63, { rough: 0.8 });
  const crystal = mat(0xa8f0ff, { emissive: 0x35d8ff, ei: 1.9, rough: 0.2, metal: 0.15 });
  const violet = mat(0xd6b0ff, { emissive: 0x9a55ff, ei: 1.7, rough: 0.25 });
  const eyeMat = mat(0xfff2a8, { emissive: 0xffd04a, ei: 2.3, rough: 0.2 });

  const body = new THREE.Group();
  g.add(body);
  const segs = [];
  const N = 6;
  for (let i = 0; i < N; i++) {
    const r = 0.95 - i * 0.09;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 ? hide2 : hide);
    seg.scale.set(1.0, 0.75, 1.15);
    seg.position.x = -i * 1.05;
    seg.castShadow = tier !== 'low';
    body.add(seg);
    segs.push(seg);
    // crystal spines
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.34 + (i % 3) * 0.12, 0), i % 3 === 2 ? violet : crystal);
    c.position.set(-i * 1.05, r * 0.72, 0);
    c.scale.set(1, 1.8, 1);
    body.add(c);
  }
  const head = new THREE.Group();
  head.position.x = 1.25;
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.92, 10, 8), hide2);
  skull.scale.set(1.5, 0.8, 1.05);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.35, 6), hide2);
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(1.15, -0.1, 0);
  head.add(snout);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), eyeMat);
    e.position.set(0.42, 0.28, s * 0.52);
    head.add(e);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 4), crystal);
    horn.position.set(-0.25, 0.65, s * 0.4);
    horn.rotation.x = -s * 0.35;
    head.add(horn);
  }
  // tail: four thinning segments with a crystal tip
  const tail = new THREE.Group();
  tail.position.x = -5.9;
  body.add(tail);
  let tx = 0;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(new THREE.ConeGeometry(0.55 - i * 0.11, 1.5, 6), hide);
    seg.rotation.z = -Math.PI / 2;
    seg.position.x = tx - 0.7;
    tail.add(seg);
    tx -= 1.35;
  }
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystal);
  tip.position.x = tx - 0.4;
  tail.add(tip);
  // four clinging legs, two joints each
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const hip = new THREE.Group();
      hip.position.set(2.1 - i * 2.6, -0.1, s * 0.85);
      body.add(hip);
      const upper = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.4, -0.35, s * 0.9), 0.20, 0.15, hide2, 5);
      hip.add(upper);
      const knee = new THREE.Group();
      knee.position.set(0.4, -0.35, s * 0.9);
      hip.add(knee);
      const lower = tube(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.1, -0.75, s * 0.55), 0.14, 0.08, hide, 4);
      knee.add(lower);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), hide2);
      foot.position.set(-0.1, -0.78, s * 0.55);
      knee.add(foot);
      legs.push({ hip, knee, s, i });
    }
  }
  const light = new THREE.PointLight(0x54e0ff, 0, 26, 1.6);
  g.add(light);
  return { group: g, body, head, tail, legs, segs, light, length: 11 };
}

// ================================================================== lake serpent
function buildSerpent(tier) {
  const g = new THREE.Group();
  const hide = mat(0x1d5a5e, { rough: 0.62, metal: 0.15, emissive: 0x0a2a2c, ei: 0.5 });
  const hide2 = mat(0x2c7a72, { rough: 0.58, metal: 0.15, emissive: 0x0d3a38, ei: 0.5 });
  const fin = mat(0x8ae8d0, { emissive: 0x38b898, ei: 1.1, rough: 0.4, op: 0.9, side: THREE.DoubleSide });
  const eyeMat = mat(0xd8ffe8, { emissive: 0x50ffb0, ei: 2.5, rough: 0.2 });

  const body = new THREE.Group();
  g.add(body);
  const N = tier === 'low' ? 16 : tier === 'medium' ? 22 : 28;
  const segs = [];
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const r = 1.5 * (1 - 0.78 * Math.pow(k, 1.3)) + 0.22;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 ? hide : hide2);
    seg.scale.set(1.0, 0.9, 1.0);
    seg.castShadow = tier !== 'low' && i < 6;
    body.add(seg);
    segs.push(seg);
    // a ridge of fins down the spine, taller over the shoulders
    if (i % 2 === 0 && i < N - 2) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85 + 0.5 * Math.sin(k * Math.PI), 4), fin);
      f.position.y = r * 0.95;
      seg.add(f);
    }
  }
  // the head, lifted out of the water now and then
  const head = new THREE.Group();
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 9), hide2);
  skull.scale.set(1.5, 0.9, 0.9);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 7), hide2);
  snout.scale.set(1.5, 0.65, 0.8);
  snout.position.set(1.9, -0.15, 0);
  head.add(snout);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.20, 7, 5), eyeMat);
    e.position.set(1.15, 0.42, s * 0.75);
    head.add(e);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.20, 1.5, 5), fin);
    horn.position.set(-0.5, 0.75, s * 0.55);
    horn.rotation.z = 0.7;
    horn.rotation.x = -s * 0.25;
    head.add(horn);
  }
  // a crest fin behind the head
  const crest = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.2, 4), fin);
  crest.position.set(-1.0, 1.15, 0);
  crest.scale.set(1, 1, 0.16);
  crest.rotation.z = 0.35;
  head.add(crest);
  const light = new THREE.PointLight(0x50ffb0, 0, 40, 1.5);
  g.add(light);
  return { group: g, body, head, segs, light, N, length: 34 };
}

// ==================================================================== the class
export class Beasts {
  constructor(scene, field, tierName = 'medium', opts = {}) {
    this.scene = scene;
    this.field = field;
    this.tier = tierName;
    this.cave = opts.cave || null;
    this.time = 0;
    this.active = true;
    this.reactions = {};
    this.onFootstep = null;
    this.onDust = null;
    this.onSpark = null;
    this.onCall = null;
    this.onMist = null;
    this.list = [];

    this.root = new THREE.Group();
    this.root.name = 'beasts';
    scene.add(this.root);

    this.buildEnt();
    this.buildWhale();
    this.buildBird();
    this.buildDragon();
    this.buildCrab();
    this.buildLizard();
    this.buildSerpent();
  }

  add(id, built, meta) {
    const entry = {
      id, meta, built, group: built.group,
      pos: new THREE.Vector3(meta.x, 0, meta.z),
      radius: meta.hitR || 10,
      visible: true,
      localT: Math.random() * 10,
    };
    built.group.position.set(meta.x, 0, meta.z);
    // nothing shows until the world is live: the title and a cutscene have their
    // own frames, and a beast in another land has no business being drawn
    built.group.visible = false;
    this.root.add(built.group);
    this.list.push(entry);
    return entry;
  }

  // ------------------------------------------------------------------- ent
  buildEnt() {
    const b = buildEnt(this.tier);
    const meta = { ...BEASTS.ent, hitR: 12 };
    const e = this.add('ent', b, meta);
    e.phase = 0;
    e.path = loopPath(meta.x, meta.z, meta.r, 8, 0.4);
    e.update = (dt) => {
      const speed = 1.35;              // a wood giant does not hurry
      const per = 190;                 // seconds for one turn of its wood
      e.phase = (e.phase + dt * speed / per) % 1;
      const s = sampleLoop(e.path, e.phase);
      const gy = this.field.sample(s.x, s.z);
      const stride = Math.sin(e.localT * 3.1);
      const bob = Math.abs(Math.cos(e.localT * 3.1)) * 0.55;
      // the legs hang 4.9 m under the body: the feet stand on the ground
      b.group.position.set(s.x, gy + 4.9 + bob, s.z);
      b.group.rotation.y = Math.atan2(s.tx, s.tz);
      e.pos.set(s.x, gy + 11, s.z);
      // the legs swing and the shoulders counter-swing
      b.legs.forEach((l, i) => {
        l.hip.rotation.x = Math.sin(e.localT * 3.1 + i * Math.PI) * 0.42;
        l.knee.rotation.x = Math.max(0, Math.sin(e.localT * 3.1 + i * Math.PI + 1.2)) * 0.5;
      });
      b.arms.forEach((a, i) => {
        a.shoulder.rotation.x = Math.sin(e.localT * 3.1 + i * Math.PI + 1.0) * 0.30;
        a.elbow.rotation.x = 0.12 + Math.sin(e.localT * 3.1 * 0.5) * 0.06;
      });
      b.body.rotation.z = stride * 0.035;
      b.crown.rotation.z = stride * 0.05;
      b.crown.rotation.x = Math.sin(e.localT * 0.7) * 0.03;
      // a footfall shakes the ground for anyone near
      const stepPhase = Math.floor(e.localT * 3.1 / Math.PI);
      if (stepPhase !== e.stepPhase) {
        e.stepPhase = stepPhase;
        const d = this.playerDist(s.x, s.z);
        if (d < 90 && this.onFootstep) this.onFootstep(s.x, gy, s.z, clamp(1 - d / 90, 0, 1));
      }
      const eye = this.reactions.ent ? 1.8 : 1;
      b.eyes.forEach((ey) => { ey.scale.setScalar(1 + 0.08 * Math.sin(e.localT * 2.3) * eye); });
    };
    return e;
  }

  // ----------------------------------------------------------------- whale
  buildWhale() {
    const b = buildWhale(this.tier);
    const meta = { ...BEASTS.whale, hitR: 9 };
    const e = this.add('whale', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.055;
      const rad = 52 + Math.sin(t * 0.09) * 8;
      const x = GROVE.x + Math.cos(a) * rad;
      const z = GROVE.z + Math.sin(a) * rad;
      const gy = this.field.sample(x, z);
      const y = gy + 40 + Math.sin(t * 0.31) * 5.5 + Math.sin(t * 0.77) * 1.2;
      b.group.position.set(x, y, z);
      // it faces along the circle and banks into the turn
      b.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2;
      b.root.rotation.z = Math.sin(t * 0.31) * 0.10;
      b.root.rotation.x = -0.06;
      // slow fluke beat, fins rowing
      b.fluke.rotation.z = Math.sin(t * 0.9) * 0.42;
      b.fins.forEach((f) => { f.fin.rotation.x = f.s * (0.35 + Math.sin(t * 0.7 + (f.s > 0 ? 0.6 : 0)) * 0.30); });
      b.whiskers.forEach((w, i) => { w.rotation.x = Math.sin(t * 1.3 + i) * 0.06; });
      b.body.rotation.y = Math.sin(t * 0.5) * 0.05;
      const d = this.playerDist(x, z);
      const lit = d < 220 || this.reactions.whale;
      b.light.visible = lit && this.tier !== 'low';
      b.light.intensity = lit ? (this.tier === 'low' ? 6 : 12) * (0.9 + 0.1 * Math.sin(t * 2)) : 0;
      e.pos.set(x, y, z);
      if (d < 200 && Math.random() < dt * 0.12 && this.onCall) this.onCall('whale', x, y, z);
    };
    return e;
  }

  // ------------------------------------------------------------------ bird
  buildBird() {
    const b = buildBird(this.tier);
    const meta = { ...BEASTS.bird, hitR: 11 };
    const e = this.add('bird', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.075 + 1.3;
      const rad = 84 + Math.sin(t * 0.13) * 16;
      const x = GREAT.x + Math.cos(a) * rad;
      const z = GREAT.z + Math.sin(a) * rad;
      // it rises and dips around the crown, never through a bough
      const y = 292 + 150 + Math.sin(t * 0.19) * 22 + Math.sin(t * 0.61) * 5;
      b.group.position.set(x, y, z);
      b.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2;
      const bank = Math.sin(t * 0.19 + 0.6);
      b.group.rotation.z = -bank * 0.22;
      b.group.rotation.x = Math.sin(t * 0.37) * 0.05;
      const flap = Math.sin(t * 1.55);
      b.wings.forEach((w) => {
        w.sh.rotation.z = w.s * (0.10 + flap * 0.55);
        w.tip.rotation.z = w.s * (0.05 + Math.sin(t * 1.55 - 0.6) * 0.38);
      });
      b.tail.rotation.x = Math.sin(t * 0.8) * 0.12;
      b.head.rotation.y = Math.sin(t * 0.45) * 0.22;
      const d = this.playerDist(x, z);
      b.light.visible = d < 240 && this.tier !== 'low';
      b.light.intensity = d < 240 ? (this.tier === 'low' ? 4 : 9) : 0;
      e.pos.set(x, y, z);
      if (d < 260 && Math.random() < dt * 0.08 && this.onCall) this.onCall('bird', x, y, z);
    };
    return e;
  }

  // ---------------------------------------------------------------- dragon
  buildDragon() {
    const b = buildDragon(this.tier);
    const meta = { ...BEASTS.dragon, hitR: 14 };
    const e = this.add('dragon', b, meta);
    e.breath = 2.5;
    e.update = (dt) => {
      const t = e.localT;
      const a = -t * 0.048;
      const rad = 108 + Math.sin(t * 0.11) * 20;
      const x = MOUNTAIN.x + Math.cos(a) * rad;
      const z = MOUNTAIN.z + Math.sin(a) * rad;
      // hold a height over the ridge line, half again the tallest ground below
      const gy = this.field.sample(x, z);
      const target = gy + 62 + Math.sin(t * 0.17) * 14;
      e.alt = e.alt === undefined ? target : lerp(e.alt, target, clamp(dt * 0.6, 0, 1));
      const y = e.alt;
      b.group.position.set(x, y, z);
      b.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2;
      const bank = Math.sin(t * 0.11 + 1.1);
      b.group.rotation.z = -bank * 0.30;
      b.group.rotation.x = -0.05 + Math.sin(t * 0.2) * 0.04;
      const flap = Math.sin(t * 0.85);
      b.wings.forEach((w) => {
        w.sh.rotation.z = w.s * (0.18 + flap * 0.22);
        w.elbow.rotation.z = w.s * (-0.04 + Math.sin(t * 0.85 - 0.7) * 0.12);
        w.sh.rotation.x = w.s * Math.sin(t * 0.31) * 0.05;
      });
      b.tail.rotation.y = Math.sin(t * 0.62) * 0.10;
      b.neck.rotation.y = Math.sin(t * 0.33) * 0.12;
      b.head.rotation.x = Math.sin(t * 0.5) * 0.08;
      e.pos.set(x, y, z);
      // its cold breath: a long plume that fades as it falls
      e.breath -= dt;
      if (e.breath < 0) {
        e.breath = 9 + Math.random() * 6;
        e.breathOn = 1.6;
        if (this.onCall) this.onCall('dragon', x, y, z);
      }
      if (e.breathOn > 0) {
        e.breathOn -= dt;
        if (this.onMist) {
          const hw = new THREE.Vector3();
          b.head.getWorldPosition(hw);
          this.onMist(hw.x, hw.y - 0.3, hw.z, 3);
        }
      }
      const d = this.playerDist(x, z);
      b.light.visible = d < 260 && this.tier !== 'low';
      b.light.intensity = d < 260 ? (this.tier === 'low' ? 5 : 12) : 0;
    };
    return e;
  }

  // ------------------------------------------------------------------ crab
  buildCrab() {
    const b = buildCrab(this.tier);
    const meta = { ...BEASTS.crab, hitR: 11 };
    const e = this.add('crab', b, meta);
    e.path = loopPath(meta.x, meta.z, meta.r, 7, 2.1);
    e.phase = 0;
    e.surf = 0;          // 0 buried, 1 fully out of the sand
    e.surfT = 6;
    e.update = (dt) => {
      const t = e.localT;
      const per = 74;
      e.phase = (e.phase + dt * 2.4 / per) % 1;
      const s = sampleLoop(e.path, e.phase);
      const gy = this.field.sample(s.x, s.z);
      // the shell rides just under the sand; now and then it breaks out and arcs
      e.surfT -= dt;
      if (this.forceSurf) { e.surfOn = 5; e.surfT = 5; }
      if (e.surfT < 0) { e.surfT = 16 + Math.random() * 10; e.surfOn = 2.4; if (this.onCall) this.onCall('crab', s.x, gy, s.z); }
      if (e.surfOn > 0) {
        e.surfOn -= dt;
        e.surf = clamp(e.surf + dt * 1.1, 0, 1);
      } else {
        e.surf = clamp(e.surf - dt * 0.8, 0, 1);
      }
      const arc = e.surfOn > 0 ? Math.sin(e.surf * Math.PI) * 8.5 : 0;
      const y = gy - 2.4 + e.surf * 5.4 + arc;
      b.group.position.set(s.x, y, s.z);
      b.group.rotation.y = Math.atan2(s.tx, s.tz);
      b.group.rotation.z = Math.sin(t * 1.7) * 0.03;
      b.body.position.y = Math.sin(t * 1.9) * 0.18 + e.surf * 0.4;
      b.mound.visible = e.surf < 0.6;
      b.wake.visible = e.surf < 0.6;
      if (b.mound.visible) {
        b.mound.position.y = -1.2 + Math.sin(t * 1.7) * 0.10;
        b.mound.scale.set(1.2 + Math.sin(t * 2.1) * 0.04, 0.5, 1.1 + Math.cos(t * 1.9) * 0.04);
      }
      b.claws.forEach((c, i) => {
        c.sh.rotation.x = 0.10 + Math.sin(t * 2.3 + i * 1.7) * (0.12 + e.surf * 0.25);
        c.claw.rotation.y = Math.sin(t * 3.1 + i) * 0.18 * e.surf;
      });
      b.legs.forEach((l) => {
        l.hip.rotation.z = l.s * (0.30 + Math.sin(t * 4.2 + l.i * 0.9) * 0.28);
        l.knee.rotation.z = l.s * (-0.35 + Math.cos(t * 4.2 + l.i * 1.2) * 0.22);
      });
      // sand thrown off the shell as it ploughs
      if (e.surf > 0.2 && this.onDust && Math.random() < dt * 4 * e.surf) {
        this.onDust(s.x, gy + 0.4, s.z, 2);
      }
      const d = this.playerDist(s.x, s.z);
      if (this.reactions.crab && d < 140) e.surfOn = Math.max(e.surfOn || 0, 1.2);
      e.pos.set(s.x, y + 3, s.z);
    };
    return e;
  }

  // ---------------------------------------------------------------- lizard
  buildLizard() {
    const b = buildLizard(this.tier);
    const meta = { ...BEASTS.lizard, hitR: 6 };
    const e = this.add('lizard', b, meta);
    e.u = 0.06;
    e.update = (dt) => {
      const cave = this.cave;
      if (!cave || !cave.path || !cave.inside) {
        b.group.visible = false;
        return;
      }
      const P = cave.path;
      const t = e.localT;
      e.u = 0.10 + (Math.sin(t * 0.035) * 0.5 + 0.5) * 0.55;   // it paces the throat and the first halls
      const s = e.u * cave.length;
      // walk the centreline and read the cross-section at that arc length
      const q = cave.sample ? cave.sample(s) : null;
      let px, pz, py, hw, roof;
      if (q) { px = q.x; pz = q.z; py = q.y; hw = q.w; roof = q.h; }
      else {
        let i = 0;
        while (i < P.length - 1 && P[i + 1].s < s) i++;
        const a = P[i], c = P[Math.min(P.length - 1, i + 1)];
        const k = clamp((s - a.s) / Math.max(0.001, c.s - a.s), 0, 1);
        px = lerp(a.x, c.x, k); pz = lerp(a.z, c.z, k); py = lerp(a.y, c.y, k);
        hw = lerp(a.w, c.w, k); roof = lerp(a.h, c.h, k);
      }
      // the angle round the tunnel: floor → wall → ceiling → wall → floor
      const ang = 0.55 + Math.sin(t * 0.23) * 0.85;
      const lat = Math.sin(ang) * (hw - 0.7);
      const up = (Math.cos(ang) * 0.5 + 0.5) * (roof - 1.2) + 0.45;
      // the tunnel's own frame: lateral is the normal of the tangent in plan
      let i2 = 0;
      while (i2 < P.length - 1 && P[i2 + 1].s < s) i2++;
      const a2 = P[i2], c2 = P[Math.min(P.length - 1, i2 + 1)];
      const tx = c2.x - a2.x, tz = c2.z - a2.z;
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      const x = px + nx * lat, z = pz + nz * lat, y = py + up;
      b.group.position.set(x, y, z);
      // it lies along the tunnel and rolls onto the wall
      b.group.rotation.set(0, Math.atan2(tx, tz) + Math.PI / 2, -Math.sin(ang) * 0.7);
      const crawl = Math.sin(t * 2.2);
      b.body.rotation.y = crawl * 0.05;
      b.segs.forEach((sg, i) => { sg.position.z = Math.sin(t * 2.2 - i * 0.45) * 0.18; });
      b.legs.forEach((l) => {
        l.hip.rotation.x = Math.sin(t * 2.2 + l.i * Math.PI + (l.s > 0 ? 0 : 1.2)) * 0.35;
        l.knee.rotation.x = Math.max(0, Math.sin(t * 2.2 + l.i * Math.PI + 1.4)) * 0.4;
      });
      b.tail.rotation.y = Math.sin(t * 1.6) * 0.16;
      b.light.visible = this.tier !== 'low';
      b.light.intensity = this.tier === 'low' ? 3 : 6;
      b.group.visible = true;
      e.pos.set(x, y, z);
    };
    return e;
  }

  // --------------------------------------------------------------- serpent
  buildSerpent() {
    const b = buildSerpent(this.tier);
    const meta = { ...BEASTS.serpent, hitR: 9 };
    const e = this.add('serpent', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.045;
      const rad = 56 + Math.sin(t * 0.07) * 9;
      const cx = WORLD.lake.x + Math.cos(a) * rad;
      const cz = WORLD.lake.z + Math.sin(a) * rad;
      const ground = this.field.sample(cx, cz);
      // it swims well below the surface, but its back breaks the water now and then
      const rise = Math.max(0, Math.sin(t * 0.21), this.forceSurf ? 1 : 0);
      const surf = smoothstep(0.86, 1.0, rise);         // short windows above the water
      const depth = 2.6 + Math.sin(t * 0.5) * 0.5;
      const headY = WORLD.waterLevel - depth + surf * 4.4;
      const dirx = -Math.sin(a), dirz = Math.cos(a);
      // the head leads, the body trails a swimming sine behind it
      const head = new THREE.Vector3(cx + dirx * 10, headY, cz + dirz * 10);
      b.head.position.copy(head);
      b.head.rotation.y = Math.atan2(dirx, dirz);
      b.head.rotation.x = -0.25 + surf * 0.45;
      const N = b.N;
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1);
        const back = i * 1.22;
        const bx = head.x - dirx * back + Math.cos(t * 1.25 - i * 0.42) * (0.5 + k * 1.7);
        const bz = head.z - dirz * back + Math.sin(t * 1.25 - i * 0.42) * (0.5 + k * 1.7);
        const by = headY - 0.35 - k * 1.1 + Math.sin(t * 1.25 - i * 0.42 + 1.2) * (0.35 + k * 0.4);
        // a body never rises above the water: it slides back under it
        const y = Math.min(by, WORLD.waterLevel + 0.18);
        const seg = b.segs[i];
        seg.position.set(bx, y, bz);
        seg.rotation.y = Math.atan2(dirx, dirz);
      }
      // the wake where the back cuts the surface
      const near = clamp(1 - (WORLD.waterLevel - headY) / 1.2, 0, 1);
      b.light.visible = near > 0.05 && this.tier !== 'low';
      b.light.intensity = near > 0.05 ? (this.tier === 'low' ? 3 : 7) * near : 0;
      e.pos.set(head.x, head.y, head.z);
      if (surf > 0.6 && Math.random() < dt * 0.6 && this.onCall) this.onCall('serpent', head.x, head.y, head.z);
    };
    return e;
  }

  // ------------------------------------------------------------------ utils
  playerDist(x, z) {
    const p = this.playerPos;
    return p ? Math.hypot(p.x - x, p.z - z) : 9999;
  }

  get(id) { return this.list.find((b) => b.id === id); }

  react(id) { this.reactions[id] = 1; }

  // the arrow found a body: spark, a cry, and the beast shakes it off
  hit(id, at) {
    this.react(id);
    if (this.onSpark) this.onSpark(at.x, at.y, at.z, 5, 0.6);
    if (this.onCall) this.onCall(id, at.x, at.y, at.z);
    return true;
  }

  // the sphere an arrow can find each beast at (a coarse target, not a mesh test)
  colliders() {
    return this.list.map((b) => ({
      id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, r: b.radius,
      visible: b.group.visible !== false && b.visible,
    }));
  }

  update(dt, ctx = {}) {
    this.camera = ctx.camera;
    this.playerPos = ctx.playerPos;
    const active = ctx.active !== false;
    this.active = active;
    // anything held by the title, a cutscene, a shop or a paused frame stands still
    if (!active) return;
    this.time += dt;
    for (const b of this.list) {
      const d = this.playerDist(b.pos.x, b.pos.z);
      // distance culling: no update and no draw for a beast in another land
      const near = d < b.meta.cull;
      b.group.visible = near;
      b.visible = near;
      if (!near) continue;
      b.localT += dt;
      try { b.update(dt); } catch (err) { b.update = () => {}; }
    }
    for (const k of Object.keys(this.reactions)) {
      this.reactions[k] = Math.max(0, this.reactions[k] - dt * 0.35);
      if (this.reactions[k] === 0) delete this.reactions[k];
    }
  }

  snapshot() {
    return this.list.map((b) => ({
      id: b.id,
      pos: b.pos.toArray().map((v) => +v.toFixed(1)),
      visible: !!b.visible,
      dist: +this.playerDist(b.pos.x, b.pos.z).toFixed(0),
    }));
  }
}
