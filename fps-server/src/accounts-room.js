// AccountStore — 닉네임 + 비밀번호 계정을 SQLite Durable Object 에 저장합니다.
//
// POST /account/register { nick, password, data }  → 새 계정 (중복 닉네임 409)
// POST /account/login    { nick, password }        → 저장된 data + 세션 토큰
// POST /account/save     { nick, token, data }     → 토큰 검증 후 data 갱신
// POST /account/rename   { nick, token, newNick }  → (v1.3.0) 닉네임 변경, 데이터 키 이전
// POST /account/password { nick, token, currentPassword, newPassword } → (v1.3.0) 비밀번호 변경
// GET  /account/check?nick=...                     → 닉네임 사용 가능 여부
// GET  /leaderboard?board=story|level|kills|train&page=1&limit=20&nick=내닉 → (v1.5.0) 공개 순위표
//        v1.6.0 — board=train 은 '훈련 레벨'이 아니라 한계돌파(한돌) 단계로 매긴다
//        v1.7.0 — page·limit 으로 전체 순위를 페이지별로 나눠 준다 (totalPages 포함)
// GET  /admin/accounts                             → (관리자 전용) 전체 계정 목록
// DELETE /admin/accounts/:nick                     → (관리자 전용) 계정 삭제
//
// 관리자 경로는 아래 둘 중 하나일 때만 열립니다.
//   ① 헤더 x-admin-token: '우선김부터먹어' 계정의 로그인 토큰 (다른 계정 토큰은 403)
//   ② 헤더 x-admin-key: 서버 관리자 키 (Cloudflare secret ADMIN_KEY, 없으면 ADMIN_KEY_SHA256 해시와 대조)
// 비밀번호 해시·salt·토큰 같은 민감한 값은 목록 응답에 절대 넣지 않습니다.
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

/** 관리자 전용 경로를 쓸 수 있는 유일한 계정. */
export const ADMIN_ACCOUNT_NICK = '우선김부터먹어';
/** 비밀번호 해시·salt·토큰은 목록에 내보내지 않는다 — 이 필드만 골라 담는다. */
export const ADMIN_LIST_MAX = 500;
/* ============================================================
   v1.4.0 — 순위표(LEADERBOARD)
   · GET /leaderboard?board=story|level|kills|train&page=1&limit=20&nick=내닉
   · 계정에 저장된 공개 기록(닉네임·레벨·경험치·처치·스토리 진행도)만으로 순위를 만든다
   · 비밀번호 해시·salt·토큰은 어떤 응답에도 넣지 않는다
   · 관리자 계정('우선김부터먹어')은 진행도가 시험용으로 채워져 있어 순위에서 제외하고
     요청한 닉네임이 관리자면 meAdmin: true 로 알려 준다
   v1.6.0 — board=train(훈련)은 '한돌 기준'으로 바뀌었다:
     ① 한계돌파 단계 합계(breaks) ② 훈련 레벨 합계(trained) ③ 레벨 ④ 처치 ⑤ 닉네임
     (친구 제보: "리더보드에서 트레이닝 순위는 트레이닝말고 한돌기준으로")
   v1.7.0 — 친구 제보: "리더보드는 10등까지 말고 페이지별로 전체순위 볼수있게도 해주세요"
     · page(1부터)·limit(1~50, 기본 20)로 전체 순위를 페이지별로 돌려준다
     · 응답에 page·limit·totalPages·total 을 함께 주고, page 가 범위를 넘으면 마지막 페이지로 맞춘다
     · nick 으로 찾는 '내 순위'(me)는 페이지와 상관없이 전체 순위 기준으로 돌려준다
     · page 를 주지 않으면 예전처럼 1페이지(앞 limit 명) — 기존 호출과 호환
   ============================================================ */
export const LEADERBOARD_MAX = 50;
export const LEADERBOARD_DEFAULT_LIMIT = 20;
export const LEADERBOARD_BOARDS = ['story', 'level', 'kills', 'train'];
/** board 별칭 — 'break'/'한돌' 도 훈련(한돌) 보드로 받아 준다 */
export const LEADERBOARD_ALIASES = { break: 'train', '한돌': 'train', hanol: 'train' };
export const STORY_TOTAL_STAGES = 125;
/* v1.5.0 — 무기 훈련은 Lv.10 까지, 그 뒤로는 한계돌파(Lv.11+)가 제한 없이 이어집니다.
   저장되는 값이 비정상적으로 커지지 않게 서버 쪽 상한만 둡니다. */
export const WUP_TRAIN_CAP = 10;
export const WUP_LEVEL_CAP = 99;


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
    /* v1.3.0 — 아이디(닉네임)·비밀번호 변경 */
    if (path === '/account/rename') {
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.rename(request);
    }
    if (path === '/account/password') {
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.changePassword(request);
    }
    if (path === '/account/check') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return this.check(url);
    }
    /* ---- 관리자 전용: 계정 목록·삭제 (관리자 계정 토큰 또는 서버 관리자 키) ---- */
    if (path === '/admin/accounts' || path.indexOf('/admin/accounts/') === 0) {
      const auth = await this.adminAuth(request);
      if (!auth.ok) {
        return jsonResponse({ ok: false, error: auth.error, message: '관리자만 볼 수 있어요.' }, auth.status || 403);
      }
      if (path === '/admin/accounts') {
        if (method !== 'GET' && method !== 'HEAD') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
        return jsonResponse(this.listAccounts());
      }
      const rawNick = decodeURIComponent(path.slice('/admin/accounts/'.length));
      const nickRes = sanitizeNick(rawNick);
      if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
      if (method !== 'DELETE') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'DELETE, OPTIONS' });
      if (nickKey(nickRes.value) === nickKey(ADMIN_ACCOUNT_NICK)) {
        return jsonResponse({ ok: false, error: 'admin_protected', message: '관리자 계정은 지울 수 없어요.' }, 403);
      }
      const row = this.find(nickRes.value);
      if (!row) return jsonResponse({ ok: false, error: 'no_account' }, 404);
      this.sql.exec('DELETE FROM accounts WHERE nick_key = ?', row.nick_key);
      return jsonResponse({ ok: true, deleted: row.nick, count: this.count(), via: auth.via });
    }

    /* ---- v1.4.0 — 공개 순위표 (인증 없이 읽기 전용) ---- */
    if (path === '/leaderboard') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return this.leaderboard(url);
    }

    if (path === '/account/status') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return jsonResponse({ ok: true, service: 'space-fps-accounts', count: this.count(), version: '1.6.0' });
    }
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  /**
   * 관리자 인증 — ① 관리자 계정의 유효한 토큰 ② 서버 관리자 키.
   * 통과하면 { ok:true, via:'token'|'key' }, 아니면 { ok:false, error }.
   */
  async adminAuth(request) {
    const headers = request.headers;
    const key = String(headers.get('x-admin-key') || '');
    if (key) {
      const envKey = this.env && this.env.ADMIN_KEY ? String(this.env.ADMIN_KEY) : '';
      if (envKey && safeEqual(key, envKey)) return { ok: true, via: 'key' };
      const hash = this.env && this.env.ADMIN_KEY_SHA256 ? String(this.env.ADMIN_KEY_SHA256).toLowerCase() : '';
      if (hash) {
        const got = await sha256Hex(key);
        if (safeEqual(got, hash)) return { ok: true, via: 'key' };
      }
      return { ok: false, error: 'bad_admin_key', status: 403 };
    }

    const token = String(headers.get('x-admin-token') || '');
    if (token) {
      /* 토큰은 계정마다 다르므로, 이 토큰이 '우선김부터먹어' 계정의 것일 때만 관리자다.
         (닉네임 헤더는 HTTP 헤더에 한글을 넣을 수 없어 받지 않는다 — 토큰 비교만으로 충분) */
      const row = this.find(ADMIN_ACCOUNT_NICK);
      if (!row) return { ok: false, error: 'no_account', status: 403 };
      if (!safeEqual(token, row.token)) return { ok: false, error: 'bad_token', status: 403 };
      return { ok: true, via: 'token' };
    }

    return { ok: false, error: 'admin_auth_required', status: 401 };
  }

  /** 전체 계정 목록(민감 정보 제외). */
  listAccounts() {
    this.ensure();
    const rows = this.sql.exec(
      'SELECT nick, data_json, created_at, updated_at FROM accounts ORDER BY created_at ASC, nick ASC LIMIT ?',
      ADMIN_LIST_MAX
    ).toArray();
    const items = rows.map((r) => {
      const d = AccountStore.parseData(r.data_json);
      const story = d.story && typeof d.story === 'object' ? d.story : {};
      return {
        nick: String(r.nick || ''),
        admin: String(r.nick || '') === ADMIN_ACCOUNT_NICK,
        level: Math.max(0, toInt(d.level, 0)),
        xp: Math.max(0, toInt(d.xp, 0)),
        money: Math.max(0, toInt(d.money, 0)),
        kills: Math.max(0, toInt(d.kills, 0)),
        plays: Math.max(0, toInt(d.plays, 0)),
        tutorialDone: d.tutorialDone === true,
        storyCleared: Array.isArray(story.cleared) ? story.cleared.length : 0,
        clientCreatedAt: Math.max(0, toInt(d.created, 0)),
        createdAt: toInt(r.created_at, 0),
        updatedAt: toInt(r.updated_at, 0)
      };
    });
    const total = this.count();
    return { ok: true, service: 'space-fps-accounts', count: items.length, total, items, version: '1.6.0' };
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

  /**
   * 닉네임(아이디) 변경 — 토큰으로 본인 확인 후 데이터 행의 키를 새 닉네임으로 옮깁니다.
   * · 관리자 계정('우선김부터먹어')은 닉네임이 곧 관리자 권한이라 변경을 막습니다.
   * · 다른 계정이 관리자 닉네임으로 바꾸는 사칭도 막습니다.
   * · 중복(공백·대소문자 무시)은 409, 토큰이 다르면 401.
   */
  async rename(request) {
    const body = await this.readBody(request);
    if (!body.ok) return jsonResponse({ ok: false, error: body.error }, 400);
    const raw = body.value;

    const nickRes = sanitizeNick(raw.nick);
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const token = String(raw.token == null ? '' : raw.token);
    const nextRes = sanitizeNick(raw.newNick);
    if (!nextRes.ok) return jsonResponse({ ok: false, error: nextRes.error }, 400);

    const row = this.find(nickRes.value);
    if (!row) return jsonResponse({ ok: false, error: 'no_account' }, 404);
    if (!token || !safeEqual(token, row.token)) {
      return jsonResponse({ ok: false, error: 'bad_token' }, 401);
    }
    if (nickKey(row.nick) === nickKey(ADMIN_ACCOUNT_NICK)) {
      return jsonResponse({ ok: false, error: 'admin_protected', message: '관리자 계정은 닉네임을 바꿀 수 없어요.' }, 403);
    }
    if (nickKey(nextRes.value) === nickKey(ADMIN_ACCOUNT_NICK)) {
      return jsonResponse({ ok: false, error: 'nick_reserved', message: '이 닉네임은 쓸 수 없어요.' }, 403);
    }
    if (nickKey(nextRes.value) === nickKey(row.nick)) {
      return jsonResponse({ ok: true, nick: row.nick, previous: row.nick, unchanged: true, updatedAt: toInt(row.updated_at, 0) });
    }
    if (this.find(nextRes.value)) {
      return jsonResponse({ ok: false, error: 'nick_taken', message: '이미 사용 중인 닉네임이에요.' }, 409);
    }

    const t = this.now();
    const data = AccountStore.parseData(row.data_json);
    data.nick = nextRes.value;
    let dataJson;
    try {
      dataJson = JSON.stringify(data);
    } catch (e) {
      return jsonResponse({ ok: false, error: 'store_failed' }, 500);
    }
    try {
      this.sql.exec(
        'INSERT INTO accounts (nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        nickKey(nextRes.value), nextRes.value, row.pass_hash, row.salt, row.token, dataJson, toInt(row.created_at, t), t
      );
    } catch (e) {
      if (this.find(nextRes.value)) {
        return jsonResponse({ ok: false, error: 'nick_taken', message: '이미 사용 중인 닉네임이에요.' }, 409);
      }
      return jsonResponse({ ok: false, error: 'store_failed' }, 500);
    }
    this.sql.exec('DELETE FROM accounts WHERE nick_key = ?', row.nick_key);
    return jsonResponse({ ok: true, nick: nextRes.value, previous: row.nick, token: row.token, updatedAt: t });
  }

  /**
   * 비밀번호 변경 — 토큰(로그인 상태)과 현재 비밀번호를 모두 확인한 뒤
   * 새 salt 로 해시를 다시 만들어 저장합니다. 세션 토큰은 그대로 둡니다.
   */
  async changePassword(request) {
    const body = await this.readBody(request);
    if (!body.ok) return jsonResponse({ ok: false, error: body.error }, 400);
    const raw = body.value;

    const nickRes = sanitizeNick(raw.nick);
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const token = String(raw.token == null ? '' : raw.token);
    const current = String(raw.currentPassword == null ? '' : raw.currentPassword);
    const nextRes = sanitizePassword(raw.newPassword);
    if (!nextRes.ok) return jsonResponse({ ok: false, error: nextRes.error }, 400);

    const row = this.find(nickRes.value);
    if (!row) return jsonResponse({ ok: false, error: 'no_account' }, 404);
    if (!token || !safeEqual(token, row.token)) {
      return jsonResponse({ ok: false, error: 'bad_token' }, 401);
    }
    const currentHash = await hashPassword(current, row.salt);
    if (!current || !safeEqual(currentHash, row.pass_hash)) {
      return jsonResponse({ ok: false, error: 'bad_credentials', message: '현재 비밀번호가 맞지 않아요.' }, 401);
    }

    const salt = randomHex(16);
    const passHash = await hashPassword(nextRes.value, salt);
    const t = this.now();
    this.sql.exec(
      'UPDATE accounts SET salt = ?, pass_hash = ?, updated_at = ? WHERE nick_key = ?',
      salt, passHash, t, row.nick_key
    );
    return jsonResponse({ ok: true, nick: row.nick, updatedAt: t });
  }

  /**
   * v1.4.0 — 순위표. 데이터 전체를 읽어 점수 순으로 정렬한다(무료 요금제에서 계정 수백 개 규모).
   * 정렬: 해당 보드 점수 → 레벨 → 처치 → 닉네임(가나다/ABC).
   */
  leaderboard(url) {
    this.ensure();
    const boardRaw = String(url.searchParams.get('board') || 'story').toLowerCase();
    const board = LEADERBOARD_BOARDS.indexOf(boardRaw) >= 0 ? boardRaw
      : (LEADERBOARD_ALIASES[boardRaw] || 'story');
    const limitParam = url.searchParams.get('limit');
    const limitNum = (limitParam == null || limitParam === '') ? NaN : Number(limitParam);
    const limit = Math.min(LEADERBOARD_MAX, Math.max(1, Number.isFinite(limitNum) ? Math.round(limitNum) : LEADERBOARD_DEFAULT_LIMIT));
    const pageParam = url.searchParams.get('page');
    const pageNum = (pageParam == null || pageParam === '') ? NaN : Number(pageParam);
    const pageReq = Math.max(1, Number.isFinite(pageNum) ? Math.round(pageNum) : 1);
    const wantNick = nickKey(url.searchParams.get('nick'));

    const rows = this.sql.exec(
      'SELECT nick, data_json, created_at, updated_at FROM accounts ORDER BY created_at ASC, nick ASC LIMIT ?',
      ADMIN_LIST_MAX
    ).toArray();
    const all = rows.map((r) => AccountStore.rankRow(r));
    const ranked = all.filter((it) => !it.admin);
    const score = (it) => (board === 'level' ? it.level : board === 'kills' ? it.kills : it.storyCleared);
    /* v1.6.0 — train 보드는 한돌(breaks) 우선, 동률이면 훈련 레벨(trained) 순 */
    if (board === 'train') {
      ranked.sort((a, b) => (b.breaks - a.breaks)
        || (b.trained - a.trained)
        || (b.level - a.level)
        || (b.kills - a.kills)
        || String(a.nick).localeCompare(String(b.nick)));
    } else {
      ranked.sort((a, b) => (score(b) - score(a))
        || (b.level - a.level)
        || (b.kills - a.kills)
        || String(a.nick).localeCompare(String(b.nick)));
    }
    ranked.forEach((it, i) => { it.rank = i + 1; });

    /* v1.7.0 — 전체 순위를 페이지별로. page 는 1부터, 범위를 넘으면 마지막 페이지로 맞춘다 */
    const total = ranked.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(pageReq, totalPages);
    const start = (page - 1) * limit;
    const items = ranked.slice(start, start + limit).map((it) => AccountStore.publicRow(it));
    const meRow = wantNick ? ranked.find((it) => nickKey(it.nick) === wantNick) : null;
    const adminRow = wantNick ? all.find((it) => it.admin && nickKey(it.nick) === wantNick) : null;

    return jsonResponse({
      ok: true,
      service: 'space-fps-leaderboard',
      board,
      page,
      limit,
      totalPages,
      count: items.length,
      total,
      storyTotal: STORY_TOTAL_STAGES,
      /* v1.6.0 — train 보드의 정렬 기준을 클라이언트가 화면에 그대로 쓸 수 있게 알려 준다 */
      sortBy: board === 'train' ? 'breaks' : board,
      items,
      me: meRow ? AccountStore.publicRow(meRow) : null,
      meAdmin: !!adminRow,
      version: '1.7.0'
    });
  }

  /** 계정 한 줄을 순위 계산용 레코드로. (민감한 값은 읽지 않는다) */
  static rankRow(row) {
    const d = AccountStore.parseData(row.data_json);
    const story = d.story && typeof d.story === 'object' && !Array.isArray(d.story) ? d.story : {};
    const cleared = Array.isArray(story.cleared) ? story.cleared.length : 0;
    const trainMap = d.wlv && typeof d.wlv === 'object' && !Array.isArray(d.wlv) ? d.wlv : {};
    let trained = 0, breaks = 0;
    Object.keys(trainMap).forEach((k) => {
      const lv = Math.max(0, Math.min(WUP_LEVEL_CAP, toInt(trainMap[k], 0)));
      trained += Math.min(WUP_TRAIN_CAP, lv);
      breaks += Math.max(0, lv - WUP_TRAIN_CAP);
    });
    return {
      nick: String(row.nick || ''),
      admin: String(row.nick || '') === ADMIN_ACCOUNT_NICK,
      level: Math.max(1, toInt(d.level, 1)),
      xp: Math.max(0, toInt(d.xp, 0)),
      kills: Math.max(0, toInt(d.kills, 0)),
      plays: Math.max(0, toInt(d.plays, 0)),
      storyCleared: Math.max(0, Math.min(STORY_TOTAL_STAGES, cleared)),
      storyLast: typeof story.last === 'string' ? story.last.slice(0, 40) : '',
      trained: Math.max(0, Math.min(999, trained)),
      breaks: Math.max(0, Math.min(9999, breaks)),
      updatedAt: toInt(row.updated_at, 0),
      rank: 0
    };
  }

  /** 응답에 내보내는 필드만 골라 담는다. */
  static publicRow(it) {
    return {
      rank: it.rank,
      nick: it.nick,
      level: it.level,
      xp: it.xp,
      kills: it.kills,
      plays: it.plays,
      storyCleared: it.storyCleared,
      storyTotal: STORY_TOTAL_STAGES,
      storyLast: it.storyLast,
      trained: it.trained,
      breaks: it.breaks,
      updatedAt: it.updatedAt
    };
  }

  check(url) {
    const nickRes = sanitizeNick(url.searchParams.get('nick'));
    if (!nickRes.ok) return jsonResponse({ ok: false, error: nickRes.error }, 400);
    const row = this.find(nickRes.value);
    return jsonResponse({ ok: true, nick: nickRes.value, available: !row });
  }
}
