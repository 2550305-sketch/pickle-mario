// Deterministic simplex / value noise shared by terrain, scatter and shaders.
// Seeded, so the same landscape is built for physics, placement and rendering.

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERM = new Uint8Array(512);
const GX = new Float32Array(512);
const GY = new Float32Array(512);
(function buildPerm(seed) {
  const rnd = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  const angles = new Float32Array(256);
  for (let i = 0; i < 256; i++) angles[i] = rnd() * Math.PI * 2;
  for (let i = 0; i < 512; i++) {
    PERM[i] = p[i & 255];
    GX[i] = Math.cos(angles[p[i & 255]]);
    GY[i] = Math.sin(angles[p[i & 255]]);
  }
})(20261212);

// classic 2D simplex, output roughly [-1, 1]
export function noise2(x, y) {
  const s = (x + y) * F2;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const t = (i + j) * G2;
  const X0 = i - t, Y0 = j - t;
  const x0 = x - X0, y0 = y - Y0;
  let i1, j1;
  if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
  const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
  const ii = i & 255, jj = j & 255;
  let n0 = 0, n1 = 0, n2 = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 > 0) {
    const gi = PERM[ii + PERM[jj]];
    t0 *= t0; n0 = t0 * t0 * (GX[gi] * x0 + GY[gi] * y0);
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 > 0) {
    const gi = PERM[ii + i1 + PERM[jj + j1]];
    t1 *= t1; n1 = t1 * t1 * (GX[gi] * x1 + GY[gi] * y1);
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 > 0) {
    const gi = PERM[ii + 1 + PERM[jj + 1]];
    t2 *= t2; n2 = t2 * t2 * (GX[gi] * x2 + GY[gi] * y2);
  }
  return 70 * (n0 + n1 + n2);
}

export function fbm(x, y, oct = 4, lac = 2.0, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * freq, y * freq);
    norm += amp;
    amp *= gain; freq *= lac;
  }
  return sum / norm;
}

// ridged multifractal: sharp crests, useful for mountain silhouettes
export function ridged(x, y, oct = 4, lac = 2.1, gain = 0.5) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise2(x * freq, y * freq));
    sum += amp * n * n;
    norm += amp;
    amp *= gain; freq *= lac;
  }
  return sum / norm;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export const lerp = (a, b, t) => a + (b - a) * t;

// cheap deterministic hash for scattering (matches nothing in GLSL, js only)
export function hash1(n) {
  let x = Math.sin(n * 127.1) * 43758.5453123;
  return x - Math.floor(x);
}
export function hash2(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
export { mulberry32 };
