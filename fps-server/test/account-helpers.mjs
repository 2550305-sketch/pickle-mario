// AccountStore 테스트용 가짜 SQLite 런타임.
// Cloudflare Durable Object 의 ctx.storage.sql.exec(query, ...params) 중
// accounts-room.js 가 실제로 쓰는 문장만 정확히 흉내냅니다.

export function makeFakeSql() {
  const db = { accounts: [], seq: 0, queries: [] };

  const exec = (query, ...params) => {
    const q = String(query).replace(/\s+/g, ' ').trim();
    db.queries.push(q);
    let m;

    if (/^CREATE (TABLE|INDEX) IF NOT EXISTS/i.test(q)) return cursor([]);

    if (/^SELECT COUNT\(\*\) AS n FROM accounts$/i.test(q)) {
      return cursor([{ n: db.accounts.length }]);
    }

    if ((m = /^SELECT nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at FROM accounts WHERE nick_key = \?$/i.exec(q))) {
      const row = db.accounts.find((r) => r.nick_key === params[0]);
      return cursor(row ? [{ ...row }] : []);
    }

    if ((m = /^INSERT INTO accounts \(nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at\) VALUES \(\?, \?, \?, \?, \?, \?, \?, \?\)$/i.exec(q))) {
      const [nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at] = params;
      if (db.accounts.some((r) => r.nick_key === nick_key)) {
        throw new Error('UNIQUE constraint failed: accounts.nick_key');
      }
      const row = { nick_key, nick, pass_hash, salt, token, data_json, created_at, updated_at };
      db.accounts.push(row);
      return cursor([]);
    }

    if (/^SELECT nick, data_json, created_at, updated_at FROM accounts ORDER BY created_at ASC, nick ASC LIMIT \?$/i.test(q)) {
      const limit = Number(params[0]) || db.accounts.length;
      return cursor(db.accounts.slice().sort((a, b) => (a.created_at - b.created_at) || String(a.nick).localeCompare(String(b.nick))).slice(0, limit));
    }

    if ((m = /^DELETE FROM accounts WHERE nick_key = \?$/i.exec(q))) {
      const i = db.accounts.findIndex((r) => r.nick_key === params[0]);
      if (i >= 0) db.accounts.splice(i, 1);
      return cursor([]);
    }

    if ((m = /^UPDATE accounts SET data_json = \?, updated_at = \? WHERE nick_key = \?$/i.exec(q))) {
      const row = db.accounts.find((r) => r.nick_key === params[2]);
      if (row) { row.data_json = params[0]; row.updated_at = params[1]; }
      return cursor([]);
    }

    if ((m = /^UPDATE accounts SET salt = \?, pass_hash = \?, updated_at = \? WHERE nick_key = \?$/i.exec(q))) {
      const row = db.accounts.find((r) => r.nick_key === params[3]);
      if (row) { row.salt = params[0]; row.pass_hash = params[1]; row.updated_at = params[2]; }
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

/** AccountStore 생성 + 테스트용 시각 제어. */
export function makeAccountStore(AccountStore, { now = 1_800_000_000_000, env = {} } = {}) {
  const fake = makeFakeSql();
  const ctx = { storage: fake.storage };
  const store = new AccountStore(ctx, env);
  let t = now;
  store.now = () => t;
  return {
    store,
    db: fake.db,
    setNow(value) { t = value; },
    advance(ms) { t += ms; }
  };
}

/** POST 요청을 만듭니다. */
export function accountRequest(path, body, { method = 'POST' } = {}) {
  const init = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('https://accounts.internal' + path, init);
}

export const sampleData = (over = {}) => ({
  money: 1250,
  owned: ['ar', 'shotgun'],
  equipped: 'shotgun',
  ownedOutfits: ['hat_wizard'],
  outfit: { hat: 'hat_wizard', top: '', bottom: '' },
  best: { range: { score: 980, acc: 44 }, battle: { easy: { wave: 3 }, normal: { wave: 2 }, hard: { wave: 0 } } },
  kills: 42,
  plays: 11,
  created: 1_700_000_000_000,
  ...over
});
