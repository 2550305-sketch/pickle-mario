// The rising air of the glowcap grove: the columns of draught that stand over
// the spore pool and over the great caps, and the motes that climb them.
//
// The columns are drawn as one shader each (a swirling, scrolling band of air
// with no hard silhouette), the motes spiral up inside them from a seed in the
// vertex shader, and the ring on the ground tells the mage where the air begins.
// What the air actually does to the mage is decided in mushroom.js (liftAt) and
// applied in player.js: under the ether wings it carries him up, without them it
// only takes some of his weight.
import * as THREE from '../vendor/three.module.min.js';

const COLUMN_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vN;
  void main(){
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const COLUMN_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uPower;
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vN;
  void main(){
    vec3 toEye = normalize(cameraPosition - vW);
    // the wall of the column is air, not glass: it is faintest at the silhouette
    float facing = abs(dot(normalize(vN), toEye));
    float body = pow(facing, 1.6);
    // two spiral bands climbing at different rates read as a turning draught
    float a = vUv.x * 6.2831853;
    float s1 = sin(a * 3.0 - vUv.y * 16.0 + uTime * 2.6);
    float s2 = sin(a * 5.0 - vUv.y * 27.0 + uTime * 3.7 + 1.7);
    float bands = 0.45 + 0.30 * s1 + 0.20 * s2;
    // the air is bright where it leaves the ground and dies out at the top
    float foot = smoothstep(0.0, 0.10, vUv.y);
    float head = 1.0 - smoothstep(0.55, 1.0, vUv.y);
    float a2 = body * bands * foot * head * uPower * 0.55;
    if (a2 < 0.002) discard;
    gl_FragColor = vec4(uColor * a2, a2);
  }
`;

const MOTE_VERT = /* glsl */`
  attribute float aSeed;
  uniform float uTime;
  uniform float uHeight;
  uniform float uRadius;
  uniform float uPixel;
  uniform float uPower;
  varying float vA;
  varying float vSeed;
  void main(){
    float h = fract(aSeed + uTime * (0.10 + aSeed * 0.08));
    float ang = aSeed * 6.2831853 + uTime * (0.55 + aSeed * 0.5) + h * 5.0;
    float r = 0.25 + (0.85 - 0.35 * h) * (0.4 + 0.6 * fract(aSeed * 7.13));
    vec3 p = vec3(cos(ang) * uRadius * r, h * uHeight, sin(ang) * uRadius * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (0.55 + aSeed * 0.9) * uPixel * 220.0 / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
    // fade in at the foot, out at the crown
    vA = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.65, 1.0, h)) * uPower;
    vSeed = aSeed;
  }
`;
const MOTE_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform sampler2D uMap;
  varying float vA;
  varying float vSeed;
  void main(){
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = t.a * vA;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * a * 1.4, a);
  }
`;

function softDot(size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = (x / size) * 2 - 1, ny = (y / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const a = Math.max(0, 1 - r) ** 1.7;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TIER = {
  ultra: { motes: 8, columns: 2, ring: false },
  low: { motes: 26, columns: 2, ring: true },
  medium: { motes: 54, columns: 3, ring: true },
  high: { motes: 86, columns: 3, ring: true },
};

export class Updraft {
  constructor(scene, field, tier, sites = []) {
    this.scene = scene;
    this.field = field;
    this.tierName = TIER[tier] ? tier : 'medium';
    this.cfg = TIER[this.tierName];
    this.sites = sites;
    this.time = 0;
    this.state = { columns: 0, motes: 0, here: 0, power: 0 };
    this.root = new THREE.Group();
    this.root.name = 'updrafts';
    scene.add(this.root);
    this.dotTex = softDot(48);
    this.columns = [];
    for (const s of sites) this._buildColumn(s);
    this.setTier(this.tierName);
  }

  _buildColumn(s) {
    const col = new THREE.Color(s.colour || 0x8bffdf);
    const geo = new THREE.CylinderGeometry(1, 0.86, 1, 26, 1, true);
    const mat = new THREE.ShaderMaterial({
      vertexShader: COLUMN_VERT, fragmentShader: COLUMN_FRAG,
      uniforms: {
        uColor: { value: col.clone() }, uTime: { value: 0 }, uPower: { value: 0 },
      },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(s.x, s.baseY + s.height * 0.5, s.z);
    mesh.scale.set(s.radius, s.height, s.radius);
    mesh.frustumCulled = true;
    mesh.renderOrder = 5;
    this.root.add(mesh);

    // the motes climbing the same column
    const n = 120;
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) seeds[i] = Math.random();
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, s.height * 0.5, 0), s.height);
    const pmat = new THREE.ShaderMaterial({
      vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
      uniforms: {
        uTime: { value: 0 }, uHeight: { value: s.height }, uRadius: { value: s.radius * 0.82 },
        uPixel: { value: 1 }, uPower: { value: 1 }, uColor: { value: col.clone() },
        uMap: { value: this.dotTex },
      },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const points = new THREE.Points(pg, pmat);
    points.position.set(s.x, s.baseY, s.z);
    points.frustumCulled = true;
    this.root.add(points);

    // the ring on the ground: this is where the air begins
    const ringGeo = new THREE.RingGeometry(s.radius * 0.86, s.radius * 0.98, 44);
    const ringMat = new THREE.MeshBasicMaterial({
      color: col.clone(), transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    const gy = this.field ? this.field.sample(s.x, s.z) : s.baseY;
    ring.position.set(s.x, Math.max(gy, s.baseY) + 0.10, s.z);
    this.root.add(ring);

    this.columns.push({ site: s, mesh, mat, points, pmat, ring, ringMat });
  }

  setTier(tier) {
    const name = TIER[tier] ? tier : 'medium';
    this.tierName = name;
    this.cfg = TIER[name];
    for (let i = 0; i < this.columns.length; i++) {
      const on = i < this.cfg.columns;
      const c = this.columns[i];
      c.mesh.visible = on;
      c.points.visible = on;
      c.ring.visible = on && this.cfg.ring;
    }
    this.state.columns = Math.min(this.columns.length, this.cfg.columns);
  }

  setPixelRatio(r) {
    for (const c of this.columns) c.pmat.uniforms.uPixel.value = r;
  }

  update(dt, ctx = {}) {
    // `here` is the lift the grove's field reports at the mage's feet: the same
    // number the player physics uses, so the whoosh and the climb agree
    const here = ctx.lift || 0;
    this.state.here = +here.toFixed(2);
    const cam = ctx.camera;
    this.time += dt;
    for (const c of this.columns) {
      const s = c.site;
      let p = ctx.night ? 0.30 + 0.45 * Math.min(1, ctx.night) : 0.30;
      // the column the mage stands in flares around him
      if (cam) {
        const d = Math.hypot(cam.position.x - s.x, cam.position.z - s.z);
        p *= 0.55 + 0.45 * (1 - Math.min(1, d / 120));
      }
      if (here > 0.4 && cam) {
        const d = Math.hypot(cam.position.x - s.x, cam.position.z - s.z);
        if (d < s.radius * 2.2) p *= 1.35;
      }
      c.mat.uniforms.uTime.value = this.time;
      c.mat.uniforms.uPower.value = p;
      c.pmat.uniforms.uTime.value = this.time;
      // the motes only stream while the air is doing something
      c.pmat.uniforms.uPower.value = 0.35 + 0.55 * p;
      c.ringMat.opacity = 0.05 + 0.12 * p;
      c.points.visible = c.mesh.visible;
    }
    this.state.motes = this.columns.filter((c) => c.points.visible).length * 120;
    this.state.power = +(0.30 + 0.45 * (ctx.night || 0)).toFixed(3);
  }

  snapshot() {
    return {
      columns: this.state.columns, motes: this.state.motes,
      here: this.state.here, power: this.state.power,
      sites: this.columns.map((c) => ({
        id: c.site.id, x: +c.site.x.toFixed(1), z: +c.site.z.toFixed(1),
        baseY: +c.site.baseY.toFixed(1), height: c.site.height, radius: +c.site.radius.toFixed(1),
        lift: c.site.lift, visible: c.mesh.visible,
      })),
    };
  }
}
