// Each region changes how the world plays, not just how it looks.
import { biomeWeights, terrainHeight, canyonDepth, WORLD } from './world.js';
import { groveWeight } from './mushroom.js';
import { greattreeWeight } from './greattree.js';
import { mountainWeight } from './mountain.js';
import { desertWeight } from './desert.js';
import { SOTDAE, townNear } from './towns-data.js';

export const TRAITS = {
  meadow: { key: 'meadow', name: '아르덴 들판', trait: '시야가 트이고 안전하다', speed: 1.0, fire: 0 },
  forest: { key: 'forest', name: '검은이끼 숲', trait: '불이 옮겨붙는다 · 시야가 가린다', speed: 0.9, fire: 1 },
  // the grove: the cap light carries, and the air under the caps lifts the mage
  mushroom: { key: 'mushroom', name: '거대 발광 버섯 숲', trait: '포자가 발광하고 상승 기류가 분다', speed: 0.94, fire: 0.45 },
  // the World Tree: a hush on the summit, rune-light on the roots, wings in the draught
  greattree: { key: 'greattree', name: '거대 고목 지대', trait: '뿌리 사이로만 길이 나고 룬빛이 성역을 지킨다', speed: 0.92, fire: 0.35 },
  desert: { key: 'desert', name: '재의 모래벌', trait: '한낮에는 열이 오르고 모래폭풍이 분다 · 그늘·오아시스에서 식힌다', speed: 0.80, fire: 0.2 },
  // the frost ridge: the climb slows him, his breath burns out on the slope,
  // scree rolls down the cuts and ore glints in the rock
  mountain: { key: 'mountain', name: '서리 능선', trait: '오르막에서 느려지고 숨이 찬다 · 낙석 주의 · 광맥이 박혀 있다', speed: 0.95, fire: 0 },
  highland: { key: 'highland', name: '잿빛 고원', trait: '바람이 세고 발밑이 메말라 있다', speed: 0.94, fire: 0.4 },
  // under the frost cave's throat: the sun is shut out and the staff is the lamp
  cave: { key: 'cave', name: '수정 동굴', trait: '어둠이 시야를 삼키고 메아리가 적을 부른다', speed: 0.94, fire: 0.6 },
  canyon: { key: 'canyon', name: '재의 협곡', trait: '깎아지른 벽이 메아리를 되돌린다', speed: 0.88, fire: 0.2 },
  // the towns: a roof overhead, a fire in the hearth and people who keep them
  willow: { key: 'willow', name: '버들개', trait: '상점과 주막이 있고, 쉬면 온기가 돌아온다', speed: 1.02, fire: 0.8 },
  charcoal: { key: 'charcoal', name: '숯골', trait: '숯가마의 연기와 장작 냄새 · 불을 조심하라', speed: 0.98, fire: 0.9 },
  // the bird poles on the hill: the wind blows through and the wings come easier
  sotdae: { key: 'sotdae', name: '솟대 고개', trait: '바람이 세고, 새가 소원을 들어준다', speed: 1.02, fire: 0.5 },
};

const bw = { meadow: 1, forest: 0, desert: 0 };

export function regionAt(x, z) {
  // the town square and the sotdae hill are their own places, with roofs and
  // hearths over the ground whatever countryside holds them
  const town = townNear(x, z);
  if (town && Math.hypot(x - town.x, z - town.z) < town.r * 0.98) return TRAITS[town.id];
  if (Math.hypot(x - SOTDAE.x, z - SOTDAE.z) < SOTDAE.r * 1.06) return TRAITS.sotdae;
  // the World Tree and the glowcap grove are their own countries even where the
  // blackmoss wood runs under them; where the two fields meet the stronger wins
  const tw = greattreeWeight(x, z);
  const mw = groveWeight(x, z);
  if (tw > 0.34 && tw >= mw) return TRAITS.greattree;
  if (mw > 0.34) return TRAITS.mushroom;
  // the frost ridge north of the north pass is its own mountain country
  if (mountainWeight(x, z) > 0.34) return TRAITS.mountain;
  const h = terrainHeight(x, z);
  const e = 3;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const slope = Math.hypot(hx, hz) / (2 * e);
  if (canyonDepth(x, z) > 0.45 && slope > 0.12) return TRAITS.canyon;
  // the Ash Dunes: the eastern sand sea has its own heat and its own weather
  if (desertWeight(x, z) > 0.34) return TRAITS.desert;
  if (h > 120 && slope < 0.55) {
    // the plateau and other high shoulders read as high country, not as a peak
    if (Math.hypot(x - WORLD.plateau.x, z - WORLD.plateau.z) < WORLD.plateau.r * 1.15) return TRAITS.highland;
    if (h > 150 && slope < 0.30) return TRAITS.highland;
  }
  // the folded meadow rolls up to 150 m and still reads as meadow: only ground
  // that is high or properly steep becomes mountain country
  if (h > 165 || slope > 0.62) {
    // the blackmoss wood climbs the shoulder of the north-west basin: wherever
    // the stand actually grows it stays wood, even where the ground is steep
    biomeWeights(x, z, bw);
    if (bw.forest > 0.62 && bw.forest > bw.meadow) return TRAITS.forest;
    return TRAITS.mountain;
  }
  biomeWeights(x, z, bw);
  if (bw.forest > 0.52) return TRAITS.forest;
  let best = 'meadow', bestW = bw.meadow;
  if (bw.forest > bestW) { best = 'forest'; bestW = bw.forest; }
  if (bw.desert > bestW) { best = 'desert'; bestW = bw.desert; }
  return TRAITS[best];
}

// `uphill` is the rise over run along the direction of travel (positive when
// climbing, negative when descending); `slope` is 1 - n.y (0 flat .. 1 wall).
// On the frost ridge the climb bites in proportion to the grade ahead: a walk up
// a 20° trail loses a little, a 40° scramble loses half, and stepping downhill
// gives back a sliver. In the air the wings own the speed and the rule lets go.
export function speedFactor(trait, slope, onGround, uphill = 0) {
  let f = trait.speed;
  if (trait.key === 'mountain' && onGround) {
    const up = Math.max(0, uphill);
    const down = Math.max(0, -uphill);
    const climb = Math.min(0.62, up * 0.42 + Math.max(0, slope - 0.10) * 0.40);
    f *= 1 - climb + Math.min(0.10, down * 0.14);
  }
  return f;
}
