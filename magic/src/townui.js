// The counters of the towns: one gothic card shows what a keeper sells, what
// the workshop can make of the mage's own materials, what the chapel blesses,
// and what a night at the inn costs. It reads the same dictionary as the rest of
// the game, so every line turns with the language, and it never blocks the touch
// buttons of a phone (it sits above the HUD and closes on ESC).
import { t } from './i18n.js';
import { FISH, FISH_ORDER } from './life.js';

const MAT_KEYS = {
  wood: 'trade.mat.wood', stone: 'trade.mat.stone', mana: 'trade.mat.mana',
  iron: 'trade.mat.iron', frost: 'trade.mat.frost', sun: 'trade.mat.sun',
  crystal: 'trade.mat.crystal',
};
const MAT_ORDER = ['wood', 'stone', 'mana', 'iron', 'frost', 'sun', 'crystal'];

export class TownUI {
  constructor(game) {
    this.game = game;
    this.open_ = false;
    this.mode = null;
    this.npc = null;
    this.note = null;
    this.el = {
      screen: document.getElementById('townScreen'),
      card: document.getElementById('townCard'),
      title: document.getElementById('townTitle'),
      sub: document.getElementById('townSub'),
      purse: document.getElementById('townPurse'),
      body: document.getElementById('townBody'),
      close: document.getElementById('townClose'),
      hint: document.getElementById('townHint'),
    };
    if (this.el.close) this.el.close.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    if (this.el.screen) {
      this.el.screen.addEventListener('pointerdown', (e) => {
        if (e.target === this.el.screen) this.close();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (!this.open_) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
    this.applyLocale();
  }

  get isOpen() { return this.open_; }

  applyLocale() {
    if (this.el.hint) this.el.hint.textContent = t('town.ui.hint');
    if (this.open_) this.render();
  }

  openShop(npc) {
    this.npc = npc;
    this.mode = 'shop';
    this.note = null;
    this.show();
  }

  openInn(npc) {
    this.npc = npc;
    this.mode = 'inn';
    this.note = null;
    this.show();
  }

  openCraft(npc) {
    this.npc = npc;
    this.mode = 'craft';
    this.note = null;
    this.show();
  }

  openBless(npc) {
    this.npc = npc;
    this.mode = 'bless';
    this.note = null;
    this.show();
  }

  show() {
    this.open_ = true;
    this.el.screen.classList.remove('hidden');
    document.body.classList.add('trading');
    this.render();
  }

  close() {
    if (!this.open_) return;
    this.open_ = false;
    this.el.screen.classList.add('hidden');
    document.body.classList.remove('trading');
    this.npc = null;
    this.mode = null;
    if (this.game && this.game.ui) this.game.ui.showPrompt(null);
  }

  row(label, note, action, opts = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tRow' + (opts.dim ? ' dim' : '') + (opts.gold ? ' gold' : '');
    if (opts.disabled) b.disabled = true;
    const l = document.createElement('b');
    l.textContent = label;
    b.appendChild(l);
    if (note) {
      const s = document.createElement('span');
      s.textContent = note;
      b.appendChild(s);
    }
    if (action) {
      const a = document.createElement('i');
      a.textContent = opts.action || t('shop.buy');
      b.appendChild(a);
      b.addEventListener('click', (e) => { e.stopPropagation(); action(); });
    }
    return b;
  }

  section(key) {
    const d = document.createElement('div');
    d.className = 'tSec';
    d.textContent = t(key);
    return d;
  }

  noteLine(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'tNote ' + kind;
    d.textContent = text;
    return d;
  }

  render() {
    if (!this.open_ || !this.npc) return;
    const g = this.game;
    const e = this.el;
    const npc = this.npc;
    e.title.textContent = t(`marker.${npc.key}.name`);
    e.sub.textContent = t(`marker.${npc.key}.sub`);
    e.purse.textContent = t('shop.purse', { coins: g.coins, shards: g.shards });
    e.body.innerHTML = '';
    if (this.note) e.body.appendChild(this.noteLine(this.note.text, this.note.kind));

    if (this.mode === 'shop') this.renderShop();
    else if (this.mode === 'craft') this.renderCraft();
    else if (this.mode === 'bless') this.renderBless();
    else this.renderInn();
  }

  // what the mage carries, in the order the bag lists it
  bagLine() {
    const g = this.game;
    const mats = g.materials || {};
    const line = document.createElement('div');
    line.className = 'tMats';
    line.textContent = MAT_ORDER
      .map((k) => `${t(MAT_KEYS[k])} ${mats[k] || 0}`)
      .join(' · ');
    return line;
  }

  renderShop() {
    const g = this.game;
    const e = this.el;
    const npc = this.npc;
    const shop = npc.shop;
    if (!shop) return;
    e.body.appendChild(this.noteLine(t(`marker.${npc.key}.line`), 'line'));
    // the stock: potions, a draught of this land, a charm and what each does
    e.body.appendChild(this.section('shop.section.buy'));
    for (const item of shop.buy) {
      const allow = g.towns ? g.towns.shop.allows(item, g) : true;
      const poor = g.coins < item.price;
      let note = t(item.descKey);
      if (!allow) note += ' · ' + t(item.kind === 'maxhp' ? 'shop.maxed' : item.kind === 'item' ? 'shop.owned' : 'shop.full');
      e.body.appendChild(this.row(t(item.nameKey), note, () => this.buy(item), {
        disabled: !allow || poor,
        dim: poor && allow,
        action: t('shop.buyPrice', { price: item.price }),
      }));
    }
    // what the mage carries, and what this counter pays for it
    e.body.appendChild(this.section('shop.section.mats'));
    e.body.appendChild(this.bagLine());
    e.body.appendChild(this.section('shop.section.sell'));
    for (const entry of shop.sell) {
      const have = (g.materials || {})[entry.mat] || 0;
      const best = entry.price >= 6 && shop.sell.length
        ? ' · ' + t('shop.goodPrice') : '';
      e.body.appendChild(this.row(t(entry.nameKey), t('shop.have', { n: have }) + best, () => this.sell(entry), {
        disabled: have <= 0,
        dim: have <= 0,
        action: t('shop.sellPrice', { price: entry.price }),
      }));
    }
    // M5 · the catch of the lake is bought at this counter too
    if (g.life) {
      const rows = FISH_ORDER.filter((id) => (g.life.fish[id] || 0) > 0);
      if (rows.length) {
        e.body.appendChild(this.section('shop.section.fish'));
        for (const id of rows) {
          const def = FISH[id];
          const n = g.life.fish[id] || 0;
          e.body.appendChild(this.row(t(`life.fish.${id}.name`), t('shop.have', { n }), () => {
            const res = g.life.sellFish(id, 1);
            if (!res.ok) return;
            this.note = { text: t('life.fish.sellToast', { name: t(`life.fish.${id}.name`), price: res.coins }), kind: 'good' };
            if (g.ui) g.ui.showToast(t(`life.fish.${id}.name`), t('life.fish.sellToast', { name: t(`life.fish.${id}.name`), price: res.coins }), 2400);
            if (g.refreshBag) g.refreshBag();
            this.render();
          }, { action: t('shop.sellPrice', { price: def.price }) }));
        }
      }
    }
    // M4 · the herbalist herself: her trust, a gift and the road together
    if (npc.key === 'charcoalShop' && g.companions) {
      const cp = g.companions.dialogueState('chorong');
      e.body.appendChild(this.section('companion.shop.section'));
      const row = this.row(t('companion.shop.talk'),
        t('companion.shop.talkNote', { trust: cp.trust, tier: t(`companion.tier.${cp.tier}`) }),
        () => {
          this.close();
          if (g.startCompanionTalk) g.startCompanionTalk('chorong');
        }, { action: t('companion.shop.talkAction') });
      row.dataset.compTalk = 'chorong';
      e.body.appendChild(row);
    }
  }

  renderCraft() {
    const g = this.game;
    const e = this.el;
    const npc = this.npc;
    const mats = g.materials || {};
    e.body.appendChild(this.noteLine(t(`marker.${npc.key}.line`), 'line'));
    e.body.appendChild(this.section('craft.section'));
    const list = g.towns ? g.towns.craft.list(npc.craft) : [];
    for (const r of list) {
      const st = g.towns ? g.towns.craft.state(r, g) : {};
      const need = Object.keys(r.mats || {})
        .map((k) => `${t(MAT_KEYS[k])} ${r.mats[k]}`)
        .join(' · ');
      const shard = r.shards ? ' · ' + t('craft.shards', { n: r.shards }) : '';
      const coin = r.cost ? ' · ' + t('craft.coins', { n: r.cost }) : '';
      let note = t(r.descKey) + (need ? ' — ' + need + shard + coin : '');
      const blocked = st.owned || !st.canMats || !st.canShards || !st.canCoins;
      if (st.owned) note = t('craft.owned') + ' · ' + t(r.descKey);
      e.body.appendChild(this.row(t(r.nameKey), note, () => this.make(r), {
        disabled: blocked,
        dim: blocked,
        gold: !!r.legend,
        action: st.owned ? t('craft.ownedShort') : t('craft.make'),
      }));
    }
    e.body.appendChild(this.section('craft.bag'));
    e.body.appendChild(this.bagLine());
    void mats;
  }

  renderBless() {
    const e = this.el;
    const g = this.game;
    const npc = this.npc;
    const town = npc.bless;
    const st = g.towns ? g.towns.bless.state(town) : null;
    e.body.appendChild(this.noteLine(t(`marker.${npc.key}.line`), 'line'));
    if (st && st.active) {
      e.body.appendChild(this.noteLine(t('bless.active', {
        name: t(town === 'willow' ? 'bless.tide.name' : 'bless.dawn.name'),
        n: st.left,
      }), 'good'));
    }
    e.body.appendChild(this.section('bless.section'));
    e.body.appendChild(this.row(
      t(town === 'willow' ? 'bless.tide.name' : 'bless.dawn.name'),
      t(town === 'willow' ? 'bless.tide.line' : 'bless.dawn.line'),
      () => this.pray(true),
      {
        disabled: g.coins < (st ? st.cost : 20),
        dim: g.coins < (st ? st.cost : 20),
        gold: true,
        action: t('bless.donateAction', { price: st ? st.cost : 20 }),
      },
    ));
    e.body.appendChild(this.row(t('bless.free'), t('bless.freeNote'), () => this.pray(false), {
      action: t('bless.freeAction'),
    }));
    e.body.appendChild(this.row(t('bless.talk'), t('bless.talkNote'), () => {
      const n = this.npc;
      this.close();
      if (g.startFolkTalk) g.startFolkTalk(n);
    }, { action: t('bless.talkAction') }));
    e.body.appendChild(this.row(t('inn.leave'), '', () => this.close(), { action: t('ui.close'), dim: true }));
  }

  renderInn() {
    const e = this.el;
    const g = this.game;
    const npc = this.npc;
    const inn = npc.inn || { room: 10, yard: 30 };
    e.body.appendChild(this.noteLine(t(`marker.${npc.key}.line`), 'line'));
    e.body.appendChild(this.section('inn.section'));
    e.body.appendChild(this.row(t('inn.room'), t('inn.roomNote', { price: inn.room }), () => this.rest('room'), {
      disabled: g.coins < inn.room,
      dim: g.coins < inn.room,
      action: t('inn.roomAction', { price: inn.room }),
      gold: true,
    }));
    e.body.appendChild(this.row(t('inn.yard'), t('inn.yardNote'), () => this.rest('yard'), {
      disabled: g.hp >= g.hpMax,
      dim: g.hp >= g.hpMax,
      action: t('inn.yardAction'),
    }));
    e.body.appendChild(this.row(t('inn.talk'), t('inn.talkNote'), () => {
      const n = this.npc;
      this.close();
      if (g.startFolkTalk) g.startFolkTalk(n);
    }, { action: t('inn.talkAction') }));
    e.body.appendChild(this.row(t('inn.leave'), '', () => this.close(), { action: t('ui.close'), dim: true }));
  }

  buy(item) {
    const g = this.game;
    if (!g.towns) return;
    const r = g.towns.shop.buyItem(item, g);
    if (!r.ok) {
      this.note = {
        text: r.reason === 'coins' ? t('shop.noCoins')
          : r.reason === 'full' ? t('shop.full')
            : r.reason === 'owned' ? t('shop.owned')
              : r.reason === 'max' ? t('shop.maxed') : t('shop.noCoins'),
        kind: 'bad',
      };
      this.render();
      return;
    }
    const extra = item.kind === 'maxhp' ? ' · ' + t('shop.wardUp', { n: item.amount }) : '';
    this.note = { text: t('shop.bought', { name: t(item.nameKey), price: item.price }) + extra, kind: 'good' };
    if (g.ui) g.ui.showToast(t(item.nameKey), t('shop.bought', { name: t(item.nameKey), price: item.price }) + extra, 3000);
    this.render();
  }

  sell(entry) {
    const g = this.game;
    if (!g.towns) return;
    const r = g.towns.shop.sellMat(entry, g);
    if (!r.ok) {
      this.note = { text: t('shop.noneToSell'), kind: 'bad' };
      this.render();
      return;
    }
    this.note = { text: t('shop.sold', { name: t(entry.nameKey), price: entry.got }), kind: 'good' };
    if (g.ui) g.ui.showToast(t(entry.nameKey), t('shop.sold', { name: t(entry.nameKey), price: entry.got }), 2600);
    // the bag on disk follows the counter
    if (g.refreshBag) g.refreshBag();
    this.render();
  }

  make(recipe) {
    const g = this.game;
    if (!g.towns) return;
    const r = g.towns.craft.make(recipe.id, g);
    if (!r.ok) {
      this.note = {
        text: r.reason === 'mats' ? t('craft.noMats')
          : r.reason === 'coins' ? t('shop.noCoins')
            : r.reason === 'shards' ? t('craft.noShards')
              : r.reason === 'owned' ? t('craft.owned') : t('craft.noMats'),
        kind: 'bad',
      };
      this.render();
      return;
    }
    this.note = { text: t('craft.made', { name: t(recipe.nameKey) }), kind: 'good' };
    if (g.ui) g.ui.showToast(t(recipe.nameKey), t('craft.madeSub'), 3200);
    if (g.refreshBag) g.refreshBag();
    this.render();
  }

  pray(donate) {
    const g = this.game;
    if (!g.towns) return;
    const town = this.npc.bless;
    const r = g.towns.bless.give(town, { donate }, g);
    if (!r.ok) {
      this.note = { text: r.reason === 'coins' ? t('shop.noCoins') : t('bless.failed'), kind: 'bad' };
      this.render();
      return;
    }
    const name = t(town === 'willow' ? 'bless.tide.name' : 'bless.dawn.name');
    this.note = { text: t('bless.given', { name, n: r.left }), kind: 'good' };
    if (g.ui) g.ui.showToast(name, t('bless.given', { name, n: r.left }), 3600);
    this.render();
  }

  rest(kind) {
    const g = this.game;
    if (!g.towns) return;
    const r = g.towns.inn.rest(kind, g);
    if (!r.ok) {
      this.note = {
        text: r.reason === 'coins' ? t('shop.noCoins') : r.reason === 'full' ? t('shop.full') : t('inn.busy'),
        kind: 'bad',
      };
      this.render();
      return;
    }
    this.close();
    if (kind === 'yard') {
      if (g.ui) g.ui.showToast(t('inn.yard'), t('inn.rested', { n: r.healed }), 3200);
    }
  }
}
