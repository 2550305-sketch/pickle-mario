// Landmarks of the valley: their places on the map and the props that stand there.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { mulberry32, noise2 } from './noise.js';
import { TOWNS, SOTDAE, SERVICES } from './towns-data.js';
import { ESTATE } from './buildings.js';
import { applyPbr, pbr } from './pbrtex.js';
import { PROLOGUE_PAGE } from './mode.js';

// `key` selects the three-language name and one line in the dictionary
// (landmark.<key>.name / .sub). Names stay here only as a readable fallback.
// `r` is how close the mage must come for the first-arrival cutscene.
const ALL_LANDMARKS = [
  { id: 'camp', key: 'camp', name: '잿불의 야영지', sub: '아셀의 불', x: 26, z: 66, r: 24, icon: 'camp' },
  { id: 'lake', key: 'lake', name: '거울호수', sub: '물 밑의 종탑', x: -160, z: 78, r: 95, icon: 'lake' },
  { id: 'tower', key: 'tower', name: '무너진 탑', sub: '검은이끼 숲', x: -235, z: -150, r: 38, icon: 'tower' },
  { id: 'arch', key: 'arch', name: '재의 아치', sub: '모래벌의 관문', x: 320, z: 30, r: 46, icon: 'arch' },
  // id stays 'cave' so maps saved before the rename keep the place discovered
  { id: 'cave', key: 'frostcave', name: '서리 동굴', sub: '산기슭의 입', x: -318, z: -296, r: 34, icon: 'cave' },
  { id: 'glade', key: 'glade', name: '이끼 숲터', sub: '빛이 드는 곳', x: -160, z: -60, r: 40, icon: 'glade', major: false },
  // the first story site: fenced in by the WindAltar prop (windaltar.js)
  { id: 'altar', key: 'altar', name: '바람의 제단', sub: '에테르의 시련', x: 120, z: -8, r: 30, icon: 'altar' },
  // the ruined royal seat and the two kept landmarks on the lake's south shore
  { id: 'palace', key: 'palace', name: '왕궁 터', sub: '불에 앉은 왕좌', x: 60, z: 10, r: 24, icon: 'palace' },
  { id: 'mill', key: 'mill', name: '물레방아', sub: '마르지 않은 물길', x: -160, z: 210, r: 22, icon: 'mill', major: false },
  { id: 'pavilion', key: 'pavilion', name: '고목 정자', sub: '종이 걸려 있던 누각', x: -215, z: 185, r: 20, icon: 'pavilion', major: false },
  // the heart of the blackmoss wood: old trunks leaning into a ring, their
  // crowns closing overhead into a hall of leaves
  { id: 'canopy', key: 'canopy', name: '수관 회랑', sub: '나뭇잎 사이로 빛이 내려온다', x: -222, z: -186, r: 26, icon: 'canopy', major: false },
  // the giant glowcap stand on the north-west shoulder: the caps light it, the air
  // under them lifts the mage, and the spore pool lies at its heart
  { id: 'glowgrove', key: 'glowgrove', name: '발광 버섯 숲', sub: '포자 빛이 떠도는 고지', x: -522, z: -520, r: 54, icon: 'mushroom', major: false },
  // the World Tree itself, on the summit past the grove: a tree the sky leans on.
  // The discovery shot is its own: far and low, looking up the whole trunk.
  {
    id: 'worldtree', key: 'worldtree', name: '세계수', sub: '하늘을 받치던 거대 고목',
    x: -630, z: -600, r: 74, icon: 'worldtree',
    shot: { dir: -0.60, orbit: 0.08, dist: 196, height: 50, lookY: 102, sweep: 0.18, drift: 0.12 },
  },
  // the stone shrine on the frost ridge, at the top of the switchback trail
  // above the north pass: a snow-capped stone hall with three small candles
  {
    id: 'sansindang', key: 'sansindang', name: '산신당', sub: '서리 능선의 돌당',
    x: 112, z: -664, r: 24, icon: 'shrine',
    shot: { orbit: 0.72, dist: 40, height: 10, lookY: 4.6, sweep: 0.22, drift: 0.12 },
  },
  // the oasis of the Ash Dunes: a spring pool under palms, a Korean pavilion
  // (정자) and a pair of jangseung guarding the sand trail that loops past it
  {
    id: 'oasis', key: 'oasis', name: '모래벌 오아시스', sub: '모래 사이의 정자와 샘',
    x: 690, z: 150, r: 30, icon: 'oasis',
    shot: { dir: 2.35, orbit: 0.22, dist: 44, height: 13, lookY: 2.8, sweep: 0.20, drift: 0.12 },
  },
  // the depth under the frost cave's throat. Only reached on foot from inside,
  // so it never fires from the surface: r 0 and no straight-line discovery.
  {
    id: 'crystalcave', key: 'crystalcave', name: '수정 동굴', sub: '잿불이 가장 오래 잠들어 있던 깊이',
    x: -312, z: -372, r: 0, icon: 'crystal', hidden: true, major: false,
  },
  // ---- the towns: 버들개 on the lake road, 숯골 in the blackmoss wood. Their
  // houses and keepers are built by towns.js; the landmark entry is what the map
  // and the first-arrival shot read.
  {
    id: 'willow', key: 'willow', name: '버들개', sub: '호숫가의 시장 마을',
    x: TOWNS[0].x, z: TOWNS[0].z, r: TOWNS[0].r, icon: 'village', clear: 47,
    shot: { dir: -2.05, orbit: 0.30, dist: 66, height: 23, lookY: 2.6, sweep: 0.20, drift: 0.11 },
  },
  {
    id: 'charcoal', key: 'charcoal', name: '숯골', sub: '검은이끼 숲의 숯쟁이 마을',
    x: TOWNS[1].x, z: TOWNS[1].z, r: TOWNS[1].r, icon: 'village', clear: 35,
    shot: { dir: 1.15, orbit: 0.34, dist: 48, height: 17, lookY: 2.2, sweep: 0.20, drift: 0.11 },
  },
  // the ridge of tall bird poles above the village: the wind's own shrine
  {
    id: 'sotdae', key: 'sotdae', name: '솟대 고개', sub: '바람이 새를 세워 둔 언덕',
    x: SOTDAE.x, z: SOTDAE.z, r: SOTDAE.r, icon: 'sotdae', clear: 23, major: false,
    shot: { dir: 2.6, orbit: 0.42, dist: 42, height: 9, lookY: 8.2, sweep: 0.26, drift: 0.13 },
  },
  // the keeper's own homestead on the Arden plain: its place on the map, its
  // name in the first-arrival shot and its ink mark come from here; the ground
  // and the five buildings raised on it belong to buildings.js. It is unscattered
  // (scatter.js skips it) so the trees around the plot are left as they were.
  {
    id: 'estate', key: 'estate', name: '영지', sub: '아르덴 들판에 세운 우리의 불',
    x: ESTATE.x, z: ESTATE.z, r: 30, icon: 'estate', major: false, labelDy: 22,
    shot: { orbit: 0.36, dist: 76, height: 26, lookY: 4.2, sweep: 0.22, drift: 0.12 },
  },
];

// The royal seat exists only on the prologue's own page. In the open world the
// map carries no palace mark at all; on the prologue page the palace is a
// standing palace, not a ruin, so its name says so.
export const LANDMARKS = PROLOGUE_PAGE
  ? ALL_LANDMARKS.map((l) => (l.id === 'palace'
    ? { ...l, key: 'palaceRoyal', name: '아르덴 왕궁', sub: '잿불의 밤, 마지막 왕좌' }
    : l))
  : ALL_LANDMARKS.filter((l) => l.id !== 'palace');

// the shop and inn doors inside the towns: smaller marks on the sheet, drawn
// once the town itself has been found. Their names and one-liners come from
// marker.<key>.name / .sub.
export const PLACE_MARKERS = SERVICES.filter((s) => ['shop', 'inn', 'craft', 'bless'].includes(s.role))
  .map((s) => ({ id: s.id, town: s.town, role: s.role, key: s.key, x: s.x, z: s.z }));

function stoneMat(color = 0x6d6a63) {
  // M7: cut stone carries the shared rock PBR set — cracks, pits and lichen
  // come from the normal and roughness maps instead of a flat grey facet
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.02 }), 'stone', { normal: 1.15 });
}
function mossMat(color = 0x3c5a32) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 1 }), 'moss');
}
function barkMat(color = 0x54412f) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0 }), 'bark', { ry: 2 });
}
function leafMat(color = 0x33502a, opts = {}) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...opts }), 'leaf', { normal: 1.1 });
}
function woodMat(color = 0x4b3a29, opts = {}) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0, ...opts }), 'wood');
}

function weathered(geo, amp = 0.35, freq = 0.5) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * freq + 3.1, z * freq - 2.2) * amp + noise2(y * freq * 1.7, x * freq * 1.3) * amp * 0.5;
    p.setXYZ(i, x * n, y + noise2(x * 0.4, z * 0.4) * amp * 0.6, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function ruinedTower(field) {
  const g = new THREE.Group();
  const mat = stoneMat(0x63625c);
  const R = 3.6, H = 19;
  const body = new THREE.CylinderGeometry(R * 0.82, R, H, 20, 6, true);
  weathered(body, 0.06, 0.35);
  // bite a broken top out of the rim
  const p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = (y + H / 2) / H;
    if (t > 0.55) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const bite = Math.max(0, Math.sin(a * 2.3 + 1.2)) * (t - 0.55) * 26;
      p.setY(i, y - bite);
    }
  }
  body.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(body, mat);
  bodyMesh.position.y = H / 2;
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  // floor slab and fallen blocks
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.6, R + 2.0, 1.2, 20), stoneMat(0x5c5b55));
  slab.position.y = 0.3;
  slab.receiveShadow = true;
  g.add(slab);
  const rng = mulberry32(77);
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, r = R + 1.2 + rng() * 5;
    const s = 0.4 + rng() * 1.1;
    const b = new THREE.Mesh(weathered(new THREE.BoxGeometry(s, s * 0.6, s * 0.9), 0.2), mat);
    b.position.set(Math.cos(a) * r, 0.2 + s * 0.2, Math.sin(a) * r);
    b.rotation.set(rng(), rng() * 3, rng());
    b.castShadow = true; b.receiveShadow = true;
    g.add(b);
  }
  // window slits glow faintly
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x211a12, emissive: 0xff7a28, emissiveIntensity: 0.35, roughness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const a = i * 2.1;
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.4), glowMat);
    w.position.set(Math.cos(a) * R * 0.95, 7 + i * 2.6, Math.sin(a) * R * 0.95);
    w.rotation.y = -a;
    g.add(w);
  }
  return g;
}

function desertArch(field) {
  const g = new THREE.Group();
  const mat = stoneMat(0x9a8465);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(weathered(new THREE.CylinderGeometry(2.0, 3.4, 17, 8, 4), 0.12, 0.3), mat);
    leg.position.set(s * 6.4, 8.0, 0);
    leg.rotation.z = s * 0.16;
    leg.castShadow = true; leg.receiveShadow = true;
    g.add(leg);
    legs.push(leg);
  }
  const top = new THREE.Mesh(weathered(new THREE.TorusGeometry(6.4, 1.9, 8, 16, Math.PI), 0.1, 0.22), mat);
  top.position.y = 16.2;
  top.rotation.z = 0;
  top.castShadow = true;
  g.add(top);
  const rng = mulberry32(31);
  for (let i = 0; i < 12; i++) {
    const s = 0.5 + rng() * 1.4;
    const b = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 1), 0.3, 0.7), mat);
    b.position.set((rng() - 0.5) * 22, s * 0.4, (rng() - 0.5) * 12);
    b.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    b.scale.y = 0.55;
    b.castShadow = true; b.receiveShadow = true;
    g.add(b);
  }
  return g;
}

function caveMouth(field) {
  const g = new THREE.Group();
  const rockMat = stoneMat(0x5b5b57);
  // a horseshoe of boulders around a black throat
  const rng = mulberry32(53);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 1.25 + Math.PI * 0.9;
    const s = 3.0 + rng() * 2.2;
    const b = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 1), 0.24, 0.35), rockMat);
    b.position.set(Math.cos(a) * 8.2, s * 0.55, Math.sin(a) * 8.2);
    b.scale.y = 1.25;
    b.rotation.set(rng(), rng() * 6, rng());
    b.castShadow = true; b.receiveShadow = true;
    g.add(b);
  }
  // the dark throat: a black disc pushed into the rock
  const throat = new THREE.Mesh(new THREE.CircleGeometry(5.6, 24), new THREE.MeshBasicMaterial({ color: 0x05050a }));
  throat.position.set(0, 4.2, -0.6);
  g.add(throat);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 1, side: THREE.BackSide }));
  inner.position.set(0, 3.2, -3.2);
  g.add(inner);
  const ice = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0),
    applyPbr(new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x3a86c8, emissiveIntensity: 1.1, roughness: 0.3 }), 'crystal', { normal: 1.3 }));
  ice.position.set(2.6, 1.2, 4.2);
  g.add(ice);
  return g;
}

function overgrownShrine(field) {
  const g = new THREE.Group();
  const mat = stoneMat(0x6a6d63);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.42, 0.5, 4.4, 8, 3), 0.08, 0.4), mat);
    col.position.set(Math.cos(a) * 4.2, 2.2, Math.sin(a) * 4.2);
    col.rotation.z = (Math.random() - 0.5) * 0.08;
    col.castShadow = true; col.receiveShadow = true;
    g.add(col);
  }
  const ring = new THREE.Mesh(weathered(new THREE.TorusGeometry(4.2, 0.55, 6, 20), 0.06, 0.3), mat);
  ring.position.y = 4.5;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const moss = new THREE.Mesh(new THREE.CircleGeometry(4.0, 24), mossMat(0x3c5a32));
  moss.rotation.x = -Math.PI / 2;
  moss.position.y = 0.06;
  moss.receiveShadow = true;
  g.add(moss);
  return g;
}

function canopyCloister(field) {
  const g = new THREE.Group();
  const rng = mulberry32(611);
  const bark = barkMat(0x54412f);
  const leaf = leafMat(0x33502a);
  const moss = mossMat(0x4a6634);
  const stone = stoneMat(0x6d6f63);
  // the trunks lean in until their crowns meet over the middle
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.25;
    const d = 7.4 + rng() * 1.6;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const H = 16 + rng() * 5;
    const trunk = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.34, 1.05, H, 9, 5, true), 0.07, 0.5), bark);
    trunk.position.set(x, H * 0.5 - 0.4, z);
    // lean the stem toward the ring's centre
    trunk.rotation.x = Math.sin(a) * 0.20;
    trunk.rotation.z = -Math.cos(a) * 0.20;
    trunk.castShadow = true; trunk.receiveShadow = true;
    g.add(trunk);
    // a crown that reaches across the middle
    for (let k = 0; k < 3; k++) {
      const ca = a + (rng() - 0.5) * 1.4;
      const rr = (0.4 + rng() * 1.9);
      const cr = 2.1 + rng() * 1.6;
      const blobGeo = weathered(new THREE.IcosahedronGeometry(cr, 1), 0.16, 1.5);
      const crown = new THREE.Mesh(blobGeo, leaf);
      crown.position.set(Math.cos(a) * d * 0.45 + Math.cos(ca) * rr, H * (0.82 + k * 0.07), Math.sin(a) * d * 0.45 + Math.sin(ca) * rr);
      crown.scale.y = 0.6;
      crown.castShadow = true; crown.receiveShadow = true;
      g.add(crown);
    }
    // moss hanging off the leaning trunk
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.20, 1.2 + rng() * 2.4, 5, 1, true), moss);
    beard.rotation.x = Math.PI;
    beard.position.set(x * 0.72, H * 0.55, z * 0.72);
    g.add(beard);
  }
  // the floor: a mossy ring worn into the soil
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6.4, 32), moss);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.08;
  floor.receiveShadow = true;
  g.add(floor);
  // two standing stones with a rune cut, marking the way in
  for (const s of [-1, 1]) {
    const st = new THREE.Mesh(weathered(new THREE.BoxGeometry(0.9, 3.4, 0.45), 0.05, 0.8), stone);
    st.position.set(s * 3.4, 1.6, 5.6);
    st.rotation.y = s * 0.16;
    st.rotation.z = s * 0.05;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1c2a16, emissive: 0x8fbf5a, emissiveIntensity: 0.5, roughness: 0.8 }));
    rune.position.set(s * 3.4, 1.8, 5.38);
    rune.rotation.y = s * 0.16;
    g.add(rune);
  }
  // roots breaking the moss where the oldest trunk stands
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const r = 2.2 + rng() * 3.6;
    const root = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.10, 0.26, 2.2, 6, 1, true), 0.1, 1.2), bark);
    root.position.set(Math.cos(a) * r, 0.18, Math.sin(a) * r);
    root.rotation.z = Math.PI / 2;
    root.rotation.y = a + rng() * 0.6;
    root.castShadow = true;
    g.add(root);
  }
  return g;
}

// the way in: two crooked waystones with a glowcap growing out of each crown,
// standing on the southern approach where the wood gives way to the grove
function glowGroveStones(field) {
  const g = new THREE.Group();
  const stone = stoneMat(0x6b6c64);
  const rng = mulberry32(4821);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xc9ffef, emissive: 0x5affc8, emissiveIntensity: 1.15, roughness: 0.45,
  });
  for (const s of [-1, 1]) {
    const h = 3.0 + rng() * 0.9;
    const st = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.32, 0.62, h, 7, 3, true), 0.10, 0.9), stone);
    st.position.set(s * 2.7, h * 0.5 - 0.2, 5.4);
    st.rotation.z = -s * 0.09;
    st.rotation.y = s * 0.4;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
    // the cap that grows on the stone: a little dome of light
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55), lampMat
    );
    cap.position.set(s * 2.7 - s * 0.10, h - 0.2, 5.4);
    cap.scale.set(1, 0.62, 1);
    cap.castShadow = false;
    g.add(cap);
    // a cut rune band on the stone, the way the old places are marked
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1d2a26, emissive: 0x4fffc0, emissiveIntensity: 0.7, roughness: 0.8 }));
    rune.position.set(s * 2.7, h * 0.55, 5.4 - 0.55);
    rune.rotation.y = s * 0.4;
    g.add(rune);
  }
  // a low plinth between them, worn hollow by feet that came this far
  const plinth = new THREE.Mesh(weathered(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 12), 0.08, 0.7), stone);
  plinth.position.set(0, 0.12, 4.0);
  plinth.receiveShadow = true;
  g.add(plinth);
  // small caps at their feet, as if the grove were leaking out through the stones
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2, r = 1.6 + rng() * 3.4;
    const c = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 + rng() * 0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      lampMat
    );
    c.position.set(Math.cos(a) * r, 0.34, 4.0 + Math.sin(a) * r);
    c.scale.y = 0.7;
    g.add(c);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.28, 6), stone);
    stem.position.set(c.position.x, 0.16, c.position.z);
    g.add(stem);
  }
  return g;
}

// the stone shrine of the mountain spirit (산신당): a squat stone hall on a worn
// plinth, its slab roof capped with snow, three candle flames inside and a
// prayer pole (솟대) with a carved bird beside the step
function stoneShrine(field) {
  const g = new THREE.Group();
  const stone = stoneMat(0x6c7074);
  const dark = stoneMat(0x54585c);
  const snow = applyPbr(new THREE.MeshStandardMaterial({ color: 0xe3ecf7, roughness: 0.88, metalness: 0.0, emissive: 0x1a2636, emissiveIntensity: 0.2 }), 'snow', { normal: 0.7 });
  const wood = woodMat(0x4b3a29);
  const rng = mulberry32(7741);

  // the plinth and two worn steps up to the hall
  const plinth = new THREE.Mesh(weathered(new THREE.CylinderGeometry(6.2, 6.8, 0.7, 14), 0.06, 0.6), dark);
  plinth.position.y = 0.35; plinth.receiveShadow = true; g.add(plinth);
  for (let i = 0; i < 2; i++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(3.4 - i * 0.5, 0.25, 0.9), stone);
    st.position.set(0.2, 0.12, 4.6 + i * 0.8);
    st.receiveShadow = true; st.castShadow = true;
    g.add(st);
  }
  // floor slab
  const floor = new THREE.Mesh(weathered(new THREE.BoxGeometry(8.2, 0.4, 6.6), 0.04, 0.5), stone);
  floor.position.y = 0.86; floor.receiveShadow = true; g.add(floor);

  // four pillars and the lintel beams
  const px = 3.1, pz = 2.4, ph = 3.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const col = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.36, 0.46, ph, 8, 3, true), 0.08, 0.8), stone);
    col.position.set(sx * px, 1.06 + ph / 2, sz * pz);
    col.castShadow = true; col.receiveShadow = true;
    g.add(col);
    // a carved capital block
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 1.15), dark);
    cap.position.set(sx * px, 1.06 + ph + 0.12, sz * pz);
    cap.castShadow = true; g.add(cap);
  }
  for (const sz of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.5, 0.62), dark);
    beam.position.set(0, 1.06 + ph + 0.52, sz * pz);
    beam.castShadow = true; beam.receiveShadow = true; g.add(beam);
  }

  // the roof: two heavy slabs pitched from a ridge, snow on the crown
  for (const s of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.42, 3.4), dark);
    slab.position.set(0, 1.06 + ph + 1.35, s * 1.72);
    slab.rotation.x = s * 0.36;
    slab.castShadow = true; slab.receiveShadow = true;
    g.add(slab);
    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 2.9), snow);
    snowSlab.position.set(0, 1.06 + ph + 1.60, s * 1.66);
    snowSlab.rotation.x = s * 0.36;
    snowSlab.receiveShadow = true; g.add(snowSlab);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.55, 0.7), dark);
  ridge.position.set(0, 1.06 + ph + 2.02, 0);
  ridge.castShadow = true; g.add(ridge);
  const ridgeSnow = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 0.62), snow);
  ridgeSnow.position.set(0, 1.06 + ph + 2.35, 0);
  g.add(ridgeSnow);
  // upturned eave ends, the old Korean roofline
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.34, 0.7), dark);
    tip.position.set(sx * 4.9, 1.06 + ph + 1.88, sz * 3.25);
    tip.rotation.z = sx * 0.52;
    g.add(tip);
  }

  // the altar inside, with three candles and a bronze offering bowl
  const altar = new THREE.Mesh(weathered(new THREE.BoxGeometry(2.6, 1.1, 1.3), 0.05, 0.7), dark);
  altar.position.set(0, 1.85, -1.5);
  altar.castShadow = true; altar.receiveShadow = true; g.add(altar);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff3cf, toneMapped: false });
  for (let i = 0; i < 3; i++) {
    const cx = (i - 1) * 0.78;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.52, 7), new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.8 }));
    candle.position.set(cx, 2.66, -1.4);
    g.add(candle);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.30, 6), flameMat);
    flame.position.set(cx, 3.05, -1.4);
    g.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 6), coreMat);
    core.position.set(cx, 3.0, -1.4);
    g.add(core);
  }
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 0.26, 12), applyPbr(new THREE.MeshStandardMaterial({ color: 0x8a6b3c, roughness: 0.45, metalness: 0.6 }), 'metal', { normal: 0.7 }));
  bowl.position.set(0, 2.53, -0.7);
  bowl.castShadow = true; g.add(bowl);

  // a pine bough hung along the front beam, and paper streamers beneath it
  const pine = leafMat(0x2f4a30);
  for (let i = 0; i < 5; i++) {
    const bx = -2.6 + i * 1.3;
    const bough = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.5 + (i % 2) * 0.4, 6), pine);
    bough.rotation.x = Math.PI;
    bough.position.set(bx, 1.06 + ph + 0.28, 2.85);
    g.add(bough);
  }
  const paper = new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.9 + (i % 2) * 0.3), paper);
    strip.position.set(-1.6 + i * 1.05, 1.06 + ph - 0.25, 2.72);
    strip.rotation.y = 0.2 + rng() * 0.3;
    g.add(strip);
  }

  // the prayer pole (솟대): a tall pole with a carved bird on top, east of the hall
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.4, 7), wood);
  pole.position.set(6.4, 2.7, 2.2);
  pole.castShadow = true; g.add(pole);
  const bird = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.1, 5), wood);
  bird.rotation.z = -Math.PI / 2;
  bird.position.set(6.4, 5.55, 2.2);
  bird.castShadow = true; g.add(bird);
  const birdHead = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), wood);
  birdHead.position.set(6.95, 5.62, 2.2);
  g.add(birdHead);
  const baseStone = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(0.6, 1), 0.2), stone);
  baseStone.position.set(6.4, 0.28, 2.2);
  baseStone.scale.y = 0.6; baseStone.castShadow = true; g.add(baseStone);

  // a low stone lantern at the stair foot
  const lantern = new THREE.Group();
  const lb = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.34, 0.44, 0.4, 8), 0.06, 0.7), stone);
  lb.position.y = 0.2; lantern.add(lb);
  const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.3, 7), stone);
  lp.position.y = 1.05; lantern.add(lp);
  const lbox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.52), dark);
  lbox.position.y = 1.95; lantern.add(lbox);
  const lwin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.545), flameMat);
  lwin.position.y = 1.95; lantern.add(lwin);
  const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 4), dark);
  lcap.position.y = 2.4; lcap.rotation.y = Math.PI / 4; lantern.add(lcap);
  const lsnow = new THREE.Mesh(new THREE.ConeGeometry(0.50, 0.24, 4), snow);
  lsnow.position.y = 2.62; lsnow.rotation.y = Math.PI / 4; lantern.add(lsnow);
  lantern.position.set(-4.6, 0.15, 4.2);
  lantern.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(lantern);

  // a few loose stones and a snow drift around the plinth
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, r = 5.6 + rng() * 2.8;
    const s = 0.3 + rng() * 0.6;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 1), 0.24, 0.7), stone);
    st.position.set(Math.cos(a) * r, s * 0.32, Math.sin(a) * r);
    st.rotation.set(rng(), rng() * 6, rng());
    st.scale.y = 0.62;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  return g;
}

// the oasis of the Ash Dunes (모래벌 오아시스): a spring pool ringed with wet
// sand and stones, date palms leaning over it, a small Korean pavilion (정자) on
// a raised stone floor, and two carved jangseung (장승) guarding the path
export function desertOasis(field) {
  const g = new THREE.Group();
  const rng = mulberry32(4177);
  const stone = stoneMat(0xb08a62);
  const darkStone = stoneMat(0x8d6b48);
  const wood = woodMat(0x6b3a26);
  const woodLight = woodMat(0x9a7748);
  const tile = applyPbr(new THREE.MeshStandardMaterial({ color: 0x34363b, roughness: 0.8, metalness: 0.06 }), 'tile', { normal: 1.1 });
  const leaf = leafMat(0x527b3c, { side: THREE.DoubleSide });
  const leaf2 = leafMat(0x6b9148, { side: THREE.DoubleSide });

  // ---- the pool: spring water, a pale shimmer inside it, and a wet sand ring
  const wet = new THREE.Mesh(new THREE.RingGeometry(4.4, 8.6, 36),
    new THREE.MeshStandardMaterial({ color: 0x6f5536, roughness: 0.55, metalness: 0.0 }));
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0, 0.05, -1.5);
  wet.scale.set(1.0, 0.72, 1);
  wet.receiveShadow = true;
  g.add(wet);
  const water = new THREE.MeshStandardMaterial({
    color: 0x2c8a90, roughness: 0.07, metalness: 0.20, emissive: 0x0d4046, emissiveIntensity: 0.45,
    transparent: true, opacity: 0.93,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40), water);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.set(6.6, 4.8, 1);
  pool.position.set(0, 0.10, -1.5);
  g.add(pool);
  const shimmer = new THREE.Mesh(new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x8fe2dc, transparent: true, opacity: 0.20, depthWrite: false }));
  shimmer.rotation.x = -Math.PI / 2;
  shimmer.scale.set(3.0, 1.6, 1);
  shimmer.position.set(-1.4, 0.13, -2.2);
  g.add(shimmer);
  // stones set around the rim
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + rng() * 0.14;
    const rr = 0.94 + rng() * 0.10;
    const s = 0.34 + rng() * 0.52;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 1), 0.22, 0.8), i % 3 ? stone : darkStone);
    st.position.set(Math.cos(a) * 7.0 * rr, s * 0.32, -1.5 + Math.sin(a) * 5.1 * rr);
    st.scale.y = 0.58;
    st.rotation.set(rng(), rng() * 6, rng());
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  // reeds at the water's edge
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const rx = 5.2 + rng() * 1.3, rz = 3.8 + rng() * 1.0;
    const x = Math.cos(a) * rx, z = -1.5 + Math.sin(a) * rz;
    const h = 0.8 + rng() * 0.7;
    const reed = new THREE.Mesh(new THREE.ConeGeometry(0.06, h, 5), leaf2);
    reed.position.set(x, h * 0.5, z);
    reed.rotation.z = (rng() - 0.5) * 0.3;
    g.add(reed);
  }

  // ---- the pavilion (정자): a raised stone floor, four red posts, a hipped
  // tile roof with upturned eaves, on the pool's south-west bank
  const pav = new THREE.Group();
  const base = new THREE.Mesh(weathered(new THREE.CylinderGeometry(2.9, 3.2, 0.55, 8), 0.05, 0.6), darkStone);
  base.position.y = 0.27; base.receiveShadow = true; base.castShadow = true; pav.add(base);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 4.4), woodLight);
  floor.position.y = 0.64; floor.castShadow = true; floor.receiveShadow = true; pav.add(floor);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 2.55, 8), wood);
    post.position.set(sx * 1.75, 0.75 + 1.27, sz * 1.75);
    post.castShadow = true; post.receiveShadow = true; pav.add(post);
  }
  for (const sz of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.26, 0.24), wood);
    beam.position.set(0, 3.10, sz * 1.75); beam.castShadow = true; pav.add(beam);
  }
  for (const sx of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 4.1), wood);
    beam.position.set(sx * 1.75, 3.10, 0); beam.castShadow = true; pav.add(beam);
  }
  // a low railing on three sides
  for (const [sx, sz, len, rotY] of [[0, 1.75, 3.4, 0], [1.75, 0, 3.4, Math.PI / 2], [-1.75, 0, 3.4, Math.PI / 2]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.09), wood);
    rail.position.set(sx, 1.42, sz); rail.rotation.y = rotY; pav.add(rail);
  }
  // the roof: a square pyramid of dark tiles, wide at the eaves, with tips that
  // kick up at the four corners, the old Korean roofline
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.65, 4), tile);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.95;
  roof.castShadow = true; roof.receiveShadow = true; pav.add(roof);
  const roofLip = new THREE.Mesh(new THREE.ConeGeometry(4.15, 0.42, 4), tile);
  roofLip.rotation.y = Math.PI / 4;
  roofLip.position.y = 3.28;
  roofLip.castShadow = true; pav.add(roofLip);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), darkStone);
  finial.position.y = 4.88; pav.add(finial);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.38), tile);
    tip.position.set(sx * 2.72, 3.34, sz * 2.72);
    tip.rotation.y = sx * sz > 0 ? -Math.PI / 4 : Math.PI / 4;
    tip.rotation.z = sx * 0.42;
    tip.castShadow = true; pav.add(tip);
  }
  pav.position.set(-4.4, 0, 5.2);
  pav.rotation.y = 0.42;
  pav.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.add(pav);

  // ---- date palms leaning over the pool
  const palmAt = (px, pz, H, lean, seed) => {
    const p = new THREE.Group();
    const pr = mulberry32(seed);
    const segs = 5;
    let y = 0, x = 0, z = 0;
    for (let i = 0; i < segs; i++) {
      const sh = H / segs;
      const r0 = 0.36 - i * 0.035, r1 = r0 - 0.035;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, sh, 8), woodLight);
      const bend = lean * (i / segs) * 0.42;
      seg.position.set(x, y + sh * 0.5, z);
      seg.rotation.z = -bend;
      seg.castShadow = true; seg.receiveShadow = true;
      p.add(seg);
      y += sh * Math.cos(bend);
      x += sh * Math.sin(bend);
      z += 0;
    }
    // a crown of long fronds drooping outward
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + pr() * 0.3;
      const tier = k % 3;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.36 + pr() * 0.08, 4.2 + pr() * 1.1, 4), k % 2 ? leaf : leaf2);
      frond.scale.set(1, 1, 0.12);
      frond.position.set(x + Math.cos(a) * 1.75, y + 0.42 - tier * 0.22, z + Math.sin(a) * 1.75);
      frond.rotation.z = -Math.PI / 2 - 0.38 - tier * 0.16;
      frond.rotation.y = -a;
      frond.castShadow = true;
      p.add(frond);
    }
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), woodLight);
    crown.position.set(x, y + 0.12, z);
    p.add(crown);
    p.position.set(px, 0, pz);
    return p;
  };
  g.add(palmAt(-8.2, -3.0, 5.6, 0.9, 71));
  g.add(palmAt(7.6, 1.8, 4.7, -0.7, 83));
  g.add(palmAt(6.4, -6.2, 6.1, -0.55, 97));

  // ---- jangseung (장승): two carved wooden guardians flanking the sand trail
  const jangseung = (px, pz, ry, H, seed) => {
    const p = new THREE.Group();
    const pr = mulberry32(seed);
    const foot = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(0.62, 1), 0.2), darkStone);
    foot.position.y = 0.28; foot.scale.y = 0.55; foot.castShadow = true; p.add(foot);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, H, 8), woodLight);
    pole.position.y = 0.4 + H * 0.5; pole.castShadow = true; pole.receiveShadow = true; p.add(pole);
    // the face block: carved eyes, a long nose and a slit mouth
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.36, 1.0, 8), woodLight);
    head.position.y = 0.4 + H + 0.42; head.castShadow = true; p.add(head);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), dark);
      eye.position.set(sx * 0.16, 0.4 + H + 0.62, 0.33); p.add(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.06), dark);
      brow.position.set(sx * 0.17, 0.4 + H + 0.76, 0.33); brow.rotation.z = -sx * 0.3; p.add(brow);
    }
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.30, 0.16), wood);
    nose.position.set(0, 0.4 + H + 0.44, 0.36); p.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.07), new THREE.MeshStandardMaterial({ color: 0x7a2418, roughness: 0.8 }));
    mouth.position.set(0, 0.4 + H + 0.16, 0.34); p.add(mouth);
    // a straw hat with a red band
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.52, 10), new THREE.MeshStandardMaterial({ color: 0xc9a35c, roughness: 0.9 }));
    hat.position.y = 0.4 + H + 1.10; hat.castShadow = true; p.add(hat);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x8c2c1c, roughness: 0.85 }));
    band.position.y = 0.4 + H + 0.92; p.add(band);
    p.position.set(px, 0, pz);
    p.rotation.y = ry;
    p.rotation.z = (pr() - 0.5) * 0.07;
    return p;
  };
  g.add(jangseung(-2.4, 8.6, -0.12, 2.7, 111));
  g.add(jangseung(2.6, 8.2, 0.10, 2.45, 127));

  // loose stones on the bank
  for (let i = 0; i < 8; i++) {
    const a = rng() * Math.PI * 2, rr = 9.5 + rng() * 3.5;
    const s = 0.24 + rng() * 0.5;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 1), 0.22, 0.8), stone);
    st.position.set(Math.cos(a) * rr, s * 0.3, Math.sin(a) * rr);
    st.scale.y = 0.58; st.rotation.set(rng(), rng() * 6, rng());
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  return g;
}

export function createLandmarks(scene, field, quality) {
  const group = new THREE.Group();
  group.name = 'landmarks';
  scene.add(group);
  const built = {};
  const builders = { tower: ruinedTower, arch: desertArch, cave: caveMouth, glade: overgrownShrine, canopy: canopyCloister, glowgrove: glowGroveStones, sansindang: stoneShrine, oasis: desertOasis };
  for (const l of LANDMARKS) {
    if (!builders[l.id]) continue;
    if (l.id === 'cave' && !quality.cave) continue;
    const g = builders[l.id](field);
    const y = field.sample(l.x, l.z);
    g.position.set(l.x, y - 0.2, l.z);
    g.rotation.y = (l.id === 'arch' ? 0.7 : l.id === 'cave' ? -0.5 : l.id === 'sansindang' ? 0.22 : l.id === 'oasis' ? 0.0 : 0.2);
    group.add(g);
    built[l.id] = g;
    l.y = y;
    // an unseen destination should still be findable: a faint light at night
  }
  return { group, built };
}
