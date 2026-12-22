// PracticeRoom — v1.8.0 (Space FPS v7.50 빈 공터 공용 FFA 전용 Durable Object).
//
// 대기실(GameRoom/LOBBY)과는 완전히 다른 Durable Object 클래스·네임스페이스라서
// 같은 방에 들어와도 같은 인스턴스를 쓰지 않습니다(대기실 부하와 분리).
// 하는 일은 가볍습니다:
//   · 접속한 플레이어의 위치·시선(st), 사격(sh), 피격(hit), 사망(dead), 리스폰(rs)을 중계
//   · 세션 동안의 킬/데스만 소켓 attachment 에 셉니다 — 저장소(SQLite)에는 아무것도 쓰지 않습니다.
//     보상·순위표·미션과는 전혀 연결되지 않습니다(전부 0).
//   · 웨이브·라운드·방장·매치 시작 같은 대기실 로직은 없습니다. 들어오면 바로 자유 FFA.
//
// WebSocket Hibernation API(ctx.acceptWebSocket) 를 써서 무료 요금제에서도
// 오래 열려 있는 연결 비용을 아낍니다. 플레이어 정보는 WebSocket attachment 에 둡니다.

import {
  SERVICE, VERSION, PLAYERS_CAP,
  MESSAGE_BYTES_MAX, RATE_WINDOW_MS, RATE_MESSAGES_MAX,
  SERVER_TYPES, sanitizeRoom, sanitizeName, sanitizeText,
  scrubNumbers, clampNumber, byteLength, jsonResponse
} from './protocol.js';

export const PRACTICE_ROOM = 'PUBLIC';
export const PRACTICE_DEFAULT_MAX = 24;
/* v1.8.0 — 공용 공터 입장 최소 레벨(1차 방어). 클라이언트가 보낸 ?level= 값을 검사하고,
   어드민 계정 '우선김부터먹어' 는 통과시킨다. 계정 저장소(AccountStore)의 레벨 구조는 건드리지 않는다. */
export const PRACTICE_MIN_LEVEL = 15;
export const PRACTICE_ADMIN_NAMES = new Set(['우선김부터먹어']);

const PING_TEXT = JSON.stringify({ t: 'ping' });
const PONG_TEXT = JSON.stringify({ t: 'pong' });

/** id 에서 숫자만 뽑습니다(p3 -> 3). */
function idNumber(id) {
  const m = /^p(\d+)$/.exec(String(id || ''));
  return m ? Number(m[1]) : 0;
}

/** 101 Switching Protocols 응답 (로컬 Node 테스트에서도 만들 수 있는 모양). */
function upgradeResponse(client) {
  try {
    return new Response(null, { status: 101, webSocket: client });
  } catch (_) {
    return { status: 101, webSocket: client };
  }
}

/** 짧은 문자열 필드: 제어문자 제거, 길이 제한. */
function shortStr(raw, max) {
  return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, max || 24);
}

export class PracticeRoom {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env || {};
    // 요율 제한 카운터와 '떠난 사람' 표시는 메모리에만 둡니다(잠들었다 깨면 0부터).
    this.rates = new Map();
    this.departed = new Set();

    try {
      if (typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING_TEXT, PONG_TEXT));
      }
    } catch (_) { /* 로컬 테스트/구버전 런타임에서는 넘어갑니다. */ }
  }

  /* ------------------------------ HTTP ------------------------------ */

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/ws' || path === '/practice/ws') return this.handleUpgrade(request, url);
    if (path === '/status') return jsonResponse(this.status(url));

    return jsonResponse({ ok: false, error: 'not_found', message: '없는 경로예요.' }, 404);
  }

  status(url) {
    const players = this.roster();
    return {
      ok: true,
      service: SERVICE,
      version: VERSION,
      kind: 'practice',
      room: this.roomCode(url),
      count: players.length,
      max: this.maxPlayers(),
      minLevel: this.minLevel(),
      players
    };
  }

  async handleUpgrade(request, url) {
    const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return jsonResponse({ ok: false, error: 'expected_websocket', message: 'WebSocket 업그레이드 요청이 필요해요.' }, 426);
    }
    const room = this.roomCode(url);
    const max = this.maxPlayers();
    const nick = sanitizeName(url.searchParams.get('nick'));
    /* 1차 방어 — Lv.15 미만은 업그레이드 전에 403. 어드민 계정은 레벨과 무관하게 통과. (계정 저장 구조와 무관) */
    const minLevel = this.minLevel();
    const lvRaw = Number(url.searchParams.get('level'));
    const level = Number.isFinite(lvRaw) ? Math.floor(lvRaw) : 0;
    if (!PRACTICE_ADMIN_NAMES.has(nick) && level < minLevel) {
      return jsonResponse({
        ok: false, error: 'level_locked', minLevel, level,
        message: `공용 공터는 Lv.${minLevel} 이상부터 입장할 수 있어요.`
      }, 403);
    }
    const existing = this.players();
    if (existing.length >= max) {
      return jsonResponse({ ok: false, error: 'room_full', room, max, message: `공용 공터가 가득 찼어요 (${max}명).` }, 503);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const player = {
      id: this.nextId(existing),
      name: nick,
      level,
      room,
      joinedAt: Date.now(),
      kills: 0,
      deaths: 0,
      alive: true
    };
    server.serializeAttachment(player);
    this.departed.delete(player.id);

    const roster = this.roster();
    this.send(server, {
      t: 'welcome',
      id: player.id,
      code: room,
      roster,
      server: SERVICE,
      version: VERSION,
      max
    });
    this.broadcast({ t: 'join', id: player.id, name: player.name, roster }, server);

    return upgradeResponse(client);
  }

  /* --------------------------- WebSocket --------------------------- */

  async webSocketMessage(ws, message) {
    const player = this.info(ws);
    if (!player) { this.kick(ws, 1011, 'no_session'); return; }

    const text = typeof message === 'string' ? message : this.decode(message);
    if (typeof text !== 'string') { this.sendError(ws, 'bad_message', '텍스트 메시지만 받아요.'); return; }
    if (byteLength(text) > MESSAGE_BYTES_MAX) { this.sendError(ws, 'too_large', '메시지가 너무 커요.'); return; }
    if (!this.allow(player.id)) {
      this.sendError(ws, 'rate_limited', '메시지를 너무 빨리 보냈어요.');
      this.kick(ws, 1008, 'rate_limited');
      return;
    }

    let msg;
    try { msg = JSON.parse(text); } catch (_) { this.sendError(ws, 'bad_json', 'JSON 형식이 아니에요.'); return; }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      this.sendError(ws, 'bad_message', '메시지 형식이 올바르지 않아요.');
      return;
    }
    const t = typeof msg.t === 'string' ? msg.t : '';
    if (!t) { this.sendError(ws, 'missing_type', 't(메시지 종류)가 없어요.'); return; }

    switch (t) {
      case 'ping':
        this.send(ws, { t: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : null, serverTime: Date.now() });
        return;
      case 'hello':
        this.onHello(ws, msg, player);
        return;
      case 'leave':
        this.send(ws, { t: 'bye', id: player.id, reason: typeof msg.reason === 'string' ? msg.reason : 'client_leave' });
        this.handleLeave(ws, 'client_leave');
        this.kick(ws, 1000, 'leave');
        return;
      case 'st': case 'state':
        this.onState(ws, msg, player);
        return;
      case 'sh': case 'shoot':
        this.onShot(ws, msg, player);
        return;
      case 'hit':
        this.onHit(ws, msg, player);
        return;
      case 'dead': case 'death':
        this.onDead(ws, msg, player);
        return;
      case 'rs': case 'respawn':
        this.onRespawn(ws, msg, player);
        return;
      case 'chat': case 'emote': {
        const text2 = sanitizeText(msg.text != null ? msg.text : msg.msg);
        if (!text2) { this.sendError(ws, 'empty_text', '빈 메시지는 보낼 수 없어요.'); return; }
        this.broadcast({ t, id: player.id, name: player.name, text: text2, ts: Date.now() });
        return;
      }
      default:
        break;
    }

    if (SERVER_TYPES.has(t)) { this.sendError(ws, 'server_type', `${t} 는 서버만 보낼 수 있어요.`); return; }
    this.sendError(ws, 'unknown_type', `모르는 메시지 종류예요: ${t}`);
  }

  webSocketClose(ws, code, reason) {
    this.handleLeave(ws, reason || 'close');
  }

  webSocketError(ws) {
    this.handleLeave(ws, 'socket_error');
  }

  /* --------------------------- 핸들러 --------------------------- */

  onHello(ws, msg, player) {
    const name = sanitizeName(msg.name, player.name);
    if (name !== player.name) {
      ws.serializeAttachment({ ...player, name });
      this.broadcast({ t: 'roster', roster: this.roster() });
      player = { ...player, name };
    }
    this.send(ws, {
      t: 'welcome', id: player.id, code: player.room || PRACTICE_ROOM,
      roster: this.roster(), server: SERVICE, version: VERSION, max: this.maxPlayers()
    });
  }

  /** 플레이어 상태 중계 — 보낸 사람 id 는 서버가 다시 찍습니다. */
  onState(ws, msg, player) {
    const out = {
      t: 'st', id: player.id, name: player.name,
      /* v7.51 — 접속 시 받은 레벨(서버가 기억)을 그대로 실어 보낸다. 상대 머리 위 이름표에 `닉네임 · LV.X` 로 표시 */
      lvl: Number.isFinite(player.level) ? player.level : 0,
      x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw, pitch: msg.pitch,
      hp: msg.hp, alive: !(msg.alive === false || msg.alive === 0 || msg.alive === '0' || msg.alive === 'false'),
      w: shortStr(msg.w, 24), m: msg.m ? 1 : 0, j: msg.j ? 1 : 0,
      hat: shortStr(msg.hat, 24), top: shortStr(msg.top, 24), bottom: shortStr(msg.bottom, 24)
    };
    scrubNumbers(out, ['x', 'y', 'z', 'yaw', 'pitch', 'hp', 'lvl']);
    if (typeof out.x !== 'number' || typeof out.z !== 'number') {
      this.sendError(ws, 'bad_message', '상태에는 x,z 좌표가 필요해요.');
      return;
    }
    clampNumber(out, 'hp', 0, 999, true);
    clampNumber(out, 'lvl', 0, 9999, true);
    this.broadcast(out, ws);
  }

  /** 사격 이펙트 중계(맞았는지 여부는 hit 가 따로 나릅니다). */
  onShot(ws, msg, player) {
    const out = { t: 'sh', id: player.id, x: msg.x, y: msg.y, z: msg.z, dx: msg.dx, dy: msg.dy, dz: msg.dz, w: shortStr(msg.w, 24) };
    scrubNumbers(out, ['x', 'y', 'z', 'dx', 'dy', 'dz']);
    if (typeof out.x !== 'number' || typeof out.z !== 'number' || typeof out.dx !== 'number' || typeof out.dz !== 'number') {
      this.sendError(ws, 'bad_message', '사격에는 좌표와 방향이 필요해요.');
      return;
    }
    this.broadcast(out, ws);
  }

  /** 피격 통보 — 맞은 사람 클라이언트가 HP 를 깎습니다. 보낸 사람은 서버가 찍습니다. */
  onHit(ws, msg, player) {
    const target = shortStr(msg.target, 16);
    if (!target) { this.sendError(ws, 'bad_message', '피격 대상이 없어요.'); return; }
    if (target === player.id) { this.sendError(ws, 'bad_target', '자기 자신은 칠 수 없어요.'); return; }
    const out = {
      t: 'hit', by: player.id, byName: player.name, target,
      dmg: clampNum(msg.dmg, 0, 500, true), head: !!msg.head
    };
    this.broadcast(out, ws);
  }

  /** 사망 보고 — 본인 사망을 서버가 세고, 킬러가 있으면 그 사람 킬을 올립니다. (세션 카운터, 저장 안 함) */
  onDead(ws, msg, player) {
    if (player.alive === false) return;   /* 이미 죽은 상태 — 중복 보고는 무시 */
    const victim = { ...player, deaths: (player.deaths || 0) + 1, alive: false };
    ws.serializeAttachment(victim);
    let killer = null;
    const byId = msg.byId ? shortStr(msg.byId, 16) : '';
    if (byId && byId !== victim.id) {
      const kws = this.socketOf(byId);
      const kinfo = kws && this.info(kws);
      if (kinfo) {
        killer = { ...kinfo, kills: (kinfo.kills || 0) + 1 };
        kws.serializeAttachment(killer);
        if (killer.id === victim.id) killer = null;
      }
    }
    const roster = this.roster();
    this.broadcast({
      t: 'dead', id: victim.id, name: victim.name,
      byId: killer ? killer.id : null, byName: killer ? killer.name : shortStr(msg.byName, 16) || '',
      deaths: victim.deaths, kills: killer ? killer.kills : null, roster
    });
  }

  /** 리스폰 보고 — 위치를 다시 받고 살아 있는 상태로 알립니다. */
  onRespawn(ws, msg, player) {
    const out = { t: 'rs', id: player.id, name: player.name, x: msg.x, z: msg.z };
    scrubNumbers(out, ['x', 'z']);
    if (typeof out.x !== 'number' || typeof out.z !== 'number') {
      this.sendError(ws, 'bad_message', '리스폰에는 x,z 좌표가 필요해요.');
      return;
    }
    const alive = { ...player, alive: true };
    ws.serializeAttachment(alive);
    out.roster = this.roster();
    this.broadcast(out, ws);
  }

  handleLeave(ws, reason) {
    const player = this.info(ws);
    if (!player || !player.id) return;
    if (this.departed.has('left:' + player.id)) return;
    this.departed.add('left:' + player.id);
    this.rates.delete(player.id);

    const roster = this.roster().filter((p) => p.id !== player.id);
    this.broadcast({ t: 'leave', id: player.id, name: player.name, reason, roster }, ws);
  }

  /* ----------------------------- 도구 ----------------------------- */

  players() {
    if (!this.ctx || typeof this.ctx.getWebSockets !== 'function') return [];
    return this.ctx.getWebSockets()
      .map((ws) => this.info(ws))
      .filter((p) => !!p && !!p.id && !this.departed.has('left:' + p.id));
  }

  roster() {
    return this.players().sort((a, b) => {
      const t = (a.joinedAt || 0) - (b.joinedAt || 0);
      if (t) return t;
      return idNumber(a.id) - idNumber(b.id);
    }).map((p) => ({ id: p.id, name: p.name, kills: p.kills || 0, deaths: p.deaths || 0, alive: p.alive !== false }));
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
    } catch (_) { return null; }
  }

  nextId(existing) {
    let max = 0;
    for (const p of existing) {
      const n = idNumber(p.id);
      if (n > max) max = n;
    }
    return 'p' + (max + 1);
  }

  maxPlayers() {
    const n = Number(this.env && this.env.MAX_PRACTICE);
    if (Number.isFinite(n) && n >= 2 && n <= PLAYERS_CAP) return Math.floor(n);
    return PRACTICE_DEFAULT_MAX;
  }

  minLevel() {
    const n = Number(this.env && this.env.PRACTICE_MIN_LEVEL);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
    return PRACTICE_MIN_LEVEL;
  }

  roomCode(url) {
    if (!url) return PRACTICE_ROOM;
    return sanitizeRoom(url.searchParams.get('room') || PRACTICE_ROOM);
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
    } catch (_) { return null; }
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (_) { /* 닫힌 소켓 */ }
  }

  sendError(ws, code, message) {
    this.send(ws, { t: 'error', code, message });
  }

  broadcast(obj, except) {
    let data;
    try { data = JSON.stringify(obj); } catch (_) { return; }
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try { ws.send(data); } catch (_) { /* 닫힌 소켓은 건너뜀 */ }
    }
  }

  kick(ws, code, reason) {
    try { ws.close(code, String(reason).slice(0, 100)); } catch (_) { /* 이미 닫힘 */ }
  }
}

function clampNum(v, min, max, round) {
  let n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  n = Math.min(max, Math.max(min, n));
  return round ? Math.round(n) : n;
}
