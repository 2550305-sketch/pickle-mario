// AETHERIA — boot, quality tiers, the frame loop and the glue between systems.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { TerrainField, createTerrain, createFarRange, makeBiomeTexture } from './terrain.js';
import { grassDetail, dirtDetail, rockDetail, macroMask } from './textures.js';
import { SkySystem } from './sky.js';
import { GrassField } from './grass.js';
import { createScatter } from './scatter.js';
import { Water } from './water.js';
import { Player, ThirdPersonCamera } from './player.js';
import { Input } from './input.js';
import { Magic } from './fire.js';
import { PostFX } from './post.js';
import { UI } from './ui.js';
import { NPC } from './npc.js';
import { Roads, PLACES } from './roads.js';
import { regionAt, TRAITS } from './traits.js';
import { updateWind, wind } from './wind.js';
import { createLandmarks, LANDMARKS } from './landmarks.js';
import { WorldMap } from './map.js';
import { Cinematic } from './cinematic.js';
import { ShadowCascades } from './shadow.js';
import { Atmosphere, patchScene } from './atmos.js';

const TIERS = {
  low: {
    label: '낮음', grass: 18000, grassCards: 2, grassNearRadius: 12, grassNearPitch: 0.20,
    grassNearHeight: 0.52, grassNearWidth: 1.0, grassTex: 256,
    grassFar: 22000, grassFarCards: 1, grassFarRadius: 36, grassFarPitch: 0.44,
    grassFarHeight: 0.58, grassFarWidth: 1.25, grassFarTex: 128,
    grassRadius: 30, grassPitch: 0.50, grassHeight: 0.55,
    flowers: 900, trees: 250, bushes: 180, rocks: 210, reeds: 900, particles: 520,
    reflection: 0, shadowMap: 512, msaa: 0, renderScale: 0.68, bloom: 0,
    bloomThreshold: 1.4, cloudLayers: 0, cloudOctaves: 3, skySteps: 4, lights: 1,
    windStrength: 0.9, cloakCols: 6, cloakRows: 10, clothIterations: 2,
    hairStrands: 11, hairSegs: 4, shadow: true, lodCells: [24, 16, 8, 4], farRings: 58, bgCells: 5, scatterCull: 420,
    ao: false, aoSamples: 0, aoRadius: 1.0, fxaa: false, shafts: false,
  },
  medium: {
    label: '보통', grass: 30000, grassCards: 2, grassNearRadius: 16, grassNearPitch: 0.185,
    grassNearHeight: 0.55, grassNearWidth: 1.0, grassTex: 512,
    grassFar: 44000, grassFarCards: 1, grassFarRadius: 54, grassFarPitch: 0.44,
    grassFarHeight: 0.62, grassFarWidth: 1.2, grassFarTex: 256,
    grassRadius: 44, grassPitch: 0.42, grassHeight: 0.58,
    flowers: 2600, trees: 620, bushes: 400, rocks: 420, reeds: 2200, particles: 950,
    reflection: 512, shadowMap: 1024, msaa: 0, renderScale: 0.92, bloom: 0.55,
    bloomThreshold: 1.15, cloudLayers: 1, cloudOctaves: 4, skySteps: 6, lights: 2,
    windStrength: 1.0, cloakCols: 9, cloakRows: 14, clothIterations: 3,
    hairStrands: 26, hairSegs: 6, shadow: true, lodCells: [32, 20, 10, 5], farRings: 78, bgCells: 6, scatterCull: 600,
    ao: true, aoSamples: 8, aoRadius: 1.1, fxaa: true, shafts: true,
  },
  high: {
    label: '높음', grass: 36000, grassCards: 3, grassNearRadius: 18, grassNearPitch: 0.175,
    grassNearHeight: 0.50, grassNearWidth: 1.0, grassTex: 1024,
    grassFar: 62000, grassFarCards: 2, grassFarRadius: 72, grassFarPitch: 0.46,
    grassFarHeight: 0.58, grassFarWidth: 1.15, grassFarTex: 512,
    grassRadius: 56, grassPitch: 0.40, grassHeight: 0.62,
    flowers: 4200, trees: 2200, bushes: 1250, rocks: 1150, reeds: 3400, particles: 1500,
    reflection: 1024, shadowMap: 2048, msaa: 0, renderScale: 1.0, bloom: 0.75,
    bloomThreshold: 1.05, cloudLayers: 2, cloudOctaves: 5, skySteps: 10, lights: 3,
    windStrength: 1.1, cloakCols: 12, cloakRows: 18, clothIterations: 4,
    hairStrands: 46, hairSegs: 8, shadow: true, lodCells: [40, 24, 12, 5], farRings: 104, bgCells: 8, scatterCull: 1050,
    ao: true, aoSamples: 14, aoRadius: 1.25, fxaa: true, shafts: true,
  },
};

function detectTier() {
  const ua = navigator.userAgent || '';
  const mobile = /iPhone|iPad|iPod|Android/i.test(ua) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const cores = navigator.hardwareConcurrency || 4;
  const dpr = window.devicePixelRatio || 1;
  if (mobile) {
    return cores >= 6 ? 'medium' : 'low';
  }
  if (cores >= 8) return 'high';
  if (cores >= 4) return 'medium';
  return 'low';
}

class Game {
  loadSettings() {
    try { return JSON.parse(localStorage.getItem('aetheria.settings') || 'null'); } catch (e) { return null; }
  }
  saveSettings(patch = {}) {
    try {
      const cur = this.loadSettings() || {};
      localStorage.setItem('aetheria.settings', JSON.stringify({ ...cur, ...patch }));
    } catch (e) { /* private mode */ }
  }

  constructor() {
    this.canvas = document.getElementById('c');
    this.ui = new UI();
    this.tierName = detectTier();
    this.tier = { ...TIERS[this.tierName] };
    this.autoQuality = true;
    this.timeOfDay = 0.52;
    this.autoTod = false;
    this.shiftLock = false;
    this.lockMode = 'toggle';
    this.viewMode = 'third';
    this.settings = this.loadSettings();
    if (this.settings) {
      this.timeOfDay = this.settings.time ?? this.timeOfDay;
      this.autoTod = !!this.settings.autoTod;
      this.lockMode = this.settings.lockMode || this.lockMode;
      this.viewMode = this.settings.view || this.viewMode;
      this.autoQuality = this.settings.quality === 'auto' || !this.settings.quality;
      if (this.settings.quality && this.settings.quality !== 'auto') {
        // the saved tier has to move the tier table too, not just the label
        this.tierName = this.settings.quality;
        this.tier = { ...TIERS[this.tierName] };
      }
      if (this.settings.sens) this.sensValue = this.settings.sens;
    }
    this.started = false;
    this.frameTimes = [];
    this.fps = 0;
    this.dynLevel = 0;
    this.dynCooldown = 0;
    this.time = 0;
  }

  async boot() {
    const ui = this.ui;
    const canvas = this.canvas;
    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance',
      stencil: false, depth: true, alpha: false,
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = this.tier.shadow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    // no three.js fog: the valley has one atmosphere of its own (atmos.js) that
    // every shader shares, so distance and height read consistently
    this.atmos = new Atmosphere();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.5, 15000);
    this.shadows = new ShadowCascades(this.scene, this.tierName);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));

    // ---- heightfield (chunked so the loading screen can breathe)
    ui.progress(0.02, '대륙의 뼈대를 세우는 중…');
    const field = new TerrainField(1152);
    this.field = field;
    while (!field.ready) {
      field.buildChunk(110);
      ui.progress(0.02 + field._cursor / field.n * 0.42, '대륙의 뼈대를 세우는 중…');
      await nextFrame();
    }

    ui.progress(0.45, '길을 내는 중…');
    await nextFrame();
    this.roads = new Roads(field);
    this.roads.applyToField(field, 3);

    ui.progress(0.48, '흙과 풀의 결을 새기는 중…');
    await nextFrame();
    const tex = {
      grass: grassDetail(512),
      dirt: dirtDetail(256),
      rock: rockDetail(256),
      macro: macroMask(256),
    };
    this.tex = tex;

    ui.progress(0.54, '능선과 골짜기를 깎는 중…');
    await nextFrame();
    this.tier.biomeTex = makeBiomeTexture(512);
    this.terrain = createTerrain(field, tex, this.tier, this.roads);
    this.terrain.forceUpdate(0, 0);
    this.scene.add(this.terrain.group);

    this.farRange = createFarRange(field, this.tier, this.terrain.material);
    this.scene.add(this.farRange);

    ui.progress(0.62, '하늘의 빛을 올리는 중…');
    await nextFrame();
    this.sky = new SkySystem(this.scene, this.tier, renderer);
    this.sky.setTimeOfDay(this.timeOfDay);

    ui.progress(0.68, '숲을 심는 중…');
    await nextFrame();
    this.scatter = createScatter(field, this.tier, this.roads);
    this.scene.add(this.scatter.group);

    ui.progress(0.73, '탑과 아치를 세우는 중…');
    await nextFrame();
    this.landmarkSet = createLandmarks(this.scene, field, this.tier);
    this.landmarks = LANDMARKS;

    ui.progress(0.78, '바람에 풀을 세우는 중…');
    await nextFrame();
    this.grass = new GrassField(this.scene, field, this.tier, this.roads, this.shadows ? this.shadows.uniforms : null, this.atmos);
    this.grass.place(WORLD.spawn.x, WORLD.spawn.z);

    ui.progress(0.86, '호수를 채우는 중…');
    await nextFrame();
    const depthMap = field.depthTexture(1024, 780, WORLD.lake.x, WORLD.lake.z);
    this.water = new Water(this.scene, this.tier, depthMap, {
      fogColor: this.sky.fogColor, atmos: this.atmos,
    });

    ui.progress(0.9, '마지막 수호자를 깨우는 중…');
    await nextFrame();
    this.player = new Player(this.scene, field, this.tier);
    this.camRig = new ThirdPersonCamera(this.camera, field);
    this.magic = new Magic(this.scene, field, this.camera, this.tier);
    this.magic.onImpact = (pos, big) => {
      const r = regionAt(pos.x, pos.z);
      if (r.key === 'forest' && (this.magic.wildfires.length < 26)) this.magic.spreadFire(pos, big ? 1.4 : 1);
      // the blast front rolls over the mage: cape and hair take the hit
      if (this.player) this.player.blast(pos, big ? 3.4 : 1.25);
    };

    ui.progress(0.92, '지도를 그리는 중…');
    await nextFrame();
    this.map = new WorldMap(field, this.roads, this.landmarks, this.ui);
    this.cinematic = new Cinematic(this.ui, this.map, this);
    this.ui.onMapClosed = () => {};

    ui.progress(0.94, '잔불을 피우는 중…');
    await nextFrame();
    try {
      this.npc = new NPC(this.scene, field, this.camera, this.player, this.ui);
      this.scene.add(this.npc.root);
    } catch (err) {
      console.warn('npc unavailable', err);
      this.npc = null;
    }

    // ---- input
    this.input = new Input(canvas, {
      touchMode: (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /iPhone|iPad|Android/i.test(navigator.userAgent),
    });
    this.input.onZoom = (dz) => { this.zoom = Math.max(0.72, Math.min(1.75, (this.zoom || 1) + dz)); };
    this.input.onStickChange = (s) => ui.updateStick(s);
    ui.onTouchRelease = (a) => this.input.release(a);
    if (this.input.touchMode) {
      ui.setTouchMode(true);
      this.ui.el.stickBase.style.opacity = '.35';
    }
    this.bindUI();

    // ---- post
    ui.progress(0.97, '빛을 다듬는 중…');
    await nextFrame();
    this.post = new PostFX(renderer, this.tier);
    this.sceneRT = this.makeSceneTarget();
    this.post.setSceneTarget(this.sceneRT);
    this.post.setSize(this.sceneRT.width, this.sceneRT.height);
    this.magic.setPixelRatio((this.dpr || 1) * this.tier.renderScale);

    // every lit material samples the cascade maps itself
    this.shadows.patchScene(this.scene);
    // …and the same aerial perspective: one atmosphere for terrain, sward,
    // trees, stone, cloth and skin alike
    this.atmosMatCount = patchScene(this.scene, this.atmos);

    // warm up shaders so the first frames do not hitch
    try { renderer.compile(this.scene, this.camera); } catch (e) { /* ignore */ }
    ui.progress(1, '대륙이 눈을 뜨기를 기다립니다.');
    ui.setQualityLabel(this.tierName);
    ui.setQualityButtons('auto');
    ui.ready(this.input.touchMode
      ? '왼쪽 조이스틱 이동 · 오른쪽 드래그 시점 · 버튼으로 점프·화염구·메테오'
      : '이동 WASD · 시점 마우스 · 달리기 Shift · 점프/활공 Space · 화염구 F · 메테오 Q');
    this.booting = false;
    this.readyToStart = true;

    if (this.settings) {
      ui.setQualityButtons(this.settings.quality || 'auto');
      ui.el.tod.value = Math.round((this.settings.time ?? this.timeOfDay) * 100);
      ui.el.autoTod.classList.toggle('on', !!this.settings.autoTod);
      ui.el.sens.value = Math.round((this.settings.sens || 1) * 100);
      [...ui.el.viewSeg.children].forEach((c) => c.classList.toggle('on', c.dataset.v === this.viewMode));
      [...ui.el.lockSeg.children].forEach((c) => c.classList.toggle('on', c.dataset.l === this.lockMode));
    }
    if (this.sensValue) this.input.lookSensitivity = this.sensValue;
    this.camRig.mode = this.viewMode;
    this.ui.setViewLabel(this.viewMode);
    this.camRig.shiftLock = this.shiftLock;
    this.ui.setLock(this.shiftLock);

    ui.onStart = () => this.start();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  makeDepthTexture(w, h) {
    const d = new THREE.DepthTexture(w, h);
    d.type = THREE.UnsignedIntType;
    d.minFilter = THREE.NearestFilter;
    d.magFilter = THREE.NearestFilter;
    return d;
  }

  get pixelW() { return Math.round((this.width || 1280) * (this.dpr || 1)); }
  get pixelH() { return Math.round((this.height || 800) * (this.dpr || 1)); }

  makeSceneTarget() {
    const w = Math.max(2, Math.round(this.pixelW * this.tier.renderScale));
    const h = Math.max(2, Math.round(this.pixelH * this.tier.renderScale));
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      samples: this.tier.msaa,
    });
    rt.depthTexture = this.makeDepthTexture(w, h);
    return rt;
  }

  bindUI() {
    const ui = this.ui;
    ui.onQuality = (q) => {
      this.saveSettings({ quality: q });
      if (q === 'auto') {
        this.autoQuality = true;
        this.applyTier(detectTier());
      } else {
        this.autoQuality = false;
        this.applyTier(q);
      }
      ui.setQualityLabel(this.tierName);
    };
    ui.onTime = (t) => {
      this.timeOfDay = t;
      this.sky.setTimeOfDay(t);
      this.saveSettings({ time: t });
    };
    ui.onAutoTime = (on) => { this.autoTod = on; this.saveSettings({ autoTod: on }); };
    ui.onReflection = (on) => {
      if (!this.water) return;
      this.water.enabledReflection = on && this.water.rt !== undefined;
      this.water.uniforms.uReflStrength.value = on ? 1 : 0.0;
    };
    ui.onSettingsOpen = () => { this.paused = true; this.input.enabled = false; };
    ui.onSettingsClose = () => { this.paused = false; this.input.enabled = true; };
    ui.onView = () => this.toggleView();
    ui.onLock = () => this.toggleLock();
    ui.onViewDefault = (v) => { this.setView(v); this.saveSettings({ view: v }); };
    ui.onLockMode = (m) => {
      this.lockMode = m;
      if (m === 'off') this.setLock(false);
      ui.setLock(this.shiftLock);
      this.saveSettings({ lockMode: m });
    };
    ui.onSensitivity = (v) => {
      this.sensValue = v;
      if (this.input) this.input.lookSensitivity = v;
      this.saveSettings({ sens: v });
    };
    ui.onEscape = () => ui.openSettings();
    ui.onTalk = () => this.talkToNPC();
    ui.onMap = () => this.toggleMap();
  }

  applyTier(name) {
    const old = this.tierName;
    this.tierName = name;
    this.tier = { ...TIERS[name] };
    // what can be changed live without a reload
    if (this.grass) this.grass.applyQuality(this.tier);
    if (this.player) this.player.applyQuality(this.tier);
    if (this.sky) {
      this.sky.uniforms.uCloudLayers.value = this.tier.cloudLayers;
      this.sky.uniforms.uCloudOct.value = this.tier.cloudOctaves;
      this.sky.uniforms.uSteps.value = this.tier.skySteps;
    }
    if (this.shadows) this.shadows.setTier(name);
    if (this.post) {
      this.post.bloomStrength = this.tier.bloom;
      this.post.quality.bloom = this.tier.bloom;
    }
    if (this.renderer) {
      this.renderer.shadowMap.enabled = this.tier.shadow;
    }
    this.ui.setQualityLabel(name);
    if (old !== name) this.ui.hint(`${TIERS[name].label} 화질로 조정했습니다.`, 2200);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.width = w; this.height = h;
    // internal detail is capped by the tier, the CSS canvas keeps full sharpness
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.renderer) {
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.setSize(w, h, false);
    }
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.post && this.camera) {
      const ns = this.makeSceneTargetForCurrent();
      this.post.setSceneTarget(ns);
      this.post.setSize(ns.width, ns.height);
    }
    if (this.magic) this.magic.setPixelRatio(this.dpr * (this.tier?.renderScale || 1));
  }

  makeSceneTargetForCurrent() {
    if (this.sceneRT) this.sceneRT.dispose();
    const w = Math.max(2, Math.round(this.pixelW * (this.tier?.renderScale || 1)));
    const h = Math.max(2, Math.round(this.pixelH * (this.tier?.renderScale || 1)));
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      samples: this.tier ? this.tier.msaa : 0,
    });
    this.sceneRT.depthTexture = this.makeDepthTexture(w, h);
    return this.sceneRT;
  }

  setView(v) {
    this.viewMode = v;
    if (this.camRig) { this.camRig.mode = v; this.camRig.modeBlend = v === 'first' ? 1 : 0; }
    this.ui.setViewLabel(v);
  }

  toggleView() {
    this.setView(this.viewMode === 'third' ? 'first' : 'third');
    this.ui.hint(this.viewMode === 'first' ? '1인칭 시점 — 손에서 불이 뻗어 나간다' : '3인칭 시점 — 마법사의 등 뒤에서', 1800);
  }

  setLock(on) {
    this.shiftLock = !!on;
    this.ui.setLock(this.shiftLock);
    if (this.camRig) this.camRig.shiftLock = this.shiftLock;
  }

  toggleLock() {
    this.setLock(!this.shiftLock);
    this.ui.hint(this.shiftLock ? '시점 고정 — 마우스로 마법사가 돈다' : '시점 고정 해제', 1600);
  }

  toggleMap() {
    if (!this.map) return;
    if (this.cinematic && this.cinematic.active) return;
    this.map.toggle();
    if (this.map.isOpen) this.map.explore(this.player.pos.x, this.player.pos.z, 60);
  }

  checkDiscovery() {
    if (!this.map || (this.cinematic && this.cinematic.active)) return;
    const p = this.player.pos;
    for (const lm of this.landmarks) {
      if (this.map.found.has(lm.id)) continue;
      if (lm.id === 'camp') continue;
      const d = Math.hypot(p.x - lm.x, p.z - lm.z);
      if (d < lm.r) {
        this.map.discover(lm.id, true);
        this.cinematic.playDiscovery(lm.id);
        break;
      }
    }
  }

  handleCameraInput() {
    const i = this.input;
    if (i.mapPressed) this.toggleMap();
    if (this.cinematic && this.cinematic.active) return;
    if (i.viewPressed) this.toggleView();
    if (this.lockMode === 'hold') this.setLock(i.keys.has('KeyC'));
    else if (i.lockPressed && this.lockMode !== 'off') this.toggleLock();
  }

  start() {
    this.started = true;
    this.ui.start();
    this.ui.hint(this.input.touchMode ? '오른쪽을 드래그해 둘러보세요' : '마우스를 움직여 둘러보세요 · 클릭하면 시점이 고정됩니다', 5200);
    if (!this.input.touchMode) this.input.requestLock();
    this.input.enabled = true;
    this.camRig.yaw = Math.PI + 0.35;
  }

  talkToNPC() {
    if (!this.npc) return;
    const first = this.npc.interact();
    if (!first) return;
    this.ui.openDialog();
    const show = (node) => {
      if (!node) { this.ui.closeDialog(); return; }
      this.ui.setLine(node.text);
      this.ui.setOptions(node.options, (id) => {
        if (id === '__close') { this.ui.closeDialog(); this.npc.talking = false; return; }
        show(this.npc.choose(id));
      });
    };
    show(first);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    try {
      this.frame(now);
    } catch (err) {
      if (!this._errOnce) { console.error('frame error', err); this._errOnce = true; }
      this._lastErr = String(err && err.message || err);
    }
  }

  frame(now) {
    if (this.last === undefined) this.last = now;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.06);
    this.time += dt;

    if (!this.started) {
      // idle scene while the title is up: a slow drift over the meadow
      this.camRig.yaw = Math.PI + 0.35 + Math.sin(this.time * 0.05) * 0.25;
      this.sky.update(dt, this.camera, this.player.pos);
      this.atmos.update({
        timeOfDay: this.timeOfDay, sunDir: this.sky.sunDir, sunColor: this.sky.sun.color,
        nightMix: this.sky.nightMix || 0, fogColor: this.sky.fogColor, storm: this.storm || 0,
      });
      if (this.shadows) this.shadows.update(this.sky.lightDir || this.sky.sunDir, this.player.pos);
      this.updateCameraIdle(dt);
      this.grass.update(dt, this.camera, this.player.pos);
      this.terrain.update(this.camera.position.x, this.camera.position.z);
      this.water.update(dt, this.camera, this.env());
      this.renderFrame();
      this.trackFps(dt);
      return;
    }

    const paused = this.ui.settingsOpen || this.ui.dialogOpen || this.cinematicLock === true;
    this.input.enabled = !paused;
    if (paused) { this.input.lookDelta.set(0, 0); this.input.move.x = 0; this.input.move.z = 0; }
    if (this.autoTod) {
      this.timeOfDay = Math.min(1, Math.max(0, this.timeOfDay + dt * 0.006));
      if (this.timeOfDay >= 1) this.timeOfDay = 0.02;
      this.sky.setTimeOfDay(this.timeOfDay);
      this.ui.el.tod.value = Math.round(this.timeOfDay * 100);
    }
    this.sky.setTimeOfDay(this.timeOfDay);
    this.sky.tickFog(this.renderer);
    if (this.water) this.water.uniforms.uFogColor.value.copy(this.sky.fogColor);
    this.atmos.update({
      timeOfDay: this.timeOfDay,
      sunDir: this.sky.sunDir,
      sunColor: this.sky.sun.color,
      nightMix: this.sky.nightMix || 0,
      fogColor: this.sky.fogColor,
      storm: this.storm || 0,
    });

    this.camRig.zoom = this.zoom || 1;
    this.updateRegion(dt);
    updateWind(dt, this.player.pos.y, this.region || 'meadow');
    if (this.grass) this.grass.setWind(wind.dir, 0.55 + (wind.strength + wind.gust) * 0.85);
    if (this.freezeCam) {
      if (this.camOverride) { this.camera.position.copy(this.camOverride.pos); this.camera.lookAt(this.camOverride.look); }
    } else {
      this.camRig.shiftLock = this.shiftLock;
      this.camRig.zoom = this.zoom || 1;
      if (this.shiftLock) {
        // the mouse turns the mage, the camera rides behind the shoulders
        this.player.yaw -= this.input.lookDelta.x * 0.0026 * (this.input.lookSensitivity || 1);
        this.input.lookDelta.x = 0;
      }
      this.camRig.update(dt, this.player, this.input);
      this.player.rig.head.visible = this.camRig.modeBlend < 0.6;
      this.player.rig.hoodGroup.visible = this.camRig.modeBlend < 0.6;
    }
    if (!paused) this.player.update(dt, this.input, this.camRig);
    else this.player.update(dt, { move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new THREE.Vector2(), looking: false }, this.camRig);

    this.handleCameraInput();
    this.handleMagic(paused);
    this.magic.setNight(this.sky.nightMix || 0);
    this.magic.update(dt);
    this.grass.setLighting({
      sunDir: this.sky.sunDir,
      sunColor: this.sky.sun.color,
      skyColor: this.sky.hemi.color,
      groundColor: this.sky.hemi.groundColor,
      fogColor: this.sky.fogColor,
      fogDensity: WORLD.fogDensity,
      sunStrength: this.sky.sun.intensity * 0.55,
      ambient: 0.52 + this.sky.hemi.intensity * 0.52,
    });
    this.grass.setFlash(this.magic.flash.pos, this.magic.flash.power);
    this.atmos.setFire(this.magic.flash.pos, this.magic.flash.power);
    this.grass.update(dt, this.camera, this.player.pos);
    this.terrain.update(this.camera.position.x, this.camera.position.z);
    this.sky.update(dt, this.camera, this.player.pos);
    if (this.shadows) this.shadows.update(this.sky.lightDir || this.sky.sunDir, this.player.pos);
    this.water.update(dt, this.camera, this.env());
    if (this.post) this.post.exposure = 1.12 + (this.sky.nightMix || 0) * 0.55;
    if (this.scatter && this.scatter.update) this.scatter.update(this.camera, this.tier);
    if (this.npc) this.npc.update(dt, this.player, this.ui, this.camRig);
    if (this.map) { this.map.update(dt, this.player); this.checkDiscovery(); }
    this.renderFrame();
    this.trackFps(dt);
    this.input.endFrame();
    this.updateSpellHud();
  }

  updateCameraIdle(dt) {
    const t = this.time * 0.18;
    const r = 9.5;
    this.camera.position.set(
      this.player.pos.x + Math.sin(t) * r,
      this.player.pos.y + 3.4 + Math.sin(t * 0.7) * 0.5,
      this.player.pos.z + Math.cos(t) * r
    );
    const look = this.player.pos.clone().setY(this.player.pos.y + 1.6);
    this.camera.lookAt(look);
    this.camera.updateProjectionMatrix();
  }

  updateRegion(dt) {
    this.regionTimer = (this.regionTimer || 0) - dt;
    if (this.regionTimer > 0) return;
    this.regionTimer = 0.4;
    const r = regionAt(this.player.pos.x, this.player.pos.z);
    this.camRig.trait = r;
    if (this.region !== r.key) {
      this.region = r.key;
      this.ui.setRegion(r.name, r.trait);
    }
    // desert sandstorm rolls in every so often
    const wantStorm = r.key === 'desert' ? (Math.sin(this.time * 0.06) > 0.55 ? 1 : 0) : 0;
    this.storm = (this.storm || 0) + (wantStorm - (this.storm || 0)) * Math.min(1, dt * 0.6);
    if (this.ui.setStorm) this.ui.setStorm(this.storm);
  }

  env() {
    return {
      sunDir: this.sky.sunDir,
      sunColor: this.sky.sun.color,
      sunIntensity: this.sky.sun.intensity / 2.6,
      skyColor: this.sky.hemi.color,
      fogColor: this.sky.fogColor,
      fogDensity: WORLD.fogDensity,
    };
  }

  handleMagic(paused) {
    if (paused) return;
    const m = this.magic;
    if (this.input.firePressed && m.cooldown <= 0) {
      const origin = this.player.handWorld(new THREE.Vector3());
      origin.y += 0.12;
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      // start the bolt just in front of the hand so it never clips the robe
      origin.addScaledVector(dir, 0.5);
      m.castFireball(origin, dir);
      this.player.castFireballSeen = true;
      m.cooldown = 0.42;
      this.player.castTimer = 0.3;
      this.camRig.addShake(0.05);
    }
    if (this.input.meteorPressed && m.meteorCooldown <= 0) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const target = this.player.pos.clone().addScaledVector(dir.setY(0).normalize(), 20);
      target.y = this.field.sample(target.x, target.z);
      m.castMeteor(target);
      this.player.meteorSeen = true;
      m.meteorCooldown = 9;
      this.player.castTimer = 0.5;
      this.ui.hint('메테오 — 하늘의 불이 떨어진다', 2000);
    }
  }

  updateSpellHud() {
    this.ui.setCooldown('fire', this.magic.cooldown / 0.42);
    this.ui.setCooldown('meteor', this.magic.meteorCooldown / 9);
  }

  renderFrame() {
    const r = this.renderer;
    // reflections first (they re-render the scene from the mirrored eye)
    if (this.water && this.water.enabledReflection) {
      const hide = this.grass.meshes ? this.grass.meshes.slice() : [this.grass.mesh, this.grass.fMesh];
      if (this.npc) hide.push(this.npc.root);
      this.water.renderReflection(r, this.camera, hide);
    }
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(this.scene, this.camera);
    this.lastInfo = {
      calls: r.info.render.calls,
      tris: r.info.render.triangles,
      points: r.info.render.points,
      programs: r.info.programs?.length,
      geometries: r.info.memory.geometries,
      textures: r.info.memory.textures,
    };
    this.post.time = this.time;
    const sunUv = this.sunScreenPos();
    const vis = this.sunVis || 0;
    this.post.render(this.camera, sunUv, vis);
  }

  sunScreenPos() {
    if (!this._sunUv) this._sunUv = new THREE.Vector2(0.5, 0.5);
    const d = this.sky.sunDir;
    const p = new THREE.Vector3().copy(this.camera.position).addScaledVector(d, 1200);
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const behind = d.dot(fwd);
    p.project(this.camera);
    this._sunUv.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    let vis = behind > 0.02 ? 1 : 0;
    const edge = Math.min(this._sunUv.x, 1 - this._sunUv.x, this._sunUv.y, 1 - this._sunUv.y);
    vis *= Math.max(0, Math.min(1, edge * 6));
    vis *= THREE.MathUtils.smoothstep(d.y, 0.01, 0.14);
    this.sunVis = vis;
    return this._sunUv;
  }

  trackFps(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    if (this.frameTimes.length >= 30) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      this.fps = 1 / avg;
      this.ui.setFps(this.fps, TIERS[this.tierName].label);
      if (this.autoQuality && this.started) this.adaptive(this.fps, dt);
    }
  }

  adaptive(fps, dt) {
    this.dynCooldown -= dt;
    if (this.dynCooldown > 0) return;
    const g = this.grass;
    if (fps < 43 && this.dynLevel < 3) {
      this.dynLevel++;
      this.dynCooldown = 2.5;
      if (this.dynLevel === 1 && g) g.thin(0.68);
      if (this.dynLevel === 2 && this.post) {
        this.post.bloomStrength = 0;
        this.post.quality.bloom = 0;
        this.sceneRT.setSize(Math.max(2, Math.round(this.pixelW * 0.82)), Math.max(2, Math.round(this.pixelH * 0.82)));
        this.post.setSize(this.sceneRT.width, this.sceneRT.height);
        this.sky.uniforms.uCloudLayers.value = Math.max(0, this.sky.uniforms.uCloudLayers.value - 1);
      }
      if (this.dynLevel === 3) {
        if (g) g.thin(0.55);
        if (this.water) { this.water.enabledReflection = false; this.water.uniforms.uReflStrength.value = 0; }
        this.sceneRT.setSize(Math.max(2, Math.round(this.pixelW * 0.66)), Math.max(2, Math.round(this.pixelH * 0.66)));
        this.post.setSize(this.sceneRT.width, this.sceneRT.height);
        this.sky.uniforms.uSteps.value = 4;
      }
      this.ui.hint(`프레임을 지키기 위해 화질을 낮췄습니다 (${this.dynLevel}/3)`, 2600);
    } else if (fps > 58 && this.dynLevel > 0 && this.dynCooldown < -4) {
      this.dynLevel--;
      this.dynCooldown = 4;
    }
  }
}

const nextFrame = () => new Promise((res) => requestAnimationFrame(() => res()));

const game = new Game();
window.__magic = {
  game,
  ready: false,
  state: () => ({
    tier: game.tierName,
    fps: game.fps,
    pos: game.player ? game.player.pos.toArray().map((v) => +v.toFixed(2)) : null,
    onGround: game.player?.onGround,
    swimming: game.player?.swimming,
    gliding: game.player?.gliding,
    drawCalls: game.lastInfo?.calls,
    triangles: game.lastInfo?.tris,
    info: game.lastInfo,
    grass: game.grass?.near?.placed,
    grassFar: game.grass?.far?.placed,
    grassFlowers: game.grass?.flowerPlaced,
    cloak: game.player ? {
      cols: game.player.cloak.cols, rows: game.player.cloak.rows,
      points: game.player.cloth.p.length, links: game.player.cloth.cons.length,
      live: !!(game.player.cloth.blasts || []).length,
    } : null,
    hair: game.player && game.player.hair ? {
      strands: game.player.hair.strands.length, segs: game.player.hair.segs,
      points: game.player.hair.strands.reduce((n, s) => n + s.pts.length, 0),
    } : null,
    quality: game.tierName,
    dynLevel: game.dynLevel,
    npc: !!game.npc,
    sun: game.sky ? { y: +game.sky.sunDir.y.toFixed(3), intensity: +game.sky.sun.intensity.toFixed(2), night: +(game.sky.nightMix || 0).toFixed(2) } : null,
    fog: game.scene.fog ? game.scene.fog.color.toArray().map((v) => +v.toFixed(3)) : null,
    atmos: game.atmos ? {
      haze: game.atmos.uniforms.uAtmHaze.value.toArray().map((v) => +v.toFixed(3)),
      mist: game.atmos.uniforms.uAtmMist.value.toArray().map((v) => +v.toFixed(3)),
      sun: game.atmos.uniforms.uAtmSunCol.value.toArray().map((v) => +v.toFixed(3)),
      hazeDensity: +game.atmos.uniforms.uAtmHazeDensity.value.toFixed(6),
      mistDensity: +game.atmos.uniforms.uAtmMistDensity.value.toFixed(6),
      scatter: +game.atmos.uniforms.uAtmScatter.value.toFixed(3),
      fire: +game.atmos.uniforms.uAtmFirePower.value.toFixed(3),
      patched: game.atmosMatCount,
      lodTone: game.grass?.lodTone || null,
    } : null,
    ao: game.post ? game.post.aoStrength : null,
    exposure: game.post ? game.post.exposure : null,
  }),
  start: () => game.start(),
  teleport: (x, z, y) => {
    if (!game.player) return;
    game.player.pos.set(x, y !== undefined ? y : game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0);
  },
  castFire: () => { game.input.firePressed = true; },
  castMeteor: () => { game.input.meteorPressed = true; },
  setTime: (t) => { game.timeOfDay = t; game.sky.setTimeOfDay(t); },
  look: (yaw, pitch) => { game.camRig.yaw = yaw; game.camRig.pitch = pitch; },
  talk: () => game.talkToNPC(),
  map: (on) => { if (on === undefined) game.toggleMap(); else if (on) { if (!game.map.isOpen) game.toggleMap(); } else if (game.map.isOpen) game.map.close(); },
  discover: (id) => { game.map.discover(id, true); game.cinematic.playDiscovery(id); },
  view: (v) => game.setView(v),
  lock: (on) => game.setLock(on),
  freeze: (on) => { game.freezeCam = on; },
  camera: (x, y, z, tx, ty, tz) => {
    game.freezeCam = true;
    game.camOverride = { pos: new THREE.Vector3(x, y, z), look: new THREE.Vector3(tx, ty, tz) };
  },
  auto: (on) => { game.autoQuality = on; },
  setTier: (t) => game.applyTier(t),
  // atmosphere tuning hook for verification shots
  atmos: (p = {}) => {
    const u = game.atmos.uniforms;
    if ('freeze' in p) game.atmos.frozen = !!p.freeze;
    for (const [k, v] of Object.entries(p)) {
      if (k === 'freeze') continue;
      if (k in game.atmos.tune && typeof v === 'number') { game.atmos.tune[k] = v; continue; }
      const key = 'uAtm' + k[0].toUpperCase() + k.slice(1);
      if (!u[key]) continue;
      if (typeof v === 'number') u[key].value = v;
      else if (Array.isArray(v)) u[key].value.setRGB(v[0], v[1], v[2]);
    }
    return game.atmos;
  },
  THREE,
  // deterministic physics harness for verification (no rendering involved)
  phys: (opts = {}) => {
    const p = game.player;
    const dt = 1 / 60;
    const secs = opts.seconds ?? 4;
    const inp = {
      move: { x: opts.x || 0, z: opts.z || 0 },
      sprint: !!opts.sprint,
      jumpHeld: !!opts.jumpHeld,
      jumpPressed: false,
      lookDelta: new THREE.Vector2(),
      looking: false,
    };
    if (opts.at) { p.pos.set(opts.at[0], game.field.sample(opts.at[0], opts.at[1]) + (opts.at[2] || 0.1), opts.at[1]); p.vel.set(0, 0, 0); p.onGround = true; }
    const start = p.pos.clone();
    let minGap = 1e9, maxGap = -1e9, offGround = 0, glided = 0, swam = 0;
    const steps = Math.round(secs / dt);
    for (let i = 0; i < steps; i++) {
      if (i === 2 && opts.jump) inp.jumpPressed = true; else inp.jumpPressed = false;
      p.update(dt, inp, game.camRig);
      const g = game.field.sample(p.pos.x, p.pos.z);
      const gap = p.pos.y - g;
      if (gap < minGap) minGap = gap;
      if (gap > maxGap) maxGap = gap;
      if (!p.onGround) offGround++;
      if (p.gliding) glided++;
      if (p.swimming) swam++;
    }
    const end = p.pos.clone();
    return {
      start: start.toArray().map((v) => +v.toFixed(2)),
      end: end.toArray().map((v) => +v.toFixed(2)),
      moved: +start.distanceTo(end).toFixed(2),
      minGap: +minGap.toFixed(3), maxGap: +maxGap.toFixed(3),
      offGroundFrames: offGround, glideFrames: glided, swimFrames: swam,
      onGround: p.onGround, swimming: p.swimming,
      terrainY: +game.field.sample(end.x, end.z).toFixed(2),
    };
  },
};

game.boot().then(() => {
  window.__magic.ready = true;
  window.__magicReady = true;
}).catch((err) => {
  console.error(err);
  document.getElementById('bootStatus').textContent = '대륙을 세우지 못했습니다: ' + err.message;
});

export { game };
