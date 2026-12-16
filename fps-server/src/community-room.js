// CommunityRoom — 커뮤니티 게시판(Q&A · 공략글 · 자유게시판)을 SQLite Durable Object 에 쌓는 저장소.
//
// GET    /community?board=qna|guide|free|all&limit=20&offset=0   → 글 목록(댓글 수 포함)
// POST   /community            { board, title, body, nick, lang, ver } → 글쓰기
// GET    /community/:id                                          → 글 하나 + 댓글
// POST   /community/:id/comments { body, nick, lang, ver }        → 댓글/답글 쓰기
// DELETE /community/:id                                          → (관리자 키) 글 삭제
// DELETE /community/:id/comments/:cid                            → (관리자 키) 댓글 삭제
//
// 무료 요금제의 SQLite 기반 Durable Object(ctx.storage.sql)를 그대로 씁니다.
// 남용 방어: 제목 60자·본문 1,200자·댓글 400자, 게시판 화이트리스트,
// IP 해시 기준 글 15분에 6건·댓글 10분에 20건, 최근 글 500건·댓글 2,000건만 유지.
// IP 원문은 저장하지 않고, 삭제는 서버 관리자 키(x-admin-key)로만 됩니다.

import { jsonResponse, sanitizeName, byteLength } from './protocol.js';

export const COMMUNITY_BOARDS = ['qna', 'guide', 'free'];
export const COMMUNITY_TITLE_MAX = 60;
export const COMMUNITY_BODY_MAX = 1200;
export const COMMUNITY_COMMENT_MAX = 400;
export const COMMUNITY_NICK_MAX = 12;
export const COMMUNITY_LIST_MAX = 40;
export const COMMUNITY_COMMENT_LIST_MAX = 200;
export const COMMUNITY_KEEP_POSTS = 500;
export const COMMUNITY_KEEP_COMMENTS = 2000;
export const COMMUNITY_POST_WINDOW_MS = 15 * 60 * 1000;
export const COMMUNITY_POST_MAX = 6;
export const COMMUNITY_COMMENT_WINDOW_MS = 10 * 60 * 1000;
export const COMMUNITY_COMMENT_RATE_MAX = 20;
export const COMMUNITY_EXCERPT_MAX = 110;

const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

const CREATE_POSTS = `CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  board TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  nick TEXT NOT NULL,
  lang TEXT NOT NULL,
  ver TEXT NOT NULL,
  ip_hash TEXT NOT NULL
)`;
const CREATE_COMMENTS = `CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  body TEXT NOT NULL,
  nick TEXT NOT NULL,
  lang TEXT NOT NULL,
  ver TEXT NOT NULL,
  ip_hash TEXT NOT NULL
)`;
const CREATE_POST_BOARD_INDEX = 'CREATE INDEX IF NOT EXISTS idx_posts_board ON posts(board, id)';
const CREATE_COMMENT_INDEX = 'CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, id)';
const CREATE_RATE = 'CREATE TABLE IF NOT EXISTS community_rate (kind TEXT NOT NULL, ip_hash TEXT NOT NULL, ts INTEGER NOT NULL)';
const CREATE_RATE_INDEX = 'CREATE INDEX IF NOT EXISTS idx_community_rate ON community_rate(kind, ip_hash, ts)';

/** 숫자를 안전한 정수로. */
function toInt(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

/** 여러 언어가 섞여도 깨지지 않게 제어문자만 지우고 길이를 자릅니다. */
function cleanText(raw, max) {
  const s = String(raw == null ? '' : raw)
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_RE, (m) => (m === '\n' ? '\n' : ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return Array.from(s).slice(0, max).join('');
}

/** 게시판 이름 검증 — 'all' 은 목록에서만 허용. */
export function sanitizeBoard(raw, allowAll = false) {
  const board = String(raw == null ? '' : raw).toLowerCase().trim();
  if (allowAll && (board === '' || board === 'all')) return { ok: true, value: 'all' };
  if (COMMUNITY_BOARDS.indexOf(board) < 0) return { ok: false, error: 'invalid_board' };
  return { ok: true, value: board };
}

/** 글쓰기 입력 검증. */
export function sanitizePost(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'invalid_body' };
  const board = sanitizeBoard(raw.board, false);
  if (!board.ok) return { ok: false, error: board.error };
  const title = cleanText(raw.title, COMMUNITY_TITLE_MAX);
  if (Array.from(title).length < 2) return { ok: false, error: 'title_too_short' };
  const body = cleanText(raw.body, COMMUNITY_BODY_MAX);
  if (Array.from(body).length < 2) return { ok: false, error: 'text_too_short' };
  if (byteLength(body) > COMMUNITY_BODY_MAX * 4) return { ok: false, error: 'text_too_long' };
  return { ok: true, value: { board: board.value, title, body, ...sanitizeMeta(raw) } };
}

/** 댓글 입력 검증. */
export function sanitizeComment(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'invalid_body' };
  const body = cleanText(raw.body, COMMUNITY_COMMENT_MAX);
  if (Array.from(body).length < 1) return { ok: false, error: 'text_too_short' };
  if (byteLength(body) > COMMUNITY_COMMENT_MAX * 4) return { ok: false, error: 'text_too_long' };
  return { ok: true, value: { body, ...sanitizeMeta(raw) } };
}

/** 닉네임·언어·버전 — 글과 댓글 공통. */
function sanitizeMeta(raw) {
  const nick = sanitizeName(raw.nick, 'Anonymous').slice(0, COMMUNITY_NICK_MAX);
  const lang = String(raw.lang == null ? '' : raw.lang).toLowerCase() === 'ko' ? 'ko' : 'en';
  const ver = String(raw.ver == null ? '' : raw.ver).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 24) || 'unknown';
  return { nick, lang, ver };
}

/** 목록에 짧게 보여 줄 본문 앞부분 (한 줄로). */
export function excerptOf(body, max = COMMUNITY_EXCERPT_MAX) {
  const one = String(body == null ? '' : body).replace(/\s+/g, ' ').trim();
  const chars = Array.from(one);
  return chars.length > max ? chars.slice(0, max).join('') + '…' : one;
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

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class CommunityRoom {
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
    this.sql.exec(CREATE_POSTS);
    this.sql.exec(CREATE_POST_BOARD_INDEX);
    this.sql.exec(CREATE_COMMENTS);
    this.sql.exec(CREATE_COMMENT_INDEX);
    this.sql.exec(CREATE_RATE);
    this.sql.exec(CREATE_RATE_INDEX);
    this._ready = true;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = (request.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonResponse({}).headers });

    if (path === '/community') {
      if (method === 'POST') return this.createPost(request);
      if (method === 'GET' || method === 'HEAD') return this.list(url);
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, OPTIONS' });
    }

    const commentMatch = path.match(/^\/community\/(\d+)\/comments(?:\/(\d+))?$/);
    if (commentMatch) {
      const postId = toInt(commentMatch[1], 0);
      const commentId = commentMatch[2] ? toInt(commentMatch[2], 0) : 0;
      if (commentId) {
        if (method !== 'DELETE') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'DELETE, OPTIONS' });
        const auth = await this.adminAuth(request);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error, message: '관리자만 지울 수 있어요.' }, auth.status || 403);
        return this.deleteComment(postId, commentId);
      }
      if (method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
      return this.createComment(request, postId);
    }

    const postMatch = path.match(/^\/community\/(\d+)$/);
    if (postMatch) {
      const id = toInt(postMatch[1], 0);
      if (method === 'DELETE') {
        const auth = await this.adminAuth(request);
        if (!auth.ok) return jsonResponse({ ok: false, error: auth.error, message: '관리자만 지울 수 있어요.' }, auth.status || 403);
        return this.deletePost(id);
      }
      if (method !== 'GET' && method !== 'HEAD') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, DELETE, OPTIONS' });
      return this.detail(id);
    }

    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  /** 관리자 키 확인 — 계정 저장소와 같은 방식(x-admin-key + SHA-256 해시). */
  async adminAuth(request) {
    const key = String(request.headers.get('x-admin-key') || '');
    if (!key) return { ok: false, error: 'admin_only', status: 403 };
    const plain = this.env && this.env.ADMIN_KEY ? String(this.env.ADMIN_KEY) : '';
    if (plain && plain === key) return { ok: true, via: 'key' };
    const hash = this.env && this.env.ADMIN_KEY_SHA256 ? String(this.env.ADMIN_KEY_SHA256).toLowerCase() : '';
    if (hash) {
      const got = await sha256Hex(key);
      if (got === hash) return { ok: true, via: 'key' };
    }
    return { ok: false, error: 'bad_admin_key', status: 403 };
  }

  counts() {
    this.ensure();
    const out = { qna: 0, guide: 0, free: 0, total: 0 };
    const rows = this.sql.exec('SELECT board, COUNT(*) AS n FROM posts GROUP BY board').toArray();
    rows.forEach((r) => {
      const b = String(r.board || '');
      if (COMMUNITY_BOARDS.indexOf(b) >= 0) out[b] = toInt(r.n, 0);
      out.total += toInt(r.n, 0);
    });
    return out;
  }

  async overRate(kind, ipHash, windowMs, max, t) {
    this.ensure();
    this.sql.exec('DELETE FROM community_rate WHERE ts < ?', t - 24 * 60 * 60 * 1000);
    const rows = this.sql.exec('SELECT COUNT(*) AS n FROM community_rate WHERE kind = ? AND ip_hash = ? AND ts > ?', kind, ipHash, t - windowMs).toArray();
    return (rows.length ? toInt(rows[0].n, 0) : 0) >= max;
  }

  noteRate(kind, ipHash, t) {
    this.sql.exec('INSERT INTO community_rate (kind, ip_hash, ts) VALUES (?, ?, ?)', kind, ipHash, t);
  }

  clientIp(request) {
    return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'anonymous';
  }

  async createPost(request) {
    let raw = null;
    try {
      raw = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }
    const parsed = sanitizePost(raw);
    if (!parsed.ok) {
      return jsonResponse({
        ok: false, error: parsed.error, boards: COMMUNITY_BOARDS,
        titleMax: COMMUNITY_TITLE_MAX, bodyMax: COMMUNITY_BODY_MAX
      }, 400);
    }
    const v = parsed.value;
    const t = this.now();
    const ipHash = await hashIp(this.clientIp(request), this.env.COMMUNITY_SALT || 'space-fps');
    if (await this.overRate('post', ipHash, COMMUNITY_POST_WINDOW_MS, COMMUNITY_POST_MAX, t)) {
      return jsonResponse({ ok: false, error: 'rate_limited', retryAfterMs: COMMUNITY_POST_WINDOW_MS },
        429, { 'Retry-After': String(Math.ceil(COMMUNITY_POST_WINDOW_MS / 1000)) });
    }
    this.sql.exec(
      'INSERT INTO posts (ts, board, title, body, nick, lang, ver, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      t, v.board, v.title, v.body, v.nick, v.lang, v.ver, ipHash
    );
    this.noteRate('post', ipHash, t);
    return jsonResponse({ ok: true, id: this.lastId('posts'), at: new Date(t).toISOString(), counts: this.trim(), board: v.board }, 201);
  }

  async createComment(request, postId) {
    this.ensure();
    if (!postId) return jsonResponse({ ok: false, error: 'invalid_post' }, 400);
    const exists = this.sql.exec('SELECT id FROM posts WHERE id = ?', postId).toArray();
    if (!exists.length) return jsonResponse({ ok: false, error: 'no_post' }, 404);
    let raw = null;
    try {
      raw = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }
    const parsed = sanitizeComment(raw);
    if (!parsed.ok) {
      return jsonResponse({ ok: false, error: parsed.error, bodyMax: COMMUNITY_COMMENT_MAX }, 400);
    }
    const v = parsed.value;
    const t = this.now();
    const ipHash = await hashIp(this.clientIp(request), this.env.COMMUNITY_SALT || 'space-fps');
    if (await this.overRate('comment', ipHash, COMMUNITY_COMMENT_WINDOW_MS, COMMUNITY_COMMENT_RATE_MAX, t)) {
      return jsonResponse({ ok: false, error: 'rate_limited', retryAfterMs: COMMUNITY_COMMENT_WINDOW_MS },
        429, { 'Retry-After': String(Math.ceil(COMMUNITY_COMMENT_WINDOW_MS / 1000)) });
    }
    this.sql.exec(
      'INSERT INTO comments (post_id, ts, body, nick, lang, ver, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)',
      postId, t, v.body, v.nick, v.lang, v.ver, ipHash
    );
    this.noteRate('comment', ipHash, t);
    const cid = this.lastId('comments');
    this.trim();
    const rows = this.sql.exec('SELECT COUNT(*) AS n FROM comments WHERE post_id = ?', postId).toArray();
    return jsonResponse({
      ok: true, id: cid, postId, at: new Date(t).toISOString(),
      count: rows.length ? toInt(rows[0].n, 0) : 0
    }, 201);
  }

  /** 방금 넣은 글/댓글 id — Durable Object 는 한 번에 하나씩 처리하므로 최신 id 면 충분합니다. */
  lastId(table) {
    const name = table === 'comments' ? 'comments' : 'posts';
    const rows = this.sql.exec('SELECT id FROM ' + name + ' ORDER BY id DESC LIMIT 1').toArray();
    return rows.length ? toInt(rows[0].id, 0) : null;
  }

  list(url) {
    this.ensure();
    const boardRes = sanitizeBoard(url.searchParams.get('board'), true);
    const board = boardRes.ok ? boardRes.value : 'all';
    const limitRaw = url.searchParams.get('limit');
    const limitNum = (limitRaw == null || limitRaw === '') ? NaN : Number(limitRaw);
    const limit = Math.min(COMMUNITY_LIST_MAX, Math.max(1, Number.isFinite(limitNum) ? Math.round(limitNum) : 20));
    const offset = Math.max(0, toInt(url.searchParams.get('offset'), 0));
    const where = board === 'all' ? '' : 'WHERE p.board = ? ';
    const params = board === 'all' ? [limit, offset] : [board, limit, offset];
    const rows = this.sql.exec(
      'SELECT p.id, p.ts, p.board, p.title, p.body, p.nick, p.lang, p.ver, '
      + '(SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS ccount '
      + 'FROM posts p ' + where + 'ORDER BY p.id DESC LIMIT ? OFFSET ?',
      ...params
    ).toArray();
    const totalRows = board === 'all'
      ? this.sql.exec('SELECT COUNT(*) AS n FROM posts').toArray()
      : this.sql.exec('SELECT COUNT(*) AS n FROM posts WHERE board = ?', board).toArray();
    return jsonResponse({
      ok: true,
      board,
      limit,
      offset,
      total: totalRows.length ? toInt(totalRows[0].n, 0) : 0,
      counts: this.counts(),
      items: rows.map((r) => ({
        id: toInt(r.id, 0),
        board: String(r.board || ''),
        title: String(r.title || ''),
        excerpt: excerptOf(r.body),
        nick: String(r.nick || ''),
        lang: String(r.lang || ''),
        ver: String(r.ver || ''),
        at: new Date(toInt(r.ts, 0)).toISOString(),
        comments: toInt(r.ccount, 0)
      }))
    });
  }

  detail(id) {
    this.ensure();
    if (!id) return jsonResponse({ ok: false, error: 'invalid_post' }, 400);
    const rows = this.sql.exec('SELECT id, ts, board, title, body, nick, lang, ver FROM posts WHERE id = ?', id).toArray();
    if (!rows.length) return jsonResponse({ ok: false, error: 'no_post' }, 404);
    const p = rows[0];
    const comments = this.sql.exec(
      'SELECT id, ts, body, nick, lang FROM comments WHERE post_id = ? ORDER BY id ASC LIMIT ?',
      id, COMMUNITY_COMMENT_LIST_MAX
    ).toArray();
    return jsonResponse({
      ok: true,
      post: {
        id: toInt(p.id, 0),
        board: String(p.board || ''),
        title: String(p.title || ''),
        body: String(p.body || ''),
        nick: String(p.nick || ''),
        lang: String(p.lang || ''),
        ver: String(p.ver || ''),
        at: new Date(toInt(p.ts, 0)).toISOString(),
        comments: comments.length
      },
      comments: comments.map((c) => ({
        id: toInt(c.id, 0),
        body: String(c.body || ''),
        nick: String(c.nick || ''),
        lang: String(c.lang || ''),
        at: new Date(toInt(c.ts, 0)).toISOString()
      }))
    });
  }

  deletePost(id) {
    this.ensure();
    const rows = this.sql.exec('SELECT id FROM posts WHERE id = ?', id).toArray();
    if (!rows.length) return jsonResponse({ ok: false, error: 'no_post' }, 404);
    this.sql.exec('DELETE FROM comments WHERE post_id = ?', id);
    this.sql.exec('DELETE FROM posts WHERE id = ?', id);
    return jsonResponse({ ok: true, deleted: 'post', id, counts: this.counts() });
  }

  deleteComment(postId, commentId) {
    this.ensure();
    const rows = this.sql.exec('SELECT id FROM comments WHERE id = ? AND post_id = ?', commentId, postId).toArray();
    if (!rows.length) return jsonResponse({ ok: false, error: 'no_comment' }, 404);
    this.sql.exec('DELETE FROM comments WHERE id = ? AND post_id = ?', commentId, postId);
    return jsonResponse({ ok: true, deleted: 'comment', id: commentId, postId });
  }

  /** 오래된 기록은 버린다(무료 저장공간 보호). */
  trim() {
    const posts = this.sql.exec('SELECT COUNT(*) AS n FROM posts').toArray();
    const nPosts = posts.length ? toInt(posts[0].n, 0) : 0;
    if (nPosts > COMMUNITY_KEEP_POSTS) {
      this.sql.exec('DELETE FROM posts WHERE id IN (SELECT id FROM posts ORDER BY id ASC LIMIT ?)', nPosts - COMMUNITY_KEEP_POSTS);
    }
    const cm = this.sql.exec('SELECT COUNT(*) AS n FROM comments').toArray();
    const nCm = cm.length ? toInt(cm[0].n, 0) : 0;
    if (nCm > COMMUNITY_KEEP_COMMENTS) {
      this.sql.exec('DELETE FROM comments WHERE id IN (SELECT id FROM comments ORDER BY id ASC LIMIT ?)', nCm - COMMUNITY_KEEP_COMMENTS);
    }
    return this.counts();
  }
}
