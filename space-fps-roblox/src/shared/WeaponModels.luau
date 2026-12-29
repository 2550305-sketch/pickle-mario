--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — WeaponModels (ModuleScript, ReplicatedStorage.Shared)
--  v7.52 로블록스 퀄리티 업그레이드 — 총 28종의 3D 블록/네온 파츠 조립 공용 빌더
--
--    · 1인칭 뷰모델 (FPSController) 과 상점/훈련 ViewportFrame 미리보기 (UIController) 가
--      같은 이 빌더 하나로 총을 조립한다 → 뷰모델과 상점 미리보기의 모양이 항상 같다.
--    · 아키타입 10종(rifle · smg · shotgun · sniper · pistol · energy · launcher · minigun · bow · dual)
--      위에 무기별 전용 파츠(EXTRA)를 얹어 28종이 서로 다른 실루엣을 가진다.
--    · 색·재질은 Weapons 의 무기 정의(color · glow)를 따른다 (역할: body · dark · accent · glowDim · glow).
--    · 파츠 스펙: { n = 이름, shape = "box"|"cyl"|"ball", size = {..}, pos = {x,y,z}, role = ..,
--                   rxDeg/ryDeg/rzDeg, special = "mag"|"bolt"|"arm"|"arrow"|"charge"|"sel"|"muzzle"|"fx"|"spin"|"core"|"ring" }
--      special 은 뷰모델 애니메이션(재장전 모션 28종 · 반동 · 총구 화염)이 붙는 파츠다.
-- ============================================================================

local Weapons = require(script.Parent:WaitForChild("Weapons"))

local WeaponDetail = require(script.Parent:WaitForChild("WeaponDetail"))

local WeaponModels = {}

-- ── 아키타입 10종 (기존 FPSController VIEW_SHAPES 를 그대로 이전 + 확장) ──────────────
local ARCHETYPES = {
    rifle = {
        body = { size = { 0.26, 0.36, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.35, 0.14 }, pos = { 0, 0.06, -1.75 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.22, 0.3, 0.95 }, pos = { 0, -0.05, 1.5 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.44, 0.24 }, pos = { 0, -0.38, 0.55 }, role = "dark", rxDeg = 17 },
            { n = "Sight", size = { 0.1, 0.14, 0.55 }, pos = { 0, 0.25, -0.25 }, role = "dark" },
            { n = "Strip", size = { 0.1, 0.06, 1.5 }, pos = { 0, 0.15, -0.3 }, role = "accent" },
            { n = "Mag", size = { 0.17, 0.58, 0.32 }, pos = { 0, -0.44, -0.18 }, role = "glowDim", special = "mag", rxDeg = -7 },
            { n = "Bolt", size = { 0.3, 0.1, 0.18 }, pos = { 0.2, 0.12, 0.38 }, role = "dark", special = "bolt" },
            { n = "Muzzle", size = { 0.16, 0.16, 0.16 }, pos = { 0, 0.06, -2.45 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.5 }, pos = { 0, 0.06, -2.52 }, role = "glow", special = "fx" },
        },
    },
    smg = {
        body = { size = { 0.24, 0.32, 1.5 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.85, 0.12 }, pos = { 0, 0.05, -1.22 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.18, 0.24, 0.5 }, pos = { 0, -0.03, 0.95 }, role = "body" },
            { n = "Grip", size = { 0.16, 0.4, 0.22 }, pos = { 0, -0.34, 0.35 }, role = "dark", rxDeg = 15 },
            { n = "Sight", size = { 0.09, 0.12, 0.4 }, pos = { 0, 0.22, -0.1 }, role = "dark" },
            { n = "Strip", size = { 0.09, 0.05, 1.0 }, pos = { 0, 0.13, -0.2 }, role = "accent" },
            { n = "Mag", size = { 0.15, 0.62, 0.26 }, pos = { 0, -0.45, 0.05 }, role = "glowDim", special = "mag" },
            { n = "Bolt", size = { 0.26, 0.09, 0.16 }, pos = { 0.17, 0.1, 0.3 }, role = "dark", special = "bolt" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.05, -1.72 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.05, -1.78 }, role = "glow", special = "fx" },
        },
    },
    shotgun = {
        body = { size = { 0.26, 0.34, 2.0 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.55, 0.16 }, pos = { 0, 0.07, -1.85 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.22, 0.28, 0.95 }, pos = { 0, -0.05, 1.4 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.4, 0.24 }, pos = { 0, -0.36, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.1, 0.05, 1.4 }, pos = { 0, 0.15, -0.2 }, role = "accent" },
            { n = "Pump", size = { 0.22, 0.22, 0.62 }, pos = { 0, -0.14, -1.25 }, role = "glowDim", special = "bolt" },
            { n = "Muzzle", size = { 0.2, 0.2, 0.2 }, pos = { 0, 0.07, -2.72 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.62 }, pos = { 0, 0.07, -2.68 }, role = "glow", special = "fx" },
        },
    },
    sniper = {
        body = { size = { 0.24, 0.32, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 2.0, 0.12 }, pos = { 0, 0.06, -2.15 }, role = "dark", ryDeg = 90 },
            { n = "Scope", shape = "cyl", size = { 0.95, 0.24 }, pos = { 0, 0.32, -0.3 }, role = "dark", ryDeg = 90 },
            { n = "ScopeMount", size = { 0.12, 0.14, 0.3 }, pos = { 0, 0.2, -0.3 }, role = "dark" },
            { n = "Stock", size = { 0.22, 0.32, 1.1 }, pos = { 0, -0.06, 1.55 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.42, 0.24 }, pos = { 0, -0.4, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.09, 0.05, 1.6 }, pos = { 0, 0.14, -0.5 }, role = "accent" },
            { n = "Mag", size = { 0.16, 0.42, 0.32 }, pos = { 0, -0.38, -0.05 }, role = "glowDim", special = "mag" },
            { n = "Bolt", size = { 0.36, 0.1, 0.16 }, pos = { 0.2, 0.13, 0.2 }, role = "dark", special = "arm" },
            { n = "Muzzle", size = { 0.16, 0.16, 0.16 }, pos = { 0, 0.06, -3.22 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.5 }, pos = { 0, 0.06, -3.18 }, role = "glow", special = "fx" },
        },
    },
    pistol = {
        body = { size = { 0.22, 0.32, 0.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.55, 0.12 }, pos = { 0, 0.06, -0.62 }, role = "dark", ryDeg = 90 },
            { n = "Grip", size = { 0.2, 0.56, 0.26 }, pos = { 0, -0.42, 0.28 }, role = "body", rxDeg = 16 },
            { n = "Strip", size = { 0.08, 0.04, 0.5 }, pos = { 0, 0.16, -0.1 }, role = "accent" },
            { n = "Cylinder", shape = "cyl", size = { 0.32, 0.3 }, pos = { 0, -0.03, -0.05 }, role = "glowDim", special = "mag", ryDeg = 90 },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.06, -0.95 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.06, -1.0 }, role = "glow", special = "fx" },
        },
    },
    energy = {
        body = { size = { 0.3, 0.38, 1.9 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.25, 0.22 }, pos = { 0, 0.04, -1.55 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.24, 0.32, 0.9 }, pos = { 0, -0.04, 1.35 }, role = "body" },
            { n = "Grip", size = { 0.18, 0.42, 0.24 }, pos = { 0, -0.38, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.1, 0.06, 1.2 }, pos = { 0, 0.17, -0.4 }, role = "accent" },
            { n = "Tank", shape = "cyl", size = { 0.8, 0.24 }, pos = { 0, 0.32, 0.42 }, role = "glowDim", ryDeg = 90 },
            { n = "Core", shape = "ball", size = { 0.26 }, pos = { 0, 0.05, -0.95 }, role = "glow", special = "core" },
            { n = "Muzzle", size = { 0.18, 0.18, 0.18 }, pos = { 0, 0.04, -2.25 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.55 }, pos = { 0, 0.04, -2.32 }, role = "glow", special = "fx" },
        },
    },
    launcher = {
        body = { size = { 0.36, 0.42, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.2, 0.42 }, pos = { 0, 0.03, -1.7 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.26, 0.34, 0.8 }, pos = { 0, -0.03, 1.45 }, role = "body" },
            { n = "Grip", size = { 0.2, 0.46, 0.26 }, pos = { 0, -0.4, 0.45 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.12, 0.06, 1.5 }, pos = { 0, 0.21, -0.3 }, role = "accent" },
            { n = "Breech", size = { 0.34, 0.18, 0.34 }, pos = { 0.05, 0.02, 0.15 }, role = "glowDim", special = "bolt" },
            { n = "Muzzle", size = { 0.3, 0.3, 0.3 }, pos = { 0, 0.03, -2.36 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.72 }, pos = { 0, 0.03, -2.44 }, role = "glow", special = "fx" },
        },
    },
    minigun = {
        body = { size = { 0.42, 0.44, 1.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrels", shape = "cyl", size = { 1.7, 0.2 }, pos = { 0, 0, -1.75 }, role = "dark", ryDeg = 90, special = "spin" },
            { n = "Stock", size = { 0.28, 0.36, 0.9 }, pos = { 0, -0.02, 1.35 }, role = "body" },
            { n = "Grip", size = { 0.2, 0.44, 0.26 }, pos = { 0, -0.38, 0.55 }, role = "dark", rxDeg = 14 },
            { n = "Strip", size = { 0.14, 0.06, 1.2 }, pos = { 0, 0.22, -0.3 }, role = "accent" },
            { n = "Drum", shape = "cyl", size = { 0.6, 0.64 }, pos = { 0, -0.48, 0.2 }, role = "glowDim", special = "mag", ryDeg = 90 },
            { n = "Muzzle", size = { 0.24, 0.24, 0.24 }, pos = { 0, 0, -2.66 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.8 }, pos = { 0, 0, -2.74 }, role = "glow", special = "fx" },
        },
    },
    bow = {
        body = { size = { 0.18, 0.26, 1.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Limbs", size = { 1.0, 0.12, 0.2 }, pos = { 0, 0, -1.3 }, role = "body" },
            { n = "String", size = { 1.5, 0.03, 0.03 }, pos = { 0, 0, -0.85 }, role = "dark", special = "charge" },
            { n = "Stock", size = { 0.18, 0.26, 1.0 }, pos = { 0, -0.03, 1.35 }, role = "body" },
            { n = "Strip", size = { 0.09, 0.05, 1.3 }, pos = { 0, 0.14, -0.6 }, role = "accent" },
            { n = "Bolt", size = { 0.08, 0.08, 1.3 }, pos = { 0, 0.16, -1.45 }, role = "glowDim", special = "arrow" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.16, -2.2 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.4 }, pos = { 0, 0.16, -2.25 }, role = "glow", special = "fx" },
        },
    },
    dual = {
        dual = true,
        body = { size = { 0.22, 0.32, 0.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.55, 0.12 }, pos = { 0, 0.06, -0.62 }, role = "dark", ryDeg = 90 },
            { n = "Grip", size = { 0.2, 0.56, 0.26 }, pos = { 0, -0.42, 0.28 }, role = "body", rxDeg = 16 },
            { n = "Strip", size = { 0.08, 0.04, 0.5 }, pos = { 0, 0.16, -0.1 }, role = "accent" },
            { n = "Mag", size = { 0.15, 0.52, 0.24 }, pos = { 0, -0.5, 0.22 }, role = "glowDim", special = "mag" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.06, -0.95 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.06, -1.0 }, role = "glow", special = "fx" },
        },
    },
}

-- ── 무기 28종 → 아키타입 + 전용 파츠 (실루엣 개성) ───────────────────────────────────
local SPEC_CFG = {
    -- 돌격/정밀 라이플 계열
    ar = { arch = "rifle", extras = {
        { n = "StockPad", size = { 0.24, 0.34, 0.2 }, pos = { 0, -0.05, 2.05 }, role = "glowDim" },
    } },
    carbine = { arch = "rifle", extras = {
        { n = "Handguard", size = { 0.3, 0.22, 0.72 }, pos = { 0, 0.02, -1.05 }, role = "accent" },
        { n = "Foregrip", size = { 0.14, 0.32, 0.16 }, pos = { 0, -0.26, -0.95 }, role = "dark", rxDeg = 12 },
        { n = "StockPad", size = { 0.24, 0.34, 0.2 }, pos = { 0, -0.05, 2.02 }, role = "glowDim" },
    } },
    burst = { arch = "rifle", extras = {
        { n = "Vent1", size = { 0.1, 0.08, 0.3 }, pos = { 0, 0.2, -1.25 }, role = "glow" },
        { n = "Vent2", size = { 0.1, 0.08, 0.3 }, pos = { 0, 0.2, -1.6 }, role = "glow" },
        { n = "Vent3", size = { 0.1, 0.08, 0.3 }, pos = { 0, 0.2, -1.95 }, role = "glow" },
    } },
    dmr = { arch = "rifle", extras = {
        { n = "ScopeLens", shape = "ball", size = { 0.2 }, pos = { 0, 0.25, -0.82 }, role = "glow" },
        { n = "BipodL", size = { 0.05, 0.5, 0.05 }, pos = { -0.12, -0.36, -1.45 }, role = "dark", rzDeg = -18 },
        { n = "BipodR", size = { 0.05, 0.5, 0.05 }, pos = { 0.12, -0.36, -1.45 }, role = "dark", rzDeg = 18 },
        { n = "Cheek", size = { 0.2, 0.12, 0.5 }, pos = { 0, 0.14, 1.2 }, role = "accent" },
    } },
    sonic = { arch = "rifle", extras = {
        { n = "ProngL", size = { 0.06, 0.06, 0.8 }, pos = { -0.14, 0.06, -2.5 }, role = "accent" },
        { n = "ProngR", size = { 0.06, 0.06, 0.8 }, pos = { 0.14, 0.06, -2.5 }, role = "accent" },
        { n = "ResRing", shape = "cyl", size = { 0.08, 0.42 }, pos = { 0, 0.06, -1.3 }, role = "glow", ryDeg = 90 },
    } },
    -- SMG / 전격
    smg = { arch = "smg", extras = {
        { n = "LaserBox", size = { 0.12, 0.1, 0.36 }, pos = { 0.16, 0.02, -0.95 }, role = "accent" },
        { n = "LaserDot", shape = "ball", size = { 0.08 }, pos = { 0.16, 0.02, -1.18 }, role = "glow" },
    } },
    arc = { arch = "smg", extras = {
        { n = "Coil1", shape = "cyl", size = { 0.06, 0.26 }, pos = { 0, 0.05, -0.85 }, role = "glow", ryDeg = 90 },
        { n = "Coil2", shape = "cyl", size = { 0.06, 0.26 }, pos = { 0, 0.05, -1.1 }, role = "glow", ryDeg = 90 },
        { n = "Coil3", shape = "cyl", size = { 0.06, 0.26 }, pos = { 0, 0.05, -1.35 }, role = "glow", ryDeg = 90 },
        { n = "Battery", size = { 0.16, 0.2, 0.42 }, pos = { 0.18, 0.08, 0.25 }, role = "glowDim" },
        { n = "ProngL", size = { 0.05, 0.05, 0.34 }, pos = { -0.08, 0.05, -1.82 }, role = "accent" },
        { n = "ProngR", size = { 0.05, 0.05, 0.34 }, pos = { 0.08, 0.05, -1.82 }, role = "accent" },
    } },
    -- 샷건
    shotgun = { arch = "shotgun", extras = {
        { n = "ShellTube", shape = "cyl", size = { 1.1, 0.12 }, pos = { 0, -0.12, -1.75 }, role = "glowDim", ryDeg = 90 },
        { n = "Bead", shape = "ball", size = { 0.07 }, pos = { 0, 0.19, -2.55 }, role = "glow" },
    } },
    flak = { arch = "shotgun", extras = {
        { n = "FlakDrum", shape = "cyl", size = { 0.3, 0.44 }, pos = { 0, -0.3, -0.35 }, role = "glowDim", ryDeg = 90, special = "mag" },
        { n = "Brake", size = { 0.28, 0.22, 0.3 }, pos = { 0, 0.07, -2.72 }, role = "dark" },
        { n = "FinL", size = { 0.06, 0.26, 0.5 }, pos = { -0.18, 0.07, -2.2 }, role = "accent" },
        { n = "FinR", size = { 0.06, 0.26, 0.5 }, pos = { 0.18, 0.07, -2.2 }, role = "accent" },
    } },
    -- 저격 / 레일
    sniper = { arch = "sniper", extras = {
        { n = "ScopeLens", shape = "ball", size = { 0.2 }, pos = { 0, 0.32, -0.8 }, role = "glow" },
        { n = "BipodL", size = { 0.05, 0.52, 0.05 }, pos = { -0.12, -0.34, -1.8 }, role = "dark", rzDeg = -18 },
        { n = "BipodR", size = { 0.05, 0.52, 0.05 }, pos = { 0.12, -0.34, -1.8 }, role = "dark", rzDeg = 18 },
        { n = "Brake", size = { 0.24, 0.2, 0.26 }, pos = { 0, 0.06, -3.22 }, role = "accent" },
    } },
    rail = { arch = "sniper", extras = {
        { n = "RailTop", size = { 0.05, 0.05, 1.6 }, pos = { 0, 0.14, -2.15 }, role = "accent" },
        { n = "RailBottom", size = { 0.05, 0.05, 1.6 }, pos = { 0, -0.04, -2.15 }, role = "accent" },
        { n = "Capacitor", size = { 0.26, 0.3, 0.6 }, pos = { 0, 0.2, 0.75 }, role = "glowDim" },
        { n = "RearCoil", shape = "cyl", size = { 0.08, 0.34 }, pos = { 0, 0.06, -0.9 }, role = "glow", ryDeg = 90 },
        { n = "ScopeLens", shape = "ball", size = { 0.2 }, pos = { 0, 0.32, -0.8 }, role = "glow" },
    } },
    -- 권총 / 도탄
    revolver = { arch = "pistol", extras = {
        { n = "Hammer", size = { 0.08, 0.16, 0.14 }, pos = { 0, 0.16, 0.34 }, role = "dark", rxDeg = -25 },
        { n = "SightRail", size = { 0.06, 0.04, 0.5 }, pos = { 0, 0.19, -0.2 }, role = "accent" },
    } },
    disc = { arch = "pistol", extras = {
        { n = "Disc1", shape = "cyl", size = { 0.05, 0.34 }, pos = { 0, 0.2, -0.1 }, role = "accent", rzDeg = 90, special = "mag" },
        { n = "Disc2", shape = "cyl", size = { 0.05, 0.34 }, pos = { 0, 0.28, -0.1 }, role = "glow", rzDeg = 90, special = "mag" },
        { n = "ForkL", size = { 0.05, 0.1, 0.34 }, pos = { -0.12, 0.06, -0.82 }, role = "dark" },
        { n = "ForkR", size = { 0.05, 0.1, 0.34 }, pos = { 0.12, 0.06, -0.82 }, role = "dark" },
        { n = "GoldRing", shape = "cyl", size = { 0.06, 0.2 }, pos = { 0, 0.06, -1.0 }, role = "glow", ryDeg = 90, special = "ring" },
    } },
    -- 에너지 / 화염 / 냉기 / 산성
    plasma = { arch = "energy", extras = {
        { n = "PlasmaCore", shape = "ball", size = { 0.34 }, pos = { 0, 0.08, -1.9 }, role = "glow" },
        { n = "Fin1", size = { 0.08, 0.2, 0.3 }, pos = { 0.2, 0.16, -0.7 }, role = "accent" },
        { n = "Fin2", size = { 0.08, 0.2, 0.3 }, pos = { -0.2, 0.16, -0.7 }, role = "accent" },
        { n = "Cell", size = { 0.2, 0.5, 0.3 }, pos = { 0, -0.42, -0.12 }, role = "glow", special = "mag", rxDeg = -7 },
        { n = "Canister", shape = "cyl", size = { 0.5, 0.16 }, pos = { 0.2, -0.1, 0.7 }, role = "glowDim", ryDeg = 90 },
    } },
    cryo = { arch = "energy", extras = {
        { n = "CryoTankL", shape = "cyl", size = { 0.8, 0.2 }, pos = { -0.22, 0.28, 0.35 }, role = "glowDim", ryDeg = 90 },
        { n = "CryoTankR", shape = "cyl", size = { 0.8, 0.2 }, pos = { 0.22, 0.28, 0.35 }, role = "glowDim", ryDeg = 90 },
        { n = "CryoCell", shape = "cyl", size = { 1.1, 0.34 }, pos = { 0, -0.36, -0.3 }, role = "accent", ryDeg = 90, special = "mag" },
        { n = "FrostTip", shape = "ball", size = { 0.3 }, pos = { 0, 0.04, -2.28 }, role = "glow" },
        { n = "Vent", size = { 0.12, 0.1, 0.4 }, pos = { 0, 0.26, -1.1 }, role = "accent" },
    } },
    acid = { arch = "energy", extras = {
        { n = "AcidTank", shape = "ball", size = { 0.5 }, pos = { 0, 0.42, 0.2 }, role = "glowDim" },
        { n = "AcidCell", shape = "cyl", size = { 1.0, 0.38 }, pos = { 0, -0.38, -0.3 }, role = "glowDim", ryDeg = 90, special = "mag" },
        { n = "Nozzle", shape = "cyl", size = { 0.4, 0.12 }, pos = { 0, 0.04, -2.25 }, role = "accent", ryDeg = 90 },
        { n = "DripPipe", size = { 0.1, 0.26, 0.12 }, pos = { 0, -0.22, -1.8 }, role = "dark" },
        { n = "AcidDrop", shape = "ball", size = { 0.12 }, pos = { 0, -0.38, -1.8 }, role = "glow" },
    } },
    flame = { arch = "energy", extras = {
        { n = "FuelTank", shape = "cyl", size = { 0.9, 0.3 }, pos = { 0, -0.34, -0.2 }, role = "glowDim", ryDeg = 90, special = "mag" },
        { n = "PilotLight", shape = "ball", size = { 0.18 }, pos = { 0, 0.04, -2.34 }, role = "glow" },
        { n = "HeatShield", size = { 0.36, 0.1, 0.7 }, pos = { 0, 0.2, -1.5 }, role = "accent" },
        { n = "FuelLine", size = { 0.06, 0.34, 0.06 }, pos = { 0.16, -0.14, 0.1 }, role = "dark" },
    } },
    -- 발사체 / 폭발
    rocket = { arch = "launcher", extras = {
        { n = "ShoulderRest", size = { 0.28, 0.16, 0.6 }, pos = { 0, 0.3, 0.2 }, role = "dark" },
        { n = "TargetBox", size = { 0.2, 0.14, 0.3 }, pos = { 0.22, 0.2, -0.5 }, role = "accent" },
        { n = "RearCone", shape = "cyl", size = { 0.3, 0.5 }, pos = { 0, 0.03, 1.95 }, role = "dark", ryDeg = 90 },
        { n = "Warhead", shape = "ball", size = { 0.22 }, pos = { 0, 0.03, -2.36 }, role = "glow" },
    } },
    grenade = { arch = "launcher", extras = {
        { n = "GrenadeDrum", shape = "cyl", size = { 0.5, 0.46 }, pos = { 0, -0.34, -0.1 }, role = "glowDim", ryDeg = 90, special = "mag" },
        { n = "ArcSight", size = { 0.16, 0.2, 0.3 }, pos = { 0, 0.32, -0.2 }, role = "accent" },
        { n = "RingSight", shape = "cyl", size = { 0.06, 0.24 }, pos = { 0, 0.36, -0.9 }, role = "glow", ryDeg = 90 },
    } },
    voidc = { arch = "launcher", extras = {
        { n = "VoidOrb", shape = "ball", size = { 0.44 }, pos = { 0, 0.03, -2.42 }, role = "glow", special = "core" },
        { n = "VoidCell", size = { 0.26, 0.46, 0.36 }, pos = { 0, -0.42, -0.15 }, role = "glowDim", special = "mag" },
        { n = "GravRing1", shape = "cyl", size = { 0.06, 0.6 }, pos = { 0, 0.03, -2.3 }, role = "accent", ryDeg = 90 },
        { n = "GravRing2", shape = "cyl", size = { 0.06, 0.74 }, pos = { 0, 0.03, -2.7 }, role = "accent", ryDeg = 90 },
        { n = "ShardL", size = { 0.08, 0.42, 0.4 }, pos = { -0.26, 0.1, -0.6 }, role = "dark" },
        { n = "ShardR", size = { 0.08, 0.42, 0.4 }, pos = { 0.26, 0.1, -0.6 }, role = "dark" },
    } },
    harpoon = { arch = "launcher", extras = {
        { n = "HarpoonRail", size = { 0.1, 0.1, 2.6 }, pos = { 0, 0.3, -1.5 }, role = "accent" },
        { n = "WinchDrum", shape = "cyl", size = { 0.34, 0.4 }, pos = { 0.26, 0.02, 0.5 }, role = "glowDim", ryDeg = 90 },
        { n = "BarbTip", size = { 0.16, 0.16, 0.34 }, pos = { 0, 0.3, -2.9 }, role = "glow" },
        { n = "HarpoonShaft", size = { 0.06, 0.06, 1.2 }, pos = { 0, 0.3, -2.1 }, role = "dark" },
        { n = "GasCell", size = { 0.18, 0.4, 0.3 }, pos = { 0, -0.4, -0.1 }, role = "glowDim", special = "mag" },
    } },
    swarm = { arch = "launcher", extras = {
        { n = "SwarmPod", size = { 0.4, 0.34, 1.0 }, pos = { 0, 0.34, -0.6 }, role = "glowDim" },
        { n = "SwarmMag", size = { 0.3, 0.5, 0.42 }, pos = { 0, -0.44, -0.15 }, role = "glowDim", special = "mag" },
        { n = "Tube1", shape = "ball", size = { 0.14 }, pos = { -0.12, 0.34, -1.16 }, role = "glow" },
        { n = "Tube2", shape = "ball", size = { 0.14 }, pos = { 0.12, 0.34, -1.16 }, role = "glow" },
        { n = "FinL", size = { 0.06, 0.3, 0.5 }, pos = { -0.24, 0.03, 1.2 }, role = "accent" },
        { n = "FinR", size = { 0.06, 0.3, 0.5 }, pos = { 0.24, 0.03, 1.2 }, role = "accent" },
    } },
    -- 유도 / 특수
    seeker = { arch = "launcher", extras = {
        { n = "TwinBarrel", shape = "cyl", size = { 1.0, 0.2 }, pos = { 0.2, 0.03, -1.75 }, role = "dark", ryDeg = 90 },
        { n = "SideMag", size = { 0.26, 0.46, 0.44 }, pos = { 0.32, -0.1, 0 }, role = "glowDim", special = "mag" },
        { n = "RadarDish", shape = "cyl", size = { 0.08, 0.44 }, pos = { 0, 0.36, 0.2 }, role = "accent", ryDeg = 90 },
        { n = "Fin1", size = { 0.36, 0.06, 0.3 }, pos = { 0, 0.03, -2.0 }, role = "accent" },
        { n = "Fin2", size = { 0.06, 0.36, 0.3 }, pos = { 0, 0.03, -2.0 }, role = "accent" },
    } },
    singularity = { arch = "launcher", extras = {
        { n = "BlackCore", shape = "ball", size = { 0.5 }, pos = { 0, 0.03, -2.44 }, role = "glowDim", special = "core" },
        { n = "EmberCell", size = { 0.28, 0.5, 0.4 }, pos = { 0, -0.44, -0.15 }, role = "glow", special = "mag" },
        { n = "Accretion1", shape = "cyl", size = { 0.06, 0.8 }, pos = { 0, 0.03, -2.36 }, role = "accent", ryDeg = 90 },
        { n = "Accretion2", shape = "cyl", size = { 0.06, 0.96 }, pos = { 0, 0.03, -2.78 }, role = "glow", ryDeg = 90 },
        { n = "StabilizerL", size = { 0.08, 0.4, 0.5 }, pos = { -0.28, 0.12, -0.8 }, role = "dark" },
        { n = "StabilizerR", size = { 0.08, 0.4, 0.5 }, pos = { 0.28, 0.12, -0.8 }, role = "dark" },
        { n = "EmberVent", size = { 0.14, 0.1, 0.5 }, pos = { 0, 0.26, 0.6 }, role = "accent" },
    } },
    -- 어드민 (sovereign) · 미니건 · 석궁 · 쌍권총
    sovereign = { arch = "launcher", extras = {
        { n = "OmegaCore", shape = "ball", size = { 0.44 }, pos = { 0, 0.03, -2.36 }, role = "glow", special = "core" },
        { n = "HaloRing", shape = "cyl", size = { 0.07, 0.9 }, pos = { 0, 0.03, -2.0 }, role = "accent", ryDeg = 90, special = "ring" },
        { n = "CrestL", size = { 0.08, 0.5, 0.9 }, pos = { -0.32, 0.22, 0.3 }, role = "accent", rzDeg = -24 },
        { n = "CrestR", size = { 0.08, 0.5, 0.9 }, pos = { 0.32, 0.22, 0.3 }, role = "accent", rzDeg = 24 },
        { n = "Crown1", size = { 0.08, 0.26, 0.08 }, pos = { 0, 0.42, -0.4 }, role = "glow" },
        { n = "Crown2", size = { 0.08, 0.34, 0.08 }, pos = { 0, 0.46, 0.0 }, role = "glow" },
        { n = "Crown3", size = { 0.08, 0.26, 0.08 }, pos = { 0, 0.42, 0.4 }, role = "glow" },
    } },
    minigun = { arch = "minigun", extras = {
        { n = "AmmoBelt", size = { 0.14, 0.34, 0.5 }, pos = { -0.26, -0.14, 0.3 }, role = "accent" },
        { n = "MotorBox", size = { 0.3, 0.26, 0.42 }, pos = { 0, 0.28, 0.5 }, role = "glowDim" },
    } },
    crossbow = { arch = "bow", extras = {
        { n = "LimbL", size = { 0.55, 0.07, 0.12 }, pos = { -0.62, 0, -1.12 }, role = "accent", ryDeg = 38 },
        { n = "LimbR", size = { 0.55, 0.07, 0.12 }, pos = { 0.62, 0, -1.12 }, role = "accent", ryDeg = -38 },
        { n = "Stirrup", size = { 0.26, 0.08, 0.08 }, pos = { 0, 0.16, -2.25 }, role = "dark" },
        { n = "Scope", shape = "cyl", size = { 0.4, 0.16 }, pos = { 0, 0.3, -0.4 }, role = "glowDim", ryDeg = 90 },
    } },
    twin = { arch = "dual", extras = {
        { n = "Sight", size = { 0.06, 0.05, 0.4 }, pos = { 0, 0.19, -0.2 }, role = "accent" },
        { n = "Compensator", size = { 0.16, 0.1, 0.14 }, pos = { 0, 0.06, -0.9 }, role = "glow" },
    } },
}

-- ViewportFrame 미리보기: 원점 가운데 정렬용 이동값 (총신 -Z ~ +2 studs → 중심 ≈ -0.65)
local PREVIEW_CENTER = CFrame.new(0, 0.05, 0.65)

-- ── 무기별 스펙 캐시 ──────────────────────────────────────────────────────────
local specCache = {}

-- id → { arch, dual, body = {size,pos}, parts = { ... } } (아키타입 파츠 + 전용 파츠)
function WeaponModels.spec(id)
    if specCache[id] then return specCache[id] end
    local cfg = SPEC_CFG[id]
    if not cfg then return nil end
    local arch = ARCHETYPES[cfg.arch]
    if not arch then return nil end
    local parts = {}
    for _, p in ipairs(arch.parts) do
        parts[#parts + 1] = p
    end
    for _, p in ipairs(cfg.extras or {}) do
        parts[#parts + 1] = p
    end
    local spec = { id = id, arch = cfg.arch, dual = arch.dual == true, body = arch.body, parts = parts }
    for _, p in ipairs(WeaponDetail.parts(cfg.arch, spec, (Weapons.get(id) or {}).zoom == true)) do parts[#parts + 1] = p end
    specCache[id] = spec
    return spec
end

-- 28종 모두 스펙이 있는지 (검증·런타임 테스트용)
function WeaponModels.coveredIds()
    local out = {}
    for _, id in ipairs(Weapons.Order) do
        if specCache[id] or SPEC_CFG[id] then out[#out + 1] = id end
    end
    return out
end

-- 무기 정의의 색·글로우로 파츠 역할별 색/재질 결정
function WeaponModels.styleFor(def, role)
    if role == "body" then
        return def.color:Lerp(Color3.fromRGB(34, 38, 48), 0.8), Enum.Material.SmoothPlastic
    elseif role == "shell" then
        return def.color:Lerp(Color3.fromRGB(62, 68, 82), 0.62), Enum.Material.SmoothPlastic
    elseif role == "steel" then
        return Color3.fromRGB(96, 104, 120), Enum.Material.Metal
    elseif role == "rubber" then
        return Color3.fromRGB(13, 14, 18), Enum.Material.SmoothPlastic
    elseif role == "glass" then
        return def.glow or def.color, Enum.Material.Glass
    elseif role == "dark" then
        return Color3.fromRGB(24, 28, 36), Enum.Material.Metal
    elseif role == "accent" then
        return def.color, Enum.Material.Neon
    elseif role == "glowDim" then
        return def.color:Lerp(Color3.new(0.08, 0.09, 0.11), 0.45), Enum.Material.SmoothPlastic
    end
    return def.glow or def.color, Enum.Material.Neon
end

-- 등급(희귀도) — 상점/훈련 UI 색상용 (가격·전용 여부 기준)
function WeaponModels.rarity(def)
    if def.adminOnly then
        return { id = "mythic", ko = "신화", en = "Mythic", color = Color3.fromRGB(255, 194, 61) }
    end
    if def.storyOnly then
        return { id = "mythic", ko = "신화", en = "Mythic", color = Color3.fromRGB(255, 45, 85) }
    end
    local p = def.price or 0
    if p >= 6000 then
        return { id = "legend", ko = "전설", en = "Legendary", color = Color3.fromRGB(255, 207, 92) }
    elseif p >= 4000 then
        return { id = "epic", ko = "영웅", en = "Epic", color = Color3.fromRGB(157, 123, 255) }
    elseif p >= 2000 then
        return { id = "rare", ko = "희귀", en = "Rare", color = Color3.fromRGB(56, 232, 255) }
    end
    return { id = "common", ko = "일반", en = "Common", color = Color3.fromRGB(77, 255, 158) }
end

-- 총을 parent 아래에 조립한다.
--   opts.preview = true    → ViewportFrame 미리보기용 (원점 가운데 정렬 · Anchored)
--   opts.preview 생략      → 1인칭 뷰모델 좌표 (총신이 -Z · Camera 아래 Folder 용)
-- 반환: { { part=Part, name, group, special, base=CFrame, baseSize=Vector3 }, ... }
function WeaponModels.build(def, parent, opts)
    opts = opts or {}
    if type(def) == "string" then def = Weapons.get(def) end
    if not def then return {} end
    local spec = WeaponModels.spec(def.id)
    if not spec then return {} end
    local entries = {}

    local function addPart(part, group, xOff)
        local p = Instance.new(part.shape == "wedge" and "WedgePart" or "Part")
        p.Name = group and (group .. "_" .. part.n) or part.n
        p.Anchored = true
        p.CanCollide = false
        p.CanQuery = false
        p.CanTouch = false
        p.CastShadow = false
        p.Massless = true
        local shapeType = part.shape or "box"
        local baseSize
        if shapeType == "cyl" then
            p.Shape = Enum.PartType.Cylinder
            baseSize = Vector3.new(part.size[1], part.size[2], part.size[2])
        elseif shapeType == "ball" then
            p.Shape = Enum.PartType.Ball
            baseSize = Vector3.new(part.size[1], part.size[1], part.size[1])
        else
            baseSize = Vector3.new(part.size[1], part.size[2], part.size[3])
        end
        p.Size = baseSize
        local col, mat = WeaponModels.styleFor(def, part.role or "body")
        p.Color = col
        p.Material = mat
        p.Transparency = (opts.preview and part.special == "fx") and 1 or part.tr or 0 -- 미리보기에서는 총구 불꽃을 켜지 않는다
        local pos = part.pos or {}
        local localCF = CFrame.new((pos[1] or 0) + (xOff or 0), pos[2] or 0, pos[3] or 0)
            * CFrame.Angles(math.rad(part.rxDeg or 0), math.rad(part.ryDeg or 0), math.rad(part.rzDeg or 0))
        if opts.preview then
            localCF = PREVIEW_CENTER * localCF
        end
        p.CFrame = localCF
        p.Parent = parent
        entries[#entries + 1] = {
            part = p, name = part.n, group = group,
            special = (not opts.preview) and part.special or nil,
            base = localCF, baseSize = baseSize, baseTr = part.tr or 0,
        }
    end

    if spec.dual then
        -- 쌍권총(트윈 탤론): 왼손(L)·오른손(R) 두 벌
        addPart({ n = "Body", size = spec.body.size, pos = spec.body.pos, role = "body" }, "R", 0.36)
        for _, part in ipairs(spec.parts) do addPart(part, "R", 0.36) end
        addPart({ n = "Body", size = spec.body.size, pos = spec.body.pos, role = "body" }, "L", -0.36)
        for _, part in ipairs(spec.parts) do addPart(part, "L", -0.36) end
    else
        addPart({ n = "Body", size = spec.body.size, pos = spec.body.pos, role = "body" })
        for _, part in ipairs(spec.parts) do addPart(part) end
    end
    return entries
end

return WeaponModels
