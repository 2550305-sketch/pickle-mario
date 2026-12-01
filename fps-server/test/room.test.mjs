import test from 'node:test';
import assert from 'node:assert/strict';

import { installWebSocketPair, MockCtx, MockWS, fakeEnv, connect, send, close } from './helpers.mjs';

installWebSocketPair();
const { GameRoom } = await import('../src/game-room.js');

function makeRoom(env = fakeEnv) {
  const ctx = new MockCtx();
  const room = new GameRoom(ctx, env);
  room.ctx = ctx;
  return room;
}

async function join(room, opts) {
  const { res, ws } = await connect(room, opts);
  assert.equal(res.status, 101);
  return ws;
}

test('첫 접속자는 방장이 되고 welcome을 받는다', async () => {
  const room = makeRoom();
  const ws = await join(room, { code: 'AB12', nick: '선우' });

  assert.equal(ws.attachment.id, 'p1');
  assert.equal(ws.attachment.name, '선우');
  assert.equal(ws.attachment.host, true);
  assert.equal(ws.attachment.room, 'AB12');

  const welcome = ws.messages()[0];
  assert.equal(welcome.t, 'welcome');
  assert.equal(welcome.id, 'p1');
  assert.equal(welcome.code, 'AB12');
  assert.equal(welcome.role, 'host');
  assert.equal(welcome.host, 'p1');
  assert.equal(welcome.server, 'pickle-fps-server');
  assert.deepEqual(welcome.roster.map((p) => p.id), ['p1']);
});

test('방 코드는 기본 LOBBY, 이상한 문자는 걸러진다', async () => {
  const room = makeRoom();
  const a = await join(room, { code: null, nick: '가' });
  assert.equal(a.messages()[0].code, 'LOBBY');

  const room2 = makeRoom();
  const b = await join(room2, { code: 'a b#1', nick: '나' });
  assert.equal(b.messages()[0].code, 'AB1');
});

test('두 번째 접속자는 p2가 되고 모두에게 roster/join이 간다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  a.clear();

  const b = await join(room, { nick: '친구' });
  assert.equal(b.attachment.id, 'p2');
  assert.equal(b.attachment.host, false);
  assert.equal(b.attachment.team, 1);

  const joinMsg = a.last();
  assert.equal(joinMsg.t, 'join');
  assert.equal(joinMsg.id, 'p2');
  assert.deepEqual(joinMsg.roster.map((p) => [p.id, p.name]), [['p1', '선우'], ['p2', '친구']]);
  assert.equal(b.messages()[0].host, 'p1');
});

test('hello 는 닉네임을 바꾸고 welcome을 다시 준다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '익명' });
  const b = await join(room, { nick: '친구2' });
  a.clear(); b.clear();

  await send(room, b, { t: 'hello', name: '새이름' });
  const welcome = b.messages().find((m) => m.t === 'welcome');
  assert.equal(welcome.id, 'p2');
  assert.equal(welcome.roster.find((p) => p.id === 'p2').name, '새이름');

  const rosterMsg = a.messages().find((m) => m.t === 'roster');
  assert.ok(rosterMsg, '방장에게 roster가 가야 한다');
  assert.equal(rosterMsg.roster.find((p) => p.id === 'p2').name, '새이름');
});

test('ping 에 ts를 실으면 그대로 pong 으로 돌아온다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  a.clear();
  await send(room, a, { t: 'ping', ts: 12345 });
  const pong = a.last();
  assert.equal(pong.t, 'pong');
  assert.equal(pong.ts, 12345);
  assert.equal(typeof pong.serverTime, 'number');
});

test('st 는 다른 사람에게 중계되고, id는 보낸 사람으로 고정된다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  a.clear(); b.clear();

  // b가 a를 사칭하려는 시도
  await send(room, b, { t: 'st', id: 'p1', x: 1, y: 2, z: 3, yaw: 0.5, hp: 90, alive: true });
  const got = a.last();
  assert.equal(got.t, 'st');
  assert.equal(got.id, 'p2', '사칭한 id는 보낸 사람 id로 바뀐다');
  assert.equal(got.from, 'p2');
  assert.equal(got.x, 1);
  assert.deepEqual(b.messages(), [], '보낸 사람에게는 되돌려 주지 않는다');
});

test('방장은 봇 상태(id가 다른)를 대신 중계할 수 있다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();
  await send(room, a, { t: 'st', id: 'nbot1', x: 0, y: 1, z: 0, hp: 100, alive: true, bot: 1 });
  const got = b.last();
  assert.equal(got.id, 'nbot1');
  assert.equal(got.bot, 1);
});

test('st 좌표가 숫자가 아니면 그 필드를 지우고, x/z가 없으면 버린다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();

  await send(room, b, { t: 'st', x: 1, y: NaN, z: 2, hp: 5000 });
  const got = a.last();
  assert.equal('y' in got, false);
  assert.equal(got.hp, 200, 'hp는 0~200으로 자른다');

  a.clear();
  await send(room, b, { t: 'st', y: 1 });
  assert.deepEqual(a.messages(), [], 'x/z 없는 상태는 중계하지 않는다');
});

test('sh 는 발사 위치/방향과 함께 중계된다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();
  await send(room, b, { t: 'sh', id: 'p2', x: 0, y: 1.6, z: 0, dx: 0, dy: 0, dz: -1, w: 'smg' });
  const got = a.last();
  assert.equal(got.t, 'sh');
  assert.equal(got.id, 'p2');
  assert.equal(got.w, 'smg');
});

test('hit 은 by/byName 을 서버가 다시 찍는다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  a.clear();
  await send(room, b, { t: 'hit', target: 'p1', dmg: 9999, head: true, by: 'p1', byName: '선우' });
  const got = a.last();
  assert.equal(got.target, 'p1');
  assert.equal(got.dmg, 500, '데미지는 0~500으로 자른다');
  assert.equal(got.head, true);
  assert.equal(got.by, 'p2');
  assert.equal(got.byName, '친구');
});

test('hit 에 target 이 없으면 오류', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  a.clear();
  await send(room, a, { t: 'hit', dmg: 10 });
  assert.equal(a.last().t, 'error');
  assert.equal(a.last().code, 'bad_message');
});

test('dead / rs 도 id가 보낸 사람으로 고정된다(일반 참가자)', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  a.clear();
  await send(room, b, { t: 'dead', id: 'p1', byId: 'p2', byName: '친구', deaths: 1 });
  const dead = a.last();
  assert.equal(dead.id, 'p2');
  assert.equal(dead.name, '친구');

  a.clear();
  await send(room, b, { t: 'rs', id: 'p1', x: 4, z: -2 });
  assert.equal(a.last().id, 'p2');
  assert.equal(a.last().x, 4);
});

test('chat 은 서버가 찍은 이름으로 모두에게 간다(80자 자름)', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  a.clear(); b.clear();

  const long = 'ㄱ'.repeat(120);
  await send(room, b, { t: 'chat', id: 'p1', name: '선우', text: long });
  const gotA = a.last();
  assert.equal(gotA.t, 'chat');
  assert.equal(gotA.id, 'p2');
  assert.equal(gotA.name, '친구');
  assert.equal(Array.from(gotA.text).length, 80);
  assert.equal(b.last().t, 'chat', '보낸 사람에게도 에코');

  b.clear();
  await send(room, b, { t: 'chat', text: '   ' });
  assert.equal(b.last().code, 'empty_text');
});

test('emote 도 chat 과 같은 규칙', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  a.clear();
  await send(room, b, { t: 'emote', text: 'wave' });
  assert.equal(a.last().t, 'emote');
  assert.equal(a.last().name, '친구');
});

test('대기장 lb / lbcd / lbgo 도 이름과 id를 서버가 찍는다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  a.clear();
  b.clear();

  await send(room, b, { t: 'lb', id: 'p1', name: '선우', x: 1, y: 0, z: 2, yaw: 0.3, face: 0.1, w: 'ak47', m: 1, j: 0, r: 'main' });
  const lb = a.last();
  assert.equal(lb.id, 'p2');
  assert.equal(lb.name, '친구');
  assert.equal(lb.w, 'ak47');
  assert.equal(lb.m, 1);

  await send(room, b, { t: 'lbcd', map: 'neon', k: 0.4, name: '선우' });
  const cd = a.last();
  assert.equal(cd.map, 'neon');
  assert.equal(cd.k, 0.4);
  assert.equal(cd.name, '친구');

  await send(room, b, { t: 'lbgo', map: 'neon', name: '선우' });
  const go = a.last();
  assert.equal(go.map, 'neon');
  assert.equal(go.name, '친구');
});

test('start 는 방장만 보낼 수 있고, 로스터/맵을 정리해 모두에게 간다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  b.clear();

  await send(room, b, { t: 'start', opt: '1v1', map: 'neon', roster: [{ id: 'p2', name: '친구', team: 1 }] });
  assert.equal(b.last().code, 'not_host');

  const roster = [
    { id: 'p1', name: '선우', team: 0 },
    { id: 'p2', name: '친구', team: 1 },
    { id: 'nbot1', name: '봇1', team: 1, bot: true }
  ];
  await send(room, a, { t: 'start', opt: '2v2', map: 'neon', roster, online: true });
  const started = b.last();
  assert.equal(started.t, 'start');
  assert.equal(started.opt, '2v2');
  assert.equal(started.map, 'neon');
  assert.equal(started.by, 'p1');
  assert.equal(started.roster.length, 3);
  assert.equal(started.roster[2].bot, true);
});

test('start 뒤에 들어온 사람의 welcome 에 최근 맵/모드가 실린다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  await join(room, { nick: '친구' });
  await send(room, a, { t: 'start', opt: '2v2', map: 'neon', roster: [{ id: 'p1', name: '선우', team: 0 }] });

  const c = await join(room, { nick: '늦은친구' });
  const welcome = c.messages()[0];
  assert.equal(welcome.map, 'neon');
  assert.equal(welcome.opt, '2v2');
});

test('map 은 방장만 바꿀 수 있다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();
  await send(room, b, { t: 'map', map: 'neon' });
  assert.equal(b.last().code, 'not_host');

  b.clear();
  await send(room, a, { t: 'map', map: 'neon' });
  assert.equal(b.last().t, 'map');
  assert.equal(b.last().map, 'neon');
});

test('end 는 누구나 보낼 수 있고 by 가 붙는다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  a.clear();
  await send(room, b, { t: 'end', winnerId: 'p2' });
  assert.equal(a.last().t, 'end');
  assert.equal(a.last().winnerId, 'p2');
  assert.equal(a.last().by, 'p2');
});

test('알 수 없는 타입 / 깨진 JSON / 서버 전용 타입은 오류로 돌아온다', async () => {
  const room = makeRoom();
  const a = await join(room, {});

  a.clear();
  await send(room, a, { t: 'nope' });
  assert.equal(a.last().code, 'unknown_type');

  a.clear();
  await room.webSocketMessage(a, '{not json');
  assert.equal(a.last().code, 'bad_json');

  a.clear();
  await send(room, a, { t: 'roster', roster: [{ id: 'x', name: '해커' }] });
  assert.equal(a.last().code, 'server_type');

  a.clear();
  await send(room, a, { nope: 1 });
  assert.equal(a.last().code, 'missing_type');

  a.clear();
  await room.webSocketMessage(a, '[1,2,3]');
  assert.equal(a.last().code, 'bad_message');
});

test('너무 큰 메시지는 거절한다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  a.clear();
  await room.webSocketMessage(a, JSON.stringify({ t: 'chat', text: 'x'.repeat(9000) }));
  assert.equal(a.last().code, 'too_large');
});

test('ArrayBuffer 로 온 메시지도 처리한다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  a.clear();
  const buf = new TextEncoder().encode(JSON.stringify({ t: 'ping', ts: 7 })).buffer;
  await room.webSocketMessage(a, buf);
  assert.equal(a.last().t, 'pong');
  assert.equal(a.last().ts, 7);
});

test('나가면 남은 사람에게 leave + 새 방장이 간다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  const b = await join(room, { nick: '친구' });
  const c = await join(room, { nick: '셋째' });
  b.clear(); c.clear();

  close(room, a, 1006, 'gone');

  const leaveB = b.messages().find((m) => m.t === 'leave');
  assert.ok(leaveB, 'leave 가 가야 한다');
  assert.equal(leaveB.id, 'p1');
  assert.equal(leaveB.players, 2);
  assert.equal(leaveB.hostId, 'p2');
  assert.deepEqual(leaveB.roster.map((p) => [p.id, p.host]), [['p2', true], ['p3', false]]);

  const hostMsg = b.messages().find((m) => m.t === 'host');
  assert.ok(hostMsg, 'host 승격 알림');
  assert.equal(hostMsg.hostId, 'p2');

  // 승격된 p2 는 이제 start 를 보낼 수 있다
  c.clear();
  await send(room, b, { t: 'start', opt: '1v1', map: 'neon', roster: [{ id: 'p2', name: '친구', team: 0 }] });
  assert.equal(c.last().t, 'start');
});

test('소켓 목록 순서가 뒤바뀌어도 로스터는 들어온 순서(p1,p2,p3)다', async () => {
  const room = makeRoom();
  await join(room, { nick: 'A' });
  await join(room, { nick: 'B' });
  await join(room, { nick: 'C' });
  room.ctx.sockets.reverse();
  assert.deepEqual(room.roster().map((p) => p.name), ['A', 'B', 'C']);
  assert.deepEqual(room.roster().map((p) => p.id), ['p1', 'p2', 'p3']);
});

test('방장이 나가면 목록 순서와 무관하게 가장 먼저 들어온 사람이 방장이 된다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: 'A' });
  const b = await join(room, { nick: 'B' });
  const c = await join(room, { nick: 'C' });
  room.ctx.sockets.reverse();
  b.clear(); c.clear();
  close(room, a);
  const leave = b.messages().find((m) => m.t === 'leave');
  assert.equal(leave.hostId, 'p2');
  assert.deepEqual(room.roster().map((p) => [p.id, p.host]), [['p2', true], ['p3', false]]);
});

test('나가기는 중복 호출돼도 한 번만 알린다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();
  close(room, a);
  close(room, a);
  const leaves = b.messages().filter((m) => m.t === 'leave');
  assert.equal(leaves.length, 1);
});

test('leave 메시지를 보내면 bye 를 받고 소켓이 닫힌다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  b.clear();
  await send(room, a, { t: 'leave', reason: 'bye' });
  assert.equal(a.last().t, 'bye');
  assert.equal(a.closed.code, 1000);
  assert.equal(b.messages().filter((m) => m.t === 'leave').length, 1);
});

test('마지막 사람이 나가면 방장 자리는 비워진다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  close(room, a);
  assert.equal(room.players().length, 0);
  assert.equal(room.hostId(), null);
});

test('ready 는 로스터에 반영된다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  a.clear();
  await send(room, b, { t: 'ready', ready: true });
  const msg = a.last();
  assert.equal(msg.t, 'ready');
  assert.equal(msg.ready, true);
  assert.equal(msg.roster.find((p) => p.id === 'p2').ready, true);
});

test('요율 제한을 넘기면 1008로 닫는다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  let lastCode = null;
  for (let i = 0; i < 401; i++) {
    await send(room, a, { t: 'ping', ts: i });
    const m = a.messages().filter((x) => x.t === 'error');
    if (m.length) lastCode = m[m.length - 1].code;
  }
  assert.equal(lastCode, 'rate_limited');
  assert.equal(a.closed.code, 1008);
});

test('정원을 넘으면 503 room_full', async () => {
  const room = makeRoom({ MAX_PLAYERS: '2' });
  await join(room, { nick: '1' });
  await join(room, { nick: '2' });
  const url = new URL('https://pickle-fps-server.test/ws?room=LOBBY&nick=3');
  const res = await room.fetch(new Request(url, { headers: { Upgrade: 'websocket' } }));
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error, 'room_full');
  assert.equal(body.max, 2);
});

test('업그레이드 헤더가 없으면 426', async () => {
  const room = makeRoom();
  const res = await room.fetch(new Request('https://pickle-fps-server.test/ws?room=LOBBY'));
  assert.equal(res.status, 426);
  assert.equal((await res.json()).error, 'expected_websocket');
});

test('/status 는 방 상태를 JSON 으로 준다', async () => {
  const room = makeRoom();
  await join(room, { code: 'K7M2Q', nick: '선우' });
  await join(room, { code: 'K7M2Q', nick: '친구' });
  const res = await room.fetch(new Request('https://pickle-fps-server.test/status?room=K7M2Q'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.room, 'K7M2Q');
  assert.equal(body.count, 2);
  assert.equal(body.host, 'p1');
  assert.deepEqual(body.players.map((p) => p.name), ['선우', '친구']);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('없는 경로는 404', async () => {
  const room = makeRoom();
  const res = await room.fetch(new Request('https://pickle-fps-server.test/nope'));
  assert.equal(res.status, 404);
});

test('닉네임은 12글자로 자르고 제어문자/꺾쇠를 지운다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '<b>아주아주긴닉네임입니다요</b>' });
  assert.equal(a.attachment.name, 'b아주아주긴닉네임입니다');
  assert.equal(Array.from(a.attachment.name).length, 12);
});

test('이모지 닉네임도 12글자 단위로 자른다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '🎮'.repeat(20) });
  assert.equal(Array.from(a.attachment.name).length, 12);
});

test('새 소켓은 빈 자리 번호를 이어 받는다', async () => {
  const room = makeRoom();
  const a = await join(room, {});
  const b = await join(room, {});
  assert.equal(b.attachment.id, 'p2');
  close(room, b);
  const c = await join(room, {});
  assert.equal(c.attachment.id, 'p2', '남은 사람이 없으므로 p2를 다시 쓸 수 있다');
  assert.equal(c.attachment.host, false);
  assert.equal(a.attachment.id, 'p1');
});

test('자동 핑퐁(auto response)이 등록된다', () => {
  const room = makeRoom();
  assert.ok(room.ctx.autoResponse, 'setWebSocketAutoResponse 가 호출돼야 한다');
});

test('서버가 만든 소켓 attachment 는 hibernation 뒤에도 그대로 읽힌다', async () => {
  const room = makeRoom();
  const a = await join(room, { nick: '선우' });
  // 새 인스턴스(잠들었다 깬 상황)로 갈아 끼워도 소켓의 attachment 로 로스터가 복원된다.
  const ctx = room.ctx;
  const woken = new GameRoom(ctx, fakeEnv);
  woken.ctx = ctx;
  const roster = woken.roster();
  assert.equal(roster.length, 1);
  assert.equal(roster[0].id, a.attachment.id);
  assert.equal(roster[0].host, true);
});
