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
    o.shape = Enum.Shape.Cylinder
    return makePart(parent, name, Vector3.new(heightM * S, diameterM * S, diameterM * S), cf, color, o)
end

-- 납작한 원반(축 = X, YZ 평면의 원): 원본의 벽면 과녁·원판용. 중심(미터), 지름(미터), 두께(미터)
local function discXM(parent, name, centerM, diameterM, thicknessM, color, opts)
    local cf = CFrame.new(centerM[1] * S, centerM[2] * S, centerM[3] * S)
    local o = table.clone(opts or {})
    o.shape = Enum.Shape.Cylinder
    return makePart(parent, name, Vector3.new(thicknessM * S, diameterM * S, diameterM * S), cf, color, o)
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
    gui.Size = UDim2.fromOffset(opts.width or 360, opts.height or 90)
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
    boxM(folder, "WallNorthL", { (Z.x0 + nd.x0) / 2 - 0.15, Z.h / 2, Z.z0 }, { (nd.x0 - Z.x0) + 0.3, Z.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallNorthR", { (nd.x1 + Z.x1) / 2 + 0.15, Z.h / 2, Z.z0 }, { (Z.x1 - nd.x1) + 0.3, Z.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "WallNorthTop", { 0, (Z.h + nd.h) / 2, Z.z0 }, { (nd.x1 - nd.x0) + 0.32, Z.h - nd.h, 0.5 }, Z.wallColor, { material = wallMat })
    boxM(folder, "DoorNorthClosed", { 0, nd.h / 2, Z.z0 + 0.32 }, { nd.x1 - nd.x0, nd.h, 0.12 }, Z.doorNorth,
        { canCollide = false, canQuery = false, transparency = 0.55 })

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
    signAnchor(folder, "SignSpaceFPS", { 0, 6.9, Z.z1 - 0.9 }, "SPACE FPS", Z.accent, { width = 620, height = 120 })
    signAnchor(folder, "SignTraining", { Z.x1 - 0.9, 6.9, 2 }, "TRAINING", Z.accent, { width = 360, height = 80 })
    signAnchor(folder, "SignWeapons", { Z.x0 + 0.9, 6.6, 2 }, "WEAPONS", Z.doorWest, { width = 360, height = 80 })
    signAnchor(folder, "SignDuels", { 0, 7.9, Z.z0 + 0.95 }, "DUELS", Z.doorNorth, { width = 360, height = 80 })
    signAnchor(folder, "Credit", { 0, 3.3, Z.z1 - 0.95 }, "Coded by Pickle AI · Directed by Wosongimbutumugu · Made in Korea",
        Color3.fromRGB(214, 232, 246), { width = 620, height = 42, font = Enum.Font.GothamMedium, stroke = 0.6 })

    -- 중앙 홀로그램 지구본 (buildHoloGlobe(0, 4.1, 2.2, 1.78), index.html:20293)
    local globe = makePart(folder, "HoloGlobe", Vector3.new(3.56 * S, 3.56 * S, 3.56 * S),
        CFrame.new(0, 4.1 * S, 2.2 * S), Z.accent, { shape = Enum.Shape.Ball, material = Enum.Material.Glass,
        transparency = 0.35, canCollide = false, canQuery = false, castShadow = false })
    makePart(folder, "HoloGlobeCore", Vector3.new(1.5 * S, 1.5 * S, 1.5 * S),
        CFrame.new(0, 4.1 * S, 2.2 * S), Z.accent, { shape = Enum.Shape.Ball, material = Enum.Material.Neon,
        transparency = 0.25, canCollide = false, canQuery = false, castShadow = false })
    local glow = Instance.new("PointLight")
    glow.Color = Z.accent
    glow.Brightness = 2.2
    glow.Range = 42
    glow.Shadows = false
    glow.Parent = globe
    -- 바닥 링 (decoRing: 반지름 6.2~6.45m, 노란색 0xffcf5c)
    cylYM(folder, "HoloFloorRing", { 0, 0.04, 2.5 }, 12.9, 0.04, Color3.fromRGB(255, 207, 92),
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
        { shape = Enum.Shape.Ball, material = Enum.Material.SmoothPlastic, canCollide = false })
    head:SetAttribute(ATTRS.DummyIndex, params.index)
    head:SetAttribute(ATTRS.DummyKind, params.kind)
    CollectionService:AddTag(head, TAGS.Dummy)

    -- 가슴 표적 링 (lotDummy: z + 0.322 방향 / 연습장: -X 방향)
    local ringColor = params.ringColor or Color3.fromRGB(216, 226, 234)
    local ringGlow = params.ringGlow or Color3.fromRGB(127, 232, 255)
    if params.face == "-X" then
        discXM(folder, "TargetRing", { x - 0.322 * scale, 1.52 * scale, z }, 0.40 * scale, 0.05, ringColor,
            { material = Enum.Material.Neon, canCollide = false, canQuery = false })
    else
        local cf = CFrame.new(x * S, 1.52 * scale * S, (z - 0.322 * scale) * S) * CFrame.Angles(0, math.rad(90), 0)
        makePart(folder, "TargetRing", Vector3.new(0.05, 0.40 * scale * S, 0.40 * scale * S), cf, ringColor,
            { shape = Enum.Shape.Cylinder, material = Enum.Material.Neon, canCollide = false, canQuery = false })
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

    -- 바깥 네온 링: 지름 2.54m(height 0.14m) 원판 위에 작은 어두운 원판 → 테두리만 빛난다
    local ring = cylYM(folder, "PadRing", { x, 0.07, z }, 2.54, 0.14, cfg.color,
        { material = Enum.Material.Neon, transparency = 0.1, canCollide = false, canQuery = false, canTouch = false, castShadow = false })
    cylYM(folder, "PadCenter", { x, 0.10, z }, 2.05, 0.16, Color3.fromRGB(17, 28, 40),
        { material = Enum.Material.SmoothPlastic, canCollide = false, canQuery = false, canTouch = false, castShadow = false })

    -- 표지 기둥 + 글자
    boxM(folder, "PadPost", { x, 1.1, z - 1.0 }, { 0.09, 2.2, 0.11 }, Color3.fromRGB(43, 54, 68),
        { material = Enum.Material.Metal, canCollide = false, canQuery = false, canTouch = false })
    signAnchor(folder, "PadTitle", { x, 2.92, z - 1.0 }, cfg.title, cfg.color, { width = 360, height = 84, maxDistance = 200 })
    signAnchor(folder, "PadSub", { x, 2.34, z - 1.0 }, cfg.sub, Color3.fromRGB(160, 200, 225),
        { width = 380, height = 54, font = Enum.Font.GothamBold, maxDistance = 200 })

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

-- ────────────────────────────────────────────────────────────────────────────
--  전투 아레나 7개(전투 맵 MAP_DEFS) + 스토리 행성 아레나 25개 (테마 색은 원본 데이터)
--    · 60×60m(원본 bounds 가 그보다 큰 맵은 60×60 으로 줄임 — 의도한 근사)
--    · 바닥·벽·네온 스트립·기둥·상자·조명을 Modes.MAPS / StoryData.PLANETS 의 팔레트로 생성
-- ────────────────────────────────────────────────────────────────────────────
local function buildArena(world, arenasFolder, index, id, zoneId, title, pal, boundsX, boundsZ)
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
        if pal.crate then crateColor = hexColor(pal.crate) end
    end

    local w, d = halfX * 2 + 4, halfZ * 2 + 4
    local floor = boxM(folder, "ArenaFloor", { cx, -0.5, cz }, { w, 1.0, d }, floorColor, { material = Enum.Material.Concrete })
    CollectionService:AddTag(floor, TAGS.ZoneFloor)
    -- 벽 4면
    boxM(folder, "WallN", { cx, height / 2, cz - halfZ - 1.5 }, { w, height, 1.0 }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallS", { cx, height / 2, cz + halfZ + 1.5 }, { w, height, 1.0 }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallW", { cx - halfX - 1.5, height / 2, cz }, { 1.0, height, d }, wallColor, { material = Enum.Material.Metal })
    boxM(folder, "WallE", { cx + halfX + 1.5, height / 2, cz }, { 1.0, height, d }, wallColor, { material = Enum.Material.Metal })
    -- 네온 스트립
    boxM(folder, "StripN", { cx, height - 1.2, cz - halfZ - 0.85 }, { w - 2, 0.16, 0.12 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    boxM(folder, "StripS", { cx, height - 1.2, cz + halfZ + 0.85 }, { w - 2, 0.16, 0.12 }, accent2, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    -- 기둥·상자 4개 (대칭 배치 — 장애물)
    local obstacles = {
        { cx - halfX * 0.45, cz - halfZ * 0.35 }, { cx + halfX * 0.45, cz - halfZ * 0.35 },
        { cx - halfX * 0.45, cz + halfZ * 0.2 }, { cx + halfX * 0.45, cz + halfZ * 0.2 },
    }
    for i, o in ipairs(obstacles) do
        boxM(folder, "Obstacle" .. i, { o[1], 1.25, o[2] }, { 2.4, 2.5, 2.4 }, crateColor, { material = Enum.Material.SmoothPlastic })
        boxM(folder, "ObstacleGlow" .. i, { o[1], 2.56, o[2] }, { 1.0, 0.08, 1.0 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
    end
    -- 조명(모서리 4개)
    for i, sgn in ipairs({ { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }) do
        local lamp = boxM(folder, "ArenaLamp" .. i, { cx + sgn[1] * (halfX - 3), height - 2.2, cz + sgn[2] * (halfZ - 3) }, { 0.8, 0.2, 0.8 }, accent, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
        local light = Instance.new("PointLight")
        light.Color = accent
        light.Brightness = 2.0
        light.Range = 48
        light.Shadows = false
        light.Parent = lamp
    end

    local spawn = { x = cx, z = cz + halfZ - 5, yaw = 0 }
    local zoneRec = { x0 = cx - halfX - 2, x1 = cx + halfX + 2, z0 = cz - halfZ - 2, z1 = cz + halfZ + 2, h = height }
    arenaZones[zoneId] = zoneRec
    arenaZoneList[#arenaZoneList + 1] = { id = zoneId, x0 = zoneRec.x0, x1 = zoneRec.x1, z0 = zoneRec.z0, z1 = zoneRec.z1, h = zoneRec.h }
    arenas[id] = { id = id, zone = zoneId, cx = cx, cz = cz, halfX = halfX, halfZ = halfZ, height = height, spawn = spawn, title = title,
        spawnRing = math.min(20, halfX - 6) }
end

local function buildArenas(world)
    local arenasFolder = Instance.new("Folder")
    arenasFolder.Name = "Arenas"
    arenasFolder.Parent = world
    local idx = 0
    for _, mp in ipairs(Modes.MAPS) do
        buildArena(world, arenasFolder, idx, "arena_" .. mp.id, "arena_" .. mp.id, mp.name, mp.pal, mp.bounds.x, mp.bounds.z)
        idx += 1
    end
    for _, planet in ipairs(StoryData.PLANETS) do
        buildArena(world, arenasFolder, idx, "story_" .. planet.id, "story_" .. planet.id, planet.nameKo, planet.pal, planet.bounds.x, planet.bounds.z)
        idx += 1
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  대기실 부스 (상점 · 옷장 · 미션보드 · 순위표) — KitBlue 판넬 발판 앞 카운터·간판
-- ────────────────────────────────────────────────────────────────────────────
local function buildBooths(world)
    local lobby = world:FindFirstChild("Lobby")
    if not lobby then return end
    local folder = Instance.new("Folder")
    folder.Name = "Booths"
    folder.Parent = lobby
    for _, cfg in ipairs(GameConfig.PADS) do
        if cfg.panel then
            local x, z = cfg.x, cfg.z
            boxM(folder, "Counter_" .. cfg.id, { x, 0.55, z - 1.75 }, { 3.0, 1.1, 0.9 }, Color3.fromRGB(28, 40, 54), { material = Enum.Material.Metal })
            boxM(folder, "CounterTop_" .. cfg.id, { x, 1.12, z - 1.75 }, { 3.2, 0.08, 1.0 }, cfg.color, { material = Enum.Material.Neon, canCollide = false, canQuery = false, castShadow = false })
            boxM(folder, "Back_" .. cfg.id, { x, 2.25, z - 2.2 }, { 3.2, 2.2, 0.2 }, Color3.fromRGB(18, 28, 40), { material = Enum.Material.Metal })
            signAnchor(folder, "BoothTitle_" .. cfg.id, { x, 3.25, z - 2.1 }, cfg.title, cfg.color, { width = 320, height = 76 })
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

local function setupLighting()
    Lighting.Brightness = 2.2
    Lighting.ClockTime = 14.5
    Lighting.Ambient = Color3.fromRGB(96, 104, 114)
    Lighting.OutdoorAmbient = Color3.fromRGB(150, 158, 168)
    Lighting.GlobalShadows = true
    Lighting.FogColor = ZONES.PublicLot.fogColor
    Lighting.FogStart = 320
    Lighting.FogEnd = 760
end

local function buildWorld()
    local old = Workspace:FindFirstChild(GameConfig.FOLDER_NAME)
    if old then
        old:Destroy()
    end
    local world = Instance.new("Folder")
    world.Name = GameConfig.FOLDER_NAME
    world.Parent = Workspace

    buildLobby(world)
    buildTraining(world)
    buildPublicLot(world)
    buildPrivateLot(world)
    buildBooths(world)
    buildArenas(world)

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
