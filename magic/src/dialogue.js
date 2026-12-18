// Asel's tongue: a branching dialogue graph with conditions and results, and a
// memory of this player that outlives a reload.
//
// A node is { id, text, vars?, options: [{ id, key, if?, set?, next }] }
//   text  — a dictionary key, or (c) => key (a condition that picks the words)
//   vars  — (c) => ({ name, el, n, ... }) for the {placeholders} in the text
//   if    — (c) => bool, hides an option that does not fit what has happened
//   set   — (c) => void, the result of a choice: written into the memory at once
//   next  — a node id, a (c) => id, or null to close the talk
//
// c = { mem, hero, world, prev, name, el } — the saved memory, the name and
// element chosen at the audience, what the valley looks like right now, what it
// looked like the last time Asel spoke, and the two words the text may use.
import { t } from './i18n.js';

const STORE = 'aetheria.asel';
const HERO_STORE = 'aetheria.prologue';
const ELEMENTS = ['fire', 'frost', 'wind', 'earth'];
const MAX_LOG = 24;

// the name and element the king was given; the dialogue reads it without the
// game object so a reload with only the save is enough
export function heroFromStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(HERO_STORE) || 'null');
    if (raw) {
      return {
        name: String(raw.name || '').slice(0, 16),
        element: ELEMENTS.includes(raw.element) ? raw.element : 'fire',
      };
    }
  } catch (e) { /* private mode */ }
  return { name: '', element: 'fire' };
}

const EMPTY_WORLD = {
  camps: { cleared: 0, total: 0 },
  places: { found: 0, total: 10 },
  chapter: { talkDone: false, lakeDone: false, fireDone: false, altarLit: 0, ready: false, done: false },
};

function snapWorld(w) {
  const world = w || EMPTY_WORLD;
  const camp = world.camps || EMPTY_WORLD.camps;
  const place = world.places || EMPTY_WORLD.places;
  const ch = world.chapter || EMPTY_WORLD.chapter;
  return {
    camps: +(camp.cleared || 0),
    places: +(place.found || 0),
    altar: +(ch.altarLit || 0),
    done: !!ch.done,
  };
}

// ---------------------------------------------------------------- the memory
// What Asel keeps between visits: how many talks, which answers were given,
// which promises were made, and a short log of what was chosen when.
export class AselMemory {
  constructor() {
    this.data = this.load();
    this.prev = null;
  }

  load() {
    const base = { v: 1, talks: 0, bond: 0, flags: {}, asked: {}, log: [], last: null, firstAt: 0, lastAt: 0 };
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && raw.v) {
        return {
          ...base, ...raw,
          flags: { ...(raw.flags || {}) },
          asked: { ...(raw.asked || {}) },
          log: Array.isArray(raw.log) ? raw.log.slice(-MAX_LOG) : [],
        };
      }
    } catch (e) { /* a broken save starts the keeper over */ }
    return base;
  }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  }

  get flags() { return this.data.flags; }

  beginTalk(world) {
    const d = this.data;
    this.prev = d.last || null;
    d.talks = (d.talks || 0) + 1;
    d.lastAt = Date.now();
    if (!d.firstAt) d.firstAt = d.lastAt;
    d.last = snapWorld(world);
    this.save();
    return d.talks;
  }

  record(node, option) {
    const d = this.data;
    d.asked[option] = (d.asked[option] || 0) + 1;
    d.log.push({ n: node, o: option, at: Date.now() });
    if (d.log.length > MAX_LOG) d.log.splice(0, d.log.length - MAX_LOG);
    this.save();
  }

  askedCount(id) { return this.data.asked[id] || 0; }

  reset() {
    this.data = { v: 1, talks: 0, bond: 0, flags: {}, asked: {}, log: [], last: null, firstAt: 0, lastAt: 0 };
    this.prev = null;
    this.save();
  }
}

// ------------------------------------------------------------------- the graph
const o = (id, key, next, extra) => ({ id, key, next, ...extra });

const NODES = {
  // --- the first meeting
  first: {
    text: (c) => (c.hero.hasName ? 'npc.asel.dlg.first' : 'npc.asel.dlg.first.noname'),
    options: [
      o('who', 'npc.asel.opt.who', 'who'),
      o('land', 'npc.asel.opt.land', 'land'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },

  // --- coming back: the last answer colours the greeting
  again: {
    text: (c) => {
      const f = c.mem.flags;
      const ch = c.world.chapter || {};
      const fresh = snapWorld(c.world).camps - (c.prev ? c.prev.camps : 0);
      if (f.promise === 'ember') return 'npc.asel.dlg.again.promise';
      if (fresh > 0) return 'npc.asel.dlg.again.work';
      if (f.vow === 'kingdom') return 'npc.asel.dlg.again.kingdom';
      if (f.vow === 'survive') return 'npc.asel.dlg.again.survive';
      if (f.vow === 'unsure') return 'npc.asel.dlg.again.unsure';
      if (ch.done) return 'npc.asel.dlg.again.done';
      if (ch.meteorSeen) return 'npc.asel.dlg.again.meteor';
      if (ch.fireSeen) return 'npc.asel.dlg.again.fire';
      return 'npc.asel.dlg.again.plain';
    },
    vars: (c) => ({ n: Math.max(0, snapWorld(c.world).camps - (c.prev ? c.prev.camps : 0)) }),
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('look', 'npc.asel.opt.look', 'look'),
      // M4 · once his trust has reached 50 (or he already walks with the mage)
      o('comp', 'npc.asel.opt.comp', 'comp', {
        if: (c) => !!(c.world.companion && (c.world.companion.ready || c.world.companion.active)),
      }),
      o('askme', 'npc.asel.opt.askme', 'askme'),
    ],
  },

  who: {
    text: 'npc.asel.dlg.who',
    options: [
      o('oath', 'npc.asel.opt.oath', 'oath'),
      o('land', 'npc.asel.opt.land', 'land'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },

  oath: {
    text: 'npc.asel.dlg.oath',
    options: [
      o('vow', 'npc.asel.opt.vow', 'vow'),
      o('land', 'npc.asel.opt.land', 'land'),
    ],
  },

  // --- the vow: the one answer Asel keeps and quotes back later
  vow: {
    text: (c) => {
      const v = c.mem.flags.vow;
      if (v === 'kingdom') return 'npc.asel.dlg.vow.again.kingdom';
      if (v === 'survive') return 'npc.asel.dlg.vow.again.survive';
      if (v === 'unsure') return 'npc.asel.dlg.vow.again.unsure';
      return 'npc.asel.dlg.vow';
    },
    options: [
      o('vow.kingdom', 'npc.asel.opt.vow.kingdom', 'vow.kingdom', {
        set: (c) => { c.mem.flags.vow = 'kingdom'; c.mem.bond = Math.min(9, (c.mem.bond || 0) + 2); },
      }),
      o('vow.survive', 'npc.asel.opt.vow.survive', 'vow.survive', {
        set: (c) => { c.mem.flags.vow = 'survive'; c.mem.bond = Math.min(9, (c.mem.bond || 0) + 1); },
      }),
      o('vow.unsure', 'npc.asel.opt.vow.unsure', 'vow.unsure', {
        set: (c) => { c.mem.flags.vow = 'unsure'; },
      }),
    ],
  },
  'vow.kingdom': {
    text: 'npc.asel.dlg.vow.kingdom',
    options: [
      o('promise', 'npc.asel.opt.promise', 'promise'),
      o('fire', 'npc.asel.opt.fire', 'fire'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },
  'vow.survive': {
    text: 'npc.asel.dlg.vow.survive',
    options: [
      o('promise', 'npc.asel.opt.promise', 'promise'),
      o('fire', 'npc.asel.opt.fire', 'fire'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },
  'vow.unsure': {
    text: 'npc.asel.dlg.vow.unsure',
    options: [
      o('promise', 'npc.asel.opt.promise', 'promise'),
      o('fire', 'npc.asel.opt.fire', 'fire'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },

  // --- the promise: the other thing he remembers and repeats
  promise: {
    text: 'npc.asel.dlg.promise',
    options: [
      o('promise.keep', 'npc.asel.opt.promise.keep', 'promise.keep', {
        set: (c) => { c.mem.flags.promise = 'ember'; c.mem.bond = Math.min(9, (c.mem.bond || 0) + 1); },
      }),
      o('promise.later', 'npc.asel.opt.promise.later', 'promise.later'),
    ],
  },
  'promise.keep': {
    text: 'npc.asel.dlg.promise.keep',
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },
  'promise.later': {
    text: 'npc.asel.dlg.promise.later',
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  // --- his own name and element, said back to him
  askme: {
    text: (c) => (c.hero.hasName ? 'npc.asel.dlg.askme' : 'npc.asel.dlg.askme.noname'),
    options: [
      o('element', 'npc.asel.opt.element', 'element'),
      o('task', 'npc.asel.opt.task', 'task'),
    ],
  },

  element: {
    text: (c) => `npc.asel.dlg.element.${ELEMENTS.includes(c.hero.element) ? c.hero.element : 'fire'}`,
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  land: {
    text: (c) => (c.world.chapter && c.world.chapter.lakeDone ? 'npc.asel.dlg.land.visited' : 'npc.asel.dlg.land'),
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  // --- the work of chapter one, in whatever state the mage left it
  task: {
    text: (c) => {
      const ch = c.world.chapter || {};
      if (ch.done) return 'npc.asel.dlg.task.done';
      if (ch.ready) return 'npc.asel.dlg.task.ready';
      if (ch.lakeDone) return 'npc.asel.dlg.task.lake';
      if (ch.fireDone) return 'npc.asel.dlg.task.fire';
      return 'npc.asel.dlg.task.early';
    },
    options: [
      o('glide', 'npc.asel.opt.glide', 'glide', { if: (c) => !!(c.world.chapter && c.world.chapter.done) }),
      o('places', 'npc.asel.opt.places', 'places', { if: (c) => !!(c.world.chapter && c.world.chapter.done) }),
      o('altarhint', 'npc.asel.opt.altarhint', 'altarhint', { if: (c) => !(c.world.chapter && c.world.chapter.done) }),
      o('lakehint', 'npc.asel.opt.lakehint', 'lakehint', { if: (c) => !(c.world.chapter && c.world.chapter.done) }),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  altarhint: {
    text: 'npc.asel.dlg.altarhint',
    options: [
      o('lakehint', 'npc.asel.opt.lakehint', 'lakehint'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },
  lakehint: {
    text: 'npc.asel.dlg.lakehint',
    options: [
      o('altarhint', 'npc.asel.opt.altarhint', 'altarhint'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  fire: {
    text: 'npc.asel.dlg.fire',
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  // --- what the valley looks like from here: his own deeds, counted
  look: {
    text: (c) => {
      const camps = (c.world.camps && c.world.camps.cleared) || 0;
      const total = (c.world.camps && c.world.camps.total) || 0;
      const places = (c.world.places && c.world.places.found) || 0;
      if (camps > 0) return 'npc.asel.dlg.look.camps';
      if (places > 3) return 'npc.asel.dlg.look.far';
      return 'npc.asel.dlg.look.plain';
    },
    vars: (c) => ({
      n: (c.world.camps && c.world.camps.cleared) || 0,
      total: (c.world.camps && c.world.camps.total) || 0,
      places: (c.world.places && c.world.places.found) || 0,
      all: (c.world.places && c.world.places.total) || 10,
    }),
    options: [
      o('bandits', 'npc.asel.opt.bandits', 'bandits', {
        if: (c) => ((c.world.camps && c.world.camps.cleared) || 0) > 0,
      }),
      o('places', 'npc.asel.opt.places', 'places'),
      o('element', 'npc.asel.opt.element', 'element'),
    ],
  },

  bandits: {
    text: (c) => (c.world.chapter && c.world.chapter.done ? 'npc.asel.dlg.bandits.done' : 'npc.asel.dlg.bandits'),
    vars: (c) => ({ n: (c.world.camps && c.world.camps.cleared) || 0 }),
    options: [
      o('places', 'npc.asel.opt.places', 'places'),
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  places: {
    text: (c) => (((c.world.places && c.world.places.found) || 0) >= 8 ? 'npc.asel.dlg.places.all' : 'npc.asel.dlg.places'),
    vars: (c) => ({
      n: (c.world.places && c.world.places.found) || 0,
      all: (c.world.places && c.world.places.total) || 10,
      camps: (c.world.camps && c.world.camps.cleared) || 0,
    }),
    options: [
      o('bandits', 'npc.asel.opt.bandits', 'bandits', {
        if: (c) => ((c.world.camps && c.world.camps.cleared) || 0) > 0,
      }),
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  glide: {
    text: 'npc.asel.dlg.glide',
    options: [
      o('task', 'npc.asel.opt.task', 'task'),
      o('bye', 'npc.asel.opt.bye', 'bye'),
    ],
  },

  bye: {
    text: (c) => {
      const f = c.mem.flags;
      const ch = c.world.chapter || {};
      if (f.promise === 'ember') return 'npc.asel.dlg.bye.promise';
      if (ch.done) return 'npc.asel.dlg.bye.done';
      return 'npc.asel.dlg.bye';
    },
    options: [
      o('again', 'npc.asel.opt.again', 'again'),
      o('close', 'npc.asel.opt.close', null),
    ],
  },

  // --- M4 · 동료 합류: his trust as it stands, and the pledge to walk beside the mage
  comp: {
    text: (c) => {
      const cp = c.world.companion || {};
      if (cp.active) return 'npc.asel.comp.text.active';
      if (cp.partyFull) return 'npc.asel.comp.text.full';
      return 'npc.asel.comp.text.ready';
    },
    vars: (c) => {
      const cp = c.world.companion || {};
      return { name: c.name, trust: cp.trust || 0, tier: t(`companion.tier.${cp.tier || 0}`) };
    },
    options: [
      o('comp.join', 'npc.asel.comp.opt.join', 'comp.joined', {
        if: (c) => { const cp = c.world.companion || {}; return !!cp.ready && !cp.active && !cp.partyFull; },
      }),
      o('comp.leave', 'npc.asel.comp.opt.leave', 'comp.left', {
        if: (c) => !!(c.world.companion && c.world.companion.active),
      }),
      o('comp.back', 'npc.asel.comp.opt.back', 'again'),
      o('comp.close', 'npc.asel.comp.opt.close', null),
    ],
  },
  'comp.joined': {
    text: 'npc.asel.comp.joined',
    options: [
      o('comp.back', 'npc.asel.comp.opt.back', 'again'),
      o('comp.close', 'npc.asel.comp.opt.close', null),
    ],
  },
  'comp.left': {
    text: 'npc.asel.comp.left',
    options: [
      o('comp.back', 'npc.asel.comp.opt.back', 'again'),
      o('comp.close', 'npc.asel.comp.opt.close', null),
    ],
  },
};

// ---------------------------------------------------------------- the runtime
export class Dialogue {
  constructor(opts = {}) {
    this.memory = opts.memory || new AselMemory();
    this.getHero = opts.hero || heroFromStore;
    this.getWorld = opts.world || (() => EMPTY_WORLD);
    this.speakerKey = opts.speaker || 'npc.asel.name';
    this.titleKey = opts.title || 'npc.asel.title';
    this.running = false;
    this.current = null;
  }

  get talks() { return this.memory.data.talks || 0; }
  get mem() { return this.memory.data; }

  context() {
    const hero = this.getHero() || heroFromStore();
    const element = ELEMENTS.includes(hero.element) ? hero.element : 'fire';
    return {
      mem: this.memory.data,
      hero: { name: hero.name || '', element, hasName: !!hero.name },
      world: this.getWorld() || EMPTY_WORLD,
      prev: this.memory.prev,
      name: hero.name || t('npc.asel.noname'),
      el: t(`element.${element}`),
    };
  }

  start() {
    const world = this.getWorld() || EMPTY_WORLD;
    const talks = this.memory.beginTalk(world);
    this.running = true;
    const c = this.context();
    return this.enter(talks <= 1 ? 'first' : 'again', c);
  }

  enter(id, c) {
    const node = NODES[id];
    if (!node) { this.running = false; this.current = null; return null; }
    if (!node.id) node.id = id;
    this.current = id;
    if (node.enter) node.enter(c);
    return this.view(node, c);
  }

  // the words of one node, resolved for the language that is on right now
  view(node, c = this.context()) {
    const key = typeof node.text === 'function' ? node.text(c) : node.text;
    const vars = { name: c.name, el: c.el, ...(node.vars ? node.vars(c) : {}) };
    const options = [];
    for (const opt of node.options) {
      if (opt.if && !opt.if(c)) continue;
      if (opt.once && this.memory.askedCount(opt.id)) continue;
      options.push({ id: opt.id, label: t(opt.key, opt.vars ? opt.vars(c) : undefined) });
      if (options.length >= 3) break;
    }
    return {
      node: node.id,
      speaker: t(this.speakerKey),
      title: t(this.titleKey),
      text: t(key, vars),
      options,
      talks: this.memory.data.talks,
      textKey: key,
    };
  }

  pick(id) {
    if (!this.running) return null;
    const node = NODES[this.current];
    if (!node) { this.end(); return null; }
    const opt = node.options.find((x) => x.id === id);
    if (!opt) return this.view(node);
    const c = this.context();
    this.memory.record(node.id, opt.id);
    if (opt.set) { opt.set(c); this.memory.save(); }
    const next = typeof opt.next === 'function' ? opt.next(c) : opt.next;
    if (!next) { this.end(); return null; }
    return this.enter(next, c);
  }

  refresh() {
    if (!this.running || !this.current) return null;
    return this.view(NODES[this.current]);
  }

  end() {
    this.running = false;
    this.current = null;
  }
}
