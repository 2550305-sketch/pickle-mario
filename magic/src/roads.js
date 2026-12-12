// Road network: a main road, forks and trails that follow the ground, with a
// mask the terrain shades and the grass avoids.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2 } from './noise.js';

// named places in the valley
export const PLACES = {
  camp: { x: 20, z: 62 },
  shore: { x: -58, z: 96 },
  north: { x: 120, z: -150 },
  glade: { x: -150, z: -90 },
  south: { x: 60, z: 240 },
  ridge: { x: -230, z: -10 },
};

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}

// build a wandering path between two places with a few in-between bends
function makePath(a, b, seed, wobble = 34) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const nx = -dz / len, nz = dx / len;
  const nodes = [a];
  const segs = Math.max(2, Math.round(len / 60));
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const w = noise2(seed + i * 1.7, seed * 0.3) * wobble;
    nodes.push({
      x: a.x + dx * t + nx * w,
      z: a.z + dz * t + nz * w,
    });
  }
  nodes.push(b);
  const pts = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const p0 = nodes[Math.max(0, i - 1)], p1 = nodes[i], p2 = nodes[i + 1], p3 = nodes[Math.min(nodes.length - 1, i + 2)];
    const steps = Math.max(6, Math.round(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 3));
    for (let s = 0; s < steps; s++) pts.push(catmull(p0, p1, p2, p3, s / steps));
  }
  pts.push(nodes[nodes.length - 1]);
  return pts;
}

export class Roads {
  constructor(field, res = 2048) {
    this.field = field;
    this.res = res;
    this.size = WORLD.size;
    this.mask = new Float32Array(res * res);   // 0..1 main road
    this.trail = new Float32Array(res * res);  // 0..1 footpath
    this.paths = [];

    const P = PLACES;
    const plan = [
      { a: P.camp, b: P.shore, seed: 3.1, width: 3.4, kind: 'main' },
      { a: P.camp, b: P.south, seed: 8.7, width: 3.0, kind: 'main' },
      { a: P.camp, b: P.north, seed: 5.3, width: 2.4, kind: 'main' },
      { a: P.shore, b: P.ridge, seed: 12.9, width: 1.5, kind: 'trail' },
      { a: P.shore, b: P.glade, seed: 17.2, width: 1.4, kind: 'trail' },
      { a: P.north, b: P.glade, seed: 21.4, width: 1.3, kind: 'trail' },
      { a: P.south, b: P.glade, seed: 26.8, width: 1.2, kind: 'trail' },
    ];
    for (const p of plan) {
      const pts = makePath(p.a, p.b, p.seed, p.kind === 'main' ? 40 : 55);
      this.paths.push({ pts, width: p.width, kind: p.kind });
      this.stamp(pts, p.width, p.kind);
    }
    this.buildTexture();
  }

  stamp(pts, width, kind) {
    const res = this.res;
    const cell = this.size / res;
    const target = kind === 'main' ? this.mask : this.trail;
    const rCells = (width * 0.5) / cell;
    // walk the polyline densely so the brush overlaps into one continuous road
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.round(d / 0.5));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    dense.push(pts[pts.length - 1]);
    for (let i = 0; i < dense.length; i++) {
      const p = dense[i];
      // jitter the brush so the verge is not a perfect circle
      const jitter = noise2(p.x * 0.11, p.z * 0.11) * 0.45 + noise2(p.x * 0.37, p.z * 0.37) * 0.25;
      const cx = (p.x + this.size / 2) / cell;
      const cz = (p.z + this.size / 2) / cell;
      const r = rCells * (1 + jitter * 0.35);
      const rInt = Math.ceil(r + 1);
      for (let dz = -rInt; dz <= rInt; dz++) {
        const z = Math.floor(cz) + dz;
        if (z < 0 || z >= res) continue;
        for (let dx = -rInt; dx <= rInt; dx++) {
          const x = Math.floor(cx) + dx;
          if (x < 0 || x >= res) continue;
          const d = Math.hypot(x - cx, z - cz) / r;
          if (d > 1.2) continue;
          const v = Math.max(0, 1 - d * d);
          const idx = z * res + x;
          if (v > target[idx]) target[idx] = v;
        }
      }
    }
  }

  buildTexture() {
    const n = this.res;
    const data = new Uint8Array(n * n * 2);
    for (let i = 0; i < n * n; i++) {
      // soften the edge a touch
      data[i * 2] = Math.min(255, this.mask[i] * 255 * 1.25);
      data[i * 2 + 1] = Math.min(255, this.trail[i] * 255 * 1.25);
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    this.texture = t;
  }

  at(x, z) {
    const n = this.res, cell = this.size / n;
    const fx = (x + this.size / 2) / cell, fz = (z + this.size / 2) / cell;
    if (fx < 1 || fz < 1 || fx >= n - 2 || fz >= n - 2) return 0;
    const x0 = Math.floor(fx), z0 = Math.floor(fz);
    const tx = fx - x0, tz = fz - z0;
    const k = z0 * n + x0;
    const a = Math.max(this.mask[k], this.trail[k] * 0.85);
    const b = Math.max(this.mask[k + 1], this.trail[k + 1] * 0.85);
    const c = Math.max(this.mask[k + n], this.trail[k + n] * 0.85);
    const d = Math.max(this.mask[k + n + 1], this.trail[k + n + 1] * 0.85);
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // press the roadbed into the heightfield so the road is walkable, not a slope
  applyToField(field, iterations = 3) {
    const n = field.n;
    const res = this.res;
    const scale = (res - 1) / (n - 1);
    const w = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      const mz = Math.min(res - 1, Math.round(j * scale));
      for (let i = 0; i < n; i++) {
        const mx = Math.min(res - 1, Math.round(i * scale));
        const k = mz * res + mx;
        w[j * n + i] = Math.max(this.mask[k], this.trail[k] * 0.7);
      }
    }
    const tmp = new Float32Array(n * n);
    for (let it = 0; it < iterations; it++) {
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const k = j * n + i;
          const ww = w[k];
          if (ww < 0.02) { tmp[k] = field.h[k]; continue; }
          const avg = (field.h[k - 1] + field.h[k + 1] + field.h[k - n] + field.h[k + n] + field.h[k]) / 5;
          tmp[k] = field.h[k] * (1 - ww * 0.55) + avg * (ww * 0.55);
        }
      }
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const k = j * n + i;
          if (w[k] >= 0.02) field.h[k] = tmp[k];
        }
      }
    }

  }
}
