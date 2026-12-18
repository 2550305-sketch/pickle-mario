// Daily commissions — the three errands on the village boards that turn over
// with the date.
//
// Each morning (local date key YYYY-MM-DD) three commissions are drawn from the
// pool: cull road bandits, land fish, cook a dish, gather herbs, carry a load
// to the board, walk the rounds. They can be accepted, worked, and paid out for
// silver, shards, materials and the companions' trust. Progress, acceptance and
// the finished count live in localStorage('aetheria.daily'); when the date key
// changes the board rolls fresh, and `refresh()` forces a new draw on the same
// day for testing.
import { t } from './i18n.js';

const STORE = 'aetheria.daily';

// where the rounds pass: the estate gate, the two squares and the mill
export const PATROL = {
  estate: { x: 58, z: 120, r: 18 },
  willow: { x: -58, z: 200, r: 26 },
  charcoal: { x: -290, z: -160, r: 26 },
  mill: { x: -160, z: 210, r: 16 },
};

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function rngFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// the seven shapes of an errand: each maker returns the commission's body
const MAKERS = [
  (rng) => ({
    type: 'bandit', need: 3,
    reward: { coins: 34 + Math.floor(rng() * 12), shards: 1, trust: 3, mats: { crystal: 1 } },
  }),
  (rng) => ({
    type: 'fish', need: 2,
    reward: { coins: 26 + Math.floor(rng() * 10), shards: 1, trust: 2, mats: { mana: 1 } },
  }),
  (rng) => {
    const id = pick(rng, ['minnow', 'crucian', 'sweetfish', 'catfish']);
    return {
      type: 'fishKind', param: id, need: 1,
      reward: { coins: 30 + Math.floor(rng() * 10), shards: 1, trust: 3, mats: { mana: 1 } },
    };
  },
  (rng) => ({
    type: 'cook', need: 2,
    reward: { coins: 30 + Math.floor(rng() * 10), shards: 1, trust: 4, mats: { wood: 2 } },
  }),
  (rng) => {
    const k = pick(rng, ['herb', 'mushroom', 'cabbage']);
    return {
      type: 'gather', param: k, need: 2,
      reward: { coins: 24 + Math.floor(rng() * 8), shards: 1, trust: 3, mats: { stone: 2 } },
    };
  },
  (rng) => {
    const d = pick(rng, [
      { mat: 'wood', need: 4 }, { mat: 'stone', need: 4 }, { mat: 'mana', need: 2 },
      { item: 'herb', need: 2 }, { item: 'mushroom', need: 2 }, { item: 'fish', need: 2 },
    ]);
    return {
      type: 'deliver', param: d, need: d.need,
      reward: { coins: 36 + Math.floor(rng() * 10), shards: 1, trust: 3, mats: { iron: 1 } },
    };
  },
  (rng) => {
    const p = pick(rng, ['estate', 'willow', 'charcoal', 'mill']);
    return {
      type: 'patrol', param: p, need: 1,
      reward: { coins: 20 + Math.floor(rng() * 8), shards: 1, trust: 2, mats: { wood: 2 } },
    };
  },
];

export class Daily {
  constructor(game, life) {
    this.game = game;
    this.life = life;
    this.date = '';
    this.nonce = 0;
    this.list = [];
    this.totalDone = 0;
    this.claimedToday = 0;
    this._t = 0;
    this.load();
    this.ensureToday();
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && typeof raw === 'object') {
        this.date = String(raw.date || '');
        this.nonce = Number(raw.nonce) || 0;
        this.list = Array.isArray(raw.list) ? raw.list : [];
        this.totalDone = Number(raw.totalDone) || 0;
        this.claimedToday = Number(raw.claimedToday) || 0;
      }
    } catch (e) { /* private mode */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        v: 1, date: this.date, nonce: this.nonce, list: this.list,
        totalDone: this.totalDone, claimedToday: this.claimedToday,
      }));
    } catch (e) { /* ignore */ }
  }

  ensureToday() {
    const today = todayKey();
    if (this.date !== today || !Array.isArray(this.list) || this.list.length !== 3) {
      this.date = today;
      this.generate();
      this.save();
      return true;
    }
    return false;
  }

  generate(nonce = this.nonce) {
    const rng = rngFrom(hashStr(`${this.date}:${nonce}`));
    const pool = MAKERS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let chosen = pool.slice(0, 3);
    const useful = (c) => c.type === 'cook' || c.type === 'gather' || c.type === 'deliver';
    if (!chosen.some(useful)) {
      const extra = pool.slice(3).find(useful);
      if (extra) chosen[2] = extra;
    }
    this.list = chosen.map((make, i) => {
      const body = make(rng);
      return { id: `d${i + 1}`, state: 'available', count: 0, ...body };
    });
  }

  byId(id) { return this.list.find((x) => x.id === id) || null; }

  // a hook from the world calls this: bandit · fish · fishKind · cook · gather · patrol
  progress(type, n = 1, param = null) {
    const changed = [];
    for (const it of this.list) {
      if (it.state !== 'active' || it.type !== type) continue;
      if (type === 'fishKind' && param !== it.param) continue;
      if (type === 'gather' && param !== it.param) continue;
      if (type === 'patrol' && param && param !== it.param) continue;
      if (it.count >= it.need) continue;
      it.count = Math.min(it.need, it.count + n);
      changed.push({ id: it.id, type: it.type, count: it.count, need: it.need, done: it.count >= it.need });
    }
    if (changed.length) this.save();
    return changed;
  }

  accept(id) {
    const it = this.byId(id);
    if (!it || it.state !== 'available') return { ok: false, reason: 'state' };
    it.state = 'active';
    it.count = 0;
    this.save();
    return { ok: true, item: it };
  }

  // how many of the deliver load the keeper holds right now
  deliverHave(it) {
    if (!it || it.type !== 'deliver' || !it.param) return 0;
    const p = it.param, l = this.life;
    if (p.mat) return (this.game.materials || {})[p.mat] || 0;
    if (p.item === 'fish') return l.totalFish();
    return (l.forage && l.forage[p.item]) || 0;
  }

  deliver(id) {
    const it = this.byId(id);
    if (!it || it.type !== 'deliver') return { ok: false, reason: 'type' };
    if (it.state !== 'active') return { ok: false, reason: 'state' };
    if (it.count >= it.need) return { ok: false, reason: 'done' };
    const have = this.deliverHave(it);
    if (have < it.need) return { ok: false, reason: 'have', have, need: it.need };
    const p = it.param, l = this.life;
    if (p.mat) {
      this.game.materials[p.mat] = Math.max(0, (this.game.materials[p.mat] || 0) - it.need);
      if (this.game.refreshBag) this.game.refreshBag();
    } else if (p.item === 'fish') {
      l.spendAnyFish(it.need);
    } else if (l.forage) {
      l.forage[p.item] = Math.max(0, (l.forage[p.item] || 0) - it.need);
      l.save();
    }
    it.count = it.need;
    this.save();
    return { ok: true, item: it };
  }

  claim(id) {
    const it = this.byId(id);
    if (!it || it.state !== 'active') return { ok: false, reason: 'state' };
    if (it.count < it.need) return { ok: false, reason: 'progress' };
    it.state = 'done';
    it.doneAt = Date.now();
    this.totalDone += 1;
    this.claimedToday += 1;
    this.save();
    // pay out: silver, shards, materials, and the companions' trust
    const r = it.reward || {};
    const g = this.game;
    if (r.coins) g.life.addCoins(r.coins);
    if (r.shards) g.life.addShards(r.shards);
    if (r.mats) for (const k of Object.keys(r.mats)) g.life.addMat(k, r.mats[k]);
    if (r.trust && g.companions && g.companions.addTrustAll) {
      try { g.companions.addTrustAll(r.trust, 'daily'); } catch (e) { /* ignore */ }
    }
    return { ok: true, item: it, reward: r };
  }

  refresh() {
    this.nonce = (this.nonce || 0) + 1;
    this.date = todayKey();
    this.generate(this.nonce);
    this.save();
    return this.view();
  }

  // a test lever: pretend the date rolled over, so ensureToday draws a new board
  forceNewDay() {
    this.date = '';
    this.nonce = 0;
    this.claimedToday = 0;
    this.ensureToday();
    return this.view();
  }

  // the world's walking hook: an accepted patrol completes when he reaches it
  update(dt, player) {
    if (!player) return;
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.35;
    for (const it of this.list) {
      if (it.state !== 'active' || it.type !== 'patrol' || it.count >= it.need) continue;
      const p = PATROL[it.param];
      if (!p) continue;
      if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) <= p.r) {
        const ch = this.progress('patrol', 1, it.param);
        if (ch.length && this.life.onDailyProgress) this.life.onDailyProgress(ch);
      }
    }
  }

  // ---- words for the journal ------------------------------------------------
  paramName(it) {
    const p = it.param;
    if (it.type === 'fishKind') return t(`life.fish.${p}.name`);
    if (it.type === 'gather') return t(`life.forage.${p}.name`);
    if (it.type === 'patrol') return t(`daily.place.${p}`);
    if (it.type === 'deliver') {
      if (p.mat) return t(`mat.${p.mat}.name`);
      if (p.item === 'fish') return t('life.fish.any');
      return t(`life.forage.${p.item}.name`);
    }
    return '';
  }

  titleDesc(it) {
    const n = it.need;
    const name = this.paramName(it);
    switch (it.type) {
      case 'bandit': return { title: t('daily.bandit.title'), desc: t('daily.bandit.desc', { n }) };
      case 'fish': return { title: t('daily.fish.title'), desc: t('daily.fish.desc', { n }) };
      case 'fishKind': return { title: t('daily.fishKind.title', { name }), desc: t('daily.fishKind.desc', { name, n }) };
      case 'cook': return { title: t('daily.cook.title'), desc: t('daily.cook.desc', { n }) };
      case 'gather': return { title: t('daily.gather.title', { name }), desc: t('daily.gather.desc', { name, n }) };
      case 'deliver': return { title: t('daily.deliver.title', { name }), desc: t('daily.deliver.desc', { name, n }) };
      case 'patrol': return { title: t('daily.patrol.title', { name }), desc: t('daily.patrol.desc', { name }) };
      default: return { title: it.type, desc: '' };
    }
  }

  rewardText(reward) {
    const r = reward || {};
    const parts = [];
    if (r.coins) parts.push(t('daily.r.coins', { n: r.coins }));
    if (r.shards) parts.push(t('daily.r.shards', { n: r.shards }));
    if (r.mats) for (const k of Object.keys(r.mats)) parts.push(t('daily.r.mat', { name: t(`mat.${k}.name`), n: r.mats[k] }));
    if (r.trust) parts.push(t('daily.r.trust', { n: r.trust }));
    return parts.join(' · ');
  }

  view() {
    const list = this.list.map((it) => {
      const td = this.titleDesc(it);
      const have = it.type === 'deliver' ? this.deliverHave(it) : 0;
      return {
        id: it.id, type: it.type, state: it.state, count: it.count, need: it.need,
        title: td.title, desc: td.desc,
        pct: Math.round((Math.min(it.count, it.need) / Math.max(1, it.need)) * 100),
        stateLabel: t(`daily.state.${it.state}`),
        rewardText: this.rewardText(it.reward),
        canAccept: it.state === 'available',
        canDeliver: it.type === 'deliver' && it.state === 'active' && it.count < it.need,
        deliverOk: have >= it.need,
        deliverNote: it.type === 'deliver' && it.state === 'active' && it.count < it.need
          ? t('daily.deliver.need', { have, need: it.need }) : '',
        canClaim: it.state === 'active' && it.count >= it.need,
        done: it.state === 'done',
      };
    });
    const doneToday = this.list.filter((x) => x.state === 'done').length;
    return {
      date: this.date, list, doneToday, totalToday: this.list.length,
      totalDone: this.totalDone, claimedToday: this.claimedToday,
      intro: t('daily.intro'), refresh: t('daily.refresh'),
      note: t('daily.note'),
    };
  }
}
