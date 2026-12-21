// The frost ridge: the bare mountain shoulder north of the north pass.
//
// One field of numbers (mountainWeight) decides where the ridge begins: the
// trait line, the cold haze, the snow dusting on the terrain shader, the thinner
// wood and the new score theme all read it.
//
// On the ridge three things happen that happen nowhere else:
//   · the climb: steep ground slows the mage by the grade under his feet, and a
//     sprint up it burns his breath (player.js reads the trail's slope)
//   · rockfall: on the steep cuts of the frost-ridge trail the scree lets go —
//     dust, cracking stone and a warning mark at the cliff top a breath before
//     the boulders roll down across the path
//   · ore: veined iron and frost crystal outcrop beside the cliff path; mine
//     them with E or break them with a spell for iron, crystal, coin and shards
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, smoothstep, clamp, mulberry32 } from './noise.js';
import { sfx } from './sfx.js';
import { applyPbr } from './pbrtex.js';

export const MOUNTAIN = { x: 100, z: -650, r: 135 };
export const SHRINE = { x: 112, z: -664 };

// 0..1: how much a point belongs to the frost ridge
export function mountainWeight(x, z) {
  const warp = 1 + 0.22 * noise2(x * 0.0067 + 3.1, z * 0.0067 - 5.4);
  const d = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) * warp;
  let w = smoothstep(MOUNTAIN.r, MOUNTAIN.r * 0.42, d);
  // a ragged edge, so the ridge does not read as one circle
  const edge = 0.80 + 0.40 * (noise2(x * 0.018 - 1.7, z * 0.018 + 4.9) * 0.5 + 0.5);
  return clamp(w * edge, 0, 1);
}

const TIER = {
  ultra: { snow: 50, rocks: 30, prisms: 3 },
  low: { snow: 160, rocks: 90, prisms: 4 },
  medium: { snow: 360, rocks: 200, prisms: 5 },
  high: { snow: 640, rocks: 320, prisms: 6 },
};

// ---------------------------------------------------------------- textures
function snowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(240,248,255,0.85)');
  grd.addColorStop(1, 'rgba(230,242,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.22, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  // a four-pointed flare
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function warnTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 96, 96);
  g.fillStyle = 'rgba(255,170,60,0.95)';
  g.strokeStyle = 'rgba(40,18,6,0.95)';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(48, 8); g.lineTo(90, 82); g.lineTo(6, 82); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = 'rgba(30,14,4,0.95)';
  g.beginPath(); g.moveTo(48, 30); g.lineTo(56, 62); g.lineTo(40, 62); g.closePath(); g.fill();
  g.beginPath(); g.arc(48, 72, 4.5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- the class
export class FrostRidge {
  constructor(scene, field, tier = 'medium', roads = null) {
    this.scene = scene;
    this.field = field;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];
    this.roads = roads;
    this.rng = mulberry32(20261220);
    this.onSpark = null;
    this.onDust = null;
    this.onMine = null;
    this.onRockHit = null;
    this.onWarn = null;
    this.onBreak = null;

    this.state = {
      here: 0, veins: 0, mined: 0, boulders: 0, warnings: 0, rocks: 0, snow: 0,
      hits: 0, broken: 0, zones: 3,
    };

    this.root = new THREE.Group();
    this.root.name = 'frostRidge';
    scene.add(this.root);

    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3();

    this.veins = [];
    this.zones = [];
    this.boulders = [];
    this.boulderPool = [];
    this.time = 0;

    this._trail = this._trailPoints();
    this._buildOre();
    this._buildRocks();
    this._buildSnow();
    this._buildZones();
    this.setTier(this.tierName);
  }

  // the carved frost-ridge trail from the road network, or null if it is absent
  _trailPoints() {
    const p = this.roads && this.roads.nodes ? this.roads.nodes.frostridge : null;
    return p && p.pts && p.pts.length ? p.pts : null;
  }

  _distToTrail(x, z) {
    const pts = this._trail;
    if (!pts) return 999;
    let best = 1e9;
    for (let i = 0; i < pts.length; i += 2) {
      const d = Math.hypot(pts[i].x - x, pts[i].z - z);
      if (d < best) best = d;
    }
    return best;
  }

  // ---------------------------------------------------------------- ore veins
  _buildOre() {
    const rng = mulberry32(811);
    const pts = this._trail;
    const spots = [];
    if (pts) {
      // every ~20 m along the climb, a vein sits a few steps off the tread on
      // alternating sides, wherever the ground is not too steep to stand on
      for (let i = 8; i < pts.length - 4; i += 9) {
        const a = pts[i - 1], b = pts[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        const side = (spots.length % 2 === 0) ? 1 : -1;
        const off = 3.0 + rng() * 1.6;
        const x = pts[i].x + nx * side * off + (rng() - 0.5) * 1.2;
        const z = pts[i].z + nz * side * off + (rng() - 0.5) * 1.2;
        spots.push({ x, z });
      }
    }
    // a few outcrops around the shrine shelf and one or two on the cliff side
    spots.push({ x: SHRINE.x + 8.6, z: SHRINE.z + 3.4 });
    spots.push({ x: SHRINE.x - 7.8, z: SHRINE.z - 4.6 });
    spots.push({ x: 104, z: -617 });
    spots.push({ x: 122, z: -652 });

    const n = spots.length;
    const ironParts = [];
    const frostParts = [];
    const veinDefs = [];
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      const x = Math.round(s.x * 10) / 10, z = Math.round(s.z * 10) / 10;
      const y = this.field.sample(x, z);
      // iron lower on the climb, frost crystal higher up and around the shrine
      const dShrine = Math.hypot(x - SHRINE.x, z - SHRINE.z);
      const kind = (dShrine < 26 || i % 3 === 2) ? 'frost' : 'iron';
      const vein = {
        id: i, kind, x, y, z, r: 2.4,
        amount: 1 + (rng() < 0.25 ? 1 : 0),
        mined: false, discovered: false,
        parts: [],
      };
      const count = kind === 'iron' ? 5 : (5 + Math.floor(rng() * 2));
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + rng() * 0.8;
        const rr = 0.25 + rng() * 0.55;
        const px = x + Math.cos(a) * rr;
        const pz = z + Math.sin(a) * rr;
        const py = this.field.sample(px, pz);
        if (kind === 'iron') {
          ironParts.push({ px, py: py + 0.12, pz, s: 0.34 + rng() * 0.32, rot: rng() * 6.3, tilt: (rng() - 0.5) * 1.2, vein: i });
        } else {
          const h = 0.6 + rng() * 0.55;
          frostParts.push({ px, py: py + h * 0.34, pz, s: h, rot: rng() * 6.3, tilt: (rng() - 0.5) * 0.55, vein: i });
        }
      }
      veinDefs.push(vein);
    }
    this.veinDefs = veinDefs;

    // instanced ore chunks: one draw call for all the iron, one for the crystal
    const ironGeo = new THREE.DodecahedronGeometry(1, 0);
    const ironMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0x5b5048, roughness: 0.62, metalness: 0.55, flatShading: true,
      emissive: 0x7a3410, emissiveIntensity: 0.28,
    }), 'metal', { normal: 0.9 });
    this.ironMat = ironMat;
    this.ironMesh = new THREE.InstancedMesh(ironGeo, ironMat, Math.max(1, ironParts.length));
    this.ironMesh.castShadow = true; this.ironMesh.receiveShadow = true;
    this.ironParts = ironParts;
    for (let i = 0; i < ironParts.length; i++) {
      const p = ironParts[i];
      this._e.set(p.tilt, p.rot, p.tilt * 0.6);
      this._q.setFromEuler(this._e);
      this._v.set(p.px, p.py, p.pz);
      this._s.set(p.s * 1.05, p.s * 0.72, p.s * 0.95);
      this._m.compose(this._v, this._q, this._s);
      this.ironMesh.setMatrixAt(i, this._m);
      veinDefs[p.vein].parts.push({ mesh: 'iron', idx: i, s: p.s });
    }
    this.ironMesh.instanceMatrix.needsUpdate = true;
    this.ironMesh.computeBoundingSphere();
    this.root.add(this.ironMesh);

    const frostGeo = new THREE.OctahedronGeometry(1, 0);
    const frostMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xc8ecff, roughness: 0.16, metalness: 0.12, flatShading: true,
      emissive: 0x4fc4ff, emissiveIntensity: 1.0,
    }), 'crystal', { normal: 1.4 });
    if (frostMat.map) frostMat.emissiveMap = frostMat.map;
    this.frostMat = frostMat;
    this.frostMesh = new THREE.InstancedMesh(frostGeo, frostMat, Math.max(1, frostParts.length));
    this.frostMesh.castShadow = true; this.frostMesh.receiveShadow = true;
    this.frostParts = frostParts;
    for (let i = 0; i < frostParts.length; i++) {
      const p = frostParts[i];
      this._e.set(p.tilt, p.rot, p.tilt * 0.5);
      this._q.setFromEuler(this._e);
      this._v.set(p.px, p.py, p.pz);
      this._s.set(p.s * 0.24, p.s * 0.80, p.s * 0.24);
      this._m.compose(this._v, this._q, this._s);
      this.frostMesh.setMatrixAt(i, this._m);
      veinDefs[p.vein].parts.push({ mesh: 'frost', idx: i, s: p.s });
    }
    this.frostMesh.instanceMatrix.needsUpdate = true;
    this.frostMesh.computeBoundingSphere();
    this.root.add(this.frostMesh);

    // glints: one point cloud of twinkling specks above every unmined seam
    const glintCount = veinDefs.length * 2;
    const gpos = new Float32Array(glintCount * 3);
    const gcol = new Float32Array(glintCount * 3);
    const glintIndex = [];
    for (let i = 0; i < veinDefs.length; i++) {
      const v = veinDefs[i];
      glintIndex.push({ a: i * 2, b: i * 2 + 1 });
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k;
        gpos[j * 3] = v.x + (k ? 0.55 : -0.45);
        gpos[j * 3 + 1] = v.y + 0.72 + k * 0.5;
        gpos[j * 3 + 2] = v.z + (k ? -0.4 : 0.5);
        const c = v.kind === 'iron' ? [1.0, 0.72, 0.38] : [0.55, 0.88, 1.0];
        gcol[j * 3] = c[0]; gcol[j * 3 + 1] = c[1]; gcol[j * 3 + 2] = c[2];
      }
    }
    const ggeo = new THREE.BufferGeometry();
    ggeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    ggeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    const gmat = new THREE.PointsMaterial({
      size: 0.78, map: glintTexture(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
      opacity: 0.95, toneMapped: false,
    });
    this.glintMat = gmat;
    this.glintGeo = ggeo;
    this.glintCol = gcol;
    this.glintBase = gcol.slice();
    this.glintIndex = glintIndex;
    this.glints = new THREE.Points(ggeo, gmat);
    this.glints.frustumCulled = false;
    this.root.add(this.glints);

    this.veins = veinDefs;
    this.state.veins = veinDefs.length;
  }

  // ---------------------------------------------------------------- scenery
  _buildRocks() {
    const rng = mulberry32(4421);
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.20 * noise2(x * 1.7 + 3.1, z * 1.7 - 2.4) + 0.12 * noise2(y * 2.1, x * 1.3);
      p.setXYZ(i, x * n, y * 0.78 * n, z * n);
    }
    geo.computeVertexNormals();
    const capGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);

    this.rockSpots = [];
    const want = 420;
    let tries = 0;
    while (this.rockSpots.length < want && tries < 9000) {
      tries++;
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * MOUNTAIN.r * 1.02;
      const x = MOUNTAIN.x + Math.cos(a) * rr;
      const z = MOUNTAIN.z + Math.sin(a) * rr;
      const w = mountainWeight(x, z);
      if (w < 0.22) continue;
      if (Math.hypot(x - SHRINE.x, z - SHRINE.z) < 13) continue;
      if (this._distToTrail(x, z) < 2.8) continue;
      if (this.veins.some((v) => Math.hypot(v.x - x, v.z - z) < 2.4)) continue;
      const s = 0.34 + Math.pow(rng(), 1.6) * 1.7;
      const y = this.field.sample(x, z);
      this.rockSpots.push({
        x, y: y - s * 0.30, z, s, sx: s * (0.8 + rng() * 0.5), sy: s * (0.62 + rng() * 0.4), sz: s * (0.8 + rng() * 0.5),
        rot: rng() * 6.3, tiltX: (rng() - 0.5) * 0.4, tiltZ: (rng() - 0.5) * 0.4, snow: rng() < 0.72 ? 0.72 + rng() * 0.35 : 0,
      });
    }

    const rockMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0x70747e, roughness: 0.94, metalness: 0.02,
    }), 'stone', { normal: 1.2 });
    this.rockMat = rockMat;
    this.rockMesh = new THREE.InstancedMesh(geo, rockMat, Math.max(1, this.rockSpots.length));
    this.rockMesh.castShadow = true; this.rockMesh.receiveShadow = true;
    const snowMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0xe4edf8, roughness: 0.86, metalness: 0.0, emissive: 0x1c2634, emissiveIntensity: 0.18,
    }), 'snow', { normal: 0.7 });
    this.snowCapMat = snowMat;
    this.capMesh = new THREE.InstancedMesh(capGeo, snowMat, Math.max(1, this.rockSpots.length));
    this.capMesh.receiveShadow = true;
    for (let i = 0; i < this.rockSpots.length; i++) {
      const r = this.rockSpots[i];
      this._e.set(r.tiltX, r.rot, r.tiltZ);
      this._q.setFromEuler(this._e);
      this._v.set(r.x, r.y, r.z);
      this._s.set(r.sx, r.sy, r.sz);
      this._m.compose(this._v, this._q, this._s);
      this.rockMesh.setMatrixAt(i, this._m);
      // snow lies on the crown of the rock, a little wider than firm ground
      if (r.snow > 0) {
        this._v.set(r.x, r.y + r.sy * 0.56, r.z);
        this._s.set(r.sx * 0.80 * r.snow, r.sy * 0.40 * r.snow, r.sz * 0.80 * r.snow);
        this._m.compose(this._v, this._q, this._s);
      } else {
        this._s.set(0.0001, 0.0001, 0.0001);
        this._v.set(r.x, r.y - 6, r.z);
        this._m.compose(this._v, this._q, this._s);
      }
      this.capMesh.setMatrixAt(i, this._m);
    }
    this.rockMesh.instanceMatrix.needsUpdate = true;
    this.capMesh.instanceMatrix.needsUpdate = true;
    this.rockMesh.computeBoundingSphere();
    this.capMesh.frustumCulled = false;
    this.root.add(this.rockMesh);
    this.root.add(this.capMesh);
  }

  // ---------------------------------------------------------------- snow air
  _buildSnow() {
    const rng = mulberry32(9911);
    const n = 640;
    this.snowCount = n;
    this.snowSeeds = [];
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.snowSeeds.push({
        ox: (rng() - 0.5) * 46, oy: rng() * 24, oz: (rng() - 0.5) * 46,
        fall: 0.9 + rng() * 1.5, sway: 0.6 + rng() * 1.4, ph: rng() * 6.3,
      });
      pos[i * 3] = 0; pos[i * 3 + 1] = -999; pos[i * 3 + 2] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.14, map: snowSpriteTexture(), transparent: true, depthWrite: false,
      opacity: 0.9, color: 0xeef5ff, sizeAttenuation: true, blending: THREE.NormalBlending,
    });
    this.snowMat = mat;
    this.snowGeo = geo;
    this.snow = new THREE.Points(geo, mat);
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    this.snowDriftX = 0; this.snowDriftZ = 0;
    this.root.add(this.snow);
  }

  _updateSnow(dt, playerPos, here, windX, windZ, night) {
    const n = this.cfg.snow;
    this.snowGeo.setDrawRange(0, n);
    // accumulated drift: a gust changes the speed, never teleports the flakes
    this.snowDriftX += windX * dt * 2.0;
    this.snowDriftZ += windZ * dt * 2.0;
    const arr = this.snowGeo.attributes.position.array;
    for (let i = 0; i < n; i++) {
      const s = this.snowSeeds[i];
      // drift around the mage: the flake field is local and wraps at its edges
      const t = this.time * s.sway + s.ph;
      let dx = ((s.ox + Math.sin(t) * 1.6 + this.snowDriftX + 23) % 46 + 46) % 46 - 23;
      let dz = ((s.oz + Math.cos(t * 0.8) * 1.6 + this.snowDriftZ + 23) % 46 + 46) % 46 - 23;
      let dy = ((s.oy - this.time * s.fall) % 24 + 24) % 24 - 2;
      arr[i * 3] = playerPos.x + dx;
      arr[i * 3 + 1] = playerPos.y + dy + 2.0;
      arr[i * 3 + 2] = playerPos.z + dz;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
    this.snowMat.opacity = clamp(here * 1.05, 0, 0.92) * (0.80 + 0.20 * (1 - night));
    this.snow.visible = here > 0.04;
    this.state.snow = n;
  }

  // ---------------------------------------------------------------- rockfall
  _buildZones() {
    const pts = this._trail;
    const cand = [];
    if (pts) {
      // the steepest cuts of the trail: measured over a short window of samples
      for (let i = 6; i < pts.length - 6; i += 2) {
        const a = pts[i - 4], b = pts[i + 4];
        const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const grade = (b.y - a.y) / d;
        if (grade > 0.28) cand.push({ i, grade });
      }
    }
    cand.sort((a, b) => b.grade - a.grade);
    const picked = [];
    for (const c of cand) {
      if (picked.every((p) => Math.abs(p.i - c.i) > 16)) picked.push(c);
      if (picked.length >= 3) break;
    }
    // fall back to evenly spaced stops if the trail grade test found too few
    if (pts && picked.length < 3) {
      for (const frac of [0.32, 0.62, 0.86]) {
        const i = Math.round(pts.length * frac);
        if (picked.every((p) => Math.abs(p.i - i) > 16)) picked.push({ i, grade: 0.3 });
      }
    }

    const ringGeo = new THREE.RingGeometry(0.9, 1.5, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.warnTex = warnTexture();
    for (let k = 0; k < picked.length; k++) {
      const pt = pts[picked[k].i];
      const n = this.field.normal(pt.x, pt.z, this._v);
      // uphill on the ground: the boulders start above the path on that face
      let ux = -n.x, uz = -n.z;
      const ul = Math.hypot(ux, uz) || 1;
      ux /= ul; uz /= ul;
      const sx = pt.x + ux * 15.5 + uz * (k % 2 ? 4 : -3);
      const sz = pt.z + uz * 15.5 - ux * (k % 2 ? 4 : -3);
      const sy = this.field.sample(sx, sz) + 1.8;
      const zone = {
        id: k, x: pt.x, z: pt.z, y: this.field.sample(pt.x, pt.z), r: 16.5,
        src: { x: sx, y: sy, z: sz },
        timer: 2.2 + k * 1.1, warning: 0, paused: false,
        warnPulse: 0, dustT: 0, count: 0,
        marker: null, ring: null,
      };
      // a pulsing amber warning mark at the cliff top and a ring on the ground
      const spriteMat = new THREE.SpriteMaterial({
        map: this.warnTex, color: 0xffe0b0, transparent: true, depthWrite: false,
        opacity: 0, blending: THREE.NormalBlending, toneMapped: false,
      });
      zone.marker = new THREE.Sprite(spriteMat);
      zone.marker.position.set(sx, sy + 2.6, sz);
      zone.marker.scale.set(3.2, 3.2, 1);
      zone.marker.visible = false;
      this.root.add(zone.marker);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff9a3a, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.NormalBlending, depthWrite: false, toneMapped: false,
      });
      zone.ring = new THREE.Mesh(ringGeo, ringMat);
      zone.ring.position.set(pt.x, pt.y + 0.14, pt.z);
      zone.ring.scale.setScalar(5.2);
      zone.ring.visible = false;
      this.root.add(zone.ring);
      this.zones.push(zone);
    }
  }

  _boulderMesh() {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const p = geo.getAttribute('position');
    const rng = mulberry32(1337);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = 1 + 0.18 * noise2(x * 2.1 + 1.3, z * 2.1 - 0.8) + 0.10 * (rng() - 0.5);
      p.setXYZ(i, x * n, y * 0.9 * n, z * n);
    }
    geo.computeVertexNormals();
    this.boulderGeo = geo;
    this.boulderMat = applyPbr(new THREE.MeshStandardMaterial({
      color: 0x6b6f78, roughness: 0.9, metalness: 0.03,
    }), 'stone', { normal: 1.2 });
  }

  _takeBoulder() {
    let b = this.boulderPool.find((x) => !x.alive);
    if (!b && this.boulderPool.length < 14) {
      if (!this.boulderGeo) this._boulderMesh();
      const mesh = new THREE.Mesh(this.boulderGeo, this.boulderMat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.visible = false;
      this.root.add(mesh);
      b = { mesh, alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), r: 0.7, life: 0, hit: false, delay: 0, spin: new THREE.Vector3(), zone: null };
      this.boulderPool.push(b);
    }
    return b;
  }

  _launch(zone) {
    const rng = mulberry32((Math.floor(this.time * 97) + zone.id * 733) | 0);
    const n = 3 + Math.floor(rng() * 2) + (this.tierName === 'high' ? 1 : 0);
    zone.count++;
    sfx.rockfall(1);
    for (let i = 0; i < n; i++) {
      const b = this._takeBoulder();
      if (!b) break;
      const tx = zone.x + (rng() - 0.5) * 8.5;
      const tz = zone.z + (rng() - 0.5) * 8.5;
      const dx = tx - zone.src.x, dz = tz - zone.src.z;
      const l = Math.hypot(dx, dz) || 1;
      const sp = 3.6 + rng() * 2.6;
      b.r = 0.42 + rng() * 0.52;
      b.pos.set(
        zone.src.x + (rng() - 0.5) * 3.0,
        zone.src.y + 0.4 + rng() * 1.6 + i * 0.35,
        zone.src.z + (rng() - 0.5) * 3.0
      );
      b.vel.set((dx / l) * sp + (rng() - 0.5) * 1.6, -1.0 - rng() * 1.2, (dz / l) * sp + (rng() - 0.5) * 1.6);
      b.spin.set(rng() * 4 - 2, rng() * 3 - 1.5, rng() * 4 - 2);
      b.life = 7.5 + rng() * 1.5;
      b.hit = false;
      b.delay = i * 0.14 + rng() * 0.18;
      b.zone = zone;
      b.alive = true;
      b.mesh.visible = false;
      b.mesh.scale.setScalar(b.r);
    }
  }

  // the mage's spell burst: breaks boulders and cracks ore seams in reach
  blast(pos, big = false) {
    const r = big ? 7.2 : 4.0;
    let mined = 0, broken = 0;
    for (const v of this.veins) {
      if (v.mined) continue;
      const d = Math.hypot(v.x - pos.x, v.y + 0.4 - pos.y, v.z - pos.z);
      if (d < r + 0.8) {
        if (this.mineVein(v, big ? 'meteor' : 'spell')) mined++;
      }
    }
    for (const b of this.boulderPool) {
      if (!b.alive || b.delay > 0) continue;
      if (b.pos.distanceTo(pos) < r + b.r) {
        b.alive = false;
        b.mesh.visible = false;
        broken++;
        this.state.broken++;
        if (this.onSpark) this.onSpark(b.pos.x, b.pos.y, b.pos.z, 10, 1.0);
        if (this.onDust) this.onDust(b.pos.x, b.pos.y, b.pos.z, 5);
        if (this.onBreak) this.onBreak(b);
      }
    }
    return { mined, broken };
  }

  // a fireball or meteor flying into a seam or a falling boulder bursts on it
  onProjectileHit(pr) {
    const p = pr.pos;
    for (const b of this.boulderPool) {
      if (!b.alive || b.delay > 0) continue;
      if (b.pos.distanceTo(p) < b.r + (pr.kind === 'meteor' ? 2.6 : 1.5)) {
        return b.pos.clone();
      }
    }
    for (const v of this.veins) {
      if (v.mined) continue;
      const d = Math.hypot(v.x - p.x, v.y + 0.5 - p.y, v.z - p.z);
      if (d < (pr.kind === 'meteor' ? 3.0 : 2.2)) {
        return new THREE.Vector3(v.x, v.y + 0.5, v.z);
      }
    }
    return null;
  }

  nearestVein(pos, maxDist = 3.6) {
    let best = null, bestD = maxDist;
    for (const v of this.veins) {
      if (v.mined) continue;
      const dx = v.x - pos.x, dz = v.z - pos.z, dy = v.y - pos.y;
      if (Math.abs(dy) > 4.5) continue;
      const d = Math.hypot(dx, dz);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  mineVein(vein, how = 'hand') {
    if (!vein || vein.mined) return false;
    vein.mined = true;
    vein.how = how;
    this.state.mined++;
    // hide every chunk of this seam by collapsing its instances
    for (const part of vein.parts) {
      this._e.set(0, 0, 0);
      this._q.setFromEuler(this._e);
      this._v.set(0, -500, 0);
      this._s.set(0.0001, 0.0001, 0.0001);
      this._m.compose(this._v, this._q, this._s);
      if (part.mesh === 'iron') { this.ironMesh.setMatrixAt(part.idx, this._m); this.ironMesh.instanceMatrix.needsUpdate = true; }
      else { this.frostMesh.setMatrixAt(part.idx, this._m); this.frostMesh.instanceMatrix.needsUpdate = true; }
    }
    // its glints go dark
    const gi = this.glintIndex[vein.id];
    if (gi) {
      for (const j of [gi.a, gi.b]) {
        this.glintBase[j * 3] = 0; this.glintBase[j * 3 + 1] = 0; this.glintBase[j * 3 + 2] = 0;
        this.glintCol[j * 3] = 0; this.glintCol[j * 3 + 1] = 0; this.glintCol[j * 3 + 2] = 0;
      }
      this.glintGeo.attributes.color.needsUpdate = true;
    }
    sfx.mine(vein.kind, how);
    if (this.onSpark) {
      const heat = vein.kind === 'frost' ? 0.55 : 1.0;
      this.onSpark(vein.x, vein.y + 0.7, vein.z, vein.kind === 'frost' ? 8 : 10, heat);
    }
    if (this.onDust) this.onDust(vein.x, vein.y + 0.4, vein.z, 3);
    if (this.onMine) this.onMine(vein, how);
    return true;
  }

  // ---------------------------------------------------------------- update
  setTier(tier) {
    const name = TIER[tier] ? tier : 'medium';
    this.tierName = name;
    this.cfg = TIER[name];
    this.ironMesh.count = this.ironParts.length;
    this.frostMesh.count = this.frostParts.length;
    this.rockMesh.count = Math.min(this.cfg.rocks, this.rockSpots.length);
    this.capMesh.count = Math.min(this.cfg.rocks, this.rockSpots.length);
    this.state.rocks = this.rockMesh.count;
    this.state.snow = this.cfg.snow;
  }

  setPixelRatio(r) {
    this.dpr = r;
  }

  // force a warning at one of the zones (used by the verification harness)
  triggerZone(i = 0, immediate = false) {
    const z = this.zones[i];
    if (!z) return null;
    if (immediate) {
      z.warning = 0.001;
      z.dustT = 0;
    } else if (z.warning <= 0) {
      z.warning = 1.7;
      z.dustT = 0;
    }
    return { id: z.id, warning: z.warning, src: { ...z.src } };
  }

  update(dt, ctx = {}) {
    const { camera, playerPos, player, night = 0, tier, active = true, windX = 0.8, windZ = 0.5 } = ctx;
    if (tier && TIER[tier] && tier !== this.tierName) this.setTier(tier);
    this.time += dt;
    const here = playerPos ? mountainWeight(playerPos.x, playerPos.z) : 0;
    this.state.here = +here.toFixed(3);

    // ---- the ore's cold/amber pulse: the glints twinkle and the crystal breathes
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 2.3);
    this.frostMat.emissiveIntensity = 0.78 + 0.42 * pulse + night * 0.5;
    this.ironMat.emissiveIntensity = 0.22 + 0.14 * pulse;
    if (this.glints) {
      const c = this.glintCol, b = this.glintBase;
      const k = 0.70 + 0.30 * Math.sin(this.time * 3.4);
      for (let i = 0; i < c.length; i++) c[i] = b[i] * k;
      this.glintGeo.attributes.color.needsUpdate = true;
      const s = 0.7 + 0.25 * Math.sin(this.time * 2.1);
      this.glintMat.size = s;
      this.glints.visible = here > 0.02;
    }

    // ---- snow drifting over the ridge around the mage
    if (playerPos) this._updateSnow(dt, playerPos, here, windX, windZ, night);

    // ---- rockfall warning + rolling boulders
    // While the world is not live (the title screen, a cutscene, a menu, or the
    // mage lying fallen) the slope holds still: no warning starts, no clock runs
    // and no stone moves or strikes. Only the quiet visuals above keep going.
    let activeWarn = 0, activeBoulders = 0;
    if (!active) {
      for (const z of this.zones) if (z.warning > 0) activeWarn++;
      for (const b of this.boulderPool) if (b.alive) activeBoulders++;
      this.state.boulders = activeBoulders;
      this.state.warnings = activeWarn;
      return;
    }
    const p = playerPos;
    for (const z of this.zones) {
      // whether the mage is in the fall line at all: the warning clock only runs
      // while the world is live (not under a cutscene, a menu or the title)
      const inZone = !!p && Math.hypot(p.x - z.x, p.z - z.z) < z.r && Math.abs(p.y - z.y) < 20;
      const near = active && inZone;
      if (z.warning > 0) {
        z.warning -= dt;
        z.warnPulse += dt;
        const k = Math.min(1, (1.7 - Math.max(0, z.warning)) / 0.4);
        z.marker.visible = true;
        z.ring.visible = true;
        const s = 3.0 + 0.55 * Math.sin(z.warnPulse * 12);
        z.marker.scale.set(s, s, 1);
        z.marker.material.opacity = Math.min(1, k * (0.72 + 0.28 * Math.sin(z.warnPulse * 15)));
        z.ring.material.opacity = 0.42 + 0.22 * Math.sin(z.warnPulse * 10);
        const rs = 4.0 + 0.8 * ((z.warnPulse * 2.2) % 1);
        z.ring.scale.setScalar(rs);
        // dust curls off the cliff face in the breath before the fall
        z.dustT -= dt;
        if (z.dustT <= 0) {
          z.dustT = 0.22;
          if (this.onDust) {
            this.onDust(z.src.x + (Math.random() - 0.5) * 3, z.src.y - 1.2, z.src.z + (Math.random() - 0.5) * 3, 2);
          }
        }
        if (z.warning <= 0) {
          z.marker.visible = false;
          z.ring.visible = false;
          this._launch(z);
          z.timer = 5.4 + Math.random() * 3.2;
        } else {
          activeWarn++;
        }
      } else if (near && active) {
        z.timer -= dt;
        if (z.timer <= 0) {
          z.warning = 1.7;
          z.warnPulse = 0;
          z.dustT = 0;
          sfx.rockCrack(1);
          if (this.onWarn) this.onWarn(z);
        }
      } else if (!inZone) {
        // the slope settles again once the mage is out of the zone
        z.marker.visible = false;
        z.ring.visible = false;
        if (z.timer < 1.2) z.timer = 1.2;
      }
    }

    // ---- rolling boulders: gravity, ground bounce, downhill roll, hit test
    const footY = p ? p.y : 0;
    const sliding = player && player.pose ? player.pose.slide > 0.5 : false;
    for (const b of this.boulderPool) {
      if (!b.alive) continue;
      if (b.delay > 0) {
        b.delay -= dt;
        if (b.delay > 0) { activeBoulders++; continue; }
        b.mesh.visible = true;
      }
      b.life -= dt;
      b.vel.y -= 24 * dt;
      b.pos.addScaledVector(b.vel, dt);
      const gy = this.field.sample(b.pos.x, b.pos.z);
      const rest = gy + b.r * 0.62;
      if (b.pos.y <= rest) {
        b.pos.y = rest;
        if (b.vel.y < -3.0) {
          sfx.rockBounce(Math.min(1, -b.vel.y / 12));
          if (this.onDust) this.onDust(b.pos.x, gy + 0.3, b.pos.z, 1);
        }
        if (b.vel.y < 0) b.vel.y = -b.vel.y * 0.26;
        // roll downhill: the land's own slope pulls the stone
        const n = this.field.normal(b.pos.x, b.pos.z, this._v);
        const inv = 1 / Math.max(0.25, n.y);
        b.vel.x += n.x * inv * 15.0 * dt;
        b.vel.z += n.z * inv * 15.0 * dt;
        const fr = Math.max(0, 1 - 0.75 * dt);
        b.vel.x *= fr; b.vel.z *= fr;
        const sp = Math.hypot(b.vel.x, b.vel.z);
        if (sp > 15) { b.vel.x *= 15 / sp; b.vel.z *= 15 / sp; }
      }
      // tumble the stone
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += b.spin.x * dt;
      b.mesh.rotation.y += b.spin.y * dt;
      b.mesh.rotation.z += b.spin.z * dt;

      // the mage: a sliding body is lower and can slip under a leaping stone
      if (!b.hit && p) {
        const d = Math.hypot(b.pos.x - p.x, b.pos.z - p.z);
        const top = sliding ? 0.95 : 1.95;
        const dy = b.pos.y - p.y;
        if (d < b.r + 0.78 && dy > -0.4 && dy < top) {
          b.hit = true;
          this.state.hits++;
          const dmg = 12 + Math.floor(Math.random() * 5);
          if (this.onRockHit) this.onRockHit(dmg, { x: b.pos.x, y: b.pos.y, z: b.pos.z });
          // the stone glances off the body
          const l = d || 1;
          b.vel.x += ((b.pos.x - p.x) / l) * 3.2;
          b.vel.z += ((b.pos.z - p.z) / l) * 3.2;
          b.vel.y = Math.max(b.vel.y, 1.6);
        }
      }

      // spent: aged out or fallen far below the trail
      const out = b.life <= 0 || Math.abs(b.pos.x - b.zone.x) > 46 || Math.abs(b.pos.z - b.zone.z) > 46
        || b.pos.y < b.zone.y - 30;
      if (out) {
        b.alive = false;
        b.mesh.visible = false;
      } else activeBoulders++;
    }

    this.state.boulders = activeBoulders;
    this.state.warnings = activeWarn;
  }

  snapshot() {
    return {
      here: this.state.here,
      veins: this.veins.length,
      mined: this.state.mined,
      veinList: this.veins.map((v) => ({ id: v.id, kind: v.kind, x: +v.x.toFixed(1), z: +v.z.toFixed(1), mined: v.mined, how: v.how || null })),
      boulders: this.state.boulders,
      warnings: this.state.warnings,
      hits: this.state.hits,
      broken: this.state.broken,
      rocks: this.state.rocks,
      snow: this.cfg.snow,
      zones: this.zones.map((z) => ({
        id: z.id, x: +z.x.toFixed(1), z: +z.z.toFixed(1), y: +z.y.toFixed(1), r: z.r,
        timer: +Math.max(0, z.timer).toFixed(1), warning: +Math.max(0, z.warning).toFixed(2),
        src: { x: +z.src.x.toFixed(1), y: +z.src.y.toFixed(1), z: +z.src.z.toFixed(1) },
        launches: z.count,
      })),
    };
  }
}
