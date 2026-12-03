// FeedbackRoom — 플레이어 피드백을 SQLite Durable Object 에 쌓는 저장소.
//
// POST /feedback  { rating, category, text, nick, lang, ver }  → 저장
// GET  /feedback?limit=50                                      → 최근 피드백 목록
// GET  /feedback/status                                        → 저장 개수
//
// 무료 요금제의 SQLite 기반 Durable Object(ctx.storage.sql)를 그대로 씁니다.
// 남용 방어: 본문 600자·카테고리 화이트리스트·별점 1~5, IP 해시 기준 15분에 5건,
// 그리고 오래된 기록은 1,000건까지만 남깁니다. IP 원문은 저장하지 않습니다.

import { jsonResponse, sanitizeName, byteLength } from './protocol.js';

export const FEEDBACK_TEXT_MAX = 600;
export const FEEDBACK_NICK_MAX = 12;
export const FEEDBACK_CATEGORIES = ['bug', 'gameplay', 'graphics', 'balance', 'ui', 'audio', 'other'];
export const FEEDBACK_LIST_MAX = 50;
export const FEEDBACK_KEEP = 1000;
export const FEEDBACK_RATE_WINDOW_MS = 15 * 60 * 1000;
export const FEEDBACK_RATE_MAX = 5;
const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

const CREATE_FEEDBACK = `CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  rating INTEGER NOT NULL,
  category TEXT NOT NULL,
  body TEXT NOT NULL,
  nick TEXT NOT NULL,
  lang TEXT NOT NULL,
  ver TEXT NOT NULL,
  country TEXT
)`;
const CREATE_RATE = `CREATE TABLE IF NOT EXISTS feedback_rate (
  ip_hash TEXT NOT NULL,
  ts INTEGER NOT NULL
)`;
const CREATE_RATE_INDEX = 'CREATE INDEX IF NOT EXISTS idx_feedback_rate ON feedback_rate(ip_hash, ts)';
const CREATE_TS_INDEX = 'CREATE INDEX IF NOT EXISTS idx_feedback_ts ON feedback(ts)';

/** 숫자를 안전한 정수로. */
function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

/** 여러 언어가 섞여도 깨지지 않게 제어문자만 지우고 길이를 자릅니다. */
function cleanBody(raw, max = FEEDBACK_TEXT_MAX) {
  const s = String(raw == null ? '' : raw).replace(CONTROL_RE, ' ').replace(/[ \t]+/g, ' ').trim();
  return Array.from(s).slice(0, max).join('');
}

/** 입력 검증. 실패하면 { ok:false, error } 를 돌려줍니다. */
export function sanitizeFeedback(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid_body' };
  }
  const rating = toInt(raw.rating, 0);
  if (rating < 1 || rating > 5) return { ok: false, error: 'invalid_rating' };
  const category = String(raw.category == null ? '' : raw.category).toLowerCase().trim();
  if (FEEDBACK_CATEGORIES.indexOf(category) < 0) return { ok: false, error: 'invalid_category' };
  const text = cleanBody(raw.text);
  if (Array.from(text).length < 2) return { ok: false, error: 'text_too_short' };
  if (byteLength(text) > FEEDBACK_TEXT_MAX * 4) return { ok: false, error: 'text_too_long' };
  const nick = sanitizeName(raw.nick, 'Anonymous').slice(0, FEEDBACK_NICK_MAX);
  const lang = String(raw.lang == null ? '' : raw.lang).toLowerCase() === 'ko' ? 'ko' : 'en';
  const ver = String(raw.ver == null ? '' : raw.ver).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 24) || 'unknown';
  const country = String(raw.country == null ? '' : raw.country).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
  return { ok: true, value: { rating, category, text, nick, lang, ver, country } };
}

/** IP 원문 대신 솔트를 섞은 SHA-256 앞 24자를 남깁니다(레이트리밋용). */
export async function hashIp(ip, salt = 'space-fps') {
  const text = String(ip || 'anonymous') + '|' + String(salt || '');
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (_) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}

export class FeedbackRoom {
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
    this.sql.exec(CREATE_FEEDBACK);
    this.sql.exec(CREATE_TS_INDEX);
    this.sql.exec(CREATE_RATE);
    this.sql.exec(CREATE_RATE_INDEX);
    this._ready = true;
    try { this.cleanupInitialTestData(); } catch (e) {}
  }

  /**
   * v6.2 개발 중에 넣은 테스트 피드백 3건(id 1,2,3 / ver v6.2)을 딱 한 번 지운다.
   * 공개된 삭제 API 를 만들면 누구나 저장소를 비울 수 있으므로, 배포되면 저장소가 스스로
   * 한 번만 정리한다. meta 표 플래그로 재실행을 막고, 세 건이 모두 v6.2 일 때만 지운다.
   * feedback.id 는 AUTOINCREMENT 라 지운 뒤에도 새 글은 4번부터 시작한다(알림 감시의 last_seen_id 와 어긋나지 않음).
   */
  cleanupInitialTestData() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    const done = this.sql.exec("SELECT v FROM meta WHERE k = 'cleanup_v62_test'").toArray();
    if (done.length) return 0;
    let removed = 0;
    const rows = this.sql.exec('SELECT id, ver FROM feedback WHERE id IN (1,2,3)').toArray();
    const allTest = rows.length === 3 && rows.every((r) => String(r.ver || '') === 'v6.2');
    if (allTest) {
      this.sql.exec('DELETE FROM feedback WHERE id IN (1,2,3)');
      removed = 3;
    }
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('cleanup_v62_test', ?)", String(this.now()));
    return removed;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = (request.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonResponse({}).headers });

    if (path === '/feedback') {
      if (method === 'POST') return this.submit(request);
      if (method === 'GET' || method === 'HEAD') return this.list(url);
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, OPTIONS' });
    }
    if (path === '/feedback/status') {
      if (method !== 'GET' && method !== 'HEAD') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, OPTIONS' });
      }
      return jsonResponse({ ok: true, count: this.count(), service: 'pickle-fps-feedback' });
    }
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  count() {
    this.ensure();
    const rows = this.sql.exec('SELECT COUNT(*) AS n FROM feedback').toArray();
    return rows.length ? toInt(rows[0].n, 0) : 0;
  }

  /** 레이트리밋: 같은 IP 해시가 창 안에서 너무 많이 보냈는지. */
  overRateLimit(ipHash, t) {
    this.ensure();
    this.sql.exec('DELETE FROM feedback_rate WHERE ts < ?', t - FEEDBACK_RATE_WINDOW_MS);
    const rows = this.sql.exec('SELECT COUNT(*) AS n FROM feedback_rate WHERE ip_hash = ? AND ts > ?', ipHash, t - FEEDBACK_RATE_WINDOW_MS).toArray();
    const n = rows.length ? toInt(rows[0].n, 0) : 0;
    return n >= FEEDBACK_RATE_MAX;
  }

  noteRate(ipHash, t) {
    this.sql.exec('INSERT INTO feedback_rate (ip_hash, ts) VALUES (?, ?)', ipHash, t);
  }

  async submit(request) {
    let raw = null;
    try {
      raw = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }
    const parsed = sanitizeFeedback(raw);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, error: parsed.error, categories: FEEDBACK_CATEGORIES, textMax: FEEDBACK_TEXT_MAX }, 400);
    }
    const v = parsed.value;
    if (!v.country) v.country = String(request.headers.get('CF-IPCountry') || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
    const t = this.now();
    const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'anonymous';
    const ipHash = await hashIp(ip, this.env.FEEDBACK_SALT || 'space-fps');
    if (this.overRateLimit(ipHash, t)) {
      return jsonResponse({ ok: false, error: 'rate_limited', retryAfterMs: FEEDBACK_RATE_WINDOW_MS }, 429, { 'Retry-After': String(Math.ceil(FEEDBACK_RATE_WINDOW_MS / 1000)) });
    }
    this.sql.exec(
      'INSERT INTO feedback (ts, rating, category, body, nick, lang, ver, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      t, v.rating, v.category, v.text, v.nick, v.lang, v.ver, v.country
    );
    this.noteRate(ipHash, t);
    // 너무 오래된 기록은 버린다(무료 저장공간 보호) — 최근 1,000건 유지
    const total = this.count();
    if (total > FEEDBACK_KEEP) {
      this.sql.exec('DELETE FROM feedback WHERE id IN (SELECT id FROM feedback ORDER BY id ASC LIMIT ?)', total - FEEDBACK_KEEP);
    }
    const rows = this.sql.exec('SELECT id FROM feedback ORDER BY id DESC LIMIT 1').toArray();
    return jsonResponse({ ok: true, id: rows.length ? rows[0].id : null, count: this.count(), at: new Date(t).toISOString() }, 201);
  }

  list(url) {
    this.ensure();
    const raw = toInt(url.searchParams.get('limit'), FEEDBACK_LIST_MAX);
    const limit = Math.min(FEEDBACK_LIST_MAX, Math.max(1, raw || FEEDBACK_LIST_MAX));
    const rows = this.sql.exec(
      'SELECT id, ts, rating, category, body, nick, lang, ver, country FROM feedback ORDER BY id DESC LIMIT ?',
      limit
    ).toArray();
    return jsonResponse({
      ok: true,
      count: this.count(),
      limit,
      items: rows.map((r) => ({
        id: r.id,
        at: new Date(toInt(r.ts, 0)).toISOString(),
        rating: toInt(r.rating, 0),
        category: String(r.category || 'other'),
        text: String(r.body || ''),
        nick: String(r.nick || ''),
        lang: String(r.lang || ''),
        ver: String(r.ver || ''),
        country: String(r.country || '')
      }))
    });
  }
}
