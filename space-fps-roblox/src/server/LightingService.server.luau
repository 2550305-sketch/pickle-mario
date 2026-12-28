--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — LightingService (Script, ServerScriptService.Server)
--  v7.52 로블록스 퀄리티 업그레이드 — 조명 · 대기 · 후처리 프리셋
--
--   · Lighting.Technology = Enum.Technology.Future (pcall — 실행 중 읽기 전용인 곳에서도 오류 없음)
--   · Atmosphere · BloomEffect · ColorCorrectionEffect · SunRaysEffect · DepthOfFieldEffect(약하게) · Sky
--   · 프리셋: 대기실(lobby) · 연습장(training) · 공용/개인 공터(public_lot · private_lot)
--             전투 맵 7종(neon · yard · core · castle · desert · snow · rooftop)
--             스토리 25행성(story_<행성 id> — StoryData 행성 팔레트·캠페인 분위기로 자동 생성)
--             10-5 최종 보스 2페이즈(final_p2 — 암전 + 붉은 분위기)
--   · 플레이어 속성(InMode · ArenaId · ModeId · Zone) 변화를 감지해 TweenService 로 부드럽게 전환한다.
--     (여러 명이 서로 다른 곳에 있으면 우선순위: final_p2 > story > 전투 아레나 > 연습장/공터 > 대기실,
--      같은 우선순위면 가장 최근에 바뀐 플레이어 기준)
--   · ModeService 가 최종 보스 페이즈 2 진입 시 Lighting.setFinalPhase2(player, true) 를 호출한다.
--
--  ※ 로블록스 기본 카메라 설정도 여기서 맞춘다 — Classic 카메라 · 줌 최소 0.5(1인칭) · 최대 28(3인칭).
--     이동·점프·카메라 확대·축소는 로블록스 기본 조작을 그대로 쓴다 (커스텀 이동/점프 UI 없음).
-- ============================================================================

local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterPlayer = game:GetService("StarterPlayer")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Modes = require(Shared:WaitForChild("Modes"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local S = GameConfig.STUD_PER_METER
local ATTRS = GameConfig.ATTRS

-- ── 로블록스 기본 카메라 설정 (Classic + 줌 0.5~28) ─────────────────────────────
pcall(function()
    StarterPlayer.CameraMode = Enum.CameraMode.Classic
    StarterPlayer.CameraMinZoomDistance = GameConfig.CAMERA.MIN_ZOOM
    StarterPlayer.CameraMaxZoomDistance = GameConfig.CAMERA.MAX_ZOOM
end)

local function applyCameraToPlayer(player)
    pcall(function()
        player.CameraMode = Enum.CameraMode.Classic
        player.CameraMinZoomDistance = GameConfig.CAMERA.MIN_ZOOM
        player.CameraMaxZoomDistance = GameConfig.CAMERA.MAX_ZOOM
    end)
end

-- ── Future 조명 (pcall 안전) ──────────────────────────────────────────────────
pcall(function()
    Lighting.Technology = Enum.Technology.Future
end)
Lighting.GlobalShadows = true
Lighting.ShadowSoftness = 0.35
Lighting.Brightness = 2.2
Lighting.ClockTime = 14.5
Lighting.Ambient = Color3.fromRGB(96, 104, 114)
Lighting.OutdoorAmbient = Color3.fromRGB(150, 158, 168)
Lighting.FogColor = GameConfig.ZONES.PublicLot.fogColor
Lighting.FogStart = 320
Lighting.FogEnd = 760

-- ── 후처리 인스턴스 (한 번 만들고 프리셋 값만 Tween) ──────────────────────────────
local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
atmosphere.Name = "SF_Atmosphere"
atmosphere.Density = 0.15
atmosphere.Offset = 0.1
atmosphere.Color = Color3.fromRGB(140, 170, 200)
atmosphere.Decay = Color3.fromRGB(106, 132, 160)
atmosphere.Glare = 0.1
atmosphere.Haze = 1.4
atmosphere.Parent = Lighting

local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
bloom.Name = "SF_Bloom"
bloom.Enabled = true
bloom.Intensity = 0.4
bloom.Size = 0.55
bloom.Threshold = 0.95
bloom.Parent = Lighting

local colorCorrection = Lighting:FindFirstChildOfClass("ColorCorrectionEffect") or Instance.new("ColorCorrectionEffect")
colorCorrection.Name = "SF_ColorCorrection"
colorCorrection.Enabled = true
colorCorrection.Brightness = 0
colorCorrection.Contrast = 0.04
colorCorrection.Saturation = 0.04
colorCorrection.TintColor = Color3.fromRGB(255, 255, 255)
colorCorrection.Parent = Lighting

local sunRays = Lighting:FindFirstChildOfClass("SunRaysEffect") or Instance.new("SunRaysEffect")
sunRays.Name = "SF_SunRays"
sunRays.Enabled = true
sunRays.Intensity = 0.05
sunRays.Spread = 0.6
sunRays.Parent = Lighting

-- DepthOfFieldEffect — 약하게 (FarIntensity 0.06~0.16 · NearIntensity 0.01~0.03)
local depthOfField = Lighting:FindFirstChildOfClass("DepthOfFieldEffect") or Instance.new("DepthOfFieldEffect")
depthOfField.Name = "SF_DepthOfField"
depthOfField.Enabled = true
depthOfField.FarIntensity = 0.08
depthOfField.FocusDistance = 60
depthOfField.InFocusRadius = 55
depthOfField.NearIntensity = 0.02
depthOfField.Parent = Lighting

-- Sky — 별하늘/우주/밤 프리셋에서만 Lighting 에 붙인다 (낮 프리셋은 기본 하늘 + Atmosphere)
local sky = Lighting:FindFirstChildOfClass("Sky") or Instance.new("Sky")
sky.Name = "SF_Sky"
sky.StarCount = 2500
sky.CelestialBodiesShown = false
sky.MoonAngularSize = 11
sky.SunAngularSize = 5
sky.Parent = nil

-- ── 프리셋 정의 ───────────────────────────────────────────────────────────────
local function C(hex)
    return Color3.fromRGB(bit32.band(bit32.rshift(hex, 16), 0xFF), bit32.band(bit32.rshift(hex, 8), 0xFF), bit32.band(hex, 0xFF))
end

local function preset(o)
    -- 필수 필드 기본값 + 덮어쓰기
    local base = {
        brightness = 2.4, clockTime = 14.5,
        ambient = Color3.fromRGB(104, 110, 122), outdoorAmbient = Color3.fromRGB(160, 168, 180),
        exposure = 0, diffuse = 0.4, specular = 0.3,
        fogColor = Color3.fromRGB(12, 28, 40), fogStart = 260, fogEnd = 760,
        shiftTop = Color3.fromRGB(0, 0, 0), shiftBottom = Color3.fromRGB(0, 0, 0),
        atm = { density = 0.14, offset = 0.1, color = Color3.fromRGB(140, 170, 200), decay = Color3.fromRGB(106, 132, 160), glare = 0.1, haze = 1.4 },
        bloom = { intensity = 0.35, size = 0.55, threshold = 0.95 },
        cc = { brightness = 0, contrast = 0.04, saturation = 0.04, tint = Color3.fromRGB(255, 255, 255) },
        sunRays = { intensity = 0.05, spread = 0.6 },
        dof = { far = 0.08, focus = 60, radius = 55, near = 0.02 },
        sky = { enabled = false, starCount = 0, celestial = false },
    }
    for k, v in pairs(o) do
        if type(v) == "table" and type(base[k]) == "table" then
            for k2, v2 in pairs(v) do base[k][k2] = v2 end
        else
            base[k] = v
        end
    end
    return base
end

local PRESETS = {}

-- 대기실 — 차가운 실내 네온, 은은한 블룸
PRESETS.lobby = preset({
    brightness = 1.6, clockTime = 14.5,
    ambient = Color3.fromRGB(74, 80, 108), outdoorAmbient = Color3.fromRGB(84, 90, 122),
    exposure = 0.12, diffuse = 0.3, specular = 0.7,
    fogColor = Color3.fromRGB(10, 14, 28), fogStart = 500, fogEnd = 2400,
    atm = { density = 0, offset = 0, haze = 0, glare = 0, color = Color3.fromRGB(120, 140, 190), decay = Color3.fromRGB(70, 80, 130) },
    bloom = { intensity = 0.42, size = 18, threshold = 1.35 },
    cc = { brightness = 0.01, contrast = 0.1, saturation = 0.05, tint = Color3.fromRGB(246, 248, 255) },
    sunRays = { intensity = 0, spread = 0.5 },
    dof = { far = 0, focus = 80, radius = 200, near = 0 },
})

-- 사격 연습장 — 밝고 깨끗한 실내
PRESETS.training = preset({
    brightness = 2.8, clockTime = 13.0,
    ambient = Color3.fromRGB(196, 200, 207), outdoorAmbient = Color3.fromRGB(204, 208, 214), -- 원본처럼 흰 실내
    exposure = 0.05, diffuse = 0.45, specular = 0.25,
    fogColor = Color3.fromRGB(200, 212, 224), fogStart = 300, fogEnd = 900,
    atm = { density = 0.06, haze = 0.8, color = Color3.fromRGB(210, 224, 236), decay = Color3.fromRGB(170, 186, 200), glare = 0.05 },
    bloom = { intensity = 0.16, size = 0.45, threshold = 1.05 },
    cc = { brightness = 0.03, contrast = 0.02, saturation = 0.0, tint = Color3.fromRGB(250, 252, 255) },
    sunRays = { intensity = 0.05, spread = 0.5 },
    dof = { far = 0.04, focus = 80, radius = 70, near = 0.01 },
})

-- 공용/개인 공터 — 탁 트인 주간 하늘
PRESETS.public_lot = preset({
    brightness = 2.7, clockTime = 14.0,
    ambient = Color3.fromRGB(120, 134, 148), outdoorAmbient = Color3.fromRGB(176, 192, 206),
    exposure = 0.03, diffuse = 0.5, specular = 0.3,
    fogColor = GameConfig.ZONES.PublicLot.fogColor, fogStart = 320, fogEnd = 760,
    atm = { density = 0.18, haze = 1.6, color = Color3.fromRGB(150, 190, 214), decay = Color3.fromRGB(120, 156, 180), glare = 0.12 },
    bloom = { intensity = 0.26, size = 0.5, threshold = 1.0 },
    cc = { brightness = 0.0, contrast = 0.05, saturation = 0.06, tint = Color3.fromRGB(246, 252, 255) },
    sunRays = { intensity = 0.1, spread = 0.6 },
    dof = { far = 0.05, focus = 90, radius = 80, near = 0.01 },
})
PRESETS.private_lot = PRESETS.public_lot

-- 전투 맵 7종 ────────────────────────────────────────────────────────────────
PRESETS.neon = preset({ -- 네온 사이버 아레나 — 한밤중 보랏빛 네온
    brightness = 2.4, clockTime = 0.6,
    ambient = Color3.fromRGB(110, 114, 158), outdoorAmbient = Color3.fromRGB(124, 130, 178),
    exposure = 0.4, diffuse = 0.3, specular = 0.5,
    fogColor = C(0x070d18), fogStart = 26 * S, fogEnd = 96 * S,
    shiftTop = Color3.fromRGB(10, 14, 40), shiftBottom = Color3.fromRGB(16, 8, 40),
    atm = { density = 0.3, offset = 0.15, color = C(0x8a7ad8), decay = C(0x3a3a90), glare = 0.25, haze = 2.2 },
    bloom = { intensity = 0.95, size = 0.8, threshold = 0.82 },
    cc = { brightness = 0.0, contrast = 0.13, saturation = 0.2, tint = Color3.fromRGB(214, 226, 255) },
    sunRays = { intensity = 0.0, spread = 0.5 },
    dof = { far = 0.1, focus = 48, radius = 44, near = 0.02 },
    sky = { enabled = true, starCount = 3600, celestial = false },
})

PRESETS.yard = preset({ -- 컨테이너 야드 — 노을빛 항만
    brightness = 2.2, clockTime = 17.6,
    ambient = Color3.fromRGB(96, 72, 62), outdoorAmbient = Color3.fromRGB(206, 138, 96),
    exposure = 0.04, diffuse = 0.5, specular = 0.25,
    fogColor = C(0x3a2418), fogStart = 22 * S, fogEnd = 96 * S,
    shiftTop = Color3.fromRGB(70, 34, 16), shiftBottom = Color3.fromRGB(30, 12, 8),
    atm = { density = 0.32, offset = 0.12, color = C(0xffb070), decay = C(0x7a3a1e), glare = 0.4, haze = 2.6 },
    bloom = { intensity = 0.6, size = 0.65, threshold = 0.9 },
    cc = { brightness = 0.02, contrast = 0.09, saturation = 0.14, tint = Color3.fromRGB(255, 232, 214) },
    sunRays = { intensity = 0.18, spread = 0.85 },
    dof = { far = 0.08, focus = 60, radius = 52, near = 0.02 },
})

PRESETS.core = preset({ -- 스페이스 코어 — 심우주 정거장
    brightness = 1.45, clockTime = 0.25,
    ambient = Color3.fromRGB(98, 126, 138), outdoorAmbient = Color3.fromRGB(114, 148, 160),
    exposure = 0.36, diffuse = 0.3, specular = 0.55,
    fogColor = C(0x03121a), fogStart = 24 * S, fogEnd = 100 * S,
    shiftTop = Color3.fromRGB(4, 20, 28), shiftBottom = Color3.fromRGB(8, 6, 26),
    atm = { density = 0.26, offset = 0.14, color = C(0x4dffd0), decay = C(0x143a4a), glare = 0.22, haze = 2.0 },
    bloom = { intensity = 0.9, size = 0.78, threshold = 0.82 },
    cc = { brightness = 0.0, contrast = 0.12, saturation = 0.16, tint = Color3.fromRGB(214, 255, 250) },
    sunRays = { intensity = 0.0, spread = 0.5 },
    dof = { far = 0.1, focus = 50, radius = 46, near = 0.02 },
    sky = { enabled = true, starCount = 4500, celestial = false },
})

PRESETS.castle = preset({ -- 중세 성 — 황혼
    brightness = 1.95, clockTime = 18.3,
    ambient = Color3.fromRGB(78, 68, 104), outdoorAmbient = Color3.fromRGB(150, 118, 138),
    exposure = 0.03, diffuse = 0.45, specular = 0.25,
    fogColor = C(0x2b2740), fogStart = 22 * S, fogEnd = 96 * S,
    shiftTop = Color3.fromRGB(40, 28, 60), shiftBottom = Color3.fromRGB(20, 14, 30),
    atm = { density = 0.28, offset = 0.12, color = C(0xb08ad0), decay = C(0x4a3660), glare = 0.28, haze = 2.3 },
    bloom = { intensity = 0.55, size = 0.65, threshold = 0.9 },
    cc = { brightness = 0.0, contrast = 0.1, saturation = 0.1, tint = Color3.fromRGB(240, 226, 255) },
    sunRays = { intensity = 0.12, spread = 0.8 },
    dof = { far = 0.09, focus = 56, radius = 50, near = 0.02 },
})

PRESETS.desert = preset({ -- 사막 유적 — 작열하는 한낮
    brightness = 3.0, clockTime = 12.8,
    ambient = Color3.fromRGB(140, 122, 96), outdoorAmbient = Color3.fromRGB(226, 204, 166),
    exposure = 0.06, diffuse = 0.55, specular = 0.2,
    fogColor = C(0xbf9a6a), fogStart = 30 * S, fogEnd = 120 * S,
    shiftTop = Color3.fromRGB(50, 34, 14), shiftBottom = Color3.fromRGB(40, 28, 12),
    atm = { density = 0.3, offset = 0.1, color = C(0xffe2a8), decay = C(0x9a7444), glare = 0.35, haze = 1.9 },
    bloom = { intensity = 0.42, size = 0.55, threshold = 0.98 },
    cc = { brightness = 0.03, contrast = 0.07, saturation = 0.1, tint = Color3.fromRGB(255, 244, 224) },
    sunRays = { intensity = 0.2, spread = 0.7 },
    dof = { far = 0.06, focus = 80, radius = 70, near = 0.01 },
})

PRESETS.snow = preset({ -- 설원 기지 — 눈보라
    brightness = 2.5, clockTime = 10.5,
    ambient = Color3.fromRGB(150, 168, 188), outdoorAmbient = Color3.fromRGB(212, 228, 244),
    exposure = 0.03, diffuse = 0.55, specular = 0.3,
    fogColor = C(0xd2e3f4), fogStart = 18 * S, fogEnd = 88 * S,
    shiftTop = Color3.fromRGB(180, 200, 224), shiftBottom = Color3.fromRGB(150, 170, 200),
    atm = { density = 0.42, offset = 0.16, color = C(0xe8f4ff), decay = C(0x8ea6c0), glare = 0.18, haze = 3.0 },
    bloom = { intensity = 0.44, size = 0.6, threshold = 0.95 },
    cc = { brightness = 0.04, contrast = 0.03, saturation = -0.04, tint = Color3.fromRGB(238, 248, 255) },
    sunRays = { intensity = 0.04, spread = 0.5 },
    dof = { far = 0.07, focus = 44, radius = 40, near = 0.02 },
})

PRESETS.rooftop = preset({ -- 빌딩 옥상 — 야경 스카이라인
    brightness = 1.8, clockTime = 21.5,
    ambient = Color3.fromRGB(100, 110, 138), outdoorAmbient = Color3.fromRGB(120, 134, 166),
    exposure = 0.32, diffuse = 0.35, specular = 0.45,
    fogColor = C(0x141a28), fogStart = 26 * S, fogEnd = 108 * S,
    shiftTop = Color3.fromRGB(10, 14, 30), shiftBottom = Color3.fromRGB(20, 12, 26),
    atm = { density = 0.22, offset = 0.12, color = C(0x6a80b0), decay = C(0x1e2a44), glare = 0.2, haze = 2.0 },
    bloom = { intensity = 0.72, size = 0.7, threshold = 0.88 },
    cc = { brightness = 0.0, contrast = 0.1, saturation = 0.08, tint = Color3.fromRGB(226, 236, 255) },
    sunRays = { intensity = 0.0, spread = 0.5 },
    dof = { far = 0.09, focus = 54, radius = 48, near = 0.02 },
    sky = { enabled = true, starCount = 1800, celestial = true },
})

-- 10-5 최종 보스 2페이즈 — 암전 + 붉은 분위기
PRESETS.final_p2 = preset({
    brightness = 0.95, clockTime = 0.0,
    ambient = Color3.fromRGB(58, 12, 18), outdoorAmbient = Color3.fromRGB(92, 22, 28),
    exposure = -0.05, diffuse = 0.25, specular = 0.5,
    fogColor = C(0x1a0308), fogStart = 14 * S, fogEnd = 70 * S,
    shiftTop = Color3.fromRGB(40, 4, 8), shiftBottom = Color3.fromRGB(18, 2, 4),
    atm = { density = 0.55, offset = 0.18, color = C(0xe0283a), decay = C(0x4a0a12), glare = 0.35, haze = 4.0 },
    bloom = { intensity = 1.25, size = 1.0, threshold = 0.72 },
    cc = { brightness = -0.06, contrast = 0.22, saturation = 0.12, tint = Color3.fromRGB(255, 170, 170) },
    sunRays = { intensity = 0.0, spread = 0.4 },
    dof = { far = 0.16, focus = 34, radius = 30, near = 0.03 },
    sky = { enabled = true, starCount = 1200, celestial = true },
})

-- 스토리 행성 — StoryData 행성 팔레트·캠페인 분위기로 자동 생성 (story_<행성 id>)
local storyCache = {}
local function storyPreset(arenaId)
    if storyCache[arenaId] then return storyCache[arenaId] end
    local pid = string.match(arenaId, "^story_(.+)$")
    local planet = nil
    for _, p in ipairs(StoryData.PLANETS) do
        if p.id == pid then planet = p; break end
    end
    if not planet then return PRESETS.lobby end
    local accent = (planet.pal and planet.pal.accent) or planet.accent or 0x38e8ff
    local wall = (planet.pal and planet.pal.wall) or 0x27405f
    local fogHex = (planet.fog and planet.fog.color) or 0x0c1c28
    local fogNear = (planet.fog and planet.fog.near) or 24
    local fogFar = (planet.fog and planet.fog.far) or 98
    local isFinal = planet.camp == StoryData.FINAL_CAMP and planet.loc == 9
    local P
    if isFinal then
        -- 오버로드 코어 — 피의 심연 (페이즈 2 는 final_p2 로 더 어두워진다)
        P = preset({
            brightness = 1.35, clockTime = 0.1,
            ambient = Color3.fromRGB(116, 72, 86), outdoorAmbient = Color3.fromRGB(146, 84, 98),
            exposure = 0.2, diffuse = 0.3, specular = 0.5,
            fogColor = C(0x1c0812), fogStart = 18 * S, fogEnd = 84 * S,
            shiftTop = Color3.fromRGB(36, 8, 18), shiftBottom = Color3.fromRGB(16, 4, 10),
            atm = { density = 0.42, offset = 0.15, color = C(0xc83a5a), decay = C(0x3a0e1c), glare = 0.3, haze = 3.2 },
            bloom = { intensity = 1.0, size = 0.9, threshold = 0.78 },
            cc = { brightness = -0.02, contrast = 0.16, saturation = 0.14, tint = Color3.fromRGB(255, 210, 220) },
            sunRays = { intensity = 0.0, spread = 0.5 },
            dof = { far = 0.13, focus = 40, radius = 36, near = 0.02 },
            sky = { enabled = true, starCount = 1600, celestial = true },
        })
    elseif planet.camp == 0 then
        -- 1부 우주 방위대 — 밝고 선명한 행성 전선
        --   소행성·궤도 정거장·네뷸라는 우주 공간이므로 별이 뜬 밤하늘, 화성·빙결 위성은 낮
        local space = planet.id == "asteroid" or planet.id == "orbit" or planet.id == "nebula"
        P = preset({
            brightness = 2.4, clockTime = space and 0.3 or 13.5,
            ambient = Color3.fromRGB(110, 118, 134), outdoorAmbient = Color3.fromRGB(176, 184, 200),
            exposure = space and 0.22 or 0.04, diffuse = 0.45, specular = 0.3,
            fogColor = C(fogHex), fogStart = fogNear * S, fogEnd = fogFar * S,
            atm = { density = 0.2, offset = 0.1, color = C(accent), decay = C(wall), glare = 0.18, haze = 1.6 },
            bloom = { intensity = 0.48, size = 0.6, threshold = 0.95 },
            cc = { brightness = 0.01, contrast = 0.07, saturation = 0.1, tint = Color3.fromRGB(244, 250, 255) },
            sunRays = { intensity = 0.14, spread = 0.7 },
            dof = { far = 0.08, focus = 62, radius = 54, near = 0.02 },
            sky = { enabled = space, starCount = 3200, celestial = false },
        })
    elseif planet.camp == 1 then
        -- 2부 암흑 제국 — 어두운 재·강철·보랏빛
        P = preset({
            brightness = 1.7, clockTime = 19.5,
            ambient = Color3.fromRGB(104, 90, 112), outdoorAmbient = Color3.fromRGB(140, 116, 146),
            exposure = 0.2, diffuse = 0.35, specular = 0.4,
            fogColor = C(fogHex), fogStart = fogNear * S, fogEnd = fogFar * S,
            shiftTop = Color3.fromRGB(34, 16, 30), shiftBottom = Color3.fromRGB(14, 8, 16),
            atm = { density = 0.34, offset = 0.14, color = C(accent), decay = C(wall), glare = 0.24, haze = 2.5 },
            bloom = { intensity = 0.7, size = 0.72, threshold = 0.86 },
            cc = { brightness = -0.01, contrast = 0.12, saturation = 0.08, tint = Color3.fromRGB(240, 224, 250) },
            sunRays = { intensity = 0.06, spread = 0.6 },
            dof = { far = 0.1, focus = 52, radius = 46, near = 0.02 },
            sky = { enabled = true, starCount = 1400, celestial = true },
        })
    elseif planet.camp == 2 then
        -- 3부 심해 해저 도시 — 물속 푸른 안개
        P = preset({
            brightness = 1.8, clockTime = 12.0,
            ambient = Color3.fromRGB(40, 86, 104), outdoorAmbient = Color3.fromRGB(70, 140, 164),
            exposure = 0.03, diffuse = 0.35, specular = 0.45,
            fogColor = C(fogHex), fogStart = fogNear * S, fogEnd = fogFar * S,
            shiftTop = Color3.fromRGB(8, 40, 56), shiftBottom = Color3.fromRGB(4, 20, 32),
            atm = { density = 0.4, offset = 0.16, color = C(accent), decay = C(0x0e4a5a), glare = 0.2, haze = 3.0 },
            bloom = { intensity = 0.72, size = 0.75, threshold = 0.86 },
            cc = { brightness = 0.0, contrast = 0.1, saturation = 0.12, tint = Color3.fromRGB(214, 248, 255) },
            sunRays = { intensity = 0.08, spread = 0.8 },
            dof = { far = 0.12, focus = 40, radius = 36, near = 0.02 },
        })
    else
        -- 4부 사이버 기계 도시 — 네온 야경
        P = preset({
            brightness = 1.5, clockTime = 1.0,
            ambient = Color3.fromRGB(104, 106, 146), outdoorAmbient = Color3.fromRGB(122, 126, 174),
            exposure = 0.34, diffuse = 0.3, specular = 0.5,
            fogColor = C(fogHex), fogStart = fogNear * S, fogEnd = fogFar * S,
            shiftTop = Color3.fromRGB(14, 12, 40), shiftBottom = Color3.fromRGB(20, 6, 22),
            atm = { density = 0.3, offset = 0.14, color = C(accent), decay = C(wall), glare = 0.26, haze = 2.2 },
            bloom = { intensity = 0.9, size = 0.82, threshold = 0.84 },
            cc = { brightness = 0.0, contrast = 0.14, saturation = 0.16, tint = Color3.fromRGB(232, 236, 255) },
            sunRays = { intensity = 0.0, spread = 0.5 },
            dof = { far = 0.11, focus = 46, radius = 42, near = 0.02 },
            sky = { enabled = true, starCount = 2200, celestial = false },
        })
    end
    storyCache[arenaId] = P
    return P
end

-- 프리셋 이름 목록 (검증·문서용)
LightingServicePresetNames = {
    "lobby", "training", "public_lot", "private_lot",
    "neon", "yard", "core", "castle", "desert", "snow", "rooftop", "final_p2",
}

-- ── 전환 (TweenService) ───────────────────────────────────────────────────────
local activeTweens = {}
local currentPreset = nil

local function resolvePreset(name)
    if PRESETS[name] then return PRESETS[name] end
    if type(name) == "string" and string.sub(name, 1, 6) == "story_" then
        return storyPreset(name)
    end
    return PRESETS.lobby
end

local function applyPreset(name, duration)
    local P = resolvePreset(name)
    if not P then return end
    if currentPreset == name and duration ~= 0 then
        return
    end
    currentPreset = name
    duration = duration == nil and 2.2 or duration

    for _, t in ipairs(activeTweens) do
        pcall(function() t:Cancel() end)
    end
    activeTweens = {}

    local info = TweenInfo.new(math.max(0.01, duration), Enum.EasingStyle.Sine, Enum.EasingDirection.InOut)
    local function tw(inst, props)
        local ok, t = pcall(function()
            return TweenService:Create(inst, info, props)
        end)
        if ok and t then
            activeTweens[#activeTweens + 1] = t
            t:Play()
        end
    end

    tw(Lighting, {
        Brightness = P.brightness, ClockTime = P.clockTime,
        Ambient = P.ambient, OutdoorAmbient = P.outdoorAmbient,
        ExposureCompensation = P.exposure,
        EnvironmentDiffuseScale = P.diffuse, EnvironmentSpecularScale = P.specular,
        FogColor = P.fogColor, FogStart = P.fogStart, FogEnd = P.fogEnd,
        ColorShift_Top = P.shiftTop, ColorShift_Bottom = P.shiftBottom,
    })
    tw(atmosphere, {
        Density = P.atm.density, Offset = P.atm.offset, Color = P.atm.color,
        Decay = P.atm.decay, Glare = P.atm.glare, Haze = P.atm.haze,
    })
    tw(bloom, { Intensity = P.bloom.intensity, Size = P.bloom.size, Threshold = P.bloom.threshold })
    tw(colorCorrection, {
        Brightness = P.cc.brightness, Contrast = P.cc.contrast, Saturation = P.cc.saturation, TintColor = P.cc.tint,
    })
    tw(sunRays, { Intensity = P.sunRays.intensity, Spread = P.sunRays.spread })
    tw(depthOfField, {
        FarIntensity = P.dof.far, FocusDistance = P.dof.focus, InFocusRadius = P.dof.radius, NearIntensity = P.dof.near,
    })

    -- Sky — 켜진 프리셋(밤·우주·최종 2페이즈)에서만 Lighting 에 붙인다
    if P.sky and P.sky.enabled then
        sky.StarCount = P.sky.starCount or 2500
        sky.CelestialBodiesShown = P.sky.celestial == true
        sky.Parent = Lighting
    else
        sky.Parent = nil
    end
end

-- ── 플레이어별 목표 프리셋 추적 ────────────────────────────────────────────────
local playerPreset = {} -- [player] = { preset = name, priority = n, at = clock }
local finalPhase2 = {}  -- [player] = true

local function computePlayerPreset(player)
    if player:GetAttribute(ATTRS.InMode) == true then
        local modeId = player:GetAttribute(ATTRS.ModeId) or ""
        local arenaId = player:GetAttribute(ATTRS.ArenaId) or ""
        if modeId == "tutorial" then return "training", 2 end
        if modeId == "public_lot" then return "public_lot", 1 end
        if modeId == "private_lot" then return "private_lot", 1 end
        if string.sub(arenaId, 1, 6) == "story_" then
            if finalPhase2[player] then return "final_p2", 5 end
            return arenaId, 3
        end
        if string.sub(arenaId, 1, 6) == "arena_" then
            return string.sub(arenaId, 7), 2
        end
        return "lobby", 0
    end
    local zone = player:GetAttribute(ATTRS.Zone) or "Lobby"
    if zone == "Training" then return "training", 1 end
    if zone == "PublicLot" then return "public_lot", 1 end
    if zone == "PrivateLot" then return "private_lot", 1 end
    return "lobby", 0
end

local function refreshGlobal(duration)
    local bestName, bestPrio, bestAt = "lobby", -1, -1
    for player, st in pairs(playerPreset) do
        if player.Parent ~= nil then
            if st.priority > bestPrio or (st.priority == bestPrio and st.at > bestAt) then
                bestName, bestPrio, bestAt = st.preset, st.priority, st.at
            end
        else
            playerPreset[player] = nil
        end
    end
    applyPreset(bestName, duration == nil and 2.0 or duration)
end

local function updatePlayer(player, duration)
    if player.Parent == nil then
        playerPreset[player] = nil
        refreshGlobal(duration)
        return
    end
    local name, prio = computePlayerPreset(player)
    local cur = playerPreset[player]
    if not cur or cur.preset ~= name then
        playerPreset[player] = { preset = name, priority = prio, at = os.clock() }
        refreshGlobal(duration)
    end
end

local TRACKED_ATTRS = { ATTRS.InMode, ATTRS.ArenaId, ATTRS.ModeId, ATTRS.Zone }
local function hookPlayer(player)
    applyCameraToPlayer(player)
    playerPreset[player] = { preset = "lobby", priority = 0, at = os.clock() }
    for _, attr in ipairs(TRACKED_ATTRS) do
        player:GetAttributeChangedSignal(attr):Connect(function()
            updatePlayer(player, player:GetAttribute(ATTRS.InMode) == true and 0.6 or 2.0) -- 출격 연출 첫 장면 전에 바뀌게
        end)
    end
    task.defer(function()
        if player.Parent then updatePlayer(player, 1.0) end
    end)
end

Players.PlayerAdded:Connect(hookPlayer)
for _, p in ipairs(Players:GetPlayers()) do hookPlayer(p) end
Players.PlayerRemoving:Connect(function(player)
    playerPreset[player] = nil
    finalPhase2[player] = nil
    refreshGlobal(2.0)
end)

-- ── 공개 API (Kernel 이름 "Lighting") ─────────────────────────────────────────
local LightingSvc = {}

-- ModeService 가 10-5 최종 보스 페이즈 2 진입/종료 시 호출
function LightingSvc.setFinalPhase2(player, on)
    finalPhase2[player] = on and true or nil
    updatePlayer(player, 1.2)
end

-- 즉시 지정 프리셋으로 (테스트·강제 전환용)
function LightingSvc.setPreset(name, duration)
    currentPreset = nil
    applyPreset(name, duration or 1.5)
end

function LightingSvc.current()
    return currentPreset
end

function LightingSvc.names()
    return LightingServicePresetNames
end

function LightingSvc.presetForArena(arenaId)
    if type(arenaId) ~= "string" then return "lobby" end
    if string.sub(arenaId, 1, 6) == "story_" then return arenaId end
    if string.sub(arenaId, 1, 6) == "arena_" then return string.sub(arenaId, 7) end
    return "lobby"
end

LightingSvc.instances = { atmosphere = atmosphere, bloom = bloom, colorCorrection = colorCorrection, sunRays = sunRays, depthOfField = depthOfField, sky = sky }

Kernel.provide("Lighting", LightingSvc)

-- 초기 프리셋 (대기실)
applyPreset("lobby", 0.01)
print("[LightingService] 준비 완료 — Future(pcall) · Atmosphere/Bloom/ColorCorrection/SunRays/DepthOfField/Sky · 프리셋 " .. tostring(#LightingServicePresetNames) .. "종 + 스토리 25행성")
