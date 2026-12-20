# 《리듬 히어로즈》 온라인 서버 (pickle-rhythm-server)

《리듬 히어로즈》의 **온라인 멀티플레이(합동 `coop` · 대전 `versus`, 친구 방 코드 · 온라인 빠른 매칭)** 를 위한
Cloudflare **Workers + Durable Objects**(무료 요금제, SQLite 기반 DO) 실시간 서버입니다.

- 리더보드(전 세계 순위표) API·DB는 **없습니다** — 사용자 지시("리더보드는 빼고").
- 방 정원은 **4명**이고, 모든 상태 브로드캐스트에 `count`·`maxPlayers: 4`·`label("1/4" ~ "4/4")`가 들어갑니다.
- 메시지 규격은 [`PROTOCOL.md`](./PROTOCOL.md), 바로 붙일 수 있는 브라우저 도우미는 [`client/rhythm-net.js`](./client/rhythm-net.js).

---

## 1. 구조

```
rhythm-server/
├─ wrangler.jsonc            Cloudflare Worker 설정 (DO 바인딩 ROOM / MATCH, 무료 요금제 SQLite 마이그레이션)
├─ src/
│  ├─ index.js               Worker 입구: /health, /ws(방 생성·코드 입장·온라인 매치), /rooms/:code, /match/queue
│  ├─ room.js                RhythmRoom Durable Object — 친구 방/매칭된 방 상태·중계·결과 집계 (Hibernation API + Alarm)
│  ├─ matchmaker.js          MatchMaker Durable Object — coop/versus 대기열, N/4 브로드캐스트, 타이머 매칭
│  └─ protocol.js            상수·검증·방 코드 생성·CORS 응답 도구
├─ client/rhythm-net.js      클라이언트용 WebSocket 도우미 (RhythmNet)
├─ scripts/check-config.mjs  wrangler.jsonc 무료 요금제 설정 검사
├─ scripts/verify-live.mjs   배포된/로컬 Worker 를 실제 WebSocket 2~4클라이언트로 검증 (34개 체크)
└─ test/
   ├─ room.test.mjs          RhythmRoom 단위 테스트
   ├─ matchmaker.test.mjs    MatchMaker 단위 테스트
   ├─ worker.test.mjs        Worker 라우팅/CORS 테스트
   ├─ client.test.mjs        RhythmNet 테스트
   ├─ e2e.test.mjs           실제 workerd(Miniflare) + 진짜 WebSocket 2~4클라이언트 통합 테스트
   ├─ serve-local.mjs        로컬 Miniflare 서버 실행 (수동 확인용)
   └─ helpers.mjs            단위 테스트용 가짜 런타임
```

### 요청 처리 흐름

| 요청 | 가는 곳 | 설명 |
|---|---|---|
| `GET /ws?mode=coop&stage=3&nick=선우` | `ROOM` DO(새 랜덤 5자리 코드) | 친구 방 만들기 — `welcome.code` 로 코드가 옵니다 |
| `GET /ws?code=K7M2Q&nick=친구` | `ROOM` DO(`K7M2Q`) | 친구 방 코드로 입장 (없는 코드면 기본 방이 열림) |
| `GET /ws?match=quick&mode=coop&nick=선우` | `MATCH` DO(`QUEUE`) | 온라인 매치 대기열 → `queue`(N/4) → `matched{code,stage,…}` → 위 코드 URL로 재접속 → 자동 시작 |
| `GET /rooms/:code` | `ROOM` DO | 방 상태 JSON (인원/정원/라벨/단계/접속자) |
| `GET /match/queue?mode=coop\|versus` | `MATCH` DO | 대기열 상태 JSON (인원/정원/라벨) |
| `GET /health` | Worker | 서버 생존 확인 + CORS |

- **방장** = 가장 먼저 들어온 사람. 방장이 나가면 다음 사람이 방장이 됩니다.
- 방장이 `{t:'start'}` 를 보내면 서버 시각 기준 `startAt = now + 3000ms`(`COUNTDOWN_MS`)로 전원에게 `start` 를 보내고, `startAt` 에 `playing` 으로 넘어갑니다(DO Alarm).
- 빠른 매칭 방은 `autoStart: true` 로 만들어져, 매칭된 인원이 다 들어오면 방장 없이 서버가 자동으로 `start`(`by:"auto"`)를 보냅니다.
- 게임 중에는 `hit`(`judge: PERFECT/GOOD/MEH/MISS`, `btn: A/B/C`, `combo`, `score`, `accuracy`), `state`, `emote` 가 실시간 중계되고, 결과는 `result` → 전원이 내면 `finished` 로 집계됩니다(합동: 팀 합산 정확도·콤보·클리어 / 대전: 점수 순위·우승자).

---

## 2. 로컬에서 돌려 보기 · 테스트

Node.js 20+ 가 필요합니다. 이 작업 공간에서는 `PATH=/workspace/.tools/node-v20.18.1-linux-x64/bin:$PATH` 로 node 를 씁니다.
(`node_modules` 는 `fps-server/node_modules` 를 가리키는 심볼릭 링크 — `wrangler`, `miniflare`, `ws` 를 그대로 씁니다. 새로 받으려면 `npm install`.)

```bash
cd rhythm-server
npm run check        # 문법 검사
npm test             # wrangler.jsonc 검사 + 단위 테스트 48개 (room 17 · matchmaker 11 · worker 15 · client 5)
npm run test:e2e     # 실제 workerd(Miniflare)에서 WebSocket 2~4클라이언트 통합 테스트 5개
npm run dry-run      # wrangler deploy --dry-run (번들·바인딩 확인)
```

수동으로 로컬 서버를 띄우려면:

```bash
node test/serve-local.mjs     # http://127.0.0.1:8793
curl http://127.0.0.1:8793/health
curl http://127.0.0.1:8793/match/queue?mode=coop
```

### 배포 후 라이브 검증

```bash
node scripts/verify-live.mjs https://pickle-rhythm-server.2550305.workers.dev
# 또는 BASE_URL=http://127.0.0.1:8793 node scripts/verify-live.mjs   (로컬 serve-local 대상)
```

실제 WebSocket 클라이언트로 `/health`, 친구 방(생성→입장 1/4→2/4→시작 3초 카운트다운→hit 중계→coop 집계→rematch),
온라인 매치 coop 2명(1/4→2/4→타이머 matched→자동 시작→finished), versus 4명(4/4 즉시 매칭→순위/우승자)을 확인합니다.
(로컬 Miniflare 기본 설정에서 PASS 34 · FAIL 0 확인)

---

## 3. 배포

이 저장소(`2550305-sketch/pickle-mario`)의 Cloudflare Worker 는 **Workers Builds(GitHub 연동)** 로 배포됩니다.
(`main` 에 푸시하면 Cloudflare 가 `npx wrangler deploy` 를 실행)

### 방법 A — Cloudflare 대시보드에서 새 Worker 만들기 (한 번만, 1분)

기존 `fps-server` Worker(`pickle-mario.2550305.workers.dev`)와 **별도 Worker**로 `rhythm-server` 를 연결합니다.

1. https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Workers** → **Import a repository** (Connect to Git)
2. 저장소 `2550305-sketch/pickle-mario` 선택
3. 설정
   - **Project name / Worker name**: `pickle-rhythm-server` (다른 이름을 쓰면 배포 URL 도 그 이름이 됩니다)
   - **Root directory**: `rhythm-server`
   - Build command: 비움, Deploy command: `npx wrangler deploy`
4. **Deploy** → 끝나면 주소가 나옵니다:
   ```
   https://pickle-rhythm-server.2550305.workers.dev
   ```
   확인: `https://pickle-rhythm-server.2550305.workers.dev/health` → `{"ok":true,"service":"pickle-rhythm-server","version":"1.0.0","maxPlayers":4,...}`
5. 게임에 넣을 WebSocket 주소는 `wss://pickle-rhythm-server.2550305.workers.dev` 입니다.

> 이후로는 `rhythm-server/` 를 수정해 `main` 에 푸시할 때마다 자동 배포됩니다.
> (이름을 다르게 정했다면 그 이름의 `<프로젝트이름>.2550305.workers.dev` 가 주소가 됩니다.)

### 방법 B — wrangler 로 직접 배포 (Cloudflare 로그인이 된 PC 에서)

```bash
cd rhythm-server
npx wrangler login     # 처음 한 번
npx wrangler deploy    # wrangler.jsonc 의 name(pickle-rhythm-server)으로 배포
```

---

## 4. 설정 값 (`wrangler.jsonc` 의 `vars`)

| 변수 | 기본값 | 뜻 |
|---|---|---|
| `COUNTDOWN_MS` | `3000` | 방장이 시작(또는 자동 시작)한 뒤 동기화 카운트다운 길이(ms) |
| `QUICK_FILL_MS` | `10000` | 온라인 매치: 첫 사람이 대기열에 들어온 뒤 최대로 기다리는 시간(ms). 그 전에 4/4가 차면 즉시 매칭 |
| `AUTO_GRACE_MS` | `4000` | 빠른 매칭으로 만든 방에서 매칭된 인원이 다 들어오길 기다리는 여유(ms). 지나면 들어온 사람끼리 자동 시작 |

무료 요금제 한도(하루 10만 요청·13,000 GB-s) 안에서 쓰도록 **WebSocket Hibernation API** 와 **DO Alarm** 을 사용합니다.

---

## 5. 게임 클라이언트(`rhythm/index.html`)에 붙이는 순서 (다음 작업용)

1. `client/rhythm-net.js` 를 게임에 넣고 `const net = new RhythmNet({ base: 'wss://pickle-rhythm-server.2550305.workers.dev', nick })`.
2. 선택 화면에 **온라인** 메뉴 추가:
   - **친구 방 만들기**: 모드(합동/대전)·스테이지(1~11)·연주 방식 선택 → `await net.connectRoom({ mode, stage, playMode })` → `net.code` 표시, `net.label` 로 `1/4` 표시.
   - **코드로 입장**: 5자리 코드 입력 → `await net.connectRoom({ code })`.
   - **온라인 매치**: 모드 선택 → `await net.connectQuick({ mode })` → `queue` 메시지로 `1/4`→`2/4`→`3/4`→`4/4` 표시 → `matched` 가 오면 `await net.connectRoom({ code: m.code })` (대기열 소켓은 서버가 닫음).
3. 방에 들어가면 `welcome`/`join`/`leave`/`host`/`ready`/`settings`/`start`/`room` 으로 대기실 UI(방 코드, 인원 N/4, 참가자, 방장 시작 버튼, 준비 버튼)를 갱신.
4. `start` 를 받으면 `net.startAt`·`net.countdownMs` 로 3-2-1 카운트다운 후 곡 시작. 시작 시각은 **서버 `startAt`** 에 맞춥니다.
5. 게임 중 클라이언트의 `judgeCue()`(또는 화면 판정 표시)에서 `net.sendHit({ judge, btn, combo, score, accuracy, cueId })` 를 보내고, `net.on('message')` 로 다른 사람의 `hit`/`state`/`emote` 를 받아 화면에 표시(예: 상대 판정 문구·실시간 점수판).
6. `finishStage()` 에서 `net.sendResult(res)` (클라이언트 결과 객체의 `rank`·`pass`·`egg`·`stats`·`score`·`acc`→`accuracy`·`maxCombo`·`total`). `finished` 를 받으면 모드별 결과 화면 표시:
   - 합동: `finished.team`(팀 점수·정확도·등급·`cleared`) + 개인 결과
   - 대전: `finished.ranking`/`winner` (1~4위)
   - 방장은 "다시 하기" 버튼 → `net.sendRematch()`; 모두 `rematch`/`room` 을 받으면 대기실로.
7. 대기실에서 방장이 모드/스테이지/연주 방식을 바꾸면 `net.sendSettings({ mode, stage, playMode })`.

전체 메시지 표와 예시는 [`PROTOCOL.md`](./PROTOCOL.md) 에 있습니다.
