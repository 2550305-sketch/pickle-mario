// Every cutscene in the game goes through here: the black bars come down from the
// top and up from the bottom, input is held, and a tap or ESC skips.
import { LANDMARKS } from './landmarks.js';

export class Cinematic {
  constructor(ui, map, game) {
    this.ui = ui;
    this.map = map;
    this.game = game;
    this.active = false;
    this.timers = [];
    this.el = {
      cap: document.getElementById('cineCaption'),
      t: document.querySelector('#cineCaption .ct'),
      s: document.querySelector('#cineCaption .cs'),
    };
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); this.skip(); }
    });
    window.addEventListener('pointerdown', () => { if (this.active) this.skip(); });
  }

  clear() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }

  begin(hintText) {
    this.active = true;
    document.body.classList.add('cine');
    if (this.game) this.game.cinematicLock = true;
    this.game?.ui.hint(hintText || '탭 또는 ESC로 건너뛰기', 1500);
  }

  end() {
    this.active = false;
    document.body.classList.remove('cine');
    this.el.cap.classList.remove('show');
    if (this.game) this.game.cinematicLock = false;
    this.clear();
    if (this.map && this.map.isOpen) this.map.close();
  }

  skip() {
    if (!this.active) return;
    if (this._finish) { const f = this._finish; this._finish = null; f(); return; }
    this.end();
  }

  caption(title, sub) {
    this.el.t.textContent = title;
    this.el.s.textContent = sub || '';
    this.el.cap.classList.add('show');
  }

  // first arrival at a place: bars, a caption, and the map inks it in
  playDiscovery(id, onDone) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return false;
    this.begin();
    this.caption(lm.name, lm.sub);
    const holding = { done: false };
    const finish = () => {
      if (holding.done) return;
      holding.done = true;
      this.end();
      if (onDone) onDone();
    };
    this.skipHook = finish;
    this.later(() => {
      this.map.open(true);
      this.map.inkTo(id);
    }, 700);
    this.later(finish, 4200);
    this._finish = finish;
    return true;
  }

  // a short non-map cutscene (used for the ember vow later)
  playMoment(title, sub, ms = 3200) {
    this.begin();
    this.caption(title, sub);
    const finish = () => this.end();
    this._finish = finish;
    this.later(finish, ms);
    return true;
  }
}
