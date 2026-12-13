// The ether wings: the mage's parachute is gone. What carries the fall instead
// is a pair of translucent ember-feather wings that unfold from the shoulder
// blades, with a drift of floating sparks at the tips and under the feet.
//
// Everything is procedural (no textures on disk): tapered feather ribbons on a
// shader that flickers like flame, and two small GPU point clouds for the
// updraft motes. Tiers change the feather count and the spark budget.
import * as THREE from '../vendor/three.module.min.js';

const WING_VERT = /* glsl */`
  uniform float uTime;
  uniform float uOpen;
  varying vec2 vUv;
  varying float vEdge;
  void main() {
    vUv = uv;
    vec3 p = position;
    float t = uv.x;
    // the feather tips chatter in the airflow; the shoulder end stays put
    float flap = sin(uTime * 8.0 + uv.x * 10.0 + uv.y * 3.4);
    p.z += flap * 0.045 * t * t * uOpen;
    p.y += sin(uTime * 5.6 + uv.x * 6.0) * 0.03 * t * uOpen;
    vEdge = flap;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WING_FRAG = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uHot;
  uniform vec3 uCold;
  varying vec2 vUv;
  varying float vEdge;
  void main() {
    float edge = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
    float along = smoothstep(0.0, 0.05, vUv.x) * (1.0 - smoothstep(0.55, 1.0, vUv.x));
    float vein = pow(max(0.0, 1.0 - abs(vUv.y - 0.5) * 2.0), 3.0);
    float flick = 0.78 + 0.22 * sin(uTime * 11.0 + vUv.x * 26.0 + vUv.y * 7.0);
    vec3 col = mix(uCold, uHot, pow(vUv.x, 1.5));
    col += uHot * vein * 0.7;
    col += vec3(0.16, 0.07, 0.02) * pow(1.0 - vUv.y, 2.0);
    float a = edge * along * (0.42 + 0.58 * vein) * flick * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
  }
`;

const SPARK_VERT = /* glsl */`
  attribute float aAge;
  attribute float aSeed;
  uniform float uSize;
  uniform float uOpacity;
  varying float vAge;
  varying float vSeed;
  void main() {
    vAge = aAge;
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize * (0.55 + aSeed) * (420.0 / max(0.3, -mv.z)) * (1.0 - 0.30 * aAge);
    gl_Position = projectionMatrix * mv;
  }
`;

const SPARK_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAge;
  varying float vSeed;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    if (r > 0.5) discard;
    float core = smoothstep(0.5, 0.0, r);
    float a = core * (1.0 - vAge) * uOpacity;
    vec3 col = mix(uColor, vec3(1.0, 0.90, 0.70), pow(core, 3.0) * 0.45);
    gl_FragColor = vec4(col, a);
  }
`;

// one tapered feather: x runs out from the wing root, y is the vane width
function featherGeometry(len, width, sweep, segs = 11) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = width * (0.30 + 0.70 * Math.sin(Math.PI * Math.pow(t, 0.85))) * (1 - 0.30 * t);
    const x = t * len;
    const y = 0.10 * len * Math.sin(t * 1.85) - 0.16 * len * t * t;
    const z = -sweep * t * t;
    pos.push(x, y - w * 0.5, z, x, y + w * 0.5, z);
    uv.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

class Sparks {
  constructor(parent, opts) {
    this.count = opts.count;
    this.parent = parent;
    this.color = new THREE.Color(opts.color);
    this.size = opts.size || 7;
    this.spread = opts.spread || new THREE.Vector3(0.3, 0.1, 0.3);
    this.rise = opts.rise || 1.2;
    this.drift = opts.drift || new THREE.Vector3(0, 0, 0.4);
    this.life = opts.life || 1.3;
    this.center = opts.center || new THREE.Vector3();
    this.rate = 0;            // 0..1, how much of the cloud is alive
    this.p = [];
    this.v = [];
    this.age = [];
    this.max = [];

    const g = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.count * 3);
    this.ages = new Float32Array(this.count);
    this.seeds = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.seeds[i] = Math.random();
      this.age.push(1);
      this.max.push(this.life * (0.6 + Math.random() * 0.8));
      this.p.push(new THREE.Vector3());
      this.v.push(new THREE.Vector3());
      this.ages[i] = 1;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setAttribute('aAge', new THREE.BufferAttribute(this.ages, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(this.seeds, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: this.color },
        uSize: { value: this.size },
        uOpacity: { value: 1 },
      },
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    parent.add(this.points);
  }

  respawn(i) {
    const p = this.p[i], v = this.v[i];
    p.set(
      this.center.x + (Math.random() - 0.5) * this.spread.x,
      this.center.y + (Math.random() - 0.5) * this.spread.y,
      this.center.z + (Math.random() - 0.5) * this.spread.z
    );
    v.set(
      (Math.random() - 0.5) * 0.35 + this.drift.x,
      this.rise * (0.35 + Math.random() * 0.9) + this.drift.y,
      (Math.random() - 0.5) * 0.35 + this.drift.z
    );
    this.age[i] = 0;
    this.max[i] = this.life * (0.55 + Math.random() * 0.9);
  }

  update(dt, strength) {
    this.rate = strength;
    this.mat.uniforms.uOpacity.value = Math.min(1, strength * 1.4);
    if (strength <= 0.01) { this.points.visible = false; return; }
    this.points.visible = true;
    const live = Math.round(this.count * Math.min(1, strength));
    for (let i = 0; i < this.count; i++) {
      if (i >= live) { this.ages[i] = 1; continue; }
      if (this.age[i] >= this.max[i]) this.respawn(i);
      this.age[i] += dt;
      const p = this.p[i], v = this.v[i];
      p.addScaledVector(v, dt);
      v.y -= 0.35 * dt;
      v.multiplyScalar(1 - 0.9 * dt);
      const k = Math.min(1, this.age[i] / this.max[i]);
      this.ages[i] = k;
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aAge.needsUpdate = true;
  }
}

export class EtherWings {
  constructor(spine, root, quality) {
    this.parent = spine;
    this.root = root;
    this.group = new THREE.Group();
    this.group.name = 'ether-wings';
    this.group.position.set(0, 0.40, -0.135);
    spine.add(this.group);

    this.open = 0;          // 0 folded, 1 spread
    this.target = 0;
    this.seal = 0;          // lock flash while the trial is unfinished
    this.showcase = 0;      // held open by the unlock cutscene
    this.time = 0;
    this.qualityName = null;
    this.sparksOn = 0;

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uOpacity: { value: 0.62 },
        uHot: { value: new THREE.Color(0xffa649) },
        uCold: { value: new THREE.Color(0xff4a12) },
      },
      vertexShader: WING_VERT,
      fragmentShader: WING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    // the web between the feathers is dimmer than the feathers themselves
    this.membraneMat = this.mat.clone();
    this.membraneMat.uniforms.uOpacity.value = 0.20;

    this.wings = [];
    this.buildWings(quality);

    // the seal: a rune ring that blinks when the locked wings try to answer
    const sealMat = new THREE.MeshBasicMaterial({
      color: 0xffb45c, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.sealMat = sealMat;
    this.sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 40), sealMat);
    this.sealRing.position.set(0, 0.0, -0.10);
    this.sealRing.rotation.x = Math.PI * 0.5;
    this.sealGroup = new THREE.Group();
    this.sealGroup.add(this.sealRing);
    const glyphGeo = new THREE.OctahedronGeometry(0.028, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const m = new THREE.Mesh(glyphGeo, sealMat);
      m.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0);
      this.sealGroup.add(m);
    }
    this.sealGroup.position.set(0, 0.40, -0.28);
    spine.add(this.sealGroup);

    // motes at the tips and the updraft under the feet
    this.tipSparks = new Sparks(this.group, {
      count: quality.wingSparks || 90, color: 0xffb060, size: 0.085,
      center: new THREE.Vector3(0, 0.28, -0.34), spread: new THREE.Vector3(3.1, 0.5, 1.1),
      rise: 0.5, drift: new THREE.Vector3(0, 0, -1.1), life: 1.0,
    });
    this.footSparks = new Sparks(root, {
      count: quality.footSparks || 110, color: 0xff9a44, size: 0.075,
      center: new THREE.Vector3(0, 0.22, 0.0), spread: new THREE.Vector3(1.1, 0.16, 1.1),
      rise: 2.6, drift: new THREE.Vector3(0, 0, -0.6), life: 1.3,
    });
  }

  buildWings(quality) {
    this.qualityName = quality.wingTier || 'medium';
    for (const w of this.wings) {
      w.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      this.group.remove(w.group);
    }
    this.wings = [];
    const n = quality.wingFeathers || 5;
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.rotation.y = side * -0.30;
      g.rotation.z = side * 0.06;
      // a dim web under the feathers fills the gaps near the shoulder
      const web = new THREE.Mesh(featherGeometry(1.30, 0.66, 0.50), this.membraneMat);
      web.rotation.z = side * 0.34;
      web.rotation.y = side * -0.34;
      web.position.set(0, -0.01, -0.03);
      web.scale.x = side;
      web.frustumCulled = false;
      g.add(web);
      // inner feathers are shorter, the outer ones carry the span
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0 : i / (n - 1);
        const len = 1.08 + 0.78 * Math.sin(k * Math.PI * 0.64);
        const width = 0.18 + 0.12 * (1 - k);
        const geo = featherGeometry(len, width, 0.30 + 0.30 * k);
        const mesh = new THREE.Mesh(geo, this.mat);
        mesh.rotation.z = side * (0.01 + k * 0.68);
        mesh.rotation.x = side * (i % 2 ? 0.07 : -0.07) * (0.35 + k);
        mesh.rotation.y = side * (-0.10 - 0.26 * k);
        // roots staggered down the shoulder blade so the wing has an arm
        mesh.position.set(side * (-0.03 - k * 0.11), 0.04 - k * 0.07, -0.01 - k * 0.02);
        mesh.scale.x = side;
        mesh.frustumCulled = false;
        g.add(mesh);
      }
      this.group.add(g);
      this.wings.push({ group: g, side });
    }
  }

  applyQuality(quality) {
    const tier = quality.wingTier || 'medium';
    if (tier !== this.qualityName) this.buildWings(quality);
    const want = quality.wingSparks || 90;
    if (this.tipSparks && this.tipSparks.count !== want) {
      // cheap enough to rebuild the two clouds on a tier change
      this.tipSparks.points.parent.remove(this.tipSparks.points);
      this.footSparks.points.parent.remove(this.footSparks.points);
      this.tipSparks = new Sparks(this.group, {
        count: want, color: 0xffb060, size: 0.085,
        center: new THREE.Vector3(0, 0.28, -0.34), spread: new THREE.Vector3(3.1, 0.5, 1.1),
        rise: 0.5, drift: new THREE.Vector3(0, 0, -1.1), life: 1.0,
      });
      this.footSparks = new Sparks(this.root, {
        count: quality.footSparks || 110, color: 0xff9a44, size: 0.075,
        center: new THREE.Vector3(0, 0.22, 0.0), spread: new THREE.Vector3(1.1, 0.16, 1.1),
        rise: 2.6, drift: new THREE.Vector3(0, 0, -0.6), life: 1.3,
      });
    }
  }

  // bring the wings and their sparks in front of the compiler once at boot so
  // their shaders are built while the loading screen is up
  warm() {
    this.group.visible = true;
    for (const w of this.wings) { w.group.visible = true; w.group.scale.setScalar(0.01); }
    this.tipSparks.points.visible = true;
    this.footSparks.points.visible = true;
  }

  unwarm() {
    for (const w of this.wings) w.group.visible = false;
    this.tipSparks.points.visible = false;
    this.footSparks.points.visible = false;
  }

  // the trial is not done: the wings answer with a blink of the seal instead
  showSeal() {
    this.seal = 1;
  }

  setDeployed(on) {
    this.target = on ? 1 : 0;
  }

  update(dt, ctx = {}) {
    this.time += dt;
    const want = Math.max(this.target, this.showcase);
    this.open += (want - this.open) * (1 - Math.exp(-7.5 * dt));
    if (this.open < 0.001 && want === 0) this.open = 0;

    const u = this.mat.uniforms;
    u.uTime.value = this.time;
    u.uOpen.value = this.open;
    u.uOpacity.value = 0.28 + 0.32 * Math.min(1, (ctx.speed || 0) / 14);
    const mu = this.membraneMat.uniforms;
    mu.uTime.value = u.uTime.value;
    mu.uOpen.value = u.uOpen.value;
    mu.uOpacity.value = u.uOpacity.value * 0.36;

    const t = this.time;
    const flap = Math.sin(t * 3.1) * 0.055 + Math.sin(t * 7.3) * 0.012;
    for (const w of this.wings) {
      const s = w.side;
      // folded back while shut, spread wide while flying
      w.group.rotation.z = s * (0.62 + 0.55 * flap) * (1 - this.open);
      w.group.rotation.y = s * (-0.30 - 0.10 * this.open - Math.sin(t * 3.1 + s) * 0.05 * this.open);
      const sc = 0.20 + 0.80 * this.open;
      w.group.scale.set(sc, sc, sc);
      w.group.visible = this.open > 0.004;
    }

    const fly = this.open * (0.45 + 0.55 * Math.min(1, (ctx.speed || 0) / 16));
    this.tipSparks.update(dt, fly * 0.9);
    this.footSparks.update(dt, this.open * (ctx.glide ? 1 : 0.25));

    if (this.seal > 0.001) {
      this.seal -= dt * 1.7;
      const k = Math.max(0, Math.sin(Math.min(1, this.seal) * Math.PI));
      this.sealMat.opacity = k * 0.85;
      this.sealGroup.rotation.z += dt * 2.4;
      this.sealGroup.scale.setScalar(0.9 + k * 0.25);
      this.sealGroup.visible = true;
    } else {
      this.sealGroup.visible = false;
    }
  }

  get openAmount() { return this.open; }
}
