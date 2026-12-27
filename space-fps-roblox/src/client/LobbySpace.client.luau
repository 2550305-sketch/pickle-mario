--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — LobbySpace (LocalScript)
--  대기실 북쪽 창 2개 밖에 떠다니는 신비의 행성과 별하늘.
--  서버·다른 플레이어와 무관한 장식이라 내 화면에만 만들고, 대기실에 있을 때만 붙여 움직인다.
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local player = Players.LocalPlayer
local ZONE_ATTR = GameConfig.ATTRS.Zone
local S = 3 -- studs / m

local scene = Instance.new("Folder")
scene.Name = "LobbySpace"

local function part(parent, name, size, cf, color, material, transparency, shape)
    local p = Instance.new("Part")
    p.Name = name
    p.Anchored = true
    p.CanCollide = false
    p.CanQuery = false
    p.CanTouch = false
    p.CastShadow = false
    p.Size = size
    p.CFrame = cf
    p.Color = color
    p.Material = material or Enum.Material.Neon
    p.Transparency = transparency or 0
    if shape then p.Shape = shape end
    p.Parent = parent
    return p
end
local function boxM(name, x, y, z, w, h, d, color)
    return part(scene, name, Vector3.new(w, h, d) * S, CFrame.new(x * S, y * S, z * S), color)
end

-- 우주 배경 상자 (창밖에서만 보인다)
local VOID = Color3.fromRGB(7, 6, 22)
boxM("Back", 0, 13, -78, 92, 52, 0.4, VOID)
boxM("SideW", -45, 13, -47.5, 0.4, 52, 61, VOID)
boxM("SideE", 45, 13, -47.5, 0.4, 52, 61, VOID)
boxM("Floor", 0, -1.2, -47.5, 90, 0.4, 61, VOID)
boxM("FloorNear", 0, -1.2, -15.3, 31, 0.4, 3.8, VOID)
boxM("Roof", 0, 38, -47.5, 90, 0.4, 61, VOID)
boxM("RoofNear", 0, 12.4, -15.3, 31, 0.4, 3.8, VOID)
for _, sx in ipairs({ -1, 1 }) do
    boxM("Near", sx * 30.2, 18, -17.3, 29.6, 40, 0.4, VOID)
    boxM("NearSide", sx * 15.5, 5.6, -15.3, 0.3, 14, 3.8, VOID)
end
boxM("NearTop", 0, 25.2, -17.3, 31, 25.6, 0.4, VOID)

local rng = Random.new(753)
local STAR_COLORS = { Color3.fromRGB(255, 255, 255), Color3.fromRGB(170, 220, 255), Color3.fromRGB(255, 220, 170), Color3.fromRGB(220, 180, 255) }
for i = 1, 230 do
    local d = rng:NextNumber(0.6, i % 12 == 0 and 2.6 or 1.3)
    part(scene, "Star", Vector3.one * d, CFrame.new(rng:NextNumber(-43, 43) * S, rng:NextNumber(0, 36) * S, -77.5 * S),
        STAR_COLORS[rng:NextInteger(1, #STAR_COLORS)], nil, 0, Enum.PartType.Ball)
end

-- 행성: 바탕 구 + 위도 띠 + 소용돌이 + 대기 + (선택) 고리 · 위성
local movers = {}
local function planet(cfg)
    local model = Instance.new("Model")
    model.Name = cfg.name
    local D = cfg.d * S
    local core = part(model, "Core", Vector3.one * D, CFrame.new(), cfg.color, Enum.Material.SmoothPlastic, 0, Enum.PartType.Ball)
    model.PrimaryPart = core
    for _, b in ipairs(cfg.bands) do -- { 위도(-1~1), 두께, 색 }
        local y = b[1] * D / 2
        local dia = 2 * math.sqrt((D / 2) ^ 2 - y * y) * 1.006
        part(model, "Band", Vector3.new(b[2] * D, dia, dia), CFrame.new(0, y, 0) * CFrame.Angles(0, 0, math.rad(90)), b[3], Enum.Material.SmoothPlastic, 0, Enum.PartType.Cylinder)
    end
    for _, st in ipairs(cfg.storms) do -- { 경도, 위도, 크기, 색 }
        local dir = CFrame.Angles(0, math.rad(st[1]), 0) * CFrame.Angles(math.rad(st[2]), 0, 0)
        part(model, "Storm", Vector3.one * st[3] * D, dir * CFrame.new(0, 0, -(0.51 - st[3] / 2) * D), st[4], Enum.Material.Neon, 0, Enum.PartType.Ball)
    end
    part(model, "Atmosphere", Vector3.one * D * 1.07, CFrame.new(), cfg.glow, Enum.Material.Neon, 0.86, Enum.PartType.Ball)
    if cfg.ring then
        local n = 60
        for layer, l in ipairs(cfg.ring) do -- { 안쪽~바깥 중심 반지름비, 폭비, 색, 투명도 }
            local rad = l[1] * D
            for i = 1, n do
                part(model, "Ring" .. layer, Vector3.new(2 * math.pi * (rad + l[2] * D / 2) / n + 0.05, 0.25, l[2] * D),
                    CFrame.Angles(0, i / n * 2 * math.pi, 0) * CFrame.new(0, 0, rad), l[3], Enum.Material.Neon, l[4])
            end
        end
    end
    if cfg.moon then
        part(model, "Moon", Vector3.one * cfg.moon * D, CFrame.new(D * 0.95, D * 0.28, 0), Color3.fromRGB(214, 226, 255), Enum.Material.Slate, 0, Enum.PartType.Ball)
    end
    model.Parent = scene
    -- 창 쪽에서 비추는 빛 (배경 상자 안은 햇빛이 닿지 않는다)
    local at = Vector3.new(cfg.pos[1], cfg.pos[2], cfg.pos[3]) * S
    for _, dx in ipairs({ -0.5, 0.35 }) do
        local lamp = part(scene, "Lamp", Vector3.one * 0.1, CFrame.new(at + Vector3.new(dx * D, D * 0.45, D * 0.95)), VOID, nil, 1)
        local light = Instance.new("PointLight")
        light.Range = 60
        light.Brightness = 1.6
        light.Color = cfg.light
        light.Shadows = false
        light.Parent = lamp
    end
    table.insert(movers, { model = model, at = at, tilt = CFrame.Angles(math.rad(cfg.tilt[1]), 0, math.rad(cfg.tilt[2])), spin = cfg.spin, phase = cfg.phase })
end

planet({
    name = "MysticGiant", d = 22, pos = { -20, 11.5, -52 }, tilt = { 10, 18 }, spin = 0.05, phase = 0,
    color = Color3.fromRGB(104, 58, 196), glow = Color3.fromRGB(150, 110, 255), light = Color3.fromRGB(226, 206, 255), moon = 0.13,
    bands = {
        { -0.72, 0.06, Color3.fromRGB(62, 34, 140) }, { -0.42, 0.10, Color3.fromRGB(56, 190, 214) }, { -0.12, 0.05, Color3.fromRGB(196, 132, 255) },
        { 0.14, 0.12, Color3.fromRGB(74, 40, 164) }, { 0.42, 0.06, Color3.fromRGB(255, 132, 206) }, { 0.7, 0.08, Color3.fromRGB(88, 214, 224) },
    },
    storms = { { 20, -14, 0.13, Color3.fromRGB(255, 176, 226) }, { 150, 22, 0.1, Color3.fromRGB(140, 246, 255) }, { 260, -26, 0.12, Color3.fromRGB(255, 214, 150) } },
})
planet({
    name = "RingedWorld", d = 13, pos = { 20, 11, -50 }, tilt = { 24, -16 }, spin = -0.07, phase = 2,
    color = Color3.fromRGB(24, 142, 150), glow = Color3.fromRGB(110, 255, 226), light = Color3.fromRGB(214, 255, 244),
    bands = {
        { -0.6, 0.08, Color3.fromRGB(16, 92, 124) }, { -0.2, 0.07, Color3.fromRGB(94, 232, 190) }, { 0.12, 0.05, Color3.fromRGB(255, 214, 128) }, { 0.5, 0.1, Color3.fromRGB(18, 104, 138) },
    },
    storms = { { 200, 12, 0.12, Color3.fromRGB(196, 255, 232) }, { 40, -20, 0.1, Color3.fromRGB(255, 226, 150) } },
    ring = { { 0.74, 0.12, Color3.fromRGB(255, 206, 122), 0.25 }, { 0.92, 0.14, Color3.fromRGB(255, 130, 176), 0.4 } },
})

-- 천천히 떠다니며 자전한다 (대기실에서만 · 초당 30번)
local acc = 0
RunService.Heartbeat:Connect(function(dt)
    if not scene.Parent then return end
    acc += dt
    if acc < 1 / 30 then return end
    acc = 0
    local t = Workspace:GetServerTimeNow() % 100000
    for _, m in ipairs(movers) do
        local drift = Vector3.new(math.sin(t * 0.11 + m.phase) * 1.6, math.sin(t * 0.23 + m.phase) * 1.1, 0) * S
        m.model:PivotTo(CFrame.new(m.at + drift) * m.tilt * CFrame.Angles(0, t * m.spin, 0))
    end
end)

-- 다른 방의 안내 간판이 문·벽 너머로 겹쳐 보이지 않게, 지금 있는 구역의 간판만 켠다 (전투 아레나는 제외)
local function zoneOfSign(sign)
    local anchor = sign.Parent
    if sign.Name ~= "Billboard" or not sign:IsA("BillboardGui") or not anchor or not anchor:IsA("BasePart") then return nil end
    local x, z = anchor.Position.X / S, anchor.Position.Z / S
    for id, zone in pairs(GameConfig.ZONES) do
        if zone.x0 and x >= zone.x0 and x <= zone.x1 and z >= zone.z0 and z <= zone.z1 then return id end
    end
    return nil
end
local function currentZone() return player:GetAttribute(ZONE_ATTR) or "Lobby" end
local function applySign(d)
    local id = zoneOfSign(d)
    if id then d.Enabled = id == currentZone() end
end
local world = Workspace:WaitForChild("SFWorld")
world.DescendantAdded:Connect(function(d)
    if d:IsA("BillboardGui") then task.defer(applySign, d) end
end)

local function refresh()
    scene.Parent = currentZone() == "Lobby" and Workspace or nil
    for _, area in ipairs(world:GetChildren()) do
        if area.Name ~= "Arenas" then
            for _, d in ipairs(area:GetDescendants()) do
                if d:IsA("BillboardGui") then applySign(d) end
            end
        end
    end
end
player:GetAttributeChangedSignal(ZONE_ATTR):Connect(refresh)
refresh()
