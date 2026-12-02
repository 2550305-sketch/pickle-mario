import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AccountStore, hashPassword, sanitizeNick, sanitizePassword, nickKey,
  ACCOUNT_DATA_MAX, ACCOUNT_PASS_MIN
} from '../src/accounts-room.js';
import { makeAccountStore, accountRequest, sampleData } from './account-helpers.mjs';

async function call(store, path, body, opts) {
  const res = await store.fetch(accountRequest(path, body, opts));
  const json = await res.json();
  return { res, json };
}

async function register(env, nick = '선우', password = '1234', data = sampleData()) {
  return call(env.store, '/account/register', { nick, password, data });
}

test('register 는 계정을 만들고 토큰과 데이터를 돌려준다', async () => {
  const env = makeAccountStore(AccountStore);
  const { res, json } = await register(env);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(json.ok, true);
  assert.equal(json.nick, '선우');
  assert.match(json.token, /^[0-9a-f]{48}$/);
  assert.equal(json.data.money, 1250);
  assert.equal(env.db.accounts.length, 1);
  const row = env.db.accounts[0];
  assert.equal(row.nick, '선우');
  assert.equal(row.nick_key, '선우');
  assert.notEqual(row.pass_hash, '1234');
  assert.equal(row.pass_hash.length, 64);
  assert.equal(row.salt.length, 32);
  // 비밀번호 원문은 어디에도 남지 않는다
  assert.equal(JSON.stringify(row).includes('"1234"'), false);
  assert.equal(JSON.parse(row.data_json).equipped, 'shotgun');
});

test('같은 닉네임은 대소문자·공백이 달라도 409 로 막는다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, 'Sunwoo');
  for (const nick of ['sunwoo', ' SunWoo ', 's u n w o o']) {
    const { res, json } = await register(env, nick);
    assert.equal(res.status, 409, nick);
    assert.equal(json.error, 'nick_taken');
  }
  assert.equal(env.db.accounts.length, 1);
});

test('register 입력 검증 — 짧은 비밀번호·긴 닉네임·잘못된 데이터·깨진 JSON', async () => {
  const env = makeAccountStore(AccountStore);
  const cases = [
    [{ nick: '선우', password: '1'.repeat(ACCOUNT_PASS_MIN - 1), data: {} }, 400, 'password_too_short'],
    [{ nick: '선우', password: '    ', data: {} }, 400, 'password_too_short'],
    [{ nick: '선우', password: '1'.repeat(65), data: {} }, 400, 'password_too_long'],
    [{ nick: '', password: '1234', data: {} }, 400, 'invalid_nick'],
    [{ nick: '가'.repeat(13), password: '1234', data: {} }, 400, 'nick_too_long'],
    [{ nick: '<b>선우</b>', password: '1234', data: {} }, 400, 'invalid_nick'],
    [{ nick: '선우', password: '1234', data: [] }, 413, 'invalid_data'],
    [{ nick: '선우', password: '1234', data: 'x'.repeat(ACCOUNT_DATA_MAX + 100) }, 413, 'invalid_data']
  ];
  for (const [body, status, error] of cases) {
    const { res, json } = await call(env.store, '/account/register', body);
    assert.equal(res.status, status, error);
    assert.equal(json.ok, false);
    assert.equal(json.error, error);
  }
  const broken = await call(env.store, '/account/register', '{"nick":');
  assert.equal(broken.res.status, 400);
  assert.equal(broken.json.error, 'invalid_json');
  assert.equal(env.db.accounts.length, 0);
});

test('데이터가 너무 크면 413', async () => {
  const env = makeAccountStore(AccountStore);
  const big = { blob: 'x'.repeat(ACCOUNT_DATA_MAX + 10) };
  const { res, json } = await call(env.store, '/account/register', { nick: '선우', password: '1234', data: big });
  assert.equal(res.status, 413);
  assert.equal(json.error, 'data_too_large');
});

test('login 은 저장된 데이터와 같은 토큰을 돌려준다', async () => {
  const env = makeAccountStore(AccountStore);
  const reg = await register(env, '선우', '1234', sampleData({ money: 777 }));
  const { res, json } = await call(env.store, '/account/login', { nick: '선우', password: '1234' });
  assert.equal(res.status, 200);
  assert.equal(json.ok, true);
  assert.equal(json.token, reg.json.token);
  assert.equal(json.data.money, 777);
  assert.equal(typeof json.updatedAt, 'number');
});

test('login 실패는 닉네임/비밀번호 모두 같은 401 bad_credentials', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, '선우', '1234');
  for (const body of [
    { nick: '선우', password: '9999' },
    { nick: '없는사람', password: '1234' },
    { nick: '선우', password: '' },
    { nick: '', password: '' }
  ]) {
    const { res, json } = await call(env.store, '/account/login', body);
    assert.equal(res.status, 401);
    assert.equal(json.error, 'bad_credentials');
  }
});

test('save 는 올바른 토큰일 때만 데이터를 갱신한다', async () => {
  const env = makeAccountStore(AccountStore);
  const reg = await register(env);
  env.advance(5000);
  const saved = await call(env.store, '/account/save', {
    nick: '선우', token: reg.json.token, data: sampleData({ money: 4321, equipped: 'ar' })
  });
  assert.equal(saved.res.status, 200);
  assert.equal(saved.json.ok, true);
  assert.equal(saved.json.updatedAt, 1_800_000_005_000);
  assert.equal(JSON.parse(env.db.accounts[0].data_json).money, 4321);
  assert.equal(env.db.accounts[0].updated_at, 1_800_000_005_000);

  // 로그인하면 갱신된 데이터가 보인다
  const login = await call(env.store, '/account/login', { nick: '선우', password: '1234' });
  assert.equal(login.json.data.money, 4321);
  assert.equal(login.json.data.equipped, 'ar');
});

test('save 는 틀린 토큰 401, 없는 계정 404, 큰 데이터 413', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env);
  const badToken = await call(env.store, '/account/save', { nick: '선우', token: 'deadbeef', data: {} });
  assert.equal(badToken.res.status, 401);
  assert.equal(badToken.json.error, 'bad_token');
  const noAccount = await call(env.store, '/account/save', { nick: '없는사람', token: 'x', data: {} });
  assert.equal(noAccount.res.status, 404);
  assert.equal(noAccount.json.error, 'no_account');
  const tooBig = await call(env.store, '/account/save', {
    nick: '선우', token: env.db.accounts[0].token, data: { blob: 'x'.repeat(ACCOUNT_DATA_MAX + 10) }
  });
  assert.equal(tooBig.res.status, 413);
  assert.equal(tooBig.json.error, 'data_too_large');
});

test('check 는 닉네임 사용 가능 여부를 알려준다', async () => {
  const env = makeAccountStore(AccountStore);
  await register(env, 'SunWoo');
  const taken = await (await env.store.fetch(new Request('https://accounts.internal/account/check?nick=%20sunwoo%20', { method: 'GET' }))).json();
  assert.equal(taken.ok, true);
  assert.equal(taken.available, false);
  const free = await (await env.store.fetch(new Request('https://accounts.internal/account/check?nick=%EC%A7%80%EC%9A%B0', { method: 'GET' }))).json();
  assert.equal(free.ok, true);
  assert.equal(free.available, true);
  const empty = await (await env.store.fetch(new Request('https://accounts.internal/account/check', { method: 'GET' }))).json();
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'invalid_nick');
});

test('잘못된 메서드와 없는 경로', async () => {
  const env = makeAccountStore(AccountStore);
  const get = await call(env.store, '/account/login', undefined, { method: 'GET' });
  assert.equal(get.res.status, 405);
  assert.equal(get.res.headers.get('Allow'), 'POST, OPTIONS');
  const missing = await call(env.store, '/account/nope', {});
  assert.equal(missing.res.status, 404);
  const options = await env.store.fetch(new Request('https://accounts.internal/account/register', { method: 'OPTIONS' }));
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('Access-Control-Allow-Origin'), '*');
});

test('닉네임·비밀번호 정리 도구', () => {
  assert.equal(nickKey(' Sun Woo '), 'sunwoo');
  assert.equal(sanitizeNick('  선우  ').value, '선우');
  assert.equal(sanitizeNick('가'.repeat(12)).ok, true);
  assert.equal(sanitizeNick('가'.repeat(13)).ok, false);
  assert.equal(sanitizePassword('1234').ok, true);
  assert.equal(sanitizePassword('123').error, 'password_too_short');
  assert.equal(sanitizePassword('1'.repeat(64)).ok, true);
  assert.equal(sanitizePassword('1'.repeat(65)).error, 'password_too_long');
});

test('해시는 salt 마다 달라지고 같은 입력이면 같다', async () => {
  const a = await hashPassword('1234', 'aaaa');
  const b = await hashPassword('1234', 'bbbb');
  const c = await hashPassword('1234', 'aaaa');
  assert.equal(a, c);
  assert.notEqual(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});
