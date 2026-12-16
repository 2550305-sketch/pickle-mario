// The mage's hair: layered ribbons rooted on the scalp, simulated as verlet
// strands in world space so they lag behind the head and catch the same wind as
// the cape. Each strand holds a soft memory of its rest curvature, and the skull
// and neck are solid, so no strand ever crosses the head.
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';
import { clothNormal } from './textures.js';

const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _side = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _local = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

const HEAD_C = new THREE.Vector3(0, 0.024, -0.002);
const HEAD_R = new THREE.Vector3(0.094, 0.108, 0.100);
const NECK_A = new THREE.Vector3(0, -0.045, 0.012);
const NECK_B = new THREE.Vector3(0, -0.235, -0.012);

let HAIR_NORMAL = null;
function hairNormalMap() {
  if (!HAIR_NORMAL) {
    HAIR_NORMAL = clothNormal(256, 3, 0.55);
    HAIR_NORMAL.repeat.set(1, 2.6);
  }
  return HAIR_NORMAL;
}

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class Hair {
  constructor(head, quality = {}, opts = {}) {
    this.head = head;
    this.count = Math.max(5, quality.hairStrands || 18);
    this.segs = Math.max(3, quality.hairSegs || 6);
    this.color = new THREE.Color(opts.color !== undefined ? opts.color : 0x34281f);

    const lowTier = !!opts.low;
    const base = {
      color: this.color,
      roughness: lowTier ? 0.62 : 0.44,
      metalness: 0.0,
      normalMap: lowTier ? null : hairNormalMap(),
      normalScale: new THREE.Vector2(0.35, 0.35),
      vertexColors: true,
      side: THREE.DoubleSide,
    };
    this.mat = lowTier ? new THREE.MeshStandardMaterial(base) : new THREE.MeshPhysicalMaterial({
      ...base, sheen: 0.85, sheenRoughness: 0.38,
      sheenColor: new THREE.Color(0x8a6f5c), clearcoat: 0.08, clearcoatRoughness: 0.55,
    });

    this.group = new THREE.Group();
    this.group.name = 'hair';
    head.add(this.group);
    this.mesh = null;
    this.strands = [];
    this.build();
  }

  build() {
    const n = this.count, segs = this.segs;
    const strands = [];
    const vertCount = n * (segs + 1) * 2;
    const pos = new Float32Array(vertCount * 3);
    const col = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const idx = [];

    for (let s = 0; s < n; s++) {
      // even coverage by a golden-angle spiral over the scalp cap
      const jit = hash(s * 3.7) * 0.6 - 0.3;
      let phi = ((s * 2.399963 + jit) % (Math.PI * 2)) - Math.PI;
      const r = (s + 0.5) / n;
      let theta = 0.30 + 1.18 * Math.pow(r, 0.72) + (hash(s * 9.1) - 0.5) * 0.12;

      // keep the face clear: no root lands in the front quadrant, the hair
      // starts at the temples and sweeps back
      const front = Math.abs(phi);
      if (front < 0.95) {
        const slide = 0.95 + hash(s * 4.4) * 0.22;
        phi = Math.sign(phi || (hash(s * 2.7) > 0.5 ? 1 : -1)) * slide;
      }

      const b = (1 - Math.cos(phi)) * 0.5;            // 0 at the face, 1 at the back
      const side = Math.sign(Math.sin(phi)) || 1;
      const root = new THREE.Vector3(
        HEAD_C.x + HEAD_R.x * Math.sin(theta) * Math.sin(phi),
        HEAD_C.y + HEAD_R.y * Math.cos(theta),
        HEAD_C.z + HEAD_R.z * Math.sin(theta) * Math.cos(phi)
      );
      const nrm = new THREE.Vector3(
        (root.x - HEAD_C.x) / HEAD_R.x,
        (root.y - HEAD_C.y) / HEAD_R.y,
        (root.z - HEAD_C.z) / HEAD_R.z
      ).normalize();

      // flow: front hair sweeps to one side, the crown and back fall away down
      const flow = new THREE.Vector3(0.20 * side * (1 - b), -1.0, -0.80 * b - 0.34);
      const t = flow.clone().addScaledVector(nrm, -flow.dot(nrm)).normalize();

      const len = (0.058 + 0.115 * b + 0.032 * theta) * (0.80 + hash(s * 5.3) * 0.42);
      const segLen = len / segs;
      const width = (0.0042 + 0.0028 * b) * (0.8 + hash(s * 7.9) * 0.5);

      // rest shape: the strand is combed along the skull, then, once it clears
      // the hairline, gravity takes it and it hangs
      const dirs = [];
      const pts = [root.clone().addScaledVector(nrm, 0.010)];
      const restLocal = [root.clone()];
      let d = t.clone();
      let cur = pts[0].clone();
      for (let i = 0; i < segs; i++) {
        const nxt = cur.clone().addScaledVector(d, segLen);
        // project back onto a shell just outside the skull while still on it
        const rel = nxt.clone().sub(HEAD_C);
        const shell = Math.sqrt(
          (rel.x / (HEAD_R.x + 0.010)) ** 2 + (rel.y / (HEAD_R.y + 0.010)) ** 2 + (rel.z / (HEAD_R.z + 0.010)) ** 2
        );
        const onSkull = rel.y > -0.035 && shell > 0.001;
        if (onSkull) {
          const k = 1 / Math.max(0.85, Math.min(1.35, shell));
          nxt.copy(HEAD_C).addScaledVector(rel, k);
        }
        let nd = nxt.clone().sub(cur).normalize();
        if (!onSkull) nd.lerp(DOWN, 0.42).normalize();
        else nd.lerp(d, 0.35).normalize();
        dirs.push(nd.clone());
        cur = nxt;
        pts.push(cur.clone());
        restLocal.push(cur.clone());
        d = nd;
      }
      strands.push({
        rootLocal: root.clone(),
        dirs,
        restLocal,
        segLen,
        width,
        pts,
        prev: pts.map((p) => p.clone()),
        phase: hash(s * 11.3) * 6.28,
        wobble: 0.7 + hash(s * 2.1) * 0.6,
      });
    }

    // one ribbon per strand, two vertices a ring
    let vi = 0;
    for (let s = 0; s < n; s++) {
      const base = vi;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const shade = 0.72 + 0.34 * Math.pow(t, 0.7);
        for (let k = 0; k < 2; k++) {
          const j = vi + i * 2 + k;
          col[j * 3] = shade * (0.98 + 0.04 * k);
          col[j * 3 + 1] = shade;
          col[j * 3 + 2] = shade * 1.02;
          uv[j * 2] = k;
          uv[j * 2 + 1] = t;
        }
      }
      for (let i = 0; i < segs; i++) {
        const a = base + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      vi += (segs + 1) * 2;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geom.setIndex(idx);
    geom.computeVertexNormals();
    geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.02, 0), 0.42);

    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = geom;
    } else {
      this.mesh = new THREE.Mesh(geom, this.mat);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false;
      this.group.add(this.mesh);
    }
    this.geom = geom;
    this.strands = strands;
    this.needsInit = true;
  }

  blast(worldPos, power) {
    for (const s of this.strands) {
      for (let i = 1; i < s.pts.length; i++) {
        const p = s.pts[i];
        _v.set(p.x - worldPos.x, p.y - worldPos.y, p.z - worldPos.z);
        const d2 = _v.lengthSq();
        if (d2 > 400) continue;
        const k = power * 0.055 / (1 + d2 * 0.5);
        _v.normalize().multiplyScalar(k * (i / s.pts.length));
        s.pts[i].add(_v);
        s.pts[i].y += k * 0.35 * (i / s.pts.length);
      }
    }
  }

  update(dt, ctx) {
    const head = this.head;
    head.updateWorldMatrix(true, false);
    const mw = head.matrixWorld;
    _inv.copy(mw).invert();
    _q.setFromRotationMatrix(mw);

    // first frame: put the strands into the world where their rest shape sits.
    // Without this they would start metres from the skull and the verlet step
    // would read the correction as enormous velocity.
    if (this.needsInit) {
      for (const s of this.strands) {
        for (let i = 0; i < s.pts.length; i++) {
          s.pts[i].copy(s.restLocal[i]).applyMatrix4(mw);
          s.prev[i].copy(s.pts[i]);
        }
      }
      this.needsInit = false;
    }

    const steps = Math.min(2, Math.max(1, Math.round(dt / (1 / 60))));
    const h = Math.min(dt, 0.033) / steps;

    // a jump of the head (stepping through the rock into the cavern, a cut, a
    // teleport) is not velocity: the strands are laid back down on the skull
    // instead of being dragged a hundred metres behind it
    const headPos = _v.setFromMatrixPosition(mw);
    if (!this._lastHead) this._lastHead = headPos.clone();
    if (headPos.distanceToSquared(this._lastHead) > 2.25) {
      for (const s of this.strands) {
        for (let i = 0; i < s.pts.length; i++) {
          s.pts[i].copy(s.restLocal[i]).applyMatrix4(mw);
          s.prev[i].copy(s.pts[i]);
        }
      }
    }
    this._lastHead.copy(headPos);

    for (let step = 0; step < steps; step++) this.simulate(h, ctx);

    // a hard bound on every segment: whatever the solver did, no strand can
    // stretch into a line across the screen
    for (const s of this.strands) {
      const lim = s.segLen * 1.35;
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], p = s.pts[i];
        const dx = p.x - a.x, dy = p.y - a.y, dz = p.z - a.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > lim) {
          const k = lim / d;
          p.set(a.x + dx * k, a.y + dy * k, a.z + dz * k);
          s.prev[i].copy(p);
        }
      }
    }

    this.writeGeometry(ctx);
  }

  simulate(h, ctx) {
    const mw = this.head.matrixWorld;
    const hq = _q;
    const hh = h * h;
    const t = ctx.time || 0;
    const air = ctx.air;
    const damp = 0.962;

    for (const s of this.strands) {
      // the root rides the skull
      _v.copy(s.rootLocal).applyMatrix4(mw);
      s.pts[0].copy(_v);
      s.prev[0].copy(s.pts[0]);
      const sway = Math.sin(t * 2.3 + s.phase) * 0.5 + noise2(s.rootLocal.x * 8 + t * 0.6, s.rootLocal.z * 8) * 0.5;
      for (let i = 1; i < s.pts.length; i++) {
        const p = s.pts[i], q = s.prev[i];
        const vx = (p.x - q.x) * damp;
        const vy = (p.y - q.y) * damp;
        const vz = (p.z - q.z) * damp;
        q.copy(p);
        const f = i / s.pts.length;
        const push = (0.9 + 1.5 * f) * s.wobble * (0.8 + 0.5 * sway);
        // air drag: same wind that moves the cape, plus the mage's own motion
        let ax = air.x * push * 1.35 * hh - vx * 0.06;
        let ay = -5.6 * hh + air.y * push * hh - vy * 0.05;
        let az = air.z * push * 1.35 * hh - vz * 0.06;
        // a touch of side-to-side life so strands do not move as one sheet
        ax += Math.sin(t * 4.1 + s.phase + i * 0.8) * 0.55 * hh * f;
        az += Math.cos(t * 3.3 + s.phase * 1.7 + i * 0.6) * 0.5 * hh * f;
        if (ctx.heat > 0) ay += ctx.heat * 3.0 * f * hh;
        let dx = vx + ax, dy = vy + ay, dz = vz + az;
        const step = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const cap = s.segLen * 0.8;
        if (step > cap) { const k = cap / step; dx *= k; dy *= k; dz *= k; }
        p.x += dx;
        p.y += dy;
        p.z += dz;
      }

      // distance links, then a soft pull toward the rest curl
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i < s.pts.length; i++) {
          const a = s.pts[i - 1], b = s.pts[i];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
          const diff = ((d - s.segLen) / d) * 0.5;
          if (i > 1) { a.x += dx * diff; a.y += dy * diff; a.z += dz * diff; }
          b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
        }
        for (let i = 1; i < s.pts.length; i++) {
          _v.copy(s.dirs[i - 1]).applyQuaternion(hq).multiplyScalar(s.segLen);
          _v.add(s.pts[i - 1]);
          _local.copy(s.pts[i]);
          _local.lerp(_v, i < 2 ? 0.10 : 0.035);
          s.prev[i].lerp(_local, 0.6);
          s.pts[i].copy(_local);
        }
        this.collide(s);
      }
    }
  }

  // skull ellipsoid and neck capsule, tested in head space
  collide(s) {
    const inv = _inv;
    for (let i = 1; i < s.pts.length; i++) {
      const p = s.pts[i];
      _local.copy(p).applyMatrix4(inv);

      // skull
      let nx = (_local.x - HEAD_C.x) / HEAD_R.x;
      let ny = (_local.y - HEAD_C.y) / HEAD_R.y;
      let nz = (_local.z - HEAD_C.z) / HEAD_R.z;
      let len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len < 1.04 && len > 1e-4) {
        const k = 1.04 / len;
        _local.set(
          HEAD_C.x + (_local.x - HEAD_C.x) * k,
          HEAD_C.y + (_local.y - HEAD_C.y) * k,
          HEAD_C.z + (_local.z - HEAD_C.z) * k
        );
        p.copy(_local).applyMatrix4(this.head.matrixWorld);
      }

      // the face is solid too: a strand that swings forward stops at the cheek
      if (_local.z > 0.048 && _local.y < 0.062 && _local.y > -0.075 && Math.abs(_local.x) < 0.086) {
        const zLim = 0.048;
        const sideX = Math.abs(_local.x) < 0.055 ? Math.sign(_local.x || 1) * 0.055 : _local.x;
        _local.set(sideX, _local.y, zLim);
        p.copy(_local).applyMatrix4(this.head.matrixWorld);
      }

      // neck
      const ax = NECK_A.x, ay = NECK_A.y, az = NECK_A.z;
      const bx = NECK_B.x - ax, by = NECK_B.y - ay, bz = NECK_B.z - az;
      const px = _local.x - ax, py = _local.y - ay, pz = _local.z - az;
      let tt = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
      tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
      const cx = ax + bx * tt, cy = ay + by * tt, cz = az + bz * tt;
      let dx = _local.x - cx, dy = _local.y - cy, dz = _local.z - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const R = 0.058;
      if (d < R && d > 1e-5) {
        const k = R / d;
        _local.set(cx + dx * k, cy + dy * k, cz + dz * k);
        p.copy(_local).applyMatrix4(this.head.matrixWorld);
      }
    }
  }

  writeGeometry(ctx) {
    const pos = this.geom.getAttribute('position');
    const cam = ctx.camera ? ctx.camera.position : null;
    const inv = _inv;
    let vi = 0;
    for (const s of this.strands) {
      const n = s.pts.length;
      for (let i = 0; i < n; i++) {
        const p = s.pts[i];
        const a = s.pts[Math.max(0, i - 1)];
        const b = s.pts[Math.min(n - 1, i + 1)];
        _tan.set(b.x - a.x, b.y - a.y, b.z - a.z);
        if (_tan.lengthSq() < 1e-10) _tan.set(0, -1, 0);
        _tan.normalize();
        if (cam) _toCam.set(cam.x - p.x, cam.y - p.y, cam.z - p.z);
        else _toCam.set(0, 0, 1);
        _side.crossVectors(_tan, _toCam);
        if (_side.lengthSq() < 1e-8) _side.set(1, 0, 0);
        _side.normalize();
        const t = i / (n - 1);
        const w = s.width * (1 - Math.pow(t, 1.5) * 0.86) + 0.0012;
        _local.copy(p).applyMatrix4(inv);
        pos.setXYZ(vi, _local.x - _side.x * w, _local.y - _side.y * w, _local.z - _side.z * w);
        pos.setXYZ(vi + 1, _local.x + _side.x * w, _local.y + _side.y * w, _local.z + _side.z * w);
        vi += 2;
      }
    }
    pos.needsUpdate = true;
    this.geom.computeVertexNormals();
  }

  dispose() {
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.mat.dispose();
  }
}
