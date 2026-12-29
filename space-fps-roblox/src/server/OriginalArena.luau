--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — OriginalArena (ModuleScript, Server)
--  원본 웹 게임의 맵(전투 7종 · 스토리 행성 24종)을 좌표 · 크기 · 색 그대로 조립한다
--    자료: OriginalMaps/<맵 id>.luau (원본 buildMap 을 실행해 뽑은 값, 단위 m)
--    OriginalArena.build(folder, id, cx, cz, sign) → { nav, start, spawns, targets, bounds } · 자료가 없으면 nil
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local ArenaNav = require(script.Parent:WaitForChild("ArenaNav"))
local Maps = script.Parent:WaitForChild("OriginalMaps")

local OriginalArena = {}
local S = 3
local M = Enum.Material
-- 원본 텍스처 종류 → 로블록스 재질
local MATERIAL = {
    glow = M.Neon, metal = M.Metal, cyber = M.Metal, steel = M.Metal, panel = M.DiamondPlate, stone = M.Cobblestone, sand = M.Sandstone,
    ice = M.Ice, concrete = M.Concrete, rock = M.Rock, lava = M.Basalt, violet = M.Slate, bio = M.Slate,
}
local FLOOR = {
    neon = M.SmoothPlastic, stone = M.Cobblestone, sand = M.Sand, ice = M.Snow, concrete = M.Concrete, mars = M.Ground, rock = M.SmoothPlastic, glacier = M.SmoothPlastic,
    orbit = M.SmoothPlastic, fortress = M.SmoothPlastic, ember = M.Basalt, steel = M.DiamondPlate, violet = M.Slate, bio = M.Slate, cyber = M.SmoothPlastic,
}
local GRID = { neon = true, cyber = true, orbit = true, steel = true, mars = true, rock = true, glacier = true, fortress = true } -- 바닥에 빛나는 줄눈이 있는 스타일

local function color(hex) return Color3.fromRGB(hex // 65536, hex // 256 % 256, hex % 256) end

-- 새까만 덩어리로 보이지 않게 명도에 바닥값을 준다
local function visible(c)
    local h, s, v = c:ToHSV()
    if h > 0.6 and h < 0.9 and s > 0.3 then return Color3.fromHSV(h, s * 0.6, math.min(0.42 + 0.5 * v, 0.72)) end -- 보라는 같은 명도라도 훨씬 어둡게 보인다
    return Color3.fromHSV(h, s * 0.9, math.min(0.3 + 0.5 * v, 0.72)) -- 밝은 모래 · 눈이 하얗게 날아가지 않게 위쪽도 누른다
end

function OriginalArena.build(folder, id, cx, cz, signAnchor)
    local module = Maps:FindFirstChild(id)
    if not module then return nil end
    local data = require(module)
    local origin = CFrame.new(cx * S, 0, cz * S)
    local farFolder = Instance.new("Folder")
    farFolder.Name = "Far"
    farFolder.Parent = folder

    local byPos = {} -- 윤곽선을 붙일 소품 찾기
    local function key(x, y, z) return string.format("%.1f/%.1f/%.1f", x, y, z) end

    local function add(class, row, cf, size, shape)
        local glow, op, far = row[9] == "glow", row[10], row[11] == 1
        local p = Instance.new(class)
        p.Name = far and "FarScenery" or glow and "Glow" or "Prop"
        p.Anchored = true
        p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
        if shape then p.Shape = shape end
        p.Size = Vector3.new(math.max(size.X, 0.05), math.max(size.Y, 0.05), math.max(size.Z, 0.05))
        p.CFrame = cf
        p.Material = MATERIAL[row[9]] or M.SmoothPlastic
        p.Color = glow and color(row[8]) or visible(color(row[8]))
        p.Transparency = glow and op >= 1 and 0 or math.clamp(1 - op, 0, 0.95)
        local solid = not glow and not far and op >= 0.9
        p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = solid, solid, false, solid
        p.Parent = far and farFolder or folder
        return p
    end

    -- 원뿔 · 뾰족탑: 모서리 쐐기 4개로 만든 사각뿔
    local function pyramid(row, cf, r, h)
        for q = 0, 3 do
            add("CornerWedgePart", row, cf * CFrame.Angles(0, q * math.pi / 2, 0) * CFrame.new(-r / 2, 0, r / 2), Vector3.new(r, h, r))
        end
    end
    local UP = CFrame.Angles(0, 0, math.pi / 2) -- 로블록스 원기둥은 X 축으로 눕는다
    local BUILD = {
        [1] = function(row, cf) return add("Part", row, cf, Vector3.new(row[5], row[6], row[7]) * S) end,
        [2] = function(row, cf) -- 위아래 반지름이 다르면 토막으로 나눈다
            local top, bottom, h = row[5], row[6], row[7]
            local n = math.abs(top - bottom) > math.max(top, bottom) * 0.12 and 3 or 1
            for i = 1, n do
                local r = bottom + (top - bottom) * (i - 0.5) / n
                add("Part", row, cf * CFrame.new(0, (-h / 2 + h * (i - 0.5) / n) * S, 0) * UP, Vector3.new(h / n, r * 2, r * 2) * S, Enum.PartType.Cylinder)
            end
        end,
        [3] = function(row, cf) pyramid(row, cf, row[5] * 0.9 * S, row[6] * S) end,
        [4] = function(row, cf)
            local d = row[5] * 2 * S
            return add("Part", row, cf, Vector3.new(d, d, d), Enum.PartType.Ball)
        end,
        [5] = function(row, cf) -- 모난 바위: 엇갈린 상자 둘 (빛나는 것은 공)
            local r = row[5] * S
            if row[9] == "glow" then return add("Part", row, cf, Vector3.one * r * 2, Enum.PartType.Ball) end
            add("Part", row, cf, Vector3.one * r * 1.35)
            add("Part", row, cf * CFrame.Angles(0.8, 0.7, 0.5), Vector3.one * r * 1.3)
        end,
        [6] = function(row, cf) -- 고리
            local r, tube, n = row[5] * S, row[6] * S, 16
            for i = 1, n do
                local a = i / n * math.pi * 2
                add("Part", row, cf * CFrame.new(math.cos(a) * r, math.sin(a) * r, 0) * CFrame.Angles(0, 0, a), Vector3.new(tube * 2, 2 * r * math.sin(math.pi / n) * 1.08, tube * 2))
            end
        end,
        [7] = function(row, cf) return add("Part", row, cf, Vector3.new(row[5] * S, row[6] * S, 0.05)) end,
        [8] = function(row, cf) -- 네모 기둥(오벨리스크): 위로 갈수록 가늘게
            local top, bottom, h, n = row[5], row[6], row[7], 5
            for i = 1, n do
                local w = (bottom + (top - bottom) * (i - 0.5) / n) * 1.414 * S
                add("Part", row, cf * CFrame.new(0, (-h / 2 + h * (i - 0.5) / n) * S, 0) * CFrame.Angles(0, math.pi / 4, 0), Vector3.new(w, h / n * S, w))
            end
        end,
    }
    for i, row in ipairs(data.parts) do
        local cf = origin * CFrame.new(row[2] * S, row[3] * S, row[4] * S)
        if row[12] then cf = origin * CFrame.new(row[2] * S, row[3] * S, row[4] * S, row[12], row[13], row[14], row[15]) end
        local p = BUILD[row[1]](row, cf)
        if p and row[1] == 1 and row[11] ~= 1 and row[9] ~= "glow" then byPos[key(row[2], row[3], row[4])] = p end
        if i % 150 == 0 then task.wait() end
    end
    for _, e in ipairs(data.edges) do
        local p = byPos[key(e[1], e[2], e[3])]
        if p then
            local box = Instance.new("SelectionBox")
            box.Name = "Edge"
            box.Color3 = color(e[4])
            box.LineThickness = 0.025
            box.Transparency = 1 - e[5]
            box.Adornee = p
            box.Parent = p
        end
    end

    -- 바닥
    local fw, fd = data.floor[1], data.floor[2]
    local floor = Instance.new("Part")
    floor.Name = "ArenaFloor"
    floor.Anchored = true
    if fd == 0 then
        floor.Shape = Enum.PartType.Cylinder
        floor.Size = Vector3.new(1, fw * 2, fw * 2) * S
        floor.CFrame = origin * CFrame.new(0, -0.5 * S, 0) * UP
    else
        floor.Size = Vector3.new(fw, 1, fd) * S
        floor.CFrame = origin * CFrame.new(0, -0.5 * S, 0)
    end
    if data.style == "mars" then
        floor.Color = color(0x7A3320) -- 사용자 요청: 원본에 그려져 있지만 쓰이지 않던 붉은 화성 바닥(#5c2416 + 밝은 얼룩)
    elseif data.style == "glacier" then
        floor.Color = color(data.floor[3]) -- 낮 조명 맵의 남색 바닥은 원본 색 그대로 둔다
    else
        floor.Color = visible(color(data.floor[3]))
    end
    floor.Material = FLOOR[data.style] or M.Concrete
    floor.TopSurface, floor.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
    floor.Parent = folder
    CollectionService:AddTag(floor, GameConfig.TAGS.ZoneFloor)
    local bounds = data.bounds
    local function hidden(name, cf, size)
        local p = Instance.new("Part")
        p.Name, p.Anchored, p.Transparency = name, true, 1
        p.Size, p.CFrame = size, cf
        p.CanQuery, p.CanTouch, p.CastShadow = false, false, false
        p.Parent = folder
        return p
    end
    if GRID[data.style] then
        local accent = data.lights[1] and data.lights[1][1] or 0x38e8ff
        local row = { 1, 0, 0, 0, 0, 0, 0, accent, "glow", 0.35, 0 }
        local hx, hz = bounds.circle or bounds.x, bounds.circle or bounds.z
        for x = -math.floor(hx / 6) * 6, hx, 6 do
            local half = bounds.circle and math.sqrt(math.max(0, hx * hx - x * x)) or hz
            if half > 1 then add("Part", row, origin * CFrame.new(x * S, 0.02, 0), Vector3.new(0.12, 0.05, half * 2 * S)) end
        end
        for z = -math.floor(hz / 6) * 6, hz, 6 do
            local half = bounds.circle and math.sqrt(math.max(0, hz * hz - z * z)) or hx
            if half > 1 then add("Part", row, origin * CFrame.new(0, 0.035, z * S), Vector3.new(half * 2 * S, 0.05, 0.12)) end
        end
    end

    -- 맵 밖으로 나가지 않게 막는 보이지 않는 벽 (원본도 경계에서 멈춘다. 총알은 지나간다)
    local H = 40
    if bounds.circle then
        local n, r = 28, bounds.circle + 0.5
        for i = 1, n do
            local a = i / n * math.pi * 2
            hidden("Bound", origin * CFrame.Angles(0, a, 0) * CFrame.new(r * S, H / 2 * S, 0), Vector3.new(1, H, 2 * math.pi * r / n * 1.1) * S)
        end
    else
        for _, sx in ipairs({ -1, 1 }) do
            hidden("Bound", origin * CFrame.new(sx * (bounds.x + 0.5) * S, H / 2 * S, 0), Vector3.new(1, H, bounds.z * 2 + 2) * S)
            hidden("Bound", origin * CFrame.new(0, H / 2 * S, sx * (bounds.z + 0.5) * S), Vector3.new(bounds.x * 2 + 2, H, 1) * S)
        end
    end
    for _, l in ipairs(data.lights) do
        local light = Instance.new("PointLight")
        light.Color = color(l[1])
        light.Brightness = math.clamp(l[2] / 40, 0.4, 1.2) * ((data.style == "sand" or data.style == "ice") and 0.35 or 1)
        light.Range = math.clamp(l[3] * S, 12, 60)
        light.Parent = hidden("Lamp", origin * CFrame.new(l[4] * S, l[5] * S, l[6] * S), Vector3.one)
        light.Parent.CanCollide = false
    end
    if data.sign and signAnchor then
        local accent = color(data.lights[1] and data.lights[1][1] or 0x38e8ff)
        signAnchor(folder, "ArenaTitle", { cx + data.sign[3], data.sign[4], cz + data.sign[5] }, data.sign[1] .. "\n" .. data.sign[2], accent, { width = 520, height = 130, maxDistance = 320 })
    end

    local nav = ArenaNav.new(data, cx, cz)
    local spawns, targets = {}, {}
    for i, p in ipairs(data.spawns) do spawns[i] = { x = cx + p[1], z = cz + p[2], y = p[3] } end
    for i, p in ipairs(data.targets) do
        local y, room = nav:ground(p[1], p[2], 3), 2.2 -- y = 발판 높이 · room = 과녁이 오르내릴 수 있는 폭
        for _, c in ipairs(data.solids) do -- 머리 위 구조물에 파묻히지 않게
            local dx, dz = p[1] - math.clamp(p[1], c[1], c[2]), p[2] - math.clamp(p[2], c[3], c[4])
            if dx * dx + dz * dz < 0.7 and c[5] > y + 1.7 then room = math.clamp(c[5] - y - 1.85, 0, room) end
        end
        targets[i] = { x = cx + p[1], z = cz + p[2], y = y, room = room }
    end
    return {
        nav = nav, bounds = bounds, spawns = spawns, targets = targets,
        start = { x = cx + data.start[1], z = cz + data.start[2], y = data.start[3], yaw = 0 },
    }
end

return OriginalArena