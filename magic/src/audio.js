// One audio graph for the whole valley. The spell sounds and the score share a
// single AudioContext, so there is one clock, one fader per bus (effects / music)
// and one room they both stand in. Nothing is loaded: the room is made from an
// impulse built here, and the instruments live in bgm.js.

let ctx = null;
let master = null;
let sfxGain = null;
let musicGain = null;
let roomIn = null;       // the music's send into the room
let caveIn = null;       // the effects' send into the cavern's long tail
let caveOut = null;
let caveLevel = 0;       // 0 outside, 1 deep under the rock
let analyser = null;     // a meter on the music bus, never heard
let noise = null;
let dead = false;
let duck = 1;            // cutscene / pause / hidden tab attenuation
const vol = { bgm: 0.7, sfx: 0.85, muted: false };

export function audioReady() { return !!ctx; }

// the graph is built the first time anything needs it (a gesture, in practice)
export function audioCtx() {
  if (ctx || dead) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { dead = true; return null; }
    ctx = new AC({ latencyHint: 'playback' });

    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.connect(master);

    musicGain = ctx.createGain();
    musicGain.connect(master);

    // the meter hangs off the music bus and ends in a silent fader, so the
    // analyser is always pulled through the graph even when nobody hears it
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    const sink = ctx.createGain();
    sink.gain.value = 0;
    musicGain.connect(analyser);
    analyser.connect(sink);
    sink.connect(ctx.destination);

    // the room: a short pre-delay into a soft dark tail
    roomIn = ctx.createGain();
    roomIn.gain.value = 1;
    const pre = ctx.createDelay(0.12);
    pre.delayTime.value = 0.019;
    const room = ctx.createConvolver();
    room.buffer = impulse(2.3, 2.6);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3400;
    tone.Q.value = 0.4;
    roomIn.connect(pre);
    pre.connect(room);
    room.connect(tone);
    tone.connect(musicGain);

    // the cavern: the effects bus taps into a much longer, darker tail plus two
    // discrete slap-backs off the far walls, so a footstep comes back to you
    caveIn = ctx.createGain();
    caveIn.gain.value = caveLevel * 0.95;
    sfxGain.connect(caveIn);
    const cPre = ctx.createDelay(0.2);
    cPre.delayTime.value = 0.036;
    const caveRoom = ctx.createConvolver();
    caveRoom.buffer = impulse(4.6, 1.55);
    const caveTone = ctx.createBiquadFilter();
    caveTone.type = 'lowpass';
    caveTone.frequency.value = 2300;
    caveTone.Q.value = 0.5;
    const cOut = ctx.createGain();
    cOut.gain.value = 0.85;
    caveIn.connect(cPre);
    cPre.connect(caveRoom);
    caveRoom.connect(caveTone);
    caveTone.connect(cOut);
    // two slap-backs: the near wall and the far one, each fed back once more
    for (const [delay, fb, cut] of [[0.42, 0.30, 1800], [0.63, 0.20, 1200]]) {
      const d = ctx.createDelay(1.5);
      d.delayTime.value = delay;
      const f = ctx.createGain();
      f.gain.value = fb;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cut;
      caveIn.connect(d);
      d.connect(lp);
      lp.connect(cOut);
      lp.connect(f);
      f.connect(d);
    }
    cOut.connect(master);
    caveOut = cOut;

    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    applyVolumes();
  } catch (e) {
    dead = true;
    ctx = null;
  }
  return ctx;
}

// a hall made of noise: the first 40 ms are the walls, the rest is the tail
function impulse(seconds, decay) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const env = Math.pow(1 - t, decay);
      // early reflections are sparser and the tail is dense
      const sp = i < n * 0.03 ? (Math.random() < 0.35 ? 1 : 0.25) : 1;
      d[i] = (Math.random() * 2 - 1) * env * sp;
    }
  }
  return buf;
}

// the browser wants a gesture before it will let sound out
export function unlockAudio() {
  const a = audioCtx();
  if (!a) return null;
  if (a.state === 'suspended' || a.state === 'interrupted') a.resume().catch(() => {});
  return a;
}

// a silent terminal: a node that is heard by nobody but still pulled through the
// graph, so meters hung off a branch of their own keep reading
let sinkNode = null;
export function silentSink() {
  if (!ctx) return null;
  if (!sinkNode) {
    sinkNode = ctx.createGain();
    sinkNode.gain.value = 0;
    sinkNode.connect(ctx.destination);
  }
  return sinkNode;
}

export function sfxDest() { return sfxGain; }
export function musicDest() { return musicGain; }
export function roomDest() { return roomIn; }
export function caveDest() { return caveIn; }
export function noiseBuffer() { return noise; }

// the cavern's echo: 0 = open air, 1 = deep under the rock. Ramped, not switched.
export function setCaveEcho(v, tau = 0.8) {
  caveLevel = Math.max(0, Math.min(1, Number(v) || 0));
  if (!ctx || !caveIn) return caveLevel;
  caveIn.gain.setTargetAtTime(caveLevel * 0.95, ctx.currentTime, tau);
  return caveLevel;
}

export function caveEcho() {
  return {
    level: +caveLevel.toFixed(3),
    gain: caveIn ? +caveIn.gain.value.toFixed(4) : 0,
    out: caveOut ? +caveOut.gain.value.toFixed(3) : 0,
  };
}

export function applyVolumes(tau = 0.05) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const open = vol.muted ? 0 : 1;
  // the spell sounds used to sit at 0.5 on the master; keep that loudness at 100%
  sfxGain.gain.setTargetAtTime(0.55 * vol.sfx * open, t, tau);
  musicGain.gain.setTargetAtTime(0.8 * vol.bgm * open * duck, t, tau);
}

export function volumes() {
  return { bgm: vol.bgm, sfx: vol.sfx, muted: vol.muted, duck };
}

export function setBgmVolume(v) {
  vol.bgm = Math.max(0, Math.min(1, Number(v) || 0));
  applyVolumes();
  return vol.bgm;
}

export function setSfxVolume(v) {
  vol.sfx = Math.max(0, Math.min(1, Number(v) || 0));
  applyVolumes();
  return vol.sfx;
}

export function setMuted(m) {
  vol.muted = !!m;
  applyVolumes();
  return vol.muted;
}

// cutscenes, the settings card and a hidden tab pull the music back rather than
// cutting it, so a scene can breathe under a caption
export function setDuck(v) {
  const next = Math.max(0, Math.min(1, v));
  if (Math.abs(next - duck) < 0.001) return duck;
  duck = next;
  // a scene pulls the score back gently rather than cutting it
  applyVolumes(0.32);
  return duck;
}

// measured level of the music bus (0..1) — the only way to see sound from code
let meterBuf = null;
export function musicLevel() {
  if (!analyser) return 0;
  if (!meterBuf || meterBuf.length !== analyser.fftSize) meterBuf = new Float32Array(analyser.fftSize);
  const buf = meterBuf;
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.min(1, Math.sqrt(sum / buf.length) * 6.5);
}

export function audioState() {
  return {
    state: ctx ? ctx.state : 'none',
    sampleRate: ctx ? ctx.sampleRate : 0,
    bgm: +vol.bgm.toFixed(3), sfx: +vol.sfx.toFixed(3), muted: vol.muted,
    duck: +duck.toFixed(3),
    musicGain: musicGain ? +musicGain.gain.value.toFixed(4) : 0,
    sfxGain: sfxGain ? +sfxGain.gain.value.toFixed(4) : 0,
    cave: caveEcho(),
    level: +musicLevel().toFixed(4),
  };
}
