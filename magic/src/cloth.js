// Verlet cloth for the mage's cape. The wind blows in travelling gust fronts,
// the mage's own motion drags the cloth with it, a spell's blast front throws it
// back, and capsule colliders keep it off the back and hips. Everything runs in
// the cape mesh's own space, so the cloth follows the spine for free.
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';

const _air = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _dir = new THREE.Vector3();

export class CloakCloth {
  constructor(cloak, opts = {}) {
    this.cloak = cloak;
    const { cols, rows, base, mesh } = cloak;
    this.cols = cols;
    this.rows = rows;
    this.w = cols + 1;

    this.p = [];
    this.q = [];
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      const p = new THREE.Vector3(b.x, b.y, b.z);
      this.p.push(p);
      this.q.push(p.clone());
    }
    this.rest = this.p.map((v) => v.clone());

    // structural + shear + bend links: the bend links are what stop the cape
    // from folding into a paper plane when the wind drops
    this.cons = [];
    const link = (a, b, stiff) => {
      this.cons.push({ a, b, stiff, rest: this.p[a].distanceTo(this.p[b]) });
    };
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const id = j * this.w + i;
        if (i < cols) link(id, id + 1, 1.0);
        if (j < rows) link(id, id + this.w, 1.0);
        if (i < cols && j < rows) {
          link(id, id + this.w + 1, 0.8);
          link(id + 1, id + this.w, 0.8);
        }
        if (i < cols - 1) link(id, id + 2, 0.35);
        if (j < rows - 1) link(id, id + 2 * this.w, 0.45);
      }
    }

    this.iters = Math.max(2, opts.iterations || 4);
    this.h = 1 / 60;
    this.acc = 0;
    this.damp = 0.982;
    this.gravity = -8.4;
    this.colliders = opts.colliders || [];
    this.blasts = [];
    this.heat = 0;
    this.land = 0;
    this.gustPhase = 0;

    mesh.frustumCulled = false;
    this._tmp = new THREE.Vector3();
  }

  // a fireball or a meteor went off here: the front travels outward through the
  // cloth, strongest at the hem where the fabric is loose
  blast(worldPos, power) {
    const local = this.cloak.mesh.worldToLocal(worldPos.clone());
    this.blasts.push({ pos: local, power, t: 0 });
    if (this.blasts.length > 5) this.blasts.shift();
  }

  step(dt, ctx) {
    this.acc = Math.min(this.acc + dt, 0.1);
    let ran = 0;
    while (this.acc >= this.h && ran < 4) {
      this.substep(this.h, ctx);
      this.acc -= this.h;
      ran++;
    }
    if (!ran) return;
    this.ground(ctx);
    this.write();
  }

  substep(h, ctx) {
    const { p, q, w } = this;
    const mesh = this.cloak.mesh;
    mesh.getWorldQuaternion(_q).invert();
    _air.copy(ctx.air).applyQuaternion(_q);

    // heat off a spell and the kick of a landing both move the whole cape
    this.heat += ((ctx.heat || 0) - this.heat) * Math.min(1, h * 8);
    this.land = Math.max(0, this.land - h * 3.2);
    if (ctx.land > this.land) this.land = Math.min(1, ctx.land);

    const hh = h * h;
    const inv = 1 / h;
    const t = ctx.time || 0;
    const colLen = this.colliders.length;

    for (let i = w; i < p.length; i++) {
      const px = p[i].x, py = p[i].y, pz = p[i].z;
      let vx = (px - q[i].x) * this.damp;
      let vy = (py - q[i].y) * this.damp;
      let vz = (pz - q[i].z) * this.damp;
      q[i].x = px; q[i].y = py; q[i].z = pz;

      const v = Math.floor(i / w) / this.rows;              // 0 at the collar, 1 at the hem
      const free = 0.25 + 0.75 * v;                          // the collar is held, the hem flies
      // travelling gust fronts: a wave rolls down the cape instead of every
      // vertex flapping in lockstep
      const wave = Math.sin((py * 3.1 + px * 1.4 + pz * 2.2) - t * 5.4 + this.gustPhase);
      const turb = noise2(px * 4.2 + t * 1.1, py * 3.6 - t * 0.7 + pz * 0.8);
      const gust = (0.72 + 0.42 * wave) * (0.78 + 0.44 * turb);
      const push = (1.35 + 0.85 * v) * gust * free;

      // drag toward the moving air (wind minus the mage's own velocity)
      let ax = _air.x * push - vx * inv * 0.55;
      let az = _air.z * push - vz * inv * 0.55;
      let ay = this.gravity + Math.abs(_air.x) * 0.075 * free * gust;

      // the hot blast of a cast rolls up from below
      if (this.heat > 0.02) {
        ay += this.heat * 5.2 * free;
        az -= this.heat * (1.4 + 1.2 * v) * free;
      }
      if (this.land > 0.01) {
        ay -= this.land * 7.5 * free;
        ax += Math.sign(px) * this.land * 1.1 * free;
      }

      for (let b = 0; b < this.blasts.length; b++) {
        const bl = this.blasts[b];
        _dir.set(px - bl.pos.x, py - bl.pos.y, pz - bl.pos.z);
        const d2 = _dir.lengthSq();
        const fall = bl.power / (1 + d2 * 1.6) * Math.exp(-bl.t * 4.2);
        if (fall > 0.01) {
          const d = Math.sqrt(d2) || 1e-3;
          const k = fall * h;
          ax += (_dir.x / d) * k * 34 * free;
          ay += ((_dir.y / d) * 20 + 9) * k * free;
          az += (_dir.z / d) * k * 34 * free;
        }
      }

      vx += ax * hh;
      vy += ay * hh;
      vz += az * hh;
      // a step that big means a bad force somewhere: clamp it and keep the mesh sane
      const step = Math.hypot(vx, vy, vz);
      if (step > 0.12) { const k = 0.12 / step; vx *= k; vy *= k; vz *= k; }
      p[i].x = px + vx;
      p[i].y = py + vy;
      p[i].z = pz + vz;
    }

    for (const bl of this.blasts) bl.t += h;

    // distance links
    const iters = this.iters;
    for (let it = 0; it < iters; it++) {
      for (let k = 0; k < this.cons.length; k++) {
        const c = this.cons[k];
        const a = c.a, b = c.b;
        const pa = p[a], pb = p[b];
        const dx = pb.x - pa.x, dy = pb.y - pa.y, dz = pb.z - pa.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
        const diff = ((d - c.rest) / d) * c.stiff * 0.5;
        if (a >= w) { pa.x += dx * diff; pa.y += dy * diff; pa.z += dz * diff; }
        if (b >= w) { pb.x -= dx * diff; pb.y -= dy * diff; pb.z -= dz * diff; }
      }
      this.collideBody();
    }
    this.blasts = this.blasts.filter((b) => b.t < 0.9);
  }

  // shoulder, waist and hip capsules: the cape slides over the body instead of
  // cutting through it
  collideBody() {
    const { p, w } = this;
    const cols = this.colliders;
    for (let i = w; i < p.length; i++) {
      const pt = p[i];
      for (let c = 0; c < cols.length; c++) {
        const col = cols[c];
        const abx = col.b.x - col.a.x, aby = col.b.y - col.a.y, abz = col.b.z - col.a.z;
        const apx = pt.x - col.a.x, apy = pt.y - col.a.y, apz = pt.z - col.a.z;
        const ab2 = abx * abx + aby * aby + abz * abz || 1e-6;
        let tt = (apx * abx + apy * aby + apz * abz) / ab2;
        tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
        const cx = col.a.x + abx * tt, cy = col.a.y + aby * tt, cz = col.a.z + abz * tt;
        const rx = col.r * (col.sx || 1), ry = col.r, rz = col.r * (col.sz || 1);
        const nx = (pt.x - cx) / rx, ny = (pt.y - cy) / ry, nz = (pt.z - cz) / rz;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len < 1 && len > 1e-5) {
          const s = 1 / len;
          pt.x = cx + (pt.x - cx) * s;
          pt.y = cy + (pt.y - cy) * s;
          pt.z = cz + (pt.z - cz) * s;
          // kill the velocity into the body so it does not buzz against it
          const qq = this.q[i];
          qq.x = qq.x + (pt.x - qq.x) * 0.55;
          qq.y = qq.y + (pt.y - qq.y) * 0.55;
          qq.z = qq.z + (pt.z - qq.z) * 0.55;
        }
      }
    }
  }

  // the hem never sinks into the meadow
  ground(ctx) {
    if (!ctx.field) return;
    const mesh = this.cloak.mesh;
    const tmp = this._tmp;
    const start = Math.floor(this.rows * 0.45) * this.w;
    for (let i = start; i < this.p.length; i++) {
      const pt = this.p[i];
      tmp.copy(pt);
      mesh.localToWorld(tmp);
      const gh = ctx.field.sample(tmp.x, tmp.z) + 0.045;
      if (tmp.y < gh) {
        const lift = Math.min(gh - tmp.y, 0.6);
        pt.y += lift;
        this.q[i].y += lift * 0.4;
      }
    }
  }

  write() {
    const pos = this.cloak.geom.getAttribute('position');
    const p = this.p;
    for (let i = 0; i < p.length; i++) pos.setXYZ(i, p[i].x, p[i].y, p[i].z);
    pos.needsUpdate = true;
    this.cloak.geom.computeVertexNormals();
  }
}
