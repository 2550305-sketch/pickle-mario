// The seven beasts of the continent: one for each land, and no two alike.
//
// The keeper asked for it plainly — "다 거인이면 너무 지루해" — so each beast is
// its own silhouette, its own skin and its own way of moving: a wood giant that
// walks, an air whale that swims through spore light, a guardian bird that beats
// its wings between the World Tree's boughs, a frost dragon that glides over the
// ridge, a sand crustacean that ploughs under the dunes and breaks out of them, a
// crystal lizard that crawls the cavern's walls and roof, and a lake serpent that
// swims below the water and only now and then shows its head.
//
// The second pass — "이런 것도 다 현실적이게 해줘야지" — throws out the stack of
// spheres and cylinders. Every body is now one swept, lathed or splined surface:
// a trunk with fluted bark flutes, a whale with a humpback's blunt rostrum and
// ventral pleats, a bird whose wings are rows of overlapping feather cards, a wyrm
// with bones inside its wing membrane, a carapace banded like a crab's, a lizard
// with a crystal colony growing out of its back, a serpent that is a single
// continuous tube bending as it swims. Every skin carries a procedural PBR set —
// colour, normal (from a real height field) and roughness — so bark cracks, scale
// relief, chitin granules and wet whale hide all hold up close.
//
// Every one of them reads the land it belongs to from the same fields the rest of
// the world uses (world.js terrain, GROVE, GREAT, MOUNTAIN, DESERT, CAVE), so it
// stands on real ground and never wanders into a town, a road or a shrine. They
// are frozen while the title or a cutscene holds the camera, culled by distance,
// and thinned by quality tier so seven giants cost next to nothing.
import * as THREE from '../vendor/three.module.min.js';
import { terrainHeight, WORLD } from './world.js';
import { clamp, lerp, smoothstep, noise2, fbm, mulberry32 } from './noise.js';
import { GROVE } from './mushroom.js';
import { GREAT } from './greattree.js';
import { MOUNTAIN } from './mountain.js';
import { DESERT } from './desert.js';
import { CAVE } from './cave.js';

const TAU = Math.PI * 2;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _t = new THREE.Vector3(), _s2 = new THREE.Vector3(), _u2 = new THREE.Vector3();

// ============================================================ procedural skin
// Every texture is built once, lazily, and shared: a colour map, a normal map
// derived from the same height field and a roughness map. Nothing is downloaded.
const TEX = new Map();
const texOnce = (key, make) => {
  let t = TEX.get(key);
  if (!t) { t = make(); TEX.set(key, t); }
  return t;
};

function texFromData(data, w, h, { srgb = true, aniso = 4 } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// fn(u, v) -> { h, r, g, b, ro }: height, colour, roughness. The normal map is
// the derivative of the same height field, so relief and shading always agree.
function pattern(size, fn, { normalStrength = 9, srgb = true } = {}) {
  const h = new Float32Array(size * size);
  const col = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const o = fn(x / size, y / size, x, y);
      h[i] = o.h;
      col[i * 4] = clamp(o.r, 0, 255);
      col[i * 4 + 1] = clamp(o.g, 0, 255);
      col[i * 4 + 2] = clamp(o.b, 0, 255);
      col[i * 4 + 3] = 255;
      const ro = Math.round(clamp(o.ro ?? 0.8, 0, 1) * 255);
      rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = ro;
      rough[i * 4 + 3] = 255;
    }
  }
  const nrm = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x];
      const d = h[((y + 1) % size) * size + x];
      const dx = (r - l) * normalStrength;
      const dy = (d - u) * normalStrength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      nrm[i * 4] = ((-dx * inv) * 0.5 + 0.5) * 255;
      nrm[i * 4 + 1] = ((-dy * inv) * 0.5 + 0.5) * 255;
      nrm[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
      nrm[i * 4 + 3] = 255;
    }
  }
  return {
    map: texFromData(col, size, size, { srgb }),
    normalMap: texFromData(nrm, size, size, { srgb: false }),
    roughnessMap: texFromData(rough, size, size, { srgb: false }),
  };
}

// ---- bark: long fluted plates, deep cracks, knots and lichen -----------------
function barkSkin() {
  return texOnce('bark', () => {
    const knots = [[0.18, 0.31], [0.62, 0.55], [0.86, 0.22], [0.38, 0.78]];
    return pattern(256, (u, v) => {
      const a = u * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      const plate = fbm(c * 2.6 + v * 1.1, s * 2.6 - v * 0.9, 3);
      const warp = fbm(c * 6.5 + 4, s * 6.5 - v * 2.0, 2);
      // vertical furrows: seven deep cracks around the trunk
      const fur = Math.abs(Math.sin(a * 7 + plate * 2.2 + v * 0.35));
      const crack = smoothstep(0.30, 0.02, fur);
      // horizontal bark plate breaks
      const band = Math.abs(Math.sin(v * 46 + warp * 5.0 + plate * 2.0));
      const bandCut = smoothstep(0.16, 0.0, band) * 0.5;
      let h = 0.55 + plate * 0.22 + warp * 0.10 - crack * 0.55 - bandCut * 0.25;
      // knots: concentric rings around a dark heart
      for (const [ku, kv] of knots) {
        let du = u - ku; if (du > 0.5) du -= 1; if (du < -0.5) du += 1;
        const dv = v - kv;
        const d = Math.hypot(du * 1.05, dv * 1.5);
        const ring = Math.cos(d * 58) * Math.exp(-d * 26);
        h += ring * 0.16 - Math.exp(-d * 80) * 0.35;
      }
      const fine = noise2(u * 180, v * 180) * 0.04;
      h += fine;
      const dark = clamp(1 - h * 1.45, 0, 1);
      const lichen = smoothstep(0.55, 0.85, fbm(c * 4.5 + 19, s * 4.5 + v * 3.2, 3));
      const base = 0.72 + h * 0.62;
      let r = 118 * base, g = 92 * base, b = 66 * base;
      r = lerp(r, 40, dark * 0.72); g = lerp(g, 28, dark * 0.72); b = lerp(b, 20, dark * 0.72);
      r = lerp(r, 116, lichen * 0.7); g = lerp(g, 138, lichen * 0.7); b = lerp(b, 96, lichen * 0.7);
      return { h, r, g, b, ro: 0.93 - h * 0.10 };
    }, { normalStrength: 11 });
  });
}

// ---- scales: staggered shield cells, bevelled, with a crest along each -------
function scaleSkin() {
  return texOnce('scale', () => {
    const NU = 16, NV = 12;
    return pattern(256, (u, v) => {
      const row = Math.floor(v * NV);
      const off = (row & 1) ? 0.5 : 0;
      const cu = ((u * NU + off) % 1 + 1) % 1;
      const cv = ((v * NV) % 1 + 1) % 1;
      const du = Math.abs(cu - 0.5) * 2;
      const dv = Math.abs(cv - 0.5) * 2;
      const shape = du * 0.92 + dv * 0.62;
      const bump = smoothstep(1.02, 0.30, shape);
      const crest = (1 - dv) * 0.10;
      const grain = noise2(u * 260, v * 260) * 0.03;
      const h = 0.18 + bump * 0.72 + crest + grain;
      const edge = smoothstep(0.78, 1.0, shape);
      const v0 = 168 + bump * 34 - edge * 30 + grain * 150;
      const warm = fbm(u * 9.0, v * 9.0, 2) * 10;
      return { h, r: v0 + warm, g: v0 + warm * 0.9, b: v0 + warm * 0.7, ro: 0.62 - bump * 0.24 };
    }, { normalStrength: 10 });
  });
}

// ---- chitin: banded, granulated shell --------------------------------------
function chitinSkin() {
  return texOnce('chitin', () => {
    return pattern(256, (u, v) => {
      const band = Math.sin(v * TAU * 5 + Math.sin(u * TAU * 3) * 0.7) * 0.5 + 0.5;
      const gran = fbm(u * 26, v * 26, 3) * 0.5 + 0.5;
      const pits = smoothstep(0.62, 0.92, fbm(u * 44 + 5, v * 44 - 3, 2) * 0.5 + 0.5);
      const h = 0.35 + band * 0.10 + gran * 0.32 - pits * 0.22;
      const v0 = 120 + gran * 74 + band * 26 - pits * 40;
      return { h, r: v0 + 18, g: v0 + 4, b: v0 - 18, ro: 0.66 - gran * 0.18 };
    }, { normalStrength: 9 });
  });
}

// ---- plumage: overlapping scalloped feather rows, for the guardian bird -------
function plumeSkin() {
  return texOnce('plume', () => {
    const NU = 16, NV = 20;
    return pattern(256, (u, v) => {
      const row = Math.floor(v * NV);
      const off = (row & 1) ? 0.5 : 0;
      const cu = ((u * NU + off) % 1 + 1) % 1;
      const cv = ((v * NV) % 1 + 1) % 1;
      // a feather: rounded at the top, tapering to the quill at the bottom
      const du = Math.abs(cu - 0.5) * 2;
      const edge = Math.pow(du, 1.5) + Math.pow(cv * 0.9, 2.6);
      const dome = smoothstep(1.0, 0.2, edge);
      const barbs = 0.5 + 0.5 * Math.sin(cu * 34 + row * 1.7);
      const h = 0.36 + dome * 0.34 + barbs * 0.03 * dome;
      const shade = 176 + dome * 46 - (1 - dome) * 30 + barbs * 8;
      return { h, r: shade, g: shade, b: shade * 0.98, ro: 0.84 - dome * 0.16 };
    }, { normalStrength: 4 });
  });
}

// ---- whale hide: dark back, pale belly, mottling, bioluminescent freckles ----
function whaleSkin() {
  return texOnce('whale', () => {
    const size = 384;
    const h = new Float32Array(size * size);
    const col = new Uint8Array(size * size * 4);
    const emi = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    const rnd = mulberry32(4711);
    const spots = [];
    for (let i = 0; i < 90; i++) spots.push([rnd(), 0.18 + rnd() * 0.64, 0.006 + rnd() * 0.016, 0.5 + rnd() * 0.5]);
    const streaks = [];
    for (let i = 0; i < 18; i++) streaks.push([rnd(), rnd(), 0.02 + rnd() * 0.06]);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const u = x / size, v = y / size;
        const a = u * TAU;
        const c = Math.cos(a), s = Math.sin(a);
        const mott = fbm(c * 2.2 + v * 7.0, s * 2.2 - v * 5.0, 3) * 0.5 + 0.5;
        const fine = fbm(c * 12 + 3, s * 12 + v * 18, 2) * 0.5 + 0.5;
        const belly = smoothstep(0.30, 0.95, 1 - Math.abs(u - 0.5) * 2);
        // colour: deep slate-teal back, pale cyan belly, pale mottling
        let r = lerp(26, 168, belly), g = lerp(48, 224, belly), b = lerp(58, 214, belly);
        const pale = smoothstep(0.55, 0.9, mott) * (0.35 + belly * 0.5);
        r = lerp(r, 205, pale); g = lerp(g, 244, pale); b = lerp(b, 238, pale);
        const dark = smoothstep(0.6, 0.95, 1 - mott) * (1 - belly * 0.6);
        r *= 1 - dark * 0.45; g *= 1 - dark * 0.35; b *= 1 - dark * 0.30;
        r += fine * 10; g += fine * 12; b += fine * 10;
        col[i * 4] = clamp(r, 0, 255); col[i * 4 + 1] = clamp(g, 0, 255); col[i * 4 + 2] = clamp(b, 0, 255); col[i * 4 + 3] = 255;
        h[i] = 0.5 + mott * 0.3 + fine * 0.08;
        const ro = Math.round(clamp(0.42 - belly * 0.10 + (1 - mott) * 0.14, 0, 1) * 255);
        rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = ro; rough[i * 4 + 3] = 255;
        // bioluminescence: freckles along the flanks and belly, and slow wakes
        let gl = 0;
        for (const [su, sv, sr, si] of spots) {
          let du = Math.abs(u - su); if (du > 0.5) du = 1 - du;
          const d = Math.hypot(du, (v - sv) * 0.6);
          if (d < sr) gl = Math.max(gl, (1 - d / sr) * si);
        }
        const flank = Math.exp(-Math.pow((Math.abs(u - 0.5) - 0.34) * 9, 2));
        gl += flank * smoothstep(0.5, 0.9, fine) * 0.55;
        for (const [su, sv, sw] of streaks) {
          const d = Math.abs(v - sv - Math.sin(u * 6 + su * 9) * 0.01);
          if (d < sw * 0.12) gl += (1 - d / (sw * 0.12)) * 0.35;
        }
        emi[i * 4] = clamp(120 * gl, 0, 255);
        emi[i * 4 + 1] = clamp(255 * gl, 0, 255);
        emi[i * 4 + 2] = clamp(215 * gl, 0, 255);
        emi[i * 4 + 3] = 255;
      }
    }
    const nrm = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)]) * 6;
        const dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * 6;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        nrm[i * 4] = ((-dx * inv) * 0.5 + 0.5) * 255;
        nrm[i * 4 + 1] = ((-dy * inv) * 0.5 + 0.5) * 255;
        nrm[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
        nrm[i * 4 + 3] = 255;
      }
    }
    return {
      map: texFromData(col, size, size),
      normalMap: texFromData(nrm, size, size, { srgb: false }),
      roughnessMap: texFromData(rough, size, size, { srgb: false }),
      emissiveMap: texFromData(emi, size, size),
    };
  });
}

// ---- glowing cracks on basalt, for the crystal lizard -----------------------
function basaltSkin() {
  return texOnce('basalt', () => {
    const size = 256;
    const h = new Float32Array(size * size);
    const col = new Uint8Array(size * size * 4);
    const emi = new Uint8Array(size * size * 4);
    const rough = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const u = x / size, v = y / size;
        const n = fbm(u * 7, v * 7, 4);
        const plates = Math.abs(fbm(u * 14 + 3, v * 14 - 2, 3));
        const crack = smoothstep(0.10, 0.0, plates);
        const grain = noise2(u * 200, v * 200) * 0.05;
        h[i] = 0.5 + n * 0.3 - crack * 0.5 + grain;
        const v0 = 44 + n * 26 - crack * 18;
        col[i * 4] = v0 * 1.05; col[i * 4 + 1] = v0 * 0.92; col[i * 4 + 2] = v0 * 1.18; col[i * 4 + 3] = 255;
        rough[i * 4] = rough[i * 4 + 1] = rough[i * 4 + 2] = 210; rough[i * 4 + 3] = 255;
        const g = crack * (0.55 + 0.45 * smoothstep(-0.2, 0.6, fbm(u * 5 + 9, v * 5 + 4, 2)));
        emi[i * 4] = 90 * g; emi[i * 4 + 1] = 225 * g; emi[i * 4 + 2] = 255 * g; emi[i * 4 + 3] = 255;
      }
    }
    const nrm = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)]) * 9;
        const dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * 9;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        nrm[i * 4] = ((-dx * inv) * 0.5 + 0.5) * 255;
        nrm[i * 4 + 1] = ((-dy * inv) * 0.5 + 0.5) * 255;
        nrm[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
        nrm[i * 4 + 3] = 255;
      }
    }
    return {
      map: texFromData(col, size, size),
      normalMap: texFromData(nrm, size, size, { srgb: false }),
      roughnessMap: texFromData(rough, size, size, { srgb: false }),
      emissiveMap: texFromData(emi, size, size),
    };
  });
}

// ---- canvas cards: feathers, leaf clusters, moss, membrane, iris ------------
function canvasTex(size, h, draw, { repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h || size;
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function featherCard() {
  return texOnce('feather', () => canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cx = w / 2;
    // vane: a long leaf shape from the quill (bottom) to the tip (top)
    g.beginPath();
    g.moveTo(cx, h * 0.995);
    g.bezierCurveTo(cx - w * 0.10, h * 0.86, cx - w * 0.46, h * 0.60, cx - w * 0.40, h * 0.16);
    g.bezierCurveTo(cx - w * 0.30, h * 0.02, cx - w * 0.06, h * 0.0, cx, 0);
    g.bezierCurveTo(cx + w * 0.06, h * 0.0, cx + w * 0.30, h * 0.02, cx + w * 0.40, h * 0.16);
    g.bezierCurveTo(cx + w * 0.46, h * 0.60, cx + w * 0.10, h * 0.86, cx, h * 0.995);
    g.closePath();
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#f2f5ff');
    grd.addColorStop(0.45, '#dfe4ee');
    grd.addColorStop(1, '#adb4c0');
    g.fillStyle = grd;
    g.fill();
    g.save();
    g.clip();
    // barbs: fine diagonal strokes either side of the rachis
    for (let i = 0; i < 90; i++) {
      const t = i / 90;
      const y = h * (0.04 + t * 0.92);
      const spread = (1 - Math.pow(t, 2.2)) * w * 0.44;
      g.strokeStyle = `rgba(120,130,150,${0.10 + 0.16 * (1 - t)})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx, y);
      g.lineTo(cx - spread, y + h * 0.045);
      g.moveTo(cx, y);
      g.lineTo(cx + spread, y + h * 0.045);
      g.stroke();
    }
    g.restore();
    // the rachis
    g.strokeStyle = 'rgba(228,232,240,0.95)';
    g.lineWidth = w * 0.035;
    g.beginPath();
    g.moveTo(cx, h * 0.99);
    g.lineTo(cx, h * 0.05);
    g.stroke();
  }));
}

function leafCard() {
  return texOnce('leaf', () => canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = mulberry32(88);
    // a cluster of small leaves, near-white so the material colour tints it
    for (let i = 0; i < 54; i++) {
      const a = rnd() * TAU;
      const r = Math.pow(rnd(), 0.6) * w * 0.42;
      const x = w / 2 + Math.cos(a) * r;
      const y = h / 2 + Math.sin(a) * r * 0.85;
      const len = 16 + rnd() * 26;
      const wid = len * (0.34 + rnd() * 0.22);
      g.save();
      g.translate(x, y);
      g.rotate(rnd() * TAU);
      const shade = 150 + Math.floor(rnd() * 95);
      g.fillStyle = `rgb(${shade},${Math.min(255, shade + 8)},${Math.max(0, shade - 12)})`;
      g.beginPath();
      g.moveTo(0, -len * 0.5);
      g.quadraticCurveTo(wid * 0.7, -len * 0.05, 0, len * 0.5);
      g.quadraticCurveTo(-wid * 0.7, -len * 0.05, 0, -len * 0.5);
      g.fill();
      g.strokeStyle = 'rgba(70,86,52,0.5)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, -len * 0.45); g.lineTo(0, len * 0.45); g.stroke();
      g.restore();
    }
  }));
}

function mossCard() {
  return texOnce('moss', () => canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rnd = mulberry32(31);
    for (let i = 0; i < 46; i++) {
      const x = w * (0.12 + rnd() * 0.76);
      const len = h * (0.28 + rnd() * 0.68);
      const sway = (rnd() - 0.5) * 26;
      g.strokeStyle = `rgba(${70 + rnd() * 40},${96 + rnd() * 46},${52 + rnd() * 30},${0.55 + rnd() * 0.4})`;
      g.lineWidth = 1.4 + rnd() * 2.2;
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + sway, h * 0.5, x + sway * 1.6, len);
      g.stroke();
      for (let k = 0; k < 5; k++) {
        const t = rnd();
        g.fillStyle = `rgba(${68 + rnd() * 44},${100 + rnd() * 50},${50 + rnd() * 34},0.85)`;
        g.beginPath();
        g.ellipse(x + sway * t * 1.5 + (rnd() - 0.5) * 10, len * t, 3 + rnd() * 4, 2 + rnd() * 3, rnd() * 3, 0, TAU);
        g.fill();
      }
    }
  }));
}

function membraneCard() {
  return texOnce('membrane', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = 'rgba(196,214,226,0.92)';
    g.fillRect(0, 0, w, h);
    // veins fanning from the leading corner
    const rnd = mulberry32(12);
    for (let i = 0; i < 26; i++) {
      const x0 = 0, y0 = h * 0.5 + (rnd() - 0.5) * h * 0.5;
      const x1 = w * (0.4 + rnd() * 0.6), y1 = h * (rnd());
      g.strokeStyle = `rgba(120,140,158,${0.16 + rnd() * 0.22})`;
      g.lineWidth = 0.8 + rnd() * 2.0;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2, y0 + (y1 - y0) * 0.4 + (rnd() - 0.5) * 40, x1, y1);
      g.stroke();
    }
    // fine cross-hatch of skin
    for (let i = 0; i < 240; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.10})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  }, { repeat: true }));
}

function irisCard() {
  return texOnce('iris', () => canvasTex(64, 64, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#1a1a1e';
    g.fillRect(0, 0, w, h);
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5);
    grd.addColorStop(0, '#000');
    grd.addColorStop(0.22, '#141416');
    grd.addColorStop(0.30, '#e8e8ec');
    grd.addColorStop(0.62, '#b9bcc6');
    grd.addColorStop(0.95, '#5c5f68');
    grd.addColorStop(1, '#2a2b30');
    g.fillStyle = grd;
    g.beginPath(); g.arc(cx, cy, w * 0.5, 0, TAU); g.fill();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      g.strokeStyle = `rgba(255,255,255,${0.05 + (i % 3) * 0.05})`;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * w * 0.16, cy + Math.sin(a) * w * 0.16);
      g.lineTo(cx + Math.cos(a) * w * 0.45, cy + Math.sin(a) * w * 0.45);
      g.stroke();
    }
    g.fillStyle = '#050507';
    g.beginPath(); g.arc(cx, cy, w * 0.13, 0, TAU); g.fill();
  }));
}

// ================================================================ materials
const matCache = new Map();
function mat(color, o = {}) {
  const key = [
    color, o.rough ?? 0.85, o.metal ?? 0, o.emissive || 0, o.ei || 0, o.op ?? 1,
    o.flat ? 1 : 0, o.side || 0, o.alphaTest || 0,
    o.map ? o.map.uuid : '', o.normalMap ? o.normalMap.uuid : '',
    o.roughnessMap ? o.roughnessMap.uuid : '', o.emissiveMap ? o.emissiveMap.uuid : '',
    o.bumpScale ?? 1,
  ].join('|');
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0,
      emissive: o.emissive || 0x000000, emissiveIntensity: o.ei || 0,
      transparent: (o.op ?? 1) < 1, opacity: o.op ?? 1,
      flatShading: !!o.flat, side: o.side || THREE.FrontSide,
      map: o.map || null, normalMap: o.normalMap || null,
      roughnessMap: o.roughnessMap || null, emissiveMap: o.emissiveMap || null,
      alphaTest: o.alphaTest || 0,
      normalScale: o.normalScale ? new THREE.Vector2(o.normalScale, o.normalScale) : undefined,
    });
    matCache.set(key, m);
  }
  return m;
}

function glowTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.22, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let GLOW = null;
function glow() { return GLOW || (GLOW = glowTexture()); }

function halo(color, size, opacity = 0.7) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  s.scale.setScalar(size);
  return s;
}

// a soft additive shell just outside the skin: the rim that keeps a dark beast
// legible against dark rock in the cavern
function rimShell(geo, color = 0x8ff4ff, opacity = 0.30, grow = 1.05) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.BackSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.scale.setScalar(grow);
  return m;
}

// ================================================================== geometry
// a swept surface: stations along any curve, each with its own radius and an
// elliptical cross-section, so one mesh can carry a hip, a ribcage and a neck
function framesOf(pts) {
  const n = pts.length;
  const T = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const t = b.clone().sub(a);
    if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
    T.push(t.normalize());
  }
  const up = V3(0, 1, 0);
  let N = up.clone().addScaledVector(T[0], -up.dot(T[0]));
  if (N.lengthSq() < 1e-5) N = V3(1, 0, 0).addScaledVector(T[0], -T[0].x);
  N.normalize();
  const out = [];
  let prevT = T[0], prevN = N;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const axis = new THREE.Vector3().crossVectors(prevT, T[i]);
      const s = axis.length();
      if (s > 1e-6) {
        axis.multiplyScalar(1 / s);
        const ang = Math.acos(clamp(prevT.dot(T[i]), -1, 1));
        prevN = prevN.clone().applyAxisAngle(axis, ang).normalize();
      }
    }
    const B = new THREE.Vector3().crossVectors(T[i], prevN).normalize();
    out.push({ p: pts[i], t: T[i].clone(), n: prevN.clone(), b: B });
    prevT = T[i];
  }
  return out;
}

function sweepGeo(stations, radial, opts = {}) {
  const pts = stations.map((s) => s.p);
  const F = framesOf(pts);
  const N = stations.length;
  const us = opts.uv ? opts.uv[0] : 1;
  const vs = opts.uv ? opts.uv[1] : 1;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < N; i++) {
    const st = stations[i], f = F[i];
    const k = N > 1 ? i / (N - 1) : 0;
    const up = st.up ?? 1, side = st.side ?? 1;
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * TAU;
      const c = Math.cos(th), s = Math.sin(th);
      let r = st.r;
      if (opts.deform) r *= opts.deform(th, i, k, c, s, st);
      const nx = f.n.x * c * up + f.b.x * s * side;
      const ny = f.n.y * c * up + f.b.y * s * side;
      const nz = f.n.z * c * up + f.b.z * s * side;
      pos.push(f.p.x + nx * r, f.p.y + ny * r, f.p.z + nz * r);
      uv.push((j / radial) * us, k * vs);
    }
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  if (opts.capA) {
    const ci = pos.length / 3;
    pos.push(pts[0].x, pts[0].y, pts[0].z);
    uv.push(0.5, 0);
    for (let j = 0; j < radial; j++) idx.push(ci, j + 1, j);
  }
  if (opts.capB) {
    const base = (N - 1) * (radial + 1);
    const ci = pos.length / 3;
    pos.push(pts[N - 1].x, pts[N - 1].y, pts[N - 1].z);
    uv.push(0.5, uvsEnd(opts));
    for (let j = 0; j < radial; j++) idx.push(ci, base + j, base + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const uvsEnd = (opts) => (opts.uv ? opts.uv[1] : 1);

// a flat blade (fin, wing-tip, ore shard): a spine curve with a half-width
// finW: wide through the middle, narrowing to a point at the tip
function finW(k, hw) {
  return hw * Math.pow(Math.sin(Math.PI * (0.14 + 0.82 * k)), 0.65) * (1 - 0.9 * Math.pow(k, 2.2));
}
function bladeGeo(spine, halfWidths, axis, opts = {}) {
  const N = spine.length;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const w = typeof halfWidths === 'function' ? halfWidths(k) : halfWidths[i];
    const c = spine[i];
    const off = axis.clone().multiplyScalar(w);
    const bow = opts.bow ? opts.bow * Math.sin(Math.PI * k) : 0;
    const dir = opts.bowDir || V3(0, 0, 0);
    pos.push(c.x - off.x + dir.x * bow, c.y - off.y + dir.y * bow, c.z - off.z + dir.z * bow);
    pos.push(c.x + off.x + dir.x * bow, c.y + off.y + dir.y * bow, c.z + off.z + dir.z * bow);
    uv.push(0, k, 1, k);
  }
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function merge(parts) {
  const pos = [], nor = [], uv = [], idx = [];
  let base = 0;
  for (const part of parts) {
    const g = part.geo || part;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) nor.push(n.getX(i), n.getY(i), n.getZ(i));
      else nor.push(0, 1, 0);
      if (u) uv.push(u.getX(i), u.getY(i));
      else uv.push(0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);

function placed(geo, pos, rot) {
  const g = geo.clone();
  _q.setFromEuler(rot instanceof THREE.Euler ? rot : new THREE.Euler(0, rot || 0, 0));
  _m4.compose(pos, _q, _s);
  g.applyMatrix4(_m4);
  return g;
}

// a feather: a card bent along its own length, built along +X with width in Z
function featherGeo(len, wide, droop = 0.22, segs = 5) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = len * t;
    const y = -droop * len * t * t;
    const w = wide * 0.5 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 1.02)) * (1 - t * 0.12);
    pos.push(x, y, -w, x, y, w);
    uv.push(0, t, 1, t);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function featherIn(parts, base, dir, len, wide, droop, roll = 0) {
  const g = featherGeo(len, wide, droop);
  const d = dir.clone().normalize();
  _q.setFromUnitVectors(V3(1, 0, 0), d);
  const rollQ = new THREE.Quaternion().setFromAxisAngle(d, roll);
  _q.premultiply(rollQ);
  _m4.compose(base, _q, _s);
  g.applyMatrix4(_m4);
  parts.push(g);
}

// a lattice leaf card: crossed quad, so a leaf clump reads from any angle
function leafCardGeo(size) {
  const g = new THREE.PlaneGeometry(size, size * 0.92, 1, 1);
  return g;
}

// ==================================================================== the ent
// an elderwood colossus: fluted trunk, root legs, bough arms, a hollow face and
// a crown of leaf cards that the wood itself would take for its own
function buildEnt(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const skin = barkSkin();
  const bark = mat(0xcdb695, { rough: 0.95, map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap, normalScale: 1.3 });
  const barkDark = mat(0x8a7358, { rough: 1.0, map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap, normalScale: 1.3 });
  const barkPale = mat(0xe4d2b0, { rough: 0.92, map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap, normalScale: 1.2 });
  const moss = mat(0x4c6335, { rough: 0.96 });
  const leafMat = mat(0x4a6b32, { rough: 0.9, map: leafCard(), alphaTest: 0.42, side: THREE.DoubleSide });
  const leafMat2 = mat(0x33502a, { rough: 0.92, map: leafCard(), alphaTest: 0.42, side: THREE.DoubleSide });
  const mossCardMat = mat(0x536b38, { rough: 0.95, map: mossCard(), alphaTest: 0.4, side: THREE.DoubleSide });
  const eyeMat = mat(0xffc76a, { emissive: 0xff7a1e, ei: 3.2, rough: 0.25, map: irisCard() });

  const body = new THREE.Group();
  body.position.y = 5.4;
  g.add(body);

  // ---- the trunk: one swept surface, fluted with seven deep flutes
  const R = low ? 12 : tier === 'medium' ? 18 : 24;
  const trunkStations = [];
  const prof = [
    [0.15, 2.10], [0.9, 2.32], [1.8, 2.44], [3.0, 2.50], [4.2, 2.54],
    [5.4, 2.55], [6.6, 2.58], [7.7, 2.58], [8.6, 2.40], [9.4, 2.05], [9.9, 1.40],
  ];
  for (const [y, r] of prof) trunkStations.push({ p: V3(0, y, 0), r });
  const trunkGeo = sweepGeo(trunkStations, R, {
    uv: [5, 3],
    capA: true, capB: true,
    deform: (th, i, k, c, s) => {
      const fl = 1 + 0.085 * Math.cos(th * 7) + 0.03 * noise2(i * 0.7, th * 2.0);
      const belly = 1 + 0.10 * Math.exp(-Math.pow((k - 0.55) * 7, 2)) * Math.cos(th);
      return fl * belly;
    },
  });
  const trunk = new THREE.Mesh(trunkGeo, bark);
  trunk.castShadow = !low;
  trunk.receiveShadow = true;
  body.add(trunk);

  // buttress roots flaring out of the waist, gripping the hips
  const rootParts = [];
  const nRoots = low ? 6 : 9;
  for (let i = 0; i < nRoots; i++) {
    const a = (i / nRoots) * TAU + 0.3;
    const r0 = 2.55 + (i % 3) * 0.18;
    const st = [
      { p: V3(Math.cos(a) * r0 * 0.55, 1.4, Math.sin(a) * r0 * 0.55), r: 0.80 },
      { p: V3(Math.cos(a) * r0 * 1.02, 0.4, Math.sin(a) * r0 * 1.02), r: 0.58 },
      { p: V3(Math.cos(a) * (r0 + 0.35), -0.35, Math.sin(a) * (r0 + 0.3)), r: 0.30 },
      { p: V3(Math.cos(a) * (r0 + 0.55), -0.7, Math.sin(a) * (r0 + 0.5)), r: 0.10 },
    ];
    rootParts.push(sweepGeo(st, low ? 5 : 7, { uv: [1.5, 1] }));
  }
  const roots = new THREE.Mesh(merge(rootParts), barkDark);
  body.add(roots);

  // ---- the hollow face: a carved socket, a bark brow and two burning eyes
  const face = new THREE.Group();
  face.position.set(0, 5.55, 2.06);
  body.add(face);
  const hollow = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 14), mat(0x060403, { rough: 1 }));
  hollow.position.set(0, 0.06, -0.22);
  hollow.scale.set(1.34, 1.15, 0.42);
  face.add(hollow);
  // brow: one heavy shelf of bark over the socket
  face.add(new THREE.Mesh(sweepGeo([
    { p: V3(-1.95, 1.15, -0.10), r: 0.42 },
    { p: V3(-0.80, 1.50, 0.20), r: 0.52 },
    { p: V3(0.80, 1.50, 0.20), r: 0.52 },
    { p: V3(1.95, 1.15, -0.10), r: 0.42 },
  ], low ? 8 : 12, { uv: [3, 1] }), barkPale));
  // cheek ridges either side of the socket
  for (const s of [-1, 1]) {
    face.add(new THREE.Mesh(sweepGeo([
      { p: V3(s * 1.55, 0.95, 0.02), r: 0.38 },
      { p: V3(s * 1.72, 0.0, 0.10), r: 0.32 },
      { p: V3(s * 1.35, -1.25, 0.0), r: 0.24 },
    ], low ? 7 : 9, { uv: [2, 1] }), bark));
  }
  // jaw ridge under the mouth
  face.add(new THREE.Mesh(sweepGeo([
    { p: V3(-1.30, -1.30, 0.0), r: 0.30 },
    { p: V3(0, -1.60, 0.16), r: 0.38 },
    { p: V3(1.30, -1.30, 0.0), r: 0.30 },
  ], low ? 7 : 10, { uv: [3, 1] }), bark));
  // the mouth: a dark crack under the eyes with splinters of bark for teeth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.46, 0.50), mat(0x070504, { rough: 1 }));
  mouth.position.set(0, -0.82, 0.26);
  face.add(mouth);
  const teeth = [];
  for (let i = 0; i < 9; i++) {
    const t = (i / 8 - 0.5) * 1.38;
    const cg = new THREE.ConeGeometry(0.06 + (i % 2) * 0.025, 0.20 + (i % 3) * 0.06, 4);
    const m = new THREE.Mesh(cg, barkPale);
    m.position.set(t, -0.66 - (i % 2) * 0.06, 0.46);
    m.rotation.x = Math.PI;
    face.add(m);
    teeth.push(m);
  }
  // eyes: hot amber in the socket
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 12), eyeMat);
    e.position.set(s * 0.68, 0.36, 0.28);
    face.add(e);
    eyes.push(e);
    const h = halo(0xffa050, 2.8, 0.55);
    h.position.copy(e.position);
    face.add(h);
  }

  // ---- the crown: branches and a mass of leaf cards
  const crown = new THREE.Group();
  crown.position.y = 8.95;
  body.add(crown);
  const branchParts = [];
  const nBranch = low ? 6 : 11;
  for (let i = 0; i < nBranch; i++) {
    const a = (i / nBranch) * TAU + 0.2;
    const len = 3.6 + (i % 3) * 1.7;
    const rise = 2.6 + (i % 2) * 0.9;
    const geo = sweepGeo([
      { p: V3(0, -0.4, 0), r: 0.95 },
      { p: V3(Math.cos(a) * len * 0.35, rise * 0.4, Math.sin(a) * len * 0.35), r: 0.66 },
      { p: V3(Math.cos(a) * len * 0.72, rise * 0.78, Math.sin(a) * len * 0.72), r: 0.40 },
      { p: V3(Math.cos(a) * len, rise, Math.sin(a) * len), r: 0.12 },
    ], low ? 5 : 7, { uv: [1.2, 1] });
    branchParts.push(geo);
  }
  crown.add(new THREE.Mesh(merge(branchParts), bark));
  const leafParts = [], leafParts2 = [];
  const rnd = mulberry32(2027);
  const clusters = low ? 20 : tier === 'medium' ? 36 : 52;
  for (let i = 0; i < clusters; i++) {
    const a = i * 2.399;
    const rr = 1.0 + Math.pow((i / clusters), 0.7) * 6.2 * (0.55 + 0.45 * ((i % 3) / 2));
    const c = V3(Math.cos(a) * rr, 1.6 + (i % 5) * 0.85 + rnd() * 0.7 - rr * 0.16, Math.sin(a) * rr * 0.95);
    const cards = i % 6 === 0 ? 2 : 3;
    for (let k = 0; k < cards; k++) {
      const size = 3.4 + rnd() * 3.0;
      const geo = leafCardGeo(size);
      const rot = new THREE.Euler((rnd() - 0.5) * 1.3, rnd() * TAU, rnd() * TAU);
      const p = c.clone().add(V3((rnd() - 0.5) * 2.4, (rnd() - 0.5) * 1.8, (rnd() - 0.5) * 2.4));
      (i % 3 === 2 ? leafParts2 : leafParts).push(placed(geo, p, rot));
    }
  }
  const leaves = new THREE.Mesh(merge(leafParts), leafMat);
  leaves.castShadow = false;
  crown.add(leaves);
  crown.add(new THREE.Mesh(merge(leafParts2), leafMat2));

  // hanging moss under the boughs
  const mossParts = [];
  for (let i = 0; i < (low ? 6 : 14); i++) {
    const a = i * 2.1;
    const p = V3(Math.cos(a) * (2.8 + (i % 3) * 1.1), 3.0 + (i % 4) * 0.5, Math.sin(a) * (2.6 + (i % 3) * 0.9));
    const geo = new THREE.PlaneGeometry(1.5, 2.6 + (i % 3) * 0.9);
    mossParts.push(placed(geo, p, new THREE.Euler(0, a + 0.4, 0)));
  }
  body.add(new THREE.Mesh(merge(mossParts), mossCardMat));
  // moss patches clinging to the trunk
  const patchParts = [];
  for (let i = 0; i < (low ? 5 : 11); i++) {
    const a = i * 2.39;
    const y = -0.5 + (i % 6) * 1.5;
    const geo = new THREE.PlaneGeometry(1.3 + (i % 3) * 0.5, 0.8 + (i % 2) * 0.4);
    const p = V3(Math.cos(a) * 2.55, y, Math.sin(a) * 2.55);
    patchParts.push(placed(geo, p, new THREE.Euler(0, -a + Math.PI / 2, 0)));
  }
  body.add(new THREE.Mesh(merge(patchParts), mossCardMat));

  // ---- arms: boughs with elbows and twig fingers
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 2.55, 7.30, 0);
    body.add(shoulder);
    const upper = new THREE.Mesh(sweepGeo([
      { p: V3(0, 0, 0), r: 1.10 },
      { p: V3(s * 0.70, -1.6, 0.25), r: 0.86 },
      { p: V3(s * 1.25, -3.2, 0.40), r: 0.62 },
      { p: V3(s * 1.60, -4.5, 0.45), r: 0.50 },
    ], low ? 7 : 10, { uv: [2, 1] }), bark);
    upper.castShadow = !low;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.set(s * 1.60, -4.5, 0.45);
    shoulder.add(elbow);
    const fore = new THREE.Mesh(sweepGeo([
      { p: V3(0, 0, 0), r: 0.56 },
      { p: V3(s * 0.18, -1.7, 0.45), r: 0.46 },
      { p: V3(s * 0.28, -3.4, 0.85), r: 0.34 },
      { p: V3(s * 0.30, -4.2, 0.95), r: 0.27 },
    ], low ? 6 : 9, { uv: [1.6, 1] }), bark);
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.set(s * 0.30, -4.2, 0.95);
    elbow.add(hand);
    const fingerParts = [];
    for (let f = 0; f < 5; f++) {
      const a = (f - 2) * 0.42;
      const base = V3(0, 0, 0);
      const mid = V3(Math.sin(a) * 0.62, -1.05, Math.cos(a) * 0.62 + 0.1);
      const tip = V3(Math.sin(a) * 1.05, -2.05, Math.cos(a) * 1.05 + 0.2);
      fingerParts.push(sweepGeo([{ p: base, r: 0.24 }, { p: mid, r: 0.16 }, { p: tip, r: 0.04 }], low ? 4 : 6, { uv: [1, 1] }));
    }
    hand.add(new THREE.Mesh(merge(fingerParts), barkDark));
    arms.push({ shoulder, elbow, s });
  }

  // ---- legs: gnarled root legs with splayed toes
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 1.95, 0.62, 0);
    g.add(hip);
    const thigh = new THREE.Mesh(sweepGeo([
      { p: V3(0, 0.95, 0), r: 1.40 },
      { p: V3(s * 0.16, -0.6, 0.05), r: 1.15 },
      { p: V3(s * 0.30, -2.0, 0.10), r: 0.92 },
      { p: V3(s * 0.32, -2.9, 0.10), r: 0.80 },
    ], low ? 8 : 12, {
      uv: [2, 1],
      deform: (th, i, k, c) => 1 + 0.06 * Math.cos(th * 6 + i) + 0.04 * Math.sin(th * 3 + k * 4),
    }), bark);
    thigh.castShadow = !low;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.set(s * 0.32, -2.9, 0.10);
    hip.add(knee);
    const shin = new THREE.Mesh(sweepGeo([
      { p: V3(0, 0, 0), r: 0.82 },
      { p: V3(s * 0.05, -1.2, -0.08), r: 0.72 },
      { p: V3(s * 0.10, -2.6, -0.16), r: 0.58 },
    ], low ? 7 : 10, { uv: [1.6, 1], capB: true }), bark);
    knee.add(shin);
    const foot = new THREE.Group();
    foot.position.set(0, -2.6, -0.16);
    knee.add(foot);
    const toeParts = [];
    for (let f = 0; f < 5; f++) {
      const a = (f - 2) * 0.44;
      toeParts.push(sweepGeo([
        { p: V3(Math.sin(a) * 0.22, 0.05, 0), r: 0.36 },
        { p: V3(Math.sin(a) * 0.72, -0.14, Math.cos(a) * 0.78), r: 0.26 },
        { p: V3(Math.sin(a) * 1.12, -0.20, Math.cos(a) * 1.30), r: 0.09 },
      ], low ? 4 : 6, { uv: [1, 1] }));
    }
    foot.add(new THREE.Mesh(merge(toeParts), barkDark));
    legs.push({ hip, knee, s });
  }

  return { group: g, body, crown, arms, legs, eyes, height: 19.5 };
}

// ================================================================== air whale
// a sky whale: blunt rostrum, pleated throat, long pectoral fins, a notched fluke
function buildWhale(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const skin = whaleSkin();
  const hide = mat(0xffffff, { rough: 0.55, metal: 0.05, map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap, emissive: 0x63f0c8, ei: 1.15, emissiveMap: skin.emissiveMap, normalScale: 1.2 });
  const bellyMat = mat(0xffffff, { rough: 0.45, map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap });
  const glowMat = mat(0x9bffe8, { emissive: 0x63f0c8, ei: 2.4, rough: 0.25, map: skin.emissiveMap, emissiveMap: skin.emissiveMap });
  const finMat = mat(0x8fc6cc, { rough: 0.5, op: 0.94, side: THREE.DoubleSide, map: membraneCard(), emissive: 0x0d3a3c, ei: 0.25 });
  const eyeMat = mat(0xd8fff2, { emissive: 0x5affd8, ei: 3.0, rough: 0.2, map: irisCard(), emissiveMap: irisCard() });

  const root = new THREE.Group();
  g.add(root);
  const body = new THREE.Group();
  root.add(body);

  // ---- the body: one sweep from the fluke stock to the blunt rostrum
  const R = low ? 12 : tier === 'medium' ? 18 : 26;
  const prof = [
    [-10.6, 0.20], [-9.8, 0.46], [-8.8, 0.86], [-7.4, 1.36], [-5.8, 1.94],
    [-4.0, 2.52], [-2.2, 2.92], [-0.6, 3.12], [1.2, 3.10], [3.0, 2.92],
    [4.8, 2.64], [6.4, 2.44], [7.6, 2.32], [8.6, 2.14], [9.4, 1.90],
    [10.0, 1.55], [10.4, 1.05], [10.6, 0.55],
  ];
  const stations = prof.map(([x, r]) => ({ p: V3(x, 0, 0), r, up: 0.94, side: 1.0 }));
  const bodyGeo = sweepGeo(stations, R, {
    uv: [3, 6], capA: true, capB: true,
    deform: (th, i, k, c, s) => {
      // a flat underside, and the ventral pleats of a rorqual's throat
      const down = Math.max(0, -c);
      const pleat = down > 0.45 ? Math.sin(th * 46) * 0.024 * (1 - k * 0.3) : 0;
      return 1 + pleat - down * down * 0.12;
    },
  });
  const torso = new THREE.Mesh(bodyGeo, hide);
  torso.castShadow = !low;
  torso.receiveShadow = true;
  body.add(torso);

  // ---- the lower jaw: a heavy pale plate under the head, with the mouth above it
  body.add(new THREE.Mesh(sweepGeo([
    { p: V3(10.15, -0.95, 0), r: 0.60, up: 0.7, side: 1.15 },
    { p: V3(9.0, -1.35, 0), r: 0.95, up: 0.62, side: 1.25 },
    { p: V3(7.2, -1.85, 0), r: 1.16, up: 0.55, side: 1.30 },
    { p: V3(5.0, -2.18, 0), r: 1.30, up: 0.50, side: 1.35 },
    { p: V3(2.6, -2.42, 0), r: 1.42, up: 0.45, side: 1.40 },
    { p: V3(0.2, -2.55, 0), r: 1.34, up: 0.40, side: 1.40 },
  ], low ? 10 : 16, { uv: [2, 4] }), bellyMat));
  // the mouth line: a dark crease from the snout back along the jaw
  for (const s of [-1, 1]) {
    body.add(new THREE.Mesh(sweepGeo([
      { p: V3(10.2, -0.82, s * 0.34), r: 0.07 },
      { p: V3(9.0, -1.10, s * 1.20), r: 0.075 },
      { p: V3(7.2, -1.58, s * 1.42), r: 0.07 },
      { p: V3(4.6, -2.02, s * 1.58), r: 0.055 },
      { p: V3(2.2, -2.28, s * 1.62), r: 0.03 },
    ], 4, { uv: [1, 1] }), mat(0x14262a, { rough: 0.85 })));
  }
  // the throat pleats: long grooves running back from the chin
  const pleatParts = [];
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const o = (i - (low ? 1.5 : 3)) * 0.42;
    pleatParts.push(sweepGeo([
      { p: V3(8.6, -1.30 + Math.abs(o) * 0.06, o * 0.8), r: 0.055 },
      { p: V3(6.4, -2.02 + Math.abs(o) * 0.05, o), r: 0.06 },
      { p: V3(3.6, -2.40, o * 1.25), r: 0.055 },
      { p: V3(0.4, -2.52, o * 1.4), r: 0.04 },
    ], 4, { uv: [1, 1] }));
  }
  body.add(new THREE.Mesh(merge(pleatParts), mat(0x2c4a4e, { rough: 0.9 })));

  // the blowhole: a raised crater on the crown
  const blow = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.13, 6, 16), bellyMat);
  blow.position.set(6.5, 2.22, 0);
  blow.rotation.x = Math.PI / 2;
  body.add(blow);
  const blowHole = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), mat(0x0a1214, { rough: 1 }));
  blowHole.position.set(6.5, 2.24, 0);
  blowHole.rotation.x = -Math.PI / 2;
  body.add(blowHole);

  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), mat(0x0d1a1c, { rough: 0.6 }));
    socket.position.set(8.35, -0.25, s * 2.10);
    socket.scale.set(1.0, 0.85, 0.5);
    body.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), eyeMat);
    e.position.set(8.45, -0.22, s * 2.16);
    body.add(e);
    const h = halo(0x63f0c8, 0.8, 0.35);
    h.position.copy(e.position);
    body.add(h);
  }

  // ---- the dorsal fin: a swept blade standing on the back
  const dSpine = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    dSpine.push(V3(0.9 - k * 2.0, 2.55 + k * 1.75, 0));
  }
  const dorsal = new THREE.Mesh(bladeGeo(dSpine, (k) => finW(k, 1.15) + 0.04, V3(1, 0, 0)), finMat);
  body.add(dorsal);

  // ---- pectoral fins: long humpback blades, scalloped, hanging out and down
  const fins = [];
  for (const s of [-1, 1]) {
    const fin = new THREE.Group();
    fin.position.set(2.4, -1.75, s * 2.95);
    body.add(fin);
    const spine = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      spine.push(V3(-1.6 * k - 0.4 * Math.pow(k, 2.0), -1.1 * Math.sin(k * 1.15), s * (5.2 * k)));
    }
    const blade = new THREE.Mesh(bladeGeo(spine, (k) => {
      const scallop = 1 + 0.09 * Math.sin(k * 20);
      return finW(k, 1.85) * scallop + 0.08;
    }, V3(1, 0, 0)), finMat);
    fin.add(blade);
    // bone ridge along the leading edge
    fin.add(new THREE.Mesh(sweepGeo(spine.map((p, i) => ({ p, r: 0.26 * (1 - i / 11) })), 6, { uv: [1, 1] }), hide));
    fins.push({ fin, s });
  }

  // ---- the fluke: two swept blades with the notch between them
  const fluke = new THREE.Group();
  fluke.position.x = -10.3;
  body.add(fluke);
  for (const s of [-1, 1]) {
    const spine = [];
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      spine.push(V3(-1.35 * k, Math.sin(k * 0.9) * 0.14, s * (1.0 + 3.6 * k)));
    }
    const blade = new THREE.Mesh(bladeGeo(spine, (k) => finW(k, 1.30), V3(1, 0, 0)), finMat);
    fluke.add(blade);
  }
  const stalk = new THREE.Mesh(sweepGeo([
    { p: V3(0.9, 0, 0), r: 0.55 }, { p: V3(-0.3, 0, 0), r: 0.45 }, { p: V3(-1.3, 0, 0), r: 0.26 },
  ], 8, { uv: [1, 1] }), hide);
  fluke.add(stalk);

  // ---- whiskers: long luminous baleen threads off the jaw
  const whiskers = [];
  for (let i = 0; i < (low ? 4 : 8); i++) {
    const a = (i / (low ? 4 : 8) - 0.5) * 2.2;
    const w = new THREE.Group();
    w.position.set(9.2, -1.35, Math.sin(a) * 1.25);
    const geo = sweepGeo([
      { p: V3(0, 0, 0), r: 0.05 },
      { p: V3(0.5, -0.35, Math.sin(a) * 0.3), r: 0.03 },
      { p: V3(0.9, -1.0, Math.sin(a) * 0.6), r: 0.012 },
    ], 4, { uv: [1, 1] });
    w.add(new THREE.Mesh(geo, glowMat));
    body.add(w);
    whiskers.push(w);
  }

  // the glow it carries into the spore light
  const light = new THREE.PointLight(0x63f0c8, 0, 90, 1.6);
  light.position.set(0, -1.5, 0);
  root.add(light);
  const glowSprites = [];
  for (let i = 0; i < (low ? 3 : 6); i++) {
    const sp = halo(0x63f0c8, 2.2 + i * 0.3, 0.28);
    sp.position.set(6.5 - i * 2.4, -2.0, 0);
    body.add(sp);
    glowSprites.push(sp);
  }
  const rim = rimShell(bodyGeo, 0x7fffe0, low ? 0.10 : 0.16, 1.04);
  body.add(rim);

  return { group: g, body, root, fins, fluke, whiskers, light, glowSprites, fireflies: [], length: 21 };
}

// ===================================================================== the bird
// the World Tree's guardian: an eagle's chest, a hooked beak, and wings that are
// rows of overlapping flight feathers along real bones
function buildBird(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const featherTex = featherCard();
  const gold = mat(0xe6c26a, { rough: 0.42, metal: 0.32, map: featherTex, alphaTest: 0.42, side: THREE.DoubleSide });
  const goldDark = mat(0xb08c3e, { rough: 0.5, metal: 0.28, map: featherTex, alphaTest: 0.42, side: THREE.DoubleSide });
  const plume = plumeSkin();
  const goldSolid = mat(0xe8c877, { rough: 0.52, metal: 0.26, map: plume.map, normalMap: plume.normalMap, roughnessMap: plume.roughnessMap, emissive: 0x3a2606, ei: 0.22, normalScale: 1.1 });
  const goldBone = mat(0xb8963f, { rough: 0.55, metal: 0.28 });
  const aether = mat(0x8ce8ff, { rough: 0.35, metal: 0.1, map: featherTex, alphaTest: 0.42, side: THREE.DoubleSide, emissive: 0x2aa8c8, ei: 1.0 });
  const beak = mat(0x4a3a26, { rough: 0.32, metal: 0.55 });
  const eyeMat = mat(0xffe9a8, { emissive: 0xffc040, ei: 2.6, rough: 0.2, map: irisCard(), emissiveMap: irisCard() });

  const body = new THREE.Group();
  g.add(body);

  // ---- torso: an eagle's keeled chest, deep at the shoulder, narrow at the tail
  const R = low ? 10 : tier === 'medium' ? 14 : 20;
  const torsoGeo = sweepGeo([
    { p: V3(-3.7, -0.05, 0), r: 0.40, up: 0.8 },
    { p: V3(-3.0, 0.00, 0), r: 0.95, up: 0.86 },
    { p: V3(-2.0, 0.06, 0), r: 1.55, up: 0.92 },
    { p: V3(-0.9, 0.10, 0), r: 1.90, up: 0.98 },
    { p: V3(0.3, 0.06, 0), r: 1.92, up: 1.0 },
    { p: V3(1.5, 0.08, 0), r: 1.65, up: 0.98 },
    { p: V3(2.5, 0.22, 0), r: 1.15, up: 0.92 },
    { p: V3(3.0, 0.40, 0), r: 0.70, up: 0.86 },
  ], R, { uv: [4, 4], capA: true });
  const torso = new THREE.Mesh(torsoGeo, goldSolid);
  torso.castShadow = !low;
  body.add(torso);

  // ---- plumage laid over the chest and back in overlapping rows of cards
  const rnd = mulberry32(5);
  const coverParts = [];
  const rows = low ? 4 : 7;
  for (let r = 0; r < rows; r++) {
    const k = r / (rows - 1);
    const x = -2.4 + k * 4.6;
    const rr = 1.05 + Math.sin(k * Math.PI) * 1.0;
    const per = low ? 6 : 12;
    for (let i = 0; i < per; i++) {
      const a = (i / per) * TAU + r * 0.4;
      const base = V3(x, 0.05 + Math.sin(a) * rr * 0.62, Math.cos(a) * rr);
      const dir = V3(-0.55, Math.sin(a) * 0.25 - 0.25, Math.cos(a) * 0.35);
      featherIn(coverParts, base, dir, 0.95 + rnd() * 0.45, 0.8, 0.30, a);
    }
  }
  body.add(new THREE.Mesh(merge(coverParts), goldDark));

  // ---- neck and head
  const neckGeo = sweepGeo([
    { p: V3(2.55, 0.55, 0), r: 1.05, up: 0.9 },
    { p: V3(3.2, 1.30, 0), r: 0.85, up: 0.9 },
    { p: V3(3.9, 2.00, 0), r: 0.66, up: 0.9 },
  ], low ? 8 : 12, { uv: [2, 1] });
  body.add(new THREE.Mesh(neckGeo, goldSolid));
  // the ruff: a collar of long feathers where the neck leaves the chest
  const ruffParts = [];
  for (let i = 0; i < (low ? 10 : 24); i++) {
    const a = (i / (low ? 10 : 24)) * TAU;
    const base = V3(3.05 + Math.cos(a) * 0.05, 1.10 + Math.sin(a) * 0.66, Math.cos(a) * 0.66);
    featherIn(ruffParts, base, V3(-0.75, Math.sin(a) * 0.35 - 0.15, Math.cos(a) * 0.45), 1.35, 0.62, 0.28, a);
  }
  body.add(new THREE.Mesh(merge(ruffParts), goldDark));

  const head = new THREE.Group();
  head.position.set(4.10, 2.30, 0);
  body.add(head);
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.55, -0.18, 0), r: 0.60, up: 0.92 },
    { p: V3(-0.05, 0.04, 0), r: 0.70, up: 0.96 },
    { p: V3(0.50, 0.02, 0), r: 0.56, up: 0.88 },
    { p: V3(0.90, -0.10, 0), r: 0.30 },
  ], low ? 8 : 12, { uv: [2, 1] }), goldSolid));
  // brow ridges and eyes
  for (const s of [-1, 1]) {
    head.add(new THREE.Mesh(sweepGeo([
      { p: V3(0.18, 0.40, s * 0.30), r: 0.16 },
      { p: V3(0.55, 0.36, s * 0.40), r: 0.13 },
      { p: V3(0.92, 0.20, s * 0.34), r: 0.06 },
    ], 6, { uv: [1, 1] }), goldBone));
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat(0x241a0c, { rough: 0.7 }));
    socket.position.set(0.54, 0.20, s * 0.40);
    socket.scale.set(1, 0.9, 0.55);
    head.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), eyeMat);
    e.position.set(0.57, 0.20, s * 0.46);
    head.add(e);
    const h = halo(0xffc040, 0.42, 0.45);
    h.position.copy(e.position);
    head.add(h);
  }
  // the hooked beak: a curved culmen and a hooked tip, with the lower mandible
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(0.80, -0.02, 0), r: 0.31, up: 0.95 },
    { p: V3(1.18, -0.06, 0), r: 0.25, up: 0.9 },
    { p: V3(1.50, -0.20, 0), r: 0.17, up: 0.85 },
    { p: V3(1.68, -0.42, 0), r: 0.05, up: 0.8 },
  ], low ? 6 : 10, { uv: [1, 1] }), beak));
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(0.80, -0.26, 0), r: 0.24, up: 0.5 },
    { p: V3(1.18, -0.31, 0), r: 0.18, up: 0.45 },
    { p: V3(1.48, -0.36, 0), r: 0.06, up: 0.4 },
  ], low ? 5 : 8, { uv: [1, 1] }), beak));
  // nostril
  const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), mat(0x1a1408, { rough: 0.9 }));
  nostril.position.set(1.12, 0.10, 0.12);
  head.add(nostril);
  // crest: five long swept feathers off the crown
  const crestParts = [];
  for (let i = 0; i < (low ? 3 : 6); i++) {
    const base = V3(-0.25, 0.52, (i - 2.5) * 0.10);
    featherIn(crestParts, base, V3(-0.95, 0.28 + i * 0.02, (i - 2.5) * 0.12), 1.5 + i * 0.18, 0.30, 0.10, 0);
  }
  head.add(new THREE.Mesh(merge(crestParts), aether));

  // ---- wings: humerus, forearm, hand, and rows of feathers on real bones
  const wings = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.55, 1.20, s * 1.80);
    body.add(sh);
    const shoulder = V3(0, 0, 0);
    const elbow = V3(0.15, 0.30, s * 1.75);
    const wrist = V3(-0.75, 0.45, s * 3.55);
    const handTip = V3(-1.75, 0.55, s * 4.75);
    const boneParts = [
      sweepGeo([{ p: shoulder, r: 0.34 }, { p: elbow.clone().lerp(shoulder, 0.5), r: 0.28 }, { p: elbow, r: 0.22 }], low ? 6 : 9, { uv: [1, 1] }),
      sweepGeo([{ p: elbow, r: 0.20 }, { p: elbow.clone().lerp(wrist, 0.5), r: 0.16 }, { p: wrist, r: 0.12 }], low ? 5 : 8, { uv: [1, 1] }),
      sweepGeo([{ p: wrist, r: 0.10 }, { p: handTip, r: 0.05 }], low ? 5 : 7, { uv: [1, 1] }),
    ];
    sh.add(new THREE.Mesh(merge(boneParts), goldBone));

    // the wing surface: a broad sheet from the leading edge back to the trailing
    // edge, cambered and scalloped — the feathers are laid on top of it
    const lead = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      lead.push(t < 0.4
        ? shoulder.clone().lerp(elbow, t / 0.4)
        : t < 0.75
          ? elbow.clone().lerp(wrist, (t - 0.4) / 0.35)
          : wrist.clone().lerp(handTip, (t - 0.75) / 0.25));
    }
    const NU = low ? 6 : 10, NV = low ? 4 : 6;
    const wp = [], wuv = [], widx = [];
    const chordAt = (t) => 2.55 - 1.75 * Math.pow(t, 0.85);
    for (let i = 0; i <= NU; i++) {
      const t = i / NU;
      const L = lead[Math.round(t * 10)];
      const ch = chordAt(t);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        // the trailing edge scallops between the feather tips
        const scallop = Math.sin(Math.PI * v) * 0.10 * (1 - t);
        const px = L.x - ch * v - scallop;
        const py = L.y - 0.10 * Math.sin(Math.PI * v) * (1 - t * 0.5) - v * 0.12;
        const pz = L.z + s * (v * 0.16 + Math.sin(Math.PI * v) * 0.05);
        wp.push(px, py, pz);
        wuv.push(v, t);
      }
    }
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
        widx.push(a, c, b, b, c, d);
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
    wg.setIndex(widx);
    wg.computeVertexNormals();
    const wingSheet = new THREE.Mesh(wg, goldSolid);
    wingSheet.castShadow = false;
    sh.add(wingSheet);

    const parts = [];
    // primaries: ten long feathers off the hand, the outer edge of the wing
    const nPrim = low ? 6 : 11;
    for (let i = 0; i < nPrim; i++) {
      const k = i / (nPrim - 1);
      const t = 0.55 + k * 0.45;
      const L = lead[Math.round(t * 10)];
      const base = V3(L.x - chordAt(t) * 0.92, L.y - 0.16, L.z + s * 0.12);
      const dir = V3(-1.0 - k * 0.25, -0.06 - k * 0.10, s * (0.04 + k * 0.30));
      featherIn(parts, base, dir, 3.6 + (1 - k) * 2.2, 0.85, 0.10, s * 0.15);
    }
    // secondaries: nine along the forearm, filling the inner wing
    const nSec = low ? 6 : 10;
    for (let i = 0; i < nSec; i++) {
      const k = i / (nSec - 1);
      const t = 0.04 + k * 0.5;
      const L = lead[Math.round(t * 10)];
      const base = V3(L.x - chordAt(t) * 0.95, L.y - 0.12, L.z + s * 0.08);
      featherIn(parts, base, V3(-1.0, -0.02, s * 0.06), 2.1 + k * 0.9, 0.8, 0.10, 0);
    }
    // coverts: a shorter row laid over the leading edge
    for (let i = 0; i < (low ? 7 : 14); i++) {
      const k = i / 13;
      const L = lead[Math.round(Math.min(1, k * 1.05) * 10)];
      const base = V3(L.x + 0.05, L.y + 0.10, L.z + s * 0.02);
      featherIn(parts, base, V3(-0.85, 0.05, s * 0.10), 1.15, 0.5, 0.16, s * 0.2);
    }
    const wingMesh = new THREE.Mesh(merge(parts), gold);
    wingMesh.castShadow = false;
    sh.add(wingMesh);
    // aether tips: glowing feathers at the very end of the hand
    const edgeParts = [];
    for (let i = 0; i < (low ? 2 : 4); i++) {
      const base = handTip.clone().add(V3(-0.15 - i * 0.06, 0.02, s * 0.06));
      featherIn(edgeParts, base, V3(-1.0 - i * 0.06, 0.02, s * (0.10 + i * 0.12)), 4.6 + i * 0.4, 0.55, 0.05, 0);
    }
    sh.add(new THREE.Mesh(merge(edgeParts), aether));
    wings.push({ sh, tip: sh, s });
  }

  // ---- tail: a fan of long feathers on a short fan-bone
  const tail = new THREE.Group();
  tail.position.set(-3.05, 0.05, 0);
  body.add(tail);
  const tailParts = [];
  const nTail = low ? 5 : 9;
  for (let i = 0; i < nTail; i++) {
    const k = (i / (nTail - 1) - 0.5) * 2;
    const base = V3(0, 0.1, k * 0.22);
    featherIn(tailParts, base, V3(-1.0, -0.02 + Math.abs(k) * 0.05, k * 0.34), 4.6 + (1 - Math.abs(k)) * 1.5, 1.15, 0.04, 0);
  }
  tail.add(new THREE.Mesh(merge(tailParts), gold));
  const tailGlow = new THREE.Mesh(merge([featherGeo(4.2, 0.5, 0.05)]), aether);
  tailGlow.rotation.y = Math.PI;
  tail.add(tailGlow);

  const light = new THREE.PointLight(0xffcf7a, 0, 120, 1.5);
  light.position.set(0, 0, 0);
  g.add(light);
  const rim = rimShell(torsoGeo, 0xffe0a0, low ? 0.08 : 0.14, 1.05);
  body.add(rim);
  return { group: g, body, head, wings, tail, light, span: 24 };
}

// ================================================================== frost dragon
// a wyrm of the ridge: a scaled body from snout to tail tip, ice spines, and a
// bat wing whose membrane hangs between real finger bones
function buildDragon(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const scl = scaleSkin();
  const scaleMat = mat(0x86a0b0, { rough: 0.55, metal: 0.18, map: scl.map, normalMap: scl.normalMap, roughnessMap: scl.roughnessMap, normalScale: 1.2 });
  const scaleDark = mat(0x54707e, { rough: 0.6, metal: 0.2, map: scl.map, normalMap: scl.normalMap, roughnessMap: scl.roughnessMap, normalScale: 1.2 });
  const ice = mat(0x9fd8ef, { emissive: 0x3fa8e0, ei: 0.85, rough: 0.24, metal: 0.25, op: 0.96 });
  const membrane = mat(0x9fc4d4, { rough: 0.55, op: 0.72, side: THREE.DoubleSide, map: membraneCard(), emissive: 0x1c3a4a, ei: 0.45 });
  const eyeMat = mat(0x9fe8ff, { emissive: 0x48c8ff, ei: 3.2, rough: 0.2, map: irisCard(), emissiveMap: irisCard() });
  const claw = mat(0xc8dce6, { rough: 0.32, metal: 0.2 });

  const body = new THREE.Group();
  g.add(body);

  // ---- the body: one sweep, tail to neck base
  const R = low ? 10 : tier === 'medium' ? 16 : 22;
  const prof = [
    [-11.5, 0.10], [-10.4, 0.22], [-9.0, 0.42], [-7.4, 0.68], [-5.6, 0.95],
    [-4.0, 1.30], [-2.6, 1.75], [-1.4, 2.05], [0.0, 2.15], [1.4, 2.05],
    [2.6, 1.80], [3.4, 1.50], [3.9, 1.25],
  ];
  const stations = prof.map(([x, r]) => ({ p: V3(x, -0.35 + Math.max(0, (x - 2)) * 0.25, 0), r, up: 0.92, side: 1.0 }));
  const bodyGeo = sweepGeo(stations, R, {
    uv: [2.5, 7],
    deform: (th, i, k, c, s) => 1 + 0.035 * Math.cos(th * 9) + 0.02 * Math.sin(th * 17 + i * 0.6),
  });
  const torso = new THREE.Mesh(bodyGeo, scaleMat);
  torso.castShadow = !low;
  torso.receiveShadow = true;
  body.add(torso);

  // pale belly plates
  const bellyGeo = sweepGeo(
    prof.filter(([x]) => x > -8).map(([x, r]) => ({
      p: V3(x, -0.35 + Math.max(0, (x - 2)) * 0.25 - r * 0.36, 0), r: r * 0.72, up: 0.5, side: 0.85,
    })), low ? 8 : 14, { uv: [1.5, 6] },
  );
  body.add(new THREE.Mesh(bellyGeo, scaleDark));

  // ---- the dorsal ridge: ice spines along the spine, tallest over the shoulders
  const spineParts = [];
  const nSp = low ? 6 : tier === 'medium' ? 9 : 13;
  for (let i = 0; i < nSp; i++) {
    const k = i / (nSp - 1);
    const x = 3.2 - k * 13.5;
    const y = -0.35 + Math.max(0, (x - 2)) * 0.25 + (1.55 + Math.sin(k * 3.0) * 0.55) * (1 - k * 0.55);
    const h = (0.45 + Math.sin(k * Math.PI) * 1.05) * (i % 2 ? 0.72 : 1.0);
    const geo = new THREE.ConeGeometry(0.22 + (1 - k) * 0.16, h, low ? 4 : 6);
    geo.translate(0, h * 0.5, 0);
    spineParts.push(placed(geo, V3(x, y, 0), new THREE.Euler(-0.35 * (k - 0.5), 0, 0)));
  }
  body.add(new THREE.Mesh(merge(spineParts), ice));

  // ---- the neck: three vertebrae of sweep, carried up to the head
  const neck = new THREE.Group();
  neck.position.set(3.6, 0.85, 0);
  body.add(neck);
  neck.add(new THREE.Mesh(sweepGeo([
    { p: V3(0, 0, 0), r: 1.20, up: 0.95 },
    { p: V3(0.7, 0.9, 0), r: 1.02 },
    { p: V3(1.35, 1.95, 0), r: 0.86 },
    { p: V3(2.0, 2.9, 0), r: 0.72 },
  ], low ? 8 : 12, { uv: [2, 2] }), scaleMat));
  // gular frill: ice fins under the throat
  const frillParts = [];
  for (let i = 0; i < (low ? 3 : 5); i++) {
    const t = i / 5;
    const geo = new THREE.ConeGeometry(0.16, 0.9 + (1 - t) * 0.7, 4);
    geo.translate(0, 0.5, 0);
    frillParts.push(placed(geo, V3(0.55 + t * 1.1, 0.75 + t * 1.9, 0), new THREE.Euler(0.9, 0, 0)));
  }
  neck.add(new THREE.Mesh(merge(frillParts), ice));

  const head = new THREE.Group();
  head.position.set(2.0, 2.9, 0);
  neck.add(head);
  // skull: a long wedge from the brow to the snout tip
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.55, -0.05, 0), r: 0.70, up: 0.95, side: 1.0 },
    { p: V3(0.15, 0.10, 0), r: 0.76, up: 0.92, side: 1.02 },
    { p: V3(0.95, 0.06, 0), r: 0.62, up: 0.82, side: 0.95 },
    { p: V3(1.85, -0.10, 0), r: 0.42, up: 0.75, side: 0.8 },
    { p: V3(2.45, -0.24, 0), r: 0.18, up: 0.7, side: 0.7 },
  ], low ? 8 : 12, { uv: [2, 3] }), scaleMat));
  // the lower jaw, hanging open a little
  const jaw = new THREE.Group();
  jaw.position.set(0.1, -0.28, 0);
  head.add(jaw);
  jaw.rotation.z = -0.16;
  jaw.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.35, 0, 0), r: 0.44, up: 0.55 },
    { p: V3(0.7, -0.06, 0), r: 0.40, up: 0.5 },
    { p: V3(1.7, -0.16, 0), r: 0.26, up: 0.45 },
    { p: V3(2.3, -0.24, 0), r: 0.10, up: 0.4 },
  ], low ? 6 : 9, { uv: [2, 2] }), scaleDark));
  // teeth: two rows of cones along the jaw lines
  const teethParts = [];
  const nT = low ? 7 : 11;
  for (let i = 0; i < nT; i++) {
    const k = i / (nT - 1);
    const x = 0.2 + k * 2.15;
    const w = 0.30 * (1 - k * 0.5);
    for (const s of [-1, 1]) {
      const h = 0.22 + (1 - k) * 0.12;
      const up = new THREE.ConeGeometry(0.055, h, 4);
      up.translate(0, -h * 0.5, 0);
      teethParts.push(placed(up, V3(x, -0.30 - k * 0.05, s * w), new THREE.Euler(0, 0, Math.PI)));
      const lo = new THREE.ConeGeometry(0.05, h * 0.85, 4);
      lo.translate(0, h * 0.42, 0);
      teethParts.push(placed(lo, V3(x + 0.03, -0.30 - k * 0.05, s * (w * 0.86)), new THREE.Euler(0, 0, 0)));
    }
  }
  head.add(new THREE.Mesh(merge(teethParts), claw));
  // nostrils
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mat(0x0b1418, { rough: 0.9 }));
    n.position.set(2.15, 0.02, s * 0.16);
    head.add(n);
  }
  // brow horns: two long curved ice horns swept back
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(sweepGeo([
      { p: V3(0.15, 0.55, s * 0.38), r: 0.17 },
      { p: V3(-0.55, 0.95, s * 0.52), r: 0.12 },
      { p: V3(-1.35, 1.05, s * 0.60), r: 0.07 },
      { p: V3(-2.05, 0.92, s * 0.62), r: 0.02 },
    ], low ? 5 : 7, { uv: [1, 1] }), ice);
    head.add(horn);
    // cheek horn
    const cheek = new THREE.Mesh(sweepGeo([
      { p: V3(0.55, -0.05, s * 0.62), r: 0.10 },
      { p: V3(0.15, 0.08, s * 1.0), r: 0.05 },
      { p: V3(-0.2, 0.10, s * 1.25), r: 0.01 },
    ], 5, { uv: [1, 1] }), ice);
    head.add(cheek);
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), mat(0x0a1418, { rough: 0.8 }));
    socket.position.set(0.72, 0.22, s * 0.52);
    socket.scale.set(1, 0.85, 0.6);
    head.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), eyeMat);
    e.position.set(0.78, 0.22, s * 0.58);
    head.add(e);
    const h = halo(0x62c8ff, 1.1, 0.45);
    h.position.copy(e.position);
    head.add(h);
  }

  // ---- the tail: one sweep to a spade
  const tail = new THREE.Group();
  tail.position.set(-2.8, -0.5, 0);
  body.add(tail);
  tail.add(new THREE.Mesh(sweepGeo([
    { p: V3(0, 0, 0), r: 1.75, up: 0.95 },
    { p: V3(-1.6, -0.10, 0), r: 1.35 },
    { p: V3(-3.4, -0.25, 0), r: 0.95 },
    { p: V3(-5.2, -0.45, 0), r: 0.62 },
    { p: V3(-6.8, -0.65, 0), r: 0.34 },
    { p: V3(-8.0, -0.85, 0), r: 0.14 },
  ], low ? 8 : 12, { uv: [2, 4] }), scaleMat));
  // tail spade
  const spade = new THREE.Mesh(bladeGeo([
    V3(-7.0, -0.7, 0), V3(-7.8, -0.6, 0), V3(-8.6, -0.55, 0), V3(-9.4, -0.62, 0),
  ], [0.2, 0.85, 0.9, 0.1], V3(0, 1, 0)), ice);
  tail.add(spade);
  const tailSpines = [];
  for (let i = 0; i < (low ? 4 : 7); i++) {
    const k = i / (low ? 3 : 6);
    const geo = new THREE.ConeGeometry(0.16, 0.55 + Math.sin(k * Math.PI) * 0.5, 4);
    geo.translate(0, 0.28, 0);
    tailSpines.push(placed(geo, V3(-0.6 - k * 6.2, 0.85 * (1 - k) + 0.1, 0), new THREE.Euler(-0.4, 0, 0)));
  }
  tail.add(new THREE.Mesh(merge(tailSpines), ice));

  // ---- hind legs, folded: the wyrm's ground gear
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(-0.9, -1.5, s * 1.55);
    body.add(hip);
    hip.add(new THREE.Mesh(sweepGeo([
      { p: V3(0, 0, 0), r: 0.72 },
      { p: V3(-0.9, -0.55, s * 0.45), r: 0.55 },
      { p: V3(-1.5, -1.2, s * 0.7), r: 0.38 },
    ], low ? 6 : 8, { uv: [1, 1] }), scaleMat));
    const foot = new THREE.Group();
    foot.position.set(-1.5, -1.2, s * 0.7);
    hip.add(foot);
    const claws = [];
    for (let c = 0; c < 3; c++) {
      const geo = new THREE.ConeGeometry(0.11, 0.5, 4);
      geo.translate(0, 0.25, 0);
      claws.push(placed(geo, V3((c - 1) * 0.28, -0.1, s * 0.2), new THREE.Euler(-1.2, 0, (c - 1) * 0.2)));
    }
    foot.add(new THREE.Mesh(merge(claws), claw));
    legs.push({ hip, foot, s });
  }

  // ---- wings: humerus, forearm, four fingers, and the membrane between them
  const wings = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.7, 1.45, s * 1.75);
    body.add(sh);
    const boneParts = [];
    // arm: shoulder → elbow → wrist
    const shoulderP = V3(0, 0, 0);
    const elbowP = V3(0.5, 0.85, s * 3.6);
    const wristP = V3(-1.2, 0.95, s * 6.4);
    boneParts.push(sweepGeo([{ p: shoulderP, r: 0.52 }, { p: elbowP.clone().lerp(shoulderP, 0.5), r: 0.44 }, { p: elbowP, r: 0.36 }], low ? 6 : 9, { uv: [1, 1] }));
    const elbow = new THREE.Group();
    elbow.position.copy(elbowP);
    sh.add(elbow);
    boneParts.push(sweepGeo([{ p: elbowP, r: 0.34 }, { p: elbowP.clone().lerp(wristP, 0.55), r: 0.26 }, { p: wristP, r: 0.20 }], low ? 5 : 8, { uv: [1, 1] }));
    // thumb claw at the wrist
    const thumb = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.75, 4), claw);
    thumb.position.copy(wristP).add(V3(0.05, 0.15, s * 0.2));
    thumb.rotation.set(s * 0.3, 0, -0.4);
    sh.add(thumb);
    // four fingers from the wrist
    const fingerTips = [];
    const fingerDefs = [
      [V3(-3.6, 0.35, s * 9.6), 0.24],
      [V3(-6.4, -0.55, s * 9.0), 0.20],
      [V3(-8.6, -1.5, s * 7.3), 0.16],
      [V3(-9.6, -2.2, s * 4.6), 0.12],
    ];
    const bones = [];
    for (const [tip, r0] of fingerDefs) {
      const mid = wristP.clone().lerp(tip, 0.55).add(V3(0, 0.1, 0));
      boneParts.push(sweepGeo([{ p: wristP, r: r0 }, { p: mid, r: r0 * 0.62 }, { p: tip, r: 0.02 }], low ? 5 : 7, { uv: [1, 1] }));
      const line = [];
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        line.push(k < 0.55
          ? wristP.clone().lerp(mid, k / 0.55)
          : mid.clone().lerp(tip, (k - 0.55) / 0.45));
      }
      bones.push(line);
      fingerTips.push(tip);
    }
    sh.add(new THREE.Mesh(merge(boneParts), scaleDark));

    // the membrane: one panel between each pair of fingers, plus the flank
    const memParts = [];
    const panel = (lineA, lineB, sag, scallop) => {
      const N = low ? 3 : 5, M = low ? 4 : 7;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const A = lineA[Math.min(lineA.length - 1, Math.round(u * (lineA.length - 1)))];
        const B = lineB[Math.min(lineB.length - 1, Math.round(u * (lineB.length - 1)))];
        for (let j = 0; j <= M; j++) {
          const v = j / M;
          const p = A.clone().lerp(B, v);
          // the panel hangs a little slack and the trailing edge is scalloped
          const drop = sag * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u * 1.15));
          p.y -= drop;
          if (v > 0.92) p.lerp(A, scallop * Math.sin(Math.PI * v) * 0.10);
          pos.push(p.x, p.y, p.z);
          uv.push(v, u);
        }
      }
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < M; j++) {
          const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      memParts.push(gg);
    };
    for (let i = 0; i < bones.length - 1; i++) panel(bones[i], bones[i + 1], 0.55 + i * 0.15, 1.0);
    // the last panel runs from the outermost finger back to the flank
    const flank = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      flank.push(V3(0.2 - k * 2.6, 0.9 - k * 2.3, s * (1.9 + k * 1.4)));
    }
    panel(bones[bones.length - 1], flank, 0.5, 0.8);
    // the leading edge web from shoulder to wrist
    const leadLine = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      leadLine.push(k < 0.5 ? shoulderP.clone().lerp(elbowP, k / 0.5) : elbowP.clone().lerp(wristP, (k - 0.5) / 0.5));
    }
    panel(leadLine, bones[0], 0.25, 0.3);
    const mem = new THREE.Mesh(merge(memParts), membrane);
    sh.add(mem);
    wings.push({ sh, elbow, s });
  }

  const light = new THREE.PointLight(0x74d8ff, 0, 100, 1.4);
  g.add(light);
  const rim = rimShell(bodyGeo, 0x8fe0ff, low ? 0.08 : 0.13, 1.05);
  body.add(rim);
  return { group: g, body, neck, head, tail, wings, legs, light, span: 34 };
}

// ============================================================ sand crustacean
function buildCrab(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const chit = chitinSkin();
  const shell = mat(0xa9773f, { rough: 0.72, metal: 0.1, map: chit.map, normalMap: chit.normalMap, roughnessMap: chit.roughnessMap, normalScale: 1.25 });
  const shellDark = mat(0x7a5028, { rough: 0.8, map: chit.map, normalMap: chit.normalMap, roughnessMap: chit.roughnessMap, normalScale: 1.2 });
  const shellPale = mat(0xc9a06a, { rough: 0.68, map: chit.map, normalMap: chit.normalMap, roughnessMap: chit.roughnessMap });
  const sandMat = mat(0xc2a06c, { rough: 1.0 });
  const eyeMat = mat(0x1c1410, { rough: 0.22, metal: 0.15 });

  const body = new THREE.Group();
  g.add(body);

  // ---- carapace: a lathed dome, fluted and banded like a crab's back
  const R = low ? 12 : tier === 'medium' ? 18 : 26;
  // the profile runs from the rim up to the crown, so the lathe's normals face out
  const profile = [
    [4.45, -0.62], [4.58, 0.0], [4.48, 0.55], [4.15, 1.15], [3.60, 1.72],
    [2.85, 2.15], [1.90, 2.42], [0.90, 2.55], [0.10, 2.58],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const caraGeo = new THREE.LatheGeometry(profile, R);
  {
    const p = caraGeo.attributes.position;
    const uvA = caraGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const th = Math.atan2(z, x);
      const rr = Math.hypot(x, z) || 0.001;
      const v = uvA.getY(i);
      const band = 1 + 0.075 * Math.sin(v * Math.PI * 3.2 + 0.6) + 0.035 * Math.cos(th * 9);
      const lobe = 1 + 0.06 * Math.cos(th * 2 + 1.1);
      p.setX(i, (x / rr) * rr * band * lobe * 1.22);
      p.setZ(i, (z / rr) * rr * band * lobe * 0.98);
      p.setY(i, y + Math.sin(th * 4 + v * 6) * 0.05);
      uvA.setXY(i, uvA.getX(i) * 3, uvA.getY(i) * 2);
    }
    caraGeo.computeVertexNormals();
  }
  const cara = new THREE.Mesh(caraGeo, shell);
  cara.castShadow = !low;
  cara.receiveShadow = true;
  body.add(cara);

  // the rim: a heavy flanged edge with spines
  const rimParts = [];
  for (let i = 0; i < (low ? 10 : 20); i++) {
    const a = (i / (low ? 10 : 20)) * TAU;
    const geo = new THREE.ConeGeometry(0.22, 0.9 + (i % 3) * 0.35, 5);
    geo.translate(0, 0.45, 0);
    const r = 4.4;
    const geo2 = placed(geo, V3(Math.cos(a) * r * 1.2, -0.28, Math.sin(a) * r * 0.95), new THREE.Euler(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.6));
    rimParts.push(geo2);
  }
  body.add(new THREE.Mesh(merge(rimParts), shellDark));

  // the underside: overlapping abdominal plates
  const bellyParts = [];
  for (let i = 0; i < (low ? 4 : 6); i++) {
    const k = i / (low ? 4 : 6);
    const w = 3.6 * (1 - k * 0.45);
    const y = -0.55 - k * 0.55;
    const z = -1.4 + k * 1.9;
    const geo = new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI * 0.5);
    geo.scale(w, 0.55, 1.5);
    bellyParts.push(placed(geo, V3(0, y, z), new THREE.Euler(Math.PI, 0, 0)));
  }
  body.add(new THREE.Mesh(merge(bellyParts), shellPale));

  // ---- eyes on stalks
  for (const s of [-1, 1]) {
    body.add(new THREE.Mesh(sweepGeo([
      { p: V3(s * 1.35, 1.50, 2.70), r: 0.19 },
      { p: V3(s * 1.62, 2.25, 2.95), r: 0.15 },
      { p: V3(s * 1.72, 2.62, 3.02), r: 0.14 },
    ], low ? 5 : 7, { uv: [1, 1] }), shellDark));
    // the eye itself: a dark compound dome with a warm sheen
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), eyeMat);
    e.position.set(s * 1.74, 2.72, 3.04);
    e.scale.set(1, 0.95, 1);
    body.add(e);
    // a wet highlight so the eye reads as an eye, not a bead
    const spark = halo(0xfff0d0, 0.30, 0.8);
    spark.position.set(s * 1.62, 2.84, 3.22);
    body.add(spark);
    const h = halo(0xffb050, 0.62, 0.22);
    h.position.copy(e.position);
    body.add(h);
  }

  // ---- the mouthparts: a cluster of small jointed plates under the front
  const mouthParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const geo = new THREE.ConeGeometry(0.16, 0.7, 4);
    geo.translate(0, 0.35, 0);
    mouthParts.push(placed(geo, V3(Math.cos(a) * 0.55, 0.15, 3.45 + Math.sin(a) * 0.3), new THREE.Euler(1.3, 0, a)));
  }
  body.add(new THREE.Mesh(merge(mouthParts), shellDark));

  // ---- claws: a heavy pair, arm, palm, fixed finger and dactyl
  const claws = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 3.05, 0.35, 2.05);
    body.add(sh);
    const armMaterials = shell;
    sh.add(new THREE.Mesh(sweepGeo([
      { p: V3(0, 0, 0), r: 0.58 },
      { p: V3(s * 0.75, 0.10, 1.15), r: 0.50 },
      { p: V3(s * 1.35, 0.25, 2.35), r: 0.44 },
    ], low ? 6 : 9, { uv: [1, 1] }), armMaterials));
    const claw = new THREE.Group();
    claw.position.set(s * 1.35, 0.25, 2.35);
    sh.add(claw);
    // palm
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 10), shell);
    palm.scale.set(1.05, 0.92, 1.35);
    palm.castShadow = !low;
    claw.add(palm);
    // fixed finger
    claw.add(new THREE.Mesh(sweepGeo([
      { p: V3(0, 0.25, 0.7), r: 0.42, up: 0.8 },
      { p: V3(0, 0.30, 1.7), r: 0.30, up: 0.7 },
      { p: V3(0, 0.20, 2.7), r: 0.16, up: 0.6 },
      { p: V3(0, 0.05, 3.1), r: 0.03 },
    ], low ? 6 : 9, { uv: [1, 2] }), shellDark));
    // movable dactyl
    const dact = new THREE.Mesh(sweepGeo([
      { p: V3(0, -0.25, 0.7), r: 0.38, up: 0.8 },
      { p: V3(0, -0.42, 1.7), r: 0.26, up: 0.7 },
      { p: V3(0, -0.35, 2.6), r: 0.13, up: 0.6 },
      { p: V3(0, -0.12, 3.0), r: 0.03 },
    ], low ? 6 : 9, { uv: [1, 2] }), shellPale);
    claw.add(dact);
    // teeth on the gripping edges
    const tParts = [];
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      const geo = new THREE.ConeGeometry(0.09, 0.24, 4);
      geo.translate(0, 0.12, 0);
      tParts.push(placed(geo, V3(0, 0.12 + k * 0.02, 1.0 + k * 1.5), new THREE.Euler(0, 0, Math.PI)));
    }
    claw.add(new THREE.Mesh(merge(tParts), shellPale));
    // spines on the palm
    const sp = [];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.ConeGeometry(0.10, 0.42, 4);
      geo.translate(0, 0.21, 0);
      sp.push(placed(geo, V3(s * (0.75 - i * 0.1), 0.55, 0.2 + i * 0.45), new THREE.Euler(0, 0, -s * 0.9)));
    }
    claw.add(new THREE.Mesh(merge(sp), shellDark));
    claws.push({ sh, claw, s });
  }

  // ---- walking legs: four pairs, each with a coxa, femur, tibia and dactyl
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < (low ? 3 : 4); i++) {
      const hip = new THREE.Group();
      hip.position.set(s * 3.5, -0.1, -1.9 + i * 1.35);
      body.add(hip);
      const spread = 0.45 + i * 0.1;
      hip.add(new THREE.Mesh(sweepGeo([
        { p: V3(0, 0, 0), r: 0.30 },
        { p: V3(s * 1.3, 0.25, 0), r: 0.26 },
        { p: V3(s * 2.3, -0.35, 0), r: 0.21 },
      ], low ? 5 : 7, { uv: [1, 1] }), shellDark));
      const knee = new THREE.Group();
      knee.position.set(s * 2.3, -0.35, 0);
      hip.add(knee);
      knee.add(new THREE.Mesh(sweepGeo([
        { p: V3(0, 0, 0), r: 0.21 },
        { p: V3(s * 0.9, -1.5, -i * 0.1), r: 0.17 },
        { p: V3(s * 1.5, -2.9 - spread, -i * 0.2), r: 0.10 },
      ], low ? 5 : 7, { uv: [1, 1] }), shell));
      const foot = new THREE.Group();
      foot.position.set(s * 1.5, -2.9 - spread, -i * 0.2);
      knee.add(foot);
      const clawParts = [];
      const geo = new THREE.ConeGeometry(0.10, 0.55, 4);
      geo.translate(0, 0.27, 0);
      clawParts.push(placed(geo, V3(0, 0, 0), new THREE.Euler(-0.2, 0, s * 2.4)));
      foot.add(new THREE.Mesh(merge(clawParts), shellDark));
      legs.push({ hip, knee, s, i });
    }
  }

  // ---- the sand it pushes ahead of it
  const mound = new THREE.Mesh(new THREE.SphereGeometry(3.2, 14, 8, 0, TAU, 0, Math.PI * 0.5), sandMat);
  mound.scale.set(1.15, 0.42, 1.05);
  mound.position.y = -1.85;
  g.add(mound);
  const wake = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.26, 6, 26), sandMat);
  wake.rotation.x = Math.PI / 2;
  wake.position.y = 0.06;
  g.add(wake);
  return { group: g, body, mound, wake, claws, legs, length: 12 };
}

// ================================================================ crystal lizard
// a salamander of the deep rock: flat four-footed body, a crystal colony on its
// back, and a skin that lights its own way in the dark
function buildLizard(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const basalt = basaltSkin();
  const hide = mat(0x6a6680, { rough: 0.78, metal: 0.05, map: basalt.map, normalMap: basalt.normalMap, roughnessMap: basalt.roughnessMap, emissive: 0x2fd8ff, ei: 0.55, emissiveMap: basalt.emissiveMap, normalScale: 1.2 });
  const hideDark = mat(0x4a4658, { rough: 0.85, map: basalt.map, normalMap: basalt.normalMap, roughnessMap: basalt.roughnessMap, emissive: 0x1f9ad0, ei: 0.35, emissiveMap: basalt.emissiveMap });
  const crystal = mat(0xa8e4f5, { emissive: 0x35c8ee, ei: 1.5, rough: 0.16, metal: 0.25, op: 0.94, flat: true });
  const violet = mat(0xc9aeef, { emissive: 0x7a44d8, ei: 1.2, rough: 0.2, metal: 0.2, op: 0.94, flat: true });
  const eyeMat = mat(0xfff2a8, { emissive: 0xffd04a, ei: 3.4, rough: 0.2, map: irisCard(), emissiveMap: irisCard() });

  const body = new THREE.Group();
  g.add(body);

  // ---- the body: one flat sweep from tail tip to snout
  const R = low ? 10 : tier === 'medium' ? 14 : 20;
  const prof = [
    [-5.6, 0.05], [-5.0, 0.16], [-4.2, 0.30], [-3.2, 0.46], [-2.2, 0.62],
    [-1.2, 0.74], [-0.2, 0.80], [0.7, 0.74], [1.35, 0.62], [1.8, 0.52], [2.1, 0.44],
  ];
  const stations = prof.map(([x, r], i) => ({ p: V3(x, 0.42 - Math.max(0, x) * 0.02, 0), r, up: 0.62, side: 1.0 }));
  const bodyGeo = sweepGeo(stations, R, {
    uv: [2, 5],
    deform: (th, i, k, c, s) => 1 + 0.05 * Math.cos(th * 8) + 0.025 * Math.sin(th * 15 + i),
  });
  const torso = new THREE.Mesh(bodyGeo, hide);
  torso.castShadow = !low;
  torso.receiveShadow = true;
  body.add(torso);

  // the dorsal scutes: a row of flattened plates down the spine
  const scuteParts = [];
  for (let i = 0; i < (low ? 7 : 13); i++) {
    const k = i / (low ? 6 : 12);
    const x = 1.4 - k * 5.6;
    const r = lerp(0.52, 0.10, k);
    const geo = new THREE.SphereGeometry(1, 8, 6, 0, TAU, 0, Math.PI * 0.5);
    geo.scale(r * 0.9, r * 0.5, r * 0.7);
    scuteParts.push(placed(geo, V3(x, 0.42 + r * 0.45, 0), new THREE.Euler(0, 0, 0)));
  }
  body.add(new THREE.Mesh(merge(scuteParts), hideDark));

  // ---- the crystal colony: prisms of every size growing out of the back
  const crystalGeo = (r, h) => {
    const gg = new THREE.LatheGeometry([
      new THREE.Vector2(0.0001, 0), new THREE.Vector2(r, 0.02), new THREE.Vector2(r * 1.02, h * 0.62),
      new THREE.Vector2(r * 0.72, h * 0.86), new THREE.Vector2(0.0001, h),
    ], 6);
    return gg;
  };
  const cParts = [], vParts = [];
  const rnd = mulberry32(77);
  const clusters = low ? 5 : 9;
  const bigCrystals = [];
  for (let i = 0; i < clusters; i++) {
    const k = i / (clusters - 1);
    const x = 1.1 - k * 5.1;
    const r0 = lerp(0.7, 0.25, k);
    const n = low ? 2 : 3 + (i % 2);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + i;
      const tilt = 0.25 + rnd() * 0.55;
      const h = (0.55 + rnd() * 1.5) * lerp(1.0, 0.45, k);
      const cr = 0.10 + rnd() * 0.14;
      const geo = crystalGeo(cr, h);
      const px = x + Math.cos(a) * r0 * 0.55;
      const pz = Math.sin(a) * r0 * 0.75;
      const py = 0.42 + 0.34 - Math.abs(Math.sin(a)) * 0.05;
      const g2 = placed(geo, V3(px, py, pz), new THREE.Euler(Math.sin(a) * tilt, rnd() * TAU, -Math.cos(a) * tilt));
      (i % 4 === 3 ? vParts : cParts).push(g2);
      if (j === 0 && i % 2 === 0) bigCrystals.push({ x: px, y: py + h, z: pz, h });
    }
  }
  body.add(new THREE.Mesh(merge(cParts), crystal));
  body.add(new THREE.Mesh(merge(vParts), violet));
  for (const b of bigCrystals) {
    const h = halo(0x7ff4ff, 1.6 + b.h * 0.9, 0.42);
    h.position.set(b.x, b.y, b.z);
    body.add(h);
  }

  // ---- the head: a lizard's wedge, brow ridges, jaw and a flicking tongue
  const head = new THREE.Group();
  head.position.set(2.15, 0.38, 0);
  body.add(head);
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.2, 0.05, 0), r: 0.46, up: 0.7, side: 1.0 },
    { p: V3(0.3, 0.10, 0), r: 0.44, up: 0.66, side: 1.0 },
    { p: V3(0.75, 0.02, 0), r: 0.33, up: 0.6, side: 0.95 },
    { p: V3(1.1, -0.08, 0), r: 0.19, up: 0.55, side: 0.85 },
    { p: V3(1.28, -0.14, 0), r: 0.06, up: 0.5, side: 0.8 },
  ], low ? 8 : 12, { uv: [2, 2] }), hide));
  // jaw line
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.15, -0.14, 0), r: 0.30, up: 0.4 },
    { p: V3(0.55, -0.18, 0), r: 0.26, up: 0.35 },
    { p: V3(1.15, -0.20, 0), r: 0.10, up: 0.3 },
  ], low ? 6 : 9, { uv: [2, 1] }), hideDark));
  // eyes
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), mat(0x11121a, { rough: 0.6 }));
    socket.position.set(0.32, 0.16, s * 0.36);
    socket.scale.set(1, 0.9, 0.7);
    head.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), eyeMat);
    e.position.set(0.34, 0.16, s * 0.42);
    head.add(e);
    const h = halo(0xffd04a, 0.9, 0.5);
    h.position.copy(e.position);
    head.add(h);
    // brow horn
    const horn = new THREE.Mesh(crystalGeo(0.10, 0.55), crystal);
    horn.position.set(0.06, 0.30, s * 0.30);
    horn.rotation.set(-s * 0.5, 0, 0.5);
    head.add(horn);
  }
  // nostril glows
  for (const s of [-1, 1]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), mat(0x0b0c12, { rough: 0.9 }));
    n.position.set(1.08, 0.02, s * 0.13);
    head.add(n);
  }
  // forked tongue
  const tongue = new THREE.Group();
  tongue.position.set(1.2, -0.16, 0);
  head.add(tongue);
  for (const s of [-1, 1]) {
    const geo = sweepGeo([
      { p: V3(0, 0, 0), r: 0.035 },
      { p: V3(0.3, -0.02, s * 0.05), r: 0.022 },
      { p: V3(0.55, -0.04, s * 0.13), r: 0.006 },
    ], 4, { uv: [1, 1] });
    tongue.add(new THREE.Mesh(geo, mat(0xb04a6a, { rough: 0.5, emissive: 0x551122, ei: 0.6 })));
  }
  // chin crystals
  for (let i = 0; i < (low ? 2 : 4); i++) {
    const c = new THREE.Mesh(crystalGeo(0.07, 0.3 + i * 0.05), violet);
    c.position.set(-0.3 - i * 0.16, -0.22, (i - 1.5) * 0.16);
    c.rotation.set(0, 0, 2.6);
    head.add(c);
  }

  // ---- the tail: a long tapering sweep with a crystal fan at the tip
  const tail = new THREE.Group();
  tail.position.set(-5.4, 0.42, 0);
  body.add(tail);
  tail.add(new THREE.Mesh(sweepGeo([
    { p: V3(0, 0, 0), r: 0.22, up: 0.7 },
    { p: V3(-1.0, -0.03, 0.05), r: 0.16, up: 0.7 },
    { p: V3(-2.1, -0.05, 0.2), r: 0.11, up: 0.7 },
    { p: V3(-3.1, -0.04, 0.45), r: 0.055, up: 0.7 },
    { p: V3(-3.7, -0.02, 0.6), r: 0.012 },
  ], low ? 6 : 9, { uv: [2, 3] }), hide));
  for (let i = 0; i < (low ? 2 : 4); i++) {
    const c = new THREE.Mesh(crystalGeo(0.05 + i * 0.02, 0.35 + i * 0.1), i % 2 ? violet : crystal);
    c.position.set(-2.4 - i * 0.35, 0.06, 0.3 + i * 0.08);
    c.rotation.set(0.3, 0, 1.1 + i * 0.2);
    tail.add(c);
  }

  // ---- four splayed legs with gripping toes
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const hip = new THREE.Group();
      hip.position.set(i === 0 ? 1.05 : -1.75, 0.34, s * 0.72);
      body.add(hip);
      hip.add(new THREE.Mesh(sweepGeo([
        { p: V3(0, 0, 0), r: 0.24 },
        { p: V3(s * 0.15, -0.10, s * 0.75), r: 0.18 },
        { p: V3(s * 0.30, -0.28, s * 1.25), r: 0.11 },
      ], low ? 5 : 7, { uv: [1, 1] }), hideDark));
      const knee = new THREE.Group();
      knee.position.set(s * 0.30, -0.28, s * 1.25);
      hip.add(knee);
      knee.add(new THREE.Mesh(sweepGeo([
        { p: V3(0, 0, 0), r: 0.10 },
        { p: V3(0.10, -0.22, s * 0.35), r: 0.07 },
        { p: V3(0.15, -0.34, s * 0.62), r: 0.04 },
      ], low ? 4 : 6, { uv: [1, 1] }), hide));
      const foot = new THREE.Group();
      foot.position.set(0.15, -0.34, s * 0.62);
      knee.add(foot);
      const toes = [];
      for (let t = 0; t < 4; t++) {
        const a = (t - 1.5) * 0.4;
        toes.push(sweepGeo([
          { p: V3(0, 0, 0), r: 0.045 },
          { p: V3(Math.sin(a) * 0.22, -0.02, s * Math.cos(a) * 0.18), r: 0.028 },
          { p: V3(Math.sin(a) * 0.38, -0.04, s * Math.cos(a) * 0.34), r: 0.01 },
        ], 4, { uv: [1, 1] }));
      }
      foot.add(new THREE.Mesh(merge(toes), hideDark));
      legs.push({ hip, knee, s, i });
    }
  }

  // the light and rim that keep it legible in the dark
  const light = new THREE.PointLight(0x62e8ff, 0, 34, 1.5);
  light.position.set(0, 0.8, 0);
  g.add(light);
  const rim = rimShell(bodyGeo, 0x6fe0ff, low ? 0.20 : 0.26, 1.07);
  body.add(rim);
  const headRim = rimShell(head.children[0].geometry, 0x8ff0ff, low ? 0.18 : 0.22, 1.10);
  head.add(headRim);

  return { group: g, body, head, tail, legs, light, tongue, length: 10 };
}

// ================================================================== lake serpent
// a lake dragon: one continuous tube bending through the water, a horned head
function buildSerpent(tier) {
  const g = new THREE.Group();
  const low = (tier === 'low' || tier === 'ultra');
  const scl = scaleSkin();
  const hide = mat(0x2f8f86, { rough: 0.5, metal: 0.12, map: scl.map, normalMap: scl.normalMap, roughnessMap: scl.roughnessMap, emissive: 0x0a3a3a, ei: 0.5, normalScale: 1.15 });
  const hideDark = mat(0x1d6a68, { rough: 0.55, metal: 0.1, map: scl.map, normalMap: scl.normalMap, roughnessMap: scl.roughnessMap, emissive: 0x083030, ei: 0.4 });
  const finMat = mat(0x86dcc6, { emissive: 0x2f9c84, ei: 0.9, rough: 0.4, op: 0.72, side: THREE.DoubleSide, map: membraneCard() });
  const eyeMat = mat(0xd8ffe8, { emissive: 0x50ffb0, ei: 3.4, rough: 0.2, map: irisCard(), emissiveMap: irisCard() });

  const body = new THREE.Group();
  g.add(body);
  // the spine the tube is rebuilt along every frame
  const N = low ? 30 : tier === 'medium' ? 40 : 52;
  const RAD = low ? 8 : 12;
  const LEN = 1.15;
  const spine = [];
  const radii = [];
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    spine.push(V3(-i * LEN, 0, 0));
    radii.push(1.42 * (1 - 0.80 * Math.pow(k, 1.25)) + 0.10);
  }
  const pos = new Float32Array(N * (RAD + 1) * 3);
  const uv = new Float32Array(N * (RAD + 1) * 2);
  const idx = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j <= RAD; j++) {
      const o = (i * (RAD + 1) + j);
      uv[o * 2] = j / RAD;
      uv[o * 2 + 1] = (i / (N - 1)) * 9;
    }
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + 1, c = a + RAD + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  bodyGeo.setIndex(idx);
  bodyGeo.computeVertexNormals();
  const tube = new THREE.Mesh(bodyGeo, hide);
  tube.frustumCulled = false;
  tube.castShadow = false;
  body.add(tube);
  // the dorsal fin: a ribbon riding the spine, rebuilt with the body
  const FINH = low ? 2 : 3;
  const finPos = new Float32Array(N * FINH * 3);
  const finUV = new Float32Array(N * FINH * 2);
  const finIdx = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < FINH; j++) {
      const o = i * FINH + j;
      finUV[o * 2] = j / (FINH - 1);
      finUV[o * 2 + 1] = i / (N - 1) * 6;
    }
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < FINH - 1; j++) {
      const a = i * FINH + j, b = a + 1, c = a + FINH, d = c + 1;
      finIdx.push(a, b, c, b, d, c);
    }
  }
  const finGeo = new THREE.BufferGeometry();
  finGeo.setAttribute('position', new THREE.BufferAttribute(finPos, 3));
  finGeo.setAttribute('uv', new THREE.BufferAttribute(finUV, 2));
  finGeo.setIndex(finIdx);
  finGeo.computeVertexNormals();
  const fin = new THREE.Mesh(finGeo, finMat);
  fin.frustumCulled = false;
  body.add(fin);

  // ---- lay the tube along a spine: one continuous surface, no beads
  const lay = (pts, finH = FINH) => {
    const posA = bodyGeo.attributes.position.array;
    const fA = finGeo.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const p = pts[i];
      const a2 = pts[Math.max(0, i - 1)], b2 = pts[Math.min(N - 1, i + 1)];
      const tx = b2.x - a2.x, ty = b2.y - a2.y, tz = b2.z - a2.z;
      const tl = Math.hypot(tx, ty, tz) || 1;
      _t.set(tx / tl, ty / tl, tz / tl);
      _s2.set(-_t.z, 0, _t.x);
      if (_s2.lengthSq() < 1e-6) _s2.set(1, 0, 0);
      _s2.normalize();
      _u2.crossVectors(_s2, _t).normalize();
      const sx = _s2.x, sz = _s2.z;
      const nX = _u2.x, nY = _u2.y, nZ = _u2.z;
      const r = radii[i];
      for (let j = 0; j <= RAD; j++) {
        const th = (j / RAD) * TAU;
        const c = Math.cos(th), s = Math.sin(th);
        const o = (i * (RAD + 1) + j) * 3;
        posA[o] = p.x + nX * c * r * 0.92 + sx * s * r;
        posA[o + 1] = p.y + nY * c * r * 0.92;
        posA[o + 2] = p.z + nZ * c * r * 0.92 + sz * s * r;
      }
      const finHgt = 0.22 + 0.62 * Math.sin(Math.PI * Math.min(1, (i / (N - 1)) * 2.2));
      for (let j = 0; j < finH; j++) {
        const hk = j / (finH - 1);
        const o = (i * finH + j) * 3;
        fA[o] = p.x + nX * (r * 0.94 + hk * finHgt);
        fA[o + 1] = p.y + nY * (r * 0.94 + hk * finHgt);
        fA[o + 2] = p.z + nZ * (r * 0.94 + hk * finHgt);
      }
    }
    bodyGeo.attributes.position.needsUpdate = true;
    bodyGeo.computeVertexNormals();
    finGeo.attributes.position.needsUpdate = true;
    finGeo.computeVertexNormals();
  };

  // ---- the head
  const head = new THREE.Group();
  body.add(head);
  head.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.9, -0.05, 0), r: 1.20, up: 0.85, side: 1.0 },
    { p: V3(-0.2, 0.10, 0), r: 1.45, up: 0.9, side: 1.05 },
    { p: V3(0.7, 0.05, 0), r: 1.25, up: 0.8, side: 1.0 },
    { p: V3(1.6, -0.18, 0), r: 0.80, up: 0.7, side: 0.85 },
    { p: V3(2.2, -0.34, 0), r: 0.36, up: 0.6, side: 0.7 },
    { p: V3(2.5, -0.42, 0), r: 0.08 },
  ], low ? 8 : 12, { uv: [2, 3] }), hide));
  // the jaw
  const jaw = new THREE.Group();
  jaw.position.set(0.1, -0.55, 0);
  head.add(jaw);
  jaw.rotation.z = -0.12;
  jaw.add(new THREE.Mesh(sweepGeo([
    { p: V3(-0.4, 0, 0), r: 0.62, up: 0.45 },
    { p: V3(0.8, -0.05, 0), r: 0.55, up: 0.42 },
    { p: V3(1.9, -0.20, 0), r: 0.30, up: 0.36 },
    { p: V3(2.45, -0.30, 0), r: 0.08, up: 0.3 },
  ], low ? 6 : 9, { uv: [2, 2] }), hideDark));
  const tParts = [];
  for (let i = 0; i < (low ? 6 : 10); i++) {
    const k = i / (low ? 5 : 9);
    for (const s of [-1, 1]) {
      const h = 0.20 + (1 - k) * 0.14;
      const geo = new THREE.ConeGeometry(0.06, h, 4);
      geo.translate(0, -h * 0.5, 0);
      tParts.push(placed(geo, V3(0.4 + k * 1.9, -0.42 - k * 0.2, s * (0.55 - k * 0.28)), new THREE.Euler(0, 0, Math.PI)));
    }
  }
  head.add(new THREE.Mesh(merge(tParts), mat(0xe8ffe8, { rough: 0.3, metal: 0.2 })));
  // eyes
  for (const s of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), mat(0x0a1a18, { rough: 0.6 }));
    socket.position.set(0.55, 0.42, s * 1.00);
    socket.scale.set(1, 0.9, 0.6);
    head.add(socket);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), eyeMat);
    e.position.set(0.62, 0.44, s * 1.06);
    head.add(e);
    const h = halo(0x50ffb0, 1.2, 0.5);
    h.position.copy(e.position);
    head.add(h);
  }
  // horns: two swept-back spikes
  for (const s of [-1, 1]) {
    head.add(new THREE.Mesh(sweepGeo([
      { p: V3(-0.35, 0.75, s * 0.55), r: 0.16 },
      { p: V3(-1.1, 1.25, s * 0.75), r: 0.10 },
      { p: V3(-1.9, 1.35, s * 0.85), r: 0.02 },
    ], low ? 5 : 7, { uv: [1, 1] }), finMat));
    // gill fins, three per side
    for (let i = 0; i < (low ? 2 : 3); i++) {
      const k = i / 3;
      const spineG = [];
      for (let j = 0; j <= 4; j++) {
        const t = j / 4;
        spineG.push(V3(-0.9 - k * 0.7 - t * 0.5, 0.2 - t * 0.3, s * (1.0 + t * (1.4 - k * 0.3))));
      }
      head.add(new THREE.Mesh(bladeGeo(spineG, (t) => finW(t, 0.62) * (1 - k * 0.18), V3(0, 1, 0)), finMat));
    }
    // barbel: a long whisker off the jaw
    const barbel = new THREE.Mesh(sweepGeo([
      { p: V3(1.7, -0.55, s * 0.85), r: 0.09 },
      { p: V3(2.3, -1.1, s * 1.35), r: 0.06 },
      { p: V3(2.6, -1.9, s * 1.8), r: 0.02 },
    ], 5, { uv: [1, 1] }), finMat);
    head.add(barbel);
  }
  // crest fin behind the skull
  head.add(new THREE.Mesh(bladeGeo([
    V3(-0.9, 1.0, 0), V3(-1.5, 1.55, 0), V3(-2.1, 1.55, 0),
  ], [finW(0, 0.55), finW(0.5, 0.75), finW(1, 0.25)], V3(0, 0, 1)), finMat));

  const light = new THREE.PointLight(0x50ffb0, 0, 44, 1.5);
  g.add(light);

  // a resting straight body, so the beast is whole even before its first swim
  lay(spine.map((p) => ({ x: p.x, y: p.y, z: p.z })));

  return { group: g, body, head, tube, fin, light, N, RAD, LEN, radii, bodyGeo, finGeo, finH: FINH, lay, length: N * LEN };
}

// the builders, for a still-life page (the game itself only uses the class)
export const BEAST_BUILDERS = {
  ent: buildEnt, whale: buildWhale, bird: buildBird, dragon: buildDragon,
  crab: buildCrab, lizard: buildLizard, serpent: buildSerpent,
};

// ===================================================================== helpers
// the loop each walker follows, sampled from the heightfield
function loopPath(cx, cz, r, n = 8, phase = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * TAU;
    const rr = r * (1 + 0.16 * noise2(Math.cos(a) * 2.3 + cx * 0.01, Math.sin(a) * 2.3 + cz * 0.01));
    const x = cx + Math.cos(a) * rr;
    const z = cz + Math.sin(a) * rr;
    pts.push({ x, z, y: terrainHeight(x, z) });
  }
  return pts;
}

function sampleLoop(pts, u) {
  const n = pts.length;
  const f = ((u % 1) + 1) % 1 * n;
  const i = Math.floor(f), k = f - i;
  const a = pts[i % n], b = pts[(i + 1) % n];
  return {
    x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), y: lerp(a.y, b.y, k),
    tx: b.x - a.x, tz: b.z - a.z,
  };
}

// where each beast keeps to: the map and the relics read this table too
export const BEASTS = {
  ent: { x: -550, z: -172, r: 44, cull: 620, key: 'ent' },
  whale: { x: GROVE.x, z: GROVE.z, r: 70, cull: 520, key: 'whale' },
  bird: { x: GREAT.x, z: GREAT.z, r: 86, cull: 700, key: 'bird' },
  dragon: { x: MOUNTAIN.x, z: MOUNTAIN.z, r: 104, cull: 820, key: 'dragon' },
  crab: { x: 826, z: 44, r: 62, cull: 480, key: 'crab' },
  lizard: { x: -345, z: -352, r: 30, cull: 260, key: 'lizard' },
  serpent: { x: WORLD.lake.x, z: WORLD.lake.z, r: 58, cull: 460, key: 'serpent' },
};

// ==================================================================== the class
export class Beasts {
  constructor(scene, field, tierName = 'medium', opts = {}) {
    this.scene = scene;
    this.field = field;
    this.tier = tierName;
    this.cave = opts.cave || null;
    this.time = 0;
    this.active = true;
    this.reactions = {};
    this.onFootstep = null;
    this.onDust = null;
    this.onSpark = null;
    this.onCall = null;
    this.onMist = null;
    this.list = [];

    this.root = new THREE.Group();
    this.root.name = 'beasts';
    scene.add(this.root);

    this.buildEnt();
    this.buildWhale();
    this.buildBird();
    this.buildDragon();
    this.buildCrab();
    this.buildLizard();
    this.buildSerpent();
  }

  add(id, built, meta) {
    const entry = {
      id, meta, built, group: built.group,
      pos: new THREE.Vector3(meta.x, 0, meta.z),
      radius: meta.hitR || 10,
      visible: true,
      localT: Math.random() * 10,
    };
    built.group.position.set(meta.x, 0, meta.z);
    // nothing shows until the world is live: the title and a cutscene have their
    // own frames, and a beast in another land has no business being drawn
    built.group.visible = false;
    this.root.add(built.group);
    this.list.push(entry);
    return entry;
  }

  // ------------------------------------------------------------------- ent
  buildEnt() {
    const b = buildEnt(this.tier);
    const meta = { ...BEASTS.ent, hitR: 12 };
    const e = this.add('ent', b, meta);
    e.phase = 0;
    e.path = loopPath(meta.x, meta.z, meta.r, 8, 0.4);
    e.update = (dt) => {
      const speed = 1.35;              // a wood giant does not hurry
      const per = 190;                 // seconds for one turn of its wood
      e.phase = (e.phase + dt * speed / per) % 1;
      const s = sampleLoop(e.path, e.phase);
      const gy = this.field.sample(s.x, s.z);
      const stride = Math.sin(e.localT * 3.1);
      const bob = Math.abs(Math.cos(e.localT * 3.1)) * 0.55;
      // the legs hang 4.9 m under the body: the feet stand on the ground
      b.group.position.set(s.x, gy + 4.9 + bob, s.z);
      b.group.rotation.y = Math.atan2(s.tx, s.tz);
      e.pos.set(s.x, gy + 11, s.z);
      // the legs swing and the shoulders counter-swing
      b.legs.forEach((l, i) => {
        l.hip.rotation.x = Math.sin(e.localT * 3.1 + i * Math.PI) * 0.42;
        l.knee.rotation.x = Math.max(0, Math.sin(e.localT * 3.1 + i * Math.PI + 1.2)) * 0.5;
      });
      b.arms.forEach((a, i) => {
        a.shoulder.rotation.x = Math.sin(e.localT * 3.1 + i * Math.PI + 1.0) * 0.30;
        a.elbow.rotation.x = 0.12 + Math.sin(e.localT * 3.1 * 0.5) * 0.06;
      });
      b.body.rotation.z = stride * 0.035;
      b.crown.rotation.z = stride * 0.05;
      b.crown.rotation.x = Math.sin(e.localT * 0.7) * 0.03;
      // a footfall shakes the ground for anyone near
      const stepPhase = Math.floor(e.localT * 3.1 / Math.PI);
      if (stepPhase !== e.stepPhase) {
        e.stepPhase = stepPhase;
        const d = this.playerDist(s.x, s.z);
        if (d < 90 && this.onFootstep) this.onFootstep(s.x, gy, s.z, clamp(1 - d / 90, 0, 1));
      }
      const eye = this.reactions.ent ? 1.8 : 1;
      b.eyes.forEach((ey) => { ey.scale.setScalar(1 + 0.08 * Math.sin(e.localT * 2.3) * eye); });
    };
    return e;
  }

  // ----------------------------------------------------------------- whale
  buildWhale() {
    const b = buildWhale(this.tier);
    const meta = { ...BEASTS.whale, hitR: 9 };
    const e = this.add('whale', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.055;
      const rad = 52 + Math.sin(t * 0.09) * 8;
      const x = GROVE.x + Math.cos(a) * rad;
      const z = GROVE.z + Math.sin(a) * rad;
      const gy = this.field.sample(x, z);
      const y = gy + 40 + Math.sin(t * 0.31) * 5.5 + Math.sin(t * 0.77) * 1.2;
      b.group.position.set(x, y, z);
      // it faces along the circle and banks into the turn
      const dx = -Math.sin(a), dz = Math.cos(a);
      b.group.rotation.y = Math.atan2(-dz, dx);
      b.root.rotation.z = Math.sin(t * 0.31) * 0.10;
      b.root.rotation.x = -0.06;
      // slow fluke beat, fins rowing
      b.fluke.rotation.z = Math.sin(t * 0.9) * 0.42;
      b.fins.forEach((f) => { f.fin.rotation.x = f.s * (0.35 + Math.sin(t * 0.7 + (f.s > 0 ? 0.6 : 0)) * 0.30); });
      b.whiskers.forEach((w, i) => { w.rotation.x = Math.sin(t * 1.3 + i) * 0.12; });
      b.body.rotation.y = Math.sin(t * 0.5) * 0.05;
      b.glowSprites.forEach((sp, i) => { sp.material.opacity = 0.18 + 0.14 * Math.sin(t * 1.7 + i); });
      const d = this.playerDist(x, z);
      // !! : with no reaction yet this.reactions.whale is undefined, and
      // `false || undefined` would leave lit undefined → light.visible = undefined,
      // which three.js reads as visible (a stray point light for the whole grove)
      const lit = d < 220 || !!this.reactions.whale;
      b.light.visible = lit && (this.tier !== 'low' && this.tier !== 'ultra');
      b.light.intensity = lit ? (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 8 : 16) * (0.9 + 0.1 * Math.sin(t * 2)) : 0;
      e.pos.set(x, y, z);
      if (d < 200 && Math.random() < dt * 0.12 && this.onCall) this.onCall('whale', x, y, z);
    };
    return e;
  }

  // ------------------------------------------------------------------ bird
  buildBird() {
    const b = buildBird(this.tier);
    const meta = { ...BEASTS.bird, hitR: 11 };
    const e = this.add('bird', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.075 + 1.3;
      const rad = 84 + Math.sin(t * 0.13) * 16;
      const x = GREAT.x + Math.cos(a) * rad;
      const z = GREAT.z + Math.sin(a) * rad;
      // it rises and dips around the crown, never through a bough
      const y = 292 + 150 + Math.sin(t * 0.19) * 22 + Math.sin(t * 0.61) * 5;
      b.group.position.set(x, y, z);
      const dx = -Math.sin(a), dz = Math.cos(a);
      b.group.rotation.y = Math.atan2(-dz, dx);
      const bank = Math.sin(t * 0.19 + 0.6);
      b.group.rotation.z = -bank * 0.22;
      b.group.rotation.x = Math.sin(t * 0.37) * 0.05;
      const flap = Math.sin(t * 1.55);
      b.wings.forEach((w) => {
        w.sh.rotation.x = w.s * (0.10 + flap * 0.62);
        w.tip.rotation.x = w.s * (0.04 + Math.sin(t * 1.55 - 0.6) * 0.34);
      });
      b.tail.rotation.x = Math.sin(t * 0.8) * 0.12;
      b.head.rotation.y = Math.sin(t * 0.45) * 0.22;
      const d = this.playerDist(x, z);
      b.light.visible = d < 240 && (this.tier !== 'low' && this.tier !== 'ultra');
      b.light.intensity = d < 240 ? (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 5 : 11) : 0;
      e.pos.set(x, y, z);
      if (d < 260 && Math.random() < dt * 0.08 && this.onCall) this.onCall('bird', x, y, z);
    };
    return e;
  }

  // ---------------------------------------------------------------- dragon
  buildDragon() {
    const b = buildDragon(this.tier);
    const meta = { ...BEASTS.dragon, hitR: 14 };
    const e = this.add('dragon', b, meta);
    e.breath = 2.5;
    e.update = (dt) => {
      const t = e.localT;
      const a = -t * 0.048;
      const rad = 108 + Math.sin(t * 0.11) * 20;
      const x = MOUNTAIN.x + Math.cos(a) * rad;
      const z = MOUNTAIN.z + Math.sin(a) * rad;
      // hold a height over the ridge line, half again the tallest ground below
      const gy = this.field.sample(x, z);
      const target = gy + 62 + Math.sin(t * 0.17) * 14;
      e.alt = e.alt === undefined ? target : lerp(e.alt, target, clamp(dt * 0.6, 0, 1));
      const y = e.alt;
      b.group.position.set(x, y, z);
      const dx = Math.sin(a), dz = -Math.cos(a);
      b.group.rotation.y = Math.atan2(-dz, dx);
      const bank = Math.sin(t * 0.11 + 1.1);
      b.group.rotation.z = -bank * 0.30;
      b.group.rotation.x = -0.05 + Math.sin(t * 0.2) * 0.04;
      const flap = Math.sin(t * 0.85);
      b.wings.forEach((w) => {
        w.sh.rotation.x = w.s * (0.16 + flap * 0.26);
        w.elbow.rotation.x = w.s * (-0.03 + Math.sin(t * 0.85 - 0.7) * 0.14);
      });
      b.tail.rotation.y = Math.sin(t * 0.62) * 0.10;
      b.neck.rotation.y = Math.sin(t * 0.33) * 0.12;
      b.head.rotation.x = Math.sin(t * 0.5) * 0.08;
      e.pos.set(x, y, z);
      // its cold breath: a long plume that fades as it falls
      e.breath -= dt;
      if (e.breath < 0) {
        e.breath = 9 + Math.random() * 6;
        e.breathOn = 1.6;
        if (this.onCall) this.onCall('dragon', x, y, z);
      }
      if (e.breathOn > 0) {
        e.breathOn -= dt;
        if (this.onMist) {
          const hw = new THREE.Vector3();
          b.head.getWorldPosition(hw);
          this.onMist(hw.x, hw.y - 0.3, hw.z, 3);
        }
      }
      const d = this.playerDist(x, z);
      b.light.visible = d < 260 && (this.tier !== 'low' && this.tier !== 'ultra');
      b.light.intensity = d < 260 ? (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 6 : 14) : 0;
    };
    return e;
  }

  // ------------------------------------------------------------------ crab
  buildCrab() {
    const b = buildCrab(this.tier);
    const meta = { ...BEASTS.crab, hitR: 11 };
    const e = this.add('crab', b, meta);
    e.path = loopPath(meta.x, meta.z, meta.r, 7, 2.1);
    e.phase = 0;
    e.surf = 0;          // 0 buried, 1 fully out of the sand
    e.surfT = 6;
    e.update = (dt) => {
      const t = e.localT;
      const per = 74;
      e.phase = (e.phase + dt * 2.4 / per) % 1;
      const s = sampleLoop(e.path, e.phase);
      const gy = this.field.sample(s.x, s.z);
      // the shell rides just under the sand; now and then it breaks out and arcs
      e.surfT -= dt;
      if (this.forceSurf) { e.surfOn = 5; e.surfT = 5; }
      if (e.surfT < 0) { e.surfT = 16 + Math.random() * 10; e.surfOn = 2.4; if (this.onCall) this.onCall('crab', s.x, gy, s.z); }
      if (e.surfOn > 0) {
        e.surfOn -= dt;
        e.surf = clamp(e.surf + dt * 1.1, 0, 1);
      } else {
        e.surf = clamp(e.surf - dt * 0.8, 0, 1);
      }
      const arc = e.surfOn > 0 ? Math.sin(e.surf * Math.PI) * 8.5 : 0;
      const y = gy - 2.4 + e.surf * 5.4 + arc;
      b.group.position.set(s.x, y, s.z);
      b.group.rotation.y = Math.atan2(s.tx, s.tz) - Math.PI / 2;
      b.group.rotation.z = Math.sin(t * 1.7) * 0.03;
      b.body.position.y = Math.sin(t * 1.9) * 0.18 + e.surf * 0.4;
      b.mound.visible = e.surf < 0.6;
      b.wake.visible = e.surf < 0.6;
      if (b.mound.visible) {
        b.mound.position.y = -1.2 + Math.sin(t * 1.7) * 0.10;
        b.mound.scale.set(1.3 + Math.sin(t * 2.1) * 0.04, 0.5, 1.15 + Math.cos(t * 1.9) * 0.04);
      }
      b.claws.forEach((c, i) => {
        c.sh.rotation.x = 0.10 + Math.sin(t * 2.3 + i * 1.7) * (0.12 + e.surf * 0.25);
        c.claw.rotation.y = Math.sin(t * 3.1 + i) * 0.18 * e.surf;
      });
      b.legs.forEach((l) => {
        l.hip.rotation.x = 0.18 + Math.sin(t * 4.2 + l.i * 0.9 + (l.s > 0 ? 1.6 : 0)) * 0.26;
        l.knee.rotation.x = -0.10 + Math.cos(t * 4.2 + l.i * 1.2 + (l.s > 0 ? 1.6 : 0)) * 0.22;
      });
      // sand thrown off the shell as it ploughs
      if (e.surf > 0.2 && this.onDust && Math.random() < dt * 4 * e.surf) {
        this.onDust(s.x, gy + 0.4, s.z, 2);
      }
      const d = this.playerDist(s.x, s.z);
      if (this.reactions.crab && d < 140) e.surfOn = Math.max(e.surfOn || 0, 1.2);
      e.pos.set(s.x, y + 3, s.z);
    };
    return e;
  }

  // ---------------------------------------------------------------- lizard
  buildLizard() {
    const b = buildLizard(this.tier);
    const meta = { ...BEASTS.lizard, hitR: 6 };
    const e = this.add('lizard', b, meta);
    e.u = 0.06;
    e.update = (dt) => {
      const cave = this.cave;
      if (!cave || !cave.path || !cave.inside) {
        b.group.visible = false;
        return;
      }
      const P = cave.path;
      const t = e.localT;
      e.u = 0.10 + (Math.sin(t * 0.035) * 0.5 + 0.5) * 0.55;   // it paces the throat and the first halls
      const s = e.u * cave.length;
      // walk the centreline and read the cross-section at that arc length
      const q = cave.sample ? cave.sample(s) : null;
      let px, pz, py, hw, roof;
      if (q) { px = q.x; pz = q.z; py = q.y; hw = q.w; roof = q.h; }
      else {
        let i = 0;
        while (i < P.length - 1 && P[i + 1].s < s) i++;
        const a = P[i], c = P[Math.min(P.length - 1, i + 1)];
        const k = clamp((s - a.s) / Math.max(0.001, c.s - a.s), 0, 1);
        px = lerp(a.x, c.x, k); pz = lerp(a.z, c.z, k); py = lerp(a.y, c.y, k);
        hw = lerp(a.w, c.w, k); roof = lerp(a.h, c.h, k);
      }
      // the angle round the tunnel: floor → wall → ceiling → wall → floor
      const ang = 0.55 + Math.sin(t * 0.23) * 0.85;
      const lat = Math.sin(ang) * (hw - 0.7);
      const up = (Math.cos(ang) * 0.5 + 0.5) * (roof - 1.2) + 0.45;
      // the tunnel's own frame: lateral is the normal of the tangent in plan
      let i2 = 0;
      while (i2 < P.length - 1 && P[i2 + 1].s < s) i2++;
      const a2 = P[i2], c2 = P[Math.min(P.length - 1, i2 + 1)];
      const tx = c2.x - a2.x, tz = c2.z - a2.z;
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      const x = px + nx * lat, z = pz + nz * lat, y = py + up;
      b.group.position.set(x, y, z);
      // it lies along the tunnel and rolls onto the wall
      b.group.rotation.set(0, Math.atan2(tx, tz) + Math.PI / 2, -Math.sin(ang) * 0.7);
      const crawl = Math.sin(t * 2.2);
      b.body.rotation.y = crawl * 0.05;
      b.legs.forEach((l) => {
        l.hip.rotation.z = l.s * Math.sin(t * 2.6 + l.i * Math.PI + (l.s > 0 ? 0.6 : 0)) * 0.30;
        l.knee.rotation.z = l.s * (0.15 + Math.max(0, Math.cos(t * 2.6 + l.i * Math.PI)) * 0.35);
      });
      b.tail.rotation.y = Math.sin(t * 1.6) * 0.22;
      // the tongue flicks out every few seconds
      const flick = Math.sin(t * 0.9);
      b.tongue.scale.set(0.4 + Math.max(0, flick - 0.75) * 3.2, 1, 1);
      b.tongue.visible = flick > 0.75;
      b.light.visible = true;
      b.light.intensity = ((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 12 : 20;
      b.group.visible = true;
      e.pos.set(x, y, z);
    };
    return e;
  }

  // --------------------------------------------------------------- serpent
  buildSerpent() {
    const b = buildSerpent(this.tier);
    const meta = { ...BEASTS.serpent, hitR: 9 };
    const e = this.add('serpent', b, meta);
    e.update = (dt) => {
      const t = e.localT;
      const a = t * 0.045;
      const rad = 56 + Math.sin(t * 0.07) * 9;
      const cx = WORLD.lake.x + Math.cos(a) * rad;
      const cz = WORLD.lake.z + Math.sin(a) * rad;
      // it swims well below the surface, but its back breaks the water now and then
      const rise = Math.max(0, Math.sin(t * 0.21), this.forceSurf ? 1 : 0);
      const surf = smoothstep(0.86, 1.0, rise);         // short windows above the water
      const depth = 2.6 + Math.sin(t * 0.5) * 0.5;
      const headY = WORLD.waterLevel - depth + surf * 4.4;
      const dirx = -Math.sin(a), dirz = Math.cos(a);
      // the head leads, the body trails a swimming sine behind it
      const head = new THREE.Vector3(cx + dirx * 10, headY, cz + dirz * 10);
      b.head.position.copy(head);
      b.head.rotation.set(-0.22 + surf * 0.42, Math.atan2(-dirz, dirx), 0);

      // ---- rebuild the one tube along the swimming spine
      const N = b.N, LEN = b.LEN;
      const pts = [];
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1);
        const back = i * LEN;
        const bx = head.x - dirx * back + Math.cos(t * 1.25 - i * 0.42) * (0.5 + k * 1.7);
        const bz = head.z - dirz * back + Math.sin(t * 1.25 - i * 0.42) * (0.5 + k * 1.7);
        let by = headY - 0.35 - k * 1.1 + Math.sin(t * 1.25 - i * 0.42 + 1.2) * (0.35 + k * 0.4);
        // a body never rises above the water: it slides back under it
        by = Math.min(by, WORLD.waterLevel + 0.18);
        pts.push({ x: bx, y: by, z: bz });
      }
      b.lay(pts);

      // wake light where the back cuts the surface
      const near = clamp(1 - (WORLD.waterLevel - headY) / 1.2, 0, 1);
      b.light.visible = near > 0.05 && (this.tier !== 'low' && this.tier !== 'ultra');
      b.light.intensity = near > 0.05 ? (((this.tier === 'low' || this.tier === 'ultra') || this.tier === 'ultra') ? 5 : 10) * near : 0;
      e.pos.set(head.x, head.y, head.z);
      if (surf > 0.6 && Math.random() < dt * 0.6 && this.onCall) this.onCall('serpent', head.x, head.y, head.z);
    };
    return e;
  }

  // ------------------------------------------------------------------ utils
  playerDist(x, z) {
    const p = this.playerPos;
    return p ? Math.hypot(p.x - x, p.z - z) : 9999;
  }

  get(id) { return this.list.find((b) => b.id === id); }

  react(id) { this.reactions[id] = 1; }

  // the arrow found a body: spark, a cry, and the beast shakes it off
  hit(id, at) {
    this.react(id);
    if (this.onSpark) this.onSpark(at.x, at.y, at.z, 5, 0.6);
    if (this.onCall) this.onCall(id, at.x, at.y, at.z);
    return true;
  }

  // the sphere an arrow can find each beast at (a coarse target, not a mesh test)
  colliders() {
    return this.list.map((b) => ({
      id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, r: b.radius,
      visible: b.group.visible !== false && b.visible,
    }));
  }

  update(dt, ctx = {}) {
    this.camera = ctx.camera;
    this.playerPos = ctx.playerPos;
    const active = ctx.active !== false;
    this.active = active;
    // anything held by the title, a cutscene, a shop or a paused frame stands still
    if (!active) return;
    this.time += dt;
    for (const b of this.list) {
      const d = this.playerDist(b.pos.x, b.pos.z);
      // distance culling: no update and no draw for a beast in another land
      const near = d < b.meta.cull;
      b.group.visible = near;
      b.visible = near;
      if (!near) continue;
      b.localT += dt;
      try { b.update(dt); } catch (err) { b.update = () => {}; }
    }
    for (const k of Object.keys(this.reactions)) {
      this.reactions[k] = Math.max(0, this.reactions[k] - dt * 0.35);
      if (this.reactions[k] === 0) delete this.reactions[k];
    }
  }

  snapshot() {
    return this.list.map((b) => ({
      id: b.id,
      pos: b.pos.toArray().map((v) => +v.toFixed(1)),
      visible: !!b.visible,
      dist: +this.playerDist(b.pos.x, b.pos.z).toFixed(0),
    }));
  }
}
