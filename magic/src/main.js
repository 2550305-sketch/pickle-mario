// AETHERIA — boot, quality tiers, the frame loop and the glue between systems.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './world.js';
import { TerrainField, createTerrain, createFarRange, makeBiomeTexture } from './terrain.js';
import { grassDetail, dirtDetail, rockDetail, macroMask } from './textures.js';
import { SkySystem } from './sky.js';
import { GrassField } from './grass.js';
import { createScatter } from './scatter.js';
import { setPbrTier, pbrStats } from './pbrtex.js';
import { Water } from './water.js';
import { Player, ThirdPersonCamera } from './player.js';
import { FirstPersonView } from './viewmodel.js';
import { Input } from './input.js';
import { Magic } from './fire.js';
import { PostFX } from './post.js';
import { UI } from './ui.js';
import { NPC } from './npc.js';
import { Roads, PLACES } from './roads.js';
import { regionAt, TRAITS } from './traits.js';
import { updateWind, wind } from './wind.js';
import { createLandmarks, LANDMARKS } from './landmarks.js';
import { createTowns } from './towns.js';
import { TownUI } from './townui.js';
import { SOTDAE } from './towns-data.js';
import { createRoadside } from './signposts.js';
import { WorldMap } from './map.js';
import { clamp } from './noise.js';
import { Cinematic } from './cinematic.js';
import { ShadowCascades } from './shadow.js';
import { Atmosphere, patchScene } from './atmos.js';
import { Quests } from './quests.js';
import { createQuestProps } from './questprops.js';
import { SUB_BY_ID } from './questdata.js';
import { WindAltar } from './windaltar.js';
import { initI18n, t, onLocale, setLocale, getLocale } from './i18n.js';
import { TitleScreen, TITLE_NIGHT } from './title.js';
import { Bandits } from './bandits.js';
import { createPalace } from './palace.js';
import { createVillage } from './village.js';
import { Prologue } from './prologue.js';
import { ForestCanopy, forestDensity, canopyHeight } from './forest.js';
import { Wildfire } from './wildfire.js';
import { MushroomGrove, groveWeight, GROVE } from './mushroom.js';
import { GreatTree, greattreeWeight, GREAT as GREAT_TREE } from './greattree.js';
import { FrostRidge, mountainWeight, MOUNTAIN } from './mountain.js';
import { DesertWastes, desertWeight, DESERT, OASIS } from './desert.js';
import { CrystalCavern, CAVE } from './cave.js';
import { Beasts, BEASTS } from './beasts.js';
import { Relics } from './relics.js';
import { Bow } from './bow.js';
import { Updraft } from './updraft.js';
import { WildHarvest, loadBag, saveBag } from './harvest.js';
import { Buildings, BUILD_TYPES, ESTATE, BUILD_ORDER, AURA_RADIUS } from './buildings.js';
import { BuildUI } from './buildui.js';
import { Visitors } from './visitors.js';
import { Companions, COMP_DEFS as COMPANION_DEFS } from './companions.js';
import { sfx, unlockAudio } from './sfx.js';
import { MusicDirector } from './bgm.js';
import { audioState, setBgmVolume, setSfxVolume, setMuted, volumes, setCaveEcho, caveEcho } from './audio.js';
import { Life } from './life.js';
import { LifeUI } from './lifeui.js';
import { RECIPE_BY_ID } from './life.js';
import { Bosses } from './bosses.js';
import { PROLOGUE_PAGE, PROLOGUE_URL, INDEX_URL } from './mode.js';
import { loadPrologueSave, prologueDone, heroElement, ELEMENT_TINT, applyElementTint } from './hero.js';

const LIGHT_BUDGET = { ultra: 3, low: 6, medium: 10, high: 14 };
const _sunP = new THREE.Vector3();
const _sunFwd = new THREE.Vector3();

const TIERS = {
  // v39: the lightest stand — for a phone that is dropping frames: no realtime
  // shadows, no post chain (straight to canvas), a quarter of the grass, a thin
  // stand of trees, a half-res scene and a 0.75 canvas scale.
  ultra: {
    label: '최저', grass: 5000, grassCards: 1, grassNearRadius: 6, grassNearPitch: 0.36,
    grassNearHeight: 0.45, grassNearWidth: 1.0, grassTex: 64,
    grassFar: 3000, grassFarCards: 1, grassFarRadius: 14, grassFarPitch: 0.80,
    grassFarHeight: 0.45, grassFarWidth: 1.3, grassFarTex: 64,
    grassRadius: 14, grassPitch: 0.90, grassHeight: 0.45,
    flowers: 60, trees: 50, bushes: 30, rocks: 40, reeds: 80, particles: 120,
    reflection: 0, shadowMap: 256, msaa: 0, renderScale: 0.5, bloom: 0,
    bloomThreshold: 1.5, cloudLayers: 0, cloudOctaves: 1, skySteps: 2, lights: 1,
    windStrength: 0.6, cloakCols: 4, cloakRows: 5, clothIterations: 1,
    hairStrands: 4, hairSegs: 3, shadow: false, lodCells: [14, 10, 5, 3], farRings: 24, bgCells: 3, scatterCull: 120,
    ao: false, aoSamples: 0, aoRadius: 1.0, fxaa: false, shafts: false,
    wingTier: 'low', wingFeathers: 2, wingSparks: 10, footSparks: 8, windMotes: 10, charDetail: 0.2,
    forestTrees: 80, standTrees: 500, giants: 6, canopy: 160, ferns: 500, logs: 4, mossRocks: 20,
    scatterShadow: 0, post: false, dprCap: 1, canvasScale: 0.7,
  },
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
    wingTier: 'low', wingFeathers: 4, wingSparks: 42, footSparks: 52, windMotes: 70, charDetail: 0.35,
    // the wood: a thinner stand, cheap undergrowth, few trunks in the shadows
    forestTrees: 520, standTrees: 6200, giants: 40, canopy: 1500, ferns: 6000, logs: 26, mossRocks: 150,
    scatterShadow: 80, post: true, dprCap: 2, canvasScale: 1,
  },
  medium: {
    label: '보통', grass: 30000, grassCards: 2, grassNearRadius: 16, grassNearPitch: 0.185,
    grassNearHeight: 0.55, grassNearWidth: 1.0, grassTex: 512,
    grassFar: 44000, grassFarCards: 1, grassFarRadius: 54, grassFarPitch: 0.44,
    grassFarHeight: 0.62, grassFarWidth: 1.2, grassFarTex: 256,
    grassRadius: 44, grassPitch: 0.42, grassHeight: 0.58,
    flowers: 2600, trees: 620, bushes: 400, rocks: 420, reeds: 2200, particles: 950,
    reflection: 512, shadowMap: 1024, msaa: 0, renderScale: 0.92, bloom: 0.34,
    bloomThreshold: 1.45, cloudLayers: 1, cloudOctaves: 4, skySteps: 6, lights: 2,
    windStrength: 1.0, cloakCols: 9, cloakRows: 14, clothIterations: 3,
    hairStrands: 26, hairSegs: 6, shadow: true, lodCells: [32, 20, 10, 5], farRings: 78, bgCells: 6, scatterCull: 600,
    ao: true, aoSamples: 8, aoRadius: 1.1, fxaa: true, shafts: true,
    wingTier: 'medium', wingFeathers: 5, wingSparks: 72, footSparks: 92, windMotes: 130, charDetail: 0.75,
    forestTrees: 1400, standTrees: 11000, giants: 120, canopy: 3000, ferns: 12000, logs: 80, mossRocks: 400,
    scatterShadow: 140, post: true, dprCap: 2, canvasScale: 1,
  },
  high: {
    label: '높음', grass: 36000, grassCards: 3, grassNearRadius: 18, grassNearPitch: 0.175,
    grassNearHeight: 0.50, grassNearWidth: 1.0, grassTex: 1024,
    grassFar: 62000, grassFarCards: 2, grassFarRadius: 72, grassFarPitch: 0.46,
    grassFarHeight: 0.58, grassFarWidth: 1.15, grassFarTex: 512,
    grassRadius: 56, grassPitch: 0.40, grassHeight: 0.62,
    flowers: 4200, trees: 2200, bushes: 1250, rocks: 1150, reeds: 3400, particles: 1500,
    reflection: 1024, shadowMap: 2048, msaa: 0, renderScale: 1.0, bloom: 0.46,
    bloomThreshold: 1.38, cloudLayers: 2, cloudOctaves: 5, skySteps: 10, lights: 3,
    windStrength: 1.1, cloakCols: 12, cloakRows: 18, clothIterations: 4,
    hairStrands: 46, hairSegs: 8, shadow: true, lodCells: [40, 24, 12, 5], farRings: 104, bgCells: 8, scatterCull: 1050,
    ao: true, aoSamples: 14, aoRadius: 1.25, fxaa: true, shafts: true,
    wingTier: 'high', wingFeathers: 6, wingSparks: 110, footSparks: 140, windMotes: 200, charDetail: 1.0,
    forestTrees: 2500, standTrees: 17000, giants: 240, canopy: 4600, ferns: 18000, logs: 150, mossRocks: 850,
    scatterShadow: 190, post: true, dprCap: 2, canvasScale: 1,
  },
};

function detectTier() {
  const ua = navigator.userAgent || '';
  const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const mobile = /iPhone|iPad|iPod|Android/i.test(ua) || coarse;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 0;      // GB where the browser reports it
  let saveData = false;
  try { saveData = !!(navigator.connection && navigator.connection.saveData); } catch (e) { /* ignore */ }
  // v39: weak devices and data-saver modes go straight to the lightest stand
  if (saveData || cores <= 2 || (mem && mem <= 2)) return 'ultra';
  if (mobile) {
    // phones (iPhone included) open on the ultra-low stand by default: shadows
    // off, no post chain, half-res scene — the frame stays stable
    if (cores <= 6 || (mem && mem <= 4)) return 'ultra';
    if (/iPhone|iPad|iPod/i.test(ua) || Math.min(window.innerWidth, window.innerHeight) <= 480) return 'ultra';
    return 'low';
  }
  if (cores >= 8 && !(mem && mem <= 4)) return 'high';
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
  saveWallet() {
    try {
      localStorage.setItem('aetheria.wallet', JSON.stringify({ coins: this.coins || 0, shards: this.shards || 0 }));
    } catch (e) { /* private mode */ }
  }

  constructor() {
    this.canvas = document.getElementById('c');
    this.ui = new UI();
    // index.html is the open world; prologue.html is the prologue's own page,
    // where the palace and its village stand. Only that page ever builds them.
    this.prologuePage = PROLOGUE_PAGE;
    this.palace = null;
    this.village = null;
    this.prologue = null;
    // the score: four themes that follow where the mage is and what he is in
    this.music = new MusicDirector(this);
    this.tierName = detectTier();
    // ?tier=low|medium|high pins the tier before the wood is planted, so a
    // capture or a slow phone can see exactly the stand its tier can afford
    try {
      const q = new URLSearchParams(location.search).get('tier');
      if (q && TIERS[q]) { this.tierName = q; this.tierPinned = true; }
    } catch (e) { /* no URL */ }
    this.tier = { ...TIERS[this.tierName] };
    setPbrTier(this.tierName);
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
      if (this.settings.quality && this.settings.quality !== 'auto' && !this.tierPinned) {
        // the saved tier has to move the tier table too, not just the label
        this.tierName = this.settings.quality;
        this.tier = { ...TIERS[this.tierName] };
        setPbrTier(this.tierName);
      }
      if (this.settings.sens) this.sensValue = this.settings.sens;
    }
    // the sound mix is part of the same settings record
    this.bgmVol = this.settings && this.settings.bgm !== undefined ? this.settings.bgm : 0.7;
    this.sfxVol = this.settings && this.settings.sfx !== undefined ? this.settings.sfx : 0.85;
    this.audioMuted = !!(this.settings && this.settings.mute);
    setBgmVolume(this.bgmVol);
    setSfxVolume(this.sfxVol);
    setMuted(this.audioMuted);
    this.started = false;
    this.frameTimes = [];
    this.fps = 0;
    this.hpMax = 100;
    this.hp = 100;
    this.hurtAt = -99;
    this.playerDown = false;
    this.downT = 0;
    this.coins = 0;
    this.shards = 0;
    // the purse survives a reload too ('aetheria.wallet'): the boss spoils and
    // everything else paid into it are still there when the page comes back
    try {
      const w = JSON.parse(localStorage.getItem('aetheria.wallet') || 'null');
      if (w) { this.coins = Math.max(0, w.coins || 0); this.shards = Math.max(0, w.shards || 0); }
    } catch (e) { /* private mode */ }
    // the building stock: wood, stone and ether crystal gathered from the wild,
    // and the ores the older regions already give. Kept between sessions
    // ('aetheria.materials'), so the bag a keeper filled yesterday is still full
    this.materials = loadBag();
    this.hitstop = 0;
    this.dynLevel = 0;
    this.dynCooldown = 0;
    this.time = 0;
  }

  async boot() {
    const ui = this.ui;
    const canvas = this.canvas;
    if (this.prologuePage) {
      const q = new URLSearchParams(location.search);
      const replay = q.get('replay') === '1';
      const stage = q.get('stage');
      if (!replay && stage === null && prologueDone()) {
        // the prologue is already finished: its page hands straight back to the open world
        location.replace(INDEX_URL);
        return new Promise(() => {});
      }
    }
    await initI18n();
    onLocale(() => {
      this.ui.applyLocale();
      if (this.title) this.title.applyLocale();
      if (this.roadside && this.roadside.group.userData.repaint) this.roadside.group.userData.repaint();
      if (this.bandits) this.bandits.repaint();
      // the region line is a dictionary entry too, not a baked Korean string
      if (this.region) {
        const r = regionAt(this.player.pos.x, this.player.pos.z);
        this.ui.setRegion(t(`region.${r.key}.name`), t(`region.${r.key}.trait`));
      }
      if (this.map) this.map.applyLocale();
      if (this.music) this.music.refreshLabel();
      // a town's signboards and its counters change tongue with the rest
      if (this.towns) this.towns.applyLocale();
      if (this.townui) this.townui.applyLocale();
      if (this.buildui) this.buildui.applyLocale();
      if (this.buildings) this.buildings.applyLocale();
      if (this.companions) this.companions.applyLocale();
      // M5 · the life layer: cooking, fishing, the research tree and the boards
      if (this.life) this.life.applyLocale();
      if (this.lifeui) this.lifeui.applyLocale();
      // a talk that is open when the tongue changes keeps its place, in the new tongue
      if (this.npc && this.npc.dialogue && this.npc.dialogue.running && this._dlgPick) {
        const view = this.npc.dialogue.refresh();
        if (view) this.ui.showDialog(view, this._dlgPick);
      }
    });
    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, powerPreference: 'high-performance',
      stencil: false, depth: true, alpha: false,
      // ?preserve=1 keeps the drawing buffer readable so screenshots and
      // verification captures always see the last frame
      preserveDrawingBuffer: new URLSearchParams(location.search).get('preserve') === '1',
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // the post chain tone-maps the HDR scene itself; the ultra stand's minimal
    // blit pass tone-maps its 8-bit target, so the renderer itself stays linear
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = this.tier.shadow;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    // no three.js fog: the valley has one atmosphere of its own (atmos.js) that
    // every shader shares, so distance and height read consistently
    this.atmos = new Atmosphere();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.5, 15000);
    // the camera lives in the scene so the first-person hands can ride on it
    this.scene.add(this.camera);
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
    // the wood's own weather: the shade under its roof and the light through the gaps
    this.canopy = new ForestCanopy(this.scene, field, this.tierName);
    this.canopyOn = true;

    ui.progress(0.73, '탑과 아치를 세우는 중…');
    await nextFrame();
    this.landmarkSet = createLandmarks(this.scene, field, this.tier);
    this.landmarks = LANDMARKS;

    // the glowcap grove on the north-west shoulder: the caps, the spore air, the
    // pool at its heart and the draughts that stand over them
    ui.progress(0.745, '발광 버섯을 세우는 중…');
    await nextFrame();
    this.mushrooms = new MushroomGrove(this.scene, field, this.tierName);
    this.mushrooms.root.visible = false;
    this.updraft = new Updraft(this.scene, field, this.tierName, this.mushrooms.updraftSites);
    this.updraft.setPixelRatio((this.dpr || 1) * this.tier.renderScale);

    // the World Tree on the north-west summit: the trunk, its roots that can be
    // walked, the rune ring, the light through the crown and the draughts beside it
    ui.progress(0.748, '세계수를 세우는 중…');
    await nextFrame();
    this.greattree = new GreatTree(this.scene, field, this.tierName);
    this.treeUpdraft = new Updraft(this.scene, field, this.tierName, this.greattree.updraftSites);
    this.treeUpdraft.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    // the haze takes the colour of whichever sanctuary the mage stands in
    this._mushGlow = null; this._treeGlow = null;
    this.mushrooms.onGlow = (g) => { this._mushGlow = g; };
    this.greattree.onGlow = (g) => { this._treeGlow = g; };

    // the frost ridge above the north pass: snow-dusted rock, rolling scree and
    // ore in the cliff beside the switchback trail
    ui.progress(0.749, '서리 능선을 깎는 중…');
    await nextFrame();
    this.mountain = new FrostRidge(this.scene, field, this.tierName, this.roads);
    this.mountain.onSpark = (x, y, z, n, heat) => this.spark(x, y, z, n, heat);
    this.mountain.onDust = (x, y, z, n) => this.dust(x, y, z, n);
    this.mountain.onMine = (vein, how) => this.onMine(vein, how);
    this.mountain.onRockHit = (dmg, at) => this.onRockHit(dmg, at);
    this.mountain.onWarn = (zone) => this.onRockfallWarn(zone);
    this.mountain.onBreak = () => { this.ui.hint(t('mountain.rockfall.broken'), 1800); };

    // the Ash Dunes in the east: sandstone crags, dry thorn, the heat on the open
    // sand, the sandstorm that rolls through and the sun crystal in the rock
    ui.progress(0.7495, '모래벌의 바람을 부르는 중…');
    await nextFrame();
    this.desert = new DesertWastes(this.scene, field, this.tierName, this.roads);
    this.desert.onSpark = (x, y, z, n, heat) => this.spark(x, y, z, n, heat);
    this.desert.onDust = (x, y, z, n) => this.dust(x, y, z, n);
    this.desert.onHarvest = (node, how) => this.onHarvestSun(node, how);
    this.desert.onOverheat = () => this.onOverheat();
    this.desert.onCooled = () => this.onHeatCooled();
    this.desert.onScorch = (dmg) => this.onHeatScorch(dmg);
    this.desert.onShade = (kind) => this.onShadeRest(kind);
    this.desert.onStormWarn = () => this.onStormWarn();
    this.desert.onStormStart = () => this.onStormStart();
    this.desert.onStormEnd = () => this.onStormEnd();
    this.desert.onStormGust = (lvl) => sfx.sandGust(lvl);

    // the crystal cavern under the frost cave's throat: one shell of rock, the
    // seams of light in it and the long echo behind every step
    ui.progress(0.7497, '동굴의 어둠을 빚는 중…');
    await nextFrame();
    this.cave = new CrystalCavern(this.scene, field, this.tierName, this.roads);
    this.cave.onSpark = (x, y, z, n, heat) => this.spark(x, y, z, n, heat);
    this.cave.onDust = (x, y, z, n) => this.dust(x, y, z, n);
    this.cave.onHarvest = (node, how) => this.onHarvestCrystal(node, how);
    this.cave.onEnter = () => this.onCaveEnter();
    this.cave.onLeave = () => this.onCaveLeave();
    this.cave.onFall = () => this.ui.hint(t('cave.fall'), 3400);
    this.cave.onSettled = () => this.onCaveSettled();

    // the wild harvest: the logs, boulders and ether clusters beside the roads,
    // the stock the keep is built from
    ui.progress(0.7498, '베어 둘 나무와 캐 둘 돌을 세우는 중…');
    await nextFrame();
    this.harvest = new WildHarvest(this.scene, field, this.tierName, this.roads);
    this.harvest.onHarvest = (node, how) => this.onHarvestNode(node, how);
    this.harvest.onDebris = (kind, x, y, z, how, rich) => this.onGatherDebris(kind, x, y, z, how, rich);

    // the homestead ground beside the camp: the anchor stone, the boundary stones
    // and the five buildings the keeper raises out of his gathered stock
    ui.progress(0.7499, '영지 터의 돌을 세우는 중…');
    await nextFrame();
    try {
      this.buildings = new Buildings(this.scene, this.field, this.roads, this.tierName, this);
      this.buildui = new BuildUI(this);
      this.buildui.game = this;
      this.buildings.onPreview = (pl) => { if (this.buildui) this.buildui.updatePlaceBar(pl); };
      // the estate rises in rank as it is built up, and its first roof settles it
      this.buildings.onEstatePromoted = (level, prev) => this.onEstatePromoted(level, prev);
      this.buildings.onInscribed = () => { this._mapEstateRev = -1; if (this.ui && this.buildui && this.buildui.isOpen && this.buildui.mode === 'estate') this.buildui.render(); };
    } catch (err) {
      console.warn('buildings unavailable', err);
      this.buildings = null;
      this.buildui = null;
    }

    // the two towns and the sotdae ridge: Korean country roofs, jar terraces,
    // bird poles and the keepers who trade, pour and talk
    ui.progress(0.7498, '마을의 기와를 올리는 중…');
    await nextFrame();
    try {
      this.towns = createTowns(this.scene, field, this.roads, this.tier, this);
    } catch (err) {
      console.warn('towns unavailable', err);
      this.towns = null;
    }
    if (this.towns) this.townui = new TownUI(this);

    ui.progress(0.75, '갈림길에 이정표를 세우는 중…');
    await nextFrame();
    this.roadside = createRoadside(this.scene, field, this.roads, { ...this.tier, name: this.tierName });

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
    this.player.roads = this.roads;
    this.player.onWinded = () => { this.ui.hint(t('mountain.stamina.winded'), 2600); };
    // the giant caps, the World Tree's roots and boughs are the platforms of the
    // world, and the sanctuary draughts + the grove's air lift the mage without a slope
    this.player.platforms = [
      ...(this.mushrooms ? this.mushrooms.platforms : []),
      ...(this.greattree ? this.greattree.platforms : []),
    ];
    this.player.blockers = this.greattree ? this.greattree.blockers : null;
    // the town walls and roofs are solid too: his shoulders do not pass through them
    if (this.towns && this.towns.blockers && this.towns.blockers.length) {
      this.player.blockers = [...(this.player.blockers || []), ...this.towns.blockers];
    }
    if (this.buildings) this.buildings.attachPlayer(this.player);
    // the ward charms he bought at the counter, the pieces from the bench and
    // the armour of the seven shards are part of his max life
    if (this.towns) {
      const ward = (this.towns.save && this.towns.save.ward) || 0;
      const armour = this.relics && this.relics.crafted && this.relics.crafted.armor ? 40 : 0;
      this.hpMax = 100 + ward * 20 + this.towns.mod().maxhp + armour;
      this.hp = this.hpMax;
    }
    // the cavern floor is its own rock, read straight from the tunnel centreline
    this.player.groundOverride = (x, z) => (this.cave ? this.cave.groundOverride(x, z) : null);
    this.camRig = new ThirdPersonCamera(this.camera, field);
    // the boom follows the cavern floor while the mage is under the rock, not the land above it
    this.camRig.groundAt = (x, z) => {
      const o = this.cave ? this.cave.groundOverride(x, z) : null;
      return typeof o === 'number' ? o : field.sample(x, z);
    };
    this.fpHands = new FirstPersonView(this.camera, this.player);
    this.magic = new Magic(this.scene, field, this.camera, this.tier);
    // M6 · under the rock a spell meets the cavern floor, not the land above it
    this.magic.groundAt = (x, z) => {
      const o = this.cave && this.cave.inside ? this.cave.groundOverride(x, z) : null;
      return typeof o === 'number' ? o : this.field.sample(x, z);
    };
    // fire that leaves the spell and takes the wood with it
    this.wildfire = new Wildfire(this.scene, field, this.magic, this.tierName, {
      roads: this.roads, scatter: this.scatter, field,
    });
    this.wildfire.onSpread = (kind) => this.onFireSpread(kind);
    this.altar = new WindAltar(this.scene, field, this.tier);
    this.quests = new Quests();
    this.player.glideUnlocked = this.quests.glide;
    // the seven beasts of the seven lands: each with its own shape and its own
    // way of moving, frozen under the title and in cutscenes and culled by distance
    this.beasts = new Beasts(this.scene, this.field, this.tierName, { cave: this.cave });
    this._stepAt = -9;
    this.beasts.onFootstep = (x, y, z, p) => {
      if (this.time - this._stepAt < 0.55) return;
      this._stepAt = this.time;
      if (this.camRig) this.camRig.addShake(0.10 * p);
      this.dust(x, y + 0.2, z, 5);
      this.magic.particles.spawn(x, y + 0.6, z, 0, 0.4, 0, 0.42, 0.36, 0.28, 0.9, 1.4, 0.4, 0.7);
      if (p > 0.4) sfx.beastCall('ent', p * 0.6);
    };
    this.beasts.onDust = (x, y, z, n) => this.dust(x, y, z, n);
    this.beasts.onSpark = (x, y, z, n, heat) => this.spark(x, y, z, n, heat);
    this.beasts.onMist = (x, y, z, n) => {
      for (let i = 0; i < n; i++) {
        this.magic.smoke.spawn(
          x + (Math.random() - 0.5) * 1.2, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 3.4, -0.4 - Math.random() * 1.4, (Math.random() - 0.5) * 3.4,
          0.62, 0.82, 0.94, 1.5, 1.5 + Math.random(), 0.5, 1.5
        );
      }
    };
    this.beasts.onCall = (kind, x, y, z) => {
      const d = this.player ? Math.hypot(this.player.pos.x - x, this.player.pos.z - z) : 999;
      sfx.beastCall(kind, clamp(1 - d / 340, 0.12, 1));
    };

    // the seven hidden gems, and the bow that can claim them
    this.relics = new Relics(this.scene, this.field, this.tierName, { cave: this.cave });
    this.relics.onShatter = (it) => {
      sfx.relicBreak();
      const c = it.def.color;
      const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
      for (let i = 0; i < 42; i++) {
        const a = Math.random() * Math.PI * 2, s = 1.2 + Math.random() * 4.2;
        this.magic.particles.spawn(
          it.pos.x, it.pos.y, it.pos.z,
          Math.cos(a) * s, 1.0 + Math.random() * 3.4, Math.sin(a) * s,
          r, g, b, 0.22 + Math.random() * 0.3, 0.8 + Math.random() * 0.9, 2.6, 1.1
        );
      }
      if (this.camRig) this.camRig.addShake(0.16);
      if (this.beasts) { this.beasts.react(it.def.beast); sfx.beastCall(it.def.beast, 0.9); }
    };
    this.relics.onCollect = (it) => {
      this.ui.showToast(t(`relic.${it.id}.name`), t('relic.toast', { n: this.relics.fragments, total: this.relics.total }), 5200);
      this.ui.setRelics(this.relics.snapshot());
      if (this.map) this.map.setRelics(this.relics.snapshot());
    };
    this.relics.onCraft = (kind) => {
      sfx.chime(1.1);
      this.ui.showToast(t(kind === 'weapon' ? 'relic.weapon.name' : 'relic.armor.name'), t('relic.craft.toast'), 5600);
      this.ui.setRelics(this.relics.snapshot());
    };
    this.bow = new Bow(this);
    this.bow.unlocked = !!this.quests.bow;
    this.bow.onGround = (pos) => {
      sfx.arrowHit(this.desert && this.desert.heat > 0.01 ? 'stone' : 'wood');
      this.dust(pos.x, pos.y, pos.z, 2);
      // an arrow in a log or a boulder is as good as a hand on it
      if (this.harvest) this.harvest.arrowHit(pos);
    };
    this.bow.onBeast = (b) => {
      sfx.arrowHit('wood');
      if (this.beasts) this.beasts.hit(b.id, b);
    };
    this.bow.onRelic = () => { /* the relic's own collect callback rings the rest */ };
    // M5 · the life of the road: the hearths, the fishing banks, the forage
    // patches, the village boards and the research desk at Asel's camp
    try {
      this.life = new Life(this);
      this.lifeui = new LifeUI(this);
    } catch (err) {
      console.warn('life unavailable', err);
      this.life = null;
      this.lifeui = null;
    }
    this.bandits = null;
    this.wireQuests();
    this.magic.onImpact = (pos, big) => {
      // a bolt that lands on the dry floor of the wood sets it alight, and the
      // flame walks from there with the wind (wildfire.js)
      if (this.wildfire) this.wildfire.ignite(pos, big ? 3.8 : 2.0, big ? 1.5 : 1);
      // the blast front rolls over the mage: cape and hair take the hit
      if (this.player) this.player.blast(pos, big ? 3.4 : 1.25);
      this.magicHitRunes(pos, big);
      if (this.prologue) this.prologue.blast(pos, big);
      if (this.bandits) this.bandits.blast(pos, big);
      // M6 · a spell burst that reaches a guardian or its ward pillars
      if (this.bosses) this.bosses.blast(pos, big);
      // M5 · the research tree's chain fireball and smouldering burn
      if (this.life) this.life.onSpellImpact(pos, big);
      // a burst among the stands takes the wood, the stone and the ether crystal
      if (this.harvest) this.harvest.blast(pos, big);
      // on the frost ridge a burst shatters falling rock and cracks open ore
      if (this.mountain) this.mountain.blast(pos, big);
      // in the dunes a burst breaks sun crystal out of the rock
      if (this.desert) this.desert.blast(pos, big);
      // under the rock the blast shatters the seams of the cavern
      if (this.cave) this.cave.blast(pos, big);
      // a spell inside the grove sends a ring through the spore air
      if (this.mushrooms) {
        this.mushrooms.wave(pos, big ? 1.7 : 1.0);
        if (groveWeight(pos.x, pos.z) > 0.12) {
          sfx.spore(big ? 1.2 : 0.9);
          if (!this._sporeHint) {
            this._sporeHint = true;
            this.ui.hint(t('mushroom.spore.wave'), 2600);
          }
        }
      }
      sfx.hit(big ? 1.25 : 1);
    };
    // a fireball or meteor that meets a body bursts there, not behind it
    this.magic.onProjectileHit = (p) => (this.harvest ? this.harvest.onProjectileHit(p) : null)
      || (this.mountain ? this.mountain.onProjectileHit(p) : null)
      || (this.desert ? this.desert.onProjectileHit(p) : null)
      || (this.cave ? this.cave.onProjectileHit(p) : null)
      || (this.prologue && this.prologue.onProjectileHit(p))
      || (this.bosses ? this.bosses.onProjectileHit(p) : null)
      || (this.bandits ? this.bandits.onProjectileHit(p) : null);

    ui.progress(0.92, '지도를 그리는 중…');
    await nextFrame();
    this.map = new WorldMap(field, this.roads, this.landmarks, this.ui);
    this.map.setQuests(this.quests);
    if (this.life) this.map.setSpots(this.life.mapSpots());
    // M5 · the side missions in the world: their givers, their boards, the things
    // to pick up and the places where something has to be done
    try {
      this.questprops = createQuestProps(this.scene, this.field, this.tier, this, this.quests);
    } catch (err) {
      console.warn('quest props unavailable', err);
      this.questprops = null;
    }
    this.cinematic = new Cinematic(this.ui, this.map, this);
    this.ui.onMapClosed = () => {};
    // the guests who come up to see the homestead once a roof stands on it
    try {
      this.visitors = this.buildings ? new Visitors(this.scene, this.field, this.buildings, this) : null;
    } catch (err) {
      console.warn('visitors unavailable', err);
      this.visitors = null;
    }
    if (this.map && this.buildings) {
      this.map.setEstate(this.buildings.mapInfo());
      this._mapEstateRev = this.buildings.mapRev;
    }

    // the royal seat above the road and the village beneath it: they stand only
    // on the prologue's own page (prologue.html). The open world never creates
    // them, so no view, height or hour of travel can show the palace or its town.
    if (this.prologuePage) {
      ui.progress(0.93, '왕좌와 성문을 세우는 중…');
      await nextFrame();
      try {
        this.palace = createPalace(this.scene, field, this.tier);
        this.village = createVillage(this.scene, field, this.roads, this.tier);
      } catch (err) {
        console.warn('palace unavailable', err);
        this.palace = null;
        this.village = null;
      }
    }

    ui.progress(0.94, '잔불을 피우는 중…');
    await nextFrame();
    try {
      this.npc = new NPC(this.scene, field, this.camera, this.player, this.ui, this);
      this.scene.add(this.npc.root);
    } catch (err) {
      console.warn('npc unavailable', err);
      this.npc = null;
    }

    // the gangs that hold the roads
    await nextFrame();
    try {
      this.bandits = new Bandits(this.scene, field, this.roads, this.tier, {
        onHurtPlayer: (dmg, from, at) => this.hurtPlayer(dmg, from, at),
        onKill: (b, camp) => this.onBanditKill(b, camp),
        onAlert: (kind, b) => this.onBanditAlert(kind, b),
        onSpark: (x, y, z, n, heat) => this.spark(x, y, z, n, heat),
        onDust: (x, y, z, n) => this.dust(x, y, z, n),
      });
      this.ui.setHp(this.hp, this.hpMax);
      this.ui.setPurse(this.coins, this.shards);
      // the map knows where the gangs pitch their camps
      if (this.map && this.bandits) this.map.setCamps(this.bandits.camps);
    } catch (err) {
      console.warn('bandits unavailable', err);
      this.bandits = null;
    }

    // the prologue drives the world until it is finished, then chapter one does —
    // and it lives only on its own page, beside the palace it burns
    if (this.prologuePage) {
      this.prologue = new Prologue(this);
      if (this.palace && this.village) this.prologue.setPieces(this.palace, this.village);
    }

    // M4 · the companions: trust, the party, and the bodies that walk with him
    try {
      this.companions = new Companions(this);
      if (this.quests && this.quests.done) this.companions.onChapterOne({ silent: true });
    } catch (err) {
      console.warn('companions unavailable', err);
      this.companions = null;
    }

    // M6 · the dungeons and the three tiers of wardens
    try {
      this.bosses = new Bosses(this);
      if (this.map && this.map.setBosses) this.map.setBosses(this.bosses.mapList());
    } catch (err) {
      console.warn('bosses unavailable', err);
      this.bosses = null;
    }

    // ---- input
    this.input = new Input(canvas, {
      touchMode: (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /iPhone|iPad|Android/i.test(navigator.userAgent),
    });
    this.input.onZoom = (dz) => { this.zoom = Math.max(0.72, Math.min(1.75, (this.zoom || 1) + dz)); };
    this.input.onStickChange = (s) => ui.updateStick(s);
    ui.onTouchPress = (a) => this.input.press(a);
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
    if (this.canopy) this.canopy.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.wildfire) this.wildfire.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.mushrooms) this.mushrooms.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.updraft) this.updraft.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.greattree) this.greattree.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.treeUpdraft) this.treeUpdraft.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.mountain) this.mountain.setPixelRatio((this.dpr || 1) * this.tier.renderScale);
    if (this.desert) this.desert.setPixelRatio((this.dpr || 1) * this.tier.renderScale);

    // every lit material samples the cascade maps itself
    this.shadows.patchScene(this.scene);
    // …and the same aerial perspective: one atmosphere for terrain, sward,
    // trees, stone, cloth and skin alike
    this.atmosMatCount = patchScene(this.scene, this.atmos);
    // the wood's shade rides the terrain shader as a world-space cover map, so
    // the floor is cool and dark under the canopy without a decal per tree
    if (this.canopy && this.terrain) this.canopy.patch(this.terrain.material);

    // warm up shaders so the first frames do not hitch
    if (this.player && this.player.wings) this.player.wings.warm();
    try { renderer.compile(this.scene, this.camera); } catch (e) { /* ignore */ }
    if (this.player && this.player.wings) this.player.wings.unwarm();
    // three's validateProgram probe reports spurious VALIDATE_STATUS failures on
    // software rasterisers (empty info log, GL_NO_ERROR); everything is compiled
    // and checked above, so the debug probe is off for play
    renderer.debug.checkShaderErrors = false;
    ui.progress(1, '대륙이 눈을 뜨기를 기다립니다.');
    ui.setQualityLabel(this.tierName);
    ui.setQualityButtons('auto');
    ui.ready(this.input.touchMode
      ? '왼쪽 조이스틱 이동 · 오른쪽 드래그 시점 · 버튼으로 점프·화염구·메테오 · 건설 버튼으로 영지 건설'
      : '이동 WASD · 시점 마우스 · 달리기 Shift · 점프 Space · 공중에서 다시 Space로 활공 · 화염구 F · 메테오 Q · 임무 J · 건설 B');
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
    ui.applyAudioSettings(this.bgmVol, this.sfxVol, this.audioMuted);
    if (this.sensValue) this.input.lookSensitivity = this.sensValue;
    this.camRig.mode = this.viewMode;
    this.ui.setViewLabel(this.viewMode);
    this.camRig.shiftLock = this.shiftLock;
    this.ui.setLock(this.shiftLock);
    this.ui.applyLocale();
    this.onQuestChange(this.quests.snapshot());
    if (this.relics) this.ui.setRelics(this.relics.snapshot());

    ui.onStart = () => this.start();
    const params = new URLSearchParams(location.search);
    if (this.prologuePage) {
      // the prologue page has no title screen: the boot veil lifts straight onto
      // the night road (or the saved stage of the prologue)
      this.title = null;
      const stageParam = params.get('stage');
      if (stageParam !== null && this.prologue) {
        const st = Math.max(1, Math.min(4, parseInt(stageParam, 10) || 1));
        const saved = this.prologue.data;
        this.prologue.data = {
          ...saved, v: 1, done: false,
          stage: st === 1 ? 0 : st,
        };
        this.prologue.stage = this.prologue.data.stage;
        this.prologue.save();
      }
      this.beginPlay({ boot: true, replay: params.get('replay') === '1' });
    } else {
      // the dark title screen: the loading veil lifts onto him sitting by the fire
      this.title = new TitleScreen(this);
      const skipTitle = params.get('skipTitle') === '1' || params.get('fromPrologue') === '1';
      if (skipTitle) {
        this.title.state = 'done';
        this.title.group.visible = false;
        this.beginPlay({ fromPrologue: params.get('fromPrologue') === '1' });
      } else {
        this.title.enter();
        // verification affordances: hold the title at one moment of the wake
        if (params.get('wake')) this.title.seek(parseFloat(params.get('wake')) || 0);
      }
    }
    if (params.get('settings') === '1') this.ui.openSettings();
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
    const minimal = this.tier.post === false;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: minimal ? THREE.UnsignedByteType : THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      samples: this.tier.msaa,
    });
    if (!minimal) rt.depthTexture = this.makeDepthTexture(w, h);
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
    ui.onSettingsClose = () => { this.paused = false; this.input.enabled = true; this.onSettingsClosed(); };
    ui.onView = () => this.toggleView();
    ui.onLock = () => this.toggleLock();
    ui.onViewDefault = (v) => { this.setView(v); this.saveSettings({ view: v }); };
    ui.onLockMode = (m) => {
      this.lockMode = m;
      if (m === 'off') this.setLock(false);
      ui.setLock(this.shiftLock);
      this.saveSettings({ lockMode: m });
    };
    ui.onBgmVol = (v) => {
      this.bgmVol = setBgmVolume(v);
      this.saveSettings({ bgm: this.bgmVol });
    };
    ui.onSfxVol = (v) => {
      this.sfxVol = setSfxVolume(v);
      this.saveSettings({ sfx: this.sfxVol });
    };
    ui.onMute = (on) => {
      this.audioMuted = setMuted(on);
      this.saveSettings({ mute: this.audioMuted });
      ui.setMuteState(this.audioMuted);
    };
    ui.onSensitivity = (v) => {
      this.sensValue = v;
      if (this.input) this.input.lookSensitivity = v;
      this.saveSettings({ sens: v });
    };
    ui.onEscape = () => ui.openSettings();
    ui.onTalk = () => this.interact();
    // the bow on the phone, and the forge of the seven shards
    ui.onBow = () => { if (this.bow) this.bow.toggle(); };
    ui.onCraft = (kind) => this.craftLegend(kind);
    if (ui) ui.onPurse = () => this.saveWallet();
    ui.relicMats = () => this.materials;
    // the materials page opens on the bag as it stands now
    ui.onQuestsOpen = () => { this.refreshBag(); if (this.companions) this.companions.syncHud(); };
    // M5 · the journal's buttons: take a mission on, pin it to the tracker, eat
    ui.onQuestAccept = (id) => { this.quests.acceptSub(id); };
    ui.onQuestTrack = (id) => {
      this.quests.trackSub(id);
      this.ui.renderQuests(this.quests.snapshot());
    };
    ui.onQuestTurnIn = (id) => { this.quests.turnInSub(id); };
    ui.onItemUse = (id) => this.useQuestItem(id);
    ui.onCompanionAction = (id, act) => this.companionAction(id, act);
    ui.onCompanionStance = (id, st) => { if (this.companions) this.companions.setStance(id, st); };
    // 지령: a row of the bar, a tile of the phone strip or a slice of the wheel
    ui.onCommand = (id) => { this.commandOrder(id); };
    // M5 · the journal's life pages and the fishing pulls
    ui.onLifeAction = (act, id) => { if (this.lifeui) this.lifeui.action(act, id); };
    ui.onResearchUnlock = (id) => { if (this.life) this.life.uiResearchUnlock(id); };
    ui.onDailyAction = (act, id) => { if (this.life) this.life.uiDailyAction(act, id); };
    // H · a quick bite from the pantry: food when hurt, otherwise a draught
    window.addEventListener('keydown', (ev) => {
      if (ev.code !== 'KeyH' || ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (!this.started || !this.life) return;
      if (this.ui.settingsOpen || this.ui.questsOpen || this.ui.dialogOpen || this.cinematicLock) return;
      if (this.cinematic && this.cinematic.active) return;
      if (this.prologue && this.prologue.running) return;
      if (this.life.fishState.active || (this.lifeui && this.lifeui.isOpen)) return;
      ev.preventDefault();
      this.quickUse();
    });
    ui.onMap = () => this.toggleMap();
    ui.onPrologueReplay = () => {
      ui.closeSettings();
      if (this.prologuePage && this.prologue) { this.prologue.restart(); return; }
      // the open world has no palace: replaying opens the prologue's own page from its first gate
      this.goToPrologue('replay=1');
    };
    ui.onHeroOpen = () => {
      this.paused = true;
      if (this.input) this.input.enabled = false;
      if (this.castQueue) this.castQueue.length = 0;
    };
    ui.onHeroClose = () => {
      this.paused = false;
      if (this.input) {
        this.input.enabled = true;
        this.input.firePressed = this.input.meteorPressed = false;
      }
    };
    this.refreshBag();
  }

  applyTier(name) {
    const old = this.tierName;
    const oldPost = this.tier ? this.tier.post !== false : true;
    this.tierName = name;
    this.tier = { ...TIERS[name] };
    setPbrTier(name);
    // what can be changed live without a reload
    if (this.grass) this.grass.applyQuality(this.tier);
    if (this.player) this.player.applyQuality(this.tier);
    if (this.sky) {
      this.sky.uniforms.uCloudLayers.value = this.tier.cloudLayers;
      this.sky.uniforms.uCloudOct.value = this.tier.cloudOctaves;
      this.sky.uniforms.uSteps.value = this.tier.skySteps;
    }
    if (this.shadows) this.shadows.setTier(name);
    if (this.canopy) this.canopy.setTier(name);
    if (this.wildfire) this.wildfire.setTier(name);
    if (this.mushrooms) this.mushrooms.setTier(name);
    if (this.updraft) this.updraft.setTier(name);
    if (this.greattree) this.greattree.setTier(name);
    if (this.treeUpdraft) this.treeUpdraft.setTier(name);
    if (this.mountain) this.mountain.setTier(name);
    if (this.desert) this.desert.setTier(name);
    if (this.cave) this.cave.setTier(name);
    if (this.harvest) this.harvest.setTier(name);
    if (this.post) {
      this.post.bloomStrength = this.tier.bloom;
      this.post.quality.bloom = this.tier.bloom;
    }
    if (this.renderer) {
      this.renderer.shadowMap.enabled = this.tier.shadow;
    }
    if (this.renderer) this.resize();
    this.ui.setQualityLabel(name);
    if (old !== name) this.ui.hint(`${TIERS[name].label} 화질로 조정했습니다.`, 2200);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.width = w; this.height = h;
    // internal detail is capped by the tier, the CSS canvas keeps full sharpness
    this.dpr = Math.min(window.devicePixelRatio || 1, (this.tier && this.tier.dprCap) || 2);
    if (this.renderer) {
      this.renderer.setPixelRatio(this.dpr * (this.tier?.canvasScale || 1));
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
    if (this.greattree) this.greattree.setPixelRatio(this.dpr * (this.tier?.renderScale || 1));
    if (this.treeUpdraft) this.treeUpdraft.setPixelRatio(this.dpr * (this.tier?.renderScale || 1));
    if (this.mountain) this.mountain.setPixelRatio(this.dpr * (this.tier?.renderScale || 1));
    if (this.desert) this.desert.setPixelRatio(this.dpr * (this.tier?.renderScale || 1));
  }

  makeSceneTargetForCurrent() {
    if (this.sceneRT) this.sceneRT.dispose();
    const w = Math.max(2, Math.round(this.pixelW * (this.tier?.renderScale || 1)));
    const h = Math.max(2, Math.round(this.pixelH * (this.tier?.renderScale || 1)));
    const minimal = !!(this.tier && this.tier.post === false);
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: minimal ? THREE.UnsignedByteType : THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      samples: this.tier ? this.tier.msaa : 0,
    });
    if (!minimal) this.sceneRT.depthTexture = this.makeDepthTexture(w, h);
    return this.sceneRT;
  }

  setView(v) {
    this.viewMode = v;
    // the rig blends between the two eyes on its own: no snap, and the body
    // steps in or out of the frame as the eye travels
    if (this.camRig) this.camRig.mode = v;
    this.ui.setViewLabel(v);
    this.applyViewVisibility();
  }

  toggleView() {
    // a cutscene or the title never reads a view key
    if (this.cinematic && this.cinematic.active) return;
    if (!this.started) return;
    this.setView(this.viewMode === 'third' ? 'first' : 'third');
    this.ui.hint(t(this.viewMode === 'first' ? 'view.hint.first' : 'view.hint.third'), 1800);
  }

  setLock(on) {
    this.shiftLock = !!on;
    this.ui.setLock(this.shiftLock);
    if (this.camRig) this.camRig.shiftLock = this.shiftLock;
  }

  toggleLock() {
    if (this.cinematic && this.cinematic.active) return;
    if (!this.started) return;
    // the setting "off" means the lock is not part of this player's controls
    if (this.lockMode === 'off') return;
    this.setLock(!this.shiftLock);
    this.ui.hint(t(this.shiftLock ? 'lock.hint.on' : 'lock.hint.off'), 1600);
  }

  // first person: the body would sit in the lens, so it steps out of the frame
  // and the hands-and-staff viewmodel takes its place
  applyViewVisibility() {
    if (!this.camRig) return;
    // hysteresis: on the way in the body steps out as soon as the eye starts to
    // move, on the way out it only returns once the boom is far enough back
    const fp = this.viewMode === 'first'
      ? this.camRig.modeBlend > 0.02
      : this.camRig.modeBlend > 0.55;
    if (fp === this._fpOn) return;
    this._fpOn = fp;
    if (this.player) this.player.root.visible = !fp;
    if (this.fpHands) this.fpHands.setActive(fp);
    if (this.ui) this.ui.setReticle(fp);
  }

  toggleMap() {
    if (!this.map) return;
    if (this.cinematic && this.cinematic.active) return;
    this.map.toggle();
    if (this.map.isOpen) this.map.explore(this.player.pos.x, this.player.pos.z, 260);
  }

  checkDiscovery() {
    if (!this.map || this.discoveryOff || (this.cinematic && this.cinematic.active)) return;
    // the prologue owns the palace gate: no place-card while it is running
    if (this.prologue && this.prologue.running) return;
    const p = this.player.pos;
    for (const lm of this.landmarks) {
      if (this.map.found.has(lm.id)) continue;
      if (lm.id === 'camp') continue;
      const d = Math.hypot(p.x - lm.x, p.z - lm.z);
      if (d < lm.r) {
        // playDiscovery saves the discovery itself and refuses a second time
        this.cinematic.playDiscovery(lm.id);
        break;
      }
    }
  }

  handleCameraInput() {
    const i = this.input;
    // the ghost owns the keys while it is up: no map, view or bow toggles mid-placement
    if (this.buildings && this.buildings.placing) {
      i.mapPressed = false; i.viewPressed = false; i.weaponPressed = false; i.bowPressed = false; i.lockPressed = false;
      return;
    }
    if (i.mapPressed) this.toggleMap();
    if (this.cinematic && this.cinematic.active) return;
    if (i.weaponPressed || i.bowPressed) { if (this.bow) this.bow.toggle(); }
    if (i.viewPressed) this.toggleView();
    if (this.lockMode === 'hold') this.setLock(i.keys.has('AltLeft') || i.keys.has('AltRight'));
    else if (i.lockPressed && this.lockMode !== 'off') this.toggleLock();
  }

  start(opts = {}) {
    if (this.title && this.title.state !== 'done' && this.title.state !== 'loading') {
      this.title.finish({ skipped: true, instant: opts.instant !== false });
      return;
    }
    this.beginPlay(opts);
  }

  // the prologue lives on its own page; any hand-off to it is a page change
  goToPrologue(query = '') {
    if (this._leaving) return;
    this._leaving = true;
    try { this.ui.veil(true); } catch (e) { /* ignore */ }
    const url = PROLOGUE_URL + (query ? `?${query}` : '');
    setTimeout(() => { try { location.assign(url); } catch (e) { location.href = url; } }, 60);
  }

  // the name and element chosen at the king's audience, read from the save the
  // prologue wrote ('aetheria.prologue') — the open world has no Prologue object
  applySavedHero() {
    const data = loadPrologueSave();
    const el = heroElement(data);
    const name = String(data.name || '').trim() || t('prologue.hero.defaultName');
    this.ui.setHero(name, t(`element.${el}`), ELEMENT_TINT[el]);
    applyElementTint(this, el);
    return { name, element: el };
  }

  // chapter one starts at the ember camp, facing Asel's fire
  startAtCamp() {
    const CAMP = { x: 24, z: 74 };
    const p = this.player, c = this.camRig, field = this.field;
    const face = Math.atan2(PLACES.camp.x - CAMP.x, PLACES.camp.z - CAMP.z);
    const y = field.sample(CAMP.x, CAMP.z) + 0.1;
    p.pos.set(CAMP.x, y, CAMP.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.glideDeployed = false;
    p.yaw = face;
    p.root.position.copy(p.pos);
    p.root.rotation.y = face;
    c.yaw = face + Math.PI;
    c.pitch = 0.2;
    c.target.set(CAMP.x, y + 1.46, CAMP.z);
    const cy = Math.cos(c.pitch);
    c._smoothPos.set(CAMP.x + Math.sin(c.yaw) * cy * c.dist, y + 1.46 + Math.sin(c.pitch) * c.dist, CAMP.z + Math.cos(c.yaw) * cy * c.dist);
    this.camera.position.copy(c._smoothPos);
    this.camera.lookAt(c.target);
    p.updateIdle(0.016, { camRig: c });
  }

  // the world takes over from the title (or from a plain start)
  beginPlay(opts = {}) {
    if (this.started || !this.input || this._leaving) return;
    // the open world has no palace: a new game (prologue not yet finished) is
    // played on the prologue's own page first. ?skipPrologue=1 is the dev skip.
    if (!this.prologuePage) {
      const devSkip = new URLSearchParams(location.search).get('skipPrologue') === '1';
      if (!prologueDone() && !devSkip) { this.goToPrologue(); return; }
    }
    // the wake flash must not outlive the hand-off: on a phone the frame loop
    // already belongs to the world, so the overlay fades itself out from here
    const wf = this.title && this.title.dom && this.title.dom.flash;
    if (wf) {
      if (this.title) this.title.flashT = undefined;
      wf.style.transition = 'opacity 1.15s ease-out';
      wf.style.opacity = '0';
      setTimeout(() => { wf.style.transition = ''; wf.style.opacity = '0'; }, 1300);
    }
    if (opts.fromTitle && this.title) {
      // the title held the sun down at night: give the world its own hour back
      this.timeOfDay = this.title.savedTod ?? this.timeOfDay;
      this.autoTod = !!this.title.savedAutoTod;
      this.sky.setTimeOfDay(this.timeOfDay);
      this.sky.tickFog(this.renderer);
      if (this.ui.el.autoTod) this.ui.el.autoTod.classList.toggle('on', this.autoTod);
      this.ui.el.tod.value = Math.round(this.timeOfDay * 100);
    }
    this.started = true;
    unlockAudio();
    // the score joins in once the browser has had its gesture (the PLAY click)
    if (this.music) this.music.unlock();
    this.ui.start();
    this.ui.hint(this.input.touchMode ? '오른쪽을 드래그해 둘러보세요' : '마우스를 움직여 둘러보세요 · 클릭하면 시점이 고정됩니다', 5200);
    if (!this.input.touchMode) this.input.requestLock();
    this.input.enabled = true;
    // anything pressed during the title must not fire on the first frame of play
    this.input.viewPressed = false;
    this.input.lockPressed = false;
    this.input.firePressed = false;
    this.input.meteorPressed = false;
    this.input.slidePressed = false;
    this.input.jumpPressed = false;
    this.camRig.mode = this.viewMode;
    this.camRig.modeBlend = this.viewMode === 'first' ? 1 : 0;
    this.applyViewVisibility();
    this.camRig.yaw = this.player.yaw + Math.PI + 0.35;
    this.camRig.pitch = 0.26;
    this.camRig.dist = 4.5;
    // start the boom where the title camera left off, so nothing snaps
    this.camRig._smoothPos.copy(this.camera.position);
    this.camRig.target.set(this.player.pos.x, this.player.pos.y + 1.46, this.player.pos.z);
    this.camera.fov = this.camRig.fovBase;
    this.camera.updateProjectionMatrix();
    // the prologue page takes the mage from here: the night road to the gate, or
    // the saved stage. The open world starts chapter one at the ember camp.
    if (this.prologuePage) {
      if (this.prologue) {
        this.ui.setPrologueActive(!this.prologue.done);
        if (opts.replay) this.prologue.restart();
        else this.prologue.onPlayStart();
      }
    } else {
      this.ui.setPrologueActive(false);
      this.applySavedHero();
      this.startAtCamp();
      if (opts.fromPrologue) {
        this.timeOfDay = 0.55;
        this.sky.setTimeOfDay(this.timeOfDay);
        this.sky.tickFog(this.renderer);
        if (this.ui.el.tod) this.ui.el.tod.value = Math.round(this.timeOfDay * 100);
        this.ui.showToast(t('prologue.done.toast'), t('prologue.done.sub'), 5200);
        this.ui.hint(t('prologue.done.hint'), 7000);
      }
      if (this.quests) this.onQuestChange(this.quests.snapshot());
    }
    // now that he stands in his opening place, the score picks the right theme
    if (this.music && this.music.started) this.music.setTheme(this.music.resolve(), 2.0, true);
  }

  onSettingsClosed() {
    // the title keeps its own hour while its menu is up
    if (this.title && (this.title.state === 'title' || this.title.state === 'waking')) {
      this.timeOfDay = TITLE_NIGHT;
      this.sky.setTimeOfDay(TITLE_NIGHT);
      this.sky.tickFog(this.renderer);
    }
  }

  // a counter, a hearth or a person at the side of the lane
  townInteract(npc) {
    if (!npc || !this.townui) return;
    if (npc.role === 'shop') { this.townui.openShop(npc); return; }
    if (npc.role === 'inn') { this.townui.openInn(npc); return; }
    if (npc.role === 'craft') { this.townui.openCraft(npc); return; }
    if (npc.role === 'bless') { this.townui.openBless(npc); return; }
    this.startFolkTalk(npc);
  }

  // a townsperson's own tongue: its own little graph, kept across reloads
  startFolkTalk(npc) {
    if (!this.towns || !npc) return;
    const first = this.towns.talk.start(npc);
    if (!first) return;
    this._folkPick = (id) => {
      const next = this.towns.talk.pick(id);
      if (!next) { this.ui.closeDialog(); return; }
      this.ui.showDialog(next, this._folkPick);
    };
    this.ui.onDialogClose = () => this.towns.talk.end();
    this.ui.showDialog(first, this._folkPick);
  }

  talkToNPC() {
    if (!this.npc || this.npc.hidden) return;
    const first = this.npc.interact();
    if (!first) return;
    // the first lesson of the chapter is simply this conversation
    if (this.quests) this.quests.noteTalk();
    // M4 · the daily talk and the deep answer both raise Asel's trust
    if (this.companions) this.companions.onAselTalk();
    this._dlgPick = (id) => {
      if (this.companions) {
        if (id === 'comp.join') this.companions.join('asel');
        else if (id === 'comp.leave') this.companions.dismiss('asel');
        else this.companions.onAselChoice(id);
      }
      const next = this.npc ? this.npc.choose(id) : null;
      if (!next) { this.ui.closeDialog(); return; }
      this.ui.showDialog(next, this._dlgPick);
    };
    this.ui.onDialogClose = () => { if (this.npc) this.npc.endTalk(); };
    this.ui.showDialog(first, this._dlgPick);
  }

  // a companion within arm's reach: their own gothic dialog (trust, gift, join/leave)
  startCompanionTalk(id) {
    if (!this.companions || !id) return;
    const first = this.companions.talkTo(id);
    if (!first) return;
    this._compPick = (opt) => {
      const next = this.companions ? this.companions.pick(opt) : null;
      if (!next) { this.ui.closeDialog(); return; }
      this.ui.showDialog(next, this._compPick);
    };
    this.ui.onDialogClose = () => { if (this.companions) this.companions.endTalk(); };
    this.ui.showDialog(first, this._compPick);
  }

  // the journal's 동료·부대 tab: 합류 / 대기 보내기
  companionAction(id, act) {
    if (!this.companions) return null;
    let r = null;
    if (act === 'join') r = this.companions.join(id);
    else if (act === 'dismiss') r = this.companions.dismiss(id);
    this.companions.syncHud();
    return r;
  }

  // ---------------------------------------------------------- M4 · 지령
  // an order may be given only where the keeper still holds the road: not under
  // the letterbox, a menu, a talk, a shop, the build ghost or a fallen body
  canCommand() {
    if (!this.started || !this.companions) return false;
    if (this.playerDown) return false;
    if (this.cinematic && this.cinematic.active) return false;
    if (this.cinematicLock) return false;
    if (this.prologue && this.prologue.running) return false;
    if (this.title && this.title.state && this.title.state !== 'done') return false;
    const ui = this.ui;
    if (!ui) return false;
    if (ui.settingsOpen || ui.dialogOpen || ui.questsOpen || ui.heroOpen) return false;
    if (this.townui && this.townui.isOpen) return false;
    if (this.buildui && this.buildui.isOpen) return false;
    if (this.buildings && this.buildings.placing) return false;
    if (this.life && (this.life.fishState.active || (this.lifeui && this.lifeui.isOpen))) return false;
    return true;
  }

  commandOrder(id) {
    if (!this.companions) return { ok: false, reason: 'none' };
    if (!this.canCommand()) return this.companions.refuse('locked');
    return this.companions.setCommand(id);
  }

  updateCommandHud() {
    if (!this.ui || !this.ui.setCommandVisible) return;
    const on = this.canCommand() && !!this.companions && this.companions.hasParty();
    this.ui.setCommandVisible(on);
  }

  // ---------------------------------------------------------- quest wiring
  wireQuests() {
    const q = this.quests;
    if (this.npc) this.npc.quests = q;
    this.player.onGlideLocked = () => {
      this.ui.hint(t('glide.locked'), 4600);
      this.updateGlideHud(true);
    };
    q.on('change', (snap) => this.onQuestChange(snap));
    q.on('objective', (o) => {
      this.ui.hint(t('quest.objectiveDone', { name: t(o.key) }), 3400);
    });
    q.on('complete', () => this.playGlideUnlock());
    // the first lesson of chapter one hands over the ember bow (Asel's gift)
    q.on('bow', () => this.onBowUnlock());
    this.syncBowState(true);
    // ---- M5 · the side missions: accepted, each step, ready, finished, and the
    // chapters opening one after the other
    q.onGrant = (grant, quest) => this.grantQuest(grant, quest);
    q.onTake = (mat, n) => this.takeQuestMat(mat, n);
    q.on('subaccept', ({ id, quest }) => {
      this.ui.showToast(t('quest.acceptedTitle'), t('quest.acceptedSub', { name: t(quest.titleKey) }), 3400);
      sfx.chime(0.7);
      this.refreshBag();
      void id;
    });
    q.on('substep', ({ quest, objective, count, total, done }) => {
      const icon = objective.icon || '';
      const name = icon ? t(`qitem.${icon}.name`) : t(objective.key);
      if (done) {
        this.ui.showToast(t('quest.stepDone', { name: t(objective.key) }), `${count}/${total}`, 2600);
        sfx.chime(0.85);
      } else {
        this.ui.hint(`${name} ${count}/${total}`, 1800);
        sfx.chime(0.4);
      }
      void quest;
    });
    q.on('subready', ({ quest }) => {
      this.ui.showToast(t('quest.readyToast', { name: t(quest.titleKey) }), t('quest.giverHint', { name: t(quest.giver.nameKey) }), 4200);
      sfx.chime(1.0);
    });
    q.on('chapter', ({ chapter, opened, done }) => {
      if (opened) {
        this.ui.showToast(t('quest.chapterOpen', { name: t('chapter.2.title') }), t('chapter.2.summary'), 5200);
        sfx.chime(1.1);
      } else if (done && chapter === 2) {
        this.ui.showToast(t('quest.chapterDone', { name: t('chapter.2.title') }), t('chapter.3.title'), 5200);
        sfx.chime(1.2);
      }
    });
    q.on('goal', ({ key }) => {
      this.ui.showToast(t('quest.stepDone', { name: t(key) }), t('chapter.2.title'), 3000);
      sfx.chime(0.9);
    });
    this.altar.setReady(q.readyForTrial || q.done);
    this._prevReady = q.readyForTrial;
    this.refreshQuestMods();
  }

  // a finished mission's pay: silver into the purse, materials into the bag, and
  // the gothic toast that says what came of it
  grantQuest(grant, quest) {
    const parts = [];
    if (grant.coins) {
      this.coins += grant.coins;
      this.shards = this.shards || 0;
      if (this.ui.setPurse) this.ui.setPurse(this.coins, this.shards);
      parts.push(t('quest.rewardCoins', { n: grant.coins }));
    }
    if (grant.mats) {
      for (const k of Object.keys(grant.mats)) {
        this.materials[k] = (this.materials[k] || 0) + grant.mats[k];
        parts.push(`${t(`mat.${k}.name`)} +${grant.mats[k]}`);
      }
    }
    if (grant.items) {
      for (const k of Object.keys(grant.items)) parts.push(`${t(`qitem.${k}.name`)} ×${grant.items[k]}`);
    }
    this.refreshBag();
    this.ui.showToast(t('quest.subDoneTitle'),
      t('quest.subDoneSub', { name: t(quest.titleKey), reward: parts.join(' · ') }), 5600);
    sfx.chime(1.15);
    if (this.player) this.spark(this.player.pos.x, this.player.pos.y + 1.2, this.player.pos.z, 14, 1.1);
    this.refreshQuestMods();
    if (this.questprops) this.questprops.refresh();
  }

  // a step that eats a carried load (the charcoal burner's six armfuls)
  takeQuestMat(mat, n) {
    this.materials[mat] = Math.max(0, (this.materials[mat] || 0) - n);
    this.refreshBag();
    this.ui.hint(t('quest.take.mat', { name: t(`mat.${mat}.name`), n }), 2600);
  }

  // the mission perks folded in with the towns' boons and the homestead's pieces
  refreshQuestMods() {
    const p = (this.quests && this.quests.perks) || {};
    this.questMod = { speed: p.speed || 1, guard: p.guard || 1, fireCd: p.fireCd || 1, night: !!p.night };
    if (this.player) this.player.questSpeed = this.questMod.speed;
    this.applyBuildingMods(0);
  }

  onQuestChange(snap) {
    if (snap && snap.done && this.companions) this.companions.onChapterOne();
    const ready = !!(snap && snap.ready);
    this.ui.renderQuests(snap);
    this.ui.applyTracker(snap);    this.ui.setGlideState(!!(snap && snap.glide), this.player ? this.player.glideDeployed : false);
    this.syncBowState();
    if (this.altar) this.altar.setReady(ready || !!(snap && snap.done));
    if (this._prevReady === false && ready && !(snap && snap.done)) {
      this.ui.showToast(t('quest.trialOpen'), t('landmark.altar.name'), 4400);
    }
    this._prevReady = ready;
    this._glideHudKey = null;
    this.updateGlideHud(true);
  }

  updateGlideHud(force = false) {
    if (!this.quests || !this.player) return;
    const key = (this.quests.glide ? '1' : '0') + (this.player.glideDeployed ? '1' : '0');
    if (!force && key === this._glideHudKey) return;
    this._glideHudKey = key;
    this.ui.setGlideState(this.quests.glide, this.player.glideDeployed);
  }

  // the bow follows the quest book: locked until Asel hands it over, live from then on
  syncBowState(force = false) {
    const on = !!(this.quests && this.quests.bow);
    if (!force && this._bowHudKey === on) {
      if (this.bow) this.bow.unlocked = on;
      return;
    }
    this._bowHudKey = on;
    if (this.bow) {
      this.bow.unlocked = on;
      if (!on && this.bow.equipped) this.bow.toggle(false);
    }
    if (this.ui && this.ui.setBowUnlocked) this.ui.setBowUnlocked(on);
  }

  onBowUnlock() {
    this.syncBowState(true);
    if (this.bow) this.bow.unlocked = true;
    this.ui.hint(t('bow.unlock.sub'), 6200);
    try { sfx.chime(1.05); } catch (e) { /* ignore */ }
    if (this.player) this.spark(this.player.pos.x, this.player.pos.y + 1.2, this.player.pos.z, 16, 1.1);
    // the trust toast of the same talk comes first: the bow's own toast waits its turn
    clearTimeout(this._bowToastT);
    this._bowToastT = setTimeout(() => {
      if (!this.quests || !this.quests.bow) return;
      this.ui.showToast(t('quest.unlocked', { name: t('bow.unlock.title') }), t('bow.unlock.sub'), 6200);
    }, 900);
  }

  showSealedHint(force = false) {
    if (!force && this._sealedAt !== undefined && this.time - this._sealedAt < 5) return;
    this._sealedAt = this.time;
    this.ui.hint(t('quest.trialSealed'), 4800);
  }

  // ------------------------------------------------------- M5 · the side missions
  // one line for the giver, the thing on the ground and the place to stand
  questPrompt(qp) {
    if (!qp) return null;
    if (qp.kind === 'giver') {
      const g = qp.giver;
      const name = t(g.nameKey);
      if (qp.mode === 'offer') return { text: t('quest.prop.read', { name }), button: t('quest.button.read'), buttonKey: 'quest.button.read' };
      if (qp.mode === 'turnin') return { text: t('quest.prop.report', { name }), button: t('quest.button.report'), buttonKey: 'quest.button.report' };
      return { text: t('quest.prop.talk', { name }), button: t('touch.talk'), buttonKey: 'touch.talk' };
    }
    if (qp.kind === 'item') {
      const icon = qp.prop.icon || '';
      const name = icon ? t(`qitem.${icon}.name`) : t('quest.itemFallback');
      return { text: t('quest.prop.take', { name }), button: t('quest.button.take'), buttonKey: 'quest.button.take' };
    }
    const icon = qp.prop.icon || '';
    return { text: t('quest.prop.act', { name: t(`qact.${icon}`) }), button: t('quest.button.do'), buttonKey: 'quest.button.do' };
  }

  pressQuestProp(qp) {
    if (!qp) return;
    if (qp.kind === 'giver') { this.startQuestGiver(qp.giver); return; }
    const res = this.questprops.use(qp.prop);
    if (!res) return;
    if (!res.ok) {
      if (res.reason === 'blocked' && res.need) {
        this.ui.hint(t('quest.blocked', { name: t(res.need.key) }), 3200);
      } else if (res.reason === 'done') {
        this.ui.hint(t('quest.stepDone', { name: t(res.objective ? res.objective.key : 'quest.objective') }), 2000);
      }
      return;
    }
    const p = qp.prop;
    this.spark(p.x, p.y + 0.8, p.z, 12, 0.9);
    if (this.player) this.hitstop = Math.max(this.hitstop, 0.03);
  }

  // the words of a giver standing at his own landmark (or the board he left)
  startQuestGiver(giver) {
    if (!this.questprops || !giver) return;
    const first = this.questprops.view(giver.id, 'start');
    if (!first) return;
    this._qPick = (opt) => {
      const next = this.questprops.pick(giver.id, opt);
      if (!next) { this.ui.closeDialog(); return; }
      this.ui.showDialog(next, this._qPick);
    };
    this.ui.showDialog(first, this._qPick);
  }

  // the journal opened on one mission: from a villager's own talk window
  openQuestAt(id) {
    if (!this.ui || !SUB_BY_ID[id]) return false;
    this.ui.questTab = 'sub';
    this.ui.questSel = id;
    this.ui.openQuests();
    return true;
  }

  // ---------------------------------------------------------- the fight
  // the keeper is struck: the world stops for a breath, the edge of the screen
  // runs red, and the health he keeps is spent
  hurtPlayer(dmg, from, at) {
    if (this.playerDown || !this.started) return;
    // a ward from the chapel or the bench, the forge's tempered guard and the
    // shards' armour all blunt the blow — and under 방벽 the shield wall takes a
    // third of it on the party's own bodies
    const guard = ((this.boonMod && this.boonMod.guard) || 1) * ((this.bldMod && this.bldMod.guard) || 1)
      * ((this.questMod && this.questMod.guard) || 1)
      * (this.kimchiUntil && this.time < this.kimchiUntil ? 0.88 : 1)
      * (this.life ? this.life.mod().guard : 1)
      * (this.companions ? this.companions.playerGuard() : 1);
    let taken = dmg * guard;
    // M4 · Chorong's shield drinks the blow before it lands
    if (this.companions) taken = this.companions.absorb(taken);
    // M5 · the research shield (화염 보호막) takes its fill first
    if (this.life) taken = this.life.absorb(taken, this.time);
    this.hp = Math.max(0, this.hp - taken);
    this.hurtAt = this.time;
    this.ui.setHp(this.hp, this.hpMax);
    this.ui.hurt(Math.min(1, taken / 11));
    // which side the blow came from: a red arc on that edge of the screen
    const src = at || (from && from.pos ? from.pos : null);
    if (src && this.camRig && this.player) {
      const dx = src.x - this.player.pos.x, dz = src.z - this.player.pos.z;
      const cy = this.camRig.yaw;
      const right = dx * Math.cos(cy) - dz * Math.sin(cy);
      const fwd = -dx * Math.sin(cy) - dz * Math.cos(cy);
      this.ui.hurtDir(Math.atan2(right, fwd) * 180 / Math.PI);
    }
    if (this.camRig) this.camRig.addShake(0.16 + dmg * 0.022);
    this.hitstop = Math.max(this.hitstop, 0.045);
    sfx.hurt();
    if (this.hp <= 0) this.fall();
  }

  fall() {
    this.playerDown = true;
    this.downT = 0;
    this.ui.veil(true);
    this.ui.showToast(t('bandit.death'), t('bandit.deathSub'), 2600);
    if (this.bandits) this.bandits.reset();
    // M6 · a guardian's court empties when the keeper falls: the fight is let go
    if (this.bosses) this.bosses.onPlayerDown();
  }

  respawn() {
    const p = this.player.pos;
    p.set(WORLD.spawn.x, this.field.sample(WORLD.spawn.x, WORLD.spawn.z) + 0.1, WORLD.spawn.z);
    this.player.vel.set(0, 0, 0);
    this.player.onGround = true;
    this.hp = Math.round(this.hpMax * 0.7);
    this.ui.setHp(this.hp, this.hpMax);
    this.camRig.yaw = this.player.yaw + Math.PI;
    this.camRig.pitch = 0.22;
    this.playerDown = false;
    this.downT = 0;
    this.hurtAt = this.time - 2;
    this.ui.veil(false);
    this.ui.hint(t('bandit.revive'), 4600);
  }

  updateVitals(dt) {
    if (this.playerDown) {
      this.downT += dt;
      if (this.downT > 1.25) this.respawn();
      return;
    }
    if (this.hp < this.hpMax && this.time - this.hurtAt > 6) {
      this.hp = Math.min(this.hpMax, this.hp + 6 * dt);
      this.ui.setHp(this.hp, this.hpMax);
    }
  }

  // the homestead's buildings folded into the keeper's numbers: the bench and
  // forge pieces, the rune circle's aura while he stands inside it, and the
  // life that comes back there. The towns' own boons still run underneath.
  applyBuildingMods(dt = 0) {
    const bm = this.buildings
      ? this.buildings.mod(this.player ? this.player.pos : null)
      : { fireCd: 1, speed: 1, guard: 1, fire: 1, arrow: 1, regen: 0, maxhp: 0, meteorCd: 1 };
    this.bldMod = bm;
    const tm = this.boonMod || {};
    const qm = this.questMod || {};
    // the pantry's buffs and the research tree fold in here too
    const lm = this.life ? this.life.mod() : {
      fire: 1, fireCd: 1, guard: 1, speed: 1, regen: 0, fireRadius: 1, meteorRadius: 1, meteorDmg: 1, crit: 0,
      updraft: 1, glideSpeed: 1, slideCd: 1,
    };
    this.lifeMod = lm;
    this.fireCdScale = (tm.fireCd === undefined ? 1 : tm.fireCd) * bm.fireCd * (qm.fireCd || 1) * (lm.fireCd || 1);
    if (this.bandits) {
      this.bandits.dmgScale = (tm.fire === undefined ? 1 : tm.fire) * bm.fire * (lm.fire || 1);
      this.bandits.radiusScale = lm.fireRadius || 1;
      this.bandits.meteorRadiusScale = lm.meteorRadius || 1;
      this.bandits.meteorDmgScale = lm.meteorDmg || 1;
      this.bandits.critChance = lm.crit || 0;
    }
    if (this.bow) this.bow.extraSpeed = (tm.arrow === undefined ? 1 : tm.arrow) * bm.arrow;
    if (this.player) {
      this.player.boonSpeed = (tm.speed === undefined ? 1 : tm.speed) * bm.speed * (lm.speed || 1);
      this.player.questSpeed = qm.speed || 1;
      this.player.glideSpeedMul = lm.glideSpeed || 1;
      this.player.slideCdScale = lm.slideCd || 1;
    }
    const regen = (bm.regen || 0) + (lm.regen || 0);
    if (regen > 0 && this.player && !this.playerDown && this.hp < this.hpMax) {
      this.hp = Math.min(this.hpMax, this.hp + regen * dt);
      if (this.ui) this.ui.setHp(this.hp, this.hpMax);
    }
  }

  // E at a raised building: the hut rests him, the bench and forge open their
  // counters, the watchtower surveys the land around it
  onBuildingInteract(rec) {
    if (!rec || !this.buildings) return;
    if (rec.type === 'hut') { this.buildings.rest(rec); return; }
    if (rec.type === 'bench' || rec.type === 'forge') {
      if (this.buildui) this.buildui.openStation(rec.type, rec);
      return;
    }
    if (rec.type === 'tower') { this.buildings.towerReport(rec); return; }
  }

  // E at the anchor stone: the estate ledger (rank, buildings, effects, guests)
  openEstateLedger() {
    if (!this.buildings || !this.buildui) return false;
    return this.buildui.openEstate();
  }

  // the estate has risen a rank (the first roof, the third, or all five kinds):
  // a toast says its new name, and if the parchment map has not taken the place
  // in yet, the place-inking cutscene runs now
  onEstatePromoted(level, prev) {
    if (this.companions) this.companions.onEstateBuilt(level);
    if (this.map && this.buildings) { this.map.setEstate(this.buildings.mapInfo()); this._mapEstateRev = this.buildings.mapRev; }
    if (level <= prev) return;
    const name = t(`estate.rank.${level}`);
    if (level === 1 && this.map && !this.map.found.has('estate') && this.cinematic && this.started) {
      // the first roof settles the estate: letterbox, the shot of the ground, the ink
      if (this.cinematic.playDiscovery('estate')) return;
    }
    if (this.ui) this.ui.showToast(t('estate.promote.title'), t('estate.promote.sub', { name }), 4200);
  }

  // a guest of the homestead: the gothic dialog, its words drawn from the estate
  startVisitorTalk(v) {
    if (!this.visitors || !v) return;
    const first = this.visitors.talkTo(v);
    if (!first) return;
    this._visPick = (id) => {
      const next = this.visitors ? this.visitors.pick(id) : null;
      if (!next) { this.ui.closeDialog(); return; }
      this.ui.showDialog(next, this._visPick);
    };
    this.ui.onDialogClose = () => { if (this.visitors) this.visitors.endTalk(); };
    this.ui.showDialog(first, this._visPick);
  }

  onBanditKill(b, camp) {
    this.hitstop = Math.max(this.hitstop, 0.13);
    if (this.life) this.life.onBanditKill(b);
    if (this.camRig) this.camRig.addShake(0.44);
    sfx.kill();
    this.spark(b.pos.x, b.pos.y + 1.1, b.pos.z, 16, 1.5);
    this.dust(b.pos.x, b.pos.y + 0.6, b.pos.z, 4);
    const coins = 8 + Math.floor(Math.random() * 11);
    const shard = Math.random() < 0.45 ? 1 : 0;
    this.coins += coins;
    this.shards += shard;
    this.ui.setPurse(this.coins, this.shards);
    const byId = b && b.lastHitBy && this.companions ? b.lastHitBy : null;
    const byDef = byId && COMPANION_DEFS[byId] ? COMPANION_DEFS[byId] : null;
    const killTitle = byDef ? t('companion.kill.title', { name: t(byDef.nameKey) }) : t('bandit.kill');
    this.ui.showToast(killTitle, shard ? t('bandit.lootShard', { coins, shards: shard }) : t('bandit.loot', { coins }), 2600);
    if (camp) {
      this.ui.showToast(t('bandit.cleared'), t(camp.key), 4600);
      if (this.companions) this.companions.onCampCleared(camp.id);
    }
  }

  onBanditAlert(kind, b) {
    if (kind === 'shot') { sfx.shot(); return; }
    if (this.time - (this._alertAt || -99) < 7) return;
    this._alertAt = this.time;
    sfx.alert();
    this.ui.hint(t('bandit.alert'), 3400);
  }

  spark(x, y, z, n, heat = 1) {
    if (!this.magic) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.2 + Math.random() * 3.4;
      this.magic.particles.spawn(
        x, y, z,
        Math.cos(a) * s, 1.4 + Math.random() * 2.6, Math.sin(a) * s,
        3.0 * heat, 1.15 * heat, 0.4, 0.22 + Math.random() * 0.26,
        0.3 + Math.random() * 0.35, 3.6, 1.1
      );
    }
  }

  dust(x, y, z, n) {
    if (!this.magic) return;
    for (let i = 0; i < n; i++) {
      this.magic.smoke.spawn(
        x + (Math.random() - 0.5) * 0.4, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 1.2,
        0.34, 0.32, 0.30, 1.1, 0.7 + Math.random() * 0.6, -0.4, 0.6
      );
    }
  }

  // ore out of the frost ridge: iron feeds the forge, frost crystal pays in shards
  onMine(vein, how = 'hand') {
    const ore = vein.amount || 1;
    if (vein.kind === 'frost') {
      this.materials.frost += ore;
      this.shards += 1;
      this.coins += 3;
      this.ui.setPurse(this.coins, this.shards);
      this.ui.showToast(t('mountain.ore.frost'), t('mountain.mine.toast.frost', { ore, shards: 1 }), 2800);
    } else {
      this.materials.iron += ore;
      const coins = 5 + ore * 2;
      this.coins += coins;
      this.ui.setPurse(this.coins, this.shards);
      this.ui.showToast(t('mountain.ore.iron'), t('mountain.mine.toast.iron', { ore, coins }), 2800);
    }
    saveBag(this.materials);
    this.refreshBag();
    if (this.camRig) this.camRig.addShake(0.12);
    this.hitstop = Math.max(this.hitstop, 0.028);
  }

  // a rolling boulder found the mage: the same wound as a blade, a harder shake
  onRockHit(dmg, at) {
    this.hurtPlayer(dmg, null, at);
    if (this.camRig) this.camRig.addShake(0.42);
    if (at) {
      this.spark(at.x, at.y, at.z, 8, 0.6);
      this.dust(at.x, at.y, at.z, 3);
    }
  }

  onRockfallWarn(zone) {
    if (!this._rockHinted) {
      this._rockHinted = true;
      this.ui.hint(t('mountain.rockfall.first'), 5400);
    } else {
      this.ui.hint(t('mountain.rockfall.warn'), 2200);
    }
    if (zone) this.dust(zone.src.x, zone.src.y, zone.src.z, 4);
  }

  // ---------------------------------------------------------------- the Ash Dunes
  // sun crystal broken out of the dunes: building stock (materials.sun), coin
  // and one ashen shard
  onHarvestSun(node, how = 'hand') {
    const ore = node.amount || 1;
    this.materials.sun += ore;
    const coins = 4 + ore * 2;
    this.coins += coins;
    this.shards += 1;
    this.ui.setPurse(this.coins, this.shards);
    this.ui.showToast(t('desert.crystal.name'), t('desert.crystal.toast', { ore, coins }), 2800);
    saveBag(this.materials);
    this.refreshBag();
    if (this.camRig) this.camRig.addShake(0.12);
    this.hitstop = Math.max(this.hitstop, 0.028);
  }

  // ---------------------------------------------------------------- the crystal cavern
  // a seam broken out of the cavern wall: building stock (materials.crystal), coin
  // and one ashen shard
  onHarvestCrystal(node, how = 'hand') {
    const ore = node.amount || 1;
    this.materials.crystal += ore;
    const coins = 6 + ore * 3;
    this.coins += coins;
    this.shards += 1;
    this.ui.setPurse(this.coins, this.shards);
    this.ui.showToast(t('cave.crystal.name'), t('cave.crystal.toast', { ore, coins }), 2800);
    saveBag(this.materials);
    this.refreshBag();
    if (this.camRig) this.camRig.addShake(0.14);
    this.hitstop = Math.max(this.hitstop, 0.03);
  }

  // ---------------------------------------------------------------- the wild harvest
  // a log cut, a boulder quarried or an ether cluster broken out of the rock: the
  // bag takes it, the screen names it, and the bag is written to localStorage
  onHarvestNode(node, how = 'hand') {
    const n = node.rich ? 2 : 1;
    const key = node.kind;
    this.materials[key] = (this.materials[key] || 0) + n;
    saveBag(this.materials);
    const name = t(`mat.${key}.name`);
    this.ui.showToast(name, t('harvest.toast', { n, name, total: this.materials[key] }), 2600);
    if (!this._gatherHinted) this._gatherHinted = {};
    if (!this._gatherHinted[key]) {
      this._gatherHinted[key] = true;
      this.ui.hint(t(`harvest.hint.${key}`), 4800);
    }
    this.refreshBag();
    if (this.camRig) this.camRig.addShake(key === 'mana' ? 0.17 : 0.13);
    this.hitstop = Math.max(this.hitstop, 0.034);
  }

  // splinters, grit and ether sparks: the debris of the strike, in its own colour
  onGatherDebris(kind, x, y, z, how = 'hand', rich = false) {
    if (!this.magic) return;
    const P = this.magic.particles;
    const big = rich || how === 'meteor' ? 1.35 : 1;
    if (kind === 'wood') {
      for (let i = 0; i < Math.round(16 * big); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1.4 + Math.random() * 3.2;
        P.spawn(x, y + 0.7 + Math.random() * 0.9, z,
          Math.cos(a) * s, 1.6 + Math.random() * 3.2, Math.sin(a) * s,
          0.34 + Math.random() * 0.14, 0.22 + Math.random() * 0.10, 0.10, 0.055 + Math.random() * 0.06,
          0.55 + Math.random() * 0.55, 7.4, 0.7);
      }
      this.dust(x, y + 0.4, z, 2);
    } else if (kind === 'stone') {
      for (let i = 0; i < Math.round(14 * big); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1.6 + Math.random() * 3.6;
        const g = 0.48 + Math.random() * 0.20;
        P.spawn(x, y + 0.4 + Math.random() * 0.7, z,
          Math.cos(a) * s, 1.2 + Math.random() * 2.8, Math.sin(a) * s,
          g, g * 1.02, g * 1.06, 0.05 + Math.random() * 0.06,
          0.5 + Math.random() * 0.5, 8.2, 0.9);
      }
      this.dust(x, y + 0.4, z, 5);
    } else {
      for (let i = 0; i < Math.round(20 * big); i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 0.8 + Math.random() * 2.6;
        P.spawn(x, y + 0.6 + Math.random() * 0.9, z,
          Math.cos(a) * s, 1.4 + Math.random() * 2.4, Math.sin(a) * s,
          0.62 + Math.random() * 0.22, 0.48 + Math.random() * 0.18, 1.0, 0.05 + Math.random() * 0.07,
          0.7 + Math.random() * 0.8, -1.1, 1.4);
      }
      this.spark(x, y + 0.7, z, 8, 0.5);
    }
  }

  // the journal's materials page reads the same bag the gathering writes: this
  // keeps the record on disk and hands the page its numbers
  refreshBag() {
    saveBag(this.materials);
    if (this.ui && this.ui.setMaterials) {
      this.ui.setMaterials({ ...this.materials, coins: this.coins, shards: this.shards });
    }
    if (this.ui && this.quests) this.ui.questSnap = this.quests.snapshot();
  }

  // a mission's own goods: the grandmother's winter kimchi comes out of the bag
  useQuestItem(kind) {
    if (!this.quests) return null;
    const res = this.quests.useItem(kind);
    if (!res) { this.ui.hint(t('quest.kimchi.none'), 2400); return null; }
    if (kind !== 'kimchi') return res;
    const before = this.hp;
    this.hp = Math.min(this.hpMax, this.hp + 40);
    this.kimchiUntil = this.time + 180;
    if (this.ui.setHp) this.ui.setHp(this.hp, this.hpMax);
    const healed = Math.round(this.hp - before);
    this.ui.showToast(t('qitem.kimchi.name'),
      healed > 0 ? t('quest.kimchi.eat', { hp: healed }) : t('quest.kimchi.full'), 3600);
    sfx.chime(0.9);
    this.refreshBag();
    return { ...res, healed };
  }

  // a quick bite from the pantry (H key): a healing dish while hurt, else a draught
  quickUse() {
    if (!this.life) return null;
    const L = this.life;
    const owned = Object.keys(L.dishes).filter((id) => L.dishes[id] > 0 && RECIPE_BY_ID[id]);
    if (!owned.length) { this.ui.hint(t('life.use.none'), 2000); return null; }
    const foods = owned.map((id) => ({ id, r: RECIPE_BY_ID[id] }));
    let pick = null;
    if (this.hp < this.hpMax * 0.8) pick = foods.find((x) => x.r.heal && x.r.kind === 'food') || foods.find((x) => x.r.heal);
    if (!pick) pick = foods.find((x) => x.r.buff && x.r.kind === 'elixir') || foods.find((x) => x.r.buff) || foods[0];
    if (!pick) return null;
    return L.useDish(pick.id);
  }

  onCaveEnter() {
    if (this.ui.setStorm) this.ui.setStorm(0);
    this.storm = 0;
  }

  onCaveLeave() {
    if (this.camRig) this.camRig.trait = null;
    setCaveEcho(0);
    this._echoSet = 0;
  }

  // the fade has cleared: the first time inside, the place is named
  onCaveSettled() {
    if (!this.cave || !this.cave.inside) return;
    if (!this.map || this.map.found.has('crystalcave')) return;
    this.playCaveDiscovery();
  }

  // the cavern's own place-card: a shot down the passage from inside the rock,
  // then the parchment opens and inks the survey into it
  playCaveDiscovery() {
    if (!this.cave || !this.map || !this.cinematic) return false;
    if (this.map.found.has('crystalcave')) return false;
    const id = 'crystalcave';
    this.map.discover(id, true);
    const name = t('landmark.crystalcave.name');
    const sub = t('landmark.crystalcave.sub');
    this.map.explore(this.cave.heart.x, this.cave.heart.z, 150);
    const cin = this.cinematic;
    const finish = () => {
      cin.end();
      this.cave.firstSeen = true;
      this.ui.showToast(name, t('landmark.discovered', { name }), 3800);
    };
    cin.beginPixel('cave_discovery', {
      duration: 4.9, id: 'crystalcave', kind: 'cave', night: true, hint: t('cine.skip'),
      element: heroElement(loadPrologueSave()),
    });
    cin.scene = { kind: 'discovery', id, lm: { id, x: this.cave.heart.x, z: this.cave.heart.z }, name, sub, finish };
    cin.phase = 0;
    cin._finish = finish;
    return true;
  }

  // heat past the threshold: the legs and the staff slow, the sun burns
  onOverheat() {    this.ui.hint(t('desert.heat.over'), 5600);
    if (this.camRig) this.camRig.addShake(0.10);
    sfx.hurt();
  }

  onHeatCooled() {
    this.ui.hint(t('desert.heat.cool'), 3200);
  }

  onHeatScorch(dmg) {
    this.hurtPlayer(dmg, null, null);
  }

  onShadeRest(kind) {
    this.ui.hint(t(kind === 'oasis' ? 'desert.heat.oasis' : 'desert.heat.shade'), 3600);
  }

  onStormWarn() {
    sfx.sandWarn(1);
    this.ui.hint(t('desert.storm.warn'), 5200);
  }

  onStormStart() {
    sfx.sandGust(1);
    this.ui.hint(t('desert.storm.start'), 4600);
  }

  onStormEnd() {
    this.ui.hint(t('desert.storm.end'), 3600);
  }

  // a fireball or a meteor found the braziers
  magicHitRunes(pos, big) {
    if (!this.altar || !this.quests) return;
    const radius = big ? 6.0 : 3.0;
    const unlit = this.altar.runes.filter((r) => !r.lit && r.pos.distanceTo(pos) < radius);
    if (!unlit.length) return;
    if (!this.quests.readyForTrial) { this.showSealedHint(); return; }
    const n = this.altar.blastAt(pos, radius);
    if (n > 0) this.onRunesLit(this.altar.litCount);
  }

  lightAltarRune(index) {
    if (!this.altar) return;
    if (!this.altar.lightRune(index)) return;
    this.onRunesLit(this.altar.litCount);
  }

  onRunesLit(lit) {
    this.camRig.addShake(0.12);
    this.ui.pulse();
    this.ui.hint(t('quest.trialLit', { done: lit, total: 3 }), 2400);
    if (lit >= 3) this.ui.showToast(t('quest.trialDone'), t('landmark.altar.sub'), 3000);
    if (this.quests) this.quests.noteAltar(lit);
  }

  // the trial is done: letterbox, the seal breaks, the wings open
  playGlideUnlock() {
    if (this._glideShown) return;
    this._glideShown = true;
    const cin = this.cinematic;
    const c1 = t('glide.unlock.caption1');
    const c2 = t('glide.unlock.caption2');
    this.player.glideUnlocked = true;
    this.player.showcaseWings = true;
    this.altar.bless();
    this.camRig.addShake(0.25);
    const finish = () => {
      if (this._glideDone) return;
      this._glideDone = true;
      this.player.showcaseWings = false;
      cin.end();
      this.ui.showToast(t('quest.unlocked', { name: t('glide.unlock.title') }), c2, 5200);
      this.ui.hint(t('glide.deployed'), 6400);
      this.updateGlideHud(true);
    };
    cin.beginPixel('glide_unlock', {
      duration: 4.5, element: heroElement(loadPrologueSave()), hint: t('cine.skip'),
    });
    cin.caption(c1, t('landmark.altar.sub'));
    // the caption beat and the finish ride the cutscene's own clock (not wall timers)
    cin.cue(1.9, () => { if (cin.active) cin.caption(c2, t('glide.unlock.title')); });
    cin.cue(4.5, finish);
    cin._finish = finish;
  }

  // the keeper's prompt, the rune prompt and the ore prompt share one line:
  // whoever is closer
  updateNpcAndTrial(dt) {
    // the journal covers the world: no prompt belongs on top of its pages
    if (this.ui.questsOpen) { this.ui.showPrompt(null); return; }
    // the cooking card and the fishing line own the screen: no prompt rises over them
    if (this.life && (this.life.fishState.active || (this.lifeui && this.lifeui.isOpen))) { this.ui.showPrompt(null); return; }
    // a town keeper within arm's reach owns the prompt and the E key
    const tn = this.towns ? this.towns.nearestNpc(this.player.pos, 3.4) : null;
    this._townNpc = tn;
    if (tn && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen)) {
      this.ui.showPrompt(t(`town.prompt.${tn.role}`, { name: t(tn.name) }), t(`town.button.${tn.role}`));
      if (this.ui.setTalkLabel) this.ui.setTalkLabel(`town.button.${tn.role}`);
      return;
    }
    if (this.ui.setTalkLabel) this.ui.setTalkLabel('touch.talk');
    // M5 · a hearth, a fishing bank, a forage patch, a village board or the desk
    const lf = this.started && this.life && !(this.buildings && this.buildings.placing)
      ? this.life.nearestInteract(this.player.pos) : null;
    this._lifeNear = lf;
    if (lf && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      const pr = this.life.promptFor(lf);
      if (pr) {
        this.ui.showPrompt(pr.text, pr.button);
        if (this.ui.setTalkLabel) this.ui.setTalkLabel(pr.buttonKey);
        if (this.npc) this.npc.suppressPrompt = true;
        return;
      }
    }
    // a guest of the homestead within arm's reach speaks first
    const vis = this.started && this.visitors ? this.visitors.nearest(this.player.pos, 3.3) : null;
    this._visNear = vis;
    if (vis && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      this.ui.showPrompt(t('visitor.prompt', { name: t(vis.def.nameKey) }), t('visitor.button'));
      if (this.ui.setTalkLabel) this.ui.setTalkLabel('visitor.button');
      if (this.npc) this.npc.suppressPrompt = true;
      return;
    }
    // M4 · a companion at his shoulder (or waiting by the road) within arm's reach
    const compId = this.started && this.companions ? this.companions.nearest(this.player.pos, 3.4) : null;
    this._compNear = compId;
    if (compId && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      this.ui.showPrompt(t('companion.prompt', { name: this.companions.name(compId) }), t('companion.button'));
      if (this.ui.setTalkLabel) this.ui.setTalkLabel('companion.button');
      if (this.npc) this.npc.suppressPrompt = true;
      return;
    }
    // a raised hut, bench, forge or tower within arm's reach owns the prompt next
    if (this.buildings && this.buildings.placing) {
      this.ui.showPrompt(null);
      return;
    }
    const bld = this.started && this.buildings ? this.buildings.nearestInteractive(this.player.pos, 3.9) : null;
    this._bldNear = bld;
    if (bld && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      this.ui.showPrompt(t(`build.prompt.${bld.type}`), t(`build.btn.${bld.type}`));
      if (this.ui.setTalkLabel) this.ui.setTalkLabel(`build.btn.${bld.type}`);
      if (this.npc) this.npc.suppressPrompt = true;
      return;
    }
    // the anchor stone at the heart of the estate: E opens the estate ledger
    if (this.started && this.buildings && this.buildings.anchorNear(this.player.pos, 4.4)
      && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      this.ui.showPrompt(t('estate.prompt'), t('estate.btn'));
      if (this.ui.setTalkLabel) this.ui.setTalkLabel('estate.btn');
      if (this.npc) this.npc.suppressPrompt = true;
      return;
    }
    // M5 · a side mission's giver, the things to pick up and the places where
    // something has to be done sit next to the buildings on the prompt line
    const qp = this.started && this.questprops && !(this.buildings && this.buildings.placing)
      ? this.questprops.nearest(this.player.pos, 3.6) : null;
    this._qpNear = qp;
    if (qp && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      const pr = this.questPrompt(qp);
      if (pr) {
        this.ui.showPrompt(pr.text, pr.button);
        if (this.ui.setTalkLabel) this.ui.setTalkLabel(pr.buttonKey || 'touch.talk');
        if (this.npc) this.npc.suppressPrompt = true;
        return;
      }
    }
    // M6 · the ruin doors of the dungeons and the way out again
    if (this.started && this.bosses && !(this.buildings && this.buildings.placing)
      && !this.ui.dialogOpen && !(this.cinematic && this.cinematic.active)
      && !(this.townui && this.townui.isOpen) && !(this.buildui && this.buildui.isOpen)) {
      const bp = this.bosses.promptFor(this.player.pos);
      if (bp) {
        this.ui.showPrompt(bp.text, bp.button);
        if (this.ui.setTalkLabel) this.ui.setTalkLabel(bp.key || 'touch.talk');
        if (this.npc) this.npc.suppressPrompt = true;
        return;
      }
    }
    const rune = this.altar ? this.altar.nearestRune(this.player.pos, 3.8) : null;
    const npcNear = this.npc
      ? Math.hypot(this.player.pos.x - this.npc.pos.x, this.player.pos.z - this.npc.pos.z) < this.npc.talkRadius
      : false;
    const vein = this.mountain && !npcNear ? this.mountain.nearestVein(this.player.pos, 3.6) : null;
    const crystal = this.desert && !npcNear ? this.desert.nearestCrystal(this.player.pos, 3.6) : null;
    const gem = this.cave && this.cave.inside ? this.cave.nearestCrystal(this.player.pos, 3.8) : null;
    // a log, a boulder or an ether cluster: the harvest shares this one line
    const stand = this.harvest && !npcNear ? this.harvest.nearestNode(this.player.pos, 3.9) : null;
    const door = this.cave && !this.cave.inside && this.started ? this.cave.portalNear(this.player.pos, 4.4) : false;
    const wayOut = this.cave && this.cave.inside ? this.cave.atExit(this.player.pos) : false;
    if (this.npc) {
      this.npc.suppressPrompt = !!((rune || vein || crystal || gem || stand || door || wayOut) && !npcNear);
      this.npc.update(dt, this.player, this.ui, this.camRig);
    }
    if (this.ui.dialogOpen || (this.cinematic && this.cinematic.active)) return;
    if (rune && !npcNear) {
      const lit = this.altar.runes[rune.index].lit;
      if (!lit) {
        const key = this.quests && this.quests.readyForTrial ? 'glide.trial.prompt' : 'glide.trial.promptSealed';
        this.ui.showPrompt(t(key), t('glide.trial.interact'));
        return;
      }
      if (!vein && !crystal) { this.ui.showPrompt(null); return; }
    }
    if (vein) {
      if (!this._veinHinted) {
        this._veinHinted = true;
        this.ui.hint(t('mountain.mine.hint'), 4600);
      }
      this.ui.showPrompt(t('mountain.mine.prompt', { name: t('mountain.ore.' + vein.kind) }), t('mountain.mine.button'));
      return;
    }
    if (crystal) {
      if (!this._crystalHinted) {
        this._crystalHinted = true;
        this.ui.hint(t('desert.crystal.hint'), 4600);
      }
      this.ui.showPrompt(t('desert.crystal.prompt', { name: t('desert.crystal.name') }), t('desert.crystal.button'));
      return;
    }
    if (gem) {
      if (!this._caveGemHinted) {
        this._caveGemHinted = true;
        this.ui.hint(t('cave.crystal.hint'), 4800);
      }
      this.ui.showPrompt(t('cave.crystal.prompt', { name: t('cave.crystal.name') }), t('cave.crystal.button'));
      return;
    }
    if (stand) {
      const k = stand.kind;
      if (!this._standHinted) this._standHinted = {};
      if (!this._standHinted[k]) {
        this._standHinted[k] = true;
        this.ui.hint(t(`harvest.hint.${k}`), 4600);
      }
      this.ui.showPrompt(t('harvest.prompt', { name: t(`mat.${k}.name`) }), t('harvest.button'));
      return;
    }
    if (wayOut) {
      this.ui.showPrompt(t('cave.exit.prompt'), t('cave.exit.button'));
      return;
    }
    if (door) {
      this.ui.showPrompt(t('cave.enter.prompt'), t('cave.enter.button'));
    }
  }

  // the E key: a wind rune if one is under the crosshair, otherwise the keeper
  interact() {
    if (this.buildings && this.buildings.placing) return;
    // a shop, an inn or a townsperson first: the counter is right in front of him
    if (this.towns) {
      const tn = this.towns.nearestNpc(this.player.pos, 3.4);
      if (tn) { this.townInteract(tn); return; }
    }
    // M5 · a hearth, the fishing bank, a forage patch, a board or the research desk
    if (this.life && this.started) {
      const lf = this.life.nearestInteract(this.player.pos);
      if (lf) { this.life.press(lf); return; }
    }
    // M5 · a mission giver, a parcel on the ground or a place to stand
    if (this.questprops && this.started) {
      const qp = this.questprops.nearest(this.player.pos, 3.6);
      if (qp) { this.pressQuestProp(qp); return; }
    }
    // M6 · a ruin door, the way out of a court
    if (this.bosses && this.started) {
      if (this.bosses.interact(this.player.pos)) return;
    }
    // a guest standing in the estate yard
    if (this.visitors && this.started) {
      const v = this.visitors.nearest(this.player.pos, 3.3);
      if (v) { this.startVisitorTalk(v); return; }
    }
    // M4 · a companion within arm's reach
    if (this.companions && this.started) {
      const cid = this.companions.nearest(this.player.pos, 3.4);
      if (cid) { this.startCompanionTalk(cid); return; }
    }
    // a raised hut, bench, forge or watchtower at the homestead
    if (this.buildings) {
      const b = this.buildings.nearestInteractive(this.player.pos, 3.9);
      if (b) { this.onBuildingInteract(b); return; }
      // the anchor stone: the estate ledger
      if (this.started && this.buildings.anchorNear(this.player.pos, 4.4)) {
        if (this.openEstateLedger()) return;
      }
    }
    if (this.altar && this.quests) {
      const near = this.altar.nearestRune(this.player.pos, 3.8);
      const npcNear = this.npc
        ? Math.hypot(this.player.pos.x - this.npc.pos.x, this.player.pos.z - this.npc.pos.z) < this.npc.talkRadius
        : false;
      if (near && !npcNear) {
        const rune = this.altar.runes[near.index];
        if (rune.lit) { this.ui.hint(t('quest.trialLit', { done: this.altar.litCount, total: 3 }), 2000); return; }
        if (!this.quests.readyForTrial) { this.showSealedHint(true); return; }
        this.lightAltarRune(near.index);
        return;
      }
    }
    // a glinting seam under the staff: E mines it
    if (this.mountain) {
      const npcNear = this.npc
        ? Math.hypot(this.player.pos.x - this.npc.pos.x, this.player.pos.z - this.npc.pos.z) < this.npc.talkRadius
        : false;
      const vein = !npcNear ? this.mountain.nearestVein(this.player.pos, 3.6) : null;
      if (vein) { this.mountain.mineVein(vein, 'hand'); return; }
    }
    // a glowing sun crystal under the staff: E harvests it
    if (this.desert) {
      const npcNear = this.npc
        ? Math.hypot(this.player.pos.x - this.npc.pos.x, this.player.pos.z - this.npc.pos.z) < this.npc.talkRadius
        : false;
      const crystal = !npcNear ? this.desert.nearestCrystal(this.player.pos, 3.6) : null;
      if (crystal) { this.desert.harvestCrystal(crystal, 'hand'); return; }
    }
    // a log, a boulder or an ether cluster in reach: E takes it
    if (this.harvest) {
      const npcNear = this.npc
        ? Math.hypot(this.player.pos.x - this.npc.pos.x, this.player.pos.z - this.npc.pos.z) < this.npc.talkRadius
        : false;
      const stand = !npcNear ? this.harvest.nearestNode(this.player.pos, 3.9) : null;
      if (stand) { this.harvest.harvestNode(stand, 'hand'); return; }
    }
    // down in the rock: a seam under the staff cracks open, the doorway lets him out
    if (this.cave) {
      if (this.cave.inside) {
        const gem = this.cave.nearestCrystal(this.player.pos, 3.8);
        if (gem) { this.cave.harvestCrystal(gem, 'hand'); return; }
        if (this.cave.atExit(this.player.pos)) { this.cave.beginLeave(this); return; }
      } else if (this.cave.portalNear(this.player.pos, 4.4)) {
        this.cave.beginEnter(this);
        return;
      }
    }
    this.talkToNPC();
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
    if (this.holdFrame) { this.last = now; return; }
    if (this.last === undefined) this.last = now;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.06);
    // hit-stop: a struck body holds the whole world for two or three frames
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      if (this.hitstop > 0) dt *= 0.2;
    }
    // a verification freeze: the world holds still while the frame keeps drawing
    if (this.simPaused) dt = 1e-5;
    this.time += dt;

    if (!this.started) {
      // the title screen: he sits by the fire while the menu waits in the dark
      this.player.updateIdle(dt, { camRig: this.camRig });
      if (this.title) this.title.update(dt);
      this.sky.update(dt, this.camera, this.player.pos);
      this.atmos.update({
        timeOfDay: this.timeOfDay, sunDir: this.sky.sunDir, sunColor: this.sky.sun.color,
        nightMix: this.sky.nightMix || 0, fogColor: this.sky.fogColor, storm: this.storm || 0, chill: 0,
      });
      if (this.shadows) this.shadows.update(this.sky.lightDir || this.sky.sunDir, this.player.pos);
      updateWind(dt, this.player.pos.y, 'meadow');
      if (this.grass) {
        this.grass.setWind(wind.dir, 0.55 + (wind.strength + wind.gust) * 0.85);
        this.setGrassLighting(0, false);
        this.grass.update(dt, this.camera, this.player.pos);
      }
      this.terrain.update(this.camera.position.x, this.camera.position.z);
      if (this.water) {
        this.water.uniforms.uFogColor.value.copy(this.sky.fogColor);
        this.water.update(dt, this.camera, this.env());
      }
      if (this.post) this.post.exposure = this.title ? this.title.exposure : 1.2;
      if (this.altar) this.altar.update(dt, this.player.pos);
      if (this.scatter && this.scatter.update) this.scatter.update(this.camera, this.tier);
      if (this.music) this.music.update(dt);
      this.renderFrame();
      this.trackFps(dt);
      return;
    }

    const paused = this.ui.settingsOpen || this.ui.dialogOpen || this.ui.questsOpen || this.cinematicLock === true || !!this.ui.heroOpen || !!(this.townui && this.townui.isOpen) || !!(this.buildui && this.buildui.isOpen) || !!(this.life && this.life.fishState.active) || !!(this.lifeui && this.lifeui.isOpen);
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
    // under the rock the sun and the sky are shut out of every surface above
    if (this.cave) this.cave.applyOcclusion(this.sky);
    if (this.water) this.water.uniforms.uFogColor.value.copy(this.sky.fogColor);
    this.atmos.update({
      timeOfDay: this.timeOfDay,
      sunDir: this.sky.sunDir,
      sunColor: this.sky.sun.color,
      nightMix: this.sky.nightMix || 0,
      fogColor: this.sky.fogColor,
      storm: this.storm || 0,
      chill: this.mountainChill || 0,
    });

    this.cinematic.update(dt);
    if (this.prologue) this.prologue.update(dt);
    this.camRig.zoom = this.zoom || 1;
    this.updateRegion(dt);
    // the Ash Dunes: heat, the sandstorm, sand on the wind. The mage's legs and
    // staff read the weather from here on the same frame.
    if (this.desert) {
      const dActive = !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown;
      const ws = 0.45 + (wind.strength || 1) * 0.45;
      this.desert.update(dt, {
        camera: this.camera, playerPos: this.player.pos, player: this.player,
        night: this.sky.nightMix || 0, sunY: this.sky.sunDir.y, tier: this.tierName,
        active: dActive, windX: wind.dir.x * ws, windZ: wind.dir.y * ws,
      });
      this.storm = this.desert.stormLevel;
      if (this.ui.setStorm && Math.abs((this._stormShown === undefined ? -1 : this._stormShown) - this.storm) > 0.01) {
        this._stormShown = this.storm;
        this.ui.setStorm(this.storm);
      }
      const push = 2.9 * this.storm;
      this.player.stormSlow = this.storm;
      this.player.windDrift = push > 0.02 ? { x: wind.dir.x * push, z: wind.dir.y * push } : null;
      this.player.overheat = this.desert.overheated;
    }
    // the crystal cavern: the throat, the dark, the seams, the echo behind it all
    if (this.cave) {
      this.cave.update(dt, {
        camera: this.camera, playerPos: this.player.pos, player: this.player,
        game: this, tier: this.tierName,
        active: !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown,
      });
      if (this.cave.inside && !paused && !this.playerDown) this.cave.stepDistance(this.player, dt);
      const echoWant = this.cave.audioDepth();
      if (Math.abs((this._echoSet === undefined ? -1 : this._echoSet) - echoWant) > 0.02) {
        this._echoSet = echoWant;
        setCaveEcho(echoWant);
      }
      if (this.cave.inside) this.cave.echo = echoWant;
      else this.cave.echo = 0;
      // the rock takes him the moment he steps into the throat, and gives him back
      // at the doorway he came in by
      if (this.started && !this.playerDown && !(this.cinematic && this.cinematic.active) && !this.cave.transition) {
        if (!this.cave.inside && this.cave.atThroat(this.player.pos)) this.cave.beginEnter(this);
        else if (this.cave.inside && this.cave.atExit(this.player.pos)) this.cave.beginLeave(this);
      }
    }
    this.updateRoadHint(dt);
    // the town keepers breathe, work their trade and turn to the mage
    if (this.towns) this.towns.update(dt, this.player, this.sky.nightMix || 0);
    // the guests of the homestead stroll between its buildings; they hold still
    // under the title, a cutscene, a menu, a dialog or a fallen keeper
    if (this.visitors) {
      const vLive = !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown;
      this.visitors.update(dt, {
        camera: this.camera, playerPos: this.player.pos, night: this.sky.nightMix || 0, active: vLive,
      });
    }
    // the rising air of the grove and the World Tree sanctuary: the wings read
    // this number this frame
    if ((this.mushrooms || this.greattree) && this.player) {
      const px = this.player.pos.x, py = this.player.pos.y + 0.7, pz = this.player.pos.z;
      const f = this.liftFieldsAt(px, py, pz);
      // the wind branch of the research tree makes a draught carry him higher
      this.player.updraftLift = f.lift * ((this.lifeMod && this.lifeMod.updraft) || 1);
      this.player.updraftAxis = f.axis;
      this.updateGroveHints(dt);
      this.updateTreeHints(dt);
    }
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
    this.applyViewVisibility();
    // while the ghost is up he walks and looks (to aim the ground) but does not leap or slide
    if (this.buildings && this.buildings.placing) {
      this.input.jumpPressed = false;
      this.input.slidePressed = false;
    }
    if (!paused && !this.playerDown) this.player.update(dt, this.input, this.camRig);
    else this.player.update(dt, { move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new THREE.Vector2(), looking: false }, this.camRig);
    // the rock closes on him the moment he has moved, not a frame later
    if (this.cave && this.cave.inside && !paused && !this.playerDown) this.cave._constrain(this.player, dt);
    // and it does not let the camera out of it either
    if (this.cave && this.cave.inside && this.camRig.modeBlend < 0.5 && !this.cinematicLock) {
      this.cave.clampCamera(this.camera, this.player);
    }
    if (this.fpHands && !this.freezeCam) this.fpHands.update(dt, this.camRig, this.input);

    this.handleCameraInput();
    this.handleMagic(paused, dt);
    this.magic.setNight(this.sky.nightMix || 0);
    this.magic.update(dt);
    // the homestead: the ghost preview, the magic construction, the rune aura,
    // the watchtower's bolts and the lights of the raised buildings
    if (this.buildings) {
      const bActive = !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown;
      this.buildings.update(dt, {
        camera: this.camera, playerPos: this.player.pos, night: this.sky.nightMix || 0, active: bActive,
      });
    }
    this.applyBuildingMods(dt);
    // the wood: shade where the roof closes over the mage, and the light coming
    // down through its gaps
    const canHere = forestDensity(this.player.pos.x, this.player.pos.z);
    this.canopyHere = canHere;
    if (this.canopy) {
      this.canopy.uniforms.uCanopyStrength.value = 1.0;
      this.canopy.update(dt, {
        camera: this.camera, playerPos: this.player.pos,
        sunDir: this.sky.sunDir, sunColor: this.sky.sun.color,
        night: this.sky.nightMix || 0, tier: this.tierName,
      });
    }
    if (this.wildfire) {
      this.wildfire.update(dt, {
        camera: this.camera, playerPos: this.player.pos,
        night: this.sky.nightMix || 0,
        particleScale: this.tierName === 'ultra' ? 0.3 : this.tierName === 'low' ? 0.55 : this.tierName === 'medium' ? 0.8 : 1,
      });
    }
    // the glowcap grove: the caps' own light, the spore air, the draughts
    this._mushGlow = null; this._treeGlow = null;
    if (this.mushrooms) {
      this.mushrooms.updraftHere = this.player.updraftLift || 0;
      this.mushrooms.update(dt, {
        camera: this.camera, playerPos: this.player.pos, playerSpeed: this.player.speed || 0,
        night: this.sky.nightMix || 0, sunColor: this.sky.sun.color, tier: this.tierName,
      });
    }
    if (this.updraft) {
      this.updraft.update(dt, {
        camera: this.camera, night: this.sky.nightMix || 0, lift: this.player.updraftLift || 0,
      });
    }
    // the World Tree: rune light, golden leaves, light through the crown, its draughts
    if (this.greattree) {
      this.greattree.updraftHere = this.player.updraftLift || 0;
      this.greattree.update(dt, {
        camera: this.camera, playerPos: this.player.pos,
        night: this.sky.nightMix || 0, tier: this.tierName,
      });
    }
    if (this.treeUpdraft) {
      this.treeUpdraft.update(dt, {
        camera: this.camera, night: this.sky.nightMix || 0, lift: this.player.updraftLift || 0,
      });
    }
    // the frost ridge: snow on the wind, scree letting go, ore twinkling in the rock
    if (this.mountain) {
      const ws = 0.45 + (wind.strength || 1) * 0.45;
      this.mountain.update(dt, {
        camera: this.camera, playerPos: this.player.pos, player: this.player,
        night: this.sky.nightMix || 0, tier: this.tierName,
        active: !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown,
        windX: wind.dir.x * ws, windZ: wind.dir.y * ws,
      });
    }
    // the wild harvest: the cut trunks going over, the stands that grow back,
    // the cells that stop drawing behind the mage
    if (this.harvest) {
      this.harvest.update(dt, {
        camera: this.camera, playerPos: this.player.pos,
        night: this.sky.nightMix || 0, tier: this.tierName,
        active: !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown,
      });
    }
    // the haze takes the colour of whichever sanctuary the mage stands in
    {
      const mg = this._mushGlow, tg = this._treeGlow;
      const mh = this.mushrooms ? this.mushrooms.state.here : 0;
      const th = this.greattree ? this.greattree.state.here : 0;
      if (tg && (!mg || th >= mh)) this.atmos.setGlow(tg, tg.power, 0xffcf86);
      else if (mg) this.atmos.setGlow(mg, mg.power);
      else this.atmos.setGlow(null, 0);
    }
    this.setGrassLighting(canHere, true);
    this.grass.setFlash(this.magic.flash.pos, this.magic.flash.power);
    // the air itself warms to the nearest fire: a spell blast or a burning wood
    const fw = this.wildfire && this.wildfire.bright.power > this.magic.flash.power
      ? this.wildfire.bright : this.magic.flash;
    this.atmos.setFire(fw.pos, fw.power);
    this.grass.update(dt, this.camera, this.player.pos);
    this.terrain.update(this.camera.position.x, this.camera.position.z);
    this.sky.update(dt, this.camera, this.player.pos);
    if (this.shadows) this.shadows.update(this.sky.lightDir || this.sky.sunDir, this.player.pos);
    this.water.update(dt, this.camera, this.env());
    if (this.post) this.post.exposure = 1.12 + (this.sky.nightMix || 0) * 0.55;
    if (this.scatter && this.scatter.update) this.scatter.update(this.camera, this.tier);
    // chapter one only begins to count once the prologue has handed over
    if (this.quests && !(this.prologue && this.prologue.running)) {
      this.quests.update(dt, this.player, { materials: this.materials, bandits: this.bandits });
    }
    // M5 · the mission props, their givers and the places to stand
    if (this.questprops) {
      const qLive = !paused && !this.playerDown && !(this.cinematic && this.cinematic.active) && !this.cinematicLock;
      this.questprops.update(dt, this.player.pos, this.sky.nightMix || 0, qLive);
    }
    // M5 · the life layer: fires breathing, forage regrowing, the fishing line,
    // the smoulder of a burning bandit and the daily rounds
    if (this.life) this.life.update(dt);
    if (this.lifeui) this.lifeui.tick(dt);
    // a finished mission's lantern: it follows him after dark
    if (this.questMod && this.questMod.night) {
      if (!this.questLamp) {
        this.questLamp = new THREE.PointLight(0xffc070, 0, 16, 2);
        this.scene.add(this.questLamp);
      }
      const nm = this.sky.nightMix || 0;
      this.questLamp.position.set(this.player.pos.x, this.player.pos.y + 1.9, this.player.pos.z);
      this.questLamp.intensity = (0.2 + nm * 2.4) * (0.92 + Math.sin(this.time * 5.3) * 0.08);
    } else if (this.questLamp) this.questLamp.intensity = 0;
    if (this.altar) this.altar.update(dt, this.player.pos);
    if (this.palace) this.palace.update(dt, { time: this.time, lookAt: this.player.pos, lightScale: this.prologue && this.prologue.running ? 0.9 : 1, night: this.sky.nightMix || 0 });
    if (this.village) this.village.update(dt, { time: this.time, night: this.sky.nightMix || 0, game: this });
    this.updateNpcAndTrial(dt);
    // M6 · the dungeons: portals, wardens, plates, bolts, clones and the boss bar
    if (this.bosses) {
      const boActive = !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown;
      this.bosses.update(dt, { active: boActive, paused });
      if (this.map && this.bosses.mapRev !== this._bossMapRev) {
        this._bossMapRev = this.bosses.mapRev;
        if (this.map.setBosses) this.map.setBosses(this.bosses.mapList());
      }
    }
    if (this.bandits && !(this.prologue && this.prologue.running)) this.bandits.update(dt, this.player, { paused, playerAlive: !this.playerDown });
    // M4 · the companions walk with him, keep their formation and fight in their own trade
    if (this.companions) {
      const cLive = !paused && !this.cinematicLock && !(this.cinematic && this.cinematic.active) && !this.playerDown;
      this.companions.update(dt, { camera: this.camera, playerPos: this.player.pos, night: this.sky.nightMix || 0, active: cLive, paused });
      this.updateCommandHud();
    }
    // the seven beasts, the hidden gems and the bow: they keep still under a
    // cutscene, a menu, the title or a fallen keeper, exactly like everything else
    {
      const worldLive = !paused && !this.playerDown && !(this.cinematic && this.cinematic.active) && !this.cinematicLock;
      if (this.beasts) this.beasts.update(dt, { camera: this.camera, playerPos: this.player.pos, active: worldLive });
      if (this.relics) this.relics.update(dt, { playerPos: this.player.pos, active: worldLive });
      if (this.bow) {
        const aim = this.input.aimHeld || (this.input.touchMode && this.bow.equipped);
        this.bow.update(dt, { active: worldLive, paused, aimHeld: aim });
      }
    }
    this.updateVitals(dt);
    if (this.ui.setStamina) this.ui.setStamina(this.player.stamina, this.region === 'mountain' && this.started);
    if (this.ui.setHeat && this.desert) {
      this.ui.setHeat(this.desert.heat, this.started && (this.region === 'desert' || this.desert.heat > 0.02 || this.storm > 0.05), this.desert.overheated);
    }
    if (this.roadside && this.roadside.group.userData.update) this.roadside.group.userData.update(dt);
    if (this.map) { this.map.update(dt, this.player); this.checkDiscovery(); }
    if (this.map && this.buildings && this._mapEstateRev !== this.buildings.mapRev) {
      this._mapEstateRev = this.buildings.mapRev;
      this.map.setEstate(this.buildings.mapInfo());
    }
    this.updateGlideHud();
    if (this.music) this.music.update(dt);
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

  // stepping onto a kept road for the first time: say what it does
  updateRoadHint(dt) {
    this._roadTimer = (this._roadTimer || 0) - dt;
    if (this._roadTimer > 0 || !this.player || !this.roads) return;
    this._roadTimer = 0.4;
    const on = (this.player.roadHere || 0) > 0.42;
    if (on === this._wasOnRoad) return;
    this._wasOnRoad = on;
    if (!on || this._roadHinted) return;
    this._roadHinted = true;
    const paved = this.roads.atMask(this.player.pos.x, this.player.pos.z, 2);
    this.ui.hint(t(paved > 0.3 ? 'road.hint.paved' : 'road.hint.earth'), 4200);
  }

  updateRegion(dt) {
    this.regionTimer = (this.regionTimer || 0) - dt;
    if (this.regionTimer > 0) return;
    this.regionTimer = 0.4;
    const inCave = !!(this.cave && this.cave.inside);
    const r = inCave ? TRAITS.cave : regionAt(this.player.pos.x, this.player.pos.z);
    this.camRig.trait = r;
    // how deep into the frost ridge the mage stands: cold haze, snow and the score
    this.mountainChill = inCave ? 0 : mountainWeight(this.player.pos.x, this.player.pos.z);
    if (this.region !== r.key) {
      this.region = r.key;
      this.ui.setRegion(t(`region.${r.key}.name`), t(`region.${r.key}.trait`));
      if (r.key === 'desert' && !this._desertHinted && this.started) {
        this._desertHinted = true;
        this.ui.hint(t('desert.heat.first'), 5200);
      }
      if (r.key === 'cave' && !this._caveHinted && this.started) {
        this._caveHinted = true;
        this.ui.hint(t('cave.first'), 5600);
      }
    }
  }

  // the grove taking hold of the mage: the first draught says what it does, and
  // under the wings the air is heard as well as felt
  // the lift of every rising-air field at a point, and the column axis that owns it
  liftFieldsAt(x, y, z) {
    let lift = 0, axis = null;
    if (this.mushrooms) {
      const l = this.mushrooms.liftAt(x, y, z);
      if (l > lift) {
        lift = l;
        const c = this.mushrooms.columnAt(x, y, z);
        axis = c ? { x: c.x, z: c.z } : null;
      }
    }
    if (this.greattree) {
      const l = this.greattree.liftAt(x, y, z);
      if (l > lift) {
        lift = l;
        const c = this.greattree.columnAt(x, y, z);
        axis = c ? { x: c.x, z: c.z } : null;
      }
    }
    return { lift, axis };
  }

  updateTreeHints(dt) {
    if (!this.greattree) return;
    const p = this.player.pos;
    const col = this.greattree.columnAt(p.x, p.y + 0.7, p.z);
    const inside = !!col && (this.player.updraftLift || 0) > 1.5 && col === (this.greattree.columnAt(p.x, p.y + 0.7, p.z));
    const inTree = inside && col && col.id && col.id.startsWith('tree');
    if (inTree && !this._inTreeUpdraft) {
      this._inTreeUpdraft = true;
      this._treeWind = 0.2;
      if (this.player.glideDeployed) sfx.wind(1.0);
      else if (this.player.glideUnlocked) this.ui.hint(t('greattree.updraft.enter'), 3200);
      else this.ui.hint(t('greattree.updraft.locked'), 3800);
    } else if (!inTree) {
      this._inTreeUpdraft = false;
    }
    if (inTree && this.player.glideDeployed) {
      this._treeWind = (this._treeWind || 0) - dt;
      if (this._treeWind <= 0) {
        this._treeWind = 1.4;
        sfx.wind(this.player.vel.y > 4 ? 0.85 : 0.45);
      }
    }
    // the first step onto a World Tree root says what it is
    const plat = this.player.onPlatform;
    if (plat && plat.tree === 'root' && !this._rootHinted) {
      this._rootHinted = true;
      this.ui.hint(t('greattree.root.enter'), 4200);
    }
  }

  updateGroveHints(dt) {
    const lift = this.player.updraftLift || 0;
    const p0 = this.player.pos;
    const mcol = this.mushrooms ? this.mushrooms.columnAt(p0.x, p0.y + 0.7, p0.z) : null;
    const inside = !!mcol && lift > 1.5;
    if (inside && !this._inUpdraft) {
      this._inUpdraft = true;
      this._updraftWind = 0.2;
      if (this.player.glideDeployed) sfx.wind(1.0);
      else if (this.player.glideUnlocked) this.ui.hint(t('mushroom.updraft.enter'), 3000);
      else this.ui.hint(t('mushroom.updraft.locked'), 3800);
    } else if (!inside) {
      this._inUpdraft = false;
    }
    if (inside && this.player.glideDeployed) {
      this._updraftWind = (this._updraftWind || 0) - dt;
      if (this._updraftWind <= 0) {
        this._updraftWind = 1.35;
        sfx.wind(this.player.vel.y > 4 ? 0.85 : 0.45);
      }
    }
  }

  // the wood taking fire: a word the first time it catches and the first time
  // it crawls to its neighbours
  onFireSpread(kind) {
    if (!this.ui) return;
    if (kind === 'catch' && !this._fireCaught) {
      this._fireCaught = true;
      this.ui.hint(t('forest.fire.catch'), 3400);
    } else if (kind === 'spread' && !this._fireSpread) {
      this._fireSpread = true;
      this.ui.hint(t('forest.fire.spread'), 3600);
    }
  }

  env() {
    const e = this._envArgs || (this._envArgs = {});
    e.sunDir = this.sky.sunDir;
    e.sunColor = this.sky.sun.color;
    e.sunIntensity = this.sky.sun.intensity / 2.6;
    e.skyColor = this.sky.hemi.color;
    e.fogColor = this.sky.fogColor;
    e.fogDensity = WORLD.fogDensity;
    return e;
  }

  // the meadow's light, written into one reused record instead of a fresh literal
  // every frame (the grass shader reads it straight into its uniforms)
  setGrassLighting(canHere, inPlay) {
    const a = this._grassArgs || (this._grassArgs = {});
    a.sunDir = this.sky.sunDir;
    a.sunColor = this.sky.sun.color;
    a.skyColor = this.sky.hemi.color;
    a.groundColor = this.sky.hemi.groundColor;
    a.fogColor = this.sky.fogColor;
    a.fogDensity = WORLD.fogDensity;
    if (inPlay) {
      // under the closed roof the sward stands in shade: less sun, less sky
      a.sunStrength = this.sky.sun.intensity * 0.55 * (1 - 0.42 * canHere);
      a.ambient = (0.52 + this.sky.hemi.intensity * 0.52) * (1 - 0.26 * canHere);
    } else {
      a.sunStrength = this.sky.sun.intensity * 0.55;
      a.ambient = 0.52 + this.sky.hemi.intensity * 0.52;
    }
    this.grass.setLighting(a);
  }

  handleMagic(paused, dt) {
    if (paused) { this.castQueue = []; return; }
    // placing a building: a left click / F sets the ghost down instead of casting
    if (this.buildings && this.buildings.placing) {
      this.castQueue = [];
      this.input.meteorPressed = false;
      if (this.input.firePressed) {
        this.input.firePressed = false;
        if (this.buildui) this.buildui.confirmPlace();
        else this.buildings.confirmPlacement();
      }
      return;
    }
    if (this.bow && this.bow.equipped) {
      // the staff is stowed: F and the left button loose the arrow, and the
      // right button holds the aim instead of calling the meteor
      if (this.input.firePressed) this.bow.fire();
      this.input.firePressed = false;
      this.input.meteorPressed = false;
      this.castQueue = [];
      return;
    }
    // M6 · the two spells learned from the story wardens (1 · 화염 폭풍, 2 · 화염 창)
    if (this.bosses) {
      if (this.input.skill1Pressed) { this.input.skill1Pressed = false; this.bosses.castSkill('storm'); }
      if (this.input.skill2Pressed) { this.input.skill2Pressed = false; this.bosses.castSkill('lance'); }
    }
    const m = this.magic;
    const p = this.player;
    if (!this.castQueue) this.castQueue = [];
    // the mage winds up first; the spell leaves at the end of it
    if (this.input.firePressed && m.cooldown <= 0 && !this.castQueue.some((c) => c.kind === 'fire')) {
      this.castQueue.push({ kind: 'fire', t: p.beginCast('fire') });
    }
    if (this.input.meteorPressed && m.meteorCooldown <= 0 && !this.castQueue.some((c) => c.kind === 'meteor')) {
      this.castQueue.push({ kind: 'meteor', t: p.beginCast('meteor') });
    }
    for (const c of this.castQueue) {
      c.t -= dt;
      if (c.t > 0) continue;
      c.done = true;
      if (c.kind === 'fire') this.releaseFireball();
      else this.releaseMeteor();
    }
    this.castQueue = this.castQueue.filter((c) => !c.done);
  }

  // the forge: seven shards and a stock of ore make the legendary pair
  craftLegend(kind) {
    if (!this.relics) return null;
    const res = this.relics.craft(kind, this);
    if (!res) {
      this.ui.hint(t('relic.craft.missing'), 3000);
      this.ui.setRelics(this.relics.snapshot());
      return null;
    }
    this.ui.setRelics(this.relics.snapshot());
    if (this.map) this.map.setRelics(this.relics.snapshot());
    this.ui.setPurse(this.coins, this.shards);
    saveBag(this.materials);
    this.refreshBag();
    return res;
  }

  releaseFireball() {
    const m = this.magic;
    if (m.cooldown > 0) return;
    {
      // first person: the bolt leaves the gem of the staff in the hand on screen
      const origin = (this.fpHands && this.fpHands.root.visible)
        ? this.fpHands.tipWorld(new THREE.Vector3())
        : this.player.handWorld(new THREE.Vector3());
      origin.y += 0.12;
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      // start the bolt just in front of the hand so it never clips the robe
      origin.addScaledVector(dir, 0.5);
      m.castFireball(origin, dir);
      this.player.castFireballSeen = true;
      // heat past the threshold makes the wind-up drag: the bolt comes slower
      this.fireCdBase = (this.desert && this.desert.overheated ? 0.42 * 1.5 : 0.42) * (this.fireCdScale || 1)
        * (this.companions ? this.companions.fireScale() : 1);
      m.cooldown = this.fireCdBase;
      this.player.castTimer = 0.3;
      this.camRig.addShake(0.05);
    }
  }

  releaseMeteor() {
    const m = this.magic;
    if (m.meteorCooldown > 0) return;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    let target = this.player.pos.clone().addScaledVector(dir.setY(0).normalize(), 20);
    // the raid tutorial: the sky's fire falls on the apostles, not behind them
    if (this.prologue && this.prologue.running && this.prologue.stage === 3) {
      const focus = this.prologue.meteorTarget();
      if (focus) target = focus.clone();
    }
    target.y = this.magic && this.magic.groundAt ? this.magic.groundAt(target.x, target.z) : this.field.sample(target.x, target.z);
    m.castMeteor(target);
    this.player.meteorSeen = true;
    if (this.prologue) this.prologue.onMeteorCast();
    this.meteorCdBase = (this.desert && this.desert.overheated ? 9 * 1.25 : 9) * ((this.bldMod && this.bldMod.meteorCd) || 1)
      * ((this.lifeMod && this.lifeMod.fireCd) || 1)
      * (this.companions ? this.companions.fireScale() : 1);
    m.meteorCooldown = this.meteorCdBase;
    this.player.castTimer = 0.5;
    this.ui.hint('메테오 — 하늘의 불이 떨어진다', 2000);
  }

  updateSpellHud() {
    this.ui.setCooldown('fire', this.magic.cooldown / (this.fireCdBase || 0.42));
    this.ui.setCooldown('meteor', this.magic.meteorCooldown / (this.meteorCdBase || 9));
    if (this.bosses && this.bosses.skillCd) {
      this.ui.setCooldown('storm', (this.bosses.skillCd.storm || 0) / 6.0);
      this.ui.setCooldown('lance', (this.bosses.skillCd.lance || 0) / 5.0);
    }
  }

  renderFrame() {
    // the 2D pixel-art cutscene stage covers the whole screen: the 3D scene is
    // not drawn at all while a pixel scene runs (no GPU spent behind it)
    if (this.cinematic && this.cinematic.pixelMode && this.cinematic.active) return;
    // the light budget is settled here, after every owner has had its say on
    // which lanterns are lit, and right before the camera's list is built
    this.updateLightBudget();
    const r = this.renderer;
    this.frames = (this.frames || 0) + 1;
    // reflections first (they re-render the scene from the mirrored eye) — only
    // when the lake disc is actually in view: a reflection nobody can see is a
    // second full scene render thrown away
    if (this.water && this.water.enabledReflection && (!this.water.lakeVisible || this.water.lakeVisible(this.camera))) {
      const hide = this.grass.meshes ? this.grass.meshes.slice() : [this.grass.mesh, this.grass.fMesh];
      if (this.npc) hide.push(this.npc.root);
      // the first-person hands ride the eye: a mirrored camera would hang them
      // in the water, so they step out of the reflection
      if (this.fpHands && this.fpHands.root.visible) hide.push(this.fpHands.root);
      this.water.renderReflection(r, this.camera, hide);
    }
    if (this.tier.post === false) {
      // the ultra-low stand: an 8-bit half-res target, then one fullscreen
      // blit (ACES + sRGB + vignette) — no bloom, AO, shafts or FXAA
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
      this.post.exposure = 1.0;
      this.post.renderMinimal(r, this.sceneRT.texture);
      return;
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
    const p = _sunP.copy(this.camera.position).addScaledVector(d, 1200);
    const fwd = _sunFwd;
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

  // Forward rendering charges every lit pixel for every visible point light, so a
  // valley holding thirty lanterns, hearths and shrines pays thirty times over even
  // when the mage stands alone in a dark field. Each frame only the tier's budget of
  // the lights that reach the eye strongest stays on; the rest — nearly all of them
  // beyond their own range already — step off the camera's layer. (The layer, not
  // .visible: the grove, the World Tree and the cavern use .visible as their own
  // switch, and a light switched off here must still read as on to its owner.)
  // The number of lights the camera sees stays fixed, so no shader is recompiled.
  updateLightBudget() {
    let lb = this._lb;
    const budget = LIGHT_BUDGET[this.tierName] ?? LIGHT_BUDGET.medium;
    if (!lb) {
      lb = this._lb = {
        list: [], scanAt: -9, sortAt: -9, budget,
        anchor: new THREE.Vector3(), v: new THREE.Vector3(), cands: [], pool: [],
      };
    }
    lb.budget = budget;
    const now = this.time;
    if (lb.list.length === 0 || now - lb.scanAt >= (this.tierName === 'ultra' ? 2.5 : 0.5)) {
      lb.scanAt = now;
      const list = lb.list;
      list.length = 0;
      // every point light in the scene, even one whose grove or cave is hidden
      // right now: when the owner shows it again it is already known and gets
      // budgeted on the same frame instead of waiting for the next scan
      const walk = (o) => {
        if (o.isPointLight) { list.push(o); return; }
        const ch = o.children;
        for (let i = 0; i < ch.length; i++) walk(ch[i]);
      };
      walk(this.scene);
      lb.sortAt = -9;
    }
    // the camera's list of lights is re-sorted a few times a second, not every
    // frame: the lights are fixed and the budget only has to follow the eye
    if (now - lb.sortAt < (this.tierName === 'ultra' ? 0.35 : 0.18)) return;
    lb.sortAt = now;
    const anchor = lb.anchor.copy(this.camera.position);
    const cands = lb.cands;
    cands.length = 0;
    const pool = lb.pool;
    let pi = 0;
    for (let i = 0; i < lb.list.length; i++) {
      const l = lb.list[i];
      // a light its owner switched off (distance cull, shut grove) stays with its owner
      if (l.visible === false) continue;
      let live = true;
      for (let p = l.parent; p && p !== this.scene; p = p.parent) { if (p.visible === false) { live = false; break; } }
      if (!live) continue;
      l.getWorldPosition(lb.v);
      const d = lb.v.distanceTo(anchor);
      const R = l.distance > 0 ? l.distance : 40;
      const k = Math.min(1, d / R);
      const att = Math.max(0, 1 - k * k * k * k);
      const score = (l.intensity * att * att) / Math.max(d * d, 1);
      // pooled candidate records: no fresh object per light per frame (GC-free)
      let c = pool[pi];
      if (!c) c = pool[pi] = { l: null, score: 0, d: 0 };
      c.l = l; c.score = score; c.d = d;
      cands.push(c);
      pi++;
    }
    cands.sort((a, b) => (b.score - a.score) || (a.d - b.d));
    for (let i = 0; i < cands.length; i++) {
      const l = cands[i].l;
      // layer 0 is the one the camera looks on; layer 1 is where a culled light waits
      if (i < budget) {
        if (l.layers.mask !== 1) l.layers.set(0);
      } else if (l.layers.mask !== 2) {
        l.layers.set(1);
      }
    }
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
    // v39: a device that cannot hold 30 fps on the low stand drops to ultra
    if (fps < 31 && this.autoQuality && this.tierName !== 'ultra' && this.tierName !== 'low') {
      this.applyTier('ultra');
      this.dynLevel = 3;
      this.dynCooldown = 6;
      this.ui.hint('프레임을 지키기 위해 최저 화질로 전환했습니다', 2800);
      return;
    }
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
    glideUnlocked: game.player?.glideUnlocked,
    glideDeployed: game.player?.glideDeployed,
    wings: game.player && game.player.wings ? {
      open: +game.player.wings.open.toFixed(2),
      feathers: game.player.wings.wings.length,
    } : null,
    quests: game.quests ? {
      glide: game.quests.glide, done: game.quests.done,
      ready: game.quests.readyForTrial, objectives: { ...game.quests.objectives },
    } : null,
    altar: game.altar ? game.altar.snapshot() : null,
    roads: game.roads ? {
      ...game.roads.snapshot(),
      signs: game.roadside ? game.roadside.snapshot().signs : [],
      props: game.roadside ? game.roadside.snapshot().props : [],
      here: +((game.player && game.player.roadHere) || 0).toFixed(2),
    } : null,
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
    pixel: game.cinematic && game.cinematic.pixel ? game.cinematic.pixel.snapshot() : null,
    title: game.title ? {
      state: game.title.state,
      wake: +game.title.wake.toFixed(2),
      eyeOpen: +(game.player ? game.player.eyeOpen : 1).toFixed(2),
      eyeGlow: +(game.player ? game.player.eyeGlow : 0).toFixed(2),
      sit: +(game.player ? game.player.sit : 0).toFixed(2),
      menu: !!(game.title.dom.root && !game.title.dom.root.classList.contains('hidden')),
    } : null,
    npc: !!game.npc,
    region: game.region,
    canopyHere: +((game.canopyHere || 0)).toFixed(3),
    grove: game.mushrooms ? game.mushrooms.snapshot() : null,
    tree: game.greattree ? game.greattree.snapshot() : null,
    mountain: game.mountain ? game.mountain.snapshot() : null,
    desert: game.desert ? game.desert.snapshot() : null,
    cave: game.cave ? game.cave.snapshot() : null,
    storm: +(game.storm || 0).toFixed(2),
    materials: game.materials ? { ...game.materials } : null,
    buildings: game.buildings ? {
      count: game.buildings.recs.length, built: game.buildings.recs.filter((r) => r.built).length,
      placing: !!game.buildings.placing, mod: game.bldMod ? { ...game.bldMod } : null,
    } : null,
    harvest: game.harvest ? {
      nodes: game.harvest.state.nodes, wood: game.harvest.state.wood, stone: game.harvest.state.stone,
      mana: game.harvest.state.mana, standing: game.harvest.state.standing, broken: game.harvest.state.broken,
      here: game.harvest.state.here, groups: game.harvest.groups.size,
    } : null,
    stamina: game.player ? +game.player.stamina.toFixed(2) : null,
    updraft: game.updraft ? game.updraft.snapshot() : null,
    treeUpdraft: game.treeUpdraft ? game.treeUpdraft.snapshot() : null,
    platform: game.player && game.player.onPlatform ? {
      x: +game.player.onPlatform.x.toFixed(1), y: +game.player.onPlatform.y.toFixed(1),
    } : null,
    updraftLift: +(game.player ? game.player.updraftLift || 0 : 0).toFixed(2),
    forest: game.scatter ? {
      trees: game.scatter.counts.trees, forestTrees: game.scatter.counts.forestTrees,
      giants: game.scatter.counts.giants, canopy: game.scatter.counts.canopy,
      ferns: game.scatter.counts.ferns, logs: game.scatter.counts.logs,
      mossRocks: game.scatter.counts.mossRocks, bushes: game.scatter.counts.bushes,
      chunks: game.scatter.chunks,
    } : null,
    light: game.canopy ? game.canopy.snapshot() : null,
    fire: game.wildfire ? game.wildfire.snapshot() : null,
    hp: game.hp, hpMax: game.hpMax, down: game.playerDown, coins: game.coins, shards: game.shards,
    bandits: game.bandits ? game.bandits.snapshot() : null,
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
  pbr: () => pbrStats(),
  // how many point lights the renderer actually pays for right now: the walk
  // skips hidden groups and lights that stepped off the camera's layer
  lights: () => {
    const g = game; const out = { point: 0, pointOn: 0, budget: g._lb ? g._lb.budget : null, list: [], inList: 0, culled: 0 };
    const known = g._lb ? new Set(g._lb.list) : null;
    const walk = (o, ok) => {
      if (!ok || o.visible === false) return;
      if (o.isPointLight) {
        if (known && known.has(o)) out.inList++;
        if (!(o.layers.mask & 1)) { out.culled++; return; }
        out.point++; if (o.intensity > 0.01) out.pointOn++; out.list.push(+o.intensity.toFixed(2));
        return;
      }
      for (const c of o.children) walk(c, true);
    };
    walk(g.scene, true);
    out.list.sort((a, b) => b - a);
    return out;
  },
  start: (o) => game.start(o),
  titlePlay: () => (game.title ? game.title.play() : null),
  titleSkip: () => (game.title ? game.title.finish({ skipped: true }) : null),
  titleSeek: (w) => (game.title ? game.title.seek(w) : null),
  titleState: () => (game.title ? {
    state: game.title.state, wake: game.title.wake,
    eyeOpen: game.player && game.player.eyeOpen, eyeGlow: game.player && game.player.eyeGlow,
    sit: game.player && game.player.sit,
  } : null),
  teleport: (x, z, y) => {
    if (!game.player) return;
    game.player.pos.set(x, y !== undefined ? y : game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0);
    // the boom follows at once, so a jump across the map does not leave the
    // camera flying in from the old place
    if (game.camRig) {
      game.camRig.target.set(x, game.player.pos.y + 1.46, z);
      const cy = Math.cos(game.camRig.pitch), sy = Math.sin(game.camRig.pitch);
      game.camRig._smoothPos.set(
        x + Math.sin(game.camRig.yaw) * cy * game.camRig.dist,
        game.player.pos.y + 1.46 + sy * game.camRig.dist,
        z + Math.cos(game.camRig.yaw) * cy * game.camRig.dist
      );
    }
  },
  // hold a cast pose for a capture: the frame loop is stopped, the viewmodel is
  // stepped into the pose and one frame is drawn
  castPose: (kind = 'fire', t = 0.22, frames = 30) => {
    const g = game, p = g.player;
    p.castAnim = { kind: kind === 'meteor' ? 'meteor' : 'fire', t, dur: kind === 'meteor' ? 1.02 : 0.52 };
    p.castTimer = 0.4;
    for (let i = 0; i < frames; i++) g.fpHands.update(1 / 60, g.camRig, g.input);
    return { kind, t, vis: g.fpHands.root.visible };
  },
  drawOnce: () => { game.renderFrame(); return true; },
  // run the real frame path a few times without waiting for the browser's clock,
  // then hold: a verification shot of a fully updated world
  // drive the real frame path n times without waiting on the browser's clock
  runFrames: (n = 60) => {
    game.holdFrame = false;
    game.last = undefined;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) game.frame(t0 + i * 16.7);
    game.holdFrame = false;
    return { frames: game.frames, time: +game.time.toFixed(2) };
  },
  settle: (n = 10) => {
    game.holdFrame = false;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) game.frame(t0 + i * 16.7);
    game.holdFrame = true;
    return game.frames;
  },
  resume: () => { game.holdFrame = false; return true; },
  // bring the chase camera onto the mage at once (teleports, verification shots)
  snapCam: (n = 6) => {
    const T = window.__magic.THREE;
    const idle = {
      move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false,
      lookDelta: new T.Vector2(), looking: false, slidePressed: false,
    };
    for (let i = 0; i < n; i++) {
      // the body has to follow the teleport too, not just the eye
      game.player.update(1 / 60, idle, game.camRig);
      if (game.cave) {
        game.cave.update(1 / 60, {
          camera: game.camera, playerPos: game.player.pos, player: game.player,
          game, tier: game.tierName, active: true,
        });
      }
      game.camRig.update(1 / 60, game.player, { lookDelta: new T.Vector2(), lookSensitivity: 1 });
    }
    if (game.cave && game.cave.inside) game.cave.clampCamera(game.camera, game.player);
    return game.camera.position.toArray().map((v) => +v.toFixed(2));
  },
  // draw one frame from the cutscene's composed camera, without advancing time
  renderCinema: () => {
    if (game.camOverride) {
      game.camera.position.copy(game.camOverride.pos);
      game.camera.lookAt(game.camOverride.look);
    }
    game.renderFrame();
    return true;
  },
  castFire: () => { game.input.firePressed = true; },
  castMeteor: () => { game.input.meteorPressed = true; },
  setTime: (t) => { game.timeOfDay = t; game.sky.setTimeOfDay(t); },
  look: (yaw, pitch) => { game.camRig.yaw = yaw; game.camRig.pitch = pitch; },
  bandits: () => (game.bandits ? game.bandits.snapshot() : null),
  lookAtCamp: (i = 0) => {
    if (!game.bandits) return null;
    const c = game.bandits.camps[i];
    if (!c) return null;
    const dx = c.x - game.player.pos.x, dz = c.z - game.player.pos.z;
    game.camRig.yaw = Math.atan2(-dx, -dz);
    game.camRig.pitch = 0.12;
    return { x: c.x, z: c.z, d: +Math.hypot(dx, dz).toFixed(1) };
  },
  aimBandit: (i = 0) => {
    if (!game.bandits) return null;
    const alive = game.bandits.list.filter((x) => !x.dead);
    const b = alive[i];
    if (!b) return null;
    const dx = b.pos.x - game.player.pos.x, dz = b.pos.z - game.player.pos.z;
    game.camRig.yaw = Math.atan2(-dx, -dz);
    game.camRig.pitch = -0.02;
    return { x: +b.pos.x.toFixed(1), z: +b.pos.z.toFixed(1), hp: b.hp, state: b.state };
  },
  banditCamp: (i = 0, dist = 7) => {
    if (!game.bandits) return null;
    const c = game.bandits.camps[i];
    if (!c) return null;
    const x = c.x + Math.sin(c.yaw) * dist, z = c.z + Math.cos(c.yaw) * dist;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0);
    game.camRig.yaw = Math.atan2(c.x - x, c.z - z) + Math.PI;
    game.camRig.pitch = 0.14;
    game.camRig.target.set(x, game.player.pos.y + 1.46, z);
    const cy = Math.cos(game.camRig.pitch), sy = Math.sin(game.camRig.pitch);
    game.camRig._smoothPos.set(
      x + Math.sin(game.camRig.yaw) * cy * game.camRig.dist,
      game.player.pos.y + 1.46 + sy * game.camRig.dist,
      z + Math.cos(game.camRig.yaw) * cy * game.camRig.dist
    );
    return { id: c.id, x: c.x, z: c.z };
  },
  hurt: (n = 10) => game.hurtPlayer(n, null),
  hp: (n) => { game.hp = Math.max(1, Math.min(game.hpMax, n)); game.ui.setHp(game.hp, game.hpMax); return game.hp; },
  interact: () => game.interact(),
  lightRune: (i) => game.lightAltarRune(i),
  altar: () => game.altar && game.altar.snapshot(),
  quests: () => game.quests && game.quests.snapshot(),
  questState: () => game.quests && ({
    ...game.quests.objectives, ready: game.quests.readyForTrial,
    done: game.quests.done, glide: game.quests.glide,
  }),
  questReset: () => {
    if (!game.quests) return;
    game.quests.reset();
    game._glideShown = false; game._glideDone = false; game._glideHudKey = null; game._bowHudKey = null;
    game.syncBowState(true);
    if (game.player) { game.player.glideUnlocked = false; game.player.glideDeployed = false; game.player.castFireballSeen = false; }
    if (game.altar) {
      game.altar.resetTrial();
      game.altar.setReady(game.quests.readyForTrial);
    }
  },
  questOpen: (tab) => { if (tab) game.ui.questTab = tab; game.ui.openQuests(); },
  // ---- M5 · the side missions: states, the props in the world, and the presses
  questBook: () => (game.quests ? game.quests.snapshot() : null),
  questSubs: () => (game.quests ? game.quests.snapshot().subs : []),
  questSub: (id) => {
    const all = game.quests ? game.quests.snapshot().subs : [];
    return all.find((s) => s.id === id) || null;
  },
  questAccept: (id) => game.quests.acceptSub(id),
  questTurnIn: (id) => game.quests.turnInSub(id),
  questTrack: (id) => game.quests.trackSub(id),
  questProps: () => (game.questprops ? game.questprops.snapshot() : null),
  questPropAt: (questId, objId, i = 0) => {
    const s = game.questprops && game.questprops.snapshot();
    if (!s) return null;
    return s.props.find((p) => p.quest === questId && p.obj === objId && p.index === i) || null;
  },
  // stand on a prop of a mission and press E, exactly as a player would
  questStand: (questId, objId, i = 0, off = 1.2) => {
    const s = game.questprops && game.questprops.snapshot();
    const p = s && s.props.find((x) => x.quest === questId && x.obj === objId && x.index === i);
    if (!p) return null;
    window.__magic.teleport(p.x + off, p.z);
    return p;
  },
  questPress: () => {
    const before = game.quests.snapshot().subs;
    game.interact();
    const pr = document.getElementById('prompt');
    return {
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      subs: game.quests.snapshot().subs,
      before: before.map((s) => ({ id: s.id, state: s.state })),
    };
  },
  questGiverAt: (id) => {
    const s = game.questprops && game.questprops.snapshot();
    if (!s) return null;
    const g = s.givers.find((x) => x.id === id);
    if (!g) return null;
    window.__magic.teleport(g.x + 1.4, g.z);
    return g;
  },
  questTalk: (id) => {
    const g = game.questprops && game.questprops.giverById.get(id);
    if (!g) return null;
    game.startQuestGiver(g);
    return window.__magic.questDlg();
  },
  questDlg: () => {
    const el = document.getElementById('dialog');
    const opts = [...document.querySelectorAll('#dlgOpts button')].map((b) => ({ id: b.dataset.id, label: b.textContent }));
    return { open: el ? !el.classList.contains('hidden') : false, say: (document.getElementById('dlgSay') || {}).textContent || '', opts };
  },
  questPick: (opt) => {
    if (game._qPick) game._qPick(opt);
    return window.__magic.questDlg();
  },
  questUseItem: (k) => game.useQuestItem(k),
  questBag: () => (game.quests ? { ...game.quests.bag } : null),
  questPerks: () => (game.quests ? { ...game.quests.perks } : null),
  questGuard: () => ({ guard: (game.questMod && game.questMod.guard) || 1, kimchi: !!(game.kimchiUntil && game.time < game.kimchiUntil) }),
  // finish chapter one and hand the side missions over without playing the altar
  questOpenSubs: () => {
    if (!game.quests) return null;
    if (!game.quests.done) {
      game.quests.objectives = { talk: 1, lake: 1, fire: 1, altar: 3 };
      game.quests.checkComplete();
    }
    return game.quests.snapshot();
  },
  questResetSubs: () => {
    if (!game.quests) return null;
    game.quests.subs = {}; game.quests.bag = {}; game.quests.track = 'main';
    game.quests.ch2 = { state: game.quests.done ? 'active' : 'locked', o: { seals: 0, grove: 0, village: 0 } };
    game.quests.perks = { speed: 1, guard: 1, fireCd: 1, night: false };
    game.quests.save();
    game.refreshQuestMods();
    if (game.questprops) game.questprops.refresh();
    game.ui.renderQuests(game.quests.snapshot());
    return game.quests.snapshot();
  },
  // ------------------------------------------------ the beasts and the gems
  beasts: () => (game.beasts ? game.beasts.snapshot() : null),
  beastAt: (id) => {
    const b = game.beasts && game.beasts.get(id);
    if (!b) return null;
    return { id, pos: b.pos.toArray().map((v) => +v.toFixed(1)), visible: !!b.visible, cull: b.meta.cull };
  },
  relics: () => (game.relics ? game.relics.snapshot() : null),
  relicsReset: () => { if (game.relics) { game.relics.reset(); game.ui.setRelics(game.relics.snapshot()); if (game.map) game.map.setRelics(game.relics.snapshot()); } return game.relics && game.relics.snapshot(); },
  bowEquip: (on) => (game.bow ? game.bow.toggle(on) : null),
  bowState: () => (game.bow ? game.bow.snapshot() : null),
  bowShoot: () => (game.bow ? game.bow.fire() : null),
  // the story's gift: hand over the ember bow the way Asel's first talk does
  bowGrant: () => { if (game.quests) game.quests.grantBow(); game.syncBowState(true); return !!(game.bow && game.bow.unlocked); },
  // stand a bowshot from a gem and put the camera's own ray on it
  relicAim: (id, dist = 16) => {
    if (!game.relics) return null;
    const it = game.relics.items.find((x) => x.id === id);
    if (!it) return null;
    const spot = game.relics.approach(id, dist);
    if (!spot) return null;
    if (game.cave) {
      game.cave.inside = !!it.def.cave;
      if (it.def.cave) game.cave.darkness = 1;
    }
    game.player.pos.set(spot.x, spot.y, spot.z);
    game.player.vel.set(0, 0, 0);
    game.player.onGround = true;
    const T = window.__magic.THREE;
    const idle = { move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new T.Vector2(), looking: false };
    if (!game.bow.equipped) game.bow.toggle(true);
    game.input.aimHeld = true;
    // the body has to follow the jump, or the hand (and the arrow) stays behind
    for (let i = 0; i < 4; i++) game.player.update(1 / 60, idle, game.camRig);
    // walk the aim onto the gem through the camera itself, until the ray holds
    for (let pass = 0; pass < 10; pass++) {
      const cp = game.camera.position;
      const gx = it.pos.x - cp.x, gy = it.pos.y - cp.y, gz = it.pos.z - cp.z;
      const gh = Math.hypot(gx, gz) || 1;
      game.camRig.yaw = Math.atan2(-gx, -gz);
      game.camRig.pitch = -Math.atan2(gy, gh);
      for (let i = 0; i < 14; i++) {
        game.camRig.update(1 / 60, game.player, idle);
        if (game.cave && game.cave.inside) game.cave.clampCamera(game.camera, game.player);
        game.bow.update(1 / 60, { active: true, aimHeld: true });
      }
    }
    return {
      id, relic: it.pos.toArray().map((v) => +v.toFixed(2)),
      player: game.player.pos.toArray().map((v) => +v.toFixed(2)),
      cam: game.camera.position.toArray().map((v) => +v.toFixed(2)),
      aim: game.bow.snapshot(),
    };
  },
  // loose one arrow and step the flight to its end
  relicShoot: (frames = 90) => {
    if (!game.bow) return null;
    const fired = game.bow.fire();
    for (let i = 0; i < frames && game.bow.arrows.length; i++) {
      game.bow.update(1 / 60, { active: true, aimHeld: true });
    }
    const snap = game.relics.snapshot();
    return { fired, arrows: game.bow.arrows.length, bang: game.bow.lastShot, relics: snap };
  },
  // shoot a named gem from a fresh approach, retrying a step closer if the
  // arrow grazes past (a keeper would simply draw again)
  relicTrial: (id, dist = 16, frames = 120) => {
    const tries = [];
    for (const d of [dist, dist - 3, dist + 3, dist - 6, 12]) {
      const aim = window.__magic.relicAim(id, Math.max(8, d));
      if (!aim) continue;
      const shot = window.__magic.relicShoot(frames);
      const found = !!(game.relics.found[id]);
      tries.push({ d: Math.max(8, d), found, claimed: shot.relics.claimed });
      if (found) return { id, found, tries, relics: shot.relics };
    }
    return { id, found: false, tries };
  },
  giveOres: (n = 20) => {
    game.materials.iron += n; game.materials.crystal += n;
    game.materials.frost += n; game.materials.sun += n;
    game.refreshBag();
    return { ...game.materials };
  },
  // ------------------------------------------------ the wild harvest
  harvest: () => (game.harvest ? game.harvest.snapshot() : null),
  bag: () => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('aetheria.materials') || 'null'); } catch (e) { /* ignore */ }
    return { ...game.materials, coins: game.coins, shards: game.shards, saved };
  },
  bagReset: () => {
    try { localStorage.removeItem('aetheria.materials'); } catch (e) { /* ignore */ }
    for (const k of ['wood', 'stone', 'mana', 'iron', 'frost', 'sun', 'crystal']) game.materials[k] = 0;
    game.refreshBag();
    return { ...game.materials };
  },
  // stand within arm's reach of the i-th node of a kind and read the prompt
  harvestGo: (kind = 'wood', i = -1, back = 2.6) => {
    const h = game.harvest;
    if (!h) return null;
    const list = h.nodes.filter((n) => n.kind === kind && !n.broken);
    if (!list.length) return null;
    let node = list[0];
    if (i >= 0) node = list[Math.min(i, list.length - 1)];
    const a = node.rot + 1.2;
    let x = node.x + Math.cos(a) * back, z = node.z + Math.sin(a) * back;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0);
    game.player.onGround = true;
    game.cave && (game.cave.inside = false);
    const dx = node.x - x, dz = node.z - z;
    game.player.yaw = Math.atan2(dx, dz);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.10;
    window.__magic.teleport(x, z);
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    return {
      id: node.id, kind: node.kind, variant: node.variant, rich: node.rich,
      x: +node.x.toFixed(1), z: +node.z.toFixed(1),
      dist: +Math.hypot(game.player.pos.x - node.x, game.player.pos.z - node.z).toFixed(2),
      prompt: (document.getElementById('prompt') || {}).textContent || '',
      shown: document.getElementById('prompt') ? document.getElementById('prompt').classList.contains('show') : null,
      button: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  harvestPress: () => { game.interact(); return { ...game.materials }; },
  // the spell path: a fireball into the stand, stepped to its burst
  harvestSpell: (kind = 'wood', i = 0) => {
    const h = game.harvest;
    if (!h) return null;
    const list = h.nodes.filter((n) => n.kind === kind && !n.broken);
    const node = list[Math.min(i, list.length - 1)];
    if (!node) return null;
    const out = { node: node.id, before: { ...game.materials } };
    h.blast(new window.__magic.THREE.Vector3(node.x, node.y + 0.5, node.z), false);
    out.after = { ...game.materials };
    out.broken = !!node.broken;
    return out;
  },
  // the arrow path: an arrow loosed into the stand
  harvestArrow: (kind = 'wood', i = 0) => {
    const h = game.harvest;
    if (!h) return null;
    const list = h.nodes.filter((n) => n.kind === kind && !n.broken);
    const node = list[Math.min(i, list.length - 1)];
    if (!node) return null;
    const hit = h.arrowHit(new window.__magic.THREE.Vector3(node.x, node.y + 0.4, node.z));
    return { node: node.id, hit: !!hit, broken: !!node.broken, mats: { ...game.materials } };
  },
  // ------------------------------------------------ the homestead (M3 · buildings)
  buildings: () => (game.buildings ? game.buildings.snapshot() : null),
  estateReset: () => {
    if (game.buildings) game.buildings.reset();
    if (game.buildui) { game.buildui.hidePlaceBar(); game.buildui.close(); }
    if (game.applyBuildingMods) game.applyBuildingMods(0);
    return window.__magic.buildings();
  },
  buildMenu: () => {
    if (!game.buildui) return null;
    game.buildui.openMenu();
    return {
      open: game.buildui.isOpen, mode: game.buildui.mode,
      title: (document.getElementById('buildTitle') || {}).textContent || '',
      sub: (document.getElementById('buildSub') || {}).textContent || '',
      note: [...document.querySelectorAll('#buildBody .tNote')].map((n) => n.textContent).join(' | '),
      rows: [...document.querySelectorAll('#buildBody .bRow')].map((b) => ({
        type: b.dataset.type || '', name: (b.querySelector('.nm') || {}).textContent || '',
        act: (b.querySelector('.act') || {}).textContent || '', disabled: !!b.disabled,
        cost: [...b.querySelectorAll('.cost span')].map((s) => s.textContent + (s.classList.contains('no') ? '(X)' : '')).join(' '),
      })),
    };
  },
  buildClose: () => { if (game.buildui) game.buildui.close(); return { open: game.buildui ? game.buildui.isOpen : false }; },
  // click the row of the menu for a type (the real UI path)
  buildPick: (type) => {
    const btn = document.querySelector(`#buildBody .bRow[data-type="${type}"]`);
    if (btn) btn.click();
    else if (game.buildings && game.buildui) { if (game.buildings.startPlacement(type)) game.buildui.showPlaceBar(); }
    return {
      placing: window.__magic.buildings().placing,
      bar: !!(document.getElementById('placeBar') && !document.getElementById('placeBar').classList.contains('hidden')),
      name: (document.getElementById('pbName') || {}).textContent || '',
      note: (document.getElementById('pbNote') || {}).textContent || '',
      noteClass: (document.getElementById('pbNote') || {}).className || '',
      confirmDisabled: !!(document.getElementById('pbConfirm') || {}).disabled,
    };
  },
  // stand south of (x,z) facing north so the ghost lands exactly on (x,z)
  buildAim: (x, z) => {
    const g = game, b = g.buildings;
    if (!b || !b.placing) return null;
    const def = BUILD_TYPES[b.placing.type];
    const dist = def.placeDist;
    window.__magic.teleport(x, z + dist);
    g.player.yaw = Math.PI;
    g.camRig.yaw = 0;
    g.camRig.pitch = 0.14;
    b.update(0.016, { camera: g.camera, playerPos: g.player.pos, night: g.sky.nightMix || 0, active: true });
    return window.__magic.buildings().placing;
  },
  buildRotate: (n = 1) => { if (game.buildings) game.buildings.rotatePreview(n); return game.buildings ? window.__magic.buildings().placing : null; },
  buildConfirm: () => { if (game.buildui) game.buildui.confirmPlace(); else if (game.buildings) game.buildings.confirmPlacement(); return window.__magic.buildings(); },
  buildCancel: () => { if (game.buildui && game.buildings && game.buildings.placing) { game.buildings.cancelPlacement(); game.buildui.hidePlaceBar(); } else if (game.buildings) game.buildings.cancelPlacement(); return true; },
  // advance only the homestead (construction, lights, tower bolts) without drawing
  buildStep: (sec = 1) => {
    if (!game.buildings) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      game.buildings.update(1 / 30, {
        camera: game.camera, playerPos: game.player.pos, night: game.sky.nightMix || 0, active: true,
      });
      game.magic.update(1 / 30);
      game.time += 1 / 30;
    }
    if (game.applyBuildingMods) game.applyBuildingMods(0);
    return window.__magic.buildings();
  },
  // stand in front of the i-th raised building of a type and read the E prompt
  buildGo: (type, i = 0) => {
    const b = game.buildings;
    if (!b) return null;
    const list = b.recs.filter((r) => r.type === type && r.built);
    const rec = list[i];
    if (!rec) return null;
    const def = BUILD_TYPES[type];
    const d = def.radius + 0.45;
    const px = rec.x + Math.sin(rec.rot) * d, pz = rec.z + Math.cos(rec.rot) * d;
    window.__magic.teleport(px, pz);
    game.player.onGround = true;
    const dx = rec.x - px, dz = rec.z - pz;
    game.player.yaw = Math.atan2(dx, dz);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.13;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    return {
      type, id: rec.id, x: +rec.x.toFixed(1), z: +rec.z.toFixed(1),
      dist: +Math.hypot(game.player.pos.x - rec.x, game.player.pos.z - rec.z).toFixed(2),
      prompt: (document.getElementById('prompt') || {}).textContent || '',
      shown: document.getElementById('prompt') ? document.getElementById('prompt').classList.contains('show') : null,
      btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  buildInteract: () => { game.interact(); return window.__magic.buildings(); },
  buildStation: (type, i = 0) => {
    const list = game.buildings ? game.buildings.recs.filter((r) => r.type === type && r.built) : [];
    const rec = list[i];
    if (!rec || !game.buildui) return null;
    game.buildui.openStation(type, rec);
    return window.__magic.stationRows();
  },
  stationRows: () => ({
    open: !!(game.buildui && game.buildui.isOpen), mode: game.buildui ? game.buildui.mode : null,
    title: (document.getElementById('buildTitle') || {}).textContent || '',
    sub: (document.getElementById('buildSub') || {}).textContent || '',
    note: [...document.querySelectorAll('#buildBody .tNote')].map((n) => n.textContent).join(' | '),
    rows: [...document.querySelectorAll('#buildBody .bRow')].map((b) => ({
      id: b.dataset.rec || '', name: (b.querySelector('.nm') || {}).textContent || '',
      act: (b.querySelector('.act') || {}).textContent || '', disabled: !!b.disabled,
      cost: [...b.querySelectorAll('.cost span')].map((s) => s.textContent + (s.classList.contains('no') ? '(X)' : '')).join(' '),
    })),
  }),
  stationMake: (id) => {
    if (!game.buildui || !game.buildui.isOpen) return null;
    const r = game.buildui.make(id);
    return { ...r, rows: window.__magic.stationRows(), mod: game.bldMod ? { ...game.bldMod } : null, hp: game.hp, hpMax: game.hpMax };
  },
  estateCheck: (type, x, z) => (game.buildings ? game.buildings.canPlace(type, x, z) : null),
  estateAura: (x, z) => {
    if (!game.buildings) return null;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    if (game.applyBuildingMods) game.applyBuildingMods(0);
    return { pos: [+x.toFixed(1), +z.toFixed(1)], mod: game.bldMod ? { ...game.bldMod } : null, fireCdScale: +(game.fireCdScale || 1).toFixed(3) };
  },
  // ------------------------------------------------ the estate ledger & guests (M3)
  estateLedgerScrape: () => {
    const card = document.getElementById('buildCard');
    const body = document.getElementById('buildBody');
    const ban = body ? body.querySelector('.eBanner') : null;
    return {
      open: !!(game.buildui && game.buildui.isOpen), mode: game.buildui ? game.buildui.mode : null,
      title: (document.getElementById('buildTitle') || {}).textContent || '',
      sub: (document.getElementById('buildSub') || {}).textContent || '',
      rank: ban ? (ban.querySelector('.eRankName') || {}).textContent || '' : '',
      pips: ban ? (ban.querySelector('.ePips') || {}).textContent || '' : '',
      ink: ban ? (ban.querySelector('.eInk') || {}).textContent || '' : '',
      sections: [...document.querySelectorAll('#buildBody .tSec')].map((s) => s.textContent),
      buildings: [...document.querySelectorAll('#buildBody .eRow')].filter((r) => r.dataset.type).map((r) => ({
        type: r.dataset.type, name: (r.querySelector('.nm') || {}).textContent || '',
        ds: (r.querySelector('.ds') || {}).textContent || '',
      })),
      effects: [...document.querySelectorAll('#buildBody .eEff')].map((x) => x.textContent),
      visitors: [...document.querySelectorAll('#buildBody .eVisRow')].map((r) => ({
        id: r.dataset.visitor, name: (r.querySelector('.nm') || {}).textContent || '',
        ds: (r.querySelector('.ds') || {}).textContent || '', act: (r.querySelector('.act') || {}).textContent || '',
      })),
      notes: [...document.querySelectorAll('#buildBody .tNote')].map((x) => x.textContent),
      mats: [...document.querySelectorAll('#buildBody .tMats')].map((x) => x.textContent),
      card: card ? (() => { const r = card.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; })() : null,
      inView: card ? (() => { const r = card.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })() : null,
    };
  },
  estateLedger: () => {
    if (!game.buildui) return null;
    game.buildui.openEstate();
    return window.__magic.estateLedgerScrape();
  },
  // stand at the anchor stone (angle picks a side clear of any building)
  estateAnchor: (ang) => {
    const b = game.buildings;
    if (!b) return null;
    let best = null;
    for (let k = 0; k < 16; k++) {
      const a = (ang === undefined ? 0.6 : ang) + k * 0.39;
      const x = ESTATE.x + Math.cos(a) * 3.6, z = ESTATE.z + Math.sin(a) * 3.6;
      let ok = true;
      for (const r of b.recs) if (r.built && Math.hypot(r.x - x, r.z - z) < r.r + 1.3) { ok = false; break; }
      if (ok) { best = { x, z }; break; }
    }
    if (!best) return null;
    window.__magic.teleport(best.x, best.z);
    game.player.onGround = true;
    game.player.yaw = Math.atan2(ESTATE.x - best.x, ESTATE.z - best.z);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.12;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    const pr = document.getElementById('prompt');
    return {
      pos: [+best.x.toFixed(1), +best.z.toFixed(1)],
      near: b.anchorNear(game.player.pos, 4.4),
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  visitors: () => (game.visitors ? game.visitors.snapshot() : null),
  visitorCome: (id) => {
    if (!game.visitors) return null;
    const v = game.visitors.spawn(id || game.visitors.nextVisitorId());
    return { spawned: v ? v.id : null, snap: game.visitors.snapshot() };
  },
  visitorStep: (sec = 1) => {
    if (!game.visitors) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      game.visitors.update(1 / 30, { camera: game.camera, playerPos: game.player.pos, night: game.sky.nightMix || 0, active: true });
      game.time += 1 / 30;
    }
    return game.visitors.snapshot();
  },
  visitorGo: (i = 0) => {
    const v = game.visitors && game.visitors.active[i];
    if (!v) return null;
    const px = v.x + Math.sin(v.yaw) * 1.5, pz = v.z + Math.cos(v.yaw) * 1.5;
    window.__magic.teleport(px, pz);
    game.player.onGround = true;
    game.player.yaw = Math.atan2(v.x - px, v.z - pz);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.12;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    const pr = document.getElementById('prompt');
    return {
      id: v.id, x: +v.x.toFixed(1), z: +v.z.toFixed(1), state: v.state,
      dist: +Math.hypot(game.player.pos.x - v.x, game.player.pos.z - v.z).toFixed(2),
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  visitorDlg: () => {
    const box = document.getElementById('dialog');
    return {
      shown: !!box && !box.classList.contains('hidden'),
      speaker: (document.getElementById('dlgWho') || {}).textContent || '',
      say: (document.getElementById('dlgSay') || {}).textContent || '',
      options: [...document.querySelectorAll('#dlgOpts button')].map((b) => ({ id: b.dataset.id || '', label: b.textContent || '' })),
      snap: game.visitors ? game.visitors.snapshot() : null,
      coins: game.coins, mats: game.materials ? { ...game.materials } : null,
    };
  },
  visitorTalk: () => { game.interact(); return window.__magic.visitorDlg(); },
  visitorPick: (id) => {
    const btn = document.querySelector(`#dlgOpts button[data-id="${id}"]`);
    if (!btn) return null;
    btn.click();
    return window.__magic.visitorDlg();
  },
  visitorClose: () => { game.ui.closeDialog(); if (game.visitors) game.visitors.endTalk(); return window.__magic.visitorDlg(); },
  // ------------------------------------------------ M4 · the companions
  companions: () => (game.companions ? game.companions.snapshot() : null),
  compReset: () => (game.companions ? game.companions.reset() : null),
  compTrust: (id, n) => (game.companions ? game.companions.addTrust(id, n, 'test') : null),
  compJoin: (id) => (game.companions ? game.companions.join(id) : null),
  compDismiss: (id) => (game.companions ? game.companions.dismiss(id) : null),
  compSetCommand: (cmd) => (game.companions ? game.companions.setCommand(cmd) : false),
  compSetStance: (id, st) => (game.companions ? game.companions.setStance(id, st) : false),
  compDlg: () => {
    const box = document.getElementById('dialog');
    return {
      shown: !!box && !box.classList.contains('hidden'),
      speaker: (document.getElementById('dlgWho') || {}).textContent || '',
      say: (document.getElementById('dlgSay') || {}).textContent || '',
      options: [...document.querySelectorAll('#dlgOpts button')].map((b) => ({ id: b.dataset.id || '', label: b.textContent || '' })),
      coins: game.coins, mats: game.materials ? { ...game.materials } : null,
      snap: game.companions ? game.companions.snapshot() : null,
    };
  },
  compTalk: (id) => { if (game.startCompanionTalk) game.startCompanionTalk(id); return window.__magic.compDlg(); },
  compPick: (id) => {
    const btn = document.querySelector(`#dlgOpts button[data-id="${id}"]`);
    if (!btn) return null;
    btn.click();
    return window.__magic.compDlg();
  },
  compClose: () => { game.ui.closeDialog(); if (game.companions) game.companions.endTalk(); return window.__magic.compDlg(); },
  compGo: (id) => {
    const c = game.companions;
    if (!c || !c.ents[id]) return null;
    const ent = c.ents[id];
    const px = ent.x + 1.7, pz = ent.z + 1.2;
    window.__magic.teleport(px, pz);
    game.player.yaw = Math.atan2(ent.x - px, ent.z - pz);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.12;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    const pr = document.getElementById('prompt');
    return {
      id, x: +ent.x.toFixed(1), z: +ent.z.toFixed(1),
      dist: +Math.hypot(game.player.pos.x - ent.x, game.player.pos.z - ent.z).toFixed(2),
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  compOpen: () => { game.ui.questTab = 'companions'; if (game.companions) game.companions.syncHud(); game.ui.openQuests(); return window.__magic.compPanel(); },
  compPanel: () => {
    const det = document.getElementById('questDetail');
    return {
      tab: game.ui.questTab, open: !!game.ui.questsOpen,
      title: (det && det.querySelector('h3') ? det.querySelector('h3').textContent : '') || '',
      count: (det && det.querySelector('.relicCount') ? det.querySelector('.relicCount').textContent : '') || '',
      cards: [...document.querySelectorAll('#questDetail .compCard')].map((c) => ({
        id: c.dataset.id,
        name: (c.querySelector('.compName') || {}).textContent || '',
        state: (c.querySelector('.compState') || {}).textContent || '',
        trust: (c.querySelector('.compTrustRow .val') || {}).textContent || '',
        tier: (c.querySelector('.compTier') || {}).textContent || '',
        btn: (c.querySelector('.compBtn') || {}).textContent || '',
        btnDisabled: !!(c.querySelector('.compBtn') || {}).disabled,
        perm: (c.querySelector('.compBtn') || {}).dataset ? (c.querySelector('.compBtn') || {}).dataset.comp || '' : '',
      })),
      note: (det && det.querySelector('.compNote') ? det.querySelector('.compNote').textContent : '') || '',
    };
  },
  compClick: (id) => {
    const b = document.querySelector(`#questDetail .compCard[data-id="${id}"] .compBtn`);
    if (!b || b.disabled) return null;
    b.click();
    return window.__magic.compPanel();
  },
  compStep: (sec = 1) => {
    const c = game.companions;
    if (!c) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      if (game.bandits) game.bandits.update(1 / 30, game.player, { paused: false, playerAlive: !game.playerDown });
      c.update(1 / 30, { camera: game.camera, playerPos: game.player.pos, night: 0, active: true, paused: false });
      game.time += 1 / 30;
    }
    return c.snapshot();
  },
  compFollowSim: (o = {}) => {
    const g = game, p = g.player, c = g.companions, dt = 1 / 60;
    if (!c) return null;
    const T = window.__magic.THREE;
    const inp = { move: { x: o.x || 0, z: o.z || 0 }, sprint: !!o.sprint, jumpHeld: false, jumpPressed: false, lookDelta: new T.Vector2(), looking: false, slidePressed: false };
    if (o.at) { p.pos.set(o.at[0], g.field.sample(o.at[0], o.at[1]) + 0.1, o.at[1]); p.vel.set(0, 0, 0); p.onGround = true; }
    if (o.yaw !== undefined) g.camRig.yaw = o.yaw;
    for (const id of c.data.party) if (c.ents[id]) c.placeBesidePlayer(id);
    const frames = o.frames || 180;
    let maxDist = 0, sum = 0, cnt = 0;
    for (let i = 0; i < frames; i++) {
      const r = regionAt(p.pos.x, p.pos.z);
      g.camRig.trait = r; g.region = r.key;
      g.camRig.update(dt, p, { lookDelta: new T.Vector2(), lookSensitivity: 1 });
      p.update(dt, inp, g.camRig);
      c.update(dt, { camera: g.camera, playerPos: p.pos, night: 0, active: true, paused: false });
      g.time += dt;
      for (const id of c.data.party) {
        const e = c.ents[id]; if (!e) continue;
        const d = Math.hypot(e.x - p.pos.x, e.z - p.pos.z);
        maxDist = Math.max(maxDist, d); sum += d; cnt++;
      }
    }
    const startX = o.at ? o.at[0] : p.pos.x, startZ = o.at ? o.at[1] : p.pos.z;
    return {
      pos: p.pos.toArray().map((v) => +v.toFixed(2)),
      moved: +Math.hypot(p.pos.x - startX, p.pos.z - startZ).toFixed(2),
      maxDist: +maxDist.toFixed(2), avgDist: +(sum / Math.max(1, cnt)).toFixed(2),
      party: c.data.party.map((id) => {
        const e = c.ents[id];
        return { id, x: +e.x.toFixed(2), z: +e.z.toFixed(2), dist: +Math.hypot(e.x - p.pos.x, e.z - p.pos.z).toFixed(2), ai: e.ai.state };
      }),
    };
  },
  compShield: () => (game.companions ? { until: game.companions.shield.until, absorb: game.companions.shield.absorb, now: game.time } : null),
  // ------------------------------------------------ M4 · 지령 (the orders)
  cmdState: () => (game.companions ? game.companions.commandState() : null),
  cmdSet: (id) => (game.commandOrder ? game.commandOrder(id) : null),
  cmdForce: (id) => (game.companions ? game.companions.setCommand(id, { force: true }) : null),
  cmdCan: () => (game.canCommand ? game.canCommand() : false),
  cmdVisible: () => {
    const bar = document.getElementById('cmdBar');
    const btn = document.getElementById('cmdBtn');
    return {
      can: game.canCommand ? game.canCommand() : false,
      flag: !!(game.ui && game.ui.cmdVisible),
      party: game.companions ? game.companions.data.party.length : 0,
      bar: bar ? !bar.classList.contains('hidden') : false,
      btn: btn ? !btn.classList.contains('hidden') : false,
      btnText: btn ? btn.textContent.trim() : '',
    };
  },
  cmdBar: () => [...document.querySelectorAll('#cmdBar .cc')].map((r) => ({
    id: r.dataset.cmd,
    name: (r.querySelector('.nm') || {}).textContent || '',
    cd: (r.querySelector('.cd') || {}).textContent || '',
    on: r.classList.contains('on'), cool: r.classList.contains('cool'),
    width: (r.querySelector('.tm') || {}).style ? r.querySelector('.tm').style.width : '',
    title: r.title || '',
  })),
  cmdTap: (id) => {
    const b = document.querySelector(`#cmdBar .cc[data-cmd="${id}"]`);
    if (!b) return null;
    b.click();
    return game.companions ? game.companions.commandState() : null;
  },
  cmdWheel: (on) => {
    if (!game.ui) return null;
    if (on) game.ui.openWheel(); else game.ui.closeWheel();
    return {
      open: !!game.ui.isWheelOpen(),
      sel: (game.ui.wheelIds() || [])[game.ui.wheelSel],
      name: (document.getElementById('cwName') || {}).textContent || '',
      meta: (document.getElementById('cwMeta') || {}).textContent || '',
      desc: (document.getElementById('cwDesc') || {}).textContent || '',
      keys: (document.getElementById('cwKeys') || {}).textContent || '',
      segs: [...document.querySelectorAll('#cwSegs .cwSeg')].map((s) => ({
        id: s.dataset.cmd, name: (s.querySelector('.nm') || {}).textContent || '',
        cd: (s.querySelector('.cd') || {}).textContent || '',
        sel: s.classList.contains('sel'), on: s.classList.contains('on'), cool: s.classList.contains('cool'),
      })),
      center: (document.getElementById('cwCenter') || {}).textContent || '',
    };
  },
  cmdWheelKey: (code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
    return {
      open: !!(game.ui && game.ui.isWheelOpen()),
      sel: game.ui ? (game.ui.wheelIds() || [])[game.ui.wheelSel] : null,
      name: (document.getElementById('cwName') || {}).textContent || '',
      command: game.companions ? game.companions.command : null,
    };
  },
  cmdStrip: (on) => {
    if (!game.ui) return null;
    if (on) game.ui.openStrip(); else game.ui.closeStrip();
    const box = document.getElementById('cmdStrip');
    const r = box ? box.getBoundingClientRect() : null;
    return {
      open: !!game.ui.stripOpen, hidden: box ? box.classList.contains('hidden') : null,
      body: document.body.classList.contains('commanding'),
      rect: r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
      tiles: [...document.querySelectorAll('#cmdStrip .cs')].map((x) => ({
        id: x.dataset.cmd, name: (x.querySelector('.nm') || {}).textContent || '',
        on: x.classList.contains('on'), cool: x.classList.contains('cool'),
      })),
    };
  },
  cmdStripTap: (id) => {
    const b = document.querySelector(`#cmdStrip .cs[data-cmd="${id}"]`);
    if (!b) return null;
    b.click();
    return { open: !!(game.ui && game.ui.stripOpen), command: game.companions ? game.companions.command : null };
  },
  cmdStance: (id, st) => (game.companions ? game.companions.setStance(id, st, { silent: true }) : null),
  cmdStats: () => (game.companions ? JSON.parse(JSON.stringify(game.companions.commandStats)) : null),
  cmdFocus: () => {
    const c = game.companions;
    if (!c) return null;
    const b = c.focusTarget;
    return {
      mark: !!(c.focusMark && c.focusMark.visible),
      target: b ? { name: t(b.nameKey), x: +b.pos.x.toFixed(1), z: +b.pos.z.toFixed(1), hp: +b.hp.toFixed(0), dead: !!b.dead } : null,
    };
  },
  cmdGuard: (dmg = 20, restore = true) => {
    const before = game.hp;
    game.hurtPlayer(dmg, null, null);
    const after = game.hp;
    const taken = +(before - after).toFixed(2);
    if (restore) { game.hp = before; if (game.ui) game.ui.setHp(game.hp, game.hpMax); }
    return { before: +before.toFixed(1), taken, guard: +(taken / dmg).toFixed(3) };
  },
  cmdCd: () => ({ fireCdBase: +(game.fireCdBase || 0).toFixed(3), meteorCdBase: +(game.meteorCdBase || 0).toFixed(3) }),
  cmdStep: (sec = 1) => {
    const c = game.companions;
    if (!c) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      if (game.bandits) game.bandits.update(1 / 30, game.player, { paused: false, playerAlive: !game.playerDown });
      c.update(1 / 30, { camera: game.camera, playerPos: game.player.pos, night: 0, active: true, paused: false });
      game.time += 1 / 30;
    }
    return { state: c.commandState(), party: c.data.party.map((id) => {
      const e = c.ents[id];
      return { id, x: +e.x.toFixed(2), z: +e.z.toFixed(2), dist: +Math.hypot(e.x - game.player.pos.x, e.z - game.player.pos.z).toFixed(2), ai: e.ai.state, stance: e.stance, stagger: +(e.stagger || 0).toFixed(2) };
    }) };
  },
  mapEstate: () => (game.map ? game.map.estate : null),
  mapPickEstate: () => {
    const m = game.map;
    if (!m) return null;
    m.renderInfo({ kind: 'estate', id: 'estate', x: m.estate ? m.estate.x : 58, z: m.estate ? m.estate.z : 120 });
    const box = document.getElementById('mapInfo');
    return box && !box.classList.contains('hidden') ? {
      title: (box.querySelector('.it') || {}).textContent || '',
      sub: (box.querySelector('.is') || {}).textContent || '',
      meta: (box.querySelector('.im') || {}).textContent || '',
      text: box.textContent.trim(),
    } : null;
  },
  openBag: () => { game.ui.questTab = 'materials'; game.ui.openQuests(); return true; },
  bagRows: () => [...document.querySelectorAll('#questDetail .matCard')].map((c) => ({
    name: (c.querySelector('.nm') || {}).textContent || '',
    count: (c.querySelector('.ct') || {}).textContent || '',
    src: (c.querySelector('.src') || {}).textContent || '',
  })),
  craft: (kind) => (game.craftLegend ? game.craftLegend(kind) : null),
  craftCheck: (kind) => (game.relics ? game.relics.canCraft(kind, game.materials) : null),
  openRelics: () => { game.ui.questTab = 'relics'; game.ui.openQuests(); return true; },
  hpMax: () => ({ hp: game.hp, max: game.hpMax }),
  questClose: () => game.ui.closeQuests(),
  // ------------------------------------------------ the keeper's talk
  talk: () => game.talkToNPC(),
  dlg: () => {
    const d = game.npc && game.npc.dialogue;
    const box = document.getElementById('dialog');
    const v = d ? d.refresh() : null;
    return {
      available: !!d,
      running: !!(d && d.running),
      shown: !!(box && !box.classList.contains('hidden')),
      node: v ? v.node : null,
      text: v ? v.text : '',
      speaker: v ? v.speaker : '',
      options: v ? v.options.map((o) => ({ id: o.id, label: o.label })) : [],
      talks: d ? d.talks : 0,
      mem: d ? {
        talks: d.mem.talks, bond: d.mem.bond, flags: { ...d.mem.flags },
        asked: { ...d.mem.asked }, last: d.mem.last, log: d.mem.log.slice(-6).map((e) => e.n + ':' + e.o),
      } : null,
    };
  },
  dlgPick: (id) => {
    const btn = document.querySelector(`#dlgOpts button[data-id="${id}"]`);
    if (!btn) return null;
    btn.click();
    return window.__magic.dlg();
  },
  dlgClose: () => {
    game.ui.closeDialog();
    if (game.npc) game.npc.endTalk();
    return window.__magic.dlg();
  },
  dlgReset: () => {
    try { localStorage.removeItem('aetheria.asel'); } catch (e) { /* ignore */ }
    if (game.npc) { game.npc.dialogue.memory.reset(); game.npc.dialogue.end(); game.npc.talking = false; }
    game.ui.closeDialog();
    return window.__magic.dlg();
  },
  // ------------------------------------------------ prologue harness
  prologue: () => (game.prologue ? game.prologue.snapshot() : null),
  // the open world's own checks: no palace, no village, no prologue inside index.html
  worldObjects: () => {
    const names = [];
    if (game.scene) game.scene.traverse((o) => { if (o.name) names.push(o.name); });
    return {
      page: PROLOGUE_PAGE ? 'prologue' : 'index',
      palace: !!game.palace, village: !!game.village, prologue: !!game.prologue,
      hasPalace: names.includes('palace'), hasVillage: names.includes('village'), hasPrologue: names.includes('prologue'),
      landmarks: (game.landmarks || []).map((l) => l.id),
    };
  },
  prologueStart: () => { if (game.prologue) game.prologue.startStage1(); return game.prologue && game.prologue.snapshot(); },
  prologueReplay: () => { if (game.prologue) game.prologue.restart(); return game.prologue && game.prologue.snapshot(); },
  prologueHero: (name, el) => {
    if (!game.ui.el.heroName) return null;
    game.ui.el.heroName.value = name || '';
    game.ui.pickElement(el || 'fire');
    game.ui.confirmHero();
    return game.prologue && game.prologue.snapshot();
  },
  prologueGate: (i) => {
    const g = game.prologue && game.prologue.gates[i];
    if (!g) return null;
    game.player.pos.set(g.x, game.field.sample(g.x, g.z) + 0.1, g.z);
    game.player.vel.set(0, 0, 0);
    game.player.onGround = true;
    return { x: +g.x.toFixed(1), z: +g.z.toFixed(1), kind: g.kind };
  },
  prologueTo: (stage, opts = {}) => {
    if (!game.prologue) return null;
    if (stage === 2) game.prologue.startStage2();
    else if (stage === 3) game.prologue.startStage3();
    else if (stage === 4) game.prologue.startStage4();
    else if (stage === 1) game.prologue.startStage1();
    return game.prologue.snapshot();
  },
  prologuePlace: (x, z) => { if (game.prologue) game.prologue.place(x, z, Math.PI); },
  // stand a few metres short of a tutorial gate, facing it along the road
  prologueApproach: (i = 0, dist = 8) => {
    const pl = game.prologue;
    if (!pl || !pl.gates[i]) return null;
    const gt = pl.gates[i];
    const x = gt.x - Math.sin(gt.yaw) * dist;
    const z = gt.z - Math.cos(gt.yaw) * dist;
    pl.place(x, z, gt.yaw);
    return { x: +x.toFixed(1), z: +z.toFixed(1), kind: gt.kind, yaw: +gt.yaw.toFixed(2), gate: pl.gateIndex };
  },
  prologueRaid: () => (game.prologue ? game.prologue.raidState() : null),
  // face the mage at a prologue apostle (0..n)
  prologueAim: (i = 0) => {
    const pl = game.prologue;
    if (!pl || !pl.raiders) return null;
    const alive = pl.raiders.filter((r) => !r.dead);
    const r = alive[i];
    if (!r) return null;
    const dx = r.pos.x - game.player.pos.x, dz = r.pos.z - game.player.pos.z;
    game.camRig.yaw = Math.atan2(-dx, -dz);
    game.camRig.pitch = -0.03;
    return { x: +r.pos.x.toFixed(1), z: +r.pos.z.toFixed(1), dmg: r.hp, warded: r.warded, d: +Math.hypot(dx, dz).toFixed(1) };
  },
  // deterministic prologue step: physics, casting and the stage logic, no render
  prologueSim: (o = {}) => {
    const g = game, T = window.__magic.THREE, dt = 1 / 60;
    const frames = o.frames || 120;
    const jumpAt = o.jumpAt !== undefined ? o.jumpAt : -1;
    const slideAt = o.slideAt !== undefined ? o.slideAt : -1;
    for (let i = 0; i < frames; i++) {
      if (!g.input) break;
      g.input.move.x = o.x || 0;
      g.input.move.z = o.z || 0;
      g.input.sprint = !!o.sprint;
      g.input.jumpPressed = i === jumpAt;
      g.input.slidePressed = i === slideAt;
      g.input.lookDelta.set(0, 0);
      g.camRig.update(dt, g.player, g.input);
      g.player.update(dt, g.input, g.camRig);
      g.handleMagic(false, dt);
      g.input.firePressed = false;
      g.input.meteorPressed = false;
      g.magic.update(dt);
      if (g.prologue) g.prologue.update(dt);
      const nMix = g.sky ? (g.sky.nightMix || 0) : 0;
      if (g.palace) g.palace.update(dt, { time: g.time, night: nMix });
      if (g.village) g.village.update(dt, { time: g.time, night: nMix, game: g });
      g.time += dt;
    }
    const pl = g.prologue;
    return {
      pos: g.player.pos.toArray().map((v) => +v.toFixed(1)),
      speed: +g.player.speed.toFixed(2),
      onGround: g.player.onGround,
      sliding: !!g.player.sliding,
      hp: g.hp,
      stage: pl ? pl.stage : null,
      gate: pl ? pl.gateIndex : null,
      busy: pl ? pl.busy : null,
      raid: pl ? pl.raidState() : null,
      cinema: !!(g.cinematic && g.cinematic.active),
    };
  },
  // walk the road until the next gate answers (or the frames run out)
  prologueWalk: (frames = 240, opts = {}) => window.__magic.prologueSim({ frames, z: opts.z === undefined ? 1 : opts.z, x: opts.x || 0, sprint: !!opts.sprint, jumpAt: opts.jumpAt, slideAt: opts.slideAt }),
  hero: () => {
    const saved = loadPrologueSave();
    return {
      hero: game.ui.hero || null,
      name: (game.prologue && game.prologue.data.name) || saved.name,
      element: (game.prologue && game.prologue.data.element) || heroElement(saved),
      done: game.prologue ? !!game.prologue.done : !!saved.done,
    };
  },
  skipScene: () => { if (game.cinematic && game.cinematic.active) game.cinematic.skip(); return game.cinematic && game.cinematic.active; },
  // drive the letterbox's own clock to a moment (captions, cues, camera)
  cineTo: (sec) => {
    const c = game.cinematic;
    if (!c || !c.active) return { active: false, elapsed: 0 };
    const step = 1 / 30;
    let guard = 0;
    while (c.active && c.elapsed < sec && guard < 3000) {
      c.update(step);
      // the scenes' own props (the burning village, the palace gate) keep the same clock
      const nMix = game.sky ? (game.sky.nightMix || 0) : 0;
      if (game.village) game.village.update(step, { time: game.time + c.elapsed, night: nMix, game });
      if (game.palace) game.palace.update(step, { time: game.time + c.elapsed, night: nMix });
      guard++;
    }
    return {
      active: c.active, elapsed: +c.elapsed.toFixed(2), freeze: !!game.freezeCam,
      caption: (document.querySelector('#cineCaption .ct') || {}).textContent || '',
      sub: (document.querySelector('#cineCaption .cs') || {}).textContent || '',
      pixelMode: !!c.pixelMode, pixel: c.pixel ? c.pixel.snapshot() : null,
    };
  },
  page: () => (PROLOGUE_PAGE ? 'prologue' : 'index'),
  // v39 test hooks: the pixel stage, the escape forest and the ultra stand
  pixelInfo: () => (game.cinematic && game.cinematic.pixel ? game.cinematic.pixel.snapshot() : null),
  escapeInfo: () => {
    const pl = game.prologue;
    if (!pl) return null;
    const e = pl.escape;
    if (!e) return { built: false };
    const p = game.player.pos;
    return {
      built: true, active: pl.escapeActive, trees: e.trees, blockers: e.blockers.length,
      blockersOnPlayer: (game.player.blockers || []).length, pathLen: +e.len.toFixed(1),
      glow: { x: e.glow.x, z: e.glow.z, y: +e.glow.y.toFixed(2) },
      start: { x: +e.start.x.toFixed(1), z: +e.start.z.toFixed(1) },
      dist: +Math.hypot(p.x - e.glow.x, p.z - e.glow.z).toFixed(2),
      pathDist: +e.distToPath(p.x, p.z).d.toFixed(2),
      maxPathDist: +Math.max(...e.pts.map((q) => e.distToPath(q.x, q.z).d)).toFixed(2),
      step: e.pts.filter((_, i) => i % 8 === 0).map((q) => ({ x: +q.x.toFixed(1), z: +q.z.toFixed(1) })),
      stage: pl.stage, busy: pl.busy, done: pl.done, leaving: pl.leaving,
    };
  },
  // the sky/lights as they actually are right now (night check)
  lightInfo: () => ({
    tod: +(+game.timeOfDay).toFixed(2), nightMix: +(game.sky ? game.sky.nightMix || 0 : 0).toFixed(2),
    sunIntensity: +(game.sky ? game.sky.sun.intensity : 0).toFixed(2),
    hemiIntensity: +(game.sky ? game.sky.hemi.intensity : 0).toFixed(2),
    fillIntensity: +(game.sky ? game.sky.fill.intensity : 0).toFixed(2),
    fog: game.sky ? game.sky.fogColor.toArray().map((v) => +v.toFixed(3)) : null,
    nightDark: game.sky ? +(+game.sky.uniforms.uNightDark.value).toFixed(2) : 0,
    fogColorCss: game.sky ? ('#' + game.sky.fogColor.getHexString()) : null,
    tier: game.tierName, post: !!(game.tier && game.tier.post), shadow: !!(game.tier && game.tier.shadow),
    renderScale: game.tier ? game.tier.renderScale : 1, dpr: game.dpr, rendererPR: game.renderer ? game.renderer.getPixelRatio() : 1,
    drawCalls: game.lastInfo ? game.lastInfo.calls : null, tris: game.lastInfo ? game.lastInfo.tris : null,
  }),
  palaceInfo: () => (game.palace ? { gate: game.palace.gate, throne: game.palace.throne, open: game.palace.gateOpen } : null),
  villageInfo: () => (game.village ? {
    burning: game.village.burning,
    collapsed: game.village.collapsedCount,
    collapsing: game.village.collapsingCount,
    debris: game.village.debrisCount,
    houses: game.village.houses.map((h) => ({
      x: +h.x.toFixed(1), z: +h.z.toFixed(1), burning: h.burning,
      burn: +h.burn.toFixed(2), collapse: +h.collapse.toFixed(2), collapsed: h.collapsed,
    })),
  } : null),
  t: (key, vars) => t(key, vars),
  // ------------------------------------------------ score harness
  music: () => (game.music ? game.music.snapshot() : null),
  audio: () => audioState(),
  volumes: () => volumes(),
  musicTheme: (id, fade) => (game.music ? game.music.setTheme(id, fade === undefined ? 1.7 : fade) : null),
  musicUnlock: () => { if (!game.music) return null; game.music.gestured = true; return !!game.music.unlock(); },
  musicLevel: () => audioState().level,
  musicDuck: () => { game.music.applyDuck(); return game.music.snapshot(); },
  musicStep: (sec) => (game.music ? game.music.step(sec) : null),
  locale: (l) => { game.ui.el.langSeg.querySelector(`[data-l="${l}"]`)?.click(); },
  // teleport onto a wind rune so the trial can be played by hand in a test
  runeAt: (i) => {
    if (!game.altar) return;
    const r = game.altar.runes[i];
    game.player.pos.set(r.pos.x, game.field.sample(r.pos.x, r.pos.z) + 0.1, r.pos.z);
    game.player.vel.set(0, 0, 0);
    game.player.onGround = true;
  },
  // deterministic glide harness: no rendering, fixed 60 Hz steps
  glideTest: (opts = {}) => {
    const g = game, p = g.player, field = g.field, T = window.__magic.THREE;
    const x = opts.x !== undefined ? opts.x : 60;
    const z = opts.z !== undefined ? opts.z : 200;
    p.pos.set(x, field.sample(x, z) + (opts.height !== undefined ? opts.height : 120), z);
    p.vel.set(0, 0, 0);
    p.onGround = false;
    p.glideDeployed = false;
    p.wings.setDeployed(false);
    p.wings.open = 0;
    p.lockCooldown = 0;
    if (opts.unlock !== undefined) p.glideUnlocked = !!opts.unlock;
    if (opts.pitch !== undefined) g.camRig.pitch = opts.pitch;
    const presses = new Set(opts.pressAt || [6]);
    const inp = {
      move: { x: 0, z: opts.forward === false ? 0 : -1 }, sprint: !!opts.boost,
      jumpPressed: false, jumpHeld: false, lookDelta: new T.Vector2(), looking: false,
    };
    const dt = 1 / 60;
    const frames = opts.frames || 120;
    const startY = p.pos.y;
    let deployedAt = null, retractedAt = null, minVy = 0, maxSpeed = 0;
    for (let i = 0; i < frames; i++) {
      inp.jumpPressed = presses.has(i);
      p.update(dt, inp, g.camRig);
      if (p.glideDeployed && deployedAt === null) deployedAt = i;
      if (!p.glideDeployed && deployedAt !== null && retractedAt === null) retractedAt = i;
      minVy = Math.min(minVy, p.vel.y);
      maxSpeed = Math.max(maxSpeed, Math.hypot(p.vel.x, p.vel.z));
    }
    return {
      unlocked: p.glideUnlocked, deployed: p.glideDeployed,
      deployedAt, retractedAt,
      fell: +(startY - p.pos.y).toFixed(2), vy: +p.vel.y.toFixed(2), maxFall: +minVy.toFixed(2),
      speed: +maxSpeed.toFixed(2), wingOpen: +p.wings.open.toFixed(2),
      onGround: p.onGround, hint: (document.getElementById('hint') || {}).textContent || '',
    };
  },
  map: (on) => { if (on === undefined) game.toggleMap(); else if (on) { if (!game.map.isOpen) game.toggleMap(); } else if (game.map.isOpen) game.map.close(); },
  // what the map sheet is showing right now (cutscene and map verification)
  mapState: () => {
    const m = game.map;
    if (!m) return null;
    const info = document.getElementById('mapInfo');
    return {
      open: m.isOpen, inset: !!m.inset, zoom: +m.zoom.toFixed(2),
      pan: [+m.panX.toFixed(1), +m.panY.toFixed(1)],
      found: [...m.found], explored: m.explored.size,
      canvas: [m.el.canvas.width, m.el.canvas.height], dpr: m.dpr,
      marks: m.marks.length, pick: m.pick ? m.pick.kind + ':' + (m.pick.id || m.pick.title) : null,
      info: info && !info.classList.contains('hidden') ? info.textContent.trim() : null,
      title: m.el.title.textContent, hint: m.el.hint.textContent,
      screenHidden: m.el.screen.classList.contains('hidden'),
    };
  },
  // the block and the letterbox as the player sees them
  cinemaState: () => ({
    active: !!(game.cinematic && game.cinematic.active), lock: !!game.cinematicLock,
    pixelMode: !!(game.cinematic && game.cinematic.pixelMode),
    pixel: game.cinematic && game.cinematic.pixel ? game.cinematic.pixel.snapshot() : null,
    body: document.body.classList.contains('cine'),
    hud: getComputedStyle(document.getElementById('hud')).opacity,
    topBar: getComputedStyle(document.getElementById('letterTop')).transform,
    bottomBar: getComputedStyle(document.getElementById('letterBottom')).transform,
    hint: (document.getElementById('cineHint') || {}).textContent || '',
    caption: (document.querySelector('#cineCaption .ct') || {}).textContent || '',
    sub: (document.querySelector('#cineCaption .cs') || {}).textContent || '',
    freeze: !!game.freezeCam, cam: game.camera.position.toArray().map((v) => +v.toFixed(1)),
    view: game.viewMode, mapOpen: !!game.map.isOpen, pos: game.player.pos.toArray().map((v) => +v.toFixed(1)),
    cast: game.player.castAnim ? game.player.castAnim.kind : null,
    casts: (game.castQueue || []).length, found: [...game.map.found],
  }),
  // where a place sits on the sheet, in viewport pixels (for taps in a test)
  mapPoint: (id) => {
    const m = game.map, c = m.el.canvas, r = c.getBoundingClientRect(), v = m.viewBox();
    const lm = m.landmarks.find((l) => l.id === id);
    if (!lm || !r.width) return null;
    const [px, py] = m.screenOf(lm.x, lm.z, v);
    return { x: r.left + px * (r.width / c.width), y: r.top + py * (r.height / c.height), zoom: m.zoom };
  },
  // the same for a shop or inn mark inside a town
  mapMark: (id) => {
    const m = game.map, c = m.el.canvas, r = c.getBoundingClientRect(), v = m.viewBox();
    const mk = (m.markers || []).find((x) => x.id === id);
    if (!mk || !r.width) return null;
    const [px, py] = m.screenOf(mk.x, mk.z, v);
    return { x: r.left + px * (r.width / c.width), y: r.top + py * (r.height / c.height), zoom: m.zoom, key: mk.key };
  },
  // what the sheet says for one of those marks
  mapInfoFor: (kind, id) => {
    const m = game.map;
    if (kind === 'marker') {
      const mk = (m.markers || []).find((x) => x.id === id);
      if (!mk) return null;
      m.renderInfo({ kind: 'marker', id: mk.id, key: mk.key, x: mk.x, z: mk.z });
    } else {
      m.renderInfo({ kind: 'place', id, x: 0, z: 0 });
    }
    const box = document.getElementById('mapInfo');
    return box && !box.classList.contains('hidden') ? box.textContent.trim() : null;
  },
  // advance the map's own ink clock and redraw, without a 3D frame
  mapTick: (dt = 0.5) => { game.map.update(dt, game.player); return game.map.ink ? +game.map.ink.t.toFixed(2) : null; },
  mapExplore: (x, z, r = 260) => { game.map.explore(x, z, r); game.map.draw(game.player); return game.map.explored.size; },
  // the sheet as the canvas actually painted it (headless captures of a large 2D
  // canvas can be stale, so the pixels can be taken straight from the canvas)
  mapPng: () => game.map.el.canvas.toDataURL('image/png'),
  cinePause: (on = true) => { game.cinematic.paused = !!on; return game.cinematic.paused; },
  // advance the cutscene's own clock (bars, caption, inset map, ink) for a test
  cineTick: (dt = 0.5) => {
    game.cinematic.update(dt);
    const c = game.cinematic;
    return { elapsed: +c.elapsed.toFixed(2), phase: c.phase, active: c.active, mapOpen: !!game.map.isOpen, freeze: !!game.freezeCam };
  },
  locale: (l) => { setLocale(l); return getLocale(); },
  // ------------------------------------------------ the towns
  towns: () => (game.towns ? {
    ...game.towns.snapshot(),
    coins: game.coins, hp: game.hp, hpMax: game.hpMax, region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
    found: game.map ? [...game.map.found] : [],
    screen: game.townui && game.townui.el.screen ? !game.townui.el.screen.classList.contains('hidden') : false,
    shopOpen: !!(game.townui && game.townui.isOpen),
    shopMode: game.townui ? game.townui.mode : null,
    shopTitle: (document.getElementById('townTitle') || {}).textContent || '',
    shopNote: (document.querySelector('#townBody .tNote') || {}).textContent || '',
    rows: [...document.querySelectorAll('#townBody .tRow')].map((b) => ({
      label: (b.querySelector('b') || {}).textContent || '',
      action: (b.querySelector('i') || {}).textContent || '',
      disabled: !!b.disabled,
    })),
    dialog: (() => {
      const v = game.towns.talk.view();
      const box = document.getElementById('dialog');
      return {
        active: !!v,
        shown: !!(box && !box.classList.contains('hidden')),
        node: v ? v.node : null, speaker: v ? v.speaker : '', title: v ? v.title : '',
        text: v ? v.text : '', face: v ? v.face : null,
        options: v ? v.options.map((o) => o.label) : [],
        speakerText: (document.getElementById('dlgWho') || {}).textContent || '',
      };
    })(),
  } : null),
  townGo: (id, dist = 26) => {
    if (!game.towns) return null;
    const t2 = game.towns.towns.find((x) => x.id === id);
    if (!t2) return null;
    const x = t2.x + Math.sin(t2.yaw) * dist, z = t2.z + Math.cos(t2.yaw) * dist;
    window.__magic.teleport(x, z);
    game.player.yaw = Math.atan2(t2.x - x, t2.z - z);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.16;
    game.updateRegion(1);
    return { x: +x.toFixed(1), z: +z.toFixed(1), town: id, y: +game.field.sample(x, z).toFixed(2) };
  },
  townNpc: (id) => {
    if (!game.towns) return null;
    const n = game.towns.npcs.find((x) => x.id === id) || game.towns.npcs.find((x) => x.key === id);
    if (!n) return null;
    // stand a little in front of the keeper, facing them
    const ax = n.x + Math.sin(n.facing) * 1.9, az = n.z + Math.cos(n.facing) * 1.9;
    window.__magic.teleport(ax, az);
    const dx = n.x - ax, dz = n.z - az;
    game.player.yaw = Math.atan2(dx, dz);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.10;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    return {
      id: n.id, key: n.key, role: n.role, x: +n.x.toFixed(1), z: +n.z.toFixed(1),
      dist: +Math.hypot(game.player.pos.x - n.x, game.player.pos.z - n.z).toFixed(2),
      prompt: (document.getElementById('prompt') || {}).textContent || '',
      btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
    };
  },
  townPrompt: () => ({
    text: (document.getElementById('prompt') || {}).textContent || '',
    shown: (document.getElementById('prompt') || {}).classList ? document.getElementById('prompt').classList.contains('show') : null,
    btnTalk: (document.getElementById('btnTalk') || {}).textContent || '',
  }),
  townPress: () => { game.interact(); return window.__magic.towns(); },
  townClose: () => { if (game.townui) game.townui.close(); return window.__magic.towns(); },
  townBuy: (id) => {
    if (!game.towns || !game.townui || !game.townui.npc) return null;
    const item = game.townui.npc.shop.buy.find((x) => x.id === id);
    if (!item) return null;
    const r = game.towns.shop.buyItem(item, game);
    game.townui.render();
    return { ...r, coins: game.coins, hp: game.hp, hpMax: game.hpMax, ward: game.towns.save.ward };
  },
  townSell: (mat) => {
    if (!game.towns || !game.townui || !game.townui.npc) return null;
    const entry = game.townui.npc.shop.sell.find((x) => x.mat === mat);
    if (!entry) return null;
    const r = game.towns.shop.sellMat(entry, game);
    game.townui.render();
    return { ...r, coins: game.coins };
  },
  townCraft: (id) => {
    if (!game.towns) return null;
    const r = game.towns.craft.make(id, game);
    if (game.townui) game.townui.render();
    return { ...r, coins: game.coins, shards: game.shards, hp: game.hp, hpMax: game.hpMax, mod: game.towns.mod() };
  },
  townBless: (donate = true) => {
    if (!game.towns || !game.townui || !game.townui.npc) return null;
    const townId = game.townui.npc.bless;
    const r = game.towns.bless.give(townId, { donate }, game);
    game.townui.render();
    return { ...r, coins: game.coins, hp: game.hp, hpMax: game.hpMax, mod: game.towns.mod() };
  },
  townMod: () => (game.towns ? game.towns.mod() : null),
  townWalkers: () => (game.towns ? game.towns.snapshot().walkers : null),
  townService: (key) => {
    if (!game.towns) return null;
    const n = game.towns.npcs.find((x) => x.key === key);
    if (!n) return null;
    const ax = n.x + Math.sin(n.facing) * 2.1, az = n.z + Math.cos(n.facing) * 2.1;
    window.__magic.teleport(ax, az);
    game.player.yaw = Math.atan2(n.x - ax, n.z - az);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.12;
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    return { key, role: n.role, x: +n.x.toFixed(1), z: +n.z.toFixed(1) };
  },
  innRest: (kind) => {
    if (!game.towns) return null;
    const r = game.towns.inn.rest(kind, game);
    if (r.ok && game.townui) game.townui.close();
    return { ...r, hp: game.hp, hpMax: game.hpMax, coins: game.coins, tod: +(game.timeOfDay || 0).toFixed(3) };
  },
  folkPick: (id) => {
    if (!game.towns) return null;
    const next = game.towns.talk.pick(id);
    if (!next) { game.ui.closeDialog(); return null; }
    game.ui.showDialog(next, game._folkPick);
    // the node as it was just shown (its words were chosen before the choice ran)
    return next;
  },
  folkClose: () => { game.ui.closeDialog(); if (game.towns) game.towns.talk.end(); return null; },
  folkReset: () => { try { localStorage.removeItem('aetheria.towns'); } catch (e) { /* ignore */ } return null; },
  give: (coins) => { game.coins += coins; game.ui.setPurse(game.coins, game.shards); return game.coins; },
  giveMat: (kind, n = 1) => { game.materials[kind] = (game.materials[kind] || 0) + n; game.refreshBag(); return { ...game.materials }; },
  hpSet: (n) => { game.hp = Math.max(1, Math.min(game.hpMax, n)); game.ui.setHp(game.hp, game.hpMax); return game.hp; },
  tod: (v) => { game.timeOfDay = v; game.sky.setTimeOfDay(v); if (game.ui.el.tod) game.ui.el.tod.value = Math.round(v * 100); return v; },
  // walk a road or lane on its own two feet: the physics, not a teleport
  walkTrail: (id, maxSec = 240) => {
    const path = game.roads.paths.find((p) => p.id === id);
    if (!path) return null;
    const pts = path.pts;
    const p0 = pts[0];
    game.player.pos.set(p0.x, game.field.sample(p0.x, p0.z) + 0.2, p0.z);
    game.player.vel.set(0, 0, 0);
    game.player.onGround = true;
    const input = { move: { x: 0, z: -1 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new THREE.Vector2(), looking: false };
    let i = 1, t = 0, stuck = 0, maxSpeed = 0;
    const dt = 1 / 60;
    const prev = new THREE.Vector3().copy(game.player.pos);
    while (t < maxSec && i < pts.length) {
      const w = pts[i];
      const dx = w.x - game.player.pos.x, dz = w.z - game.player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.6) { i += 1; continue; }
      game.camRig.yaw = Math.atan2(dx, dz);
      game.camRig.trait = null;
      game.player.update(dt, input, game.camRig);
      game.time += dt; t += dt;
      maxSpeed = Math.max(maxSpeed, game.player.speed || 0);
      if (i % 30 === 0) {
        if (game.player.pos.distanceTo(prev) < 0.5) stuck++; else stuck = 0;
        prev.copy(game.player.pos);
      }
    }
    const end = game.player.pos;
    return {
      id, done: i >= pts.length, t: +t.toFixed(1), reached: i, samples: pts.length, stuck,
      maxSpeed: +maxSpeed.toFixed(2),
      end: [+end.x.toFixed(1), +end.y.toFixed(1), +end.z.toFixed(1)],
      grade: +path.grade.toFixed(3), gradeProfile: +path.gradeProfile.toFixed(3), deviation: +path.deviation.toFixed(2),
    };
  },
  townTick: (dt = 0.05, n = 1) => {    if (!game.towns) return null;
    for (let i = 0; i < n; i++) {
      game.towns.update(dt, game.player, game.sky.nightMix || 0);
      game.time += dt;
    }
    return game.towns.snapshot();
  },
  townCam: (id, o = {}) => {
    const t2 = id === 'sotdae' ? { x: SOTDAE.x, z: SOTDAE.z, yaw: SOTDAE.yaw } : (game.towns && game.towns.towns.find((x) => x.id === id));
    if (!t2) return null;
    const dist = o.dist || 34, ang = o.ang === undefined ? 2.2 : o.ang, h = o.h || 16;
    const x = t2.x + Math.cos(ang) * dist, z = t2.z + Math.sin(ang) * dist;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0);
    game.camRig.yaw = Math.atan2(x - t2.x, z - t2.z);
    game.camRig.pitch = Math.atan2(h - 2, dist);
    game.camRig.target.set(t2.x, game.field.sample(t2.x, t2.z) + 2.2, t2.z);
    game.camRig._smoothPos.set(x, game.field.sample(x, z) + h, z);
    game.updateRegion(1);
    return { x: +x.toFixed(1), z: +z.toFixed(1), town: id };
  },
  camAt: (x, y, z, lx, ly, lz) => {
    game.freezeCam = true;
    game.camOverride = { pos: new THREE.Vector3(x, y, z), look: new THREE.Vector3(lx, ly, lz) };
    return true;
  },
  camFree: () => { game.freezeCam = false; game.camOverride = null; return true; },
  // the 3D frame itself, straight off the canvas: no compositor, no white sheet
  canvasPng: () => game.renderer.domElement.toDataURL('image/png'),
  // the real framebuffer, read straight out of WebGL and flipped: the compositor
  // is not always given a frame in a headless run, but the pixels are there
  readPng: () => {
    const r = game.renderer, gl = r.getContext();
    const cw = r.domElement.width, ch = r.domElement.height;
    const buf = new Uint8Array(cw * ch * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) {
      const src = (y * cw) * 4, dst = ((ch - 1 - y) * cw) * 4;
      img.data.set(buf.subarray(src, src + cw * 4), dst);
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  },
  // M7 verification: a still read from the post-processed LDR target (same
  // image the screen shows). A default-framebuffer readback stalls later frames
  // on the headless software GL, so the final pass is re-run into ldrRT.
  snapPng: () => {
    const g = game, r = g.renderer, p = g.post;
    if (!p || !p.ldrRT || !p.finalMat) return null;
    const w = p.ldrRT.width, h = p.ldrRT.height;
    if (g.lastInfo && g.lastInfo.calls > 50) p.quad.render(r, p.finalMat, p.ldrRT);
    const buf = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(p.ldrRT, 0, 0, w, h, buf);
    r.setRenderTarget(null);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const src = (y * w) * 4, dst = ((h - 1 - y) * w) * 4;
      img.data.set(buf.subarray(src, src + w * 4), dst);
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  },
  hidePlayer: (on = true) => { game.player.root.visible = !on; return !game.player.root.visible; },
  // a composed still of a town for the report: camera off its shoulder, looking in
  townShot: (id, o = {}) => {
    const t2 = id === 'sotdae' ? { x: SOTDAE.x, z: SOTDAE.z } : (game.towns && game.towns.towns.find((x) => x.id === id));
    if (!t2) return null;
    const ang = o.ang === undefined ? 2.3 : o.ang;
    const dist = o.dist || 40;
    const h = o.h || 12;
    const cx = t2.x + Math.cos(ang) * dist;
    const cz = t2.z + Math.sin(ang) * dist;
    let cy = game.field.sample(cx, cz) + h;
    // never look out of the inside of the land: stand clear of the ground here
    let gmax = game.field.sample(cx, cz);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      gmax = Math.max(gmax, game.field.sample(cx + Math.cos(a) * 6, cz + Math.sin(a) * 6));
    }
    cy = Math.max(cy, gmax + 3.2);
    const ly = game.field.sample(t2.x, t2.z) + (o.look || 3.4);
    game.player.pos.set(t2.x, game.field.sample(t2.x, t2.z) + 0.1, t2.z);
    game.player.vel.set(0, 0, 0);
    game.updateRegion(1);
    window.__magic.camAt(cx, cy, cz, t2.x, ly, t2.z);
    return { cam: [+cx.toFixed(1), +cy.toFixed(1), +cz.toFixed(1)], look: [+t2.x.toFixed(1), +ly.toFixed(1), +t2.z.toFixed(1)] };
  },
  noDiscovery: (on = true) => { game.discoveryOff = !!on; if (on && game.cinematic) game.cinematic.end(); return game.discoveryOff; },
  // a composed still for the report: the camera in clear air on the beast
  beastStill: (id, o = {}) => {
    const b = game.beasts && game.beasts.get(id);
    if (!b) return null;
    if (id === 'lizard' && game.cave) game.cave.inside = true;
    if (o.force) game.beasts.forceSurf = true;
    const anch = b.meta;
    game.player.pos.set(anch.x + 22, (id === 'lizard' ? 60 : game.field.sample(anch.x + 22, anch.z + 16)) + 0.1, anch.z + 16);
    for (let i = 0; i < 40; i++) game.beasts.update(1 / 60, { active: true, playerPos: game.player.pos });
    const p = b.pos.clone();
    const a = o.ang === undefined ? -0.8 : o.ang;
    const d = o.dist || 55;
    const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
    let need = p.y + (o.h || 0);
    if (o.top) { need = p.y + (o.h || 26); }
    else if (id !== 'lizard') {
      // clear air: the highest ground on the way from the eye to the beast
      for (let i = 0; i <= 20; i++) {
        const k = i / 20;
        const gx = cx + (p.x - cx) * k, gz = cz + (p.z - cz) * k;
        need = Math.max(need, game.field.sample(gx, gz) + 7 - k * 4);
      }
      for (let i = 0; i < 12; i++) {
        const k = (i / 12) * Math.PI * 2;
        need = Math.max(need, game.field.sample(cx + Math.cos(k) * 10, cz + Math.sin(k) * 10) + 5);
      }
    } else if (!o.top) {
      need = p.y + 2;
    }
    window.__magic.camAt(cx, need, cz, p.x, p.y + (o.look || 0), p.z);
    window.__magic.hidePlayer(true);
    if (game.updateRegion) game.updateRegion(1);
    window.__magic.runFrames(3);
    // the place-card's veils are DOM: a still wants the land under them, not the fade
    document.body.className = '';
    for (const id of ['letterTop', 'letterBottom', 'cineCaption', 'cineHint']) {
      const el = document.getElementById(id); if (el) el.style.display = 'none';
    }
    for (const id of ['flash', 'caveVeil', 'downVeil', 'raidVeil', 'storm', 'dmgVignette']) {
      const el = document.getElementById(id); if (el) el.style.opacity = '0';
    }
    if (game.cinematic && game.cinematic.active) game.cinematic.end();
    window.__magic.drawOnce();
    return { beast: id, cam: [+cx.toFixed(1), +need.toFixed(1), +cz.toFixed(1)], target: p.toArray().map((v) => +v.toFixed(1)) };
  },
  // stand the keeper in the beast's land and turn his own eyes on it
  beastView: (id, dist = 40, o = {}) => {
    const b = game.beasts && game.beasts.get(id);
    if (!b) return null;
    if (id === 'lizard' && game.cave) game.cave.inside = true;
    // stand near the beast's ground first, or distance culling keeps it asleep
    const anch = b.meta;
    game.player.pos.set(anch.x + 24, (id === 'lizard' ? 60 : game.field.sample(anch.x + 24, anch.z + 18)) + 0.1, anch.z + 18);
    game.player.vel.set(0, 0, 0);
    // let the beast take its place (the lizard exists only inside the rock)
    for (let i = 0; i < 8; i++) game.beasts.update(1 / 60, { active: true, playerPos: game.player.pos });
    const p = b.pos.clone();
    // a spot on the ground at `dist` from the beast, the clearest of twelve
    let best = null;
    for (let k = 0; k < 12; k++) {
      const a = (o.ang === undefined ? 0.6 : o.ang) + (k / 12) * Math.PI * 2;
      const x = p.x + Math.cos(a) * dist, z = p.z + Math.sin(a) * dist;
      const gy = id === 'lizard' ? p.y - 3 : game.field.sample(x, z);
      const dx = p.x - x, dz = p.z - z;
      let block = 0;
      if (id !== 'lizard') {
        for (let i = 1; i < 12; i++) {
          const k2 = i / 12;
          const px = x + dx * k2, pz = z + dz * k2, py = gy + 1.6 + (p.y - gy - 1.6) * k2;
          if (game.field.sample(px, pz) > py + 0.5) block += 100;
        }
      }
      let score = Math.abs(gy - p.y) * 0.35 + block;
      if (id === 'serpent' && Math.abs(gy) > 8) score += 400;
      if (id !== 'lizard' && gy > p.y + 12) score += 200;
      if (!best || score < best.score) best = { x, z, gy, score };
    }
    if (!best) return null;
    game.player.pos.set(best.x, best.gy + 0.1, best.z);
    game.player.vel.set(0, 0, 0);
    window.__magic.camFree();
    window.__magic.hidePlayer(false);
    const idle = { move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new window.__magic.THREE.Vector2(), looking: false };
    for (let pass = 0; pass < 4; pass++) {
      const dx = p.x - game.player.pos.x, dz = p.z - game.player.pos.z;
      const dh = Math.hypot(dx, dz) || 1;
      const dy = p.y - (game.player.pos.y + 1.5);
      game.camRig.yaw = Math.atan2(-dx, -dz);
      game.camRig.pitch = clamp(-Math.atan2(dy, dh), -0.95, 1.2);
      for (let i = 0; i < 10; i++) {
        game.camRig.update(1 / 60, game.player, idle);
        game.bow.update(1 / 60, { active: true, aimHeld: false });
      }
    }
    // the body follows the jump, then the frame path settles the world
    game.player.update(1 / 60, idle, game.camRig);
    window.__magic.runFrames(o.frames || 20);
    // a first arrival opens its place-card: a still wants the land, not the fade
    if (game.cinematic && game.cinematic.active) game.cinematic.skip();
    window.__magic.runFrames(8);
    return { beast: id, pos: p.toArray().map((v) => +v.toFixed(1)), player: game.player.pos.toArray().map((v) => +v.toFixed(1)), dist: +Math.hypot(game.player.pos.x - p.x, game.player.pos.z - p.z).toFixed(1) };
  },
  // a composed still of one beast: the camera off its shoulder, looking in
  beastShot: (id, o = {}) => {
    const b = game.beasts && game.beasts.get(id);
    if (!b) return null;
    if (id === 'lizard' && game.cave && !game.cave.inside) { game.cave.inside = true; game.cave.darkness = 1; }
    const anchor = id === 'lizard' && game.cave ? null : null;
    // stand the keeper in that land so the beast is on stage, then let it move
    const base = id === 'lizard' ? { x: -345, z: -352 } : { x: b.pos.x, z: b.pos.z };
    game.player.pos.set(base.x, (id === 'lizard' ? 60 : game.field.sample(base.x, base.z)) + 0.1, base.z);
    game.player.vel.set(0, 0, 0);
    window.__magic.runFrames(o.frames || 80);
    const p = b.pos.clone();
    const ang = o.ang === undefined ? -0.9 : o.ang;
    const dist = o.dist || 62;
    const cx = p.x + Math.cos(ang) * dist, cz = p.z + Math.sin(ang) * dist;
    let cy = p.y + (o.h || 0);
    if (id !== 'lizard') cy = Math.max(cy, game.field.sample(cx, cz) + 4);
    window.__magic.hidePlayer(true);
    window.__magic.camAt(cx, cy, cz, p.x, p.y + (o.look || 0), p.z);
    window.__magic.drawOnce();
    return { beast: id, pos: p.toArray().map((v) => +v.toFixed(1)), cam: [+cx.toFixed(1), +cy.toFixed(1), +cz.toFixed(1)] };
  },
  discover: (id) => game.cinematic.playDiscovery(id),
  view: (v) => game.setView(v),
  lock: (on) => game.setLock(on),
  viewState: () => ({
    mode: game.viewMode, blend: +game.camRig.modeBlend.toFixed(2),
    shiftLock: game.shiftLock, lockMode: game.lockMode,
    bodyVisible: game.player.root.visible,
    handsVisible: !!(game.fpHands && game.fpHands.root.visible),
    reticle: !!(game.ui.el.reticle && game.ui.el.reticle.classList.contains('on')),
    camYaw: +game.camRig.yaw.toFixed(3), playerYaw: +game.player.yaw.toFixed(3),
    pitch: +game.camRig.pitch.toFixed(3),
    cam: game.camera.position.toArray().map((v) => +v.toFixed(2)),
    viewLabel: (game.ui.el.btnView && game.ui.el.btnView.querySelector('span:last-child').textContent) || '',
    lockLabel: (game.ui.el.btnLock && game.ui.el.btnLock.querySelector('span:last-child').textContent) || '',
    lockOn: game.ui.el.btnLock ? game.ui.el.btnLock.classList.contains('on') : false,
    strafe: +(game.player.strafe || 0).toFixed(2),
    tip: (game.fpHands && game.fpHands.root.visible)
      ? game.fpHands.tipWorld(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2))
      : null,
    swing: game.player.rig.armL.shoulder.rotation.x,
  }),
  // a mouse movement as the pointer-lock handler would hand it over
  lookDelta: (dx, dy = 0) => { game.input.lookDelta.x += dx; game.input.lookDelta.y += dy; return true; },
  // first-person/camera deterministic step: no rendering, fixed 60 Hz
  viewSim: (frames = 30, input = {}) => {
    const T = window.__magic.THREE;
    const inp = { move: { x: input.x || 0, z: input.z || 0 }, sprint: !!input.sprint,
      jumpHeld: false, jumpPressed: false, lookDelta: new T.Vector2(input.lookX || 0, input.lookY || 0), looking: false };
    for (let i = 0; i < frames; i++) {
      if (game.shiftLock) {
        game.player.yaw -= inp.lookDelta.x * 0.0026;
        inp.lookDelta.x = 0;
      }
      game.camRig.update(1 / 60, game.player, inp);
      game.player.update(1 / 60, inp, game.camRig);
      game.fpHands.update(1 / 60, game.camRig, inp);
      game.applyViewVisibility();
    }
    return window.__magic.viewState();
  },
  freeze: (on) => { game.freezeCam = on; },
  pauseSim: (on) => { game.simPaused = !!on; return !!game.simPaused; },
  // hold the last drawn frame: the loop stops touching the buffer, so a capture
  // sees exactly the moment the caller asked for
  hold: (on) => { game.holdFrame = !!on; return !!game.holdFrame; },
  // resolve once the loop has drawn n more frames (verification captures)
  nextFrames: (n = 2) => new Promise((resolve) => {
    const start = game.frames || 0;
    const t0 = Date.now();
    const id = setInterval(() => {
      if ((game.frames || 0) - start >= n || Date.now() - t0 > 60000) { clearInterval(id); resolve((game.frames || 0) - start); }
    }, 150);
  }),
  // deterministic world steps for verification: the fight is advanced without
  // waiting for frames to render
  simStep: (dt = 1 / 60) => {
    const T = window.__magic.THREE;
    if (!game._zeroInput) game._zeroInput = { move: { x: 0, z: 0 }, sprint: false, jumpHeld: false, jumpPressed: false, lookDelta: new T.Vector2(), looking: false };
    game.player.update(dt, game._zeroInput, game.camRig);
    game.camRig.update(dt, game.player, { lookDelta: new T.Vector2(), lookSensitivity: 1 });
    if (game.bandits) game.bandits.update(dt, game.player, { paused: false, playerAlive: !game.playerDown });
    game.magic.update(dt);
    game.updateVitals(dt);
    game.time += dt;
  },
  sim: (seconds = 3) => {
    const n = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < n; i++) window.__magic.simStep(1 / 60);
    return game.bandits ? game.bandits.snapshot() : null;
  },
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
  // ------------------------------------------------ the wood and its fire
  forest: () => ({
    region: game.region,
    here: +forestDensity(game.player.pos.x, game.player.pos.z).toFixed(3),
    roof: +canopyHeight(game.player.pos.x, game.player.pos.z).toFixed(1),
    canopy: game.canopy ? game.canopy.snapshot() : null,
    trees: game.scatter ? game.scatter.counts : null,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
  }),
  // set the wood alight in front of the mage, or at a world point
  ignite: (x, z, radius = 3) => {
    if (!game.wildfire) return null;
    const px = x === undefined ? game.player.pos.x + Math.sin(game.player.yaw) * 9 : x;
    const pz = z === undefined ? game.player.pos.z + Math.cos(game.player.yaw) * 9 : z;
    const lit = game.wildfire.ignite(new THREE.Vector3(px, game.field.sample(px, pz), pz), radius, 1);
    return { lit, x: +px.toFixed(1), z: +pz.toFixed(1), state: game.wildfire.snapshot() };
  },
  fireState: () => (game.wildfire ? game.wildfire.snapshot() : null),
  // advance only the fire and the light, without the rest of the frame
  fireStep: (sec = 1) => {
    const n = Math.max(1, Math.round(sec * 20));
    for (let i = 0; i < n; i++) {
      game.wildfire.update(1 / 20, {
        camera: game.camera, playerPos: game.player.pos,
        night: game.sky.nightMix || 0, particleScale: 1,
      });
      game.time += 1 / 20;
    }
    return game.wildfire.snapshot();
  },
  THREE,
  // ------------------------------------------------ the frost ridge
  mountain: () => (game.mountain ? {
    ...game.mountain.snapshot(),
    materials: { ...game.materials },
    coins: game.coins, shards: game.shards,
    stamina: game.player ? +game.player.stamina.toFixed(2) : null,
    winded: !!(game.player && game.player.winded),
    uphill: game.player ? +game.player.uphill.toFixed(2) : 0,
    region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    chill: +(game.mountainChill || 0).toFixed(2),
    found: game.map ? [...game.map.found] : [],
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
    stamShown: !!(game.ui.el.vitals && game.ui.el.vitals.classList.contains('mountain')),
    hp: game.hp,
  } : null),
  trailPoint: (frac = 0.5) => {
    const n = game.roads && game.roads.nodes.frostridge;
    if (!n) return null;
    const i = Math.max(0, Math.min(n.pts.length - 1, Math.round(frac * (n.pts.length - 1))));
    const p = n.pts[i];
    return { i, x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(1), field: +game.field.sample(p.x, p.z).toFixed(2) };
  },
  traitAt: (x, z) => { const r = regionAt(x, z); return { key: r.key, speed: r.speed }; },
  trailInfo: () => {
    const n = game.roads && game.roads.nodes.frostridge;
    if (!n) return null;
    return { len: Math.round(n.len), grade: +n.grade.toFixed(2), prof: +n.gradeProfile.toFixed(2), dev: +n.deviation.toFixed(1), samples: n.pts.length };
  },
  veinGo: (i = 0) => {
    const v = game.mountain && game.mountain.veins[i];
    if (!v) return null;
    const x = v.x + 1.7, z = v.z + 0.5;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0); game.player.onGround = true;
    if (game.camRig) {
      game.camRig.target.set(x, game.player.pos.y + 1.46, z);
      const cy = Math.cos(game.camRig.pitch), sy = Math.sin(game.camRig.pitch);
      game.camRig._smoothPos.set(x + Math.sin(game.camRig.yaw) * cy * game.camRig.dist,
        game.player.pos.y + 1.46 + sy * game.camRig.dist, z + Math.cos(game.camRig.yaw) * cy * game.camRig.dist);
    }
    return { i: v.id, kind: v.kind, x: +v.x.toFixed(1), z: +v.z.toFixed(1), mined: v.mined };
  },
  veinAim: (i = 0) => {
    const v = game.mountain && game.mountain.veins[i];
    if (!v) return null;
    const dx = v.x - game.player.pos.x, dz = v.z - game.player.pos.z;
    game.camRig.yaw = Math.atan2(-dx, -dz);
    game.camRig.pitch = -0.06;
    return { x: +v.x.toFixed(1), z: +v.z.toFixed(1), d: +Math.hypot(dx, dz).toFixed(1), kind: v.kind, mined: v.mined };
  },
  zoneGo: (i = 0) => {
    const z = game.mountain && game.mountain.zones[i];
    if (!z) return null;
    const x = z.x + 0.5, zz = z.z + 0.5;
    game.player.pos.set(x, game.field.sample(x, zz) + 0.1, zz);
    game.player.vel.set(0, 0, 0); game.player.onGround = true;
    if (game.camRig) {
      game.camRig.target.set(x, game.player.pos.y + 1.46, zz);
      game.camRig._smoothPos.set(x + Math.sin(game.camRig.yaw) * 4.5, game.player.pos.y + 2.6, zz + Math.cos(game.camRig.yaw) * 4.5);
    }
    return { id: z.id, x: +z.x.toFixed(1), z: +z.z.toFixed(1), src: { x: +z.src.x.toFixed(1), y: +z.src.y.toFixed(1), z: +z.src.z.toFixed(1) } };
  },
  mountainTrigger: (i = 0, immediate = false) => (game.mountain ? game.mountain.triggerZone(i, immediate) : null),
  // advance only the ridge (warnings, boulders) without drawing a frame
  mountainStep: (sec = 1, opts = {}) => {
    if (!game.mountain) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      game.mountain.update(1 / 30, {
        camera: game.camera, playerPos: game.player.pos, player: game.player,
        night: game.sky.nightMix || 0, tier: game.tierName,
        active: opts.active !== false, windX: 0.6, windZ: 0.4,
      });
      game.time += 1 / 30;
    }
    return window.__magic.mountain();
  },
  // move the mage with a chosen input while the ridge updates each frame
  mountainSim: (o = {}) => {
    const g = game, dt = 1 / 60, p = g.player;
    const T = window.__magic.THREE;
    if (o.at) {
      p.pos.set(o.at[0], g.field.sample(o.at[0], o.at[1]) + 0.12, o.at[1]);
      p.vel.set(0, 0, 0); p.onGround = true; p.sliding = false;
      p.stamina = o.stamina !== undefined ? o.stamina : 1;
      p.winded = false;
    }
    if (o.yaw !== undefined) g.camRig.yaw = o.yaw;
    const inp = { move: { x: o.x || 0, z: o.z || 0 }, sprint: !!o.sprint,
      jumpPressed: false, jumpHeld: false, lookDelta: new T.Vector2(), looking: false, slidePressed: false };
    const frames = o.frames || 120;
    let maxSpeed = 0, sum = 0, cnt = 0, minSt = 1, upMid = 0, slid0 = 0, jumped = 0;
    for (let i = 0; i < frames; i++) {
      inp.jumpPressed = o.jumpAt === i;
      inp.slidePressed = o.slideAt === i;
      const r = regionAt(p.pos.x, p.pos.z);
      g.camRig.trait = r; g.region = r.key;
      g.camRig.update(dt, p, { lookDelta: new T.Vector2(), lookSensitivity: 1 });
      p.update(dt, inp, g.camRig);
      if (g.mountain) {
        g.mountain.update(dt, { camera: g.camera, playerPos: p.pos, player: p,
          night: g.sky.nightMix || 0, tier: g.tierName, active: o.active !== false, windX: 0.6, windZ: 0.4 });
      }
      g.time += dt;
      if (o.jumpAt === i) jumped = +p.vel.y.toFixed(2);
      if (i > 12) { maxSpeed = Math.max(maxSpeed, p.speed); sum += p.speed; cnt++; }
      minSt = Math.min(minSt, p.stamina);
      if (i === Math.floor(frames / 2)) upMid = p.uphill;
      if (o.slideAt !== undefined && i === o.slideAt + 1) slid0 = p.slideSpeed;
    }
    return { pos: p.pos.toArray().map((v) => +v.toFixed(2)), speed: +p.speed.toFixed(2),
      maxSpeed: +maxSpeed.toFixed(2), avg: +(sum / Math.max(1, cnt)).toFixed(2),
      stamina: +p.stamina.toFixed(2), minStamina: +minSt.toFixed(2), winded: p.winded,
      uphill: +upMid.toFixed(2), onGround: p.onGround, sliding: p.sliding, slideSpeed: +slid0.toFixed(2),
      jumpVy: jumped, trait: (g.camRig.trait || {}).key, region: g.region, hp: g.hp,
      boulders: g.mountain ? g.mountain.state.boulders : 0, hits: g.mountain ? g.mountain.state.hits : 0,
    };
  },
  // ------------------------------------------------ the Ash Dunes
  desert: () => (game.desert ? {
    ...game.desert.snapshot(),
    materials: { ...game.materials },
    coins: game.coins, shards: game.shards, hp: game.hp,
    region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    stormOverlay: game.ui.el.storm ? game.ui.el.storm.style.opacity : null,
    heatShown: !!(game.ui.el.vitals && game.ui.el.vitals.classList.contains('desert')),
    scorchedShown: !!(game.ui.el.vitals && game.ui.el.vitals.classList.contains('scorched')),
    heatLb: (document.getElementById('heatLb') || {}).textContent || '',
    found: game.map ? [...game.map.found] : [],
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
    player: game.player ? {
      stormSlow: +(game.player.stormSlow || 0).toFixed(2), overheat: !!game.player.overheat,
      drift: game.player.windDrift ? [+game.player.windDrift.x.toFixed(2), +game.player.windDrift.z.toFixed(2)] : null,
    } : null,
  } : null),
  desertGo: (i = 0) => {
    const v = game.desert && game.desert.crystals[i];
    if (!v) return null;
    const x = v.x + 1.8, z = v.z + 0.6;
    game.player.pos.set(x, game.field.sample(x, z) + 0.1, z);
    game.player.vel.set(0, 0, 0); game.player.onGround = true;
    if (game.camRig) {
      game.camRig.target.set(x, game.player.pos.y + 1.46, z);
      const cy = Math.cos(game.camRig.pitch), sy = Math.sin(game.camRig.pitch);
      game.camRig._smoothPos.set(x + Math.sin(game.camRig.yaw) * cy * game.camRig.dist,
        game.player.pos.y + 1.46 + sy * game.camRig.dist, z + Math.cos(game.camRig.yaw) * cy * game.camRig.dist);
    }
    return { i: v.id, x: +v.x.toFixed(1), z: +v.z.toFixed(1), mined: v.mined, amount: v.amount };
  },
  desertAim: (i = 0) => {
    const v = game.desert && game.desert.crystals[i];
    if (!v) return null;
    const dx = v.x - game.player.pos.x, dz = v.z - game.player.pos.z;
    game.camRig.yaw = Math.atan2(-dx, -dz);
    game.camRig.pitch = -0.04;
    return { x: +v.x.toFixed(1), z: +v.z.toFixed(1), d: +Math.hypot(dx, dz).toFixed(1), mined: v.mined };
  },
  desertStorm: (immediate = false) => (game.desert ? game.desert.triggerStorm(immediate) : null),
  desertHeat: (v) => {
    if (!game.desert) return null;
    game.desert.heat = Math.max(0, Math.min(1, v));
    return +game.desert.heat.toFixed(2);
  },
  // advance only the dune model (heat, storm) at a chosen sun/place, no render
  desertStep: (sec = 1, opts = {}) => {
    if (!game.desert) return null;
    const n = Math.max(1, Math.round(sec * 30));
    const pos = opts.at ? { x: opts.at[0], y: game.field.sample(opts.at[0], opts.at[1]), z: opts.at[1] } : game.player.pos;
    const sunY = opts.sunY !== undefined ? opts.sunY : game.sky.sunDir.y;
    const night = opts.night !== undefined ? opts.night : (game.sky.nightMix || 0);
    for (let i = 0; i < n; i++) {
      game.desert.update(1 / 30, {
        camera: game.camera, playerPos: pos, player: game.player, night, sunY,
        tier: game.tierName, active: opts.active !== false, windX: 0.86, windZ: 0.51,
      });
    }
    game.storm = game.desert.stormLevel;
    if (game.ui.setStorm) { game._stormShown = game.storm; game.ui.setStorm(game.storm); }
    if (game.ui.setHeat) {
      game.ui.setHeat(game.desert.heat, game.region === 'desert' || game.desert.heat > 0.02 || game.storm > 0.05, game.desert.overheated);
    }
    return window.__magic.desert();
  },
  // ------------------------------------------------ the crystal cavern
  cave: () => (game.cave ? {
    ...game.cave.snapshot(),
    materials: { ...game.materials },
    coins: game.coins, shards: game.shards, hp: game.hp,
    region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    found: game.map ? [...game.map.found] : [],
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
    veil: (game.ui.el.caveVeil || {}).style ? game.ui.el.caveVeil.style.opacity : null,
    sunIntensity: +(game.sky.sun.intensity || 0).toFixed(3),
    hemiIntensity: +(game.sky.hemi.intensity || 0).toFixed(3),
    echoBus: caveEcho(),
    player: game.player ? {
      x: +game.player.pos.x.toFixed(2), y: +game.player.pos.y.toFixed(2), z: +game.player.pos.z.toFixed(2),
      onGround: game.player.onGround, yaw: +game.player.yaw.toFixed(2),
    } : null,
    camera: { x: +game.camera.position.x.toFixed(2), y: +game.camera.position.y.toFixed(2), z: +game.camera.position.z.toFixed(2) },
  } : null),
  caveEnter: (s) => { if (!game.cave) return null; game.cave.enter(game, { s }); game.updateRegion(1); return window.__magic.cave(); },
  caveLeave: () => { if (!game.cave) return null; game.cave.leave(game); game.updateRegion(1); return window.__magic.cave(); },
  caveDiscover: () => (game.playCaveDiscovery ? game.playCaveDiscovery() : false),
  caveFade: () => (game.cave && game.cave.transition ? { ...game.cave.transition, t: +game.cave.transition.t.toFixed(2) } : null),
  caveGo: (i = 0) => {
    if (!game.cave) return null;
    const c = game.cave;
    if (!c.inside) c.enter(game);
    const v = c.crystals[i];
    if (!v) return null;
    const q = c.nearest(v.x, v.z);
    const x = v.x - q.rx * Math.min(1.9, q.w * 0.35), z = v.z - q.rz * Math.min(1.9, q.w * 0.35);
    const y = c.groundOverride(x, z);
    game.player.pos.set(x, y + 0.1, z);
    game.player.vel.set(0, 0, 0); game.player.onGround = true;
    const dx = v.x - x, dz = v.z - z;
    game.player.yaw = Math.atan2(dx, dz);
    if (game.camRig) {
      game.camRig.yaw = game.player.yaw + Math.PI;
      game.camRig.pitch = 0.14;
      game.camRig.target.set(x, y + 1.46, z);
      game.camRig._smoothPos.set(x + Math.sin(game.camRig.yaw) * 3.2, y + 2.2, z + Math.cos(game.camRig.yaw) * 3.2);
    }
    game.updateRegion(1);
    return { i: v.id, x: +v.x.toFixed(1), y: +v.y.toFixed(1), z: +v.z.toFixed(1), mined: v.mined, amount: v.amount, fam: v.fam };
  },
  caveAt: (s = 0, lat = 0) => {
    if (!game.cave) return null;
    const c = game.cave;
    if (!c.inside) c.enter(game);
    const a = c.at(s, lat, 0);
    const y = c.groundOverride(a.x, a.z);
    const fy = typeof y === 'number' ? y : a.y;
    game.player.pos.set(a.x, fy + 0.1, a.z);
    game.player.vel.set(0, 0, 0); game.player.onGround = true;
    const f = c.at(Math.min(c.length - 0.5, s + 4), 0, 0);
    game.player.yaw = Math.atan2(f.x - a.x, f.z - a.z);
    if (game.camRig) {
      game.camRig.yaw = game.player.yaw + Math.PI;
      game.camRig.target.set(a.x, fy + 1.46, a.z);
      game.camRig._smoothPos.set(a.x + Math.sin(game.camRig.yaw) * 3.0, fy + 2.3, a.z + Math.cos(game.camRig.yaw) * 3.0);
    }
    game.updateRegion(1);
    return { s, x: +a.x.toFixed(1), y: +fy.toFixed(2), z: +a.z.toFixed(1), floor: +fy.toFixed(2), ceil: +(c.ceilingAt(a.x, a.z) || 0).toFixed(2) };
  },
  caveLook: (s = 0, lat = 0, lookS = 20) => {
    if (!game.cave) return null;
    const c = game.cave;
    const a = c.at(s, lat, 0);
    const b = c.at(Math.min(c.length - 0.5, s + lookS), 0, 0);
    // the mage faces down the passage, the boom stays behind his shoulders
    game.player.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    game.camRig.yaw = game.player.yaw + Math.PI;
    game.camRig.pitch = 0.1;
    return { yaw: +game.camRig.yaw.toFixed(2) };
  },
  caveHarvest: (i = 0) => {
    if (!game.cave) return null;
    const v = game.cave.crystals[i];
    if (!v) return null;
    const ok = game.cave.harvestCrystal(v, 'hand');
    return { ok, materials: { ...game.materials }, coins: game.coins, shards: game.shards };
  },
  // advance only the cavern model (mist, drips, lights) without drawing a frame
  caveStep: (sec = 1, opts = {}) => {
    if (!game.cave) return null;
    const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) {
      game.cave.update(1 / 30, {
        camera: game.camera, playerPos: game.player.pos, player: game.player,
        game: opts.transition ? game : null, tier: game.tierName, active: opts.active !== false,
      });
      game.cave.applyOcclusion(game.sky);
      game.time += 1 / 30;
    }
    return window.__magic.cave();
  },
  caveSim: (o = {}) => {
    const g = game, p = g.player, dt = 1 / 60, T = window.__magic.THREE;
    if (!g.cave) return null;
    if (!g.cave.inside) g.cave.enter(g);
    if (o.at !== undefined) window.__magic.caveAt(o.at, o.lat || 0);
    if (o.yaw !== undefined) g.camRig.yaw = o.yaw;
    const inp = { move: { x: o.x || 0, z: o.z || 0 }, sprint: !!o.sprint, jumpPressed: false, jumpHeld: false,
      lookDelta: new T.Vector2(), looking: false, slidePressed: false };
    const frames = o.frames || 120;
    let maxSpeed = 0, stuck = 0, minY = 999, maxY = -999, fell = 0;
    const prev = p.pos.clone();
    for (let i = 0; i < frames; i++) {
      if (o.turn) g.camRig.yaw = o.yaw !== undefined ? o.yaw : g.camRig.yaw;
      const r = g.cave.inside ? { key: 'cave' } : null;
      g.camRig.trait = r; g.region = 'cave';
      g.camRig.update(dt, p, { lookDelta: new T.Vector2(), lookSensitivity: 1 });
      p.update(dt, inp, g.camRig);
      g.cave._constrain(p, dt);
      g.cave.update(dt, { camera: g.camera, playerPos: p.pos, player: p, game: g, tier: g.tierName, active: true });
      g.time += dt;
      if (i > 10) maxSpeed = Math.max(maxSpeed, p.speed);
      minY = Math.min(minY, p.pos.y); maxY = Math.max(maxY, p.pos.y);
      if (i % 30 === 0) { if (p.pos.distanceTo(prev) < 0.3) stuck++; else stuck = 0; prev.copy(p.pos); }
    }
    fell = g.cave.state.fell;
    return { pos: p.pos.toArray().map((v) => +v.toFixed(2)), speed: +p.speed.toFixed(2), maxSpeed: +maxSpeed.toFixed(2),
      minY: +minY.toFixed(2), maxY: +maxY.toFixed(2), onGround: p.onGround, inside: g.cave.inside,
      fell, stuck, region: g.region, echo: g.cave.echo };
  },
  // ------------------------------------------------ the glowcap grove
  grove: () => (game.mushrooms ? {
    ...game.mushrooms.snapshot(),
    region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    found: game.map ? [...game.map.found] : [],
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
  } : null),
  // a spell's ring through the spore air, without the rest of the frame
  groveWave: (x, z, power = 1.5) => {
    if (!game.mushrooms) return 0;
    const px = x === undefined ? game.player.pos.x : x;
    const pz = z === undefined ? game.player.pos.z : z;
    game.mushrooms.wave(new THREE.Vector3(px, game.field.sample(px, pz) + 1, pz), power);
    return game.mushrooms.waves.length;
  },
  liftAt: (x, y, z) => +(game.liftFieldsAt(x, y, z).lift || 0).toFixed(2),
  // ------------------------------------------------ the World Tree
  tree: () => (game.greattree ? {
    ...game.greattree.snapshot(),
    region: game.region,
    regionName: (document.getElementById('regionName') || {}).textContent || '',
    trait: (document.getElementById('regionTrait') || {}).textContent || '',
    found: game.map ? [...game.map.found] : [],
    music: game.music ? game.music.theme : null,
    musicLabel: game.music ? game.music.labelNow() : null,
  } : null),
  treeSim: (o = {}) => window.__magic.groveSim(o),
  // step the mage through the grove's air: the lift is refreshed every frame, the
  // way the frame loop does it, so a climb can be measured
  groveSim: (o = {}) => {
    const p = game.player, dt = 1 / 60;
    const inp = {
      move: { x: o.x || 0, z: o.z || 0 }, sprint: !!o.sprint,
      jumpHeld: false, jumpPressed: false, lookDelta: new THREE.Vector2(), looking: false, slidePressed: false,
    };
    if (o.at) {
      const gy = o.y !== undefined ? o.y : game.field.sample(o.at[0], o.at[1]);
      p.pos.set(o.at[0], gy + 0.1, o.at[1]);
      p.vel.set(0, 0, 0);
      p.onGround = true;
    }
    if (o.unlock) p.glideUnlocked = true;
    if (o.glide) { p.glideUnlocked = true; p.deployGlide(); p.vel.y = Math.max(p.vel.y, 0.5); p.onGround = false; }
    const keepAir = !!o.keepAir;
    const n = o.frames || 120;
    const marks = [];
    const y0 = p.pos.y;
    let best = y0;
    for (let i = 0; i < n; i++) {
      if (keepAir && i === 0) { /* the caller placed him: do not snap him to the ground */ }
      const fld = game.liftFieldsAt(p.pos.x, p.pos.y + 0.7, p.pos.z);
      p.updraftLift = fld.lift;
      p.updraftAxis = fld.axis;
      inp.jumpPressed = !!(o.jump && i === (o.jumpAt || 0));
      p.update(dt, inp, game.camRig);
      best = Math.max(best, p.pos.y);
      if (i % 30 === 29) marks.push(+p.pos.y.toFixed(2));
    }
    return {
      from: +y0.toFixed(2), to: +p.pos.y.toFixed(2), rise: +(p.pos.y - y0).toFixed(2),
      best: +best.toFixed(2), marks, glide: p.glideDeployed, onGround: p.onGround,
      lift: +(p.updraftLift || 0).toFixed(2), onPlatform: !!p.onPlatform,
      velY: +p.vel.y.toFixed(2), pos: p.pos.toArray().map((v) => +v.toFixed(2)),
    };
  },
  // deterministic pose harness: step the animation with a chosen input
  anim: (o = {}) => {
    const p = game.player, dt = 1 / 60;
    const inp = {
      move: { x: o.x || 0, z: o.z || 0 }, sprint: !!o.sprint,
      jumpHeld: false, jumpPressed: false, lookDelta: new THREE.Vector2(), looking: false, slidePressed: false,
    };
    if (o.at) { p.pos.set(o.at[0], game.field.sample(o.at[0], o.at[1]) + 0.1, o.at[1]); p.vel.set(0, 0, 0); p.onGround = true; }
    else if (!o.glide && !o.keepAir) { p.pos.y = game.field.sample(p.pos.x, p.pos.z); p.vel.set(0, 0, 0); p.onGround = true; }
    if (o.cast) p.beginCast(o.cast);
    const n = o.frames || 60;
    let slideStartSpeed = 0, maxSpeed = 0;
    for (let i = 0; i < n; i++) {
      inp.slidePressed = !!(o.slide && i === (o.slideAt || 0));
      inp.jumpPressed = !!(o.jump && i === (o.jumpAt || 0));
      p.update(dt, inp, game.camRig);
      if (o.slide && i === (o.slideAt || 0)) slideStartSpeed = p.slideSpeed;
      maxSpeed = Math.max(maxSpeed, p.speed);
    }
    return {
      sliding: p.sliding, slideSpeed: +p.slideSpeed.toFixed(2), slideStart: +slideStartSpeed.toFixed(2),
      speed: +p.speed.toFixed(2), maxSpeed: +maxSpeed.toFixed(2),
      pose: Object.fromEntries(Object.entries(p.pose).map(([k, v]) => [k, +v.toFixed(2)])),
      cast: p.castAnim ? p.castAnim.kind + '@' + p.castAnim.t.toFixed(2) : null,
      airTime: +p.airTime.toFixed(2), onGround: p.onGround,
      hipsY: +p.rig.hips.position.y.toFixed(3), spineX: +p.rig.spine.rotation.x.toFixed(2),
      legL: +p.rig.legL.hip.rotation.x.toFixed(2), legR: +p.rig.legR.hip.rotation.x.toFixed(2),
      armR: +p.rig.armR.shoulder.rotation.x.toFixed(2),
      yaw: +p.yaw.toFixed(3),
      bones: (() => {
        const r = p.rig, o = {};
        const g = ['hips', 'spine', 'neck', 'head'];
        for (const k of g) o[k] = [r[k].position.x, r[k].position.y, r[k].position.z, r[k].rotation.x, r[k].rotation.y, r[k].rotation.z];
        for (const side of ['armL', 'armR']) for (const j of ['shoulder', 'elbow', 'wrist']) o[side + '.' + j] = [0, r[side][j].position.y, 0, r[side][j].rotation.x, r[side][j].rotation.y, r[side][j].rotation.z];
        for (const side of ['legL', 'legR']) for (const j of ['hip', 'knee', 'ankle']) o[side + '.' + j] = [0, r[side][j].position.y, 0, r[side][j].rotation.x, r[side][j].rotation.y, r[side][j].rotation.z];
        o.staff = [0, 0, 0, p.staff.rotation.x, p.staff.rotation.y, p.staff.rotation.z];
        return o;
      })(),
    };
  },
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
  // ------------------------------------------------ M5 · life: cooking, fishing, research, daily
  lifeState: () => {
    const L = game.life;
    if (!L) return null;
    let saved = null;
    try { saved = !!localStorage.getItem('aetheria.life'); } catch (e) { /* ignore */ }
    return {
      fish: { ...L.fish }, forage: { ...L.forage }, dishes: { ...L.dishes },
      buffs: L.activeBuffs(), codex: { ...L.codex }, spots: { ...L.spots },
      stats: { ...L.stats }, treasure: L.treasure, mod: L.mod(),
      research: Object.keys(L.research.nodes), daily: L.daily.view(),
      fishState: window.__magic.fishState(), saved,
      researchSaved: (() => { try { return !!localStorage.getItem('aetheria.research'); } catch (e) { return false; } })(),
      dailySaved: (() => { try { return !!localStorage.getItem('aetheria.daily'); } catch (e) { return false; } })(),
    };
  },
  lifeSpots: () => (game.life ? game.life.spotsList.map((s) => ({ id: s.id, x: +s.x.toFixed(1), z: +s.z.toFixed(1), water: s.water })) : null),
  lifeStations: () => (game.life ? game.life.stations.map((s) => ({ id: s.id, kind: s.kind, x: +s.x.toFixed(1), z: +s.z.toFixed(1) })) : null),
  lifeGo: (kind = 'fish', id = null) => {
    const L = game.life;
    if (!L) return null;
    let tx, tz, label = '';
    if (kind === 'cook') {
      const st = L.stations.find((s) => !id || s.id === id);
      if (!st) return null;
      tx = st.x + 2.0; tz = st.z; label = st.id;
    } else if (kind === 'fish') {
      const sp = L.spotsList.find((s) => !id || s.id === id);
      if (!sp) return null;
      const dx = sp.x - sp.water.x, dz = sp.z - sp.water.z, dl = Math.hypot(dx, dz) || 1;
      tx = sp.x + (dx / dl) * 1.5; tz = sp.z + (dz / dl) * 1.5; label = sp.id;
    } else if (kind === 'forage') {
      const n = L.forageNodes.find((x) => x.ready && (!id || x.id === id || x.kind === id));
      if (!n) return null;
      tx = n.x + 1.4; tz = n.z; label = n.id;
    } else {
      const b = L.boards.find((x) => x.kind === kind && (!id || x.id === id));
      if (!b) return null;
      tx = b.x + 1.5; tz = b.z + 0.5; label = b.id;
    }
    window.__magic.teleport(tx, tz);
    game.updateRegion(1);
    game.updateNpcAndTrial(0.016);
    const pr = document.getElementById('prompt');
    const btn = document.getElementById('btnTalk');
    const near = game._lifeNear;
    return {
      kind, target: label, x: +tx.toFixed(1), z: +tz.toFixed(1),
      near: near ? { kind: near.kind, id: near.ref.id || '', dist: +near.dist.toFixed(2) } : null,
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      button: btn ? btn.textContent : '',
    };
  },
  lifePress: () => {
    game.interact();
    const L = game.life;
    const pr = document.getElementById('prompt');
    return {
      cookOpen: !!(L && game.lifeui && game.lifeui.isOpen),
      fish: L ? { active: L.fishState.active, phase: L.fishState.phase, spot: L.fishState.spot ? L.fishState.spot.id : null } : null,
      prompt: pr ? pr.textContent : '', shown: pr ? pr.classList.contains('show') : false,
      dishes: L ? { ...L.dishes } : null, dailyTab: game.ui.questTab, journal: game.ui.questsOpen,
    };
  },
  cookClose: () => { if (game.lifeui) game.lifeui.closeCook(); return !game.lifeui || !game.lifeui.isOpen; },
  cookTitle: () => ({ open: !!(game.lifeui && game.lifeui.isOpen), title: (document.getElementById('cookTitle') || {}).textContent || '', rows: [...document.querySelectorAll('#cookBody .cookRow')].length }),
  cookClick: (id) => {
    const b = [...document.querySelectorAll('#cookBody button[data-cook]')].find((x) => x.dataset.cook === id);
    if (!b) return { ok: false, reason: 'missing' };
    if (b.disabled) return { ok: false, reason: 'disabled' };
    b.click();
    return { ok: true, dishes: { ...game.life.dishes } };
  },
  lifeUse: (id) => game.life.useDish(id),
  quickUse: () => game.quickUse(),
  lifeGive: (what, key, n = 1) => {
    const L = game.life;
    if (!L) return null;
    if (what === 'fish') { L.fish[key] = (L.fish[key] || 0) + n; L.save(); }
    else if (what === 'forage') { L.forage[key] = (L.forage[key] || 0) + n; L.save(); }
    else if (what === 'dish') { L.dishes[key] = (L.dishes[key] || 0) + n; L.save(); }
    else if (what === 'mat') { L.addMat(key, n); return { ...game.materials }; }
    else if (what === 'coins') { L.addCoins(n); return game.coins; }
    else if (what === 'shards') { L.addShards(n); return game.shards; }
    else if (what === 'fragments') {
      // claim the first n hidden gems for the test (each one is a beast shard)
      if (game.relics) {
        let left = n;
        for (const it of game.relics.items) {
          if (left <= 0) break;
          if (!it.found) { it.found = true; game.relics.found[it.id] = Date.now(); left -= 1; }
        }
        game.relics.save();
        if (game.ui && game.ui.setRelics) game.ui.setRelics(game.relics.snapshot());
      }
      return game.relics ? game.relics.fragments : 0;
    }
    L.refreshAll();
    return { fish: { ...L.fish }, forage: { ...L.forage }, dishes: { ...L.dishes } };
  },
  fishState: () => {
    const L = game.life;
    if (!L) return null;
    const fs = L.fishState;
    return {
      active: !!fs.active, phase: fs.phase, spot: fs.spot ? fs.spot.id : null,
      pointer: +(fs.pointer || 0).toFixed(3), zoneC: +(fs.zoneC || 0).toFixed(3), zoneW: +(fs.zoneW || 0).toFixed(3),
      target: fs.target || null, result: fs.result || null, info: fs.info || null,
      bobber: !!(L.bobber && L.bobber.visible),
      overlay: !!(game.lifeui && game.lifeui.el.fishGame && !game.lifeui.el.fishGame.classList.contains('hidden')),
      stage: (document.getElementById('fgStage') || {}).textContent || '',
    };
  },
  fishStep: (dt = 0.05) => { game.life.updateFishing(dt); if (game.lifeui) game.lifeui.updateFishingDom(); return window.__magic.fishState(); },
  fishPress: () => { const r = game.life.fishingPress(); if (game.lifeui) game.lifeui.updateFishingDom(true); return { r, ...window.__magic.fishState() }; },
  fishToBite: () => {
    const L = game.life, fs = L.fishState;
    let t = 0;
    while (fs.active && fs.phase !== 'bite' && t < 15) { L.updateFishing(0.05); t += 0.05; }
    if (game.lifeui) game.lifeui.updateFishingDom(true);
    return { ...window.__magic.fishState(), took: +t.toFixed(2) };
  },
  fishAuto: (maxSec = 20) => {
    const L = game.life, fs = L.fishState;
    if (!fs.active) return null;
    let t = 0, guard = 0;
    while (fs.active && fs.phase !== 'result' && t < maxSec && guard++ < 5000) {
      if (fs.phase === 'bite') L.fishingPress();
      else if (fs.phase === 'reel' && Math.abs(fs.pointer - fs.zoneC) <= fs.zoneW / 2 - 0.005) { L.fishingPress(); break; }
      L.updateFishing(0.02);
      t += 0.02;
    }
    if (game.lifeui) game.lifeui.updateFishingDom(true);
    return { ...window.__magic.fishState(), took: +t.toFixed(2) };
  },
  fishClose: () => { game.life.closeFishing(); return window.__magic.fishState(); },
  researchSnap: () => (game.life ? game.life.research.snapshot() : null),
  researchUnlock: (id) => game.life.uiResearchUnlock(id),
  researchReset: () => { if (game.life) { game.life.research.reset(); game.life.refreshAll(); } return window.__magic.researchSnap(); },
  dailyView: () => (game.life ? game.life.daily.view() : null),
  dailyAction: (act, id) => game.life.uiDailyAction(act, id),
  dailyRefresh: () => { const v = game.life.daily.refresh(); game.life.refreshAll(); return v; },
  dailyNewDay: () => { const v = game.life.daily.forceNewDay(); game.life.refreshAll(); return v; },
  dailyGo: (id) => {
    const it = game.life.daily.byId(id);
    if (!it || it.type !== 'patrol') return null;
    const P = { estate: [58, 120], willow: [-58, 200], charcoal: [-290, -160], mill: [-160, 210] }[it.param];
    if (!P) return null;
    window.__magic.teleport(P[0] + 4, P[1]);
    return { id, place: it.param, x: P[0], z: P[1] };
  },
  dailyTick: () => { game.life.daily._t = 0; game.life.daily.update(0.5, game.player); return window.__magic.dailyView(); },
  lifeReset: () => {
    const L = game.life;
    if (!L) return null;
    L.resetAll();
    L.daily.forceNewDay();
    L.closeFishing && L.closeFishing();
    if (game.lifeui) game.lifeui.closeCook();
    return window.__magic.lifeState();
  },
  // ------------------------------------------------ M6 · dungeons & the three tiers of bosses
  // a verification helper: run the real frame body for a span without drawing
  // each step (headless browsers do not fire rAF while idle), then draw once
  frames: (sec = 1, render = false) => {
    const g = game, dt = 1 / 60, n = Math.max(1, Math.round(sec * 60));
    const rf = g.renderFrame;
    if (!render) g.renderFrame = () => {};
    const base = (g.last !== undefined ? g.last : performance.now());
    try {
      for (let i = 0; i < n; i++) { g.last = base + i * 16.6667; g.frame(base + (i + 1) * 16.6667); }
    } finally { g.renderFrame = rf; }
    return { t: +g.time.toFixed(2), started: g.started, inDungeon: g.bosses ? g.bosses.inDungeon : null };
  },
  render: () => { game.renderFrame(); return true; },
  // a timer-driven frame pump for headless checks (rAF may idle in a headless tab)
  loopRun: (ms = 50) => {
    const g = game;
    if (g._testLoop) clearInterval(g._testLoop);
    g._testLoop = setInterval(() => {
      try { g.last = performance.now() - ms; g.frame(performance.now()); } catch (e) { g._lastErr = String(e && e.message || e); }
    }, ms);
    return true;
  },
  loopStop: () => { const g = game; if (g._testLoop) { clearInterval(g._testLoop); g._testLoop = null; } return true; },
  bossState: (id) => (game.bosses ? game.bosses.snapshot(id === undefined ? undefined : id) : null),
  bossDom: () => {
    const bar = document.getElementById('bossBar');
    if (!bar) return null;
    const cs = getComputedStyle(bar);
    return {
      hidden: bar.classList.contains('hidden'), display: cs.display, opacity: cs.opacity,
      name: (document.getElementById('bossName') || {}).textContent || '',
      title: (document.getElementById('bossTitle') || {}).textContent || '',
      kicker: (document.getElementById('bossKicker') || {}).textContent || '',
      phase: (document.getElementById('bossPhase') || {}).textContent || '',
      weak: (document.getElementById('bossWeak') || {}).textContent || '',
      status: (document.getElementById('bossStatus') || {}).textContent || '',
      fill: (document.getElementById('bossFill') || {}).style ? document.getElementById('bossFill').style.width : '',
      cls: bar.className, bodyClass: document.body.className,
    };
  },
  bossMapList: () => (game.bosses ? game.bosses.mapList() : null),
  bossSkillsDom: () => ({
    storm: document.getElementById('spellStorm') ? !document.getElementById('spellStorm').classList.contains('locked') : null,
    lance: document.getElementById('spellLance') ? !document.getElementById('spellLance').classList.contains('locked') : null,
    btn1: document.getElementById('btnSkill1') ? !document.getElementById('btnSkill1').classList.contains('hidden') : null,
    btn2: document.getElementById('btnSkill2') ? !document.getElementById('btnSkill2').classList.contains('hidden') : null,
  }),
  // put the quest line at a given stage so a boss can be reached in a test
  bossQuestPrep: (stage = 1) => {
    const q = game.quests;
    if (!q) return null;
    if (stage >= 1) { q.done = true; q.glide = true; q.bow = true; q.objectives = { talk: 1, lake: 1, fire: 1, altar: 3 }; q.ch2 = { state: 'active', o: { seals: 3, grove: 1, village: 1, warlord: 0 } }; }
    if (stage >= 2) { q.ch2 = { state: 'active', o: { seals: 3, grove: 1, village: 1, warlord: 0 } }; }
    if (stage >= 3) { q.ch2.state = 'done'; q.ch2.o.warlord = 1; q.ch3 = { state: 'active', o: { highland: 0, warlord: 0 } }; }
    if (stage >= 4) { q.ch3.state = 'done'; q.ch3.o = { highland: 1, warlord: 1 }; q.ch4 = { state: 'active', o: { abyss: 0, final: 0 } }; }
    if (stage >= 5) { q.ch4.state = 'done'; q.ch4.o = { abyss: 1, final: 1 }; }
    q.save();
    q.emit('change', q.snapshot());
    return { done: q.done, ch2: q.ch2.state, ch3: q.ch3.state, ch4: q.ch4.state };
  },
  bossGo: (id) => {
    const g = game, B = g.bosses;
    if (!B || !B.ents[id]) return null;
    const ent = B.ents[id], d = ent.def, p = g.player;
    if (B.transition) { B.transition = null; if (g.ui && g.ui.caveFade) g.ui.caveFade(0); }
    if (B.inDungeon && B.inDungeon !== id) { B.inDungeon = null; B.mapRev++; }
    if (id !== 'frost' && g.cave && g.cave.inside) { g.cave.leave(g); g.updateRegion(1); }
    if (d.id === 'frost') {
      if (!(g.cave && g.cave.inside)) {
        let best = null;
        for (const q of g.cave.path) {
          const dd = Math.hypot(q.x - d.arena.x, q.z - d.arena.z);
          if (!best || dd < best.dd) best = { q, dd };
        }
        const s = Math.max(2, Math.min(g.cave.length - 1.5, (best && best.q.s !== undefined ? best.q.s : 124) - 5));
        g.cave.enter(g, { s });
        g.updateRegion(1);
      }
      const x = d.arena.x, z = d.arena.z + 5.4;
      const gy = g.cave.groundOverride(x, z);
      p.pos.set(x, (typeof gy === 'number' ? gy : 40.8) + 0.1, z);
      p.vel.set(0, 0, 0); p.onGround = true;
      p.yaw = Math.atan2(d.arena.x - x, d.arena.z - z);
      if (g.camRig) g.camRig.yaw = p.yaw + Math.PI;
      B.checkTriggers();
    } else if (d.gate && B.inDungeon !== id) {
      const gx = d.gate.x, gz = d.gate.z + 1.8;
      p.pos.set(gx, g.field.sample(gx, gz) + 0.1, gz);
      p.vel.set(0, 0, 0); p.onGround = true;
      p.yaw = Math.atan2(d.gate.x - gx, d.gate.z - gz);
      B.interact(p.pos);
      for (let i = 0; i < 90 && B.transition; i++) B.update(1 / 60, { active: true });
      B.checkTriggers();
    } else {
      const x = d.arena.x, z = d.arena.z + 5.5;
      const y = B.arenaY(d, x, z);
      p.pos.set(x, y + 0.1, z);
      p.vel.set(0, 0, 0); p.onGround = true;
      p.yaw = Math.atan2(d.arena.x - x, d.arena.z - z);
      if (g.camRig) g.camRig.yaw = p.yaw + Math.PI;
      B.checkTriggers();
    }
    g.updateRegion(1);
    return {
      id, state: ent.state, inDungeon: B.inDungeon, pos: p.pos.toArray().map((v) => +v.toFixed(1)),
      cinema: !!(g.cinematic && g.cinematic.active),
      caption: (document.querySelector('#cineCaption .ct') || {}).textContent || '',
      sub: (document.querySelector('#cineCaption .cs') || {}).textContent || '',
    };
  },
  bossAim: (id) => {
    const g = game, B = g.bosses;
    if (!B) return null;
    let part = null, bid = id;
    if (typeof id === 'string' && id.includes(':')) { const pr = id.split(':'); bid = pr[0]; part = pr[1]; }
    const b = bid ? B.ents[bid] : (B.fightBoss() || B.activeBoss());
    if (!b) return null;
    const p = g.player;
    if (part && b.pillars) {
      const pl = b.pillars[Number(part.replace('p', ''))];
      if (pl) {
        const tx = pl.x, ty = pl.y + 2.6, tz = pl.z;
        g.camera.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z);
        g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld();
        p.yaw = Math.atan2(tx - p.pos.x, tz - p.pos.z);
        return { x: +tx.toFixed(1), y: +ty.toFixed(1), z: +tz.toFixed(1), d: +Math.hypot(tx - p.pos.x, tz - p.pos.z).toFixed(1), pillar: true, alive: pl.alive };
      }
    }
    // a clone first if one hovers closer than the source
    if (B.cloneList && B.cloneList.length) {
      let best = null, bd = 1e9;
      for (const c of B.cloneList) { if (c.dead) continue; const dd = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); if (dd < bd) { bd = dd; best = c; } }
      if (best) {
        const tx = best.pos.x, ty = best.pos.y + 1.2, tz = best.pos.z;
        g.camera.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z);
        g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld();
        return { x: +tx.toFixed(1), z: +tz.toFixed(1), d: +Math.hypot(tx - p.pos.x, tz - p.pos.z).toFixed(1), clone: true };
      }
    }
    const tx = b.pos.x, ty = b.pos.y + 2.3, tz = b.pos.z;
    g.camera.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z);
    g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld();
    p.yaw = Math.atan2(tx - p.pos.x, tz - p.pos.z);
    return { x: +tx.toFixed(1), y: +ty.toFixed(1), z: +tz.toFixed(1), d: +Math.hypot(tx - p.pos.x, tz - p.pos.z).toFixed(1), hp: +b.hp.toFixed(1), state: b.state };
  },
  bossCastSkill: (id) => (game.bosses ? game.bosses.castSkill(id) : false),
  bossUnlock: (id) => (game.bosses ? game.bosses.unlockSkill(id) : null),
  bossStep: (sec = 1, o = {}) => {
    const g = game, B = g.bosses, T = window.__magic.THREE, dt = 1 / 60;
    if (!B) return null;
    const n = Math.max(1, Math.round(sec * 60));
    if (!o.bow && g.bow && g.bow.equipped) g.bow.toggle(false);
    for (let i = 0; i < n; i++) {
      if (g.cinematic && g.cinematic.active && !o.holdCinema) g.cinematic.update(dt);
      if (o.aim && !o.bow) window.__magic.bossAim(o.aim === true ? null : o.aim);
      g.input.move.x = 0; g.input.move.z = 0; g.input.sprint = false;
      if (o.move) { g.camRig.yaw = 0; g.input.move.x = o.move.x || 0; g.input.move.z = o.move.z || 0; g.input.sprint = !!o.sprint; }
      if (o.dodge) {
        const p = g.player.pos;
        let best = null;
        for (const tg of B.telegraphs) {
          if (tg.dmg <= 0) continue;
          const dd = Math.hypot(p.x - tg.x, p.z - tg.z);
          if (dd < tg.r + 0.8 && (!best || dd < best.dd)) best = { tg, dd, dx: p.x - tg.x, dz: p.z - tg.z };
        }
        if (best) {
          const l = Math.hypot(best.dx, best.dz) || 1;
          g.camRig.yaw = 0;
          g.input.move.x = best.dx / l; g.input.move.z = -best.dz / l; g.input.sprint = true;
        }
      }
      if (o.fire && g.magic.cooldown <= 0 && (i % (o.fireEvery || 30)) === 0) {
        if (o.aim) window.__magic.bossAim(o.aim === true ? null : o.aim);
        g.input.firePressed = true;
      }
      if (o.meteor && g.magic.meteorCooldown <= 0 && (i % (o.meteorEvery || 240)) === 0) {
        const b = B.fightBoss();
        if (b) {
          g.magic.castMeteor(new T.Vector3(b.pos.x, b.pos.y, b.pos.z));
          g.player.meteorSeen = true;
          g.magic.meteorCooldown = 0.4; g.meteorCdBase = 9;
        }
      }
      if (o.skill1 && i === 0) g.input.skill1Pressed = true;
      if (o.skill2 && i === 0) g.input.skill2Pressed = true;
      if (o.bow) {
        if (!g.bow.equipped) g.bow.toggle(true);
        if (o.aim) window.__magic.bossAim(o.aim === true ? null : o.aim);
        if ((i % (o.bowEvery || 42)) === 0) g.bow.fire();
        g.bow.update(dt, { active: true, paused: false, aimHeld: false });
      }
      g.handleMagic(false, dt);
      g.player.update(dt, g.input, g.camRig);
      g.magic.update(dt);
      if (g.quests && (i % 15) === 0) { g.quests._t = 0; g.quests.update(0.3, g.player, { materials: g.materials, bandits: g.bandits }); }
      B.update(dt, { active: true, paused: false });
      if (o.companions && g.companions) g.companions.update(dt, { active: true, paused: false, camera: g.camera, playerPos: g.player.pos, night: 0 });
      if (o.heal) { g.hp = g.hpMax; if (g.ui && g.ui.setHp) g.ui.setHp(g.hp, g.hpMax); }
      g.time += dt;
      g.input.endFrame();
      if (o.until && B.ents[o.until] && (B.ents[o.until].state === 'dead' || (o.untilDying && B.ents[o.until].state === 'dying'))) break;
      if (o.untilState && B.ents[o.untilState.id] && B.ents[o.untilState.id].state === o.untilState.state) break;
    }
    g.input.move.x = 0; g.input.move.z = 0;
    return window.__magic.bossState();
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
