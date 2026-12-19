// 피클 FPS (Space FPS) 실시간 서버 — Cloudflare Worker 입구.
//
// GET  /health                  서버 생존 확인 (CORS 열림)
// GET  /rooms/:code             방 접속자 목록
// GET  /ws?room=CODE&nick=NAME  WebSocket 연결 (Durable Object GameRoom 으로 전달)
// POST /feedback                플레이어 피드백 저장 (Durable Object FeedbackRoom)
// GET  /feedback?limit=50       최근 피드백 목록 (어드민 화면)
// GET  /feedback/status         저장된 피드백 개수
// GET  /leaderboard?board=story|level|kills|train&page=1&limit=20&nick=내닉  (v1.4.0) 공개 순위표 — 계정 저장소에서 읽습니다.
//        v1.7.0 — page·limit 으로 전체 순위를 페이지별로 (totalPages 포함)
// GET  /community?board=qna|guide|free|all  (v1.5.0) 커뮤니티 게시판 글 목록
// POST /community               (v1.5.0) 글쓰기 — Q&A · 공략글 · 자유게시판
// GET  /community/:id           (v1.5.0) 글 하나 + 댓글
// POST /community/:id/comments  (v1.5.0) 댓글 쓰기
// POST /account/register        닉네임 + 비밀번호 계정 만들기 (Durable Object AccountStore)
// POST /account/login           닉네임 + 비밀번호로 계정 불러오기
// POST /account/save            토큰으로 계정 데이터 저장 (자동 동기화)
// POST /account/rename          토큰으로 닉네임(아이디) 변경 — 데이터 키 이전
// POST /account/password        토큰 + 현재 비밀번호 확인 후 새 비밀번호 저장
// GET  /account/check?nick=     닉네임 사용 가능 여부
// GET  /admin/accounts          (관리자 전용) 전체 계정 목록 — x-admin-nick/x-admin-token 또는 x-admin-key
// DELETE /admin/accounts/:nick  (관리자 전용) 계정 삭제
//
// 무료 요금제에서 쓰려면 Durable Object 가 SQLite 기반이어야 합니다.
// wrangler.jsonc 의 migrations.new_sqlite_classes 를 확인하세요.

import { GameRoom } from './game-room.js';
import { FeedbackRoom } from './feedback-room.js';
import { AccountStore } from './accounts-room.js';
import { CommunityRoom } from './community-room.js';
import { SERVICE, VERSION, DEFAULT_ROOM, CORS_HEADERS, sanitizeRoom, jsonResponse } from './protocol.js';

export { GameRoom, FeedbackRoom, AccountStore, CommunityRoom };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 서버 생존 확인 — 브라우저에서 열어 {"ok":true,...} 가 보이면 정상입니다.
    if (path === '/health' || path === '/') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return jsonResponse({
        ok: true,
        service: SERVICE,
        version: VERSION,
        time: new Date().toISOString(),
        endpoints: {
          health: '/health',
          ws: '/ws?room=CODE&nick=NAME',
          room: '/rooms/CODE',
          feedback: '/feedback',
          community: '/community?board=qna|guide|free|all',
          leaderboard: '/leaderboard?board=story|level|kills|train&page=1&limit=20&nick=NAME',
          accountRegister: '/account/register',
          accountLogin: '/account/login',
          accountSave: '/account/save',
          accountCheck: '/account/check?nick=NAME',
          accountRename: '/account/rename',
          accountPassword: '/account/password',
          adminAccounts: '/admin/accounts (admin only)'
        }
      });
    }

    // 피드백 저장/열람 — 인스턴스 하나('FEEDBACK')에 모읍니다.
    if (path === '/feedback' || path === '/feedback/status') {
      if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, OPTIONS' });
      }
      if (path === '/feedback/status' && method === 'POST') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      if (!env || !env.FEEDBACK) {
        return jsonResponse({ ok: false, error: 'feedback_unavailable' }, 503);
      }
      try {
        const stub = env.FEEDBACK.get(env.FEEDBACK.idFromName('FEEDBACK'));
        const target = new URL('https://feedback.internal' + path);
        url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return await stub.fetch(new Request(target.toString(), {
          method,
          headers: request.headers,
          body: method === 'POST' ? await request.text() : undefined
        }));
      } catch (e) {
        return jsonResponse({ ok: false, error: 'feedback_unavailable', detail: String((e && e.message) || e) }, 503);
      }
    }

    // v1.5.0 — 커뮤니티 게시판: 글·댓글을 'COMMUNITY' Durable Object 하나에 모읍니다.
    if (path === '/community' || path.indexOf('/community/') === 0) {
      if (!env || !env.COMMUNITY) {
        return jsonResponse({ ok: false, error: 'community_unavailable' }, 503);
      }
      if (method !== 'GET' && method !== 'HEAD' && method !== 'POST' && method !== 'DELETE') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, DELETE, OPTIONS' });
      }
      try {
        const stub = env.COMMUNITY.get(env.COMMUNITY.idFromName('COMMUNITY'));
        const target = new URL('https://community.internal' + path);
        url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return await stub.fetch(new Request(target.toString(), {
          method,
          headers: request.headers,
          body: method === 'POST' ? await request.text() : undefined
        }));
      } catch (e) {
        return jsonResponse({ ok: false, error: 'community_unavailable', detail: String((e && e.message) || e) }, 503);
      }
    }

    // v1.4.0 — 순위표: 계정 저장소(ACCOUNTS)의 공개 기록으로 순위를 만듭니다(읽기 전용).
    if (path === '/leaderboard') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      if (!env || !env.ACCOUNTS) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable' }, 503);
      }
      try {
        const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('ACCOUNTS'));
        const target = new URL('https://accounts.internal/leaderboard');
        url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return await stub.fetch(new Request(target.toString(), { method: 'GET', headers: request.headers }));
      } catch (e) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable', detail: String((e && e.message) || e) }, 503);
      }
    }

    // 서버 계정(닉네임 + 비밀번호) — 'ACCOUNTS' Durable Object 하나에 모읍니다.
    if (path.indexOf('/account/') === 0) {
      if (!env || !env.ACCOUNTS) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable' }, 503);
      }
      try {
        const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('ACCOUNTS'));
        const target = new URL('https://accounts.internal' + path);
        url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return await stub.fetch(new Request(target.toString(), {
          method,
          headers: request.headers,
          body: method === 'POST' ? await request.text() : undefined
        }));
      } catch (e) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable', detail: String((e && e.message) || e) }, 503);
      }
    }

    // 관리자 전용 계정 목록·삭제 — 계정 저장소와 같은 Durable Object 로 넘깁니다(인증은 DO 에서).
    if (path.indexOf('/admin/') === 0) {
      if (!env || !env.ACCOUNTS) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable' }, 503);
      }
      try {
        const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('ACCOUNTS'));
        const target = new URL('https://accounts.internal' + path);
        url.searchParams.forEach((value, key) => target.searchParams.set(key, value));
        return await stub.fetch(new Request(target.toString(), {
          method,
          headers: request.headers,
          body: method === 'POST' || method === 'PUT' ? await request.text() : undefined
        }));
      } catch (e) {
        return jsonResponse({ ok: false, error: 'accounts_unavailable', detail: String((e && e.message) || e) }, 503);
      }
    }

    // WebSocket 연결: 방 코드별 Durable Object 로 그대로 넘깁니다.
    if (path === '/ws') {
      const room = sanitizeRoom(url.searchParams.get('room'));
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(room));
      return stub.fetch(request);
    }

    // 방 상태 조회
    const roomMatch = path.match(/^\/rooms\/([A-Za-z0-9_-]{1,16})$/);
    if (roomMatch) {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      const room = sanitizeRoom(roomMatch[1]);
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(room));
      const target = new URL('https://room.internal/status');
      target.searchParams.set('room', room);
      return stub.fetch(target.toString());
    }

    return jsonResponse({
      ok: false,
      error: 'not_found',
      message: '없는 경로예요.',
      defaultRoom: DEFAULT_ROOM
    }, 404);
  }
};
