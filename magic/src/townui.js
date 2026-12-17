// The shop and inn counters: one gothic card that shows what a keeper sells,
// what the mage carries, and what a night costs. It reads the same dictionary as
// the rest of the game, so every line turns with the language, and it never
// blocks the touch buttons of a phone (it sits above the HUD and closes on ESC).
import { t } from './i18n.js';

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
    else this.renderInn();
  }

  renderShop() {
    const g = this.game;
    const e = this.el;
    const npc = this.npc;
    const shop = npc.shop;
    if (!shop) return;
    e.body.appendChild(this.noteLine(t(`marker.${npc.key}.line`), 'line'));
    // the stock: potions, a charm, and what it does
    e.body.appendChild(this.section('shop.section.buy'));
    for (const item of shop.buy) {
      const maxed = item.kind === 'maxhp' && (g.towns ? g.towns.save.ward : 0) >= item.max;
      const full = item.kind !== 'maxhp' && g.hp >= g.hpMax;
      const poor = g.coins < item.price;
      const note = t(item.descKey) + (maxed ? ' · ' + t('shop.maxed') : full ? ' · ' + t('shop.full') : '');
      e.body.appendChild(this.row(t(item.nameKey), note, () => this.buy(item), {
        disabled: maxed || full || poor,
        dim: poor && !(maxed || full),
        action: t('shop.buyPrice', { price: item.price }),
      }));
    }
    // what the mage carries: the same stock list the builders will use (M3)
    e.body.appendChild(this.section('shop.section.mats'));
    const mats = g.materials || {};
    const matLine = document.createElement('div');
    matLine.className = 'tMats';
    matLine.textContent = ['iron', 'frost', 'sun', 'crystal']
      .map((k) => `${t(k === 'iron' ? 'mountain.ore.iron' : k === 'frost' ? 'mountain.ore.frost' : k === 'sun' ? 'desert.crystal.name' : 'cave.crystal.name')} ${mats[k] || 0}`)
      .join(' · ');
    e.body.appendChild(matLine);
    e.body.appendChild(this.section('shop.section.sell'));
    for (const entry of shop.sell) {
      const have = mats[entry.mat] || 0;
      e.body.appendChild(this.row(t(entry.nameKey), t('shop.have', { n: have }), () => this.sell(entry), {
        disabled: have <= 0,
        dim: have <= 0,
        action: t('shop.sellPrice', { price: entry.price }),
      }));
    }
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
