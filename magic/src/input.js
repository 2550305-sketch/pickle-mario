// Keyboard, mouse and touch. PC: WASD + mouse. Phone: left stick, right drag.
import * as THREE from '../vendor/three.module.min.js';

export class Input {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.move = { x: 0, z: 0 };
    this.lookDelta = new THREE.Vector2();
    this.sprint = false;
    this.jumpHeld = false;
    this.jumpPressed = false;
    this.firePressed = false;
    this.meteorPressed = false;
    this.viewPressed = false;
    this.lockPressed = false;
    this.slidePressed = false;
    this.mapPressed = false;
    this.weaponPressed = false;
    this.bowPressed = false;
    this.skill1Pressed = false;
    this.skill2Pressed = false;
    this.aimHeld = false;
    this.lookSensitivity = 1;
    this.looking = false;
    this.keys = new Set();
    this.enabled = true;
    this.touchMode = opts.touchMode ?? false;
    this.stick = { active: false, ox: 0, oy: 0, x: 0, y: 0, id: null };
    this.lookTouch = { id: null, x: 0, y: 0 };
    this.pointerLocked = false;
    this.sensitivity = this.touchMode ? 2.1 : 1.0;
    this.lookSensitivity = 1;

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.move.x = 0; this.move.z = 0; });

    canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (this.onZoom) this.onZoom(Math.sign(e.deltaY) * 0.12);
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
  }

  requestLock() {
    if (this.touchMode) return;
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        // newer browsers return a promise that rejects without a user gesture
        const p = this.canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => { /* drag-look fallback */ });
      } catch (e) { /* drag-look fallback */ }
    }
  }

  onKey(e, down) {
    if (!this.enabled) return;
    const k = e.code;
    if (down && ['Space', 'KeyF', 'KeyQ', 'KeyR', 'KeyC', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight'].includes(k)) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (k === 'Space') {
      if (down && !this.jumpHeld) this.jumpPressed = true;
      this.jumpHeld = down;
    }
    if (down && (k === 'KeyF')) this.firePressed = true;
    if (down && (k === 'KeyQ' || k === 'KeyR')) this.meteorPressed = true;
    if (down && (k === 'KeyV')) this.viewPressed = true;
    if (down && (k === 'KeyC')) this.slidePressed = true;
    if (down && (k === 'KeyM')) this.mapPressed = true;
    // T draws the bow and stows it again; the right button holds the aim
    if (down && (k === 'KeyT')) this.weaponPressed = true;
    // M6 · the two spell slots earned from the story's wardens (1 ~ 2)
    if (down && (k === 'Digit1' || k === 'Numpad1')) this.skill1Pressed = true;
    if (down && (k === 'Digit2' || k === 'Numpad2')) this.skill2Pressed = true;
    this.updateMoveFromKeys();
  }

  updateMoveFromKeys() {
    if (this.stick.active) return;
    let x = 0, z = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) z += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) z -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    this.move.x = x; this.move.z = z;
    this.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
  }

  onPointerDown(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'touch') {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < rect.width * 0.46 && !this.stick.active) {
        this.stick.active = true; this.stick.id = e.pointerId;
        this.stick.ox = x; this.stick.oy = e.clientY - rect.top;
        this.stick.x = 0; this.stick.y = 0;
        if (this.onStickChange) this.onStickChange(this.stick);
      } else if (this.lookTouch.id === null) {
        this.lookTouch.id = e.pointerId;
        this.lookTouch.x = e.clientX; this.lookTouch.y = e.clientY;
        this.looking = true;
      }
      return;
    }
    // mouse
    if (e.button === 0) {
      if (this.pointerLocked) this.firePressed = true;
      else if (!this.dragLook) { this.dragLook = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; }
    }
    // the middle button is the shift-lock key: no autoscroll, no paste
    if (e.button === 1) { this.lockPressed = true; e.preventDefault(); e.stopPropagation(); }
    if (e.button === 2) { this.aimHeld = true; this.meteorPressed = true; }
  }

  onPointerMove(e) {
    if (e.pointerType === 'touch') {
      const rect = this.canvas.getBoundingClientRect();
      if (e.pointerId === this.stick.id) {
        const dx = e.clientX - rect.left - this.stick.ox;
        const dy = e.clientY - rect.top - this.stick.oy;
        const max = Math.min(rect.width, rect.height) * 0.14;
        const l = Math.hypot(dx, dy);
        const cl = l > max ? max / l : 1;
        this.stick.x = (dx * cl) / max;
        this.stick.y = (dy * cl) / max;
        this.stick.cx = this.stick.ox + dx * cl;
        this.stick.cy = this.stick.oy + dy * cl;
        this.move.x = this.stick.x;
        this.move.z = -this.stick.y;
        if (this.onStickChange) this.onStickChange(this.stick);
      } else if (e.pointerId === this.lookTouch.id) {
        const dx = e.clientX - this.lookTouch.x;
        const dy = e.clientY - this.lookTouch.y;
        this.lookTouch.x = e.clientX; this.lookTouch.y = e.clientY;
        this.lookDelta.x += dx * this.sensitivity;
        this.lookDelta.y += dy * this.sensitivity;
      }
      return;
    }
    if (this.pointerLocked) {
      this.lookDelta.x += e.movementX;
      this.lookDelta.y += e.movementY;
    } else if (this.dragLook && e.pointerId === this.dragLook.id) {
      const dx = e.clientX - this.dragLook.x, dy = e.clientY - this.dragLook.y;
      this.dragLook.x = e.clientX; this.dragLook.y = e.clientY;
      this.dragLook.moved += Math.abs(dx) + Math.abs(dy);
      this.lookDelta.x += dx;
      this.lookDelta.y += dy;
      this.looking = true;
    }
  }

  onPointerUp(e) {
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.stick.id) {
        this.stick.active = false; this.stick.id = null;
        this.stick.x = 0; this.stick.y = 0;
        this.move.x = 0; this.move.z = 0;
        if (this.onStickChange) this.onStickChange(this.stick);
      }
      if (e.pointerId === this.lookTouch.id) { this.lookTouch.id = null; this.looking = false; }
      return;
    }
    if (e.button === 2) this.aimHeld = false;
    if (this.dragLook && e.pointerId === this.dragLook.id) {
      if (this.dragLook.moved < 6 && e.button === 0) this.firePressed = true;
      this.dragLook = null;
    }
  }

  press(action) {
    if (action === 'jump') { this.jumpPressed = true; this.jumpHeld = true; }
    if (action === 'fire') this.firePressed = true;
    if (action === 'meteor') this.meteorPressed = true;
    if (action === 'view') this.viewPressed = true;
    if (action === 'lock') this.lockPressed = true;
    if (action === 'slide') this.slidePressed = true;
    if (action === 'bow') this.bowPressed = true;
    if (action === 'skill1') this.skill1Pressed = true;
    if (action === 'skill2') this.skill2Pressed = true;
    if (action === 'aim') this.aimHeld = true;
  }

  release(action) {
    if (action === 'jump') this.jumpHeld = false;
    if (action === 'aim') this.aimHeld = false;
  }

  endFrame() {
    this.jumpPressed = false;
    this.firePressed = false;
    this.meteorPressed = false;
    this.viewPressed = false;
    this.lockPressed = false;
    this.slidePressed = false;
    this.mapPressed = false;
    this.weaponPressed = false;
    this.bowPressed = false;
    this.skill1Pressed = false;
    this.skill2Pressed = false;
    this.lookSensitivity = 1;
  }
}
