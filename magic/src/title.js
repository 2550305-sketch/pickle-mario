// The dark title screen. The last keeper sits on a hewn stone beside a dying
// fire, head bowed, eyes shut; the gothic menu stands in the darkness over him.
// PLAY lowers the letterbox, the camera pushes in, and the ember wakes in his
// eyes — then he rises and the world takes over.
import * as THREE from '../vendor/three.module.min.js';
import { t, getLocale, setLocale, LOCALES } from './i18n.js';
import { noise2, mulberry32 } from './noise.js';

// a deep night: the sun is well under the horizon, the moon is the only light
export const TITLE_NIGHT = 0.035;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const easeOut = (x) => { const u = clamp01(x); return 1 - Math.pow(1 - u, 2.2); };
const lerp = (a, b, k) => a + (b - a) * k;

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,236,200,1)');
  g.addColorStop(0.18, 'rgba(255,168,80,0.85)');
  g.addColorStop(0.45, 'rgba(255,110,40,0.30)');
  g.addColorStop(1, 'rgba(255,80,20,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TitleScreen {
  constructor(game) {
    this.game = game;
    this.state = 'loading';     // loading → title → waking → done
    this.t = 0;
    this.wake = 0;
    this.exposure = 1.18;
    this.lightScale = 1;
    this.dom = {
      root: document.getElementById('title'),
      play: document.getElementById('titlePlay'),
      settings: document.getElementById('titleSettings'),
      lang: document.getElementById('titleLang'),
      foot: document.getElementById('titleFoot'),
      flash: document.getElementById('wakeFlash'),
    };
    this.build();
    this.bind();
  }

  // ------------------------------------------------------------------ props
  build() {
    const g = this.game;
    const p = g.player.pos;
    const gy = g.field.sample(p.x, p.z);
    this.anchor = new THREE.Vector3(p.x, gy, p.z);
    // he faces +Z, and the camera works from the front
    this.yaw = 0;
    const grp = new THREE.Group();
    grp.name = 'titleProps';
    grp.position.copy(this.anchor);
    grp.visible = false;
    g.scene.add(grp);
    this.group = grp;

    const rng = mulberry32(20261214);
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, flatShading: true });
    const paint = (geo, base, variance) => {
      const n = geo.getAttribute('position').count;
      const arr = new Float32Array(n * 3);
      const c = new THREE.Color(base);
      for (let i = 0; i < n; i++) {
        const v = 1 + (rng() - 0.5) * 2 * variance;
        arr[i * 3] = c.r * v; arr[i * 3 + 1] = c.g * v; arr[i * 3 + 2] = c.b * v;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const boulder = (r, detail, seed, color) => {
      const geo = new THREE.IcosahedronGeometry(r, detail);
      const pos = geo.getAttribute('position');
      const sx = seed * 7.3, sz = seed * 3.1;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const n = 0.80 + noise2(x * 2.1 + sx, z * 2.1 + sz) * 0.30 + noise2(y * 3.2, x * 3.2 + sz) * 0.12;
        pos.setXYZ(i, x * n, y * n * (y < 0 ? 0.45 : 0.82), z * n);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(paint(geo, color, 0.13), rockMat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    // the seat: a broad, worn slab with a flat crown
    const seat = boulder(0.62, 2, 3.7, 0x6d675c);
    seat.scale.set(1.20, 0.78, 0.92);
    seat.position.set(0, 0.13, -0.20);
    seat.rotation.y = 0.4;
    grp.add(seat);
    for (let i = 0; i < 3; i++) {
      const st = boulder(0.16 + rng() * 0.12, 1, 11 + i, 0x615c52);
      st.position.set(-0.62 - rng() * 0.4, 0.03, -0.75 + rng() * 0.5);
      st.rotation.y = rng() * 6;
      grp.add(st);
    }

    // ---- the dying fire
    const fire = new THREE.Group();
    fire.position.set(1.32, 0.14, 0.02);
    grp.add(fire);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      const st = boulder(0.09 + rng() * 0.05, 0, 31 + i, 0x5b564d);
      st.position.set(Math.cos(a) * 0.44, 0.01, Math.sin(a) * 0.44);
      fire.add(st);
    }
    const charMat = new THREE.MeshStandardMaterial({ color: 0x221a15, roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.62, 7), charMat);
      log.position.y = 0.14 + i * 0.015;
      log.rotation.set(Math.PI / 2 - 0.25, (i / 4) * Math.PI + 0.4, 0);
      log.castShadow = true;
      fire.add(log);
    }
    const coals = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.15, 1),
      new THREE.MeshBasicMaterial({ color: 0xff6a18 })
    );
    coals.scale.set(1, 0.40, 1);
    coals.position.y = 0.11;
    fire.add(coals);
    this.coals = coals;
    // the flames: two additive cones that breathe
    this.flames = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(
        new THREE.ConeGeometry(0.13 - i * 0.02, 0.62 + i * 0.22, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: i === 2 ? 0xffd68a : 0xff8a2a, transparent: true,
          opacity: 0.72 - i * 0.10, blending: THREE.AdditiveBlending,
          depthWrite: false, side: THREE.DoubleSide,
        })
      );
      f.position.set((rng() - 0.5) * 0.1, 0.34 + i * 0.06, (rng() - 0.5) * 0.1);
      fire.add(f);
      this.flames.push(f);
    }
    const TEX = glowTexture();
    this.tex = TEX;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TEX, color: 0xff8a3a, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.scale.set(3.1, 3.1, 1);
    halo.position.y = 0.42;
    fire.add(halo);
    this.halo = halo;

    // sparks climbing out of the coals
    const N = 54;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      seed[i * 4] = (rng() - 0.5) * 0.34;
      seed[i * 4 + 1] = rng() * 2.2;
      seed[i * 4 + 2] = (rng() - 0.5) * 0.34;
      seed[i * 4 + 3] = 0.35 + rng() * 0.9;
      pos[i * 3] = seed[i * 4]; pos[i * 3 + 1] = seed[i * 4 + 1]; pos[i * 3 + 2] = seed[i * 4 + 2];
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({
      size: 0.055, map: TEX, color: 0xffb46a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    pts.frustumCulled = false;
    fire.add(pts);
    this.sparks = { points: pts, seed, n: N };

    // ---- his staff, planted in the ground at his right
    const staff = new THREE.Group();
    staff.position.set(-0.82, 0, -0.06);
    staff.rotation.set(0.08, 0, 0.19);
    grp.add(staff);
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3628, roughness: 0.85, metalness: 0.04 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.028, 1.62, 10), wood);
    shaft.position.y = 0.78;
    shaft.castShadow = true;
    staff.add(shaft);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a35c, roughness: 0.4, metalness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 5, 12), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.28 + i * 0.05;
      staff.add(ring);
    }
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 6, 18), goldMat);
    crown.position.y = 1.52;
    crown.rotation.x = Math.PI * 0.42;
    staff.add(crown);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.1,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), gemMat);
    gem.position.y = 1.52;
    staff.add(gem);
    this.gem = gem;
    this.gemMat = gemMat;
    const gemLight = new THREE.PointLight(0xff7a20, 1.3, 5.0, 2);
    gemLight.position.y = 1.52;
    staff.add(gemLight);
    this.gemLight = gemLight;

    // ---- the light rig of the title: fire key, cold rim, a breath of fill
    const fireLight = new THREE.PointLight(0xffa865, 5.0, 5.0, 2);
    fireLight.position.set(1.32, 0.72, 0.02);
    grp.add(fireLight);
    this.fireLight = fireLight;
    // a cold rim from the moon behind his left and a breath of warm fill from
    // the front: points, so the meadow beyond keeps its night
    const rim = new THREE.PointLight(0x9db4e0, 30, 4.6, 2);
    rim.position.set(-1.3, 1.9, -2.0);
    grp.add(rim);
    this.rim = rim;
    const fill = new THREE.PointLight(0xffd8b0, 13, 5.0, 2);
    fill.position.set(1.1, 1.55, 2.0);
    grp.add(fill);
    this.fillLight = fill;
    // the moon on his other shoulder: a cold key that keeps the silhouette legible
    const moon = new THREE.PointLight(0x9fb4dc, 10, 6.0, 2);
    moon.position.set(-1.9, 2.6, 2.3);
    grp.add(moon);
    this.moonLight = moon;

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  bind() {
    const d = this.dom;
    if (d.play) d.play.addEventListener('click', () => this.play());
    if (d.settings) d.settings.addEventListener('click', () => this.game.ui.openSettings());
    if (d.lang) d.lang.addEventListener('click', () => {
      const i = LOCALES.indexOf(getLocale());
      setLocale(LOCALES[(i + 1) % LOCALES.length]);
    });
    if (this.dom.root) {
      [...this.dom.root.querySelectorAll('#titleLangs button')].forEach((b) => {
        b.addEventListener('click', () => setLocale(b.dataset.l));
      });
    }
    window.addEventListener('keydown', (ev) => {
      if (this.state !== 'title') return;
      if (this.game.ui.settingsOpen) return;
      if (ev.code === 'Enter' || ev.code === 'NumpadEnter') { ev.preventDefault(); this.play(); }
    });
  }

  applyLocale() {
    if (!this.dom.root) return;
    const q = (sel, v) => { const e = this.dom.root.querySelector(sel); if (e) e.textContent = v; };
    q('#titlePlay .tb-main', t('title.play'));
    q('#titlePlay .tb-sub', t('title.play.sub'));
    q('#titleSettings .tb-main', t('menu.settings'));
    q('#titleSettings .tb-sub', t('title.settings.sub'));
    q('#titleLang .tb-main', t('menu.language'));
    q('#titleLang .tb-sub', t('title.lang.sub'));
    q('.tl-sub', t('app.subtitle'));
    q('.tl-tag', t('title.tagline'));
    if (this.dom.foot) this.dom.foot.textContent = t('title.foot');
    const l = getLocale();
    [...this.dom.root.querySelectorAll('#titleLangs button')].forEach((b) => {
      b.classList.toggle('on', b.dataset.l === l);
    });
  }

  // ------------------------------------------------------------------- flow
  enter() {
    if (this.state !== 'loading') return;
    const g = this.game;
    this.state = 'title';
    this.savedTod = g.timeOfDay;
    this.savedAutoTod = g.autoTod;
    g.autoTod = false;
    g.timeOfDay = TITLE_NIGHT;
    g.sky.setTimeOfDay(TITLE_NIGHT);
    g.sky.tickFog(g.renderer);
    this.group.visible = true;
    if (g.npc && g.npc.root) g.npc.root.visible = false;
    const p = g.player;
    p.yaw = this.yaw;
    p.pos.copy(this.anchor);
    p.vel.set(0, 0, 0);
    p.root.position.copy(p.pos);
    p.root.rotation.y = p.yaw;
    p.sit = 1;
    p.titleLift = 0;
    p.staff.visible = false;
    p.extraAir = new THREE.Vector3(0.20, 0.16, -2.4);
    p.setEyeOpen(0);
    p.setEyeGlow(0);
    p.updateIdle(0.016, { camRig: g.camRig });
    document.body.classList.add('title-mode');
    if (this.dom.root) {
      this.dom.root.classList.remove('hidden', 'out');
      // one frame later so the fade-in actually runs
      requestAnimationFrame(() => this.dom.root.classList.add('show'));
    }
    if (g.ui.hideBoot) g.ui.hideBoot();
    this.applyLocale();
    this.update(0);
  }

  // PLAY: letterbox, the push-in, the eyes, the rise, the world
  play() {
    if (this.state !== 'title') return;
    this.state = 'waking';
    this.wake = 0;
    this.woke = false;
    this.handed = false;
    this.captioned = false;
    this.flashT = undefined;
    if (this.dom.root) this.dom.root.classList.add('out');
    const cin = this.game.cinematic;
    if (cin) {
      cin.beginPixel('title_wake', { duration: 2.55, hint: t('title.skip') });
      cin._finish = () => this.finish(true);
      this.cinematic = cin;
    }
  }

  // jump straight to the end of the wake
  finish(opts = {}) {    if (this.state === 'done') return;
    const skipped = !!opts.skipped;
    const g = this.game;
    const p = g.player;
    if (this.state === 'waking') {
      p.setEyeOpen(1);
      p.setEyeGlow(0);
      p.titleLift = 1;
      p.sit = 0;
      p.staff.visible = true;
      p.extraAir = null;
    } else if (this.state === 'title') {
      // started from a harness or a skip long before PLAY
      p.setEyeOpen(1);
      p.setEyeGlow(0);
      p.sit = 0;
      p.staff.visible = true;
      p.extraAir = null;
    }
    this.state = 'done';
    this.group.visible = false;
    if (g.npc && g.npc.root) g.npc.root.visible = true;
    if (this.dom.root) {
      this.dom.root.classList.add('out');
      // never let the vanished menu eat a click meant for the world
      this.dom.root.style.pointerEvents = 'none';
      setTimeout(() => this.dom.root.classList.add('hidden'), 900);
    }
    document.body.classList.remove('title-mode');
    if (opts.instant) {
      if (this.dom.flash) this.dom.flash.style.opacity = '0';
      this.flashT = undefined;
    } else {
      this.flashDecay = skipped ? 0.62 : 1.15;
      if (this.dom.flash) this.dom.flash.style.opacity = '1';
      this.flashT = 0;
    }
    if (this.cinematic) this.cinematic.end();
    g.beginPlay({ fromTitle: true });
  }

  // ------------------------------------------------------------------ frame
  update(dt) {
    this.t += dt;
    const g = this.game;
    // props breathe even while the menu waits
    const ft = this.t;
    if (this.fireLight) {
      const fl = 0.82 + Math.sin(ft * 7.3) * 0.10 + Math.sin(ft * 13.7 + 1.2) * 0.06 + Math.sin(ft * 2.1) * 0.05;
      this.fireLight.intensity = 5.2 * fl * this.lightScale;
      this.halo.material.opacity = 0.55 + 0.18 * fl;
      this.coals.material.color.setRGB(1, 0.36 + 0.10 * fl, 0.06);
      this.flames.forEach((f, i) => {
        const s = 0.86 + 0.20 * Math.sin(ft * (5.4 + i * 1.7) + i) + 0.10 * Math.sin(ft * 11.2 + i * 2.1);
        f.scale.set(1, s, 1);
        f.position.x = Math.sin(ft * 3.1 + i * 2.0) * 0.03;
      });
    }
    if (this.sparks) {
      const arr = this.sparks.points.geometry.getAttribute('position');
      const sd = this.sparks.seed;
      for (let i = 0; i < this.sparks.n; i++) {
        let y = arr.getY(i) + dt * sd[i * 4 + 3];
        if (y > 2.3) y = 0.05;
        const wob = Math.sin(ft * 2.4 + i) * 0.06;
        arr.setXYZ(i, sd[i * 4] + wob, y, sd[i * 4 + 2] + Math.cos(ft * 2.0 + i) * 0.05);
      }
      arr.needsUpdate = true;
    }
    if (this.gem) this.gemMat.emissiveIntensity = 1.35 + Math.sin(ft * 3.4) * 0.28;

    if (this.state === 'title') this.stepIdleCamera(dt);
    else if (this.state === 'waking') this.stepWake(dt);

    if (this.state === 'done' && this.flashT !== undefined) {
      // the flash burns off after the hand-off
      this.flashT += dt;
      const o = Math.max(0, 1 - this.flashT / (this.flashDecay || 1.15));
      g.post.exposure = this.exposure + (1.12 - this.exposure) * (1 - o);
      if (o <= 0) { this.flashT = undefined; if (this.dom.flash) this.dom.flash.style.opacity = '0'; }
      else if (this.dom.flash) this.dom.flash.style.opacity = String(o * o);
    }
  }

  // the resting camera: three-quarters from his front-left, drifting
  baseFrame() {
    const p = this.game.player;
    const yaw = p.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);       // he faces this way
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);      // his right
    const head = p.headWorld(new THREE.Vector3());
    const chest = new THREE.Vector3(p.pos.x, p.pos.y + 0.95, p.pos.z);
    return { head, chest, fx, fz, rx, rz };
  }

  idlePose(out, lookOut) {
    const f = this.baseFrame();
    const t = this.t;
    const portrait = this.game.height > this.game.width;
    const dist = portrait ? 3.15 : 2.75;
    const side = portrait ? 0.12 : -0.48;
    const sway = Math.sin(t * 0.11) * 0.55;
    const rise = Math.sin(t * 0.17 + 0.8) * 0.10;
    out.set(
      f.chest.x + f.fx * dist + f.rx * (side + sway * 0.18),
      f.chest.y + (portrait ? 0.56 : 0.80) + rise,
      f.chest.z + f.fz * dist + f.rz * (side + sway * 0.18)
    );
    // look a little to his left so he stands in the right of the frame
    const bias = portrait ? 0.06 : 0.80;
    lookOut.set(f.chest.x - f.rx * bias, f.chest.y + (portrait ? -0.16 : 0.28), f.chest.z - f.rz * bias);
    return 58;
  }

  closePose(out, lookOut, push = 0) {
    const f = this.baseFrame();
    const d = 1.34 - push * 0.12;
    out.set(
      f.head.x + f.fx * d + f.rx * 0.16,
      f.head.y - 0.005,
      f.head.z + f.fz * d + f.rz * 0.16
    );
    lookOut.set(f.head.x + f.fx * 0.05, f.head.y - 0.006, f.head.z + f.fz * 0.05);
    return 38;
  }

  stepIdleCamera(dt) {
    const fov = this.idlePose(this.camPos, this.camLook);
    this.applyCamera(this.camPos, this.camLook, lerp(this.game.camera.fov, fov, Math.min(1, dt * 2.2)));
  }

  applyCamera(pos, look, fov) {
    const cam = this.game.camera;
    cam.position.copy(pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(look);
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }

  stepWake(dt) {
    if (this.freeze) { this.applyCamera(this.camPos, this.camLook, this.fov); return; }
    this.wake += dt;
    const w = this.wake;
    const p = this.game.player;

    // 0.00–0.95  push in from the resting frame to the face
    const push = ease(w / 0.95);
    const idlePos = this._idleP || (this._idleP = new THREE.Vector3());
    const idleLook = this._idleL || (this._idleL = new THREE.Vector3());
    const closePos = this._closeP || (this._closeP = new THREE.Vector3());
    const closeLook = this._closeL || (this._closeL = new THREE.Vector3());
    this.idlePose(idlePos, idleLook);
    const drift = Math.sin(this.t * 0.7) * 0.004;
    const hold = ease((w - 1.0) / 1.1) * 0.35 + drift;
    const closeFov = this.closePose(closePos, closeLook, hold);
    closePos.x += Math.sin(this.t * 1.1) * 0.004;
    closePos.y += Math.sin(this.t * 1.7) * 0.003;

    this.camPos.copy(idlePos).lerp(closePos, push);
    this.camLook.copy(idleLook).lerp(closeLook, push);
    const fov = lerp(58, closeFov, push);
    if (this.shake > 0.0005) {
      this.camPos.x += (Math.random() - 0.5) * this.shake;
      this.camPos.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.02, dt);
    }

    // 0.55–1.05  the lids part, 0.60–1.30 the ember behind them lights
    if (!this.woke && w >= 0.55) this.woke = true;
    const open = ease((w - 0.55) / 0.50);
    p.setEyeOpen(open);
    const glow = ease((w - 0.60) / 0.70);
    p.setEyeGlow(glow);
    p.titleLift = ease((w - 0.52) / 0.75);
    if (!this.captioned && w >= 0.96) {
      this.captioned = true;
      if (this.cinematic) this.cinematic.caption(t('title.wake'), t('app.subtitle'));
    }

    // a small kick as the eyes catch
    if (w > 0.62 && w < 1.2) this.shake = Math.max(this.shake || 0, 0.035 * (1 - (w - 0.62) / 0.58));

    // 2.05–2.90  he stands; the camera draws back behind him
    const stand = ease((w - 2.05) / 0.80);
    p.sit = 1 - stand;
    p.titleLift = 1;
    // glow settles back to nothing as the world takes the light
    p.setEyeGlow(glow * (1 - ease((w - 2.25) / 0.70)));

    if (w > 2.05) {
      const back = ease((w - 2.05) / 0.85);
      const behind = this.behindPose(this._behindP || (this._behindP = new THREE.Vector3()),
        this._behindL || (this._behindL = new THREE.Vector3()));
      this.camPos.lerp(behind.p, back);
      this.camLook.lerp(behind.l, back);
    }
    this.applyCamera(this.camPos, this.camLook, fov);
    this.fov = fov;

    // 2.35 the world begins under a burst of ember light
    if (w >= 2.35 && !this.handed) {
      this.handed = true;
      const o = clamp01((w - 2.35) / 0.18);
      if (this.dom.flash) this.dom.flash.style.opacity = String(o);
    }
    if (w >= 2.55) this.finish({});
  }

  // verification hook: hold the wake at one moment
  seek(w) {
    if (this.state === 'title') {
      this.state = 'waking';
      if (this.dom.root) this.dom.root.classList.add('out');
      const cin = this.game.cinematic;
      if (cin && !cin.active) { cin.beginPixel('title_wake', { duration: 2.55, hint: t('title.skip') }); this.cinematic = cin; }
    }
    this.freeze = false;
    this.handed = false;
    this.game.player.updateIdle(0.016, { camRig: this.game.camRig });
    this.wake = Math.max(0, w) - 0.0001;
    this.stepWake(0.0001);
    this.freeze = true;
    return { wake: this.wake, eyeOpen: this.game.player.eyeOpen, glow: this.game.player.eyeGlow };
  }

  // the third-person boom the game will take over from
  behindPose(pos, look) {
    const f = this.baseFrame();
    const yaw = this.game.player.yaw + Math.PI + 0.35;
    const pitch = 0.26;
    const dist = 4.5;
    look.set(f.chest.x, f.chest.y + 0.51, f.chest.z);
    pos.set(
      look.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      look.y + Math.sin(pitch) * dist,
      look.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    return { p: pos, l: look };
  }
}
