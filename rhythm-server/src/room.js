// RhythmRoom — Cloudflare Durable Object (WebSocket Hibernation API).
//
// 친구 방(방 코드 하나)마다 Durable Object 인스턴스 하나가 붙습니다.
// 빠른 매칭(MatchMaker)이 만든 방도 같은 클래스를 씁니다(자동 시작만 켜진 방).
//
// 무료 요금제에서 오래 열려 있는 WebSocket 비용을 아끼려고 Hibernation API 를 씁니다.
// - 접속자 정보는 메모리가 아니라 WebSocket attachment 에 저장하고, 이벤트마다 ctx.getWebSockets() 로 다시 읽습니다.
// - 방 설정·단계(state)·결과는 Durable Object 저장소(ctx.storage)의 'meta' 키 하나에 둡니다(잠들었다 깨도 유지).
// - 카운트다운 종료·자동 시작 타이머는 ctx.storage.setAlarm() / alarm() 으로 처리합니다.

import {
  SERVICE, VERSION, MAX_PLAYERS, STAGE_MIN, STAGE_MAX,
  DEFAULT_COUNTDOWN_MS, DEFAULT_AUTO_GRACE_MS, MESSAGE_BYTES_MAX, RATE_WINDOW_MS, RATE_MESSAGES_MAX,
  SERVER_TYPES, JUDGES, BUTTONS,
  sanitizeCode, makeRoomCode, sanitizeName, sanitizeText,
  parseMode, parseStage, parsePlayMode,
  labelOf, gradeOf, isPass, clampInt, clampFloat, envNumber, byteLength,
  jsonResponse, upgradeResponse, errorMessage
} from './protocol.js';

const PING_TEXT = JSON.stringify({ t: 'ping' });
const PONG_TEXT = JSON.stringify({ t: 'pong' });
const META_KEY = 'meta';

/** 새 방의 기본 상태. */
function freshMeta(code, extra = {}) {
  return {
    code,
    mode: 'coop',
    stage: STAGE_MIN,
    playMode: 'real',
    state: 'lobby',     // lobby | countdown | playing | results
    startAt: 0,          // countdown/playing: 게임 시작 시각(서버 ms)
    autoStart: false,    // 빠른 매칭으로 만들어진 방인지
    autoStartCount: 0,   // autoStart 방이 기다리는 인원(매칭된 인원 수)
    autoAlarmAt: 0,      // autoStart 유예 타이머를 걸어 둔 시각(중복 예약 방지)
    results: {},         // id -> 정규화된 결과
    createdAt: Date.now(),
    ...extra
  };
}

function idNumber(id) {
  const m = /^p(\d+)$/.exec(String(id || ''));
  return m ? Number(m[1]) : 0;
}

function byJoined(a, b) {
  return (a.joinedAt || 0) - (b.joinedAt || 0) || idNumber(a.id) - idNumber(b.id);
}

export class RhythmRoom {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env || {};
    // 요율 제한 카운터와 '이미 나간 사람' 표시는 메모리에만 둡니다(잠들었다 깨면 초기화).
    this.rates = new Map();
    this.departed = new Set();
    this._meta = undefined;

    // {"t":"ping"} 을 그대로 보내면 DO 를 깨우지 않고 런타임이 {"t":"pong"} 을 돌려줍니다.
    try {
      if (typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING_TEXT, PONG_TEXT));
      }
    } catch (_) { /* 로컬 테스트/구버전 런타임 */ }
  }

  /* ------------------------------ 저장소 ------------------------------ */

  async meta() {
    if (this._meta !== undefined) return this._meta;
    let m = null;
    try {
      m = await this.ctx.storage.get(META_KEY);
    } catch (_) { /* 저장소 없음 */ }
    this._meta = m && typeof m === 'object' ? { ...freshMeta(''), ...m } : null;
    return this._meta;
  }

  async saveMeta(m) {
    this._meta = m;
    try {
      await this.ctx.storage.put(META_KEY, m);
    } catch (_) { /* 저장소 없는 테스트 환경 */ }
  }

  countdownMs() {
    return envNumber(this.env, 'COUNTDOWN_MS', DEFAULT_COUNTDOWN_MS, 500, 10000);
  }

  autoGraceMs() {
    return envNumber(this.env, 'AUTO_GRACE_MS', DEFAULT_AUTO_GRACE_MS, 200, 60000);
  }

  /* ------------------------------ HTTP ------------------------------ */

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/ws') return this.handleUpgrade(request, url);
    if (path === '/status') return jsonResponse(await this.status(url));
    if (path === '/setup') {
      if (request.method.toUpperCase() !== 'POST') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      }
      return this.handleSetup(request);
    }
    return jsonResponse({ ok: false, error: 'not_found', message: '없는 경로예요.' }, 404);
  }

  /** 방 상태 요약(Worker 의 GET /rooms/:code). */
  async status(url) {
    const codeParam = sanitizeCode(url.searchParams.get('code'));
    const m = (await this.meta()) || freshMeta(codeParam || 'LOBBY');
    const players = this.roster();
    const host = this.hostId();
    const state = this.effectiveState(m);
    return {
      ok: true,
      service: SERVICE,
      version: VERSION,
      code: m.code || codeParam || 'LOBBY',
      mode: m.mode,
      stage: m.stage,
      playMode: m.playMode,
      state,
      host: players.length ? host : null,
      hostId: players.length ? host : null,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      autoStart: !!m.autoStart,
      startAt: m.startAt || 0,
      serverTime: Date.now()
    };
  }

  /** 빠른 매칭(MatchMaker)이 방을 미리 만들 때 부릅니다: 아래 경로로만 들어옵니다(Worker 밖에 노출 안 됨). */
  async handleSetup(request) {
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'bad_json' }, 400);
    }
    const code = sanitizeCode(body && body.code);
    const mode = parseMode(body && body.mode);
    const stage = parseStage(body && body.stage);
    const playMode = parsePlayMode(body && body.playMode);
    const autoStartCount = clampInt(body && body.autoStartCount, 1, MAX_PLAYERS, 1);
    if (!code || !mode || stage === null || !playMode) {
      return jsonResponse({ ok: false, error: 'bad_request', message: 'code/mode/stage/playMode 를 확인해 주세요.' }, 400);
    }
    const m = freshMeta(code, { mode, stage, playMode, autoStart: true, autoStartCount });
    await this.saveMeta(m);
    return jsonResponse({ ok: true, code, mode, stage, playMode, autoStartCount });
  }

  /* ---------------------------- 접속(업그레이드) ---------------------------- */

  async handleUpgrade(request, url) {
    const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
    if (upgrade !== 'websocket') {
      return jsonResponse({ ok: false, error: 'expected_websocket', message: 'WebSocket 업그레이드 요청이 필요해요.' }, 426);
    }

    const rawCode = url.searchParams.get('code') || url.searchParams.get('room') || '';
    const codeParam = sanitizeCode(rawCode);
    const createFlag = url.searchParams.get('create') === '1' || url.searchParams.get('action') === 'create' || /^new$/i.test(rawCode);
    let m = await this.meta();
    const existing = this.players();

    if (createFlag) {
      // 친구 방 만들기: 빈 방이어야 하고, mode/stage/playMode 를 정해 새 meta 를 씁니다.
      if (existing.length > 0) {
        return jsonResponse({ ok: false, error: 'code_taken', message: '이미 사용 중인 방 코드예요.' }, 409);
      }
      const mode = parseMode(url.searchParams.get('mode') ?? url.searchParams.get('type') ?? 'coop');
      if (!mode) {
        return jsonResponse({ ok: false, error: 'bad_mode', message: 'mode 는 coop 또는 versus 예요.' }, 400);
      }
      const stageRaw = url.searchParams.get('stage');
      const stage = parseStage(stageRaw == null || stageRaw === '' ? STAGE_MIN : stageRaw);
      if (stage === null) {
        return jsonResponse({ ok: false, error: 'bad_stage', message: `stage 는 ${STAGE_MIN}~${STAGE_MAX} 정수예요.` }, 400);
      }
      const playModeRaw = url.searchParams.get('playMode') ?? url.searchParams.get('variant');
      const playMode = parsePlayMode(playModeRaw == null || playModeRaw === '' ? 'real' : playModeRaw);
      if (!playMode) {
        return jsonResponse({ ok: false, error: 'bad_play_mode', message: 'playMode 은 real 또는 practice 예요.' }, 400);
      }
      const code = codeParam || makeRoomCode();
      m = freshMeta(code, { mode, stage, playMode });
      await this.saveMeta(m);
    } else {
      // 친구 방 참가: 없는 코드여도 기본(coop·1스테이지·실전) 방으로 열어 줍니다.
      if (!codeParam) {
        return jsonResponse({ ok: false, error: 'bad_request', message: 'code(방 코드) 또는 mode(방 생성)가 필요해요.' }, 400);
      }
      if (!m || (m.code && m.code !== codeParam)) {
        m = freshMeta(codeParam, { mode: 'coop', stage: STAGE_MIN, playMode: 'real' });
      }
      if (existing.length === 0) {
        if (!(m.autoStart && m.state === 'lobby')) {
          // 비어 있던 친구 방에 새로 들어오면 지난 게임 흔적을 지우고 대기실로 엽니다.
          // (빠른 매칭으로 막 만들어진 autoStart 방은 그대로 두고 인원을 기다립니다.)
          m = { ...m, state: 'lobby', startAt: 0, autoStart: false, autoStartCount: 0, autoAlarmAt: 0, results: {} };
        }
      } else {
        const st = this.effectiveState(m);
        if (st === 'playing' || st === 'results') {
          return jsonResponse({
            ok: false, error: 'in_progress', code: m.code, state: st,
            message: '이미 게임이 시작된 방이에요. 끝난 뒤에 다시 들어와 주세요.'
          }, 409);
        }
      }
      await this.saveMeta(m);
    }

    // 저장소를 기다리는 사이 다른 입장이 있었을 수 있어 최신 접속자로 다시 셉니다.
    const current = this.players();
    const capacity = m.autoStart && m.autoStartCount > 0 ? Math.min(MAX_PLAYERS, m.autoStartCount) : MAX_PLAYERS;
    if (current.length >= capacity) {
      return jsonResponse({
        ok: false, error: 'room_full', code: m.code, max: capacity,
        message: `방이 가득 찼어요 (${capacity}명).`
      }, 503);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const player = {
      id: this.nextId(current),
      name: sanitizeName(url.searchParams.get('nick')),
      ready: false,
      joinedAt: Date.now(),
      combo: 0,
      score: 0,
      accuracy: 0
    };
    server.serializeAttachment(player);
    this.departed.delete(player.id);

    const players = this.roster();
    const host = this.hostId();
    this.send(server, this.welcomePayload(m, player, players, host));

    // 다른 사람들에게 입장 알림(전체 최신 인원 포함)
    this.broadcast({
      t: 'join',
      id: player.id,
      name: player.name,
      code: m.code,
      state: this.effectiveState(m),
      host,
      hostId: host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      serverTime: Date.now()
    }, server);

    // 빠른 매칭으로 만든 방: 정원이 차면 바로 3초 카운트다운, 아니면 유예 타이머.
    if (m.autoStart && this.effectiveState(m) === 'lobby') {
      if (players.length >= capacity) {
        await this.beginCountdown(m, 'auto', null);
      } else if (!m.autoAlarmAt) {
        m.autoAlarmAt = Date.now() + this.autoGraceMs();
        await this.saveMeta(m);
        await this.setAlarmSafe(m.autoAlarmAt);
      }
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
    if (byteLength(text) > MESSAGE_BYTES_MAX) {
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
      this.send(ws, { t: 'bye', id: player.id, reason: typeof msg.reason === 'string' ? msg.reason.slice(0, 40) : 'client_leave' });
      await this.handleLeave(ws, 'client_leave');
      this.kick(ws, 1000, 'leave');
      return;
    }

    const m = await this.meta();
    if (!m) {
      this.send(ws, errorMessage('no_room', '방 정보가 없어요. 다시 접속해 주세요.'));
      return;
    }
    await this.promoteIfPlaying(m);

    switch (t) {
      case 'ready':
        this.onReady(ws, msg, player, m);
        return;
      case 'settings':
        await this.onSettings(msg, player, m);
        return;
      case 'start':
        await this.onStart(msg, player, m);
        return;
      case 'cancel':
        await this.onCancel(player, m);
        return;
      case 'hit':
        await this.onHit(ws, msg, player, m);
        return;
      case 'state':
        this.onState(ws, msg, player, m);
        return;
      case 'emote':
        this.onEmote(msg, player);
        return;
      case 'result':
        await this.onResult(ws, msg, player, m);
        return;
      case 'rematch':
        await this.onRematch(player, m);
        return;
      default:
        break;
    }

    if (SERVER_TYPES.has(t)) {
      this.send(ws, errorMessage('server_type', `${t} 는 서버만 보낼 수 있어요.`));
      return;
    }
    this.send(ws, errorMessage('unknown_type', `모르는 메시지 종류예요: ${t}`));
  }

  webSocketClose(ws, code, reason, wasClean) {
    return this.handleLeave(ws, reason || 'close');
  }

  webSocketError(ws, error) {
    return this.handleLeave(ws, 'socket_error');
  }

  /* ---------------------------- 상태 전환 ---------------------------- */

  /** 지금 시각으로 보면 어떤 단계인지(카운트다운이 끝났으면 playing). */
  effectiveState(m) {
    if (!m) return 'lobby';
    if (m.state === 'countdown' && m.startAt && Date.now() >= m.startAt) return 'playing';
    return m.state || 'lobby';
  }

  /** 알람이 늦게 왔더라도 startAt 이 지났으면 playing 으로 넘기고 모두에게 알립니다. */
  async promoteIfPlaying(m) {
    if (m.state === 'countdown' && m.startAt && Date.now() >= m.startAt) {
      m.state = 'playing';
      await this.saveMeta(m);
      this.broadcastRoom(m);
      return true;
    }
    return false;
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

  /** DO 알람: 카운트다운 종료(playing) 또는 빠른 매칭 방 자동 시작. */
  async alarm() {
    const m = await this.meta();
    if (!m) return;
    const now = Date.now();

    if (m.state === 'countdown') {
      if (now >= m.startAt - 10) {
        m.state = 'playing';
        await this.saveMeta(m);
        this.broadcastRoom(m);
      } else {
        await this.setAlarmSafe(m.startAt);
      }
      return;
    }

    if (m.state === 'lobby' && m.autoStart) {
      if (this.players().length >= 1) {
        await this.beginCountdown(m, 'auto', null);
      }
      return;
    }
  }

  async beginCountdown(m, by, byId) {
    const countdownMs = this.countdownMs();
    const startAt = Date.now() + countdownMs;
    m.state = 'countdown';
    m.startAt = startAt;
    m.autoAlarmAt = 0;
    await this.saveMeta(m);
    await this.setAlarmSafe(startAt);

    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'start',
      code: m.code,
      startAt,
      countdownMs,
      mode: m.mode,
      stage: m.stage,
      playMode: m.playMode,
      host,
      hostId: host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      by,
      byId: byId || null,
      serverTime: Date.now()
    });
  }

  /** 방 전체 상태 스냅샷 메시지(t:'room'). 단계가 바뀔 때 모두에게 보냅니다. */
  broadcastRoom(m) {
    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'room',
      code: m.code,
      mode: m.mode,
      stage: m.stage,
      playMode: m.playMode,
      state: m.state,
      startAt: m.startAt || 0,
      autoStart: !!m.autoStart,
      host: players.length ? host : null,
      hostId: players.length ? host : null,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      serverTime: Date.now()
    });
  }

  /* ---------------------------- 메시지 처리 ---------------------------- */

  onReady(ws, msg, player, m) {
    if (this.effectiveState(m) !== 'lobby') {
      this.send(ws, errorMessage('not_lobby', '대기실에서만 준비 상태를 바꿀 수 있어요.'));
      return;
    }
    const ready = msg.ready !== false;
    ws.serializeAttachment({ ...player, ready });
    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'ready',
      id: player.id,
      name: player.name,
      ready,
      host,
      hostId: host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      serverTime: Date.now()
    });
  }

  async onSettings(msg, player, m) {
    if (this.hostId() !== player.id) {
      this.send(this.socketOf(player.id), errorMessage('not_host', '방장만 모드/스테이지를 바꿀 수 있어요.'));
      return;
    }
    if (this.effectiveState(m) !== 'lobby') {
      this.send(this.socketOf(player.id), errorMessage('not_lobby', '대기실에서만 설정을 바꿀 수 있어요.'));
      return;
    }
    const next = { ...m };
    if (msg.mode !== undefined) {
      const mode = parseMode(msg.mode);
      if (!mode) { this.send(this.socketOf(player.id), errorMessage('bad_mode', 'mode 는 coop 또는 versus 예요.')); return; }
      next.mode = mode;
    }
    if (msg.stage !== undefined) {
      const stage = parseStage(msg.stage);
      if (stage === null) { this.send(this.socketOf(player.id), errorMessage('bad_stage', `stage 는 ${STAGE_MIN}~${STAGE_MAX} 정수예요.`)); return; }
      next.stage = stage;
    }
    if (msg.playMode !== undefined) {
      const playMode = parsePlayMode(msg.playMode);
      if (!playMode) { this.send(this.socketOf(player.id), errorMessage('bad_play_mode', 'playMode 은 real 또는 practice 예요.')); return; }
      next.playMode = playMode;
    }
    await this.saveMeta(next);
    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'settings',
      mode: next.mode,
      stage: next.stage,
      playMode: next.playMode,
      host,
      hostId: host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      serverTime: Date.now()
    });
    this.broadcastRoom(next);
  }

  async onStart(msg, player, m) {
    const ws = this.socketOf(player.id);
    if (this.hostId() !== player.id) {
      this.send(ws, errorMessage('not_host', '방장만 시작할 수 있어요.'));
      return;
    }
    if (this.effectiveState(m) !== 'lobby') {
      this.send(ws, errorMessage('already_started', '이미 시작된 방이에요.'));
      return;
    }
    // 시작할 때 방장이 고른 값이 함께 오면 반영합니다(선택).
    const next = { ...m };
    let changed = false;
    if (msg.mode !== undefined) {
      const mode = parseMode(msg.mode);
      if (!mode) { this.send(ws, errorMessage('bad_mode', 'mode 는 coop 또는 versus 예요.')); return; }
      if (mode !== next.mode) { next.mode = mode; changed = true; }
    }
    if (msg.stage !== undefined) {
      const stage = parseStage(msg.stage);
      if (stage === null) { this.send(ws, errorMessage('bad_stage', `stage 는 ${STAGE_MIN}~${STAGE_MAX} 정수예요.`)); return; }
      if (stage !== next.stage) { next.stage = stage; changed = true; }
    }
    if (msg.playMode !== undefined) {
      const playMode = parsePlayMode(msg.playMode);
      if (!playMode) { this.send(ws, errorMessage('bad_play_mode', 'playMode 은 real 또는 practice 예요.')); return; }
      if (playMode !== next.playMode) { next.playMode = playMode; changed = true; }
    }
    next.results = {};
    await this.saveMeta(next);
    if (changed) {
      const players = this.roster();
      const host = this.hostId();
      this.broadcast({
        t: 'settings', mode: next.mode, stage: next.stage, playMode: next.playMode,
        host, hostId: host, count: players.length, maxPlayers: MAX_PLAYERS,
        label: labelOf(players.length), players, serverTime: Date.now()
      });
    }
    await this.beginCountdown(next, 'host', player.id);
  }

  async onCancel(player, m) {
    const ws = this.socketOf(player.id);
    if (this.hostId() !== player.id) {
      this.send(ws, errorMessage('not_host', '방장만 시작을 취소할 수 있어요.'));
      return;
    }
    if (this.effectiveState(m) !== 'countdown') {
      this.send(ws, errorMessage('not_countdown', '카운트다운 중에만 취소할 수 있어요.'));
      return;
    }
    m.state = 'lobby';
    m.startAt = 0;
    await this.saveMeta(m);
    await this.deleteAlarmSafe();
    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'cancel',
      by: player.id,
      host, hostId: host,
      count: players.length, maxPlayers: MAX_PLAYERS, label: labelOf(players.length),
      players, serverTime: Date.now()
    });
    this.broadcastRoom(m);
  }

  async onHit(ws, msg, player, m) {
    if (this.effectiveState(m) !== 'playing') {
      this.send(ws, errorMessage('not_playing', '게임이 시작된 뒤에만 판정을 보낼 수 있어요.'));
      return;
    }
    const judge = String(msg.judge == null ? '' : msg.judge).trim().toUpperCase();
    if (!JUDGES.includes(judge)) {
      this.send(ws, errorMessage('bad_judge', 'judge 는 PERFECT/GOOD/MEH/MISS 중 하나예요.'));
      return;
    }
    let btn = null;
    if (msg.btn !== undefined && msg.btn !== null && msg.btn !== '') {
      btn = String(msg.btn).trim().toUpperCase();
      if (!BUTTONS.includes(btn)) {
        this.send(ws, errorMessage('bad_btn', 'btn 은 A/B/C 중 하나(또는 null)예요.'));
        return;
      }
    }
    const combo = clampInt(msg.combo, 0, 9999, player.combo || 0);
    const score = clampInt(msg.score, 0, 9999999, player.score || 0);
    const accuracy = clampFloat(msg.accuracy != null ? msg.accuracy : msg.acc, 0, 100, 1, player.accuracy || 0);

    // 다음 메시지에서 빠진 필드를 채울 수 있게 최근 값을 attachment 에 남깁니다.
    ws.serializeAttachment({ ...player, combo, score, accuracy });

    const out = {
      t: 'hit',
      id: player.id,
      name: player.name,
      judge,
      btn,
      combo,
      score,
      accuracy,
      ts: Date.now()
    };
    if (msg.cueId !== undefined) {
      const cueId = clampInt(msg.cueId, -1, 9999, -1);
      if (cueId >= 0) out.cueId = cueId;
    }
    if (typeof msg.early === 'boolean') out.early = msg.early;
    if (typeof msg.wrong === 'boolean') out.wrong = msg.wrong;
    this.broadcast(out); // 보낸 본인에게도 (서버가 찍은 id/ts 로)
  }

  onState(ws, msg, player, m) {
    if (this.effectiveState(m) !== 'playing') {
      this.send(ws, errorMessage('not_playing', '게임 중에만 상태를 보낼 수 있어요.'));
      return;
    }
    const out = { t: 'state', id: player.id, name: player.name, ts: Date.now() };
    let any = false;
    if (msg.combo !== undefined) { out.combo = clampInt(msg.combo, 0, 9999, player.combo || 0); any = true; }
    if (msg.score !== undefined) { out.score = clampInt(msg.score, 0, 9999999, player.score || 0); any = true; }
    if (msg.accuracy !== undefined || msg.acc !== undefined) {
      out.accuracy = clampFloat(msg.accuracy != null ? msg.accuracy : msg.acc, 0, 100, 1, player.accuracy || 0);
      any = true;
    }
    if (!any) {
      this.send(ws, errorMessage('bad_message', 'combo/score/accuracy 중 하나는 있어야 해요.'));
      return;
    }
    const merged = {
      ...player,
      combo: out.combo !== undefined ? out.combo : (player.combo || 0),
      score: out.score !== undefined ? out.score : (player.score || 0),
      accuracy: out.accuracy !== undefined ? out.accuracy : (player.accuracy || 0)
    };
    ws.serializeAttachment(merged);
    this.broadcast(out);
  }

  onEmote(msg, player) {
    const text = sanitizeText(msg.text, 16);
    if (!text) return;
    this.broadcast({ t: 'emote', id: player.id, name: player.name, text, ts: Date.now() });
  }

  async onResult(ws, msg, player, m) {
    if (this.effectiveState(m) !== 'playing') {
      this.send(ws, errorMessage('not_playing', '게임이 끝난 뒤에만 결과를 보낼 수 있어요.'));
      return;
    }
    if (m.results && m.results[player.id]) {
      this.send(ws, errorMessage('already_submitted', '이미 결과를 보냈어요.'));
      return;
    }
    const rawStats = msg.stats && typeof msg.stats === 'object' ? msg.stats : {};
    const stats = {
      perfect: clampInt(rawStats.perfect != null ? rawStats.perfect : msg.perfect, 0, 9999, 0),
      good: clampInt(rawStats.good != null ? rawStats.good : msg.good, 0, 9999, 0),
      meh: clampInt(rawStats.meh != null ? rawStats.meh : msg.meh, 0, 9999, 0),
      miss: clampInt(rawStats.miss != null ? rawStats.miss : msg.miss, 0, 9999, 0)
    };
    const sum = stats.perfect + stats.good + stats.meh + stats.miss;
    const score = clampInt(msg.score, 0, 9999999, 0);
    const accuracy = clampFloat(msg.accuracy != null ? msg.accuracy : msg.acc, 0, 100, 1, 0);
    const maxCombo = clampInt(msg.maxCombo != null ? msg.maxCombo : msg.combo, 0, 9999, 0);
    const total = clampInt(msg.total, 0, 9999, sum);
    const rank = gradeOf(accuracy);
    const pass = isPass(accuracy);
    const egg = !!msg.egg;

    const result = { id: player.id, name: player.name, score, accuracy, maxCombo, rank, pass, egg, stats, total, submittedAt: Date.now() };
    m.results = { ...(m.results || {}), [player.id]: result };
    await this.saveMeta(m);

    const players = this.roster();
    const count = players.length;
    const done = players.filter((p) => m.results[p.id]).length;
    this.broadcast({
      t: 'result',
      id: player.id,
      name: player.name,
      result: { score, accuracy, maxCombo, rank, pass, egg, stats, total },
      done,
      count,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(count),
      serverTime: Date.now()
    });

    if (count > 0 && done >= count) {
      await this.broadcastFinished(m);
    }
  }

  async broadcastFinished(m) {
    const players = this.roster();
    const results = players
      .map((p) => m.results && m.results[p.id])
      .filter((r) => !!r);
    if (!results.length) return;

    const sorted = results.slice().sort((a, b) =>
      b.score - a.score || b.accuracy - a.accuracy || b.maxCombo - a.maxCombo || (a.submittedAt || 0) - (b.submittedAt || 0)
    );
    const placeOf = new Map(sorted.map((r, i) => [r.id, i + 1]));
    const ranking = sorted.map((r, i) => ({
      place: i + 1, id: r.id, name: r.name, score: r.score, accuracy: r.accuracy, maxCombo: r.maxCombo
    }));
    const playerList = results
      .map((r) => ({
        id: r.id, name: r.name, place: placeOf.get(r.id),
        score: r.score, accuracy: r.accuracy, maxCombo: r.maxCombo,
        rank: r.rank, pass: r.pass, egg: !!r.egg, stats: r.stats, total: r.total
      }))
      .sort((a, b) => a.place - b.place);

    let winner = null;
    let team = null;
    if (m.mode === 'versus') {
      winner = sorted[0].id;
    } else {
      const totalCues = results.reduce((s, r) => s + (r.total || 0), 0);
      const weighted = totalCues > 0
        ? results.reduce((s, r) => s + r.accuracy * (r.total || 0), 0) / totalCues
        : results.reduce((s, r) => s + r.accuracy, 0) / results.length;
      const accuracy = Math.round(weighted * 10) / 10;
      const stats = { perfect: 0, good: 0, meh: 0, miss: 0 };
      for (const r of results) {
        for (const k of Object.keys(stats)) stats[k] += (r.stats && r.stats[k]) || 0;
      }
      team = {
        score: results.reduce((s, r) => s + r.score, 0),
        accuracy,
        maxCombo: results.reduce((s, r) => s + r.maxCombo, 0),
        stats,
        total: totalCues,
        grade: gradeOf(accuracy),
        cleared: isPass(accuracy),
        players: results.length
      };
    }

    m.state = 'results';
    await this.saveMeta(m);

    const count = players.length;
    this.broadcast({
      t: 'finished',
      code: m.code,
      mode: m.mode,
      stage: m.stage,
      playMode: m.playMode,
      count,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(count),
      startAt: m.startAt || 0,
      players: playerList,
      ranking,
      winner,
      team,
      serverTime: Date.now()
    });
  }

  async onRematch(player, m) {
    const ws = this.socketOf(player.id);
    if (this.hostId() !== player.id) {
      this.send(ws, errorMessage('not_host', '방장만 다시 하기를 시작할 수 있어요.'));
      return;
    }
    if (m.state !== 'results') {
      this.send(ws, errorMessage('not_results', '게임이 끝난 뒤에만 다시 하기를 할 수 있어요.'));
      return;
    }
    m.state = 'lobby';
    m.startAt = 0;
    m.results = {};
    m.autoStart = false;
    m.autoStartCount = 0;
    m.autoAlarmAt = 0;
    await this.saveMeta(m);
    await this.deleteAlarmSafe();
    for (const ws2 of this.ctx.getWebSockets()) {
      const p = this.info(ws2);
      if (p && p.id && !this.departed.has(p.id)) ws2.serializeAttachment({ ...p, ready: false });
    }
    const players = this.roster();
    const host = this.hostId();
    this.broadcast({
      t: 'rematch',
      by: player.id,
      host, hostId: host,
      count: players.length, maxPlayers: MAX_PLAYERS, label: labelOf(players.length),
      players, serverTime: Date.now()
    });
    this.broadcastRoom(m);
  }

  /* ---------------------------- 참가/퇴장 ---------------------------- */

  async handleLeave(ws, reason) {
    const player = this.info(ws);
    if (!player || !player.id) return;
    if (this.departed.has(player.id)) return;
    const beforeHost = this.hostId();
    this.departed.add(player.id);
    this.rates.delete(player.id);

    const remaining = this.players().filter((p) => p.id !== player.id).sort(byJoined);
    const players = this.rosterFrom(remaining);
    const host = players.length ? players[0].id : null;

    this.broadcast({
      t: 'leave',
      id: player.id,
      name: player.name,
      reason,
      host,
      hostId: host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      serverTime: Date.now()
    }, ws);

    if (player.id === beforeHost && host) {
      this.broadcast({
        t: 'host',
        host,
        hostId: host,
        count: players.length,
        maxPlayers: MAX_PLAYERS,
        label: labelOf(players.length),
        players,
        serverTime: Date.now()
      }, ws);
    }

    const m = await this.meta();
    if (!m) return;

    if (players.length === 0) {
      // 빈 방: 알람을 정리하고 대기실 상태로 되돌립니다.
      if (m.state !== 'lobby' || m.autoStart || m.startAt) {
        m.state = 'lobby';
        m.startAt = 0;
        m.autoStart = false;
        m.autoStartCount = 0;
        m.autoAlarmAt = 0;
        m.results = {};
        await this.saveMeta(m);
        await this.deleteAlarmSafe();
      }
      return;
    }

    // 게임 중에 한 명이 나가서 남은 사람이 모두 결과를 냈으면 바로 마무리합니다.
    if (this.effectiveState(m) === 'playing') {
      const done = players.filter((p) => m.results && m.results[p.id]).length;
      if (done === players.length) await this.broadcastFinished(m);
    }
  }

  /* ----------------------------- 도구 ----------------------------- */

  welcomePayload(m, player, players, host) {
    const state = this.effectiveState(m);
    return {
      t: 'welcome',
      context: 'room',
      id: player.id,
      name: player.name,
      code: m.code,
      mode: m.mode,
      stage: m.stage,
      playMode: m.playMode,
      state,
      startAt: m.startAt || 0,
      countdownMs: this.countdownMs(),
      host,
      hostId: host,
      isHost: player.id === host,
      count: players.length,
      maxPlayers: MAX_PLAYERS,
      label: labelOf(players.length),
      players,
      autoStart: !!m.autoStart,
      server: SERVICE,
      version: VERSION,
      serverTime: Date.now()
    };
  }

  roster() {
    return this.rosterFrom(this.players().sort(byJoined));
  }

  rosterFrom(sorted) {
    return sorted.map((p, i) => ({
      id: p.id,
      name: p.name,
      host: i === 0,
      ready: !!p.ready,
      slot: i,
      connected: true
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
      if (p && p.id === id && !this.departed.has(id)) return ws;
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
    const list = this.players().sort(byJoined);
    return list.length ? list[0].id : null;
  }

  nextId(existing) {
    let max = 0;
    for (const p of existing) {
      const m = /^p(\d+)$/.exec(p.id || '');
      if (m) max = Math.max(max, Number(m[1]));
    }
    return 'p' + (max + 1);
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
    if (!ws) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch (_) { /* 이미 닫힌 소켓 */ }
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
    if (!ws) return;
    try {
      ws.close(code, String(reason).slice(0, 100));
    } catch (_) { /* 이미 닫힘 */ }
  }
}
