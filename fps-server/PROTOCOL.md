# 피클 FPS 서버 메시지 규격

모든 메시지는 **JSON 객체 하나**이고, `t` 필드가 종류입니다.
게임 코드(`fps/index.html`)가 이미 쓰던 짧은 이름(`st`, `sh`, `hit`, `dead`, `rs`, `lb`, `lbcd`, `lbgo`, `start`, `end`)을 그대로 씁니다.

```
클라이언트 ──(JSON)──▶ /ws?room=CODE&nick=NAME ──▶ GameRoom(Durable Object) ──▶ 같은 방의 다른 클라이언트
```

- 서버는 **방 코드별로** Durable Object를 하나씩 만듭니다. 같은 코드로 들어오면 같은 방입니다.
- 방은 미리 만들지 않습니다. **먼저 들어온 사람이 방장**이 됩니다.
- 서버가 정하는 값: `id`(접속자 id, `p1`, `p2`, …), `host`(방장 id), `roster`.
- 서버는 자기 메시지를 보낸 사람에게는 **되돌려 보내지 않습니다**(자기 화면은 이미 알고 있으므로).
  단, `chat`/`emote`/`roster`/`join`/`leave`/`host`/`welcome`/`error`/`pong` 은 예외적으로 본인에게도 갑니다.

---

## 1. 접속

```
GET wss://<워커주소>/ws?room=K7M2Q&nick=선우
```

| 파라미터 | 설명 |
|---|---|
| `room` | 방 코드. 영문 대문자/숫자 1~12자. 없거나 비면 `LOBBY` |
| `nick` | 닉네임. 12글자까지, 제어문자와 `<` `>` 는 제거 |

정원(기본 8명)이 차 있으면 HTTP **503** `{"ok":false,"error":"room_full","max":8}` 로 거절합니다.

---

## 2. 서버 → 클라이언트

### welcome (접속 직후 1회, `hello` 때 1회 더)

```json
{ "t":"welcome", "id":"p2", "code":"K7M2Q", "role":"guest", "host":"p1",
  "roster":[{"id":"p1","name":"선우","team":0,"bot":false,"ready":false,"host":true},
            {"id":"p2","name":"친구","team":1,"bot":false,"ready":false,"host":false}],
  "opt":"1v1", "map":null, "server":"pickle-fps-server", "version":"1.0.0", "max":8 }
```

### roster / join / leave / host

| 타입 | 언제 | 주요 필드 |
|---|---|---|
| `roster` | 누군가 `ready`/닉네임 변경 | `roster`, `host` |
| `join` | 새 사람 입장 (들어온 본인 제외 전원) | `id`, `name`, `team`, `host:bool`, `hostId`, `roster` |
| `leave` | 퇴장 (나간 본인 제외 전원) | `id`, `name`, `reason`, `hostId`, `roster`, `players` |
| `host` | 방장이 나가 다음 사람이 방장이 됨 | `hostId`, `roster` |

`roster` 항목: `{id, name, team, bot:false, ready, host}`.

### pong

- `{"t":"ping"}` (정확히 이 문자열) → 서버가 **Durable Object를 깨우지 않고** `{"t":"pong"}` 을 돌려줍니다.
- `{"t":"ping","ts":123}` → `{"t":"pong","ts":123,"serverTime":...}` (서버가 직접 처리)

### error

```json
{ "t":"error", "code":"not_host", "message":"방장만 시작할 수 있어요." }
```

`code`: `bad_json`, `bad_message`, `missing_type`, `too_large`, `unknown_type`,
`server_type`, `not_host`, `rate_limited`, `empty_text`, `room_full`

### bye

`leave` 를 보낸 사람에게 `{"t":"bye","id":"p2","reason":"..."}` 를 보낸 뒤 소켓을 닫습니다(코드 1000).

---

## 3. 클라이언트 → 서버 (중계 메시지)

아래 타입만 중계됩니다. 나머지는 `unknown_type` 오류입니다.

| 타입 | 뜻 | 서버가 손보는 것 |
|---|---|---|
| `st` / `state` | 실시간 상태 | `id`를 보낸 사람으로 고정(방장은 봇 대신 가능), `x/y/z/yaw/pitch/hp/kills/deaths` 숫자 검사, `hp` 0~200 |
| `sh` / `shoot` | 발사 | `id` 고정, `x/y/z/dx/dy/dz` 숫자 검사, `w` 24자 |
| `hit` | 피격 | `target` 필수, `dmg` 0~500, `by`/`byName` 을 보낸 사람으로 고정 |
| `dead` / `death` | 사망 | `id` 고정(방장은 대신 가능), `byId`/`byName`, `deaths` |
| `rs` / `respawn` | 리스폰 | `id` 고정, `x/z` 필수 |
| `start` / `match_start` | 매치 시작 | **방장만**. `opt`(`1v1`/`2v2`), `map`, `roster` 정리 |
| `end` / `match_end` | 매치 종료 | `by` 추가 |
| `map` | 맵 선택 | **방장만**. `map` 24자 |
| `lb` | 대기장 위치/모션 | `id`/`name` 고정, `x/y/z/yaw/face`, `w`, `m`, `j` |
| `lbcd` | 맵 패드 카운트다운 | `id`/`name` 고정, `map`, `k` 0~1 |
| `lbgo` | 출격 요청 | `id`/`name` 고정, `map` |
| `ready` | 준비 완료 | `roster` 갱신 후 전원에게 |
| `chat` / `emote` | 채팅/이모트 | `id`/`name` 서버가 찍음, `text` 80자 |

예시:

```json
{"t":"st","id":"p2","x":1.5,"y":0,"z":-2,"yaw":0.4,"hp":90,"alive":true}
{"t":"sh","x":1,"y":1.6,"z":-2,"dx":0,"dy":0,"dz":1,"w":"smg"}
{"t":"hit","target":"p1","dmg":34,"head":false}
{"t":"start","opt":"2v2","map":"neon","roster":[{"id":"p1","name":"선우","team":0},{"id":"p2","name":"친구","team":1}]}
{"t":"chat","text":"안녕"}
```

### 서버가 막는 것

- **사칭**: `st`/`sh`/`rs`/`dead` 에 남의 `id`를 넣어도 보낸 사람 id로 바뀝니다.
  (방장만 봇 상태 `id:"nbot1"` 을 대신 보낼 수 있습니다.)
- **로스터 조작**: 클라이언트의 `roster`/`welcome`/`join`/`leave`/`host`/`pong`/`error` 는 무시하고 오류를 돌려줍니다.
- **도배**: 소켓당 5초에 400개를 넘으면 `rate_limited` 후 1008로 닫습니다.
- **큰 메시지**: 8KB 초과는 `too_large`.
- **NaN/Infinity/문자열 좌표**: 해당 필드를 지우고, `x`·`z` 가 없으면 그 상태는 버립니다.

---

## 4. HTTP 엔드포인트

| 경로 | 응답 |
|---|---|
| `GET /health` | `{"ok":true,"service":"pickle-fps-server","version":"1.0.0","time":...}` + CORS |
| `GET /` | 위와 같은 서버 정보 |
| `GET /rooms/K7M2Q` | `{"ok":true,"room":"K7M2Q","count":2,"max":8,"host":"p1","players":[...]}` |
| `OPTIONS *` | 204 + CORS |

---

## 5. 게임 코드(`fps/index.html`)에 붙이는 방법

지금은 PeerJS로 방장이 중계하는 구조입니다. 서버로 바꾸면 **중계·로스터를 서버가 맡고**, 게임 코드는 훨씬 짧아집니다.

| 지금 | 바꿀 것 |
|---|---|
| `netCreateRoom()` (PeerJS 방 만들기) | `net = new CloudNet({base, room: makeRoomCode(), nick}); await net.connect()` |
| `netJoinRoom(code)` | `new CloudNet({base, room: code, nick}).connect()` |
| `netSend()` / `netBroadcast()` | `net.send(msg)` |
| `netHostAccept()`, `ensurePeerLib()`, `newPeer()`, 수동 SDP(`netManual*`) | **삭제** |
| `netLinkClose()` / `netReset()` | `net.close()` |
| `netHandle()` 의 `hello`·`welcome`·`roster` 처리 | 서버가 보낸 `welcome`/`roster`/`join`/`leave`/`host` 를 `NET` 에 반영 |
| `netHandle()` 끝의 `if (NET.role === 'host') netBroadcast(...)` | **삭제** (서버가 중계) |
| `netHostStart()` | `net.send({t:'start', ...})` 후 `beginOnlineMatch(cfg, true)` 로컬 실행 |
| `NET.role` | `NET.myId === NET.host` 로 판정 (`role` 을 계속 쓰려면 welcome의 `role` 값 사용) |
| `NET.myId` | welcome/`net.id` 값 (`p1`, `p2`, …) |
| `NET.code` | 내가 만든/입력한 방 코드 |

`netHandle` 의 게임 처리(`st`, `sh`, `hit`, `dead`, `rs`, `end`, `lb`, `lbcd`, `lbgo`)는 **그대로 두면 됩니다.**

```js
import { CloudNet, makeRoomCode } from './net-cloudflare.js';

const base = 'wss://pickle-fps-server.<내-서브도메인>.workers.dev';

// 방 만들기
const net = new CloudNet({ base, room: makeRoomCode(), nick: NET.name });
net.on('message', (m) => netHandle(m));
await net.connect();
NET.role = 'host'; NET.myId = net.id; NET.code = net.room; NET.roster = net.roster;

// 친구 코드로 들어가기
const guest = new CloudNet({ base, room: code, nick: NET.name });
guest.on('message', (m) => netHandle(m));
await guest.connect();
NET.role = 'guest'; NET.myId = guest.id; NET.code = guest.room; NET.roster = guest.roster;
```

`net.roster` 는 `join`/`leave`/`host` 마다 자동으로 갱신되므로 `syncLobbyPeers()` 를 그대로 호출하면 대기장에 친구가 보입니다.

---

## 6. 방 하나의 흐름 예시

```
선우: connect(room=K7M2Q)        → welcome(id=p1, role=host)
친구: connect(room=K7M2Q)        → welcome(id=p2, role=guest)
                                  ← 선우에게 join(id=p2, roster=[p1,p2])
친구: lb / st                     → 선우에게 그대로
선우: start(map=neon, opt=1v1)    → 친구에게 start
친구: sh / hit                    → 선우에게 그대로
선우: end(winnerId=p2)            → 친구에게 end
친구: close                       → 선우에게 leave(id=p2, players=1)
선우: close                       → 방이 비고 Durable Object는 잠듦
```

## 7. 알아 둘 점

- **같은 사람이 새로고침하면 새 id**를 받습니다(`p3`). 게임에서는 새 참가자로 보입니다.
- 방장이 나가면 남은 사람 중 **먼저 들어온 사람**이 방장이 되고, `host` 메시지가 갑니다.
- 친구가 아무도 없을 때 `start` 를 보내면 방장 화면에서만 매치가 시작됩니다(서버는 중계만 하므로 막지 않음).
- 연결이 잠깐 끊겨도 서버는 그 사람을 바로 빼고 `leave` 를 알립니다. 재접속은 새 참가로 처리합니다.

---

## 8. 공용 빈 공터 FFA — `PracticeRoom` (`/practice/ws`, server 1.8.0)

대기실(`GameRoom`)과 **별도 Durable Object** 입니다. 메시지는 대기실보다 단순합니다.

- 접속: `wss://<worker>/practice/ws?room=PUBLIC&nick=NAME&level=LV` (방 기본값 `PUBLIC`, 정원 `MAX_PRACTICE` 기본 24)
  - `level` 이 `PRACTICE_MIN_LEVEL`(기본 15) 미만이면 `403 { ok:false, error:'level_locked', minLevel, level }` (어드민 `우선김부터먹어` 는 예외)
- 서버 → 클라이언트: `welcome { id, code, roster, server, version, max }`(접속 직후·`hello` 에 답), `join/leave/roster { id, name, roster }`, `st`, `sh`, `hit`, `dead`, `rs`, `chat/emote`, `pong`, `bye`, `error`
  - `roster`: `[{ id, name, kills, deaths, alive }]` — 세션 카운터(저장 안 함)
  - `st` 에는 접속 URL 의 `level` 로 받은 **`lvl`**(0~9999 정수)이 함께 실립니다 (v7.51 — 공용 공터 상대 머리 위 이름표의 `LV.X` 표시용)
- 클라이언트 → 서버: `hello {name}`, `ping {ts}`, `leave`, `st/state { x,y,z,yaw,pitch,hp,alive,w,hat,top,bottom,m,j }`, `sh/shoot { x,y,z,dx,dy,dz,w }`, `hit { target,dmg,head }`, `dead { byId,byName }`, `rs/respawn { x,z }`, `chat/emote { text }`
  - 서버가 `id`(보낸 사람)·`by`(총 쏜 사람)를 다시 찍습니다. `dead` 는 본인 사망 보고이고, 서버가 `deaths+1` 과 킬러 `kills+1` 을 세어 `{ t:'dead', id, name, byId, byName, deaths, kills, roster }` 로 모두에게 보냅니다. 같은 사망의 중복 보고는 무시합니다. `rs` 를 받으면 그 사람은 다시 `alive:true` 입니다.
- HTTP: `GET /practice/status` · `GET /practice/rooms/:code` → `{ ok, service, version, kind:'practice', room, count, max, minLevel, players }`
