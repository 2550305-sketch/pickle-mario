import test from 'node:test';
import assert from 'node:assert/strict';

import { FeedbackRoom, sanitizeFeedback, hashIp, FEEDBACK_CATEGORIES } from '../src/feedback-room.js';
import { makeFeedbackRoom, feedbackRequest } from './feedback-helpers.mjs';

const valid = (over = {}) => ({ rating: 5, category: 'gameplay', text: 'The lobby runs great — love the new English UI.', nick: '선우', lang: 'ko', ver: 'v6.2', ...over });

async function post(env, body, opts) {
  const res = await env.room.fetch(feedbackRequest(body, opts));
  const json = await res.json();
  return { res, json };
}

test('POST /feedback 는 피드백을 저장하고 201 로 id/개수를 돌려준다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  const { res, json } = await post(env, valid());
  assert.equal(res.status, 201);
  assert.equal(json.ok, true);
  assert.equal(json.count, 1);
  assert.equal(typeof json.id, 'number');
  assert.equal(env.db.feedback.length, 1);
  assert.equal(env.db.feedback[0].body, valid().text);
  assert.equal(env.db.feedback[0].nick, '선우');
  assert.equal(env.db.feedback[0].category, 'gameplay');
  assert.equal(env.db.feedback[0].rating, 5);
  // IP 원문은 어디에도 남지 않는다
  assert.equal(JSON.stringify(env.db.feedback).includes('203.0.113.9'), false);
  assert.equal(JSON.stringify(env.db.rate).includes('203.0.113.9'), false);
});

test('별점·카테고리·본문 검증 실패는 400 과 이유를 준다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  const cases = [
    [valid({ rating: 0 }), 'invalid_rating'],
    [valid({ rating: 6 }), 'invalid_rating'],
    [valid({ rating: 'five' }), 'invalid_rating'],
    [valid({ category: 'hack' }), 'invalid_category'],
    [valid({ category: '' }), 'invalid_category'],
    [valid({ text: '' }), 'text_too_short'],
    [valid({ text: ' ' }), 'text_too_short'],
    [null, 'invalid_body'],
    ['"hello"', 'invalid_body']
  ];
  for (const [body, error] of cases) {
    const { res, json } = await post(env, body);
    assert.equal(res.status, 400, 'error=' + error);
    assert.equal(json.ok, false);
    assert.equal(json.error, error);
  }
  assert.equal(env.db.feedback.length, 0);
});

test('본문은 600자로 잘라 저장하고 제어문자를 지운다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  const long = 'A'.repeat(700) + '\u0000\u0007';
  const { res } = await post(env, valid({ text: long }));
  assert.equal(res.status, 201);
  assert.equal(Array.from(env.db.feedback[0].body).length, 600);
  assert.equal(env.db.feedback[0].body.includes('\u0000'), false);
});

test('같은 IP 는 15분에 5건까지만 — 6번째는 429', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  for (let i = 0; i < 5; i++) {
    const { res } = await post(env, valid({ text: 'feedback number ' + i }));
    assert.equal(res.status, 201, 'i=' + i);
  }
  const { res, json } = await post(env, valid({ text: 'one too many' }));
  assert.equal(res.status, 429);
  assert.equal(json.error, 'rate_limited');
  assert.equal(res.headers.get('Retry-After'), '900');
  assert.equal(env.db.feedback.length, 5);
});

test('다른 IP 는 따로 세고, 15분이 지나면 다시 보낼 수 있다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  for (let i = 0; i < 5; i++) await post(env, valid({ text: 'same ip ' + i }));
  const other = await post(env, valid({ text: 'other ip' }), { ip: '198.51.100.4' });
  assert.equal(other.res.status, 201);
  env.advance(15 * 60 * 1000 + 1000);
  const again = await post(env, valid({ text: 'window passed' }));
  assert.equal(again.res.status, 201);
});

test('GET /feedback 는 최신순 목록을 limit 안에서 돌려주고 IP 를 포함하지 않는다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  for (let i = 0; i < 3; i++) {
    await post(env, valid({ text: 'entry ' + i, rating: i + 1 }), { ip: '203.0.113.' + (10 + i) });
    env.advance(1000);
  }
  const res = await env.room.fetch(new Request('https://feedback.internal/feedback?limit=2', { method: 'GET' }));
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ok, true);
  assert.equal(json.count, 3);
  assert.equal(json.items.length, 2);
  assert.equal(json.items[0].text, 'entry 2');
  assert.equal(json.items[1].text, 'entry 1');
  assert.equal(json.items[0].rating, 3);
  assert.equal(typeof json.items[0].at, 'string');
  assert.equal(JSON.stringify(json).includes('203.0.113'), false);
});

test('limit 은 1~50 으로 자른다', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  await post(env, valid());
  for (const q of ['?limit=0', '?limit=9999', '?limit=abc']) {
    const json = await (await env.room.fetch(new Request('https://feedback.internal/feedback' + q, { method: 'GET' }))).json();
    assert.equal(json.ok, true);
    assert.equal(json.limit, 50, q);
  }
});

test('GET /feedback/status 와 잘못된 메서드 처리', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  await post(env, valid());
  const status = await (await env.room.fetch(new Request('https://feedback.internal/feedback/status', { method: 'GET' }))).json();
  assert.equal(status.ok, true);
  assert.equal(status.count, 1);

  const put = await env.room.fetch(new Request('https://feedback.internal/feedback', { method: 'PUT' }));
  assert.equal(put.status, 405);
  assert.match(put.headers.get('Allow'), /POST/);

  const missing = await env.room.fetch(new Request('https://feedback.internal/nope', { method: 'GET' }));
  assert.equal(missing.status, 404);
});

test('깨진 JSON 은 400 invalid_json', async () => {
  const env = makeFeedbackRoom(FeedbackRoom);
  const { res, json } = await post(env, '{not json');
  assert.equal(res.status, 400);
  assert.equal(json.error, 'invalid_json');
});

test('sanitizeFeedback / hashIp 단위 동작', async () => {
  assert.deepEqual(sanitizeFeedback(valid()).ok, true);
  const v = sanitizeFeedback(valid({ text: '  hi  ', category: ' BUG ', lang: 'KO', ver: 'v6.2!!' })).value;
  assert.equal(v.text, 'hi');
  assert.equal(v.category, 'bug');
  assert.equal(v.lang, 'ko');
  assert.equal(v.ver, 'v6.2');
  assert.equal(FEEDBACK_CATEGORIES.includes('other'), true);

  const a = await hashIp('1.2.3.4', 's');
  const b = await hashIp('1.2.3.4', 's');
  const c = await hashIp('1.2.3.5', 's');
  const d = await hashIp('1.2.3.4', 'other');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
  assert.match(a, /^[0-9a-f]{24}$/);
});
