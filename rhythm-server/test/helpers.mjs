// Durable Object 단위 테스트용 가짜 런타임(ctx / storage / WebSocket / WebSocketPair).
// 실제 Cloudflare 런타임을 흉내내되, 닫힌 소켓도 목록에 남겨 두어
// '나가는 중인 소켓'까지 검사할 수 있게 했습니다.

export class MockWS {
  constructor() {
    this.sent = [];
    this.attachment = null;
    this.closed = null;
    this.open = true;
  }
  send(data) {
    if (!this.open) throw new Error('socket closed');
    this.sent.push(String(data));
  }
  close(code = 1000, reason = '') {
    this.open = false;
    this.closed = { code, reason };
  }
  serializeAttachment(value) {
    this.attachment = value == null ? null : JSON.parse(JSON.stringify(value));
  }
  deserializeAttachment() {
    return this.attachment == null ? null : JSON.parse(JSON.stringify(this.attachment));
  }
  messages() {
    return this.sent.map((s) => JSON.parse(s));
  }
  last() {
    const list = this.messages();
    return list[list.length - 1];
  }
  clear() {
    this.sent = [];
  }
}

export class MockStorage {
  constructor() {
    this.data = new Map();
    this.alarmAt = null;
  }
  async get(key) {
    const v = this.data.get(key);
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }
  async put(key, value) {
    this.data.set(key, value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  }
  async delete(key) {
    this.data.delete(key);
  }
  async setAlarm(ts) {
    this.alarmAt = typeof ts === 'number' ? ts : ts.getTime();
  }
  async getAlarm() {
    return this.alarmAt;
  }
  async deleteAlarm() {
    this.alarmAt = null;
  }
}

export class MockCtx {
  constructor() {
    this.sockets = [];
    this.autoResponse = null;
    this.storage = new MockStorage();
  }
  acceptWebSocket(ws) {
    this.sockets.push(ws);
  }
  getWebSockets() {
    return this.sockets.slice();
  }
  setWebSocketAutoResponse(pair) {
    this.autoResponse = pair;
  }
  remove(ws) {
    this.sockets = this.sockets.filter((s) => s !== ws);
  }
}

/** Node에는 WebSocketPair가 없어 테스트용으로만 흉내냅니다. */
export function installWebSocketPair() {
  if (typeof globalThis.WebSocketRequestResponsePair !== 'function') {
    globalThis.WebSocketRequestResponsePair = class WebSocketRequestResponsePair {
      constructor(request, response) {
        this.request = request;
        this.response = response;
      }
    };
  }
  if (typeof globalThis.WebSocketPair === 'function') return;
  globalThis.WebSocketPair = class WebSocketPair {
    constructor() {
      this[0] = { kind: 'client' };
      this[1] = new MockWS();
    }
  };
}

installWebSocketPair();

export const ROOM_ENV = {
  COUNTDOWN_MS: '3000',
  QUICK_FILL_MS: '10000',
  AUTO_GRACE_MS: '4000',
  MAX_PLAYERS: '4'
};

/** RhythmRoom 테스트용 가짜 env. */
export function makeRoomEnv(overrides = {}) {
  return { ...ROOM_ENV, ...overrides };
}

/** MatchMaker 테스트용 가짜 env — ROOM 바인딩이 /setup 호출을 기록합니다. */
export function makeMatchEnv(overrides = {}) {
  const setups = [];
  let failNextSetup = false;
  const roomBinding = {
    idFromName(name) { return 'do:' + name; },
    get(id) {
      return {
        async fetch(input, init = {}) {
          const url = typeof input === 'string' ? input : input.url;
          const method = init.method || (input instanceof Request ? input.method : 'GET');
          let body = null;
          if (init.body) {
            try { body = JSON.parse(init.body); } catch (_) { body = String(init.body); }
          } else if (input instanceof Request) {
            try { body = await input.clone().json(); } catch (_) { body = null; }
          }
          setups.push({ id, url, method, body });
          if (failNextSetup) {
            failNextSetup = false;
            return new Response(JSON.stringify({ ok: false, error: 'boom' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
          }
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
      };
    },
    get setups() { return setups; },
    failNext() { failNextSetup = true; }
  };
  const env = { ...ROOM_ENV, QUICK_FILL_MS: '10000', ROOM: roomBinding, ...overrides };
  return { env, setups: roomBinding.setups, roomBinding };
}

/** /ws 업그레이드 요청을 보내고, 서버 쪽 소켓을 돌려줍니다. (응답이 거절이면 ws 는 null) */
export async function connect(server, params = {}) {
  const url = new URL('https://rhythm.example.test/ws');
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const request = new Request(url, { headers: { Upgrade: 'websocket' } });
  const before = server.ctx ? server.ctx.sockets.length : 0;
  const res = await server.fetch(request);
  const sockets = server.ctx.sockets;
  const ws = sockets.length > before ? sockets[sockets.length - 1] : null;
  return { res, ws };
}

/** 소켓이 보낸 메시지를 JSON 객체로 보냅니다. */
export async function send(server, ws, obj) {
  await server.webSocketMessage(ws, JSON.stringify(obj));
}

/** 소켓 하나가 끊긴 것으로 처리합니다. */
export async function close(server, ws, code = 1006, reason = '') {
  await server.webSocketClose(ws, code, reason, false);
}

/** 특정 소켓이 받은 메시지 중 t 가 같은 것만. */
export function byType(ws, t) {
  return ws.messages().filter((m) => m && m.t === t);
}

/** 마지막으로 받은 메시지. */
export function lastOf(ws, t) {
  const list = byType(ws, t);
  return list.length ? list[list.length - 1] : null;
}

/** 보낸 메시지(JSON) 배열. */
export function sentJSON(ws) {
  return ws.messages();
}
