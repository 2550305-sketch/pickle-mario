# Space FPS · Roblox 전체 이식 (v7.52 · Rojo 프로젝트)

Space FPS 웹 게임(v7.52, `2550305-sketch/pickle-mario`의 `fps/index.html`)의 **전체 게임 시스템**을 로블록스 스튜디오용 Rojo 프로젝트로 옮긴 것입니다.
브랜치: **`roblox-mvp`** — https://github.com/2550305-sketch/pickle-mario/tree/roblox-mvp
(`main` 브랜치와 원본 웹 게임 `fps/`·`fps-server/` 는 건드리지 않았습니다.)

무기 28종, 의상 73벌, 출석 7일 + 미션 50종(일일 3 · 주간 2), 스토리 4부작 125스테이지, 맵 7개 × 모드 × 난이도 3개,
몬스터 7종 + 보스, 업그레이드 단가(50 + ⌊레벨/25⌋×25), 총 훈련 비용·배율, 레벨·XP·코인 공식은 모두
`fps/index.html` 에서 Node vm 으로 원본 JS 를 직접 실행해 뽑았습니다(스탯을 임의로 바꾼 곳 없음).

> **로그인 UI 는 없습니다.** 로블록스 계정(`player.UserId`)으로 바로 입장·저장합니다.
> 어드민은 UserId **`406246487` (si9maz)** 하나만 — `sovereign` 자동 해금 · 어드민 갑옷(최대 HP +120 · 금색 `ADMIN` 배지) · 공용 제한 면제.

---

## 1. 이 폴더 안에 뭐가 있나

```
space-fps-roblox/
├── default.project.json
├── README.md
├── tools/validate.py                정적 검증 (336개 검사 · python3)
└── src/
    ├── shared/                      → ReplicatedStorage.Shared (ModuleScript)
    │   ├── Weapons.luau             무기 28종 + 재장전 모션 28종 + 총 훈련/한계돌파 비용·배율 (Weapons.trained·wupCost·wupMul)
    │   ├── Outfits.luau             의상 73벌(모자 24 · 상의 25 · 바지 24) + 어드민 갑옷 + 색상/파츠 수 + 보유 판정
    │   ├── Missions.luau            7일 출석 보상 + 미션 풀 50종(일일 35 · 주간 15) + KST 날짜/주차 키·출석 판정
    │   ├── StoryData.luau           4부작 25행성 + 125스테이지(웨이브 구성) + 캠페인/보상/해금/보스 하향/singularity
    │   ├── Modes.luau               전투 맵 7개 + 빈 공터 + 난이도 3 + 플레이 모드 8 + 몬스터 7+보스 + 맵 보스 7 + AI 대전/서바이벌 상수
    │   ├── GameConfig.luau          이동·전투·어드민·구역·발판 16개·레벨/XP·업그레이드·ATTRS/TAGS
    │   └── Remotes.luau             RemoteEvent 23개 (목록·방향·payload 주석)
    ├── server/                      → ServerScriptService.Server
    │   ├── ServerKernel.luau        (ModuleScript) 서버 서비스 등록/조회 + 간단 이벤트
    │   ├── DataService.server.luau  DataStore(UserId 키) 저장/불러오기 — pcall, API Services 꺼져 있으면 메모리 폴백
    │   ├── EconomyService.server.luau 구매/장착 · 총 훈련/한계돌파 · 인게임 업그레이드 · 출석 · 미션 · 설정
    │   ├── OutfitApplier.server.luau 장착 의상 73벌을 R15/R6 캐릭터 외형에 적용 + 어드민 흉갑 HP +120
    │   ├── ModeService.server.luau  사격장 · 배틀 · AI 대전 · 솔로/다인 서바이벌 · 스토리 125 · 빈 공터(보상 0)
    │   ├── CombatService.server.luau 서버 검증 사격/피해/재장전 — 프로필 무기·총 훈련·gunLv·몬스터/봇/과녁 히트 판정
    │   └── MapBuilder.server.luau   대기실(부스 4 + 모드 발판 5 + 스토리 발판) · 연습장 · 공터 2 · 전투 아레나 32개 자동 생성
    └── client/                      → StarterPlayer.StarterPlayerScripts.Client
        ├── FPSController.client.luau 1인칭·뷰모델·재장전 28종·PC/터치 입력 · 모드별 HUD(웨이브/라운드/보스 바/시간/점수/생명) · 배너/결과창
        └── UIController.client.luau  상점(총 26+의상 73+정렬) · 옷장 · 훈련 · 출석/미션 · 스토리 125 선택기 · 모드/맵/난이도 · 설정 (반응형 UIScale)
```

| 폴더 | 로블록스 위치 |
|---|---|
| `src/shared` | `ReplicatedStorage.Shared` (Folder) — 안의 `*.luau` 는 ModuleScript |
| `src/server` | `ServerScriptService.Server` (Folder) — `*.server.luau` 는 Script, `ServerKernel.luau` 는 ModuleScript |
| `src/client` | `StarterPlayer.StarterPlayerScripts.Client` (Folder) — `*.client.luau` 는 LocalScript |

---

## 2. 처음 준비하기 (컴퓨터)

### 꼭 필요한 것
1. **Roblox Studio** — https://create.roblox.com/ → 설치 (무료).
2. **프로젝트 폴더** — `downloads/space-fps-roblox-full.zip` 을 풀어서 `space-fps-roblox` 폴더를 만듭니다.
   (GitHub 에서 직접 받아도 됩니다: https://github.com/2550305-sketch/pickle-mario/tree/roblox-mvp → Code → Download ZIP → 그 안의 `space-fps-roblox/`)

### 방법 A — 한 번에 place 파일로 만들기 (Rojo CLI)
```bash
# space-fps-roblox 폴더에서
rojo build -o SpaceFPS_Roblox_Full.rbxlx
# Studio: File → Open from File → SpaceFPS_Roblox_Full.rbxlx
```
> `rojo` 설치: https://rojo.space/ (Windows/Mac 설치 파일) 또는 VS Code 확장.

### 방법 B — VS Code + Rojo 확장으로 실시간 동기화
1. VS Code → Extensions 에서 **Rojo** (Roblox OSS Suite) 설치.
2. VS Code에서 `space-fps-roblox` 폴더 열기 → 상태 표시줄 Rojo 아이콘 → **Start Server**.
3. Studio: **Plugins → Manage Plugins → Plugins Store** 에서 `Rojo` 설치(또는 https://rojo.space/ 의 Studio 플러그인).
4. Studio 새 **Baseplate** 템플릿 → Rojo 탭 → **Connect** → Explorer 에 `ReplicatedStorage.Shared` · `ServerScriptService.Server` · `StarterPlayer.StarterPlayerScripts.Client` 가 생기면 완료.
5. **Play(▶)**.

### 방법 C — Rojo 없이 손으로 넣기
1. Studio 새 Baseplate 에서 `ReplicatedStorage` 아래 **Folder `Shared`**, `ServerScriptService` 아래 **Folder `Server`**, `StarterPlayer → StarterPlayerScripts` 아래 **Folder `Client`** 생성.
2. 파일을 그대로 옮깁니다(이름은 파일명 앞부분, 종류에 맞게 ModuleScript/Script/LocalScript):
   - `src/shared/Weapons.luau` → ReplicatedStorage.Shared **ModuleScript "Weapons"** (Outfits · Missions · StoryData · Modes · GameConfig · Remotes 도 같은 방식)
   - `src/server/ServerKernel.luau` → ServerScriptService.Server **ModuleScript "ServerKernel"** (⚠️ Script 아님!)
   - `src/server/DataService.server.luau` → **Script "DataService"** (EconomyService · OutfitApplier · ModeService · CombatService · MapBuilder 도 Script)
   - `src/client/FPSController.client.luau` → StarterPlayerScripts.Client **LocalScript "FPSController"** (UIController 도 LocalScript)
3. Play(▶). 서버 스크립트는 `ServerKernel` 로 순서를 기다리므로 넣는 순서는 상관없습니다.

### 🔑 DataStore 저장을 쓰려면 — Studio `API Services` 켜기
처음에는 그냥 Play 해도 됩니다(저장 실패 시 자동으로 **메모리 폴백** — 서버가 켜져 있는 동안만 저장, 오류 없음).
계정별 영구 저장(코인·무기·의상·스토리 진행도)을 쓰려면:
1. Studio 상단 **Home → Game Settings**(또는 **File → Game Settings**) → **Security** 탭.
2. **Enable Studio Access to API Services** 를 **켜기(ON)** → Save.
3. (Publish 한 뒤 실제 게임에서는) **Creator Dashboard → 이 경험 → Monetization/Places → API Services** 가 켜져 있어야 합니다.
4. Play 하면 출력 창에 `[DataService] ... DataStore · 코인 0 · Lv.1` 이 보입니다. "메모리 폴백" 이라고 나오면 위 설정을 다시 확인하세요.

---

## 3. Play 하면 바로 되는 것

### 대기실 (메인 홀 — 원본 `ROOM.main` 30×30×9.2m)
- 남쪽 스폰 `(0, 15.4m)` → 중앙 홀로그램 지구본 · 사물함 11 · 상자 4 · 벤치 2 · 자판기 2 · 네온 간판.
- **북쪽 벽 부스 발판 4개** (밟으면 UI 가 열림): **무기 상점**(-7.2, -10.5) · **옷장**(-3.6, -10.5) · **미션 보드**(0, -10.5) · **순위표/모드**(3.4, -10.5).
- **서쪽 통로 모드 발판 6개** (x=-12.0): **사격장**(-5.5) · **배틀**(-2.4) · **AI 대전**(0.7) · **솔로 서바이벌**(3.8) · **다인 서바이벌**(6.9) · **스토리**(10.0).
- 기존 발판(원본 `buildLotPads` 좌표 그대로): **사격 연습장**(12.5, 6.5) · **공용 공터**(6.3, −8.0) · **개인 공터**(9.5, −8.0).
- **왼쪽 메뉴 버튼**: 상점 · 옷장 · 훈련 · 미션 · 스토리 · 모드 · 설정 (PC 는 `M` 으로 모드 창, `Esc` 로 닫기).

### 플레이 모드 (모드/맵/난이도 선택 또는 발판)
| 모드 | 내용 (원본 v7.52 수치) |
|---|---|
| **사격장** `range` | 60초 · 과녁 10개 · 명중 55점 / 불(0.2m) 120점 × 콤보(최대 ×3) · 난이도별 크기 1.25/1.0/0.72 · 속도 0.65/1.0/1.55 · 이동 비율 20/34/100% · 불 0.85초·일반 1.15초 뒤 새 위치 |
| **배틀** `battle` | 웨이브제 몬스터(스카우트·스토커·스피터·디토네이터·거너·드론·브루트) · `beginWave` 구성 그대로(총 min(24, 3+round(1.7n)), 5웨이브마다 보스 + 총 min(12, 4+round(0.7n))) · 웨이브 클리어 +25XP · ◆ 10+5n · 3.6초 뒤 다음 웨이브 · 쓰러지면 종료 |
| **AI 대전** `bot_duel` | 1대1 / 2대2(아군 봇 1) / 3인 난투 / 4인 난투 · 목표 10킬 또는 180초 · 봇 이동·추적·스트레이프·사격·리스폰(3초) · 승리 +80XP(+매치 30) · 트로피 +1 |
| **솔로 서바이벌** `survival_solo` | 무한 웨이브 · 20초마다 위험도 +1 · 목숨 3(다운 → 15초 뒤 부활) · 5웨이브마다 보스 · 위험도 보상 ◆ 8+3n · 생존 시간 기록 |
| **다인 서바이벌** `survival_multi` | 위와 같음 + **AI 동료 2명**(적 자동 사격) |
| **스토리** `story` | 4부작 25행성 125스테이지 · 행성마다 5스테이지(5 = 보스전) · Lv.10 해금 · 첫 클리어 보상(25+보스40+첫50 코인 · 파편 1+3+3) · 10-5 최종 보스(페이즈 1 HP 5880 → 페이즈 2 HP 25200 · 격파 600₵) · 4부 올클리어 → 비밀 무기 **singularity** |
| **공용 공터** `public_lot` | 120×120m 실시간 FFA · 보상 0 · **Lv.15+ (어드민 면제)** |
| **개인 공터** `private_lot` | 회색 인형 5개 · 보상 0 |

### 전투·보상 규칙
- 처치: **+15 XP** · 코인 `coinGain(round((type.money + wave×2) × diff.money))` · 인게임 ◆ `round(type.gold + wave)` · 보스 620 HP(× (1+0.2(w−1)) × diff.hp).
- 레벨: 필요 XP `80 + (레벨−1)×40` · 레벨업 보너스 `coinGain(레벨×50)` · 버는 코인은 전부 **×0.5**.
- 헤드샷: PvP/봇 1.8 · 더미 2.0 · 몬스터 2.1 · 폭발 `dmg×0.55(벽 0.6) → ×(1−d/r)+4` · 관통 0.25m 간격 · 느림 1.8초 ×0.45 · 마지막 탄 자동 재장전.
- **인게임 업그레이드**(웨이브 모드·공터): 단가 `50 + ⌊유저 레벨/25⌋×25` ◆ — 총(피해 +18%/Lv) · 체력(최대 HP +30 · 회복 +45). 모드 화면 아래 버튼.
- **빈 공터 보상 0** 유지(코인·XP·파편·미션·기록 없음).

### 상점 · 옷장 · 훈련 · 미션 · 스토리 · 설정 (UIController)
- **상점**: 총 26종(ar + 상점 25종, 가격·스탯·태그·설명 원본 그대로) · 의상 73벌 · 정렬(기본순/낮은 가격순/높은 가격순/보유순, 프로필에 저장).
- **옷장**: 모자 24 · 상의 25 · 바지 24(파라오·심해 잠수·어드민 갑옷 3·대마왕 세트 3 포함) — 구매·장착·벗기, 색상·부위·설명 표시. 캐릭터에 즉시 적용.
  - 어드민(UserId)은 어드민 갑옷 3종 자동 보유 + 처음에 자동 착용 → **adm_chest(어드민 흉갑) 착용 시 최대 HP +120**.
- **총 훈련**: 훈련 Lv.0~10 — 코인 `50+40Lv` · 파편 `1+⌊Lv/3⌋` (Lv0→10 50…410₵) · Lv.10 뒤 **한계돌파** b단계 — 코인 `600+250(b−1)+60(b−1)²` · 파편 `4+b` · 배율 dmg +6%·rpm +2%·mag +5%·reload −2.5%·spread −1.5% (한계돌파 +2.5/1/2/1/0.8%). 강화는 장착 중인 무기 스탯에 바로 반영.
- **미션**: 7일 출석(24h 간격 · 48h 넘기면 Day 1 — 75/100/125/150/175/200/400₵, 7일차 150XP) · 일일 3(매일 0시 KST) · 주간 2(월요일 0시 KST) — 풀 50종이 실제 플레이 카운터와 연결.
- **스토리**: 4부작 탭 → 행성(최대 10개) → 스테이지 5개 → 적 구성·보스·보상·브리핑 확인 → [입장]. 잠긴 행성/스테이지 🔒 표시.
- **모드**: 모드 8종 · 맵 7개(네온 아레나·컨테이너 야드·스페이스 코어·중세 성·사막 유적·설원 기지·빌딩 옥상) · 난이도 3 · AI 대전 형식 · 내 기록 · [입장]/[나가기].
- **설정**: 감도(0.3~3) · 배경/효과 음량 · 화면 흔들림 · 품질 · 키 안내 · 계정(UserId·어드민 표시). 로그인 없음.

### HUD
- 왼쪽 위: 구역/아레나 · ADMIN 배지 / 가운데 위: 모드 HUD(웨이브·처치·◆·위험도·목숨·시간·점수·킬 n/10) + **보스 체력바**(PHASE 2 표시) / 오른쪽 위: 코인·Lv·XP·파편·트로피 칩
- 가운데: 조준선·히트마커·배너·큰 메시지 · **결과 패널**[대기실로]/[다시 하기]
- 왼쪽 아래 HP · 오른쪽 아래 무기·탄약·재장전 막대 · 오른쪽 처치 피드.

### 조작
| 무엇 | PC | 휴대폰(터치) |
|---|---|---|
| 이동·점프·시선 | WASD · Space · 마우스 | 로블록스 기본 조이스틱/점프 + 화면 드래그 |
| 사격 | 좌클릭 (auto 연사 / 펌프·볼트 1발 / 3점사) | 오른쪽 **발사** 버튼 |
| 재장전 | R | **재장전** 버튼 |
| 조준 | 우클릭 | — |
| 무기 교체 | 1 / 2 / Q / 휠 | ◀ ▶ |
| 무기 목록 | B | **무기** 버튼 |
| 메뉴 | 왼쪽 버튼 · M(모드) · Esc(닫기) | 왼쪽 메뉴 버튼 |

---

## 4. 원본에서 1:1 로 옮긴 데이터 (모두 `fps/index.html` 에서 추출)

| 데이터 | 개수 | 원본 위치 | Luau 모듈 |
|---|---|---|---|
| 무기 | 28종(WEAPONS 26 + sovereign + singularity) · 재장전 모션 28 | `WEAPONS` 10777 · `ADMIN_WEAPON` 7000 · `STORY_WEAPON` 7019 · `RB_SPECS` 26658~ | `Weapons.luau` |
| 총 훈련 | 비용·배율·구간 9단계 · 한계돌파 | 11054~11107 | `Weapons.luau` |
| 의상 | **73벌**(모자 24 · 상의 25 · 바지 24) + 어드민 갑옷 3 + 대마왕 세트 3 | `OUTFITS` 7061~ | `Outfits.luau` |
| 출석 | **7일**(75,100,125,150,175,200,400₵ / 7일차 +150XP) | `ATT_REWARDS` 9016 | `Missions.luau` |
| 미션 | **50종**(일일 35 · 주간 15) · 일일 3 · 주간 2 | `QUEST_DEFS` 9025~9081 | `Missions.luau` |
| 스토리 | **4부작 25행성 125스테이지**(1부 5·2부 5·3부 5·4부 10행성) · 보스 25 · 최종 `overlord-5` | `STORY_P1~P4` 14967~15243 · `storyPlan` 15337 | `StoryData.luau` |
| 캠페인 | 4개(이름·부제·보상·옛날 책 5장×4=20장) · 해금 Lv.10 · 보스 하향 | `STORY_CAMPAIGNS` 15246 | `StoryData.luau` |
| 맵 | **7개**(neon·yard·core·castle·desert·snow·rooftop — 팔레트·안개·하늘·스폰 링) + 빈 공터 | `MAP_DEFS` 14736 · `PRACTICE_MAP_DEF` 15324 | `Modes.luau` |
| 난이도 | **3개**(easy 0.78/0.9/0.7/0.8/0.85 · normal · hard 1.3/1.12/1.35/1.4/1.18) + 사격장 난이도 3 | 18042~18058 | `Modes.luau` |
| 몬스터 | 7종(scout 38·brute 155·gunner 82·stalker 54·spitter 74·detonator 58·drone 66 HP) + boss 620 | `ENEMY_TYPES` 27807 · 29113 | `Modes.luau` |
| 맵 보스 | 7종(네온 쇼군·크레인 타이탄·보이드 워든·네크로 로드·던 파라오·프로스트 베히모스·스카이 리퍼) | `MAP_BOSSES` 29117 | `Modes.luau` |
| 상수 | XP 15/25/30/80 · COIN_RATE 0.5 · 필요 XP 80+(Lv−1)40 · 업그레이드 50+⌊Lv/25⌋25 · DUEL 10킬/180초 · SURV 20초/목숨3/15초/20초/2초 | 8500·8503·18042·32824·33205·38119 | `GameConfig.luau` · `Modes.luau` |

---

## 5. 정적 검증 (이 작업에서 실제로 돌린 것)

```bash
python3 tools/validate.py            # 336개 검사 — 통과 336 · 실패 0
```

1. `default.project.json` + 모든 `.luau` 파일(16개) **luau-compile 0.751 바이트코드 컴파일**
2. 무기 28종 스탯·재장전 모션 28종 원본 1:1 · 훈련 공식
3. 의상 73벌 — 슬롯·이름·영문명·가격·adminOnly/storyOnly·색상 5종 원본 1:1 · 어드민 갑옷 상세
4. 출석 7일 · 미션 50종 — id·pool·metric·target·coin·xp·문구 원본 1:1
5. 스토리 125스테이지 — 행성 25개 id·순서, 키 125개, 보스 25, 최종 `overlord-5`, 보상/총적/XP 공식 불변식, FINAL_HP 25200 · P1 5880 · 해금 Lv.10 · singularity
6. 모드 — 맵 7 · 모드 8 · 난이도 3 · 몬스터 8 · 맵 보스 7 · AI 대전/서바이벌 상수 · 업그레이드 단가 식(원본 `50 + Math.floor(lv / 25) * 25` 와 비교)
7. GameConfig 핵심 값 — 어드민 406246487 · HP +120 · `si9maz` · 금색 ADMIN · 발판 16개(부스 4 + 모드 5 + 스토리) · 공용 공터 Lv.15+ 실제 적용 · XP/코인/업그레이드 상수
8. RemoteEvent 23개 — Remotes.luau ↔ 서버 전 파일 ↔ 클라이언트 전 파일 이름 일치 · 미정의 참조 0
9. ATTRS 34개 · TAGS 7개 참조 모두 정의
10. 서버 서비스 7개 파일 구성 — DataStore+pcall+메모리 폴백 · EconomyService 기능 13 · ModeService 기능 24 · OutfitApplier · CombatService · MapBuilder
11. 클라이언트 — 로그인/비밀번호 UI 없음 · 모드 HUD·보스 바·결과 패널 · 상점/옷장/훈련/미션/스토리/모드/설정 패널 · 반응형 UIScale

추가로 **Luau CLI 런타임 테스트**(같은 환경에서 실행) 로 데이터 모듈을 실제로 불러:
무기 28 / 의상 73(24·25·24) / 미션 50(35·15) / 출석 7 / 행성 25 / 스테이지 125 / 캠페인 4 / 맵 7 / 모드 8 / 난이도 3,
어드민 갑옷 HP +120 판정, 업그레이드 단가(50·75·100·125), 훈련 비용(50₵·1 / 600₵·5 / 9100₵·15)·배율(3Lv 1.18·0.955)·
`trained(ar, 10)`(dmg 30.4 · mag 45 · rpm 744 · reload 1.088 · spread 0.0093), 출석 날짜 규칙(24h·48h·7일 후 재시작),
스토리 해금 순서·보상·4부 올클리어 → `singularity`, 최종 보스 `OVERLORD PRIME`(summon) 를 확인했습니다.

### ⚠️ 아직 사람이 확인해야 하는 것 (미검증)
이 작업 환경에는 **Roblox Studio 가 없어서 Studio 실플레이(Play)는 해 보지 못했습니다.**
문법·데이터·참조·공식은 위처럼 검증했지만, 실제 Play 에서 손볼 수 있는 것:
- 카메라·뷰모델 위치/시선 높이, HUD 글자 크기·겹침(특히 휴대폰 화면), UI 패널 스크롤 감도
- 몬스터/봇 이동 속도·사거리·명중 확률(55%)의 체감 밸런스, 보스 패턴의 위협 범위
- DataStore 를 켠 상태에서의 저장/불러오기 왕복(코인·보유 목록·스토리 진행도)

---

## 6. 의도한 근사치 · 원본과 다른 점 (솔직한 목록)

- **아레나** — 원본은 맵마다 3D 지형(경사로·2층 플랫폼·장식)이 있지만, 이식본은 맵 7종 + 스토리 행성 25종의 **팔레트(벽·바닥·네온·안개·하늘 색)** 로 60×60m 아레나(바닥·벽·네온 스트립·기둥 4·조명)를 자동 생성합니다. 스토리 10-5 의 150×210 광장·투명 전투 경계(반지름 56)는 60×60 으로 축소했습니다.
- **몬스터·봇 공격** — 원본의 비행 투사체 궤적 대신 즉시 판정(원거리 명중 확률 55% · 보스 65%). 디토네이터 자폭(반경 3.6m 광역)은 그대로.
- **보스 패턴** — 원본 텔레그래프·장판·컷신·BGM 없이 `slam`(7m) · `summon`(호위 2) · `breath`(12m) · `blink`(플레이어 옆 순간이동) · `pull`(끌어오기) · `dive`(돌진) · `sandstorm`(9m) · `shadow` 를 범위/피해로 재현. 1·2·3부 마지막 행성 보스(5-5) 페이즈 2 = HP 50%에서 체력 절반 회복 + 강화.
- **최종 보스(10-5)** — 페이즈 1 HP 5880 → 페이즈 2 HP 25200·거대화(×1.5)·공격 빨라짐까지 구현. **발판 등반 · QTE 처형 · 시네마틱은 생략.**
- **발사체 무기** — 로켓·유탄·플라즈마 등은 표적까지 레이를 즉시 쏘아 맞은 자리에 폭발 피해(원본과 같은 식). 도탄(디스크)·유도(시커)·산성 장판·화염 지속 피해·아크 테이저 연쇄는 미구현.
- **슬라이드** — Roblox 에 슬라이드가 없어 `slideKills` 미션은 진행되지 않습니다. `airKills`(점프 중 처치)도 이식본은 점프 상태를 판정하지 않아 미카운트 (미션 목록에는 원본 50종 그대로 표시).
- **의상 외형** — 원본 3D 파츠 좌표(geo)는 그대로 옮기지 않고, 의상의 **주 색(a)·포인트 색(c)·cover·부위**로 Roblox 캐릭터 파츠(머리 위 부품·가슴 발광판·다리 스트립)를 만듭니다. 어드민 갑옷은 바이저·크레스트·코어를 추가로 붙입니다.
- **승리 포즈 · 킬 이펙트 · 폭파 모션 · 피드백 게시판 · 온라인 대전(Cloudflare 서버) · 순위표 서버 · 음성/효과음** 은 이식하지 않았습니다(Roblox 는 자체 서버·계정을 쓰므로 온라인은 `online_duel` 대신 AI 대전·서바이벌로 대체). 사운드는 오디오 업로드 후 연결이 필요합니다(아래 7번).
- **트로피** — 원본에는 별도 트로피 화폐가 없어서 프로필의 누적 기록 항목으로 유지합니다(AI 대전 승리 +1 · 최종 보스 +3).
- **빈 공터** — 보상 0 · 공용 Lv.15+(어드민 면제) · 개인 인형 5개(1.6초 리스폰)는 원본 그대로. 공용 공터 PvP FFA 는 기존 MVP 구현(12개 헤드샷 1.8 · 1.5초 리스폰 · 1.2초 무적)을 그대로 씁니다.
- **연습장 2층 플랫폼·경사로** — 아레나와 같은 이유로 연습장에도 계단/경사로는 세우지 않았습니다(값은 GameConfig 에 보존).
- **저장 키** — `DataStoreService` 데이터스토어 `SpaceFPS_Roblox_v1` · 키 `u_<UserId>`.

---

## 7. 직접 해 줘야 할 것 (사람만 할 수 있는 일)

1. **오디오 업로드** — 원본 `fps/audio/*.mp3`(총성·재장전·보스 BGM 등)를 Studio **Asset Manager → Audio 업로드**(또는 Creator Dashboard → Audio)로 올려 `rbxassetid://번호` 를 받은 뒤, `CombatService`(발사/피격) · `ModeService`(보스 등장) · `FPSController`(UI)에 `Sound` 를 붙이고 `settings.bgm/sfx`(0~100) 와 연결하세요. 지금은 설정 값만 저장됩니다.
2. **Studio 에서 한 번 Play 해 보고 미세 조정** — 카메라 시선 높이/뷰모델 위치(`VM.baseOffset`·`VM.adsOffset`), HUD·메뉴 글자 크기와 겹침, 터치 버튼과 모드 업그레이드 버튼(화면 아래 가운데) 간격.
3. **API Services 켜고 저장 왕복 확인** (위 2번 절 끝의 🔑).
4. **실기기·2명 테스트** — Studio **Test → Clients and Servers** 로 PC/모바일 화면에서 1~3명 입장, 공용 공터 FFA·배틀·스토리 보스·상점/의상/훈련/출석/미션을 직접 확인.
5. **Publish** — Studio **File → Publish to Roblox**(새 장소/본인 경험에만) → Creator Dashboard → Access 를 Public/Friends 로. 업로드한 오디오·플러그인 권한은 계정 설정에 따릅니다.
6. **어드민 추가(선택)** — 다른 사람을 어드민으로 넣으려면 `GameConfig.ADMIN_USER_IDS` 에 `[그사람UserId] = true` 한 줄 (DisplayName 사칭 불가 — UserId 숫자만 확인: `roblox.com/users/<숫자>/profile`).
7. **스토리 무기 테스트(선택)** — 원본처럼 4부 올클리어로 열립니다. 바로 써 보려면 `GameConfig.DEV_UNLOCK_STORY_WEAPON = true`(서버만 읽음).

---

## 8. 원본 출처 메모

- 원본: `2550305-sketch/pickle-mario` → `fps/index.html` — Space FPS **v7.52** (2026-12-22, 2.67MB 단일 파일).
- 이 폴더는 원본을 수정하지 않은 **별도 폴더**(브랜치 `roblox-mvp`)입니다.
- 데이터 추출: Node 20 `vm` 으로 원본 JS 리터럴·함수(`OUTFITS`, `ATT_REWARDS`/`QUEST_DEFS`, `STORY_P1~P4`·`storyPlan`, `MAP_DEFS`·`ENEMY_TYPES`·`MAP_BOSSES`, `DIFFS`·`DUEL_OPTS`·`SURV_*`, `WUP_*`)을 그대로 실행해 JSON 으로 뽑은 뒤 Luau 로 직렬화했습니다.
- 주요 줄 번호: `OUTFITS` 7061 · `ATT_REWARDS` 9016 · `QUEST_DEFS` 9025 · `STORY_P1` 14967 · `STORY_CAMPAIGNS` 15246 · `storyPlan` 15337 · `MAP_DEFS` 14736 · `PRACTICE_MAP_DEF` 15324 · `DIFFS` 18042 · `MODE_INFO` 18064 · `ENEMY_TYPES` 27807 · `MAP_BOSSES` 29117 · `ENEMY_TYPES.boss` 29113 · `DUEL_OPTS` 33205 · `SURV_WAVE_SECONDS` 32824 · `WUP_MAX` 11054 · `XP_KILL` 8500 · `upgradeCost` 38119 · `armorHpBonusFor` 8487 · `canUseWeapon` 7029 · `grantStoryCampaignReward` 35040 · `storyBossNerf` 14847.
