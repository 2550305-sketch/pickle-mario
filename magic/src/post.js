// HDR post: bloom, depth-based AO, sun shafts, ACES tone mapping, grade and FXAA.
import * as THREE from '../vendor/three.module.min.js';

const quadVert = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const brightFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform float uThreshold;
  uniform float uKnee;
  void main(){
    vec3 c = texture2D(tSrc, vUv).rgb;
    float l = max(c.r, max(c.g, c.b));
    float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = soft * soft / (4.0 * uKnee + 1e-4);
    float contrib = max(soft, l - uThreshold) / max(l, 1e-4);
    gl_FragColor = vec4(c * contrib, 1.0);
  }
`;

const blurFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 uDir;
  void main(){
    vec3 sum = texture2D(tSrc, vUv).rgb * 0.2270270270;
    sum += texture2D(tSrc, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
    sum += texture2D(tSrc, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
    sum += texture2D(tSrc, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
    sum += texture2D(tSrc, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// ---------------------------------------------------------------- SSAO
const aoFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uProjInv;
  uniform mat4 uProj;
  uniform vec2 uRes;
  uniform float uRadius;
  uniform float uBias;
  uniform int uSamples;
  uniform float uFrame;

  vec3 viewPos(vec2 uv){
    float d = texture2D(tDepth, uv).x;
    vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main(){
    float raw = texture2D(tDepth, vUv).x;
    if (raw >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 P = viewPos(vUv);
    vec3 Px = viewPos(vUv + vec2(1.0 / uRes.x, 0.0));
    vec3 Py = viewPos(vUv + vec2(0.0, 1.0 / uRes.y));
    vec3 N = normalize(cross(Px - P, Py - P));
    if (dot(N, normalize(-P)) < 0.0) N = -N;

    float rnd = hash(vUv * 917.0 + fract(uFrame) * 31.0) * 6.2831;
    float occ = 0.0;
    const int MAXS = 16;
    for (int i = 0; i < MAXS; i++) {
      if (i >= uSamples) break;
      float fi = float(i);
      float a = rnd + fi * 2.39996;
      float rad = uRadius * (0.35 + 0.65 * hash(vec2(fi, uFrame)));
      vec3 dir = vec3(cos(a), sin(a), 0.0);
      // hemisphere in view space
      vec3 h = normalize(dir + N * (0.7 + 0.6 * hash(vec2(fi * 3.1, 7.7))));
      if (dot(h, N) < 0.0) h = -h;
      vec3 S = P + h * rad;
      vec4 cs = uProj * vec4(S, 1.0);
      vec2 suv = cs.xy / cs.w * 0.5 + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      float sd = texture2D(tDepth, suv).x;
      vec3 SP = viewPos(suv);
      float diff = (P.z - SP.z);           // positive when the sample point is in front
      float rangeCheck = smoothstep(0.0, 1.0, uRadius / max(0.0001, abs(diff)));
      if (sd < 0.99999 && SP.z >= P.z + uBias) occ += rangeCheck;
    }
    float ao = 1.0 - occ / float(uSamples);
    gl_FragColor = vec4(clamp(ao, 0.0, 1.0));
  }
`;

const aoBlurFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tAO;
  uniform vec2 uDir;
  void main(){
    float sum = 0.0, wsum = 0.0;
    for (int i = -3; i <= 3; i++) {
      float w = exp(-float(i * i) / 6.0);
      sum += texture2D(tAO, vUv + uDir * float(i)).r * w;
      wsum += w;
    }
    gl_FragColor = vec4(sum / wsum);
  }
`;

// ---------------------------------------------------------- sun shafts
const shaftFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform vec2 uSun;       // screen uv of the sun
  uniform float uAspect;
  uniform float uStrength;
  void main(){
    vec2 delta = (vUv - uSun) * (0.92 / 14.0);
    float mask = step(0.99998, texture2D(tDepth, vUv).x);
    float sum = 0.0;
    vec2 uv = vUv;
    float decay = 1.0;
    for (int i = 0; i < 14; i++) {
      uv -= delta;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float m = step(0.99998, texture2D(tDepth, uv).x);
      sum += m * decay;
      decay *= 0.93;
    }
    float d = length((vUv - uSun) * vec2(uAspect, 1.0));
    float falloff = smoothstep(1.25, 0.0, d);
    gl_FragColor = vec4(vec3(sum / 14.0 * falloff * mask * uStrength), 1.0);
  }
`;

const finalFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tBloom0;
  uniform sampler2D tBloom1;
  uniform sampler2D tBloom2;
  uniform sampler2D tBloom3;
  uniform sampler2D tAO;
  uniform sampler2D tShafts;
  uniform float uAOStrength;
  uniform float uShaftStrength;
  uniform float uExposure;
  uniform float uBloom;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uTime;
  uniform float uSat;
  uniform float uContrast;
  uniform float uChroma;

  vec3 RRTAndODTFit(vec3 v){
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  vec3 aces(vec3 color){
    const mat3 IN = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
    const mat3 OUT = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
    color = IN * (color / 0.6);
    color = RRTAndODTFit(color);
    color = OUT * color;
    return clamp(color, 0.0, 1.0);
  }
  vec3 toSRGB(vec3 c){
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  void main(){
    vec2 uv = vUv;
    vec2 d = uv - 0.5;
    float r2 = dot(d, d);
    vec2 off = d * r2 * uChroma;
    vec3 col;
    col.r = texture2D(tScene, uv + off).r;
    col.g = texture2D(tScene, uv).g;
    col.b = texture2D(tScene, uv - off).b;

    // ambient occlusion darkens the crevices but never crushes them to black
    float ao = texture2D(tAO, uv).r;
    ao = mix(1.0, max(ao, 0.5), uAOStrength);
    col *= mix(1.0, ao, 0.9);
    col = mix(col, col * vec3(0.72, 0.78, 0.92), (1.0 - ao) * 0.35);

    vec3 bloom = texture2D(tBloom0, uv).rgb * 0.42
               + texture2D(tBloom1, uv).rgb * 0.30
               + texture2D(tBloom2, uv).rgb * 0.20
               + texture2D(tBloom3, uv).rgb * 0.14;
    col += bloom * uBloom;
    col += vec3(1.0, 0.82, 0.58) * texture2D(tShafts, uv).r * uShaftStrength;

    col *= uExposure;
    col = aces(col);

    col = (col - 0.5) * uContrast + 0.5;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // filmic lift: the darkest tones keep a cool cast instead of crushing to black
    float toe = 1.0 - smoothstep(0.0, 0.32, lum);
    col += vec3(0.030, 0.034, 0.048) * toe;
    col = mix(vec3(lum), col, uSat);
    col = mix(col, col * vec3(0.90, 0.97, 1.10), (1.0 - col.g) * 0.26);
    col = mix(col, col * vec3(1.07, 1.0, 0.92), max(0.0, col.r - col.b) * 0.18);

    float vig = smoothstep(1.0, 0.32, length(d) * 1.3);
    col *= mix(1.0, vig, uVignette);

    float g = hash(uv * vec2(1920.0, 1080.0) + fract(uTime) * 91.7) - 0.5;
    col += g * uGrain * (0.35 + 0.65 * (1.0 - lum));

    col = clamp(col, 0.0, 1.0);
    gl_FragColor = vec4(toSRGB(col), 1.0);
  }
`;

const fxaaFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  void main(){
    vec3 rgbNW = texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    vec3 rgbNE = texture2D(tSrc, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    vec3 rgbSW = texture2D(tSrc, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    vec3 rgbSE = texture2D(tSrc, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    vec3 rgbM  = texture2D(tSrc, vUv).rgb;
    vec3 luma = vec3(0.299, 0.587, 0.114);
    float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma);
    float lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
    float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
    vec3 rgbA = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
                       texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
    vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tSrc, vUv + dir * -0.5).rgb +
                                     texture2D(tSrc, vUv + dir * 0.5).rgb);
    float lB = dot(rgbB, luma);
    gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
  }
`;

// ultra-low stand: one pass from the 8-bit scene target to the canvas —
// ACES + sRGB + a light vignette, no bloom, AO, shafts or FXAA
const minimalFrag = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform float uExposure;
  vec3 RRTAndODTFit(vec3 v){
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  vec3 aces(vec3 color){
    const mat3 IN = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
    const mat3 OUT = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
    color = IN * (color / 0.6);
    color = RRTAndODTFit(color);
    color = OUT * color;
    return clamp(color, 0.0, 1.0);
  }
  vec3 toSRGB(vec3 c){
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  }
  void main(){
    vec3 col = texture2D(tScene, vUv).rgb;
    col = aces(col * uExposure);
    vec2 d = vUv - 0.5;
    col *= 1.0 - 0.30 * dot(d, d);
    gl_FragColor = vec4(toSRGB(clamp(col, 0.0, 1.0)), 1.0);
  }
`;

class FSQuad {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  render(renderer, material, target) {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }
}

export class PostFX {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.quality = quality;
    this.quad = new FSQuad();
    this.exposure = 1.0;
    this.bloomStrength = quality.bloom;
    this.vignette = 0.44;
    this.grain = 0.012;
    this.sat = 0.88;
    this.contrast = 1.05;
    this.chroma = 0.0016;
    this.time = 0;
    this.aoStrength = quality.ao ? 0.42 : 0;
    this.shaftStrength = quality.shafts ? 1.0 : 0;
    this.frameIdx = 0;
    this.renderScale = quality.renderScale;

    const rtOpts = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false };
    this.bright = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.bloom = []; this.bloomTmp = [];
    for (let i = 0; i < 4; i++) {
      this.bloom.push(new THREE.WebGLRenderTarget(1, 1, rtOpts));
      this.bloomTmp.push(new THREE.WebGLRenderTarget(1, 1, rtOpts));
    }
    this.aoRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.aoTmp = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.shaftRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.ldrRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });

    this.brightMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: brightFrag,
      uniforms: { tSrc: { value: null }, uThreshold: { value: quality.bloomThreshold }, uKnee: { value: 0.55 } },
      depthTest: false, depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: blurFrag,
      uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: aoFrag,
      uniforms: {
        tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() },
        uProj: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2() },
        uRadius: { value: 1.15 },
        uBias: { value: 0.02 },
        uSamples: { value: quality.aoSamples || 8 },
        uFrame: { value: 0 },
      },
      depthTest: false, depthWrite: false,
    });
    this.aoBlurMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: aoBlurFrag,
      uniforms: { tAO: { value: null }, uDir: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.shaftMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: shaftFrag,
      uniforms: {
        tDepth: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) },
        uAspect: { value: 1 }, uStrength: { value: 1 },
      },
      depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: finalFrag,
      uniforms: {
        tScene: { value: null },
        tBloom0: { value: null }, tBloom1: { value: null },
        tBloom2: { value: null }, tBloom3: { value: null },
        tAO: { value: null }, tShafts: { value: null },
        uAOStrength: { value: this.aoStrength },
        uShaftStrength: { value: this.shaftStrength },
        uExposure: { value: this.exposure },
        uBloom: { value: this.bloomStrength },
        uVignette: { value: this.vignette },
        uGrain: { value: this.grain },
        uTime: { value: 0 },
        uSat: { value: this.sat },
        uContrast: { value: this.contrast },
        uChroma: { value: this.chroma },
      },
      depthTest: false, depthWrite: false,
    });
    this.fxaaMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: fxaaFrag,
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.minimalMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: minimalFrag,
      uniforms: { tScene: { value: null }, uExposure: { value: 1.06 } },
      depthTest: false, depthWrite: false,
    });
  }

  // the ultra-low stand: scene target -> canvas in a single fullscreen pass
  renderMinimal(renderer, tex) {
    this.minimalMat.uniforms.tScene.value = tex;
    this.minimalMat.uniforms.uExposure.value = this.exposure * 1.06;
    this.quad.render(renderer, this.minimalMat, null);
  }

  setSceneTarget(rt) { this.sceneRT = rt; }

  setSize(w, h) {
    this.width = w; this.height = h;
    const bw = Math.max(1, Math.round(w * 0.5)), bh = Math.max(1, Math.round(h * 0.5));
    this.bright.setSize(bw, bh);
    for (let i = 0; i < 4; i++) {
      const ww = Math.max(1, Math.round(bw / Math.pow(2, i)));
      const hh = Math.max(1, Math.round(bh / Math.pow(2, i)));
      this.bloom[i].setSize(ww, hh);
      this.bloomTmp[i].setSize(ww, hh);
    }
    this.aoRT.setSize(bw, bh);
    this.aoTmp.setSize(bw, bh);
    this.shaftRT.setSize(bw, bh);
    this.ldrRT.setSize(w, h);
    this.aoMat.uniforms.uRes.value.set(bw, bh);
  }

  // sunUv: screen space position of the sun (may be outside 0..1)
  render(camera, sunUv, sunVisible) {
    const r = this.renderer;
    if (!this.sceneRT) return;
    const q = this.quad;
    this.frameIdx++;

    // ---- ambient occlusion from the depth buffer
    const depthTex = this.sceneRT.depthTexture;
    const useAO = this.quality.ao && depthTex;
    if (useAO) {
      const u = this.aoMat.uniforms;
      u.tDepth.value = depthTex;
      u.uProjInv.value.copy(camera.projectionMatrixInverse);
      u.uProj.value.copy(camera.projectionMatrix);
      u.uFrame.value = (this.frameIdx % 64) * 0.37;
      u.uRadius.value = this.quality.aoRadius || 1.15;
      q.render(r, this.aoMat, this.aoRT);
      // two cheap bilateral passes (horizontal + vertical)
      this.aoBlurMat.uniforms.tAO.value = this.aoRT.texture;
      this.aoBlurMat.uniforms.uDir.value.set(1 / this.aoRT.width, 0);
      q.render(r, this.aoBlurMat, this.aoTmp);
      this.aoBlurMat.uniforms.tAO.value = this.aoTmp.texture;
      this.aoBlurMat.uniforms.uDir.value.set(0, 1 / this.aoRT.height);
      q.render(r, this.aoBlurMat, this.aoRT);
    }

    // ---- sun shafts
    if (this.shaftStrength > 0 && useAO && sunVisible) {
      this.shaftMat.uniforms.tDepth.value = depthTex;
      this.shaftMat.uniforms.uSun.value.copy(sunUv);
      this.shaftMat.uniforms.uAspect.value = this.aoRT.width / this.aoRT.height;
      this.shaftMat.uniforms.uStrength.value = sunVisible;
      q.render(r, this.shaftMat, this.shaftRT);
    }

    // ---- bloom
    let bloomOn = this.quality.bloom > 0 && this.bloomStrength > 0.001;
    if (bloomOn) {
      this.brightMat.uniforms.tSrc.value = this.sceneRT.texture;
      q.render(r, this.brightMat, this.bright);
      let src = this.bright.texture;
      for (let i = 0; i < 4; i++) {
        const w = this.bloom[i].width, h = this.bloom[i].height;
        this.blurMat.uniforms.tSrc.value = src;
        this.blurMat.uniforms.uDir.value.set(1 / w, 0);
        q.render(r, this.blurMat, this.bloomTmp[i]);
        this.blurMat.uniforms.tSrc.value = this.bloomTmp[i].texture;
        this.blurMat.uniforms.uDir.value.set(0, 1 / h);
        q.render(r, this.blurMat, this.bloom[i]);
        src = this.bloom[i].texture;
      }
    }

    const u = this.finalMat.uniforms;
    u.tScene.value = this.sceneRT.texture;
    u.tBloom0.value = this.bloom[0].texture;
    u.tBloom1.value = this.bloom[1].texture;
    u.tBloom2.value = this.bloom[2].texture;
    u.tBloom3.value = this.bloom[3].texture;
    u.tAO.value = useAO ? this.aoRT.texture : null;
    u.tShafts.value = (this.shaftStrength > 0 && sunVisible) ? this.shaftRT.texture : null;
    u.uAOStrength.value = useAO ? this.aoStrength : 0;
    u.uShaftStrength.value = (this.shaftStrength > 0 && sunVisible) ? this.shaftStrength * 1.1 : 0;
    u.uBloom.value = bloomOn ? this.bloomStrength : 0;
    u.uExposure.value = this.exposure;
    u.uTime.value = this.time;

    if (this.quality.fxaa) {
      q.render(r, this.finalMat, this.ldrRT);
      this.fxaaMat.uniforms.tSrc.value = this.ldrRT.texture;
      this.fxaaMat.uniforms.uTexel.value.set(1 / this.ldrRT.width, 1 / this.ldrRT.height);
      q.render(r, this.fxaaMat, null);
    } else {
      q.render(r, this.finalMat, null);
    }
  }
}
