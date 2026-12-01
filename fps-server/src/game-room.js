// GameRoom — Cloudflare Durable Object (WebSocket Hibernation API).
//
// 방 하나(방 코드 하나)에 Durable Object 인스턴스 하나가 붙습니다.
// 무료 요금제에서도 오래 걸려 있는 WebSocket 비용을 아끼려고 Hibernation API를 쓰므로,
// 플레이어 정보는 메모리가 아니라 WebSocket attachment에 실어 두고,
// 필요할 때마다 ctx.getWebSockets()로 다시 읽습니다.

import {
  SERVICE, VERSION, DEFAULT_ROOM, PLAYERS_DEFAULT, PLAYERS_CAP,
  MESSAGE_BYTES_MAX, RATE_WINDOW_MS, RATE_MESSAGES_MAX,
  RELAY_TYPES, HOST_ONLY_TYPES, SELF_ID_TYPES, SERVER_TYPES,
  sanitizeRoom, sanitizeName, sanitizeMap, sanitizeText,
  sanitizeRoster, scrubNumbers, clampNumber, byteLength, jsonResponse
} from './protocol.js';

const PING_TEXT = JSON.stringify({ t: 'ping' });
const PONG_TEXT = JSON.stringify({ t: 'pong' });

/** id 에서 숫자만 뽑습니다(p3 -> 3). */
function idNumber(id) {
  const m = /^p(\d+)$/.exec(String(id || ''));
  return m ? Number(m[1]) : 0;
}

/** 101 Switching Protocols 응답. Node 같은 로컬 테스트 런타임에서는 101 Response를 만들 수 없어 같은 모양의 객체로 대신합니다. */
function upgradeResponse(client) {
  try {
    return new Response(null, { status: 101, webSocket: client });
  } catch (_) {
    return { status: 101, webSocket: client };
  }
}

export class GameRoom {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env || {};
    // 요율 제한 카운터와 '떠난 사람' 표시는 메모리에만 둡니다. 잠들었다 깨면 0부터 다시 셉니다.
    // (WebSocket 객체는 이벤트마다 다른 래퍼일 수 있어서 소켓이 아니라 접속자 id로 셉니다.)
    this.rates = new Map();
    this.departed = new Set();

    // {"t":"ping"} 을 그대로 보내면 DO를 깨우지 않고 런타임이 {"t":"pong"} 을 돌려줍니다.
    // (비용 0의 연결 확인용. 시각을 실은 핑은 webSocketMessage에서 처리합니다.)
    try {
      if (typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING_TEXT, PONG_TEXT));
      }
    } catch (_) { /* 로컬 테스트/구버전 런타임에서는 그냥 넘어갑니다. */ }
  }

  /* ------------------------------ HTTP ------------------------------ */

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/ws') return this.handleUpgrade(request, url);
    if (path === '/status') return jsonResponse(this.status(url));

    return jsonResponse({ ok: false, error: 'not_found', message: '없는 경로예요.' }, 404);
  }

  /** 방 상태(접속자 목록). Worker의 GET /rooms/:code 에서 부릅니다. */
  status(url) {
    const roster = this.roster();
    return {
      ok: true,
      service: SERVICE,
      version: VERSION,
      room: this.roomCode(url),
      count: roster.length,
      max: this.maxPlayers(),
      host: this.hostId(),
      players: roster
    };
  }

  async handleUpgrade(request, url) {
    const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return jsonResponse({ ok: false, error: 'expected_websocket', message: 'WebSocket 업그레이드 요청이 필요해요.' }, 426);
    }

    const room = this.roomCode(url);
    const max = this.maxPlayers();
    const existing = this.players();
    if (existing.length >= max) {
      return jsonResponse({
        ok: false, error: 'room_full', room, max,
        message: `방이 가득 찼어요 (${max}명).`
      }, 503);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const host = existing.length === 0;
    const player = {
      id: this.nextId(existing),
      name: sanitizeName(url.searchParams.get('nick')),
      team: existing.length % 2,
      host,
      ready: false,
      room,
      joinedAt: Date.now()
    };
    server.serializeAttachment(player);
    this.departed.delete(player.id);

    const roster = this.roster();
    this.send(server, this.welcomePayload(player, room, roster));
    this.broadcast({
      t: 'join',
      id: player.id,
      name: player.name,
      team: player.team,
      host: player.host,
      hostId: this.hostId(),
      roster
    }, server);

    return upgradeResponse(client);
  }

  /* --------------------------- WebSocket --------------------------- */

  async webSocketMessage(ws, message) {
    const player = this.info(ws);
    if (!player) {
      // attachment이 없는 소켓은 정상 흐름에서는 없습니다. 방어적으로 닫습니다.
      this.kick(ws, 1011, 'no_session');
      return;
    }

    const text = typeof message === 'string' ? message : this.decode(message);
    if (typeof text !== 'string') {
      this.sendError(ws, 'bad_message', '텍스트 메시지만 받아요.');
      return;
    }
    if (byteLength(text) > MESSAGE_BYTES_MAX) {
      this.sendError(ws, 'too_large', '메시지가 너무 커요.');
      return;
    }
    if (!this.allow(player.id)) {
      this.sendError(ws, 'rate_limited', '메시지를 너무 빨리 보냈어요.');
      this.kick(ws, 1008, 'rate_limited');
      return;
    }

    let msg;
    try {
      msg = JSON.parse(text);
    } catch (_) {
      this.sendError(ws, 'bad_json', 'JSON 형식이 아니에요.');
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      this.sendError(ws, 'bad_message', '메시지 형식이 올바르지 않아요.');
      return;
    }

    const t = typeof msg.t === 'string' ? msg.t : '';
    if (!t) {
      this.sendError(ws, 'missing_type', 't(메시지 종류)가 없어요.');
      return;
    }

    switch (t) {
      case 'ping':
        this.send(ws, { t: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : null, serverTime: Date.now() });
        return;
      case 'hello':
        this.onHello(ws, msg, player);
        return;
      case 'leave':
        this.onLeave(ws, player, typeof msg.reason === 'string' ? msg.reason : 'client_leave');
        return;
      case 'chat':
      case 'emote':
        this.onChat(ws, msg, player, t);
        return;
      case 'ready':
        this.onReady(ws, msg, player);
        return;
      default:
        break;
    }

    if (SERVER_TYPES.has(t)) {
      this.sendError(ws, 'server_type', `${t} 는 서버만 보낼 수 있어요.`);
      return;
    }
    if (!RELAY_TYPES.has(t)) {
      this.sendError(ws, 'unknown_type', `모르는 메시지 종류예요: ${t}`);
      return;
    }
    if (HOST_ONLY_TYPES.has(t) && !player.host) {
      this.sendError(ws, 'not_host', '방장만 시작할 수 있어요.');
      return;
    }

    const out = this.prepareRelay(t, msg, player);
    if (!out) {
      this.sendError(ws, 'bad_message', '메시지 내용이 올바르지 않아요.');
      return;
    }
    this.broadcast(out, ws);
  }

  webSocketClose(ws, code, reason, wasClean) {
    this.handleLeave(ws, code || 1000, reason || 'close');
  }

  webSocketError(ws, error) {
    this.handleLeave(ws, 1011, 'socket_error');
  }

  /* ---------------------------- 참가/퇴장 ---------------------------- */

  onHello(ws, msg, player) {
    const name = sanitizeName(msg.name, player.name);
    if (name !== player.name) {
      ws.serializeAttachment({ ...player, name });
      this.broadcast({ t: 'roster', roster: this.roster(), host: this.hostId() });
    }
    this.send(ws, this.welcomePayload({ ...player, name }, player.room || DEFAULT_ROOM, this.roster()));
  }

  onReady(ws, msg, player) {
    const ready = msg.ready !== false;
    ws.serializeAttachment({ ...player, ready });
    this.broadcast({ t: 'ready', id: player.id, name: player.name, ready, roster: this.roster() });
  }

  onLeave(ws, player, reason) {
    this.send(ws, { t: 'bye', id: player.id, reason });
    this.handleLeave(ws, 1000, reason);
    this.kick(ws, 1000, reason);
  }

  handleLeave(ws, code, reason) {
    const player = this.info(ws);
    if (!player || !player.id) return;
    // 같은 소켓에 close/error 이벤트가 겹쳐 와도 두 번 알리지 않습니다.
    if (this.departed.has(player.id)) return;
    this.departed.add(player.id);

    // 닫히는 소켓은 이미 목록에서 빠졌을 수도, 아직 남아 있을 수도 있어서 id로 걸러냅니다.
    const remaining = this.players()
      .filter((p) => p.id !== player.id)
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0) || idNumber(a.id) - idNumber(b.id));
    if (player.host && remaining.length) {
      const next = remaining[0];
      const nextWs = this.socketOf(next.id);
      if (nextWs) nextWs.serializeAttachment({ ...next, host: true });
      next.host = true;
    }

    const hostId = remaining.length ? (remaining.find((p) => p.host) || remaining[0]).id : null;
    const roster = remaining.map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team === 1 ? 1 : 0,
      bot: false,
      ready: !!p.ready,
      host: p.id === hostId
    }));

    this.rates.delete(player.id);
    this.broadcast({
      t: 'leave',
      id: player.id,
      name: player.name,
      reason,
      hostId,
      roster,
      players: roster.length
    }, ws);
    if (player.host && roster.length) {
      this.broadcast({ t: 'host', hostId, roster }, ws);
    }
  }

  /* ----------------------------- 중계 ----------------------------- */

  prepareRelay(t, msg, player) {
    const out = { ...msg, t, from: player.id };

    // 누가 보낸 것인지 서버가 다시 찍습니다(다른 사람 id를 사칭하지 못하게).
    if (SELF_ID_TYPES.has(t)) {
      if (!player.host || !msg.id) out.id = player.id;
      out.id = String(out.id).slice(0, 16);
    }

    if (t === 'chat' || t === 'emote') {
      // 위의 switch에서 먼저 처리되지만, 안전하게 한 번 더.
      return null;
    }

    if (t === 'hit') {
      const target = String(msg.target == null ? '' : msg.target).slice(0, 16);
      if (!target) return null;
      out.target = target;
      out.by = player.id;
      out.byName = player.name;
      clampNumber(out, 'dmg', 0, 500, true);
      out.head = !!msg.head;
      return out;
    }

    if (t === 'dead' || t === 'death') {
      out.id = player.host && msg.id ? String(msg.id).slice(0, 16) : player.id;
      out.name = out.id === player.id ? player.name : sanitizeName(msg.name, '플레이어');
      out.byId = msg.byId ? String(msg.byId).slice(0, 16) : null;
      out.byName = sanitizeName(msg.byName, '');
      clampNumber(out, 'deaths', 0, 9999, true);
      return out;
    }

    if (t === 'st' || t === 'state' || t === 'rs' || t === 'respawn') {
      scrubNumbers(out, ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'kills', 'deaths', 'vx', 'vy', 'vz']);
      clampNumber(out, 'hp', 0, 200, true);
      clampNumber(out, 'kills', 0, 9999, true);
      clampNumber(out, 'deaths', 0, 9999, true);
      // 좌표가 하나도 없으면 의미 없는 패킷이라 버립니다.
      if (typeof out.x !== 'number' || typeof out.z !== 'number') return null;
      out.alive = msg.alive !== false;
      if (msg.bot) out.bot = 1;
      if (msg.w) out.w = String(msg.w).slice(0, 24);
      if (msg.skin) out.skin = String(msg.skin).slice(0, 24);
      if (out.id === player.id) out.team = player.team === 1 ? 1 : 0;
      return out;
    }

    if (t === 'sh' || t === 'shoot') {
      scrubNumbers(out, ['x', 'y', 'z', 'dx', 'dy', 'dz']);
      if (typeof out.x !== 'number' || typeof out.z !== 'number') return null;
      if (typeof out.dx !== 'number' || typeof out.dz !== 'number') return null;
      if (msg.w) out.w = String(msg.w).slice(0, 24);
      return out;
    }

    if (t === 'lb') {
      out.id = player.id;
      out.name = player.name;
      scrubNumbers(out, ['x', 'y', 'z', 'yaw', 'face']);
      if (msg.w) out.w = String(msg.w).slice(0, 24);
      out.m = msg.m ? 1 : 0;
      out.j = msg.j ? 1 : 0;
      return out;
    }

    if (t === 'lbcd') {
      const map = sanitizeMap(msg.map);
      if (!map) return null;
      out.id = player.id;
      out.name = player.name;
      out.map = map;
      clampNumber(out, 'k', 0, 1);
      return out;
    }

    if (t === 'lbgo') {
      out.id = player.id;
      out.name = player.name;
      out.map = sanitizeMap(msg.map);
      return out;
    }

    if (t === 'start' || t === 'match_start') {
      out.by = player.id;
      out.opt = msg.opt === '2v2' ? '2v2' : '1v1';
      out.map = sanitizeMap(msg.map);
      out.online = true;
      const roster = sanitizeRoster(msg.roster, Math.max(PLAYERS_DEFAULT, this.maxPlayers()));
      out.roster = roster || this.roster();
      this.rememberMeta(roster, out.map, out.opt);
      return out;
    }

    if (t === 'end' || t === 'match_end') {
      out.by = player.id;
      return out;
    }

    if (t === 'map') {
      // 방장이 고른 맵을 모두에게 알립니다.
      out.map = sanitizeMap(msg.map);
      return out;
    }

    return out;
  }

  onChat(ws, msg, player, t) {
    const text = sanitizeText(msg.text != null ? msg.text : msg.msg);
    if (!text) {
      this.sendError(ws, 'empty_text', '빈 메시지는 보낼 수 없어요.');
      return;
    }
    this.broadcast({ t, id: player.id, name: player.name, text, ts: Date.now() });
  }

  /* ----------------------------- 도구 ----------------------------- */

  /** 방장 소켓의 attachment에 최근 매치 정보를 남겨, 새로 들어온 사람의 welcome에 씁니다. */
  rememberMeta(roster, map, opt) {
    const hostWs = this.socketOf(this.hostId());
    const host = hostWs && this.info(hostWs);
    if (!hostWs || !host) return;
    hostWs.serializeAttachment({ ...host, map: map || host.map || null, opt: opt || host.opt || '1v1', roster: roster || host.roster || null });
  }

  welcomePayload(player, room, roster) {
    const hostWs = this.socketOf(player.host ? player.id : this.hostId());
    const host = hostWs && this.info(hostWs);
    return {
      t: 'welcome',
      id: player.id,
      code: room || DEFAULT_ROOM,
      role: player.host ? 'host' : 'guest',
      host: this.hostId(),
      roster,
      opt: (host && host.opt) || '1v1',
      map: (host && host.map) || null,
      server: SERVICE,
      version: VERSION,
      max: this.maxPlayers()
    };
  }

  roster() {
    return this.players().sort((a, b) => {
      const t = (a.joinedAt || 0) - (b.joinedAt || 0);
      if (t) return t;
      return idNumber(a.id) - idNumber(b.id);
    }).map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team === 1 ? 1 : 0,
      bot: false,
      ready: !!p.ready,
      host: !!p.host
    }));
  }

  players() {
    if (!this.ctx || typeof this.ctx.getWebSockets !== 'function') return [];
    return this.ctx.getWebSockets()
      .map((ws) => this.info(ws))
      .filter((p) => !!p && !!p.id && !this.departed.has(p.id));
  }

  socketOf(id) {
    if (!id || !this.ctx || typeof this.ctx.getWebSockets !== 'function') return null;
    for (const ws of this.ctx.getWebSockets()) {
      const p = this.info(ws);
      if (p && p.id === id) return ws;
    }
    return null;
  }

  info(ws) {
    try {
      const a = ws.deserializeAttachment();
      return a && typeof a === 'object' ? a : null;
    } catch (_) {
      return null;
    }
  }

  hostId() {
    const list = this.players();
    const host = list.find((p) => p.host);
    return host ? host.id : (list[0] ? list[0].id : null);
  }

  nextId(existing) {
    let max = 0;
    for (const p of existing) {
      const m = /^p(\d+)$/.exec(p.id || '');
      if (m) max = Math.max(max, Number(m[1]));
    }
    return 'p' + (max + 1);
  }

  maxPlayers() {
    const n = Number(this.env && this.env.MAX_PLAYERS);
    if (Number.isFinite(n) && n >= 2 && n <= PLAYERS_CAP) return Math.floor(n);
    return PLAYERS_DEFAULT;
  }

  roomCode(url) {
    if (!url) return DEFAULT_ROOM;
    return sanitizeRoom(url.searchParams.get('room'));
  }

  allow(id) {
    const key = String(id || '');
    const now = Date.now();
    let r = this.rates.get(key);
    if (!r || now - r.start > RATE_WINDOW_MS) {
      this.rates.set(key, { start: now, count: 1 });
      return true;
    }
    r.count += 1;
    return r.count <= RATE_MESSAGES_MAX;
  }

  decode(message) {
    try {
      if (message instanceof ArrayBuffer) return new TextDecoder().decode(message);
      if (ArrayBuffer.isView(message)) return new TextDecoder().decode(message);
      return null;
    } catch (_) {
      return null;
    }
  }

  send(ws, obj) {
    try {
      ws.send(JSON.stringify(obj));
    } catch (_) { /* 이미 닫힌 소켓 */ }
  }

  sendError(ws, code, message) {
    this.send(ws, { t: 'error', code, message });
  }

  broadcast(obj, except) {
    let data;
    try {
      data = JSON.stringify(obj);
    } catch (_) {
      return;
    }
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(data);
      } catch (_) { /* 닫힌 소켓은 건너뜀 */ }
    }
  }

  kick(ws, code, reason) {
    try {
      ws.close(code, String(reason).slice(0, 100));
    } catch (_) { /* 이미 닫힘 */ }
  }
}
