--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — MapBuilder (Script, ServerScriptService.Server)
--
--  서버가 시작되면 빈 Baseplate 위에 Space FPS 맵을 코드로 만든다. (Rojo 없이도 바로 Play 가능)
--    · Workspace.SFWorld/Lobby       — 대기실 메인 홀 (30×30×9.2m · ROOM.main)
--    · Workspace.SFWorld/Training    — 사격 연습장 (48×44×12m · ROOM.train, 과녁 10개 + 더미 8개)
--    · Workspace.SFWorld/PublicLot   — 공용 공터 (120×120m 빈 평지 · PvP FFA · 보상 없음)
--    · Workspace.SFWorld/PrivateLot  — 개인 공터 (120×120m 빈 평지 · 회색 인형 5개)
--    · Workspace.SFWorld/Pads        — 텔레포트 발판 6개 (대기실 ↔ 연습장 ↔ 공터)
--
--  이 스크립트가 하는 일
--    1) 맵·발판 생성           2) 플레이어의 현재 구역(Player 속성 "Zone") 판정
--    3) 발판을 밟으면 목적지 스폰으로 순간이동
--  전투·체력·사격은 CombatService 가 맡는다.
-- ============================================================================

local CollectionService = game:GetService("CollectionService")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Modes = require(Shared:WaitForChild("Modes"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local remoteFolder = Remotes.serverFolder()
local evToast = remoteFolder:WaitForChild(Remotes.Toast)
local evUiEvent = remoteFolder:WaitForChild(Remotes.UiEvent)

local S = GameConfig.STUD_PER_METER
local ZONES = GameConfig.ZONES
local TAGS = GameConfig.TAGS
local ATTRS = GameConfig.ATTRS

local ZONE_ORDER = { "Lobby", "Training", "PublicLot", "PrivateLot" }
local SPAWN_ROOT_Y = 3.6 -- 발판 순간이동·리스폰 때 HumanoidRootPart 를 놓는 높이(studs)

-- 16진수 색 → Color3 (Modes·StoryData 팔레트)
local function hexColor(hex)
    hex = hex or 0xFFFFFF
    return Color3.fromRGB(bit32.band(bit32.rshift(hex, 16), 0xFF), bit32.band(bit32.rshift(hex, 8), 0xFF), bit32.band(hex, 0xFF))
end

-- 전투 아레나 (v7.52 전체 이식 추가분) — ModeService 가 쓴다
local arenaZones = {}  -- [zoneId] = { x0,x1,z0,z1,h }
local arenaZoneList = {} -- { id, x0,x1,z0,z1,h }
local arenas = {}      -- [arenaId] = { id, zone, cx, cz, halfX, halfZ, height, spawn, title, theme }

-- ── Lazy-load 아레나 카탈로그 · 캐시 ─────────────────────────────────────────
--   서버 부팅 때는 대기실·사격장·공터·커뮤니티 룸만 만들고, 전투 아레나 7종 + 스토리 행성 25개 +
--   10-5 최종 보스 광장은 플레이어가 실제로 들어갈 때 ensureArena / ensureStoryArena 가
--   처음 한 번만 만들고 arenas 캐시에 남긴다 (두 번째부터는 즉시 반환 · task.wait() 로 프레임 양보).
local arenaSpecs = {}     -- [arenaId] = { id, kind = "map"|"story"|"final", index, mapId?, pIdx?, planet?, title, pal, bounds }
local arenaOrder = {}     -- { arenaId, ... } — 카탈로그 순서
local buildingArenas = {} -- [arenaId] = true — 같은 아레나를 동시에 두 번 만들지 않는다
local arenasRoot = nil    -- Workspace.SFWorld.Arenas 폴더
local builtWorldFolder = nil -- Workspace.SFWorld (buildWorld 직후 채워진다)

-- 아레나 배치(미터): 기존 대기실·연습장·공터(z -16~160) 북쪽에 8열 그리드로 떨어뜨린다
local ARENA_ROW_Z = -120
local ARENA_COL_X = -280
local ARENA_SPACING = 80
local function arenaCenter(index)
    local col = index % 8
    local row = math.floor(index / 8)
    return ARENA_COL_X + col * ARENA_SPACING, ARENA_ROW_Z - row * ARENA_SPACING
end

-- ────────────────────────────────────────────────────────────────────────────
--  기본 헬퍼 (좌표는 모두 '미터'로 넣고 내부에서 studs 로 바꾼다)
-- ────────────────────────────────────────────────────────────────────────────
local function makePart(parent, name, sizeStuds, cframe, color, opts)
    opts = opts or {}
    local part = Instance.new("Part")
    part.Name = name
    part.Anchored = true
    part.Size = sizeStuds
    part.CFrame = cframe
    part.Color = color or Color3.fromRGB(200, 200, 200)
    part.Material = opts.material or Enum.Material.SmoothPlastic
    part.Transparency = opts.transparency or 0
    if opts.canCollide ~= nil then part.CanCollide = opts.canCollide else part.CanCollide = true end
    if opts.canQuery ~= nil then part.CanQuery = opts.canQuery else part.CanQuery = true end
    if opts.canTouch ~= nil then part.CanTouch = opts.canTouch else part.CanTouch = true end
    if opts.castShadow ~= nil then part.CastShadow = opts.castShadow else part.CastShadow = true end
    if opts.shape then part.Shape = opts.shape end
    if opts.reflectance then part.Reflectance = opts.reflectance end
    part.TopSurface = Enum.SurfaceType.Smooth
    part.BottomSurface = Enum.SurfaceType.Smooth
    part.Parent = parent
    return part
end

-- 상자: 중심(미터), 크기(미터)
local function boxM(parent, name, centerM, sizeM, color, opts)
    local cf = CFrame.new(centerM[1] * S, centerM[2] * S, centerM[3] * S)
    return makePart(parent, name, Vector3.new(sizeM[1] * S, sizeM[2] * S, sizeM[3] * S), cf, color, opts)
end

-- 세로 원기둥(축 = Y): 중심(미터), 지름(미터), 높이(미터)
local function cylYM(parent, name, centerM, diameterM, heightM, color, opts)
    local cf = CFrame.new(centerM[1] * S, centerM[2] * S, centerM[3] * S) * CFrame.Angles(0, 0, math.rad(90))
    local o = table.clone(opts or {})
    o.shape = Enum.PartType.Cylinder
    return makePart(parent, name, Vector3.new(heightM * S, diameterM * S, diameterM * S), cf, color, o)
end

-- 납작한 원반(축 = X, YZ 평면의 원): 원본의 벽면 과녁·원판용. 중심(미터), 지름(미터), 두께(미터)
local function discXM(parent, name, centerM, diameterM, thicknessM, color, opts)
    local cf = CFrame.new(centerM[1] * S, centerM[2] * S, centerM[3] * S)
    local o = table.clone(opts or {})
    o.shape = Enum.PartType.Cylinder
    return makePart(parent, name, Vector3.new(thicknessM * S, diameterM * S, diameterM * S), cf, color, o)
end

-- 엄폐물 꾸미기: 철판 받침 · 밝은 상단 테 · 허리 네온 띠 (판정은 원래 상자 그대로)
local function dressCover(parent, cf, w, h, d, color, glow)
    local o = { material = Enum.Material.DiamondPlate, canCollide = false, canQuery = false, canTouch = false, castShadow = false }
    local foot, rim = math.min(0.3, h * 0.2), math.min(0.16, h * 0.12)
    makePart(parent, "CoverFoot", Vector3.new((w + 0.08) * S, foot * S, (d + 0.08) * S), cf * CFrame.new(0, (-h / 2 + foot / 2) * S, 0), color:Lerp(Color3.new(0, 0, 0), 0.35), o)
    makePart(parent, "CoverRim", Vector3.new((w + 0.06) * S, rim * S, (d + 0.06) * S), cf * CFrame.new(0, (h / 2 - rim / 2 - 0.01) * S, 0), color:Lerp(Color3.new(1, 1, 1), 0.3), o)
    -- 네 모서리 원기둥 기둥 + 둥근 머리 (상자 하나로 보이지 않게)
    for _, sx in ipairs({ -1, 1 }) do
        for _, sz in ipairs({ -1, 1 }) do
            local corner = cf * CFrame.new(sx * w / 2 * S, 0, sz * d / 2 * S)
            local post = table.clone(o)
            post.material, post.shape = Enum.Material.Metal, Enum.PartType.Cylinder
            makePart(parent, "CoverPost", Vector3.new(h * S, 0.2 * S, 0.2 * S), corner * CFrame.Angles(0, 0, math.rad(90)), color:Lerp(Color3.new(1, 1, 1), 0.15), post)
            post = table.clone(post)
            post.shape = Enum.PartType.Ball
            makePart(parent, "CoverKnob", Vector3.one * 0.26 * S, corner * CFrame.new(0, h / 2 * S, 0), glow or color, post)
        end
    end
    if glow then
        local n = table.clone(o)
        n.material = Enum.Material.Neon
        makePart(parent, "CoverBand", Vector3.new((w + 0.03) * S, 0.07 * S, (d + 0.03) * S), cf * CFrame.new(0, h * 0.12 * S, 0), glow, n)
    end
end

-- 글자 표지: 보이지 않는 기준 파트 + BillboardGui
local function signAnchor(parent, name, posM, text, color, opts)
    opts = opts or {}
    local anchor = makePart(parent, name, Vector3.new(0.3, 0.3, 0.3),
        CFrame.new(posM[1] * S, posM[2] * S, posM[3] * S), Color3.new(1, 1, 1),
        { transparency = 1, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
    local gui = Instance.new("BillboardGui")
    gui.Name = "Billboard"
    gui.Adornee = anchor
    -- opts.studs = { 폭, 높이 }: 실제 간판처럼 멀수록 작아진다 (픽셀 고정 크기는 먼 간판끼리 겹친다)
    gui.Size = opts.studs and UDim2.fromScale(opts.studs[1], opts.studs[2]) or UDim2.fromOffset(opts.width or 360, opts.height or 90)
    gui.MaxDistance = opts.maxDistance or 260
    gui.AlwaysOnTop = false
    gui.LightInfluence = 0
    local label = Instance.new("TextLabel")
    label.Name = "Label"
    label.BackgroundTransparency = 1
    label.Size = UDim2.fromScale(1, 1)
    label.Text = text
    label.TextColor3 = color
    label.TextStrokeColor3 = Color3.fromRGB(0, 0, 0)
    label.TextStrokeTransparency = opts.stroke or 0.35
    label.Font = opts.font or Enum.Font.GothamBlack
    label.TextScaled = true
    label.RichText = opts.richText == true
    label.Parent = gui
    gui.Parent = anchor
    return anchor, gui, label
end

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 로블록스 퀄리티 업그레이드 — 입체 연출 헬퍼 (기울인 상자 · 경사로 · 계단 · 플랫폼 · 화로 · 홀로그램)
-- ════════════════════════════════════════════════════════════════════════════
local holoSpinners = {} -- { part, base = CFrame, pivot = Vector3?, speed, phase } — 대기실 홀로그램 회전

local function rotBoxM(parent, name, centerM, sizeM, color, rxDeg, ryDeg, rzDeg, opts)
    local cf = CFrame.new(centerM[1] * S, centerM[2] * S, centerM[3] * S)
        * CFrame.Angles(math.rad(rxDeg or 0), math.rad(ryDeg or 0), math.rad(rzDeg or 0))
    return makePart(parent, name, Vector3.new(sizeM[1] * S, sizeM[2] * S, sizeM[3] * S), cf, color, opts)
end

-- 경사로: 낮은 끝(xLow, zLow)에서 yaw 방향(0 = -Z, 90 = -X, -90 = +X, 180 = +Z)으로 lengthM 만큼 올라가 heightM 도달
local function rampM(parent, name, xLow, zLow, widthM, lengthM, heightM, yawDeg, color, opts)
    local ang = math.atan2(heightM, lengthM)
    local len = math.sqrt(lengthM * lengthM + heightM * heightM)
    local cf = CFrame.new(xLow * S, (heightM / 2) * S, zLow * S)
        * CFrame.Angles(0, math.rad(yawDeg or 0), 0)
        * CFrame.new(0, 0, -(lengthM / 2) * S)
        * CFrame.Angles(ang, 0, 0)
    local o = table.clone(opts or {})
    o.material = o.material or Enum.Material.Metal
    return makePart(parent, name, Vector3.new(widthM * S, 0.4 * S, len * S), cf, color, o)
end

-- 계단: 낮은 끝(xLow, zLow)에서 yaw 방향으로 depthM 만큼 오르며 heightM 도달
local function stairsM(parent, name, xLow, zLow, widthM, depthM, heightM, steps, yawDeg, color, opts)
    steps = math.max(1, steps)
    local stepH = heightM / steps
    local stepD = depthM / steps
    for i = 1, steps do
        local cf = CFrame.new(xLow * S, (stepH * (i - 0.5)) * S, zLow * S)
            * CFrame.Angles(0, math.rad(yawDeg or 0), 0)
            * CFrame.new(0, 0, -(stepD * (i - 0.5)) * S)
        makePart(parent, name .. "_" .. i, Vector3.new(widthM * S, stepH * S, stepD * S), cf, color, opts or { material = Enum.Material.Metal })
    end
end

-- 플랫폼(윗면 topM · 두께 0.5m) + 받침 기둥 + 네온 테두리
local function platformM(parent, name, x, z, wM, dM, topM, color, accent)
    local cf = CFrame.new(x * S, (topM - 0.25) * S, z * S)
    makePart(parent, name, Vector3.new(wM * S, 0.5 * S, dM * S), cf, color or Color3.fromRGB(48, 58, 72), { material = Enum.Material.Metal })
    if accent then
        makePart(parent, name .. "_Glow", Vector3.new(wM * 0.94 * S, 0.07 * S, dM * 0.94 * S), cf * CFrame.new(0, 0.28, 0), accent,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        makePart(parent, name .. "_EdgeN", Vector3.new(wM * 1.0 * S, 0.1 * S, 0.12 * S), cf * CFrame.new(0, 0.24, -dM * 0.5), accent,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        makePart(parent, name .. "_EdgeS", Vector3.new(wM * 1.0 * S, 0.1 * S, 0.12 * S), cf * CFrame.new(0, 0.24, dM * 0.5), accent,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    for i, sg in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
        local lx = x + sg[1] * (wM * 0.5 - 0.7)
        local lz = z + sg[2] * (dM * 0.5 - 0.7)
        boxM(parent, name .. "_Leg" .. i, { lx, (topM - 0.5) / 2, lz }, { 0.45, math.max(0.2, topM - 0.5), 0.45 }, Color3.fromRGB(30, 38, 50), { material = Enum.Material.Metal })
    end
end

-- 불꽃 화로 (그릇 + 불꽃 ParticleEmitter + 주황 PointLight)
local function addFireBrazier(parent, name, x, z, yBase, scale)
    scale = scale or 1
    local bowl = cylYM(parent, name .. "_Bowl", { x, (yBase or 0) + 0.8 * scale, z }, 2.2 * scale, 0.7 * scale, Color3.fromRGB(26, 26, 32), { material = Enum.Material.Metal, canCollide = true })
    cylYM(parent, name .. "_Stem", { x, (yBase or 0) + 0.35 * scale, z }, 0.8 * scale, 0.7 * scale, Color3.fromRGB(38, 38, 46), { material = Enum.Material.Metal })
    local em = Instance.new("ParticleEmitter")
    em.Name = "Flame"
    em.Rate = 26
    em.Lifetime = NumberRange.new(0.5, 1.0)
    em.Speed = NumberRange.new(2.5, 5.5)
    em.SpreadAngle = Vector2.new(12, 12)
    em.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.5 * scale), NumberSequenceKeypoint.new(1, 0) })
    em.Color = ColorSequence.new(Color3.fromRGB(255, 190, 90), Color3.fromRGB(255, 60, 30))
    em.LightEmission = 0.9
    em.LightInfluence = 0
    em.Acceleration = Vector3.new(0, 6, 0)
    em.Parent = bowl
    local light = Instance.new("PointLight")
    light.Color = Color3.fromRGB(255, 120, 50)
    light.Brightness = 2.2
    light.Range = 22 * scale
    light.Shadows = false
    light.Parent = bowl
    return bowl
end

local function addPointLight(part, color, brightness, range)
    local l = Instance.new("PointLight")
    l.Color = color
    l.Brightness = brightness or 2
    l.Range = range or 24
    l.Shadows = false
    l.Parent = part
    return l
end

local function addHolo(part, speed, phase, tumble)
    holoSpinners[#holoSpinners + 1] = { part = part, base = part.CFrame, speed = speed or 0.8, phase = phase or 0, tumble = tumble }
    return part
end

-- 홀로그램 전시 부스 엠블럼 (상점=총 / 옷장=갑옷 / 미션=체크 보드 / 순위표=트로피)
local function buildHoloEmblem(folder, cfg, x, z)
    local hy = 3.1
    local col = cfg.color
    local emblem = Instance.new("Folder")
    emblem.Name = "HoloEmblem_" .. cfg.id
    emblem.Parent = folder
    local function holoPart(name, sizeM, dx, dy, dz, color, tr)
        return makePart(emblem, name, Vector3.new(sizeM[1] * S, sizeM[2] * S, sizeM[3] * S),
            CFrame.new((x + dx) * S, (hy + dy) * S, (z + dz) * S), color,
            { material = Enum.Material.Neon, transparency = tr or 0.3, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
    end
    local parts = {}
    local panel = cfg.panel
    if panel == "shop" then
        parts[#parts + 1] = holoPart("GunBody", { 1.9, 0.22, 0.28 }, 0, 0, 0, col, 0.25)
        parts[#parts + 1] = holoPart("GunBarrel", { 0.8, 0.1, 0.1 }, -1.2, 0.05, 0, col, 0.2)
        parts[#parts + 1] = holoPart("GunMag", { 0.22, 0.5, 0.2 }, 0.1, -0.32, 0, col, 0.3)
        parts[#parts + 1] = holoPart("GunGrip", { 0.2, 0.44, 0.2 }, 0.75, -0.28, 0, col, 0.3)
    elseif panel == "wardrobe" then
        parts[#parts + 1] = holoPart("Torso", { 0.9, 0.9, 0.4 }, 0, 0, 0, col, 0.28)
        parts[#parts + 1] = holoPart("Hat", { 0.6, 0.3, 0.6 }, 0, 0.72, 0, col, 0.22)
        parts[#parts + 1] = holoPart("ArmL", { 0.28, 0.8, 0.3 }, -0.66, -0.05, 0, col, 0.34)
        parts[#parts + 1] = holoPart("ArmR", { 0.28, 0.8, 0.3 }, 0.66, -0.05, 0, col, 0.34)
    elseif panel == "missions" then
        parts[#parts + 1] = holoPart("Board", { 1.5, 1.1, 0.12 }, 0, 0.1, 0, col, 0.32)
        parts[#parts + 1] = holoPart("Check1", { 0.4, 0.12, 0.14 }, -0.35, 0.3, -0.06, Color3.fromRGB(77, 255, 158), 0.1)
        parts[#parts + 1] = holoPart("Check2", { 0.4, 0.12, 0.14 }, -0.35, -0.05, -0.06, Color3.fromRGB(77, 255, 158), 0.1)
        parts[#parts + 1] = holoPart("Check3", { 0.4, 0.12, 0.14 }, -0.35, -0.4, -0.06, Color3.fromRGB(255, 207, 92), 0.1)
    else
        parts[#parts + 1] = holoPart("Cup", { 0.7, 0.8, 0.6 }, 0, 0.1, 0, col, 0.25)
        parts[#parts + 1] = holoPart("Stem", { 0.16, 0.4, 0.16 }, 0, -0.45, 0, col, 0.3)
        parts[#parts + 1] = holoPart("Base", { 0.7, 0.16, 0.6 }, 0, -0.72, 0, col, 0.3)
        parts[#parts + 1] = holoPart("Crown", { 0.3, 0.28, 0.1 }, 0, 0.72, 0, Color3.fromRGB(255, 207, 92), 0.15)
    end
    local pivot = parts[1].CFrame.Position
    for _, p in ipairs(parts) do
        holoSpinners[#holoSpinners + 1] = { part = p, base = p.CFrame, pivot = pivot, speed = 0.9, phase = (cfg.x or 0) * 0.3 }
    end
    local light = Instance.new("PointLight")
    light.Color = col
    light.Brightness = 2.4
    light.Range = 16
    light.Shadows = false
    light.Parent = parts[1]
    return emblem
end

-- ════════════════════════════════════════════════════════════════════════════
--  대기실 연출 — 네온 트림 · 아치 천장 · 조명 · 홀로그램 부스 · 방향 표지 · 스토리 출격 아치
-- ════════════════════════════════════════════════════════════════════════════
local function decorateLobby(folder, Z)
    local accent = Z.accent
    local accent2 = Z.accent2
    local gold = Color3.fromRGB(255, 207, 92)
    local violet = Color3.fromRGB(157, 123, 255)
    local green = Color3.fromRGB(77, 255, 158)
    local dark = Color3.fromRGB(26, 36, 50)

    -- ── 네온 트림: 벽 상단 · 바닥 라인 · 천장 코브 ──────────────────────────────
    boxM(folder, "TrimNorth", { 0, Z.h - 0.55, Z.z0 + 0.33 }, { Z.x1 - Z.x0 - 1, 0.12, 0.08 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "TrimWest", { Z.x0 + 0.33, Z.h - 0.55, 2 }, { 0.08, 0.12, Z.z1 - Z.z0 - 1 }, violet, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "TrimEast", { Z.x1 - 0.33, Z.h - 0.55, 2 }, { 0.08, 0.12, Z.z1 - Z.z0 - 1 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "FloorTrimW", { Z.x0 + 0.55, 0.05, 2 }, { 0.1, 0.06, Z.z1 - Z.z0 - 2.4 }, accent, { material = Enum.Material.Neon, transparency = 0.35, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "FloorTrimE", { Z.x1 - 0.55, 0.05, 2 }, { 0.1, 0.06, Z.z1 - Z.z0 - 2.4 }, accent, { material = Enum.Material.Neon, transparency = 0.35, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "CeilCoveL", { -8.0, Z.h - 0.52, 2 }, { 0.16, 0.08, 26 }, accent, { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "CeilCoveR", { 8.0, Z.h - 0.52, 2 }, { 0.16, 0.08, 26 }, accent2, { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })

    -- ── 아치 천장: 벽 기둥 + 반원 아치 리브 4개 (z = -9.6, -1.9, 4.5, 10.5 — 부스 카운터 z -9.0~-2.5 를 피한다) ──────────
    for i, az in ipairs({ -9.6, -1.9, 4.5, 10.5 }) do
        local half = 13.4
        boxM(folder, "ArchPillarL" .. i, { -half, Z.h / 2, az }, { 0.7, Z.h, 0.8 }, dark, { material = Enum.Material.Metal })
        boxM(folder, "ArchPillarR" .. i, { half, Z.h / 2, az }, { 0.7, Z.h, 0.8 }, dark, { material = Enum.Material.Metal })
        boxM(folder, "ArchGlowL" .. i, { -half + 0.38, 3.1, az }, { 0.06, 4.6, 0.16 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        boxM(folder, "ArchGlowR" .. i, { half - 0.38, 3.1, az }, { 0.06, 4.6, 0.16 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        local span = 10.4
        local segs = 6
        for s = 0, segs do
            local t = (s / segs - 0.5) * math.pi
            local segX = math.sin(t) * span
            local segY = math.cos(t) * 1.9
            rotBoxM(folder, string.format("ArchRib%d_%d", i, s), { segX, Z.h - 2.0 + segY + 0.15, az }, { 2.9, 0.34, 0.62 }, Color3.fromRGB(34, 46, 62),
                0, 0, math.deg(-t), { material = Enum.Material.Metal, canCollide = false, canQuery = false })
        end
        boxM(folder, "ArchTrim" .. i, { 0, Z.h - 0.14, az }, { 25.0, 0.07, 0.16 }, i % 2 == 0 and accent or gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end

    -- ── SpotLight 조명 (천장 → 부스·핵심 발판) ────────────────────────────────────
    local function spot(parent, name, x, z, color, angle, range, bright)
        local lamp = boxM(parent, name, { x, Z.h - 0.85, z }, { 0.5, 0.16, 0.5 }, color, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        local sl = Instance.new("SpotLight")
        sl.Face = Enum.NormalId.Bottom
        sl.Angle = angle or 60
        sl.Range = range or 34
        sl.Brightness = bright or 3.2
        sl.Color = color
        sl.Shadows = false
        sl.Parent = lamp
        return lamp
    end
    spot(folder, "SpotBoothW1", -13.0, -7.5, gold, 55, 30, 3.4)
    spot(folder, "SpotBoothW2", -13.0, -4.0, accent, 55, 30, 3.0)
    spot(folder, "SpotBoothE1", 13.0, -4.0, green, 55, 30, 3.0)
    spot(folder, "SpotBoothE2", 13.0, -7.5, Color3.fromRGB(255, 138, 61), 55, 30, 3.2)
    spot(folder, "SpotPadL", -9.0, 6.5, accent, 58, 32, 3.2)
    spot(folder, "SpotPadC", 0.0, 6.5, accent2, 55, 36, 3.6)
    spot(folder, "SpotPadR", 9.0, 6.5, gold, 58, 32, 3.2)
    for i, lp in ipairs({ { -8, 11, accent }, { 8, 11, accent }, { -8, -9, violet }, { 8, -9, violet } }) do
        local lamp = boxM(folder, "HallLamp" .. i, { lp[1], Z.h - 0.85, lp[2] }, { 0.4, 0.14, 0.4 }, lp[3], { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(lamp, lp[3], 2.2, 26)
    end

    -- ── 스토리 출격 포털: 대형 네온 아치 (중앙 발판 x=0, z=6.5 위로) ─────────────────
    local gx, gz = 0, 6.5
    for _, sx in ipairs({ -3.4, 3.4 }) do
        local tag = sx < 0 and "L" or "R"
        boxM(folder, "GatePillar" .. tag, { gx + sx, 3.1, gz }, { 0.9, 6.2, 1.1 }, dark, { material = Enum.Material.Metal })
        boxM(folder, "GateNeon" .. tag, { gx + sx * 0.86, 3.1, gz - 0.52 }, { 0.12, 5.6, 0.1 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        boxM(folder, "GateNeon2" .. tag, { gx + sx, 6.15, gz - 0.3 }, { 0.5, 0.12, 0.5 }, gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    for s = 0, 6 do
        local t = (s / 6 - 0.5) * math.pi
        local segX = math.sin(t) * 3.4
        local segY = math.cos(t) * 1.7
        rotBoxM(folder, "GateArch" .. s, { gx + segX, 6.2 + segY, gz }, { 1.9, 0.62, 1.1 }, dark, 0, 0, math.deg(-t), { material = Enum.Material.Metal })
        rotBoxM(folder, "GateArchNeon" .. s, { gx + segX * 0.96, 6.2 + segY * 0.95, gz - 0.58 }, { 1.2, 0.12, 0.08 }, accent2, 0, 0, math.deg(-t), { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    signAnchor(folder, "GateSign", { gx, 9.05, gz }, "STORY · 출격 포털", accent2, { width = 520, height = 86, maxDistance = 220 })
    signAnchor(folder, "GateSub", { gx, 8.25, gz }, "4부작 25행성 125스테이지", Color3.fromRGB(255, 226, 234), { width = 420, height = 44, maxDistance = 200, font = Enum.Font.GothamBold })
    local portalRing = makePart(folder, "GatePortalRing", Vector3.new(0.04 * S, 4.8 * S, 4.8 * S),
        CFrame.new(gx * S, 0.03 * S, gz * S) * CFrame.Angles(0, 0, math.rad(90)), accent2,
        { material = Enum.Material.Neon, transparency = 0.35, canCollide = false, canQuery = false, canTouch = false, castShadow = false, shape = Enum.PartType.Cylinder })
    addHolo(portalRing, 0.6, 0.3)
    local portalLight = Instance.new("PointLight")
    portalLight.Color = accent2
    portalLight.Brightness = 3.2
    portalLight.Range = 26
    portalLight.Shadows = false
    portalLight.Parent = portalRing
    local portalEmitter = Instance.new("ParticleEmitter")
    portalEmitter.Name = "PortalMotes"
    portalEmitter.Rate = 24
    portalEmitter.Lifetime = NumberRange.new(0.8, 1.6)
    portalEmitter.Speed = NumberRange.new(1.5, 3.0)
    portalEmitter.SpreadAngle = Vector2.new(180, 180)
    portalEmitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(1, 0) })
    portalEmitter.Color = ColorSequence.new(accent2, Color3.fromRGB(255, 120, 170))
    portalEmitter.LightEmission = 1
    portalEmitter.LightInfluence = 0
    portalEmitter.Parent = portalRing

    -- ── 홀로그램 전시 부스 (양옆 벽면 4개 · 좌우 대칭) ─────────────────────────────
    for _, cfg in ipairs(GameConfig.PADS) do
        if cfg.panel and cfg.side then
            local sx = cfg.side == "west" and -1 or 1
            local x, z = cfg.x, cfg.z
            boxM(folder, "SideCounter_" .. cfg.id, { x + sx * 1.25, 0.55, z }, { 0.9, 1.1, 3.0 }, Color3.fromRGB(28, 40, 54), { material = Enum.Material.Metal })
            boxM(folder, "SideCounterTop_" .. cfg.id, { x + sx * 1.25, 1.12, z }, { 1.0, 0.08, 3.2 }, cfg.color, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            boxM(folder, "SideBack_" .. cfg.id, { x + sx * 2.05, 2.25, z }, { 0.2, 2.2, 3.2 }, Color3.fromRGB(18, 28, 40), { material = Enum.Material.Metal })
            buildHoloEmblem(folder, cfg, x + sx * 0.25, z)
            local ring = cylYM(folder, "BoothRing_" .. cfg.id, { x, 0.035, z }, 3.4, 0.05, cfg.color, { material = Enum.Material.Neon, transparency = 0.55, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
            addPointLight(ring, cfg.color, 1.8, 14)
        end
    end

    -- ── 단색 소품 꾸미기 (장식 전용: 충돌·조준 판정 없음) ─────────────────────────
    local function deco(name, c, size, color, material, transparency)
        return boxM(folder, name, c, size, color, { material = material or Enum.Material.Neon, transparency = transparency, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
    end
    local metal, plate = Enum.Material.Metal, Enum.Material.DiamondPlate
    local rainbow = { accent, violet, accent2, gold, green }
    -- 바닥: 3m 체크 무늬 금속판
    for ix = 0, 9 do
        for iz = 0, 9 do
            if (ix + iz) % 2 == 0 then
                deco("FloorTile", { Z.x0 + 1.5 + ix * 3, 0.008, Z.z0 + 1.5 + iz * 3 }, { 2.94, 0.02, 2.94 }, Color3.fromRGB(58, 68, 92), plate)
            end
        end
    end
    -- 양옆 벽: 허리 높이 금속 패널 + 색이 바뀌는 네온 줄 (문 z 0~4 는 비운다)
    for _, sx in ipairs({ -1, 1 }) do
        for i, pz in ipairs({ -11.2, -1.2, 5.4, 7.6, 9.8, 12.0 }) do
            deco("WallPanel", { sx * (Z.x1 - 0.3), 1.5, pz }, { 0.12, 2.2, 1.9 }, i % 2 == 0 and Color3.fromRGB(52, 66, 96) or Color3.fromRGB(70, 56, 100), plate)
            deco("WallPanelGlow", { sx * (Z.x1 - 0.38), 2.66, pz }, { 0.06, 0.08, 1.9 }, rainbow[(i - 1) % #rainbow + 1])
        end
    end
    -- 사물함: 칸마다 다른 문 색 · 환기 슬릿 · 손잡이 · 번호등
    for i = 0, 10 do
        local lx, front = -12.5 + i * 2.5, Z.z1 - 1.12
        local c = rainbow[i % #rainbow + 1]
        for _, dx in ipairs({ -0.5, 0.5 }) do
            deco("LockerDoor", { lx + dx, 1.25, front }, { 0.92, 2.3, 0.04 }, c:Lerp(Color3.fromRGB(30, 40, 58), 0.72), metal)
            for v = 0, 2 do
                deco("LockerVent", { lx + dx, 1.95 + v * 0.13, front - 0.03 }, { 0.56, 0.05, 0.03 }, Color3.fromRGB(12, 18, 26), metal)
            end
            deco("LockerHandle", { lx + dx * 0.5, 1.15, front - 0.06 }, { 0.06, 0.34, 0.08 }, Color3.fromRGB(196, 206, 222), metal)
        end
        deco("LockerLamp", { lx, 2.56, front }, { 1.9, 0.06, 0.08 }, c)
    end
    -- 나무 상자: 네온 테 두른 보급 상자
    for i, c in ipairs({ { -11.5, -10.5, 1.7 }, { -9.6, -10.9, 1.2 }, { 11.2, -10.4, 1.6 }, { 11.9, 15.2, 1.4 } }) do
        local sz = c[3]
        for _, y in ipairs({ 0.08, sz - 0.08 }) do
            deco("CrateBand", { c[1], y, c[2] }, { sz + 0.08, 0.16, sz + 0.08 }, Color3.fromRGB(86, 94, 112), metal)
        end
        deco("CrateGlow", { c[1], sz * 0.5, c[2] }, { sz + 0.05, 0.08, sz + 0.05 }, rainbow[i])
    end
    -- 벤치: 다리 + 바닥 조명 + 쿠션 (다리 없이 떠 있던 판)
    for _, bx in ipairs({ -8.5, 8.5 }) do
        for _, dx in ipairs({ -1.4, 1.4 }) do
            deco("BenchLeg", { bx + dx, 0.28, 12.5 }, { 0.14, 0.56, 0.7 }, Color3.fromRGB(112, 124, 146), metal)
        end
        deco("BenchCushion", { bx, 0.74, 12.5 }, { 3.2, 0.1, 0.7 }, bx < 0 and Color3.fromRGB(44, 120, 168) or Color3.fromRGB(150, 52, 96), Enum.Material.Fabric)
        deco("BenchGlow", { bx, 0.53, 12.5 }, { 3.2, 0.04, 0.84 }, bx < 0 and accent or accent2)
    end
    -- 자판기: 색색의 캔 3줄 + 상단 간판등 + 투출구
    for i, vx in ipairs({ -13.9, 13.9 }) do
        for rowI = 0, 2 do
            for colI = 0, 3 do
                deco("VendingCan", { vx - 0.36 + colI * 0.24, 1.05 + rowI * 0.42, 13.69 }, { 0.14, 0.26, 0.06 }, rainbow[(rowI + colI + i) % #rainbow + 1])
            end
        end
        deco("VendingTop", { vx, 2.46, 14.1 }, { 1.34, 0.14, 0.96 }, i == 1 and accent or accent2)
        deco("VendingSlot", { vx, 0.4, 13.72 }, { 0.8, 0.26, 0.06 }, Color3.fromRGB(10, 14, 20), metal)
    end
    -- 둥근 소품: 에너지 드럼통 · 벽 배관 · 벽등
    for i, b in ipairs({ { -7.9, -11.6 }, { -7.1, -11.9 }, { 8.9, -11.6 }, { 12.9, -11.7 }, { -12.4, 14.9 } }) do
        local c = rainbow[(i + 1) % #rainbow + 1]
        local o = { material = metal, canTouch = false }
        cylYM(folder, "Drum", { b[1], 0.5, b[2] }, 0.66, 1.0, c:Lerp(Color3.fromRGB(30, 38, 54), 0.55), o)
        for _, y in ipairs({ 0.06, 0.5, 0.96 }) do
            cylYM(folder, "DrumRing", { b[1], y, b[2] }, 0.74, 0.08, y == 0.5 and c or Color3.fromRGB(120, 132, 154),
                { material = y == 0.5 and Enum.Material.Neon or metal, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
        end
    end
    for _, sx in ipairs({ -1, 1 }) do
        for pi, y in ipairs({ 7.5, 7.9 }) do
            makePart(folder, "WallPipe", Vector3.new((Z.z1 - Z.z0 - 1) * S, 0.24 * S, 0.24 * S),
                CFrame.new(sx * (Z.x1 - 0.5) * S, y * S, 2 * S) * CFrame.Angles(0, math.rad(90), 0), pi == 1 and Color3.fromRGB(122, 96, 60) or Color3.fromRGB(86, 100, 124),
                { material = metal, shape = Enum.PartType.Cylinder, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
        end
        for i, lz in ipairs({ -11.2, 6.5, 13.6 }) do
            makePart(folder, "WallLamp", Vector3.one * 0.5 * S, CFrame.new(sx * (Z.x1 - 0.42) * S, 3.6 * S, lz * S), rainbow[(i + 1) % #rainbow + 1],
                { material = Enum.Material.Neon, shape = Enum.PartType.Ball, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
        end
    end
    -- 기둥·포털·부스 카운터: 금빛/네온 띠
    for _, az in ipairs({ -9.6, -1.9, 4.5, 10.5 }) do
        for _, px in ipairs({ -13.4, 13.4 }) do
            deco("ArchBandLow", { px, 0.5, az }, { 0.8, 0.22, 0.9 }, gold:Lerp(dark, 0.35), metal)
            deco("ArchBandHigh", { px, 6.0, az }, { 0.8, 0.12, 0.9 }, px < 0 and accent or accent2)
        end
    end
    for _, sx in ipairs({ -3.4, 3.4 }) do
        for bi, y in ipairs({ 0.4, 2.2, 4.0, 5.6 }) do
            deco("GateBand", { sx, y, 6.5 }, { 1.0, 0.16, 1.2 }, bi % 2 == 0 and gold or violet, bi % 2 == 0 and metal or nil)
        end
    end
    for _, cfg in ipairs(GameConfig.PADS) do
        if cfg.side then
            local sx = cfg.side == "west" and -1 or 1
            for dz = -1, 1 do
                deco("CounterPanel", { cfg.x + sx * 0.78, 0.56, cfg.z + dz * 0.95 }, { 0.06, 0.7, 0.72 }, cfg.color:Lerp(Color3.fromRGB(28, 40, 54), 0.6), plate)
            end
            deco("CounterKick", { cfg.x + sx * 0.78, 0.1, cfg.z }, { 0.06, 0.08, 2.9 }, cfg.color)
        end
    end

    -- 핵심 발판 하이라이트 링 (사격장 · 공터)
    for _, padCfg in ipairs(GameConfig.PADS) do
        if padCfg.zone == "Lobby" and (padCfg.id == "lobby-training" or padCfg.id == "lobby-lots") then
            local ring = cylYM(folder, "PadHalo_" .. padCfg.id, { padCfg.x, 0.04, padCfg.z }, (padCfg.r * 2 + 1.3), 0.05, padCfg.color,
                { material = Enum.Material.Neon, transparency = 0.55, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
            addHolo(ring, 0.35, padCfg.x > 0 and 1.5 or 0)
            addPointLight(ring, padCfg.color, 2.0, 16)
        end
    end

    -- ── 방향 표지판 (스폰 정면 · 좌우 안내) ───────────────────────────────────────
    -- 발판 이름은 발판마다 간판이 있으므로 여기서는 벽면 부스 방향만 출격 포털 아치 안에 안내한다
    signAnchor(folder, "DirSignMain", { 0, 3.7, 6.1 },
        '<font color="#ffcf5c">◀ 상점 · 옷장</font>        <font color="#4dff9e">미션 · 순위표 ▶</font>',
        Color3.fromRGB(190, 220, 240), { studs = { 16, 1.5 }, maxDistance = 120, richText = true, font = Enum.Font.GothamBold })
    for i = 0, 2 do
        boxM(folder, "FloorArrow" .. i, { 0, 0.04, 12.6 - i * 1.6 }, { 0.22, 0.05, 0.9 }, accent, { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  대기실 메인 홀  (ROOM.main · index.html:19515 / buildMainHall 20254)
-- ────────────────────────────────────────────────────────────────────────────
local function buildLobby(world)
    local Z = ZONES.Lobby
    local folder = Instance.new("Folder")
    folder.Name = "Lobby"
    folder.Parent = world

    local w, d = Z.x1 - Z.x0, Z.z1 - Z.z0
    local cx, cz = (Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2
    local wallMat = Enum.Material.Metal

    -- 바닥·천장 (바닥 윗면 = y 0)
    local floor = boxM(folder, "Floor", { cx, -0.5, cz }, { w + 0.6, 1.0, d + 0.6 }, Z.floorColor,
        { material = Enum.Material.Concrete })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    boxM(folder, "Ceiling", { cx, Z.h + 0.2, cz }, { w + 0.6, 0.4, d + 0.6 }, Z.ceilColor, { material = Enum.Material.SmoothPlastic })

    -- 바닥 노란 테두리 (mainFloorTex 의 0xffcf5c 테두리)
    boxM(folder, "FloorBorderS", { cx, 0.03, Z.z1 - 0.45 }, { w - 0.6, 0.06, 0.08 }, Color3.fromRGB(255, 207, 92),
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "FloorBorderN", { cx, 0.03, Z.z0 + 0.45 }, { w - 0.6, 0.06, 0.08 }, Color3.fromRGB(255, 207, 92),
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })

    -- 남쪽 벽 z=z1 (+Z) — 통짜 + 빨간 스트립 0xff2d55
    boxM(folder, "WallSouth", { cx, Z.h / 2, Z.z1 }, { w + 0.6, Z.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "StripSouth", { cx, Z.h - 0.45, Z.z1 - 0.3 }, { w - 1.0, 0.14, 0.08 }, Z.accent2,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    -- 천장 빔 6개 (index.html:20261) — z = z0+2.5+i*5, 너비 29.4m
    for i = 0, 5 do
        boxM(folder, "CeilBeam" .. i, { 0, Z.h - 0.35, Z.z0 + 2.5 + i * 5 }, { 29.4, 0.7, 0.55 }, Color3.fromRGB(35, 42, 51),
            { canCollide = false, canQuery = false })
    end
    -- 천장 조명 8개 (index.html:20266): x = ±6.5, z = z0+4+i*7
    for i = 0, 3 do
        for _, lx in ipairs({ -6.5, 6.5 }) do
            boxM(folder, "CeilLight" .. i .. (lx > 0 and "E" or "W"), { lx, Z.h - 0.72, Z.z0 + 4 + i * 7 }, { 0.7, 0.08, 4.6 },
                Z.stripeWarm, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        end
    end

    -- 북쪽 벽 z=z0: 문(x -3..3)은 이 MVP에서 닫힌 장식(DUELS)
    local nd = Z.doors.north
    -- 문 양옆에 우주 전망 창 2개 (창밖 행성은 client/LobbySpace 가 각자 화면에만 띄운다)
    local winY0, winY1 = 2.3, 7.4
    for _, side in ipairs({ -1, 1 }) do
        local tag = side < 0 and "L" or "R"
        local inner, winIn, winOut, outer = nd.x1 - 0.15, 4.6, 12.2, Z.x1 + 0.3
        local function wall(name, xa, xb, ya, yb)
            boxM(folder, "WallNorth" .. tag .. name, { side * (xa + xb) / 2, (ya + yb) / 2, Z.z0 }, { xb - xa, yb - ya, 0.5 }, Z.wallColor, { material = wallMat })
        end
        wall("In", inner, winIn, 0, Z.h)
        wall("Out", winOut, outer, 0, Z.h)
        wall("Low", winIn, winOut, 0, winY0)
        wall("High", winIn, winOut, winY1, Z.h)
        local wcx, wcy, ww, wh = side * (winIn + winOut) / 2, (winY0 + winY1) / 2, winOut - winIn, winY1 - winY0
        boxM(folder, "WindowGlass" .. tag, { wcx, wcy, Z.z0 }, { ww, wh, 0.08 }, Color3.fromRGB(150, 215, 255),
            { material = Enum.Material.SmoothPlastic, transparency = 0.93, castShadow = false })
        local frameColor = side < 0 and Z.accent or Z.doorNorth
        local neon = { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false }
        local metal = { material = Enum.Material.Metal, canCollide = false, canQuery = false }
        for _, yy in ipairs({ winY0, winY1 }) do
            boxM(folder, "WindowFrame", { wcx, yy, Z.z0 + 0.3 }, { ww + 0.5, 0.26, 0.24 }, Color3.fromRGB(62, 76, 98), metal)
            boxM(folder, "WindowGlow", { wcx, yy, Z.z0 + 0.44 }, { ww + 0.3, 0.07, 0.05 }, frameColor, neon)
        end
        for _, xx in ipairs({ winIn, winOut }) do
            boxM(folder, "WindowFrame", { side * xx, wcy, Z.z0 + 0.3 }, { 0.26, wh, 0.24 }, Color3.fromRGB(62, 76, 98), metal)
            boxM(folder, "WindowGlow", { side * xx, wcy, Z.z0 + 0.44 }, { 0.07, wh, 0.05 }, frameColor, neon)
        end
        boxM(folder, "WindowSill", { wcx, winY0 - 0.2, Z.z0 + 0.5 }, { ww + 0.8, 0.14, 0.6 }, Color3.fromRGB(88, 104, 130), { material = Enum.Material.DiamondPlate, canCollide = false, canQuery = false })
    end    boxM(folder, "WallNorthTop", { 0, (Z.h + nd.h) / 2, Z.z0 }, { (nd.x1 - nd.x0) + 0.32, Z.h - nd.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "DoorNorthClosed", { 0, nd.h / 2, Z.z0 + 0.32 }, { nd.x1 - nd.x0, nd.h, 0.4 }, Z.doorNorth:Lerp(Color3.fromRGB(20, 22, 40), 0.7),
        { material = Enum.Material.Metal }) -- 닫힌 문: 막지 않으면 맵 밖으로 걸어 나간다
    for i = 0, 3 do
        boxM(folder, "DoorNorthPlate", { 0, 0.8 + i * 1.32, Z.z0 + 0.54 }, { nd.x1 - nd.x0 - 0.5, 1.12, 0.06 }, Z.doorNorth:Lerp(Color3.fromRGB(26, 28, 52), 0.55),
            { material = Enum.Material.DiamondPlate, canCollide = false, canQuery = false, castShadow = false })
    end
    for _, dx in ipairs({ nd.x0 + 0.1, 0, nd.x1 - 0.1 }) do
        boxM(folder, "DoorNorthSeam", { dx, nd.h / 2, Z.z0 + 0.6 }, { 0.09, nd.h, 0.06 }, Z.doorNorth, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end

    -- 서쪽 벽 x=x0: 통짜 + 닫힌 WEAPONS 문 장식 (무기 상점은 다음 단계)
    boxM(folder, "WallWest", { Z.x0, Z.h / 2, cz }, { 0.5, Z.h, d + 0.6 }, Z.wallColor, { material = wallMat })
    boxM(folder, "DoorWestClosed", { Z.x0 + 0.32, Z.doors.west.h / 2, 2 }, { 0.12, Z.doors.west.h, 4 }, Z.doorWest,
        { canCollide = false, canQuery = false, transparency = 0.55 })

    -- 동쪽 벽 x=x1: 문 z 0..4, 높이 5.2m — 연습장으로 실제로 이어져 있다
    local ed = Z.doors.east
    local segANorth = (ed.z0) - (Z.z0 - 0.3)
    local segBSouth = (Z.z1 + 0.3) - ed.z1
    boxM(folder, "WallEastN", { Z.x1, Z.h / 2, (Z.z0 - 0.3 + ed.z0) / 2 }, { 0.5, Z.h, segANorth }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallEastS", { Z.x1, Z.h / 2, (ed.z1 + Z.z1 + 0.3) / 2 }, { 0.5, Z.h, segBSouth }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallEastTop", { Z.x1, (Z.h + ed.h) / 2, 2 }, { 0.5, Z.h - ed.h, ed.z1 - ed.z0 + 0.2 }, Z.wallColor, { material = wallMat })
    -- 도어 프레임 (네온)
    boxM(folder, "DoorEastFrameN", { Z.x1, ed.h / 2, ed.z0 - 0.12 }, { 0.7, ed.h, 0.24 }, Z.doorEast,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    boxM(folder, "DoorEastFrameS", { Z.x1, ed.h / 2, ed.z1 + 0.12 }, { 0.7, ed.h, 0.24 }, Z.doorEast,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    boxM(folder, "DoorEastFrameT", { Z.x1, ed.h, 2 }, { 0.7, 0.24, ed.z1 - ed.z0 + 0.48 }, Z.doorEast,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })

    -- 네온 간판 (원본 neonSign: index.html:20278~20286)
    signAnchor(folder, "SignSpaceFPS", { 0, 6.9, Z.z1 - 0.9 }, "SPACE FPS", Z.accent, { studs = { 24, 4.6 } })
    signAnchor(folder, "SignTraining", { Z.x1 - 0.9, 6.9, 2 }, "TRAINING", Z.accent, { studs = { 12, 2.6 } })
    signAnchor(folder, "SignWeapons", { Z.x0 + 0.9, 6.6, 2 }, "WEAPONS", Z.doorWest, { studs = { 12, 2.6 } })
    signAnchor(folder, "SignDuels", { 0, 7.9, Z.z0 + 0.95 }, "DUELS", Z.doorNorth, { studs = { 14, 3 } })
    signAnchor(folder, "Credit", { 0, 3.3, Z.z1 - 0.95 }, "Coded by Pickle AI · Directed by Wosongimbutumugu · Made in Korea",
        Color3.fromRGB(214, 232, 246), { width = 620, height = 42, font = Enum.Font.GothamMedium, stroke = 0.6 })

    -- 중앙 홀로그램 지구본 (buildHoloGlobe(0, 4.1, 2.2, 1.78), index.html:20293)
    local globe = makePart(folder, "HoloGlobe", Vector3.new(3.56 * S, 3.56 * S, 3.56 * S),
        CFrame.new(0, 4.1 * S, 2.2 * S), Z.accent, { shape = Enum.PartType.Ball, material = Enum.Material.Glass,
        transparency = 0.35, canCollide = false, canQuery = false, castShadow = false })
    makePart(folder, "HoloGlobeCore", Vector3.new(1.5 * S, 1.5 * S, 1.5 * S),
        CFrame.new(0, 4.1 * S, 2.2 * S), Z.accent, { shape = Enum.PartType.Ball, material = Enum.Material.Neon,
        transparency = 0.25, canCollide = false, canQuery = false, castShadow = false })
    local glow = Instance.new("PointLight")
    glow.Color = Z.accent
    glow.Brightness = 2.2
    glow.Range = 42
    glow.Shadows = false
    glow.Parent = globe
    -- 바닥 링 (decoRing: 반지름 6.2~6.45m, 노란색 0xffcf5c)
    cylYM(folder, "HoloFloorRing", { 0, 0.04, 2.2 }, 3.6, 0.04, Color3.fromRGB(255, 207, 92),
        { material = Enum.Material.Neon, transparency = 0.7, canCollide = false, canQuery = false, castShadow = false })

    -- 사물함 11개 (남쪽 벽, index.html:20304): x = -12.5 + i*2.5, 2.1×2.5×0.7m
    for i = 0, 10 do
        local lx = -12.5 + i * 2.5
        boxM(folder, "Locker" .. i, { lx, 1.25, Z.z1 - 0.75 }, { 2.1, 2.5, 0.7 }, Color3.fromRGB(34, 48, 63),
            { material = Enum.Material.Metal })
        boxM(folder, "LockerStrip" .. i, { lx, 1.4, Z.z1 - 1.11 }, { 0.06, 0.9, 0.02 },
            i % 2 == 0 and Z.accent or Color3.fromRGB(255, 207, 92),
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end

    -- 나무 상자 4개 (코너, index.html:20318): { x, z, 크기 }
    local crates = { { -11.5, -10.5, 1.7 }, { -9.6, -10.9, 1.2 }, { 11.2, -10.4, 1.6 }, { 11.9, 15.2, 1.4 } }
    for i, c in ipairs(crates) do
        boxM(folder, "Crate" .. i, { c[1], c[3] / 2, c[2] }, { c[3], c[3], c[3] }, Color3.fromRGB(61, 44, 30),
            { material = Enum.Material.Wood })
        if i % 2 == 0 then
            local s2 = c[3] * 0.75
            boxM(folder, "CrateTop" .. i, { c[1] + 0.15, c[3] + s2 / 2, c[2] }, { s2, s2, s2 }, Color3.fromRGB(61, 44, 30),
                { material = Enum.Material.Wood })
        end
    end

    -- 벤치 2개 (index.html:20327): (±8.5, 12.5), 3.4×0.14×0.8m
    for _, bx in ipairs({ -8.5, 8.5 }) do
        boxM(folder, "Bench" .. (bx > 0 and "E" or "W"), { bx, 0.62, 12.5 }, { 3.4, 0.14, 0.8 }, Color3.fromRGB(58, 70, 85),
            { material = Enum.Material.Metal })
    end

    -- 자판기 2개 (index.html:20339): (±13.9, 14.2), 1.3×2.4×0.9m + 네온 앞판
    for i, vx in ipairs({ -13.9, 13.9 }) do
        local vcol = i == 1 and Z.accent or Color3.fromRGB(255, 61, 127)
        boxM(folder, "Vending" .. i, { vx, 1.2, 14.2 }, { 1.3, 2.4, 0.9 }, Color3.fromRGB(29, 38, 49), { material = Enum.Material.Metal })
        boxM(folder, "VendingFace" .. i, { vx, 1.3, 14.2 - 0.47 }, { 1.1, 1.9, 0.04 }, vcol,
            { material = Enum.Material.Neon, transparency = 0.45, canCollide = false, canQuery = false, castShadow = false })
    end

    decorateLobby(folder, Z) -- 네온 트림 · 아치 천장 · 조명 · 홀로그램 부스 · 출격 포털

    -- 스폰 (SpawnLocation) — lobbyPlayer.pos (0, 0, 15.4), -Z(홀 안쪽)을 바라봄
    local spawnLoc = Instance.new("SpawnLocation")
    spawnLoc.Name = "LobbySpawn"
    spawnLoc.Anchored = true
    spawnLoc.Size = Vector3.new(5.4, 0.6, 5.4)
    spawnLoc.CFrame = CFrame.new(Z.spawn.x * S, 0.3, Z.spawn.z * S) * CFrame.Angles(0, math.rad(Z.spawn.yaw or 0), 0)
    spawnLoc.Color = Z.accent
    spawnLoc.Material = Enum.Material.Neon
    spawnLoc.Transparency = 0.72
    spawnLoc.TopSurface = Enum.SurfaceType.Smooth
    spawnLoc.BottomSurface = Enum.SurfaceType.Smooth
    spawnLoc.Neutral = true
    spawnLoc.Duration = 0
    spawnLoc.AllowTeamChangeOnTouch = false
    spawnLoc.Parent = folder
end

-- ────────────────────────────────────────────────────────────────────────────
--  사격 연습장  (ROOM.train 48×44×12m · index.html:19519 / buildTrainingRoom 22004)
-- ────────────────────────────────────────────────────────────────────────────
local function buildFigure(parent, params)
    -- 회색 테스트 인형(개인 공터 buildLotDummyModel · index.html:42376) / 연습장 더미가 같이 쓰는 모형
    -- params: name, x, z, color, darkColor, scale, face ("-Z" | "-X"), index, kind, hp, label, ringColor, ringGlow
    local scale = params.scale or 1
    local folder = Instance.new("Folder")
    folder.Name = params.name
    folder.Parent = parent
    local x, z = params.x, params.z
    local bodyColor = params.color
    local dark = params.darkColor or Color3.fromRGB(89, 102, 114)

    cylYM(folder, "Base", { x, 0.07 * scale, z }, 1.16 * scale, 0.14 * scale, dark, { material = Enum.Material.SmoothPlastic })
    cylYM(folder, "Pole", { x, 0.64 * scale, z }, 0.16 * scale, 1.0 * scale, dark, { material = Enum.Material.SmoothPlastic })

    local torso = cylYM(folder, "Body", { x, 1.5 * scale, z }, 0.60 * scale, 1.16 * scale, bodyColor,
        { material = Enum.Material.SmoothPlastic })
    torso:SetAttribute(ATTRS.DummyIndex, params.index)
    torso:SetAttribute(ATTRS.DummyKind, params.kind)
    CollectionService:AddTag(torso, TAGS.Dummy)

    boxM(folder, "Shoulders", { x, 1.84 * scale, z }, { 1.06 * scale, 0.14 * scale, 0.20 * scale }, bodyColor,
        { material = Enum.Material.SmoothPlastic, canCollide = false })

    local head = makePart(folder, "Head", Vector3.new(0.46 * scale * S, 0.46 * scale * S, 0.46 * scale * S),
        CFrame.new(x * S, 2.20 * scale * S, z * S), bodyColor,
        { shape = Enum.PartType.Ball, material = Enum.Material.SmoothPlastic, canCollide = false })
    head:SetAttribute(ATTRS.DummyIndex, params.index)
    head:SetAttribute(ATTRS.DummyKind, params.kind)
    CollectionService:AddTag(head, TAGS.Dummy)

    -- 사람 모양에 가깝게: 목 · 어깨 구 · 팔 원기둥 · 손 · 허리띠 (장식 전용, 피격 판정은 Body/Head 그대로)
    do
        local o = { material = Enum.Material.SmoothPlastic, canCollide = false, canQuery = false, canTouch = false, castShadow = false }
        local ball = table.clone(o)
        ball.shape = Enum.PartType.Ball
        local shade = bodyColor:Lerp(Color3.new(0, 0, 0), 0.3)
        cylYM(folder, "Neck", { x, 2.0 * scale, z }, 0.22 * scale, 0.2 * scale, dark, o)
        cylYM(folder, "Belt", { x, 1.12 * scale, z }, 0.66 * scale, 0.1 * scale, dark, o)
        cylYM(folder, "Collar", { x, 1.93 * scale, z }, 0.5 * scale, 0.08 * scale, shade, o)
        for _, side in ipairs({ -1, 1 }) do
            local ax = x + side * 0.5 * scale
            makePart(folder, "ShoulderBall", Vector3.one * 0.3 * scale * S, CFrame.new(ax * S, 1.84 * scale * S, z * S), shade, ball)
            cylYM(folder, "ArmUpper", { ax, 1.62 * scale, z }, 0.18 * scale, 0.4 * scale, bodyColor, o)
            makePart(folder, "ElbowBall", Vector3.one * 0.2 * scale * S, CFrame.new(ax * S, 1.4 * scale * S, z * S), shade, ball)
            cylYM(folder, "ArmLower", { ax, 1.2 * scale, z }, 0.16 * scale, 0.36 * scale, bodyColor, o)
            makePart(folder, "HandBall", Vector3.one * 0.2 * scale * S, CFrame.new(ax * S, 1.0 * scale * S, z * S), dark, ball)
        end
    end

    -- 가슴 표적 링 (lotDummy: z + 0.322 방향 / 연습장: -X 방향)
    local ringColor = params.ringColor or Color3.fromRGB(216, 226, 234)
    local ringGlow = params.ringGlow or Color3.fromRGB(127, 232, 255)
    if params.face == "-X" then
        discXM(folder, "TargetRing", { x - 0.322 * scale, 1.52 * scale, z }, 0.40 * scale, 0.05, ringColor,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    else
        local cf = CFrame.new(x * S, 1.52 * scale * S, (z - 0.322 * scale) * S) * CFrame.Angles(0, math.rad(90), 0)
        makePart(folder, "TargetRing", Vector3.new(0.05, 0.40 * scale * S, 0.40 * scale * S), cf, ringColor,
            { shape = Enum.PartType.Cylinder, material = Enum.Material.Neon, canCollide = false, canQuery = false })
    end
    local ring = folder:FindFirstChild("TargetRing")
    if ring then
        local pl = Instance.new("PointLight")
        pl.Color = ringGlow
        pl.Brightness = 0.6
        pl.Range = 10
        pl.Shadows = false
        pl.Parent = torso
    end

    -- 머리 위 체력 표지 (CombatService 가 속성 Hp 를 바꾸고, FPSController 가 글자를 갱신한다)
    local gui = Instance.new("BillboardGui")
    gui.Name = "HpLabel"
    gui.Adornee = torso
    gui.Size = UDim2.fromOffset(210, 64)
    gui.StudsOffsetWorldSpace = Vector3.new(0, (2.75 * scale) * S, 0)
    gui.MaxDistance = 220
    gui.AlwaysOnTop = false
    gui.LightInfluence = 0
    local lbl = Instance.new("TextLabel")
    lbl.Name = "Text"
    lbl.BackgroundColor3 = Color3.fromRGB(6, 12, 20)
    lbl.BackgroundTransparency = 0.25
    lbl.Size = UDim2.fromScale(1, 1)
    lbl.Text = params.label or ""
    lbl.TextColor3 = Color3.fromRGB(223, 242, 251)
    lbl.Font = Enum.Font.GothamBold
    lbl.TextScaled = true
    lbl.Parent = gui
    gui.Parent = torso

    folder:SetAttribute(ATTRS.DummyIndex, params.index)
    folder:SetAttribute(ATTRS.DummyKind, params.kind)
    folder:SetAttribute(ATTRS.DummyMaxHp, params.hp)
    folder:SetAttribute(ATTRS.DummyHp, params.hp)
    folder:SetAttribute(ATTRS.DummyAlive, true)
    return folder
end

local function buildTraining(world)
    local Z = ZONES.Training
    local folder = Instance.new("Folder")
    folder.Name = "Training"
    folder.Parent = world

    local w, d = Z.x1 - Z.x0, Z.z1 - Z.z0
    local cx, cz = (Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2
    local wallMat = Enum.Material.SmoothPlastic

    local floor = boxM(folder, "Floor", { cx, -0.5, cz }, { w + 0.5, 1.0, d + 0.5 }, Z.floorColor, { material = Enum.Material.Concrete })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    boxM(folder, "Ceiling", { cx, Z.h + 0.2, cz }, { w + 0.5, 0.4, d + 0.5 }, Z.ceilColor, { material = Enum.Material.SmoothPlastic })

    -- 벽 4면 (서쪽 벽 x=16 만 문 z 0..4 · 높이 4.8m 로 뚫려 있음)
    local dr = Z.door
    boxM(folder, "WallNorth", { cx, Z.h / 2, Z.z0 }, { w + 0.5, Z.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallSouth", { cx, Z.h / 2, Z.z1 }, { w + 0.5, Z.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallEast", { Z.x1, Z.h / 2, cz }, { 0.5, Z.h, d + 0.5 }, Z.wallColor, { material = wallMat })
    local westNLen = dr.z0 - (Z.z0 - 0.25)
    local westSLen = (Z.z1 + 0.25) - dr.z1
    boxM(folder, "WallWestN", { Z.x0, Z.h / 2, ((Z.z0 - 0.25) + dr.z0) / 2 }, { 0.5, Z.h, westNLen }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallWestS", { Z.x0, Z.h / 2, (dr.z1 + (Z.z1 + 0.25)) / 2 }, { 0.5, Z.h, westSLen }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallWestTop", { Z.x0, (Z.h + dr.h) / 2, 2 }, { 0.5, Z.h - dr.h, dr.z1 - dr.z0 + 0.2 }, Z.wallColor, { material = wallMat })
    -- 벽 상단 시안 스트립
    boxM(folder, "StripN", { cx, Z.h - 0.6, Z.z0 + 0.3 }, { w - 2, 0.1, 0.06 }, Z.accent,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripS", { cx, Z.h - 0.6, Z.z1 - 0.3 }, { w - 2, 0.1, 0.06 }, Z.accent,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })

    -- 대기실 ↔ 연습장 연결 통로 (x 15..16, z 0..4)
    boxM(folder, "CorridorFloor", { 15.5, -0.48, 2 }, { 1.4, 1.0, 4.4 }, Z.floorColor, { material = Enum.Material.Concrete })
    boxM(folder, "CorridorCeil", { 15.5, dr.h + 0.2, 2 }, { 1.0, 0.4, 4.4 }, Color3.fromRGB(20, 26, 34))
    boxM(folder, "CorridorWallN", { 15.5, dr.h / 2, dr.z0 - 0.1 }, { 1.0, dr.h, 0.2 }, ZONES.Lobby.wallColor, { material = Enum.Material.Metal })
    boxM(folder, "CorridorWallS", { 15.5, dr.h / 2, dr.z1 + 0.1 }, { 1.0, dr.h, 0.2 }, ZONES.Lobby.wallColor, { material = Enum.Material.Metal })
    boxM(folder, "DoorFrameN", { Z.x0, dr.h / 2, dr.z0 - 0.12 }, { 0.7, dr.h, 0.24 }, Z.accent,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    boxM(folder, "DoorFrameS", { Z.x0, dr.h / 2, dr.z1 + 0.12 }, { 0.7, dr.h, 0.24 }, Z.accent,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    boxM(folder, "DoorFrameT", { Z.x0, dr.h, 2 }, { 0.7, 0.24, dr.z1 - dr.z0 + 0.48 }, Z.accent,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false })

    -- 천장 형광등 4×3 (index.html:22026): lx = x0+6+r*12, lz = z0+7+c*16
    for r = 0, 3 do
        for c = 0, 2 do
            local lx = Z.x0 + 6 + r * 12
            local lz = Z.z0 + 7 + c * 16
            boxM(folder, "LightStrip" .. r .. "_" .. c, { lx, Z.h - 0.42, lz }, { 7.2, 0.08, 0.7 }, Color3.fromRGB(255, 255, 255),
                { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            boxM(folder, "LightPanel" .. r .. "_" .. c, { lx, Z.h - 0.28, lz }, { 8.0, 0.14, 1.6 }, Color3.fromRGB(216, 224, 232),
                { material = Enum.Material.Metal, canCollide = false, canQuery = false })
        end
    end

    -- 사격 카운터 (x=21, z=4, 1.2 × 1.05 × 24m)
    local C = Z.counter
    boxM(folder, "Counter", { C.x, C.h / 2, C.z }, { C.w, C.h, C.d }, Z.counterColor, { material = Enum.Material.Metal })
    boxM(folder, "CounterTop", { C.x, 1.1, C.z }, { 1.5, 0.1, 24.3 }, Color3.fromRGB(221, 229, 236), { material = Enum.Material.Metal })
    boxM(folder, "CounterEdge", { C.x, 1.16, C.z }, { 1.55, 0.06, 24.4 }, Z.coverGlow,
        { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })

    -- 레인 구분 낮은 벽 6개 (x=24.6, z = -6,-1,4,9,14,19 · 5.2 × 1.1 × 0.16m)
    local L = Z.laneSize
    for i, lz in ipairs(Z.lanes) do
        boxM(folder, "Lane" .. i, { Z.laneX, L.h / 2, lz }, { L.w, L.h, L.d }, Z.laneColor, { material = Enum.Material.Metal })
        boxM(folder, "LaneTop" .. i, { Z.laneX, L.h + 0.02, lz }, { L.w, 0.05, L.d + 0.04 }, Z.coverGlow,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end

    -- 낮은 엄폐물 7개
    for i, cv in ipairs(Z.covers) do
        boxM(folder, "Cover" .. i, { cv[1], cv[4] / 2, cv[2] }, { cv[3], cv[4], cv[5] }, Z.coverColor, { material = Enum.Material.Metal })
        boxM(folder, "CoverTop" .. i, { cv[1], cv[4] + 0.02, cv[2] }, { cv[3] * 0.96, 0.05, cv[5] * 0.96 }, Z.coverGlow,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end

    -- 기둥 6개 (0.9 × 12 × 0.9m)
    for i, p in ipairs(Z.pillars) do
        boxM(folder, "Pillar" .. i, { p[1], Z.h / 2, p[2] }, { 0.9, Z.h, 0.9 }, Color3.fromRGB(47, 56, 66), { material = Enum.Material.Metal })
    end

    -- 뒷벽(x=64) 원형 과녁 패널 (trainBackWallTex, index.html:19791): 벽 높이 12m 에 맞춰 비율 유지(최대 반지름 5.25m)
    local bx = Z.x1 - 0.45
    local rings = {
        { 5.25, Z.targetRed }, { 4.24, Z.targetWhite }, { 3.26, Z.targetRed }, { 2.28, Z.targetWhite }, { 1.30, Z.targetRed },
    }
    for i, rg in ipairs(rings) do
        discXM(folder, "BackTarget" .. i, { bx - i * 0.03, 5.6, 0 }, rg[1] * 2, 0.04, rg[2], { material = Enum.Material.SmoothPlastic })
    end
    signAnchor(folder, "SignLiveFire", { bx - 0.3, 11.2, 0 }, "TRAINING · LIVE FIRE RANGE", Color3.fromRGB(30, 36, 44),
        { width = 560, height = 60, font = Enum.Font.GothamBlack, stroke = 0.9 })

    -- 거리 표지 10M/20M/30M/40M (z = z0+0.8, 높이 8.4m)
    for i, sg in ipairs(Z.distanceSigns) do
        signAnchor(folder, "DistanceSign" .. i, { sg.x, 8.4, Z.z0 + 0.8 }, sg.text, Color3.fromRGB(56, 66, 78),
            { width = 180, height = 80, font = Enum.Font.GothamBlack, stroke = 0.9 })
    end

    -- 깨지는 과녁 10개 (buildBreakTarget, index.html:22142~22205)
    local targetsFolder = Instance.new("Folder")
    targetsFolder.Name = "Targets"
    targetsFolder.Parent = folder
    for i, t in ipairs(Z.targets) do
        local idx = i - 1
        local tg = Instance.new("Folder")
        tg.Name = "Target_" .. i
        tg.Parent = targetsFolder
        cylYM(tg, "Stand", { t.x, t.y / 2, t.z }, 0.16, t.y, Color3.fromRGB(57, 66, 77), { material = Enum.Material.Metal })
        cylYM(tg, "StandBase", { t.x, 0.06, t.z }, 1.0, 0.12, Color3.fromRGB(42, 51, 61), { material = Enum.Material.Metal })
        -- 과녁 원판: 빨강/흰 원을 겹쳐 그림 (r = 0.62m, index.html:22186 [[126,#c81f2e],[98,#f2f4f6],[70,#c81f2e],[42,#f2f4f6],[16,#c81f2e]] / 256px 환산)
        local rr = Z.targetRadius
        local layers = {
            { rr * 2.00, Z.targetRed }, { rr * 1.55, Z.targetWhite }, { rr * 1.11, Z.targetRed },
            { rr * 0.67, Z.targetWhite }, { rr * 0.25, Z.targetRed },
        }
        for k, ly in ipairs(layers) do
            -- 안쪽 원(작은 반지름)일수록 사수 쪽(-X)으로 조금씩 앞에 둔다 → 큰 원이 작은 원을 가리지 않는다
            local plate = discXM(tg, "Plate" .. k, { t.x - k * 0.02, t.y, t.z }, ly[1], 0.04, ly[2],
                { material = Enum.Material.SmoothPlastic, canCollide = false })
            plate:SetAttribute(ATTRS.TargetIndex, idx)
            CollectionService:AddTag(plate, TAGS.Target)
        end
        tg:SetAttribute(ATTRS.TargetIndex, idx)
        tg:SetAttribute(ATTRS.TargetAlive, true)
    end

    -- 연습장 정지 더미 8개 (index.html:22085)
    local dummiesFolder = Instance.new("Folder")
    dummiesFolder.Name = "Dummies"
    dummiesFolder.Parent = folder
    for i, dd in ipairs(Z.dummies) do
        local idx = i - 1
        local hp = Z.dummyHp[dd.type] or 40
        buildFigure(dummiesFolder, {
            name = "TrainingDummy_" .. i,
            x = dd.x, z = dd.z,
            color = Z.dummyColors[dd.type] or Z.dummyColors.scout,
            darkColor = Color3.fromRGB(57, 66, 77),
            scale = Z.dummyScale[dd.type] or 1.0,
            face = "-X",
            index = idx,
            kind = "Training",
            hp = hp,
            ringColor = Color3.fromRGB(255, 255, 255),
            ringGlow = Z.dummyColors[dd.type] or Z.dummyColors.scout,
            label = string.upper(dd.type) .. " " .. hp .. " / " .. hp,
        })
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  빈 공터 (PRACTICE_MAP_DEF · index.html:15324 / 외곽 경계 16426)
-- ────────────────────────────────────────────────────────────────────────────
local function buildLotOuter(folder, Z)
    local cx, cz = Z.cx, Z.cz
    local hx, hz = Z.halfX, Z.halfZ
    local floor = boxM(folder, "Floor", { cx, -0.5, cz }, { hx * 2 + 2.4, 1.0, hz * 2 + 2.4 }, Z.floorColor, { material = Enum.Material.Concrete })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    -- 원본과 같이 장식·장애물은 하나도 없다. 외곽만 옅은 에너지 경계(패널·레일·기둥) + 투명 충돌 벽(높이 5m)

    local function side(name, horiz, posX, posZ, length)
        local panelH = Z.panelHeight
        -- 보이는 에너지 패널 (opacity 0.14 → Roblox Transparency 0.86)
        if horiz then
            boxM(folder, name .. "_Panel", { posX, panelH / 2, posZ }, { length, panelH, 0.08 }, Z.accent,
                { material = Enum.Material.Neon, transparency = 0.86, canCollide = false, canQuery = false, castShadow = false })
            for k, ry in ipairs({ 0.07, panelH }) do
                boxM(folder, name .. "_Rail" .. k, { posX, ry, posZ }, { length, 0.08, 0.08 }, Z.accent,
                    { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            end
        else
            boxM(folder, name .. "_Panel", { posX, panelH / 2, posZ }, { 0.08, panelH, length }, Z.accent,
                { material = Enum.Material.Neon, transparency = 0.86, canCollide = false, canQuery = false, castShadow = false })
            for k, ry in ipairs({ 0.07, panelH }) do
                boxM(folder, name .. "_Rail" .. k, { posX, ry, posZ }, { 0.08, 0.08, length }, Z.accent,
                    { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            end
        end
        -- 기둥 9개 (n = 8 구간, index.html:16439)
        for i = 0, 8 do
            local t = i / 8 - 0.5
            local px = horiz and (posX + t * length) or posX
            local pz = horiz and posZ or (posZ + t * length)
            boxM(folder, name .. "_Post" .. i, { px, (panelH + 0.24) / 2, pz }, { 0.16, panelH + 0.24, 0.16 }, Z.railColor,
                { material = Enum.Material.Metal, canCollide = false, canQuery = false })
        end
        -- 투명 충돌 벽: 높이 5m, 두께 1.2m — 총알도 여기서 멈춘다 (index.html:16444)
        local bh = Z.boundaryHeight
        if horiz then
            boxM(folder, name .. "_Boundary", { posX, bh / 2, posZ }, { length + 1.2, bh, 1.2 }, Z.accent,
                { transparency = 1, canCollide = true, canQuery = true, canTouch = false, castShadow = false })
        else
            boxM(folder, name .. "_Boundary", { posX, bh / 2, posZ }, { 1.2, bh, length + 1.2 }, Z.accent,
                { transparency = 1, canCollide = true, canQuery = true, canTouch = false, castShadow = false })
        end
    end

    local off = 0.6
    side("North", true, cx, cz - hz - off, hx * 2 + 1.2)
    side("South", true, cx, cz + hz + off, hx * 2 + 1.2)
    side("West", false, cx - hx - off, cz, hz * 2 + 1.2)
    side("East", false, cx + hx + off, cz, hz * 2 + 1.2)

    -- 스폰 바닥 표시 (구역 이름)
    signAnchor(folder, "LotTitle", { cx, 9, cz - hz + 6 }, Z.label .. " · " .. Z.enLabel, Z.accent,
        { width = 560, height = 70, maxDistance = 600, stroke = 0.5 })
end

local function buildPublicLot(world)
    local Z = ZONES.PublicLot
    local folder = Instance.new("Folder")
    folder.Name = "PublicLot"
    folder.Parent = world
    buildLotOuter(folder, Z)
    -- FFA 리스폰 자리 표시 8개 (spawnRing 26m) — 규칙값(원 반지름 26m)을 시각적으로만 표시
    local ring = Z.spawnRing
    for i = 0, ring.count - 1 do
        local a = (i / ring.count) * math.pi * 2
        local px = Z.cx + math.cos(a) * ring.radius
        local pz = Z.cz + math.sin(a) * ring.radius
        cylYM(folder, "SpawnMark" .. i, { px, 0.02, pz }, 1.6, 0.04, Z.accent,
            { material = Enum.Material.Neon, transparency = 0.7, canCollide = false, canQuery = false, castShadow = false })
    end
    signAnchor(folder, "PublicRule", { Z.spawn.x, 4.6, Z.spawn.z - 2.4 }, "FFA · 보상 0 · Lv.15+ (원본 규칙)",
        Color3.fromRGB(220, 240, 250), { width = 420, height = 50, font = Enum.Font.GothamBold, stroke = 0.5 })
end

local function buildPrivateLot(world)
    local Z = ZONES.PrivateLot
    local folder = Instance.new("Folder")
    folder.Name = "PrivateLot"
    folder.Parent = world
    buildLotOuter(folder, Z)
    local dummiesFolder = Instance.new("Folder")
    dummiesFolder.Name = "Dummies"
    dummiesFolder.Parent = folder
    local cols = Z.dummyColors
    for i = 1, Z.dummyCount do
        local off = Z.dummyOffsets[i]
        local idx = i - 1
        buildFigure(dummiesFolder, {
            name = "LotDummy_" .. i,
            x = Z.cx + off.x, z = Z.cz + off.z,
            color = cols.grey,
            darkColor = cols.dark,
            scale = Z.dummyScale,
            face = "-Z",
            index = idx,
            kind = "Lot",
            hp = Z.dummyHp,
            ringColor = cols.ring,
            ringGlow = cols.ringGlow,
            label = "DUMMY " .. i .. "  " .. Z.dummyHp .. " / " .. Z.dummyHp,
        })
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  텔레포트 발판 (buildLotPads · index.html:42040)
-- ────────────────────────────────────────────────────────────────────────────
local pads = {} -- { cfg = GameConfig.PADS[i] }

local function makePad(parent, cfg)
    local folder = Instance.new("Folder")
    folder.Name = "Pad_" .. cfg.id
    folder.Parent = parent
    local x, z = cfg.x, cfg.z

    -- 바깥 네온 링: 지름 = 실제 반응 범위(cfg.r × 2) 원판 위에 작은 어두운 원판 → 테두리만 빛난다
    local ring = cylYM(folder, "PadRing", { x, 0.07, z }, cfg.r * 2, 0.14, cfg.color,
        { material = Enum.Material.Neon, transparency = 0.1, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
    cylYM(folder, "PadCenter", { x, 0.10, z }, cfg.r * 2 - 0.49, 0.16, Color3.fromRGB(17, 28, 40),
        { material = Enum.Material.SmoothPlastic, canCollide = false, canQuery = false, canTouch = false, castShadow = false })

    -- 표지: 제목 + 설명을 간판 하나로 묶는다. 벽면 부스는 카운터 뒤 벽에, 나머지는 발판 뒤 기둥 위에 단다.
    --   안쪽(z 가 작은) 부스와 커뮤니티 포털은 더 높게 달아 앞쪽 간판과 겹치지 않게 한다.
    local signX, signY, signZ, studs, dist = x, 2.92, z - cfg.r * 0.85, { 15, 3.8 }, 150
    if cfg.gate then signY = 2.7 end
    if cfg.side then
        signX = x + (cfg.side == "west" and -1.9 or 1.9)
        signY, signZ, studs, dist = (z < -6) and 4.75 or 3.55, z, { 9.8, 2.9 }, 60
    else
        if cfg.portal then
            signY, studs, dist = 4.6, { 14, 3.4 }, 62
        elseif cfg.zone == "Lobby" then
            dist = 70
        end
        boxM(folder, "PadPost", { x, (signY - 0.7) / 2, signZ }, { 0.09, signY - 0.7, 0.11 }, Color3.fromRGB(43, 54, 68),
            { material = Enum.Material.Metal, canCollide = false, canQuery = false, canTouch = false })
    end
    local _, signGui, titleLabel = signAnchor(folder, "PadSign", { signX, signY, signZ }, cfg.title, cfg.color, { studs = studs, maxDistance = dist })
    titleLabel.Size = UDim2.fromScale(1, 0.6)
    local subLabel = titleLabel:Clone()
    subLabel.Name = "Sub"
    subLabel.Size = UDim2.fromScale(1, 0.36)
    subLabel.Position = UDim2.fromScale(0, 0.64)
    subLabel.Font = Enum.Font.GothamBold
    subLabel.Text = cfg.sub
    subLabel.TextColor3 = Color3.fromRGB(190, 220, 240)
    subLabel.Parent = signGui
    local light = Instance.new("PointLight")
    light.Color = cfg.color
    light.Brightness = 1.6
    light.Range = 12
    light.Shadows = false
    light.Parent = ring

    -- 발판 판정용 속성·태그 (MapBuilder 가 거리로 확인한다)
    ring:SetAttribute(ATTRS.PadId, cfg.id)
    ring:SetAttribute(ATTRS.PadTarget, cfg.target)
    ring:SetAttribute(ATTRS.PadRadius, cfg.r)
    CollectionService:AddTag(ring, TAGS.TeleportPad)

    pads[#pads + 1] = { part = ring, cfg = cfg }
end

-- ── 전투 아레나 7종 입체 데코 (고저차 플랫폼 · 경사로 · 계단 · 엄폐물 · 우회 동선 · 발광 랜드마크 · 테마 소품) ──
local function decorateArena(folder, mapId, cx, cz, halfX, halfZ, height, pal, accent, accent2, crateColor, wallColor)
    local function R(x, z) return cx + x, cz + z end
    local dark = Color3.fromRGB(26, 34, 46)
    local glowMat = Enum.Material.Neon
    local hx, hz = halfX - 2, halfZ - 2

    local function cover(x, z, w, h, d, color, topGlow, yawDeg)
        local px, pz = R(x, z)
        local cf = CFrame.new(px * S, (h / 2) * S, pz * S) * CFrame.Angles(0, math.rad(yawDeg or 0), 0)
        makePart(folder, "Cover", Vector3.new(w * S, h * S, d * S), cf, color or crateColor, { material = Enum.Material.Metal })
        dressCover(folder, cf, w, h, d, color or crateColor, topGlow)
        if topGlow then
            makePart(folder, "CoverGlow", Vector3.new(w * 0.7 * S, 0.07 * S, d * 0.7 * S), cf * CFrame.new(0, h * 0.5 + 0.04, 0), topGlow,
                { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        end
    end

    local function pillar(x, z, w, h, color, capColor, yBase)
        local px, pz = R(x, z)
        local p = boxM(folder, "LandmarkPillar", { px, (yBase or 0) + h / 2, pz }, { w, h, w }, color or dark, { material = Enum.Material.Metal })
        if capColor then
            local cap = boxM(folder, "LandmarkCap", { px, (yBase or 0) + h + 0.15, pz }, { w * 1.3, 0.3, w * 1.3 }, capColor, { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            addPointLight(cap, capColor, 2.6, 20)
        end
        return p
    end

    local function stairs(xLow, zLow, w, depth, h, steps, yaw, color)
        local px, pz = R(xLow, zLow)
        stairsM(folder, "Stairs", px, pz, w, depth, h, steps, yaw or 0, color or Color3.fromRGB(58, 70, 86))
    end
    local function ramp(xLow, zLow, w, length, h, yaw, color)
        local px, pz = R(xLow, zLow)
        rampM(folder, "Ramp", px, pz, w, length, h, yaw or 0, color or Color3.fromRGB(58, 70, 86))
        local cf = CFrame.new(px * S, (h / 2) * S, pz * S) * CFrame.Angles(0, math.rad(yaw or 0), 0) * CFrame.new(0, 0, -(length / 2) * S) * CFrame.Angles(math.atan2(h, length), 0, 0)
        local len = math.sqrt(length * length + h * h)
        for _, sx in ipairs({ -1, 1 }) do
            makePart(folder, "RampRail", Vector3.new(0.08 * S, 0.1 * S, len * S), cf * CFrame.new(sx * (w / 2 - 0.06) * S, 0.28 * S, 0), accent,
                { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        end
    end
    local function plat(x, z, w, d, top, color)
        local px, pz = R(x, z)
        platformM(folder, "Platform", px, pz, w, d, top, color or Color3.fromRGB(48, 58, 72), accent)
    end

    if mapId == "neon" then
        -- 좌우 2층 플랫폼 + 경사로 · 발광 랜드마크 기둥 4개 · 네온 바닥 링
        plat(-14, -8, 12, 16, 4.2, Color3.fromRGB(38, 50, 70))
        ramp(-14, 8, 4.5, 10, 4.2, 0, Color3.fromRGB(44, 56, 78))
        plat(14, 2, 12, 16, 4.2, Color3.fromRGB(38, 50, 70))
        ramp(14, 18, 4.5, 10, 4.2, 0, Color3.fromRGB(44, 56, 78))
        for _, p in ipairs({ { -5, -6 }, { 5, -6 }, { -5, 2 }, { 5, 2 } }) do pillar(p[1], p[2], 1.1, height, dark, accent) end
        cylYM(folder, "NeonFloorRing", { cx, 0.04, cz }, 12, 0.05, accent, { material = glowMat, transparency = 0.7, canCollide = false, canQuery = false, castShadow = false })
        cylYM(folder, "NeonFloorRing2", { cx, 0.05, cz }, 7, 0.06, accent2, { material = glowMat, transparency = 0.75, canCollide = false, canQuery = false, castShadow = false })
        for _, c in ipairs({ { -20, -16 }, { 20, -16 }, { 0, -18 }, { -20, 8 }, { 20, 8 }, { -10, 12 }, { 10, 12 }, { 0, -2, 90 } }) do
            cover(c[1], c[2], 2.4, 2.2, 2.4, crateColor, accent, c[3] or 0)
        end
    elseif mapId == "yard" then
        -- 컨테이너 미로 + 2단 적재 상부 통로(경사로) + 크레인 마스트
        local function container(x, z, yaw, stack, col)
            local px, pz = R(x, z)
            for s = 0, (stack or 1) - 1 do
                local cf = CFrame.new(px * S, (1.3 + s * 2.6) * S, pz * S) * CFrame.Angles(0, math.rad(yaw or 0), 0)
                makePart(folder, "Container", Vector3.new(2.6 * S, 2.6 * S, 6.1 * S), cf, col, { material = Enum.Material.Metal })
                makePart(folder, "ContainerStrip", Vector3.new(2.66 * S, 0.1 * S, 6.16 * S), cf * CFrame.new(0, 1.28, 0), accent,
                    { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            end
        end
        container(-16, -6, 0, 2, Color3.fromRGB(150, 74, 40))
        container(-16, 2, 0, 1, Color3.fromRGB(52, 94, 120))
        container(15, -12, 0, 2, Color3.fromRGB(52, 94, 120))
        container(15, -4, 0, 1, Color3.fromRGB(150, 74, 40))
        container(0, -16, 90, 2, Color3.fromRGB(120, 92, 46)) -- 상부 다리 (2단 · 윗면 5.2m)
        ramp(0, 0, 4.6, 12, 5.2, 0, Color3.fromRGB(66, 70, 80))
        ramp(-24, 8, 4.0, 8, 2.6, 0, Color3.fromRGB(66, 70, 80))
        cover(-8, 4, 2.2, 1.8, 2.2, crateColor, accent2)
        cover(8, 2, 2.2, 1.8, 2.2, crateColor, accent2)
        cover(-4, 12, 2.8, 1.4, 1.6, Color3.fromRGB(90, 72, 52), accent)
        local mx, mz = R(hx - 5, -hz + 6)
        cylYM(folder, "CraneMast", { mx, 6.5, mz }, 1.2, 13, Color3.fromRGB(120, 86, 40), { material = Enum.Material.Metal })
        rotBoxM(folder, "CraneBoom", { mx - 6, 12.4, mz + 4 }, { 16, 0.7, 0.8 }, Color3.fromRGB(150, 110, 50), 0, -32, 0, { material = Enum.Material.Metal })
        local beacon = boxM(folder, "CraneBeacon", { mx, 13.3, mz }, { 0.6, 0.4, 0.6 }, accent2, { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(beacon, accent2, 3, 28)
        for i, b in ipairs({ { -8, -14 }, { 8, -14 }, { -8, 12 }, { 8, 12 } }) do
            cylYM(folder, "Bollard" .. i, { cx + b[1], 0.45, cz + b[2] }, 0.5, 0.9, Color3.fromRGB(70, 70, 78), { material = Enum.Material.Metal })
        end
    elseif mapId == "core" then
        -- 중앙 에너지 코어(회전 홀로그램 링) + 환형 통로 플랫폼 4개 + 방사형 기둥
        local core = cylYM(folder, "EnergyCore", { cx, 6.0, cz - 4 }, 3.2, 12, accent, { material = glowMat, transparency = 0.2, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(core, accent, 4, 44)
        cylYM(folder, "CoreBase", { cx, 0.3, cz - 4 }, 6.4, 0.6, Color3.fromRGB(26, 44, 54), { material = Enum.Material.Metal })
        for i, r in ipairs({ 4.6, 3.8 }) do
            local ringPart = makePart(folder, "CoreRing" .. i, Vector3.new(0.16 * S, r * S, r * S),
                CFrame.new(cx * S, (3.5 + i * 1.6) * S, (cz - 4) * S) * CFrame.Angles(0, 0, math.rad(90)), i == 1 and accent2 or accent,
                { material = glowMat, transparency = 0.35, canCollide = false, canQuery = false, castShadow = false, shape = Enum.PartType.Cylinder })
            addHolo(ringPart, i == 1 and 0.7 or -0.5, i, true)
        end
        plat(0, -17, 10, 5, 3.2, Color3.fromRGB(34, 56, 66))
        stairs(0, -11, 4.5, 5, 3.2, 7, 0, Color3.fromRGB(44, 66, 78))
        plat(16, -4, 5, 10, 3.2, Color3.fromRGB(34, 56, 66))
        ramp(22, -4, 4.2, 8, 3.2, 90, Color3.fromRGB(44, 66, 78))
        plat(-16, -4, 5, 10, 3.2, Color3.fromRGB(34, 56, 66))
        ramp(-22, -4, 4.2, 8, 3.2, -90, Color3.fromRGB(44, 66, 78))
        plat(0, 12, 10, 5, 3.2, Color3.fromRGB(34, 56, 66))
        stairs(0, 18, 4.5, 5, 3.2, 7, 180, Color3.fromRGB(44, 66, 78))
        for i = 0, 3 do
            local a = (i / 4) * math.pi * 2 + math.pi * 0.25
            pillar(math.cos(a) * 20, math.sin(a) * 20, 0.9, height - 2, dark, i % 2 == 0 and accent or accent2)
        end
        for _, r in ipairs({ 9, 15 }) do
            cylYM(folder, "CoreFloorRing" .. r, { cx, 0.035, cz }, r * 2, 0.05, accent, { material = glowMat, transparency = 0.85, canCollide = false, canQuery = false, castShadow = false })
        end
        for _, c in ipairs({ { -10, 6 }, { 10, 6 }, { -8, -14 }, { 8, -14 }, { -20, 10 }, { 20, 10 } }) do
            cover(c[1], c[2], 2.6, 1.6, 1.0, Color3.fromRGB(30, 52, 62), accent2)
        end
    elseif mapId == "castle" then
        -- 모서리 성탑 4개 + 중앙 성채(계단·경사로) + 횃불 기둥 + 돌벽 엄폐
        for i, sg in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
            local tx, tz = R(sg[1] * (hx - 4.5), sg[2] * (hz - 4.5))
            cylYM(folder, "Tower" .. i, { tx, 4.5, tz }, 4.4, 9, Color3.fromRGB(96, 94, 104), { material = Enum.Material.Slate })
            cylYM(folder, "TowerTop" .. i, { tx, 9.6, tz }, 5.0, 1.2, Color3.fromRGB(74, 72, 84), { material = Enum.Material.Slate })
            cylYM(folder, "TowerRoof" .. i, { tx, 11.4, tz }, 4.4, 2.4, Color3.fromRGB(58, 48, 82), { material = Enum.Material.Slate })
            cylYM(folder, "TowerSpire" .. i, { tx, 13.3, tz }, 1.6, 1.8, Color3.fromRGB(74, 60, 104), { material = Enum.Material.Slate })
            local tl = boxM(folder, "TowerTorch" .. i, { tx, 10.5, tz - 2.4 }, { 0.4, 0.5, 0.4 }, Color3.fromRGB(255, 150, 60), { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            addPointLight(tl, Color3.fromRGB(255, 150, 70), 2.8, 24)
        end
        plat(0, -6, 11, 11, 3.2, Color3.fromRGB(88, 86, 98))
        stairs(0, 4, 5, 7, 3.2, 10, 0, Color3.fromRGB(80, 78, 92))
        ramp(-10, -6, 4.2, 8, 3.2, -90, Color3.fromRGB(80, 78, 92))
        ramp(10, -6, 4.2, 8, 3.2, 90, Color3.fromRGB(80, 78, 92))
        for _, p in ipairs({ { -10, -14 }, { 10, -14 }, { -12, 2 }, { 12, 2 } }) do
            pillar(p[1], p[2], 1.2, 6.5, Color3.fromRGB(86, 82, 94), Color3.fromRGB(255, 170, 80))
            addFireBrazier(folder, "CastleBrazier" .. tostring(p[1]) .. "_" .. tostring(p[2]), cx + p[1], cz + p[2], 6.5, 0.5)
        end
        for _, c in ipairs({ { -16, 8, 0 }, { 16, 8, 0 }, { -6, 12, 90 }, { 6, 12, 90 }, { 0, -18, 0 } }) do
            cover(c[1], c[2], 4.2, 2.2, 0.8, Color3.fromRGB(92, 90, 102), nil, c[3] or 0)
        end
        for _, b in ipairs({ { -18, -2 }, { 18, -2 }, { -8, 16 }, { 8, 16 } }) do
            cylYM(folder, "Barrel", { cx + b[1], 0.7, cz + b[2] }, 1.0, 1.4, Color3.fromRGB(104, 72, 40), { material = Enum.Material.Wood })
        end
    elseif mapId == "desert" then
        -- 계단식 피라미드 + 오벨리스크 4개 + 부러진 기둥 + 측면 모래 플랫폼 경사로
        plat(0, -13, 18, 14, 1.2, Color3.fromRGB(188, 152, 104))
        plat(0, -13, 12, 9, 2.4, Color3.fromRGB(198, 162, 112))
        plat(0, -13, 6, 5, 3.6, Color3.fromRGB(208, 172, 120))
        stairs(0, 2, 8, 9, 3.6, 12, 0, Color3.fromRGB(200, 166, 116))
        for i, p in ipairs({ { -13, -6 }, { 13, -6 }, { -13, -18 }, { 13, -18 } }) do
            local px, pz = R(p[1], p[2])
            boxM(folder, "Obelisk" .. i, { px, 4.5, pz }, { 1.7, 9, 1.7 }, Color3.fromRGB(196, 158, 106), { material = Enum.Material.Sandstone })
            boxM(folder, "ObeliskCap" .. i, { px, 9.25, pz }, { 1.0, 0.5, 1.0 }, Color3.fromRGB(255, 210, 92), { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            local ol = boxM(folder, "ObeliskTip" .. i, { px, 9.8, pz }, { 0.6, 0.6, 0.6 }, Color3.fromRGB(255, 230, 140), { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            addPointLight(ol, Color3.fromRGB(255, 210, 92), 2.4, 22)
        end
        for i, c in ipairs({ { 7, 5, 2.0, 4.6 }, { -7, 5, 2.0, 3.2 }, { 10, 12, 1.8, 2.6 }, { -10, 12, 2.0, 5.2 }, { 18, -14, 1.8, 3.4 }, { -18, -14, 1.8, 4.0 } }) do
            local px, pz = R(c[1], c[2])
            cylYM(folder, "BrokenColumn" .. i, { px, c[4] / 2, pz }, c[3], c[4], Color3.fromRGB(178, 144, 98), { material = Enum.Material.Sandstone })
            boxM(folder, "BrokenColumnTop" .. i, { px, c[4] + 0.15, pz }, { c[3] * 1.25, 0.3, c[3] * 1.25 }, Color3.fromRGB(188, 154, 108), { material = Enum.Material.Sandstone })
        end
        plat(-18, 2, 10, 10, 2.6, Color3.fromRGB(184, 148, 100))
        ramp(-18, 12, 4.5, 10, 2.6, 0, Color3.fromRGB(190, 154, 106))
        plat(18, 2, 10, 10, 2.6, Color3.fromRGB(184, 148, 100))
        ramp(18, 12, 4.5, 10, 2.6, 0, Color3.fromRGB(190, 154, 106))
    elseif mapId == "snow" then
        -- 벙커 2개(지붕 경사로) + 전망대(경사로·SpotLight) + 얼음 결정 랜드마크 + 얼음 바위 엄폐
        for i, b in ipairs({ { -13, -8 }, { 13, -6 } }) do
            local px, pz = R(b[1], b[2])
            boxM(folder, "Bunker" .. i, { px, 1.4, pz }, { 8, 2.8, 5 }, Color3.fromRGB(110, 128, 146), { material = Enum.Material.Concrete })
            rotBoxM(folder, "BunkerRoof" .. i, { px, 3.0, pz }, { 8.6, 0.4, 5.6 }, Color3.fromRGB(150, 170, 190), 6, 0, 0, { material = Enum.Material.Concrete })
            boxM(folder, "BunkerSlit" .. i, { px, 1.9, pz + 2.54 }, { 4.6, 0.3, 0.1 }, accent, { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
            ramp(b[1], b[2] + 7, 3.6, 6, 3.1, 0, Color3.fromRGB(140, 160, 180))
        end
        local tx, tz = R(hx - 8, -hz + 8)
        for _, sg in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
            boxM(folder, "TowerLeg", { tx + sg[1] * 2.0, 2.5, tz + sg[2] * 2.0 }, { 0.4, 5.0, 0.4 }, Color3.fromRGB(70, 84, 98), { material = Enum.Material.Metal })
        end
        boxM(folder, "TowerDeck", { tx, 5.15, tz }, { 5.2, 0.4, 5.2 }, Color3.fromRGB(96, 112, 128), { material = Enum.Material.Metal })
        for i, rg in ipairs({ { 0, -2.5, 5.2, 0.12 }, { 0, 2.5, 5.2, 0.12 }, { -2.5, 0, 0.12, 5.2 }, { 2.5, 0, 0.12, 5.2 } }) do
            boxM(folder, "TowerRail" .. i, { tx + rg[1], 5.9, tz + rg[2] }, { rg[3], 1.1, rg[4] }, Color3.fromRGB(150, 180, 200), { material = Enum.Material.Metal })
        end
        boxM(folder, "TowerRailGlow", { tx, 6.5, tz }, { 5.2, 0.1, 0.14 }, accent, { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        local lamp = boxM(folder, "TowerLamp", { tx, 8.6, tz }, { 0.5, 0.4, 0.5 }, Color3.fromRGB(220, 245, 255), { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        local sl = Instance.new("SpotLight")
        sl.Face = Enum.NormalId.Bottom
        sl.Angle = 70
        sl.Range = 42
        sl.Brightness = 4
        sl.Color = Color3.fromRGB(210, 240, 255)
        sl.Shadows = false
        sl.Parent = lamp
        ramp(hx - 8, -hz + 16, 3.6, 8, 5.3, 0, Color3.fromRGB(120, 140, 160))
        platformM(folder, "TowerLink", tx, tz + 5.0, 3.0, 4.0, 5.3, Color3.fromRGB(96, 112, 128), accent)
        local cx0, cz0 = R(0, -14)
        for i, c in ipairs({ { 0, 0, 9.5, 0, 0, 0 }, { -2.8, 0.5, 7.0, 0, 0, -16 }, { 2.8, 0.5, 7.5, 0, 0, 14 } }) do
            local p = rotBoxM(folder, "IceCrystal" .. i, { cx0 + c[1], c[3] / 2, cz0 + c[2] }, { 1.8, c[3], 1.8 }, Color3.fromRGB(140, 232, 255),
                c[4], c[5], c[6], { material = Enum.Material.Ice, transparency = 0.2, canCollide = i == 1 })
            if i == 1 then addPointLight(p, Color3.fromRGB(140, 232, 255), 3, 30) end
        end
        for i, r in ipairs({ { -8, 6, 2.6 }, { 8, 6, 3.0 }, { 0, 10, 2.2 }, { -18, 10, 2.4 }, { 18, 10, 2.8 } }) do
            local px, pz = R(r[1], r[2])
            makePart(folder, "IceRock" .. i, Vector3.new(r[3] * S, r[3] * 0.85 * S, r[3] * S), CFrame.new(px * S, r[3] * 0.42 * S, pz * S), Color3.fromRGB(168, 206, 232),
                { shape = Enum.PartType.Ball, material = Enum.Material.Ice })
        end
    elseif mapId == "rooftop" then
        -- 중앙 헬리패드(계단) + 물탱크 전망대(경사로) + 냉각기·덕트 엄폐 + 고가 통로 + 네온 광고판
        plat(0, -6, 11, 11, 2.2, Color3.fromRGB(56, 62, 74))
        stairs(0, 2, 5, 6, 2.2, 7, 0, Color3.fromRGB(70, 78, 92))
        cylYM(folder, "HelipadRing", { cx, 2.25, cz - 6 }, 7.4, 0.06, accent2, { material = glowMat, transparency = 0.45, canCollide = false, canQuery = false, castShadow = false })
        signAnchor(folder, "HelipadH", { cx, 2.5, cz - 6 }, "H", Color3.fromRGB(255, 255, 255), { width = 220, height = 220, maxDistance = 200, font = Enum.Font.GothamBlack, stroke = 0.8 })
        local tx, tz = R(-hx + 8, -hz + 10)
        for _, sg in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
            boxM(folder, "TankLeg", { tx + sg[1] * 1.8, 1.3, tz + sg[2] * 1.8 }, { 0.4, 2.6, 0.4 }, Color3.fromRGB(72, 80, 92), { material = Enum.Material.Metal })
        end
        cylYM(folder, "WaterTank", { tx, 4.2, tz }, 3.8, 3.2, Color3.fromRGB(96, 104, 118), { material = Enum.Material.Metal })
        cylYM(folder, "WaterTankTop", { tx, 6.0, tz }, 4.1, 0.4, Color3.fromRGB(120, 128, 142), { material = Enum.Material.Metal })
        boxM(folder, "TankNeon", { tx, 5.8, tz }, { 4.2, 0.1, 4.2 }, accent, { material = glowMat, canCollide = false, canQuery = false, castShadow = false })
        plat(-hx + 9, -hz + 16, 5.5, 5.5, 2.6, Color3.fromRGB(56, 62, 74))
        ramp(-hx + 9, -hz + 24, 3.4, 6, 2.6, 0, Color3.fromRGB(70, 78, 92))
        ramp(-hx + 9, -hz + 13.2, 3.4, 6, 2.8, 180, Color3.fromRGB(70, 78, 92))
        plat(hx - 10, 3, 6, 16, 3.4, Color3.fromRGB(56, 62, 74))
        ramp(hx - 10, 16, 3.6, 8, 3.4, 0, Color3.fromRGB(70, 78, 92))
        for i, ac in ipairs({ { -11, 8 }, { 11, 10 }, { -5, 12 }, { 6, 12 }, { -20, -2 }, { 20, -10 } }) do
            local px, pz = R(ac[1], ac[2])
            boxM(folder, "ACUnit" .. i, { px, 0.85, pz }, { 2.4, 1.7, 1.8 }, Color3.fromRGB(84, 92, 106), { material = Enum.Material.Metal })
            cylYM(folder, "ACFan" .. i, { px, 1.74, pz }, 1.3, 0.08, Color3.fromRGB(150, 170, 190), { material = Enum.Material.Metal, canCollide = false, canQuery = false })
        end
        boxM(folder, "Duct1", { cx - 8, 0.4, cz + 4 }, { 0.9, 0.8, 10 }, Color3.fromRGB(70, 78, 92), { material = Enum.Material.Metal })
        boxM(folder, "Duct2", { cx + 9, 0.4, cz - 12 }, { 9, 0.8, 0.9 }, Color3.fromRGB(70, 78, 92), { material = Enum.Material.Metal })
        signAnchor(folder, "NeonBillboard1", { cx, 8.6, cz + halfZ + 0.9 }, "NEO-TOKYO 2088", accent2, { width = 620, height = 96, maxDistance = 320 })
        signAnchor(folder, "NeonBillboard2", { cx, 8.6, cz - halfZ - 0.9 }, "SPACE FPS · ROOFTOP ARENA", accent, { width = 680, height = 84, maxDistance = 320 })
    end
end

-- 스토리 행성 아레나 — 행성 인덱스에 따라 4가지 입체 레이아웃을 돌려 쓴다 (행성 팔레트 그대로)
local function decorateStoryArena(folder, planet, pIdx, cx, cz, halfX, halfZ, height, accent, accent2, crateColor)
    local variant = pIdx % 4
    local dark = Color3.fromRGB(30, 34, 46)
    local function R(x, z) return cx + x, cz + z end
    local function cover(x, z, w, h, d, color, glow, yaw)
        local px, pz = R(x, z)
        local cf = CFrame.new(px * S, (h / 2) * S, pz * S) * CFrame.Angles(0, math.rad(yaw or 0), 0)
        makePart(folder, "StoryCover", Vector3.new(w * S, h * S, d * S), cf, color or crateColor, { material = Enum.Material.Metal })
        dressCover(folder, cf, w, h, d, color or crateColor, glow)
        if glow then
            makePart(folder, "StoryCoverGlow", Vector3.new(w * 0.7 * S, 0.07 * S, d * 0.7 * S), cf * CFrame.new(0, h * 0.5 + 0.04, 0), glow,
                { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        end
    end
    local function plat(x, z, w, d, top, color)
        local px, pz = R(x, z)
        platformM(folder, "StoryPlatform", px, pz, w, d, top, color or Color3.fromRGB(48, 56, 72), accent)
    end
    local function ramp(xLow, zLow, w, length, h, yaw, color)
        local px, pz = R(xLow, zLow)
        rampM(folder, "StoryRamp", px, pz, w, length, h, yaw or 0, color or Color3.fromRGB(56, 64, 80))
    end
    local function stairs(xLow, zLow, w, depth, h, steps, yaw, color)
        local px, pz = R(xLow, zLow)
        stairsM(folder, "StoryStairs", px, pz, w, depth, h, steps, yaw or 0, color or Color3.fromRGB(56, 64, 80))
    end
    local function lpillar(x, z, w, h, cap)
        local px, pz = R(x, z)
        boxM(folder, "StoryPillar", { px, h / 2, pz }, { w, h, w }, dark, { material = Enum.Material.Metal })
        local c = boxM(folder, "StoryPillarCap", { px, h + 0.15, pz }, { w * 1.35, 0.3, w * 1.35 }, cap or accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(c, cap or accent, 2.4, 20)
    end

    if variant == 0 then
        plat(-14, -8, 11, 14, 3.8); ramp(-14, 7, 4.2, 9, 3.8, 0)
        plat(14, -8, 11, 14, 3.8); ramp(14, 7, 4.2, 9, 3.8, 0)
        for _, p in ipairs({ { -5, -5 }, { 5, -5 }, { -5, 3 }, { 5, 3 } }) do lpillar(p[1], p[2], 1.0, height - 1, accent) end
        for _, c in ipairs({ { -18, -16 }, { 18, -16 }, { 0, -16 }, { -18, 9 }, { 18, 9 } }) do cover(c[1], c[2], 2.4, 2.2, 2.4, crateColor, accent2) end
    elseif variant == 1 then
        plat(0, -6, 12, 12, 3.0); stairs(0, 4, 5, 7, 3.0, 9, 0)
        for _, p in ipairs({ { -12, -12 }, { 12, -12 }, { -12, 4 }, { 12, 4 } }) do
            local px, pz = R(p[1], p[2])
            boxM(folder, "StoryObelisk", { px, 4.5, pz }, { 1.6, 9, 1.6 }, dark, { material = Enum.Material.Slate })
            local cap = boxM(folder, "StoryObeliskCap", { px, 9.2, pz }, { 0.9, 0.5, 0.9 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            addPointLight(cap, accent, 2.4, 22)
        end
        for _, c in ipairs({ { -17, -4 }, { 17, -4 }, { -7, 12 }, { 7, 12 } }) do cover(c[1], c[2], 2.8, 1.8, 1.2, crateColor, accent2) end
    elseif variant == 2 then
        plat(-9, -12, 16, 5, 3.6); plat(9, 8, 16, 5, 3.6)
        ramp(-18, -12, 4.0, 8, 3.6, -90)
        ramp(18, 8, 4.0, 8, 3.6, 90)
        lpillar(0, 0, 1.4, height, accent2)
        cylYM(folder, "StoryFloorRing", { cx, 0.04, cz }, 13, 0.05, accent, { material = Enum.Material.Neon, transparency = 0.8, canCollide = false, canQuery = false, castShadow = false })
        for _, c in ipairs({ { -15, 6 }, { 15, -10 }, { -4, -2 }, { 6, 14 }, { -14, -18 } }) do cover(c[1], c[2], 2.4, 2.0, 2.4, crateColor, accent) end
    else
        plat(-15, -12, 9, 9, 3.2); stairs(-15, -4, 4.0, 6, 3.2, 8, 0)
        plat(15, -12, 9, 9, 3.2); ramp(15, -2, 4.0, 8, 3.2, 0)
        plat(-15, 10, 9, 9, 3.2); ramp(-15, 18, 4.0, 8, 3.2, 180)
        plat(15, 10, 9, 9, 3.2); stairs(15, 18, 4.0, 6, 3.2, 8, 180)
        addFireBrazier(folder, "StoryBrazier1", cx - 5, cz - 8, 0, 0.8)
        addFireBrazier(folder, "StoryBrazier2", cx + 5, cz - 8, 0, 0.8)
        lpillar(0, -14, 1.1, height - 1, accent)
        lpillar(0, 2, 1.1, height - 1, accent2)
        for _, c in ipairs({ { -5, 6 }, { 5, 6 }, { 0, 12 }, { -8, -2 }, { 8, -2 } }) do cover(c[1], c[2], 2.2, 1.8, 2.2, crateColor, accent2) end
    end
end

-- ── 전투 아레나 7개 + 스토리 행성 아레나 24개 + 10-5 최종 보스 광장 1개 ────────────────────
local function buildArena(arenasFolder, index, id, title, pal, boundsX, boundsZ, mapId, pIdx, planet)
    local cx, cz = arenaCenter(index)
    local halfX = math.min(boundsX or 30, 30)
    local halfZ = math.min(boundsZ or 30, 30)
    local height = 12
    local folder = Instance.new("Folder")
    folder.Name = id
    folder.Parent = arenasFolder

    local floorColor = Color3.fromRGB(38, 46, 58)
    local wallColor = Color3.fromRGB(43, 51, 61)
    local accent = Color3.fromRGB(56, 232, 255)
    local accent2 = Color3.fromRGB(255, 45, 85)
    local crateColor = Color3.fromRGB(57, 66, 77)
    if pal then
        if pal.crate then floorColor = hexColor(pal.crate) end
        if pal.wall then wallColor = hexColor(pal.wall) end
        if pal.accent then accent = hexColor(pal.accent) end
        if pal.accent2 then accent2 = hexColor(pal.accent2) end
        if pal.metal then crateColor = hexColor(pal.metal) end
    end

    floorColor = floorColor:Lerp(Color3.fromRGB(150, 165, 190), 0.4) -- the palette colours alone render as black
    local w, d = halfX * 2 + 4, halfZ * 2 + 4
    local floor = boxM(folder, "ArenaFloor", { cx, -0.5, cz }, { w, 1.0, d }, floorColor, { material = Enum.Material.Concrete })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    -- 벽 4면 (높이 16m — 높은 플랫폼 위에서도 시야가 막히지 않게)
    local wallH = height + 4
    boxM(folder, "WallN", { cx, wallH / 2, cz - halfZ - 1.5 }, { w, wallH, 1.0 }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallS", { cx, wallH / 2, cz + halfZ + 1.5 }, { w, wallH, 1.0 }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallW", { cx - halfX - 1.5, wallH / 2, cz }, { 1.0, wallH, d }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallE", { cx + halfX + 1.5, wallH / 2, cz }, { 1.0, wallH, d }, wallColor, { material = Enum.Material.Metal })
    -- 네온 스트립 (벽 상단) + 모서리 기둥 + 조명 4개
    boxM(folder, "StripN", { cx, wallH - 1.2, cz - halfZ - 0.85 }, { w - 2, 0.16, 0.12 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripS", { cx, wallH - 1.2, cz + halfZ + 0.85 }, { w - 2, 0.16, 0.12 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    for i, sgn in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
        local lx, lz = cx + sgn[1] * (halfX + 0.4), cz + sgn[2] * (halfZ + 0.4)
        boxM(folder, "CornerPost" .. i, { lx, wallH / 2, lz }, { 1.4, wallH, 1.4 }, Color3.fromRGB(28, 36, 48), { material = Enum.Material.Metal })
        local lamp = boxM(folder, "ArenaLamp" .. i, { cx + sgn[1] * (halfX - 3), wallH - 2.2, cz + sgn[2] * (halfZ - 3) }, { 0.8, 0.2, 0.8 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(lamp, accent, 2.0, 48)
    end
    signAnchor(folder, "ArenaTitle", { cx, wallH - 0.5, cz + halfZ + 0.9 }, title or "", accent, { width = 560, height = 72, maxDistance = 320 })

    -- Lazy-load 생성 중 프레임 양보 — 껍데기(바닥·벽·조명) 다음에 데코를 이어 만든다
    task.wait()

    -- 입체 데코: 전투 맵 7종 전용 레이아웃 / 스토리 행성 4가지 순환 레이아웃
    if mapId then
        decorateArena(folder, mapId, cx, cz, halfX, halfZ, height, pal, accent, accent2, crateColor, wallColor)
    elseif planet then
        decorateStoryArena(folder, planet, pIdx or 0, cx, cz, halfX, halfZ, height, accent, accent2, crateColor)
    end
    task.wait()

    local spawn = { x = cx, z = cz + halfZ - 5, yaw = 0 }
    local zoneRec = { x0 = cx - halfX - 2, x1 = cx + halfX + 2, z0 = cz - halfZ - 2, z1 = cz + halfZ + 2, h = wallH }
    arenaZones[id] = zoneRec
    arenaZoneList[#arenaZoneList + 1] = { id = id, x0 = zoneRec.x0, x1 = zoneRec.x1, z0 = zoneRec.z0, z1 = zoneRec.z1, h = zoneRec.h }
    arenas[id] = { id = id, zone = id, cx = cx, cz = cz, halfX = halfX, halfZ = halfZ, height = wallH, spawn = spawn, title = title,
        spawnRing = math.min(20, halfX - 6), mapId = mapId }
end

-- ── 10-5 최종 보스 광장 — 오버로드 코어 (150m × 210m 대형 광장 · 거대 기둥 · 불꽃 화로 · 중앙 단상) ──
local FINAL_ARENA_CX = 0
local FINAL_ARENA_CZ = -560
local FINAL_ARENA_HALF_X = 75
local FINAL_ARENA_HALF_Z = 105

local function buildFinalArena(arenasFolder, planet)
    local id = "story_" .. planet.id
    local cx, cz = FINAL_ARENA_CX, FINAL_ARENA_CZ
    local halfX, halfZ = FINAL_ARENA_HALF_X, FINAL_ARENA_HALF_Z
    local height = 26
    local folder = Instance.new("Folder")
    folder.Name = id
    folder.Parent = arenasFolder

    local pal = planet.pal or {}
    local accent = hexColor(pal.accent or 0xff2d55)
    local accent2 = hexColor(pal.accent2 or 0x38e8ff)
    local floorColor = Color3.fromRGB(24, 14, 20)
    local wallColor = Color3.fromRGB(36, 22, 32)
    local dark = Color3.fromRGB(22, 16, 26)
    local w, d = halfX * 2 + 4, halfZ * 2 + 4

    local floor = boxM(folder, "ArenaFloor", { cx, -0.5, cz }, { w, 1.0, d }, floorColor, { material = Enum.Material.Slate })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    -- 벽 4면 (높이 26m) + 거대 버트레스
    boxM(folder, "WallN", { cx, height / 2, cz - halfZ - 1.5 }, { w, height, 1.5 }, wallColor, { material = Enum.Material.Slate })
    boxM(folder, "WallS", { cx, height / 2, cz + halfZ + 1.5 }, { w, height, 1.5 }, wallColor, { material = Enum.Material.Slate })
    boxM(folder, "WallW", { cx - halfX - 1.5, height / 2, cz }, { 1.5, height, d }, wallColor, { material = Enum.Material.Slate })
    boxM(folder, "WallE", { cx + halfX + 1.5, height / 2, cz }, { 1.5, height, d }, wallColor, { material = Enum.Material.Slate })
    boxM(folder, "StripN", { cx, height - 1.4, cz - halfZ - 0.7 }, { w - 4, 0.3, 0.16 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripS", { cx, height - 1.4, cz + halfZ + 0.7 }, { w - 4, 0.3, 0.16 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripW", { cx - halfX - 0.7, height - 1.4, cz }, { 0.16, 0.3, d - 4 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripE", { cx + halfX + 0.7, height - 1.4, cz }, { 0.16, 0.3, d - 4 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    for i = 0, 5 do
        for _, sx in ipairs({ -1, 1 }) do
            boxM(folder, "Buttress" .. i .. (sx < 0 and "W" or "E"), { cx + sx * (halfX + 2.6), height / 2, cz - halfZ + 18 + i * (halfZ * 2 - 36) / 5 }, { 2.4, height, 3.4 }, Color3.fromRGB(44, 28, 38), { material = Enum.Material.Slate })
        end
    end

    -- 바닥 네온 인레이 (동심원 3개 + 중앙 십자선)
    for i, r in ipairs({ 20, 44, 68 }) do
        cylYM(folder, "InlayRing" .. i, { cx, 0.04, cz }, r * 2, 0.05, i == 1 and accent or accent2, { material = Enum.Material.Neon, transparency = i == 1 and 0.55 or 0.8, canCollide = false, canQuery = false, castShadow = false })
    end
    boxM(folder, "InlayCrossX", { cx, 0.04, cz }, { halfX * 2 - 6, 0.05, 0.5 }, accent, { material = Enum.Material.Neon, transparency = 0.75, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "InlayCrossZ", { cx, 0.04, cz }, { 0.5, 0.05, halfZ * 2 - 6 }, accent, { material = Enum.Material.Neon, transparency = 0.75, canCollide = false, canQuery = false, castShadow = false })

    -- 중앙 단상 (3단 원형 · 각 0.15m) + 제단 석판 + 봉인 오벨리스크 4개
    cylYM(folder, "Dais1", { cx, 0.075, cz }, 32, 0.15, Color3.fromRGB(40, 24, 32), { material = Enum.Material.Slate })
    cylYM(folder, "Dais2", { cx, 0.225, cz }, 25, 0.15, Color3.fromRGB(48, 28, 38), { material = Enum.Material.Slate })
    cylYM(folder, "Dais3", { cx, 0.375, cz }, 18, 0.15, Color3.fromRGB(56, 32, 44), { material = Enum.Material.Slate })
    cylYM(folder, "DaisNeon", { cx, 0.46, cz }, 18.6, 0.05, accent, { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "AltarSlab", { cx, 0.95, cz - 22 }, { 9, 1.1, 4 }, Color3.fromRGB(30, 20, 28), { material = Enum.Material.Slate })
    boxM(folder, "AltarGlow", { cx, 1.55, cz - 22 }, { 6, 0.12, 1.4 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    for i, sg in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
        local px, pz = cx + sg[1] * 12, cz + sg[2] * 12
        boxM(folder, "SealObelisk" .. i, { px, 3.4, pz }, { 1.6, 6.2, 1.6 }, dark, { material = Enum.Material.Slate })
        local tip = boxM(folder, "SealObeliskTip" .. i, { px, 6.9, pz }, { 1.0, 0.8, 1.0 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        addPointLight(tip, accent, 2.8, 26)
    end

    -- 거대 기둥 8개 (지름 5m · 높이 25m · 양쪽 x = ±50) + 주두 + 붉은/시안 네온 링 + 조명
    local pillarZ = { -72, -36, 0, 36, 72 }
    for _, sx in ipairs({ -1, 1 }) do
        for i, pzOff in ipairs(pillarZ) do
            if (i % 2 == 1) or i == 1 or i == 5 then
                local px, pz = cx + sx * 50, cz + pzOff
                cylYM(folder, "GiantPillar" .. (sx < 0 and "W" or "E") .. i, { px, 12.5, pz }, 5.0, 25, Color3.fromRGB(40, 28, 38), { material = Enum.Material.Slate })
                cylYM(folder, "GiantPillarCap" .. (sx < 0 and "W" or "E") .. i, { px, 25.4, pz }, 6.4, 1.2, Color3.fromRGB(54, 36, 48), { material = Enum.Material.Slate })
                cylYM(folder, "GiantPillarRingA" .. (sx < 0 and "W" or "E") .. i, { px, 6.0, pz }, 5.5, 0.4, accent, { material = Enum.Material.Neon, transparency = 0.25, canCollide = false, canQuery = false, castShadow = false })
                cylYM(folder, "GiantPillarRingB" .. (sx < 0 and "W" or "E") .. i, { px, 17.0, pz }, 5.5, 0.4, accent2, { material = Enum.Material.Neon, transparency = 0.25, canCollide = false, canQuery = false, castShadow = false })
                local pl = boxM(folder, "GiantPillarLight" .. (sx < 0 and "W" or "E") .. i, { px, 20.5, pz }, { 0.9, 0.9, 0.9 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
                addPointLight(pl, accent, 3.2, 52)
            end
        end
    end

    task.wait() -- Lazy-load: 버트레스·인레이·단상 다음에 기둥·화로·관중석을 이어 만든다

    -- 불꽃 화로 10개 (광장 가장자리)
    local braziers = {
        { -30, -88 }, { 30, -88 }, { -62, -50 }, { 62, -50 }, { -62, 0 }, { 62, 0 },
        { -62, 50 }, { 62, 50 }, { -30, 88 }, { 30, 88 },
    }
    for i, bz in ipairs(braziers) do
        addFireBrazier(folder, "FinalBrazier" .. i, cx + bz[1], cz + bz[2], 0, 2.2)
    end

    -- 좌우 계단식 관중석 (3단 · 높이 2 / 4 / 6m) + 계단·경사로
    for _, sx in ipairs({ -1, 1 }) do
        local tag = sx < 0 and "W" or "E"
        for tier = 1, 3 do
            local top = tier * 2
            boxM(folder, "Stand" .. tag .. tier, { cx + sx * (60 + tier * 4), top / 2, cz }, { 8, top, 120 }, Color3.fromRGB(32, 22, 30), { material = Enum.Material.Slate })
            boxM(folder, "StandGlow" .. tag .. tier, { cx + sx * (60 + tier * 4 - 4.05), top + 0.04, cz }, { 0.14, 0.08, 120 }, tier % 2 == 1 and accent or accent2, { material = Enum.Material.Neon, transparency = 0.35, canCollide = false, canQuery = false, castShadow = false })
        end
        stairsM(folder, "StandStairs" .. tag, cx + sx * 76, cz + 66, 5, 10, 6, 12, sx < 0 and 90 or 0, Color3.fromRGB(46, 32, 42))
        rampM(folder, "StandRamp" .. tag, cx + sx * 76, cz - 66, 5, 10, 6, 180, Color3.fromRGB(46, 32, 42))
    end

    -- 입구 아치 (남쪽 스폰 뒤)
    for _, sx in ipairs({ -1, 1 }) do
        local tag = sx < 0 and "L" or "R"
        boxM(folder, "EntryPillar" .. tag, { cx + sx * 9, 9, cz + halfZ - 2 }, { 2.6, 18, 2.6 }, Color3.fromRGB(30, 20, 28), { material = Enum.Material.Slate })
        boxM(folder, "EntryNeon" .. tag, { cx + sx * 9, 9, cz + halfZ - 3.35 }, { 0.3, 16, 0.16 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    boxM(folder, "EntryLintel", { cx, 18.4, cz + halfZ - 2 }, { 21, 1.6, 2.8 }, Color3.fromRGB(36, 24, 32), { material = Enum.Material.Slate })
    boxM(folder, "EntryLintelGlow", { cx, 17.55, cz + halfZ - 3.4 }, { 16, 0.2, 0.16 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    task.wait() -- Lazy-load: 관중석·계단 다음에 입구 아치·간판을 이어 만든다
    signAnchor(folder, "FinalTitle", { cx, 21.4, cz + halfZ - 2 }, "10-5 · 오버로드 코어", accent, { width = 900, height = 110, maxDistance = 700 })
    signAnchor(folder, "FinalRule", { cx, 5.2, cz + halfZ - 7 }, "최종 보스 OVERLORD PRIME · 페이즈 1 HP 5880 → 페이즈 2 HP 25200", Color3.fromRGB(255, 220, 226), { width = 900, height = 56, maxDistance = 420, font = Enum.Font.GothamBold })

    local spawn = { x = cx, z = cz + halfZ - 12, yaw = 0 }
    local zoneRec = { x0 = cx - halfX - 2, x1 = cx + halfX + 2, z0 = cz - halfZ - 2, z1 = cz + halfZ + 2, h = height }
    arenaZones[id] = zoneRec
    arenaZoneList[#arenaZoneList + 1] = { id = id, x0 = zoneRec.x0, x1 = zoneRec.x1, z0 = zoneRec.z0, z1 = zoneRec.z1, h = zoneRec.h }
    arenas[id] = {
        id = id, zone = id, cx = cx, cz = cz, halfX = halfX, halfZ = halfZ, height = height,
        spawn = spawn, title = planet.nameKo, spawnRing = 30, final = true,
        widthM = halfX * 2, depthM = halfZ * 2,
    }
    return arenas[id]
end

-- 아레나 카탈로그 등록 — 서버 부팅 때는 파트를 만들지 않고 '목록(스펙)'만 만든다 (Lazy-load)
--   전투 맵 7종 + 스토리 행성 24개 + 10-5 최종 보스 광장 1개 = 32개 아레나
local function buildArenas()
    table.clear(arenaSpecs)
    table.clear(arenaOrder)
    for i, mp in ipairs(Modes.MAPS) do
        local id = "arena_" .. mp.id
        arenaSpecs[id] = { id = id, kind = "map", index = i - 1, mapId = mp.id, title = mp.name, pal = mp.pal, bounds = mp.bounds }
        arenaOrder[#arenaOrder + 1] = id
    end
    for pIdx, planet in ipairs(StoryData.PLANETS) do
        local id = "story_" .. planet.id
        local final = StoryData.isFinalPlanet(pIdx)
        arenaSpecs[id] = {
            id = id, kind = final and "final" or "story", index = #Modes.MAPS + pIdx - 1,
            pIdx = pIdx, planet = planet, title = planet.nameKo, pal = planet.pal, bounds = planet.bounds,
        }
        arenaOrder[#arenaOrder + 1] = id
    end
    return #arenaOrder
end

-- ── Lazy-load: 아레나 온디맨드 생성 (처음 입장할 때 딱 1번만 만들고 캐싱) ──────────────
local function normalizeArenaId(key)
    if type(key) ~= "string" or key == "" then return nil end
    if arenaSpecs[key] then return key end
    if arenaSpecs["arena_" .. key] then return "arena_" .. key end -- 맵 id 만 넘겨도 허용 (neon → arena_neon)
    if arenaSpecs["story_" .. key] then return "story_" .. key end -- 행성 id 만 넘겨도 허용
    return nil
end

-- Built arenas used to stay forever. Keep the ones in use plus the most recent idle ones, and destroy the rest.
local MAX_IDLE_ARENAS = 2
local arenaLastUsed = {} -- [id] = os.clock()
local function trimArenas(currentId)
    local inUse = { [currentId] = true }
    for _, player in ipairs(Players:GetPlayers()) do
        for _, attr in ipairs({ ATTRS.ArenaId, ATTRS.Zone }) do
            local id = player:GetAttribute(attr)
            if id then inUse[id] = true end
        end
    end
    local idle = {}
    for id in pairs(arenas) do
        if not inUse[id] and not buildingArenas[id] then idle[#idle + 1] = id end
    end
    table.sort(idle, function(a, b) return (arenaLastUsed[a] or 0) > (arenaLastUsed[b] or 0) end)
    for i = MAX_IDLE_ARENAS + 1, #idle do
        local id = idle[i]
        local folder = arenasRoot and arenasRoot:FindFirstChild(id)
        if folder then folder:Destroy() end
        arenas[id] = nil
        arenaZones[id] = nil
        arenaLastUsed[id] = nil
        for k = #arenaZoneList, 1, -1 do
            if arenaZoneList[k].id == id then table.remove(arenaZoneList, k) end
        end
    end
    for k = #holoSpinners, 1, -1 do
        local part = holoSpinners[k].part
        if not part or not part:IsDescendantOf(Workspace) then table.remove(holoSpinners, k) end
    end
end

local function ensureArena(key)
    local id = normalizeArenaId(key)
    if not id then return nil end
    arenaLastUsed[id] = os.clock()
    if arenas[id] then return arenas[id] end -- 이미 만든 아레나는 재사용 (캐시)
    -- 같은 아레나를 다른 스레드가 먼저 만들고 있으면 끝날 때까지 기다린다
    if buildingArenas[id] then
        local waited = 0
        while buildingArenas[id] and waited < 15 do
            task.wait(0.05)
            waited += 0.05
        end
        return arenas[id]
    end
    local spec = arenaSpecs[id]
    local root = arenasRoot
    if not root or not root.Parent then
        root = builtWorldFolder and builtWorldFolder:FindFirstChild("Arenas")
        if not root then
            root = Instance.new("Folder")
            root.Name = "Arenas"
            root.Parent = builtWorldFolder or Workspace:FindFirstChild(GameConfig.FOLDER_NAME) or Workspace
        end
        arenasRoot = root
    end
    buildingArenas[id] = true
    local ok, err = pcall(function()
        if spec.kind == "final" then
            buildFinalArena(root, spec.planet) -- 10-5 최종 보스: 150×210 대형 광장 (오버로드 코어)
        else
            buildArena(root, spec.index, id, spec.title, spec.pal, spec.bounds.x, spec.bounds.z, spec.mapId, spec.pIdx, spec.planet)
        end
    end)
    buildingArenas[id] = nil
    if not ok then
        warn("[MapBuilder] 아레나 생성 오류 (" .. tostring(id) .. "): " .. tostring(err))
        local broken = root:FindFirstChild(id)
        if broken then broken:Destroy() end
        arenas[id] = nil -- 다음 요청 때 다시 시도
        return nil
    end
    trimArenas(id)
    return arenas[id]
end

-- 스토리 행성 아레나 (행성 id 문자열 또는 pIdx 숫자) — Lazy-load
local function ensureStoryArena(ref)
    if type(ref) == "number" then
        local planet = StoryData.PLANETS[ref]
        if not planet then return nil end
        return ensureArena("story_" .. planet.id)
    end
    return ensureArena("story_" .. tostring(ref))
end

-- ────────────────────────────────────────────────────────────────────────────
--  대기실 부스 (상점 · 옷장 · 미션보드 · 순위표) — 양옆 벽면 대칭 배치
--    ※ 카운터·뒤판·홀로그램 엠블럼·간판·조명은 decorateLobby 가 양옆 벽(x=±13)에 대칭으로 만들고,
--      여기서는 부스 발판 명패(어떤 패널을 여는지)만 남겨 둔다.
-- ────────────────────────────────────────────────────────────────────────────
local function buildBooths(world)
    local lobby = world:FindFirstChild("Lobby")
    if not lobby then return end
    local folder = Instance.new("Folder")
    folder.Name = "Booths"
    folder.Parent = lobby
    for _, cfg in ipairs(GameConfig.PADS) do
        if cfg.panel and cfg.side then
            boxM(folder, "BoothBadge_" .. cfg.id, { cfg.x, 0.05, cfg.z }, { 1.6, 0.04, 0.5 }, cfg.color,
                { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })
        end
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  구역 판정 · 발판 순간이동
-- ────────────────────────────────────────────────────────────────────────────
local function pointInZone(zone, pos)
    local x = pos.X / S
    local y = pos.Y / S
    local z = pos.Z / S
    return x >= zone.x0 and x <= zone.x1 and z >= zone.z0 and z <= zone.z1 and y >= -5 and y <= (zone.h or 14) + 8
end

local function zoneAt(pos)
    for _, id in ipairs(ZONE_ORDER) do
        if pointInZone(ZONES[id], pos) then
            return id
        end
    end
    for _, az in ipairs(arenaZoneList) do
        if pointInZone(az, pos) then
            return az.id
        end
    end
    return nil
end

-- 목적지 스폰 (미터·yaw) — GameConfig.ZONES[target].spawn 또는 spawnKey 가 가리키는 지점
local function destinationFor(cfg)
    local Z = ZONES[cfg.target]
    if cfg.spawnKey and Z[cfg.spawnKey] then
        return Z[cfg.spawnKey]
    end
    return Z.spawn
end

local function pivotToSpawn(character, sp)
    local cf = CFrame.new(sp.x * S, SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0)
    character:PivotTo(cf)
    local root = character:FindFirstChild("HumanoidRootPart")
    if root then
        root.AssemblyLinearVelocity = Vector3.zero
        root.AssemblyAngularVelocity = Vector3.zero
    end
end

local function teleportByPad(player, character, cfg)
    -- 공용 공터 입장 조건: Lv.15+ (LOT_PUBLIC_MIN_LEVEL, index.html:41925) · 어드민 면제
    if cfg.target == "PublicLot" then
        if not GameConfig.isAdmin(player) then
            local Data = Kernel.get("Data")
            local profile = Data and Data.get(player)
            local minLv = ZONES.PublicLot.minLevel or 15
            if profile and profile.level < minLv then
                evToast:FireClient(player, { text = "공용 공터는 Lv." .. tostring(minLv) .. " 이상만 입장할 수 있습니다 (어드민 면제)", kind = "bad" })
                player:SetAttribute(ATTRS.PadCooldownUntil, os.clock() + GameConfig.PAD_COOLDOWN)
                return
            end
        end
    end
    local sp = destinationFor(cfg)
    pivotToSpawn(character, sp)
    player:SetAttribute(ATTRS.Zone, cfg.target)
    player:SetAttribute(ATTRS.PadCooldownUntil, os.clock() + GameConfig.PAD_COOLDOWN)
end

-- ────────────────────────────────────────────────────────────────────────────
--  월드 생성
-- ────────────────────────────────────────────────────────────────────────────
local function setupBaseplate()
    local baseplate = Workspace:FindFirstChild("Baseplate")
    if baseplate and baseplate:IsA("BasePart") then
        baseplate.Anchored = true
        -- 윗면을 우리 바닥(y=0) 아래(-1 stud)로 내려 겹치지 않게 한다
        baseplate.CFrame = CFrame.new(0, -1.5 - baseplate.Size.Y / 2, 0)
        baseplate.Color = Color3.fromRGB(24, 28, 34)
        baseplate.Material = Enum.Material.Concrete
        baseplate.TopSurface = Enum.SurfaceType.Smooth
    end
end

--  ※ 조명·대기·후처리(Lighting · Atmosphere · Bloom · ColorCorrection · SunRays · DepthOfField · Sky)와
--    로블록스 기본 카메라(Classic · 줌 0.5~28) 설정은 LightingService 가 맡는다 (프리셋을 Tween 으로 전환).
local function setupLighting()
    -- 기본 안전값만 남긴다 (LightingService 가 곧 프리셋으로 덮어쓴다)
    Lighting.GlobalShadows = true
end

-- ────────────────────────────────────────────────────────────────────────────
--  커뮤니티 & 명예의 전당 룸 (v7.52 로블록스 전용 별도 공간)
--    · 대기실 서쪽 포털(lobby-community, x=-13.2, z=2.5) → 텔레포트로 들어오는 웅장한 전용 홀
--    · 벽면 대형 3D SurfaceGui 보드: 글로벌 리더보드 6종(TOP 10) · 공지/패치노트 · 자유/피드백 게시판
--    · ProximityPrompt(태그 "CommunityPrompt") → UIController 커뮤니티 패널 (글쓰기 · 크게 보기)
--    · 내용 갱신은 CommunityService 가 TextLabel 이름(LB_<key>_<r>, Ann_*, Post_*)으로 채운다
-- ────────────────────────────────────────────────────────────────────────────
local function makeBoardSurface(boardPart, face, canvasW, canvasH)
    local sg = Instance.new("SurfaceGui")
    sg.Name = "BoardSurface"
    sg.Face = face
    sg.CanvasSize = Vector2.new(canvasW, canvasH)
    sg.AlwaysOnTop = false
    sg.LightInfluence = 0
    sg.Brightness = 1.15
    sg.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
    sg.Parent = boardPart
    local bg = Instance.new("Frame")
    bg.Name = "BoardBG"
    bg.Size = UDim2.fromScale(1, 1)
    bg.BackgroundColor3 = Color3.fromRGB(8, 13, 22)
    bg.BorderSizePixel = 0
    bg.Parent = sg
    local stroke = Instance.new("UIStroke")
    stroke.Color = Color3.fromRGB(120, 200, 255)
    stroke.Thickness = 3
    stroke.Transparency = 0.2
    stroke.Parent = bg
    return sg, bg
end

local function boardLabel(parent, name, text, sizePx, posPx, sizeFont, color, widthPx, heightPx)
    local l = Instance.new("TextLabel")
    l.Name = name
    l.Text = text
    l.BackgroundTransparency = 1
    l.Font = Enum.Font.GothamBold
    l.TextSize = sizeFont or 15
    l.TextColor3 = color or Color3.fromRGB(235, 244, 252)
    l.TextXAlignment = Enum.TextXAlignment.Left
    l.TextTruncate = Enum.TextTruncate.AtEnd
    l.Size = UDim2.fromOffset(widthPx, heightPx or 24)
    l.Position = UDim2.fromOffset(posPx[1], posPx[2])
    l.Parent = parent
    return l
end

local function attachCommunityPrompt(boardPart, actionText, objectText, tab)
    local prompt = Instance.new("ProximityPrompt")
    prompt.Name = "CommunityPrompt_" .. tab
    prompt.ActionText = actionText
    prompt.ObjectText = objectText
    prompt.KeyboardKeyCode = Enum.KeyCode.E
    prompt.GamepadKeyCode = Enum.KeyCode.ButtonX
    prompt.HoldDuration = 0
    prompt.MaxActivationDistance = 14
    prompt.RequiresLineOfSight = false
    prompt:SetAttribute("CommunityTab", tab)
    prompt.Parent = boardPart
    CollectionService:AddTag(prompt, "CommunityPrompt")
    return prompt
end

local function buildCommunityRoom(world)
    local Z = GameConfig.ZONES.Community
    local folder = Instance.new("Folder")
    folder.Name = "Community"
    folder.Parent = world
    local cx, cz = (Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2 -- -35, 2
    local w, d, h = (Z.x1 - Z.x0) + 4, (Z.z1 - Z.z0) + 4, Z.h
    local accent, accent2 = Z.accent, Z.accent2
    local gold = accent
    local dark = Color3.fromRGB(20, 24, 34)
    local marble = Color3.fromRGB(46, 52, 66)

    -- 바닥 (대리석) + 광택 aisles + ZoneFloor 태그
    local floor = boxM(folder, "CommunityFloor", { cx, -0.5, cz }, { w, 1.0, d }, marble, { material = Enum.Material.Marble })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    boxM(folder, "AisleCenter", { cx, 0.03, cz }, { 3.2, 0.05, 24 }, accent, { material = Enum.Material.Neon, transparency = 0.72, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "AisleCross", { cx, 0.035, cz - 4 }, { 18, 0.05, 1.6 }, accent2, { material = Enum.Material.Neon, transparency = 0.75, canCollide = false, canQuery = false, castShadow = false })
    local fring = cylYM(folder, "HallEmblem", { cx, 0.04, cz - 4 }, 10, 0.05, gold, { material = Enum.Material.Neon, transparency = 0.75, canCollide = false, canQuery = false, castShadow = false })
    cylYM(folder, "HallEmblem2", { cx, 0.045, cz - 4 }, 5, 0.055, accent2, { material = Enum.Material.Neon, transparency = 0.7, canCollide = false, canQuery = false, castShadow = false })

    -- 벽 4면 + 천장 + 네온 트림 (어두운 메탈)
    local wallCol = Z.wallColor
    boxM(folder, "WallN", { cx, h / 2, Z.z0 - 0.5 }, { w, h, 1.0 }, wallCol, { material = Enum.Material.Metal })
    boxM(folder, "WallS", { cx, h / 2, Z.z1 + 0.5 }, { w, h, 1.0 }, wallCol, { material = Enum.Material.Metal })
    boxM(folder, "WallW", { Z.x0 - 0.5, h / 2, cz }, { 1.0, h, d }, wallCol, { material = Enum.Material.Metal })
    boxM(folder, "WallE", { Z.x1 + 0.5, h / 2, cz }, { 1.0, h, d }, wallCol, { material = Enum.Material.Metal })
    boxM(folder, "Ceiling", { cx, h + 0.3, cz }, { w, 0.6, d }, Z.ceilColor, { material = Enum.Material.Metal })
    boxM(folder, "TrimN", { cx, h - 0.5, Z.z0 + 0.1 }, { w - 2, 0.14, 0.1 }, gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "TrimS", { cx, h - 0.5, Z.z1 - 0.1 }, { w - 2, 0.14, 0.1 }, gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "TrimW", { Z.x0 + 0.1, h - 0.5, cz }, { 0.1, 0.14, d - 2 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    -- 기둥 4개 (금색 주두) + 반원 아치 리브 2개
    for i, pz in ipairs({ -6, 2.5, 11 }) do
        for _, sx in ipairs({ -7.5, 7.5 }) do
            boxM(folder, "HallPillar" .. i .. (sx < 0 and "L" or "R"), { cx + sx, h / 2, pz }, { 0.8, h, 0.8 }, Color3.fromRGB(34, 40, 54), { material = Enum.Material.Marble })
            local cap = boxM(folder, "HallPillarCap" .. i .. (sx < 0 and "L" or "R"), { cx + sx, h - 0.4, pz }, { 1.2, 0.3, 1.2 }, gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            addPointLight(cap, i == 2 and gold or accent2, 2.2, 22)
        end
        for s = 0, 6 do
            local t = (s / 6 - 0.5) * math.pi
            rotBoxM(folder, "HallArch" .. i .. "_" .. s, { cx + math.sin(t) * 7.5, h - 2.4 + math.cos(t) * 1.6, pz }, { 2.4, 0.3, 0.5 }, Color3.fromRGB(34, 40, 54),
                0, 0, math.deg(-t), { material = Enum.Material.Metal, canCollide = false, canQuery = false })
        end
    end
    -- SpotLight 6개 (보드·트로피 조명)
    for i, sp in ipairs({ { cx - 4, -4, gold }, { cx + 4, -4, gold }, { cx - 6, 6, accent2 }, { cx + 6, 6, accent2 }, { cx, cz - 9.5, Color3.fromRGB(120, 235, 255) }, { cx, cz + 12, gold } }) do
        local lamp = boxM(folder, "HallSpot" .. i, { sp[1], h - 0.8, sp[2] }, { 0.55, 0.16, 0.55 }, sp[3], { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        local sl = Instance.new("SpotLight")
        sl.Face = Enum.NormalId.Bottom
        sl.Angle = 62
        sl.Range = 34
        sl.Brightness = 3.4
        sl.Color = sp[3]
        sl.Shadows = false
        sl.Parent = lamp
    end

    -- 동쪽 입구 포털 아치 (홀 안쪽 벽 z=2.5 · 대기실에서 텔레포트로 도착하는 지점)
    local pz = 2.5
    for _, sz in ipairs({ -2.4, 2.4 }) do
        boxM(folder, "PortalPillar" .. (sz < 0 and "A" or "B"), { Z.x1 - 0.7, 3.1, pz + sz }, { 1.0, 6.2, 0.9 }, dark, { material = Enum.Material.Metal })
        boxM(folder, "PortalNeon" .. (sz < 0 and "A" or "B"), { Z.x1 - 1.22, 3.1, pz + sz * 0.86 }, { 0.1, 5.6, 0.14 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    boxM(folder, "PortalLintel", { Z.x1 - 0.7, 6.35, pz }, { 1.2, 0.7, 5.8 }, dark, { material = Enum.Material.Metal })
    boxM(folder, "PortalLintelGlow", { Z.x1 - 1.25, 5.95, pz }, { 0.1, 0.14, 4.6 }, gold, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    signAnchor(folder, "PortalTitle", { Z.x1 - 1.5, 7.1, pz }, "커뮤니티 & 명예의 전당", gold, { width = 620, height = 84, maxDistance = 220 })
    local portalRing = makePart(folder, "PortalRing", Vector3.new(0.14 * S, 5.0 * S, 5.0 * S),
        CFrame.new((Z.x1 - 1.1) * S, 0.05 * S, pz * S) * CFrame.Angles(0, 0, math.rad(90)), accent2,
        { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, canTouch = false, castShadow = false, shape = Enum.PartType.Cylinder })
    addHolo(portalRing, 0.5, 0.6)
    addPointLight(portalRing, accent2, 2.8, 24)

    -- 중앙 트로피 · 홀로그램 장식 (회전 금빛 트로피 + 링)
    local tx, tz = cx, cz - 4
    cylYM(folder, "TrophyBase", { tx, 0.35, tz }, 3.2, 0.7, Color3.fromRGB(36, 42, 58), { material = Enum.Material.Marble })
    cylYM(folder, "TrophyBaseGlow", { tx, 0.72, tz }, 2.6, 0.06, gold, { material = Enum.Material.Neon, transparency = 0.4, canCollide = false, canQuery = false, castShadow = false })
    cylYM(folder, "TrophyPillar", { tx, 1.5, tz }, 1.3, 1.5, Color3.fromRGB(46, 52, 70), { material = Enum.Material.Marble })
    local cup = boxM(folder, "HoloTrophyCup", { tx, 3.1, tz }, { 1.3, 1.3, 0.8 }, gold, { material = Enum.Material.Neon, transparency = 0.25, canCollide = false, canQuery = false, castShadow = false })
    local stem = boxM(folder, "HoloTrophyStem", { tx, 2.35, tz }, { 0.3, 0.6, 0.3 }, gold, { material = Enum.Material.Neon, transparency = 0.3, canCollide = false, canQuery = false, castShadow = false })
    local crown = boxM(folder, "HoloTrophyCrown", { tx, 4.1, tz }, { 0.6, 0.5, 0.4 }, Color3.fromRGB(255, 238, 170), { material = Enum.Material.Neon, transparency = 0.15, canCollide = false, canQuery = false, castShadow = false })
    local pivot = Vector3.new(tx * S, 3.2 * S, tz * S)
    for _, pt in ipairs({ cup, stem, crown }) do
        holoSpinners[#holoSpinners + 1] = { part = pt, base = pt.CFrame, pivot = pivot, speed = 0.7, phase = 0 }
    end
    addPointLight(cup, gold, 3.4, 26)
    local halo = makePart(folder, "HoloTrophyRing", Vector3.new(0.12 * S, 4.4 * S, 4.4 * S), CFrame.new(pivot) * CFrame.Angles(0, 0, math.rad(90)), gold,
        { material = Enum.Material.Neon, transparency = 0.45, canCollide = false, canQuery = false, canTouch = false, castShadow = false, shape = Enum.PartType.Cylinder })
    addHolo(halo, -0.4, 1.0, true)
    signAnchor(folder, "TrophyTitle", { tx, 4.9, tz }, "HALL OF FAME", gold, { width = 360, height = 54, maxDistance = 200 })

    -- ── 보드 3면 ─────────────────────────────────────────────────────────────────────
    local boards = Instance.new("Folder")
    boards.Name = "Boards"
    boards.Parent = folder

    -- ① 글로벌 리더보드 6종 (서쪽 벽 · TOP 10 · 1·2·3위 금/은/동)
    local lbBoard = boxM(boards, "LeaderboardBoard", { Z.x0 + 0.35, 4.3, cz }, { 0.3, 5.6, 21.0 }, Color3.fromRGB(10, 16, 26), { material = Enum.Material.Metal, canCollide = false })
    local lbSg, lbBg = makeBoardSurface(lbBoard, Enum.NormalId.Right, 1260, 600)
    lbBg.BackgroundColor3 = Color3.fromRGB(8, 13, 22)
    boardLabel(lbBg, "LB_Header", "🏆  명예의 전당  ·  GLOBAL TOP 10", 30, { 24, 12 }, 30, gold, 900, 40)
    boardLabel(lbBg, "LB_Sub", "서버 시작 · 90초마다 갱신 · TOP 10", 16, { 900, 22 }, 16, Color3.fromRGB(150, 180, 210), 320, 24)
    local colW = 200
    for i, d in ipairs(Z.leaderboardKeys or { "Level", "TotalKills", "BattleWins", "BestWave", "StoryClears", "Coins" }) do
        local x0 = 14 + (i - 1) * (colW + 6)
        local colBg = Instance.new("Frame")
        colBg.Name = "LB_Col_" .. d
        colBg.BackgroundColor3 = Color3.fromRGB(14, 22, 36)
        colBg.BackgroundTransparency = 0.15
        colBg.BorderSizePixel = 0
        colBg.Size = UDim2.fromOffset(colW, 520)
        colBg.Position = UDim2.fromOffset(x0, 62)
        colBg.Parent = lbBg
        local cc = Instance.new("UICorner"); cc.CornerRadius = UDim.new(0, 8); cc.Parent = colBg
        boardLabel(colBg, "LB_Title_" .. d, d, 19, { 8, 6 }, 19, Color3.fromRGB(120, 235, 255), colW - 14, 26)
        for r = 1, 10 do
            local rc = (r == 1 and Color3.fromRGB(255, 207, 92)) or (r == 2 and Color3.fromRGB(206, 216, 228)) or (r == 3 and Color3.fromRGB(214, 144, 92)) or Color3.fromRGB(214, 228, 240)
            boardLabel(colBg, string.format("LB_%s_%d", d, r), string.format("#%d  —", r), 14, { 8, 34 + (r - 1) * 45 }, 14, rc, colW - 14, 22)
        end
    end
    attachCommunityPrompt(lbBoard, "명예의 전당 크게 보기", "글로벌 리더보드 6종", "leaderboards")
    signAnchor(folder, "LBSign", { Z.x0 + 1.0, 7.45, cz }, "🏆 GLOBAL LEADERBOARD · 6 CATEGORIES · TOP 10", gold, { width = 900, height = 60, maxDistance = 260 })

    -- ② 공지 / 패치노트 보드 (북쪽 벽 · 어드민 si9maz 전용 작성)
    local annBoard = boxM(boards, "AnnouncementBoard", { cx, 3.9, Z.z0 + 0.35 }, { 11.5, 4.0, 0.3 }, Color3.fromRGB(10, 16, 26), { material = Enum.Material.Metal, canCollide = false })
    local annSg, annBg = makeBoardSurface(annBoard, Enum.NormalId.Back, 920, 320)
    annBg.BackgroundColor3 = Color3.fromRGB(10, 14, 24)
    boardLabel(annBg, "Ann_Header", "📢  공지 · 패치노트  (어드민 si9maz 전용 작성)", 22, { 16, 8 }, 22, gold, 860, 30)
    for i = 1, 5 do
        local y0 = 44 + (i - 1) * 54
        boardLabel(annBg, "Ann_Title_" .. i, "", 15, { 16, y0 }, 15, Color3.fromRGB(120, 235, 255), 860, 20)
        boardLabel(annBg, "Ann_Body_" .. i, "", 14, { 16, y0 + 20 }, 14, Color3.fromRGB(220, 232, 244), 870, 30)
    end
    attachCommunityPrompt(annBoard, "공지 · 패치노트 보기", "공지 보드", "announcements")
    signAnchor(folder, "AnnSign", { cx, 6.35, Z.z0 + 1.0 }, "📢 공지 · 패치노트", gold, { width = 480, height = 64, maxDistance = 220 })

    -- ③ 자유 / 피드백 게시판 (남쪽 벽 · 모든 유저 작성 · TextService 필터링 · 120자 · 30초 쿨타임)
    local postBoard = boxM(boards, "PostBoard", { cx, 3.9, Z.z1 - 0.35 }, { 11.5, 4.0, 0.3 }, Color3.fromRGB(10, 16, 26), { material = Enum.Material.Metal, canCollide = false })
    local postSg, postBg = makeBoardSurface(postBoard, Enum.NormalId.Front, 920, 320)
    postBg.BackgroundColor3 = Color3.fromRGB(10, 16, 22)
    boardLabel(postBg, "Post_Header", "💬  자유 · 피드백 게시판  (누구나 작성 · 120자 · 안전 필터 적용)", 21, { 16, 8 }, 21, Color3.fromRGB(120, 255, 170), 880, 28)
    for i = 1, 6 do
        boardLabel(postBg, "Post_" .. i, "", 15, { 16, 46 + (i - 1) * 44 }, 15, Color3.fromRGB(224, 236, 248), 880, 26)
    end
    attachCommunityPrompt(postBoard, "게시판 글쓰기 · 보기", "자유 · 피드백 게시판", "posts")
    signAnchor(folder, "PostSign", { cx, 6.35, Z.z1 - 1.0 }, "💬 자유 · 피드백 게시판", Color3.fromRGB(120, 255, 170), { width = 480, height = 64, maxDistance = 220 })

    -- 안내 표지판 (입구 근처)
    signAnchor(folder, "CommGuide", { Z.x1 - 1.6, 4.3, pz - 4.2 },
        '서쪽 벽  🏆 명예의 전당 TOP 10     ·     북쪽 벽  📢 공지 · 패치노트     ·     남쪽 벽  💬 자유 · 피드백 게시판',
        Color3.fromRGB(220, 236, 250), { width = 900, height = 52, maxDistance = 240 })

    local zoneRec = { x0 = Z.x0 - 2, x1 = Z.x1 + 2, z0 = Z.z0 - 2, z1 = Z.z1 + 2, h = h }
    arenaZones["Community"] = zoneRec
    arenaZoneList[#arenaZoneList + 1] = { id = "Community", x0 = zoneRec.x0, x1 = zoneRec.x1, z0 = zoneRec.z0, z1 = zoneRec.z1, h = h }
    return folder
end

local function buildWorld()
    local old = Workspace:FindFirstChild(GameConfig.FOLDER_NAME)
    if old then
        old:Destroy()
    end
    local world = Instance.new("Folder")
    world.Name = GameConfig.FOLDER_NAME
    world.Parent = Workspace
    builtWorldFolder = world

    -- ── 초고속 부팅: 대기실 · 사격장 · 공터 2곳 · 커뮤니티 룸만 즉시 생성 ─────────────────
    --    (전투 아레나 7종 · 스토리 행성 25개 · 10-5 대형 광장은 ensureArena 로 Lazy-load)
    --    단계마다 task.wait() 로 양보해 서버가 한 프레임에 멈추지 않게 한다.
    buildLobby(world)
    task.wait()
    buildTraining(world)
    task.wait()
    buildPublicLot(world)
    task.wait()
    buildPrivateLot(world)
    task.wait()
    buildBooths(world)
    task.wait()
    buildCommunityRoom(world) -- 커뮤니티 & 명예의 전당 룸 (별도 전용 홀 · SurfaceGui 보드 + ProximityPrompt)
    task.wait()

    arenasRoot = Instance.new("Folder")
    arenasRoot.Name = "Arenas"
    arenasRoot.Parent = world
    buildArenas() -- 부팅 때는 아레나 '목록(스펙)'만 등록 — 파트는 처음 입장할 때 ensureArena 가 만든다

    local padsFolder = Instance.new("Folder")
    padsFolder.Name = "Pads"
    padsFolder.Parent = world
    for _, cfg in ipairs(GameConfig.PADS) do
        makePad(padsFolder, cfg)
    end

    world:SetAttribute(ATTRS.Built, true)
    return world
end

local function buildWorldSafe()
    local ok, res = pcall(buildWorld)
    if not ok then
        warn("[MapBuilder] 월드 생성 오류: " .. tostring(res))
        return Workspace:FindFirstChild(GameConfig.FOLDER_NAME)
    end
    return res
end

-- ────────────────────────────────────────────────────────────────────────────
--  메인
-- ────────────────────────────────────────────────────────────────────────────
setupBaseplate()
setupLighting()
local builtWorld = buildWorldSafe()

-- World 서비스: ModeService 가 아레나 정보를 읽는다
local WorldSvc = {}
function WorldSvc.arena(id)
    return arenas[id]
end
function WorldSvc.arenas()
    return arenas
end
function WorldSvc.ensureArena(key)
    return ensureArena(key) -- Lazy-load: 처음 부를 때만 생성 → 캐시로 재사용
end
function WorldSvc.ensureStoryArena(ref)
    return ensureStoryArena(ref) -- Lazy-load: 스토리 행성 아레나 (planetId 또는 pIdx)
end
function WorldSvc.arenaBuilt(id)
    return arenas[id] ~= nil
end
function WorldSvc.arenaSpecs()
    return arenaSpecs
end
function WorldSvc.zoneAt(pos)
    return zoneAt(pos)
end
Kernel.provide("World", WorldSvc)

-- 플레이어가 처음 들어오면 구역을 한 번 정해 둔다 (CombatService 와 같은 속성 이름 사용)
local function refreshZone(player, character)
    local root = character:FindFirstChild("HumanoidRootPart")
    if root then
        local z = zoneAt(root.Position)
        if z then
            player:SetAttribute(ATTRS.Zone, z)
        end
    end
end

local function onCharacter(player, character)
    task.defer(function()
        local root = character:WaitForChild("HumanoidRootPart", 5)
        if root then
            refreshZone(player, character)
        end
    end)
end

Players.PlayerAdded:Connect(function(player)
    player.CharacterAdded:Connect(function(character)
        onCharacter(player, character)
    end)
    if player.Character then
        onCharacter(player, player.Character)
    end
end)
for _, player in ipairs(Players:GetPlayers()) do
    player.CharacterAdded:Connect(function(character)
        onCharacter(player, character)
    end)
    if player.Character then
        onCharacter(player, player.Character)
    end
end

task.spawn(function()
    while true do
        task.wait(GameConfig.PAD_SCAN_INTERVAL)
        local now = os.clock()
        for _, player in ipairs(Players:GetPlayers()) do
            local character = player.Character
            local humanoid = character and character:FindFirstChildOfClass("Humanoid")
            local root = character and character:FindFirstChild("HumanoidRootPart")
            if character and humanoid and root and humanoid.Health > 0 then
                local pos = root.Position
                local zoneId = zoneAt(pos)
                if zoneId and player:GetAttribute(ATTRS.Zone) ~= zoneId then
                    player:SetAttribute(ATTRS.Zone, zoneId)
                end
                local currentZone = player:GetAttribute(ATTRS.Zone)
                local cooldownUntil = player:GetAttribute(ATTRS.PadCooldownUntil) or 0
                if currentZone and now >= cooldownUntil then
                    for _, entry in ipairs(pads) do
                        local cfg = entry.cfg
                        if cfg.zone == currentZone then
                            local dx = pos.X - cfg.x * S
                            local dz = pos.Z - cfg.z * S
                            local dist = math.sqrt(dx * dx + dz * dz)
                            if dist <= cfg.r * S and math.abs(pos.Y) <= 6 * S then
                                if cfg.panel then
                                    -- 부스 발판: UIController 가 패널을 연다 (UiEvent + RequestPanel 속성)
                                    player:SetAttribute(ATTRS.RequestNonce, (player:GetAttribute(ATTRS.RequestNonce) or 0) + 1)
                                    player:SetAttribute(ATTRS.RequestPanel, cfg.panel)
                                    player:SetAttribute(ATTRS.PadCooldownUntil, now + GameConfig.PAD_COOLDOWN)
                                    evUiEvent:FireClient(player, { panel = cfg.panel })
                                elseif cfg.mode then
                                    -- 모드 발판: ModeService 가 해당 모드 아레나로 보낸다 (RequestMode 속성)
                                    player:SetAttribute(ATTRS.RequestNonce, (player:GetAttribute(ATTRS.RequestNonce) or 0) + 1)
                                    player:SetAttribute(ATTRS.RequestMode, cfg.mode)
                                    player:SetAttribute(ATTRS.PadCooldownUntil, now + GameConfig.PAD_COOLDOWN)
                                else
                                    teleportByPad(player, character, cfg)
                                end
                                break
                            end
                        end
                    end
                end
            end
        end
    end
end)

-- 대기실 홀로그램 회전 (출격 포털 링 · 부스 엠블럼 · 발판 할로 · 코어 링) — 가벼운 CFrame 갱신
--   v7.53 최적화: 30Hz → 20Hz 로 낮춰 프레임 여유를 남긴다 (시각 차이 없음)
task.spawn(function()
    local t0 = os.clock()
    while true do
        task.wait(0.05)
        if #holoSpinners > 0 then
            local t = os.clock() - t0
            for i = 1, #holoSpinners do
                local h = holoSpinners[i]
                if h.part and h.part.Parent then
                    local ang = t * (h.speed or 0.8) + (h.phase or 0)
                    if h.pivot then
                        local rel = h.base - h.pivot
                        h.part.CFrame = CFrame.new(h.pivot) * CFrame.Angles(0, ang, 0) * rel
                    else
                        -- 눕힌 원판(축 X)을 자기 로컬 Y 로 돌리면 동전처럼 바닥을 뚫고 뒤집힌다 → 세로축으로 제자리 회전
                        --   tumble 은 공중에 뜬 자이로 링(에너지 코어 · 트로피)에만 쓴다
                        if h.tumble then
                            h.part.CFrame = h.base * CFrame.Angles(0, ang, 0)
                        else
                            h.part.CFrame = CFrame.new(h.base.Position) * CFrame.Angles(0, ang, 0) * h.base.Rotation
                        end
                    end
                end
            end
        end
    end
end)
