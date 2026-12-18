// Parchment world map: terrain relief, the road network, the places that have
// been discovered, the bandit camps, quest marks and the fog of war.
//
//   M / the map button   open and close (the game keeps running underneath)
//   wheel / pinch        zoom around the pointer
//   drag                 pan the sheet
//   + − ⌂ buttons        zoom in, out and back to the whole valley
//   hover / tap          a compact card for a place, a camp or a mission
//
// Discovered places are kept in localStorage ('aetheria.map'), so the fog and
// every ink mark survive a reload. Undiscovered ground is dark parchment.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, biomeWeights } from './world.js';
import { LANDMARKS, PLACE_MARKERS } from './landmarks.js';
import { CAVE_PLAN } from './cave.js';
import { forestDensity } from './forest.js';
import { GREAT } from './greattree.js';
import { MOUNTAIN } from './mountain.js';
import { DESERT, OASIS } from './desert.js';
import { mulberry32 } from './noise.js';
import { t, onLocale } from './i18n.js';

const CELL = 26;              // metres per fog cell
const STORE = 'aetheria.map';
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;

export class WorldMap {
  constructor(field, roads, landmarks, ui) {
    this.field = field;
    this.roads = roads;
    this.landmarks = landmarks;
    this.ui = ui;
    this.open_ = false;
    this.inset = false;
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
    this.camps = [];
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.pointers = new Map();
    this.drag = null;
    this.pinch = null;
    this.pick = null;
    this.hover = null;
    this.marks = [];
    this.markers = PLACE_MARKERS;
    this.spots = [];            // M5 · fishing banks and cooking hearths
    this.bosses = [];           // M6 · dungeon and warden marks (bosses.js)
    this.estate = null;          // the keeper's homestead: { level, built[], inscribed, rev }
    this.fogCanvas = null;
    this.fogDirty = true;
    this._fogInset = null;
    this.playerPos = null;
    this.load();
    // the camp is where the story starts: it is known before the first frame
    this.found.add('camp');
    this.save();

    this.el = {
      screen: document.getElementById('mapScreen'),
      frame: document.getElementById('mapFrame'),
      canvas: document.getElementById('mapCanvas'),
      hint: document.getElementById('mapHint'),
      close: document.getElementById('mapClose'),
      title: document.getElementById('mapTitle'),
      zoom: document.getElementById('mapZoom'),
      zoomIn: document.getElementById('mapZoomIn'),
      zoomOut: document.getElementById('mapZoomOut'),
      zoomReset: document.getElementById('mapZoomReset'),
      info: document.getElementById('mapInfo'),
      infoT: document.querySelector('#mapInfo .it'),
      infoS: document.querySelector('#mapInfo .is'),
      infoM: document.querySelector('#mapInfo .im'),
    };
    this.ctx = this.el.canvas.getContext('2d');

    this.bind();
    this.buildBase();
    this.resize();
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.el.canvas);
    }
    onLocale(() => this.applyLocale());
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
    if (changed) { this.dirtySave = true; this.fogDirty = true; }
  }

  isExplored(x, z) {
    return this.explored.has(this.cellKey(x, z));
  }

  // ---------------------------------------------------------------- systems
  setQuests(quests) { this.quests = quests; }

  // M5 · the fishing banks and the hearths drawn on the sheet
  setSpots(spots) { this.spots = spots || []; }

  setCamps(camps) { this.camps = camps || []; }
  setBosses(list) { this.bosses = list || []; }
  // the seven beasts' grounds and the seven hidden gems: the sheet keeps them
  setBeasts(list) { this.beasts = list || null; }
  setRelics(snap) { this.relics = snap || null; }
  // the keeper's own estate: its rank and every building standing on the plot
  setEstate(info) { this.estate = info || null; }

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
          // the dunes are high ground on the eastern bench but they are sand, not rock
          const rock = Math.min(1, Math.max(0, (h - 45) / 40)) * (1 - 0.78 * bw.desert);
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
    // the closed roof of the blackmoss wood: stippled crowns over the dark ground,
    // so the sheet shows a forest and not just a darker field
    {
      const cr = mulberry32(9173);
      for (let yy = 0; yy < n; yy += 4) {
        for (let xx = 0; xx < n; xx += 4) {
          const wx = (xx / (n - 1) - 0.5) * span;
          const wz = (yy / (n - 1) - 0.5) * span;
          const d = forestDensity(wx, wz);
          if (d < 0.30) continue;
          const px = xx + (cr() - 0.5) * 4.5;
          const py = yy + (cr() - 0.5) * 4.5;
          const rad = 1.1 + cr() * 1.7;
          ctx.fillStyle = `rgba(40,58,32,${(0.20 + d * 0.30).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();
          if (cr() < 0.4) {
            ctx.fillStyle = `rgba(96,116,66,${(0.10 + d * 0.14).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(px - rad * 0.5, py - rad * 0.5, rad * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    // the World Tree stands as a pale gold ring and crown on the north-west summit,
    // so the land itself reads as a sanctuary before its place is ever inked in
    {
      const cx = ((GREAT.x + span / 2) / span) * n;
      const cz = ((GREAT.z + span / 2) / span) * n;
      const grd = ctx.createRadialGradient(cx, cz, 1, cx, cz, 22);
      grd.addColorStop(0, 'rgba(232,214,140,0.42)');
      grd.addColorStop(0.5, 'rgba(150,156,92,0.22)');
      grd.addColorStop(1, 'rgba(120,130,80,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(cx, cz, 22, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(cx, cz);
      ctx.strokeStyle = 'rgba(64,48,24,0.55)';
      ctx.fillStyle = 'rgba(58,76,40,0.6)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
      // a crown of stippled leaves above the trunk
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2 + 0.3;
        const rr = 4.5 + (k % 3) * 2.1;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr - 2, 2.3 + (k % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillRect(-1.6, -2, 3.2, 9);
      ctx.restore();
    }
    // the frost ridge: a pale, cold shoulder stippled with snow on the north map
    {
      const cx = ((MOUNTAIN.x + span / 2) / span) * n;
      const cz = ((MOUNTAIN.z + span / 2) / span) * n;
      const grd = ctx.createRadialGradient(cx, cz, 1, cx, cz, 24);
      grd.addColorStop(0, 'rgba(210,228,244,0.34)');
      grd.addColorStop(0.6, 'rgba(178,200,222,0.16)');
      grd.addColorStop(1, 'rgba(160,186,210,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(cx, cz, 24, 0, Math.PI * 2); ctx.fill();
      // winter hatching: short cold strokes scattered over the high ground
      const hr = mulberry32(4411);
      ctx.strokeStyle = 'rgba(92,110,132,0.34)';
      ctx.lineWidth = 0.8;
      for (let k = 0; k < 34; k++) {
        const a = hr() * Math.PI * 2, rr = Math.sqrt(hr()) * 17;
        const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        ctx.beginPath(); ctx.moveTo(x - 1.4, z + 1.0); ctx.lineTo(x + 1.4, z - 1.0); ctx.stroke();
      }
    }
    // the Ash Dunes: a warm ochre wash over the eastern sand sea, wind-combed
    // ripple strokes across the dunes, and the spring pool of the oasis
    {
      const cx = ((DESERT.x + span / 2) / span) * n;
      const cz = ((DESERT.z + span / 2) / span) * n;
      const grd = ctx.createRadialGradient(cx, cz, 2, cx, cz, 44);
      grd.addColorStop(0, 'rgba(232,194,128,0.32)');
      grd.addColorStop(0.55, 'rgba(214,172,112,0.16)');
      grd.addColorStop(1, 'rgba(206,166,110,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(cx, cz, 44, 0, Math.PI * 2); ctx.fill();
      const dr = mulberry32(7717);
      // ripple crests: short wavy strokes riding the same wind that shapes the dunes
      const wux = 0.83, wuz = 0.56;
      for (let k = 0; k < 150; k++) {
        const a = dr() * Math.PI * 2, rr = Math.pow(dr(), 0.62) * 40;
        const x0 = cx + Math.cos(a) * rr * 1.10, z0 = cz + Math.sin(a) * rr * 0.95;
        const len = 5 + dr() * 10;
        const nx = -wuz, nz = wux;
        const bow = (dr() - 0.5) * 3.4;
        ctx.beginPath();
        ctx.moveTo(x0 - wux * len, z0 - wuz * len);
        ctx.quadraticCurveTo(x0 + nx * bow, z0 + nz * bow, x0 + wux * len, z0 + wuz * len);
        ctx.strokeStyle = k % 3 === 0 ? 'rgba(252,230,182,0.46)' : 'rgba(118,82,42,0.38)';
        ctx.lineWidth = 0.9 + dr() * 0.8;
        ctx.stroke();
      }
      // the spring: a teal eye in the sand with a ring of palms around it
      const ox = ((OASIS.x + span / 2) / span) * n;
      const oz = ((OASIS.z + span / 2) / span) * n;
      const og = ctx.createRadialGradient(ox, oz, 0.4, ox, oz, 9);
      og.addColorStop(0, 'rgba(104,186,186,0.75)');
      og.addColorStop(0.5, 'rgba(84,150,150,0.42)');
      og.addColorStop(1, 'rgba(84,140,130,0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(ox, oz, 9, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(ox, oz);
      ctx.fillStyle = 'rgba(54,124,130,0.86)';
      ctx.beginPath(); ctx.ellipse(0, 0, 2.8, 2.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(58,42,22,0.58)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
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
    ctx.fillStyle = 'rgba(230,210,172,0.42)';
    ctx.fillRect(0, 0, n, n);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 2600; i++) {
      const a = Math.random() * 0.05;
      ctx.fillStyle = `rgba(90,70,40,${a})`;
      ctx.fillRect(Math.random() * n, Math.random() * n, 2, 2);
    }
    const g = ctx.createRadialGradient(n / 2, n / 2, n * 0.25, n / 2, n / 2, n * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(60,42,22,0.40)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, n, n);
  }

  // ------------------------------------------------------------ size / input
  // a browser under memory pressure can let go of the backing store of a canvas
  // that is not on screen: the sheet's terrain base is such a canvas, so before
  // it is shown a few specks are read back and the terrain is redrawn if the
  // image has gone blank
  baseLooksEmpty() {
    try {
      const c = this.base.getContext('2d');
      for (const [x, y] of [[320, 320], [100, 100], [540, 540], [200, 480], [460, 160]]) {
        if (c.getImageData(x, y, 1, 1).data[3] !== 0) return false;
      }
      return true;
    } catch (e) { return false; }
  }

  resize() {
    const c = this.el.canvas;
    const rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(rect.width * dpr));
    if (c.width === w && c.height === w) return;
    this.dpr = dpr;
    c.width = w;
    c.height = w;
    this.clampPan();
    if (this.open_ && this.inset && this.ink) this.centerOn(this.ink.x, this.ink.z);
    if (this.open_) this.draw();
  }

  bind() {
    const c = this.el.canvas;
    c.addEventListener('pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = {
          dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          zoom: this.zoom,
          mx: (a.x + b.x) / 2,
          my: (a.y + b.y) / 2,
          px: this.panX,
          py: this.panY,
        };
        this.drag = null;
        return;
      }
      this.drag = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY, moved: 0 };
      c.style.cursor = 'grabbing';
    });
    c.addEventListener('pointermove', (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const rect = c.getBoundingClientRect();
        this.setZoom(this.pinch.zoom * (d / this.pinch.dist),
          (this.pinch.mx - rect.left) * (c.width / rect.width),
          (this.pinch.my - rect.top) * (c.width / rect.height));
        this.panX = this.pinch.px + (mx - this.pinch.mx);
        this.panY = this.pinch.py + (my - this.pinch.my);
        this.clampPan();
        return;
      }
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        this.drag.moved += Math.abs(dx) + Math.abs(dy);
        this.panX = this.drag.px + dx * this.dpr;
        this.panY = this.drag.py + dy * this.dpr;
        this.clampPan();
        return;
      }
      // hover (mouse only): a light card that follows the place under the cursor
      if (e.pointerType === 'mouse') {
        const hit = this.pickAt(e.clientX, e.clientY);
        const key = hit ? `${hit.kind}:${hit.id || hit.title}` : null;
        const prev = this.hover ? `${this.hover.kind}:${this.hover.id || this.hover.title}` : null;
        if (key !== prev) {
          this.hover = hit;
          if (!this.pick) this.renderInfo(hit);
        }
        c.style.cursor = hit ? 'pointer' : 'grab';
      }
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.drag) {
        const moved = this.drag.moved;
        this.drag = null;
        c.style.cursor = 'grab';
        if (moved < 6) {
          this.pick = this.pickAt(e.clientX, e.clientY);
          this.renderInfo(this.pick);
        }
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => {
      this.hover = null;
      if (!this.pick) this.renderInfo(null);
    });
    c.addEventListener('wheel', (e) => {
      const rect = c.getBoundingClientRect();
      this.setZoom(this.zoom * (e.deltaY > 0 ? 0.88 : 1.14),
        (e.clientX - rect.left) * (c.width / rect.width),
        (e.clientY - rect.top) * (c.width / rect.height));
      e.preventDefault();
    }, { passive: false });
    this.el.close.addEventListener('click', () => this.close());
    if (this.el.zoomIn) this.el.zoomIn.addEventListener('click', () => this.zoomButton(1.35));
    if (this.el.zoomOut) this.el.zoomOut.addEventListener('click', () => this.zoomButton(1 / 1.35));
    if (this.el.zoomReset) this.el.zoomReset.addEventListener('click', () => {
      this.zoom = MIN_ZOOM; this.panX = 0; this.panY = 0; this.draw();
    });
  }

  setZoom(next, mx, my) {
    const c = this.el.canvas;
    const n = c.width;
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (mx === undefined) mx = n / 2;
    if (my === undefined) my = n / 2;
    const z0 = this.zoom;
    const x0 = n / 2 + this.panX - (n * z0) / 2;
    const y0 = n / 2 + this.panY - (n * z0) / 2;
    const fx = (mx - x0) / (n * z0);
    const fy = (my - y0) / (n * z0);
    this.zoom = z;
    this.panX = mx - fx * n * z - n / 2 + (n * z) / 2;
    this.panY = my - fy * n * z - n / 2 + (n * z) / 2;
    this.clampPan();
    if (this.open_) this.draw();
  }

  zoomButton(f) {
    this.setZoom(this.zoom * f);
  }

  clampPan() {
    const n = this.el.canvas.width || 1024;
    const lim = (n * (this.zoom - 1)) / 2 + n * 0.06;
    this.panX = Math.max(-lim, Math.min(lim, this.panX));
    this.panY = Math.max(-lim, Math.min(lim, this.panY));
  }

  // ------------------------------------------------------------------ state
  toggle() { this.open_ ? this.close() : this.open(); }

  open(inset = false) {
    this.open_ = true;
    this.inset = inset;
    this.fadeIn = 0;
    this.pick = null;
    this.hover = null;
    // if the terrain base was dropped by the browser while the sheet was away,
    // draw it again so the map never opens on an empty sheet
    if (this.baseLooksEmpty()) { this.buildBase(); this.fogDirty = true; }
    this.renderInfo(null);
    this.el.screen.classList.remove('hidden');
    this.el.screen.classList.toggle('inset', inset);
    document.body.classList.add('map-open');
    if (inset) {
      // a small sheet: show the valley around the place being inked, centred
      this.zoom = 2.4;
      this.panX = 0; this.panY = 0;
    } else {
      // open on the mage's own country, not on a continent of fog
      const touch = document.body.classList.contains('touch');
      this.zoom = Math.max(this.zoom, touch ? 2.4 : 1.6);
    }
    this.resize();
    if (!inset && this.playerPos) { this.centerOn(this.playerPos.x, this.playerPos.z); this.draw(); }
    this.applyLocale();
    this.draw();
  }

  close() {
    this.open_ = false;
    this.el.screen.classList.add('hidden');
    document.body.classList.remove('map-open');
    this.save();
    if (this.ui && this.ui.onMapClosed) this.ui.onMapClosed();
  }

  get isOpen() { return this.open_; }

  applyLocale() {
    if (!this.el.title) return;
    this.el.title.textContent = this.inset ? t('map.inset') : t('map.title');
    if (this.el.hint) {
      const touch = document.body.classList.contains('touch');
      this.el.hint.textContent = t(touch ? 'map.hint.touch' : 'map.hint');
    }
    if (this.el.close) this.el.close.setAttribute('aria-label', t('map.close'));
    if (this.el.zoomIn) this.el.zoomIn.setAttribute('aria-label', t('map.zoom.in'));
    if (this.el.zoomOut) this.el.zoomOut.setAttribute('aria-label', t('map.zoom.out'));
    if (this.el.zoomReset) this.el.zoomReset.setAttribute('aria-label', t('map.zoom.reset'));
    if (this.open_) this.draw();
  }

  discover(id, animate = true) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return false;
    if (this.found.has(id)) return false;
    this.found.add(id);
    this.save();
    if (animate) this.ink = { id, t: 0, x: lm.x, z: lm.z };
    return true;
  }

  inkTo(id) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (!lm) return;
    this.ink = { id, t: 0, x: lm.x, z: lm.z };
    if (this.open_ && this.inset) this.centerOn(lm.x, lm.z);
  }

  centerOn(x, z) {
    const n = this.el.canvas.width || 1024;
    const span = WORLD.size;
    const fx = (x + span / 2) / span - 0.5;
    const fz = (z + span / 2) / span - 0.5;
    this.panX = -fx * n * this.zoom;
    this.panY = -fz * n * this.zoom;
    this.clampPan();
  }

  update(dt, player) {
    if (player) {
      this.playerPos = player.pos;
      this.explore(player.pos.x, player.pos.z, 64);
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

  // ------------------------------------------------------------- transforms
  viewBox() {
    const n = this.el.canvas.width;
    const z = this.zoom;
    const size = n * z;
    const x0 = n / 2 + this.panX - size / 2;
    const y0 = n / 2 + this.panY - size / 2;
    return { n, z, size, x0, y0 };
  }

  screenOf(x, z, v) {
    const span = WORLD.size;
    return [v.x0 + ((x + span / 2) / span) * v.size, v.y0 + ((z + span / 2) / span) * v.size];
  }

  worldToCanvas(x, z, n) {
    return [((x + WORLD.size / 2) / WORLD.size) * n, ((z + WORLD.size / 2) / WORLD.size) * n];
  }

  // which thing sits under this pointer: missions first, then places, then camps
  pickAt(clientX, clientY) {
    const c = this.el.canvas;
    const rect = c.getBoundingClientRect();
    if (!rect.width) return null;
    const mx = (clientX - rect.left) * (c.width / rect.width);
    const my = (clientY - rect.top) * (c.height / rect.height);
    const v = this.viewBox();
    const R = 15 * this.dpr;
    let best = null, bestD = R * R;
    for (const m of this.marks) {
      const [px, py] = this.screenOf(m.x, m.z, v);
      const d = (px - mx) ** 2 + (py - my) ** 2;
      if (d < bestD) { bestD = d; best = m; }
    }
    if (best) return best;
    for (const lm of LANDMARKS) {
      if (!this.found.has(lm.id)) continue;
      const [px, py] = this.screenOf(lm.x, lm.z, v);
      const d = (px - mx) ** 2 + (py - my) ** 2;
      if (d < bestD) { bestD = d; best = { kind: 'place', id: lm.id, x: lm.x, z: lm.z }; }
    }
    for (const camp of this.camps) {
      if (!this.isExplored(camp.x, camp.z)) continue;
      const [px, py] = this.screenOf(camp.x, camp.z, v);
      const d = (px - mx) ** 2 + (py - my) ** 2;
      if (d < bestD) { bestD = d; best = { kind: 'camp', id: camp.id, x: camp.x, z: camp.z, cleared: camp.cleared }; }
    }
    // the shop and inn doors inside a town that has already been found
    for (const mk of PLACE_MARKERS) {
      if (!this.found.has(mk.town)) continue;
      const [px, py] = this.screenOf(mk.x, mk.z, v);
      const d = (px - mx) ** 2 + (py - my) ** 2;
      if (d < bestD) { bestD = d; best = { kind: 'marker', id: mk.id, key: mk.key, x: mk.x, z: mk.z }; }
    }
    // the fishing banks and the hearths
    for (const sp of (this.spots || [])) {
      if (!this.isExplored(sp.x, sp.z)) continue;
      const [px, py] = this.screenOf(sp.x, sp.z, v);
      const d = (px - mx) ** 2 + (py - my) ** 2;
      if (d < bestD) { bestD = d; best = { kind: 'spot', id: sp.id, x: sp.x, z: sp.z, spot: sp }; }
    }
    return best;
  }

  distTo(x, z) {
    const p = this.playerPos;
    return p ? Math.round(Math.hypot(p.x - x, p.z - z)) : null;
  }

  // the little card at the foot of the sheet
  renderInfo(item) {
    const box = this.el.info;
    if (!box) return;
    if (this.el.hint) this.el.hint.classList.toggle('off', !!item);
    if (!item) { box.classList.add('hidden'); return; }
    let title = '', sub = '', meta = '';
    if (item.kind === 'place') {
      const lm = LANDMARKS.find((l) => l.id === item.id);
      if (!lm) { box.classList.add('hidden'); return; }
      title = t(`landmark.${lm.key}.name`);
      sub = t(`landmark.${lm.key}.sub`);
      const d = this.distTo(lm.x, lm.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
      const snap = this.quests ? this.quests.snapshot() : null;
      if (snap && snap.tracker && snap.tracker.target && snap.tracker.target.landmark === lm.id) {
        meta += ` · ◆ ${t(snap.tracker.titleKey)}`;
      }
    } else if (item.kind === 'camp') {
      title = t(`bandit.camp.${item.id}`);
      sub = item.cleared ? t('map.info.campCleared') : t('map.info.campActive');
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
    } else if (item.kind === 'marker') {
      title = t(`marker.${item.key}.name`);
      sub = t(`marker.${item.key}.sub`);
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
    } else if (item.kind === 'spot') {
      title = t(item.spot.nameKey);
      sub = t(item.spot.subKey);
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
    } else if (item.kind === 'relic') {
      title = t(`relic.${item.id}.name`);
      sub = t(`relic.${item.id}.where`);
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
      const found = this.relics && this.relics.items ? this.relics.items.find((x) => x.id === item.id) : null;
      if (found) meta += ` · ${t(found.found ? 'relic.state.claimed' : 'relic.state.hidden')}`;
    } else if (item.kind === 'boss') {
      const bs = (this.bosses || []).find((b) => b.id === item.id);
      if (!bs) { box.classList.add('hidden'); return; }
      title = t(`boss.${bs.id}.name`);
      sub = t(`boss.${bs.id}.title`);
      const d = this.distTo(bs.x, bs.z);
      const state = bs.defeated ? t('map.info.bossDone') : t('map.info.bossActive');
      meta = d === null ? state : `${t('map.info.near', { dist: d })} · ${state}`;
    } else if (item.kind === 'beast') {
      title = t(`beast.${item.id}.name`);
      sub = t(`beast.${item.id}.lair`);
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
    } else if (item.kind === 'quest') {
      title = item.title;
      sub = item.body;
      const d = this.distTo(item.x, item.z);
      meta = d === null ? '' : t('map.info.near', { dist: d });
    } else if (item.kind === 'estate') {
      // the homestead card: its rank, how many buildings stand and of what kinds,
      // and how far the keeper is from its gate right now
      const es = this.estate || { level: 0, built: [], inscribed: false };
      const lv = Math.max(0, Math.min(3, es.level || 0));
      title = t(`estate.rank.${lv}`);
      const list = es.built || [];
      if (list.length) {
        const counts = {};
        for (const b of list) counts[b.type] = (counts[b.type] || 0) + 1;
        const kinds = Object.keys(counts)
          .map((k) => `${t(`build.${k}.name`)}${counts[k] > 1 ? ' ×' + counts[k] : ''}`).join(' · ');
        sub = t('map.info.estateBuilt', { n: list.length, kinds });
      } else {
        sub = t('map.info.estateEmpty');
      }
      const ex = es.x !== undefined ? es.x : item.x, ez = es.z !== undefined ? es.z : item.z;
      const d = this.distTo(ex, ez);
      meta = d === null ? '' : t('map.info.near', { dist: d });
      if (es.inscribed) meta += (meta ? ' · ' : '') + t('map.info.estateInked');
    }
    this.el.infoT.textContent = title;
    this.el.infoS.textContent = sub;
    this.el.infoM.textContent = meta;
    this.el.infoM.classList.toggle('hidden', !meta);
    box.classList.remove('hidden');
  }

  // ---------------------------------------------------------------- drawing
  buildFog() {
    const F = 128;
    const span = WORLD.size;
    const rev = new Uint8Array(F * F);
    const R = 3;
    const rr = R * R;
    for (const key of this.explored) {
      const [cx2, cz2] = key.split(',').map(Number);
      const x = (cx2 + 0.5) * CELL, zz = (cz2 + 0.5) * CELL;
      const px = Math.round(((x + span / 2) / span) * F);
      const py = Math.round(((zz + span / 2) / span) * F);
      for (let dy = -R; dy <= R; dy++) {
        const Y = py + dy;
        if (Y < 0 || Y >= F) continue;
        for (let dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy > rr) continue;
          const X = px + dx;
          if (X < 0 || X >= F) continue;
          rev[Y * F + X] = 1;
        }
      }
    }
    const fog = document.createElement('canvas');
    fog.width = fog.height = F;
    const fctx = fog.getContext('2d');
    const fimg = fctx.createImageData(F, F);
    const fogA = this.inset ? 148 : 214;
    for (let i = 0; i < F * F; i++) {
      const k = i * 4;
      fimg.data[k] = 34; fimg.data[k + 1] = 26; fimg.data[k + 2] = 18;
      fimg.data[k + 3] = rev[i] ? 0 : fogA;
    }
    fctx.putImageData(fimg, 0, 0);
    this.fogCanvas = fog;
    this._fogInset = this.inset;
    this.fogDirty = false;
  }

  draw(player) {
    const c = this.el.canvas;
    const ctx = this.ctx;
    const v = this.viewBox();
    const n = v.n;
    const D = this.dpr;
    ctx.clearRect(0, 0, n, n);

    // the sheet
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.base, v.x0, v.y0, v.size, v.size);

    // fog of war: the revealed cells live in a cached 128×128 mask, so a fully
    // explored continent still costs one scaled drawImage per frame
    if (!this.fogCanvas || this.fogDirty || this._fogInset !== this.inset) this.buildFog();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fogCanvas, v.x0, v.y0, v.size, v.size);
    ctx.globalAlpha = 1;

    const toC = (x, zz) => this.screenOf(x, zz, v);
    const font = (size, weight = 600) => `${weight} ${Math.round(size * D)}px "Noto Serif KR", serif`;

    // the cavern under the frost cave: its survey, drawn in damp ink once found
    if (this.found.has('crystalcave')) {
      ctx.save();
      ctx.strokeStyle = 'rgba(46,38,52,0.80)';
      ctx.lineWidth = 1.9 * D;
      ctx.lineCap = 'round';
      ctx.setLineDash([3.4 * D, 3.0 * D]);
      ctx.beginPath();
      for (let i = 0; i < CAVE_PLAN.length; i++) {
        const [px, py] = toC(CAVE_PLAN[i][0], CAVE_PLAN[i][1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // discovered places: the ink ring and its icon, name and one line. Names are
    // laid down after every icon, majors first, and a name that would sit on top
    // of another is left to its card — a crowded corner of the sheet stays legible
    const labelBoxes = [];
    const drawLabel = (lm, px, py, major) => {
      const fs = font(14.5, 600);
      ctx.font = fs;
      const nm = lm.id === 'estate'
        ? t(`estate.rank.${(this.estate && this.estate.level) || 0}`)
        : t(`landmark.${lm.key}.name`);
      // an estate's label can be pushed a little under its emblem so the camp's
      // label beside it does not sit on top of it
      const dy = (lm.labelDy || 0) * D;
      const w = ctx.measureText(nm).width;
      const box = { x0: px - w / 2 - 3 * D, x1: px + w / 2 + 3 * D, y0: py + 18 * D + dy, y1: py + 50 * D + dy };
      if (!major) {
        for (const b of labelBoxes) {
          if (box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0) return false;
        }
      }
      labelBoxes.push(box);
      ctx.save();
      ctx.translate(px, py);
      ctx.textAlign = 'center';
      ctx.font = fs;
      ctx.lineWidth = 3.4 * D;
      ctx.strokeStyle = 'rgba(232,210,172,0.72)';
      ctx.strokeText(nm, 0, 30 * D + dy);
      ctx.fillStyle = 'rgba(28,18,8,0.95)';
      ctx.fillText(nm, 0, 30 * D + dy);
      if (!this.inset) {
        ctx.font = font(9.5, 400);
        const sb = t(`landmark.${lm.key}.sub`);
        ctx.lineWidth = 3 * D;
        ctx.strokeStyle = 'rgba(232,210,172,0.6)';
        ctx.strokeText(sb, 0, 42 * D + dy);
        ctx.fillStyle = 'rgba(60,44,24,0.86)';
        ctx.fillText(sb, 0, 42 * D + dy);
      }
      ctx.restore();
      return true;
    };
    const pendingLabels = [];
    let estateMarks = [];
    for (const lm of LANDMARKS) {
      if (lm.id === 'estate') continue;
      if (!this.found.has(lm.id)) continue;
      const [px, py] = toC(lm.x, lm.z);
      const inkT = this.ink && this.ink.id === lm.id ? Math.min(1, this.ink.t / 1.1) : 1;
      ctx.save();
      ctx.translate(px, py);
      if (this.inset && this.ink && this.ink.id === lm.id) {
        // the fresh ink lights its corner of the sheet, so the land around the
        // new place reads even where the parchment is dark
        const lit = ctx.createRadialGradient(0, 0, 0, 0, 0, 118 * D);
        lit.addColorStop(0, 'rgba(244,226,190,0.36)');
        lit.addColorStop(0.42, 'rgba(238,216,176,0.18)');
        lit.addColorStop(1, 'rgba(238,216,176,0)');
        ctx.fillStyle = lit;
        ctx.beginPath(); ctx.arc(0, 0, 118 * D, 0, Math.PI * 2); ctx.fill();
        // the place being inked gets a soft lamplight so it reads on dark fog
        const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 64 * D);
        gl.addColorStop(0, 'rgba(255,214,150,0.34)');
        gl.addColorStop(0.55, 'rgba(255,196,120,0.12)');
        gl.addColorStop(1, 'rgba(255,196,120,0)');
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(0, 0, 64 * D, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(38,26,14,0.95)';
      ctx.lineWidth = 2.4 * D;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const a0 = -Math.PI * 0.6;
      ctx.arc(0, 0, 10 * D, a0, a0 + Math.PI * 2 * inkT);
      ctx.stroke();
      if (inkT > 0.6) {
        ctx.globalAlpha = (inkT - 0.6) / 0.4;
        this.drawPlaceIcon(ctx, lm.icon, D);
        ctx.textAlign = 'center';
        ctx.globalAlpha = 1;
        if (!this.inset || (this.ink && this.ink.id === lm.id)) {
          pendingLabels.push({ lm, px, py, major: lm.major !== false });
        }
      } else {
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    // the keeper's homestead: its emblem sits at the heart of the plot and every
    // building actually raised stands as a small ink glyph where it was placed.
    // Inked once (the place-inking cutscene), then it grows as the estate does.
    if (this.found.has('estate')) {
      const lm = LANDMARKS.find((l) => l.id === 'estate');
      if (lm) {
        const es = this.estate || { level: 0, built: [], inscribed: false };
        const [px, py] = toC(lm.x, lm.z);
        const inkT = this.ink && this.ink.id === 'estate' ? Math.min(1, this.ink.t / 1.1) : 1;
        ctx.save();
        ctx.translate(px, py);
        if (this.inset && this.ink && this.ink.id === 'estate') {
          const lit = ctx.createRadialGradient(0, 0, 0, 0, 0, 118 * D);
          lit.addColorStop(0, 'rgba(244,226,190,0.36)');
          lit.addColorStop(0.42, 'rgba(238,216,176,0.18)');
          lit.addColorStop(1, 'rgba(238,216,176,0)');
          ctx.fillStyle = lit;
          ctx.beginPath(); ctx.arc(0, 0, 118 * D, 0, Math.PI * 2); ctx.fill();
          const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 64 * D);
          gl.addColorStop(0, 'rgba(255,214,150,0.34)');
          gl.addColorStop(0.55, 'rgba(255,196,120,0.12)');
          gl.addColorStop(1, 'rgba(255,196,120,0)');
          ctx.fillStyle = gl;
          ctx.beginPath(); ctx.arc(0, 0, 64 * D, 0, Math.PI * 2); ctx.fill();
        }
        // the estate's own ring: a wide double circle drawn in as the ink lands
        ctx.strokeStyle = 'rgba(38,26,14,0.95)';
        ctx.lineWidth = 2.6 * D;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const a0 = -Math.PI * 0.6;
        ctx.arc(0, 0, 13.5 * D, a0, a0 + Math.PI * 2 * inkT);
        ctx.stroke();
        if (inkT > 0.45) {
          ctx.globalAlpha = Math.min(1, (inkT - 0.45) / 0.3);
          ctx.save();
          ctx.scale(1.16, 1.16);
          this.drawPlaceIcon(ctx, 'estate', D);
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        estateMarks.push({ kind: 'estate', id: 'estate', x: lm.x, z: lm.z });

        // the buildings raised on the plot: at the world sheet's scale the plot
        // is only a few dozen pixels across, so each building is hung as a small
        // ink badge on the emblem's ring, set in the true direction of the
        // building from the anchor stone (badges pushed apart so none hides another)
        const built = es.built || [];
        if (built.length) {
          const badges = built.map((b, i) => ({ b, i, a: Math.atan2(b.z - lm.z, b.x - lm.x) }));
          badges.sort((p, q) => p.a - q.a);
          const gap = Math.min(1.25, (Math.PI * 2) / Math.max(1, badges.length));
          for (let k = 1; k < badges.length; k++) {
            if (badges[k].a - badges[k - 1].a < gap) badges[k].a = badges[k - 1].a + gap;
          }
          if (badges.length > 1 && badges[badges.length - 1].a - badges[0].a > Math.PI * 2 - gap + 0.01) {
            badges[badges.length - 1].a = badges[0].a - (Math.PI * 2 - gap);
          }
          const orbit = 21.5 * D;
          for (const bd of badges) {
            if (inkT < 0.55 + bd.i * 0.06) continue;
            const gx = Math.cos(bd.a) * orbit, gy = Math.sin(bd.a) * orbit;
            ctx.save();
            ctx.translate(px + gx, py + gy);
            ctx.fillStyle = 'rgba(234,214,178,0.86)';
            ctx.beginPath(); ctx.arc(0, 0, 8.4 * D, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(46,32,14,0.72)';
            ctx.lineWidth = 1.1 * D;
            ctx.beginPath(); ctx.arc(0, 0, 8.4 * D, 0, Math.PI * 2); ctx.stroke();
            this.drawEstateBuilding(ctx, bd.b.type, D * 0.82);
            ctx.restore();
            estateMarks.push({ kind: 'estate', id: 'estate', x: bd.b.x, z: bd.b.z });
          }
        }
        if (!this.inset || (this.ink && this.ink.id === 'estate')) {
          pendingLabels.push({ lm, px, py, major: false });
        }
      }
    }
    // the major places take their names first; the rest fill in where they fit
    for (const pass of [true, false]) {
      for (const l of pendingLabels) if (!!l.major === pass) drawLabel(l.lm, l.px, l.py, l.major);
    }

    // the shop and inn doors inside a town that has been found: small ink marks
    for (const mk of PLACE_MARKERS) {
      if (!this.found.has(mk.town)) continue;
      const [px, py] = toC(mk.x, mk.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(40,28,14,0.92)';
      ctx.fillStyle = 'rgba(40,28,14,0.92)';
      ctx.lineWidth = 1.5 * D;
      this.drawPlaceIcon(ctx, mk.role === 'inn' ? 'inn' : mk.role === 'craft' ? 'anvil' : mk.role === 'bless' ? 'chapel' : 'shop', D * 0.72);
      if (this.zoom >= 1.5 || (this.pick && this.pick.kind === 'marker' && this.pick.id === mk.id)) {
        ctx.font = font(9.5, 600);
        ctx.textAlign = 'center';
        const nm = t(`marker.${mk.key}.name`);
        ctx.lineWidth = 3 * D;
        ctx.strokeStyle = 'rgba(232,210,172,0.7)';
        ctx.strokeText(nm, 0, 19 * D);
        ctx.fillStyle = 'rgba(36,24,10,0.92)';
        ctx.fillText(nm, 0, 19 * D);
      }
      ctx.restore();
    }
    // M5 · the fishing banks and the cooking hearths: small ink marks where they
    // have been walked past
    if (!this.inset) for (const sp of (this.spots || [])) {
      if (!this.isExplored(sp.x, sp.z)) continue;
      const [px, py] = toC(sp.x, sp.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(34,44,54,0.92)';
      ctx.fillStyle = 'rgba(34,44,54,0.92)';
      ctx.lineWidth = 1.5 * D;
      this.drawPlaceIcon(ctx, sp.kind === 'fish' ? 'fish' : 'hearth', D * 0.78);
      if (this.zoom >= 1.5 || (this.pick && this.pick.kind === 'spot' && this.pick.id === sp.id)) {
        ctx.font = font(9.5, 600);
        ctx.textAlign = 'center';
        const nm = t(sp.nameKey);
        ctx.lineWidth = 3 * D;
        ctx.strokeStyle = 'rgba(232,210,172,0.7)';
        ctx.strokeText(nm, 0, 19 * D);
        ctx.fillStyle = 'rgba(28,22,14,0.92)';
        ctx.fillText(nm, 0, 19 * D);
      }
      ctx.restore();
    }

    // the forks: a signpost glyph exactly where the signpost stands in the world
    if (!this.inset) for (const f of this.roads.forks) {
      if (!this.isExplored(f.x, f.z)) continue;
      const [px, py] = toC(f.x, f.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(40,28,14,0.9)';
      ctx.fillStyle = 'rgba(40,28,14,0.9)';
      ctx.lineWidth = 1.7 * D;
      ctx.beginPath();
      ctx.moveTo(0, 5 * D); ctx.lineTo(0, -5 * D);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -4.4 * D); ctx.lineTo(5.2 * D, -4.4 * D); ctx.lineTo(5.2 * D, -2.0 * D); ctx.lineTo(0, -2.0 * D);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -1.2 * D); ctx.lineTo(-4.6 * D, -1.2 * D); ctx.lineTo(-4.6 * D, 1.0 * D); ctx.lineTo(0, 1.0 * D);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // bandit camps: a tent with two blades, only where the roads have been walked
    if (!this.inset) for (const camp of this.camps) {
      if (!this.isExplored(camp.x, camp.z)) continue;
      const [px, py] = toC(camp.x, camp.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = 'rgba(52,30,22,0.95)';
      ctx.fillStyle = 'rgba(52,30,22,0.9)';
      ctx.lineWidth = 1.7 * D;
      ctx.beginPath();
      ctx.moveTo(0, -7 * D); ctx.lineTo(6.5 * D, 4 * D); ctx.lineTo(-6.5 * D, 4 * D);
      ctx.closePath();
      if (!camp.cleared) ctx.fill(); else ctx.stroke();
      if (!camp.cleared) {
        ctx.beginPath();
        ctx.moveTo(-7 * D, -5 * D); ctx.lineTo(7 * D, 2 * D);
        ctx.moveTo(7 * D, -5 * D); ctx.lineTo(-7 * D, 2 * D);
        ctx.stroke();
      }
      if (this.zoom >= 1.5 || (this.pick && this.pick.kind === 'camp' && this.pick.id === camp.id)) {
        ctx.font = font(10, 600);
        ctx.textAlign = 'center';
        ctx.globalAlpha = camp.cleared ? 0.55 : 0.9;
        ctx.fillText(t(`bandit.camp.${camp.id}`), 0, 17 * D);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    this.marks = [];
    if (estateMarks.length) { for (const m of estateMarks) this.marks.push(m); estateMarks = []; }
    // the seven beasts' grounds: a faint ring where each keeps, and the small
    // mark of the land's hidden gem — filled when it is still in the rock,
    // hollow once it has been claimed
    if (!this.inset) {
      if (this.beasts) {
        for (const id of Object.keys(this.beasts)) {
          const b = this.beasts[id];
          if (!this.isExplored(b.x, b.z)) continue;
          const [px, py] = toC(b.x, b.z);
          const rr = (b.r / WORLD.size) * v.size;
          ctx.save();
          ctx.translate(px, py);
          ctx.strokeStyle = 'rgba(74,52,28,0.22)';
          ctx.lineWidth = 1.1 * D;
          ctx.setLineDash([4 * D, 5 * D]);
          ctx.beginPath(); ctx.arc(0, 0, Math.max(14 * D, rr), 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          // a claw-and-wing mark, small enough to sit under the place names
          ctx.strokeStyle = 'rgba(62,42,22,0.62)';
          ctx.fillStyle = 'rgba(62,42,22,0.55)';
          ctx.lineWidth = 1.2 * D;
          ctx.beginPath();
          ctx.moveTo(-5 * D, 3 * D); ctx.quadraticCurveTo(0, -6 * D, 5 * D, 3 * D);
          ctx.moveTo(-3 * D, 3 * D); ctx.lineTo(-3 * D, 6 * D);
          ctx.moveTo(0, 3 * D); ctx.lineTo(0, 7 * D);
          ctx.moveTo(3 * D, 3 * D); ctx.lineTo(3 * D, 6 * D);
          ctx.stroke();
          this.marks.push({ kind: 'beast', id, x: b.x, z: b.z });
          if (this.zoom >= 1.5) {
            ctx.font = font(9.5, 600);
            ctx.textAlign = 'center';
            ctx.globalAlpha = 0.72;
            ctx.fillStyle = 'rgba(46,30,12,0.92)';
            ctx.fillText(t(`beast.${id}.name`), 0, -12 * D);
            ctx.globalAlpha = 1;
          }
          ctx.restore();
        }
      }
      if (this.relics && this.relics.items) {
        for (const it of this.relics.items) {
          if (!this.isExplored(it.pos[0], it.pos[2])) continue;
          const [px, py] = toC(it.pos[0], it.pos[2]);
          ctx.save();
          ctx.translate(px, py);
          ctx.beginPath();
          ctx.moveTo(0, -5.6 * D); ctx.lineTo(4.2 * D, 0); ctx.lineTo(0, 5.6 * D); ctx.lineTo(-4.2 * D, 0); ctx.closePath();
          ctx.lineWidth = 1.5 * D;
          if (it.found) {
            ctx.strokeStyle = 'rgba(112,86,50,0.75)';
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(198,146,54,0.92)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(58,36,12,0.85)';
            ctx.stroke();
          }
          ctx.restore();
          this.marks.push({ kind: 'relic', id: it.id, x: it.pos[0], z: it.pos[2] });
        }
      }
      // M6 · the guardians and their ruin doors: a crowned diamond, filled while
      // the warden still wakes and hollow with a tick once it has fallen
      if (this.bosses && this.bosses.length) {
        for (const bs of this.bosses) {
          if (!this.isExplored(bs.x, bs.z)) continue;
          const [px, py] = toC(bs.x, bs.z);
          ctx.save();
          ctx.translate(px, py);
          const done = !!bs.defeated;
          const col = bs.kind === 'final' ? 'rgba(150,40,120,0.95)' : bs.kind === 'mid' ? 'rgba(104,60,136,0.95)' : 'rgba(150,48,28,0.95)';
          ctx.strokeStyle = done ? 'rgba(92,78,60,0.7)' : col;
          ctx.fillStyle = done ? 'rgba(110,96,74,0.18)' : col;
          ctx.lineWidth = 1.7 * D;
          ctx.beginPath();
          ctx.moveTo(0, -8.5 * D); ctx.lineTo(7.5 * D, 0); ctx.lineTo(0, 8.5 * D); ctx.lineTo(-7.5 * D, 0); ctx.closePath();
          if (!done) ctx.fill();
          ctx.stroke();
          // horns above the mark
          ctx.beginPath();
          ctx.moveTo(-5 * D, -9 * D); ctx.lineTo(-3.5 * D, -12 * D); ctx.lineTo(0, -9.6 * D); ctx.lineTo(3.5 * D, -12 * D); ctx.lineTo(5 * D, -9 * D);
          ctx.strokeStyle = done ? 'rgba(92,78,60,0.6)' : col;
          ctx.lineWidth = 1.4 * D;
          ctx.stroke();
          if (done) {
            ctx.beginPath(); ctx.moveTo(-3 * D, 0); ctx.lineTo(-0.6 * D, 2.8 * D); ctx.lineTo(3.6 * D, -2.6 * D);
            ctx.strokeStyle = 'rgba(72,96,66,0.9)'; ctx.lineWidth = 1.6 * D; ctx.stroke();
          }
          ctx.restore();
          this.marks.push({ kind: 'boss', id: bs.id, x: bs.x, z: bs.z });
          if (this.zoom >= 1.5 || (this.pick && this.pick.kind === 'boss' && this.pick.id === bs.id)) {
            ctx.save();
            ctx.translate(px, py);
            ctx.font = font(9.5, 600);
            ctx.textAlign = 'center';
            ctx.lineWidth = 3 * D;
            ctx.strokeStyle = 'rgba(232,210,172,0.7)';
            ctx.strokeText(t(`boss.${bs.id}.name`), 0, 22 * D);
            ctx.fillStyle = 'rgba(34,22,12,0.92)';
            ctx.fillText(t(`boss.${bs.id}.name`), 0, 22 * D);
            ctx.restore();
          }
        }
      }
    }

    // quest marks, in the same list of what can be hovered or tapped
    if (this.quests && !this.inset) {
      const snap = this.quests.snapshot();
      const now = performance.now();
      const drawMark = (x, zz, symbol, gold, info, style = '') => {
        const [px, py] = toC(x, zz);
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.003);
        ctx.save();
        ctx.translate(px, py);
        if (gold) {
          ctx.beginPath();
          ctx.moveTo(0, -12 * D); ctx.lineTo(9 * D, 0); ctx.lineTo(0, 12 * D); ctx.lineTo(-9 * D, 0); ctx.closePath();
          ctx.fillStyle = 'rgba(214,166,74,.95)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(42,26,10,.9)';
          ctx.lineWidth = 1.5 * D;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, (16 + pulse * 9) * D, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,204,120,${0.40 - pulse * 0.24})`;
          ctx.lineWidth = 2.2 * D;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -8 * D); ctx.lineTo(6 * D, 0); ctx.lineTo(0, 8 * D); ctx.lineTo(-6 * D, 0); ctx.closePath();
          if (style === 'active') {
            ctx.fillStyle = `rgba(201,163,92,${0.18 + pulse * 0.16})`;
            ctx.fill();
            ctx.strokeStyle = 'rgba(196,148,74,.95)';
          } else if (style === 'done') {
            ctx.fillStyle = 'rgba(120,132,116,.35)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(96,108,92,.75)';
          } else {
            ctx.strokeStyle = 'rgba(140,104,60,.9)';
          }
          ctx.lineWidth = 1.7 * D;
          ctx.stroke();
          if (style === 'active') {
            ctx.beginPath();
            ctx.arc(0, 0, (12 + pulse * 7) * D, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255,204,120,${0.32 - pulse * 0.22})`;
            ctx.lineWidth = 1.8 * D;
            ctx.stroke();
          }
        }
        ctx.font = font(12, 600);
        ctx.textAlign = 'center';
        ctx.fillStyle = gold ? 'rgba(255,232,184,.96)' : 'rgba(120,92,56,.9)';
        ctx.fillText(symbol, 0, -19 * D);
        ctx.restore();
        if (info) this.marks.push({ ...info, x, z: zz });
      };
      if (snap.tracker && snap.tracker.target) {
        const tr = snap.tracker;
        const sub = tr.kind === 'sub';
        drawMark(tr.target.x, tr.target.z, sub ? t('quest.marker.sub') : t('quest.marker.main'), !sub, {
          kind: 'quest', title: t(tr.titleKey),
          body: tr.state === 'ready' ? t('quest.reportBack') : `${t(tr.objectiveKey)} ${tr.count}/${tr.total}`,
        }, 'active');
      }
      // every side mission the keeper may take, is taking, or has finished: the
      // hollow mark sits where the work is, and the card says who asked
      for (const s of snap.subs) {
        if (s.state === 'locked') continue;
        const at = (s.state === 'active' || s.state === 'ready') ? s.target : s.place;
        if (!at) continue;
        const style = s.state === 'available' ? 'avail' : s.state === 'done' ? 'done' : 'active';
        const label = s.state === 'ready' ? t('quest.state.ready') : t(`quest.state.${s.state}`);
        drawMark(at.x, at.z, s.state === 'ready' ? '◆' : t('quest.marker.sub'), false, {
          kind: 'quest', title: t(s.titleKey),
          body: `${t('quest.giver')} ${t(s.giverNameKey)} · ${label}`,
        }, style);
      }
    }

    // the mage: an arrow that shows where he looks
    if (player) {
      const [px, py] = toC(player.pos.x, player.pos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-player.yaw + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -9 * D); ctx.lineTo(6 * D, 7 * D); ctx.lineTo(0, 3.6 * D); ctx.lineTo(-6 * D, 7 * D); ctx.closePath();
      ctx.fillStyle = '#ffcf7a';
      ctx.strokeStyle = 'rgba(40,24,8,0.9)';
      ctx.lineWidth = 1.3 * D;
      ctx.fill(); ctx.stroke();
      ctx.restore();
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.003);
      ctx.beginPath();
      ctx.arc(px, py, (16 + pulse * 6) * D, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,196,110,${0.35 - pulse * 0.2})`;
      ctx.lineWidth = 1.8 * D;
      ctx.stroke();
    }

    // the place that was just tapped keeps a gold ring
    if (this.pick) {
      const [px, py] = toC(this.pick.x, this.pick.z);
      ctx.beginPath();
      ctx.arc(px, py, 16 * D, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,214,140,.92)';
      ctx.lineWidth = 1.8 * D;
      ctx.stroke();
    }

    // compass, under the close button so neither sits on the other
    if (!this.inset) {
      ctx.save();
    ctx.translate(n - 36 * D, 54 * D);
    ctx.beginPath(); ctx.arc(0, 0, 13 * D, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(228,205,168,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(86,62,30,0.55)'; ctx.lineWidth = 1.1 * D; ctx.stroke();
    ctx.fillStyle = 'rgba(46,30,12,0.9)';
    ctx.font = font(11, 700);
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -4 * D);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4 * D, 8 * D); ctx.lineTo(0, 5 * D); ctx.lineTo(-4 * D, 8 * D); ctx.closePath(); ctx.fill();
    ctx.restore();
    }

    this.drawLegend(ctx, v, D, player);
  }

  drawPlaceIcon(ctx, icon, D) {
    ctx.fillStyle = 'rgba(32,22,12,0.95)';
    if (icon === 'tower') { ctx.fillRect(-2.3 * D, -7 * D, 4.6 * D, 12 * D); ctx.fillRect(-5 * D, -9 * D, 10 * D, 2.4 * D); }
    else if (icon === 'arch') { ctx.strokeStyle = 'rgba(32,22,12,0.95)'; ctx.lineWidth = 1.8 * D; ctx.beginPath(); ctx.arc(0, -1 * D, 5 * D, Math.PI, 0); ctx.stroke(); }
    else if (icon === 'lake') { ctx.beginPath(); ctx.ellipse(0, 0, 6 * D, 3.2 * D, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (icon === 'cave') { ctx.beginPath(); ctx.arc(0, 0, 5 * D, 0, Math.PI); ctx.fill(); }
    else if (icon === 'camp') { ctx.beginPath(); ctx.moveTo(0, -6 * D); ctx.lineTo(5 * D, 4 * D); ctx.lineTo(-5 * D, 4 * D); ctx.closePath(); ctx.fill(); }
    else if (icon === 'glade' || icon === 'altar') {
      ctx.beginPath(); ctx.arc(0, 0, 4 * D, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1.2 * D; ctx.strokeStyle = 'rgba(32,22,12,0.7)';
      ctx.beginPath(); ctx.arc(0, 0, 6.5 * D, 0, Math.PI * 2); ctx.stroke();
    } else if (icon === 'palace') { ctx.fillRect(-5 * D, -4 * D, 10 * D, 7 * D); ctx.fillRect(-6 * D, -7 * D, 12 * D, 2.4 * D); }
    else if (icon === 'mill') {
      ctx.lineWidth = 1.6 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)';
      ctx.beginPath(); ctx.arc(0, -1 * D, 5 * D, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5 * D, -1 * D); ctx.lineTo(5 * D, -1 * D); ctx.moveTo(0, -6 * D); ctx.lineTo(0, 4 * D); ctx.stroke();
    } else if (icon === 'canopy') {
      // a ring of trunks whose crowns close overhead
      ctx.lineWidth = 1.5 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)';
      ctx.beginPath(); ctx.arc(0, -1 * D, 5.6 * D, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5 * D, -1 * D); ctx.lineTo(-5.6 * D, 5 * D);
      ctx.moveTo(5 * D, -1 * D); ctx.lineTo(5.6 * D, 5 * D);
      ctx.moveTo(-1.4 * D, -4.6 * D); ctx.lineTo(-1.4 * D, 3 * D);
      ctx.moveTo(1.4 * D, -4.6 * D); ctx.lineTo(1.4 * D, 3 * D); ctx.stroke();
    } else if (icon === 'pavilion') {
      ctx.fillRect(-5 * D, -6 * D, 10 * D, 2.4 * D);
      ctx.fillRect(-4 * D, -3.6 * D, 1.6 * D, 8 * D); ctx.fillRect(2.4 * D, -3.6 * D, 1.6 * D, 8 * D);
    } else if (icon === 'worldtree') {
      // the World Tree: a flared trunk, two roots, and a wide crown over it
      ctx.beginPath();
      ctx.moveTo(-1.8 * D, 6 * D); ctx.lineTo(-1.2 * D, -1 * D); ctx.lineTo(1.2 * D, -1 * D); ctx.lineTo(1.8 * D, 6 * D);
      ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.6 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)';
      ctx.beginPath(); ctx.moveTo(-1.4 * D, 3.4 * D); ctx.lineTo(-5.2 * D, 5.6 * D); ctx.moveTo(1.4 * D, 3.4 * D); ctx.lineTo(5.2 * D, 5.6 * D); ctx.stroke();
      for (const [cx, cy, cr] of [[-3.8, -4.2, 4.2], [0, -6.2, 5.2], [3.8, -4.2, 4.2]]) {
        ctx.beginPath();
        ctx.arc(cx * D, cy * D, cr * D, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (icon === 'shrine') {
      // the mountain spirit's stone hall: low roof with upturned ends and three
      // candle specks beneath it
      ctx.beginPath();
      ctx.moveTo(-6 * D, -2 * D); ctx.lineTo(-5 * D, -5 * D); ctx.lineTo(5 * D, -5 * D); ctx.lineTo(6 * D, -2 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-4.2 * D, -2 * D, 1.5 * D, 5.5 * D);
      ctx.fillRect(2.7 * D, -2 * D, 1.5 * D, 5.5 * D);
      ctx.fillRect(-4 * D, -4.2 * D, 8 * D, 1.2 * D);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.arc(i * 1.7 * D, 1.6 * D, 0.72 * D, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillRect(-5 * D, 3.4 * D, 10 * D, 1.1 * D);
    } else if (icon === 'mushroom') {
      // a glowcap: a domed head on a stem, with light ticking off the rim
      ctx.fillRect(-1.5 * D, -0.5 * D, 3 * D, 6 * D);
      ctx.beginPath(); ctx.ellipse(0, -1.2 * D, 5.4 * D, 4.2 * D, 0, Math.PI, 0); ctx.fill();
      ctx.lineWidth = 1.2 * D; ctx.strokeStyle = 'rgba(32,22,12,0.55)';
      ctx.beginPath(); ctx.moveTo(-5.2 * D, -1.1 * D); ctx.lineTo(5.2 * D, -1.1 * D); ctx.stroke();
    } else if (icon === 'oasis') {
      // an oasis: an oval spring with a little pavilion roof and two palm fronds
      ctx.beginPath(); ctx.ellipse(0, 2.2 * D, 6 * D, 2.8 * D, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4.4 * D, -2.2 * D); ctx.lineTo(0, -5.4 * D); ctx.lineTo(4.4 * D, -2.2 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-3.2 * D, -2.2 * D, 0.9 * D, 3.6 * D);
      ctx.fillRect(2.3 * D, -2.2 * D, 0.9 * D, 3.6 * D);
      ctx.lineWidth = 1.3 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)'; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6.4 * D, -0.4 * D); ctx.quadraticCurveTo(-7.6 * D, -5.2 * D, -5.0 * D, -6.6 * D);
      ctx.moveTo(6.4 * D, -0.4 * D); ctx.quadraticCurveTo(7.6 * D, -5.2 * D, 5.0 * D, -6.6 * D);
      ctx.stroke();
    } else if (icon === 'crystal') {
      // a seam of crystal: a tall shard with two small ones leaning off it
      ctx.beginPath();
      ctx.moveTo(0, -7.4 * D); ctx.lineTo(3.1 * D, -0.6 * D); ctx.lineTo(0, 5.6 * D); ctx.lineTo(-3.1 * D, -0.6 * D);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4.4 * D, 3.2 * D); ctx.lineTo(6.4 * D, -0.4 * D); ctx.lineTo(5.6 * D, 5.2 * D);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4.4 * D, 3.0 * D); ctx.lineTo(-6.6 * D, 0.2 * D); ctx.lineTo(-5.4 * D, 5.4 * D);
      ctx.closePath(); ctx.fill();
    } else if (icon === 'village') {
      // a town: three roofs in a row, the middle one taller, with a gate post
      ctx.lineWidth = 1.4 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)';
      for (const [cx, s, y] of [[-4.4, 0.8, 0], [0, 1.05, -0.4], [4.4, 0.8, 0]]) {
        ctx.beginPath();
        ctx.moveTo((cx - 4.2 * s) * D, (y - 0.6) * D);
        ctx.lineTo(cx * D, (y - 5.4 * s) * D);
        ctx.lineTo((cx + 4.2 * s) * D, (y - 0.6) * D);
        ctx.closePath(); ctx.fill();
        ctx.fillRect((cx - 2.6 * s) * D, (y - 0.7) * D, 5.2 * s * D, 4.4 * D);
      }
    } else if (icon === 'sotdae') {
      // the bird pole: a tall post, a crossbar and the bird over it
      ctx.fillRect(-0.7 * D, -3.4 * D, 1.4 * D, 10 * D);
      ctx.fillRect(-3.2 * D, 2.6 * D, 6.4 * D, 1.0 * D);
      ctx.beginPath(); ctx.ellipse(-0.4 * D, -4.6 * D, 2.4 * D, 1.2 * D, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(1.2 * D, -5.6 * D); ctx.lineTo(3.4 * D, -6.4 * D); ctx.lineTo(1.6 * D, -4.2 * D); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.2 * D; ctx.strokeStyle = 'rgba(32,22,12,0.9)'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-2.2 * D, -4.2 * D); ctx.lineTo(-4.0 * D, -6.0 * D); ctx.stroke();
    } else if (icon === 'shop') {
      // a stall: awning, counter, two posts
      ctx.beginPath();
      ctx.moveTo(-5.4 * D, -3.4 * D); ctx.lineTo(-4.2 * D, -6.4 * D); ctx.lineTo(4.2 * D, -6.4 * D); ctx.lineTo(5.4 * D, -3.4 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-4.4 * D, -3.4 * D, 1.0 * D, 6.4 * D);
      ctx.fillRect(3.4 * D, -3.4 * D, 1.0 * D, 6.4 * D);
      ctx.fillRect(-4.6 * D, -0.4 * D, 9.2 * D, 1.1 * D);
      ctx.beginPath(); ctx.arc(0, -1.6 * D, 0.9 * D, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'anvil') {
      // the workshop: an anvil on its block, a hammer over it
      ctx.fillRect(-3.4 * D, 0.2 * D, 6.8 * D, 1.5 * D);
      ctx.beginPath();
      ctx.moveTo(-5.0 * D, -2.6 * D); ctx.lineTo(4.2 * D, -2.6 * D); ctx.lineTo(3.0 * D, -0.6 * D);
      ctx.lineTo(-3.2 * D, -0.6 * D); ctx.closePath(); ctx.fill();
      ctx.fillRect(-1.2 * D, -0.6 * D, 2.4 * D, 1.0 * D);
      ctx.beginPath(); ctx.moveTo(4.2 * D, -2.6 * D); ctx.lineTo(6.2 * D, -2.0 * D); ctx.lineTo(4.2 * D, -1.6 * D); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.2 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-1.4 * D, -6.4 * D); ctx.lineTo(3.4 * D, -3.6 * D); ctx.stroke();
      ctx.fillRect(2.6 * D, -4.6 * D, 2.0 * D, 1.6 * D);
    } else if (icon === 'chapel') {
      // the chapel: a bell tower with its spire and cross, the nave beside it
      ctx.fillRect(-5.6 * D, -2.2 * D, 6.0 * D, 7.0 * D);
      ctx.beginPath();
      ctx.moveTo(-6.6 * D, -2.2 * D); ctx.lineTo(-2.6 * D, -5.2 * D); ctx.lineTo(1.4 * D, -2.2 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(2.4 * D, -5.2 * D, 3.4 * D, 10 * D);
      ctx.beginPath();
      ctx.moveTo(1.8 * D, -5.2 * D); ctx.lineTo(4.1 * D, -8.0 * D); ctx.lineTo(6.4 * D, -5.2 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(3.7 * D, -10.4 * D, 0.8 * D, 2.6 * D);
      ctx.fillRect(2.6 * D, -9.8 * D, 3.0 * D, 0.7 * D);
      ctx.fillStyle = 'rgba(232,210,172,0.85)';
      ctx.beginPath(); ctx.ellipse(4.1 * D, -3.0 * D, 0.85 * D, 1.2 * D, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(40,28,14,0.92)';
    } else if (icon === 'inn') {
      // a roof with a hanging lantern under its eave
      ctx.beginPath();
      ctx.moveTo(-6 * D, -2.4 * D); ctx.lineTo(0, -6.2 * D); ctx.lineTo(6 * D, -2.4 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-4.6 * D, -2.4 * D, 1.2 * D, 7 * D);
      ctx.fillRect(3.4 * D, -2.4 * D, 1.2 * D, 7 * D);
      ctx.lineWidth = 1.1 * D; ctx.strokeStyle = 'rgba(32,22,12,0.95)';
      ctx.beginPath(); ctx.moveTo(2.0 * D, -2.2 * D); ctx.lineTo(2.0 * D, -0.6 * D); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(2.0 * D, 0.6 * D, 1.4 * D, 1.6 * D, 0, 0, Math.PI * 2); ctx.fill();
    } else if (icon === 'estate') {
      // the keeper's homestead: a low keep with two crenel towers, a lit gate
      // and a flame rising off its roof
      ctx.fillRect(-5.8 * D, -1.2 * D, 11.6 * D, 7.0 * D);
      ctx.fillRect(-7.6 * D, -2.8 * D, 3.2 * D, 8.8 * D);
      ctx.fillRect(4.4 * D, -2.8 * D, 3.2 * D, 8.8 * D);
      ctx.fillRect(-8.0 * D, -4.0 * D, 2.0 * D, 1.5 * D);
      ctx.fillRect(-5.6 * D, -4.0 * D, 2.0 * D, 1.5 * D);
      ctx.fillRect(3.8 * D, -4.0 * D, 2.0 * D, 1.5 * D);
      ctx.fillRect(6.2 * D, -4.0 * D, 2.0 * D, 1.5 * D);
      // the gate: a pale arch cut into the wall
      ctx.fillStyle = 'rgba(236,218,184,0.92)';
      ctx.beginPath();
      ctx.moveTo(-1.7 * D, 5.8 * D);
      ctx.lineTo(-1.7 * D, 1.0 * D);
      ctx.arc(0, 1.0 * D, 1.7 * D, Math.PI, 0);
      ctx.lineTo(1.7 * D, 5.8 * D);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(32,22,12,0.95)';
      // the flame over the roofline: two tongues, the taller one leaning
      ctx.beginPath();
      ctx.moveTo(0, -10.8 * D);
      ctx.quadraticCurveTo(3.8 * D, -7.6 * D, 2.0 * D, -4.2 * D);
      ctx.quadraticCurveTo(1.3 * D, -5.4 * D, 0.4 * D, -5.0 * D);
      ctx.quadraticCurveTo(0.2 * D, -6.6 * D, -0.6 * D, -7.2 * D);
      ctx.quadraticCurveTo(-1.6 * D, -6.0 * D, -1.2 * D, -5.0 * D);
      ctx.quadraticCurveTo(-2.0 * D, -5.3 * D, -2.4 * D, -4.6 * D);
      ctx.quadraticCurveTo(-3.4 * D, -7.8 * D, 0, -10.8 * D);
      ctx.closePath();
      ctx.fill();
    } else if (icon === 'fish') {
      // a fish: body and tail, a fin above
      ctx.beginPath(); ctx.ellipse(-1.6 * D, 0.4 * D, 5.0 * D, 2.6 * D, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(2.8 * D, 0.4 * D); ctx.lineTo(7.0 * D, -2.8 * D); ctx.lineTo(7.0 * D, 3.6 * D); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2.2 * D, -2.0 * D); ctx.lineTo(0.2 * D, -5.0 * D); ctx.lineTo(1.4 * D, -2.2 * D); ctx.closePath(); ctx.fill();
    } else if (icon === 'hearth') {
      // a pot over a flame: the cooking hearth
      ctx.beginPath(); ctx.ellipse(0, 1.4 * D, 5.0 * D, 2.6 * D, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-5.4 * D, 1.0 * D, 10.8 * D, 1.2 * D);
      ctx.beginPath(); ctx.moveTo(0, -8.0 * D); ctx.quadraticCurveTo(4.0 * D, -3.4 * D, 1.4 * D, -1.6 * D);
      ctx.quadraticCurveTo(0.4 * D, -2.8 * D, -0.4 * D, -1.8 * D); ctx.quadraticCurveTo(-3.8 * D, -3.4 * D, 0, -8.0 * D); ctx.fill();
    } else { ctx.beginPath(); ctx.arc(0, 0, 4 * D, 0, Math.PI * 2); ctx.fill(); }
  }

  // the small ink glyphs of the estate's own buildings on the sheet: a roof,
  // an anvil, a rune ring, a tower and a hearth, each in the same dark ink
  drawEstateBuilding(ctx, type, D) {
    ctx.fillStyle = 'rgba(32,22,12,0.95)';
    ctx.strokeStyle = 'rgba(32,22,12,0.95)';
    ctx.lineWidth = 1.3 * D;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (type === 'hut') {
      // a thatched roof over a low wall, with its door
      ctx.beginPath();
      ctx.moveTo(-5.4 * D, -0.6 * D); ctx.lineTo(0, -5.6 * D); ctx.lineTo(5.4 * D, -0.6 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-3.8 * D, -0.6 * D, 7.6 * D, 4.8 * D);
      ctx.fillStyle = 'rgba(236,218,184,0.92)';
      ctx.fillRect(-1.0 * D, 1.2 * D, 2.0 * D, 3.0 * D);
    } else if (type === 'bench') {
      // an anvil on its block with a hammer laid across it
      ctx.fillRect(-3.6 * D, 2.6 * D, 7.2 * D, 1.8 * D);
      ctx.beginPath();
      ctx.moveTo(-4.8 * D, -1.4 * D); ctx.lineTo(3.8 * D, -1.4 * D); ctx.lineTo(2.8 * D, 0.8 * D);
      ctx.lineTo(-3.0 * D, 0.8 * D); ctx.closePath(); ctx.fill();
      ctx.fillRect(-1.0 * D, 0.8 * D, 2.0 * D, 1.8 * D);
      ctx.beginPath(); ctx.moveTo(3.8 * D, -1.4 * D); ctx.lineTo(5.8 * D, -0.9 * D); ctx.lineTo(3.8 * D, -0.4 * D); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-2.2 * D, -5.2 * D); ctx.lineTo(2.4 * D, -2.6 * D); ctx.stroke();
      ctx.fillRect(1.6 * D, -3.6 * D, 2.0 * D, 1.5 * D);
    } else if (type === 'rune') {
      // a circle with a four-pointed star at its heart
      ctx.beginPath(); ctx.arc(0, 0, 5.2 * D, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const rr = (i % 2 ? 1.3 : 3.4) * D;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 1.1 * D, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4.0 * D, Math.sin(a) * 4.0 * D);
        ctx.lineTo(Math.cos(a) * 5.0 * D, Math.sin(a) * 5.0 * D);
        ctx.stroke();
      }
    } else if (type === 'tower') {
      // a narrow watchtower with crenels its pointed cap and a beacon slit
      ctx.fillRect(-2.6 * D, -2.6 * D, 5.2 * D, 8.2 * D);
      ctx.fillRect(-3.4 * D, -3.9 * D, 1.6 * D, 1.4 * D);
      ctx.fillRect(1.8 * D, -3.9 * D, 1.6 * D, 1.4 * D);
      ctx.fillRect(-1.0 * D, -3.9 * D, 2.0 * D, 1.4 * D);
      ctx.beginPath();
      ctx.moveTo(-3.2 * D, -3.9 * D); ctx.lineTo(0, -8.2 * D); ctx.lineTo(3.2 * D, -3.9 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(236,218,184,0.92)';
      ctx.fillRect(-0.7 * D, -0.6 * D, 1.4 * D, 2.4 * D);
    } else if (type === 'forge') {
      // a hearth arch with a flame over the coals
      ctx.beginPath();
      ctx.moveTo(-4.4 * D, 4.4 * D);
      ctx.lineTo(-4.4 * D, -0.6 * D);
      ctx.arc(0, -0.6 * D, 4.4 * D, Math.PI, 0);
      ctx.lineTo(4.4 * D, 4.4 * D);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(236,218,184,0.92)';
      ctx.beginPath();
      ctx.moveTo(0, 3.0 * D);
      ctx.quadraticCurveTo(2.0 * D, 0.4 * D, 0.8 * D, -1.6 * D);
      ctx.quadraticCurveTo(0.2 * D, -0.8 * D, -0.6 * D, -1.0 * D);
      ctx.quadraticCurveTo(-2.0 * D, 1.0 * D, 0, 3.0 * D);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 3.6 * D, 0, Math.PI * 2); ctx.fill();
    }
  }

  // the legend: a parchment slip in the corner that never scales with the map
  drawLegend(ctx, v, D, player) {
    if (this.inset) return;
    const n = v.n;
    const found = LANDMARKS.filter((l) => this.found.has(l.id)).length;
    const entries = [
      { label: t('map.legend.road'), kind: 'road' },
      { label: t('map.legend.trail'), kind: 'trail' },
      { label: t('map.legend.sign'), kind: 'sign' },
      { label: t('map.legend.place'), kind: 'place' },
      { label: t('map.legend.estate'), kind: 'estate' },
      { label: t('map.legend.camp'), kind: 'camp' },
      { label: t('map.legend.boss'), kind: 'boss' },
      { label: t('map.legend.beast'), kind: 'beast' },
      { label: t('map.legend.relic'), kind: 'relic' },
      { label: '∿ ' + t('map.legend.fish'), kind: 'text' },
      { label: '♨ ' + t('map.legend.hearth'), kind: 'text' },
      { label: '◆ ' + t('quest.main'), kind: 'text' },
      { label: '◇ ' + t('quest.sub'), kind: 'text' },
      { label: t('map.legend.fog'), kind: 'fog' },
      { label: t('map.legend.you'), kind: 'you' },
    ];
    const fs = (n < 900 ? 9 : 10.5) * D;
    const rowH = (n < 900 ? 18 : 20) * D;
    const pad = 7 * D;
    ctx.save();
    ctx.font = `600 ${Math.round(fs)}px "Noto Serif KR", serif`;
    const head = t('map.count', { found, total: LANDMARKS.length });
    let widest = ctx.measureText(head).width;
    for (const e of entries) widest = Math.max(widest, ctx.measureText(e.label).width + 34 * D);
    // as many columns as fit, so the slip never eats a small sheet
    const avail = n - 16 * D;
    let cols = 3;
    while (cols > 1 && widest * cols + pad * 2 * (cols - 1) + 16 * D > avail) cols--;
    const rows = Math.ceil(entries.length / cols);
    const colW = widest + pad * 2 + 6 * D;
    const w = colW * cols + 10 * D;
    const h = 14 * D + rows * rowH + 6 * D;
    const x0 = 8 * D, y0 = 30 * D;
    ctx.fillStyle = 'rgba(228,206,168,0.93)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(86,62,30,0.55)';
    ctx.lineWidth = 1.4 * D;
    ctx.strokeRect(x0 + 3 * D, y0 + 3 * D, w - 6 * D, h - 6 * D);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(46,30,12,0.95)';
    ctx.font = `600 ${Math.round(fs)}px "Noto Serif KR", serif`;
    ctx.fillText(head, x0 + 6 * D, y0 + 12 * D);
    entries.forEach((e, i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const bx = x0 + 6 * D + col * colW;
      const by = y0 + 14 * D + row * rowH + rowH * 0.62;
      const tx = bx + 26 * D;
      ctx.fillStyle = 'rgba(46,30,12,0.92)';
      ctx.font = `600 ${Math.round(fs)}px "Noto Serif KR", serif`;
      if (e.kind !== 'text') {
        if (e.kind === 'road') {
          ctx.strokeStyle = 'rgba(92,72,46,0.95)'; ctx.lineWidth = 3.6 * D;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20 * D, by); ctx.stroke();
          ctx.strokeStyle = 'rgba(196,176,138,0.95)'; ctx.lineWidth = 1.7 * D;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20 * D, by); ctx.stroke();
        } else if (e.kind === 'trail') {
          ctx.setLineDash([1.5 * D, 3 * D]);
          ctx.strokeStyle = 'rgba(104,84,54,0.9)'; ctx.lineWidth = 1.8 * D;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20 * D, by); ctx.stroke();
          ctx.setLineDash([]);
        } else if (e.kind === 'sign') {
          ctx.strokeStyle = 'rgba(40,28,14,0.9)'; ctx.fillStyle = 'rgba(40,28,14,0.9)';
          ctx.lineWidth = 1.6 * D;
          ctx.beginPath(); ctx.moveTo(bx + 8 * D, by + 4 * D); ctx.lineTo(bx + 8 * D, by - 4 * D); ctx.stroke();
          ctx.fillRect(bx + 8 * D, by - 4 * D, 5 * D, 2.2 * D);
          ctx.fillRect(bx + 4 * D, by - 1.2 * D, 4 * D, 2 * D);
        } else if (e.kind === 'place') {
          ctx.strokeStyle = 'rgba(38,26,14,0.95)'; ctx.lineWidth = 1.8 * D;
          ctx.beginPath(); ctx.arc(bx + 9 * D, by - 1 * D, 5 * D, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(32,22,12,0.95)';
          ctx.beginPath(); ctx.arc(bx + 9 * D, by - 1 * D, 2 * D, 0, Math.PI * 2); ctx.fill();
        } else if (e.kind === 'estate') {
          ctx.save();
          ctx.translate(bx + 9 * D, by - 1 * D);
          this.drawPlaceIcon(ctx, 'estate', D * 0.72);
          ctx.restore();
        } else if (e.kind === 'camp') {
          ctx.strokeStyle = 'rgba(52,30,22,0.95)'; ctx.fillStyle = 'rgba(52,30,22,0.9)';
          ctx.lineWidth = 1.5 * D;
          ctx.beginPath(); ctx.moveTo(bx + 8 * D, by - 6 * D); ctx.lineTo(bx + 14 * D, by + 3 * D); ctx.lineTo(bx + 2 * D, by + 3 * D); ctx.closePath(); ctx.fill();
        } else if (e.kind === 'beast') {
          ctx.strokeStyle = 'rgba(62,42,22,0.85)';
          ctx.lineWidth = 1.5 * D;
          ctx.beginPath();
          ctx.moveTo(bx + 2 * D, by + 2 * D); ctx.quadraticCurveTo(bx + 9 * D, by - 6 * D, bx + 16 * D, by + 2 * D);
          ctx.moveTo(bx + 5 * D, by + 2 * D); ctx.lineTo(bx + 5 * D, by + 5 * D);
          ctx.moveTo(bx + 9 * D, by + 2 * D); ctx.lineTo(bx + 9 * D, by + 6 * D);
          ctx.moveTo(bx + 13 * D, by + 2 * D); ctx.lineTo(bx + 13 * D, by + 5 * D);
          ctx.stroke();
        } else if (e.kind === 'boss') {
          ctx.strokeStyle = 'rgba(150,48,28,0.95)'; ctx.fillStyle = 'rgba(150,48,28,0.9)';
          ctx.lineWidth = 1.5 * D;
          ctx.beginPath();
          ctx.moveTo(bx + 9 * D, by - 6 * D); ctx.lineTo(bx + 15 * D, by + 1 * D); ctx.lineTo(bx + 9 * D, by + 7 * D); ctx.lineTo(bx + 3 * D, by + 1 * D); ctx.closePath();
          ctx.fill(); ctx.stroke();
        } else if (e.kind === 'relic') {
          ctx.beginPath();
          ctx.moveTo(bx + 9 * D, by - 6 * D); ctx.lineTo(bx + 14 * D, by); ctx.lineTo(bx + 9 * D, by + 6 * D); ctx.lineTo(bx + 4 * D, by); ctx.closePath();
          ctx.fillStyle = 'rgba(198,146,54,0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(58,36,12,0.85)';
          ctx.lineWidth = 1.2 * D;
          ctx.stroke();
        } else if (e.kind === 'fog') {
          ctx.fillStyle = 'rgba(26,20,14,0.92)';
          ctx.fillRect(bx, by - 5 * D, 18 * D, 10 * D);
        } else if (e.kind === 'you') {
          ctx.save();
          ctx.translate(bx + 9 * D, by);
          ctx.beginPath(); ctx.moveTo(0, -6 * D); ctx.lineTo(4.4 * D, 5 * D); ctx.lineTo(0, 2.4 * D); ctx.lineTo(-4.4 * D, 5 * D); ctx.closePath();
          ctx.fillStyle = '#ffcf7a'; ctx.strokeStyle = 'rgba(40,24,8,0.9)'; ctx.lineWidth = 1.2 * D;
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.fillStyle = 'rgba(46,30,12,0.92)';
      ctx.fillText(e.label, tx, by + 4 * D);
    });
    ctx.restore();
  }
}
