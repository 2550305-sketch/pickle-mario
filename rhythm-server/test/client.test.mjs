// 클라이언트 도우미(client/rhythm-net.js) 테스트 — 브라우저 WebSocket 대신 가짜 소켓을 끼워 넣습니다.
import test from 'node:test';
import assert from 'node:assert/strict';

class FakeWS {
  static last = null;
  static all = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.closed = null;
    FakeWS.last = this;
    FakeWS.all.push(this);
  }
  send(data) { this.sent.push(String(data)); }
  close(code = 1000, reason = '') {
    this.readyState = 3;
    this.closed = { code, reason };
    if (this.onclose) this.onclose({ code, reason });
  }
  fireOpen() { this.readyState = 1; if (this.onopen) this.onopen(); }
  emit(obj) { if (this.onmessage) this.onmessage({ data: JSON.stringify(obj) }); }
  sentJSON() { return this.sent.map((s) => JSON.parse(s)); }
}

globalThis.WebSocket = FakeWS;

const { RhythmNet } = await import('../client/rhythm-net.js');

const roomWelcome = {
  t: 'welcome', context: 'room', id: 'p1', name: '선우', code: 'K7M2Q',
  mode: 'coop', stage: 3, playMode: 'real', state: 'lobby', startAt: 0, countdownMs: 3000,
  host: 'p1', hostId: 'p1', isHost: true, count: 1, maxPlayers: 4, label: '1/4',
  players: [{ id: 'p1', name: '선우', host: true, ready: false, slot: 0, connected: true }],
  autoStart: false, server: 'pickle-rhythm-server', version: '1.0.0', serverTime: 1000
};

const queueWelcome = {
  t: 'welcome', context: 'queue', id: 'q1', name: '선우', mode: 'versus',
  count: 1, maxPlayers: 4, label: '1/4', need: 3,
  server: 'pickle-rhythm-server', version: '1.0.0', serverTime: 1000
};

test('connectRoom(만들기): ws URL 에 mode/stage/playMode/nick 을 싣고 welcome 으로 방 정보를 채운다', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev/', nick: '선우' });
  const p = net.connectRoom({ mode: 'coop', stage: 3, playMode: 'real' });
  const ws = FakeWS.last;
  const u = new URL(ws.url);
  assert.equal(u.protocol, 'wss:');
  assert.equal(u.pathname, '/ws');
  assert.equal(u.searchParams.get('mode'), 'coop');
  assert.equal(u.searchParams.get('stage'), '3');
  assert.equal(u.searchParams.get('playMode'), 'real');
  assert.equal(u.searchParams.get('nick'), '선우');
  assert.equal(u.searchParams.get('code'), null);

  ws.fireOpen();
  ws.emit(roomWelcome);
  await p;
  assert.equal(net.context, 'room');
  assert.equal(net.code, 'K7M2Q');
  assert.equal(net.myId, 'p1');
  assert.equal(net.host, 'p1');
  assert.equal(net.isHost, true);
  assert.equal(net.state, 'lobby');
  assert.equal(net.count, 1);
  assert.equal(net.maxPlayers, 4);
  assert.equal(net.label, '1/4');
  assert.equal(net.mode, 'coop');
  assert.equal(net.stage, 3);
  assert.equal(net.playMode, 'real');
  assert.equal(net.players.length, 1);
});

test('connectRoom(code): 대문자 방 코드로 입장 URL 을 만든다', async () => {
  const net = new RhythmNet({ base: 'https://rhythm.example.workers.dev', nick: '친구' });
  const p = net.connectRoom({ code: 'k7m2q' });
  const ws = FakeWS.last;
  assert.match(ws.url, /^wss:\/\/rhythm\.example\.workers\.dev\/ws\?/);
  const u = new URL(ws.url);
  assert.equal(u.searchParams.get('code'), 'K7M2Q');
  assert.equal(u.searchParams.get('nick'), '친구');
  ws.fireOpen();
  ws.emit({ ...roomWelcome, id: 'p2', name: '친구', isHost: false, state: 'lobby' });
  await p;
  assert.equal(net.code, 'K7M2Q');
  assert.equal(net.isHost, false);
});

test('connectQuick: 대기열 welcome → queue(1/4→2/4) → matched 이벤트까지', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '선우' });
  const matchedEvents = [];
  net.on('matched', (m) => matchedEvents.push(m));
  const p = net.connectQuick({ mode: 'versus' });
  const ws = FakeWS.last;
  const u = new URL(ws.url);
  assert.equal(u.searchParams.get('match'), 'quick');
  assert.equal(u.searchParams.get('mode'), 'versus');
  assert.equal(u.searchParams.get('nick'), '선우');

  ws.fireOpen();
  ws.emit(queueWelcome);
  await p;
  assert.equal(net.context, 'queue');
  assert.equal(net.state, 'queue');
  assert.equal(net.label, '1/4');
  assert.equal(net.count, 1);
  assert.equal(net.mode, 'versus');

  ws.emit({ t: 'queue', mode: 'versus', count: 2, maxPlayers: 4, label: '2/4', need: 2, players: [{ id: 'q1', name: '선우' }, { id: 'q2', name: '친구' }], fillAt: 5000, you: 'q1', serverTime: 1100 });
  assert.equal(net.label, '2/4');
  assert.equal(net.count, 2);
  assert.equal(net.maxPlayers, 4);
  assert.equal(net.players.length, 2);

  const matched = {
    t: 'matched', code: 'Q7K2M', mode: 'versus', stage: 6, playMode: 'real',
    count: 2, maxPlayers: 4, label: '2/4', players: [{ id: 'p1', name: '선우' }, { id: 'p2', name: '친구' }],
    autoStart: true, serverTime: 2000
  };
  ws.emit(matched);
  assert.equal(net.state, 'matched');
  assert.equal(net.matched.code, 'Q7K2M');
  assert.equal(net.code, 'Q7K2M');
  assert.equal(net.stage, 6);
  assert.equal(net.label, '2/4');
  assert.equal(matchedEvents.length, 1);
  assert.equal(matchedEvents[0].code, 'Q7K2M');
});

test('방 메시지로 상태가 갱신된다: join/ready/settings/start/cancel/result/finished/rematch/room', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '선우' });
  const p = net.connectRoom({ mode: 'coop', stage: 1 });
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(roomWelcome);
  await p;

  const two = [
    { id: 'p1', name: '선우', host: true, ready: false, slot: 0, connected: true },
    { id: 'p2', name: '친구', host: false, ready: false, slot: 1, connected: true }
  ];
  ws.emit({ t: 'join', id: 'p2', name: '친구', host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, serverTime: 1100 });
  assert.equal(net.count, 2);
  assert.equal(net.label, '2/4');
  assert.equal(net.players.length, 2);

  ws.emit({ t: 'ready', id: 'p2', name: '친구', ready: true, host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: [two[0], { ...two[1], ready: true }], serverTime: 1200 });
  assert.equal(net.players.find((x) => x.id === 'p2').ready, true);

  ws.emit({ t: 'settings', mode: 'versus', stage: 11, playMode: 'practice', host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, serverTime: 1300 });
  assert.equal(net.mode, 'versus');
  assert.equal(net.stage, 11);
  assert.equal(net.playMode, 'practice');

  ws.emit({ t: 'start', startAt: 999999, countdownMs: 3000, mode: 'versus', stage: 11, playMode: 'practice', host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, by: 'host', byId: 'p1', serverTime: 1400 });
  assert.equal(net.state, 'countdown');
  assert.equal(net.startAt, 999999);
  assert.equal(net.countdownMs, 3000);

  ws.emit({ t: 'cancel', by: 'p1', host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, serverTime: 1500 });
  assert.equal(net.state, 'lobby');
  assert.equal(net.startAt, 0);

  ws.emit({ t: 'room', code: 'K7M2Q', mode: 'versus', stage: 11, playMode: 'practice', state: 'playing', startAt: 999999, autoStart: false, host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, serverTime: 1600 });
  assert.equal(net.state, 'playing');

  ws.emit({ t: 'result', id: 'p2', name: '친구', result: { score: 100, accuracy: 90, maxCombo: 5, rank: 'A', pass: true, egg: false, stats: { perfect: 5, good: 2, meh: 0, miss: 0 }, total: 7 }, done: 1, count: 2, maxPlayers: 4, label: '2/4', serverTime: 1700 });
  assert.equal(net.lastResult.id, 'p2');

  const finishedEvents = [];
  net.on('finished', (f) => finishedEvents.push(f));
  ws.emit({ t: 'finished', code: 'K7M2Q', mode: 'versus', stage: 11, playMode: 'practice', count: 2, maxPlayers: 4, label: '2/4', players: [], ranking: [{ place: 1, id: 'p2', name: '친구', score: 100, accuracy: 90, maxCombo: 5 }], winner: 'p2', team: null, serverTime: 1800 });
  assert.equal(net.state, 'results');
  assert.equal(net.finished.winner, 'p2');
  assert.equal(finishedEvents.length, 1);

  ws.emit({ t: 'rematch', by: 'p1', host: 'p1', hostId: 'p1', count: 2, maxPlayers: 4, label: '2/4', players: two, serverTime: 1900 });
  assert.equal(net.state, 'lobby');
  assert.equal(net.finished, null);

  // 방장 변경
  ws.emit({ t: 'host', host: 'p2', hostId: 'p2', count: 1, maxPlayers: 4, label: '1/4', players: [two[1]], serverTime: 2000 });
  assert.equal(net.host, 'p2');
  assert.equal(net.isHost, false);
  assert.equal(net.count, 1);
  assert.equal(net.label, '1/4');
});

test('welcome 전 오류(room_full)나 소켓 종료면 connect 가 거절된다', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '친구' });
  const p = net.connectRoom({ code: 'FULL1' });
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit({ t: 'error', code: 'room_full', message: '가득 참' });
  ws.close(1006, 'full');
  await assert.rejects(p, /room_full/);

  const net2 = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '친구' });
  const p2 = net2.connectRoom({ code: 'FULL1' });
  FakeWS.last.close(1006, 'no');
  await assert.rejects(p2, /closed/);
});

test('send 도우미 메서드가 올바른 JSON 을 보내고, ping/pong 로 latency 를 잰다', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '선우' });
  const p = net.connectRoom({ code: 'K7M2Q' });
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(roomWelcome);
  await p;
  ws.sent.length = 0;

  assert.equal(net.sendReady(true), true);
  assert.equal(net.sendSettings({ stage: 5 }), true);
  assert.equal(net.sendStart(), true);
  assert.equal(net.sendCancel(), true);
  assert.equal(net.sendHit({ judge: 'PERFECT', btn: 'A', combo: 1, score: 10, accuracy: 100 }), true);
  assert.equal(net.sendState({ combo: 2 }), true);
  assert.equal(net.sendEmote('굿'), true);
  assert.equal(net.sendResult({ score: 10, accuracy: 100, maxCombo: 1, stats: { perfect: 1, good: 0, meh: 0, miss: 0 }, total: 1 }), true);
  assert.equal(net.sendRematch(), true);
  const sent = ws.sentJSON();
  assert.deepEqual(sent.map((m) => m.t), ['ready', 'settings', 'start', 'cancel', 'hit', 'state', 'emote', 'result', 'rematch']);
  assert.deepEqual(sent[0], { t: 'ready', ready: true });
  assert.deepEqual(sent[1], { t: 'settings', stage: 5 });
  assert.equal(sent[4].judge, 'PERFECT');

  ws.sent.length = 0;
  net.ping();
  assert.equal(ws.sent[0], '{"t":"ping"}');
  ws.emit({ t: 'pong' });
  assert.equal(typeof net.latency, 'number');
  assert.ok(net.latency >= 0);

  // close → leave 보내고 1000 으로 닫음
  ws.sent.length = 0;
  net.close();
  assert.deepEqual(ws.sentJSON()[0], { t: 'leave' });
  assert.equal(ws.closed.code, 1000);
  assert.equal(net.myId, null);
  assert.equal(net.send({ t: 'hit' }), false);
});

test('message 이벤트가 모든 서버 메시지를 순서대로 전달한다', async () => {
  const net = new RhythmNet({ base: 'wss://rhythm.example.workers.dev', nick: '선우' });
  const got = [];
  net.on('message', (m) => got.push(m.t));
  const p = net.connectRoom({ code: 'K7M2Q' });
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(roomWelcome);
  await p;
  ws.emit({ t: 'hit', id: 'p2', name: '친구', judge: 'PERFECT', btn: 'A', combo: 1, score: 10, accuracy: 100, ts: 1 });
  ws.emit({ t: 'pong' });
  assert.deepEqual(got, ['welcome', 'hit', 'pong']);
});
