// wrangler.jsonc 를 파싱해 무료 요금제 배포에 필요한 설정이 다 들어 있는지 검사합니다.
// (JSONC라서 주석/끝쉼표를 걷어낸 뒤 JSON으로 읽습니다.)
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

assert.equal(config.name, 'pickle-fps-server');
assert.equal(config.main, 'src/index.js');
assert.ok(config.compatibility_date >= '2025-04-01', 'compatibility_date 는 2025-04-01 이후여야 합니다');
assert.match(config.compatibility_date, /^\d{4}-\d{2}-\d{2}$/);

const binding = config.durable_objects?.bindings?.find((b) => b.name === 'GAME_ROOM');
assert.ok(binding, 'GAME_ROOM Durable Object 바인딩이 필요합니다');
assert.equal(binding.class_name, 'GameRoom');

const migration = config.migrations?.[0];
assert.ok(migration, 'migrations 가 필요합니다');
assert.deepEqual(migration.new_sqlite_classes, ['GameRoom'], '무료 요금제는 new_sqlite_classes 여야 합니다');
assert.equal(migration.tag, 'v1');

// 피드백 저장소(FeedbackRoom)도 SQLite 기반 클래스로 등록되어 있어야 합니다.
const feedbackBinding = config.durable_objects?.bindings?.find((b) => b.name === 'FEEDBACK');
assert.ok(feedbackBinding, 'FEEDBACK Durable Object 바인딩이 필요합니다');
assert.equal(feedbackBinding.class_name, 'FeedbackRoom');
const feedbackMigration = config.migrations?.find((m) => (m.new_sqlite_classes || []).includes('FeedbackRoom'));
assert.ok(feedbackMigration, 'FeedbackRoom 은 new_sqlite_classes 마이그레이션에 있어야 합니다');
assert.notEqual(feedbackMigration.tag, 'v1', 'FeedbackRoom 은 v1 이후의 새 마이그레이션 태그로 추가하세요');

// 닉네임 + 비밀번호 계정 저장소(AccountStore)도 SQLite 기반 클래스로 등록되어 있어야 합니다.
const accountsBinding = config.durable_objects?.bindings?.find((b) => b.name === 'ACCOUNTS');
assert.ok(accountsBinding, 'ACCOUNTS Durable Object 바인딩이 필요합니다');
assert.equal(accountsBinding.class_name, 'AccountStore');
const accountsMigration = config.migrations?.find((m) => (m.new_sqlite_classes || []).includes('AccountStore'));
assert.ok(accountsMigration, 'AccountStore 는 new_sqlite_classes 마이그레이션에 있어야 합니다');
assert.notEqual(accountsMigration.tag, 'v1', 'AccountStore 는 v1 이후의 새 마이그레이션 태그로 추가하세요');

// v1.8.0 빈 공터 공용 FFA 전용 PracticeRoom — 대기실(GameRoom)과 다른 클래스로 등록되어 있어야 합니다.
const practiceBinding = config.durable_objects?.bindings?.find((b) => b.name === 'PRACTICE_ROOM');
assert.ok(practiceBinding, 'PRACTICE_ROOM Durable Object 바인딩이 필요합니다');
assert.equal(practiceBinding.class_name, 'PracticeRoom');
const practiceMigration = config.migrations?.find((m) => (m.new_sqlite_classes || []).includes('PracticeRoom'));
assert.ok(practiceMigration, 'PracticeRoom 은 new_sqlite_classes 마이그레이션에 있어야 합니다');
assert.notEqual(practiceMigration.tag, 'v1', 'PracticeRoom 은 v1 이후의 새 마이그레이션 태그로 추가하세요');
assert.ok(config.vars?.MAX_PRACTICE, 'MAX_PRACTICE 변수가 필요합니다');

// main 파일이 실제로 GameRoom 을 내보내는지
const mod = await import(resolve(root, config.main));
assert.equal(typeof mod.default?.fetch, 'function', 'Worker 기본 내보내기에 fetch 가 있어야 합니다');
assert.equal(typeof mod.GameRoom, 'function', 'GameRoom 클래스가 내보내져 있어야 합니다');
assert.equal(typeof mod.FeedbackRoom, 'function', 'FeedbackRoom 클래스가 내보내져 있어야 합니다');
assert.equal(typeof mod.AccountStore, 'function', 'AccountStore 클래스가 내보내져 있어야 합니다');
assert.equal(typeof mod.CommunityRoom, 'function', 'CommunityRoom 클래스가 내보내져 있어야 합니다');
assert.equal(typeof mod.PracticeRoom, 'function', 'PracticeRoom 클래스가 내보내져 있어야 합니다');

console.log('wrangler.jsonc OK:', {
  name: config.name,
  compatibility_date: config.compatibility_date,
  maxPlayers: config.vars?.MAX_PLAYERS,
  maxPractice: config.vars?.MAX_PRACTICE,
  migration: config.migrations.map((m) => m.tag + '/new_sqlite_classes:' + (m.new_sqlite_classes || []).join(',')).join(' + ')
});
