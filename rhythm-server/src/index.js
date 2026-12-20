// 《리듬 히어로즈》 온라인 서버 — Cloudflare Worker 입구.
//
// GET  /health                                   서버 생존 확인 (CORS 열림)
// GET  /ws?mode=coop&stage=3&nick=선우            친구 방 만들기 (5자리 방 코드 발급 → welcome.code)
// GET  /ws?code=K7M2Q&nick=친구                   친구 방 코드로 입장
// GET  /ws?match=quick&mode=coop&nick=선우         온라인 매치(랜덤 빠른 매칭) 대기열
// GET  /rooms/:code                              방 상태(인원/정원/단계/접속자)
// GET  /match/queue?mode=coop|versus             대기열 상태(인원/정원/라벨)
//
// 리더보드(전 세계 순위표) API/DB 는 없습니다 — 사용자 지시("리더보드는 빼고").
//
// 무료 요금제에서 쓰려면 Durable Object 가 SQLite 기반이어야 합니다.
// wrangler.jsonc 의 migrations.new_sqlite_classes 를 확인하세요.

import { RhythmRoom } from './room.js';
import { MatchMaker } from './matchmaker.js';
import {
  SERVICE, VERSION, MAX_PLAYERS, STAGE_MIN, STAGE_MAX, MATCHMAKER_NAME, CORS_HEADERS,
  sanitizeCode, makeRoomCode, parseMode, parseStage, parsePlayMode, jsonResponse
} from './protocol.js';

export { RhythmRoom, MatchMaker };

const MAX_CODE_RETRIES = 3;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 서버 생존 확인
    if (path === '/health' || path === '/') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return jsonResponse({
        ok: true,
        service: SERVICE,
        version: VERSION,
        time: new Date().toISOString(),
        maxPlayers: MAX_PLAYERS,
        endpoints: {
          health: '/health',
          wsCreate: '/ws?mode=coop|versus&stage=1-11&nick=NAME',
          wsJoin: '/ws?code=CODE&nick=NAME',
          wsQuick: '/ws?match=quick&mode=coop|versus&nick=NAME',
          room: '/rooms/CODE',
          queue: '/match/queue?mode=coop|versus'
        }
      });
    }

    // WebSocket 연결
    if (path === '/ws') {
      return routeWs(request, url, env);
    }

    // 온라인 매치 대기열 상태
    if (path === '/match/queue' || path === '/queue') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      if (!env || !env.MATCH) {
        return jsonResponse({ ok: false, error: 'match_unavailable' }, 503);
      }
      const stub = env.MATCH.get(env.MATCH.idFromName(MATCHMAKER_NAME));
      const target = new URL('https://match.internal/status');
      url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
      return stub.fetch(target.toString());
    }

    // 방 상태 조회
    const roomMatch = path.match(/^\/rooms\/([A-Za-z0-9_-]{1,16})$/);
    if (roomMatch) {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      if (!env || !env.ROOM) {
        return jsonResponse({ ok: false, error: 'room_unavailable' }, 503);
      }
      const code = sanitizeCode(roomMatch[1]);
      if (!code) return jsonResponse({ ok: false, error: 'bad_code', message: '방 코드가 올바르지 않아요.' }, 400);
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      const target = new URL('https://room.internal/status');
      target.searchParams.set('code', code);
      return stub.fetch(target.toString());
    }

    return jsonResponse({
      ok: false,
      error: 'not_found',
      message: '없는 경로예요.'
    }, 404);
  }
};

/** WebSocket 업그레이드 요청을 알맞은 Durable Object 로 넘깁니다. */
async function routeWs(request, url, env) {
  const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
  if (upgrade !== 'websocket') {
    return jsonResponse({ ok: false, error: 'expected_websocket', message: 'WebSocket 업그레이드 요청이 필요해요.' }, 426);
  }
  if (!env || !env.ROOM || !env.MATCH) {
    return jsonResponse({ ok: false, error: 'server_misconfigured', message: '서버 설정이 완성되지 않았어요.' }, 503);
  }

  // 1) 온라인 매치(랜덤 빠른 매칭)
  const action = (url.searchParams.get('action') || '').toLowerCase();
  const matchParam = url.searchParams.get('match') || '';
  const isQuick = /^(quick|1|true)$/i.test(matchParam) || url.searchParams.get('quick') === '1' || action === 'quick';
  if (isQuick) {
    const mode = parseMode(url.searchParams.get('mode') ?? url.searchParams.get('type'));
    if (!mode) {
      return jsonResponse({ ok: false, error: 'bad_mode', message: '온라인 매치는 mode(coop|versus)가 필요해요.' }, 400);
    }
    const stub = env.MATCH.get(env.MATCH.idFromName(MATCHMAKER_NAME));
    return stub.fetch(request);
  }

  // 2) 친구 방 만들기 / 코드로 입장
  const rawCode = url.searchParams.get('code') || url.searchParams.get('room') || '';
  const code = sanitizeCode(rawCode);
  const hasMode = url.searchParams.has('mode') || url.searchParams.has('type');
  // 방 코드 없이 mode 가 있으면 새 친구 방 만들기 (create=1 / action=create / code=NEW 도 같은 뜻)
  const wantsCreate = action === 'create' || url.searchParams.get('create') === '1' || /^new$/i.test(rawCode) || (!rawCode && hasMode);

  if (wantsCreate) {
    const mode = parseMode(url.searchParams.get('mode') ?? url.searchParams.get('type'));
    if (!mode) {
      return jsonResponse({ ok: false, error: 'bad_mode', message: '방을 만들려면 mode(coop|versus)가 필요해요.' }, 400);
    }
    const stageRaw = url.searchParams.get('stage');
    const stage = stageRaw == null || stageRaw === '' ? STAGE_MIN : parseStage(stageRaw);
    if (stage === null) {
      return jsonResponse({ ok: false, error: 'bad_stage', message: `stage 는 ${STAGE_MIN}~${STAGE_MAX} 정수예요.` }, 400);
    }
    const playModeRaw = url.searchParams.get('playMode') ?? url.searchParams.get('variant');
    const playMode = playModeRaw == null || playModeRaw === '' ? 'real' : parsePlayMode(playModeRaw);
    if (!playMode) {
      return jsonResponse({ ok: false, error: 'bad_play_mode', message: 'playMode 은 real 또는 practice 예요.' }, 400);
    }

    const fixedCode = code && !/^NEW$/i.test(rawCode) ? code : null;
    const attempts = fixedCode ? 1 : MAX_CODE_RETRIES;
    let lastRes = null;
    for (let i = 0; i < attempts; i++) {
      const finalCode = fixedCode || makeRoomCode();
      const target = new URL('https://room.internal/ws');
      url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
      target.searchParams.set('code', finalCode);
      target.searchParams.set('create', '1');
      target.searchParams.set('mode', mode);
      target.searchParams.set('stage', String(stage));
      target.searchParams.set('playMode', playMode);
      const stub = env.ROOM.get(env.ROOM.idFromName(finalCode));
      lastRes = await stub.fetch(new Request(target.toString(), request));
      if (lastRes.status !== 409) return lastRes;
      // 409 code_taken: 새 코드로 다시 시도
    }
    return lastRes;
  }

  if (!code) {
    return jsonResponse({
      ok: false, error: 'bad_request',
      message: 'code(방 코드) 또는 mode(coop|versus)(방 만들기)가 필요해요.'
    }, 400);
  }
  const target = new URL('https://room.internal/ws');
  url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
  target.searchParams.set('code', code);
  const stub = env.ROOM.get(env.ROOM.idFromName(code));
  return stub.fetch(new Request(target.toString(), request));
}
