// The player: a rigged mage with a run cycle, glide and swim poses, plus the
// third/first person camera with a shift-lock look mode.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { buildHumanoid, buildCloak } from './humanoid.js';
import { speedFactor } from './traits.js';
import { wind } from './wind.js';
import { CloakCloth } from './cloth.js';
import { Hair } from './hair.js';
import { EtherWings } from './wings.js';

const lerp = (a, b, t) => a + (b - a) * t;
const dampen = (dt, k) => 1 - Math.exp(-k * dt);

export class Player {
  constructor(scene, field, quality) {
    this.field = field;
    this.quality = quality;
    this.pos = new THREE.Vector3(WORLD.spawn.x, 0, WORLD.spawn.z);
    this.pos.y = field.sample(this.pos.x, this.pos.z);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.onGround = true;
    this.swimming = false;
    this.gliding = false;
    this.glideUnlocked = false;   // opened by the wind altar trial
    this.glideDeployed = false;   // wings out right now
    this.glideTime = 0;
    this.lockCooldown = 0;
    this.onGlideLocked = null;
    this.speed = 0;
    this.animTime = 0;
    this.castTimer = 0;
    this.landTimer = 0;

    this.rig = buildHumanoid({
      cloth: 0x5d6480, clothDark: 0x424a63, gold: 0xb08f52,
      skin: 0xd8ab8b, hair: 0x34281f, height: 1.79, hood: false, robe: true,
    });
    this.root = this.rig.root;
    this.root.position.copy(this.pos);
    scene.add(this.root);
    this.bodyParts = [this.rig.spine, this.rig.neck, this.rig.head];

    // a circlet of the order
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.008, 6, 24), this.rig.materials.goldMat);
    circlet.rotation.x = Math.PI / 2.0;
    circlet.position.y = 0.055;
    circlet.scale.set(1, 1, 0.95);
    this.rig.head.add(circlet);

    // cloak hangs from the shoulders
    this.quality = quality;
    // body colliders in the cape's own frame (metres above the feet): the back,
    // the shoulders and the robe skirt the cape has to drape over
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.colliders = [
      { a: V(0, 1.395, -0.015), b: V(0, 1.25, -0.022), r: 0.098, sx: 1.95, sz: 1.15 },
      { a: V(0, 1.25, -0.005), b: V(0, 1.00, 0.0), r: 0.148, sx: 1.02, sz: 0.86 },
      { a: V(0, 1.00, 0.0), b: V(0, 0.86, -0.005), r: 0.17, sx: 1.04, sz: 0.9 },
      { a: V(0, 0.74, -0.01), b: V(0, 0.74, -0.01), r: 0.235, sx: 1.02, sz: 1.0 },
      { a: V(0, 0.56, -0.01), b: V(0, 0.56, -0.01), r: 0.315, sx: 1.02, sz: 1.0 },
      { a: V(0, 0.38, -0.01), b: V(0, 0.38, -0.01), r: 0.40, sx: 1.02, sz: 1.0 },
    ];
    this.buildCloakMesh(quality);

    // hair: layered strands with their own verlet physics
    this.hair = new Hair(this.rig.head, quality, {
      low: (quality.hairStrands || 0) <= 12, color: 0x34281f,
    });
    this.prevVel = new THREE.Vector3();
    this.airLocal = new THREE.Vector3();

    // the ether wings ride on the shoulder blades: folded until the altar trial
    // is done, then they open in the air instead of the old parachute
    this.wings = new EtherWings(this.rig.spine, this.root, quality);

    // staff in the right hand
    const staff = new THREE.Group();
    staff.position.set(0, -0.10, 0.03);
    staff.rotation.set(0.1, 0, 0.06);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.8, metalness: 0.05 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.023, 1.62, 10), woodMat);
    shaft.position.y = 0.32;
    shaft.castShadow = true;
    staff.add(shaft);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03 + i * 0.003, 0.006, 5, 12), this.rig.materials.goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.85 + i * 0.045;
      staff.add(ring);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 6, 18), this.rig.materials.goldMat);
    crown.position.y = 1.11;
    crown.rotation.x = Math.PI * 0.42;
    staff.add(crown);
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 2.4, roughness: 0.2, metalness: 0.1,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), this.crystalMat);
    gem.position.y = 1.11;
    staff.add(gem);
    this.staffGem = gem;
    this.staffLight = new THREE.PointLight(0xff7a20, 1.05, 6, 2);
    this.staffLight.position.y = 1.11;
    staff.add(this.staffLight);
    this.rig.armR.wrist.add(staff);
    this.staff = staff;

    // hand glow for casting
    this.handLight = new THREE.PointLight(0xff8a3a, 0, 4.5, 2);
    this.rig.armR.wrist.add(this.handLight);

    this.pose = { lean: 0, glide: 0, swim: 0, cast: 0, run: 0 };
  }

  buildCloakMesh(quality) {
    const cols = quality.cloakCols || 8;
    const rows = quality.cloakRows || 13;
    if (this.cloak) {
      const fresh = buildCloak(cols, rows, 0x5c6688, { mat: this.cloak.mesh.material });
      this.cloak.mesh.geometry.dispose();
      this.cloak.mesh.geometry = fresh.geom;
      this.cloak.geom = fresh.geom;
      this.cloak.base = fresh.base;
      this.cloak.cols = cols;
      this.cloak.rows = rows;
    } else {
      this.cloak = buildCloak(cols, rows, 0x5c6688, { low: cols <= 6 });
      this.cloak.mesh.position.y = -0.94;
      this.rig.spine.add(this.cloak.mesh);
    }
    this.cloth = new CloakCloth(this.cloak, {
      iterations: quality.clothIterations || 4,
      colliders: this.colliders,
    });
  }

  // swap the cloth and hair grids when the player changes quality tier
  applyQuality(quality) {
    this.quality = quality;
    if (quality.cloakCols !== this.cloak.cols || quality.cloakRows !== this.cloak.rows) {
      this.buildCloakMesh(quality);
    } else {
      this.cloth.iters = quality.clothIterations || 4;
    }
    if (this.hair && (this.hair.count !== quality.hairStrands || this.hair.segs !== quality.hairSegs)) {
      this.hair.count = quality.hairStrands;
      this.hair.segs = quality.hairSegs;
      this.hair.build();
    }
    if (this.wings) this.wings.applyQuality(quality);
  }

  // ------------------------------------------------------------- glide
  deployGlide() {
    this.glideDeployed = true;
    this.glideTime = 0;
    // the wings catch the air: a short lift instead of a dead drop
    if (this.vel.y < -1.2) this.vel.y = -1.2;
    this.wings.setDeployed(true);
  }

  retractGlide(reason = 'manual') {
    if (!this.glideDeployed) return;
    this.glideDeployed = false;
    this.wings.setDeployed(false);
    this.glideRetractReason = reason;
  }

  refuseGlide() {
    if (this.lockCooldown > 0) return;
    this.lockCooldown = 2.2;
    this.wings.showSeal();
    if (this.onGlideLocked) this.onGlideLocked();
  }

  stepGlide(dt, input, camera, wx, wz, wl, groundY) {
    const pitch = camera && typeof camera.pitch === 'number' ? camera.pitch : 0;
    // the resting chase camera already looks a little down: level flight is that
    // pitch, looking further down dives and gathers speed, looking up floats
    const dive = Math.max(-1, Math.min(1, (pitch - 0.26) * 1.6));
    const boost = !!input.sprint;
    const want = (boost ? 23.5 : 15.5) * (1 + Math.max(0, dive) * 0.20 + Math.min(0, dive) * 0.10);
    if (wl > 0.05) {
      const k = Math.min(1, 3.4 * dt);
      this.vel.x += (wx * want - this.vel.x) * k;
      this.vel.z += (wz * want - this.vel.z) * k;
    } else {
      // no stick input: keep flying the line, bleeding a little speed
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const dx = sp > 0.2 ? this.vel.x / sp : Math.sin(this.yaw);
      const dz = sp > 0.2 ? this.vel.z / sp : Math.cos(this.yaw);
      const keep = Math.max(10.5, sp - 2.4 * dt);
      this.vel.x = dx * keep;
      this.vel.z = dz * keep;
    }
    // no climbing under the wings: the air only slows the fall
    const targetVy = Math.min(-0.6, -2.1 - dive * 4.8 - (boost ? 0.4 : 0));
    this.vel.y += (targetVy - this.vel.y) * Math.min(1, 2.6 * dt);
    // do not let the last two metres turn into a slam
    if (this.pos.y - groundY < 2.2 && this.vel.y < -2.4) this.vel.y = -2.4;
    this.glideTime += dt;
  }

  // a spell went off: throw the cloth and the hair back from the front
  blast(worldPos, power) {
    this.cloth.blast(worldPos, power);
    if (this.hair) this.hair.blast(worldPos, power);
  }

  // the air the mage's body and clothes move through: world wind minus its own
  // velocity, so running, jumping, gliding and landing all read on the fabric
  stepCloakAndHair(dt, camRig) {
    const air = this._air || (this._air = new THREE.Vector3());
    air.copy(wind.vec3).addScaledVector(this.vel, -1);
    const heat = this.castTimer > 0 ? Math.min(1, this.castTimer / 0.3) : 0;
    const land = this.landTimer > 0 ? Math.min(1, this.landTimer / 0.22) : 0;
    // under the wings the air is pushed down past the body and lifts the cloth
    if (this.glideDeployed) air.y += 2.2;
    const ctx = {
      air, heat, land,
      field: this.field,
      time: this.animTime,
      camera: camRig && camRig.camera ? camRig.camera : null,
    };
    this.cloth.step(dt, ctx);
    if (this.hair) this.hair.update(dt, ctx);
  }

  handWorld(out = new THREE.Vector3()) {
    return this.rig.armR.wrist.getWorldPosition(out);
  }
  headWorld(out = new THREE.Vector3()) {
    return this.rig.head.getWorldPosition(out);
  }

  update(dt, input, camera) {
    const field = this.field;
    const move = input.move;
    const sprint = input.sprint;
    const waterHere = field.sample(this.pos.x, this.pos.z) < WORLD.waterLevel - 0.75;

    const yaw = camera.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let wx = fx * -move.z + rx * move.x;
    let wz = fz * -move.z + rz * move.x;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }

    this.swimming = waterHere && this.pos.y < WORLD.waterLevel + 0.05;
    const terr = camera.trait || null;
    const slope = field.slope(this.pos.x, this.pos.z);
    const terrMul = terr ? speedFactor(terr, slope, this.onGround) : 1;
    const groundSpeed = (this.swimming ? 3.2 : (sprint ? 9.0 : 4.8)) * terrMul;
    const accel = this.onGround || this.swimming ? 15 : 6.0;

    const targetVX = wx * groundSpeed * (this.gliding ? 1.3 : 1);
    const targetVZ = wz * groundSpeed * (this.gliding ? 1.3 : 1);
    // under the wings the glide model owns the horizontal velocity
    if (!this.glideDeployed) {
      this.vel.x += (targetVX - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (targetVZ - this.vel.z) * Math.min(1, accel * dt);
    }

    const groundY = field.sample(this.pos.x, this.pos.z);
    if (this.swimming) {
      const floatY = WORLD.waterLevel - 0.32 + Math.sin(this.animTime * 2.1) * 0.03;
      this.vel.y += (floatY - this.pos.y) * 9 * dt - this.vel.y * 3 * dt;
      this.glideDeployed = false;
      this.gliding = false;
    } else {
      if (!this.glideDeployed) this.vel.y -= 24 * dt;
      if (input.jumpPressed) {
        if (this.onGround) {
          this.vel.y = 8.4;
          this.onGround = false;
        } else if (this.glideDeployed) {
          // a second press folds the wings again
          this.retractGlide('manual');
        } else if ((this.pos.y - groundY) > 1.25 && this.vel.y < 2.6) {
          if (this.glideUnlocked) this.deployGlide();
          else this.refuseGlide();
        }
      }
      if (this.glideDeployed) {
        if (this.onGround) this.retractGlide('ground');
        else this.stepGlide(dt, input, camera, wx, wz, wl, groundY);
      }
      this.gliding = this.glideDeployed;
    }

    const stepX = this.vel.x * dt, stepZ = this.vel.z * dt;
    const nextX = this.pos.x + stepX, nextZ = this.pos.z + stepZ;
    const nextGround = field.sample(nextX, nextZ);
    const rise = nextGround - groundY;
    const dist = Math.hypot(stepX, stepZ);
    if (!(this.onGround && dist > 0.0001 && rise > dist * 1.3 && rise > 0.25)) {
      this.pos.x = nextX; this.pos.z = nextZ;
    } else {
      this.vel.x *= 0.15; this.vel.z *= 0.15;
    }
    // the land is a disc: the far rim is impassable rock, this is only the last guard
    const lim = WORLD.radius - 12;
    const rr = Math.hypot(this.pos.x, this.pos.z);
    if (rr > lim) {
      const k = lim / rr;
      this.pos.x *= k; this.pos.z *= k;
      this.vel.x *= 0.2; this.vel.z *= 0.2;
    }

    const gY = field.sample(this.pos.x, this.pos.z);
    this.pos.y += this.vel.y * dt;
    if (!this.swimming && this.pos.y <= gY) {
      if (!this.onGround && this.vel.y < -6) this.landTimer = 0.22;
      if (this.glideDeployed) {
        // touching down folds the wings; a fast arrival still reads as a landing
        if (this.vel.y < -2.0) this.landTimer = Math.max(this.landTimer, 0.18);
        this.retractGlide('land');
      }
      this.pos.y = gY;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (!this.swimming && this.pos.y > gY + 0.02) {
      this.onGround = false;
    }
    if (waterHere && this.pos.y < WORLD.waterLevel + 0.6) this.onGround = false;

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.animTime += dt;
    if (this.castTimer > 0) this.castTimer -= dt;
    if (this.landTimer > 0) this.landTimer -= dt;
    if (this.lockCooldown > 0) this.lockCooldown -= dt;

    if (this.speed > 0.4) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 10 * dt);
    } else if (camera.shiftLock) {
      // shift lock: the body follows the camera even while standing
      const want = camera.yaw + Math.PI;
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 6 * dt);
    }

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.animate(dt, camera);
    this.staffLight.intensity = 0.95 + Math.sin(this.animTime * 3.1) * 0.15 + (this.castTimer > 0 ? 1.8 : 0);
    this.handLight.intensity = this.castTimer > 0 ? 6 : 0;
  }

  animate(dt, camRig) {
    const p = this.pose;
    const t = this.animTime;
    const runW = Math.min(1, this.speed / 9.0);
    const moving = this.speed > 0.35;
    p.run = lerp(p.run, moving ? runW : 0, dampen(dt, 8));
    p.lean = lerp(p.lean, moving ? runW * 0.16 : 0, dampen(dt, 6));
    p.glide = lerp(p.glide, this.glideDeployed ? 1 : 0, dampen(dt, 5));
    p.swim = lerp(p.swim, this.swimming ? 1 : 0, dampen(dt, 5));
    p.cast = lerp(p.cast, this.castTimer > 0 ? 1 : 0, dampen(dt, 12));

    const cadence = 6.2 + p.run * 3.6;
    const phase = t * cadence;
    const stride = Math.sin(phase) * p.run;

    // hips bob and lean
    const bob = Math.abs(Math.cos(phase)) * 0.045 * p.run;
    const landing = this.landTimer > 0 ? (this.landTimer / 0.22) : 0;
    this.rig.hips.position.y = (0.94 - bob - landing * 0.12);
    this.rig.hips.rotation.z = Math.sin(phase) * 0.03 * p.run;
    this.rig.spine.rotation.x = p.lean + p.glide * 0.34 + p.swim * 0.55;
    this.rig.spine.rotation.z = -Math.sin(phase) * 0.02 * p.run;
    this.rig.spine.rotation.y = Math.sin(phase) * 0.07 * p.run;

    // legs: hip swing with knee bend on the forward stroke
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const leg = i === 0 ? this.rig.legL : this.rig.legR;
      const ph = phase + (i === 0 ? 0 : Math.PI);
      const swing = Math.sin(ph);
      const lift = Math.max(0, Math.sin(ph + 0.6));
      const glideOffset = p.glide * (i === 0 ? 0.55 : 0.35);
      const swimOffset = p.swim * Math.sin(t * 3.4 + i * 2.2) * 0.3;
      leg.hip.rotation.x = swing * 0.72 * p.run + glideOffset + swimOffset + (this.onGround ? 0 : 0.12 * p.run);
      leg.knee.rotation.x = -Math.max(0, lift) * 1.15 * p.run - p.glide * 0.55 - p.swim * 0.5 - landing * 0.6;
      leg.ankle.rotation.x = -swing * 0.18 * p.run + p.glide * 0.35;
    }

    // arms swing opposite the legs
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const arm = i === 0 ? this.rig.armL : this.rig.armR;
      const ph = phase + (i === 0 ? Math.PI : 0);
      const swing = Math.sin(ph) * p.run;
      arm.shoulder.rotation.x = swing * 0.62 - p.cast * (i === 1 ? 1.15 : 0.15) - p.glide * 0.35;
      arm.shoulder.rotation.z = s * (0.10 + p.glide * 0.95 + p.swim * 0.6) + s * 0.12 * p.run;
      arm.elbow.rotation.x = -0.18 - Math.abs(swing) * 0.55 - p.cast * (i === 1 ? 0.55 : 0.2) - p.glide * 0.25;
      arm.wrist.rotation.x = 0.05;
    }

    // head: steady, looks slightly ahead, dips on glide
    this.rig.neck.rotation.x = -p.lean * 0.45 - p.glide * 0.25 + Math.sin(t * 1.2) * 0.012;
    this.rig.head.rotation.y = Math.sin(t * 0.55) * 0.05;
    this.rig.head.rotation.x = p.cast * -0.06;

    // cloak: verlet cloth, driven by the world wind, the mage's motion and spell blasts
    this.stepCloakAndHair(dt, camRig);

    // ether wings: unfold/fold, flicker and shed motes
    if (this.wings) {
      this.wings.setDeployed(this.glideDeployed || !!this.showcaseWings);
      this.wings.update(dt, { speed: this.speed, glide: this.glideDeployed, time: t });
    }

    // staff angle follows the arm
    this.staff.rotation.x = 0.1 - p.run * 0.55 - p.glide * 0.3;
    this.crystalMat.emissiveIntensity = 1.5 + Math.sin(t * 2.4) * 0.3 + p.cast * 2.6 + p.glide * 0.4;
  }
}

// ------------------------------------------------------------------ camera
export class ThirdPersonCamera {
  constructor(camera, field) {
    this.camera = camera;
    this.field = field;
    this.yaw = Math.PI;
    this.pitch = 0.26;
    this.dist = 4.6;
    this.target = new THREE.Vector3();
    this.shake = 0;
    this.fovBase = camera.fov;
    this.mode = 'third';      // 'third' | 'first'
    this.modeBlend = 0;       // 0 = third, 1 = first
    this.shiftLock = false;
    this.zoom = 1;
    this._firstPos = new THREE.Vector3();
    this._lookAt = new THREE.Vector3();
    this._smoothPos = new THREE.Vector3(WORLD.spawn.x, 8, WORLD.spawn.z + 6);
  }

  toggleMode() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
    return this.mode;
  }

  addShake(v) { this.shake = Math.min(1.4, this.shake + v); }

  update(dt, player, input) {
    const sens = 0.0026 * (input.lookSensitivity || 1);
    this.yaw -= input.lookDelta.x * sens;
    this.pitch += input.lookDelta.y * sens;
    this.pitch = Math.max(-0.95, Math.min(1.22, this.pitch));
    input.lookDelta.set(0, 0);

    this.modeBlend = lerp(this.modeBlend, this.mode === 'first' ? 1 : 0, dampen(dt, 7));

    const headY = player.pos.y + 1.59;
    const target = new THREE.Vector3(player.pos.x, player.pos.y + 1.46, player.pos.z);
    const firstTarget = new THREE.Vector3(player.pos.x, headY, player.pos.z);
    this.target.lerp(target, dampen(dt, 16));

    // third person boom
    const wantDist = (4.5 + (player.speed > 7 ? 0.5 : 0) + (player.gliding ? 1.0 : 0)) * this.zoom;
    this.dist = lerp(this.dist, wantDist, dampen(dt, 3));
    const cy = Math.cos(this.pitch), sy = Math.sin(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cy, sy, Math.cos(this.yaw) * cy);
    const thirdPos = this.target.clone().addScaledVector(dir, this.dist);
    // keep the boom out of the ground
    const gh = this.field.sample(thirdPos.x, thirdPos.z) + (this.pitch < 0.1 ? 0.5 : 1.02);
    if (thirdPos.y < gh) thirdPos.y = gh;

    // first person sits at the eyes, nudged toward the look direction
    const lookDir = new THREE.Vector3(
      Math.sin(this.yaw + Math.PI) * Math.cos(-this.pitch * 0.8),
      Math.sin(-this.pitch * 0.8),
      Math.cos(this.yaw + Math.PI) * Math.cos(-this.pitch * 0.8)
    );
    this._firstPos.copy(firstTarget).addScaledVector(lookDir, 0.12);
    this._firstPos.y += 0.02;

    const pos = thirdPos.clone().lerp(this._firstPos, this.modeBlend);
    this._smoothPos.lerp(pos, dampen(dt, 18));
    this.camera.position.copy(this._smoothPos);

    // look point: ahead of the player in first person, at the player in third
    const thirdLook = this.target.clone();
    const firstLook = this._firstPos.clone().addScaledVector(lookDir, 10);
    this._lookAt.copy(thirdLook).lerp(firstLook, this.modeBlend);
    this.camera.lookAt(this._lookAt);

    if (this.shake > 0.001) {
      const s = this.shake * 0.1;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.rotation.z += (Math.random() - 0.5) * s * 0.08;
      this.shake *= Math.pow(0.0015, dt);
      if (this.shake < 0.001) this.shake = 0;
    }

    const wantFov = this.fovBase + (player.gliding ? 6 : 0) + Math.min(4, player.speed * 0.25);
    this.camera.fov = lerp(this.camera.fov, wantFov, dampen(dt, 3));
    this.camera.updateProjectionMatrix();
  }
}
