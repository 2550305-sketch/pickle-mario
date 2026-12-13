// Story progress: the main chapters and the sub missions, and what the player
// has done. The first chapter ("잿불의 눈뜸") is the gate on gliding: talk to
// Asel, reach the lake shore, show the ember in your hand, then light the three
// wind runes of the altar. Finishing it unlocks the ether wings and the whole
// state is kept in localStorage.
import { WORLD } from './world.js';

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
    titleKey: 'chapter.2.title', summaryKey: 'chapter.2.summary', unlockKey: 'chapter.2.unlock',
  },
  {
    id: 'chapter3', chapter: 3, locked: true,
    titleKey: 'chapter.3.title', summaryKey: 'chapter.3.summary', unlockKey: 'chapter.3.unlock',
  },
];

export const SUB_QUESTS = [
  {
    id: 'secretRecipe', locked: true,
    titleKey: 'sub.secretRecipe.title', giverKey: 'sub.secretRecipe.giver',
    placeKey: 'sub.secretRecipe.place', summaryKey: 'sub.secretRecipe.summary',
    objectiveKeys: ['sub.secretRecipe.objective1', 'sub.secretRecipe.objective2', 'sub.secretRecipe.objective3'],
    rewardKeys: ['sub.secretRecipe.reward1', 'sub.secretRecipe.reward2'],
  },
  {
    id: 'pavilionBell', locked: true,
    titleKey: 'sub.pavilionBell.title', giverKey: 'sub.pavilionBell.giver',
    placeKey: 'sub.pavilionBell.place', summaryKey: 'sub.pavilionBell.summary',
    objectiveKeys: ['sub.pavilionBell.objective1', 'sub.pavilionBell.objective2', 'sub.pavilionBell.objective3'],
    rewardKeys: ['sub.pavilionBell.reward1', 'sub.pavilionBell.reward2'],
  },
  {
    id: 'mountainOffering', locked: true,
    titleKey: 'sub.mountainOffering.title', giverKey: 'sub.mountainOffering.giver',
    placeKey: 'sub.mountainOffering.place', summaryKey: 'sub.mountainOffering.summary',
    objectiveKeys: ['sub.mountainOffering.objective1', 'sub.mountainOffering.objective2', 'sub.mountainOffering.objective3'],
    rewardKeys: ['sub.mountainOffering.reward1', 'sub.mountainOffering.reward2'],
  },
  {
    id: 'sporeLantern', locked: true,
    titleKey: 'sub.sporeLantern.title', giverKey: 'sub.sporeLantern.giver',
    placeKey: 'sub.sporeLantern.place', summaryKey: 'sub.sporeLantern.summary',
    objectiveKeys: ['sub.sporeLantern.objective1', 'sub.sporeLantern.objective2', 'sub.sporeLantern.objective3'],
    rewardKeys: ['sub.sporeLantern.reward1', 'sub.sporeLantern.reward2'],
  },
  {
    id: 'worldTreeRoots', locked: true,
    titleKey: 'sub.worldTreeRoots.title', giverKey: 'sub.worldTreeRoots.giver',
    placeKey: 'sub.worldTreeRoots.place', summaryKey: 'sub.worldTreeRoots.summary',
    objectiveKeys: ['sub.worldTreeRoots.objective1', 'sub.worldTreeRoots.objective2', 'sub.worldTreeRoots.objective3'],
    rewardKeys: ['sub.worldTreeRoots.reward1', 'sub.worldTreeRoots.reward2'],
  },
  {
    id: 'stoneWallAsh', locked: true,
    titleKey: 'sub.stoneWallAsh.title', giverKey: 'sub.stoneWallAsh.giver',
    placeKey: 'sub.stoneWallAsh.place', summaryKey: 'sub.stoneWallAsh.summary',
    objectiveKeys: ['sub.stoneWallAsh.objective1', 'sub.stoneWallAsh.objective2', 'sub.stoneWallAsh.objective3'],
    rewardKeys: ['sub.stoneWallAsh.reward1', 'sub.stoneWallAsh.reward2'],
  },
];

export class Quests {
  constructor(opts = {}) {
    this.opt = opts;
    this.accepted = true;        // the first chapter is live from the first breath
    this.done = false;
    this.glide = false;
    this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0 };
    this.subs = {};
    this.listeners = { objective: null, progress: null, complete: null, unlocked: null, change: null };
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
      if (!raw) return;
      this.accepted = raw.accepted !== false;
      this.done = !!raw.done;
      this.glide = !!raw.glide;
      this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0, ...(raw.objectives || {}) };
      this.subs = raw.subs || {};
    } catch (e) { /* ignore a broken save */ }
  }

  save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        v: 1, accepted: this.accepted, done: this.done, glide: this.glide,
        objectives: this.objectives, subs: this.subs,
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
  noteTalk() { return this.setObjective('talk', 1); }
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

  update(dt, player) {
    if (!player || !this.accepted || this.done) return;
    this._t -= dt;
    if (this._t > 0) return;
    this._t = 0.2;
    // the lake shore: close enough that the camp never counts, wide enough that
    // walking up to the beach does
    if (!this.lakeDone) {
      const d = Math.hypot(player.pos.x - WORLD.lake.x, player.pos.z - WORLD.lake.z);
      if (d < WORLD.lake.r + 25) this.noteLake();
    }
    if (!this.fireDone && (player.castFireballSeen || player.meteorSeen)) this.noteFire();
  }

  checkComplete() {
    if (this.done || !this.allObjectivesDone) return;
    this.done = true;
    const first = !this.glide;
    this.glide = true;
    this.save();
    this.emit('change', this.snapshot());
    this.emit('complete', { first });
    if (first) this.emit('unlocked', { kind: 'glide' });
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

  snapshot() {
    const main = MAIN_QUESTS.map((q) => {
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
    const subs = SUB_QUESTS.map((s) => ({
      id: s.id, titleKey: s.titleKey, giverKey: s.giverKey, placeKey: s.placeKey,
      summaryKey: s.summaryKey,
      objectiveKeys: s.objectiveKeys, rewardKeys: s.rewardKeys,
      state: this.subs[s.id] ? 'active' : 'locked',
    }));
    const focus = this.focusObjective();
    return {
      glide: this.glide,
      done: this.done,
      ready: this.readyForTrial,
      main,
      subs,
      subsOpen: false,
      tracker: focus && !this.done ? {
        kickerKey: 'quest.main', titleKey: 'chapter.1.title',
        objectiveKey: focus.key, count: focus.count, total: focus.total,
        target: MAIN_QUESTS[0].target,
      } : null,
    };
  }

  // a tiny hook for verification pages: forget everything and start over
  reset() {
    this.accepted = true; this.done = false; this.glide = false;
    this.objectives = { talk: 0, lake: 0, fire: 0, altar: 0 };
    this.subs = {};
    this.save();
    this.emit('change', this.snapshot());
  }
}
