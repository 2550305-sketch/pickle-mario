// The bow: the keeper's own answer to a hidden gem.
//
// He asked for it in so many words — the gem is small somewhere in the land, and
// you have to fit it to an arrow and shoot it ("보석 같은 걸 활에 꽂고 던져야").
// So the mage carries a bow beside his staff: T draws or stows it, the right
// button holds the aim (a narrowed eye, a ring and the true arc of the arrow on
// screen), and the left button looses it. On a phone the bow button stows it and
// the fire button looses it at the centre of the view.
//
// The arrows are real: they fly with gravity, the dotted arc is the same
// integration the arrow itself will follow, and a gem, a beast's hide or the
// ground ends the flight.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './noise.js';
import { sfx } from './sfx.js';
import { t } from './i18n.js';
import { applyPbr } from './pbrtex.js';

const GRAV = 3.4;            // an arrow falls slower than a stone — it is fletched
const SPEED = 62;            // metres a second, before the legendary bow
const MAX_ARROWS = 6;
let ARROW_PARTS = null;      // one shared set of arrow geometry and materials
const ARROW_FWD = new THREE.Vector3(0, 0, -1);

function glowTexture(size = 96) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Bow {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.camera = game.camera;
    this.player = game.player;
    this.field = game.field;
    this.relics = game.relics;
    this.beasts = game.beasts;

    this.unlocked = false;      // Asel hands it over on the first talk (quests.bow)
    this.equipped = false;
    this.aimHeld = false;
    this.aim = 0;             // 0..1, damped
    this.draw = 0;            // the string being pulled
    this.shotAt = -9;
    this.arrows = [];
    this.time = 0;
    this.onEquip = null;
    this.onShoot = null;
    this.onHit = null;
    this.onRelic = null;
    this.onGround = null;
    this.onBeast = null;
    this.lastShot = null;

    this.root = new THREE.Group();
    this.root.name = 'bowLayer';
    this.scene.add(this.root);

    this.buildViewModel();
    this.buildThirdPerson();
    this.buildPreview();
    this.buildReticle();
  }

  // ------------------------------------------------------------- the shapes
  bowShape(scale = 1) {
    const g = new THREE.Group();
    const wood = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.75, metalness: 0.06 }), 'wood', { rx: 3, ry: 1, normal: 1.0 });
    const gold = applyPbr(new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.35, metalness: 0.8 }), 'metal', { normal: 0.7 });
    const leather = applyPbr(new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.8 }), 'leather');
    const string = new THREE.MeshBasicMaterial({ color: 0xe8dcc0, transparent: true, opacity: 0.85 });
    // the limbs: two curved arms making a shallow C
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.52, 0),
      new THREE.Vector3(0.055, 0.30, 0),
      new THREE.Vector3(0.075, 0.02, 0),
      new THREE.Vector3(0.055, -0.30, 0),
      new THREE.Vector3(0, -0.52, 0),
    ]);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.0145, 8, false), wood);
    g.add(limb);
    // M7 detail: a leather-wrapped grip with brass collars and limb bindings
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.004, 5, 12), leather);
      band.position.set(0.075 - i * 0.002, -0.048 + i * 0.032, 0);
      band.rotation.y = Math.PI / 2;
      g.add(band);
    }
    for (const s of [-1, 1]) {
      for (const yy of [0.16, 0.34]) {
        const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.0152, 0.0032, 5, 12), gold);
        wrap.position.set(0.058 + (yy > 0.2 ? 0.008 : 0.012), yy * s, 0);
        wrap.rotation.x = Math.PI / 2;
        wrap.rotation.z = Math.PI / 2;
        g.add(wrap);
      }
    }
    // the grip
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.15, 8), gold);
    grip.position.set(0.073, 0, 0);
    grip.rotation.z = Math.PI / 2;
    g.add(grip);
    // the nock plates at the limb tips
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 6), gold);
      tip.position.set(0, s * 0.535, 0);
      tip.rotation.z = s > 0 ? Math.PI : 0;
      g.add(tip);
    }
    // the string, pulled in the middle: three points from tip to tip
    const sg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.535, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.535, 0),
    ]);
    const str = new THREE.Line(sg, string);
    g.add(str);
    g.userData.string = str;
    g.userData.wood = wood;
    g.scale.setScalar(scale);
    return g;
  }

  // in the first person: held out to the left of the eye, string hand at the cheek
  buildViewModel() {
    const vm = new THREE.Group();
    vm.visible = false;
    this.camera.add(vm);
    this.vm = vm;
    const bow = this.bowShape(1.0);
    // the bow stands across the view, canted a little, its belly toward the eye
    bow.position.set(-0.16, -0.14, -0.55);
    bow.rotation.set(0.10, -0.32, -0.14);
    vm.add(bow);
    this.vmBow = bow;

    // the arrow nocked on the string, pointing into the view
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.72, 6),
      applyPbr(new THREE.MeshStandardMaterial({ color: 0xb39362, roughness: 0.8 }), 'wood'));
    shaft.rotation.x = Math.PI / 2;
    arrow.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.06, 6),
      applyPbr(new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.3, metalness: 0.85 }), 'metal', { normal: 0.8 }));
    head.rotation.x = -Math.PI / 2;
    head.position.z = -0.39;
    arrow.add(head);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.10),
        new THREE.MeshBasicMaterial({ color: 0xd8c8a8, side: THREE.DoubleSide }));
      f.position.z = 0.30;
      f.rotation.z = (i / 3) * Math.PI * 2;
      f.rotation.y = Math.PI / 2;
      arrow.add(f);
    }
    arrow.position.set(-0.16, -0.11, -0.62);
    arrow.rotation.y = -0.32;
    vm.add(arrow);
    this.vmArrow = arrow;

    // the drawing hand at the cheek, riding the string
    this.vmHand = this.makeHand();
    this.vmHand.position.set(-0.16, -0.11, -0.50);
    vm.add(this.vmHand);
  }

  makeHand() {
    const M = this.player.rig.materials;
    const h = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), M.skinMat);
    palm.scale.set(0.020, 0.030, 0.016);
    h.add(palm);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.026, 3, 6), M.skinMat);
      f.rotation.z = Math.PI / 2;
      f.position.set(-0.012, 0.016 - i * 0.012, 0.014);
      h.add(f);
    }
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.032, 0.06, 10), M.leatherMat);
    cuff.position.set(0.006, -0.05, -0.004);
    cuff.rotation.x = 1.1;
    h.add(cuff);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.30, 12, 1, true), M.clothMat);
    sleeve.position.set(0.02, -0.14, -0.06);
    sleeve.rotation.set(1.15, 0, -0.1);
    h.add(sleeve);
    return h;
  }

  // in the third person: the bow rides the left hand, the staff goes to the back
  buildThirdPerson() {
    const bow = this.bowShape(1.15);
    bow.visible = false;
    // in the hand the limbs lie in the plane of the aim: turn it on edge
    bow.rotation.set(0, Math.PI / 2, 0);
    bow.position.set(0, -0.02, 0.02);
    this.player.rig.armL.wrist.add(bow);
    this.tpBow = bow;
    // a quiver on the belt, so the choice reads from behind too
    const q = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.42, 10),
      applyPbr(new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 }), 'leather'));
    tube.rotation.z = 0.35;
    q.add(tube);
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4),
        new THREE.MeshStandardMaterial({ color: 0xa98a5a, roughness: 0.8 }));
      a.position.set(-0.05 + i * 0.05, 0.10, 0.02 * i);
      a.rotation.z = 0.35;
      q.add(a);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.09),
        new THREE.MeshBasicMaterial({ color: 0xd8c8a8, side: THREE.DoubleSide }));
      f.position.set(-0.13 + i * 0.03, 0.30, 0.02 * i);
      q.add(f);
    }
    q.position.set(-0.26, 0.06, -0.12);
    this.player.rig.hips.add(q);
    this.quiver = q;
    this.quiver.visible = false;
  }

  // the true arc: the very integration the arrow will run, drawn as light
  buildPreview() {
    const N = 26;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const m = new THREE.PointsMaterial({
      color: 0xffe0b0, size: 0.11, transparent: true, opacity: 0.7,
      depthWrite: false, blending: THREE.AdditiveBlending,
      map: glowTexture(), sizeAttenuation: true,
    });
    this.preview = new THREE.Points(geo, m);
    this.preview.frustumCulled = false;
    this.preview.visible = false;
    this.root.add(this.preview);
    // the ring where the arrow would land
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 5, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.75, depthWrite: false }));
    ring.visible = false;
    this.root.add(ring);
    this.landRing = ring;
  }

  buildReticle() {
    let el = document.getElementById('bowReticle');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bowReticle';
      el.innerHTML = '<i class="r"></i><i class="d"></i><i class="t"></i><i class="b"></i><i class="l"></i>';
      document.body.appendChild(el);
    }
    this.reticle = el;
  }

  // ------------------------------------------------------------ the weapon
  toggle(on) {
    const next = on === undefined ? !this.equipped : !!on;
    if (next === this.equipped) return this.equipped;
    // the bow is a gift of the story: before Asel gives it, the key and the button do nothing
    if (next && !this.unlocked) {
      if (this.game.ui && this.game.ui.hint) this.game.ui.hint(t('bow.locked'), 3200);
      return false;
    }
    this.equipped = next;
    this.player.staff.visible = !next;
    this.player.handLight.visible = !next;
    this.tpBow.visible = next;
    this.quiver.visible = next;
    if (this.game.fpHands) this.game.fpHands.pivot.visible = !next;
    this.reticle.classList.toggle('hidden', !next);
    if (this.game.ui) {
      this.game.ui.setBowState(next);
      this.game.ui.hint(t('bow.' + (next ? 'equip' : 'stow')), 2400);
    }
    sfx.bowReady();
    if (this.onEquip) this.onEquip(next);
    return next;
  }

  camRigThird() {
    const rig = this.game.camRig;
    return !!rig && rig.modeBlend < 0.5;
  }

  // ---------------------------------------------------------------- firing
  eye(out = new THREE.Vector3()) {
    if (this.game.camRig && this.game.camRig.modeBlend > 0.5) return this.camera.position.clone();
    return this.player.headWorld(out);
  }

  spawnPoint(out = new THREE.Vector3()) {
    if (this.game.camRig && this.game.camRig.modeBlend > 0.5) {
      // from the bow in the hand on screen, a hand's width right of the eye
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      return out.copy(this.camera.position).addScaledVector(right, 0.13).addScaledVector(fwd, 0.45);
    }
    // the bow is in the left hand: the arrow leaves it, not the staff hand
    return this.player.rig.armL.wrist.getWorldPosition(out);
  }

  // the floor an arrow meets: the land, or the cavern's own rock under it
  groundAt(x, z) {
    const cave = this.game.cave;
    if (cave && cave.inside) {
      const o = cave.groundOverride(x, z);
      if (typeof o === 'number') return o;
    }
    return this.field.sample(x, z);
  }

  // what the crosshair itself is on, walking the eye's ray out
  rayTarget(out = new THREE.Vector3(), maxD = 140) {
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const p = this.camera.position.clone();
    const step = 1.0;
    let prev = p.clone();
    for (let i = 0; i < maxD; i++) {
      prev.copy(p);
      p.addScaledVector(fwd, step);
      if (this.relics) {
        const r = this.relics.tryHit(prev, p);
        if (r) return out.copy(p);
      }
      const b = this.beastHit(prev, p);
      if (b) return out.copy(p);
      if (this.game && this.game.bosses && this.game.bosses.arrowHit) {
        if (this.game.bosses.onProjectileHit && this.game.bosses.onProjectileHit({ _prev: prev, pos: p })) return out.copy(p);
      }
      const gy = this.groundAt(p.x, p.z);
      if (p.y <= gy) {
        // the crossing point of the last metre, so the marker sits on the ground
        const t = (prev.y - gy) / Math.max(0.0001, prev.y - p.y);
        return out.copy(prev).lerp(p, clamp(t, 0, 1));
      }
    }
    return out.copy(p);
  }

  // the one ray both the preview and the arrow use: from the hand to what the
  // crosshair covers, lifted by the drop over that distance
  aimRay(from = new THREE.Vector3(), dir = new THREE.Vector3()) {
    this.spawnPoint(from);
    const v = SPEED * (this.relics ? this.relics.bowBonus : 1) * (this.extraSpeed || 1);
    const target = this.rayTarget(new THREE.Vector3());
    dir.copy(target).sub(from);
    const dist = Math.max(0.4, dir.length());
    dir.normalize();
    const t = dist / v;
    dir.y += (0.5 * GRAV * t * t) / dist;
    dir.normalize();
    return { from, dir, v };
  }

  fire() {
    if (!this.equipped) return false;
    if (this.time - this.shotAt < 0.42) return false;
    this.shotAt = this.time;
    this.draw = 1;
    const { from, dir, v } = this.aimRay();
    this.loose(from, dir, v);
    this.player.castTimer = 0.18;
    if (this.game.camRig) this.game.camRig.addShake(0.045);
    sfx.bowShot();
    if (this.onShoot) this.onShoot(from, dir);
    this.lastShot = { from: from.toArray().map((n) => +n.toFixed(2)), dir: dir.toArray().map((n) => +n.toFixed(3)), v };
    return true;
  }

  arrowMesh() {
    // one geometry, three materials and one glint sprite are shared by every arrow:
    // the old code built a fresh set (and a fresh canvas texture) for each shot and
    // never disposed them, so a quiver of arrows leaked GPU memory every time
    let p = ARROW_PARTS;
    if (!p) {
      const shaftGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.15, 6);
      const headGeo = new THREE.ConeGeometry(0.045, 0.16, 6);
      const finGeo = new THREE.PlaneGeometry(0.06, 0.22);
      const shaftMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0xa98a5a, roughness: 0.85 }), 'wood');
      const headMat = applyPbr(new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.25, metalness: 0.85, emissive: 0x2a2a2a }), 'metal', { normal: 0.8 });
      const finMat = new THREE.MeshBasicMaterial({ color: 0xe8d8b8, side: THREE.DoubleSide });
      const glintMat = new THREE.SpriteMaterial({
        map: glowTexture(), color: 0xffd9a0, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      p = ARROW_PARTS = { shaftGeo, headGeo, finGeo, shaftMat, headMat, finMat, glintMat };
    }
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(p.shaftGeo, p.shaftMat);
    shaft.rotation.x = Math.PI / 2;
    g.add(shaft);
    const head = new THREE.Mesh(p.headGeo, p.headMat);
    head.rotation.x = -Math.PI / 2;
    head.position.z = -0.64;
    g.add(head);
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(p.finGeo, p.finMat);
      f.position.z = 0.46;
      f.rotation.z = (i / 3) * Math.PI * 2;
      f.rotation.y = Math.PI / 2;
      g.add(f);
    }
    const glint = new THREE.Sprite(p.glintMat);
    glint.scale.setScalar(0.22);
    glint.position.z = -0.7;
    g.add(glint);
    return g;
  }

  loose(from, dir, speed) {
    if (this.arrows.length >= MAX_ARROWS) {
      const old = this.arrows.shift();
      this.root.remove(old.mesh);
    }
    const mesh = this.arrowMesh();
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(ARROW_FWD, dir.clone().normalize());
    this.root.add(mesh);
    this.arrows.push({
      mesh, pos: from.clone(), vel: dir.clone().normalize().multiplyScalar(speed),
      life: 0, stuck: false, trail: 0,
    });
  }

  // ---------------------------------------------------------------- the aim
  aimPoint(out = new THREE.Vector3()) {
    return this.rayTarget(out);
  }

  beastHit(a, b) {
    if (!this.beasts) return null;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len2 = dx * dx + dy * dy + dz * dz;
    for (const c of this.beasts.colliders()) {
      if (!c.visible) continue;
      const px = c.x - a.x, py = c.y - a.y, pz = c.z - a.z;
      const t = len2 > 0 ? clamp((px * dx + py * dy + pz * dz) / len2, 0, 1) : 0;
      const cx = px - dx * t, cy = py - dy * t, cz = pz - dz * t;
      if (Math.sqrt(cx * cx + cy * cy + cz * cz) < c.r) return c;
    }
    return null;
  }

  // while the string is drawn the eye comes over the shoulder, so the ring in
  // the middle of the screen is where the arrow will go
  aimCamera(dt, k) {
    const rig = this.game.camRig;
    if (!rig) return;
    const p = this.player;
    const eye = new THREE.Vector3(p.pos.x, p.pos.y + 1.56, p.pos.z);
    const cy = Math.cos(rig.pitch), sy = Math.sin(rig.pitch);
    const fwd = new THREE.Vector3(-Math.sin(rig.yaw) * cy, -sy, -Math.cos(rig.yaw) * cy).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const want = eye.clone().addScaledVector(right, 0.42).addScaledVector(fwd, -1.05);
    want.y += 0.10;
    // do not put the aiming eye in the ground
    const gy = this.game.field.sample(want.x, want.z);
    if (want.y < gy + 0.35) want.y = gy + 0.35;
    this.camera.position.lerp(want, clamp(dt * 12, 0, 1));
    const look = this.camera.position.clone().addScaledVector(fwd, 40);
    const m = new THREE.Matrix4().lookAt(this.camera.position, look, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    this.camera.quaternion.slerp(q, clamp(dt * 14, 0, 1));
  }

  // ---------------------------------------------------------------- update
  update(dt, ctx = {}) {
    const active = ctx.active !== false;
    this.time += active ? dt : 0;
    const paused = ctx.paused === true;

    // the weapon follows the keys even while walking
    if (active) {
      this.aimHeld = !!ctx.aimHeld;
    } else {
      this.aimHeld = false;
    }
    // a gem claimed in a shop or a cutscene does not leave the arrow hanging
    const wantAim = this.equipped && this.aimHeld && !paused ? 1 : 0;
    this.aim = lerp(this.aim, wantAim, 1 - Math.exp(-9 * dt));

    // the narrowed eye: the aim blends the fov in and the boom in a step
    if (this.equipped && !paused && this.camera) {
      const base = (this.game.camRig && this.game.camRig.fovBase) || 58;
      const want = base * (1 - 0.20 * this.aim);
      this.camera.fov = lerp(this.camera.fov, want, 1 - Math.exp(-10 * dt));
      this.camera.updateProjectionMatrix();
      if (this.game.camRig) this.game.camRig.dist = lerp(this.game.camRig.dist, 4.5 * (1 - 0.30 * this.aim), 1 - Math.exp(-8 * dt));
      // the drawn string brings the eye over the shoulder
      if (this.aimHeld && this.camRigThird()) this.aimCamera(dt);
    }

    this.draw = Math.max(0, this.draw - dt * 4.5);

    // the bow in the hand: the string pulls back with the aim, snaps on the shot
    if (this.vm) {
      const on = this.equipped && this.game.fpHands && this.game.fpHands.root.visible;
      this.vm.visible = !!on;
      if (on) {
        const p = this.player;
        const bob = Math.sin((p.stridePhase || 0) * 2) * 0.006;
        const sway = Math.cos((p.stridePhase || 0)) * 0.005;
        this.vm.position.set(sway * 0.5, bob - this.draw * 0.02, this.draw * 0.05);
        this.vm.rotation.set(-this.aim * 0.05, -0.02, 0);
        const pull = 0.02 + this.aim * 0.075 + this.draw * 0.10;
        this.vmArrow.position.set(-0.16 + pull * 0.4, -0.11 + this.aim * 0.012, -0.62 + pull);
        this.vmHand.position.set(-0.16 + pull * 0.4, -0.11 + this.aim * 0.012, -0.50 + pull);
        // the string follows the hand
        const str = this.vmBow.userData.string;
        const pts = str.geometry.attributes.position;
        pts.setXYZ(1, pull * 0.55, -pull * 0.6, 0);
        pts.needsUpdate = true;
      }
    }
    // the third person: arms bring the bow up while aiming
    if (this.tpBow && this.player) {
      const p = this.player;
      const a = this.aim;
      if (this.equipped && a > 0.01) {
        p.rig.armL.shoulder.rotation.x = (p.rig.armL.shoulder.rotation.x || 0) * (1 - a * 0.5) - 1.15 * a;
        p.rig.armL.elbow.rotation.x = (p.rig.armL.elbow.rotation.x || 0) * (1 - a) - 0.55 * a;
        p.rig.armR.shoulder.rotation.x = (p.rig.armR.shoulder.rotation.x || 0) * (1 - a * 0.5) - 0.95 * a;
        p.rig.armR.elbow.rotation.x = (p.rig.armR.elbow.rotation.x || 0) * (1 - a) - 0.75 * a;
        p.rig.spine.rotation.y = (p.rig.spine.rotation.y || 0) + 0.10 * a;
      }
    }

    // the true arc on screen
    if (this.preview) {
      const show = this.equipped && !paused && active;
      this.preview.visible = show;
      this.landRing.visible = show;
      if (show) {
        const land = this.aimPoint(new THREE.Vector3());
        const { from, dir, v } = this.aimRay();
        const p = from.clone(), vel = dir.clone().multiplyScalar(v);
        const step = 1 / 20;
        const pos = this.preview.geometry.attributes.position;
        let n = 0;
        for (let i = 0; i < 26; i++) {
          vel.y -= GRAV * step;
          p.addScaledVector(vel, step);
          const gy = this.groundAt(p.x, p.z);
          const over = p.y > gy;
          pos.setXYZ(i, p.x, Math.max(p.y, gy + 0.06), p.z);
          n++;
          if (!over) { for (let k = i + 1; k < 26; k++) pos.setXYZ(k, p.x, Math.max(p.y, gy + 0.06), p.z); break; }
        }
        pos.needsUpdate = true;
        this.preview.geometry.computeBoundingSphere();
        this.landRing.position.copy(land);
        this.landRing.lookAt(this.camera.position);
        this.landRing.rotation.z += 0;
        if (this.reticle) this.reticle.classList.toggle('hit', !!(this.aimHeld && this.relics && this.relics.tryHit(land, land)));
      }
    }

    // the arrows in the air
    for (const a of this.arrows) {
      if (a.stuck) {
        a.life += dt;
        if (a.life > 2.6) a.mesh.visible = a.life < 3.4;
        continue;
      }
      a.life += dt;
      a.vel.y -= GRAV * dt;
      const prev = a.pos.clone();
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      const look = a.pos.clone().add(a.vel);
      a.mesh.lookAt(look);
      // what the shaft found this frame
      let done = false;
      if (this.relics) {
        const it = this.relics.tryHit(prev, a.pos);
        if (it) {
          const hit = it.pos.clone();
          a.pos.copy(hit);
          a.mesh.position.copy(a.pos);
          done = true;
          this.stick(a);
          this.relics.collect(it.id);
          if (this.onRelic) this.onRelic(it);
        }
      }
      if (!done) {
        const b = this.beastHit(prev, a.pos);
        if (b) {
          done = true;
          this.stick(a);
          if (this.beasts) this.beasts.hit(b.id, a.pos);
          if (this.onBeast) this.onBeast(b);
        }
      }
      // M6 · an arrow in flight may find a guardian (or one of its clones)
      if (!done && this.game && this.game.bosses && this.game.bosses.arrowHit) {
        if (this.game.bosses.arrowHit(prev, a.pos)) {
          done = true;
          this.stick(a);
        }
      }
      if (!done) {
        const gy = this.groundAt(a.pos.x, a.pos.z);
        if (a.pos.y <= gy) {
          a.pos.y = gy + 0.02;
          a.mesh.position.copy(a.pos);
          done = true;
          this.stick(a);
          if (this.onGround) this.onGround(a.pos);
        }
      }
      if (done) {
        a.stuck = true;
        a.life = 0;
        a.vel.set(0, 0, 0);
      } else if (a.life > 6) {
        a.done = true;
      }
    }
    this.arrows = this.arrows.filter((a) => {
      if (a.done || (a.stuck && a.life > 3.4)) {
        this.root.remove(a.mesh);
        return false;
      }
      return true;
    });
  }

  stick(a) {
    // the arrow stays in what it hit, still quivering for a breath
    a.quiver = 1;
    a.mesh.rotation.z += (Math.random() - 0.5) * 0.2;
  }

  snapshot() {
    return {
      unlocked: this.unlocked, equipped: this.equipped, aim: +this.aim.toFixed(2), arrows: this.arrows.length,
      last: this.lastShot,
      lastHit: this._lastHit || null,
    };
  }
}
