// DOM layer: boot screen, HUD, settings, touch buttons and the dialog box.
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
      },
      touch: document.getElementById('touchUI'),
      stickBase: document.getElementById('stickBase'),
      stickKnob: document.getElementById('stickKnob'),
      btnJump: document.getElementById('btnJump'),
      btnFire: document.getElementById('btnFire'),
      btnMeteor: document.getElementById('btnMeteor'),
      btnTalk: document.getElementById('btnTalk'),
      btnView: document.getElementById('btnView'),
      btnLock: document.getElementById('btnLock'),
      viewSeg: document.getElementById('viewSeg'),
      lockSeg: document.getElementById('lockSeg'),
      sens: document.getElementById('sens'),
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
    };
    this.handlers = {};
    this._hintTimer = 0;
    this.bind();
  }

  bind() {
    const e = this.el;
    e.startBtn.addEventListener('click', () => this.onStart && this.onStart());
    e.settingsBtn.addEventListener('click', () => this.openSettings());
    if (e.mapBtn) e.mapBtn.addEventListener('click', () => { if (this.onMap) this.onMap(); });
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
    e.refl.addEventListener('click', () => {
      e.refl.classList.toggle('on');
      if (this.onReflection) this.onReflection(e.refl.classList.contains('on'));
    });
    // touch buttons use pointer events so they work with a finger or a mouse
    const bindBtn = (el, action, onDown) => {
      el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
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
    bindBtn(e.btnTalk, 'talk', () => this.onTalk && this.onTalk());
    bindBtn(e.btnView, 'view', () => this.onView && this.onView());
    bindBtn(e.btnLock, 'lock', () => this.onLock && this.onLock());
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Escape') {
        if (!e.dialog.classList.contains('hidden')) this.closeDialog();
        else if (!e.settings.classList.contains('hidden')) this.closeSettings();
        else if (this.onEscape) this.onEscape();
      }
      if (ev.code === 'KeyE' && this.talkAvailable && !this.dialogOpen) {
        this.onTalk && this.onTalk();
      }
    });
  }

  setViewLabel(mode) {
    const b = this.el.btnView;
    if (b) b.querySelector('span:last-child').textContent = mode === 'first' ? '1인칭' : '3인칭';
  }

  setLock(on) {
    const b = this.el.btnLock;
    if (b) b.classList.toggle('on', !!on);
  }

  setTouchMode(on) {
    this.el.touch.classList.toggle('hidden', !on);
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
    this.el.qTxt.textContent = { low: '낮음', medium: '보통', high: '높음' }[q] || q;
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
    const cd = sp.querySelector('.cd');
    cd.style.transform = `scaleY(${Math.max(0, Math.min(1, frac))})`;
    sp.classList.toggle('ready', frac <= 0.001);
  }

  hint(text, ms = 5200) {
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

  showPrompt(text) {
    if (!text) { this.el.prompt.classList.remove('show'); this.el.btnTalk.classList.add('hidden'); this.talkAvailable = false; return; }
    this.el.prompt.textContent = text;
    this.el.prompt.classList.add('show');
    this.el.btnTalk.classList.remove('hidden');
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
  }
  closeDialog() {
    this.el.dialog.classList.add('hidden');
    this.dialogOpen = false;
  }
  setLine(text) { this.el.dlgSay.textContent = text; }
  setOptions(opts, onPick) {
    const box = this.el.dlgOpts;
    box.innerHTML = '';
    opts.forEach((o) => {
      const b = document.createElement('button');
      b.textContent = o.label;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); onPick(o.id); });
      box.appendChild(b);
    });
  }
}
