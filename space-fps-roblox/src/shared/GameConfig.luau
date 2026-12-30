--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — GameConfig (ModuleScript, ReplicatedStorage.Shared)
--  원본: 2550305-sketch/pickle-mario  fps/index.html  (Space FPS v7.52, 2026-12-22)
--  아래 주석의 줄 번호(index.html:NNNN)는 원본 파일에서 그 값을 실제로 확인한 위치다.
--
--  길이 단위
--    · 설정 값은 웹 게임과 같은 '미터(m)'로 적고, Roblox 로 만들 때만 STUD_PER_METER 를 곱한다.
--    · 1m = 3 studs (Roblox 캐릭터 키 ≈ 5 studs ≈ 1.67m)
--  시간 단위: 초
-- ============================================================================

local GameConfig = {}

GameConfig.SOURCE = "Space FPS v7.52 (fps/index.html, 2026-12-22)"
GameConfig.STUD_PER_METER = 3

function GameConfig.toStuds(meters: number): number
    return meters * GameConfig.STUD_PER_METER
end

function GameConfig.fromStuds(studs: number): number
    return studs / GameConfig.STUD_PER_METER
end

-- 로블록스 yaw(도, Y축 회전) → 로블록스 LookVector 는 (-sin yaw, 0, -cos yaw)
function GameConfig.faceYaw(dx: number, dz: number): number
    return math.deg(math.atan2(-dx, -dz))
end

-- ════════════════════════════════════════════════════════════════════════════
--  1. 계정 · 어드민
--  ※ 로블록스는 자체 계정(player.UserId)이 있으므로 웹 버전의 닉네임+비밀번호
--    로그인/회원가입은 이식하지 않았다. 들어오면 바로 플레이한다.
--  ※ 어드민 판별은 오직 UserId 로만 한다.
--    DisplayName/Username 은 누구나 바꿀 수 있어서(사칭 가능) 권한 판별에 쓰면 안 된다.
--    웹 버전의 "우선김부터먹어" 닉네임 규칙은 UserId 규칙으로 대체한다.
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.ADMIN_USER_IDS = {
    [406246487] = true, -- si9maz (Username · DisplayName: si9maz) — 원본의 어드민 계정
    -- 다른 사람도 어드민으로 추가하려면 같은 형식으로 한 줄 추가:
    -- [123456789] = true, -- 예시: https://www.roblox.com/users/123456789/profile 주소의 숫자
}
-- 웹 버전(v7.52)에서 어드민이던 닉네임. 기록용일 뿐 판별에는 절대 쓰지 않는다.
GameConfig.WEB_ADMIN_NICKNAME = "우선김부터먹어"

function GameConfig.isAdminUserId(userId: number?): boolean
    return userId ~= nil and GameConfig.ADMIN_USER_IDS[userId] == true
end

function GameConfig.isAdmin(player): boolean
    return player ~= nil and GameConfig.isAdminUserId(player.UserId)
end

GameConfig.ADMIN = {
    WEAPON_ID = "sovereign",     -- ADMIN_WEAPON_ID (index.html:6999)
    HP_BONUS = 120,              -- armorHpBonusFor: 어드민 흉갑(adm_chest)을 입으면 최대 HP +120 (index.html:8487)
    BADGE_TEXT = "ADMIN",        -- ADMIN_BADGE (index.html:7002) — 금색 배지
    BADGE_COLOR = Color3.fromRGB(255, 194, 61),
}

-- 스토리 4 클리어 비밀 무기(singularity)를 MVP에서 열어 볼지 여부.
-- 원본은 스토리 4(사이버 기계 도시)를 전부 깨야 열린다. 이 MVP에는 스토리 모드가 없으므로
-- 기본은 false(잠금)다. 함수 이름/사거리만 연습해 보려면 true 로 바꾸면 된다(서버만 읽는다).
GameConfig.DEV_UNLOCK_STORY_WEAPON = false

-- ════════════════════════════════════════════════════════════════════════════
--  2. 플레이어 이동 · 체력 (원본 단위 m/s, m)
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.PLAYER = {
    MAX_HP = 120,           -- G.player.maxHp = 120 (index.html:18018)
    WALK_SPEED = 5.2,       -- G.player.speed = 5.2 (전투·연습장·빈 공터)
    LOBBY_SPEED = 5.9,      -- lobbyPlayer.speed = 5.9 (대기실, index.html:19409)
    GRAVITY = 21.5,         -- GRAVITY (index.html:13729)
    JUMP_V = 7.35,          -- JUMP_V — 점프 초기 속도, 약 1.25m (index.html:13730)
    SPRINT_MULT = 1.35,     -- 달리기 = 걷기 × 1.35 (index.html:26249)
    RADIUS = 0.42,          -- G.player.radius (index.html:18018)
    DEFAULT_WEAPON = "ar",
    -- 빈 공터 공용 FFA: 쓰러지면 1.5초 뒤 리스폰(LOT.respawnT = 1.5, index.html:42323), 리스폰 후 1.2초 무적(index.html:42516)
    RESPAWN_TIME = 1.5,
    RESPAWN_INVULN = 1.2,
}

-- 점프 높이(m) = JUMP_V^2 / (2·GRAVITY) = 1.256m → Roblox studs 로 3.77 studs
-- Roblox 기본 중력(196.2 studs/s²)에서 같은 높이를 내는 JumpPower = sqrt(2·196.2·높이)
do
    local P = GameConfig.PLAYER
    P.JUMP_HEIGHT_M = (P.JUMP_V * P.JUMP_V) / (2 * P.GRAVITY)
    P.JUMP_HEIGHT_STUDS = P.JUMP_HEIGHT_M * GameConfig.STUD_PER_METER
    P.JUMP_POWER = math.sqrt(2 * 196.2 * P.JUMP_HEIGHT_STUDS) -- ≈ 38.46 (Roblox 기본 50보다 낮다)
end

-- ════════════════════════════════════════════════════════════════════════════
--  3. 전투 규칙
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.COMBAT = {
    HEADSHOT_MULT_PLAYER = 1.8, -- 공용 공터 PvP: res.head ? 1.8 : 1 (index.html:27677 · 27692)
    HEADSHOT_MULT_DUMMY = 2.0,  -- 빈 공터 회색 인형: res.head ? 2.0 : 1 (index.html:27683)
    HEADSHOT_MULT_TRAIN = 2.0,  -- 연습장 더미: w.dmg * (head ? 2 : 1) (index.html:22934)
    HEADSHOT_MULT_ENEMY = 2.1,  -- 몬스터: 2.1 (index.html:27669) — MVP에는 몬스터가 없다(다음 단계용)
    SPLASH_FLAT = 4,            -- splashDamage: dmg * (1 - d/r) + 4 (index.html:28932)
    SPLASH_MULT_HIT = 0.55,     -- 탄이 대상에 직접 맞았을 때: splashDamage(pos, r, dmg * 0.55) (index.html:28908)
    SPLASH_MULT_WALL = 0.60,    -- 벽에 맞았을 때: splashDamage(pos, r, dmg * 0.6) (index.html:28852)
    CHAIN_RANGE = 9,            -- chainZap: 9m 안의 가장 가까운 대상 (index.html:27859)
    CHAIN_MULT = 0.55,          -- chainZap: w.dmg * 0.55
    SLOW_SECONDS = 1.8,         -- w.slow → slowT 1.8초 (index.html:27905)
    SLOW_SPEED_MULT = 0.45,     -- 느려진 동안 이동 속도 ×0.45 (index.html:28291)
    GUN_LEVEL = 0,              -- G.gunLv 업그레이드 계수 (피해 ×(1 + 0.18·gunLv), index.html:27670). MVP엔 강화가 없어 0
    MAX_AIM_DISTANCE = 120,     -- [MVP 서버 값] 레이캐스트 최대 거리 120m (원본 연습장 레이는 90m, index.html:22928)
    PIERCE_STEP = 0.25,         -- 관통 시 다음 판정 시작점 앞으로 0.25m (index.html:27673)
    FIRE_RATE_TOLERANCE = 0.85, -- [MVP 서버 값] 연사 간격의 85%까지 허용(네트워크 지터 여유) — 원본엔 서버 검증이 없다
    MAX_SPREAD_RANDOM = 1,      -- [MVP] spread 는 radians, 탄마다 콘 안의 균일 난수
    -- ── v7.52 로블록스 퀄리티 업그레이드: 특수 무기 지속 효과 / 슬라이드 ──────────────
    BURN_SECONDS = 3.0,         -- 화염방사기(flame) 화상 지속 시간(초)
    BURN_DPS = 7.5,             -- 화상 초당 피해 (0.5초마다 틱)
    BURN_TICK = 0.5,            -- 화상 틱 간격(초)
    ACID_POOL_RADIUS = 2.4,     -- 애시드 스프레이어(acid) 산성 장판 반지름(m)
    ACID_POOL_SECONDS = 4.0,    -- 산성 장판 유지 시간(초)
    ACID_POOL_DPS = 14,         -- 산성 장판 초당 피해
    ACID_POOL_TICK = 0.5,       -- 산성 장판 틱 간격(초)
    ACID_POOL_COOLDOWN = 0.35,  -- 같은 발로 장판을 연달아 만들지 않는 최소 간격(초)
    HOMING_RANGE_FALLBACK = 38, -- seeker.homingRange 미지정 시(m)
}

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 로블록스 퀄리티 업그레이드 — 슬라이드/대시 · 카메라(로블록스 기본 Classic)
-- ════════════════════════════════════════════════════════════════════════════
--  ※ 이동(WASD/모바일 엄지스틱)·점프(Space/모바일 기본 점프 버튼)·카메라 확대·축소(휠/핀치)는
--    로블록스 기본 조작을 그대로 쓴다. 이 게임이 따로 만든 이동/점프 UI 는 없다.
--    CameraMinZoomDistance 0.5 까지 당기면 1인칭(뷰모델 표시 · 캐릭터 파츠 숨김),
--    CameraMaxZoomDistance 28 까지 밀면 3인칭(뷰모델 숨김 · 캐릭터 의상 73벌 표시).
GameConfig.CAMERA = {
    MODE = "Classic",           -- Enum.CameraMode.Classic
    MIN_ZOOM = 0.5,             -- studs — 최대로 당기면 1인칭
    MAX_ZOOM = 28,              -- studs — 최대로 밀면 3인칭
    THIRD_DIST = 12,            -- studs — 1인칭에서 3인칭으로 나올 때의 거리
    FIRST_PERSON_DIST = 2.6,    -- studs — 카메라↔머리 거리가 이보다 가까우면 1인칭으로 판정
    BASE_FOV = 70,              -- 기본 시야각
}

GameConfig.SLIDE = {
    DURATION = 0.55,            -- 슬라이드 지속 시간(초) — 시작 버스트 + 감쇠 곡선
    COOLDOWN = 0.5,             -- 슬라이드가 끝난 뒤(캔슬·점프 포함) 재사용 대기(초)
    SAFE_COOLDOWN = 0,          -- 안전 구역(대기실·커뮤니티)에서는 제한 없음
    SPEED_MULT = 1.85,          -- (기존) 평균 배율 — 곡선의 기준값
    START_MULT = 2.75,          -- 시작 순간 버스트 배율 (확 나가는 느낌)
    END_MULT = 1.25,            -- 끝날 때 배율 (부드러운 감속)
    CANCEL_MULT = 1.35,         -- 슬라이드 캔슬 직후 잠깐의 방향 전환 가속 배율
    CANCEL_BOOST_TIME = 0.22,   -- 캔슬 가속 유지(초)
    JUMP_BOOST = 1.45,          -- 슬라이드 점프 수평 추진 배율
    JUMP_UP_BOOST = 1.06,       -- 슬라이드 점프 수직 배율
    JUMP_MAX_SPEED = 110,       -- 슬라이드 점프 수평 속도 상한(studs/s)
    AIR_ACCEL = 26,             -- 공중 방향 제어 가속(studs/s² — 클라이언트 FPSController)
    AIR_MAX_FACTOR = 1.18,      -- 공중 최대 수평 속도 (걷기 속도 ×)
    CAMERA_DIP = 1.15,          -- 슬라이드 중 카메라가 살짝 낮아지는 높이(studs)
    CAMERA_TILT = 0.07,         -- 슬라이드 중 카메라 기울임(rad — Roll Tilt)
    FOV_KICK = 9,               -- 슬라이드 순간 FOV 킥(도)
}

-- ════════════════════════════════════════════════════════════════════════════
--  4. 월드 배치 (모두 미터, 절대 좌표. +X=동, +Z=남)
--     대기실 메인 홀 ROOM.main(index.html:19515) 의 바로 동쪽에 연습장 ROOM.train(index.html:19519)
--     빈 공터 2곳은 대기실에서 남쪽·동쪽으로 떨어진 별도 평지. 이동은 텔레포트 발판으로 한다.
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.ZONES = {
    -- ══ v7.52 로블록스 전용 별도 공간 — 커뮤니티 & 명예의 전당 룸 (대기실 서쪽 포털 → 텔레포트) ══
    --    공지/패치노트 보드(어드민 si9maz 전용 작성) · 자유/피드백 게시판(모든 유저 · 필터링) · 항목별 글로벌 리더보드 6종
    Community = {
        id = "Community",
        label = "커뮤니티 & 명예의 전당",
        enLabel = "Community & Hall of Fame",
        x0 = -78, x1 = -56, z0 = -12, z1 = 16, h = 8.6, -- 원본 무기 상점 방(x -44~-16)을 위해 서쪽으로 32m 옮김
        floorColor = Color3.fromRGB(30, 34, 44),
        wallColor = Color3.fromRGB(24, 28, 38),
        ceilColor = Color3.fromRGB(10, 12, 18),
        accent = Color3.fromRGB(255, 207, 92),
        accent2 = Color3.fromRGB(157, 123, 255),
        spawn = { x = -60.5, z = 2.5, yaw = 90 },
        entryFromCommunity = { x = -9.6, z = 8.9, yaw = -90 },
        leaderboardKeys = { "Level", "TotalKills", "BattleWins", "BestWave", "StoryClears", "Coins" },
    },
    Lobby = {
        id = "Lobby",
        label = "대기실 · 메인 홀",
        enLabel = "Main Hall",
        -- ROOM.main = { x0:-15, x1:15, z0:-13, z1:17, h:9.2 } (index.html:19515)
        x0 = -15, x1 = 15, z0 = -13, z1 = 17, h = 9.2,
        -- 메인 홀과 이어진 방 (같은 안전 구역): ROOM.weapons · ROOM.duels + 사이 통로
        rooms = {
            Weapons = { x0 = -44, x1 = -14.5, z0 = -10, z1 = 12, h = 7.4 },
            Duels = { x0 = -20, x1 = 20, z0 = -34, z1 = -12.5, h = 10 },
        },
        floorColor = Color3.fromRGB(42, 47, 54),   -- mainFloorTex 바탕 #2a2f36 (index.html:19624)
        wallColor = Color3.fromRGB(43, 51, 61),    -- pal.wall 0x2b333d (index.html:22492) / industrialWallTex #2b323b
        ceilColor = Color3.fromRGB(12, 17, 23),    -- lbCeil 0x0c1117 (index.html:20258)
        accent = Color3.fromRGB(56, 232, 255),     -- 0x38e8ff (pal.accent)
        accent2 = Color3.fromRGB(255, 45, 85),     -- 0xff2d55 (pal.accent2) — 남쪽 벽 스트립
        doorWest = Color3.fromRGB(255, 192, 77),   -- 0xffc04d (서쪽 도어 프레임)
        doorEast = Color3.fromRGB(56, 232, 255),   -- 0x38e8ff (동쪽 도어 프레임)
        doorNorth = Color3.fromRGB(157, 123, 255), -- 0x9d7bff (북쪽 도어 프레임)
        stripeWarm = Color3.fromRGB(255, 242, 220), -- 0xfff2dc 천장 형광등
        -- 문 (index.html:20267~20276): west=x0, z 0..4 (무기 상점 쪽) / east=x1, z 0..4 (연습장 쪽, 실제로 뚫려 있음) / north=z0, x -3..3
        doors = {
            west = { z0 = 0, z1 = 4, h = 5.2 },
            east = { z0 = 0, z1 = 4, h = 5.2 },
            north = { x0 = -3, x1 = 3, h = 5.6 },
        },
        spawn = { x = 0, z = 11.5, yaw = 0 },                    -- lobbyPlayer.pos 초기값 (index.html:19409) — -Z(홀 안쪽)
        entryFromTraining = { x = 13.6, z = 3.0, yaw = 90 },     -- leaveTrainingRoomToHall (index.html:22819) — -X(홀 안쪽)
        entryFromCommunity = { x = -9.6, z = 8.9, yaw = -90 },      -- 커뮤니티 포털에서 돌아오는 지점
        entryFromLot = { x = 0, z = 10.5, yaw = 0 },
    },
    Training = {
        id = "Training",
        label = "사격 연습장",
        enLabel = "Live Fire Range",
        -- ROOM.train = { x0:16, x1:64, z0:-16, z1:28, h:12 } — v7.35 확장 48×44 (index.html:19519)
        x0 = 16, x1 = 64, z0 = -16, z1 = 28, h = 12,
        floorColor = Color3.fromRGB(219, 224, 229), -- trainFloorTex #dbe0e5 (index.html:19712)
        wallColor = Color3.fromRGB(231, 236, 240),  -- lightWallTex #e7ecf0 (index.html:19770)
        ceilColor = Color3.fromRGB(232, 238, 244),  -- lbCeil 0xe8eef4 (index.html:22007)
        accent = Color3.fromRGB(56, 232, 255),      -- 벽 스트립 0x38e8ff (index.html:22012)
        counterColor = Color3.fromRGB(42, 50, 60),  -- 사격 카운터 0x2a323c (index.html:22035)
        coverColor = Color3.fromRGB(57, 66, 77),    -- 엄폐물 0x39424d (index.html:22055)
        coverGlow = Color3.fromRGB(255, 207, 92),   -- 0xffcf5c (index.html:22058)
        laneColor = Color3.fromRGB(58, 68, 79),     -- 레인 낮은 벽 0x3a444f (index.html:22046)
        targetRed = Color3.fromRGB(200, 31, 46),    -- 과녁 빨강 #c81f2e (index.html:19763)
        targetWhite = Color3.fromRGB(244, 246, 248),-- 과녁 흰색 #f4f6f8
        spawn = { x = 18.5, z = 2.0, yaw = -90 },   -- 서쪽 문(x=16, z 0..4) 바로 안쪽, +X(과녁 쪽)을 바라봄
        -- 문: 서쪽 벽 x=x0, z 0..4, 높이 4.8m (lbDoorFrame('x', R.x0, 0, 4, 4.8), index.html:22015)
        door = { z0 = 0, z1 = 4, h = 4.8 },
        -- 사격 카운터 (index.html:22034): x=21, z=4, 크기 1.2 × 1.05 × 24m
        counter = { x = 21, z = 4, w = 1.2, h = 1.05, d = 24 },
        -- 레인 구분 낮은 벽 6개 (index.html:22044): x=24.6, z = -6,-1,4,9,14,19, 크기 5.2 × 1.1 × 0.16m
        lanes = { -6, -1, 4, 9, 14, 19 },
        laneX = 24.6,
        laneSize = { w = 5.2, h = 1.1, d = 0.16 },
        -- 낮은 엄폐물 7개 (index.html:22053): [x, z, w, h, d]
        covers = {
            { 30.5, -9.4, 2.6, 1.15, 1.0 }, { 34.5, 12.4, 2.2, 1.1, 1.0 }, { 40.5, 2.6, 2.4, 1.2, 1.0 },
            { 45.5, 20.2, 2.0, 1.1, 1.0 }, { 52.5, 10.4, 2.4, 1.15, 1.0 }, { 58.5, 17.6, 2.0, 1.1, 1.0 },
            { 50.5, -1.4, 2.2, 1.1, 1.0 },
        },
        -- 기둥 6개 (index.html:22066): [x, z], 0.9 × 12 × 0.9m
        pillars = { { 28.4, -13.4 }, { 28.4, 23.4 }, { 40.2, 23.6 }, { 50.4, 23.4 }, { 62.2, 23.4 }, { 62.2, -13.6 } },
        -- 천장 형광등 4×3 (index.html:22026): lx = x0+6+r*12, lz = z0+7+c*16
        -- 깨지는 과녁 10개 (index.html:22079): { x, z, y(중심 높이) } — 거리 10m~40m
        targets = {
            { x = 28.6, z = -9.2, y = 1.5 }, { x = 31.4, z = 2.4, y = 1.7 }, { x = 33.6, z = 14.4, y = 2.1 },
            { x = 37.2, z = -3.4, y = 1.6 }, { x = 39.6, z = 8.4, y = 2.4 }, { x = 43.2, z = 18.2, y = 1.8 },
            { x = 47.6, z = -9.8, y = 2.5 }, { x = 51.2, z = 3.4, y = 1.7 }, { x = 55.6, z = 14.8, y = 2.5 },
            { x = 60.2, z = -2.6, y = 1.9 },
        },
        targetRadius = 0.62,     -- buildBreakTarget: rt = 0.62 (index.html:22185)
        targetHp = 3,            -- buildBreakTarget: hp: 3 (index.html:22202) — 원본은 한 발만 맞아도 부서진다(trainBreakTarget)
        targetRespawn = 4.2,     -- trainBreakTarget: respawnT = 4.2 (index.html:23090)
        -- 멈춰 있는 적 더미 8개 (index.html:22085): type, x, z
        dummies = {
            { type = "scout", x = 38.0, z = 3.6 }, { type = "scout", x = 45.0, z = -6.6 },
            { type = "gunner", x = 41.0, z = 11.6 }, { type = "gunner", x = 52.0, z = 16.4 },
            { type = "brute", x = 44.4, z = 6.2 }, { type = "brute", x = 48.0, z = -2.8 },
            { type = "brute", x = 57.0, z = 8.4 }, { type = "boss", x = 56.6, z = 21.2 },
        },
        -- buildDummy maxHp (index.html:22193): scout 40 · gunner 85 · brute 160 · boss 900
        dummyHp = { scout = 40, gunner = 85, brute = 160, boss = 900 },
        -- buildDummy scale (index.html:22195): boss 2.35, 나머지 1.0
        dummyScale = { scout = 1.0, gunner = 1.0, brute = 1.0, boss = 2.35 },
        dummyColors = {
            scout = Color3.fromRGB(56, 232, 255),   -- ENEMY_TYPES scout 0x38e8ff (index.html:27808)
            gunner = Color3.fromRGB(157, 123, 255), -- gunner 0x9d7bff
            brute = Color3.fromRGB(255, 90, 61),    -- brute 0xff5a3d
            boss = Color3.fromRGB(255, 209, 102),   -- 보스 테마 색(대표 금색) — MVP 표시용
        },
        dummyRespawn = 2.6,      -- trainDamageDummy: respawnT = 2.6 (index.html:23076)
        -- 거리 표지 (index.html:22096): x, 문구 — z = z0 + 0.8, 높이 8.4m
        distanceSigns = { { x = 28, text = "10M" }, { x = 40, text = "20M" }, { x = 52, text = "30M" }, { x = 62, text = "40M" } },
        -- 2층 플랫폼 (index.html:22050): x=55, z=-10.6, w=9.4, d=6.6, top=3.2
        platform = { x = 55, z = -10.6, w = 9.4, d = 6.6, top = 3.2 },
        rayRange = 90,           -- trainRay 기본 최대 거리 90m (index.html:22928)
    },
    PublicLot = {
        id = "PublicLot",
        label = "공용 공터",
        enLabel = "Public Empty Lot",
        -- PRACTICE_MAP_DEF (index.html:15324): id 'lot' · bounds x60 z60 → 120m × 120m (기본 맵 60×60의 4배)
        cx = 0, cz = 100, halfX = 60, halfZ = 60, height = 12,
        x0 = -60, x1 = 60, z0 = 40, z1 = 160,
        floorColor = Color3.fromRGB(154, 167, 180), -- floorTexture('lot') #9aa7b4 (index.html:13961)
        accent = Color3.fromRGB(127, 232, 255),     -- pal.accent 0x7fe8ff (index.html:15327)
        railColor = Color3.fromRGB(168, 188, 203),  -- pal.metal 0xa8bccb
        fogColor = Color3.fromRGB(12, 28, 40),      -- fog 0x0c1c28
        skyTop = Color3.fromRGB(6, 19, 34),         -- sky.top 0x061322
        skyMid = Color3.fromRGB(46, 111, 143),      -- sky.mid 0x2e6f8f
        skyBot = Color3.fromRGB(194, 228, 239),     -- sky.bot 0xc2e4ef
        boundaryHeight = 5.0,                       -- 외곽 투명 경계 충돌 높이 5m (index.html:16445)
        panelHeight = 3.2,                          -- 외곽 에너지 패널·레일 높이 3.2m (index.html:16427)
        spawn = { x = 0, z = 74, yaw = 180 },       -- 중앙에서 26m 뒤, +Z(중앙)을 바라봄
        spawnRing = { radius = 26, count = 8 },     -- PRACTICE_MAP_DEF.spawnRing = 26 (index.html:15329) — FFA 리스폰 8점
        pvp = true,                                 -- 실시간 다인 FFA (index.html:41905)
        -- 입장 조건: LOT_PUBLIC_MIN_LEVEL = 15, 어드민 통과 (index.html:41925 · 41964)
        minLevel = 15,
        minLevelEnforced = true,                    -- v7.52 전체 이식: 프로필 레벨로 실제 적용 (MapBuilder·ModeService · 어드민 면제)
        rewards = { coins = 0, xp = 0, shards = 0, trophies = 0, leaderboard = 0, story = 0, missions = 0, rangeRecord = 0 },
    },
    PrivateLot = {
        id = "PrivateLot",
        label = "개인 공터",
        enLabel = "Private Empty Lot",
        cx = 140, cz = 100, halfX = 60, halfZ = 60, height = 12,
        x0 = 80, x1 = 200, z0 = 40, z1 = 160,
        floorColor = Color3.fromRGB(154, 167, 180),
        accent = Color3.fromRGB(127, 232, 255),
        railColor = Color3.fromRGB(168, 188, 203),
        boundaryHeight = 5.0,
        panelHeight = 3.2,
        spawn = { x = 140, z = 82, yaw = 180 },     -- 인형(z 108~114) 쪽을 바라봄
        pvp = false,                                -- 개인 공터는 LoB PvP 없음 — 회색 테스트 인형만
        -- 개인 공터 회색 테스트 인형 5개 (index.html:41927)
        dummyCount = 5,
        dummyHp = 120,                              -- LOT_DUMMY_HP = 120 (index.html:41928)
        dummyRespawnTime = 1.6,                     -- hitLotDummy: respawnT = 1.6 (index.html:42448)
        dummyScale = 1.28,                          -- lotSpawnDummies: scale 1.28 (index.html:42423)
        dummyRadius = 0.5,                          -- lotSpawnDummies: radius 0.5
        dummyHitY = 1.92,                           -- lotSpawnDummies: hitY 1.92
        dummyHeadHeight = 2.82,                     -- headHeight 2.82
        dummyHeadR = 0.38,                          -- headR 0.38
        dummyColors = {
            grey = Color3.fromRGB(154, 166, 178),   -- 0x9aa6b2 (index.html:42378)
            dark = Color3.fromRGB(89, 102, 114),    -- 0x596672
            ring = Color3.fromRGB(216, 226, 234),   -- 0xd8e2ea
            ringGlow = Color3.fromRGB(127, 232, 255), -- emissive 0x7fe8ff
        },
        -- 인형 5개 배치 (index.html:41929) — 공터 중심 기준 오프셋(m): (-13,14) (-6.5,10) (0,8) (6.5,10) (13,14)
        dummyOffsets = { { x = -13, z = 14 }, { x = -6.5, z = 10 }, { x = 0, z = 8 }, { x = 6.5, z = 10 }, { x = 13, z = 14 } },
        -- 움직이는 표적(이동 표적 모드): amp 4.2m · speed 0.65 + i*0.13 · phase i*1.15 (index.html:42433)
        dummyMoveAmp = 4.2, dummyMoveSpeed = 0.65, dummyMoveStep = 0.13, dummyMovePhase = 1.15,
        rewards = { coins = 0, xp = 0, shards = 0, trophies = 0, leaderboard = 0, story = 0, missions = 0, rangeRecord = 0 },
    },
}

-- ════════════════════════════════════════════════════════════════════════════
--  5. 발판 · 텔레포트 (원본 대기실 발판: index.html:42040 buildLotPads · 42083)
--     대기실 메인 홀의 공용 공터(6.3, -8.0) · 개인 공터(9.5, -8.0) 발판 위치를 그대로 쓴다.
--     원본은 발판에 닿으면 그 자리에서 바로 입장한다. 이식에서는 세 구역이 같은 Workspace 안의
--     다른 좌표에 있으므로, 발판을 밟으면 해당 구역 스폰으로 순간이동시킨다.
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.PADS = {
    -- ══ 대전 홀 (원본 SOLO_PAD_POS · MULTI_PAD_POS): 올라서면 게임 선택 ══════════════════════════════
    { id = "match-solo-a", zone = "Lobby", x = -13.4, z = -18.9, r = 1.5, color = Color3.fromRGB(56, 232, 255), title = "SOLO 1", sub = "게임 선택", panel = "modes", match = "solo", noSign = true },
    { id = "match-solo-b", zone = "Lobby", x = -6.7, z = -18.9, r = 1.5, color = Color3.fromRGB(56, 232, 255), title = "SOLO 2", sub = "게임 선택", panel = "modes", match = "solo", noSign = true },
    { id = "match-solo-c", zone = "Lobby", x = 6.7, z = -18.9, r = 1.5, color = Color3.fromRGB(56, 232, 255), title = "SOLO 3", sub = "게임 선택", panel = "modes", match = "solo", noSign = true },
    { id = "match-solo-d", zone = "Lobby", x = 13.4, z = -18.9, r = 1.5, color = Color3.fromRGB(56, 232, 255), title = "SOLO 4", sub = "게임 선택", panel = "modes", match = "solo", noSign = true },
    { id = "match-multi-a", zone = "Lobby", x = -15.2, z = -28.9, r = 2.4, color = Color3.fromRGB(157, 123, 255), title = "DUEL 1", sub = "게임 선택", panel = "modes", match = "duel", noSign = true },
    { id = "match-multi-b", zone = "Lobby", x = -7.6, z = -28.9, r = 2.4, color = Color3.fromRGB(255, 138, 61), title = "SURVIVAL 2", sub = "게임 선택", panel = "modes", match = "survival", noSign = true },
    { id = "match-multi-c", zone = "Lobby", x = 7.6, z = -28.9, r = 2.4, color = Color3.fromRGB(255, 138, 61), title = "SURVIVAL 3", sub = "게임 선택", panel = "modes", match = "survival", noSign = true },
    { id = "match-multi-d", zone = "Lobby", x = 15.2, z = -28.9, r = 2.4, color = Color3.fromRGB(157, 123, 255), title = "DUEL 4", sub = "게임 선택", panel = "modes", match = "duel", noSign = true },
    -- 스토리 출격 포털: 대전 홀 안쪽 가운데 (원본은 홈 화면 버튼)
    { id = "lobby-story", zone = "Lobby", x = 0.0, z = -30.6, r = 1.6, color = Color3.fromRGB(255, 45, 85),
      title = "스토리 출격 포털", sub = "4부작 125스테이지 · Lv.10 해금", panel = "story", gate = true, noSign = true },

    -- ══ 메인 홀 (원본 buildLotPads · buildWardrobeBooth · buildFeedbackBooth · buildMissionBoard) ══════
    { id = "lobby-lot-public", zone = "Lobby", x = 6.3, z = -8.0, r = 1.2, color = Color3.fromRGB(56, 232, 255),
      title = "공용 공터", sub = "실시간 대전 · Lv.15+", mode = "public_lot", signStuds = { 8.4, 2.4 } },
    { id = "lobby-lot-private", zone = "Lobby", x = 9.5, z = -8.0, r = 1.2, color = Color3.fromRGB(255, 207, 92),
      title = "개인 공터", sub = "인형 5개 · 자유 연습", mode = "private_lot", signStuds = { 8.4, 2.4 } },
    { id = "lobby-community", zone = "Lobby", x = -12.95, z = 8.9, r = 1.42, color = Color3.fromRGB(157, 123, 255),
      title = "커뮤니티 & 랭킹", sub = "공지 · 자유/피드백 게시판 · 명예의 전당", target = "Community", portal = true, noSign = true },
    { id = "booth-shop", zone = "Lobby", x = -21.5, z = 7.9, r = 1.3, color = Color3.fromRGB(255, 207, 92),
      title = "무기 상점", sub = "총 26종 구매 · 장착", panel = "shop", noSign = true },
    { id = "booth-wardrobe", zone = "Lobby", x = 12.95, z = 8.9, r = 1.42, color = Color3.fromRGB(255, 192, 77),
      title = "옷장", sub = "의상 73벌 구매 · 장착", panel = "wardrobe", noSign = true },
    { id = "booth-missions", zone = "Lobby", x = -8.9, z = -7.0, r = 1.3, color = Color3.fromRGB(255, 209, 102),
      title = "미션 보드", sub = "7일 출석 · 일일 3 · 주간 2 · 배지 8", panel = "missions", noSign = true },
    { id = "booth-leaderboard", zone = "Lobby", x = 13.2, z = -3.1, r = 1.0, color = Color3.fromRGB(255, 138, 61),
      title = "순위표", sub = "명예의 전당 · 6종 TOP 10", panel = "community", tab = "leaderboards", noSign = true },

    -- ══ 목적지에서 대기실로 돌아오는 발판 (사격 연습장은 동쪽 문으로 걸어 들어간다) ═══════════════════════
    { id = "training-lobby", zone = "Training", x = 17.6, z = 6.5, r = 1.42, color = Color3.fromRGB(255, 45, 85),
      title = "대기실로", sub = "메인 홀", target = "Lobby", spawnKey = "entryFromTraining" },
    { id = "public-lobby", zone = "PublicLot", x = 0, z = 66, r = 1.42, color = Color3.fromRGB(255, 45, 85),
      title = "대기실로", sub = "메인 홀", target = "Lobby", spawnKey = "entryFromLot" },
    { id = "private-lobby", zone = "PrivateLot", x = 140, z = 77, r = 1.42, color = Color3.fromRGB(255, 45, 85),
      title = "대기실로", sub = "메인 홀", target = "Lobby", spawnKey = "entryFromLot" },
    { id = "community-lobby", zone = "Community", x = -57.4, z = 6.8, r = 1.42, color = Color3.fromRGB(255, 45, 85),
      title = "대기실로", sub = "메인 홀", target = "Lobby", spawnKey = "entryFromCommunity" },
}
-- 미터 좌표가 구역 안인지 (이어진 방 rooms 포함)
function GameConfig.inZone(zone, x: number, z: number): boolean
    if x >= zone.x0 and x <= zone.x1 and z >= zone.z0 and z <= zone.z1 then return true end
    for _, r in pairs(zone.rooms or {}) do
        if x >= r.x0 and x <= r.x1 and z >= r.z0 and z <= r.z1 then return true end
    end
    return false
end

-- 발판에 닿은 뒤 다시 밟히지 않도록 잠그는 시간(초) — [MVP 값]
GameConfig.PAD_COOLDOWN = 2.0
GameConfig.PAD_SCAN_INTERVAL = 0.12 -- 구역 판정·발판 확인 주기(초) — [MVP 값]

-- 리스폰·순간이동 때 HumanoidRootPart 를 놓는 높이(studs). 바닥(0) 위로 조금 띄워 끼임을 막는다.
-- 엔딩 응원 메시지: 글자 수 · 보관하는 수 · 한 번에 보여 주는 최근 글 수 · 깬 뒤 남길 수 있는 시간(초)
GameConfig.ENDING = { LEN = 200, KEEP = 150, SHOW = 24, TICKET = 900 }
GameConfig.BODY_SCALE = 1.1 -- 플레이어 캐릭터의 몸 크기 (원래 체형의 배수. 눈높이와 맞는 범위도 함께 커진다)
GameConfig.SPAWN_ROOT_Y = 3.6

-- 구역별 리스폰 지점(미터·yaw). 공용 공터는 원(spawnRing 26m) 위 8자리 중 하나를 골라 쓴다 (index.html:15329)
function GameConfig.spawnPoint(zoneId: string, index: number?)
    local Z = GameConfig.ZONES[zoneId]
    if not Z then
        return GameConfig.ZONES.Lobby.spawn
    end
    if zoneId == "PublicLot" and Z.spawnRing then
        local ring = Z.spawnRing
        local i = (index or 0) % ring.count
        local a = (i / ring.count) * math.pi * 2
        local px = Z.cx + math.cos(a) * ring.radius
        local pz = Z.cz + math.sin(a) * ring.radius
        return { x = px, z = pz, yaw = GameConfig.faceYaw(Z.cx - px, Z.cz - pz) }
    end
    return Z.spawn
end

-- ════════════════════════════════════════════════════════════════════════════
--  6. 태그 · 속성 이름 (MapBuilder ↔ CombatService ↔ FPSController 가 공유)
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.FOLDER_NAME = "SFWorld"      -- Workspace 아래 맵 루트 폴더
GameConfig.TAGS = {
    TeleportPad = "SFP_TeleportPad",    -- 텔레포트 발판 트리거 파트
    Dummy = "SFP_Dummy",                -- 회색 인형·연습장 더미의 Head/Body 파트
    Target = "SFP_Target",              -- 연습장 깨지는 과녁 플레이트 파트
    ZoneFloor = "SFP_ZoneFloor",
    Monster = "SFP_Monster",            -- ModeService 몬스터(스카우트·스토커·스피터·디토네이터·거너·드론·브루트·보스)의 Body/Head 파트
    Bot = "SFP_Bot",                    -- AI 대전 봇의 Body/Head 파트
    Ally = "SFP_Ally",                  -- 다인 서바이벌 AI 동료의 Body/Head 파트
}
-- AFK 모드: 30초 동안 입력이 없으면 켜지고, 누적 25분마다 100코인.
--   로블록스가 20분 무입력이면 접속을 끊으므로 연속이 아니라 저장되는 누적 시간으로 센다.
GameConfig.AFK = {
    IDLE_SEC = 30, GOAL_SEC = 25 * 60, COIN = 100,
    ZONES = { Lobby = true, Community = true, Training = true, PrivateLot = true }, -- 전투 모드·공용 공터(PvP) 제외
}

GameConfig.ATTRS = {
    AfkSeconds = "AfkSeconds",          -- Player 속성: 이번 보상까지 쌓인 AFK 초
    MatchWait = "MatchWait",            -- 이 클라에서만 쓰는 표시: 매칭 창이 떠 있다 (AFK 화면이 덮지 않게)
    Built = "Built",                    -- SFWorld: 맵 생성 완료 표시
    PadId = "PadId",
    PadTarget = "PadTarget",            -- 목적지 구역 id
    PadRadius = "PadRadius",            -- 판정 반지름(m)
    DummyIndex = "DummyIndex",          -- 인형 번호 (0-based)
    DummyKind = "DummyKind",            -- "Lot" | "Training"
    DummyHp = "Hp",
    DummyMaxHp = "MaxHp",
    DummyAlive = "Alive",
    TargetIndex = "TargetIndex",
    TargetAlive = "Alive",
    Zone = "Zone",                      -- Player 속성: 현재 구역 id
    IsAdmin = "IsAdmin",                -- Player 속성
    WeaponId = "WeaponId",
    Ammo = "Ammo",
    MagSize = "MagSize",
    Reloading = "Reloading",
    ReloadStart = "ReloadStart",        -- workspace:GetServerTimeNow() 기준 시작 시각
    ReloadEnd = "ReloadEnd",
    Hp = "Hp",
    MaxHp = "MaxHp",
    Kills = "Kills",
    Deaths = "Deaths",
    PadCooldownUntil = "PadCooldownUntil",
    -- v7.52 전체 이식 추가분
    RequestMode = "RequestMode",        -- 대기실 모드 발판을 밟으면 모드 id (ModeService 가 읽고 지운다)
    RequestPanel = "RequestPanel",      -- 상점·옷장·미션보드·순위표 부스 발판을 밟으면 패널 id (UIController 가 읽고 지운다)
    RequestNonce = "RequestNonce",      -- 같은 발판을 다시 밟아도 반응하도록 올라가는 번호
    InMode = "InMode",                  -- ModeService: 지금 전투 아레나 안에 있는지
    ModeId = "ModeId",                  -- ModeService: 현재 플레이 모드 id (battle·bot_duel·survival_solo·survival_multi·story·range)
    ArenaId = "ArenaId",                -- 현재 서 있는 아레나 id (neon… · story_<행성 id>)
    Coins = "Coins",
    Level = "Level",
    Xp = "Xp",
    XpNeed = "XpNeed",
    -- v7.52 로블록스 퀄리티 업그레이드
    Sliding = "Sliding",              -- 슬라이드/대시 중인지 (서버 권한)
    SlideReady = "SlideReady",        -- 슬라이드 재사용 가능 시각 (workspace:GetServerTimeNow() 기준)
    SlideCooldown = "SlideCooldown",  -- 슬라이드 쿨다운 길이(초)
    PrepUntil = "PrepUntil",          -- 출격 연출·카운트다운이 끝나는 서버 시각 (0 = 전투 중) — 그동안 이동·사격 잠금
    Sprinting = "Sprinting",          -- 지금 달리는 속도인지 (서버 권한)
    SprintLock = "SprintLock",        -- 달리기 고정을 켠 사람 (설정에 저장)
    FloatOff = "FloatOff",            -- 설정에서 우주 유영을 끈 사람 (다른 사람 화면에서도 걷는 모습으로 보인다)
    GunLv = "GunLv",                  -- 이번 판의 총 강화 단계
    HpLv = "HpLv",                    -- 이번 판의 체력 강화 단계
    PendingRevive = "PendingRevive",  -- PvE 부활 대기 중 (서버 권한 — 그동안 사격·슬라이드·재장전 차단)
}

-- ════════════════════════════════════════════════════════════════════════════
--  6-1. 안전 구역 (v7.53) — 대기실 · 커뮤니티 & 명예의 전당
--     이 구역에서는 서버(CombatService)와 클라이언트(FPSController) 둘 다 사격·재장전·
--     피해·특수 효과를 완전히 차단한다. 그 밖의 구역(연습장·공터·모든 전투 아레나)에서는
--     들어가는 즉시 정상 사격할 수 있다.
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.SAFE_ZONES = {
    Lobby = true,      -- 대기실 메인 홀
    Community = true,  -- 커뮤니티 & 명예의 전당 룸
}
-- 경기 시작 연출: 맵 로딩을 기다리는 최대 시간 → 2D 워프 비행 + 강하(초) → 카운트다운(초)
GameConfig.DROP = { LOAD = 6, FLIGHT = 4.2, FALL = 1.1, COUNT = 5 } -- FALL 은 FLIGHT 의 마지막 부분
function GameConfig.isSafeZone(zoneId: string?): boolean
    return zoneId ~= nil and GameConfig.SAFE_ZONES[zoneId] == true
end

-- ════════════════════════════════════════════════════════════════════════════
--  6-2. 첫 접속 튜토리얼 (v7.53 온보딩)
--     묻는 창 → 훈련장에서 조작 6가지 → 적 3마리 → 로비 · 완료 보상은 처음 한 번만 (건너뛰어도 같은 보상)
-- ════════════════════════════════════════════════════════════════════════════
-- 폭발에 밀려나기 (T33): 닿는 거리(m) · 속도(studs/s) · 이 높이(m) 위에서는 더 띄우지 않는다
GameConfig.BLAST = { REACH = 6, SELF_UP = 96, SELF_OUT = 44, HIT_UP = 42, HIT_OUT = 62, ENEMY_OUT = 62, BOSS_MULT = 0.2, MAX_HEIGHT = 14 }

-- 대기실 우주 유영 (client/LobbyFloat): 뜨는 높이 · 둥실거림(studs) · 출발/정지 관성(클수록 빨리) · 보이는 거리
GameConfig.LOBBY_FLOAT = { LIFT = 0.95, BOB = 0.22, ACCEL = 5.5, BRAKE = 4.2, VIEW = 160,
    RISE_G = 0.5, FALL_G = 0.2, FLIP = 0.74 } -- 점프: 오를 때·내릴 때 중력 배율, 공중제비 한 바퀴 시간(초)

-- 우주 유영 위아래 이동 (안전 구역 전용 · studs/초). 점프를 길게 = 떠오르기, Shift · ▼ = 내려오기, 손을 떼면 SINK 로 천천히 가라앉는다
GameConfig.LOBBY_SWIM = { VSPEED = 13, VACCEL = 30, SINK = 1.2, HOLD = 0.26, CEIL_MARGIN = 5, ACCEL = 2.6, BRAKE = 1.5 }

GameConfig.TUTORIAL = {
    MOVE = 15,           -- 걸을 거리 합계 (m)
    LOOK = 4,            -- 시선을 돌릴 각도 합계 (rad)
    SPRINT = 2.5,        -- 달릴 시간 (초)
    JUMPS = 3,
    SLIDES = 2,
    SHOTS = 20,          -- 자유 사격 발수
    AIM_SHOTS = 8,       -- 조준한 채 쏠 발수
    FLY = 2,             -- 보는 쪽으로 날 시간 (초)
    ENEMIES = 5,         -- 마지막 쉬운 웨이브의 적 수
    COMPLETE_COIN = 150, -- 첫 완료 · 건너뛰기 보상 (계정당 1회)
}

-- ════════════════════════════════════════════════════════════════════════════
--  7. 빈 공터 보상 0 규칙 (index.html:41905 · 8515 · 9212 · 10127)
--     코인 · XP · 강화 파편 · 트로피 · 리더보드 · 스토리 · 일일/주간 미션 · 사격장 기록 어디에도 집계하지 않는다.
--     (MVP에는 저장 자체가 없지만, 규칙을 값으로 남겨 다음 단계의 DataStore 코드가 이 표를 따른다)
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.LOT_NO_REWARDS = true

-- ════════════════════════════════════════════════════════════════════════════
--  8. 레벨 · 경험치 · 코인 (v7.3 · v7.33 — index.html:8500~8536)
--     처치 +15 · 웨이브 클리어 +25 · 매치 완주 +30 · 승리 +80
--     필요 XP = 80 + (레벨-1)*40 · 레벨업 보너스 코인 = coinGain(레벨*50)
--     게임에서 버는 코인은 모두 50% (COIN_RATE 0.5) — 상점 가격·보유 코인은 그대로
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.PROGRESSION = {
    XP_KILL = 15,
    XP_WAVE = 25,
    XP_MATCH = 30,
    XP_WIN = 80,
    COIN_RATE = 0.5,
    START_LEVEL = 1,
    START_COINS = 0,
}

function GameConfig.xpNeedFor(level)
    level = math.max(1, math.floor((level or 1) + 0.5))
    return 80 + (level - 1) * 40
end

-- 원본 coinGain (index.html:8504): Math.max(0, Math.round(n * COIN_RATE))
function GameConfig.coinGain(n)
    return math.max(0, math.floor((tonumber(n) or 0) * GameConfig.PROGRESSION.COIN_RATE + 0.5))
end

-- 레벨업 보너스 코인 = coinGain(레벨 * 50) (index.html:8529)
function GameConfig.levelUpBonus(newLevel)
    return GameConfig.coinGain(newLevel * 50)
end

-- ════════════════════════════════════════════════════════════════════════════
--  9. 인게임 에너지 업그레이드 (index.html:38116~38164)
--     단가 = 50 + ⌊유저 레벨/25⌋×25  (Lv1~24 50₵ · 25~49 75₵ · 50~74 100₵ …) — 총·체력 공통
--     총 업그레이드: 피해 ×(1 + 0.18 × gunLv) · 체력 업그레이드: 최대 HP +30, 현재 HP +45(최대까지)
--     Modes.upgradeCost(level) 와 같은 식이다 (검증 스크립트가 둘이 같은지 확인)
-- ════════════════════════════════════════════════════════════════════════════
GameConfig.UPGRADE = {
    BASE_COST = 50,
    LV_STEP = 25,
    STEP_COST = 25,
    GUN_DMG_PER_LV = 0.18,
    HP_ADD = 30,
    HP_HEAL = 45,
}

function GameConfig.upgradeCost(level)
    return 50 + math.floor((level or 1) / 25) * 25
end

return GameConfig
