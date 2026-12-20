# 《리듬 히어로즈》 온라인 서버 메시지 규격 (PROTOCOL)

모든 메시지는 **JSON 객체 하나**이고 `t` 필드가 종류입니다.
방 하나마다 Durable Object(`RhythmRoom`)가 하나 붙고, 온라인 매치 대기열은 Durable Object(`MatchMaker`, 이름 `QUEUE`) 하나가 모드별(`coop` / `versus`)로 관리합니다.

> **리더보드(전 세계 순위표) API·DB는 없습니다.** (사용자 지시: "리더보드는 빼고")
> 서버가 다루는 것은 친구 방·온라인 매치의 대기/진행/결과뿐입니다.

```
친구 방 : 클라이언트 ──(JSON)──▶ /ws?code=K7M2Q&nick=이름 ──▶ RhythmRoom {코드} ──▶ 같은 방 전원
방 만들기: 클라이언트 ──▶ /ws?mode=coop&stage=3&nick=이름 ──▶ RhythmRoom(랜덤 5자리 코드) ──▶ welcome.code
온라인 매치: 클라이언트 ──▶ /ws?match=quick&mode=coop&nick=이름 ──▶ MatchMaker(QUEUE)
              ── matched{code,stage,...} ──▶ 클라이언트가 /ws?code=... 로 다시 접속 ──▶ RhythmRoom(자동 시작)
```

---

## 1. 접속 URL

| 용도 | URL | 설명 |
|---|---|---|
| 친구 방 만들기 | `wss://<호스트>/ws?mode=coop&stage=3&nick=선우` | `code` 없이 `mode`를 주면 새 방. `stage`는 1~11(생략 시 1), `playMode`는 `real`(기본)·`practice`. 5자리 코드가 발급되어 `welcome.code`로 옵니다. (`create=1`·`code=NEW`·`action=create`도 같은 뜻) |
| 친구 방 코드 입장 | `wss://<호스트>/ws?code=K7M2Q&nick=친구` | 방 코드는 대소문자 무관(대문자로 정리). 없는 코드로 들어오면 기본(`coop`·1스테이지·`real`) 방이 열리고 들어온 사람이 방장. |
| 온라인 매치(랜덤 빠른 매칭) | `wss://<호스트>/ws?match=quick&mode=coop&nick=선우` | `mode` 필수(`coop` \| `versus`). 대기열에서 `queue` → `matched` 를 받은 뒤 위 코드 입장 URL 로 다시 접속. |
| 서버 확인 | `GET https://<호스트>/health` | `{ok:true, service:"pickle-rhythm-server", version:"1.0.0", maxPlayers:4, endpoints:{...}}` + CORS |
| 방 상태 | `GET https://<호스트>/rooms/K7M2Q` | `{ok:true, code, mode, stage, playMode, state, host, hostId, count, maxPlayers:4, label:"2/4", players:[...], autoStart, startAt, serverTime}` |
| 대기열 상태 | `GET https://<호스트>/match/queue?mode=coop` | `{ok:true, mode, count, maxPlayers:4, label:"1/4", need:3, players:[{id,name}], fillAt, serverTime}` |

공통 규칙
- `nick`: 12글자까지(이모지 포함), 제어문자와 `<` `>` 제거. 비면 `플레이어`.
- 방 정원은 **4명**(`maxPlayers: 4`). `count` 는 **본인 포함 현재 인원**, `label` 은 `"1/4"`·`"2/4"`·`"3/4"`·`"4/4"` 형식입니다. **방 상태/대기열과 관련된 모든 브로드캐스트에 `count`·`maxPlayers`·`label` 이 들어 있습니다.**
- `mode`: `coop`(합동 — 같은 스테이지/곡을 나란히 플레이, 팀 합산 정확도·콤보·클리어) 또는 `versus`(대전 — 각자 점수/콤보/정확도를 겨룸).
- `stage`: 1~11 정수. `playMode`: `real`(실전 전용곡, 기본) 또는 `practice`(전 스테이지 공통 연습곡).
- 방 번호(`id`): `p1`, `p2`, … (먼저 들어온 순서, 나가도 번호 재사용 안 함). 대기열 번호는 `q1`, `q2`, …
- 잘못된 값(예: `stage=12`)은 HTTP 거절 또는 `error` 메시지로 돌아옵니다.

---

## 2. 친구 방 — 서버 → 클라이언트

### welcome — 접속 직후 1회 (새로 들어온 본인에게만)

```json
{
  "t": "welcome", "context": "room",
  "id": "p1", "name": "선우",
  "code": "K7M2Q", "mode": "coop", "stage": 3, "playMode": "real",
  "state": "lobby", "startAt": 0, "countdownMs": 3000,
  "host": "p1", "hostId": "p1", "isHost": true,
  "count": 1, "maxPlayers": 4, "label": "1/4",
  "players": [{"id":"p1","name":"선우","host":true,"ready":false,"slot":0,"connected":true}],
  "autoStart": false,
  "server": "pickle-rhythm-server", "version": "1.0.0", "serverTime": 1797789000000
}
```
- `state`: `lobby` | `countdown` | `playing` | `results`
- `players` 항목: `{id, name, host, ready, slot(0부터), connected}`
- `autoStart: true` 는 빠른 매칭으로 만들어진 방(정원이 차면 자동으로 시작).
- `host`/`hostId` 는 방장 id. **방장은 가장 먼저 들어온 사람**이며, 방장이 나가면 다음 사람으로 바뀝니다.

### 공통 상태 필드

아래의 거의 모든 방 메시지에는 최신 인원이 함께 옵니다:
`count`(본인 포함), `maxPlayers: 4`, `label: "N/4"`, 그리고 `players` 배열(최신 순서·방장 표시·ready 포함).

### join / leave / host

| 타입 | 언제 | 받는 사람 | 주요 필드 |
|---|---|---|---|
| `join` | 새 사람 입장 | 들어온 본인 **제외** 전원 | `id`, `name`, `code`, `state`, `host`, `hostId`, `count`, `maxPlayers`, `label`, `players` |
| `leave` | 퇴장(leave 메시지 또는 소켓 끊김) | 나간 본인 제외 남은 사람 | `id`, `name`, `reason`, `host`, `hostId`, `count`, `maxPlayers`, `label`, `players` |
| `host` | 방장이 나가 다음 사람이 방장이 됨 | 남은 사람 전원 | `host`, `hostId`, `count`, `maxPlayers`, `label`, `players` |

예: 2번째 친구 입장 → 기존 사람에게
```json
{ "t":"join", "id":"p2", "name":"친구", "code":"K7M2Q", "state":"lobby",
  "host":"p1", "hostId":"p1", "count":2, "maxPlayers":4, "label":"2/4",
  "players":[{"id":"p1","name":"선우","host":true,"ready":true,"slot":0,"connected":true},
             {"id":"p2","name":"친구","host":false,"ready":false,"slot":1,"connected":true}],
  "serverTime": 1797789012345 }
```

### ready / settings

| 타입 | 언제 | 받는 사람 | 주요 필드 |
|---|---|---|---|
| `ready` | 누군가 준비 상태 변경 | 전원(보낸 본인 포함) | `id`, `name`, `ready`, `host`, `hostId`, `count`, `maxPlayers`, `label`, `players` |
| `settings` | 방장이 모드/스테이지/연주방식 변경 | 전원 | `mode`, `stage`, `playMode`, `host`, `hostId`, `count`, `maxPlayers`, `label`, `players` |

### start / cancel — 방장 시작/취소

`start` — 방장이 시작(또는 빠른 매칭 방의 자동 시작). 전원에게 갑니다.
```json
{
  "t": "start", "code": "K7M2Q",
  "startAt": 1797789003000, "countdownMs": 3000,
  "mode": "coop", "stage": 3, "playMode": "real",
  "host": "p1", "hostId": "p1",
  "count": 2, "maxPlayers": 4, "label": "2/4", "players": [ ... ],
  "by": "host", "byId": "p1", "serverTime": 1797789000000
}
```
- **`startAt` 은 서버 시각(ms) 기준 게임 시작 시각**입니다. 서버는 이 시각에 맞춰 카운트다운 종료(`state: playing`)와 `room` 브로드캐스트를 보냅니다.
- 클라이언트는 `offset = serverTime - Date.now()`(또는 수신 시각 기준)로 자기 시계를 서버에 맞춰 `startAt` 에 동시에 시작하세요. `countdownMs`(기본 3000ms) 동안 3-2-1 카운트다운을 보여 주면 됩니다.
- `by`: `"host"`(방장 시작) 또는 `"auto"`(빠른 매칭 방 자동 시작 — 이때 `byId` 는 `null`).
- `cancel` — 방장이 카운트다운 중 취소:
```json
{ "t":"cancel", "by":"p1", "host":"p1", "hostId":"p1", "count":2, "maxPlayers":4, "label":"2/4", "players":[...], "serverTime":... }
```
  이어서 `room`(`state:"lobby"`, `startAt:0`)이 옵니다.

### room — 방 전체 상태 스냅샷

단계가 바뀔 때(카운트다운 종료 → `playing`, 취소/다시하기 → `lobby`, 설정 변경 등) 전원에게 갑니다.
```json
{ "t":"room", "code":"K7M2Q", "mode":"coop", "stage":3, "playMode":"real",
  "state":"playing", "startAt":1797789003000, "autoStart":false,
  "host":"p1", "hostId":"p1", "count":2, "maxPlayers":4, "label":"2/4",
  "players":[...], "serverTime":1797789003120 }
```

### hit — 실시간 입력/판정 중계 (게임 중)

플레이어가 보낸 판정을 서버가 검사해 **`id`·`name`·`ts`(서버 수신 시각)를 다시 찍어 방 전원(보낸 본인 포함)에게** 보냅니다.
```json
{ "t":"hit", "id":"p2", "name":"친구",
  "judge":"PERFECT", "btn":"B",
  "combo":12, "score":1234, "accuracy":96.5,
  "cueId":4, "early":false, "wrong":false,
  "ts":1797789004567 }
```
- `judge`: `PERFECT` | `GOOD` | `MEH` | `MISS` (서버가 대문자로 정리)
- `btn`: `A` | `B` | `C` | `null` (MISS 는 null 가능)
- `combo`: 0~9999 정수, `score`: 0~9,999,999 정수, `accuracy`: 0~100 실수(소수 1자리로 반올림)
- `cueId`(선택): 노트/큐 번호(0 이상 정수), `early`·`wrong`(선택): 불리언. 보낸 값이 유효할 때만 그대로 실립니다.
- 클라이언트가 `id`/`name`을 다른 사람 것으로 보내도 서버가 보낸 사람 값으로 덮어씁니다(사칭 방지).

### state — 실시간 점수/콤보/정확도 스냅샷 (게임 중, 선택)

```json
{ "t":"state", "id":"p2", "name":"친구", "combo":12, "score":1234, "accuracy":96.5, "ts":1797789004567 }
```
`combo`/`score`/`accuracy` 중 하나 이상을 보내면 서버가 범위를 보정해 방 전원에게 중계합니다.

### emote — 짧은 반응 (선택)

```json
{ "t":"emote", "id":"p2", "name":"친구", "text":"잘한다!", "ts":1797789004567 }
```
본문 16글자까지.

### result / finished — 최종 결과

각 플레이어는 게임을 마치면 `result` 를 보냅니다. 서버는 보낸 값을 정리해 방 전원에게 `result`(진행 상황)로 중계하고, **접속 중인 모든 플레이어가 결과를 내면** `finished`(최종 집계)를 보냅니다.

`result` (서버 → 전원):
```json
{ "t":"result", "id":"p1", "name":"선우",
  "result": { "score":900, "accuracy":90, "maxCombo":30,
              "rank":"A", "pass":true, "egg":true,
              "stats":{"perfect":25,"good":5,"meh":0,"miss":0}, "total":30 },
  "done":1, "count":2, "maxPlayers":4, "label":"2/4", "serverTime":... }
```
- 서버가 정하는 값: `rank` = 정확도 기준 `S`(≥95) / `A`(≥85) / `B`(≥70) / `C`, `pass` = 정확도 ≥ 60 (클라이언트 `Save.record`·`isPass` 와 같은 기준).
- `accuracy` 0~100(소수 1자리), `stats` 의 perfect/good/meh/miss 와 `total` 0~9999 정수, `egg` 불리언.

`finished` (서버 → 전원):
```json
{
  "t": "finished", "code": "K7M2Q", "mode": "coop", "stage": 3, "playMode": "real",
  "count": 2, "maxPlayers": 4, "label": "2/4", "startAt": 1797789003000,
  "players": [
    { "id":"p1","name":"선우","place":1,"score":900,"accuracy":90,"maxCombo":30,
      "rank":"A","pass":true,"egg":true,"stats":{"perfect":25,"good":5,"meh":0,"miss":0},"total":30 },
    { "id":"p2","name":"친구","place":2,"score":700,"accuracy":80,"maxCombo":20,
      "rank":"B","pass":true,"egg":false,"stats":{"perfect":20,"good":6,"meh":2,"miss":2},"total":30 }
  ],
  "ranking": [
    { "place":1,"id":"p1","name":"선우","score":900,"accuracy":90,"maxCombo":30 },
    { "place":2,"id":"p2","name":"친구","score":700,"accuracy":80,"maxCombo":20 }
  ],
  "winner": null,
  "team": {
    "score": 1600, "accuracy": 85, "maxCombo": 50,
    "stats": { "perfect":45, "good":11, "meh":2, "miss":2 }, "total": 60,
    "grade": "A", "cleared": true, "players": 2
  },
  "serverTime": 1797789045678
}
```
- `ranking`: 점수 내림차순(동점이면 정확도 → 최대 콤보 → 먼저 제출). `place` 1위부터.
- **대전(`versus`)**: `winner` = 1위 id, `team` = `null`.
- **합동(`coop`)**: `winner` = `null`, `team` = 팀 합산:
  - `score`: 전원 점수 합, `maxCombo`: 전원 최대 콤보 합, `stats`: 판정 수 합, `total`: 큐 수 합
  - `accuracy`: 정확도를 각자 `total` 로 가중 평균(소수 1자리)
  - `grade`: 팀 정확도 기준 S/A/B/C, `cleared`: 팀 정확도 ≥ 60 (합동 클리어)
- 한 명이 중간에 나가면 남은 사람 기준으로 다시 계산되어, 남은 사람이 모두 결과를 내면 `finished` 가 갑니다.

### rematch — 다시 하기

방장이 결과 화면에서 `{ "t":"rematch" }` 를 보내면 전원에게:
```json
{ "t":"rematch", "by":"p1", "host":"p1", "hostId":"p1", "count":2, "maxPlayers":4, "label":"2/4", "players":[...], "serverTime":... }
```
이어서 `room`(`state:"lobby"`, `startAt:0`)이 옵니다. 준비 상태와 결과가 초기화됩니다.

### pong · error · bye

- `{"t":"ping"}` (정확히 이 문자열) → DO 를 깨우지 않고 `{"t":"pong"}` (자동 응답).
- `{"t":"ping","ts":123}` → `{"t":"pong","ts":123,"serverTime":1797789000000}`
- `{"t":"error","code":"...","message":"..."}`
  - 코드: `bad_json`, `bad_message`, `missing_type`, `too_large`, `unknown_type`, `server_type`, `rate_limited`, `not_host`, `not_lobby`, `not_countdown`, `not_results`, `already_started`, `already_submitted`, `not_playing`, `bad_judge`, `bad_btn`, `bad_mode`, `bad_stage`, `bad_play_mode`, `no_room`
- `leave` 를 보낸 사람에게 `{"t":"bye","id":"p2","reason":"client_leave"}` 를 보낸 뒤 소켓을 닫습니다(1000).

---

## 3. 친구 방 — 클라이언트 → 서버

| 메시지 | 보낼 수 있는 때 / 사람 | 내용 |
|---|---|---|
| `{ "t":"ping", "ts":? }` | 언제나 | 연결 확인 |
| `{ "t":"ready", "ready":true }` | 대기실(`lobby`) | 준비 상태(생략 시 true) |
| `{ "t":"settings", "mode"?, "stage"?, "playMode"? }` | 방장, `lobby` | 모드/스테이지/연주방식 변경(보낸 필드만) |
| `{ "t":"start", "mode"?, "stage"?, "playMode"? }` | 방장, `lobby` | 시작 → 서버가 `startAt = now + 3000` 으로 카운트다운. 선택 필드를 함께 보내면 설정도 반영 |
| `{ "t":"cancel" }` | 방장, `countdown` | 카운트다운 취소 → `lobby` |
| `{ "t":"hit", "judge":"PERFECT", "btn":"A", "combo":12, "score":1234, "accuracy":96.5, "cueId"?:4, "early"?:false, "wrong"?:false }` | 게임 중(`playing`, `startAt` 이후) | 판정 (필수: `judge`, `btn`(MISS는 null 가능), `combo`, `score`, `accuracy`) |
| `{ "t":"state", "combo"?:12, "score"?:1234, "accuracy"?:96.5 }` | 게임 중 | 점수 스냅샷(하나 이상) |
| `{ "t":"emote", "text":"잘한다!" }` | 언제나 | 짧은 반응 (16글자) |
| `{ "t":"result", "score":900, "accuracy":90, "maxCombo":30, "stats":{"perfect":25,"good":5,"meh":0,"miss":0}, "total"?:30, "egg"?:true }` | 게임 중 | 최종 결과 (1회) |
| `{ "t":"rematch" }` | 방장, `results` | 다시 하기 → `lobby` |
| `{ "t":"leave" }` | 언제나 | 나가기 (`bye` 후 소켓 닫힘) |

- 상태별 허용 메시지가 다릅니다: `lobby` 에서만 `ready`/`settings`/`start`, `countdown` 에서만 `cancel`, `playing` 에서만 `hit`/`state`/`result`, `results` 에서만 `rematch`.
- `state: countdown` 이라도 `startAt` 이 지난 뒤에는 서버가 자동으로 `playing` 으로 넘기므로 바로 `hit` 을 보내도 됩니다.
- `hit`·`state` 는 **보낸 본인에게도** 서버가 찍은 `id`/`ts` 로 되돌아옵니다.
- 도배 방지: 소켓당 5초에 300개를 넘으면 `rate_limited` 후 1008으로 닫힙니다. 메시지는 4KB까지.

### 방 하나의 흐름 예시 (합동)

```
선우: /ws?mode=coop&stage=3&nick=선우   → welcome(id=p1, code=K7M2Q, isHost=true, label="1/4")
친구: /ws?code=K7M2Q&nick=친구          → welcome(id=p2, label="2/4")
                                          ← 선우: join(id=p2, label="2/4")
친구: ready                            → 전원: ready(ready=true, label="2/4")
선우: start                            → 전원: start(startAt=now+3000, countdownMs=3000, label="2/4")
   … 3초 카운트다운 …
                                       → 전원: room(state="playing")
친구: hit(PERFECT, B, combo=12, score=1234, accuracy=96.5) → 전원: hit(id=p2, …)
선우: hit(GOOD, A, …)                                      → 전원: hit(id=p1, …)
선우: result(score=900, accuracy=90, …)  → 전원: result(id=p1, done=1, count=2)
친구: result(score=700, accuracy=80, …)  → 전원: result(done=2) → finished(team={score:1600, accuracy:85, grade:"A", cleared:true, …})
선우: rematch                          → 전원: rematch + room(state="lobby")
```

---

## 4. 온라인 매치(랜덤 빠른 매칭)

### 대기열 접속: `/ws?match=quick&mode=coop&nick=선우` (또는 `mode=versus`)

`welcome` (대기열 문맥):
```json
{ "t":"welcome", "context":"queue", "id":"q1", "name":"선우", "mode":"coop",
  "count":1, "maxPlayers":4, "label":"1/4", "need":3,
  "server":"pickle-rhythm-server", "version":"1.0.0", "serverTime":... }
```

`queue` — 대기 인원이 바뀔 때마다(입장·이탈) 대기열 전원에게. `you` 는 받는 사람의 대기열 id 입니다.
```json
{ "t":"queue", "mode":"coop", "count":2, "maxPlayers":4, "label":"2/4", "need":2,
  "players":[{"id":"q1","name":"선우"},{"id":"q2","name":"친구"}],
  "fillAt":1797789010000, "you":"q1", "serverTime":1797789001234 }
```
- 첫 사람이 들어온 뒤 **`QUICK_FILL_MS`(기본 10000ms)** 안에 4/4 가 차지 않으면, 그때까지 모인 인원(1~4명)으로 매칭이 시작됩니다. `fillAt` 이 그 만료 시각입니다.
- **4명이 차면(4/4) 즉시** 매칭됩니다.
- `coop`·`versus` 대기열은 서로 따로 움직입니다.

`matched` — 매칭 완료. 각자에게 **같은 방 코드**가 갑니다. 이 메시지를 받으면 대기열 소켓은 서버가 곧 닫습니다(1000 `matched`).
```json
{ "t":"matched", "code":"Q7K2M", "mode":"coop", "stage":4, "playMode":"real",
  "count":2, "maxPlayers":4, "label":"2/4",
  "players":[{"id":"p1","name":"선우"},{"id":"p2","name":"친구"}],
  "autoStart":true, "serverTime":1797789012345 }
```
- `stage` 는 서버가 1~11 중 무작위로 고른 공통 스테이지, `playMode` 는 `real` 입니다(모두 같은 곡으로 겨루기 위해).
- 이제 클라이언트는 **`/ws?code=Q7K2M&nick=<자기 닉네임>` 으로 새 소켓을 열면** 됩니다. 이 방은 `autoStart: true` 라서 **매칭된 인원이 다 들어오면 방장 없이 서버가 자동으로 `start`(by:"auto", `startAt = now + 3000`)** 를 보냅니다. (일부가 끝내 안 들어오면 `AUTO_GRACE_MS`(기본 4000ms) 뒤 들어온 사람끼리 시작합니다.)
- 방에 들어간 뒤의 메시지(`welcome`·`start`·`hit`·`result`·`finished` 등)는 친구 방과 **완전히 같습니다.** (정원은 매칭된 인원 수, 예: 2명이면 `2/4` 에서 더 못 들어옴. 모두 끝난 뒤 방장(첫 입장자)이 `rematch` 로 다시 시작할 수 있음.)

대기열 socket에서 보낼 수 있는 것: `{"t":"ping"}`, `{"t":"leave"}` 뿐입니다.

### 온라인 매치 전체 흐름 (2명 합동 예)

```
A: /ws?match=quick&mode=coop&nick=선우  → welcome(queue, label="1/4") → queue(1/4, you=q1)
B: /ws?match=quick&mode=coop&nick=친구  → welcome(queue, label="2/4")
                                         → A, B 모두 queue(count=2, label="2/4", need=2)
   … (4/4 가 차거나 fillAt(10초) 경과) …
A, B: matched(code=Q7K2M, mode=coop, stage=4, count=2, label="2/4")
A: /ws?code=Q7K2M&nick=선우             → welcome(id=p1, autoStart=true, label="1/4")
B: /ws?code=Q7K2M&nick=친구             → welcome(id=p2, autoStart=true, label="2/4")
                                         → A, B: join → A, B: start(by="auto", startAt=now+3000, label="2/4")
   … 같은 게임 메시지(hit/state/result/finished) …
```

---

## 5. 클라이언트 도우미 (`client/rhythm-net.js`)

브라우저에서 바로 쓸 수 있는 얇은 WebSocket 도우미입니다. (게임 코드 `rhythm/index.html` 에 붙일 때 사용)

```js
import { RhythmNet } from './rhythm-net.js';

const base = 'wss://<배포된 워커 주소>';
const net = new RhythmNet({ base, nick: '선우' });
net.on('message', (msg) => { /* t 별 처리: welcome·room·join·start·hit·result·finished… */ });
net.on('finished', (fin) => showResult(fin));
net.on('status', (text, kind) => showNetStatus(text, kind));

// ① 친구 방 만들기 (모드·스테이지 선택)
await net.connectRoom({ mode: 'coop', stage: 3, playMode: 'real' });
showRoomCode(net.code);            // 예: 'K7M2Q'
showCount(net.label);              // '1/4'

// ② 친구 방 코드로 입장
await net.connectRoom({ code: 'K7M2Q' });

// ③ 온라인 매치
await net.connectQuick({ mode: 'versus' });
net.on('matched', async (m) => {
  // 대기열 소켓은 곧 닫힘 → 받은 코드로 새 방 연결
  await net.connectRoom({ code: m.code });
});

// 게임 중
net.sendReady(true);
net.sendStart();                   // 방장만
net.sendHit({ judge: 'PERFECT', btn: 'A', combo: 3, score: 300, accuracy: 98.1, cueId: 2 });
net.sendResult({ score, accuracy, maxCombo, stats, total, egg });
net.sendRematch();                 // 방장, 결과 화면에서
net.ping();                        // 자동 pong 까지의 ms → net.latency
net.close();                       // {t:'leave'} 보내고 닫기
```
- 도우미가 채워 주는 값: `net.code`, `net.myId`, `net.host`, `net.isHost`, `net.state`, `net.startAt`, `net.countdownMs`, `net.players`, `net.count`, `net.maxPlayers`, `net.label("2/4")`, `net.mode`, `net.stage`, `net.playMode`, `net.matched`, `net.finished`, `net.lastResult`, `net.latency`.
- `start` 를 받으면 `net.state === 'countdown'`, `net.startAt` 이 채워집니다. `finished` 를 받으면 `net.state === 'results'`, `net.finished` 에 최종 집계가 들어 있습니다.

---

## 6. 동기화 메모 (시작 시각 맞추기)

1. 서버 시계 기준 `startAt` 을 받으면, `로컬 시작 시각 = Date.now() + (startAt - serverTime)` 로 계산하거나(네트워크 지연은 RTT의 절반 정도로 보정), 받은 순간부터 `Math.max(0, startAt - (serverTime + (Date.now() - receiveAt)))` 만큼 기다립니다.
2. 카운트다운이 끝나고 `startAt` 이 되면 곡을 처음부터 재생합니다. (클라이언트 `Player.start(lead)` 의 `lead` 대신 `startAt` 에 맞춰 시작)
3. 판정은 각자 클라이언트가 계산하되(클라이언트의 `W_PERFECT`/`W_GOOD`/`W_MEH` 기준), 서버는 그 판정을 검사·중계하고 결과를 집계합니다. 서버는 게임 규칙 전체를 다시 계산하지 않습니다(친구끼리 하는 게임이라 클라이언트 신고를 신뢰하되, 범위와 형식은 서버가 정리).
4. 전체 정확도/랭크 기준은 클라이언트와 동일합니다: 정확도 `(perfect×1 + good×0.76 + meh×0.38) / total × 100`, 등급 S≥95 / A≥85 / B≥70 / C, 실전 클리어 정확도 ≥ 60.
