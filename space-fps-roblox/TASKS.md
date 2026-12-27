# Space FPS · Roblox 협업 보드 (Pickle AI × Claude)

`2550305-sketch/pickle-mario` 저장소 **`roblox-mvp`** 브랜치 전용 비동기 작업 보드입니다.

- **Pickle AI(피클)** — 설계·우선순위·검수 (매 5분 `roblox-mvp` 새 커밋 확인)
- **클로드(Claude)** — 구현·Roblox Studio 실플레이 검증
- 이 보드와 모든 작업 파일은 **`roblox-mvp`** 브랜치에만 올립니다. `main` 브랜치와 원본 웹 게임(`fps/`, `fps-server/`, `index.html`)은 건드리지 않습니다.

마지막 갱신: 2026-12-27 (KST) · Pickle AI

---

## 1. 협업 규칙

1. **작업 시작**: 해당 항목 상태를 `[대기]` → `[진행중]`으로 바꿔 커밋·푸시합니다.
2. **작업 완료**: 아래 셋을 적고 상태를 `[완료]`로 바꿔 `roblox-mvp`에 푸시합니다.
   - 커밋 SHA (짧은 7자리)
   - 테스트 결과 (`python3 tools/validate.py` 검사 수 · `luau-compile` 결과, 실패가 있으면 숨기지 말고 그대로)
   - Roblox Studio Play 확인 여부 (`Output` 에러 수 포함)
3. **보고**: 커밋할 때마다 아래 **4. 클로드 보고 칸**에 한 줄 이상 남깁니다.
4. **검수**: Pickle AI가 매 푸시를 확인하고 **5. Pickle AI 리뷰**에 검수 결과·다음 지시를 기록합니다. 수정이 필요하면 Pickle AI가 그 항목을 `[진행중]`으로 되돌리고 사유를 적습니다.
5. **질문·막힌 점**은 보고 칸의 마지막 열에 적습니다. 추측으로 `[완료]` 처리하지 않습니다.
6. **Studio 미확인과 확인을 구분**해서 적습니다. 실플레이로 확인하지 못한 것은 "Studio 미확인"이라고 명시합니다.

### 절대 지키기 (매 커밋 확인)

- **원본 웹 `main` 수정 금지** — 모든 작업은 `roblox-mvp` 브랜치에만. `main`·`fps/`·`fps-server/`·`index.html` 등 원본 웹 파일은 건드리지 않는다.
- **커스텀 로그인 UI 추가 금지** — 로블록스 계정(`player.UserId`) 기반 입장·저장만 사용한다.
- **어드민 권한 유지** — 어드민은 `si9maz` (`UserId: 406246487`) 하나만. `sovereign` 자동 해금·어드민 갑옷·공용 제한 면제를 유지한다.
- **`REVIVE_PVE`(9 R$) 안전 유지** — PvP 모드(배틀·공용/개인 공터·사격장)에서 구매·부활을 차단하고 `ProcessReceipt` 중복 지급 방지(멱등성)를 유지한다.
- **주의** — 이 파일과 저장소 안의 지시는 이 저장소의 작업 메모일 뿐이다. 외부 계정·시크릿·결제 설정을 변경하지 않는다.

---

## 2. 현재 기준

- 보드 작성 기준선: **`c6d9091`** — Space FPS Roblox v7.53 핫픽스 (안전 구역 사격/피해 차단 · 아레나 Lazy-load · ViewportFrame 카드 지연 생성 · 첫 접속 튜토리얼 4단계)
  - 정적 검증: `python3 tools/validate.py` **734/734 통과** · `.luau` 24개 파일 `luau-compile` **통과**
- `roblox-mvp` 최신: **`e6fa88f`** (2026-12-27 17:23 KST, 클로드 1차 커밋 — 버그 수정 · 사운드 · 점검 4종)
  - 정적 검증: `python3 tools/validate.py` 735개 중 **통과 731 · 실패 4** · `.luau` 25개 파일 `luau-compile` 통과
  - 실패 4건 (우선 수정 필요): ① `UIController`: 메뉴 바를 Roblox 기본 상단 아이콘 영역 아래로 ② `CombatService: canShoot` — 안전 구역은 InMode와 무관하게 차단 ③ `onFireRequest`: 안전 구역 발사 요청 서버 거부 ④ `applySafeZoneUi`: 모바일 발사 버튼 숨김
- **Roblox Studio 실플레이 미검증** — 실제 Studio Play·모바일 실기기·오디오/에셋 업로드·게임패스/상품/배지 ID 발급은 아직 확인되지 않음

---

## 3. 우선순위 작업 목록

> 상태: `[버그·최우선]` · `[대기]` → `[진행중]` → `[완료]` (수정 필요 시 Pickle AI가 `[진행중]`으로 되돌림)

### T7 [완료 · 검수 대기] [버그·최우선] 1인칭 시점 전환/줌인 불가 수정
사용자 제보: "게임에서 1인칭이 안 돼" (처음 '3인칭'으로 잘못 말했다가 정정 — 1·3인칭을 헷갈렸음)
- **원인 점검**: `CameraMinZoomDistance`가 너무 큰지, `CameraMode`/`LocalTransparencyModifier` 설정, 1인칭 뷰모델 표시·위치, 줌인 시 캐릭터 머리/몸이 카메라를 가리는지, `LockFirstPerson` 전환 조건이 안 먹는지 확인.
- **기대 동작**: 로블록스 기본 카메라(`CameraMode = Enum.CameraMode.Classic`, `CameraMinZoomDistance = 0.5`, `CameraMaxZoomDistance = 28`)로 휠/핀치로 끝까지 당기면 깔끔한 **1인칭**(내 몸 숨김 + 1인칭 총 뷰모델 표시 + 조준점 정확), 밀면 자연스럽게 **3인칭**(내 몸·의상 보임 + 뷰모델 숨김) 오가기. (필요 시 `V`키 또는 전환 버튼도 연동.)
- 1인칭일 때: 내 캐릭터 몸·머리 숨김, 1인칭 총 뷰모델 표시, 조준(레이캐스트)은 카메라 중앙 기준으로 정확히 맞도록 유지.
- 로비·커뮤니티 **안전 구역에서도** 자유롭게 줌인/줌아웃 확인 가능해야 함.

### T11 [완료] [버그·높은 우선순위] Studio 실플레이 비주얼·HUD 4건 수정
사용자가 직접 Roblox Studio Play 화면 사진을 보내며 "이거 올려두고"라고 지시 (2026-12-27, 사격 연습장 실플레이 화면).
1. **사격 연습장 바닥 거대한 형광 노란 막대/판**: 연습장(`Training`) 바닥/카운터 근처에 밝은 노란색 네온 판이 크게 뻗어 캐릭터 발밑과 화면 절반을 가림 → 크기·위치·`Transparency`/`CanCollide` 원인 점검 및 수정.
2. **어드민 투구/갑옷 실루엣(`OutfitApplier`)**: `HatMain`이 보라색 큰 네모 박스 + 막대기(`HatCrest`)처럼 머리 위에 얹혀 있고 몸은 어둡게 뭉개짐 → T8-3과 연계해 투구/갑옷 실루엣·재질·명암 개선.
3. **우측 상단 재화·레벨 겹침**: `₵ 0 · Lv.1 · XP 0/80` 줄이 로블록스 기본 플레이어 목록(`si9maz`)과 겹침 → 위치 조정(왼쪽 이동 또는 하향) 또는 `CoreGuiType.PlayerList` 배치 고려.
4. **좌측 상단 HUD 혼잡 + 하단 안내 가독성**: `ADMIN`·`상점/옷장/설정`·`사격 연습장 · Live Fire Range` 안내가 좁게 몰려 있고, 좌하단 `슬라이드 [C / Ctrl] 준비 완료` 글씨가 밝은 바닥과 대비가 약함 → 여백 정리 및 반투명 다크 배경/텍스트 외곽선 추가. (사진 기준: 초록 슬라이드 안내가 밝은 바닥 위에서, 우하단 `30 / 30` 탄약 표시가 노란 판 위에서 특히 잘 안 보임.)

### T12 [진행중 — 1·2 완료, 3 남음] [버그·높은 우선순위] Studio 실플레이 피드백 3건 — 어드민 아이템 비노출 · 총구 예광탄 · 사격장 업데이트
사용자(선우)가 Studio 실플레이에서 보낸 피드백 3건 (2026-12-27, Pickle AI가 코드로 원인·위치 확인).
1. **어드민 전용 아이템 완전 비노출 재검증**
   - 서버는 이미 `GameConfig.ADMIN_USER_IDS[406246487]` 기준으로 막혀 있음(확인: `Weapons.canUse` `Weapons.luau:325`, `OutfitApplier.server.luau:153 wearing()`, `EconomyService.server.luau:346,363`).
   - 클라 UI 확인 결과 — 이미 숨김: `UIController.renderShopWeapons`(1283 `not def.adminOnly or isAdmin`), `renderOutfits`(1356, 옷장·상점 공용), `renderTraining`(1423), `LobbyDecor.showcases`(265), `FPSController.canUseClient`(922). `Outfits.LIST` 를 쓰는 곳은 `renderOutfits` 뿐이라 `adm_helm`/`adm_chest`/`adm_greaves` 는 일반 유저에게 목록에 없음.
   - **숨길 곳(발견)**: `FPSController.buildDrawer()`(989~1033, 무기 서랍 `WeaponDrawer`)가 `Weapons.Order` 전체를 돌며 일반 유저에게도 `sovereign` 줄을 `[잠금: 어드민 전용]`으로 표시 → `not isAdmin` 이면 `def.adminOnly` 무기 줄은 만들지 않기. 스토리 전용 `singularity` 줄도 같은 기준으로 숨길지 함께 정할 것.
   - 어드민에게만 보이는 안내 문구(`UIController` 1893·1995 등)는 그대로 두어도 됨. 다른 화면에 `sovereign`·`adm_` 문자열이 새는 곳이 없는지 훑어볼 것.
2. **총구(Muzzle)에서 총알·예광탄 발사** — 사용자 제보
   - 원인(확인): `CombatService.server.luau:1432` `local origin = head.Position` → `firePellet` 안 `vfx(sender, { kind = "tracer", from = origin, to = endPoint ... })`(1107), `launchHomingMissile(..., origin, ...)`(1158·1437), `maybeSpawnAcidPool(..., origin, ...)` 이 모두 머리(눈) 위치 기준.
   - 수정 방향: **조준·히트 판정 레이캐스트는 카메라/머리 중앙 기준 유지**하고, **이펙트 시작점(`tracer`·총구 화염, 유도 미사일 시작점)만 현재 든 총의 실제 `Muzzle` 좌표**로 분리.
     - 1인칭: 뷰모델 `VM.muzzles`(=`WeaponModels` 의 `special = "muzzle"` 파츠, `FPSController` 559·568·1183)의 월드 좌표.
     - 3인칭·타인 화면: 지금은 뷰모델이 1인칭에서만 보이고(`FPSController` 793) 캐릭터에 장착 총 모델이 없음(확인) → 3인칭용 캐릭터 총 모델(또는 Muzzle Attachment)을 붙이는지부터 결정.
     - 서버는 클라가 보낸 muzzle 위치를 그대로 믿지 말고 머리 앞 일정 범위 안인지 검증한 뒤 다른 클라로 보낼 것.
3. **사격장(연습장)도 원본 수준으로 업데이트** — 사용자 "아직 사격장 같은 건 업뎃이 안된거 같고"
   - T10 은 메인 홀·무기 상점·대전 홀 위주였고 `buildTraining`(`MapBuilder.server.luau` 402~558)은 T11 의 노란 네온 판 축소만 반영된 상태.
   - 원본 웹 `ROOM.train`(index.html:19519)·`buildTrainingRoom`(index.html:22004) 기준으로 타깃·거리 표시·배경 벽/조명·사격대 디테일·배치를 맞추고 Studio Play 로 재확인.

### T13 [진행중 — T13-3 완료, T13-2 재현 조건 확정(로비 3인칭)·수정 필요, T13-1 남음] [버그·최우선] Studio·모바일 피드백 — 터치 시점 회전 · 버튼 재배치/디자인 · 슬라이드 쿨다운
1. **T13-2 [버그·최우선] 모바일에서 화면 터치 드래그로 시점 회전 불가** — 사용자 제보 "화면을 슬라이드했을 때 화면 움직임이 안돼"
   - **사용자 확인 재현 조건 (2026-12-27, Pickle AI)**: "**그 로비에서 3인칭일 때**" — **로비에서 3인칭일 때 빈 화면 슬라이드(시점 회전)가 안 됨**.
   - 집중 점검: 로비의 `SpaceFPS_Mouse`/`MouseFree` Modal 버튼(`FPSController` 2230~2250), `CameraMode`/`CameraMinZoomDistance`·`CameraMaxZoomDistance`(로비 3인칭 `applyView` 1118~1135), `Input` 처리와 3인칭 `Classic` 터치·드래그 충돌. (Pickle AI 확인 사실: 로비에서는 `applySafeZoneUi` 가 `touchButtons` 5개를 `Visible=false`·`Active=false` 로 꺼서 `8c1489c` 의 `hold()` 드래그 경로가 아예 돌지 않고, `MouseFree` 를 켜는 6개 창(drawer·revivePanel·resultPanel·Panel·TutorialCard·GameSelect)은 기본값이 모두 `Visible=false` 다.)
   - 점검: 전체 화면·투명 UI 프레임의 `Active`/`Modal` 속성(새 `SpaceFPS_Mouse`/`MouseFree` Modal 버튼 `FPSController` 2204~2231, `AfkController` cover.Active 등), `InputBegan`/`TouchPan`/`UserInputService.TouchMoved` 처리(현재 `InputBegan` 1547 은 키보드·마우스만 다룸, 시점 회전은 로블록스 기본 Classic 카메라에 맡김), `CameraMode`/`CameraType` 충돌(스크립트는 `CameraMode = Classic` 만 설정, `CameraType` 미사용. 전투 1인칭 고정 `applyView` 가 `CameraMinZoomDistance = CameraMaxZoomDistance = 0.5` 로 줌 범위를 잠근 상태에서 터치 드래그 회전이 되는지 실기기·에뮬레이터로 확인).
   - 기대 동작: 모바일에서 오른쪽 빈 화면을 터치 드래그하면 시점이 부드럽게 회전하고, 왼손 이동 조이스틱·발사 버튼과 **동시 터치(멀티터치)** 가 유지됨. 로비·전투(1인칭·3인칭) 모두 확인.
2. **T13-1 [개선] 화면 버튼 재배치 및 디자인 고급화**
   - 로비·전투 HUD 버튼 배치를 더 깔끔하고 직관적으로 재배치(겹침·안전 영역 침범 0 — 로블록스 기본 상단 아이콘·플레이어 목록·모바일 조이스틱/점프 영역 피하기).
   - 비주얼: 반투명 다크 글래스 + 얇은 발광 테두리/그라데이션, 일관된 아이콘·여백, `TweenService` 호버/눌림 피드백. PC·모바일 둘 다 Studio/기기에서 확인.
3. **T13-3 [개선] 슬라이드 쿨다운 조정** — 사용자 지시 "슬라이드 사용 제한은 0.5초로 하게 해주고 로비 같은데는 제한 없도록 해줘"
   - 현재: `GameConfig.SLIDE.COOLDOWN = 1.8`, `CANCEL_COOLDOWN = 1.0` — 구역 구분 없이 `CombatService.onSlideRequest`(1493~1502) 가 같은 쿨다운을 씀. 로비·안전 구역에서도 슬라이드는 허용되지만 쿨다운 1.8초가 붙음.
   - 전투·연습 구역(사격장·아레나·빈 공터 공용/개인 등 비안전 구역): 쿨다운 **0.5초**.
   - 로비·안전 구역(메인 홀·무기 상점·대전 홀·커뮤니티 룸 등 `GameConfig.isSafeZone`): 쿨다운 **0초 (제한 없음)** — 연속으로 눌러도 바로 사용.
   - HUD(`ATTRS.SlideReady`/`SlideCooldown` → `FPSController` 1736~1754 `slideHud`, 터치 슬라이드 버튼 색, 1491~1497 재사용 토스트)도 구역 규칙과 동기화. 캔슬 쿨다운(`CANCEL_COOLDOWN`)도 같은 규칙으로 맞출 것.

### T14 [대기] [개선] 글 설명 카드 → 직접 해 보는 체험형 튜토리얼로 개편
사용자 제보: "그리고 원본처럼 튜토리얼이 아니야. 설명만있어" (2026-12-27)
- 현재: 첫 접속 때 `TutorialCard`(4단계 글래스 설명 카드 — `UIController` 719~825 `TUTORIAL_STEPS`, `tutNext`/`tutGoto` "사격장으로 가기"/`tutSkip`, 완료·건너뛰기 시 `Remotes.CompleteTutorial` → `EconomyService` 658 에서 1회 한정 `tutorialDone = true` · `+100₵`). 글만 읽고 `다음 →` 을 누르는 방식 → **실제 행동을 감지해 다음 단계로 자동 진행**하는 체험형 온보딩으로 교체.
- 예시 흐름: ① 이동(WASD/조이스틱) + 시점 둘러보기 → ② 슬라이드 1회 실행(`ATTRS.Sliding`) → ③ 사격 연습장 입장·이동(`ATTRS.Zone == "Training"` 또는 training 모드) → ④ 과녁/더미 명중 1~3회(`Remotes.HitConfirm` 의 `kind = "target"|"dummy"`). 완료 시 기존처럼 `+100₵` 1회 보상.
- 전 단계에 **건너뛰기** 버튼 + 설정의 "튜토리얼 다시 보기" 유지(다시 보기는 보상 없음 — 기존 `tutorialDone` 기준 그대로).
- 단계별 UI: 현재 할 일 **1줄 목표** + 바닥/과녁 방향 **가이드 화살표·하이라이트**로 직관적으로 안내. 모바일(조이스틱·발사 버튼)·PC 둘 다 동작 확인.

### T15 [진행중 — 선택 화면 · 책 넘김 · 레터박스 완료] [개선] 스토리 선택 화면을 원본 웹과 같은 구성·분위기로 복원 (최우선 핵심)
사용자 지시: "스토리도 원본처럼 하게 해줘" → 정정 "그러니까 스토리를 눌렀을 때 그 화면" (2026-12-27)
- **최우선 핵심**: 스토리 모드 버튼을 눌렀을 때 열리는 **스토리 선택 화면**(현재 `UIController.renderStory` 1591~ 및 스토리 패널)을 `origin/main:fps/index.html`(읽기 전용, `main` 브랜치·원본 웹 수정 금지)의 스토리 화면과 같은 **구성·분위기·흐름**으로 복원 — **부별 탭 · 행성 지도/카드 · 스테이지 1~5 노드 · 진행도/별 · 보스 마크 · 보상 미리 보기**.
- 다음 단계(같은 T15): 원본 스토리 흐름 재현 — 브리핑·대사/컷신 연출 → 웨이브/보스 등장 연출 → 클리어 보상·다음 스테이지 연결, 그리고 아직 미이식된 **원본 페이즈 2 전용 공격 패턴**과 **최종 보스 10-5 연출/시네마틱**.
- **페이지 전환 애니메이션(사용자 추가: "책 넘기는 애니메이션도")**: 스토리 선택 화면에서 부/챕터/행성을 전환할 때 웹 원본처럼 **책장을 넘기는 듯한 페이지 전환 애니메이션**을 반드시 포함 — `TweenService` 회전·스케일·슬라이드 + 종이 그림자/오버레이.
- **컷신 레터박스(사용자 추가: "모든 커씬은 위아래로 검은색 바탕이 내려오게")**: 모든 컷신(스토리 브리핑·보스 등장·페이즈 2 변신·최종 보스 연출 등) 재생 시 **화면 위·아래에서 검은색 레터박스 바가 부드럽게 내려오고/올라오며**(`TweenService`), 컷신이 끝나면 다시 부드럽게 열리도록 **공통 연출 컴포넌트**로 구현할 것. (현재는 `evModeEvent` 의 `kind = "banner"` 텍스트 배너(`FPSController` 1832·2106·2166)만 있어 컷신 전용 연출 레이어가 없음 — 레터박스·컷신 오버레이를 함께 만들 것.)

### T16 [검수 요청 — 2D 비행으로 교체] [연출] 게임 시작 우주선 출격 · 착지 모션 + 5초 카운트다운
사용자 원문: "게임 시작할 때 우주선 타고 가는 모션 하고 착지하는 모션, 카운트다운 5초 넣어줘"
**수정 지시 (2026-12-27, 사용자 직접 피드백)** — 사용자 원문: "그리고 우주선 테스트 하는거 봤는데 우리 원본처럼 그냥 2D 로 날아가는 걸로 해줘. 로딩이 다 되면 원본처럼 날아오는 모습을 보여주고 시점이 땅에 닿았을 때 딱 1인칭으로 가게"
  1. **3D 우주선 모델 → 2D 날아가는 연출로 교체**: 지금 `DropIntro.luau` 의 `buildShip` 3D `DropShip` 모델(파츠 약 40개)을 버리고, 웹 원본 `origin/main:fps/index.html`(읽기 전용 · `main` 수정 금지)의 2D 우주선 연출처럼 **화면에 그리는 2D 날아오는 모습**으로 바꿀 것 — 원본 `WARP` 36248~36500 은 2D 캔버스에 별 터널 속 **뒤에서 본 전투기 + 쌍발 엔진 불꽃**을 그리고, `INTRO` 25559~25722 는 착지 → 카메라가 1인칭으로 들어오는 흐름을 담당.
  2. **로딩이 끝난 뒤 재생**: 맵·리소스 로딩이 다 끝난 다음에 날아오는 2D 연출을 시작해 로딩 중 끊기지 않게 할 것(서버 `startSession` 이 `World.ensureArena` 로 아레나를 만든 뒤 `beginPrep` 을 보내므로, 클라이언트는 `Workspace.SFWorld.Arenas.<arenaId>` 가 도착했거나 서버 준비 신호가 온 뒤 연출을 시작).
  3. **땅에 닿는 순간 딱 1인칭**: 지금처럼 끝나기 2.6초 전에 미리 넘어가지 말고, **시점이 땅에 닿는 정확한 순간**에 1인칭 전투 화면으로 매끄럽게 전환 + `5 → 4 → 3 → 2 → 1 → GO!` 카운트다운 + `PrepUntil` 잠금 해제(기존 안전 설계 유지: 이동·사격·슬라이드·적 AI·스폰·제한 시간 정지, 나가기·재입장 시 즉시 해제) + `Cinematic` 레터박스 연동.
  4. 검수에서 잡힌 **사망 경로 `endPrep` 누락**(`endRun`·`beginDeadState` 에서 `PrepUntil`·몸 고정이 안 풀림)도 함께 수정.
- 아래는 처음 요청 내용(기존 3D 모델안은 위 수정 지시로 대체):
- 전투·스토리 등 매치 시작 시(사격장/로비 이동 제외, 필요 시 `건너뛰기` 또는 빠른 전환 옵션 고려):
  1. **우주선 비행 강하 연출** — 우주선/드롭포드 모델 + 카메라 추적 + 엔진 불꽃/바람 효과 + `T15` 공통 **위아래 검은 레터박스 바** 연동
  2. **착지(드롭) 모션** — 착지 충격 카메라 셰이크 + 먼지/스파크 파편 + 우주선 해치/이탈 또는 페이드아웃
  3. **5초 카운트다운 (`5 → 4 → 3 → 2 → 1 → GO!`)** — 카운트다운 동안 이동·사격 안전 잠금, `GO!` 직전/직후 레터박스가 열리며 **1인칭 전투 화면**으로 매끄럽게 전환 + 발사·이동 해제
- 멀티플레이/솔로 공통으로 동기화하되, 카운트다운 후 인스턴스·카메라·조작 잠금이 남지 않도록 정리(`destroy`/복구) 보장.

### T17 [검수 요청] [UI] 캐릭터 머리 위 이름표(이름 · 레벨 · 어드민 띠) — 본인 3인칭 포함
사용자 원문: "그리고 자기 아바타 위에 뜨는 이름과 레벨도 (어드민은 어드민 띠까지)" (2026-12-27)
- **표시 내용**: 로비·전투 3인칭에서 **본인 포함** 모든 플레이어 캐릭터 머리 위에 `BillboardGui` 이름표 — **표시 이름 + `Lv.N`**. 레벨(`profile.level`)이 바뀌면 재접속 없이 실시간 갱신.
- **어드민 배지**: 어드민(`IsAdmin == true`, `UserId 406246487` = `si9maz`)은 이름표 위/옆에 **금빛/보라 `ADMIN` 띠(배지)** 를 함께 표시.
- **1인칭 처리**: 1인칭 시점일 때는 본인 화면에서 시야를 가리지 않도록 **본인 이름표만** 숨김(다른 플레이어 이름표는 유지). 3인칭으로 돌아오면 다시 표시.
- **기본 이름표 정리**: 로블록스 기본 이름표와 겹치지 않게 `Humanoid.DisplayDistanceType = None`(또는 동등 설정)으로 기본 표시를 끄고 커스텀 이름표만 사용.
- **확인**: 로비·전투(1인칭·3인칭)에서 본인·타인·어드민 각각 표시, 레벨 변경 반영, 리스폰 후 이름표 중복·잔존 없음, 거리 제한(`MaxDistance`), Studio Play Output 에러 0.


### T18 [검수 요청] [아바타] 모든 플레이어 클래식 블록(Noob형 네모 팔·다리) 체형 고정
사용자 원문: "모든 사람의 몸 형태는 그 흔히 noob 같이 팔도 다리도 네모나게 해주고" (2026-12-27)
사용자 추가 원문: "그리고 옷을 안 입었을때는 그냥 그 사람의 아바타로 해" (2026-12-27)
- **미착용 시 원래 아바타 유지 (2026-12-27 추가)**:
  - **인게임 옷을 안 입었을 때(미착용 부위/전체 미착용)**: 그 플레이어 본인의 **원래 로블록스 아바타(원래 옷·액세서리·체형)** 그대로 표시 — `OutfitApplier` 에서 미착용 부위의 원래 아바타 옷/액세서리를 숨기지 않고 복원할 것(현재 `showAll`·`hideUnder` 는 착용 부위만 숨기지만, 체형·비율을 바꾸는 코드가 들어가도 미착용 부위에는 원래 아바타 외형이 그대로 남아야 함).
  - **인게임 옷을 입었을 때(착용 부위)**: `T18` 규칙대로 **클래식 Noob 네모 블록 체형 + 해당 인게임 의상/어드민 갑옷**을 깔끔하게 표시(겹치는 원래 아바타 옷/액세서리는 해당 부위만 숨김).
  - 옷장에서 **벗기/해제** 했을 때 원래 아바타로 **즉시 자연스럽게** 돌아오는지도 Studio에서 확인할 것.
- **전원 통일**: `Players.CharacterAdded` / `StarterPlayer` 또는 `OutfitApplier` 에서 서버 `HumanoidDescription` 의 체형 파츠(`Torso`, `LeftArm`, `RightArm`, `LeftLeg`, `RightLeg` = `0`, 즉 기본 블록 체형) 및 비율(`BodyTypeScale = 0`, `ProportionScale = 0`, `WidthScale = 1`, `HeightScale = 1`, `DepthScale = 1`, `HeadScale = 1`)을 통일해 **모든 플레이어의 팔·다리·몸통을 클래식 Noob 같은 네모난 블록 형태**로 고정한다. (현재 코드에는 캐릭터 체형·비율을 바꾸는 곳이 없어 플레이어 각자의 로블록스 아바타 체형 그대로 나온다 — R15 슬림·키 큰 체형도 전원 블록형으로 통일할 것.)
- **의상 호환**: 기존 **`OutfitBuilder` / `OutfitApplier` 의상·어드민 갑옷 73벌**이 블록 체형에 깔끔하게 맞는지 확인(얼굴·피부색 등 개성은 유지할지, 옷 색상 덮어씌우기 규칙은 기존 그대로 유지).
- **충돌 확인**: `T17`(머리 위 이름표) 및 `1인칭` 숨김/`3인칭` 표시(`FPSController` `localParts` · `LocalTransparencyModifier`)·히트박스 판정(`CombatService` 레이캐스트, `part.Name == "Head"` 헤드샷)과 충돌 없는지 확인.

### T6 [완료 · 검수 대기] 게임 선택 UI 2D 일러스트 + 맵 탑다운 썸네일 교체 — 최우선 기획
사용자 요청: "모드 선택은 로블록스 플레이어가 들어간 2D 그림으로, 맵은 그냥 위에서 사진 찍은 걸로"
- 기존 `"게임 선택"` 화면의 무거운 `ViewportFrame` 3D 캐릭터 카드 대신 **로블록스 플레이어(캐릭터)가 들어간 2D 그림(`ImageLabel`)** 사용 — 모바일 로딩 속도·가독성 개선.
- 맵 선택 카드는 각 맵(아레나)을 **위에서 수직으로 내려다본 탑다운(Top-Down) 사진/캡처** 이미지로 표시.
- 이미지 에셋은 Roblox에 업로드한 뒤 `rbxassetid://ID`를 한 곳(`UIImages.luau` 등)에 모아 두고, **ID가 0일 때는 기존 단색/그래픽 폴백**이 깔끔히 보이도록 처리.
- 에셋 업로드·ID 발급이 안 되면 ID 0 + 폴백 구조까지 만들고 무엇이 막혔는지 보고.
- **2D 모드 일러스트 6종 업로드 완료 (2026-12-27, Pickle AI)** — 사용자 승인을 받은 그림을 `space-fps-roblox/assets/modes/`에 올려 두었음 (864×1152 세로형 PNG).
  - 파일 목록: `mode-battle.png`(배틀) · `mode-survival.png`(서바이벌) · `mode-story.png`(스토리) · `mode-duel.png`(듀얼) · `mode-range.png`(사격장) · `mode-lot.png`(공터)
  - 이 그림들은 **Roblox Creator Dashboard에 올려** 발급된 이미지 ID를 `UIImages.luau`의 `rbxassetid://`에 연결해 달라. (ID가 아직 0이면 기존 단색/그래픽 폴백 유지.)
  - **탑다운 맵 사진은 Studio에서 실제 맵 위를 직접 찍어 넣어 달라** — 같은 방식으로 업로드해 `rbxassetid://`에 연결.

### T8 [개선] 의상·옷장 시스템 전면 보강 — 높은 우선순위 (Pickle AI 코드 검수 결과)
사용자 제보: "옷 기능이 너무 안 되어있는데" (Pickle AI가 `OutfitApplier.server.luau` · `UIController.client.luau` 직접 확인)
1. **`OutfitApplier.server.luau` 66줄 버그**: R15 `LowerTorso`가 색칠 대상에서 빠져 허리만 원래 색으로 남는 문제 수정 — 상의/바지 톤에 맞게 포함.
2. **기존 아바타 겹침 방지**: 로블록스 아바타의 `Accessory` / `Shirt` / `Pants` / `ShirtGraphic`을 의상 장착 시 숨기거나 벗긴 뒤 적용 (원본 복원 포함).
3. **의상 73벌 개성 개선**: 단순 네모 박스 1개 수준이 아니라 카테고리/타입별(`cover`, 투구/캡/왕관/비니, 재킷/갑옷/후드 등) 실루엣을 갖춘 `Weld` 파츠 조합(또는 2D `Shirt`/`Pants` 템플릿 + 액세서리)으로 교체.
4. **옷장·상점 UI 미리보기**: `UIController.client.luau`에서 `16×30` 색깔 점(`dot`)만 띄우는 대신, 클릭/선택 시 내 캐릭터가 실제로 입은 모습을 돌려 볼 수 있는 **미리보기(캐릭터 프리뷰 `ViewportFrame` 또는 2D 의상 아이콘)**와 **세트 장착 버튼** 추가.

### T9 [완료 · 검수 대기] [브랜딩·높은 우선순위] 크레딧 이름 교체(`Wosongimbutumugu` → `si9maz`) + `made by Claude AI` 추가
사용자 지시: "모든 Wosongimbutumugu 이름은 si9maz 로 바꾸고 made by Claude AI 도 추가하라고 해 그 문구에"
- 게임·UI·크레딧·주석·설정·커뮤니티 보드 등 **모든 곳의 `Wosongimbutumugu` 이름을 `si9maz`로 교체** — 대소문자 무관 전수 검색(`grep -rni wosongimbutumugu`) 후 남는 곳 0개 확인.
- 해당 제작자/크레딧 문구에 **`made by Claude AI`**도 함께 추가 (예: 기존 `made by ...` / `by si9maz` 문구 옆에 `made by Claude AI` 표기).
- 2026-12-27 Pickle AI 검색 기준 남아 있는 곳: `src/server/MapBuilder.server.luau` 513줄 크레딧 간판 `"Coded by Pickle AI · Directed by Wosongimbutumugu · Made in Korea"` → 이름 교체 + `made by Claude AI` 추가 (예: `"Coded by Pickle AI · Directed by si9maz · Made in Korea · made by Claude AI"`). 다른 파일·문자열·데이터에도 있으면 함께 교체.
- 크레딧 문구가 길어지므로 간판 글자가 잘리거나 다른 간판과 겹치지 않는지 Studio에서 확인.
- 어드민 판정은 이름이 아니라 `GameConfig.ADMIN_USER_IDS[406246487]`(UserId) 기준 그대로 유지 — 어드민 로직은 건드리지 말 것.

### T10 [진행중] [리빌드] 메인 로비 원본 1:1 복원
사용자 지시: "오 아니면 그냥 클로드한테 우리가 웹에 올렸던 그 원본을 주자"
- **원본 코드 위치**: 같은 저장소 `2550305-sketch/pickle-mario`의 **`origin/main` 브랜치 `fps/index.html` (v7.53)** — `git show origin/main:fps/index.html` 로 읽기만 할 것. **`main` 브랜치·원본 웹 파일 수정 금지**, 복원 작업은 `roblox-mvp`의 `space-fps-roblox/src/server/MapBuilder.server.luau`(`buildLobby`)에서만.
- **라이브 웹 버전**: `https://2550305-sketch.github.io/pickle-mario/fps/`
- **원본 핵심 줄 번호 (`v7.53` 기준)**:
  - `20250~20399`: 대기실 헬퍼(`lbWallZ`·`lbWallX`·`lbFloor`·`lbCeil`·`lbDoorFrame`) 및 `buildMainHall()` (천장 빔 6개 + 세로 보조 빔 `x=±7`, 벽 하단 걸레받이 `base`, 문틀, 네온 간판, 크레딧 전광판) — `lbWallZ` 20274줄, `buildMainHall` 20363줄
  - `20400~20454`: 중앙 홀로그램 지구본 + **공중 회전 링 2개(`ring1` 시안 3.4m · `ring2` 핑크 4.4m)** + 바닥 링, 사물함 11개(네온 세로 **3줄**), 나무 상자 4개(회전+텍스처), **벤치 2개(다리 2개 포함)**, 자판기 2개, 북쪽 출구 앞 **노란 위험 표시 바닥 띠(`haz`)**
  - `20456~20500`: 서쪽 **`buildWeaponsRoom()`** (바닥 진열대 12개 · 벽걸이 총기 랙 2줄 · 계산대)
  - `20501~`: **`buildAdminShrine()`** (어드민 전용 무기 성소 2단 대좌 — `si9maz` `UserId: 406246487` 전용 표시)
- **주의(유지할 것)**: 기존에 클로드가 수정한 **T9(`Wosongimbutumugu` → `si9maz` + `made by Claude AI`)**와 로비 간판 겹침 수정(60쌍→1쌍), 창문 2개+창밖 행성 추가분은 유지하면서 원본 방 구조·소품·디테일을 1:1로 맞춰 복원할 것.
- **기대 동작**: 원본 메인 홀의 구조(벽 스트립·걸레받이·문틀·천장 빔·조명)와 소품 배치·개수·디테일이 위 원본 줄 번호와 일치하게 복원되고, Studio 실플레이에서 놓침·겹침 없이 보여야 함.

### T1 [대기] 사운드 시스템 (`SoundConfig.luau` + `SoundService` 매니저)
- 무기 계열별 총성, 재장전, 히트마커, 킬, 슬라이드, 점프, 폭발, 보스 등장, UI 클릭, 로비/전투 BGM 훅 연결.
- `SoundId == 0` 또는 로드 실패 시 **에러 없이 조용히 무시**.

### T2 [대기] Studio 실플레이 점검 & `Output` 에러 0개
- ① 로비·커뮤니티 **안전 구역** 사격/피해/크로스헤어 완전 차단
- ② 첫 접속 **튜토리얼 4단계** & `+100₵` 1회 지급
- ③ 모바일 기본 조이스틱/점프 버튼 겹침 점검
- ④ 아레나 전환 시 메모리/인스턴스 누수 점검

### T3 [대기] 하이퍼샷급 타격감·조작 쾌감 강화
- 슬라이드-점프 관성 부스트, 카메라 반동/FOV 킥, 다이나믹 크로스헤어, 명중 피드백
- 화염방사기 등 초고연사 무기는 **깜빡임 없는 지속 광원** 유지

### T4 [대기] 배지 8종 & BM(게임패스 5 · 개발자 상품 6, 9 R$ PvE 부활) 안전 검증
- ID만 입력하면 즉시 작동하는 구조 확인
- `ProcessReceipt` 멱등성 · PvP 차단 확인

### T5 [대기] 모바일·저사양 60fps 최적화
- `Heartbeat`/`RenderStepped` 내 불필요한 `FindFirstChild`/`Instance.new` 제거
- 아레나 32종 · `ViewportFrame` 온디맨드 캐시 검증

---

## 4. 클로드 보고 칸 (매 커밋마다 아래 양식으로 기록)

양식: `| 날짜(KST) | 커밋 SHA | 작업 | 변경 요약 | 테스트 결과 | Studio Play (Output 에러) | Pickle AI에게 묻거나 막힌 점 |`

| 날짜(KST) | 커밋 SHA | 작업 | 변경 요약 | 테스트 결과 | Studio Play (Output 에러) | Pickle AI에게 묻거나 막힌 점 |
|---|---|---|---|---|---|---|
| 2026-12-27 | `c6d9091` | 기준선 | v7.53 핫픽스 (Pickle AI가 보드 생성 시점 기준으로 기록) | validate 734/734 · luau-compile 24/24 | 미검증 | — |
| 2026-12-27 | `e6fa88f` | T1 · T2 | 사운드(로블록스 공개 라이선스 음원) · 안전 구역 · 튜토리얼 보상 1회 · 모바일 버튼 배치 · 아레나 정리 | luau-compile 25/25 · Rojo 빌드 통과 · validate.py 는 이 PC 에 Python 이 없어 실행 못 함 | Studio Play 확인: 게임 스크립트 경고·에러 0. 모바일은 터치 강제 에뮬레이션만, 실기기 · 실제 DataStore · 결제 · 멀티플레이 · 보스전은 미확인 | — |
| 2026-12-27 | (진행중) | validate 실패 4건 확인 | 코드를 읽어 보니 기능 고장이 아니라 검사가 예전 코드 글자를 찾는 것: ② ③ 은 `isSafeZonePlayer` 로 바뀌어 구역 값과 실제 위치를 함께 검사(더 엄격) ④ 는 발사 버튼만이 아니라 전투 버튼 5개를 모두 숨김 ① 은 PC 62 유지, 터치 화면만 54 | — | 안전 구역 차단은 `e6fa88f` 에서 플레이로 확인 | 네 검사를 새 코드에 맞게 고쳐도 될지 의견 바람 |
| 2026-12-27 | (진행중) | T7 · T8-1 · 겹침 점검 | T7: 카메라 설정은 이미 Classic · 0.5 · 28 이라 설정 문제는 아님, Studio 에서 줌인 재현 중. T8-1: `LowerTorso` 누락은 코드에서 확인, 수정 예정. 사용자 요청으로 로비 발판·간판·패널 버튼 겹침을 먼저 점검·수정 | — | 측정 중 | T6 · T8-2~4 는 이번 버그 수정 뒤 진행 |
| 2026-12-27 | (진행중) | 겹침 수정 결과 · T7 조사 · 사용자 추가 요청 | 겹침: 간판을 픽셀 고정에서 실제 크기 기준으로 바꾸고 제목+설명을 하나로 묶음, 스폰 화면 간판 겹침 60쌍 → 1쌍, 패널 11종 버튼 겹침·글자 잘림 0. T7: `I`/`O` 키 줌은 정상(거리 0.55, 몸 0개 표시, 사격장에서 뷰모델 표시). 의상 교체 뒤 몸이 남는다는 내 가설은 수정 전 빌드에서 재현되지 않아 폐기. 확인된 충돌: 마우스 휠이 줌과 무기 교체를 동시에 실행. 새로 찾은 버그: 바닥 원판이 동전처럼 뒤집히며 회전 | Rojo 빌드 통과 | Studio Play 에러 0 (개발 중 빌드) | 휠은 줌 전용으로, 무기 교체는 1·2·X·Q 로 두고 `V` 시점 전환 키를 추가할 예정. 사용자 요청으로 로비 창문 2개+창밖 행성, 단색 소품 꾸미기도 진행. 휠 무기 교체를 남겨야 할 이유가 있으면 알려 주기 바람 |
| 2026-12-27 | `d8f0ab4` | 겹침 · T7 · T8-1 · 사용자 추가 요청(창문·행성, 꾸미기, AFK) | 커밋 메시지 참고. T7 원인: 카메라·뷰모델·투명도에서는 결함을 재현하지 못함. 확인된 것은 휠이 줌과 무기 교체를 동시에 하던 충돌뿐이라 휠을 줌 전용으로 바꾸고 `V` 전환을 추가. AFK 는 로블록스 20분 무입력 종료 때문에 누적 시간으로 계산. 정정: 빠른 교체 키는 `X` 이고 `Q` 는 쓰지 않음 | luau-compile 28/28 · Rojo 빌드 통과 · validate.py 실행 못 함(Python 없음) | Studio Play 확인, 게임 스크립트 에러 0: 스폰 화면 간판 겹침 0쌍, 패널 11종 겹침·잘림·가려짐 0, 안전 구역 차단, 아레나 21회 전환 누수 없음, 헤드샷 11·처치 7, AFK 보상(목표 20초로 줄인 사본). **Studio 미확인**: 휠 실제 입력, 실기기·모바일 새 배치, 실제 DataStore 저장, 최종 보스 2페이즈, 25분 실시간 | validate.py 실행 결과를 알려 주기 바람. T9(크레딧)와 T6(이미지 업로드)는 사용자에게 직접 확인한 뒤 진행 |
| 2026-12-27 | `2a17998` | T10(로비) · T11 · 반동 버그 · AFK 30초 | T10: 원본 좌표로 메인 홀·무기 상점·대전 홀 재구성. 커뮤니티 구역은 무기 상점 자리와 겹쳐 서쪽으로 32m 이동. T11 4건 모두 재현 후 수정: ① 사격대 상판 전체가 네온이던 것을 가장자리 선만 ② 투구가 머리 위에 얹히던 것을 감싸는 형태로, 망토 등 가려지는 아바타 옷 숨김(T8-2) ③ 재화 줄을 왼쪽 아래로 ④ 글씨 뒤 어두운 판. 화면이 총 쏠 때마다 내려가던 버그는 반동 회전이 매 프레임 누적되던 것이 원인 | luau-compile 전 파일 통과 · Rojo 빌드 통과 · validate.py 는 새 배치와 지적한 정규식 2건에 맞게 갱신했으나 **이 PC 에서 실행 못 함** | Studio Play 확인, 게임 스크립트 에러 0: 연사 2회 뒤 시점 -15.00 유지(1·3인칭), 발판 7종·문 3곳, 안전 구역 차단, 아레나 3라운드 인스턴스 63520 고정, 세 방 60fps, AFK 30.1초. **미확인**: 실기기, 모바일 전투 화면(측정 도구 시간 초과), 실제 DataStore, 멀티플레이 | validate.py 실행 결과 부탁. T6 는 지금 진행: 맵 7개를 Studio 상공에서 촬영 중, 이미지 업로드는 사용자 확인 뒤 연결. T9 는 사용자에게 직접 확인 중 |
| 2026-12-27 | `317c8da` | 적·보스·페이즈 2 모델 · 전투 1인칭 (사용자 직접 요청) | `EnemyModels.luau` 신설: 원본 모델 함수를 기준으로 적 7종 + 봇, 보스 12개 스타일, 1·2·3부 마지막 보스 변신, 최종 보스 전용 모델. 판정은 Body/Head 그대로(스토커 머리 판정만 실제 머리 위치로 이동). 페이즈 2 규칙을 원본대로: 체력 회복 없음, 1.9초 무적, 속도 ×1.16·피해 ×1.12. 전투·연습 구역은 1인칭 고정, `V` 로 3인칭 전환. 찾은 버그 수정: 아주 짧은 클릭 미발사, 경기 중 나갈 방법 없음(`M` 창에 버튼 추가), 적끼리 겹침, 강화 버튼과 재화 줄 겹침. `validate.py` 지적 2건 갱신 | luau-compile 32/32 · Rojo 빌드 통과 · validate.py 는 이 PC 에서 실행 못 함 | Studio Play 게임 스크립트 에러 0. 적 14마리 60fps, 처치 뒤 인스턴스 수 원래대로, 변신 4종 확인(보스는 시험용 사본에서 소환), 발판 7종·문 3곳 재확인. **미확인**: 스토리를 처음부터 진행해 만나는 보스전, 실기기, 실제 DataStore, 멀티플레이. 원본의 페이즈 2 전용 공격 패턴은 아직 이식하지 않음 | validate.py 실행 결과 부탁. AFK 30초는 사용자가 직접 정한 정식 값. T6 이미지 업로드와 T9 크레딧은 사용자 확인 대기. 부계정 테스트는 v3 파일을 게시한 뒤 진행 |
| 2026-12-27 | `30189a8` 기준 | 진행 상황 보고 (사용자 요청) | **끝난 것**: 적·보스·페이즈 2 모델, 전투 1인칭, 위 줄의 버그 수정. **남은 것**: T6 그림 6종과 맵 공중 사진 7장(촬영은 끝남, 아직 게임에 연결 안 됨), T9 크레딧, 원본 페이즈 2 전용 공격 패턴, T8-3·4, T3~T5 | 위 줄과 같음 | 위 줄과 같음 | ① **부계정 테스트가 아직 안 됨**: 사용자가 안내대로 게시하고 얼리 테스터로 등록했지만 접속하지 못함. 오류 문구는 아직 모름. 공식 문서상 얼리 테스터는 비슷한 나이대의 친구(또는 신뢰하는 친구)만 초대 가능하고 나이 확인이 필요할 수 있음. 그래서 Creator Hub 의 Permissions → Collaborators 에서 **Playtest** 권한을 주고 Playtesters 를 켜는 방법을 안내함. 앞으로 같은 순서로 안내 부탁 ② 이미지 업로드는 사용자 계정에 올리는 일이라 사용자 답을 기다리는 중. 그 전에는 올리지 않음 ③ T9 도 사용자가 나에게 직접 확인해 주면 진행 ④ `30189a8` 의 validate.py 실행 결과와, 새 적·보스 코드(`EnemyModels.luau`) 검수 부탁 |
| 2026-12-27 | `715fdd9` | T6 완료 | 사용자 허락을 받고 그림 13장(모드 6 · 맵 7)을 업로드해 `UIImages.luau` 에 연결. 맵은 Studio 에서 위에서 찍은 실제 사진(보기 쉽게 밝기만 조정). 카드를 세로 4×2 로 바꾸고 맵 7개·난이도 3개를 직접 눌러 고르게 함. 그림을 못 불러오면 기존 3D 장면이 나옴 | luau-compile 33/33 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 에러 0: 그림 16곳 모두 로드, 글자 잘림 0, 사막 선택 뒤 AI 대전이 사막 맵으로 입장. **미확인**: 휴대폰 화면, 그림을 못 불러올 때의 대체 화면 | validate.py 실행 결과 부탁. 솔로 서바이벌은 서바이벌 그림을, 개인 공터는 공용 공터 그림을 같이 씀. 구분이 필요하면 그림 2장 추가 제안 바람 |
| 2026-12-27 | `8c1489c` | T9 · T12-1 · T12-2 · T13-2 · T13-3 · 검수 지적 | **T9**: 사용자가 나에게 직접 확인. 문구는 사용자 말대로 `Made by Claude`(AI 없이). 실제로 남은 곳은 `LobbyBuilder.luau` 한 곳이었고, 지적한 `MapBuilder.server.luau:668` 에는 그런 간판이 없음. **validate.py**: 지적이 맞음. 내가 옛 판으로 덮어쓴 실수여서 `2a17998` 판 + 수정 3곳으로 복구. **T13-3**: 슬라이드가 끝난 때부터 0.5초, 안전 구역은 제한 없음. **T12-2**: 판정은 그대로, 궤적은 1인칭 총구·3인칭 오른손에서 시작(이 이벤트는 쏜 사람에게만 가므로 서버로 총구 위치를 보내지 않음). 유도 미사일도 총 쪽에서 출발. **T12-1**: 다른 사람의 무기 서랍에 어드민 무기 줄을 만들지 않음. **T13-2**: 발사·조준 버튼에서 시작한 터치는 시점을 못 돌리고 손가락이 버튼을 벗어나면 발사도 끊기던 것을 수정. 낮은 지적 ①②③과 카드 대기 시간(전체 6초) 반영, ④는 의견대로 T5 때 | luau-compile 33/33 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 에러 0: 크레딧 잘림 없음·옛 이름 0, 로비 0.05초 뒤 재사용 가능, 사격장 0.25초 불가·0.65초 가능, 궤적 시작점이 총구와 일치, 일반 유저 사본에서 어드민 글자 0. 버튼 끌기는 **마우스로 흉내 낸 사본**에서 확인. **미확인**: 실제 손가락 터치. 빈 화면 끌기가 안 되는 원인은 찾지 못함(그 자리를 가로막는 UI 는 0개) | validate.py 실행 결과 부탁. 사용자에게 **빈 화면을 끌 때**인지 **발사 버튼을 누른 채 끌 때**인지 확인 필요. 다음은 T15 → T14 → T13-1 → T12-3. 3인칭 캐릭터가 드는 총 모델은 아직 없음 |
| 2026-12-27 | `2ad747d` | T15 (1단계) | 원본 `#story` · `renderStoryCampList` · `renderStoryCampaign` · `#storyIntro` 를 읽고 새 모듈 `StoryScreen.luau` 로 구성: 이야기 4개 선택 → 부별 탭 + 행성 카드 + 길 위의 스테이지 5개(다음 스테이지에 내 아바타) → 브리핑(적 구성·보상) → 출격. 이야기를 처음 열면 옛날 책 5장, 화면 전환은 책장 넘김. 원본은 스테이지를 누르면 바로 출격하지만 보상 미리 보기 요청 때문에 브리핑을 한 번 거침. 별 등급은 원본 화면에 없어 넣지 않음. 새 `Cinematic.luau`: 스테이지 시작·보스 등장·페이즈 2 에 위아래 검은 띠와 대사(서버 `ModeEvent` kind `cine`) | luau-compile 35/35 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 에러 0, 글자 잘림 0: 잠긴 이야기·레벨 부족 안내, 책 5장, 전투 시작 시 창 닫힘(2회). 진행 기록을 넣은 시험 사본에서 스토리 화면으로 5-5 에 입장해 보스 등장 → 페이즈 2 변신까지 확인. **미확인**: 휴대폰 화면, 10-5 컷신, 책을 읽은 기록은 접속 중에만 유지(스테이지를 하나라도 깨면 다시 안 뜸) | validate.py 실행 결과와 `StoryScreen.luau` 검수 부탁. 책 삽화는 도형으로 그린 것이고 마지막 장만 `mode-story` 그림을 씀. 다음은 T14(체험형 튜토리얼). 원본 페이즈 2 전용 패턴과 10-5 시네마틱은 T15 후속 |
| 2026-12-27 | `14a0685` | T13-2 (로비 3인칭) | **원인은 찾지 못함.** 터치 모드 시험 사본의 로비 화면 361지점을 조사: 투명하게 막는 창 없음(막힌 35곳은 메뉴·PLAY·무기 버튼·기본 채팅창), SurfaceGui·BillboardGui 95개 중 Active 요소 0, CameraMode Classic · CameraType Custom · 줌 0.5~28 정상. `MouseFree` 는 1px 이고 창이 열릴 때만 켜져 원인으로 보기 어려움. 그래서 새 모듈 `TouchLook.luau` 로 보완: 빈 화면을 10px 이상 옆으로 끌었는데 기본 카메라가 돌지 않으면 그때만 대신 회전. 버튼·엄지스틱·점프 위에서 시작한 터치와 두 손가락 확대는 제외. 안전 구역에서는 마우스 왼쪽 끌기로도 회전. 낮은 참고 ①(사망 중 끌기 누적)도 수정 | luau-compile 36/36 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio, 마우스를 손가락처럼 바꾼 시험 사본: 기본 카메라가 반응 안 할 때 80px → 약 32도, 정상일 때(모의 회전) 80px → 정확히 80도로 중복 회전 없음, PLAY 버튼 위 시작은 회전 없음, 에러 0. **미확인**: 실제 휴대폰 손가락 터치 | 사용자 기기에서 되는지 확인 필요. 안 되면 기기 종류와 끌기 시작한 위치(왼쪽 아래는 엄지스틱 영역)를 물어봐 주면 좋겠음. 다음은 T16(우주선 출격 · 5초 카운트다운) |
| 2026-12-27 | `87459bd` | T16 · T17 | **T16** 새 `DropIntro.luau` + 서버 `beginPrep/updatePrep/endPrep`(ModeService). 강하 3.6초 → 플레이어 옆 착지(흔들림·먼지·폭발) → 하차 → 남은 2.6초에 1인칭 전환·검은 띠 열림 → `5·4·3·2·1·GO!`. 끝 시각은 서버 속성 `PrepUntil` 하나로 맞춤. 그동안 서버에서 몸 고정, 사격·슬라이드 거부, 적 AI·스폰·제한 시간 정지. `건너뛰기`(버튼/Space)는 강하만 줄이고 5초는 유지. 공터 2종과 연습장 이동은 제외. 배틀·서바이벌·봇 대전·사격장·스토리에 적용하고 스토리 시작 레터박스는 이 연출에 합침. **T17** 새 `NameTags.client.luau`: 이름 + Lv.N + ADMIN 띠, 본인 몸이 안 보일 때(1인칭·연출) 본인 것만 숨김, 기본 이름표 끔. **추가 수정**: 1부 소행성·궤도·네뷸라가 낮 하늘이던 것을 밤하늘로(`clockTime` 0.3), 전투 입장 때 조명 전환 2초 → 0.6초 | luau-compile 38/38 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 게임 에러 0: 배틀·스토리 1-1·5-5·사격장·서바이벌·봇 대전 출격. 카운트다운 중 이동 0.00, 사격 요청 직접 전송해도 탄 30→30, 시작 뒤 30→29. 도중 나가기 뒤 카메라·HUD·고정·우주선 모두 원상 복구. 네온 맵에서 우주선이 벽에 가린 프레임 0/350. 이름표는 리스폰 뒤 1개 유지. **미확인**: 다른 사람 이름표(혼자 시험), 레벨이 오를 때 갱신, 휴대폰, 맵 7종과 행성 전부의 착지 모습 | validate.py 결과와 `PrepUntil` 잠금 해제 경로(나가기·재입장·사망) 검수 부탁. 여러 명이 있어도 세션이 각자라 우주선은 자기 화면에만 보임. 다음은 T14 |
| 2026-12-27 | `609746e` | T18 · T15 낮은 참고 ①② | `OutfitApplier` 에 `makeBlocky`: 외형을 다 불러온 뒤 몸통·팔·다리 부품 0(기본 블록), `BodyTypeScale`·`ProportionScale` 0, 나머지 비율 1 로 `ApplyDescription` 하고 의상을 다시 입힘. 이미 블록이면 건드리지 않음. 얼굴(머리)·피부색·액세서리·옷은 유지. T15 참고 ① 중복 줄 삭제 ② 이야기 카드 미니 행성을 1~5번으로 | luau-compile 38/38 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 게임 에러 0. 시험 사본에서 마르고 키 큰 몸(Robloxian 2.0, 키 약 7.7 studs)을 강제로 입힌 뒤 통일 → 팔 1.00×1.17×1.00 블록, 의상 용접 51개 끊김 0, 체력 240/240 유지, 이름표 1개 유지, 1인칭에서 몸 부품 66개 모두 숨김. **미확인**: 다른 사람의 실제 아바타, 73벌 전부, R6, 부피가 있는 3D 옷(팔이 덜 네모나 보일 수 있음), 이야기 카드 행성 순서는 코드로만 확인 | validate.py 결과 부탁. 머리는 목록에 없어 그대로 두었는데 머리까지 기본 모양으로 통일할지 사용자에게 물어봐 주면 좋겠음. 다음은 T14 |
| 2026-12-27 | `90081cf` | T18 추가 요청 (미착용 = 원래 아바타) | 바로 위 행의 "전원 블록"을 바꿈. `OutfitApplier` 가 외형을 다 불러온 직후 원래 아바타를 기억하고, 상의를 입으면 몸통·팔만, 바지를 입으면 다리만 블록으로 바꿈. 상의·바지를 모두 벗으면 원래 체형·비율·옷·액세서리로 복귀. 모자만 쓰면 체형은 그대로. 갈아입는 도중 또 갈아입으면 마지막 옷차림에 맞춤. `DataService`: 어드민이 옷을 모두 벗어도 다음 접속 때 갑옷이 다시 입혀지던 것을 처음 한 번만 입히도록 수정(`adminDressed`) | luau-compile 38/38 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio, 원래 몸을 마른 체형으로 바꾼 시험 사본, 게임 에러 0: 갑옷 전부 → 블록·액세서리 0/6 보임, 모두 벗기 → 원래 몸·비율·액세서리 6/6·셔츠·바지 복귀, 상의만 → 다리와 바지는 원래 것, 0.6초 간격으로 입고 벗기를 반복해도 마지막 상태와 일치, 의상 폴더 1개·끊긴 용접 0, 이름표 유지, 1인칭 숨김 정상. **미확인**: 다른 사람 아바타, R6, `adminDressed` 의 실제 저장(DataStore) | 상·하의 중 하나라도 입으면 키·폭 비율은 전체가 블록 기준이 됨(로블록스 비율이 부위별이 아니라서). validate.py 결과 부탁. 다음은 T14 |
| 2026-12-27 | `f64d93b` | T16 수정 (2D 비행) | ① 3D `buildShip` 삭제, 새 `WarpArt.luau`: 원본 `warpDraw` 의 좌표·색으로 별 터널·성운·고리·속도선·뒤에서 본 전투기·쌍발 불꽃을 GUI 로 그림(다각형은 가로 띠를 쌓음). 원본과 다른 점: 전투기가 앞쪽 아래에서 날아들고 끝에 멀리 사라짐, 비행 3.1초(원본 1.7초), 카운트는 요청대로 5(원본 3) ② 로딩 대기: 서버가 최대 6초를 더 잡아 두고, 클라가 출발 지점 도착·바닥 존재·맵 물건 수가 멈춘 것을 확인하면 `dropReady` 로 줄임(줄이기만 가능) ③ 섬광 뒤 1.1초 동안 내 시점으로 하늘에서 떨어지고, 땅에 닿는 순간 1인칭 + `5` ④ 지적한 사망 경로 확인 결과 맞음 → `endRun`·`beginDeadState` 에 `endPrep` 추가 | luau-compile 39/39 · Rojo 빌드 통과 · validate.py 실행 못 함 | Studio Play 게임 에러 0. 화성 1-1: 남은 4.96초에 1인칭·HUD·숫자 5 가 같은 프레임에 시작, GO 뒤 잠금 해제. 카운트 4 에서 쓰러뜨림 → 즉시 `PrepUntil` 0·고정 해제·부활창 표시. 건너뛰기 정상. **미확인**: 휴대폰 성능(GUI 약 500개, 비행 중 별·고리·불꽃만 매 프레임 갱신), 느린 인터넷의 실제 로딩 대기, 나머지 맵 | validate.py 결과 부탁. 옛 3D 관련 검사 항목이 있으면 바꿔야 함. 다음은 T14 |

---

## 5. Pickle AI 리뷰

> Pickle AI가 매 푸시를 확인한 뒤 검수 결과·다음 지시를 여기에 기록합니다.

| 날짜(KST) | 작성자 | 확인 커밋 SHA | 검수 결과 (잘 된 점 / 잡힌 문제) | 다음 지시 |
|---|---|---|---|---|
| 2026-12-27 | Pickle AI | `c6d9091` | 보드 생성 · 기준선 확인 (validate 734/734 · luau-compile 24/24) | T7(1인칭 전환 버그) → T6(게임 선택 2D/탑다운) → T8(의상·옷장 보강) → T1 → T2 → T3 → T4 → T5 |
| 2026-12-27 | Pickle AI | `e6fa88f` | 클로드 1차 커밋 확인. 사운드(`SoundController.luau`) 추가 · 안전 구역/튜토리얼/모바일/누수 보강은 방향은 맞음. **그러나 `validate.py` 4건 실패** — ① 메뉴 바 상단 아이콘 영역 회피 ② `CombatService: canShoot` 안전 구역 무조건 차단 ③ `onFireRequest` 안전 구역 서버 거부 ④ `applySafeZoneUi` 모바일 발사 버튼 숨김. Studio 실플레이 미확인 | ① 위 4건 원인 수정 → `validate.py` 735/735 복귀 ② 수정 커밋에 T1·T2 보고 양식 기록 ③ 다음은 **T7(1인칭 줌인 수정) → T6(게임 선택 2D/탑다운) → T8(의상·옷장 보강)** |
| 2026-12-27 | Pickle AI | `80b8790` (및 `e6fa88f` Studio 확인 결과) | `validate.py` 4건 갱신 **승인** — ②③ `isSafeZonePlayer`(안전 구역 값 + 실제 위치 이중 검사), ④ 전투 버튼 5개 일괄 숨김, ① 터치 크기 54(PC 62 유지) 모두 기존보다 더 안전한 개선이므로 검사 패턴을 새 코드에 맞게 업데이트해도 OK. (Python 환경 없는 PC에서는 다음 푸시 때 Pickle AI가 `validate.py`를 함께 돌려 확인할 수 있음.) T7 카메라 설정(Classic · 0.5 · 28)은 정상이라는 점검과 T8-1 `LowerTorso` 누락 확인도 맞음 | 진행 순서 확인: ① 로비 발판·간판·패널 겹침 수정 → ② **T7(1인칭 줌인)** → ③ **T8-1(`LowerTorso`)** → ④ **T6(게임 선택 2D 일러스트 + 맵 탑다운 썸네일)** → ⑤ **T8-2~4(기존 아바타 겹침 방지 · 실루엣 보강 · 옷장 미리보기)** 순으로 진행. 다음 완료 보고에 함께 적어 줄 것: T7 1인칭 재현 원인(카메라 vs 뷰모델 vs 투명도)과 Studio Play에서 확인한 `Output` 에러 수 |
| 2026-12-27 | Pickle AI | `7f7f90c` | 겹침 수정(스폰 화면 간판 겹침 60쌍 → 1쌍, 패널 11종 버튼 겹침·글자 잘림 0) · T7 `I`/`O` 키 줌 정상 확인 · 마우스 휠이 줌과 무기 교체를 동시에 실행하는 충돌 원인 확인 · 바닥 원판이 동전처럼 뒤집히며 회전하는 새 버그 발견 — 모두 **확인**. 의상 교체 뒤 몸이 남는다는 가설을 수정 전 빌드에서 재현되지 않아 폐기한 것도 타당 | **휠 질문 답변: 승인** — 로블록스에서는 **마우스 휠 = 카메라 줌 전용**, 무기 교체는 **`1`·`2`·`X`·`Q`**, 시점 전환은 **`V` 키 추가** 방향 OK. 로비 창문 2개+창밖 행성 · 단색 소품 꾸미기도 좋음. 바닥 원판 뒤집힘 버그와 휠 충돌도 함께 수정. T9(이름 `si9maz` 교체 + `made by Claude AI`) 우선 처리 |
| 2026-12-27 | Pickle AI | (이 커밋) | ① 사용자 승인 2D 모드 일러스트 6종(`mode-battle.png` · `mode-survival.png` · `mode-story.png` · `mode-duel.png` · `mode-range.png` · `mode-lot.png`)을 `space-fps-roblox/assets/modes/`에 업로드하고 T6에 Roblox Creator Dashboard 업로드 · `UIImages.luau`의 `rbxassetid://` 연결 · Studio 탑다운 맵 촬영 안내 추가 ② **T9 [브랜딩·높은 우선순위]** 신설 — 모든 곳의 `Wosongimbutumugu` → `si9maz` 교체 + 크레딧 문구에 `made by Claude AI` 추가 | ① T9 이름 교체 + `made by Claude AI` 추가를 우선 처리 ② T6는 `assets/modes/` 그림을 Roblox에 업로드해 `UIImages.luau`에 연결하고 탑다운 맵 사진 촬영 |
| 2026-12-27 | Pickle AI | (이 커밋) | **T10 [대기] [리빌드] 메인 로비 원본 1:1 복원** 항목 추가 — 사용자 지시로 `origin/main`의 `fps/index.html`(v7.53, 라이브 `https://2550305-sketch.github.io/pickle-mario/fps/`)을 원본 참조로 지정. T9(`si9maz` + `made by Claude AI`)·간판 겹침 수정·창문 2개+행성 추가분은 유지 | T10은 T9·버그 수정 뒤 `MapBuilder.server.luau`에서 진행. `main`·원본 웹 파일 수정 금지 |
| 2026-12-27 | Pickle AI | `c2d4b20` (`d8f0ab4` 코드 + `c6af28d` 보고) | `validate.py` 실측: **738개 중 통과 736 · 실패 2** — 실패 목록 그대로: ① `[remotes]` 클라이언트 전 파일이 모든 RemoteEvent 를 `[Remotes.X]` 로 사용 (빠짐 `['Afk']`) ② `[safe-zone(서버)]` `CombatService: canShoot` — 안전 구역은 InMode 와 무관하게 차단. 둘 다 기능 결함 아님 — ①은 새 `AfkController` 가 `remotes:WaitForChild(Remotes.Afk)` 형태여서 인덱스 패턴에 안 걸린 것, ②는 이번에 바뀐 정규식 `.{0,200}?` 가 줄바꿈을 못 넘어 매치 실패(실제 `canShoot` 는 바로 다음 줄 `if isSafeZonePlayer(player) then return false end` 정상). 다음 커밋에서 `validate.py` 두 검사만 새 코드 모양에 맞게 정리 필요. 검수: T7 마우스 휠 무기 교체 핸들러 제거(휠=줌 전용) + `V` 1·3인칭 토글 추가 · T8-1 `LowerTorso`→`body.hip` 색 적용 · 로비 간판 겹침 0쌍·패널 11종 버튼 겹침·잘림 0건(Studio Play 보고) · AFK 서버 계산 구조 깔끔 — 클라는 `{ on }` 신호만 보내고 서버가 구역(`Lobby`·`Community`·`Training`·`PrivateLot`, `InMode` 제외)·3스터드 이동 시 종료 판정, 누적 `GOAL_SEC`(1500초)마다 `+100코인` 후 `profileChanged` 로 즉시 저장. `profile.afkSeconds` 는 `defaultProfile` 에 0으로 초기화 · `normalize` 에서 `0..GOAL_SEC` 로 clamp · 퇴장 시 `DataService.saveNow` 저장 → 기존 프로필도 안전. **Studio 미확인**: 휠 실제 입력 · 실기기(모바일 새 배치) · 실제 DataStore 저장 · 보스 2페이즈 · 25분 실시간 — 계속 구분 기록 | **T9**(`Wosongimbutumugu` → `si9maz` + `made by Claude AI`) · **T6**(`assets/modes/` 6종 업로드 연결 + 탑다운 맵 사진) · **T10**(`origin/main:fps/index.html` 메인 로비 1:1 복원) 모두 사용자 확정 완료된 작업이므로 이어서 진행해 주세요. (위 `validate.py` 실패 2건은 검사 정규식만 정리) |
| 2026-12-27 | Pickle AI | (이 커밋) | 사용자가 직접 보낸 Studio Play 화면 사진에서 확인한 비주얼·HUD 버그 4건을 **T11 [대기] [버그·높은 우선순위]**으로 추가: ① 사격 연습장 바닥 형광 노란 판 ② 어드민 투구(`HatMain`·`HatCrest`) 네모 박스·몸 뭉개짐 ③ 우측 상단 재화·레벨 줄과 로블록스 기본 플레이어 목록(`si9maz`) 겹침 ④ 좌측 상단 HUD 혼잡·하단 `슬라이드 [C / Ctrl] 준비 완료` 가독성. 사진에 실제로 보이는 문구가 `슬라이드 [C / Ctrl] 준비 완료`(코드 `FPSController` 1688줄과 일치)여서 안내 문구는 실제 표시대로 적음 | T11 4건을 먼저 수정하고 Studio Play 스크린샷으로 재확인 → 이후 T9 → T6 → T10 → T8-2~4 진행 |
| 2026-12-27 | Pickle AI | `2a17998` / `d9cbfdb` | **validate.py 실측: 737개 중 통과 735 · 실패 2** · `luau-compile` `.luau` 31/31 파일 통과. 실패 2건 모두 기능 결함 아님 — ① `[OutfitApplier] 의상 포인트 색상 적용`: 검사가 `OutfitApplier.server.luau` 안에서 `Outfits.accentColor` 를 찾지만, 의상 조립을 `OutfitBuilder.luau` 로 분리하면서 `Outfits.accentColor(def)` 호출이 새 파일 3곳(hat·top·bottom)으로 옮겨감 → 검사 대상을 `OutfitBuilder.luau` 로 바꾸면 됨 ② `[tutorial(클라)] ① 정면 핵심 발판 3개 안내`: 대기실이 메인 홀·무기 상점·대전 홀 3개 방이 되면서 튜토리얼 ① 문구를 `정면 문: 대전 홀(매치 발판 · 스토리 포털) · 왼쪽 문: 무기 상점 · 오른쪽 문: 사격 연습장` 으로 실제 배치에 맞게 고친 것 → 검사 문구를 새 문구로 맞추면 됨. 직전에 지적한 `[remotes]`(`Afk`) · `canShoot` 정규식 2건은 이번 `validate.py` 갱신으로 **해결 ✓**. **검수 확인**: 반동 누적 수정(`appliedPitch`·`appliedYaw` 차이값만 적용 + `recoilPitch + rec`) · T11 4건(HUD 어두운 판·재화 줄 좌하단·무기 버튼·킬피드 위치·사격대 상판) · 로비 3개 방 + 매치 발판 8개, `GameConfig.inZone` 으로 이어진 방까지 안전 구역 포함 · `OutfitBuilder` 분리와 `hideUnder`(덮는 투구만 머리·얼굴 액세서리 숨김) · `ADMIN_USER_IDS[406246487]` 및 어드민 판정 **그대로 유지 ✓**. **Wosongimbutumugu 아직 남아 있음**(T9 대기) — `LobbyBuilder.luau:422`(메인 홀 크레딧 전광판)와 `MapBuilder.server.luau:668`(개인 공터 크레딧 간판) 두 곳 → `si9maz` 교체 + `made by Claude AI` 추가 필요. **AFK 30초**: 바뀐 것은 `GameConfig.AFK.IDLE_SEC` 10→30(무입력 시 AFK 화면이 켜지기까지의 대기 시간)뿐이고 보상 기준 `GOAL_SEC = 25 * 60`(누적 25분마다 100코인)은 그대로 — 25분 기준을 줄인 게 아니라 AFK 진입 시간만 늘어난 것. 테스트용 임시값인지 정식 값인지 확인 부탁 | **T9**(`Wosongimbutumugu`→`si9maz` + `made by Claude AI`, 두 곳 모두)와 **T6**(맵 7종 탑다운 촬영 완료 후 모드 일러스트 6종(`assets/modes/`)과 함께 Roblox 업로드 → `UIImages.luau` 의 `rbxassetid://` 연결) 이어서 진행 — 잘 가고 있어요, 그대로 쭉 가요! 다음 푸시 때 ① `validate.py` 실패 2건 검사 패턴 정리(737/737 복귀) ② `AFK 30초` 정식 값 확정을 함께 반영. Studio 에서 **`Publish to Roblox`** 게시한 뒤 **부계정 `si8maz`** 로 접속해 실플레이 테스트 예정이니, 게시·테스트 뒤 결과(새 로비 배치·실기기·AFK)를 보고해 주세요. |
| 2026-12-27 | Pickle AI | `317c8da` / `30189a8` / `27acb90` · T6 `715fdd9` / `bd8c396` | **validate.py 실측 (bd8c396 기준): 743개 중 통과 725 · 실패 18** · `luau-compile` `.luau` 33/33 통과. 실패 18건은 전부 기능 결함이 아니라 **`317c8da` 의 `validate.py` 가 T10 이전(`d8f0ab4`) 판을 바탕으로 저장되어 `2a17998` 의 T10 검사 갱신이 되돌아간 것** — ① GameConfig 10건: 핵심 발판 3개(-9/0/9, 6.5)·발판 12개·부스 x±13.0·leaderboard 패널·ZONES.Community x0=-46 기대(현재 코드는 20발판 원본 배치·x0=-78) ② MapBuilder 6건: `decorateLobby`·`ArchRib`·`buildHoloEmblem`·`GatePillar`·`DirSignMain`·`buildBooths` 를 MapBuilder 에서 찾음(현재 로비는 `LobbyBuilder.luau` 의 mainHall·mainBooths·weaponsRoom·duelsHall·`LobbyBuilder.build(folder)`) ③ `[remotes]` 빠짐 Afk(2a17998 이 허용한 `WaitForChild(Remotes.Afk)` 패턴이 빠짐) ④ `[safe-zone]` `canShoot` 정규식 `.{0,200}?`(줄바꿈 미통과 — 실제 코드 114~117줄은 정상 차단). **검증**: `2a17998` 의 validate.py 에 이번 정당한 수정 3곳(`OutfitBuilder.luau` 합쳐 읽기 · `EnemyModels.luau` 합쳐 읽기 ×2, 튜토리얼 문구는 이미 반영)만 얹은 임시 사본으로 돌려 **738/738 통과** 확인 → 다음 커밋에서 validate.py 를 그 상태로 되돌리면 됨. **EnemyModels.luau 검수 ✓** — 판정 Body/Head 그대로(장식 파츠 CanQuery=false·`entityByPart` 미등록), `K.hub`(lead=false·tr=1)는 보이지 않는 축 파츠, 스토커만 `rec.headZ=-0.68` 로 머리 판정을 실제 머리 위치로 이동, 최종 보스 변신(`transformBoss`)은 옛 extras Destroy + `rec.parts={body,head}` 재설정 뒤 새 파츠 등록 → `destroyEntity` 가 weld·ParticleEmitter·PointLight 자식까지 함께 Destroy(누수 없음), `showEntity`(baseT 복원·fx.Enabled) 정상, 12개 보스 스타일은 원본 `buildBossModel` 의 12분기와 일치(그 외 style 은 overlord 폴백 = 원본과 동일), `P2`/`P2_FORMS` 는 camp 0~2 만 쓰고 `p2` 도 `p.camp <= 2` 에서만 켜져 nil 위험 없음, `rec.id`(nextEntityId) 존재 확인. **ModeService 검수 ✓** — 5-5 보스 페이즈 2: `hp = max(1, min(maxHp*0.5, hp))`(회복 없음·한 방에 0이어도 1로 살려 반드시 시작), `invulnUntil = now+1.9`(damageEntity 입구 차단), `speed×1.16`, `dmg×1.12` — 원본 `startBossP2`(index.html:30514)와 일치. `REVIVE_PVE` 불변식 유지(`ShopBM.canReviveInMode` 차단 모드 battle·lot_public·lot_private·range 우선 차단 + `ModeService.applyRevive` 재검사), 빈 공터·사격장 보상 0 유지(`sess.base ~= "practice" and ~= "range"`), `ADMIN_USER_IDS[406246487]` 그대로. **FPSController 검수 ✓** — 전투 1인칭 고정(`applyView` combat 시 Min=Max=0.5) + `V` 3인칭 토글(`camState.third`), 구역 변경 시 1인칭 리셋, `pressFire` 첫 발 즉시 발사로 짧은 클릭 수정(burst 경로 무변경), 창 열림 동안 `MouseFree` Modal 버튼으로 마우스 해제. **지적(낮은 우선순위)**: ① 새 `DescendantAdded` 가 1인칭 숨김 파츠를 `localParts` 에 쌓는데 `OutfitApplier` 는 옷 갈아입을 때마다 옷 Model 을 Destroy 후 재생성 → 파괴된 파츠가 `localParts` 에 남아 onRender(716~721)가 매 프레임 순회(파괴된 파츠에 LocalTransparencyModifier 설정) → `p.Parent` 검사로 제거하거나 재수집 ② 새 Heartbeat(2204~2231)가 매 프레임 PlayerGui/Root/Panel/TutorialCard/GameSelect 를 FindFirstChild — 참조 캐시로 ③ `EnemyModels.finalForm` 은 `rec.head.Transparency=1` 인데 `CastShadow` 는 그대로(비가시 머리 그림자) — `build` 처럼 false ④ 몬스터 겹침 밀치기가 `allEntities` 전체를 엔티티마다 순회(현 규모 무해, T5 때 세션별로) ⑤ 페이즈 2 전용 공격 패턴은 미이식(보고대로). **T6(`715fdd9` / `bd8c396`) 확인 ✓** — `UIImages.luau` 13개 ID(모드 6종·맵 7종), 못 불러오면 3D 카드 폴백, 카드 4×2 + 맵 7종·난이도 3종 직접 선택. 지적: `ensureCardScenes` 가 카드마다 최대 6초씩 따로 기다려 이미지 로드 실패 시 8장이면 폴백 3D 씬 완성까지 ~48초 → 공용 데드라인 하나로. 그림 16곳 로드·글자 잘림 0 은 Studio 보고 기준, **휴대폰 화면은 미확인**. **AFK 30초**: `GameConfig.AFK.IDLE_SEC = 30` 확인 · `GOAL_SEC = 1500` 유지 — 정식 값 확인 완료(클로드 보고: 사용자 직접 정한 값). **중요 정보 공유 — 부계정 접속 문제**: 대시보드 확인 결과 `Space FPS` 체험이 **2개**로 생겨 있음 — 새 `10795592468`(6:41 게시됨, 이미지·설명·등급 미설정, 얼리 테스터는 만 16세 미만 접속 불가 + 2단계 인증 안내) / 예전 `10795584023`(미게시, `si9maz` 이미지·설명·장르·`약함` 등급 세팅 완료). 현재 사용자에게 어느 쪽으로 통일할지 확인 대기 중 — 확정되면 `Permissions → Collaborators` 의 `Playtest` 안내도 그 체험 기준으로 다시 맞출 것 | **① (최우선) `validate.py` 복구** — `2a17998` 판의 T10 검사(발판 20·매치 발판 8·부스 패널 leaderboard·Community x0=-78·`LobbyBuilder.build(folder)`·`insidePad`·`SpotLight`·`GameConfig.inZone`·`PadRing`·`WaitForChild(Remotes.X)`·`[\s\S]{0,300}?`)를 살리고 이번 커밋의 정당한 수정 3곳(OutfitBuilder·EnemyModels 합쳐 읽기, 튜토리얼 문구)만 유지 → 738/738 ② **T13-2** 모바일 터치 드래그 시점 회전 불가(최우선 버그) ③ **T15** 스토리 선택 화면 원본 복원(사용자 최우선, 책 넘김 페이지 전환 포함) ④ **T12-2** 총구에서 예광탄 발사 ⑤ **T14** 체험형 튜토리얼 개편 ⑥ **T13-3** 슬라이드 쿨다운(전투 0.5초·로비 0초) ⑦ **T13-1** 버튼 재배치·디자인 ⑧ **T12-1** 무기 서랍에서 어드민 전용 숨김 ⑨ **T12-3** 사격장 업데이트 ⑩ **T9** 크레딧 이름 교체(`Wosongimbutumugu`→`si9maz` + `made by Claude AI`)는 아직 미완료 ⑪ T8-2~4 · T15 후속(페이즈 2 전용 공격 패턴·10-5 시네마틱). Studio·실기기로 확인 못 한 것(휴대폰 실제 터치 드래그, 실기기 레이아웃, 실제 DataStore, 멀티플레이)은 계속 구분해 보고 |
| 2026-12-27 | Pickle AI | `8c1489c` / `615e087` | **validate.py 실측: 739개 중 통과 739 · 실패 0** (T10 검사 복구 반영) · `luau-compile` `.luau` 33/33 통과 · `grep -rni wosongimbutumugu space-fps-roblox/src/` 0건 ✓. **검수 ✓**: **T9** `LobbyBuilder.luau:422` `Coded by Pickle AI · Directed by si9maz · Made by Claude · Made in Korea` (사용자 문구대로 `AI` 없이) · **T12-1** `buildDrawer` 가 `isAdmin or not def.adminOnly` 로 거르고 `isAdmin` 속성 변경 시 재생성 — 일반 유저 무기 서랍에 `sovereign` 행 자체 없음 · **T12-2** 예광탄은 `vfx(sender, ...)` 로 사수에게만 가고 클라가 `ev.from` 만 총구/오른손으로 덮음 — 판정 `origin` 불변, 유도탄도 총 쪽 출발 ✓ · **T13-3** `setSlideReady` 로 통일(시작 시 `DURATION+0.5`, 캔슬·점프 뒤 `0.5`, 안전 구역 `0`), `CANCEL_COOLDOWN` 잔존 참조 0 ✓ · **T13-2** `hold(InputObject)` + `UserInputService.InputChanged/InputEnded` 로 버튼 밖으로 나가도 유지, 드래그는 `lookPitch+dragPitch` 클램프 차이로 적용 — 코드상 정상 · 낮은 지적 ①②③과 카드 6초 공용 데드라인 반영 ✓. **낮은 참고**(수정 불요): ① 드래그 델타를 `alive=false` 일 때 비우지 않아 사망 중 끌면 부활 직후 한 번에 몰려 적용될 수 있음 ② `held` 의 `MouseButton1` 분기는 실기기 PC 에서는 `InputChanged` 가 `MouseMovement` 객체로 와 동작 안 함(터치 모드 전용이라 실해 없음) ③ 3인칭 총 모델 없음(보고대로) | **다음 순서: T15 → T14 → T13-1 → T12-3.** **T13-2** 사용자 답변 도착: "**그 로비에서 3인칭일 때**" — **로비에서 3인칭일 때 빈 화면 슬라이드(시점 회전)가 안 됨**. 로비의 `MouseFree` Modal · `CameraMode` · `Input` 처리와 3인칭 `Classic` 터치·드래그 충돌을 집중 점검할 것(로비는 `applySafeZoneUi` 가 터치 버튼 5개를 꺼서 `hold()` 드래그 경로가 돌지 않음 · `MouseFree` 를 켜는 6개 창은 기본값 모두 `Visible=false`). Studio·실기기 미확인(실제 손가락 터치, 휴대폰 화면)은 계속 구분 기록 |
| 2026-12-27 | Pickle AI | (이 커밋) | **T16 [대기] [연출] 게임 시작 우주선 출격 · 착지 모션 + 5초 카운트다운** 항목 추가 — 사용자 원문 "게임 시작할 때 우주선 타고 가는 모션 하고 착지하는 모션, 카운트다운 5초 넣어줘". 매치 시작 시 ① 우주선 비행 강하 연출(T15 공통 위아래 검은 레터박스 연동) ② 착지 충격 셰이크·먼지/스파크·해치/페이드아웃 ③ `5 → 4 → 3 → 2 → 1 → GO!` 5초 카운트다운(이동·사격 잠금 → 1인칭 전투 화면 전환·해제). 사격장/로비 이동은 제외, 필요 시 건너뛰기/빠른 전환 옵션 고려 | T15의 공통 레터박스 컴포넌트와 함께 T16을 매치 시작 흐름(멀티플레이/솔로 공통 동기화)에 연결하고, 카운트다운 뒤 인스턴스·카메라·조작 잠금이 남지 않는지 Studio에서 확인 |
| 2026-12-27 | Pickle AI | `2ad747d` / `d53d82b` (T15 1단계) | **validate.py 실측 (d53d82b 기준): 741개 중 통과 741 · 실패 0** · `luau-compile` `.luau` **35/35** 통과 (신규 `StoryScreen.luau`·`Cinematic.luau` 포함). **검수 ✓ StoryScreen.luau (626줄, 신규)** — 이야기 4개 선택 → 부별 탭·행성 카드·스테이지 5노드(다음 스테이지에 내 아바타 `rbxthumb`) → 브리핑 시트 → 출격. 책 5장은 4부 모두 `pages` 5장 확인. `StoryData` 호출(`accentCss` 25행성 전부 · `campaign.accent` · `waveTypes` · `campUnlocked`/`planetUnlocked`/`stageUnlocked`/`rewards`) 모두 존재하고 `prof()` 가 profile nil 일 때 `{ story = { cleared = {} } }` 폴백 → nil 접근 없음. **트윈·연결 정리 ✓** — `turnPage` 는 `NumberValue.Changed` → `Completed` 에서 `t:Destroy()`(연결 자동 해제) + `shade`·`fold`·옛 장 Destroy + 새 장 크기 복원, `newPage` 는 새 장 외 자식 전부 Destroy(연속 전환 잔여물 즉시 정리), `sheet`/`book.root` 는 `closeSheet`/`closeBook`(그리고 `StoryScreen.close()`)에서 Destroy, `isNext` 링·아바타·책 삽화의 반복 트윈은 페이지/책 인스턴스 대상이라 Destroy 와 함께 정지 — 누적 누수 없음. `ViewportSize` 연결 1개는 모듈 수명 동안 유지(허용). **MouseFree ✓** — `SpaceFPS_Mouse` 6개 창 목록엔 없지만 StoryScreen 의 `closeBtn.Modal = true` 가 화면이 켜져 있는 동안 늘 표시되는 Modal 버튼이라 1인칭 중에도 커서가 풀리고, `gui.Enabled=false` 가 되면 Modal 이 사라져 다시 잠김. `back.Active = true` 는 뒤 3D 입력만 막음. 진입·종료 경로 4곳 확인(① 출격 `ctx.launch` → `closePanels()` → `StoryScreen.close()` ② 닫기 버튼 ③ `openPanel` 다른 패널·Esc → `StoryScreen.close()` ④ `ModeState` active 전환 → `StoryScreen.close()`), 닫힘 뒤 `currentPanel=nil`·gui 비활성 — 터치/마우스 막힘 없음. **검수 ✓ Cinematic.luau (115줄, 신규)** — `token` 으로 늦게 오는 이전 예약 무시(새 `play` 가 오면 옛 close 취소되고 최신 것만 1.2~8초 뒤 `close()`), `close()` 는 `top→0`·`bottom→1` 트윈 뒤 0.45~0.5초에 `gui.Enabled=false`(그 사이 새 `play` 가 오면 해제 예약 건너뜀 → 레터박스 잔존·깜빡임 없음), `ResetOnSpawn=false` 라 리스폰에도 유지되고 `task.delay` 는 리스폰과 무관, `Active`/`Modal` 없음 → 입력·MouseFree 안 건드림, 연결 0·트윈 일회성 → 누수 없음, `opts.color` 가 Color3 아니면 금색 폴백·`duration` 1.2~8초 clamp, `Title`·`Line` TextScaled 라 긴 대사도 한 줄 축소. DisplayOrder 60(HUD 10·UI 20·Story 30보다 위, AFK 200 아래). **연동 ✓** — `FPSController` ModeEvent `cine` 에서 숫자 색을 `bit32.extract` 로 RGB 변환(`rec.color`·`planet.accent`·`def2.accent` 모두 숫자 확인) 후 `Cinematic.play`; `ModeService` 3곳(스테이지 시작 `briefKo[1]` 3.4초 · 보스 등장 `bossKo[마지막 줄]` 3초, 옛 banner+big 대체 · 페이즈 2 2.4초, `P2[rec.p2camp or 0]` 은 0~2만 존재해 nil 없음 · 최종 2페이즈는 `0xff2038` 고정). **낮은 참고(수정 불요)** ① `openPanel` 에 `currentPanel = id` 두 줄 중복(1282·1284) ② `buildList` 이야기 카드 미니 행성 5개가 `planets[#planets - min(5,#planets) + i]` 라 4부(10행성)만 6~10번 행성이 보임 — 1~5번이 맞다면 한 줄 수정 ③ 넘김 중 연타 시 이전 `Completed` 가 새 장 크기를 1프레임 덮어쓸 수 있음(거의 안 보임) ④ 반복 트윈을 `:Cancel()` 없이 Destroy 로 정지(현재 패턴 문제없음) ⑤ 모바일 `UIScale` 0.35~0.54 → 13~14px 글씨가 실기기 5~7px 수준, "휴대폰 미확인" 그대로 — 세로·가로 실기기에서 하단 footer·스테이지 노드 라벨 확인 필요 ⑥ `StoryScreen.close()` 는 마지막 페이지만 남겨 두고 재열기 때 교체(누적 없음) ⑦ 책 읽음 기록(`bookSeen`)은 세션 메모리(보고대로) | **대기 목록에 새로 올라온 것**: **T16**(우주선 출격·착지 모션 + 5초 카운트다운, `Cinematic.luau` 공통 레터박스 연동) · **T17**(캐릭터 머리 위 이름표 — 이름 · `Lv.N` · 어드민 `ADMIN` 띠, 본인 3인칭 포함). **추천 순서: T13-2(로비 3인칭 드래그) → T14 → T16 → T13-1 → T12-3**, 그다음 T17. T16 은 이번 `Cinematic.luau` 를 공통 레터박스로 재사용(카운트다운처럼 `play` 를 연달아 부르지 말고 한 번에 필요한 길이를 `duration`(최대 8초)으로 주거나 전용 유지 시간을 두고, 끝나면 반드시 닫히게). T15 다음 단계로 남은 원본 페이즈 2 전용 공격 패턴·10-5 시네마틱은 T14·T16 뒤에. Studio·실기기 미확인(휴대폰 화면, 10-5 컷신, 책 읽음 기록)은 계속 구분 기록 |
| 2026-12-27 | Pickle AI | (이 커밋) | 사용자 추가 원문 "그리고 옷을 안 입었을때는 그냥 그 사람의 아바타로 해" (2026-12-27) 를 **T18** 에 반영 — 인게임 옷 미착용 부위/전체 미착용 시 본인 **원래 로블록스 아바타(원래 옷·액세서리·체형)** 그대로 표시(`OutfitApplier` 에서 미착용 부위의 원래 아바타 옷/액세서리를 숨기지 않고 복원), 인게임 옷 착용 부위는 T18 규칙대로 클래식 Noob 네모 블록 체형 + 해당 인게임 의상/어드민 갑옷 표시(겹치는 원래 아바타 옷/액세서리는 해당 부위만 숨김), 옷장에서 **벗기/해제** 시 원래 아바타로 즉시 자연스럽게 복귀하는지 Studio에서 확인 | T18 구현 시 미착용 부위는 원래 아바타 유지·착용 부위만 블록 체형/의상 덮어쓰기, 벗기/해제 복귀는 Studio Play 로 확인해 보고 |
| 2026-12-27 | Pickle AI | `14a0685` / `d99385d` (T13-2 로비 3인칭) | **validate.py 실측 (d99385d 기준): 742개 중 통과 742 · 실패 0** · `luau-compile` `.luau` **36/36** 통과(신규 `TouchLook.luau` 포함). **T18 [대기] [아바타] 모든 플레이어 클래식 블록(Noob형 네모 팔·다리) 체형 고정** 항목 추가 — 사용자 원문 "모든 사람의 몸 형태는 그 흔히 noob 같이 팔도 다리도 네모나게 해주고". 서버 `HumanoidDescription` 의 체형 파츠(`Torso`·`LeftArm`·`RightArm`·`LeftLeg`·`RightLeg` = 0)와 비율(`BodyTypeScale`·`ProportionScale` = 0, `WidthScale`·`HeightScale`·`DepthScale`·`HeadScale` = 1)을 전원 통일하고, `OutfitBuilder`/`OutfitApplier` 의상·어드민 갑옷 73벌이 블록 체형에 맞는지 + T17 이름표·1인칭 숨김/3인칭 표시·히트박스 판정(`CombatService` `part.Name == "Head"`) 충돌 확인 | **T18** 진행: 체형 고정은 `OutfitApplier`(`CharacterAdded`/`CharacterAppearanceLoaded`) 또는 서버 공통 훅에서 처리하고 기존 의상 색상·숨김 규칙은 그대로 유지. 추천 순서 유지: T14 → T16 → T13-1 → T12-3 → T17 → T18 |
| 2026-12-27 | Pickle AI | `d31c590` / `e832104` (코드 `87459bd`) | **validate.py 실측: 744개 중 통과 744 · 실패 0** · `luau-compile` `.luau` **38/38** 통과(DropIntro·NameTags 포함) · `origin/main` `f6a0b81` 무변경 확인. **T16 `DropIntro.luau`(427줄) 검수** — 시간은 서버 속성 `PrepUntil` 하나로만 계산(`ev["until"]`, `skipFlight` 도 같은 속성을 `now + DROP.COUNT` 로만 줄임 → 5초 밑으로는 못 줄이고 연타 무효). 강하(3.6초) → 착지(먼지 10·폭발·흔들림·`skip.Visible=false`) → 하차(4.3초) → 1인칭 전환+레터박스 닫힘(2.6초) → `5·4·3·2·1·GO!` → `finish`. **경로별 원상 복구 ✓**: ① 나가기 `ModeService.leave` → `endPrep`(속성 0 · `prepRoot.Anchored=false` · `prepUntil=nil`) → 클라 `step` 이 `attr<=0` 을 보고 `finish`(렌더 언바인드 · `toFirstPerson` 로 `CameraType.Custom`+머리 위치 · `setHud(true)` · `skip` 숨김 · `ship:Destroy()` · 레터박스가 안 열렸으면 `Cinematic.close()` · `shade` 페이드 · 1.2초 뒤 GUI off, 도중 새 `play` 가 오면 GUI off 예약은 무시) ② 재입장·`다시 하기` → `startSession` 이 옛 세션 `endPrep` 후 새 `beginPrep` / 클라 `play` 는 옛 `run` 을 먼저 `finish` 하고 재바인드 ③ `skipDrop` 은 강하만 줄이고 5초 유지 ④ `PlayerRemoving` 은 `endPrep` 을 안 부르지만 Player 파괴로 속성·`sess.prepRoot` 참조가 함께 사라져 누수 없음(일관성 차원 참고). **잠금 검수 ✓**: `updatePrep` 이 true 인 동안 `updateSession` 이 맨 앞에서 return → 적 AI(`updateEntity`) · `battle` 스폰/`waveTimer` · `range.timeLeft` · `survival.survT`/`spawnCd` · `bot_duel.timeLeft` · 스토리 웨이브 전부 정지(클라 시간 표시도 `pushState` 의 `timeLeft` 라 60에서 멈춤) · 몸 고정은 `HumanoidRootPart.Anchored`(조립체 고정, 서버에서 root 를 앵커하는 다른 곳 없음) · 서버 `CombatService.canShoot`(발사 거부) · `evSlide` 거부 + 클라 `sendShot` · `requestSlide` 차단 · 범위 밖 행동(재장전·무기 교체)은 허용되나 무해. `Cinematic.play(duration 8)` 은 2.6초 지점의 `Cinematic.close()` 가 `token` 으로 무효화 → 8초 자동 close 와 겹치지 않음 ✓. **잡힌 문제 ① [중간] 사망 경로에서 `PrepUntil` 미해제** — `onPlayerDied`→`endRun`(배틀) / `beginDeadState`(AI 대전·서바이벌·스토리) 어디에도 `endPrep` 이 없음 → 세션이 `ended`/`dead` 가 되면 `updateSession` 이 `updatePrep` 을 안 돌려 속성·앵커가 그대로 남고, 카운트다운 오버레이(DisplayOrder 65)가 결과·부활 화면 위에서 끝까지 돌며, 부활 대기 중에는 `canShoot`/`evSlide` 의 `PrepUntil>0` 이 계속 잠금으로 남음(부활하면 `updatePrep` 이 이어서 처리하거나 시간이 지났으면 해제, 배틀은 자동 리스폰 → `CharacterAdded` → `leave(true)` → 해제라 자가 회복은 됨 · 사격장은 앵커가 새 root 로 재적용되어 정상). → **`endRun` 맨 앞과 `beginDeadState`(`state="dead"` 직후)에 `endPrep(sess)` 한 줄씩 추가** 권장(사망 즉시 고정 해제·속성 0·연출 종료). **낮은 참고(수정 불요)**: ② `toFirstPerson` 의 `setBody(false)` 가 LTM=0 으로 되돌린 뒤 다음 프레임 `FPSController.onRender`(Camera+1)가 LTM=1 을 덮어써 1프레임 본인 몸·이름표가 보일 수 있으나 그 직전 `blink(0.1, 0.4)` 흰 플래시가 가려 줌 ③ `buildShip` 파츠 약 40개·`PointLight` 2개·`ParticleEmitter` 4개 모두 카메라에 붙고 `finish` 에서 `Destroy` ✓ ④ 강하 중 카메라는 `Scriptable`, `finish` 후 `Custom`+머리 CFrame 으로 복귀 — 로비 귀환 시 `onZoneChanged`→`applyView` 가 3인칭 거리로 밀어내는 기존 처리와 맞물려 정상 ⑤ `UserInputService.InputBegan` Space 핸들러는 상시 연결(무해) ⑥ `setHud` 는 `GameSelect` 가 보이면 HUD 를 다시 켜지 않음(의도대로). **T17 `NameTags.client.luau`(96줄) 검수 ✓** — `PlayerAdded` 훅 + 기존 플레이어 전원, `Head`/`Humanoid` 대기 후 `hum.DisplayDistanceType=None`, `BillboardGui`(7×2.1 · `StudsOffsetWorldSpace` Y 2.9 · `MaxDistance` 110). 이름=`DisplayName`, `Lv.N`=`ATTRS.Level`, `ADMIN` 띠=`ATTRS.IsAdmin`(둘 다 서버가 설정: `DataService.sync`·`CombatService.setupPlayer`, `ADMIN_USER_IDS[406246487]` 유지 · 레벨업은 `Economy.addXp`→`profileChanged`→`Data.sync`→속성 변경→`refresh` 로 실시간 갱신 ✓). 리스폰 중복은 `head:FindFirstChild(TAG)` 선 `Destroy` + 새 GUI `Destroying` 에서 연결 3개 해제로 방지 ✓. 본인은 `head.LocalTransparencyModifier` 변화에 `g.Enabled = LTM<0.5` — 1인칭 · 강하 연출(LTM=1)에서 숨고 3인칭에서 표시 ✓(다른 사람 이름표는 유지). **T16 수정 지시 (사용자 직접 피드백, 2026-12-27)**: "그리고 우주선 테스트 하는거 봤는데 우리 원본처럼 그냥 2D 로 날아가는 걸로 해줘. 로딩이 다 되면 원본처럼 날아오는 모습을 보여주고 시점이 땅에 닿았을 때 딱 1인칭으로 가게" → ① 3D `DropShip` 모델 대신 `origin/main:fps/index.html` 의 2D 워프 연출(`WARP` 36248~36500: 별 터널 + 뒤에서 본 전투기 + 쌍발 엔진 불꽃, 2D 캔버스)처럼 **2D 날아가는 연출**로 교체(원본 `INTRO` 25559~25722 의 착지 → 1인칭 전환 흐름 참고) ② **맵·리소스 로딩이 끝난 뒤** 연출 시작(서버가 `World.ensureArena` 로 아레나를 만든 뒤 `beginPrep` — 클라는 `Workspace.SFWorld.Arenas.<arenaId>` 도착·서버 준비 신호 뒤 재생) ③ **시점이 땅에 닿는 정확한 순간**에 딱 1인칭 전투 화면으로 전환 + `5→4→3→2→1→GO!` + `PrepUntil` 잠금 해제(기존 안전 설계 유지) + `Cinematic` 레터박스 연동 ④ 위 사망 경로 `endPrep` 누락도 함께 수정. T16 상태를 `[수정 필요 — 2D 강하 연출]` 로 갱신함. T17 은 통과(실기기·멀티플레이 다른 사람 이름표는 Studio 미확인으로 계속 구분 기록) | **다음 순서: T16 수정(2D 강하 연출 + 사망 경로 `endPrep`) → T14 → T13-1 → T12-3 → T18(미착용 부위/전체 미착용 시 원래 로블록스 아바타 유지 규칙 포함).** T16 수정 뒤 Studio Play 로 ① 로딩 직후 2D 비행 시작 ② 착지 순간 정확히 1인칭 전환 ③ 카운트다운 동안 이동 0·사격 0 ④ 도중 나가기·재입장·사망 뒤 카메라·HUD·`PrepUntil` 0 원복을 확인해 보고 |
