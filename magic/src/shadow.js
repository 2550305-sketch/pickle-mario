// Two-step shadow cascades: a tight near box for crisp feet-on-the-ground contact
// shadows and a wide box that carries tree and rock shadows out to the meadow.
// The sun light itself no longer casts; these two lights only exist to hold a
// depth map (their intensity is 0), and every lit material samples both maps
// itself so the cascade edge can be blended instead of cut.
import * as THREE from '../vendor/three.module.min.js';

const CONFIG = {
  // ultra: no realtime shadow cascades at all (both lights stay off)
  ultra: [],
  low: [
    { size: 26, map: 1024, bias: -0.00035, normalBias: 0.03, radius: 1.4 },
  ],
  medium: [
    { size: 30, map: 1024, bias: -0.00030, normalBias: 0.025, radius: 1.5 },
    { size: 100, map: 1024, bias: -0.00060, normalBias: 0.07, radius: 1.8 },
  ],
  high: [
    { size: 32, map: 2048, bias: -0.00025, normalBias: 0.022, radius: 1.5 },
    { size: 118, map: 2048, bias: -0.00055, normalBias: 0.07, radius: 1.9 },
  ],
};

export const CASCADE_GLSL = /* glsl */`
  uniform sampler2D acShadow0;
  uniform sampler2D acShadow1;
  uniform mat4 acShadowMat0;
  uniform mat4 acShadowMat1;
  uniform vec2 acShadowSize0;
  uniform vec2 acShadowSize1;
  uniform float acShadowBias0;
  uniform float acShadowBias1;
  uniform float acShadowRad0;
  uniform float acShadowRad1;
  uniform float acShadowSplit;
  uniform float acShadowReady;

  float acUnpack(vec4 v) {
    return dot(v, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0));
  }

  float acSample(sampler2D map, mat4 m, vec2 size, vec3 wp, float bias, float rad) {
    vec4 sc = m * vec4(wp, 1.0);
    sc.xyz /= sc.w;
    sc.z += bias;
    if (sc.x <= 0.002 || sc.x >= 0.998 || sc.y <= 0.002 || sc.y >= 0.998 || sc.z >= 1.0) return 1.0;
    vec2 tex = rad / size;
    float sum = step(sc.z, acUnpack(texture2D(map, sc.xy)));
    sum += step(sc.z, acUnpack(texture2D(map, sc.xy + vec2(tex.x, 0.0))));
    sum += step(sc.z, acUnpack(texture2D(map, sc.xy - vec2(tex.x, 0.0))));
    sum += step(sc.z, acUnpack(texture2D(map, sc.xy + vec2(0.0, tex.y))));
    sum += step(sc.z, acUnpack(texture2D(map, sc.xy - vec2(0.0, tex.y))));
    // the box border fades out instead of drawing a hard line across the meadow
    vec2 e = abs(sc.xy * 2.0 - 1.0);
    float fade = 1.0 - smoothstep(0.86, 0.995, max(e.x, e.y));
    return mix(1.0, sum * 0.2, fade);
  }

  // n is the surface normal: lifting the lookup along it removes acne on cloth
  // and on the thin grass cards, where a depth bias alone is never enough
  float acCascadeShadow(vec3 wp, vec3 n) {
    if (acShadowReady < 0.5) return 1.0;
    float d = length(wp - cameraPosition);
    float w = smoothstep(acShadowSplit * 0.78, acShadowSplit, d);
    float s0 = acSample(acShadow0, acShadowMat0, acShadowSize0, wp + n * 0.055, acShadowBias0, acShadowRad0);
    if (w <= 0.001) return s0;
    float s1 = acSample(acShadow1, acShadowMat1, acShadowSize1, wp + n * 0.17, acShadowBias1, acShadowRad1);
    return mix(s0, s1, w);
  }
`;

export class ShadowCascades {
  constructor(scene, tierName = 'high') {
    // always build the full rig; a lower tier just turns the extra cascade off,
    // so switching quality at runtime never leaves a shader without its map
    const full = CONFIG.high;
    const cfg = full;
    this.cfg = cfg;
    this.lights = [];
    this.ready = false;
    for (let i = 0; i < cfg.length; i++) {
      const c = cfg[i];
      // intensity 0: the light exists only to own a shadow map
      const light = new THREE.DirectionalLight(0xffffff, 0);
      light.castShadow = true;
      light.shadow.mapSize.set(c.map, c.map);
      const cam = light.shadow.camera;
      cam.left = -c.size; cam.right = c.size; cam.top = c.size; cam.bottom = -c.size;
      cam.near = 1;
      cam.far = c.size * 4 + 260;
      cam.updateProjectionMatrix();
      light.shadow.bias = c.bias;
      light.shadow.normalBias = c.normalBias;
      light.shadow.radius = c.radius;
      scene.add(light);
      const target = new THREE.Object3D();
      scene.add(target);
      light.target = target;
      this.lights.push({ light, target, cfg: c });
    }

    const near = cfg[0];
    this.uniforms = {
      acShadow0: { value: null },
      acShadow1: { value: null },
      acShadowMat0: { value: new THREE.Matrix4() },
      acShadowMat1: { value: new THREE.Matrix4() },
      acShadowSize0: { value: new THREE.Vector2(near.map, near.map) },
      acShadowSize1: { value: new THREE.Vector2((cfg[1] || near).map, (cfg[1] || near).map) },
      acShadowBias0: { value: near.bias },
      acShadowBias1: { value: (cfg[1] || near).bias },
      acShadowRad0: { value: near.radius },
      acShadowRad1: { value: (cfg[1] || near).radius },
      acShadowSplit: { value: (cfg[1] ? near.size * 0.86 : 1e6) },
      acShadowReady: { value: 0 },
    };
    this._patched = new Set();
    this.applyTier(tierName);
  }

  applyTier(tierName) {
    const cfg = CONFIG[tierName] !== undefined ? CONFIG[tierName] : CONFIG.high;
    this.lights.forEach((entry, i) => {
      const n = cfg[i] || null;
      const { light } = entry;
      const on = !!n;
      light.castShadow = on;
      if (!on) { light.shadow.map?.dispose(); light.shadow.map = null; return; }
      const cam = light.shadow.camera;
      if (cam.right !== n.size) {
        cam.left = -n.size; cam.right = n.size; cam.top = n.size; cam.bottom = -n.size;
        cam.near = 1; cam.far = n.size * 4 + 260;
        cam.updateProjectionMatrix();
      }
      if (light.shadow.mapSize.x !== n.map) {
        light.shadow.mapSize.set(n.map, n.map);
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
      light.shadow.bias = n.bias;
      light.shadow.radius = n.radius;
      if (this.uniforms) {
        if (i === 0) { this.uniforms.acShadowSize0.value.set(n.map, n.map); this.uniforms.acShadowBias0.value = n.bias; this.uniforms.acShadowRad0.value = n.radius; }
        else { this.uniforms.acShadowSize1.value.set(n.map, n.map); this.uniforms.acShadowBias1.value = n.bias; this.uniforms.acShadowRad1.value = n.radius; }
      }
    });
    if (this.uniforms) {
      this.uniforms.acShadowSplit.value = cfg[1] ? (cfg[0].size * 0.86) : 1e6;
    }
    this.tier = tierName;
  }

  update(dir, target) {
    for (const { light, target: tgt, cfg } of this.lights) {
      const dist = cfg.size * 2.4 + 70;
      tgt.position.copy(target);
      light.position.copy(target).addScaledVector(dir, dist);
      tgt.updateMatrixWorld();
      light.updateMatrixWorld();
    }
    // the maps are created on the first shadow pass; until then keep shadows off
    const l0 = this.lights[0];
    if (l0 && l0.light.castShadow && l0.light.shadow.map) {
      this.uniforms.acShadow0.value = l0.light.shadow.map.texture;
      this.uniforms.acShadowMat0.value.copy(l0.light.shadow.matrix);
      const l1 = this.lights[1];
      if (l1 && l1.light.castShadow && l1.light.shadow.map) {
        this.uniforms.acShadow1.value = l1.light.shadow.map.texture;
        this.uniforms.acShadowMat1.value.copy(l1.light.shadow.matrix);
      }
      this.uniforms.acShadowReady.value = 1;
      this.ready = true;
    }
  }

  setTier(tierName) { this.applyTier(tierName); }

  // patch one standard/physical material so it multiplies its direct light by the cascades
  patch(material) {
    if (!material || material.isShaderMaterial) return material;
    if (!material.isMeshStandardMaterial && !material.isMeshPhysicalMaterial) return material;
    if (this._patched.has(material)) return material;
    this._patched.add(material);
    const prev = material.onBeforeCompile;
    const uniforms = this.uniforms;
    material.onBeforeCompile = (shader, renderer) => {
      if (prev) prev(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 vAcWorld;\nvarying vec3 vAcNormal;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 acW = vec4(transformed, 1.0);
        vec3 acN = objectNormal;
        #ifdef USE_INSTANCING
          acW = instanceMatrix * acW;
          acN = mat3(instanceMatrix) * acN;
        #endif
        vAcWorld = (modelMatrix * acW).xyz;
        vAcNormal = normalize(mat3(modelMatrix) * acN);`
      );
      shader.fragmentShader = 'varying vec3 vAcWorld;\nvarying vec3 vAcNormal;\n' + shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + CASCADE_GLSL)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float acSh = acCascadeShadow(vAcWorld, normalize(vAcNormal) * (gl_FrontFacing ? 1.0 : -1.0));
          reflectedLight.directDiffuse *= acSh;
          reflectedLight.directSpecular *= acSh;`);
    };
    const prevKey = material.customProgramCacheKey ? material.customProgramCacheKey() : 'std';
    material.customProgramCacheKey = () => prevKey + '|acshadow2';
    material.needsUpdate = true;
    return material;
  }

  patchScene(root) {
    root.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) this.patch(m);
    });
  }
}
