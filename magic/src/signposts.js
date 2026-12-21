// Roadside furniture: the signposts that stand at the forks and name where each
// arm goes, the stone markers, the little camps, and the props that only a
// footpath reaches — a lookout, a hidden shrine, the south gate, cairns, the
// lake pavilion and the water mill. Every placement is read from roads.js, so
// what the parchment map draws and what stands in the world agree.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { PLACES, DEST } from './roads.js';
import { mulberry32, noise2 } from './noise.js';
import { t, getLocale } from './i18n.js';
import { applyPbr } from './pbrtex.js';

const WOOD = 0x6b5334;

function woodMat(color = WOOD, rough = 0.9) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, flatShading: false }), 'wood');
}

function stoneMat(color = 0x6d6a63) {
  return applyPbr(new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.02 }), 'stone', { normal: 1.1 });
}

function weathered(geo, amp = 0.18, freq = 0.6) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + noise2(x * freq + 3.1, z * freq - 2.2) * amp + noise2(y * freq * 1.7, x * freq * 1.3) * amp * 0.5;
    p.setXYZ(i, x * n, y + noise2(x * 0.4, z * 0.4) * amp * 0.5, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

// a wooden board with the place name and its distance, drawn in the dictionary's
// language. Kept so a language switch can redraw every board in place.
function boardTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  return c;
}

function paintBoard(canvas, name, dist, arrowRight = true) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#8a6d44');
  g.addColorStop(0.45, '#74593a');
  g.addColorStop(1, '#5c462c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // grain
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = `rgba(40,26,12,${0.05 + Math.random() * 0.07})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * H;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.3, y + 6, W * 0.6, y - 6, W, y + 2);
    ctx.stroke();
  }
  // carved border
  ctx.strokeStyle = 'rgba(34,22,10,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(7, 7, W - 14, H - 14);
  ctx.strokeStyle = 'rgba(220,196,150,0.20)';
  ctx.lineWidth = 2;
  ctx.strokeRect(11, 11, W - 22, H - 22);
  // name, then the distance on the right, both carved dark with a lit lower edge
  const carve = (text, x, y, font, align) => {
    ctx.font = font;
    ctx.textAlign = align;
    // carved letters: a dark cut with a lit lower lip, so they read both in the
    // sun and in the shade of the boards
    ctx.fillStyle = 'rgba(24,15,6,0.85)';
    ctx.fillText(text, x + 1.5, y + 2);
    ctx.fillStyle = 'rgba(238,222,186,0.88)';
    ctx.fillText(text, x, y);
    ctx.fillStyle = 'rgba(248,236,208,0.28)';
    ctx.fillText(text, x, y - 1.2);
  };
  const ko = getLocale() === 'ko';
  ctx.textBaseline = 'middle';
  carve(name, 76, H * 0.52, `600 ${ko ? 52 : 44}px "Noto Serif KR", serif`, 'left');
  carve(`${dist}m`, W - 58, H * 0.54, `600 35px "Noto Serif KR", serif`, 'right');
  // an arrowhead at the end the named place lies toward
  ctx.fillStyle = 'rgba(30,19,8,0.75)';
  ctx.save();
  if (!arrowRight) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.beginPath();
  ctx.moveTo(W - 20, H * 0.30);
  ctx.lineTo(W - 34, H * 0.5);
  ctx.lineTo(W - 20, H * 0.70);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function makeSignpost(fork, field, boards) {
  const g = new THREE.Group();
  const wood = woodMat(0x7b6039);
  const dark = woodMat(0x5a4529);
  const postH = 2.9;
  const post = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.11, 0.15, postH, 8, 3), 0.06, 1.2), wood);
  post.position.y = postH / 2;
  post.castShadow = true; post.receiveShadow = true;
  g.add(post);
  // a stone footing so the post does not look pushed into the turf
  const rng = mulberry32(Math.round(fork.x * 7 + fork.z));
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2;
    const s = 0.16 + rng() * 0.18;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 0), 0.2, 1.1), stoneMat(0x6a665e));
    st.position.set(Math.cos(a) * (0.26 + rng() * 0.12), s * 0.5, Math.sin(a) * (0.26 + rng() * 0.12));
    st.scale.y = 0.7;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  const canvases = [];
  const maxBoards = Math.min(4, boards.length);
  for (let i = 0; i < maxBoards; i++) {
    const b = boards[i];
    const to = PLACES[b.to];
    if (!to) continue;
    const name = t(b.key);
    // the board turns its face to the fork, so it is read from the road, and the
    // boards reach out sideways from the post, the one pointing at the place on
    // the side that place lies toward. The words always read from the post out,
    // with the arrow at the far end.
    const fx = fork.cx - fork.x, fz = fork.cz - fork.z;
    const face = Math.atan2(fx, fz);
    const wx = Math.cos(face), wz = -Math.sin(face);
    const tx = to.x - fork.x, tz = to.z - fork.z;
    const right = (wx * tx + wz * tz) >= 0;
    const rot = right ? face : face + Math.PI;
    const canvas = boardTexture();
    paintBoard(canvas, name, b.dist);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0.02 });
    // the other side of the board carries the same words for the walker coming
    // down the other arm, so the post is read from both approaches
    const canvasBack = boardTexture();
    paintBoard(canvasBack, name, b.dist);
    const texBack = new THREE.CanvasTexture(canvasBack);
    texBack.colorSpace = THREE.SRGBColorSpace;
    texBack.anisotropy = 4;
    const backMat = new THREE.MeshStandardMaterial({ map: texBack, roughness: 0.86, metalness: 0.02 });

    const edge = dark;
    const boardGeo = new THREE.BoxGeometry(2.0, 0.5, 0.055);
    // when the board reaches to the far side, its visible face is the box's back
    const mats = right ? [edge, edge, edge, edge, faceMat, backMat]
      : [edge, edge, edge, edge, backMat, faceMat];
    const board = new THREE.Mesh(boardGeo, mats);
    canvases.push({ canvas, canvasBack, name, dist: b.dist, right });
    board.position.y = postH - 0.40 - i * 0.46;
    board.rotation.y = rot;
    board.position.x = Math.cos(rot) * 0.92;
    board.position.z = -Math.sin(rot) * 0.92;
    board.castShadow = true;
    g.add(board);
  }
  // a wind-charm of bone and iron at the top, so the post moves in the wind
  const charm = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0xbfae8a, roughness: 0.7 }));
  charm.position.set(0.14, postH + 0.02, 0);
  g.add(charm);
  g.userData.canvases = canvases;
  g.userData.repaint = () => {
    canvases.forEach((c, i) => {
      paintBoard(c.canvas, t(boards[i].key), boards[i].dist);
      if (c.canvasBack) paintBoard(c.canvasBack, t(boards[i].key), boards[i].dist);
    });
    g.traverse((o) => { if (o.material && o.material.map) o.material.map.needsUpdate = true; });
  };
  return g;
}

// a broken stone marker: the older way of saying which way the road runs
function makeStoneMarker(rng) {
  const g = new THREE.Group();
  const mat = stoneMat(0x716d64);
  const menhir = new THREE.Mesh(weathered(new THREE.BoxGeometry(0.55, 1.5, 0.32, 2, 4, 2), 0.12, 0.9), mat);
  menhir.position.y = 0.72;
  menhir.rotation.y = 0.3;
  menhir.castShadow = true; menhir.receiveShadow = true;
  g.add(menhir);
  const cap = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(0.42, 0), 0.2, 1.4), mat);
  cap.position.set(0.02, 1.5, 0);
  cap.scale.set(1.0, 0.55, 0.8);
  cap.rotation.y = 0.9;
  cap.castShadow = true;
  g.add(cap);
  // carved ring on the face, the old letters worn down to a groove
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 5, 14),
    new THREE.MeshStandardMaterial({ color: 0x2f2c27, roughness: 1 }));
  ring.position.set(0.0, 0.95, 0.17);
  ring.rotation.y = 0.3;
  g.add(ring);
  for (let i = 0; i < 3; i++) {
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(0.18 + rng() * 0.14, 0), 0.2, 1.2), mat);
    st.position.set((rng() - 0.5) * 1.1, 0.1, (rng() - 0.5) * 1.1);
    st.scale.y = 0.6;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  return g;
}

// a ring of stones, three logs and a low fire: a place to breathe on the road
function makeRoadCamp(rng, field) {
  const g = new THREE.Group();
  const stone = stoneMat(0x6c675e);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.2;
    const s = 0.20 + rng() * 0.16;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 0), 0.22, 1.3), stone);
    st.position.set(Math.cos(a) * 0.78, s * 0.45, Math.sin(a) * 0.78);
    st.scale.y = 0.62;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  // ash and coals, cold but still darker than the ground
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16),
    new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 1 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.045;
  ash.receiveShadow = true;
  g.add(ash);
  const emberMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xff5a18, emissiveIntensity: 0.55, roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06 + rng() * 0.05, 0), emberMat);
    e.position.set((rng() - 0.5) * 0.5, 0.07, (rng() - 0.5) * 0.5);
    g.add(e);
  }
  // two logs to sit on and a stack of firewood
  const logMat = woodMat(0x5b472c);
  for (let i = 0; i < 2; i++) {
    const a = 0.6 + i * 2.1;
    const log = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.19, 0.22, 1.6, 7, 2), 0.12, 1.0), logMat);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = a;
    log.position.set(Math.cos(a) * 1.55, 0.2, Math.sin(a) * 1.55);
    log.castShadow = true; log.receiveShadow = true;
    g.add(log);
  }
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.07, 0.08, 0.7, 5, 2), 0.1, 2.0), logMat);
    s.rotation.z = Math.PI / 2;
    s.rotation.y = rng() * 3;
    s.position.set(1.5 + rng() * 0.5, 0.09 + Math.floor(i / 3) * 0.14, -1.2 + (i % 3) * 0.16);
    s.castShadow = true;
    g.add(s);
  }
  return g;
}

// 석등: the stone lantern that lines a Korean road, its window still warm at night
function makeStoneLantern() {
  const g = new THREE.Group();
  const mat = stoneMat(0x6f6b62);
  const base = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.46, 0.58, 0.22, 8), 0.05, 1.2), mat);
  base.position.y = 0.11;
  base.castShadow = true; base.receiveShadow = true;
  g.add(base);
  const pillar = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.13, 0.17, 0.85, 8), 0.06, 1.4), mat);
  pillar.position.y = 0.64;
  pillar.castShadow = true;
  g.add(pillar);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.24, 0.42, 6), mat);
  lamp.position.y = 1.27;
  lamp.castShadow = true;
  g.add(lamp);
  const winMat = new THREE.MeshStandardMaterial({ color: 0x241a10, emissive: 0xff7a2a, emissiveIntensity: 0.5, roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.2), winMat);
    const a = (i / 4) * Math.PI * 2;
    w.position.set(Math.cos(a) * 0.25, 1.27, Math.sin(a) * 0.25);
    w.rotation.y = -a + Math.PI / 2;
    g.add(w);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.30, 6), mat);
  roof.position.y = 1.63;
  roof.castShadow = true;
  g.add(roof);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), mat);
  knob.position.y = 1.83;
  g.add(knob);
  return g;
}

// a wooden lookout: platform on four posts, rail, and a bench to sit the watch
function makeLookout(rng) {
  const g = new THREE.Group();
  const wood = woodMat(0x634b2f);
  const H = 1.35;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.10, 0.13, H + 0.6, 6, 2), 0.08, 1.5), wood);
    p.position.set(sx * 1.35, (H + 0.6) / 2 - 0.3, sz * 1.35);
    p.castShadow = true;
    g.add(p);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 3.4), wood);
  deck.position.y = H;
  deck.castShadow = true; deck.receiveShadow = true;
  g.add(deck);
  for (const s of [-1, 1]) {
    for (const side of ['x', 'z']) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(side === 'x' ? 3.3 : 0.08, 0.08, side === 'x' ? 0.08 : 3.3), wood);
      rail.position.set(side === 'x' ? 0 : s * 1.6, H + 0.85, side === 'x' ? s * 1.6 : 0);
      g.add(rail);
      for (let k = -1; k <= 1; k++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), wood);
        post.position.set(side === 'x' ? k * 1.5 : s * 1.6, H + 0.44, side === 'x' ? s * 1.6 : k * 1.5);
        g.add(post);
      }
    }
  }
  // a watch banner, faded to the colour of old blood
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x6d2a22, roughness: 1, side: THREE.DoubleSide }));
  cloth.position.set(1.6, H + 1.55, -1.6);
  cloth.rotation.y = 0.4;
  g.add(cloth);
  return g;
}

// 숨은 제단: a ring of standing stones around a low altar, half lost in the grass
function makeHiddenShrine(rng) {
  const g = new THREE.Group();
  const mat = stoneMat(0x66655c);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const h = 0.9 + rng() * 0.9;
    const s = new THREE.Mesh(weathered(new THREE.BoxGeometry(0.42, h, 0.30, 2, 3, 2), 0.12, 1.1), mat);
    s.position.set(Math.cos(a) * 2.6, h / 2 - 0.06, Math.sin(a) * 2.6);
    s.rotation.set((rng() - 0.5) * 0.12, -a, (rng() - 0.5) * 0.16);
    s.castShadow = true; s.receiveShadow = true;
    g.add(s);
  }
  const slab = new THREE.Mesh(weathered(new THREE.BoxGeometry(1.2, 0.28, 0.9, 2, 1, 2), 0.1, 1.2), mat);
  slab.position.y = 0.24;
  slab.receiveShadow = true; slab.castShadow = true;
  g.add(slab);
  const rune = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 5, 16),
    new THREE.MeshStandardMaterial({ color: 0x2b241c, emissive: 0xff6a22, emissiveIntensity: 0.35, roughness: 1 }));
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 0.40;
  g.add(rune);
  return g;
}

// 남문 초소: the old south gate — two posts, a beam, and the embers of a brazier
function makeSouthGate() {
  const g = new THREE.Group();
  const wood = woodMat(0x5d4529);
  const stone = stoneMat(0x6b675e);
  for (const s of [-1, 1]) {
    const pile = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.7, 0.95, 0.9, 7), 0.12, 0.8), stone);
    pile.position.set(s * 3.6, 0.4, 0);
    pile.castShadow = true; pile.receiveShadow = true;
    g.add(pile);
    const post = new THREE.Mesh(weathered(new THREE.BoxGeometry(0.36, 3.6, 0.36, 2, 4, 2), 0.06, 1.2), wood);
    post.position.set(s * 3.6, 2.2, 0);
    post.castShadow = true;
    g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.5, 0.4), wood);
  beam.position.y = 3.9;
  beam.castShadow = true;
  g.add(beam);
  // the beam has sagged and one tile rack has slid off
  beam.rotation.z = 0.02;
  const tiles = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 1.1), new THREE.MeshStandardMaterial({ color: 0x3d3a36, roughness: 0.95 }));
  tiles.position.set(-1.9, 4.24, 0);
  tiles.rotation.z = 0.02;
  tiles.castShadow = true;
  g.add(tiles);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0x35302a, roughness: 0.8, metalness: 0.4 }));
  bowl.position.set(3.6, 1.0, 0.9);
  g.add(bowl);
  return g;
}

// a cairn: seven stones stacked by every traveller who passed
function makeCairn(rng, n = 7) {
  const g = new THREE.Group();
  const mat = stoneMat(0x6e6a61);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const s = 0.40 - i * 0.042 + rng() * 0.06;
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(s, 0), 0.16, 1.5), mat);
    y += s * 0.62;
    st.position.set((rng() - 0.5) * 0.08, y, (rng() - 0.5) * 0.08);
    st.scale.y = 0.62;
    st.rotation.y = rng() * 3;
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
    y += s * 0.34;
  }
  return g;
}

// 협곡 전망대: a low parapet of cut stone at the edge of the gorge, and a brazier
function makeCanyonWatch(rng) {
  const g = new THREE.Group();
  const mat = stoneMat(0x635f57);
  for (let i = 0; i < 11; i++) {
    const a = -0.9 + (i / 10) * 1.8;
    const r = 4.2;
    const b = new THREE.Mesh(weathered(new THREE.BoxGeometry(0.9, 0.95 + rng() * 0.25, 0.55, 2, 2, 2), 0.1, 1.1), mat);
    b.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r);
    b.rotation.set((rng() - 0.5) * 0.08, -a + Math.PI / 2, (rng() - 0.5) * 0.10);
    b.castShadow = true; b.receiveShadow = true;
    g.add(b);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6), woodMat(0x5a442a));
  post.position.set(-3.4, 1.1, -1.6);
  post.castShadow = true;
  g.add(post);
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.4, 9),
    new THREE.MeshStandardMaterial({ color: 0x3a332b, roughness: 0.75, metalness: 0.45 }));
  brazier.position.set(-3.4, 2.3, -1.6);
  brazier.castShadow = true;
  g.add(brazier);
  const coal = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xff5f1c, emissiveIntensity: 0.75, roughness: 0.9 }));
  coal.position.set(-3.4, 2.45, -1.6);
  coal.scale.y = 0.5;
  g.add(coal);
  return g;
}

// 고목 정자: the pavilion on the lake's south shore — six pillars and a tiled roof
function makePavilion() {
  const g = new THREE.Group();
  const wood = woodMat(0x5c4529);
  const stone = stoneMat(0x6d685f);
  const base = new THREE.Mesh(weathered(new THREE.CylinderGeometry(3.5, 3.7, 0.5, 6), 0.06, 0.7), stone);
  base.position.y = 0.25;
  base.receiveShadow = true; base.castShadow = true;
  g.add(base);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const p = new THREE.Mesh(weathered(new THREE.CylinderGeometry(0.14, 0.16, 2.7, 7, 3), 0.05, 1.3), wood);
    p.position.set(Math.cos(a) * 2.75, 1.85, Math.sin(a) * 2.75);
    p.castShadow = true;
    g.add(p);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 6), stone);
    foot.position.set(Math.cos(a) * 2.75, 0.58, Math.sin(a) * 2.75);
    g.add(foot);
  }
  // the floor of the pavilion, raised on the base
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, 0.16, 6), wood);
  floor.position.y = 0.62;
  floor.receiveShadow = true;
  g.add(floor);
  // rail between the pillars, low so you can sit and look at the water
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const a1 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6;
    const mx = (Math.cos(a0) + Math.cos(a1)) * 0.5 * 2.75;
    const mz = (Math.sin(a0) + Math.sin(a1)) * 0.5 * 2.75;
    const len = Math.hypot(Math.cos(a1) - Math.cos(a0), Math.sin(a1) - Math.sin(a0)) * 2.75;
    if (i === 0) continue; // the open side faces the shore path
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.1), wood);
    rail.position.set(mx, 1.12, mz);
    rail.rotation.y = -Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0));
    g.add(rail);
  }
  // roof: a shallow hexagonal cone with a dark tile skin and upturned eave line
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 1.35, 6, 3),
    new THREE.MeshStandardMaterial({ color: 0x33322f, roughness: 0.9 }));
  roof.position.y = 3.85;
  roof.castShadow = true;
  g.add(roof);
  const eave = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 0.12, 6), wood);
  eave.position.y = 3.2;
  g.add(eave);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), stone);
  finial.position.y = 4.62;
  g.add(finial);
  return g;
}

// 물레방아: the wheel still turns on the stream that never dried
function makeWaterMill() {
  const g = new THREE.Group();
  const wood = woodMat(0x584227);
  const stone = stoneMat(0x6b665d);
  const house = new THREE.Mesh(weathered(new THREE.BoxGeometry(3.6, 2.4, 2.8), 0.05, 0.8), wood);
  house.position.set(0, 1.3, -1.9);
  house.castShadow = true; house.receiveShadow = true;
  g.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.1, 4), new THREE.MeshStandardMaterial({ color: 0x35332f, roughness: 0.9 }));
  roof.position.set(0, 3.05, -1.9);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.1, 6, 22), wood);
  wheel.add(rim);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.07, 4, 22), wood);
  rim2.position.z = 0.36;
  wheel.add(rim2);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.9, 0.07), wood);
    sp.rotation.z = a;
    wheel.add(sp);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.7), wood);
    pad.position.set(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.18);
    pad.rotation.z = a;
    wheel.add(pad);
  }
  wheel.position.set(0, 1.7, 0.9);
  wheel.rotation.y = 0.12;
  wheel.userData.spin = true;
  g.add(wheel);
  g.userData.wheel = wheel;
  // the flume feeding it and the stone trough below
  const flume = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 3.4), wood);
  flume.position.set(-0.1, 2.9, 2.2);
  flume.rotation.x = 0.12;
  flume.castShadow = true;
  g.add(flume);
  for (let i = 0; i < 4; i++) {
    const st = new THREE.Mesh(weathered(new THREE.IcosahedronGeometry(0.32 + Math.random() * 0.18, 0), 0.2, 1.2), stone);
    st.position.set(-1.6 + Math.random() * 3.2, 0.12, 2.6 + Math.random() * 0.8);
    st.scale.y = 0.6;
    st.receiveShadow = true;
    g.add(st);
  }
  return g;
}

// ------------------------------------------------------------------ assembly
export function createRoadside(scene, field, roads, quality = {}) {
  const group = new THREE.Group();
  group.name = 'roadside';
  scene.add(group);
  const placed = [];
  const lowTier = (quality.name === 'low' || quality.name === 'ultra') || (quality.charDetail !== undefined && quality.charDetail < 0.5);

  const put = (obj, x, z, yaw = 0, sink = 0.06) => {
    const y = field.sample(x, z);
    obj.position.set(x, y - sink, z);
    obj.rotation.y = yaw;
    group.add(obj);
    placed.push({ x, z, y });
    return obj;
  };

  // ---- forks: signpost, marker, sometimes a camp and a lantern
  const signs = [];
  for (const f of roads.forks) {
    const rng = mulberry32(Math.round(f.x * 13 + f.z * 7) || 7);
    const yaw = Math.atan2(f.cx - f.x, f.cz - f.z);
    const post = put(makeSignpost(f, field, f.boards), f.x, f.z, yaw + Math.PI);
    signs.push({ id: f.id, x: f.x, z: f.z, group: post });
    const side = Math.atan2(f.cz - f.z, f.cx - f.x) + Math.PI / 2;
    put(makeStoneMarker(rng), f.x + Math.cos(side) * 2.1, f.z + Math.sin(side) * 2.1, yaw + 0.4);
    if (f.camp) {
      const cd = Math.atan2(f.cz - f.z, f.cx - f.x) - 0.7;
      put(makeRoadCamp(rng, field), f.x + Math.cos(cd) * 4.6, f.z + Math.sin(cd) * 4.6, rng() * 6);
    }
    if (!lowTier && (f.id === 'camp' || f.id === 'palace' || f.id === 'mill')) {
      const ld = Math.atan2(f.cz - f.z, f.cx - f.x) + 1.9;
      put(makeStoneLantern(), f.x + Math.cos(ld) * 2.6, f.z + Math.sin(ld) * 2.6, yaw);
    }
  }

  // ---- the ends of the paths: each trail's destination is a real thing to find
  const ends = [
    { at: 'lookout', build: () => makeLookout(mulberry32(91)), yaw: -0.6 },
    { at: 'shrine', build: () => makeHiddenShrine(mulberry32(137)), yaw: 0.4 },
    { at: 'southgate', build: () => makeSouthGate(), yaw: 0.0 },
    { at: 'canyon', build: () => makeCanyonWatch(mulberry32(213)), yaw: 2.2 },
    { at: 'pass', build: () => makeCairn(mulberry32(311), 8), yaw: 0.0 },
    { at: 'highland', build: () => makeCairn(mulberry32(419), 9), yaw: 0.0 },
    { at: 'pavilion', build: () => makePavilion(), yaw: 0.5 },
    { at: 'mill', build: () => makeWaterMill(), yaw: -1.2 },
    { at: 'palace', build: () => makeCairn(mulberry32(523), 5), yaw: 0.0, off: 9 },
  ];
  const props = [];
  for (const e of ends) {
    const p = PLACES[e.at];
    if (!p) continue;
    let x = p.x, z = p.z;
    if (e.off) {
      const spot = roads.offRoad(p.x, p.z, e.off);
      x = spot.x; z = spot.z;
    } else {
      // keep the prop off its own path so the walker can reach the threshold
      const spot = roads.offRoad(p.x, p.z, e.at === 'pavilion' ? 0 : 2.4);
      if (e.at !== 'pavilion' && e.at !== 'mill') { x = spot.x; z = spot.z; }
    }
    const obj = put(e.build(), x, z, e.yaw);
    props.push({ at: e.at, x: +x.toFixed(1), z: +z.toFixed(1) });
    obj.userData.kind = e.at;
  }

  // the mill wheel turns in the stream, slowly, all day and night
  const millWheel = group.children.find((c) => c.userData && c.userData.wheel);
  group.userData.update = (dt) => {
    if (millWheel && millWheel.userData.wheel) millWheel.userData.wheel.rotation.z -= dt * 0.55;
  };

  // language switch: every board is repainted in the new tongue
  group.userData.repaint = () => {
    for (const s of signs) if (s.group.userData.repaint) s.group.userData.repaint();
  };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => group.userData.repaint()).catch(() => {});
  }

  return {
    group, signs, props,
    signCount: signs.length,
    propCount: props.length,
    snapshot: () => ({
      signs: signs.map((s) => ({ id: s.id, x: +s.x.toFixed(1), z: +s.z.toFixed(1) })),
      props: props.slice(),
    }),
  };
}
