// The prologue: the night the kingdom burned, played as four stages on the one
// letterbox engine.
//
//   1. 왕궁행   — four tutorial gates on the King's Road (walk, run, jump, slide)
//   2. 왕 알현  — the audience: the king asks for a name and an element (saved)
//   3. 악의 습격 — the village burns and the apostles of the dark must be faced
//   4. 탈출     — the escape to the ember camp, where chapter one begins
//
// A finished prologue is kept in localStorage, so a second PLAY drops the mage
// straight at the camp; a settings button replays it from the first gate.
import * as THREE from '../vendor/three.module.min.js';
import { t } from './i18n.js';
import { PLACES } from './roads.js';
import { WORLD } from './world.js';
import { buildHumanoid } from './humanoid.js';
import { sfx } from './sfx.js';
import { PROLOGUE_PAGE, INDEX_URL } from './mode.js';
import { ELEMENT_TINT, applyElementTint, loadPrologueSave, savePrologue } from './hero.js';
import { mulberry32 } from './noise.js';

const STORE = 'aetheria.prologue';
const GATE_KINDS = ['walk', 'sprint', 'jump', 'slide'];
const GATE_Z = [120, 96, 74, 52];
const CAMP = { x: 24, z: 74 };
// The prologue is played at night: the moon over the King's Road, the palace
// windows and torches burning against the dark, and — when the raid comes —
// the village fires lighting the sky from below.
const NIGHT_TIME = 0.90;          // deep night on the road to the palace
const RAID_TIME = 0.95;           // the raid: the blackest hour, under the blood-red veil
const RAIDERS = [
  { x: 12, z: 66 }, { x: 30, z: 62 },
];

// v39: the escape forest — a winding path east of the palace gate, walled by
// dense trees and invisible blockers, ending at one glowing point.
const ESCAPE_PATH = [
  [46, 43], [53, 47], [62, 51], [72, 57], [81, 66], [87, 77], [89, 89],
  [86, 101], [81, 112], [76, 122], [74, 129],
];
const ESCAPE_HALF = 3.1;          // half-width of the walkable forest path
const ESCAPE_WALL = 4.3;          // blocker ring distance from the path centre
const ESCAPE_GLOW = { x: 74, z: 130 };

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

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function torchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 40, 2, 32, 40, 32);
  grd.addColorStop(0, 'rgba(255,252,236,1)');
  grd.addColorStop(0.30, 'rgba(255,200,110,0.95)');
  grd.addColorStop(0.64, 'rgba(255,110,30,0.5)');
  grd.addColorStop(1, 'rgba(140,30,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// one shared violet fire sprite for the raiders' dark auras
let _EVIL_TEX = null;
function evilFlameTex() {
  if (_EVIL_TEX) return _EVIL_TEX;
  _EVIL_TEX = radialSprite([[0, 'rgba(255,232,255,1)'], [0.28, 'rgba(212,120,255,0.95)'], [0.6, 'rgba(128,40,220,0.55)'], [1, 'rgba(36,6,74,0)']]);
  return _EVIL_TEX;
}

// ------------------------------------------------------------------ raider
// A robed apostle of the dark: walks the mage down, swings once it is close,
// and dies into ash. `warded` ones eat fireballs until the sky's fire hits them.
class Raider {
  constructor(owner, x, z, opts = {}) {
    this.owner = owner;
    this.game = owner.game;
    this.field = owner.field;
    this.warded = !!opts.warded;
    this.maxHp = this.warded ? 999 : 42;
    this.hp = this.maxHp;
    this.dead = false;
    this.deadT = 0;
    this.atkCd = 1.2 + Math.random();
    this.windup = 0;
    this.yaw = opts.yaw || 0;
    this.t = Math.random() * 10;
    this.hitFlash = 0;
    const rig = buildHumanoid({
      cloth: 0x2b2531, clothDark: 0x171420, gold: 0x6a4a2a, skin: 0xa8836a,
      hair: 0x1a1418, height: 1.86, hood: true, robe: true, cloak: true,
      leather: 0x241c18, steel: 0x4c4640, detail: 0.45, build: 1.06,
    });
    rig.root.position.set(x, this.field.sample(x, z), z);
    rig.root.rotation.y = this.yaw;
    rig.setEyeOpen(1);
    rig.setEyeGlow(0.25);
    owner.group.add(rig.root);
    this.rig = rig;
    this.pos = rig.root.position;
    // the blade: a dark notch of iron, and a shadow that hangs at the shoulders
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.4, metalness: 0.7 }));
    blade.position.set(0.2, -0.75, 0.12);
    blade.rotation.x = -0.2;
    rig.armR.elbow.add(blade);
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10),
      new THREE.MeshBasicMaterial({
        color: this.warded ? 0x8a35e8 : 0x5a258c, transparent: true, opacity: this.warded ? 0.30 : 0.20,
        side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      }));
    aura.position.y = 1.0;
    rig.root.add(aura);
    this.aura = aura;
    // a rising violet flame sprite + two burning eyes: the dark magic reads
    // clearly even in the blackest night
    const auraSp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: evilFlameTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      opacity: this.warded ? 0.95 : 0.78, fog: false,
    }));
    auraSp.scale.set(this.warded ? 3.4 : 2.7, this.warded ? 4.4 : 3.4, 1);
    auraSp.position.set(0, 1.2, -0.12);
    rig.root.add(auraSp);
    this.auraSp = auraSp;
    const eyeSp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: evilFlameTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.95, fog: false,
    }));
    eyeSp.scale.set(0.85, 0.5, 1); eyeSp.position.set(0, 1.74, 0.16);
    rig.root.add(eyeSp);
    this.eyeSp = eyeSp;
    this.wardRing = null;
    if (this.warded) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 5, 28),
        new THREE.MeshBasicMaterial({ color: 0xb267ff, transparent: true, opacity: 0.75, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.9;
      rig.root.add(ring);
      this.wardRing = ring;
    }
  }

  hurt(dmg, big = false) {
    if (this.dead) return false;
    if (this.warded) {
      this.owner.onWardHit(this);
      return false;
    }
    this.hp -= dmg;
    this.hitFlash = 0.16;
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.deadT = 0;
    this.aura.material.opacity = 0;
    if (this.auraSp) { this.auraSp.material.opacity = 0; this.auraSp.visible = false; }
    if (this.eyeSp) this.eyeSp.material.opacity = 0;
    if (this.wardRing) this.wardRing.visible = false;
    this.game.spark(this.pos.x, this.pos.y + 1.0, this.pos.z, 14, 1.4);
    this.game.dust(this.pos.x, this.pos.y + 0.7, this.pos.z, 4);
  }

  update(dt, player) {
    const t = (this.t += dt);
    if (this.dead) {
      this.deadT += dt;
      const k = Math.min(1, this.deadT * 1.7);
      this.rig.root.rotation.x = -Math.PI * 0.5 * k;
      this.rig.root.position.y = this.field.sample(this.pos.x, this.pos.z) - 0.1 * k;
      if (this.deadT > 2.2) this.rig.root.visible = false;
      return;
    }
    if (this.hitFlash > 0) {
      this.hitFlash -= dt;
      this.rig.root.position.x += (Math.random() - 0.5) * 0.02;
    }
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz);
    let a = want - this.rig.root.rotation.y;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    this.rig.root.rotation.y += a * Math.min(1, 6 * dt);

    if (this.windup > 0) {
      this.windup -= dt;
      this.rig.armR.shoulder.rotation.x = -2.0 + (1 - this.windup / 0.55) * 1.4;
      if (this.windup <= 0) {
        if (d < 2.9) this.game.hurtPlayer(this.warded ? 11 : 7, this);
        this.atkCd = 1.3;
      }
    } else if (d < 2.15 && this.atkCd <= 0) {
      this.windup = 0.55;
    } else {
      this.atkCd = Math.max(0, this.atkCd - dt);
      // close in; a warded apostle is in no hurry
      const speed = this.warded ? 1.5 : 2.5;
      if (d > 2.0) {
        const step = Math.min(d - 1.7, speed * dt);
        this.pos.x += (dx / d) * step;
        this.pos.z += (dz / d) * step;
        this.pos.y = this.field.sample(this.pos.x, this.pos.z);
        const ph = t * 7.5;
        this.rig.legL.hip.rotation.x = Math.sin(ph) * 0.55;
        this.rig.legR.hip.rotation.x = -Math.sin(ph) * 0.55;
        this.rig.spine.rotation.x = 0.14;
      } else {
        this.rig.legL.hip.rotation.x = 0;
        this.rig.legR.hip.rotation.x = 0;
        this.rig.spine.rotation.x = 0.2;
      }
      this.rig.armR.shoulder.rotation.x = -0.5 + Math.sin(t * 1.3) * 0.1;
    }
    if (this.auraSp) {
      const p = 0.75 + 0.25 * Math.sin(t * 5.1);
      this.auraSp.material.opacity = (this.warded ? 0.9 : 0.62) * p + 0.12;
      this.auraSp.scale.set((this.warded ? 3.2 : 2.5) + p * 0.6, (this.warded ? 4.2 : 3.3) + p * 0.8, 1);
      this.eyeSp.material.opacity = 0.65 + 0.35 * p;
    }
    if (this.wardRing) {
      this.wardRing.rotation.z = t * 0.9;
      this.wardRing.position.y = 0.9 + Math.sin(t * 1.7) * 0.08;
    }
  }
}

// ------------------------------------------------------------------ prologue
export class Prologue {
  constructor(game) {
    this.game = game;
    this.field = game.field;
    this.data = this.load();
    this.stage = this.data.done ? 5 : (this.data.stage || 0);
    this.active = false;
    this.busy = false;
    this.sceneDone = false;
    this.gates = [];
    this.gateIndex = 0;
    this.raiders = [];
    this.group = new THREE.Group();
    this.group.name = 'prologue';
    this.group.visible = false;
    game.scene.add(this.group);
    this.fireKills = 0;
    this.meteorCast = false;
    this.wardWarnAt = -99;
    this.wasDown = false;
    this._time = 0;
    this.veil = document.getElementById('raidVeil');
    this.savedTod = null;
    this.savedAutoTod = null;
    this.palace = null;
    this.village = null;
    this._elTint = 0;
    this.time = 0;
    this.heroConfirmed = false;
    this.torches = null;
    this.torchT = 0;
    this.leaving = false;
    this.evil = null;
    this.escape = null;
    this.escapeActive = false;
    this.boltT = 0;
    this._blBefore = null;
  }

  // ------------------------------------------------------------- persistence
  load() {
    return loadPrologueSave();
  }

  save() {
    savePrologue(this.data);
  }

  get done() { return !!this.data.done; }
  get element() { return this.data.element || 'fire'; }
  get heroName() { return this.data.name || t('prologue.hero.defaultName'); }
  get running() { return this.active && !this.done; }

  setPieces(palace, village) {
    this.palace = palace;
    this.village = village;
  }

  // ---------------------------------------------------------------- helpers
  roadPoint(z) {
    const pts = (this.game.roads && this.game.roads.nodes.king && this.game.roads.nodes.king.pts) || [];
    let best = null, bd = 1e9;
    for (const p of pts) {
      const d = Math.abs(p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { x: best.x, z: best.z } : { x: PLACES.market.x, z };
  }

  // stand the mage somewhere and put the boom behind him at once
  place(x, z, faceYaw, floorAt = null) {
    const g = this.game, p = g.player;
    const y = (typeof floorAt === 'number' ? floorAt : this.field.sample(x, z)) + 0.1;
    p.pos.set(x, y, z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.glideDeployed = false;
    p.yaw = faceYaw;
    p.root.position.copy(p.pos);
    p.root.rotation.y = faceYaw;
    const c = g.camRig;
    c.yaw = faceYaw + Math.PI;
    c.pitch = 0.2;
    c.target.set(x, y + 1.46, z);
    const cy = Math.cos(c.pitch);
    c._smoothPos.set(x + Math.sin(c.yaw) * cy * c.dist, y + 1.46 + Math.sin(c.pitch) * c.dist, z + Math.cos(c.yaw) * cy * c.dist);
    g.camera.position.copy(c._smoothPos);
    g.camera.lookAt(c.target);
    p.updateIdle(0.016, { camRig: c });
  }

  faceTo(x, z, tx, tz) {
    return Math.atan2(tx - x, tz - z);
  }

  setBandits(on) {
    const b = this.game.bandits;
    if (!b) return;
    if (b.parts) for (const m of Object.values(b.parts)) m.visible = on;
    if (b.plates) for (const p of b.plates) { if (p.sprite) p.sprite.visible = on; }
    b.dormant = !on;
  }

  // ------------------------------------------------------------ evil magic
  // v39: the dark apostles and their magic are now unmistakable in the night:
  // a violet sky rift with pulsing crimson waves, rotating dark sigils on the
  // ground, a marching column of hooded apostles with violet aura spheres and
  // glowing eyes, and bolts of blood-violet fire arcing into the village.
  buildEvil() {
    if (this.evil) return;
    const T = THREE;
    const g = this.game;
    const grp = new T.Group();
    grp.name = 'prologueEvil';
    grp.visible = false;
    this.group.add(grp);
    const texPurple = radialSprite([[0, 'rgba(255,230,255,1)'], [0.28, 'rgba(210,120,255,0.95)'], [0.62, 'rgba(130,40,220,0.55)'], [1, 'rgba(40,8,80,0)']]);
    const texRed = radialSprite([[0, 'rgba(255,230,220,1)'], [0.3, 'rgba(255,90,90,0.95)'], [0.66, 'rgba(190,30,50,0.5)'], [1, 'rgba(70,4,14,0)']]);
    const purp = 0xa64bff, purpHot = 0xe3a8ff, crim = 0xe2304a, crimHot = 0xff7a72;
    const mkRingMat = (col, op) => new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });

    // -- sky rifts: vertical magic waves pulsing over the village and the palace
    const waves = [];
    const addWave = (x, y, z, r0, tilt) => {
      const wg = new T.Group();
      wg.position.set(x, y, z);
      wg.rotation.set(tilt || 0, 0, 0);
      grp.add(wg);
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const ring = new T.Mesh(new T.TorusGeometry(r0 * (0.62 + i * 0.34), 0.42 + i * 0.22, 6, 36), mkRingMat(i % 2 ? crim : purp, 0.5));
        wg.add(ring);
        rings.push(ring);
      }
      const core = new T.Sprite(new T.SpriteMaterial({ map: texPurple, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
      core.scale.setScalar(r0 * 1.25);
      wg.add(core);
      const bolt = new T.Sprite(new T.SpriteMaterial({ map: texRed, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.75, fog: false }));
      bolt.scale.set(r0 * 0.8, r0 * 1.5, 1);
      wg.add(bolt);
      waves.push({ wg, rings, core, bolt, r0, phase: waves.length * 1.3, x, y, z });
    };
    const my = this.field.sample(24, 74);
    addWave(26, my + 62, 66, 34, 0.12);
    addWave(46, this.field.sample(46, 8) + 78, -18, 48, -0.08);

    // -- ground sigils: rotating dark magic circles
    const sigils = [];
    const addSigil = (x, z, r) => {
      const y = this.field.sample(x, z) + 0.14;
      const sg = new T.Group();
      sg.position.set(x, y, z);
      sg.rotation.x = -Math.PI / 2;
      grp.add(sg);
      const r1 = new T.Mesh(new T.TorusGeometry(r, 0.16, 6, 40), mkRingMat(purp, 0.62)); sg.add(r1);
      const r2 = new T.Mesh(new T.TorusGeometry(r * 0.66, 0.10, 5, 32), mkRingMat(purpHot, 0.52)); sg.add(r2);
      const r3 = new T.Mesh(new T.TorusGeometry(r * 0.34, 0.08, 5, 24), mkRingMat(crim, 0.58)); sg.add(r3);
      const spokes = new T.Group(); sg.add(spokes);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const sp = new T.Mesh(new T.BoxGeometry(r * 0.42, 0.12, 0.12), mkRingMat(i % 2 ? crimHot : purpHot, 0.46));
        sp.position.set(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, 0);
        sp.rotation.z = a;
        spokes.add(sp);
      }
      const disc = new T.Mesh(new T.CircleGeometry(r * 0.30, 20), mkRingMat(purp, 0.26));
      disc.position.z = 0.02; sg.add(disc);
      const lamp = new T.PointLight(0x9a3cff, 10, r * 4.2, 2);
      lamp.position.set(x, y + 1.2, z);
      grp.add(lamp);
      sigils.push({ sg, spokes, r, lamp, x, z });
      return sg;
    };
    addSigil(-5, 113, 4.4);
    addSigil(69, 106, 3.8);
    addSigil(46, 26.5, 7.4);

    // -- the marching column: instanced hooded silhouettes (3 draw calls for
    // the whole column) plus two additive point clouds for aura, orb and eyes.
    const march = [];
    const cols = [
      [[-12, 103, 1], [-8.5, 109, 1], [-5, 115, 1], [-1.5, 121, 1], [2, 127, 1]],
      [[65, 99, 1], [69.5, 105, 1], [74, 111, 1], [78.5, 117, 1]],
      [[32, 30, 0], [39, 34, 0], [53, 34, 0], [60, 30, 0]],
    ];
    for (let ci = 0; ci < cols.length; ci++) {
      for (let i = 0; i < cols[ci].length; i++) {
        const [mx, mz] = cols[ci][i];
        const yaw = ci === 2 ? Math.atan2(46 - mx, 24 - mz) : Math.PI;
        march.push({ vis: false, col: ci, i, x: mx, z: mz, baseY: this.field.sample(mx, mz), yaw, phase: i * 0.9 + ci * 0.5, s: 0.94 + (i % 3) * 0.07, idx: march.length });
      }
    }
    const mn = march.length;
    const robeGeo = new T.ConeGeometry(0.74, 2.15, 7); robeGeo.translate(0, 1.08, 0);
    const hoodGeo = new T.SphereGeometry(0.36, 7, 6); hoodGeo.translate(0, 1.98, 0);
    const staffGeo = new T.CylinderGeometry(0.04, 0.055, 2.5, 5); staffGeo.translate(0.56, 1.25, 0.06);
    const darkMat = new T.MeshStandardMaterial({ color: 0x281638, roughness: 0.95, flatShading: true });
    const robeIM = new T.InstancedMesh(robeGeo, darkMat, mn);
    const hoodIM = new T.InstancedMesh(hoodGeo, new T.MeshStandardMaterial({ color: 0x361f4c, roughness: 0.95, flatShading: true }), mn);
    const staffIM = new T.InstancedMesh(staffGeo, new T.MeshStandardMaterial({ color: 0x2a1c2e, roughness: 0.9 }), mn);
    robeIM.frustumCulled = hoodIM.frustumCulled = staffIM.frustumCulled = false;
    grp.add(robeIM); grp.add(hoodIM); grp.add(staffIM);
    const auraPos = new Float32Array(mn * 2 * 3);       // aura + staff orb per apostle
    const auraGeo = new T.BufferGeometry();
    auraGeo.setAttribute('position', new T.BufferAttribute(auraPos, 3));
    const auraPts = new T.Points(auraGeo, new T.PointsMaterial({ map: texPurple, color: 0xd08cff, size: 3.8, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }));
    auraPts.frustumCulled = false; grp.add(auraPts);
    const eyePos = new Float32Array(mn * 3);
    const eyeGeo = new T.BufferGeometry();
    eyeGeo.setAttribute('position', new T.BufferAttribute(eyePos, 3));
    const eyePts = new T.Points(eyeGeo, new T.PointsMaterial({ map: texPurple, color: 0xffeeff, size: 0.95, transparent: true, opacity: 0.96, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }));
    eyePts.frustumCulled = false; grp.add(eyePts);
    const mDummy = new T.Object3D();

    // -- pooled bolts: violet / crimson fireballs arcing across the sky
    const bolts = [];
    for (let i = 0; i < 12; i++) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: i % 3 === 0 ? texRed : texPurple, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      sp.visible = false;
      grp.add(sp);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: i % 3 === 0 ? texRed : texPurple, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      halo.visible = false; halo.scale.setScalar(5.5);
      grp.add(halo);
      bolts.push({ sp, halo, on: false, t: 0, dur: 1, from: new T.Vector3(), to: new T.Vector3(), arc: 12, big: 1 });
    }

    this.evil = { grp, waves, sigils, march, bolts, texPurple, texRed, boltIdx: 0,
      robeIM, hoodIM, staffIM, auraPts, eyePts, auraGeo, eyeGeo, auraPos, eyePos, mDummy };
  }

  // which pieces of the evil show in a stage
  setEvilStage(stage) {
    if (!this.evil) this.buildEvil();
    const e = this.evil;
    if (!e) return;
    e.grp.visible = stage >= 1 && stage <= 4;
    e.waves[0].wg.visible = stage === 1 || stage === 3 || stage === 4;
    e.waves[1].wg.visible = stage === 1 || stage === 3 || stage === 4;
    e.sigils[0].sg.visible = stage === 1;
    e.sigils[0].lamp.visible = stage === 1;
    e.sigils[1].sg.visible = stage === 1;
    e.sigils[1].lamp.visible = stage === 1;
    e.sigils[2].sg.visible = stage === 3 || stage === 4;
    e.sigils[2].lamp.visible = stage === 3 || stage === 4;
    for (const m of e.march) m.vis = (m.col < 2 && stage === 1) || (m.col === 2 && stage === 3);
    if (stage !== 3 && stage !== 4) for (const b of e.bolts) { b.on = false; b.sp.visible = false; b.halo.visible = false; }
  }

  fireEvilBolt(tx, tz, opts = {}) {
    if (!this.evil) return;
    const bs = this.evil.bolts;
    const b = bs[this.evil.boltIdx++ % bs.length];
    const w = this.evil.waves[0];
    const ty = this.field.sample(tx, tz) + (opts.lift || 1.2);
    b.from.set(w.x + (Math.random() - 0.5) * 12, w.y - 6, w.z + (Math.random() - 0.5) * 8);
    b.to.set(tx, ty, tz);
    b.t = 0; b.dur = opts.dur || 0.95; b.arc = opts.arc || 14; b.big = opts.big || 1;
    b.on = true;
    b.sp.visible = true; b.halo.visible = true;
    b.sp.material.opacity = 1; b.halo.material.opacity = 0.85;
    b.sp.scale.setScalar(3.2 * b.big); b.halo.scale.setScalar(9 * b.big);
  }

  updateEvil(dt) {
    const e = this.evil;
    if (!e || !e.grp.visible) return;
    const t = this.time;
    for (const w of e.waves) {
      if (!w.wg.visible) continue;
      for (let i = 0; i < w.rings.length; i++) {
        const ph = (t * 0.35 + i * 0.33 + w.phase) % 1;
        const k = 0.55 + ph * 0.95;
        w.rings[i].scale.setScalar(k);
        w.rings[i].material.opacity = (1 - ph) * (0.55 + 0.25 * Math.sin(t * 3 + i));
        w.rings[i].rotation.z = t * (0.15 + i * 0.07) * (i % 2 ? -1 : 1);
      }
      w.core.material.opacity = 0.55 + 0.35 * Math.sin(t * 2.1 + w.phase);
      w.core.scale.setScalar(w.r0 * (1.15 + 0.12 * Math.sin(t * 2.7 + w.phase)));
      w.bolt.material.opacity = 0.45 + 0.35 * Math.abs(Math.sin(t * 3.4 + w.phase));
      w.bolt.scale.set(w.r0 * (0.6 + 0.2 * Math.sin(t * 4 + 1)), w.r0 * (1.3 + 0.4 * Math.sin(t * 2.3)), 1);
    }
    for (const s of e.sigils) {
      if (!s.sg.visible) continue;
      s.sg.rotation.z = t * 0.55;                     // (parent is rotated flat; z spins in the plane)
      s.spokes.rotation.z = -t * 0.9;
      s.lamp.intensity = 9 + 4 * Math.sin(t * 5 + s.x);
    }
    for (const m of e.march) {
      const idx = m.idx;
      if (!m.vis) {
        e.mDummy.position.set(m.x, -300, m.z); e.mDummy.scale.setScalar(0.0001); e.mDummy.rotation.set(0, 0, 0);
        e.mDummy.updateMatrix();
        e.robeIM.setMatrixAt(idx, e.mDummy.matrix); e.hoodIM.setMatrixAt(idx, e.mDummy.matrix); e.staffIM.setMatrixAt(idx, e.mDummy.matrix);
        e.auraPos[idx * 6 + 1] = -300; e.auraPos[idx * 6 + 4] = -300; e.eyePos[idx * 3 + 1] = -300;
        continue;
      }
      const ph = t * 2.2 + m.phase;
      const x = m.x + Math.sin(t * 0.7 + m.phase) * 0.5;
      const y = m.baseY + Math.abs(Math.sin(ph)) * 0.16;
      const sc = m.s * (1 + 0.03 * Math.sin(ph));
      e.mDummy.position.set(x, y, m.z);
      e.mDummy.rotation.set(0, m.yaw + Math.sin(t * 0.9 + m.phase) * 0.12, Math.sin(ph) * 0.035);
      e.mDummy.scale.set(sc, sc, sc);
      e.mDummy.updateMatrix();
      e.robeIM.setMatrixAt(idx, e.mDummy.matrix); e.hoodIM.setMatrixAt(idx, e.mDummy.matrix); e.staffIM.setMatrixAt(idx, e.mDummy.matrix);
      const p = 0.75 + 0.25 * Math.sin(t * 4.2 + m.phase);
      // aura behind the body, orb above the staff head
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      e.auraPos[idx * 6] = x - fx * 0.2; e.auraPos[idx * 6 + 1] = y + 1.25; e.auraPos[idx * 6 + 2] = m.z - fz * 0.2;
      e.auraPos[idx * 6 + 3] = x + Math.cos(m.yaw) * 0.56 * m.s; e.auraPos[idx * 6 + 4] = y + 2.62 * m.s + p * 0.08; e.auraPos[idx * 6 + 5] = m.z - Math.sin(m.yaw) * 0.56 * m.s;
      e.eyePos[idx * 3] = x + fx * 0.36; e.eyePos[idx * 3 + 1] = y + 1.82 * m.s; e.eyePos[idx * 3 + 2] = m.z + fz * 0.36;
    }
    e.robeIM.instanceMatrix.needsUpdate = true; e.hoodIM.instanceMatrix.needsUpdate = true; e.staffIM.instanceMatrix.needsUpdate = true;
    e.auraGeo.attributes.position.needsUpdate = true; e.eyeGeo.attributes.position.needsUpdate = true;
    e.auraPts.material.opacity = 0.78 + 0.18 * Math.sin(t * 4.2);
    e.eyePts.material.opacity = 0.72 + 0.26 * Math.abs(Math.sin(t * 3.1));
    // bolts flying out of the sky rift
    for (const b of e.bolts) {
      if (!b.on) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      const x = b.from.x + (b.to.x - b.from.x) * k;
      const z = b.from.z + (b.to.z - b.from.z) * k;
      const y = b.from.y + (b.to.y - b.from.y) * k + Math.sin(k * Math.PI) * b.arc;
      b.sp.position.set(x, y, z);
      b.halo.position.copy(b.sp.position);
      if (k >= 1) {
        b.on = false; b.sp.visible = false; b.halo.visible = false;
        if (this.game.spark && b.big > 1.2) this.game.spark(b.to.x, b.to.y + 0.4, b.to.z, 10, 1.2);
      } else {
        b.sp.material.opacity = 1 - Math.max(0, (k - 0.8) / 0.2);
        b.halo.material.opacity = 0.6 * (1 - Math.max(0, (k - 0.75) / 0.25));
      }
    }
  }

  // ---------------------------------------------------------------- the gates
  buildGates() {
    if (this.gates.length) return;
    const g = this.game;
    const stone = new THREE.MeshStandardMaterial({ color: 0x6a655b, roughness: 0.95, flatShading: true });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x6d2b24, roughness: 0.95, side: THREE.DoubleSide });
    const runeMat0 = 0x8a6a3a;
    for (let i = 0; i < GATE_KINDS.length; i++) {
      const kind = GATE_KINDS[i];
      const p = this.roadPoint(GATE_Z[i]);
      const prev = i === 0 ? this.roadPoint(GATE_Z[0] + 26) : this.roadPoint(GATE_Z[i - 1]);
      const yaw = Math.atan2(p.x - prev.x, p.z - prev.z);
      const y = this.field.sample(p.x, p.z);
      const grp = new THREE.Group();
      grp.position.set(p.x, y, p.z);
      grp.rotation.y = yaw;
      // two posts either side of the roadbed
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.26, 3.0, 8), stone);
        post.position.set(side * 2.8, 1.5, 0);
        post.castShadow = true;
        grp.add(post);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.6), stone);
        cap.position.set(side * 2.8, 3.1, 0);
        grp.add(cap);
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.5, 3, 4), cloth);
        banner.position.set(side * 2.8, 2.1, 0.16);
        banner.castShadow = true;
        grp.add(banner);
        grp.userData[side < 0 ? 'bannerL' : 'bannerR'] = banner;
      }
      // the rune ring over the road: dim until the lesson is learned
      const ringMat = new THREE.MeshBasicMaterial({
        color: runeMat0, transparent: true, opacity: 0.5, depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 6, 26), ringMat);
      ring.position.set(0, 2.55, 0);
      grp.add(ring);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 5, 20), ringMat);
      inner.position.set(0, 2.55, 0);
      grp.add(inner);
      // a lesson stone at the roadside, carved with the gate's number
      const stoneMark = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.22), stone);
      stoneMark.position.set(3.6, 0.45, 0.2);
      stoneMark.rotation.y = -0.4;
      grp.add(stoneMark);
      if (kind === 'jump') {
        // a broken wall with a gap to leap
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.7), stone);
          wall.position.set(side * 4.0, 0.75, 0);
          wall.castShadow = true;
          grp.add(wall);
        }
      }
      if (kind === 'slide') {
        // a fallen lintel at chest height: go under it low
        const beam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.42, 0.5), wood);
        beam.position.set(0, 1.32, 0);
        beam.castShadow = true;
        grp.add(beam);
        for (const side of [-1, 1]) {
          const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.3, 6), wood);
          brace.position.set(side * 3.0, 0.65, 0);
          grp.add(brace);
        }
      }
      this.group.add(grp);
      this.gates.push({ kind, x: p.x, z: p.z, y, yaw, grp, ring, ringMat, inner, done: false, warnAt: -99 });
    }
    this.group.visible = true;
  }

  // the King's Road at night: iron braziers on timber posts down the road from
  // the south gate to the palace, each with its own flame and a warm pool of
  // light on the paving
  buildRoadTorches() {
    if (this.torches) return;
    const tex = torchTexture();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.92 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.55, metalness: 0.6 });
    this.torches = [];
    const zs = [174, 154, 136, 112, 88, 66, 44, 30];
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      const p = this.roadPoint(z);
      const n = this.roadPoint(z + 2);
      const dx = n.x - p.x, dz = n.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      const side = i % 2 ? 1 : -1;
      const ox = p.x + (-dz / l) * 3.3 * side;
      const oz = p.z + (dx / l) * 3.3 * side;
      const y = this.field.sample(ox, oz);
      const grp = new THREE.Group();
      grp.position.set(ox, y, oz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.7, 7), wood);
      post.position.y = 1.35; post.castShadow = true; grp.add(post);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.34, 10), iron);
      bowl.position.y = 2.78; grp.add(bowl);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      sp.scale.setScalar(2.0); sp.position.y = 3.15; grp.add(sp);
      const light = new THREE.PointLight(0xff9a4a, 16, 22, 2);
      light.position.y = 3.1; grp.add(light);
      this.group.add(grp);
      this.torches.push({ sp, light, phase: i * 1.7, y: 3.15 });
    }
  }

  updateTorches(dt) {
    if (!this.torches) return;
    this.torchT += dt;
    const t = this.torchT;
    for (const L of this.torches) {
      const f = 0.86 + Math.sin(t * (7.3 + L.phase * 0.3) + L.phase) * 0.12 + Math.sin(t * 13.1 + L.phase) * 0.06;
      L.sp.scale.setScalar(2.0 * f);
      L.sp.position.y = L.y + Math.sin(t * 5.2 + L.phase) * 0.08;
      L.light.intensity = 16 * (0.82 + 0.18 * f);
    }
  }

  // once the prologue is over the gates stay as worn roadside stones
  dimGates() {
    for (const gate of this.gates) {
      gate.ringMat.color.setHex(0x6a5a40);
      gate.ringMat.opacity = 0.22;
    }
    for (const l of this.gateGlows || []) {
      if (l.parent) l.parent.remove(l);
    }
    this.gateGlows = [];
  }

  lightGate(g) {
    g.done = true;
    g.ringMat.color.setHex(0xffb066);
    g.ringMat.opacity = 1;
    const glow = new THREE.PointLight(0xff9a4a, 6, 12, 2);
    glow.position.set(g.x, g.y + 2.5, g.z);
    this.group.add(glow);
    this.gateGlows = this.gateGlows || [];
    this.gateGlows.push(glow);
  }

  updateGates(dt) {
    const g = this.game;
    if (!this.gates.length) return;
    const now = this.time;
    if (this.gateIndex < this.gates.length) {
      const gate = this.gates[this.gateIndex];
      const p = g.player.pos;
      const d = Math.hypot(p.x - gate.x, p.z - gate.z);
      if (d < 3.6) {
        let pass = false;
        if (gate.kind === 'walk') pass = true;
        else if (gate.kind === 'sprint') pass = g.player.speed > 5.4;
        else if (gate.kind === 'jump') pass = !g.player.onGround;
        else if (gate.kind === 'slide') pass = !!g.player.sliding;
        if (pass) {
          this.lightGate(gate);
          this.gateIndex++;
          sfx.chime && sfx.chime(1);
          g.ui.showToast(t(`prologue.gate.${gate.kind}`), t('prologue.gate.done'), 2200);
          this.syncStagePanel();
          if (this.gateIndex >= this.gates.length) {
            g.ui.hint(t('prologue.gate.allDone'), 4200);
            if (this.palace) this.palace.openGate();
          } else {
            const next = this.gates[this.gateIndex];
            g.ui.hint(t(`prologue.hint.${next.kind}`), 4600);
          }
        } else if (now - gate.warnAt > 2.6) {
          gate.warnAt = now;
          g.ui.hint(t(`prologue.gate.need${gate.kind[0].toUpperCase()}${gate.kind.slice(1)}`), 2400);
        }
      }
    }
    // a player who wanders around the gates still gets his audience: the 4x
    // palace opens its doors when he reaches the forecourt before the terrace
    if (this.palace) {
      const c = this.palace.court;
      const th = this.palace.throne;
      const p = g.player.pos;
      const atCourt = p.z < c.z && Math.abs(p.x - c.x) < c.hw;
      const atThrone = Math.hypot(p.x - th.x, p.z - th.z) < 26;
      if (atCourt || atThrone) {
        for (let i = this.gateIndex; i < this.gates.length; i++) this.lightGate(this.gates[i]);
        this.gateIndex = this.gates.length;
        this.palace.openGate();
        this.startStage2();
      }
    }
    // the gate rings turn slowly and the banners breathe
    for (const gate of this.gates) {
      gate.inner.rotation.z = this.time * 0.6;
      gate.ring.rotation.z = -this.time * 0.25;
    }
  }

  // ---------------------------------------------------------------- the stage panel
  syncStagePanel() {
    const g = this.game;
    const stage = this.stage;
    if (stage === 1) {
      g.ui.setStagePanel('prologue.title', 'prologue.stage1.name',
        [{ key: 'prologue.stage1.obj', done: this.gateIndex >= 4 }], `${this.gateIndex}/4`);
    } else if (stage === 2) {
      g.ui.setStagePanel('prologue.title', 'prologue.stage2.name', [{ key: 'prologue.stage2.obj', done: false }], '');
    } else if (stage === 3) {
      g.ui.setStagePanel('prologue.title', 'prologue.stage3.name', [
        { key: 'prologue.raid.obj1', done: this.fireKills >= 1 },
        { key: 'prologue.raid.obj2', done: this.meteorCast },
      ], '');
    } else if (stage === 4) {
      g.ui.setStagePanel('prologue.title', 'prologue.stage4.name', [{ key: 'prologue.stage4.obj', done: false }], '');
    } else {
      g.ui.hideStagePanel();
    }
  }

  // one camera move on the shared cutscene clock
  shot(from, to, look, lookTo, dur) {
    const cin = this.game.cinematic;
    const a = from.clone(), b = to.clone(), la = look.clone(), lb = lookTo.clone();
    cin.shot = {
      at(k) {
        return { pos: a.clone().lerp(b, k), look: la.clone().lerp(lb, k) };
      },
    };
    cin.duration = cin.elapsed + Math.max(0.2, dur);
  }

  // a camera that walks a curve of keyframes (positions and look targets), so a
  // shot can swing across a hall or drift down a window without a hard cut
  pathShot(keys, looks, dur, tension = 0.4) {
    const cin = this.game.cinematic;
    const path = new THREE.CatmullRomCurve3(
      keys.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', tension);
    const aim = new THREE.CatmullRomCurve3(
      looks.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', tension);
    cin.shot = { at: (k) => ({ pos: path.getPoint(k), look: aim.getPoint(k) }) };
    cin.duration = cin.elapsed + Math.max(0.2, dur);
  }

  // ---------------------------------------------------------------- stage 1
  startStage1() {
    const g = this.game;
    this.buildGates();
    this.buildRoadTorches();
    this.stage = 1;
    this.active = true;
    this.data.stage = 1;
    this.data.done = false;
    this.save();
    if (this.savedTod === null) {
      this.savedTod = g.timeOfDay;
      this.savedAutoTod = g.autoTod;
    }
    g.autoTod = false;
    g.timeOfDay = NIGHT_TIME;
    g.sky.setTimeOfDay(NIGHT_TIME);
    g.sky.tickFog(g.renderer);
    this.setEscapeActive(false);
    this.buildEvil();
    this.setEvilStage(1);
    if (this.village) this.village.extinguish();
    if (this.palace) this.palace.resetGate();
    this.setBandits(false);
    if (this.veil) this.veil.style.opacity = '0';
    for (const l of this.gateGlows || []) { if (l.parent) l.parent.remove(l); }
    this.gateGlows = [];
    for (const gate of this.gates) {
      gate.done = false;
      gate.ringMat.color.setHex(0x8a6a3a);
      gate.ringMat.opacity = 0.5;
    }
    this.gateIndex = 0;
    this.group.visible = true;

    const s = this.roadPoint(GATE_Z[0] + 30);
    const next = this.roadPoint(GATE_Z[0]);
    const face = this.faceTo(s.x, s.z, next.x, next.z);
    this.place(s.x, s.z, face);
    this.syncStagePanel();
    g.ui.setHero(null, null);

    // the road to the gate: a short pixel-art letterbox scene, then the first lesson
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    const finish = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      g.ui.hint(t('prologue.hint.move'), 6200);
    };
    cin.beginPixel('prologue_intro', { duration: 4.2, element: this.data.element, hint: t('cine.skip') });
    cin._finish = finish;
    // why he runs: the dark apostles and their black magic on the outer border,
    // and a city that can only be warned if the king hears it before it burns
    cin.caption(t('prologue.intro.caption'), t('prologue.intro.sub'));
    cin.cue(1.40, () => cin.caption(t('prologue.motive.caption'), t('prologue.motive.sub')));
    cin.cue(2.80, () => cin.caption(t('prologue.start.caption'), t('prologue.start.sub')));
    cin.cue(4.20, finish);
  }

  // ---------------------------------------------------------------- stage 2
  startStage2() {
    const g = this.game;
    if (this.stage >= 2 && this.busy) return;
    this.stage = 2;
    this.active = true;
    this.data.stage = 2;
    this.save();
    this.syncStagePanel();
    const th = this.palace ? this.palace.throne : { x: 46, z: -90 };
    const fl = this.palace ? this.palace.floorY : this.field.sample(th.x, th.z);
    // stand the mage at the foot of the dais on the palace's own floor (the 4x
    // hall floor stands a step above the ground the heightfield knows)
    const px = th.x, pz = th.z + 33;
    this.place(px, pz, this.faceTo(px, pz, th.x, th.z), this.palace ? fl : null);
    g.autoTod = false;
    g.timeOfDay = NIGHT_TIME;
    g.sky.setTimeOfDay(NIGHT_TIME);
    g.sky.tickFog(g.renderer);
    this.setEvilStage(2);
    g.ui.showPrompt(null);
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    const openModal = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      this.openHeroModal();
    };
    // the audience in pixel art: the whole hall to the king on his throne, then
    // out on the terrace over the village, then the slow push in to the king
    cin.beginPixel('prologue_audience', { duration: 14.4, element: this.element, hint: t('cine.skip') });
    cin._finish = openModal;
    const lines = ['prologue.king.line1', 'prologue.king.line2', 'prologue.king.line3', 'prologue.king.line4'];
    g.ui.setSpeaker(t('prologue.king.name'), t('prologue.king.title'));
    cin.caption(t(lines[0]), t('prologue.king.name'));
    for (let i = 1; i < lines.length; i++) cin.cue([0, 3.5, 7.1, 10.3][i], () => cin.caption(t(lines[i]), t('prologue.king.name')));
    cin.cue(14.4, openModal);
  }

  openHeroModal() {
    const g = this.game;
    this.busy = true;
    g.ui.openHeroModal({
      name: this.data.name || '',
      element: this.element,
      onConfirm: (name, el) => {
        this.busy = false;
        this.heroConfirmed = true;
        this.applyHero(name, el);
        this.startBlessing();
      },
    });
  }

  applyHero(name, el) {
    const g = this.game;
    this.data.name = (name || '').trim().slice(0);
    this.data.element = ELEMENT_TINT[el] !== undefined ? el : 'fire';
    this.data.stage = 2;
    this.save();
    this.applyElement(this.data.element);
    g.ui.setHero(this.heroName, t(`element.${this.data.element}`), ELEMENT_TINT[this.data.element]);
    g.ui.hint(t('prologue.saved', { name: this.heroName, el: t(`element.${this.data.element}`) }), 3600);
  }

  // the chosen element tints the ember: same fire, another colour of it
  applyElement(el) {
    this._elTint = ELEMENT_TINT[el] || ELEMENT_TINT.fire;
    applyElementTint(this.game, el);
  }

  startBlessing() {
    const g = this.game;
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    this.stage = 2;
    const goRaid = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      this.startStage3();
    };
    cin.beginPixel('prologue_blessing', { duration: 5.2, element: this.data.element, hint: t('cine.skip') });
    cin._finish = goRaid;
    cin.caption(t('prologue.king.bless1', { name: this.heroName }), t('prologue.king.name'));
    cin.cue(2.40, () => cin.caption(t('prologue.king.bless2', { name: this.heroName }), t('prologue.king.name')));
    cin.cue(5.20, goRaid);
  }

  // the terrace look shared by the audience and the raid: from the terrace's
  // west bay — south of the hall, west of the gatehouse, so the sight to the
  // village clears the great gate — over the low parapet down to the village
  terraceShot(cin, dur) {
    const village = this.palace && this.palace.villageView ? this.palace.villageView : PLACES.market;
    const vy = this.field.sample(village.x, village.z);
    const fl = this.palace ? this.palace.floorY : 0;
    const ax = this.palace ? this.palace.throne.x : 46;
    const cx = ax - 44;                      // 2 on the old axis: west of the gate
    this.pathShot(
      [[cx + 0.5, fl + 2.5, -4.2], [cx - 0.5, fl + 2.45, -8.6]],
      [[village.x + 2, vy + 1.2, village.z - 8], [village.x - 2, vy + 0.9, village.z - 2]],
      dur
    );
  }

  // ---------------------------------------------------------------- stage 3
  startStage3() {
    const g = this.game;
    this.stage = 3;
    this.active = true;
    this.data.stage = 3;
    this.save();
    this.syncStagePanel();
    this.clearRaiders();
    // the village stands whole again for the raid to take it down
    if (this.village) this.village.extinguish();
    this.fireKills = 0;
    this.meteorCast = false;
    this.wasDown = false;
    // the mage steps out into the palace's forecourt as the sky turns
    const yard = PLACES.palace;
    const ax = this.palace ? this.palace.throne.x : 46;
    const px = ax + 3, pz = 22;
    this.place(px, pz, this.faceTo(px, pz, PLACES.market.x, PLACES.market.z));
    g.timeOfDay = RAID_TIME;
    g.sky.setTimeOfDay(RAID_TIME);
    g.sky.tickFog(g.renderer);
    this.setEscapeActive(false);
    this.buildEvil();
    this.setEvilStage(3);
    if (this.veil) this.veil.style.opacity = '0.55';
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    let lit = 0;
    const igniteNext = (at = 1.4) => {
      if (!this.village) return;
      if (lit < this.village.houses.length) {
        this.village.ignite(lit, true);
        lit++;
        cin.cue(at + 0.34, () => igniteNext(at + 0.34));
      }
    };
    const finish = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      if (this.veil) this.veil.style.opacity = '0.34';
      this.spawnRaiders();
      g.ui.hint(t('prologue.raid.hint.fire'), 5600);
      this.syncStagePanel();
    };
    cin.beginPixel('prologue_raid', { duration: 10.6, element: this.data.element, hint: t('cine.skip') });
    cin._finish = () => {
      // a skip must still leave the village burning, its roofs down, the fight ready
      if (this.village) {
        this.village.igniteAll();
        this.village.collapseAll();
        this.village.alarm();
      }
      finish();
    };
    const mk = PLACES.market;
    cin.caption(t('prologue.raid.caption1'), t('prologue.stage3.name'));
    cin.cue(0.90, () => { if (this.veil) this.veil.style.opacity = '0.78'; });
    cin.cue(1.40, igniteNext);
    cin.cue(3.20, () => cin.caption(t('prologue.raid.caption2'), t('prologue.stage3.name')));
    cin.cue(4.30, () => {
      if (this.village) {
        this.village.alarm();
        const f = this.village.fell(1, { x: mk.x + 4, z: mk.z + 8 });
        if (f) g.spark(f.x, this.field.sample(f.x, f.z) + 1.2, f.z, 10, 1.2);
      }
    });
    cin.cue(5.60, () => cin.caption(t('prologue.raid.caption3'), t('prologue.stage3.name')));
    cin.cue(6.60, () => {
      if (this.village) this.village.fell(3);
    });
    cin.cue(7.80, () => cin.caption(t('prologue.raid.caption4'), t('prologue.stage3.name')));
    cin.cue(10.60, finish);
    // the dark bolts that start the fires: violet / crimson fire thrown out of the
    // sky rift over the roofs (both the 2D pixel scene and the 3D sky carry them)
    for (let i = 0; i < 10; i++) {
      cin.cue(0.90 + i * 0.62, () => {
        const a = Math.random() * Math.PI * 2;
        const x = mk.x + Math.cos(a) * (10 + Math.random() * 16);
        const z = mk.z + Math.sin(a) * (10 + Math.random() * 16);
        const y = this.field.sample(x, z);
        g.spark(x, y + 2.5, z, 12, 1.6);
        g.dust(x, y + 1.2, z, 3);
        this.fireEvilBolt(x, z, { dur: 0.85, arc: 12 + Math.random() * 8, big: 1.3 + Math.random() * 0.5 });
      });
    }
  }

  spawnRaiders() {
    const g = this.game;
    this.raiders = [];
    const ax = this.palace ? this.palace.throne.x : 46;
    for (let i = 0; i < RAIDERS.length; i++) {
      const o = RAIDERS[i];
      const x = ax + (i === 0 ? -9 : 9);
      const z = 29 + i * 2;
      const r = new Raider(this, x, z, { yaw: Math.PI });
      this.raiders.push(r);
    }
    g.ui.showToast(t('prologue.stage3.name'), t('prologue.raid.obj1'), 3200);
  }

  clearRaiders() {
    for (const r of this.raiders) {
      if (r.rig && r.rig.root.parent) r.rig.root.parent.remove(r.rig.root);
    }
    this.raiders = [];
  }

  get raidersLeft() { return this.raiders.filter((r) => !r.dead).length; }

  // where the sky's fire should fall in the raid lesson: on the warded apostles
  meteorTarget() {
    const warded = this.raiders.filter((r) => !r.dead && r.warded);
    const pool = warded.length ? warded : this.raiders.filter((r) => !r.dead);
    if (!pool.length) return null;
    let cx = 0, cz = 0;
    for (const r of pool) { cx += r.pos.x; cz += r.pos.z; }
    cx /= pool.length; cz /= pool.length;
    const p = this.game.player.pos;
    // never drop it further than the mage can see
    if (Math.hypot(cx - p.x, cz - p.z) > 34) {
      const k = 34 / Math.hypot(cx - p.x, cz - p.z);
      cx = p.x + (cx - p.x) * k;
      cz = p.z + (cz - p.z) * k;
    }
    return new THREE.Vector3(cx, this.field.sample(cx, cz), cz);
  }

  onWardHit(raider) {
    const g = this.game;
    g.spark(raider.pos.x, raider.pos.y + 1.4, raider.pos.z, 8, 1.1);
    if (this.time - this.wardWarnAt < 4) return;
    this.wardWarnAt = this.time;
    g.ui.hint(t('prologue.raid.hint.ward'), 4200);
  }

  // a fireball or meteor met a body: the first two fall to fire, the warded to the sky
  onProjectileHit(p) {
    if (!this.running || this.stage !== 3) return null;
    for (const r of this.raiders) {
      if (r.dead) continue;
      const cy = r.pos.y + 1.0;
      const dx = p.pos.x - r.pos.x, dy = p.pos.y - cy, dz = p.pos.z - r.pos.z;
      if (dx * dx + dy * dy + dz * dz < 2.4 * 2.4) {
        const killed = r.hurt(p.kind === 'meteor' ? 70 : 26, p.kind === 'meteor');
        if (killed) this.onRaiderDown(r, false);
        return new THREE.Vector3(r.pos.x, cy, r.pos.z);
      }
    }
    return null;
  }

  // the blast of a meteor: warded apostles are the only thing it can kill here
  blast(pos, big) {
    if (!this.running || this.stage !== 3) return;
    for (const r of this.raiders) {
      if (r.dead) continue;
      const d = Math.hypot(pos.x - r.pos.x, pos.z - r.pos.z);
      if (big && r.warded && d < 12) { r.die(); this.onRaiderDown(r, true); continue; }
      if (d < (big ? 6 : 3.2) && !r.warded) { if (r.hurt(big ? 45 : 22, big)) this.onRaiderDown(r, false); }
    }
  }

  onRaiderDown(r, bySky = false) {
    const g = this.game;
    if (!r._counted) {
      r._counted = true;
      g.coins += 6;
      g.ui.setPurse(g.coins, g.shards);
      if (!bySky) this.fireKills++;
    }
    g.hitstop = Math.max(g.hitstop, 0.1);
    if (g.camRig) g.camRig.addShake(0.32);
    sfx.kill();
    this.syncStagePanel();
    this.maybeAdvance();
  }

  onMeteorCast() {
    if (this.meteorCast) return;
    this.meteorCast = true;
    const g = this.game;
    g.ui.showToast(t('prologue.raid.meteorDone'), t('prologue.raid.obj2'), 2600);
    this.syncStagePanel();
  }

  maybeAdvance() {
    if (this.stage !== 3 || this.busy) return;
    const g = this.game;
    const left = this.raidersLeft;
    const ax = this.palace ? this.palace.throne.x : 46;
    if (left === 0 && this.fireKills < 1) {
      // never let the fireball lesson be missed
      const r = new Raider(this, ax + 4, 27, { yaw: Math.PI });
      this.raiders.push(r);
      g.ui.hint(t('prologue.raid.hint.fire'), 4200);
      return;
    }
    if (left === 0 && this.fireKills >= 1 && !this.meteorCast) {
      // the warded apostles step out of the smoke at the gatehouse: only the
      // sky's fire breaks them
      for (let i = 0; i < 3; i++) {
        const r = new Raider(this, ax - 10 + i * 10, 36 + i, { yaw: Math.PI, warded: true });
        this.raiders.push(r);
      }
      g.ui.showToast(t('prologue.raid.obj2'), t('prologue.raid.hint.ward'), 5200);
      g.ui.hint(t('prologue.raid.hint.meteor'), 6000);
      this.syncStagePanel();
      return;
    }
    if (left === 0 && this.fireKills >= 1 && this.meteorCast && this.raiders.every((r) => r.dead)) {
      this.startStage4();
    }
  }

  // ---------------------------------------------------------------- stage 4 set
  // v39: the escape forest — a winding path east of the palace gate, walled by
  // hundreds of trees and a line of invisible blockers, ending at one glowing
  // pillar of light that only a mage who reaches it can answer.
  buildEscapeForest() {
    if (this.escape) return;
    const T = THREE;
    const curve = new T.CatmullRomCurve3(ESCAPE_PATH.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'catmullrom', 0.35);
    const N = 84;
    const pts = [];
    let len = 0;
    for (let i = 0; i <= N; i++) {
      const p = curve.getPoint(i / N);
      const y = this.field.sample(p.x, p.z);
      if (i > 0) len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      pts.push({ x: p.x, z: p.z, y, s: len });
    }
    const distToPath = (x, z) => {
      let best = 1e9, bi = 0;
      for (let i = 0; i < pts.length - 1; i += 2) {
        const a = pts[i], b = pts[Math.min(pts.length - 1, i + 2)];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        let t2 = ((x - a.x) * dx + (z - a.z) * dz) / l2;
        t2 = Math.max(0, Math.min(1, t2));
        const qx = a.x + dx * t2, qz = a.z + dz * t2;
        const d = Math.hypot(x - qx, z - qz);
        if (d < best) { best = d; bi = i; }
      }
      return { d: best, i: bi };
    };

    const grp = new T.Group();
    grp.name = 'escapeForest';
    grp.visible = false;
    this.group.add(grp);

    // -- countless trees on three draw calls: instanced trunks + 3 cone tiers
    const rnd = mulberry32(0xE5C4F0);
    const trees = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      const tx = q.x - o.x, tz = q.z - o.z;
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      for (const side of [-1, 1]) {
        for (let r = 0; r < 5; r++) {
          const off = 6.1 + r * 2.2 + rnd() * 2.0;
          const along = (rnd() - 0.5) * 2.0;
          const x = p.x + nx * side * off + (tx / tl) * along;
          const z = p.z + nz * side * off + (tz / tl) * along;
          const inner = r === 0 ? 0.74 + rnd() * 0.34 : 0.85 + rnd() * 0.85;
          trees.push({ x, z, y: this.field.sample(x, z), s: inner, rot: rnd() * 6.28, tone: rnd() });
        }
      }
    }
    // the surrounding wood beyond the corridor walls
    let guard = 0;
    while (trees.length < 760 && guard++ < 5000) {
      const x = 26 + rnd() * 88, z = 30 + rnd() * 122;
      if (distToPath(x, z).d < 12.5) continue;
      if (x > 30 && x < 62 && z > 30 && z < 58) continue;
      if (Math.hypot(x - ESCAPE_GLOW.x, z - ESCAPE_GLOW.z) < 10.5) continue;
      trees.push({ x, z, y: this.field.sample(x, z), s: 0.7 + rnd() * 0.8, rot: rnd() * 6.28, tone: rnd() });
    }
    const n = trees.length;
    const dummy = new T.Object3D();
    const trunkGeo = new T.CylinderGeometry(0.20, 0.34, 3.8, 6);
    trunkGeo.translate(0, 1.9, 0);
    const trunkMat = new T.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.96 });
    const trunkIM = new T.InstancedMesh(trunkGeo, trunkMat, n);
    const coneGeo = new T.ConeGeometry(2.05, 4.6, 7);
    const folMat = new T.MeshStandardMaterial({ color: 0x1f4a2c, roughness: 0.98, flatShading: true });
    const folIM = new T.InstancedMesh(coneGeo, folMat, n * 3);
    folIM.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3 * 3), 3);
    const cA = new T.Color(), cB = new T.Color();
    for (let i = 0; i < n; i++) {
      const tr = trees[i];
      dummy.position.set(tr.x, tr.y - 0.15, tr.z);
      dummy.rotation.set(0, tr.rot, 0);
      dummy.scale.set(tr.s, tr.s, tr.s);
      dummy.updateMatrix();
      trunkIM.setMatrixAt(i, dummy.matrix);
      for (let L = 0; L < 3; L++) {
        dummy.position.set(tr.x, tr.y + (3.5 + L * 2.5) * tr.s, tr.z);
        dummy.rotation.set(0, tr.rot + L * 0.7, 0);
        dummy.scale.set(tr.s * (1.0 - L * 0.18), tr.s * (1.0 - L * 0.06), tr.s * (1.0 - L * 0.18));
        dummy.updateMatrix();
        folIM.setMatrixAt(i * 3 + L, dummy.matrix);
        cA.setHex(L === 0 ? 0x1a4026 : L === 1 ? 0x235434 : 0x2c6640);
        cB.setHex(0x122e1c);
        cA.lerp(cB, tr.tone * 0.5);
        folIM.setColorAt(i * 3 + L, cA);
      }
    }
    trunkIM.instanceMatrix.needsUpdate = true;
    folIM.instanceMatrix.needsUpdate = true;
    if (folIM.instanceColor) folIM.instanceColor.needsUpdate = true;
    const shadowsOn = !!(this.game.tier && this.game.tier.shadow) && this.game.tierName !== 'low' && this.game.tierName !== 'ultra';
    trunkIM.castShadow = shadowsOn; folIM.castShadow = shadowsOn;
    trunkIM.receiveShadow = true; folIM.receiveShadow = true;
    grp.add(trunkIM); grp.add(folIM);

    // -- the invisible wall: a continuous line of cylindrical blockers either
    // side of the corridor, a cap behind the start, and a ring around the
    // glowing clearing with one opening toward the path
    const blockers = [];
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      const tx = q.x - o.x, tz = q.z - o.z;
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      for (const side of [-1, 1]) {
        blockers.push({ x: p.x + nx * side * ESCAPE_WALL, z: p.z + nz * side * ESCAPE_WALL, r: 1.5, y0: p.y - 4, y1: p.y + 14 });
      }
    }
    {
      const a = pts[0], b = pts[2];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      for (let j = -3; j <= 3; j++) {
        blockers.push({ x: a.x - (tx / tl) * 2.0 + nx * j * 1.1, z: a.z - (tz / tl) * 2.0 + nz * j * 1.1, r: 1.4, y0: a.y - 4, y1: a.y + 14 });
      }
    }
    {
      const gx = ESCAPE_GLOW.x, gz = ESCAPE_GLOW.z, gr = 6.7;
      const app = pts[pts.length - 3];
      const adx = app.x - gx, adz = app.z - gz, al = Math.hypot(adx, adz) || 1;
      const gy0 = this.field.sample(gx, gz);
      for (let j = 0; j < 52; j++) {
        const a = (j / 52) * Math.PI * 2;
        const ux = Math.cos(a), uz = Math.sin(a);
        if ((ux * adx + uz * adz) / al > 0.62) continue;
        blockers.push({ x: gx + ux * gr, z: gz + uz * gr, r: 1.45, y0: gy0 - 4, y1: gy0 + 14 });
      }
    }

    // -- the glowing point: light pillar + ground rings + halo + motes + lamp
    const gx = ESCAPE_GLOW.x, gz = ESCAPE_GLOW.z, gy = this.field.sample(gx, gz);
    const glowGrp = new T.Group();
    glowGrp.position.set(gx, gy, gz);
    grp.add(glowGrp);
    const pillarCanvas = document.createElement('canvas');
    pillarCanvas.width = 16; pillarCanvas.height = 128;
    const pg = pillarCanvas.getContext('2d');
    const pgrad = pg.createLinearGradient(0, 128, 0, 0);
    pgrad.addColorStop(0, 'rgba(255,236,170,0.95)');
    pgrad.addColorStop(0.35, 'rgba(255,224,140,0.65)');
    pgrad.addColorStop(0.75, 'rgba(255,214,120,0.30)');
    pgrad.addColorStop(1, 'rgba(255,210,110,0)');
    pg.fillStyle = pgrad; pg.fillRect(0, 0, 16, 128);
    const pillarTex = new T.CanvasTexture(pillarCanvas);
    pillarTex.colorSpace = T.SRGBColorSpace;
    const pillar = new T.Mesh(new T.CylinderGeometry(1.15, 1.55, 24, 14, 1, true),
      new T.MeshBasicMaterial({ map: pillarTex, color: 0xffe9a8, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    pillar.position.y = 12;
    glowGrp.add(pillar);
    const pillar2 = pillar.clone();
    pillar2.material = pillar.material.clone(); pillar2.material.opacity = 0.45;
    pillar2.scale.set(0.55, 1.1, 0.55); pillar2.position.y = 13;
    glowGrp.add(pillar2);
    const ringMatA = new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide });
    const gRing1 = new T.Mesh(new T.TorusGeometry(3.3, 0.10, 6, 44), ringMatA); gRing1.rotation.x = -Math.PI / 2; gRing1.position.y = 0.15; glowGrp.add(gRing1);
    const gRing2 = new T.Mesh(new T.TorusGeometry(2.1, 0.07, 6, 36), ringMatA.clone()); gRing2.rotation.x = -Math.PI / 2; gRing2.position.y = 0.2; glowGrp.add(gRing2);
    const gRing3 = new T.Mesh(new T.TorusGeometry(4.4, 0.06, 6, 48), ringMatA.clone()); gRing3.rotation.x = -Math.PI / 2; gRing3.position.y = 0.12; glowGrp.add(gRing3);
    const goldTex = radialSprite([[0, 'rgba(255,252,232,1)'], [0.25, 'rgba(255,226,150,0.95)'], [0.6, 'rgba(255,180,80,0.42)'], [1, 'rgba(180,90,20,0)']]);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: goldTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.95, fog: false }));
    halo.scale.set(13, 13, 1); halo.position.y = 2.4; glowGrp.add(halo);
    const beam = new T.Sprite(new T.SpriteMaterial({ map: goldTex, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.85, fog: false }));
    beam.scale.set(5.5, 34, 1); beam.position.y = 15; glowGrp.add(beam);
    const lamp = new T.PointLight(0xffe2a0, 90, 52, 2);
    lamp.position.y = 5; glowGrp.add(lamp);
    const moteN = 46;
    const motePos = new Float32Array(moteN * 3);
    const rndM = mulberry32(909);
    const moteSeed = [];
    for (let i = 0; i < moteN; i++) {
      const a = rndM() * 6.28, r = rndM() * 3.2;
      moteSeed.push({ a, r, ph: rndM(), sp: 0.25 + rndM() * 0.45 });
      motePos[i * 3] = Math.cos(a) * r; motePos[i * 3 + 1] = rndM() * 9; motePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const moteGeo = new T.BufferGeometry();
    moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
    const motes = new T.Points(moteGeo, new T.PointsMaterial({ map: goldTex, color: 0xfff0c0, size: 0.62, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false }));
    glowGrp.add(motes);

    this.escape = {
      grp, pts, len, trees: n, treeList: trees, blockers, glowGrp, pillar, pillar2, halo, beam, lamp, motes, moteSeed, motePos, moteGeo,
      rings: [gRing1, gRing2, gRing3], distToPath,
      glow: { x: gx, z: gz, y: gy }, start: { x: pts[1].x, z: pts[1].z }, built: true,
    };
  }

  setEscapeActive(on) {
    if (on) this.buildEscapeForest();
    const p = this.game.player;
    const esc = this.escape;
    if (!esc) { this.escapeActive = false; return; }
    if (on) {
      if (!this._blBefore) this._blBefore = (p.blockers || []).slice();
      p.blockers = this._blBefore.concat(esc.blockers);
      esc.grp.visible = true;
    } else {
      if (this._blBefore) { p.blockers = this._blBefore; this._blBefore = null; }
      esc.grp.visible = false;
    }
    this.escapeActive = !!on;
  }

  updateEscape(dt) {
    const esc = this.escape;
    if (!esc || !esc.grp.visible) return;
    const t = this.time;
    const pulse = 0.82 + 0.18 * Math.sin(t * 2.6);
    esc.pillar.scale.set(pulse, 1, pulse);
    esc.pillar2.scale.set(0.5 + 0.1 * Math.sin(t * 3.3), 1.08, 0.5 + 0.1 * Math.sin(t * 3.3));
    esc.pillar.material.opacity = 0.78 + 0.18 * pulse;
    esc.halo.scale.setScalar(12.5 + pulse * 2.2);
    esc.beam.material.opacity = 0.6 + 0.3 * pulse;
    esc.lamp.intensity = 82 + 22 * pulse;
    esc.rings[0].rotation.z = t * 0.35; esc.rings[1].rotation.z = -t * 0.5; esc.rings[2].rotation.z = t * 0.22;
    esc.rings[1].material.opacity = 0.55 + 0.35 * pulse;
    esc.glowGrp.rotation.y = t * 0.08;
    const pos = esc.motePos;
    for (let i = 0; i < esc.moteSeed.length; i++) {
      const sd = esc.moteSeed[i];
      const ph = (t * sd.sp * 0.35 + sd.ph) % 1;
      pos[i * 3] = Math.cos(sd.a + t * 0.4) * (sd.r + ph * 1.2);
      pos[i * 3 + 1] = ph * 12;
      pos[i * 3 + 2] = Math.sin(sd.a + t * 0.4) * (sd.r + ph * 1.2);
    }
    esc.moteGeo.attributes.position.needsUpdate = true;
    // the sky still spits violet fire over the ruin of the capital behind him
    this.boltT -= dt;
    if (this.boltT <= 0 && this.escapeActive) {
      this.boltT = 0.8 + Math.random() * 0.7;
      const tx = 40 + (Math.random() - 0.5) * 34, tz = 14 + Math.random() * 44;
      this.fireEvilBolt(tx, tz, { dur: 1.1, arc: 12 + Math.random() * 6, big: 1.1 + Math.random() * 0.4 });
    }
    if (this.stage === 4 && this.active && !this.busy && !this.done) {
      const p = this.game.player.pos;
      const d = Math.hypot(p.x - esc.glow.x, p.z - esc.glow.z);
      if (d < 3.3) this.startEscapeCine();
    }
  }

  // ---------------------------------------------------------------- stage 4
  startStage4() {
    const g = this.game;
    this.stage = 4;
    this.active = true;
    this.data.stage = 4;
    this.save();
    this.syncStagePanel();
    this.clearRaiders();
    this.setBandits(false);
    // whatever still stood is down now: the escape looks back on burning wreckage
    if (this.village) {
      this.village.igniteAll();
      this.village.collapseAll();
    }
    // still the same black hour as the raid, so the escape is always at night
    g.autoTod = false;
    g.timeOfDay = RAID_TIME;
    g.sky.setTimeOfDay(RAID_TIME);
    g.sky.tickFog(g.renderer);
    this.buildEscapeForest();
    this.setEscapeActive(true);
    this.setEvilStage(4);
    if (this.palace) this.palace.openGate();
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    const arrive = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      const esc = this.escape;
      const p = esc ? esc.pts[1] : { x: ESCAPE_PATH[1][0], z: ESCAPE_PATH[1][1] };
      const q = esc ? esc.pts[4] : { x: ESCAPE_PATH[3][0], z: ESCAPE_PATH[3][1] };
      this.place(p.x, p.z, this.faceTo(p.x, p.z, q.x, q.z));
      if (this.veil) this.veil.style.opacity = '0';
      g.ui.hint(t('prologue.stage4.hint'), 5600);
      this.syncStagePanel();
    };
    cin.beginPixel('prologue_escape_intro', { duration: 6.0, element: this.data.element, hint: t('cine.skip') });
    cin._finish = () => { if (this.veil) this.veil.style.opacity = '0'; arrive(); };
    cin.caption(t('prologue.stage4.caption1'), t('prologue.stage4.name'));
    cin.cue(1.9, () => cin.caption(t('prologue.stage4.caption2'), t('prologue.stage4.name')));
    cin.cue(3.9, () => cin.caption(t('prologue.stage4.forest'), t('prologue.stage4.name')));
    cin.cue(5.7, arrive);
  }

  // the glowing point at the end of the forest path: the escape cutscene plays
  // in pixel art, and then the road leaves the prologue for the open world.
  startEscapeCine() {
    if (this.stage !== 4 || this.busy || this.done) return;
    const g = this.game;
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    const finish = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      this.finishPrologue();
    };
    cin.beginPixel('prologue_escape', { duration: 6.2, element: this.data.element, hint: t('cine.skip') });
    cin._finish = finish;
    cin.caption(t('prologue.escape.caption1'), t('prologue.stage4.name'));
    cin.cue(1.8, () => cin.caption(t('prologue.escape.caption2'), t('prologue.stage4.name')));
    cin.cue(3.6, () => cin.caption(t('prologue.escape.caption3'), t('prologue.stage4.name')));
    cin.cue(6.0, finish);
  }

  finishPrologue() {
    const g = this.game;
    this.data.done = true;
    this.data.stage = 5;
    this.save();
    this.stage = 5;
    this.active = false;
    this.busy = false;
    this.clearRaiders();
    // the village stays as it fell — burning wreckage — until the prologue page
    // hands over to the open world; a replay resets it in startStage1
    if (this.village) {
      this.village.igniteAll();
      this.village.collapseAll();
    }
    this.dimGates();
    if (this.veil) this.veil.style.opacity = '0';
    if (this.palace) this.palace.openGate();
    this.setEscapeActive(false);
    this.setEvilStage(5);
    this.setBandits(true);
    this.group.visible = true;
    g.ui.hideStagePanel();
    g.ui.setHero(this.heroName, t(`element.${this.element}`), ELEMENT_TINT[this.element]);
    g.timeOfDay = 0.55;
    g.sky.setTimeOfDay(g.timeOfDay);
    if (this.savedAutoTod === true) g.autoTod = true;
    this.placeAtCamp();
    g.ui.veil(false);
    g.ui.showToast(t('prologue.done.toast'), t('prologue.done.sub'), 5200);
    g.ui.hint(t('prologue.done.hint'), 7000);
    if (g.quests) g.onQuestChange(g.quests.snapshot());
    // the prologue page hands over to the open world: the record is saved, and
    // the browser walks out of the burning gate onto index.html
    if (PROLOGUE_PAGE && !this.leaving) {
      this.leaving = true;
      setTimeout(() => { try { location.href = INDEX_URL + '?fromPrologue=1'; } catch (e) { /* ignore */ } }, 3000);
    }
  }

  placeAtCamp() {
    const face = this.faceTo(CAMP.x, CAMP.z, PLACES.camp.x, PLACES.camp.z);
    this.place(CAMP.x, CAMP.z, face);
    this.game.camRig.yaw = face + Math.PI;
  }

  // a finished save drops the mage at the camp with chapter one live
  beginChapter() {
    this.stage = 5;
    this.active = false;
    this.group.visible = true;
    this.setBandits(true);
    if (this.village) this.village.extinguish();
    this.game.ui.setHero(this.heroName, t(`element.${this.element}`), ELEMENT_TINT[this.element]);
    this.applyElement(this.element);
    this.placeAtCamp();
    this.game.ui.hideStagePanel();
  }

  // ---------------------------------------------------------------- entry
  // called once the title wake has handed the world over
  onPlayStart() {
    if (!this.palace || !this.village) return;
    if (this.data.done) { this.beginChapter(); return; }
    const st = this.data.stage || 0;
    if (st >= 4) { this.stage = 4; this.active = true; this.startStage4(); return; }
    if (st === 3) { this.stage = 3; this.active = true; this.startStage3(); return; }
    if (st === 2) { this.stage = 2; this.active = true; this.startStage2(); return; }
    this.startStage1();
  }

  restart() {
    const g = this.game;
    this.data = { v: 1, done: false, stage: 0, name: '', element: 'fire' };
    this.save();
    this.stage = 0;
    this.active = true;
    this.leaving = false;
    this.clearRaiders();
    this.heroConfirmed = false;
    this.setEscapeActive(false);
    this.setEvilStage(1);
    g.ui.setHero(null, null);
    g.ui.hint(t('prologue.replay.done'), 3600);
    this.startStage1();
    if (g.input) g.input.enabled = true;
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    this.time += dt;
    const g = this.game;
    this.updateTorches(dt);
    this.updateEvil(dt);
    this.updateEscape(dt);
    if (g.cinematic && g.cinematic.active) return;
    if (!this.active || this.done) return;
    if (this.busy) return;
    if (this.stage === 1) this.updateGates(dt);
    else if (this.stage === 3) this.updateRaid(dt);
  }

  updateRaid(dt) {
    const g = this.game;
    const p = g.player;
    for (const r of this.raiders) r.update(dt, p);
    // the sky keeps spitting violet fire over the burning village
    this.boltT -= dt;
    if (this.boltT <= 0) {
      this.boltT = 0.55 + Math.random() * 0.5;
      const ax = this.palace ? this.palace.throne.x : 46;
      const tx = ax + (Math.random() - 0.5) * 46, tz = 16 + Math.random() * 34;
      this.fireEvilBolt(tx, tz, { dur: 1.1, arc: 10 + Math.random() * 8, big: 1 + Math.random() * 0.5 });
    }
    if (g.playerDown) {
      this.wasDown = true;
    } else if (this.wasDown) {
      this.wasDown = false;
      g.hp = g.hpMax;
      g.ui.setHp(g.hp, g.hpMax);
      this.place((this.palace ? this.palace.throne.x : 46) + 7, 24, Math.PI);
      g.ui.hint(t('prologue.raid.down'), 3600);
    }
  }

  // how many of the stage-3 lessons are in
  raidState() {
    return {
      fireKills: this.fireKills,
      meteorCast: this.meteorCast,
      left: this.raidersLeft,
      warded: this.raiders.filter((r) => r.warded && !r.dead).length,
    };
  }

  snapshot() {
    return {
      stage: this.stage,
      done: this.done,
      active: this.active,
      busy: this.busy,
      gate: this.gateIndex,
      gates: this.gates.map((g) => ({ kind: g.kind, done: g.done, x: +g.x.toFixed(1), z: +g.z.toFixed(1) })),
      name: this.data.name,
      element: this.data.element,
      hero: this.heroName,
      raid: this.raidState(),
      villageBurning: this.village ? this.village.burning : 0,
      villageCollapsed: this.village ? this.village.collapsedCount : 0,
      villageCollapsing: this.village ? this.village.collapsingCount : 0,
      nightMix: +(this.game.sky ? this.game.sky.nightMix || 0 : 0).toFixed(2),
      tod: +(+this.game.timeOfDay).toFixed(3),
      leaving: !!this.leaving,
      modal: !!(document.getElementById('heroModal') && !document.getElementById('heroModal').classList.contains('hidden')),
      pixel: this.game.cinematic && this.game.cinematic.pixel ? this.game.cinematic.pixel.snapshot() : null,
      evilVisible: !!(this.evil && this.evil.grp.visible),
      evil: this.evil ? {
        waves: this.evil.waves.filter((w) => w.wg.visible).length,
        sigils: this.evil.sigils.filter((s) => s.sg.visible).length,
        marchers: this.evil.march.filter((m) => m.vis).length,
        bolts: this.evil.bolts.filter((b) => b.on).length,
      } : null,
      escape: this.escape ? {
        active: this.escapeActive, trees: this.escape.trees, blockers: this.escape.blockers.length,
        pathLen: +this.escape.len.toFixed(1), glow: this.escape.glow,
        dist: +(Math.hypot(this.game.player.pos.x - this.escape.glow.x, this.game.player.pos.z - this.escape.glow.z)).toFixed(2),
        pathDist: +this.escape.distToPath(this.game.player.pos.x, this.game.player.pos.z).d.toFixed(2),
      } : null,
      pos: g_playerPos(this.game),
    };
  }
}

function g_playerPos(game) {
  const p = game.player && game.player.pos;
  return p ? p.toArray().map((v) => +v.toFixed(1)) : null;
}
