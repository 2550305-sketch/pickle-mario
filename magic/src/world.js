// The shape of the world: one place, defined once, used by physics, the tile
// terrain, grass/tree placement, water depth and the far mountain ring.
import { fbm, ridged, smoothstep, clamp } from './noise.js';

// ---------------------------------------------------------------- biomes
// Each region is a soft-weighted blob of terrain character; walking between them
// blends height, palette and vegetation instead of switching at a seam.
export const REGIONS = {
  meadow: { name: '아르덴 들판', x: 60, z: 70, r: 250, color: 0x6f8a45 },
  forest: { name: '검은이끼 숲', x: -205, z: -135, r: 255, color: 0x3d4f31 },
  desert: { name: '재의 모래벌', x: 305, z: 20, r: 215, color: 0xb09a6e },
  mountain: { name: '서리 능선', x: -20, z: -420, r: 260, color: 0x8a8f95 },
};

export const WORLD = {
  size: 1200,          // playable square, centred on the origin
  waterLevel: 0.0,     // every height is measured against this
  lake: { x: -160, z: 78, r: 122 },
  spawn: { x: 34, z: 46 },
  sunAzimuth: 2.32,    // radians, used by the sky and the shadow light
  fogDensity: 0.00062,
};

// weights of each surface biome at a point (sums to ~1 outside the lake)
export function biomeWeights(x, z, out = _bw) {
  const M = REGIONS.meadow, F = REGIONS.forest, D = REGIONS.desert;
  let meadow = 1.0;
  let forest = smoothstep(F.r, F.r * 0.25, Math.hypot(x - F.x, z - F.z));
  let desert = smoothstep(D.r, D.r * 0.3, Math.hypot(x - D.x, z - D.z));
  // break the circles up with noise
  const n = fbm(x * 0.0032 + 17.3, z * 0.0032 - 4.1, 3, 2.0, 0.5) * 0.5 + 0.5;
  forest *= 0.55 + 0.75 * n;
  desert *= 0.55 + 0.75 * (1 - n);
  meadow = Math.max(0, 1 - forest - desert);
  const total = meadow + forest + desert;
  if (total > 1) { meadow /= total; forest /= total; desert /= total; }
  out.meadow = meadow; out.forest = forest; out.desert = desert;
  return out;
}
const _bw = { meadow: 1, forest: 0, desert: 0 };
const _bw2 = { meadow: 1, forest: 0, desert: 0 };

// terrain height in metres for a world position
export function terrainHeight(x, z) {
  const bw = biomeWeights(x, z, _bw2);
  let h = 9.5;
  // broad meadow swells
  const swell = fbm(x * 0.00205 + 31.7, z * 0.00205 - 12.3, 4, 2.02, 0.5) * 21;
  // secondary knolls
  const knolls = fbm(x * 0.0072 - 8.2, z * 0.0072 + 5.1, 3, 2.1, 0.5) * 3.4;
  // ground undulation that grass has to follow
  const fine = fbm(x * 0.026 + 4.4, z * 0.026 - 9.9, 2, 2.0, 0.5) * 0.7;

  // forest: damper, hummockier ground with hollows between the roots
  const forestH = swell * 1.12 + knolls * 1.5 + fine * 1.2 + fbm(x * 0.014 + 5.5, z * 0.014 - 2.2, 3, 2.1, 0.5) * 2.6 - 1.5;
  // desert: long dunes with a rippled crest
  const dunePhase = (x * 0.62 + z * 0.78) * 0.055 + fbm(x * 0.004, z * 0.004, 3, 2.0, 0.5) * 3.2;
  const dune = Math.sin(dunePhase) * 0.5 + 0.5;
  const desertH = 8.0 + Math.pow(dune, 1.6) * 13.0 + fbm(x * 0.011 + 9.1, z * 0.011 + 4.4, 3, 2.0, 0.5) * 2.4
    + Math.sin(x * 0.55 + z * 0.2) * 0.35;

  const meadowH = 9.5 + swell + knolls + fine;
  h = meadowH * bw.meadow + forestH * bw.forest + desertH * bw.desert;

  // the valley wall: worn ranges that close the horizon. A broad massif field
  // decides where a range stands; the ridged crest is softened into shoulders
  // and cut faces; spurs hang off that crest only, so the skyline reads as
  // eroded rock instead of a comb of identical cones.
  const d = Math.hypot(x * 0.93, z * 1.06);
  const t = smoothstep(300, 720, d);
  if (t > 0) {
    // anisotropic domain warp: whole ranges lean and interlock
    const wx = fbm(x * 0.00058 + 3.1, z * 0.00058 - 7.4, 3, 2.0, 0.5);
    const wz = fbm(x * 0.00058 - 11.7, z * 0.00058 + 5.2, 3, 2.0, 0.5);
    const X = x + wx * 300, Z = z + wz * 165;
    // a tighter warp bends the crest line into spurs and bays
    const X2 = X + fbm(X * 0.0023 + 8.3, Z * 0.0023 - 2.9, 3, 2.0, 0.5) * 62;
    const Z2 = Z + fbm(X * 0.0019 - 6.1, Z * 0.0019 + 2.3, 3, 2.0, 0.5) * 48;
    const range = fbm(X * 0.00046 + 5.1, Z * 0.00046 - 3.3, 3, 2.0, 0.5) * 0.5 + 0.5;
    const crest = ridged(X2 * 0.00105 + 71.2, Z2 * 0.00105 + 13.9, 4, 2.02, 0.52);
    const spur = ridged(X2 * 0.0034 - 3.3, Z2 * 0.0034 + 9.7, 3, 2.0, 0.5);
    const skew = fbm(X * 0.0017 - 21.3, Z * 0.0017 + 8.8, 3, 2.0, 0.5);
    // eroded crest: a worn shoulder rather than a spike
    const shoulder = smoothstep(0.04, 0.80, crest);
    const spurW = smoothstep(0.26, 0.96, spur) * smoothstep(0.12, 0.62, crest);
    const massif = 0.52 + 0.48 * range;
    const flank = 0.70 + 0.36 * skew;        // one flank of every ridge is cut steeper
    const wall = massif * (252 * Math.pow(shoulder, 1.45) * flank + 58 * spurW);
    const grain = fbm(X2 * 0.012 - 5.5, Z2 * 0.012 + 4.4, 3, 2.0, 0.5) * 4.2;
    h += Math.pow(t, 1.35) * (44 + wall + grain * t);
    // one wide pass so the wall is not an even bowl
    const pass = Math.exp(-Math.pow((Math.atan2(z, x) - 2.55) * 1.45, 2));
    h -= t * t * pass * 66;
  }

  // lake basin, shore line bent by noise so it is never a circle
  const ld = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  const warp = fbm(x * 0.0075 + 2.1, z * 0.0075 - 7.7, 3, 2.0, 0.5);
  const rr = WORLD.lake.r * (1 + warp * 0.19);
  const b = smoothstep(rr * 0.99, rr * 0.84, ld);
  if (b > 0) {
    h = h * (1 - b * 0.87) - b * 15.5;
  }

  // keep every hollow outside the lake above the water line, so the only water
  // in the valley is the lake itself and not a scatter of white puddles
  const guard = smoothstep(rr * 1.45, rr * 0.95, ld);
  if (guard < 0.999) {
    const floor = 1.15, k = 1.1;
    const smax = 0.5 * (h + floor + Math.sqrt((h - floor) * (h - floor) + k * k));
    h = h * guard + smax * (1 - guard);
  }

  // flatten the spawning meadow a little so the first seconds read clean
  const sd = Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z);
  const flat = smoothstep(46, 8, sd) * 0.75;
  if (flat > 0) {
    const base = 9.5 + fbm(WORLD.spawn.x * 0.00205 + 31.7, WORLD.spawn.z * 0.00205 - 12.3, 4, 2.02, 0.5) * 21;
    h = h * (1 - flat) + base * flat;
  }
  return h;
}

const _n = { x: 0, y: 1, z: 0 };
// analytic-ish normal from finite differences (1m), returns {x,y,z} normalised
export function terrainNormal(x, z, e = 1.0, out = _n) {
  const hL = terrainHeight(x - e, z);
  const hR = terrainHeight(x + e, z);
  const hD = terrainHeight(x, z - e);
  const hU = terrainHeight(x, z + e);
  let nx = hL - hR, ny = 2 * e, nz = hD - hU;
  const l = Math.hypot(nx, ny, nz) || 1;
  out.x = nx / l; out.y = ny / l; out.z = nz / l;
  return out;
}

// 0 = flat, 1 = vertical
export function slopeAt(x, z) {
  const n = terrainNormal(x, z, 1.2, { x: 0, y: 1, z: 0 });
  return 1 - clamp(n.y, 0, 1);
}

export function lakeDepth(x, z) {
  return WORLD.waterLevel - terrainHeight(x, z);
}
