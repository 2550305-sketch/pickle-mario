// The valley's score: one band that follows the mage from the fire to the road,
// into a fight and back to a quiet place. Nothing is sampled — a plucked string
// is a real Karplus–Strong string, a bow is a bowed periodic wave with its own
// body filter, a drum is a struck skin — so the music never sounds like a beep.
//
// Four situations, four themes:
//   title  — night by the embers: sparse lute, a low drone, a distant flute
//   road   — the road and the fields: lute arpeggio, walking bass, folk flute
//   combat — a fight: cello ostinato, choir, timpani and a snare roll that builds
//   rest   — a camp, a pavilion, a mill: warm guitar, long flute, soft drum
//
// Switching is a crossfade of 1.2–2.0 s (nothing cuts), and the whole score is
// pulled back under cutscenes, the settings card and a hidden tab (ducking).
import { audioCtx, unlockAudio, musicDest, roomDest, noiseBuffer, setDuck, musicLevel, silentSink } from './audio.js';
import { t } from './i18n.js';
import { forestDensity } from './forest.js';
import { TOWNS, SOTDAE } from './towns-data.js';
import { groveWeight } from './mushroom.js';
import { greattreeWeight } from './greattree.js';
import { mountainWeight } from './mountain.js';
import { desertWeight } from './desert.js';

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------ the room
// per-instrument body: each voice goes through its own wood or air and a place
// in the stereo field, the way a band sits on a stage
const CHAINS = {
  lute: { hp: 105, peaks: [[190, 1.2, 3.2], [2450, 0.9, -3.0]], lp: 3600, pan: -0.26 },
  guitar: { hp: 88, peaks: [[200, 1.1, 3.6], [2900, 0.9, -2.2]], lp: 5200, pan: -0.12 },
  bowed: { hp: 78, peaks: [[300, 0.8, 1.4]], lp: 2400, pan: 0.0 },
  choir: { hp: 120, peaks: [], lp: 1900, pan: 0.16 },
  flute: { hp: 260, peaks: [[1550, 0.7, 1.6]], lp: 6200, pan: 0.22 },
  perc: { hp: 38, peaks: [], lp: 3200, pan: 0.0 },
};

function chain(sess, inst) {
  const a = audioCtx();
  let c = sess.chains[inst];
  if (c) return c;
  const spec = CHAINS[inst] || CHAINS.lute;
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = spec.hp;
  hp.Q.value = 0.6;
  let node = hp;
  for (const [f, q, gdb] of spec.peaks) {
    const p = a.createBiquadFilter();
    p.type = 'peaking';
    p.frequency.value = f;
    p.Q.value = q;
    p.gain.value = gdb;
    node.connect(p);
    node = p;
  }
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = spec.lp;
  lp.Q.value = 0.5;
  node.connect(lp);
  const pan = a.createStereoPanner();
  pan.pan.value = spec.pan || 0;
  lp.connect(pan);
  pan.connect(sess.mix);
  sess.chains[inst] = hp;
  return hp;
}

// ------------------------------------------------------------- plucked string
// A noise burst combed at the plucking point, then a delay line that averages
// each sample with the one before it: the string loses its brightness long
// before it loses its pitch, which is what a real pluck does.
const ksCache = new Map();

function ksBuffer(inst, midi) {
  const a = audioCtx();
  if (!a) return null;
  const key = inst + ':' + midi;
  const hit = ksCache.get(key);
  if (hit) return hit;
  const freq = hz(midi);
  const rate = a.sampleRate;
  const dur = inst === 'guitar' ? 1.7 : 1.35;
  const n = Math.floor(rate * dur);
  const buf = a.createBuffer(1, n, rate);
  const out = buf.getChannelData(0);
  const N = Math.max(2, Math.round(rate / freq));
  const pick = inst === 'guitar' ? 0.19 : 0.27;
  const damp = inst === 'guitar' ? 0.99995 : 0.9998;
  const bright = inst === 'guitar' ? 0.58 : 0.76;

  const line = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) {
    const w = Math.random() * 2 - 1;
    lp = lp * (1 - bright) + w * bright;
    line[i] = lp;
  }
  const exc = new Float32Array(N);
  const P = Math.max(1, Math.round(N * pick));
  for (let i = 0; i < N; i++) exc[i] = line[i] - (i >= P ? line[i - P] * 0.85 : 0);

  let idx = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const cur = exc[idx];
    const avg = 0.5 * (cur + last);
    last = cur;
    out[i] = avg;
    exc[idx] = avg * damp;
    idx = idx + 1 === N ? 0 : idx + 1;
  }
  // normalise and let the tail go before the buffer ends
  let peak = 0.0001;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = 0.85 / peak;
  const fade = Math.floor(n * 0.9);
  for (let i = 0; i < n; i++) {
    const env = i > fade ? 1 - (i - fade) / (n - fade) : 1;
    out[i] *= g * env;
  }
  ksCache.set(key, buf);
  return buf;
}

function pluck(sess, inst, midi, time, gain) {
  const a = audioCtx();
  if (!a) return;
  const buf = ksBuffer(inst, midi);
  if (!buf) return;
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(g);
  g.connect(chain(sess, inst));
  // a finger never lands exactly on the beat
  src.start(Math.max(time, a.currentTime) + (Math.random() - 0.5) * 0.007);
  sess.notes++;
}

// ------------------------------------------------------------- bowed string
let bowWave = null;
function bowedWave(a) {
  if (bowWave) return bowWave;
  const n = 20;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    // a bowed string is rich low and rolls off high, odd partials a shade louder
    imag[k] = (k % 2 ? 1 : 0.74) / Math.pow(k, 1.24);
  }
  bowWave = a.createPeriodicWave(real, imag);
  return bowWave;
}

function bow(sess, midi, time, dur, gain, opts = {}) {
  const a = audioCtx();
  if (!a) return;
  const f = hz(midi);
  const t0 = Math.max(time, a.currentTime);
  const att = opts.attack ?? Math.min(0.25, dur * 0.4);
  const rel = opts.release ?? Math.min(0.4, Math.max(0.08, dur * 0.45));
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + att);
  g.gain.setValueAtTime(gain, t0 + Math.max(att + 0.01, dur - rel));
  g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur + 0.02);
  const wave = bowedWave(a);
  const voices = [];
  for (const [det, gg] of [[-4, 0.62], [5, 0.44]]) {
    const o = a.createOscillator();
    o.setPeriodicWave(wave);
    o.frequency.value = f;
    o.detune.value = det;
    const vg = a.createGain();
    vg.gain.value = gg;
    o.connect(vg);
    vg.connect(g);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
    voices.push(o);
  }
  // a slow vibrato on the longer notes ties the section together
  if (dur > 0.6 && sess.lfoBus) {
    for (const o of voices) {
      sess.lfoBus.connect(o.detune);
      o.onended = () => { try { sess.lfoBus.disconnect(o.detune); } catch (e) { /* gone */ } };
    }
  }
  g.connect(chain(sess, 'bowed'));
  sess.notes++;
}

// -------------------------------------------------------------------- flute
function flute(sess, midi, time, dur, gain) {
  const a = audioCtx();
  if (!a) return;
  const f = hz(midi);
  const t0 = Math.max(time, a.currentTime);
  const att = Math.min(0.1, dur * 0.3);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + att);
  const hold = Math.max(att + 0.02, dur - 0.12);
  g.gain.linearRampToValueAtTime(gain * 0.78, t0 + hold);
  g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur + 0.18);

  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  const h2 = a.createOscillator();
  h2.type = 'sine';
  h2.frequency.value = f * 2;
  const h2g = a.createGain();
  h2g.gain.value = 0.15;
  o.connect(g);
  h2.connect(h2g);
  h2g.connect(g);
  if (sess.lfoBus) {
    sess.lfoBus.connect(o.detune);
    sess.lfoBus.connect(h2.detune);
    for (const x of [o, h2]) x.onended = () => { try { sess.lfoBus.disconnect(x.detune); } catch (e) { /* gone */ } };
  }
  // the breath: a whisper of noise riding the note
  const nz = a.createBufferSource();
  nz.buffer = noiseBuffer();
  nz.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2.3;
  bp.Q.value = 1.3;
  const ng = a.createGain();
  ng.gain.value = gain * 0.14;
  nz.connect(bp);
  bp.connect(ng);
  ng.connect(g);

  g.connect(chain(sess, 'flute'));
  for (const x of [o, h2, nz]) { x.start(t0); x.stop(t0 + dur + 0.22); }
  sess.notes++;
}

// ---------------------------------------------------------------- percussion
function timp(sess, midi, time, gain, dur = 1.15) {
  const a = audioCtx();
  if (!a) return;
  const f = hz(midi);
  const t0 = Math.max(time, a.currentTime);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0002, t0 + dur);
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f * 1.7, t0);
  o.frequency.exponentialRampToValueAtTime(f, t0 + 0.11);
  o.connect(g);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
  // the skin's slap over the drum's voice
  const nz = a.createBufferSource();
  nz.buffer = noiseBuffer();
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 520;
  lp.Q.value = 0.8;
  const ng = a.createGain();
  ng.gain.setValueAtTime(gain * 0.5, t0);
  ng.gain.exponentialRampToValueAtTime(0.0002, t0 + 0.13);
  nz.connect(lp);
  lp.connect(ng);
  ng.connect(g);
  nz.start(t0);
  nz.stop(t0 + 0.2);
  g.connect(chain(sess, 'perc'));
  sess.notes++;
}

function drum(sess, kind, time, gain) {
  const a = audioCtx();
  if (!a) return;
  const t0 = Math.max(time, a.currentTime);
  const nz = a.createBufferSource();
  nz.buffer = noiseBuffer();
  const bp = a.createBiquadFilter();
  const g = a.createGain();
  let len = 0.14;
  if (kind === 'frame') {
    bp.type = 'bandpass';
    bp.frequency.value = 210;
    bp.Q.value = 1.1;
    len = 0.22;
  } else if (kind === 'snare') {
    bp.type = 'bandpass';
    bp.frequency.value = 1750;
    bp.Q.value = 0.85;
    len = 0.12;
  } else {
    bp.type = 'highpass';
    bp.frequency.value = 6400;
    bp.Q.value = 0.6;
    len = 0.07;
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0002, t0 + len);
  nz.connect(bp);
  bp.connect(g);
  g.connect(chain(sess, 'perc'));
  nz.start(t0);
  nz.stop(t0 + len + 0.03);
  // a struck frame has a body tone under the noise
  if (kind !== 'shaker') {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(kind === 'frame' ? 150 : 330, t0);
    o.frequency.exponentialRampToValueAtTime(kind === 'frame' ? 88 : 210, t0 + 0.09);
    const og = a.createGain();
    og.gain.setValueAtTime(gain * 0.55, t0);
    og.gain.exponentialRampToValueAtTime(0.0002, t0 + len * 0.9);
    o.connect(og);
    og.connect(chain(sess, 'perc'));
    o.start(t0);
    o.stop(t0 + len + 0.05);
  }
  sess.notes++;
}

// ------------------------------------------------------------------- themes
// `beats` durations are in beats; every theme keeps its own tempo and its own
// progression, and the phrase length is where the melody turns over.

const THEMES = {
  // ---------------------------------------------------------- night by the fire
  title: {
    key: 'music.title', bpm: 54, phrase: 4, wet: 0.46, out: 0.95,
    chords: [[53, 57, 62], [50, 53, 58], [53, 57, 60], [55, 58, 62]],
    roots: [38, 46, 41, 43],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const chord = this.chords[bar % 4];
      const root = this.roots[bar % 4];
      if (s === 0) {
        for (const m of chord) bow(sess, m, time, barDur * 1.02, 0.026, { attack: 0.9, release: 1.1 });
        bow(sess, root, time, barDur * 1.05, 0.05, { attack: 0.6, release: 1.2 });
        if (bar % 2 === 0) timp(sess, 38, time, 0.05, 1.7);
      }
      if (s === 8 && bar % 2 === 1) timp(sess, 38, time, 0.032, 1.5);
      for (const [bs, m] of FIG_TITLE[bar % 4]) if (s === bs) pluck(sess, 'lute', m, time, 0.115);
      for (const [fb, fs, m, bts] of FLUTE_TITLE) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.052);
      }
    },
  },

  // ------------------------------------------------------------- on the road
  road: {
    key: 'music.road', bpm: 88, phrase: 8, wet: 0.34, out: 0.9,
    chords: [[53, 57, 62], [52, 55, 60], [50, 55, 59], [52, 57, 60]],
    roots: [38, 36, 43, 45],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) for (const m of this.chords[ci]) bow(sess, m, time, barDur, 0.017, { attack: 0.7, release: 0.7 });
      // walking bass on the lute's low string
      if (s === 0) pluck(sess, 'guitar', this.roots[ci], time, 0.12);
      if (s === 8) pluck(sess, 'guitar', this.roots[ci] + 7, time, 0.085);
      if (s === 12 && bar % 2 === 0) pluck(sess, 'guitar', this.roots[ci] + 12, time, 0.06);
      // the fingerstyle figure: eight notes, the top of the hand never far away
      const fig = ARP_ROAD[ci];
      const idx = s / 2;
      if (s % 2 === 0 && idx < 8) {
        if (!(s === 14 && bar % 2 === 1)) pluck(sess, 'lute', fig[idx], time, idx === 0 ? 0.12 : 0.095);
      }
      for (const [fb, fs, m, bts] of FLUTE_ROAD) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.058);
      }
      if (s === 0) drum(sess, 'frame', time, 0.05);
      if (s === 8) drum(sess, 'frame', time, 0.035);
      if (s === 4 || s === 12) drum(sess, 'shaker', time, 0.018);
    },
  },

  // ------------------------------------------------------------------- a fight
  combat: {
    key: 'music.combat', bpm: 138, phrase: 4, wet: 0.3, out: 0.95,
    chords: [[57, 62, 65], [57, 62, 65], [58, 62, 65], [57, 61, 64]],
    roots: [38, 38, 46, 45],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      const heat = Math.min(1, sess.age / 3);
      if (s === 0) {
        for (const m of this.chords[ci]) bow(sess, m, time, barDur, 0.03 + 0.02 * heat, { attack: 0.4, release: 0.5 });
        bow(sess, this.roots[ci], time, barDur * 0.94, 0.055, { attack: 0.2, release: 0.5 });
      }
      // the cello ostinato: eight strokes a bar, never quite the same twice
      if (s % 2 === 0) {
        const m = OSTINATO[ci][s / 2];
        bow(sess, m, time, 0.17, 0.1 + 0.04 * heat, { attack: 0.015, release: 0.06 });
      }
      for (const [bs, m, gn] of TIMP_COMBAT[ci]) if (s === bs) timp(sess, m, time, gn, 1.1);
      // the high strings answer the drums at each turn of the phrase
      if ((bar === 0 || bar === 2) && s === 0) {
        for (const m of this.chords[ci]) bow(sess, m + 12, time, 0.7, 0.032, { attack: 0.06, release: 0.25 });
      }
      if (bar === 3 && s >= 8 && sess.age > 1.6) drum(sess, 'snare', time, 0.022 + 0.02 * heat * (s - 7) / 8);
    },
  },

  // ------------------------------------------------------------- a guardian wakes
  // M6: the combat air pushed higher — faster ostinato, a choir of bowed fifths
  // over it, timpani on every turn and a snare that never quite lets go. The
  // title of the fight sits under the boss bar while it runs.
  boss: {
    key: 'music.boss', bpm: 150, phrase: 4, wet: 0.34, out: 1.0,
    chords: [[57, 62, 65, 69], [56, 61, 64, 69], [58, 62, 65, 70], [57, 61, 64, 68]],
    roots: [38, 38, 46, 45],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      const heat = Math.min(1, sess.age / 2.4);
      if (s === 0) {
        for (const m of this.chords[ci]) bow(sess, m, time, barDur, 0.034 + 0.022 * heat, { attack: 0.3, release: 0.45 });
        for (const m of this.chords[ci]) bow(sess, m + 12, time, barDur * 0.9, 0.013 + 0.008 * heat, { attack: 0.5, release: 0.6 });
        bow(sess, this.roots[ci], time, barDur * 0.96, 0.068, { attack: 0.15, release: 0.45 });
      }
      // the cello ostinato at a run
      if (s % 2 === 0) {
        const m = OSTINATO[ci][s / 2] + ((bar === 2 && s >= 8) ? 7 : 0);
        bow(sess, m, time, 0.15, 0.115 + 0.045 * heat, { attack: 0.012, release: 0.055 });
      }
      if (s === 3 || s === 11) bow(sess, this.chords[ci][0] - 12 + (s === 11 ? 7 : 0), time, 0.14, 0.075, { attack: 0.01, release: 0.06 });
      for (const [bs, m, gn] of TIMP_COMBAT[ci]) if (s === bs) timp(sess, m, time, gn * 1.15, 1.05);
      if (s === 6 || s === 14) timp(sess, 38, time, 0.06 + 0.03 * heat, 1.0);
      if (bar >= 1 && s >= 4) {
        const roll = s < 8 ? 0.012 : s < 12 ? 0.018 : 0.026;
        drum(sess, 'snare', time, roll + 0.018 * heat);
      }
      if ((bar === 0 || bar === 2) && s === 0) {
        for (const m of this.chords[ci]) bow(sess, m + 24, time, 0.5, 0.022, { attack: 0.04, release: 0.2 });
      }
    },
  },

  // ------------------------------------------------------- under the black moss
  // the wood keeps its own tune: a low drone between the trunks, a lute that
  // answers it from somewhere to the left, and a flute far off through the leaves
  forest: {
    key: 'music.forest', bpm: 76, phrase: 8, wet: 0.52, out: 0.88,
    chords: [[50, 53, 57], [48, 52, 55], [50, 55, 58], [46, 50, 53]],
    roots: [38, 36, 41, 34],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        // the drone sits under everything, two bows a fifth apart
        bow(sess, this.roots[ci], time, barDur * 1.02, 0.045, { attack: 1.4, release: 1.5 });
        bow(sess, this.roots[ci] + 7, time, barDur * 0.98, 0.022, { attack: 1.6, release: 1.6 });
        for (const m of this.chords[ci]) bow(sess, m + 12, time, barDur, 0.013, { attack: 1.2, release: 1.2 });
      }
      // a lute figure, sparse as footsteps on the needle floor
      for (const [fs, m, gn] of FIG_FOREST[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      // the far flute, each phrase a little further away
      for (const [fb, fs, m, bts] of FLUTE_FOREST) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.045);
      }
      // wind through the leaves, and a soft frame every second bar
      if (s === 4 || s === 12) drum(sess, 'shaker', time, 0.012);
      if (bar % 2 === 0 && s === 0) drum(sess, 'frame', time, 0.026);
    },
  },

  // ------------------------------------------------------- under the glowcaps
  // the grove keeps a softer air than the wood: slow bowed pads, a glassy
  // plucked figure that hangs in the middle of the phrase, and a flute high and
  // far away, as if it came from the other side of the caps. No drum: the place
  // breathes instead of walking.
  grove: {
    key: 'music.grove', bpm: 64, phrase: 8, wet: 0.62, out: 0.86,
    chords: [[52, 59, 62, 67], [47, 54, 59, 62], [48, 55, 59, 64], [50, 57, 62, 66]],
    roots: [40, 35, 36, 38],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        // the pad: long, quiet, a fourth above the root riding under it
        for (const m of this.chords[ci]) bow(sess, m, time, barDur * 1.04, 0.019, { attack: 1.8, release: 1.9 });
        bow(sess, this.roots[ci], time, barDur * 1.02, 0.040, { attack: 1.5, release: 1.7 });
        bow(sess, this.chords[ci][2] + 12, time, barDur * 0.96, 0.010, { attack: 2.0, release: 2.0 });
      }
      // the glassy figure: a pentatonic phrase that never lands on the beat
      for (const [fs, m, gn] of FIG_GROVE[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      // the far flute, one long breath a bar or two
      for (const [fb, fs, m, bts] of FLUTE_GROVE) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.042);
      }
      // the air itself: a breath of shaker at the turn of the bar
      if (s === 0) drum(sess, 'shaker', time, 0.008);
      if (s === 8) drum(sess, 'shaker', time, 0.005);
    },
  },

  // ------------------------------------------------- under the World Tree
  // older and wider than the grove: a deep bowed drone like roots in the dark,
  // a high halo of bowed voices, a slow plucked figure like light through leaves
  // and a far flute that sounds as if it crosses a great distance to reach you.
  greattree: {
    key: 'music.greattree', bpm: 58, phrase: 8, wet: 0.66, out: 0.86,
    chords: [[50, 57, 62, 66], [47, 54, 59, 62], [55, 59, 62, 67], [57, 61, 64, 69]],
    roots: [38, 35, 43, 45],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        // the root drone, the fifth above it, and the choir of bowed voices
        bow(sess, this.roots[ci], time, barDur * 1.03, 0.050, { attack: 1.6, release: 1.8 });
        bow(sess, this.roots[ci] + 7, time, barDur * 0.99, 0.024, { attack: 1.8, release: 1.8 });
        for (const m of this.chords[ci]) bow(sess, m, time, barDur * 1.02, 0.015, { attack: 1.9, release: 2.0 });
        bow(sess, this.chords[ci][3] + 12, time, barDur * 0.94, 0.008, { attack: 2.2, release: 2.2 });
        if (bar === 0) timp(sess, 38, time, 0.030, 2.1);
        if (bar === 4) timp(sess, 45, time, 0.020, 1.9);
      }
      for (const [fs, m, gn] of FIG_GREATTREE[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      for (const [fb, fs, m, bts] of FLUTE_GREATTREE) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.040);
      }
      // a breath of wind, barely there
      if (s === 4) drum(sess, 'shaker', time, 0.007);
      if (s === 12) drum(sess, 'shaker', time, 0.005);
    },
  },

  // ----------------------------------------------------------- on the frost ridge
  // high, cold and wide: slow bowed fifths like a held breath, a low horn-like
  // drone under them, a plucked figure that picks its way up stone steps and a
  // lone flute carried off by the wind. A distant timpani marks the summit turns.
  mountain: {
    key: 'music.mountain', bpm: 68, phrase: 8, wet: 0.58, out: 0.88,
    chords: [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 60]],
    roots: [38, 34, 31, 33],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        // the cold open fifths: root, fifth, and an octave over it
        bow(sess, this.roots[ci], time, barDur * 1.04, 0.052, { attack: 1.5, release: 1.7 });
        bow(sess, this.roots[ci] + 7, time, barDur * 1.0, 0.030, { attack: 1.7, release: 1.8 });
        bow(sess, this.roots[ci] + 12, time, barDur * 0.96, 0.018, { attack: 1.9, release: 2.0 });
        for (const m of this.chords[ci]) bow(sess, m, time, barDur * 0.92, 0.012, { attack: 1.1, release: 1.3 });
        if (bar === 0) timp(sess, 38, time, 0.034, 2.2);
        if (bar === 4) timp(sess, 43, time, 0.022, 2.0);
      }
      // the climb: a sparse plucked figure, a step at a time
      for (const [fs, m, gn] of FIG_MOUNTAIN[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      // the lone flute, far off across the ridge
      for (const [fb, fs, m, bts] of FLUTE_MOUNTAIN) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.044);
      }
      // the wind itself: shaker breath in gusts, a soft frame at the bar's turn
      if (s === 0) drum(sess, 'frame', time, 0.026);
      if (s === 8) drum(sess, 'frame', time, 0.018);
      if (s === 2 || s === 6) drum(sess, 'shaker', time, 0.010);
      if (s === 10 || s === 14) drum(sess, 'shaker', time, 0.014);
    },
  },

  // ------------------------------------------------------------- on the dunes
  // hot, dry and wide: a low bowed drone, a plucked figure on a scale with a
  // raised step (a caravan song), a far flute carried on the wind, and a soft
  // frame drum that walks like a camel — never hurried, never quite still.
  desert: {
    key: 'music.desert', bpm: 72, phrase: 8, wet: 0.42, out: 0.88,
    chords: [[50, 57, 62, 66], [51, 58, 63, 67], [50, 57, 62, 66], [48, 55, 60, 64]],
    roots: [38, 39, 38, 36],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        bow(sess, this.roots[ci], time, barDur * 1.04, 0.048, { attack: 1.4, release: 1.6 });
        bow(sess, this.roots[ci] + 7, time, barDur * 1.00, 0.026, { attack: 1.6, release: 1.7 });
        for (const m of this.chords[ci]) bow(sess, m, time, barDur * 0.94, 0.013, { attack: 1.2, release: 1.4 });
        if (bar === 0) timp(sess, 38, time, 0.028, 2.0);
        if (bar === 4) timp(sess, 43, time, 0.019, 1.9);
      }
      // the caravan figure: an oud-like line that steps off the beat
      for (const [fs, m, gn] of FIG_DESERT[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      // a far flute, mostly in the upper register, one long breath at a time
      for (const [fb, fs, m, bts] of FLUTE_DESERT) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.042);
      }
      // the walking drum: soft frame beats and a dry shaker between them
      if (s === 0) drum(sess, 'frame', time, 0.050);
      if (s === 6) drum(sess, 'frame', time, 0.030);
      if (s === 8) drum(sess, 'frame', time, 0.042);
      if (s === 14) drum(sess, 'frame', time, 0.024);
      if (s === 3 || s === 11) drum(sess, 'shaker', time, 0.016);
      if (s === 5 || s === 9 || s === 13) drum(sess, 'shaker', time, 0.010);
    },
  },

  // ------------------------------------------------------------- under the rock
  // the cavern: a sub drone you feel more than hear, bowed fifths with a long
  // tail, a plucked figure that lands like water off a stalactite, and a flute
  // that sounds as if it came from the next chamber. A frame drum keeps a slow
  // heart under it; the tension is in how little there is.
  cave: {
    key: 'music.cave', bpm: 56, phrase: 8, wet: 0.82, out: 0.82,
    chords: [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 60]],
    roots: [33, 31, 29, 28],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        // the rock itself: an octave-down drone, its fifth, and the chord hanging over it
        bow(sess, this.roots[ci], time, barDur * 1.06, 0.058, { attack: 1.9, release: 2.1 });
        bow(sess, this.roots[ci] + 12, time, barDur * 1.02, 0.020, { attack: 2.1, release: 2.2 });
        bow(sess, this.roots[ci] + 19, time, barDur * 0.98, 0.012, { attack: 2.2, release: 2.2 });
        for (const m of this.chords[ci]) bow(sess, m, time, barDur * 0.96, 0.011, { attack: 1.6, release: 1.8 });
        if (bar === 0 || bar === 4) timp(sess, 26, time, 0.034, 2.6);
        if (bar === 6) timp(sess, 33, time, 0.018, 2.2);
      }
      // the dripping figure, and one high glass note that rings and dies
      for (const [fs, m, gn] of FIG_CAVE[ci]) if (s === fs) pluck(sess, 'lute', m, time, gn);
      if (s === 12 && bar % 2 === 0) pluck(sess, 'lute', this.chords[ci][3] + 24, time, 0.030);
      // the far flute, one breath every other bar, answered a beat later
      for (const [fb, fs, m, bts] of FLUTE_CAVE) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.040);
      }
      // a slow heart: a frame drum on the one, a dry shaker on the off-beat
      if (s === 0 && bar % 2 === 1) drum(sess, 'frame', time, 0.030);
      if (s === 10) drum(sess, 'shaker', time, 0.009);
      if (s === 14) drum(sess, 'shaker', time, 0.006);
    },
  },

  // ------------------------------------------------------------- a quiet place
  rest: {
    key: 'music.rest', bpm: 72, phrase: 8, wet: 0.4, out: 0.92,
    chords: [[55, 59, 62], [52, 55, 59], [52, 55, 60], [57, 62, 66]],
    roots: [43, 40, 48, 50],
    step(sess, step, time) {
      const beat = 60 / this.bpm;
      const barDur = beat * 4;
      const bar = Math.floor(step / 16) % this.phrase;
      const s = step % 16;
      const ci = bar % 4;
      if (s === 0) {
        for (const m of this.chords[ci]) bow(sess, m, time, barDur, 0.022, { attack: 0.8, release: 0.8 });
        if (bar % 2 === 0) drum(sess, 'frame', time, 0.035);
      }
      const fig = ARP_REST[ci];
      const idx = s / 2;
      if (s % 2 === 0 && idx < 8) pluck(sess, 'guitar', fig[idx], time, idx === 0 ? 0.11 : 0.088);
      for (const [fb, fs, m, bts] of FLUTE_REST) {
        if (fb === bar && fs === s) flute(sess, m, time, bts * beat, 0.055);
      }
    },
  },
};

const FIG_FOREST = [
  [[3, 62, 0.075], [9, 57, 0.06], [13, 65, 0.05]],
  [[2, 60, 0.07], [8, 55, 0.055], [14, 63, 0.045]],
  [[5, 62, 0.07], [11, 58, 0.055]],
  [[1, 53, 0.06], [7, 57, 0.05], [12, 60, 0.045]],
  [[4, 62, 0.065], [9, 65, 0.05]],
  [[0, 60, 0.06], [6, 67, 0.05], [13, 62, 0.045]],
  [[3, 58, 0.06], [10, 62, 0.05]],
  [[2, 53, 0.06], [8, 57, 0.05], [15, 65, 0.04]],
];
const FLUTE_FOREST = [
  [1, 6, 69, 2.6], [2, 4, 67, 3.0],
  [4, 0, 65, 3.2], [5, 8, 62, 2.4],
  [6, 6, 70, 2.6], [7, 4, 65, 4.0],
];

// lute figures over the night's four bars (step, midi)
const FIG_TITLE = [
  [[0, 62], [3, 57], [7, 65], [10, 64], [13, 57]],
  [[0, 58], [4, 53], [7, 62], [11, 60], [14, 58]],
  [[0, 60], [3, 53], [6, 65], [9, 64], [13, 60]],
  [[0, 62], [4, 58], [8, 55], [11, 57], [14, 62]],
];
// [bar, step, midi, beats]
const FLUTE_TITLE = [[1, 2, 69, 2.2], [2, 0, 65, 3], [3, 6, 62, 3.4], [3, 13, 69, 1.5]];

const ARP_ROAD = [
  [50, 57, 62, 65, 62, 57, 53, 57],
  [48, 55, 60, 64, 60, 55, 52, 55],
  [43, 50, 55, 59, 55, 50, 47, 50],
  [45, 52, 57, 60, 57, 52, 48, 52],
];
const FLUTE_ROAD = [
  [0, 0, 69, 2], [0, 8, 74, 2],
  [1, 2, 72, 2.6], [1, 12, 69, 1.6],
  [2, 0, 71, 2], [2, 8, 67, 2],
  [3, 0, 69, 4],
  [4, 0, 69, 2], [4, 10, 76, 1.6],
  [5, 0, 74, 2], [5, 8, 72, 2.4],
  [6, 0, 71, 2], [6, 8, 74, 2],
  [7, 4, 67, 2], [7, 10, 69, 2.4],
];

const OSTINATO = [
  [38, 38, 41, 38, 38, 45, 41, 38],
  [38, 38, 41, 38, 43, 38, 45, 43],
  [46, 46, 41, 46, 46, 50, 46, 41],
  [45, 45, 41, 45, 49, 45, 43, 41],
];
// [step, midi, gain]
const TIMP_COMBAT = [
  [[0, 38, 0.15], [6, 38, 0.075], [10, 45, 0.09]],
  [[0, 38, 0.115], [8, 45, 0.095], [14, 38, 0.08]],
  [[0, 38, 0.15], [6, 38, 0.075], [10, 45, 0.09]],
  [[0, 38, 0.13], [8, 45, 0.1], [12, 43, 0.09], [14, 38, 0.11]],
];

const FIG_GROVE = [
  [[2, 76, 0.052], [7, 71, 0.046], [12, 74, 0.040]],
  [[1, 74, 0.046], [6, 67, 0.040], [11, 71, 0.036]],
  [[3, 76, 0.050], [8, 79, 0.042], [13, 74, 0.036]],
  [[0, 71, 0.046], [5, 67, 0.040], [10, 64, 0.040]],
  [[2, 74, 0.050], [9, 71, 0.042], [14, 76, 0.032]],
  [[4, 76, 0.046], [11, 79, 0.036]],
  [[1, 67, 0.046], [6, 71, 0.040], [12, 74, 0.036]],
  [[0, 64, 0.050], [8, 67, 0.040], [13, 71, 0.034]],
];
const FLUTE_GROVE = [
  [0, 4, 79, 3.4], [1, 8, 83, 2.6],
  [3, 2, 81, 3.8], [4, 6, 79, 3.0],
  [5, 0, 86, 2.4], [6, 4, 83, 4.2],
  [7, 8, 79, 3.0],
];

// under the World Tree: a wide, slow plucked figure and a far, high flute
const FIG_GREATTREE = [
  [[0, 66, 0.055], [6, 74, 0.048], [12, 69, 0.042]],
  [[2, 71, 0.050], [8, 66, 0.044], [13, 74, 0.038]],
  [[0, 67, 0.052], [5, 71, 0.046], [10, 74, 0.040], [14, 67, 0.034]],
  [[2, 69, 0.050], [7, 73, 0.044], [12, 64, 0.040]],
  [[0, 74, 0.055], [6, 69, 0.046], [11, 66, 0.042]],
  [[3, 71, 0.050], [9, 74, 0.042], [13, 78, 0.036]],
  [[0, 71, 0.052], [5, 67, 0.044], [10, 74, 0.040]],
  [[1, 69, 0.048], [7, 66, 0.042], [12, 62, 0.040]],
];
const FLUTE_GREATTREE = [
  [0, 8, 78, 3.2], [1, 12, 81, 2.4],
  [3, 0, 78, 3.6], [4, 6, 83, 2.8],
  [5, 4, 81, 3.4], [6, 8, 78, 4.0],
  [7, 6, 74, 3.0],
];

// on the frost ridge: a high, bare plucked figure (step, midi, gain)
const FIG_MOUNTAIN = [
  [[0, 62, 0.062], [4, 69, 0.050], [10, 74, 0.046]],
  [[2, 70, 0.056], [6, 65, 0.048], [12, 62, 0.042]],
  [[0, 67, 0.058], [5, 70, 0.048], [9, 74, 0.044], [13, 65, 0.038]],
  [[3, 69, 0.054], [8, 62, 0.046], [12, 67, 0.040]],
  [[0, 74, 0.058], [4, 69, 0.048], [11, 65, 0.042]],
  [[2, 70, 0.052], [7, 62, 0.044], [13, 69, 0.038]],
  [[0, 67, 0.056], [6, 62, 0.046], [10, 58, 0.042]],
  [[1, 65, 0.052], [7, 62, 0.044], [12, 69, 0.040]],
];
const FLUTE_MOUNTAIN = [
  [0, 8, 81, 3.0], [1, 4, 77, 2.6],
  [2, 8, 74, 3.2], [3, 0, 77, 2.4],
  [4, 6, 81, 3.4], [5, 8, 84, 2.2],
  [6, 4, 79, 3.6], [7, 8, 74, 4.0],
];

// on the dunes: a plucked figure on a raised-step scale, and a far flute
const FIG_DESERT = [
  [[0, 62, 0.060], [3, 66, 0.048], [7, 67, 0.046], [10, 69, 0.042], [13, 66, 0.040]],
  [[1, 63, 0.056], [5, 67, 0.046], [8, 69, 0.044], [12, 70, 0.040]],
  [[0, 62, 0.058], [4, 69, 0.048], [7, 66, 0.044], [11, 63, 0.040], [14, 62, 0.036]],
  [[2, 64, 0.054], [6, 67, 0.046], [10, 70, 0.042], [13, 66, 0.038]],
  [[0, 69, 0.056], [3, 67, 0.046], [8, 66, 0.044], [11, 63, 0.040]],
  [[1, 67, 0.054], [5, 63, 0.046], [9, 62, 0.042], [14, 66, 0.038]],
  [[0, 66, 0.058], [4, 62, 0.048], [7, 69, 0.044], [12, 67, 0.038]],
  [[2, 64, 0.052], [6, 62, 0.044], [10, 66, 0.040], [13, 69, 0.036]],
];
const FLUTE_DESERT = [
  [0, 8, 74, 3.2], [1, 4, 75, 2.8],
  [2, 8, 70, 3.4], [3, 6, 74, 2.6],
  [4, 0, 79, 3.0], [5, 8, 75, 3.2],
  [6, 4, 74, 3.6], [7, 0, 70, 4.0],
];

// under the rock: a slow drip of a figure that lands off the beat, and a flute
// heard as if from the next chamber, answered by glass
const FIG_CAVE = [
  [[2, 57, 0.050], [9, 60, 0.040], [13, 64, 0.034]],
  [[1, 57, 0.048], [7, 55, 0.038], [11, 60, 0.034], [15, 57, 0.028]],
  [[3, 60, 0.046], [8, 64, 0.038], [14, 62, 0.030]],
  [[0, 53, 0.050], [6, 57, 0.040], [10, 60, 0.036], [13, 55, 0.030]],
  [[4, 57, 0.046], [9, 62, 0.038], [15, 60, 0.028]],
  [[2, 55, 0.048], [7, 60, 0.038], [12, 64, 0.034]],
  [[1, 60, 0.046], [6, 57, 0.038], [11, 52, 0.034], [14, 55, 0.028]],
  [[3, 57, 0.048], [8, 55, 0.038], [13, 60, 0.032]],
];
const FLUTE_CAVE = [
  [0, 4, 72, 3.6], [1, 10, 69, 3.0],
  [2, 6, 67, 3.8], [3, 12, 72, 2.8],
  [4, 2, 76, 3.4], [5, 9, 72, 3.2],
  [6, 5, 67, 3.6], [7, 11, 64, 4.2],
];

const ARP_REST = [
  [55, 62, 67, 71, 67, 62, 59, 62],
  [52, 59, 64, 67, 64, 59, 55, 59],
  [48, 55, 60, 64, 60, 55, 52, 55],
  [50, 57, 62, 66, 62, 57, 54, 57],
];
const FLUTE_REST = [
  [0, 0, 67, 2.2], [0, 8, 71, 2],
  [1, 0, 69, 2], [1, 8, 67, 2.4],
  [2, 0, 64, 2], [2, 8, 67, 2],
  [3, 0, 66, 2], [3, 8, 69, 2.6],
  [4, 2, 74, 2.4], [4, 10, 71, 1.6],
  [5, 0, 69, 2], [5, 8, 67, 1.6],
  [6, 0, 64, 3], [6, 12, 67, 1.4],
  [7, 0, 66, 2], [7, 8, 62, 3],
];

// the camps and kept landmarks the mage can rest at (landmarks.js holds the same
// numbers; these are read here so the score needs no import of the props)
const REST_SPOTS = [
  { x: 26, z: 66, r: 30 },      // 잿불의 야영지
  { x: -215, z: 185, r: 24 },   // 고목 정자
  { x: -160, z: 210, r: 26 },   // 물레방아
  // the towns and the shrine ridge: the rest theme runs inside their walls
  ...TOWNS.map((t) => ({ x: t.x, z: t.z, r: t.r * 0.92 })),
  { x: SOTDAE.x, z: SOTDAE.z, r: SOTDAE.r },
];

// ------------------------------------------------------------------ session
let sessionSeq = 0;

class Session {
  constructor(id, at) {
    const a = audioCtx();
    const th = THEMES[id];
    this.id = id;
    this.theme = th;
    this.index = ++sessionSeq;
    this.chains = {};
    this.mix = a.createGain();
    this.fade = a.createGain();
    this.fade.gain.value = 0.0001;
    this.mix.connect(this.fade);
    this.fade.connect(musicDest());
    // the room: one send per theme, so a cave of sound can follow a fight
    this.send = a.createGain();
    this.send.gain.value = th.wet;
    this.fade.connect(this.send);
    this.send.connect(roomDest());
    // one slow vibrato shared by every bowed and blown voice of the session
    this.lfo = a.createOscillator();
    this.lfo.frequency.value = 4.7;
    const lg = a.createGain();
    lg.gain.value = 5.5;           // cents
    this.lfo.connect(lg);
    this.lfoBus = lg;
    this.lfo.start();
    // a meter on this theme's own mix: the only way to see that it is sounding
    this.meter = a.createAnalyser();
    this.meter.fftSize = 256;
    this.mix.connect(this.meter);
    const sink = silentSink();
    if (sink) this.meter.connect(sink);
    this.bpm = th.bpm;
    this.spb = 60 / th.bpm / 4;
    this.barDur = (60 / th.bpm) * 4;
    this.step = 0;
    this.next = at;
    this.age = 0;
    this.notes = 0;
    this.stopAt = Infinity;
    this.deadAt = Infinity;
  }

  fadeIn(at, seconds) {
    const end = at + Math.max(0.05, seconds);
    this.fadeWindow = { at: +at.toFixed(2), end: +end.toFixed(2), sec: seconds };
    this.fade.gain.cancelScheduledValues(at);
    this.fade.gain.setValueAtTime(0.0001, at);
    this.fade.gain.linearRampToValueAtTime(this.theme.out, end);
    this.fadeInEnd = end;
    return end;
  }

  fadeOut(at, seconds) {
    const a = audioCtx();
    const end = Math.max(at + 0.05, at + seconds);
    this.fade.gain.cancelScheduledValues(Math.max(at, a.currentTime));
    this.fade.gain.setValueAtTime(Math.max(0.0001, this.fade.gain.value), Math.max(at, a.currentTime));
    this.fade.gain.linearRampToValueAtTime(0.0001, end);
    this.stopAt = end;
    this.deadAt = end + 0.4;
    return end;
  }

  level() {
    if (!this.meter) return 0;
    const buf = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
  }

  dispose() {
    try {
      this.lfo.stop();
      this.lfo.disconnect();
      this.lfoBus.disconnect();
      this.mix.disconnect();
      this.fade.disconnect();
      this.send.disconnect();
      if (this.meter) this.meter.disconnect();
      for (const k of Object.keys(this.chains)) this.chains[k] = null;
    } catch (e) { /* already gone */ }
  }
}

// ----------------------------------------------------------------- director
export class MusicDirector {
  constructor(game) {
    this.game = game;
    this.theme = null;
    this.raw = 'title';
    this.rawT = 0;
    this.session = null;
    this.sessions = [];
    this.timer = 0;
    this.t = 0;
    this.lastUi = 0;
    this.lastSwitch = null;
    this.switches = [];
    this.started = false;
    this.gestured = false;
    this.fade = 1.8;
    this.label = '';
    // the context is only ever built inside a gesture: creating it earlier is
    // what makes Chrome print the autoplay warning
    this._kick = () => { this.gestured = true; this.unlock(); };
    // the first touch, key or click is the gesture the browser wants
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
      window.addEventListener(ev, this._kick, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.gestured) this.unlock();
      this.applyDuck();
    });
    window.addEventListener('blur', () => this.applyDuck());
    window.addEventListener('focus', () => this.applyDuck());
  }

  // ---------------------------------------------------------------- lifecycle
  unlock() {
    if (!this.gestured) return null;
    const a = unlockAudio();
    if (!a) return null;
    if (this.started) return a;
    if (a.state !== 'running') return a;
    this.started = true;
    this.startTimer();
    // the score picks up whatever situation the mage is already in
    this.setTheme(this.resolve(), 0.9, true);
    return a;
  }

  startTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 30);
  }

  // ------------------------------------------------------------ state → theme
  // what the mage is in the middle of: a raid, a road gang, a rest, the night
  resolve() {
    const g = this.game;
    if (!g) return 'title';
    if (!g.started) return 'title';
    const pl = g.prologue;
    if (pl && pl.running && pl.stage >= 3) return 'combat';
    // M6 · a guardian awake drives its own score, wherever the fight stands
    if (g.bosses && g.bosses.inFight && g.bosses.inFight()) return 'boss';
    if (g.bandits) {
      for (const b of g.bandits.list) {
        if (b.dead) continue;
        if (b.state === 'alert' || b.state === 'chase' || b.state === 'attack' || b.state === 'aim') return 'combat';
      }
    }
    const p = g.player && g.player.pos;
    if (p) {
      // under the rock the cavern owns the score, whatever stands above it
      if (g.cave && g.cave.inside) return 'cave';
      // just been hit and someone is still close: the fight is not over
      if (g.time - (g.hurtAt ?? -99) < 6 && g.bandits) {
        for (const b of g.bandits.list) {
          if (!b.dead && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 34) return 'combat';
        }
      }
      for (const s of REST_SPOTS) {
        if (Math.hypot(p.x - s.x, p.z - s.z) < s.r) return 'rest';
      }
      // under the giant glowcaps the score takes on the grove's own air
      const mw = groveWeight(p.x, p.z);
      const tw = greattreeWeight(p.x, p.z);
      if (tw > 0.34 && tw >= mw) return 'greattree';
      if (mw > 0.30) return 'grove';
      // on the frost ridge the score turns cold and high
      if (mountainWeight(p.x, p.z) > 0.34) return 'mountain';
      // over the Ash Dunes the score takes the dry caravan air
      if (desertWeight(p.x, p.z) > 0.34) return 'desert';
      // inside the blackmoss wood the score changes to its own slow air
      if (forestDensity(p.x, p.z) > 0.55) return 'forest';
    }
    return 'road';
  }

  switchFade(from, to) {
    if (to === 'boss') return 0.9;            // a guardian's arrival is immediate
    if (from === 'boss') return 2.0;          // and the silence after it is long
    if (to === 'combat') return 1.2;          // a fight arrives faster
    if (from === 'combat') return 1.9;        // and leaves slowly
    if (from === 'title' || to === 'title') return 2.0;
    return 1.7;
  }

  update(dt) {
    this.t += dt;
    this.applyDuck();
    if (!this.started && this.gestured) this.unlock();
    const raw = this.resolve();
    if (raw !== this.raw) { this.raw = raw; this.rawT = 0; }
    this.rawT += dt;
    // hysteresis: leave a fight only after the road has been quiet for a while
    const hold = raw === 'combat' ? 0 : (this.theme === 'combat' ? 3.0 : 1.2);
    if (raw !== this.theme && this.rawT >= hold) {
      this.setTheme(raw, this.switchFade(this.theme, raw));
    }
    for (let i = this.sessions.length - 1; i >= 0; i--) {
      const s = this.sessions[i];
      s.age += dt;
      if (s.deadAt !== Infinity && this.sessions.length > 1) {
        const a = audioCtx();
        if (a && a.currentTime > s.deadAt) { s.dispose(); this.sessions.splice(i, 1); }
      }
    }
    // the level bar is sampled every frame and falls slowly, so it reads as a
    // meter rather than as noise between notes
    this.levelPeak = Math.max(this.started ? musicLevel() : 0, (this.levelPeak || 0) * 0.9);
    // the timer alone can be starved by a heavy frame; the frame loop is the
    // second pair of hands on the same schedule (tick only fills what is due)
    this.tick();
    if (this.t - this.lastUi > 0.22) { this.lastUi = this.t; this.pushLabel(); }
  }

  applyDuck() {
    const g = this.game;
    if (!g || !this.started) { setDuck(document.hidden ? 0 : 1); return; }
    let d = 1;
    if (document.hidden) d = 0;
    else if (g.cinematic && g.cinematic.active) d = 0.32;
    else if (g.ui && g.ui.settingsOpen) d = 0.45;
    else if (g.paused) d = 0.6;
    setDuck(d);
  }

  // --------------------------------------------------------------- switching
  setTheme(id, fade = 1.7, force = false) {
    if (!this.started || !THEMES[id]) return null;
    const a = audioCtx();
    if (!a) return null;
    if (a.state !== 'running') return null;
    if (!force && id === this.theme) return this.theme;
    const now = a.currentTime + 0.05;
    const old = this.session;
    const next = new Session(id, now);
    next.fadeIn(now + 0.01, fade);
    this.sessions.push(next);
    if (old) old.fadeOut(now, fade);
    this.session = next;
    this.theme = id;
    this.fade = fade;
    this.lastSwitch = { theme: id, at: +now.toFixed(2), fade, from: old ? old.id : null };
    this.switches.push({ ...this.lastSwitch, t: +this.t.toFixed(2) });
    if (this.switches.length > 24) this.switches.shift();
    this.pushLabel();
    return id;
  }

  // -------------------------------------------------------------- scheduling
  tick() {
    this.ticks = (this.ticks || 0) + 1;
    const a = audioCtx();
    if (!a || a.state !== 'running') return;
    const now = a.currentTime;
    for (const s of this.sessions) {
      if (s.stopAt !== Infinity && now > s.stopAt) continue;
      // a hidden tab throttles timers: do not fire a burst of missed bars
      if (s.next < now - 0.25) s.next = now + 0.04;
      let guard = 0;
      while (s.next < now + 0.22 && guard < 64) {
        try { s.theme.step.call(s.theme, s, s.step, s.next); } catch (e) { /* one bad note */ }
        s.step++;
        s.next += s.spb;
        guard++;
      }
    }
  }

  // a verification clock: run the director forward without waiting for frames
  step(seconds = 1, hz2 = 60) {
    const dt = 1 / hz2;
    const n = Math.max(1, Math.round(seconds / dt));
    for (let i = 0; i < n; i++) this.update(dt);
    return this.snapshot();
  }

  // --------------------------------------------------------------- interface
  pushLabel() {
    const ui = this.game && this.game.ui;
    if (!ui || !ui.setNowPlaying) return;
    const key = this.theme ? THEMES[this.theme].key : 'music.silent';
    const name = t(key);
    if (name !== this.label) { this.label = name; ui.setNowPlaying(name); }
    ui.setNowLevel(this.started ? (this.levelPeak || 0) : 0);
  }

  // a language change re-prints the "now playing" line in the new tongue
  refreshLabel() {
    this.label = '';
    this.pushLabel();
  }

  labelNow() {
    return this.theme ? t(THEMES[this.theme].key) : t('music.silent');
  }

  snapshot() {
    const a = this.started ? audioCtx() : null;
    return {
      theme: this.theme,
      label: this.labelNow(),
      raw: this.raw,
      fade: +this.fade.toFixed(2),
      started: this.started,
      state: a ? a.state : 'none',
      level: +musicLevel().toFixed(4),
      voiced: this.sessions.map((s) => s.id),
      now: this.sessions.length ? +audioCtx().currentTime.toFixed(2) : 0,
      gains: this.sessions.map((s) => ({ id: s.id, gain: +s.fade.gain.value.toFixed(4), target: s.theme.out, window: s.fadeWindow || null, notes: s.notes, age: +s.age.toFixed(2), level: +s.level().toFixed(4) })),
      switches: this.switches.slice(-6),
      ticks: this.ticks || 0,
      focused: !document.hidden,
    };
  }
}
