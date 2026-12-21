// Wildfire: fire that leaves the spell and takes the wood. A fireball or a meteor
// that lands on dry floor light the ferns and the litter; the flame then walks
// from cell to cell with the wind, climbs the trunks it finds, throws its own
// light on the ground, smokes, crackles and finally leaves a scar of ash that
// the wood slowly grows over again.
//
// Everything is capped by the quality tier: cells, particles, lights and ash, so
// a burning forest is a sight and not a frame drop.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { forestDensity } from './forest.js';
import { wind } from './wind.js';
import { sfx } from './sfx.js';

const CELL = 4.4;

// ------------------------------------------------------------------ textures
function radialSprite(stops, size = 128) {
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

function flameSprite(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx, ny * 0.9);
      const n = rnd(x * 0.11 + y * 0.17) * 0.5 + rnd(x * 0.27 - y * 0.19) * 0.5;
      const a = Math.max(0, 1 - r * 1.1) ** 1.7 * (0.6 + n * 0.75);
      img.data[i] = 255; img.data[i + 1] = 240; img.data[i + 2] = 214;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ashTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx, ny);
      const n = Math.sin(x * 0.41 + y * 0.23) * Math.cos(y * 0.31 - x * 0.17) * 0.5 + 0.5;
      const edge = Math.max(0, 1 - r * (0.72 + n * 0.55)) ** 1.25;
      // pale flecks of ash over blackened ground
      const fleck = n > 0.72 ? 60 : 0;
      img.data[i] = 16 + fleck; img.data[i + 1] = 13 + fleck * 0.95; img.data[i + 2] = 11 + fleck * 0.9;
      img.data[i + 3] = edge * 225;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------- flame particles
class FlamePool {
  constructor(scene, count, map) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.grav = new Float32Array(count);
    this.drag = new Float32Array(count);
    this.grow = new Float32Array(count);
    this.cursor = 0;
    this.live = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
    this.uniforms = { uMap: { value: map }, uPixel: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vC; varying float vA;
        uniform float uPixel;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(70.0, aSize * uPixel * 150.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          vC = aColor; vA = aAlpha;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        uniform sampler2D uMap;
        void main(){
          vec4 t = texture2D(uMap, gl_PointCoord);
          if (t.a * vA < 0.004) discard;
          gl_FragColor = vec4(vC * t.rgb, t.a * vA);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = g;
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, size, life, grav = -2.0, drag = 1.6, grow = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.size[i] = size; this.alpha[i] = 1;
    this.life[i] = life; this.maxLife[i] = life;
    this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }

  update(dt) {
    let live = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      live++;
      const k = this.life[i] / this.maxLife[i];
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = Math.min(1, k * 2.2) * k;
      this.size[i] += this.grow[i] * dt;
    }
    this.live = live;
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('aColor').needsUpdate = true;
    this.geo.getAttribute('aSize').needsUpdate = true;
    this.geo.getAttribute('aAlpha').needsUpdate = true;
  }
}

// ---------------------------------------------------------------- ash scars
class AshPool {
  constructor(scene, field, count) {
    this.scene = scene;
    this.field = field;
    this.items = [];
    this.cursor = 0;
    const tex = ashTexture(128);
    this.tex = tex;
    for (let i = 0; i < count; i++) {
      const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false, opacity: 0,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      }));
      m.visible = false;
      m.renderOrder = 3;
      scene.add(m);
      this.items.push({ mesh: m, t: 0, hold: 40 });
    }
  }

  add(x, z, radius) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    const m = it.mesh;
    m.visible = true;
    m.material.opacity = 0.0;
    const cy = this.field.sample(x, z) + 0.04;
    m.position.set(x, cy, z);
    m.scale.set(radius * 2, 1, radius * 2);
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i) * radius * 2, pz = p.getZ(i) * radius * 2;
      p.setY(i, this.field.sample(x + px, z + pz) - cy + 0.03);
    }
    p.needsUpdate = true;
    it.t = 0;
    it.hold = 34 + Math.random() * 22;
  }

  update(dt) {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.t += dt;
      const a = it.t;
      it.mesh.material.opacity = a < 1.2 ? 0.86 * (a / 1.2) : Math.max(0, 0.86 * (1 - (a - it.hold) / 10));
      if (a > it.hold + 10) it.mesh.visible = false;
    }
  }

  get live() { let n = 0; for (const it of this.items) if (it.mesh.visible) n++; return n; }
}

// ------------------------------------------------------------------- the fire
const TIER = {
  ultra: { cells: 8, flames: 140, lights: 1, ash: 6, trees: 2, rate: 4, spread: 0.26 },
  low: { cells: 16, flames: 480, lights: 1, ash: 18, trees: 3, rate: 5.5, spread: 0.30 },
  medium: { cells: 32, flames: 900, lights: 2, ash: 30, trees: 6, rate: 8.0, spread: 0.34 },
  high: { cells: 58, flames: 1600, lights: 3, ash: 44, trees: 10, rate: 10.0, spread: 0.38 },
};

export class Wildfire {
  constructor(scene, field, magic, tier = 'medium', opts = {}) {
    this.scene = scene;
    this.field = field;
    this.magic = magic;
    this.roads = opts.roads || null;
    this.scatter = opts.scatter || null;
    this.cfg = TIER[tier] || TIER.medium;
    this.flames = new FlamePool(scene, this.cfg.flames, flameSprite(128));
    this.ash = new AshPool(scene, field, this.cfg.ash);
    this.cells = new Map();
    this.burnt = new Map();
    this.trees = [];
    this.lights = [];
    for (let i = 0; i < this.cfg.lights; i++) {
      const l = new THREE.PointLight(0xff7a2a, 0, 24, 2);
      l.castShadow = false;
      scene.add(l);
      this.lights.push(l);
    }
    this.spreadT = 0;
    this.audioT = 0;
    this.time = 0;
    this.stats = { lit: 0, spread: 0, burnedOut: 0, regrown: 0, peak: 0, ash: 0, treesLit: 0 };
    this.onSpread = null;
    this.bright = { pos: new THREE.Vector3(), power: 0 };
    this._iconT = 0;
  }

  setTier(tier) {
    this.cfg = TIER[tier] || TIER.medium;
    this.flames.points.visible = true;
  }

  setPixelRatio(r) { this.flames.uniforms.uPixel.value = r; }

  // how much food the wood offers at a point: ferns, litter, dry moss
  fuelAt(x, z) {
    if (this.roads && this.roads.at(x, z) > 0.30) return 0;
    const h = this.field.sample(x, z);
    if (h < WORLD.waterLevel + 0.25) return 0;
    const d = forestDensity(x, z);
    // grass and scrub outside the deep wood still catch, just weakly
    return Math.min(1, d * 1.15);
  }

  key(x, z) {
    return Math.round(x / CELL) + ',' + Math.round(z / CELL);
  }

  burningCount() { return this.cells.size; }

  // one floor cell alight at (x,z); returns false if there is nothing to burn
  lightCell(x, z, heat = 1) {
    const k = this.key(x, z);
    if (this.cells.has(k)) {
      const c = this.cells.get(k);
      c.heat = Math.min(1.6, c.heat + 0.25);
      c.life = Math.max(c.life, 2.6 + Math.random() * 3.4);
      return true;
    }
    if (this.burnt.has(k)) return false;
    const fuel = this.fuelAt(x, z);
    if (fuel < 0.06) return false;
    if (this.cells.size >= this.cfg.cells) return false;
    const y = this.field.sample(x, z);
    const cell = {
      x, z, y, key: k, t: 0, fuel,
      life: (3.4 + Math.random() * 3.8) * (0.8 + fuel * 0.7),
      heat: Math.min(1.7, heat), emit: 0, smokeT: 0, emberT: 0,
    };
    this.cells.set(k, cell);
    this.stats.lit++;
    this.stats.peak = Math.max(this.stats.peak, this.cells.size);
    // a trunk within reach takes the fire up with it
    if (this.scatter && this.trees.length < this.cfg.trees && Math.random() < 0.55) {
      const near = this.scatter.treesNear(x, z, 5.2);
      if (near.length) {
        const t = near[Math.floor(Math.random() * near.length)];
        this.lightTree(t);
      }
    }
    if (this.onSpread && this.cells.size === 4) this.onSpread('catch');
    return true;
  }

  lightTree(t) {
    if (this.trees.length >= this.cfg.trees) return;
    if (this.trees.some((b) => Math.abs(b.x - t.x) < 0.5 && Math.abs(b.z - t.z) < 0.5)) return;
    this.trees.push({ x: t.x, z: t.z, y: t.y, h: t.h || 10, kind: t.kind || 'tree', t: 0, life: 7 + Math.random() * 5, emit: 0 });
    this.stats.treesLit++;
  }

  // what a spell does when it lands: a ring of cells, a trunk if it was close
  ignite(pos, radius = 2.2, heat = 1) {
    if (!pos) return 0;
    let lit = 0;
    const r = Math.max(1.4, radius);
    const steps = Math.max(1, Math.round((r * 2) / CELL) + 1);
    for (let i = -steps; i <= steps; i++) {
      for (let j = -steps; j <= steps; j++) {
        const x = pos.x + i * CELL * 0.7;
        const z = pos.z + j * CELL * 0.7;
        const d = Math.hypot(x - pos.x, z - pos.z);
        if (d > r) continue;
        if (Math.random() < 0.35 + 0.5 * (1 - d / r)) {
          if (this.lightCell(x, z, heat)) lit++;
        }
      }
    }
    if (this.scatter) {
      const near = this.scatter.treesNear(pos.x, pos.z, r + 1.5);
      for (const t of near.slice(0, 2)) this.lightTree(t);
    }
    // a landing bolt always shows a flame even where the floor is bare
    if (lit === 0) {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * 1.6;
        this.flames.spawn(pos.x + Math.cos(a) * rr, pos.y + 0.25, pos.z + Math.sin(a) * rr,
          (Math.random() - 0.5) * 2, 1.4 + Math.random() * 2.4, (Math.random() - 0.5) * 2,
          3.0, 1.25, 0.35, 0.5 + Math.random() * 0.5, 0.4 + Math.random() * 0.5);
      }
    }
    return lit;
  }

  // the walk of the fire: one cell to its neighbours, downwind first
  spreadStep() {
    if (!this.cells.size) return 0;
    let started = 0;
    const list = [...this.cells.values()];
    const wd = wind.dir;                     // Vector2
    for (const c of list) {
      if (c.t < 0.7) continue;
      if (this.cells.size >= this.cfg.cells) break;
      const push = 0.5 + 0.5 * (c.fuel || 0.5);
      if (Math.random() > this.cfg.spread * push) continue;
      // eight neighbours, weighted toward where the wind is going
      let bx = 0, bz = 0, best = -9;
      for (let n = 0; n < 8; n++) {
        const a = (n / 8) * Math.PI * 2;
        const dx = Math.cos(a), dz = Math.sin(a);
        const align = dx * (wd ? wd.x : 0) + dz * (wd ? wd.y : 0);
        const score = align * 1.35 + Math.random() * 1.1;
        if (score > best) { best = score; bx = dx; bz = dz; }
      }
      const nx = c.x + bx * CELL, nz = c.z + bz * CELL;
      if (this.burnt.has(this.key(nx, nz))) continue;
      if (this.lightCell(nx, nz, Math.min(1.2, c.heat * 0.9))) started++;
    }
    if (started) {
      this.stats.spread += started;
      if (this.onSpread && this.stats.spread === 2) this.onSpread('spread');
    }
    return started;
  }

  update(dt, ctx = {}) {
    this.time += dt;
    const cam = ctx.camera;
    const px = ctx.playerPos ? ctx.playerPos.x : (cam ? cam.position.x : 0);
    const pz = ctx.playerPos ? ctx.playerPos.z : (cam ? cam.position.z : 0);
    const py = ctx.playerPos ? ctx.playerPos.y : 0;
    const night = ctx.night || 0;

    // fire walks on its own clock, a little faster in a wind
    this.spreadT -= dt;
    if (this.spreadT <= 0) {
      this.spreadT = 0.55;
      this.spreadStep();
    }

    const rate = this.cfg.rate * 2.0 * (ctx.particlesScale || 1);
    let lit = 0;
    let hottest = null;
    for (const [k, c] of this.cells) {
      c.t += dt;
      const kk = c.t / c.life;
      if (kk >= 1) {
        // burnt out: a scar, a last puff of smoke, and the fuel is gone for a while
        this.cells.delete(k);
        this.ash.add(c.x, c.z, 1.5 + Math.random() * 1.8);
        this.stats.burnedOut++;
        this.stats.ash = this.ash.live;
        this.burnt.set(k, this.time + 22 + Math.random() * 18);
        if (this.magic && this.magic.smoke) {
          for (let i = 0; i < 2; i++) {
            this.magic.smoke.spawn(c.x + (Math.random() - 0.5) * 1.5, c.y + 0.5, c.z + (Math.random() - 0.5) * 1.5,
              (Math.random() - 0.5) * 0.8, 1.0 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8,
              0.33, 0.32, 0.31, 2.4, 1.8 + Math.random() * 1.4, -0.6, 0.5, 1.4);
          }
        }
        continue;
      }
      lit++;
      // the flame grows, holds and dies back
      const grow = Math.min(1, c.t / 0.7) * (1 - Math.pow(kk, 3));
      const inten = grow * c.heat * (0.82 + 0.18 * Math.sin(c.t * 11 + c.x));
      c.emit += rate * inten * dt;
      const n = Math.floor(c.emit);
      c.emit -= n;
      const scale = ctx.particleScale || 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * 0.55;
        const up = 1.1 + Math.random() * 2.6;
        const hot = Math.random();
        // the flame is a column: some motes sit low in the body, some leap up
        const hi = (i % 3) / 3;
        // a tall flame: the first particles are near-white, the last are embers
        const r = 2.2 * (0.5 + hot * 0.8);
        const g2 = 0.42 + hot * 0.9;
        const b = 0.06 + hot * hot * 0.30;
        this.flames.spawn(
          c.x + Math.cos(a) * rr, c.y + 0.10 + hi * 1.15 + Math.random() * 0.22, c.z + Math.sin(a) * rr,
          Math.cos(a) * 0.45 * (0.4 + Math.random()), up * scale, Math.sin(a) * 0.45 * (0.4 + Math.random()),
          r, g2, b,
          (0.22 + Math.random() * 0.34) * (0.8 + inten * 0.5) * scale,
          0.28 + Math.random() * 0.38 + inten * 0.14,
          -3.0, 1.8, 0.55
        );
      }
      // smoke: thicker where the wood burns hotter
      c.smokeT -= dt;
      const camDist = Math.hypot(c.x - px, c.z - pz);
      if (c.smokeT <= 0 && this.magic && this.magic.smoke && camDist > 9) {
        c.smokeT = 0.14 + Math.random() * 0.2;
        this.magic.smoke.spawn(
          c.x + (Math.random() - 0.5) * 1.1, c.y + 0.9 + Math.random() * 0.8, c.z + (Math.random() - 0.5) * 1.1,
          (Math.random() - 0.5) * 0.9 + (wind.dir ? wind.dir.x * 0.6 : 0),
          1.0 + Math.random() * 1.5,
          (Math.random() - 0.5) * 0.9 + (wind.dir ? wind.dir.y * 0.6 : 0),
          0.42, 0.41, 0.40, 1.6 + inten * 0.9, 2.0 + Math.random() * 1.4, -0.7, 0.45, 1.0
        );
      }
      // drifting embers
      c.emberT -= dt;
      if (c.emberT <= 0) {
        c.emberT = 0.22 + Math.random() * 0.4;
        this.flames.spawn(
          c.x + (Math.random() - 0.5) * 1.2, c.y + 0.7 + Math.random() * 1.2, c.z + (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 2.0 + (wind.dir ? wind.dir.x * 1.6 : 0),
          1.8 + Math.random() * 3.2,
          (Math.random() - 0.5) * 2.0 + (wind.dir ? wind.dir.y * 1.6 : 0),
          2.9, 1.1, 0.22, 0.11 + Math.random() * 0.1, 1.6 + Math.random() * 1.8, -1.1, 0.35
        );
      }
      if (!hottest || inten > hottest.inten) {
        hottest = { x: c.x, y: c.y, z: c.z, inten };
      }
    }

    // trunks alight: flame runs up the bark and the crown glows
    for (let i = this.trees.length - 1; i >= 0; i--) {
      const t = this.trees[i];
      t.t += dt;
      const k = t.t / t.life;
      if (k >= 1) {
        this.ash.add(t.x, t.z, 1.6);
        this.trees.splice(i, 1);
        continue;
      }
      const inten = Math.min(1, t.t / 1.6) * (1 - Math.pow(k, 4));
      t.emit += this.cfg.rate * 0.9 * inten * dt;
      const n = Math.floor(t.emit);
      t.emit -= n;
      for (let q = 0; q < n; q++) {
        const hh = Math.random() * t.h * 0.55;
        const a = Math.random() * 6.28, rr = 0.25 + Math.random() * 0.45;
        this.flames.spawn(
          t.x + Math.cos(a) * rr, t.y + hh, t.z + Math.sin(a) * rr,
          (Math.random() - 0.5) * 0.7, 1.3 + Math.random() * 2.6, (Math.random() - 0.5) * 0.7,
          2.4, 0.75 + Math.random() * 0.7, 0.12,
          0.45 + Math.random() * 0.75, 0.4 + Math.random() * 0.55, -2.0, 1.4, 1.0
        );
      }
      // the crown burns at the top of the trunk
      if (Math.random() < dt * 3.2) {
        for (let q = 0; q < 2; q++) {
          const a = Math.random() * 6.28, rr = Math.random() * 2.4;
          this.flames.spawn(
            t.x + Math.cos(a) * rr, t.y + t.h * (0.7 + Math.random() * 0.3), t.z + Math.sin(a) * rr,
            (Math.random() - 0.5) * 1.4, 1.6 + Math.random() * 2.2, (Math.random() - 0.5) * 1.4,
            2.2, 0.9, 0.18, 0.5 + Math.random() * 0.8, 0.6 + Math.random() * 0.7, -1.6, 1.2, 1.1
          );
        }
      }
      if (!hottest || inten * 1.2 > hottest.inten) {
        hottest = { x: t.x, y: t.y + t.h * 0.35, z: t.z, inten: inten * 1.2 };
      }
    }
    this.stats.lit = lit + this.trees.length;

    // regrowth: the ash cools, the fuel returns and the wood can take fire again
    if (this.burnt.size) {
      for (const [k, until] of this.burnt) {
        if (this.time >= until) { this.burnt.delete(k); this.stats.regrown++; }
      }
    }

    // the light: the strongest cells own the few point lights the tier allows
    const lights = this.lights;
    for (const l of lights) l.intensity = 0;
    if (this.cells.size || this.trees.length) {
      // gather the hottest handful
      const hot = [];
      for (const c of this.cells.values()) {
        hot.push({ x: c.x, y: c.y, z: c.z, inten: c.heat * Math.min(1, c.t / 0.6) });
      }
      for (const t of this.trees) hot.push({ x: t.x, y: t.y + t.h * 0.4, z: t.z, inten: 0.9 });
      hot.sort((a, b) => b.inten - a.inten);
      for (let i = 0; i < lights.length && i < hot.length; i++) {
        const s = hot[i];
        const l = lights[i];
        l.position.set(s.x, s.y + 1.5, s.z);
        const dist = Math.hypot(s.x - px, s.z - pz);
        const fall = 1 / (1 + dist * dist * 0.0025);
        l.intensity = (12 + 8 * Math.sin(this.time * 9 + i * 2)) * s.inten * fall * (1 + night * 2.2);
        l.distance = 22 + night * 10;
      }
      if (hottest) {
        this.bright.pos.set(hottest.x, hottest.y + 1.2, hottest.z);
        this.bright.power = 26 * hottest.inten * (1 + night * 1.6);
      }
    } else {
      this.bright.power = 0;
    }

    // the crackle of burning wood, close and rate limited
    this.audioT -= dt;
    if (this.cells.size && this.audioT <= 0) {
      let near = 0;
      for (const c of this.cells.values()) {
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d < 26) near = Math.max(near, 1 - d / 26);
      }
      if (near > 0.02) {
        this.audioT = 0.10 + Math.random() * 0.22;
        try { sfx.crackle(0.35 + near * 0.75); } catch (e) { /* audio not unlocked */ }
      }
    }

    this.flames.update(dt);
    this.ash.update(dt);
    this.flames.points.visible = this.flames.live > 0 || this.cells.size > 0;
  }

  snapshot() {
    return {
      cells: this.cells.size,
      trees: this.trees.length,
      burnt: this.burnt.size,
      lit: this.stats.lit,
      spread: this.stats.spread,
      burnedOut: this.stats.burnedOut,
      regrown: this.stats.regrown,
      peak: this.stats.peak,
      ash: this.ash.live,
      flames: this.flames.live,
      lights: this.lights.filter((l) => l.intensity > 0.01).length,
      lightMax: +Math.max(0, ...this.lights.map((l) => l.intensity)).toFixed(2),
      bright: +this.bright.power.toFixed(2),
      cap: this.cfg.cells,
    };
  }
}
