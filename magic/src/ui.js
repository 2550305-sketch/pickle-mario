// DOM layer: boot screen, HUD, settings, touch buttons and the dialog box.
import { t, getLocale, setLocale, LOCALES } from './i18n.js';
import { drawHeroArt } from './pixelcine.js';

const STANCE_IDS = ['auto', 'hold'];

export class UI {
  constructor() {
    this.el = {
      boot: document.getElementById('boot'),
      bootBar: document.getElementById('bootBar'),
      bootStatus: document.getElementById('bootStatus'),
      startBtn: document.getElementById('startBtn'),
      fine: document.getElementById('fine'),
      hud: document.getElementById('hud'),
      fpsTxt: document.getElementById('fpsTxt'),
      qTxt: document.getElementById('qTxt'),
      perfBox: document.getElementById('perfBox'),
      settingsBtn: document.getElementById('settingsBtn'),
      mapBtn: document.getElementById('mapBtn'),
      settings: document.getElementById('settings'),
      setClose: document.getElementById('setClose'),
      qSeg: document.getElementById('qSeg'),
      tod: document.getElementById('todSlider'),
      autoTod: document.getElementById('autoTod'),
      showFps: document.getElementById('showFps'),
      refl: document.getElementById('reflToggle'),
      spells: {
        fire: document.getElementById('spellFire'),
        meteor: document.getElementById('spellMeteor'),
        glide: document.getElementById('spellGlide'),
        storm: document.getElementById('spellStorm'),
        lance: document.getElementById('spellLance'),
        bow: document.getElementById('spellBow'),
      },
      bossBar: document.getElementById('bossBar'),
      bossKicker: document.getElementById('bossKicker'),
      bossName: document.getElementById('bossName'),
      bossTitle: document.getElementById('bossTitle'),
      bossPhase: document.getElementById('bossPhase'),
      bossFill: document.getElementById('bossFill'),
      bossWeak: document.getElementById('bossWeak'),
      bossStatus: document.getElementById('bossStatus'),
      touch: document.getElementById('touchUI'),
      stickBase: document.getElementById('stickBase'),
      stickKnob: document.getElementById('stickKnob'),
      btnJump: document.getElementById('btnJump'),
      btnFire: document.getElementById('btnFire'),
      btnMeteor: document.getElementById('btnMeteor'),
      btnSlide: document.getElementById('btnSlide'),
      btnTalk: document.getElementById('btnTalk'),
      btnView: document.getElementById('btnView'),
      btnLock: document.getElementById('btnLock'),
      btnBuild: document.getElementById('btnBuild'),
      btnSkill1: document.getElementById('btnSkill1'),
      btnSkill2: document.getElementById('btnSkill2'),
      viewSeg: document.getElementById('viewSeg'),
      lockSeg: document.getElementById('lockSeg'),
      sens: document.getElementById('sens'),
      bgmLb: document.getElementById('bgmLb'),
      bgmSub: document.getElementById('bgmSub'),
      bgmSlider: document.getElementById('bgmSlider'),
      sfxLb: document.getElementById('sfxLb'),
      sfxSlider: document.getElementById('sfxSlider'),
      muteLb: document.getElementById('muteLb'),
      muteSub: document.getElementById('muteSub'),
      muteTgl: document.getElementById('muteTgl'),
      nowLb: document.getElementById('nowLb'),
      nowSub: document.getElementById('nowSub'),
      nowLvl: document.getElementById('nowLvl'),
      setQualityLb: document.getElementById('setQualityLb'),
      setQualitySub: document.getElementById('setQualitySub'),
      setTimeLb: document.getElementById('setTimeLb'),
      setTimeSub: document.getElementById('setTimeSub'),
      setFlowLb: document.getElementById('setFlowLb'),
      setFlowSub: document.getElementById('setFlowSub'),
      setViewLb: document.getElementById('setViewLb'),
      setLockLb: document.getElementById('setLockLb'),
      setLockSub: document.getElementById('setLockSub'),
      setSensLb: document.getElementById('setSensLb'),
      setFpsLb: document.getElementById('setFpsLb'),
      setReflLb: document.getElementById('setReflLb'),
      setReflSub: document.getElementById('setReflSub'),
      setLangLb: document.getElementById('setLangLb'),
      setLangSub: document.getElementById('setLangSub'),
      prompt: document.getElementById('prompt'),
      dialog: document.getElementById('dialog'),
      dlgSay: document.getElementById('dlgSay'),
      dlgOpts: document.getElementById('dlgOpts'),
      hint: document.getElementById('hint'),
      region: document.getElementById('regionBox'),
      storm: document.getElementById('storm'),
      regionName: document.getElementById('regionName'),
      regionTrait: document.getElementById('regionTrait'),
      flash: document.getElementById('flash'),
      questBtn: document.getElementById('questBtn'),
      relicBtn: document.getElementById('relicBtn'),
      relicCount: document.getElementById('relicCount'),
      btnBow: document.getElementById('btnBow'),
      questScreen: document.getElementById('questScreen'),
      questCard: document.getElementById('questCard'),
      questTitle: document.getElementById('questTitle'),
      questTabs: document.getElementById('questTabs'),
      questList: document.getElementById('questList'),
      questDetail: document.getElementById('questDetail'),
      questClose: document.getElementById('questClose'),
      questHint: document.getElementById('questHint'),
      tracker: document.getElementById('tracker'),
      vitals: document.getElementById('vitals'),
      hpFill: document.getElementById('hpFill'),
      coinTxt: document.getElementById('coinTxt'),
      shardTxt: document.getElementById('shardTxt'),
      stamRow: document.getElementById('stamRow'),
      stamLb: document.getElementById('stamLb'),
      stamFill: document.getElementById('stamFill'),
      heatRow: document.getElementById('heatRow'),
      heatLb: document.getElementById('heatLb'),
      heatFill: document.getElementById('heatFill'),
      dmg: document.getElementById('dmgVignette'),
      hurtDir: document.getElementById('hurtDir'),
      reticle: document.getElementById('reticle'),
      downVeil: document.getElementById('downVeil'),
      caveVeil: document.getElementById('caveVeil'),
      toast: document.getElementById('toast'),
      glide: document.getElementById('spellGlide'),
      langSeg: document.getElementById('langSeg'),
      heroBox: document.getElementById('heroBox'),
      heroNameTxt: document.getElementById('heroNameTxt'),
      heroElTxt: document.getElementById('heroElTxt'),
      stageBox: document.getElementById('stageBox'),
      prologueLb: document.getElementById('prologueLb'),
      prologueSub: document.getElementById('prologueSub'),
      prologueReplay: document.getElementById('prologueReplay'),
      dlgWho: document.getElementById('dlgWho'),
      dlgMem: document.getElementById('dlgMem'),
      dlgPortrait: document.getElementById('dlgPortrait'),
      dlgClose: document.getElementById('dlgClose'),
      dlgHint: document.getElementById('dlgHint'),
      heroModal: document.getElementById('heroModal'),
      heroArt: document.getElementById('heroArt'),
      heroTitle: document.getElementById('heroTitle'),
      heroSub: document.getElementById('heroSub'),
      heroWho: document.getElementById('heroWho'),
      heroNameLb: document.getElementById('heroNameLb'),
      heroName: document.getElementById('heroName'),
      heroElLb: document.getElementById('heroElLb'),
      heroEls: document.getElementById('heroEls'),
      heroNote: document.getElementById('heroNote'),
      heroConfirm: document.getElementById('heroConfirm'),
      heroHint: document.getElementById('heroHint'),
      partyHud: document.getElementById('partyHud'),
      rightStack: document.getElementById('rightStack'),
      cmdBar: document.getElementById('cmdBar'),
      cmdList: document.getElementById('cmdList'),
      cmdTitle: document.getElementById('cmdTitle'),
      cmdBtn: document.getElementById('cmdBtn'),
      cmdBtnLb: document.getElementById('cmdBtnLb'),
      cmdBtnSt: document.getElementById('cmdBtnSt'),
      cmdWheel: document.getElementById('cmdWheel'),
      cwSegs: document.getElementById('cwSegs'),
      cwCenter: document.getElementById('cwCenter'),
      cwCenterLb: document.getElementById('cwCenterLb'),
      cwName: document.getElementById('cwName'),
      cwMeta: document.getElementById('cwMeta'),
      cwDesc: document.getElementById('cwDesc'),
      cwKeys: document.getElementById('cwKeys'),
      cmdStrip: document.getElementById('cmdStrip'),
    };
    this.handlers = {};
    this._hintTimer = 0;
    this.questTab = 'main';
    this.questSel = null;
    this.questsOpen = false;
    this.questSnap = null;
    this.matSnap = null;
    this.researchSnap = null;
    this.dailySnap = null;
    this.lifePanels = null;
    this.compSnap = null;
    this.partySnap = null;
    this.cmdSnap = null;
    this.cmdVisible = false;
    this.wheelOpen = false;
    this.wheelSel = 0;
    this.stripOpen = false;
    this._cmdRows = null;
    this._cmdKey = '';
    this.bind();
  }

  bind() {
    const e = this.el;
    e.startBtn.addEventListener('click', () => this.onStart && this.onStart());
    e.settingsBtn.addEventListener('click', () => this.openSettings());
    if (e.mapBtn) e.mapBtn.addEventListener('click', () => { if (this.onMap) this.onMap(); });
    if (e.prologueReplay) e.prologueReplay.addEventListener('click', () => {
      if (this.onPrologueReplay) this.onPrologueReplay();
    });
    // the hero card: choose an element, write a name, seal the oath
    if (e.heroEls) {
      e.heroEls.addEventListener('click', (ev) => {
        const b = ev.target.closest('.hmEl');
        if (!b) return;
        this.pickElement(b.dataset.el);
      });
    }
    if (e.heroConfirm) e.heroConfirm.addEventListener('click', () => this.confirmHero());
    if (e.heroName) {
      e.heroName.addEventListener('keydown', (ev) => {
        if (ev.code === 'Enter' || ev.code === 'NumpadEnter') { ev.preventDefault(); this.confirmHero(); }
        ev.stopPropagation();
      });
    }
    if (e.questBtn) e.questBtn.addEventListener('click', () => this.toggleQuests());
    if (e.relicBtn) e.relicBtn.addEventListener('click', () => {
      this.questTab = 'relics';
      this.openQuests();
    });
    if (e.btnBow) e.btnBow.addEventListener('click', () => { if (this.onBow) this.onBow(); });
    // 지령: the bar's rows, the phone's ⚔ button and its strip, the wheel's slices
    if (e.cmdList) e.cmdList.addEventListener('click', (ev) => {
      const b = ev.target.closest('.cc');
      if (!b) return;
      if (this.onCommand) this.onCommand(b.dataset.cmd, 'bar');
    });
    if (e.cmdBtn) {
      e.cmdBtn.addEventListener('click', () => this.toggleStrip());
      e.cmdBtn.addEventListener('keydown', (ev) => {
        if (ev.code === 'Enter' || ev.code === 'Space') { ev.preventDefault(); this.toggleStrip(); }
      });
    }
    if (e.cmdStrip) {
      e.cmdStrip.addEventListener('click', (ev) => {
        const b = ev.target.closest('.cs');
        if (!b) return;
        const id = b.dataset.cmd;
        this.closeStrip();
        if (this.onCommand) this.onCommand(id, 'strip');
      });
    }
    if (e.cwSegs) {
      e.cwSegs.addEventListener('click', (ev) => {
        const b = ev.target.closest('.cwSeg');
        if (!b) return;
        const id = b.dataset.cmd;
        this.closeWheel();
        if (this.onCommand) this.onCommand(id, 'wheel');
      });
      e.cwSegs.addEventListener('pointerover', (ev) => {
        const b = ev.target.closest('.cwSeg');
        if (!b) return;
        const i = this.wheelIds().indexOf(b.dataset.cmd);
        if (i >= 0) { this.wheelSel = i; this.renderWheel(); }
      });
    }
    if (e.cwCenter) {
      e.cwCenter.addEventListener('click', () => {
        const id = this.wheelIds()[this.wheelSel] || 'free';
        this.closeWheel();
        if (this.onCommand) this.onCommand(id, 'wheel');
      });
      e.cwCenter.addEventListener('pointerover', () => {
        const i = this.wheelIds().indexOf('free');
        if (i >= 0) { this.wheelSel = i; this.renderWheel(); }
      });
    }
    if (e.questDetail) e.questDetail.addEventListener('click', (ev) => {
      const qb = ev.target.closest('button[data-qact]');
      if (qb && !qb.disabled) {
        const act = qb.dataset.qact, id = qb.dataset.qid;
        if (act === 'accept' && this.onQuestAccept) this.onQuestAccept(id);
        else if (act === 'track' && this.onQuestTrack) this.onQuestTrack(id);
        else if (act === 'turnin' && this.onQuestTurnIn) this.onQuestTurnIn(id);
        else if (act === 'use' && this.onItemUse) this.onItemUse(id);
        return;
      }
      const sb = ev.target.closest('button[data-stance]');
      if (sb && !sb.disabled) {
        if (this.onCompanionStance) this.onCompanionStance(sb.dataset.id, sb.dataset.stance);
        return;
      }
      const cb = ev.target.closest('button[data-comp]');
      if (cb && !cb.disabled) {
        const [act, cid] = (cb.dataset.comp || '').split(':');
        if (this.onCompanionAction) this.onCompanionAction(cid, act);
        return;
      }
      const lb = ev.target.closest('button[data-lifeact]');
      if (lb && !lb.disabled) {
        if (this.onLifeAction) this.onLifeAction(lb.dataset.lifeact, lb.dataset.lifeid);
        return;
      }
      const rb = ev.target.closest('button[data-research]');
      if (rb && !rb.disabled) {
        if (this.onResearchUnlock) this.onResearchUnlock(rb.dataset.research);
        return;
      }
      const db = ev.target.closest('button[data-daily]');
      if (db && !db.disabled) {
        if (this.onDailyAction) this.onDailyAction(db.dataset.daily, db.dataset.id);
        return;
      }
      const b = ev.target.closest('button[data-craft]');
      if (!b || b.disabled) return;
      if (this.onCraft) this.onCraft(b.dataset.craft);
    });
    if (e.questClose) e.questClose.addEventListener('click', () => this.closeQuests());
    if (e.questTabs) e.questTabs.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      this.questTab = b.dataset.tab;
      this.questSel = null;
      this.renderQuests(this.questSnap);
    });
    if (e.questList) e.questList.addEventListener('click', (ev) => {
      const b = ev.target.closest('.qItem');
      if (!b) return;
      this.questSel = b.dataset.id;
      this.renderQuests(this.questSnap);
    });
    if (e.langSeg) e.langSeg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      setLocale(b.dataset.l);
    });
    e.setClose.addEventListener('click', () => this.closeSettings());
    e.settings.addEventListener('click', (ev) => { if (ev.target === e.settings) this.closeSettings(); });
    e.qSeg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      [...e.qSeg.children].forEach((c) => c.classList.toggle('on', c === b));
      if (this.onQuality) this.onQuality(b.dataset.q);
    });
    e.tod.addEventListener('input', () => {
      if (this.onTime) this.onTime(Number(e.tod.value) / 100);
    });
    e.autoTod.addEventListener('click', () => {
      e.autoTod.classList.toggle('on');
      if (this.onAutoTime) this.onAutoTime(e.autoTod.classList.contains('on'));
    });
    e.showFps.addEventListener('click', () => {
      e.showFps.classList.toggle('on');
      e.perfBox.classList.toggle('hidden', !e.showFps.classList.contains('on'));
    });
    e.viewSeg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      [...e.viewSeg.children].forEach((c) => c.classList.toggle('on', c === b));
      if (this.onViewDefault) this.onViewDefault(b.dataset.v);
    });
    e.lockSeg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      [...e.lockSeg.children].forEach((c) => c.classList.toggle('on', c === b));
      if (this.onLockMode) this.onLockMode(b.dataset.l);
    });
    e.sens.addEventListener('input', () => {
      if (this.onSensitivity) this.onSensitivity(Number(e.sens.value) / 100);
    });
    // the sound rows: two faders and a mute that reach the score and the spells
    if (e.bgmSlider) e.bgmSlider.addEventListener('input', () => {
      if (this.onBgmVol) this.onBgmVol(Number(e.bgmSlider.value) / 100);
    });
    if (e.sfxSlider) e.sfxSlider.addEventListener('input', () => {
      if (this.onSfxVol) this.onSfxVol(Number(e.sfxSlider.value) / 100);
    });
    if (e.muteTgl) e.muteTgl.addEventListener('click', () => {
      e.muteTgl.classList.toggle('on');
      if (this.onMute) this.onMute(e.muteTgl.classList.contains('on'));
    });
    e.refl.addEventListener('click', () => {
      e.refl.classList.toggle('on');
      if (this.onReflection) this.onReflection(e.refl.classList.contains('on'));
    });
    // touch buttons use pointer events so they work with a finger or a mouse
    const bindBtn = (el, action, onDown) => {
      el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        // view and lock own their action here; routing them through the input
        // queue as well would flip them twice in one tap
        if (action && this.onTouchPress) this.onTouchPress(action);
        if (onDown) onDown();
      });
      el.addEventListener('pointerup', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (this.onTouchRelease) this.onTouchRelease(action);
      });
      el.addEventListener('pointercancel', () => { if (this.onTouchRelease) this.onTouchRelease(action); });
    };
    bindBtn(e.btnJump, 'jump');
    bindBtn(e.btnFire, 'fire');
    bindBtn(e.btnMeteor, 'meteor');
    bindBtn(e.btnSlide, 'slide');
    bindBtn(e.btnTalk, 'talk', () => this.onTalk && this.onTalk());
    if (e.btnSkill1) bindBtn(e.btnSkill1, 'skill1');
    if (e.btnSkill2) bindBtn(e.btnSkill2, 'skill2');
    if (e.dlgClose) e.dlgClose.addEventListener('click', (ev) => { ev.stopPropagation(); this.closeDialog(); });
    bindBtn(e.btnView, null, () => this.onView && this.onView());
    bindBtn(e.btnLock, null, () => this.onLock && this.onLock());
    window.addEventListener('keydown', (ev) => {
      // while the letterbox is down the scene owns ESC, J and E: nothing else opens
      if (document.body.classList.contains('cine')) return;
      // the homestead card and the placement ghost own their keys
      if (document.body.classList.contains('building') || document.body.classList.contains('placing')) return;
      // 지령: the wheel owns Z/X/Enter/Esc while it is up, and G opens and closes it
      if (this.wheelOpen) {
        if (ev.code === 'KeyZ' || ev.code === 'ArrowLeft') { ev.preventDefault(); this.nudgeWheel(-1); return; }
        if (ev.code === 'KeyX' || ev.code === 'ArrowRight') { ev.preventDefault(); this.nudgeWheel(1); return; }
        if (ev.code === 'Enter' || ev.code === 'NumpadEnter') { ev.preventDefault(); this.wheelPick(); return; }
        if (ev.code === 'Escape' || ev.code === 'KeyG') { ev.preventDefault(); this.closeWheel(); return; }
      }
      if (ev.code === 'KeyG' && !ev.repeat && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
        if (!this.cmdShowOn()) return;
        ev.preventDefault();
        this.toggleWheel();
        return;
      }
      // a talk takes the number keys, the arrows and Enter for its answers
      if (this.dialogOpen) {
        const digit = /^(Digit|Numpad)([1-9])$/.exec(ev.code);
        if (digit) {
          const b = this.el.dlgOpts.children[Number(digit[2]) - 1];
          if (b) { ev.preventDefault(); b.click(); }
          return;
        }
        if (ev.code === 'ArrowDown' || ev.code === 'ArrowUp') {
          const list = [...this.el.dlgOpts.children];
          if (list.length) {
            ev.preventDefault();
            const i = list.indexOf(document.activeElement);
            const next = ev.code === 'ArrowDown'
              ? (i + 1 + list.length) % list.length
              : (i - 1 + list.length) % list.length;
            list[next].focus({ preventScroll: true });
          }
          return;
        }
      }
      const typing = !!(ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA'));
      if (ev.code === 'KeyJ' || (ev.code === 'Tab' && !typing && !ev.altKey && !ev.ctrlKey && !ev.metaKey)) {
        if (!this.el.dialog.classList.contains('hidden')) return;
        ev.preventDefault();
        this.toggleQuests();
        return;
      }
      if (ev.code === 'Escape') {
        if (!e.dialog.classList.contains('hidden')) this.closeDialog();
        else if (this.questsOpen) this.closeQuests();
        else if (!e.settings.classList.contains('hidden')) this.closeSettings();
        else if (this.onEscape) this.onEscape();
      }
      if (ev.code === 'KeyE' && this.talkAvailable && !this.dialogOpen) {
        this.onTalk && this.onTalk();
      }
    });
  }

  applyLocale() {
    if (!this.el.questTabs) return;
    const hpLabel = document.querySelector('#vitals .lb');
    if (hpLabel) hpLabel.textContent = t('hud.hp');
    if (this.el.stamLb) this.el.stamLb.textContent = t('hud.stamina');
    if (this.el.heatLb) this.el.heatLb.textContent = t('hud.heat');
    this.el.questTitle.textContent = t('quest.title');
    this.el.questHint.textContent = t('quest.hint');
    if (this.el.questBtn) this.el.questBtn.title = t('quest.title') + ' (J)';
    [...this.el.langSeg.children].forEach((b) => b.classList.toggle('on', b.dataset.l === getLocale()));
    if (this.questSnap) this.renderQuests(this.questSnap);
    if (this.partySnap) this.renderParty();
    this.applyTracker(this.questSnap);
    this.applyGlideSlot();
    if (this.hero) this.renderHeroLine();
    this.refreshTouchLabels();
    if (this.bowOn !== undefined) this.setBowState(this.bowOn);
    if (this.el.relicBtn) this.el.relicBtn.title = `${t('relic.title')} (J)`;
    this.applyPrologueLabels();
    this.applySettingsLabels();
    // the talk window's own words
    if (this.el.dlgHint) this.el.dlgHint.textContent = t('dialog.hint');
    if (this.el.dlgClose) this.el.dlgClose.setAttribute('aria-label', t('dialog.close'));
    if (this.dialogOpen && this.dlgView && this.el.dlgMem) {
      this.el.dlgMem.textContent = t('dialog.memory', { n: this.dlgView.talks || 1 });
    }
    if (this.el.stageBox) this.applyStageLabels();
    if (this.heroOpen) this.applyHeroLabels();
    this._cmdKey = '';
    if (this.cmdSnap) this.renderCommand();
  }

  // ------------------------------------------------ the settings card's words
  // every row of the card is a dictionary entry, so a language change reprints
  // the whole card instead of half of it
  applySettingsLabels() {
    const e = this.el;
    const lbl = (node, key) => { if (node) node.childNodes[0].nodeValue = t(key); };
    const sub = (node, key) => { if (node) node.textContent = t(key); };
    lbl(e.setQualityLb, 'settings.quality');
    sub(e.setQualitySub, 'settings.quality.note');
    lbl(e.setTimeLb, 'settings.time');
    sub(e.setTimeSub, 'settings.time.note');
    lbl(e.setFlowLb, 'settings.timeFlow');
    sub(e.setFlowSub, 'settings.timeFlow.note');
    lbl(e.setViewLb, 'settings.view');
    lbl(e.setLockLb, 'settings.lock');
    sub(e.setLockSub, 'settings.lock.note');
    lbl(e.setSensLb, 'settings.sensitivity');
    lbl(e.setFpsLb, 'settings.showFps');
    lbl(e.setReflLb, 'settings.reflection');
    sub(e.setReflSub, 'settings.reflection.note');
    lbl(e.setLangLb, 'settings.language');
    sub(e.setLangSub, 'settings.language.note');
    if (e.setClose) e.setClose.textContent = t('settings.back');
    if (e.qSeg) [...e.qSeg.children].forEach((b) => { b.textContent = t('quality.' + b.dataset.q); });
    if (e.viewSeg) [...e.viewSeg.children].forEach((b) => { b.textContent = t('settings.view.' + b.dataset.v); });
    if (e.lockSeg) [...e.lockSeg.children].forEach((b) => { b.textContent = t('settings.lock.' + b.dataset.l); });
    this.applyAudioLabels();
  }

  // ------------------------------------------------------------ the sound rows
  applyAudioLabels() {
    const e = this.el;
    if (e.bgmLb) {
      e.bgmLb.childNodes[0].nodeValue = t('audio.bgm');
      if (e.bgmSub) e.bgmSub.textContent = t('audio.bgm.sub');
    }
    if (e.sfxLb) e.sfxLb.childNodes[0].nodeValue = t('audio.sfx');
    if (e.muteLb) {
      e.muteLb.childNodes[0].nodeValue = t('audio.mute');
      if (e.muteSub) e.muteSub.textContent = t('audio.mute.sub');
    }
    if (e.nowLb) e.nowLb.childNodes[0].nodeValue = t('audio.now');
  }

  // the saved mix is put back on the card when the settings are opened
  applyAudioSettings(bgm, sfx, muted) {
    const e = this.el;
    if (e.bgmSlider) e.bgmSlider.value = Math.round((bgm === undefined ? 0.7 : bgm) * 100);
    if (e.sfxSlider) e.sfxSlider.value = Math.round((sfx === undefined ? 0.85 : sfx) * 100);
    this.setMuteState(!!muted);
  }

  setMuteState(m) {
    if (this.el.muteTgl) this.el.muteTgl.classList.toggle('on', !!m);
  }

  // which theme is playing, and how loud it is right now
  setNowPlaying(name) {
    if (this.el.nowSub) this.el.nowSub.textContent = name;
  }

  setNowLevel(v) {
    if (!this.el.nowLvl) return;
    // a peak that falls slowly: a meter that snaps to zero between notes reads
    // as a broken control rather than a level
    const now = Math.max(0, Math.min(1, v || 0));
    this._lvlPeak = Math.max(now, (this._lvlPeak || 0) * 0.74);
    const w = Math.round(Math.max(0.06, this._lvlPeak) * 100);
    this.el.nowLvl.style.width = w + '%';
  }

  // the settings row that replays the prologue, and the stage panel's kicker
  applyPrologueLabels() {
    const e = this.el;
    if (e.prologueLb) {
      e.prologueLb.childNodes[0].nodeValue = t('prologue.replay.label');
      if (e.prologueSub) e.prologueSub.textContent = t('prologue.replay.sub');
      if (e.prologueReplay) e.prologueReplay.textContent = t('prologue.replay.button');
    }
    if (this.stageData) this.renderStage();
  }

  // ------------------------------------------------------------ hero plate
  // the title earned from a guardian sits under the keeper's name (M6)
  setTitle(key) {
    this.heroTitleKey = key || null;
    this.renderHeroLine();
  }

  renderHeroLine() {
    const e = this.el;
    if (!e.heroElTxt) return;
    const base = `${(this.hero && this.hero.element) || ''} ${t('prologue.hud.hero')}`.trim();
    const title = this.heroTitleKey ? ` · ${t(this.heroTitleKey)}` : '';
    e.heroElTxt.textContent = base + title;
  }

  setHero(name, element, tint) {
    const e = this.el;
    this.hero = name ? { name, element } : null;
    if (!e.heroBox) return;
    if (!name) { e.heroBox.classList.add('hidden'); this.renderQuests(this.questSnap); return; }
    e.heroBox.classList.remove('hidden');
    if (e.heroNameTxt) e.heroNameTxt.textContent = name;
    this.renderHeroLine();
    if (tint !== undefined && e.heroBox.style) {
      const c = '#' + (tint >>> 0).toString(16).padStart(6, '0');
      e.heroBox.style.borderColor = c + '88';
      e.heroBox.style.boxShadow = `inset 0 0 22px ${c}22`;
    }
    this.renderQuests(this.questSnap);
  }

  // ------------------------------------------------------------ stage panel
  // kept as dictionary keys so a language change re-prints it in place
  setStagePanel(kickerKey, titleKey, lines, count) {
    this.stageData = { kickerKey, titleKey, lines: lines || [], count: count || '' };
    this.renderStage();
  }

  renderStage() {
    const b = this.el.stageBox;
    const d = this.stageData;
    if (!b || !d) return;
    b.classList.remove('hidden');
    b.querySelector('.k').textContent = t(d.kickerKey);
    b.querySelector('.t').textContent = t(d.titleKey);
    const body = d.lines.map((l) => `${l.done ? '◆' : '◇'} ${t(l.key)}`).join(' · ');
    b.querySelector('.o').innerHTML = body + (d.count ? ` <span class="n">${d.count}</span>` : '');
  }

  applyStageLabels() { this.renderStage(); }

  hideStagePanel() {
    if (this.el.stageBox) this.el.stageBox.classList.add('hidden');
  }

  // ------------------------------------------------------------ the hero card
  openHeroModal(opts = {}) {
    const e = this.el;
    if (!e.heroModal) return;
    this._heroCb = opts.onConfirm || null;
    this.heroOpen = true;
    this.heroPick = opts.element || 'fire';
    if (e.heroName) e.heroName.value = opts.name || '';
    this.applyHeroLabels();
    this.pickElement(this.heroPick);
    e.heroModal.classList.remove('hidden');
    if (this.onHeroOpen) this.onHeroOpen();
    // the pixel-art panel: the king on his throne, breathing, while the card is up
    this._heroArtT = 0;
    this.drawHeroPanel();
    if (this._heroArtTimer) clearInterval(this._heroArtTimer);
    this._heroArtTimer = setInterval(() => { if (this.heroOpen) { this._heroArtT += 0.11; this.drawHeroPanel(); } }, 110);
    setTimeout(() => { try { e.heroName.focus(); } catch (err) { /* ignore */ } }, 120);
  }

  drawHeroPanel() {
    const c = this.el.heroArt;
    if (!c) return;
    try { drawHeroArt(c, { t: this._heroArtT || 0, element: this.heroPick || 'fire' }); } catch (e) { /* ignore */ }
  }

  applyHeroLabels() {
    const e = this.el;
    if (!e.heroModal) return;
    if (e.heroTitle) e.heroTitle.textContent = t('prologue.hero.title');
    if (e.heroSub) e.heroSub.textContent = t('prologue.hero.sub');
    if (e.heroWho) e.heroWho.innerHTML = `${t('prologue.king.name')}<span>${t('prologue.king.title')}</span>`;
    if (e.heroNameLb) e.heroNameLb.textContent = t('prologue.hero.nameLabel');
    if (e.heroElLb) e.heroElLb.textContent = t('prologue.hero.elementLabel');
    if (e.heroName) {
      e.heroName.placeholder = t('prologue.hero.namePlaceholder');
      e.heroName.setAttribute('aria-label', t('prologue.hero.nameLabel'));
    }
    if (e.heroConfirm) e.heroConfirm.textContent = t('prologue.hero.confirm');
    if (e.heroHint) e.heroHint.textContent = t('prologue.hero.hint');
    if (e.heroEls) {
      [...e.heroEls.children].forEach((b) => {
        const el = b.dataset.el;
        const n = b.querySelector('.n');
        const d = b.querySelector('.d');
        if (n) n.textContent = t(`element.${el}`);
        if (d) d.textContent = t(`element.${el}.desc`);
        b.title = t(`element.${el}`);
      });
    }
    this.refreshHeroNote();
  }

  pickElement(el) {
    this.heroPick = el;
    const box = this.el.heroEls;
    if (box) [...box.children].forEach((b) => b.classList.toggle('on', b.dataset.el === el));
    this.refreshHeroNote();
    this.drawHeroPanel();
  }

  refreshHeroNote() {
    const n = this.el.heroNote;
    if (!n) return;
    const el = this.heroPick || 'fire';
    n.textContent = el === 'fire'
      ? t('prologue.hero.note.fire')
      : t('prologue.hero.note.other', { el: t(`element.${el}`) });
  }

  confirmHero() {
    if (!this.heroOpen) return;
    const name = (this.el.heroName && this.el.heroName.value || '').trim();
    const el = this.heroPick || 'fire';
    const cb = this._heroCb;
    this._heroCb = null;
    this.heroOpen = false;
    if (this._heroArtTimer) { clearInterval(this._heroArtTimer); this._heroArtTimer = null; }
    if (this.el.heroModal) this.el.heroModal.classList.add('hidden');
    if (this.onHeroClose) this.onHeroClose();
    if (cb) cb(name, el);
  }

  // ---------------------------------------------------------- quest journal
  toggleQuests() { this.questsOpen ? this.closeQuests() : this.openQuests(); }

  openQuestsTab(tab) {
    if (tab) { this.questTab = tab; this.questSel = null; }
    this.openQuests();
  }

  openQuests() {
    this.questsOpen = true;
    this.el.questScreen.classList.remove('hidden');
    // the HUD's own lines (the E prompt, a hint, the toast, the tracker) step out
    // of the way of the journal, on a phone most of all
    document.body.classList.add('journal');
    if (this.el.hint) { this.el.hint.style.opacity = '0'; this.el.hint.classList.add('hidden'); }
    if (this.el.toast) this.el.toast.classList.remove('show');
    if (this.el.prompt) this.el.prompt.classList.remove('show');
    this.renderQuests(this.questSnap);
    if (this.onQuestsOpen) this.onQuestsOpen();
  }

  closeQuests() {
    this.questsOpen = false;
    this.el.questScreen.classList.add('hidden');
    document.body.classList.remove('journal');
    if (this.onQuestsClose) this.onQuestsClose();
  }

  stateLabel(state) {
    if (state === 'done' || state === 'turnedIn') return t('quest.state.done');
    if (state === 'locked') return t('quest.state.locked');
    if (state === 'active') return t('quest.state.active');
    if (state === 'ready') return t('quest.state.ready');
    return t('quest.state.available');
  }

  stateClass(state) {
    if (state === 'done') return 'done';
    if (state === 'locked') return 'locked';
    if (state === 'ready') return 'ready';
    if (state === 'active') return 'on';
    return 'avail';
  }

  chapterLabel(n) {
    const l = getLocale();
    return l === 'en' ? `${t('chapter.label')} ${n}` : `${n}${t('chapter.label')}`;
  }

  renderQuests(snap) {
    this.questSnap = snap;
    const e = this.el;
    if (!e.questList) return;
    this.applyLocaleLabels();
    const tab = this.questTab;
    [...e.questTabs.children].forEach((b) => {
      b.textContent = b.dataset.tab === 'main' ? t('quest.tab.main')
        : b.dataset.tab === 'sub' ? t('quest.tab.sub')
          : b.dataset.tab === 'materials' ? t('mat.tab')
            : b.dataset.tab === 'companions' ? t('companion.tab')
              : b.dataset.tab === 'research' ? t('quest.tab.research')
                : b.dataset.tab === 'daily' ? t('quest.tab.daily') : t('quest.tab.relics');
      b.classList.toggle('on', b.dataset.tab === tab);
      if (b.dataset.tab === tab && e.questTabs.scrollWidth > e.questTabs.clientWidth + 2 && b.scrollIntoView) {
        try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (err) { /* ignore */ }
      }
    });
    e.questDetail.classList.remove('relics', 'materials', 'companions', 'research', 'daily');
    e.questList.classList.remove('off');
    if (tab === 'companions') { this.renderCompanions(); return; }
    if (tab === 'relics') { this.renderRelics(); return; }
    if (tab === 'materials') { this.renderMaterials(); return; }
    if (tab === 'research') { this.renderResearch(); return; }
    if (tab === 'daily') { this.renderDaily(); return; }
    e.questList.classList.remove('off');
    e.questDetail.classList.remove('relics');
    const items = snap ? (tab === 'main' ? snap.main : snap.subs) : [];
    e.questList.innerHTML = '';
    if (!items.length) {
      e.questList.innerHTML = `<div class="qEmpty"><span class="dm">◆</span>${t(tab === 'main' ? 'quest.empty.main' : 'quest.empty.sub')}</div>`;
      e.questDetail.innerHTML = '';
      return;
    }
    if (!items.some((q) => q.id === this.questSel)) {
      // open on the mission in hand: tracked, then ready to report, then under way
      const pref = items.find((q) => q.id === (snap && snap.track))
        || items.find((q) => q.state === 'ready') || items.find((q) => q.state === 'active')
        || items.find((q) => q.state === 'available') || items[0];
      this.questSel = pref.id;
    }
    if (tab === 'main') {
      for (const q of items) e.questList.appendChild(this.questRow(q, tab));
    } else {
      const groups = [
        ['active', 'quest.group.active', (q) => q.state === 'active' || q.state === 'ready'],
        ['avail', 'quest.group.available', (q) => q.state === 'available'],
        ['done', 'quest.group.done', (q) => q.state === 'done'],
        ['locked', 'quest.group.locked', (q) => q.state === 'locked'],
      ];
      for (const [cls, key, test] of groups) {
        const list = items.filter(test);
        if (!list.length) continue;
        const h = document.createElement('div');
        h.className = `qGroup ${cls}`;
        h.innerHTML = `<span>${t(key)}</span><b>${list.length}</b>`;
        e.questList.appendChild(h);
        for (const q of list) e.questList.appendChild(this.questRow(q, tab));
      }
    }
    const q = items.find((x) => x.id === this.questSel) || items[0];
    this.renderDetail(q, tab);
  }

  questRow(q, tab) {
    const b = document.createElement('button');
    b.className = 'qItem' + (tab === 'sub' ? ' sub' : '') + (q.id === this.questSel ? ' sel' : '')
      + (q.state === 'locked' ? ' locked' : '') + (q.tracked ? ' tracked' : '')
      + (q.state === 'ready' ? ' ready' : '');
    b.dataset.id = q.id;
    b.type = 'button';
    const mk = tab === 'main' ? '◆' : '◇';
    const chase = q.tracked ? `<span class="tk">${t('quest.tracked')}</span>` : '';
    const prog = q.total ? ` <i>${q.progress}/${q.total}</i>` : '';
    b.innerHTML = `<span class="mk">${mk}</span><span class="ti">${t(q.titleKey)}${prog}</span>`
      + `<span class="st">${this.stateLabel(q.state)}${chase}</span>`;
    return b;
  }

  applyLocaleLabels() {
    this.el.questTitle.textContent = t('quest.title');
    this.el.questHint.textContent = t('quest.hint');
    if (this.el.questClose) this.el.questClose.setAttribute('aria-label', t('ui.close'));
  }

  // the button that changes what the tracker follows
  trackButton(q, snap) {
    const on = !!(q.tracked || (snap && snap.track === q.id));
    if (q.state === 'locked' || q.state === 'done') return '';
    return `<button type="button" class="qBtn${on ? ' on' : ''}" data-qact="track" data-qid="${q.id}">`
      + `${on ? t('quest.tracked') : t('quest.track')}</button>`;
  }

  rewardRow(q) {
    const list = q.rewards && q.rewards.length ? q.rewards : (q.rewardKeys || []).map((k) => ({ key: k }));
    if (!list.length) return '';
    let html = `<div class="qRewards">`;
    for (const r of list) html += `<span class="qReward">◆ ${t(r.key)}</span>`;
    html += `</div>`;
    return html;
  }

  renderDetail(q, tab) {
    const d = this.el.questDetail;
    if (!q) { d.innerHTML = ''; return; }
    const snap = this.questSnap || {};
    const locked = q.state === 'locked';
    let html = '';
    if (tab === 'main') {
      html += `<div class="ch">${this.chapterLabel(q.chapter)}</div>`;
      if (this.hero) html += `<div class="heroTag">${this.hero.name} · ${this.hero.element}</div>`;
      html += `<h3>${t(q.titleKey)}<span class="qState ${this.stateClass(q.state)}">${this.stateLabel(q.state)}</span></h3>`;
      html += `<div class="giver">${t('quest.main')}</div>`;
      html += `<div class="sum">${t(q.summaryKey)}</div>`;
      if (locked) {
        html += `<div class="sum" style="color:#8d8172">${t('quest.chapterLocked')}</div>`;
      } else {
        html += `<ul class="qObj">`;
        for (const o of q.objectives) {
          const num = o.counter ? `<span class="num">${t('quest.progress', { done: o.count, total: o.total })}</span>` : '';
          html += `<li class="${o.done ? 'done' : ''}"><span class="dm">${o.done ? '◆' : '◇'}</span><span>${t(o.key)}</span>${num}</li>`;
        }
        html += `</ul>`;
        const done = q.objectives.filter((o) => o.done).length;
        const pct = Math.round((done / Math.max(1, q.objectives.length)) * 100);
        html += `<div class="qBar"><i style="width:${pct}%"></i></div>`;
        if (q.rewards && q.rewards.length) {
          html += `<div class="qRewards">`;
          for (const r of q.rewards) html += `<span class="qReward">◆ ${t(r)}</span>`;
          html += `</div>`;
        }
        if (q.state !== 'done') html += `<div class="qAct">${this.trackButton(q, snap)}</div>`;
      }
    } else {
      html += `<div class="ch">${t('quest.tab.sub')}${q.regionKey ? ` · ${t(q.regionKey)}` : ''}</div>`;
      html += `<h3>${t(q.titleKey)}<span class="qState ${this.stateClass(q.state)}">${this.stateLabel(q.state)}</span></h3>`;
      html += `<div class="giver">${t('quest.giver')} ${t(q.giverNameKey)} <span class="sep">·</span> ${t(q.placeKey)}</div>`;
      html += `<div class="story">${t(q.storyKey)}</div>`;
      html += `<div class="sum">${t(q.summaryKey)}</div>`;
      if (locked) {
        html += `<div class="sum" style="color:#8d8172">${t('quest.subLocked')}</div>`;
      } else if (q.objectives && q.objectives.length) {
        html += `<ul class="qObj">`;
        for (const o of q.objectives) {
          const num = o.total > 1 ? `<span class="num">${t('quest.progress', { done: o.count, total: o.total })}</span>` : '';
          html += `<li class="${o.done ? 'done' : ''}"><span class="dm">${o.done ? '◆' : '◇'}</span><span>${t(o.key)}</span>${num}</li>`;
        }
        html += `</ul>`;
        const pct = Math.round(((q.progress || 0) / Math.max(1, q.total || 1)) * 100);
        html += `<div class="qBar"><i style="width:${pct}%"></i></div>`;
        html += this.rewardRow(q);
        html += `<div class="qAct">`;
        if (q.state === 'available') {
          html += `<button type="button" class="qBtn accept" data-qact="accept" data-qid="${q.id}">${t('quest.accept')}</button>`;
        } else if (q.state === 'ready') {
          html += `<div class="qNote ready">${t('quest.reportBack')}</div>`;
        }
        html += this.trackButton(q, snap);
        html += `</div>`;
        if (q.state === 'done') html += `<div class="qNote">${t('quest.doneNote')}</div>`;
        if (q.state === 'ready') html += `<div class="qNote">${t('quest.giverHint', { name: t(q.giverNameKey) })}</div>`;
      }
    }
    d.innerHTML = html;
  }

  // ------------------------------------------------------- the seven relics
  // the badge and the journal page: what the seven beasts' shards have become
  setRelics(snap) {
    this.relicSnap = snap;
    const e = this.el;
    if (e.relicCount && snap) {
      e.relicCount.textContent = `${snap.claimed}/${snap.total}`;
      if (e.relicBtn) e.relicBtn.classList.toggle('full', snap.fragments >= 7 - (snap.spent || 0));
    }
    if (this.questsOpen && this.questTab === 'relics') this.renderRelics();
  }

  relicSlot(it) {
    const r = it.id;
    const found = it.found;
    return `<div class="relicSlot${found ? ' found' : ''}">
      <span class="rim">${found ? '◈' : '◇'}</span>
      <span class="st">${found ? t('relic.state.claimed') : t('relic.state.hidden')}</span>
      <span class="nm">${t(`relic.${r}.name`)}</span>
      <span class="rg">${t(`beast.${r}.name`)} · ${t(`relic.${r}.where`)}</span>
    </div>`;
  }

  craftNeed(kind, snap, mats) {
    const w = kind === 'weapon';
    const r = w ? { need: 3, iron: 12, crystal: 6 } : { need: 4, frost: 12, sun: 6 };
    const frags = snap.fragments;
    const mark = (have, need) => `<span class="${have >= need ? 'ok' : 'no'}">${have}/${need}</span>`;
    const lines = [`${t('relic.craft.fragments')} ${mark(frags, r.need)}`];
    if (w) lines.push(`${t('relic.craft.iron')} ${mark(mats.iron || 0, r.iron)} · ${t('relic.craft.crystal')} ${mark(mats.crystal || 0, r.crystal)}`);
    else lines.push(`${t('relic.craft.frost')} ${mark(mats.frost || 0, r.frost)} · ${t('relic.craft.sun')} ${mark(mats.sun || 0, r.sun)}`);
    return lines.join('<br>');
  }

  renderRelics() {
    const snap = this.relicSnap;
    const e = this.el;
    if (!e.questDetail) return;
    e.questList.classList.add('off');
    e.questDetail.classList.add('relics');
    const mats = (this.relicMats && this.relicMats()) || { iron: 0, crystal: 0, frost: 0, sun: 0 };
    const s = snap || { claimed: 0, total: 7, fragments: 0, crafted: {}, items: [] };
    const items = s.items && s.items.length ? s.items : [];
    let html = `<div class="relicHead"><h3>${t('relic.title')}</h3><span class="relicCount">${t('relic.count', { n: s.claimed, total: s.total })} · ${t('relic.fragments', { n: s.fragments })}</span></div>`;
    html += `<div class="sum" style="margin:10px 0 6px">${t('relic.intro')}</div>`;
    html += `<div class="sum" style="margin:0 0 8px;font-size:11.5px;color:#8d8172">${t('relic.craft.note')}</div>`;
    html += `<div class="relicGrid">`;
    for (const it of items) html += this.relicSlot(it);
    if (!items.length) html += `<div class="qEmpty">${t('relic.empty')}</div>`;
    html += `</div>`;
    const canW = s.fragments >= 3 && (mats.iron || 0) >= 12 && (mats.crystal || 0) >= 6;
    const canA = s.fragments >= 4 && (mats.frost || 0) >= 12 && (mats.sun || 0) >= 6;
    html += `<div class="craftRow">`;
    html += `<div class="craftBox${s.crafted.weapon ? ' done' : ''}"><b>${t('relic.weapon.name')}</b>
      <div class="need">${s.crafted.weapon ? t('relic.craft.done') : this.craftNeed('weapon', s, mats)}</div>
      <button type="button" data-craft="weapon" ${s.crafted.weapon || !canW ? 'disabled' : ''}>${s.crafted.weapon ? t('relic.craft.forged') : t('relic.craft.button')}</button></div>`;
    html += `<div class="craftBox${s.crafted.armor ? ' done' : ''}"><b>${t('relic.armor.name')}</b>
      <div class="need">${s.crafted.armor ? t('relic.craft.done') : this.craftNeed('armor', s, mats)}</div>
      <button type="button" data-craft="armor" ${s.crafted.armor || !canA ? 'disabled' : ''}>${s.crafted.armor ? t('relic.craft.forged') : t('relic.craft.button')}</button></div>`;
    html += `</div>`;
    e.questDetail.innerHTML = html;
  }

  // ------------------------------------------------------- the materials bag
  // what the gathering has brought in: the three wild stocks at the top, the
  // ores of the older regions under them, and the purse beside the title
  setMaterials(mats) {
    this.matSnap = mats || this.matSnap;
    if (this.questsOpen && this.questTab === 'materials') this.renderMaterials();
  }

  matCard(id, big) {
    const m = this.matSnap || {};
    const n = m[id] || 0;
    return `<div class="matCard${big ? ' big' : ''}${n > 0 ? ' has' : ''}">
      <span class="ic">${t(`mat.${id}.icon`)}</span>
      <span class="nm">${t(`mat.${id}.name`)}</span>
      <b class="ct">${n}</b>
      <span class="src">${t(`mat.${id}.src`)}</span>
    </div>`;
  }

  renderMaterials() {
    const e = this.el;
    if (!e.questDetail) return;
    e.questList.classList.add('off');
    e.questDetail.classList.remove('relics');
    e.questDetail.classList.add('materials');
    const m = this.matSnap || {};
    let html = `<div class="relicHead"><h3>${t('mat.title')}</h3>
      <span class="relicCount">🪙 ${m.coins || 0} · ✦ ${m.shards || 0}</span></div>`;
    html += `<div class="sum" style="margin:10px 0 6px">${t('mat.intro')}</div>`;
    html += `<div class="ch" style="margin-top:12px">${t('mat.group.wild')}</div>`;
    html += `<div class="matGrid">${this.matCard('wood', true)}${this.matCard('stone', true)}${this.matCard('mana', true)}</div>`;
    html += `<div class="ch" style="margin-top:6px">${t('mat.group.ore')}</div>`;
    html += `<div class="matGrid">${this.matCard('iron')}${this.matCard('frost')}${this.matCard('sun')}${this.matCard('crystal')}</div>`;
    const bag = (this.questSnap && this.questSnap.bag) || {};
    const owned = Object.keys(bag).filter((k) => bag[k] > 0);
    if (owned.length) {
      html += `<div class="ch" style="margin-top:6px">${t('quest.bag.title')}</div>`;
      html += `<div class="matGrid">`;
      for (const k of owned) {
        html += `<div class="matCard big has"><span class="ic">${t(`qitem.${k}.icon`)}</span>`
          + `<span class="nm">${t(`qitem.${k}.name`)}</span><b class="ct">${bag[k]}</b>`
          + `<span class="src">${t(`qitem.${k}.use`)}</span>`
          + `<button type="button" class="qBtn use" data-qact="use" data-qid="${k}">${t('quest.bag.use')}</button></div>`;
      }
      html += `</div>`;
    }
    if (this.lifePanels) html += this.lifePanels();
    html += `<div class="matNote">${t('mat.note')}</div>`;
    e.questDetail.innerHTML = html;
  }

  // ------------------------------------------------- magic research (M5)
  setResearch(snap) {
    this.researchSnap = snap;
    if (this.questsOpen && this.questTab === 'research') this.renderResearch();
  }

  renderResearch() {
    const e = this.el;
    if (!e.questDetail) return;
    e.questList.classList.add('off');
    e.questDetail.classList.remove('relics', 'materials', 'companions', 'daily');
    e.questDetail.classList.add('research');
    const s = this.researchSnap || { branches: [], nodes: [], unlocked: 0, total: 0, resources: { coins: 0, shards: 0, fragments: 0, mats: {} } };
    const res = s.resources || {};
    const rm = res.mats || {};
    let html = `<div class="relicHead"><h3>${t('research.page.title')}</h3>`
      + `<span class="relicCount">${t('research.page.count', { n: s.unlocked, total: s.total })}</span></div>`;
    html += `<div class="resRes">🪙 ${res.coins || 0} · ✦ ${res.shards || 0} · ◈ ${res.fragments || 0} · ${t('mat.mana.name')} ${rm.mana || 0} · ${t('mat.crystal.name')} ${rm.crystal || 0}</div>`;
    html += `<div class="sum" style="margin:8px 0 6px">${t('research.page.intro')}</div>`;
    html += `<div class="resBranches">`;
    for (const b of s.branches) {
      html += `<div class="resBranch b-${b.id}"><div class="resBranchHead"><b>${b.name}</b><span>${b.desc}</span></div>`;
      for (const n of s.nodes.filter((x) => x.branch === b.id)) {
        const cls = n.state === 'unlocked' ? 'unlocked' : n.state === 'available' ? 'available' : 'locked';
        let act = '';
        if (n.state === 'unlocked') act = `<span class="resDone">${t('research.state.unlocked')}</span>`;
        else if (n.state === 'available') {
          act = `<button type="button" class="qBtn accept resBtn" data-research="${n.id}" ${n.affordable ? '' : 'disabled'}>${n.affordable ? t('research.btn.unlock') : t('research.btn.short')}</button>`;
        } else act = `<span class="resLocked">${t('research.prereq', { names: (n.prereq || []).join(' · ') })}</span>`;
        html += `<div class="resNode ${cls}" data-node="${n.id}"><div class="resNodeHead"><span class="ri">${n.icon}</span><b>${n.name}</b>${!n.affordable && n.state === 'available' ? `<span class="resState no">${t('research.state.short')}</span>` : ''}<span class="resState">${t(`research.state.${n.state}`)}</span></div>`
          + `<div class="resEffect">${n.effect}</div><div class="resDesc">${n.desc}</div>`
          + `<div class="resCost">${(n.cost || []).join(' · ')}</div><div class="resAct">${act}</div></div>`;
      }
      html += `</div>`;
    }
    html += `</div>`;
    e.questDetail.innerHTML = html;
  }

  // ------------------------------------------------- daily commissions (M5)
  setDaily(snap) {
    this.dailySnap = snap;
    if (this.questsOpen && this.questTab === 'daily') this.renderDaily();
  }

  renderDaily() {
    const e = this.el;
    if (!e.questDetail) return;
    e.questList.classList.add('off');
    e.questDetail.classList.remove('relics', 'materials', 'companions', 'research');
    e.questDetail.classList.add('daily');
    const s = this.dailySnap;
    if (!s) { e.questDetail.innerHTML = ''; return; }
    let html = `<div class="relicHead"><h3>${t('daily.page.title')}</h3>`
      + `<span class="relicCount">${t('daily.count', { done: s.doneToday, total: s.totalToday })}</span></div>`;
    html += `<div class="dailyMeta"><span>${t('daily.date', { date: s.date })}</span><span>${t('daily.totalDone', { n: s.totalDone })}</span></div>`;
    html += `<div class="sum" style="margin:8px 0 8px">${s.intro}</div>`;
    html += `<div class="dailyGrid">`;
    for (const it of s.list) {
      html += `<div class="dailyCard ${it.state}" data-day="${it.id}"><div class="dcHead"><span class="dcState">${it.stateLabel}</span><b>${it.title}</b></div>`
        + `<div class="dcDesc">${it.desc}</div>`
        + `<div class="dcBar"><i style="width:${it.pct}%"></i><span>${it.count}/${it.need}</span></div>`
        + `<div class="dcReward">${it.rewardText}</div>`;
      if (it.canAccept) html += `<button type="button" class="qBtn accept" data-daily="accept" data-id="${it.id}">${t('daily.btn.accept')}</button>`;
      else if (it.canDeliver) {
        html += `<button type="button" class="qBtn accept" data-daily="deliver" data-id="${it.id}" ${it.deliverOk ? '' : 'disabled'}>${t('daily.btn.deliver')}</button>`;
        if (it.deliverNote) html += `<div class="dcNote">${it.deliverNote}</div>`;
      } else if (it.canClaim) html += `<button type="button" class="qBtn accept" data-daily="claim" data-id="${it.id}">${t('daily.btn.claim')}</button>`;
      else if (it.done) html += `<div class="dcNote done">${t('daily.doneNote')}</div>`;
      else html += `<div class="dcNote">${t('daily.activeNote')}</div>`;
      html += `</div>`;
    }
    html += `</div>`;
    html += `<div class="dailyFoot"><button type="button" class="qBtn" data-daily="refresh">${s.refresh}</button><span class="dcNote">${s.note}</span></div>`;
    e.questDetail.innerHTML = html;
  }

  // ------------------------------------------------------- the companions (M4)
  // what the journal's 동료·부대 tab and the HUD's party strip draw
  setCompanions(snap) {
    this.compSnap = snap;
    if (this.questsOpen && this.questTab === 'companions') this.renderCompanions();
  }

  compStateLabel(c) {
    if (c.active) return t('companion.state.active');
    return c.trust >= 50 ? t('companion.state.waiting') : t('companion.state.idle');
  }

  renderCompanions() {
    const e = this.el;
    if (!e.questDetail) return;
    e.questList.classList.add('off');
    e.questDetail.classList.remove('relics', 'materials');
    e.questDetail.classList.add('companions');
    const s = this.compSnap || { companions: [], party: [], max: 2, joinAt: 50 };
    const list = s.companions || [];
    const n = (s.party || []).length;
    let html = `<div class="relicHead"><h3>${t('companion.title')}</h3>`
      + `<span class="relicCount">${t('companion.party', { n, max: s.max || 2 })}</span></div>`;
    html += `<div class="sum" style="margin:8px 0 6px">${t('companion.intro')}</div>`;
    html += `<div class="compGrid">`;
    for (const c of list) {
      const val = Math.max(0, Math.min(100, c.trust || 0));
      const tier = c.tierName || t(`companion.tier.${c.tier || 0}`);
      let btn;
      if (c.active) {
        btn = `<button type="button" class="compBtn on" data-comp="dismiss:${c.id}">${t('companion.btn.dismiss')}</button>`;
      } else if ((c.trust || 0) >= (s.joinAt || 50)) {
        btn = c.canJoin
          ? `<button type="button" class="compBtn join" data-comp="join:${c.id}">${t('companion.btn.join')}</button>`
          : `<button type="button" class="compBtn" disabled>${t('companion.btn.full')}</button>`;
      } else {
        btn = `<button type="button" class="compBtn" disabled>${t('companion.btn.locked', { need: s.joinAt || 50 })}</button>`;
      }
      html += `<div class="compCard${c.active ? ' active' : ''}${(c.trust || 0) >= (s.joinAt || 50) ? ' ready' : ''}" data-id="${c.id}">`
        + `<div class="compHead"><span class="compIcon">${c.icon || '✦'}</span>`
        + `<span class="compName">${c.name}</span>`
        + `<span class="compState${c.active ? ' on' : ''}">${this.compStateLabel(c)}</span></div>`
        + `<span class="compTitle">${c.title || ''}</span>`
        + `<div class="compRole">${c.role || ''}</div>`
        + `<div class="compTrait">${c.trait || ''}</div>`
        + `<div class="compTrustRow"><span class="lb">${t('companion.trust')}</span>`
        + `<div class="compBar"><i style="width:${val}%"></i></div><b class="val">${val}</b></div>`
        + `<div class="compTier">${tier} · ${c.active ? t('companion.cond.active') : (c.trust || 0) >= (s.joinAt || 50) ? t('companion.cond.ok') : t('companion.cond.locked', { trust: val, need: s.joinAt || 50 })}</div>`
        + `<div class="compStanceRow"><span class="lb">${t('command.stance.title')}</span>`
        + STANCE_IDS.map((st) => `<button type="button" class="compStance${(c.stance || 'auto') === st ? ' on' : ''}"`
          + ` data-stance="${st}" data-id="${c.id}" title="${t(`command.stance.${st}.note`)}">${t(`command.stance.${st}`)}</button>`).join('')
        + `</div>`
        + `<div class="compBtnRow">${btn}</div>`
        + `</div>`;
    }
    if (!list.length) html += `<div class="qEmpty">${t('companion.empty')}</div>`;
    html += `</div>`;
    html += `<div class="compNote">${t('companion.lock.note')}</div>`;
    e.questDetail.innerHTML = html;
  }

  // the HUD's mini status for the companions walking with him
  setParty(snap) {
    this.partySnap = snap;
    this.renderParty();
  }

  renderParty() {
    const box = this.el.partyHud;
    if (!box) return;
    const party = (this.partySnap && this.partySnap.party) || [];
    if (!party.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = party.map((p) => `<div class="pc" data-id="${p.id}">`
      + `<span class="ic">${p.icon || '✦'}</span>`
      + `<span class="nm">${p.name}</span>`
      + `<span class="bar"><i style="width:${Math.max(0, Math.min(100, p.trust || 0))}%"></i></span>`
      + `</div>`).join('');
  }

  // ------------------------------------------------------- the commands (M4)
  // 지령: one compact bar under the party strip on a PC, a ⚔ button on a phone,
  // a round wheel on G. Every tile shows the order's name, its cooldown count
  // and — while it holds — the seconds it has left as a draining line.
  setCommand(snap) {
    this.cmdSnap = snap;
    this.renderCommand();
  }

  setCommandVisible(on) {
    if (this.cmdVisible === !!on) return;
    this.cmdVisible = !!on;
    if (!on) { this.closeWheel(); this.closeStrip(); }
    this.renderCommand();
  }

  cmdShowOn() { return !!(this.cmdVisible && this.cmdSnap && this.cmdSnap.party > 0); }
  wheelIds() { return ['free', 'assault', 'bulwark', 'focus', 'retreat', 'support']; }
  isWheelOpen() { return this.wheelOpen; }

  renderCommand() {
    const e = this.el;
    const s = this.cmdSnap;
    if (!e.cmdBar) return;
    const show = this.cmdShowOn();
    const touch = document.body.classList.contains('touch');
    e.cmdBar.classList.toggle('hidden', !(show && !touch));
    if (e.cmdBtn) e.cmdBtn.classList.toggle('hidden', !(show && touch));
    if (!show) {
      if (this.wheelOpen) this.closeWheel();
      if (this.stripOpen) this.closeStrip();
      return;
    }
    const key = `${s.list.map((x) => x.id + ':' + x.name).join('|')}#${document.documentElement.lang}`;
    if (!this._cmdRows || this._cmdKey !== key) this.buildCommandTiles();
    if (e.cmdTitle) e.cmdTitle.textContent = t('command.title');
    const act = s.list.find((c) => c.id === s.id) || s.list[0];
    if (e.cmdBtn) {
      e.cmdBtn.classList.toggle('on', s.id !== 'free');
      e.cmdBtn.style.setProperty('--c', act.color);
      if (e.cmdBtnSt) {
        e.cmdBtnSt.textContent = s.id === 'free' ? act.name : `${act.name} ${Math.ceil(s.left)}s`;
      }
    }
    for (const c of s.list) {
      const on = c.id === s.id;
      const row = this._cmdRows && this._cmdRows[c.id];
      if (row) {
        row.classList.toggle('on', on);
        row.classList.toggle('cool', !on && !c.ready);
        const cd = row.querySelector('.cd');
        if (cd) cd.textContent = on ? `${Math.ceil(c.left)}s` : (c.ready ? '' : `${Math.ceil(c.cd)}`);
        const tm = row.querySelector('.tm');
        if (tm) tm.style.width = on && c.dur > 0 ? `${Math.max(0, Math.min(100, (c.left / c.dur) * 100)).toFixed(1)}%` : '0%';
        row.title = `${c.name} — ${c.desc}`;
      }
      const tile = this._stripTiles && this._stripTiles[c.id];
      if (tile) {
        tile.classList.toggle('on', on);
        tile.classList.toggle('cool', !on && !c.ready);
        const cd = tile.querySelector('.cd');
        if (cd) cd.textContent = on ? `${Math.ceil(c.left)}s` : (c.ready ? '' : `${Math.ceil(c.cd)}`);
      }
      const seg = this._cwTiles && this._cwTiles[c.id];
      if (seg) {
        seg.classList.toggle('on', on);
        seg.classList.toggle('cool', !on && !c.ready);
        const cd = seg.querySelector('.cd');
        if (cd) cd.textContent = on ? `${Math.ceil(c.left)}s` : (c.ready ? '' : `${Math.ceil(c.cd)}s`);
      }
    }
    if (this.wheelOpen) this.renderWheel();
  }

  buildCommandTiles() {
    const e = this.el;
    const s = this.cmdSnap;
    if (!s) return;
    this._cmdKey = `${s.list.map((x) => x.id + ':' + x.name).join('|')}#${document.documentElement.lang}`;
    this._cmdRows = {};
    this._stripTiles = {};
    this._cwTiles = {};
    if (e.cmdList) {
      e.cmdList.innerHTML = '';
      for (const c of s.list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cc';
        b.dataset.cmd = c.id;
        b.style.setProperty('--c', c.color);
        b.innerHTML = `<i>${c.icon}</i><span class="nm">${c.name}</span><span class="cd"></span><span class="tm"></span>`;
        e.cmdList.appendChild(b);
        this._cmdRows[c.id] = b;
      }
    }
    if (e.cmdStrip) {
      e.cmdStrip.innerHTML = '';
      for (const c of s.list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cs';
        b.dataset.cmd = c.id;
        b.style.setProperty('--c', c.color);
        b.innerHTML = `<span class="ic">${c.icon}</span><span class="nm">${c.name}</span><span class="cd"></span>`;
        e.cmdStrip.appendChild(b);
        this._stripTiles[c.id] = b;
      }
    }
    if (e.cwSegs) {
      e.cwSegs.innerHTML = '';
      const ring = s.list.filter((c) => c.id !== 'free');
      ring.forEach((c, i) => {
        const a = (i * (360 / ring.length)) - 90;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cwSeg';
        b.dataset.cmd = c.id;
        b.style.setProperty('--c', c.color);
        b.style.transform = `rotate(${a}deg) translate(96px) rotate(${-a}deg)`;
        b.innerHTML = `<span class="ic">${c.icon}</span><span class="nm">${c.name}</span><span class="cd"></span>`;
        e.cwSegs.appendChild(b);
        this._cwTiles[c.id] = b;
      });
    }
    if (e.cwCenterLb) e.cwCenterLb.textContent = t('command.free.name');
    if (e.cwKeys) e.cwKeys.textContent = t('command.wheel.keys');
  }

  renderWheel() {
    const e = this.el;
    const s = this.cmdSnap;
    if (!e.cmdWheel || !s) return;
    const ids = this.wheelIds();
    const sel = ids[this.wheelSel] || 'free';
    const item = s.list.find((c) => c.id === sel) || s.list[0];
    for (const id of ids) {
      const tile = this._cwTiles && this._cwTiles[id];
      if (tile) tile.classList.toggle('sel', id === sel);
    }
    if (e.cwCenter) e.cwCenter.classList.toggle('sel', sel === 'free');
    if (e.cwName) e.cwName.textContent = item.name;
    if (e.cwDesc) e.cwDesc.textContent = item.desc;
    if (e.cwMeta) {
      const bits = [];
      if (item.dur > 0) bits.push(t('command.dur', { s: item.dur }));
      bits.push(item.cdBase > 0 ? t('command.cd', { s: item.cdBase }) : t('command.cd.none'));
      e.cwMeta.textContent = bits.join(' · ');
    }
  }

  openWheel() {
    if (!this.cmdShowOn()) return false;
    const s = this.cmdSnap;
    const ids = this.wheelIds();
    this.wheelSel = Math.max(0, ids.indexOf(s.id));
    this.wheelOpen = true;
    this.closeStrip();
    if (this.el.cmdWheel) this.el.cmdWheel.classList.remove('hidden');
    this.renderWheel();
    return true;
  }

  closeWheel() {
    const was = this.wheelOpen;
    this.wheelOpen = false;
    if (this.el.cmdWheel) this.el.cmdWheel.classList.add('hidden');
    return was;
  }

  toggleWheel() { if (this.wheelOpen) { this.closeWheel(); return false; } return this.openWheel(); }

  nudgeWheel(d) {
    if (!this.wheelOpen) return false;
    const ids = this.wheelIds();
    this.wheelSel = (this.wheelSel + (d || 1) + ids.length) % ids.length;
    this.renderWheel();
    return true;
  }

  wheelPick() {
    if (!this.wheelOpen) return false;
    const id = this.wheelIds()[this.wheelSel] || 'free';
    this.closeWheel();
    if (this.onCommand) this.onCommand(id, 'wheel');
    return true;
  }

  openStrip() {
    const e = this.el;
    if (!e.cmdStrip || !this.cmdShowOn()) return false;
    this.stripOpen = true;
    this.closeWheel();
    this.renderCommand();
    e.cmdStrip.classList.remove('hidden');
    document.body.classList.add('commanding');
    const vw = window.innerWidth, vh = window.innerHeight;
    if (vw >= vh) {
      e.cmdStrip.style.left = '50%';
      e.cmdStrip.style.right = 'auto';
      e.cmdStrip.style.top = 'auto';
      e.cmdStrip.style.bottom = 'calc(104px + env(safe-area-inset-bottom, 0px))';
      e.cmdStrip.style.transform = 'translateX(-50%)';
    } else {
      const r = e.cmdBtn ? e.cmdBtn.getBoundingClientRect() : { bottom: 140 };
      e.cmdStrip.style.left = 'auto';
      e.cmdStrip.style.transform = 'none';
      e.cmdStrip.style.bottom = 'auto';
      e.cmdStrip.style.right = 'calc(14px + env(safe-area-inset-right, 0px))';
      e.cmdStrip.style.top = `${Math.round(r.bottom + 8)}px`;
    }
    return true;
  }

  closeStrip() {
    const was = this.stripOpen;
    this.stripOpen = false;
    if (this.el.cmdStrip) this.el.cmdStrip.classList.add('hidden');
    document.body.classList.remove('commanding');
    return was;
  }

  toggleStrip() { if (this.stripOpen) { this.closeStrip(); return false; } return this.openStrip(); }

  // the small always-on tracker on the right of the HUD: the mission in hand,
  // its current step, and how far along that step is
  applyTracker(snap) {
    const box = this.el.tracker;
    if (!box) return;
    const tr = snap && snap.tracker;
    if (!tr) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const kick = tr.kickerKey ? t(tr.kickerKey) : '';
    box.querySelector('.k').textContent = tr.kind === 'sub' ? `${kick} · ${t(tr.giverKey || 'quest.sub')}` : kick;
    box.querySelector('.t').textContent = t(tr.titleKey);
    const g = box.querySelector('.g');
    if (g) {
      const who = tr.giverNameKey ? t(tr.giverNameKey) : '';
      g.textContent = who ? `${t('quest.giver')} ${who}` : '';
      g.classList.toggle('hidden', !who);
    }
    const o = box.querySelector('.o');
    if (tr.state === 'ready') {
      o.innerHTML = `◆ ${t('quest.reportBack')}`;
      o.classList.remove('done');
      return;
    }
    const count = tr.total > 1 ? ` <b>${tr.count}/${tr.total}</b>` : '';
    o.innerHTML = `${tr.kind === 'sub' ? '◇' : '◇'} ${t(tr.objectiveKey)}${count}`;
    o.classList.remove('done');
  }

  setPrologueActive(on) {
    this.prologueActive = !!on;
    if (on && this.el.tracker) this.el.tracker.classList.add('hidden');
  }

  showToast(title, sub, ms = 4200) {
    const b = this.el.toast;
    if (!b) return;
    b.querySelector('.tt').textContent = title;
    b.querySelector('.ts').textContent = sub || '';
    b.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => b.classList.remove('show'), ms);
  }

  applyGlideSlot() {
    const g = this.el.glide;
    if (!g) return;
    const unlocked = !!(this.questSnap && this.questSnap.glide);
    g.classList.toggle('locked', !unlocked);
    g.classList.toggle('deployed', !!(this.glideDeployed && unlocked));
    g.querySelector('.key').textContent = 'Space';
    const label = unlocked ? t('glide.slot') : t('glide.locked');
    g.title = label;
    g.setAttribute('aria-label', label);
  }

  setGlideState(unlocked, deployed) {
    this.glideState = { unlocked, deployed };
    this.glideDeployed = deployed;
    if (!this.questSnap) this.questSnap = { glide: unlocked };
    else this.questSnap.glide = unlocked;
    this.applyGlideSlot();
  }

  setViewLabel(mode) {
    this.viewModeLabel = mode;
    const b = this.el.btnView;
    if (b) {
      const span = b.querySelector('span:last-child');
      if (span) span.textContent = mode === 'first' ? t('touch.view.first') : t('touch.view.third');
      b.classList.toggle('on', mode === 'first');
      b.title = mode === 'first' ? t('view.hint.first') : t('view.hint.third');
    }
    if (this.el.viewSeg) {
      [...this.el.viewSeg.children].forEach((c) => c.classList.toggle('on', c.dataset.v === mode));
    }
  }

  setLock(on) {
    this.lockState = !!on;
    const b = this.el.btnLock;
    if (b) {
      b.classList.toggle('on', !!on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const span = b.querySelector('span:last-child');
      if (span) span.textContent = on ? t('touch.lock.on') : t('touch.lock');
    }
  }

  // the crosshair belongs to the first-person eye: it marks where the bolt goes
  setReticle(on) {
    const r = this.el.reticle;
    if (!r) return;
    r.classList.toggle('on', !!on);
    this.reticleOn = !!on;
  }

  // a red arc on the edge the blow came from (deg: 0 ahead, +right)
  hurtDir(deg) {
    const d = this.el.hurtDir;
    if (!d) return;
    const arc = d.querySelector('i');
    if (arc) arc.style.transform = `translate(-50%,-50%) rotate(${Math.round(deg)}deg)`;
    d.classList.add('on');
    clearTimeout(this._hurtDirTimer);
    this._hurtDirTimer = setTimeout(() => d.classList.remove('on'), 780);
  }

  refreshTouchLabels() {
    const set = (el, key) => {
      if (!el || !key) return;
      const s = el.querySelector('span:last-child');
      if (s) s.textContent = t(key);
    };
    set(this.el.btnJump, 'touch.jump');
    set(this.el.btnFire, 'touch.fire');
    set(this.el.btnMeteor, 'touch.meteor');
    set(this.el.btnSlide, 'touch.slide');
    set(this.el.btnTalk, 'touch.talk');
    set(this.el.btnBow, 'touch.bow');
    set(this.el.btnBuild, 'build.touch');
    if (this.bowOn) set(this.el.btnFire, 'touch.shoot');
    if (this.el.btnSkill1) set(this.el.btnSkill1, 'skill.storm');
    if (this.el.btnSkill2) set(this.el.btnSkill2, 'skill.lance');
    if (this.el.spells && this.el.spells.bow) {
      const sp = this.el.spells.bow;
      const label = t('bow.slot');
      sp.title = this.bowUnlocked ? `${label} · T` : t('bow.locked');
      sp.setAttribute('aria-label', label);
    }
    if (this.bossSkills) this.setBossSkills(this.bossSkills);
    if (this.viewModeLabel) this.setViewLabel(this.viewModeLabel);
    this.setLock(this.lockState || false);
  }

  // the ember bow: Asel's gift. Before he hands it over the phone button and the
  // desktop slot stay out of reach; the moment it is given both light up
  setBowUnlocked(on) {
    const unlocked = !!on;
    if (this.bowUnlocked === unlocked) return;
    this.bowUnlocked = unlocked;
    const sp = this.el.spells && this.el.spells.bow;
    if (sp) {
      sp.classList.toggle('locked', !unlocked);
      sp.classList.toggle('ready', unlocked);
      const label = t('bow.slot');
      sp.title = unlocked ? `${label} · T` : t('bow.locked');
      sp.setAttribute('aria-label', label);
    }
    if (this.el.btnBow) this.el.btnBow.classList.toggle('hidden', !unlocked);
    if (!unlocked) this.setBowState(false);
    else {
      const b = this.el.btnBow;
      if (b) {
        const s = b.querySelector('span:last-child');
        if (s) s.textContent = t('touch.bow');
      }
    }
  }

  // the bow takes the place of the spell in the hand: the fire button looses it
  setBowState(on) {
    if (on && this.bowUnlocked === false) on = false;
    this.bowOn = !!on;
    const e = this.el;
    if (e.btnBow) e.btnBow.classList.toggle('on', !!on);
    if (e.btnFire) {
      const s = e.btnFire.querySelector('span:last-child');
      if (s) s.textContent = t(on ? 'touch.shoot' : 'touch.fire');
      const ic = e.btnFire.querySelector('.ic');
      if (ic) ic.textContent = on ? '🏹' : '🔥';
    }
    if (e.btnBow) {
      const s = e.btnBow.querySelector('span:last-child');
      if (s) s.textContent = t(on ? 'touch.bow.on' : 'touch.bow');
    }
  }

  setTouchMode(on) {
    this.el.touch.classList.toggle('hidden', !on);
    // the round buttons carry the spells on a touch screen; the key bar is a
    // PC hint and would sit under them on a phone
    document.body.classList.toggle('touch', !!on);
  }

  setHp(hp, max) {
    const f = this.el.hpFill;
    if (!f) return;
    const k = Math.max(0, Math.min(1, hp / Math.max(1, max)));
    f.style.width = (k * 100).toFixed(1) + '%';
    if (this.el.vitals) this.el.vitals.classList.toggle('low', k < 0.32);
  }

  // the frost ridge's breath: the bar appears with the mountain trait and
  // greys out while he is winded
  setStamina(v, show) {
    if (!this.el.stamFill) return;
    const on = !!show;
    const pct = Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10;
    const key = (on ? 1 : 0) + '|' + (on && v < 0.32 ? 1 : 0) + '|' + pct;
    if (this._stamKey === key) return;
    this._stamKey = key;
    if (this.el.vitals) {
      this.el.vitals.classList.toggle('mountain', on);
      this.el.vitals.classList.toggle('winded', on && v < 0.32);
    }
    this.el.stamFill.style.width = pct.toFixed(1) + '%';
  }

  // the Ash Dunes' heat: the bar appears with the desert trait and burns red
  // once the mage is scorched
  setHeat(v, show, overheat = false) {
    if (!this.el.heatFill) return;
    const on = !!show;
    const pct = Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10;
    const key = (on ? 1 : 0) + '|' + (on && !!overheat ? 1 : 0) + '|' + pct;
    if (this._heatKey === key) return;
    this._heatKey = key;
    if (this.el.vitals) {
      this.el.vitals.classList.toggle('desert', on);
      this.el.vitals.classList.toggle('scorched', on && !!overheat);
    }
    this.el.heatFill.style.width = pct.toFixed(1) + '%';
  }

  setPurse(coins, shards) {
    if (this.el.coinTxt) this.el.coinTxt.textContent = String(coins);
    if (this.el.shardTxt) this.el.shardTxt.textContent = String(shards);
    if (this.onPurse) { try { this.onPurse(coins, shards); } catch (e) { /* ignore */ } }
  }

  // the keeper is struck: a red edge creeps in and falls away
  hurt(power = 1) {
    const d = this.el.dmg;
    if (!d) return;
    d.style.transition = 'none';
    d.style.opacity = String(Math.min(0.95, 0.35 + 0.55 * power));
    requestAnimationFrame(() => {
      d.style.transition = 'opacity .5s ease-out';
      d.style.opacity = '0';
    });
  }

  // fallen: the world goes dark, then the camp returns
  veil(on) {
    if (!this.el.downVeil) return;
    this.el.downVeil.classList.toggle('on', !!on);
  }

  // stepping through the rock: a black breath over the screen, 0 = clear
  caveFade(v) {
    const el = this.el.caveVeil;
    if (!el) return;
    el.style.opacity = String(Math.max(0, Math.min(1, Number(v) || 0)));
  }

  progress(pct, label) {
    this.el.bootBar.style.right = (100 - Math.round(pct * 100)) + '%';
    if (label) this.el.bootStatus.textContent = label;
  }

  ready(fineText) {
    this.el.startBtn.disabled = false;
    this.el.bootStatus.textContent = '대륙이 눈을 뜨기를 기다립니다.';
    if (fineText) this.el.fine.textContent = fineText;
  }

  // the loading veil lifts onto the title screen
  hideBoot() {
    const b = this.el.boot;
    b.style.pointerEvents = 'none';
    b.style.transition = 'opacity 1.25s ease';
    b.style.opacity = '0';
    setTimeout(() => b.classList.add('hidden'), 1300);
  }

  start() {
    this.el.boot.style.transition = 'opacity .8s ease';
    this.el.boot.style.opacity = '0';
    setTimeout(() => this.el.boot.classList.add('hidden'), 820);
    this.el.hud.classList.remove('hidden');
  }

  setRegion(name, trait) {
    if (!this.el.region) return;
    this.el.regionName.textContent = name;
    this.el.regionTrait.textContent = trait;
    this.el.region.classList.remove('flash');
    void this.el.region.offsetWidth;
    this.el.region.classList.add('flash');
  }

  setStorm(v) {
    if (!this.el.storm) return;
    this.el.storm.style.opacity = Math.max(0, Math.min(0.75, v * 0.8)).toFixed(2);
  }

  setFps(fps, quality) {
    this.el.fpsTxt.textContent = `${Math.round(fps)} fps`;
    this.el.qTxt.textContent = quality;
  }

  setQualityLabel(q) {
    this.el.qTxt.textContent = { ultra: '최저', low: '낮음', medium: '보통', high: '높음' }[q] || q;
  }

  setQualityButtons(q) {
    [...this.el.qSeg.children].forEach((c) => c.classList.toggle('on', c.dataset.q === q));
  }

  openSettings() {
    this.el.settings.classList.remove('hidden');
    if (this.onSettingsOpen) this.onSettingsOpen();
  }
  closeSettings() {
    this.el.settings.classList.add('hidden');
    if (this.onSettingsClose) this.onSettingsClose();
  }
  get settingsOpen() { return !this.el.settings.classList.contains('hidden'); }

  setCooldown(which, frac) {
    const sp = this.el.spells[which];
    if (!sp) return;
    const f = Math.max(0, Math.min(1, Number(frac) || 0));
    // idle cooldowns repaint nothing: the same value is written sixty times a second otherwise
    const q = Math.round(f * 500);
    if (!this._cdKey) this._cdKey = {};
    if (this._cdKey[which] === q) return;
    this._cdKey[which] = q;
    const cd = sp.querySelector('.cd');
    cd.style.transform = `scaleY(${f})`;
    sp.classList.toggle('ready', f <= 0.001 && !sp.classList.contains('locked'));
    // the phone button dims for the same time, so casting there reads as well
    const b = which === 'fire' ? this.el.btnFire : which === 'meteor' ? this.el.btnMeteor : which === 'storm' ? this.el.btnSkill1 : which === 'lance' ? this.el.btnSkill2 : null;
    if (b) {
      b.classList.toggle('cooling', f > 0.02);
      b.style.setProperty('--cd', Math.round(f * 360) + 'deg');
    }
  }

  // ------------------------------------------------------------ M6 · the boss bar
  setBoss(info) {
    const e = this.el;
    if (!e.bossBar) return;
    if (!info || !info.active) {
      if (this.bossOn) {
        e.bossBar.classList.add('hidden');
        document.body.classList.remove('bossfight');
        this.bossOn = false;
      }
      return;
    }
    if (!this.bossOn || this.bossId !== info.id) {
      e.bossBar.classList.remove('hidden');
      document.body.classList.add('bossfight');
      this.bossOn = true;
      this.bossId = info.id;
    }
    e.bossBar.classList.toggle('phase2', info.kind === 'final' && /2\s*\/\s*2/.test(info.phase || ''));
    if (e.bossKicker) e.bossKicker.textContent = info.kicker || '';
    if (e.bossName) e.bossName.textContent = info.name || '';
    if (e.bossTitle) e.bossTitle.textContent = info.title || '';
    if (e.bossPhase) e.bossPhase.textContent = info.phase || '';
    if (e.bossFill) e.bossFill.style.width = `${Math.max(0, Math.min(100, (info.hp / Math.max(1, info.hpMax)) * 100)).toFixed(1)}%`;
    if (e.bossWeak) e.bossWeak.textContent = info.weak || '';
    if (e.bossStatus) {
      e.bossStatus.textContent = info.status || '';
      e.bossStatus.className = `bbStatus ${info.statusCls || ''}`;
    }
    this.bossInfo = info;
  }

  // the two spells the story's wardens teach (1 · 화염 폭풍, 2 · 화염 창)
  setBossSkills(skills) {
    this.bossSkills = { storm: false, lance: false, ...(skills || {}) };
    const apply = (which, id, btn, labelKey) => {
      const sp = this.el.spells[which];
      if (sp) {
        const on = !!this.bossSkills[id];
        sp.classList.toggle('locked', !on);
        sp.classList.toggle('ready', on);
        const label = t(labelKey);
        sp.title = on ? label : t('boss.skill.notYet');
        sp.setAttribute('aria-label', label);
      }
      if (btn) {
        btn.classList.toggle('hidden', !this.bossSkills[id]);
        const lb = btn.querySelector('span:last-child');
        if (lb) lb.textContent = t(labelKey);
      }
    };
    apply('storm', 'storm', this.el.btnSkill1, 'skill.storm');
    apply('lance', 'lance', this.el.btnSkill2, 'skill.lance');
  }

  hint(text, ms = 5200) {
    // the journal is a page of its own: no world hint is written under it
    if (this.questsOpen) return;
    const h = this.el.hint;
    h.textContent = text;
    h.classList.remove('hidden');
    h.style.opacity = '1';
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => {
      h.style.opacity = '0';
      setTimeout(() => h.classList.add('hidden'), 700);
    }, ms);
  }

  showPrompt(text, label) {
    if (!text) {
      if (this._promptText === null) return;
      this._promptText = null;
      this._promptLabel = null;
      this.el.prompt.classList.remove('show');
      this.el.btnTalk.classList.add('hidden');
      this.talkAvailable = false;
      return;
    }
    // the probe runs every frame: write the prompt only when it actually changes
    if (this._promptText === text && this._promptLabel === (label || '대화')) return;
    this._promptText = text;
    this._promptLabel = label || '대화';
    this.el.prompt.textContent = text;
    this.el.prompt.classList.add('show');
    this.el.btnTalk.classList.remove('hidden');
    const span = this.el.btnTalk.querySelector('span:last-child');
    if (span) span.textContent = label || '대화';
    this.talkAvailable = true;
  }

  updateStick(stick) {
    const b = this.el.stickBase;
    const k = this.el.stickKnob;
    if (!stick.active) {
      b.style.opacity = '.35';
      k.style.transform = 'translate(0px,0px)';
      b.style.left = '26px';
      b.style.top = 'auto';
      return;
    }
    b.style.opacity = '.7';
    b.style.left = (stick.ox - 59) + 'px';
    b.style.top = (stick.oy - 59) + 'px';
    b.style.bottom = 'auto';
    k.style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
  }

  pulse() {
    const f = this.el.flash;
    f.style.transition = 'none';
    f.style.opacity = '0.75';
    requestAnimationFrame(() => {
      f.style.transition = 'opacity .45s ease';
      f.style.opacity = '0';
    });
  }

  // ---------------- dialog ----------------
  openDialog() {
    this.el.dialog.classList.remove('hidden');
    this.dialogOpen = true;
    document.body.classList.add('talking');
  }
  closeDialog() {
    this.el.dialog.classList.add('hidden');
    this.dialogOpen = false;
    document.body.classList.remove('talking');
    if (this.onDialogClose) this.onDialogClose();
  }
  // one whole node of the keeper's graph: who speaks, what is said, the answers
  showDialog(view, onPick) {
    if (!view) { this.closeDialog(); return; }
    const e = this.el;
    this.openDialog();
    // who is in the frame: the keeper, or one of the town's people
    if (view.face === 'asel' || !view.face) this.drawAselPortrait();
    else this.drawFolkPortrait(view.face);
    this.dlgView = view;
    this.dlgPick = onPick;
    this.setSpeaker(view.speaker, view.title);
    if (e.dlgMem) e.dlgMem.textContent = t('dialog.memory', { n: view.talks || 1 });
    this.setLine(view.text);
    this.setOptions(view.options, onPick);
    if (e.dlgSay) e.dlgSay.scrollTop = 0;
    const first = e.dlgOpts.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  setLine(text) { this.el.dlgSay.textContent = text; }
  // who is speaking: Asel by default, the king or a villager when the scene says so
  setSpeaker(name, title) {
    const w = this.el.dlgWho;
    if (!w) return;
    w.innerHTML = `${name || t('npc.asel.name')}<span>${title || ''}</span>`;
  }
  setOptions(opts, onPick) {
    const box = this.el.dlgOpts;
    box.innerHTML = '';
    (opts || []).forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = o.id == null ? '' : o.id;
      const n = document.createElement('b');
      n.textContent = String(i + 1);
      const s = document.createElement('span');
      s.textContent = o.label;
      b.append(n, s);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); onPick(o.id); });
      box.appendChild(b);
    });
  }

  // the phone's talk button says what the counter in front of him is
  setTalkLabel(key) {
    const el = this.el.btnTalk;
    if (!el) return;
    const span = el.querySelector('span:last-child');
    if (!span) return;
    const txt = t(key);
    if (span.textContent !== txt) span.textContent = txt;
  }

  // a likeness of one of the town's people: skin, hair, hat and coat by trade
  drawFolkPortrait(key) {
    const cv = this.el.dlgPortrait;
    if (!cv) return;
    if (cv.dataset.face === key) return;
    cv.dataset.face = key;
    cv.dataset.drawn = '1';
    const P = {
      willowSmith: { skin: '#b0825f', hair: '#241c16', cloth: '#3f362d', hat: '#7a6a4c', beard: true },
      willowGrandma: { skin: '#c29a7c', hair: '#d6d0c2', cloth: '#b9ae98', scarf: true },
      willowChild: { skin: '#d8b294', hair: '#201914', cloth: '#8a6a3e', small: true },
      charcoalBurner: { skin: '#9d7756', hair: '#1f1915', cloth: '#35332e', hat: '#6f6046', beard: true },
      willowInn: { skin: '#c99f7d', hair: '#3b2c22', cloth: '#6a4a52' },
      charcoalInn: { skin: '#bd9374', hair: '#33281f', cloth: '#5a4a3e' },
      willowShop: { skin: '#c8a084', hair: '#2c231d', cloth: '#4e5a6a' },
      charcoalShop: { skin: '#b98f70', hair: '#2f2620', cloth: '#4a5a44', hat: '#6f6046' },
      // the estate's own guests: the wandering merchant and the journeyman smith
      merchant: { skin: '#c8a27e', hair: '#2b2119', cloth: '#3e4f63', hat: '#8a7550' },
      smith: { skin: '#b0825f', hair: '#241c16', cloth: '#3a3b36', hat: '#6f6046', apron: true },
      // M5 · the wanderers of the side missions
      bawoo: { skin: '#b0825f', hair: '#241b16', cloth: '#3a3b36', apron: true },
      yeoul: { skin: '#c39c7d', hair: '#cfc6b4', cloth: '#5b4a63', beard: true },
      dolsoe: { skin: '#b98a63', hair: '#2a211a', cloth: '#4b5240', hat: '#6f6046', beard: true },
      beodeul: { skin: '#d0a988', hair: '#241c18', cloth: '#3e5a52', small: true },
      iseul: { skin: '#c8a07c', hair: '#5a5044', cloth: '#4a5b3e' },
    }[key] || { skin: '#c8a084', hair: '#2c231d', cloth: '#4e5a6a' };
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W * 0.5;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b1714'); bg.addColorStop(0.65, '#100e10'); bg.addColorStop(1, '#08080a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // lamplight from the side
    const glow = g.createRadialGradient(W * 0.78, H * 0.45, 4, W * 0.78, H * 0.45, W * 0.9);
    glow.addColorStop(0, 'rgba(255,176,96,0.30)');
    glow.addColorStop(0.45, 'rgba(200,110,50,0.10)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // shoulders
    g.fillStyle = P.cloth;
    g.beginPath();
    g.moveTo(W * 0.02, H);
    g.quadraticCurveTo(W * 0.12, H * 0.66, cx, H * 0.62);
    g.quadraticCurveTo(W * 0.88, H * 0.66, W * 0.98, H);
    g.closePath(); g.fill();
    // collar
    g.fillStyle = 'rgba(20,16,12,0.5)';
    g.beginPath();
    g.moveTo(cx - W * 0.12, H * 0.66); g.lineTo(cx, H * 0.8); g.lineTo(cx + W * 0.12, H * 0.66);
    g.closePath(); g.fill();
    // a leather apron for the smith
    if (P.apron) {
      g.fillStyle = 'rgba(91,69,48,0.95)';
      g.beginPath();
      g.moveTo(cx - W * 0.17, H); g.lineTo(cx - W * 0.13, H * 0.69);
      g.lineTo(cx + W * 0.13, H * 0.69); g.lineTo(cx + W * 0.17, H);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,28,18,0.6)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - W * 0.11, H * 0.69); g.lineTo(cx - W * 0.07, H * 0.62);
      g.moveTo(cx + W * 0.11, H * 0.69); g.lineTo(cx + W * 0.07, H * 0.62); g.stroke();
    }
    // the head, a touch smaller for the child
    const hr = P.small ? 0.78 : 1;
    const hy = H * 0.44, hw = W * 0.19 * hr, hh = H * 0.235 * hr;
    // hair behind
    g.fillStyle = P.hair;
    g.beginPath(); g.ellipse(cx, hy - hh * 0.12, hw * 1.16, hh * 1.12, 0, 0, Math.PI * 2); g.fill();
    // face
    const skin = g.createLinearGradient(0, hy - hh, 0, hy + hh);
    skin.addColorStop(0, P.skin); skin.addColorStop(0.6, P.skin); skin.addColorStop(1, 'rgba(60,42,30,0.9)');
    g.fillStyle = skin;
    g.beginPath(); g.ellipse(cx, hy, hw, hh, 0, 0, Math.PI * 2); g.fill();
    // brow shade
    g.fillStyle = 'rgba(30,20,14,0.35)';
    g.beginPath(); g.ellipse(cx, hy - hh * 0.34, hw * 1.02, hh * 0.22, 0, 0, Math.PI * 2); g.fill();
    // eyes
    g.fillStyle = '#171310';
    for (const dx of [-1, 1]) {
      g.beginPath(); g.ellipse(cx + dx * hw * 0.40, hy - hh * 0.06, hw * (P.small ? 0.17 : 0.13), hh * 0.08, 0, 0, Math.PI * 2); g.fill();
    }
    // mouth
    g.strokeStyle = 'rgba(80,44,34,0.75)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx - hw * 0.22, hy + hh * 0.42); g.quadraticCurveTo(cx, hy + hh * 0.5, cx + hw * 0.22, hy + hh * 0.42); g.stroke();
    // grey beard
    if (P.beard) {
      g.fillStyle = 'rgba(150,142,130,0.92)';
      g.beginPath();
      g.moveTo(cx - hw * 0.92, hy + hh * 0.28);
      g.quadraticCurveTo(cx, hy + hh * 0.2, cx + hw * 0.92, hy + hh * 0.28);
      g.quadraticCurveTo(cx + hw * 0.8, hy + hh * 1.55, cx, hy + hh * 1.7);
      g.quadraticCurveTo(cx - hw * 0.8, hy + hh * 1.55, cx - hw * 0.92, hy + hh * 0.28);
      g.closePath(); g.fill();
    }
    // a white headscarf for the grandmother
    if (P.scarf) {
      g.fillStyle = 'rgba(232,226,214,0.95)';
      g.beginPath();
      g.moveTo(cx - hw * 1.1, hy - hh * 0.55);
      g.quadraticCurveTo(cx, hy - hh * 1.5, cx + hw * 1.1, hy - hh * 0.55);
      g.quadraticCurveTo(cx + hw * 1.0, hy + hh * 0.3, cx + hw * 0.9, hy + hh * 0.6);
      g.lineTo(cx - hw * 0.9, hy + hh * 0.6);
      g.quadraticCurveTo(cx - hw * 1.0, hy + hh * 0.3, cx - hw * 1.1, hy - hh * 0.55);
      g.closePath(); g.fill();
      g.fillStyle = P.skin;
      g.beginPath(); g.ellipse(cx, hy, hw * 0.86, hh * 0.94, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#171310';
      for (const dx of [-1, 1]) {
        g.beginPath(); g.ellipse(cx + dx * hw * 0.36, hy - hh * 0.02, hw * 0.12, hh * 0.075, 0, 0, Math.PI * 2); g.fill();
      }
    }
    // a straw hat for the trades
    if (P.hat) {
      g.fillStyle = P.hat;
      g.beginPath(); g.ellipse(cx, hy - hh * 0.72, hw * 1.75, hh * 0.34, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(cx - hw * 0.85, hy - hh * 0.78);
      g.quadraticCurveTo(cx, hy - hh * 2.0, cx + hw * 0.85, hy - hh * 0.78);
      g.closePath(); g.fill();
    }
    // the vignette
    const vig = g.createRadialGradient(cx, hy, H * 0.18, cx, hy, H * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = vig; g.fillRect(0, 0, W, H);
  }

  // a hooded keeper for the left of the window: not a photo, a carved likeness
  drawAselPortrait() {
    const cv = this.el.dlgPortrait;
    if (!cv || cv.dataset.face === 'asel') return;
    cv.dataset.face = 'asel';
    cv.dataset.drawn = '1';
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const cx = W * 0.5;
    let fill = g.createLinearGradient(0, 0, 0, H);
    fill.addColorStop(0, '#191318'); fill.addColorStop(0.6, '#0e0c10'); fill.addColorStop(1, '#07070a');
    g.fillStyle = fill; g.fillRect(0, 0, W, H);
    // the campfire, behind his shoulder
    const glow = g.createRadialGradient(cx, H * 0.72, 3, cx, H * 0.72, W * 0.78);
    glow.addColorStop(0, 'rgba(255,146,62,0.40)');
    glow.addColorStop(0.42, 'rgba(186,74,26,0.15)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // shoulders under the wool
    g.fillStyle = '#211d1a';
    g.beginPath();
    g.moveTo(W * 0.03, H); g.quadraticCurveTo(W * 0.1, H * 0.64, cx, H * 0.6);
    g.quadraticCurveTo(W * 0.9, H * 0.64, W * 0.97, H); g.closePath(); g.fill();
    // the cowl
    g.fillStyle = '#332e28';
    g.beginPath();
    g.moveTo(cx, H * 0.04);
    g.bezierCurveTo(W * 0.88, H * 0.11, W * 0.94, H * 0.52, W * 0.8, H * 0.64);
    g.bezierCurveTo(W * 0.66, H * 0.71, W * 0.34, H * 0.71, W * 0.2, H * 0.64);
    g.bezierCurveTo(W * 0.06, H * 0.52, W * 0.12, H * 0.11, cx, H * 0.04);
    g.closePath(); g.fill();
    // the opening of the hood, and the face lit from below
    g.fillStyle = '#0a0807';
    g.beginPath(); g.ellipse(cx, H * 0.44, W * 0.235, H * 0.26, 0, 0, Math.PI * 2); g.fill();
    const skin = g.createLinearGradient(0, H * 0.3, 0, H * 0.6);
    skin.addColorStop(0, '#6a5444'); skin.addColorStop(0.55, '#a8836a'); skin.addColorStop(1, '#6d5340');
    g.fillStyle = skin;
    g.beginPath(); g.ellipse(cx, H * 0.43, W * 0.165, H * 0.2, 0, 0, Math.PI * 2); g.fill();
    // brow shadow
    g.fillStyle = 'rgba(20,14,10,0.55)';
    g.beginPath(); g.ellipse(cx, H * 0.35, W * 0.17, H * 0.055, 0, 0, Math.PI * 2); g.fill();
    // the grey beard over the jaw
    g.fillStyle = '#8b867e';
    g.beginPath();
    g.moveTo(cx - W * 0.19, H * 0.46);
    g.quadraticCurveTo(cx, H * 0.44, cx + W * 0.19, H * 0.46);
    g.quadraticCurveTo(cx + W * 0.16, H * 0.66, cx, H * 0.7);
    g.quadraticCurveTo(cx - W * 0.16, H * 0.66, cx - W * 0.19, H * 0.46);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,36,32,0.55)'; g.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(cx + i * W * 0.045, H * 0.485);
      g.quadraticCurveTo(cx + i * W * 0.055, H * 0.59, cx + i * W * 0.03, H * 0.665);
      g.stroke();
    }
    // the ember eyes, the one colour the picture keeps
    const eyeY = H * 0.405;
    for (const dx of [-1, 1]) {
      const ex = cx + dx * W * 0.078;
      const eg = g.createRadialGradient(ex, eyeY, 0.5, ex, eyeY, W * 0.05);
      eg.addColorStop(0, 'rgba(255,240,205,0.98)');
      eg.addColorStop(0.3, 'rgba(255,146,52,0.9)');
      eg.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = eg;
      g.beginPath(); g.ellipse(ex, eyeY, W * 0.05, W * 0.026, 0, 0, Math.PI * 2); g.fill();
    }
    // a rim of firelight down the left edge of the cowl
    g.strokeStyle = 'rgba(255,158,74,0.35)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W * 0.12, H * 0.2); g.quadraticCurveTo(W * 0.07, H * 0.46, W * 0.17, H * 0.62);
    g.stroke();
    // sparks
    for (let i = 0; i < 14; i++) {
      const x = W * (0.3 + Math.random() * 0.7), y = H * (0.1 + Math.random() * 0.55);
      g.fillStyle = `rgba(255,${120 + Math.random() * 90 | 0},40,${0.25 + Math.random() * 0.5})`;
      g.beginPath(); g.arc(x, y, 0.6 + Math.random() * 1.1, 0, Math.PI * 2); g.fill();
    }
    // the vignette that seats the face in dark
    const vig = g.createRadialGradient(cx, H * 0.45, H * 0.2, cx, H * 0.45, H * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vig; g.fillRect(0, 0, W, H);
    // the likeness becomes a bitmap on the page: one draw, and it sits in the
    // document like the rest of the window instead of in a canvas layer
    try {
      const img = document.createElement('img');
      img.src = cv.toDataURL('image/png');
      img.alt = '';
      img.className = 'porImg';
      cv.parentNode.insertBefore(img, cv.nextSibling);
      cv.style.display = 'none';
    } catch (e) { /* the canvas itself stays if the bitmap cannot be made */ }
  }
}
