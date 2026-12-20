// MatchMaker 단위 테스트 — 온라인 매치 대기열: 1/4→2/4→3/4→4/4 인원 브로드캐스트,
// 4명이 차면 즉시 매칭, 아니면 타이머(alarm)로 매칭, matched 후 방 코드/스테이지/인원 전달, 이탈/오류 처리.
import test from 'node:test';
import assert from 'node:assert/strict';

import { MatchMaker } from '../src/matchmaker.js';
import { MAX_PLAYERS, MATCHMAKER_NAME } from '../src/protocol.js';
import { MockCtx, makeMatchEnv, connect, send, close, byType, lastOf } from './helpers.mjs';

function makeMM(envOverrides = {}) {
  const ctx = new MockCtx();
  const { env, setups, roomBinding } = makeMatchEnv(envOverrides);
  const mm = new MatchMaker(ctx, env);
  return { mm, ctx, env, setups, roomBinding };
}

async function connectQueue(mm, { mode = 'coop', nick = '선우' } = {}) {
  const { res, ws } = await connect(mm, { match: 'quick', mode, nick });
  return { res, ws, welcome: ws ? ws.messages().find((m) => m.t === 'welcome') : null };
}

async function queueStatus(mm, mode = 'coop') {
  const res = await mm.fetch(new Request(`https://match.internal/status?mode=${mode}`));
  return { status: res.status, body: await res.json() };
}

/** 접속 시각을 과거로 옮겨 대기 만료(alarm)를 바로 일으킵니다. */
function agePlayer(ws, ms) {
  const info = ws.deserializeAttachment();
  ws.serializeAttachment({ ...info, joinedAt: Date.now() - ms });
}

test('대기열 입장: welcome + queue(1/4) 브로드캐스트, HTTP 상태도 1/4', async () => {
  const { mm } = makeMM();
  const a = await connectQueue(mm, { mode: 'coop', nick: '선우' });
  assert.equal(a.res.status, 101);
  assert.equal(a.welcome.context, 'queue');
  assert.equal(a.welcome.id, 'q1');
  assert.equal(a.welcome.name, '선우');
  assert.equal(a.welcome.mode, 'coop');
  assert.equal(a.welcome.count, 1);
  assert.equal(a.welcome.maxPlayers, MAX_PLAYERS);
  assert.equal(a.welcome.label, '1/4');
  assert.equal(a.welcome.need, 3);

  const q = lastOf(a.ws, 'queue');
  assert.ok(q, 'queue 브로드캐스트');
  assert.equal(q.count, 1);
  assert.equal(q.maxPlayers, 4);
  assert.equal(q.label, '1/4');
  assert.equal(q.need, 3);
  assert.equal(q.you, 'q1');
  assert.equal(q.players.length, 1);
  assert.equal(q.players[0].name, '선우');
  assert.equal(typeof q.fillAt, 'number');
  assert.ok(q.fillAt > Date.now());
  assert.ok(mm.ctx.storage.alarmAt, '대기 만료 알람이 걸린다');

  const st = await queueStatus(mm, 'coop');
  assert.equal(st.status, 200);
  assert.equal(st.body.ok, true);
  assert.equal(st.body.mode, 'coop');
  assert.equal(st.body.count, 1);
  assert.equal(st.body.maxPlayers, 4);
  assert.equal(st.body.label, '1/4');
  assert.equal(st.body.need, 3);
});

test('2~3명 입장: 모두에게 1/4 → 2/4 → 3/4 로 갱신된다 (본인 포함 인원)', async () => {
  const { mm } = makeMM();
  const a = await connectQueue(mm, { mode: 'coop', nick: '선우' });
  a.ws.clear();

  const b = await connectQueue(mm, { mode: 'coop', nick: '친구' });
  const qa = lastOf(a.ws, 'queue');
  const qb = lastOf(b.ws, 'queue');
  assert.equal(qa.count, 2);
  assert.equal(qa.maxPlayers, 4);
  assert.equal(qa.label, '2/4');
  assert.equal(qa.need, 2);
  assert.equal(qa.you, 'q1');
  assert.equal(qb.count, 2);
  assert.equal(qb.label, '2/4');
  assert.equal(qb.you, 'q2');
  assert.deepEqual(qa.players.map((p) => p.name), ['선우', '친구']);

  a.ws.clear(); b.ws.clear();
  const c = await connectQueue(mm, { mode: 'coop', nick: '셋째' });
  assert.equal(lastOf(a.ws, 'queue').label, '3/4');
  assert.equal(lastOf(b.ws, 'queue').label, '3/4');
  assert.equal(lastOf(c.ws, 'queue').label, '3/4');
  assert.equal((await queueStatus(mm, 'coop')).body.label, '3/4');
  // 아직 4명이 안 찼으니 matched 없음
  assert.equal(byType(c.ws, 'matched').length, 0);
  assert.equal(a.ws.closed, null);
});

test('대기 중 이탈: 남은 사람에게 줄어든 인원(3/4→2/4)이 다시 가고, 전부 나가면 알람이 지워진다', async () => {
  const { mm } = makeMM();
  const a = await connectQueue(mm, { mode: 'coop', nick: '선우' });
  const b = await connectQueue(mm, { mode: 'coop', nick: '친구' });
  const c = await connectQueue(mm, { mode: 'coop', nick: '셋째' });
  a.ws.clear(); b.ws.clear();

  await send(mm, c.ws, { t: 'leave' });
  assert.equal(lastOf(c.ws, 'bye').id, 'q3');
  assert.equal(lastOf(a.ws, 'queue').label, '2/4');
  assert.equal(lastOf(b.ws, 'queue').count, 2);
  assert.equal(lastOf(a.ws, 'queue').maxPlayers, 4);

  // 소켓이 그냥 끊겨도(close) 남은 사람에게 반영
  a.ws.clear(); b.ws.clear();
  await close(mm, b.ws);
  assert.equal(lastOf(a.ws, 'queue').label, '1/4');

  // 마지막 사람도 끊기면 알람 제거
  await close(mm, a.ws);
  assert.equal(mm.ctx.storage.alarmAt, null);
  assert.equal((await queueStatus(mm, 'coop')).body.label, '0/4');
});

test('4명이 차면 즉시 매칭: 4/4 queue 를 받은 뒤 everyone matched + 방 코드로 RhythmRoom setup 호출', async () => {
  const { mm, setups } = makeMM({ QUICK_STAGE: '7' });
  const socks = [];
  for (let i = 0; i < 4; i++) {
    const r = await connectQueue(mm, { mode: 'coop', nick: 'P' + (i + 1) });
    assert.equal(r.res.status, 101);
    socks.push(r.ws);
  }

  // 마지막(4번째) 입장에서 모두 4/4 queue → matched 순서로 받는다
  for (const ws of socks) {
    const labels = byType(ws, 'queue').map((m) => m.label);
    assert.ok(labels.includes('4/4'), `labels=${labels.join(',')}`);
  }
  const matched = socks.map((ws) => lastOf(ws, 'matched'));
  const first = matched[0];
  assert.ok(first, 'matched 수신');
  assert.equal(first.t, 'matched');
  assert.equal(first.code.length, 5);
  assert.match(first.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
  assert.equal(first.mode, 'coop');
  assert.equal(first.stage, 7);
  assert.equal(first.playMode, 'real');
  assert.equal(first.count, 4);
  assert.equal(first.maxPlayers, 4);
  assert.equal(first.label, '4/4');
  assert.deepEqual(first.players.map((p) => p.id), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(first.players.map((p) => p.name), ['P1', 'P2', 'P3', 'P4']);
  assert.equal(first.autoStart, true);
  for (const m of matched) assert.equal(m.code, first.code);
  for (const ws of socks) {
    assert.equal(ws.open, false, '대기열 소켓은 닫힌다');
    assert.equal(ws.closed.code, 1000);
    assert.equal(ws.closed.reason, 'matched');
    assert.equal(ws.attachment.matched, true);
  }

  // MatchMaker → RhythmRoom /setup 호출 1번
  assert.equal(setups.length, 1);
  assert.equal(setups[0].id, 'do:' + first.code);
  assert.match(setups[0].url, /\/setup$/);
  assert.equal(setups[0].method, 'POST');
  assert.deepEqual(setups[0].body, {
    code: first.code, mode: 'coop', stage: 7, playMode: 'real', autoStartCount: 4
  });
  assert.equal((await queueStatus(mm, 'coop')).body.count, 0);
  assert.equal(mm.ctx.storage.alarmAt, null);
});

test('타이머(QUICK_FILL_MS) 만료: 모인 인원(2명)끼리 매칭되고 그 인원으로 autoStartCount 가 전달된다', async () => {
  const { mm, setups } = makeMM({ QUICK_STAGE: '11' });
  const a = await connectQueue(mm, { mode: 'versus', nick: '선우' });
  const b = await connectQueue(mm, { mode: 'versus', nick: '친구' });
  assert.equal(byType(b.ws, 'matched').length, 0, '타이머 전에는 매칭되지 않는다');

  // 대기 만료: 첫 사람의 접속 시각을 오래 전으로 옮기고 알람을 울린다
  agePlayer(a.ws, 20000);
  await mm.alarm();

  const ma = lastOf(a.ws, 'matched');
  const mb = lastOf(b.ws, 'matched');
  assert.ok(ma && mb);
  assert.equal(ma.code.length, 5);
  assert.equal(ma.code, mb.code);
  assert.equal(ma.mode, 'versus');
  assert.equal(ma.stage, 11);
  assert.equal(ma.count, 2);
  assert.equal(ma.label, '2/4');
  assert.equal(ma.maxPlayers, 4);
  assert.equal(ma.autoStart, true);
  assert.equal(ma.players.length, 2);
  assert.equal(setups.length, 1);
  assert.equal(setups[0].body.autoStartCount, 2);
  assert.equal(setups[0].body.mode, 'versus');
  assert.equal(setups[0].body.code, ma.code);
});

test('혼자 기다리다 타이머가 지나면 1명으로 매칭된다(1/4)', async () => {
  const { mm, setups } = makeMM();
  const a = await connectQueue(mm, { mode: 'coop', nick: '외톨이' });
  agePlayer(a.ws, 20000);
  await mm.alarm();
  const m = lastOf(a.ws, 'matched');
  assert.ok(m);
  assert.equal(m.count, 1);
  assert.equal(m.label, '1/4');
  assert.equal(m.players.length, 1);
  assert.equal(setups[0].body.autoStartCount, 1);
});

test('모드별 대기열은 따로 움직인다: coop 1명, versus 1명이 서로 영향 없음', async () => {
  const { mm, setups } = makeMM({ QUICK_STAGE: '3' });
  const a = await connectQueue(mm, { mode: 'coop', nick: '협동이' });
  const b = await connectQueue(mm, { mode: 'versus', nick: '대전이' });
  assert.equal((await queueStatus(mm, 'coop')).body.count, 1);
  assert.equal((await queueStatus(mm, 'versus')).body.count, 1);
  assert.equal(byType(b.ws, 'queue')[0].label, '1/4');

  // coop 대기만 만료 → coop 만 매칭
  agePlayer(a.ws, 20000);
  await mm.alarm();
  assert.ok(lastOf(a.ws, 'matched'));
  assert.equal(lastOf(a.ws, 'matched').mode, 'coop');
  assert.equal(byType(b.ws, 'matched').length, 0);
  assert.equal(setups.length, 1);
  assert.equal((await queueStatus(mm, 'coop')).body.count, 0);
  assert.equal((await queueStatus(mm, 'versus')).body.count, 1);

  // versus 는 아직 대기 중이고 알람이 다시 걸려 있다
  assert.ok(mm.ctx.storage.alarmAt);
  agePlayer(b.ws, 20000);
  await mm.alarm();
  assert.equal(lastOf(b.ws, 'matched').mode, 'versus');
  assert.equal(setups.length, 2);
});

test('방 준비(/setup) 실패 시: matched 대신 error(match_failed), 대기열 유지 + 재시도 알람', async () => {
  const { mm, roomBinding } = makeMM({ QUICK_STAGE: '2' });
  roomBinding.failNext();
  const socks = [];
  for (let i = 0; i < 4; i++) {
    const r = await connectQueue(mm, { mode: 'coop', nick: 'P' + i });
    socks.push(r.ws);
  }
  for (const ws of socks) {
    assert.equal(byType(ws, 'matched').length, 0);
    assert.equal(lastOf(ws, 'error').code, 'match_failed');
    assert.equal(ws.open, true, '대기열에 남아 있다');
    assert.equal(ws.attachment.matched, false);
  }
  const st = await queueStatus(mm, 'coop');
  assert.equal(st.body.count, 4);
  assert.ok(mm.ctx.storage.alarmAt && mm.ctx.storage.alarmAt > Date.now() + 1000, '재시도 알람');

  // 재시도 시각이 지난 것으로 만들고 알람을 울리면 성공한다
  const retry = await mm.ctx.storage.get('retry');
  retry.coop = Date.now() - 10;
  await mm.ctx.storage.put('retry', retry);
  await mm.alarm();
  for (const ws of socks) {
    assert.ok(lastOf(ws, 'matched'), '재시도에서 매칭');
    assert.equal(lastOf(ws, 'matched').count, 4);
  }
});

test('대기열 접속 검사와 메시지 오류: mode 오류 400, 업그레이드 아님 426, ping/pong, 모르는 타입/서버 타입', async () => {
  const { mm } = makeMM();
  const bad = await connect(mm, { match: 'quick', mode: 'free', nick: 'A' });
  assert.equal(bad.res.status, 400);
  assert.equal((await bad.res.json()).error, 'bad_mode');

  const noUp = await mm.fetch(new Request('https://match.internal/ws?mode=coop'));
  assert.equal(noUp.status, 426);

  const st = await queueStatus(mm, 'nope');
  assert.equal(st.status, 400);
  assert.equal(st.body.error, 'bad_mode');

  const a = await connectQueue(mm, { mode: 'coop', nick: '선우' });
  a.ws.clear();
  await send(mm, a.ws, { t: 'ping', ts: 77 });
  const pong = lastOf(a.ws, 'pong');
  assert.equal(pong.ts, 77);
  assert.equal(typeof pong.serverTime, 'number');

  await send(mm, a.ws, { t: 'hit', judge: 'PERFECT' });
  assert.equal(lastOf(a.ws, 'error').code, 'unknown_type');
  await send(mm, a.ws, { t: 'matched' });
  assert.equal(lastOf(a.ws, 'error').code, 'server_type');
  await mm.webSocketMessage(a.ws, '{oops');
  assert.equal(lastOf(a.ws, 'error').code, 'bad_json');
  await send(mm, a.ws, {});
  assert.equal(lastOf(a.ws, 'error').code, 'missing_type');
});

test('QUICK_PLAY_MODE 로 연습곡(practice) 매칭도 가능', async () => {
  const { mm, setups } = makeMM({ QUICK_PLAY_MODE: 'practice', QUICK_STAGE: '1' });
  const socks = [];
  for (let i = 0; i < 4; i++) socks.push((await connectQueue(mm, { mode: 'versus', nick: 'P' + i })).ws);
  assert.equal(lastOf(socks[0], 'matched').playMode, 'practice');
  assert.equal(setups[0].body.playMode, 'practice');
  assert.equal(setups[0].body.mode, 'versus');
});

test('MATCHMAKER_NAME 상수는 QUEUE 이고 정원 상수는 4', () => {
  assert.equal(MATCHMAKER_NAME, 'QUEUE');
  assert.equal(MAX_PLAYERS, 4);
});
