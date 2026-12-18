// Fire magic: fireballs with a burning trail, and a meteor that falls from the
// sky. Explosions light the ground in real time and leave scorched earth.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';

// ------------------------------------------------------------------ textures
function radial(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) grd.addColorStop(p, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseSprite(size = 128, seed = 3) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = (n) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx, ny);
      const n = rnd(x * 0.09 + y * 0.13) * 0.5 + rnd(x * 0.23 - y * 0.17) * 0.5;
      const a = Math.max(0, 1 - r * 1.05) ** 2 * (0.55 + n * 0.75);
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

// ----------------------------------------------------------------- particles
class ParticlePool {
  constructor(scene, count, map, blending = THREE.AdditiveBlending, depthWrite = false) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.gravity = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.grow = new Float32Array(count);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3000);
    const vert = /* glsl */`
      attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
      varying vec3 vColor; varying float vAlpha;
      uniform float uPixelRatio;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * 300.0 / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
        vColor = aColor; vAlpha = aAlpha;
      }`;
    const frag = /* glsl */`
      varying vec3 vColor; varying float vAlpha;
      uniform sampler2D uMap;
      void main(){
        vec4 t = texture2D(uMap, gl_PointCoord);
        if (t.a * vAlpha < 0.004) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
      }`;
    this.uniforms = { uMap: { value: map }, uPixelRatio: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms,
      transparent: true, blending, depthWrite, depthTest: true,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.geo = g;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, size, life, gravity = 0, drag = 1.2, grow = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.size[i] = size;
    this.alpha[i] = 1;
    this.life[i] = life; this.maxLife[i] = life;
    this.gravity[i] = gravity; this.drag[i] = drag; this.grow[i] = grow;
  }

  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.gravity[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = k * k;
      this.size[i] += this.grow[i] * dt;
      if (this.life[i] <= 0) this.alpha[i] = 0;
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('aColor').needsUpdate = true;
    this.geo.getAttribute('aSize').needsUpdate = true;
    this.geo.getAttribute('aAlpha').needsUpdate = true;
  }
}

// ---------------------------------------------------------------- explosion
class Explosion {
  constructor(scene, pos, scale, big) {
    this.alive = true;
    this.t = 0;
    this.dur = big ? 1.5 : 0.95;
    this.scale = scale;
    this.pos = pos.clone();

    const map = radial([[0, 'rgba(255,255,240,1)'], [0.22, 'rgba(255,220,150,1)'], [0.5, 'rgba(255,130,40,0.75)'], [1, 'rgba(255,60,0,0)']], 256);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map, color: 0xffffff, blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, depthTest: true,
    }));
    this.flash.position.copy(pos);
    this.flash.scale.setScalar(scale * 1.4);
    scene.add(this.flash);

    this.shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(1.0, 0.42, 0.12) }, uAlpha: { value: 1 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying vec3 vN; varying vec3 vV;
          void main(){
            float f = pow(1.0 - abs(dot(vN, vV)), 3.4);
            // the fireball fades out at its feet so it never sits as a glass dome on the grass
            float h = clamp(vN.y * 0.5 + 0.5, 0.0, 1.0);
            float a = f * uAlpha * 0.34 * (0.35 + 0.65 * h);
            gl_FragColor = vec4(uColor * f * (0.45 + 0.55 * h), a);
          }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    this.shell.position.copy(pos);
    scene.add(this.shell);

    const ringGeo = new THREE.RingGeometry(0.93, 1.0, 64, 1);
    ringGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.45, 0.14), transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.ring.position.copy(pos).setY(pos.y + 0.15);
    scene.add(this.ring);

    this.light = new THREE.PointLight(0xff8a3a, 0, big ? 34 : 16, 2);
    this.light.position.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
    scene.add(this.light);
    this.night = 0;
    this.lightPeak = big ? 260 : 55;

    this.scene = scene;
    this.big = big;
  }

  update(dt) {
    this.t += dt;
    const t = this.t;
    const k = Math.min(1, t / this.dur);
    const s = this.scale;

    const flashScale = s * (1.1 + Math.pow(t, 0.5) * 2.9);
    this.flash.scale.setScalar(flashScale);
    this.flash.material.opacity = Math.max(0, 1 - t / 0.55);

    this.shell.scale.setScalar(s * (0.18 + Math.pow(t, 0.55) * 1.55));
    this.shell.material.uniforms.uAlpha.value = Math.max(0, 1 - t / this.dur * 1.5);

    this.ring.scale.setScalar(s * (0.4 + Math.pow(t, 0.6) * 4.2));
    this.ring.material.opacity = Math.max(0, 0.26 * (1 - t / 0.5));

    const lp = Math.max(0, 1 - t / 0.5);
    this.light.intensity = this.lightPeak * lp * lp * (1 + 2.2 * this.night);

    if (t >= this.dur) this.dispose();
  }

  dispose() {
    this.alive = false;
    this.scene.remove(this.flash, this.shell, this.ring, this.light);
    this.flash.material.map.dispose();
    this.flash.material.dispose();
    this.shell.geometry.dispose();
    this.shell.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}

// --------------------------------------------------------------- decal marks
class DecalPool {
  constructor(scene, field, count = 14) {
    this.scene = scene;
    this.field = field;
    this.items = [];
    this.cursor = 0;
    const tex = new THREE.CanvasTexture(document.createElement('canvas'));
    // simple scorch: soft dark disc with ragged edge
    const size = 128;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
        const r = Math.hypot(nx, ny);
        const n = Math.sin(x * 0.31 + y * 0.17) * Math.cos(y * 0.23 - x * 0.11) * 0.5 + 0.5;
        const a = Math.max(0, 1 - r * (0.75 + n * 0.55)) ** 1.4;
        img.data[i] = 14; img.data[i + 1] = 11; img.data[i + 2] = 9;
        img.data[i + 3] = a * 205;
      }
    }
    g.putImageData(img, 0, 0);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.tex = tex;
    for (let i = 0; i < count; i++) {
      const geo = new THREE.PlaneGeometry(1, 1, 6, 6);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false, opacity: 0,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      m.visible = false;
      m.renderOrder = 3;
      scene.add(m);
      this.items.push({ mesh: m, t: 0 });
    }
  }

  add(pos, radius) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    const m = it.mesh;
    m.visible = true;
    m.material.opacity = 0.92;
    m.position.copy(pos);
    m.position.y = this.field.sample(pos.x, pos.z) + 0.05;
    m.scale.set(radius * 2, 1, radius * 2);
    // conform the patch to the ground
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * radius * 2, z = p.getZ(i) * radius * 2;
      p.setY(i, this.field.sample(pos.x + x, pos.z + z) - m.position.y + 0.03);
    }
    p.needsUpdate = true;
    it.t = 0;
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.t += dt;
      // fade in quickly, hold, then slowly fade out
      const age = it.t;
      it.mesh.material.opacity = age < 0.3 ? 0.92 * (age / 0.3) : Math.max(0, 0.92 * (1 - (age - 40) / 12));
      if (age > 54) { it.mesh.visible = false; }
    }
  }
}

// --------------------------------------------------------------------- magic
export class Magic {
  constructor(scene, field, camera, quality) {
    this.scene = scene;
    this.field = field;
    this.camera = camera;
    this.quality = quality;
    this.particles = new ParticlePool(scene, quality.particles, noiseSprite(128, 3));
    this.smoke = new ParticlePool(scene, Math.floor(quality.particles * 0.5), radial([[0, 'rgba(90,86,82,0.55)'], [0.6, 'rgba(60,58,56,0.28)'], [1, 'rgba(40,38,36,0)']], 128), THREE.NormalBlending);
    this.projectiles = [];
    this.explosions = [];
    this.decals = new DecalPool(scene, field, 14);
    this.lights = [];
    for (let i = 0; i < (quality.lights || 2); i++) {
      const l = new THREE.PointLight(0xff7a2a, 0, 26, 2);
      l.visible = true;
      scene.add(l);
      this.lights.push({ light: l, busy: false });
    }
    this.fireSprite = radial([[0, 'rgba(255,255,245,1)'], [0.25, 'rgba(255,226,150,1)'], [0.55, 'rgba(255,130,40,0.85)'], [0.8, 'rgba(220,50,10,0.3)'], [1, 'rgba(120,20,0,0)']], 256);
    this.coreGeo = new THREE.IcosahedronGeometry(0.16, 2);
    this.meteorGeo = new THREE.IcosahedronGeometry(0.62, 2);
    this.coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.25, 0.4), toneMapped: false });
    this.cooldown = 0;
    this.meteorCooldown = 0;
    this.night = 0;
    this.flash = { pos: new THREE.Vector3(), color: new THREE.Color(1, 0.6, 0.25), power: 0 };
    this.wildfires = [];
    this.wildTex = radial([[0, 'rgba(255,240,200,1)'], [0.3, 'rgba(255,170,70,0.9)'], [0.65, 'rgba(230,70,10,0.45)'], [1, 'rgba(90,10,0,0)']], 128);
    this.wildLight = new THREE.PointLight(0xff7a2a, 0, 18, 2);
    scene.add(this.wildLight);
    this.onImpact = null;
    this.onCast = null;
    this.onProjectileHit = null;
  }

  spawnTrail(pos, dir, amount, heat = 1) {
    for (let i = 0; i < amount; i++) {
      const spread = 0.9;
      const vx = -dir.x * 2.2 + (Math.random() - 0.5) * spread * 2.4;
      const vy = -dir.y * 2.2 + (Math.random() - 0.5) * spread * 2.4 + 0.6;
      const vz = -dir.z * 2.2 + (Math.random() - 0.5) * spread * 2.4;
      const k = Math.random();
      this.particles.spawn(
        pos.x + (Math.random() - 0.5) * 0.18, pos.y + (Math.random() - 0.5) * 0.18, pos.z + (Math.random() - 0.5) * 0.18,
        vx, vy, vz,
        3.2 * heat, 1.15 * heat + k * 0.5, 0.28 + k * 0.5,
        0.32 + Math.random() * 0.3, 0.35 + Math.random() * 0.4, -1.2, 2.4
      );
    }
  }

  castFireball(origin, dir) {
    const lightSlot = this.lights.find((l) => !l.busy);
    if (lightSlot) { lightSlot.busy = true; lightSlot.light.intensity = 12; }
    const mesh = new THREE.Mesh(this.coreGeo, this.coreMat);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.fireSprite, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    sprite.scale.setScalar(1.7);
    mesh.add(sprite);
    this.projectiles.push({
      mesh, sprite, pos: origin.clone(), vel: dir.clone().multiplyScalar(38),
      life: 3.2, lightSlot, kind: 'fireball', heat: 1,
    });
    if (this.onCast) this.onCast('fireball');
  }

  castMeteor(target) {
    const start = target.clone().add(new THREE.Vector3(-26, 96, -20));
    const dir = new THREE.Vector3().subVectors(target, start).normalize();
    const lightSlot = this.lights.find((l) => !l.busy);
    if (lightSlot) { lightSlot.busy = true; lightSlot.light.intensity = 30; }
    const mesh = new THREE.Mesh(this.meteorGeo, this.coreMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.fireSprite, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    sprite.scale.setScalar(6.5);
    mesh.add(sprite);
    this.projectiles.push({
      mesh, sprite, pos: start.clone(), vel: dir.multiplyScalar(58),
      life: 4.5, lightSlot, kind: 'meteor', heat: 2.4,
      target: target.clone(),
    });
    if (this.onCast) this.onCast('meteor');
  }

  explode(pos, scale, big) {
    const e = new Explosion(this.scene, pos, scale, big);
    this.explosions.push(e);
    const n = Math.floor((big ? 120 : 55) * (this.quality.particles / 1400));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = Math.random() * Math.PI * 0.6;
      const sp = (big ? 16 : 9) * (0.35 + Math.random());
      const vx = Math.cos(a) * Math.cos(el) * sp;
      const vz = Math.sin(a) * Math.cos(el) * sp;
      const vy = Math.sin(el) * sp * (0.8 + Math.random() * 0.7);
      const k = Math.random();
      this.particles.spawn(
        pos.x, pos.y + 0.3, pos.z, vx, vy, vz,
        3.6, 1.5 + k, 0.35 + k * 0.65,
        (big ? 0.6 : 0.4) + Math.random() * 0.5,
        0.5 + Math.random() * 0.9, 9.5 * (big ? 1.1 : 0.9), 1.1
      );
    }
    // embers that float up afterwards
    for (let i = 0; i < n * 0.35; i++) {
      this.particles.spawn(
        pos.x + (Math.random() - 0.5) * 2, pos.y + Math.random() * 1.2, pos.z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2.5, 1.5 + Math.random() * 3.5, (Math.random() - 0.5) * 2.5,
        3.0, 0.9 + Math.random() * 0.6, 0.15,
        0.16 + Math.random() * 0.2, 1.4 + Math.random() * 1.8, -1.4, 0.5
      );
    }
    // smoke column
    const sn = big ? 14 : 7;
    for (let i = 0; i < sn; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * scale * 0.5;
      this.smoke.spawn(
        pos.x + Math.cos(a) * r, pos.y + 0.6 + Math.random() * 1.6, pos.z + Math.sin(a) * r,
        (Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 1.4,
        0.35, 0.34, 0.33, big ? 4.2 : 2.6, 2.2 + Math.random() * 1.8, -0.8, 0.4, big ? 2.4 : 1.4
      );
    }
    this.decals.add(pos, big ? 2.2 : 0.95 * scale);
    if (this.onImpact) this.onImpact(pos, big, scale);
  }

  setNight(n) { this.night = n; }

  // fire that catches the forest floor and crawls outward
  spreadFire(pos, scale = 1) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.2 + Math.random() * 4.4;
      const x = pos.x + Math.cos(a) * r;
      const z = pos.z + Math.sin(a) * r;
      const y = this.field.sample(x, z) + 0.35;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.wildTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.position.set(x, y, z);
      sp.scale.setScalar(1.1);
      this.scene.add(sp);
      this.wildfires.push({ sp, t: 0, life: 2.6 + Math.random() * 2.4, base: 0.9 + Math.random() * 0.7 });
    }
    this.wildLight.position.copy(pos).setY(pos.y + 1.4);
  }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    // the strongest fire light this frame, for shaders that do their own lighting
    let best = 0;
    this.flash.power = 0;
    for (const e of this.explosions) {
      const li = e.light.intensity;
      if (li > best) { best = li; this.flash.pos.copy(e.light.position); this.flash.power = li * (0.6 + 0.9 * this.night); }
    }
    for (const p of this.projectiles) {
      if (p.lightSlot) {
        const li = p.lightSlot.light.intensity;
        if (li > best * 0.6) { best = li; this.flash.pos.copy(p.lightSlot.light.position); this.flash.power = li * (0.5 + 0.9 * this.night); }
      }
    }
    this.meteorCooldown = Math.max(0, this.meteorCooldown - dt);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const speed = p.vel.length();
      // keep the last position so another system can test the swept segment
      if (this.onProjectileHit) {
        if (!p._prev) p._prev = new THREE.Vector3();
        p._prev.copy(p.pos);
      }
      p.vel.y -= (p.kind === 'meteor' ? 6 : 9) * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.sprite.scale.setScalar((p.kind === 'meteor' ? 6.5 : 1.7) * (0.9 + Math.sin(performance.now() * 0.02) * 0.08));
      const dir = p.vel.clone().normalize();
      const trailCount = p.kind === 'meteor' ? 5 : 3;
      this.spawnTrail(p.pos, dir, trailCount, p.heat);

      if (p.lightSlot) {
        p.lightSlot.light.position.copy(p.pos);
        p.lightSlot.light.intensity = p.kind === 'meteor' ? 30 : 7;
      }

      const groundH = (this.groundAt ? this.groundAt(p.pos.x, p.pos.z) : this.field.sample(p.pos.x, p.pos.z));
      let hit = false;
      let claim = null;
      // a bolt that reached a body detonates there instead of on the ground
      if (this.onProjectileHit) claim = this.onProjectileHit(p);
      if (claim) hit = true;
      if (p.pos.y <= groundH + 0.1) hit = true;
      if (p.pos.y <= WORLD.waterLevel - 0.5) hit = true;
      if (p.life <= 0) hit = true;
      if (hit) {
        const big = p.kind === 'meteor';
        const impactPos = claim ? claim.clone() : p.pos.clone();
        if (!claim && p.pos.y < groundH) impactPos.y = groundH + 0.2;
        this.explode(impactPos, big ? 3.4 : 1.0, big);
        if (p.kind === 'meteor') {
          // a second smaller blast a moment later
          setTimeout(() => this.explode(impactPos.clone(), 1.8, false), 190);
        }
        if (p.lightSlot) { p.lightSlot.busy = false; p.lightSlot.light.intensity = 0; }
        this.scene.remove(p.mesh);
        p.mesh.remove(p.sprite);
        p.sprite.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].update(dt);
      if (!this.explosions[i].alive) this.explosions.splice(i, 1);
    }
    // wildfires burn down and leave embers
    if (this.wildfires.length) {
      let lit = 0;
      for (let i = this.wildfires.length - 1; i >= 0; i--) {
        const w = this.wildfires[i];
        w.t += dt;
        const k = w.t / w.life;
        if (this.field.sample(w.sp.position.x, w.sp.position.z) < WORLD.waterLevel - 0.2) { w.t = w.life; }
        if (k >= 1) {
          this.scene.remove(w.sp);
          w.sp.material.dispose();
          this.wildfires.splice(i, 1);
          continue;
        }
        const flick = 0.75 + Math.sin(w.t * 14 + i) * 0.25;
        w.sp.scale.setScalar(w.base * (0.9 + k * 1.1) * flick);
        w.sp.material.opacity = (1 - k) * (0.85 + 0.2 * Math.sin(w.t * 9));
        lit++;
        if (Math.random() < dt * 2.2) {
          this.particles.spawn(w.sp.position.x, w.sp.position.y + 0.3, w.sp.position.z,
            (Math.random() - 0.5) * 1.2, 1.4 + Math.random() * 2.2, (Math.random() - 0.5) * 1.2,
            3.0, 1.0, 0.22, 0.16, 1.1, -1.2, 0.6);
        }
      }
      this.wildLight.intensity = lit > 0 ? (8 + 3 * Math.sin(performance.now() * 0.012)) * (1 + this.night) : 0;
      if (lit > 0) this.wildLight.position.y = this.field.sample(this.wildLight.position.x, this.wildLight.position.z) + 1.3;
    }
    this.particles.update(dt);
    this.smoke.update(dt);
    this.decals.update(dt);
  }

  setPixelRatio(r) {
    this.particles.uniforms.uPixelRatio.value = r;
    this.smoke.uniforms.uPixelRatio.value = r;
  }
}
