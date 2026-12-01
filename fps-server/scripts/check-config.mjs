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

// main 파일이 실제로 GameRoom 을 내보내는지
const mod = await import(resolve(root, config.main));
assert.equal(typeof mod.default?.fetch, 'function', 'Worker 기본 내보내기에 fetch 가 있어야 합니다');
assert.equal(typeof mod.GameRoom, 'function', 'GameRoom 클래스가 내보내져 있어야 합니다');

console.log('wrangler.jsonc OK:', {
  name: config.name,
  compatibility_date: config.compatibility_date,
  maxPlayers: config.vars?.MAX_PLAYERS,
  migration: migration.tag + '/new_sqlite_classes'
});
