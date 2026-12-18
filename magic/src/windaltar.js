// The Wind Altar — the first ruins the story sends the player to. A ring of
// broken standing stones, a cracked obelisk and three wind-rune braziers on the
// meadow north of the camp. The trial: light all three rune braziers with fire.
// Until the earlier chapter objectives are done the runes are sealed and the
// braziers will not take a flame.
import * as THREE from '../vendor/three.module.min.js';
import { noise2, mulberry32 } from './noise.js';
import { applyPbr } from './pbrtex.js';

const FLAME_VERT = /* glsl */`
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float t = uv.y;
    p.x += sin(uTime * 9.0 + position.y * 6.0) * 0.045 * t;
    p.z += cos(uTime * 7.0 + position.y * 5.0) * 0.045 * t;
    p.y *= 0.9 + 0.18 * sin(uTime * 13.0 + uv.x * 8.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform float uPower;
  varying vec2 vUv;
  void main() {
    float body = smoothstep(1.0, 0.05, vUv.y);
    float side = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x);
    float lick = 0.72 + 0.28 * sin(uTime * 15.0 + vUv.y * 9.0 + vUv.x * 5.0);
    float a = body * side * lick * uPower;
    if (a < 0.004) discard;
    vec3 core = vec3(1.0, 0.94, 0.74);
    vec3 hot = vec3(1.0, 0.55, 0.16);
    vec3 col = mix(hot, core, pow(1.0 - vUv.y, 2.0) * 0.9);
    gl_FragColor = vec4(col, a);
  }
`;

const STONE = [0x6b6860, 0x5f5c55, 0x777369];

function stoneMat(i = 0) {
  return applyPbr(new THREE.MeshStandardMaterial({
    color: STONE[i % STONE.length], roughness: 0.95, metalness: 0.02,
  }), 'stone', { normal: 1.15 });
}

function wear(geo, amp = 0.18, freq = 0.8) {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = noise2(x * freq + 3.1, z * freq - 2.2) * amp + noise2(y * freq * 1.6, x * freq) * amp * 0.5;
    p.setXYZ(i, x * (1 + n), y + n * 0.25, z * (1 + n));
  }
  geo.computeVertexNormals();
  return geo;
}

const runeMat = (color, glow) => applyPbr(new THREE.MeshStandardMaterial({
  color: 0x2a2118, emissive: color, emissiveIntensity: glow, roughness: 0.6, metalness: 0.15,
}), 'stone', { map: false, normal: 0.8, rough: 0 });

export class WindAltar {
  constructor(scene, field, tier, center = { x: 120, z: -8 }) {
    this.field = field;
    this.tier = tier;
    this.center = new THREE.Vector3(center.x, field.sample(center.x, center.z), center.z);
    this.group = new THREE.Group();
    this.group.position.copy(this.center);
    scene.add(this.group);

    this.time = 0;
    this.ready = false;
    this.blessed = false;
    this.motes = null;
    this.runeStrips = [];
    this.gustRings = [];
    this.rng = mulberry32(4919);

    this.buildGround();
    this.buildStones();
    this.buildObelisk();
    this.buildBraziers();
    this.buildMotes();
    this.setReady(false);
  }

  // ---------------------------------------------------------------- ground
  buildGround() {
    const { field } = this;
    const y0 = this.center.y;
    // a paved ring laid into the grass, following the ground as it rolls
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + 0.03;
      const r = 6.4 + (i % 2) * 0.85;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const gy = field.sample(this.center.x + x, this.center.z + z) - y0;
      const s = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.9), stoneMat(i));
      s.position.set(x, gy + 0.03, z);
      s.rotation.y = -a + Math.PI / 2 + (this.rng() - 0.5) * 0.18;
      s.rotation.x = (this.rng() - 0.5) * 0.05;
      s.receiveShadow = true;
      this.group.add(s);
    }
    // toppled columns, half sunk into the meadow
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.7;
      const r = 10.4 + this.rng() * 2.2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const gy = field.sample(this.center.x + x, this.center.z + z) - y0;
      const len = 2.0 + this.rng() * 1.8;
      const seg = new THREE.Mesh(wear(new THREE.CylinderGeometry(0.34, 0.38, len, 10, 3), 0.06, 1.4), stoneMat(i + 1));
      seg.position.set(x, gy + 0.16, z);
      seg.rotation.z = Math.PI * 0.5 + (this.rng() - 0.5) * 0.25;
      seg.rotation.y = a + (this.rng() - 0.5) * 0.9;
      seg.castShadow = true; seg.receiveShadow = true;
      this.group.add(seg);
    }

    // a worn inner disc at the foot of the obelisk
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 0.22, 26), stoneMat(1));
    disc.position.y = 0.02;
    disc.receiveShadow = true;
    this.group.add(disc);
    const runeRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.035, 6, 48), runeMat(0xffb45c, 0.5));
    runeRing.rotation.x = Math.PI / 2;
    runeRing.position.y = 0.14;
    this.group.add(runeRing);
    this.floorRune = runeRing;
  }

  // --------------------------------------------------------------- stones
  buildStones() {
    const { field } = this;
    const y0 = this.center.y;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.18;
      const r = 8.1 + (this.rng() - 0.5) * 0.7;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const gy = field.sample(this.center.x + x, this.center.z + z) - y0;
      const h = i % 3 === 0 ? 4.4 + this.rng() * 1.8 : 1.5 + this.rng() * 1.9;
      const w = 0.75 + this.rng() * 0.35;
      const geo = wear(new THREE.BoxGeometry(w, h, w * 0.62, 2, 3, 2), 0.16, 0.9);
      const m = new THREE.Mesh(geo, stoneMat(i));
      m.position.set(x, gy + h * 0.34, z);
      m.rotation.y = -a + (this.rng() - 0.5) * 0.4;
      m.rotation.z = (this.rng() - 0.5) * 0.13;
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
      // a vertical rune groove on the face that looks at the altar
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, h * 0.42, 0.03), runeMat(0xffb45c, 0.25));
      strip.position.set(x * 0.945, gy + h * 0.42, z * 0.945);
      strip.rotation.y = -a + Math.PI;
      this.group.add(strip);
      this.runeStrips.push(strip);
    }
  }

  // -------------------------------------------------------------- obelisk
  buildObelisk() {
    const base = new THREE.Mesh(wear(new THREE.BoxGeometry(1.6, 0.5, 1.6, 2, 1, 2), 0.10, 1.2), stoneMat(2));
    base.position.y = 0.25;
    base.castShadow = true; base.receiveShadow = true;
    this.group.add(base);

    const body = new THREE.Mesh(wear(new THREE.BoxGeometry(0.95, 3.2, 0.95, 2, 6, 2), 0.10, 1.1), stoneMat(0));
    body.position.y = 2.05;
    body.rotation.y = 0.35;
    body.rotation.z = 0.035;
    body.castShadow = true; body.receiveShadow = true;
    this.group.add(body);
    // broken tip: a slanted wedge sitting on the shaft
    const tip = new THREE.Mesh(wear(new THREE.ConeGeometry(0.58, 0.7, 4), 0.10, 1.5), stoneMat(0));
    tip.position.set(0.05, 3.95, 0.02);
    tip.rotation.set(0.16, 0.8, 0.1);
    tip.castShadow = true;
    this.group.add(tip);

    // carved rune column on the shaft
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.03), runeMat(0xffc06a, 0.3));
      strip.position.set(0, 1.1 + i * 0.62, 0.50);
      strip.rotation.y = 0.35;
      this.group.add(strip);
      this.runeStrips.push(strip);
    }

    // the wind seal: a tilted ring hovering over the obelisk
    this.sealRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.045, 8, 64), runeMat(0xffb45c, 0.6));
    this.sealRing.position.y = 4.7;
    this.sealRing.rotation.x = Math.PI * 0.31;
    this.group.add(this.sealRing);
    this.sealLight = new THREE.PointLight(0xffa860, 0.9, 14, 2);
    this.sealLight.position.y = 4.6;
    this.group.add(this.sealLight);
  }

  // -------------------------------------------------------------- braziers
  buildBraziers() {
    this.runes = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      const r = 5.8;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const gy = this.field.sample(this.center.x + x, this.center.z + z) - this.center.y;
      const g = new THREE.Group();
      g.position.set(x, gy, z);
      g.rotation.y = -a;

      const pedestal = new THREE.Mesh(wear(new THREE.CylinderGeometry(0.26, 0.42, 1.0, 8), 0.08, 2.2), stoneMat(i));
      pedestal.position.y = 0.5;
      pedestal.castShadow = true; pedestal.receiveShadow = true;
      g.add(pedestal);
      const bowl = new THREE.Mesh(wear(new THREE.CylinderGeometry(0.5, 0.28, 0.34, 12, 1, true), 0.05, 3.0), stoneMat(i + 1));
      bowl.position.y = 1.08;
      bowl.castShadow = true;
      g.add(bowl);
      const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.06, 10), runeMat(0xff7a28, 0.2));
      coal.position.y = 1.16;
      g.add(coal);
      // rune plate on the column, facing the obelisk
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.03), runeMat(0xffb45c, 0.25));
      plate.position.set(0, 0.66, 0.4);
      g.add(plate);

      const flameMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPower: { value: 0 } },
        vertexShader: FLAME_VERT,
        fragmentShader: FLAME_FRAG,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.05, 12, 6, true), flameMat);
      flame.position.y = 1.72;
      flame.frustumCulled = false;
      g.add(flame);
      const light = new THREE.PointLight(0xff8a3c, 0, 12, 2);
      light.position.y = 1.7;
      g.add(light);

      this.group.add(g);
      this.runes.push({
        group: g, flame, flameMat, light, plate, coal,
        pos: new THREE.Vector3(this.center.x + x, this.center.y + gy + 1.2, this.center.z + z),
        lit: false, litT: 0, phase: Math.random() * 6.28,
      });
    }
  }

  // ----------------------------------------------------------------- motes
  buildMotes() {
    const count = this.tier.windMotes || 160;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const fade = new Float32Array(count);
    this.moteData = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3.5 + Math.random() * 5.0;
      const y = Math.random() * 6.5;
      this.moteData.push({ a, r, y, sp: 0.4 + Math.random() * 1.1, vy: 0.25 + Math.random() * 0.5 });
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;
      seed[i] = Math.random();
      fade[i] = 1;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xffd9a0) }, uOpacity: { value: 0.5 }, uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float aSeed;
        attribute float aFade;
        uniform float uTime;
        varying float vSeed;
        varying float vFade;
        void main() {
          vSeed = aSeed;
          vFade = aFade;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(11.0, (0.5 + aSeed * 0.9) * (95.0 / max(0.35, -mv.z)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform vec3 uColor; uniform float uOpacity;
        varying float vSeed;
        varying float vFade;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.0, r) * uOpacity * vFade * (0.35 + 0.65 * vSeed);
          gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.97, 0.88), 0.4), a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.motePoints = new THREE.Points(g, mat);
    this.motePoints.frustumCulled = false;
    this.moteMat = mat;
    this.group.add(this.motePoints);
  }

  // ----------------------------------------------------------------- state
  setReady(ready) {
    this.ready = !!ready;
    for (const s of this.runeStrips) s.material.emissiveIntensity = this.ready ? 0.55 : 0.18;
    if (this.ready && !this.blessed) {
      this.sealRing.material.emissiveIntensity = 1.3;
      this.sealLight.intensity = 1.6;
    }
  }

  bless() {
    this.blessed = true;
    for (const s of this.runeStrips) s.material.emissiveIntensity = 2.2;
    this.sealRing.material.emissiveIntensity = 2.6;
    this.sealLight.intensity = 3.2;
    this.floorRune.material.emissiveIntensity = 2.0;
    for (const r of this.runes) {
      if (r.lit) { r.light.intensity = Math.max(r.light.intensity, 2.6); }
    }
  }

  // back to a sealed, unlit altar (used by the reset hook)
  resetTrial() {
    this.blessed = false;
    this.ready = false;
    for (const r of this.runes) {
      r.lit = false; r.litT = 0;
      r.flameMat.uniforms.uPower.value = 0;
      r.light.intensity = 0;
      r.coal.material.emissiveIntensity = 0.2;
      r.plate.material.emissiveIntensity = 0.25;
    }
    for (const s of this.runeStrips) s.material.emissiveIntensity = 0.18;
    this.sealRing.material.emissiveIntensity = 0.6;
    this.sealLight.intensity = 0.9;
    this.floorRune.material.emissiveIntensity = 0.5;
  }

  get litCount() { return this.runes.filter((r) => r.lit).length; }

  nearestRune(pos, radius = 3.6) {
    let best = null;
    for (let i = 0; i < this.runes.length; i++) {
      const d = this.runes[i].pos.distanceTo(pos);
      if (d < radius && (!best || d < best.dist)) best = { index: i, dist: d };
    }
    return best;
  }

  // a fireball or a meteor landed: light every unlit rune close enough
  blastAt(pos, radius = 3.4) {
    let n = 0;
    for (const r of this.runes) {
      if (r.lit) continue;
      if (r.pos.distanceTo(pos) < radius + 0.6) { this.light(r); n++; }
    }
    return n;
  }

  lightRune(i) {
    const r = this.runes[i];
    if (!r || r.lit) return false;
    this.light(r);
    return true;
  }

  light(r) {
    r.lit = true;
    r.litT = 0;
    r.flameMat.uniforms.uPower.value = 1;
    r.coal.material.emissiveIntensity = 2.4;
    r.plate.material.emissiveIntensity = 2.2;
    r.light.intensity = 2.4;
    r.light.distance = 15;
  }

  update(dt, playerPos) {
    this.time += dt;
    const t = this.time;
    for (const r of this.runes) {
      r.flameMat.uniforms.uTime.value = t + r.phase;
      if (r.lit) {
        r.litT += dt;
        const grow = Math.min(1, r.litT / 0.5);
        r.flameMat.uniforms.uPower.value = grow * (0.85 + 0.15 * Math.sin(t * 6.2 + r.phase));
        r.light.intensity = grow * (2.1 + Math.sin(t * 9.0 + r.phase) * 0.5);
        r.flame.scale.setScalar(0.85 + 0.15 * Math.sin(t * 5.0 + r.phase));
      } else {
        r.flameMat.uniforms.uPower.value = 0;
        r.light.intensity = 0;
      }
      // sealed braziers flicker their rune plate faintly so they read as targets
      r.plate.material.emissiveIntensity = r.lit ? 2.2 : (this.ready ? 0.55 + 0.35 * Math.sin(t * 2.2) : 0.22);
    }
    this.sealRing.rotation.z += dt * (this.blessed ? 0.9 : this.ready ? 0.36 : 0.12);
    this.sealRing.position.y = 4.7 + Math.sin(t * 0.9) * 0.06;
    this.sealLight.position.y = this.sealRing.position.y;
    this.moteMat.uniforms.uTime.value = t;
    this.moteMat.uniforms.uOpacity.value = this.blessed ? 0.62 : this.ready ? 0.46 : 0.26;
    const speed = this.blessed ? 2.4 : this.ready ? 1.6 : 0.85;
    const pos = this.motePoints.geometry.attributes.position;
    const fade = this.motePoints.geometry.attributes.aFade;
    for (let i = 0; i < this.moteData.length; i++) {
      const m = this.moteData[i];
      m.a += dt * m.sp * 0.4 * speed;
      m.y += dt * m.vy * speed;
      if (m.y > 7.5) { m.y = 0.1; m.r = 3.5 + Math.random() * 5.0; }
      pos.setXYZ(i, Math.cos(m.a) * m.r, m.y, Math.sin(m.a) * m.r);
      // fade in off the ground and out near the top of the gust
      const k = m.y / 7.5;
      fade.setX(i, Math.min(1, k * 5) * (1 - Math.max(0, (k - 0.65) / 0.35)));
    }
    pos.needsUpdate = true;
    fade.needsUpdate = true;
  }

  snapshot() {
    return {
      x: +this.center.x.toFixed(1), z: +this.center.z.toFixed(1),
      ready: this.ready, blessed: this.blessed, lit: this.litCount,
      litFlags: this.runes.map((r) => r.lit),
    };
  }
}
