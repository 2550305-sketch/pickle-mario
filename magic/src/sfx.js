// A few small sounds made on the spot: the wet thud of a spell meeting a body,
// the heavier one of a body going down, the keeper's own grunt, a bolt loosed.
// Nothing is loaded; every sound is a short envelope over an oscillator or noise.
let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const n = Math.floor(ctx.sampleRate * 0.4);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
  return ctx;
}

// the browser wants a gesture before it will let sound out
export function unlockAudio() {
  const a = ac();
  if (a && a.state === 'suspended') a.resume().catch(() => {});
}
export function setMuted(m) { muted = !!m; }

function env(node, gain, attack, decay) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  node.connect(g);
  g.connect(master);
  node.start(t);
  node.stop(t + attack + decay + 0.02);
}

function noise(hz, q, gain, attack, decay) {
  const a = ac();
  if (!a || !noiseBuf) return;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = hz;
  bp.Q.value = q;
  src.connect(bp);
  env(bp, gain, attack, decay);
}

function tone(hz, hz2, gain, attack, decay, type = 'sine') {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, hz2), a.currentTime + attack + decay);
  env(o, gain, attack, decay);
}

export const sfx = {
  hit(power = 1) {
    if (muted) return;
    try {
      noise(900, 1.2, 0.22 * power, 0.004, 0.16);
      tone(150, 54, 0.30 * power, 0.004, 0.20);
    } catch (e) { /* ignore */ }
  },
  kill() {
    if (muted) return;
    try {
      noise(420, 0.8, 0.26, 0.006, 0.3);
      tone(96, 32, 0.42, 0.006, 0.42);
      tone(196, 84, 0.16, 0.01, 0.24, 'triangle');
    } catch (e) { /* ignore */ }
  },
  hurt() {
    if (muted) return;
    try {
      tone(220, 70, 0.26, 0.006, 0.28, 'sawtooth');
      noise(300, 0.6, 0.16, 0.005, 0.2);
    } catch (e) { /* ignore */ }
  },
  shot() {
    if (muted) return;
    try { noise(1800, 2.2, 0.10, 0.003, 0.12); tone(520, 220, 0.05, 0.003, 0.09, 'triangle'); } catch (e) { /* ignore */ }
  },
  alert() {
    if (muted) return;
    try { tone(330, 262, 0.10, 0.02, 0.22, 'triangle'); } catch (e) { /* ignore */ }
  },
  // a clean two-note bell: a lesson learned, a gate passed, an oath sealed
  chime(power = 1) {
    if (muted) return;
    try {
      tone(660, 990, 0.10 * power, 0.008, 0.34, 'triangle');
      setTimeout(() => { try { tone(990, 1320, 0.07 * power, 0.008, 0.42, 'sine'); } catch (e) { /* ignore */ } }, 90);
    } catch (e) { /* ignore */ }
  },
};
