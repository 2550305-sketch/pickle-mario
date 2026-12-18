// A few small sounds made on the spot: the wet thud of a spell meeting a body,
// the heavier one of a body going down, the keeper's own grunt, a bolt loosed.
// Nothing is loaded; every sound is a short envelope over an oscillator or noise.
// They all go out through the effects bus of the shared audio graph (audio.js),
// so the settings card's sound slider and mute reach them as well as the score.
import { audioCtx, unlockAudio as unlock, sfxDest, noiseBuffer, setMuted as muteBus } from './audio.js';

export { unlock as unlockAudio };
export const setMuted = muteBus;

function ac() {
  return audioCtx();
}

function env(node, gain, attack, decay) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  node.connect(g);
  g.connect(sfxDest());
  node.start(t);
  node.stop(t + attack + decay + 0.02);
}

function noise(hz, q, gain, attack, decay) {
  const a = ac();
  const buf = noiseBuffer();
  if (!a || !buf) return;
  const src = a.createBufferSource();
  src.buffer = buf;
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
    try {
      noise(900, 1.2, 0.22 * power, 0.004, 0.16);
      tone(150, 54, 0.30 * power, 0.004, 0.20);
    } catch (e) { /* ignore */ }
  },
  kill() {
    try {
      noise(420, 0.8, 0.26, 0.006, 0.3);
      tone(96, 32, 0.42, 0.006, 0.42);
      tone(196, 84, 0.16, 0.01, 0.24, 'triangle');
    } catch (e) { /* ignore */ }
  },
  hurt() {
    try {
      tone(220, 70, 0.26, 0.006, 0.28, 'sawtooth');
      noise(300, 0.6, 0.16, 0.005, 0.2);
    } catch (e) { /* ignore */ }
  },
  shot() {
    try { noise(1800, 2.2, 0.10, 0.003, 0.12); tone(520, 220, 0.05, 0.003, 0.09, 'triangle'); } catch (e) { /* ignore */ }
  },
  alert() {
    try { tone(330, 262, 0.10, 0.02, 0.22, 'triangle'); } catch (e) { /* ignore */ }
  },
  // wood catching: dry snaps over a low breath of flame
  crackle(power = 1) {
    try {
      noise(2400 + Math.random() * 2200, 3.6, 0.075 * power, 0.002, 0.045 + Math.random() * 0.05);
      if (Math.random() < 0.55) noise(4300 + Math.random() * 1800, 5.5, 0.045 * power, 0.001, 0.03);
      noise(700 + Math.random() * 300, 0.7, 0.035 * power, 0.012, 0.16);
    } catch (e) { /* ignore */ }
  },
  // a clean two-note bell: a lesson learned, a gate passed, an oath sealed
  chime(power = 1) {
    try {
      tone(660, 990, 0.10 * power, 0.008, 0.34, 'triangle');
      setTimeout(() => { try { tone(990, 1320, 0.07 * power, 0.008, 0.42, 'sine'); } catch (e) { /* ignore */ } }, 90);
    } catch (e) { /* ignore */ }
  },
  // the draught of the grove: a rising wash of air with a low swell under it
  wind(power = 1) {
    try {
      noise(420, 0.7, 0.10 * power, 0.22, 0.95);
      noise(1350, 1.4, 0.055 * power, 0.30, 1.10);
      tone(112, 196, 0.055 * power, 0.26, 1.15, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // spores shaking off a spell: a dry, glittering little rustle
  spore(power = 1) {
    try {
      noise(5200 + Math.random() * 1800, 5.5, 0.05 * power, 0.004, 0.16);
      noise(2600, 3.0, 0.035 * power, 0.006, 0.26);
      tone(1480, 2200, 0.018 * power, 0.006, 0.22, 'sine');
    } catch (e) { /* ignore */ }
  },
  // stone letting go above the trail: a few dry cracks, then a low grind
  rockCrack(power = 1) {
    try {
      noise(1600 + Math.random() * 900, 2.4, 0.16 * power, 0.002, 0.07);
      noise(820 + Math.random() * 300, 1.4, 0.13 * power, 0.004, 0.12);
      tone(150, 78, 0.15 * power, 0.004, 0.16, 'triangle');
      if (Math.random() < 0.7) noise(2600 + Math.random() * 1200, 3.0, 0.08 * power, 0.002, 0.05);
    } catch (e) { /* ignore */ }
  },
  // the scree breaking loose: a heavy rumble rolling down the slope
  rockfall(power = 1) {
    try {
      noise(120, 0.7, 0.30 * power, 0.06, 1.15);
      noise(340, 0.9, 0.16 * power, 0.05, 0.85);
      tone(62, 30, 0.32 * power, 0.06, 1.05, 'sine');
      tone(94, 44, 0.14 * power, 0.08, 0.75, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // a stone striking the ground: a dull knock with grit
  rockBounce(power = 1) {
    try {
      noise(520, 1.1, 0.12 * power, 0.003, 0.12);
      tone(110, 52, 0.20 * power, 0.004, 0.16, 'sine');
    } catch (e) { /* ignore */ }
  },
  // the dunes: a dry breath of grit before the storm (warning) and the long
  // howl of it while it blows
  sandWarn(power = 1) {
    try {
      noise(260, 0.6, 0.10 * power, 0.40, 1.30);
      noise(1100, 1.1, 0.05 * power, 0.50, 1.45);
      tone(84, 132, 0.05 * power, 0.45, 1.35, 'triangle');
    } catch (e) { /* ignore */ }
  },
  sandGust(power = 1) {
    try {
      noise(190 + Math.random() * 90, 0.55, 0.16 * power, 0.26, 1.15);
      noise(720 + Math.random() * 280, 0.9, 0.075 * power, 0.30, 1.20);
      noise(2100, 1.6, 0.035 * power, 0.22, 0.95);
      tone(72, 58, 0.07 * power, 0.30, 1.25, 'sine');
    } catch (e) { /* ignore */ }
  },
  // a sun crystal broken out of the rock: a warm glassy clink with a gold ring
  sunMine(how = 'hand') {
    try {
      const g = how === 'hand' ? 1 : 0.8;
      noise(1700 + Math.random() * 400, 2.6, 0.13 * g, 0.002, 0.07);
      tone(240, 104, 0.15 * g, 0.003, 0.13, 'triangle');
      tone(1046, 1568, 0.09 * g, 0.006, 0.38, 'triangle');
      setTimeout(() => { try { tone(1318, 1760, 0.06 * g, 0.006, 0.46, 'sine'); } catch (e) { /* ignore */ } }, 70);
      noise(5200, 4.5, 0.045 * g, 0.003, 0.18);
    } catch (e) { /* ignore */ }
  },
  // a pick into ore: stone ring, a metallic clink on iron, a clear chime on crystal
  mine(kind = 'iron', how = 'hand') {    try {
      const g = how === 'hand' ? 1 : 0.8;
      noise(1350 + Math.random() * 400, 2.6, 0.14 * g, 0.002, 0.07);
      tone(210, 92, 0.16 * g, 0.003, 0.13, 'triangle');
      if (kind === 'frost') {
        tone(1320, 1760, 0.10 * g, 0.006, 0.42, 'sine');
        setTimeout(() => { try { tone(1980, 2340, 0.06 * g, 0.006, 0.46, 'sine'); } catch (e) { /* ignore */ } }, 70);
        noise(4200, 4.0, 0.05 * g, 0.003, 0.16);
      } else {
        tone(760, 520, 0.09 * g, 0.003, 0.16, 'triangle');
        noise(900, 1.8, 0.09 * g, 0.002, 0.10);
      }
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- gathering
  // an axe or a spell into standing wood: a hollow knock, then the grain giving
  chopWood(how = 'hand') {
    try {
      const g = how === 'hand' ? 1 : 0.82;
      noise(300 + Math.random() * 140, 1.5, 0.16 * g, 0.002, 0.10);
      tone(196, 92, 0.17 * g, 0.003, 0.14, 'triangle');
      noise(1600 + Math.random() * 700, 3.2, 0.06 * g, 0.003, 0.20);
      setTimeout(() => {
        try {
          noise(900 + Math.random() * 400, 2.0, 0.07 * g, 0.004, 0.24);
          tone(128, 74, 0.09 * g, 0.01, 0.32, 'sine');
        } catch (e) { /* ignore */ }
      }, 70 + Math.random() * 40);
    } catch (e) { /* ignore */ }
  },
  // a hammer on the quarry face: stone rings and grit runs down
  breakStone(how = 'hand') {
    try {
      const g = how === 'hand' ? 1 : 0.82;
      noise(1250 + Math.random() * 600, 2.2, 0.15 * g, 0.002, 0.06);
      noise(540 + Math.random() * 220, 1.2, 0.13 * g, 0.003, 0.13);
      tone(158, 74, 0.18 * g, 0.003, 0.16, 'triangle');
      noise(2600 + Math.random() * 900, 3.4, 0.055 * g, 0.004, 0.18);
      setTimeout(() => { try { noise(820, 1.0, 0.05 * g, 0.01, 0.30); } catch (e) { /* ignore */ } }, 90);
    } catch (e) { /* ignore */ }
  },
  // an ether crystal given up by the rock: a glassy ring blooming into a chord
  etherCrystal(how = 'hand') {
    try {
      const g = how === 'hand' ? 1 : 0.86;
      noise(2400 + Math.random() * 700, 3.4, 0.10 * g, 0.002, 0.06);
      tone(330, 168, 0.11 * g, 0.003, 0.13, 'triangle');
      tone(880, 1318, 0.070 * g, 0.02, 0.68, 'sine');
      setTimeout(() => { try { tone(1318, 1760, 0.048 * g, 0.014, 0.62, 'sine'); } catch (e) { /* ignore */ } }, 120);
      setTimeout(() => { try { tone(1760, 2349, 0.030 * g, 0.018, 0.70, 'sine'); } catch (e) { /* ignore */ } }, 260);
      noise(6000, 4.6, 0.032 * g, 0.003, 0.20);
    } catch (e) { /* ignore */ }
  },
  // a boot on wet cavern stone: a scuff with grit, and a low body under it
  step(power = 1, depth = 0) {
    try {
      const g = 0.55 + 0.45 * power;
      noise(880 + Math.random() * 420, 1.1, 0.085 * g, 0.003, 0.10);
      noise(300 + Math.random() * 120, 0.7, 0.05 * g, 0.004, 0.14);
      tone(120, 62, 0.10 * g, 0.004, 0.12, 'sine');
      if (Math.random() < 0.4 + depth * 0.3) noise(4200 + Math.random() * 1600, 5.0, 0.018 * g, 0.002, 0.05);
    } catch (e) { /* ignore */ }
  },
  // water finding its way down the rock: one drop, far off, and its answer
  drip(depth = 0) {
    try {
      const g = 0.5 + 0.5 * Math.min(1, depth);
      tone(1500 + Math.random() * 700, 760, 0.030 * g, 0.004, 0.22, 'sine');
      setTimeout(() => {
        try { tone(1180 + Math.random() * 420, 620, 0.016 * g, 0.004, 0.30, 'sine'); } catch (e) { /* ignore */ }
      }, 90 + Math.random() * 160);
      noise(5200, 6.0, 0.010 * g, 0.002, 0.08);
    } catch (e) { /* ignore */ }
  },
  // passing through the throat of the cave: the rock swallows the air
  caveIn(power = 1) {
    try {
      noise(180 + Math.random() * 60, 0.6, 0.20 * power, 0.18, 1.25);
      noise(560, 0.9, 0.08 * power, 0.22, 1.05);
      tone(72, 38, 0.20 * power, 0.20, 1.35, 'sine');
      tone(140, 88, 0.06 * power, 0.26, 1.10, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // a glowing crystal broken from the wall: a cool glassy ring that hangs in the air
  caveCrystal(how = 'hand') {
    try {
      const g = how === 'hand' ? 1 : 0.85;
      noise(2100 + Math.random() * 500, 3.0, 0.11 * g, 0.002, 0.06);
      tone(320, 150, 0.12 * g, 0.003, 0.12, 'triangle');
      tone(1174, 1568, 0.075 * g, 0.008, 0.55, 'sine');
      setTimeout(() => { try { tone(1568, 2093, 0.05 * g, 0.01, 0.62, 'sine'); } catch (e) { /* ignore */ } }, 130);
      setTimeout(() => { try { tone(2349, 2637, 0.028 * g, 0.012, 0.70, 'sine'); } catch (e) { /* ignore */ } }, 280);
      noise(6200, 5.0, 0.035 * g, 0.003, 0.20);
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- the bow
  // the bow comes off the shoulder: a creak of oiled wood and a light ring
  bowReady() {
    try {
      noise(760, 2.4, 0.05, 0.006, 0.10);
      tone(392, 523, 0.05, 0.01, 0.24, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // the string drawn past the ear
  bowDraw(power = 1) {
    try {
      noise(1400 + Math.random() * 600, 4.0, 0.030 * power, 0.02, 0.22);
      tone(196, 246, 0.020 * power, 0.05, 0.30, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // loosed: the string snaps and the shaft hisses away
  bowShot() {
    try {
      noise(2600, 1.6, 0.13, 0.002, 0.09);
      tone(880, 300, 0.06, 0.002, 0.12, 'triangle');
      noise(1200, 2.2, 0.05, 0.01, 0.28);
    } catch (e) { /* ignore */ }
  },
  // the arrow takes wood, stone or hide: a flat knock with a little body
  arrowHit(kind = 'wood') {
    try {
      const f = kind === 'stone' ? 1500 : 780;
      noise(f + Math.random() * 400, 2.6, 0.16, 0.002, 0.09);
      tone(kind === 'stone' ? 240 : 150, 70, 0.14, 0.003, 0.13, 'triangle');
    } catch (e) { /* ignore */ }
  },
  // a hidden gem broken open: glass, then a chord of seven notes over it
  relicBreak() {
    try {
      noise(3400 + Math.random() * 1200, 4.5, 0.16, 0.002, 0.08);
      tone(340, 160, 0.14, 0.003, 0.16, 'triangle');
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.5, 0.075, 0.01, 0.9, 'sine'); } catch (e) { /* ignore */ }
      }, 60 + i * 70));
    } catch (e) { /* ignore */ }
  },
  // the beast whose land it was: each has its own throat
  beastCall(kind = 'ent', near = 1) {
    try {
      const g = Math.max(0.15, Math.min(1, near));
      if (kind === 'ent') {
        tone(58, 41, 0.28 * g, 0.16, 1.5, 'sawtooth');
        noise(180, 0.7, 0.10 * g, 0.20, 1.3);
      } else if (kind === 'whale') {
        tone(148, 112, 0.10 * g, 0.35, 2.2, 'sine');
        tone(222, 168, 0.06 * g, 0.40, 2.0, 'sine');
      } else if (kind === 'bird') {
        tone(1240, 1760, 0.06 * g, 0.02, 0.5, 'sine');
        setTimeout(() => { try { tone(1568, 2093, 0.05 * g, 0.02, 0.45, 'sine'); } catch (e) { /* ignore */ } }, 140);
      } else if (kind === 'dragon') {
        tone(96, 52, 0.26 * g, 0.10, 1.4, 'sawtooth');
        noise(420, 0.8, 0.12 * g, 0.14, 1.2);
      } else if (kind === 'crab') {
        noise(260, 0.9, 0.16 * g, 0.06, 0.8);
        tone(84, 60, 0.20 * g, 0.06, 0.9, 'square');
      } else if (kind === 'lizard') {
        noise(3600, 3.0, 0.07 * g, 0.04, 0.5);
        tone(880, 1320, 0.03 * g, 0.03, 0.35, 'sine');
      } else if (kind === 'serpent') {
        tone(196, 98, 0.12 * g, 0.30, 1.7, 'sine');
        noise(700, 1.2, 0.06 * g, 0.25, 1.4);
      }
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- the homestead
  // a building breaking out of the ground: a low swell, a breath of air and
  // an ether arpeggio climbing while the rune circle opens
  buildRise() {
    try {
      noise(420, 0.7, 0.10, 0.16, 0.7);
      noise(1500, 1.4, 0.05, 0.22, 0.85);
      tone(98, 174, 0.14, 0.12, 0.85, 'triangle');
      const notes = [392, 523, 659, 784, 1047];
      notes.forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.5, 0.055, 0.01, 0.5, 'sine'); } catch (e) { /* ignore */ }
      }, 120 + i * 150));
    } catch (e) { /* ignore */ }
  },
  // one stage settling into place (plinth, walls, roof)
  buildTick(stage = 0) {
    try {
      const n = 440 + stage * 110;
      tone(n, n * 1.5, 0.07, 0.008, 0.34, 'triangle');
      noise(900 + stage * 220, 1.6, 0.07, 0.003, 0.12);
      tone(120, 60, 0.09, 0.004, 0.16, 'sine');
    } catch (e) { /* ignore */ }
  },
  // the last stone set: a chord of gold and a soft thump of the ground
  buildDone() {
    try {
      tone(86, 46, 0.26, 0.006, 0.38, 'sine');
      noise(640, 1.0, 0.10, 0.004, 0.2);
      const chord = [392, 523, 659, 784];
      chord.forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.5, 0.08, 0.008, 0.9, 'sine'); } catch (e) { /* ignore */ }
      }, 30 + i * 55));
      setTimeout(() => { try { tone(1047, 1568, 0.05, 0.01, 1.0, 'sine'); } catch (e) { /* ignore */ } }, 300);
    } catch (e) { /* ignore */ }
  },
  // a hammer on the anvil at the bench or the forge
  stationMake() {
    try {
      noise(1900 + Math.random() * 500, 2.8, 0.12, 0.002, 0.05);
      tone(980, 560, 0.10, 0.003, 0.14, 'triangle');
      tone(1560, 1820, 0.055, 0.006, 0.42, 'sine');
      noise(700, 1.2, 0.08, 0.003, 0.12);
    } catch (e) { /* ignore */ }
  },
  // the watchtower's light bolt
  towerShot() {
    try {
      tone(1680, 520, 0.075, 0.004, 0.2, 'triangle');
      noise(2800, 3.0, 0.06, 0.002, 0.1);
      tone(420, 210, 0.06, 0.004, 0.18, 'sine');
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- 지령
  // each order has its own short call: a horn for the charge, a bell for the
  // wall, a bright ping for the mark, a falling breath for the fall-back and a
  // rising arpeggio for the casters
  command(id = 'free') {
    try {
      if (id === 'assault') {
        tone(196, 294, 0.15, 0.02, 0.34, 'sawtooth');
        tone(98, 147, 0.20, 0.03, 0.42, 'triangle');
        noise(900, 1.1, 0.10, 0.04, 0.30);
        setTimeout(() => { try { tone(392, 523, 0.085, 0.02, 0.28, 'triangle'); } catch (e) { /* ignore */ } }, 70);
      } else if (id === 'bulwark') {
        tone(523, 523, 0.10, 0.01, 0.55, 'triangle');
        tone(784, 784, 0.055, 0.01, 0.62, 'sine');
        noise(420, 0.7, 0.055, 0.02, 0.40);
      } else if (id === 'focus') {
        tone(1318, 1760, 0.07, 0.004, 0.34, 'sine');
        setTimeout(() => { try { tone(1760, 2093, 0.042, 0.004, 0.30, 'sine'); } catch (e) { /* ignore */ } }, 60);
      } else if (id === 'retreat') {
        tone(523, 349, 0.09, 0.02, 0.42, 'triangle');
        tone(349, 233, 0.07, 0.03, 0.50, 'sine');
        noise(700, 1.0, 0.04, 0.05, 0.34);
      } else if (id === 'support') {
        [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => {
          try { tone(n, n * 1.5, 0.055, 0.006, 0.42, 'sine'); } catch (e) { /* ignore */ }
        }, i * 55));
      } else {
        tone(392, 523, 0.045, 0.01, 0.22, 'triangle');
      }
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- the life of the road
  castLine() {
    try {
      noise(1700, 1.6, 0.07, 0.001, 0.10);
      setTimeout(() => {
        try {
          tone(520, 220, 0.07, 0.003, 0.16, 'sine');
          noise(900, 1.2, 0.05, 0.004, 0.16);
        } catch (e) { /* ignore */ }
      }, 240);
    } catch (e) { /* ignore */ }
  },
  bite() {
    try {
      tone(880, 1320, 0.12, 0.004, 0.16, 'triangle');
      setTimeout(() => { try { tone(1174, 1568, 0.10, 0.004, 0.20, 'triangle'); } catch (e) { /* ignore */ } }, 80);
      noise(1500, 1.4, 0.10, 0.002, 0.12);
    } catch (e) { /* ignore */ }
  },
  reel() {
    try {
      for (let i = 0; i < 4; i++) setTimeout(() => { try { noise(2400, 2.4, 0.06, 0.001, 0.03); } catch (e) { /* ignore */ } }, i * 45);
      tone(330, 520, 0.05, 0.01, 0.22, 'triangle');
    } catch (e) { /* ignore */ }
  },
  catchFish() {
    try {
      noise(1100, 1.1, 0.12, 0.003, 0.22);
      [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.25, 0.085, 0.006, 0.36, 'triangle'); } catch (e) { /* ignore */ }
      }, i * 55));
    } catch (e) { /* ignore */ }
  },
  miss() {
    try {
      tone(440, 160, 0.09, 0.008, 0.34, 'triangle');
      noise(800, 1.0, 0.07, 0.004, 0.20);
    } catch (e) { /* ignore */ }
  },
  cookDone() {
    try {
      noise(520, 0.8, 0.08, 0.06, 0.34);
      noise(1400, 2.2, 0.035, 0.02, 0.14);
      tone(392, 523, 0.085, 0.02, 0.32, 'triangle');
      setTimeout(() => { try { tone(523, 659, 0.06, 0.02, 0.34, 'sine'); } catch (e) { /* ignore */ } }, 90);
    } catch (e) { /* ignore */ }
  },
  eat() {
    try {
      noise(1400 + Math.random() * 500, 2.0, 0.07, 0.004, 0.08);
      setTimeout(() => { try { noise(1200, 1.8, 0.06, 0.004, 0.08); } catch (e) { /* ignore */ } }, 110);
      tone(196, 262, 0.06, 0.03, 0.28, 'sine');
    } catch (e) { /* ignore */ }
  },
  pick(kind = 'herb') {
    try {
      if (kind === 'mushroom') tone(660, 880, 0.05, 0.006, 0.22, 'sine');
      else if (kind === 'cabbage') noise(900, 1.3, 0.08, 0.004, 0.12);
      else noise(1900, 2.4, 0.06, 0.002, 0.10);
      noise(700, 1.0, 0.035, 0.01, 0.14);
    } catch (e) { /* ignore */ }
  },
  researchUnlock() {
    try {
      [523, 659, 784, 1047, 1318].forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.3, 0.075, 0.006, 0.46, i % 2 ? 'sine' : 'triangle'); } catch (e) { /* ignore */ }
      }, i * 60));
      noise(300, 0.7, 0.06, 0.04, 0.36);
    } catch (e) { /* ignore */ }
  },
  // ---------------------------------------------------------------- M6 보스
  // the warning horn before a guardian wakes, a deep growl by its element
  bossWarn() {
    try {
      tone(98, 74, 0.22, 0.05, 0.85, 'sawtooth');
      tone(147, 110, 0.11, 0.08, 0.95, 'triangle');
      noise(240, 0.6, 0.12, 0.08, 0.8);
    } catch (e) { /* ignore */ }
  },
  bossRoar(kind = 'frost') {
    try {
      const base = kind === 'final' ? 46 : kind === 'ash' ? 62 : kind === 'sand' ? 74 : kind === 'mid' ? 80 : 88;
      tone(base, base * 0.55, 0.28, 0.06, 1.25, 'sawtooth');
      tone(base * 1.5, base * 0.8, 0.12, 0.09, 1.1, 'triangle');
      noise(kind === 'frost' ? 1600 : 420, 0.9, 0.14, 0.05, 0.9);
      setTimeout(() => { try { tone(base * 0.8, base * 0.42, 0.16, 0.08, 1.2, 'sawtooth'); } catch (e) { /* ignore */ } }, 180);
    } catch (e) { /* ignore */ }
  },
  bossCast(kind = 'cast') {
    try {
      if (kind === 'bolt') { noise(1900, 1.8, 0.09, 0.002, 0.16); tone(720, 340, 0.07, 0.004, 0.2, 'triangle'); }
      else if (kind === 'charge') { tone(140, 420, 0.12, 0.12, 0.3, 'sawtooth'); noise(600, 0.8, 0.08, 0.1, 0.3); }
      else if (kind === 'storm') { noise(700, 0.7, 0.14, 0.02, 0.5); tone(196, 392, 0.12, 0.02, 0.42, 'sawtooth'); }
      else if (kind === 'lance') { noise(2200, 2.2, 0.12, 0.001, 0.22); tone(880, 1760, 0.1, 0.004, 0.3, 'sawtooth'); }
      else { tone(260, 130, 0.09, 0.03, 0.35, 'triangle'); noise(800, 1.1, 0.05, 0.02, 0.25); }
    } catch (e) { /* ignore */ }
  },
  bossSlam(power = 1) {
    try {
      tone(84, 34, 0.34 * power, 0.004, 0.42, 'sine');
      noise(260, 0.6, 0.24 * power, 0.004, 0.38);
      noise(1100, 1.0, 0.09 * power, 0.002, 0.16);
    } catch (e) { /* ignore */ }
  },
  bossPhase() {
    try {
      [110, 147, 220, 294].forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.5, 0.14, 0.08, 0.9, i % 2 ? 'sawtooth' : 'triangle'); } catch (e) { /* ignore */ }
      }, i * 90));
      noise(180, 0.5, 0.2, 0.1, 1.1);
      setTimeout(() => { try { tone(392, 784, 0.1, 0.04, 0.8, 'sine'); } catch (e) { /* ignore */ } }, 420);
    } catch (e) { /* ignore */ }
  },
  bossDeath() {
    try {
      tone(196, 49, 0.3, 0.05, 1.4, 'sawtooth');
      tone(392, 98, 0.14, 0.08, 1.2, 'triangle');
      noise(200, 0.5, 0.26, 0.05, 1.3);
      [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.25, 0.085, 0.02, 0.7, 'sine'); } catch (e) { /* ignore */ }
      }, 520 + i * 110));
    } catch (e) { /* ignore */ }
  },
  bossBreak() {
    try {
      noise(2600, 1.4, 0.14, 0.002, 0.28);
      noise(900, 1.0, 0.12, 0.004, 0.34);
      tone(1320, 330, 0.09, 0.004, 0.4, 'triangle');
    } catch (e) { /* ignore */ }
  },
  skillUnlock() {
    try {
      [392, 523, 659, 784, 1047, 1318].forEach((n, i) => setTimeout(() => {
        try { tone(n, n * 1.5, 0.095, 0.006, 0.62, i % 2 ? 'sine' : 'triangle'); } catch (e) { /* ignore */ }
      }, i * 70));
      noise(320, 0.6, 0.08, 0.05, 0.5);
    } catch (e) { /* ignore */ }
  },
  platePulse(kind = 'fire') {
    try {
      if (kind === 'frost') { tone(1320, 880, 0.035, 0.06, 0.34, 'sine'); noise(2400, 2.2, 0.025, 0.08, 0.3); }
      else { tone(160, 110, 0.05, 0.1, 0.36, 'triangle'); noise(520, 0.9, 0.04, 0.1, 0.32); }
    } catch (e) { /* ignore */ }
  },
};
