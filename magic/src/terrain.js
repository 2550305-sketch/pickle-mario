// Heightfield + chunked LOD terrain with a procedurally splatted ground shader.
//
// The continent is 3.2 km across, so the ground is drawn in two parts:
//  · a static background of the whole playable land at the coarsest LOD, cut into
//    400 m chunks that can be hidden where the detail window covers them;
//  · a detail window of 800 m that follows the camera in whole 100 m tiles, with
//    four LOD rings inside it, so the cost per frame never grows with the world;
//  · a horizon ring from the rim outward that carries the ranges into the haze.
import * as THREE from '../vendor/three.module.min.js';
import { terrainHeight, WORLD, biomeWeights } from './world.js';
import { grassDetail, dirtDetail, rockDetail, macroMask } from './textures.js';
import { smoothstep } from './noise.js';
import { MOUNTAIN } from './mountain.js';

const HALF = WORLD.size / 2;        // 1600
const TILE = 100;                   // metres per terrain tile
const TN = Math.round(WORLD.size / TILE);   // tiles per side (32)
const WIN = 8;                      // tiles per side of the detail window (800 m)
const LOD_CELLS = [40, 24, 12, 5];  // vertex cells per tile at each LOD (high tier)
const LOD_DIST = [185, 340, 500];   // metres
const CHUNK = 4;                    // background tiles per chunk (400 m)

// ---------------------------------------------------------------- heightfield
export class TerrainField {
  constructor(res = 1152) {
    this.res = res;                       // cells across the world
    this.cell = WORLD.size / res;         // 2.78 m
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

  // water depth texture over the basin: red = metres below the water line / 32
  depthTexture(res = 1024, size = 760, cx = WORLD.lake.x, cz = WORLD.lake.z) {
    const data = new Uint8Array(res * res * 4);
    for (let j = 0; j < res; j++) {
      const z = cz + (j / (res - 1) - 0.5) * size;
      for (let i = 0; i < res; i++) {
        const x = cx + (i / (res - 1) - 0.5) * size;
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
    return { texture: t, size, res, center: { x: cx, z: cz } };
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

// One merged geometry for a list of tiles at a given cell count. Heights come
// from the field; normals come from the tile's own grid (sampled with a one-cell
// margin), so a rebuild costs one sample per vertex and never a terrainHeight.
function buildTiles(field, tiles, cells) {
  const C = cells;
  const side = C + 3;
  const per = (C + 1) * (C + 1);
  const edge = C + 1;
  const totalV = tiles.length * (per + 4 * edge);
  const idxPerTile = C * C * 6 + 4 * C * 6;
  const pos = new Float32Array(totalV * 3);
  const nrm = new Float32Array(totalV * 3);
  const idx = new Uint32Array(tiles.length * idxPerTile);

  let vo = 0, io = 0;
  const step = TILE / C;
  const skirtDrop = Math.max(2.0, step * 4.2);
  const grid = new Float32Array(side * side);

  for (const t of tiles) {
    const x0 = t.tx * TILE - HALF;
    const z0 = t.tz * TILE - HALF;
    for (let j = -1; j <= C + 1; j++) {
      const z = z0 + j * step;
      const row = (j + 1) * side + 1;
      for (let i = -1; i <= C + 1; i++) {
        grid[row + i] = field.sample(x0 + i * step, z);
      }
    }
    const base = vo;
    for (let j = 0; j <= C; j++) {
      const z = z0 + j * step;
      const row = (j + 1) * side + 1;
      for (let i = 0; i <= C; i++) {
        const x = x0 + i * step;
        const hL = grid[row + i - 1], hR = grid[row + i + 1];
        const hD = grid[row - side + i], hU = grid[row + side + i];
        let nx = hL - hR, ny = 2 * step, nz = hD - hU;
        const l = Math.hypot(nx, ny, nz) || 1;
        const k = vo * 3;
        pos[k] = x; pos[k + 1] = grid[row + i]; pos[k + 2] = z;
        nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l;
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
  g.userData.tris = io / 3;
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
    // a cliff that steps between LOD rings must not open a black slit: the skin
    // under the surface is drawn too, so a gap shows rock instead of nothing
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    mat.userData.shader = shader;
    shader.uniforms.tGrass = { value: tex.grass };
    shader.uniforms.tDirt = { value: tex.dirt };
    shader.uniforms.tRock = { value: tex.rock };
    shader.uniforms.tMacro = { value: tex.macro };
    shader.uniforms.tRoad = { value: roadTex };
    shader.uniforms.uRoadSize = { value: WORLD.size };
    shader.uniforms.uBiomeSize = { value: WORLD.size };
    shader.uniforms.tBiome = { value: biomeTex };
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uRockRelief = { value: 1.0 };
    // the frost ridge: snow dusts its shelves and bare rock breaks through the faces
    shader.uniforms.uFrostCenter = { value: new THREE.Vector2(MOUNTAIN.x, MOUNTAIN.z) };
    shader.uniforms.uFrostR = { value: MOUNTAIN.r };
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
        uniform sampler2D tRoad; uniform float uRoadSize; uniform float uBiomeSize;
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
        uniform vec2 uFrostCenter;
        uniform float uFrostR;
        // filled by the colour pass below, read again when the normal is built
        float gRockW = 0.0;
        vec3 gRockN = vec3(0.0, 1.0, 0.0);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 wp = vWPos.xz;
        float dcam = length(vWPos - cameraPosition);
        float farMix = smoothstep(90.0, 900.0, dcam);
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
        float rsc = mix(0.105, 0.030, farMix);
        // strata tone: broad warm/cool bands and damp creases keep cliffs from
        // reading as one poured sheet of pale stone
        vec3 rock = triplanar(tRock, vWPos, vWNrm, rsc) * (0.70 + 0.32 * macro1 + 0.22 * macro3);
        rock *= mix(vec3(1.0), vec3(1.10, 0.99, 0.86), smoothstep(0.35, 0.85, macro2));
        rock *= mix(vec3(1.0), vec3(0.86, 0.92, 1.02), smoothstep(0.65, 0.15, macro1));
        rock = mix(rock, triplanar(tRock, vWPos, vWNrm, rsc * 0.28), 0.40);
        rock = mix(rock, triplanar(tRock, vWPos, vWNrm, rsc * 4.0), 0.20);

        float rockW = smoothstep(0.34, 0.66, slope);
        float dirtW = (1.0 - rockW) * smoothstep(0.24, 0.52, slope) * (0.30 + 0.40 * macro3);
        float sandW = (1.0 - rockW) * smoothstep(1.35, 0.3, vWPos.y) * smoothstep(0.34, 0.08, slope) * 0.9;
        // snow lies on the high shoulders: a ragged line, thinner on cut faces
        float snowAlt = vWPos.y + macro1 * 40.0 - 20.0;
        float snowW = smoothstep(610.0, 830.0, snowAlt) * (1.0 - smoothstep(0.52, 0.86, slope));
        snowW *= 0.55 + 0.45 * macro2;
        // the frost ridge: a low alpine dusting — snow settles on the gentler
        // shelves and higher ground while cold bare rock breaks through the faces
        float frostF = smoothstep(uFrostR, uFrostR * 0.32, distance(wp, uFrostCenter))
          * smoothstep(52.0, 92.0, vWPos.y);
        float frostSnow = frostF * (0.34 + 0.48 * smoothstep(104.0, 152.0, vWPos.y + macro1 * 24.0))
          * (0.40 + 0.60 * macro2) * (1.0 - smoothstep(0.44, 0.76, slope));
        snowW = max(snowW, frostSnow * 0.82);
        float frostRock = frostF * (0.30 + 0.42 * smoothstep(0.06, 0.28, slope + (macro3 - 0.5) * 0.18));
        rockW = max(rockW, frostRock * 0.70);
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
        // aerial perspective and the valley haze are one shared function now
        // (atmos.js), applied after the light so every surface fades together
        col = min(col, vec3(0.82));

        // biome palette: mossy forest floor, dry sand, open meadow
        vec3 biome = texture2D(tBiome, vWPos.xz / uBiomeSize + 0.5).rgb;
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
          vec3 sandC = mix(vec3(0.34, 0.17, 0.042), vec3(0.52, 0.285, 0.075), macro3);
          sandC *= 0.92 + 0.16 * macro2;
          // wind-combed ripples: long wavy crests that catch the low sun, fine
          // grain riding over them — the sand reads as a rippled sea, not paint
          float ripAxis = dot(wp, vec2(0.83, 0.56));
          float ripCross = dot(wp, vec2(-0.56, 0.83));
          float ripWarp = sin(ripCross * 0.075 + macro1 * 4.6) * 2.8 + macro3 * 1.4;
          float rip = 0.5 + 0.5 * sin(ripAxis * 1.45 + ripWarp);
          float ripFine = 0.5 + 0.5 * sin(ripAxis * 2.7 + ripWarp * 1.6 + macro2 * 1.4);
          sandC *= 0.78 + 0.32 * rip + 0.045 * mix(ripFine, 0.5, smoothstep(12.0, 60.0, dcam));
          sandC = mix(sandC, sandC * vec3(1.24, 1.15, 0.92), smoothstep(0.60, 0.96, rip) * 0.62);
          sandC = mix(sandC, sandC * vec3(0.78, 0.72, 0.62), smoothstep(0.36, 0.04, rip) * 0.50);
          gc = mix(gc, sandC, bDesert * 0.92);
          sandW += bDesert * 0.4;
          rockW *= 1.0 - bDesert * 0.2;
          // the sward gives way to the rippled sand: the whole ground colour of
          // the dunes comes from the sand, not from the meadow underneath it
          col = mix(col, sandC * (0.92 + 0.08 * macro2), clamp(bDesert * 1.05, 0.0, 1.0) * 0.96);
        }

        // the road: cut stone near the city, packed earth with wheel ruts past the
        // wall, a trampled verge, and stepped bands where it climbs a slope
        vec2 ruv = vWPos.xz / uRoadSize + 0.5;
        vec4 rmask = texture2D(tRoad, ruv);
        float roadMask = rmask.r;
        float trailMask = rmask.g;
        float paveMask = rmask.b;
        float rutMask = rmask.a;
        float road = max(roadMask, trailMask * 0.86);
        if (road > 0.01) {
          // a wagon road is wide and its verge broad; a footpath is a single
          // tread, so it keeps a tight edge and hardly any worn shoulder
          float mainSel = smoothstep(0.16, 0.55, roadMask);
          vec3 gravel = texture2D(tDirt, wp * 0.18).rgb * 0.82;
          vec3 packed = mix(vec3(0.23, 0.19, 0.14), vec3(0.33, 0.27, 0.20), macro3);
          packed = mix(packed, gravel, 0.3);
          packed *= 0.88 + 0.28 * macro2;
          packed = mix(packed * vec3(0.86, 0.92, 0.82), packed, mainSel);
          // the verge: grass worn to dry earth at the edge of the bed
          vec3 vergeC = mix(vec3(0.26, 0.23, 0.16), vec3(0.36, 0.31, 0.22), macro1);
          vergeC = mix(vergeC, texture2D(tDirt, wp * 0.12).rgb * 0.72, 0.45);
          float verge = smoothstep(0.02, 0.16, road) * (1.0 - smoothstep(0.30, 0.72, road));
          verge *= mix(0.40, 1.0, mainSel);
          col = mix(col, vergeC, verge * 0.62);
          float edge = mix(smoothstep(0.14, 0.62, trailMask), smoothstep(0.08, 0.46, roadMask), mainSel);
          col = mix(col, packed, edge * 0.94);
          // cut stone: a worn flagstone pattern, broken here and there so the
          // royal road reads as ruined rather than poured
          float paveW = smoothstep(0.20, 0.62, paveMask) * edge;
          // stones are missing where the road was never repaired
          paveW *= 0.35 + 0.65 * smoothstep(0.22, 0.62, macro1 + macro2 * 0.4);
          if (paveW > 0.01) {
            vec2 pw = wp * 1.42;
            vec2 cid = floor(pw);
            vec2 pf = abs(fract(pw) - 0.5);
            float joint = smoothstep(0.44, 0.495, max(pf.x, pf.y));
            float tone = 0.60 + 0.52 * texture2D(tMacro, cid * 0.37 + 0.2).r;
            vec3 stone = texture2D(tRock, pw * 0.30).rgb * tone * 0.92;
            stone *= 0.86 + 0.26 * texture2D(tMacro, pw * 0.11).g;
            stone = mix(stone, stone * 0.58, joint * 0.9);
            // frost, dust and grass creep into the joints of a road nobody sweeps
            stone = mix(stone, packed * 1.05, smoothstep(0.40, 0.74, macro3) * 0.6);
            stone *= 0.90 + 0.14 * macro1;
            stone *= vec3(0.88, 0.84, 0.76);
            col = mix(col, stone, paveW * 0.90);
          }
          // wheel-worn ruts: two darker lanes with a drier crown between them
          col *= 1.0 - rutMask * 0.20;
          col = mix(col, col * 1.06, smoothstep(0.55, 0.95, road) * 0.35 * (1.0 - rutMask));
          // a road that climbs is cut into steps, and the steps catch the light
          float steep = smoothstep(0.22, 0.46, 1.0 - clamp(vWNrm.y, 0.0, 1.0));
          float band = fract(vWPos.y * 2.3);
          float stepShade = mix(0.80, 1.05, smoothstep(0.0, 0.30, band));
          col *= mix(1.0, stepShade, steep * edge * 0.85);
          grassW *= 1.0 - edge;
          rockW *= 1.0 - edge * 0.6;
        }

        // rock relief: the gradient of the triplanar height channel becomes a real
        // normal, so every ledge and crack catches the sun instead of a painted shade
        if (rockW > 0.02 && uRockRelief > 0.5) {
          float hs = rsc;
          float h0 = triHeight(tRock, vWPos, vWNrm, hs);
          float e = mix(0.42, 0.9, farMix);
          // strata read as tone as well as relief
          float hx = triHeight(tRock, vWPos + vec3(e, 0.0, 0.0), vWNrm, hs);
          float hy = triHeight(tRock, vWPos + vec3(0.0, e, 0.0), vWNrm, hs);
          float hz = triHeight(tRock, vWPos + vec3(0.0, 0.0, e), vWNrm, hs);
          vec3 grad = vec3(h0 - hx, h0 - hy, h0 - hz);
          vec3 tang = grad - vWNrm * dot(grad, vWNrm);
          float tl = length(tang);
          if (tl > 0.0001) {
            float amp = 0.20 * (1.0 - farMix * 0.55);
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
  mat.customProgramCacheKey = () => 'terrain-splat-v8-dunes';
  return mat;
}

// ---------------------------------------------------------------- terrain set
export function createTerrain(field, tex, quality, roads) {
  const CELLS = quality.lodCells || LOD_CELLS;
  const group = new THREE.Group();
  group.name = 'terrain';
  const material = makeTerrainMaterial(tex, roads ? roads.texture : null, quality.biomeTex || null);

  // ---------- background: the whole land at the coarse LOD, in 400 m chunks
  const chunkGroup = new THREE.Group();
  chunkGroup.name = 'terrain-background';
  group.add(chunkGroup);
  const chunks = [];
  const chunkN = Math.ceil(TN / CHUNK);
  for (let cz = 0; cz < chunkN; cz++) {
    for (let cx = 0; cx < chunkN; cx++) {
      const tiles = [];
      let minR = 1e9;
      for (let j = 0; j < CHUNK; j++) {
        for (let i = 0; i < CHUNK; i++) {
          const tx = cx * CHUNK + i, tz = cz * CHUNK + j;
          if (tx >= TN || tz >= TN) continue;
          tiles.push({ tx, tz });
          const ccx = tx * TILE - HALF + TILE / 2, ccz = tz * TILE - HALF + TILE / 2;
          // nearest corner of the tile to the origin
          minR = Math.min(minR, Math.hypot(
            Math.max(0, Math.abs(ccx) - TILE / 2), Math.max(0, Math.abs(ccz) - TILE / 2)));
        }
      }
      // leave the land beyond the disc to the horizon ring
      if (!tiles.length || minR > WORLD.radius) continue;
      const mesh = new THREE.Mesh(buildTiles(field, tiles, quality.bgCells || 8), material);
      // the coarse land sits just under the detail window, so any overlap is hidden
      mesh.position.y = -2.0;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.frustumCulled = true;
      mesh.matrixAutoUpdate = false;
      chunkGroup.add(mesh);
      chunks.push({ mesh, cx, cz });
    }
  }

  // ---------- detail window: 8×8 tiles that ride with the camera
  const meshes = CELLS.map(() => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), material);
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  });
  let winX = null, winZ = null;      // tile index of the window's low corner
  let dirtyLods = [];                // LOD rings still to rebuild after a move
  let pendingBuckets = null;
  let tris = 0;

  function bucketTiles() {
    const camX = (winX + WIN / 2) * TILE - HALF;
    const camZ = (winZ + WIN / 2) * TILE - HALF;
    const buckets = [[], [], [], []];
    for (let tj = 0; tj < WIN; tj++) {
      for (let ti = 0; ti < WIN; ti++) {
        const tx = winX + ti, tz = winZ + tj;
        if (tx < 0 || tz < 0 || tx >= TN || tz >= TN) continue;
        const cx = tx * TILE - HALF + TILE / 2, cz = tz * TILE - HALF + TILE / 2;
        buckets[lodOf(Math.hypot(cx - camX, cz - camZ))].push({ tx, tz });
      }
    }
    return buckets;
  }

  function buildBucket(l, buckets) {
    const g = buildTiles(field, buckets[l], CELLS[l]);
    meshes[l].geometry.dispose();
    meshes[l].geometry = g;
    meshes[l].visible = buckets[l].length > 0;
    meshes[l].userData.tris = g.userData.tris;
    let sum = 0;
    for (const m of meshes) sum += m.userData.tris || 0;
    tris = sum;
    return g.userData.tris;
  }

  function hideBackground() {
    for (const c of chunks) {
      const x0 = c.cx * CHUNK, z0 = c.cz * CHUNK;
      const covered = x0 >= winX && x0 + CHUNK <= winX + WIN && z0 >= winZ && z0 + CHUNK <= winZ + WIN;
      c.mesh.visible = !covered;
    }
  }

  function recompute(camX, camZ) {
    winX = Math.round((camX + HALF) / TILE - WIN / 2);
    winZ = Math.round((camZ + HALF) / TILE - WIN / 2);
    const b = bucketTiles();
    for (let l = 0; l < 4; l++) buildBucket(l, b);
    dirtyLods = []; pendingBuckets = null;
    hideBackground();
  }

  recompute(0, 0);

  return {
    group, material, meshes, chunks,
    get triangles() { return tris; },
    get window() { return { winX, winZ, tile: TILE, span: WIN * TILE }; },
    // the window only has to move when the camera crosses a tile edge; the four
    // LOD rings are then rebuilt one at a time so no frame pays for all of them
    update(camX, camZ) {
      if (dirtyLods.length) {
        const l = dirtyLods.shift();
        buildBucket(l, pendingBuckets);
        if (!dirtyLods.length) { hideBackground(); pendingBuckets = null; }
        return;
      }
      const nx = Math.round((camX + HALF) / TILE - WIN / 2);
      const nz = Math.round((camZ + HALF) / TILE - WIN / 2);
      if (nx === winX && nz === winZ) return;
      winX = nx; winZ = nz;
      pendingBuckets = bucketTiles();
      // rebuild the nearest ring now, the rest over the next frames
      buildBucket(0, pendingBuckets);
      dirtyLods = [1, 2, 3];
    },
    forceUpdate(camX, camZ) { recompute(camX, camZ); },
  };
}

// --------------------------------------------------- far mountain silhouette
export function createFarRange(field, quality, material = null) {
  const SEG = 384, RINGS = (quality && quality.farRings) || 104;
  const vcount = (SEG + 1) * (RINGS + 1);
  const pos = new Float32Array(vcount * 3);
  const idx = [];
  const R0 = 1480, R1 = 9600;
  // the inner edge sits inside the playable disc, a little sunk so the drawn
  // land hides it; it rises to the exact height before the disc ends
  const H = (x, z) => {
    const r = Math.hypot(x, z);
    const sink = 3.2 * (1 - smoothstep(1500, 1800, r));
    return terrainHeight(x, z) - sink;
  };
  // rings are dense near the rim and stretch out with distance
  const radii = new Float32Array(RINGS + 1);
  const NEAR = 0.42;
  for (let k = 0; k <= RINGS; k++) {
    const t = k / RINGS;
    let rad;
    if (t <= NEAR) rad = R0 + (2500 - R0) * (t / NEAR);
    else rad = 2500 * Math.pow(R1 / 2500, (t - NEAR) / (1 - NEAR));
    radii[k] = rad;
  }
  for (let r = 0; r <= RINGS; r++) {
    const rad = radii[r];
    for (let s = 0; s <= SEG; s++) {
      const a = (s / SEG) * Math.PI * 2;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const k = (r * (SEG + 1) + s) * 3;
      pos[k] = x; pos[k + 1] = H(x, z); pos[k + 2] = z;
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
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12000);
  const mat = material || new THREE.MeshStandardMaterial({ color: 0x7d8a86, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  mesh.name = 'far-range';
  return mesh;
}
