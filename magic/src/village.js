// The village under the palace: eight cottages around the market square of the
// King's Road, a well, a cart, a jangdokdae of glazed pots and the people who
// live there. It belongs to the prologue's own page (prologue.html); the open
// world never creates it.
//
// Under the night lanterns the village sleeps until the raid lights it. Each
// cottage burns for a few seconds, then it comes down: the thatch roof tilts to
// one side and sinks, the walls fold into the ash, beams and clods of thatch
// fall as debris, and dust and embers climb out of the wreck. By the escape the
// village is a field of burning, smoking wreckage, and it stays that way.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, noise2 } from './noise.js';
import { WORLD } from './world.js';
import { buildHumanoid } from './humanoid.js';
import { PLACES } from './roads.js';
import { applyPbr } from './pbrtex.js';

const PLASTER = 0xa39882;
const TIMBER = 0x3e2f22;
const THATCH = 0x6a5636;
const CHAR = 0x201a15;

function flameTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 38, 2, 32, 38, 32);
  grd.addColorStop(0, 'rgba(255,252,236,1)');
  grd.addColorStop(0.30, 'rgba(255,196,96,0.95)');
  grd.addColorStop(0.64, 'rgba(255,92,22,0.5)');
  grd.addColorStop(1, 'rgba(110,16,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// a low thatched cottage, its beams showing through worn plaster. The thatch
// roof sits in its own group hinged at the head of the walls, so the collapse
// can tilt it off and drop it onto the fold of the walls below.
function cottage(rng, w = 4.4, d = 3.8, h = 2.5) {
  const g = new THREE.Group();
  const plaster = applyPbr(new THREE.MeshStandardMaterial({ color: PLASTER, roughness: 1 }), 'plaster');
  const timber = applyPbr(new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.92 }), 'wood');
  const thatch = applyPbr(new THREE.MeshStandardMaterial({ color: THATCH, roughness: 1 }), 'thatch');

  // ---- the lower house: walls, corner posts, sill, door and windows. One
  // group scaled down toward the ground when the house comes down.
  const base = new THREE.Group();
  g.add(base);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plaster);
  walls.position.y = h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  base.add(walls);

  // corner posts and a sill beam
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, h + 0.12, 0.20), timber);
      post.position.set(sx * (w / 2 - 0.06), (h + 0.12) / 2, sz * (d / 2 - 0.06));
      post.castShadow = true;
      base.add(post);
    }
  }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, d + 0.16), timber);
  sill.position.y = h - 0.02;
  base.add(sill);

  // door, window, and a faint sconce
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.75, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x2a1f17, roughness: 1 }));
  door.position.set(-w * 0.16, 0.88, d / 2 + 0.03);
  base.add(door);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x241a10, emissive: 0xff9a44, emissiveIntensity: 0.9, roughness: 0.9 }));
  win.position.set(w * 0.24, 1.42, d / 2 + 0.04);
  base.add(win);
  const win2 = win.clone();
  win2.rotation.y = Math.PI / 2;
  win2.position.set(w / 2 + 0.04, 1.38, -d * 0.1);
  base.add(win2);

  // the lantern by the door: a warm halo that lives only at night
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cottage.tex, color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, opacity: 0,
  }));
  lamp.scale.setScalar(1.5);
  lamp.position.set(w * 0.24, 1.5, d / 2 + 0.25);
  base.add(lamp);

  // ---- the upper house: roof, eave and chimney on a group hinged at y = h
  const roofGrp = new THREE.Group();
  roofGrp.position.y = h;
  g.add(roofGrp);

  // a four-sided thatch roof with a ridge
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, Math.hypot(w, d) * 0.62, 2.1, 4, 1), thatch);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.95;
  roof.castShadow = true;
  roofGrp.add(roof);
  const eave = new THREE.Mesh(new THREE.CylinderGeometry(Math.hypot(w, d) * 0.62 - 0.05, Math.hypot(w, d) * 0.62, 0.26, 4, 1, true), thatch);
  eave.rotation.y = Math.PI / 4;
  eave.position.y = 0.02;
  roofGrp.add(eave);
  // a chimney of stacked stone
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5),
    applyPbr(new THREE.MeshStandardMaterial({ color: 0x5a554c, roughness: 1 }), 'stone', { normal: 1.1 }));
  chimney.position.set(w * 0.32, 1.35, -d * 0.22);
  chimney.castShadow = true;
  roofGrp.add(chimney);

  // the fire this cottage will take: three additive tongues, off until lit.
  // They ride the roof group, so when the roof comes down the flames go with it.
  const sprites = [];
  const tex = cottage.tex;
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
      color: 0xffffff,
    }));
    sp.scale.setScalar(1.6 + i * 0.5);
    sp.position.set((rng() - 0.5) * w * 0.5, -h * 0.45 + i * 0.55, (rng() - 0.5) * d * 0.5);
    roofGrp.add(sp);
    sprites.push(sp);
  }

  // the heap the house leaves: a low mound of charred stone and thatch
  const rubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 1, flatShading: true }));
  rubble.scale.set(w * 0.46, 0.55, d * 0.46);
  rubble.position.y = 0.14;
  rubble.visible = false;
  rubble.receiveShadow = true;
  g.add(rubble);

  // charring: darken the walls as the fire takes
  const charred = walls.material.clone();
  charred.color = new THREE.Color(CHAR);
  return { group: g, base, walls, roofGrp, sprites, plaster: walls.material, charred, height: h, rubble, lamp, w, d };
}

// glazed pots on a stone terrace: the Korean jar stand of the village
function jangdokdae(rng) {
  const g = new THREE.Group();
  const stone = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6d675c, roughness: 1 }), 'stone', { normal: 1.1 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 2.2), stone);
  base.position.y = 0.17;
  base.receiveShadow = true;
  g.add(base);
  const glaze = [0x4a2b1e, 0x3a2a20, 0x5a3324];
  for (let i = 0; i < 5; i++) {
    const r = 0.34 + rng() * 0.18;
    const body = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshStandardMaterial({
      color: glaze[i % glaze.length], roughness: 0.42, metalness: 0.06,
    }));
    body.scale.set(1, 1.05, 1);
    body.position.set(-1.3 + (i % 3) * 1.3, 0.35 + r * 0.95, -0.55 + Math.floor(i / 3) * 1.1);
    body.castShadow = true;
    g.add(body);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, r * 0.09, 5, 12), body.material);
    lip.rotation.x = Math.PI / 2;
    lip.position.copy(body.position).setY(body.position.y + r * 0.92);
    g.add(lip);
  }
  return g;
}

export function createVillage(scene, field, roads, tier = {}) {
  const group = new THREE.Group();
  group.name = 'village';
  scene.add(group);
  const rng = mulberry32(9317);
  const houses = [];
  const flames = [];
  const smoke = [];
  const lights = [];
  const tex = flameTexture();
  cottage.tex = tex;
  const detail = Math.max(0.3, tier.charDetail || 0.75);

  // sites: around the market square, kept off the roadbed and off the water
  const cx = PLACES.market.x, cz = PLACES.market.z;
  const sites = [];
  for (let i = 0; i < 26 && sites.length < 8; i++) {
    const a = rng() * Math.PI * 2;
    const r = 9 + rng() * 17;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (field.sample(x, z) < WORLD.waterLevel + 1.8) continue;
    if (field.slope(x, z) > 0.30) continue;
    if (roads && roads.walkAt(x, z) > 0.02) continue;
    if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 7.5)) continue;
    sites.push({ x, z, yaw: Math.atan2(cx - x, cz - z) + (rng() - 0.5) * 0.5 });
  }
  for (let i = 0; i < sites.length; i++) {
    const s = sites[i];
    const w = 4.0 + rng() * 1.4, d = 3.4 + rng() * 1.2;
    const c = cottage(rng, w, d, 2.3 + rng() * 0.5);
    // the roof material is shared per cottage, but each needs its own flames' opacity
    c.group.position.set(s.x, field.sample(s.x, s.z), s.z);
    c.group.rotation.y = s.yaw;
    group.add(c.group);
    houses.push({
      ...c, x: s.x, z: s.z, y: field.sample(s.x, s.z), lit: 0, burning: false,
      phase: rng() * 6.28, w, d,
      // collapse: it takes a little while to burn through, then the roof comes down
      burn: 0, collapseDelay: 2.5 + (i % 4) * 0.72 + rng() * 0.45,
      collapseDur: 2.0 + rng() * 0.5,
      collapse: 0, collapsing: false, collapsed: false,
      tiltSign: rng() < 0.5 ? 1 : -1, dustT: 0,
    });
  }

  // a well in the middle of the square, a cart, a fence and the jar stand
  const wellY = field.sample(cx + 5, cz - 5);
  const stoneMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6b665c, roughness: 1 }), 'stone', { normal: 1.1 });
  const well = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.95, 14, 1, true), stoneMat);
  ring.position.y = 0.48;
  ring.castShadow = true;
  well.add(ring);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.1, 16),
    new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.25, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.55;
  well.add(water);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14),
      applyPbr(new THREE.MeshStandardMaterial({ color: 0x3d2c20, roughness: 0.9 }), 'wood'));
    post.position.set(sx * 1.1, 1.05, 0);
    well.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.15, 0.15),
    applyPbr(new THREE.MeshStandardMaterial({ color: 0x3d2c20, roughness: 0.9 }), 'wood'));
  beam.position.y = 2.0;
  well.add(beam);
  well.position.set(cx + 5, wellY, cz - 5);
  group.add(well);

  const cart = new THREE.Group();
  const woodMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0x4a3627, roughness: 0.92 }), 'wood');
  const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.3), woodMat);
  bed.position.y = 0.6;
  cart.add(bed);
  for (const sx of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 5, 14), woodMat);
    wheel.position.set(sx * 0.9, 0.46, 0.7);
    cart.add(wheel);
  }
  cart.position.set(cx - 8, field.sample(cx - 8, cz + 6), cz + 6);
  cart.rotation.y = 0.7;
  group.add(cart);

  const jars = jangdokdae(rng);
  const jx = cx - 11, jz = cz - 6;
  jars.position.set(jx, field.sample(jx, jz), jz);
  jars.rotation.y = 0.3;
  group.add(jars);

  // lantern posts at the well and the cart: the warm halos of the village at night
  const staticLamps = [];
  const addLantern = (x, y, z) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 6), woodMat);
    pole.position.set(x, y + 1.15, z);
    group.add(pole);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffb464, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    }));
    sp.scale.setScalar(2.0);
    sp.position.set(x, y + 2.45, z);
    group.add(sp);
    staticLamps.push(sp);
  };
  addLantern(cx + 5, wellY, cz - 5);
  // two more lamp posts on the square edge
  const l1x = cx + 2, l1z = cz + 12, l2x = cx - 6, l2z = cz - 10;
  addLantern(l1x, field.sample(l1x, l1z), l1z);
  addLantern(l2x, field.sample(l2x, l2z), l2z);

  // fire lights: three for the whole village, moved to the newest burning roofs
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xff7a28, 0, 24, 2);
    scene.add(l);
    lights.push(l);
  }

  // ---------------------------------------------------------------- people
  const people = [];
  const fleeTo = [];
  const makeVillager = (opts) => {
    const rig = buildHumanoid({
      cloth: opts.cloth, clothDark: opts.clothDark, gold: 0x8a7038, skin: opts.skin,
      hair: opts.hair, height: 1.5 + rng() * 0.25, hood: false, robe: false, cloak: false,
      leather: 0x4a3626, steel: 0x8d9298, detail: detail * 0.7, build: 0.95 + rng() * 0.1,
    });
    return rig;
  };
  const VCOL = [
    { cloth: 0x5a4a3a, clothDark: 0x342a22, skin: 0xcaa385, hair: 0x6b5b4b },
    { cloth: 0x4a4a52, clothDark: 0x2c2c33, skin: 0xd2ab8c, hair: 0x382b22 },
    { cloth: 0x6a4a3a, clothDark: 0x3a2822, skin: 0xc09a7c, hair: 0x51443a },
    { cloth: 0x54604a, clothDark: 0x2f362a, skin: 0xb9906f, hair: 0x241c18 },
    { cloth: 0x5c4c58, clothDark: 0x322830, skin: 0xd6b092, hair: 0x7d6a58 },
  ];
  for (let i = 0; i < 5; i++) {
    const h = houses[i % Math.max(1, houses.length)];
    const a = rng() * Math.PI * 2;
    const r = 2.5 + rng() * 3.5;
    const x = (h ? h.x : cx) + Math.cos(a) * r;
    const z = (h ? h.z : cz) + Math.sin(a) * r;
    const rig = makeVillager(VCOL[i % VCOL.length]);
    rig.root.position.set(x, field.sample(x, z), z);
    rig.root.rotation.y = rng() * 6.28;
    group.add(rig.root);
    people.push({
      rig, x, z, home: { x, z }, yaw: rig.root.rotation.y, speed: 0,
      state: 'idle', t: rng() * 4, fallen: 0, tx: x, tz: z, index: i,
      fallFire: null,
    });
  }
  // two of them will fall where they stand
  const fallerIdx = [1, 3];

  // ---------------------------------------------------------------- collapse
  // beams and clods of thatch that fall when a roof gives way
  const debrisGeo = new THREE.BoxGeometry(0.32, 0.14, 0.24);
  const debrisMatThatch = new THREE.MeshStandardMaterial({ color: 0x4e3d24, roughness: 1 });
  const debrisMatTimber = new THREE.MeshStandardMaterial({ color: 0x2a1d13, roughness: 0.95 });
  const debrisMatEmber = new THREE.MeshStandardMaterial({ color: 0x3a2418, emissive: 0xff5a18, emissiveIntensity: 0.8 });
  let debris = [];

  const spawnDebris = (h, n, hot = true) => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(debrisGeo, i % 3 === 0 ? debrisMatEmber : (i % 2 ? debrisMatThatch : debrisMatTimber));
      const lx = (Math.random() - 0.5) * h.w * 0.9, lz = (Math.random() - 0.5) * h.d * 0.9;
      const top = h.height + 0.6 + Math.random() * 1.2 - h.collapse * 1.4;
      m.position.set(h.x + lx, h.y + top, h.z + lz);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.castShadow = false;
      m.scale.setScalar(0.7 + Math.random() * 0.8);
      group.add(m);
      debris.push({
        mesh: m, life: 1.4 + Math.random() * 1.1,
        vx: (lx / Math.max(0.5, h.w)) * (1.2 + Math.random() * 1.8) + h.tiltSign * 0.8,
        vy: 0.6 + Math.random() * 1.8,
        vz: (lz / Math.max(0.5, h.d)) * (1.2 + Math.random() * 1.8),
        ax: (Math.random() - 0.5) * 6, az: (Math.random() - 0.5) * 6,
        floor: h.y + 0.09, hot,
      });
    }
  };

  const updateDebris = (dt) => {
    if (!debris.length) return;
    const keep = [];
    for (const d of debris) {
      d.life -= dt;
      if (d.life <= 0) { group.remove(d.mesh); continue; }
      if (!d.settled) {
        d.vy -= 13 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.ax * dt;
        d.mesh.rotation.z += d.az * dt;
        if (d.mesh.position.y <= d.floor) {
          d.mesh.position.y = d.floor;
          d.settled = true;
          d.vx = d.vz = 0;
          // a settle: it lies in the ash and cools for the rest of its life
          if (d.hot) { d.mesh.material = debrisMatTimber; d.hot = false; }
        }
      }
      keep.push(d);
    }
    debris = keep;
  };

  // the collapse itself: k 0 → 1. The roof tilts to its side and drops onto the
  // folds of the walls, the walls sink toward the ground, the rubble heap rises
  const applyCollapse = (h, k) => {
    const e = k * k;                       // it gathers speed as it comes down
    const s = h.tiltSign;
    h.roofGrp.rotation.z = s * 0.74 * e;
    h.roofGrp.rotation.x = -0.17 * e;
    h.roofGrp.position.set(s * 1.0 * e, h.height - 1.85 * e, 0.55 * e);
    h.base.scale.y = Math.max(0.16, 1 - 0.80 * e);
    if (h.rubble) {
      h.rubble.visible = e > 0.03;
      h.rubble.scale.set(h.w * 0.46 * (0.35 + 0.65 * e), 0.45 + 0.95 * e, h.d * 0.46 * (0.35 + 0.65 * e));
      h.rubble.position.y = 0.10 + 0.32 * e;
      h.rubble.rotation.y = h.phase + e * 0.5;
    }
  };

  const startCollapse = (h, game, t) => {
    h.collapsing = true;
    h.dustT = 0;
    spawnDebris(h, 8, true);
    if (game) {
      game.dust(h.x, h.y + 1.6, h.z, 5);
      game.spark(h.x, h.y + 2.2, h.z, 4, 1.25);
    }
    h.crackleAt = t;
  };

  let time = 0;
  const tmp = new THREE.Vector3();

  return {
    group, houses, people, jars, well, cart,
    fleePoint: { x: PLACES.market.x - 4, z: PLACES.market.z + 26 },
    get burning() { return houses.filter((h) => h.burning).length; },
    get collapsedCount() { return houses.filter((h) => h.collapsed).length; },
    get collapsingCount() { return houses.filter((h) => h.collapsing && !h.collapsed).length; },
    get debrisCount() { return debris.length; },
    // one cottage takes: flames grow, the plaster chars, a light arrives
    ignite(i, instant = false) {
      const h = houses[i];
      if (!h || h.burning) return false;
      h.burning = true;
      h.lit = instant ? 1 : 0.02;
      h.burn = 0;
      return true;
    },
    igniteAll() {
      houses.forEach((h, i) => { if (!h.burning) this.ignite(i, true); });
    },
    // every standing house is brought down at once: what a skipped raid or the
    // escape cutscene leaves — burning wreckage, no standing roof
    collapseAll() {
      for (const h of houses) {
        if (!h.burning) continue;
        if (!h.collapsed) {
          spawnDebris(h, 5, true);
          h.collapse = 1; h.collapsed = true; h.collapsing = false;
          applyCollapse(h, 1);
        }
      }
    },
    extinguish() {
      for (const h of houses) {
        h.burning = false;
        h.lit = 0;
        h.burn = 0;
        h.collapse = 0; h.collapsing = false; h.collapsed = false;
        for (const sp of h.sprites) sp.material.opacity = 0;
        h.walls.material = h.plaster;
        h.roofGrp.rotation.set(0, 0, 0);
        h.roofGrp.position.set(0, h.height, 0);
        h.base.scale.y = 1;
        if (h.rubble) h.rubble.visible = false;
        if (h.lamp) h.lamp.material.opacity = 0;
      }
      for (const d of debris) group.remove(d.mesh);
      debris = [];
      for (const l of lights) l.intensity = 0;
      for (const p of people) {
        p.state = 'idle'; p.fallen = 0; p.speed = 0;
        p.x = p.home.x; p.z = p.home.z; p.tx = p.x; p.tz = p.z;
        p.rig.root.rotation.x = 0;
        p.rig.root.position.set(p.x, field.sample(p.x, p.z), p.z);
        if (p.fallFire) { p.fallFire.material.opacity = 0; }
      }
    },
    // everybody runs for the south road
    alarm() {
      for (const p of people) {
        if (p.state === 'fallen') continue;
        const a = rng() * Math.PI * 2;
        p.state = 'flee';
        p.tx = PLACES.market.x + Math.cos(a) * 6;
        p.tz = PLACES.market.z + 24 + rng() * 16;
        p.speed = 2.4 + rng() * 1.4;
      }
    },
    // a dark bolt finds one of them: they drop and burn
    fell(index, focus) {
      const p = people[index];
      if (!p || p.state === 'fallen') return null;
      p.state = 'fallen';
      p.fallen = 0.001;
      p.speed = 0;
      if (focus) { p.tx = focus.x; p.tz = focus.z; p.x = focus.x; p.z = focus.z; p.rig.root.position.set(p.x, field.sample(p.x, p.z), p.z); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
      }));
      sp.scale.setScalar(1.5);
      sp.position.set(p.x, field.sample(p.x, p.z) + 0.5, p.z);
      group.add(sp);
      p.fallFire = sp;
      return { x: p.x, z: p.z };
    },
    get fallers() { return fallerIdx; },
    // a still villager for a camera to frame
    faceAt(i, target) {
      const p = people[i];
      if (!p) return;
      tmp.copy(target);
      const want = Math.atan2(tmp.x - p.x, tmp.z - p.z);
      p.yaw = want;
      p.rig.root.rotation.y = want;
    },
    update(dt, opts = {}) {
      time += dt;
      const t = opts.time ?? time;
      const night = opts.night ?? 0;
      const game = opts.game || null;
      // lantern halos: the village lights its own dark
      for (const sp of staticLamps) {
        sp.material.opacity = night * (0.62 + 0.16 * Math.sin(t * 3.1 + sp.position.x));
      }
      // houses
      for (const h of houses) {
        if (h.lamp) {
          const want = h.burning ? 0 : night * (0.6 + 0.14 * Math.sin(t * 2.3 + h.phase));
          h.lamp.material.opacity += (want - h.lamp.material.opacity) * Math.min(1, dt * 3);
        }
        if (!h.burning) continue;
        h.lit = Math.min(1, h.lit + dt * 0.55);
        const k = h.lit;
        for (let i = 0; i < h.sprites.length; i++) {
          const sp = h.sprites[i];
          sp.material.opacity = Math.min(1, k * 1.1) * (0.55 + 0.35 * Math.sin(t * (6.1 + i) + h.phase)) * (0.9 + 0.25 * night);
          sp.scale.setScalar((1.5 + i * 0.6) * (0.75 + 0.25 * k) * (0.9 + 0.12 * Math.sin(t * 4.3 + i)) * (1 + 0.30 * night));
          sp.position.y = -h.height * 0.45 + i * 0.62 + Math.sin(t * 2.1 + i + h.phase) * 0.12;
        }
        if (k > 0.5) h.walls.material = h.charred;
        // the burn eats through, then the house comes down
        if (!h.collapsed) {
          h.burn += dt;
          if (h.burn >= h.collapseDelay) {
            if (!h.collapsing) startCollapse(h, game, t);
            h.collapse = Math.min(1, h.collapse + dt / h.collapseDur);
            applyCollapse(h, h.collapse);
            h.dustT -= dt;
            if (h.dustT <= 0) {
              h.dustT = 0.16;
              if (game) {
                game.dust(h.x + (Math.random() - 0.5) * 2.4, h.y + 0.7 + h.collapse * 1.6, h.z + (Math.random() - 0.5) * 2.4, 2);
                if (Math.random() < 0.6) game.spark(h.x + (Math.random() - 0.5) * 1.6, h.y + 1.5 - h.collapse * 0.8, h.z + (Math.random() - 0.5) * 1.6, 1, 1.0);
              }
            }
            if (h.collapse >= 1) {
              h.collapsed = true;
              h.collapsing = false;
              if (game) {
                game.dust(h.x, h.y + 0.7, h.z, 9);
                game.spark(h.x, h.y + 1.0, h.z, 6, 1.3);
              }
            }
          }
        }
      }
      updateDebris(dt);
      // fire lights follow the newest burning houses; in the dark they carry
      const burning = houses.filter((h) => h.burning);
      for (let i = 0; i < lights.length; i++) {
        const h = burning[burning.length - 1 - i] || burning[i];
        const l = lights[i];
        if (!h) { l.intensity = 0; continue; }
        l.position.set(h.x, h.y + 2.2 - (h.collapse || 0) * 1.15, h.z);
        l.intensity = (16 + night * 28) * (0.84 + 0.16 * Math.sin(t * 8.7 + i * 2.1));
      }
      // people
      for (const p of people) {
        if (p.state === 'fallen') {
          p.fallen = Math.min(1, p.fallen + dt * 1.5);
          const f = p.fallen;
          p.rig.root.rotation.x = -Math.PI * 0.5 * f;
          p.rig.root.position.y = field.sample(p.x, p.z) - 0.06 * f;
          if (p.fallFire) p.fallFire.material.opacity = Math.min(0.9, f * 1.1) * (0.7 + 0.25 * Math.sin(t * 5.5));
          continue;
        }
        if (p.state === 'flee') {
          const dx = p.tx - p.x, dz = p.tz - p.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.2) {
            const sp = p.speed;
            p.x += (dx / d) * sp * dt;
            p.z += (dz / d) * sp * dt;
            const want = Math.atan2(dx, dz);
            let a = want - p.yaw;
            while (a > Math.PI) a -= Math.PI * 2;
            while (a < -Math.PI) a += Math.PI * 2;
            p.yaw += a * Math.min(1, 8 * dt);
            p.rig.root.position.set(p.x, field.sample(p.x, p.z), p.z);
            p.rig.root.rotation.y = p.yaw;
            // a running gait, cheap and readable
            const ph = t * 9 + p.index;
            const swing = Math.sin(ph) * 0.72;
            p.rig.legL.hip.rotation.x = swing;
            p.rig.legR.hip.rotation.x = -swing;
            p.rig.legL.knee.rotation.x = Math.max(0, -swing) * 1.1;
            p.rig.legR.knee.rotation.x = Math.max(0, swing) * 1.1;
            p.rig.armL.shoulder.rotation.x = -swing * 0.8;
            p.rig.armR.shoulder.rotation.x = swing * 0.8;
            p.rig.spine.rotation.x = 0.22;
            p.rig.root.position.y += Math.abs(Math.sin(ph)) * 0.045;
          } else {
            p.state = 'idle';
            p.rig.spine.rotation.x = 0.04;
          }
          continue;
        }
        // idle: a breath, a slow look, the weight shifting
        p.t += dt;
        const br = Math.sin(p.t * 1.05 + p.index) * 0.012;
        p.rig.spine.rotation.x = 0.035 + br;
        p.rig.head.rotation.y = Math.sin(p.t * 0.31 + p.index * 2.1) * 0.22;
        p.rig.legL.hip.rotation.x = Math.sin(p.t * 0.42 + p.index) * 0.03;
        p.rig.legR.hip.rotation.x = -Math.sin(p.t * 0.42 + p.index) * 0.03;
        p.rig.armL.shoulder.rotation.x = -0.06 + Math.sin(p.t * 0.9 + p.index) * 0.03;
        p.rig.armR.shoulder.rotation.x = -0.06 - Math.sin(p.t * 0.9 + p.index) * 0.03;
      }
    },
  };
}
