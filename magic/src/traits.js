// Each region changes how the world plays, not just how it looks.
import { biomeWeights, terrainHeight, WORLD } from './world.js';

export const TRAITS = {
  meadow: { key: 'meadow', name: '아르덴 들판', trait: '시야가 트이고 안전하다', speed: 1.0, fire: 0 },
  forest: { key: 'forest', name: '검은이끼 숲', trait: '불이 옮겨붙는다 · 시야가 가린다', speed: 0.9, fire: 1 },
  desert: { key: 'desert', name: '재의 모래벌', trait: '모래에 발이 빠지고 모래폭풍이 분다', speed: 0.78, fire: 0.2 },
  mountain: { key: 'mountain', name: '서리 능선', trait: '오르막에서 느려지고 낙석이 있다', speed: 0.95, fire: 0 },
};

const bw = { meadow: 1, forest: 0, desert: 0 };

export function regionAt(x, z) {
  const h = terrainHeight(x, z);
  const e = 3;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const slope = Math.hypot(hx, hz) / (2 * e);
  if (h > 52 + 40 * Math.max(0, 1 - Math.abs(x) / 600) * 0 || slope > 0.42) {
    if (h > 55 || slope > 0.42) return TRAITS.mountain;
  }
  biomeWeights(x, z, bw);
  let best = 'meadow', bestW = bw.meadow;
  if (bw.forest > bestW) { best = 'forest'; bestW = bw.forest; }
  if (bw.desert > bestW) { best = 'desert'; bestW = bw.desert; }
  return TRAITS[best];
}

export function speedFactor(trait, slope, onGround) {
  let f = trait.speed;
  if (trait.key === 'mountain' && onGround) f *= 1 - Math.min(0.45, slope * 0.9);
  return f;
}
