// First-person hands and staff. In first person the mage's own body is hidden
// (it would sit in the lens), so this viewmodel rides the camera: the staff and
// the right hand answer to walking, running, jumping, the slide, the glide and
// to both casts, and the gem of the staff is where a fireball leaves from.
import * as THREE from '../vendor/three.module.min.js';
import { applyPbr, pbr } from './pbrtex.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const dampen = (dt, k) => 1 - Math.exp(-k * dt);

export class FirstPersonView {
  constructor(camera, player) {
    this.camera = camera;
    this.player = player;
    const M = player.rig.materials;

    this.root = new THREE.Group();
    this.root.visible = false;
    camera.add(this.root);

    // the grip is the pivot: the staff and the fist turn around it
    this.pivot = new THREE.Group();
    this.base = { x: 0.345, y: -0.365, z: -0.95, rx: -0.16, ry: 0.06, rz: 0.19 };
    this.pivot.position.set(this.base.x, this.base.y, this.base.z);
    this.pivot.rotation.set(this.base.rx, this.base.ry, this.base.rz);
    this.pivot.scale.setScalar(0.92);
    this.root.add(this.pivot);

    this.buildStaff(M);
    // the right hand grips at the pivot; the left one rises to the staff only
    // while the meteor is charged, so it never floats in the lens on its own
    this.hand = this.makeFist(M);
    this.pivot.add(this.hand);
    this.offHand = this.makeFist(M, false);
    this.offHand.scale.x = -1;
    this.offHand.position.set(-0.004, 0.24, 0.012);
    this.offHand.rotation.z = 0.04;
    this.offHand.visible = false;
    this.pivot.add(this.offHand);

    this.k = { air: 0, glide: 0, slide: 0, land: 0, fire: 0, meteor: 0, thrust: 0, off: 0 };
    this.lagYaw = 0;
    this.lagPitch = 0;
    this.lastYaw = 0;
    this.lastPitch = 0;
    this.glow = 0;
  }

  // ------------------------------------------------------------------ build
  buildStaff(M) {
    const wood = applyPbr(new THREE.MeshStandardMaterial({ color: 0x6d4f3a, roughness: 0.82, metalness: 0.05 }), 'wood', { rx: 2, ry: 1, normal: 1.1 });
    this.woodMat = wood;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0165, 0.88, 12), wood);
    shaft.position.y = 0.09;
    this.pivot.add(shaft);
    // a brass ferrule under the head and a carved end-cap: the shaft reads as a
    // turned staff rather than a bare dowel
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0155, 0.055, 12), applyPbr(new THREE.MeshStandardMaterial({ color: 0xb08a46, roughness: 0.42, metalness: 0.75 }), 'metal', { normal: 0.7 }));
    ferrule.position.y = 0.442;
    this.pivot.add(ferrule);
    const endCap = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 8), applyPbr(new THREE.MeshStandardMaterial({ color: 0x8d6d36, roughness: 0.45, metalness: 0.7 }), 'metal', { normal: 0.7 }));
    endCap.position.y = -0.375;
    endCap.rotation.x = Math.PI;
    this.pivot.add(endCap);
    // the leather grip under the fist
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0205, 0.19, 12), M.leatherMat);
    wrap.position.y = 0.01;
    this.pivot.add(wrap);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0205 + i * 0.0012, 0.0042, 5, 14), M.goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.040 + i * 0.035;
      this.pivot.add(ring);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0072, 6, 20), M.goldMat);
    crown.position.y = 0.478;
    crown.rotation.x = Math.PI * 0.42;
    this.pivot.add(crown);
    // four slim brass prongs clasping the gem
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.052, 5), M.goldMat);
      prong.position.set(Math.cos(a) * 0.030, 0.485, Math.sin(a) * 0.030);
      prong.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
      this.pivot.add(prong);
    }
    this.gemMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 1.05, roughness: 0.28, metalness: 0.1,
    }), 'crystal', { normal: 1.4 });
    if (this.gemMat.map) this.gemMat.emissiveMap = this.gemMat.map;
    this.gemMat.color.setHex(0xffffff);
    this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.033, 0), this.gemMat);
    this.gem.position.y = 0.478;
    this.pivot.add(this.gem);
    this.tipLight = new THREE.PointLight(0xff7a20, 0.30, 3.2, 2);
    this.tipLight.position.y = 0.478;
    this.pivot.add(this.tipLight);
    // a few embers off the gem
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.8 });
    this.sparks = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 4, 4), sparkMat);
      s.userData.a = (i / 6) * Math.PI * 2;
      s.userData.r = 0.03 + (i % 3) * 0.012;
      this.sparks.add(s);
    }
    this.sparks.position.y = 0.478;
    this.pivot.add(this.sparks);
  }

  // a closed fist round a vertical grip, palm outside, fingers across the front
  makeFist(M, withSleeve = true) {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), M.skinMat);
    palm.scale.set(0.019, 0.033, 0.016);
    palm.position.set(0.024, 0.001, 0.022);
    hand.add(palm);
    const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.046, 3, 8), M.skinMat);
    knuckle.position.set(0.016, 0.006, 0.021);
    hand.add(knuckle);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.028, 3, 6), M.skinMat);
      f.rotation.z = Math.PI / 2;
      f.rotation.y = -0.12;
      f.position.set(0.000, 0.020 - i * 0.0138, 0.0265);
      hand.add(f);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0070, 6, 5), M.skinMat);
      tip.position.set(-0.016, 0.020 - i * 0.0138, 0.0245);
      hand.add(tip);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0082, 0.024, 3, 6), M.skinMat);
    thumb.rotation.z = 1.05;
    thumb.rotation.y = 0.3;
    thumb.position.set(0.004, -0.034, 0.025);
    hand.add(thumb);
    // the leather bracer, then the sleeve running down out of the frame: a
    // tapered tube reads as cloth where two round capsules read as noodles
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.033, 0.05, 12), M.leatherMat);
    cuff.position.set(0.020, -0.062, 0.017);
    cuff.rotation.z = 0.10;
    hand.add(cuff);
    if (withSleeve) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.040, 0.30, 14, 1, true), M.clothMat);
      sleeve.position.set(0.030, -0.215, 0.055);
      sleeve.rotation.set(0.38, 0, -0.13);
      sleeve.material = M.clothMat;
      hand.add(sleeve);
    }
    return hand;
  }

  setActive(on) {
    this.root.visible = !!on;
    if (on) {
      this.lagYaw = 0;
      this.lagPitch = 0;
    }
  }

  tipWorld(out = new THREE.Vector3()) {
    return this.gem.getWorldPosition(out);
  }

  // ------------------------------------------------------------------ motion
  update(dt, camRig, input) {
    if (!this.root.visible) return;
    const p = this.player;
    const k = this.k;

    const run = Math.min(1, p.speed / 9);
    const moving = p.onGround && p.speed > 0.3 && !p.sliding;
    const phase = p.stridePhase;

    // the staff trails the turn a little: the wrist gives before the wood does
    if (camRig) {
      let dy = camRig.yaw - this.lastYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      const dp = camRig.pitch - this.lastPitch;
      this.lastYaw = camRig.yaw;
      this.lastPitch = camRig.pitch;
      this.lagYaw = lerp(this.lagYaw, clamp(-dy * 7.5, -0.10, 0.10), dampen(dt, 7));
      this.lagPitch = lerp(this.lagPitch, clamp(-dp * 5.0, -0.08, 0.08), dampen(dt, 7));
    }

    // weights, damped so nothing pops
    k.glide = lerp(k.glide, p.glideDeployed ? 1 : 0, dampen(dt, 5));
    k.slide = lerp(k.slide, p.sliding ? 1 : 0, dampen(dt, 13));
    const landNow = p.landTimer > 0 ? (p.landTimer / 0.26) * p.landImpact : 0;
    k.land = lerp(k.land, landNow, dampen(dt, 15));
    k.air = lerp(k.air, (!p.onGround && !p.glideDeployed) ? clamp(Math.abs(p.vel.y) / 7, 0, 1) : 0, dampen(dt, 7));

    // casts: the wind-up lifts the staff, the release throws it forward
    let fire = 0, meteor = 0, thrust = 0;
    const c = p.castAnim;
    if (c) {
      const wind = c.kind === 'fire' ? 0.15 : 0.42;
      const up = smooth(c.t / wind);
      const after = Math.max(0, c.t - wind);
      const settle = smooth(1 - after / Math.max(0.14, c.dur - wind));
      if (c.kind === 'fire') {
        fire = up * settle;
        thrust = c.t > wind ? smooth(1 - after / 0.16) : 0;
      } else {
        meteor = up * settle;
        thrust = c.t > wind ? smooth(1 - after / 0.20) : 0;
      }
    }
    k.fire = lerp(k.fire, fire, dampen(dt, 18));
    k.meteor = lerp(k.meteor, meteor, dampen(dt, 16));
    k.thrust = lerp(k.thrust, thrust, dampen(dt, 20));
    k.off = lerp(k.off, k.meteor, dampen(dt, 9));

    const bob = moving
      ? Math.sin(phase * 2) * (0.0055 + 0.017 * run)
      : Math.sin(p.animTime * 1.5) * 0.0033;
    const sway = moving ? Math.cos(phase) * (0.004 + 0.011 * run) : Math.sin(p.animTime * 0.63) * 0.0018;
    const breathe = Math.sin(p.animTime * 1.5) * 0.0042 * (1 - run);

    const x = this.base.x + sway + this.lagYaw * 0.30
      + k.glide * -0.015 + k.meteor * -0.020 + k.fire * -0.010;
    const y = this.base.y + bob + breathe + this.lagPitch * 0.22
      + k.air * 0.018 - k.land * 0.040 - k.slide * 0.10
      + k.fire * 0.020 + k.meteor * 0.075 - k.thrust * 0.02;
    const z = this.base.z - k.fire * 0.055 - k.thrust * 0.075 - k.meteor * 0.03 + k.slide * 0.02;

    const rx = this.base.rx + this.lagPitch * 0.55
      - k.fire * 0.52 - k.meteor * 0.26 - k.thrust * 0.30
      + k.slide * 0.26 - k.glide * 0.28 + k.land * 0.07;
    const ry = this.base.ry + this.lagYaw * 0.85 + k.slide * 0.18 - k.glide * 0.12;
    const rz = this.base.rz + Math.cos(phase) * 0.020 * run * (moving ? 1 : 0)
      - k.slide * 0.16 - k.glide * 0.34 + k.fire * 0.05;

    // on a tall phone the eye is narrow: pull the staff in so the hand and the
    // gem stay in frame instead of hanging off the right edge
    const asp = this.camera.aspect || 1.6;
    const narrow = clamp((1.25 - asp) / 0.79, 0, 1);   // 0 wide, 1 on a tall phone
    const zz = z - narrow * 0.24;
    const halfW = Math.abs(zz) * Math.tan((this.camera.fov * Math.PI) / 360) * asp;
    this.pivot.scale.setScalar(0.92 * (1 - narrow * 0.20));
    this.pivot.position.set(Math.min(x, halfW * 0.62), y - narrow * 0.05, zz);
    this.pivot.rotation.set(rx, ry, rz);

    // the off hand joins the grip while the meteor is charged
    this.offHand.visible = k.off > 0.02;
    if (this.offHand.visible) {
      const up = lerp(0.24, 0.145, k.off);
      this.offHand.position.set(-0.004, up + bob * 0.6, 0.012);
      this.offHand.rotation.set(0.05 * k.off, -0.10 * k.off, 0.04);
    }

    // the gem breathes with the staff and flares on the release
    this.glow = lerp(this.glow, 1 + k.fire * 2.4 + k.meteor * 3.4 + k.thrust * 2.2, dampen(dt, 12));
    this.gemMat.emissiveIntensity = 0.9 + Math.sin(p.animTime * 3.1) * 0.10 + (this.glow - 1) * 1.15;
    this.gem.scale.setScalar(1 + (this.glow - 1) * 0.18);
    this.tipLight.intensity = 0.24 + (this.glow - 1) * 1.1;

    // embers drift around the gem, thrown further on a cast
    const t = p.animTime;
    this.sparks.children.forEach((s, i) => {
      const a = s.userData.a + t * (0.7 + i * 0.13);
      const rise = ((t * (0.25 + i * 0.05) + i * 0.37) % 1);
      s.position.set(
        Math.cos(a) * s.userData.r * (1 + (this.glow - 1) * 0.5),
        rise * 0.13 - 0.03,
        Math.sin(a) * s.userData.r * 0.7
      );
      s.material.opacity = (1 - rise) * (0.25 + 0.55 * Math.min(1, this.glow));
    });
  }
}
