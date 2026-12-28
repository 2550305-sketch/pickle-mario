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

## 0-A. v7.53 핫픽스 (대기실 사격 차단 · 로딩 최적화 · 첫 접속 튜토리얼)

### 1) 안전 구역 (대기실 · 커뮤니티 & 명예의 전당) — 사격·피해 완전 차단
- `GameConfig.SAFE_ZONES = { Lobby, Community }` · `GameConfig.isSafeZone(zone)` (공용 판정)
- **서버**(`CombatService`): 안전 구역에서는 `InMode` 가 남아 있어도 `canShoot` 불가 → Fire/Reload 거부, 플레이어·인형·과녁 피해와 예광탄·폭발·특수 무기(도탄/유도/산성 장판/화염/아크) 전부 가드. 구역에 들어오는 순간 `clearOwnerEffects` 로 그 사수의 산성 장판·유도 미사일·화상을 정리하고, 틱 루프에서도 안전 구역 사수의 효과는 제거.
- **클라이언트**(`FPSController`): 좌클릭·모바일 발사 버튼 차단(Fire 요청·반동·총구 화염·탄피 없음) · 뷰모델 숨김 · 크로스헤어 숨김 · 모바일 발사 버튼 숨김 · ADS 금지 · HUD “안전 구역(사격 없음)” 표시
- 연습장(Training) · 공터(PublicLot/PrivateLot) · 모든 전투 아레나(InMode)에서는 들어가는 즉시 정상 사격

### 2) 로딩 최적화 — 아레나 Lazy-load
- 서버 부팅 때는 **대기실 · 사격장 · 공터 2곳 · 커뮤니티 룸만** 생성(단계마다 `task.wait()` 로 양보)
- 전투 아레나 7종 + 스토리 행성 24개 + 10-5 최종 광장 1개(총 32개)는 `World.ensureArena(key)` / `World.ensureStoryArena(planetId|pIdx)` 로 **처음 입장할 때 1번만 생성 후 캐시** (`ModeService.startSession` 이 호출 · `buildingArenas` 중복 생성 방지 · 생성 중 `task.wait()` 양보)
- 대기실 홀로그램 회전 30Hz → 20Hz, “게임 선택” 카드는 처음 열 때 1번만 만들고 ViewportFrame 3D 씬은 카드 1장씩 지연 생성(`ensureCardScenes`) 후 계속 재사용(다시 열 때 재생성 없음)
- 커뮤니티 룸 벽면 보드 갱신 수정: 월드 폴더 이름(`SFWorld`)이 코드에서 `SpaceFPSWorld` 로 잘못 적혀 보드가 갱신되지 않던 문제 + 라벨 이름 캐시

### 3) 첫 접속 튜토리얼 (온보딩)
- 프로필 `tutorialDone`(기본 `false`). 끝까지 마치면 로비에 도착한 뒤 **1회 한정 `+150₵`** (`ModeService` 가 웨이브 완료를 보고 `Economy.completeTutorial` 호출). 건너뛰면 완료 표시만 하고 코인은 없음 (원본과 같음). 클라이언트의 `Remotes.CompleteTutorial` 은 언제나 건너뛰기로 처리.
- 첫 접속: **"튜토리얼을 진행할까요?"** 창 → [시작하기] → 훈련장(`arena_tutorial`, 다치지 않음) → 이동 · 시선 · 점프 · 슬라이드 · 사격 · 재장전 → 쉬운 적 3마리 웨이브 자동 시작 → 로비 (`TutorialGuide`). 도중에도 [건너뛰기] · `K` 키.
- 설정 탭 → **튜토리얼 다시 보기**: 묻지 않고 바로 훈련장으로. 이미 받은 사람은 보상 없음. 완료자·재접속자는 자동으로 뜨지 않음.

---

## 0. v7.52 로블록스 퀄리티 업그레이드 (이번 패치 요약)

### 1) 조명·대기·후처리 — `LightingService.server.luau`
- `Lighting.Technology = Enum.Technology.Future` (pcall 안전), `Atmosphere` · `BloomEffect` · `ColorCorrectionEffect` · `SunRaysEffect` · `DepthOfFieldEffect`(약하게) · `Sky`(밤/우주 프리셋만).
- 프리셋 12종: `lobby` · `training` · `public_lot`(=`private_lot`) · `neon` · `yard` · `core` · `castle` · `desert` · `snow` · `rooftop` · `final_p2` · 스토리 행성 `story_<planetId>`(StoryData 팔레트 기반 동적 생성).
- 맵/모드 전환 시 `TweenService`(Sine 2초)로 부드럽게 전환. **10-5 최종 보스 2페이즈**는 `setFinalPhase2(player, true)` → `final_p2`(암전 + 붉은 분위기).
- 여러 명이 서로 다른 곳에 있으면 우선순위: `final_p2` > 스토리 행성 > 전투 아레나 > 연습장/공터 > 대기실 (같으면 최근 변경 우선).

### 2) 타격감·VFX — `VFXController.luau` + `WeaponModels.luau`
- `WeaponModels.build(def, parent, {preview})` — 총 28종의 블록/네온 파츠 3D 모델을 **뷰모델과 상점 `ViewportFrame` 미리보기가 함께 사용**. `WeaponModels.rarity(def)` = 신화/전설/영웅/희귀/일반.
- 총구 화염(`PointLight` + 버스트 `ParticleEmitter`, **최소 간격 0.09초 쿨다운 + Tween 감쇠**), 회전하며 튀는 탄피(`Debris` 정리), 예광탄 `Beam`, 도탄 궤적, 피격 스파크/크리티컬 버스트, 폭발 충격파 확장 링 + 연기 + 불꽃.
- 떠오르는 데미지 숫자(`BillboardGui`, 크리티컬/처치 색·크기 강조), 콤보 배지, 히트 플래시, 킬피드.
- 카메라 반동 · 달리기/슬라이드 FOV 킥 · 히트스톱 느낌의 찰나 카메라 펀치 · 뷰모델 스프링 스웨이/걷기 밥빙/ADS 줌/달리기 기울기/무기 교체 스프링.
- **화염방사기·애시드 스프레이어는 무점멸**: 화면 플래시·총구 스트로브 없이 연속 화염 제트 + 은은한 주황 `PointLight`(발사 중에만 켜지고 멈추면 부드럽게 fade). 초고연사 무기도 0.09초 간격으로 제한.
- 보스 공격 **바닥 경고(텔레그래프)**: `TweenService` 로 채워지는 경고 링/레이저 예고 후 피해 판정. 2페이즈 오라(번개·불꽃 파티클 + 붉은 `PointLight`).

### 3) 실제 물리·특수 무기 5종 + 슬라이드 — `CombatService` · `ModeService` · `FPSController`
- **도탄(Ricochet)** `disc` — 벽 반사 레이 1~3회 + 최대 3명 베기 + 궤적 VFX
- **유도(Homing)** `seeker` — 추적 발사체(Neon 파츠 + `Trail` + `PointLight`), 가까운 적 방향으로 rad/s 턴, 폭발
- **산성 장판(Acid Pool)** `acid` — 일정 시간 바닥 `Neon` 장판 + 0.5초 틱 DoT (0.35초 쿨다운)
- **화염 지속(Burn DoT)** `flame` — 적 불꽃 파티클 + 0.5초 틱 피해 (3초)
- **아크 연쇄(Chain Lightning)** `arc` — 9m 내 가까운 적 2명에게 서버 `Beam` 번개 연쇄 피해(×0.55)
- **슬라이드/대시**: PC `C`/`LeftControl`, 모바일 `슬라이드` 버튼. 시작 순간 버스트(×2.75) → 부드러운 감속(×1.25) 곡선, 카메라 낮춤 + Roll Tilt + FOV 킥(+9°), 먼지/불꽃 트레일, 쿨다운 HUD. **시작한 방향으로만 직진**하고, 이동 키 없이 눌러도 보는 쪽으로 나간다. 3인칭에서는 화면이 기울지 않는다.
  - **슬라이드 캔슬**: 슬라이드 중 재입력 → 즉시 끊고 일어서며 짧은 방향 전환 가속(×1.35, 0.22초).
  - **슬라이드-점프**: 슬라이드 중 **로블록스 기본 점프**(`Humanoid.Jumping` 상태) → 수평 추진력 ×1.45 + 18 (상한 110 studs/s) 포물선 점프.
  - **곤중 방향 제어**(air steering, 가속 26 studs/s²·최대 걷기×1.18) + **착지 스프링 카메라 딥**(낙하 속도 비례) + 발밑 먼지 퍼프.
  - **다이나믹 크로스헤어**(사격·슬라이드·점프 시 벌어졌다 조여듦).
- `slideKills` / `airKills` 미션 카운트가 실제 슬라이드/공중 상태와 정확히 연동됩니다.

### 4) 입체 3D 맵·몬스터·보스 — `MapBuilder` · `ModeService`
- **대기실**: 네온 트림 · 반원 아치 천장 리브 4개 · `SpotLight`/`PointLight` · 상점/옷장/미션/순위표 **홀로그램 전시 부스**(양옆 벽면 대칭, 엠블럼 회전) · 방향 표지판 · **스토리 출격 포털 대형 네온 아치**.
- **핵심 발판 3개만 정면에 크게 대칭 배치**: 왼쪽 사격장(연습장) · 중앙 스토리/메인 출격 포털 · 오른쪽 빈 공터(공용 Lv.15+ / 개인). 기존 배틀/AI/서바이벌/사격장 중복 바닥 발판은 제거하고 **[PLAY] 버튼 → 게임 선택**으로 통합.
- **전투 아레나 7종**: 플랫폼·경사로·계단·엄폐물·발광 랜드마크·테마 소품(네온 링/컨테이너·크레인/에너지 코어/성탑·횃불/피라미드·오벨리스크/벙커·전망대·얼음 결정/헬리패드·물탱크·광고판). 스토리 행성 아레나는 4가지 레이아웃 순환.
- **10-5 최종 보스 광장**: `150m × 210m` 대형 광장(`story_overlord`, 그리드 밖 z=-560) — 거대 기둥 8개(높이 25m), 불꽃 화로 10개, 중앙 3단 단상, 봉인 오벨리스크 4개, 계단식 관중석.
- 몬스터/보스: 빛나는 눈 2개 · 가슴 코어 · 유형별 파츠(어깨/장갑·포탑·블레이드·독주머니·폭탄 코어·날개·바이저·후드) · 보스 왕관/흉갑/뿔/최종보스 오버로드 코어 + 피격 시 0.07초 흰색 플래시.

### 5) Sci-Fi UI + 3D 총 미리보기 + PLAY 게임 선택 — `UIController`
- `TweenService` 패널 열기/호버/누름 피드백, `UIStroke` + `UIGradient` 글래스 네온 다크 테마, 등급별 색상.
- 상점·훈련 탭 **`[보기]` → `ViewportFrame` 3D 회전 총 미리보기**(`WeaponModels` 공용 빌더로 실제 28종).
- **상단 UI 미니멀**: 코인/레벨 칩 + **PLAY**(대기실) + 작은 아이콘 3개(🛒 상점 · 👕 옷장 · ⚙ 설정). 훈련·미션/배지·출석·Robux BM 은 **상점 탭 안**에 묶음. **전투 중에는 상단 로비 버튼·PLAY 자동 숨김**.
- **`[PLAY]` → "게임 선택" 전체 화면** (배드워즈 레퍼런스): 어두운 블러(`BlurEffect`) + 스크림, 좌상단 큰 `게임 선택` 타이틀, 하단 중앙 `⊗ 나가기`.
  - 왼쪽 대형 세로 카드 3장: **배틀**(권장) · **서바이벌**(협동·HOT) · **스토리**(125 스테이지)
  - 오른쪽 2열 보조 카드: AI 대전 · 솔로 서바이벌 · 공용 공터(Lv.15+) · 개인 공터 · 사격장 연습 · ⚙ 맵/난이도 옵션 타일
  - 카드마다 **`ViewportFrame` 3D 액션 씬**(블록 캐릭터 + `WeaponModels` 총 + 테마 바닥·엄폐물 + 적/보스 실루엣, 외부 이미지 0장) · 좌상단 배지 · 하단 그라데이션 + **`● 플레이 중 N명` · `대기열 N명`**(서버가 1초마다 브로드캐스트) · 호버/터치 시 확대 + 테두리 발광.
- **매칭 큐 (배틀 · 다인 서바이벌)**: 2명 이상 모이면 즉시 출발, 6초 동안 혼자면 **AI 보충 출발**(혼자 테스트해도 막히지 않음) + `지금 바로 출발` · `취소` 버튼.
  - **매칭 경과 스톱워치(`MM:SS`, 예: `00:00` → `00:12` → `01:05`)**: 매칭 시작 순간부터 멈추지 않고 계속 올라가며 `매칭 중… 00:08 · 대기열 N명` 으로 표시. 출발/취소 시에만 리셋·숨김.
- **업적 배지 8종 탭** (미션 탭 안): story_25 · story_50 · story_75 · story_125 · surv_wave_5 · veteran_15 · gun_collector · meet_admin.
- **Robux 탭** (상점 안): 게임패스 5종(VIP·코인 2배·XP 2배·FAST_LOADOUT·스타터 팩) · 개발자 상품 6종(9 R$ PvE 부활 · 코인 1,000/3,500/10,000 · 파편 15/50). 모든 ID 는 `0` 플레이스홀더 → "출시 전 준비 중 (ID 미연결)". `ProcessReceipt` 중복 방지(receiptId 기록) · 빈 공터에서는 배수 미적용.
- **9 R$ 즉시 부활 (PvE 전용)**: 허용 `ai`(AI 대전) · `survival_solo` · `survival_coop`(다인 서바이벌) · `story` / **엄격 차단** `battle` · `lot_public` · `lot_private` · `range` (서버·클라이언트 모두). 부활 대기 중 사격·재장전·슬라이드 차단, "포기하고 나가기"(`giveup`) → 스토리는 기존처럼 코인 -100 후 종료. (AI 대전은 이제 사망 시 부활 제안 또는 포기=패배 — 기존 자동 리스폰과 달라진 점.)
- **장비 프리셋 4칸** (설정 탭 · FAST_LOADOUT 패스) — 현재 무기·의상 저장/불러오기.
- **해상도·그래픽 품질 설정은 없습니다** — Roblox ESC 메뉴의 기본 그래픽 설정을 사용합니다.

### 6) 로블록스 기본 조작·카메라
- 이동 WASD / 모바일 엄지스틱, 점프 Space / 모바일 점프, 카메라 마우스, 줌 휠/핀치 — **모두 로블록스 기본 조작** (커스텀 조이스틱·점프 버튼·핀치 코드 없음).
- `CameraMode = Classic`, `CameraMinZoomDistance = 0.5`(최대로 당기면 1인칭 → 캐릭터 파츠 숨김 + 뷰모델 표시), `CameraMaxZoomDistance = 28`(밀면 3인칭 → 뷰모델 숨김 + 캐릭터 옷 73벌 표시).
- FPS 전용 버튼 5개만(모바일 오른쪽, 기본 점프 버튼·엄지스틱과 겹치지 않는 위치): 발사 · 슬라이드 · 조준(ADS) · 재장전 · 무기 교체.
- PC: 좌클릭 사격 · 우클릭 ADS · R 재장전 · C/LeftCtrl 슬라이드 · X 빠른 스왑 · 1/2/휠 교체 · B 무기 목록 · M 게임 선택 · Esc 닫기.

### 7) 로블록스 전용 별도 공간 — 커뮤니티 & 명예의 전당 룸 (`CommunityService.server.luau`)
- 대기실 서쪽 벽면 **`커뮤니티 & 랭킹` 포털**(x=-13.2, z=2.5) → 대리석 바닥·기둥·아치·스포트라이트·중앙 회전 트로피가 있는 전용 홀.
- **글로벌 리더보드 6종** (`OrderedDataStore "SpaceFPS_Leaderboard_v1"`): ① Level ② TotalKills ③ BattleWins ④ BestWave ⑤ StoryClears ⑥ Coins — TOP 10, 1·2·3위 금/은/동 강조, 서버 시작 + 90초마다 갱신. API Services 꺼짐/실패 시 **현재 서버 플레이어 기준 폴백**.
- **공지 / 패치노트 보드**: 어드민 `si9maz`(406246487)만 작성·수정·삭제, 일반 유저는 열람.
- **자유 / 피드백 게시판**: 모든 유저 작성·열람. **모든 텍스트는 `TextService:FilterStringAsync`(pcall 가드) 필터 통과 후에만 저장·표시**(실패 시 게시 거부) · 120자 제한 · 30초 도배 방지 쿨타임.
- 보드 근처 `ProximityPrompt`(E / 게임패드 X) → 커뮤니티 패널(공지 / 자유·피드백 / 명예의 전당 탭)로 글쓰기·크게 보기.

### 8) 검증 (이 환경에서 실제로 확인한 것 / 아직 못 한 것)
- **확인함**: `python3 tools/validate.py` → **638개 검사 전부 통과(실패 0)** · 전 `.luau` 22개 파일 `luau-compile`(0.751) 통과.
- **아직 못 함 (Studio 필요 — 아래 7절)**: 실제 Roblox Studio 실행·Play 테스트, 조명/후처리·파티클·`SurfaceGui`/`ViewportFrame` 실제 렌더링, 실기기 프레임·터치 버튼 위치·카메라 감각, `OrderedDataStore`/DataStore 왕복(API Services), 게임패스·상품·배지 ID 발급, 오디오 업로드, Publish.

---

## 1. 이 폴더 안에 뭐가 있나

```
space-fps-roblox/
├── default.project.json
├── README.md
├── tools/validate.py                정적 검증 (638개 검사 · python3)
└── src/
    ├── shared/                      → ReplicatedStorage.Shared (ModuleScript)
    │   ├── Weapons.luau             무기 28종 + 재장전 모션 28종 + 총 훈련/한계돌파 비용·배율 (Weapons.trained·wupCost·wupMul)
    │   ├── Outfits.luau             의상 73벌(모자 24 · 상의 25 · 바지 24) + 어드민 갑옷 + 색상/파츠 수 + 보유 판정
    │   ├── Missions.luau            7일 출석 보상 + 미션 풀 50종(일일 35 · 주간 15) + KST 날짜/주차 키·출석 판정
    │   ├── StoryData.luau           4부작 25행성 + 125스테이지(웨이브 구성) + 캠페인/보상/해금/보스 하향/singularity
    │   ├── Modes.luau               전투 맵 7개 + 빈 공터 + 난이도 3 + 플레이 모드 8 + 몬스터 7+보스 + 맵 보스 7 + AI 대전/서바이벌 상수
    │   ├── GameConfig.luau          이동·전투·어드민·구역·발판 16개·레벨/XP·업그레이드·ATTRS/TAGS
    │   ├── Remotes.luau             RemoteEvent 27개 (목록·방향·payload 주석 · Slide·VFX·RefreshPasses·Loadout·PassSync·ModeCounts·Matchmake·Community·CommunityData 포함)
    │   ├── Badges.luau              업적 배지 8종 (+ 진행도 판정)
    │   ├── ShopBM.luau              BM 정의: 게임패스 5종 · 개발자 상품 6종(9 R$ PvE 부활 포함) · 부활 허용/차단 모드
    │   └── WeaponModels.luau        총 28종 3D 파츠 조립 공용 빌더 (뷰모델 + 상점 ViewportFrame 미리보기 공용) + 등급(rarity)
    ├── server/                      → ServerScriptService.Server
    │   ├── ServerKernel.luau        (ModuleScript) 서버 서비스 등록/조회 + 간단 이벤트
    │   ├── DataService.server.luau  DataStore(UserId 키) 저장/불러오기 — pcall, API Services 꺼져 있으면 메모리 폴백
    │   ├── EconomyService.server.luau 구매/장착 · 총 훈련/한계돌파 · 인게임 업그레이드 · 출석 · 미션 · 설정
    │   ├── OutfitApplier.server.luau 장착 의상 73벌을 R15/R6 캐릭터 외형에 적용 + 어드민 흉갑 HP +120
    │   ├── ModeService.server.luau  사격장 · 배틀 · AI 대전 · 솔로/다인 서바이벌 · 스토리 125 · 빈 공터(보상 0)
    │   ├── CombatService.server.luau 서버 검증 사격/피해/재장전 + 특수 무기 5종(도탄·유도·산성·화염·아크) + 슬라이드/슬라이드 점프
    │   ├── LightingService.server.luau 조명·대기·후처리 프리셋(Lighting.Technology=Future · Atmosphere·Bloom·ColorCorrection·SunRays·DepthOfField·Sky) · Classic 카메라(줌 0.5~28)
    │   ├── BadgeService.server.luau  업적 배지 8종 판정·지급 (AwardBadge 는 badgeId > 0 일 때만)
    │   ├── MonetizationService.server.luau 게임패스 5종 · 개발자 상품 6종 · ProcessReceipt 중복 방지 · 9 R$ PvE 부활(허용/차단 모드)
    │   ├── CommunityService.server.luau 커뮤니티 & 명예의 전당 — OrderedDataStore 리더보드 6종(TOP 10) · 공지(어드민)·게시판(TextService 필터)
     │   ├── EndingService.server.luau 엔딩 응원 메시지(한 사람 1개 · 200자 · `SpaceFPS_Ending_v1`)
     │   ├── CheerFilter.luau         응원 메시지 욕설·수위 표현 검사 (Roblox 필터와 별개)
    │   └── MapBuilder.server.luau   대기실(핵심 발판 3 + 부스 4 + 커뮤니티 포털) · 연습장 · 공터 2 · 입체 아레나 32개(10-5 최종 광장 150×210 포함) · 커뮤니티 룸
    └── client/                      → StarterPlayer.StarterPlayerScripts.Client
        ├── FPSController.client.luau  로블록스 기본 조작/카메라(Classic 0.5~28) + FPS 버튼 5개 + 슬라이드/점프 손맛 + 9 R$ 부활 UI
        ├── UIController.client.luau   Sci-Fi UI(트윈·글래스) · PLAY 게임 선택 · 매칭 스톱워치 · ViewportFrame 3D 미리보기 · 커뮤니티/배지/Robux 탭
        └── VFXController.luau         타격감 VFX (총구 화염·탄피·예광탄·폭발·데미지 숫자·슬라이드 먼지·화염 제트)
         ├── EndingScene.luau         엔딩 장면 (하얀 배경 · 떠다니는 내 캐릭터 · 응원 메시지 → 에필로그 책)
         ├── StoryLock.luau           로비 스토리 포털 잠금 (사슬 · 자물쇠 · Lv.10 필요)
         ├── TutorialGuide.luau       튜토리얼 (묻는 창 · 조작 6단계 · 쉬운 웨이브)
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
- **최종 보스(10-5)** — 페이즈 1 HP 5880 → 페이즈 2 HP 25200·거대화(×1.5)까지 구현. 변신 컷신 · HP 1 포효 · 연타 처형(`FinalBoss` · `FinalCineFX`)까지 구현. 페이즈 2 전용 공격 7종(그림자 · 토네이도 · 보스 소환 · 용암 상승 · 운석 투척 · 회전 레이저 · 중력 충격파)과 일반 몹 합류 · 보급까지 구현(`BossPhase2` · `BossPatterns`). HP 1 포효 뒤에는 발판 135개를 타고 보스 머리 위까지 오르는 **발판 등반**(낮은 벽 · 가시 · 경비 · 불덩이 · 체크포인트 · 추락 피해 50)이 이어지고, 머리로 뛰어내리면 연타 처형이 시작됩니다(`FinalCine.course` · `FinalBoss.climb` · `FinalClimbFX`).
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

0. **v7.52 새 항목 (Studio 에서 직접)** — ① **API Services 켜기**: `SpaceFPS_Leaderboard_v1`(OrderedDataStore 6키) · `SpaceFPS_Community_v1` · `SpaceFPS_Roblox_v1` 쓰기 위해 Creator Dashboard → Game Settings → Security → Enable Studio Access to API Services. 꺼져 있으면 리더보드는 현재 서버 플레이어 기준으로만 표시됩니다. ② **게임패스 5종·개발자 상품 6종 생성** 후 `ShopBM.luau` 의 `gamePassId`/`productId` 0 을 실제 ID 로 교체 (9 R$ 부활 상품 포함). ③ **배지 8종 생성** 후 `Badges.luau` 의 `id = 0` 을 badgeId 로 교체. ④ **Play 테스트**: PLAY 게임 선택 · 매칭 스톱워치 · 슬라이드/슬라이드 점프/착지 감각 · 1인칭↔3인칭 줌(0.5~28) · 조명 전환 · 커뮤니티 룸 보드/입력 · 실기기 터치 버튼 위치 · 화염방사기 무점멸 · 프레임. ⑤ **TextService 필터**는 실서버(Play)에서만 동작합니다 — Studio 로컬 테스트에서 글쓰기 거부가 나면 정상 동작 여부를 실서버로 확인하세요. ⑥ **Publish**.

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
