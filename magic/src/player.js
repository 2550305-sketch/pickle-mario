// The player: a rigged mage with a run cycle, glide and swim poses, plus the
// third/first person camera with a shift-lock look mode.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { buildHumanoid, buildCloak } from './humanoid.js';
import { speedFactor } from './traits.js';
import { wind } from './wind.js';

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
    this.speed = 0;
    this.animTime = 0;
    this.castTimer = 0;
    this.landTimer = 0;

    this.rig = buildHumanoid({
      cloth: 0x5d6480, clothDark: 0x424a63, gold: 0xb08f52,
      skin: 0xd8ab8b, hair: 0x2a201c, height: 1.79, hood: false, robe: true,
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
    this.cloak = buildCloak(quality.cloakCols, 13, 0x5c6688);
    this.cloak.mesh.position.y = -0.94;
    this.rig.spine.add(this.cloak.mesh);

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
    this.staffLight = new THREE.PointLight(0xff7a20, 2.2, 7, 2);
    this.staffLight.position.y = 1.11;
    staff.add(this.staffLight);
    this.rig.armR.wrist.add(staff);
    this.staff = staff;

    // hand glow for casting
    this.handLight = new THREE.PointLight(0xff8a3a, 0, 4.5, 2);
    this.rig.armR.wrist.add(this.handLight);

    this.pose = { lean: 0, glide: 0, swim: 0, cast: 0, run: 0 };
    this.initCloth();
  }

  // ------------------------------------------------------------ cloth sim
  initCloth() {
    const { cols, rows, base } = this.cloak;
    const w = cols + 1;
    const p = [], q = [];
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      const pos = new THREE.Vector3(b.x, b.y - 0.94, b.z);
      p.push(pos);
      q.push(pos.clone());
    }
    const cons = [];
    const add = (a, b, k) => cons.push({ a, b, rest: p[a].distanceTo(p[b]) * k });
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const idx = j * w + i;
        if (i < cols) add(idx, idx + 1, 1);
        if (j < rows) add(idx, idx + w, 1);
        if (i < cols && j < rows) { add(idx, idx + w + 1, 1); add(idx + 1, idx + w, 1); }
        // long range links keep the cape from folding into itself
        if (i < cols && j < rows - 1) add(idx, idx + 2 * w, 1);
      }
    }
    this.cloth = { p, q, cons, cols, rows, w, acc: 0, init: p.map((v) => v.clone()) };
  }

  stepCloth(dt) {
    const c = this.cloth;
    if (!c) return;
    // fixed sub-steps keep the cloth stable whatever the frame rate does
    c.acc = Math.min(c.acc + dt, 0.12);
    let ran = 0;
    while (c.acc >= 1 / 60 && ran < 4) {
      this.clothStep(1 / 60);
      c.acc -= 1 / 60;
      ran++;
    }
    if (ran === 0) return;
    this.writeCloth();
  }

  clothStep(h) {
    const c = this.cloth;
    const { p, q, cons, w, cols, rows } = c;
    const yaw = this.yaw;
    const cy = Math.cos(-yaw), sy = Math.sin(-yaw);
    const wx = wind.dir.x * (wind.strength + wind.gust) * 3.4;
    const wz = wind.dir.y * (wind.strength + wind.gust) * 3.4;
    const lx = wx * cy - wz * sy;
    const lz = wx * sy + wz * cy;
    // the mage's own speed drags the cape backwards
    const vx = this.vel.x * cy - this.vel.z * sy;
    const vz = this.vel.x * sy + this.vel.z * cy;
    const grav = -5.2;
    const heat = this.castTimer > 0 ? 26 * (this.castTimer / 0.45) : 0;
    const handZ = 0.6;
    const damping = 0.94;

    const dt = h;
    for (let i = 0; i < p.length; i++) {
      if (i < w) continue;                       // pinned at the shoulders
      const vx0 = (p[i].x - q[i].x) * damping;
      const vy0 = (p[i].y - q[i].y) * damping;
      const vz0 = (p[i].z - q[i].z) * damping;
      q[i].copy(p[i]);
      const depth = Math.min(1, Math.abs(p[i].z + 0.12) * 1.6);
      const turb = Math.sin(this.animTime * 5.3 + i * 0.7) * 0.6;
      p[i].x += vx0 + (lx * 0.55 + turb * 0.3) * depth * dt * dt;
      p[i].z += vz0 + (lz * 0.55 - vz * 2.6) * depth * dt * dt;
      p[i].y += vy0 + grav * dt * dt + Math.abs(lx + lz) * 0.12 * depth * dt * dt;
      // the hot blast of a spell throws the cape back
      if (heat > 0.1) p[i].z -= heat * depth * dt * dt * 1.6;
    }

    // satisfy the distance constraints
    for (let it = 0; it < 3; it++) {
      for (let k = 0; k < cons.length; k++) {
        const { a, b, rest } = cons[k];
        const pa = p[a], pb = p[b];
        const dx = pb.x - pa.x, dy = pb.y - pa.y, dz = pb.z - pa.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
        const diff = (d - rest) / d;
        const hx = dx * diff * 0.5, hy = dy * diff * 0.5, hz = dz * diff * 0.5;
        if (a >= w) { pa.x += hx; pa.y += hy; pa.z += hz; }
        if (b >= w) { pb.x -= hx; pb.y -= hy; pb.z -= hz; }
      }
    }

  }

  writeCloth() {
    const c = this.cloth;
    const { p, q, w, cols, rows } = c;
    // keep the hem out of the ground
    const verts = this.cloak.geom.getAttribute('position');
    const tmp = this._tmpVec || (this._tmpVec = new THREE.Vector3());
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const idx = j * w + i;
        const pt = p[idx];
        if (j > rows - 4) {
          tmp.copy(pt);
          this.cloak.mesh.localToWorld(tmp);
          const gh = this.field.sample(tmp.x, tmp.z) + 0.06;
          if (tmp.y < gh) {
            const lift = gh - tmp.y;
            pt.y += Math.min(lift, 0.5);
            q[idx].y += Math.min(lift, 0.5) * 0.5;
          }
        }
        verts.setXYZ(idx, pt.x, pt.y, pt.z);
      }
    }
    verts.needsUpdate = true;
    this.cloak.geom.computeVertexNormals();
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
    this.vel.x += (targetVX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (targetVZ - this.vel.z) * Math.min(1, accel * dt);

    const groundY = field.sample(this.pos.x, this.pos.z);
    if (this.swimming) {
      const floatY = WORLD.waterLevel - 0.32 + Math.sin(this.animTime * 2.1) * 0.03;
      this.vel.y += (floatY - this.pos.y) * 9 * dt - this.vel.y * 3 * dt;
      this.gliding = false;
    } else {
      this.vel.y -= 24 * dt;
      if (input.jumpPressed && this.onGround) {
        this.vel.y = 8.4;
        this.onGround = false;
      }
      const wantGlide = input.jumpHeld && !this.onGround && this.vel.y < 1.0 && (this.pos.y - groundY) > 2.4;
      this.gliding = wantGlide;
      if (this.gliding) {
        this.vel.y = Math.max(this.vel.y - 24 * dt, -3.4);
        this.vel.y = lerp(this.vel.y, -2.3, Math.min(1, 2.6 * dt));
        if (wl > 0.05) {
          this.vel.x += wx * 9 * dt;
          this.vel.z += wz * 9 * dt;
          const sp = Math.hypot(this.vel.x, this.vel.z);
          if (sp > 14) { this.vel.x *= 14 / sp; this.vel.z *= 14 / sp; }
        }
      }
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
    const lim = WORLD.size / 2 - 12;
    this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
    this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));

    const gY = field.sample(this.pos.x, this.pos.z);
    this.pos.y += this.vel.y * dt;
    if (!this.swimming && this.pos.y <= gY) {
      if (!this.onGround && this.vel.y < -6) this.landTimer = 0.22;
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
    this.animate(dt);
    this.staffLight.intensity = 1.9 + Math.sin(this.animTime * 3.1) * 0.3 + (this.castTimer > 0 ? 3.0 : 0);
    this.handLight.intensity = this.castTimer > 0 ? 6 : 0;
  }

  animate(dt) {
    const p = this.pose;
    const t = this.animTime;
    const runW = Math.min(1, this.speed / 9.0);
    const moving = this.speed > 0.35;
    p.run = lerp(p.run, moving ? runW : 0, dampen(dt, 8));
    p.lean = lerp(p.lean, moving ? runW * 0.16 : 0, dampen(dt, 6));
    p.glide = lerp(p.glide, this.gliding ? 1 : 0, dampen(dt, 5));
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

    // cloak: verlet cloth, driven by the world wind and the mage's speed
    this.stepCloth(dt);
    // hair catches the same wind
    if (this.rig.hair) {
      this.rig.hair.rotation.z = Math.sin(wind.time * 2.1) * 0.02 * wind.strength;
      this.rig.hair.rotation.x = -0.02 - wind.strength * 0.012 + Math.sin(wind.time * 3.3) * 0.01;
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
