// Road bandits: robber camps pitched on the verges of the roads, a gang that
// patrols its stretch of the way, notices the keeper, calls out, closes in and
// fights — blades up close, crossbows from the verge. The whole gang is drawn
// from a handful of instanced parts, so a dozen of them cost a few draw calls.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { t } from './i18n.js';
import { applyPbr } from './pbrtex.js';

// ------------------------------------------------------------------ plan
// Each camp is pinned to a road: a fraction of its length along the bed, then
// pushed off the roadway onto the verge the walker passes.
const CAMP_PLAN = [
  { id: 'ash', road: 'ash', f: 0.36, side: 1, key: 'bandit.camp.ash', gang: ['blade', 'blade', 'bolt'] },
  { id: 'south', road: 'king', f: 0.58, side: -1, key: 'bandit.camp.south', gang: ['blade', 'blade', 'bolt'] },
  { id: 'mill', road: 'lake', f: 0.74, side: 1, key: 'bandit.camp.mill', gang: ['blade', 'blade'] },
  { id: 'forest', road: 'forest', f: 0.52, side: 1, key: 'bandit.camp.forest', gang: ['blade', 'bolt', 'bolt'] },
];

const KIND = {
  blade: {
    nameKey: 'bandit.name.blade', hp: 62, speed: 3.5, sight: 20, reach: 2.05,
    windup: 0.38, recover: 1.25, damage: 9, chase: 44,
  },
  bolt: {
    nameKey: 'bandit.name.bolt', hp: 46, speed: 2.9, sight: 24, reach: 22,
    windup: 0.72, recover: 2.5, damage: 6, chase: 46, keepAway: 7.5,
  },
};

// ------------------------------------------------------------------ parts
const PARTS = [];
const COL = {
  leather: 0x4a3a2c, cloth: 0x6b3026, iron: 0x6d7078, skin: 0xa8876b,
  wood: 0x4a3524, steel: 0xc6ccd4, sash: 0x8a3428,
};
const CAPS = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
// a limb authored with its origin at the joint, hanging down
const LOWER = (r, l) => { const g = new THREE.CapsuleGeometry(r, l, 3, 8); g.translate(0, -(l / 2 + r), 0); return g; };

function part(id, geo, color, pos, opts = {}) {
  PARTS.push({ id, geo, color, pos, ...opts });
}
part('torso', CAPS(0.235, 0.44), COL.leather, [0, 1.2, 0]);
const beltGeo = new THREE.TorusGeometry(0.235, 0.035, 5, 12);
beltGeo.rotateX(Math.PI / 2);
part('belt', beltGeo, COL.sash, [0, 1.02, 0]);
part('head', new THREE.SphereGeometry(0.145, 12, 10), COL.skin, [0, 1.62, 0.015]);
part('hood', new THREE.ConeGeometry(0.245, 0.38, 9), COL.cloth, [0, 1.76, -0.075]);
part('pauldronL', new THREE.SphereGeometry(0.095, 8, 6), COL.iron, [-0.29, 1.43, 0]);
part('pauldronR', new THREE.SphereGeometry(0.095, 8, 6), COL.iron, [0.29, 1.43, 0]);
part('armL', LOWER(0.058, 0.34), COL.leather, [-0.29, 1.42, 0], { joint: true });
part('armR', LOWER(0.058, 0.34), COL.leather, [0.29, 1.42, 0], { joint: true });
part('legL', LOWER(0.075, 0.42), COL.wood, [-0.115, 0.92, 0], { joint: true });
part('legR', LOWER(0.075, 0.42), COL.wood, [0.115, 0.92, 0], { joint: true });
const bladeGeo = new THREE.BoxGeometry(0.045, 0.62, 0.018);
bladeGeo.translate(0, 0.02, 0.13);
part('blade', bladeGeo, COL.steel, [0.29, 1.34, 0], { weapon: 'blade', joint: true, metal: true });
const bowGeo = new THREE.BoxGeometry(0.42, 0.045, 0.055);
bowGeo.translate(0, 0, 0.14);
part('bow', bowGeo, COL.wood, [0.29, 1.30, 0], { weapon: 'bolt', joint: true });

// ------------------------------------------------------------------ rng
const rnd = (() => {
  let a = 91;
  return () => {
    a = (a * 1664525 + 1013904223) | 0;
    return ((a >>> 0) / 4294967296);
  };
})();

const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _col = new THREE.Color();
const _white = new THREE.Color(1, 1, 1);
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

function segDist(a, b, px, py, pz) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len2 = dx * dx + dy * dy + dz * dz || 1e-6;
  let t = ((px - a.x) * dx + (py - a.y) * dy + (pz - a.z) * dz) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = a.x + dx * t, cy = a.y + dy * t, cz = a.z + dz * t;
  return Math.hypot(px - cx, py - cy, pz - cz);
}

// ------------------------------------------------------------------ camp props
function makeCamp(sys, x, z, yaw) {
  const g = new THREE.Group();
  const f = sys.field;
  const wood = applyPbr(new THREE.MeshStandardMaterial({ color: 0x3d2d1e, roughness: 0.9 }), 'wood');
  const canvas = applyPbr(new THREE.MeshStandardMaterial({ color: 0x3a3026, roughness: 0.95, side: THREE.DoubleSide }), 'fabric');
  const stone = applyPbr(new THREE.MeshStandardMaterial({ color: 0x5b5750, roughness: 0.95 }), 'stone', { normal: 1.1 });
  // a lean-to tent
  const tent = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.1, 5, 1, true), canvas);
  tent.position.set(1.9, 1.0, -1.2);
  tent.rotation.y = 0.4;
  tent.castShadow = true; tent.receiveShadow = true;
  g.add(tent);  for (const sx of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 2.3, 5), wood);
    pole.position.set(1.9 + sx * 0.9, 1.15, -1.2);
    g.add(pole);
  }
  // the fire ring and its coals
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16 + rnd() * 0.06, 0), stone);
    s.position.set(Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62);
    s.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    g.add(s);
  }
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.5, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff5a10, emissiveIntensity: 0.9, roughness: 0.8 }));
  coals.position.y = 0.03;
  g.add(coals);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.58, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  flame.position.y = 0.32;
  g.add(flame);
  // crates and a barrel
  const crate = (cx, cz, s, r) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.85, s), wood);
    b.position.set(cx, s * 0.43, cz);
    b.rotation.y = r;
    b.receiveShadow = true;
    g.add(b);
  };
  crate(-1.7, -0.9, 0.8, 0.3);
  crate(-1.3, 0.3, 0.62, 1.1);
  crate(-2.1, 0.2, 0.5, 0.7);
  // a stake with a torn banner: this stretch of road is theirs
  const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.4, 6), wood);
  stake.position.set(-2.6, 1.2, 1.4);
  g.add(stake);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x6a241d, roughness: 0.92, side: THREE.DoubleSide }));
  banner.position.set(-2.2, 1.9, 1.4);
  banner.rotation.y = 0.3;
  g.add(banner);
  g.position.set(x, f.sample(x, z) - 0.05, z);
  g.rotation.y = yaw;
  sys.scene.add(g);
  return { group: g, flame, coals };
}

// ------------------------------------------------------------------ bandit
class Bandit {
  constructor(sys, camp, kind, x, z, yaw) {
    this.sys = sys;
    this.camp = camp;
    this.kind = kind;
    this.cfg = KIND[kind];
    this.nameKey = this.cfg.nameKey;
    this.pos = new THREE.Vector3(x, sys.field.sample(x, z), z);
    this.home = { x, z };
    this.yaw = yaw;
    this.hpMax = this.cfg.hp;
    this.hp = this.hpMax;
    this.state = 'idle';
    this.timer = 0;
    this.cool = 0.6 + rnd() * 0.8;
    this.flash = 0;
    this.stagger = 0;
    this.phase = rnd() * 6.28;
    this.walk = 0;
    this.dead = false;
    this.deadT = 0;
    this.wander = { x, z };
    this.wanderT = 0;
    this.hitDone = false;
    this.swing = 0;
  }

  get alive() { return !this.dead; }

  face(dx, dz, dt, rate = 9) {
    const want = Math.atan2(dx, dz);
    let d = want - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, rate * dt);
  }

  step(dt, tx, tz, speed) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const step = Math.min(speed * dt, d);
    const nx = this.pos.x + (dx / d) * step, nz = this.pos.z + (dz / d) * step;
    const g0 = this.sys.field.sample(this.pos.x, this.pos.z);
    const g1 = this.sys.field.sample(nx, nz);
    // a bandit will not scramble up a bank a walker could not take either
    if (g1 - g0 > step * 1.25 + 0.05) return;
    this.pos.x = nx; this.pos.z = nz;
    this.pos.y = g1;
    this.walk += step * 2.2;
    this.face(dx, dz, dt);
  }

  update(dt, player, playerAlive) {
    this.flash = Math.max(0, this.flash - dt);
    this.stagger = Math.max(0, this.stagger - dt);
    if (this.dead) { this.deadT += dt; return; }
    if (!playerAlive) {
      if (this.state !== 'idle') { this.state = 'return'; this.timer = 0; }
    }
    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    // 방벽: the shield wall calls the gang onto itself — while a taunt stands and
    // this body is inside its reach, it turns and steps at the companion instead
    const taunt = this.sys.taunt && this.sys.taunt.until > this.sys.time ? this.sys.taunt : null;
    let adx = dx, adz = dz;
    if (taunt) {
      const tdx = taunt.x - this.pos.x, tdz = taunt.z - this.pos.z;
      if (Math.hypot(tdx, tdz) < taunt.r) { adx = tdx; adz = tdz; }
    }
    const cfg = this.cfg;
    this.timer += dt;
    this.cool = Math.max(0, this.cool - dt);

    if (this.stagger > 0 && this.state !== 'return') return;
    if (!playerAlive && this.state !== 'return') return;

    switch (this.state) {
      case 'idle': {
        this.wanderT -= dt;
        if (this.wanderT <= 0) {
          this.wanderT = 4 + rnd() * 5;
          const a = rnd() * Math.PI * 2, r = 1.5 + rnd() * 4.2;
          this.wander.x = this.home.x + Math.cos(a) * r;
          this.wander.z = this.home.z + Math.sin(a) * r;
        }
        this.step(dt, this.wander.x, this.wander.z, cfg.speed * 0.42);
        if (dist < cfg.sight) this.alert();
        break;
      }
      case 'alert': {
        this.face(dx, dz, dt, 12);
        if (this.timer > 0.55) { this.state = 'chase'; this.timer = 0; }
        break;
      }
      case 'chase': {
        const leash = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
        if (dist > cfg.chase || leash > cfg.chase + 8) { this.state = 'return'; this.timer = 0; break; }
        const adist = Math.hypot(adx, adz) || 1e-4;
        this.face(adx, adz, dt, 10);
        if (this.kind === 'blade') {
          if (adist > cfg.reach * 0.85) this.step(dt, this.pos.x + adx, this.pos.z + adz, cfg.speed);
          if (dist < cfg.reach && this.cool <= 0) { this.state = 'attack'; this.timer = 0; this.swing = 0; this.hitDone = false; }
        } else {
          if (dist < cfg.keepAway) {
            this.step(dt, this.pos.x - dx * 2, this.pos.z - dz * 2, cfg.speed * 0.9);
          } else if (adist > cfg.reach) {
            this.step(dt, this.pos.x + adx, this.pos.z + adz, cfg.speed);
          }
          if (dist < cfg.reach && this.cool <= 0) { this.state = 'aim'; this.timer = 0; }
        }
        break;
      }
      case 'attack': {
        this.face(adx, adz, dt, 6);
        this.swing = Math.min(1, this.timer / cfg.windup);
        if (this.timer >= cfg.windup && !this.hitDone) {
          this.hitDone = true;
          this.sys.spawnSwing(this);
          if (dist < cfg.reach + 0.55) this.sys.hurtPlayer(cfg.damage, this);
        }
        if (this.timer > cfg.windup + 0.22) {
          this.hitDone = false;
          this.cool = cfg.recover;
          this.state = 'chase';
          this.timer = 0;
          this.swing = 0;
        }
        break;
      }
      case 'aim': {
        this.face(adx, adz, dt, 7);
        this.swing = Math.min(1, this.timer / cfg.windup);
        if (this.timer >= cfg.windup) {
          this.sys.fireBolt(this, player);
          this.cool = cfg.recover;
          this.state = 'chase';
          this.timer = 0;
          this.swing = 0;
        }
        break;
      }
      case 'return': {
        this.step(dt, this.home.x, this.home.z, cfg.speed * 0.7);
        if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) < 1.4) {
          this.state = 'idle'; this.timer = 0;
          this.hp = Math.min(this.hpMax, this.hp + this.hpMax * 0.4);
        }
        break;
      }
      default: break;
    }
    this.pos.y = this.sys.field.sample(this.pos.x, this.pos.z);
  }

  alert() {
    if (this.state !== 'idle') return;
    this.state = 'alert';
    this.timer = 0;
    this.swing = 0;
    this.sys.notifyAlert(this);
  }

  takeHit(dmg, dir) {
    if (this.dead) return false;
    this.hp -= dmg;
    this.flash = 0.16;
    this.stagger = 0.22;
    if (dir) {
      this.pos.x += dir.x * 0.35;
      this.pos.z += dir.z * 0.35;
    }
    if (this.hp <= 0) { this.die(dir); return true; }
    if (this.state === 'idle' || this.state === 'alert') { this.state = 'chase'; this.timer = 0; }
    return false;
  }

  die(dir) {
    this.dead = true;
    this.deadT = 0;
    this.state = 'dead';
    this.hp = 0;
    this.sys.notifyKill(this);
  }
}

// ------------------------------------------------------------------ system
export class Bandits {
  constructor(scene, field, roads, tier, opts = {}) {
    this.scene = scene;
    this.field = field;
    this.roads = roads;
    this.tier = tier;
    this.cbHurt = opts.onHurtPlayer || null;
    this.cbKill = opts.onKill || null;
    this.cbAlert = opts.onAlert || null;
    this.cbSpark = opts.onSpark || null;
    this.cbDust = opts.onDust || null;
    this.camps = [];
    this.list = [];
    this.bolts = [];
    this.taunt = null;
    this.lastPlayerHitTarget = null;
    this.lastPlayerHitAt = -99;
    this.time = 0;
    this.build();
    this.buildMeshes();
    this.buildBolts();
  }

  build() {
    for (const plan of CAMP_PLAN) {
      const path = this.roads.nodes[plan.road];
      if (!path) continue;
      const i = Math.max(2, Math.min(path.pts.length - 3, Math.round(plan.f * (path.pts.length - 1))));
      const p = path.pts[i];
      const a = path.pts[i - 1], b = path.pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      let x = p.x + nx * 12 * plan.side;
      let z = p.z + nz * 12 * plan.side;
      const spot = this.roads.offRoad(x, z, 3);
      x = spot.x; z = spot.z;
      // never pitch a camp in the water
      for (let tries = 0; tries < 6 && this.field.sample(x, z) < WORLD.waterLevel + 1.6; tries++) {
        x += nx * 6 * plan.side; z += nz * 6 * plan.side;
      }
      const yaw = Math.atan2(p.x - x, p.z - z);
      const props = makeCamp(this, x, z, yaw);
      const camp = { ...plan, x, z, yaw, props, cleared: false, gang: [], name: t(plan.key) };
      this.camps.push(camp);
      for (let k = 0; k < plan.gang.length; k++) {
        const kind = plan.gang[k];
        const ang = yaw + Math.PI * 0.35 + k * 1.9;
        const r = 2.4 + (k % 2) * 1.5;
        let bx = x + Math.sin(ang) * r, bz = z + Math.cos(ang) * r;
        if (this.field.sample(bx, bz) < WORLD.waterLevel + 1.0) { bx = x + nx * 3; bz = z + nz * 3; }
        const bandit = new Bandit(this, camp, kind, bx, bz, yaw + Math.PI);
        camp.gang.push(bandit);
        this.list.push(bandit);
      }
    }
  }

  buildMeshes() {
    const n = this.list.length;
    this.parts = {};
    for (const def of PARTS) {
      const mat = new THREE.MeshStandardMaterial({
        color: def.color, roughness: def.metal ? 0.34 : 0.88, metalness: def.metal ? 0.35 : 0.04,
      });
      // M7: leather, cloth, iron, wood and blade each get a PBR surface
      const kind = def.id === 'head' ? null
        : def.metal ? 'metal'
        : (def.id === 'hood' || def.id === 'belt') ? (def.id === 'hood' ? 'fabric' : 'leather')
        : (def.id === 'legL' || def.id === 'legR' || def.id === 'bow') ? 'wood'
        : (def.id === 'pauldronL' || def.id === 'pauldronR') ? 'metal' : 'leather';
      if (kind) applyPbr(mat, kind, { normal: def.metal ? 0.75 : 0.95 });
      const im = new THREE.InstancedMesh(def.geo, mat, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = !(def.id === 'belt' || def.weapon || def.id === 'pauldronL' || def.id === 'pauldronR');
      im.receiveShadow = def.id === 'torso' || def.id === 'legL' || def.id === 'legR';
      im.frustumCulled = false;
      im.count = 0;
      for (let i = 0; i < n; i++) {
        im.setMatrixAt(i, _zero);
        im.setColorAt(i, _white);
      }
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.scene.add(im);
      this.parts[def.id] = im;
    }
    // nameplates: one small canvas each, redrawn when health or mood changes
    this.plates = this.list.map(() => {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 80;
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(1.15, 0.36, 1);
      sp.visible = false;
      this.scene.add(sp);
      return { cv, tex, sp, state: null };
    });
  }

  buildBolts() {
    this.boltPool = [];
    const geo = new THREE.BoxGeometry(0.05, 0.05, 0.55);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.boltPool.push({ mesh: m, live: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 });
    }
  }

  // ---------------------------------------------------------------- text plates
  drawPlate(i) {
    const b = this.list[i];
    const pl = this.plates[i];
    const alert = b.state === 'alert' || b.state === 'chase' || b.state === 'attack' || b.state === 'aim';
    const key = (alert ? 'a' : 'c') + Math.round(b.hp) + (b.dead ? 'd' : '');
    if (pl.state === key) return;
    pl.state = key;
    const g = pl.cv.getContext('2d');
    g.clearRect(0, 0, 256, 80);
    if (b.dead) { pl.tex.needsUpdate = true; return; }
    g.font = '600 30px "Noto Serif KR", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = (alert ? '! ' : '') + t(b.nameKey);
    const w = Math.min(248, g.measureText(label).width + 30);
    g.fillStyle = 'rgba(6,6,10,0.55)';
    g.fillRect((256 - w) / 2, 4, w, 38);
    g.strokeStyle = alert ? 'rgba(226,84,52,0.85)' : 'rgba(201,163,92,0.5)';
    g.lineWidth = 2;
    g.strokeRect((256 - w) / 2, 4, w, 38);
    g.fillStyle = alert ? '#ffd7bd' : '#e7d6b4';
    g.fillText(label, 128, 24);
    const bw = 150, bx = (256 - bw) / 2, by = 52;
    g.fillStyle = 'rgba(5,5,9,0.72)';
    g.fillRect(bx, by, bw, 9);
    g.strokeStyle = 'rgba(201,163,92,0.5)';
    g.lineWidth = 1.5;
    g.strokeRect(bx, by, bw, 9);
    const k = Math.max(0, b.hp / b.hpMax);
    const grd = g.createLinearGradient(bx, 0, bx + bw, 0);
    grd.addColorStop(0, '#b8342a');
    grd.addColorStop(1, '#ff9a4a');
    g.fillStyle = grd;
    g.fillRect(bx + 1, by + 1, (bw - 2) * k, 7);
    pl.tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- frame
  update(dt, player, opts = {}) {
    this.time += dt;
    const paused = !!opts.paused;
    const alive = opts.playerAlive !== false;
    const step = paused ? 0 : dt;
    for (let i = 0; i < this.list.length; i++) {
      if (step > 0) this.list[i].update(step, player, alive);
      this.drawPlate(i);
    }
    if (step > 0) {
      // the crowd: nudge bandits apart so a gang never stands in one spot
      for (let a = 0; a < this.list.length; a++) {
        const A = this.list[a];
        if (A.dead) continue;
        for (let c = a + 1; c < this.list.length; c++) {
          const B = this.list[c];
          if (B.dead) continue;
          const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.05 || d < 1e-4) continue;
          const push = (1.05 - d) * 0.5;
          A.pos.x -= (dx / d) * push; A.pos.z -= (dz / d) * push;
          B.pos.x += (dx / d) * push; B.pos.z += (dz / d) * push;
        }
        // and nobody stands inside the keeper
        const px = A.pos.x - player.pos.x, pz = A.pos.z - player.pos.z;
        const pd = Math.hypot(px, pz);
        if (pd < 1.15 && pd > 1e-4) {
          const push = (1.15 - pd);
          A.pos.x += (px / pd) * push; A.pos.z += (pz / pd) * push;
        }
      }
      this.updateBolts(step, player, alive);
    }
    // the camp fires breathe
    const fl = 0.82 + Math.sin(this.time * 6.1) * 0.12 + Math.sin(this.time * 11.3) * 0.06;
    for (const c of this.camps) {
      if (!c.props || !c.props.flame) continue;
      c.props.flame.scale.set(1, fl, 1);
      c.props.coals.material.emissiveIntensity = 0.7 + 0.35 * fl;
    }
    this.draw();
    this.updateVisibility(player);
  }

  draw() {
    let i = 0;
    for (const b of this.list) {
      const deadK = b.dead ? Math.min(1, b.deadT / 0.55) : 0;
      const sink = b.dead ? Math.max(0, (b.deadT - 1.6) / 1.4) : 0;
      const scale = b.dead ? Math.max(0.001, 1 - sink) : 1;
      const lean = b.dead ? -Math.PI * 0.46 * deadK : 0;
      _e.set(lean, b.yaw, 0, 'YXZ');
      _m.makeRotationFromEuler(_e);
      _m.scale(new THREE.Vector3(scale, scale, scale));
      _m.setPosition(b.pos.x, b.pos.y + (b.dead ? -sink * 0.5 : 0), b.pos.z);

      const breathe = Math.sin(this.time * 1.7 + b.phase) * 0.02;
      const legSwing = b.dead ? 0 : Math.sin(b.walk) * 0.55;
      const armSwing = b.dead ? 0 : -Math.sin(b.walk) * 0.45;
      const atkArm = b.state === 'attack' ? -1.9 * b.swing : b.state === 'aim' ? -1.45 * b.swing : 0;
      const flash = b.flash > 0 ? 1 : 0;

      for (const def of PARTS) {
        const mesh = this.parts[def.id];
        if (def.weapon && def.weapon !== b.kind) continue;
        let rx = 0;
        if (def.id === 'legL') rx = legSwing;
        else if (def.id === 'legR') rx = -legSwing;
        else if (def.id === 'armL') rx = armSwing;
        else if (def.id === 'armR' || def.weapon) rx = -armSwing + atkArm;
        else if (def.id === 'torso' || def.id === 'head') rx = breathe * 0.5;
        _e.set(rx, 0, 0, 'XYZ');
        _m2.makeRotationFromEuler(_e);
        _m2.setPosition(def.pos[0], def.pos[1], def.pos[2]);
        _m2.premultiply(_m);
        mesh.setMatrixAt(i, _m2);
        _col.setRGB(flash ? 2.6 : 1, flash ? 1.0 : 1, flash ? 0.45 : 1);
        mesh.setColorAt(i, _col);
      }
      i++;
    }
    for (const def of PARTS) {
      const mesh = this.parts[def.id];
      mesh.count = this.list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  updateVisibility(player) {
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      const pl = this.plates[i];
      const d = Math.hypot(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
      const engaged = b.state === 'alert' || b.state === 'chase' || b.state === 'attack' || b.state === 'aim';
      const show = !b.dead && d > 3.2 && (d < 17 || engaged);
      pl.sp.visible = show;
      if (show) {
        pl.sp.position.set(b.pos.x, b.pos.y + 2.05, b.pos.z);
        pl.sp.material.opacity = d < 17 ? Math.min(1, Math.max(0.15, (17 - d) / 3)) : 1;
      }
    }
  }

  // ---------------------------------------------------------------- bolts
  fireBolt(b, player) {
    const slot = this.boltPool.find((s) => !s.live);
    if (!slot) return;
    slot.live = true;
    slot.life = 2.4;
    slot.pos.set(b.pos.x + Math.sin(b.yaw) * 0.5, b.pos.y + 1.3, b.pos.z + Math.cos(b.yaw) * 0.5);
    const tx = player.pos.x - slot.pos.x;
    const ty = player.pos.y + 1.0 - slot.pos.y;
    const tz = player.pos.z - slot.pos.z;
    const d = Math.hypot(tx, tz) || 1;
    slot.vel.set((tx / d) * 26, (ty / d) * 3.2 + 1.6, (tz / d) * 26);
    slot.mesh.visible = true;
    slot.mesh.position.copy(slot.pos);
    if (this.cbAlert) this.cbAlert('shot', b, player);
  }

  updateBolts(dt, player, alive) {
    for (const s of this.boltPool) {
      if (!s.live) continue;
      s.life -= dt;
      s.vel.y -= 5.2 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      const ground = this.field.sample(s.pos.x, s.pos.z);
      let done = s.life <= 0 || s.pos.y < ground + 0.05;
      if (!done && alive) {
        const dx = s.pos.x - player.pos.x, dy = s.pos.y - (player.pos.y + 1.0), dz = s.pos.z - player.pos.z;
        if (Math.hypot(dx, dy, dz) < 0.62) {
          this.hurtPlayer(KIND.bolt.damage, null, s.pos);
          done = true;
        }
      }
      if (done) {
        s.live = false;
        s.mesh.visible = false;
        this.puff(s.pos);
      }
    }
  }

  // ---------------------------------------------------------------- effects
  puff(pos) {
    if (this.cbDust) this.cbDust(pos.x, pos.y, pos.z, 3);
  }

  spawnSwing(b) {
    const x = b.pos.x + Math.sin(b.yaw) * 1.3;
    const z = b.pos.z + Math.cos(b.yaw) * 1.3;
    if (this.cbSpark) this.cbSpark(x, b.pos.y + 1.2, z, 4, 1.0);
  }

  // ---------------------------------------------------------------- damage
  hurtPlayer(dmg, from, at) {
    if (this.cbHurt) this.cbHurt(dmg, from, at);
  }

  // an explosion reached into the gang
  blast(pos, big) {
    // the research tree widens the burst (flame3) and the falling star (flame4),
    // and a critical strike (ward3) lands for half again
    const radius = big
      ? 7.5 * (this.meteorRadiusScale || 1)
      : 3.4 * (this.radiusScale || 1);
    let dmgBase = (big ? 60 * (this.meteorDmgScale || 1) : 30) * (this.dmgScale || 1);
    let crit = false;
    if (this.critChance > 0 && Math.random() < this.critChance) {
      crit = true;
      dmgBase *= 1.5;
    }
    this.lastCrit = crit;
    for (const b of this.list) {
      if (b.dead) continue;
      const cx = b.pos.x, cy = b.pos.y + 1.0, cz = b.pos.z;
      const d = Math.hypot(cx - pos.x, cy - pos.y, cz - pos.z);
      if (d > radius) continue;
      const k = 1 - 0.55 * (d / radius);
      const dir = new THREE.Vector3(cx - pos.x, 0, cz - pos.z).normalize();
      this.lastPlayerHitTarget = b;
      this.lastPlayerHitAt = this.time;
      b.takeHit(dmgBase * k, dir);
      if (this.cbSpark) this.cbSpark(cx, cy, cz, 5, 1.2);
    }
  }

  // a spell bolt in flight reached a bandit's body
  onProjectileHit(p) {
    if (!p._prev) return null;
    for (const b of this.list) {
      if (b.dead) continue;
      const cy = b.pos.y + 1.0;
      if (segDist(p._prev, p.pos, b.pos.x, cy, b.pos.z) < 0.72) {
        this.lastPlayerHitTarget = b;
        this.lastPlayerHitAt = this.time;
        return new THREE.Vector3(b.pos.x, cy, b.pos.z);
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- notices
  notifyAlert(b) {
    if (this.cbAlert) this.cbAlert('spotted', b, null);
  }

  notifyKill(b) {
    b.camp.cleared = b.camp.gang.every((x) => x.dead);
    if (this.cbKill) this.cbKill(b, b.camp.cleared ? b.camp : null);
  }

  // ---------------------------------------------------------------- state
  reset() {
    this.taunt = null;
    this.lastPlayerHitTarget = null;
    this.lastPlayerHitAt = -99;
    for (const b of this.list) {
      b.dead = false; b.deadT = 0; b.hp = b.hpMax; b.state = 'idle'; b.timer = 0;
      b.pos.set(b.home.x, this.field.sample(b.home.x, b.home.z), b.home.z);
      b.cool = 1; b.swing = 0; b.hitDone = false;
    }
    for (const c of this.camps) c.cleared = false;
    for (const s of this.boltPool) { s.live = false; s.mesh.visible = false; }
  }

  snapshot() {
    return {
      camps: this.camps.map((c) => ({ id: c.id, x: +c.x.toFixed(1), z: +c.z.toFixed(1),
        cleared: c.cleared, alive: c.gang.filter((b) => b.alive).length, size: c.gang.length })),
      bandits: this.list.map((b) => ({ kind: b.kind, state: b.state, hp: +b.hp.toFixed(0),
        x: +b.pos.x.toFixed(1), z: +b.pos.z.toFixed(1), dead: b.dead })),
      bolts: this.boltPool.filter((s) => s.live).length,
    };
  }

  repaint() {
    for (const pl of this.plates) pl.state = null;
    for (let i = 0; i < this.list.length; i++) this.drawPlate(i);
  }
}
