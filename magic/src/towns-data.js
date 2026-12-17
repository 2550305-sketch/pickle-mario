// The two towns of the continent and the shrine ridge between them: where they
// stand, how much ground they claim, and where each shop, inn and keeper stands
// inside them. Only numbers live here, so the heightfield pads, the road plan,
// the map markers, the trees, the score and the props can all agree without any
// of them having to import the others' geometry.
//
//   버들개 (Willow Ford)   — a lakeside market village on the lake road, west
//   숯골 (Charcoal Hollow) — a charcoal burners' hamlet inside the blackmoss wood
//   솟대 고개 (Sotdae Ridge) — the wind-bitten hill of tall bird poles

export const TOWNS = [
  {
    id: 'willow',
    key: 'willow',
    x: -58, z: 200,
    r: 46,           // discovery radius / how far the town reads as a town
    pad: 29,         // radius the ground is levelled over (kept off the lake bank)
    blend: 1.8,
    yaw: 0.10,
    ground: 'meadow',
  },
  {
    id: 'charcoal',
    key: 'charcoal',
    x: -290, z: -160,
    r: 34,
    pad: 21,
    blend: 2.2,
    yaw: -0.42,
    ground: 'forest',
  },
];

export const SOTDAE = {
  id: 'sotdae',
  key: 'sotdae',
  x: -132, z: 252,
  r: 22,
  pad: 13,
  blend: 2.4,
  yaw: 0.24,
};

export const TOWN_BY_ID = Object.fromEntries(TOWNS.map((t) => [t.id, t]));

// offsets are in the town's own frame: +x east, +z south, before the town yaw
const SERVICE_PLAN = [
  // ---- 버들개
  { id: 'willow-shop', town: 'willow', role: 'shop', key: 'willowShop', dx: -2.0, dz: -15.5, yaw: 0.06, npc: [0.6, 2.0] },
  { id: 'willow-inn', town: 'willow', role: 'inn', key: 'willowInn', dx: 10.5, dz: -9.5, yaw: -0.62, npc: [-1.6, 2.6] },
  { id: 'willow-smith', town: 'willow', role: 'talk', key: 'willowSmith', dx: 18.0, dz: 6.5, yaw: 1.55, npc: [-1.5, 0.4] },
  { id: 'willow-grandma', town: 'willow', role: 'talk', key: 'willowGrandma', dx: -13.0, dz: -2.0, yaw: 1.2, npc: [0.9, 1.6] },
  { id: 'willow-child', town: 'willow', role: 'talk', key: 'willowChild', dx: 3.2, dz: 3.6, yaw: -2.1, npc: [0, 0] },
  // ---- 숯골
  { id: 'charcoal-shop', town: 'charcoal', role: 'shop', key: 'charcoalShop', dx: -4.0, dz: 4.6, yaw: 3.05, npc: [0.4, 1.7] },
  { id: 'charcoal-inn', town: 'charcoal', role: 'inn', key: 'charcoalInn', dx: 8.2, dz: -6.4, yaw: -1.15, npc: [-1.5, 1.6] },
  { id: 'charcoal-burner', town: 'charcoal', role: 'talk', key: 'charcoalBurner', dx: -9.5, dz: -9.0, yaw: 2.4, npc: [1.4, 1.4] },
];

function place(t, dx, dz) {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  return { x: t.x + dx * c + dz * s, z: t.z - dx * s + dz * c };
}

// the keeper of each service, in world coordinates
export const SERVICES = SERVICE_PLAN.map((s) => {
  const t = TOWN_BY_ID[s.town];
  const at = place(t, s.dx, s.dz);
  const npcAt = place(t, s.dx + s.npc[0], s.dz + s.npc[1]);
  return {
    ...s,
    x: at.x, z: at.z,
    facing: t.yaw + s.yaw,
    npcX: npcAt.x, npcZ: npcAt.z,
  };
});

// how much of a town a point is inside: 1 at the square, 0 past the fields
export function townOpen(x, z) {
  let best = 0;
  for (const t of TOWNS) {
    const d = Math.hypot(x - t.x, z - t.z);
    const v = 1 - Math.min(1, Math.max(0, (d - t.r * 0.62) / (t.r * 0.9)));
    if (v > best) best = v;
  }
  return best;
}

export function townNear(x, z) {
  let found = null, best = Infinity;
  for (const t of TOWNS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r * 1.5 && d < best) { best = d; found = t; }
  }
  return found;
}

export function sotdaeNear(x, z) {
  return Math.hypot(x - SOTDAE.x, z - SOTDAE.z);
}
