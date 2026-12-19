// Story progress: the main chapters, the side missions and what the keeper has
// done. The first chapter ("잿불의 눈뜸") is the gate on gliding: talk to Asel,
// reach the lake shore, show the ember in your hand, then light the three wind
// runes of the altar. The second chapter walks north-west into the blackmoss
// wood. Thirteen side missions hang off the villages, the old village site, the
// mushroom grove, the world tree and the ash waste, and every state — accepted,
// each objective, finished, which one is tracked — lives in localStorage.
import { WORLD } from './world.js';
import { CHAPTER2, CHAPTER3, CHAPTER4, SUB_QUESTS, SUB_BY_ID } from './questdata.js';

const STORE = 'aetheria.quests';

export const MAIN_QUESTS = [
  {
    id: 'chapter1', chapter: 1,
    titleKey: 'chapter.1.title', summaryKey: 'chapter.1.summary', unlockKey: 'chapter.1.unlock',
    objectives: [
      { id: 'talk', key: 'chapter.1.objective1', total: 1 },
      { id: 'lake', key: 'chapter.1.objective2', total: 1 },
      { id: 'fire', key: 'chapter.1.objective3', total: 1 },
      { id: 'altar', key: 'chapter.1.objective4', total: 3, counter: true },
    ],
    target: { x: 120, z: -8, landmark: 'altar' },
  },
  {
    id: 'chapter2', chapter: 2, locked: true,
    titleKey: CHAPTER2.titleKey, summaryKey: CHAPTER2.summaryKey, unlockKey: CHAPTER2.unlockKey,
    objectives: CHAPTER2.objectives, target: CHAPTER2.target,
  },
  {
    id: 'chapter3', chapter: 3, locked: true,
    titleKey: CHAPTER3.titleKey, summaryKey: CHAPTER3.summaryKey, unlockKey: CHAPTER3.unlockKey,
    objectives: CHAPTER3.objectives, target: CHAPTER3.target,
  },
  {
    id: 'chapter4', chapter: 4, locked: true,
    titleKey: CHAPTER4.titleKey, summaryKey: CHAPTER4.summaryKey, unlockKey: CHAPTER4.unlockKey,
    objectives: CHAPTER4.objectives, target: CHAPTER4.target,
  },
];

// every side mission's own words, for the journal and the talk window
export { SUB_QUESTS };

const clamp01 = (v) => Math.max(0, v || 0);

export class Quests {
  constructor(opts = {}) {
    this.opt = opts;
    this.accepted = true;        // the first chapter is live from the first breath
    this.done = false;
    this.glide = false;
    this.bow = false;            // the ember bow: handed over by Asel on the first talk
    this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0 };
    // chapter two and the side missions
    this.ch2 = { state: 'locked', o: { seals: 0, grove: 0, village: 0, warlord: 0 } };
    this.ch3 = { state: 'locked', o: { highland: 0, warlord: 0 } };
    this.ch4 = { state: 'locked', o: { abyss: 0, final: 0 } };
    this.subs = {};
    this.bag = {};               // what a mission handed over (kimchi …)
    this.track = 'main';         // 'main', a side mission id, or null
    this.perks = { speed: 1, guard: 1, fireCd: 1, night: false };
    this.trackedSub = null;
    this.onGrant = null;         // set by the game: pays out coins and materials
    this.onPerk = null;          // set by the game: the perks changed
    this.listeners = { objective: null, progress: null, complete: null, unlocked: null, change: null,
      subaccept: null, substep: null, subready: null, subdone: null, chapter: null, track: null, bow: null };
    this._t = 0;
    this.load();
  }

  on(kind, fn) { this.listeners[kind] = fn; return this; }

  emit(kind, payload) {
    const fn = this.listeners[kind];
    if (fn) { try { fn(payload); } catch (e) { console.warn('quest listener', kind, e); } }
  }

  // ------------------------------------------------------------- persistence
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (!raw) { this._bowBridge(); return; }
      this.accepted = raw.accepted !== false;
      this.done = !!raw.done;
      this.glide = !!raw.glide;
      this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0, ...(raw.objectives || {}) };
      // a save from before the bow was a story gift: anyone who had already spoken
      // with Asel (or gone further) owns it, so nobody is locked out of what they played
      if (raw.bow !== undefined) this.bow = !!raw.bow;
      else this.bow = !!(this.objectives.talk >= 1 || this.done || this.glide);
      this.subs = raw.subs || {};
      this.bag = raw.bag || {};
      this.track = raw.track === undefined ? 'main' : raw.track;
      this.ch2 = { state: 'locked', o: { seals: 0, grove: 0, village: 0, warlord: 0 }, ...(raw.ch2 || {}) };
      this.ch2.o = { seals: 0, grove: 0, village: 0, warlord: 0, ...(this.ch2.o || {}) };
      this.ch3 = { state: 'locked', o: { highland: 0, warlord: 0 }, ...(raw.ch3 || {}) };
      this.ch3.o = { highland: 0, warlord: 0, ...(this.ch3.o || {}) };
      this.ch4 = { state: 'locked', o: { abyss: 0, final: 0 }, ...(raw.ch4 || {}) };
      this.ch4.o = { abyss: 0, final: 0, ...(this.ch4.o || {}) };
      if (raw.perks) this.perks = { speed: 1, guard: 1, fireCd: 1, night: false, ...raw.perks };
    } catch (e) { /* ignore a broken save */ }
    if (this.done && this.ch2.state === 'locked') this.ch2.state = 'active';
    if (this.ch2.state === 'done' && this.ch3.state === 'locked') this.ch3.state = 'active';
    if (this.ch3.state === 'done' && this.ch4.state === 'locked') this.ch4.state = 'active';
    // more old-save bridges: a chapter under way, a guardian felled or a gem already
    // taken all mean the keeper carried the bow before the gift was written down
    this._bowBridge();
  }

  _bowBridge() {
    if (this.bow) return;
    if (this.ch2.state !== 'locked' || this.ch3.state !== 'locked' || this.ch4.state !== 'locked') { this.bow = true; return; }
    try {
      const braw = JSON.parse(localStorage.getItem('aetheria.bosses') || 'null');
      const rraw = JSON.parse(localStorage.getItem('aetheria.relics') || 'null');
      if (braw && braw.defeated && Object.keys(braw.defeated).length) this.bow = true;
      if (braw && braw.skills && (braw.skills.storm || braw.skills.lance)) this.bow = true;
      if (rraw && rraw.found && Object.keys(rraw.found).length) this.bow = true;
    } catch (e) { /* ignore a broken save */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        v: 2, accepted: this.accepted, done: this.done, glide: this.glide, bow: this.bow,
        objectives: this.objectives, subs: this.subs, bag: this.bag, track: this.track,
        ch2: this.ch2, ch3: this.ch3, ch4: this.ch4, perks: this.perks,
      }));
    } catch (e) { /* private mode */ }
  }

  // ------------------------------------------------------------------ state
  get talkDone() { return this.objectives.talk >= 1; }
  get lakeDone() { return this.objectives.lake >= 1; }
  get fireDone() { return this.objectives.fire >= 1; }
  get altarDone() { return this.objectives.altar >= 3; }

  // the three earlier lessons must be learned before the altar answers
  get readyForTrial() { return this.talkDone && this.lakeDone && this.fireDone; }

  get allObjectivesDone() {
    return this.talkDone && this.lakeDone && this.fireDone && this.altarDone;
  }

  objectiveCount(id) {
    if (id === 'altar') return this.objectives.altar;
    return this.objectives[id] ? 1 : 0;
  }

  setObjective(id, value, total = 1) {
    const before = this.objectiveCount(id);
    const next = Math.max(before, Math.min(total, value));
    if (next === before) return false;
    this.objectives[id] = next;
    this.save();
    const obj = MAIN_QUESTS[0].objectives.find((o) => o.id === id);
    this.emit('objective', { id, key: obj ? obj.key : id, count: next, total });
    this.emit('change', this.snapshot());
    // a newly opened altar changes its own look
    if (id !== 'altar') this.emit('progress', this.snapshot());
    this.checkComplete();
    return true;
  }

  // ---------------------------------------------------------------- events
  noteTalk() {
    const changed = this.setObjective('talk', 1);
    // the first lesson of the chapter is the one that hands over the bow
    if (changed) this.grantBow();
    return changed;
  }

  // Asel's gift: the ember bow is the keeper's own answer to a hidden gem, and
  // until he gives it the bow key and its buttons do nothing
  grantBow() {
    if (this.bow) return false;
    this.bow = true;
    this.save();
    this.emit('bow', { first: true });
    this.emit('change', this.snapshot());
    return true;
  }
  noteLake() { return this.setObjective('lake', 1); }
  noteFire() { return this.setObjective('fire', 1); }

  noteAltar(lit) {
    const changed = this.setObjective('altar', lit, 3);
    if (changed) this.emit('progress', this.snapshot());
    return changed;
  }

  acceptMain() {
    if (this.accepted) return false;
    this.accepted = true;
    this.save();
    this.emit('change', this.snapshot());
    return true;
  }

  update(dt, player, ctx) {
    if (!player) return;
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.25;
    // ---- chapter one
    if (this.accepted && !this.done) {
      if (!this.lakeDone) {
        const d = Math.hypot(player.pos.x - WORLD.lake.x, player.pos.z - WORLD.lake.z);
        if (d < WORLD.lake.r + 25) this.noteLake();
      }
      if (!this.fireDone && (player.castFireballSeen || player.meteorSeen)) this.noteFire();
    }
    // ---- chapter two: the seals of the tower, the grove, the old village site
    if (this.ch2.state === 'active') {
      let touched = false;
      for (const o of CHAPTER2.objectives) {
        if (o.kind !== 'reach' || this.ch2.o[o.id] >= o.total) continue;
        if (Math.hypot(player.pos.x - o.at.x, player.pos.z - o.at.z) < o.at.r) {
          this.ch2.o[o.id] = o.total;
          touched = true;
          this.emit('goal', { chapter: 2, id: o.id, key: o.key, count: o.total, total: o.total });
        }
      }
      if (touched) this.checkChapter2();
    }
    // ---- chapter three: the highland plateau, reached; the sorcerer falls separately
    if (this.ch3.state === 'active' && this.ch3.o.highland < 1) {
      const o = CHAPTER3.objectives[0];
      if (Math.hypot(player.pos.x - o.at.x, player.pos.z - o.at.z) < o.at.r) {
        this.ch3.o.highland = 1;
        this.emit('goal', { chapter: 3, id: 'highland', key: o.key, count: 1, total: 1 });
        this.checkChapter3();
      }
    }
    // ---- chapter four: the abyss under the gorge
    if (this.ch4.state === 'active' && this.ch4.o.abyss < 1) {
      const o = CHAPTER4.objectives[0];
      if (Math.hypot(player.pos.x - o.at.x, player.pos.z - o.at.z) < o.at.r) {
        this.ch4.o.abyss = 1;
        this.emit('goal', { chapter: 4, id: 'abyss', key: o.key, count: 1, total: 1 });
        this.checkChapter4();
      }
    }
    // ---- the side missions: a place to stand and materials to carry
    for (const q of SUB_QUESTS) {
      const st = this.subs[q.id];
      if (!st || st.state !== 'active') continue;
      for (const o of q.objectives) {
        if (this.objDone(o, st)) continue;
        if (o.kind === 'reach' && o.at) {
          if (Math.hypot(player.pos.x - o.at.x, player.pos.z - o.at.z) < o.at.r) this.progressSub(q.id, o.id, 1);
        } else if (o.kind === 'mat' && ctx && ctx.materials) {
          const have = ctx.materials[o.mat] || 0;
          if (have >= o.total) this.progressSub(q.id, o.id, o.total - (st.o[o.id] || 0));
        }
        break; // only the objective in front of him counts
      }
    }
  }

  checkComplete() {
    if (this.done || !this.allObjectivesDone) return;
    this.done = true;
    const first = !this.glide;
    this.glide = true;
    if (this.ch2.state === 'locked') this.ch2.state = 'active';
    this.save();
    this.emit('change', this.snapshot());
    this.emit('complete', { first });
    if (first) this.emit('unlocked', { kind: 'glide' });
    this.emit('chapter', { chapter: 2, opened: true });
  }

  // ------------------------------------------------------------------ views
  objectiveView(o) {
    const count = this.objectiveCount(o.id);
    return { id: o.id, key: o.key, count, total: o.total, done: count >= o.total, counter: !!o.counter };
  }

  mainState() {
    const q = MAIN_QUESTS[0];
    return {
      id: q.id,
      done: this.done,
      ready: this.readyForTrial,
      objectives: q.objectives.map((o) => this.objectiveView(o)),
    };
  }

  focusObjective() {
    const q = MAIN_QUESTS[0];
    for (const o of q.objectives) {
      const v = this.objectiveView(o);
      if (!v.done) return v;
    }
    return null;
  }

  // ------------------------------------------------------- chapter two
  chapter2View() {
    const q = MAIN_QUESTS[1];
    return {
      id: q.id, chapter: 2, titleKey: q.titleKey, summaryKey: q.summaryKey, unlockKey: q.unlockKey,
      target: q.target,
      state: this.ch2.state === 'done' ? 'done' : this.ch2.state === 'active' ? 'active' : 'locked',
      objectives: CHAPTER2.objectives.map((o) => ({
        id: o.id, key: o.key, count: this.ch2.o[o.id] || 0, total: o.total,
        done: (this.ch2.o[o.id] || 0) >= o.total, counter: o.total > 1,
      })),
      rewards: [q.unlockKey],
    };
  }

  checkChapter2() {
    if (this.ch2.state !== 'active') return;
    if (!CHAPTER2.objectives.every((o) => (this.ch2.o[o.id] || 0) >= o.total)) return;
    this.ch2.state = 'done';
    if (this.ch3.state === 'locked') {
      this.ch3.state = 'active';
      this.emit('chapter', { chapter: 3, opened: true });
    }
    this.save();
    this.emit('change', this.snapshot());
    this.emit('chapter', { chapter: 2, done: true });
  }

  chapter3View() {
    const q = MAIN_QUESTS.find((x) => x.id === 'chapter3');
    return {
      id: q.id, chapter: 3, titleKey: q.titleKey, summaryKey: q.summaryKey, unlockKey: q.unlockKey,
      target: q.target,
      state: this.ch3.state === 'done' ? 'done' : this.ch3.state === 'active' ? 'active' : 'locked',
      objectives: CHAPTER3.objectives.map((o) => ({
        id: o.id, key: o.key, count: this.ch3.o[o.id] || 0, total: o.total,
        done: (this.ch3.o[o.id] || 0) >= o.total, counter: o.total > 1,
      })),
      rewards: [q.unlockKey],
    };
  }

  chapter4View() {
    const q = MAIN_QUESTS.find((x) => x.id === 'chapter4');
    return {
      id: q.id, chapter: 4, titleKey: q.titleKey, summaryKey: q.summaryKey, unlockKey: q.unlockKey,
      target: q.target,
      state: this.ch4.state === 'done' ? 'done' : this.ch4.state === 'active' ? 'active' : 'locked',
      objectives: CHAPTER4.objectives.map((o) => ({
        id: o.id, key: o.key, count: this.ch4.o[o.id] || 0, total: o.total,
        done: (this.ch4.o[o.id] || 0) >= o.total, counter: o.total > 1,
      })),
      rewards: [q.unlockKey],
    };
  }

  checkChapter3() {
    if (this.ch3.state !== 'active') return;
    if (!CHAPTER3.objectives.every((o) => (this.ch3.o[o.id] || 0) >= o.total)) return;
    this.ch3.state = 'done';
    if (this.ch4.state === 'locked') {
      this.ch4.state = 'active';
      this.emit('chapter', { chapter: 4, opened: true });
    }
    this.save();
    this.emit('change', this.snapshot());
    this.emit('chapter', { chapter: 3, done: true });
  }

  checkChapter4() {
    if (this.ch4.state !== 'active') return;
    if (!CHAPTER4.objectives.every((o) => (this.ch4.o[o.id] || 0) >= o.total)) return;
    this.ch4.state = 'done';
    this.save();
    this.emit('change', this.snapshot());
    this.emit('chapter', { chapter: 4, done: true });
  }

  // a story warden fell: tick that chapter's boss objective and move the line
  noteBoss(chapter, objId) {
    const st = chapter === 2 ? this.ch2 : chapter === 3 ? this.ch3 : chapter === 4 ? this.ch4 : null;
    if (!st || st.state !== 'active') return false;
    if ((st.o[objId] || 0) >= 1) return false;
    st.o[objId] = 1;
    this.save();
    const o = MAIN_QUESTS.find((q) => q.chapter === chapter).objectives.find((x) => x.id === objId);
    this.emit('goal', { chapter, id: objId, key: o ? o.key : objId, count: 1, total: 1 });
    this.emit('change', this.snapshot());
    if (chapter === 2) this.checkChapter2();
    else if (chapter === 3) this.checkChapter3();
    else if (chapter === 4) this.checkChapter4();
    return true;
  }

  // a ritual place of the second chapter: only the step in front of him counts
  progressChapter2(objId, n = 1) {
    if (this.ch2.state !== 'active') return { ok: false, reason: 'inactive' };
    const idx = CHAPTER2.objectives.findIndex((o) => o.id === objId);
    if (idx < 0) return { ok: false, reason: 'unknown' };
    const o = CHAPTER2.objectives[idx];
    for (let i = 0; i < idx; i++) {
      const prev = CHAPTER2.objectives[i];
      if ((this.ch2.o[prev.id] || 0) < prev.total) return { ok: false, reason: 'blocked', need: prev };
    }
    if ((this.ch2.o[objId] || 0) >= o.total) return { ok: false, reason: 'done' };
    this.ch2.o[objId] = Math.min(o.total, (this.ch2.o[objId] || 0) + n);
    this.save();
    this.emit('goal', { chapter: 2, id: objId, key: o.key, count: this.ch2.o[objId], total: o.total });
    this.emit('change', this.snapshot());
    this.checkChapter2();
    return { ok: true, count: this.ch2.o[objId], total: o.total, done: this.ch2.o[objId] >= o.total };
  }

  // ---------------------------------------------------------- the side missions
  subOpen() { return this.done || !!(this.opt.openAll); }

  subState(id) {
    const st = this.subs[id];
    if (st && st.state === 'done') return 'done';
    if (st && st.state === 'active') return this.allObjectivesDoneIn(st) ? 'ready' : 'active';
    return this.subOpen() ? 'available' : 'locked';
  }

  allObjectivesDoneIn(st) {
    const def = st && st.id ? SUB_BY_ID[st.id] : null;
    if (!def) return false;
    return def.objectives.every((o) => (st.o[o.id] || 0) >= o.total);
  }

  subRecord(id) {
    if (!this.subs[id]) this.subs[id] = { id, state: 'active', o: {}, at: Date.now() };
    const st = this.subs[id];
    st.id = id;
    return st;
  }

  objDone(o, st) { return (st.o[o.id] || 0) >= o.total; }

  acceptSub(id) {
    if (!SUB_BY_ID[id]) return false;
    if (!this.subOpen()) return false;
    const state = this.subState(id);
    if (state !== 'available') return false;
    const st = this.subRecord(id);
    st.state = 'active';
    st.at = Date.now();
    st.o = {};
    if (!this.track || this.track === 'main' || !this.subs[this.track] || this.subs[this.track].state === 'done') {
      // a fresh mission takes the tracker, so it can always be found
      this.track = id;
    }
    this.save();
    this.emit('subaccept', { id, quest: SUB_BY_ID[id], tracked: this.track === id });
    this.emit('change', this.snapshot());
    return true;
  }

  // one step of one objective: only the objective in front of him takes it
  progressSub(id, objId, n = 1) {
    const q = SUB_BY_ID[id];
    const st = this.subs[id];
    if (!q || !st || st.state !== 'active') return { ok: false, reason: 'inactive' };
    const idx = q.objectives.findIndex((o) => o.id === objId);
    if (idx < 0) return { ok: false, reason: 'unknown' };
    for (let i = 0; i < idx; i++) {
      if (!this.objDone(q.objectives[i], st)) return { ok: false, reason: 'blocked', need: q.objectives[i] };
    }
    const o = q.objectives[idx];
    if (this.objDone(o, st)) return { ok: false, reason: 'done' };
    const before = st.o[objId] || 0;
    st.o[objId] = Math.min(o.total, before + n);
    const now = st.o[objId];
    // a carried load is handed over the moment the step is counted
    if (o.kind === 'mat' && o.take && now >= o.total && this.onTake) this.onTake(o.mat, o.total);
    this.save();
    const done = now >= o.total;
    this.emit('substep', { id, quest: q, objective: o, count: now, total: o.total, done });
    if (done) {
      if (this.allObjectivesDoneIn(st)) {
        if (q.giver.kind === 'board') {
          // a board has nobody to report to: the note's errand is paid where it stands
          this.emit('subready', { id, quest: q });
          const paid = this.turnInSub(id);
          return { ok: true, count: now, total: o.total, done: true, auto: paid };
        }
        this.emit('subready', { id, quest: q });
      }
      this.emit('change', this.snapshot());
    } else {
      this.emit('change', this.snapshot());
    }
    return { ok: true, count: now, total: o.total, done };
  }

  turnInSub(id) {
    const q = SUB_BY_ID[id];
    const st = this.subs[id];
    if (!q || !st || st.state !== 'active') return { ok: false, reason: 'inactive' };
    if (!this.allObjectivesDoneIn(st)) return { ok: false, reason: 'objectives' };
    st.state = 'done';
    st.doneAt = Date.now();
    const grant = q.grant || {};
    if (grant.items) for (const k of Object.keys(grant.items)) this.bag[k] = (this.bag[k] || 0) + grant.items[k];
    if (grant.perk) {
      for (const k of Object.keys(grant.perk)) {
        if (k === 'night') this.perks.night = this.perks.night || !!grant.perk.night;
        else this.perks[k] = (this.perks[k] === undefined ? 1 : this.perks[k]) * grant.perk[k];
      }
      if (this.onPerk) this.onPerk(this.perks);
    }
    if (this.track === id) this.track = this.focusSubId() || 'main';
    this.save();
    if (this.onGrant) this.onGrant(grant, q);
    this.emit('subdone', { id, quest: q, grant });
    this.emit('change', this.snapshot());
    return { ok: true, grant };
  }

  // ---------------------------------------------------------------- tracking
  trackSub(id) {
    if (id === 'main') {
      this.track = 'main';
      this.save();
      this.emit('track', { id: 'main' });
      this.emit('change', this.snapshot());
      return true;
    }
    if (!SUB_BY_ID[id]) return false;
    const state = this.subState(id);
    if (state !== 'active' && state !== 'ready' && state !== 'available') return false;
    this.track = id;
    this.save();
    this.emit('track', { id });
    this.emit('change', this.snapshot());
    return true;
  }

  focusSubId() {
    // the mission in hand: ready to report, then the one under way, then any
    for (const q of SUB_QUESTS) if (this.subState(q.id) === 'ready') return q.id;
    for (const q of SUB_QUESTS) if (this.subState(q.id) === 'active') return q.id;
    return null;
  }

  subView(q) {
    const st = this.subs[q.id];
    const state = this.subState(q.id);
    const o = st ? st.o : {};
    const objectives = q.objectives.map((ob) => ({
      id: ob.id, key: ob.key, kind: ob.kind, count: o[ob.id] || 0, total: ob.total,
      done: (o[ob.id] || 0) >= ob.total,
      counter: ob.total > 1,
    }));
    const next = q.objectives.find((ob) => (o[ob.id] || 0) < ob.total);
    // where the marker of this mission belongs right now
    let target = q.target;
    if (state === 'active') {
      if (next && next.spots && next.spots[0]) target = next.spots.find((s, i) => i >= (o[next.id] || 0)) || next.spots[0];
      else if (next && next.at) target = next.at;
    } else if (state === 'available') {
      target = q.giver.x !== undefined ? { x: q.giver.x, z: q.giver.z } : q.target;
    }
    const giverX = q.giver.x !== undefined ? q.giver.x : q.target.x;
    const giverZ = q.giver.z !== undefined ? q.giver.z : q.target.z;
    return {
      id: q.id, chapter: q.chapter, titleKey: q.titleKey, giverKey: q.giverKey, placeKey: q.placeKey,
      regionKey: q.regionKey, summaryKey: q.summaryKey, storyKey: q.storyKey,
      giverNameKey: q.giver.nameKey, giverTitleKey: q.giver.titleKey, giverKind: q.giver.kind, giverId: q.giver.id,
      objectives, rewardKeys: (q.rewards || []).map((r) => r.key), rewards: q.rewards || [],
      state, tracked: this.track === q.id,
      place: { x: giverX, z: giverZ }, target,
      progress: objectives.filter((x) => x.done).length,
      total: objectives.length,
    };
  }

  // what the giver can offer right now, read by the talk window and the props
  offerFor(kind, id) {
    for (const q of SUB_QUESTS) {
      const state = this.subState(q.id);
      if (q.giver.kind !== kind || q.giver.id !== id) continue;
      if (state === 'available') return { action: 'offer', id: q.id, quest: q };
      if (state === 'ready') return { action: 'turnin', id: q.id, quest: q };
      if (state === 'active') return { action: 'remind', id: q.id, quest: q };
      if (state === 'done') return { action: 'done', id: q.id, quest: q };
    }
    return null;
  }

  // ------------------------------------------------------------------ bag
  useItem(id) {
    if (!this.bag[id] || this.bag[id] <= 0) return null;
    this.bag[id] -= 1;
    if (this.bag[id] <= 0) delete this.bag[id];
    this.save();
    this.emit('change', this.snapshot());
    return { id, left: this.bag[id] || 0 };
  }

  // a quick read of the mission under the tracker
  trackerOf() {
    if (this.track && this.track !== 'main' && SUB_BY_ID[this.track]) {
      const q = SUB_BY_ID[this.track];
      const v = this.subView(q);
      if (v.state === 'done' || v.state === 'locked') return this.mainTracker();
      const next = v.objectives.find((o) => !o.done);
      return {
        kind: 'sub', id: q.id, kickerKey: 'quest.sub', titleKey: q.titleKey,
        giverKey: q.giverKey, giverNameKey: q.giver.nameKey,
        objectiveKey: v.state === 'ready' ? 'quest.reportBack' : (next ? next.key : q.titleKey),
        count: next ? next.count : 0, total: next ? next.total : 0,
        target: v.target, state: v.state,
      };
    }
    return this.mainTracker();
  }

  mainTracker() {
    if (!this.done) {
      const focus = this.focusObjective();
      if (!focus) return null;
      return {
        kind: 'main', id: 'chapter1', kickerKey: 'quest.main', titleKey: 'chapter.1.title',
        objectiveKey: focus.key, count: focus.count, total: focus.total,
        target: MAIN_QUESTS[0].target, state: 'active',
      };
    }
    if (this.ch2.state === 'active') {
      const next = CHAPTER2.objectives.find((o) => (this.ch2.o[o.id] || 0) < o.total);
      if (!next) return null;
      return {
        kind: 'main', id: 'chapter2', kickerKey: 'quest.main', titleKey: 'chapter.2.title',
        objectiveKey: next.key, count: this.ch2.o[next.id] || 0, total: next.total,
        target: next.kind === 'reach' ? next.at : (next.at || next.spots[0]), state: 'active',
      };
    }
    if (this.ch3.state === 'active') {
      const next = CHAPTER3.objectives.find((o) => (this.ch3.o[o.id] || 0) < o.total);
      if (!next) return null;
      return {
        kind: 'main', id: 'chapter3', kickerKey: 'quest.main', titleKey: 'chapter.3.title',
        objectiveKey: next.key, count: this.ch3.o[next.id] || 0, total: next.total,
        target: next.kind === 'reach' ? next.at : (next.at || next.spots[0]), state: 'active',
      };
    }
    if (this.ch4.state === 'active') {
      const next = CHAPTER4.objectives.find((o) => (this.ch4.o[o.id] || 0) < o.total);
      if (!next) return null;
      return {
        kind: 'main', id: 'chapter4', kickerKey: 'quest.main', titleKey: 'chapter.4.title',
        objectiveKey: next.key, count: this.ch4.o[next.id] || 0, total: next.total,
        target: next.kind === 'reach' ? next.at : (next.at || next.spots[0]), state: 'active',
      };
    }
    return null;
  }

  snapshot() {
    const main = MAIN_QUESTS.map((q) => {
      if (q.id === 'chapter2') return this.chapter2View();
      if (q.id === 'chapter3') return this.chapter3View();
      if (q.id === 'chapter4') return this.chapter4View();
      if (q.id !== 'chapter1') {
        return {
          id: q.id, chapter: q.chapter, titleKey: q.titleKey, summaryKey: q.summaryKey,
          unlockKey: q.unlockKey, state: 'locked', objectives: [], rewards: [],
        };
      }
      return {
        id: q.id, chapter: q.chapter, titleKey: q.titleKey, summaryKey: q.summaryKey,
        unlockKey: q.unlockKey, target: q.target,
        state: this.done ? 'done' : 'active',
        objectives: q.objectives.map((o) => ({ ...this.objectiveView(o), ...o })),
        rewards: [q.unlockKey],
      };
    });
    const subs = SUB_QUESTS.map((s) => this.subView(s));
    const tracker = this.trackerOf();
    const counts = { available: 0, active: 0, ready: 0, done: 0 };
    for (const s of subs) counts[s.state] = (counts[s.state] || 0) + 1;
    return {
      glide: this.glide,
      bow: this.bow,
      done: this.done,
      ready: this.readyForTrial,
      main,
      subs,
      subsOpen: this.subOpen(),
      counts,
      chapter2: this.ch2.state, chapter3: this.ch3.state, chapter4: this.ch4.state,
      track: this.track,
      tracker,
      bag: { ...this.bag },
      perks: { ...this.perks },
    };
  }

  // a tiny hook for verification pages: forget everything and start over
  reset() {
    this.accepted = true; this.done = false; this.glide = false; this.bow = false;
    this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0 };
    this.subs = {}; this.bag = {}; this.track = 'main';
    this.ch2 = { state: 'locked', o: { seals: 0, grove: 0, village: 0, warlord: 0 } };
    this.ch3 = { state: 'locked', o: { highland: 0, warlord: 0 } };
    this.ch4 = { state: 'locked', o: { abyss: 0, final: 0 } };
    this.perks = { speed: 1, guard: 1, fireCd: 1, night: false };
    this.save();
    this.emit('change', this.snapshot());
  }
}

void clamp01;
