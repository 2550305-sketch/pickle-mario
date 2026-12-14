// Procedurally generated textures. Everything the ground, water and effects use
// is produced here at load time, so the game ships as code and three.js only.
import * as THREE from '../vendor/three.module.min.js';
import { noise2, fbm, mulberry32, smoothstep } from './noise.js';

function dataTex(w, h, fill, { srgb = false, repeat = true } = {}) {
  const data = new Uint8Array(w * h * 4);
  fill(data, w, h);
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;

// tiling noise helper: sample a seamless-ish blend of two offsets
function tileNoise(x, y, period, oct = 3) {
  const u = (x / 256) * period, v = (y / 256) * period;
  return fbm(u, v, oct, 2.0, 0.5);
}

// --- ground detail tiles -----------------------------------------------------
export function grassDetail(size = 512) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        // long thin streaks read as blades when tiled across the ground
        const streak = noise2(x * 0.09, y * 0.012) * 0.5 + noise2(x * 0.24 + 41, y * 0.03) * 0.5;
        const clump = tileNoise(x, y, 6, 3);
        const fine = noise2(x * 0.55, y * 0.55);
        let v = 0.5 + streak * 0.42 + clump * 0.34 + fine * 0.1;
        v = clamp01(v);
        const dry = clamp01((clump * 0.5 + 0.5 - 0.45) * 2.2);
        const r = mix(38, 108, v) * mix(0.88, 1.18, dry);
        const g = mix(62, 138, v) * mix(1.0, 0.93, dry);
        const b = mix(30, 62, v) * mix(0.9, 0.72, dry);
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = v * 255;
      }
    }
  }, { srgb: true });
}

export function dirtDetail(size = 256) {
  return dataTex(size, size, (d, w, h) => {
    const rnd = mulberry32(99);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = fbm(x * 0.02, y * 0.02, 4) * 0.5 + 0.5;
        const pebble = Math.max(0, noise2(x * 0.3 + 7, y * 0.3 - 3) - 0.35) * 1.6;
        const v = clamp01(n * 0.8 + pebble * 0.7);
        d[i] = mix(92, 152, v);
        d[i + 1] = mix(74, 126, v);
        d[i + 2] = mix(56, 98, v);
        d[i + 3] = v * 255;
      }
    }
  }, { srgb: true });
}

export function rockDetail(size = 256) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        // fine stone grain, thin bedding planes and hairline joints: at a 20 m
        // tile that is 1-2 m of rock per feature, which reads as stone up close
        const warp = fbm(x * 0.012 + 3.7, y * 0.012 - 1.9, 3, 2.0, 0.55) * 9;
        const bed = Math.sin((y + warp * 1.8 + x * 0.06) * 0.20 + noise2(x * 0.03, y * 0.011) * 2.2) * 0.5 + 0.5;
        const bed2 = Math.sin((y * 1.7 + warp * 2.1) * 0.13 + 1.7) * 0.5 + 0.5;
        const big = fbm(x * 0.014 - 2.1, y * 0.014 + 6.3, 4, 2.0, 0.5) * 0.5 + 0.5;
        const joint = Math.abs(fbm(x * 0.05 + 13, y * 0.028 - 5, 3, 2.0, 0.5));
        const jm = smoothstep(0.06, 0.0, joint);          // hairline fracture
        const grain = noise2(x * 1.1, y * 1.1) * 0.5 + 0.5;
        const grit = noise2(x * 0.31 + 9, y * 0.31 - 4) * 0.5 + 0.5;
        let v = 0.16 + big * 0.34 + bed * 0.07 + bed2 * 0.04 + grain * 0.17 + grit * 0.13 - jm * 0.46;
        v = clamp01(v);
        // warm grey stone, cooler and darker inside a fracture
        d[i] = mix(76, 140, v) * (1 - jm * 0.25);
        d[i + 1] = mix(74, 134, v) * (1 - jm * 0.20);
        d[i + 2] = mix(71, 128, v) * (1 - jm * 0.14);
        d[i + 3] = v * 255;
      }
    }
  }, { srgb: true });
}

// low frequency mask: breaks up tiling and drives patchiness
export function macroMask(size = 256) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = fbm(x * 0.008, y * 0.008, 4) * 0.5 + 0.5;
        const b = fbm(x * 0.03 + 61, y * 0.03 + 12, 3) * 0.5 + 0.5;
        d[i] = a * 255; d[i + 1] = b * 255; d[i + 2] = 255; d[i + 3] = 255;
      }
    }
  });
}

// tangent normal map from two octaves of noise (water ripples)
export function waterNormals(size = 256, period = 4, strength = 2.2) {
  return dataTex(size, size, (d, w, h) => {
    const H = (x, y) => {
      const u = (x / w) * period, v = (y / h) * period;
      return fbm(u, v, 4, 2.1, 0.5) * 0.7 + noise2(u * 3.1, v * 3.4) * 0.3;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = H((x + w - 1) % w, y), r = H((x + 1) % w, y);
        const dn = H(x, (y + h - 1) % h), up = H(x, (y + 1) % h);
        let nx = (l - r) * strength, ny = (dn - up) * strength, nz = 1;
        const len = Math.hypot(nx, ny, nz);
        d[i] = ((nx / len) * 0.5 + 0.5) * 255;
        d[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        d[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
  });
}

// tangent normal map for cloth: fine weave plus soft creases
export function clothNormal(size = 256, period = 6, strength = 1.6) {
  return dataTex(size, size, (d, w, h) => {
    const H = (x, y) => {
      const u = (x / w) * period, v = (y / h) * period;
      const weave = (Math.sin(u * 26.0) * Math.sin(v * 26.0)) * 0.06;
      const crease = fbm(u * 1.3 + 5.1, v * 3.7 - 2.4, 3, 2.1, 0.5) * 0.9;
      const fine = noise2(u * 9.0, v * 9.0) * 0.12;
      return crease + weave + fine;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = H((x + w - 1) % w, y), r = H((x + 1) % w, y);
        const dn = H(x, (y + h - 1) % h), up = H(x, (y + 1) % h);
        let nx = (l - r) * strength, ny = (dn - up) * strength, nz = 1;
        const len = Math.hypot(nx, ny, nz);
        d[i] = ((nx / len) * 0.5 + 0.5) * 255;
        d[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        d[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
  });
}

// woven wool for the cloak: soft vertical folds, a thread weave and fibres
export function fabricDetail(size = 256) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const fold = Math.sin((x / w) * Math.PI * 2 * 5.0 + Math.sin((y / h) * 6.283) * 0.9) * 0.5 + 0.5;
        const weave = (Math.sin(x * 2.7) * 0.5 + 0.5) * (Math.sin(y * 2.3) * 0.5 + 0.5);
        const fibre = noise2(x * 0.7 + 3.1, y * 0.14) * 0.5 + 0.5;
        const v = clamp01(0.80 + (fold - 0.5) * 0.22 + (weave - 0.25) * 0.10 + (fibre - 0.5) * 0.13);
        const m = Math.round(v * 255);
        d[i] = m; d[i + 1] = m; d[i + 2] = Math.min(255, m + 2); d[i + 3] = 255;
      }
    }
  }, { srgb: true });
}

// tangent normal map from any height field: shared by the skin, leather and
// brushed-metal maps so each surface gets its own grain from one loop
export function normalFromHeight(size, H, strength = 1.4, period = 1) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = H((x + w - 1) % w, y), r = H((x + 1) % w, y);
        const dn = H(x, (y + h - 1) % h), up = H(x, (y + 1) % h);
        const nx = (l - r) * strength, ny = (dn - up) * strength, nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        d[i] = ((nx / len) * 0.5 + 0.5) * 255;
        d[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        d[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
  });
}

// skin: pores, a little cross-hatch of fine lines and shallow laugh lines
export function skinNormal(size = 256) {
  const H = (x, y) => {
    const u = (x / size) * 1, v = (y / size) * 1;
    const pore = Math.pow(Math.max(0, noise2(u * 210 + 11, v * 210 - 7)), 1.4);
    const pore2 = Math.pow(Math.max(0, noise2(u * 96 - 31, v * 96 + 19)), 1.2) * 0.55;
    const wrinkle = Math.sin((u * 26 + fbm(u * 3.1, v * 3.7, 2) * 2.4) * Math.PI * 2) * 0.10;
    const crease = fbm(u * 7.0 + 2.3, v * 5.0 - 1.1, 3) * 0.22;
    return pore * 0.55 + pore2 * 0.35 + wrinkle * (0.35 + crease) + crease * 0.4;
  };
  return normalFromHeight(size, H, 2.1);
}

// skin roughness: oily sheen on the nose and brow, drier cheeks and jaw
export function skinRoughness(size = 128) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = fbm(x * 0.02, y * 0.02, 3) * 0.5 + 0.5;
        const pore = noise2(x * 0.9, y * 0.9) * 0.5 + 0.5;
        const v = clamp01(0.52 + (n - 0.5) * 0.22 + (pore - 0.5) * 0.10);
        const m = Math.round(v * 255);
        d[i] = m; d[i + 1] = m; d[i + 2] = m; d[i + 3] = 255;
      }
    }
  });
}

// leather: pebbled grain, a few deeper scars and the creases of a worn hide
export function leatherNormal(size = 256) {
  const H = (x, y) => {
    const u = x / size, v = y / size;
    const grain = Math.pow(Math.abs(noise2(u * 62 + 5, v * 62 - 9)), 0.75) * 0.55;
    const grain2 = noise2(u * 24 - 17, v * 24 + 3) * 0.30;
    const crease = -Math.pow(Math.max(0, fbm(u * 9 + 4.1, v * 4.6 - 2.2, 3) - 0.16), 1.2) * 1.9;
    const scar = -Math.pow(Math.max(0, noise2(u * 8.5 - 6, v * 1.6 + 2) - 0.30), 2) * 2.4;
    return grain + grain2 + crease + scar;
  };
  return normalFromHeight(size, H, 2.4);
}

export function leatherRoughness(size = 128) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = fbm(x * 0.03 + 2, y * 0.03 - 5, 3) * 0.5 + 0.5;
        const grain = noise2(x * 0.8, y * 0.8) * 0.5 + 0.5;
        const v = clamp01(0.66 + (n - 0.5) * 0.24 + (grain - 0.5) * 0.12);
        const m = Math.round(v * 255);
        d[i] = m; d[i + 1] = m; d[i + 2] = m; d[i + 3] = 255;
      }
    }
  });
}

// brushed metal: long horizontal polish lines plus a scatter of scratches
export function metalNormal(size = 256) {
  const H = (x, y) => {
    const u = x / size, v = y / size;
    const brush = noise2(u * 6, v * 190) * 0.5 + noise2(u * 12 + 3, v * 330) * 0.3;
    const dent = fbm(u * 11 + 1.7, v * 11 - 3.1, 3) * 0.35;
    const scratch = -Math.pow(Math.max(0, noise2(u * 3.2 + 8, v * 150 - 4) - 0.45), 2) * 1.6;
    return brush * 0.45 + dent + scratch;
  };
  return normalFromHeight(size, H, 0.85);
}

export function metalRoughness(size = 128) {
  return dataTex(size, size, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const brush = noise2(x * 0.05, y * 1.9) * 0.5 + 0.5;
        const patch = fbm(x * 0.02 + 7, y * 0.02 - 3, 3) * 0.5 + 0.5;
        const v = clamp01(0.40 + (brush - 0.5) * 0.20 + (patch - 0.5) * 0.16);
        const m = Math.round(v * 255);
        d[i] = m; d[i + 1] = m; d[i + 2] = m; d[i + 3] = 255;
      }
    }
  });
}

// a soft equirectangular sky used only as the reflection probe for armour:
// zenith blue, a warm sun band at the horizon, dark earth below
export function metalSkyEnv(size = 256) {
  return dataTex(size, size / 2, (d, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);            // 0 = up, 1 = down
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const az = (x / w) * Math.PI * 2;
        const sun = Math.pow(Math.max(0, Math.cos(az - 2.1)), 6) * Math.max(0, 1 - Math.abs(v - 0.47) * 7);
        let r, g, b;
        if (v < 0.5) {
          const t = v / 0.5;                       // zenith -> horizon
          r = mix(96, 216, Math.pow(t, 1.6));
          g = mix(132, 198, Math.pow(t, 1.3));
          b = mix(206, 170, Math.pow(t, 1.1));
        } else {
          const t = (v - 0.5) / 0.5;               // horizon -> ground
          r = mix(196, 54, Math.pow(t, 0.55));
          g = mix(184, 50, Math.pow(t, 0.55));
          b = mix(158, 42, Math.pow(t, 0.55));
        }
        r += sun * 70; g += sun * 52; b += sun * 22;
        d[i] = clamp01(r / 255) * 255;
        d[i + 1] = clamp01(g / 255) * 255;
        d[i + 2] = clamp01(b / 255) * 255;
        d[i + 3] = 255;
      }
    }
  }, { srgb: true, repeat: false });
}

// iris: radial fibres in an amber ring around a dark pupil
export function irisTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const cx = size / 2, cy = size / 2, R = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = (x - cx) / R, dy = (y - cy) / R;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const fibre = noise2(Math.cos(a) * 9 + 4, Math.sin(a) * 9 + r * 26) * 0.5 + 0.5;
      const ring = clamp01((0.98 - r) * 6);
      let cr = mix(58, 132, fibre), cg = mix(34, 78, fibre), cb = mix(14, 30, fibre);
      // darker rim, warm centre
      cr *= 0.55 + ring * 0.55; cg *= 0.55 + ring * 0.55; cb *= 0.55 + ring * 0.5;
      if (r < 0.34) { cr = 8; cg = 6; cb = 5; }        // pupil
      if (r > 0.94) { cr *= 0.5; cg *= 0.5; cb *= 0.5; }
      img.data[i] = cr; img.data[i + 1] = cg; img.data[i + 2] = cb;
      img.data[i + 3] = r <= 1 ? 255 : 0;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// --- sprites -----------------------------------------------------------------
export function radialSprite(size = 128, inner = '#ffffff', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// cumulus puff: soft noisy blob with wispy edges
export function cloudPuff(size = 256, seed = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx * 1.02, ny * 1.35);
      const n = fbm(x * 0.018 + seed * 13.7, y * 0.018 - seed * 7.1, 5, 2.1, 0.55) * 0.5 + 0.5;
      const puff = clamp01(1.18 - r * 1.15 + (n - 0.5) * 0.85);
      const a = Math.pow(puff, 1.35) * 255;
      // internal shading: brighter on top
      const top = clamp01(0.55 + (0.5 - y / size) * 0.85);
      const v = 226 + top * 29;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = Math.min(255, v + 6);
      img.data[i + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// soft dark scorch mark left by an explosion
export function scorchTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const r = Math.hypot(nx, ny);
      const n = fbm(x * 0.03, y * 0.03, 4) * 0.5 + 0.5;
      const a = clamp01(1 - r * (0.85 + n * 0.6)) * 230;
      img.data[i] = 18 + n * 22;
      img.data[i + 1] = 14 + n * 16;
      img.data[i + 2] = 11 + n * 12;
      img.data[i + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
