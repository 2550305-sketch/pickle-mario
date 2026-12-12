// The mage: a smooth robed figure with a wind-driven cloak, plus the third
// person controller that walks, runs, jumps, glides and swims.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;

function capsule(r, len, mat, seg = 10) {
  const g = new THREE.CapsuleGeometry(r, len, 6, seg);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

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
    this.shake = 0;

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    scene.add(this.root);

    const robeMat = new THREE.MeshStandardMaterial({ color: 0x7078c2, roughness: 0.84, metalness: 0.02 });
    const robeDark = new THREE.MeshStandardMaterial({ color: 0x4a5090, roughness: 0.9, metalness: 0.0 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8b06a, roughness: 0.38, metalness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b295, roughness: 0.68, metalness: 0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4c33, roughness: 0.85, metalness: 0.05 });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.25, metalness: 0.1,
    });
    this.materials = { robeMat, robeDark, trimMat, skinMat, woodMat };

    // ---- robe: a lathe with a flared hem, weighted so it sways when running
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const r = 0.20 + Math.pow(t, 2.4) * 0.30 + Math.sin(t * 3.1) * 0.02;
      pts.push(new THREE.Vector2(r, 0.06 + t * 1.18));
    }
    const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 26), robeMat);
    robe.castShadow = true; robe.receiveShadow = true;
    this.robe = robe;
    this.body.add(robe);

    // hem trim
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.018, 6, 30), trimMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.075;
    hem.castShadow = false;
    this.body.add(hem);

    // belt
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.032, 8, 26), trimMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.86;
    this.body.add(belt);

    // ---- torso / shoulders
    const chest = capsule(0.19, 0.22, robeMat, 12);
    chest.position.y = 1.24;
    chest.scale.set(1.12, 1.0, 0.82);
    this.body.add(chest);
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), robeDark);
      pad.position.set(0.2 * s, 1.36, 0);
      pad.scale.set(1.05, 0.9, 1.0);
      pad.castShadow = true;
      this.body.add(pad);
    }

    // ---- head + hood
    const head = new THREE.Group();
    head.position.y = 1.52;
    this.head = head;
    this.body.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), skinMat);
    skull.position.y = 0.02;
    skull.castShadow = true;
    head.add(skull);

    const face = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), new THREE.MeshStandardMaterial({ color: 0x1a1526, roughness: 0.9 }));
    face.position.set(0, 0.015, 0.045);
    face.scale.set(1, 1.05, 0.55);
    head.add(face);

    // glowing eyes
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0xffb066, emissive: 0xff7a20, emissiveIntensity: 3.0, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), this.eyeMat);
      eye.position.set(0.038 * s, 0.03, 0.088);
      head.add(eye);
    }

    // hood: open at the face
    const hoodGeo = new THREE.SphereGeometry(0.165, 18, 14, Math.PI * 0.62, Math.PI * 1.76, 0, Math.PI * 0.92);
    const hood = new THREE.Mesh(hoodGeo, robeDark);
    hood.position.set(0, 0.045, -0.045);
    hood.scale.set(1.06, 1.12, 1.14);
    hood.rotation.x = -0.16;
    hood.castShadow = true;
    head.add(hood);

    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 12, 3, true), robeDark);
    hoodPeak.position.set(0, 0.14, -0.06);
    hoodPeak.rotation.x = 0.42;
    hoodPeak.castShadow = true;
    head.add(hoodPeak);

    // ---- arms
    const mkArm = (side) => {
      const g = new THREE.Group();
      g.position.set(0.21 * side, 1.33, 0);
      const upper = capsule(0.062, 0.28, robeMat, 8);
      upper.position.y = -0.18;
      g.add(upper);
      const fore = new THREE.Group();
      fore.position.y = -0.34;
      const foreM = capsule(0.052, 0.26, robeMat, 8);
      foreM.position.y = -0.15;
      fore.add(foreM);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
      hand.position.y = -0.3;
      hand.castShadow = true;
      fore.add(hand);
      g.add(fore);
      this.body.add(g);
      return { group: g, fore, hand };
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);
    this.armR.group.rotation.z = -0.12;

    // ---- staff in the right hand
    const staff = new THREE.Group();
    staff.position.set(0, -0.3, 0.02);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.55, 8), woodMat);
    shaft.position.y = 0.18;
    shaft.castShadow = true;
    staff.add(shaft);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03 + i * 0.004, 0.007, 5, 10), trimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.72 + i * 0.05;
      staff.add(ring);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), trimMat);
    crown.position.y = 0.99;
    crown.rotation.x = Math.PI * 0.35;
    staff.add(crown);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), this.crystalMat);
    gem.position.y = 0.99;
    gem.name = 'staffGem';
    staff.add(gem);
    this.staffGem = gem;
    const staffLight = new THREE.PointLight(0xff7a20, 2.4, 6, 2);
    staffLight.position.y = 0.99;
    staff.add(staffLight);
    this.staffLight = staffLight;
    this.armR.fore.add(staff);
    this.staff = staff;

    // ---- boots
    this.legs = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(0.11 * s, 0.78, 0);
      const boot = capsule(0.075, 0.4, robeDark, 8);
      boot.position.y = -0.32;
      g.add(boot);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.19), robeDark);
      foot.position.set(0, -0.56, 0.03);
      g.add(foot);
      g.visible = false;
      this.body.add(g);
      this.legs.push(g);
    }

    // ---- cloak: a sheet hanging from the shoulders, deformed every frame
    const cols = quality.cloakCols, rows = 12;
    this.cloak = { cols, rows, base: [], geom: null };
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array((cols + 1) * (rows + 1) * 3);
    const uvs = new Float32Array((cols + 1) * (rows + 1) * 2);
    const idx = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const k = j * (cols + 1) + i;
        uvs[k * 2] = i / cols; uvs[k * 2 + 1] = j / rows;
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x8189d6, roughness: 0.8, metalness: 0.03, side: THREE.DoubleSide,
    });
    this.cloakMat = cloakMat;
    const cloakMesh = new THREE.Mesh(g, cloakMat);
    cloakMesh.castShadow = true;
    cloakMesh.receiveShadow = true;
    this.cloak.geom = g;
    this.cloak.mesh = cloakMesh;
    this.body.add(cloakMesh);
    // rest shape
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols - 0.5;
        this.cloak.base.push({ u, v, y: lerp(1.44, 0.18, v), x: u * lerp(0.44, 0.86, v), z: -0.12 - Math.abs(u) * 0.1 - v * 0.04 });
      }
    }

    this.handLight = new THREE.PointLight(0xff8a3a, 0.0, 5, 2);
    this.body.add(this.handLight);

    this.tmpV = new THREE.Vector3();
    this.anim = { lean: 0, stride: 0, armSwing: 0, bob: 0, glide: 0, swim: 0, cast: 0 };
  }

  get headPos() {
    return this.root.position.clone().setY(this.pos.y + 1.62);
  }

  handWorld(out = new THREE.Vector3()) {
    this.armR.fore.getWorldPosition(out);
    return out;
  }

  update(dt, input, camera) {
    const field = this.field;
    const move = input.move;               // {x, z} in camera space, len <= 1
    const sprint = input.sprint;
    const inWaterHere = field.sample(this.pos.x, this.pos.z) < WORLD.waterLevel - 0.75;

    // camera relative basis
    const yaw = camera.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let wx = fx * -move.z + rx * move.x;
    let wz = fz * -move.z + rz * move.x;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }

    this.swimming = inWaterHere && this.pos.y < WORLD.waterLevel + 0.05;
    const groundSpeed = this.swimming ? 3.4 : (sprint ? 8.6 : 5.0);
    const accel = this.onGround || this.swimming ? 16 : 6.5;

    const targetVX = wx * groundSpeed * (this.gliding ? 1.25 : 1);
    const targetVZ = wz * groundSpeed * (this.gliding ? 1.25 : 1);
    this.vel.x += (targetVX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (targetVZ - this.vel.z) * Math.min(1, accel * dt);

    // gravity, jump, glide
    const groundY = field.sample(this.pos.x, this.pos.z);
    if (this.swimming) {
      const floatY = WORLD.waterLevel - 0.25 + Math.sin(this.animTime * 2.2) * 0.03;
      this.vel.y += (floatY - this.pos.y) * 9 * dt - this.vel.y * 3 * dt;
      this.gliding = false;
    } else {
      this.vel.y -= 24 * dt;
      if (input.jumpPressed && this.onGround) {
        this.vel.y = 8.6;
        this.onGround = false;
        this.jumpFlash = true;
      }
      // hold jump in the air to spread a glide
      const wantGlide = input.jumpHeld && !this.onGround && this.vel.y < 1.5 && (this.pos.y - groundY) > 2.2;
      this.gliding = wantGlide;
      if (this.gliding) {
        this.vel.y = Math.max(this.vel.y - 24 * dt, -3.1);
        this.vel.y = lerp(this.vel.y, -2.6, Math.min(1, 2.5 * dt));
        // gliding adds a gentle forward push
        if (wl > 0.05) {
          this.vel.x += wx * 9 * dt;
          this.vel.z += wz * 9 * dt;
          const s = Math.hypot(this.vel.x, this.vel.z);
          const maxS = 13.5;
          if (s > maxS) { this.vel.x *= maxS / s; this.vel.z *= maxS / s; }
        }
      }
    }

    // integrate with slope blocking
    const stepX = this.vel.x * dt;
    const stepZ = this.vel.z * dt;
    const nextX = this.pos.x + stepX;
    const nextZ = this.pos.z + stepZ;
    const nextGround = field.sample(nextX, nextZ);
    const rise = nextGround - groundY;
    const dist = Math.hypot(stepX, stepZ);
    const blocked = this.onGround && dist > 0.0001 && rise > dist * 1.25 && rise > 0.22;
    if (!blocked) {
      this.pos.x = nextX; this.pos.z = nextZ;
    } else {
      this.vel.x *= 0.2; this.vel.z *= 0.2;
    }
    // world bounds
    const lim = WORLD.size / 2 - 12;
    this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
    this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));

    const gY = field.sample(this.pos.x, this.pos.z);
    this.pos.y += this.vel.y * dt;
    if (!this.swimming && this.pos.y <= gY) {
      this.pos.y = gY;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (!this.swimming && this.pos.y > gY + 0.02) {
      this.onGround = false;
    }
    if (inWaterHere && this.pos.y < WORLD.waterLevel + 0.6) this.onGround = false;

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.animTime += dt;
    if (this.castTimer > 0) this.castTimer -= dt;

    // face movement direction
    if (this.speed > 0.4) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 9 * dt);
    } else if (input.looking && Math.hypot(input.lookDelta.x, input.lookDelta.y) > 2) {
      // face where the camera looks when standing still
      const want = camera.yaw + Math.PI;
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 3 * dt);
    }

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.animate(dt, camera);
    this.staffLight.intensity = 2.0 + Math.sin(this.animTime * 3.1) * 0.35 + (this.castTimer > 0 ? 3.5 : 0);
  }

  animate(dt, camera) {
    const a = this.anim;
    const t = this.animTime;
    const runW = Math.min(1, this.speed / 8.6);
    const moving = this.speed > 0.35;

    a.lean = lerp(a.lean, moving ? runW * 0.16 : 0, Math.min(1, 6 * dt));
    a.glide = lerp(a.glide, this.gliding ? 1 : 0, Math.min(1, 5 * dt));
    a.swim = lerp(a.swim, this.swimming ? 1 : 0, Math.min(1, 5 * dt));
    a.cast = lerp(a.cast, this.castTimer > 0 ? 1 : 0, Math.min(1, 10 * dt));

    const stride = Math.sin(t * (6 + runW * 4)) * runW;
    a.stride = stride;

    // body bob and lean
    let bob = Math.abs(Math.sin(t * (6 + runW * 4))) * 0.05 * runW;
    if (!this.onGround && !this.swimming) bob = this.gliding ? 0.02 : 0.0;
    if (this.swimming) bob = Math.sin(t * 2.2) * 0.02;
    this.body.position.y = bob;
    this.body.rotation.x = a.lean + a.glide * 0.42 + a.swim * 0.55;
    this.body.rotation.z = Math.sin(t * 3.1) * 0.012 * (1 - a.glide);

    // cloak: billow with speed, wind and the glide pose
    const verts = this.cloak.geom.getAttribute('position');
    const base = this.cloak.base;
    const wind = 0.35 + Math.sin(t * 0.8) * 0.1;
    const spread = a.glide * 1.0 + a.swim * 0.6 + runW * 0.45;
    for (let j = 0; j <= this.cloak.rows; j++) {
      for (let i = 0; i <= this.cloak.cols; i++) {
        const k = j * (this.cloak.cols + 1) + i;
        const b = base[k];
        const wave = Math.sin(b.v * 3.4 - t * 3.2 + b.u * 2.0) * 0.055
          + Math.sin(b.u * 5.0 + t * 1.7 - b.v * 2.0) * 0.035;
        const flare = Math.pow(b.v, 1.5);
        const x = b.x * (1 + flare * spread * 1.15) + wave * (0.5 + flare);
        const y = b.y - flare * (0.12 + spread * 0.18) + this.body.position.y;
        const z = b.z - flare * (0.30 + spread * 0.95) - runW * flare * 0.22
          + wave * (0.4 + flare) + Math.sin(t * 1.3 + b.u * 3) * 0.02 * wind;
        verts.setXYZ(k, x, y, z);
      }
    }
    verts.needsUpdate = true;
    this.cloak.geom.computeVertexNormals();

    // arms
    const swing = stride * 0.55;
    const armL = this.armL.group, armR = this.armR.group;
    const baseZ = 0.16 + a.glide * 1.05 + a.swim * 0.75;
    armL.rotation.z = baseZ + swing * 0.35;
    armR.rotation.z = -baseZ - swing * 0.35 - a.cast * 0.35;
    armL.rotation.x = -swing * 0.8;
    armR.rotation.x = swing * 0.8 - a.cast * 1.55 - a.glide * 0.35;
    this.armL.fore.rotation.x = -0.25 - a.glide * 0.25 + Math.abs(swing) * 0.3;
    this.armR.fore.rotation.x = -0.3 - a.cast * 0.5 - a.glide * 0.2;

    // staff tilt: upright when idle, swept back when running
    this.staff.rotation.x = lerp(0.06, -0.5, Math.min(1, runW + a.glide));
    this.staff.position.y = -0.3;

    // head looks slightly ahead and dips when gliding
    this.head.rotation.x = -a.lean * 0.5 - a.glide * 0.35 + Math.sin(t * 1.1) * 0.01;
    this.head.rotation.y = Math.sin(t * 0.6) * 0.04;

    // legs appear under the hem when running or airborne
    const legW = Math.max(runW, (this.onGround ? 0 : 1) * 0.8);
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i];
      leg.visible = legW > 0.12;
      const s = i === 0 ? 1 : -1;
      leg.rotation.x = stride * 0.95 * s + (this.gliding ? 0.5 : 0) + (this.swimming ? 0.2 : 0);
      leg.rotation.z = (this.gliding ? 0.25 * s : 0);
    }

    // staff gem glow follows the mood
    const gem = this.crystalMat;
    gem.emissiveIntensity = 1.6 + Math.sin(t * 2.4) * 0.35 + a.cast * 3.0 + a.glide * 0.5;
  }
}

// -------------------------------------------------------------- camera rig
export class ThirdPersonCamera {
  constructor(camera, field) {
    this.camera = camera;
    this.field = field;
    this.yaw = Math.PI;
    this.pitch = 0.3;          // camera elevation above the shoulder line
    this.dist = 4.6;
    this.target = new THREE.Vector3();
    this.shake = 0;
    this.fovBase = camera.fov;
    this.cur = new THREE.Vector3().copy(camera.position);
  }

  addShake(v) { this.shake = Math.min(1.2, this.shake + v); }

  update(dt, player, input, zoom = 1) {
    const sens = 0.0026;
    this.yaw -= input.lookDelta.x * sens;
    this.pitch += input.lookDelta.y * sens;
    this.pitch = Math.max(-1.05, Math.min(1.2, this.pitch));
    input.lookDelta.set(0, 0);

    const damping = 1 - Math.pow(0.0008, dt);
    this.target.lerp(new THREE.Vector3(player.pos.x, player.pos.y + 1.5, player.pos.z), Math.min(1, 14 * dt));

    // sprint pulls the camera back a touch, glide widens it
    const wantDist = (4.4 + (player.speed > 7 ? 0.55 : 0) + (player.gliding ? 1.1 : 0)) * zoom;
    this.dist = lerp(this.dist, wantDist, Math.min(1, 3 * dt));

    const cy = Math.cos(this.pitch), sy = Math.sin(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cy, sy, Math.cos(this.yaw) * cy);
    const pos = this.target.clone().addScaledVector(dir, this.dist);
    // keep the camera above the ground and out of the grass
    const gh = this.field.sample(pos.x, pos.z) + (this.pitch < 0.1 ? 0.45 : 1.05);
    if (pos.y < gh) pos.y = gh;

    this.camera.position.lerp(pos, Math.min(1, 12 * dt));
    const look = this.target.clone();
    this.camera.lookAt(look);

    if (this.shake > 0.001) {
      const s = this.shake * 0.11;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.rotation.z += (Math.random() - 0.5) * s * 0.09;
      this.shake *= Math.pow(0.0015, dt);
      if (this.shake < 0.001) this.shake = 0;
    }
    // subtle speed fov
    const wantFov = this.fovBase + (player.gliding ? 6 : 0) + Math.min(4, player.speed * 0.25);
    this.camera.fov = lerp(this.camera.fov, wantFov, Math.min(1, 2 * dt));
    this.camera.updateProjectionMatrix();
  }
}
