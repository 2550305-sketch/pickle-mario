--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Weapons (ModuleScript, ReplicatedStorage.Shared)
--  원본: 2550305-sketch/pickle-mario  fps/index.html  (Space FPS v7.52, 2026-12-22)
--    · WEAPONS       index.html:10777~10985 — 기본 1종(ar) + 상점 25종 = 26종
--    · ADMIN_WEAPON  index.html:7000~7008   — 어드민 전용 "sovereign" (소버린 오메가)
--    · STORY_WEAPON  index.html:7016~7027   — 스토리 4 클리어 비밀 무기 "singularity" (오버로드 멸망포)
--  스탯은 원본 값을 하나도 바꾸지 않고 그대로 옮겼다.
--  단위: dmg=탄환 1발 피해(산탄은 펠릿당) · rpm=분당 발사 수 · spread=라디안 · reload=초
--        splash = 폭발 반경(m) · range = 사거리 제한(m, 화염·산성) · speed = 탄속(m/s, 원본 기준)
-- ============================================================================

local Weapons = {}

local function C(hex)
    return Color3.fromRGB(bit32.band(bit32.rshift(hex, 16), 0xFF), bit32.band(bit32.rshift(hex, 8), 0xFF), bit32.band(hex, 0xFF))
end

-- ── 무기 28종 (원본 순서 = index.html 의 WEAPONS 배열 순서, 마지막에 ADMIN·STORY) ─────────────
local LIST = {
    {
        id = "ar", name = "펄스 돌격소총", enName = "Pulse Rifle", tag = "기본", price = 0,
        dmg = 19, rpm = 620, pellets = 1, spread = 0.011, mag = 30, reload = 1.45,
        mode = "auto", color = C(0x38e8ff), glow = C(0x7df9ff), recoil = 0.009, sound = "ar", slot = 0,
        desc = "균형형 주력 소총",
        stats = { 0.62, 0.62, 0.8 },
    },
    {
        id = "shotgun", name = "네온 샷건", enName = "Neon Shotgun", tag = "근접", price = 1700,
        dmg = 11, rpm = 95, pellets = 7, spread = 0.075, mag = 6, reload = 2.05,
        mode = "pump", color = C(0xff8a3d), glow = C(0xffb066), recoil = 0.03, sound = "shotgun", slot = 1,
        trait = "산탄 7발", traitEn = "7 pellets",
        desc = "산탄 7발 · 근거리 폭발력",
        stats = { 0.94, 0.28, 0.3 },
    },
    {
        id = "smg", name = "스톰 SMG", enName = "Storm SMG", tag = "연사", price = 1300,
        dmg = 10, rpm = 1080, pellets = 1, spread = 0.029, mag = 45, reload = 1.25,
        mode = "auto", color = C(0x4dff9e), glow = C(0x9dffd0), recoil = 0.006, sound = "smg", slot = 2,
        desc = "초고속 연사 · 순간 화력",
        stats = { 0.4, 0.97, 0.42 },
    },
    {
        id = "sniper", name = "이온 스나이퍼", enName = "Ion Sniper", tag = "저격", price = 3000,
        dmg = 95, rpm = 52, pellets = 1, spread = 0.0016, mag = 5, reload = 2.35,
        mode = "bolt", color = C(0x9d7bff), glow = C(0xc9b4ff), recoil = 0.045, sound = "sniper", slot = 3,
        pierce = 2, zoom = true, trait = "2관통 · 정밀 줌", traitEn = "Pierce 2 · zoom",
        desc = "고데미지 관통 · 줌 사격",
        stats = { 0.98, 0.16, 0.94 },
    },
    {
        id = "plasma", name = "플라즈마 라이플", enName = "Plasma Rifle", tag = "에너지", price = 4400,
        dmg = 44, rpm = 205, pellets = 1, spread = 0.006, mag = 20, reload = 1.8,
        mode = "auto", color = C(0xff3d7f), glow = C(0xff8ab0), recoil = 0.014, sound = "plasma", slot = 4,
        splash = 20, projectile = true, trait = "폭발 탄환", traitEn = "Explosive rounds",
        desc = "발광 탄환 · 폭발 피해",
        stats = { 0.8, 0.52, 0.66 },
    },
    {
        id = "flame", name = "화염방사기", enName = "Flamethrower", tag = "화염", price = 3000,
        dmg = 3.4, rpm = 900, pellets = 1, spread = 0.075, mag = 100, reload = 2.4,
        mode = "auto", color = C(0xff7a1e), glow = C(0xffb066), recoil = 0.003, sound = "flame", slot = 5,
        range = 7.5, flame = true, trait = "화상 지속 피해", traitEn = "Burn over time",
        desc = "짧은 사거리 · 지속 화염",
        stats = { 0.42, 1, 0.18 },
    },
    {
        id = "minigun", name = "미니건", enName = "Minigun", tag = "중화기", price = 5200,
        dmg = 7.5, rpm = 1500, pellets = 1, spread = 0.045, mag = 150, reload = 3.4,
        mode = "auto", color = C(0xffd25c), glow = C(0xffe6a3), recoil = 0.005, sound = "minigun", slot = 6,
        spin = true,
        desc = "초고속 연사 · 150발 드럼",
        stats = { 0.5, 1, 0.26 },
    },
    {
        id = "rocket", name = "로켓 런처", enName = "Rocket Launcher", tag = "폭발", price = 6000,
        dmg = 110, rpm = 48, pellets = 1, spread = 0.004, mag = 4, reload = 2.9,
        mode = "rocket", color = C(0xff5a3d), glow = C(0xffb066), recoil = 0.05, sound = "rocket", slot = 7,
        splash = 14, speed = 34, projectile = true, trait = "광역 폭발", traitEn = "Wide blast",
        desc = "광역 폭발 · 4발",
        stats = { 1, 0.12, 0.7 },
    },
    {
        id = "rail", name = "레일건", enName = "Railgun", tag = "관통", price = 6800,
        dmg = 78, rpm = 38, pellets = 1, spread = 0.0008, mag = 4, reload = 2.9,
        mode = "bolt", color = C(0x8fe8ff), glow = C(0xc9fbff), recoil = 0.04, sound = "rail", slot = 8,
        pierce = 6, zoom = true, beam = true, trait = "전방 관통 빔", traitEn = "Piercing beam",
        desc = "적 전원 관통 · 빔 사격",
        stats = { 0.94, 0.1, 1 },
    },
    {
        id = "grenade", name = "유탄 발사기", enName = "Grenade Launcher", tag = "폭발", price = 5000,
        dmg = 62, rpm = 70, pellets = 1, spread = 0.006, mag = 6, reload = 2.5,
        mode = "auto", color = C(0x9dff5c), glow = C(0xc8ff8a), recoil = 0.035, sound = "rocket", slot = 9,
        splash = 18, speed = 26, projectile = true, trait = "곡사 폭발", traitEn = "Lobbed blast",
        desc = "곡사 폭발탄 · 6발",
        stats = { 0.85, 0.2, 0.5 },
    },
    {
        id = "crossbow", name = "석궁", enName = "Crossbow", tag = "정밀", price = 3800,
        dmg = 88, rpm = 55, pellets = 1, spread = 0.0015, mag = 1, reload = 1.5,
        mode = "bolt", color = C(0xa0ff6a), glow = C(0xd8ffb0), recoil = 0.03, sound = "rail", slot = 10,
        pierce = 2, trait = "2관통 볼트", traitEn = "Piercing bolt",
        desc = "한 발 정밀 · 2관통",
        stats = { 0.9, 0.08, 0.82 },
    },
    {
        id = "burst", name = "3점사 라이플", enName = "Burst Rifle", tag = "점사", price = 3400,
        dmg = 17, rpm = 420, pellets = 1, spread = 0.009, mag = 24, reload = 1.6,
        mode = "burst", color = C(0x8fb4ff), glow = C(0xbcd4ff), recoil = 0.008, sound = "ar", slot = 11,
        burst = 3, burstRpm = 760, trait = "3점사", traitEn = "3-round burst",
        desc = "세 발 점사 · 안정적",
        stats = { 0.66, 0.6, 0.72 },
    },
    {
        id = "cryo", name = "냉기총", enName = "Cryo Cannon", tag = "냉동", price = 4200,
        dmg = 6, rpm = 520, pellets = 1, spread = 0.022, mag = 60, reload = 2,
        mode = "auto", color = C(0x5ce8ff), glow = C(0xb0f4ff), recoil = 0.004, sound = "smg", slot = 12,
        slow = true, trait = "적 이동 둔화", traitEn = "Slows enemies",
        desc = "적 이동 둔화 · 냉기",
        stats = { 0.34, 0.78, 0.55 },
    },
    {
        id = "revolver", name = "텍티컬 리볼버", enName = "Revolver", tag = "권총", price = 2400,
        dmg = 58, rpm = 150, pellets = 1, spread = 0.006, mag = 6, reload = 1.9,
        mode = "bolt", color = C(0xffc04d), glow = C(0xffe0a0), recoil = 0.032, sound = "sniper", slot = 13,
        pierce = 1, trait = "1관통", traitEn = "Pierce 1",
        desc = "묵직한 6발 · 관통",
        stats = { 0.84, 0.3, 0.6 },
    },
    {
        id = "carbine", name = "벡터 카빈", enName = "Vector Carbine", tag = "돌격", price = 2300,
        dmg = 15, rpm = 800, pellets = 1, spread = 0.0105, mag = 36, reload = 1.3,
        mode = "auto", color = C(0x6ad0ff), glow = C(0xbfeaff), recoil = 0.0075, sound = "ar", slot = 15,
        enTag = "Assault", enDesc = "Short, light rapid carbine",
        desc = "짧고 가벼운 연사 카빈",
        stats = { 0.5, 0.82, 0.7 },
    },
    {
        id = "dmr", name = "하울러 DMR", enName = "Howler DMR", tag = "정밀", price = 3700,
        dmg = 46, rpm = 175, pellets = 1, spread = 0.0026, mag = 12, reload = 1.85,
        mode = "bolt", color = C(0xff9a5c), glow = C(0xffd0a8), recoil = 0.026, sound = "sniper", slot = 16,
        pierce = 1, zoom = true, enTag = "Precision", trait = "1관통 · 정밀 줌", traitEn = "Pierce 1 · zoom", enDesc = "Semi-auto precision · pierces 1",
        desc = "반자동 정밀 사격 · 1관통",
        stats = { 0.86, 0.34, 0.88 },
    },
    {
        id = "twin", name = "트윈 탤론", enName = "Twin Talon", tag = "쌍권총", price = 2700,
        dmg = 21, rpm = 430, pellets = 2, spread = 0.017, mag = 24, reload = 1.55,
        mode = "auto", color = C(0xffd25c), glow = C(0xfff0b8), recoil = 0.014, sound = "smg", slot = 17,
        enTag = "Akimbo", trait = "양손 동시 사격", traitEn = "Both guns at once", enDesc = "Dual pistols · two rounds at once",
        desc = "양손 쌍권총 · 두 발 동시",
        stats = { 0.58, 0.72, 0.44 },
    },
    {
        id = "arc", name = "아크 테이저", enName = "Arc Tazer", tag = "전격", price = 4800,
        dmg = 26, rpm = 260, pellets = 1, spread = 0.004, mag = 18, reload = 1.75,
        mode = "auto", color = C(0x7df9ff), glow = C(0xe8ffff), recoil = 0.011, sound = "rail", slot = 18,
        chain = 2, enTag = "Shock", trait = "번개 연쇄", traitEn = "Chain lightning", enDesc = "Lightning chains to nearby foes",
        desc = "번개가 주변 적으로 연쇄",
        stats = { 0.66, 0.5, 0.8 },
    },
    {
        id = "acid", name = "애시드 스프레이어", enName = "Acid Sprayer", tag = "산성", price = 3500,
        dmg = 4.2, rpm = 760, pellets = 1, spread = 0.07, mag = 90, reload = 2.2,
        mode = "auto", color = C(0x9dff5c), glow = C(0xd8ffb0), recoil = 0.003, sound = "flame", slot = 19,
        range = 7.2, flame = true, slow = true, enTag = "Acid", trait = "산성 장판 · 지속 피해", traitEn = "Acid pool · damage over time", enDesc = "Corrosive spray · slows enemies",
        desc = "부식성 산성 분사 · 둔화",
        stats = { 0.44, 0.94, 0.22 },
    },
    {
        id = "flak", name = "플랙 캐논", enName = "Flak Cannon", tag = "대공", price = 5400,
        dmg = 30, rpm = 72, pellets = 3, spread = 0.028, mag = 8, reload = 2.35,
        mode = "pump", color = C(0xff8a3d), glow = C(0xffd0a0), recoil = 0.038, sound = "shotgun", slot = 20,
        splash = 9, speed = 42, projectile = true, enTag = "Flak", trait = "폭발 파편 3발", traitEn = "3 blast pellets", enDesc = "Three explosive flak pellets",
        desc = "폭발 파편 3발 산사",
        stats = { 0.88, 0.26, 0.34 },
    },
    {
        id = "voidc", name = "보이드 캐논", enName = "Void Cannon", tag = "중화기", price = 7200,
        dmg = 96, rpm = 66, pellets = 1, spread = 0.006, mag = 8, reload = 2.7,
        mode = "auto", color = C(0xa06bff), glow = C(0xe0c8ff), recoil = 0.046, sound = "rocket", slot = 21,
        splash = 30, speed = 30, projectile = true, enTag = "Heavy", trait = "광역 중력 붕괴", traitEn = "Gravity collapse", enDesc = "Gravity-collapse orb · wide blast",
        desc = "중력 붕괴 구체 · 광역",
        stats = { 1, 0.16, 0.62 },
    },
    {
        id = "sonic", name = "소닉 블래스터", enName = "Sonic Blaster", tag = "음파", price = 5800,
        dmg = 30, rpm = 300, pellets = 1, spread = 0.0016, mag = 24, reload = 1.9,
        mode = "auto", color = C(0x5cd6ff), glow = C(0xc8f4ff), recoil = 0.008, sound = "plasma", slot = 22,
        pierce = 2, beam = true, enTag = "Sonic", trait = "관통 음파 빔", traitEn = "Piercing sonic beam", enDesc = "Sonic beam · pierces 2",
        desc = "음파 빔 · 2관통",
        stats = { 0.74, 0.56, 0.92 },
    },
    {
        id = "harpoon", name = "하푼 런처", enName = "Harpoon Launcher", tag = "작살", price = 4500,
        dmg = 120, rpm = 42, pellets = 1, spread = 0.0012, mag = 1, reload = 1.7,
        mode = "bolt", color = C(0xc8ff8a), glow = C(0xecffcc), recoil = 0.042, sound = "rail", slot = 23,
        pierce = 3, enTag = "Harpoon", trait = "3관통 고위력", traitEn = "Pierce 3", enDesc = "Single harpoon · pierces 3",
        desc = "작살 한 발 · 3관통",
        stats = { 0.96, 0.1, 0.86 },
    },
    {
        id = "swarm", name = "스웜 런처", enName = "Swarm Launcher", tag = "연사", price = 6200,
        dmg = 16, rpm = 320, pellets = 1, spread = 0.012, mag = 30, reload = 2.2,
        mode = "auto", color = C(0xff5d7f), glow = C(0xffb0c4), recoil = 0.012, sound = "plasma", slot = 24,
        splash = 10, speed = 52, projectile = true, enTag = "Swarm", trait = "연속 폭발탄", traitEn = "Rapid blast rounds", enDesc = "Rapid small explosive rounds",
        desc = "소형 폭발탄 연속 발사",
        stats = { 0.7, 0.78, 0.5 },
    },
    {
        id = "disc", name = "리코셰 디스크", enName = "Ricochet Disc", tag = "도탄", price = 2300,
        dmg = 42, rpm = 140, pellets = 1, spread = 0.0035, mag = 8, reload = 1.9,
        mode = "bolt", color = C(0xffc93d), glow = C(0xfff0b8), recoil = 0.022, sound = "disc", slot = 26,
        speed = 44, bounce = 3, slice = 3, projectile = true, enTag = "Ricochet", trait = "도탄 3회 · 3명 관통", traitEn = "Ricochet · slice 3", enDesc = "Energy disc that ricochets off walls up to 3 times",
        desc = "벽에 튕기며 적을 베는 에너지 원반 · 최대 3회 도탄",
        stats = { 0.78, 0.42, 0.76 },
    },
    {
        id = "seeker", name = "추적자 런처", enName = "Seeker Launcher", tag = "유도", price = 2900,
        dmg = 34, rpm = 96, pellets = 2, spread = 0.02, mag = 8, reload = 2.3,
        mode = "auto", color = C(0xff5d7f), glow = C(0xffb0c4), recoil = 0.024, sound = "seeker", slot = 27,
        splash = 8, speed = 26, homing = 3.6, homingRange = 38, projectile = true, enTag = "Homing", trait = "유도 추적 미사일", traitEn = "Homing missiles", enDesc = "Twin missiles that home in on the nearest enemy",
        desc = "적을 스스로 찾아가는 유도 미사일 2발",
        stats = { 0.72, 0.3, 0.8 },
    },
    {
        id = "sovereign", name = "소버린 오메가", enName = "Sovereign Omega", tag = "어드민", price = 0,
        dmg = 120, rpm = 1600, pellets = 1, spread = 0.0035, mag = 240, reload = 1.7,
        mode = "auto", color = C(0xffc23d), glow = C(0xfff2b0), recoil = 0.004, sound = "sovereign", slot = 14,
        pierce = 3, adminOnly = true, trait = "전방위 관통", traitEn = "All-around pierce",
        desc = "어드민 전용 초월 캐논 · 초고속 연사 · 전방위 관통",
        stats = { 1, 1, 1 },
    },
    {
        id = "singularity", name = "오버로드 멸망포", enName = "Overlord Singularity", tag = "비밀", price = 0,
        dmg = 160, rpm = 210, pellets = 1, spread = 0.0028, mag = 40, reload = 1.9,
        mode = "auto", color = C(0xff2d55), glow = C(0x38e8ff), recoil = 0.012, sound = "sovereign", slot = 25,
        pierce = 4, splash = 16, speed = 46, projectile = true, storyOnly = true, en = "Overlord Singularity", enTag = "SECRET", trait = "관통 폭발", traitEn = "Piercing blast", enDesc = "Singularity rounds · piercing blast · Story 4 clear reward",
        desc = "특이점 탄환 · 관통 폭발 · 스토리 4 클리어 전용",
        stats = { 1, 0.72, 1 },
    },

}


-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 재장전 모션 프로파일 (fps/index.html:26658~27379)
--    · rbDef(id, 이름, fn) 26개 + twin(전용 함수 twinReloadPose) + sovereign(전용 함수 updateSovereignReloadPose)
--    · 아래 숫자는 rbDef 안의 rig/파츠 키프레임(kf)에서 뽑은 '최대 진폭'이다.
--      tilt = rig.rz(옆으로 기울임, rad) · pitch = rig.rx(위/아래, rad) · yaw = rig.ry(회전, rad)
--      dip = rig.y(내려앉음, m) · push = rig.z(앞뒤, m) · drop/dropX/dropZ = 탄창이 빠지는 방향(탄창 dir)
--      spin = 탄창/셀/드럼 회전(바퀴) · rack = 노리쇠·차지 핸들 당김 · fx = 대표 효과(steam/glow/spark/bits/ring)
--    · kind = 클라이언트(FPSController)가 쓰는 애니메이션 아키타입
--      mag | shell | bolt | tank | drum | single | revolver | dual | core | sovereign
-- ════════════════════════════════════════════════════════════════════════════
local RELOAD_MOTIONS = {
    ar        = { label = "기울여 탄창 교체 → 노리쇠 당기기", kind = "mag", tilt = -0.64, pitch = -0.07, yaw = 0.22, dip = -0.07, push = 0.06, drop = -0.42, dropX = 0, dropZ = -0.06, spin = 0, rack = 0.10, fx = "steam" },
    shotgun   = { label = "하단 튜브 셸 연속 장전 → 펌프 랙킹", kind = "shell", tilt = -0.38, pitch = 0.36, yaw = 0.12, dip = -0.03, push = 0.04, drop = 0, dropX = 0, dropZ = 0, spin = 0, rack = 0.20, fx = "bits" },
    smg       = { label = "빠른 교체 → 노리쇠 슬랩", kind = "mag", tilt = -0.42, pitch = -0.05, yaw = 0.14, dip = -0.05, push = 0.05, drop = -0.40, dropX = 0, dropZ = 0.02, spin = 0.35, rack = 0.11, fx = "steam" },
    sniper    = { label = "볼트 액션 열기 → 탄창 교체 → 볼트 닫기", kind = "bolt", tilt = -0.44, pitch = -0.05, yaw = 0.14, dip = 0.01, push = 0.03, drop = -0.36, dropX = 0, dropZ = 0.03, spin = 0, rack = 1.55, fx = "steam" },
    plasma    = { label = "과열 벤트 스팀 → 에너지 셀 회전 장착 → 차지 글로우", kind = "tank", tilt = 0.40, pitch = 0.16, yaw = -0.14, dip = 0.06, push = 0.04, drop = -0.34, dropX = 0, dropZ = 0.02, spin = 1.0, rack = 0.12, fx = "glow" },
    flame     = { label = "연료 탱크 분리 → 새 탱크 → 점화 체크", kind = "tank", tilt = -0.46, pitch = 0.38, yaw = 0.12, dip = -0.02, push = 0.05, drop = -0.42, dropX = 0, dropZ = 0.08, spin = 1.0, rack = 0.50, fx = "steam" },
    minigun   = { label = "배럴 회전 · 드럼 탈착 → 커버 슬램", kind = "drum", tilt = 0.32, pitch = 0.18, yaw = 0.14, dip = -0.06, push = 0.04, drop = -0.36, dropX = 0.22, dropZ = 0.02, spin = 2.6, rack = 0.13, fx = "steam" },
    rocket    = { label = "어깨에서 내려 브리치 오픈 → 포탄 삽입 → 폐쇄", kind = "single", tilt = -0.28, pitch = 0.46, yaw = 0.24, dip = -0.13, push = 0.03, drop = 0, dropX = 0, dropZ = 0, spin = 0, rack = 0.11, fx = "steam" },
    rail      = { label = "셀 배출 스파크 → 셀 장착 → 레일 발광", kind = "bolt", tilt = -0.20, pitch = -0.07, yaw = 0.08, dip = 0.01, push = 0.08, drop = -0.28, dropX = 0, dropZ = 0.32, spin = 0, rack = 0.11, fx = "glow" },
    grenade   = { label = "드럼 회전 탈착 → 락", kind = "drum", tilt = 0.32, pitch = 0.40, yaw = -0.12, dip = -0.07, push = 0.05, drop = -0.34, dropX = 0.14, dropZ = 0.06, spin = 1.15, rack = 0.12, fx = "bits" },
    crossbow  = { label = "볼트 교체 → 시위 당겨 장전", kind = "bolt", tilt = -0.36, pitch = -0.30, yaw = 0.12, dip = -0.07, push = 0.04, drop = 0, dropX = 0, dropZ = 0, spin = 0, rack = 0.16, fx = "glow" },
    burst     = { label = "반대 기울임 교체 → 노리쇠 3연 타격", kind = "mag", tilt = 0.52, pitch = 0.05, yaw = 0.16, dip = -0.06, push = 0.03, drop = -0.40, dropX = 0, dropZ = -0.04, spin = 0, rack = 0.10, fx = "bits" },
    cryo      = { label = "냉각 김 분출 → 탱크 회전 교체", kind = "tank", tilt = 0.46, pitch = 0.34, yaw = -0.16, dip = 0.03, push = 0.04, drop = -0.40, dropX = 0, dropZ = 0.08, spin = -0.85, rack = 0.10, fx = "steam" },
    revolver  = { label = "손목 플립 → 실린더 스윙·회전 → 스냅", kind = "revolver", tilt = 0.60, pitch = 0.16, yaw = -0.46, dip = -0.05, push = 0.02, drop = -0.07, dropX = -0.15, dropZ = 0.06, spin = 1.0, rack = 0.09, fx = "spark" },
    sovereign = { label = "공중 부양 에너지 코어·링·더스트 재결합(전용)", kind = "sovereign", tilt = 0, pitch = 0, yaw = 0, dip = 0, push = 0, drop = 0, dropX = 0, dropZ = 0, spin = 0, rack = 0, fx = "ring" },
    carbine   = { label = "캔트(옆 기울임) 교체 → 노리쇠 슬랩", kind = "mag", tilt = 0.74, pitch = 0.05, yaw = -0.28, dip = -0.05, push = 0.03, drop = -0.40, dropX = 0, dropZ = 0.03, spin = 0, rack = 0.10, fx = "steam" },
    dmr       = { label = "차분한 탄창 교체 → 노리쇠 당김 → 스코프 글린트", kind = "mag", tilt = -0.34, pitch = -0.06, yaw = 0.10, dip = -0.04, push = 0.03, drop = -0.34, dropX = 0, dropZ = 0.02, spin = 0, rack = 0.10, fx = "glow" },
    twin      = { label = "쌍권총 양손 동시 교체(전용)", kind = "dual", tilt = 0, pitch = 0.20, yaw = 0, dip = -0.15, push = 0.05, drop = -0.40, dropX = 0, dropZ = 0.05, spin = 0, rack = 0, fx = "none" },
    arc       = { label = "프롱 스파크 → 배터리 교체 → 방전", kind = "tank", tilt = -0.28, pitch = 0.26, yaw = 0.10, dip = 0.03, push = 0.03, drop = -0.34, dropX = 0, dropZ = 0.04, spin = 0.55, rack = 0.10, fx = "spark" },
    acid      = { label = "탱크 회전 분리·체결 + 산성 김", kind = "tank", tilt = -0.48, pitch = 0.30, yaw = 0.16, dip = -0.05, push = 0.04, drop = -0.38, dropX = 0, dropZ = 0.10, spin = 1.3, rack = 0.45, fx = "steam" },
    flak      = { label = "무겁게 내려 드럼 교체 → 커버 슬램", kind = "drum", tilt = -0.40, pitch = 0.34, yaw = 0.16, dip = -0.05, push = 0.04, drop = -0.42, dropX = 0, dropZ = 0.08, spin = 0, rack = 0.14, fx = "steam" },
    voidc     = { label = "코어 수축·팽창 + 셀 부유 교체", kind = "core", tilt = -0.22, pitch = 0.14, yaw = 0.30, dip = 0.07, push = 0.04, drop = -0.30, dropX = 0, dropZ = 0.06, spin = 1.0, rack = 0.10, fx = "glow" },
    sonic     = { label = "음파 링 2연발 + 셀 교체", kind = "mag", tilt = 0.26, pitch = 0.28, yaw = 0.06, dip = -0.02, push = 0.03, drop = -0.36, dropX = 0, dropZ = 0.04, spin = 0.30, rack = 0.10, fx = "glow" },
    harpoon   = { label = "작살 앞에서 밀어 넣기 → 브리치 락", kind = "bolt", tilt = 0.36, pitch = -0.34, yaw = -0.14, dip = -0.08, push = 0.04, drop = -0.24, dropX = 0, dropZ = 0.08, spin = 0, rack = 0.16, fx = "steam" },
    swarm     = { label = "박스 탄창 교체 → 발사구 연기", kind = "mag", tilt = 0.32, pitch = 0.32, yaw = -0.10, dip = -0.05, push = 0.04, drop = -0.40, dropX = 0, dropZ = 0.04, spin = 0, rack = 0.11, fx = "steam" },
    disc      = { label = "원반 스택 회전 교체 → 레버 → 골드 링", kind = "revolver", tilt = -0.54, pitch = 0.18, yaw = 0.20, dip = -0.04, push = 0.04, drop = -0.30, dropX = 0, dropZ = 0.04, spin = 1.6, rack = 0.10, fx = "glow" },
    seeker    = { label = "옆 탄창 옆으로 빼기 → 레이더 스윕 → 락", kind = "mag", tilt = 0.48, pitch = 0.14, yaw = 0.34, dip = -0.04, push = 0.04, drop = -0.14, dropX = 0.26, dropZ = 0.10, spin = 0, rack = 0.12, fx = "glow" },
    singularity = { label = "특이점 코어 폭주 → 셀 교체 → 충격파", kind = "core", tilt = -0.42, pitch = 0.32, yaw = 0.20, dip = -0.13, push = 0.05, drop = -0.34, dropX = 0, dropZ = 0.06, spin = 1.0, rack = 0.12, fx = "ring" },
}

-- 각 무기에 재장전 모션 프로파일을 붙인다
for _, w in ipairs(LIST) do
    local m = RELOAD_MOTIONS[w.id]
    assert(m, "reload motion missing for " .. tostring(w.id))
    w.reloadMotion = {
        id = w.id, label = m.label, kind = m.kind,
        tilt = m.tilt, pitch = m.pitch, yaw = m.yaw, dip = m.dip, push = m.push,
        drop = m.drop, dropX = m.dropX, dropZ = m.dropZ, spin = m.spin, rack = m.rack, fx = m.fx,
    }
end

-- 슬롯(slot) 순서로 정렬 — 웹 게임의 무기 목록 순서와 같다 (sovereign=14, singularity=25 가 사이에 끼어든다)
table.sort(LIST, function(a, b) return a.slot < b.slot end)

Weapons.List = LIST
Weapons.ById = {}
Weapons.Order = {}
for i, w in ipairs(LIST) do
    Weapons.ById[w.id] = w
    Weapons.Order[i] = w.id
end

Weapons.COUNT = #LIST                       -- 28
Weapons.SHOP_COUNT = 26                     -- WEAPONS 배열 길이 (ar + 상점 25)
Weapons.ADMIN_ID = "sovereign"
Weapons.STORY_ID = "singularity"
Weapons.DEFAULT_ID = "ar"

function Weapons.get(id)
    return Weapons.ById[id]
end

-- 원본 canUseWeapon(a, w) (index.html:7029) 의 Roblox 판:
--   adminOnly  → 어드민(UserId 가 ADMIN_USER_IDS 에 있음)만
--   storyOnly  → 스토리 4(캠페인 3) 올클리어 보상 (profile.story.secretWeapon 또는 ownedWeapons[singularity])
--   storyUnlocked: true 면 스토리 4 클리어로 해금된 것 (EconomyService 가 프로필로 판정해 넘긴다)
function Weapons.canUse(def, isAdmin, storyUnlocked)
    if not def then return false, "unknown" end
    if def.adminOnly and not isAdmin then return false, "admin_only" end
    if def.storyOnly and not storyUnlocked then return false, "story_locked" end
    return true, nil
end

-- 무기 구매 가능 여부 (상점 25종 · ar 는 기본 지급). 어드민 전용·스토리 전용은 상점에서 못 산다.
function Weapons.buyable(def)
    if not def then return false end
    if def.adminOnly or def.storyOnly then return false end
    if def.id == Weapons.DEFAULT_ID then return false end
    return (def.price or 0) > 0
end

-- 1발 사이 간격(초) = 60 / rpm
function Weapons.fireInterval(def)
    return 60 / def.rpm
end

-- 점사 무기의 다음 탄 간격(초)
function Weapons.burstInterval(def)
    return 60 / (def.burstRpm or 800)
end

-- ════════════════════════════════════════════════════════════════════════════
--  v7.43~v7.44 총 훈련(무기 강화) · 한계돌파 (fps/index.html:11050~11107)
--    · 훈련 Lv.0~10: 비용 50 + lv*40 코인 · 파편 1 + ⌊lv/3⌋ (Lv.0→10 50…410코인)
--    · Lv.10 뒤 한계돌파 b단계(lv-10): 코인 600 + 250(b-1) + 60(b-1)² · 파편 4 + b
--    · 배율 wupMul(lv): dmg (1+0.06t)(1+0.025b) · rpm (1+0.02t)(1+0.01b) · mag (1+0.05t)(1+0.02b)
--                       reload max(0.42, (1-0.025t)(1-0.01b)) · spread max(0.5, (1-0.015t)(1-0.008b))  (t=min(10,lv), b=max(0,lv-10))
-- ════════════════════════════════════════════════════════════════════════════
Weapons.WUP_MAX = 10
Weapons.WUP_HARD_MAX = 99
Weapons.WUP_TIERS = {
    { lv = 0, ko = "기본", en = "Standard" },
    { lv = 3, ko = "숙련", en = "Skilled" },
    { lv = 6, ko = "정예", en = "Elite" },
    { lv = 9, ko = "전설", en = "Legendary" },
    { lv = 11, ko = "돌파 I", en = "Break I" },
    { lv = 15, ko = "돌파 II", en = "Break II" },
    { lv = 20, ko = "돌파 III", en = "Break III" },
    { lv = 30, ko = "돌파 IV", en = "Break IV" },
    { lv = 50, ko = "한계", en = "Limitless" },
}

function Weapons.wupTier(lv)
    lv = lv or 0
    local t = Weapons.WUP_TIERS[1]
    for _, x in ipairs(Weapons.WUP_TIERS) do
        if lv >= x.lv then t = x end
    end
    return t
end

-- 다음 훈련 1회의 코인 비용 (lv = 지금 훈련 레벨)
function Weapons.wupCostCoins(lv)
    local k = math.max(0, math.floor((lv or 0) + 0.5))
    if k < Weapons.WUP_MAX then return 50 + k * 40 end
    local b = k - Weapons.WUP_MAX + 1
    return 600 + 250 * (b - 1) + 60 * (b - 1) * (b - 1)
end

function Weapons.wupCostFrag(lv)
    local k = math.max(0, math.floor((lv or 0) + 0.5))
    if k < Weapons.WUP_MAX then return 1 + math.floor(k / 3) end
    return 4 + (k - Weapons.WUP_MAX + 1)
end

function Weapons.wupMul(lv)
    local k = math.clamp(math.floor((lv or 0) + 0.5), 0, Weapons.WUP_HARD_MAX)
    local t = math.min(Weapons.WUP_MAX, k)
    local b = math.max(0, k - Weapons.WUP_MAX)
    return {
        dmg = (1 + 0.06 * t) * (1 + 0.025 * b),
        rpm = (1 + 0.02 * t) * (1 + 0.010 * b),
        mag = (1 + 0.05 * t) * (1 + 0.020 * b),
        reload = math.max(0.42, (1 - 0.025 * t) * (1 - 0.010 * b)),
        spread = math.max(0.5, (1 - 0.015 * t) * (1 - 0.008 * b)),
    }
end

local function round3(x) return math.floor(x * 1000 + 0.5) / 1000 end
local function round4(x) return math.floor(x * 10000 + 0.5) / 10000 end

-- trainedWeapon(id) (index.html:11093) 의 Roblox 판 — 훈련 레벨을 반영한 사본. lv=0 이면 원본 그대로.
function Weapons.trained(def, lv)
    if not def or not lv or lv <= 0 then return def end
    local m = Weapons.wupMul(lv)
    local w = table.clone(def)
    w.dmg = round3(def.dmg * m.dmg)
    w.rpm = math.floor(def.rpm * m.rpm + 0.5)
    w.mag = math.max(1, math.floor(def.mag * m.mag + 0.5))
    w.reload = math.max(0.35, round3(def.reload * m.reload))
    w.spread = round4(def.spread * m.spread)
    w.wlv = lv
    return w
end

-- 인게임 에너지 업그레이드 1레벨당 피해 배율 (index.html:27670 · 27697: dmg * (1 + 0.18 * gunLv))
function Weapons.gunLvDamage(def, gunLv)
    return def.dmg * (1 + 0.18 * (gunLv or 0))
end

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 로블록스 퀄리티 업그레이드 — 특수 무기 효과 판별 (원본 데이터 속성 그대로 사용)
--    · 도탄(Ricochet)   : bounce > 0            → disc (bounce 3 · slice 3)
--    · 유도(Homing)     : homing > 0            → seeker (homing 3.6 · homingRange 38)
--    · 산성 장판(Acid)  : flame + slow          → acid (range 7.2 · trait "산성 장판 · 지속 피해")
--    · 화염 지속(Burn)  : flame (slow 없음)     → flame (trait "화상 지속 피해")
--    · 아크 연쇄(Chain) : chain > 0             → arc (chain 2 · trait "번개 연쇄")
--    ※ 위 5종 외의 무기는 기존 레이캐스트 판정 그대로다. 스탯 값은 하나도 바꾸지 않았다.
-- ════════════════════════════════════════════════════════════════════════════
function Weapons.hasRicochet(def)
    return def ~= nil and (def.bounce or 0) > 0 and def.projectile == true
end

function Weapons.hasHoming(def)
    return def ~= nil and (def.homing or 0) > 0
end

function Weapons.hasAcidPool(def)
    return def ~= nil and def.flame == true and def.slow == true
end

function Weapons.hasBurn(def)
    return def ~= nil and def.flame == true and def.slow ~= true
end

function Weapons.hasChain(def)
    return def ~= nil and (def.chain or 0) > 0
end

-- 특수 효과 이름 목록 (검증·UI 표시용)
Weapons.SPECIAL_FX = {
    { id = "ricochet", ko = "도탄", en = "Ricochet", key = "bounce" },
    { id = "homing", ko = "유도", en = "Homing", key = "homing" },
    { id = "acid", ko = "산성 장판", en = "Acid Pool", key = "acid" },
    { id = "burn", ko = "화염 지속", en = "Burn DoT", key = "burn" },
    { id = "chain", ko = "아크 연쇄", en = "Chain Lightning", key = "chain" },
}

function Weapons.specialFxOf(def)
    if not def then return {} end
    local out = {}
    if Weapons.hasRicochet(def) then out[#out + 1] = "ricochet" end
    if Weapons.hasHoming(def) then out[#out + 1] = "homing" end
    if Weapons.hasAcidPool(def) then out[#out + 1] = "acid" end
    if Weapons.hasBurn(def) then out[#out + 1] = "burn" end
    if Weapons.hasChain(def) then out[#out + 1] = "chain" end
    return out
end

return Weapons
