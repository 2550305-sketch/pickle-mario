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

/* ---------------- v1.3.0 — 아이디(닉네임) 변경 ---------------- */

test('rename 은 토큰이 맞으면 닉네임과 데이터 키를 옮긴다', async () => {
  const env = makeAccountStore(AccountStore);
  const reg = await register(env, '선우', '1234', sampleData({ nick: '선우' }));
  const token = reg.json.token;
  env.advance(5000);
  const r = await call(env.store, '/account/rename', { nick: '선우', token, newNick: '김선우' });
  assert.equal(r.res.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.nick, '김선우');
  assert.equal(r.json.previous, '선우');
  assert.equal(env.db.accounts.length, 1);
  assert.equal(env.db.accounts[0].nick, '김선우');
  assert.equal(env.db.accounts[0].nick_key, '김선우');
  assert.equal(env.db.accounts[0].token, token);
  assert.equal(JSON.parse(env.db.accounts[0].data_json).nick, '김선우');
  assert.equal(JSON.parse(env.db.accounts[0].data_json).money, 1250);
  assert.equal(env.db.accounts[0].created_at, 1_800_000_000_000);
  // 옛 닉네임으로는 로그인·저장이 안 되고, 새 닉네임 + 같은 비밀번호로 로그인된다
  const oldLogin = await call(env.store, '/account/login', { nick: '선우', password: '1234' });
  assert.equal(oldLogin.res.status, 401);
  const newLogin = await call(env.store, '/account/login', { nick: '김선우', password: '1234' });
  assert.equal(newLogin.res.status, 200);
  assert.equal(newLogin.json.token, token);
  const save = await call(env.store, '/account/save', { nick: '김선우', token, data: sampleData({ money: 999 }) });
  assert.equal(save.res.status, 200);
});

test('rename 은 토큰·중복·관리자 사칭·관리자 계정 변경을 막는다', async () => {
  const env = makeAccountStore(AccountStore);
  const a = await register(env, '선우', '1234');
  await register(env, '지우', '1234');
  const token = a.json.token;

  const noToken = await call(env.store, '/account/rename', { nick: '선우', token: 'deadbeef', newNick: '새이름' });
  assert.equal(noToken.res.status, 401);
  assert.equal(noToken.json.error, 'bad_token');
  const emptyToken = await call(env.store, '/account/rename', { nick: '선우', newNick: '새이름' });
  assert.equal(emptyToken.res.status, 401);

  const taken = await call(env.store, '/account/rename', { nick: '선우', token, newNick: ' 지 우 ' });
  assert.equal(taken.res.status, 409);
  assert.equal(taken.json.error, 'nick_taken');

  const reserved = await call(env.store, '/account/rename', { nick: '선우', token, newNick: '우선김부터먹어' });
  assert.equal(reserved.res.status, 403);
  assert.equal(reserved.json.error, 'nick_reserved');

  const tooLong = await call(env.store, '/account/rename', { nick: '선우', token, newNick: '가'.repeat(13) });
  assert.equal(tooLong.res.status, 400);
  assert.equal(tooLong.json.error, 'nick_too_long');
  const bad = await call(env.store, '/account/rename', { nick: '선우', token, newNick: '<b>해킹</b>' });
  assert.equal(bad.res.status, 400);
  assert.equal(bad.json.error, 'invalid_nick');

  const same = await call(env.store, '/account/rename', { nick: '선우', token, newNick: ' 선우 ' });
  assert.equal(same.res.status, 200);
  assert.equal(same.json.unchanged, true);

  const noAcc = await call(env.store, '/account/rename', { nick: '없는사람', token, newNick: '새이름' });
  assert.equal(noAcc.res.status, 404);
  assert.equal(noAcc.json.error, 'no_account');

  // 관리자 계정 본인은 닉네임을 바꿀 수 없다 (닉네임 = 관리자 권한이므로)
  const admin = await register(env, '우선김부터먹어', '1234');
  const adminRename = await call(env.store, '/account/rename', { nick: '우선김부터먹어', token: admin.json.token, newNick: '보통사람' });
  assert.equal(adminRename.res.status, 403);
  assert.equal(adminRename.json.error, 'admin_protected');
  assert.equal(env.db.accounts.filter((r) => r.nick === '우선김부터먹어').length, 1);
});

test('password 는 현재 비밀번호를 확인한 뒤 새 해시로 바꾼다', async () => {
  const env = makeAccountStore(AccountStore);
  const reg = await register(env, '선우', '1234');
  const token = reg.json.token;
  const oldSalt = env.db.accounts[0].salt;
  const oldHash = env.db.accounts[0].pass_hash;
  env.advance(7000);

  const wrong = await call(env.store, '/account/password', { nick: '선우', token, currentPassword: '0000', newPassword: '5678' });
  assert.equal(wrong.res.status, 401);
  assert.equal(wrong.json.error, 'bad_credentials');
  assert.equal(env.db.accounts[0].pass_hash, oldHash);

  const short = await call(env.store, '/account/password', { nick: '선우', token, currentPassword: '1234', newPassword: '12' });
  assert.equal(short.res.status, 400);
  assert.equal(short.json.error, 'password_too_short');

  const badToken = await call(env.store, '/account/password', { nick: '선우', token: 'deadbeef', currentPassword: '1234', newPassword: '5678' });
  assert.equal(badToken.res.status, 401);
  assert.equal(badToken.json.error, 'bad_token');

  const ok = await call(env.store, '/account/password', { nick: '선우', token, currentPassword: '1234', newPassword: '5678' });
  assert.equal(ok.res.status, 200);
  assert.equal(ok.json.ok, true);
  assert.notEqual(env.db.accounts[0].salt, oldSalt);
  assert.notEqual(env.db.accounts[0].pass_hash, oldHash);
  assert.equal(env.db.accounts[0].token, token, '세션 토큰은 그대로');

  const oldLogin = await call(env.store, '/account/login', { nick: '선우', password: '1234' });
  assert.equal(oldLogin.res.status, 401);
  const newLogin = await call(env.store, '/account/login', { nick: '선우', password: '5678' });
  assert.equal(newLogin.res.status, 200);
  assert.equal(newLogin.json.token, token);
});

test('rename·password 는 잘못된 메서드를 405 로 막는다', async () => {
  const env = makeAccountStore(AccountStore);
  for (const path of ['/account/rename', '/account/password']) {
    const r = await call(env.store, path, undefined, { method: 'GET' });
    assert.equal(r.res.status, 405, path);
    assert.equal(r.res.headers.get('Allow'), 'POST, OPTIONS');
  }
});
