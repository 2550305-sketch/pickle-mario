// A humanoid rig with a sculpted face and layered gear: a skull shaped from a
// sphere (cheekbones, brow, jaw, sockets), skin with pores and sheen, and a
// leather cuirass under brushed steel pauldrons, vambraces and greaves.
// Shared by the player and the NPC; `detail` trims the small parts per tier.
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';
import {
  clothNormal, fabricDetail, skinNormal, skinRoughness, leatherNormal,
  leatherRoughness, metalNormal, metalRoughness, metalSkyEnv, irisTexture,
} from './textures.js';

function mergeGeoms(list) {
  let vcount = 0, icount = 0;
  for (const g of list) {
    vcount += g.getAttribute('position').count;
    icount += g.index ? g.index.count : g.getAttribute('position').count;
  }
  const pos = new Float32Array(vcount * 3);
  const nor = new Float32Array(vcount * 3);
  const uv = new Float32Array(vcount * 2);
  const idx = new Uint32Array(icount);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('uv');
    pos.set(p.array, vo * 3);
    if (n) nor.set(n.array, vo * 3);
    if (t) uv.set(t.array, vo * 2);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo; io += g.index.count; }
    else { for (let i = 0; i < p.count; i++) idx[io + i] = i + vo; io += p.count; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// join a few primitives (each with its own matrix) into one mesh
function part(prims, material, cast = true) {
  const geos = prims.map(({ geo, pos, rot, scale }) => {
    const g = geo.clone();
    if (scale) g.scale(scale.x ?? 1, scale.y ?? 1, scale.z ?? 1);
    if (rot) { g.rotateX(rot.x || 0); g.rotateY(rot.y || 0); g.rotateZ(rot.z || 0); }
    if (pos) g.translate(pos.x || 0, pos.y || 0, pos.z || 0);
    return g;
  });
  const merged = geos.length === 1 ? geos[0] : mergeGeoms(geos);
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- textures
// generated once and shared by every humanoid: pores, hide grain, polish lines
let TEX = null;
function charTex() {
  if (!TEX) {
    TEX = {
      skinN: skinNormal(256),
      skinR: skinRoughness(128),
      leatherN: leatherNormal(256),
      leatherR: leatherRoughness(128),
      metalN: metalNormal(256),
      metalR: metalRoughness(128),
      env: metalSkyEnv(256),
      iris: irisTexture(64),
      clothN: clothNormal(256, 7, 1.4),
      fabric: fabricDetail(256),
    };
    TEX.skinN.repeat.set(4.5, 4.5);
    TEX.skinR.repeat.set(3, 3);
    TEX.leatherN.repeat.set(1.3, 1.3);
    TEX.leatherR.repeat.set(1.8, 1.8);
    TEX.metalN.repeat.set(3, 1);
    TEX.metalR.repeat.set(3, 1);
    TEX.clothN.repeat.set(3, 3);
    TEX.fabric.repeat.set(1.6, 2.4);
    TEX.env.mapping = THREE.EquirectangularReflectionMapping;
    TEX.env.wrapS = THREE.RepeatWrapping;
  }
  return TEX;
}

const SPH = new THREE.SphereGeometry(1, 18, 14);
const CAP = (r, len) => new THREE.CapsuleGeometry(r, len, 5, 12);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, false);
const SHELL = (rt, rb, h, seg = 20, t0 = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, true, t0, tl);

function folds(geo, amp = 0.012, freq = 14) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = Math.sin(a * freq) * 0.5 + noise2(a * 3 + y * 2, y * 6) * 0.5;
    const r = Math.hypot(x, z);
    if (r < 1e-5) continue;
    const f = 1 + (k * amp) / Math.max(r, 0.05);
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- skull
// A sphere shaped into a head: the front contour is set from a profile table,
// then the nose ridge, lips, brow ridge, cheekbones and eye sockets are pushed
// in or out of the surface, and the skin is tinted per vertex. Keeping the
// features in the surface (rather than gluing primitives on) avoids the mask
// look and lets the shading flow over the cheek into the nose.
function sculptSkull(geo, HW, HH, HD) {
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const blob = (x, y, z, cx, cy, cz, sx, sy, sz) => {
    const dx = (x - cx) / sx, dy = (y - cy) / sy, dz = (z - cz) / sz;
    return Math.exp(-(dx * dx + dy * dy + dz * dz));
  };
  // the front contour of a face (unit height): forehead, brow, eye line,
  // muzzle, then the chin
  const FRONT = [
    [1.00, 0.00], [0.80, 0.42], [0.60, 0.70], [0.36, 0.90], [0.20, 0.99],
    [0.02, 0.965], [-0.07, 0.90], [-0.36, 0.95], [-0.55, 0.90], [-0.68, 0.84],
    [-0.80, 0.79], [-0.91, 0.73], [-0.97, 0.45], [-1.00, 0.0],
  ];
  const frontZ = (y) => {
    for (let i = 0; i < FRONT.length - 1; i++) {
      const a = FRONT[i], b = FRONT[i + 1];
      if (y <= a[0] && y >= b[0]) {
        const t = (a[0] - y) / (a[0] - b[0] || 1);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return 0;
  };
  // nose: how far the ridge stands proud at a height, and how wide it is
  const RIDGE = [[0.050, 0.001], [0.032, 0.005], [0.008, 0.011], [-0.014, 0.017], [-0.030, 0.019], [-0.040, 0.011], [-0.047, 0.0]];
  const ridge = (y) => {
    for (let i = 0; i < RIDGE.length - 1; i++) {
      const a = RIDGE[i], b = RIDGE[i + 1];
      if (y <= a[0] && y >= b[0]) {
        const t = (a[0] - y) / (a[0] - b[0] || 1);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return 0;
  };
  const EX = 0.0320, EY = 0.0125;    // eye centre, mirrored

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // 1. the front contour, keeping the horizontal section
    if (z > 1e-4) {
      const rad = Math.sqrt(Math.max(1e-4, 1 - y * y));
      const f = Math.min(1, z / rad);
      z = f * frontZ(y) * (0.35 + 0.65 * Math.abs(f));
    }
    // 2. jaw narrows under the cheekbones, the crown narrows above the brow
    const low = Math.max(0, -y);
    x *= 1 - 0.15 * Math.pow(low, 1.9);
    y -= 0.030 * Math.pow(low, 3.0);
    const up = Math.max(0, y);
    x *= 1 - 0.12 * up * up;
    if (z < -0.25 && y > -0.2) z *= 0.95;

    // 3. to metres: the head is HW/HH/HD half-extents around (0, 0.02, 0.006)
    let X = x * HW, Y = y * HH + 0.020, Z = z * HD + 0.006;

    // 4. features in metres
    const face = Math.max(0, Z);                        // only the front half
    let dz = 0;
    const ax = Math.abs(X);
    // cheekbones, jaw corner, temples
    dz += 0.013 * (blob(ax, Y, Z, 0.046, -0.014, 0.062, 0.026, 0.021, 0.026) - blob(ax, Y, Z, 0.0, 0.0, 0.0, 40, 40, 40));
    dz += 0.006 * blob(ax, Y, Z, 0.044, -0.056, 0.030, 0.020, 0.017, 0.022);
    dz -= 0.008 * blob(ax, Y, Z, 0.064, 0.030, 0.018, 0.019, 0.020, 0.020);
    // brow ridge and glabella
    const brow = blob(ax, Y, Z, 0.027, 0.030, 0.078, 0.021, 0.011, 0.018);
    dz += 0.007 * brow + 0.005 * blob(ax, Y, Z, 0.0, 0.033, 0.081, 0.016, 0.011, 0.016);
    // eye sockets: a recessed almond the eyeball sits in
    const eu = (ax - EX) / 0.0225, ev = (Y - EY) / 0.0135;
    const eyeD = Math.pow(Math.abs(eu), 2.3) + Math.pow(Math.abs(ev), 2.6);
    const socket = eyeD < 1.25 ? Math.max(0, 1 - eyeD / 1.25) : 0;
    dz -= 0.0135 * socket;
    // eyelid crease above the opening
    dz -= 0.0016 * blob(ax, Y, Z, 0.032, 0.0295, 0.080, 0.015, 0.0028, 0.010);
    // the nose: ridge, tip and wings
    const r = ridge(Y);
    if (r > 0) {
      const w = 0.0092 + 0.0060 * Math.max(0, Math.min(1, (0.02 - Y) / 0.05));
      dz += r * Math.exp(-Math.pow(X / w, 2)) * Math.min(1, face * 6);
    }
    dz += 0.0068 * (blob(ax, Y, Z, 0.0122, -0.0345, 0.0895, 0.0072, 0.0062, 0.0072));
    // lips and the groove between them, and the philtrum above
    const lipU = blob(X, Y, Z, 0, -0.0525, 0.0885, 0.0165, 0.0062, 0.0090);
    const lipL = blob(X, Y, Z, 0, -0.0605, 0.0880, 0.0150, 0.0072, 0.0090);
    dz += 0.0044 * lipU + 0.0050 * lipL;
    dz -= 0.0034 * blob(X, Y, Z, 0, -0.0565, 0.0915, 0.0175, 0.0019, 0.0110);
    dz -= 0.0020 * blob(X, Y, Z, 0, -0.0455, 0.0900, 0.0032, 0.0060, 0.0085);
    // nasolabial fold
    dz -= 0.0022 * blob(ax, Y, Z, 0.0195, -0.0335, 0.0795, 0.0080, 0.0100, 0.0080);

    const ln = Math.hypot(X, Y - 0.02, Z) || 1;
    X += (X / ln) * dz * 0.30;
    Y += (Y - 0.02) / ln * dz * 0.30;
    Z += (Z / ln) * dz;

    // 5. skin tint
    let cr = 1, cg = 1, cb = 1;
    const warm = blob(ax, Y, Z, 0.046, -0.020, 0.062, 0.030, 0.024, 0.030)
      + blob(X, Y, Z, 0, -0.030, 0.100, 0.016, 0.012, 0.016) * 0.9;   // nose tip
    cr += warm * 0.06; cg -= warm * 0.025; cb -= warm * 0.032;
    const stub = Math.max(0, (-Y - 0.030) / 0.045) * Math.max(0, Math.min(1, (Z + 0.02) / 0.08));
    cr -= stub * 0.10; cg -= stub * 0.085; cb -= stub * 0.05;
    const lip = Math.min(1, lipU * 1.15 + lipL * 1.05);
    cr = cr * (1 - lip * 0.18) + 0.30 * lip * 0.18;
    cg -= lip * 0.10; cb -= lip * 0.09;
    // eyebrows and the lash line read as hair on the skin
    const hairDark = Math.max(brow * 2.6, socket > 0.30 && Y > EY + 0.0040 ? 0.35 + socket * 1.1 : 0);
    const hd = Math.min(1, hairDark);
    cr *= 1 - hd * 0.82; cg *= 1 - hd * 0.82; cb *= 1 - hd * 0.80;
    const shade = socket * 0.10 + blob(ax, Y, Z, 0.032, 0.024, 0.082, 0.020, 0.010, 0.020) * 0.06;
    cr -= shade; cg -= shade * 1.1; cb -= shade;
    const lit = Math.max(0, Y - 0.06) * 0.5;
    cr += lit; cg += lit; cb += lit * 0.8;

    p.setXYZ(i, X, Y, Z);
    colors[i * 3] = cr; colors[i * 3 + 1] = cg; colors[i * 3 + 2] = cb;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildHumanoid(opts = {}) {
  const o = {
    skin: 0xd9ab8c,
    cloth: 0x5a5f7e,
    clothDark: 0x3c405c,
    leather: 0x4a3626,
    gold: 0xc9a35c,
    steel: 0xa3a9b2,
    hair: 0x2b2320,
    height: 1.78,
    build: 1.0,
    hood: true,
    cloak: true,
    robe: true,
    detail: 1.0,          // 1 = every plate and strap, 0.35 = silhouette only
    ...opts,
  };
  const T = charTex();
  const D = Math.max(0, Math.min(1, o.detail));
  const fine = D > 0.55;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: o.skin, roughness: 1.0, metalness: 0.0,
    normalMap: T.skinN, normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: T.skinR,
    sheen: 0.85, sheenRoughness: 0.62, sheenColor: new THREE.Color(0xffd7bb),
    clearcoat: 0.06, clearcoatRoughness: 0.7,
  });
  const faceMat = skinMat.clone();
  faceMat.vertexColors = true;
  const clothMat = new THREE.MeshStandardMaterial({
    color: o.cloth, roughness: 0.9, metalness: 0.0,
    normalMap: T.clothN, normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const clothDarkMat = new THREE.MeshStandardMaterial({
    color: o.clothDark, roughness: 0.94, metalness: 0.0,
    normalMap: T.clothN, normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: o.leather, roughness: 1.0, metalness: 0.04,
    normalMap: T.leatherN, normalScale: new THREE.Vector2(0.46, 0.46),
    roughnessMap: T.leatherR,
  });
  const leatherDarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(o.leather).multiplyScalar(0.66), roughness: 1.0, metalness: 0.03,
    normalMap: T.leatherN, normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: T.leatherR,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(o.steel).multiplyScalar(0.72), roughness: 1.0, metalness: 0.62,
    normalMap: T.metalN, normalScale: new THREE.Vector2(0.38, 0.38),
    roughnessMap: T.metalR,
    envMap: T.env, envMapIntensity: 0.30,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: o.gold, roughness: 0.42, metalness: 0.80,
    normalMap: T.metalN, normalScale: new THREE.Vector2(0.18, 0.18),
    envMap: T.env, envMapIntensity: 0.55,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: o.hair, roughness: 0.52, metalness: 0.0,
    normalMap: T.clothN, normalScale: new THREE.Vector2(0.6, 0.6),
    sheen: 0.65, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x8a6c58),
    clearcoat: 0.05, clearcoatRoughness: 0.6,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xbdb4a6, roughness: 0.34, metalness: 0.0 });
  // the iris carries an ember that can be lit: 0 is an ordinary brown eye, and
  // the title screen wakes it into a gilded glow
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x6a3d18, roughness: 0.22, metalness: 0.0,
    emissive: new THREE.Color(0xffa94a), emissiveIntensity: 0,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x070505, roughness: 0.1,
    emissive: new THREE.Color(0xff7a20), emissiveIntensity: 0,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.hair).multiplyScalar(0.82), roughness: 0.85 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xa25f4e, roughness: 0.52, normalMap: T.skinN, normalScale: new THREE.Vector2(0.3, 0.3) });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x3d1f18, roughness: 0.6 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff9a3c, emissive: 0xff5a10, emissiveIntensity: 2.2, roughness: 0.3,
  });

  const s = o.height / 1.78;
  const root = new THREE.Group();

  // ---------------------------------------------------------------- skeleton
  const hips = new THREE.Group();
  hips.position.y = 0.94 * s;
  root.add(hips);

  const spine = new THREE.Group();
  hips.add(spine);

  // pelvis + torso: a tapered chest that narrows at the waist
  const torso = part([
    { geo: CYL(0.17 * o.build, 0.132, 0.40, 18), pos: { y: 0.25 }, scale: { x: 1.04, y: 1, z: 0.72 } },
    { geo: new THREE.SphereGeometry(0.16, 18, 12), pos: { y: 0.45 }, scale: { x: 1.34, y: 0.52, z: 0.8 } },
    { geo: new THREE.SphereGeometry(0.15, 18, 12), pos: { y: -0.02 }, scale: { x: 1.05, y: 0.62, z: 0.72 } },
  ], clothMat);
  spine.add(torso);

  // ---------------------------------------------------------------- armour
  // a padded leather cuirass: a shell that follows the torso, cut away at the back
  const cupProfile = [
    new THREE.Vector2(0.152, 0.040),
    new THREE.Vector2(0.168, 0.140),
    new THREE.Vector2(0.180, 0.240),
    new THREE.Vector2(0.193, 0.330),
    new THREE.Vector2(0.212, 0.410),
    new THREE.Vector2(0.214, 0.432),
    new THREE.Vector2(0.196, 0.442),
  ].map((v) => new THREE.Vector2(v.x * o.build, v.y));
  const cuirassGeo = folds(new THREE.LatheGeometry(cupProfile, 26, -1.32, 2.64), 0.02, 7);
  const cuirass = new THREE.Mesh(cuirassGeo, leatherMat);
  cuirass.scale.z = 0.66;
  cuirass.castShadow = true;
  cuirass.receiveShadow = true;
  spine.add(cuirass);

  const armourLeather = [
    // placket down the middle of the breastplate
    { geo: BOX, pos: { y: 0.255, z: 0.140 }, scale: { x: 0.028, y: 0.30, z: 0.014 } },
    // shoulder yoke over the top of the cuirass
    { geo: SHELL(0.204 * o.build, 0.196, 0.052, 22, -1.25, 2.5), pos: { y: 0.428 }, scale: { z: 0.64 } },
    // belt: a wide strap and a slung second strap
    { geo: SHELL(0.156 * o.build, 0.154, 0.055, 24), pos: { y: 0.040 }, scale: { z: 0.64 } },
    { geo: SHELL(0.162 * o.build, 0.161, 0.017, 24), pos: { y: -0.008 }, rot: { z: 0.05 }, scale: { z: 0.64 } },
  ];
  if (fine) {
    // a bandolier across the chest
    armourLeather.push({ geo: BOX, pos: { x: -0.012, y: 0.30, z: 0.128 }, rot: { z: 0.62, x: 0.05 }, scale: { x: 0.048, y: 0.40, z: 0.014 } });
  }
  spine.add(part(armourLeather, leatherMat));

  // pouches, a component satchel and a vial of embers on the belt
  const pouches = [
    { geo: BOX, pos: { x: 0.128, y: -0.062, z: 0.040 }, rot: { y: 0.38 }, scale: { x: 0.074, y: 0.10, z: 0.055 } },
    { geo: BOX, pos: { x: 0.128, y: -0.012, z: 0.042 }, rot: { y: 0.38 }, scale: { x: 0.078, y: 0.026, z: 0.058 } },
    { geo: BOX, pos: { x: -0.134, y: -0.042, z: 0.028 }, rot: { y: -0.24 }, scale: { x: 0.052, y: 0.074, z: 0.042 } },
  ];
  if (fine) {
    pouches.push({ geo: CYL(0.014, 0.019, 0.075, 10), pos: { x: -0.150, y: -0.026, z: -0.040 }, scale: { z: 0.9 } });
    pouches.push({ geo: new THREE.TorusGeometry(0.017, 0.004, 5, 12), pos: { x: -0.150, y: 0.014, z: -0.040 }, rot: { x: Math.PI / 2 } });
  }
  spine.add(part(pouches, leatherDarkMat));

  // metal: collar ring, buckle, clasp and studs
  const metalBits = [
    { geo: new THREE.TorusGeometry(0.089, 0.011, 6, 22), rot: { x: Math.PI / 2 }, pos: { y: 0.516 }, scale: { z: 0.80 } },
    { geo: BOX, pos: { y: 0.042, z: 0.118 }, scale: { x: 0.070, y: 0.060, z: 0.016 } },
    { geo: new THREE.TorusGeometry(0.023, 0.006, 5, 14), rot: { y: Math.PI / 2 }, pos: { x: -0.02, y: 0.30, z: 0.142 } },
  ];
  if (fine) {
    for (let i = 0; i < 4; i++) {
      const a = -0.66 + i * 0.44;
      metalBits.push({ geo: SPH, pos: { x: Math.sin(a) * 0.176, y: 0.40 - Math.abs(a) * 0.03, z: Math.cos(a) * 0.112 }, scale: { x: 0.009, y: 0.009, z: 0.006 } });
    }
    metalBits.push({ geo: SPH, pos: { x: 0.130, y: -0.058, z: 0.072 }, scale: { x: 0.008, y: 0.012, z: 0.007 } });
  }
  spine.add(part(metalBits, steelMat));

  const buckle = part([{ geo: BOX, pos: { y: 0.042, z: 0.128 }, scale: { x: 0.042, y: 0.034, z: 0.008 } }], goldMat);
  spine.add(buckle);
  // the ember vial: the mage's own fire, carried
  const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0125, 0.05, 10), emberMat);
  vial.position.set(-0.152, -0.056, -0.038);
  spine.add(vial);

  // ---------------------------------------------------------------- neck/head
  const neck = new THREE.Group();
  neck.position.set(0, 0.50, 0);
  spine.add(neck);
  neck.add(part([{ geo: CAP(0.044, 0.055), pos: { y: 0.02 }, scale: { z: 0.92 } }], skinMat));

  const head = new THREE.Group();
  head.position.y = 0.125;
  neck.add(head);

  const HW = 0.078, HH = 0.108, HD = 0.097;
  const skullGeo = sculptSkull(new THREE.SphereGeometry(1, 76, 58), HW, HH, HD);
  const skull = new THREE.Mesh(skullGeo, faceMat);
  skull.castShadow = true;
  skull.receiveShadow = true;
  head.add(skull);

  // ears: a flattened shell with a rolled rim and a darker concha
  const earParts = [];
  const conchaParts = [];
  for (const side of [-1, 1]) {
    earParts.push({ geo: SPH, pos: { x: 0.0762 * side, y: 0.008, z: -0.008 }, rot: { y: 0.26 * side, z: 0.12 * side }, scale: { x: 0.010, y: 0.026, z: 0.017 } });
    earParts.push({ geo: new THREE.TorusGeometry(0.0115, 0.0032, 5, 12, Math.PI * 1.1), pos: { x: 0.0749 * side, y: 0.010, z: -0.010 }, rot: { y: 0.40 * side, z: -0.5 * side }, scale: { x: 1, y: 1.15, z: 1 } });
    conchaParts.push({ geo: SPH, pos: { x: 0.0758 * side, y: 0.006, z: -0.005 }, scale: { x: 0.004, y: 0.010, z: 0.007 } });
  }
  head.add(part(earParts, skinMat));
  head.add(part(conchaParts, new THREE.MeshStandardMaterial({ color: 0xb9856c, roughness: 0.62 })));

  // eyes: sclera, textured iris, pupil and a catchlight, under an almond of
  // skin that tucks the rest of the eyeball away behind the lids
  const lidShell = (ER) => {
    const g = new THREE.SphereGeometry(ER * 1.05, 64, 44);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const u = x / (ER * 1.04);
      const v = y / (ER * (y > 0 ? 0.44 : 0.40));
      const d = Math.hypot(u, v + 0.03);
      const t = Math.min(1, Math.max(0, (d - 0.72) / 0.55));
      const k = 0.64 + 0.36 * (t * t * (3 - 2 * t));
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const eyes = [];
  for (const side of [-1, 1]) {
    const ex = 0.0320 * side, ey = 0.0123, ez = 0.0818;
    const ER = 0.0132;
    // everything that belongs to the eyeball sits in one group at the eye
    // centre, so the whole eye can be shut by squashing it vertically
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, ey, ez);
    head.add(eyeGroup);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(ER, 20, 16), eyeWhiteMat);
    eye.scale.set(1, 0.95, 0.76);
    eye.castShadow = false;
    eyeGroup.add(eye);
    // discs that follow the eyeball instead of floating in front of it
    const disc = (r, mat, lift) => {
      const g = new THREE.CircleGeometry(r, 22);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        const z = Math.sqrt(Math.max(0, ER * ER * 0.76 * 0.76 - x * x - y * y));
        p.setZ(i, z + lift);
      }
      g.computeVertexNormals();
      return new THREE.Mesh(g, mat);
    };
    const iris = disc(0.0068, irisMat, 0.0004);
    const pupil = disc(0.0022, pupilMat, 0.0008);
    eyeGroup.add(iris);
    eyeGroup.add(pupil);
    const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0009, 8), glintMat);
    glint.position.set(-0.0016, 0.0027, ER * 0.76 * 0.92);
    eyeGroup.add(glint);
    // the closed lid: a skin lens over the aperture, grown from nothing as the
    // eye shuts, and a dark lash line along the join
    const lidBand = new THREE.Mesh(SPH, skinMat);
    lidBand.position.set(0, 0.0002, 0.0022);
    lidBand.scale.set(0.0215, 0.0002, 0.0098);
    lidBand.castShadow = false;
    lidBand.visible = false;
    eyeGroup.add(lidBand);
    const lashes = new THREE.Mesh(BOX, browMat);
    lashes.position.set(0, -0.0007, ER * 0.76 * 0.94);
    lashes.scale.set(0.0185, 0.0015, 0.0022);
    lashes.visible = false;
    eyeGroup.add(lashes);
    const lids = new THREE.Mesh(lidShell(ER), skinMat);
    lids.position.set(ex, ey, ez);
    lids.scale.set(1, 0.95, 0.78);
    lids.castShadow = false;
    head.add(lids);
    // the ember halo that blooms out of the iris when it wakes
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: eyeGlowTexture(), color: 0xffb350, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false,
    }));
    glow.position.set(0, 0, ER * 0.9);
    glow.scale.setScalar(0.06);
    glow.visible = false;
    eyeGroup.add(glow);
    eyes.push({ group: eyeGroup, iris, pupil, glint, lidBand, lashes, glow, side });
  }

  // 1 = wide awake, 0 = shut: the eyeball squashes to a slit, the lid grows
  // across it and the lash line appears
  const setEyeOpen = (v) => {
    const o = Math.max(0, Math.min(1, v));
    for (const e of eyes) {
      e.group.scale.y = 0.10 + 0.90 * o;
      const shut = Math.max(0, 1 - o / 0.92);
      e.lidBand.visible = shut > 0.005;
      e.lidBand.scale.y = 0.0002 + 0.0104 * shut;
      e.lashes.visible = o < 0.42;
      e.lashes.scale.y = 0.0011 + 0.0011 * Math.min(1, (0.42 - o) / 0.2);
    }
  };
  const setEyeGlow = (v) => {
    const g = Math.max(0, v);
    irisMat.emissiveIntensity = g * 6.0;
    pupilMat.emissiveIntensity = g * 0.5;
    for (const e of eyes) {
      e.glint.scale.setScalar(1 + g * 1.8);
      if (e.glow) {
        e.glow.visible = g > 0.02;
        e.glow.material.opacity = Math.min(1, g * 1.1) * 0.85;
        e.glow.scale.setScalar((0.045 + 0.03 * g) / (e.group.scale.y || 1));
        e.glow.scale.y = (0.045 + 0.03 * g) / (e.group.scale.y || 1);
      }
    }
  };

  // hair: a shell that follows the skull with the face left open, a swept
  // fringe over the brow and a mass at the nape
  // one shell, with the hairline cut into it: high over the brow, dipping at
  // the temples, open across the face
  const hairGeo = new THREE.SphereGeometry(1, 72, 52);
  {
    const p = hairGeo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let X = x * HW * 1.055, Y = y * HH * 1.045 + 0.020, Z = z * HD * 1.045 + 0.006;
      const ax = Math.abs(X) / HW;
      const line = 0.0835 - 0.060 * Math.pow(Math.min(1, ax), 1.9);   // hairline height
      const face = Math.max(0, Z) / HD;                              // 0 at the ears, 1 at the nose
      const below = (line - Y) / 0.012 + (face - 0.55) * 3.2;        // >0 means bare skin
      const t = Math.min(1, Math.max(0, below));
      const k = 1 - 0.34 * t;                                        // tuck the face side well inside
      p.setXYZ(i, X * k, Y - 0.006 * t, Z * k);
    }
    hairGeo.computeVertexNormals();
  }
  const hair = part([
    { geo: hairGeo },
    // a swept fringe over the middle of the brow
    { geo: SPH, pos: { x: 0.004, y: 0.0862, z: 0.0838 }, rot: { x: 0.22, z: 0.10 }, scale: { x: 0.038, y: 0.013, z: 0.017 } },
    { geo: SPH, pos: { x: -0.030, y: 0.0800, z: 0.0788 }, rot: { x: 0.26, z: -0.14 }, scale: { x: 0.022, y: 0.011, z: 0.016 } },
    // nape
    { geo: SPH, pos: { y: -0.030, z: -0.058 }, scale: { x: 0.066, y: 0.056, z: 0.044 } },
    // sideburns
    { geo: CAP(0.0075, 0.022), pos: { x: -0.0715, y: 0.014, z: 0.004 }, rot: { z: 0.10 } },
    { geo: CAP(0.0075, 0.022), pos: { x: 0.0715, y: 0.014, z: 0.004 }, rot: { z: -0.10 } },
  ], hairMat);
  head.add(hair);

  // hood (open at the face) and mantle
  const hoodGroup = new THREE.Group();
  head.add(hoodGroup);
  if (o.hood) {
    const hoodGeo = new THREE.SphereGeometry(0.135, 20, 16, Math.PI * 0.56, Math.PI * 1.88, 0, Math.PI * 0.86);
    const hood = new THREE.Mesh(folds(hoodGeo, 0.06, 9), clothMat);
    hood.position.set(0, 0.03, -0.02);
    hood.scale.set(1.02, 1.12, 1.12);
    hood.rotation.x = -0.12;
    hood.castShadow = true;
    hoodGroup.add(hood);
    const peak = new THREE.Mesh(folds(new THREE.ConeGeometry(0.115, 0.26, 14, 3, true), 0.05, 7), clothMat);
    peak.position.set(0, 0.10, -0.085);
    peak.rotation.x = 0.55;
    peak.castShadow = true;
    hoodGroup.add(peak);
  }

  // ---------------------------------------------------------------- arms
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.198 * side * o.build, 0.44, 0);
    spine.add(shoulder);
    shoulder.add(part([{ geo: SPH, pos: { y: -0.01 }, scale: { x: 0.062, y: 0.058, z: 0.06 } }], o.robe ? clothMat : skinMat));

    const upper = part([{ geo: CAP(0.046, 0.22), pos: { y: -0.14 } }], o.robe ? clothMat : skinMat);
    shoulder.add(upper);

    // pauldron: a domed cap and one or two lames, with a rolled gold edge
    if (D > 0.2) {
      const plates = [
        { geo: new THREE.SphereGeometry(0.094, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), pos: { x: 0.002 * side, y: 0.004 }, rot: { z: -0.16 * side }, scale: { x: 0.98, y: 0.62, z: 1.04 } },
      ];
      if (D > 0.5) {
        plates.push({ geo: new THREE.SphereGeometry(0.090, 22, 10, 0, Math.PI * 2, Math.PI * 0.44, Math.PI * 0.18), pos: { x: 0.010 * side, y: -0.030 }, rot: { z: -0.22 * side }, scale: { x: 1.0, y: 0.80, z: 1.02 } });
        plates.push({ geo: new THREE.SphereGeometry(0.086, 20, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.16), pos: { x: 0.017 * side, y: -0.060 }, rot: { z: -0.30 * side }, scale: { x: 1.0, y: 0.80, z: 1.0 } });
      }
      const pauldron = part(plates, steelMat);
      shoulder.add(pauldron);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.0038, 5, 24), goldMat);
      rim.position.set(0.002 * side, 0.026, 0);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(0.98, 1.04, 1);
      shoulder.add(rim);
      if (fine) {
        // a leather strap under the dome
        shoulder.add(part([{ geo: new THREE.TorusGeometry(0.049, 0.007, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: -0.135 } }], leatherMat));
        shoulder.add(part([{ geo: SPH, pos: { x: 0.052 * side, y: -0.02, z: 0.03 }, scale: { x: 0.010, y: 0.010, z: 0.006 } }], goldMat));
      }
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);
    elbow.add(part([{ geo: SPH, scale: { x: 0.046, y: 0.042, z: 0.046 } }], o.robe ? clothMat : skinMat));
    const fore = part([{ geo: CAP(0.038, 0.2), pos: { y: -0.12 } }], o.robe ? clothMat : skinMat);
    elbow.add(fore);

    // vambrace: a steel sleeve with two straps, open at the inside of the arm
    if (D > 0.2) {
      const vam = part([
        { geo: SHELL(0.050, 0.043, 0.165, 16, -1.9, 3.8), pos: { y: -0.115 } },
        { geo: BOX, pos: { y: -0.135, z: 0.044 }, rot: { x: -0.12 }, scale: { x: 0.014, y: 0.15, z: 0.010 } },
      ], steelMat);
      elbow.add(vam);
      const strapsV = part([
        { geo: new THREE.TorusGeometry(0.048, 0.0062, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: -0.055 } },
        { geo: new THREE.TorusGeometry(0.044, 0.0062, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: -0.180 } },
      ], leatherMat, false);
      elbow.add(strapsV);
      if (fine) {
        elbow.add(part([{ geo: SPH, pos: { x: 0.0, y: -0.19, z: 0.046 }, scale: { x: 0.009, y: 0.012, z: 0.006 } }], goldMat));
      }
    }

    const wrist = new THREE.Group();
    wrist.position.y = -0.26;
    elbow.add(wrist);
    // hand: palm + fingers
    const handParts = [{ geo: BOX, pos: { y: -0.035 }, scale: { x: 0.062, y: 0.075, z: 0.028 } }];
    for (let i = 0; i < 4; i++) {
      handParts.push({ geo: CAP(0.008, 0.045), pos: { x: (-0.021 + i * 0.014) * side, y: -0.098 }, rot: { x: 0.12 } });
    }
    handParts.push({ geo: CAP(0.009, 0.035), pos: { x: 0.03 * side, y: -0.062, z: 0.012 }, rot: { z: 0.5 * side } });
    const hand = part(handParts, skinMat);
    wrist.add(hand);
    // glove cuff
    wrist.add(part([
      { geo: SHELL(0.041, 0.038, 0.055, 14), pos: { y: 0.008 } },
      { geo: new THREE.TorusGeometry(0.040, 0.005, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: 0.032 } },
    ], leatherMat, false));
    return { shoulder, elbow, wrist, upper };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---------------------------------------------------------------- legs
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(0.082 * side, -0.02, 0);
    hips.add(hip);
    const thighG = part([{ geo: CAP(0.064, 0.29), pos: { y: -0.21 } }], clothDarkMat);
    hip.add(thighG);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);
    knee.add(part([{ geo: SPH, scale: { x: 0.052, y: 0.05, z: 0.052 } }], clothDarkMat));
    const shinG = part([{ geo: CAP(0.046, 0.30), pos: { y: -0.19 } }], clothDarkMat);
    knee.add(shinG);
    if (D > 0.2) {
      // knee cop and a strapped greave over the shin
      knee.add(part([
        { geo: new THREE.SphereGeometry(0.058, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), pos: { y: 0.012, z: 0.012 }, rot: { x: Math.PI * 0.06 }, scale: { y: 0.85, z: 1.0 } },
      ], steelMat));
      knee.add(part([
        { geo: SHELL(0.050, 0.041, 0.245, 16, -1.75, 3.5), pos: { y: -0.165 } },
        { geo: BOX, pos: { y: -0.16, z: 0.045 }, scale: { x: 0.013, y: 0.22, z: 0.010 } },
      ], steelMat));
      knee.add(part([
        { geo: new THREE.TorusGeometry(0.049, 0.006, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: -0.085 } },
        { geo: new THREE.TorusGeometry(0.044, 0.006, 5, 14), rot: { x: Math.PI / 2 }, pos: { y: -0.275 } },
      ], leatherMat, false));
    }
    const ankle = new THREE.Group();
    ankle.position.y = -0.40;
    knee.add(ankle);
    const foot = part([
      { geo: CAP(0.038, 0.05), pos: { y: -0.03 } },
      { geo: BOX, pos: { y: -0.055, z: 0.045 }, scale: { x: 0.085, y: 0.055, z: 0.175 } },
    ], leatherMat);
    ankle.add(foot);
    if (D > 0.3) {
      ankle.add(part([
        { geo: BOX, pos: { y: -0.058, z: 0.108 }, scale: { x: 0.078, y: 0.042, z: 0.062 } },
        { geo: new THREE.TorusGeometry(0.041, 0.006, 5, 12), rot: { x: Math.PI / 2 }, pos: { y: 0.002, z: 0.004 } },
      ], steelMat, false));
    }
    return { hip, knee, ankle };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---------------------------------------------------------------- robe skirt
  let skirt = null;
  if (o.robe) {
    // an open-front robe: the split lets the legs swing without tearing through
    const SPLIT = 1.05;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const r = 0.168 + Math.pow(t, 2.2) * 0.26;
      pts.push(new THREE.Vector2(r, 0.10 - t * 0.88));
    }
    const skirtGeo = folds(new THREE.LatheGeometry(pts, 30, SPLIT, Math.PI * 2 - SPLIT * 2), 0.05, 13);
    skirt = new THREE.Mesh(skirtGeo, clothMat);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    hips.add(skirt);
    // gold hem along the split edge
    const hemPts = pts.slice(13).map((v) => new THREE.Vector2(v.x + 0.006, v.y + 0.004));
    const hem = new THREE.Mesh(new THREE.LatheGeometry(hemPts, 30, SPLIT, Math.PI * 2 - SPLIT * 2), goldMat);
    hem.position.y = -0.005;
    hips.add(hem);
  }

  // mantle: a short wool drape over the back of the shoulders, open at the front
  if (o.robe) {
    const mantle = new THREE.Mesh(folds(SHELL(0.196, 0.232, 0.24, 24, Math.PI * 0.52, Math.PI * 0.96), 0.05, 11), clothDarkMat);
    mantle.position.set(0, 0.33, 0.006);
    mantle.rotation.x = 0.02;
    mantle.scale.z = 0.95;
    mantle.castShadow = true;
    spine.add(mantle);
  }

  return {
    root, hips, spine, torso, neck, head, hoodGroup, hair, cuirass,
    armL, armR, legL, legR, skirt,
    eyes, setEyeOpen, setEyeGlow,
    materials: { skinMat, faceMat, clothMat, clothDarkMat, leatherMat, leatherDarkMat, goldMat, steelMat, hairMat },
    scale: s,
  };
}

// ------------------------------------------------------------------ cloak
export function buildCloak(cols = 10, rows = 14, color = 0x5c6688, opts = {}) {
  const w = cols + 1;
  const count = (cols + 1) * (rows + 1);
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  const idx = [];
  const base = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= cols; i++) {
      const k = j * w + i;
      const u = i / cols - 0.5;
      const au = Math.abs(u) * 2;                   // 0 down the spine, 1 at the edge
      const half = lerp(0.205, 0.40, Math.pow(v, 0.82));
      // vertical folds give the rest shape a woven drape instead of a flat sheet
      const fold = Math.cos(u * Math.PI * 7.4 + v * 1.35) * 0.5 + 0.5;
      const wrap = 1 - au * au;                      // the collar wraps the shoulders
      base.push({
        u, v,
        x: u * half * 2,
        y: lerp(1.44, 0.235, v) + (fold - 0.5) * 0.008 * v,
        z: -0.092 - 0.05 * wrap - 0.085 * v + (fold - 0.5) * 0.036 * (0.3 + 0.7 * v),
      });
      uvs[k * 2] = i / cols;
      uvs[k * 2 + 1] = j / rows;
      // a smooth, continuous shade: dark where the folds meet and toward the hem
      const shade = (0.88 - 0.27 * v) * (0.965 + 0.05 * fold) * (0.985 + 0.02 * (1 - au));
      colors[k * 3] = shade;
      colors[k * 3 + 1] = shade;
      colors[k * 3 + 2] = shade * 1.03;
    }
  }
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const k = j * w + i;
      verts[k * 3] = base[k].x;
      verts[k * 3 + 1] = base[k].y;
      verts[k * 3 + 2] = base[k].z;
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();

  const common = {
    color, roughness: 0.93, metalness: 0.02, side: THREE.DoubleSide,
    vertexColors: true,
    map: fabricMap(),
    normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.85, 0.85),
  };
  const mat = opts.mat || (opts.low
    ? new THREE.MeshStandardMaterial(common)
    : new THREE.MeshPhysicalMaterial({
      ...common,
      sheen: 0.55, sheenRoughness: 0.72, sheenColor: new THREE.Color(0x93a0c4),
      clearcoat: 0.03, clearcoatRoughness: 0.8,
    }));
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, geom: g, base, cols, rows, mat };
}

let CLOTH_NORMAL = null;
function clothNormalMap() {
  if (!CLOTH_NORMAL) {
    CLOTH_NORMAL = clothNormal(256, 7, 1.4);
    CLOTH_NORMAL.repeat.set(3, 3);
  }
  return CLOTH_NORMAL;
}

let FABRIC = null;
function fabricMap() {
  if (!FABRIC) {
    FABRIC = fabricDetail(256);
    FABRIC.repeat.set(1.6, 2.4);
  }
  return FABRIC;
}

// a soft radial sprite used for the waking eye's halo
let EYE_GLOW = null;
function eyeGlowTexture() {
  if (EYE_GLOW) return EYE_GLOW;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,214,1)');
  g.addColorStop(0.22, 'rgba(255,190,110,0.85)');
  g.addColorStop(0.52, 'rgba(255,120,40,0.28)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  EYE_GLOW = new THREE.CanvasTexture(c);
  EYE_GLOW.colorSpace = THREE.SRGBColorSpace;
  return EYE_GLOW;
}

function lerp(a, b, t) { return a + (b - a) * t; }
