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
    // set from the game once the road network exists: gives the beds their speed
    this.roads = null;
    this.roadHere = 0;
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
    // the frost ridge: the grade under his feet and the breath it costs to run up it
    this.uphill = 0;
    this.traitKey = null;
    this.stamina = 1;
    this.winded = false;
    // weather from the Ash Dunes (set each frame by main): sandstorm drag &
    // push, and the scorch of heat past the threshold
    this.stormSlow = 0;
    this.windDrift = null;
    this.overheat = false;
    this.onWinded = null;
    // rising air: the glowcap grove's updrafts hand this to the wings each frame
    this.updraftLift = 0;
    this.platforms = null;        // mushroom caps, root ramps and boughs the mage may stand on
    this.blockers = null;         // soft cylindrical blockers (the World Tree trunk)
    // the rock floor of a place that is not the heightfield (the crystal cavern):
    // returns a height, or null where the land above is still what he stands on
    this.groundOverride = null;
    // what the cape's hem keeps out of: the mage's own ground, not the surface
    // 30 m above a cavern ceiling (a hem shoved up by the hill never comes down)
    this.clothField = {
      sample: (x, z) => {
        if (this.groundOverride) {
          const o = this.groundOverride(x, z);
          if (typeof o === 'number') return o;
        }
        return this.field.sample(x, z);
      },
    };
    this.onPlatform = null;
    this.speed = 0;
    this.animTime = 0;
    this.castTimer = 0;
    this.landTimer = 0;
    this.landImpact = 0;
    this.airTime = 0;
    this.stridePhase = 0;
    // slide: a low skid with its own momentum
    this.sliding = false;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.slideSpeed = 0;
    this.slideDir = new THREE.Vector3(0, 0, 1);
    this.castAnim = null;
    // title screen: he sits on a stone with his eyes shut until the player
    // wakes the ember in them
    this.sit = 0;            // 1 = seated on the title rock
    this.eyeOpen = 1;        // 0 = lids shut
    this.eyeGlow = 0;        // ember light in the irises
    this.titleLift = 0;      // 1 = his head comes up as the eyes open

    this.rig = buildHumanoid({
      cloth: 0x5d6480, clothDark: 0x424a63, gold: 0xb08f52,
      skin: 0xd8ab8b, hair: 0x34281f, height: 1.79, hood: false, robe: true,
      leather: 0x4d3828, steel: 0xa8aeb6, detail: quality.charDetail ?? 1,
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
      { a: V(-0.20, 1.40, -0.01), b: V(-0.20, 1.40, -0.01), r: 0.104, sx: 1.0, sz: 1.0 },
      { a: V(0.20, 1.40, -0.01), b: V(0.20, 1.40, -0.01), r: 0.104, sx: 1.0, sz: 1.0 },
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
      color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 1.05, roughness: 0.28, metalness: 0.1,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), this.crystalMat);
    gem.position.y = 1.11;
    staff.add(gem);
    this.staffGem = gem;
    // a candle, not a torch: the gem lights the hand and the staff head, and the
    // bloom pass picks up a glint — never a screen-filling flare
    this.staffLight = new THREE.PointLight(0xff7a20, 0.42, 4.2, 2);
    this.staffLight.position.y = 1.11;
    staff.add(this.staffLight);
    this.rig.armR.wrist.add(staff);
    this.staff = staff;

    // hand glow for casting
    this.handLight = new THREE.PointLight(0xff8a3a, 0, 3.4, 2);
    this.rig.armR.wrist.add(this.handLight);

    // the ember that wakes in the eyes: a small warm light on the face
    this.eyeLight = new THREE.PointLight(0xffb060, 0, 0.55, 2);
    this.eyeLight.position.set(0, -0.012, 0.16);
    this.rig.head.add(this.eyeLight);

    this.pose = { lean: 0, glide: 0, swim: 0, cast: 0, run: 0, slide: 0, air: 0 };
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

  // the ground under a point: the land itself, or the top of a platform when
  // the mage is above one: a giant mushroom cap (disc) or a World Tree root /
  // bough (a straight ramp segment with a rounded crown)
  groundAt(x, z, y) {
    let g = this.field.sample(x, z);
    if (this.groundOverride) {
      const o = this.groundOverride(x, z, y);
      if (typeof o === 'number') g = o;
    }
    const ps = this.platforms;
    if (ps && ps.length) {
      this.onPlatform = null;
      for (const p of ps) {
        let top;
        if (p.kind === 'ramp') {
          const vx = p.bx - p.ax, vz = p.bz - p.az;
          const L2 = vx * vx + vz * vz || 1;
          const t = ((x - p.ax) * vx + (z - p.az) * vz) / L2;
          if (t < 0 || t > 1) continue;
          const cx = p.ax + vx * t, cz = p.az + vz * t;
          const d = Math.hypot(x - cx, z - cz);
          if (d > p.w) continue;
          top = p.ay + (p.by - p.ay) * t - (p.camber || 0) * Math.pow(d / p.w, 2);
        } else {
          const d = Math.hypot(x - p.x, z - p.z);
          if (d > p.r) continue;
          top = p.y - (p.dome || 0) * Math.pow(d / p.r, 2);
        }
        if (top > g && y >= top - 1.1) { g = top; this.onPlatform = p; }
      }
    }
    return g;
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
    const lift = this.updraftLift || 0;
    // the rising air of the grove: under the wings it carries the mage up hard
    const liftBoost = lift > 0.5 ? 1 + Math.min(0.20, lift * 0.012) : 1;
    // over the ridge the wind is at the wings' back: a little faster than the low country
    const ridgeWind = this.traitKey === 'mountain' ? 1.06 : 1;
    const want = (boost ? 23.5 : 15.5) * liftBoost * ridgeWind * (1 + Math.max(0, dive) * 0.20 + Math.min(0, dive) * 0.10) * (this.glideSpeedMul || 1);
    if (wl > 0.05) {
      const k = Math.min(1, 3.4 * dt);
      this.vel.x += (wx * want - this.vel.x) * k;
      this.vel.z += (wz * want - this.vel.z) * k;
    } else {
      // no stick input: keep flying the line, bleeding a little speed
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const dx = sp > 0.2 ? this.vel.x / sp : Math.sin(this.yaw);
      const dz = sp > 0.2 ? this.vel.z / sp : Math.cos(this.yaw);
      // inside a draught the wings are not carrying him forward: the air takes the
      // speed off him so the column can hold him while he climbs
      const keep = lift > 0.5 ? sp * 0.965 : Math.max(10.5, sp - 2.4 * dt);
      this.vel.x = dx * keep;
      this.vel.z = dz * keep;
    }
    // the rising air of the grove: under the wings it carries the mage up hard.
    // A draught pulls him in toward its heart, so he climbs inside it instead of
    // shooting straight out of the column the moment he opens the wings.
    if (lift > 0.5) {
      const ax = this.updraftAxis;
      if (ax) {
        const dx = ax.x - this.pos.x, dz = ax.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.4) {
          // the column breathes him in toward its heart as he climbs
          const pull = Math.min(18, lift * 1.15);
          this.vel.x += (dx / d) * pull * dt;
          this.vel.z += (dz / d) * pull * dt;
        }
        // and it holds him: a draught is not a runway, so his ground speed bleeds
        // off while he is inside it (he can still steer out with the stick)
        const bleed = 1 - Math.min(0.75, 2.4 * dt * (wl > 0.05 ? 0.45 : 1));
        this.vel.x *= bleed;
        this.vel.z *= bleed;
      }
      const sp0 = Math.hypot(this.vel.x, this.vel.z);
      const capSp = 9.0;
      if (sp0 > capSp) { this.vel.x *= capSp / sp0; this.vel.z *= capSp / sp0; }
    }
    // no climbing under the wings — unless the air itself is rising: an updraft
    // turns the glide into a climb instead of a fall
    const targetVy = lift > 0.5
      ? lift - dive * 2.2
      : Math.min(-0.6, -2.1 - dive * 4.8 - (boost ? 0.4 : 0));
    this.vel.y += (targetVy - this.vel.y) * Math.min(1, (lift > 0.5 ? 3.6 : 2.6) * dt);
    // do not let the last two metres turn into a slam
    if (this.pos.y - groundY < 2.2 && this.vel.y < -2.4) this.vel.y = -2.4;
    this.glideTime += dt;
  }

  // ------------------------------------------------------------- slide
  // C: from a run the mage drops into a low skid. It carries more speed than
  // running, decays with friction, and can be steered a little; a jump breaks
  // out of it.
  trySlide() {
    if (!this.onGround || this.swimming || this.glideDeployed) return false;
    if (this.slideTimer > 0 || this.slideCooldown > 0) return false;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp < 2.4) return false;
    this.slideDir.set(this.vel.x, 0, this.vel.z).normalize();
    this.slideSpeed = Math.max(sp * 1.16, 9.2);
    this.slideTimer = 0.95;
    this.slideCooldown = 1.85 * (this.slideCdScale || 1);
    this.sliding = true;
    this.slideStart = this.slideSpeed;
    return true;
  }

  endSlide(cancel = false) {
    if (!this.sliding) return;
    this.sliding = false;
    this.slideTimer = 0;
    if (cancel) this.slideCooldown = Math.min(this.slideCooldown, 0.45);
  }

  stepSlide(dt, input) {
    this.slideTimer -= dt;
    // downhill adds speed, uphill eats it; on the frost ridge the grade bites harder
    const n = this.field.normal(this.pos.x, this.pos.z, this._slideN || (this._slideN = new THREE.Vector3()));
    const ridge = this.traitKey === 'mountain' ? 1.45 : 1;
    const fall = -(n.x * this.slideDir.x + n.z * this.slideDir.z) * 6.5 * ridge;
    // the road holds a slide longer: less bite from grass and stones
    const road = this.roads ? this.roads.walkAt(this.pos.x, this.pos.z) : 0;
    this.slideSpeed -= (5.4 - Math.min(1.4, road * 1.8) + fall) * dt;
    // a little steering, the body still follows the slide line
    const steer = input.move ? input.move.x : 0;
    if (Math.abs(steer) > 0.05) {
      const a = steer * 1.35 * dt;
      const cs = Math.cos(a), sn = Math.sin(a);
      const dx = this.slideDir.x * cs - this.slideDir.z * sn;
      const dz = this.slideDir.x * sn + this.slideDir.z * cs;
      this.slideDir.set(dx, 0, dz).normalize();
    }
    if (this.slideSpeed < 4.2 || this.slideTimer <= 0) {
      this.endSlide();
      return;
    }
    this.vel.x = this.slideDir.x * this.slideSpeed;
    this.vel.z = this.slideDir.z * this.slideSpeed;
  }

  // ------------------------------------------------------------- casting
  // the projectile leaves at the end of the wind-up, not the instant the key
  // goes down, so the staff is already up when the fire appears
  beginCast(kind) {
    const fire = kind !== 'meteor';
    const dur = fire ? 0.52 : 1.02;
    const windup = fire ? 0.15 : 0.42;
    this.castAnim = { kind: fire ? 'fire' : 'meteor', t: 0, dur };
    return windup;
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
    // the title's night wind: it combs the hair back off the face and lifts the cape
    if (this.extraAir) air.add(this.extraAir);
    const heat = this.castTimer > 0 ? Math.min(1, this.castTimer / 0.3) : 0;
    const land = this.landTimer > 0 ? Math.min(1, this.landTimer / 0.22) : 0;
    // under the wings the air is pushed down past the body and lifts the cloth
    if (this.glideDeployed) air.y += 2.2 + Math.min(5.0, this.updraftLift * 0.35);
    const ctx = {
      air, heat, land,
      field: this.clothField || this.field,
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

  // ------------------------------------------------------------- title pose
  setEyeOpen(v) {
    this.eyeOpen = Math.max(0, Math.min(1, v));
    if (this.rig.setEyeOpen) this.rig.setEyeOpen(this.eyeOpen);
  }

  setEyeGlow(v) {
    this.eyeGlow = Math.max(0, v);
    if (this.rig.setEyeGlow) this.rig.setEyeGlow(this.eyeGlow);
    this.eyeLight.intensity = this.eyeGlow * 0.012;
  }

  // the title: no physics, just breath, cloth and the seated pose
  updateIdle(dt, opts = {}) {
    this.speed = 0;
    this.animTime += dt;
    if (opts.sit !== undefined) this.sit = opts.sit;
    this.animate(dt, opts.camRig || null);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
  }

  // blend the whole rig toward sitting on a low stone: hips dropped, thighs
  // forward, shins down, forearms on the knees, head bowed
  applySeatedPose(w) {
    if (w <= 0.001) return;
    const r = this.rig;
    const mix = (obj, key, target) => { obj[key] = lerp(obj[key], target, w); };
    const l = this.rig.legL, rr = this.rig.legR, aL = this.rig.armL, aR = this.rig.armR;
    // the seat
    r.hips.position.y = lerp(r.hips.position.y, 0.455 * r.scale, w);
    r.hips.position.z = lerp(r.hips.position.z || 0, -0.06, w);
    r.hips.position.x = lerp(r.hips.position.x, 0, w);
    mix(r.hips.rotation, 'y', 0.10);
    mix(r.hips.rotation, 'z', 0.02);
    // the back bows a little, the shoulders carry the arms
    const lift = this.titleLift || 0;
    mix(r.spine.rotation, 'x', lerp(0.17, 0.05, lift));
    mix(r.spine.rotation, 'y', 0.05);
    mix(r.spine.rotation, 'z', -0.015);
    mix(r.neck.rotation, 'x', lerp(0.11, -0.03, lift));
    mix(r.head.rotation, 'x', lerp(0.17, -0.10, lift));
    mix(r.head.rotation, 'y', lerp(-0.08, -0.02, lift));
    mix(r.head.rotation, 'z', 0.03);
    // left leg folded a touch tighter than the right
    mix(l.hip.rotation, 'x', -1.46); mix(l.hip.rotation, 'z', -0.15);
    mix(l.knee.rotation, 'x', 1.34); mix(l.ankle.rotation, 'x', 0.16);
    mix(rr.hip.rotation, 'x', -1.33); mix(rr.hip.rotation, 'z', 0.19);
    mix(rr.knee.rotation, 'x', 1.44); mix(rr.ankle.rotation, 'x', 0.10);
    // hands resting on the thighs (the staff is swapped for a planted one)
    mix(aL.shoulder.rotation, 'x', -0.62); mix(aL.shoulder.rotation, 'z', -0.20);
    mix(aL.elbow.rotation, 'x', -0.92); mix(aL.wrist.rotation, 'x', 0.10);
    mix(aR.shoulder.rotation, 'x', -0.50); mix(aR.shoulder.rotation, 'z', 0.22);
    mix(aR.elbow.rotation, 'x', -0.86); mix(aR.wrist.rotation, 'x', 0.06);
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
    this.traitKey = terr ? terr.key : null;
    const slope = field.slope(this.pos.x, this.pos.z);
    // the grade ahead: how much of the step climbs (rise over run along travel)
    let uphill = 0;
    if (this.onGround && wl > 0.02) {
      const nrm = field.normal(this.pos.x, this.pos.z, this._nrm || (this._nrm = new THREE.Vector3()));
      const ny = Math.max(0.25, nrm.y);
      const gx = -nrm.x / ny, gz = -nrm.z / ny;
      uphill = (gx * wx + gz * wz) / Math.max(1e-4, wl);
    }
    this.uphill = uphill;
    const inMountain = this.traitKey === 'mountain';
    const terrMul = terr ? speedFactor(terr, slope, this.onGround, uphill) : 1;
    // what the workshops, the chapels and the finished missions have made of his stride
    const boon = (this.boonSpeed && this.boonSpeed !== 1 ? this.boonSpeed : 1) * (this.questSpeed || 1);
    // out of breath on the climb: no sprint until he has caught it again
    if (this.winded && this.stamina >= 0.32) this.winded = false;
    const canSprint = sprint && !this.winded;
    // a kept road is faster than raw ground: harder footing, no tussocks
    this.roadHere = this.roads && this.onGround && !this.swimming ? this.roads.walkAt(this.pos.x, this.pos.z) : 0;
    const roadMul = 1 + 0.14 * Math.min(1, Math.max(0, (this.roadHere - 0.12) / 0.55));
    // the storm drags at every step, and heat past the threshold slows the legs
    const weatherMul = (1 - 0.20 * (this.stormSlow || 0)) * (this.overheat ? 0.80 : 1);
    const groundSpeed = (this.swimming ? 3.2 : (canSprint ? 9.0 : 4.8)) * terrMul * roadMul * weatherMul * boon;
    const accel = this.onGround || this.swimming ? 15 : 6.0;

    // ---- slide: C drops into a fast low skid on the ground
    if (input.slidePressed) this.trySlide();
    if (this.sliding) {
      this.stepSlide(dt, input);
      if (this.sliding && input.jumpPressed && this.onGround) {
        this.endSlide(true);
        this.vel.y = 7.2;
        this.onGround = false;
        this.airTime = 0;
      }
    } else if (this.slideCooldown > 0) {
      this.slideCooldown -= dt;
    }

    // the sandstorm blows along the wind: a push on the ground that is hard to
    // walk against and carries him along when it is at his back
    const drift = (this.onGround && !this.sliding && !this.swimming && this.windDrift) ? this.windDrift : null;
    const targetVX = wx * groundSpeed * (this.gliding ? 1.3 : 1) * (this.castAnim ? 0.55 : 1) + (drift ? drift.x : 0);
    const targetVZ = wz * groundSpeed * (this.gliding ? 1.3 : 1) * (this.castAnim ? 0.55 : 1) + (drift ? drift.z : 0);
    // under the wings the glide model owns the horizontal velocity, and a slide
    // keeps its own momentum
    if (!this.glideDeployed && !this.sliding) {
      this.vel.x += (targetVX - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (targetVZ - this.vel.z) * Math.min(1, accel * dt);
    }

    const groundY = this.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.05);
    if (this.swimming) {
      const floatY = WORLD.waterLevel - 0.32 + Math.sin(this.animTime * 2.1) * 0.03;
      this.vel.y += (floatY - this.pos.y) * 9 * dt - this.vel.y * 3 * dt;
      this.glideDeployed = false;
      this.gliding = false;
    } else {
      if (!this.glideDeployed) this.vel.y -= 24 * dt;
      // the rising air takes some of his weight even with the wings folded: it
      // holds him up at a walking pace, and lets go above the column
      if (!this.glideDeployed && !this.onGround && !this.onPlatform && this.updraftLift > 0.5) {
        const want = Math.min(3.6, this.updraftLift * 0.22);
        if (this.vel.y < want) this.vel.y = Math.min(want, this.vel.y + 26 * dt);
      }
      if (input.jumpPressed) {
        if (this.onGround) {
          // a leap off a steep slope starts lower, and on the ridge it costs breath
          this.vel.y = 8.4 - Math.max(0, uphill) * (inMountain ? 1.1 : 0);
          if (inMountain && uphill > 0.22) this.stamina = Math.max(0, this.stamina - 0.05);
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
    const nextGround = this.groundAt(nextX, nextZ, this.pos.y + 0.05);
    const rise = nextGround - groundY;
    const dist = Math.hypot(stepX, stepZ);
    if (!(this.onGround && dist > 0.0001 && rise > dist * 1.3 && rise > 0.25)) {
      this.pos.x = nextX; this.pos.z = nextZ;
    } else {
      this.vel.x *= 0.15; this.vel.z *= 0.15;
    }
    // soft walls: the World Tree trunk pushes the mage out of its bark
    if (this.blockers && this.blockers.length) {
      for (const b of this.blockers) {
        if (this.pos.y + 0.9 < b.y0 || this.pos.y > b.y1) continue;
        const dx = this.pos.x - b.x, dz = this.pos.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d < b.r && d > 1e-4) {
          const k = b.r / d;
          this.pos.x = b.x + dx * k;
          this.pos.z = b.z + dz * k;
          const nx = dx / d, nz = dz / d;
          const vn = this.vel.x * nx + this.vel.z * nz;
          if (vn < 0) { this.vel.x -= vn * nx; this.vel.z -= vn * nz; }
        }
      }
    }
    // the land is a disc: the far rim is impassable rock, this is only the last guard
    const lim = WORLD.radius - 12;
    const rr = Math.hypot(this.pos.x, this.pos.z);
    if (rr > lim) {
      const k = lim / rr;
      this.pos.x *= k; this.pos.z *= k;
      this.vel.x *= 0.2; this.vel.z *= 0.2;
    }

    const gY = this.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.05);
    this.pos.y += this.vel.y * dt;
    if (!this.swimming && this.pos.y <= gY) {
      if (!this.onGround && this.vel.y < -3.5) {
        this.landTimer = 0.26;
        this.landImpact = Math.min(1, (-this.vel.y - 3.5) / 11);
      }
      if (this.glideDeployed) {
        // touching down folds the wings; a fast arrival still reads as a landing
        if (this.vel.y < -2.0) this.landTimer = Math.max(this.landTimer, 0.18);
        this.retractGlide('land');
      }
      this.pos.y = gY;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (!this.swimming && this.pos.y > gY + 0.02) {
      if (this.onGround) this.airTime = 0;
      this.onGround = false;
    }
    if (!this.onGround) this.airTime += dt;
    else this.airTime = 0;
    if (waterHere && this.pos.y < WORLD.waterLevel + 0.6) this.onGround = false;

    // breath: a sprint up the ridge burns it, wings and standing still give it back
    if (inMountain) {
      const sprintingUp = canSprint && !this.swimming && !this.sliding && this.onGround && uphill > 0.04;
      let drain = 0, rec = 0.20;
      if (sprintingUp) drain = 0.20 + Math.min(1.4, uphill) * 0.34;
      else if (canSprint && this.speed > 5 && this.onGround && !this.sliding) drain = 0.05;
      else if (this.glideDeployed || this.swimming) rec = 0.34;
      else if (this.speed < 0.5) rec = 0.36;
      else if (this.sliding) rec = 0.30;
      this.stamina = Math.max(0, Math.min(1, this.stamina + (rec - drain) * dt));
      if (this.stamina <= 0.001 && !this.winded) {
        this.winded = true;
        if (this.onWinded) this.onWinded();
      }
    } else {
      if (this.stamina < 1) this.stamina = Math.min(1, this.stamina + 0.42 * dt);
      if (this.winded && this.stamina >= 0.32) this.winded = false;
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.animTime += dt;
    if (this.castTimer > 0) this.castTimer -= dt;
    if (this.landTimer > 0) this.landTimer -= dt;
    if (this.lockCooldown > 0) this.lockCooldown -= dt;
    if (this.castAnim) {
      this.castAnim.t += dt;
      if (this.castAnim.t >= this.castAnim.dur) this.castAnim = null;
    }

    // first person has no visible body, and shift lock puts the mouse on the
    // mage himself: in both the body is square to the look direction, so walking
    // sideways is a strafe instead of a turn
    const faceLook = camera.shiftLock || (camera.modeBlend || 0) > 0.5;
    if (this.sliding) {
      // the body keeps facing the line of the slide
      const want = Math.atan2(this.slideDir.x, this.slideDir.z);
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 16 * dt);
    } else if (faceLook) {
      const want = camera.yaw + Math.PI;
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, (camera.shiftLock ? 11 : 16) * dt);
    } else if (this.speed > 0.4) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, 10 * dt);
    }

    // how much of the motion is sideways in his own frame (1 = pure strafe)
    const lat = this.speed > 0.25
      ? (this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw)) / this.speed
      : 0;
    this.strafe = lerp(this.strafe || 0, lat, dampen(dt, 9));

    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.animate(dt, camera);
    this.staffLight.intensity = this.staff.visible
      ? 0.42 + Math.sin(this.animTime * 3.1) * 0.06 + (this.castTimer > 0 ? 0.75 : 0)
      : 0;
    this.handLight.intensity = this.castTimer > 0 ? 2.6 : 0;
  }

  animate(dt, camRig) {
    const p = this.pose;
    const t = this.animTime;
    const speed = this.speed;
    const runW = Math.min(1, speed / 9.0);
    const moving = speed > 0.32 && this.onGround;
    p.run = lerp(p.run, this.onGround ? Math.min(1, runW * 1.15) : p.run * 0.9, dampen(dt, 8));
    p.lean = lerp(p.lean, moving ? 0.06 + runW * 0.18 : 0, dampen(dt, 5));
    p.glide = lerp(p.glide, this.glideDeployed ? 1 : 0, dampen(dt, 5));
    p.swim = lerp(p.swim, this.swimming ? 1 : 0, dampen(dt, 5));
    p.slide = lerp(p.slide, this.sliding ? 1 : 0, dampen(dt, this.sliding ? 16 : 9));
    p.air = lerp(p.air, (!this.onGround && !this.glideDeployed && !this.swimming) ? 1 : 0, dampen(dt, 9));

    // stride: the phase advances with ground speed so the feet do not skate
    const strideLen = 1.55 + speed * 0.24;
    if (this.onGround && speed > 0.32) this.stridePhase += dt * (speed / strideLen) * Math.PI * 2;
    const phase = this.stridePhase;
    const breath = Math.sin(t * 1.55);
    const idle = Math.max(0, 1 - p.run * 1.6) * (1 - p.slide) * (1 - p.glide) * (1 - p.swim);
    const landing = this.landTimer > 0 ? (this.landTimer / 0.26) * this.landImpact : 0;
    const s = this.rig.scale;

    // ---- hips: bob with the stride, drop for the slide and the landing
    const bob = (0.5 - 0.5 * Math.cos(phase * 2)) * (0.010 + 0.026 * p.run);
    this.rig.hips.position.y = 0.94 * s - bob
      - p.slide * 0.56 - landing * 0.20 + p.air * 0.02
      + breath * 0.0035 * idle;
    this.rig.hips.position.x = Math.sin(phase) * 0.018 * p.run + Math.sin(t * 0.37) * 0.010 * idle;
    // a strafe leans him into the side step instead of turning him
    const strafe = (this.strafe || 0) * p.run * (1 - p.slide);
    this.rig.hips.rotation.y = Math.sin(phase) * 0.10 * p.run * (1 - p.slide) - strafe * 0.16;
    this.rig.hips.rotation.z = Math.sin(phase) * 0.025 * p.run * (1 - p.slide) + p.slide * 0.10 - strafe * 0.05;

    // ---- spine: lean into the run, arch on the glide, lay back in the slide
    const castTwist = this.castPose ? this.castPose.twist : 0;
    const castPitch = this.castPose ? this.castPose.pitch : 0;
    this.rig.spine.rotation.x = p.lean + p.glide * 0.30 + p.swim * 0.55
      - p.slide * 0.42 + p.air * 0.06 - landing * 0.34 + castPitch
      + breath * 0.008 * idle;
    this.rig.spine.rotation.y = -Math.sin(phase) * 0.075 * p.run * (1 - p.slide) + castTwist;
    this.rig.spine.rotation.z = -Math.sin(phase) * 0.028 * p.run * (1 - p.slide) + p.slide * 0.06 - strafe * 0.07;
    this.rig.spine.position.y = breath * 0.006 * idle;

    // ---- shoulders rise and fall with the breath
    const shRise = breath * 0.010 * idle - p.glide * 0.02;
    this.rig.armL.shoulder.position.y = 0.44 + shRise;
    this.rig.armR.shoulder.position.y = 0.44 + shRise;

    // ---- legs
    for (let i = 0; i < 2; i++) {
      const leg = i === 0 ? this.rig.legL : this.rig.legR;
      const ph = phase + (i === 0 ? 0 : Math.PI);
      const swing = Math.sin(ph);
      const lift = Math.max(0, Math.sin(ph + 0.55));
      // run: hips drive the thigh, the knee folds on the recovery, the ankle rolls
      let hipX = swing * 0.70 * p.run - 0.02;
      let kneeX = -(0.10 + 0.95 * Math.pow(lift, 1.35) * p.run + 0.18 * p.run);
      let ankX = -swing * 0.16 * p.run + 0.06;
      // air: the legs tuck under and trail a little
      const tuck = p.air * (i === 0 ? 0.42 : 0.28);
      hipX += tuck * 0.55 - 0.05 * p.air;
      kneeX -= tuck * 1.15;
      ankX += 0.20 * p.air;
      // glide: legs trail behind, slightly apart
      hipX += p.glide * (i === 0 ? 0.30 : 0.18) - p.glide * 0.12;
      kneeX -= p.glide * (i === 0 ? 0.30 : 0.45);
      // swim
      hipX += p.swim * Math.sin(t * 3.2 + i * 2.4) * 0.28;
      kneeX -= p.swim * 0.35;
      // slide: left leg shoots forward, right folds under
      const slideHip = i === 0 ? -1.30 : -0.30;
      const slideKnee = i === 0 ? -0.12 : -1.85;
      const slideAnk = i === 0 ? 0.34 : 0.16;
      hipX = lerp(hipX, slideHip, p.slide);
      kneeX = lerp(kneeX, slideKnee, p.slide);
      ankX = lerp(ankX, slideAnk, p.slide);
      // landing: both knees give
      kneeX -= landing * (i === 0 ? 0.75 : 0.55);
      hipX -= landing * 0.22;
      leg.hip.rotation.x = hipX;
      // sideways: the outside leg swings out, the inside one trails
      const side = (i === 0 ? 1 : -1) * strafe;
      leg.hip.rotation.z = (i === 0 ? -1 : 1) * (0.02 + p.run * 0.02 + p.slide * 0.05) + side * 0.16;
      leg.knee.rotation.x = kneeX;
      leg.ankle.rotation.x = ankX;
    }

    // ---- arms
    for (let i = 0; i < 2; i++) {
      const arm = i === 0 ? this.rig.armL : this.rig.armR;
      const side = i === 0 ? -1 : 1;
      const ph = phase + (i === 0 ? Math.PI : 0);
      const swing = Math.sin(ph) * p.run;
      let shX = swing * 0.64;
      let shZ = side * (0.09 + 0.02 * p.run) + side * 0.10 * p.run;
      let elX = -(0.16 + Math.abs(swing) * 0.45 + 0.55 * p.run);
      let wrX = 0.04 + Math.sin(t * 0.8 + i) * 0.01 * idle;
      // idle: the staff hand drifts a little
      shX += Math.sin(t * 0.62 + i * 1.7) * 0.012 * idle;
      // air: arms come out for balance
      shX -= 0.25 * p.air;
      shZ += side * 0.35 * p.air;
      elX -= 0.25 * p.air;
      // glide: arms spread under the wings
      shX -= 0.42 * p.glide;
      shZ += side * 0.95 * p.glide;
      elX -= 0.30 * p.glide;
      // swim
      shZ += side * 0.55 * p.swim;
      // slide: the staff arm trails back, the other reaches ahead
      shX = lerp(shX, i === 1 ? 0.95 : -0.85, p.slide);
      shZ = lerp(shZ, side * 0.42, p.slide);
      elX = lerp(elX, i === 1 ? -0.30 : -0.55, p.slide);
      // casting overrides the staff arm (and both for the meteor)
      if (this.castPose) {
        const cp = this.castPose;
        if (i === 1) {
          shX = lerp(shX, cp.armX, cp.weight);
          shZ = lerp(shZ, cp.armZ, cp.weight);
          elX = lerp(elX, cp.elbowX, cp.weight);
          wrX = lerp(wrX, cp.wristX, cp.weight);
        } else if (cp.both) {
          shX = lerp(shX, cp.armX - 0.15, cp.weight);
          shZ = lerp(shZ, -cp.armZ, cp.weight);
          elX = lerp(elX, cp.elbowX - 0.1, cp.weight);
        }
      }
      // landing: the arms swing forward to catch the weight
      shX -= landing * 0.45;
      arm.shoulder.rotation.x = shX;
      arm.shoulder.rotation.z = shZ;
      arm.elbow.rotation.x = elX;
      arm.wrist.rotation.x = wrX;
    }

    // ---- head and neck: stay level while the body works
    const headSteady = -this.rig.spine.rotation.x * 0.55;
    this.rig.neck.rotation.x = headSteady - p.glide * 0.20 + Math.sin(t * 1.1) * 0.010 * idle
      + p.slide * 0.34 + landing * 0.16;
    this.rig.neck.rotation.y = -this.rig.spine.rotation.y * 0.5;
    this.rig.head.rotation.y = Math.sin(t * 0.42) * 0.06 * idle + (this.castPose ? this.castPose.headY : 0);
    this.rig.head.rotation.x = (this.castPose ? this.castPose.headX : 0) + p.slide * 0.10;

    // sitting on the title stone: the pose above is standing, so fold the body
    // into the seat on top of it
    this.applySeatedPose(this.sit);

    // cloak and hair follow the body through the air it moves in
    this.stepCloakAndHair(dt, camRig);

    // ether wings: unfold/fold, flicker and shed motes
    if (this.wings) {
      this.wings.setDeployed(this.glideDeployed || !!this.showcaseWings);
      this.wings.update(dt, { speed: this.speed, glide: this.glideDeployed, time: t });
    }

    // staff angle follows the arm
    this.staff.rotation.x = 0.1 - p.run * 0.5 - p.glide * 0.28 - p.slide * 0.35
      + (this.castPose ? this.castPose.staffX : 0);
    this.crystalMat.emissiveIntensity = 0.95 + Math.sin(t * 2.4) * 0.14 + p.cast * 1.15 + p.glide * 0.2;
  }

  // the pose the upper body takes for the spell being cast: a short draw back,
  // a thrust at the release, then a recoil that settles
  get castPose() {
    const a = this.castAnim;
    if (!a) return null;
    const u = Math.min(1, a.t / a.dur);
    if (a.kind === 'meteor') {
      // both arms lift the staff overhead, then drive it down
      const up = u < 0.42 ? smooth01(u / 0.42) : Math.max(0, 1 - (u - 0.42) / 0.16);
      const drive = u < 0.42 ? 0 : Math.max(0, 1 - (u - 0.42) / 0.30);
      const settle = u < 0.72 ? 0 : 1 - (u - 0.72) / 0.28;
      return {
        weight: Math.min(1, u * 6),
        armX: -2.25 * up - 0.55 * drive,
        armZ: 0.42 * up,
        elbowX: -0.75 * up - 0.1,
        wristX: -0.2 * up,
        staffX: -0.55 * up + 0.5 * drive,
        twist: -0.18 * up,
        pitch: -0.22 * up + 0.34 * drive + settle * 0,
        headX: 0.28 * up - 0.25 * drive,
        headY: 0,
        both: true,
      };
    }
    const draw = u < 0.30 ? smooth01(u / 0.30) : 0;
    const k = Math.max(0, (u - 0.30) / 0.70);
    const thrust = u < 0.30 ? 0 : -1.55 * Math.exp(-4.2 * k) * Math.cos(3.4 * k);
    return {
      weight: Math.min(1, u * 8),
      armX: 0.42 * draw + thrust,
      armZ: 0.20 * draw + 0.10 * thrust,
      elbowX: -0.55 * draw - 0.15 * Math.abs(thrust),
      wristX: -0.35 * draw - 0.4 * thrust,
      staffX: -0.30 * draw - 0.55 * thrust,
      twist: -0.16 * draw + 0.10 * thrust,
      pitch: -0.05 * draw + 0.06 * thrust,
      headX: -0.04 * draw,
      headY: 0,
      both: false,
    };
  }
}

function smooth01(x) { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }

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
    // what the boom is kept above: the land by default, or the rock floor of a
    // place that is not the heightfield (the crystal cavern)
    this.groundAt = null;
  }

  toggleMode() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
    return this.mode;
  }

  addShake(v) { this.shake = Math.min(1.4, this.shake + v); }

  update(dt, player, input) {
    const sens = 0.0026 * (input.lookSensitivity || 1);
    this.pitch += input.lookDelta.y * sens;
    this.pitch = Math.max(-0.95, Math.min(1.22, this.pitch));
    if (this.shiftLock) {
      // shift lock: the mage leads and the boom settles behind his shoulders.
      // The mouse has already turned him (main.js), so the camera only follows.
      let d = (player.yaw - Math.PI) - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * dampen(dt, 11 + 16 * this.modeBlend);
    } else {
      this.yaw -= input.lookDelta.x * sens;
    }
    input.lookDelta.set(0, 0);

    this.modeBlend = lerp(this.modeBlend, this.mode === 'first' ? 1 : 0, dampen(dt, 7));

    // first person rides the head, and a slide takes the head down with the body
    const duck = (player.pose ? player.pose.slide : 0) * 0.62;
    const headY = player.pos.y + 1.59 - duck;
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
    const gy = this.groundAt ? this.groundAt(thirdPos.x, thirdPos.z) : this.field.sample(thirdPos.x, thirdPos.z);
    const gh = gy + (this.pitch < 0.1 ? 0.5 : 1.02);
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
