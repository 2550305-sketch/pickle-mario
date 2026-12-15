// The royal seat of Arden, at the head of the King's Road: a hall whose roof
// burned long ago but whose columns still stand, a throne on a dais, a gatehouse
// across the road below it, and the king who still holds that hall. Every part
// is procedural — the same stone, charred timber and threadbare banners that the
// rest of the valley is built from — and the whole thing is one group the
// prologue can open, light and shoot a camera through.
import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, noise2 } from './noise.js';
import { buildHumanoid } from './humanoid.js';
import { PLACES } from './roads.js';

export const PALACE = {
  x: PLACES.palace.x,          // 60
  z: PLACES.palace.z,          // 10
  gateZ: 30,                   // the gatehouse stands on the fork of the road
  throne: { x: PLACES.palace.x, z: PLACES.palace.z - 7 },
  yard: { x: PLACES.palace.x, z: PLACES.palace.z + 10 },
};

const STONE = 0x6b675e;
const STONE_DARK = 0x565349;
const CHAR = 0x1d1814;
const GOLD = 0xb9924c;
const CLOTH = 0x6d2b24;

function stoneMat(color = STONE, rough = 0.95, flat = true) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, flatShading: flat });
}

// weather a geometry in place: the edges eat in, the faces bow a little
function wear(geo, amp = 0.06, freq = 0.35) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = noise2(x * freq + 2.7, z * freq - 1.9) * amp + noise2(y * freq * 2.0, x * freq * 1.4) * amp * 0.6;
    p.setXYZ(i, x * (1 + n), y + n * 0.4, z * (1 + n));
  }
  geo.computeVertexNormals();
  return geo;
}

function flameTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 36, 2, 32, 36, 32);
  grd.addColorStop(0, 'rgba(255,255,238,1)');
  grd.addColorStop(0.32, 'rgba(255,198,104,0.95)');
  grd.addColorStop(0.66, 'rgba(255,96,24,0.5)');
  grd.addColorStop(1, 'rgba(120,18,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// a slow cloth: banner planes whose vertices breathe with the wind
function driftingBanner(w, h, color, phase = 0) {
  const geo = new THREE.PlaneGeometry(w, h, 6, 8);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  const base = geo.getAttribute('position').array.slice();
  // a torn hem: the bottom row loses its middle
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -h * 0.42) {
      const x = p.getX(i);
      if (Math.abs(x) < w * 0.16) p.setY(i, y + h * 0.22 * (1 - Math.abs(x) / (w * 0.16)));
    }
  }
  geo.computeVertexNormals();
  return {
    mesh,
    update(t) {
      const q = geo.getAttribute('position');
      for (let i = 0; i < q.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        const w2 = (x / w + 0.5);
        const k = (0.5 - y / h) * 0.9 + 0.1;
        q.setZ(i, Math.sin(t * 1.7 + phase + y * 1.6 + x * 2.2) * 0.16 * w2 * k);
      }
      q.needsUpdate = true;
    },
  };
}

// the king: older, gaunt, a crown hammered thin, seated on the throne
function makeKing() {
  const rig = buildHumanoid({
    cloth: 0x3b3348, clothDark: 0x241f2c, gold: GOLD, skin: 0xcaa585,
    hair: 0x8d8580, height: 1.74, hood: false, robe: true, cloak: false,
    leather: 0x3a2c22, steel: 0x8f949c, detail: 0.7,
  });
  // seated: hips over the cushion, thighs forward, shins down
  const s = rig.scale;
  rig.hips.position.y = 0.60 * s;
  rig.hips.rotation.y = 0.05;
  rig.spine.rotation.x = 0.10;
  rig.neck.rotation.x = 0.03;
  rig.head.rotation.x = -0.02;
  for (const [leg, spread] of [[rig.legL, -0.12], [rig.legR, 0.14]]) {
    leg.hip.rotation.x = -1.42;
    leg.hip.rotation.z = spread;
    leg.knee.rotation.x = 1.30;
    leg.ankle.rotation.x = 0.12;
  }
  rig.armL.shoulder.rotation.x = -0.72;
  rig.armL.shoulder.rotation.z = -0.16;
  rig.armL.elbow.rotation.x = -1.05;
  rig.armR.shoulder.rotation.x = -0.68;
  rig.armR.shoulder.rotation.z = 0.18;
  rig.armR.elbow.rotation.x = -1.02;
  rig.setEyeOpen(1);
  rig.hoodGroup.visible = false;

  // crown: a thin gold band with four worn points, and a dark gem
  const crown = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.38, metalness: 0.85 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.011, 6, 22), goldMat);
  band.rotation.x = Math.PI / 2;
  crown.add(band);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const pt = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.075, 4), goldMat);
    pt.position.set(Math.cos(a) * 0.094, 0.045, Math.sin(a) * 0.094);
    crown.add(pt);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.021, 0),
    new THREE.MeshStandardMaterial({ color: 0x5a0f12, emissive: 0x3a0508, emissiveIntensity: 0.9, roughness: 0.25 }));
  gem.position.set(0, 0.012, 0.108);
  crown.add(gem);
  crown.position.set(0, 0.128, 0.005);
  crown.rotation.x = -0.06;
  rig.head.add(crown);
  return { rig, crown };
}

function makeGuard(side) {
  const rig = buildHumanoid({
    cloth: 0x3f4450, clothDark: 0x272b34, gold: 0x9c8046, skin: 0xb99374,
    hair: 0x2f2823, height: 1.82, hood: true, robe: false, cloak: true,
    leather: 0x3c3026, steel: 0x9aa0a8, detail: 0.55, build: 1.08,
  });
  const spear = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.6, 7),
    new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 0.9 }));
  shaft.position.y = 1.3;
  shaft.castShadow = true;
  spear.add(shaft);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.32, 4),
    new THREE.MeshStandardMaterial({ color: 0xa8aeb6, roughness: 0.35, metalness: 0.6 }));
  blade.position.y = 2.72;
  spear.add(blade);
  spear.position.set(0.34 * side, 0, 0.05);
  spear.rotation.z = -0.06 * side;
  return { rig, spear };
}

export function createPalace(scene, field, tier = {}) {
  const group = new THREE.Group();
  group.name = 'palace';
  const ox = PALACE.x, oz = PALACE.z;
  const groundY = field.sample(ox, oz);
  // every part below is placed in local heights; the whole hall rides on the ground
  group.position.set(0, groundY, 0);
  scene.add(group);

  const yAt = (x, z) => field.sample(x, z) - groundY;
  const rng = mulberry32(4242);
  const mat = stoneMat(STONE);
  const matDark = stoneMat(STONE_DARK);
  const detail = Math.max(0.35, tier.charDetail || 0.75);
  const flames = [];
  const lights = [];
  const banners = [];

  const add = (mesh, x, y, z, ry = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // ---------------------------------------------------------------- platform
  // three worn steps up from the yard, then the floor of the hall
  // the hall stands almost on the ground: a low stone plinth only, so the walker
  // comes in on the same level the terrain has (the dais carries the height)
  const floorY = yAt(ox, oz) + 0.14;
  const plinth = new THREE.Mesh(wear(new THREE.BoxGeometry(36, 0.28, 26), 0.012, 0.22), mat);
  add(plinth, ox, floorY - 0.14, oz + 1);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.10, 20), matDark);
  add(floor, ox, floorY + 0.02, oz + 1);

  // a worn runner from the gate to the dais: the hall needs a line to read
  const runner = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 17),
    new THREE.MeshStandardMaterial({ color: 0x4a1c1a, roughness: 0.98 }));
  add(runner, ox, floorY + 0.27, oz + 2.6);
  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 17),
      new THREE.MeshStandardMaterial({ color: 0x8a6a38, roughness: 0.7, metalness: 0.35 }));
    add(trim, ox + side * 1.72, floorY + 0.28, oz + 2.6);
  }
  // stone benches down the sides of the hall
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 2.2), matDark);
      add(bench, ox + side * 8.6, floorY + 0.25, oz - 2 + i * 4.4);
    }
  }

  // ---------------------------------------------------------------- columns
  // ten columns down the two sides; two of them have lost their crowns
  const broken = new Set([1, 6]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = ox + side * 13.2;
      const z = oz - 7 + i * 4;
      const gy = yAt(x, z);
      const h = broken.has(side < 0 ? i : i + 5) ? 3.4 + i * 0.3 : 8.2;
      const col = new THREE.Mesh(wear(new THREE.CylinderGeometry(0.62, 0.72, h, 10, 3), 0.03, 0.5), mat);
      add(col, x, gy + h / 2, z);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.36, 1.7), matDark);
      add(cap, x, gy + h + 0.1, z);
      if (h > 5) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.34, 1.8), matDark);
        add(base, x, gy + 0.17, z);
      } else {
        // the fallen drum of the column lies beside it
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.62, 1.6, 9),
          mat);
        drum.rotation.z = Math.PI / 2;
        drum.rotation.y = 0.5;
        add(drum, x + side * 1.4, gy + 0.55, z + 0.6);
      }
    }
  }

  // ---------------------------------------------------------------- walls
  // side walls: waist-high, teeth broken out of the top
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = oz - 8.4 + i * 4.2;
      const x = ox + side * 15.4;
      const gy = yAt(x, z);
      const h = 2.2 + (i % 3) * 0.75 + (i === 2 ? -1.1 : 0);
      const wall = new THREE.Mesh(wear(new THREE.BoxGeometry(0.9, Math.max(0.8, h), 4.6), 0.05, 0.6), mat);
      add(wall, x, gy + Math.max(0.8, h) / 2, z);
    }
  }
  // the back wall with three tall window slits and a broken crown
  {
    const z = oz - 12.6;
    const segs = [
      { x: ox - 12.5, w: 5.5 },
      { x: ox - 5.6, w: 3.4 },
      { x: ox + 5.6, w: 3.4 },
      { x: ox + 12.5, w: 5.5 },
    ];
    for (const s of segs) {
      const gy = yAt(s.x, z);
      const h = 9.4 + (rng() - 0.5) * 1.2;
      const wall = new THREE.Mesh(wear(new THREE.BoxGeometry(s.w, h, 1.1), 0.025, 0.4), mat);
      add(wall, s.x, gy + h / 2, z);
      // buttress ribs
      for (const bx of [-s.w * 0.36, s.w * 0.36]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.5, h * 0.9, 1.4), matDark);
        add(rib, s.x + bx, gy + h * 0.45, z + 0.1);
      }
    }
    // arch rings over the two slits
    for (const s of [segs[1], segs[2]]) {
      const gy = yAt(s.x, z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.34, 6, 16, Math.PI), matDark);
      ring.position.set(s.x, gy + 7.1, z + 0.15);
      group.add(ring);
      const arch = new THREE.Mesh(wear(new THREE.CylinderGeometry(1.5, 1.5, 1.5, 14, 1, true, 0, Math.PI), 0.02, 0.5), mat);
      arch.rotation.set(Math.PI / 2, 0, 0);
      arch.position.set(s.x, gy + 7.1, z);
      arch.scale.set(1, 1, 1.2);
      group.add(arch);
    }
  }

  // ---------------------------------------------------------------- dais + throne
  const throneZ = oz - 7;
  const ty = yAt(ox, throneZ);
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(9 - i * 1.1, 0.3, 5 - i * 0.9), matDark);
    add(st, ox, ty + 0.15 + i * 0.3, throneZ + 1.2 - i * 0.45);
  }
  const daisY = ty + 0.9;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.34, 1.6), mat);
  add(seat, ox, daisY + 1.02, throneZ);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 0.3), matDark);
  back.rotation.x = -0.10;
  add(back, ox, daisY + 2.2, throneZ - 0.72);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.6, 1.5), mat);
    add(arm, ox + side * 0.95, daisY + 1.34, throneZ);
    const finial = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), matDark);
    add(finial, ox + side * 0.95, daisY + 1.72, throneZ + 0.66);
  }
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x5d1f1c, roughness: 0.95 }));
  add(cushion, ox, daisY + 1.28, throneZ + 0.02);
  // a thin gold crest on the throne's back
  const crest = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 5, 18),
    new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.4, metalness: 0.8 }));
  crest.position.set(ox, daisY + 2.7, throneZ - 0.55);
  group.add(crest);

  // ---------------------------------------------------------------- the king
  const king = makeKing();
  king.rig.root.position.set(ox, daisY + 1.2, throneZ + 0.02);
  king.rig.root.rotation.y = 0;      // he faces south, down the hall
  group.add(king.rig.root);
  const kingAnchor = new THREE.Vector3(ox, groundY + daisY + 2.6, throneZ);

  // ---------------------------------------------------------------- guards
  const guards = [];
  for (const side of [-1, 1]) {
    const g = makeGuard(side);
    const x = ox + side * 2.9, z = throneZ + 2.6;
    g.rig.root.position.set(x, yAt(x, z) + 0.8, z);
    g.rig.root.rotation.y = Math.PI * 0.02;
    g.rig.root.add(g.spear);
    group.add(g.rig.root);
    guards.push(g);
  }

  // ---------------------------------------------------------------- fire
  const flameTex = flameTexture();
  const brazier = (x, z, h = 1.1) => {
    const gy = yAt(x, z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: 0x2c231c, roughness: 0.8, metalness: 0.35 }));
    add(bowl, x, gy + h, z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, h, 7), matDark);
    add(stem, x, gy + h / 2, z);
    const sprites = [];
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.scale.setScalar(0.9 - i * 0.18);
      sp.position.set(x, gy + h + 0.34 + i * 0.05, z);
      group.add(sp);
      sprites.push(sp);
    }
    flames.push({ sprites, x, y: gy + h + 0.3, z, phase: rng() * 6.28 });
    return { x, y: gy + h, z };
  };
  const braziers = [
    brazier(ox - 7.4, oz + 7.2, 1.25),
    brazier(ox + 7.4, oz + 7.2, 1.25),
    brazier(ox - 7.4, oz - 4.2, 1.25),
    brazier(ox + 7.4, oz - 4.2, 1.25),
  ];
  // two real lights only: one warm bowl of light in the hall, one at the gate
  const hallLight = new THREE.PointLight(0xff8a3a, 0, 26, 2);
  hallLight.position.set(ox, groundY + floorY + 3.2, oz + 1);
  scene.add(hallLight);
  lights.push(hallLight);

  // ---------------------------------------------------------------- banners
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = ox + side * 11.4, z = oz - 3 + i * 7;
      const gy = yAt(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 7.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x3c2c1f, roughness: 0.9 }));
      add(pole, x, gy + 3.8, z);
      const b = driftingBanner(1.5, 3.4, CLOTH, i + (side > 0 ? 1.4 : 0));
      b.mesh.position.set(x + side * 0.78, gy + 5.4, z);
      b.mesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(b.mesh);
      banners.push(b);
    }
  }

  // ---------------------------------------------------------------- charred roof
  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 13 + rng() * 4),
      new THREE.MeshStandardMaterial({ color: CHAR, roughness: 0.98 }));
    beam.position.set(ox - 9 + i * 3.6, floorY + 8.6 + rng() * 0.7, oz + 1);
    beam.rotation.set(0.10 * (rng() - 0.5), (rng() - 0.5) * 0.2, 0.16 * (rng() - 0.5));
    beam.castShadow = true;
    group.add(beam);
  }

  // ---------------------------------------------------------------- gatehouse
  const gz = PALACE.gateZ;
  const gate = new THREE.Group();
  group.add(gate);
  const gateY = yAt(ox, gz);
  const towers = [];
  for (const side of [-1, 1]) {
    const x = ox + side * 7.2;
    const tw = new THREE.Mesh(wear(new THREE.BoxGeometry(4.2, 11, 4.6), 0.03, 0.35), mat);
    tw.position.set(x, gateY + 5.5, gz);
    tw.castShadow = true; tw.receiveShadow = true;
    gate.add(tw);
    // crenellations
    for (let i = 0; i < 3; i++) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 4.6), matDark);
      merlon.position.set(x - 1.25 + i * 1.25, gateY + 11.4, gz);
      merlon.castShadow = true;
      gate.add(merlon);
    }
    towers.push({ x, z: gz, top: gateY + 11.9 });
    // a torch bracket on the tower face
    const torch = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    torch.scale.setScalar(0.9);
    torch.position.set(x - side * 2.2, gateY + 4.6, gz + 2.4);
    gate.add(torch);
    flames.push({ sprites: [torch], x: x - side * 2.2, y: gateY + 4.6, z: gz + 2.4, phase: rng() * 6 });
  }
  // the lintel across the road
  const lintel = new THREE.Mesh(wear(new THREE.BoxGeometry(15.2, 1.5, 2.4), 0.02, 0.4), mat);
  lintel.position.set(ox, gateY + 7.9, gz);
  lintel.castShadow = true;
  gate.add(lintel);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.55, 6, 20, Math.PI), matDark);
  arch.position.set(ox, gateY + 7.2, gz + 1.05);
  gate.add(arch);
  // the portcullis: seven iron bars that lift when the hall opens
  const port = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.55, metalness: 0.55 });
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.6, 6), iron);
    bar.position.set(ox - 4.8 + i * 1.6, 3.3, gz + 0.2);
    port.add(bar);
  }
  for (let i = 0; i < 4; i++) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.12, 0.12), iron);
    cross.position.set(ox, 1.1 + i * 1.7, gz + 0.2);
    port.add(cross);
  }
  port.position.y = gateY;
  gate.add(port);
  const gateLight = new THREE.PointLight(0xff8a3a, 0, 22, 2);
  gateLight.position.set(ox, groundY + gateY + 3.4, gz + 1.5);
  scene.add(gateLight);
  lights.push(gateLight);

  // stone jangseung at the roadside: the village guardians of the gate
  const jang = [];
  for (const side of [-1, 1]) {
    const x = ox + side * 5.4, z = gz + 4.4;
    const gy = yAt(x, z);
    const post = new THREE.Mesh(wear(new THREE.CylinderGeometry(0.34, 0.42, 2.9, 9, 3), 0.05, 0.7), matDark);
    post.position.set(x, gy + 1.45, z);
    post.castShadow = true;
    group.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), mat);
    cap.scale.set(1, 0.72, 1);
    cap.position.set(x, gy + 3.02, z);
    cap.castShadow = true;
    group.add(cap);
    // the carved face: two eyes, a nose, a wide grin
    const carve = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 1 });
    for (const ex of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), carve);
      eye.position.set(x + ex, gy + 2.28, z + 0.33);
      group.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.12), carve);
    nose.position.set(x, gy + 2.10, z + 0.36);
    group.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.1), carve);
    mouth.position.set(x, gy + 1.92, z + 0.37);
    group.add(mouth);
    jang.push({ x, z });
  }

  // ---------------------------------------------------------------- state
  let openT = 0, opening = false, gateOpen = false;
  const tmp = new THREE.Vector3();

  return {
    group, king: king.rig, kingAnchor, guards, braziers, jang,
    gate: { x: ox, z: gz, y: groundY + gateY, towers },
    throne: { x: ox, z: throneZ, y: groundY + daisY },
    floorY: groundY + floorY,
    openGate() {
      if (gateOpen || opening) return;
      opening = true;
    },
    get gateOpen() { return gateOpen; },
    resetGate() {
      gateOpen = false; opening = false; openT = 0;
      port.position.y = gateY;
    },
    // where the king's face is, for a camera that wants to look at him
    kingLook(out = new THREE.Vector3()) {
      return out.set(kingAnchor.x, kingAnchor.y, kingAnchor.z);
    },
    update(dt, opts = {}) {
      const t = opts.time || 0;
      // fire
      for (const f of flames) {
        for (let i = 0; i < f.sprites.length; i++) {
          const sp = f.sprites[i];
          const k = 0.86 + Math.sin(t * (7.1 + i * 2.3) + f.phase) * 0.16 + Math.sin(t * 3.2 + f.phase + i) * 0.10;
          sp.scale.setScalar((0.86 - i * 0.16) * k * (opts.fireScale || 1));
          sp.position.y = f.y + 0.1 + 0.07 * Math.sin(t * 5.1 + f.phase + i);
        }
      }
      const flick = 0.8 + Math.sin(t * 8.4) * 0.12 + Math.sin(t * 2.7) * 0.09;
      hallLight.intensity = 13 * flick * (opts.lightScale ?? 1);
      gateLight.intensity = 9 * flick * (opts.lightScale ?? 1);
      for (const b of banners) b.update(t);
      // the king breathes, and his head turns a hair toward the mage
      king.rig.spine.rotation.x = 0.10 + Math.sin(t * 0.9) * 0.012;
      king.rig.head.rotation.y = Math.sin(t * 0.23) * 0.09;
      if (opts.lookAt) {
        tmp.copy(opts.lookAt);
        const want = Math.atan2(tmp.x - kingAnchor.x, tmp.z - kingAnchor.z);
        let d = want - king.rig.root.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        king.rig.root.rotation.y += d * Math.min(1, dt * 1.6);
      }
      // the portcullis
      if (opening) {
        openT = Math.min(1, openT + dt / 1.8);
        port.position.y = gateY + openT * 6.4;
        if (openT >= 1) { opening = false; gateOpen = true; }
      }
    },
  };
}
