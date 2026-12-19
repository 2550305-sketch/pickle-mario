import test from 'node:test';
import assert from 'node:assert/strict';

import { AccountStore, ADMIN_ACCOUNT_NICK, LEADERBOARD_MAX } from '../src/accounts-room.js';
import { makeAccountStore, accountRequest, sampleData } from './account-helpers.mjs';

async function register(env, nick, password, data) {
  const res = await env.store.fetch(accountRequest('/account/register', { nick, password: password || '1234', data: data || sampleData() }));
  const json = await res.json();
  assert.equal(res.status, 201, 'register ' + nick + ' -> ' + JSON.stringify(json));
  return json;
}

async function board(env, query = '') {
  const res = await env.store.fetch(new Request('https://accounts.internal/leaderboard' + query, { method: 'GET' }));
  const json = await res.json();
  return { res, json };
}

const storyData = (cleared, last, level, kills, over = {}) => sampleData({
  story: { cleared, last, allClear: false, secretWeapon: false },
  level, kills, ...over
});

test('leaderboard — 스토리 진행도 순으로 정렬하고 순위를 매긴다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, '가람', '1234', storyData(['mars-1', 'mars-2'], 'mars-2', 5, 10));
  await register(env, '나래', '1234', storyData(['mars-1', 'mars-2', 'mars-3', 'mars-4'], 'mars-4', 4, 90));
  await register(env, '다온', '1234', storyData([], '', 12, 400));

  const { res, json } = await board(env, '?board=story&limit=10');
  assert.equal(res.status, 200);
  assert.equal(json.ok, true);
  assert.equal(json.board, 'story');
  assert.equal(json.total, 3);
  assert.equal(json.items.length, 3);
  assert.deepEqual(json.items.map((i) => i.nick), ['나래', '가람', '다온']);
  assert.deepEqual(json.items.map((i) => i.rank), [1, 2, 3]);
  assert.equal(json.items[0].storyCleared, 4);
  assert.equal(json.items[0].storyTotal, 125);
  assert.equal(json.items[0].storyLast, 'mars-4');
  // 민감한 값은 응답에 없다
  const raw = JSON.stringify(json);
  assert.equal(raw.includes('pass_hash'), false);
  assert.equal(raw.includes('salt'), false);
  assert.equal(raw.includes('token'), false);
  assert.equal(raw.includes('1234'), false);
});

test('leaderboard — 레벨/처치 보드는 그 값으로 정렬한다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, '가람', '1234', storyData(['mars-1'], 'mars-1', 5, 10));
  await register(env, '나래', '1234', storyData([], '', 12, 3));
  await register(env, '다온', '1234', storyData([], '', 2, 400));

  const lv = await board(env, '?board=level');
  assert.deepEqual(lv.json.items.map((i) => i.nick), ['나래', '가람', '다온']);

  const kill = await board(env, '?board=kills');
  assert.deepEqual(kill.json.items.map((i) => i.nick), ['다온', '가람', '나래']);
});

test('leaderboard — 알 수 없는 board 는 story 로, limit 은 1~50 으로 자른다', async () => {
  const env = makeAccountStore(AccountStore);
  for (let i = 0; i < 3; i++) await register(env, 'p' + i, '1234', storyData(['mars-1'], 'mars-1', 1, i));

  const bad = await board(env, '?board=nope');
  assert.equal(bad.json.board, 'story');
  assert.equal(bad.json.items.length, 3);

  const one = await board(env, '?limit=1');
  assert.equal(one.json.items.length, 1);
  assert.equal(one.json.total, 3);

  const huge = await board(env, '?limit=999');
  assert.equal(huge.json.count <= LEADERBOARD_MAX, true);
});

test('leaderboard — nick 으로 내 순위를 찾고, 없으면 me: null', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, '가람', '1234', storyData(['mars-1', 'mars-2'], 'mars-2', 5, 10));
  await register(env, '나래', '1234', storyData(['mars-1'], 'mars-1', 3, 10));

  const me = await board(env, '?board=story&nick=' + encodeURIComponent(' 가람 '));
  assert.equal(me.json.me.nick, '가람');
  assert.equal(me.json.me.rank, 1);
  assert.equal(me.json.meAdmin, false);

  const none = await board(env, '?nick=' + encodeURIComponent('없는사람'));
  assert.equal(none.json.me, null);
  assert.equal(none.json.meAdmin, false);
});

test('leaderboard — 관리자 계정은 순위에서 빠지고 meAdmin 으로만 알려 준다', async () => {
  const env = makeAccountStore(AccountStore);
  const keys = [];
  for (let i = 0; i < 30; i++) keys.push('mars-' + (i % 5 + 1));
  await register(env, ADMIN_ACCOUNT_NICK, '1234', storyData(keys, 'mars-5', 20, 9000));
  await register(env, '가람', '1234', storyData(['mars-1'], 'mars-1', 5, 10));

  const all = await board(env, '?board=story');
  assert.deepEqual(all.json.items.map((i) => i.nick), ['가람']);
  assert.equal(all.json.total, 1);

  const admin = await board(env, '?nick=' + encodeURIComponent(ADMIN_ACCOUNT_NICK));
  assert.equal(admin.json.me, null);
  assert.equal(admin.json.meAdmin, true);
});

test('leaderboard — 계정이 없으면 빈 목록', async () => {
  const env = makeAccountStore(AccountStore);
  const { json } = await board(env);
  assert.equal(json.ok, true);
  assert.equal(json.total, 0);
  assert.deepEqual(json.items, []);
  assert.equal(json.me, null);
});

test('leaderboard — POST 는 405, CORS 헤더는 열려 있다', async () => {
  const env = makeAccountStore(AccountStore);
  const res = await env.store.fetch(new Request('https://accounts.internal/leaderboard', { method: 'POST', body: '{}' }));
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  const get = await env.store.fetch(new Request('https://accounts.internal/leaderboard', { method: 'GET' }));
  assert.equal(get.headers.get('Cache-Control'), 'no-store');
});

test('leaderboard — 총 훈련 레벨(wlv)도 함께 집계한다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, '가람', '1234', sampleData({ wlv: { ar: 4, shotgun: 11 }, frags: 9 }));
  const { json } = await board(env);
  assert.equal(json.items[0].trained, 14);   // 4 + 10(최대 10으로 자름)
});

test('leaderboard — v1.5.0 한계돌파(breaks)를 따로 세고 훈련/돌파 보드로 정렬한다', async () => {
  const env = makeAccountStore(AccountStore);
  /* shotgun 11 = 훈련 10 + 돌파 1, ar 14 = 훈련 10 + 돌파 4 → trained 20, breaks 5 */
  await register(env, '가람', '1234', sampleData({ wlv: { ar: 14, shotgun: 11 } }));
  /* 훈련만 만렙: trained 10, breaks 0 */
  await register(env, '나래', '1234', sampleData({ wlv: { ar: 10 } }));
  /* 돌파 여러 번: ar 30 → trained 10 + breaks 20 */
  await register(env, '다온', '1234', sampleData({ wlv: { ar: 30 } }));

  const { json } = await board(env, '?board=train&limit=10');
  assert.equal(json.ok, true);
  assert.equal(json.board, 'train');
  assert.deepEqual(json.items.map((i) => i.nick), ['다온', '가람', '나래']);
  const byNick = {};
  json.items.forEach((i) => { byNick[i.nick] = i; });
  assert.equal(byNick['다온'].trained, 10);
  assert.equal(byNick['다온'].breaks, 20);
  assert.equal(byNick['가람'].trained, 20);
  assert.equal(byNick['가람'].breaks, 5);
  assert.equal(byNick['나래'].breaks, 0);

  /* 이상한 값은 서버 상한(총 99레벨)으로 자른다 */
  await register(env, '해커', '1234', sampleData({ wlv: { ar: 100000 } }));
  const capped = await board(env, '?board=train&limit=10');
  const hacker = capped.json.items.find((i) => i.nick === '해커');
  assert.equal(hacker.trained, 10);
  assert.equal(hacker.breaks, 89);

  /* 알 수 없는 보드는 story 로 돌아간다 */
  const fallback = await board(env, '?board=limitbreak');
  assert.equal(fallback.json.board, 'story');
});

test('leaderboard — v1.6.0 훈련 보드는 "한돌 기준": 한돌이 훈련 레벨보다 먼저다', async () => {
  const env = makeAccountStore(AccountStore);
  /* 훈련만 만렙 3정 = trained 30, 한돌 0 */
  await register(env, '숙련', '1234', sampleData({ wlv: { ar: 10, smg: 10, shotgun: 10 }, level: 40, kills: 900 }));
  /* 훈련 10 + 한돌 1 → trained 10, breaks 1 */
  await register(env, '한돌', '1234', sampleData({ wlv: { ar: 11 }, level: 5, kills: 10 }));
  /* 한돌 0, 훈련 0 */
  await register(env, '새내기', '1234', sampleData({ wlv: {} }));

  const train = await board(env, '?board=train&limit=10');
  assert.equal(train.json.sortBy, 'breaks');
  assert.deepEqual(train.json.items.map((i) => i.nick), ['한돌', '숙련', '새내기']);

  /* 한돌이 같으면 훈련 레벨로, 그다음 레벨·처치로 갈린다 */
  const env2 = makeAccountStore(AccountStore);
  await register(env2, 'A', '1234', sampleData({ wlv: { ar: 12, smg: 12 }, level: 3 }));   // breaks 2+2=4, trained 20
  await register(env2, 'B', '1234', sampleData({ wlv: { ar: 15 }, level: 30 }));           // breaks 5, trained 10
  await register(env2, 'C', '1234', sampleData({ wlv: { ar: 12 }, level: 50 }));           // breaks 2, trained 10
  const t2 = await board(env2, '?board=train&limit=10');
  assert.deepEqual(t2.json.items.map((i) => i.nick), ['B', 'A', 'C']);

  /* 'break'/'limitbreak' 별칭도 같은 보드로 받는다 */
  const alias = await board(env2, '?board=break');
  assert.equal(alias.json.board, 'train');
  assert.equal(alias.json.sortBy, 'breaks');
  assert.deepEqual(alias.json.items.map((i) => i.nick), ['B', 'A', 'C']);

  /* 다른 보드는 예전 그대로 (훈련은 안 본다) */
  const lv = await board(env2, '?board=level');
  assert.deepEqual(lv.json.items.map((i) => i.nick), ['C', 'B', 'A']);
});

test('leaderboard — v1.7.0 page·limit 으로 전체 순위를 페이지별로 나눠 준다', async () => {
  const env = makeAccountStore(AccountStore);
  /* 12명: 레벨이 높은 p01 이 스토리 동점일 때 맨 위 */
  for (let i = 1; i <= 12; i++) {
    await register(env, 'p' + String(i).padStart(2, '0'), '1234', storyData([], '', 100 - i, i));
  }

  /* page 를 주지 않으면 예전처럼 1페이지·기본 20 명 */
  const def = await board(env, '?board=level');
  assert.equal(def.json.page, 1);
  assert.equal(def.json.limit, 20);
  assert.equal(def.json.totalPages, 1);
  assert.equal(def.json.total, 12);
  assert.equal(def.json.items.length, 12);

  const p1 = await board(env, '?board=level&limit=5&page=1');
  assert.equal(p1.json.page, 1);
  assert.equal(p1.json.limit, 5);
  assert.equal(p1.json.totalPages, 3);
  assert.equal(p1.json.total, 12);
  assert.equal(p1.json.count, 5);
  assert.deepEqual(p1.json.items.map((i) => i.nick), ['p01', 'p02', 'p03', 'p04', 'p05']);
  assert.deepEqual(p1.json.items.map((i) => i.rank), [1, 2, 3, 4, 5]);

  const p2 = await board(env, '?board=level&limit=5&page=2');
  assert.equal(p2.json.page, 2);
  assert.equal(p2.json.totalPages, 3);
  assert.deepEqual(p2.json.items.map((i) => i.nick), ['p06', 'p07', 'p08', 'p09', 'p10']);
  assert.deepEqual(p2.json.items.map((i) => i.rank), [6, 7, 8, 9, 10]);

  const p3 = await board(env, '?board=level&limit=5&page=3');
  assert.equal(p3.json.page, 3);
  assert.equal(p3.json.count, 2);
  assert.deepEqual(p3.json.items.map((i) => i.nick), ['p11', 'p12']);
  assert.deepEqual(p3.json.items.map((i) => i.rank), [11, 12]);

  /* 페이지가 범위를 넘거나 0·음수·숫자가 아니면 1~totalPages 안으로 맞춘다 */
  const over = await board(env, '?limit=5&page=99');
  assert.equal(over.json.page, 3);
  assert.deepEqual(over.json.items.map((i) => i.nick), ['p11', 'p12']);
  const zero = await board(env, '?limit=5&page=0');
  assert.equal(zero.json.page, 1);
  assert.deepEqual(zero.json.items.map((i) => i.nick), ['p01', 'p02', 'p03', 'p04', 'p05']);
  const neg = await board(env, '?limit=5&page=-4');
  assert.equal(neg.json.page, 1);
  const nan = await board(env, '?limit=5&page=abc');
  assert.equal(nan.json.page, 1);

  /* limit 도 1~50 으로 자른다 */
  const l0 = await board(env, '?limit=0');
  assert.equal(l0.json.limit, 1);
  assert.equal(l0.json.items.length, 1);
  assert.equal(l0.json.totalPages, 12);
  const lhuge = await board(env, '?limit=999');
  assert.equal(lhuge.json.limit, LEADERBOARD_MAX);
  assert.equal(lhuge.json.totalPages, 1);

  /* nick 의 '내 순위'(me)는 어느 페이지를 봐도 전체 순위 기준 */
  const me = await board(env, '?board=level&limit=5&page=1&nick=p12');
  assert.equal(me.json.page, 1);
  assert.equal(me.json.me.nick, 'p12');
  assert.equal(me.json.me.rank, 12);
  assert.equal(me.json.items.some((i) => i.nick === 'p12'), false);
});

test('leaderboard — v1.7.0 한돌(train) 보드도 페이지별로 한돌 순서·전체 순위를 지킨다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, 'A', '1234', sampleData({ wlv: { ar: 10 } }));   // breaks 0
  await register(env, 'B', '1234', sampleData({ wlv: { ar: 11 } }));   // breaks 1
  await register(env, 'C', '1234', sampleData({ wlv: { ar: 12 } }));   // breaks 2
  await register(env, 'D', '1234', sampleData({ wlv: { ar: 13 } }));   // breaks 3
  await register(env, 'E', '1234', sampleData({ wlv: { ar: 20 } }));   // breaks 10

  const p1 = await board(env, '?board=train&limit=2&page=1');
  assert.equal(p1.json.sortBy, 'breaks');
  assert.equal(p1.json.totalPages, 3);
  assert.deepEqual(p1.json.items.map((i) => i.nick), ['E', 'D']);
  assert.deepEqual(p1.json.items.map((i) => i.rank), [1, 2]);

  const p2 = await board(env, '?board=train&limit=2&page=2');
  assert.deepEqual(p2.json.items.map((i) => i.nick), ['C', 'B']);
  assert.deepEqual(p2.json.items.map((i) => i.rank), [3, 4]);

  const p3 = await board(env, '?board=train&limit=2&page=3');
  assert.deepEqual(p3.json.items.map((i) => i.nick), ['A']);
  assert.equal(p3.json.items[0].rank, 5);
});

test('leaderboard — v1.7.0 빈 순위표와 관리자 제외 뒤의 페이지 수', async () => {
  const empty = makeAccountStore(AccountStore);
  const e = await board(empty, '?board=story&page=5&limit=10');
  assert.equal(e.json.page, 1);
  assert.equal(e.json.totalPages, 1);
  assert.equal(e.json.total, 0);
  assert.deepEqual(e.json.items, []);

  const env = makeAccountStore(AccountStore);
  await register(env, ADMIN_ACCOUNT_NICK, '1234', storyData(['mars-1', 'mars-2'], 'mars-2', 20, 9000));
  for (let i = 1; i <= 7; i++) await register(env, 'q' + i, '1234', storyData([], '', i, i));
  const b = await board(env, '?board=level&limit=5&page=2');
  assert.equal(b.json.total, 7);            // 관리자 1명은 빠진 7명 기준
  assert.equal(b.json.totalPages, 2);
  assert.equal(b.json.items.length, 2);
  assert.deepEqual(b.json.items.map((i) => i.rank), [6, 7]);
});
