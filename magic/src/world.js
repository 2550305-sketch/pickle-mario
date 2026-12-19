// The shape of the world: one place, defined once, used by physics, the tile
// terrain, grass/tree placement, water depth and the far mountain ring.
//
// AETHERIA is a continent, not a bowl. The playable land is a 3.2 km disc with
// no enclosing ring close by: open meadow and forest in the middle, a high
// plateau cut by a gorge in the north-east, a long range along the north, and
// only at the far rim (1.3–1.6 km) do the border massifs rise — with passes
// between them, and the ranges carrying on far past the rim into the haze.
import { fbm, ridged, smoothstep, clamp } from './noise.js';
import { SOTDAE, TOWN_PADS } from './towns-data.js';
import { PROLOGUE_PAGE } from './mode.js';

// The royal palace of the prologue page has been raised fourfold: its hall now
// runs from the gate on the King's Road (z = 34) up to the apse at z = -114 and
// spans x = -22..114. The whole seat stands on one level marble shelf pressed
// into the hillside: this is that shelf (a rounded box pad, prologue page only,
// so the open world never changes). Its height is the old forecourt's own.
export const PALACE_GROUND = { x: 46, z: -41, hx: 68, hz: 91, margin: 64, h: 9.9, k: 1.0 };
// the marble the palace covers (podium + terrace): no grass, flowers or grove
// trees grow through it while the palace stands
const PALACE_MARBLE = { x: 46, z: -64.5, hx: 69, hz: 65.5 };
export function inPalaceMarble(x, z) {
  return PROLOGUE_PAGE && Math.abs(x - PALACE_MARBLE.x) < PALACE_MARBLE.hx && Math.abs(z - PALACE_MARBLE.z) < PALACE_MARBLE.hz;
}
// the whole levelled court around the palace: the forecourt, the gate and a
// margin, kept clear of wild trees, boulders and harvest nodes
const PALACE_COURT = { x: 46, z: -40, hx: 71, hz: 93 };
export function inPalaceCourt(x, z) {
  return PROLOGUE_PAGE && Math.abs(x - PALACE_COURT.x) < PALACE_COURT.hx && Math.abs(z - PALACE_COURT.z) < PALACE_COURT.hz;
}

// ---------------------------------------------------------------- biomes
// Each region is a soft-weighted blob of terrain character; walking between them
// blends height, palette and vegetation instead of switching at a seam.
export const REGIONS = {
  meadow: { name: '아르덴 들판', x: 60, z: 70, r: 430, color: 0x6f8a45 },
  forest: { name: '검은이끼 숲', x: -430, z: -330, r: 520, color: 0x3d4f31 },
  desert: { name: '재의 모래벌', x: 760, z: 60, r: 480, color: 0xb09a6e },
  mountain: { name: '서리 능선', x: -40, z: -1020, r: 560, color: 0x8a8f95 },
};

export const WORLD = {
  size: 3200,          // playable square that holds the disc, centred on origin
  radius: 1600,        // the playable disc: land beyond this is the far rim
  waterLevel: 0.0,     // every height is measured against this
  lake: { x: -160, z: 78, r: 122 },
  spawn: { x: 34, z: 46 },
  sunAzimuth: 2.32,    // radians, used by the sky and the shadow light
  fogDensity: 0.00052,
  // the two landmarks of the new relief, read by traits, map and landmarks
  plateau: { x: -760, z: -300, r: 420, h: 168 },
  canyon: { x: 980, z: -560 },   // the gorge runs roughly north–south along here
};

// weights of each surface biome at a point (sums to ~1 outside the lake)
export function biomeWeights(x, z, out = _bw) {
  const M = REGIONS.meadow, F = REGIONS.forest, D = REGIONS.desert;
  let meadow = 1.0;
  let forest = smoothstep(F.r, F.r * 0.3, Math.hypot(x - F.x, z - F.z));
  let desert = smoothstep(D.r, D.r * 0.34, Math.hypot(x - D.x, z - D.z));
  // break the circles up with noise
  const n = fbm(x * 0.0022 + 17.3, z * 0.0022 - 4.1, 3, 2.0, 0.5) * 0.5 + 0.5;
  forest *= 0.5 + 0.85 * n;
  desert *= 0.5 + 0.85 * (1 - n);
  meadow = Math.max(0, 1 - forest - desert);
  const total = meadow + forest + desert;
  if (total > 1) { meadow /= total; forest /= total; desert /= total; }
  out.meadow = meadow; out.forest = forest; out.desert = desert;
  return out;
}
const _bw = { meadow: 1, forest: 0, desert: 0 };
const _bw2 = { meadow: 1, forest: 0, desert: 0 };

// canyon axis: the gorge wanders north–south along the east side
function canyonAxisX(z) {
  return 940 + 250 * Math.sin(z * 0.00155 + 0.35)
    + 190 * fbm(3.7, z * 0.00125 - 2.4, 3, 2.0, 0.5);
}

// level shelves under the things that stand on the land: a 13 m gate cannot
// hang one end over a slope, so the ground around a big ruin is levelled before
// the heightfield is filled. The pad blends over 2.6 radii so no step appears.
const PADS = [
  { id: 'palace', x: 60, z: 10, r: 15 },
  { id: 'tower', x: -235, z: -150, r: 12 },
  { id: 'glade', x: -160, z: -60, r: 8 },
  { id: 'cave', x: -318, z: -296, r: 10 },
  { id: 'arch', x: 320, z: 30, r: 13 },
  { id: 'altar', x: 120, z: -8, r: 13 },
  // a lake-bank mill and a pavilion only need a small, softly worn plinth
  { id: 'mill', x: -160, z: 210, r: 7, blend: 2.8, k: 0.9 },
  { id: 'pavilion', x: -215, z: 185, r: 6, blend: 2.8, k: 0.88 },
  // the spore pool at the heart of the glowcap grove lies level in its ground
  { id: 'glowpool', x: -510, z: -506, r: 9, blend: 2.6, k: 0.9 },
  // the world tree stands on a broad worn shelf at the north-west summit
  { id: 'worldtree', x: -630, z: -600, r: 26, blend: 2.0, k: 0.92 },
  // the stone shrine on the frost ridge sits on a small levelled terrace
  { id: 'sansindang', x: 112, z: -664, r: 10, blend: 2.4, k: 0.9 },
  // the oasis in the ash dunes: pool, pavilion and palms on one level shelf
  { id: 'oasis', x: 690, z: 150, r: 15, blend: 2.4, k: 0.9 },
  // the two towns: a village needs level yards for its houses, its lanes, its
  // gardens and the outer quarters of its workshops and chapels, so each sits
  // on a wide shelf pressed into its own countryside — the square's own pad and
  // one for each quarter, listed in towns-data
  ...TOWN_PADS,
  // the sotdae ridge keeps a small worn terrace for its poles and its shrine
  { id: 'sotdae', x: SOTDAE.x, z: SOTDAE.z, r: SOTDAE.pad, blend: SOTDAE.blend, k: 0.94 },
  // M6 · the three boss arenas: the ash shrine on the plateau, the sandstone
  // ruin in the dunes and the abyss where the gorge bottoms out. Each is a
  // level court cut into its country, read by bosses.js, the map and the traits
  { id: 'ashruin', x: -856, z: -250, r: 20, blend: 2.2, k: 0.93 },
  { id: 'sandruin', x: 648, z: -18, r: 20, blend: 2.2, k: 0.93 },
  { id: 'abyss', x: 990, z: -165, r: 24, blend: 2.0, k: 0.94 },
  // the 4x seat of Arden (prologue page only): one flat shelf from the apse to
  // the gatehouse, pressed last so it wins over every smaller pad it meets
  ...(PROLOGUE_PAGE ? [{ id: 'palaceCourt', box: true, ...PALACE_GROUND }] : []),
];
const _padCache = new Map();
let _inPad = false;
// the plinth height is the average of the untouched ground around the site, so
// the pad meets its hillside without a step
function padTarget(p) {
  if (p.h !== undefined) return p.h;
  let v = _padCache.get(p.id);
  if (v !== undefined) return v;
  _inPad = true;
  let sum = terrainHeight(p.x, p.z), n = 1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    sum += terrainHeight(p.x + Math.cos(a) * p.r, p.z + Math.sin(a) * p.r);
    n++;
  }
  _inPad = false;
  v = sum / n;
  _padCache.set(p.id, v);
  return v;
}

// terrain height in metres for a world position
export function terrainHeight(x, z) {
  const bw = biomeWeights(x, z, _bw2);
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
  let h = meadowH * bw.meadow + forestH * bw.forest + desertH * bw.desert;

  // ---- the heartland: broad hills and hollows so the continent is never one
  // flat sheet between its big features. Kept gentle at the spawn and the lake.
  const heartD = Math.hypot(x - 60, z - 70);
  const heart = smoothstep(150, 620, heartD);
  if (heart > 0) {
    const hill = fbm(x * 0.00092 - 17.7, z * 0.00092 + 4.9, 4, 2.02, 0.5);
    const ridgey = 1 - Math.abs(fbm(x * 0.0019 + 3.3, z * 0.0019 - 8.8, 3, 2.1, 0.5)) * 1.6;
    h += heart * (hill * 44 + Math.max(0, ridgey) * 26);
  }

  // ---- the folded fields: short grassy ridges, hollows and rocky knolls laid
  // over the open plain. Their crests are 80–330 m apart, so from the road the
  // country keeps rising in front of the walker and the far edge stays hidden —
  // a new crest to climb, a new hollow behind it. Gentle around the spawn and
  // scaled back in the dunes and on the high benches, where other relief rules.
  const spawnD = Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z);
  const foldRamp = smoothstep(30, 155, spawnD);
  if (foldRamp > 0.001) {
    const open = 0.34 + 0.66 * (bw.meadow + bw.forest * 0.62);
    const crest = ridged(x * 0.00245 + 6.4, z * 0.00245 - 9.1, 3, 2.05, 0.52);
    const shoulder = ridged(x * 0.0043 - 12.3, z * 0.0043 + 3.6, 3, 2.1, 0.5);
    const hollow = fbm(x * 0.0034 - 5.8, z * 0.0034 + 11.2, 3, 2.0, 0.5);
    const knoll = ridged(x * 0.0092 + 2.2, z * 0.0092 - 6.8, 2, 2.0, 0.5);
    const lift = Math.pow(smoothstep(0.10, 0.90, crest), 1.25) * 17.0
      + Math.pow(smoothstep(0.30, 0.95, shoulder), 1.4) * 7.0
      + Math.pow(smoothstep(0.46, 0.97, knoll), 1.7) * 2.8;
    const dip = Math.max(0, hollow) * 7.0;
    h += foldRamp * open * (lift - dip);
  }

  // ---- the sunken ways: a dry gorge and its high, cracked bench
  // the east side of the continent sits a bench higher, so the gorge floor still
  // lies above the water line
  const bench = smoothstep(300, 780, x);
  if (bench > 0) h += bench * (82 + 18 * fbm(x * 0.0024 - 6.1, z * 0.0024 + 8.2, 3, 2.0, 0.5));
  if (bench > 0.02) {
    const cx = canyonAxisX(z);
    const cd = Math.abs(x - cx);
    // a winding, varying half-width: the gorge opens into bays and pinches
    const halfW = 108 * (0.82 + 0.40 * (fbm(z * 0.0047 + 1.9, x * 0.0047 - 5.5, 3, 2.0, 0.5) * 0.5 + 0.5));
    const t = smoothstep(halfW, halfW * 0.58, cd);
    if (t > 0) {
      // walls fall away in ledges, the floor is lumpy gravel
      const ledge = 0.90 + 0.12 * fbm(x * 0.02 + 3.1, z * 0.02 - 8.4, 2, 2.0, 0.5);
      const depth = 108 * (0.70 + 0.30 * bench) * (0.92 + 0.16 * fbm(z * 0.0031 + 4.4, 1.7, 2, 2.0, 0.5));
      h -= Math.pow(t, 1.05) * depth * bench * ledge;
      // the rim is a broken shelf, not a poured lip
      h += t * (1 - t) * 7.0 * fbm(x * 0.012 - 2.2, z * 0.012 + 6.6, 3, 2.0, 0.5) * bench;
      // crags and buttresses cut into both walls
      h += t * (1 - t) * 11.0 * fbm(x * 0.033 - 1.7, z * 0.033 + 4.1, 3, 2.0, 0.5) * bench;
    }
  }

  // ---- the high plateau: a raised table whose edge is cut away in cliffs
  const px = x - WORLD.plateau.x, pz = z - WORLD.plateau.z;
  const pr = WORLD.plateau.r;
  let pd = Math.hypot(px * 0.97, pz * 1.08);
  // ragged outline: the rim line wanders in and out by a quarter of its radius
  pd *= 1 + 0.24 * fbm(px * 0.0034 + 11.2, pz * 0.0034 - 3.7, 3, 2.0, 0.5);
  if (pd < pr * 1.5) {
    const top = smoothstep(pr, pr * 0.93, pd);
    if (top > 0) {
      // the ground under the table is levelled first, so the top reads level and
      // the rim reads as one cut edge instead of a lumpy knob
      const level = 0.72 + 0.16 * fbm(px * 0.0031 - 4.4, pz * 0.0031 + 9.9, 3, 2.0, 0.5);
      h = h * (1 - top * 0.82) + top * 0.82 * (34 + 8 * fbm(px * 0.006 + 2.2, pz * 0.006 - 6.6, 2, 2.0, 0.5));
      h += Math.pow(top, 1.02) * WORLD.plateau.h * level;
      // broken cliff face: buttresses and gullies pressed into the rim band
      const face = smoothstep(pr, pr * 0.93, pd) * (1 - smoothstep(pr * 0.93, pr * 0.86, pd));
      h += face * 22 * fbm(px * 0.011 + 7.3, pz * 0.011 - 1.8, 3, 2.0, 0.5);
      h += face * 10 * fbm(px * 0.032 + 2.6, pz * 0.032 - 5.3, 3, 2.0, 0.5);
    }
  }

  // ---- the southern buttes: three sheer-sided hills that break the plain
  const bx = x - 360, bz = z - 980;
  const bd = Math.hypot(bx * 0.92, bz * 1.12) * (1 + 0.22 * fbm(bx * 0.0047 - 3.3, bz * 0.0047 + 1.2, 3, 2.0, 0.5));
  if (bd < 300) {
    const bt = smoothstep(250, 190, bd);
    if (bt > 0) h += Math.pow(bt, 1.5) * 118 * (0.9 + 0.2 * fbm(bx * 0.006 + 4.4, bz * 0.006 - 2.1, 3, 2.0, 0.5));
  }

  // ---- the western downs: broad, softly rounded high ground
  const dawnX = x + 760, dawnZ = z - 720;
  const dd = Math.hypot(dawnX * 0.8, dawnZ * 1.1);
  if (dd < 640) {
    const dt = smoothstep(600, 120, dd);
    h += dt * 54 * (0.85 + 0.25 * fbm(x * 0.0022 + 8.8, z * 0.0022 - 4.4, 3, 2.0, 0.5));
  }

  // ---- the north range: one long spine, worn into shoulders and spurs
  const nz = (z + 980) + 250 * Math.sin(x * 0.0011 + 0.3) + 180 * fbm(x * 0.0009 - 4.1, 8.8, 3, 2.0, 0.5);
  const band = Math.exp(-(nz * nz) / (2 * 340 * 340));
  if (band > 0.01) {
    const range = ridged(x * 0.00115 + 31.1, z * 0.00115 - 7.3, 4, 2.02, 0.52);
    const along = 0.55 + 0.62 * (fbm(x * 0.00062 + 6.5, z * 0.00062 + 2.8, 3, 2.0, 0.5) * 0.5 + 0.5);
    const spur = ridged(x * 0.0034 - 3.3, z * 0.0034 + 9.7, 3, 2.0, 0.5);
    const crest = Math.pow(smoothstep(0.12, 0.92, range), 1.25);
    h += band * along * (110 + 380 * crest + 46 * smoothstep(0.30, 0.92, spur) * crest);
  }

  // ---- the rim and the lands beyond: one continuous range field, so the edge of
  // the playable disc is a shoulder of mountains rather than a wall around it.
  // Direction decides how high the rim stands (with passes), distance decides
  // how far the chains carry on into the haze.
  const r = Math.hypot(x, z);
  if (r > 1150) {
    const az = Math.atan2(z, x);
    const lob = 0.5 + 0.5 * fbm(Math.cos(az) * 2.1 + 5.5, Math.sin(az) * 2.1 - 3.3, 3, 2.0, 0.5);
    // passes: a few directions stay low enough to see the country beyond. Most of
    // them come from the direction field; two are cut on purpose (east and south)
    // so the horizon is never closed all the way round.
    let open = 0.04 + 1.30 * Math.pow(smoothstep(0.12, 0.86, lob), 1.35);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const pEast = Math.exp(-Math.pow(wrap(az - 0.10), 2) / 0.032);
    const pSouth = Math.exp(-Math.pow(wrap(az - 2.02), 2) / 0.028);
    open *= 1 - 0.90 * Math.max(pEast, pSouth);
    const chain = 0.5 + 0.5 * fbm(x * 0.00040 + 3.3, z * 0.00040 - 9.1, 3, 2.0, 0.5);
    const crest = ridged(x * 0.00090 + 9.9, z * 0.00090 + 2.2, 4, 2.02, 0.5);
    const shoulder = Math.pow(smoothstep(0.05, 0.92, crest), 1.15);
    const rise = smoothstep(1150, 1950, r);
    // ranges stand taller further out, so they stack in layers from the meadow
    const grow = 1 + 0.55 * smoothstep(1700, 4600, r);
    h += rise * open * (100 + (240 + 360 * chain) * shoulder * grow);
    h += rise * open * shoulder * 16 * fbm(x * 0.021 - 4.2, z * 0.021 + 7.7, 3, 2.0, 0.5);
    // a second, coarser chain far away gives the horizon a second rank of peaks
    if (r > 2600) {
      const farT = smoothstep(2600, 5200, r);
      const far2 = ridged(x * 0.00042 - 13.4, z * 0.00042 + 6.7, 4, 2.02, 0.52);
      h += farT * (0.30 + 0.70 * open) * 210 * Math.pow(smoothstep(0.1, 0.9, far2), 1.2);
    }
  }

  // lake basin, shore line bent by noise so it is never a circle. The bank is
  // wide and shallow rather than a wall: a walker, a road and the grass all
  // have somewhere to stand between the meadow and the water.
  const ld = Math.hypot(x - WORLD.lake.x, z - WORLD.lake.z);
  const warp = fbm(x * 0.0075 + 2.1, z * 0.0075 - 7.7, 3, 2.0, 0.5);
  const rr = WORLD.lake.r * (1 + warp * 0.19);
  const b = smoothstep(rr * 1.02, rr * 0.60, ld);
  if (b > 0) {
    h = h * (1 - b * 0.80) - b * 16.5;
  }

  // keep every hollow outside the lake above the water line, so the only water
  // in the valley is the lake itself and not a scatter of white puddles
  const guard = smoothstep(rr * 1.45, rr * 0.95, ld);
  if (guard < 0.999) {
    const floor = 1.15, k = 1.1;
    const smax = 0.5 * (h + floor + Math.sqrt((h - floor) * (h - floor) + k * k));
    h = h * guard + smax * (1 - guard);
  }

  // flatten the spawning meadow a little so the first seconds read clean — done
  // before the shelves, so a pad (the palace court) always wins where it stands
  const sd = Math.hypot(x - WORLD.spawn.x, z - WORLD.spawn.z);
  const flat = smoothstep(46, 8, sd) * 0.75;
  if (flat > 0) {
    const base = 9.5 + fbm(WORLD.spawn.x * 0.00205 + 31.7, WORLD.spawn.z * 0.00205 - 12.3, 4, 2.02, 0.5) * 21;
    h = h * (1 - flat) + base * flat;
  }

  // the ruins, the gate and the mill stand on level shelves
  if (!_inPad) {
    for (const p of PADS) {
      if (p.box) {
        // a rounded box shelf: flat inside hx/hz, blended to nothing at margin
        const dx = Math.abs(x - p.x) - p.hx, dz = Math.abs(z - p.z) - p.hz;
        const qx = Math.max(dx, 0), qz = Math.max(dz, 0);
        const dist = Math.hypot(qx, qz) + Math.min(0, Math.max(dx, dz));
        if (dist > p.margin) continue;
        const t = (dist <= 0 ? 1 : smoothstep(p.margin, 0, dist)) * (p.k || 0.92);
        if (t > 0.001) h = h * (1 - t) + padTarget(p) * t;
        continue;
      }
      const dx = x - p.x, dz = z - p.z;
      if (dx > p.r * (p.blend || 2.0) || dx < -p.r * (p.blend || 2.0) || dz > p.r * (p.blend || 2.0) || dz < -p.r * (p.blend || 2.0)) continue;
      const d = Math.hypot(dx, dz);
      const blend = p.blend || 2.0;
      if (d > p.r * blend) continue;
      const t = smoothstep(p.r * blend, p.r * 0.8, d) * (p.k || 0.92);
      if (t > 0.001) h = h * (1 - t) + padTarget(p) * t;
    }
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

// how deep inside the gorge a point is, 0..1 — used by the traits HUD
export function canyonDepth(x, z) {
  if (x < 380) return 0;
  const bench = smoothstep(430, 900, x);
  const cd = Math.abs(x - canyonAxisX(z));
  const halfW = 150 * (0.82 + 0.36 * (fbm(z * 0.0047 + 1.9, x * 0.0047 - 5.5, 3, 2.0, 0.5) * 0.5 + 0.5));
  return bench * smoothstep(halfW, halfW * 0.55, cd);
}
