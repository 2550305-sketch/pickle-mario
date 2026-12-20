// 배포된(또는 로컬 Miniflare) Worker 를 실제 WebSocket 클라이언트 2~4명으로 검증합니다.
//
//   node scripts/verify-live.mjs https://pickle-rhythm-server.2550305.workers.dev
//   BASE_URL=http://127.0.0.1:8793 node scripts/verify-live.mjs        (로컬 serve-local)
//
// 확인 항목:
//   1) /health 200 + service/version/정원 4
//   2) 친구 방: 생성(코드 5자리) → 입장(1/4→2/4) → 방장 시작(startAt 서버시각+3초) → playing →
//              hit 중계 → coop 결과 집계 → rematch
//   3) 온라인 매치 coop 2명: queue 1/4 → 2/4 → matched(타이머) → 자동 시작 → hit → finished
//   4) 온라인 매치 versus 4명: 4/4 즉시 matched → 자동 시작 → result → 순위/우승자
//
// 이 스크립트는 게임 룰(클라이언트)과 무관하게 서버 프로토콜만 검사합니다.

import WebSocket from 'ws';

const BASE = String(process.argv[2] || process.env.BASE_URL || process.env.RHYTHM_BASE || '').replace(/\/+$/, '');
if (!BASE) {
  console.error('사용법: node scripts/verify-live.mjs <https://워커주소>');
  process.exit(2);
}
const WS_BASE = BASE.replace(/^http/, 'ws');

let passed = 0;
let failed = 0;
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? ' — ' + extra : ''}`); }
}

function open(path) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_BASE + path);
    const inbox = [];
    const waiters = [];
    ws.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(String(data)); } catch (_) { return; }
      inbox.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].match(msg) && waiters[i].from <= inbox.length - 1) {
          const w = waiters.splice(i, 1)[0];
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });
    ws.on('open', () => resolve({
      ws, inbox,
      send(obj) { ws.send(JSON.stringify(obj)); },
      mark() { return inbox.length; },
      next(match, ms = 5000, from = 0) {
        const found = inbox.slice(from).find(match);
        if (found) return Promise.resolve(found);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('timeout; t=' + JSON.stringify(inbox.map((m) => m.t)))), ms);
          waiters.push({ match, resolve: res, timer, from });
        });
      },
      close() { try { ws.close(); } catch (_) {} }
    }));
    ws.on('error', reject);
  });
}
const isT = (t) => (m) => m && m.t === t;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('대상:', BASE);

  // 1) health
  console.log('\n[1] /health');
  const hr = await fetch(BASE + '/health');
  const health = await hr.json();
  ok('HTTP 200 + CORS', hr.status === 200 && hr.headers.get('access-control-allow-origin') === '*');
  ok('service=pickle-rhythm-server, maxPlayers=4', health.ok === true && health.service === 'pickle-rhythm-server' && health.maxPlayers === 4, JSON.stringify(health).slice(0, 160));
  ok('리더보드 엔드포인트 없음', !/leaderboard/i.test(JSON.stringify(health)));

  // 2) 친구 방 (coop, 2명)
  console.log('\n[2] 친구 방 생성→입장→시작→hit→coop 결과→rematch');
  const a = await open('/ws?mode=coop&stage=3&nick=' + encodeURIComponent('선우'));
  const wa = await a.next(isT('welcome'));
  ok('방 생성: 5자리 코드 + 1/4 + 방장', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/.test(wa.code) && wa.label === '1/4' && wa.maxPlayers === 4 && wa.isHost === true, `code=${wa.code} label=${wa.label}`);
  const code = wa.code;

  const aMark = a.mark();
  const b = await open(`/ws?code=${code}&nick=` + encodeURIComponent('친구'));
  const wb = await b.next(isT('welcome'));
  ok('친구 입장: 2/4', wb.label === '2/4' && wb.count === 2 && wb.isHost === false, `label=${wb.label}`);
  const join = await a.next(isT('join'), 3000, aMark);
  ok('방장에게 join(count=2, label=2/4)', join.id === 'p2' && join.count === 2 && join.label === '2/4' && join.maxPlayers === 4);

  const st = await (await fetch(`${BASE}/rooms/${code}`)).json();
  ok('GET /rooms/:code → count 2, label 2/4', st.count === 2 && st.maxPlayers === 4 && st.label === '2/4');

  const aMark2 = a.mark(); const bMark = b.mark();
  b.send({ t: 'ready', ready: true });
  const rd = await a.next(isT('ready'), 3000, aMark2);
  ok('ready 브로드캐스트', rd.id === 'p2' && rd.ready === true && rd.label === '2/4');

  a.send({ t: 'start' });
  const sA = await a.next(isT('start'), 3000, aMark2);
  const sB = await b.next(isT('start'), 3000, bMark);
  const expectedCd = sA.countdownMs;
  ok('start: 둘 다 같은 startAt, 3초 카운트다운', sA.startAt === sB.startAt && sA.countdownMs === 3000 && sA.label === '2/4', `countdownMs=${sA.countdownMs}`);
  await a.next((m) => m.t === 'room' && m.state === 'playing', expectedCd + 2500, aMark2);
  ok('카운트다운 후 자동 playing', true);

  const aMark3 = a.mark(); const bMark2 = b.mark();
  b.send({ t: 'hit', id: 'p1', name: '가짜', judge: 'perfect', btn: 'b', combo: 4, score: 444, accuracy: 97.25, cueId: 2 });
  const hit = await a.next(isT('hit'), 3000, aMark3);
  ok('hit 중계: judge/btn 정규화, id 사칭 차단', hit.id === 'p2' && hit.name === '친구' && hit.judge === 'PERFECT' && hit.btn === 'B' && hit.combo === 4 && hit.score === 444 && hit.accuracy === 97.3 && typeof hit.ts === 'number', JSON.stringify(hit));

  const aMark4 = a.mark();
  a.send({ t: 'result', score: 900, accuracy: 90, maxCombo: 30, stats: { perfect: 25, good: 5, meh: 0, miss: 0 }, total: 30, egg: true });
  await b.next((m) => m.t === 'result' && m.id === 'p1', 3000, bMark2);
  b.send({ t: 'result', score: 700, accuracy: 80, maxCombo: 20, stats: { perfect: 20, good: 6, meh: 2, miss: 2 }, total: 30 });
  const fin = await a.next(isT('finished'), 3000, aMark4);
  ok('coop finished: team.score 1600·accuracy 85·cleared', fin.mode === 'coop' && fin.winner === null && fin.team.score === 1600 && fin.team.accuracy === 85 && fin.team.grade === 'A' && fin.team.cleared === true && fin.team.maxCombo === 50, JSON.stringify(fin.team));

  const bMark3 = b.mark();
  a.send({ t: 'rematch' });
  const rm = await b.next(isT('rematch'), 3000, bMark3);
  ok('rematch → lobby', rm.by === 'p1' && rm.label === '2/4');
  a.close(); b.close();
  await sleep(200);

  // 3) 온라인 매치 coop (2명, 타이머 매칭)
  console.log('\n[3] 온라인 매치 coop 2명: 1/4 → 2/4 → matched → 자동 시작 → finished');
  const qa = await open('/ws?match=quick&mode=coop&nick=' + encodeURIComponent('선우'));
  const qwa = await qa.next(isT('welcome'));
  ok('대기열 welcome: context=queue, 1/4', qwa.context === 'queue' && qwa.label === '1/4' && qwa.maxPlayers === 4);
  const q1 = await qa.next((m) => m.t === 'queue' && m.count === 1, 3000);
  ok('queue 1/4 (count·maxPlayers·label)', q1.label === '1/4' && q1.maxPlayers === 4 && q1.need === 3);
  const qs = await (await fetch(`${BASE}/match/queue?mode=coop`)).json();
  ok('GET /match/queue?mode=coop → 1/4', qs.count === 1 && qs.label === '1/4' && qs.maxPlayers === 4);

  const qb = await open('/ws?match=quick&mode=coop&nick=' + encodeURIComponent('친구'));
  await qb.next(isT('welcome'));
  const q2a = await qa.next((m) => m.t === 'queue' && m.count === 2, 3000);
  const q2b = await qb.next((m) => m.t === 'queue' && m.count === 2, 3000);
  ok('2/4 브로드캐스트 (둘 다)', q2a.label === '2/4' && q2b.label === '2/4' && q2b.maxPlayers === 4);

  const ma = await qa.next(isT('matched'), 14000);
  const mb = await qb.next(isT('matched'), 3000);
  ok('matched: 같은 방 코드, mode=coop, stage 1~11, 2/4', ma.code === mb.code && ma.mode === 'coop' && ma.stage >= 1 && ma.stage <= 11 && ma.count === 2 && ma.label === '2/4' && ma.maxPlayers === 4, JSON.stringify(ma).slice(0, 200));
  const qcode = ma.code;

  const r1 = await open(`/ws?code=${qcode}&nick=` + encodeURIComponent('선우'));
  const rw1 = await r1.next(isT('welcome'));
  ok('매칭 방 입장: autoStart=true, 같은 stage', rw1.autoStart === true && rw1.stage === ma.stage && rw1.mode === 'coop');
  const r2 = await open(`/ws?code=${qcode}&nick=` + encodeURIComponent('친구'));
  await r2.next(isT('welcome'));
  const st1 = await r1.next(isT('start'), 5000);
  const st2 = await r2.next(isT('start'), 5000);
  ok('자동 시작(by=auto, 3초 카운트다운, 2/4)', st1.by === 'auto' && st2.by === 'auto' && st1.countdownMs === 3000 && st1.label === '2/4' && st1.startAt === st2.startAt);
  await r1.next((m) => m.t === 'room' && m.state === 'playing', st1.countdownMs + 2500);

  const m1 = r1.mark(); const m2 = r2.mark();
  r1.send({ t: 'hit', judge: 'PERFECT', btn: 'A', combo: 1, score: 100, accuracy: 100 });
  const h2 = await r2.next((m) => m.t === 'hit' && m.id === 'p1', 3000, m2);
  ok('매칭 방 hit 중계', h2.judge === 'PERFECT' && h2.id === 'p1');
  r1.send({ t: 'result', score: 1000, accuracy: 95, maxCombo: 40, stats: { perfect: 38, good: 2, meh: 0, miss: 0 }, total: 40 });
  r2.send({ t: 'result', score: 800, accuracy: 75, maxCombo: 25, stats: { perfect: 25, good: 10, meh: 3, miss: 2 }, total: 40 });
  const qfin = await r1.next(isT('finished'), 4000, m1);
  ok('coop finished: team.score 1800·accuracy 85', qfin.team.score === 1800 && qfin.team.accuracy === 85 && qfin.team.cleared === true, JSON.stringify(qfin.team));
  r1.close(); r2.close();

  // 4) 온라인 매치 versus (4명, 4/4 즉시 매칭)
  console.log('\n[4] 온라인 매치 versus 4명: 4/4 즉시 matched → 자동 시작 → 순위/우승자');
  const names = ['선우', '친구', '셋째', '넷째'];
  const cl = [];
  for (const n of names) {
    const c = await open('/ws?match=quick&mode=versus&nick=' + encodeURIComponent(n));
    await c.next(isT('welcome'));
    cl.push(c);
  }
  for (const c of cl) {
    const q4 = await c.next((m) => m.t === 'queue' && m.count === 4, 3000);
    ok('4/4 queue', q4.label === '4/4' && q4.maxPlayers === 4 && q4.need === 0);
  }
  const ms = [];
  for (const c of cl) ms.push(await c.next(isT('matched'), 3000));
  ok('4명 matched: 같은 코드, mode=versus, 4/4', ms.every((m) => m.code === ms[0].code && m.mode === 'versus' && m.count === 4 && m.label === '4/4'));

  const rooms = [];
  for (let i = 0; i < 4; i++) {
    const r = await open(`/ws?code=${ms[0].code}&nick=` + encodeURIComponent(names[i]));
    const w = await r.next(isT('welcome'));
    ok(`재입장 ${i + 1}/4`, w.label === `${i + 1}/4`);
    rooms.push(r);
  }
  const starts = [];
  for (const r of rooms) starts.push(await r.next(isT('start'), 5000));
  ok('4명 자동 시작(by=auto, 4/4)', starts.every((s) => s.by === 'auto' && s.label === '4/4' && s.count === 4 && s.maxPlayers === 4 && s.startAt === starts[0].startAt));
  await rooms[0].next((m) => m.t === 'room' && m.state === 'playing', starts[0].countdownMs + 2500);

  const mk = rooms[1].mark();
  rooms[0].send({ t: 'hit', judge: 'PERFECT', btn: 'C', combo: 12, score: 1200, accuracy: 99.1 });
  const hitRelay = await rooms[1].next((m) => m.t === 'hit' && m.id === 'p1', 3000, mk);
  ok('versus hit 중계', hitRelay.btn === 'C' && hitRelay.combo === 12);

  const m0 = rooms[0].mark();
  const scores = [100, 400, 300, 200];
  const accs = [70, 96, 88, 81];
  for (let i = 0; i < 4; i++) {
    rooms[i].send({ t: 'result', score: scores[i], accuracy: accs[i], maxCombo: 10 + i, stats: { perfect: 10 + i, good: 2, meh: 1, miss: 1 }, total: 14 + i });
  }
  const vfin = await rooms[0].next(isT('finished'), 4000, m0);
  ok('versus finished: winner=p2, 순위 p2>p3>p4>p1', vfin.winner === 'p2' && vfin.team === null && JSON.stringify(vfin.ranking.map((r) => r.id)) === JSON.stringify(['p2', 'p3', 'p4', 'p1']) && JSON.stringify(vfin.ranking.map((r) => r.score)) === JSON.stringify([400, 300, 200, 100]), JSON.stringify(vfin.ranking));
  for (const r of rooms) r.close();
  qa.close(); qb.close();

  console.log(`\n결과: PASS ${passed} · FAIL ${failed}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('검증 실패:', e && e.message || e);
  process.exit(1);
});
