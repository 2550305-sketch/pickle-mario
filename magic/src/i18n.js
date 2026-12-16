// Three languages for the interface: the dictionary in docs/ is the single
// source (Korean, English, Simplified Chinese), the chosen language is kept in
// localStorage, and `t()` fills {placeholders}. Korean is the fallback.
//
// Groups in the dictionary: app, menu, ui, quality, settings, lang, keys, skill,
// touch, region, landmark, map, quest, chapter, sub, item, npc, glide, road,
// bandit (the road gangs: names, camps, sighting, kill, loot, fall), mushroom
// (the glowcap grove's draught and its spore air) and hud.
// New copy belongs in docs/i18n-ko-en-zh.json for all three tongues —
// `python3 magic/docs/i18n-check.py` checks parity, placeholders and groups.
const STORE = 'aetheria.locale';
export const LOCALES = ['ko', 'en', 'zh'];

let tables = null;
let locale = 'ko';
const listeners = new Set();

export async function initI18n() {
  try {
    const saved = localStorage.getItem(STORE);
    if (LOCALES.includes(saved)) locale = saved;
  } catch (e) { /* private mode */ }
  try {
    const res = await fetch(new URL('../docs/i18n-ko-en-zh.json', import.meta.url));
    if (res.ok) {
      const doc = await res.json();
      if (doc && doc.strings) tables = doc.strings;
    }
  } catch (e) {
    console.warn('i18n dictionary unavailable', e);
  }
  document.documentElement.lang = locale === 'zh' ? 'zh-Hans' : locale;
  return locale;
}

export function t(key, vars) {
  if (!key) return '';
  const table = tables && (tables[locale] || tables.ko);
  let s = table ? table[key] : undefined;
  if (s === undefined && tables && tables.ko) s = tables.ko[key];
  if (s === undefined) return key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  }
  return s;
}

export function getLocale() { return locale; }

export function localeName(l) {
  return { ko: '한국어', en: 'English', zh: '中文' }[l] || l;
}

export function setLocale(next) {
  if (!LOCALES.includes(next) || next === locale) return;
  locale = next;
  try { localStorage.setItem(STORE, next); } catch (e) { /* ignore */ }
  document.documentElement.lang = next === 'zh' ? 'zh-Hans' : next;
  listeners.forEach((fn) => { try { fn(next); } catch (e) { /* ignore */ } });
}

export function onLocale(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function hasDictionary() { return !!tables; }
