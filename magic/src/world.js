// The shape of the world: one place, defined once, used by physics, the tile
// terrain, grass/tree placement, water depth and the far mountain ring.
import { fbm, ridged, smoothstep, clamp } from './noise.js';

export const WORLD = {
  size: 1200,          // playable square, centred on the origin
  waterLevel: 0.0,     // every height is measured against this
  lake: { x: -160, z: 78, r: 122 },
  spawn: { x: 34, z: 46 },
  sunAzimuth: 2.32,    // radians, used by the sky and the shadow light
  fogDensity: 0.00062,
};

// terrain height in metres for a world position
export function terrainHeight(x, z) {
  let h = 9.5;
  // broad meadow swells
  h += fbm(x * 0.00205 + 31.7, z * 0.00205 - 12.3, 4, 2.02, 0.5) * 21;
  // secondary knolls
  h += fbm(x * 0.0072 - 8.2, z * 0.0072 + 5.1, 3, 2.1, 0.5) * 3.4;
  // ground undulation that grass has to follow
  h += fbm(x * 0.026 + 4.4, z * 0.026 - 9.9, 2, 2.0, 0.5) * 0.7;

  // the valley wall: a ring of mountains that closes the horizon
  const d = Math.hypot(x * 0.93, z * 1.06);
  const t = smoothstep(285, 640, d);
  if (t > 0) {
    const crest = ridged(x * 0.00235 + 71.2, z * 0.00235 + 13.9, 6, 2.15, 0.54);
    const crest2 = ridged(x * 0.0064 - 3.3, z * 0.0064 + 9.7, 4, 2.0, 0.5);
    const massif = 0.55 + 0.45 * (fbm(x * 0.00105 + 5.1, z * 0.00105 - 3.3, 3, 2.0, 0.5) * 0.5 + 0.5);
    const grain = fbm(x * 0.021, z * 0.021, 3, 2.0, 0.5) * 5.5;
    h += Math.pow(t, 1.45) * (235 * massif * Math.pow(crest, 1.95) + 36 * crest2 + 44 + grain * t);
    // a couple of passes so the wall is not a uniform bowl
    const pass = Math.exp(-Math.pow((Math.atan2(z, x) - 0.9) * 2.2, 2));
    h -= t * t * pass * 90;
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
