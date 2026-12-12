// Streaming instanced grass and wildflowers. Blades stand on fixed world cells,
// so the field only changes at its edge when the player walks.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { noise2, mulberry32, smoothstep } from './noise.js';
import { biomeWeights } from './world.js';
import { CASCADE_GLSL } from './shadow.js';

// ---------------------------------------------------------------- clump albedo
function grassClumpTexture(size = 128, seed = 7) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  const rnd = mulberry32(seed);
  const blades = 30;
  for (let i = 0; i < blades; i++) {
    const baseX = size * (0.5 + (rnd() - 0.5) * 0.92);
    const h = size * (0.40 + rnd() * 0.56);
    const bend = (rnd() - 0.5) * size * 0.55;
    const w = size * (0.010 + rnd() * 0.016);
    const grd = g.createLinearGradient(0, size, 0, size - h);
    const tip = 0.55 + rnd() * 0.45;
    grd.addColorStop(0, `rgba(${44 + rnd() * 12 | 0},${56 + rnd() * 14 | 0},${36 + rnd() * 9 | 0},1)`);
    grd.addColorStop(0.55, `rgba(${126 + rnd() * 20 | 0},${146 + rnd() * 20 | 0},${84 + rnd() * 16 | 0},1)`);
    grd.addColorStop(1, `rgba(${196 + rnd() * 24 | 0},${212 + rnd() * 22 | 0},${150 + rnd() * 26 | 0},1)`);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(baseX - w, size);
    g.quadraticCurveTo(baseX - w * 0.6 + bend * 0.5, size - h * 0.55, baseX + bend, size - h);
    g.quadraticCurveTo(baseX + w * 0.6 + bend * 0.5, size - h * 0.5, baseX + w, size);
    g.closePath();
    g.fill();
    // a lighter midrib keeps blades from looking flat
    g.strokeStyle = `rgba(255,255,235,${0.10 + tip * 0.12})`;
    g.lineWidth = Math.max(0.8, w * 0.28);
    g.beginPath();
    g.moveTo(baseX, size);
    g.quadraticCurveTo(baseX + bend * 0.5, size - h * 0.5, baseX + bend, size - h * 0.98);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function flowerTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2, cy = size * 0.42;
  // stem
  g.strokeStyle = 'rgba(96,132,64,1)';
  g.lineWidth = size * 0.035;
  g.beginPath(); g.moveTo(cx, size); g.quadraticCurveTo(cx - 2, cy + size * 0.22, cx, cy); g.stroke();
  // petals
  const petals = 6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const px = cx + Math.cos(a) * size * 0.15;
    const py = cy + Math.sin(a) * size * 0.15;
    const grd = g.createRadialGradient(px, py, 0, px, py, size * 0.14);
    grd.addColorStop(0, 'rgba(255,255,250,1)');
    grd.addColorStop(0.7, 'rgba(246,246,232,1)');
    grd.addColorStop(1, 'rgba(232,236,220,0.0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(px, py, size * 0.13, size * 0.10, a, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(248,206,86,1)';
  g.beginPath(); g.arc(cx, cy, size * 0.075, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------- geometry
function bladeGeometry(cards = 2) {
  // crossed billboard cards, origin at the base
  const w = 0.55, h = 1.0;
  const pos = [], uv = [], nor = [], idx = [];
  for (let c = 0; c < cards; c++) {
    const a = (c / cards) * Math.PI;
    const dx = Math.cos(a) * w * 0.5, dz = Math.sin(a) * w * 0.5;
    const n = [Math.sin(a), 0, Math.cos(a)];
    const base = pos.length / 3;
    pos.push(-dx, 0, -dz, dx, 0, dz, dx, h, dz, -dx, h, -dz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let k = 0; k < 4; k++) nor.push(n[0], n[1], n[2]);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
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
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vFade;
  varying vec3 vWorld;
  uniform float uTime;
  uniform vec2 uWindDir;
  uniform float uWindStrength;
  uniform vec3 uCamPos;
  uniform float uRadius;
  uniform float uHeight;
  uniform sampler2D tBiome;

  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }

  void main(){
    float id = aPos.x * 37.13 + aPos.z * 91.7;
    float rnd = h21(vec2(aPos.x, aPos.z));
    float rnd2 = h21(vec2(aPos.z * 1.7, aPos.x * 1.3));
    float dist = length(aPos.xz - uCamPos.xz);
    vFade = 1.0 - smoothstep(uRadius * 0.62, uRadius * 0.98, dist);

    // slow gust front travelling across the meadow
    float gust = sin(dot(aPos.xz, uWindDir) * 0.09 - uTime * 0.9) * 0.5 + 0.5;
    gust *= 0.6 + 0.4 * sin(dot(aPos.xz, uWindDir) * 0.023 - uTime * 0.32);
    float sway = (0.16 + gust * 0.85) * uWindStrength;

    vec3 p = position;
    float bendMask = pow(clamp(uv.y, 0.0, 1.0), 1.55);
    float localPhase = uTime * (1.9 + rnd * 1.4) + rnd * 6.283;
    float flutter = sin(localPhase) * 0.35 + sin(localPhase * 2.3 + rnd2 * 3.0) * 0.18;

    float scale = aPos.w;
    p.xz *= (0.85 + rnd * 0.4) * scale;
    p.y *= (0.7 + rnd2 * 0.75) * scale * uHeight;

    // rotate the card around its base
    float ang = rnd * 6.2831;
    float ca = cos(ang), sa = sin(ang);
    p.xz = mat2(ca, -sa, sa, ca) * p.xz;

    vec3 world = vec3(aPos.x, aPos.y, aPos.z) + p;
    world.xz += uWindDir * (sway * bendMask * (0.55 + flutter * 0.7)) * (0.35 + rnd * 0.5);
    world.y -= bendMask * bendMask * 0.05 * scale * length(uWindDir) * sway;

    vUv = uv;
    vWorld = world;
    // colour variation per blade: greener low, sun-bleached tips
    float tint = h21(vec2(aPos.x * 3.1, aPos.z * 2.7));
    vCol = mix(vec3(0.32, 0.40, 0.18), vec3(0.74, 0.72, 0.38), tint * tint);
    vec3 biome = texture2D(tBiome, aPos.xz / 1200.0 + 0.5).rgb;
    // forest: deeper, cooler green. desert: straw and dust
    vCol = mix(vCol, vCol * vec3(0.62, 0.84, 0.68), biome.g * 0.8);
    vCol = mix(vCol, mix(vec3(0.42, 0.38, 0.24), vec3(0.78, 0.70, 0.48), tint),
               biome.b * (0.55 + 0.3 * (1.0 - uv.y)));
    vCol *= mix(0.58, 1.10, uv.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const frag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vFade;
  varying vec3 vWorld;
  uniform sampler2D uTex;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunStrength;
  uniform vec3 uSkyColor;
  uniform vec3 uGroundColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uCamPos;
  uniform float uBloom;
  uniform sampler2D tBiome;
  uniform vec3 uFlashPos;
  uniform vec3 uFlashColor;
  uniform float uFlashPower;

  void main(){
    vec4 tex = texture2D(uTex, vUv);
    if (tex.a < 0.42) discard;
    if (vFade <= 0.01) discard;
    // dissolve the outermost blades instead of tinting them with fog colour:
    // a flat fog band around the field reads as a white ring on the meadow
    if (vFade < 0.30) {
      float dh = fract(sin(dot(vWorld.xz, vec2(12.9898, 78.233))) * 43758.5453);
      if (dh > vFade / 0.30) discard;
    }

    vec3 albedo = tex.rgb * vCol;
    vec3 V = normalize(uCamPos - vWorld);
    // grass is lit softly: the blade card has no real thickness
    float ndl = clamp(dot(vec3(0.0, 1.0, 0.0), uSunDir) * 0.55 + 0.45, 0.0, 1.0);
    // trees and rocks lay their shade across the sward
    float sh = acCascadeShadow(vWorld, vec3(0.0, 1.0, 0.0));
    vec3 col = albedo * (uSunColor * uSunStrength * ndl * 0.60 * mix(0.28, 1.0, sh) + uSkyColor * 0.32 + uGroundColor * 0.14);
    // back light through the blades when the sun is in front of the camera
    float back = pow(clamp(dot(-V, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 3.0);
    col += albedo * uSunColor * back * 0.26 * uBloom;
    // fire light: the blades catch explosions and the flying ember
    if (uFlashPower > 0.001) {
      float fd = length(vWorld - uFlashPos);
      float att = uFlashPower / (1.0 + fd * fd * 0.22);
      col += albedo * uFlashColor * att * (0.26 + 0.22 * clamp(vUv.y, 0.0, 1.0));
    }

    float fogDist = length(vWorld - uCamPos);
    float fogF = 1.0 - exp(-pow(fogDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class GrassField {
  constructor(scene, field, quality, roads, shadowUniforms = null) {
    this.field = field;
    this.shadowUniforms = shadowUniforms;
    this.roads = roads;
    this.quality = quality;
    this.count = quality.grass;
    this.radius = quality.grassRadius;
    this.pitch = quality.grassPitch;
    this.lastX = 1e9;
    this.lastZ = 1e9;

    this.geo = new THREE.InstancedBufferGeometry();
    const base = bladeGeometry(quality.grassCards || 2);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));
    this.geo.setAttribute('normal', base.getAttribute('normal'));
    this.posArray = new Float32Array(this.count * 4);
    this.posAttr = new THREE.InstancedBufferAttribute(this.posArray, 4);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aPos', this.posAttr);
    this.geo.instanceCount = 0;

    this.uniforms = {
      uTex: { value: grassClumpTexture(128, 7) },
      uTime: { value: 0 },
      uWindDir: { value: new THREE.Vector2(0.86, 0.51).normalize() },
      uWindStrength: { value: quality.windStrength },
      uCamPos: { value: new THREE.Vector3() },
      uRadius: { value: this.radius },
      uHeight: { value: quality.grassHeight },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSunStrength: { value: 2.2 },
      uSkyColor: { value: new THREE.Color(0.4, 0.5, 0.65) },
      uGroundColor: { value: new THREE.Color(0.18, 0.16, 0.12) },
      uFogColor: { value: new THREE.Color(0.7, 0.78, 0.9) },
      uFogDensity: { value: WORLD.fogDensity },
      uBloom: { value: 1 },
      tBiome: { value: null },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashColor: { value: new THREE.Color(1, 0.62, 0.28) },
      uFlashPower: { value: 0 },
      ...(shadowUniforms || {}),
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag.replace('void main(){', CASCADE_GLSL + '\n  void main(){'),
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    });
    if (quality.biomeTex) { this.uniforms.tBiome.value = quality.biomeTex; }
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = false;
    this.mesh.castShadow = false;
    scene.add(this.mesh);

    // wildflowers
    const fg = new THREE.BufferGeometry();
    const fpos = [], fuv = [], fnor = [];
    const w = 0.12;
    fpos.push(-w, 0, 0, w, 0, 0, w, 0.30, 0, -w, 0.30, 0);
    fuv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let i = 0; i < 4; i++) fnor.push(0, 1, 0);
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2));
    fg.setAttribute('normal', new THREE.Float32BufferAttribute(fnor, 3));
    fg.setIndex([0, 1, 2, 0, 2, 3]);
    this.fGeo = new THREE.InstancedBufferGeometry();
    this.fGeo.index = fg.index;
    this.fGeo.setAttribute('position', fg.getAttribute('position'));
    this.fGeo.setAttribute('uv', fg.getAttribute('uv'));
    this.fGeo.setAttribute('normal', fg.getAttribute('normal'));
    this.fCount = quality.flowers;
    this.fArray = new Float32Array(this.fCount * 4);
    this.fAttr = new THREE.InstancedBufferAttribute(this.fArray, 4);
    this.fAttr.setUsage(THREE.DynamicDrawUsage);
    this.fGeo.setAttribute('aPos', this.fAttr);
    this.fGeo.instanceCount = 0;
    const fUni = THREE.UniformsUtils.clone(this.uniforms);
    // cascade matrices are shared, not cloned, so both meshes see the same maps
    if (shadowUniforms) for (const k of Object.keys(shadowUniforms)) fUni[k] = shadowUniforms[k];
    fUni.uTex = { value: flowerTexture(64) };
    fUni.tBiome = { value: quality.biomeTex || null };
    fUni.uHeight = { value: 1.0 };
    this.fMesh = new THREE.Mesh(this.fGeo, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag.replace('void main(){', CASCADE_GLSL + '\n  void main(){'), uniforms: fUni,
      side: THREE.DoubleSide, transparent: false,
    }));
    this.fMesh.frustumCulled = false;
    scene.add(this.fMesh);
    this.fUniforms = fUni;
  }

  // scan world cells inside the radius and rebuild the instance buffer
  place(cx, cz) {
    const field = this.field;
    const pitch = this.pitch;
    const R = this.radius;
    const R2 = R * R;
    const arr = this.posArray;
    const farr = this.fArray;
    let n = 0, fn = 0;
    const maxN = this.count, maxF = this.fCount;
    const step = pitch;
    const minY = WORLD.waterLevel + 0.25;
    const sx = Math.floor(cx / step) * step;
    const sz = Math.floor(cz / step) * step;
    const cells = Math.ceil(R / step);
    const bw = { meadow: 1, forest: 0, desert: 0 };
    let budget = 0;
    for (let iz = -cells; iz <= cells; iz++) {
      const z = sz + iz * step;
      for (let ix = -cells; ix <= cells; ix++) {
        const x = sx + ix * step;
        const dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        // deterministic jitter per world cell
        const h1 = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        const h2 = (Math.sin(x * 39.346 + z * 11.135) * 24634.6345) % 1;
        const h3 = (Math.sin(x * 73.156 + z * 52.235) * 5463.342) % 1;
        const px = x + (h1 < 0 ? h1 + 1 : h1) * step;
        const pz = z + (h2 < 0 ? h2 + 1 : h2) * step;
        const h = field.sample(px, pz);
        if (h < minY || h > 78) continue;
        // keep the roads clear, with a ragged grassy verge
        if (this.roads) {
          const rm = this.roads.at(px, pz);
          if (rm > 0.42 + h3 * 0.22) continue;
        }
        // slope check
        const e = 1.2;
        const nx = field.sample(px - e, pz) - field.sample(px + e, pz);
        const nz = field.sample(px, pz - e) - field.sample(px, pz + e);
        const slope = Math.hypot(nx, nz) / (2 * e);
        if (slope > 0.75) continue;
        // patchiness from a low frequency field, dense meadows, thin hilltops
        const mask = noise2(px * 0.018, pz * 0.018) * 0.5 + 0.5;
        biomeWeights(px, pz, bw);
        const density = (0.45 + mask * 0.75 - smoothstep(45, 75, h) * 0.35)
          * (0.55 * bw.meadow + 1.15 * bw.forest + 0.16 * bw.desert) * 1.02;
        budget++;
        const rv = (Math.sin(px * 91.7 + pz * 45.3) * 43758.5453) % 1;
        const rv01 = rv < 0 ? rv + 1 : rv;
        if (rv01 > density) continue;
        if (n < maxN) {
          const k = n * 4;
          arr[k] = px; arr[k + 1] = h; arr[k + 2] = pz;
          arr[k + 3] = 0.65 + h3 * 0.8;
          n++;
        }
        // flowers: sparser, favour the lush patches
        const fv = (Math.sin(px * 17.3 + pz * 63.9) * 6432.4) % 1;
        const fv01 = fv < 0 ? fv + 1 : fv;
        if (fv01 < 0.055 * density && fn < maxF) {
          const k = fn * 4;
          farr[k] = px + h1 * 0.3; farr[k + 1] = h; farr[k + 2] = pz + h2 * 0.3;
          farr[k + 3] = 0.7 + h3 * 0.8;
          fn++;
        }
        if (n >= maxN && fn >= maxF) { iz = cells + 1; break; }
      }
    }
    this.geo.instanceCount = n;
    this.fGeo.instanceCount = fn;
    this.posAttr.needsUpdate = true;
    this.fAttr.needsUpdate = true;
    this.placed = n;
    this.flowerPlaced = fn;
  }

  update(dt, camera, playerPos) {
    const u = this.uniforms, fu = this.fUniforms;
    u.uTime.value += dt;
    fu.uTime.value = u.uTime.value;
    u.uCamPos.value.copy(camera.position);
    fu.uCamPos.value.copy(camera.position);
    if (Math.hypot(playerPos.x - this.lastX, playerPos.z - this.lastZ) > this.radius * 0.34) {
      this.lastX = playerPos.x; this.lastZ = playerPos.z;
      this.place(playerPos.x, playerPos.z);
    }
    this.mesh.position.set(0, 0, 0);
  }

  setFlash(pos, power) {
    const u = this.uniforms, fu = this.fUniforms;
    for (const s of [u, fu]) {
      s.uFlashPos.value.copy(pos);
      s.uFlashPower.value = power;
    }
  }

  setEnvironment(sunDir, sunColor, skyColor, groundColor, fogColor, fogDensity, sunStrength) {
    const u = this.uniforms, fu = this.fUniforms;
    for ( const s of [u, fu] ) {
      s.uSunDir.value.copy(sunDir);
      s.uSunColor.value.copy(sunColor);
      s.uSkyColor.value.copy(skyColor);
      s.uGroundColor.value.copy(groundColor);
      s.uFogColor.value.copy(fogColor);
      s.uFogDensity.value = fogDensity;
      s.uSunStrength.value = sunStrength;
    }
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.fMesh.parent?.remove(this.fMesh);
    this.geo.dispose();
    this.fGeo.dispose();
  }
}
