// 로컬 검증용: Miniflare(workerd)로 이 Worker를 띄웁니다.
//   node test/serve-local.mjs  → http://127.0.0.1:8792
// 배포 전에 실제 런타임에서 Durable Object / WebSocket Hibernation 이 도는지 확인하는 용도입니다.
import { Miniflare } from 'miniflare';

const port = Number(process.env.PORT || 8792);

const mf = new Miniflare({
  modules: true,
  scriptPath: 'src/index.js',
  compatibilityDate: '2025-09-01',
  compatibilityFlags: ['nodejs_compat'],
  modulesRules: [{ type: 'ESModule', include: ['**/*.js'], fallthrough: true }],
  durableObjects: { GAME_ROOM: 'GameRoom', PRACTICE_ROOM: 'PracticeRoom' },
  bindings: { MAX_PLAYERS: process.env.MAX_PLAYERS || '8', MAX_PRACTICE: process.env.MAX_PRACTICE || '24' },
  host: '127.0.0.1',
  port
});

await mf.ready;
const url = await mf.ready;
console.log('READY', port, url);
process.on('SIGTERM', async () => { await mf.dispose(); process.exit(0); });
setInterval(() => {}, 1000);
