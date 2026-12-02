// AccountStore — 닉네임 + 비밀번호 계정을 SQLite Durable Object 에 저장합니다.
//
// POST /account/register { nick, password, data }  → 새 계정 (중복 닉네임 409)
// POST /account/login    { nick, password }        → 저장된 data + 세션 토큰
// POST /account/save     { nick, token, data }     → 토큰 검증 후 data 갱신
// GET  /account/check?nick=...                     → 닉네임 사용 가능 여부
//
// 비밀번호는 Web Crypto SHA-256 + 계정마다 다른 랜덤 salt 로만 저장하고 원문은 남기지 않습니다.
// 기기(브라우저)는 로그인으로 받은 토큰만 보관하므로, 같은 계정을 여러 기기에서 쓰려면
// 닉네임 + 비밀번호로 다시 로그인하면 됩니다.

import { jsonResponse, byteLength } from './protocol.js';

export const ACCOUNT_NICK_MAX = 12;
export const ACCOUNT_NICK_MIN = 1;
export const ACCOUNT_PASS_MIN = 4;
export const ACCOUNT_PASS_MAX = 64;
export const ACCOUNT_DATA_MAX = 60000;   // UTF-8 바이트
export const ACCOUNT_TOKEN_BYTES = 24;

const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

const CREATE_ACCOUNTS = `CREATE TABLE IF NOT EXISTS accounts (
  nick_key TEXT PRIMARY KEY,
  nick TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  token TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`;

/** 닉네임 비교용 키: 공백 제거 + 소문자 (대소문자만 다른 중복 차단). */
export function nickKey(raw) {
  return String(raw == null ? '' : raw).replace(/\s+/g, '').toLowerCase();
}

/** 숫자를 안전한 정수로. */
function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

/** 바이트 배열 → 소문자 hex. */
function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 무작위 hex 문자열. */
export function randomHex(byteLen = 16) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return toHex(new Uint8Array(buf));
}

/** 비밀번호 해시 — salt 를 섞은 SHA-256 을 몇 번 더 돌려 저장합니다. */
export async function hashPassword(password, salt) {
  let h = await sha256Hex('spacefps|' + String(salt) + '|' + String(password));
  for (let i = 0; i < 3; i++) h = await sha256Hex(h + '|' + String(salt));
  return h;
}

/** 길이가 같은 두 문자열을 시간 차이 없이 비교. */
export function safeEqual(a, b) {
  const x = String(a == null ? '' : a);
  const y = String(b == null ? '' : b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** 닉네임 검증 → { ok, value } 또는 { ok:false, error }. */
export function sanitizeNick(raw) {
  const nick = String(raw == null ? '' : raw).replace(CONTROL_RE, '').trim().replace(/\s+/g, ' ');
  const chars = Array.from(nick);
  if (chars.length < ACCOUNT_NICK_MIN) return { ok: false, error: 'invalid_nick' };
  if (chars.length > ACCOUNT_NICK_MAX) return { ok: false, error: 'nick_too_long' };
  if (/[<>]/.test(nick)) return { ok: false, error: 'invalid_nick' };
  return { ok: true, value: nick };
}

/** 비밀번호 검증(4~64자, 공백만으로는 안 됨). */
export function sanitizePassword(raw) {
  const pass = String(raw == null ? '' : raw);
  if (pass.length < ACCOUNT_PASS_MIN) return { ok: false, error: 'password_too_short' };
  if (pass.length > ACCOUNT_PASS_MAX) return { ok: false, error: 'password_too_long' };
  if (!pass.trim()) return { ok: false, error: 'password_too_short' };
  return { ok: true, value: pass };
}

/** 클라이언트가 보낸 게임 데이터(JSON 객체) 검사. */
export function sanitizeAccountData(raw) {
  if (raw == null) return { ok: true, value: {} };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'invalid_data' };
  let text;
  try {
    text = JSON.stringify(raw);
  } catch (e) {
    return { ok: false, error: 'invalid_data' };
  }
  if (byteLength(text) > ACCOUNT_DATA_MAX) return { ok: false, error: 'data_too_large' };
  return { ok: true, value: raw };
}

export class AccountStore {
  constructor(ctx, env = {}) {
    this.ctx = ctx;
    this.env = env || {};
    this._ready = false;
    this.now = () => Date.now();
  }

  get sql() {
    return this.ctx.storage.sql;
  }

  ensure() {
    if (this._ready) return;
    this.sql.exec(CREATE_ACCOUNTS);
    this._ready = true;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = (request.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonResponse({}).headers });

    if (path === '/account/register') {
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.register(request);
    }
    if (path === '/account/login') {
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.login(request);
    }
    if (path === '/account/save') {
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.save(request);
    }
    if (path === '/account/check') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return this.check(url);
    }
    if (path === '/account/status') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return jsonResponse({ ok: true, service: 'space-fps-accounts', count: this.count(), version: '1.1.0' });
    }
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  count() {
    this.ensure();
    const rows = this.sql.exec('SELECT COUNT(*) AS n FROM accounts').toArray();
    return rows.length ? toInt(rows[0].n, 0) : 0;
  }

  find(nick) {
    this.ensure();
    const key = nickKey(nick);
    if (!key) return null;
    const rows = this.sql.exec(
      'SELECT nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at FROM accounts WHERE nick_key = ?',
      key
    ).toArray();
    return rows.length ? rows[0] : null;
  }

  /** data_json 을 안전하게 객체로. 깨져 있으면 빈 객체. */
  static parseData(text) {
    try {
      const v = JSON.parse(String(text || '{}'));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }

  async readBody(request) {
    try {
      const raw = await request.json();
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'invalid_body' };
      return { ok: true, value: raw };
    } catch (e) {
      return { ok: false, error: 'invalid_json' };
    }
  }

  async register(request) {
    const body = await this.readBody(request);
    if (!body.ok) return jsonResponse({ ok: false, error: body.error }, 400);
    const raw = body.value;

    const nickRes = sanitizeNick(raw.nick);
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const passRes = sanitizePassword(raw.password);
    if (!passRes.ok) return jsonResponse({ ok: false, error: passRes.error }, 400);
    const dataRes = sanitizeAccountData(raw.data);
    if (!dataRes.ok) return jsonResponse({ ok: false, error: dataRes.error }, 413);

    if (this.find(nickRes.value)) {
      return jsonResponse({ ok: false, error: 'nick_taken', message: '이미 사용 중인 닉네임이에요.' }, 409);
    }

    const salt = randomHex(16);
    const passHash = await hashPassword(passRes.value, salt);
    const token = randomHex(ACCOUNT_TOKEN_BYTES);
    const t = this.now();
    try {
      this.sql.exec(
        'INSERT INTO accounts (nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        nickKey(nickRes.value), nickRes.value, passHash, salt, token, JSON.stringify(dataRes.value), t, t
      );
    } catch (e) {
      // 동시에 같은 닉네임이 들어온 경우(UNIQUE) — 중복으로 안내
      if (this.find(nickRes.value)) {
        return jsonResponse({ ok: false, error: 'nick_taken', message: '이미 사용 중인 닉네임이에요.' }, 409);
      }
      return jsonResponse({ ok: false, error: 'store_failed' }, 500);
    }

    return jsonResponse({
      ok: true,
      created: true,
      nick: nickRes.value,
      token,
      data: dataRes.value,
      updatedAt: t
    }, 201);
  }

  async login(request) {
    const body = await this.readBody(request);
    if (!body.ok) return jsonResponse({ ok: false, error: body.error }, 400);
    const raw = body.value;

    const nickRes = sanitizeNick(raw.nick);
    const pass = String(raw.password == null ? '' : raw.password);
    if (!nickRes.ok || !pass) return jsonResponse({ ok: false, error: 'bad_credentials' }, 401);

    const row = this.find(nickRes.value);
    // 닉네임이 없든 비밀번호가 틀리든 같은 응답 (계정 존재 여부를 흘리지 않게)
    if (!row) return jsonResponse({ ok: false, error: 'bad_credentials' }, 401);
    const hash = await hashPassword(pass, row.salt);
    if (!safeEqual(hash, row.pass_hash)) return jsonResponse({ ok: false, error: 'bad_credentials' }, 401);

    return jsonResponse({
      ok: true,
      nick: row.nick,
      token: row.token,
      data: AccountStore.parseData(row.data_json),
      updatedAt: toInt(row.updated_at, 0),
      createdAt: toInt(row.created_at, 0)
    });
  }

  async save(request) {
    const body = await this.readBody(request);
    if (!body.ok) return jsonResponse({ ok: false, error: body.error }, 400);
    const raw = body.value;

    const nickRes = sanitizeNick(raw.nick);
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const token = String(raw.token == null ? '' : raw.token);
    const dataRes = sanitizeAccountData(raw.data);
    if (!dataRes.ok) return jsonResponse({ ok: false, error: dataRes.error }, 413);

    const row = this.find(nickRes.value);
    if (!row) return jsonResponse({ ok: false, error: 'no_account' }, 404);
    if (!token || !safeEqual(token, row.token)) {
      return jsonResponse({ ok: false, error: 'bad_token' }, 401);
    }

    const t = this.now();
    this.sql.exec(
      'UPDATE accounts SET data_json = ?, updated_at = ? WHERE nick_key = ?',
      JSON.stringify(dataRes.value), t, row.nick_key
    );
    return jsonResponse({ ok: true, nick: row.nick, updatedAt: t });
  }

  check(url) {
    const nickRes = sanitizeNick(url.searchParams.get('nick'));
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const row = this.find(nickRes.value);
    return jsonResponse({ ok: true, nick: nickRes.value, available: !row });
  }
}
