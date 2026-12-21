// Guests of the homestead (M3 · 영지 방문).
//
// Once the keeper has raised the first roof on the Arden plain, travellers come
// up to see it for themselves: Asel from the campfire, a wandering merchant, a
// journeyman smith, the willow-side grandmother and the charcoal burner. Each
// walks in from the side of the land they come from (buildHumanoid rig, the
// same walkers the towns use), strolls from building to building, stops to
// admire one or rest by the hut, and leaves again along the same way.
//
// Standing near a guest shows the E · Talk prompt (the phone's talk button);
// the gothic dialog speaks in words that follow what has actually been raised
// (the first roof, the rune circle, the watchtower's light, the forge's fire,
// or all five standing together). On the first talk of a visit they leave a
// small gift — once a day per guest — and the visit is written into
// localStorage 'aetheria.estate' (estate.visitors[id] + estate.visits).
//
// Nothing here moves while the title, a cutscene, a menu or a dialog holds the
// world: main.js hands `active` in and the guests simply breathe and wait.
import * as THREE from '../vendor/three.module.min.js';
import { buildHumanoid } from './humanoid.js';
import { t } from './i18n.js';
import { sfx } from './sfx.js';
import { ESTATE, BUILD_ORDER, VISITOR_IDS, visitorRecord } from './buildings.js';
import { heroFromStore } from './dialogue.js';

// Who comes to the estate, where they set out from, how they look, what they
// bring. `stay` is how long they linger at most before walking home again.
export const VISITOR_DEFS = {
  asel: {
    id: 'asel', nameKey: 'visitor.asel.name', titleKey: 'visitor.asel.title', face: 'asel',
    home: { x: 26, z: 66 }, speed: 1.2, stay: 125,
    colors: { cloth: 0x4a4438, clothDark: 0x2f2c26, skin: 0xc59f80, hair: 0x6b6560, height: 1.76, hood: true, robe: true, build: 1.02 },
    gift: { coins: [10, 16], mat: 'mana', matN: [1, 2] },
  },
  merchant: {
    id: 'merchant', nameKey: 'visitor.merchant.name', titleKey: 'visitor.merchant.title', face: 'merchant',
    home: { x: -58, z: 200 }, speed: 1.05, stay: 100,
    colors: { cloth: 0x3e4f63, clothDark: 0x263242, skin: 0xc8a27e, hair: 0x2b2119, height: 1.7, hood: false, robe: false, build: 1.0 },
    hat: 'straw', pack: true,
    gift: { coins: [12, 20], mat: 'iron', matN: [1, 2] },
  },
  smith: {
    id: 'smith', nameKey: 'visitor.smith.name', titleKey: 'visitor.smith.title', face: 'smith',
    home: { x: 260, z: 150 }, speed: 1.08, stay: 105,
    colors: { cloth: 0x3a3b36, clothDark: 0x232521, skin: 0xb0825f, hair: 0x241c16, height: 1.75, hood: false, robe: false, build: 1.08 },
    hat: 'straw', apron: true, hammer: true,
    gift: { coins: [6, 10], mat: 'iron', matN: [2, 3] },
  },
  grandma: {
    id: 'grandma', nameKey: 'visitor.grandma.name', titleKey: 'visitor.grandma.title', face: 'willowGrandma',
    home: { x: -58, z: 200 }, speed: 0.86, stay: 120,
    colors: { cloth: 0xb9ae98, clothDark: 0x6f6658, skin: 0xc29a7c, hair: 0xd6d0c2, height: 1.56, hood: false, robe: true, build: 0.98 },
    scarf: true, cane: true,
    gift: { coins: [5, 9], mat: 'sun', matN: [1, 2] },
  },
  burner: {
    id: 'burner', nameKey: 'visitor.burner.name', titleKey: 'visitor.burner.title', face: 'charcoalBurner',
    home: { x: -290, z: -160 }, speed: 1.0, stay: 100,
    colors: { cloth: 0x3c3a35, clothDark: 0x232220, skin: 0xa07a5a, hair: 0x241c18, height: 1.74, hood: false, robe: false, build: 1.05 },
    hat: 'straw', jige: true,
    gift: { coins: [5, 9], mat: 'wood', matN: [2, 3] },
  },
};

// the local calendar day as a key: a guest's gift is given once a day
export function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function randInt([a, b]) {
  return a + Math.floor(Math.random() * (b - a + 1));
}

function angleLerp(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export class Visitors {
  constructor(scene, field, buildings, game) {
    this.scene = scene;
    this.field = field;
    this.buildings = buildings;
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = 'estate-visitors';
    scene.add(this.root);
    this.active = [];        // the guests now on the estate
    this.poolIdx = 0;        // round-robin through VISITOR_IDS
    this.timer = 3.0;        // seconds until the next guest sets out
    this.cooldown = 9.0;     // seconds between one walking home and the next setting out
    this.talk = null;        // the guest in conversation right now
    this.time = 0;
    this.detail = buildings && (buildings.tierName === 'low' || buildings.tierName === 'ultra') ? 0.35
      : buildings && buildings.tierName === 'medium' ? 0.5 : 0.68;
  }

  // ---------------------------------------------------------------- helpers
  builtList() {
    return this.buildings ? this.buildings.recs.filter((r) => r.built) : [];
  }

  maxActive() {
    const tier = this.buildings && this.buildings.tierName;
    return (tier === 'low' || tier === 'ultra') ? 1 : 2;
  }

  record(id) {
    return visitorRecord(this.buildings.save, id);
  }

  persist() {
    if (this.buildings) this.buildings.saveState();
  }

  // ---------------------------------------------------------------- rig
  makeRig(def) {
    const c = def.colors;
    const rig = buildHumanoid({
      cloth: c.cloth, clothDark: c.clothDark, gold: 0x8a7038,
      skin: c.skin, hair: c.hair, height: c.height,
      hood: !!c.hood, robe: !!c.robe, cloak: false,
      leather: 0x4a3626, steel: 0x8d9298, detail: this.detail, build: c.build || 1.0,
    });
    const s = c.height / 1.78;
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xc4a86a, roughness: 1, side: THREE.DoubleSide });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 0.92 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5b4530, roughness: 0.95 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.5, metalness: 0.7 });
    if (def.hat === 'straw') {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 12, 1, true), strawMat);
      hat.position.y = 1.62 * s + 0.02;
      hat.castShadow = true;
      rig.head.add(hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 12, 1, true), strawMat);
      brim.position.y = 1.55 * s;
      rig.head.add(brim);
    }
    if (def.scarf) {
      const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 1 }));
      scarf.position.set(0, 0.06, -0.02);
      scarf.scale.set(1.02, 0.88, 1.05);
      rig.head.add(scarf);
    }
    if (def.apron) {
      const ap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.7, 0.06), leatherMat);
      ap.position.set(0, 0.98, 0.17);
      rig.spine.add(ap);
    }
    if (def.pack) {
      // a peddler's bundle strapped across the back
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.26), leatherMat);
      pack.position.set(0, 1.12, -0.24);
      pack.rotation.x = 0.08;
      pack.castShadow = true;
      rig.spine.add(pack);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 8), new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 0.95 }));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 1.42, -0.26);
      roll.castShadow = true;
      rig.spine.add(roll);
    }
    if (def.jige) {
      // the A-frame carrier the charcoal burners wear
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 6), woodMat);
      a.position.set(-0.16, 1.05, -0.26); a.rotation.x = 0.22; a.rotation.z = 0.1;
      const b = a.clone(); b.position.x = 0.16; b.rotation.z = -0.1;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.44), woodMat);
      shelf.position.set(0, 0.58, -0.42);
      a.castShadow = true; b.castShadow = true; shelf.castShadow = true;
      rig.spine.add(a, b, shelf);
    }
    if (def.hammer) {
      const h = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.56, 6), woodMat);
      shaft.position.y = -0.28;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.12), steelMat);
      head.position.y = -0.56;
      shaft.castShadow = true; head.castShadow = true;
      h.add(shaft, head);
      h.rotation.z = 0.5;
      rig.armR.wrist.add(h);
    }
    if (def.cane) {
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.42, 6), woodMat);
      cane.position.set(0.19, 0.72, 0.08);
      cane.castShadow = true;
      rig.root.add(cane);
    }
    // ember eyes stay ordinary brown for the guests
    try { rig.setEyeGlow(0); } catch (e) { /* ignore */ }
    return rig;
  }

  // ---------------------------------------------------------------- arrivals
  nextVisitorId() {
    for (let k = 0; k < VISITOR_IDS.length; k++) {
      const id = VISITOR_IDS[(this.poolIdx + k) % VISITOR_IDS.length];
      if (!this.active.some((v) => v.id === id)) {
        this.poolIdx = (this.poolIdx + k + 1) % VISITOR_IDS.length;
        return id;
      }
    }
    return null;
  }

  // a point on the estate where a guest can stand without being inside a wall
  freePoint(baseAng, radius) {
    const built = this.builtList();
    const bad = (x, z) => {
      if (Math.hypot(x - ESTATE.x, z - ESTATE.z) > ESTATE.r - 1.5) return true;
      if (Math.hypot(x - ESTATE.x, z - ESTATE.z) < 3.2) return true;
      for (const r of built) if (Math.hypot(x - r.x, z - r.z) < r.r + 1.3) return true;
      return false;
    };
    for (let k = 0; k < 16; k++) {
      const a = baseAng + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.16;
      for (let rr = radius; rr >= radius - 8; rr -= 2) {
        const x = ESTATE.x + Math.cos(a) * rr, z = ESTATE.z + Math.sin(a) * rr;
        if (!bad(x, z)) return { x, z };
      }
    }
    const x = ESTATE.x + Math.cos(baseAng) * 8, z = ESTATE.z + Math.sin(baseAng) * 8;
    return { x, z };
  }

  // the round of the estate: each building once, standing just outside it on the
  // side that faces the anchor stone, then the way back out toward home
  buildTour(def, start) {
    const built = this.builtList();
    const stops = [];
    for (const rec of built) {
      const dx = ESTATE.x - rec.x, dz = ESTATE.z - rec.z;
      const L = Math.hypot(dx, dz);
      let px, pz;
      if (L < 0.5) {
        // the building stands almost on the anchor: approach from the road side
        px = rec.x + (start.x - rec.x) / (Math.hypot(start.x - rec.x, start.z - rec.z) || 1) * (rec.r + 2.4);
        pz = rec.z + (start.z - rec.z) / (Math.hypot(start.x - rec.x, start.z - rec.z) || 1) * (rec.r + 2.4);
      } else {
        px = rec.x + (dx / L) * (rec.r + 2.4);
        pz = rec.z + (dz / L) * (rec.r + 2.4);
      }
      stops.push({
        x: px, z: pz, lookX: rec.x, lookZ: rec.z, type: rec.type,
        kind: rec.type === 'hut' ? 'rest' : rec.type === 'rune' ? 'admire' : 'admire',
        pause: rec.type === 'hut' ? 6.5 : rec.type === 'rune' ? 4.6 : rec.type === 'tower' ? 4.2 : 3.8,
        id: rec.id,
      });
    }
    // nearest-neighbour order from where the guest comes in
    const out = [];
    const left = stops.slice();
    let cur = start;
    while (left.length) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < left.length; i++) {
        const d = Math.hypot(left[i].x - cur.x, left[i].z - cur.z);
        if (d < bd) { bd = d; bi = i; }
      }
      const s = left.splice(bi, 1)[0];
      out.push(s);
      cur = s;
    }
    return out;
  }

  spawn(id) {
    const def = VISITOR_DEFS[id];
    if (!def) return null;
    const built = this.builtList();
    if (!built.length) return null;
    const hx = def.home.x - ESTATE.x, hz = def.home.z - ESTATE.z;
    const homeAng = Math.atan2(hz, hx);
    const start = this.freePoint(homeAng, ESTATE.r - 14);
    const leave = this.freePoint(homeAng, ESTATE.r - 2);
    const rig = this.makeRig(def);
    const y = this.field.sample(start.x, start.z);
    rig.root.position.set(start.x, y, start.z);
    rig.root.rotation.y = Math.atan2(ESTATE.x - start.x, ESTATE.z - start.z);
    this.root.add(rig.root);
    const rec = this.record(id);
    rec.visits = (rec.visits || 0) + 1;
    rec.lastVisitAt = Date.now();
    this.buildings.save.estate.visits = (this.buildings.save.estate.visits || 0) + 1;
    this.buildings.save.estate.discovered = true;
    const v = {
      id, def, rig, record: rec,
      x: start.x, z: start.z, y, yaw: rig.root.rotation.y,
      state: 'arriving', tour: this.buildTour(def, start), stopIdx: 0,
      pause: 0, phase: 0, sway: 0, swayT: 0, seed: Math.random() * 10,
      age: 0, talking: false, walked: 0, leave, gone: false,
    };
    this.active.push(v);
    this.persist();
    return v;
  }

  dismissAll() {
    for (const v of this.active) {
      this.root.remove(v.rig.root);
      v.gone = true;
    }
    this.active = [];
    this.talk = null;
  }

  reset() {
    this.dismissAll();
    this.timer = 3.0;
    this.poolIdx = 0;
  }

  // ---------------------------------------------------------------- walking
  // keep a guest out of the walls: push sideways round a building circle, and
  // inside the estate boundary, rather than stopping dead on the corner
  steer(v, dirx, dirz, built) {
    let ax = 0, az = 0;
    const look = 1.15;
    const px = v.x + dirx * look, pz = v.z + dirz * look;
    const circles = [{ x: ESTATE.x, z: ESTATE.z, r: 1.75 }];
    for (const r of built) circles.push({ x: r.x, z: r.z, r: r.r + 1.05 });
    for (const c of circles) {
      const ox = px - c.x, oz = pz - c.z;
      const d = Math.hypot(ox, oz) || 0.001;
      if (d < c.r) {
        const nx = ox / d, nz = oz / d;
        const cross = nx * dirz - nz * dirx;
        const s = cross >= 0 ? 1 : -1;
        ax += -nz * s + nx * 0.55;
        az += nx * s + nz * 0.55;
      }
    }
    // other guests: do not walk through each other
    for (const o of this.active) {
      if (o === v || o.gone) continue;
      const ox = px - o.x, oz = pz - o.z;
      const d = Math.hypot(ox, oz) || 0.001;
      if (d < 1.25) { ax += (ox / d) * 1.1; az += (oz / d) * 1.1; }
    }
    // the edge of the estate: turn back in
    const cx = px - ESTATE.x, cz = pz - ESTATE.z;
    const dc = Math.hypot(cx, cz);
    if (dc > ESTATE.r - 1.2) { ax -= (cx / dc) * 1.4; az -= (cz / dc) * 1.4; }
    if (ax || az) {
      const L = Math.hypot(ax, az);
      dirx = dirx * 0.35 + ax / L;
      dirz = dirz * 0.35 + az / L;
      const L2 = Math.hypot(dirx, dirz) || 1;
      dirx /= L2; dirz /= L2;
    }
    return [dirx, dirz];
  }

  // walk toward (tx, tz); returns true once within reach
  walkTo(v, tx, tz, dt, speed, built) {
    const dx = tx - v.x, dz = tz - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) return true;
    let dirx = dx / d, dirz = dz / d;
    [dirx, dirz] = this.steer(v, dirx, dirz, built);
    const step = Math.min(d, speed * dt);
    v.x += dirx * step;
    v.z += dirz * step;
    v.walked += step;
    v.yaw = angleLerp(v.yaw, Math.atan2(dirx, dirz), Math.min(1, 7 * dt));
    v.phase += dt * (speed / 0.72) * Math.PI;
    v.rig.root.position.set(v.x, this.field.sample(v.x, v.z) + Math.abs(Math.sin(v.phase)) * 0.035, v.z);
    v.rig.root.rotation.y = v.yaw;
    this.pose(v, true, speed);
    return false;
  }

  pose(v, walking, speed) {
    const r = v.rig;
    if (walking) {
      const sw = Math.sin(v.phase) * 0.5;
      r.legL.hip.rotation.x = sw;
      r.legR.hip.rotation.x = -sw;
      r.armL.shoulder.rotation.x = -sw * 0.07;
      r.armR.shoulder.rotation.x = sw * 0.07;
      r.spine.rotation.x = 0.05 + Math.sin(v.phase * 2) * 0.015;
      r.head.rotation.y = Math.sin(v.phase * 0.35 + v.x) * 0.2;
    } else {
      // standing: breathing, a slow look around, the weight shifting
      const tt = this.time + v.seed;
      r.legL.hip.rotation.x += (0 - r.legL.hip.rotation.x) * 0.12;
      r.legR.hip.rotation.x += (0 - r.legR.hip.rotation.x) * 0.12;
      r.armL.shoulder.rotation.x += ((0.03 + Math.sin(tt * 1.1) * 0.02) - r.armL.shoulder.rotation.x) * 0.1;
      r.armR.shoulder.rotation.x += ((0.03 - Math.sin(tt * 1.1) * 0.02) - r.armR.shoulder.rotation.x) * 0.1;
      r.spine.rotation.x = 0.04 + Math.sin(tt * 1.15) * 0.012;
      r.head.rotation.y = Math.sin(tt * 0.55) * 0.32;
      r.head.rotation.x = Math.sin(tt * 0.4 + 1) * 0.05;
    }
    void speed;
  }

  stepGuest(v, dt, built) {
    v.age += dt;
    const def = v.def;
    const speed = def.speed * (v.state === 'leaving' ? 1.15 : 1.0);
    if (v.state === 'leaving') {
      const done = this.walkTo(v, v.leave.x, v.leave.z, dt, speed, built);
      if (done || v.age > def.stay + 40) {
        this.root.remove(v.rig.root);
        v.gone = true;
        this.timer = this.cooldown;
        return;
      }
      return;
    }
    const stop = v.tour[v.stopIdx];
    if (!stop) {
      v.state = 'leaving';
      return;
    }
    if (v.pause > 0) {
      // lingering: face the building, take a few slow side-steps around the
      // spot (서성임), head turning to take it in
      v.pause -= dt;
      v.swayT += dt;
      const ax = stop.lookX - stop.x, az = stop.lookZ - stop.z;
      const aL = Math.hypot(ax, az) || 1;
      const tx = -az / aL, tz = ax / aL;         // tangent along the building's face
      const want = Math.sin(v.swayT * 0.95) * 0.85 * Math.min(1, v.swayT / 1.4);
      const px = stop.x + tx * want, pz = stop.z + tz * want;
      const ox = px - v.x, oz = pz - v.z;
      const sp = Math.min(1, 2.4 * dt);
      v.x += ox * sp; v.z += oz * sp;
      const moving = Math.hypot(ox, oz) > 0.04;
      if (moving) v.phase += dt * 2.4;
      v.yaw = angleLerp(v.yaw, Math.atan2(stop.lookX - v.x, stop.lookZ - v.z), Math.min(1, 4 * dt));
      v.rig.root.position.set(v.x, this.field.sample(v.x, v.z) + (moving ? Math.abs(Math.sin(v.phase)) * 0.02 : 0), v.z);
      v.rig.root.rotation.y = v.yaw;
      this.pose(v, false, 0);
      if (v.pause <= 0) {
        v.stopIdx++;
        if (v.stopIdx >= v.tour.length) v.state = 'leaving';
      }
      return;
    }
    const reached = this.walkTo(v, stop.x, stop.z, dt, speed, built);
    if (reached) {
      if (v.state === 'arriving') v.state = 'wander';
      v.pause = stop.pause;
      v.swayT = 0;
      v.yaw = Math.atan2(stop.lookX - v.x, stop.lookZ - v.z);
      v.rig.root.rotation.y = v.yaw;
    }
    // a guest who lingers far too long finally turns for home
    if (v.age > def.stay) v.state = 'leaving';
  }

  // ---------------------------------------------------------------- the frame
  update(dt, ctx = {}) {
    const active = ctx.active !== false;
    if (!active) {
      // hold where they stand; only the breath keeps moving
      for (const v of this.active) {
        if (v.gone) continue;
        this.pose(v, false, 0);
      }
      return;
    }
    if (!this.buildings) return;
    this.time += dt;
    const built = this.builtList();
    if (!built.length) {
      if (this.active.length) this.dismissAll();
      this.timer = Math.min(this.timer, 2.5);
      return;
    }
    this.timer -= dt;
    if (this.timer <= 0 && this.active.length < this.maxActive()) {
      const id = this.nextVisitorId();
      if (id) {
        const v = this.spawn(id);
        this.timer = v ? this.cooldown : 1.0;
      } else {
        this.timer = 1.0;
      }
    }
    for (const v of this.active) {
      if (v.talking) { this.pose(v, false, 0); continue; }
      this.stepGuest(v, dt, built);
    }
    if (this.active.some((v) => v.gone)) this.active = this.active.filter((v) => !v.gone);
  }

  // ---------------------------------------------------------------- talk
  nearest(pos, maxDist = 3.3) {
    let best = null, bd = maxDist;
    for (const v of this.active) {
      if (v.gone) continue;
      const d = Math.hypot(pos.x - v.x, pos.z - v.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  heroName() {
    const g = this.game;
    const p = g && g.prologue && g.prologue.data;
    const name = (p && p.name) || (heroFromStore() || {}).name || '';
    return name || t('estate.keeper.fallback');
  }

  // what the guest says about the estate as it stands now
  reactionKey(built) {
    const counts = {};
    for (const r of built) counts[r.type] = (counts[r.type] || 0) + 1;
    const kinds = Object.keys(counts).length;
    if (kinds >= BUILD_ORDER.length) return 'visitor.say.all';
    if (counts.forge) return 'visitor.say.forge';
    if (counts.tower) return 'visitor.say.tower';
    if (counts.rune) return 'visitor.say.rune';
    if (counts.hut) return 'visitor.say.hut';
    if (counts.bench) return 'visitor.say.bench';
    return 'visitor.say.empty';
  }

  builtListNames() {
    const built = this.builtList();
    const counts = {};
    for (const r of built) counts[r.type] = (counts[r.type] || 0) + 1;
    return Object.keys(counts)
      .map((k) => `${t(`build.${k}.name`)}${counts[k] > 1 ? ' ×' + counts[k] : ''}`)
      .join(' · ');
  }

  view(v, node, extra = {}) {
    const def = v.def;
    const rec = v.record;
    const name = this.heroName();
    const built = this.builtList();
    const level = this.buildings.estateLevel();
    const common = {
      node,
      speaker: t(def.nameKey),
      title: t(def.titleKey),
      face: def.face,
      talks: rec.visits || 1,
      text: '',
      options: [],
    };
    if (node === 'greet') {
      let text = t(`visitor.${def.id}.hello`, { name });
      text += '\n' + t(this.reactionKey(built), { name, n: built.length });
      if (level >= 2) text += '\n' + t('visitor.say.scale', { n: built.length });
      if ((rec.visits || 1) > 1) text += '\n' + t('visitor.say.again', { name });
      common.text = text;
      common.options = [
        { id: 'welcome', label: t('visitor.opt.welcome') },
        { id: 'tour', label: t('visitor.opt.tour') },
        { id: 'bye', label: t('visitor.opt.bye') },
      ];
    } else if (node === 'tour') {
      common.text = t('visitor.say.tour', { name, list: this.builtListNames(), n: built.length });
      common.options = [
        { id: 'welcome', label: t('visitor.opt.welcome') },
        { id: 'bye', label: t('visitor.opt.bye') },
      ];
    } else if (node === 'gift') {
      common.text = t('visitor.say.gift', { name, coins: extra.coins, mat: extra.mat, n: extra.n });
      common.options = [
        { id: 'tour', label: t('visitor.opt.tour') },
        { id: 'bye', label: t('visitor.opt.bye') },
      ];
    } else if (node === 'nogift') {
      common.text = t('visitor.say.nogift', { name });
      common.options = [
        { id: 'tour', label: t('visitor.opt.tour') },
        { id: 'bye', label: t('visitor.opt.bye') },
      ];
    }
    return common;
  }

  talkTo(v) {
    if (!v) return null;
    this.talk = v;
    v.talking = true;
    const rec = v.record;
    rec.talks = (rec.talks || 0) + 1;
    rec.lastTalkAt = Date.now();
    this.persist();
    return this.view(v, 'greet');
  }

  pick(id) {
    const v = this.talk;
    if (!v) return null;
    if (id === 'bye') { this.endTalk(); return null; }
    if (id === 'tour') return this.view(v, 'tour');
    if (id === 'welcome' || id === 'gift') return this.giveGift(v);
    return this.view(v, 'greet');
  }

  // the first greeting of the day earns a small gift; later visits that day get
  // only warm words (the day key is kept in the estate save)
  giveGift(v) {
    const rec = v.record;
    const today = dayKey();
    if (rec.lastGiftDay === today) return this.view(v, 'nogift');
    const def = v.def;
    const g = this.game;
    const coins = randInt(def.gift.coins);
    const n = randInt(def.gift.matN);
    rec.gifts = (rec.gifts || 0) + 1;
    rec.lastGiftDay = today;
    rec.lastGiftAt = Date.now();
    const matName = t(`mat.${def.gift.mat}.name`);
    if (g) {
      g.coins = (g.coins || 0) + coins;
      if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards);
      if (!g.materials) g.materials = {};
      g.materials[def.gift.mat] = (g.materials[def.gift.mat] || 0) + n;
      if (g.refreshBag) g.refreshBag();
    }
    this.persist();
    // M4 · a guest's gift echoed back at the one who walks with him
    if (g && g.companions) g.companions.onVisitorGift(def.id);
    if (g && g.ui) {
      g.ui.showToast(
        t('visitor.gift.title', { name: t(def.nameKey) }),
        t('visitor.gift.toast', { coins, mat: matName, n }),
        3800,
      );
    }
    try { sfx.chime(0.6); } catch (e) { /* ignore */ }
    v.lastGift = { coins, mat: def.gift.mat, n };
    return this.view(v, 'gift', { coins, mat: matName, n });
  }

  endTalk() {
    if (this.talk) this.talk.talking = false;
    this.talk = null;
  }

  // ---------------------------------------------------------------- report
  snapshot() {
    const sv = (this.buildings && this.buildings.save) || { estate: {}, visitors: {} };
    return {
      active: this.active.map((v) => ({
        id: v.id, name: t(v.def.nameKey), x: +v.x.toFixed(1), z: +v.z.toFixed(1),
        state: v.state, stop: v.stopIdx, stops: v.tour.length, pause: +v.pause.toFixed(1),
        talking: !!v.talking, age: +v.age.toFixed(1),
      })),
      timer: +this.timer.toFixed(1),
      visits: sv.estate.visits || 0,
      records: JSON.parse(JSON.stringify(sv.visitors || {})),
      talk: this.talk ? this.talk.id : null,
      poolIdx: this.poolIdx,
      maxActive: this.maxActive(),
    };
  }
}
