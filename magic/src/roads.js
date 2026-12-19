// The road network of the continent: the King's Road, the highway arms that
// lead to each region's gate, and the footpaths that leave them for the places
// only a walker finds. One plan feeds everything downstream — the heightfield
// is pressed flat under the bed, the ground shader paints paved stone, packed
// earth, ruts and a worn verge from the same mask, grass and trees thin out
// over it, the signposts stand at the forks and the parchment map draws the
// same lines it can walk.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2 } from './noise.js';
import { TOWNS, SOTDAE, TOWN_BY_ID } from './towns-data.js';
import { PROLOGUE_PAGE } from './mode.js';

// The palace and the village under it live only on the prologue's own page.
// In the open world no signpost board points at them: the roads stay, the
// destinations that no longer stand there are left off the boards.
const PROLOGUE_ONLY_DEST = new Set(['palace', 'market']);

// the camp keeps its name for the NPC and the narrative
export const PLACES = {
  camp: { x: 26, z: 66 },
  palace: { x: 60, z: 10 },
  market: { x: 10, z: 90 },
  lake: { x: -160, z: 78 },
  mill: { x: -160, z: 210 },
  pavilion: { x: -215, z: 185 },
  downs: { x: -760, z: 720 },
  altar: { x: 120, z: -8 },
  glade: { x: -160, z: -60 },
  tower: { x: -235, z: -150 },
  cave: { x: -318, z: -296 },
  arch: { x: 320, z: 30 },
  dunes: { x: 760, z: 60 },
  canyon: { x: 930, z: -70 },
  pass: { x: 66, z: -540 },
  southgate: { x: 315, z: 720 },
  lookout: { x: 205, z: -180 },
  shrine: { x: 150, z: 380 },
  village: { x: -560, z: -180 },
  jangdok: { x: -520, z: -205 },
  stonewall: { x: -600, z: -150 },
  highland: { x: -772, z: -230 },
  palaceFork: { x: 58, z: 30 },
  windFork: { x: 500, z: 48 },
  southFork: { x: 120, z: 320 },
  rimFork: { x: 900, z: 50 },
  // the footpath from the glowcap grove up to the World Tree sanctuary
  groveTrail: { x: -544, z: -502 },
  glowgrove: { x: -522, z: -520 },
  worldtree: { x: -576, z: -552 },
  // the frost ridge trail: from the north pass up the mountain to the stone shrine
  frostTrail: { x: 66, z: -540 },
  sansindang: { x: 112, z: -664 },
  // the oasis in the Ash Dunes, where the sand trail leaves the Ash Road
  oasis: { x: 690, z: 150 },
  // the two towns and the shrine ridge: lanes leave the main roads for them
  willow: { x: TOWN_BY_ID.willow.x, z: TOWN_BY_ID.willow.z },
  willowLane: { x: -51, z: 182 },
  charcoal: { x: TOWN_BY_ID.charcoal.x, z: TOWN_BY_ID.charcoal.z },
  charcoalLane: { x: -268, z: -182 },
  sotdae: { x: SOTDAE.x, z: SOTDAE.z },
};

// every signpost board names a place with its dictionary key
export const DEST = {
  palace: 'landmark.palace.name',
  camp: 'landmark.camp.name',
  market: 'landmark.market.name',
  lake: 'landmark.lake.name',
  mill: 'landmark.mill.name',
  pavilion: 'landmark.pavilion.name',
  downs: 'landmark.downs.name',
  altar: 'landmark.altar.name',
  glade: 'landmark.glade.name',
  tower: 'landmark.tower.name',
  cave: 'landmark.frostcave.name',
  arch: 'landmark.arch.name',
  dunes: 'region.desert.name',
  canyon: 'landmark.canyonwatch.name',
  pass: 'landmark.northpass.name',
  southgate: 'landmark.southgate.name',
  lookout: 'landmark.lookout.name',
  shrine: 'landmark.hiddenshrine.name',
  village: 'region.village.name',
  jangdok: 'landmark.jangdokdae.name',
  stonewall: 'landmark.stonewall.name',
  highland: 'landmark.highlandgate.name',
  glowgrove: 'landmark.glowgrove.name',
  worldtree: 'landmark.worldtree.name',
  sansindang: 'landmark.sansindang.name',
  oasis: 'landmark.oasis.name',
  willow: 'landmark.willow.name',
  charcoal: 'landmark.charcoal.name',
  sotdae: 'landmark.sotdae.name',
};

// --------------------------------------------------------------- the plan
// kind: 'main' is a wagon road, 'trail' is a footpath. Paved main roads are cut
// stone near the king's city and turn to packed earth past the city wall.
const NETWORK = [
  {
    id: 'king', kind: 'main', width: 4.4, paved: true, wobble: 2.6,
    // 왕의 길: 왕궁 터 → 야영지 갈림목 → 불탄 시장터 → 남쪽 들판 → 남문 초소
    via: ['palace', 'palaceFork', 'camp', 'market', [30, 170], [60, 245], 'southFork',
      [200, 470], [265, 600], 'southgate'],
  },
  {
    id: 'lake', kind: 'main', width: 4.0, wobble: 3.0,
    // 호수길: 야영지 → 동호안 → 남호안 → 물레방아 → 서남 다운스
    via: ['camp', [-18, 84], [-22, 116], [-34, 152], [-56, 176], [-88, 200], [-124, 214], 'mill',
      [-230, 272], [-310, 342], [-400, 415], [-505, 495], [-615, 575], [-705, 655], 'downs'],
  },
  {
    id: 'wind', kind: 'main', width: 3.8, wobble: 2.8,
    // 바람길: 야영지 북쪽 갈림목 → 바람의 제단 → 북쪽 고개 어귀
    via: ['palaceFork', [104, 4], 'altar', [100, -60], [112, -130], [126, -210], [126, -290],
      [110, -380], [88, -460], 'pass'],
  },
  {
    id: 'forest', kind: 'main', width: 3.4, wobble: 3.4,
    // 숲길: 갈림목 → 이끼 숲터 → 무너진 탑
    via: ['palaceFork', [14, -6], [-70, -34], [-122, -50], 'glade', [-198, -100], 'tower'],
  },
  {
    id: 'ash', kind: 'main', width: 4.0, wobble: 3.2,
    // 재의 길: 야영지 → 재의 아치 → 모래벌 → 협곡 전망대
    via: ['camp', [104, 76], [186, 62], [254, 44], [320, 30], 'arch', [430, 44], [540, 50],
      [650, 54], [720, 58], 'dunes', [836, 62], [886, 56], [922, 22], 'rimFork', [942, -20], 'canyon'],
  },
  // ---- footpaths: narrow, wandering, and they carry the small destinations
  { id: 'mill-pavilion', kind: 'trail', width: 1.7, wobble: 4.5, via: ['mill', [-176, 200], [-194, 194], 'pavilion'] },
  { id: 'south-shrine', kind: 'trail', width: 1.6, wobble: 5.0, via: ['southFork', [140, 345], 'shrine'] },
  { id: 'wind-lookout', kind: 'trail', width: 1.6, wobble: 4.2, via: [[126, -210], [160, -196], [184, -186], 'lookout'] },
  { id: 'forest-cave', kind: 'trail', width: 1.6, wobble: 3.0, maxGrade: 0.26, via: ['tower', [-268, -182], [-288, -214], [-278, -242], [-292, -266], 'cave'] },
  { id: 'canyon-walk', kind: 'trail', width: 1.6, wobble: 2.2, via: ['rimFork', [922, 26], [928, -6], [924, -44], [930, -78], [926, -108]] },
  { id: 'village-jangdok', kind: 'trail', width: 1.8, wobble: 3.0, via: ['village', [-540, -194], 'jangdok'] },
  { id: 'village-wall', kind: 'trail', width: 1.8, wobble: 3.0, via: ['village', [-580, -166], 'stonewall'] },
  { id: 'highland', kind: 'trail', width: 1.7, wobble: 2.0, maxGrade: 0.26, bedGrade: 0.34, via: ['highland', [-794, -206], [-812, -186], [-780, -166], [-806, -142], [-774, -118], [-798, -94], [-806, -70], [-778, -54], [-742, -60]] },
  // the root-path: from the glowcap grove's edge across the saddle to the foot
  // of the World Tree's approach root
  {
    id: 'greattree', kind: 'trail', width: 1.7, wobble: 1.4, maxGrade: 0.34, bedGrade: 0.40,
    via: ['groveTrail', [-541, -512], [-540, -522], [-548, -530], [-558, -535], [-565, -541], [-570, -547], 'worldtree'],
  },
  // the frost ridge trail: leaves the north pass and switchbacks up the bare
  // ridge above it to the stone shrine (산신당) on the shoulder
  {
    id: 'frostridge', kind: 'trail', width: 2.6, wobble: 1.0, maxGrade: 0.40, bedGrade: 0.34,
    via: ['pass', [60, -550], [70, -570], [60, -580], [75, -590], [95, -595], [115, -585],
      [115, -600], [110, -620], [104, -638], [121, -646], [121, -658], 'sansindang'],
  },
  // the sand trail: leaves the Ash Road at the dunes and loops south by the
  // oasis before climbing back to the canyon rim, so the dunes are walked
  // instead of only crossed. It joins the ash road and the canyon walk together.
  {
    id: 'sandtrail', kind: 'trail', width: 2.0, wobble: 2.2, maxGrade: 0.36, bedGrade: 0.32,
    via: ['dunes', [744, 88], [724, 106], [708, 126], [714, 146], [710, 164], [706, 174],
      [742, 184], [788, 174], [828, 138], [856, 104], [880, 78], [896, 62], 'rimFork'],
  },
  // the village lane: leaves the lake road south of the lake and comes down into
  // the square of 버들개 past the sotdae at its gate
  {
    id: 'willowlane', kind: 'trail', width: 2.8, wobble: 1.2, maxGrade: 0.30, bedGrade: 0.26,
    via: ['willowLane', [-50, 186], [-52, 191], 'willow'],
  },
  // the hill path from the village square up to the sotdae ridge
  {
    id: 'sotdaepath', kind: 'trail', width: 1.8, wobble: 3.0, maxGrade: 0.30, bedGrade: 0.28,
    via: ['willow', [-70, 212], [-86, 222], [-100, 233], [-116, 244], 'sotdae'],
  },
  // the charcoal lane: the woodcutters' track from the frost-cave footpath into
  // the charcoal burners' clearing
  {
    id: 'charcoallane', kind: 'trail', width: 2.2, wobble: 1.6, maxGrade: 0.30, bedGrade: 0.28,
    via: ['charcoalLane', [-278, -172], [-284, -166], 'charcoal'],
  },
];

// forks: the signposts, the little camps and the stone markers all hang off this
const FORKS = [
  {
    id: 'camp', at: 'camp', sign: 'crossroads', camp: false,
    boards: [{ to: 'palace' }, { to: 'lake' }, { to: 'arch' }, { to: 'southgate' }],
  },
  {
    id: 'palace', at: 'palaceFork', sign: 'threeway', camp: true,
    boards: [{ to: 'palace' }, { to: 'altar' }, { to: 'tower' }, { to: 'camp' }],
  },
  {
    id: 'mill', at: 'mill', sign: 'threeway', camp: false,
    boards: [{ to: 'downs' }, { to: 'pavilion' }, { to: 'lake' }],
  },
  {
    id: 'tower', at: 'tower', sign: 'threeway', camp: false,
    boards: [{ to: 'cave' }, { to: 'glade' }, { to: 'altar' }],
  },
  {
    id: 'rim', at: 'rimFork', sign: 'threeway', camp: true,
    boards: [{ to: 'canyon' }, { to: 'dunes' }, { to: 'arch' }],
  },
  {
    id: 'south', at: 'southFork', sign: 'threeway', camp: false,
    boards: [{ to: 'shrine' }, { to: 'southgate' }, { to: 'market' }],
  },
  {
    id: 'basin', at: 'village', sign: 'threeway', camp: true,
    boards: [{ to: 'jangdok' }, { to: 'stonewall' }, { to: 'highland' }],
  },
  {
    id: 'groveTrail', at: 'groveTrail', sign: 'threeway', camp: false,
    boards: [{ to: 'worldtree' }, { to: 'glowgrove' }],
  },
  {
    id: 'worldtree', at: 'worldtree', sign: 'threeway', camp: false,
    boards: [{ to: 'glowgrove' }],
  },
  {
    id: 'frostTrail', at: 'frostTrail', sign: 'threeway', camp: false,
    boards: [{ to: 'sansindang' }, { to: 'altar' }],
  },
  {
    id: 'dunes', at: 'dunes', sign: 'threeway', camp: false,
    boards: [{ to: 'oasis' }, { to: 'arch' }, { to: 'canyon' }],
  },
  // the village and the ridge: a post in the square and one at the poles
  {
    id: 'willow', at: 'willow', sign: 'crossroads', camp: true,
    boards: [{ to: 'lake' }, { to: 'mill' }, { to: 'sotdae' }, { to: 'camp' }],
  },
  {
    id: 'sotdae', at: 'sotdae', sign: 'threeway', camp: false,
    boards: [{ to: 'willow' }, { to: 'lake' }],
  },
  {
    id: 'charcoal', at: 'charcoal', sign: 'threeway', camp: true,
    boards: [{ to: 'tower' }, { to: 'glade' }, { to: 'cave' }],
  },
];

// ------------------------------------------------------------ small helpers
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function resolve(p) {
  if (Array.isArray(p)) return { x: p[0], z: p[1] };
  return PLACES[p] || { x: 0, z: 0 };
}

function lineOf(a, b, step = 3) {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(2, Math.round(d / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  }
  return out;
}

// the worst rise between two neighbouring samples, as rise over run
function maxGrade(pts, hAt) {
  let g = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (d < 0.4) continue;
    const rise = Math.abs(hAt(pts[i].x, pts[i].z) - hAt(pts[i - 1].x, pts[i - 1].z));
    g = Math.max(g, rise / d);
  }
  return g;
}

// the ground as the bed will feel it: a few metres of averaging takes the
// single-sample spikes out, so a route is judged on the slope a walker meets
function softHeight(field) {
  const c = 1.8;
  return (x, z) => (field.sample(x, z) * 2 + field.sample(x + c, z) + field.sample(x - c, z)
    + field.sample(x, z + c) + field.sample(x, z - c)) / 6;
}

// the slope of the bed itself (the smoothed profile the heightfield is pressed to)
function profileGrade(pts) {
  let g = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (d < 0.4) continue;
    g = Math.max(g, Math.abs(pts[i].y - pts[i - 1].y) / d);
  }
  return g;
}

// a bed no walker has to scramble up: the profile is swept until no two samples
// rise faster than the road's own grade limit
function clampProfile(pts, maxG) {
  const d = (i, j) => Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) || 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < pts.length; i++) {
      const lim = maxG * d(i - 1, i);
      const dy = pts[i].y - pts[i - 1].y;
      if (dy > lim) pts[i].y = pts[i - 1].y + lim;
      else if (dy < -lim) pts[i].y = pts[i - 1].y - lim;
    }
    for (let i = pts.length - 2; i >= 0; i--) {
      const lim = maxG * d(i, i + 1);
      const dy = pts[i].y - pts[i + 1].y;
      if (dy > lim) pts[i].y = pts[i + 1].y + lim;
      else if (dy < -lim) pts[i].y = pts[i + 1].y - lim;
    }
  }
  // round the corners the sweeps leave behind
  for (let it = 0; it < 2; it++) {
    const copy = pts.map((p) => p.y);
    for (let i = 1; i < pts.length - 1; i++) pts[i].y = (copy[i - 1] + copy[i] * 2 + copy[i + 1]) / 4;
  }
}

// A straight line that is too steep becomes a run of switchbacks: a wave laid
// across the fall line, long enough that its grade comes down to what a walker
// can take. The wave amplitude widens until the ground agrees.
function switchback(a, b, hAt, maxG, amp0) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len, nz = dx / len;
  const straight = lineOf(a, b, 3);
  const need = Math.min(5.0, maxGrade(straight, hAt) / maxG);
  let amp = Math.max(6, amp0);
  let best = null;
  for (let iter = 0; iter < 5; iter++) {
    const r = Math.max(1.05, need * (1.0 - iter * 0.04));
    const wave = Math.max(18, Math.min(240, (2 * Math.PI * amp) / Math.sqrt(Math.max(0.05, r * r - 1))));
    const n = Math.max(8, Math.round(len / 2.2));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = Math.sin((t * len / wave) * Math.PI * 2) * amp * Math.sin(Math.PI * Math.min(1, t));
      pts.push({ x: a.x + dx * t + nx * off, z: a.z + dz * t + nz * off });
    }
    const g = maxGrade(pts, hAt);
    best = { pts, g, amp };
    if (g <= maxG * 1.12) break;
    amp *= 1.28;
  }
  return best ? best.pts : straight;
}

// smooth a polyline in place (keeps the ends)
function roundCorners(pts, passes = 2) {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const out = [cur[0]];
    for (let i = 1; i < cur.length - 1; i++) {
      out.push({
        x: (cur[i - 1].x + cur[i].x * 2 + cur[i + 1].x) / 4,
        z: (cur[i - 1].z + cur[i].z * 2 + cur[i + 1].z) / 4,
      });
    }
    out.push(cur[cur.length - 1]);
    cur = out;
  }
  return cur;
}

function resample(pts, step = 2) {
  const out = [{ x: pts[0].x, z: pts[0].z }];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (seg < 1e-6) continue;
    let pos = 0;
    while (acc + (seg - pos) >= step) {
      pos += step - acc;
      const t = pos / seg;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      acc = 0;
    }
    acc += seg - pos;
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.z - tail.z) > step * 0.35) out.push({ x: last.x, z: last.z });
  else out[out.length - 1] = { x: last.x, z: last.z };
  return out;
}

// ------------------------------------------------------------------- class
export class Roads {
  constructor(field, res = 2048) {
    this.field = field;
    this.res = res;
    this.size = WORLD.size;
    this.cell = this.size / res;
    this.data = new Float32Array(res * res * 4); // r main · g trail · b paved · a ruts
    this.paths = [];
    this.forks = [];
    this.nodes = {};
    const hAt = softHeight(field);

    for (const plan of NETWORK) this.buildPath(plan, hAt);
    this.buildGrid();
    this.buildTexture();
    this.placeForks();
  }

  // ---- one route: sorted waypoints, snaked where the ground is too steep
  buildPath(plan, hAt) {
    const maxG = plan.maxGrade || (plan.kind === 'main' ? 0.34 : 0.30);
    const wp = plan.via.map(resolve);
    let pts = [];
    for (let i = 0; i < wp.length - 1; i++) {
      const a = wp[i], b = wp[i + 1];
      const straight = lineOf(a, b, 3);
      const g = maxGrade(straight, hAt);
      let seg;
      if (g > maxG) {
        const amp0 = plan.kind === 'trail' ? Math.min(26, Math.max(10, Math.hypot(b.x - a.x, b.z - a.z) * 0.25)) : 10;
        seg = switchback(a, b, hAt, maxG, amp0);
      } else {
        // a gentle wandering offset so no road is a ruler line
        const wob = plan.wobble || 0;
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        seg = straight.map((p, k) => {
          const t = k / (straight.length - 1);
          const w = (noise2(p.x * 0.011 + 4.1, p.z * 0.011 - 2.7) * 0.7
            + noise2(p.x * 0.034 - 1.3, p.z * 0.034 + 6.2) * 0.3) * wob * Math.sin(Math.PI * Math.min(1, t * 1.0 + 0.02));
          return { x: p.x + nx * w, z: p.z + nz * w };
        });
      }
      // join without doubling the shared node
      pts = pts.length ? pts.concat(seg.slice(1)) : seg;
    }
    pts = resample(roundCorners(pts, 1), 2.0);

    // arc length + the ground height along the bed, smoothed so the bed rolls
    // over bumps instead of copying every one
    let len = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      pts[i].s = len;
      pts[i].h = hAt(pts[i].x, pts[i].z);
    }
    const win = 5;
    const raw = pts.map((p) => p.h);
    for (let i = 0; i < pts.length; i++) {
      let sum = 0, n = 0;
      for (let k = -win; k <= win; k++) {
        const j = i + k;
        if (j < 0 || j >= pts.length) continue;
        sum += raw[j]; n++;
      }
      pts[i].y = sum / n;
    }
    // the bed itself is kept walkable; where the ground disagrees, the heightfield
    // is cut or filled under the road (the shelf every mountain road cuts)
    clampProfile(pts, plan.bedGrade || (plan.kind === 'main' ? 0.42 : 0.38));
    let dev = 0;
    for (const p of pts) dev = Math.max(dev, Math.abs(p.h - p.y));

    const path = {
      id: plan.id, kind: plan.kind, width: plan.width,
      paved: !!plan.paved, pts, len,
      grade: maxGrade(pts, hAt),
      gradeProfile: profileGrade(pts),
      deviation: dev,
    };
    this.paths.push(path);
    this.nodes[plan.id] = path;

    // paint the bed: pave the king's road, press wheel ruts into the earth roads
    this.stamp(pts, plan.width, plan.kind === 'main' ? 0 : 1);
    if (plan.paved) this.stamp(pts, plan.width * 0.80, 2, 0.95);
    if (plan.kind === 'main') this.stampRuts(pts, plan.width);
    return path;
  }

  // brush a value along a polyline: a soft round brush every half metre
  stamp(pts, width, channel, value = 1, jitterAmp = 0.45) {
    const res = this.res, size = this.size, cell = this.cell, data = this.data;
    const rCells = (width * 0.5) / cell;
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.round(d / 0.5));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    dense.push(pts[pts.length - 1]);
    for (const p of dense) {
      const jitter = noise2(p.x * 0.11, p.z * 0.11) * jitterAmp + noise2(p.x * 0.37, p.z * 0.37) * jitterAmp * 0.55;
      const cx = (p.x + size / 2) / cell;
      const cz = (p.z + size / 2) / cell;
      const r = rCells * (1 + jitter * 0.35);
      const rInt = Math.ceil(r + 1);
      for (let dz = -rInt; dz <= rInt; dz++) {
        const z = Math.floor(cz) + dz;
        if (z < 0 || z >= res) continue;
        for (let dx = -rInt; dx <= rInt; dx++) {
          const x = Math.floor(cx) + dx;
          if (x < 0 || x >= res) continue;
          const d = Math.hypot(x - cx, z - cz) / r;
          if (d > 1.2) continue;
          const v = value * Math.max(0, 1 - d * d);
          const idx = (z * res + x) * 4 + channel;
          if (v > data[idx]) data[idx] = v;
        }
      }
    }
  }

  // two worn wheel ruts in the earth roads, and a dusty centre crown
  stampRuts(pts, width) {
    const res = this.res, cell = this.cell, size = this.size, data = this.data;
    const half = width * 0.5;
    const rCells = 0.42 / cell;
    const off = half * 0.46;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 1;
      const nx = -dz / d, nz = dx / d;
      for (const side of [-1, 1]) {
        const cx = (a.x + nx * off * side + size / 2) / cell;
        const cz = (a.z + nz * off * side + size / 2) / cell;
        const rInt = Math.ceil(rCells + 1);
        for (let gz = -rInt; gz <= rInt; gz++) {
          const z = Math.floor(cz) + gz;
          if (z < 0 || z >= res) continue;
          for (let gx = -rInt; gx <= rInt; gx++) {
            const x = Math.floor(cx) + gx;
            if (x < 0 || x >= res) continue;
            const dd = Math.hypot(x - cx, z - cz) / rCells;
            if (dd > 1.15) continue;
            const v = Math.max(0, 1 - dd * dd) * 0.8;
            const idx = (z * res + x) * 4 + 3;
            if (v > data[idx]) data[idx] = v;
          }
        }
      }
    }
  }

  // a paved forecourt in front of the palace ruins, and the crossroads square
  stampPlaza(x, z, r, value = 1) {
    const res = this.res, cell = this.cell, size = this.size, data = this.data;
    const cx = (x + size / 2) / cell, cz = (z + size / 2) / cell;
    const rC = r / cell;
    for (let dz = -Math.ceil(rC) - 1; dz <= Math.ceil(rC) + 1; dz++) {
      for (let dx = -Math.ceil(rC) - 1; dx <= Math.ceil(rC) + 1; dx++) {
        const ix = Math.floor(cx) + dx, iz = Math.floor(cz) + dz;
        if (ix < 0 || iz < 0 || ix >= res || iz >= res) continue;
        const d = Math.hypot(ix - cx, iz - cz) / rC;
        if (d > 1) continue;
        const w = value * (1 - sstep(0.72, 1, d));
        const k = (iz * res + ix) * 4;
        const edge = noise2(ix * 0.09, iz * 0.09) * 0.25;
        if (w + edge > data[k]) data[k] = w + edge;
        if (w + edge > data[k + 2]) data[k + 2] = w + edge;
      }
    }
  }

  buildGrid() {
    this.gstep = 4;
    this.gn = Math.ceil(this.size / this.gstep);
    this.grid = new Map();
    for (const p of this.paths) {
      p.pts.forEach((pt, i) => {
        const gx = Math.floor((pt.x + this.size / 2) / this.gstep);
        const gz = Math.floor((pt.z + this.size / 2) / this.gstep);
        const k = gz * this.gn + gx;
        let a = this.grid.get(k);
        if (!a) { a = []; this.grid.set(k, a); }
        a.push({ pt, path: p, i });
      });
    }
  }

  // nearest centreline sample (path, index, distance) around a point
  nearest(x, z, radius = 3) {
    const gx = Math.floor((x + this.size / 2) / this.gstep);
    const gz = Math.floor((z + this.size / 2) / this.gstep);
    let best = null, bestD = Infinity;
    for (let ring = 0; ring <= radius; ring++) {
      for (let oz = -ring; oz <= ring; oz++) {
        for (let ox = -ring; ox <= ring; ox++) {
          if (ring > 0 && Math.abs(ox) !== ring && Math.abs(oz) !== ring) continue;
          const a = this.grid.get((gz + oz) * this.gn + (gx + ox));
          if (!a) continue;
          for (const e of a) {
            const d = Math.hypot(e.pt.x - x, e.pt.z - z);
            if (d < bestD) { bestD = d; best = e; }
          }
        }
      }
      if (best && ring >= 1) break;
    }
    return best ? { ...best, dist: bestD } : null;
  }

  buildTexture() {
    const n = this.res;
    const data = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      data[i * 4] = Math.min(255, this.data[i * 4] * 255 * 1.22);
      data[i * 4 + 1] = Math.min(255, this.data[i * 4 + 1] * 255 * 1.22);
      data[i * 4 + 2] = Math.min(255, this.data[i * 4 + 2] * 255 * 1.1);
      data[i * 4 + 3] = Math.min(255, this.data[i * 4 + 3] * 255);
    }
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    this.texture = t;
  }

  at(x, z) {
    return this.atMask(x, z, 2);
  }

  // which channel: 0 main, 1 trail, 2 paved, 3 ruts
  atMask(x, z, ch) {
    const n = this.res, cell = this.cell;
    const fx = (x + this.size / 2) / cell, fz = (z + this.size / 2) / cell;
    if (fx < 1 || fz < 1 || fx >= n - 2 || fz >= n - 2) return 0;
    const x0 = Math.floor(fx), z0 = Math.floor(fz);
    const tx = fx - x0, tz = fz - z0;
    const b = (x0 + z0 * n) * 4 + ch;
    const a = this.data[b], bb = this.data[b + 4];
    const c = this.data[b + n * 4], d = this.data[b + n * 4 + 4];
    return (a * (1 - tx) + bb * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // the walkable road amount used by physics and planting (main and footpath)
  walkAt(x, z) {
    const x0 = Math.max(1, Math.min(this.res - 3, Math.floor((x + this.size / 2) / this.cell)));
    const z0 = Math.max(1, Math.min(this.res - 3, Math.floor((z + this.size / 2) / this.cell)));
    const k = (z0 * this.res + x0) * 4;
    const d = this.data;
    return Math.max(d[k], d[k + 4], d[k + this.res * 4], d[k + this.res * 4 + 4],
      (d[k + 1] + d[k + 5] + d[k + this.res * 4 + 1] + d[k + this.res * 4 + 5]) * 0.43);
  }

  // ---- forks: signpost, marker and camp positions, snapped off the roadway
  placeForks() {
    for (const f of FORKS) {
      const p = PLACES[f.at];
      if (!p) continue;
      const near = this.nearest(p.x, p.z, 4);
      const spot = this.offRoad(p.x, p.z, 6.5);
      const boards = f.boards
        .filter((b) => PROLOGUE_PAGE || !PROLOGUE_ONLY_DEST.has(b.to))
        .map((b) => {
          const t = PLACES[b.to];
          const d = t ? this.roadDistance(spot, t) : 0;
          return { key: b.key || DEST[b.to], to: b.to, dist: Math.round(d / 10) * 10 };
        });
      this.forks.push({
        id: f.id, x: spot.x, z: spot.z, cx: p.x, cz: p.z,
        kind: f.sign, camp: !!f.camp, boards, near,
      });
    }
    // the city square and the palace forecourt are paved ground
    this.stampPlaza(PLACES.camp.x, PLACES.camp.z, 10.5, 0.92);
    this.stampPlaza(PLACES.palace.x, PLACES.palace.z, 13, 0.88);
    this.buildTexture();
  }

  // stand a prop on the verge: look outward from a fork for dry, flat, road-free ground
  offRoad(x, z, dist = 6.5) {
    let best = { x, z }, bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = x + Math.cos(a) * dist, pz = z + Math.sin(a) * dist;
      const road = this.walkAt(px, pz);
      const h = this.field.sample(px, pz);
      const e = 1.2;
      const slope = Math.abs(this.field.sample(px + e, pz) - this.field.sample(px - e, pz))
        + Math.abs(this.field.sample(px, pz + e) - this.field.sample(px, pz - e));
      const score = -road * 8 - slope * 0.8 - Math.abs(h - WORLD.waterLevel - 1) * 0.02;
      if (score > bestScore) { bestScore = score; best = { x: px, z: pz }; }
    }
    return best;
  }

  // distance along the bed from a point to a named place, else as the crow flies
  roadDistance(from, to) {
    const a = this.nearest(from.x, from.z, 4);
    if (!a) return Math.hypot(from.x - to.x, from.z - to.z);
    const b = this.nearest(to.x, to.z, 4);
    if (b && b.path === a.path) return Math.abs(b.pt.s - a.pt.s);
    return Math.hypot(from.x - to.x, from.z - to.z);
  }

  // press a level bed into the heightfield: level across, rolling along
  applyToField(field, iterations = 2, maxCut = 11) {
    const n = field.n, res = this.res, d = this.data;
    const scale = (res - 1) / (n - 1);
    const base = Float32Array.from(field.h);
    for (let j = 1; j < n - 1; j++) {
      const mz = Math.min(res - 1, Math.round(j * scale));
      for (let i = 1; i < n - 1; i++) {
        const mx = Math.min(res - 1, Math.round(i * scale));
        const k4 = (mz * res + mx) * 4;
        const maskW = Math.max(d[k4], d[k4 + 1], d[k4 + 2] * 0.9);
        const k = j * n + i;
        const x = -this.size / 2 + i * field.cell;
        const z = -this.size / 2 + j * field.cell;
        const near = this.nearest(x, z, 2);
        if (!near) continue;
        // a footpath is narrower than one heightfield cell, so the bed is pressed
        // in by distance from the centreline as well as by the painted mask —
        // otherwise a 1.6 m trail can slip between samples and stay a slope
        const geoW = 1 - Math.min(1, Math.max(0, (near.dist - (near.path.width * 0.5 + 0.4)) / 1.5));
        const w = Math.max(maskW, geoW * 0.92);
        if (w < 0.02) continue;
        // never cut a trench below the water line or lift the bed through a peak
        let target = Math.max(near.pt.y, WORLD.waterLevel + 0.45);
        target = Math.max(base[k] - maxCut, Math.min(base[k] + maxCut, target));
        const a = Math.min(0.94, w * 1.06);
        field.h[k] = base[k] * (1 - a) + target * a;
      }
    }
    // a light pass to take the kinks out of the new shelf, inside a band so the
    // cut never bleeds into the hillside beyond the verge
    if (iterations <= 0) return;
    const band = new Uint8Array(n * n);
    for (let j = 1; j < n - 1; j++) {
      const mz = Math.min(res - 1, Math.round(j * scale));
      for (let i = 1; i < n - 1; i++) {
        const mx = Math.min(res - 1, Math.round(i * scale));
        const k4 = (mz * res + mx) * 4;
        const x = -this.size / 2 + i * field.cell;
        const z = -this.size / 2 + j * field.cell;
        const near = this.nearest(x, z, 2);
        const geo = near ? 1 - Math.min(1, Math.max(0, (near.dist - (near.path.width * 0.5 + 0.4)) / 1.2)) : 0;
        band[j * n + i] = (Math.max(d[k4], d[k4 + 1]) > 0.22 || geo > 0.35) ? 1 : 0;
      }
    }
    const tmp = new Float32Array(n * n);
    for (let it = 0; it < iterations; it++) {
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const k = j * n + i;
          if (!band[k] || !band[k - 1] || !band[k + 1] || !band[k - n] || !band[k + n]) { tmp[k] = field.h[k]; continue; }
          const avg = (field.h[k - 1] + field.h[k + 1] + field.h[k - n] + field.h[k + n]) / 4;
          tmp[k] = field.h[k] * 0.68 + avg * 0.32;
        }
      }
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const k = j * n + i;
          if (band[k]) field.h[k] = tmp[k];
        }
      }
    }
  }

  // what the map draws, in one place so the map and the world cannot disagree
  mapLines() {
    return this.paths.map((p) => ({
      id: p.id, kind: p.kind, width: p.width, paved: p.paved,
      pts: p.pts.filter((_, i) => i % 2 === 0).map((q) => [q.x, q.z]),
    }));
  }

  snapshot() {
    return {
      paths: this.paths.map((p) => ({
        id: p.id, kind: p.kind, len: Math.round(p.len), width: p.width,
        paved: p.paved, grade: +p.grade.toFixed(3), gradeProfile: +p.gradeProfile.toFixed(3),
        deviation: +p.deviation.toFixed(2), samples: p.pts.length,
      })),
      forks: this.forks.map((f) => ({
        id: f.id, x: +f.x.toFixed(1), z: +f.z.toFixed(1),
        boards: f.boards.map((b) => ({ to: b.to, dist: b.dist })),
      })),
    };
  }
}
