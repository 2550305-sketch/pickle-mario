// The homestead's gothic card: the list of buildings the keeper can raise on
// the glowing estate ground (B key · touch "건설"), the placement bar (rotate,
// place, cancel) and the bench/forge counters that turn materials into small
// pieces of gear. Three tongues, same dictionary as the rest of the game.
import { t, onLocale } from './i18n.js';
import { BUILD_ORDER, BUILD_TYPES, STATION_RECIPES, ESTATE } from './buildings.js';

const MAT_KEYS = {
  wood: 'mat.wood.name', stone: 'mat.stone.name', mana: 'mat.mana.name',
  iron: 'mat.iron.name', crystal: 'mat.crystal.name',
};

export class BuildUI {
  constructor(game) {
    this.game = game;
    this.open_ = false;
    this.mode = null;        // 'menu' | 'bench' | 'forge'
    this.building = null;
    this.note = null;
    this.el = {
      screen: document.getElementById('buildScreen'),
      card: document.getElementById('buildCard'),
      title: document.getElementById('buildTitle'),
      sub: document.getElementById('buildSub'),
      purse: document.getElementById('buildPurse'),
      body: document.getElementById('buildBody'),
      close: document.getElementById('buildClose'),
      hint: document.getElementById('buildHint'),
      placeBar: document.getElementById('placeBar'),
      pbName: document.getElementById('pbName'),
      pbNote: document.getElementById('pbNote'),
      pbRotate: document.getElementById('pbRotate'),
      pbConfirm: document.getElementById('pbConfirm'),
      pbCancel: document.getElementById('pbCancel'),
      btnBuild: document.getElementById('btnBuild'),
    };
    const e = this.el;
    if (e.close) e.close.addEventListener('click', (ev) => { ev.stopPropagation(); this.close(); });
    if (e.screen) {
      e.screen.addEventListener('pointerdown', (ev) => { if (ev.target === e.screen) this.close(); });
    }
    if (e.btnBuild) {
      // the tap's own click opens the card (opening on pointerdown would put a
      // row under the lifting finger and pick it by accident)
      e.btnBuild.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (this.open_) this.close(); else this.openMenu();
      });
    }
    if (e.pbRotate) e.pbRotate.addEventListener('click', (ev) => { ev.stopPropagation(); if (this.game.buildings) this.game.buildings.rotatePreview(1); });
    if (e.pbConfirm) e.pbConfirm.addEventListener('click', (ev) => { ev.stopPropagation(); this.confirmPlace(); });
    if (e.pbCancel) e.pbCancel.addEventListener('click', (ev) => { ev.stopPropagation(); this.cancelPlace(); });
    window.addEventListener('keydown', (ev) => this.onKey(ev), true);
    onLocale(() => this.applyLocale());
    this.applyLocale();
  }

  get isOpen() { return this.open_; }
  get placing() { return !!(this.game.buildings && this.game.buildings.placing); }

  canOpen() {
    const g = this.game;
    if (!g || !g.started || !g.buildings) return false;
    if (g.cinematic && g.cinematic.active) return false;
    if (g.cinematicLock) return false;
    if (g.playerDown) return false;
    if (g.ui.dialogOpen || g.ui.questsOpen || g.ui.settingsOpen || g.ui.heroOpen) return false;
    if (g.map && g.map.isOpen) return false;
    if (g.townui && g.townui.isOpen) return false;
    return true;
  }

  onKey(ev) {
    const target = ev.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    const g = this.game;
    if (this.placing) {
      if (ev.code === 'KeyZ') { ev.preventDefault(); ev.stopImmediatePropagation(); g.buildings.rotatePreview(-1); return; }
      if (ev.code === 'KeyX') { ev.preventDefault(); ev.stopImmediatePropagation(); g.buildings.rotatePreview(1); return; }
      if (ev.code === 'Enter' || ev.code === 'NumpadEnter' || ev.code === 'KeyE') {
        ev.preventDefault(); ev.stopImmediatePropagation();
        if (!ev.repeat) this.confirmPlace();
        return;
      }
      if (ev.code === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); this.cancelPlace(); return; }
      return;
    }
    if (this.open_) {
      if (ev.code === 'Escape' || ev.code === 'KeyB') {
        ev.preventDefault(); ev.stopImmediatePropagation(); this.close();
      }
      return;
    }
    if (ev.code === 'KeyB' && !ev.repeat && this.canOpen()) {
      ev.preventDefault(); ev.stopImmediatePropagation(); this.openMenu();
    }
  }

  // ---------------------------------------------------------------- open/close
  toggleMenu() { if (this.open_) this.close(); else this.openMenu(); }

  openMenu() {
    if (this.open_ && this.mode === 'menu') { this.close(); return true; }
    if (!this.canOpen()) return false;
    this.mode = 'menu';
    this.building = null;
    this.note = null;
    this.show();
    return true;
  }

  openStation(type, rec) {
    if (type !== 'bench' && type !== 'forge') return false;
    this.mode = type;
    this.building = rec || null;
    this.note = null;
    this.show();
    return true;
  }

  // the estate ledger: what stands on the plot, what it does for the keeper,
  // which rank the estate has risen to, and who is visiting right now
  openEstate() {
    if (!this.canOpen()) return false;
    this.mode = 'estate';
    this.building = null;
    this.note = null;
    this.show();
    return true;
  }

  show() {
    this.open_ = true;
    this.el.screen.classList.remove('hidden');
    document.body.classList.add('building');
    this.render();
  }

  close() {
    if (!this.open_) return;
    this.open_ = false;
    this.el.screen.classList.add('hidden');
    document.body.classList.remove('building');
    this.note = null;
    if (this.game && this.game.ui) this.game.ui.showPrompt(null);
  }

  // ---------------------------------------------------------------- labels
  applyLocale() {
    const e = this.el;
    if (e.hint) e.hint.textContent = t('town.ui.hint');
    if (e.pbRotate) { const b = e.pbRotate.querySelector('b'); if (b) b.textContent = t('build.rotate'); }
    if (e.pbConfirm) { const b = e.pbConfirm.querySelector('b'); if (b) b.textContent = t('build.confirm'); }
    if (e.pbCancel) { const b = e.pbCancel.querySelector('b'); if (b) b.textContent = t('build.cancel'); }
    if (this.open_) this.render();
    if (this.placing && this.game.buildings) this.updatePlaceBar(this.game.buildings.placing);
  }

  // ---------------------------------------------------------------- the card
  bagLine() {
    const mats = (this.game && this.game.materials) || {};
    const line = document.createElement('div');
    line.className = 'tMats';
    line.textContent = Object.keys(MAT_KEYS).map((k) => `${t(MAT_KEYS[k])} ${Math.max(0, Math.floor(Number(mats[k]) || 0))}`).join(' · ');
    return line;
  }

  noteLine(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'tNote ' + kind;
    d.textContent = text;
    return d;
  }

  section(key) {
    const d = document.createElement('div');
    d.className = 'tSec';
    d.textContent = t(key);
    return d;
  }

  costSpans(states) {
    const wrap = document.createElement('div');
    wrap.className = 'cost';
    for (const c of states) {
      const s = document.createElement('span');
      s.className = c.ok ? 'ok' : 'no';
      s.textContent = `${t(MAT_KEYS[c.mat] || 'mat.wood.name')} ${c.have}/${c.need}`;
      wrap.appendChild(s);
    }
    return wrap;
  }

  render() {
    if (!this.open_) return;
    const e = this.el;
    const g = this.game;
    const b = g.buildings;
    if (!b) return;
    e.body.innerHTML = '';
    if (this.mode === 'menu') this.renderMenu();
    else if (this.mode === 'estate') this.renderEstate();
    else this.renderStation();
    void e;
  }

  renderMenu() {
    const e = this.el;
    const g = this.game;
    const b = g.buildings;
    e.title.textContent = t('build.title');
    e.sub.textContent = t('build.sub', { n: b.countBuilt ? b.recs.filter((r) => r.built).length : 0 });
    e.purse.textContent = '';
    e.purse.appendChild(this.bagLine());
    if (this.note) e.body.appendChild(this.noteLine(this.note.text, this.note.kind));
    const p = g.player ? g.player.pos : null;
    const inside = p ? Math.hypot(p.x - ESTATE.x, p.z - ESTATE.z) <= ESTATE.r : false;
    if (!inside) e.body.appendChild(this.noteLine(t('build.outsideNote'), 'bad'));
    // the ledger is always in reach from the card: the estate's rank, what it
    // gives him and who is standing in its yard
    {
      const rank = b.estateRank ? b.estateRank() : { level: 0, name: '' };
      const led = document.createElement('button');
      led.type = 'button';
      led.className = 'bRow eLedgerRow';
      led.dataset.act = 'ledger';
      const ic = document.createElement('div');
      ic.className = 'ic';
      ic.textContent = '❖';
      const main = document.createElement('div');
      main.className = 'bMain';
      const nm = document.createElement('b');
      nm.className = 'nm';
      nm.textContent = `${t('estate.ledger.name')} · ${rank.name}`;
      const ds = document.createElement('span');
      ds.className = 'ds';
      ds.textContent = t('estate.ledger.sub');
      main.appendChild(nm); main.appendChild(ds);
      const act = document.createElement('i');
      act.className = 'act';
      act.textContent = t('estate.ledger.open');
      led.append(ic, main, act);
      led.addEventListener('click', (ev) => { ev.stopPropagation(); this.openEstate(); });
      e.body.appendChild(led);
    }
    e.body.appendChild(this.section('build.section.build'));
    for (const type of BUILD_ORDER) {
      const def = BUILD_TYPES[type];
      const cost = b.costState(type);
      const afford = cost.every((c) => c.ok);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'bRow' + (afford ? '' : ' dim');
      row.dataset.type = type;
      if (!afford) row.disabled = true;
      const ic = document.createElement('div');
      ic.className = 'ic';
      ic.textContent = def.icon;
      row.appendChild(ic);
      const main = document.createElement('div');
      main.className = 'bMain';
      const nm = document.createElement('b');
      nm.className = 'nm';
      nm.textContent = t(`build.${type}.name`);
      main.appendChild(nm);
      const ds = document.createElement('span');
      ds.className = 'ds';
      ds.textContent = t(`build.${type}.sub`);
      main.appendChild(ds);
      row.appendChild(main);
      const act = document.createElement('i');
      act.className = 'act';
      const built = b.countBuilt(type);
      act.textContent = (built > 0 ? `×${built} · ` : '') + t(afford ? 'build.action.place' : 'build.action.lack');
      row.appendChild(act);
      main.appendChild(this.costSpans(cost));
      row.addEventListener('click', (ev) => { ev.stopPropagation(); this.pick(type); });
      e.body.appendChild(row);
    }
    e.body.appendChild(this.section('build.section.raised'));
    const raised = BUILD_ORDER.filter((type) => b.countBuilt(type) > 0);
    if (!raised.length) {
      e.body.appendChild(this.noteLine(t('build.raised.none'), 'line'));
    } else {
      const list = document.createElement('div');
      list.className = 'bList';
      list.textContent = raised.map((type) => `${BUILD_TYPES[type].icon} ${t(`build.${type}.name`)} × ${b.countBuilt(type)}`).join('  ·  ');
      e.body.appendChild(list);
    }
  }

  // ---------------------------------------------------------------- the estate ledger
  // The keeper's own record of the homestead: the rank it has risen to, every
  // building standing on the plot, the whole of what the estate does for his
  // numbers, and the guests who are on the ground right now. One glance, in the
  // same gothic card and the same three tongues as the build menu.
  renderEstate() {
    const e = this.el;
    const g = this.game;
    const b = g.buildings;
    const rank = b.estateRank();
    const built = b.recs.filter((r) => r.built);
    e.title.textContent = t('estate.title');
    e.sub.textContent = `${rank.name} · ${t('estate.sub', { n: built.length })}`;
    e.purse.textContent = '';
    e.purse.appendChild(this.bagLine());

    // the banner: pips up to the rank reached, its name, and whether the sheet
    // has taken the estate in yet
    const ban = document.createElement('div');
    ban.className = 'eBanner';
    const pips = document.createElement('div');
    pips.className = 'ePips';
    pips.textContent = [1, 2, 3].map((i) => (i <= rank.level ? '◆' : '◇')).join(' ');
    const rn = document.createElement('b');
    rn.className = 'eRankName';
    rn.textContent = rank.name;
    const ink = document.createElement('div');
    ink.className = 'eInk ' + (b.save.estate.inscribed ? 'ok' : 'no');
    ink.textContent = b.save.estate.inscribed ? t('estate.inked.yes') : t('estate.inked.no');
    ban.append(pips, rn, ink);
    e.body.appendChild(ban);

    // what stands on the plot
    e.body.appendChild(this.section('estate.section.buildings'));
    if (!built.length) {
      e.body.appendChild(this.noteLine(t('build.raised.none'), 'line'));
    } else {
      for (const type of BUILD_ORDER) {
        const n = b.countBuilt(type);
        if (!n) continue;
        const def = BUILD_TYPES[type];
        const row = document.createElement('div');
        row.className = 'bRow eRow';
        row.dataset.type = type;
        const ic = document.createElement('div');
        ic.className = 'ic';
        ic.textContent = def.icon;
        const main = document.createElement('div');
        main.className = 'bMain';
        const nm = document.createElement('b');
        nm.className = 'nm';
        nm.textContent = t(`build.${type}.name`) + (n > 1 ? `  × ${n}` : '');
        const ds = document.createElement('span');
        ds.className = 'ds';
        ds.textContent = t(`build.${type}.sub`);
        main.append(nm, ds);
        row.append(ic, main);
        e.body.appendChild(row);
      }
    }

    // the estate's whole mark on the keeper's numbers
    e.body.appendChild(this.section('estate.section.effects'));
    const effects = b.estateEffects();
    if (!effects.length) {
      e.body.appendChild(this.noteLine(t('estate.effects.none'), 'line'));
    } else {
      const ul = document.createElement('div');
      ul.className = 'eEffs';
      for (const ef of effects) {
        const li = document.createElement('div');
        li.className = 'eEff';
        li.textContent = t(ef.key, ef.vars);
        ul.appendChild(li);
      }
      e.body.appendChild(ul);
    }

    // the guests on the ground, and what the estate remembers of them
    e.body.appendChild(this.section('estate.section.visitors'));
    const vs = g.visitors && g.visitors.snapshot ? g.visitors.snapshot() : { active: [], records: {}, visits: 0 };
    if (!vs.active.length) {
      e.body.appendChild(this.noteLine(t(built.length ? 'estate.visitors.none' : 'estate.visitors.needBuild'), 'line'));
    } else {
      for (const v of vs.active) {
        const row = document.createElement('div');
        row.className = 'bRow eRow eVisRow';
        row.dataset.visitor = v.id;
        const ic = document.createElement('div');
        ic.className = 'ic';
        ic.textContent = '❖';
        const main = document.createElement('div');
        main.className = 'bMain';
        const nm = document.createElement('b');
        nm.className = 'nm';
        nm.textContent = v.name;
        const ds = document.createElement('span');
        ds.className = 'ds';
        ds.textContent = t(v.talking ? 'estate.visitors.talking' : `visitor.state.${v.state}`);
        main.append(nm, ds);
        const act = document.createElement('i');
        act.className = 'act';
        const rec = vs.records[v.id] || {};
        act.textContent = t('estate.visitors.record', { n: rec.visits || 1 });
        row.append(ic, main, act);
        e.body.appendChild(row);
      }
    }
    if (vs.visits > 0) {
      e.body.appendChild(this.noteLine(t('estate.visitors.total', { n: vs.visits }), 'line'));
    }

    // the rest of the record: what the estate has done since it was raised
    e.body.appendChild(this.section('estate.section.record'));
    const cnt = b.save.counters || {};
    const recLine = document.createElement('div');
    recLine.className = 'tMats';
    recLine.textContent = t('estate.counters', {
      built: built.length,
      rests: cnt.rests || 0, shots: cnt.towerShots || 0, visits: vs.visits || 0,
    });
    e.body.appendChild(recLine);

    // and the way back to the build menu
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'bRow eGoBuild';
    go.dataset.act = 'build';
    const gic = document.createElement('div');
    gic.className = 'ic'; gic.textContent = '⚒';
    const gmain = document.createElement('div');
    gmain.className = 'bMain';
    const gnm = document.createElement('b');
    gnm.className = 'nm'; gnm.textContent = t('build.title');
    const gds = document.createElement('span');
    gds.className = 'ds'; gds.textContent = t('estate.ledger.toBuild');
    gmain.append(gnm, gds);
    const gact = document.createElement('i');
    gact.className = 'act'; gact.textContent = t('estate.ledger.openBuild');
    go.append(gic, gmain, gact);
    go.addEventListener('click', (ev) => { ev.stopPropagation(); this.openMenu(); });
    e.body.appendChild(go);
  }

  renderStation() {
    const e = this.el;
    const g = this.game;
    const b = g.buildings;
    const type = this.mode;
    e.title.textContent = t(`build.${type}.name`);
    e.sub.textContent = t(`build.station.${type}.sub`);
    e.purse.textContent = '';
    e.purse.appendChild(this.bagLine());
    if (this.note) e.body.appendChild(this.noteLine(this.note.text, this.note.kind));
    e.body.appendChild(this.section('build.station.section'));
    const list = STATION_RECIPES[type] || [];
    for (const r of list) {
      const st = b.stationState(type, r);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'bRow' + (st.can ? '' : ' dim') + (st.maxed ? ' done' : '');
      row.dataset.rec = r.id;
      if (!st.can) row.disabled = true;
      const ic = document.createElement('div');
      ic.className = 'ic';
      ic.textContent = type === 'forge' ? '✦' : '✧';
      row.appendChild(ic);
      const main = document.createElement('div');
      main.className = 'bMain';
      const nm = document.createElement('b');
      nm.className = 'nm';
      nm.textContent = t(r.nameKey) + (r.max > 1 ? `  (${st.level}/${r.max})` : '');
      main.appendChild(nm);
      const ds = document.createElement('span');
      ds.className = 'ds';
      ds.textContent = t(r.descKey);
      main.appendChild(ds);
      row.appendChild(main);
      const act = document.createElement('i');
      act.className = 'act';
      act.textContent = st.maxed ? t('build.station.owned') : t(type === 'forge' ? 'build.station.temper' : 'build.station.make');
      row.appendChild(act);
      if (!st.maxed) main.appendChild(this.costSpans(st.cost));
      row.addEventListener('click', (ev) => { ev.stopPropagation(); this.make(r.id); });
      e.body.appendChild(row);
    }
    e.body.appendChild(this.section('build.station.bag'));
    e.body.appendChild(this.bagLine());
  }

  // ---------------------------------------------------------------- actions
  pick(type) {
    const g = this.game;
    if (!g.buildings) return;
    if (!g.buildings.canAfford(type)) {
      this.note = { text: t('build.action.lack'), kind: 'bad' };
      this.render();
      return;
    }
    this.close();
    const pl = g.buildings.startPlacement(type);
    if (pl) {
      this.showPlaceBar();
      if (!this._buildHinted) {
        this._buildHinted = true;
        if (g.ui) g.ui.hint(t('build.hint.' + type), 4200);
      }
    }
  }

  showPlaceBar() {
    const e = this.el;
    if (!e.placeBar) return;
    e.placeBar.classList.remove('hidden');
    document.body.classList.add('placing');
    const b = this.game.buildings;
    if (b && b.placing) this.updatePlaceBar(b.placing);
  }

  hidePlaceBar() {
    if (this.el.placeBar) this.el.placeBar.classList.add('hidden');
    document.body.classList.remove('placing');
  }

  updatePlaceBar(pl) {
    const e = this.el;
    if (!e.placeBar || !pl) return;
    const def = BUILD_TYPES[pl.type];
    if (!def) return;
    if (e.pbName) e.pbName.textContent = `${def.icon}  ${t(`build.${pl.type}.name`)}`;
    if (e.pbNote) {
      e.pbNote.textContent = pl.valid ? t('build.valid') : t(`build.reason.${pl.reason}`);
      e.pbNote.className = pl.valid ? 'ok' : 'bad';
    }
    if (e.pbConfirm) e.pbConfirm.disabled = !pl.valid;
  }

  confirmPlace() {
    const g = this.game;
    if (!g.buildings) return;
    const r = g.buildings.confirmPlacement();
    if (r && r.ok) { this.hidePlaceBar(); return; }
    if (r && r.reason === 'mats') {
      this.hidePlaceBar();
      if (g.ui) g.ui.hint(t('build.action.lack'), 2600);
      return;
    }
    if (g.buildings.placing) this.updatePlaceBar(g.buildings.placing);
  }

  cancelPlace() {
    if (this.game.buildings) this.game.buildings.cancelPlacement();
    this.hidePlaceBar();
  }

  make(recipeId) {
    const g = this.game;
    if (!g.buildings) return null;
    const type = this.mode;
    const r = g.buildings.craft(type, recipeId);
    const recipe = (STATION_RECIPES[type] || []).find((x) => x.id === recipeId);
    if (!r.ok) {
      this.note = {
        text: r.reason === 'max' ? t('build.station.max') : t('build.station.noMats'),
        kind: 'bad',
      };
    } else {
      this.note = { text: t('build.station.made', { name: t(recipe ? recipe.nameKey : '') }), kind: 'good' };
    }
    this.render();
    return r;
  }
}
