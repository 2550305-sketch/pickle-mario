// The quest book: the first two chapters of the main line and thirteen side
// missions spread over the whole continent. Everything here is data — the
// engine (quests.js) runs the states, questprops.js puts the givers, the picked
// things and the ritual places into the world — and every word is a dictionary
// key, so the journal reads the same in Korean, English and Chinese.
//
//   giver   who hands the mission over: a townsperson ('town'), one of the new
//           wanderers standing at a landmark ('npc'), or a board left by
//           someone who could not wait ('board')
//   objectives  gather (a spot to pick), act (a place to do something), reach
//           (walk to a place), kill (road bandits), mat (materials carried)
//   grant   what is handed over when the giver is told the mission is done
import { townPoint } from './towns-data.js';

// places the props stand around, read from the same numbers the world uses
export const ANCHORS = {
  willow: { x: -58, z: 200 },
  charcoal: { x: -290, z: -160 },
  sotdae: { x: -132, z: 252 },
  pavilion: { x: -215, z: 185 },
  mill: { x: -160, z: 210 },
  sansindang: { x: 112, z: -664 },
  glowgrove: { x: -522, z: -520 },
  worldtree: { x: -630, z: -600 },
  oasis: { x: 690, z: 150 },
  frostcave: { x: -318, z: -296 },
  tower: { x: -235, z: -150 },
  altar: { x: 120, z: -8 },
  camp: { x: 26, z: 66 },
};

const w = (dx, dz) => townPoint('willow', dx, dz);
const c = (dx, dz) => townPoint('charcoal', dx, dz);
const at = (place, dx = 0, dz = 0) => ({ x: ANCHORS[place].x + dx, z: ANCHORS[place].z + dz });

// ------------------------------------------------------------------ givers
// the four villagers who hand work over at their own counter or hearth
export const TOWN_GIVERS = {
  'willow-grandma': { quest: 'secretRecipe', face: 'willowGrandma' },
  'willow-smith': { quest: 'forgeEmber', face: 'willowSmith' },
  'willow-child': { quest: 'sotdaeWish', face: 'willowChild' },
  'charcoal-burner': { quest: 'charcoalKiln', face: 'charcoalBurner' },
};

// the wanderers who stand where the work is, and the boards left by those who
// could not wait for the keeper to walk past
export const PROP_GIVERS = [
  {
    id: 'bawoo', quest: 'stoneWallAsh', kind: 'npc',
    nameKey: 'npc.smith.name', titleKey: 'npc.smith.title', face: 'bawoo',
    x: at('pavilion', 11.5, 4.5).x, z: at('pavilion', 11.5, 4.5).z,
    look: { cloth: 0x3a3b36, clothDark: 0x232322, leather: 0x4a3626, skin: 0xb0825f, hair: 0x241b16, height: 1.74, hood: false, robe: false, cloak: false, apron: true },
  },
  {
    id: 'yeoul', quest: 'pavilionBell', kind: 'npc',
    nameKey: 'npc.bard.name', titleKey: 'npc.bard.title', face: 'yeoul',
    x: at('pavilion', -8.5, -5.5).x, z: at('pavilion', -8.5, -5.5).z,
    look: { cloth: 0x5b4a63, clothDark: 0x372b3d, leather: 0x3f3226, skin: 0xc39c7d, hair: 0xcfc6b4, height: 1.71, hood: false, robe: true, cloak: false },
  },
  {
    id: 'dolsoe', quest: 'mountainOffering', kind: 'npc',
    nameKey: 'npc.warden.name', titleKey: 'npc.warden.title', face: 'dolsoe',
    x: at('sansindang', 3.5, 8.5).x, z: at('sansindang', 3.5, 8.5).z,
    look: { cloth: 0x4b5240, clothDark: 0x2c3126, leather: 0x4a3a2a, skin: 0xb98a63, hair: 0x2a211a, height: 1.79, hood: false, robe: false, cloak: true, cloakColor: 0x3d4436 },
  },
  {
    id: 'beodeul', quest: 'sporeLantern', kind: 'npc',
    nameKey: 'npc.mushroomKeeper.name', titleKey: 'npc.mushroomKeeper.title', face: 'beodeul',
    x: at('glowgrove', 16, 20).x, z: at('glowgrove', 16, 20).z,
    look: { cloth: 0x3e5a52, clothDark: 0x25352f, leather: 0x3a3128, skin: 0xd0a988, hair: 0x241c18, height: 1.55, hood: false, robe: true, cloak: false },
  },
  {
    id: 'iseul', quest: 'worldTreeRoots', kind: 'npc',
    nameKey: 'npc.treeWarden.name', titleKey: 'npc.treeWarden.title', face: 'iseul',
    x: at('worldtree', -18, 16).x, z: at('worldtree', -18, 16).z,
    look: { cloth: 0x4a5b3e, clothDark: 0x2b3624, leather: 0x3f3427, skin: 0xc8a07c, hair: 0x5a5044, height: 1.68, hood: false, robe: true, cloak: true, cloakColor: 0x39442c },
  },
  {
    id: 'boardMill', quest: 'millWater', kind: 'board',
    nameKey: 'sub.millWater.giverKey', titleKey: 'sub.millWater.giverTitle',
    x: at('mill', -7.5, -3.5).x, z: at('mill', -7.5, -3.5).z,
  },
  {
    id: 'boardRoad', quest: 'lostCaravan', kind: 'board',
    nameKey: 'sub.lostCaravan.giverKey', titleKey: 'sub.lostCaravan.giverTitle',
    x: -96, z: 176,
  },
  {
    id: 'boardOasis', quest: 'oasisLamp', kind: 'board',
    nameKey: 'sub.oasisLamp.giverKey', titleKey: 'sub.oasisLamp.giverTitle',
    x: at('oasis', -14, 6).x, z: at('oasis', -14, 6).z,
  },
  {
    id: 'boardWillow', quest: 'banditAsh', kind: 'board',
    nameKey: 'sub.banditAsh.giverKey', titleKey: 'sub.banditAsh.giverTitle',
    x: w(-8.4, -12.4).x, z: w(-8.4, -12.4).z,
  },
];

// ------------------------------------------------------------------ chapters
// chapter one keeps its own four steps (they are wired to the keeper, the lake
// and the three wind runes); chapter two opens the north-west and hands the
// side missions over to the villages
export const CHAPTER2 = {
  id: 'chapter2', chapter: 2,
  titleKey: 'chapter.2.title', summaryKey: 'chapter.2.summary', unlockKey: 'chapter.2.unlock',
  objectives: [
    { id: 'seals', key: 'chapter.2.objective1', kind: 'act', total: 3, spots: [at('tower', 4.5, 2.0), at('tower', -3.5, 3.8), at('tower', 1.0, -4.6)] },
    { id: 'grove', key: 'chapter.2.objective2', kind: 'reach', total: 1, at: { ...at('glowgrove'), r: 58 } },
    { id: 'village', key: 'chapter.2.objective3', kind: 'reach', total: 1, at: { ...at('pavilion'), r: 24 } },
    // M6: the apostle who sacks the forest road (a story warden — see bosses.js)
    { id: 'warlord', key: 'chapter.2.objective4', kind: 'boss', total: 1, at: { x: -200, z: -102, r: 24 } },
  ],
  target: at('tower'),
};

// M6 · chapter three (잿빛 고원) and chapter four (재의 왕관): opened by the
// two story wardens and closed by the source of the evil magic.
export const CHAPTER3 = {
  id: 'chapter3', chapter: 3,
  titleKey: 'chapter.3.title', summaryKey: 'chapter.3.summary', unlockKey: 'chapter.3.unlock',
  objectives: [
    { id: 'highland', key: 'chapter.3.objective1', kind: 'reach', total: 1, at: { x: -760, z: -300, r: 150 } },
    { id: 'warlord', key: 'chapter.3.objective2', kind: 'boss', total: 1, at: { x: -806, z: -142, r: 22 } },
  ],
  target: { x: -806, z: -142 },
};

export const CHAPTER4 = {
  id: 'chapter4', chapter: 4,
  titleKey: 'chapter.4.title', summaryKey: 'chapter.4.summary', unlockKey: 'chapter.4.unlock',
  objectives: [
    { id: 'abyss', key: 'chapter.4.objective1', kind: 'reach', total: 1, at: { x: 990, z: -165, r: 26 } },
    { id: 'final', key: 'chapter.4.objective2', kind: 'boss', total: 1, at: { x: 990, z: -165, r: 22 } },
  ],
  target: { x: 926, z: -110 },
};

// ------------------------------------------------------------------ the subs
// Thirteen side missions, from the jar terrace of 버들개 to the dunes of the
// ash waste. Each one is played with the world's own verbs: pick it up, stand
// there, light it, carry it, put the road gangs down.
export const SUB_QUESTS = [
  {
    id: 'secretRecipe', chapter: 2,
    titleKey: 'sub.secretRecipe.title', giverKey: 'sub.secretRecipe.giver',
    placeKey: 'landmark.willow.name', regionKey: 'region.willow.name',
    summaryKey: 'sub.secretRecipe.summary', storyKey: 'sub.secretRecipe.story',
    giver: { kind: 'town', id: 'willow-grandma', nameKey: 'npc.folk.willowGrandma.name', titleKey: 'npc.folk.willowGrandma.title', face: 'willowGrandma' },
    target: w(-19, 1),
    objectives: [
      { id: 'cabbage', key: 'sub.secretRecipe.objective1', kind: 'gather', icon: 'cabbage', spots: [w(-14.2, 21.4), w(-11.0, 24.6), w(-9.4, 21.8)] },
      { id: 'pepper', key: 'sub.secretRecipe.objective2', kind: 'gather', icon: 'chili', spots: [w(14.0, 12.6), w(16.6, 14.4)] },
      { id: 'shrimp', key: 'sub.secretRecipe.objective3', kind: 'gather', icon: 'jar', spots: [w(10.9, -2.6)] },
      { id: 'mix', key: 'sub.secretRecipe.objective4', kind: 'act', icon: 'pot', spots: [w(-18.4, 0.2)] },
    ],
    rewards: [
      { key: 'sub.secretRecipe.reward1', item: 'kimchi', n: 3 },
      { key: 'sub.secretRecipe.reward2', coins: 60 },
    ],
    grant: { coins: 60, items: { kimchi: 3 } },
  },
  {
    id: 'forgeEmber', chapter: 2,
    titleKey: 'sub.forgeEmber.title', giverKey: 'sub.forgeEmber.giver',
    placeKey: 'landmark.willow.name', regionKey: 'region.willow.name',
    summaryKey: 'sub.forgeEmber.summary', storyKey: 'sub.forgeEmber.story',
    giver: { kind: 'town', id: 'willow-smith', nameKey: 'npc.folk.willowSmith.name', titleKey: 'npc.folk.willowSmith.title', face: 'willowSmith' },
    target: w(20.5, 7),
    objectives: [
      { id: 'coal', key: 'sub.forgeEmber.objective1', kind: 'gather', icon: 'coal', spots: [c(-2.5, -1.5), c(1.5, 2.5), c(-5.5, 3.5)] },
      { id: 'light', key: 'sub.forgeEmber.objective2', kind: 'act', icon: 'anvil', spots: [w(18.6, 6.2)] },
    ],
    rewards: [
      { key: 'sub.forgeEmber.reward1', mats: true },
      { key: 'sub.forgeEmber.reward2', coins: 45 },
    ],
    grant: { coins: 45, mats: { iron: 3 } },
  },
  {
    id: 'sotdaeWish', chapter: 2,
    titleKey: 'sub.sotdaeWish.title', giverKey: 'sub.sotdaeWish.giver',
    placeKey: 'landmark.sotdae.name', regionKey: 'region.sotdae.name',
    summaryKey: 'sub.sotdaeWish.summary', storyKey: 'sub.sotdaeWish.story',
    giver: { kind: 'town', id: 'willow-child', nameKey: 'npc.folk.willowChild.name', titleKey: 'npc.folk.willowChild.title', face: 'willowChild' },
    target: at('sotdae'),
    objectives: [
      { id: 'climb', key: 'sub.sotdaeWish.objective1', kind: 'reach', total: 1, at: { ...at('sotdae'), r: 22 } },
      { id: 'wish', key: 'sub.sotdaeWish.objective2', kind: 'act', icon: 'cloth', spots: [at('sotdae', 4.2, 1.8)] },
    ],
    rewards: [
      { key: 'sub.sotdaeWish.reward1' },
      { key: 'sub.sotdaeWish.reward2', coins: 35 },
    ],
    grant: { coins: 35, perk: { speed: 1.02 } },
  },
  {
    id: 'charcoalKiln', chapter: 2,
    titleKey: 'sub.charcoalKiln.title', giverKey: 'sub.charcoalKiln.giver',
    placeKey: 'landmark.charcoal.name', regionKey: 'region.charcoal.name',
    summaryKey: 'sub.charcoalKiln.summary', storyKey: 'sub.charcoalKiln.story',
    giver: { kind: 'town', id: 'charcoal-burner', nameKey: 'npc.folk.charcoalBurner.name', titleKey: 'npc.folk.charcoalBurner.title', face: 'charcoalBurner' },
    target: c(-11, -10),
    objectives: [
      { id: 'wood', key: 'sub.charcoalKiln.objective1', kind: 'mat', mat: 'wood', total: 6, take: true },
      { id: 'kiln', key: 'sub.charcoalKiln.objective2', kind: 'act', icon: 'kiln', spots: [c(-14.5, -13.5)] },
    ],
    rewards: [
      { key: 'sub.charcoalKiln.reward1', mats: true },
      { key: 'sub.charcoalKiln.reward2', coins: 40 },
    ],
    grant: { coins: 40, mats: { stone: 4 }, perk: { fireCd: 0.96 } },
  },
  {
    id: 'stoneWallAsh', chapter: 2,
    titleKey: 'sub.stoneWallAsh.title', giverKey: 'sub.stoneWallAsh.giver',
    placeKey: 'sub.stoneWallAsh.place', regionKey: 'region.village.name',
    summaryKey: 'sub.stoneWallAsh.summary', storyKey: 'sub.stoneWallAsh.story',
    giver: { kind: 'npc', id: 'bawoo', nameKey: 'npc.smith.name', titleKey: 'npc.smith.title', face: 'bawoo' },
    target: at('pavilion', 11.5, 4.5),
    objectives: [
      { id: 'shard', key: 'sub.stoneWallAsh.objective1', kind: 'gather', icon: 'crystal', spots: [at('frostcave', 9.5, 6.5), at('frostcave', -8.5, 9.0), at('frostcave', 4.0, -9.5), at('frostcave', -10.0, -5.0)] },
      { id: 'wall', key: 'sub.stoneWallAsh.objective2', kind: 'act', icon: 'wall', spots: [at('pavilion', 16.0, -9.0), at('pavilion', 2.0, -13.5), at('pavilion', -13.0, -11.0)] },
      { id: 'fire', key: 'sub.stoneWallAsh.objective3', kind: 'act', icon: 'fire', spots: [at('pavilion', 5.5, 6.0)] },
    ],
    rewards: [
      { key: 'sub.stoneWallAsh.reward1', mats: true },
      { key: 'sub.stoneWallAsh.reward2', coins: 80 },
    ],
    grant: { coins: 80, mats: { wood: 8, stone: 8 } },
  },
  {
    id: 'pavilionBell', chapter: 2,
    titleKey: 'sub.pavilionBell.title', giverKey: 'sub.pavilionBell.giver',
    placeKey: 'landmark.pavilion.name', regionKey: 'region.village.name',
    summaryKey: 'sub.pavilionBell.summary', storyKey: 'sub.pavilionBell.story',
    giver: { kind: 'npc', id: 'yeoul', nameKey: 'npc.bard.name', titleKey: 'npc.bard.title', face: 'yeoul' },
    target: at('pavilion', -8.5, -5.5),
    objectives: [
      { id: 'shard', key: 'sub.pavilionBell.objective1', kind: 'gather', icon: 'bronze', spots: [at('pavilion', 6.5, 10.5), at('pavilion', -11.0, 7.5), at('pavilion', 13.0, -2.5)] },
      { id: 'hang', key: 'sub.pavilionBell.objective2', kind: 'act', icon: 'bell', spots: [at('pavilion', 0.5, 0.5)] },
    ],
    rewards: [
      { key: 'sub.pavilionBell.reward1' },
      { key: 'sub.pavilionBell.reward2', coins: 50 },
    ],
    grant: { coins: 50, perk: { speed: 1.03 } },
  },
  {
    id: 'millWater', chapter: 2,
    titleKey: 'sub.millWater.title', giverKey: 'sub.millWater.giver',
    placeKey: 'landmark.mill.name', regionKey: 'region.meadow.name',
    summaryKey: 'sub.millWater.summary', storyKey: 'sub.millWater.story',
    giver: { kind: 'board', id: 'boardMill', nameKey: 'sub.millWater.giverKey', titleKey: 'sub.millWater.giverTitle' },
    target: at('mill', -7.5, -3.5),
    objectives: [
      { id: 'wheel', key: 'sub.millWater.objective1', kind: 'act', icon: 'wheel', spots: [at('mill', -4.5, -2.0)] },
      { id: 'stones', key: 'sub.millWater.objective2', kind: 'act', icon: 'stones', spots: [at('mill', 2.5, -6.0), at('mill', 8.0, -9.5), at('mill', -9.0, -8.5)] },
    ],
    rewards: [
      { key: 'sub.millWater.reward1', mats: true },
      { key: 'sub.millWater.reward2', coins: 40 },
    ],
    grant: { coins: 40, mats: { wood: 6 } },
  },
  {
    id: 'mountainOffering', chapter: 2,
    titleKey: 'sub.mountainOffering.title', giverKey: 'sub.mountainOffering.giver',
    placeKey: 'landmark.sansindang.name', regionKey: 'region.mountain.name',
    summaryKey: 'sub.mountainOffering.summary', storyKey: 'sub.mountainOffering.story',
    giver: { kind: 'npc', id: 'dolsoe', nameKey: 'npc.warden.name', titleKey: 'npc.warden.title', face: 'dolsoe' },
    target: at('sansindang', 3.5, 8.5),
    objectives: [
      { id: 'ginseng', key: 'sub.mountainOffering.objective1', kind: 'gather', icon: 'ginseng', spots: [at('sansindang', -9.0, 13.0)] },
      { id: 'pine', key: 'sub.mountainOffering.objective2', kind: 'gather', icon: 'pine', spots: [at('sansindang', 11.0, 12.0), at('sansindang', 14.5, -6.0), at('sansindang', -12.0, -9.0)] },
      { id: 'offer', key: 'sub.mountainOffering.objective3', kind: 'act', icon: 'candle', spots: [at('sansindang', -1.5, -3.0)] },
    ],
    rewards: [
      { key: 'sub.mountainOffering.reward1' },
      { key: 'sub.mountainOffering.reward2', coins: 55 },
    ],
    grant: { coins: 55, perk: { guard: 0.96 } },
  },
  {
    id: 'sporeLantern', chapter: 2,
    titleKey: 'sub.sporeLantern.title', giverKey: 'sub.sporeLantern.giver',
    placeKey: 'landmark.glowgrove.name', regionKey: 'region.mushroom.name',
    summaryKey: 'sub.sporeLantern.summary', storyKey: 'sub.sporeLantern.story',
    giver: { kind: 'npc', id: 'beodeul', nameKey: 'npc.mushroomKeeper.name', titleKey: 'npc.mushroomKeeper.title', face: 'beodeul' },
    target: at('glowgrove', 16, 20),
    objectives: [
      { id: 'cap', key: 'sub.sporeLantern.objective1', kind: 'gather', icon: 'glowcap', spots: [at('glowgrove', -22, 10), at('glowgrove', -8, 30), at('glowgrove', 26, -6), at('glowgrove', 34, 14), at('glowgrove', 4, -28)] },
      { id: 'purify', key: 'sub.sporeLantern.objective2', kind: 'act', icon: 'ember', spots: [at('glowgrove', 22, 26), at('glowgrove', -26, -18), at('glowgrove', 30, -22)] },
    ],
    rewards: [
      { key: 'sub.sporeLantern.reward1' },
      { key: 'sub.sporeLantern.reward2', coins: 45 },
    ],
    grant: { coins: 45, perk: { night: true } },
  },
  {
    id: 'worldTreeRoots', chapter: 2,
    titleKey: 'sub.worldTreeRoots.title', giverKey: 'sub.worldTreeRoots.giver',
    placeKey: 'landmark.worldtree.name', regionKey: 'region.greattree.name',
    summaryKey: 'sub.worldTreeRoots.summary', storyKey: 'sub.worldTreeRoots.story',
    giver: { kind: 'npc', id: 'iseul', nameKey: 'npc.treeWarden.name', titleKey: 'npc.treeWarden.title', face: 'iseul' },
    target: at('worldtree', -18, 16),
    objectives: [
      { id: 'seal', key: 'sub.worldTreeRoots.objective1', kind: 'act', icon: 'seal', spots: [at('worldtree', 16, -20), at('worldtree', -22, -14), at('worldtree', 4, 26)] },
      { id: 'seed', key: 'sub.worldTreeRoots.objective2', kind: 'act', icon: 'seed', spots: [at('worldtree', -6, 8)] },
    ],
    rewards: [
      { key: 'sub.worldTreeRoots.reward1', mats: true },
      { key: 'sub.worldTreeRoots.reward2', coins: 70 },
    ],
    grant: { coins: 70, mats: { mana: 4, crystal: 2 }, perk: { speed: 1.02 } },
  },
  {
    id: 'lostCaravan', chapter: 2,
    titleKey: 'sub.lostCaravan.title', giverKey: 'sub.lostCaravan.giver',
    placeKey: 'sub.lostCaravan.place', regionKey: 'region.forest.name',
    summaryKey: 'sub.lostCaravan.summary', storyKey: 'sub.lostCaravan.story',
    giver: { kind: 'board', id: 'boardRoad', nameKey: 'sub.lostCaravan.giverKey', titleKey: 'sub.lostCaravan.giverTitle' },
    target: { x: -96, z: 176 },
    objectives: [
      { id: 'bundle', key: 'sub.lostCaravan.objective1', kind: 'gather', icon: 'bundle', spots: [{ x: -186, z: -34 }, { x: -198, z: -52 }] },
      { id: 'deliver', key: 'sub.lostCaravan.objective2', kind: 'act', icon: 'inn', spots: [c(12.5, -9.5)] },
    ],
    rewards: [
      { key: 'sub.lostCaravan.reward1', mats: true },
      { key: 'sub.lostCaravan.reward2', coins: 45 },
    ],
    grant: { coins: 45, mats: { iron: 2 } },
  },
  {
    id: 'oasisLamp', chapter: 2,
    titleKey: 'sub.oasisLamp.title', giverKey: 'sub.oasisLamp.giver',
    placeKey: 'landmark.oasis.name', regionKey: 'region.desert.name',
    summaryKey: 'sub.oasisLamp.summary', storyKey: 'sub.oasisLamp.story',
    giver: { kind: 'board', id: 'boardOasis', nameKey: 'sub.oasisLamp.giverKey', titleKey: 'sub.oasisLamp.giverTitle' },
    target: at('oasis', -14, 6),
    objectives: [
      { id: 'lamp', key: 'sub.oasisLamp.objective1', kind: 'gather', icon: 'lamp', spots: [at('oasis', 26, 18), at('oasis', -24, -20), at('oasis', 8, -30)] },
      { id: 'hang', key: 'sub.oasisLamp.objective2', kind: 'act', icon: 'hanglamp', spots: [at('oasis', 2.0, 1.5)] },
    ],
    rewards: [
      { key: 'sub.oasisLamp.reward1', mats: true },
      { key: 'sub.oasisLamp.reward2', coins: 50 },
    ],
    grant: { coins: 50, mats: { sun: 3 } },
  },
  {
    id: 'banditAsh', chapter: 2,
    titleKey: 'sub.banditAsh.title', giverKey: 'sub.banditAsh.giver',
    placeKey: 'landmark.willow.name', regionKey: 'region.meadow.name',
    summaryKey: 'sub.banditAsh.summary', storyKey: 'sub.banditAsh.story',
    giver: { kind: 'board', id: 'boardWillow', nameKey: 'sub.banditAsh.giverKey', titleKey: 'sub.banditAsh.giverTitle' },
    target: w(-8.4, -12.4),
    objectives: [
      { id: 'kill', key: 'sub.banditAsh.objective1', kind: 'kill', total: 6 },
      { id: 'camp', key: 'sub.banditAsh.objective2', kind: 'camp', total: 1 },
    ],
    rewards: [
      { key: 'sub.banditAsh.reward1', mats: true },
      { key: 'sub.banditAsh.reward2', coins: 90 },
    ],
    grant: { coins: 90, mats: { iron: 3 } },
  },
];

export const SUB_BY_ID = Object.fromEntries(SUB_QUESTS.map((q) => [q.id, q]));

// every step counts the places it asks for, so the engine and the journal read
// one number (a step with three spots needs three of them)
for (const q of SUB_QUESTS) {
  for (const o of q.objectives) {
    if (o.spots) o.total = o.spots.length;
    if (!o.total) o.total = 1;
  }
}
for (const o of CHAPTER2.objectives) {
  if (o.spots) o.total = o.spots.length;
  if (!o.total) o.total = 1;
}

// the journal's little book of what a mission gives, read by the reward row
export function rewardRows(q) {
  return (q.rewards || []).map((r) => ({ key: r.key, item: r.item || null, n: r.n || 0, coins: r.coins || 0, mats: !!r.mats }));
}
