import test from 'node:test';
import assert from 'node:assert/strict';

import { AccountStore, ADMIN_ACCOUNT_NICK } from '../src/accounts-room.js';
import { makeAccountStore, accountRequest, sampleData } from './account-helpers.mjs';

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function call(store, path, body, opts = {}) {
  const res = await store.fetch(accountRequest(path, body, opts));
  const json = await res.json();
  return { res, json };
}

async function adminStore({ key = '', keyHash = '' } = {}) {
  const env = makeAccountStore(AccountStore, { env: { ADMIN_KEY: key, ADMIN_KEY_SHA256: keyHash } });
  const reg = await call(env.store, '/account/register', { nick: ADMIN_ACCOUNT_NICK, password: '1234', data: sampleData({ plays: 30, level: 12 }) });
  assert.equal(reg.res.status, 201);
  const other = await call(env.store, '/account/register', { nick: '일반유저', password: '1234', data: sampleData({ plays: 2 }) });
  assert.equal(other.res.status, 201);
  return { env, adminToken: reg.json.token, otherToken: other.json.token };
}

const listReq = (headers = {}, method = 'GET') =>
  new Request('https://accounts.internal/admin/accounts', { method, headers });

test('관리자 인증이 없으면 /admin/accounts 는 401', async () => {
  const { env } = await adminStore();
  const res = await env.store.fetch(listReq());
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.ok, false);
  assert.equal(json.error, 'admin_auth_required');
});

test('관리자 계정의 토큰이면 목록을 주고, 민감한 값은 빠진다', async () => {
  const { env, adminToken } = await adminStore();
  const res = await env.store.fetch(listReq({ 'x-admin-token': adminToken }));
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ok, true);
  assert.equal(json.count, 2);
  assert.equal(json.total, 2);
  const admin = json.items.find((it) => it.nick === ADMIN_ACCOUNT_NICK);
  const user = json.items.find((it) => it.nick === '일반유저');
  assert.equal(admin.admin, true);
  assert.equal(admin.level, 12);
  assert.equal(admin.plays, 30);
  assert.equal(user.admin, false);
  assert.ok(admin.createdAt > 0 && admin.updatedAt > 0);
  const text = JSON.stringify(json);
  assert.equal(text.includes(adminToken), false);
  assert.equal(text.includes('pass_hash'), false);
  assert.equal(text.includes('"salt"'), false);
});

test('다른 계정의 토큰·틀린 토큰은 403 (일반 계정에 목록 권한 없음)', async () => {
  const { env, otherToken, adminToken } = await adminStore();
  for (const headers of [
    { 'x-admin-token': otherToken },
    { 'x-admin-token': otherToken.split('').reverse().join('') },
    { 'x-admin-token': adminToken.slice(0, -1) + (adminToken.endsWith('0') ? '1' : '0') }
  ]) {
    const res = await env.store.fetch(listReq(headers));
    assert.equal(res.status, 403, JSON.stringify(headers));
    const json = await res.json();
    assert.equal(json.ok, false);
  }
});

test('서버 관리자 키 — 원문(ADMIN_KEY)과 해시(ADMIN_KEY_SHA256) 둘 다 통과, 틀리면 403', async () => {
  const key = 'a'.repeat(64);
  const { env } = await adminStore({ key, keyHash: await sha256Hex('b'.repeat(64)) });
  const good = await env.store.fetch(listReq({ 'x-admin-key': key }));
  assert.equal(good.status, 200);
  assert.equal((await good.json()).count, 2);

  const viaHash = await adminStore({ keyHash: await sha256Hex('c'.repeat(64)) });
  const good2 = await viaHash.env.store.fetch(listReq({ 'x-admin-key': 'c'.repeat(64) }));
  assert.equal(good2.status, 200);

  const bad = await env.store.fetch(listReq({ 'x-admin-key': 'd'.repeat(64) }));
  assert.equal(bad.status, 403);
  assert.equal((await bad.json()).error, 'bad_admin_key');

  const none = await (await adminStore()).env.store.fetch(listReq({ 'x-admin-key': 'e'.repeat(64) }));
  assert.equal(none.status, 403);
});

test('DELETE /admin/accounts/:nick — 관리자만, 관리자 계정 자신은 보호', async () => {
  const { env, adminToken } = await adminStore();
  const auth = { 'x-admin-token': adminToken };
  const noAuth = await env.store.fetch(new Request('https://accounts.internal/admin/accounts/%EC%9D%BC%EB%B0%98%EC%9C%A0%EC%A0%80', { method: 'DELETE' }));
  assert.equal(noAuth.status, 401);

  const self = await env.store.fetch(new Request('https://accounts.internal/admin/accounts/' + encodeURIComponent(ADMIN_ACCOUNT_NICK), { method: 'DELETE', headers: auth }));
  assert.equal(self.status, 403);
  assert.equal((await self.json()).error, 'admin_protected');

  const del = await env.store.fetch(new Request('https://accounts.internal/admin/accounts/' + encodeURIComponent('일반유저'), { method: 'DELETE', headers: auth }));
  assert.equal(del.status, 200);
  const json = await del.json();
  assert.equal(json.ok, true);
  assert.equal(json.deleted, '일반유저');
  assert.equal(json.count, 1);

  const again = await env.store.fetch(new Request('https://accounts.internal/admin/accounts/' + encodeURIComponent('일반유저'), { method: 'DELETE', headers: auth }));
  assert.equal(again.status, 404);
});

test('관리자 경로 메서드 제한', async () => {
  const { env, adminToken } = await adminStore();
  const auth = { 'x-admin-token': adminToken };
  const post = await env.store.fetch(listReq(auth, 'POST'));
  assert.equal(post.status, 405);
});
