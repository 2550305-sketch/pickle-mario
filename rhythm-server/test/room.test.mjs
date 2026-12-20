// RhythmRoom 단위 테스트 — 친구 방 생성/입장, N/4 인원 브로드캐스트, 준비, 설정,
// 방장 시작 + 3초 카운트다운, hit/state/result 중계, coop/versus 최종 집계, 재대결, 퇴장, 자동 시작(매칭 방).
import test from 'node:test';
import assert from 'node:assert/strict';

import { RhythmRoom } from '../src/room.js';
import { MAX_PLAYERS, SERVICE, VERSION } from '../src/protocol.js';
import { MockCtx, makeRoomEnv, connect, send, close, byType, lastOf } from './helpers.mjs';

function makeRoom(envOverrides = {}) {
  const ctx = new MockCtx();
  const env = makeRoomEnv(envOverrides);
  const room = new RhythmRoom(ctx, env);
  return { room, ctx, env };
}

async function status(room, code = 'K7M2Q') {
  const res = await room.fetch(new Request(`https://room.internal/status?code=${code}`));
  return res.json();
}

/** 방을 만들고 방장을 연결합니다. */
async function createRoom(room, opts = {}) {
  const { res, ws } = await connect(room, {
    code: opts.code || 'K7M2Q', create: '1', mode: opts.mode || 'coop',
    stage: opts.stage != null ? opts.stage : 3, playMode: opts.playMode || 'real', nick: opts.nick || '선우'
  });
  return { res, ws, welcome: ws ? ws.messages().find((m) => m.t === 'welcome') : null };
}

/** 방장이 시작하고 카운트다운을 끝까지 보냅니다(startAt 을 과거로 옮기고 alarm). */
async function startAndPlay(room, hostWs) {
  await send(room, hostWs, { t: 'start' });
  const meta = await room.meta();
  assert.equal(meta.state, 'countdown');
  meta.startAt = Date.now() - 5;
  await room.saveMeta(meta);
  hostWs.clear();
  await room.alarm();
}

test('친구 방 만들기: 5자리 방 코드, welcome 에 인원/정원/라벨(1/4), 방장 표시', async () => {
  const { room } = makeRoom();
  const { res, ws, welcome } = await createRoom(room);
  assert.equal(res.status, 101);
  assert.ok(ws);
  assert.equal(welcome.t, 'welcome');
  assert.equal(welcome.context, 'room');
  assert.equal(welcome.id, 'p1');
  assert.equal(welcome.name, '선우');
  assert.equal(welcome.code, 'K7M2Q');
  assert.equal(welcome.mode, 'coop');
  assert.equal(welcome.stage, 3);
  assert.equal(welcome.playMode, 'real');
  assert.equal(welcome.state, 'lobby');
  assert.equal(welcome.isHost, true);
  assert.equal(welcome.host, 'p1');
  assert.equal(welcome.count, 1);
  assert.equal(welcome.maxPlayers, MAX_PLAYERS);
  assert.equal(welcome.label, '1/4');
  assert.equal(welcome.players.length, 1);
  assert.equal(welcome.players[0].host, true);
  assert.equal(welcome.players[0].ready, false);
  assert.equal(welcome.server, SERVICE);
  assert.equal(welcome.version, VERSION);
  assert.equal(typeof welcome.serverTime, 'number');

  const st = await status(room);
  assert.equal(st.ok, true);
  assert.equal(st.code, 'K7M2Q');
  assert.equal(st.count, 1);
  assert.equal(st.maxPlayers, 4);
  assert.equal(st.label, '1/4');
  assert.equal(st.state, 'lobby');
  assert.equal(st.mode, 'coop');
  assert.equal(st.stage, 3);
});

test('방 만들기 검사: 잘못된 mode/stage/playMode, 업그레이드 아님, 이미 있는 방(409)', async () => {
  const { room } = makeRoom();
  const r1 = await connect(room, { code: 'AAAA1', create: '1', mode: 'duel', nick: 'A' });
  assert.equal(r1.res.status, 400);
  assert.equal((await r1.res.json()).error, 'bad_mode');
  assert.equal(r1.ws, null);

  const r2 = await connect(room, { code: 'AAAA1', create: '1', mode: 'coop', stage: '12', nick: 'A' });
  assert.equal(r2.res.status, 400);
  assert.equal((await r2.res.json()).error, 'bad_stage');

  const r3 = await connect(room, { code: 'AAAA1', create: '1', mode: 'coop', stage: '0', nick: 'A' });
  assert.equal(r3.res.status, 400);
  assert.equal((await r3.res.json()).error, 'bad_stage');

  const r4 = await connect(room, { code: 'AAAA1', create: '1', mode: 'coop', stage: 'abc', nick: 'A' });
  assert.equal(r4.res.status, 400);
  assert.equal((await r4.res.json()).error, 'bad_stage');

  const r5 = await connect(room, { code: 'AAAA1', create: '1', mode: 'coop', stage: '1', playMode: 'hard', nick: 'A' });
  assert.equal(r5.res.status, 400);
  assert.equal((await r5.res.json()).error, 'bad_play_mode');

  // 업그레이드 헤더 없음 → 426
  const r6 = await room.fetch(new Request('https://room.internal/ws?code=AAAA1&create=1&mode=coop'));
  assert.equal(r6.status, 426);

  // 방 코드가 비어 있음(만들기·참가 모두 아님) → 400
  const r7 = await connect(room, { nick: 'A' });
  assert.equal(r7.res.status, 400);
  assert.equal((await r7.res.json()).error, 'bad_request');

  // 정상 생성 후 같은 코드로 또 만들면 409 code_taken
  const ok = await createRoom(room, { code: 'AAAA1' });
  assert.equal(ok.res.status, 101);
  const dup = await connect(room, { code: 'AAAA1', create: '1', mode: 'coop', nick: 'B' });
  assert.equal(dup.res.status, 409);
  assert.equal((await dup.res.json()).error, 'code_taken');
});

test('2~4명 입장: 합류할 때마다 count/label 이 1/4→2/4→3/4→4/4 로 브로드캐스트, 5번째는 503', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'K7M2Q', nick: '선우' });
  const b = await connect(room, { code: 'K7M2Q', nick: '친구' });
  assert.equal(b.res.status, 101);
  const wb = b.ws.messages().find((m) => m.t === 'welcome');
  assert.equal(wb.id, 'p2');
  assert.equal(wb.isHost, false);
  assert.equal(wb.host, 'p1');
  assert.equal(wb.count, 2);
  assert.equal(wb.label, '2/4');
  const join2 = lastOf(a.ws, 'join');
  assert.equal(join2.id, 'p2');
  assert.equal(join2.name, '친구');
  assert.equal(join2.count, 2);
  assert.equal(join2.maxPlayers, 4);
  assert.equal(join2.label, '2/4');
  assert.equal(join2.players.length, 2);
  // 새로 들어온 사람은 join 을 받지 않고 welcome 만
  assert.equal(byType(b.ws, 'join').length, 0);

  const c = await connect(room, { code: 'k7m2q', nick: '셋째' }); // 소문자 코드도 같은 방
  assert.equal(c.res.status, 101);
  assert.ok(lastOf(a.ws, 'join'));
  assert.equal(lastOf(a.ws, 'join').label, '3/4');
  assert.equal(lastOf(b.ws, 'join').label, '3/4');

  const d = await connect(room, { code: 'K7M2Q', nick: '넷째' });
  assert.equal(d.res.status, 101);
  assert.equal(lastOf(a.ws, 'join').label, '4/4');
  assert.equal(lastOf(c.ws, 'join').count, 4);

  const e = await connect(room, { code: 'K7M2Q', nick: '다섯째' });
  assert.equal(e.res.status, 503);
  const err = await e.res.json();
  assert.equal(err.error, 'room_full');
  assert.equal(err.max, 4);
  assert.equal(e.ws, null);

  const st = await status(room);
  assert.equal(st.count, 4);
  assert.equal(st.label, '4/4');
});

test('닉네임은 12글자로 자르고 제어문자/꺾쇠를 제거한다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'NICK1', nick: '가'.repeat(20) });
  assert.equal(a.welcome.name.length, 12);
  const b = await connect(room, { code: 'NICK1', nick: '<b>친구</b>\u0007' });
  const wb = b.ws.messages().find((m) => m.t === 'welcome');
  assert.equal(wb.name, 'b친구/b');
  const c = await connect(room, { code: 'NICK1', nick: '' });
  assert.equal(c.ws.messages().find((m) => m.t === 'welcome').name, '플레이어');
});

test('준비 상태 토글은 모두에게 ready 와 최신 players 를 보낸다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'RDY1' });
  const b = await connect(room, { code: 'RDY1', nick: '친구' });
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'ready', ready: true });
  const ra = lastOf(a.ws, 'ready');
  const rb = lastOf(b.ws, 'ready');
  assert.ok(ra && rb, '보낸 본인에게도 ready');
  assert.equal(ra.id, 'p2');
  assert.equal(ra.ready, true);
  assert.equal(ra.count, 2);
  assert.equal(ra.maxPlayers, 4);
  assert.equal(ra.label, '2/4');
  assert.equal(ra.players.find((p) => p.id === 'p2').ready, true);

  await send(room, b.ws, { t: 'ready', ready: false });
  assert.equal(lastOf(a.ws, 'ready').ready, false);
});

test('설정(모드/스테이지/연주방식)은 방장만 바꿀 수 있고 모두에게 settings+room 이 간다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'SET1', mode: 'coop', stage: 2 });
  const b = await connect(room, { code: 'SET1', nick: '친구' });
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'settings', mode: 'versus', stage: 11 });
  const err = lastOf(b.ws, 'error');
  assert.equal(err.code, 'not_host');

  await send(room, a.ws, { t: 'settings', mode: 'versus', stage: 11, playMode: 'practice' });
  const sa = lastOf(a.ws, 'settings');
  const sb = lastOf(b.ws, 'settings');
  assert.equal(sa.mode, 'versus');
  assert.equal(sa.stage, 11);
  assert.equal(sa.playMode, 'practice');
  assert.equal(sb.stage, 11);
  assert.equal(sb.count, 2);
  assert.equal(sb.label, '2/4');
  const ra = lastOf(a.ws, 'room');
  assert.equal(ra.mode, 'versus');
  assert.equal(ra.stage, 11);
  assert.equal(ra.state, 'lobby');
  const st = await status(room);
  assert.equal(st.mode, 'versus');
  assert.equal(st.stage, 11);
  assert.equal(st.playMode, 'practice');

  await send(room, a.ws, { t: 'settings', stage: 12 });
  assert.equal(lastOf(a.ws, 'error').code, 'bad_stage');
  await send(room, a.ws, { t: 'settings', mode: 'battle' });
  assert.equal(lastOf(a.ws, 'error').code, 'bad_mode');
  await send(room, a.ws, { t: 'settings', playMode: 'nightmare' });
  assert.equal(lastOf(a.ws, 'error').code, 'bad_play_mode');
});

test('방장만 시작: 방장 start → startAt(서버 시각)+3초 카운트다운, 게스트는 not_host', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'GO1', mode: 'coop', stage: 5 });
  const b = await connect(room, { code: 'GO1', nick: '친구' });
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'start' });
  assert.equal(lastOf(b.ws, 'error').code, 'not_host');
  assert.equal(byType(a.ws, 'start').length, 0);

  const before = Date.now();
  await send(room, a.ws, { t: 'start' });
  const sa = lastOf(a.ws, 'start');
  const sb = lastOf(b.ws, 'start');
  assert.ok(sa && sb, '방장에게도 start');
  assert.equal(sa.count, 2);
  assert.equal(sa.maxPlayers, 4);
  assert.equal(sa.label, '2/4');
  assert.equal(sa.countdownMs, 3000);
  assert.ok(sa.startAt >= before + 2900 && sa.startAt <= Date.now() + 3100, `startAt=${sa.startAt}`);
  assert.equal(sa.by, 'host');
  assert.equal(sa.byId, 'p1');
  assert.equal(sa.mode, 'coop');
  assert.equal(sa.stage, 5);
  assert.equal(sb.startAt, sa.startAt);
  assert.equal(room.ctx.storage.alarmAt, sa.startAt);

  // 이미 시작한 방에서 또 start → already_started
  await send(room, a.ws, { t: 'start' });
  assert.equal(lastOf(a.ws, 'error').code, 'already_started');

  // 방장이 카운트다운 취소 → cancel + room(lobby)
  b.ws.clear();
  await send(room, a.ws, { t: 'cancel' });
  assert.equal(lastOf(b.ws, 'cancel').by, 'p1');
  assert.equal(lastOf(b.ws, 'room').state, 'lobby');
  assert.equal(room.ctx.storage.alarmAt, null);

  // 게스트는 취소 못 함
  await send(room, b.ws, { t: 'cancel' });
  assert.equal(lastOf(b.ws, 'error').code, 'not_host');
});

test('카운트다운 중에는 hit 이 거절되고, startAt 이 지나 alarm 이 울리면 playing 이 된다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'CD1' });
  const b = await connect(room, { code: 'CD1', nick: '친구' });
  await send(room, a.ws, { t: 'start' });
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'hit', judge: 'PERFECT', btn: 'A', combo: 1, score: 10, accuracy: 100 });
  assert.equal(lastOf(b.ws, 'error').code, 'not_playing');

  const meta = await room.meta();
  meta.startAt = Date.now() - 5;
  await room.saveMeta(meta);
  await room.alarm();
  const ra = lastOf(a.ws, 'room');
  assert.ok(ra && ra.state === 'playing', 'playing 상태 브로드캐스트');
  assert.equal(ra.count, 2);
  assert.equal(ra.label, '2/4');

  await send(room, b.ws, { t: 'hit', judge: 'PERFECT', btn: 'A', combo: 1, score: 10, accuracy: 100 });
  const hit = lastOf(a.ws, 'hit');
  assert.equal(hit.id, 'p2');
  assert.equal(hit.judge, 'PERFECT');
});

test('hit 중계: judge/btn 정규화, id/name/ts 를 서버가 찍고 사칭을 막는다 (보낸 본인에게도)', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'HIT1' });
  const b = await connect(room, { code: 'HIT1', nick: '친구' });
  await startAndPlay(room, a.ws);
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'hit', id: 'p1', name: '선우인척', judge: 'perfect', btn: 'b', combo: 7, score: 1234, accuracy: 96.54, cueId: 4, early: false });
  const ha = lastOf(a.ws, 'hit');
  const hb = lastOf(b.ws, 'hit');
  assert.deepEqual(ha, hb);
  assert.equal(ha.id, 'p2');
  assert.equal(ha.name, '친구');
  assert.equal(ha.judge, 'PERFECT');
  assert.equal(ha.btn, 'B');
  assert.equal(ha.combo, 7);
  assert.equal(ha.score, 1234);
  assert.equal(ha.accuracy, 96.5);
  assert.equal(ha.cueId, 4);
  assert.equal(ha.early, false);
  assert.equal(typeof ha.ts, 'number');

  // MISS 는 btn 없이 가능
  await send(room, b.ws, { t: 'hit', judge: 'miss', combo: 0, score: 1234, accuracy: 80 });
  assert.equal(lastOf(a.ws, 'hit').judge, 'MISS');
  assert.equal(lastOf(a.ws, 'hit').btn, null);

  // 잘못된 judge / btn
  await send(room, b.ws, { t: 'hit', judge: 'AWESOME', btn: 'A', combo: 1, score: 1, accuracy: 1 });
  assert.equal(lastOf(b.ws, 'error').code, 'bad_judge');
  await send(room, b.ws, { t: 'hit', judge: 'GOOD', btn: 'D', combo: 1, score: 1, accuracy: 1 });
  assert.equal(lastOf(b.ws, 'error').code, 'bad_btn');

  // 값 범위 보정
  await send(room, b.ws, { t: 'hit', judge: 'GOOD', btn: 'A', combo: 99999, score: -5, accuracy: 150 });
  const clamped = lastOf(a.ws, 'hit');
  assert.equal(clamped.combo, 9999);
  assert.equal(clamped.score, 0);
  assert.equal(clamped.accuracy, 100);

  // state / emote 중계
  await send(room, b.ws, { t: 'state', combo: 9, score: 888, accuracy: 97.2 });
  const st = lastOf(a.ws, 'state');
  assert.equal(st.id, 'p2');
  assert.equal(st.combo, 9);
  assert.equal(st.score, 888);
  await send(room, b.ws, { t: 'emote', text: '잘한다!' });
  assert.equal(lastOf(a.ws, 'emote').text, '잘한다!');
  assert.equal(lastOf(a.ws, 'emote').name, '친구');
});

test('합동(coop) 결과: 모두 result 를 보내면 팀 합산 정확도/콤보/클리어가 finished 로 집계된다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'COOP1', mode: 'coop', stage: 4 });
  const b = await connect(room, { code: 'COOP1', nick: '친구' });
  await startAndPlay(room, a.ws);
  a.ws.clear(); b.ws.clear();

  // 결과는 게임 중에만 받음
  await send(room, a.ws, {
    t: 'result', score: 950, accuracy: 94.2, maxCombo: 40, e: 'x',
    stats: { perfect: 30, good: 5, meh: 2, miss: 1 }, total: 38, rank: 'Z', pass: false, egg: true
  });
  const resA = lastOf(b.ws, 'result');
  assert.equal(resA.id, 'p1');
  assert.equal(resA.done, 1);
  assert.equal(resA.count, 2);
  assert.equal(resA.maxPlayers, 4);
  assert.equal(resA.label, '2/4');
  assert.equal(resA.result.rank, 'A'); // 정확도 94.2 → A (클라이언트가 보낸 Z 무시)
  assert.equal(resA.result.pass, true);
  assert.equal(resA.result.egg, true);
  assert.equal(resA.result.total, 38);
  // 중복 제출 거절
  await send(room, a.ws, { t: 'result', score: 1, accuracy: 1, maxCombo: 1, stats: {} });
  assert.equal(lastOf(a.ws, 'error').code, 'already_submitted');

  await send(room, b.ws, {
    t: 'result', score: 700, accuracy: 72.5, maxCombo: 20,
    stats: { perfect: 20, good: 8, meh: 5, miss: 5 }, total: 38
  });
  const fin = lastOf(a.ws, 'finished');
  assert.ok(fin && lastOf(b.ws, 'finished'));
  assert.equal(fin.mode, 'coop');
  assert.equal(fin.stage, 4);
  assert.equal(fin.count, 2);
  assert.equal(fin.maxPlayers, 4);
  assert.equal(fin.label, '2/4');
  assert.equal(fin.winner, null);
  assert.equal(fin.team.players, 2);
  assert.equal(fin.team.score, 1650);
  assert.equal(fin.team.maxCombo, 60);
  // 가중 평균(동일 total 38) → (94.2+72.5)/2 = 83.35 → 83.4
  assert.equal(fin.team.accuracy, 83.4);
  assert.equal(fin.team.grade, 'B');
  assert.equal(fin.team.cleared, true);
  assert.deepEqual(fin.team.stats, { perfect: 50, good: 13, meh: 7, miss: 6 });
  assert.equal(fin.team.total, 76);
  assert.equal(fin.ranking[0].id, 'p1');
  assert.equal(fin.ranking[0].place, 1);
  assert.equal(fin.ranking[1].id, 'p2');
  assert.equal(fin.players.length, 2);
  assert.equal(fin.players[1].rank, 'B');

  const st = await status(room);
  assert.equal(st.state, 'results');
});

test('대전(versus) 결과: 점수 순위/우승자(winner)가 정해지고 동점이면 정확도→콤보 순', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'VS1', mode: 'versus', stage: 2 });
  const b = await connect(room, { code: 'VS1', nick: '친구' });
  const c = await connect(room, { code: 'VS1', nick: '셋째' });
  await startAndPlay(room, a.ws);
  a.ws.clear(); b.ws.clear(); c.ws.clear();

  await send(room, a.ws, { t: 'result', score: 800, accuracy: 90.0, maxCombo: 30, stats: { perfect: 10, good: 5, meh: 0, miss: 0 }, total: 15 });
  await send(room, b.ws, { t: 'result', score: 1000, accuracy: 88.0, maxCombo: 25, stats: { perfect: 12, good: 3, meh: 0, miss: 0 }, total: 15 });
  assert.equal(byType(a.ws, 'finished').length, 0);
  await send(room, c.ws, { t: 'result', score: 800, accuracy: 92.0, maxCombo: 35, stats: { perfect: 13, good: 2, meh: 0, miss: 0 }, total: 15 });

  const fin = lastOf(a.ws, 'finished');
  assert.equal(fin.mode, 'versus');
  assert.equal(fin.team, null);
  assert.equal(fin.winner, 'p2');
  assert.deepEqual(fin.ranking.map((r) => r.id), ['p2', 'p3', 'p1']);
  assert.deepEqual(fin.ranking.map((r) => r.place), [1, 2, 3]);
  assert.equal(fin.ranking[1].score, 800);
  assert.equal(fin.ranking[1].accuracy, 92);
  assert.equal(fin.players.find((p) => p.id === 'p1').place, 3);
});

test('다시 하기(rematch): 방장만, results 상태에서만 → lobby 로 초기화되고 결과가 지워진다', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'RM1', mode: 'versus' });
  const b = await connect(room, { code: 'RM1', nick: '친구' });
  await send(room, a.ws, { t: 'rematch' });
  assert.equal(lastOf(a.ws, 'error').code, 'not_results');

  await startAndPlay(room, a.ws);
  await send(room, a.ws, { t: 'result', score: 100, accuracy: 50, maxCombo: 1, stats: { perfect: 1, good: 0, meh: 0, miss: 1 }, total: 2 });
  await send(room, b.ws, { t: 'result', score: 200, accuracy: 80, maxCombo: 2, stats: { perfect: 2, good: 0, meh: 0, miss: 0 }, total: 2 });
  assert.equal(lastOf(a.ws, 'finished').winner, 'p2');
  a.ws.clear(); b.ws.clear();

  await send(room, b.ws, { t: 'rematch' });
  assert.equal(lastOf(b.ws, 'error').code, 'not_host');

  await send(room, a.ws, { t: 'rematch' });
  assert.equal(lastOf(b.ws, 'rematch').by, 'p1');
  const roomMsg = lastOf(b.ws, 'room');
  assert.equal(roomMsg.state, 'lobby');
  assert.equal(roomMsg.startAt, 0);
  assert.equal(lastOf(b.ws, 'rematch').count, 2);
  const meta = await room.meta();
  assert.deepEqual(meta.results, {});

  // 다시 시작할 수 있다
  await send(room, a.ws, { t: 'start' });
  assert.ok(lastOf(b.ws, 'start'));
});

test('내보내기/퇴장: leave → bye, 남은 사람에게 leave(인원 갱신), 방장이 나가면 다음 사람이 방장', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'LV1', mode: 'versus' });
  const b = await connect(room, { code: 'LV1', nick: '친구' });
  const c = await connect(room, { code: 'LV1', nick: '셋째' });
  a.ws.clear(); b.ws.clear(); c.ws.clear();

  await send(room, a.ws, { t: 'leave' });
  assert.equal(lastOf(a.ws, 'bye').id, 'p1');
  const leaveB = lastOf(b.ws, 'leave');
  assert.equal(leaveB.id, 'p1');
  assert.equal(leaveB.count, 2);
  assert.equal(leaveB.maxPlayers, 4);
  assert.equal(leaveB.label, '2/4');
  assert.equal(leaveB.host, 'p2');
  const hostB = lastOf(b.ws, 'host');
  assert.ok(hostB);
  assert.equal(hostB.host, 'p2');
  assert.equal(hostB.players[0].id, 'p2');
  assert.equal(hostB.players[0].host, true);

  // 새 방장(p2)이 시작할 수 있다
  await send(room, b.ws, { t: 'start' });
  assert.ok(lastOf(c.ws, 'start'));

  // 게임 중 한 명이 끊기면 남은 사람 인원이 줄고, 남은 사람이 결과를 내면 마무리
  c.ws.clear(); b.ws.clear();
  await close(room, c.ws);
  const lv = lastOf(b.ws, 'leave');
  assert.equal(lv.id, 'p3');
  assert.equal(lv.count, 1);
  assert.equal(lv.label, '1/4');

  const meta = await room.meta();
  meta.startAt = Date.now() - 5;
  await room.saveMeta(meta);
  await room.alarm();
  await send(room, b.ws, { t: 'result', score: 500, accuracy: 70, maxCombo: 5, stats: { perfect: 5, good: 5, meh: 0, miss: 0 }, total: 10 });
  const fin = lastOf(b.ws, 'finished');
  assert.ok(fin);
  assert.equal(fin.count, 1);
  assert.equal(fin.winner, 'p2');
});

test('게임 중/결과 화면에서 새 사람 입장은 409 in_progress, 모두 나가면 방이 대기실로 초기화', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'IP1', mode: 'versus' });
  await startAndPlay(room, a.ws);
  const late = await connect(room, { code: 'IP1', nick: '늦은이' });
  assert.equal(late.res.status, 409);
  assert.equal((await late.res.json()).error, 'in_progress');

  await close(room, a.ws);
  const st = await status(room, 'IP1');
  assert.equal(st.count, 0);
  assert.equal(st.label, '0/4');
  assert.equal(st.state, 'lobby');

  const again = await connect(room, { code: 'IP1', nick: '새사람' });
  assert.equal(again.res.status, 101);
  const w = again.ws.messages().find((m) => m.t === 'welcome');
  assert.equal(w.isHost, true);
  assert.equal(w.state, 'lobby');
});

test('메시지 오류: 깨진 JSON/모르는 타입/서버 타입/빈 t', async () => {
  const { room } = makeRoom();
  const a = await createRoom(room, { code: 'ERR1' });
  await room.webSocketMessage(a.ws, '{bad');
  assert.equal(lastOf(a.ws, 'error').code, 'bad_json');
  await send(room, a.ws, { t: 'nope' });
  assert.equal(lastOf(a.ws, 'error').code, 'unknown_type');
  await send(room, a.ws, { t: 'welcome' });
  assert.equal(lastOf(a.ws, 'error').code, 'server_type');
  await send(room, a.ws, {});
  assert.equal(lastOf(a.ws, 'error').code, 'missing_type');

  // ping → pong (ts 는 그대로, serverTime 포함)
  await send(room, a.ws, { t: 'ping', ts: 1234 });
  const pong = lastOf(a.ws, 'pong');
  assert.equal(pong.ts, 1234);
  assert.equal(typeof pong.serverTime, 'number');

  // 큰 메시지
  await room.webSocketMessage(a.ws, JSON.stringify({ t: 'ping', pad: 'x'.repeat(5000) }));
  assert.equal(lastOf(a.ws, 'error').code, 'too_large');
});

test('잠들었다 깨어도(새 인스턴스) 저장된 방 설정과 접속자(attachment)가 유지된다', async () => {
  const ctx = new MockCtx();
  const env = makeRoomEnv();
  const room1 = new RhythmRoom(ctx, env);
  const a = await createRoom(room1, { code: 'HIB1', mode: 'versus', stage: 9, playMode: 'practice' });
  const b = await connect(room1, { code: 'HIB1', nick: '친구' });

  // 새 인스턴스 = hibernation 에서 깨어난 상황
  const room2 = new RhythmRoom(ctx, env);
  const st = await status(room2, 'HIB1');
  assert.equal(st.count, 2);
  assert.equal(st.mode, 'versus');
  assert.equal(st.stage, 9);
  assert.equal(st.playMode, 'practice');
  assert.equal(st.label, '2/4');
  assert.equal(st.host, 'p1');

  // 새 인스턴스로 메시지를 보내도 소켓 attachment 를 읽어 처리
  b.ws.clear(); a.ws.clear();
  await send(room2, b.ws, { t: 'ready', ready: true });
  assert.equal(lastOf(a.ws, 'ready').id, 'p2');
  assert.equal(lastOf(a.ws, 'ready').ready, true);
});

test('빠른 매칭으로 만든 방(자동 시작): 인원이 차면 by:"auto" 로 카운트다운, 정원을 넘으면 503', async () => {
  const { room } = makeRoom();
  const setup = await room.fetch(new Request('https://room.internal/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'QROOM', mode: 'coop', stage: 6, playMode: 'real', autoStartCount: 2 })
  }));
  assert.equal(setup.status, 200);
  assert.equal((await setup.json()).ok, true);

  const p1 = await connect(room, { code: 'QROOM', nick: '선우' });
  assert.equal(p1.res.status, 101);
  const w1 = p1.ws.messages().find((m) => m.t === 'welcome');
  assert.equal(w1.autoStart, true);
  assert.equal(w1.mode, 'coop');
  assert.equal(w1.stage, 6);
  assert.equal(w1.state, 'lobby');
  assert.equal(byType(p1.ws, 'start').length, 0, '아직 인원이 덜 찼다');
  assert.ok(room.ctx.storage.alarmAt, '유예 타이머가 걸린다');

  const p2 = await connect(room, { code: 'QROOM', nick: '친구' });
  assert.equal(p2.res.status, 101);
  const s1 = lastOf(p1.ws, 'start');
  const s2 = lastOf(p2.ws, 'start');
  assert.ok(s1 && s2, '2명이 모이자 자동 시작');
  assert.equal(s1.by, 'auto');
  assert.equal(s1.byId, null);
  assert.equal(s1.count, 2);
  assert.equal(s1.label, '2/4');
  assert.equal(s1.countdownMs, 3000);
  assert.ok(s1.startAt >= Date.now() + 2800);
  assert.equal(room.ctx.storage.alarmAt, s1.startAt);

  // 정원(2) 초과 입장 거절
  const p3 = await connect(room, { code: 'QROOM', nick: '셋째' });
  assert.equal(p3.res.status, 503);
  assert.equal((await p3.res.json()).error, 'room_full');
});

test('빠른 매칭 방 유예 타이머: 인원이 덜 찬 채 시간이 지나면 모인 사람끼리 자동 시작', async () => {
  const { room } = makeRoom({ AUTO_GRACE_MS: '500' });
  await room.fetch(new Request('https://room.internal/setup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'QROOM2', mode: 'versus', stage: 11, playMode: 'real', autoStartCount: 4 })
  }));
  const p1 = await connect(room, { code: 'QROOM2', nick: '선우' });
  assert.equal(p1.res.status, 101);
  const meta = await room.meta();
  meta.autoAlarmAt = Date.now() - 5;
  await room.saveMeta(meta);
  await room.alarm();
  const st = lastOf(p1.ws, 'start');
  assert.ok(st, '혼자라도 타이머가 지나면 시작');
  assert.equal(st.by, 'auto');
  assert.equal(st.count, 1);
  assert.equal(st.label, '1/4');
  assert.equal(st.mode, 'versus');
  assert.equal(st.stage, 11);
});
