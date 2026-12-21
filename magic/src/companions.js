// M4 · 동료 신뢰도와 파티 합류 — AETHERIA
//
// Four companions walk the Arden valley before they ever walk beside the mage:
//
//   아셀   (asel)    잿불의 마지막 수호자 · 원거리 화염 마법 지원 — 잿불의 야영지 (the NPC at the fire)
//   쇠돌   (soedol)  떠돌이 장인 · 근접 전사(망치와 방패) — 왕의 길 남쪽 길가
//   연우   (yeonu)   방랑 상인 · 원거리 궁수 — 버들개 길목
//   초롱   (chorong) 숲의 약초꾼 · 치유와 보호막 — 숯골의 약초 좌판 (the town's herbalist)
//
// Every one of them keeps a trust score (0~100) in localStorage
// 'aetheria.companions'. Trust rises from real play: the daily talk, the
// answers that fit what they believe (Asel's vow and promise), a small gift
// (their favourite material, or silver), buying herbs from Chorong, the
// visitors' gifts echoed back at the homestead, chapter one crossed, the first
// roof raised, and each bandit camp driven off the roads. Every rise shows a
// toast with the number and chimes; the save survives a reload.
//
// At trust 50 (신뢰) a companion may join the party — up to two walk with the
// mage at once. The chosen ones are real 3D bodies (buildHumanoid rig + their
// own staff / warhammer and shield / bow and quiver / herb basket and healer's
// crook): they take a formation place behind either shoulder, keep to the land
// (slope, blockers, other bodies), return at a blink when left behind, wait at
// the cave mouth while the mage is under the rock, and hold still under the
// title, a cutscene, a menu or a dialog. In a fight they do the work of their
// trade: Asel looses ember bolts, Yeonu's arrows fly, Soedol charges and
// swings, Chorong mends wounds and lays a shield that really absorbs a blow.
//
// The AI is a small explicit state machine (`ent.ai.state` plus `this.command`
// and per-companion `stance`) so that the next milestone — 맹공 · 방벽 · 집중 ·
// 후퇴 · 마법 지원 — only has to call `companions.setCommand(id)` and read the
// modifiers in `COMMANDS` without touching the follow or combat code.
import * as THREE from '../vendor/three.module.min.js';
import { buildHumanoid } from './humanoid.js';
import { t } from './i18n.js';
import { sfx } from './sfx.js';
import { WORLD } from './world.js';
import { heroFromStore } from './dialogue.js';

export const COMPANION_IDS = ['asel', 'soedol', 'yeonu', 'chorong'];
export const TRUST_JOIN = 50;
export const MAX_PARTY = 2;
export const TRUST_DAILY_TALK = 8;
export const TRUST_DEEP_CHOICE = 4;
export const TRUST_GIFT = 12;
export const TRUST_CHAPTER = 12;
export const TRUST_ESTATE = 10;
export const TRUST_CAMP = 8;
export const TRUST_VISITOR = 6;
export const TRUST_SHOP = 3;

const STORE = 'aetheria.companions';

// ---------------------------------------------------------------- commands
// 지령 — the five orders the keeper gives the party, plus free action.
//
// Each order is a maintained stance with its own numbers, its own sustained
// duration and its own cooldown, which begins when the order ends. On top of
// that one shared switch cooldown (SWITCH_CD) keeps the party from being spun
// from one order into another every frame. `free` never cools down.
//
//   assault  the line breaks forward: ×1.35 damage, ×0.68 attack interval, the
//            formation moves AHEAD of the keeper — and enemy bolts knock the
//            charging bodies about (stagger), which is the price of the charge.
//   bulwark  close escort inside 1.8 m: the keeper takes ×0.70 damage, the gang
//            is taunted onto the shield wall, Chorong's shield comes quicker.
//   focus    one marked enemy: companions only strike that body, +25% on it.
//   retreat  weapons down, the party falls back behind the keeper, +35% pace
//            and the keeper's life mends while they withdraw.
//   support  the casters' trade at full speed: ×0.58 cooldowns, +35% healing,
//            +35% spell reach, and the keeper's own fire comes 15% sooner.
export const SWITCH_CD = 3.0;
export const COMMAND_IDS = ['free', 'assault', 'bulwark', 'focus', 'retreat', 'support'];
export const COMMANDS = {
  free: {
    id: 'free', icon: '✦', hex: '#d8c9ae', color: 0xd8c9ae, ring: 0xc9a35c, form: 'shoulder',
    dur: 0, cd: 0, damage: 1.0, cooldown: 1.0, heal: 1.0, guard: 1.0, speed: 1.0, range: 1.0, fire: 1.0,
  },
  assault: {
    id: 'assault', icon: '⚔', hex: '#ff8a3c', color: 0xff8a3c, ring: 0xff6a24, form: 'vanguard',
    dur: 18, cd: 14, damage: 1.35, cooldown: 0.68, heal: 0.9, guard: 1.0, speed: 1.12, range: 1.0, fire: 1.0,
    detect: 1.3, stagger: 0.85,
  },
  bulwark: {
    id: 'bulwark', icon: '🛡', hex: '#8fc2ff', color: 0x8fc2ff, ring: 0x8fc2ff, form: 'close',
    dur: 22, cd: 12, damage: 0.78, cooldown: 1.12, heal: 1.2, guard: 1.0, speed: 0.94, range: 1.0, fire: 1.0,
    taunt: 9.5, playerGuard: 0.70, shieldCd: 0.85,
  },
  focus: {
    id: 'focus', icon: '◎', hex: '#ffd45a', color: 0xffd45a, ring: 0xffd45a, form: 'shoulder',
    dur: 16, cd: 10, damage: 1.18, cooldown: 0.92, heal: 1.0, guard: 1.0, speed: 1.0, range: 1.15, fire: 1.0,
    mark: 1.25,
  },
  retreat: {
    id: 'retreat', icon: '↩', hex: '#8fd6a8', color: 0x8fd6a8, ring: 0x8fd6a8, form: 'rear',
    dur: 10, cd: 18, damage: 0.0, cooldown: 1.0, heal: 1.5, guard: 1.0, speed: 1.35, range: 1.0, fire: 1.0,
    regen: 2.6,
  },
  support: {
    id: 'support', icon: '✧', hex: '#b58cff', color: 0xb58cff, ring: 0xb58cff, form: 'shoulder',
    dur: 20, cd: 14, damage: 0.9, cooldown: 0.58, heal: 1.35, guard: 1.0, speed: 1.0, range: 1.35, fire: 0.85,
    shieldCd: 0.58,
  },
};
export const STANCES = ['auto', 'hold'];

export const COMP_DEFS = {
  asel: {
    id: 'asel', nameKey: 'npc.asel.name', titleKey: 'npc.asel.title',
    roleKey: 'companion.role.mage', traitKey: 'companion.trait.asel', icon: '✦', face: 'asel',
    host: 'npc', anchor: { x: 32, z: 70 }, pref: 'mana',
    detect: 19, range: 15, speed: 4.6, run: 9.4, attackCd: 1.75, dmg: 14,
    colors: { cloth: 0x4a4438, clothDark: 0x2f2c26, skin: 0xc59f80, hair: 0x6b6560, height: 1.74, hood: true, robe: true, build: 1.02 },
  },
  soedol: {
    id: 'soedol', nameKey: 'visitor.smith.name', titleKey: 'visitor.smith.title',
    roleKey: 'companion.role.warrior', traitKey: 'companion.trait.soedol', icon: '⚔', face: 'smith',
    host: 'own', anchor: { x: 24, z: 150 }, pref: 'iron',
    detect: 17, range: 0, speed: 4.5, run: 8.6, attackCd: 1.2, dmg: 18,
    colors: { cloth: 0x3a3b36, clothDark: 0x232521, skin: 0xb0825f, hair: 0x241c16, height: 1.76, hood: false, robe: false, build: 1.08 },
  },
  yeonu: {
    id: 'yeonu', nameKey: 'visitor.merchant.name', titleKey: 'visitor.merchant.title',
    roleKey: 'companion.role.archer', traitKey: 'companion.trait.yeonu', icon: '🏹', face: 'merchant',
    host: 'own', anchor: { x: -51, z: 182 }, pref: 'sun',
    detect: 22, range: 20, speed: 4.5, run: 9.2, attackCd: 1.45, dmg: 12,
    colors: { cloth: 0x3e4f63, clothDark: 0x263242, skin: 0xc8a27e, hair: 0x2b2119, height: 1.70, hood: false, robe: false, build: 1.0 },
  },
  chorong: {
    id: 'chorong', nameKey: 'npc.folk.charcoalShop.name', titleKey: 'npc.folk.charcoalShop.title',
    roleKey: 'companion.role.healer', traitKey: 'companion.trait.chorong', icon: '🌿', face: 'charcoalShop',
    host: 'town:charcoalShop', anchor: { x: -296.1, z: -155.2 }, pref: 'wood',
    detect: 0, range: 0, speed: 4.5, run: 9.2, attackCd: 0, dmg: 0,
    colors: { cloth: 0x4a5a44, clothDark: 0x2a3428, skin: 0xc49c7c, hair: 0x2f2620, height: 1.64, hood: false, robe: false, build: 1.0 },
  },
};

export function trustTier(v) {
  return v >= 75 ? 3 : v >= 50 ? 2 : v >= 25 ? 1 : 0;
}
export function tierKey(v) { return `companion.tier.${trustTier(v)}`; }

function dayKey(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function angleLerp(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function freshLog() {
  return { talks: 0, lastTalkDay: '', gifts: 0, lastGiftDay: '', asked: {}, shopGain: 0, lastShopDay: '' };
}

function freshData() {
  const trust = {}, log = {};
  for (const id of COMPANION_IDS) { trust[id] = 0; log[id] = freshLog(); }
  return { v: 1, trust, log, party: [], flags: { chapter: false, estate: false, camps: {} }, firstAt: 0, lastAt: 0 };
}

// ---------------------------------------------------------------- gear
function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0.05, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
}

function gearAsel(rig) {
  const wood = mat(0x3f2e22, { rough: 0.9 });
  const staff = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.8, 8), wood);
  shaft.position.y = 0.5; shaft.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 5, 12), mat(0x8a6a32, { rough: 0.48, metal: 0.6 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 1.34;
  const coal = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0),
    new THREE.MeshStandardMaterial({ color: 0xff7a28, emissive: 0xff5a12, emissiveIntensity: 3.2, roughness: 0.3 }));
  coal.position.y = 1.42;
  staff.add(shaft, ring, coal);
  staff.position.set(0, -0.06, 0.05);
  staff.rotation.x = 0.14;
  rig.armR.wrist.add(staff);
  return staff;
}

function gearSoedol(rig) {
  const wood = mat(0x5b4330, { rough: 0.9 });
  const leather = mat(0x5b4530, { rough: 0.95 });
  const steel = mat(0x8d9298, { rough: 0.45, metal: 0.65 });
  // the smith's apron, in the torso's own small frame (waist y=0, neck y=0.5)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.03), leather);
  apron.position.set(0, 0.22, 0.145); apron.castShadow = true;
  rig.spine.add(apron);
  const bib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.025), leather);
  bib.position.set(0, 0.45, 0.12);
  rig.spine.add(bib);
  // round shield on the left forearm
  const shield = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.045, 18), wood);
  disc.rotation.x = Math.PI / 2; disc.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 6, 20), steel);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), steel);
  boss.position.z = 0.03; boss.scale.z = 0.7;
  shield.add(disc, rim, boss);
  shield.position.set(0.02, -0.12, 0.12);
  rig.armL.wrist.add(shield);
  // the war-hammer in the right hand
  const hammer = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.78, 7), wood);
  shaft.position.y = 0.14; shaft.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.14, 0.14), steel);
  head.position.y = 0.55; head.castShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 8), steel);
  band.position.y = 0.42;
  hammer.add(shaft, head, band);
  hammer.position.set(0, -0.06, 0.05);
  hammer.rotation.x = 0.1;
  rig.armR.wrist.add(hammer);
  return hammer;
}

function gearYeonu(rig) {
  const s = rig.scale || 1;
  const straw = mat(0xc4a86a, { rough: 1, double: true });
  const wood = mat(0x5b4330, { rough: 0.9 });
  const leather = mat(0x5b4530, { rough: 0.95 });
  // a wide straw hat on the head's own frame (head is a ~0.1 m skull around origin)
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.185, 0.14, 14, 1, true), straw);
  hat.position.y = 0.115; hat.castShadow = true;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.018, 16, 1, true), straw);
  brim.position.y = 0.066;
  rig.head.add(hat, brim);
  // quiver across the back, arrows showing over the shoulder
  const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.46, 9), leather);
  quiver.position.set(0.12, 0.26, -0.17); quiver.rotation.x = -0.28; quiver.rotation.z = -0.22; quiver.castShadow = true;
  rig.spine.add(quiver);
  for (let i = 0; i < 3; i++) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), wood);
    a.position.set(0.12 + (i - 1) * 0.03, 0.54, -0.24 + (i - 1) * 0.02); a.rotation.x = -0.28;
    rig.spine.add(a);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.008), mat(0xd8cfbc, { rough: 0.95 }));
    f.position.set(0.12 + (i - 1) * 0.03, 0.72, -0.29 + (i - 1) * 0.02);
    rig.spine.add(f);
  }
  // the hunting bow carried in the left hand
  const bow = new THREE.Group();
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.017, 6, 18, Math.PI * 0.86), wood);
  arc.rotation.z = Math.PI / 2 - Math.PI * 0.43; arc.castShadow = true;
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.86, 4), mat(0xd9d2c2, { rough: 0.8 }));
  string.position.x = -0.34;
  bow.add(arc, string);
  bow.position.set(0.02, -0.08, 0.08);
  bow.rotation.y = Math.PI / 2;
  rig.armL.wrist.add(bow);
  void s;
  return bow;
}

function gearChorong(rig, root) {
  // the herbalist's satchel (woven basket) at the hip and a small crook
  const wicker = mat(0x8a6a3c, { rough: 0.95 });
  const basket = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.18, 10, 1, true), wicker);
  body.material.side = THREE.DoubleSide; body.castShadow = true;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 10), wicker);
  base.position.y = -0.085;
  basket.add(body, base);
  for (let i = 0; i < 3; i++) {
    const herb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0),
      new THREE.MeshStandardMaterial({ color: 0x5f8a4a, emissive: 0x2f5a22, emissiveIntensity: 0.5, roughness: 0.8 }));
    herb.position.set((i - 1) * 0.06, 0.08, (i % 2) * 0.04 - 0.02);
    basket.add(herb);
  }
  basket.position.set(0.2, 0.02, 0.06);
  rig.spine.add(basket);
  const crook = new THREE.Group();
  const wood = mat(0x4e3a26, { rough: 0.9 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.55, 7), wood);
  shaft.position.y = 0.42; shaft.castShadow = true;
  const leaf = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0),
    new THREE.MeshStandardMaterial({ color: 0x8fe07a, emissive: 0x3f9a3a, emissiveIntensity: 1.8, roughness: 0.35 }));
  leaf.position.y = 1.24;
  crook.add(shaft, leaf);
  crook.position.set(0, -0.06, 0.05);
  crook.rotation.x = 0.12;
  rig.armR.wrist.add(crook);
  void root;
  return crook;
}

// ---------------------------------------------------------------- the system
export class Companions {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.field = game.field;
    this.player = game.player;
    this.ui = game.ui;
    this.root = new THREE.Group();
    this.root.name = 'companions';
    this.scene.add(this.root);
    this.data = this.load();
    this.ents = {};
    this.shots = [];
    this.shield = { until: -1, absorb: 0, max: 0 };
    this.command = 'free';
    this.cmd = { id: 'free', left: 0, cd: {}, switchLeft: 0, switchedAt: -99 };
    this.focusTarget = null;
    this.cmdFx = {};
    this.focusMark = null;
    this.cmdHudAt = -99;
    this.commandStats = { switches: 0, byId: {}, expired: 0, refused: 0, staggers: 0, focused: 0 };
    this.boltTick = 0;
    this.talk = null;
    this.time = 0;
    this.inCave = false;
    this.needPlace = true;
    this.needShow = false;
    this.stats = { attacks: {}, hits: {}, damage: {}, kills: {}, heals: 0, healed: 0, shields: 0, damageTakenSaved: 0 };
    this.healHintAt = -99;
    this.tierHigh = game.tierName === 'high';
    this.detail = (game.tierName === 'low' || game.tierName === 'ultra') ? 0.35 : game.tierName === 'medium' ? 0.5 : 0.68;

    this.geoEmber = new THREE.SphereGeometry(0.11, 8, 6);
    this.matEmber = new THREE.MeshBasicMaterial({ color: 0xffa64a });
    this.geoArrow = new THREE.BoxGeometry(0.032, 0.032, 0.64);
    this.matArrow = new THREE.MeshStandardMaterial({ color: 0x9a7d52, roughness: 0.8 });

    this.build();
    this.buildCommandFx();
    this.restoreCommand();
    this.applyPartyToWorld(true);
    this.syncHud();
  }

  // ---------------------------------------------------------------- store
  load() {
    const base = freshData();
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && raw.v) {
        const d = { ...base, ...raw };
        d.trust = { ...base.trust, ...(raw.trust || {}) };
        d.party = Array.isArray(raw.party) ? raw.party.filter((x) => COMP_DEFS[x]) : [];
        if (d.party.length > MAX_PARTY) d.party = d.party.slice(0, MAX_PARTY);
        d.flags = { ...base.flags, ...(raw.flags || {}), camps: { ...((raw.flags && raw.flags.camps) || {}) } };
        d.log = {};
        for (const id of COMPANION_IDS) d.log[id] = { ...freshLog(), ...((raw.log && raw.log[id]) || {}), asked: { ...(((raw.log && raw.log[id]) || {}).asked || {}) } };
        return d;
      }
    } catch (e) { /* start fresh */ }
    return base;
  }

  save() {
    this.data.lastAt = Date.now();
    if (!this.data.firstAt) this.data.firstAt = this.data.lastAt;
    // the order the party is under rides along, with what is left of it
    this.data.command = this.command;
    this.data.commandLeft = +Math.max(0, this.cmd.left || 0).toFixed(2);
    this.data.commandCds = {};
    for (const id of COMMAND_IDS) this.data.commandCds[id] = +Math.max(0, this.cmd.cd[id] || 0).toFixed(2);
    this.data.commandSwitch = +Math.max(0, this.cmd.switchLeft || 0).toFixed(2);
    this.data.commandAt = Date.now();
    this.data.stances = { ...(this.data.stances || {}) };
    try { localStorage.setItem(STORE, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  }

  rec(id) { return this.data.log[id] || (this.data.log[id] = freshLog()); }
  trust(id) { return Math.max(0, Math.min(100, this.data.trust[id] || 0)); }
  active(id) { return this.data.party.includes(id); }
  def(id) { return COMP_DEFS[id] || null; }
  name(id) { const d = COMP_DEFS[id]; return d ? t(d.nameKey) : id; }
  commandMods() { return COMMANDS[this.command] || COMMANDS.free; }
  // M6 · everyone the party may strike: the road gangs and any guardian awake
  enemyList() {
    const g = this.game;
    const out = [];
    if (g.bandits && g.bandits.list) for (const b of g.bandits.list) out.push(b);
    if (g.bosses && g.bosses.targets) for (const b of g.bosses.targets()) out.push(b);
    return out;
  }
  setStance(id, stance, opts = {}) {
    const ent = this.ents[id];
    if (!ent || !STANCES.includes(stance)) return false;
    ent.stance = stance;
    if (!this.data.stances) this.data.stances = {};
    this.data.stances[id] = stance;
    this.save();
    if (!opts.silent && this.ui) {
      this.ui.hint(t(`command.stance.${stance}.hint`, { name: this.name(id) }), 2600);
      try { sfx.chime(stance === 'hold' ? 0.4 : 0.52); } catch (e) { /* ignore */ }
    }
    this.syncHud();
    return true;
  }

  // ---------------------------------------------------------------- 지령
  commandDef(id) { return COMMANDS[id] || COMMANDS.free; }
  commandMods() { return COMMANDS[this.command] || COMMANDS.free; }
  hasParty() { return this.data.party.length > 0; }
  commandLeft() { return this.command === 'free' ? 0 : Math.max(0, this.cmd.left || 0); }
  commandCdLeft(id) { return Math.max(0, this.cmd.cd[id] || 0); }
  /** the keeper's own guard while the wall holds (방벽) */
  playerGuard() { const d = this.commandMods(); return d.playerGuard || 1; }
  /** the keeper's own spell reuse while the casters work (마법 지원) */
  fireScale() { const d = this.commandMods(); return d.fire || 1; }

  // the saved order comes back after a reload, with the time it has left
  restoreCommand() {
    const d = this.data || {};
    const id = COMMANDS[d.command] ? d.command : 'free';
    const age = d.commandAt ? Math.max(0, (Date.now() - d.commandAt) / 1000) : 0;
    for (const k of COMMAND_IDS) {
      const left = Math.max(0, (Number((d.commandCds || {})[k]) || 0) - age);
      if (left > 0.05) this.cmd.cd[k] = left;
    }
    this.cmd.switchLeft = Math.max(0, (Number(d.commandSwitch) || 0) - age);
    if (id !== 'free') {
      const left = Math.max(0, (Number(d.commandLeft) || 0) - age);
      if (left > 0.05) {
        this.command = id;
        this.cmd.id = id;
        this.cmd.left = left;
      } else {
        this.command = 'free';
        if (COMMANDS[id]) this.cmd.cd[id] = Math.max(this.cmd.cd[id] || 0, COMMANDS[id].cd - age);
      }
    }
    this.cmd.id = this.command;
  }

  setCommand(id, opts = {}) {
    const def = COMMANDS[id];
    if (!def) return { ok: false, reason: 'none' };
    if (!this.hasParty()) return this.refuse('noParty', opts);
    if (id === this.command) {
      if (this.ui && !opts.silent) this.ui.hint(t('command.toast.again', { name: t(`command.${id}.name`) }), 1800);
      return { ok: false, reason: 'same', command: this.command };
    }
    if (!opts.force && this.cmdLive === false) return this.refuse('locked', opts);
    const sw = this.cmd.switchLeft || 0;
    if (sw > 0 && !opts.force) return this.refuse('switch', { left: sw, silent: opts.silent });
    const cd = this.cmd.cd[id] || 0;
    if (cd > 0 && !opts.force) return this.refuse('cd', { id, left: cd, silent: opts.silent });
    const prev = this.command;
    if (prev !== 'free' && COMMANDS[prev]) this.cmd.cd[prev] = COMMANDS[prev].cd;
    this.command = id;
    this.cmd.id = id;
    this.cmd.left = def.dur || 0;
    this.cmd.switchLeft = SWITCH_CD;
    this.cmd.switchedAt = this.game.time || 0;
    this.focusTarget = null;
    this.commandStats.switches++;
    this.commandStats.byId[id] = (this.commandStats.byId[id] || 0) + 1;
    if (id === 'focus') { this.pickFocus(); this.commandStats.focused++; }
    this.applyCommandFx(id);
    this.save();
    this.syncHud();
    if (this.ui && !opts.silent) {
      this.ui.showToast(t('command.toast.title', { name: t(`command.${id}.name`) }), t(`command.${id}.desc`), 3600);
    }
    return { ok: true, command: id, prev, left: +this.cmd.left.toFixed(1), cd: this.cmd.cd[id] || 0 };
  }

  /** the order has run its course and the party falls back on its own judgement */
  expireCommand() {
    const prev = this.command;
    if (prev === 'free') return;
    this.command = 'free';
    this.cmd.id = 'free';
    this.cmd.left = 0;
    this.cmd.cd[prev] = COMMANDS[prev] ? COMMANDS[prev].cd : 0;
    this.focusTarget = null;
    this.commandStats.expired++;
    this.applyCommandFx('free');
    this.save();
    this.syncHud();
    if (this.ui) this.ui.hint(t('command.toast.expire', { name: t(`command.${prev}.name`) }), 3000);
  }

  refuse(reason, opts = {}) {
    this.commandStats.refused++;
    const ui = this.ui;
    if (ui && !opts.silent) {
      let msg = t('command.toast.locked');
      if (reason === 'noParty') msg = t('command.toast.noParty');
      else if (reason === 'switch') msg = t('command.toast.switch', { s: Math.ceil(opts.left || 0) });
      else if (reason === 'cd') msg = t('command.toast.cooling', { name: t(`command.${opts.id}.name`), s: Math.ceil(opts.left || 0) });
      ui.hint(msg, 2300);
      try { sfx.alert(); } catch (e) { /* ignore */ }
    }
    return { ok: false, reason, ...opts, silent: undefined };
  }

  // ---------------------------------------------------------------- 지령 연출
  buildCommandFx() {
    const ringMat = (hex, additive) => new THREE.MeshBasicMaterial({
      color: hex, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    for (const id of COMPANION_IDS) {
      const grp = new THREE.Group();
      grp.visible = false;
      const arcs = new THREE.Group();
      const arcMat = ringMat(0xc9a35c, false);
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.80, 1.00, 20, 1, i * (Math.PI * 2 / 3), 1.02), arcMat);
        m.rotation.x = -Math.PI / 2;
        arcs.add(m);
      }
      const outer = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.19, 52), ringMat(0xc9a35c, true));
      outer.rotation.x = -Math.PI / 2;
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.62, 30), ringMat(0xc9a35c, true));
      halo.rotation.x = -Math.PI / 2; halo.position.y = 0.03;
      grp.add(arcs, outer, halo);
      grp.renderOrder = 4;
      arcs.renderOrder = 4;
      this.scene.add(grp);
      this.cmdFx[id] = { grp, arcs, arcMat, outerMat: outer.material, haloMat: halo.material, burst: 0, on: false };
    }
  }

  applyCommandFx(id) {
    const def = COMMANDS[id] || COMMANDS.free;
    const on = id !== 'free';
    for (const cid of COMPANION_IDS) {
      const fx = this.cmdFx[cid];
      if (!fx) continue;
      fx.arcMat.color.setHex(def.ring);
      fx.outerMat.color.setHex(def.ring);
      fx.haloMat.color.setHex(def.ring);
      fx.on = on;
      fx.burst = on ? 1 : 0.55;
    }
    if (!on) { if (this.focusMark) this.focusMark.visible = false; return; }
    // stand the ring under each walking body at once: the first frame of the order
    // already shows it, without waiting for the next update
    for (const cid of this.data.party) {
      const ent = this.ents[cid];
      const fx = this.cmdFx[cid];
      if (!ent || !fx) continue;
      fx.grp.visible = true;
      fx.grp.position.set(ent.x, ent.y + 0.08, ent.z);
      fx.arcMat.opacity = 0.92;
      fx.outerMat.opacity = 0.40;
      fx.haloMat.opacity = 0.16;
    }
    const c = new THREE.Color(def.color);
    for (const cid of this.data.party) {
      const ent = this.ents[cid];
      if (!ent) continue;
      if (this.game.magic) {
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          this.game.magic.particles.spawn(
            ent.x + Math.cos(a) * 0.8, ent.y + 0.15, ent.z + Math.sin(a) * 0.8,
            Math.cos(a) * 1.5, 1.3 + Math.random() * 1.1, Math.sin(a) * 1.5,
            c.r, c.g, c.b, 0.3, 0.72, -0.5, 1.3);
        }
      }
      if (id === 'assault' && this.game.dust) this.game.dust(ent.x, ent.y + 0.2, ent.z, 3);
    }
    try { sfx.command(id); } catch (e) { /* ignore */ }
  }

  updateCommandFx(dt) {
    const on = this.command !== 'free';
    const tt = this.time;
    for (const cid of COMPANION_IDS) {
      const fx = this.cmdFx[cid];
      const ent = this.ents[cid];
      if (!fx || !ent) continue;
      const show = on && this.active(cid) && ent.root.visible
        && (!this.game.camera || Math.hypot(this.game.camera.position.x - ent.x, this.game.camera.position.z - ent.z) < 34);
      fx.grp.visible = show;
      if (!show) continue;
      fx.grp.position.set(ent.x, ent.y + 0.08, ent.z);
      fx.burst = Math.max(0, fx.burst - dt * 1.5);
      const pulse = 0.5 + Math.sin(tt * 3.4 + ent.seed) * 0.5;
      fx.arcMat.opacity = 0.62 + 0.3 * pulse + fx.burst * 0.3;
      fx.outerMat.opacity = 0.16 + 0.22 * (1 - pulse) + fx.burst * 0.5;
      fx.haloMat.opacity = 0.07 + 0.09 * pulse;
      fx.arcs.rotation.y += dt * (this.command === 'bulwark' ? -0.9 : 1.5);
      const s = 1 + pulse * 0.08 + fx.burst * 0.4;
      fx.grp.scale.set(s, 1, s);
    }
  }

  // ---------------------------------------------------------------- 집중 표적
  /**
   * The body the party is told to break: the one the keeper struck last (the
   * gangs remember his fire), or else the most threatening of those engaged.
   */
  pickFocus() {
    const g = this.game;
    const b = g.bandits;
    const list = this.enemyList();
    const p = this.player;
    if (!p || !list.length) { this.focusTarget = null; return null; }
    let best = null, bd = Infinity;
    const last = b ? b.lastPlayerHitTarget : null;
    if (last && !last.dead && (g.time - ((b && b.lastPlayerHitAt) || -99)) < 6) best = last;
    if (!best) {
      for (const x of list) {
        if (x.dead) continue;
        const d = Math.hypot(x.pos.x - p.pos.x, x.pos.z - p.pos.z);
        if (d > 34) continue;
        const engaged = x.state === 'alert' || x.state === 'chase' || x.state === 'attack' || x.state === 'aim' || x.state === 'fight' || x.state === 'stagger';
        const score = d - (engaged ? 12 : 0);
        if (score < bd) { bd = score; best = x; }
      }
    }
    this.focusTarget = best;
    return best;
  }

  buildFocusMark() {
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd45a, transparent: true, opacity: 0.9, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 24), mat);
    ring.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), mat);
    cone.position.y = 0.34; cone.rotation.x = Math.PI;
    const cross = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 4, 1, Math.PI / 4, Math.PI * 2), mat);
    cross.rotation.x = -Math.PI / 2; cross.position.y = 0.02;
    grp.add(ring, cone, cross);
    grp.visible = false;
    this.scene.add(grp);
    this.focusMark = grp;
    this.focusMarkMat = mat;
  }

  updateFocus(dt) {
    const g = this.game;
    if (!this.focusMark) this.buildFocusMark();
    let tgt = this.focusTarget;
    if (!tgt || tgt.dead) {
      tgt = this.pickFocus();
      if (!tgt) {
        this.focusMark.visible = false;
        if (this.ui && (g.time - (this.focusHintAt || -99)) > 12) {
          this.focusHintAt = g.time;
          this.ui.hint(t('command.focus.none'), 2600);
        }
        return;
      }
    }
    this.focusTarget = tgt;
    this.focusMark.visible = true;
    this.focusMark.position.set(tgt.pos.x, tgt.pos.y + 2.5 + Math.sin(g.time * 2.6) * 0.07, tgt.pos.z);
    this.focusMark.rotation.y += dt * 1.7;
    if (this.focusMarkMat) this.focusMarkMat.opacity = 0.62 + Math.sin(g.time * 5.2) * 0.28;
  }

  focusName() {
    const b = this.focusTarget;
    if (!b || b.dead) return '';
    return t(b.nameKey) || '';
  }

  // ---------------------------------------------------------------- 지령의 결과
  /** damage one companion's blow carries, with the order and the marked body folded in */
  dmgFor(ent, b) {
    let dmg = ent.def.dmg * (this.commandMods().damage || 1);
    if (this.command === 'focus' && b && b === this.focusTarget && !b.dead) dmg *= COMMANDS.focus.mark;
    return dmg;
  }

  /** 맹공: enemy bolts find the charging bodies instead of the keeper */
  assaultBolts() {
    const g = this.game;
    const b = g.bandits;
    if (!b || !b.boltPool) return;
    for (const s of b.boltPool) {
      if (!s.live) continue;
      for (const cid of this.data.party) {
        const ent = this.ents[cid];
        if (!ent) continue;
        const d = Math.hypot(s.pos.x - ent.x, s.pos.y - (ent.y + 1.05), s.pos.z - ent.z);
        if (d > 0.8) continue;
        s.live = false;
        s.mesh.visible = false;
        try { b.puff(s.pos); } catch (e) { /* ignore */ }
        ent.stagger = Math.max(ent.stagger || 0, COMMANDS.assault.stagger);
        ent.windup = 0; ent.castKind = null;
        ent.cool = Math.max(ent.cool || 0, 0.45);
        this.commandStats.staggers++;
        if (g.magic) {
          for (let i = 0; i < 8; i++) {
            g.magic.particles.spawn(ent.x, ent.y + 1.2, ent.z,
              (Math.random() - 0.5) * 2.4, 1.2 + Math.random(), (Math.random() - 0.5) * 2.4,
              1.0, 0.42, 0.2, 0.26, 0.5, 0.8, 1.4);
          }
        }
        if (this.ui && (g.time - (this.staggerHintAt || -99)) > 9) {
          this.staggerHintAt = g.time;
          this.ui.hint(t('command.assault.stagger', { name: this.name(cid) }), 2200);
        }
        break;
      }
    }
  }

  /** 방벽: the shield wall calls the gang onto itself */
  bulwarkTaunt() {
    const g = this.game;
    const b = g.bandits;
    if (!b) return;
    const id = this.data.party.includes('soedol') ? 'soedol' : this.data.party[0];
    const ent = this.ents[id];
    if (!ent) return;
    b.taunt = { x: ent.x, z: ent.z, r: COMMANDS.bulwark.taunt, until: g.time + 0.35, id };
  }

  /** 후퇴: the keeper's breath comes back while the line falls away */
  retreatRegen(dt, def) {
    const g = this.game, p = this.player;
    if (!p || g.hp <= 0 || g.hp >= g.hpMax) return;
    const before = g.hp;
    g.hp = Math.min(g.hpMax, g.hp + (def.regen || 0) * dt);
    this.stats.healed = +((this.stats.healed || 0) + (g.hp - before)).toFixed(1);
    if (g.ui && g.ui.setHp) g.ui.setHp(g.hp, g.hpMax);
  }

  // ---------------------------------------------------------------- 지령 시계
  updateCommand(dt, live) {
    this.cmdLive = live;
    this.cmd.switchLeft = Math.max(0, (this.cmd.switchLeft || 0) - dt);
    for (const id of COMMAND_IDS) {
      const v = this.cmd.cd[id] || 0;
      if (v > 0) this.cmd.cd[id] = Math.max(0, v - dt);
    }
    if (this.command !== 'free') {
      if (live) {
        this.cmd.left -= dt;
        if (this.cmd.left <= 0) this.expireCommand();
      }
    }
    this.updateCommandFx(dt);
    if (this.command === 'focus') this.updateFocus(dt);
    else if (this.focusMark) this.focusMark.visible = false;
    if (!live) return;
    if (this.command === 'assault') this.assaultBolts();
    if (this.command === 'bulwark') this.bulwarkTaunt();
    const def = this.commandMods();
    if (def.regen) this.retreatRegen(dt, def);
  }

  // ---------------------------------------------------------------- formation
  /** where an order puts a companion around the keeper (fx = metres ahead) */
  formOffset(id) {
    const idx = Math.max(0, this.data.party.indexOf(id));
    const side = idx <= 0 ? -1 : 1;
    switch (this.command) {
      case 'assault': return { fx: 1.35, side: side * 1.95, run: true };
      case 'bulwark': return { fx: -1.15, side: side * 0.90, run: false };
      case 'retreat': return { fx: -3.45, side: side * 1.20, run: true };
      default: return { fx: -2.35, side: side * 1.55, run: false };
    }
  }

  // ---------------------------------------------------------------- rigs
  build() {
    const g = this.game;
    const f = this.field;
    const townNpc = g.towns && g.towns.npcs ? g.towns.npcs.find((n) => n.key === 'charcoalShop') : null;
    for (const id of COMPANION_IDS) {
      const def = COMP_DEFS[id];
      let rig = null, hostNpc = null, homeX = def.anchor.x, homeZ = def.anchor.z;
      if (def.host === 'town:charcoalShop' && townNpc) {
        hostNpc = townNpc;
        rig = townNpc.rig;
        homeX = townNpc.home ? townNpc.home.x : townNpc.x;
        homeZ = townNpc.home ? townNpc.home.z : townNpc.z;
        gearChorong(rig, rig.root);
      } else {
        rig = buildHumanoid({
          cloth: def.colors.cloth, clothDark: def.colors.clothDark, gold: 0x8a7038,
          skin: def.colors.skin, hair: def.colors.hair, height: def.colors.height,
          hood: !!def.colors.hood, robe: !!def.colors.robe, cloak: false,
          leather: 0x4a3626, steel: 0x8d9298, detail: this.detail, build: def.colors.build || 1.0,
        });
        try { rig.setEyeGlow(0); } catch (e) { /* ignore */ }
        if (id === 'asel') gearAsel(rig);
        else if (id === 'soedol') gearSoedol(rig);
        else if (id === 'yeonu') gearYeonu(rig);
        else gearChorong(rig, rig.root);
        this.root.add(rig.root);
      }
      const y = f.sample(homeX, homeZ);
      const ent = {
        id, def, rig, root: rig.root, hostNpc,
        homeX, homeZ, homeY: y, homeYaw: townNpc ? (townNpc.facing || 0) : Math.atan2(58 - homeX, 120 - homeZ),
        x: homeX, z: homeZ, y, yaw: townNpc ? (townNpc.facing || 0) : 0,
        phase: 0, seed: Math.random() * 10, cool: 0, windup: 0, windupMax: 1, castKind: null,
        target: null, targetAtCast: null, lastMove: 0, stuckT: 0,
        stance: (this.data.stances && this.data.stances[id]) || 'auto',
        stagger: 0,
        state: 'wait', healCool: 2.5, shieldCool: 4, ai: { state: 'wait', command: 'free', targetIdx: -1 },
      };
      if (!hostNpc) {
        rig.root.position.set(homeX, y, homeZ);
        rig.root.rotation.y = ent.yaw;
      }
      this.ents[id] = ent;
    }
    // the mage's own Asel: when the companion walks with him the camp body steps back
    if (this.active('asel') && g.npc && g.npc.setHidden) g.npc.setHidden(true);
    for (const id of COMPANION_IDS) {
      if (COMP_DEFS[id].host !== 'npc' && !this.ents[id].hostNpc) this.ents[id].root.visible = false;
    }
  }

  // the party in the saved file claims its bodies again after a reload
  applyPartyToWorld(initial = false) {
    const g = this.game;
    for (const id of COMPANION_IDS) {
      const ent = this.ents[id];
      if (!ent) continue;
      const on = this.active(id);
      if (ent.hostNpc) {
        ent.hostNpc.away = on;
        if (on) {
          ent.root.position.set(ent.x, ent.y, ent.z);
          ent.root.visible = true;
        } else {
          ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY; ent.yaw = ent.homeYaw;
          ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ);
          ent.root.rotation.y = ent.homeYaw;
        }
      } else if (id === 'asel') {
        if (g.npc && g.npc.setHidden) g.npc.setHidden(on);
        ent.root.visible = on;
      } else if (!on) {
        ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY; ent.yaw = ent.homeYaw;
        ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ);
        ent.root.rotation.y = ent.homeYaw;
        ent.root.visible = false;
      }
      if (on) ent.state = 'follow';
    }
    if (initial) this.needPlace = this.data.party.length > 0;
  }

  // ---------------------------------------------------------------- trust
  addTrust(id, n, reason = '', opts = {}) {
    const def = COMP_DEFS[id];
    if (!def || !n) return this.trust(id);
    const before = this.trust(id);
    const after = Math.max(0, Math.min(100, before + n));
    this.data.trust[id] = after;
    this.save();
    const delta = after - before;
    if (delta !== 0 && !opts.silent && this.ui) {
      const nm = t(def.nameKey);
      this.ui.showToast(t('companion.trust.title', { name: nm }),
        t('companion.trust.up', { name: nm, n: delta, trust: after, tier: t(tierKey(after)) }), 3600);
      try { sfx.chime(0.55); } catch (e) { /* ignore */ }
      if (before < TRUST_JOIN && after >= TRUST_JOIN) {
        this.ui.hint(t('companion.hint.join', { name: nm }), 4600);
      }
    }
    this.syncHud();
    return after;
  }

  addTrustAll(n, reason, silent = false) {
    let any = false;
    for (const id of COMPANION_IDS) {
      const before = this.trust(id);
      const after = Math.max(0, Math.min(100, before + n));
      if (after !== before) { this.data.trust[id] = after; any = true; }
    }
    if (!any) return false;
    this.save();
    if (this.ui && !silent) {
      this.ui.showToast(t(`companion.milestone.${reason}.title`), t(`companion.milestone.${reason}.sub`, { n }), 3800);
      try { sfx.chime(0.6); } catch (e) { /* ignore */ }
    }
    this.syncHud();
    return true;
  }

  // Asel's own graph (src/dialogue.js → npc.js): the daily talk and the deep answers
  onAselTalk() {
    const r = this.rec('asel');
    const today = dayKey();
    if (r.lastTalkDay === today) return 0;
    r.lastTalkDay = today;
    r.talks = (r.talks || 0) + 1;
    this.save();
    return this.addTrust('asel', TRUST_DAILY_TALK, 'talk');
  }

  onAselChoice(optId) {
    const deep = ['vow.kingdom', 'vow.survive', 'vow.unsure', 'promise', 'promise.keep'];
    if (!deep.includes(optId)) return 0;
    const r = this.rec('asel');
    if (r.asked[optId]) return 0;
    r.asked[optId] = 1;
    this.save();
    return this.addTrust('asel', TRUST_DEEP_CHOICE, 'choice');
  }

  // a visitor's gift at the homestead echoed back to its own companion
  onVisitorGift(visitorId) {
    const map = { asel: 'asel', smith: 'soedol', merchant: 'yeonu' };
    const id = map[visitorId];
    if (!id) return 0;
    return this.addTrust(id, TRUST_VISITOR, 'visitor');
  }

  onChapterOne(opts = {}) {
    if (this.data.flags.chapter) return false;
    this.data.flags.chapter = true;
    this.save();
    return this.addTrustAll(TRUST_CHAPTER, 'chapter', !!opts.silent);
  }

  onEstateBuilt(level) {
    if (!(level >= 1) || this.data.flags.estate) return false;
    this.data.flags.estate = true;
    this.save();
    return this.addTrustAll(TRUST_ESTATE, 'estate');
  }

  onCampCleared(campId) {
    if (!campId || this.data.flags.camps[campId]) return false;
    this.data.flags.camps[campId] = true;
    this.save();
    return this.addTrustAll(TRUST_CAMP, 'camp');
  }

  onShopBuy() {
    const r = this.rec('chorong');
    const today = dayKey();
    if (r.lastShopDay !== today) { r.lastShopDay = today; r.shopGain = 0; }
    if (r.shopGain >= 6) return 0;
    r.shopGain += TRUST_SHOP;
    this.save();
    return this.addTrust('chorong', TRUST_SHOP, 'shop');
  }

  // ---------------------------------------------------------------- party
  join(id, opts = {}) {
    const def = COMP_DEFS[id];
    if (!def) return { ok: false, reason: 'none' };
    if (this.active(id)) return { ok: true, already: true, party: [...this.data.party] };
    if (this.trust(id) < TRUST_JOIN) {
      if (this.ui && !opts.silent) {
        this.ui.showToast(t('companion.locked.title'),
          t('companion.locked.sub', { name: t(def.nameKey), trust: this.trust(id), need: TRUST_JOIN }), 3400);
      }
      return { ok: false, reason: 'trust', trust: this.trust(id) };
    }
    if (this.data.party.length >= MAX_PARTY) {
      if (this.ui && !opts.silent) {
        this.ui.showToast(t('companion.full.title'), t('companion.full.sub', { max: MAX_PARTY }), 3400);
      }
      return { ok: false, reason: 'full' };
    }
    this.data.party.push(id);
    this.save();
    const ent = this.ents[id];
    if (id === 'asel' && this.game.npc && this.game.npc.setHidden) this.game.npc.setHidden(true);
    if (ent) {
      ent.hostNpc && (ent.hostNpc.away = true);
      ent.state = 'follow'; ent.stance = 'auto'; ent.yaw = this.player.yaw || 0;
      ent.root.visible = true;
      ent.x = this.player.pos.x; ent.z = this.player.pos.z;
      this.placeBesidePlayer(id);
      this.summonEffect(id);
    }
    if (!opts.silent && this.ui) {
      this.ui.showToast(t('companion.joined.title', { name: this.name(id) }), t('companion.joined.sub'), 3800);
      try { sfx.chime(0.85); } catch (e) { /* ignore */ }
    }
    this.syncHud();
    return { ok: true, party: [...this.data.party] };
  }

  dismiss(id, opts = {}) {
    const def = COMP_DEFS[id];
    if (!def) return { ok: false, reason: 'none' };
    const i = this.data.party.indexOf(id);
    if (i < 0) return { ok: false, reason: 'notinparty' };
    this.data.party.splice(i, 1);
    this.save();
    const ent = this.ents[id];
    if (id === 'asel' && this.game.npc && this.game.npc.setHidden) this.game.npc.setHidden(false);
    if (ent) {
      ent.state = 'wait';
      if (ent.hostNpc) {
        ent.hostNpc.away = false;
        ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY; ent.yaw = ent.homeYaw;
        ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ);
        ent.root.rotation.y = ent.homeYaw;
        ent.hostNpc.rig.root.visible = true;
      } else if (id === 'asel') {
        ent.root.visible = false;
      } else {
        ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY; ent.yaw = ent.homeYaw;
        ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ);
        ent.root.rotation.y = ent.homeYaw;
      }
    }
    if (!opts.silent && this.ui) {
      this.ui.showToast(t('companion.left.title', { name: this.name(id) }), t('companion.left.sub'), 3600);
      try { sfx.chime(0.42); } catch (e) { /* ignore */ }
    }
    this.syncHud();
    return { ok: true, party: [...this.data.party] };
  }

  toggle(id) {
    return this.active(id) ? this.dismiss(id) : this.join(id);
  }

  summonEffect(id) {
    const ent = this.ents[id];
    if (!ent) return;
    if (this.game.spark) this.game.spark(ent.x, ent.y + 1.1, ent.z, 14, 1.2);
    try { sfx.chime(0.5); } catch (e) { /* ignore */ }
  }

  placeBesidePlayer(id) {
    const ent = this.ents[id];
    const p = this.player;
    if (!ent || !p) return;
    const off = this.formOffset(id);
    const pyaw = p.yaw || 0;
    const fx = Math.sin(pyaw), fz = Math.cos(pyaw);
    const rx = Math.cos(pyaw), rz = -Math.sin(pyaw);
    let x = p.pos.x + fx * off.fx + rx * off.side;
    let z = p.pos.z + fz * off.fx + rz * off.side;
    const y = this.field.sample(x, z);
    ent.x = x; ent.z = z; ent.y = y; ent.yaw = pyaw;
    ent.root.position.set(x, y, z);
    ent.root.rotation.y = pyaw;
    ent.root.visible = true;
    ent.stuckT = 0;
  }

  snapBeside(ent) {
    this.placeBesidePlayer(ent.id);
    if (this.game.dust) this.game.dust(ent.x, ent.y + 0.2, ent.z, 3);
  }

  snapPartyNearPlayer() {
    for (const id of this.data.party) {
      const ent = this.ents[id];
      if (!ent) continue;
      this.placeBesidePlayer(id);
      ent.root.visible = true;
      if (ent.hostNpc) ent.hostNpc.away = true;
    }
  }

  // ---------------------------------------------------------------- talk
  nearest(pos, r = 3.4) {
    let best = null, bd = r;
    for (const id of COMPANION_IDS) {
      const ent = this.ents[id];
      if (!ent) continue;
      const on = this.active(id);
      if (!on) {
        if (id === 'asel') continue;                    // the camp Asel keeps his own dialogue
        if (ent.hostNpc) continue;                      // Chorong at her stall is reached through the shop card
      }
      const d = Math.hypot(pos.x - ent.x, pos.z - ent.z);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  heroName() {
    const g = this.game;
    const p = g && g.prologue && g.prologue.data;
    // the open world has no Prologue object: the name comes from the save
    const nm = (p && p.name) || (heroFromStore() || {}).name || '';
    return nm || t('estate.keeper.fallback');
  }

  talkTo(id) {
    const def = COMP_DEFS[id];
    if (!def) return null;
    // Asel at his camp keeps his own chapter dialogue; Chorong at her stall is
    // reached through the shop card (the shop calls this directly)
    if (!this.active(id) && id === 'asel') return null;
    this.talk = { id, node: 'hello', extra: {} };
    const r = this.rec(id);
    const today = dayKey();
    r.talks = (r.talks || 0) + 1;
    let gained = 0;
    if (r.lastTalkDay !== today) { r.lastTalkDay = today; gained = TRUST_DAILY_TALK; }
    this.save();
    if (gained) this.addTrust(id, gained, 'talk');
    this.talk.extra = { gained };
    return this.view('hello');
  }

  view(node, extra) {
    const tk = this.talk;
    if (!tk) return null;
    const id = tk.id, def = COMP_DEFS[id];
    const nm = t(def.nameKey), tr = this.trust(id), tier = t(tierKey(tr));
    const r = this.rec(id);
    const base = { node, speaker: nm, title: t(def.titleKey), face: def.face, talks: r.talks || 1, text: '', options: [] };
    const ex = extra || tk.extra || {};
    if (node === 'hello') {
      let text = t(`companion.talk.${id}.hello`, { name: this.heroName() });
      text += '\n' + t('companion.talk.state', { name: nm, trust: tr, tier });
      if (ex.gained) text += '\n' + t('companion.talk.gain', { n: ex.gained, tier });
      base.text = text;
      const opts = [
        { id: 'ask', label: t('companion.talk.ask') },
        { id: 'gift', label: t('companion.talk.gift', { mat: t(`mat.${def.pref}.name`) }) },
      ];
      if (this.active(id)) opts.push({ id: 'leave', label: t('companion.talk.leave') });
      else if (tr >= TRUST_JOIN) opts.push({ id: 'join', label: t('companion.talk.join') });
      else opts.push({ id: 'locked', label: t('companion.btn.locked', { need: TRUST_JOIN }) });
      base.options = opts;
    } else if (node === 'ask') {
      base.text = t(`companion.talk.${id}.ask`, { name: this.heroName() }) + '\n' + t('companion.talk.state', { name: nm, trust: tr, tier });
      base.options = [
        { id: 'gift', label: t('companion.talk.gift', { mat: t(`mat.${def.pref}.name`) }) },
        { id: 'back', label: t('companion.talk.back') },
      ];
    } else if (node === 'gift') {
      const p = ex.paid || {};
      base.text = p.coins
        ? t('companion.gift.coin', { coins: p.coins, name: nm, n: TRUST_GIFT, trust: tr, tier })
        : t('companion.gift.done', { mat: p.mat || t(`mat.${def.pref}.name`), name: nm, n: TRUST_GIFT, trust: tr, tier });
      base.options = [
        { id: 'ask', label: t('companion.talk.ask') },
        { id: 'back', label: t('companion.talk.back') },
      ];
    } else if (node === 'giftNo') {
      base.text = t('companion.gift.today', { name: nm });
      base.options = [{ id: 'back', label: t('companion.talk.back') }];
    } else if (node === 'giftNone') {
      base.text = t('companion.gift.none', { coins: 12, mat: t(`mat.${def.pref}.name`) });
      base.options = [{ id: 'back', label: t('companion.talk.back') }];
    } else if (node === 'joined') {
      base.text = t(`companion.talk.${id}.joined`, { name: this.heroName() });
      base.options = [{ id: 'back', label: t('companion.talk.back') }];
    } else if (node === 'left') {
      base.text = t(`companion.talk.${id}.left`, { name: this.heroName() });
      base.options = [{ id: 'back', label: t('companion.talk.back') }];
    } else if (node === 'locked') {
      base.text = t('companion.talk.lock', { name: nm, trust: tr, need: TRUST_JOIN, tier });
      base.options = [{ id: 'back', label: t('companion.talk.back') }];
    }
    return base;
  }

  pick(optId) {
    const tk = this.talk;
    if (!tk) return null;
    if (optId === 'bye' || optId === 'close') { this.endTalk(); return null; }
    if (optId === 'ask') { tk.node = 'ask'; return this.view('ask'); }
    if (optId === 'back') { tk.node = 'hello'; return this.view('hello', {}); }
    if (optId === 'locked') { tk.node = 'locked'; return this.view('locked'); }
    if (optId === 'gift') return this.doGift();
    if (optId === 'join') {
      const res = this.join(tk.id);
      if (res.ok) { tk.node = 'joined'; return this.view('joined'); }
      tk.node = 'locked'; return this.view('locked');
    }
    if (optId === 'leave') {
      this.dismiss(tk.id);
      tk.node = 'left'; return this.view('left');
    }
    return this.view('hello', {});
  }

  doGift() {
    const tk = this.talk;
    if (!tk) return null;
    const id = tk.id, def = COMP_DEFS[id];
    const r = this.rec(id);
    const today = dayKey();
    if (r.lastGiftDay === today) { tk.node = 'giftNo'; return this.view('giftNo'); }
    const g = this.game;
    const matId = def.pref, matName = t(`mat.${matId}.name`);
    let paid = null;
    if (g.materials && (g.materials[matId] || 0) > 0) {
      g.materials[matId] -= 1;
      if (g.refreshBag) g.refreshBag();
      paid = { mat: matName, n: 1 };
    } else if ((g.coins || 0) >= 12) {
      g.coins -= 12;
      if (g.ui && g.ui.setPurse) g.ui.setPurse(g.coins, g.shards);
      paid = { coins: 12 };
    } else {
      tk.node = 'giftNone'; return this.view('giftNone');
    }
    r.gifts = (r.gifts || 0) + 1;
    r.lastGiftDay = today;
    this.save();
    this.addTrust(id, TRUST_GIFT, 'gift');
    tk.extra = { paid };
    tk.node = 'gift';
    return this.view('gift', { paid });
  }

  endTalk() {
    this.talk = null;
  }

  // ---------------------------------------------------------------- damage
  absorb(taken) {
    if (this.shield.until > this.game.time && this.shield.absorb > 0 && taken > 0) {
      const use = Math.min(this.shield.absorb, taken);
      this.shield.absorb -= use;
      this.stats.damageTakenSaved = +((this.stats.damageTakenSaved || 0) + use).toFixed(1);
      if (this.shield.absorb <= 0) this.shield.until = 0;
      const p = this.player;
      if (this.game.spark) this.game.spark(p.pos.x, p.pos.y + 1.1, p.pos.z, 6, 0.9);
      try { sfx.chime(0.35); } catch (e) { /* ignore */ }
      return Math.max(0, taken - use);
    }
    return taken;
  }

  hitBandit(b, dmg, ownerId, dir, kind = 'shot') {
    if (!b || b.dead) return false;
    b.lastHitBy = ownerId;
    try { b.takeHit(dmg, dir); } catch (e) { b.hp -= dmg; }
    const killed = !!b.dead;
    if (!killed) { try { b.lastHitBy = null; } catch (e) { /* ignore */ } }
    this.stats.hits[ownerId] = (this.stats.hits[ownerId] || 0) + 1;
    this.stats.damage[ownerId] = +((this.stats.damage[ownerId] || 0) + dmg).toFixed(1);
    if (killed) this.stats.kills[ownerId] = (this.stats.kills[ownerId] || 0) + 1;
    if (this.game.spark) this.game.spark(b.pos.x, b.pos.y + 1.05, b.pos.z, kind === 'melee' ? 8 : 5, kind === 'melee' ? 1.6 : 1.15);
    try { sfx.hit(kind === 'melee' ? 0.9 : 0.55); } catch (e) { /* ignore */ }
    return killed;
  }

  resolveMelee(ent) {
    const b = ent.targetAtCast || ent.target;
    ent.targetAtCast = null;
    if (!b || b.dead) return;
    const dx = b.pos.x - ent.x, dz = b.pos.z - ent.z;
    const d = Math.hypot(dx, dz);
    if (d > 3.1) return;
    const dmg = this.dmgFor(ent, b);
    const dir = new THREE.Vector3(dx / (d || 1), 0, dz / (d || 1));
    this.hitBandit(b, dmg, ent.id, dir, 'melee');
  }

  fireEmber(ent) {
    const b = ent.targetAtCast || ent.target;
    ent.targetAtCast = null;
    if (!b || b.dead) return;
    const sx = ent.x + Math.sin(ent.yaw) * 0.55, sy = ent.y + 1.42, sz = ent.z + Math.cos(ent.yaw) * 0.55;
    const mesh = new THREE.Mesh(this.geoEmber, this.matEmber);
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);
    this.shots.push({
      kind: 'ember', owner: ent.id, x: sx, y: sy, z: sz,
      tx: b.pos.x, ty: b.pos.y + 1.1, tz: b.pos.z, target: b,
      speed: 24, dmg: this.dmgFor(ent, b), life: 2.4, mesh, homing: true,
    });
    if (this.game.magic) {
      for (let i = 0; i < 5; i++) {
        this.game.magic.particles.spawn(sx, sy, sz,
          (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.6,
          1.6, 0.8, 0.3, 0.34, 0.3, -0.4, 1.1);
      }
    }
    try { sfx.crackle(0.35); } catch (e) { /* ignore */ }
  }

  fireArrow(ent) {
    const b = ent.targetAtCast || ent.target;
    ent.targetAtCast = null;
    if (!b || b.dead) return;
    const sx = ent.x + Math.sin(ent.yaw) * 0.6, sy = ent.y + 1.4, sz = ent.z + Math.cos(ent.yaw) * 0.6;
    const mesh = new THREE.Mesh(this.geoArrow, this.matArrow);
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);
    const d = Math.hypot(b.pos.x - sx, b.pos.z - sz);
    this.shots.push({
      kind: 'arrow', owner: ent.id, x: sx, y: sy, z: sz,
      tx: b.pos.x, ty: b.pos.y + 1.08, tz: b.pos.z, target: b,
      speed: 44, dmg: this.dmgFor(ent, b), life: 0.4 + d / 40, mesh, homing: false,
    });
    try { sfx.bowShot(); } catch (e) { /* ignore */ }
  }

  updateShots(dt) {
    const g = this.game;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.kind === 'ember' && s.target && !s.target.dead) {
        s.tx = s.target.pos.x; s.ty = s.target.pos.y + 1.1; s.tz = s.target.pos.z;
      }
      const dx = s.tx - s.x, dy = s.ty - s.y, dz = s.tz - s.z;
      const d = Math.hypot(dx, dy, dz) || 1e-6;
      const step = s.speed * dt;
      if (d <= step || s.life <= 0) {
        // arrives: does it find the body?
        const b = s.target;
        if (b && !b.dead) {
          const bd = Math.hypot(b.pos.x - s.x, b.pos.y + 1.05 - s.y, b.pos.z - s.z);
          if (bd < 1.9) this.hitBandit(b, s.dmg, s.owner, new THREE.Vector3(dx / d, 0, dz / d), s.kind);
        }
        this.removeShot(i);
        continue;
      }
      s.x += (dx / d) * step; s.y += (dy / d) * step; s.z += (dz / d) * step;
      if (s.mesh) {
        s.mesh.position.set(s.x, s.y, s.z);
        if (s.kind === 'arrow') s.mesh.lookAt(s.tx, s.ty, s.tz);
      }
      if (g.magic) {
        if (s.kind === 'ember' && Math.random() < 0.85) {
          g.magic.particles.spawn(s.x, s.y, s.z,
            (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7,
            1.7, 0.75, 0.25, 0.36, 0.3, 0, 1.5);
        } else if (s.kind === 'arrow' && Math.random() < 0.22) {
          g.magic.particles.spawn(s.x, s.y, s.z, 0, 0.15, 0, 0.9, 0.85, 0.65, 0.2, 0.18, 0, 1.8);
        }
      }
    }
  }

  removeShot(i) {
    const s = this.shots[i];
    if (s.mesh) {
      this.scene.remove(s.mesh);
      if (s.mesh.material && s.mesh.material !== this.matEmber && s.mesh.material !== this.matArrow) s.mesh.material.dispose();
    }
    this.shots.splice(i, 1);
  }

  // ---------------------------------------------------------------- healer
  healerTick(ent, dt) {
    const g = this.game, p = this.player;
    const cmd = this.commandMods();
    // a shield when the mage stands in a fight
    ent.shieldCool -= dt;
    const danger = this.enemyList().some((b) => !b.dead
      && (b.state === 'alert' || b.state === 'chase' || b.state === 'attack' || b.state === 'aim' || b.state === 'fight' || b.state === 'stagger')
      && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < 18);
    if (danger && this.shield.until < g.time && ent.shieldCool <= 0 && ent.windup <= 0) {
      const amount = Math.round(14 * (cmd.guard < 1 ? 1.15 : 1));
      this.shield = { until: g.time + 9, absorb: amount, max: amount };
      ent.shieldCool = 12 * (cmd.shieldCd || 1);
      ent.windup = 0.5; ent.windupMax = 0.5; ent.castKind = 'shield';
      this.stats.shields++;
      if (g.magic) {
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          g.magic.particles.spawn(p.pos.x + Math.cos(a) * 0.75, p.pos.y + 0.25, p.pos.z + Math.sin(a) * 0.75,
            Math.cos(a) * 0.4, 1.1 + Math.random() * 0.6, Math.sin(a) * 0.4,
            0.45, 1.0, 0.6, 0.34, 0.75, -0.4, 1.2);
        }
      }
      try { sfx.chime(0.5); } catch (e) { /* ignore */ }
      if (this.ui) this.ui.hint(t('companion.shield.hint', { name: this.name('chorong') }), 2600);
    }
    // mend a wound
    ent.healCool -= dt;
    if (ent.healCool <= 0 && g.hp > 0 && g.hp < g.hpMax * 0.82 && ent.windup <= 0) {
      const amount = Math.round(12 * (cmd.heal || 1));
      const before = g.hp;
      g.hp = Math.min(g.hpMax, g.hp + amount);
      if (g.ui && g.ui.setHp) g.ui.setHp(g.hp, g.hpMax);
      ent.healCool = 7 * (cmd.cooldown || 1);
      ent.windup = 0.5; ent.windupMax = 0.5; ent.castKind = 'heal';
      this.stats.heals++;
      this.stats.healed = +((this.stats.healed || 0) + (g.hp - before)).toFixed(1);
      if (g.magic) {
        for (let i = 0; i < 16; i++) {
          g.magic.particles.spawn(p.pos.x + (Math.random() - 0.5) * 0.9, p.pos.y + 0.2 + Math.random() * 1.2, p.pos.z + (Math.random() - 0.5) * 0.9,
            (Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4,
            0.4, 1.05, 0.55, 0.32, 0.7, -0.3, 1.3);
        }
      }
      try { sfx.chime(0.42); } catch (e) { /* ignore */ }
      if (g.time - this.healHintAt > 24 && this.ui) {
        this.healHintAt = g.time;
        this.ui.hint(t('companion.heal.hint', { name: this.name('chorong'), n: Math.round(g.hp - before) }), 2600);
      }
    }
  }

  // ---------------------------------------------------------------- moving
  moveToward(ent, tx, tz, dt, speed) {
    const g = this.game, f = this.field;
    const dx = tx - ent.x, dz = tz - ent.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.03) { ent.lastMove = 0; return; }
    const step = Math.min(speed * dt, d);
    let nx = ent.x + (dx / d) * step, nz = ent.z + (dz / d) * step;
    const y0 = f.sample(ent.x, ent.z);
    const ok = (x, z) => (f.sample(x, z) - y0) <= step * 1.3 + 0.1;
    if (!ok(nx, nz)) {
      if (ok(nx, ent.z)) nz = ent.z;
      else if (ok(ent.x, nz)) nx = ent.x;
      else { nx = ent.x; nz = ent.z; }
    }
    // do not wade into deep water
    if (f.sample(nx, nz) < WORLD.waterLevel - 0.35 && !(ent.hostNpc && ent.hostNpc.away === false)) {
      // stay on the bank unless the keeper is already swimming
      if (f.sample(this.player.pos.x, this.player.pos.z) > WORLD.waterLevel - 0.35) { nx = ent.x; nz = ent.z; }
    }
    // soft blockers (buildings, town walls, tree trunk, town keepers)
    const y = f.sample(nx, nz);
    const bl = this.player.blockers;
    if (bl && bl.length) {
      for (const b of bl) {
        if (b.y0 !== undefined && b.y1 !== undefined && (y + 0.6 < b.y0 || y > b.y1)) continue;
        const ox = nx - b.x, oz = nz - b.z;
        const bd = Math.hypot(ox, oz);
        const rr = (b.r || 0.6) + 0.32;
        if (bd < rr && bd > 1e-4) { const k = rr / bd; nx = b.x + ox * k; nz = b.z + oz * k; }
      }
    }
    // keep apart from the other companions
    for (const oid of COMPANION_IDS) {
      if (oid === ent.id) continue;
      const o = this.ents[oid];
      if (!o || !this.shown(oid)) continue;
      const ox = nx - o.x, oz = nz - o.z;
      const od = Math.hypot(ox, oz);
      if (od < 1.1 && od > 1e-3) { nx += (ox / od) * (1.1 - od); nz += (oz / od) * (1.1 - od); }
    }
    const rr = Math.hypot(nx, nz), lim = WORLD.radius - 16;
    if (rr > lim) { nx *= lim / rr; nz *= lim / rr; }
    const moved = Math.hypot(nx - ent.x, nz - ent.z);
    ent.x = nx; ent.z = nz;
    ent.lastMove = moved;
    if (moved > 0.002) {
      ent.phase += moved * 2.05;
      ent.yaw = angleLerp(ent.yaw, Math.atan2(dx, dz), Math.min(1, 8 * dt));
    }
  }

  shown(id) {
    const ent = this.ents[id];
    if (!ent) return false;
    if (this.active(id)) return true;
    if (COMP_DEFS[id].host === 'own' && !ent.hostNpc) return true;
    if (ent.hostNpc) return !ent.hostNpc.away;
    return false;
  }

  pose(ent, dt, walking, inCombat) {
    const r = ent.rig;
    const k8 = Math.min(1, 8 * dt);
    if (walking) {
      const sw = Math.sin(ent.phase) * 0.55;
      r.legL.hip.rotation.x = sw; r.legR.hip.rotation.x = -sw;
      r.legL.knee.rotation.x = Math.max(0, -sw) * 0.9; r.legR.knee.rotation.x = Math.max(0, sw) * 0.9;
      r.armL.shoulder.rotation.x = -sw * 0.42; r.armR.shoulder.rotation.x = sw * 0.42;
      r.spine.rotation.x = 0.06 + Math.sin(ent.phase * 2) * 0.02;
      r.spine.rotation.y *= 0.85;
      r.head.rotation.y *= 0.8;
    } else {
      const tt = this.time + ent.seed;
      r.legL.hip.rotation.x += (0 - r.legL.hip.rotation.x) * k8;
      r.legR.hip.rotation.x += (0 - r.legR.hip.rotation.x) * k8;
      r.legL.knee.rotation.x += (0 - r.legL.knee.rotation.x) * k8;
      r.legR.knee.rotation.x += (0 - r.legR.knee.rotation.x) * k8;
      r.armL.shoulder.rotation.x += ((0.03 + Math.sin(tt * 1.1) * 0.02) - r.armL.shoulder.rotation.x) * k8;
      r.armR.shoulder.rotation.x += ((0.03 - Math.sin(tt * 1.1) * 0.02) - r.armR.shoulder.rotation.x) * k8;
      r.spine.rotation.x = 0.04 + Math.sin(tt * 1.15) * 0.012;
      r.spine.rotation.y += (0 - r.spine.rotation.y) * k8;
      r.head.rotation.y = Math.sin(tt * 0.5) * 0.2;
    }
    if ((ent.stagger || 0) > 0) {
      const k = Math.min(1, ent.stagger / 0.55);
      r.spine.rotation.x = -0.3 * k;
      r.head.rotation.x = -0.22 * k;
      r.armL.shoulder.rotation.x = -1.05 * k;
      r.armR.shoulder.rotation.x = -0.85 * k;
    } else if (this.command === 'bulwark' && ent.id === 'soedol') {
      // the shield wall: the left arm comes up over the chest, the knees bend
      r.armL.shoulder.rotation.x = -1.0;
      r.armL.shoulder.rotation.z = 0.26;
      r.spine.rotation.x = 0.12 + Math.sin((this.time + ent.seed) * 1.3) * 0.01;
      r.legL.knee.rotation.x = 0.16;
      r.legR.knee.rotation.x = 0.16;
    }
    if (ent.windup > 0) {
      const k = 1 - ent.windup / (ent.windupMax || 1);
      if (ent.id === 'soedol') {
        r.armR.shoulder.rotation.x = -0.4 - 2.05 * k;
        r.spine.rotation.x = 0.05 - 0.1 * k;
        r.armL.shoulder.rotation.x = -0.55;
      } else if (ent.id === 'asel') {
        r.armR.shoulder.rotation.x = -0.8 - 0.9 * k;
        r.spine.rotation.x = 0.02;
      } else if (ent.id === 'yeonu') {
        r.armL.shoulder.rotation.x = -1.35;
        r.armR.shoulder.rotation.x = -0.45 - 0.75 * k;
        r.spine.rotation.y = 0.22;
      } else if (ent.id === 'chorong') {
        r.armL.shoulder.rotation.x = -0.85;
        r.armR.shoulder.rotation.x = -0.95;
        r.spine.rotation.x = -0.02;
      }
    }
    void inCombat;
  }

  // ---------------------------------------------------------------- frame
  update(dt, ctx = {}) {
    const g = this.game;
    if (!g || !g.started || !this.player) {
      this.root.visible = false;
      return;
    }
    // the prologue owns the world: the companions stay out of its way
    if (g.prologue && g.prologue.running) {
      this.root.visible = false;
      if (this.ents.chorong && this.ents.chorong.hostNpc) this.ents.chorong.root.visible = false;
      return;
    }
    this.root.visible = true;
    this.time += dt;

    if (this.needPlace) {
      this.needPlace = false;
      this.snapPartyNearPlayer();
    }
    const p = this.player;
    const inCave = !!(g.cave && g.cave.inside);
    if (inCave !== this.inCave) {
      this.inCave = inCave;
      if (inCave) {
        for (const id of this.data.party) { const ent = this.ents[id]; if (ent) ent.root.visible = false; }
      } else {
        this.snapPartyNearPlayer();
      }
    }
    if (inCave) return;

    const live = ctx.active !== false && !ctx.paused && !g.playerDown;
    const f = this.field;
    const mods = this.commandMods();
    this.updateCommand(dt, live);

    for (const id of COMPANION_IDS) {
      const ent = this.ents[id];
      if (!ent) continue;
      const def = ent.def;
      const on = this.active(id);

      if (!on) {
        if (def.host === 'npc') { ent.root.visible = false; continue; }
        if (ent.hostNpc) {
          if (ent.hostNpc.away) {
            ent.hostNpc.away = false;
            ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY;
            ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ);
            ent.root.rotation.y = ent.homeYaw;
          }
          // the town keeps its own keeper: it breathes, waves and culls her distance
          continue;
        }
        const d = Math.hypot(p.pos.x - ent.x, p.pos.z - ent.z);
        ent.root.visible = d < 150;
        if (!ent.root.visible) continue;
        if (d < 14) ent.yaw = angleLerp(ent.yaw, Math.atan2(p.pos.x - ent.x, p.pos.z - ent.z), Math.min(1, 2.2 * dt));
        else ent.yaw = angleLerp(ent.yaw, ent.homeYaw, Math.min(1, 1.1 * dt));
        ent.y = f.sample(ent.x, ent.z);
        ent.root.position.set(ent.x, ent.y, ent.z);
        ent.root.rotation.y = ent.yaw;
        this.pose(ent, dt, false, false);
        ent.ai.state = 'wait';
        continue;
      }

      // --- in the party ---
      ent.root.visible = true;
      if (ent.hostNpc) ent.hostNpc.away = true;
      ent.ai.command = this.command;
      ent.ai.state = 'follow';

      if (!live) {
        // a dialog, a menu, a cutscene or a fallen keeper: breathe and look at him
        ent.lastMove = 0;
        if (this.talk && this.talk.id === id) {
          ent.yaw = angleLerp(ent.yaw, Math.atan2(p.pos.x - ent.x, p.pos.z - ent.z), Math.min(1, 5 * dt));
        }
        ent.y = f.sample(ent.x, ent.z);
        ent.root.position.set(ent.x, ent.y, ent.z);
        ent.root.rotation.y = ent.yaw;
        this.pose(ent, dt, false, false);
        continue;
      }

      ent.cool = Math.max(0, (ent.cool || 0) - dt);
      ent.lastMove = 0;
      let moving = false;

      // a bolt found a charging body (맹공): it loses its swing for a breath
      const stunned = (ent.stagger || 0) > 0;
      if (stunned) ent.stagger = Math.max(0, ent.stagger - dt);

      // who is the nearest enemy within reach?
      let target = null, td = Infinity;
      const mayFight = (mods.damage || 0) > 0 && this.command !== 'retreat';
      const enemies = mayFight ? this.enemyList() : [];
      if (!stunned && mayFight && def.detect > 0 && ent.stance !== 'hold' && enemies.length) {
        const detect = def.detect * (mods.detect || 1);
        const only = this.command === 'focus' && this.focusTarget && !this.focusTarget.dead ? this.focusTarget : null;
        for (const b of enemies) {
          if (b.dead) continue;
          if (only && b !== only) continue;
          const dC = Math.hypot(b.pos.x - ent.x, b.pos.z - ent.z);
          const dP = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
          const engaged = b.state === 'alert' || b.state === 'chase' || b.state === 'attack' || b.state === 'aim' || b.state === 'fight' || b.state === 'stagger';
          const trig = dC < detect && (engaged || dP < 14);
          if (trig && dC < td) { td = dC; target = b; }
        }
      }
      ent.target = target;
      if (stunned) ent.ai.state = 'stagger';

      if (ent.windup > 0) {
        ent.windup -= dt;
        ent.ai.state = ent.castKind === 'melee' ? 'strike' : ent.castKind === 'heal' || ent.castKind === 'shield' ? 'cast' : 'cast';
        const tt = ent.targetAtCast || ent.target;
        if (tt && !tt.dead) ent.yaw = angleLerp(ent.yaw, Math.atan2(tt.pos.x - ent.x, tt.pos.z - ent.z), Math.min(1, 10 * dt));
        else if (ent.castKind === 'heal' || ent.castKind === 'shield') ent.yaw = angleLerp(ent.yaw, Math.atan2(p.pos.x - ent.x, p.pos.z - ent.z), Math.min(1, 8 * dt));
        if (ent.windup <= 0) {
          ent.windup = 0;
          const k = ent.castKind;
          ent.castKind = null;
          if (k === 'melee') this.resolveMelee(ent);
          else if (k === 'ember') this.fireEmber(ent);
          else if (k === 'arrow') this.fireArrow(ent);
        }
      } else if (target && def.id !== 'chorong') {
        ent.ai.state = 'combat';
        const dx = target.pos.x - ent.x, dz = target.pos.z - ent.z;
        const dist = Math.hypot(dx, dz) || 1e-4;
        if (def.range <= 0) {
          // Soedol: charge in, then swing
          if (dist > 2.05) { this.moveToward(ent, target.pos.x, target.pos.z, dt, def.run * (mods.speed || 1)); moving = ent.lastMove > 0.002; }
          else ent.yaw = angleLerp(ent.yaw, Math.atan2(dx, dz), Math.min(1, 10 * dt));
          if (dist <= 2.5 && ent.cool <= 0) {
            ent.windup = 0.26 * (mods.cooldown || 1); ent.windupMax = ent.windup;
            ent.castKind = 'melee'; ent.targetAtCast = target;
            ent.cool = def.attackCd * (mods.cooldown || 1);
            this.stats.attacks[id] = (this.stats.attacks[id] || 0) + 1;
          }
        } else {
          const reach = def.range * (mods.range || 1);
          const want = reach * 0.72;
          if (dist > want + 1.5) { this.moveToward(ent, target.pos.x, target.pos.z, dt, def.run * 0.85 * (mods.speed || 1)); moving = ent.lastMove > 0.002; }
          else if (dist < 4.2) {
            const ax = ent.x - (dx / dist) * 3.0, az = ent.z - (dz / dist) * 3.0;
            this.moveToward(ent, ax, az, dt, def.speed * 0.9 * (mods.speed || 1)); moving = ent.lastMove > 0.002;
          } else ent.yaw = angleLerp(ent.yaw, Math.atan2(dx, dz), Math.min(1, 9 * dt));
          if (dist <= reach && ent.cool <= 0) {
            ent.windup = (id === 'asel' ? 0.24 : 0.34) * (mods.cooldown || 1);
            ent.windupMax = ent.windup;
            ent.castKind = id === 'asel' ? 'ember' : 'arrow';
            ent.targetAtCast = target;
            ent.cool = def.attackCd * (mods.cooldown || 1);
            this.stats.attacks[id] = (this.stats.attacks[id] || 0) + 1;
          }
        }
        if (ent.windup <= 0 && !target.dead) ent.yaw = angleLerp(ent.yaw, Math.atan2(dx, dz), Math.min(1, 8 * dt));
      } else if (stunned) {
        ent.ai.state = 'stagger';
      } else if (ent.stance === 'hold') {
        ent.ai.state = 'hold';
        const d = Math.hypot(p.pos.x - ent.x, p.pos.z - ent.z);
        if (d < 14) ent.yaw = angleLerp(ent.yaw, Math.atan2(p.pos.x - ent.x, p.pos.z - ent.z), Math.min(1, 2.5 * dt));
      } else {
        // follow the mage at his shoulder — or ahead, or close in, by the order
        const off = this.formOffset(id);
        const pyaw = p.yaw || 0;
        const fx = Math.sin(pyaw), fz = Math.cos(pyaw);
        const rx = Math.cos(pyaw), rz = -Math.sin(pyaw);
        const tx = p.pos.x + fx * off.fx + rx * off.side;
        const tz = p.pos.z + fz * off.fx + rz * off.side;
        const dTarget = Math.hypot(tx - ent.x, tz - ent.z);
        const dPlayer = Math.hypot(p.pos.x - ent.x, p.pos.z - ent.z);
        const pace = mods.speed || 1;
        if (dTarget > 0.55) {
          const sp = ((dTarget > 1.7 || dPlayer > 4.5) ? def.run : def.speed) * pace;
          this.moveToward(ent, tx, tz, dt, sp);
          moving = ent.lastMove > 0.002;
        } else {
          ent.yaw = angleLerp(ent.yaw, pyaw, Math.min(1, 3 * dt));
        }
        if (dPlayer > 17) this.snapBeside(ent);
        else if (dPlayer > 5 && !moving) {
          ent.stuckT += dt;
          if (ent.stuckT > 2.6) { this.snapBeside(ent); ent.stuckT = 0; }
        } else if (ent.stuckT) ent.stuckT = 0;
      }

      // Chorong's own trade: mend and shield
      if (id === 'chorong') this.healerTick(ent, dt);

      ent.y = f.sample(ent.x, ent.z);
      ent.root.position.set(ent.x, ent.y + (moving ? Math.abs(Math.sin(ent.phase)) * 0.035 : 0), ent.z);
      ent.root.rotation.y = ent.yaw;
      this.pose(ent, dt, moving, !!target);
    }

    this.updateShots(dt);
    this.tickCommandHud();
  }

  // ---------------------------------------------------------------- reports
  dialogueState(id) {
    const trust = this.trust(id);
    return {
      id, trust, tier: trustTier(trust), canJoin: trust >= TRUST_JOIN && !this.active(id) && this.data.party.length < MAX_PARTY,
      ready: trust >= TRUST_JOIN, active: this.active(id), partyFull: this.data.party.length >= MAX_PARTY,
    };
  }

  partyHud() {
    return this.data.party.map((id) => {
      const def = COMP_DEFS[id];
      const trust = this.trust(id);
      return { id, name: t(def.nameKey), icon: def.icon, role: t(def.roleKey), trust, tier: trustTier(trust), tierName: t(tierKey(trust)) };
    });
  }

  snapshot() {
    const list = COMPANION_IDS.map((id) => {
      const def = COMP_DEFS[id];
      const ent = this.ents[id];
      const trust = this.trust(id);
      const active = this.active(id);
      return {
        id, name: t(def.nameKey), title: t(def.titleKey), role: t(def.roleKey), trait: t(def.traitKey),
        icon: def.icon, face: def.face, pref: def.pref, trust, tier: trustTier(trust), tierName: t(tierKey(trust)),
        active, ready: trust >= TRUST_JOIN, canJoin: trust >= TRUST_JOIN && !active && this.data.party.length < MAX_PARTY,
        state: active ? 'active' : trust >= TRUST_JOIN ? 'waiting' : 'idle',
        anchor: { x: +(ent ? ent.homeX : def.anchor.x).toFixed(1), z: +(ent ? ent.homeZ : def.anchor.z).toFixed(1) },
        x: ent ? +ent.x.toFixed(2) : null, z: ent ? +ent.z.toFixed(2) : null, y: ent ? +ent.y.toFixed(2) : null,
        windup: ent ? +ent.windup.toFixed(2) : 0, stance: ent ? ent.stance : 'auto',
        ai: ent ? ent.ai.state : 'wait',
      };
    });
    return {
      trust: { ...this.data.trust }, party: [...this.data.party], max: MAX_PARTY, joinAt: TRUST_JOIN,
      command: this.command, commands: Object.keys(COMMANDS), commandState: this.commandState(),
      companions: list, flags: { ...this.data.flags, camps: { ...this.data.flags.camps } },
      stats: JSON.parse(JSON.stringify(this.stats)),
      shield: { active: this.shield.until > (this.game ? this.game.time : 0), absorb: +(this.shield.absorb || 0).toFixed(1), max: this.shield.max || 0 },
      shots: this.shots.length, talk: this.talk ? this.talk.id : null,
      inCave: this.inCave, updatedAt: this.data.lastAt,
    };
  }

  /** what the 지령 bar, the wheel and the mobile strip draw */
  commandState() {
    const def = this.commandMods();
    const list = COMMAND_IDS.map((id) => {
      const d = COMMANDS[id];
      const cd = Math.max(0, this.cmd.cd[id] || 0);
      return {
        id, icon: d.icon, color: d.hex, hex: d.hex,
        name: t(`command.${id}.name`), desc: t(`command.${id}.desc`),
        cd: +cd.toFixed(1), dur: d.dur, cdBase: d.cd, left: id === this.command ? +this.commandLeft().toFixed(1) : 0,
        active: id === this.command, ready: cd <= 0.05,
      };
    });
    return {
      id: this.command, name: t(`command.${def.id}.name`), icon: def.icon, color: def.hex, hex: def.hex,
      desc: t(`command.${def.id}.desc`),
      left: +this.commandLeft().toFixed(1), dur: def.dur || 0,
      switchLeft: +Math.max(0, this.cmd.switchLeft || 0).toFixed(1),
      party: this.data.party.length, max: MAX_PARTY,
      list,
      focus: this.focusTarget && !this.focusTarget.dead ? {
        x: +this.focusTarget.pos.x.toFixed(1), z: +this.focusTarget.pos.z.toFixed(1), name: this.focusName(),
      } : null,
      stats: { ...this.commandStats, byId: { ...this.commandStats.byId } },
    };
  }

  syncHud() {
    if (!this.ui) return;
    if (this.ui.setCompanions) this.ui.setCompanions(this.snapshot());
    if (this.ui.setParty) this.ui.setParty({ party: this.partyHud() });
    if (this.ui.setCommand) this.ui.setCommand(this.commandState());
  }

  /** the clock on the bar: numbers and the drain of the active order, ten a second */
  tickCommandHud() {
    const g = this.game;
    if (!this.ui || !this.ui.setCommand) return;
    if (g.time - this.cmdHudAt < 0.1) return;
    this.cmdHudAt = g.time;
    this.ui.setCommand(this.commandState());
  }

  applyLocale() {
    this.syncHud();
    if (this.talk && this.game && this.game._compPick) {
      const v = this.view(this.talk.node);
      if (v) this.ui.showDialog(v, this.game._compPick);
    }
  }

  reset() {
    if (this.ui && this.ui.closeDialog) this.ui.closeDialog();
    for (const id of [...this.data.party]) this.dismiss(id, { silent: true });
    this.data = freshData();
    this.shield = { until: -1, absorb: 0, max: 0 };
    this.talk = null;
    this.stats = { attacks: {}, hits: {}, damage: {}, kills: {}, heals: 0, healed: 0, shields: 0, damageTakenSaved: 0 };
    this.command = 'free';
    this.cmd = { id: 'free', left: 0, cd: {}, switchLeft: 0, switchedAt: -99 };
    this.focusTarget = null;
    this.commandStats = { switches: 0, byId: {}, expired: 0, refused: 0, staggers: 0, focused: 0 };
    if (this.game.bandits) this.game.bandits.taunt = null;
    this.applyCommandFx('free');
    for (const id of COMPANION_IDS) {
      const ent = this.ents[id];
      if (!ent) continue;
      ent.stance = 'auto'; ent.cool = 0; ent.windup = 0; ent.castKind = null; ent.target = null;
      ent.stagger = 0;
      if (ent.hostNpc) { ent.hostNpc.away = false; ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ); ent.root.rotation.y = ent.homeYaw; }
      else if (id !== 'asel') { ent.x = ent.homeX; ent.z = ent.homeZ; ent.y = ent.homeY; ent.root.position.set(ent.homeX, ent.homeY, ent.homeZ); ent.root.rotation.y = ent.homeYaw; }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) this.removeShot(i);
    this.save();
    this.syncHud();
    return this.snapshot();
  }
}
