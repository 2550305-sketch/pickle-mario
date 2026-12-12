// Heightfield + chunked LOD terrain with a procedurally splatted ground shader.
import * as THREE from '../vendor/three.module.min.js';
import { terrainHeight, WORLD, biomeWeights } from './world.js';
import { grassDetail, dirtDetail, rockDetail, macroMask } from './textures.js';
import { smoothstep } from './noise.js';

const HALF = WORLD.size / 2;        // 600
const TILE = 60;                    // metres per terrain tile
const TN = 20;                      // tiles per side
const LOD_CELLS = [40, 22, 10, 4];   // vertex cells per tile at each LOD
const LOD_DIST = [150, 320, 620];   // metres

// ---------------------------------------------------------------- heightfield
export class TerrainField {
  constructor(res = 900) {
    this.res = res;                       // cells across the world
    this.cell = WORLD.size / res;
    this.n = res + 1;
    this.h = new Float32Array(this.n * this.n);
    this.ready = false;
    this._cursor = 0;
  }

  // fills rows incrementally; returns 0..1 progress, 1 when finished
  buildChunk(rows = 48) {
    if (this.ready) return 1;
    const end = Math.min(this.n, this._cursor + rows);
    for (let j = this._cursor; j < end; j++) {
      const z = -HALF + j * this.cell;
      for (let i = 0; i < this.n; i++) {
        this.h[j * this.n + i] = terrainHeight(-HALF + i * this.cell, z);
      }
    }
    this._cursor = end;
    if (end >= this.n) this.ready = true;
    return this._cursor / this.n;
  }

  sample(x, z) {
    if (!this.ready) return terrainHeight(x, z);
    const fx = (x + HALF) / this.cell;
    const fz = (z + HALF) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.res || fz >= this.res) return terrainHeight(x, z);
    const i = fx | 0, j = fz | 0;
    const tx = fx - i, tz = fz - j;
    const n = this.n, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1];
    const c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  normal(x, z, out = new THREE.Vector3()) {
    const e = this.cell;
    const hL = this.sample(x - e, z), hR = this.sample(x + e, z);
    const hD = this.sample(x, z - e), hU = this.sample(x, z + e);
    out.set(hL - hR, 2 * e, hD - hU).normalize();
    return out;
  }

  slope(x, z) {
    const n = this.normal(x, z, _tmpN);
    return 1 - n.y;
  }

  // water depth texture: red = metres below the water line / 32, clamped
  depthTexture(res = 1024) {
    const size = WORLD.size * 1.35;
    const data = new Uint8Array(res * res * 4);
    for (let j = 0; j < res; j++) {
      const z = (j / (res - 1) - 0.5) * size;
      for (let i = 0; i < res; i++) {
        const x = (i / (res - 1) - 0.5) * size;
        const h = this.sample(x, z);
        const depth = Math.max(0, -h);
        const k = (j * res + i) * 4;
        const v = Math.min(255, (depth / 32) * 255);
        data[k] = v; data[k + 1] = Math.min(255, Math.max(0, (h / 300) * 255)); data[k + 2] = 0; data[k + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return { texture: t, size, res };
  }
}
const _tmpN = new THREE.Vector3();

// ------------------------------------------------------------------ geometry
function lodOf(dist) {
  if (dist < LOD_DIST[0]) return 0;
  if (dist < LOD_DIST[1]) return 1;
  if (dist < LOD_DIST[2]) return 2;
  return 3;
}

function makeSkirtGeometry(field, tiles, cells) {
  const C = cells;
  const per = (C + 1) * (C + 1);
  const edge = (C + 1);
  const skirtVerts = 4 * edge;
  const totalV = tiles.length * (per + skirtVerts);
  const idxPerTile = C * C * 6 + 4 * C * 6;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const idx = new Uint32Array(tiles.length * idxPerTile);

  let vo = 0, io = 0;
  const step = TILE / C;
  const skirtDrop = Math.max(0.9, step * 3.2);
  for (const t of tiles) {
    const x0 = t.tx * TILE - HALF;
    const z0 = t.tz * TILE - HALF;
    const base = vo;
    for (let j = 0; j <= C; j++) {
      const z = z0 + j * step;
      for (let i = 0; i <= C; i++) {
        const x = x0 + i * step;
        const y = field.sample(x, z);
        const n = field.normal(x, z, _tmpN);
        const k = vo * 3;
        pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
        nrm[k] = n.x; nrm[k + 1] = n.y; nrm[k + 2] = n.z;
        vo++;
      }
    }
    for (let j = 0; j < C; j++) {
      for (let i = 0; i < C; i++) {
        const a = base + j * (C + 1) + i;
        const b = a + 1, c = a + (C + 1), d = c + 1;
        idx[io++] = a; idx[io++] = c; idx[io++] = b;
        idx[io++] = b; idx[io++] = c; idx[io++] = d;
      }
    }
    // skirts on the four sides, dropped so neighbouring LODs never show a crack
    const edges = [
      { verts: [], dir: 0 },
      { verts: [], dir: 1 },
      { verts: [], dir: 2 },
      { verts: [], dir: 3 },
    ];
    for (let i = 0; i <= C; i++) {
      edges[0].verts.push(base + i);                     // z0 side
      edges[1].verts.push(base + C * (C + 1) + i);       // z1 side
      edges[2].verts.push(base + i * (C + 1));           // x0 side
      edges[3].verts.push(base + i * (C + 1) + C);       // x1 side
    }
    for (const e of edges) {
      const start = vo;
      for (const v of e.verts) {
        const k = vo * 3, sk = v * 3;
        pos[k] = pos[sk]; pos[k + 1] = pos[sk + 1] - skirtDrop; pos[k + 2] = pos[sk + 2];
        nrm[k] = nrm[sk]; nrm[k + 1] = nrm[sk + 1]; nrm[k + 2] = nrm[sk + 2];
        vo++;
      }
      for (let i = 0; i < C; i++) {
        const a = e.verts[i], b = e.verts[i + 1];
        const c = start + i, d = start + i + 1;
        idx[io++] = a; idx[io++] = c; idx[io++] = b;
        idx[io++] = b; idx[io++] = c; idx[io++] = d;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, vo * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm.subarray(0, vo * 3), 3));
  g.setIndex(new THREE.BufferAttribute(idx.subarray(0, io), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 4000);
  return g;
}

// -------------------------------------------------------------- biome map
export function makeBiomeTexture(res = 512) {
  const data = new Uint8Array(res * res * 4);
  const w = { meadow: 1, forest: 0, desert: 0 };
  for (let j = 0; j < res; j++) {
    const z = (j / (res - 1) - 0.5) * WORLD.size;
    for (let i = 0; i < res; i++) {
      const x = (i / (res - 1) - 0.5) * WORLD.size;
      biomeWeights(x, z, w);
      const k = (j * res + i) * 4;
      data[k] = Math.min(255, w.meadow * 255);
      data[k + 1] = Math.min(255, w.forest * 255);
      data[k + 2] = Math.min(255, w.desert * 255);
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// -------------------------------------------------------------------- splat
export function makeTerrainMaterial(tex, roadTex, biomeTex) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.97, metalness: 0.0, dithering: true,
  });
  mat.onBeforeCompile = (shader) => {
    mat.userData.shader = shader;
    shader.uniforms.tGrass = { value: tex.grass };
    shader.uniforms.tDirt = { value: tex.dirt };
    shader.uniforms.tRock = { value: tex.rock };
    shader.uniforms.tMacro = { value: tex.macro };
    shader.uniforms.tRoad = { value: roadTex };
    shader.uniforms.uRoadSize = { value: 1200.0 };
    shader.uniforms.tBiome = { value: biomeTex };
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uRockRelief = { value: 1.0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNrm = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        varying vec3 vWNrm;
        uniform sampler2D tGrass; uniform sampler2D tDirt; uniform sampler2D tRock; uniform sampler2D tMacro;
        uniform sampler2D tRoad; uniform float uRoadSize;
        uniform sampler2D tBiome;

        vec3 triplanar(sampler2D tex, vec3 p, vec3 n, float scale) {
          vec3 bw = pow(abs(n), vec3(5.0));
          bw /= max(0.0001, bw.x + bw.y + bw.z);
          vec3 cx = texture2D(tex, p.zy * scale).rgb;
          vec3 cy = texture2D(tex, p.xz * scale).rgb;
          vec3 cz = texture2D(tex, p.xy * scale).rgb;
          return cx * bw.x + cy * bw.y + cz * bw.z;
        }
        float triHeight(sampler2D tex, vec3 p, vec3 n, float scale) {
          vec3 bw = pow(abs(n), vec3(5.0));
          bw /= max(0.0001, bw.x + bw.y + bw.z);
          float cx = texture2D(tex, p.zy * scale).a;
          float cy = texture2D(tex, p.xz * scale).a;
          float cz = texture2D(tex, p.xy * scale).a;
          return cx * bw.x + cy * bw.y + cz * bw.z;
        }
        uniform float uTime;
        uniform float uRockRelief;
        // filled by the colour pass below, read again when the normal is built
        float gRockW = 0.0;
        vec3 gRockN = vec3(0.0, 1.0, 0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 wp = vWPos.xz;
        float dcam = length(vWPos - cameraPosition);
        float farMix = smoothstep(70.0, 480.0, dcam);
        float slope = 1.0 - clamp(vWNrm.y, 0.0, 1.0);
        float macro1 = texture2D(tMacro, wp * 0.0031).r;
        float macro2 = texture2D(tMacro, wp * 0.0129 + 0.37).g;
        float macro3 = texture2D(tMacro, wp * 0.052 + 0.11).r;

        vec3 grassA = texture2D(tGrass, wp * 0.058).rgb;
        vec3 grassB = texture2D(tGrass, wp * 0.0125).rgb;
        vec3 grassC = texture2D(tGrass, wp * 0.19).rgb;
        vec3 gc = mix(mix(grassA, grassB, 0.45), grassC, 0.24);
        gc *= 0.52 + 0.52 * macro2;
        gc *= 0.90 + 0.2 * macro3;
        // sun-bleached patches and damp hollows
        gc = mix(gc, gc * vec3(1.20, 1.08, 0.68), smoothstep(0.52, 0.86, macro1) * 0.7);
        gc = mix(gc, gc * vec3(0.74, 0.98, 0.9), smoothstep(0.48, 0.12, macro1) * 0.55);
        // bare soil showing through where the meadow thins
        float soil = smoothstep(0.62, 0.9, macro3 * 0.55 + macro1 * 0.6) * 0.5;

        vec3 dirt = texture2D(tDirt, wp * 0.07).rgb * (0.82 + 0.4 * macro1);
        dirt = mix(dirt, texture2D(tDirt, wp * 0.021).rgb, 0.4);
        // rock is projected in three directions so cliffs never smear; the scale
        // follows the distance so the stone resolves the same near and far
        float rsc = mix(0.075, 0.016, farMix);
        vec3 rock = triplanar(tRock, vWPos, vWNrm, rsc) * (0.84 + 0.36 * macro3);
        rock = mix(rock, triplanar(tRock, vWPos, vWNrm, rsc * 0.28), 0.40);
        rock = mix(rock, triplanar(tRock, vWPos, vWNrm, rsc * 4.0), 0.20);

        float rockW = smoothstep(0.34, 0.66, slope);
        float dirtW = (1.0 - rockW) * smoothstep(0.24, 0.52, slope) * (0.30 + 0.40 * macro3);
        float sandW = (1.0 - rockW) * smoothstep(1.35, 0.3, vWPos.y) * smoothstep(0.34, 0.08, slope) * 0.9;
        // snow lies on the high shoulders: a ragged line, thinner on cut faces
        float snowAlt = vWPos.y + macro1 * 34.0 - 10.0;
        float snowW = smoothstep(128.0, 198.0, snowAlt) * (1.0 - smoothstep(0.52, 0.86, slope));
        snowW *= 0.55 + 0.45 * macro2;
        float grassW = max(0.0, 1.0 - rockW - dirtW - sandW - snowW);
        float wsum = rockW + dirtW + sandW + snowW + grassW;
        rockW /= wsum; dirtW /= wsum; sandW /= wsum; snowW /= wsum; grassW /= wsum;

        vec3 sand = mix(vec3(0.42, 0.37, 0.28), vec3(0.58, 0.51, 0.39), macro3) * (0.9 + 0.2 * macro2);
        vec3 snow = vec3(0.86, 0.90, 0.97) * (0.80 + 0.22 * macro2);
        // wind scours rock through the snow at the edge of a field
        snow = mix(snow, rock, smoothstep(0.62, 0.30, snowW) * 0.18 + smoothstep(0.55, 0.85, slope) * 0.25);
        gc = mix(gc, dirt, soil * grassW);
        // ground under the sward is shaded by it, which keeps the meadow from glowing
        gc *= mix(1.0, 0.80, grassW);
        vec3 col = gc * grassW + dirt * dirtW * 0.85 + rock * rockW + sand * sandW + snow * snowW;
        // keep the meadow from reading neon: pull a little saturation out
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(lum), col, 0.9);
        col *= 0.97;
        // aerial perspective: distance drains colour and contrast before the fog does
        float camDist = length(vWPos - cameraPosition);
        float aerial = clamp(1.0 - exp(-pow(camDist * 0.00105, 1.55)), 0.0, 1.0);
        float lum2 = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(col, mix(vec3(lum2), col, 0.55) * 1.02, aerial * 0.72);
        col = min(col, vec3(0.82));

        // biome palette: mossy forest floor, dry sand, open meadow
        vec3 biome = texture2D(tBiome, vWPos.xz / 1200.0 + 0.5).rgb;
        float bForest = biome.g;
        float bDesert = biome.b;
        if (bForest > 0.01) {
          vec3 leaf = texture2D(tDirt, wp * 0.11).rgb * vec3(0.46, 0.40, 0.28);
          vec3 moss = texture2D(tGrass, wp * 0.09).rgb * vec3(0.44, 0.62, 0.40);
          vec3 floorC = mix(leaf * 0.58, moss * 0.62, smoothstep(0.28, 0.72, macro2));
          gc = mix(gc, floorC, bForest * (0.55 + 0.4 * (1.0 - clamp(slope, 0.0, 1.0))));
          dirtW += bForest * 0.18;
        }
        if (bDesert > 0.01) {
          vec3 sandC = mix(vec3(0.46, 0.39, 0.27), vec3(0.58, 0.49, 0.35), macro3);
          sandC *= 0.92 + 0.18 * macro2;
          gc = mix(gc, sandC, bDesert * 0.92);
          sandW += bDesert * 0.4;
          rockW *= 1.0 - bDesert * 0.2;
        }

        // the road: compacted earth with gravel, worn edges and less grass
        vec2 ruv = vWPos.xz / uRoadSize + 0.5;
        float roadMask = texture2D(tRoad, ruv).r;
        float trailMask = texture2D(tRoad, ruv).g;
        float road = max(roadMask, trailMask * 0.86);
        if (road > 0.01) {
          vec3 gravel = texture2D(tDirt, wp * 0.18).rgb * 0.82;
          vec3 packed = mix(vec3(0.24, 0.20, 0.15), vec3(0.34, 0.28, 0.21), macro3);
          packed = mix(packed, gravel, 0.3);
          packed *= 0.88 + 0.28 * macro2;
          float edge = smoothstep(0.06, 0.45, road);
          col = mix(col, packed, edge * 0.94);
          // wheel-worn centre and a scatter of loose stones at the verge
          col = mix(col, col * 0.9, smoothstep(0.55, 0.95, road) * 0.35);
          grassW *= 1.0 - edge;
          rockW *= 1.0 - edge * 0.6;
        }

        // rock relief: the gradient of the triplanar height channel becomes a real
        // normal, so every ledge and crack catches the sun instead of a painted shade
        if (rockW > 0.02 && uRockRelief > 0.5) {
          float hs = rsc;
          float h0 = triHeight(tRock, vWPos, vWNrm, hs);
          float e = mix(0.14, 0.5, farMix);
          // strata read as tone as well as relief
          float hx = triHeight(tRock, vWPos + vec3(e, 0.0, 0.0), vWNrm, hs);
          float hy = triHeight(tRock, vWPos + vec3(0.0, e, 0.0), vWNrm, hs);
          float hz = triHeight(tRock, vWPos + vec3(0.0, 0.0, e), vWNrm, hs);
          vec3 grad = vec3(h0 - hx, h0 - hy, h0 - hz);
          vec3 tang = grad - vWNrm * dot(grad, vWNrm);
          float tl = length(tang);
          if (tl > 0.0001) {
            float amp = 0.24 * (1.0 - farMix * 0.8);
            gRockN = normalize(vWNrm + (tang / tl) * amp * smoothstep(0.0, 0.35, tl));
          }
          gRockW = clamp(rockW, 0.0, 1.0);
          // crevices hold shadow: the crack mask darkens the lowest stone a little
          float crev = clamp(1.0 - h0, 0.0, 1.0);
          col *= mix(1.0, (0.84 + 0.30 * h0) * (0.90 + 0.18 * crev), gRockW);
        }

        // a little sheen where the ground is wet near the water and in hollows
        // (kept above the snow so the ridge line stays crisp)
        col = mix(col, col * vec3(0.86, 0.9, 0.94), smoothstep(1.6, 0.05, vWPos.y) * 0.4);

        diffuseColor.rgb = col;
        float rough = mix(0.96, 0.82, grassW) - snowW * 0.08 - sandW * 0.04;
        diffuseColor.rgb *= 0.98;
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(0.97, 0.84, clamp(vWNrm.y, 0.0, 1.0)), 0.7, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gRockW > 0.01) {
          vec3 wn = normalize(mix(vWNrm, gRockN, gRockW));
          normal = normalize(mat3(viewMatrix) * wn);
        }`);
  };
  mat.customProgramCacheKey = () => 'terrain-splat-v3';
  return mat;
}

// ---------------------------------------------------------------- terrain set
export function createTerrain(field, tex, quality, roads) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const material = makeTerrainMaterial(tex, roads ? roads.texture : null, quality.biomeTex || null);
  const meshes = LOD_CELLS.map(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  });

  let assign = new Int8Array(TN * TN).fill(-1);
  let lastX = 1e9, lastZ = 1e9;
  let tris = 0;

  function recompute(camX, camZ) {
    const buckets = [[], [], [], []];
    let changed = false;
    let tri = 0;
    for (let tz = 0; tz < TN; tz++) {
      for (let tx = 0; tx < TN; tx++) {
        const cx = tx * TILE - HALF + TILE / 2;
        const cz = tz * TILE - HALF + TILE / 2;
        const d = Math.hypot(cx - camX, cz - camZ);
        const l = lodOf(d);
        const k = tz * TN + tx;
        if (assign[k] !== l) changed = true;
        assign[k] = l;
        buckets[l].push({ tx, tz });
        const C = LOD_CELLS[l];
        tri += C * C * 2 + 4 * C * 2;
      }
    }
    if (!changed) return false;
    for (let l = 0; l < 4; l++) {
      const g = makeSkirtGeometry(field, buckets[l], LOD_CELLS[l]);
      meshes[l].geometry.dispose();
      meshes[l].geometry = g;
      meshes[l].visible = buckets[l].length > 0;
    }
    tris = tri;
    return true;
  }

  recompute(0, 0);

  return {
    group, material, meshes,
    get triangles() { return tris; },
    update(camX, camZ) {
      if (Math.hypot(camX - lastX, camZ - lastZ) < 14) return;
      lastX = camX; lastZ = camZ;
      recompute(camX, camZ);
    },
    forceUpdate(camX, camZ) { lastX = camX; lastZ = camZ; recompute(camX, camZ); },
  };
}

// --------------------------------------------------- far mountain silhouette
export function createFarRange(field, quality, material = null) {
  const SEG = 448, RINGS = 60;
  const vcount = (SEG + 1) * (RINGS + 1);
  const pos = new Float32Array(vcount * 3);
  const nrm = new Float32Array(vcount * 3);
  const idx = [];
  const R0 = 540, R1 = 3600;
  // the ring starts inside the tile block, so it sits a little lower there and
  // rises to the exact height as it clears the tiles: no seam, no crack
  const H = (x, z) => {
    const r = Math.hypot(x, z);
    const sink = 0.45 + 1.5 * (1 - smoothstep(600, 940, r));
    return terrainHeight(x, z) - sink;
  };
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const rad = R0 * Math.pow(R1 / R0, t);
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const k = (r * (SEG + 1) + s) * 3;
      pos[k] = x; pos[k + 1] = H(x, z); pos[k + 2] = z;
      nrm[k] = 0; nrm[k + 1] = 1; nrm[k + 2] = 0;
    }
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEG; s++) {
      const a = r * (SEG + 1) + s, b = a + 1, c = a + SEG + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
  const mat = material || new THREE.MeshStandardMaterial({ color: 0x7d8a86, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}
