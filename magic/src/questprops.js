// The quest's place in the world: the wanderers who hand work over, the boards
// left by those who could not wait, the things to pick up and the places where
// something has to be done. Everything is built from the numbers in questdata.js
// and shown only while it is worth showing — a picked cabbage, a lit brazier and
// a finished mission all take their marker out of the world.
import * as THREE from '../vendor/three.module.min.js';
import { t } from './i18n.js';
import { buildHumanoid } from './humanoid.js';
import { SUB_QUESTS, PROP_GIVERS, CHAPTER2 } from './questdata.js';

const ICON_TINT = {
  cabbage: 0x9fc46a, chili: 0xc4442e, jar: 0x8a5a3a, coal: 0xff7a2a, crystal: 0x8fd6ff,
  bronze: 0xc9a35c, ginseng: 0xe6d6ae, pine: 0x6f8a4a, glowcap: 0x7ff0d0, lamp: 0xffc070,
  bundle: 0x9a7a52, seal: 0x9a8cff, seed: 0xbfe08a,
  pot: 0xffa040, fire: 0xff7a28, kiln: 0xff8a3a, anvil: 0xffb060, wall: 0xc9b48a,
  bell: 0xffd27a, wheel: 0xa8c8ff, stones: 0xb8c4cc, candle: 0xffd28a, ember: 0xff9a50,
  inn: 0xd8a25a, hanglamp: 0xffc070,
};

function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,226,170,0.95)');
  grd.addColorStop(0.42, 'rgba(255,168,80,0.34)');
  grd.addColorStop(1, 'rgba(255,140,50,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ------------------------------------------------------------------ shapes
// the little things to pick up: honest low-poly, lit by their own ring
function buildItem(icon, rng) {
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, emissive = 0) => {
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.82, metalness: 0.05,
      emissive: new THREE.Color(color), emissiveIntensity: emissive,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const C = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
  switch (icon) {
    case 'cabbage': {
      add(S(0.22), 0x7d9a4e, 0, 0.2, 0, 0, 0, 0, 1, 0.86, 1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(S(0.13), 0x8fae5c, Math.cos(a) * 0.19, 0.11, Math.sin(a) * 0.19, 0.3, a, 0, 0.7, 1.25, 0.7);
      }
      break;
    }
    case 'chili': {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        add(C(0.022, 0.012, 0.34, 5), 0xa3261c, Math.cos(a) * 0.06, 0.2, Math.sin(a) * 0.06, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
      }
      add(C(0.05, 0.05, 0.07, 6), 0x8a7a52, 0, 0.36, 0);
      break;
    }
    case 'jar': {
      add(C(0.19, 0.13, 0.32, 12), 0x6d4a33, 0, 0.17, 0, 0, 0, 0, 1, 1, 1, 0.05);
      add(C(0.21, 0.17, 0.05, 12), 0x3d2a1f, 0, 0.35, 0);
      break;
    }
    case 'coal': {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(new THREE.DodecahedronGeometry(0.15, 0), 0x24211e, Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14, 0, a, 0, 1, 0.8, 1);
      }
      add(S(0.06), 0xff7a2a, 0, 0.2, 0, 0, 0, 0, 1, 1, 1, 2.4);
      break;
    }
    case 'crystal': {
      add(new THREE.OctahedronGeometry(0.2, 0), 0x9fdcff, 0, 0.26, 0, 0.2, 0.4, 0.1, 0.7, 1.5, 0.7, 0.5);
      add(new THREE.OctahedronGeometry(0.13, 0), 0x7fc8f0, 0.16, 0.17, 0.06, 0.1, 0.2, -0.2, 0.7, 1.3, 0.7, 0.4);
      break;
    }
    case 'bronze': {
      add(new THREE.CylinderGeometry(0.16, 0.05, 0.28, 6, 1, false, 0, Math.PI), 0xb08946, 0, 0.18, 0, 0.1, 0.6, 0.2, 1, 1, 1, 0.25);
      break;
    }
    case 'ginseng': {
      add(C(0.035, 0.05, 0.28, 7), 0xe6d6ae, 0, 0.2, 0, 0, 0, 0.1);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(C(0.012, 0.02, 0.16, 5), 0xd8c79a, Math.cos(a) * 0.05, 0.09, Math.sin(a) * 0.05, Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9);
      }
      add(S(0.09), 0x7f9a4a, 0, 0.38, 0, 0, 0, 0, 1, 0.5, 1);
      break;
    }
    case 'pine': {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        add(C(0.035, 0.035, 0.5, 6), 0x5a4530, Math.cos(a) * 0.08, 0.25, Math.sin(a) * 0.08, 0.16, 0, 0.1);
      }
      add(C(0.09, 0.09, 0.05, 8), 0x6d7a48, 0, 0.2, 0);
      break;
    }
    case 'glowcap': {
      add(C(0.05, 0.07, 0.22, 8), 0xd9e6d0, 0, 0.12, 0);
      add(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6fe0c0, 0, 0.22, 0, 0, 0, 0, 1, 0.7, 1, 1.6);
      break;
    }
    case 'lamp': {
      add(new THREE.BoxGeometry(0.18, 0.22, 0.18), 0xb09a5a, 0, 0.18, 0);
      add(new THREE.BoxGeometry(0.11, 0.13, 0.11), 0xffd68a, 0, 0.18, 0, 0, 0, 0, 1, 1, 1, 1.8);
      add(C(0.015, 0.015, 0.1, 6), 0xb09a5a, 0, 0.34, 0);
      break;
    }
    default: { // bundle
      add(S(0.21), 0x8a6a44, 0, 0.19, 0, 0, 0, 0, 1, 0.9, 1);
      add(C(0.06, 0.06, 0.1, 6), 0x5a4530, 0, 0.36, 0);
      add(C(0.19, 0.19, 0.04, 10), 0x6a5236, 0, 0.2, 0);
      break;
    }
  }
  void rng;
  return g;
}

// the ritual places: a ring of ember glyphs and a floating diamond above it
function buildAct(icon, tint) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 6, 28),
    new THREE.MeshStandardMaterial({ color: tint, emissive: new THREE.Color(tint), emissiveIntensity: 1.6, roughness: 0.5 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.018, 5, 22),
    new THREE.MeshStandardMaterial({ color: tint, emissive: new THREE.Color(tint), emissiveIntensity: 1.1, roughness: 0.5, transparent: true, opacity: 0.8 }),
  );
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.05;
  g.add(inner);
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15, 0),
    new THREE.MeshStandardMaterial({ color: tint, emissive: new THREE.Color(tint), emissiveIntensity: 1.9, roughness: 0.3, transparent: true, opacity: 0.92 }),
  );
  gem.position.y = 1.02;
  g.add(gem);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tick = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.2, 4),
      new THREE.MeshStandardMaterial({ color: tint, emissive: new THREE.Color(tint), emissiveIntensity: 1.5, roughness: 0.5 }),
    );
    tick.position.set(Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62);
    g.add(tick);
  }
  g.userData.ring = ring;
  g.userData.inner = inner;
  g.userData.gem = gem;
  return g;
}

export function createQuestProps(scene, field, tier, game, quests) {
  const root = new THREE.Group();
  root.name = 'questprops';
  scene.add(root);
  const detail = Math.max(0.35, (tier && tier.charDetail) || 0.75);
  const halo = glowTex();
  const rng = (() => { let a = 7; return () => { a = (a * 1664525 + 1013904223) | 0; return (a >>> 0) / 4294967296; }; })();

  // a spot on walkable ground: if the exact point is water or a cliff face,
  // step outward until it is not
  function ground(x, z) {
    for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, 3], [3, -3], [-3, -3], [6, 0], [-6, 0], [0, 6], [0, -6]]) {
      const px = x + dx, pz = z + dz;
      const y = field.sample(px, pz);
      if (y > 1.2) return { x: px, z: pz, y };
    }
    return { x, z, y: field.sample(x, z) };
  }

  // ---------------------------------------------------------------- givers
  // the wanderers' own bodies are built the first time the keeper comes near:
  // nine full rigs standing in a cold corner of the map all at once is memory
  // nobody needs
  const givers = [];
  function buildGiverRig(g) {
    if (g.rig || g.kind !== 'npc' || !g.look) return;
    const rig = buildHumanoid({
      cloth: 0x5a5f7e, clothDark: 0x3c405c, gold: 0x8a7038, detail: detail * 0.55,
      hood: false, robe: true, cloak: false, height: 1.74, ...(g.look || {}),
    });
    rig.root.position.set(g.x, g.y, g.z);
    rig.root.rotation.y = g.yaw || 0.6;
    root.add(rig.root);
    g.rig = rig;
  }
  for (const def of PROP_GIVERS) {
    const p = ground(def.x, def.z);
    const rec = { ...def, x: p.x, z: p.z, y: p.y, node: 'idle', near: 0, t: rng() * 6 };
    if (def.kind === 'npc') {
      // body later
    } else {
      // a board by the roadside: two posts, a plank, a nailed sheet of paper
      const g = new THREE.Group();
      const woodM = new THREE.MeshStandardMaterial({ color: 0x5a4530, roughness: 0.95 });
      const paperM = new THREE.MeshStandardMaterial({ color: 0xe6dcc2, roughness: 0.9, emissive: 0x3a2c14, emissiveIntensity: 0.35 });
      for (const dx of [-0.34, 0.34]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.5, 6), woodM);
        post.position.set(dx, 0.75, 0);
        post.castShadow = true;
        g.add(post);
      }
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.62, 0.06), woodM);
      plank.position.set(0, 1.18, 0);
      plank.castShadow = true;
      g.add(plank);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.012), paperM);
      paper.position.set(0, 1.2, 0.04);
      paper.rotation.z = -0.04;
      g.add(paper);
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = -0.7;
      root.add(g);
      rec.group = g;
    }
    // the ember that marks a request waiting, or a reward waiting to be handed over
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffc070, transparent: true, opacity: 0.9, depthWrite: false }));
    mark.scale.set(1.1, 1.1, 1);
    mark.position.set(p.x, p.y + (def.kind === 'npc' ? 2.26 : 1.9), p.z);
    root.add(mark);
    rec.mark = mark;
    givers.push(rec);
  }

  // ---------------------------------------------------------------- props
  const props = [];
  const addSpots = (questId, o) => {
    o.spots.forEach((sp, i) => {
      const p = ground(sp.x, sp.z);
      const tint = ICON_TINT[o.icon] || 0xffc070;
      const rec = {
        id: `${questId}.${o.id}.${i}`, kind: o.kind === 'gather' ? 'item' : 'act',
        questId, objId: o.id, icon: o.icon, index: i, total: o.spots.length,
        x: p.x, z: p.z, y: p.y, t: rng() * 6, shown: false,
      };
      const group = new THREE.Group();
      if (rec.kind === 'item') {
        const item = buildItem(o.icon, rng);
        group.add(item);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.42, 0.022, 5, 22),
          new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xffa040, emissiveIntensity: 1.5, roughness: 0.5 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.05;
        group.add(ring);
        const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: tint, transparent: true, opacity: 0.7, depthWrite: false }));
        mark.scale.set(0.85, 0.85, 1);
        mark.position.y = 0.78;
        group.add(mark);
        rec.mark = mark;
        rec.ring = ring;
      } else {
        const act = buildAct(o.icon, tint);
        group.add(act);
        rec.ring = act.userData.ring;
        rec.gem = act.userData.gem;
        rec.inner = act.userData.inner;
      }
      group.position.set(p.x, p.y, p.z);
      group.visible = false;
      root.add(group);
      rec.group = group;
      props.push(rec);
    });
  };
  for (const q of SUB_QUESTS) for (const o of q.objectives) if (o.spots) addSpots(q.id, o);
  for (const o of CHAPTER2.objectives) if (o.spots) addSpots('chapter2', o);

  const propById = new Map(props.map((p) => [p.id, p]));
  const giverById = new Map(givers.map((g) => [g.id, g]));

  // ---------------------------------------------------------------- showing
  // a prop is in the world only while its step is the next one to take
  function liveProps(q, st) {
    const out = [];
    if (!st || st.state !== 'active') return out;
    for (let i = 0; i < q.objectives.length; i++) {
      const o = q.objectives[i];
      if (!o.spots) continue;
      const prog = st.o[o.id] || 0;
      if (prog >= o.spots.length) continue;
      out.push({ o, prog });
      break; // only the objective in front of him
    }
    return out;
  }

  function refresh() {
    const visible = new Set();
    for (const q of SUB_QUESTS) {
      const st = quests.subs[q.id];
      if (!st || st.state !== 'active') continue;
      for (const { o, prog } of liveProps(q, st)) {
        for (let i = prog; i < o.spots.length; i++) visible.add(`${q.id}.${o.id}.${i}`);
      }
    }
    // the second chapter's own ritual places, one step at a time
    if (quests.ch2 && quests.ch2.state === 'active') {
      for (const o of CHAPTER2.objectives) {
        if (!o.spots) continue;
        const prog = quests.ch2.o[o.id] || 0;
        if (prog >= o.total) continue;
        for (let i = prog; i < o.spots.length; i++) visible.add(`chapter2.${o.id}.${i}`);
        break;
      }
    }
    for (const p of props) {
      const want = visible.has(p.id);
      if (want !== p.shown) { p.shown = want; p.group.visible = want; }
    }
  }

  // ---------------------------------------------------------------- per frame
  function update(dt, playerPos, night = 0, active = true) {
    refresh();
    const time = performance.now() * 0.001;
    const px = playerPos ? playerPos.x : 0, pz = playerPos ? playerPos.z : 0;
    for (const g of givers) {
      const d = Math.hypot(px - g.x, pz - g.z);
      const near = d < 130;
      if (g.kind === 'npc' && !g.rig && d < 95 && active) buildGiverRig(g);
      if (g.rig) {
        g.rig.root.visible = near;
        if (near && active) {
          g.t += dt;
          const breathe = Math.sin(g.t * 1.5) * 0.012;
          if (g.rig.spine) g.rig.spine.rotation.x = 0.03 + breathe;
          if (g.rig.head) {
            g.rig.head.rotation.y = Math.sin(g.t * 0.5) * 0.16;
            g.rig.head.rotation.x = Math.sin(g.t * 0.7 + 1) * 0.05;
          }
          // he turns to the keeper when he comes close
          if (d < 14) {
            const wantYaw = Math.atan2(px - g.x, pz - g.z);
            let diff = wantYaw - g.rig.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            g.rig.root.rotation.y += diff * Math.min(1, 1.6 * dt);
          }
        }
      }
      if (g.mark) {
        const offer = quests.offerFor(g.kind, g.id);
        const on = near && !!offer && (offer.action === 'offer' || offer.action === 'turnin');
        g.mark.visible = on;
        if (on) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + g.t);
          g.mark.material.opacity = 0.45 + pulse * 0.5;
          g.mark.scale.setScalar(0.9 + pulse * 0.3);
          g.mark.material.color.setHex(offer.action === 'turnin' ? 0x9fe6a0 : 0xffc070);
        }
      }
    }
    for (const p of props) {
      if (!p.shown) continue;
      const d = Math.hypot(px - p.x, pz - p.z);
      if (d > 150) { p.group.visible = false; continue; }
      p.group.visible = true;
      if (!active) continue;
      p.t += dt;
      if (p.kind === 'item') {
        const bob = Math.sin(p.t * 1.7) * 0.08;
        p.group.position.y = p.y + bob;
        if (p.ring) p.ring.rotation.z = p.t * 0.8;
        if (p.mark) p.mark.material.opacity = 0.4 + 0.35 * (0.5 + 0.5 * Math.sin(p.t * 2.6));
      } else {
        if (p.ring) p.ring.rotation.z = p.t * 0.55;
        if (p.inner) p.inner.rotation.z = -p.t * 0.8;
        if (p.gem) {
          p.gem.rotation.y = p.t * 0.9;
          p.gem.position.y = 1.02 + Math.sin(p.t * 1.6) * 0.09;
        }
      }
      void night;
    }
  }

  // ---------------------------------------------------------------- pressing
  // what is within arm's reach and worth an E: the giver first, then the step
  function nearest(pos, r = 3.6) {
    let best = null, bd = r;
    for (const g of givers) {
      const d = Math.hypot(pos.x - g.x, pos.z - g.z);
      if (d < bd + 0.6) {
        const offer = quests.offerFor(g.kind, g.id);
        let mode = offer ? offer.action : 'idle';
        if (mode === 'remind' || mode === 'done') mode = 'idle';
        bd = d; best = { kind: 'giver', id: g.id, giver: g, mode, offer, x: g.x, z: g.z };
      }
    }
    if (best) return best;
    bd = r;
    for (const p of props) {
      if (!p.shown) continue;
      const d = Math.hypot(pos.x - p.x, pos.z - p.z);
      if (d < bd) { bd = d; best = { kind: p.kind, id: p.id, prop: p, x: p.x, z: p.z }; }
    }
    return best;
  }

  // the words of a giver: the offer, the reminder, the hand-over
  function view(giverId, node) {
    const g = giverById.get(giverId);
    if (!g) return null;
    const offer = quests.offerFor(g.kind, g.id);
    const q = offer ? offer.quest : null;
    const head = {
      speaker: t(g.nameKey), title: t(g.titleKey), face: g.face || 'merchant',
      talks: 1, node,
    };
    if (!q) return { ...head, text: t('quest.nothing'), options: [{ id: 'close', label: t('dlg.common.close') }] };
    const id = q.id;
    const state = quests.subState(id);
    if (node === 'detail') {
      return { ...head, text: t(`sub.${id}.offer`), options: [
        { id: 'accept', label: t('quest.accept') },
        ...(state === 'ready' ? [{ id: 'turnin', label: t('quest.turnIn') }] : []),
        { id: 'close', label: t('quest.decline') },
      ] };
    }
    if (state === 'available') return { ...head, node: 'offer', text: t(`sub.${id}.offer`), options: [
      { id: 'detail', label: t('quest.listen') }, { id: 'close', label: t('quest.decline') }] };
    if (state === 'ready') return { ...head, node: 'ready', text: t(`sub.${id}.turnin`), options: [
      { id: 'turnin', label: t('quest.turnIn') }, { id: 'close', label: t('dlg.common.close') }] };
    if (state === 'active') return { ...head, node: 'active', text: t(`sub.${id}.remind`), options: [
      { id: 'close', label: t('dlg.common.close') }] };
    return { ...head, node: 'done', text: t(`sub.${id}.done`), options: [
      { id: 'close', label: t('dlg.common.close') }] };
  }

  function pick(giverId, opt) {
    const g = giverById.get(giverId);
    const offer = g ? quests.offerFor(g.kind, g.id) : null;
    const q = offer ? offer.quest : null;
    if (opt === 'close' || !q) return null;
    if (opt === 'detail') return view(giverId, 'detail');
    if (opt === 'accept') {
      quests.acceptSub(q.id);
      return { speaker: t(g.nameKey), title: t(g.titleKey), face: g.face || 'merchant', talks: 1,
        node: 'accepted', text: t(`sub.${q.id}.accepted`), options: [{ id: 'close', label: t('dlg.common.close') }] };
    }
    if (opt === 'turnin') {
      const res = quests.turnInSub(q.id);
      const text = res && res.ok ? t(`sub.${q.id}.done`) : t(`sub.${q.id}.remind`);
      return { speaker: t(g.nameKey), title: t(g.titleKey), face: g.face || 'merchant', talks: 1,
        node: 'done', text, options: [{ id: 'close', label: t('dlg.common.close') }] };
    }
    return null;
  }

  // pick a thing up, or do the thing: the engine decides whether it counts
  function use(prop) {
    if (prop.questId === 'chapter2') {
      const o = CHAPTER2.objectives.find((x) => x.id === prop.objId);
      const res = quests.progressChapter2(prop.objId, 1);
      if (res.ok) { prop.shown = false; prop.group.visible = false; }
      return { ...res, quest: null, objective: o };
    }
    const q = SUB_QUESTS.find((x) => x.id === prop.questId);
    const o = q ? q.objectives.find((x) => x.id === prop.objId) : null;
    if (!q || !o) return null;
    const res = quests.progressSub(q.id, o.id, 1);
    if (res.ok) {
      prop.shown = false;
      prop.group.visible = false;
    }
    return { ...res, quest: q, objective: o };
  }

  function snapshot() {
    return {
      givers: givers.map((g) => ({
        id: g.id, quest: g.quest, kind: g.kind, x: +g.x.toFixed(1), z: +g.z.toFixed(1), y: +g.y.toFixed(1),
        offer: quests.offerFor(g.kind, g.id),
      })),
      props: props.map((p) => ({
        id: p.id, quest: p.questId, obj: p.objId, kind: p.kind, icon: p.icon, index: p.index,
        x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(1), shown: p.shown,
      })),
    };
  }

  return { root, givers, props, update, nearest, view, pick, use, propById, giverById, snapshot, refresh };
}
