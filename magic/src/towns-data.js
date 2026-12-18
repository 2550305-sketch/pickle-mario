// The towns of the continent and the shrine ridge between them: where they
// stand, how much ground they claim, where each shop, workshop, church, inn and
// keeper stands inside them, and what each of them sells, makes and blesses.
// Only numbers and dictionary keys live here, so the heightfield pads, the road
// plan, the map markers, the trees, the score, the props and the three counters
// can all agree without any of them having to import the others' geometry.
//
//   버들개 (Willow Ford)   — a lakeside market village on the lake road, west
//   숯골 (Charcoal Hollow) — a charcoal burners' hamlet inside the blackmoss wood
//   솟대 고개 (Sotdae Ridge) — the wind-bitten hill of tall bird poles
//
// A town is more than one levelled yard now: the square keeps its small pad and
// each outer quarter (the workshop row east, the chapel quarter west, the south
// houses) has a shelf of its own, so a wide town can grow around the lake bank
// without flattening it.

export const TOWNS = [
  {
    id: 'willow',
    key: 'willow',
    x: -58, z: 200,
    r: 64,           // discovery radius / how far the town reads as a town
    pad: 29,         // radius the ground is levelled over (kept off the lake bank)
    blend: 1.8,
    yaw: 0.10,
    ground: 'meadow',
    // outer quarters, in the town's own frame: +x east, +z south
    districts: [
      { id: 'willow-east', dx: 31, dz: 1, r: 13, blend: 1.9, k: 0.93 },
      { id: 'willow-south', dx: 1, dz: 31, r: 15, blend: 1.9, k: 0.93 },
      { id: 'willow-west', dx: -27, dz: 13, r: 12, blend: 2.0, k: 0.92 },
      { id: 'willow-north', dx: -6, dz: -25, r: 11, blend: 2.0, k: 0.92 },
    ],
  },
  {
    id: 'charcoal',
    key: 'charcoal',
    x: -290, z: -160,
    r: 50,
    pad: 22,
    blend: 2.2,
    yaw: -0.42,
    ground: 'forest',
    districts: [
      { id: 'charcoal-east', dx: 25, dz: -3, r: 12, blend: 2.0, k: 0.93 },
      { id: 'charcoal-north', dx: -7, dz: -24, r: 11, blend: 2.0, k: 0.92 },
      { id: 'charcoal-west', dx: -22, dz: 9, r: 11, blend: 2.0, k: 0.93 },
      { id: 'charcoal-south', dx: 3, dz: 24, r: 11, blend: 2.0, k: 0.93 },
    ],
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

function place(t, dx, dz) {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  return { x: t.x + dx * c + dz * s, z: t.z - dx * s + dz * c };
}

// a point in a town's own frame, in world coordinates (quest props stand by it)
export function townPoint(townId, dx, dz) {
  const t = TOWN_BY_ID[townId];
  if (!t) return { x: dx, z: dz };
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
  return { x: t.x + dx * c + dz * s, z: t.z - dx * s + dz * c };
}

// every shelf the ground is levelled over: the square and its outer quarters
export const TOWN_PADS = TOWNS.flatMap((t) => {
  const list = [{ id: `town-${t.id}`, x: t.x, z: t.z, r: t.pad, blend: t.blend, k: 0.95 }];
  for (const d of t.districts || []) {
    const p = place(t, d.dx, d.dz);
    list.push({ id: `town-${d.id}`, x: p.x, z: p.z, r: d.r, blend: d.blend || 1.9, k: d.k || 0.93 });
  }
  return list;
});

// offsets are in the town's own frame: +x east, +z south, before the town yaw
// role: shop · inn · craft (the workshop counter) · bless (the church) · talk
const SERVICE_PLAN = [
  // ---- 버들개: the square, the market row, the workshop row and the chapel
  { id: 'willow-shop', town: 'willow', role: 'shop', key: 'willowShop', dx: -4.0, dz: -18.0, yaw: 0.06, npc: [0.7, 2.1] },
  { id: 'willow-inn', town: 'willow', role: 'inn', key: 'willowInn', dx: 13.0, dz: -10.5, yaw: -0.72, npc: [-1.7, 2.7] },
  { id: 'willow-smith', town: 'willow', role: 'talk', key: 'willowSmith', dx: 20.5, dz: 7.0, yaw: 1.55, npc: [-1.5, 0.4] },
  { id: 'willow-grandma', town: 'willow', role: 'talk', key: 'willowGrandma', dx: -15.0, dz: -3.0, yaw: 1.2, npc: [0.9, 1.6] },
  { id: 'willow-child', town: 'willow', role: 'talk', key: 'willowChild', dx: 4.0, dz: 5.0, yaw: -2.1, npc: [0, 0] },
  { id: 'willow-craft', town: 'willow', role: 'craft', key: 'willowCraft', dx: 31.0, dz: 1.0, yaw: -1.60, npc: [-1.7, 0.05] },
  { id: 'willow-church', town: 'willow', role: 'bless', key: 'willowPriest', dx: -25.0, dz: 19.0, yaw: 2.22, npc: [5.0, -3.8] },
  // ---- 숯골: the clearing, the burners' row and the chapel under the trees
  { id: 'charcoal-shop', town: 'charcoal', role: 'shop', key: 'charcoalShop', dx: -4.0, dz: 5.2, yaw: 3.05, npc: [0.4, 1.7] },
  { id: 'charcoal-inn', town: 'charcoal', role: 'inn', key: 'charcoalInn', dx: 10.0, dz: -8.0, yaw: -1.15, npc: [-1.5, 1.6] },
  { id: 'charcoal-burner', town: 'charcoal', role: 'talk', key: 'charcoalBurner', dx: -11.0, dz: -10.0, yaw: 2.4, npc: [1.4, 1.4] },
  { id: 'charcoal-craft', town: 'charcoal', role: 'craft', key: 'charcoalCraft', dx: 22.0, dz: -4.0, yaw: -1.39, npc: [-1.8, 0.3] },
  { id: 'charcoal-church', town: 'charcoal', role: 'bless', key: 'charcoalPriest', dx: -19.0, dz: 12.5, yaw: 2.15, npc: [5.0, -3.3] },
];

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

// ------------------------------------------------------------------ wares
// What each market sells over its counter and what ore it will take off the
// mage's hands. The price of a material is the land speaking: a lakeside market
// pays well for the iron and the sun crystal it has to cart in, the burners deep
// in the wood pay well for the crystal and the ether they live beside.
//   kind: heal · healFull · maxhp · buff (a timed draught) · item (a lasting
//         charm) · heatDown · stamina
export const WARES = {
  willow: {
    buy: [
      { id: 'potion', nameKey: 'item.potion.name', descKey: 'item.potion.desc', price: 8, kind: 'heal', amount: 35 },
      { id: 'lakeElixir', nameKey: 'item.lakeElixir.name', descKey: 'item.lakeElixir.desc', price: 22, kind: 'buff', buff: 'lakeElixir' },
      { id: 'willowHerb', nameKey: 'item.willowHerb.name', descKey: 'item.willowHerb.desc', price: 12, kind: 'heatDown', amount: 22, cool: 0.35 },
      { id: 'ration', nameKey: 'item.ration.name', descKey: 'item.ration.desc', price: 10, kind: 'stamina', amount: 16 },
      { id: 'ward', nameKey: 'item.ward.name', descKey: 'item.ward.desc', price: 30, kind: 'maxhp', amount: 20, max: 5 },
      { id: 'dragonScale', nameKey: 'item.dragonScale.name', descKey: 'item.dragonScale.desc', price: 120, kind: 'item', item: 'dragonScale' },
    ],
    sell: [
      { mat: 'iron', nameKey: 'trade.mat.iron', price: 6 },
      { mat: 'sun', nameKey: 'trade.mat.sun', price: 7 },
      { mat: 'mana', nameKey: 'trade.mat.mana', price: 5 },
      { mat: 'crystal', nameKey: 'trade.mat.crystal', price: 5 },
      { mat: 'frost', nameKey: 'trade.mat.frost', price: 4 },
      { mat: 'wood', nameKey: 'trade.mat.wood', price: 4 },
      { mat: 'stone', nameKey: 'trade.mat.stone', price: 3 },
    ],
  },
  charcoal: {
    buy: [
      { id: 'potion', nameKey: 'item.potion.name', descKey: 'item.potion.desc', price: 7, kind: 'heal', amount: 35 },
      { id: 'mossSalve', nameKey: 'item.mossSalve.name', descKey: 'item.mossSalve.desc', price: 16, kind: 'heatDown', amount: 45, cool: 0.5 },
      { id: 'ashTonic', nameKey: 'item.ashTonic.name', descKey: 'item.ashTonic.desc', price: 20, kind: 'buff', buff: 'ashTonic' },
      { id: 'tonic', nameKey: 'item.tonic.name', descKey: 'item.tonic.desc', price: 14, kind: 'heal', amount: 60 },
      { id: 'ward', nameKey: 'item.ward.name', descKey: 'item.ward.desc', price: 34, kind: 'maxhp', amount: 20, max: 5 },
      { id: 'forestBrew', nameKey: 'item.forestBrew.name', descKey: 'item.forestBrew.desc', price: 40, kind: 'healFull' },
    ],
    sell: [
      { mat: 'crystal', nameKey: 'trade.mat.crystal', price: 9 },
      { mat: 'mana', nameKey: 'trade.mat.mana', price: 7 },
      { mat: 'frost', nameKey: 'trade.mat.frost', price: 6 },
      { mat: 'iron', nameKey: 'trade.mat.iron', price: 4 },
      { mat: 'sun', nameKey: 'trade.mat.sun', price: 4 },
      { mat: 'wood', nameKey: 'trade.mat.wood', price: 2 },
      { mat: 'stone', nameKey: 'trade.mat.stone', price: 4 },
    ],
  },
};

// ------------------------------------------------------------------ draughts
// Timed draughts: the shop and the workshop both pour them. `until` is stamped
// in the town save, so a draught keeps running across a reload.
export const BUFFS = {
  lakeElixir: { dur: 120, nameKey: 'item.lakeElixir.name', mods: { speed: 1.18 } },
  ashTonic: { dur: 90, nameKey: 'item.ashTonic.name', mods: { fireCd: 0.70 } },
  emberDraught: { dur: 100, nameKey: 'craft.emberDraught.name', mods: { fireCd: 0.62 } },
};

// ------------------------------------------------------------------ recipes
// The workshop counter. `mats` are the gathering store (wood · stone · mana ·
// iron · frost · sun · crystal), `shards` are the ash shards, `cost` is silver.
// `once: true` is a single piece; the rest can be made again and again.
// mods add up on top of the counter's own wares:
//   maxhp (flat life) · speed · fireCd · arrow · guard (damage taken) ·
//   fire (spell damage) · heat (heat gain) · regen (life a second)
export const CRAFT = {
  willow: [
    {
      id: 'ringTide', town: 'willow', legend: false, once: true,
      nameKey: 'craft.ringTide.name', descKey: 'craft.ringTide.desc',
      cost: 60, mats: { iron: 6, mana: 2 }, mods: { maxhp: 25 },
    },
    {
      id: 'quiverSwift', town: 'willow', legend: false, once: true,
      nameKey: 'craft.quiverSwift.name', descKey: 'craft.quiverSwift.desc',
      cost: 50, mats: { wood: 8, iron: 4 }, mods: { arrow: 1.22 },
    },
    {
      id: 'mistBoots', town: 'willow', legend: false, once: true,
      nameKey: 'craft.mistBoots.name', descKey: 'craft.mistBoots.desc',
      cost: 70, mats: { wood: 2, mana: 4, iron: 3 }, mods: { speed: 1.08 },
    },
    {
      id: 'tideSalve', town: 'willow', legend: false, once: false,
      nameKey: 'craft.tideSalve.name', descKey: 'craft.tideSalve.desc',
      cost: 12, mats: { wood: 1, mana: 1 }, heal: 45, cool: 0.4,
    },
    {
      id: 'heartTide', town: 'willow', legend: true, once: true,
      nameKey: 'craft.heartTide.name', descKey: 'craft.heartTide.desc',
      cost: 200, shards: 25, mats: { crystal: 8, iron: 6 }, mods: { maxhp: 40, fireCd: 0.92 },
    },
  ],
  charcoal: [
    {
      id: 'emberCore', town: 'charcoal', legend: false, once: true,
      nameKey: 'craft.emberCore.name', descKey: 'craft.emberCore.desc',
      cost: 70, mats: { wood: 6, mana: 5, iron: 3 }, mods: { fireCd: 0.88 },
    },
    {
      id: 'nightCharm', town: 'charcoal', legend: false, once: true,
      nameKey: 'craft.nightCharm.name', descKey: 'craft.nightCharm.desc',
      cost: 60, mats: { crystal: 4, mana: 4 }, mods: { night: true, fireCd: 0.94 },
    },
    {
      id: 'ashGuard', town: 'charcoal', legend: false, once: true,
      nameKey: 'craft.ashGuard.name', descKey: 'craft.ashGuard.desc',
      cost: 80, mats: { iron: 5, frost: 3 }, mods: { guard: 0.88 },
    },
    {
      id: 'emberDraught', town: 'charcoal', legend: false, once: false,
      nameKey: 'craft.emberDraught.name', descKey: 'craft.emberDraught.desc',
      cost: 15, mats: { mana: 2 }, buff: 'emberDraught',
    },
    {
      id: 'crownAsh', town: 'charcoal', legend: true, once: true,
      nameKey: 'craft.crownAsh.name', descKey: 'craft.crownAsh.desc',
      cost: 200, shards: 25, mats: { iron: 10, crystal: 4 }, mods: { fire: 1.18, maxhp: 20 },
    },
  ],
};

export const CRAFT_BY_ID = Object.fromEntries(
  [...CRAFT.willow, ...CRAFT.charcoal].map((r) => [r.id, r]),
);

// ------------------------------------------------------------------ blessings
// The church of each land blesses in its own way: the lake's sanctuary washes
// the wound and cools the blood, the hollow's lantern lends the legs and the
// spell their speed and keeps a lamp lit in the dark.
//   cost: silver for the full blessing · free: what the free cleansing gives
export const BLESS = {
  willow: {
    id: 'tide', town: 'willow',
    nameKey: 'bless.tide.name', lineKey: 'bless.tide.line',
    cost: 20, dur: 240, mods: { regen: 5.5, heat: 0.45, guard: 0.94 },
    free: { dur: 90, heal: 0.35 },
  },
  charcoal: {
    id: 'dawn', town: 'charcoal',
    nameKey: 'bless.dawn.name', lineKey: 'bless.dawn.line',
    cost: 20, dur: 240, mods: { speed: 1.12, fireCd: 0.86, night: true },
    free: { dur: 90, heal: 0.35 },
  },
};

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
