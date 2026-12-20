// 로컬 검증용: Miniflare(workerd)로 이 Worker를 띄웁니다.
//   node test/serve-local.mjs  → http://127.0.0.1:8793
// 배포 전에 실제 런타임에서 Durable Object / WebSocket Hibernation / Alarm 이 도는지 확인하는 용도입니다.
//   PORT=8793 QUICK_FILL_MS=2000 COUNTDOWN_MS=1000 node test/serve-local.mjs
import { Miniflare } from 'miniflare';

const port = Number(process.env.PORT || 8793);

const mf = new Miniflare({
  modules: true,
  scriptPath: 'src/index.js',
  compatibilityDate: '2025-09-01',
  modulesRules: [{ type: 'ESModule', include: ['**/*.js'], fallthrough: true }],
  durableObjects: { ROOM: 'RhythmRoom', MATCH: 'MatchMaker' },
  bindings: {
    COUNTDOWN_MS: process.env.COUNTDOWN_MS || '3000',
    QUICK_FILL_MS: process.env.QUICK_FILL_MS || '10000',
    AUTO_GRACE_MS: process.env.AUTO_GRACE_MS || '4000'
  },
  host: '127.0.0.1',
  port
});

await mf.ready;
const url = await mf.ready;
console.log('READY', port, url);
process.on('SIGTERM', async () => { await mf.dispose(); process.exit(0); });
process.on('SIGINT', async () => { await mf.dispose(); process.exit(0); });
setInterval(() => {}, 1000);
