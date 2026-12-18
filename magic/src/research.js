// Magic research — the skill tree of the keeper's ember.
//
// Twelve nodes in three branches (flame · wind · ward). Each node costs what
// the keeper has gathered on the road: ether crystal (materials.mana), frost or
// sun crystal, ash shards (game.shards), beast shards (relics.fragments) and
// silver (game.coins). A node opens only when its forebears are unlocked.
//
// Every effect is a real number the game reads, not a label:
//   flame  chain · burn · fireball radius · meteor radius & damage
//   wind   updraft lift · glide speed · slide cooldown · walking speed
//   ward   flame shield · fireball/meteor cooldown · crit chance · damage taken
// The unlocked set lives in localStorage('aetheria.research').
import { t } from './i18n.js';
import { saveBag } from './harvest.js';

const STORE = 'aetheria.research';

export const RESEARCH_BRANCHES = [
  { id: 'flame', nameKey: 'research.branch.flame', descKey: 'research.branch.flame.desc' },
  { id: 'wind', nameKey: 'research.branch.wind', descKey: 'research.branch.wind.desc' },
  { id: 'ward', nameKey: 'research.branch.ward', descKey: 'research.branch.ward.desc' },
];

// mods are written as the increment each node gives; Research.mod() folds them
// into multipliers the rest of the game reads directly.
export const RESEARCH_NODES = [
  {
    id: 'flame1', branch: 'flame', icon: '🔥', order: 1,
    nameKey: 'research.n.flame1.name', descKey: 'research.n.flame1.desc', effectKey: 'research.n.flame1.effect',
    prereq: [], cost: { shards: 2, mats: { mana: 2 }, coins: 30 },
    mods: { chain: 0.4, chainJump: 7 },
  },
  {
    id: 'flame2', branch: 'flame', icon: '♨', order: 2,
    nameKey: 'research.n.flame2.name', descKey: 'research.n.flame2.desc', effectKey: 'research.n.flame2.effect',
    prereq: ['flame1'], cost: { shards: 3, mats: { mana: 3 }, coins: 40 },
    mods: { burnDur: 3, burnDps: 5 },
  },
  {
    id: 'flame3', branch: 'flame', icon: '💥', order: 3,
    nameKey: 'research.n.flame3.name', descKey: 'research.n.flame3.desc', effectKey: 'research.n.flame3.effect',
    prereq: ['flame1'], cost: { shards: 4, mats: { mana: 4 }, coins: 50 },
    mods: { fireRadius: 0.18 },
  },
  {
    id: 'flame4', branch: 'flame', icon: '☄', order: 4,
    nameKey: 'research.n.flame4.name', descKey: 'research.n.flame4.desc', effectKey: 'research.n.flame4.effect',
    prereq: ['flame2', 'flame3'], cost: { shards: 5, mats: { mana: 5, crystal: 2 }, coins: 60 },
    mods: { meteorRadius: 0.22, meteorDmg: 0.15 },
  },
  {
    id: 'wind1', branch: 'wind', icon: '🌪', order: 1,
    nameKey: 'research.n.wind1.name', descKey: 'research.n.wind1.desc', effectKey: 'research.n.wind1.effect',
    prereq: [], cost: { mats: { mana: 2 }, coins: 30 },
    mods: { updraft: 0.25 },
  },
  {
    id: 'wind2', branch: 'wind', icon: '🪶', order: 2,
    nameKey: 'research.n.wind2.name', descKey: 'research.n.wind2.desc', effectKey: 'research.n.wind2.effect',
    prereq: ['wind1'], cost: { mats: { mana: 3 }, coins: 40 },
    mods: { glideSpeed: 0.15 },
  },
  {
    id: 'wind3', branch: 'wind', icon: '⤵', order: 3,
    nameKey: 'research.n.wind3.name', descKey: 'research.n.wind3.desc', effectKey: 'research.n.wind3.effect',
    prereq: ['wind1'], cost: { shards: 2, mats: { mana: 2 }, coins: 35 },
    mods: { slideCd: 0.25 },
  },
  {
    id: 'wind4', branch: 'wind', icon: '👟', order: 4,
    nameKey: 'research.n.wind4.name', descKey: 'research.n.wind4.desc', effectKey: 'research.n.wind4.effect',
    prereq: ['wind2', 'wind3'], cost: { fragments: 1, mats: { mana: 4 }, coins: 60 },
    mods: { speed: 0.06 },
  },
  {
    id: 'ward1', branch: 'ward', icon: '🛡', order: 1,
    nameKey: 'research.n.ward1.name', descKey: 'research.n.ward1.desc', effectKey: 'research.n.ward1.effect',
    prereq: [], cost: { shards: 2, mats: { mana: 2 }, coins: 25 },
    mods: { shield: 12, shieldCd: 14 },
  },
  {
    id: 'ward2', branch: 'ward', icon: '💧', order: 2,
    nameKey: 'research.n.ward2.name', descKey: 'research.n.ward2.desc', effectKey: 'research.n.ward2.effect',
    prereq: ['ward1'], cost: { mats: { mana: 3 }, coins: 35 },
    mods: { fireCd: 0.10 },
  },
  {
    id: 'ward3', branch: 'ward', icon: '✦', order: 3,
    nameKey: 'research.n.ward3.name', descKey: 'research.n.ward3.desc', effectKey: 'research.n.ward3.effect',
    prereq: ['ward1'], cost: { shards: 3, mats: { mana: 3 }, coins: 40 },
    mods: { crit: 0.15 },
  },
  {
    id: 'ward4', branch: 'ward', icon: '⛨', order: 4,
    nameKey: 'research.n.ward4.name', descKey: 'research.n.ward4.desc', effectKey: 'research.n.ward4.effect',
    prereq: ['ward2', 'ward3'], cost: { fragments: 1, shards: 4, coins: 70 },
    mods: { guard: 0.10 },
  },
];

export const RESEARCH_BY_ID = Object.fromEntries(RESEARCH_NODES.map((n) => [n.id, n]));

const MAT_NAME = { mana: 'mat.mana.name', crystal: 'mat.crystal.name' };

export class Research {
  constructor(game) {
    this.game = game;
    this.nodes = {};
    this.load();
  }

  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && raw.nodes && typeof raw.nodes === 'object') {
        for (const id of Object.keys(raw.nodes)) {
          if (RESEARCH_BY_ID[id] && raw.nodes[id]) this.nodes[id] = true;
        }
      }
    } catch (e) { /* private mode */ }
  }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify({ v: 1, nodes: this.nodes })); } catch (e) { /* ignore */ }
  }

  reset() {
    this.nodes = {};
    this.save();
  }

  isUnlocked(id) { return !!this.nodes[id]; }

  prereqMet(node) {
    return (node.prereq || []).every((p) => !!this.nodes[p]);
  }

  stateOf(node) {
    if (this.nodes[node.id]) return 'unlocked';
    return this.prereqMet(node) ? 'available' : 'locked';
  }

  // what the keeper holds right now
  resources() {
    const g = this.game;
    const m = (g && g.materials) || {};
    return {
      coins: (g && g.coins) || 0,
      shards: (g && g.shards) || 0,
      fragments: (g && g.relics) ? g.relics.fragments : 0,
      mats: { ...m },
    };
  }

  canAfford(cost) {
    const r = this.resources();
    if ((cost.coins || 0) > r.coins) return false;
    if ((cost.shards || 0) > r.shards) return false;
    if ((cost.fragments || 0) > r.fragments) return false;
    for (const k of Object.keys(cost.mats || {})) {
      if ((r.mats[k] || 0) < cost.mats[k]) return false;
    }
    return true;
  }

  // a short reason why a node cannot be bought right now
  blockReason(node) {
    const st = this.stateOf(node);
    if (st === 'unlocked') return 'unlocked';
    if (st === 'locked') return 'locked';
    const r = this.resources();
    const c = node.cost || {};
    if ((c.coins || 0) > r.coins) return 'coins';
    if ((c.shards || 0) > r.shards) return 'shards';
    if ((c.fragments || 0) > r.fragments) return 'fragments';
    if ((c.mats && Object.keys(c.mats).some((k) => (r.mats[k] || 0) < c.mats[k]))) return 'mats';
    return null;
  }

  unlock(id) {
    const node = RESEARCH_BY_ID[id];
    if (!node) return { ok: false, reason: 'unknown' };
    if (this.nodes[id]) return { ok: false, reason: 'unlocked' };
    if (!this.prereqMet(node)) return { ok: false, reason: 'locked' };
    const reason = this.blockReason(node);
    if (reason) return { ok: false, reason };
    const g = this.game;
    const c = node.cost || {};
    if (c.coins) { g.coins = Math.max(0, g.coins - c.coins); if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards); }
    if (c.shards) { g.shards = Math.max(0, g.shards - c.shards); if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards); }
    if (c.fragments && g.relics) {
      g.relics.spent = (g.relics.spent || 0) + c.fragments;
      g.relics.save();
      if (g.ui && g.ui.setRelics) g.ui.setRelics(g.relics.snapshot());
      if (g.map && g.map.setRelics) g.map.setRelics(g.relics.snapshot());
    }
    for (const k of Object.keys(c.mats || {})) {
      g.materials[k] = Math.max(0, (g.materials[k] || 0) - c.mats[k]);
    }
    if (c.mats) saveBag(g.materials);
    this.nodes[id] = true;
    this.save();
    return { ok: true, id, left: this.resources() };
  }

  // fold every unlocked node into live multipliers
  mod() {
    const o = {
      fire: 1, fireRadius: 1, meteorRadius: 1, meteorDmg: 1,
      burnDur: 0, burnDps: 0, chain: 0, chainJump: 7,
      crit: 0, fireCd: 1, guard: 1, shield: 0, shieldCd: 14,
      updraft: 1, glideSpeed: 1, slideCd: 1, speed: 1,
    };
    let fire = 0, meteor = 0, fr = 0, mr = 0, md = 0, cd = 0, gu = 0, cr = 0;
    let up = 0, gl = 0, sl = 0, sp = 0;
    for (const n of RESEARCH_NODES) {
      if (!this.nodes[n.id]) continue;
      const m = n.mods || {};
      if (m.chain) o.chain = Math.max(o.chain, m.chain);
      if (m.chainJump) o.chainJump = Math.max(o.chainJump, m.chainJump);
      if (m.burnDur) { o.burnDur = Math.max(o.burnDur, m.burnDur); o.burnDps = Math.max(o.burnDps, m.burnDps || 5); }
      if (m.fire) fire += m.fire;
      if (m.fireRadius) fr += m.fireRadius;
      if (m.meteorRadius) mr += m.meteorRadius;
      if (m.meteorDmg) md += m.meteorDmg;
      if (m.fireCd) cd += m.fireCd;
      if (m.guard) gu += m.guard;
      if (m.crit) cr += m.crit;
      if (m.shield) { o.shield = Math.max(o.shield, m.shield); o.shieldCd = m.shieldCd || o.shieldCd; }
      if (m.updraft) up += m.updraft;
      if (m.glideSpeed) gl += m.glideSpeed;
      if (m.slideCd) sl += m.slideCd;
      if (m.speed) sp += m.speed;
    }
    o.fire = 1 + fire; o.fireRadius = 1 + fr; o.meteorRadius = 1 + mr; o.meteorDmg = 1 + md;
    o.fireCd = Math.max(0.5, 1 - cd); o.guard = Math.max(0.5, 1 - gu); o.crit = cr;
    o.updraft = 1 + up; o.glideSpeed = 1 + gl; o.slideCd = Math.max(0.4, 1 - sl); o.speed = 1 + sp;
    return o;
  }

  costText(cost, parts = {}) {
    const c = cost || {};
    const out = [];
    for (const k of Object.keys(c.mats || {})) {
      out.push(`${t(MAT_NAME[k] || `mat.${k}.name`)} ${parts.mats && parts.mats[k] !== undefined ? `${parts.mats[k]}/` : ''}${c.mats[k]}`);
    }
    if (c.shards) out.push(`${t('research.res.shards')} ${c.shards}`);
    if (c.fragments) out.push(`${t('research.res.fragments')} ${c.fragments}`);
    if (c.coins) out.push(`${t('research.res.coins')} ${c.coins}`);
    return out;
  }

  snapshot() {
    const res = this.resources();
    const list = RESEARCH_NODES.map((n) => {
      const st = this.stateOf(n);
      const reason = this.blockReason(n);
      return {
        id: n.id, branch: n.branch, icon: n.icon, order: n.order,
        nameKey: n.nameKey, descKey: n.descKey, effectKey: n.effectKey,
        name: t(n.nameKey), desc: t(n.descKey), effect: t(n.effectKey),
        prereq: n.prereq.map((p) => t(RESEARCH_BY_ID[p].nameKey)),
        state: st,
        affordable: st === 'available' && !reason,
        reason: reason || '',
        cost: this.costText(n.cost, { mats: res.mats }),
        mods: { ...n.mods },
      };
    });
    return {
      branches: RESEARCH_BRANCHES.map((b) => ({ id: b.id, name: t(b.nameKey), desc: t(b.descKey) })),
      nodes: list,
      unlocked: list.filter((n) => n.state === 'unlocked').length,
      total: list.length,
      resources: res,
    };
  }
}
