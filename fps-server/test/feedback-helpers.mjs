// FeedbackRoom 테스트용 가짜 SQLite 런타임.
// Cloudflare Durable Object 의 ctx.storage.sql.exec(query, ...params) 중
// feedback-room.js 가 실제로 쓰는 문장만 정확히 흉내냅니다.
// (node:sqlite 는 Node 22.5+ 에서만 쓸 수 있어, 테스트는 문장 단위로 해석합니다.)

export function makeFakeSql() {
  const db = { feedback: [], rate: [], nextId: 1, seq: 0, queries: [] };

  const exec = (query, ...params) => {
    const q = String(query).replace(/\s+/g, ' ').trim();
    db.queries.push(q);
    let m;

    if (/^CREATE (TABLE|INDEX) IF NOT EXISTS/i.test(q)) return cursor([]);

    if ((m = /^INSERT INTO feedback \(ts, rating, category, body, nick, lang, ver, country\) VALUES \(\?, \?, \?, \?, \?, \?, \?, \?\)$/i.exec(q))) {
      const [ts, rating, category, body, nick, lang, ver, country] = params;
      const row = { id: db.nextId++, ts, rating, category, body, nick, lang, ver, country };
      db.feedback.push(row);
      return cursor([]);
    }

    if ((m = /^INSERT INTO feedback_rate \(ip_hash, ts\) VALUES \(\?, \?\)$/i.exec(q))) {
      db.rate.push({ ip_hash: params[0], ts: params[1] });
      return cursor([]);
    }

    if ((m = /^DELETE FROM feedback_rate WHERE ts < \?$/i.exec(q))) {
      const cutoff = Number(params[0]);
      db.rate = db.rate.filter((r) => r.ts >= cutoff);
      return cursor([]);
    }

    if ((m = /^DELETE FROM feedback WHERE id IN \(SELECT id FROM feedback ORDER BY id ASC LIMIT \?\)$/i.exec(q))) {
      const n = Number(params[0]);
      const drop = new Set(db.feedback.slice().sort((a, b) => a.id - b.id).slice(0, n).map((r) => r.id));
      db.feedback = db.feedback.filter((r) => !drop.has(r.id));
      return cursor([]);
    }

    if (/^SELECT COUNT\(\*\) AS n FROM feedback$/i.test(q)) {
      return cursor([{ n: db.feedback.length }]);
    }

    if ((m = /^SELECT COUNT\(\*\) AS n FROM feedback_rate WHERE ip_hash = \? AND ts > \?$/i.exec(q))) {
      const [ip, since] = params;
      return cursor([{ n: db.rate.filter((r) => r.ip_hash === ip && r.ts > since).length }]);
    }

    if (/^SELECT id FROM feedback ORDER BY id DESC LIMIT 1$/i.test(q)) {
      const last = db.feedback.slice().sort((a, b) => b.id - a.id)[0];
      return cursor(last ? [{ id: last.id }] : []);
    }

    if ((m = /^SELECT id, ts, rating, category, body, nick, lang, ver, country FROM feedback ORDER BY id DESC LIMIT \?$/i.exec(q))) {
      const n = Number(params[0]);
      return cursor(db.feedback.slice().sort((a, b) => b.id - a.id).slice(0, n).map((r) => ({ ...r })));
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

/** FeedbackRoom 생성 + 테스트용 시각 제어. */
export function makeFeedbackRoom(FeedbackRoom, { now = 1_800_000_000_000, env = {} } = {}) {
  const fake = makeFakeSql();
  const ctx = { storage: fake.storage };
  const room = new FeedbackRoom(ctx, env);
  let t = now;
  room.now = () => t;
  return {
    room,
    db: fake.db,
    setNow(value) { t = value; },
    advance(ms) { t += ms; }
  };
}

/** POST /feedback 요청을 만듭니다. */
export function feedbackRequest(body, { ip = '203.0.113.9', method = 'POST', url = 'https://feedback.internal/feedback' } = {}) {
  const init = { method, headers: { 'Content-Type': 'application/json' } };
  if (ip) init.headers['CF-Connecting-IP'] = ip;
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request(url, init);
}
