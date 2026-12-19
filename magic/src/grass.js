// Streaming instanced grass: a dense near field of crossed clump cards and a
// coarser far field that takes over past the LOD seam, plus wildflowers.
// The cards are alpha-tested clumps of curved, tapered blades painted at high
// resolution, sunk into the soil so no straight card edge ever meets the ground.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, mulberry32, smoothstep } from './noise.js';
import { biomeWeights, inPalaceMarble } from './world.js';
import { CASCADE_GLSL } from './shadow.js';
import { ATMOS_PARS } from './atmos.js';

// ---------------------------------------------------------------- clump albedo
// One clump: a fan of curved tapered blades, dark and dense at the root, pale and
// sun-bleached at the tips, with a folded edge (light rib on one side, shadow on
// the other) so the blades keep a crease even when the light is flat.
function drawBlade(g, size, rnd, o) {
  const cx = size * 0.5;
  const h = size * (o.hMin + rnd() * (o.hMax - o.hMin));
  const baseX = cx + (rnd() - 0.5) * size * 0.9;
  const lean = ((baseX - cx) / (size * 0.5)) * 1.05 * o.lean + (rnd() - 0.5) * 1.9 * o.lean;
  const tipX = Math.max(size * 0.03, Math.min(size * 0.97, baseX + lean * size * 0.19));
  const bend = lean * size * 0.13;
  const wBase = size * (0.0034 + rnd() * 0.0032) * (o.width || 1);
  const N = 8;
  const left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const mt = 1 - t;
    // quadratic curve from the root to the tip, bending outward then back
    const x = mt * mt * baseX + 2 * mt * t * (baseX + bend * 0.7) + t * t * tipX;
    const y = size - h * t * (1.0 - 0.04 * t);
    const w = Math.max(0.45, wBase * Math.pow(1 - t, 0.72));
    left.push([x - w, y]);
    right.push([x + w, y]);
  }
  const br = o.bright || 1;
  const tipShade = br;
  const grd = g.createLinearGradient(baseX, size, tipX, size - h);
  const r0 = (24 + rnd() * 8) * br, g0 = (34 + rnd() * 10) * br, b0 = (16 + rnd() * 6) * br;
  const r1 = (58 + rnd() * 26) * br, g1 = (90 + rnd() * 30) * br, b1 = (38 + rnd() * 16) * br;
  const r2 = 128 + rnd() * 38, g2 = 162 + rnd() * 36, b2 = 84 + rnd() * 30;
  grd.addColorStop(0.00, `rgb(${r0 | 0},${g0 | 0},${b0 | 0})`);
  grd.addColorStop(0.42, `rgb(${r1 * tipShade | 0},${g1 * tipShade | 0},${b1 * tipShade | 0})`);
  grd.addColorStop(0.86, `rgb(${r2 * tipShade | 0},${g2 * tipShade | 0},${b2 * tipShade | 0})`);
  grd.addColorStop(1.00, `rgb(${r2 * 1.04 * tipShade | 0},${g2 * 1.04 * tipShade | 0},${b2 * 1.02 * tipShade | 0})`);
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i <= N; i++) g.lineTo(left[i][0], left[i][1]);
  for (let i = N; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
  g.closePath();
  g.fill();
  // the fold: a bright rib down one edge and a soft shadow down the other
  if (o.hMin > 0.5) {
    g.strokeStyle = `rgba(238,246,198,${0.13 + rnd() * 0.10})`;
    g.lineWidth = Math.max(0.7, wBase * 0.5);
    g.beginPath();
    g.moveTo(left[0][0] + 0.6, left[0][1]);
    for (let i = 1; i <= N; i++) g.lineTo(left[i][0] + 0.6, left[i][1]);
    g.stroke();
  }
  g.strokeStyle = `rgba(16,24,10,${o.hMin > 0.5 ? 0.22 : 0.30})`;
  g.lineWidth = Math.max(0.7, wBase * 0.45);
  g.beginPath();
  g.moveTo(right[0][0] - 0.5, right[0][1]);
  for (let i = 1; i <= N; i++) g.lineTo(right[i][0] - 0.5, right[i][1]);
  g.stroke();
}

function clumpTexture(size = 1024, seed = 7, density = 1, opts = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  const rnd = mulberry32(seed);
  const bright = opts.bright || 1;
  // a low cushion of short blades, a middle band, then a scatter of tall stalks
  const groups = [
    { n: 0.52, hMin: 0.14, hMax: 0.42, width: 1.30, lean: 0.62, bright: bright * 0.86 },
    { n: 0.36, hMin: 0.36, hMax: 0.70, width: 1.05, lean: 1.00, bright: bright * 1.00 },
    { n: 0.12, hMin: 0.58, hMax: 0.88, width: 0.70, lean: 1.30, bright: bright * 1.10 },
  ];
  const total = Math.round(size * 0.17 * density);
  for (const grp of groups) {
    const count = Math.round(total * grp.n);
    for (let i = 0; i < count; i++) drawBlade(g, size, rnd, grp);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

function flowerTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2, cy = size * 0.40;
  g.clearRect(0, 0, size, size);
  g.strokeStyle = 'rgba(84,122,56,1)';
  g.lineWidth = size * 0.030;
  g.beginPath(); g.moveTo(cx, size); g.quadraticCurveTo(cx - size * 0.03, cy + size * 0.24, cx, cy); g.stroke();
  const petals = 7;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + 0.3;
    const px = cx + Math.cos(a) * size * 0.155;
    const py = cy + Math.sin(a) * size * 0.115;
    const grd = g.createRadialGradient(px, py, 0, px, py, size * 0.145);
    grd.addColorStop(0, 'rgba(255,255,252,1)');
    grd.addColorStop(0.62, 'rgba(247,247,236,1)');
    grd.addColorStop(1, 'rgba(232,238,222,0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(px, py, size * 0.135, size * 0.105, a, 0, Math.PI * 2); g.fill();
  }
  const core = g.createRadialGradient(cx, cy, 0, cx, cy, size * 0.085);
  core.addColorStop(0, 'rgba(255,224,120,1)');
  core.addColorStop(1, 'rgba(226,168,54,1)');
  g.fillStyle = core;
  g.beginPath(); g.arc(cx, cy, size * 0.078, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------ near / far tone calibration
// The near and far fields use different atlases and different root shading. The
// seam between them only reads as a change of detail when both carry the same
// average light, so both are measured here and the far tint is solved from the
// near one instead of being guessed.
function clumpStats(tex) {
  const img = tex.image;
  const W = img.width, H = img.height;
  const d = img.getContext('2d').getImageData(0, 0, W, H).data;
  const rows = new Float32Array(H);
  let lum = 0, wa = 0;
  for (let y = 0; y < H; y++) {
    let rowa = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const a = d[i + 3] / 255;
      if (a <= 0.02) continue;
      lum += ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * a;
      wa += a; rowa += a;
    }
    rows[y] = rowa;
  }
  return { mean: lum / Math.max(1e-6, wa), rows, H };
}

// how much the root-to-tip shading multiplies the atlas, averaged over the card
function rootGradient(stats, baseDark) {
  const { rows, H } = stats;
  let s = 0, w = 0;
  for (let y = 0; y < H; y++) {
    const a = rows[y];
    if (a <= 0) continue;
    const t = 1 - y / (H - 1);                 // uv.y: 0 buried, 1 tip
    s += a * (baseDark + (1.04 - baseDark) * Math.pow(t, 0.65));
    w += a;
  }
  return w > 0 ? s / w : 1;
}

// ------------------------------------------------------------------- geometry
// Crossed cards with three rows so each card can bow back along its own normal,
// and with a skirt of extra depth under the ground line so the base is never a
// straight cut across the meadow.
function cardGeometry(cards = 3, segs = 3) {
  const w = 0.82, yBottom = -0.22, yTop = 1.0;
  const pos = [], uv = [], nor = [], idx = [];
  for (let c = 0; c < cards; c++) {
    const a = (c / cards) * Math.PI + (c === 0 ? 0.08 : c * 0.11);
    const dx = Math.cos(a) * w * 0.5, dz = Math.sin(a) * w * 0.5;
    const nx = Math.sin(a), nz = -Math.cos(a);
    const curveSign = c % 2 === 0 ? 1 : -1;
    const cardW = 0.86 + 0.16 * ((c * 7) % 3);
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = yBottom + (yTop - yBottom) * t;
      // nothing bows below the soil
      const bow = curveSign * 0.12 * Math.max(0, t) * Math.max(0, t);
      const x0 = -dx * cardW, x1 = dx * cardW;
      pos.push(x0, y, -dz * cardW + bow * Math.abs(nx) * 2, x1, y, dz * cardW + bow * Math.abs(nz) * 2);
      uv.push(0, t, 1, t);
      nor.push(nx, 0.55, nz, nx, 0.55, nz);
    }
    for (let i = 0; i < segs; i++) {
      const r0 = base + i * 2, r1 = r0 + 2;
      idx.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const vert = /* glsl */`
  precision highp float;
  attribute vec4 aPos;      // x, y, z, scale
  attribute vec2 aRnd;      // x: mirror / tint seed, y: phase
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vFade;
  varying vec3 vWorld;
  varying float vGust;
  uniform float uTime;
  uniform vec2 uWindDir;
  uniform float uWindStrength;
  uniform vec3 uCamPos;
  uniform vec3 uCharPos;
  uniform float uRadius;
  uniform float uFadeInStart;
  uniform float uFadeInDist;
  uniform float uHeight;
  uniform float uWidth;
  uniform sampler2D tBiome;
  uniform float uBiomeSize;
  uniform float uStyle;      // 0 grass, 1 flower

  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  vec2 rot2(vec2 v, float a){ float c = cos(a), s = sin(a); return mat2(c,-s,s,c) * v; }

  void main(){
    vec2 root = aPos.xz;
    float rnd = aRnd.y;
    float rnd2 = aRnd.x;
    float dist = length(root - uCamPos.xz);

    // coverage: dissolve out at the field rim, and (far field) dissolve in where
    // the near field hands over, so the LOD seam is a soft change of detail
    float fadeIn = uFadeInStart > 0.0 ? smoothstep(uFadeInStart, uFadeInStart + uFadeInDist, dist) : 1.0;
    float fadeOut = 1.0 - smoothstep(uRadius * 0.80, uRadius * 0.995, dist);
    vFade = fadeIn * fadeOut;

    // ---- wind: travelling gust fronts across the meadow plus local flutter
    vec2 wd = uWindDir;
    float t = uTime;
    float wave1 = sin(dot(root, wd) * 0.082 - t * 1.02);
    float wave2 = sin(dot(root, vec2(-wd.y, wd.x)) * 0.043 - t * 0.46 + 1.9);
    float wave3 = sin(dot(root, wd * 2.2 + vec2(0.37, -0.21)) * 0.055 - t * 1.85 + 3.1);
    float wave = wave1 * 0.56 + wave2 * 0.29 + wave3 * 0.15;
    float gust = clamp(wave * 0.5 + 0.5, 0.0, 1.0);
    gust = pow(gust, 1.6);
    vGust = gust;
    float turb = sin(t * (2.4 + rnd * 2.4) + rnd * 6.283 + dot(root, wd) * 0.55) * 0.5 + 0.5;
    float bend = (0.16 + gust * 0.95) * uWindStrength;
    float flutter = (turb - 0.5) * 0.22 * (0.35 + gust);

    vec3 p = position;
    float scale = aPos.w;
    p.x *= (0.90 + rnd2 * 0.30) * scale * uWidth;
    p.z *= (0.90 + rnd2 * 0.30) * scale * uWidth;
    p.y *= (0.72 + rnd * 0.46) * scale * uHeight;
    // patchy growth: whole stretches of the meadow stand shorter or taller
    p.y *= 0.72 + 0.55 * (0.5 + 0.5 * sin(root.x * 0.115 + 1.7) * sin(root.y * 0.096 - 0.6));
    if (uStyle > 0.5) { p.x *= 0.55; p.z *= 0.55; p.y *= 0.85; }
    p.xz = rot2(p.xz, rnd2 * 6.2831);

    vec3 world = vec3(root.x, aPos.y, root.y) + p;

    // bend grows toward the tip; the root stays planted
    float y = clamp(uv.y, 0.0, 1.0);
    float mask = pow(y, 1.45) * (0.62 + 0.38 * rnd2);
    vec2 push = wd * bend + vec2(-wd.y, wd.x) * flutter;
    world.xz += push * mask * 0.34 * uHeight * scale;
    world.y -= mask * mask * 0.22 * length(push) * uHeight * scale;

    // the body pushes the sward aside as it walks through it
    vec2 away = world.xz - uCharPos.xz;
    float dc = length(away);
    float bodyPush = 1.0 - smoothstep(0.10, 1.05, dc);
    world.xz += (away / max(dc, 0.001)) * bodyPush * mask * 0.42;
    world.y -= bodyPush * mask * 0.10;

    vUv = uv;
    vWorld = world;

    // per-clump colour: cool deep green in the shade, dry straw on the crests
    float tint = h21(vec2(root.x * 3.1, root.y * 2.7));
    float tint2 = h21(vec2(root.x * 0.43 + 5.0, root.y * 0.51 - 2.0));
    vec3 low = mix(vec3(0.20, 0.30, 0.12), vec3(0.30, 0.38, 0.15), tint);
    vec3 high = mix(vec3(0.52, 0.62, 0.26), vec3(0.68, 0.70, 0.34), tint2);
    vCol = mix(low, high, y * (0.55 + 0.45 * tint));
    vec3 biome = texture2D(tBiome, root / uBiomeSize + 0.5).rgb;
    // forest: deeper, cooler green. desert: straw and dust
    vCol = mix(vCol, vCol * vec3(0.58, 0.86, 0.66), biome.g * 0.85);
    vCol = mix(vCol, mix(vec3(0.40, 0.36, 0.22), vec3(0.72, 0.65, 0.44), tint), biome.b * 0.8);
    vCol *= mix(0.62, 1.10, y);
    // a touch of variation between neighbours so the sward is not one flat sheet
    vCol *= 0.90 + 0.20 * tint2;
    // broad patches of lusher and drier growth across the meadow
    vCol *= 0.86 + 0.30 * (0.5 + 0.5 * sin(root.x * 0.058 + 0.7) * sin(root.y * 0.047 - 1.2));

    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const frag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vFade;
  varying vec3 vWorld;
  varying float vGust;
  uniform sampler2D uTex;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunStrength;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform float uAmbient;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uCamPos;
  uniform float uBloom;
  uniform sampler2D tBiome;
  uniform float uBiomeSize;
  uniform vec3 uFlashPos;
  uniform vec3 uFlashColor;
  uniform float uFlashPower;
  uniform float uNear;
  uniform float uBaseDark;
  uniform float uTint;

  ${ATMOS_PARS}

  void main(){
    vec4 tex = texture2D(uTex, vUv);
    // far away the texture is minified into its dark, dense base; lowering the
    // cut-off there lets the soft mip edges blend into the sward's average tone
    // instead of keeping only the darkest texels (which turns the distance black)
    float camDist = length(vWorld - uCamPos);
    float thresh = mix(0.34, 0.10, smoothstep(8.0, 34.0, camDist));
    if (tex.a < thresh) discard;
    if (vFade <= 0.01) discard;
    // dissolve the rims of both fields with a stable hash instead of a fog band
    if (vFade < 0.34) {
      float dh = fract(sin(dot(vWorld.xz, vec2(12.9898, 78.233))) * 43758.5453);
      if (dh > vFade / 0.34) discard;
    }

    vec3 albedo = tex.rgb * vCol * uTint;
    vec3 V = normalize(uCamPos - vWorld);
    // the card is a stand-in for a volume of blades: its normal leans toward the
    // eye so grazing angles do not turn the whole sward black
    vec3 N = normalize(vec3(V.x * 0.28, 1.0, V.z * 0.28));
    float sh = acCascadeShadow(vWorld, vec3(0.0, 1.0, 0.0));
    float ndl = max(dot(N, uSunDir), 0.0);
    // thin geometry: wrap the diffuse so the shaded side keeps its colour
    float wrap = (ndl + 0.32) / 1.32;
    vec3 amb = mix(uGroundColor, uSkyColor, 0.62) * uAmbient;
    vec3 col = albedo * (uSunColor * uSunStrength * 0.62 * wrap * mix(0.26, 1.0, sh) + amb);
    // sun through the blade when it stands between the eye and the light
    float trans = pow(clamp(dot(-V, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.4);
    col += albedo * uSunColor * trans * uSunStrength * 0.22 * mix(0.30, 1.0, sh);
    // the gust bands brighten as the blades lean over and catch the sky
    col *= 1.0 + vGust * 0.26 * clamp(vUv.y, 0.0, 1.0);
    // thatch shadow at the root
    col *= mix(uBaseDark, 1.04, pow(clamp(vUv.y, 0.0, 1.0), 0.65));

    // fire light: the sward catches the ember and the blast, blade by blade
    if (uFlashPower > 0.001) {
      float fd = length(vWorld - uFlashPos);
      float att = uFlashPower / (1.0 + fd * fd * 0.16);
      col += albedo * uFlashColor * att * (0.42 + 0.30 * clamp(vUv.y, 0.0, 1.0));
    }

    // the valley's one atmosphere (atmos.js): distance, height, sun in-scatter and
    // the blast that lights the air — the same call the hill behind it makes
    col = atmosphere(col, vWorld);

    gl_FragColor = vec4(col, tex.a);
  }
`;

function makeMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag.replace('void main(){', CASCADE_GLSL + '\n  void main(){'),
    uniforms,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    alphaTest: 0.0,
  });
}

export class GrassField {
  constructor(scene, field, quality, roads, shadowUniforms = null, atmos = null) {
    this.scene = scene;
    this.field = field;
    this.shadowUniforms = shadowUniforms;
    this.atmos = atmos;
    this.roads = roads;
    this.lastX = 1e9;
    this.lastZ = 1e9;
    this.built = false;
    this.applyQuality(quality);
  }

  // --------------------------------------------------------------- build
  applyQuality(quality) {
    this.quality = quality;
    this.disposeMeshes();
    const q = quality;
    const cards = q.grassCards || 3;
    const farCards = q.grassFarCards || 2;

    this.nearTex = clumpTexture(q.grassTex || 1024, 7, 1.0, { bright: 0.98 });
    this.farTex = clumpTexture(q.grassFarTex || 512, 19, 1.05, { bright: 1.12 });

    const nearBaseDark = 0.56, farBaseDark = 0.84;
    // solve the far tint so both layers carry the same average light at the seam
    const nearStats = clumpStats(this.nearTex);
    const farStats = clumpStats(this.farTex);
    const nearMean = nearStats.mean * rootGradient(nearStats, nearBaseDark);
    const farMean = farStats.mean * rootGradient(farStats, farBaseDark);
    const farTint = Math.max(0.55, Math.min(1.42, nearMean / Math.max(1e-4, farMean)));
    this.lodTone = {
      nearMean: +nearMean.toFixed(4), farMean: +farMean.toFixed(4), farTint: +farTint.toFixed(3),
    };

    this.near = this.makeLayer({
      cards, segs: 3, count: q.grass, tex: this.nearTex,
      radius: q.grassNearRadius, fadeInStart: 0, fadeInDist: 0.001,
      height: q.grassNearHeight, width: q.grassNearWidth, style: 0, tint: 1.0, baseDark: nearBaseDark,
    });
    this.far = this.makeLayer({
      cards: farCards, segs: 2, count: q.grassFar, tex: this.farTex,
      radius: q.grassFarRadius, fadeInStart: q.grassNearRadius * 0.68,
      fadeInDist: q.grassNearRadius * 0.30,
      height: q.grassFarHeight, width: q.grassFarWidth, style: 0, tint: farTint, baseDark: farBaseDark,
    });

    // ---- wildflowers
    const fg = new THREE.BufferGeometry();
    const fpos = [-0.09, -0.05, 0, 0.09, -0.05, 0, 0.09, 0.32, 0, -0.09, 0.32, 0];
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    fg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    fg.setIndex([0, 1, 2, 0, 2, 3]);
    this.fGeo = new THREE.InstancedBufferGeometry();
    this.fGeo.index = fg.index;
    this.fGeo.setAttribute('position', fg.getAttribute('position'));
    this.fGeo.setAttribute('uv', fg.getAttribute('uv'));
    this.fGeo.setAttribute('normal', fg.getAttribute('normal'));
    this.fCount = q.flowers;
    this.fArray = new Float32Array(this.fCount * 4);
    this.fRnd = new Float32Array(this.fCount * 2);
    this.fAttr = new THREE.InstancedBufferAttribute(this.fArray, 4);
    this.fAttr.setUsage(THREE.DynamicDrawUsage);
    this.fRndAttr = new THREE.InstancedBufferAttribute(this.fRnd, 2);
    this.fRndAttr.setUsage(THREE.DynamicDrawUsage);
    this.fGeo.setAttribute('aPos', this.fAttr);
    this.fGeo.setAttribute('aRnd', this.fRndAttr);
    this.fGeo.instanceCount = 0;
    this.fUniforms = this.makeUniforms(q, flowerTexture(128), q.grassNearRadius, 0, 0.001, 0.30, 1.0, 1, 1.0, 0.72);
    this.fMesh = new THREE.Mesh(this.fGeo, makeMaterial(this.fUniforms));
    this.fMesh.frustumCulled = false;
    this.fMesh.renderOrder = 2;
    this.scene.add(this.fMesh);

    this.built = true;
    this.lastX = 1e9;
    this.lastZ = 1e9;
  }

  makeUniforms(q, tex, radius, fadeInStart, fadeInDist, height, width, style, tint = 1.0, baseDark = 0.58) {
    const u = {
      uTex: { value: tex },
      uTime: { value: 0 },
      uWindDir: { value: new THREE.Vector2(0.86, 0.51).normalize() },
      uWindStrength: { value: q.windStrength },
      uCamPos: { value: new THREE.Vector3() },
      uCharPos: { value: new THREE.Vector3(1e6, 0, 1e6) },
      uRadius: { value: radius },
      uFadeInStart: { value: fadeInStart },
      uFadeInDist: { value: fadeInDist },
      uHeight: { value: height },
      uWidth: { value: width },
      uStyle: { value: style },
      uTint: { value: tint },
      uBaseDark: { value: baseDark },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSunStrength: { value: 2.2 },
      uSkyColor: { value: new THREE.Color(0.4, 0.5, 0.65) },
      uGroundColor: { value: new THREE.Color(0.18, 0.16, 0.12) },
      uAmbient: { value: 0.85 },
      uFogColor: { value: new THREE.Color(0.7, 0.78, 0.9) },
      uFogDensity: { value: WORLD.fogDensity },
      uBloom: { value: 1 },
      tBiome: { value: q.biomeTex || null },
      uBiomeSize: { value: WORLD.size },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashColor: { value: new THREE.Color(1, 0.62, 0.28) },
      uFlashPower: { value: 0 },
      ...(this.shadowUniforms || {}),
      ...(this.atmos ? this.atmos.uniforms : {}),
    };
    return u;
  }

  makeLayer(opts) {
    const geo = new THREE.InstancedBufferGeometry();
    const base = cardGeometry(opts.cards, opts.segs);
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    geo.setAttribute('normal', base.getAttribute('normal'));
    const arr = new Float32Array(opts.count * 4);
    const rnd = new Float32Array(opts.count * 2);
    const posAttr = new THREE.InstancedBufferAttribute(arr, 4);
    const rndAttr = new THREE.InstancedBufferAttribute(rnd, 2);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    rndAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', posAttr);
    geo.setAttribute('aRnd', rndAttr);
    geo.instanceCount = 0;
    const uniforms = this.makeUniforms(this.quality, opts.tex, opts.radius, opts.fadeInStart, opts.fadeInDist, opts.height, opts.width, opts.style, opts.tint, opts.baseDark);
    const mesh = new THREE.Mesh(geo, makeMaterial(uniforms));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.scene.add(mesh);
    return {
      geo, mesh, uniforms, arr, rnd, posAttr, rndAttr,
      count: opts.count, radius: opts.radius,
      height: opts.height, width: opts.width,
      placed: 0, fadeInStart: opts.fadeInStart,
    };
  }

  disposeMeshes() {
    for (const layer of [this.near, this.far]) {
      if (!layer) continue;
      this.scene.remove(layer.mesh);
      layer.mesh.material.uniforms.uTex?.value?.dispose?.();
      layer.geo.dispose();
      layer.mesh.material.dispose();
    }
    if (this.fMesh) {
      this.scene.remove(this.fMesh);
      this.fMesh.material.uniforms.uTex?.value?.dispose?.();
      this.fGeo.dispose();
      this.fMesh.material.dispose();
    }
    this.nearTex = null; this.farTex = null;
    this.near = null; this.far = null; this.fMesh = null;
    this.fUniforms = null;
  }

  // compatibility: the old single-mesh API still answers
  get geo() { return this.near?.geo || { instanceCount: 0 }; }
  get mesh() { return this.near?.mesh; }
  get uniforms() { return this.near?.uniforms || {}; }
  get meshes() {
    return [this.near?.mesh, this.far?.mesh, this.fMesh].filter(Boolean);
  }

  // ------------------------------------------------------------- placement
  // Deterministic hash in [0,1) for a world cell
  static hash(a, b, s) {
    const v = Math.sin(a * 12.9898 + b * 78.233 + s * 37.719) * 43758.5453;
    return v - Math.floor(v);
  }

  cellDensity(x, z, h, slope, bw) {
    const mask = noise2(x * 0.018, z * 0.018) * 0.5 + 0.5;
    const mask2 = noise2(x * 0.061 + 11.0, z * 0.061 - 4.0) * 0.5 + 0.5;
    let d = 0.60 + mask * 0.42 + (mask2 - 0.5) * 0.22;
    d -= smoothstep(50, 78, h) * 0.35;
    d -= Math.max(0, slope - 0.42) * 1.5;
    d *= (0.98 * bw.meadow + 1.14 * bw.forest + 0.10 * bw.desert);
    return Math.max(0, d);
  }

  placeLayer(layer, cx, cz, pitch, opts = {}) {
    const field = this.field;
    const arr = layer.arr, rnd = layer.rnd;
    const R = layer.radius;
    const R2 = R * R;
    const inner = opts.inner || 0;      // skip a disc already covered by near field
    const inner2 = inner * inner;
    const maxN = layer.count;
    const minY = WORLD.waterLevel + 0.18;
    const sx = Math.floor(cx / pitch) * pitch;
    const sz = Math.floor(cz / pitch) * pitch;
    const cells = Math.ceil(R / pitch);
    const bw = { meadow: 1, forest: 0, desert: 0 };
    let n = 0;
    const st = { cells: 0, lowH: 0, road: 0, dens: 0, slope: 0 };
    for (let iz = -cells; iz <= cells; iz++) {
      const z = sz + iz * pitch;
      for (let ix = -cells; ix <= cells; ix++) {
        const x = sx + ix * pitch;
        const dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > R2 || d2 < inner2) continue;
        st.cells++;
        const h1 = GrassField.hash(x, z, 1);
        const h2 = GrassField.hash(x, z, 2);
        const h3 = GrassField.hash(x, z, 3);
        const px = x + h1 * pitch;
        const pz = z + h2 * pitch;
        if (inPalaceMarble(px, pz)) continue;
        const h = field.sample(px, pz);
        if (h < minY || h > 330) { st.lowH++; continue; }
        // the road thins the sward instead of stopping it at a line: bare bed in
        // the middle, sparse tufts on the verge, full grass a couple of metres out
        let roadCut = 0;
        if (this.roads) {
          const rm = this.roads.at(px, pz);
          roadCut = Math.min(1, Math.max(0, (rm - 0.05) / 0.62));
          if (rm > 0.34 + h3 * 0.22) { st.road++; continue; }
        }
        const mask = noise2(px * 0.018, pz * 0.018) * 0.5 + 0.5;
        const mask2 = noise2(px * 0.062 + 11.0, pz * 0.062 - 4.0) * 0.5 + 0.5;
        biomeWeights(px, pz, bw);
        let density = (0.40 + mask * 0.55 + (mask2 - 0.5) * 0.22)
          * (0.98 * bw.meadow + 1.14 * bw.forest + 0.10 * bw.desert);
        density *= 1 - Math.min(1, roadCut * 1.25);
        density *= opts.densityScale || 1;
        const h4 = GrassField.hash(px, pz, 4);
        if (h4 > density) { st.dens++; continue; }
        // slope check only for cells that made it — 4 samples saved per reject
        const e = 1.2;
        const nx = field.sample(px - e, pz) - field.sample(px + e, pz);
        const nz = field.sample(px, pz - e) - field.sample(px, pz + e);
        const slope = Math.hypot(nx, nz) / (2 * e);
        if (slope > 1.05) { st.slope++; continue; }
        if (n < maxN) {
          const k = n * 4;
          arr[k] = px; arr[k + 1] = h - 0.02; arr[k + 2] = pz;
          arr[k + 3] = 0.72 + h3 * 0.62;
          rnd[n * 2] = h1;
          rnd[n * 2 + 1] = h2;
          n++;
        }
      }
      if (n >= maxN) break;
    }
    layer.stats = st;
    layer.geo.instanceCount = n;
    layer.posAttr.needsUpdate = true;
    layer.rndAttr.needsUpdate = true;
    layer.placed = n;
    return n;
  }

  placeFlowers(cx, cz) {
    const field = this.field;
    const arr = this.fArray, rnd = this.fRnd;
    const R = this.flowerRadius();
    const R2 = R * R;
    const maxF = this.fCount;
    const pitch = 0.55;
    const sx = Math.floor(cx / pitch) * pitch;
    const sz = Math.floor(cz / pitch) * pitch;
    const cells = Math.ceil(R / pitch);
    const bw = { meadow: 1, forest: 0, desert: 0 };
    let fn = 0;
    for (let iz = -cells; iz <= cells; iz++) {
      const z = sz + iz * pitch;
      for (let ix = -cells; ix <= cells; ix++) {
        const x = sx + ix * pitch;
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz > R2) continue;
        const h1 = GrassField.hash(x, z, 11);
        const h2 = GrassField.hash(x, z, 12);
        const h3 = GrassField.hash(x, z, 13);
        const px = x + h1 * pitch;
        const pz = z + h2 * pitch;
        if (inPalaceMarble(px, pz)) continue;
        const h = field.sample(px, pz);
        if (h < WORLD.waterLevel + 0.3 || h > 70) continue;
        if (this.roads) {
          const rm = this.roads.at(px, pz);
          if (rm > 0.30 + h3 * 0.15) continue;
        }
        biomeWeights(px, pz, bw);
        const patch = noise2(px * 0.05 + 3.0, pz * 0.05 - 8.0) * 0.5 + 0.5;
        const chance = 0.055 * (0.5 + patch) * (bw.meadow + bw.forest * 0.55);
        if (h3 > chance) continue;
        if (fn >= maxF) break;
        const k = fn * 4;
        arr[k] = px; arr[k + 1] = h - 0.01; arr[k + 2] = pz;
        arr[k + 3] = 0.75 + h2 * 0.7;
        rnd[fn * 2] = h1;
        rnd[fn * 2 + 1] = h3;
        fn++;
      }
      if (fn >= maxF) break;
    }
    this.fGeo.instanceCount = fn;
    this.fAttr.needsUpdate = true;
    this.fRndAttr.needsUpdate = true;
    this.flowerPlaced = fn;
  }

  flowerRadius() {
    return Math.min(34, this.quality.grassNearRadius * 1.8);
  }

  place(cx, cz) {
    if (!this.built) return;
    this.placeLayer(this.near, cx, cz, this.quality.grassNearPitch);
    this.placeLayer(this.far, cx, cz, this.quality.grassFarPitch, {
      inner: this.quality.grassNearRadius * 0.68,
      densityScale: 0.92,
    });
    this.placeFlowers(cx, cz);
  }

  // ---------------------------------------------------------------- frame
  update(dt, camera, playerPos) {
    if (!this.built) return;
    const step = Math.min(this.near.radius, this.far.radius) * 0.30;
    for (const layer of [this.near, this.far]) {
      layer.uniforms.uTime.value += dt;
      layer.uniforms.uCamPos.value.copy(camera.position);
      layer.uniforms.uCharPos.value.copy(playerPos);
    }
    this.fUniforms.uTime.value = this.near.uniforms.uTime.value;
    this.fUniforms.uCamPos.value.copy(camera.position);
    this.fUniforms.uCharPos.value.copy(playerPos);
    if (Math.hypot(playerPos.x - this.lastX, playerPos.z - this.lastZ) > step) {
      this.lastX = playerPos.x; this.lastZ = playerPos.z;
      this.place(playerPos.x, playerPos.z);
    }
  }

  setFlash(pos, power) {
    for (const u of this.allUniforms()) {
      u.uFlashPos.value.copy(pos);
      u.uFlashPower.value = power;
    }
  }

  setWind(dir, strength) {
    for (const u of this.allUniforms()) {
      u.uWindDir.value.copy(dir);
      u.uWindStrength.value = strength;
    }
  }

  // drop instance counts in place when the frame time slips
  thin(factor) {
    for (const layer of [this.near, this.far]) {
      if (!layer) continue;
      layer.geo.instanceCount = Math.floor(layer.geo.instanceCount * factor);
    }
  }

  allUniforms() {
    return [this.near?.uniforms, this.far?.uniforms, this.fUniforms].filter(Boolean);
  }

  setEnvironment(sunDir, sunColor, skyColor) {
    // kept for the old call site; see setLighting below
    this.setLighting({ sunDir, sunColor, skyColor });
  }

  setLighting({ sunDir, sunColor, skyColor, groundColor, fogColor, fogDensity, sunStrength, ambient }) {
    for (const s of this.allUniforms()) {
      if (sunDir) s.uSunDir.value.copy(sunDir);
      if (sunColor) s.uSunColor.value.copy(sunColor);
      if (skyColor) s.uSkyColor.value.copy(skyColor);
      if (groundColor) s.uGroundColor.value.copy(groundColor);
      if (fogColor) s.uFogColor.value.copy(fogColor);
      if (fogDensity !== undefined) s.uFogDensity.value = fogDensity;
      if (sunStrength !== undefined) s.uSunStrength.value = sunStrength;
      if (ambient !== undefined) s.uAmbient.value = ambient;
    }
  }

  dispose() {
    this.disposeMeshes();
  }
}
