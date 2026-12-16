// CommunityRoom 테스트용 가짜 SQLite 런타임.
// Cloudflare Durable Object 의 ctx.storage.sql.exec(query, ...params) 중
// community-room.js 가 실제로 쓰는 문장만 정확히 흉내냅니다.

export function makeFakeSql() {
  const db = { posts: [], comments: [], rate: [], nextPost: 1, nextComment: 1, queries: [] };

  const exec = (query, ...params) => {
    const q = String(query).replace(/\s+/g, ' ').trim();
    db.queries.push(q);
    let m;

    if (/^CREATE (TABLE|INDEX) IF NOT EXISTS/i.test(q)) return cursor([]);

    /* ---- 게시판별 개수 ---- */
    if (/^SELECT board, COUNT\(\*\) AS n FROM posts GROUP BY board$/i.test(q)) {
      const map = new Map();
      db.posts.forEach((p) => map.set(p.board, (map.get(p.board) || 0) + 1));
      return cursor(Array.from(map.entries()).map(([board, n]) => ({ board, n })));
    }

    /* ---- 레이트리밋 ---- */
    if (/^DELETE FROM community_rate WHERE ts < \?$/i.test(q)) {
      const cutoff = Number(params[0]);
      db.rate = db.rate.filter((r) => r.ts >= cutoff);
      return cursor([]);
    }
    if (/^SELECT COUNT\(\*\) AS n FROM community_rate WHERE kind = \? AND ip_hash = \? AND ts > \?$/i.test(q)) {
      const [kind, ip, since] = params;
      return cursor([{ n: db.rate.filter((r) => r.kind === kind && r.ip_hash === ip && r.ts > Number(since)).length }]);
    }
    if (/^INSERT INTO community_rate \(kind, ip_hash, ts\) VALUES \(\?, \?, \?\)$/i.test(q)) {
      db.rate.push({ kind: params[0], ip_hash: params[1], ts: params[2] });
      return cursor([]);
    }

    /* ---- 글 ---- */
    if (/^INSERT INTO posts \(ts, board, title, body, nick, lang, ver, ip_hash\) VALUES \(\?, \?, \?, \?, \?, \?, \?, \?\)$/i.test(q)) {
      const [ts, board, title, body, nick, lang, ver, ip_hash] = params;
      db.posts.push({ id: db.nextPost++, ts, board, title, body, nick, lang, ver, ip_hash });
      return cursor([]);
    }
    if ((m = /^SELECT id FROM (posts|comments) ORDER BY id DESC LIMIT 1$/i.exec(q))) {
      const list = m[1] === 'posts' ? db.posts : db.comments;
      const last = list.slice().sort((a, b) => b.id - a.id)[0];
      return cursor(last ? [{ id: last.id }] : []);
    }
    if (/^SELECT COUNT\(\*\) AS n FROM posts$/i.test(q)) return cursor([{ n: db.posts.length }]);
    if (/^SELECT COUNT\(\*\) AS n FROM posts WHERE board = \?$/i.test(q)) {
      return cursor([{ n: db.posts.filter((p) => p.board === params[0]).length }]);
    }
    if (/^SELECT id FROM posts WHERE id = \?$/i.test(q)) {
      return cursor(db.posts.filter((p) => p.id === Number(params[0])).map((p) => ({ id: p.id })));
    }
    if (/^SELECT p\.id, p\.ts, p\.board, p\.title, p\.body, p\.nick, p\.lang, p\.ver, \(SELECT COUNT\(\*\) FROM comments c WHERE c\.post_id = p\.id\) AS ccount FROM posts p (WHERE p\.board = \? )?ORDER BY p\.id DESC LIMIT \? OFFSET \?$/i.test(q)) {
      const byBoard = /WHERE p\.board = \?/.test(q);
      const board = byBoard ? params[0] : null;
      const limit = Number(params[byBoard ? 1 : 0]);
      const offset = Number(params[byBoard ? 2 : 1]);
      const rows = db.posts
        .filter((p) => !byBoard || p.board === board)
        .sort((a, b) => b.id - a.id)
        .slice(offset, offset + limit)
        .map((p) => ({ ...p, ccount: db.comments.filter((c) => c.post_id === p.id).length }));
      return cursor(rows);
    }
    if (/^SELECT id, ts, board, title, body, nick, lang, ver FROM posts WHERE id = \?$/i.test(q)) {
      return cursor(db.posts.filter((p) => p.id === Number(params[0])).map((p) => ({ ...p })));
    }
    if (/^DELETE FROM posts WHERE id = \?$/i.test(q)) {
      db.posts = db.posts.filter((p) => p.id !== Number(params[0]));
      return cursor([]);
    }
    if (/^DELETE FROM posts WHERE id IN \(SELECT id FROM posts ORDER BY id ASC LIMIT \?\)$/i.test(q)) {
      const n = Number(params[0]);
      const drop = new Set(db.posts.slice().sort((a, b) => a.id - b.id).slice(0, n).map((p) => p.id));
      db.posts = db.posts.filter((p) => !drop.has(p.id));
      return cursor([]);
    }

    /* ---- 댓글 ---- */
    if (/^INSERT INTO comments \(post_id, ts, body, nick, lang, ver, ip_hash\) VALUES \(\?, \?, \?, \?, \?, \?, \?\)$/i.test(q)) {
      const [post_id, ts, body, nick, lang, ver, ip_hash] = params;
      db.comments.push({ id: db.nextComment++, post_id: Number(post_id), ts, body, nick, lang, ver, ip_hash });
      return cursor([]);
    }
    if (/^SELECT COUNT\(\*\) AS n FROM comments$/i.test(q)) return cursor([{ n: db.comments.length }]);
    if (/^SELECT COUNT\(\*\) AS n FROM comments WHERE post_id = \?$/i.test(q)) {
      return cursor([{ n: db.comments.filter((c) => c.post_id === Number(params[0])).length }]);
    }
    if (/^SELECT id, ts, body, nick, lang FROM comments WHERE post_id = \? ORDER BY id ASC LIMIT \?$/i.test(q)) {
      const rows = db.comments
        .filter((c) => c.post_id === Number(params[0]))
        .sort((a, b) => a.id - b.id)
        .slice(0, Number(params[1]))
        .map((c) => ({ id: c.id, ts: c.ts, body: c.body, nick: c.nick, lang: c.lang }));
      return cursor(rows);
    }
    if (/^SELECT id FROM comments WHERE id = \? AND post_id = \?$/i.test(q)) {
      return cursor(db.comments.filter((c) => c.id === Number(params[0]) && c.post_id === Number(params[1])).map((c) => ({ id: c.id })));
    }
    if (/^DELETE FROM comments WHERE id = \? AND post_id = \?$/i.test(q)) {
      db.comments = db.comments.filter((c) => !(c.id === Number(params[0]) && c.post_id === Number(params[1])));
      return cursor([]);
    }
    if (/^DELETE FROM comments WHERE post_id = \?$/i.test(q)) {
      db.comments = db.comments.filter((c) => c.post_id !== Number(params[0]));
      return cursor([]);
    }
    if (/^DELETE FROM comments WHERE id IN \(SELECT id FROM comments ORDER BY id ASC LIMIT \?\)$/i.test(q)) {
      const n = Number(params[0]);
      const drop = new Set(db.comments.slice().sort((a, b) => a.id - b.id).slice(0, n).map((c) => c.id));
      db.comments = db.comments.filter((c) => !drop.has(c.id));
      return cursor([]);
    }

    throw new Error('fake sql: 지원하지 않는 쿼리 — ' + q);
  };

  return { db, storage: { sql: { exec } } };
}

function cursor(rows) {
  return {
    toArray() { return rows; },
    [Symbol.iterator]() { return rows[Symbol.iterator](); },
    one() { return rows[0]; }
  };
}

/** CommunityRoom 생성 + 테스트용 시각 제어. */
export function makeCommunityRoom(CommunityRoom, { now = 1_800_000_000_000, env = {} } = {}) {
  const fake = makeFakeSql();
  const ctx = { storage: fake.storage };
  const room = new CommunityRoom(ctx, env);
  let t = now;
  room.now = () => t;
  return {
    room,
    db: fake.db,
    setNow(value) { t = value; },
    advance(ms) { t += ms; }
  };
}

/** 커뮤니티 API 요청. */
export function communityRequest(path, body, { method = 'GET', headers = {}, ip = '1.2.3.4' } = {}) {
  const init = { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...headers } };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('https://community.internal' + path, init);
}

export const samplePost = (over = {}) => ({
  board: 'qna',
  title: '초보 질문 있어요',
  body: '스토리 1-1 이 계속 어려운데 팁 있나요?',
  nick: '가람',
  lang: 'ko',
  ver: 'v7.44',
  ...over
});
