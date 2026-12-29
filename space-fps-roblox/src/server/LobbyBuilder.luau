--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — LobbyBuilder (ModuleScript)
--  웹 원본(main:fps/index.html v7.53)의 대기장을 같은 좌표(미터)로 옮긴다.
--    · 메인 홀   buildMainHall    (ROOM.main    -15..15 × -13..17 · h 9.2)
--    · 무기 상점 buildWeaponsRoom (ROOM.weapons -44..-16 × -10..12 · h 7.4)
--    · 대전 홀   buildDuelsHall   (ROOM.duels   -20..20 × -34..-15 · h 10)
--    · 방 장식   buildRoomDecor
--  서버는 부딪히는 구조물만 만든다. 총 진열 · 지구본 · 빛 고리 · 먼지 · 행성처럼
--  움직이거나 비치는 장식은 client/LobbyDecor · LobbySpace 가 내 화면에만 만든다.
--  원본과 다른 점: 메인 홀 가운데와 대전 홀 천장은 유리(창밖 우주가 보인다), 홀 북쪽 벽에 창 2개.
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local S = GameConfig.STUD_PER_METER
local TAGS = GameConfig.TAGS
local M = Enum.Material

local function hex(h)
    return Color3.fromRGB(bit32.band(bit32.rshift(h, 16), 255), bit32.band(bit32.rshift(h, 8), 255), bit32.band(h, 255))
end
local CYAN, GOLD, RED, VIOLET, ORANGE, GREEN = hex(0x38e8ff), hex(0xffa838), hex(0xff2d55), hex(0x9d7bff), hex(0xff8a3d), hex(0x4dff9e)
local WALL, WALL_DARK, BASE, STEEL = hex(0x343d4a), hex(0x1d232c), hex(0x161c24), hex(0x2b333d)

local LobbyBuilder = {}

local root -- 지금 만들고 있는 폴더

-- ── 기본 도형 (미터) ─────────────────────────────────────────────────────────
local function part(name, cf, size, color, material, o)
    o = o or {}
    local p = Instance.new(o.wedge and "WedgePart" or "Part")
    p.Name = name
    p.Anchored = true
    p.Size = size * S
    p.CFrame = cf.Rotation + cf.Position * S
    p.Color = color
    p.Material = material or M.Metal
    p.Transparency = o.tr or 0
    p.Reflectance = o.reflect or 0
    p.CanCollide = o.solid == true
    p.CanQuery = o.solid == true
    p.CanTouch = false
    p.CastShadow = o.shadow == true or o.solid == true
    if o.shape then p.Shape = o.shape end
    p.TopSurface = Enum.SurfaceType.Smooth
    p.BottomSurface = Enum.SurfaceType.Smooth
    p.Parent = o.parent or root
    return p
end
local function box(name, x, y, z, w, h, d, color, material, o)
    return part(name, CFrame.new(x, y, z), Vector3.new(w, h, d), color, material, o)
end
local function solid(name, x, y, z, w, h, d, color, material)
    return box(name, x, y, z, w, h, d, color, material, { solid = true })
end
local function neon(name, x, y, z, w, h, d, color, tr)
    return box(name, x, y, z, w, h, d, color, M.Neon, { tr = tr })
end
-- 회전한 묶음 안의 상자: frame(CFrame) 기준 좌표
local function at(frame, name, x, y, z, w, h, d, color, material, o)
    return part(name, frame * CFrame.new(x, y, z), Vector3.new(w, h, d), color, material, o)
end
-- 세운 원기둥
local function cyl(frame, name, x, y, z, dia, h, color, material, o)
    o = table.clone(o or {})
    o.shape = Enum.PartType.Cylinder
    return part(name, frame * CFrame.new(x, y, z) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(h, dia, dia), color, material, o)
end
local function ball(frame, name, x, y, z, dia, color, material, o)
    o = table.clone(o or {})
    o.shape = Enum.PartType.Ball
    return part(name, frame * CFrame.new(x, y, z), Vector3.one * dia, color, material, o)
end
local function frameAt(x, y, z, yawDeg)
    return CFrame.new(x, y, z) * CFrame.Angles(0, math.rad(yawDeg or 0), 0)
end
local function light(p, color, brightness, range, shadows)
    local l = Instance.new("PointLight")
    l.Color = color
    l.Brightness = brightness
    l.Range = range
    l.Shadows = shadows == true
    l.Parent = p
    return l
end
local function lamp(x, y, z, color, brightness, range, shadows)
    return light(box("LightSource", x, y, z, 0.1, 0.1, 0.1, color, M.SmoothPlastic, { tr = 1 }), color, brightness, range, shadows)
end

-- ── 네온 간판 (원본 neonSign) — frame 의 +Z 쪽을 바라본다. 폭:높이 = 4:1 ──────────
local FONT_NEON = Font.new("rbxasset://fonts/families/Montserrat.json", Enum.FontWeight.Heavy, Enum.FontStyle.Italic)
local function surface(p, brightness, ppm)
    local g = Instance.new("SurfaceGui")
    g.Face = Enum.NormalId.Back
    g.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
    g.PixelsPerStud = ppm or 40
    g.LightInfluence = 0
    g.Brightness = brightness or 1
    g.MaxDistance = 260
    g.Parent = p
    return g
end
local function text(parent, name, str, color, pos, size, o)
    o = o or {}
    local t = Instance.new("TextLabel")
    t.Name = name
    t.BackgroundTransparency = 1
    t.Position = UDim2.fromScale(pos[1], pos[2])
    t.Size = UDim2.fromScale(size[1], size[2])
    t.Text = str
    t.TextColor3 = color
    t.TextScaled = true
    t.FontFace = o.font or Font.new("rbxasset://fonts/families/Montserrat.json", Enum.FontWeight.Bold)
    t.TextXAlignment = o.align or Enum.TextXAlignment.Center
    if o.stroke then
        local st = Instance.new("UIStroke")
        st.Color = o.stroke
        st.Thickness = o.strokeSize or 4
        st.Transparency = o.strokeTr or 0.25
        st.Parent = t
    end
    t.Parent = parent
    return t
end
local function neonSign(name, str, color, frame, w, o)
    o = o or {}
    local h = o.h or w / 4
    local plate = at(frame, name, 0, 0, 0, w, h * 0.84, 0.1, hex(0x080c14), M.SmoothPlastic, { reflect = 0.02 })
    -- 이중 네온 관 테두리
    for ring, k in ipairs({ 1, 1.09 }) do
        local rw, rh, t = w * (ring == 1 and 1 or 1.05), h * 0.84 * (ring == 1 and 1 or 1.2), ring == 1 and 0.07 or 0.035
        local tr = ring == 1 and 0 or 0.35
        for _, sy in ipairs({ -1, 1 }) do
            part(name .. "Tube", frame * CFrame.new(0, sy * rh / 2, 0.06), Vector3.new(rw, t, t), color, M.Neon, { shape = Enum.PartType.Cylinder, tr = tr })
        end
        for _, sx in ipairs({ -1, 1 }) do
            part(name .. "Tube", frame * CFrame.new(sx * rw / 2, 0, 0.06) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(rh, t, t), color, M.Neon, { shape = Enum.PartType.Cylinder, tr = tr })
        end
        if k == 1 and o.single then break end
    end
    local g = surface(plate, 1.25)
    text(g, "Label", str, Color3.new(1, 1, 1), { 0.06, 0.12 }, { 0.88, o.sub and 0.5 or 0.66 }, { font = FONT_NEON, stroke = color, strokeSize = 3.5, strokeTr = 0.1 })
    local line = Instance.new("Frame")
    line.Name = "Underline"
    line.BackgroundColor3 = color
    line.BorderSizePixel = 0
    line.AnchorPoint = Vector2.new(0.5, 0)
    line.Position = UDim2.fromScale(0.5, o.sub and 0.66 or 0.83)
    line.Size = UDim2.new(0.6, 0, 0, 5)
    line.Parent = g
    if o.sub then text(g, "Sub", o.sub, color:Lerp(Color3.new(1, 1, 1), 0.55), { 0.06, 0.71 }, { 0.88, 0.22 }) end
    if o.light ~= false then
        light(at(frame, name .. "Glow", 0, 0, 0.9, 0.1, 0.1, 0.1, color, M.SmoothPlastic, { tr = 1 }), color, o.bright or 1.6, o.range or 22)
    end
    return plate, g
end

-- ── 방 구조 ────────────────────────────────────────────────────────────────
-- 벽 한 구간: 통판 + 걸레받이 + 상단 네온 + 세로 리브 + 가로 홈 (industrialWallTex 의 128px 격자)
local function wall(axis, atPos, a, b, h, strip, y0, plain)
    y0 = y0 or 0
    local len, mid = b - a, (a + b) / 2
    if len <= 0 then return end
    local function put(name, u, y, w, hh, t, color, material, o)
        if axis == "z" then return box(name, u, y, atPos, w, hh, t, color, material, o) end
        return box(name, atPos, y, u, t, hh, w, color, material, o)
    end
    put("Wall", mid, (y0 + h) / 2, len, h - y0, 0.9, WALL, M.Metal, { solid = true })
    if plain then return end
    put("WallStrip", mid, h - 0.4, len * 0.995, 0.1, 1.0, strip, M.Neon)
    if y0 == 0 then
        put("WallBase", mid, 0.17, len - 0.03, 0.34, 1.04, BASE, M.DiamondPlate)
        put("WallBaseGlow", mid, 0.37, len * 0.995, 0.04, 1.02, strip, M.Neon, { tr = 0.35 })
    end
    for y = 2.3, h - 1, 2.3 do
        if y > y0 + 0.3 then put("WallGroove", mid, y, len - 0.03, 0.07, 0.94, WALL_DARK, M.Metal) end
    end
    local n = math.max(1, math.floor(len / 3.2 + 0.5))
    for i = 0, n do
        put("WallRib", a + len * i / n, (y0 + h) / 2, 0.22, h - y0 - 0.1, 0.98, STEEL, M.DiamondPlate)
    end
end

-- 문틀: 기둥 + 네온 캡 + 상인방 (lbDoorFrame)
local function doorFrame(axis, atPos, from, to, h, color, topTo)
    for _, u in ipairs({ from, to }) do
        local x, z = axis == "x" and atPos or u, axis == "x" and u or atPos
        solid("DoorPost", x, h / 2, z, 0.55, h, 0.55, hex(0x273040), M.Metal)
        neon("DoorGlow", x, h / 2, z, 0.6, h * 0.86, 0.12, color)
        neon("DoorGlow", x, h / 2, z, 0.12, h * 0.86, 0.6, color)
        neon("DoorCap", x, h - 0.1, z, 0.66, 0.12, 0.66, color)
    end
    local w, mid = math.abs(to - from) + 0.6, (from + to) / 2
    local sx, sz = axis == "x" and 0.6 or w, axis == "x" and w or 0.6
    local x, z = axis == "x" and atPos or mid, axis == "x" and mid or atPos
    solid("DoorTop", x, h + 0.02, z, sx, 0.5, sz, hex(0x273040), M.Metal)
    neon("DoorTopGlow", x, h - 0.25, z, sx + 0.04, 0.06, sz * 0.94, color)
    if topTo then -- 문 위쪽 벽
        solid("DoorOverWall", x, (h + 0.25 + topTo) / 2, z, axis == "x" and 0.9 or w - 0.6, topTo - h - 0.25, axis == "x" and w - 0.6 or 0.9, WALL, M.Metal)
    end
end

local function floor(name, x0, z0, x1, z1, color, material, reflect)
    local f = box(name, (x0 + x1) / 2, -0.5, (z0 + z1) / 2, x1 - x0, 1, z1 - z0, color, material, { solid = true, reflect = reflect })
    CollectionService:AddTag(f, TAGS.ZoneFloor)
    return f
end
local function ceiling(x0, z0, x1, z1, y, color, glass)
    return box(glass and "GlassRoof" or "Ceiling", (x0 + x1) / 2, y + 0.2, (z0 + z1) / 2, x1 - x0, glass and 0.12 or 0.4, z1 - z0,
        glass and hex(0x9fd8ff) or color, glass and M.SmoothPlastic or M.Metal, { solid = true, tr = glass and 0.93 or 0 })
end
local function beam(x, y, z, w, h, d, color)
    return box("Beam", x, y, z, w, h, d, color or hex(0x232a33), M.Metal, { shadow = true })
end
local function strip(x, y, z, w, d, color, tr)
    return neon("LightStrip", x, y, z, w, 0.06, d, color or hex(0xfff2dc), tr)
end

-- ── 소품 (원본 deco* 함수) ───────────────────────────────────────────────────
local function plant(x, z, k)
    k = k or 1
    local f = frameAt(x, 0, z, (x * 37 + z * 11) % 360)
    cyl(f, "PlantPot", 0, 0.3 * k, 0, 0.64 * k, 0.6 * k, hex(0x3a4a5c), M.Metal, { solid = true })
    cyl(f, "PlantRim", 0, 0.58 * k, 0, 0.72 * k, 0.08 * k, hex(0x55687e), M.Metal)
    cyl(f, "PlantBand", 0, 0.22 * k, 0, 0.665 * k, 0.05 * k, CYAN, M.Neon)
    cyl(f, "PlantSoil", 0, 0.625 * k, 0, 0.6 * k, 0.03, hex(0x241a12), M.Grass)
    cyl(f, "PlantTrunk", 0, 1.0 * k, 0, 0.12 * k, 0.9 * k, hex(0x5a4128), M.Wood)
    -- 잎: 휘어 나가는 잎 6장 + 가운데 뭉치
    for i = 0, 5 do
        local a = CFrame.Angles(0, math.rad(i * 60), 0)
        for j, seg in ipairs({ { 0.2, 1.5, 40 }, { 0.5, 1.62, 82 } }) do
            part("PlantLeaf", f * CFrame.new(0, 0, 0) * a * CFrame.new(0, seg[2] * k, seg[1] * k) * CFrame.Angles(math.rad(seg[3]), 0, 0),
                Vector3.new(0.2, 0.44, 0.035) * k, j == 1 and hex(0x2f7a4d) or hex(0x3fa066), M.Grass)
        end
    end
    ball(f, "PlantCrown", 0, 1.5 * k, 0, 0.4 * k, hex(0x2a6f45), M.Grass)
end
local function standLamp(x, z)
    local f = frameAt(x, 0, z)
    cyl(f, "LampBase", 0, 0.04, 0, 0.5, 0.08, STEEL, M.Metal)
    cyl(f, "LampPole", 0, 1.15, 0, 0.09, 2.3, hex(0x4b5a68), M.Metal, { solid = true })
    for i, r in ipairs({ 0.66, 0.5, 0.32 }) do
        cyl(f, "LampShade", 0, 2.2 + i * 0.09, 0, r, 0.1, GOLD, M.Metal)
    end
    light(ball(f, "LampBulb", 0, 2.2, 0, 0.24, hex(0xffe6b8), M.Neon), hex(0xffd9a0), 1.3, 13)
end
local function sofa(x, z, yaw, color)
    local f = frameAt(x, 0, z, yaw)
    local fab = hex(0x2d4559)
    at(f, "SofaSeat", 0, 0.42, 0, 2.5, 0.34, 0.95, fab, M.Fabric, { solid = true })
    at(f, "SofaBack", 0, 0.85, -0.38, 2.5, 0.72, 0.22, fab, M.Fabric, { solid = true })
    for _, dx in ipairs({ -1.3, 1.3 }) do
        at(f, "SofaArm", dx, 0.55, 0, 0.22, 0.6, 0.95, fab, M.Fabric, { solid = true })
        part("SofaArmTop", f * CFrame.new(dx, 0.85, 0) * CFrame.Angles(0, math.rad(90), 0), Vector3.new(0.95, 0.26, 0.26), hex(0x3a586f), M.Fabric, { shape = Enum.PartType.Cylinder })
    end
    for _, dx in ipairs({ -0.58, 0.58 }) do
        at(f, "SofaCushion", dx, 0.64, 0.05, 1.1, 0.14, 0.8, hex(0x3d6684), M.Fabric)
        part("SofaPillow", f * CFrame.new(dx, 0.92, -0.2) * CFrame.Angles(math.rad(-16), 0, 0), Vector3.new(0.62, 0.46, 0.16), color:Lerp(fab, 0.45), M.Fabric)
    end
    at(f, "SofaTrim", 0, 0.24, 0.48, 2.4, 0.04, 0.04, color, M.Neon)
    cyl(f, "TableTop", 0, 0.5, 1.25, 1.15, 0.06, hex(0x4a5a6c), M.Glass, { solid = true })
    cyl(f, "TableGlow", 0, 0.46, 1.25, 1.0, 0.03, color, M.Neon)
    cyl(f, "TableLeg", 0, 0.24, 1.25, 0.14, 0.46, STEEL, M.Metal)
end
local function bench(x, z, yaw)
    local f = frameAt(x, 0, z, yaw)
    for i = -1, 1 do at(f, "BenchSlat", 0, 0.48, i * 0.2, 2.2, 0.07, 0.17, hex(0x7a5c3e), M.WoodPlanks, { solid = true }) end
    for _, y in ipairs({ 0.75, 0.98 }) do at(f, "BenchBack", 0, y, -0.31, 2.2, 0.18, 0.06, hex(0x7a5c3e), M.WoodPlanks) end
    for _, dx in ipairs({ -0.85, 0.85 }) do
        at(f, "BenchLeg", dx, 0.22, 0, 0.08, 0.45, 0.56, STEEL, M.Metal)
        at(f, "BenchPost", dx, 0.7, -0.36, 0.08, 0.8, 0.06, STEEL, M.Metal)
    end
end
local function crateBox(x, y, z, s, yaw, glow)
    local f = frameAt(x, y + s / 2, z, yaw)
    at(f, "Crate", 0, 0, 0, s * 0.94, s * 0.94, s * 0.94, hex(0x6b4c33), M.WoodPlanks, { solid = true })
    local t = s * 0.1
    for _, a in ipairs({ -1, 1 }) do
        for _, b in ipairs({ -1, 1 }) do
            local e = (s - t) / 2
            at(f, "CrateEdge", a * e, 0, b * e, t, s, t, hex(0x525f6e), M.DiamondPlate)
            at(f, "CrateEdge", 0, a * e, b * e, s, t, t, hex(0x525f6e), M.DiamondPlate)
            at(f, "CrateEdge", a * e, b * e, 0, t, t, s, hex(0x525f6e), M.DiamondPlate)
        end
    end
    at(f, "CrateLabel", 0, 0, s * 0.475, s * 0.42, s * 0.16, 0.02, glow or GOLD, M.Neon)
end
local function crates(x, z, n, k)
    for i = 0, n - 1 do
        local s = (0.75 + ((i * 37) % 3) * 0.12) * k
        crateBox(x + (i % 2) * s * 0.85, i == 2 and s or 0, z + (i == 2 and 0 or math.floor(i / 2) * s * 0.8), s, (i % 3) * 17, i % 2 == 0 and GOLD or CYAN)
    end
end
local function trophyCase(x, z, yaw, color)
    local f = frameAt(x, 0, z, yaw)
    local fr = hex(0x2f3a47)
    at(f, "TrophyPlinth", 0, 0.11, 0, 2.06, 0.22, 0.56, fr, M.Metal, { solid = true })
    at(f, "TrophyTop", 0, 2.26, 0, 2.06, 0.16, 0.56, fr, M.Metal)
    at(f, "TrophyBack", 0, 1.2, -0.25, 1.9, 1.95, 0.05, hex(0x0f1822), M.SmoothPlastic, { solid = true })
    for _, dx in ipairs({ -0.97, 0.97 }) do
        at(f, "TrophyPillar", dx, 1.2, 0, 0.1, 2.0, 0.52, fr, M.Metal, { solid = true })
        at(f, "TrophyEdge", dx, 1.2, 0.27, 0.05, 2.0, 0.03, color, M.Neon)
    end
    at(f, "TrophyGlass", 0, 1.2, 0.25, 1.84, 1.86, 0.03, hex(0xbfeaff), M.Glass, { tr = 0.86, solid = true })
    for r, y in ipairs({ 0.24, 0.9, 1.56 }) do
        if r > 1 then at(f, "TrophyShelf", 0, y - 0.02, -0.02, 1.84, 0.04, 0.44, hex(0x3b4a5c), M.Metal) end
        for c, dx in ipairs({ -0.62, 0, 0.62 }) do
            local metal = (r + c) % 2 == 0 and hex(0xffcf5c) or hex(0xc8d6e4)
            local o = { reflect = 0.25 }
            at(f, "CupBase", dx, y + 0.05, 0, 0.22, 0.08, 0.22, hex(0x1b232c), M.Marble)
            cyl(f, "CupStem", dx, y + 0.16, 0, 0.06, 0.16, metal, M.Metal, o)
            cyl(f, "CupBowl", dx, y + 0.33, 0, 0.22, 0.2, metal, M.Metal, o)
            cyl(f, "CupRim", dx, y + 0.43, 0, 0.26, 0.035, metal, M.Metal, o)
        end
    end
    light(at(f, "TrophyLamp", 0, 2.14, 0.12, 1.7, 0.04, 0.06, hex(0xfff0cf), M.Neon), color, 1.1, 10)
end
local function waterCooler(x, z, yaw)
    local f = frameAt(x, 0, z, yaw)
    at(f, "CoolerBody", 0, 0.55, 0, 0.6, 1.1, 0.5, hex(0x445a6c), M.SmoothPlastic, { solid = true })
    at(f, "CoolerTap", 0, 0.82, 0.27, 0.26, 0.08, 0.1, CYAN, M.Neon)
    cyl(f, "CoolerNeck", 0, 1.13, 0, 0.26, 0.1, hex(0x7fa6bd), M.SmoothPlastic)
    cyl(f, "CoolerBottle", 0, 1.45, 0, 0.44, 0.55, hex(0x8fe6ff), M.Glass, { tr = 0.35 })
end
local function cone(x, z)
    local f = frameAt(x, 0, z)
    at(f, "ConeBase", 0, 0.03, 0, 0.36, 0.05, 0.36, hex(0x2a2f36), M.SmoothPlastic)
    for i = 0, 4 do
        cyl(f, "Cone", 0, 0.1 + i * 0.1, 0, 0.28 - i * 0.05, 0.1, i % 2 == 0 and ORANGE or hex(0xf4f6f8), M.SmoothPlastic)
    end
end
local function globeStand(x, z)
    local f = frameAt(x, 0, z)
    cyl(f, "GlobeFoot", 0, 0.1, 0, 1.24, 0.2, STEEL, M.Metal, { solid = true })
    cyl(f, "GlobeBase", 0, 0.5, 0, 1.0, 0.7, hex(0x27333f), M.Metal, { solid = true })
    cyl(f, "GlobeRing", 0, 0.88, 0, 1.06, 0.05, CYAN, M.Neon)
    ball(f, "GlobeSea", 0, 1.42, 0, 0.8, hex(0x1c6f9c), M.SmoothPlastic, { reflect = 0.08 })
    for i, a in ipairs({ { 20, 10 }, { 110, 25 }, { 170, -20 }, { 250, 5 }, { 310, 35 } }) do
        part("GlobeLand", f * CFrame.new(0, 1.42, 0) * CFrame.Angles(0, math.rad(a[1]), 0) * CFrame.Angles(math.rad(a[2]), 0, 0) * CFrame.new(0, 0, -0.36),
            Vector3.new(0.3, 0.22, 0.12), i % 2 == 0 and hex(0x57c98a) or hex(0x7de0a4), M.Grass, { shape = Enum.PartType.Ball })
    end
    part("GlobeAxis", f * CFrame.new(0, 1.42, 0) * CFrame.Angles(0, 0, math.rad(66)), Vector3.new(1.05, 0.04, 0.04), GOLD, M.Metal, { shape = Enum.PartType.Cylinder })
end
-- 벽 포스터: +Z 를 바라본다
local function poster(x, y, z, yaw, color, title, sub)
    local f = frameAt(x, y, z, yaw)
    at(f, "PosterFrame", 0, 0, -0.03, 1.8, 1.25, 0.07, hex(0x1b2530), M.Metal)
    local face = at(f, "PosterFace", 0, 0, 0.02, 1.62, 1.07, 0.04, color:Lerp(Color3.new(0, 0, 0), 0.8), M.SmoothPlastic)
    local g = surface(face, 1.6)
    text(g, "Title", title, color, { 0.05, 0.12 }, { 0.9, 0.44 }, { font = FONT_NEON })
    text(g, "Sub", sub, Color3.fromRGB(220, 236, 248), { 0.05, 0.6 }, { 0.9, 0.28 })
    for _, sy in ipairs({ -1, 1 }) do at(f, "PosterEdge", 0, sy * 0.59, 0.03, 1.72, 0.035, 0.04, color, M.Neon) end
end

-- ── 메인 홀 (buildMainHall 20363) ────────────────────────────────────────────
local WIN = { x0 = 4.6, x1 = 12.2, y0 = 2.3, y1 = 8.3 }
local function windowedWall(z, x0, x1, h, color)
    wall("z", z, x0, -WIN.x1, h, color)
    wall("z", z, -WIN.x0, -3, h, color)
    wall("z", z, 3, WIN.x0, h, color)
    wall("z", z, WIN.x1, x1, h, color)
    for _, sx in ipairs({ -1, 1 }) do
        local a, b = math.min(sx * WIN.x0, sx * WIN.x1), math.max(sx * WIN.x0, sx * WIN.x1)
        wall("z", z, a, b, WIN.y0, color, 0, true)
        wall("z", z, a, b, h, color, WIN.y1, true)
    end
end
local function mainHall()
    local h = 9.2
    floor("Floor", -15.5, -14, 15.3, 17.5, hex(0x232830), M.SmoothPlastic, 0)
    -- 천장: 양옆은 막고 세로 보조 빔(x=±7) 사이는 유리
    ceiling(-15.5, -13.5, -7, 17.5, h, hex(0x10151c))
    ceiling(7, -13.5, 15.5, 17.5, h, hex(0x10151c))
    ceiling(-7, -13.5, 7, 17.5, h, nil, true)
    for i = 0, 5 do
        local z = -13 + 2.5 + i * 5
        beam(0, h - 0.35, z, 29.4, 0.7, 0.55)
        neon("BeamGlow", 0, h - 0.71, z, 13.2, 0.04, 0.12, i % 2 == 0 and CYAN or VIOLET, 0.1)
    end
    for _, x in ipairs({ -7, 7 }) do beam(x, h - 0.1, 2, 0.5, 0.5, 29, hex(0x1c232b)) end
    for i = 0, 3 do
        for _, x in ipairs({ -6.5, 6.5 }) do
            box("LampHousing", x, h - 0.66, -13 + 4 + i * 7, 0.9, 0.1, 4.8, hex(0x39434f), M.Metal)
            strip(x, h - 0.74, -13 + 4 + i * 7, 0.7, 4.6)
        end
    end
    -- 벽 · 문
    wall("z", 17, -15, 15, h, RED)
    windowedWall(-13, -15, 15, h, CYAN)
    solid("DoorOverWallN", 0, 7.55, -13, 6, 3.4, 0.9, WALL, M.Metal)
    for _, x in ipairs({ -15, 15 }) do
        wall("x", x, -13, 0, h, CYAN)
        wall("x", x, 4, 17, h, CYAN)
    end
    doorFrame("x", -15, 0, 4, 5.2, GOLD, h)
    doorFrame("x", 15, 0, 4, 5.2, CYAN, h)
    doorFrame("z", -13, -3, 3, 5.6, VIOLET)
    -- 창틀 터널 (메인 홀 벽 → 대전 홀 벽)
    for _, sx in ipairs({ -1, 1 }) do
        local cx, w = sx * (WIN.x0 + WIN.x1) / 2, WIN.x1 - WIN.x0
        local c = sx < 0 and CYAN or VIOLET
        for _, y in ipairs({ WIN.y0, WIN.y1 }) do
            solid("WindowSill", cx, y, -14, w + 0.5, 0.18, 3.1, hex(0x3e4c60), M.Metal)
            neon("WindowGlow", cx, y, -12.42, w + 0.5, 0.08, 0.05, c)
        end
        for _, x in ipairs({ WIN.x0, WIN.x1 }) do
            solid("WindowSide", sx * x, (WIN.y0 + WIN.y1) / 2, -14, 0.18, WIN.y1 - WIN.y0, 3.1, hex(0x3e4c60), M.Metal)
            neon("WindowGlow", sx * x, (WIN.y0 + WIN.y1) / 2, -12.42, 0.08, WIN.y1 - WIN.y0, 0.05, c)
        end
        box("WindowGlass", cx, (WIN.y0 + WIN.y1) / 2, -13, w, WIN.y1 - WIN.y0, 0.05, hex(0x9fd8ff), M.SmoothPlastic, { tr = 0.95, solid = true, shadow = false })
        box("WindowMullion", cx, (WIN.y0 + WIN.y1) / 2, -13, 0.12, WIN.y1 - WIN.y0, 0.16, hex(0x3e4c60), M.Metal)
    end
    -- 메인 홀 벽과 대전 홀 벽 사이 빈 공간(1.1m)을 채운다: 문간 옆 · 문 위 · 창 둘레 (창으로 보이는 시야는 그대로)
    local JAMB = hex(0x273040)
    solid("DoorLinkTop", 0, 7.33, -14, 6.5, 3.94, 1.4, JAMB, M.Metal)
    for _, sx in ipairs({ -1, 1 }) do
        solid("DoorLinkJamb", sx * 3, 2.68, -14, 0.5, 5.36, 1.4, JAMB, M.Metal)
        solid("GapFill", sx * 3.88, 4.65, -14, 1.27, 9.3, 1.4, WALL, M.Metal)
        solid("GapFill", sx * 8.4, 1.12, -14, 7.77, 2.24, 1.4, WALL, M.Metal)
        solid("GapFill", sx * 8.4, 8.84, -14, 7.77, 0.92, 1.4, WALL, M.Metal)
        solid("GapFill", sx * 16.29, 4.7, -14, 8.02, 9.4, 1.4, WALL, M.Metal)
    end
    -- 네온 간판
    neonSign("SignDuels", "DUELS", hex(0xa96bff), frameAt(0, 7.55, -12.25), 7.4)
    neonSign("SignWeapons", "WEAPONS", GOLD, frameAt(-14.25, 6.6, 2, 90), 5.4)
    neonSign("SignTraining", "TRAINING", CYAN, frameAt(14.25, 6.6, 2, -90), 5.8)
    neonSign("SignSpaceFPS", "SPACE FPS", CYAN, frameAt(0, 6.6, 16.2, 180), 9.6, { bright = 2.4, range = 30 })
    local credit = at(frameAt(0, 3.75, 16.3, 180), "Credit", 0, 0, 0, 8.4, 0.8, 0.12, hex(0x080c14), M.SmoothPlastic)
    text(surface(credit, 1.4), "Label", "Coded by Pickle AI · Directed by si9maz · Made by Claude · Made in Korea", Color3.fromRGB(214, 232, 246), { 0.03, 0.2 }, { 0.94, 0.6 })
    -- 바닥: 노란 테두리 · 육각 인레이 · 위험 표시 띠 · 유도선
    for _, z in ipairs({ -12.3, 16.3 }) do neon("FloorBorder", 0, 0.012, z, 28.6, 0.03, 0.12, hex(0xffcf5c), 0.25) end
    for _, x in ipairs({ -14.3, 14.3 }) do neon("FloorBorder", x, 0.012, 2, 0.12, 0.03, 28.6, hex(0xffcf5c), 0.25) end
    for i, r in ipairs({ 7.7, 5.75, 3.85 }) do
        for k = 0, 5 do
            local a = math.rad(k * 60 + 30)
            part("FloorHex", CFrame.new(math.cos(a) * r * 0.866, 0.012, 2.2 + math.sin(a) * r * 0.866) * CFrame.Angles(0, -a + math.pi / 2, 0),
                Vector3.new(r, 0.02, i == 1 and 0.12 or 0.07), i == 1 and CYAN or (i == 2 and VIOLET or hex(0xffcf5c)), M.Neon, { tr = 0.3 })
        end
    end
    for i = -12, 12 do
        part("HazardStripe", CFrame.new(i * 1.05, 0.014, -11.4) * CFrame.Angles(0, math.rad(35), 0), Vector3.new(0.34, 0.02, 0.7), i % 2 == 0 and hex(0xffcf5c) or hex(0x191d24), M.SmoothPlastic)
    end
    neon("GuideLine", 0, 0.013, 12.6, 0.14, 0.02, 5.4, CYAN, 0.35)
    neon("GuideLine", 0, 0.013, -7.6, 0.14, 0.02, 6.6, CYAN, 0.35)
    -- 사물함 11개
    for i = 0, 10 do
        local x = -12.5 + i * 2.5
        solid("Locker", x, 1.25, 16.25, 2.1, 2.5, 0.7, hex(0x2c3d50), M.Metal)
        for _, dx in ipairs({ -0.52, 0.52 }) do
            box("LockerDoor", x + dx, 1.25, 15.88, 0.96, 2.36, 0.06, i % 2 == 0 and hex(0x35506a) or hex(0x3c4a63), M.Metal)
            for v = 0, 2 do box("LockerVent", x + dx, 2.08 + v * 0.1, 15.84, 0.5, 0.04, 0.02, hex(0x0f151c)) end
            box("LockerHandle", x + dx * 0.28, 1.2, 15.82, 0.05, 0.3, 0.06, hex(0xc4d0de))
        end
        for k = 0, 2 do neon("LockerLine", x - 0.55 + k * 0.55, 0.62, 15.83, 0.06, 0.7, 0.02, k == 1 and hex(0xffcf5c) or CYAN) end
    end
    -- 상자 · 벤치 · 자판기
    for i, c in ipairs({ { -11.5, -10.5, 1.7 }, { -9.6, -10.9, 1.2 }, { 11.2, -10.4, 1.6 }, { 11.9, 14.6, 1.4 } }) do
        crateBox(c[1], 0, c[2], c[3], (i - 1) * 23, GOLD)
        if i % 2 == 1 then crateBox(c[1] + 0.1, c[3], c[2], c[3] * 0.7, 40, CYAN) end
    end
    for _, x in ipairs({ -8.5, 8.5 }) do
        solid("HallBench", x, 0.6, 12.5, 3.4, 0.12, 0.8, hex(0x4a5a6e), M.Metal)
        box("HallBenchPad", x, 0.7, 12.5, 3.3, 0.1, 0.72, x < 0 and hex(0x2c7aa8) or hex(0x96345f), M.Fabric)
        neon("HallBenchGlow", x, 0.53, 12.5, 3.3, 0.03, 0.84, x < 0 and CYAN or RED)
        for _, dx in ipairs({ -1.5, 1.5 }) do box("HallBenchLeg", x + dx, 0.28, 12.5, 0.16, 0.56, 0.7, hex(0x20272f)) end
    end
    for _, x in ipairs({ -13.7, 13.7 }) do
        local c = x < 0 and CYAN or hex(0xff3d7f)
        solid("Vending", x, 1.2, 14.2, 1.3, 2.4, 0.9, hex(0x1d2631), M.Metal)
        box("VendingGlass", x - 0.14, 1.45, 13.74, 0.86, 1.5, 0.05, c, M.Neon, { tr = 0.72 })
        for r = 0, 3 do
            box("VendingShelf", x - 0.14, 0.82 + r * 0.38, 13.71, 0.86, 0.03, 0.08, hex(0xb8c6d4))
            for k = 0, 3 do
                part("VendingCan", CFrame.new(x - 0.46 + k * 0.21, 0.98 + r * 0.38, 13.7) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(0.24, 0.13, 0.13),
                    ({ CYAN, RED, hex(0xffcf5c), GREEN, VIOLET })[(r * 2 + k) % 5 + 1], M.SmoothPlastic, { shape = Enum.PartType.Cylinder })
            end
        end
        neon("VendingTop", x, 2.32, 13.73, 1.2, 0.2, 0.04, c)
        neon("VendingKeys", x + 0.45, 1.5, 13.73, 0.2, 0.34, 0.04, GREEN)
        box("VendingSlot", x - 0.1, 0.4, 13.73, 0.8, 0.26, 0.04, hex(0x0a0e14))
        light(neon("VendingGlow", x, 0.05, 13.65, 1.2, 0.03, 0.05, c), c, 1, 9)
    end
end

-- 벽면 부스: 바닥 원판은 발판(MapBuilder.makePad)이 그리고, 여기서는 뒤판 · 화면 · 간판을 만든다
local function booth(f, w, h, color, title, sub, lines)
    at(f, "BoothBack", 0, h / 2, -1.55, w, h, 0.22, hex(0x1a2130), M.Metal, { solid = true })
    for _, sx in ipairs({ -1, 1 }) do
        at(f, "BoothPillar", sx * w / 2, h / 2, -1.5, 0.24, h + 0.1, 0.36, STEEL, M.DiamondPlate)
        at(f, "BoothEdge", sx * (w / 2 - 0.16), h / 2, -1.42, 0.05, h * 0.92, 0.04, color, M.Neon)
    end
    at(f, "BoothTop", 0, h + 0.05, -1.4, w + 0.3, 0.16, 0.7, STEEL, M.Metal)
    at(f, "BoothTopGlow", 0, h - 0.05, -1.1, w, 0.05, 0.05, color, M.Neon)
    neonSign("BoothSign", title, color, f * CFrame.new(0, h - 0.75, -1.36), w * 0.88, { h = 1.15, single = true, range = 15, bright = 1.4, sub = not lines and sub or nil })
    if not lines then return end -- 화면 대신 다른 것을 다는 부스 (커뮤니티 문)
    local scr = at(f, "BoothScreen", 0, h - 2.3, -1.4, w * 0.8, 1.5, 0.05, color:Lerp(Color3.new(0, 0, 0), 0.84), M.SmoothPlastic)
    local g = surface(scr, 1.5)
    text(g, "Sub", sub, color, { 0.04, 0.06 }, { 0.92, 0.24 })
    for i, l in ipairs(lines) do
        text(g, "Line" .. i, l, Color3.fromRGB(222, 236, 248), { 0.06, 0.14 + i * 0.2 }, { 0.88, 0.17 }, { align = Enum.TextXAlignment.Left })
    end
    return g
end
local function mannequin(f, x, z, body, hat, trim)
    cyl(f, "MannequinStand", x, 0.18, z, 1.0, 0.36, hex(0x2b3442), M.Metal, { solid = true })
    cyl(f, "MannequinRing", x, 0.38, z, 0.92, 0.04, GOLD, M.Neon)
    local skin = hex(0xd9e2ec)
    for _, dx in ipairs({ -0.13, 0.13 }) do cyl(f, "MannequinLeg", x + dx, 0.82, z, 0.2, 0.84, hex(0x2d3646), M.Fabric) end
    at(f, "MannequinTorso", x, 1.55, z, 0.56, 0.66, 0.32, body, M.Fabric)
    at(f, "MannequinBelt", x, 1.24, z, 0.58, 0.08, 0.34, trim, M.Metal)
    for _, sx in ipairs({ -1, 1 }) do
        ball(f, "MannequinShoulder", x + sx * 0.34, 1.78, z, 0.3, trim, M.Metal)
        part("MannequinArm", f * CFrame.new(x + sx * 0.4, 1.46, z) * CFrame.Angles(0, 0, math.rad(90 + sx * 8)), Vector3.new(0.64, 0.17, 0.17), body, M.Fabric, { shape = Enum.PartType.Cylinder })
    end
    ball(f, "MannequinHead", x, 2.1, z, 0.36, skin, M.SmoothPlastic)
    if hat == "wizard" then
        cyl(f, "HatBrim", x, 2.26, z, 0.7, 0.04, trim, M.Fabric)
        for i = 0, 4 do cyl(f, "HatCone", x, 2.33 + i * 0.12, z, 0.4 - i * 0.08, 0.12, i == 0 and GOLD or trim, M.Fabric) end
    else
        ball(f, "HelmetShell", x, 2.14, z, 0.44, trim, M.Metal, { reflect = 0.15 })
        at(f, "HelmetVisor", x, 2.12, z + 0.17, 0.34, 0.1, 0.14, CYAN, M.Neon)
        at(f, "HelmetCrest", x, 2.38, z, 0.06, 0.2, 0.42, RED, M.Fabric)
    end
end
local function mainBooths()
    -- 옷장 (동쪽 벽) · 커뮤니티/피드백 (서쪽 벽)
    local f = frameAt(12.95, 0, 8.9, -90)
    booth(f, 4.9, 4.3, GOLD, "WARDROBE", "옷장 · 의상 73벌", { "발판에 올라서면 열려요", "모자 · 상의 · 하의" })
    mannequin(f, -1.9, -0.75, hex(0x6b4fd0), "wizard", hex(0x43309a))
    mannequin(f, 1.9, -0.75, hex(0x8a97a8), "knight", hex(0xb9c6d6))
    f = frameAt(-12.95, 0, 8.9, 90)
    booth(f, 4.9, 4.9, VIOLET, "COMMUNITY", "커뮤니티 · 리더보드 방 입구")
    -- 빛나는 문: 안쪽으로 작아지는 테두리로 깊이를 낸다 (들어가려고 다가서면 앞 발판이 이동시킨다)
    at(f, "PortalDeep", 0, 1.72, -1.42, 2.5, 3.3, 0.04, hex(0x1b1036), M.SmoothPlastic)
    for i = 0, 3 do
        local k, c = 1 - i * 0.2, VIOLET:Lerp(CYAN, i / 3)
        local dw, dh, th, z = 2.5 * k, 3.3 * k, 0.1 - i * 0.018, -1.3 - i * 0.025
        for _, sx in ipairs({ -1, 1 }) do
            at(f, "PortalFrame", sx * dw / 2, 1.72, z, th, dh, th, c, M.Neon, { tr = i * 0.15 })
            at(f, "PortalFrame", 0, 1.72 + sx * dh / 2, z, dw + th, th, th, c, M.Neon, { tr = i * 0.15 })
        end
    end
    local mist = at(f, "PortalMist", 0, 1.72, -1.34, 2.3, 3.1, 0.05, VIOLET, M.Neon, { tr = 0.8 })
    local em = Instance.new("ParticleEmitter")
    em.Color = ColorSequence.new(VIOLET, CYAN)
    em.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.28), NumberSequenceKeypoint.new(1, 0) })
    em.Rate, em.Lifetime, em.Speed = 14, NumberRange.new(0.8, 1.5), NumberRange.new(1, 2.4)
    em.EmissionDirection, em.SpreadAngle = Enum.NormalId.Back, Vector2.new(20, 20)
    em.LightEmission, em.LightInfluence = 1, 0
    em.Parent = mist
    -- 시작 위치에서 보이는 안내판 (문이 시야 왼쪽 밖에 있어서)
    local way = frameAt(-5.2, 0, 3.6, 26)
    cyl(way, "WayPost", 0, 1.1, -0.1, 0.12, 2.2, STEEL, M.Metal, { solid = true })
    cyl(way, "WayFoot", 0, 0.05, -0.1, 0.8, 0.1, STEEL, M.DiamondPlate)
    neonSign("SignCommunityWay", "◀ 커뮤니티 · 리더보드", VIOLET, way * CFrame.new(0, 2.5, 0), 3.6, { h = 0.9, single = true, bright = 0.8, range = 9 })
    at(f, "ConsolePost", -2.0, 0.51, -0.7, 0.95, 1.02, 0.6, hex(0x2c384a), M.Metal, { solid = true })
    part("ConsoleKeys", f * CFrame.new(-2.0, 1.08, -0.62) * CFrame.Angles(math.rad(16), 0, 0), Vector3.new(0.82, 0.05, 0.4), CYAN, M.Neon, { tr = 0.35 })
    part("ConsoleScreen", f * CFrame.new(-2.0, 1.42, -0.86) * CFrame.Angles(math.rad(-14), 0, 0), Vector3.new(0.8, 0.5, 0.05), VIOLET, M.Neon, { tr = 0.25 })
    -- 미션 보드 (북서쪽) — 원본 X=-8.9, Z=-7.2
    f = frameAt(-8.9, 0, -7.2)
    for _, dx in ipairs({ -1.72, 1.72 }) do cyl(f, "BoardPost", dx, 1.55, -1.52, 0.22, 3.1, STEEL, M.Metal, { solid = true }) end
    at(f, "MissionFrame", 0, 2.62, -1.5, 4.9, 2.9, 0.16, hex(0x1a2130), M.Metal, { solid = true })
    for _, sy in ipairs({ -1, 1 }) do at(f, "MissionEdge", 0, 2.62 + sy * 1.4, -1.4, 4.8, 0.06, 0.05, hex(0xffd166), M.Neon) end
    local g = surface(at(f, "MissionFace", 0, 2.62, -1.4, 4.6, 2.56, 0.04, hex(0x0e1622), M.SmoothPlastic), 1.5)
    text(g, "Title", "오늘의 미션", hex(0xffd166), { 0.05, 0.05 }, { 0.9, 0.2 })
    for i, l in ipairs({ "7일 출석 보상", "일일 미션 3개", "주간 미션 2개", "배지 8종" }) do
        text(g, "Row" .. i, "●  " .. l, i % 2 == 0 and CYAN or Color3.fromRGB(226, 238, 248), { 0.1, 0.13 + i * 0.165 }, { 0.8, 0.14 }, { align = Enum.TextXAlignment.Left })
    end
    neonSign("SignMissions", "MISSIONS", hex(0xffd166), f * CFrame.new(0, 4.62, -1.42), 4.0, { h = 1.0, single = true, bright = 1.6, range = 18 })
    -- 순위표 (동쪽 벽 트로피 진열장 옆)
    f = frameAt(14.42, 0, -3.1, -90)
    at(f, "RankFrame", 0, 2.4, 0, 2.5, 2.9, 0.14, hex(0x1a2130), M.Metal)
    g = surface(at(f, "RankFace", 0, 2.4, 0.08, 2.3, 2.7, 0.04, hex(0x140f1a), M.SmoothPlastic), 1.5)
    text(g, "Title", "순위표", ORANGE, { 0.05, 0.06 }, { 0.9, 0.24 })
    for i, l in ipairs({ "레벨 · 처치", "배틀 승리", "최고 웨이브", "스토리 · 코인" }) do
        text(g, "Row" .. i, l, ({ hex(0xffcf5c), hex(0xd6e0ea), hex(0xe0955c), hex(0xd6e0ea) })[i], { 0.08, 0.2 + i * 0.16 }, { 0.84, 0.13 })
    end
end
local function mainDecor()
    plant(-13.6, -11.6); plant(13.6, -11.6, 1.1); plant(-7.4, -11.9, 0.9); plant(7.4, -11.9, 0.9)
    plant(10.5, 5.4, 0.85); plant(-10.6, 5.4, 0.85)
    globeStand(-13.6, 5.4)
    standLamp(11.5, 11.9); standLamp(-11.5, 11.9)
    trophyCase(-14.2, -6.0, 90, GOLD); trophyCase(14.2, -6.0, -90, CYAN)
    sofa(-4.9, 14.6, 180, CYAN); sofa(4.9, 14.6, 180, RED)
    waterCooler(-14.1, 12.2, 90)
    crates(12.4, -12.0, 3, 0.95); crates(-13.8, -9.4, 2, 0.8)
    poster(-14.5, 2.9, 5.5, 90, CYAN, "RULES", "대기실에서는 사격 금지")
    poster(14.5, 2.9, 5.5, -90, hex(0xffcf5c), "TIPS", "C 로 슬라이드 · V 로 시점 전환")
    neonSign("SignSeason", "SEASON 07", CYAN, frameAt(-14.4, 6.2, -9.0, 90), 3.8, { single = true })
    neonSign("SignRanked", "RANKED", RED, frameAt(14.4, 6.2, -9.0, -90), 3.4, { single = true })
end

-- ── 무기 상점 (buildWeaponsRoom 20456) ─────────────────────────────────────
local function weaponsRoom()
    local x0, x1, z0, z1, h = -44, -16, -10, 12, 7.4
    floor("WeaponsFloor", x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, hex(0x1e2127), M.SmoothPlastic, 0)
    ceiling(x0 - 0.5, z0 - 0.5, x1 + 0.4, z1 + 0.5, h, hex(0x0c1118))
    wall("z", z0, x0, x1, h, GOLD); wall("z", z1, x0, x1, h, GOLD)
    wall("x", x0, z0, z1, h, GOLD)
    wall("x", x1, z0, 0, h, GOLD); wall("x", x1, 4, z1, h, GOLD)
    doorFrame("x", x1, 0, 4, 4.6, GOLD, h)
    for i = 0, 3 do
        local z = z0 + 3 + i * 5.4
        beam(-30, h - 0.4, z, 27, 0.3, 0.4, hex(0x1d242c))
        for k = 0, 3 do strip(-42 + k * 6.2, h - 0.58, z, 1.5, 0.34, hex(0xfff0cf)) end
    end
    neonSign("SignWeaponsBig", "WEAPONS", GOLD, frameAt(-30, 6.0, z0 + 0.62), 8.4, { h = 1.7, bright = 2.2, range = 30 })
    -- 바닥 진열대 12개 (2열 × 6) — 총은 client/LobbyDecor 가 올린다
    local cases = Instance.new("Folder")
    cases.Name = "Showcases"
    cases.Parent = root
    for i = 0, 11 do
        local x, z = -19.6 - (i % 6) * 4.1, i < 6 and -4.3 or 4.9
        solid("CaseBase", x, 0.46, z, 1.95, 0.92, 1.95, hex(0x252c36), M.Metal)
        box("CaseKick", x, 0.06, z, 2.05, 0.12, 2.05, hex(0x3b4654), M.DiamondPlate)
        box("CaseCap", x, 2.85, z, 1.95, 0.1, 1.95, hex(0x2c3540), M.Metal)
        for _, a in ipairs({ -0.88, 0.88 }) do
            for _, b in ipairs({ -0.88, 0.88 }) do box("CasePost", x + a, 1.87, z + b, 0.07, 1.9, 0.07, hex(0x8f9dad), M.Metal) end
        end
        box("CaseGlass", x, 1.87, z, 1.76, 1.85, 1.76, hex(0xbfeeff), M.Glass, { tr = 0.9, solid = true, shadow = false })
        local spot = box("CaseSpot", x, 1.78, z, 0.1, 0.1, 0.1, GOLD, M.SmoothPlastic, { tr = 1, parent = cases })
        spot:SetAttribute("Index", i + 1)
    end
    -- 벽걸이 랙 2줄 × 6
    for row, y in ipairs({ 3.95, 2.0 }) do
        box("RackBoard", -30, y, z0 + 0.62, 11.6, 1.5, 0.22, hex(0x232d38), M.DiamondPlate)
        neon("RackRail", -30, y - 0.72, z0 + 0.78, 11.4, 0.06, 0.08, GOLD)
        neon("RackRail", -30, y + 0.72, z0 + 0.78, 11.4, 0.04, 0.06, GOLD, 0.3)
        for i = 0, 5 do
            local spot = box("RackSpot", -30 + (i - 2.5) * 1.9, y + 0.12, z0 + 0.98, 0.1, 0.1, 0.1, GOLD, M.SmoothPlastic, { tr = 1, parent = cases })
            spot:SetAttribute("Index", 12 + (row - 1) * 6 + i + 1)
            spot:SetAttribute("Wall", true)
        end
    end
    -- 계산대
    local f = frameAt(-21.5, 0, 10.4, 180)
    at(f, "Checkout", 0, 0.54, 0, 8.4, 1.08, 1.4, hex(0x2f3b4a), M.Metal, { solid = true })
    at(f, "CheckoutTop", 0, 1.12, 0, 8.6, 0.08, 1.6, hex(0x4a5868), M.Marble, { reflect = 0.1 })
    at(f, "CheckoutGlow", 0, 1.05, 0.72, 8.4, 0.05, 0.04, GOLD, M.Neon)
    for k = -3, 3 do at(f, "CheckoutPanel", k * 1.18, 0.54, 0.72, 1.0, 0.78, 0.05, k % 2 == 0 and hex(0x3d4c5e) or hex(0x4c4130), M.DiamondPlate) end
    for i, dx in ipairs({ -2.9, 0, 2.9 }) do
        at(f, "MonitorStand", dx, 1.26, -0.2, 0.2, 0.24, 0.2, STEEL, M.Metal)
        at(f, "Monitor", dx, 1.82, -0.24, 1.5, 0.9, 0.09, hex(0x0d1218), M.SmoothPlastic)
        local scr = at(f, "MonitorFace", dx, 1.82, -0.18, 1.38, 0.78, 0.03, hex(0x0a141c), M.SmoothPlastic)
        local g = surface(scr, 1.6)
        text(g, "T", ({ "BUY", "PULSE SHOP", "EQUIP" })[i], i == 2 and CYAN or GOLD, { 0.06, 0.12 }, { 0.88, 0.4 }, { font = FONT_NEON })
        text(g, "S", ({ "코인으로 구매", "무기 26종", "바로 장착" })[i], Color3.fromRGB(220, 234, 246), { 0.06, 0.58 }, { 0.88, 0.26 })
    end
    at(f, "PosBody", 3.7, 1.32, 0.15, 0.5, 0.32, 0.4, hex(0x2a3440), M.SmoothPlastic)
    part("PosScreen", f * CFrame.new(3.7, 1.5, 0.22) * CFrame.Angles(math.rad(-50), 0, 0), Vector3.new(0.42, 0.3, 0.03), GREEN, M.Neon, { tr = 0.2 })
    neonSign("SignCheckout", "CHECKOUT", GREEN, frameAt(-21.5, 4.0, z1 - 0.62, 180), 5.4)
    neonSign("SignBuyEquip", "BUY · EQUIP", GOLD, frameAt(-33.5, 5.0, z1 - 0.62, 180), 4.6, { single = true })
    for _, z in ipairs({ -0.2, 1.0 }) do neon("AisleLine", -30, 0.012, z, 26, 0.02, 0.14, GOLD, 0.1) end
    for _, z in ipairs({ -7.0, 7.6 }) do neon("AisleLine", -30, 0.012, z, 26, 0.02, 0.06, GOLD, 0.5) end
    for k = 0, 9 do neon("GridLine", -42.6 + k * 2.75, 0.011, 0.6, 0.04, 0.02, 20.4, GOLD, 0.72) end
    -- 장식
    plant(-42.7, -9.1); plant(-42.7, 10.7, 1.1); plant(-17.4, -9.1, 0.9); plant(-17.0, -1.6, 0.85); plant(-17.0, 6.6, 0.85)
    trophyCase(-43.2, -5.4, 90, GOLD); trophyCase(-43.2, 6.6, 90, ORANGE)
    sofa(-34.4, 10.6, 180, GOLD); bench(-29.4, 10.8, 180)
    crates(-41.4, 10.2, 3, 1.0); crates(-38.0, 10.7, 2, 0.85)
    standLamp(-41.4, -8.8); standLamp(-18.6, -8.8)
end

-- ── 대전 홀 (buildDuelsHall 20772) ──────────────────────────────────────────
-- 유리 칸막이 · 난간 · 앞 기둥 (buildPadBooth)
local function padBooth(x, z, halfW, back, front, color)
    local mid, len = z + (back + front) / 2, front - back
    for _, sx in ipairs({ -1, 1 }) do
        box("BoothGlass", x + sx * halfW, 0.57, mid, 0.085, 1.14, len, color, M.Glass, { tr = 0.55, solid = true, shadow = false })
        neon("BoothRail", x + sx * halfW, 1.165, mid, 0.105, 0.05, len, color)
        for _, zz in ipairs({ back, front }) do box("BoothPost", x + sx * halfW, 0.62, z + zz, 0.13, 1.24, 0.13, STEEL, M.Metal) end
    end
end
local function duelsHall()
    local x0, x1, z0, z1, h = -20, 20, -34, -15, 10
    local duelsFloor = floor("DuelsFloor", x0 - 0.5, z0 - 0.5, x1 + 0.5, -14, hex(0x1b1a2e), M.SmoothPlastic, 0)
    duelsFloor.Position -= Vector3.new(0, 0.03, 0) -- 메인 홀 바닥과 겹치는 문턱이 번쩍이지 않게
    ceiling(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5, h, nil, true)
    solid("RoofLip", 0, 9.8, -14.05, 41, 0.9, 1.3, WALL, M.Metal)
    -- 북쪽: 가운데 간판 벽 + 양옆 통유리 (바깥 우주)
    wall("z", z0, -6.4, 6.4, h, VIOLET)
    for _, sx in ipairs({ -1, 1 }) do
        local a, b = math.min(sx * 6.4, sx * 20), math.max(sx * 6.4, sx * 20)
        wall("z", z0, a, b, 2.4, VIOLET, 0, true)
        neon("PanoramaGlow", (a + b) / 2, 2.42, z0 + 0.42, 13.6, 0.08, 0.08, VIOLET)
        box("PanoramaGlass", (a + b) / 2, 6.2, z0, 13.6, 7.6, 0.08, hex(0x9fd8ff), M.SmoothPlastic, { tr = 0.94, solid = true, shadow = false })
        for k = 1, 3 do box("PanoramaMullion", sx * (6.4 + k * 3.4), 6.2, z0, 0.14, 7.6, 0.3, hex(0x39445a), M.Metal) end
        box("PanoramaTop", (a + b) / 2, h - 0.1, z0, 13.6, 0.3, 0.6, STEEL, M.Metal)
    end
    windowedWall(z1, x0, x1, h, VIOLET)
    solid("DoorOverWallS", 0, 7.95, z1, 6, 4.2, 0.9, WALL, M.Metal)
    wall("x", x0, z0, z1, h, VIOLET); wall("x", x1, z0, z1, h, VIOLET)
    doorFrame("z", z1, -3, 3, 5.6, VIOLET)
    for i = 0, 4 do -- 천장 트러스 + 형광등
        local z = z0 + 2.4 + i * 3.9
        beam(0, h - 0.5, z, 39, 0.4, 0.4, hex(0x262e38))
        beam(0, h - 1.05, z, 39, 0.16, 0.24, hex(0x313c4a))
        for k = -6, 6 do
            part("TrussWeb", CFrame.new(k * 3, h - 0.78, z) * CFrame.Angles(0, 0, math.rad(k % 2 == 0 and 24 or -24)), Vector3.new(1.3, 0.1, 0.1), hex(0x39465a), M.Metal)
        end
        strip(0, h - 1.16, z, 30, 0.2, hex(0xd8e8ff))
    end
    -- 바닥 회로 무늬 + 활주로
    for _, x in ipairs({ -0.75, 0.75 }) do neon("Runway", x, 0.017, -24, 0.16, 0.02, 17.6, CYAN, 0.1) end
    for i = 0, 5 do neon("RunwayStep", 0, 0.022, -17.2 - i * 2.6, 1.2, 0.02, 0.1, CYAN, 0.35) end
    for _, x in ipairs({ -2.6, 2.6, -10, 10, -17.6, 17.6 }) do neon("CircuitLine", x, 0.011, -24.4, 0.06, 0.02, 18, VIOLET, 0.3) end
    for _, z in ipairs({ -16.6, -21.4, -23.6, -26.2, -31.6 }) do neon("CircuitLine", 0, 0.005, z, 38, 0.02, 0.06, z == -23.6 and CYAN or VIOLET, 0.35) end
    -- 간판
    neonSign("SignDuelsBig", "DUELS", VIOLET, frameAt(0, 7.6, z0 + 0.6), 10, { bright = 3, range = 40 })
    neonSign("SignMatchPads", "MATCH PADS", CYAN, frameAt(0, 7.3, z1 - 0.6, 180), 5.2)
    neonSign("SignSolo", "SOLO", CYAN, frameAt(-19.4, 4.6, -18.9, 90), 2.6, { single = true, range = 14 })
    neonSign("SignTeam", "TEAM", ORANGE, frameAt(-19.4, 4.6, -28.9, 90), 2.6, { single = true, range = 14 })
    -- 매치 발판: 솔로 4 + 다인용 4 (원판·판정은 GameConfig.PADS → makePad)
    local multi = 0
    for _, cfg in ipairs(GameConfig.PADS) do
        if cfg.match == "solo" then
            padBooth(cfg.x, cfg.z, 2.55, -2.45, 1.55, cfg.color)
            for i = 0, 4 do
                local a = i / 5 * math.pi * 2 - math.pi / 2
                neon("SoloTick", cfg.x + math.cos(a) * 1.02, 0.19, cfg.z + math.sin(a) * 1.02, 0.24, 0.05, 0.24, cfg.color, 0.2)
            end
            lamp(cfg.x, 1.4, cfg.z, cfg.color, 1.3, 14)
        elseif cfg.match then
            multi += 1
            local c, f = cfg.color, frameAt(cfg.x, 0, cfg.z)
            solid("MultiStage", cfg.x, 0.07, cfg.z, 5.9, 0.14, 3.5, c:Lerp(hex(0x101a26), 0.72), M.Metal)
            for _, sz in ipairs({ -1, 1 }) do neon("MultiEdge", cfg.x, 0.145, cfg.z + sz * 1.72, 6.0, 0.05, 0.09, c) end
            for _, dx in ipairs({ -1.42, 1.42 }) do
                cyl(f, "SlotRing", dx, 0.2, 0, 2.2, 0.12, c, M.Neon)
                cyl(f, "SlotPad", dx, 0.21, 0, 1.86, 0.14, hex(0x17232f), M.Metal)
                cyl(f, "SlotCore", dx, 0.22, 0, 0.9, 0.14, c, M.Neon, { tr = 0.55 })
            end
            padBooth(cfg.x, cfg.z, 3.35, -1.98, 1.92, c)
            neonSign("SignMulti", cfg.title, c, f * CFrame.new(0, 3.3, -1.3), 3.4, { bright = 1.4, range = 16 })
            -- 전광판
            at(f, "BillFrame", 0, 5.25, -1.38, 5.75, 2.3, 0.14, c:Lerp(hex(0x121a24), 0.55), M.Metal)
            local g = surface(at(f, "BillFace", 0, 5.25, -1.3, 5.5, 2.06, 0.04, hex(0x070a10), M.SmoothPlastic), 1.8)
            text(g, "Mode", cfg.match == "duel" and "DUEL" or "SURVIVAL", c, { 0.04, 0.06 }, { 0.6, 0.24 }, { align = Enum.TextXAlignment.Left, font = FONT_NEON })
            text(g, "Pad", "PAD " .. multi, Color3.new(1, 1, 1), { 0.7, 0.08 }, { 0.26, 0.18 }, { align = Enum.TextXAlignment.Right })
            text(g, "Name", cfg.match == "duel" and "1 : 1 대전" or "협동 서바이벌", Color3.fromRGB(232, 240, 250), { 0.04, 0.38 }, { 0.92, 0.26 }, { align = Enum.TextXAlignment.Left })
            text(g, "Hint", "발판에 올라서면 게임 선택이 열려요", c:Lerp(Color3.new(1, 1, 1), 0.6), { 0.04, 0.72 }, { 0.92, 0.17 }, { align = Enum.TextXAlignment.Left })
            for _, dx in ipairs({ -2.68, 2.68 }) do cyl(f, "BillPost", dx, 2.6, -1.44, 0.18, 5.2, hex(0x3a485a), M.Metal, { solid = true }) end
            lamp(cfg.x, 2.6, cfg.z + 0.6, c, 1.8, 18)
        end
    end
    -- 스토리 출격 포털 (홀 안쪽 가운데)
    local gz = -31.4
    for _, sx in ipairs({ -1, 1 }) do
        solid("GatePillar", sx * 2.5, 2.4, gz, 0.6, 4.8, 0.9, hex(0x2a3244), M.Metal)
        for _, y in ipairs({ 0.35, 2.4, 4.5 }) do box("GateBand", sx * 2.5, y, gz, 0.72, 0.18, 1.02, hex(0xb9924a), M.Metal, { reflect = 0.15 }) end
        neon("GateNeon", sx * 2.155, 2.4, gz, 0.06, 4.4, 0.3, RED)
    end
    solid("GateTop", 0, 5.0, gz, 5.9, 0.5, 1.0, hex(0x2a3244), M.Metal)
    neon("GateNeonTop", 0, 4.72, gz, 4.3, 0.06, 0.3, RED)
    neonSign("SignStory", "STORY", RED, frameAt(0, 5.62, gz + 0.35), 3.6, { h = 0.95, single = true, bright = 1.8 })
    -- 장식
    plant(-18.7, -32.7); plant(18.7, -32.7, 1.1); plant(-18.7, -16.4, 0.95); plant(18.7, -16.4); plant(-10.9, -32.7); plant(10.9, -32.7)
    bench(-18.9, -23.6, 90); bench(18.9, -23.6, -90)
    trophyCase(-5.6, -33.15, 0, hex(0xffcf5c)); trophyCase(5.6, -33.15, 0, VIOLET)
    crates(-13.2, -33.0, 2, 0.8); crates(12.6, -33.0, 2, 0.8)
    standLamp(-3.6, -32.6); standLamp(3.6, -32.6)
    cone(-4.6, -16.4); cone(4.6, -16.4)
end

function LobbyBuilder.build(folder)
    local function room(name, fn)
        local f = Instance.new("Folder")
        f.Name = name
        root = f
        fn()
        f.Parent = folder
        task.wait()
    end
    room("MainHall", mainHall)
    room("MainBooths", mainBooths)
    room("MainDecor", mainDecor)
    room("WeaponsRoom", weaponsRoom)
    room("DuelsHall", duelsHall)
    -- 방마다 큰 조명 (lobbyGlowA~D: 위치·색은 원본)
    room("Lights", function()
        for _, z in ipairs({ -7, 2.5, 11 }) do lamp(0, 7.4, z, hex(0xcfe9ff), z == 2.5 and 0.85 or 0.55, 46, z == 2.5) end
        for _, x in ipairs({ -23, -30, -37 }) do lamp(x, 6.2, 1, hex(0xffe0b8), 0.95, 42, x == -30) end
        for _, x in ipairs({ -11, 0, 11 }) do lamp(x, 7.6, -24, hex(0xc9b8ff), 0.9, 50, x == 0) end
    end)
    root = nil
end

return LobbyBuilder
