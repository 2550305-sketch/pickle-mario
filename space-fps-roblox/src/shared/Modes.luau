--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Modes (ModuleScript, ReplicatedStorage.Shared)
--  원본: 2550305-sketch/pickle-mario  fps/index.html  (Space FPS v7.52, 2026-12-22)
--    · MAPS          index.html:14736 — 전투 맵 7개 (neon · yard · core · castle · desert · snow · rooftop)
--    · LOT           index.html:15324 — 빈 공터 (120×120m · 보상 없음 · PRACTICE_MAP_DEF)
--    · DIFFS/DIFF_INFO/RANGE_DIFFS — 난이도 3개 (easy·normal·hard)
--    · MODE_INFO     index.html:18064 — 원본 모드 이름표 (range·battle·survival·bot_duel·online_duel·story·practice)
--    · ENEMIES       index.html:27807 — 몬스터 7종(scout·brute·gunner·stalker·spitter·detonator·drone) + boss
--    · MAP_BOSSES    index.html:29117 — 맵별 보스 7종
--    · DUEL_*        index.html:33205 — AI 대전 (DUEL_TARGET_KILLS=10 · DUEL_TIME=180초 · 1v1/2v2/3인/4인)
--    · SURV_*        index.html:32824 — 서바이벌 (20초마다 위험도 +1 · 목숨 3 · 관전 부활 15초 · 다운 부활 20초)
--    · basicEnemyFor / survivalTypeFor / beginWave 수치 — index.html:29046~29091 · 32825~32831 그대로
-- ============================================================================

local Modes = {}

-- ── 전투 맵 7개 (MAP_DEFS) ─────────────────────────────────────────────────────
Modes.MAPS = {
    { id = "neon", name = "네온 사이버 아레나", nameEn = "Neon Cyber Arena", short = "아레나", shortEn = "Arena", hint = "보랏빛 네온 · 기둥과 2층 플랫폼", bounds = { x = 30, z = 30 }, fog = { color = 0x70d18, near = 26, far = 96 }, sky = { top = 0x2040c, mid = 0x16375f, bot = 0x1b1436 }, style = "neon", pal = { wall = 0x27405f, crate = 0x1b2b46, accent = 0x38e8ff, accent2 = 0xff3d7f, metal = 0x33475f }, hemi = { 10474751, 1054758, 2 }, dir = { color = 0xdff1ff, i = 2.6, pos = { 18, 30, 14 } }, points = { { 3729663, 42, 44, -14, 7, -12 }, { 16727423, 36, 44, 15, 7, 13 } }, spawnRing = 26, targetSpread = 18 },
    { id = "yard", name = "컨테이너 야드", nameEn = "Container Yard", short = "야드", shortEn = "Yard", hint = "노을빛 항만 · 컨테이너 미로와 상부 통로", bounds = { x = 32, z = 24 }, fog = { color = 0x3a2418, near = 24, far = 92 }, sky = { top = 0x241030, mid = 0xb0562a, bot = 0x4a2414 }, style = "neon", pal = { wall = 0x4a3a2a, crate = 0x4a3626, accent = 0xffb35c, accent2 = 0xff5d3d, metal = 0x5a4632 }, hemi = { 16766632, 2364942, 1.95 }, dir = { color = 0xffc98a, i = 2.7, pos = { -20, 26, 16 } }, points = { { 16752717, 46, 44, -10, 8, 10 }, { 5087231, 28, 44, 16, 8, -14 } }, spawnRing = 27, targetSpread = 17 },
    { id = "core", name = "스페이스 코어", nameEn = "Space Core", short = "코어", shortEn = "Core", hint = "심우주 정거장 · 중앙 에너지 코어와 환형 통로", bounds = { x = 26, z = 26, circle = 26 }, fog = { color = 0x31018, near = 26, far = 100 }, sky = { top = 0x30a, mid = 0xa3a4a, bot = 0x61a24 }, style = "neon", pal = { wall = 0x1d4653, crate = 0x123038, accent = 0x4dffd0, accent2 = 0x9d7bff, metal = 0x2a5560 }, hemi = { 11069695, 200728, 1.9 }, dir = { color = 0xdafcff, i = 2.4, pos = { 10, 32, 10 } }, points = { { 5111760, 46, 50, 0, 8, 0 }, { 10320895, 34, 44, -14, 6, 12 } }, spawnRing = 23, targetSpread = 15 },
    { id = "castle", name = "중세 성", nameEn = "Medieval Castle", short = "캐슬", shortEn = "Castle", hint = "황혼의 성벽 · 성탑·돌기둥·성벽 경사로", bounds = { x = 33, z = 27 }, fog = { color = 0x2b2740, near = 22, far = 96 }, sky = { top = 0x161a3c, mid = 0x6b4a72, bot = 0x33263c }, style = "stone", pal = { wall = 0x74737c, crate = 0x5c5142, accent = 0xffb35c, accent2 = 0xb46bff, metal = 0x8a8a92 }, hemi = { 14207231, 2365998, 1.8 }, dir = { color = 0xffd9a8, i = 2.5, pos = { -22, 30, 18 } }, points = { { 16753221, 40, 42, -16, 6, -16 }, { 16742989, 30, 40, 16, 6, 14 }, { 11824127, 24, 36, 0, 9, 8 } }, spawnRing = 26, targetSpread = 17 },
    { id = "desert", name = "사막 유적", nameEn = "Desert Ruins", short = "사막", shortEn = "Desert", hint = "사암 신전 · 오벨리스크·모래 언덕 경사로", bounds = { x = 33, z = 26 }, fog = { color = 0xbf9a6a, near = 30, far = 120 }, sky = { top = 0x2f6ba8, mid = 0xe0a463, bot = 0xc79a6a }, style = "sand", pal = { wall = 0xc9a271, crate = 0x9a7648, accent = 0xffd25c, accent2 = 0x4fc8e0, metal = 0xb08a5c }, hemi = { 16771003, 7031336, 2.15 }, dir = { color = 0xfff0cc, i = 3.1, pos = { 16, 34, -12 } }, points = { { 16765532, 48, 50, -12, 8, 8 }, { 16771504, 30, 46, 12, 9, -10 } }, spawnRing = 25, targetSpread = 16 },
    { id = "snow", name = "설원 기지", nameEn = "Snow Base", short = "설원", shortEn = "Snow", hint = "눈보라 기지 · 얼음 바위·벙커·전망대 경사로", bounds = { x = 32, z = 26 }, fog = { color = 0xd2e3f4, near = 18, far = 88 }, sky = { top = 0x2a5f8f, mid = 0x9fc6e2, bot = 0xe4eefa }, style = "ice", pal = { wall = 0x9db4c9, crate = 0x8fa8bd, accent = 0x7fe8ff, accent2 = 0xffffff, metal = 0xb8ccdc }, hemi = { 15267071, 8230314, 2.35 }, dir = { color = 0xf4fbff, i = 2.2, pos = { 12, 30, 16 } }, points = { { 10478591, 40, 44, -14, 7, -10 }, { 9419007, 30, 42, 14, 8, 12 } }, spawnRing = 25, targetSpread = 16 },
    { id = "rooftop", name = "빌딩 옥상", nameEn = "Rooftop", short = "옥상", shortEn = "Roof", hint = "야경 스카이라인 · 환기구·물탱크·고가 경사로", bounds = { x = 30, z = 24 }, fog = { color = 0x141a28, near = 26, far = 108 }, sky = { top = 0x5060f, mid = 0x27305c, bot = 0x3a2240 }, style = "concrete", pal = { wall = 0x3a4553, crate = 0x4a5260, accent = 0xffa04d, accent2 = 0x38e8ff, metal = 0x6a7684 }, hemi = { 10467560, 1185316, 1.85 }, dir = { color = 0xcfd9ff, i = 2.3, pos = { -18, 30, 14 } }, points = { { 16752717, 44, 44, -12, 7, 12 }, { 5224703, 34, 44, 14, 7, -12 } }, spawnRing = 24, targetSpread = 16 },
}

Modes.LOT = { id = "lot", name = "빈 공터", short = "공터", hint = "완전히 빈 평지 · 보상 없음", practice = true, bounds = { x = 60, z = 60 }, fog = { color = 0xc1c28, near = 60, far = 230 }, sky = { top = 0x61322, mid = 0x2e6f8f, bot = 0xc2e4ef }, style = "lot", pal = { wall = 0x8fa6ba, crate = 0x8fa8bd, accent = 0x7fe8ff, accent2 = 0xffffff, metal = 0xa8bccb }, hemi = { 15398655, 8230314, 2.25 }, dir = { color = 0xf4fbff, i = 2.5, pos = { 40, 70, 30 } }, points = {}, spawnRing = 26, targetSpread = 20 }

Modes.MAP_BY_ID = {}
for _, mp in ipairs(Modes.MAPS) do
    Modes.MAP_BY_ID[mp.id] = mp
end
function Modes.mapById(id)
    return Modes.MAP_BY_ID[id] or Modes.MAPS[1]
end

-- ── 난이도 3개 ────────────────────────────────────────────────────────────────
Modes.DIFFS = { easy = { label = "쉬움", hp = 0.78, speed = 0.9, dmg = 0.7, money = 0.8, spawn = 0.85 }, normal = { label = "보통", hp = 1, speed = 1, dmg = 1, money = 1, spawn = 1 }, hard = { label = "어려움", hp = 1.3, speed = 1.12, dmg = 1.35, money = 1.4, spawn = 1.18 } }
Modes.DIFF_ORDER = { "easy", "normal", "hard" }
Modes.DIFF_INFO = { easy = { en = "Easy", desc = "좀 쉽게 · 보상 ×0.8", enDesc = "Lighter fight · ×0.8 rewards", color = "#4dff9e", icon = "check" }, normal = { en = "Normal", desc = "적당히 어렵게 · 보상 ×1.0", enDesc = "Balanced · ×1.0 rewards", color = "#38e8ff", icon = "grid" }, hard = { en = "Hard", desc = "좀 많이 어렵게 · 보상 ×1.4", enDesc = "Much harder · ×1.4 rewards", color = "#ff5d7f", icon = "hazard" } }
Modes.RANGE_DIFFS = { easy = { scale = 1.25, speed = 0.65, movePct = 20, amp = 0.7, tipKo = "쉬움 · 과녁이 크고 천천히 움직여요", tipEn = "Easy · bigger targets, slower movement" }, normal = { scale = 1, speed = 1, movePct = 34, amp = 1, tipKo = "보통 · 기본 크기와 속도", tipEn = "Normal · default size and speed" }, hard = { scale = 0.72, speed = 1.55, movePct = 100, amp = 1.55, tipKo = "어려움 · 과녁이 작고 빠르게 움직여요", tipEn = "Hard · smaller targets, faster movement" } }
function Modes.diff(id)
    return Modes.DIFFS[id] or Modes.DIFFS.normal
end

-- ── 원본 모드 이름표 ───────────────────────────────────────────────────────────
Modes.INFO = { range = { label = "사격장", en = "RANGE", icon = "aim" }, battle = { label = "배틀", en = "BATTLE", icon = "wave" }, survival = { label = "서바이벌", en = "SURVIVAL", icon = "hazard" }, bot_duel = { label = "AI 봇 대전", en = "BOT DUEL", icon = "drone" }, online_duel = { label = "온라인 대전", en = "ONLINE DUEL", icon = "network" }, story = { label = "스토리", en = "STORY", icon = "rank" }, practice = { label = "빈 공터", en = "EMPTY LOT", icon = "aim" } }

-- ── 이식에서 고를 수 있는 플레이 모드 (발판·빠른 버튼이 연다) ───────────────────
--   base = 원본 G.mode 값. survival 는 혼자(solo=true)/동료 2명(다인)으로 나눈다.
Modes.PLAY_MODES = {
    { id = "range", label = "사격장", en = "RANGE", base = "range", desc = "60초 · 과녁 · 난이도별 크기/속도 (보상: 기록·미션)", arena = "neon", xp = true },
    { id = "battle", label = "배틀", en = "BATTLE", base = "battle", desc = "웨이브 생존 · 5웨이브마다 보스 · 코인/XP 보상", arena = "neon", xp = true },
    { id = "bot_duel", label = "AI 대전", en = "BOT DUEL", base = "bot_duel", desc = "1대1/2대2 · 먼저 10킬 또는 3분 · 승리 +80XP", arena = "neon", xp = true },
    { id = "survival_solo", label = "솔로 서바이벌", en = "SOLO SURVIVAL", base = "survival", solo = true, desc = "무한 웨이브 · 목숨 3 · 20초마다 위험도 상승", arena = "neon", xp = true },
    { id = "survival_multi", label = "다인 서바이벌", en = "CO-OP SURVIVAL", base = "survival", solo = false, desc = "무한 웨이브 · AI 동료 2명과 함께", arena = "neon", xp = true },
    { id = "story", label = "스토리", en = "STORY", base = "story", desc = "4부작 25행성 125스테이지 · Lv.10 해금", arena = "neon", xp = true },
    { id = "public_lot", label = "공용 공터", en = "PUBLIC LOT", base = "practice", lot = "public", desc = "실시간 FFA · 보상 0 · Lv.15+", arena = "lot", xp = false },
    { id = "private_lot", label = "개인 공터", en = "PRIVATE LOT", base = "practice", lot = "private", desc = "회색 인형 5개 · 보상 0", arena = "lot", xp = false },
}
Modes.PLAY_BY_ID = {}
for _, pm in ipairs(Modes.PLAY_MODES) do
    Modes.PLAY_BY_ID[pm.id] = pm
end
-- 튜토리얼 훈련장 (게임 선택 목록에는 나오지 않는다)
Modes.PLAY_BY_ID.tutorial = { id = "tutorial", label = "튜토리얼", en = "TUTORIAL", base = "tutorial", arena = "tutorial", xp = false }
Modes.TUTORIAL_MAP = { id = "tutorial", name = "훈련장", bounds = { x = 15, z = 20 }, pal = { crate = 0x2c3e58, wall = 0x34465f, metal = 0x4a6282, accent = 0x38e8ff, accent2 = 0x4dff9e } }
function Modes.playMode(id)
    return Modes.PLAY_BY_ID[id]
end

-- ── 몬스터 7종 + 보스 (ENEMY_TYPES) ────────────────────────────────────────────
Modes.ENEMIES = {
    scout = { hp = 38, speed = 3.3, dmg = 7, atkCd = 1.15, range = 2.3, radius = 0.52, hitY = 1.12, headHeight = 1.52, headR = 0.24, color = 0x38e8ff, gold = 9, money = 8 },
    brute = { hp = 155, speed = 1.62, dmg = 17, atkCd = 1.55, range = 2.7, radius = 0.7, hitY = 1.2, headHeight = 2, headR = 0.3, color = 0xff5a3d, gold = 16, money = 15 },
    gunner = { hp = 82, speed = 1.55, dmg = 12, atkCd = 2.3, range = 25, radius = 0.6, hitY = 1.1, headHeight = 1.82, headR = 0.26, color = 0x9d7bff, ranged = true, gold = 14, money = 13 },
    stalker = { hp = 54, speed = 4.35, dmg = 9, atkCd = 0.85, range = 2.1, radius = 0.5, hitY = 0.78, headHeight = 1.02, headR = 0.26, color = 0xff5d7f, gold = 11, money = 10, lunge = true },
    spitter = { hp = 74, speed = 1.72, dmg = 11, atkCd = 2.1, range = 22, radius = 0.62, hitY = 1.05, headHeight = 1.62, headR = 0.3, color = 0x9dff5c, ranged = true, projColor = 0x9dff5c, projSpeed = 15, gold = 15, money = 14 },
    detonator = { hp = 58, speed = 3.05, dmg = 26, atkCd = 1, range = 2.5, radius = 0.55, hitY = 0.95, headHeight = 1.42, headR = 0.26, color = 0xffb03a, gold = 13, money = 12, explode = 3.6 },
    drone = { hp = 66, speed = 3.4, dmg = 10, atkCd = 1.9, range = 34, radius = 0.62, hitY = 1.15, headHeight = 1.5, headR = 0.34, color = 0xffd166, glow = 0x7df9ff, ranged = true, flying = true, hover = 1.9, hoverAbove = 1.5, keep = 10.5, projColor = 0xffd166, projSpeed = 24, gold = 16, money = 15 },
    boss = { hp = 620, speed = 2, dmg = 20, atkCd = 2.4, range = 42, radius = 1.5, hitY = 2.7, headHeight = 4.3, headR = 0.55, color = 0xff2d55, ranged = true, gold = 150, money = 280 },
}
-- 보스 체력 배율 (사용자 요청: 기본 총 한 탄창 570 피해에 절반 넘게 깎이지 않게). 10-5 최종 보스는 따로 정한 체력을 쓴다
Modes.BOSS_HP_K = { story = 3.2, storyLast = 4.3, other = 1.6 }
Modes.ENEMY_ORDER = { "scout", "stalker", "spitter", "detonator", "gunner", "drone", "brute", "boss" }
function Modes.enemy(name)
    return Modes.ENEMIES[name] or Modes.ENEMIES.scout
end

-- ── 맵별 보스 7종 (MAP_BOSSES) ──────────────────────────────────────────────────
Modes.MAP_BOSSES = {
    neon = { name = "NEON SHOGUN", ko = "네온 쇼군", title = "HOLOGRAM BLADE", style = "hologram", pattern = "blink", accent = 0x38e8ff, glow = 0xff3df0, core = 0xd8ffff, suit = 0x14203a, plate = 0x1f5a7a, pants = 0xd1626, intro = { kind = "holo", dur = 3.6, sub = "HOLOGRAM DESCENT", tag = "HOLOGRAM BOSS" } },
    yard = { name = "CRANE TITAN", ko = "크레인 타이탄", title = "CONTAINER COLOSSUS", style = "crate", pattern = "slam", accent = 0xffb35c, glow = 0xff6a2d, core = 0xffd166, suit = 0x3a2a1a, plate = 0x6b4a26, pants = 0x241a10, intro = { kind = "drop", dur = 3.8, sub = "CONTAINER DROP", tag = "HEAVY BOSS" } },
    core = { name = "VOID WARDEN", ko = "보이드 워든", title = "CORE GUARDIAN", style = "orbit", pattern = "pull", accent = 0x9d7bff, glow = 0x38e8ff, core = 0x9dffff, suit = 0x181430, plate = 0x3a2a6a, pants = 0x100c20, intro = { kind = "portal", dur = 3.5, sub = "VOID GATE OPEN", tag = "CORE BOSS" } },
    castle = { name = "NECRO LORD", ko = "네크로 로드", title = "CURSED SOVEREIGN", style = "robe", pattern = "summon", accent = 0xb46bff, glow = 0x6dffb0, core = 0xd6ff8a, suit = 0x1a1424, plate = 0x2e2440, pants = 0x120d1a, intro = { kind = "magic", dur = 3.9, sub = "CURSED RITUAL", tag = "UNDEAD BOSS" } },
    desert = { name = "DUNE PHARAOH", ko = "던 파라오", title = "SAND EMPEROR", style = "sand", pattern = "sandstorm", accent = 0xffd25c, glow = 0xff9a2d, core = 0xfff0a8, suit = 0x6b5432, plate = 0xc9a271, pants = 0x4a3a22, intro = { kind = "sand", dur = 3.7, sub = "SANDSTORM AWAKENS", tag = "DESERT BOSS" } },
    snow = { name = "FROST BEHEMOTH", ko = "프로스트 베히모스", title = "GLACIER TERROR", style = "ice", pattern = "breath", accent = 0x9fe3ff, glow = 0x4d9fff, core = 0xe8fbff, suit = 0x2a4054, plate = 0x6d90ab, pants = 0x16242f, intro = { kind = "ice", dur = 3.7, sub = "GLACIER BREAK", tag = "FROST BOSS" } },
    rooftop = { name = "SKY REAPER", ko = "스카이 리퍼", title = "NIGHT PREDATOR", style = "wing", pattern = "dive", accent = 0xff3d7f, glow = 0xff9a3d, core = 0xffe0a0, suit = 0x241018, plate = 0x4a2230, pants = 0x140a0e, intro = { kind = "swoop", dur = 3.6, sub = "NIGHT STRIKE", tag = "AERIAL BOSS" } },
}
function Modes.bossForMap(mapId)
    return Modes.MAP_BOSSES[mapId] or Modes.MAP_BOSSES.neon
end

-- ── AI 대전 · 서바이벌 상수 ─────────────────────────────────────────────────────
Modes.DUEL = {
    OPTS = { ["1v1"] = { n = 2, teams = false, label = "1대1" }, ["2v2"] = { n = 4, teams = true, label = "2대2" }, ffa3 = { n = 3, teams = false, label = "3인 난투" }, ffa4 = { n = 4, teams = false, label = "4인 난투" } },
    TARGET_KILLS = 10,
    TIME = 180,
    COLORS = { 3729663, 16734781, 10320895, 5111710 },
    BOT_NAMES = { "네온", "블레이즈", "바이퍼", "고스트" },
    BOT_OUTFITS = {
        { hat = "hat_combat", top = "top_tactical", bottom = "bottom_tactical" },
        { hat = "hat_ninja", top = "top_cyber", bottom = "bottom_cyber" },
        { hat = "hat_visor", top = "top_neon", bottom = "bottom_glow" },
        { hat = "hat_viking", top = "top_leather", bottom = "bottom_leather" },
    },
}
Modes.SURVIVAL = {
    WAVE_SECONDS = 20,
    LIVES = 3,
    SPECTATE = 15,
    REVIVE_TIME = 20,
    REVIVE_GRACE = 2,
}
Modes.RISK_NAMES = { "안정", "주의", "위험", "심각", "재앙", "지옥" }
function Modes.survivalRiskLabel(wave)
    local i = math.min(#Modes.RISK_NAMES, math.floor((wave - 1) / 3)) + 1
    return Modes.RISK_NAMES[i]
end

Modes.SHOP_SORTS = { { id = "default", ko = "기본순", en = "Default" }, { id = "priceAsc", ko = "낮은 가격순", en = "Price: Low" }, { id = "priceDesc", ko = "높은 가격순", en = "Price: High" }, { id = "owned", ko = "보유순", en = "Owned" } }

-- ── 웨이브 구성 (index.html:29046 basicEnemyFor · 29052 beginWave) ───────────────
function Modes.basicEnemyFor(wave, i)
    local roll = (i * 37 + wave * 11 + 7) % 100
    if wave <= 1 then return roll < 62 and "scout" or "stalker" end
    if wave == 2 then
        if roll < 34 then return "scout" elseif roll < 58 then return "stalker" elseif roll < 78 then return "spitter" elseif roll < 92 then return "detonator" else return "drone" end
    end
    if wave == 3 then
        if roll < 24 then return "scout" elseif roll < 42 then return "stalker" elseif roll < 58 then return "spitter" elseif roll < 72 then return "detonator" elseif roll < 88 then return "gunner" elseif roll < 96 then return "drone" else return "brute" end
    end
    if roll < 18 then return "scout" elseif roll < 34 then return "stalker" elseif roll < 50 then return "spitter" elseif roll < 64 then return "detonator" elseif roll < 78 then return "gunner" elseif roll < 90 then return "drone" else return "brute" end
end

-- beginWave(n) 이 만드는 대기열 { {t=초, type=...} , ... } (diff.spawn 반영)
function Modes.waveSpawns(n, diffSpawn)
    n = math.max(1, n or 1)
    diffSpawn = diffSpawn or 1
    local bossWave = (n % 5) == 0
    local total
    if bossWave then total = math.min(12, 4 + math.floor(n * 0.7 + 0.5)) else total = math.min(24, 3 + math.floor(n * 1.7 + 0.5)) end
    local out = {}
    for i = 0, total - 1 do
        out[#out + 1] = { t = 0.15 + i * 0.34 * (1 / diffSpawn), type = Modes.basicEnemyFor(n, i) }
    end
    if bossWave then out[#out + 1] = { t = 1.6, type = "boss" } end
    return out, bossWave, total
end

-- survivalTypeFor(wave, r) — r 은 0~1 난수 (index.html:32825)
function Modes.survivalTypeFor(wave, r)
    if wave >= 8 then
        if r < 0.24 then return "brute" elseif r < 0.44 then return "gunner" elseif r < 0.58 then return "stalker" elseif r < 0.70 then return "spitter" elseif r < 0.82 then return "detonator" else return "scout" end
    elseif wave >= 4 then
        if r < 0.18 then return "brute" elseif r < 0.36 then return "gunner" elseif r < 0.52 then return "stalker" elseif r < 0.66 then return "spitter" elseif r < 0.78 then return "detonator" else return "scout" end
    elseif wave >= 2 then
        if r < 0.18 then return "gunner" elseif r < 0.42 then return "stalker" elseif r < 0.58 then return "spitter" elseif r < 0.70 then return "detonator" else return "scout" end
    end
    return r < 0.68 and "scout" or "stalker"
end

-- 에너지 업그레이드 단가 (index.html:38119 upgradeCost) — 50 + floor(level/25)*25
function Modes.upgradeCost(level)
    return 50 + math.floor((level or 1) / 25) * 25
end

return Modes
