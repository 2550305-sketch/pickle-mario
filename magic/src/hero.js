// The hero named at the king's audience: the name and the element are kept in
// localStorage under the prologue's own record ('aetheria.prologue'), so the
// open world on its own page (index.html) reads them without a Prologue object.
export const PROLOGUE_STORE = 'aetheria.prologue';
export const ELEMENTS = ['fire', 'frost', 'wind', 'earth'];
export const ELEMENT_TINT = {
  fire: 0xff7a2a, frost: 0x8fd0ff, wind: 0xa8e6b8, earth: 0xd8a24a,
};

export function loadPrologueSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROLOGUE_STORE) || 'null');
    if (raw && typeof raw === 'object') {
      return { v: 1, done: false, stage: 0, name: '', element: 'fire', ...raw };
    }
  } catch (e) { /* private mode */ }
  return { v: 1, done: false, stage: 0, name: '', element: 'fire' };
}

export function savePrologue(data) {
  try { localStorage.setItem(PROLOGUE_STORE, JSON.stringify(data)); } catch (e) { /* ignore */ }
}

export function prologueDone() { return !!loadPrologueSave().done; }

export function heroElement(data) {
  return ELEMENTS.includes(data && data.element) ? data.element : 'fire';
}

// the chosen element tints the ember: same fire, another colour of it
export function applyElementTint(game, el) {
  const tint = ELEMENT_TINT[el] || ELEMENT_TINT.fire;
  const g = game;
  if (g.magic) {
    for (const slot of g.magic.lights || []) slot.light.color.setHex(tint);
    g.magic.flash && g.magic.flash.color.setHex(tint);
    g.magic.wildLight && g.magic.wildLight.color.setHex(tint);
    g.magic.fireSprite && (g.magic.tintHex = tint);
  }
  if (g.player && g.player.crystalMat) {
    g.player.crystalMat.color.setHex(tint);
    g.player.crystalMat.emissive.setHex(tint);
  }
  if (g.fpHands && g.fpHands.gemMat) {
    g.fpHands.gemMat.color.setHex(tint);
    g.fpHands.gemMat.emissive.setHex(tint);
  }
  return tint;
}
