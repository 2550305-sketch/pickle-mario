// The lake: a mirrored planar reflection, depth-tinted water and shoreline foam.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { waterNormals } from './textures.js';
import { ATMOS_PARS } from './atmos.js';

const waterVert = /* glsl */`
  varying vec3 vWorld;
  varying vec4 vRefl;
  uniform mat4 uTextureMatrix;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vRefl = uTextureMatrix * wp;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const waterFrag = /* glsl */`
  precision highp float;
  varying vec3 vWorld;
  varying vec4 vRefl;
  uniform sampler2D tRefl;
  uniform sampler2D tDepthMap;
  uniform sampler2D tNormalA;
  uniform sampler2D tNormalB;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform vec3 uSkyColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uCamPos;
  uniform float uDepthSize;
  uniform vec2 uDepthCenter;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform float uReflStrength;

  ${ATMOS_PARS}

  vec3 sampleNormal(sampler2D tex, vec2 uv) {
    vec3 n = texture2D(tex, uv).xyz * 2.0 - 1.0;
    return vec3(n.x, n.z, n.y);
  }

  void main() {
    vec2 uvA = vWorld.xz * 0.028 + vec2(uTime * 0.012, uTime * 0.007);
    vec2 uvB = vWorld.xz * 0.071 - vec2(uTime * 0.018, -uTime * 0.011);
    vec3 n1 = sampleNormal(tNormalA, uvA);
    vec3 n2 = sampleNormal(tNormalB, uvB * 1.6);
    vec3 N = normalize(vec3(n1.x + n2.x * 0.6, 1.0, n1.z + n2.z * 0.6));

    vec3 V = normalize(uCamPos - vWorld);
    float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 4.5);

    vec2 depthUV = (vWorld.xz - uDepthCenter) / uDepthSize + 0.5;
    float depth = texture2D(tDepthMap, depthUV).r * 32.0;
    depth = max(depth, 0.0);

    vec2 ruv = vRefl.xy / max(vRefl.w, 0.0001);
    ruv += N.xz * 0.018 * (0.4 + clamp(depth * 0.2, 0.0, 1.0));
    vec3 refl = texture2D(tRefl, clamp(ruv, vec2(0.001), vec2(0.999))).rgb;

    vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 7.0, depth));
    body *= 0.85 + 0.3 * clamp(depth * 0.4, 0.0, 1.0);

    float spec = pow(max(dot(reflect(-uSunDir, N), V), 0.0), 220.0);
    vec3 specCol = uSunColor * spec * 2.4 * uSunIntensity;

    // foam where the water meets the shore, and a thin white wash line
    float edge = smoothstep(0.5, 0.0, depth);
    float bands = 0.5 + 0.5 * sin(depth * 26.0 - uTime * 1.6 + n1.x * 5.0);
    float foam = edge * smoothstep(0.55, 0.95, bands * 0.65 + edge * 0.45) * 0.55;
    foam += smoothstep(0.08, 0.0, depth) * 0.35;

    vec3 col = mix(body, refl, clamp(fres * uReflStrength, 0.0, 1.0));
    col += specCol;
    col = mix(col, vec3(0.92, 0.95, 0.97) * 0.85, clamp(foam, 0.0, 1.0) * 0.7);

    // the lake surface is fogged by the same air as the shore it meets; the
    // mirror pass itself runs without it, so distance is never counted twice
    col = atmosphere(col, vWorld);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Water {
  constructor(scene, quality, depthMap, env) {
    this.quality = quality;
    this.atmos = env.atmos || null;
    this.enabledReflection = quality.reflection > 0;
    this.size = 430;   // the lake only: the continent is far bigger than a puddle
    this.rtSize = quality.reflection;

    // a disc that only spans the basin, so no square corner of lake ever
    // hangs over the land at the new continent scale
    const geo = new THREE.CircleGeometry(this.size * 0.5, 64, 0, Math.PI * 2);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      tRefl: { value: null },
      tDepthMap: { value: depthMap.texture },
      tNormalA: { value: waterNormals(256, 3, 2.4) },
      tNormalB: { value: waterNormals(256, 7, 1.6) },
      uTextureMatrix: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uSunIntensity: { value: 1 },
      uSkyColor: { value: new THREE.Color(0.4, 0.5, 0.7) },
      uFogColor: { value: env.fogColor },
      uFogDensity: { value: WORLD.fogDensity },
      uCamPos: { value: new THREE.Vector3() },
      uDepthSize: { value: depthMap.size },
      uDepthCenter: { value: new THREE.Vector2(depthMap.center ? depthMap.center.x : 0, depthMap.center ? depthMap.center.z : 0) },
      uShallow: { value: new THREE.Color(0.10, 0.30, 0.30) },
      uDeep: { value: new THREE.Color(0.024, 0.072, 0.098) },
      uReflStrength: { value: 1 },
      ...(env.atmos ? env.atmos.uniforms : {}),
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: waterVert,
      fragmentShader: waterFrag,
      uniforms: this.uniforms,
      transparent: false,
      depthWrite: true,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(WORLD.lake.x, WORLD.waterLevel, WORLD.lake.z);
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.scene = scene;

    if (this.enabledReflection) {
      this.rt = new THREE.WebGLRenderTarget(this.rtSize, Math.round(this.rtSize * 0.62), {
        type: THREE.HalfFloatType,
        colorSpace: THREE.LinearSRGBColorSpace,
        depthBuffer: true,
      });
      this.uniforms.tRefl.value = this.rt.texture;
      this.mirrorCam = new THREE.PerspectiveCamera();
      this.textureMatrix = new THREE.Matrix4();
      this._bias = new THREE.Matrix4().set(
        0.5, 0, 0, 0.5,
        0, 0.5, 0, 0.5,
        0, 0, 0.5, 0.5,
        0, 0, 0, 1
      );
      this._clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WORLD.waterLevel);
      this._q = new THREE.Vector4();
      this._reflPos = new THREE.Vector3();
      this._look = new THREE.Vector3();
      this._target = new THREE.Vector3();
      this._rot = new THREE.Matrix4();
    }
  }

  // the mirror pass re-renders the whole valley at the lake's shore: when the lake
  // is out of view (another quarter of the continent, or behind a ridge) there is
  // nothing to mirror and the pass is skipped entirely
  lakeVisible(camera) {
    if (!this._frustum) {
      this._frustum = new THREE.Frustum();
      this._projScreen = new THREE.Matrix4();
      this._sphere = new THREE.Sphere(new THREE.Vector3(WORLD.lake.x, WORLD.waterLevel, WORLD.lake.z), this.size * 0.5 + 6);
    }
    camera.updateMatrixWorld();
    this._projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);
    return this._frustum.intersectsSphere(this._sphere);
  }

  renderReflection(renderer, camera, hideList) {
    if (!this.enabledReflection || !this.rt) return;
    const y = WORLD.waterLevel;
    const mc = this.mirrorCam;
    mc.copy(camera);
    // mirrored eye
    const camPos = camera.getWorldPosition(this._reflPos);
    mc.position.set(camPos.x, 2 * y - camPos.y, camPos.z);
    // mirrored forward/up
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    fwd.y *= -1; up.y *= -1;
    this._target.copy(mc.position).add(fwd);
    mc.up.copy(up);
    mc.lookAt(this._target);
    mc.updateMatrixWorld();
    mc.projectionMatrix.copy(camera.projectionMatrix);

    // oblique near plane so nothing under the water leaks into the mirror
    this.textureMatrix.copy(this._bias)
      .multiply(mc.projectionMatrix)
      .multiply(mc.matrixWorldInverse);
    this.uniforms.uTextureMatrix.value.copy(this.textureMatrix);

    const plane = this._clipPlane.clone().applyMatrix4(mc.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = mc.projectionMatrix;
    const q = this._q;
    q.x = (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    cp.multiplyScalar(2.0 / cp.dot(q));
    pm.elements[2] = cp.x;
    pm.elements[6] = cp.y;
    pm.elements[10] = cp.z + 1.0 - 0.003;
    pm.elements[14] = cp.w;
    mc.projectionMatrixInverse.copy(pm).invert();

    const hidden = [this.mesh, ...hideList];
    const prevVisible = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const prevRT = renderer.getRenderTarget();
    // the atmosphere is applied once, on the water surface itself
    const atm = this.atmos && this.atmos.uniforms.uAtmEnabled;
    if (atm) atm.value = 0;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, mc);
    renderer.setRenderTarget(prevRT);
    if (atm) atm.value = 1;
    hidden.forEach((o, i) => { o.visible = prevVisible[i]; });
  }

  update(dt, camera, env) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCamPos.value.copy(camera.position);
    if (env) {
      this.uniforms.uSunDir.value.copy(env.sunDir);
      this.uniforms.uSunColor.value.copy(env.sunColor);
      this.uniforms.uSunIntensity.value = env.sunIntensity;
      this.uniforms.uSkyColor.value.copy(env.skyColor);
      this.uniforms.uFogColor.value.copy(env.fogColor);
      this.uniforms.uFogDensity.value = env.fogDensity;
    }
  }
}
