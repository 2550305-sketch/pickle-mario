// MatchMaker — 온라인 매치(랜덤 빠른 매칭) 대기열을 담당하는 Durable Object.
//
// 하나의 인스턴스(이름 'QUEUE')가 모드별(coop / versus) 대기열을 관리합니다.
// - 클라이언트는 /ws?match=quick&mode=coop&nick=NAME 으로 접속해 대기열에 들어갑니다.
// - 대기 인원이 바뀔 때마다 모두에게 {t:'queue', count, maxPlayers:4, label:'2/4', ...}를 보냅니다.
// - 4명이 차면 즉시, 아니면 첫 사람이 들어온 뒤 QUICK_FILL_MS(기본 10초)가 지나면
//   그때까지 모인 인원(1~4명)으로 새 친구 방 코드를 만들어 RhythmRoom 을 준비시키고
//   각자에게 {t:'matched', code, mode, stage, ...} 를 보낸 뒤 대기열 소켓을 닫습니다.
// - 클라이언트는 받은 code 로 /ws?code=CODE&nick=NAME 에 다시 접속하면 방이 자동으로 3초 카운트다운 후 시작합니다.
//
// 대기열 소켓도 Hibernation API 를 쓰고, 접속 정보는 WebSocket attachment 에 둡니다.
// 대기 만료 시각은 소켓의 joinedAt 에서 계산하므로 따로 저장할 필요가 없습니다.

import {
  SERVICE, VERSION, MAX_PLAYERS, STAGE_MIN, STAGE_MAX, ROOM_MODES,
  DEFAULT_QUICK_FILL_MS, SERVER_TYPES,
  parseMode, parseStage, parsePlayMode, sanitizeName,
  labelOf, envNumber, byteLength,
  jsonResponse, upgradeResponse, errorMessage, makeRoomCode
} from './protocol.js';

const PING_TEXT = JSON.stringify({ t: 'ping' });
const PONG_TEXT = JSON.stringify({ t: 'pong' });

function idNumber(id) {
  const m = /^q(\d+)$/.exec(String(id || ''));
  return m ? Number(m[1]) : 0;
}

function byJoined(a, b) {
  return (a.joinedAt || 0) - (b.joinedAt || 0) || idNumber(a.id) - idNumber(b.id);
}

export class MatchMaker {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env || {};
    this.rates = new Map();
    this.departed = new Set();

    try {
      if (typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING_TEXT, PONG_TEXT));
      }
    } catch (_) { /* 로컬 테스트/구버전 런타임 */ }
  }

  fillMs() {
    return envNumber(this.env, 'QUICK_FILL_MS', DEFAULT_QUICK_FILL_MS, 100, 120000);
  }

  /* ------------------------------ HTTP ------------------------------ */

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/ws') return this.handleUpgrade(request, url);
    if (path === '/status') return this.handleStatus(url);
    return jsonResponse({ ok: false, error: 'not_found', message: '없는 경로예요.' }, 404);
  }

  async handleStatus(url) {
    const mode = parseMode(url.searchParams.get('mode') ?? url.searchParams.get('type'));
    if (!mode) {
      return jsonResponse({ ok: false, error: 'bad_mode', message: 'mode 는 coop 또는 versus 예요.' }, 400);
    }
    const list = this.activeQueue(mode);
    const count = list.length;
    const fillMs = this.fillMs();
    return jsonResponse({
      ok: true,
      service: SERVICE,
      version: VERSION,
      mode,
      count,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(count),
      need: Math.max(0, MAX_PLAYERS - count),
      players: list.map((p) => ({ id: p.id, name: p.name })),
      fillAt: count ? list[0].joinedAt + fillMs : 0,
      serverTime: Date.now()
    });
  }

  /* ---------------------------- 접속(업그레이드) ---------------------------- */

  async handleUpgrade(request, url) {
    const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return jsonResponse({ ok: false, error: 'expected_websocket', message: 'WebSocket 업그레이드 요청이 필요해요.' }, 426);
    }
    const mode = parseMode(url.searchParams.get('mode') ?? url.searchParams.get('type'));
    if (!mode) {
      return jsonResponse({ ok: false, error: 'bad_mode', message: '온라인 매치는 mode(coop|versus)가 필요해요.' }, 400);
    }

    const list = this.activeQueue(mode);
    if (list.length >= MAX_PLAYERS) {
      return jsonResponse({
        ok: false, error: 'queue_full', mode, max: MAX_PLAYERS,
        message: '대기열이 가득 찼어요. 잠시 후 다시 시도해 주세요.'
      }, 503);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const player = {
      kind: 'queue',
      id: this.nextId(list),
      name: sanitizeName(url.searchParams.get('nick')),
      mode,
      joinedAt: Date.now(),
      matched: false
    };
    server.serializeAttachment(player);
    this.departed.delete(player.id);

    // 접속 직후: 본인에게 welcome → 대기열 전원에게 최신 queue(인원/정원/라벨) 브로드캐스트
    this.send(server, {
      t: 'welcome',
      context: 'queue',
      id: player.id,
      name: player.name,
      mode,
      count: list.length + 1,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(list.length + 1),
      need: Math.max(0, MAX_PLAYERS - (list.length + 1)),
      server: SERVICE,
      version: VERSION,
      serverTime: Date.now()
    });
    this.broadcastQueue(mode);

    if (list.length + 1 >= MAX_PLAYERS) {
      await this.matchMode(mode);
    } else {
      await this.rescheduleAlarm();
    }
    return upgradeResponse(client);
  }

  /* --------------------------- WebSocket 이벤트 --------------------------- */

  async webSocketMessage(ws, message) {
    const player = this.info(ws);
    if (!player || !player.id) {
      this.kick(ws, 1011, 'no_session');
      return;
    }
    const text = typeof message === 'string' ? message : this.decode(message);
    if (typeof text !== 'string') {
      this.send(ws, errorMessage('bad_message', '텍스트 메시지만 받아요.'));
      return;
    }
    if (byteLength(text) > 1024) {
      this.send(ws, errorMessage('too_large', '메시지가 너무 커요.'));
      return;
    }
    if (!this.allow(player.id)) {
      this.send(ws, errorMessage('rate_limited', '메시지를 너무 빨리 보냈어요.'));
      this.kick(ws, 1008, 'rate_limited');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(text);
    } catch (_) {
      this.send(ws, errorMessage('bad_json', 'JSON 형식이 아니에요.'));
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
      this.send(ws, errorMessage('bad_message', '메시지 형식이 올바르지 않아요.'));
      return;
    }
    const t = typeof msg.t === 'string' ? msg.t : '';
    if (!t) {
      this.send(ws, errorMessage('missing_type', 't(메시지 종류)가 없어요.'));
      return;
    }
    if (t === 'ping') {
      this.send(ws, { t: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : null, serverTime: Date.now() });
      return;
    }
    if (t === 'leave') {
      this.send(ws, { t: 'bye', id: player.id, reason: 'client_leave' });
      await this.handleLeave(ws, 'client_leave');
      this.kick(ws, 1000, 'leave');
      return;
    }
    if (SERVER_TYPES.has(t)) {
      this.send(ws, errorMessage('server_type', `${t} 는 서버만 보낼 수 있어요.`));
      return;
    }
    this.send(ws, errorMessage('unknown_type', `대기열에서는 ${t} 를 보낼 수 없어요.`));
  }

  webSocketClose(ws, code, reason, wasClean) {
    return this.handleLeave(ws, reason || 'close');
  }

  webSocketError(ws, error) {
    return this.handleLeave(ws, 'socket_error');
  }

  /* ---------------------------- 대기열 관리 ---------------------------- */

  /** 대기 중인(매칭되지 않은) 대기열 참가자들 — {ws, ...info} 오래된 순. */
  activeQueue(mode) {
    if (!this.ctx || typeof this.ctx.getWebSockets !== 'function') return [];
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      const p = this.info(ws);
      if (!p || p.kind !== 'queue' || !p.id) continue;
      if (p.mode !== mode) continue;
      if (p.matched) continue;
      if (this.departed.has(p.id)) continue;
      out.push({ ws, ...p });
    }
    out.sort(byJoined);
    return out;
  }

  /** 대기열 전원에게 최신 인원(queue) 메시지를 보냅니다. 받는 사람마다 you 가 다릅니다. */
  broadcastQueue(mode) {
    const list = this.activeQueue(mode);
    const count = list.length;
    const fillMs = this.fillMs();
    const base = {
      t: 'queue',
      mode,
      count,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(count),
      need: Math.max(0, MAX_PLAYERS - count),
      players: list.map((p) => ({ id: p.id, name: p.name })),
      fillAt: count ? list[0].joinedAt + fillMs : 0,
      serverTime: Date.now()
    };
    for (const p of list) {
      this.send(p.ws, { ...base, you: p.id });
    }
  }

  /** 방 만들기 실패 시 재시도 시각(모드별) — 저장소 'retry' 에 둡니다. */
  async retryMap() {
    try {
      const r = await this.ctx.storage.get('retry');
      return r && typeof r === 'object' ? r : {};
    } catch (_) {
      return {};
    }
  }

  async setRetry(mode, ts) {
    const map = await this.retryMap();
    map[mode] = ts;
    try { await this.ctx.storage.put('retry', map); } catch (_) { /* 저장소 없는 테스트 환경 */ }
  }

  /** 모드별 대기 만료 시각 = min(첫 사람 + QUICK_FILL_MS, 재시도 시각). */
  dueAt(mode, list, retryMap, fillMs) {
    if (!list.length) return Infinity;
    const due = list[0].joinedAt + fillMs;
    const retry = retryMap && retryMap[mode] ? retryMap[mode] : Infinity;
    return Math.min(due, retry);
  }

  async rescheduleAlarm() {
    const fillMs = this.fillMs();
    const retryMap = await this.retryMap();
    let next = Infinity;
    for (const mode of ROOM_MODES) {
      next = Math.min(next, this.dueAt(mode, this.activeQueue(mode), retryMap, fillMs));
    }
    if (!Number.isFinite(next)) {
      await this.deleteAlarmSafe();
      return;
    }
    await this.setAlarmSafe(Math.max(next, Date.now() + 20));
  }

  /** 대기 만료: 그때까지 모인 인원으로 방을 만들어 매칭합니다. */
  async alarm() {
    const now = Date.now();
    const fillMs = this.fillMs();
    const retryMap = await this.retryMap();
    for (const mode of ROOM_MODES) {
      const list = this.activeQueue(mode);
      if (!list.length) continue;
      const due = this.dueAt(mode, list, retryMap, fillMs);
      if (now >= due - 25) {
        await this.matchMode(mode);
      }
    }
    await this.rescheduleAlarm();
  }

  pickStage() {
    const forced = parseStage(this.env && this.env.QUICK_STAGE);
    if (forced !== null) return forced;
    const span = STAGE_MAX - STAGE_MIN + 1;
    return STAGE_MIN + Math.floor(Math.random() * span);
  }

  /** 대기열 인원을 한 방으로 묶어 matched 를 보내고 대기열 소켓을 닫습니다. */
  async matchMode(mode) {
    const list = this.activeQueue(mode);
    if (!list.length) return;

    const code = makeRoomCode();
    const stage = this.pickStage();
    const playMode = parsePlayMode(this.env && this.env.QUICK_PLAY_MODE) || 'real';
    const count = list.length;

    let ok = false;
    try {
      const id = this.env.ROOM.idFromName(code);
      const stub = this.env.ROOM.get(id);
      const res = await stub.fetch('https://room.internal/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, mode, stage, playMode, autoStartCount: count })
      });
      ok = !!(res && res.ok);
    } catch (_) {
      ok = false;
    }

    if (!ok) {
      for (const p of list) {
        this.send(p.ws, errorMessage('match_failed', '방을 만들지 못했어요. 잠시 후 다시 시도해 주세요.'));
      }
      await this.setRetry(mode, Date.now() + 3000);
      await this.rescheduleAlarm();
      return;
    }
    await this.setRetry(mode, 0);

    const players = list.map((p, i) => ({ id: 'p' + (i + 1), name: p.name }));
    const now = Date.now();
    for (const p of list) {
      this.send(p.ws, {
        t: 'matched',
        code,
        mode,
        stage,
        playMode,
        count,
        maxPlayers: MAX_PLAYERS,
        label: labelOf(count),
        players,
        autoStart: true,
        serverTime: now
      });
      const { ws, ...info } = p;
      ws.serializeAttachment({ ...info, matched: true });
      this.kick(ws, 1000, 'matched');
    }
    await this.rescheduleAlarm();
  }

  async handleLeave(ws, reason) {
    const player = this.info(ws);
    if (!player || !player.id) return;
    if (this.departed.has(player.id)) return;
    this.departed.add(player.id);
    this.rates.delete(player.id);
    // 남은 대기자들에게 바뀐 인원(예: 3/4 → 2/4)을 알립니다.
    if (player.mode) this.broadcastQueue(player.mode);
    await this.rescheduleAlarm();
  }

  /* ----------------------------- 도구 ----------------------------- */

  info(ws) {
    try {
      const a = ws.deserializeAttachment();
      return a && typeof a === 'object' ? a : null;
    } catch (_) {
      return null;
    }
  }

  nextId(list) {
    let max = 0;
    for (const p of list) {
      const m = /^q(\d+)$/.exec(p.id || '');
      if (m) max = Math.max(max, Number(m[1]));
    }
    return 'q' + (max + 1);
  }

  allow(id) {
    const key = String(id || '');
    const now = Date.now();
    let r = this.rates.get(key);
    if (!r || now - r.start > 5000) {
      this.rates.set(key, { start: now, count: 1 });
      return true;
    }
    r.count += 1;
    return r.count <= 120;
  }

  async setAlarmSafe(ts) {
    try {
      await this.ctx.storage.setAlarm(ts);
    } catch (_) { /* 알람 미지원 테스트 환경 */ }
  }

  async deleteAlarmSafe() {
    try {
      await this.ctx.storage.deleteAlarm();
    } catch (_) { /* 알람 미지원 테스트 환경 */ }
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
    if (!ws) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch (_) { /* 닫힌 소켓 */ }
  }

  kick(ws, code, reason) {
    if (!ws) return;
    try {
      ws.close(code, String(reason).slice(0, 100));
    } catch (_) { /* 이미 닫힘 */ }
  }
}
