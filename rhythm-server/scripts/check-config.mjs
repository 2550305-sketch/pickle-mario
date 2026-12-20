// wrangler.jsonc 를 파싱해 무료 요금제 배포에 필요한 설정이 다 들어 있는지 검사합니다.
// (JSONC라서 주석을 걷어낸 뒤 JSON으로 읽습니다.)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '..');
const raw = readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8');

const stripped = raw
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\/\/[^\n"']*$/gm, '')
  .replace(/,(\s*[}\]])/g, '$1');

const config = JSON.parse(stripped);

assert.equal(config.name, 'pickle-rhythm-server');
assert.equal(config.main, 'src/index.js');
assert.ok(config.compatibility_date >= '2025-04-01', 'compatibility_date 는 2025-04-01 이후여야 합니다');
assert.match(config.compatibility_date, /^\d{4}-\d{2}-\d{2}$/);

// 무료 요금제: SQLite 기반 Durable Object 두 클래스(RhythmRoom, MatchMaker)가 v1 마이그레이션에 있어야 합니다.
const roomBinding = config.durable_objects?.bindings?.find((b) => b.name === 'ROOM');
assert.ok(roomBinding, 'ROOM Durable Object 바인딩이 필요합니다');
assert.equal(roomBinding.class_name, 'RhythmRoom');

const matchBinding = config.durable_objects?.bindings?.find((b) => b.name === 'MATCH');
assert.ok(matchBinding, 'MATCH Durable Object 바인딩이 필요합니다');
assert.equal(matchBinding.class_name, 'MatchMaker');

const sqliteClasses = config.migrations?.flatMap((m) => m.new_sqlite_classes || []) || [];
assert.ok(sqliteClasses.includes('RhythmRoom'), 'RhythmRoom 은 new_sqlite_classes 에 있어야 합니다');
assert.ok(sqliteClasses.includes('MatchMaker'), 'MatchMaker 은 new_sqlite_classes 에 있어야 합니다');
for (const m of config.migrations || []) {
  assert.ok(m.new_sqlite_classes, 'migrations 에는 new_sqlite_classes 만 씁니다(무료 요금제)');
}

// 리더보드 금지: 리더보드 관련 바인딩·저장소가 없어야 합니다.
for (const b of config.durable_objects.bindings) {
  assert.equal(/leader|rank(board)?|global/i.test(b.name + ' ' + b.class_name), false, '리더보드 관련 바인딩이 있으면 안 됩니다');
}
assert.equal(/leaderboard/i.test(stripped), false, '리더보드 설정이 있으면 안 됩니다');

// vars 기본값
assert.equal(config.vars?.COUNTDOWN_MS, '3000');
assert.equal(config.vars?.QUICK_FILL_MS, '10000');
assert.equal(config.vars?.AUTO_GRACE_MS, '4000');

// main 파일이 실제로 두 DO 클래스와 fetch 를 내보내는지
const mod = await import(resolve(root, config.main));
assert.equal(typeof mod.default?.fetch, 'function', 'Worker 기본 내보내기에 fetch 가 있어야 합니다');
assert.equal(typeof mod.RhythmRoom, 'function', 'RhythmRoom 클래스가 내보내져 있어야 합니다');
assert.equal(typeof mod.MatchMaker, 'function', 'MatchMaker 클래스가 내보내져 있어야 합니다');

console.log('wrangler.jsonc OK:', {
  name: config.name,
  compatibility_date: config.compatibility_date,
  vars: config.vars,
  migration: config.migrations.map((m) => m.tag + '/new_sqlite_classes:' + (m.new_sqlite_classes || []).join(',')).join(' + ')
});
