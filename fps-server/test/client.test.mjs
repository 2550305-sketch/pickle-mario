import test from 'node:test';
import assert from 'node:assert/strict';

// 브라우저 WebSocket 대신 가짜 소켓을 끼워 넣고 클라이언트 도우미를 검사합니다.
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

const { CloudNet, makeRoomCode } = await import('../client/net-cloudflare.js');

const welcome = {
  t: 'welcome',
  id: 'p2',
  code: 'K7M2Q',
  role: 'guest',
  host: 'p1',
  roster: [{ id: 'p1', name: '선우', team: 0, host: true }, { id: 'p2', name: '친구', team: 1, host: false }],
  opt: '1v1',
  map: null,
  max: 8,
  server: 'pickle-fps-server'
};

test('makeRoomCode 는 헷갈리는 글자 없이 5자리를 만든다', () => {
  for (let i = 0; i < 200; i++) {
    const code = makeRoomCode();
    assert.equal(code.length, 5);
    assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
  }
});

test('connect 는 welcome 을 받으면 풀리고 방 정보를 채운다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev/', room: 'k7m2q', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  assert.match(ws.url, /^wss:\/\/fps\.example\.workers\.dev\/ws\?room=K7M2Q&nick=/);

  ws.fireOpen();
  assert.deepEqual(ws.sentJSON()[0], { t: 'hello', name: '친구' });

  ws.emit(welcome);
  await p;

  assert.equal(net.id, 'p2');
  assert.equal(net.host, 'p1');
  assert.equal(net.isHost, false);
  assert.equal(net.room, 'K7M2Q');
  assert.equal(net.roster.length, 2);
  assert.equal(net.state, 'ready');
});

test('welcome 이 오기 전에 닫히면 connect 가 거절된다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  FakeWS.last.close(1006, 'no');
  await assert.rejects(p, /closed/);
});

test('room_full 오류면 connect 가 거절된다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit({ t: 'error', code: 'room_full', message: '방이 가득 찼어요' });
  await assert.rejects(p, /room_full/);
});

test('join/leave/host 메시지가 로스터와 방장을 갱신한다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(welcome);
  await p;

  ws.emit({ t: 'join', id: 'p3', name: '셋째', roster: [...welcome.roster, { id: 'p3', name: '셋째', host: false }], hostId: 'p1' });
  assert.equal(net.roster.length, 3);

  ws.emit({ t: 'leave', id: 'p3', roster: welcome.roster, hostId: 'p1', players: 2 });
  assert.equal(net.roster.length, 2);

  ws.emit({ t: 'host', hostId: 'p2', roster: welcome.roster });
  assert.equal(net.host, 'p2');
  assert.equal(net.isHost, true);
});

test('ping 은 자동 응답 문자열을 보내고 pong 까지의 시간을 잰다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(welcome);
  await p;
  ws.sent.length = 0;

  net.ping();
  assert.equal(ws.sent[0], '{"t":"ping"}');
  ws.emit({ t: 'pong' });
  assert.equal(typeof net.latency, 'number');
  assert.ok(net.latency >= 0);
});

test('send 는 JSON 으로 보내고, 끊긴 뒤에는 조용히 false', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(welcome);
  await p;
  ws.sent.length = 0;

  assert.equal(net.send({ t: 'st', x: 1, z: 2 }), true);
  assert.deepEqual(ws.sentJSON()[0], { t: 'st', x: 1, z: 2 });

  ws.readyState = 3;
  assert.equal(net.send({ t: 'st' }), false);
});

test('close 는 leave 를 보내고 소켓을 닫는다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(welcome);
  await p;
  ws.sent.length = 0;

  net.close();
  assert.deepEqual(ws.sentJSON()[0], { t: 'leave' });
  assert.equal(ws.closed.code, 1000);
  assert.equal(net.id, null);
});

test('메시지/상태 이벤트가 전달된다', async () => {
  const net = new CloudNet({ base: 'wss://fps.example.workers.dev', room: 'ABCD', nick: '친구' });
  const got = [];
  const statuses = [];
  net.on('message', (m) => got.push(m.t));
  net.on('status', (text, kind) => statuses.push([text, kind]));

  const p = net.connect();
  const ws = FakeWS.last;
  ws.fireOpen();
  ws.emit(welcome);
  ws.emit({ t: 'st', id: 'p1', x: 0, z: 0 });
  await p;

  assert.ok(got.includes('welcome'));
  assert.ok(got.includes('st'));
  assert.ok(statuses.length > 0);
});
