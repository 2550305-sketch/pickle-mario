// PracticeRoom(빈 공터 공용 FFA 전용 Durable Object) 단위 테스트.
import test from 'node:test';
import assert from 'node:assert/strict';

import { PracticeRoom, PRACTICE_ROOM, PRACTICE_MIN_LEVEL } from '../src/practice-room.js';
import { MockCtx, MockWS, installWebSocketPair } from './helpers.mjs';

installWebSocketPair();

function makeRoom(env = { MAX_PRACTICE: '24' }) {
  const ctx = new MockCtx();
  const room = new PracticeRoom(ctx, env);
  return { room, ctx };
}

async function connect(room, { code = 'PUBLIC', nick = '선우', level = 15 } = {}) {
  const url = new URL('https://pickle-fps-server.test/practice/ws');
  if (code !== null) url.searchParams.set('room', code);
  if (nick !== null) url.searchParams.set('nick', nick);
  if (level !== null) url.searchParams.set('level', String(level));
  const request = new Request(url, { headers: { Upgrade: 'websocket' } });
  const res = await room.fetch(request);
  const ws = room.ctx.sockets[room.ctx.sockets.length - 1];
  return { res, ws };
}

async function send(room, ws, obj) {
  await room.webSocketMessage(ws, JSON.stringify(obj));
}

function close(room, ws, code = 1000, reason = '') {
  room.webSocketClose(ws, code, reason, true);
}

test('첫 접속자는 welcome(p1) 를 받고 기본 로스터가 1명이다', async () => {
  const { room } = makeRoom();
  const { res, ws } = await connect(room, { nick: '선우' });
  assert.equal(res.status, 101);
  const w = ws.last();
  assert.equal(w.t, 'welcome');
  assert.equal(w.id, 'p1');
  assert.equal(w.code, 'PUBLIC');
  assert.equal(w.server, 'pickle-fps-server');
  assert.equal(w.version, '1.8.0');
  assert.equal(w.max, 24);
  assert.deepEqual(w.roster, [{ id: 'p1', name: '선우', kills: 0, deaths: 0, alive: true }]);
});

test('두 번째 접속자 — join 이 기존 접속자에게 가고 로스터가 2명이 된다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  a.ws.clear();
  const b = await connect(room, { nick: '친구' });
  const wb = b.ws.last();
  assert.equal(wb.t, 'welcome');
  assert.equal(wb.id, 'p2');
  assert.equal(wb.roster.length, 2);
  const ja = a.ws.last();
  assert.equal(ja.t, 'join');
  assert.equal(ja.id, 'p2');
  assert.equal(ja.name, '친구');
  assert.equal(ja.roster.length, 2);
});

test('hello 로 닉네임을 바꾸면 roster 가 갱신된다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  a.ws.clear(); b.ws.clear();
  await send(room, b.ws, { t: 'hello', name: '바뀐이름' });
  const wb = b.ws.last();
  assert.equal(wb.t, 'welcome');
  assert.equal(wb.roster.find((p) => p.id === 'p2').name, '바뀐이름');
  const ra = a.ws.last();
  assert.equal(ra.t, 'roster');
  assert.equal(ra.roster.find((p) => p.id === 'p2').name, '바뀐이름');
});

test('st 상태 중계: 보낸 사람을 뺀 나머지에게 id 를 서버가 찍어 보낸다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  a.ws.clear(); b.ws.clear();
  await send(room, a.ws, { t: 'st', id: 'p2', x: 1, y: 0, z: -2, yaw: 0.5, pitch: 0.1, hp: 100, alive: true, w: 'ar', m: 1, j: 0 });
  assert.equal(a.ws.messages().length, 0, '보낸 사람에게는 되돌아오지 않는다');
  const got = b.ws.last();
  assert.equal(got.t, 'st');
  assert.equal(got.id, 'p1', '다른 사람 id 를 사칭할 수 없다');
  assert.equal(got.name, '선우');
  assert.equal(got.lvl, 15, '접속 시 받은 레벨이 st 에 실린다 (이름표 LV 표시용)');
  assert.equal(got.x, 1); assert.equal(got.z, -2);
  assert.equal(got.w, 'ar');
});

test('st 상태 중계: 숫자가 아닌 값은 지우고 hp 는 999 로 자르고, x/z 가 없으면 거절한다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  b.ws.clear();
  await send(room, a.ws, { t: 'st', x: 2, z: 3, yaw: 'NaN!', pitch: null, hp: 99999 });
  const got = b.ws.last();
  assert.equal(got.t, 'st');
  assert.equal(got.yaw, undefined);
  assert.equal(got.pitch, undefined);
  assert.equal(got.hp, 999);
  await send(room, a.ws, { t: 'st', x: 'bad', z: 3 });
  assert.equal(a.ws.last().t, 'error');
  assert.equal(a.ws.last().code, 'bad_message');
});

test('sh 사격 중계: id 가 찍혀 나머지에게 가고 방향이 없으면 거절한다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  b.ws.clear();
  await send(room, a.ws, { t: 'sh', x: 0, y: 1.5, z: 5, dx: 0, dy: 0, dz: -1, w: 'ar' });
  const got = b.ws.last();
  assert.equal(got.t, 'sh');
  assert.equal(got.id, 'p1');
  assert.equal(got.dz, -1);
  await send(room, a.ws, { t: 'sh', x: 0, z: 5 });
  assert.equal(a.ws.last().code, 'bad_message');
});

test('hit 중계: 대상·데미지를 자르고 by 를 보낸 사람으로 고정한다, 자기 자신은 거절', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  b.ws.clear();
  await send(room, a.ws, { t: 'hit', target: 'p2', by: 'p2', dmg: 9999, head: true });
  const got = b.ws.last();
  assert.equal(got.t, 'hit');
  assert.equal(got.by, 'p1');
  assert.equal(got.byName, '선우');
  assert.equal(got.target, 'p2');
  assert.equal(got.dmg, 500);
  assert.equal(got.head, true);
  await send(room, a.ws, { t: 'hit', target: 'p1', dmg: 10 });
  assert.equal(a.ws.last().code, 'bad_target');
});

test('dead: 본인 사망을 세고 킬러 킬을 올려 로스터로 알린다 (저장 없음)', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  a.ws.clear(); b.ws.clear();
  await send(room, b.ws, { t: 'dead', byId: 'p1', byName: '선우' });
  const da = a.ws.last();
  assert.equal(da.t, 'dead');
  assert.equal(da.id, 'p2');
  assert.equal(da.byId, 'p1');
  assert.equal(da.byName, '선우');
  assert.equal(da.deaths, 1);
  assert.equal(da.kills, 1);
  const p2 = da.roster.find((p) => p.id === 'p2');
  const p1 = da.roster.find((p) => p.id === 'p1');
  assert.equal(p2.deaths, 1); assert.equal(p2.alive, false);
  assert.equal(p1.kills, 1);
  const db = b.ws.last();
  assert.equal(db.t, 'dead');
  assert.equal(db.id, 'p2');

  // 중복 사망 보고는 무시
  b.ws.clear();
  await send(room, b.ws, { t: 'dead', byId: 'p1' });
  assert.equal(b.ws.messages().length, 0);
});

test('rs 리스폰: 살아 있는 상태로 돌아오고 다른 사람에게 rs 와 로스터가 간다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  await send(room, b.ws, { t: 'dead', byId: 'p1' });
  a.ws.clear(); b.ws.clear();
  await send(room, b.ws, { t: 'rs', x: 12, z: -8 });
  const got = a.ws.last();
  assert.equal(got.t, 'rs');
  assert.equal(got.id, 'p2');
  assert.equal(got.x, 12); assert.equal(got.z, -8);
  assert.equal(got.roster.find((p) => p.id === 'p2').alive, true);
  assert.equal(got.roster.find((p) => p.id === 'p2').deaths, 1);
  await send(room, b.ws, { t: 'rs', x: 'no', z: 0 });
  assert.equal(b.ws.last().code, 'bad_message');
});

test('소켓이 닫히면 leave 가 나고 로스터에서 빠진다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  a.ws.clear();
  close(room, b.ws, 1006, 'gone');
  const left = a.ws.last();
  assert.equal(left.t, 'leave');
  assert.equal(left.id, 'p2');
  assert.deepEqual(left.roster.map((p) => p.id), ['p1']);
  // 닫힌 소켓에 또 close 이벤트가 와도 한 번만 알린다
  a.ws.clear();
  room.webSocketClose(b.ws, 1006, 'gone', false);
  assert.equal(a.ws.messages().length, 0);
});

test('leave 메시지를 보내면 bye 를 받고 소켓이 닫힌다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  await send(room, a.ws, { t: 'leave' });
  assert.equal(a.ws.messages().some((m) => m.t === 'bye'), true);
  assert.equal(a.ws.open, false);
});

test('ping 에 pong 으로 답한다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  a.ws.clear();
  await send(room, a.ws, { t: 'ping', ts: 123 });
  const pong = a.ws.last();
  assert.equal(pong.t, 'pong');
  assert.equal(pong.ts, 123);
  assert.equal(typeof pong.serverTime, 'number');
});

test('모르는 타입·서버 전용 타입·잘못된 JSON 은 error 로 답한다', async () => {
  const { room } = makeRoom();
  const a = await connect(room, { nick: '선우' });
  await send(room, a.ws, { t: 'start' });
  assert.equal(a.ws.last().code, 'unknown_type');
  await send(room, a.ws, { t: 'welcome' });
  assert.equal(a.ws.last().code, 'server_type');
  await room.webSocketMessage(a.ws, '{not json');
  assert.equal(a.ws.last().code, 'bad_json');
});

test('정원(MAX_PRACTICE)이 차면 room_full 로 거절한다', async () => {
  const { room } = makeRoom({ MAX_PRACTICE: '2' });
  await connect(room, { nick: 'a' });
  await connect(room, { nick: 'b' });
  const c = await connect(room, { nick: 'c' });
  assert.equal(c.res.status, 503);
  const body = await c.res.json();
  assert.equal(body.error, 'room_full');
  assert.equal(body.max, 2);
});

test('status 는 접속자·세션 킬/데스를 로스터로 준다 (저장 없음)', async () => {
  const { room } = makeRoom();
  await connect(room, { nick: '선우' });
  const b = await connect(room, { nick: '친구' });
  await send(room, b.ws, { t: 'dead', byId: 'p1' });
  const res = await room.fetch(new Request('https://practice.internal/status?room=PUBLIC'));
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.kind, 'practice');
  assert.equal(body.room, 'PUBLIC');
  assert.equal(body.count, 2);
  assert.equal(body.players.find((p) => p.id === 'p2').deaths, 1);
  assert.equal(body.players.find((p) => p.id === 'p1').kills, 1);
});

test('웹소켓 업그레이드가 아니면 426, 없는 경로는 404', async () => {
  const { room } = makeRoom();
  const r = await room.fetch(new Request('https://practice.internal/ws'));
  assert.equal(r.status, 426);
  const n = await room.fetch(new Request('https://practice.internal/nope'));
  assert.equal(n.status, 404);
});

test('PRACTICE_ROOM 기본 방 이름은 PUBLIC 이다', () => {
  assert.equal(PRACTICE_ROOM, 'PUBLIC');
});


/* ---------------- v1.8.0 레벨 제한 (Lv.15+, 어드민 예외) ---------------- */
test('level 이 없거나 15 미만이면 업그레이드 전에 403 level_locked', async () => {
  const { room } = makeRoom();
  const missing = await connect(room, { nick: '선우', level: null });
  assert.equal(missing.res.status, 403);
  const mb = await missing.res.json();
  assert.equal(mb.error, 'level_locked');
  assert.equal(mb.minLevel, 15);
  assert.equal(mb.level, 0);

  const low = await connect(room, { nick: '선우', level: 14 });
  assert.equal(low.res.status, 403);
  assert.equal((await low.res.json()).level, 14);
  assert.equal(room.ctx.sockets.length, 0, '거절된 연결은 소켓을 만들지 않는다');
});

test('level 15 이상이면 입장하고, 어드민 계정은 레벨과 무관하게 통과한다', async () => {
  const { room } = makeRoom();
  const ok = await connect(room, { nick: '선우', level: 15 });
  assert.equal(ok.res.status, 101);
  assert.equal(ok.ws.last().t, 'welcome');

  const admin = await connect(room, { nick: '우선김부터먹어', level: 1 });
  assert.equal(admin.res.status, 101);
  assert.equal(admin.ws.last().id, 'p2');
  const r = await room.fetch(new Request('https://practice.internal/status?room=PUBLIC'));
  const body = await r.json();
  assert.equal(body.minLevel, 15);
  assert.equal(body.count, 2);
});

test('PRACTICE_MIN_LEVEL 환경 변수로 최소 레벨을 바꿀 수 있다', async () => {
  const { room } = makeRoom({ MAX_PRACTICE: '24', PRACTICE_MIN_LEVEL: '20' });
  const r = await connect(room, { nick: '선우', level: 19 });
  assert.equal(r.res.status, 403);
  const ok = await connect(room, { nick: '선우', level: 20 });
  assert.equal(ok.res.status, 101);
  assert.equal(PRACTICE_MIN_LEVEL, 15);
});
