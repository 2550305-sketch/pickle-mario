// Which page of AETHERIA this is.
//
//   index.html    — the open world: the Arden plain, the lake, the wood, the
//                   dunes, the frost ridge. The palace and its village do not
//                   exist here; travelling the continent never shows them.
//   prologue.html — the prologue's own page: the night of embers, the King's
//                   Road, the high palace and the village beneath it.
//
// The page sets window.__AETHERIA_PAGE = 'prologue' before the module loads
// (prologue.html does); the path check keeps a plain link working too.
export const PROLOGUE_PAGE = (() => {
  try {
    if (typeof window !== 'undefined' && window.__AETHERIA_PAGE) return window.__AETHERIA_PAGE === 'prologue';
    return /(?:^|\/)prologue\.html$/i.test((typeof location !== 'undefined' && location.pathname) || '');
  } catch (e) { return false; }
})();

export const IS_PROLOGUE = PROLOGUE_PAGE;
export const INDEX_URL = './index.html';
export const PROLOGUE_URL = './prologue.html';
