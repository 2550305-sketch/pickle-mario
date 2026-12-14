// Trees, rocks, bushes and reed clumps scattered on the landscape.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, mulberry32 } from './noise.js';
import { biomeWeights } from './world.js';

// ------------------------------------------------------------------ helpers
function mergeGeoms(list) {
  let vcount = 0, icount = 0;
  for (const g of list) {
    vcount += g.getAttribute('position').count;
    icount += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(vcount * 3);
  const nor = new Float32Array(vcount * 3);
  const col = new Float32Array(vcount * 3);
  const idx = new Uint32Array(icount);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      pos[(vo + i) * 3] = p.getX(i); pos[(vo + i) * 3 + 1] = p.getY(i); pos[(vo + i) * 3 + 2] = p.getZ(i);
      if (n) { nor[(vo + i) * 3] = n.getX(i); nor[(vo + i) * 3 + 1] = n.getY(i); nor[(vo + i) * 3 + 2] = n.getZ(i); }
      if (c) { col[(vo + i) * 3] = c.getX(i); col[(vo + i) * 3 + 1] = c.getY(i); col[(vo + i) * 3 + 2] = c.getZ(i); }
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
      io += g.index.count;
    } else {
      for (let i = 0; i < p.count; i++) idx[io + i] = i + vo;
      io += p.count;
    }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function paint(geo, color, variance = 0.08, rng = Math.random) {
  const p = geo.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const base = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) {
    const v = 1 + (rng() - 0.5) * 2 * variance;
    c[i * 3] = base.r * v; c[i * 3 + 1] = base.g * v; c[i * 3 + 2] = base.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

// a lumpy foliage blob: sphere-ish, noise displaced, with leafy normal jitter
function blob(rng, radius, detail, color, squash = 0.8) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.getAttribute('position');
  const seedX = rng() * 100, seedZ = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * 1.6 + seedX, z * 1.6 + seedZ) * 0.22 + noise2(y * 3.1 + seedZ, x * 3.1) * 0.12;
    p.setXYZ(i, x * n, y * n * squash, z * n);
  }
  g.computeVertexNormals();
  return paint(g, color, 0.13, rng);
}

function trunkGeo(rng, height, rBase, rTop, color) {
  const seg = 9;
  const g = new THREE.CylinderGeometry(rTop, rBase, height, seg, 3, true);
  g.translate(0, height / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / height;
    const bend = noise2(i * 0.7, y * 2.1) * 0.09 * height * y * y;
    p.setX(i, p.getX(i) + bend);
    p.setZ(i, p.getZ(i) + bend * 0.6);
  }
  g.computeVertexNormals();
  return paint(g, color, 0.06, rng);
}

function branchGeo(rng, len, r0, r1, angle, azimuth, color) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
  g.translate(0, len / 2, 0);
  const m = new THREE.Matrix4()
    .makeRotationY(azimuth)
    .multiply(new THREE.Matrix4().makeRotationZ(angle));
  g.applyMatrix4(m);
  g.translate(0, len * 0.4, 0);
  return paint(g, color, 0.06, rng);
}

// --------------------------------------------------------------- tree species
function broadleaf(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = (7.5 + rng() * 4.5) * scale;
  const bark = new THREE.Color(0x5a4433).lerp(new THREE.Color(0x6f5b45), rng()).getHex();
  parts.push(trunkGeo(rng, H * 0.72, 0.34 * scale, 0.19 * scale, bark));
  const crowns = 4 + Math.floor(rng() * 3);
  const leafBase = 0x4f7a33;
  for (let i = 0; i < crowns; i++) {
    const a = rng() * Math.PI * 2;
    const r = (0.35 + rng() * 0.85) * H * 0.2;
    const y = H * (0.62 + rng() * 0.34);
    const rad = (0.55 + rng() * 0.6) * H * 0.23;
    const b = blob(rng, rad, 1, new THREE.Color(leafBase).lerp(new THREE.Color(0x7ba04a), rng() * 0.55).getHex(), 0.72 + rng() * 0.3);
    b.translate(Math.cos(a) * r, y, Math.sin(a) * r);
    parts.push(b);
    // a couple of limbs into the crown
    if (i < 3) {
      parts.push(branchGeo(rng, H * 0.34, 0.09 * scale, 0.04 * scale, 0.55 + rng() * 0.35, a, bark));
    }
  }
  return mergeGeoms(parts);
}

function conifer(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = (9 + rng() * 6) * scale;
  const bark = 0x4a3a2c;
  parts.push(trunkGeo(rng, H * 0.9, 0.28 * scale, 0.10 * scale, bark));
  const tiers = 7;
  const dark = new THREE.Color(0x22421f), lite = new THREE.Color(0x43663a);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = H * (0.16 + t * 0.74);
    const rad = (1.9 - t * 1.45) * scale * (0.85 + rng() * 0.3);
    const g = new THREE.ConeGeometry(rad, H * 0.3, 11, 2, true);
    // roughen the cone so the silhouette is not a clean triangle
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), yy = p.getY(k);
      const n = 1 + noise2(x * 2.2 + i, z * 2.2 - i) * 0.24;
      p.setXYZ(k, x * n, yy + noise2(x * 2.4, z * 2.4) * 0.22, z * n);
    }
    g.computeVertexNormals();
    paint(g, dark.clone().lerp(lite, rng() * 0.5).getHex(), 0.1, rng);
    g.translate(0, y + H * 0.15, 0);
    parts.push(g);
  }
  return mergeGeoms(parts);
}

function bush(seed, scale = 1) {
  const rng = mulberry32(seed);
  const parts = [];
  const n = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 0.7 * scale;
    const b = blob(rng, (0.55 + rng() * 0.6) * scale, 1, [0x43682e, 0x53793a, 0x3a5c28][i % 3], 0.75);
    b.translate(Math.cos(a) * r, (0.35 + rng() * 0.35) * scale, Math.sin(a) * r);
    parts.push(b);
  }
  return mergeGeoms(parts);
}

function rockGeo(seed, scale = 1) {
  const rng = mulberry32(seed);
  const g = new THREE.IcosahedronGeometry(1 * scale, 1);
  const p = g.getAttribute('position');
  const sx = rng() * 40, sz = rng() * 40;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.78 + noise2(x * 1.3 + sx, z * 1.3 + sz) * 0.34 + noise2(y * 2.4, x * 2.4 + sz) * 0.14;
    p.setXYZ(i, x * n * (0.9 + rng() * 0.2), y * n * 0.62, z * n * (0.9 + rng() * 0.2));
  }
  g.computeVertexNormals();
  const c = new THREE.Color(0x6f6a60).lerp(new THREE.Color(0x8a8276), rng()).getHex();
  paint(g, c, 0.12, rng);
  return g;
}

// reeds at the water's edge: thin blades in clusters
function reeds(seed) {
  const rng = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.7 + rng() * 0.9;
    const g = new THREE.CylinderGeometry(0.012, 0.03, h, 4, 1, true);
    g.translate(0, h / 2, 0);
    g.rotateZ((rng() - 0.5) * 0.35);
    g.translate((rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5);
    paint(g, new THREE.Color(0x6c7d3a).lerp(new THREE.Color(0x8f9a4e), rng()).getHex(), 0.1, rng);
    parts.push(g);
  }
  return mergeGeoms(parts);
}

// ----------------------------------------------------------------- placement
export function createScatter(field, quality, roads) {
  const group = new THREE.Group();
  group.name = 'scatter';
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, metalness: 0,
    flatShading: false, side: THREE.DoubleSide,
  });
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });

  const species = {
    broad: [broadleaf(11, 1.0), broadleaf(23, 0.85), broadleaf(37, 1.15)],
    pine: [conifer(51, 1.0), conifer(67, 0.8)],
    bush: [bush(71, 1.0), bush(83, 0.8)],
    rock: [rockGeo(91, 1.0), rockGeo(97, 1.4), rockGeo(103, 0.7)],
    reed: [reeds(113)],
  };

  const rng = mulberry32(4242);
  const bw = { meadow: 1, forest: 0, desert: 0 };

  // everything is bucketed into 320 m chunks so the woods can be culled by
  // distance: the continent is 3.2 km wide, the pictures only need what is near
  const CH = 320;
  const NCH = Math.ceil(WORLD.size / CH);
  const buckets = new Map();
  const chunkOf = (x, z) => {
    const cx = Math.max(0, Math.min(NCH - 1, Math.floor((x + WORLD.size / 2) / CH)));
    const cz = Math.max(0, Math.min(NCH - 1, Math.floor((z + WORLD.size / 2) / CH)));
    return cx + ',' + cz;
  };
  const bucket = (x, z) => {
    const k = chunkOf(x, z);
    let b = buckets.get(k);
    if (!b) {
      b = { trees: [], bushes: [], rocks: [], reeds: [], cx: Math.floor((x + WORLD.size / 2) / CH), cz: Math.floor((z + WORLD.size / 2) / CH) };
      buckets.set(k, b);
    }
    return b;
  };

  const MAX_TREES = quality.trees;
  const lim = WORLD.radius * 0.99;
  const grid = 11.5;
  let trees = 0;
  for (let gx = -lim; gx < lim; gx += grid) {
    for (let gz = -lim; gz < lim; gz += grid) {
      const jx = gx + rng() * grid;
      const jz = gz + rng() * grid;
      if (Math.hypot(jx, jz) > lim) continue;
      const h = field.sample(jx, jz);
      if (h > 330) continue;                       // no woods on the high rock
      const onRoad = roads ? roads.at(jx, jz) : 0;
      // no trunk on the bed, and no canopy closing over it either: the verge is
      // checked a couple of metres either side so the road stays open to the sky
      if (onRoad > 0.08) continue;
      if (roads && (roads.at(jx + 2.4, jz) > 0.20 || roads.at(jx - 2.4, jz) > 0.20
        || roads.at(jx, jz + 2.4) > 0.20 || roads.at(jx, jz - 2.4) > 0.20)) continue;
      const dSpawn = Math.hypot(jx - WORLD.spawn.x, jz - WORLD.spawn.z);
      if (dSpawn < 26) continue;
      // the wind altar keeps its stone ring clear of woods and boulders
      if (Math.hypot(jx - 120, jz + 8) < 15) continue;
      biomeWeights(jx, jz, bw);
      const forest = noise2(jx * 0.0042 + 3.1, jz * 0.0042 - 8.8) * 0.5 + 0.5;
      const nearLake = Math.hypot(jx - WORLD.lake.x, jz - WORLD.lake.z);
      const e = 1.2;
      const nx = field.sample(jx - e, jz) - field.sample(jx + e, jz);
      const nz = field.sample(jx, jz - e) - field.sample(jx, jz + e);
      const slope = Math.hypot(nx, nz) / (2 * e);
      const r = rng();

      if (h > WORLD.waterLevel + 0.4 && slope < 0.8) {
        // trees cluster into woods
        const treeChance = forest * 0.58 * (0.35 * bw.meadow + 1.55 * bw.forest + 0.05 * bw.desert) + forest * 0.12;
        if (r < treeChance && trees < MAX_TREES) {
          const coniferBias = Math.min(1, Math.max(0, (h - 18) / 90 + forest * 0.3));
          const isPine = rng() < coniferBias * 0.7 + bw.meadow * 0.1 - bw.forest * 0.15;
          bucket(jx, jz).trees.push({
            pine: isPine,
            x: jx, y: h, z: jz,
            s: 0.8 + rng() * (isPine ? 0.5 : 0.6),
            rot: rng() * Math.PI * 2,
          });
          trees++;
        } else if (r < 0.34 + bw.forest * 0.2) {
          if (onRoad > 0.16) continue;
          bucket(jx, jz).bushes.push({ x: jx, y: h, z: jz, s: 0.7 + rng() * 0.8, rot: rng() * 6.28 });
        } else if (r < 0.44 + bw.desert * 0.22 && slope > 0.10 - bw.desert * 0.08) {
          if (onRoad > 0.26) continue;
          bucket(jx, jz).rocks.push({ x: jx, y: h, z: jz, s: 0.5 + rng() * 1.6, rot: rng() * 6.28, v: Math.floor(rng() * 3) });
        }
        if (rng() < 0.05 && slope < 0.5 && onRoad < 0.18) {
          bucket(jx, jz).rocks.push({ x: jx + 2, y: h, z: jz - 2, s: 0.3 + rng() * 0.5, rot: rng() * 6.28, v: Math.floor(rng() * 3) });
        }
      }
      // reeds hug the shoreline
      if (h > WORLD.waterLevel - 0.55 && h < WORLD.waterLevel + 0.5 && nearLake < WORLD.lake.r * 1.25) {
        bucket(jx, jz).reeds.push({ x: jx, y: Math.max(h, WORLD.waterLevel - 0.15), z: jz, s: 0.8 + rng() * 1.1, rot: rng() * 6.28 });
      }
    }
  }

  // ---- instanced meshes, one set per species per chunk
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const makeInst = (geo, material, list, shadow, yOff) => {
    if (!list.length) return null;
    const inst = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((t, k) => {
      pv.set(t.x, t.y + (yOff || 0), t.z);
      q.setFromAxisAngle(up, t.rot);
      sc.set(t.s, t.s, t.s);
      m.compose(pv, q, sc);
      inst.setMatrixAt(k, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = shadow;
    inst.receiveShadow = true;
    inst.frustumCulled = true;
    inst.computeBoundingSphere();
    return inst;
  };

  const chunkList = [];
  let nTrees = 0, nBushes = 0, nRocks = 0, nReeds = 0;
  for (const b of buckets.values()) {
    const g = new THREE.Group();
    const cx = b.cx * CH - WORLD.size / 2 + CH / 2;
    const cz = b.cz * CH - WORLD.size / 2 + CH / 2;
    g.position.set(0, 0, 0);
    g.userData.center = { x: cx, z: cz };
    const broad = [[], [], []];
    const pine = [[], []];
    for (const t of b.trees) {
      const arr = t.pine ? pine[Math.floor(rng() * pine.length)] : broad[Math.floor(rng() * broad.length)];
      arr.push(t);
      nTrees++;
    }
    broad.forEach((arr, i) => { const o = makeInst(species.broad[i], mat, arr, true, -0.08); if (o) g.add(o); });
    pine.forEach((arr, i) => { const o = makeInst(species.pine[i], mat, arr, true, -0.08); if (o) g.add(o); });
    const rockB = [[], [], []];
    for (const r of b.rocks) { rockB[r.v % 3].push(r); nRocks++; }
    rockB.forEach((arr, i) => { const o = makeInst(species.rock[i], rockMat, arr, true, 0); if (o) g.add(o); });
    const bushB = [[], []];
    for (const r of b.bushes) { bushB[rng() < 0.5 ? 0 : 1].push(r); nBushes++; }
    bushB.forEach((arr, i) => { const o = makeInst(species.bush[i], mat, arr, true, 0); if (o) g.add(o); });
    nReeds += b.reeds.length;
    const re = makeInst(species.reed[0], mat, b.reeds, false, 0);
    if (re) g.add(re);
    if (g.children.length) {
      group.add(g);
      chunkList.push(g);
    }
  }


  return {
    group,
    counts: { trees: nTrees, bushes: nBushes, rocks: nRocks, reeds: nReeds },
    positions: { trees: [], rocks: [] },
    chunks: chunkList.length,
    // the woods are culled at a distance the tier can afford
    update(camera, tier) {
      const far = (tier && tier.scatterCull) || 600;
      const cx = camera.position.x, cz = camera.position.z;
      const f2 = far * far;
      for (const g of chunkList) {
        const c = g.userData.center;
        const dx = c.x - cx, dz = c.z - cz;
        const vis = dx * dx + dz * dz < f2;
        if (g.visible !== vis) g.visible = vis;
      }
    },
  };
}
