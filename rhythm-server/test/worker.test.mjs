// Worker 입구 테스트 — CORS/health, 친구 방 생성(코드 발급·재시도), 코드 입장, 온라인 매치 라우팅,
// 방 상태/대기열 상태 라우팅, 오류 응답.
import test from 'node:test';
import assert from 'node:assert/strict';

import worker from '../src/index.js';
import { SERVICE, VERSION, MAX_PLAYERS } from '../src/protocol.js';

function makeEnv(customRoomFetch = null) {
  const calls = { room: [], match: [] };
  const binding = (list, name) => ({
    idFromName(n) { list.push({ kind: 'id', name: n }); return 'do:' + n; },
    get(id) {
      return {
        async fetch(input, init) {
          const req = input instanceof Request ? input : new Request(input, init);
          const entry = { kind: 'fetch', id, url: req.url, method: req.method, upgrade: req.headers.get('upgrade') };
          list.push(entry);
          if (name === 'ROOM' && customRoomFetch) return customRoomFetch(req, id, list);
          return new Response(JSON.stringify({ ok: true, id, url: req.url, method: req.method }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
          });
        }
      };
    }
  });
  const env = { ROOM: binding(calls.room, 'ROOM'), MATCH: binding(calls.match, 'MATCH') };
  return { env, calls };
}

const ctx = { waitUntil() {} };

function wsReq(path, headers = { Upgrade: 'websocket' }) {
  return new Request('https://rhythm.example.workers.dev' + path, { headers });
}

test('GET /health 와 /: ok, 서비스 이름, 버전, 정원 4, CORS 헤더, 엔드포인트 안내', async () => {
  const { env, calls } = makeEnv();
  for (const path of ['/health', '/']) {
    const res = await worker.fetch(new Request('https://rhythm.example.workers.dev' + path), env, ctx);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.match(res.headers.get('Content-Type'), /application\/json/);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.service, SERVICE);
    assert.equal(body.version, VERSION);
    assert.equal(body.maxPlayers, MAX_PLAYERS);
    assert.equal(typeof body.time, 'string');
    assert.match(body.endpoints.wsCreate, /mode=coop\|versus/);
    assert.match(body.endpoints.wsJoin, /code=CODE/);
    assert.match(body.endpoints.wsQuick, /match=quick/);
    assert.equal(body.endpoints.room, '/rooms/CODE');
    assert.equal(body.endpoints.queue, '/match/queue?mode=coop|versus');
    assert.equal(/leaderboard/i.test(JSON.stringify(body)), false, '리더보드 엔드포인트 없음');
  }
  assert.equal(calls.room.length + calls.match.length, 0);
});

test('OPTIONS 는 204 + CORS, GET/HEAD 외 메서드는 405, 없는 경로는 404', async () => {
  const { env } = makeEnv();
  const opt = await worker.fetch(new Request('https://rhythm.example.workers.dev/health', { method: 'OPTIONS' }), env, ctx);
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(opt.headers.get('Access-Control-Allow-Methods'), 'GET, HEAD, POST, OPTIONS');

  const post = await worker.fetch(new Request('https://rhythm.example.workers.dev/health', { method: 'POST' }), env, ctx);
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('Allow'), 'GET, HEAD, OPTIONS');

  const nf = await worker.fetch(new Request('https://rhythm.example.workers.dev/nope'), env, ctx);
  assert.equal(nf.status, 404);
  assert.equal((await nf.json()).error, 'not_found');
});

test('친구 방 만들기: 5자리 코드를 발급해 ROOM DO 로 넘기고 mode/stage/playMode/create 를 URL 에 싣는다', async () => {
  const { env, calls } = makeEnv();
  const res = await worker.fetch(wsReq('/ws?mode=coop&stage=3&nick=' + encodeURIComponent('선우')), env, ctx);
  assert.equal(res.status, 200);
  const idCall = calls.room.find((c) => c.kind === 'id');
  assert.ok(idCall);
  assert.match(idCall.name, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
  const fwd = calls.room.find((c) => c.kind === 'fetch');
  assert.equal(fwd.id, 'do:' + idCall.name);
  assert.equal(fwd.upgrade, 'websocket');
  const u = new URL(fwd.url);
  assert.equal(u.pathname, '/ws');
  assert.equal(u.searchParams.get('code'), idCall.name);
  assert.equal(u.searchParams.get('create'), '1');
  assert.equal(u.searchParams.get('mode'), 'coop');
  assert.equal(u.searchParams.get('stage'), '3');
  assert.equal(u.searchParams.get('playMode'), 'real');
  assert.equal(u.searchParams.get('nick'), '선우');
});

test('방 만들기 옵션: type 별칭, stage 생략=1, playMode=practice, create=1 + 지정 코드, action=create', async () => {
  const { env, calls } = makeEnv();
  await worker.fetch(wsReq('/ws?type=versus&playMode=practice&nick=A'), env, ctx);
  let u = new URL(calls.room.find((c) => c.kind === 'fetch').url);
  assert.equal(u.searchParams.get('mode'), 'versus');
  assert.equal(u.searchParams.get('stage'), '1');
  assert.equal(u.searchParams.get('playMode'), 'practice');
  assert.equal(u.searchParams.get('create'), '1');

  const { env: env2, calls: calls2 } = makeEnv();
  await worker.fetch(wsReq('/ws?code=myroom&create=1&mode=coop&stage=11&nick=B'), env2, ctx);
  assert.equal(calls2.room.find((c) => c.kind === 'id').name, 'MYROOM');
  u = new URL(calls2.room.find((c) => c.kind === 'fetch').url);
  assert.equal(u.searchParams.get('code'), 'MYROOM');
  assert.equal(u.searchParams.get('stage'), '11');

  const { env: env3, calls: calls3 } = makeEnv();
  await worker.fetch(wsReq('/ws?action=create&mode=coop&nick=C'), env3, ctx);
  assert.equal(new URL(calls3.room.find((c) => c.kind === 'fetch').url).searchParams.get('create'), '1');

  const { env: env4, calls: calls4 } = makeEnv();
  await worker.fetch(wsReq('/ws?code=NEW&mode=coop&nick=D'), env4, ctx);
  assert.equal(new URL(calls4.room.find((c) => c.kind === 'fetch').url).searchParams.get('create'), '1');
  assert.notEqual(calls4.room.find((c) => c.kind === 'id').name, 'NEW');
});

test('방 만들기 검사: mode/stage/playMode 오류는 DO 를 부르기 전에 400', async () => {
  const { env, calls } = makeEnv();
  const cases = [
    ['/ws?stage=3', 'bad_request'],
    ['/ws?mode=duel', 'bad_mode'],
    ['/ws?mode=coop&stage=0', 'bad_stage'],
    ['/ws?mode=coop&stage=12', 'bad_stage'],
    ['/ws?mode=coop&stage=1.5', 'bad_stage'],
    ['/ws?mode=coop&stage=x', 'bad_stage'],
    ['/ws?mode=coop&playMode=hard', 'bad_play_mode']
  ];
  for (const [path, code] of cases) {
    const res = await worker.fetch(wsReq(path), env, ctx);
    assert.equal(res.status, 400, path);
    assert.equal((await res.json()).error, code, path);
  }
  assert.equal(calls.room.length, 0, 'DO 를 부르지 않는다');
});

test('친구 방 코드 입장: 대문자로 정리해 ROOM DO(코드 이름)로 넘긴다', async () => {
  const { env, calls } = makeEnv();
  const res = await worker.fetch(wsReq('/ws?code=ab-12%23x&nick=' + encodeURIComponent('친구')), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.room.find((c) => c.kind === 'id').name, 'AB12X');
  const fwd = calls.room.find((c) => c.kind === 'fetch');
  assert.equal(fwd.id, 'do:AB12X');
  assert.equal(fwd.upgrade, 'websocket');
  const u = new URL(fwd.url);
  assert.equal(u.searchParams.get('code'), 'AB12X');
  assert.equal(u.searchParams.get('create'), null);
  assert.equal(u.searchParams.get('nick'), '친구');
});

test('WebSocket 업그레이드가 아니면 426, 코드도 모드도 없으면 400', async () => {
  const { env, calls } = makeEnv();
  const noUp = await worker.fetch(wsReq('/ws?code=ABCD', {}), env, ctx);
  assert.equal(noUp.status, 426);
  assert.equal((await noUp.json()).error, 'expected_websocket');

  const none = await worker.fetch(wsReq('/ws?nick=A'), env, ctx);
  assert.equal(none.status, 400);
  assert.equal((await none.json()).error, 'bad_request');
  assert.equal(calls.room.length, 0);
});

test('온라인 매치(빠른 매칭): match=quick → MatchMaker(' + 'QUEUE' + ') DO 로 원래 요청을 넘긴다', async () => {
  const { env, calls } = makeEnv();
  const res = await worker.fetch(wsReq('/ws?match=quick&mode=coop&nick=' + encodeURIComponent('선우')), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.room.length, 0);
  assert.equal(calls.match.find((c) => c.kind === 'id').name, 'QUEUE');
  const fwd = calls.match.find((c) => c.kind === 'fetch');
  assert.equal(fwd.id, 'do:QUEUE');
  assert.equal(fwd.upgrade, 'websocket');
  const u = new URL(fwd.url);
  assert.equal(u.searchParams.get('match'), 'quick');
  assert.equal(u.searchParams.get('mode'), 'coop');

  // 별칭: quick=1, type, action=quick
  const { env: e2, calls: c2 } = makeEnv();
  await worker.fetch(wsReq('/ws?quick=1&type=versus&nick=A'), e2, ctx);
  assert.equal(c2.match.find((c) => c.kind === 'fetch').id, 'do:QUEUE');
  const { env: e3, calls: c3 } = makeEnv();
  await worker.fetch(wsReq('/ws?action=quick&mode=coop&nick=A'), e3, ctx);
  assert.equal(c3.match.find((c) => c.kind === 'fetch').id, 'do:QUEUE');
});

test('빠른 매칭도 mode 가 없거나 틀리면 400 bad_mode', async () => {
  const { env, calls } = makeEnv();
  for (const path of ['/ws?match=quick', '/ws?match=quick&mode=free']) {
    const res = await worker.fetch(wsReq(path), env, ctx);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'bad_mode');
  }
  assert.equal(calls.match.length, 0);
});

test('코드 충돌(409)이면 새 코드로 최대 3번 시도, 지정 코드면 재시도 없이 409 그대로', async () => {
  let n = 0;
  const codes = [];
  const { env, calls } = makeEnv(async (req) => {
    n++;
    codes.push(new URL(req.url).searchParams.get('code'));
    if (n === 1) return new Response(JSON.stringify({ ok: false, error: 'code_taken' }), { status: 409, headers: { 'Content-Type': 'application/json' } });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const res = await worker.fetch(wsReq('/ws?mode=coop&nick=A'), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.room.filter((c) => c.kind === 'fetch').length, 2);
  assert.notEqual(codes[0], codes[1]);

  const { env: e2, calls: c2 } = makeEnv(async () => new Response(JSON.stringify({ ok: false, error: 'code_taken' }), { status: 409, headers: { 'Content-Type': 'application/json' } }));
  const res2 = await worker.fetch(wsReq('/ws?code=FIXED&create=1&mode=coop&nick=A'), e2, ctx);
  assert.equal(res2.status, 409);
  assert.equal(c2.room.filter((c) => c.kind === 'fetch').length, 1);
  assert.equal(c2.room.find((c) => c.kind === 'id').name, 'FIXED');
});

test('GET /rooms/:code 와 /match/queue?mode= 라우팅, 메서드 제한', async () => {
  const { env, calls } = makeEnv();
  const r1 = await worker.fetch(new Request('https://rhythm.example.workers.dev/rooms/q7k2m'), env, ctx);
  assert.equal(r1.status, 200);
  assert.equal(calls.room.find((c) => c.kind === 'id').name, 'Q7K2M');
  assert.equal(new URL(calls.room.find((c) => c.kind === 'fetch').url).pathname, '/status');
  assert.equal(new URL(calls.room.find((c) => c.kind === 'fetch').url).searchParams.get('code'), 'Q7K2M');

  const r2 = await worker.fetch(new Request('https://rhythm.example.workers.dev/rooms/ABCD', { method: 'POST' }), env, ctx);
  assert.equal(r2.status, 405);
  assert.equal(r2.headers.get('Allow'), 'GET, HEAD, OPTIONS');

  const r3 = await worker.fetch(new Request('https://rhythm.example.workers.dev/rooms/%21%21'), env, ctx);
  assert.equal(r3.status, 404);

  const q1 = await worker.fetch(new Request('https://rhythm.example.workers.dev/match/queue?mode=versus'), env, ctx);
  assert.equal(q1.status, 200);
  assert.equal(calls.match.find((c) => c.kind === 'id').name, 'QUEUE');
  const fwd = calls.match.find((c) => c.kind === 'fetch');
  assert.equal(new URL(fwd.url).pathname, '/status');
  assert.equal(new URL(fwd.url).searchParams.get('mode'), 'versus');

  const q2 = await worker.fetch(new Request('https://rhythm.example.workers.dev/match/queue?mode=coop', { method: 'POST' }), env, ctx);
  assert.equal(q2.status, 405);
});

test('바인딩이 없으면 503 (misconfigured)', async () => {
  const res = await worker.fetch(wsReq('/ws?code=ABCD'), {}, ctx);
  assert.equal(res.status, 503);
  const r2 = await worker.fetch(new Request('https://rhythm.example.workers.dev/rooms/ABCD'), {}, ctx);
  assert.equal(r2.status, 503);
  assert.equal((await r2.json()).error, 'room_unavailable');
  const r3 = await worker.fetch(new Request('https://rhythm.example.workers.dev/match/queue?mode=coop'), {}, ctx);
  assert.equal(r3.status, 503);
  assert.equal((await r3.json()).error, 'match_unavailable');
});
