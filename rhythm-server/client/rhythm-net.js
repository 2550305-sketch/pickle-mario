// 《리듬 히어로즈》 클라이언트용 Cloudflare WebSocket 연결 도우미 (브라우저).
//
//   import { RhythmNet } from './rhythm-net.js';
//   const net = new RhythmNet({ base: 'wss://<워커주소>', nick: '선우' });
//   net.on('message', (msg) => handleServerMessage(msg));   // 모든 서버 메시지(JSON)
//   net.on('status', (text, kind) => showStatus(text, kind));
//
//   // 1) 친구 방 만들기 (모드·스테이지 선택 → 서버가 5자리 방 코드를 발급)
//   await net.connectRoom({ mode: 'coop', stage: 3, playMode: 'real' });
//   console.log(net.code, net.label);        // 예: 'K7M2Q', '1/4'
//
//   // 2) 친구 방 코드로 입장
//   await net.connectRoom({ code: 'K7M2Q' });
//
//   // 3) 온라인 매치(랜덤 빠른 매칭) — 대기열 queue(1/4→2/4→…) 를 받다가 matched 가 오면
//   //    받은 code 로 다시 connectRoom({ code }) 하면 됩니다.
//   await net.connectQuick({ mode: 'versus' });
//   net.on('matched', async (m) => { const room = new RhythmNet({ base, nick }); await room.connectRoom({ code: m.code }); });
//
// 서버가 알려 주는 값: net.code, net.myId, net.host, net.isHost, net.state, net.startAt,
//                     net.players, net.count, net.maxPlayers, net.label("2/4"), net.mode, net.stage, net.playMode

const CLOSE_REASONS = new Set([
  'room_full', 'in_progress', 'code_taken', 'bad_mode', 'bad_stage', 'bad_play_mode', 'bad_code', 'bad_request', 'queue_full'
]);

export class RhythmNet {
  constructor({ base = '', nick = '플레이어', timeoutMs = 12000 } = {}) {
    this.base = String(base || '').replace(/\/+$/, '');
    this.nick = nick;
    this.timeoutMs = timeoutMs;

    this.ws = null;
    this.context = null;     // 'room' | 'queue'
    this.myId = null;
    this.code = null;
    this.mode = null;
    this.stage = null;
    this.playMode = null;
    this.state = 'idle';     // idle | connecting | lobby | countdown | playing | results | queue | matched | closed
    this.host = null;
    this.players = [];
    this.count = 0;
    this.maxPlayers = 4;
    this.label = '0/4';
    this.startAt = 0;
    this.countdownMs = 3000;
    this.fillAt = 0;
    this.matched = null;
    this.finished = null;
    this.lastResult = null;
    this.latency = null;
    this.lastError = null;
    this._pingAt = 0;
    this._handlers = { message: [], status: [], close: [], matched: [], finished: [] };
  }

  on(type, fn) {
    if (!this._handlers[type]) this._handlers[type] = [];
    this._handlers[type].push(fn);
    return this;
  }

  _emit(type, ...args) {
    for (const fn of (this._handlers[type] || []).slice()) {
      try { fn(...args); } catch (e) { console.error(e); }
    }
  }

  _status(text, kind = '') {
    this._emit('status', text, kind);
  }

  get isHost() {
    return !!this.myId && this.myId === this.host;
  }

  /** 친구 방 만들기(code 없음) 또는 코드로 입장(code 있음). welcome 이 올 때까지 기다립니다. */
  connectRoom({ code = null, mode = 'coop', stage = 1, playMode = 'real' } = {}) {
    const q = new URLSearchParams();
    if (code) {
      q.set('code', String(code).toUpperCase());
    } else {
      q.set('mode', mode);
      q.set('stage', String(stage));
      q.set('playMode', playMode);
    }
    q.set('nick', this.nick);
    return this._connect(`/ws?${q.toString()}`, 'room');
  }

  /** 온라인 매치(랜덤 빠른 매칭) 대기열에 들어갑니다. */
  connectQuick({ mode = 'coop' } = {}) {
    const q = new URLSearchParams();
    q.set('match', 'quick');
    q.set('mode', mode);
    q.set('nick', this.nick);
    return this._connect(`/ws?${q.toString()}`, 'queue');
  }

  _connect(path, expectContext) {
    if (!this.base) return Promise.reject(new Error('서버 주소(base)가 없어요'));
    const wsUrl = `${this.base.replace(/^http/, 'ws')}${path}`;
    this._status('서버에 연결하는 중…');
    this.context = expectContext;

    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(wsUrl);
      } catch (e) {
        return reject(e);
      }
      this.ws = ws;
      this.state = 'connecting';

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.lastError = 'timeout';
        try { ws.close(); } catch (_) {}
        this._status('서버 응답이 없어요. 잠시 후 다시 시도해 주세요.', 'err');
        reject(new Error('timeout'));
      }, this.timeoutMs);

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (!msg || typeof msg !== 'object') return;

        if (msg.t === 'welcome') {
          this._applyWelcome(msg);
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            if (this.context === 'queue') this._status(`매칭 대기 중… (${this.label})`, 'ok');
            else this._status(`방에 들어왔어요! 방 코드 ${this.code}`, 'ok');
            resolve(this);
          }
        } else {
          this._applyMessage(msg);
        }
        this._emit('message', msg);
      };

      ws.onerror = () => {
        this._status('연결 중 오류가 났어요. 서버 주소를 확인해 주세요.', 'err');
      };

      ws.onclose = (ev) => {
        this.state = 'closed';
        const wasReady = !!this.myId;
        this._emit('close', { code: ev.code, reason: ev.reason, wasReady });
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this._status('연결하지 못했어요. 방이 가득 찼거나 서버 주소를 확인해 주세요.', 'err');
          reject(new Error((this.lastError || 'closed') + ':' + ev.code));
        } else if (wasReady) {
          this._status('서버와 연결이 끊겼어요.', 'err');
        }
      };
    });
  }

  _applyWelcome(msg) {
    this.myId = msg.id;
    this.mode = msg.mode || this.mode;
    this.maxPlayers = msg.maxPlayers || 4;
    this.count = msg.count != null ? msg.count : this.count;
    this.label = msg.label || this.label;
    if (msg.context === 'queue' || this.context === 'queue') {
      this.context = 'queue';
      this.state = 'queue';
      if (msg.fillAt) this.fillAt = msg.fillAt;
      this._status(`매칭 대기 중… (${this.label})`, 'ok');
      return;
    }
    this.context = 'room';
    this.code = msg.code;
    this.stage = msg.stage;
    this.playMode = msg.playMode;
    this.state = msg.state || 'lobby';
    this.host = msg.host != null ? msg.host : msg.hostId;
    this.players = msg.players || [];
    this.startAt = msg.startAt || 0;
    this.countdownMs = msg.countdownMs || 3000;
  }

  _applyMessage(msg) {
    switch (msg.t) {
      case 'room':
        this.code = msg.code || this.code;
        this.mode = msg.mode || this.mode;
        this.stage = msg.stage != null ? msg.stage : this.stage;
        this.playMode = msg.playMode || this.playMode;
        this.state = msg.state || this.state;
        this.host = msg.host != null ? msg.host : msg.hostId;
        this.players = msg.players || this.players;
        if (msg.count != null) this.count = msg.count;
        if (msg.maxPlayers) this.maxPlayers = msg.maxPlayers;
        if (msg.label) this.label = msg.label;
        if (msg.startAt) this.startAt = msg.startAt;
        break;
      case 'queue':
        this.context = 'queue';
        this.state = 'queue';
        this.mode = msg.mode || this.mode;
        this.count = msg.count;
        this.maxPlayers = msg.maxPlayers || 4;
        this.label = msg.label;
        this.fillAt = msg.fillAt || 0;
        this.players = msg.players || [];
        break;
      case 'matched':
        this.state = 'matched';
        this.matched = msg;
        this.code = msg.code;
        this.mode = msg.mode;
        this.stage = msg.stage;
        this.playMode = msg.playMode;
        this.count = msg.count;
        this.maxPlayers = msg.maxPlayers || 4;
        this.label = msg.label;
        this._emit('matched', msg);
        break;
      case 'join':
        this._applyRoster(msg);
        break;
      case 'leave':
        this._applyRoster(msg);
        if (msg.id === this.myId) this.myId = null;
        break;
      case 'host':
        this.host = msg.host != null ? msg.host : msg.hostId;
        this._applyRoster(msg);
        break;
      case 'ready':
        this._applyRoster(msg);
        break;
      case 'settings':
        this._applyRoster(msg);
        if (msg.mode) this.mode = msg.mode;
        if (msg.stage != null) this.stage = msg.stage;
        if (msg.playMode) this.playMode = msg.playMode;
        break;
      case 'start':
        this._applyRoster(msg);
        this.state = 'countdown';
        this.host = msg.host != null ? msg.host : msg.hostId;
        this.startAt = msg.startAt || 0;
        this.countdownMs = msg.countdownMs || 3000;
        this.mode = msg.mode || this.mode;
        this.stage = msg.stage != null ? msg.stage : this.stage;
        this.playMode = msg.playMode || this.playMode;
        this.finished = null;
        break;
      case 'cancel':
        this._applyRoster(msg);
        this.state = 'lobby';
        this.startAt = 0;
        break;
      case 'result':
        this.lastResult = msg;
        this._applyRoster(msg);
        break;
      case 'finished':
        this.state = 'results';
        this.finished = msg;
        this._applyRoster(msg);
        this._emit('finished', msg);
        break;
      case 'rematch':
        this._applyRoster(msg);
        this.state = 'lobby';
        this.startAt = 0;
        this.finished = null;
        this.lastResult = null;
        break;
      case 'hit':
      case 'state':
      case 'emote':
        if (msg.id === this.myId) {
          if (msg.combo != null) this.combo = msg.combo;
          if (msg.score != null) this.score = msg.score;
          if (msg.accuracy != null) this.accuracy = msg.accuracy;
        }
        break;
      case 'pong':
        if (this._pingAt) {
          this.latency = Math.round(performance.now() - this._pingAt);
          this._pingAt = 0;
        }
        break;
      case 'error':
        this.lastError = msg.code || 'error';
        break;
      default:
        break;
    }
  }

  _applyRoster(msg) {
    if (msg.players) this.players = msg.players;
    if (msg.count != null) this.count = msg.count;
    if (msg.maxPlayers) this.maxPlayers = msg.maxPlayers;
    if (msg.label) this.label = msg.label;
    if (msg.host != null) this.host = msg.host;
    else if (msg.hostId != null) this.host = msg.hostId;
  }

  /** JSON 메시지 전송. 연결이 없으면 조용히 false. */
  send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  sendReady(ready = true) { return this.send({ t: 'ready', ready }); }
  sendSettings(patch) { return this.send({ t: 'settings', ...patch }); }
  sendStart(extra = {}) { return this.send({ t: 'start', ...extra }); }
  sendCancel() { return this.send({ t: 'cancel' }); }
  sendHit(hit) { return this.send({ t: 'hit', ...hit }); }
  sendState(state) { return this.send({ t: 'state', ...state }); }
  sendEmote(text) { return this.send({ t: 'emote', text }); }
  sendResult(result) { return this.send({ t: 'result', ...result }); }
  sendRematch() { return this.send({ t: 'rematch' }); }

  /** 자동 응답 핑(서버 비용 0). 돌아온 pong 까지의 시간이 this.latency(ms)에 들어갑니다. */
  ping() {
    if (!this.ws || this.ws.readyState !== 1) return;
    this._pingAt = performance.now();
    try { this.ws.send('{"t":"ping"}'); } catch (_) {}
  }

  /** 방/대기열에서 나갑니다. */
  close() {
    if (!this.ws) return;
    try { this.ws.send(JSON.stringify({ t: 'leave' })); } catch (_) {}
    try { this.ws.close(1000, 'bye'); } catch (_) {}
    this.ws = null;
    this.myId = null;
  }
}

export { CLOSE_REASONS };
