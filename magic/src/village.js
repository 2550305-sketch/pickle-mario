// The village under the palace: eight cottages around the market square of the
// King's Road, a well, a cart, a jangdokdae of glazed pots and the people who
// live there. In the present they are burnt shells; the prologue lights them
// one by one while the villagers run, and two of them fall.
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

// a low thatched cottage, its beams showing through worn plaster
function cottage(rng, w = 4.4, d = 3.8, h = 2.5) {
  const g = new THREE.Group();
  const plaster = applyPbr(new THREE.MeshStandardMaterial({ color: PLASTER, roughness: 1 }), 'plaster');
  const timber = applyPbr(new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.92 }), 'wood');
  const thatch = applyPbr(new THREE.MeshStandardMaterial({ color: THATCH, roughness: 1 }), 'thatch');

  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), plaster);
  walls.position.y = h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // corner posts and a sill beam
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, h + 0.12, 0.20), timber);
      post.position.set(sx * (w / 2 - 0.06), (h + 0.12) / 2, sz * (d / 2 - 0.06));
      post.castShadow = true;
      g.add(post);
    }
  }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.16, d + 0.16), timber);
  sill.position.y = h - 0.02;
  g.add(sill);

  // a four-sided thatch roof with a ridge
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, Math.hypot(w, d) * 0.62, 2.1, 4, 1), thatch);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = h + 0.95;
  roof.castShadow = true;
  g.add(roof);
  const eave = new THREE.Mesh(new THREE.CylinderGeometry(Math.hypot(w, d) * 0.62 - 0.05, Math.hypot(w, d) * 0.62, 0.26, 4, 1, true), thatch);
  eave.rotation.y = Math.PI / 4;
  eave.position.y = h + 0.02;
  g.add(eave);

  // door, window, and a faint sconce
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.75, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x2a1f17, roughness: 1 }));
  door.position.set(-w * 0.16, 0.88, d / 2 + 0.03);
  g.add(door);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x241a10, emissive: 0xff9a44, emissiveIntensity: 0.55, roughness: 0.9 }));
  win.position.set(w * 0.24, 1.42, d / 2 + 0.04);
  g.add(win);
  const win2 = win.clone();
  win2.rotation.y = Math.PI / 2;
  win2.position.set(w / 2 + 0.04, 1.38, -d * 0.1);
  g.add(win2);
  // a chimney of stacked stone
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5),
    applyPbr(new THREE.MeshStandardMaterial({ color: 0x5a554c, roughness: 1 }), 'stone', { normal: 1.1 }));
  chimney.position.set(w * 0.32, h + 1.35, -d * 0.22);
  chimney.castShadow = true;
  g.add(chimney);

  // the fire this cottage will take: three additive tongues, off until lit
  const sprites = [];
  const tex = cottage.tex;
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    }));
    sp.scale.setScalar(1.6 + i * 0.5);
    sp.position.set((rng() - 0.5) * w * 0.5, h * 0.5 + i * 0.5, (rng() - 0.5) * d * 0.5);
    g.add(sp);
    sprites.push(sp);
  }
  // charring: darken the walls as the fire takes
  const charred = walls.material.clone();
  charred.color = new THREE.Color(CHAR);
  return { group: g, walls, sprites, plaster: walls.material, charred, height: h };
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

  // fire lights: three for the whole village, moved to the newest burning roofs
  for (let i = 0; i < 3; i++) {
    const l = new THREE.PointLight(0xff7a28, 0, 22, 2);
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

  let litCount = 0;
  let time = 0;
  const tmp = new THREE.Vector3();

  const setLight = () => {
    // the lights follow the most recent three burning houses
    const burning = houses.filter((h) => h.burning);
    for (let i = 0; i < lights.length; i++) {
      const h = burning[burning.length - 1 - i] || burning[i];
      const l = lights[i];
      if (!h) { l.intensity = 0; continue; }
      l.position.set(h.x, h.y + 2.2, h.z);
      l.intensity = 16;
    }
  };

  return {
    group, houses, people, jars, well, cart,
    fleePoint: { x: PLACES.market.x - 4, z: PLACES.market.z + 26 },
    get burning() { return houses.filter((h) => h.burning).length; },
    // one cottage takes: flames grow, the plaster chars, a light arrives
    ignite(i, instant = false) {
      const h = houses[i];
      if (!h || h.burning) return false;
      h.burning = true;
      h.lit = instant ? 1 : 0.02;
      litCount++;
      setLight();
      return true;
    },
    igniteAll() {
      houses.forEach((h, i) => { if (!h.burning) this.ignite(i, true); });
    },
    extinguish() {
      for (const h of houses) {
        h.burning = false;
        h.lit = 0;
        for (const sp of h.sprites) sp.material.opacity = 0;
        h.walls.material = h.plaster;
      }
      for (const l of lights) l.intensity = 0;
      for (const p of people) {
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
      // houses
      for (const h of houses) {
        if (!h.burning) continue;
        h.lit = Math.min(1, h.lit + dt * 0.55);
        const k = h.lit;
        for (let i = 0; i < h.sprites.length; i++) {
          const sp = h.sprites[i];
          sp.material.opacity = Math.min(1, k * 1.1) * (0.55 + 0.35 * Math.sin(t * (6.1 + i) + h.phase));
          sp.scale.setScalar((1.5 + i * 0.6) * (0.75 + 0.25 * k) * (0.9 + 0.12 * Math.sin(t * 4.3 + i)));
          sp.position.y = h.height * 0.55 + i * 0.62 + Math.sin(t * 2.1 + i + h.phase) * 0.12;
        }
        if (k > 0.5) h.walls.material = h.charred;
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
