// Physically inspired single-scattering sky with procedural cloud decks, and
// the sun/ambient lights derived from it.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smoothstep } from './noise.js';

const _sc3 = new THREE.Color();

const skyVertex = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_Position.z = gl_Position.w;   // always the far plane
  }
`;

const skyFragment = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uTime;
  uniform float uTurbidity;
  uniform float uMieG;
  uniform float uSunPower;
  uniform float uCloudCover;
  uniform float uCloudHeight;
  uniform float uNightMix;
  uniform float uNightDark;
  uniform int uSteps;
  uniform int uCloudOct;
  uniform float uCloudLayers;

  const float PI = 3.14159265359;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 6; i++) {
      if (i >= uCloudOct) break;
      s += a * vnoise(p);
      p = p * 2.03 + vec2(17.1, 9.3);
      a *= 0.5;
    }
    return s;
  }

  // stars: one point per cell of a dense 3D grid, only after the sun is gone
  float starField(vec3 d) {
    vec3 p = d * 185.0;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = fract(sin(dot(id, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
    if (h < 0.9855) return 0.0;
    vec3 c = vec3(fract(h * 97.0), fract(h * 31.7), fract(h * 57.3)) - 0.5;
    float dd = length(f - c * 0.8);
    float bright = 0.35 + 0.65 * fract(h * 17.0);
    return smoothstep(0.20, 0.0, dd) * bright;
  }

  vec3 atmosphere(vec3 rd) {
    const float Rp = 6371e3;
    const float Ra = 6471e3;
    const vec3 betaR = vec3(5.2e-6, 12.4e-6, 24.8e-6);
    float betaM = 21e-6 * uTurbidity;
    vec3 ro = vec3(0.0, Rp + 120.0, 0.0);
    float b = dot(ro, rd);
    float c = dot(ro, ro) - Ra * Ra;
    float disc = b * b - c;
    if (disc < 0.0) return vec3(0.0);
    float t0 = max(0.0, -b - sqrt(disc));
    float t1 = -b + sqrt(disc);
    float seg = (t1 - t0) / float(uSteps);
    vec3 sumR = vec3(0.0), sumM = vec3(0.0);
    float odR = 0.0, odM = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uSteps) break;
      vec3 p = ro + rd * (t0 + seg * (float(i) + 0.5));
      float h = length(p) - Rp;
      float dR = exp(-max(h, 0.0) / 8200.0) * seg;
      float dM = exp(-max(h, 0.0) / 1300.0) * seg;
      vec3 tau = betaR * (odR + dR * 0.5) + betaM * 1.15 * (odM + dM * 0.5);
      vec3 att = exp(-tau);
      float mu = dot(normalize(p - ro), uSunDir);
      float pr = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
      float pm = (1.0 - uMieG * uMieG) / (4.0 * PI * pow(max(0.001, 1.0 + uMieG * uMieG - 2.0 * uMieG * mu), 1.5));
      sumR += att * betaR * dR * pr;
      sumM += att * betaM * dM * pm;
      odR += dR; odM += dM;
    }
    return (sumR + sumM) * uSunPower;
  }

  // one drifting cloud deck projected onto a flat altitude inside the sky
  float cloudDeck(vec3 rd, float height, float scale, float coverage, float soft, vec2 wind, out float shade) {
    shade = 1.0;
    if (rd.y < 0.004) return 0.0;
    float t = height / rd.y;
    vec2 uv = rd.xz * t * scale + wind * uTime;
    float n = fbm(uv);
    float a = smoothstep(coverage, coverage + soft, n);
    // edge light: sample slightly toward the sun for a self-shadow look
    vec2 sunOff = normalize(uSunDir.xz + vec2(0.0001)) * 0.055;
    float n2 = fbm(uv + sunOff);
    shade = clamp(0.55 + (n - n2) * 5.0, 0.18, 1.25);
    a *= smoothstep(0.004, 0.11, rd.y);
    return a;
  }

  void main() {
    vec3 rd = normalize(vDir);
    vec3 col = atmosphere(rd);

    // faint night airglow so the sky is never pure black
    col += vec3(0.012, 0.017, 0.032) * uNightMix;

    float sunDot = max(dot(rd, uSunDir), 0.0);

    // ---------- clouds ----------
    float cov = 0.0;
    vec3 cloudCol = vec3(0.0);
    if (uCloudLayers > 0.5) {
      float sh1 = 1.0;
      float a1 = cloudDeck(rd, uCloudHeight, 0.00165, uCloudCover, 0.19, vec2(0.0042, 0.0019), sh1);
      float sh2 = 1.0;
      float a2 = cloudDeck(rd, uCloudHeight * 1.9, 0.00095, uCloudCover + 0.08, 0.24, vec2(0.0060, 0.0028), sh2);
      if (uCloudLayers < 1.5) a2 = 0.0;

      vec3 litBase = mix(vec3(0.60, 0.65, 0.76), vec3(1.10, 1.06, 1.0), smoothstep(0.02, 0.35, uSunDir.y));
      litBase *= 0.6 + 0.85 * smoothstep(-0.05, 0.25, uSunDir.y);
      vec3 sunWarm = uSunColor;
      vec3 cloudShadow = mix(vec3(0.30, 0.35, 0.46), litBase * 0.62, 0.5);
      vec3 c1 = mix(cloudShadow, litBase * 1.12, clamp(sh1, 0.0, 1.25));
      c1 = mix(c1, c1 * 0.84 + sunWarm * 0.42, pow(sunDot, 6.0) * 0.9);
      c1 = mix(c1, sunWarm * 0.55, pow(1.0 - abs(rd.y), 6.0) * 0.22);
      // the undersides of low clouds are darker
      c1 *= 1.0 - 0.35 * smoothstep(0.42, 0.0, rd.y);
      vec3 c2 = mix(cloudShadow, litBase * 1.02, clamp(sh2, 0.0, 1.25));
      c2 = mix(c2, c2 * 0.88 + sunWarm * 0.26, pow(sunDot, 8.0) * 0.65);
      c2 *= 1.0 - 0.25 * smoothstep(0.42, 0.0, rd.y);

      float a = clamp(a1 + a2 * 0.75, 0.0, 1.0);
      cloudCol = mix(c2, c1, a1 / max(a, 0.001));
      cov = a;
    }

    // ---------- sun disc and glow ----------
    float disc = smoothstep(0.99955, 0.99988, sunDot);
    float glow = pow(sunDot, 350.0) * 0.9 + pow(sunDot, 22.0) * 0.16;
    vec3 sunAdd = (uSunColor * (disc * 42.0 + glow)) * smoothstep(-0.08, 0.06, uSunDir.y);

    // moon: opposite the sun, only in the night half
    float moonDot = max(dot(rd, -uSunDir), 0.0);
    float moon = smoothstep(0.9993, 0.9997, moonDot) * uNightMix;
    vec3 moonAdd = vec3(0.85, 0.9, 1.0) * moon * 3.2;

    col = mix(col, cloudCol, cov);
    // deep night: the air itself and the clouds sink to a blue-black hour
    col = mix(col, col * vec3(0.13, 0.18, 0.36), uNightDark);
    col += sunAdd * (1.0 - cov * 0.92);
    col += moonAdd * (1.0 - cov * 0.9);
    // a faint band of the galaxy and a field of stars, only deep in the night
    float band = smoothstep(0.55, 0.0, abs(rd.y - 0.22)) * uNightMix;
    col += vec3(0.036, 0.044, 0.075) * band * (0.5 + 0.5 * vnoise(rd.xz * 9.0 + rd.y * 4.0));
    col += vec3(0.92, 0.94, 1.0) * starField(rd) * uNightMix * smoothstep(-0.02, 0.12, rd.y) * (1.0 - cov * 0.75) * (1.5 + 1.1 * uNightDark);

    // horizon haze, hides the seam where the terrain ends
    float haze = pow(1.0 - clamp(rd.y, 0.0, 1.0), 8.0) * 0.40;
    vec3 hazeCol = mix(vec3(0.34, 0.42, 0.56), uSunColor * 0.72 + vec3(0.14, 0.11, 0.09), pow(sunDot, 3.0));
    hazeCol *= (0.3 + 0.7 * smoothstep(-0.1, 0.3, uSunDir.y));
    // at night the horizon band goes to dark navy instead of a grey glow
    hazeCol = mix(hazeCol, vec3(0.010, 0.017, 0.040), uNightDark * 0.90);
    col = mix(col, hazeCol, haze * (1.0 - cov * 0.6));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class SkySystem {
  constructor(scene, quality, renderer) {
    this.quality = quality;
    this.renderer = renderer;
    this.probeScene = new THREE.Scene();
    this.probeCam = new THREE.PerspectiveCamera(70, 1, 0.1, 10);
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.88) },
      uTime: { value: 0 },
      uTurbidity: { value: 2.4 },
      uMieG: { value: 0.78 },
      uSunPower: { value: 18.0 },
      uCloudCover: { value: 0.46 },
      uCloudHeight: { value: 2600.0 },
      uCloudLayers: { value: quality.cloudLayers },
      uCloudOct: { value: quality.cloudOctaves },
      uSteps: { value: quality.skySteps },
      uNightMix: { value: 0 },
      uNightDark: { value: 0 },
    };
    const geo = new THREE.SphereGeometry(1, 40, 24);
    const mat = new THREE.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.scale.setScalar(100);
    scene.add(this.mesh);

    // lights
    this.sun = new THREE.DirectionalLight(0xffe9c9, 3.0);
    // shadowing is done by the cascade rig in shadow.js; this light only lights
    this.sun.castShadow = false;
    this.sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
    const sc = this.sun.shadow.camera;
    sc.near = 20; sc.far = 300;
    sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.4; // soft PCF edge
    scene.add(this.sun);
    this.sunTarget = new THREE.Object3D();
    scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;

    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x4a3d2a, 0.9);
    scene.add(this.hemi);

    // cool bounce from the opposite side of the sun so shadowed shapes keep their form
    this.fill = new THREE.DirectionalLight(0x9fc2ff, 0.55);
    this.fill.castShadow = false;
    scene.add(this.fill);
    this.fillTarget = new THREE.Object3D();
    scene.add(this.fillTarget);
    this.fill.target = this.fillTarget;

    // hand tuned palette used for fog and the far mountain tint
    this.fogColor = new THREE.Color();
    this.ambientSky = new THREE.Color();
    this.dayT = 0.62;
    this._fogDirty = true;
    this._probeTime = 0;
    this._probeDayT = undefined;
    this._initTod = false;
    // scratch objects: the hour is recomputed many times a second while it flows,
    // so the sky keeps its working colours and vectors instead of building new ones
    this._c = {
      warm: new THREE.Color(1.0, 0.42, 0.16), white: new THREE.Color(1.0, 0.96, 0.9), moonCol: new THREE.Color(0.55, 0.68, 1.0),
      sunC: new THREE.Color(), lightC: new THREE.Color(), hemi: new THREE.Color(0x6d86ab), fill: new THREE.Color(0x7fa6e0),
      dayFog: new THREE.Color(0.62, 0.72, 0.86), duskFog: new THREE.Color(0.92, 0.55, 0.38), night: new THREE.Color(0.012, 0.019, 0.046),
    };
    this._dir = new THREE.Vector3();
    this._lightDir = new THREE.Vector3();
    this.setTimeOfDay(this.dayT);
  }

  // render a few pixels of the sky at the horizon and use them as the fog colour,
  // so distant land melts into exactly the same haze the sky has
  probeFog() {
    const r = this.renderer;
    if (!r) return;
    if (!this.probeRT) {
      this.probeRT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.UnsignedByteType, depthBuffer: false });
      this.probeBuf = new Uint8Array(8 * 8 * 4);
    }
    const parent = this.mesh.parent;
    const keepPos = this.mesh.position.clone();
    this.mesh.position.set(0, 0, 0);
    this.probeScene.add(this.mesh);
    const az = Math.atan2(this.sunDir.x, this.sunDir.z) + 2.35;
    const dir = new THREE.Vector3(Math.sin(az), 0.035, Math.cos(az));
    this.probeCam.position.set(0, 0, 0);
    this.probeCam.lookAt(dir);
    this.probeCam.updateMatrixWorld();
    const prevRT = r.getRenderTarget();
    r.setRenderTarget(this.probeRT);
    r.clear();
    r.render(this.probeScene, this.probeCam);
    r.readRenderTargetPixels(this.probeRT, 0, 0, 8, 8, this.probeBuf);
    r.setRenderTarget(prevRT);
    if (parent) parent.add(this.mesh);
    this.mesh.position.copy(keepPos);
    let rr = 0, gg = 0, bb = 0, n = 0;
    for (let y = 1; y < 7; y++) {
      for (let x = 1; x < 7; x++) {
        const i = (y * 8 + x) * 4;
        rr += this.probeBuf[i]; gg += this.probeBuf[i + 1]; bb += this.probeBuf[i + 2]; n++;
      }
    }
    const col = this.fogColor.setRGB(rr / n / 255, gg / n / 255, bb / n / 255);
    // the air scatters more light toward the eye than a single-scattering probe reports
    col.multiplyScalar(1.45);
    col.r = Math.min(col.r, 0.88); col.g = Math.min(col.g, 0.9); col.b = Math.min(col.b, 0.94);
    // a touch of desaturation keeps haze from looking like milk
    const lum = col.r * 0.3 + col.g * 0.5 + col.b * 0.2;
    col.lerp(_sc3.setRGB(lum, lum, lum), 0.18);
    // deep night: the haze is a dark navy, never a bright grey horizon
    const nm = this.nightMix || 0;
    if (nm > 0.01) col.lerp(this._c.night, 0.88 * nm);
    this.ambientSky.copy(col);
    this._probeDayT = this.dayT;
  }

  tickFog(renderer) {
    if (!this._fogDirty) return false;
    this._fogDirty = false;
    this.probeFog();
    return true;
  }

  // dayT is a full 24h day: 0 = midnight, 0.25 = 6am, 0.5 = noon, 0.75 = 6pm
  setTimeOfDay(t) {
    const nextT = ((t % 1) + 1) % 1;
    // frame() calls this every frame with the same hour: nothing to recompute until it moves
    if (this._initTod && Math.abs(nextT - this.dayT) < 1e-6) return this.uniforms.uSunDir.value;
    // the fog probe renders the sky and reads it back: that stalls the GPU, so it
    // only runs when the hour has moved by a good few minutes (about 1.3 s of flow),
    // not every eighth of a second while the sun is drifting
    const moved = this._probeDayT === undefined || Math.abs(nextT - this._probeDayT) >= 0.008;
    this.dayT = nextT;
    const hour = this.dayT * 24;
    const elevDeg = 68 * Math.sin(((hour - 6) / 12) * Math.PI);
    const az = ((hour - 12) / 24) * Math.PI * 2 + 0.9;
    const el = THREE.MathUtils.degToRad(elevDeg);
    const dir = this._dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    this.uniforms.uSunDir.value.copy(dir);
    this.sunElevation = elevDeg;

    const low = smoothstep(0.35, 0.0, dir.y);            // near the horizon
    const nightMix = smoothstep(0.04, -0.14, dir.y);     // sun below the horizon
    this.nightMix = nightMix;
    const c = this._c;
    const sunC = c.sunC.copy(c.white).lerp(c.warm, low * 0.92);
    const lightC = c.lightC.copy(sunC).lerp(c.moonCol, nightMix);
    this.uniforms.uSunColor.value.copy(lightC);
    this.uniforms.uNightMix.value = nightMix;
    this.uniforms.uNightDark.value = Math.pow(nightMix, 1.25);
    this.uniforms.uSunPower.value = lerp(42, 15, smoothstep(0.0, 0.45, dir.y)) * (1 - 0.86 * nightMix) + 1.5 * nightMix;
    this.uniforms.uTurbidity.value = lerp(3.6, 2.2, smoothstep(0.0, 0.5, dir.y));

    // one shadow-casting light: the sun by day, the moon by night
    const lightDir = this._lightDir.copy(dir);
    if (nightMix > 0.5) lightDir.copy(dir).multiplyScalar(-1).setY(Math.max(0.32, -dir.y));
    lightDir.normalize();
    this.lightDir = lightDir;
    const dayScale = smoothstep(-0.09, 0.14, dir.y);
    // golden hour: the sun sits in the haze but still pours warm light over the valley
    const golden = smoothstep(0.34, 0.02, dir.y) * smoothstep(-0.16, -0.02, dir.y);
    this.sun.color.copy(lightC);
    // moonlight is a thin cold key, not a second sun
    this.sun.intensity = dayScale * (2.60 + 0.7 * golden) + nightMix * 0.40;
    this.hemi.color.copy(c.hemi).lerp(sunC, low * 0.5 + 0.10 * (1 - nightMix));
    if (nightMix > 0.001) this.hemi.color.multiplyScalar(1 - 0.42 * nightMix);
    this.hemi.groundColor.setRGB(0.30, 0.25, 0.17).multiplyScalar(1 - nightMix * 0.86);
    this.hemi.intensity = lerp(1.62, 0.86, low) * (1 - nightMix * 0.86) + 0.055;
    this.fill.color.copy(c.fill).multiplyScalar(1 - 0.35 * nightMix);
    this.fill.intensity = lerp(0.86, 0.56, low) * (1 - nightMix * 0.88) + 0.025;

    // fog / horizon colour, matched to the sky by eye before the probe refines it
    this.fogColor.copy(c.dayFog).lerp(c.duskFog, low * 0.85).lerp(c.night, nightMix * 0.95);
    this.ambientSky.copy(this.fogColor);
    this._initTod = true;
    if (moved) this._fogDirty = true;
    return dir;
  }

  get sunDir() { return this.uniforms.uSunDir.value; }

  update(dt, camera, target) {
    this.uniforms.uTime.value += dt;
    this.mesh.position.copy(camera.position);
    // keep the light's shadow box around the player
    const d = this.lightDir || this.sunDir;
    this.sunTarget.position.copy(target);
    this.sun.position.copy(target).addScaledVector(d, 140);
    this.sun.position.y += 6;
    this.fillTarget.position.copy(target);
    this.fill.position.copy(target).addScaledVector(d, -90).setY(target.y + 60);
  }
}
