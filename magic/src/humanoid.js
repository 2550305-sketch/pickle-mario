// A proportioned humanoid rig built from smooth primitives: skull with a face,
// jointed limbs, folded cloth. Shared by the player and the NPC.
import * as THREE from '../vendor/three.module.min.js';
import { noise2 } from './noise.js';
import { clothNormal, fabricDetail } from './textures.js';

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
    if (scale) g.scale(scale.x, scale.y, scale.z);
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

const SPH = new THREE.SphereGeometry(1, 16, 12);
const CAP = (r, len) => new THREE.CapsuleGeometry(r, len, 5, 12);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, false);

function folds(geo, amp = 0.012, freq = 14, axis = 'y') {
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

export function buildHumanoid(opts = {}) {
  const o = {
    skin: 0xd9ab8c,
    cloth: 0x5a5f7e,
    clothDark: 0x3c405c,
    leather: 0x4a3626,
    gold: 0xc9a35c,
    hair: 0x2b2320,
    height: 1.78,
    build: 1.0,
    hood: true,
    cloak: true,
    robe: true,
    ...opts,
  };

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: o.skin, roughness: 0.56, metalness: 0.0,
    sheen: 0.85, sheenRoughness: 0.62, sheenColor: new THREE.Color(0xffd7bb),
    clearcoat: 0.06, clearcoatRoughness: 0.7,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: o.cloth, roughness: 0.9, metalness: 0.0,
    normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const clothDarkMat = new THREE.MeshStandardMaterial({
    color: o.clothDark, roughness: 0.94, metalness: 0.0,
    normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: o.leather, roughness: 0.74, metalness: 0.05, normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.35, 0.35) });
  const goldMat = new THREE.MeshStandardMaterial({ color: o.gold, roughness: 0.34, metalness: 0.85 });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: o.hair, roughness: 0.52, metalness: 0.0,
    normalMap: clothNormalMap(), normalScale: new THREE.Vector2(0.6, 0.6),
    sheen: 0.65, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x8a6c58),
    clearcoat: 0.05, clearcoatRoughness: 0.6,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d8, roughness: 0.35 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.25 });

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

  // belt
  const belt = part([{ geo: new THREE.TorusGeometry(0.148 * o.build, 0.021, 8, 24), rot: { x: Math.PI / 2 }, pos: { y: 0.045 } }], leatherMat);
  belt.scale.set(1.05, 1, 0.78);
  spine.add(belt);
  const buckle = part([{ geo: BOX, pos: { y: 0.045, z: 0.112 }, scale: { x: 0.052, y: 0.045, z: 0.02 } }], goldMat);
  spine.add(buckle);

  // ---------------------------------------------------------------- neck/head
  const neck = new THREE.Group();
  neck.position.set(0, 0.50, 0);
  spine.add(neck);
  neck.add(part([{ geo: CAP(0.045, 0.05), pos: { y: 0.02 } }], skinMat));

  const head = new THREE.Group();
  head.position.y = 0.125;
  neck.add(head);

  const HW = 0.088; // half head width
  const skullParts = [
    { geo: SPH, pos: { y: 0.03, z: 0.004 }, scale: { x: HW, y: 0.108, z: 0.097 } },      // cranium
    { geo: SPH, pos: { y: -0.032, z: 0.012 }, scale: { x: HW * 0.86, y: 0.072, z: 0.082 } }, // jaw
    { geo: SPH, pos: { y: -0.058, z: 0.036 }, scale: { x: HW * 0.60, y: 0.036, z: 0.052 } },  // chin
    { geo: SPH, pos: { x: -0.078, y: 0.012, z: 0.0 }, scale: { x: 0.02, y: 0.032, z: 0.022 } }, // ears
    { geo: SPH, pos: { x: 0.078, y: 0.012, z: 0.0 }, scale: { x: 0.02, y: 0.032, z: 0.022 } },
    { geo: new THREE.SphereGeometry(1, 12, 8), pos: { y: 0.046, z: 0.074 }, scale: { x: 0.049, y: 0.019, z: 0.021 } }, // brow
    { geo: new THREE.SphereGeometry(1, 12, 8), pos: { x: -0.046, y: -0.004, z: 0.062 }, scale: { x: 0.022, y: 0.026, z: 0.02 } }, // cheekbones
    { geo: new THREE.SphereGeometry(1, 12, 8), pos: { x: 0.046, y: -0.004, z: 0.062 }, scale: { x: 0.022, y: 0.026, z: 0.02 } },
  ];
  const skull = part(skullParts, skinMat);
  head.add(skull);

  // nose: bridge plus a tip, deep enough to cut the profile in third person
  const nose = part([
    { geo: CYL(0.010, 0.018, 0.055, 10), rot: { x: -0.30 }, pos: { y: 0.000, z: 0.083 }, scale: { x: 1, y: 1, z: 0.8 } },
    { geo: new THREE.SphereGeometry(1, 10, 8), pos: { y: -0.026, z: 0.088 }, scale: { x: 0.016, y: 0.014, z: 0.016 } },
    { geo: new THREE.SphereGeometry(1, 10, 8), pos: { x: -0.019, y: -0.024, z: 0.080 }, scale: { x: 0.008, y: 0.011, z: 0.012 } },
    { geo: new THREE.SphereGeometry(1, 10, 8), pos: { x: 0.019, y: -0.024, z: 0.080 }, scale: { x: 0.008, y: 0.011, z: 0.012 } },
  ], skinMat);
  head.add(nose);
  // brows and shaded sockets give the face a readable expression from a distance
  const browMat = new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.8 });
  const brows = part([
    { geo: CAP(0.0055, 0.026), rot: { z: Math.PI / 2, y: 0.12 }, pos: { x: -0.033, y: 0.040, z: 0.077 } },
    { geo: CAP(0.0055, 0.026), rot: { z: Math.PI / 2, y: -0.12 }, pos: { x: 0.033, y: 0.040, z: 0.077 } },
  ], browMat);
  head.add(brows);

  // lips
  const lips = part([{ geo: new THREE.SphereGeometry(1, 10, 8), pos: { y: -0.048, z: 0.077 }, scale: { x: 0.026, y: 0.008, z: 0.012 } }], new THREE.MeshStandardMaterial({ color: 0xa9755e, roughness: 0.6 }));
  head.add(lips);

  // eye sockets (a touch darker than the cheek) then the eye itself
  const socketMat = new THREE.MeshStandardMaterial({ color: 0xa98066, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), socketMat);
    socket.position.set(0.032 * side, 0.020, 0.069);
    socket.scale.set(1.06, 0.78, 0.42);
    head.add(socket);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 12, 10), eyeWhiteMat);
    eye.position.set(0.032 * side, 0.016, 0.072);
    eye.scale.set(1, 0.85, 0.7);
    head.add(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), irisMat);
    iris.position.set(0.033 * side, 0.016, 0.083);
    iris.scale.set(1, 1, 0.5);
    head.add(iris);
    // eyelid line
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0175, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), skinMat);
    lid.position.set(0.032 * side, 0.021, 0.071);
    lid.scale.set(1.05, 0.9, 0.75);
    head.add(lid);
  }

  // hair: a scalp cap open at the face, a fringe and a mass at the nape. The
  // strands the hair system simulates are rooted over this shell.
  const hair = part([
    // cap over the crown and down the sides, open around the face
    { geo: new THREE.SphereGeometry(0.1015, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.40), pos: { y: 0.030, z: -0.004 }, scale: { x: 1.05, y: 1.18, z: 1.06 } },
    // hair falling down the back of the head
    { geo: new THREE.SphereGeometry(0.079, 16, 14), pos: { y: -0.004, z: -0.050 }, scale: { x: 1.14, y: 1.30, z: 0.80 } },
    // a fringe brushed forward over the brow
    { geo: new THREE.SphereGeometry(0.05, 16, 10), pos: { y: 0.058, z: 0.058 }, scale: { x: 1.52, y: 0.60, z: 0.80 }, rot: { x: 0.22 } },
    // side locks at the temples
    { geo: CAP(0.014, 0.05), pos: { x: -0.077, y: 0.005, z: 0.032 }, rot: { z: 0.18 } },
    { geo: CAP(0.014, 0.05), pos: { x: 0.077, y: 0.005, z: 0.032 }, rot: { z: -0.18 } },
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

    const elbow = new THREE.Group();
    elbow.position.y = -0.30;
    shoulder.add(elbow);
    elbow.add(part([{ geo: SPH, scale: { x: 0.046, y: 0.042, z: 0.046 } }], o.robe ? clothMat : skinMat));
    const fore = part([{ geo: CAP(0.038, 0.2), pos: { y: -0.12 } }], o.robe ? clothMat : skinMat);
    elbow.add(fore);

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
    const ankle = new THREE.Group();
    ankle.position.y = -0.40;
    knee.add(ankle);
    const foot = part([
      { geo: CAP(0.038, 0.05), pos: { y: -0.03 } },
      { geo: BOX, pos: { y: -0.055, z: 0.045 }, scale: { x: 0.085, y: 0.055, z: 0.175 } },
    ], leatherMat);
    ankle.add(foot);
    return { hip, knee, ankle };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---------------------------------------------------------------- robe skirt
  let skirt = null;
  if (o.robe) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const r = 0.168 + Math.pow(t, 2.2) * 0.26;
      pts.push(new THREE.Vector2(r, 0.10 - t * 0.88));
    }
    const skirtGeo = folds(new THREE.LatheGeometry(pts, 28), 0.05, 13);
    skirt = new THREE.Mesh(skirtGeo, clothMat);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    hips.add(skirt);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.014, 6, 34), goldMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -0.765;
    hips.add(hem);
  }

  // mantle over the shoulders
  if (o.robe) {
    const mantle = new THREE.Mesh(folds(new THREE.CylinderGeometry(0.175, 0.25, 0.30, 24, 3, true), 0.06, 11), clothDarkMat);
    mantle.position.y = 0.32;
    mantle.rotation.x = 0.02;
    mantle.castShadow = true;
    spine.add(mantle);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 20), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.47;
    spine.add(collar);
  }

  return {
    root, hips, spine, neck, head, hoodGroup, hair,
    armL, armR, legL, legR, skirt,
    materials: { skinMat, clothMat, clothDarkMat, leatherMat, goldMat, hairMat },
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

function lerp(a, b, t) { return a + (b - a) * t; }
