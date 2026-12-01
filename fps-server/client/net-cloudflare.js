// 피클 FPS 클라이언트용 Cloudflare WebSocket 연결 도우미 (브라우저).
//
// 지금 fps/index.html 의 PeerJS(NET) 계층을 이걸로 바꾸면 서버가 방·로스터·중계를 맡습니다.
//   const net = new CloudNet({ base: 'wss://pickle-fps-server.내서브도메인.workers.dev', room: 'K7M2Q', nick: '선우' });
//   net.on('message', (msg) => netHandle(msg));      // 기존 netHandle 그대로 사용
//   net.on('status', (text, kind) => netStatus(text, kind));
//   await net.connect();
//
// 서버가 정해 주는 값: net.id(내 id), net.host(방장 id), net.roster, net.opt, net.map

export class CloudNet {
  constructor({ base, room = 'LOBBY', nick = '플레이어', timeoutMs = 12000 } = {}) {
    this.base = String(base || '').replace(/\/+$/, '');
    this.room = String(room || 'LOBBY').toUpperCase();
    this.nick = nick;
    this.timeoutMs = timeoutMs;

    this.ws = null;
    this.id = null;
    this.host = null;
    this.roster = [];
    this.opt = '1v1';
    this.map = null;
    this.max = 8;
    this.state = 'idle';
    this.latency = null;
    this.lastError = null;
    this._pingAt = 0;
    this._handlers = { message: [], status: [], close: [] };
  }

  on(type, fn) {
    if (this._handlers[type]) this._handlers[type].push(fn);
    return this;
  }
  _emit(type, ...args) {
    (this._handlers[type] || []).forEach((fn) => {
      try { fn(...args); } catch (e) { console.error(e); }
    });
  }
  _status(text, kind = '') {
    this._emit('status', text, kind);
  }

  get isHost() {
    return !!this.id && this.id === this.host;
  }

  /** 연결하고 welcome 이 올 때까지 기다립니다. 실패하면 Error 를 던집니다. */
  connect() {
    if (!this.base) return Promise.reject(new Error('서버 주소(base)가 없어요'));
    const url = `${this.base.replace(/^http/, 'ws')}/ws?room=${encodeURIComponent(this.room)}&nick=${encodeURIComponent(this.nick)}`;
    this._status('서버에 연결하는 중…');

    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(url);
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

      ws.onopen = () => {
        this.state = 'open';
        this._status('서버에 연결됐어요. 방 정보를 받는 중…');
        // 서버가 접속 즉시 welcome 을 보내지만, 닉네임을 한 번 더 알려 줍니다.
        this.send({ t: 'hello', name: this.nick });
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (!msg || typeof msg !== 'object') return;

        if (msg.t === 'welcome') {
          this.id = msg.id;
          this.host = msg.host;
          this.roster = msg.roster || [];
          this.opt = msg.opt || this.opt;
          this.map = msg.map || this.map;
          this.max = msg.max || this.max;
          this.state = 'ready';
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            this._status('방에 들어왔어요! 방 코드 ' + this.room, 'ok');
            resolve(this);
          }
        } else if (msg.t === 'roster') {
          this.roster = msg.roster || [];
          if (msg.host) this.host = msg.host;
        } else if (msg.t === 'host') {
          this.host = msg.hostId;
          if (msg.roster) this.roster = msg.roster;
        } else if (msg.t === 'join' || msg.t === 'leave') {
          if (msg.roster) this.roster = msg.roster;
          if (msg.hostId) this.host = msg.hostId;
        } else if (msg.t === 'pong') {
          if (this._pingAt) {
            this.latency = Math.round(performance.now() - this._pingAt);
            this._pingAt = 0;
          }
        } else if (msg.t === 'error') {
          this.lastError = msg.code || 'error';
          if (!settled && (msg.code === 'room_full')) {
            settled = true;
            clearTimeout(timer);
            reject(new Error('room_full'));
          }
        }

        this._emit('message', msg);
      };

      ws.onerror = () => {
        this._status('연결 중 오류가 났어요. 서버 주소를 확인해 주세요.', 'err');
      };

      ws.onclose = (ev) => {
        this.state = 'closed';
        const wasReady = !!this.id;
        this.id = null;
        this._emit('close', { code: ev.code, reason: ev.reason, wasReady });
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this._status('방에 들어가지 못했어요. 방이 가득 찼거나 서버 주소를 확인해 주세요.', 'err');
          reject(new Error('closed:' + ev.code));
        } else if (wasReady) {
          this._status('서버와 연결이 끊겼어요.', 'err');
        }
      };
    });
  }

  /** JSON 메시지 전송. 연결이 없으면 조용히 버립니다. */
  send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  /** 자동 응답 핑(서버 비용 0). 돌아온 pong 까지의 시간이 this.latency 에 ms 로 들어갑니다. */
  ping() {
    if (!this.ws || this.ws.readyState !== 1) return;
    this._pingAt = performance.now();
    try { this.ws.send('{"t":"ping"}'); } catch (_) {}
  }

  /** 방에서 나갑니다. */
  close() {
    if (!this.ws) return;
    try { this.ws.send(JSON.stringify({ t: 'leave' })); } catch (_) {}
    try { this.ws.close(1000, 'bye'); } catch (_) {}
    this.ws = null;
    this.id = null;
    this.state = 'idle';
  }
}

/** 5자리 방 코드(헷갈리는 O/0/I/1 제외). */
export function makeRoomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
