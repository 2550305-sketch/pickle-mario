import test from 'node:test';
import assert from 'node:assert/strict';

import worker from '../src/index.js';

function makeEnv() {
  const calls = { idFromName: [], fetch: [] };
  const env = {
    MAX_PLAYERS: '8',
    GAME_ROOM: {
      idFromName(name) {
        calls.idFromName.push(name);
        return 'do:' + name;
      },
      get(id) {
        return {
          async fetch(request) {
            const req = typeof request === 'string' ? new Request(request) : request;
            calls.fetch.push({ id, url: req.url, upgrade: req.headers.get('upgrade') });
            return new Response(JSON.stringify({ ok: true, id }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        };
      }
    }
  };
  return { env, calls };
}

const ctx = { waitUntil() {} };

test('GET /health 는 ok/service 를 CORS 헤더와 함께 준다', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/health'), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.match(res.headers.get('Content-Type'), /application\/json/);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'pickle-fps-server');
  assert.equal(body.version, '1.8.0');
  assert.equal(typeof body.time, 'string');
  assert.equal(body.endpoints.ws, '/ws?room=CODE&nick=NAME');
  assert.equal(body.endpoints.community, '/community?board=qna|guide|free|all');
  assert.equal(body.endpoints.leaderboard, '/leaderboard?board=story|level|kills|train&page=1&limit=20&nick=NAME');
  assert.equal(body.endpoints.practiceWs, '/practice/ws?room=PUBLIC&nick=NAME');
  assert.equal(body.endpoints.practiceStatus, '/practice/status');
});

test('OPTIONS 는 204 + CORS 로 끝난다', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/health', { method: 'OPTIONS' }), env, ctx);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), 'GET, HEAD, POST, DELETE, OPTIONS');
});

test('POST /health 는 405', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/health', { method: 'POST' }), env, ctx);
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Allow'), 'GET, HEAD, OPTIONS');
});

test('/ 는 서버 정보를 준다', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/'), env, ctx);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).service, 'pickle-fps-server');
});

test('/ws 는 방 코드를 정리해 Durable Object 로 넘긴다', async () => {
  const { env, calls } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/ws?room=k7m2q&nick=선우', {
    headers: { Upgrade: 'websocket' }
  }), env, ctx);
  assert.equal(res.status, 200);
  assert.deepEqual(calls.idFromName, ['K7M2Q']);
  assert.equal(calls.fetch.length, 1);
  assert.equal(calls.fetch[0].id, 'do:K7M2Q');
  assert.equal(calls.fetch[0].upgrade, 'websocket');
  assert.match(calls.fetch[0].url, /room=k7m2q/);
});

test('/ws 방 코드가 없으면 LOBBY 로 간다', async () => {
  const { env, calls } = makeEnv();
  await worker.fetch(new Request('https://fps.example.workers.dev/ws', { headers: { Upgrade: 'websocket' } }), env, ctx);
  assert.deepEqual(calls.idFromName, ['LOBBY']);
});

test('/ws 방 코드의 이상한 문자는 걸러진다', async () => {
  const { env, calls } = makeEnv();
  await worker.fetch(new Request('https://fps.example.workers.dev/ws?room=ab-12%23x', { headers: { Upgrade: 'websocket' } }), env, ctx);
  assert.deepEqual(calls.idFromName, ['AB12X']);
});

test('/rooms/:code 는 /status 로 물어본다', async () => {
  const { env, calls } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/rooms/abcd'), env, ctx);
  assert.equal(res.status, 200);
  assert.deepEqual(calls.idFromName, ['ABCD']);
  assert.match(calls.fetch[0].url, /\/status\?room=ABCD$/);
});

test('/rooms/:code 에 POST 하면 405', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/rooms/ABCD', { method: 'POST' }), env, ctx);
  assert.equal(res.status, 405);
});

test('없는 경로는 404 + defaultRoom', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/nope'), env, ctx);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.error, 'not_found');
  assert.equal(body.defaultRoom, 'LOBBY');
});

/* ---------------- /feedback 라우팅 ---------------- */
function makeFeedbackEnv() {
  const calls = [];
  const env = {
    MAX_PLAYERS: '8',
    FEEDBACK: {
      idFromName(name) { calls.push({ kind: 'id', name }); return 'do:' + name; },
      get(id) {
        return {
          async fetch(request) {
            const req = request instanceof Request ? request : new Request(request);
            const body = req.method === 'POST' ? await req.text() : null;
            calls.push({ kind: 'fetch', id, method: req.method, url: req.url, body, headers: Object.fromEntries(req.headers) });
            return new Response(JSON.stringify({ ok: true, routed: true, id }), { status: 201, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
          }
        };
      }
    }
  };
  return { env, calls };
}

test('POST /feedback 는 본문을 그대로 FeedbackRoom 으로 넘긴다', async () => {
  const { env, calls } = makeFeedbackEnv();
  const payload = JSON.stringify({ rating: 5, category: 'bug', text: 'hello there', nick: '선우' });
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: payload
  }), env, ctx);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.id, 'do:FEEDBACK');
  assert.equal(routed.method, 'POST');
  assert.equal(routed.url, 'https://feedback.internal/feedback');
  assert.equal(routed.body, payload);
  assert.equal(routed.headers['cf-connecting-ip'], '1.2.3.4');
});

test('GET /feedback 는 limit 을 그대로 전달한다', async () => {
  const { env, calls } = makeFeedbackEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/feedback?limit=7'), env, ctx);
  assert.equal(res.status, 201);
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.method, 'GET');
  assert.equal(routed.url, 'https://feedback.internal/feedback?limit=7');
});

test('GET /feedback/status 와 허용되지 않는 메서드', async () => {
  const { env, calls } = makeFeedbackEnv();
  await worker.fetch(new Request('https://fps.example.workers.dev/feedback/status'), env, ctx);
  assert.equal(calls.find((c) => c.kind === 'fetch').url, 'https://feedback.internal/feedback/status');

  const put = await worker.fetch(new Request('https://fps.example.workers.dev/feedback', { method: 'PUT' }), env, ctx);
  assert.equal(put.status, 405);
  assert.match(put.headers.get('Allow'), /POST/);

  const postStatus = await worker.fetch(new Request('https://fps.example.workers.dev/feedback/status', { method: 'POST' }), env, ctx);
  assert.equal(postStatus.status, 405);
});

test('FEEDBACK 바인딩이 없으면 503', async () => {
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/feedback'), { MAX_PLAYERS: '8' }, ctx);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'feedback_unavailable');
});

test('OPTIONS /feedback 는 204 + POST 허용', async () => {
  const { env } = makeFeedbackEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/feedback', { method: 'OPTIONS' }), env, ctx);
  assert.equal(res.status, 204);
  assert.match(res.headers.get('Access-Control-Allow-Methods'), /POST/);
});

/* ---------------- /account 라우팅 ---------------- */
function makeAccountsEnv() {
  const calls = [];
  const env = {
    MAX_PLAYERS: '8',
    ACCOUNTS: {
      idFromName(name) { calls.push({ kind: 'id', name }); return 'do:' + name; },
      get(id) {
        return {
          async fetch(request) {
            const req = request instanceof Request ? request : new Request(request);
            const body = req.method === 'POST' ? await req.text() : null;
            calls.push({ kind: 'fetch', id, method: req.method, url: req.url, body });
            return new Response(JSON.stringify({ ok: true, routed: true, id }), {
              status: 200,
              headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
            });
          }
        };
      }
    }
  };
  return { env, calls };
}

test('POST /account/register 는 ACCOUNTS Durable Object 로 본문을 넘긴다', async () => {
  const { env, calls } = makeAccountsEnv();
  const payload = JSON.stringify({ nick: '선우', password: '1234', data: { money: 10 } });
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/account/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload
  }), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.id, 'do:ACCOUNTS');
  assert.equal(routed.method, 'POST');
  assert.equal(routed.url, 'https://accounts.internal/account/register');
  assert.equal(routed.body, payload);
});

test('GET /account/check 는 쿼리를 그대로 넘긴다', async () => {
  const { env, calls } = makeAccountsEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/account/check?nick=%EC%84%A0%EC%9A%B0'), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.find((c) => c.kind === 'fetch').url, 'https://accounts.internal/account/check?nick=%EC%84%A0%EC%9A%B0');
});

test('GET /admin/accounts 는 헤더를 그대로 ACCOUNTS Durable Object 로 넘긴다', async () => {
  const { env, calls } = makeAccountsEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/admin/accounts', {
    headers: { 'x-admin-key': 'k'.repeat(64) }
  }), env, ctx);
  assert.equal(res.status, 200);
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.id, 'do:ACCOUNTS');
  assert.equal(routed.method, 'GET');
  assert.equal(routed.url, 'https://accounts.internal/admin/accounts');
});

test('DELETE /admin/accounts/:nick 도 ACCOUNTS 로 넘긴다', async () => {
  const { env, calls } = makeAccountsEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/admin/accounts/%ED%85%8C%EC%8A%A4%ED%8A%B8', { method: 'DELETE' }), env, ctx);
  assert.equal(res.status, 200);
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.method, 'DELETE');
  assert.equal(routed.url, 'https://accounts.internal/admin/accounts/%ED%85%8C%EC%8A%A4%ED%8A%B8');
});

test('ACCOUNTS 바인딩이 없으면 503 accounts_unavailable', async () => {
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/account/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  }), { MAX_PLAYERS: '8' }, ctx);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'accounts_unavailable');
});

test('OPTIONS /account/save 는 204 + POST 허용', async () => {
  const { env } = makeAccountsEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/account/save', { method: 'OPTIONS' }), env, ctx);
  assert.equal(res.status, 204);
  assert.match(res.headers.get('Access-Control-Allow-Methods'), /POST/);
});

/* ---------------- /community 라우팅 (v1.5.0) ---------------- */
function makeCommunityEnv() {
  const calls = [];
  const env = {
    MAX_PLAYERS: '8',
    COMMUNITY: {
      idFromName(name) { calls.push({ kind: 'id', name }); return 'do:' + name; },
      get(id) {
        return {
          async fetch(request) {
            const req = request instanceof Request ? request : new Request(request);
            const body = req.method === 'POST' ? await req.text() : null;
            calls.push({ kind: 'fetch', id, method: req.method, url: req.url, body });
            return new Response(JSON.stringify({ ok: true, routed: true, id }), {
              status: 200,
              headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
            });
          }
        };
      }
    }
  };
  return { env, calls };
}

test('GET /community 는 COMMUNITY Durable Object 로 검색어를 넘긴다', async () => {
  const { env, calls } = makeCommunityEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/community?board=qna&limit=10'), env, ctx);
  assert.equal(res.status, 200);
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.id, 'do:COMMUNITY');
  assert.equal(routed.method, 'GET');
  assert.equal(routed.url, 'https://community.internal/community?board=qna&limit=10');
});

test('POST /community 와 댓글 경로는 본문을 그대로 넘긴다', async () => {
  const { env, calls } = makeCommunityEnv();
  const payload = JSON.stringify({ board: 'guide', title: '공략', body: '본문' });
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/community', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload
  }), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.find((c) => c.kind === 'fetch').body, payload);

  const c = await worker.fetch(new Request('https://fps.example.workers.dev/community/7/comments', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: '댓글' })
  }), env, ctx);
  assert.equal(c.status, 200);
  assert.equal(calls.filter((x) => x.kind === 'fetch')[1].url, 'https://community.internal/community/7/comments');
});

test('DELETE /community/:id 는 x-admin-key 헤더를 그대로 넘긴다', async () => {
  const { env, calls } = makeCommunityEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/community/12', {
    method: 'DELETE', headers: { 'x-admin-key': 'k'.repeat(64) }
  }), env, ctx);
  assert.equal(res.status, 200);
  const routed = calls.find((c) => c.kind === 'fetch');
  assert.equal(routed.method, 'DELETE');
  assert.equal(routed.url, 'https://community.internal/community/12');
});

test('COMMUNITY 바인딩이 없으면 503 community_unavailable', async () => {
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/community'), { MAX_PLAYERS: '8' }, ctx);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'community_unavailable');
});


/* ---------------- /practice 라우팅 (v1.8.0 빈 공터 공용 FFA) ---------------- */
function makePracticeEnv() {
  const calls = [];
  const env = {
    MAX_PLAYERS: '8',
    MAX_PRACTICE: '24',
    PRACTICE_ROOM: {
      idFromName(name) { calls.push({ kind: 'id', name }); return 'do:' + name; },
      get(id) {
        return {
          async fetch(request) {
            const req = typeof request === 'string' ? new Request(request) : request;
            calls.push({ kind: 'fetch', id, url: req.url, upgrade: req.headers.get('upgrade') });
            return new Response(JSON.stringify({ ok: true, routed: true, id }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          }
        };
      }
    }
  };
  return { env, calls };
}

test('/practice/ws 는 PRACTICE_ROOM Durable Object 로 넘긴다 (LOBBY/ GAME_ROOM 이 아니다)', async () => {
  const { env, calls } = makePracticeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/practice/ws?room=PUBLIC&nick=선우', {
    headers: { Upgrade: 'websocket' }
  }), env, ctx);
  assert.equal(res.status, 200);
  assert.deepEqual(calls.filter((c) => c.kind === 'id').map((c) => c.name), ['PRACTICE:PUBLIC']);
  const f = calls.find((c) => c.kind === 'fetch');
  assert.equal(f.id, 'do:PRACTICE:PUBLIC');
  assert.equal(f.upgrade, 'websocket');
  assert.match(f.url, /\/practice\/ws\?room=PUBLIC&nick=/);
});

test('/practice/ws 방 코드는 정리되고 기본값은 PUBLIC', async () => {
  const { env, calls } = makePracticeEnv();
  await worker.fetch(new Request('https://fps.example.workers.dev/practice/ws', { headers: { Upgrade: 'websocket' } }), env, ctx);
  await worker.fetch(new Request('https://fps.example.workers.dev/practice/ws?room=ab-12%23x', { headers: { Upgrade: 'websocket' } }), env, ctx);
  assert.deepEqual(calls.filter((c) => c.kind === 'id').map((c) => c.name), ['PRACTICE:PUBLIC', 'PRACTICE:AB12X']);
});

test('/practice/status 와 /practice/rooms/:code 는 /status 로 물어본다', async () => {
  const { env, calls } = makePracticeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/practice/status'), env, ctx);
  assert.equal(res.status, 200);
  assert.equal(calls.filter((c) => c.kind === 'id')[0].name, 'PRACTICE:PUBLIC');
  assert.match(calls.filter((c) => c.kind === 'fetch')[0].url, /\/status\?room=PUBLIC$/);

  await worker.fetch(new Request('https://fps.example.workers.dev/practice/rooms/lot7'), env, ctx);
  assert.equal(calls.filter((c) => c.kind === 'id')[1].name, 'PRACTICE:LOT7');
  assert.match(calls.filter((c) => c.kind === 'fetch')[1].url, /\/status\?room=LOT7$/);
});

test('/practice 경로에 POST 는 405, PRACTICE_ROOM 바인딩이 없으면 503', async () => {
  const { env } = makePracticeEnv();
  const post = await worker.fetch(new Request('https://fps.example.workers.dev/practice/status', { method: 'POST' }), env, ctx);
  assert.equal(post.status, 405);
  const missing = await worker.fetch(new Request('https://fps.example.workers.dev/practice/ws', { headers: { Upgrade: 'websocket' } }), { MAX_PLAYERS: '8' }, ctx);
  assert.equal(missing.status, 503);
  assert.equal((await missing.json()).error, 'practice_unavailable');
});
