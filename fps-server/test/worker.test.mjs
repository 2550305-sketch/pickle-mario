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
  assert.equal(body.version, '1.0.0');
  assert.equal(typeof body.time, 'string');
  assert.equal(body.endpoints.ws, '/ws?room=CODE&nick=NAME');
});

test('OPTIONS 는 204 + CORS 로 끝난다', async () => {
  const { env } = makeEnv();
  const res = await worker.fetch(new Request('https://fps.example.workers.dev/health', { method: 'OPTIONS' }), env, ctx);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), 'GET, HEAD, OPTIONS');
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
