// Every cutscene in the game passes through this one engine.
//
// The letterbox is not optional and not per-scene: `begin()` drops the two black
// bars (13.5% of the screen height each, .62 s), `end()` lifts them, and while a
// cutscene runs the whole HUD and every control (move, V, shift-lock, M, cast,
// jump) are held by `game.cinematicLock`. A tap, click, ESC, Space or Enter calls
// the one `skip()` — a scene only has to register what finishing means.
//
// Two shapes are built on it:
//   playDiscovery(id) — first arrival at a place: bars, a composed camera shot of
//                       the place, its name and one line of story, then the
//                       parchment map opens inset and inks that spot in.
//   playMoment(...)   — a short card with no map (the ember vow and the like).
import * as THREE from '../vendor/three.module.min.js';
import { LANDMARKS } from './landmarks.js';
import { t } from './i18n.js';
import { PixelStage } from './pixelcine.js';

const DISCOVERY_MS = 4900;
const INK_AT_MS = 2050;

export class Cinematic {
  constructor(ui, map, game) {
    this.ui = ui;
    this.map = map;
    this.game = game;
    this.active = false;
    this.timers = [];
    this.cues = [];
    this.elapsed = 0;
    this.duration = 0;
    this.shot = null;
    this.scene = null;
    this.phase = 0;
    this.paused = false;
    this._finish = null;
    this._mapOpened = false;
    this.el = {
      cap: document.getElementById('cineCaption'),
      t: document.querySelector('#cineCaption .ct'),
      s: document.querySelector('#cineCaption .cs'),
      hint: document.getElementById('cineHint'),
    };
    // the 2D pixel-art stage every cutscene is drawn on
    this.pixelMode = false;
    this.pixel = null;          // built lazily on the first pixel scene
    this.pixelScene = null;
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.skip();
      }
    }, true);
    window.addEventListener('pointerdown', () => { if (this.active) this.skip(); }, true);
  }

  get isActive() { return this.active; }

  // ------------------------------------------------------- pixel-art scenes
  // One flat 2D pixel canvas in place of a 3D camera move. The letterbox,
  // captions, cues and the single skip path are the same ones as any scene.
  beginPixel(sceneId, opts = {}) {
    if (this.active) return false;
    if (!this.pixel) this.pixel = new PixelStage(this.game);
    if (!this.begin(opts)) return false;
    this.pixelMode = true;
    this.pixelScene = sceneId;
    this.duration = opts.duration || 0;
    this.shot = null;
    this.pixel.show(sceneId, opts);
    document.body.classList.add('cine-pixel');
    if (opts.caption) this.caption(opts.caption, opts.sub);
    return true;
  }

  clear() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.cues = [];
  }

  later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }

  // a beat on the scene's own clock, so a slow frame never shows the wrong
  // caption with the wrong camera angle
  cue(seconds, fn) { this.cues.push({ t: seconds, fn, done: false }); }

  // --------------------------------------------------------------- the bars
  begin(opts = {}) {
    if (this.active) return false;
    this.active = true;
    this.elapsed = 0;
    this.scene = null;
    this.phase = 0;
    this.duration = opts.duration || 0;
    this.shot = opts.shot || null;
    this._finish = null;
    this._mapOpened = false;
    document.body.classList.add('cine');
    if (this.game) {
      this.game.cinematicLock = true;
      const input = this.game.input;
      if (input) {
        input.move.x = 0; input.move.z = 0;
        input.lookDelta.set(0, 0);
        input.jumpPressed = input.jumpHeld = false;
        input.firePressed = input.meteorPressed = false;
        input.viewPressed = input.lockPressed = input.mapPressed = input.slidePressed = false;
        input.enabled = false;
      }
      if (this.game.castQueue) this.game.castQueue.length = 0;
    }
    if (this.el.hint) this.el.hint.textContent = opts.hint || t('cine.skip');
    return true;
  }

  end() {
    if (!this.active) return;
    this.active = false;
    this.scene = null;
    this.phase = 0;
    this.paused = false;
    this.shot = null;
    this.duration = 0;
    this._finish = null;
    if (this.pixelMode && this.pixel) this.pixel.hide();
    this.pixelMode = false;
    this.pixelScene = null;
    this.clear();
    document.body.classList.remove('cine', 'cine-pixel');
    if (this.el.cap) this.el.cap.classList.remove('show');
    if (this.game) {
      this.game.cinematicLock = false;
      // a shot must not leave the camera frozen where the scene left it
      this.game.freezeCam = false;
      this.game.camOverride = null;
      if (this.game.input && !this.game.ui?.settingsOpen && !this.game.ui?.questsOpen && !this.game.ui?.dialogOpen) {
        this.game.input.enabled = true;
      }
    }
    if (this._mapOpened && this.map && this.map.isOpen) this.map.close();
    this._mapOpened = false;
  }

  // the single skip path: a scene's finish (if it has one) or a plain lift
  skip() {
    if (!this.active) return;
    const f = this._finish;
    this._finish = null;
    if (f) f();
    else this.end();
  }

  caption(title, sub) {
    if (!this.el.cap) return;
    this.el.t.textContent = title;
    this.el.s.textContent = sub || '';
    this.el.cap.classList.add('show');
  }

  // ---------------------------------------------------------------- camera
  // A composed still of one place: the camera stands off the player's shoulder
  // and drifts slowly in while the caption holds, so the place is introduced
  // rather than merely visited.
  buildShot(lm) {
    const field = this.game && this.game.field;
    const p = this.game && this.game.player && this.game.player.pos;
    const groundY = lm.y !== undefined ? lm.y : (field ? field.sample(lm.x, lm.z) : 0);
    const r = lm.r || 24;
    const sh = lm.shot || {};
    const baseA = p ? Math.atan2(p.z - lm.z, p.x - lm.x) : -1.1;
    const dist = sh.dist !== undefined ? sh.dist : Math.max(24, r * 1.7);
    const height = sh.height !== undefined ? sh.height : 13 + r * 0.16;
    const lookY = groundY + (sh.lookY !== undefined ? sh.lookY : 3.4 + r * 0.10);
    const orbit = sh.orbit !== undefined ? sh.orbit : 0.66;
    const sweep = sh.sweep !== undefined ? sh.sweep : 0.24;
    const drift = sh.drift !== undefined ? sh.drift : 0.13;
    // a place whose best face does not lie behind the walker can set its own angle
    const startA = sh.dir !== undefined ? sh.dir : baseA;
    const at = (k) => {
      const a = startA + orbit - k * sweep;
      const d = dist * (1.10 - k * drift);
      const cx = lm.x + Math.cos(a) * d;
      const cz = lm.z + Math.sin(a) * d;
      let cy = groundY + height;
      if (field) {
        // the shot must look over the land, not out of the inside of it: take the
        // highest ground around the camera's own footprint and stand clear of it
        let gmax = field.sample(cx, cz);
        for (let i = 0; i < 8; i++) {
          const aa = (i / 8) * Math.PI * 2;
          gmax = Math.max(gmax, field.sample(cx + Math.cos(aa) * 7, cz + Math.sin(aa) * 7));
        }
        cy = Math.max(cy, gmax + 4.5);
      }
      return {
        pos: new THREE.Vector3(cx, cy, cz),
        look: new THREE.Vector3(lm.x, lookY, lm.z),
      };
    };
    return { at };
  }

  update(dt) {
    if (!this.active) return;
    if (!this.paused) this.elapsed += dt;
    if (this.cues && this.cues.length) {
      for (const c of this.cues) {
        if (!c.done && this.elapsed >= c.t) { c.done = true; c.fn(); }
      }
      if (this.cues.every((c) => c.done)) this.cues = [];
    }
    // the 2D pixel stage draws from the scene's own clock and never touches
    // the 3D camera: the renderer can stand down while the overlay is up
    if (this.pixelMode && this.pixel) {
      this.pixel.update(this.elapsed, this.duration);
    } else if (this.shot && this.game) {
      const k = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0;
      const s = this.shot.at(k);
      this.game.freezeCam = true;
      this.game.camOverride = s;
    }
    // a discovery advances on the cutscene's own clock, not on wall timers, so
    // a slow frame never skips a beat (and a verification step can drive it)
    const sc = this.scene;
    if (sc && sc.kind === 'discovery') {
      if (this.phase < 1 && this.elapsed >= 0.34) {
        this.phase = 1;
        this.caption(sc.name, sc.sub);
      }
      if (this.phase < 2 && this.elapsed >= INK_AT_MS / 1000) {
        this.phase = 2;
        this._mapOpened = true;
        this.map.open(true);
        this.map.inkTo(sc.id);
      }
      if (this.phase < 3 && this.elapsed >= DISCOVERY_MS / 1000) {
        this.phase = 3;
        sc.finish();
      }
    }
  }

  // ------------------------------------------------------------- discovery
  // First arrival at a landmark: bars + shot + name + one line, then the inset
  // map inks the place in. Returns false when the place was already found, so a
  // second visit never plays it again.
  playDiscovery(id, onDone) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm || !this.map) return false;
    if (!this.map.discover(id, true)) return false;
    const name = t(`landmark.${lm.key}.name`);
    const sub = t(`landmark.${lm.key}.sub`);
    // reaching a place also teaches the map its surroundings
    this.map.explore(lm.x, lm.z, Math.max(140, lm.r * 1.8));
    const finish = () => {
      this.end();
      // the keeper's own homestead is not in the landmark table alone: its
      // ink mark is written into the estate save as well
      if (id === 'estate' && this.game && this.game.buildings) this.game.buildings.markInscribed();
      if (this.ui) this.ui.showToast(name, t('landmark.discovered', { name }), 3800);
      if (onDone) onDone();
    };
    this.beginPixel('discovery', {
      duration: DISCOVERY_MS / 1000, id, kind: lm.kind || lm.id, hint: t('cine.skip'),
      element: this.game && this.game.prologue ? this.game.prologue.element : 'fire',
      night: !!(this.game && this.game.sky && (this.game.sky.nightMix || 0) > 0.5),
    });
    this.scene = { kind: 'discovery', id, lm, name, sub, finish };
    this.phase = 0;
    this._finish = finish;
    return true;
  }

  // a short card with no map (the ember vow and the like)
  playMoment(title, sub, ms = 3200) {
    const finish = () => this.end();
    this.beginPixel('moment', { duration: ms / 1000, hint: t('cine.skip') });
    this.caption(title, sub);
    // on the scene's own clock, so a slow frame never leaves the card hanging
    this.cue(ms / 1000, finish);
    this._finish = finish;
    return true;
  }
}
