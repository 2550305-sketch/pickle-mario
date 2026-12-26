# Space FPS · Roblox MVP (Rojo 프로젝트)

Space FPS 웹 게임(v7.52, `2550305-sketch/pickle-mario`의 `fps/index.html`)의 핵심을 **로블록스 스튜디오용 Rojo 프로젝트**로 옮긴 MVP입니다.
무기 28종 스탯·맵 크기·색상·발판 위치·어드민 규칙·빈 공터 규칙을 원본 코드에서 실제로 읽어 와서 그대로 씁니다(바꾼 스탯 없음).

> **로그인 시스템은 없습니다.** 로블록스 계정(`player.UserId`)이 이미 있으므로 들어오면 바로 플레이합니다.
> 나중에 코인·무기 구매·레벨 저장을 붙일 때도 `DataStoreService`를 `UserId`로 그대로 자동 연결하면 됩니다(키 예: `"SFPlayer_" .. player.UserId`). 웹 버전의 닉네임+비밀번호 로그인/회원가입은 이식하지 않았습니다.

---

## 1. 이 폴더 안에 뭐가 있나

```
space-fps-roblox/
├── default.project.json              ← Rojo 7 프로젝트 파일 (폴더 → 로블록스 서비스 매핑)
├── README.md                         ← 이 문서
├── tools/
│   └── validate.py                   ← 정적 검증 스크립트 (python3)
└── src/
    ├── shared/                       → ReplicatedStorage.Shared (서버·클라이언트 공용 ModuleScript)
    │   ├── Weapons.luau              무기 28종 실제 데이터 + 재장전 모션 프로파일 28종
    │   ├── GameConfig.luau           맵·이동·전투·어드민·발판·보상 0 등 모든 상수
    │   └── Remotes.luau              RemoteEvent 이름 (서버·클라이언트가 같은 이름을 씀)
    ├── server/                       → ServerScriptService.Server (Script)
    │   ├── MapBuilder.server.luau    시작 시 Baseplate 위에 대기실·연습장·빈 공터 2곳·발판 자동 생성, 구역 판정·발판 순간이동
    │   └── CombatService.server.luau 서버 검증 사격(레이캐스트)·피해·재장전·탄약·무기 교체·인형/과녁 리스폰·FFA 처치/리스폰·어드민 해금
    └── client/                       → StarterPlayer.StarterPlayerScripts.Client (LocalScript)
        └── FPSController.client.luau 1인칭 카메라·뷰모델(반동+무기별 재장전 모션)·HUD·PC/터치 입력
```

Rojo로 동기화하면 이렇게 들어갑니다.

| 폴더 | 로블록스 위치 |
|---|---|
| `src/shared` | `ReplicatedStorage.Shared` (Folder) |
| `src/server` | `ServerScriptService.Server` (Folder) — 안의 `*.server.luau`는 Script |
| `src/client` | `StarterPlayer.StarterPlayerScripts.Client` (Folder) — 안의 `*.client.luau`는 LocalScript |

---

## 2. 처음 준비하기 (컴퓨터)

### 꼭 필요한 것
1. **Roblox Studio** — https://create.roblox.com/ → 설치 (무료). 로그인은 인터넷에 있는 Roblox 계정으로.
2. **프로젝트 폴더** — `downloads/space-fps-roblox-mvp.zip`을 풀어서 `space-fps-roblox` 폴더를 만듭니다.

### 방법 A — 가장 쉬운 길: 한 번에 place 파일로 만들기 (Rojo 편집 없이)
Rojo 명령줄(`rojo`)이 있으면 place 파일(`.rbxlx`) 하나로 내보낼 수 있어요. 그 파일을 Studio에서 열면 끝!

```bash
# 이 폴더(space-fps-roblox)에서
rojo build -o SpaceFPS_Roblox_MVP.rbxlx
# 그리고 Studio에서: File → Open from File → SpaceFPS_Roblox_MVP.rbxlx
```

> `rojo` 설치: https://rojo.space/ (Windows/Mac 설치 파일) 또는 VS Code 확장(아래 방법 B)에 들어 있는 것 사용.

### 방법 B — VS Code + Rojo 확장으로 실시간 동기화 (고쳐 가며 만들 때 편함)
1. **VS Code** 설치: https://code.visualstudio.com/
2. VS Code 왼쪽 Extensions(블록 4개 아이콘)에서 **`Rojo`** 검색 → Roblox OSS Suite의 Rojo 확장 설치.
3. VS Code에서 **File → Open Folder → `space-fps-roblox`** 폴더 열기.
4. VS Code 아래쪽 상태 표시줄의 **Rojo 아이콘 클릭 → Start Server**(또는 명령 팔레트 `Ctrl+Shift+P` → `Rojo: Open Server`). "Rojo server started on port 34872" 같은 문구가 나오면 성공.
5. Studio에서 **Rojo 플러그인** 설치(한 번만):
   - Studio 상단 **Plugins(플러그인) 탭 → Manage Plugins → Plugins Store(플러그인 스토어)** 에서 `Rojo` 검색 → **Install**, 또는 https://rojo.space/ 의 "Install the Rojo Studio plugin" 안내를 따라 `Rojo.rbxm`을 Plugins 폴더에 넣습니다.
   - (스토어 주소는 바뀔 수 있으니 `Rojo` 검색으로 찾는 게 확실합니다.)
6. Studio에서 새 **Baseplate** 템플릿을 엽니다. (Template → Baseplate → Create — **Baseplate 하나만 있는 빈 맵**이면 됩니다.)
   - 이미 기본으로 있는 `SpawnLocation`이 같이 있다면 그대로 둬도 됩니다(우리 맵은 자체 관리).
7. Studio 상단 **Rojo 탭 → Connect** 버튼. 잠시 뒤 Explorer에 `ReplicatedStorage.Shared`, `ServerScriptService.Server`, `StarterPlayer.StarterPlayerScripts.Client`가 생기면 동기화 완료!
8. 이제 **Play(▶)** 버튼을 누르면 바로 시작됩니다.

> 팁: Studio가 아니라 브라우저/로블록스 앱에서 못 열어도, Studio의 **Play**로 바로 테스트할 수 있어요.

### 방법 C — Rojo 없이 손으로 넣기 (설치가 정말 안 될 때)
1. Studio 새 Baseplate에서 `ReplicatedStorage` 아래 **Folder `Shared`**, `ServerScriptService` 아래 **Folder `Server`**, `StarterPlayer → StarterPlayerScripts` 아래 **Folder `Client`**를 만듭니다.
2. 파일을 그대로 옮깁니다. Studio Explorer에서 마우스 오른쪽 → **Insert Object → ModuleScript/Script/LocalScript**를 만들고(이름은 파일명 앞부분), `src/...` 파일 내용을 전체 복사해 붙여넣습니다.
   - `src/shared/Weapons.luau` → ReplicatedStorage.Shared 안 **ModuleScript "Weapons"**
   - `src/shared/GameConfig.luau` → **ModuleScript "GameConfig"**
   - `src/shared/Remotes.luau` → **ModuleScript "Remotes"**
   - `src/server/MapBuilder.server.luau` → ServerScriptService.Server 안 **Script "MapBuilder"**
   - `src/server/CombatService.server.luau` → **Script "CombatService"**
   - `src/client/FPSController.client.luau` → StarterPlayerScripts.Client 안 **LocalScript "FPSController"**
3. Play(▶). 순서는 상관없습니다(서버 스크립트가 `WaitForChild`로 기다립니다).

---

## 3. Play 하면 바로 되는 것

### 시작 위치와 맵
- 스폰은 **대기실 메인 홀** 남쪽의 시안 빛 스폰 발판(`0, 15.4m`, 원본 `lobbyPlayer.pos`).
- 맵은 서버 시작 때 `Workspace.SFWorld` 아래에 코드로 만들어집니다(자동 생성).

| 구역 | 위치(미터) | 크기 | 내용 |
|---|---|---|---|
| **대기실 · 메인 홀** (`SFWorld/Lobby`) | x −15..15, z −13..17 | 30×30×9.2m | 원본 `ROOM.main` 그대로. 중앙 홀로그램 지구본, 사물함 11개, 나무 상자 4개, 벤치 2개, 자판기 2개, 네온 간판(SPACE FPS · TRAINING · WEAPONS · DUELS). 동쪽 문은 실제로 **연습장과 연결된 통로**입니다. 서쪽(WEAPONS)·북쪽(DUELS) 문은 이 MVP에선 닫힌 장식입니다. |
| **사격 연습장** (`SFWorld/Training`) | x 16..64, z −16..28 | 48×44×12m | 원본 `ROOM.train` 그대로. 사격 카운터(21, 4), 레인 벽 6개, 엄폐물 7개, 기둥 6개, 뒤벽 원형 과녁, 거리 표지 10M/20M/30M/40M. **깨지는 과녁 10개**(원본 좌표·높이 그대로, 한 발에 부서지고 **4.2초** 뒤 복구), **연습 더미 8개**(scout 40 · gunner 85 · brute 160 · boss 900 HP, 쓰러지면 **2.6초** 뒤 복구). |
| **공용 공터** (`SFWorld/PublicLot`) | 중심 (0, 100), x −60..60, z 40..160 | **120×120m** | 완전히 빈 평지 + 외곽 투명 경계(높이 5m, 총알도 막음). **실시간 FFA**: 들어온 사람끼리 바로 교전, 헤드샷 ×1.8, 쓰러지면 **1.5초** 뒤 원(반지름 26m) 위 8자리 중 한 곳에 리스폰(+1.2초 무적). **보상 0**. |
| **개인 공터** (`SFWorld/PrivateLot`) | 중심 (140, 100), x 80..200, z 40..160 | **120×120m** | 완전히 빈 평지. **회색 인형 5개**(원본 배치·크기 1.28배·HP 120·헤드샷 ×2.0·쓰러지면 **1.6초** 뒤 복구). PvP 없음. **보상 0**. |

### 텔레포트 발판 (`SFWorld/Pads`)
대기실 발판 좌표는 원본 `buildLotPads` 그대로입니다.
- 대기실: **사격 연습장**(12.5, 6.5 — 동쪽 문 남쪽 옆) · **공용 공터**(6.3, −8.0, 시안) · **개인 공터**(9.5, −8.0, 노랑)
- 연습장: **대기실로**(17.6, 6.5) · 공용 공터: **대기실로**(0, 66) · 개인 공터: **대기실로**(140, 77)
- 발판 위에 서면(반지름 1.42m) 해당 구역 스폰으로 순간이동합니다(2초 쿨다운). 입구가 가까우면 오른쪽 B(무기 목록)나 `1/2`로 무기를 바꿔 보세요.

### 조작
| 무엇 | PC | 휴대폰(터치) |
|---|---|---|
| 이동·점프·시선 | WASD · Space · 마우스 | 로블록스 기본 조이스틱/점프 버튼 + 화면 드래그 |
| 사격 | **마우스 왼쪽 클릭** (auto 무기는 누르고 있으면 연사, 펌프·볼트는 클릭마다 1발, 3점사는 3발 묶음) | **발사** 버튼(누르고 있으면 연사) |
| 재장전 | **R** | **재장전** 버튼 |
| 조준(줌) | 마우스 오른쪽 버튼 (줌 무기 42° · 그 외 58°) | — |
| 무기 교체 | **1** 이전 · **2** 다음 · **Q** 직전 무기와 교체 · **마우스 휠** 순환 | ◀ 이전 / 다음 ▶ |
| 무기 목록 | **B** (또는 오른쪽 위 `무기 [B]`) | 오른쪽 위 **무기** 버튼 |
| 닫기 | Esc | — |

### HUD
- 왼쪽 위: 현재 구역 + 설명, 어드민이면 금색 **ADMIN** 배지
- 가운데: 조준선(반동·재장전 때 벌어짐), 히트마커(흰색=맞음, 노랑=헤드샷, 빨강=처치, 하늘색=과녁)
- 왼쪽 아래: **HP 120 / 120** (어드민은 240까지)
- 오른쪽 아래: 무기 이름 · **탄약 / 탄창** · 재장전 막대
- 오른쪽 위: 무기 버튼, 처치 피드(FFA에서 상대를 처치하면 `나 → 상대 (헤드샷)`)
- 피격 시 빨간 화면, 쓰러지면 `쓰러졌습니다` 화면
- 인형 머리 위: `DUMMY 1 · 120 / 120` (쓰러지면 `DOWN`)

### 어드민 (UserId 기준)
- 어드민은 **UserId `406246487` (si9maz)** 로 이미 설정돼 있습니다: `GameConfig.luau`의
  `ADMIN_USER_IDS = { [406246487] = true }`.
- 어드민이면 자동으로:
  - 전용 무기 **소버린 오메가(`sovereign`)** 해금 — 무기 목록(B)에서 고르거나 `1/2/Q/휠`로 찾을 수 있습니다. (원본 스탯: 120 피해 · 1600 RPM · 탄창 240 · 1.7초 재장전 · 3관통 · `어드민` 태그)
  - `player:SetAttribute("IsAdmin", true)` → HUD 금색 **ADMIN** 배지
  - **최대 HP +120** → 240 (원본 `armorHpBonusFor`: 어드민 흉갑 `adm_chest` 착용 시 +120, `index.html:8487`. 이 MVP에선 갑옷을 자동 적용)
  - 입장 시 초록 토스트로 해금 사실을 알려 줍니다.
- **⚠️ DisplayName 은 아무나 바꿀 수 있습니다(사칭 가능).** 그래서 어드민 판별은 오직 `UserId`(숫자)로만 합니다. Username/DisplayName 으로 권한을 주는 코드(이름 기반 fallback)는 **일부러 넣지 않았습니다.** `우선김부터먹어`는 웹 버전의 어드민 닉네임 기록일 뿐 판별에 쓰지 않습니다.
- 다른 사람을 어드민으로 추가하려면 그 사람의 **UserId(숫자)** 를 `GameConfig.luau`의 `ADMIN_USER_IDS`에 한 줄 추가하세요:
  ```lua
  GameConfig.ADMIN_USER_IDS = {
      [406246487] = true, -- si9maz
      [123456789] = true, -- 예: https://www.roblox.com/users/123456789/profile 주소의 숫자
  }
  ```

### 아직 스토리 무기 `singularity`(오버로드 멸망포)
원본은 스토리 4(사이버 기계 도시)를 전부 깨야 열립니다. 이 MVP에는 스토리 모드가 없어 **잠금**이고 무기 목록에 `[잠금: 스토리 4 클리어 전용]`으로 보입니다. 테스트로 써 보고 싶으면 `GameConfig.luau`의 `DEV_UNLOCK_STORY_WEAPON = false`를 `true`로 바꾸면 됩니다(서버만 읽습니다).

---

## 4. 친구랑 테스트하고 Publish 하기

### Studio 안에서 2명으로 테스트
1. 상단 **Test** 탭 → **Clients and Servers** → `Players`를 2(또는 3)로.
2. **Start** 버튼. 창 2개가 열리면 각각 조종할 수 있습니다.
3. 한 명은 대기실 발판으로 **공용 공터**에 가고, 다른 한 명도 공용 공터로 가서 서로 쏴 보세요(FFA는 2명 이상일 때만 상대가 생깁니다).
   - 같은 컴퓨터의 두 창이라 조작이 겹치니, 한쪽은 테스트만 해도 괜찮습니다.

### 실제로 친구에게 공개(Publish)
1. Studio 메뉴 **File → Publish to Roblox** (또는 `Publish to Roblox As…`).
2. **Name**: `Space FPS (Roblox MVP)` 등, **Description**은 자유, **Create Place** 클릭.
3. 게임이 올라간 뒤 https://create.roblox.com/dashboard/creations 에서 이 경험을 엽니다.
4. **Access(공개 범위)**: `Public`(누구나) 또는 `Friends`(친구만)로 바꾸면 링크를 아는 친구가 로블록스 앱/웹에서 바로 들어옵니다. (계정이 13세 미만이면 부모님 동의·계정 설정에 따라 일부 기능이 제한될 수 있어요)
5. 나중에 코드를 고쳤다면: Studio에서 다시 동기화(Rojo Connect) → **File → Publish to Roblox**로 업데이트.

> ⚠️ Publish는 **새 장소(place)** 를 만들거나 **본인 계정의 경험**에만 올라갑니다. 원본 웹 게임 저장소나 다른 사람의 경험은 건드리지 않습니다.

---

## 5. 정적 검증 (이 작업에서 실제로 돌린 것)

`tools/validate.py`를 실행하면 다음을 확인합니다(요약은 작업 보고에 첨부).

```bash
python3 tools/validate.py
```

1. `default.project.json` JSON 파싱 + `$path` 폴더·파일 존재 확인
2. 모든 `.luau` 파일을 **Luau 컴파일러**(`luau-compile`; 없으면 내부 괄호·`end` 짝 검사)로 문법 검사
3. `Weapons.luau`에서 무기 **28종** 데이터를 다시 읽어, 원본 `fps/index.html`에서 추출한 값(`dmg·rpm·pellets·spread·mag·reload·price·mode·pierce·splash…`)과 **하나씩 일치**하는지 비교
4. 재장전 모션 프로파일 28종(26 + twin + sovereign) 이름·`kind` 확인
5. `Remotes.luau`의 RemoteEvent 이름과 서버(`CombatService`)·클라이언트(`FPSController`)가 쓰는 `Remotes.<이름>` 이 서로 일치하는지 확인
6. `GameConfig.ADMIN_USER_IDS[406246487] == true`, `si9maz` 주석, 어드민 HP 보너스 120, `MAX_HP` 120, 공용 공터 120×120m, 인형 5개·HP 120·1.6초, 과녁 10개·4.2초, 발판 좌표(6.3/−8.0, 9.5/−8.0) 등 핵심 값 확인
7. 클라이언트에 로그인/회원가입 UI(비밀번호 입력 등)가 없는지 확인

**아직 사람이 확인해야 하는 것 (미검증)**: 이 작업 환경에는 Roblox Studio 가 없어서 **Studio 실구동(플레이)은 해 보지 못했습니다.** 문법·데이터 일치는 검증했지만, 처음 Studio에서 Play 했을 때 카메라 방향·발판 판정·HUD 글자 크기 같은 "느낌"은 한 번 보고 조정이 필요할 수 있습니다.

---

## 6. 원본에서 그대로 옮긴 규칙 (코드 주석에 `index.html:줄번호` 로 표시)

- **무기 28종**: `WEAPONS` 26종(`index.html:10777~10985`) + `ADMIN_WEAPON` sovereign(`7000~7008`) + `STORY_WEAPON` singularity(`7016~7027`). 값 하나도 바꾸지 않았습니다.
- **재장전 모션**: v7.52 `rbDef(...)` 26개 + `twinReloadPose` + `updateSovereignReloadPose`(`26658~27379`)의 키프레임 최대값을 `Weapons.luau`의 `RELOAD_MOTIONS`에 넣고, 클라이언트가 같은 박자(0.12 기울임 → 0.24 탄창 이탈 → 0.44 복귀 → 0.60 장착 → 0.7~0.8 랙킹)로 그립니다.
- **이동**: 체력 120, 보행 5.2 m/s(대기실 5.9), 중력 21.5, 점프 7.35 m/s(높이 1.256m → Roblox JumpPower ≈ 38.46). 1m = 3 studs.
- **사격 피해**: `dmg × (헤드샷 배율)`. PvP 1.8 / 인형 2.0 / 연습 더미 2.0 (몬스터 2.1은 몬스터가 생기면).
- **관통**: `pierce` 만큼 추가로 통과(총 pierce+1명). 관통 시 앞으로 0.25m 이동해 다시 레이.
- **폭발**: 맞은 대상에 직격 피해(헤드샷 배율 없음) 후 반경 `splash` m 안에 `dmg×0.55`(벽은 0.6) 기준 `× (1 − 거리/반경) + 4`.
- **사거리 제한**: 화염 7.5m · 산성 7.2m (+1.2m 여유) 밖은 피해 없음.
- **느림**: 냉기총·애시드에 맞은 상대는 1.8초 동안 이동 속도 ×0.45 (공용 공터 PvP).
- **마지막 탄 → 자동 재장전**. 재장전 시간은 무기별 `reload`(초).
- **보상 0**: 빈 공터(공용·개인)에서는 코인·XP·파편·트로피·순위표·스토리·미션·사격장 기록 아무것도 쌓이지 않습니다. (서버는 보상 지급 코드 자체가 없습니다)
- **어드민**: UserId `406246487` → `sovereign` 자동 해금 + 최대 HP +120 + `IsAdmin` 배지.
- **MVP에서 새로 정한 값** (원본엔 서버가 없어서 생긴 것): 연사 간격 서버 검증(85% 여유), 레이 최대 거리 120m(연습장은 원본대로 90m), 발판 쿨다운 2초, 구역 판정 주기 0.12초. 모두 `[MVP …]` 주석으로 표시했습니다.

### 원본과 다른 점 / 단순화 (솔직한 목록)
- **로그인·계정 저장 없음** — Roblox `UserId`로 바로 입장. 코인·상점·보유 목록은 아직 없어서 기본 26종 무기를 전부 사용할 수 있습니다(원본은 1,300~7,200₵ 구매). 강화(`gunLv`)는 0으로 처리.
- **발사체(로켓·유탄·플라즈마 등)** — 원본은 탄이 날아가서 터지지만, MVP에서는 표적까지 레이를 즉시 쏘아 맞은 자리에서 같은 폭발 피해를 줍니다. 도탄(리코셰 디스크의 3회 튕김·3명 베기), 유도 미사일 추적, 산성 장판, 화염 지속 피해(번), 아크 테이저 연쇄(원본도 몬스터 전용)는 다음 단계입니다.
- **발판·구역** — 원본은 대기실 안에서 발판을 밟으면 그 자리에서 모드로 들어가지만, MVP는 세 구역이 같은 Workspace의 다른 좌표에 있어서 발판이 **스폰으로 순간이동**시킵니다. 개인 공터는 원본처럼 완전 로컬이 아니라 서버의 같은 평지 구역(PvP만 끔)입니다.
- **공용 공터 Lv.15+ 규칙** — 값(`GameConfig.ZONES.PublicLot.minLevel = 15`)은 보존했지만, MVP에는 레벨·저장 시스템이 없어 입장 제한은 켜지 않았습니다(`minLevelEnforced = false`). DataStore 레벨을 붙일 때 같이 켜면 됩니다.
- **연습장 2층 플랫폼·경사로** — 자리 값은 `GameConfig`에 남겨 두고 이번 MVP에서는 세우지 않았습니다(계단/경사로 구현 필요).
- **뒤벽 원형 과녁** — 벽 높이 12m에 맞게 비율만 줄여 그렸습니다(최대 반지름 5.25m).
- **로비의 무기 상점·옷장·미션 보드·대전 홀** — 문은 장식으로 닫혀 있고 내부는 없습니다. 의상 73벌, 승리 포즈, 폭파 모션, 보스전, 스토리 125스테이지, 몬스터 3종, 이동하는 표적, 봇 듀얼, 업그레이드(총 훈련 Lv.0~10·한계돌파), 리더보드, 업적/출석/미션 50종, 사운드(오디오 업로드), BGM은 다음 단계입니다.
- **채팅/닉네임 로그인 없음** — 킬 피드는 Roblox 표시 이름(`DisplayName`)을 씁니다.

---

## 7. 다음 단계 추천 순서

1. **Studio에서 한 번 Play 해 보고** 발판 거리·시선 높이·뷰모델 위치(`VM.baseOffset`, `VM.adsOffset`), HUD 글자 크기를 조정.
2. **사운드**: Studio **Creator Dashboard → Open Cloud? 아니면 Asset Manager → Audio**에 mp3(예: `fps/audio/*.mp3`)를 올려 `SoundId`(`rbxassetid://번호`)를 받아, `CombatService`에서 발사 때 `Sound:Play()`(또는 `PlaySoundAtPosition`)를 붙입니다. 원본 `fps/audio` 폴더에 있는 파일을 쓰면 됩니다(업로드는 Asset Manager의 오디오 업로드).
3. **DataStore 저장**: `DataStoreService:GetDataStore("SpaceFPS")`에 `"P_" .. player.UserId` 키로 `{ coins, owned, equipped, outfit, level, xp, gunLv }` 저장. 그러면 상점 26종 가격(`Weapons.luau`의 `price`)·무기 보유(`owned` 체크)·공용 공터 Lv.15+ 제한을 원본처럼 켤 수 있습니다.
4. **몬스터·스토리**: 원본의 `ENEMY_TYPES`(scout·gunner·brute·stalker·spitter·detonator·drone)와 125스테이지 구성은 `memory/topics/pickle-fps/docs/story-mode.md`와 `fps/index.html`에 있습니다. 아크 테이저 연쇄(`chainZap`, 9m·0.55배)·화염 번(`burnT`)도 그때 함께.
5. **발사체**: 로켓·유탄은 `Part`를 날리고 `Touched`/레이로 충돌 처리, 디스코는 반사, 시커는 가장 가까운 적 쪽으로 방향 보정.
6. **연습장 2층·경사로, 봇 듀얼, 이동 표적(인형 5개가 좌우로 sin 운동: `GameConfig`의 `dummyMove*` 값)**.
7. **의상 73벌·승리 포즈 15종**: Roblox 캐릭터 액세서리/셔츠 대신 `Part`·`Accessory` 조합으로 단순화해 옮기거나, 사진 텍스처로 대체.

---

## 8. 원본 출처 메모

- 원본 웹 게임: `2550305-sketch/pickle-mario` → `fps/index.html` (Space FPS **v7.52**, 2026-12-22, 2.67MB 단일 파일)
- 이 프로젝트는 **원본을 수정하지 않았습니다.** 데이터를 읽어 Roblox용으로 새로 작성한 별도 폴더입니다.
- 데이터 추출 위치(원본 파일의 줄 번호): `WEAPONS` 10777~10985 · `ADMIN_WEAPON` 6999~7008 · `STORY_WEAPON` 7016~7027 · 재장전 모션 `RB_SPECS` 26658~27379 · `ROOM` 19514~19520 · `LOT_*` 41923~41945 · `buildMainHall` 20254 · `buildTrainingRoom` 22004 · `buildLotDummyModel` 42376 · `buildLotPads` 42040 · `PRACTICE_MAP_DEF` 15324 · `splashDamage` 28932 · `chainZap` 27859 · `armorHpBonusFor` 8487.
