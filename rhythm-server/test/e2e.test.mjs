// 실제 workerd(Miniflare)에서 도는 통합(e2e) 테스트 — 진짜 WebSocket 클라이언트로 확인합니다.
//   node --test test/e2e.test.mjs
//
// 빠른 검증을 위해 이 파일은 짧은 시간 설정(COUNTDOWN_MS 600, QUICK_FILL_MS 800, AUTO_GRACE_MS 600)으로
// Miniflare 를 띄웁니다. 마지막 테스트에서는 wrangler.jsonc 기본값(3000/10000/4000)도 확인합니다.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Miniflare } from 'miniflare';

let mf;
let BASE;
let WS_BASE;

function makeMf(bindings) {
  return new Miniflare({
    modules: true,
    scriptPath: 'src/index.js',
    compatibilityDate: '2025-09-01',
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'], fallthrough: true }],
    durableObjects: { ROOM: 'RhythmRoom', MATCH: 'MatchMaker' },
    bindings,
    host: '127.0.0.1',
    port: 0
  });
}

before(async () => {
  mf = makeMf({ COUNTDOWN_MS: '600', QUICK_FILL_MS: '800', AUTO_GRACE_MS: '600' });
  const url = await mf.ready;
  BASE = url.toString().replace(/\/$/, '');
  WS_BASE = BASE.replace(/^http/, 'ws');
});

after(async () => {
  if (mf) await mf.dispose();
});

/** WebSocket 연결 + 받은 메시지를 모아 두는 도우미. */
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
      /** 아직 매칭되지 않은(match 에 맞는) 메시지가 inbox 에 있으면 즉시, 없으면 새로 올 때까지 기다립니다. */
      next(match, ms = 4000) {
        const found = inbox.find(match);
        if (found) return Promise.resolve(found);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('timeout waiting for message; inbox=' + JSON.stringify(inbox.map((m) => m.t)))), ms);
          waiters.push({ match, resolve: res, timer });
        });
      },
      mark() { return inbox.length; },
      /** mark() 이후에 새로 온 메시지 중 조건에 맞는 것을 기다립니다. */
      after(mark, match, ms = 4000) {
        const slice = inbox.slice(mark);
        const found = slice.find(match);
        if (found) return Promise.resolve(found);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('timeout waiting for message after mark; new=' + JSON.stringify(slice.map((m) => m.t)))), ms);
          waiters.push({
            match: (m) => inbox.indexOf(m) >= mark && match(m),
            resolve: res, timer
          });
        });
      },
      close() { try { ws.close(); } catch (_) {} }
    }));
    ws.on('error', reject);
  });
}

const isT = (t) => (m) => m && m.t === t;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('e2e health: workerd 에서 /health 200 + CORS + 정원 4', async () => {
  const res = await fetch(BASE + '/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'pickle-rhythm-server');
  assert.equal(body.version, '1.0.0');
  assert.equal(body.maxPlayers, 4);
});

test('e2e 친구 방: 코드 생성 → 2명 입장(1/4→2/4) → 준비 → 방장 시작(0.6초 카운트다운) → hit 중계 → coop 결과 → rematch', async () => {
  // 방 만들기 (stage 3, coop)
  const a = await open('/ws?mode=coop&stage=3&nick=' + encodeURIComponent('선우'));
  const wa = await a.next(isT('welcome'));
  assert.equal(wa.context, 'room');
  assert.equal(wa.id, 'p1');
  assert.equal(wa.isHost, true);
  assert.equal(wa.mode, 'coop');
  assert.equal(wa.stage, 3);
  assert.equal(wa.count, 1);
  assert.equal(wa.maxPlayers, 4);
  assert.equal(wa.label, '1/4');
  const code = wa.code;
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);

  // HTTP 방 상태
  const st1 = await (await fetch(`${BASE}/rooms/${code}`)).json();
  assert.equal(st1.ok, true);
  assert.equal(st1.code, code);
  assert.equal(st1.count, 1);
  assert.equal(st1.label, '1/4');

  // 친구 입장
  const aMark = a.mark();
  const b = await open(`/ws?code=${code}&nick=` + encodeURIComponent('친구'));
  const wb = await b.next(isT('welcome'));
  assert.equal(wb.id, 'p2');
  assert.equal(wb.isHost, false);
  assert.equal(wb.count, 2);
  assert.equal(wb.label, '2/4');
  const joinMsg = await a.after(aMark, isT('join'));
  assert.equal(joinMsg.id, 'p2');
  assert.equal(joinMsg.name, '친구');
  assert.equal(joinMsg.count, 2);
  assert.equal(joinMsg.label, '2/4');
  assert.equal(joinMsg.maxPlayers, 4);

  // 준비
  const aMark2 = a.mark();
  b.send({ t: 'ready', ready: true });
  const readyAtA = await a.after(aMark2, isT('ready'));
  assert.equal(readyAtA.id, 'p2');
  assert.equal(readyAtA.ready, true);

  // 게스트는 시작 불가
  const bMark = b.mark();
  b.send({ t: 'start' });
  const err = await b.after(bMark, (m) => m.t === 'error');
  assert.equal(err.code, 'not_host');

  // 방장 시작 → 둘 다 start (startAt 은 서버 시각 + 0.6초)
  const aMark3 = a.mark();
  const bMark2 = b.mark();
  a.send({ t: 'start' });
  const startA = await a.after(aMark3, isT('start'));
  const startB = await b.after(bMark2, isT('start'));
  assert.equal(startA.startAt, startB.startAt);
  assert.equal(startA.countdownMs, 600);
  assert.equal(startA.count, 2);
  assert.equal(startA.label, '2/4');
  assert.equal(startA.by, 'host');
  assert.ok(startA.startAt - startA.serverTime > 400 && startA.startAt - startA.serverTime <= 650);

  // 카운트다운이 끝나면 서버 Alarm 이 자동으로 room(state:playing) 을 보낸다
  const roomPlaying = await a.next((m) => m.t === 'room' && m.state === 'playing', 2500);
  assert.equal(roomPlaying.count, 2);
  assert.equal(roomPlaying.label, '2/4');
  assert.equal(roomPlaying.mode, 'coop');
  assert.equal(roomPlaying.stage, 3);
  assert.ok(roomPlaying.serverTime >= startA.startAt - 50, 'startAt 이후에 playing 이 된다');
  const st2 = await (await fetch(`${BASE}/rooms/${code}`)).json();
  assert.equal(st2.state, 'playing');
  assert.equal(st2.count, 2);
  assert.equal(st2.label, '2/4');

  // hit 중계 (사칭 id/name 무시)
  const aMark4 = a.mark();
  const bMark3 = b.mark();
  b.send({ t: 'hit', id: 'p1', name: '가짜', judge: 'perfect', btn: 'b', combo: 4, score: 444, accuracy: 97.25, cueId: 2 });
  const hitAtA = await a.after(aMark4, isT('hit'));
  assert.equal(hitAtA.id, 'p2');
  assert.equal(hitAtA.name, '친구');
  assert.equal(hitAtA.judge, 'PERFECT');
  assert.equal(hitAtA.btn, 'B');
  assert.equal(hitAtA.combo, 4);
  assert.equal(hitAtA.score, 444);
  assert.equal(hitAtA.accuracy, 97.3);
  assert.equal(typeof hitAtA.ts, 'number');

  a.send({ t: 'hit', judge: 'GOOD', btn: 'a', combo: 2, score: 200, accuracy: 85.0 });
  // b 는 자기 hit(bMark3 이후 첫 hit, id p2)도 받으므로, a(p1)의 hit 을 조건으로 기다립니다.
  const hitAtB = await b.after(bMark3, (m) => m.t === 'hit' && m.id === 'p1');
  assert.equal(hitAtB.id, 'p1');
  assert.equal(hitAtB.judge, 'GOOD');
  assert.equal(hitAtB.btn, 'A');

  // 결과 → coop team 집계
  const aMark5 = a.mark();
  const bMark4 = b.mark();
  a.send({ t: 'result', score: 900, accuracy: 90, maxCombo: 30, stats: { perfect: 25, good: 5, meh: 0, miss: 0 }, total: 30, egg: true });
  const resB = await b.after(bMark4, isT('result'));
  assert.equal(resB.id, 'p1');
  assert.equal(resB.done, 1);
  assert.equal(resB.label, '2/4');
  b.send({ t: 'result', score: 700, accuracy: 80, maxCombo: 20, stats: { perfect: 20, good: 6, meh: 2, miss: 2 }, total: 30 });
  const finA = await a.after(aMark5, isT('finished'));
  const finB = await b.after(bMark4, isT('finished'));
  assert.equal(finA.mode, 'coop');
  assert.equal(finA.stage, 3);
  assert.equal(finA.count, 2);
  assert.equal(finA.label, '2/4');
  assert.equal(finA.winner, null);
  assert.equal(finA.team.score, 1600);
  assert.equal(finA.team.accuracy, 85);
  assert.equal(finA.team.grade, 'A');
  assert.equal(finA.team.cleared, true);
  assert.equal(finA.team.maxCombo, 50);
  assert.deepEqual(finA.team.stats, { perfect: 45, good: 11, meh: 2, miss: 2 });
  assert.equal(finA.ranking[0].id, 'p1');
  assert.deepEqual(finB.ranking, finA.ranking);

  // 다시 하기
  const bMark5 = b.mark();
  a.send({ t: 'rematch' });
  const rm = await b.after(bMark5, isT('rematch'));
  assert.equal(rm.by, 'p1');
  const roomLobby = await b.after(bMark5, (m) => m.t === 'room' && m.state === 'lobby');
  assert.equal(roomLobby.state, 'lobby');

  a.close(); b.close();
  await sleep(150);
  const st3 = await (await fetch(`${BASE}/rooms/${code}`)).json();
  assert.equal(st3.count, 0);
  assert.equal(st3.label, '0/4');
});

test('e2e 온라인 매치(coop, 2명): queue 1/4 → 2/4 → 타이머 매칭(matched) → 같은 방 코드로 자동 시작 → 결과', async () => {
  const a = await open('/ws?match=quick&mode=coop&nick=' + encodeURIComponent('선우'));
  const wa = await a.next(isT('welcome'));
  assert.equal(wa.context, 'queue');
  assert.equal(wa.label, '1/4');
  const q1 = await a.next((m) => m.t === 'queue' && m.count === 1);
  assert.equal(q1.maxPlayers, 4);
  assert.equal(q1.label, '1/4');
  assert.equal(q1.need, 3);

  // HTTP 대기열 상태도 1/4
  const qs1 = await (await fetch(`${BASE}/match/queue?mode=coop`)).json();
  assert.equal(qs1.ok, true);
  assert.equal(qs1.count, 1);
  assert.equal(qs1.maxPlayers, 4);
  assert.equal(qs1.label, '1/4');

  const b = await open('/ws?match=quick&mode=coop&nick=' + encodeURIComponent('친구'));
  await b.next(isT('welcome'));
  const q2a = await a.next((m) => m.t === 'queue' && m.count === 2);
  const q2b = await b.next((m) => m.t === 'queue' && m.count === 2);
  assert.equal(q2a.label, '2/4');
  assert.equal(q2a.maxPlayers, 4);
  assert.equal(q2a.need, 2);
  assert.equal(q2b.label, '2/4');
  const qs2 = await (await fetch(`${BASE}/match/queue?mode=coop`)).json();
  assert.equal(qs2.label, '2/4');

  // 타이머(0.8초) 후 매칭
  const ma = await a.next(isT('matched'), 3000);
  const mb = await b.next(isT('matched'), 3000);
  assert.equal(ma.code, mb.code);
  assert.match(ma.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
  assert.equal(ma.mode, 'coop');
  assert.ok(Number.isInteger(ma.stage) && ma.stage >= 1 && ma.stage <= 11, `stage=${ma.stage}`);
  assert.equal(ma.count, 2);
  assert.equal(ma.maxPlayers, 4);
  assert.equal(ma.label, '2/4');
  assert.equal(ma.playMode, 'real');

  // 매칭된 방 코드로 재접속 → 자동 시작(by auto)
  const ra = await open(`/ws?code=${ma.code}&nick=` + encodeURIComponent('선우'));
  const w1 = await ra.next(isT('welcome'));
  assert.equal(w1.autoStart, true);
  assert.equal(w1.mode, 'coop');
  assert.equal(w1.stage, ma.stage);
  assert.equal(w1.label, '1/4');
  const rb = await open(`/ws?code=${ma.code}&nick=` + encodeURIComponent('친구'));
  await rb.next(isT('welcome'));

  const s1 = await ra.next(isT('start'), 3000);
  const s2 = await rb.next(isT('start'), 3000);
  assert.equal(s1.by, 'auto');
  assert.equal(s2.by, 'auto');
  assert.equal(s1.count, 2);
  assert.equal(s1.maxPlayers, 4);
  assert.equal(s1.label, '2/4');
  assert.equal(s1.countdownMs, 600);
  assert.equal(s1.startAt, s2.startAt);
  assert.equal(s1.mode, 'coop');
  assert.equal(s1.stage, ma.stage);

  await sleep(750);
  const bMark = rb.mark();
  ra.send({ t: 'hit', judge: 'PERFECT', btn: 'A', combo: 1, score: 100, accuracy: 100 });
  const hit = await rb.after(bMark, isT('hit'));
  assert.equal(hit.id, 'p1');
  assert.equal(hit.judge, 'PERFECT');

  const aMark = ra.mark();
  ra.send({ t: 'result', score: 1000, accuracy: 95, maxCombo: 40, stats: { perfect: 38, good: 2, meh: 0, miss: 0 }, total: 40 });
  rb.send({ t: 'result', score: 800, accuracy: 75, maxCombo: 25, stats: { perfect: 25, good: 10, meh: 3, miss: 2 }, total: 40 });
  const fin = await ra.after(aMark, isT('finished'), 3000);
  assert.equal(fin.mode, 'coop');
  assert.equal(fin.count, 2);
  assert.equal(fin.label, '2/4');
  assert.equal(fin.team.score, 1800);
  assert.equal(fin.team.accuracy, 85);
  assert.equal(fin.team.grade, 'A');
  assert.equal(fin.team.cleared, true);

  // 대기열 상태는 다시 0/4
  const qs3 = await (await fetch(`${BASE}/match/queue?mode=coop`)).json();
  assert.equal(qs3.count, 0);
  assert.equal(qs3.label, '0/4');

  ra.close(); rb.close();
});

test('e2e 온라인 매치(versus, 4명): 4/4 가 차면 즉시 매칭 → 4명 자동 시작 → 실시간 점수 경쟁 → 순위/우승자', async () => {
  const names = ['선우', '친구', '셋째', '넷째'];
  const clients = [];
  for (let i = 0; i < 4; i++) {
    const c = await open('/ws?match=quick&mode=versus&nick=' + encodeURIComponent(names[i]));
    await c.next(isT('welcome'));
    clients.push(c);
  }
  // 4번째가 들어오자마자 모두 4/4 queue 를 받고 matched
  for (const c of clients) {
    const q4 = await c.next((m) => m.t === 'queue' && m.count === 4 && m.label === '4/4');
    assert.equal(q4.maxPlayers, 4);
  }
  const matched = [];
  for (const c of clients) matched.push(await c.next(isT('matched'), 3000));
  const code = matched[0].code;
  for (const m of matched) {
    assert.equal(m.code, code);
    assert.equal(m.mode, 'versus');
    assert.equal(m.count, 4);
    assert.equal(m.maxPlayers, 4);
    assert.equal(m.label, '4/4');
    assert.ok(m.stage >= 1 && m.stage <= 11);
  }

  // 4명 재접속 → 4/4 자동 시작
  const rooms = [];
  for (let i = 0; i < 4; i++) {
    const r = await open(`/ws?code=${code}&nick=` + encodeURIComponent(names[i]));
    const w = await r.next(isT('welcome'));
    assert.equal(w.label, `${i + 1}/4`);
    rooms.push(r);
  }
  const starts = [];
  for (const r of rooms) starts.push(await r.next(isT('start'), 3000));
  for (const s of starts) {
    assert.equal(s.by, 'auto');
    assert.equal(s.count, 4);
    assert.equal(s.maxPlayers, 4);
    assert.equal(s.label, '4/4');
    assert.equal(s.mode, 'versus');
    assert.equal(s.startAt, starts[0].startAt);
  }

  await sleep(750);
  // 실시간 hit/state 중계: 1번이 보내면 나머지가 받는다
  const mark = rooms[1].mark();
  rooms[0].send({ t: 'hit', judge: 'PERFECT', btn: 'C', combo: 12, score: 1200, accuracy: 99.1 });
  const relay = await rooms[1].after(mark, isT('hit'));
  assert.equal(relay.id, 'p1');
  assert.equal(relay.btn, 'C');
  assert.equal(relay.combo, 12);

  // 각자 결과 제출 (점수 100/400/300/200) → 순위 p2 > p3 > p4 > p1
  const scores = [100, 400, 300, 200];
  const accs = [70, 96, 88, 81];
  const mark0 = rooms[0].mark();
  for (let i = 0; i < 4; i++) {
    rooms[i].send({
      t: 'result', score: scores[i], accuracy: accs[i], maxCombo: 10 + i,
      stats: { perfect: 10 + i, good: 2, meh: 1, miss: 1 }, total: 14 + i
    });
  }
  const fin = await rooms[0].after(mark0, isT('finished'), 4000);
  assert.equal(fin.mode, 'versus');
  assert.equal(fin.count, 4);
  assert.equal(fin.label, '4/4');
  assert.equal(fin.team, null);
  assert.equal(fin.winner, 'p2');
  assert.deepEqual(fin.ranking.map((r) => r.id), ['p2', 'p3', 'p4', 'p1']);
  assert.deepEqual(fin.ranking.map((r) => r.score), [400, 300, 200, 100]);
  assert.equal(fin.ranking[0].accuracy, 96);
  assert.equal(fin.players.find((p) => p.id === 'p1').rank, 'B'); // 70 → B
  assert.equal(fin.players.find((p) => p.id === 'p2').rank, 'S'); // 96 → S

  // 방장(p1) rematch → 모두 lobby 로
  const mark3 = rooms[3].mark();
  rooms[0].send({ t: 'rematch' });
  const rm = await rooms[3].after(mark3, isT('rematch'));
  assert.equal(rm.by, 'p1');
  const lobby = await rooms[3].after(mark3, (m) => m.t === 'room' && m.state === 'lobby');
  assert.equal(lobby.label, '4/4');

  for (const r of rooms) r.close();
});

test('e2e 기본 설정(wrangler.jsonc 값): 카운트다운 3000ms, 빠른 매칭 대기 10000ms', async () => {
  const mfDefault = makeMf({ COUNTDOWN_MS: '3000', QUICK_FILL_MS: '10000', AUTO_GRACE_MS: '4000' });
  try {
    const base = (await mfDefault.ready).toString().replace(/\/$/, '');
    const health = await (await fetch(base + '/health')).json();
    assert.equal(health.maxPlayers, 4);

    // 친구 방 시작 → countdownMs 3000, startAt ≈ serverTime + 3000
    const res = await fetch(base + '/rooms/DEF01');
    assert.equal(res.status, 200);
    const wsBase = base.replace(/^http/, 'ws');
    const w = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsBase + '/ws?mode=coop&stage=1&nick=A');
      const inbox = [];
      ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        inbox.push(m);
        if (m.t === 'welcome') { ws.send(JSON.stringify({ t: 'start' })); }
        if (m.t === 'start') resolve({ ws, start: m });
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error('timeout default')), 4000);
    });
    assert.equal(w.start.countdownMs, 3000);
    assert.equal(w.start.label, '1/4');
    assert.ok(w.start.startAt - w.start.serverTime > 2800 && w.start.startAt - w.start.serverTime <= 3100);

    // 빠른 매칭 대기열: fillAt ≈ now + 10000
    const q = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsBase + '/ws?match=quick&mode=coop&nick=B');
      ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        if (m.t === 'queue') resolve({ ws, queue: m });
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error('timeout queue default')), 4000);
    });
    assert.equal(q.queue.label, '1/4');
    assert.ok(q.queue.fillAt - q.queue.serverTime > 9500 && q.queue.fillAt - q.queue.serverTime <= 10100);
    q.ws.close();
    w.ws.close();
  } finally {
    await mfDefault.dispose();
  }
});
