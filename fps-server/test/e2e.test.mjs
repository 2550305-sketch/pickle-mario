// 실제 로컬 workerd(wrangler dev)에 붙어서 확인하는 통합 테스트.
//
//   npx wrangler dev --port 8787 &
//   BASE_URL=http://127.0.0.1:8787 node --test test/e2e.test.mjs
//
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');

function open(path) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_BASE + path);
    const inbox = [];
    const waiters = [];
    ws.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(String(data)); } catch (_) { msg = { raw: String(data) }; }
      inbox.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].match(msg)) {
          const w = waiters.splice(i, 1)[0];
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });
    ws.on('open', () => resolve({
      ws,
      inbox,
      send(obj) { ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); },
      next(match, ms = 3000) {
        const found = inbox.find(match);
        if (found) return Promise.resolve(found);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('timeout waiting for message')), ms);
          waiters.push({ match, resolve: res, timer });
        });
      },
      waitFor(match, ms = 3000) { return this.next(match, ms); },
      close() { try { ws.close(); } catch (_) {} }
    }));
    ws.on('error', reject);
  });
}

const isT = (t) => (m) => m && m.t === t;

test('health 가 살아 있다', async () => {
  const res = await fetch(BASE + '/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'pickle-fps-server');
});

test('두 명이 방에 들어와 로스터가 맞고, 상태/사격/피격/채팅이 중계된다', async () => {
  const room = 'E2E' + Math.floor(Math.random() * 9000 + 1000);

  const a = await open(`/ws?room=${room}&nick=선우`);
  const welcomeA = await a.next(isT('welcome'));
  assert.equal(welcomeA.id, 'p1');
  assert.equal(welcomeA.code, room);
  assert.equal(welcomeA.role, 'host');
  assert.equal(welcomeA.server, 'pickle-fps-server');

  const b = await open(`/ws?room=${room}&nick=친구`);
  const welcomeB = await b.next(isT('welcome'));
  assert.equal(welcomeB.id, 'p2');
  assert.equal(welcomeB.host, 'p1');
  assert.equal(welcomeB.role, 'guest');

  const joinAtA = await a.next(isT('join'));
  assert.equal(joinAtA.id, 'p2');
  assert.equal(joinAtA.roster.length, 2);

  // 상태 중계
  b.send({ t: 'st', id: 'p1', x: 1.5, y: 0, z: -2, yaw: 0.4, hp: 90, alive: true });
  const st = await a.next(isT('st'));
  assert.equal(st.id, 'p2', '사칭은 보낸 사람 id로 바뀐다');
  assert.equal(st.x, 1.5);

  // 사격
  b.send({ t: 'sh', x: 1, y: 1.6, z: -2, dx: 0, dy: 0, dz: 1, w: 'smg' });
  const sh = await a.next(isT('sh'));
  assert.equal(sh.id, 'p2');

  // 피격
  b.send({ t: 'hit', target: 'p1', dmg: 34, head: false, by: 'p1', byName: '선우' });
  const hit = await a.next(isT('hit'));
  assert.equal(hit.by, 'p2');
  assert.equal(hit.byName, '친구');
  assert.equal(hit.dmg, 34);

  // 채팅은 보낸 사람에게도 에코
  b.send({ t: 'chat', text: '안녕', name: '선우' });
  const chatA = await a.next(isT('chat'));
  const chatB = await b.next(isT('chat'));
  assert.equal(chatA.name, '친구');
  assert.equal(chatB.text, '안녕');

  // 자동 핑퐁(DO를 깨우지 않는 응답)
  a.send('{"t":"ping"}');
  const auto = await a.next((m) => m && m.t === 'pong');
  assert.ok(auto, 'auto pong');
  assert.equal('serverTime' in auto, false, 'DO를 깨우지 않는 자동 응답이어야 한다');

  // 시각을 실은 핑 → 서버가 처리
  a.inbox.length = 0;
  a.send({ t: 'ping', ts: 999 });
  const pong = await a.next((m) => m && m.t === 'pong' && m.ts === 999);
  assert.equal(pong.ts, 999);
  assert.equal(typeof pong.serverTime, 'number');

  // 방 상태
  const info = await (await fetch(`${BASE}/rooms/${room}`)).json();
  assert.equal(info.room, room);
  assert.equal(info.count, 2);

  // 방장이 아니면 시작 불가
  b.send({ t: 'start', opt: '1v1', map: 'neon', roster: [{ id: 'p2', name: '친구', team: 0 }] });
  const err = await b.next((m) => m && m.t === 'error');
  assert.equal(err.code, 'not_host');

  // 방장 시작 → 모두에게
  a.send({ t: 'start', opt: '1v1', map: 'neon', roster: [{ id: 'p1', name: '선우', team: 0 }, { id: 'p2', name: '친구', team: 1 }] });
  const start = await b.next(isT('start'));
  assert.equal(start.map, 'neon');
  assert.equal(start.roster.length, 2);

  // 나가면 남은 사람에게 leave 가 온다
  b.close();
  const leave = await a.next(isT('leave'));
  assert.equal(leave.id, 'p2');
  assert.equal(leave.players, 1);

  a.close();
});

test('방장이 나가면 남은 사람이 방장이 된다', async () => {
  const room = 'E2E' + Math.floor(Math.random() * 9000 + 1000);
  const a = await open(`/ws?room=${room}&nick=선우`);
  await a.next(isT('welcome'));
  const b = await open(`/ws?room=${room}&nick=친구`);
  await b.next(isT('welcome'));
  await a.next(isT('join'));

  a.close();
  const host = await b.next(isT('host'));
  assert.equal(host.hostId, 'p2');
  assert.equal(host.roster[0].host, true);

  // 새 방장은 시작할 수 있다
  b.send({ t: 'start', opt: '1v1', map: 'neon', roster: [{ id: 'p2', name: '친구', team: 0 }] });
  // 자기 자신에게는 중계되지 않으므로, 오류가 오지 않는 것으로 확인
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(b.inbox.some((m) => m.t === 'error' && m.code === 'not_host'), false);
  b.close();
});

test('깨진 JSON 은 오류로 돌아온다', async () => {
  const room = 'E2E' + Math.floor(Math.random() * 9000 + 1000);
  const a = await open(`/ws?room=${room}&nick=선우`);
  await a.next(isT('welcome'));
  a.send('{bad');
  const err = await a.next((m) => m && m.t === 'error');
  assert.equal(err.code, 'bad_json');
  a.close();
});

test('다른 방은 서로 보이지 않는다', async () => {
  const r1 = 'E2E' + Math.floor(Math.random() * 9000 + 1000);
  const r2 = 'E2E' + Math.floor(Math.random() * 9000 + 1000);
  const a = await open(`/ws?room=${r1}&nick=A`);
  const b = await open(`/ws?room=${r2}&nick=B`);
  await a.next(isT('welcome'));
  const welcomeB = await b.next(isT('welcome'));
  assert.equal(welcomeB.roster.length, 1);
  b.send({ t: 'chat', text: '너만 보여' });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(a.inbox.some((m) => m.t === 'chat'), false);
  a.close(); b.close();
});
