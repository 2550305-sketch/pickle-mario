// AETHERIA — 2D pixel-art cutscene stage.
//
// Every cutscene in the prologue and in the open world is drawn on one small,
// low-resolution canvas (384x216) and scaled up with crisp pixels: no 3D
// camera shots, no blur, no post-processing. The stage sits over the WebGL
// canvas while a scene runs (between the letterbox bars), so the 3D renderer
// can stand down for the duration of the cutscene. Captions stay in the DOM
// (#cineCaption) so the three languages read at full resolution.
//
// Each scene is a pure function of its own clock: (ctx, W, H, t, k, opts).
import { mulberry32 } from './noise.js';

export const PX_W = 384;
export const PX_H = 216;

// ------------------------------------------------------------------ palette
const C = {
  sky0: '#03060f', sky1: '#060a1a', sky2: '#0a1126', sky3: '#0e1830', sky4: '#13213f',
  star: '#dbe6ff', starDim: '#8ea0c8', moon: '#f2eed2', moonShade: '#cfc9a6',
  mt: '#0c1224', mt2: '#111a30',
  wall: '#1b2138', wallHi: '#2c3454', wallLit: '#3a4266',
  win: '#ffc65a', winHot: '#ffe6a0', winDark: '#2a2c46',
  ground: '#0a101d', ground2: '#101a2c', road: '#242432', road2: '#34323f', road3: '#4a4450',
  torch: '#ff9a3a', torchHot: '#ffe2a0', torchRed: '#e2501e',
  evil: '#8a35e8', evilHot: '#d68cff', evilDeep: '#3c1268', evilDark: '#1c0933',
  blood: '#c8243c', bloodHot: '#ff5a5e', bloodDeep: '#5a0d1c',
  gold: '#e6bf6a', goldDark: '#9c762c', goldHi: '#fff0c2',
  crimson: '#8e2434', crimsonHi: '#c73a4e', marble: '#d8d0bc', marble2: '#a9a18e', marbleSh: '#706a5c',
  robe: '#33467e', robeDark: '#1e2a4e', skin: '#d9ab86', beard: '#d6d0c4', hairGray: '#b4ada0',
  cloak: '#44537f', cloakDark: '#2b3559', cloakHi: '#5f72a6',
  leaf0: '#06100e', leaf1: '#0b1a15', leaf2: '#11281d', leaf3: '#1a3a28', leaf4: '#254e35',
  trunk: '#1a1410', trunkHi: '#2e241a',
  glow: '#ffe9a0', glowHot: '#fff8dc', cyan: '#9fe9ff',
  ash: '#7a7486', smoke: '#2a2634', smoke2: '#413a4c',
  fire0: '#ffe08a', fire1: '#ff9a2e', fire2: '#e2481a', fire3: '#8a1f14',
};

// ------------------------------------------------------------------ helpers
function R(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function px(c, x, y, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), 1, 1); }
function disc(c, cx, cy, r, col) {
  c.fillStyle = col;
  cx = Math.round(cx); cy = Math.round(cy); r = Math.max(0, Math.round(r));
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy));
    c.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
  }
}
function ellipse(c, cx, cy, rx, ry, col) {
  c.fillStyle = col;
  for (let dy = -ry; dy <= ry; dy++) {
    const k = 1 - (dy * dy) / (ry * ry + 1e-6);
    if (k <= 0) continue;
    const w = Math.round(rx * Math.sqrt(k));
    c.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1);
  }
}
// dashed / solid pixel ring: dots plotted around a circle
function ring(c, cx, cy, r, col, t = 0, gaps = 0, thick = 1) {
  const n = Math.max(16, Math.round(r * 5));
  c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    if (gaps && (i % gaps) < gaps - 1) continue;
    const a = (i / n) * Math.PI * 2 + t;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    c.fillRect(Math.round(x), Math.round(y), thick, thick);
  }
}
// a dithered halo (tileable 2-colour checker) used for torches, glows, magic
function glow(c, cx, cy, r, col, alpha = 0.55, density = 2) {
  c.globalAlpha = alpha;
  c.fillStyle = col;
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
    for (let dx = -w; dx <= w; dx++) {
      if (((dx + dy) & 1) === 0 && dx * dx + dy * dy < r * r * (0.45 + 0.55 * ((dx + dy + 999) % density === 0 ? 1 : 0.55))) {
        c.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }
  }
  c.globalAlpha = 1;
}
// cheaper solid halo: concentric alpha discs (pixelated soft circle)
function halo(c, cx, cy, r, col, steps = 3, strength = 0.26) {
  for (let i = steps; i >= 1; i--) {
    c.globalAlpha = strength * (0.55 + 0.45 * (steps - i + 1) / steps);
    disc(c, cx, cy, (r * i) / steps, col);
  }
  c.globalAlpha = 1;
}
function skyBands(c, W, H, cols, y1 = H) {
  const bh = y1 / cols.length;
  for (let i = 0; i < cols.length; i++) R(c, 0, Math.floor(i * bh), W, Math.ceil(bh) + 1, cols[i]);
}
function stars(c, W, H, t, n = 70, seed = 7, yMax = H * 0.55, bright = 1) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * yMax);
    const ph = rnd() * 6.28, sz = rnd() < 0.14 ? 2 : 1;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * (1.2 + (i % 5) * 0.35) + ph));
    c.globalAlpha = Math.min(1, tw * bright);
    c.fillStyle = i % 7 === 0 ? '#ffe9c9' : C.star;
    c.fillRect(x, y, sz, sz);
    if (sz === 2) { c.globalAlpha *= 0.5; c.fillRect(x - 1, y + 1, 1, 1); c.fillRect(x + 2, y + 1, 1, 1); }
  }
  c.globalAlpha = 1;
}
function moon(c, x, y, r, crescent = true) {
  halo(c, x, y, r * 3, '#9fb6e8', 3, 0.10);
  disc(c, x, y, r, C.moon);
  if (crescent) { disc(c, x + Math.round(r * 0.45), y - Math.round(r * 0.25), Math.max(1, r - 2), C.sky1); }
  disc(c, x - 2, y + 1, Math.max(1, Math.round(r * 0.25)), C.moonShade);
}
function mountains(c, W, baseY, col, seed = 3, amp = 26, step = 14, drift = 0) {
  const rnd = mulberry32(seed);
  let h = 8 + rnd() * amp;
  c.fillStyle = col;
  for (let x = -10; x < W + 20; x += step) {
    const nh = 6 + rnd() * amp;
    const mid = (h + nh) / 2;
    c.fillRect(x, baseY - h, step, h + 4);
    c.fillRect(x, baseY - mid, Math.max(1, step - 4), Math.max(1, (h + nh) / 2));
    h = nh;
  }
}

// ------------------------------------------------------------------ figures
function drawMage(c, x, y, s, el, t, o = {}) {
  // x,y = feet; s = pixel scale (1 = about 26 px tall)
  const H = 26 * s, W = 10 * s;
  const elCol = { fire: '#ff8a2a', frost: '#8fd8ff', wind: '#9ff0a8', earth: '#d8a45c' }[el] || '#ff8a2a';
  const bob = o.run ? Math.sin(t * 10) * 1.2 * s : Math.sin(t * 2.2) * 0.5 * s;
  const lean = o.run ? 1.5 * s : 0;
  const by = y + bob - 1 + lean;
  // cloak (triangular)
  for (let i = 0; i < 5; i++) {
    const w = (i + 1) * 2.0 * s;
    R(c, x - w / 2 + i * 0.2 * s, by - H * 0.62 + i * H * 0.2, w, Math.ceil(H * 0.22), i < 2 ? C.cloak : i < 4 ? C.cloakDark : '#232b4a');
  }
  // torso / hood
  R(c, x - 2.4 * s, by - H * 0.72, 4.8 * s, H * 0.26, C.cloakDark);
  R(c, x - 2.6 * s, by - H * 0.9, 5.2 * s, H * 0.22, C.cloak);
  // hood shadow face
  R(c, x - 1.2 * s, by - H * 0.86, 2.4 * s, H * 0.11, '#1a2038');
  // eyes: ember glow
  R(c, x - 1.1 * s, by - H * 0.83, 0.7 * s, 0.7 * s, C.winHot);
  R(c, x + 0.4 * s, by - H * 0.83, 0.7 * s, 0.7 * s, C.winHot);
  // shoulder / arm + staff
  const sx = x + 3.2 * s;
  R(c, x + 1.8 * s, by - H * 0.66, 1.6 * s, 2.2 * s, C.cloakHi);
  R(c, sx, by - H * 1.12, Math.max(1, 0.8 * s), H * 1.1, '#8a6a3a');
  // staff ember
  const pulse = 0.6 + 0.4 * Math.sin(t * 6 + 1);
  halo(c, sx + 0.5, by - H * 1.14, 7 * s * (0.7 + 0.3 * pulse), elCol, 3, 0.3);
  disc(c, sx + 0.5, by - H * 1.14, 1.5 * s, elCol);
  disc(c, sx + 0.5, by - H * 1.14, 0.7 * s, '#fff4d6');
  // feet
  if (o.run) {
    const step = Math.sin(t * 10);
    R(c, x - 2.2 * s + step * 1.2 * s, by - 0.4 * s, 1.7 * s, 1.2 * s, '#161a2c');
    R(c, x + 0.8 * s - step * 1.2 * s, by - 0.4 * s, 1.7 * s, 1.2 * s, '#161a2c');
  } else {
    R(c, x - 2.2 * s, by - 0.5 * s, 1.8 * s, 1.1 * s, '#161a2c');
    R(c, x + 0.5 * s, by - 0.5 * s, 1.8 * s, 1.1 * s, '#161a2c');
  }
}

function drawApostle(c, x, y, s, t, i = 0, o = {}) {
  // hooded dark apostle with purple aura; x,y = feet
  const H = 30 * s;
  const bob = Math.sin(t * 4 + i * 1.7) * 1.0 * s;
  const by = y + bob;
  const sway = Math.sin(t * 2.2 + i) * 0.6 * s;
  // purple aura (pulsing)
  const pulse = 0.65 + 0.35 * Math.sin(t * 5 + i * 1.1);
  halo(c, x + sway, by - H * 0.55, 15 * s * pulse, C.evil, 3, 0.20);
  // robe (dark, ragged)
  for (let j = 0; j < 4; j++) {
    const w = (j + 1) * 2.2 * s;
    R(c, x - w / 2 + sway * 0.4, by - H * 0.7 + j * H * 0.19, w, Math.ceil(H * 0.2), j < 2 ? C.evilDark : '#140a22');
  }
  // hood + shoulders
  R(c, x - 3.0 * s + sway, by - H * 0.92, 6.0 * s, H * 0.26, C.evilDark);
  R(c, x - 2.2 * s + sway, by - H * 1.06, 4.4 * s, H * 0.2, '#241035');
  // hood peak
  R(c, x - 1.2 * s + sway, by - H * 1.12, 2.4 * s, 0.8 * s, '#2c1444');
  // void face + two violet eyes
  R(c, x - 1.6 * s + sway, by - H * 0.98, 3.2 * s, H * 0.13, '#07030e');
  const eye = 0.42 + 0.08 * Math.sin(t * 9 + i);
  R(c, x - 1.3 * s + sway, by - H * 0.95, 0.9 * s, Math.max(1, 0.7 * s), eye > 0.45 ? C.evilHot : C.evil);
  R(c, x + 0.5 * s + sway, by - H * 0.95, 0.9 * s, Math.max(1, 0.7 * s), eye > 0.45 ? C.evilHot : C.evil);
  // a crooked staff with a violet orb and a crimson rune
  const stx = x + 4.0 * s + sway;
  R(c, stx, by - H * 1.12, Math.max(1, 0.9 * s), H * 1.12, '#2a1c2e');
  halo(c, stx + 0.4 * s, by - H * 1.16, 6.5 * s, C.evilHot, 3, 0.3);
  disc(c, stx + 0.4 * s, by - H * 1.16, 1.5 * s, C.evil);
  disc(c, stx + 0.4 * s, by - H * 1.16, 0.7 * s, '#f0c8ff');
  // blade / claw in the off hand
  if (o.blade !== false) {
    R(c, x - 4.2 * s + sway, by - H * 0.62, 0.9 * s, H * 0.42, '#3b3446');
    R(c, x - 4.4 * s + sway, by - H * 0.68, 1.4 * s, 0.8 * s, '#6a5a7a');
  }
}

function darkCircle(c, cx, cy, r, t, colA = C.evil, colB = C.evilHot, spin = 1) {
  // a dark magic sigil: outer ring, inner ring, rotating glyph spikes, centre star
  halo(c, cx, cy, r * 1.25, colA, 2, 0.12);
  ring(c, cx, cy, r, colA, t * 0.25 * spin, 0, 2);
  ring(c, cx, cy, r * 0.72, colB, -t * 0.4 * spin, 4, 1);
  ring(c, cx, cy, r * 0.38, colA, t * 0.6 * spin, 3, 1);
  // eight glyph spikes pointing outward
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * 0.5 * spin;
    const x1 = cx + Math.cos(a) * r * 0.72, y1 = cy + Math.sin(a) * r * 0.72;
    const x2 = cx + Math.cos(a) * r * 1.05, y2 = cy + Math.sin(a) * r * 1.05;
    R(c, x1, y1, 2, 2, colB);
    R(c, x2, y2, 1, 1, colA);
  }
  // star of crossing lines in the middle
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + t * 0.2 * spin;
    for (let rr = 0; rr < r * 0.72; rr += 1.5) {
      R(c, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1, 1, i % 2 ? colA : colB);
    }
  }
  disc(c, cx, cy, Math.max(1, r * 0.13), colB);
}

function skyWave(c, cx, cy, R0, t, colA = C.evil, colB = C.blood) {
  // ominous magic waves pulsing out through the sky: broken concentric arcs
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.45 + i * 0.25) % 1;
    const r = R0 * (0.35 + ph * 0.78);
    c.globalAlpha = Math.max(0, 1 - ph) * 0.85;
    const n = Math.max(24, Math.round(r * 3.2));
    c.fillStyle = i % 2 ? colA : colB;
    for (let j = 0; j < n; j++) {
      if ((j + i * 3) % 5 >= 2) continue;       // broken arcs
      const a = -Math.PI * 0.92 + (j / n) * Math.PI * 0.84;
      c.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.62), 1 + (i % 2), 1 + (i % 2));
    }
  }
  c.globalAlpha = 1;
  // a dark fissure opening at the centre of the wave
  const open = 0.55 + 0.45 * Math.sin(t * 1.3);
  halo(c, cx, cy, 26 * open, colA, 3, 0.24);
  const rnd = mulberry32(41);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const len = 10 + rnd() * 24 * open;
    for (let r = 2; r < len; r += 2) {
      R(c, cx + Math.cos(a) * r + (rnd() - 0.5) * 2, cy + Math.sin(a) * r * 0.7 + (rnd() - 0.5) * 2, 2, 1, i % 3 ? colA : colB);
    }
  }
  disc(c, cx, cy, 5 + 2 * open, colB);
  disc(c, cx, cy, 2.5, '#fff0ff');
}

function fireball(c, x, y, s, t, colA = C.evil, colB = C.evilHot) {
  halo(c, x, y, 9 * s, colA, 3, 0.3);
  disc(c, x, y, 3.2 * s, colA);
  disc(c, x - 0.6 * s, y - 0.4 * s, 1.8 * s, colB);
  disc(c, x - 0.8 * s, y - 0.6 * s, 0.8 * s, '#ffffff');
  // tail
  for (let i = 1; i <= 4; i++) {
    c.globalAlpha = 0.55 - i * 0.11;
    R(c, x + i * 2.6 * s, y - i * 0.8 * s + Math.sin(t * 12 + i) * 1.2, 2 * s, 1.2 * s, colA);
  }
  c.globalAlpha = 1;
}

function flame(c, x, y, s, t, seed = 0, hot = C.fire0, mid = C.fire1, low = C.fire2) {
  // x,y = base centre of the fire
  const f = Math.sin(t * 9 + seed * 2.1) * 0.5 + Math.sin(t * 14.3 + seed) * 0.3;
  halo(c, x, y - 2 * s, 14 * s, low, 3, 0.14);
  for (let i = 0; i < 3; i++) {
    const w = (5 - i * 1.3) * s, h = (5 + i * 3.2) * s;
    const ox = Math.sin(t * 7 + seed + i) * 1.4 * s;
    R(c, x - w / 2 + ox * 0.4, y - h, w, h, i === 0 ? low : i === 1 ? mid : hot);
  }
  R(c, x - 0.9 * s + f * s, y - 8 * s, 1.8 * s, 3.4 * s, mid);
  R(c, x - 0.6 * s, y - 5.2 * s, 1.2 * s, 2.6 * s, hot);
  // sparks
  for (let i = 0; i < 3; i++) {
    const ph = (t * (0.8 + i * 0.23) + seed * 0.37 + i * 0.31) % 1;
    c.globalAlpha = 1 - ph;
    px(c, x + Math.sin(i * 2.6 + seed) * 4 * s + ph * 2 * s, y - 9 * s - ph * 14 * s, C.fire0);
  }
  c.globalAlpha = 1;
}

function torchPost(c, x, baseY, s, t, seed = 0) {
  R(c, x - 1 * s, baseY - 22 * s, 2 * s, 22 * s, '#2a1e14');
  R(c, x - 2.5 * s, baseY - 24 * s, 5 * s, 2.6 * s, '#3a2c1c');
  const fl = 0.85 + 0.15 * Math.sin(t * 8 + seed * 1.7);
  halo(c, x, baseY - 26 * s, 22 * s * fl, C.torch, 3, 0.16);
  flame(c, x, baseY - 23 * s, s * 0.85, t, seed, C.torchHot, C.torch, C.torchRed);
}

function drawPalace(c, x, baseY, s, t, o = {}) {
  // Arden palace silhouette: gatehouse with two towers, long hall, twin spires,
  // lit windows. x = axis centre, baseY = ground line, s = scale (1 ≈ 150px wide)
  const w = 60 * s;
  const glowOn = o.lit !== false;
  halo(c, x, baseY - 30 * s, 72 * s, '#ffb65a', 3, 0.07 * (o.glow ?? 1));
  // hill / podium
  R(c, x - w * 0.0, baseY - 2 * s, w * 0.9, 6 * s, C.mt);
  // main hall
  R(c, x - w * 0.66, baseY - 42 * s, w * 1.32, 42 * s, C.wall);
  R(c, x - w * 0.66, baseY - 42 * s, w * 1.32, 2 * s, C.wallLit);
  // roof
  for (let i = 0; i < 6; i++) R(c, x - w * 0.68 + i * w * 0.02, baseY - (42 + i * 1.6) * s, w * 1.36 - i * w * 0.04, 2 * s, '#232a48');
  // central spire
  R(c, x - 5 * s, baseY - 66 * s, 10 * s, 26 * s, C.wall);
  for (let i = 0; i < 8; i++) R(c, x - (5 - i * 0.55) * s, baseY - (66 + i * 2.2) * s, (10 - i * 1.1) * s, 2.4 * s, '#232a48');
  R(c, x - 0.5 * s, baseY - 88 * s, 1 * s, 14 * s, C.gold);
  // two great towers
  for (const side of [-1, 1]) {
    const tx = x + side * w * 0.62;
    R(c, tx - 7 * s, baseY - 70 * s, 14 * s, 70 * s, C.wall);
    R(c, tx - 8 * s, baseY - 74 * s, 16 * s, 4 * s, C.wallLit);
    // dome
    ellipse(c, tx, baseY - 75 * s, 7 * s, 5 * s, C.goldDark);
    ellipse(c, tx - 1.5 * s, baseY - 77 * s, 4 * s, 2.2 * s, C.gold);
    R(c, tx - 0.5 * s, baseY - 86 * s, 1 * s, 7 * s, C.gold);
    // windows
    for (let r = 0; r < 4; r++) for (let q = -1; q <= 1; q += 2) {
      const lit = glowOn && ((r + (side > 0 ? 1 : 0) + (q > 0 ? 1 : 0)) % 3 !== 1);
      const flick = lit ? 0.75 + 0.25 * Math.sin(t * 3 + r * 1.7 + q) : 0;
      const wx = tx + q * 3 * s - 1.4 * s, wy = baseY - (64 - r * 12) * s;
      if (lit) { c.globalAlpha = 0.35 * flick; halo(c, wx + 1.4 * s, wy + 2.5 * s, 7 * s, C.win, 2, 0.3); c.globalAlpha = 1; }
      R(c, wx, wy, 2.8 * s, 5.4 * s, lit ? (flick > 0.6 ? C.win : C.winHot) : C.winDark);
      R(c, wx + 1.3 * s, wy, 0.5 * s, 5.4 * s, lit ? '#c8842e' : '#1e2138');
    }
  }
  // gatehouse (front, shorter) with arch opening
  R(c, x - w * 0.3, baseY - 26 * s, w * 0.6, 26 * s, C.wallHi);
  for (let i = 0; i < 5; i++) R(c, x - w * 0.32 + i * w * 0.02, baseY - (26 + i * 1.5) * s, w * 0.64 - i * w * 0.04, 2 * s, '#2c3456');
  // gate arch (dark opening, warm glow inside)
  R(c, x - 7 * s, baseY - 15 * s, 14 * s, 15 * s, '#0a0d1a');
  for (let i = 0; i < 4; i++) R(c, x - (7 - i * 1.5) * s, baseY - (15 + i * 2.2) * s, (14 - i * 3) * s, 2.4 * s, '#0a0d1a');
  if (glowOn) {
    c.globalAlpha = 0.5; halo(c, x, baseY - 5 * s, 12 * s, C.win, 3, 0.28); c.globalAlpha = 1;
    R(c, x - 4.5 * s, baseY - 9 * s, 9 * s, 9 * s, '#5a3a1c');
  }
  // hall windows (two rows) — warm lit
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, q = i % 4;
    const wx = x + side * (w * 0.16 + q * w * 0.105);
    for (let r = 0; r < 2; r++) {
      const lit = glowOn && ((i + r * 2) % 4 !== 2);
      const wy = baseY - (35 - r * 14) * s;
      R(c, wx, wy, 4 * s, 8 * s, lit ? C.win : C.winDark);
      R(c, wx + 1.8 * s, wy, 0.6 * s, 8 * s, lit ? '#b8782a' : '#1e2138');
      if (lit) { c.globalAlpha = 0.25 + 0.12 * Math.sin(t * 2.7 + i); halo(c, wx + 2 * s, wy + 4 * s, 8 * s, C.win, 2, 0.24); c.globalAlpha = 1; }
    }
  }
  // banners on gatehouse
  for (const side of [-1, 1]) {
    R(c, x + side * 13 * s, baseY - 23 * s, 3.4 * s, 11 * s, C.robe);
    R(c, x + side * 13 * s, baseY - 23 * s, 3.4 * s, 1.4 * s, C.gold);
  }
}

function drawHouse(c, x, baseY, s, o = {}) {
  // pixel thatched house; o.burn 0..1, o.collapse 0..1
  const burn = o.burn || 0, col = o.collapse || 0;
  if (col >= 0.85) {
    // wreckage: broken beams + rubble
    R(c, x - 13 * s, baseY - 4 * s, 26 * s, 4 * s, '#1c1a22');
    R(c, x - 10 * s, baseY - 7 * s, 7 * s, 3 * s, '#2c2822');
    R(c, x + 2 * s, baseY - 8 * s, 8 * s, 2.4 * s, '#33291f');
    R(c, x - 2 * s, baseY - 10 * s, 2 * s, 8 * s, '#241a14');
    if (burn > 0.2) { flame(c, x - 5 * s, baseY - 4 * s, s * 0.55, o.t || 0, x); flame(c, x + 6 * s, baseY - 3 * s, s * 0.45, o.t || 0, x + 2); }
    return;
  }
  const tilt = col * 3 * s;
  // wall
  R(c, x - 12 * s, baseY - 15 * s + col * 6 * s, 24 * s, 15 * s - col * 6 * s, col > 0.3 ? '#2a2228' : '#2a2c3a');
  // roof (thatch)
  for (let i = 0; i < 4; i++) R(c, x - (15 - i * 2.2) * s + tilt, baseY - (25 - i * 2.4) * s + col * 3 * s, (30 - i * 4.4) * s, 3 * s, i < 2 ? '#3a3040' : '#2c2434');
  // door + window
  R(c, x - 3 * s, baseY - 9 * s, 6 * s, 9 * s, '#1a1620');
  const lit = (o.lit !== false) && col < 0.9;
  for (const q of [-1, 1]) {
    const wx = x + q * 7.5 * s - 1.6 * s, wy = baseY - 12 * s;
    R(c, wx, wy, 3.2 * s, 3.6 * s, lit ? C.win : C.winDark);
    if (lit) { c.globalAlpha = 0.3; halo(c, wx + 1.6 * s, wy + 1.8 * s, 7 * s, C.win, 2, 0.28); c.globalAlpha = 1; }
  }
  if (burn > 0) {
    const f1 = 0.6 + burn * 0.7;
    flame(c, x - 8 * s, baseY - 18 * s, s * 0.8 * f1, o.t || 0, x);
    flame(c, x + 3 * s, baseY - 22 * s, s * 0.95 * f1, o.t || 0, x + 3);
    flame(c, x + 10 * s, baseY - 14 * s, s * 0.65 * f1, o.t || 0, x + 7);
    // smoke column
    for (let i = 0; i < 6; i++) {
      const ph = ((o.t || 0) * 0.35 + i * 0.17 + x * 0.01) % 1;
      c.globalAlpha = (1 - ph) * 0.5;
      R(c, x + Math.sin(ph * 6 + i) * 5 * s + ph * 10 * s, baseY - 26 * s - ph * 42 * s, (5 + ph * 8) * s, (4 + ph * 4) * s, i % 2 ? C.smoke : C.smoke2);
    }
    c.globalAlpha = 1;
  }
}

function drawTree(c, x, baseY, s, t, seed = 1, o = {}) {
  // chunky pixel conifer: dark layered boughs
  const sway = Math.sin(t * 1.1 + seed) * 0.8 * s;
  const h = (o.h || 44) * s;
  const w = (o.w || 22) * s;
  R(c, x - 1.7 * s, baseY - h * 0.42, 3.4 * s, h * 0.42, C.trunk);
  R(c, x - 1.7 * s, baseY - h * 0.42, 1.1 * s, h * 0.42, C.trunkHi);
  const layers = 5;
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1);
    const lw = w * (0.35 + 0.75 * k), lx = x - lw / 2 + sway * k, ly = baseY - h * (0.32 + 0.68 * k);
    R(c, lx, ly, lw, 4.4 * s, i % 2 ? C.leaf2 : C.leaf3);
    R(c, lx + lw * 0.12, ly, lw * 0.3, 1.8 * s, C.leaf4);
    R(c, lx + lw * 0.6, ly + 1.4 * s, lw * 0.36, 2.2 * s, C.leaf1);
    // top point
    if (i === layers - 1) R(c, lx + lw * 0.3, ly - 4 * s, lw * 0.4, 5 * s, C.leaf3);
  }
}

function drawForest(c, W, H, t, k, o = {}) {
  // dense forest wall: back, mid and foreground trees; returns nothing
  skyBands(c, W, H, [C.sky0, C.sky1, C.sky2, C.sky3, C.sky4]);
  stars(c, W, H, t, 60, 19, H * 0.5);
  moon(c, W * 0.78, 34, 11);
  // far misty tree line
  const rnd = mulberry32(o.seed || 77);
  R(c, 0, H * 0.62, W, H * 0.4, '#050a0c');
  for (let i = 0; i < 26; i++) {
    const x = (i / 25) * W + (rnd() - 0.5) * 12;
    drawTree(c, x, H * 0.68, 0.5 + rnd() * 0.2, t, i + 1, { h: 44, w: 20 });
  }
  R(c, 0, H * 0.68, W, H * 0.34, '#040807');
}

// ------------------------------------------------------------------ scenes
// 1. Prologue stage 1: the night road, the dark apostles and their magic.
function scenePrologueIntro(c, W, H, t, k, o) {
  skyBands(c, W, H, ['#03050f', '#050a19', '#081024', '#0b162e', '#0f1e3a', '#132645']);
  stars(c, W, H, t, 86, 11, H * 0.56);
  moon(c, 318, 30, 11);
  // ominous sky: crack + violet/blood waves above the village
  skyWave(c, 232, 52, 72, t, C.evil, C.blood);
  // distant mountain ridge
  mountains(c, W, H * 0.62, '#0a1022', 5, 30, 16);
  mountains(c, W, H * 0.66, '#0d1428', 9, 18, 12);
  // the palace on its height (left of centre)
  drawPalace(c, 142, H * 0.665, 1.15, t, { glow: 1 });
  // the village roofs below it
  R(c, 0, H * 0.69, W, 10, C.ground);
  const rnd = mulberry32(23);
  for (let i = 0; i < 8; i++) {
    const x = 40 + i * 26 + rnd() * 8;
    drawHouse(c, x, H * 0.70 + (i % 2) * 2, 0.62, { t, burn: i === 5 ? 0.5 : 0 });
  }
  // dark apostles procession on the left border ridge, marching on the village
  R(c, 0, H * 0.74, W, H * 0.3, C.ground2);
  // hillside
  for (let i = 0; i < 30; i++) R(c, 0, H * 0.74 - i * 0.4, 150 - i * 4.6, 2, '#0e1729');
  // a dark magic circle on the ridge ahead of them
  darkCircle(c, 74, H * 0.73, 25, t, C.evil, C.evilHot);
  for (let i = 0; i < 6; i++) {
    const px0 = 22 + i * 15 + Math.sin(t * 1.4 + i) * 0.8;
    drawApostle(c, px0, H * 0.745 - (i < 2 ? 2 : 0), 0.62, t, i, { blade: i % 2 === 1 });
  }
  // another pair on the right, beyond the village
  drawApostle(c, 350, H * 0.705, 0.55, t, 9);
  drawApostle(c, 366, H * 0.71, 0.55, t, 10);
  // glowing violet fireballs arcing from the apostles toward the village
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.42 + i * 0.33) % 1;
    const fx = 60 + ph * 130, fy = H * 0.67 - Math.sin(ph * Math.PI) * 46 - ph * 10;
    fireball(c, fx, fy, 0.7 + 0.3 * Math.sin(ph * Math.PI), t, i === 1 ? C.blood : C.evil, i === 1 ? C.bloodHot : C.evilHot);
  }
  // the road: from the mage's feet up to the gate
  c.fillStyle = C.road;
  for (let y = H * 0.76; y < H; y += 2) {
    const w = 6 + ((y - H * 0.76) / (H * 0.24)) * 96;
    c.fillRect(Math.round(W * 0.52 - w / 2 + Math.sin((y - H * 0.76) * 0.05) * 14), Math.round(y), Math.round(w), 2);
  }
  // road edge stones
  for (let i = 0; i < 12; i++) {
    const y = H * 0.78 + i * 8.5, kk = (y - H * 0.76) / (H * 0.24);
    const w = 6 + kk * 96;
    R(c, W * 0.52 - w / 2 + Math.sin((y - H * 0.76) * 0.05) * 14, y, 2 + kk * 2, 2 + kk * 1.6, C.road2);
    R(c, W * 0.52 + w / 2 - 3, y + 1, 2 + kk * 2, 2 + kk * 1.6, C.road2);
  }
  // torches along the road
  const tz = [[188, 14], [200, 26], [214, 44], [228, 66]];
  for (let i = 0; i < tz.length; i++) torchPost(c, W * 0.52 + (i % 2 ? 1 : -1) * tz[i][1], tz[i][0], 0.55 + i * 0.12, t, i + 1);
  // the mage running up the road (seen from behind), cloak streaming
  drawMage(c, W * 0.50, H * 0.955, 1.25, o.element || 'fire', t, { run: true });
  // drifting ash / violet motes
  const rnd2 = mulberry32(5);
  for (let i = 0; i < 26; i++) {
    const ph = (t * 0.25 + rnd2()) % 1;
    c.globalAlpha = 0.6 * (1 - ph);
    px(c, rnd2() * W, H * 0.9 - ph * H * 0.75, i % 4 === 0 ? C.evilHot : C.ash);
  }
  c.globalAlpha = 1;
}

// 2. Prologue stage 2: the audience in the great hall (3 shots).
function scenePrologueAudience(c, W, H, t, k, o) {
  const shot = t < 3.4 ? 0 : t < 7.0 ? 1 : 2;
  if (shot === 1) { scenePrologueTerrace(c, W, H, t, k, o); return; }
  // --- throne hall interior
  skyBands(c, W, H, ['#0a0910', '#100e18', '#161424', '#1c1a2c']);
  // back wall / apse
  R(c, 0, 0, W, H, '#251f2c');
  R(c, 0, H * 0.78, W, H * 0.22, '#3a3340');
  // tall windows left & right with night sky
  for (const sx of [0.08, 0.20, 0.80, 0.92]) {
    const wx = W * sx - 12, wy = 12, ww = 24, wh = 84;
    R(c, wx - 2, wy - 2, ww + 4, wh + 4, '#3a3242');
    R(c, wx, wy, ww, wh, '#0b1226');
    R(c, wx, wy + wh * 0.6, ww, wh * 0.4, '#111e3c');
    stars(c, 3, 1, t, 0); // no-op placeholder (stars drawn below)
    for (let i = 0; i < 6; i++) { const r3 = mulberry32(sx * 100 + i); px(c, wx + 2 + r3() * (ww - 4), wy + 2 + r3() * (wh - 6), C.star); }
    moon(c, wx + ww * 0.6, wy + 18, 4);
    R(c, wx + ww / 2 - 1, wy, 2, wh, '#3a3242');
    R(c, wx, wy + wh * 0.38, ww, 2, '#3a3242');
    // moonlight spill
    c.globalAlpha = 0.10; R(c, wx, wy + wh, ww, 26, '#9fb6e8'); c.globalAlpha = 1;
  }
  // marble columns
  for (const sx of [0.03, 0.30, 0.70, 0.97]) {
    const cx = W * sx;
    R(c, cx - 5, 0, 10, H * 0.8, C.marbleSh);
    R(c, cx - 5, 0, 3, H * 0.8, C.marble2);
    R(c, cx - 7, 0, 14, 6, C.goldDark);
    R(c, cx - 7, H * 0.78, 14, 6, C.goldDark);
  }
  // candlelight warmth
  halo(c, W * 0.5, 40, 120, '#ffb65a', 3, 0.07);
  // red carpet toward the throne
  c.fillStyle = C.crimson;
  for (let y = H * 0.78; y < H; y += 2) {
    const kk = (y - H * 0.78) / (H * 0.22), w = 16 + kk * 90;
    c.fillRect(Math.round(W * 0.5 - w / 2), Math.round(y), Math.round(w), 2);
  }
  // dais steps
  for (let i = 0; i < 4; i++) R(c, W * 0.5 - 78 - i * 10, H * 0.80 + i * 4, 156 + i * 20, 5, i % 2 ? '#c9c1ad' : C.marble2);
  // the great throne and the king upon it (he speaks in the close-up shot)
  drawThrone(c, W * 0.5, H * 0.82, 1.05, t);
  drawKing(c, W * 0.5, H * 0.82 - 22 * 1.05, 1.05, t, { speak: shot === 2 && t > 7.1 });
  // king's guards at the foot of the steps (small dark silhouettes)
  drawGuard(c, W * 0.30, H * 0.86, 0.9, t, 0); drawGuard(c, W * 0.70, H * 0.86, 0.9, t, 1);
  // the mage standing small before the dais (back to us)
  drawMage(c, W * (shot === 0 ? 0.44 : 0.40), H * 0.97, 1.35, o.element || 'fire', t);
  // dust motes in the candle light
  const rnd = mulberry32(9);
  for (let i = 0; i < 18; i++) {
    const ph = (t * 0.12 + rnd()) % 1;
    c.globalAlpha = 0.5 * Math.sin(ph * Math.PI);
    px(c, rnd() * W, rnd() * H * 0.7 + ph * 14, C.winHot);
  }
  c.globalAlpha = 1;
  if (shot === 2) {
    // slow push-in: a candle-lit vignette frame that closes in a little
    const b = Math.min(60, t - 7.0) * 5;
    c.globalAlpha = 0.82; c.fillStyle = '#06050a';
    c.fillRect(0, 0, W, b); c.fillRect(0, H - b - 40, W, b + 40);
    c.globalAlpha = 1;
  }
}

function scenePrologueTerrace(c, W, H, t, k, o) {
  // the view from the terrace over the balustrade: the moonlit village below
  skyBands(c, W, H, ['#04060f', '#070c1c', '#0b1328', '#0f1b36', '#152645']);
  stars(c, W, H, t, 80, 31, H * 0.5);
  moon(c, 290, 34, 13);
  mountains(c, W, H * 0.52, '#0a1020', 15, 26, 16);
  R(c, 0, H * 0.52, W, H * 0.48, '#0a1220');
  // village roofs down in the valley
  R(c, 0, H * 0.60, W, H * 0.4, '#0c1524');
  const rnd = mulberry32(51);
  for (let i = 0; i < 11; i++) {
    const x = 20 + i * 34 + rnd() * 10, y = H * 0.66 + (i % 3) * 5 + rnd() * 3;
    drawHouse(c, x, y, 0.66, { t, lit: true });
  }
  // the winding road to the palace
  c.fillStyle = '#2a2a38';
  for (let i = 0; i < 16; i++) R(c, W * 0.55 + Math.sin(i * 0.5) * 30 + i * 3, H * 0.71 + i * 3.4, 5 + i * 0.6, 3, '#2a2a38');
  // the balustrade in the foreground
  R(c, 0, H * 0.80, W, 7, '#3a2c24');
  R(c, 0, H * 0.80, W, 2, '#5a4634');
  for (let i = 0; i < 16; i++) {
    const bx = 8 + i * 24.5;
    R(c, bx, H * 0.835, 10, 26, '#2c211c');
    R(c, bx, H * 0.835, 4, 26, '#443228');
    ellipse(c, bx + 5, H * 0.835, 6, 3, '#3a2c24');
  }
  R(c, 0, H * 0.955, W, 12, '#1c1512');
  // the mage's cloaked shoulder at the corner, watching
  drawMage(c, 54, H * 0.93, 1.5, o.element || 'fire', t);
  // rising embers from the village chimneys
  const rnd2 = mulberry32(13);
  for (let i = 0; i < 16; i++) {
    const ph = (t * 0.18 + rnd2()) % 1;
    c.globalAlpha = 0.55 * (1 - ph);
    px(c, 30 + rnd2() * (W - 60), H * 0.72 - ph * H * 0.3 + Math.sin(ph * 8 + i) * 3, C.torch);
  }
  c.globalAlpha = 1;
}

function drawThrone(c, cx, baseY, s, t) {
  // the marble-and-gold throne with crimson velvet and a sunburst crest
  const w = 52 * s, h = 96 * s;
  halo(c, cx, baseY - h * 0.5, 74 * s, '#ffb65a', 3, 0.10);
  // steps dais already drawn under; backrest
  R(c, cx - w * 0.42, baseY - h, w * 0.84, h * 0.92, C.marble2);
  R(c, cx - w * 0.42, baseY - h, w * 0.84, 4 * s, C.gold);
  // crimson velvet panel
  R(c, cx - w * 0.32, baseY - h * 0.84, w * 0.64, h * 0.68, C.crimson);
  R(c, cx - w * 0.32, baseY - h * 0.84, w * 0.64, 3 * s, C.crimsonHi);
  // gold posts + crest ring
  for (const side of [-1, 1]) {
    R(c, cx + side * w * 0.42 - 2.5 * s, baseY - h * 1.02, 5 * s, h * 1.0, C.goldDark);
    R(c, cx + side * w * 0.42 - 2.5 * s, baseY - h * 1.02, 2 * s, h * 1.0, C.gold);
    disc(c, cx + side * w * 0.42, baseY - h * 1.02, 4.5 * s, C.gold);
    disc(c, cx + side * w * 0.42, baseY - h * 1.02, 2.2 * s, C.goldHi);
    // arm rests
    R(c, cx + side * w * 0.40 - 5 * s, baseY - h * 0.44, 10 * s, 5 * s, C.marble);
  }
  ring(c, cx, baseY - h * 1.06, 13 * s, C.gold, 0, 0, 2);
  ring(c, cx, baseY - h * 1.06, 9 * s, C.goldHi, 0, 0, 1);
  disc(c, cx, baseY - h * 1.06, 3.4 * s, C.goldHi);
  // seat cushion + front apron
  R(c, cx - w * 0.5, baseY - 22 * s, w * 1.0, 22 * s, C.marble);
  R(c, cx - w * 0.44, baseY - 26 * s, w * 0.88, 8 * s, C.crimson);
  R(c, cx - w * 0.44, baseY - 19 * s, w * 0.88, 2 * s, C.crimsonHi);
  R(c, cx - w * 0.5, baseY - 4 * s, w * 1.0, 4 * s, C.goldDark);
  // sunburst behind the crown
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    R(c, cx + Math.cos(a) * 20 * s, baseY - h * 1.04 + Math.sin(a) * 20 * s, 2 * s, 2 * s, i % 2 ? C.gold : C.goldHi);
  }
}

function drawKing(c, x, seatY, s, t, o = {}) {
  // the king seated on the throne — scaled to the throne (s = 1 is ~44px tall)
  const H = 44 * s, W = 24 * s;
  const breathe = Math.sin(t * 0.9) * 0.4 * s;
  const speak = o.speak ? Math.abs(Math.sin(t * 6.5)) * 1.6 * s : 0;
  // robe skirt over the knees & down the steps
  for (let i = 0; i < 4; i++) {
    R(c, x - (8 + i * 1.5) * s, seatY - 16 * s + i * 7 * s, (16 + i * 0.8) * s, 8 * s, i < 2 ? C.robe : C.robeDark);
  }
  // torso
  R(c, x - 8 * s, seatY - 30 * s + breathe, 16 * s, 16 * s, C.robe);
  R(c, x - 8 * s, seatY - 30 * s + breathe, 4 * s, 16 * s, '#42589a');
  // gold trim / stole
  R(c, x - 2 * s, seatY - 30 * s + breathe, 4 * s, 16 * s, C.gold);
  R(c, x - 1 * s, seatY - 26 * s + breathe, 2 * s, 2 * s, C.crimsonHi);
  // shoulders and arms on the rests
  R(c, x - 10 * s, seatY - 31 * s + breathe, 4 * s, 9 * s, C.robeDark);
  R(c, x + 6 * s, seatY - 31 * s + breathe, 4 * s, 9 * s, C.robeDark);
  if (o.raise) {
    // the blessing arm lifting the ember (blessing cutscene)
    R(c, x - 14 * s, seatY - (36 + Math.sin(t * 2) * 1.5) * s, 5 * s, 12 * s, C.robe);
    R(c, x - 14.5 * s, seatY - (39 + Math.sin(t * 2) * 1.5) * s, 6 * s, 4 * s, C.skin);
    const el = o.element || 'fire';
    const elCol = { fire: '#ff8a2a', frost: '#8fd8ff', wind: '#9ff0a8', earth: '#d8a45c' }[el] || '#ff8a2a';
    const py = seatY - (48 + Math.sin(t * 3) * 2) * s;
    halo(c, x - 12 * s, py, 15 * s, elCol, 3, 0.32);
    disc(c, x - 12 * s, py, 4.5 * s, elCol); disc(c, x - 12 * s, py, 2 * s, '#fff6da');
  } else {
    R(c, x - 12 * s, seatY - 26 * s + breathe, 4 * s, 6 * s, C.skin);
    R(c, x + 8 * s, seatY - 26 * s + breathe, 4 * s, 6 * s, C.skin);
  }
  // head: old, gaunt, grey beard
  R(c, x - 5.5 * s, seatY - 44 * s + breathe, 11 * s, 12 * s, C.skin);
  R(c, x - 5.5 * s, seatY - 44 * s + breathe, 11 * s, 3 * s, C.hairGray);
  // beard
  R(c, x - 4.5 * s, seatY - 35 * s + breathe, 9 * s, 5 * s, C.beard);
  R(c, x - 3 * s, seatY - 30 * s + breathe, 6 * s, 3 * s, C.beard);
  R(c, x - 1 * s, seatY - 32 * s + breathe, 2 * s, 2 * s, '#a89f8f');
  // eyes (pale gold glint) + brow
  R(c, x - 3.6 * s, seatY - 40 * s + breathe, 2.4 * s, 1.4 * s, o.dark ? C.evilHot : '#f2d88a');
  R(c, x + 1.2 * s, seatY - 40 * s + breathe, 2.4 * s, 1.4 * s, o.dark ? C.evilHot : '#f2d88a');
  R(c, x - 4.2 * s, seatY - 42 * s + breathe, 3 * s, 1.2 * s, C.hairGray);
  R(c, x + 1.2 * s, seatY - 42 * s + breathe, 3 * s, 1.2 * s, C.hairGray);
  // mouth (speaking)
  R(c, x - 1.6 * s, seatY - 34.5 * s + breathe, 3.2 * s, (0.9 + speak * 0.5) * s, '#4a2620');
  // crown: slim gold band with points and a blue gem
  R(c, x - 6 * s, seatY - 48 * s + breathe, 12 * s, 3.4 * s, C.gold);
  R(c, x - 6 * s, seatY - 48 * s + breathe, 12 * s, 1 * s, C.goldHi);
  for (let i = 0; i < 5; i++) R(c, x - 5.4 * s + i * 2.5 * s, seatY - (51 - (i % 2) * 1.8) * s + breathe, 1.5 * s, 3.4 * s, C.goldHi);
  R(c, x - 1 * s, seatY - 46.8 * s + breathe, 2 * s, 2 * s, '#3f6fd0');
}

function drawGuard(c, x, baseY, s, t, i) {
  // royal guard with a tall halberd
  R(c, x - 0.8 * s, baseY - 40 * s, 1.6 * s, 40 * s, '#6b4a2c');
  R(c, x - 2.6 * s + 4 * s, baseY - 38 * s, 4 * s, 2 * s, '#b7bcc4');
  R(c, x + 2.2 * s, baseY - 42 * s, 1.4 * s, 5 * s, '#d7dce4');
  for (let j = 0; j < 4; j++) R(c, x - (5 + j * 0.8) * s, baseY - (28 - j * 7) * s, (10 + j * 1.6) * s, 8 * s, j < 2 ? '#cfc9b8' : '#b3ad9c');
  R(c, x - 3 * s, baseY - 36 * s, 6 * s, 8 * s, C.goldDark);
  R(c, x - 2.4 * s, baseY - 34 * s, 4.8 * s, 4.8 * s, C.skin);
  R(c, x - 2.8 * s, baseY - 36 * s, 5.6 * s, 2.6 * s, C.gold);
}

// 3. Prologue blessing: the king hands over the first flame.
function scenePrologueBlessing(c, W, H, t, k, o) {
  skyBands(c, W, H, ['#0a0910', '#120f1a', '#1a1626', '#221c2e']);
  R(c, 0, 0, W, H, '#241d2b');
  for (const sx of [0.1, 0.9]) {
    const wx = W * sx - 16, wy = 10, ww = 32, wh = 96;
    R(c, wx - 3, wy - 3, ww + 6, wh + 6, '#3a3242'); R(c, wx, wy, ww, wh, '#0b1226');
    moon(c, wx + ww * 0.5, wy + 22, 5);
    for (let i = 0; i < 5; i++) { const r3 = mulberry32(sx * 77 + i); px(c, wx + 2 + r3() * (ww - 4), wy + 2 + r3() * (wh - 8), C.star); }
  }
  // apse sunburst
  halo(c, W * 0.5, 92, 118, '#ffb65a', 3, 0.12);
  for (let i = 0; i < 16; i++) {
    const a = Math.PI + (i / 15) * Math.PI;
    R(c, W * 0.5 + Math.cos(a) * 74, 84 + Math.sin(a) * 74, 3, 3, i % 2 ? C.goldDark : C.gold);
  }
  drawThrone(c, W * 0.5, 178, 1.5, t);
  drawKing(c, W * 0.5, 164, 1.65, t, { raise: true, element: o.element || 'fire', speak: t < 2.6 });
  // the ember he gives: a bright mote drifting from his hand to the mage
  const ph = Math.min(1, Math.max(0, (t - 1.2) / 2.6));
  const mx = W * 0.5 - 20 + (W * 0.5 - 58) * ph * 0.6, my = 96 + 18 * ph - Math.sin(ph * Math.PI) * 34;
  const elCol = { fire: '#ff8a2a', frost: '#8fd8ff', wind: '#9ff0a8', earth: '#d8a45c' }[o.element || 'fire'] || '#ff8a2a';
  halo(c, mx, my, 16, elCol, 3, 0.34); disc(c, mx, my, 4, elCol); disc(c, mx, my, 2, '#fff6da');
  // the mage below, haloed in his element
  halo(c, 68, 178, 34, elCol, 3, 0.14);
  drawMage(c, 68, 196, 1.7, o.element || 'fire', t);
}

// 4. Prologue raid: the village burns under a blood-red sky while the apostles walk.
function scenePrologueRaid(c, W, H, t, k, o) {
  skyBands(c, W, H, ['#12060c', '#230810', '#3c0d14', '#5c1418', '#7a2218']);
  // blood-red sky wave + violet sigil
  skyWave(c, W * 0.5, 40, 108, t, C.evil, C.blood);
  // smoke over the moon
  disc(c, 300, 36, 12, '#f0c8a0'); c.globalAlpha = 0.6; disc(c, 305, 32, 10, '#3c0d14'); c.globalAlpha = 1;
  // the palace behind, lit and watching
  drawPalace(c, W * 0.62, H * 0.5, 0.86, t, { glow: 1 });
  // village ground + burning houses, collapsing over the scene clock
  R(c, 0, H * 0.56, W, H * 0.5, '#1a0f12');
  const falls = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const x = 26 + i * 45 + (i % 2) * 8, baseY = H * 0.70 + (i % 3) * 10;
    const start = 0.8 + i * 0.72;
    const burn = Math.min(1, Math.max(0, (t - 0.6 - (i % 3) * 0.15) / 1.2));
    const col = Math.min(1, Math.max(0, (t - start) / 2.2));
    drawHouse(c, x, baseY, 1.05, { t: t + i, burn: burn > 0 ? 0.5 + burn * 0.5 : 0, collapse: col, lit: col < 0.3 });
  }
  // rising smoke & ash across the sky
  const rnd = mulberry32(33);
  for (let i = 0; i < 40; i++) {
    const ph = (t * 0.22 + rnd()) % 1;
    c.globalAlpha = (1 - ph) * 0.55;
    R(c, rnd() * W, H * 0.7 - ph * H * 0.6, 2 + rnd() * 4, 2 + rnd() * 4, i % 3 ? C.ash : C.smoke2);
  }
  c.globalAlpha = 1;
  // violet fireballs falling from the sky on the roofs
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.7 + i * 0.21) % 1;
    const fx = 30 + i * 76 + Math.sin(ph * 7 + i) * 12, fy = 24 + ph * H * 0.56;
    if (ph < 0.86) fireball(c, fx, fy, 0.8, t, i % 2 ? C.evil : C.blood, i % 2 ? C.evilHot : C.bloodHot);
    else { halo(c, fx, H * 0.62, 16, C.evilHot, 3, 0.24); }
  }
  // apostles advancing in the foreground
  for (let i = 0; i < 4; i++) {
    const x = 42 + i * 98 + Math.sin(t * 1.3 + i) * 3;
    drawApostle(c, x, H * 1.02, 1.35, t, i);
  }
  // the dark magic circle under their feet
  darkCircle(c, W * 0.5, H * 0.93, 46, t, C.evil, C.evilHot, 1.2);
  // the mage facing them at the left
  drawMage(c, 40, H * 0.97, 1.45, o.element || 'fire', t, { run: false });
}

// 5. Stage 4 intro: out of the burning gate into the night forest.
function scenePrologueEscapeIntro(c, W, H, t, k, o) {
  sceneForestBackdrop(c, W, H, t, 0.55);
  // the burning palace seen through the trees behind
  drawPalace(c, W * 0.24, H * 0.70, 0.8, t, { glow: 0.9 });
  for (let i = 0; i < 3; i++) flame(c, W * 0.24 - 20 + i * 20, H * 0.55, 0.9, t, i + 2, C.fire0, C.torch, C.fire2);
  // violet sigil still hanging over the towers
  skyWave(c, W * 0.24, 46, 64, t, C.evil, C.blood);
  // the forest path leading right/forward
  R(c, 0, H * 0.74, W, H * 0.3, '#070d0c');
  c.fillStyle = C.road;
  for (let y = H * 0.76; y < H; y += 2) {
    const kk = (y - H * 0.76) / (H * 0.24), w = 6 + kk * 120;
    c.fillRect(Math.round(W * 0.60 - w / 2 + Math.sin((y - H * 0.76) * 0.06) * 16), Math.round(y), Math.round(w), 2);
  }
  // dense trees either side (foreground)
  for (let i = 0; i < 7; i++) drawTree(c, 10 + i * 22, H * 0.86 + (i % 2) * 12, 1.1 + (i % 3) * 0.2, t, i + 3, { h: 48, w: 24 });
  for (let i = 0; i < 7; i++) drawTree(c, W - 14 - i * 22, H * 0.88 + (i % 2) * 10, 1.15 + (i % 3) * 0.2, t, i + 11, { h: 48, w: 24 });
  // the mage running into the trees
  drawMage(c, W * 0.60 + Math.sin(t * 0.8) * 6, H * 0.94, 1.3, o.element || 'fire', t, { run: true });
  // embers blown after him
  const rnd = mulberry32(61);
  for (let i = 0; i < 26; i++) {
    const ph = (t * 0.3 + rnd()) % 1;
    c.globalAlpha = 0.65 * (1 - ph);
    px(c, 40 + rnd() * W * 0.5 + ph * 50, H * 0.8 - ph * H * 0.5, i % 3 ? C.fire0 : C.evilHot);
  }
  c.globalAlpha = 1;
}

function sceneForestBackdrop(c, W, H, t, dark = 1) {
  skyBands(c, W, H, ['#02050c', '#040914', '#071020', '#0a172c', '#0d1e38']);
  stars(c, W, H, t, 90, 23, H * 0.55);
  moon(c, W * 0.82, 30, 11);
  mountains(c, W, H * 0.58, '#070c18', 17, 22, 16);
  R(c, 0, H * 0.58, W, H * 0.5, '#050b0a');
  const rnd = mulberry32(43);
  for (let i = 0; i < 24; i++) drawTree(c, (i / 23) * W + (rnd() - 0.5) * 10, H * 0.66 + rnd() * 6, 0.55 + rnd() * 0.25, t, i + 1, { h: 44, w: 20 });
  R(c, 0, H * 0.66, W, H * 0.4, '#040908');
}

// 6. Stage 4 arrival: the glowing point at the end of the forest path,
// then the journey begins (the party steps into the light).
function scenePrologueEscape(c, W, H, t, k, o) {
  sceneForestBackdrop(c, W, H, t);
  // the glowing point: a pillar of gold-white light on a mossy rise
  const gx = W * 0.56, gy = H * 0.80;
  const pulse = 0.8 + 0.2 * Math.sin(t * 2.4);
  halo(c, gx, gy - 40, 70 * pulse, C.glow, 3, 0.16);
  // ground ring
  ellipse(c, gx, gy, 30 * pulse, 8, '#ffe9a066');
  ring(c, gx, gy, 30, C.glowHot, t * 0.6, 0, 2);
  ring(c, gx, gy, 20, C.glow, -t * 0.8, 4, 1);
  // pillar: tapering column of light
  for (let i = 0; i < 30; i++) {
    const yy = gy - 8 - i * 4.6, w = (26 - i * 0.72) * pulse;
    c.globalAlpha = 0.30 + 0.35 * (1 - i / 30);
    R(c, gx - w / 2, yy, w, 5, i % 3 === 0 ? C.glowHot : C.glow);
  }
  c.globalAlpha = 0.85; R(c, gx - 5, gy - 120, 10, 116, C.glowHot); c.globalAlpha = 1;
  // rising motes of light
  const rnd = mulberry32(71);
  for (let i = 0; i < 30; i++) {
    const ph = (t * 0.35 + rnd()) % 1;
    c.globalAlpha = 0.9 * (1 - ph);
    px(c, gx + (rnd() - 0.5) * 44 + Math.sin(ph * 9 + i) * 5, gy - ph * 120, i % 3 ? C.glowHot : C.cyan);
  }
  c.globalAlpha = 1;
  // path from the bottom centre to the light
  c.fillStyle = C.road;
  for (let y = H * 0.78; y < H; y += 2) {
    const kk = (y - H * 0.78) / (H * 0.22), w = 12 + kk * 96;
    c.fillRect(Math.round(W * 0.5 - w / 2 + Math.sin((y - H * 0.78) * 0.05) * 12 + (1 - kk) * (gx - W * 0.5)), Math.round(y), Math.round(w), 2);
  }
  // dense forest walls satisfying "surrounded by countless trees"
  for (let i = 0; i < 6; i++) drawTree(c, 8 + i * 20, H * 0.90 + (i % 2) * 12, 1.15 + (i % 3) * 0.18, t, i + 21, { h: 50, w: 24 });
  for (let i = 0; i < 5; i++) drawTree(c, W - 10 - i * 20, H * 0.90 + (i % 2) * 10, 1.1 + (i % 3) * 0.18, t, i + 31, { h: 50, w: 24 });
  // the mage walks toward the light (t 0..3.5) and steps into it
  const walk = Math.min(1, Math.max(0, (t - 0.4) / 3.4));
  const mx = W * 0.34 + (gx - W * 0.34) * walk * 0.86;
  const my = H * 0.93 + (gy - H * 0.93) * walk * 0.8;
  const scale = 1.3 - walk * 0.55;
  if (walk < 0.94) drawMage(c, mx, my, scale, o.element || 'fire', t, { run: walk < 0.86 });
  // the gate of light flares as he arrives
  if (t > 3.6) {
    const f = Math.min(1, (t - 3.6) / 1.4);
    c.globalAlpha = f * 0.85; R(c, 0, 0, W, H, C.glowHot); c.globalAlpha = 1;
    if (f > 0.25) {
      c.globalAlpha = Math.min(0.9, (f - 0.25) * 1.4);
      R(c, 0, 0, W, H, '#fffdf4');
      c.globalAlpha = 1;
    }
  }
}

// 7. Discovery: procedural pixel landscape card for a landmark.
const DISCOVERY_KIND = {
  lake: 'water', mill: 'water', pavilion: 'water', village: 'town', jangdok: 'town', stonewall: 'town',
  willow: 'town', charcoal: 'town', highland: 'hill', downs: 'hill', lookout: 'hill', southgate: 'road', palaceFork: 'road', windFork: 'road', southFork: 'road', rimFork: 'road',
  altar: 'altar', glade: 'forest', tower: 'ruin', arch: 'ruin', cave: 'cave', crystalcave: 'cave',
  dunes: 'desert', canyon: 'desert', oasis: 'desert', pass: 'snow', sansindang: 'snow', frostTrail: 'snow',
  groveTrail: 'forest', glowgrove: 'grove', worldtree: 'greattree', shrine: 'shrine', estate: 'estate', camp: 'camp',
};
function sceneDiscovery(c, W, H, t, k, o) {
  const raw = o.kind || o.id || 'hill';
  const kind = DISCOVERY_KIND[raw] || raw;
  const day = o.night ? 0 : 1;
  if (day) skyBands(c, W, H, ['#2b4a7a', '#3a5f92', '#4f7aa8', '#6b96ba', '#8fb4c8', '#c9d6c8']);
  else skyBands(c, W, H, ['#04060f', '#070c1c', '#0b1328', '#0f1b36', '#152645']);
  if (!day) stars(c, W, H, t, 60, 9, H * 0.5);
  // sun / moon
  if (day) { halo(c, W * 0.76, 42, 44, '#ffe9b0', 3, 0.18); disc(c, W * 0.76, 42, 12, '#fff4c8'); }
  else moon(c, W * 0.76, 38, 11);
  // the land pans slowly with the clock (parallax)
  const pan = (k - 0.5) * 26;
  // far mountains
  mountains(c, W, H * 0.68, day ? '#54708f' : '#0b1224', 12, 30, 16);
  // mid ground
  const mid = day ? '#3f6a4a' : '#0e1e2e';
  R(c, 0, H * 0.68, W, H * 0.34, mid);
  R(c, 0, H * 0.74, W, H * 0.3, day ? '#335a3f' : '#0a1826');
  if (kind === 'water') {
    R(c, 60 + pan * 0.4, H * 0.68, W * 0.64, H * 0.18, day ? '#4d84a8' : '#102a48');
    for (let i = 0; i < 14; i++) R(c, 70 + pan * 0.4 + ((i * 37 + t * 14) % (W * 0.6)), H * 0.70 + (i % 6) * 5, 10 + (i % 3) * 6, 1, day ? '#bcd9e8' : '#9fc2ff');
    // pavilion / mill silhouette on the bank
    if (o.id === 'pavilion') { R(c, W * 0.68, H * 0.62, 44, 16, day ? '#a23a2e' : '#3a1620'); R(c, W * 0.68 - 4, H * 0.585, 52, 5, '#2c1e16'); for (const q of [0, 1, 2, 3]) R(c, W * 0.68 + 6 + q * 10, H * 0.63, 4, 16, '#2c1e16'); }
    else if (o.id === 'mill') { R(c, W * 0.64, H * 0.54, 26, 30, day ? '#8a6a4a' : '#2a1e18'); for (let i = 0; i < 4; i++) { const a = t * 0.8 + i * Math.PI / 2; R(c, W * 0.64 + 13 + Math.cos(a) * 12, H * 0.56 + Math.sin(a) * 12, 12, 2, '#c9b38a'); } }
  } else if (kind === 'altar') {
    R(c, W * 0.42, H * 0.60, 120, 12, day ? '#8a8272' : '#26304a');
    for (const dx of [-44, 0, 44]) {
      R(c, W * 0.5 + dx * 1.2 - 7, H * 0.42, 14, H * 0.20, day ? '#9a9280' : '#2a344e');
      halo(c, W * 0.5 + dx * 1.2, H * 0.41, 14, C.cyan, 3, 0.3);
      disc(c, W * 0.5 + dx * 1.2, H * 0.41, 3.4, C.cyan);
    }
  } else if (kind === 'forest' || kind === 'grove') {
    for (let i = 0; i < 9; i++) drawTree(c, 20 + i * 42 + pan * 0.2, H * 0.86 + (i % 2) * 8, 1.2 + (i % 3) * 0.25, t, i + 2, { h: 48, w: 24 });
    if (kind === 'grove') for (let i = 0; i < 10; i++) { const x = 24 + i * 38; halo(c, x, H * 0.80, 12, '#7ff0d0', 2, 0.3); R(c, x - 3, H * 0.80, 6, 4, '#bffbe8'); }
  } else if (kind === 'greattree') {
    for (let i = 0; i < 12; i++) R(c, W * 0.5 - 36 + i * 3 + (i - 6) * 1, H * 0.28 + Math.abs(i - 6) * 2, 8, H * 0.6, i < 6 ? '#4a3524' : '#3a2a1c');
    ellipse(c, W * 0.5, H * 0.30, 120, 56, day ? '#2f6a48' : '#153b2c');
    ellipse(c, W * 0.44, H * 0.25, 70, 32, day ? '#3f8558' : '#1d4d36');
    halo(c, W * 0.5, H * 0.3, 90, '#bff5a0', 3, 0.10);
  } else if (kind === 'ruin') {
    R(c, W * 0.5 - 26, H * 0.34, 52, H * 0.40, day ? '#7c786a' : '#232b40');
    for (let i = 0; i < 4; i++) R(c, W * 0.5 - 34 + i * 18, H * 0.30, 10, H * 0.06 + (i % 2) * 8, day ? '#8a8576' : '#2a334a');
    R(c, W * 0.5 - 7, H * 0.56, 14, H * 0.18, day ? '#3a3a32' : '#0a1020');
  } else if (kind === 'cave') {
    for (let i = 0; i < 24; i++) { const w = 26 + i * 3.2; R(c, W * 0.5 - w / 2, H * 0.52 - i * 4.2, w, 5, i % 2 ? '#20242e' : '#181c26'); }
    R(c, W * 0.5 - 30, H * 0.52, 60, H * 0.28, '#05070c');
    for (let i = 0; i < 6; i++) { const x = W * 0.5 - 22 + i * 9; halo(c, x, H * 0.66 + (i % 2) * 12, 10, '#a06dff', 2, 0.3); R(c, x - 2, H * 0.62 + (i % 2) * 12, 4, 8, '#e0b8ff'); }
  } else if (kind === 'desert') {
    for (let i = 0; i < 4; i++) { ellipse(c, W * 0.2 + i * 90 + pan * 0.3, H * 0.82 + (i % 2) * 8, 80, 20, day ? i % 2 ? '#c9a55a' : '#d8b46a' : '#2a2238'); }
    if (o.id === 'oasis') { ellipse(c, W * 0.55, H * 0.80, 40, 8, '#3f86a8'); for (let i = 0; i < 3; i++) { R(c, W * 0.42 + i * 18, H * 0.56, 5, 34, '#4a3524'); ellipse(c, W * 0.42 + i * 18 + 2, H * 0.54, 16, 6, '#2f7a4a'); } }
    disc(c, W * 0.78, 42, 13, day ? '#ffe8a8' : '#9fb6e8');
  } else if (kind === 'snow' || kind === 'shrine') {
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 7; j++) R(c, W * (0.2 + i * 0.3) - (7 - j) * 8 + (j - 3.5) * 4, H * 0.68 - j * 14, (7 - j) * 16, 15, j % 2 ? '#cfd8e8' : '#e8eef8'); }
    if (kind === 'shrine') { R(c, W * 0.5 - 20, H * 0.52, 40, 34, '#5a3a2a'); R(c, W * 0.5 - 28, H * 0.46, 56, 8, '#2e1c14'); halo(c, W * 0.5, H * 0.56, 16, C.glow, 2, 0.3); }
  } else if (kind === 'estate') {
    ellipse(c, W * 0.5, H * 0.84, 110, 24, day ? '#4a7a52' : '#122a24');
    ring(c, W * 0.5, H * 0.85, 46, C.cyan, t * 0.4, 4, 2);
    halo(c, W * 0.5, H * 0.80, 40, C.cyan, 3, 0.2);
    for (let i = 0; i < 4; i++) R(c, W * 0.5 - 30 + i * 18, H * 0.68, 10, 20, '#5a4632');
  } else if (kind === 'camp') {
    R(c, 0, H * 0.78, W, H * 0.28, day ? '#3a5a40' : '#0c1a20');
    for (let i = 0; i < 2; i++) { const tx = W * 0.36 + i * 110; for (let j = 0; j < 5; j++) R(c, tx - (24 - j * 5), H * 0.74 - j * 6, (48 - j * 10), 6, j % 2 ? '#5a5040' : '#7a6a54'); }
    flame(c, W * 0.5, H * 0.86, 1.6, t, 1);
  } else if (kind === 'town') {
    R(c, 0, H * 0.76, W, H * 0.28, day ? '#3a5a40' : '#0f1e26');
    for (let i = 0; i < 6; i++) drawHouse(c, 40 + i * 62 + pan * 0.2, H * 0.84 + (i % 2) * 6, 0.9, { t, lit: !day || i % 2 === 0 });
  } else if (kind === 'road') {
    R(c, 0, H * 0.72, W, H * 0.34, day ? '#3a5a40' : '#0c1a20');
    c.fillStyle = day ? '#b09a7a' : '#2a2c40';
    for (let y = H * 0.72; y < H; y += 2) { const kk = (y - H * 0.72) / (H * 0.3), w = 8 + kk * 76; c.fillRect(Math.round(W * 0.5 - w / 2 + Math.sin(y * 0.05) * 20), Math.round(y), Math.round(w), 2); }
    for (let i = 0; i < 3; i++) drawTree(c, 50 + i * 44, H * 0.82, 1.1, t, i + 5, { h: 46, w: 22 });
  } else {
    // hill with a lone tree or stones
    for (let i = 0; i < 2; i++) ellipse(c, W * 0.5 + (i ? 70 : -60) + pan, H * 0.84, 90, 18, day ? '#3f6a4a' : '#0e1e2e');
    for (let i = 0; i < 3; i++) drawTree(c, W * 0.36 + i * 48, H * 0.84, 1.1 + (i % 2) * 0.3, t, i + 8, { h: 48, w: 24 });
    R(c, W * 0.66, H * 0.70, 18, 22, day ? '#8a8576' : '#26304a');
  }
  // drifting motes / birds
  for (let i = 0; i < 12; i++) {
    const ph = (t * 0.2 + i * 0.083) % 1;
    c.globalAlpha = 0.55 * Math.sin(ph * Math.PI);
    px(c, ((i * 47 + t * 12) % W), H * 0.30 + Math.sin(t + i) * 10, day ? '#ffffff' : C.star);
  }
  c.globalAlpha = 1;
}

// 8. Glide unlock: the wind altar, the seal breaks, the aether wings open.
function sceneGlideUnlock(c, W, H, t, k, o) {
  skyBands(c, W, H, ['#060b1e', '#0a1330', '#10204a', '#183366', '#2a4c80']);
  stars(c, W, H, t, 70, 15, H * 0.55);
  moon(c, W * 0.2, 34, 10);
  mountains(c, W, H * 0.70, '#0a1226', 21, 30, 16);
  R(c, 0, H * 0.70, W, H * 0.34, '#0c1626');
  // the altar platform and rune pillars
  ellipse(c, W * 0.5, H * 0.82, 92, 18, '#20304a');
  ellipse(c, W * 0.5, H * 0.80, 80, 14, '#2a3e5c');
  ring(c, W * 0.5, H * 0.82, 56, C.cyan, t * 0.5, 0, 2);
  ring(c, W * 0.5, H * 0.82, 40, C.glow, -t * 0.7, 4, 1);
  for (const dx of [-70, 70]) {
    R(c, W * 0.5 + dx - 6, H * 0.50, 12, 66, '#2a364e');
    halo(c, W * 0.5 + dx, H * 0.49, 14, C.cyan, 3, 0.3);
    disc(c, W * 0.5 + dx, H * 0.49, 3.4, C.cyan);
  }
  // wind streams swirling up
  for (let i = 0; i < 5; i++) {
    const ph = (t * 0.5 + i * 0.2) % 1;
    const r = 34 + ph * 70;
    c.globalAlpha = 0.6 * (1 - ph);
    ring(c, W * 0.5, H * 0.70 - ph * 60, r, C.cyan, t * 0.8 + i, 3, 1);
  }
  c.globalAlpha = 1;
  // the mage at the centre, wings unfurling (0..1 over the scene)
  const open = Math.min(1, Math.max(0, (t - 0.6) / 2.2));
  const cx = W * 0.5, cy = H * 0.80;
  halo(c, cx, cy - 30, 18 + open * 26, C.cyan, 3, 0.24);
  // wings (pixel feathers) spreading behind
  for (const side of [-1, 1]) {
    for (let f = 0; f < 6; f++) {
      const a = (-0.5 + f * 0.16) * (0.35 + 0.65 * open);
      const len = (26 + open * 44) * (1 - f * 0.08);
      for (let rr = 6; rr < len; rr += 2) {
        R(c, cx + side * (8 + Math.cos(a) * rr), cy - 34 + Math.sin(a) * rr - rr * 0.15, 3, 2, f % 2 ? C.cyan : '#e6fbff');
      }
    }
  }
  drawMage(c, cx, cy, 2.0, 'wind', t);
  // sparkles
  const rnd = mulberry32(19);
  for (let i = 0; i < 24; i++) {
    const ph = (t * 0.4 + rnd()) % 1;
    c.globalAlpha = 0.8 * (1 - ph);
    px(c, cx + (rnd() - 0.5) * 130, cy - 20 - ph * 80, i % 2 ? C.cyan : C.glowHot);
  }
  c.globalAlpha = 1;
}

// 9. Boss intro / phase 2 / defeat — silhouettes keyed by the boss visual.
const BOSS_PAL = {
  frost: ['#8fd8ff', '#2b5d8c', '#0b1626'], fire: ['#ff9a3c', '#8a2a1a', '#1c0a0a'],
  sand: ['#ffd27a', '#8a5a22', '#241606'], forest: ['#8ff0a8', '#1f5a3a', '#06160e'],
  cave: ['#c08cff', '#4a2a7a', '#0e0820'], final: ['#ff6ad8', '#7a1a5a', '#180414'],
  frost2: ['#8fd8ff', '#2b5d8c', '#0b1626'], sand2: ['#ffd27a', '#8a5a22', '#241606'],
};
function bossPal(v) {
  if (BOSS_PAL[v]) return BOSS_PAL[v];
  if (v && BOSS_PAL[v.replace('boss', '')]) return BOSS_PAL[v.replace('boss', '')];
  return BOSS_PAL.final;
}
function sceneBossIntro(c, W, H, t, k, o) {
  const [hi, mid, deep] = bossPal(o.visual || o.id || 'final');
  skyBands(c, W, H, [deep, '#12061a', '#1d0a26', '#2a0f30', deep]);
  stars(c, W, H, t, 40, 8, H * 0.45, 0.7);
  // blood/violet moon behind
  halo(c, W * 0.5, 70, 70, hi, 3, 0.18);
  disc(c, W * 0.5, 70, 30, mid); disc(c, W * 0.5, 70, 20, hi);
  // arena floor
  R(c, 0, H * 0.76, W, H * 0.3, '#0a0a12');
  for (let i = 0; i < 20; i++) R(c, i * 22 - 6, H * 0.78 + (i % 3) * 3, 16, 3, '#1a1a28');
  // rune ring on the floor
  ring(c, W * 0.5, H * 0.86, 96, hi, t * 0.5, 4, 2);
  ring(c, W * 0.5, H * 0.86, 70, mid, -t * 0.7, 0, 2);
  // the boss: a towering horned silhouette with burning eyes and horns
  const bx = W * 0.5, by = H * 0.84;
  const rise = Math.min(1, 0.75 + k * 0.25);
  halo(c, bx, H * 0.55, 90 * rise, hi, 3, 0.14);
  // body mass
  ellipse(c, bx, by - 44 * rise, 44 * rise, 54 * rise, deep);
  ellipse(c, bx, by - 70 * rise, 30 * rise, 30 * rise, mid);
  // horns
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) R(c, bx + side * (18 + i * 2.4) * rise, by - (92 + i * 3.0 + (i * i) * 0.12) * rise, 6 - i * 0.4, 5, i % 2 ? mid : hi);
  }
  // shoulders / arms reaching out
  for (const side of [-1, 1]) ellipse(c, bx + side * 48 * rise, by - 44 * rise, 16 * rise, 26 * rise, deep);
  // eyes: two blazing slits
  const blink = (Math.floor(t * 1.3) % 5 === 0 && (t * 3) % 1 < 0.15) ? 0.2 : 1;
  for (const side of [-1, 1]) {
    halo(c, bx + side * 10, by - 74 * rise, 12, hi, 2, 0.4);
    R(c, bx + side * 10 - 5, by - 76 * rise, 10, (3 * blink + 1) * rise, '#ffffff');
    R(c, bx + side * 10 - 3, by - 75 * rise, 6, (2 * blink + 1) * rise, hi);
  }
  // jaws with teeth
  R(c, bx - 13, by - 60 * rise, 26, 5 * rise, '#050308');
  for (let i = 0; i < 6; i++) R(c, bx - 12 + i * 4.4, by - 57 * rise, 2, 4, '#e8e2d0');
  // floating embers / shards
  const rnd = mulberry32(27);
  for (let i = 0; i < 26; i++) {
    const ph = (t * 0.3 + rnd()) % 1;
    c.globalAlpha = 0.8 * (1 - ph);
    R(c, bx + (rnd() - 0.5) * 160, by - 20 - ph * 120, 2, 2, i % 3 ? hi : '#ffffff');
  }
  c.globalAlpha = 1;
  // the mage small in the foreground facing it
  drawMage(c, W * 0.22, H * 0.97, 1.5, o.element || 'fire', t);
}

function sceneBossPhase2(c, W, H, t, k, o) {
  // the final warden's second phase: wings of embers and a crimson sigil
  skyBands(c, W, H, ['#12030f', '#26061c', '#3c0a24', '#5a1030', '#1a0212']);
  skyWave(c, W * 0.5, 64, 120, t, '#ff6ad8', '#ff9a3c');
  R(c, 0, H * 0.78, W, H * 0.3, '#0c0810');
  ring(c, W * 0.5, H * 0.87, 100, '#ff6ad8', t * 0.4, 3, 2);
  ring(c, W * 0.5, H * 0.87, 74, '#ff9a3c', -t * 0.6, 0, 2);
  const bx = W * 0.5, by = H * 0.86;
  halo(c, bx, H * 0.55, 100, '#ff6ad8', 3, 0.16);
  // ember wings
  for (const side of [-1, 1]) {
    for (let f = 0; f < 9; f++) {
      const a = -0.75 + f * 0.16;
      const len = 60 + (f % 2) * 26 + Math.sin(t * 3 + f) * 6;
      for (let rr = 12; rr < len; rr += 2.4) {
        R(c, bx + side * (14 + Math.cos(a) * rr), by - 62 + Math.sin(a) * rr * 0.72, 4, 3, f % 2 ? '#ff9a3c' : '#ff6ad8');
      }
    }
  }
  ellipse(c, bx, by - 48, 40, 52, '#1c0418');
  ellipse(c, bx, by - 74, 28, 28, '#4a0a34');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) R(c, bx + side * (16 + i * 2.2), by - (94 + i * 2.6) * 1, 5, 5, i % 2 ? '#ff6ad8' : '#ffd2f4');
  }
  for (const side of [-1, 1]) {
    halo(c, bx + side * 10, by - 78, 14, '#ff6ad8', 2, 0.4);
    R(c, bx + side * 10 - 5, by - 80, 10, 5, '#ffffff');
    R(c, bx + side * 10 - 3, by - 79, 6, 3, '#ff6ad8');
  }
  R(c, bx - 14, by - 60, 28, 6, '#08040c');
  for (let i = 0; i < 7; i++) R(c, bx - 13 + i * 4.2, by - 56, 2, 5, '#fff2e0');
  // the mage braced in the foreground
  drawMage(c, W * 0.18, H * 0.98, 1.6, o.element || 'fire', t);
  const rnd = mulberry32(37);
  for (let i = 0; i < 34; i++) {
    const ph = (t * 0.5 + rnd()) % 1;
    c.globalAlpha = 0.85 * (1 - ph);
    R(c, bx + (rnd() - 0.5) * 200, by - ph * 150, 2, 2, i % 2 ? '#ff6ad8' : '#ffb066');
  }
  c.globalAlpha = 1;
}

// ending: four beats after the final warden falls (ash → crown breaks → vow → dawn)
function sceneEnding(c, W, H, t, k, o) {
  const beat = t < 1.5 ? 0 : t < 2.7 ? 1 : t < 3.8 ? 2 : 3;
  if (beat === 0) {
    skyBands(c, W, H, ['#160812', '#2a0c18', '#3c1420', '#1a0c14']);
    // the warden dissolving into ash
    const fade = Math.min(1, t / 1.4);
    const rnd = mulberry32(47);
    for (let i = 0; i < 120; i++) {
      const a = rnd() * 6.28, r = rnd() * 70;
      const x = W * 0.5 + Math.cos(a) * r, y = H * 0.55 + Math.sin(a) * r * 0.8 - fade * 40 * rnd();
      c.globalAlpha = (1 - fade * 0.7) * (0.4 + 0.6 * rnd());
      R(c, x, y, 2 + rnd() * 2, 2 + rnd() * 2, i % 3 ? '#ff9a3c' : '#ffd9a0');
    }
    c.globalAlpha = 1;
    halo(c, W * 0.5, H * 0.55, 90 * (1 - fade * 0.4), '#ff8a4c', 3, 0.2);
  } else if (beat === 1) {
    skyBands(c, W, H, ['#0c0a1c', '#15122e', '#221c44', '#33265a']);
    stars(c, W, H, t, 60, 12, H * 0.5);
    // the broken crown falling
    const y = H * 0.35 + (t - 1.5) * 40;
    for (let i = 0; i < 5; i++) {
      const x = W * 0.5 + (i - 2) * 16 + (i - 2) * (t - 1.5) * 14, yy = y - Math.abs(i - 2) * 3 + i * i * 2;
      R(c, x - 6, yy, 12, 4, C.gold);
      R(c, x - 2, yy - 6, 4, 6, C.goldHi);
    }
    halo(c, W * 0.5, H * 0.62, 90, '#ffd27a', 3, 0.14);
    R(c, 0, H * 0.76, W, H * 0.3, '#0a0a16');
  } else if (beat === 2) {
    skyBands(c, W, H, ['#1a1230', '#2e1e48', '#4a2c58', '#7a3e58', '#b85c4a']);
    // the last keeper on a hill, embers rising
    halo(c, W * 0.5, H * 0.62, 110, '#ffb066', 3, 0.16);
    ellipse(c, W * 0.5, H * 0.86, 130, 26, '#1c1420');
    drawMage(c, W * 0.5, H * 0.86, 2.4, o.element || 'fire', t);
    const rnd = mulberry32(53);
    for (let i = 0; i < 30; i++) {
      const ph = (t * 0.5 + rnd()) % 1;
      c.globalAlpha = 0.9 * (1 - ph);
      px(c, W * 0.5 + (rnd() - 0.5) * 160, H * 0.84 - ph * 130, i % 2 ? '#ffb066' : '#ffe2a0');
    }
    c.globalAlpha = 1;
  } else {
    // dawn over the ashen continent
    skyBands(c, W, H, ['#243a6a', '#4a5e92', '#9a7ea0', '#e09a72', '#ffd08a', '#ffe9b8']);
    halo(c, W * 0.5, H * 0.66, 120, '#ffe9b8', 3, 0.22);
    disc(c, W * 0.5, H * 0.66, 26, '#fff4d0');
    mountains(c, W, H * 0.74, '#3a3552', 29, 26, 16);
    R(c, 0, H * 0.74, W, H * 0.3, '#242238');
    ellipse(c, W * 0.5, H * 0.88, 140, 24, '#2c2a44');
    drawMage(c, W * 0.5, H * 0.86, 2.0, o.element || 'fire', t);
    const rnd = mulberry32(59);
    for (let i = 0; i < 22; i++) { const ph = (t * 0.2 + rnd()) % 1; c.globalAlpha = 0.7 * (1 - ph); px(c, rnd() * W, H * 0.7 - ph * 120 + Math.sin(t + i) * 6, '#fff4d0'); }
    c.globalAlpha = 1;
  }
}

function sceneBossDefeat(c, W, H, t, k, o) {
  const [hi, mid, deep] = bossPal(o.visual || 'final');
  if (o.isFinal) { sceneEnding(c, W, H, t, k, o); return; }
  skyBands(c, W, H, [deep, '#100a1c', '#1c1030', '#241438']);
  stars(c, W, H, t, 40, 14, H * 0.5);
  R(c, 0, H * 0.78, W, H * 0.3, '#0a0a12');
  halo(c, W * 0.5, H * 0.62, 96, '#ffe2a0', 3, 0.18);
  // the fallen boss collapsing into motes of light
  const fade = Math.min(1, t / 2.4);
  const bx = W * 0.5, by = H * 0.84;
  c.globalAlpha = 1 - fade * 0.75;
  ellipse(c, bx, by - 30 - fade * 14, 40 * (1 - fade * 0.2), 42 * (1 - fade * 0.3), deep);
  ellipse(c, bx, by - 58 - fade * 10, 26, 26, mid);
  c.globalAlpha = 1;
  const rnd = mulberry32(67);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * 6.28, r = rnd() * 80;
    const ph = (t * 0.55 + rnd()) % 1;
    c.globalAlpha = (1 - ph) * 0.9;
    R(c, bx + Math.cos(a) * r * (0.5 + ph), by - 30 - ph * 120 + Math.sin(a) * r * 0.4, 2, 2, i % 3 ? '#ffe2a0' : hi);
  }
  c.globalAlpha = 1;
  drawMage(c, W * 0.24, H * 0.97, 1.7, o.element || 'fire', t);
}

// short moment card (inn morning / camp rest / vow)
function sceneMoment(c, W, H, t, k, o) {
  skyBands(c, W, H, ['#0a0d1c', '#12182e', '#1c2542', '#28345a', '#3a4068']);
  stars(c, W, H, t, 50, 18, H * 0.5);
  R(c, 0, H * 0.78, W, H * 0.3, '#0a1018');
  ellipse(c, W * 0.5, H * 0.82, 120, 20, '#121c28');
  // a small tent and a camp fire
  for (let j = 0; j < 5; j++) R(c, W * 0.36 - (26 - j * 5), H * 0.78 - j * 7, (52 - j * 10), 7, j % 2 ? '#4a4034' : '#6a5c48');
  R(c, W * 0.36 - 4, H * 0.78, 8, 18, '#0c0a10');
  flame(c, W * 0.56, H * 0.88, 2.0, t, 3);
  // logs around the fire
  R(c, W * 0.56 - 20, H * 0.89, 40, 4, '#3a2a1c');
  drawMage(c, W * 0.46, H * 0.92, 1.5, o.element || 'fire', t);
  const rnd = mulberry32(81);
  for (let i = 0; i < 18; i++) {
    const ph = (t * 0.3 + rnd()) % 1;
    c.globalAlpha = 0.8 * (1 - ph);
    px(c, W * 0.56 + (rnd() - 0.5) * 60, H * 0.82 - ph * 90, i % 2 ? '#ffb066' : '#ffe2a0');
  }
  c.globalAlpha = 1;
}

// title wake: the mage seated by the fire, the ember eyes opening
function sceneTitleWake(c, W, H, t, k, o) {
  R(c, 0, 0, W, H, '#05060c');
  // ember glow from the bottom
  halo(c, W * 0.5, H * 0.92, 120, '#ff8a2a', 3, 0.14 + 0.1 * k);
  // seated figure silhouette, face and two eyes lighting up over the clock
  const cx = W * 0.5, cy = H * 0.86;
  ellipse(c, cx, cy - 18, 34, 40, '#0c0e1a');
  ellipse(c, cx, cy - 74, 30, 30, '#10121e');
  ellipse(c, cx - 10, cy - 54, 10, 26, '#0e101c');
  // embers floating
  const rnd = mulberry32(91);
  for (let i = 0; i < 26; i++) {
    const ph = (t * 0.25 + rnd()) % 1;
    c.globalAlpha = 0.7 * (1 - ph);
    px(c, cx + (rnd() - 0.5) * 200, H * 0.9 - ph * H * 0.6, i % 2 ? '#ff8a2a' : '#ffd08a');
  }
  c.globalAlpha = 1;
  const eye = Math.min(1, Math.max(0, (k - 0.35) / 0.35));
  if (eye > 0.03) {
    halo(c, cx, cy - 76, 30 * eye, '#ffb24a', 3, 0.24);
    R(c, cx - 13, cy - 78, 10, Math.max(1, 3.4 * eye), '#ffd27a');
    R(c, cx + 3, cy - 78, 10, Math.max(1, 3.4 * eye), '#ffd27a');
    R(c, cx - 11, cy - 77, 4, Math.max(1, 1.6 * eye), '#fff4d6');
    R(c, cx + 5, cy - 77, 4, Math.max(1, 1.6 * eye), '#fff4d6');
  }
}

// ------------------------------------------------------------------ registry
const SCENES = {
  prologue_intro: scenePrologueIntro,
  prologue_audience: scenePrologueAudience,
  prologue_blessing: scenePrologueBlessing,
  prologue_raid: scenePrologueRaid,
  prologue_escape_intro: scenePrologueEscapeIntro,
  prologue_escape: scenePrologueEscape,
  discovery: sceneDiscovery,
  cave_discovery: sceneDiscovery,
  glide_unlock: sceneGlideUnlock,
  boss_intro: sceneBossIntro,
  boss_phase2: sceneBossPhase2,
  boss_defeat: sceneBossDefeat,
  ending: sceneEnding,
  moment: sceneMoment,
  title_wake: sceneTitleWake,
};

export function hasPixelScene(id) { return !!SCENES[id]; }
export function pixelSceneIds() { return Object.keys(SCENES); }

// ------------------------------------------------------------------ stage
export class PixelStage {
  constructor(game) {
    this.game = game || null;
    this.active = false;
    this.sceneId = null;
    this.opts = {};
    this.t = 0;
    this.k = 0;
    this.frames = 0;
    const root = document.createElement('div');
    root.id = 'pixelCine';
    root.style.cssText = 'position:fixed;inset:0;z-index:69;display:none;background:#04060e;pointer-events:none;overflow:hidden;';
    const cv = document.createElement('canvas');
    cv.id = 'pixelCanvas';
    cv.width = PX_W; cv.height = PX_H;
    cv.style.cssText = 'position:absolute;image-rendering:crisp-edges;image-rendering:pixelated;background:#04060e;display:block;';
    root.appendChild(cv);
    document.body.appendChild(root);
    this.root = root;
    this.canvas = cv;
    this.ctx = cv.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this._onResize = () => this.layout();
    window.addEventListener('resize', this._onResize);
    this.layout();
  }

  layout() {
    const cw = window.innerWidth || 1280, ch = window.innerHeight || 720;
    // fit the 16:9 pixel frame inside the band the letterbox leaves open
    const bandTop = ch * 0.135, bandH = ch * 0.73;
    const s = Math.max(0.4, Math.min(cw / PX_W, bandH / PX_H));
    const w = Math.round(PX_W * s), h = Math.round(PX_H * s);
    const st = this.canvas.style;
    st.width = w + 'px'; st.height = h + 'px';
    st.left = Math.round((cw - w) / 2) + 'px';
    st.top = Math.round(bandTop + (bandH - h) / 2) + 'px';
  }

  show(sceneId, opts = {}) {
    this.sceneId = hasPixelScene(sceneId) ? sceneId : 'moment';
    this.opts = opts || {};
    this.active = true;
    this.t = 0; this.k = 0; this.frames = 0;
    this.root.style.display = 'block';
    this.layout();
    this.draw(0, 0);
  }

  hide() {
    this.active = false;
    this.sceneId = null;
    this.root.style.display = 'none';
  }

  update(elapsed, duration) {
    if (!this.active) return;
    this.t = elapsed;
    this.k = duration > 0 ? Math.min(1, elapsed / duration) : 0;
    this.frames++;
    this.draw(this.t, this.k);
  }

  draw(t, k) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#04060e';
    ctx.fillRect(0, 0, PX_W, PX_H);
    const fn = SCENES[this.sceneId] || SCENES.moment;
    try { fn(ctx, PX_W, PX_H, t, k, this.opts); } catch (e) { /* a scene must never break the game */ }
    // faint scanlines for the pixel-art feel (cheap: every third row)
    ctx.globalAlpha = 0.10; ctx.fillStyle = '#000000';
    for (let y = 0; y < PX_H; y += 3) ctx.fillRect(0, y, PX_W, 1);
    ctx.globalAlpha = 1;
    // inner frame vignette edges
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, 2, PX_H); ctx.fillRect(PX_W - 2, 0, 2, PX_H);
    ctx.fillRect(0, 0, PX_W, 2); ctx.fillRect(0, PX_H - 2, PX_W, 2);
  }

  snapshot() {
    const c = this.canvas;
    return {
      active: this.active, scene: this.sceneId, t: +this.t.toFixed(2), k: +this.k.toFixed(2), frames: this.frames,
      w: c.width, h: c.height, cssW: c.clientWidth, cssH: c.clientHeight,
      pixelated: getComputedStyle(c).imageRendering,
      style: 'pixel2d',
    };
  }
}

// draw a small animated pixel-art panel for the hero modal (the king on his throne)
export function drawHeroArt(canvas, opts = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  const t = opts.t || 0;
  const el = opts.element || 'fire';
  ctx.imageSmoothingEnabled = false;
  // hall backdrop (scaled to the card)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0916'); g.addColorStop(0.55, '#1a1628'); g.addColorStop(1, '#2a2233');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // windows with night sky
  for (const sx of [0.06, 0.5, 0.94]) {
    const wx = W * sx - W * 0.055, ww = W * 0.11;
    R(ctx, wx - 2, 6, ww + 4, H * 0.62, '#3a3242'); R(ctx, wx, 8, ww, H * 0.58, '#0b1226');
    for (let i = 0; i < 5; i++) { const r3 = mulberry32(sx * 130 + i * 7 + 3); px(ctx, wx + 2 + r3() * (ww - 4), 10 + r3() * (H * 0.5), C.star); }
    moon(ctx, wx + ww * 0.55, 20, 4);
    R(ctx, wx + ww / 2 - 1, 8, 2, H * 0.58, '#3a3242');
  }
  // floor
  R(ctx, 0, H * 0.78, W, H * 0.22, '#3a3340');
  R(ctx, 0, H * 0.78, W, 2, '#5a5060');
  // carpet
  for (let y = H * 0.79; y < H; y += 2) {
    const kk = (y - H * 0.79) / (H * 0.21), w = 26 + kk * 110;
    R(ctx, W * 0.5 - w / 2, y, w, 2, C.crimson);
  }
  // throne scaled to the panel height
  const s = H / 118;
  drawThrone(ctx, W * 0.5, H * 0.82, s * 0.95, t);
  drawKing(ctx, W * 0.5, H * 0.82 - 22 * s * 0.95, s * 0.78 * 1.35, t, { raise: true, element: el, speak: true });
  // the mage at the lower left, small, facing the throne
  drawMage(ctx, W * 0.17, H * 0.96, s * 0.92, el, t);
  // element ember halo drifting around
  const elCol = { fire: '#ff8a2a', frost: '#8fd8ff', wind: '#9ff0a8', earth: '#d8a45c' }[el] || '#ff8a2a';
  halo(ctx, W * 0.17 + 10, H * 0.60, 26, elCol, 3, 0.16);
  const rnd = mulberry32(7);
  for (let i = 0; i < 16; i++) {
    const ph = (t * 0.3 + rnd()) % 1;
    ctx.globalAlpha = 0.7 * (1 - ph);
    px(ctx, W * 0.5 + (rnd() - 0.5) * W * 0.8, H * 0.8 - ph * H * 0.6, i % 3 ? C.goldHi : elCol);
  }
  ctx.globalAlpha = 1;
}
