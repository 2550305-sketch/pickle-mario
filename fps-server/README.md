# 피클 FPS / Space FPS 실시간 서버

피클 FPS의 **친구 온라인 대전(1대1 · 2대2 · 난투)** 을 위한 실시간 서버입니다.
Cloudflare Workers + Durable Objects로 돌아가고, **무료 요금제**에서도 쓸 수 있습니다.

- WebSocket 주소: `wss://<내 워커 주소>/ws?room=<방코드>&nick=<닉네임>`
- 상태 확인: `https://<내 워커 주소>/health`
- 방에 누가 있는지: `https://<내 워커 주소>/rooms/<방코드>`

방 코드 하나마다 Durable Object 하나가 붙고, 그 안에서 접속자 목록·상태·사격·피격·채팅을 중계합니다.
서버는 게임 규칙을 판정하지 않고 **중계와 검증(사칭·도배·깨진 메시지 차단)** 만 합니다.

---

## 1. 준비물

- Cloudflare 계정(무료 가입)
- Node.js 18 이상 (배포 도구 `wrangler` 실행용)

```bash
cd fps-server
npm install
```

> 이미 `node_modules`가 들어 있다면 `npm install`은 건너뛰어도 됩니다.

---

## 2. 배포하기

### 방법 A — 명령어 한 줄 (가장 쉬움)

```bash
cd fps-server
npx wrangler login      # 처음 한 번: 브라우저가 열리면 Cloudflare 로그인/허용
npx wrangler deploy
```

배포가 끝나면 이런 주소가 나옵니다:

```
https://pickle-fps-server.<내-서브도메인>.workers.dev
```

### 방법 B — Cloudflare 대시보드에서 GitHub 연결

1. https://dash.cloudflare.com → **Workers & Pages** → **Create** → **Import a repository**
2. 이 저장소(`2550305-sketch/pickle-mario`)를 고릅니다.
3. 설정에서 **Root directory(루트 디렉터리)** 를 `fps-server` 로 지정합니다.
   - Build command(빌드 명령)는 비워 두고, Deploy command 는 `npx wrangler deploy` 그대로 둡니다.
4. **Deploy** 를 누르면 `wrangler.jsonc` 설정대로 Durable Object까지 함께 만들어집니다.

> 처음 한 번은 `workers.dev` 서브도메인을 정해야 합니다.
> Workers & Pages → **Settings → Domains & Routes** 에서 `workers.dev` 주소를 켜면 됩니다.
> (이미 다른 워커를 쓰고 있다면 그때 만든 서브도메인이 그대로 쓰입니다.)

---

## 3. 내 서버 주소 확인

1. 브라우저에서 `https://pickle-fps-server.<내-서브도메인>.workers.dev/health` 열기
2. 아래처럼 보이면 정상입니다.

```json
{"ok":true,"service":"pickle-fps-server","version":"1.0.0","time":"...","endpoints":{...}}
```

3. 게임에 넣을 주소는 `https` 를 `wss` 로 바꾼 것입니다.

```
wss://pickle-fps-server.<내-서브도메인>.workers.dev
```

게임 코드에서는 이 주소로 이렇게 붙습니다.

```js
const ws = new WebSocket(
  'wss://pickle-fps-server.<내-서브도메인>.workers.dev/ws?room=K7M2Q&nick=' + encodeURIComponent('선우')
);
```

연결하면 서버가 바로 `welcome` 을 보내 줍니다. (`id`, `roster`, `host`, `max` 포함)

---

## 4. 게임 파일과 합치기

이 폴더는 **서버만** 담고 있습니다. 게임 화면(`fps/index.html`)은 기존 파일을 쓰고,
그 안의 PeerJS 연결 부분만 WebSocket으로 바꾸면 됩니다.

- 메시지 종류와 필드: [`PROTOCOL.md`](./PROTOCOL.md)
- 바로 붙일 수 있는 클라이언트 도우미: [`client/net-cloudflare.js`](./client/net-cloudflare.js)

```js
import { CloudNet, makeRoomCode } from './net-cloudflare.js';

const net = new CloudNet({ base: 'wss://pickle-fps-server.<내-서브도메인>.workers.dev', room: makeRoomCode(), nick: '선우' });
net.on('message', netHandle);   // 기존 netHandle 그대로
await net.connect();
```

---

## 5. 방 코드와 인원

| 항목 | 값 |
|---|---|
| 방 코드 | 영문 대문자·숫자 1~12자 (없으면 `LOBBY`) |
| 방 하나 최대 인원 | 기본 8명 |
| 닉네임 | 12글자까지 (제어문자·`<` `>` 제거) |
| 채팅 | 80글자까지 |
| 상태 전송 주기(권장) | 0.09초 (게임 코드 기본값) |

최대 인원은 `wrangler.jsonc` 의 `vars.MAX_PLAYERS` 를 2~32 사이로 바꾸고 다시 배포하면 됩니다.

---

## 6. 무료 요금제에서 쓰는 방법 (이미 설정됨)

- Durable Object는 **SQLite 기반**만 무료입니다.
  `wrangler.jsonc` 의 `migrations.new_sqlite_classes: ["GameRoom"]` 이 그 설정입니다.
  이걸 지우거나 `new_classes` 로 바꾸면 **유료 요금제 안내가 뜨며 배포가 막힙니다.**
- **WebSocket Hibernation API** 를 씁니다. 접속자가 아무것도 안 보내는 동안 Durable Object가 잠들어서
  무료 한도(하루 13,000 GB-s)를 거의 쓰지 않습니다.
  - `{"t":"ping"}` 을 그대로 보내면 **Durable Object를 깨우지 않고** 서버가 `{"t":"pong"}` 을 돌려줍니다.
  - 접속자 정보는 소켓 attachment에 저장해 두어, 잠들었다 깨어도 그대로 복구됩니다.
- 요금이 걱정되면 Cloudflare 대시보드 → Workers & Pages → **Limits** 에서 하루 사용량을 볼 수 있습니다.

---

## 7. 로컬에서 확인하기

```bash
cd fps-server
npm install
npm test                       # 단위 테스트 79개 + 설정 검사 (외부 접속 없음)
npm run check                  # 문법 검사(node --check)
```

실제 workerd에서 WebSocket까지 확인하려면:

```bash
node test/serve-local.mjs      # http://127.0.0.1:8792
# 다른 터미널에서
BASE_URL=http://127.0.0.1:8792 npm run test:e2e
```

`npx wrangler dev` 도 같은 일을 합니다(환경에 따라 시작이 느릴 수 있습니다).

---

## 8. 잘 안 될 때

| 증상 | 원인 / 해결 |
|---|---|
| 배포 시 "Durable Objects require a paid plan" | `wrangler.jsonc` 의 `new_sqlite_classes` 확인. 지웠다면 다시 넣고 배포 |
| `/health` 가 404 | 주소 끝에 `/health` 를 붙였는지 확인. 워커 이름(`pickle-fps-server`)이 바뀌면 주소도 바뀝니다 |
| 연결이 곧바로 끊김 (코드 1015) | 너무 자주 접속했을 때. 잠시 뒤 다시 시도 |
| `room_full` | 방이 정원(기본 8명) 찼음. 다른 방 코드를 쓰거나 `MAX_PLAYERS` 조정 |
| 게임에서 "연결이 끊겼어요" | `wss://` 인지, 주소에 `/ws?room=` 이 붙었는지 확인 |
| 방 코드를 못 찾겠다 | 이 서버는 **방 코드를 미리 만들지 않습니다.** 먼저 들어간 사람이 방장이 되고, 같은 코드로 들어오면 같은 방이 됩니다 |

## 9. 폴더 구성

```
fps-server/
├─ wrangler.jsonc          배포 설정 (Durable Object · 무료 요금제 마이그레이션)
├─ src/
│  ├─ index.js             Worker 입구 (/health, /ws, /rooms/:code)
│  ├─ game-room.js         GameRoom Durable Object (WebSocket Hibernation)
│  ├─ feedback-room.js     FeedbackRoom Durable Object (피드백 SQLite)
│  ├─ accounts-room.js     AccountStore Durable Object (계정 SQLite)
│  └─ protocol.js          메시지 타입·검증·정리 도구
├─ client/net-cloudflare.js  게임에 붙이는 클라이언트 도우미
├─ test/                   단위 테스트 + workerd 통합 테스트
└─ PROTOCOL.md             메시지 규격과 게임 코드 연결 방법
```

## 10. 피드백 API (v6.2)

게임 메인 홀의 `FEEDBACK` 발판이 보내는 플레이어 의견을 저장합니다.

| 경로 | 메서드 | 설명 |
|---|---|---|
| `/feedback` | `POST` | `{ rating(1~5), category, text(2~600자), nick, lang, ver }` 저장 → `201 {ok, id, count}` |
| `/feedback` | `GET` | 최근 피드백 목록 `{ok, count, limit, items[]}` (`?limit=1~50`, 기본 50) |
| `/feedback/status` | `GET` | 저장된 개수 |

- 저장소는 `FeedbackRoom` Durable Object 의 **SQLite**(`ctx.storage.sql`, `feedback` 테이블)입니다. 무료 요금제에서도 동작합니다.
- 방어: 카테고리 화이트리스트(`bug, gameplay, graphics, balance, ui, audio, other`) · 본문 600자 · **IP 해시 기준 15분에 5건** 레이트리밋 · 오래된 기록은 1,000건까지만 유지. IP 원문은 저장하지 않습니다.
- `wrangler.jsonc` 에 `FEEDBACK` 바인딩과 `v2/new_sqlite_classes: ["FeedbackRoom"]` 마이그레이션이 들어 있습니다. 이미 배포한 워커라면 `npx wrangler deploy` 로 새 마이그레이션을 적용하세요.
- 테스트: `node --test test/feedback.test.mjs test/worker.test.mjs`

## 11. 계정 API (v6.5, server 1.3.0) — 닉네임 + 비밀번호 서버 저장

기기 저장(localStorage)이 지워지거나 itch.io 임베드에서 저장이 막혀도, **닉네임 + 비밀번호**로
코인·무기·옷·기록을 서버에서 그대로 불러옵니다.

| 경로 | 메서드 | 설명 |
|---|---|---|
| `/account/register` | `POST` | `{ nick, password, data }` → `201 { ok, nick, token, data, updatedAt }`, 같은 닉네임이면 `409 nick_taken` |
| `/account/login` | `POST` | `{ nick, password }` → `{ ok, nick, token, data, updatedAt }`, 틀리면 `401 bad_credentials` |
| `/account/save` | `POST` | `{ nick, token, data }` → `{ ok, updatedAt }` (게임 중 자동 저장), 토큰이 다르면 `401 bad_token` |
| `/account/rename` | `POST` | (v1.3.0) `{ nick, token, newNick }` → `{ ok, nick, previous, updatedAt }` · 중복 `409 nick_taken` · 관리자 예약 닉네임 `403 nick_reserved` · 관리자 계정 본인 `403 admin_protected` · 토큰 불일치 `401 bad_token` |
| `/account/password` | `POST` | (v1.3.0) `{ nick, token, currentPassword, newPassword }` → `{ ok, nick, updatedAt }` · 현재 비밀번호가 틀리면 `401 bad_credentials` · 새 비밀번호 4~64자 |
| `/account/check` | `GET` | `?nick=` → `{ ok, nick, available }` |
| `/account/status` | `GET` | 저장된 계정 수 (v1.3.0) |

- 저장소는 `AccountStore` Durable Object 의 SQLite(`accounts` 테이블: `nick_key` PK, `nick`, `pass_hash`, `salt`, `token`, `data_json`, `created_at`, `updated_at`).
- 비밀번호는 계정마다 다른 **랜덤 salt + SHA-256(4회 스트레칭)** 으로만 저장하고 원문은 남기지 않습니다. 기기에는 세션 토큰만 보관합니다.
- 닉네임은 공백·대소문자를 무시하고 중복을 막습니다. 로그인 실패는 닉네임이 없든 비밀번호가 틀리든 같은 `401 bad_credentials` 로 답합니다(계정 존재 여부 비노출).
- 데이터는 JSON 객체 하나(최대 60,000바이트). 클라이언트는 2.5초 디바운스 + 앱을 닫을 때(`pagehide`) 자동 저장합니다.
- 같은 기기에서 여러 계정(최대 8개)을 각각 서버 계정과 연결할 수 있습니다.
- **v1.3.0 아이디·비밀번호 변경** — `nick`(아이디)을 바꾸면 같은 행을 새 `nick_key` 로 옮기고 데이터(`data_json.nick` 포함)를 그대로 이어 갑니다. 관리자 계정 `우선김부터먹어` 는 닉네임이 곧 관리자 권한이라 본인 변경을 막고(`admin_protected`), 다른 계정이 그 닉네임으로 바꾸는 사칭도 막습니다(`nick_reserved`). 비밀번호는 토큰 + 현재 비밀번호를 모두 확인한 뒤 새 salt 로 다시 해시하며 세션 토큰은 유지합니다.
- `wrangler.jsonc` 에 `ACCOUNTS` 바인딩과 `v3/new_sqlite_classes: ["AccountStore"]` 마이그레이션이 들어 있습니다. 이미 배포한 워커라면 `npx wrangler deploy` 로 새 마이그레이션을 적용하세요.
- 테스트: `node --test test/accounts.test.mjs test/worker.test.mjs`

## 12. 관리자 API (v7.22 / server 1.2.0) — 계정 목록·삭제

`우선김부터먹어` 계정에서만 쓸 수 있는 관리용 경로입니다. 일반 계정 토큰은 403으로 거절합니다.

| 경로 | 메서드 | 인증 | 설명 |
|---|---|---|---|
| `/admin/accounts` | `GET` | 아래 둘 중 하나 | 전체 계정 목록(닉네임·레벨·XP·코인·킬·플레이·튜토리얼·스토리 클리어·가입/저장 시각) |
| `/admin/accounts/:nick` | `DELETE` | 아래 둘 중 하나 | 계정 삭제(관리자 계정 자신은 `403 admin_protected`) |

인증 방법
1. **관리자 계정 토큰** — `x-admin-token: <우선김부터먹어 계정의 로그인 토큰>` (게임 안 ADMIN 패널이 이 방식을 씁니다)
2. **서버 관리자 키** — `x-admin-key: <키>` — `wrangler secret put ADMIN_KEY` 로 넣은 원문과 비교하고, 없으면 `wrangler.jsonc` vars 의 `ADMIN_KEY_SHA256` 해시와 대조합니다. 저장소에는 해시만 두므로 원문 키는 커밋되지 않습니다.

- 응답에는 비밀번호 해시·salt·토큰이 절대 들어가지 않습니다.
- 인증 없음 `401 admin_auth_required`, 틀린 키 `403 bad_admin_key`, 틀린 토큰 `403 bad_token`.
- 테스트: `node --test test/admin.test.mjs`

## 13. 빈 공터 공용 FFA (v7.50 / server 1.8.0) — `PracticeRoom` Durable Object

Space FPS v7.50 의 **공용 빈 공터** 전용 서버입니다. 대기실(`GAME_ROOM`/`GameRoom` → `LOBBY`)과는 **다른 Durable Object 클래스(`PRACTICE_ROOM` → `PracticeRoom`)** 이고 네임스페이스도 분리(`idFromName('PRACTICE:' + 방)`)되어 있어, 공용 공터에 사람이 몰려도 대기실 인스턴스에는 부하가 가지 않습니다. 게임에서 `공용 공터` 발판을 밟으면 대기실 WebSocket(`/ws?room=LOBBY…`)은 끊고 이 엔드포인트로만 붙습니다.

| 경로 | 메서드 | 설명 |
|---|---|---|
| `/practice/ws?room=PUBLIC&nick=NAME&level=LV` | `GET` (Upgrade: websocket) | 공용 공터 FFA WebSocket (`PracticeRoom`) — 기본 방 `PUBLIC`, 상한 `MAX_PRACTICE`(24) |
| `/practice/status` (`?room=PUBLIC`) | `GET` | 접속자 수·세션 킬/데스·`minLevel` (`kind: 'practice'`) |
| `/practice/rooms/:code` | `GET` | 방 코드로 조회 (대기실 `/rooms/:code` 와 같은 모양) |

- **입장 조건 1차 방어**: `level` 쿼리가 없거나 `PRACTICE_MIN_LEVEL`(기본 15) 미만이면 업그레이드 전에 `403 { error: 'level_locked', minLevel, level }` 로 거절합니다. 어드민 계정 `우선김부터먹어` 는 레벨과 무관하게 통과합니다. (계정 저장소 `AccountStore` 의 레벨 구조는 건드리지 않았고, 서버는 전달받은 값만 검사하는 1차 방어입니다 — 최종 판정은 클라이언트 `LotGate` 가 합니다. 튜토리얼 완료 여부는 서버가 알 수 없어 클라이언트에서만 막습니다.)
- **하는 일**: `st`(위치·시선·체력·무기·복장) · `sh`(사격) · `hit`(피격) · `dead`(사망) · `rs`(리스폰) · `chat`/`emote` 를 중계합니다. 보낸 사람 `id` 는 서버가 다시 찍고(사칭 불가), 숫자는 `scrubNumbers` 로 정리하며, `hit` 은 `by` 를 서버가 고정합니다.
- **세션 킬/데스**: `dead` 보고 때 서버가 소켓 attachment 의 `deaths` 와 킬러의 `kills` 를 올려 `roster` 로 알립니다. **저장소(SQLite)에는 아무것도 쓰지 않습니다** — 보상·리더보드·미션·순위표와는 전혀 연결되지 않습니다(전부 0). 방을 나가거나 잠들면 카운터도 사라집니다.
- **가벼움**: 웨이브·라운드·방장·매치 시작·준비 상태가 없고, WebSocket Hibernation(`ctx.acceptWebSocket`)을 씁니다. 요율 제한은 대기실과 같은 `RATE_WINDOW_MS`/`RATE_MESSAGES_MAX` 입니다.
- `wrangler.jsonc`: `PRACTICE_ROOM` 바인딩 + `"v5": { "new_sqlite_classes": ["PracticeRoom"] }` 마이그레이션 + `vars.MAX_PRACTICE`·`PRACTICE_MIN_LEVEL`. 이미 배포된 워커는 `main` 푸시로 그대로 자동 배포됩니다.
- 테스트: `node --test test/practice.test.mjs test/worker.test.mjs` (PracticeRoom 단위 21개 + `/practice/*` 라우팅)
