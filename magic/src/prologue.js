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

const STORE = 'aetheria.prologue';
const GATE_KINDS = ['walk', 'sprint', 'jump', 'slide'];
const GATE_Z = [120, 96, 74, 52];
const CAMP = { x: 24, z: 74 };
// The prologue is played at night: the moon over the King's Road, the palace
// windows and torches burning against the dark, and — when the raid comes —
// the village fires lighting the sky from below.
const NIGHT_TIME = 0.88;          // deep night on the road to the palace (21:07)
const RAID_TIME = 0.94;           // the raid: the blackest hour, under the blood-red veil
const RAIDERS = [
  { x: 12, z: 66 }, { x: 30, z: 62 },
];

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
        color: 0x4a1e6a, transparent: true, opacity: this.warded ? 0.16 : 0.0,
        side: THREE.BackSide, depthWrite: false,
      }));
    aura.position.y = 1.0;
    rig.root.add(aura);
    this.aura = aura;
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
      sp.scale.setScalar(1.7); sp.position.y = 3.15; grp.add(sp);
      const light = new THREE.PointLight(0xff9a4a, 10, 18, 2);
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
      L.sp.scale.setScalar(1.7 * f);
      L.sp.position.y = L.y + Math.sin(t * 5.2 + L.phase) * 0.08;
      L.light.intensity = 11 * (0.82 + 0.18 * f);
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

    // the road to the gate: a short letterbox scene, then the first lesson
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
    cin.begin({ hint: t('cine.skip') });
    cin._finish = finish;
    const sq = 1;
    const p = g.player.pos;
    const ground = this.field.sample(p.x, p.z);
    const dx = Math.sin(face), dz = Math.cos(face);
    const fx = p.x - dx * 11, fz = p.z - dz * 11;
    const tx = p.x - dx * 5.5, tz = p.z - dz * 5.5;
    const from = v3(fx, Math.max(ground + 5.4, this.field.sample(fx, fz) + 3.4), fz);
    const to = v3(tx, Math.max(ground + 3.4, this.field.sample(tx, tz) + 2.6), tz);
    const look = v3(p.x + dx * 16, this.field.sample(p.x + dx * 16, p.z + dz * 16) + 2.0, p.z + dz * 16);
    const lookTo = v3(p.x + dx * 30, this.field.sample(p.x + dx * 30, p.z + dz * 30) + 2.4, p.z + dz * 30);
    this.shot(from, to, look, lookTo, 3.95);
    // why he runs: dark apostles and black magic seen on the outer border, and
    // a city that can only be warned if the king hears it before it burns
    cin.caption(t('prologue.intro.caption'), t('prologue.intro.sub'));
    cin.cue(1.25, () => cin.caption(t('prologue.motive.caption'), t('prologue.motive.sub')));
    cin.cue(2.65, () => cin.caption(t('prologue.start.caption'), t('prologue.start.sub')));
    cin.cue(3.95, finish);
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
    cin.begin({ hint: t('cine.skip') });
    cin._finish = openModal;
    const kingLook = this.palace ? this.palace.kingAnchor.clone() : v3(th.x, fl + 10.5, th.z);
    const face = v3(kingLook.x, kingLook.y - 0.1, kingLook.z);
    // The audience is three looks on the same beat inside the 4x hall: down the
    // whole length of the hall to the king on his throne, then out on the terrace
    // over the balustrade to the village far below, then the slow push in to the
    // king's own face (the king and the mage keep their normal size).
    this.pathShot(
      [[th.x + 11.0, fl + 3.0, th.z + 56], [th.x + 9.0, fl + 3.2, th.z + 49]],
      [[th.x + 0.5, kingLook.y - 1.0, th.z], [th.x + 0.3, kingLook.y - 1.2, th.z]],
      3.4
    );
    const village = this.palace && this.palace.villageView ? this.palace.villageView : PLACES.market;
    const vy = this.field.sample(village.x, village.z);
    // the terrace look: from the terrace down through the great gate arch (the
    // only opening the 60 m gatehouse leaves) to the village far below it
    cin.cue(3.4, () => {
      this.terraceShot(cin, 3.6);
    });
    cin.cue(7.0, () => {
      this.pathShot(
        [[th.x + 7.0, kingLook.y + 1.6, th.z + 13], [th.x + 3.2, kingLook.y + 0.45, th.z + 9.0]],
        [[th.x + 0.3, kingLook.y - 0.5, th.z], [th.x, kingLook.y - 0.15, th.z]],
        7.2
      );
    });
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
    cin.begin({ hint: t('cine.skip') });
    cin._finish = goRaid;
    const th = this.palace ? this.palace.throne : { x: 46, z: -90 };
    const kingLook = this.palace ? this.palace.kingAnchor.clone() : v3(th.x, this.field.sample(th.x, th.z) + 10.5, th.z);
    this.shot(
      v3(th.x + 5.2, kingLook.y + 0.9, th.z + 9.6), v3(th.x + 3.0, kingLook.y + 0.4, th.z + 6.4),
      v3(kingLook.x - 0.1, kingLook.y - 0.5, kingLook.z), v3(kingLook.x, kingLook.y - 0.2, kingLook.z),
      5.2
    );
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
    cin.begin({ hint: t('cine.skip') });
    cin._finish = () => {
      // a skip must still leave the village burning, its roofs down, the fight ready
      if (this.village) {
        this.village.igniteAll();
        this.village.collapseAll();
        this.village.alarm();
      }
      finish();
    };
    const gy = this.field.sample(px, pz);
    const mk = PLACES.market;
    const mkY = this.field.sample(mk.x, mk.z);
    // the first look is from the terrace of the 4x palace: over the balustrade
    // the village below catches fire while the king's palace still stands
    this.terraceShot(cin, 5.2);
    cin.cue(5.2, () => {
      // out over the square: the thatched roofs tilt and come down one after
      // another, the wreckage glowing below the 4x palace standing lit on the
      // hill behind the roofs — its towers and windows kept in the frame
      const c1x = mk.x + 17, c1z = mk.z + 42, c2x = mk.x + 11, c2z = mk.z + 32;
      const y1 = Math.max(mkY + 13.5, this.field.sample(c1x, c1z) + 6.5);
      const y2 = Math.max(mkY + 10.6, this.field.sample(c2x, c2z) + 5.0);
      this.pathShot(
        [[c1x, y1, c1z], [c2x, y2, c2z]],
        [[mk.x + 5, mkY + 16.5, mk.z - 20], [mk.x + 6, mkY + 18.5, mk.z - 26]],
        6.6
      );
    });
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
    // the dark bolts that start the fires: embers thrown over the roofs
    for (let i = 0; i < 10; i++) {
      cin.cue(0.90 + i * 0.62, () => {
        const a = Math.random() * Math.PI * 2;
        const x = mk.x + Math.cos(a) * (10 + Math.random() * 16);
        const z = mk.z + Math.sin(a) * (10 + Math.random() * 16);
        const y = this.field.sample(x, z);
        g.spark(x, y + 2.5, z, 12, 1.6);
        g.dust(x, y + 1.2, z, 3);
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

  // ---------------------------------------------------------------- stage 4
  startStage4() {
    const g = this.game;
    this.stage = 4;
    this.data.stage = 4;
    this.save();
    this.syncStagePanel();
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
    const cin = g.cinematic;
    this.busy = true;
    this.sceneDone = false;
    const arrive = () => {
      if (this.sceneDone) return;
      this.sceneDone = true;
      this.busy = false;
      cin.end();
      this.finishPrologue();
    };
    cin.begin({ hint: t('cine.skip') });
    cin._finish = () => {
      if (this.veil) this.veil.style.opacity = '0';
      arrive();
    };
    const yard = PLACES.palace;
    const gy = this.field.sample(yard.x, yard.z);
    const th4 = this.palace ? this.palace.throne : { x: 46, z: -90 };
    const fl4 = this.palace ? this.palace.floorY : gy;
    // the 4x palace from outside — its towers, its lit windows and the torchlit
    // gatehouse pulling back from the road away (the camera keeps the whole
    // 112 m facade and its 115 m spires in the frame)
    const ax4 = th4.x;
    if (this.palace) this.palace.openGate();
    const from = v3(ax4 + 80, fl4 + 31, 104);
    const to = v3(ax4 + 62, fl4 + 37, 134);
    const look = v3(ax4 + 8, fl4 + 44, -38);
    const lookTo = v3(ax4 + 8, fl4 + 36, -38);
    this.shot(from, to, look, lookTo, 11.0);
    cin.caption(t('prologue.stage4.caption1'), t('prologue.stage4.name'));
    cin.cue(3.20, () => cin.caption(t('prologue.stage4.caption2'), t('prologue.stage4.name')));
    cin.cue(6.60, () => cin.caption(t('prologue.stage4.caption3'), t('prologue.stage4.name')));
    cin.cue(8.60, () => { if (this.veil) this.veil.style.opacity = '0'; g.ui.veil(true); });
    cin.cue(9.80, arrive);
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
    this.clearRaiders();
    this.heroConfirmed = false;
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
      pos: g_playerPos(this.game),
    };
  }
}

function g_playerPos(game) {
  const p = game.player && game.player.pos;
  return p ? p.toArray().map((v) => +v.toFixed(1)) : null;
}
