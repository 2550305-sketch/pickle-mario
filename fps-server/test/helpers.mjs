// GameRoom 단위 테스트용 가짜 런타임(ctx / WebSocket / WebSocketPair).
// 실제 Cloudflare 런타임을 흉내내되, 닫힌 소켓도 목록에 남겨 두어
// '닫히는 중인 소켓' 상황까지 검사할 수 있게 했습니다.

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

export class MockCtx {
  constructor() {
    this.sockets = [];
    this.autoResponse = null;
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

export const fakeEnv = { MAX_PLAYERS: '8' };

/** /ws 업그레이드 요청을 보내고, 서버 쪽 소켓을 돌려줍니다. */
export async function connect(room, { code = 'LOBBY', nick = '선우', headers = {} } = {}) {
  const url = new URL('https://pickle-fps-server.test/ws');
  if (code !== null) url.searchParams.set('room', code);
  if (nick !== null) url.searchParams.set('nick', nick);
  const request = new Request(url, {
    headers: { Upgrade: 'websocket', ...headers }
  });
  const res = await room.fetch(request);
  const ws = room.ctx.sockets[room.ctx.sockets.length - 1];
  return { res, ws };
}

/** 소켓이 보낸 메시지를 JSON 객체로 보냅니다. */
export async function send(room, ws, obj) {
  await room.webSocketMessage(ws, JSON.stringify(obj));
}

/** 소켓 하나가 방을 떠난 것으로 처리합니다. */
export function close(room, ws, code = 1006, reason = '') {
  room.webSocketClose(ws, code, reason, false);
}

export function messagesOf(ws) {
  return ws.messages();
}
