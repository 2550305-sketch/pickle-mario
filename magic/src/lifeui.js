// The DOM half of the life systems: the gothic cooking & alchemy card, the
// fishing bar and its bite/reel timing, the buff row under the vitals, and the
// extra journal pages (pantry, recipes, forage, fishing codex, research tree,
// daily board).
import { t } from './i18n.js';
import { RECIPES, RECIPE_BY_ID, FISH, FISH_ORDER } from './life.js';

const NEED_ORDER = (r) => Object.keys(r.need);

export class LifeUI {
  constructor(game) {
    this.game = game;
    this.life = game.life;
    this.cookOpen = false;
    this.station = null;
    this.cookNote = null;
    this._fishKey = '';
    this._tickT = 0;
    const $ = (id) => document.getElementById(id);
    this.el = {
      cookScreen: $('cookScreen'), cookCard: $('cookCard'), cookTitle: $('cookTitle'), cookSub: $('cookSub'),
      cookClose: $('cookClose'), cookPurse: $('cookPurse'), cookBody: $('cookBody'), cookHint: $('cookHint'),
      fishGame: $('fishGame'), fishCard: $('fishCard'), fgTitle: $('fgTitle'), fgSpot: $('fgSpot'),
      fgStage: $('fgStage'), fgMeter: $('fgMeter'), fgMeterFill: $('fgMeterFill'), fgBar: $('fgBar'),
      fgZone: $('fgZone'), fgPtr: $('fgPtr'), fgResult: $('fgResult'), fgBtns: $('fgBtns'), fgHint: $('fgHint'),
      buffRow: $('buffRow'),
    };
    this.bind();
    if (this.life) this.life.ui = this;
    // the journal delegates its life buttons here
    if (game.ui) {
      game.ui.lifePanels = () => this.materialsExtra();
      game.ui.onLifeAction = (act, id) => this.action(act, id);
    }
    this.refresh();
  }

  get isOpen() { return this.cookOpen; }

  bind() {
    const e = this.el;
    if (e.cookClose) e.cookClose.addEventListener('click', (ev) => { ev.stopPropagation(); this.closeCook(); });
    if (e.cookScreen) e.cookScreen.addEventListener('pointerdown', (ev) => { if (ev.target === e.cookScreen) this.closeCook(); });
    if (e.cookBody) e.cookBody.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-cook]');
      if (!b || b.disabled) return;
      ev.stopPropagation();
      const res = this.life.craft(b.dataset.cook);
      if (res.ok) this.cookNote = { text: t('life.cook.made', { name: t(`life.r.${res.id}.name`), n: res.left }), kind: 'good' };
      else if (res.reason === 'mats') this.cookNote = { text: t('life.cook.missing'), kind: 'bad' };
      this.renderCook();
    });
    // the fishing overlay: any tap or click pulls the line (buttons act first)
    if (e.fishGame) e.fishGame.addEventListener('pointerdown', (ev) => {
      const b = ev.target.closest('button[data-fishact]');
      if (b) {
        ev.stopPropagation();
        const act = b.dataset.fishact;
        if (act === 'again') { const sp = this.life.fishState.spot; this.life.beginFishing(sp); }
        else if (act === 'close') this.life.closeFishing();
        else this.life.fishingPress();
        return;
      }
      ev.preventDefault();
      this.life.fishingPress();
    });
    window.addEventListener('keydown', (ev) => {
      if (this.cookOpen) {
        if (ev.code === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); this.closeCook(); return; }
        if (ev.code === 'KeyJ' || ev.code === 'Tab') { ev.preventDefault(); ev.stopImmediatePropagation(); }
        return;
      }
      const fs = this.life && this.life.fishState;
      if (fs && fs.active) {
        if (ev.code === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); this.life.closeFishing(); return; }
        if (ev.code === 'KeyE' || ev.code === 'Space' || ev.code === 'Enter' || ev.code === 'NumpadEnter') {
          ev.preventDefault(); ev.stopImmediatePropagation();
          if (fs.phase === 'result') this.life.closeFishing();
          else this.life.fishingPress();
          return;
        }
        if (['KeyJ', 'Tab', 'KeyM', 'KeyG', 'KeyB', 'KeyT', 'KeyF', 'KeyQ', 'KeyC', 'KeyV'].includes(ev.code)) {
          ev.preventDefault(); ev.stopImmediatePropagation();
        }
      }
    }, true);
  }

  // ------------------------------------------------------------- cooking card
  openCook(station) {
    if (!station) return false;
    this.station = station;
    this.cookOpen = true;
    this.cookNote = null;
    if (this.el.cookScreen) this.el.cookScreen.classList.remove('hidden');
    document.body.classList.add('cooking');
    if (this.game.ui) this.game.ui.showPrompt(null);
    this.renderCook();
    return true;
  }

  closeCook() {
    if (!this.cookOpen) return;
    this.cookOpen = false;
    this.station = null;
    if (this.el.cookScreen) this.el.cookScreen.classList.add('hidden');
    document.body.classList.remove('cooking');
  }

  cookRow(r) {
    const L = this.life;
    const miss = L.missingFor(r);
    const ok = miss.length === 0;
    const owned = L.dishes[r.id] || 0;
    const needs = NEED_ORDER(r).map((k) => {
      const have = L.countNeed(k);
      const need = r.need[k];
      return `<span class="need ${have >= need ? 'ok' : 'no'}">${this.needLabel(k)} ${have}/${need}</span>`;
    }).join('');
    return `<button type="button" class="cookRow${ok ? '' : ' no'}" data-cook="${r.id}" ${ok ? '' : 'disabled'}>`
      + `<span class="ci">${r.icon}</span>`
      + `<span class="cmain"><b class="cn">${t(`life.r.${r.id}.name`)}${owned ? ` <i class="own">×${owned}</i>` : ''}</b>`
      + `<span class="ce">${t(`life.r.${r.id}.effect`)}</span>`
      + `<span class="cneed">${needs}</span></span>`
      + `<span class="cact">${ok ? t('life.cook.make') : t('life.cook.lack')}</span></button>`;
  }

  needLabel(key) {
    if (key === 'anyFish') return t('life.fish.any');
    if (key.startsWith('fish:')) return t(`life.fish.${key.slice(5)}.name`);
    if (['herb', 'mushroom', 'cabbage'].includes(key)) return t(`life.forage.${key}.name`);
    return t(`mat.${key}.name`);
  }

  renderCook() {
    const e = this.el;
    if (!e.cookBody || !this.station) return;
    const g = this.game;
    e.cookTitle.textContent = t(this.station.nameKey);
    if (e.cookSub) e.cookSub.textContent = t(this.station.subKey);
    if (e.cookPurse) e.cookPurse.textContent = t('life.cook.purse', { coins: g.coins, shards: g.shards || 0 });
    if (e.cookHint) e.cookHint.textContent = t('life.cook.hint');
    let html = '';
    if (this.cookNote) html += `<div class="cookNote ${this.cookNote.kind}">${this.cookNote.text}</div>`;
    html += `<div class="cookIntro">${t('life.cook.intro')}</div>`;
    const foods = RECIPES.filter((r) => r.kind === 'food');
    const elixirs = RECIPES.filter((r) => r.kind === 'elixir');
    html += `<div class="cookSec">${t('life.cook.food')}</div>`;
    for (const r of foods) html += this.cookRow(r);
    html += `<div class="cookSec">${t('life.cook.elixir')}</div>`;
    for (const r of elixirs) html += this.cookRow(r);
    e.cookBody.innerHTML = html;
  }

  // ----------------------------------------------------------- fishing overlay
  openFishing(spot) {
    this._fishKey = '';
    const e = this.el;
    if (e.fishGame) e.fishGame.classList.remove('hidden');
    document.body.classList.add('fishing');
    if (e.fgTitle) e.fgTitle.textContent = t('life.fish.ui.title');
    if (e.fgSpot) e.fgSpot.textContent = t(spot.nameKey);
    if (e.fgHint) e.fgHint.textContent = t('life.fish.ui.hint');
    this.updateFishingDom(true);
  }

  closeFishing() {
    if (this.el.fishGame) this.el.fishGame.classList.add('hidden');
    document.body.classList.remove('fishing');
    this._fishKey = '';
  }

  onFishResult(info) {
    // the result card is painted on the next tick; nothing to store beyond life
    void info;
    this._fishKey = '';
  }

  updateFishingDom(force = false) {
    const fs = this.life && this.life.fishState;
    const e = this.el;
    if (!fs || !fs.active || !e.fishGame) return;
    const phaseKey = `${fs.phase}:${fs.result || ''}`;
    const phaseChanged = force || phaseKey !== this._fishKey;
    if (phaseChanged) this._fishKey = phaseKey;
    // stage line
    if (e.fgStage) {
      let text = '';
      let cls = '';
      if (fs.phase === 'cast') { text = t('life.fish.ui.cast'); cls = ''; }
      else if (fs.phase === 'wait') { text = t('life.fish.ui.wait'); cls = 'wait'; }
      else if (fs.phase === 'bite') { text = t('life.fish.ui.bite'); cls = 'bite'; }
      else if (fs.phase === 'reel') { text = t('life.fish.ui.reel'); cls = 'reel'; }
      else if (fs.phase === 'result') { text = ''; cls = 'result'; }
      if (e.fgStage.textContent !== text) e.fgStage.textContent = text;
      e.fgStage.className = 'fgStage ' + cls;
    }
    const showMeter = fs.phase === 'bite';
    if (e.fgMeter) e.fgMeter.classList.toggle('hidden', !showMeter);
    if (showMeter && e.fgMeterFill) e.fgMeterFill.style.width = `${Math.max(0, 100 * (1 - fs.t / 1.65))}%`;
    const showBar = fs.phase === 'reel';
    if (e.fgBar) {
      e.fgBar.classList.toggle('hidden', !showBar);
      if (showBar) {
        const left = Math.max(0, fs.zoneC - fs.zoneW / 2);
        e.fgZone.style.left = `${left * 100}%`;
        e.fgZone.style.width = `${fs.zoneW * 100}%`;
        e.fgPtr.style.left = `${Math.max(0, Math.min(1, fs.pointer)) * 100}%`;
      }
    }
    // result card & buttons
    if (e.fgResult) {
      if (fs.phase === 'result') {
        e.fgResult.classList.remove('hidden');
        if (fs.result === 'catch' && fs.info) {
          const inf = fs.info;
          e.fgResult.innerHTML = `<div class="frCatch r-${inf.rarity}">`
            + `<span class="frRar">${inf.rarityLabel}</span>`
            + `<b class="frName">${inf.name}</b>`
            + `<span class="frLine">${t('life.fish.ui.size', { cm: inf.cm })} · ${t('life.fish.ui.price', { price: inf.price })}</span>`
            + (inf.bonusText ? `<span class="frBonus">${inf.bonusText}</span>` : '')
            + `<span class="frCount">${t('life.fish.ui.have', { n: inf.count })}</span></div>`;
        } else if (fs.info) {
          e.fgResult.innerHTML = `<div class="frMiss"><b>${t('life.fish.ui.miss')}</b><span>${fs.info.text || ''}</span></div>`;
        }
      } else {
        e.fgResult.classList.add('hidden');
        e.fgResult.innerHTML = '';
      }
    }
    if (phaseChanged && e.fgBtns) {
      if (fs.phase === 'result') {
        e.fgBtns.innerHTML = `<button type="button" class="fgBtn" data-fishact="again">${t('life.fish.ui.again')}</button>`
          + `<button type="button" class="fgBtn main" data-fishact="close">${t('life.fish.ui.close')}</button>`;
      } else if (fs.phase === 'bite') {
        e.fgBtns.innerHTML = `<button type="button" class="fgBtn main hot" data-fishact="pull">${t('life.fish.ui.pull')}</button>`;
      } else if (fs.phase === 'reel') {
        e.fgBtns.innerHTML = `<button type="button" class="fgBtn main" data-fishact="pull">${t('life.fish.ui.reelBtn')}</button>`;
      } else {
        e.fgBtns.innerHTML = `<button type="button" class="fgBtn dim" data-fishact="pull">${t('life.fish.ui.pull')}</button>`;
      }
    }
  }

  // ------------------------------------------------------------ buff row
  updateBuffs() {
    const row = this.el.buffRow;
    if (!row || !this.life) return;
    const list = this.life.activeBuffs();
    if (!list.length) {
      row.classList.add('hidden');
      row.innerHTML = '';
      return;
    }
    row.classList.remove('hidden');
    row.innerHTML = list.map((b) => `<span class="buffChip" title="${b.effect}"><b>${b.name}</b><i>${b.left}s</i></span>`).join('');
  }

  // ------------------------------------------------------- journal extras
  recipeCard(r) {
    const L = this.life;
    const needs = NEED_ORDER(r).map((k) => {
      const have = L.countNeed(k);
      const need = r.need[k];
      return `<span class="need ${have >= need ? 'ok' : 'no'}">${this.needLabel(k)} ${have}/${need}</span>`;
    }).join('');
    const owned = L.dishes[r.id] || 0;
    return `<div class="lifeRecipe${owned ? ' has' : ''}">`
      + `<div class="lrHead"><span class="ci">${r.icon}</span><b>${t(`life.r.${r.id}.name`)}</b>${owned ? `<i class="own">×${owned}</i>` : ''}</div>`
      + `<span class="ce">${t(`life.r.${r.id}.effect`)}</span>`
      + `<div class="cneed">${needs}</div></div>`;
  }

  materialsExtra() {
    const L = this.life;
    if (!L) return '';
    let html = '';
    // active buffs
    const buffs = L.activeBuffs();
    if (buffs.length) {
      html += `<div class="ch" style="margin-top:6px">${t('life.buff.title')}</div><div class="buffList">`;
      for (const b of buffs) html += `<span class="buffChip"><b>${b.name}</b><span>${b.effect}</span><i>${b.left}s</i></span>`;
      html += `</div>`;
    }
    // the pantry: what has been cooked and can be eaten now
    const owned = RECIPES.filter((r) => (L.dishes[r.id] || 0) > 0);
    html += `<div class="ch" style="margin-top:6px">${t('life.pantry.title')}</div>`;
    if (owned.length) {
      html += `<div class="pantryGrid">`;
      for (const r of owned) {
        html += `<div class="matCard big has pantryCard"><span class="ic">${r.icon}</span>`
          + `<span class="nm">${t(`life.r.${r.id}.name`)}</span><b class="ct">${L.dishes[r.id]}</b>`
          + `<span class="src">${t(`life.r.${r.id}.effect`)}</span>`
          + `<button type="button" class="qBtn use" data-lifeact="eat" data-lifeid="${r.id}">${r.kind === 'food' ? t('life.pantry.eat') : t('life.pantry.drink')}</button></div>`;
      }
      html += `</div>`;
    } else {
      html += `<div class="lifeEmpty">${t('life.pantry.empty')}</div>`;
    }
    html += `<div class="lifeNote">${t('life.pantry.note')}</div>`;
    // forage bag
    html += `<div class="ch" style="margin-top:6px">${t('life.forage.title')}</div><div class="matGrid">`;
    for (const k of ['herb', 'mushroom', 'cabbage']) {
      const n = L.forage[k] || 0;
      html += `<div class="matCard${n > 0 ? ' has' : ''}"><span class="ic">${t(`life.forage.${k}.icon`)}</span>`
        + `<span class="nm">${t(`life.forage.${k}.name`)}</span><b class="ct">${n}</b>`
        + `<span class="src">${t(`life.forage.${k}.src`)}</span></div>`;
    }
    html += `<div class="matCard${L.treasure > 0 ? ' has' : ''}"><span class="ic">🏺</span><span class="nm">${t('life.treasure.name')}</span>`
      + `<b class="ct">${L.treasure || 0}</b><span class="src">${t('life.treasure.src')}</span></div></div>`;
    // fish codex
    const caughtSpecies = FISH_ORDER.filter((id) => (L.fish[id] || 0) > 0 || (L.codex[id] && L.codex[id].count > 0)).length;
    html += `<div class="ch" style="margin-top:6px">${t('life.codex.title')} <span class="codexCount">${t('life.codex.count', { n: caughtSpecies, total: FISH_ORDER.length })}</span></div>`;
    html += `<div class="codexGrid">`;
    for (const id of FISH_ORDER) {
      const def = FISH[id];
      const c = L.codex[id];
      const have = L.fish[id] || 0;
      const known = !!(c && c.count);
      html += `<div class="codexCard r-${def.rarity}${known ? ' known' : ''}">`
        + `<span class="rar">${t(`life.rarity.${def.rarity}`)}</span>`
        + `<b class="fn">${known ? t(`life.fish.${id}.name`) : t('life.fish.unknown')}</b>`
        + `<span class="fl">${known ? t('life.codex.best', { cm: c.best }) : '—'} · ${t('life.fish.priceTag', { price: def.price })}</span>`
        + `<span class="fc">${t('life.codex.bag', { n: have })}${known ? ` · ${t('life.codex.times', { n: c.count })}` : ''}</span>`
        + (have > 0 ? `<button type="button" class="qBtn sell" data-lifeact="sellfish" data-lifeid="${id}">${t('life.fish.sell', { price: def.price })}</button>` : '')
        + `</div>`;
    }
    html += `</div>`;
    // spot record
    html += `<div class="ch" style="margin-top:6px">${t('life.spot.title')}</div><div class="spotList">`;
    for (const sp of L.spotsList) {
      const rec = L.spots[sp.id];
      html += `<div class="spotRow"><b>${t(sp.nameKey)}</b><span>${rec ? t('life.spot.record', { n: rec.catches, cm: rec.best }) : t('life.spot.none')}</span></div>`;
    }
    html += `</div>`;
    // recipes preview
    html += `<div class="ch" style="margin-top:6px">${t('life.recipe.title')}</div>`;
    html += `<div class="ch sub2">${t('life.cook.food')}</div><div class="lifeRecipeGrid">`;
    for (const r of RECIPES.filter((x) => x.kind === 'food')) html += this.recipeCard(r);
    html += `</div><div class="ch sub2">${t('life.cook.elixir')}</div><div class="lifeRecipeGrid">`;
    for (const r of RECIPES.filter((x) => x.kind === 'elixir')) html += this.recipeCard(r);
    html += `</div><div class="lifeNote">${t('life.recipe.note')}</div>`;
    return html;
  }

  // ------------------------------------------------------------- journal acts
  action(act, id) {
    const L = this.life;
    if (!L) return null;
    if (act === 'eat') {
      const r = L.useDish(id);
      if (r.ok) {
        const name = t(`life.r.${id}.name`);
        if (this.game.ui && r.healed >= 0) {
          // the toast is already up from useDish; keep the note in the cook card too
          this.cookNote = { text: t('life.cook.made', { name, n: r.left }), kind: 'good' };
        }
      }
      return r;
    }
    if (act === 'sellfish') {
      const res = L.sellFish(id, 1);
      if (res.ok) {
        if (this.game.ui) this.game.ui.showToast(t(`life.fish.${id}.name`), t('life.fish.sellToast', { name: t(`life.fish.${id}.name`), price: res.coins }), 2600);
      }
      L.refreshAll();
      return res;
    }
    return null;
  }

  // ------------------------------------------------------------------ frame
  tick(dt) {
    this._tickT -= dt;
    if (this._tickT > 0) return;
    this._tickT = 0.22;
    this.updateBuffs();
    const fs = this.life && this.life.fishState;
    if (fs && fs.active) this.updateFishingDom();
  }

  refresh() {
    const L = this.life;
    if (!L) return;
    if (this.game.ui) {
      if (this.game.ui.setResearch) this.game.ui.setResearch(L.research.snapshot());
      if (this.game.ui.setDaily) this.game.ui.setDaily(L.daily.view());
    }
    this.updateBuffs();
    if (this.cookOpen) this.renderCook();
  }

  applyLocale() {
    if (this.cookOpen) this.renderCook();
    const fs = this.life && this.life.fishState;
    if (fs && fs.active) {
      if (this.el.fgTitle) this.el.fgTitle.textContent = t('life.fish.ui.title');
      if (this.el.fgSpot && fs.spot) this.el.fgSpot.textContent = t(fs.spot.nameKey);
      if (this.el.fgHint) this.el.fgHint.textContent = t('life.fish.ui.hint');
      this._fishKey = '';
      this.updateFishingDom(true);
    }
    this.updateBuffs();
  }
}

export { RECIPE_BY_ID };
