// Asel, the last keeper of the ember oath. A camp at the crossroads, and the
// body that speaks the dialogue graph (dialogue.js) — the graph keeps the
// memory of this player, the camp keeps the fire.
import * as THREE from '../vendor/three.module.min.js';
import { PLACES } from './roads.js';
import { buildHumanoid } from './humanoid.js';
import { t as tr } from './i18n.js';
import { Dialogue, heroFromStore } from './dialogue.js';

const CAMP = { x: PLACES.camp.x + 6, z: PLACES.camp.z + 4 };

export class NPC {
  constructor(scene, field, camera, player, ui, game = null) {
    this.scene = scene;
    this.field = field;
    this.player = player;
    this.ui = ui;
    this.camera = camera;
    this.game = game;
    this.name = '아셀';
    this.title = '잿불의 마지막 수호자';
    this.talking = false;
    this.cooldown = 0;
    this.quests = null;
    this.suppressPrompt = false;
    this.hidden = false;
    this.talkRadius = 4.2;
    // the graph reads the world lazily, so a talk after a reload still knows
    // the name, the element and everything the mage has done since
    this.dialogue = new Dialogue({
      hero: () => this.heroInfo(),
      world: () => this.worldFacts(),
    });

    const y = field.sample(CAMP.x, CAMP.z);
    this.pos = new THREE.Vector3(CAMP.x, y, CAMP.z);

    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    scene.add(this.root);

    // ---- the keeper: older, grey, wrapped in dark wool
    this.rig = buildHumanoid({
      cloth: 0x4a4438, clothDark: 0x2f2c26, gold: 0x8a7038, skin: 0xc59f80,
      hair: 0x6b6560, height: 1.74, hood: true, robe: true, build: 1.02,
      leather: 0x3a2e22, steel: 0x8d9298, detail: 0.5,
    });
    this.root.add(this.rig.root);
    this.rig.spine.rotation.x = 0.03;

    // staff planted in the ground
    const staff = new THREE.Group();
    this.staff = staff;
    const wood = new THREE.MeshStandardMaterial({ color: 0x3f2e22, roughness: 0.9 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 2.0, 8), wood);
    shaft.position.y = 1.0;
    shaft.castShadow = true;
    staff.add(shaft);
    const coal = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({
      color: 0xff7a28, emissive: 0xff5a12, emissiveIntensity: 3.2, roughness: 0.3,
    }));
    coal.position.y = 2.0;
    staff.add(coal);
    const coalLight = new THREE.PointLight(0xff7a28, 3.4, 9, 2);
    coalLight.position.y = 2.0;
    staff.add(coalLight);
    staff.position.set(0.34, 0, 0.12);
    staff.rotation.z = -0.06;
    this.root.add(staff);
    this.coalLight = coalLight;

    // ---- camp: stone ring, fire, tent, banner
    this.buildCamp(y);

    this.talkRadius = 4.2;
    this.anim = Math.random() * 10;
  }

  buildCamp(y) {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6a655d, roughness: 0.95, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.85 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x5a4a33, roughness: 0.95, side: THREE.DoubleSide });

    // fire ring
    const ring = new THREE.Group();
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const r = 0.62 + Math.random() * 0.12;
      const s = 0.12 + Math.random() * 0.09;
      const g = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
      g.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
      g.scale.y = 0.6;
      g.rotation.set(Math.random(), Math.random(), Math.random());
      g.castShadow = true; g.receiveShadow = true;
      ring.add(g);
    }
    // charred logs
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.62, 6), woodMat);
      log.position.set(Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12);
      log.rotation.set(Math.cos(a) * 1.2, a, Math.sin(a) * 1.2);
      log.castShadow = true;
      ring.add(log);
    }
    ring.position.y = 0;
    this.root.add(ring);

    // campfire light + flame billboards
    this.fireLight = new THREE.PointLight(0xff8a3a, 26, 16, 2);
    this.fireLight.position.set(0, 0.55, 0);
    this.fireLight.castShadow = false;
    this.root.add(this.fireLight);

    const flameTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(32, 34, 2, 32, 34, 32);
      grd.addColorStop(0, 'rgba(255,255,230,1)');
      grd.addColorStop(0.35, 'rgba(255,190,90,0.95)');
      grd.addColorStop(0.7, 'rgba(255,96,20,0.5)');
      grd.addColorStop(1, 'rgba(120,20,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.flames = [];
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      }));
      sp.position.set((Math.random() - 0.5) * 0.22, 0.32 + Math.random() * 0.12, (Math.random() - 0.5) * 0.22);
      sp.scale.setScalar(0.45 + Math.random() * 0.25);
      this.root.add(sp);
      this.flames.push({ sp, phase: Math.random() * 6.28 });
    }

    // tent: two poles and a cloth shell
    const tent = new THREE.Group();
    const tentGeo = new THREE.ConeGeometry(1.5, 2.0, 7, 1, true);
    const tentMesh = new THREE.Mesh(tentGeo, clothMat);
    tentMesh.position.y = 0.95;
    tentMesh.rotation.y = 0.5;
    tentMesh.castShadow = true;
    tentMesh.receiveShadow = true;
    tent.add(tentMesh);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 6), woodMat);
    pole.position.y = 1.1;
    tent.add(pole);
    tent.position.set(-2.6, 0, 1.6);
    this.root.add(tent);

    // banner on a pole
    const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 3.0, 6), woodMat);
    bannerPole.position.set(2.2, 1.5, -1.0);
    bannerPole.castShadow = true;
    this.root.add(bannerPole);
    const bannerMat = new THREE.MeshStandardMaterial({ color: 0x7a3f32, roughness: 0.92, side: THREE.DoubleSide });
    this.banner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5, 6, 8), bannerMat);
    this.banner.position.set(2.66, 2.2, -1.0);
    this.banner.castShadow = false;
    this.root.add(this.banner);
    this.bannerBase = this.banner.geometry.getAttribute('position').array.slice();

    // a small stack of supply crates
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), woodMat);
      b.position.set(-1.6 + i * 0.14, 0.21 + i * 0.36, -1.2 + (i % 2) * 0.2);
      b.rotation.y = i * 0.4;
      b.castShadow = true; b.receiveShadow = true;
      this.root.add(b);
    }
  }

  // the companion Asel walks with the mage: the camp body stands back until he returns
  setHidden(on) {
    this.hidden = !!on;
    this.rig.root.visible = !this.hidden;
    if (this.staff) this.staff.visible = !this.hidden;
    if (this.coalLight) this.coalLight.visible = !this.hidden;
    this.talkRadius = this.hidden ? 0 : 4.2;
    if (this.hidden) this.talking = false;
  }

  update(dt, player, ui, camRig) {
    this.anim += dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.hidden) return;
    const t = this.anim;

    // face the player when close
    const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    const want = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    let diff = want - this.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (d < 14) this.root.rotation.y += diff * Math.min(1, 2.4 * dt);

    // breathing + staff hand
    this.rig.spine.rotation.x = 0.03 + Math.sin(t * 1.1) * 0.012;
    this.rig.head.rotation.y = Math.sin(t * 0.37) * 0.14;
    this.rig.armR.shoulder.rotation.x = -0.35 + Math.sin(t * 0.9) * 0.03;

    // fire flicker
    const fl = 0.75 + Math.sin(t * 9.1) * 0.12 + Math.sin(t * 3.3) * 0.13;
    this.fireLight.intensity = 26 * fl;
    this.coalLight.intensity = 3.0 + Math.sin(t * 2.2) * 0.5;
    for (const f of this.flames) {
      const k = 0.85 + Math.sin(t * 7 + f.phase) * 0.2;
      f.sp.scale.setScalar((0.42 + 0.2 * (0.5 + 0.5 * Math.sin(t * 6 + f.phase))) * k);
      f.sp.position.y = 0.3 + 0.08 * (0.5 + 0.5 * Math.sin(t * 5.3 + f.phase));
    }
    // banner flutter
    const bp = this.banner.geometry.getAttribute('position');
    const base = this.bannerBase;
    for (let i = 0; i < bp.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const w = (x + 0.45) * 0.5;
      bp.setZ(i, Math.sin(t * 2.6 + y * 2.2 + x * 3) * 0.14 * w);
    }
    bp.needsUpdate = true;

    // interaction prompt
    if (this.suppressPrompt) return;
    const near = d < this.talkRadius && !this.talking;
    if (near && !this.ui.dialogOpen) {
      this.ui.showPrompt(tr('npc.asel.prompt'), tr('npc.prompt.action'));
    } else if (!this.ui.dialogOpen) {
      this.ui.showPrompt(null);
    }
  }

  // ------------------------------------------------------------ the memory
  get mem() { return this.dialogue.mem; }

  heroInfo() {
    const g = this.game;
    const p = g && g.prologue;
    if (p && p.data) return { name: p.data.name || '', element: p.element };
    return heroFromStore();
  }

  // what the valley looks like right now: the camps, the map, chapter one
  worldFacts() {
    const g = this.game;
    const q = this.quests || (g && g.quests);
    const chapter = q ? {
      talkDone: q.talkDone, lakeDone: q.lakeDone, fireDone: q.fireDone,
      altarLit: q.objectives.altar, ready: q.readyForTrial, done: q.done,
      fireSeen: !!this.player.castFireballSeen, meteorSeen: !!this.player.meteorSeen,
    } : {};
    let camps = { cleared: 0, total: 0 };
    if (g && g.bandits) {
      const snap = g.bandits.snapshot();
      camps = { cleared: snap.camps.filter((c) => c.cleared).length, total: snap.camps.length };
    }
    let places = { found: 1, total: 10 };
    if (g && g.map) {
      places = { found: g.map.found.size, total: (g.landmarks || []).length || 10 };
    }
    // M4 · 동료: the trust and whether Asel already walks at the mage's side
    const companion = g && g.companions ? g.companions.dialogueState('asel') : null;
    return { camps, places, chapter, companion };
  }

  interact() {
    if (this.hidden || this.talking) return null;
    this.talking = true;
    return this.dialogue.start();
  }

  choose(id) {
    const view = this.dialogue.pick(id);
    if (!view) this.talking = false;
    return view;
  }

  endTalk() {
    this.talking = false;
    this.dialogue.end();
  }

}
