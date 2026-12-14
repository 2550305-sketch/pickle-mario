// Parchment world map: terrain relief, roads, discovered places, fog of war.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, biomeWeights, terrainHeight } from './world.js';
import { LANDMARKS } from './landmarks.js';
import { t } from './i18n.js';

const CELL = 26;              // metres per fog cell
const STORE = 'aetheria.map';

export class WorldMap {
  constructor(field, roads, landmarks, ui) {
    this.field = field;
    this.roads = roads;
    this.landmarks = landmarks;
    this.ui = ui;
    this.open_ = false;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.base = document.createElement('canvas');
    this.baseSize = 640;
    this.explored = new Set();
    this.found = new Set();
    this.ink = null;
    this.fadeIn = 0;
    this.quests = null;
    this.load();

    this.el = {
      screen: document.getElementById('mapScreen'),
      canvas: document.getElementById('mapCanvas'),
      hint: document.getElementById('mapHint'),
      close: document.getElementById('mapClose'),
      title: document.getElementById('mapTitle'),
    };
    this.ctx = this.el.canvas.getContext('2d');
    this.el.canvas.width = 1024;
    this.el.canvas.height = 1024;

    this.bind();
    this.buildBase();
  }

  // ------------------------------------------------------------- persistence
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || '{}');
      (raw.explored || []).forEach((k) => this.explored.add(k));
      (raw.found || []).forEach((k) => this.found.add(k));
    } catch (e) { /* ignore */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        explored: [...this.explored],
        found: [...this.found],
      }));
    } catch (e) { /* ignore */ }
  }

  cellKey(x, z) {
    return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  }

  explore(x, z, radius = 46) {
    const r = Math.ceil(radius / CELL);
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let changed = false;
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (i * i + j * j > r * r) continue;
        const k = `${cx + i},${cz + j}`;
        if (!this.explored.has(k)) { this.explored.add(k); changed = true; }
      }
    }
    if (changed) this.dirtySave = true;
  }

  isExplored(x, z) {
    return this.explored.has(this.cellKey(x, z));
  }

  // ------------------------------------------------------------------ quests
  setQuests(quests) { this.quests = quests; }

  // ------------------------------------------------------------------- base
  buildBase() {
    const n = this.baseSize;
    this.base.width = n; this.base.height = n;
    const ctx = this.base.getContext('2d');
    const img = ctx.createImageData(n, n);
    const bw = { meadow: 1, forest: 0, desert: 0 };
    const span = WORLD.size;
    for (let j = 0; j < n; j++) {
      const z = (j / (n - 1) - 0.5) * span;
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1) - 0.5) * span;
        const h = this.field.sample(x, z);
        biomeWeights(x, z, bw);
        let r, g, b;
        if (h < WORLD.waterLevel) {
          const d = Math.min(1, -h / 12);
          r = 44 - d * 16; g = 66 - d * 20; b = 84 - d * 14;
        } else {
          const snow = Math.min(1, Math.max(0, (h - 130) / 60));
          const rock = Math.min(1, Math.max(0, (h - 45) / 40));
          // meadow / forest / desert base
          r = 138 * bw.meadow + 84 * bw.forest + 178 * bw.desert;
          g = 146 * bw.meadow + 96 * bw.forest + 158 * bw.desert;
          b = 104 * bw.meadow + 74 * bw.forest + 116 * bw.desert;
          r = r * (1 - rock) + 138 * rock;
          g = g * (1 - rock) + 132 * rock;
          b = b * (1 - rock) + 122 * rock;
          r = r * (1 - snow) + 236 * snow;
          g = g * (1 - snow) + 238 * snow;
          b = b * (1 - snow) + 234 * snow;
        }
        // hill shading from the height gradient
        const e = 6;
        const hx = this.field.sample(x + e, z) - this.field.sample(x - e, z);
        const hz = this.field.sample(x, z + e) - this.field.sample(x, z - e);
        const shade = Math.max(0.55, Math.min(1.35, 1 - (hx * 0.7 + hz * 0.5) * 0.045));
        const k = (j * n + i) * 4;
        img.data[k] = Math.min(255, r * shade);
        img.data[k + 1] = Math.min(255, g * shade);
        img.data[k + 2] = Math.min(255, b * shade);
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // roads: a wagon road is drawn as ink with a lighter worn core, a footpath
    // as a dotted thread. The lines come from the same polyline the world walks.
    const toPx = (v) => ((v + span / 2) / span) * n;
    const tracePath = (pts) => {
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const X = toPx(pt[0]), Z = toPx(pt[1]);
        if (i === 0) ctx.moveTo(X, Z); else ctx.lineTo(X, Z);
      });
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of this.roads.mapLines()) {
      if (p.kind !== 'main') continue;
      tracePath(p.pts);
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(92,72,46,0.95)';
      ctx.lineWidth = p.paved ? 5.0 : 4.4;
      ctx.stroke();
      tracePath(p.pts);
      ctx.strokeStyle = p.paved ? 'rgba(196,176,138,0.85)' : 'rgba(168,144,104,0.80)';
      ctx.lineWidth = p.paved ? 2.5 : 2.0;
      ctx.stroke();
    }
    for (const p of this.roads.mapLines()) {
      if (p.kind === 'main') continue;
      tracePath(p.pts);
      ctx.setLineDash([1.6, 3.4]);
      ctx.strokeStyle = 'rgba(104,84,54,0.9)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // parchment tint + grain
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(226,205,168,0.55)';
    ctx.fillRect(0, 0, n, n);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 2600; i++) {
      const a = Math.random() * 0.05;
      ctx.fillStyle = `rgba(90,70,40,${a})`;
      ctx.fillRect(Math.random() * n, Math.random() * n, 2, 2);
    }
    const g = ctx.createRadialGradient(n / 2, n / 2, n * 0.25, n / 2, n / 2, n * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(60,42,22,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  }

  // ---------------------------------------------------------------- display
  bind() {
    const c = this.el.canvas;
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.panX = drag.px + (e.clientX - drag.x) * 1.4;
      this.panY = drag.py + (e.clientY - drag.y) * 1.4;
      this.clampPan();
    });
    c.addEventListener('pointerup', () => { drag = null; });
    c.addEventListener('wheel', (e) => {
      this.zoom = Math.max(1, Math.min(4.2, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
      this.clampPan();
      e.preventDefault();
    }, { passive: false });
    this.el.close.addEventListener('click', () => this.close());
  }

  clampPan() {
    const lim = 620 * this.zoom;
    this.panX = Math.max(-lim, Math.min(lim, this.panX));
    this.panY = Math.max(-lim, Math.min(lim, this.panY));
  }

  toggle() { this.open_ ? this.close() : this.open(); }

  open(inset = false) {
    this.open_ = true;
    this.inset = inset;
    this.fadeIn = 0;
    this.el.screen.classList.remove('hidden');
    this.el.screen.classList.toggle('inset', inset);
    this.el.title.textContent = inset ? t('map.inset') : t('map.title');
    if (!inset) { this.zoom = Math.max(this.zoom, 1.1); }
    this.draw();
  }

  close() {
    this.open_ = false;
    this.el.screen.classList.add('hidden');
    if (this.ui && this.ui.onMapClosed) this.ui.onMapClosed();
  }

  get isOpen() { return this.open_; }

  discover(id, animate = true) {
    if (this.found.has(id)) return false;
    this.found.add(id);
    this.save();
    const lm = LANDMARKS.find((l) => l.id === id);
    if (animate && lm) this.ink = { id, t: 0, x: lm.x, z: lm.z };
    return true;
  }

  inkTo(id) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return;
    this.ink = { id, t: 0, x: lm.x, z: lm.z };
  }

  update(dt, player) {
    if (player) {
      this.explore(player.pos.x, player.pos.z, 52);
      if (this.dirtySave && Math.random() < 0.02) { this.dirtySave = false; this.save(); }
    }
    if (this.ink) {
      this.ink.t += dt;
      if (this.ink.t > 3.4) this.ink = null;
    }
    if (this.open_) {
      this.fadeIn = Math.min(1, this.fadeIn + dt * 3);
      this.draw(player);
    }
  }

  worldToCanvas(x, z, n) {
    return [((x + WORLD.size / 2) / WORLD.size) * n, ((z + WORLD.size / 2) / WORLD.size) * n];
  }

  draw(player) {
    const ctx = this.ctx;
    const n = this.el.canvas.width;
    ctx.clearRect(0, 0, n, n);

    // view transform: map fills the canvas with zoom and pan
    const z = this.zoom * 1.0;
    const cx = n / 2 + this.panX * (n / 900);
    const cy = n / 2 + this.panY * (n / 900);
    const scale = (n / this.baseSize) * z;
    const w = this.baseSize * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, cx - w / 2, cy - w / 2, w, w);

    // fog of war: draw dark parchment over unexplored ground
    const fog = document.createElement('canvas');
    fog.width = fog.height = 512;
    const fctx = fog.getContext('2d');
    fctx.fillStyle = 'rgba(26,20,14,0.92)';
    fctx.fillRect(0, 0, 512, 512);
    fctx.globalCompositeOperation = 'destination-out';
    const span = WORLD.size;
    for (const key of this.explored) {
      const [cx2, cz2] = key.split(',').map(Number);
      const x = (cx2 + 0.5) * CELL, zz = (cz2 + 0.5) * CELL;
      const px = ((x + span / 2) / span) * 512;
      const py = ((zz + span / 2) / span) * 512;
      const grd = fctx.createRadialGradient(px, py, 0, px, py, 32);
      grd.addColorStop(0, 'rgba(0,0,0,1)');
      grd.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = grd;
      fctx.beginPath(); fctx.arc(px, py, 32, 0, Math.PI * 2); fctx.fill();
    }
    ctx.globalAlpha = 0.94;
    ctx.drawImage(fog, cx - w / 2, cy - w / 2, w, w);
    ctx.globalAlpha = 1;

    // landmarks
    const toC = (x, zz) => {
      const px = ((x + span / 2) / span) * w + (cx - w / 2);
      const py = ((zz + span / 2) / span) * w + (cy - w / 2);
      return [px, py];
    };
    // the camp is always known
    if (!this.found.has('camp')) this.found.add('camp');
    for (const lm of LANDMARKS) {
      const known = this.found.has(lm.id);
      const [px, py] = toC(lm.x, lm.z);
      if (!known) continue;
      const inkT = this.ink && this.ink.id === lm.id ? Math.min(1, this.ink.t / 1.1) : 1;
      // ink stroke: a quick hand-drawn ring
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(38,26,14,0.95)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const a0 = -Math.PI * 0.6;
      ctx.arc(0, 0, 11, a0, a0 + Math.PI * 2 * inkT);
      ctx.stroke();
      if (inkT > 0.6) {
        ctx.globalAlpha = (inkT - 0.6) / 0.4;
        // icon
        ctx.fillStyle = 'rgba(32,22,12,0.95)';
        if (lm.icon === 'tower') { ctx.fillRect(-2.5, -7, 5, 12); ctx.fillRect(-5, -9, 10, 2.4); }
        else if (lm.icon === 'arch') { ctx.beginPath(); ctx.arc(0, -1, 5, Math.PI, 0); ctx.stroke(); }
        else if (lm.icon === 'lake') { ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.4, 0, 0, Math.PI * 2); ctx.fill(); }
        else if (lm.icon === 'cave') { ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI); ctx.fill(); }
        else if (lm.icon === 'camp') { ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 4); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); }
        ctx.font = '600 17px "Noto Serif KR", serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(28,18,8,0.95)';
        ctx.fillText(lm.name, 0, 27);
        ctx.font = '400 11px "Noto Serif KR", serif';
        ctx.fillStyle = 'rgba(60,44,24,0.85)';
        ctx.fillText(lm.sub, 0, 41);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // the forks: a signpost glyph exactly where the signpost stands in the world
    for (const f of this.roads.forks) {
      if (!this.isExplored(f.x, f.z)) continue;
      const [px, py] = toC(f.x, f.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(40,28,14,0.9)';
      ctx.fillStyle = 'rgba(40,28,14,0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 5); ctx.lineTo(0, -5);
      ctx.stroke();
      // two little boards hanging off the post
      ctx.beginPath();
      ctx.moveTo(0, -4.4); ctx.lineTo(5.2, -4.4); ctx.lineTo(5.2, -2.0); ctx.lineTo(0, -2.0);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -1.2); ctx.lineTo(-4.6, -1.2); ctx.lineTo(-4.6, 1.0); ctx.lineTo(0, 1.0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // quest markers: the tracked main mission in gold, taken sub missions in bronze
    if (this.quests) {
      const snap = this.quests.snapshot();
      const now = performance.now();
      const drawMark = (x, zz, symbol, gold) => {
        const [px, py] = toC(x, zz);
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.003);
        ctx.save();
        ctx.translate(px, py);
        if (gold) {
          ctx.beginPath();
          ctx.moveTo(0, -12); ctx.lineTo(9, 0); ctx.lineTo(0, 12); ctx.lineTo(-9, 0); ctx.closePath();
          ctx.fillStyle = 'rgba(214,166,74,.95)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(42,26,10,.9)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // a soft gold breath around the tracked objective
          ctx.beginPath();
          ctx.arc(0, 0, 16 + pulse * 9, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,204,120,${0.40 - pulse * 0.24})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath();
          ctx.strokeStyle = 'rgba(140,104,60,.9)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.font = '600 13px "Noto Serif KR", serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = gold ? 'rgba(255,232,184,.96)' : 'rgba(120,92,56,.9)';
        ctx.fillText(symbol, 0, -20);
        ctx.restore();
      };
      if (snap.tracker && snap.tracker.target) {
        drawMark(snap.tracker.target.x, snap.tracker.target.z, t('quest.marker.main'), true);
      }
      for (const s of snap.subs) {
        if (s.state !== 'active' || !s.place) continue;
        drawMark(s.place.x, s.place.z, t('quest.marker.sub'), false);
      }
    }

    // player
    if (player) {
      const [px, py] = toC(player.pos.x, player.pos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-player.yaw + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.6); ctx.lineTo(-6, 7); ctx.closePath();
      ctx.fillStyle = '#ffcf7a';
      ctx.strokeStyle = 'rgba(40,24,8,0.9)';
      ctx.lineWidth = 1.4;
      ctx.fill(); ctx.stroke();
      ctx.restore();
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.003);
      ctx.beginPath();
      ctx.arc(px, py, 16 + pulse * 6, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,196,110,${0.35 - pulse * 0.2})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // compass
    ctx.save();
    ctx.translate(n - 66, 66);
    ctx.fillStyle = 'rgba(40,28,14,0.75)';
    ctx.font = '700 15px "Cinzel", serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -22);
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(5, 4); ctx.lineTo(0, 0); ctx.lineTo(-5, 4); ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.restore();

    // quest legend in screen space on its own slip of parchment, so it stays
    // legible over the fog and at any zoom
    {
      // one legend slip for the whole sheet: the two kinds of road, the signpost,
      // and the quest marks once the journal is open
      ctx.save();
      ctx.font = '600 18px "Noto Serif KR", serif';
      const lines = [
        { label: t('map.legend.road'), kind: 'road' },
        { label: t('map.legend.trail'), kind: 'trail' },
        { label: t('map.legend.sign'), kind: 'sign' },
      ];
      if (this.quests) {
        lines.push({ label: '◆ ' + t('quest.marker.main'), kind: 'text' });
        lines.push({ label: '◇ ' + t('quest.marker.sub'), kind: 'text' });
      }
      let wmax = 0;
      for (const l of lines) wmax = Math.max(wmax, ctx.measureText(l.label).width);
      const rowH = 25;
      const hgt = 16 + lines.length * rowH;
      const x0 = 16, y0 = n - hgt - 16, w = wmax + 74;
      ctx.fillStyle = 'rgba(228,206,168,0.92)';
      ctx.fillRect(x0, y0, w, hgt);
      ctx.strokeStyle = 'rgba(86,62,30,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 3, y0 + 3, w - 6, hgt - 6);
      let y = y0 + 16 + rowH * 0.5;
      for (const l of lines) {
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(46,30,12,0.92)';
        if (l.kind === 'text') {
          ctx.fillText(l.label, x0 + 12, y + 6);
        } else {
          ctx.fillText(l.label, x0 + 52, y + 6);
          // a sample of the very line the map draws
          if (l.kind === 'road') {
            ctx.strokeStyle = 'rgba(92,72,46,0.95)'; ctx.lineWidth = 4.4;
            ctx.beginPath(); ctx.moveTo(x0 + 14, y); ctx.lineTo(x0 + 44, y); ctx.stroke();
            ctx.strokeStyle = 'rgba(196,176,138,0.9)'; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(x0 + 14, y); ctx.lineTo(x0 + 44, y); ctx.stroke();
          } else if (l.kind === 'trail') {
            ctx.setLineDash([1.6, 3.4]);
            ctx.strokeStyle = 'rgba(104,84,54,0.9)'; ctx.lineWidth = 2.0;
            ctx.beginPath(); ctx.moveTo(x0 + 14, y); ctx.lineTo(x0 + 44, y); ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.save();
            ctx.translate(x0 + 29, y);
            ctx.strokeStyle = 'rgba(40,28,14,0.9)'; ctx.fillStyle = 'rgba(40,28,14,0.9)';
            ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, -5); ctx.stroke();
            ctx.fillRect(0, -4.4, 5.2, 2.4);
            ctx.fillRect(-4.6, -1.2, 4.6, 2.2);
            ctx.restore();
          }
        }
        y += rowH;
      }
      ctx.restore();
    }
  }
}
