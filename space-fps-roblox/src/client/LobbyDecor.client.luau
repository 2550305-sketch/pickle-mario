--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — LobbyDecor (LocalScript)
--  대기실의 움직이는 장식: 홀로그램 지구본 · 빛 고리 · 총 24정 진열 · 홀로 포드 · 빛줄기 · 먼지 · 바닥 조각.
--  내 화면에만 만들고 대기실에 있을 때만 붙인다 (전투 중 비용 0 · 서버 전송 0).
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local WeaponModels = require(Shared:WaitForChild("WeaponModels"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local player = Players.LocalPlayer
local ZONE_ATTR = GameConfig.ATTRS.Zone
local S = GameConfig.STUD_PER_METER
local M = Enum.Material

local function hex(h)
    return Color3.fromRGB(bit32.band(bit32.rshift(h, 16), 255), bit32.band(bit32.rshift(h, 8), 255), bit32.band(h, 255))
end
local CYAN, GOLD, RED, VIOLET, ORANGE = hex(0x38e8ff), hex(0xffb545), hex(0xff2d55), hex(0x9d7bff), hex(0xff8a3d)

local scene = Instance.new("Folder")
scene.Name = "LobbyDecor"

local function part(name, cf, size, color, material, tr, shape, parent)
    local p = Instance.new("Part")
    p.Name = name
    p.Anchored = true
    p.CanCollide = false
    p.CanQuery = false
    p.CanTouch = false
    p.CastShadow = false
    p.Size = size * S
    p.CFrame = cf.Rotation + cf.Position * S
    p.Color = color
    p.Material = material or M.Neon
    p.Transparency = tr or 0
    if shape then p.Shape = shape end
    p.Parent = parent or scene
    return p
end

-- 회전하는 축: 보이지 않는 파트 하나만 돌리면 붙어 있는 빛 고리·용접 파트가 함께 돈다
local spinners = {}
local function pivot(x, y, z, speed, o)
    o = o or {}
    local p = part("Pivot", CFrame.new(x, y, z), Vector3.one * 0.1, CYAN, M.SmoothPlastic, 1)
    spinners[#spinners + 1] = { part = p, base = p.CFrame * (o.tilt or CFrame.new()), speed = speed, bob = o.bob or 0, phase = o.phase or 0 }
    return p
end

-- 빛 고리: 곡선 Beam 4개로 원을 만든다 (파트 0개)
local K = 0.5523
local function ring(host, radius, width, color, o)
    o = o or {}
    local frame = o.frame or CFrame.new()
    local atts = {}
    for i = 0, 3 do
        local a = i * math.pi / 2
        local att = Instance.new("Attachment")
        -- X 축 = 원의 접선 방향
        local pos = Vector3.new(math.cos(a), 0, math.sin(a)) * radius * S
        local tan = Vector3.new(-math.sin(a), 0, math.cos(a))
        att.CFrame = frame * CFrame.fromMatrix(pos, tan, Vector3.yAxis)
        att.Parent = host
        atts[i + 1] = att
    end
    for i = 1, 4 do
        local b = Instance.new("Beam")
        b.Attachment0, b.Attachment1 = atts[i], atts[i % 4 + 1]
        b.CurveSize0, b.CurveSize1 = K * radius * S, K * radius * S
        b.Width0, b.Width1 = width * S, width * S
        b.Segments = o.segments or 18
        b.FaceCamera = o.flat ~= true
        b.Color = ColorSequence.new(color)
        b.LightEmission = 1
        b.LightInfluence = 0
        b.Brightness = o.brightness or 1.5
        b.Transparency = NumberSequence.new(o.tr or 0.15)
        b.Parent = host
    end
end

local function glow(p, color, brightness, range)
    local l = Instance.new("PointLight")
    l.Color, l.Brightness, l.Range, l.Shadows = color, brightness, range, false
    l.Parent = p
end

-- 천장에서 내려오는 빛줄기
local function shaft(x, z, top, color, width, tr)
    local host = part("Shaft", CFrame.new(x, top / 2, z), Vector3.one * 0.1, color, M.SmoothPlastic, 1)
    local a, b = Instance.new("Attachment"), Instance.new("Attachment")
    a.Position, b.Position = Vector3.new(0, top / 2 * S, 0), Vector3.new(0, -top / 2 * S, 0)
    a.Parent, b.Parent = host, host
    local beam = Instance.new("Beam")
    beam.Attachment0, beam.Attachment1 = a, b
    beam.Width0, beam.Width1 = width * 0.35 * S, width * S
    beam.FaceCamera = true
    beam.LightEmission = 1
    beam.LightInfluence = 0
    beam.Color = ColorSequence.new(color)
    beam.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, tr or 0.86), NumberSequenceKeypoint.new(1, 1) })
    beam.Parent = host
end

local function motes(x, y, z, w, h, d, color, rate)
    local host = part("Motes", CFrame.new(x, y, z), Vector3.new(w, h, d), color, M.SmoothPlastic, 1)
    local e = Instance.new("ParticleEmitter")
    e.Rate = rate
    e.Lifetime = NumberRange.new(6, 10)
    e.Speed = NumberRange.new(0.15, 0.5)
    e.SpreadAngle = Vector2.new(180, 180)
    e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.3, 0.14), NumberSequenceKeypoint.new(1, 0) })
    e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 0.25), NumberSequenceKeypoint.new(1, 1) })
    e.Color = ColorSequence.new(color)
    e.LightEmission = 1
    e.LightInfluence = 0
    e.Parent = host
end

-- ── 중앙 홀로그램 지구본 (buildHoloGlobe 0, 4.1, 2.2 · R 1.78) ────────────────────
local function globe()
    local R = 1.78
    local x, y, z = 0, 4.1, 2.2
    local core = part("GlobeCore", CFrame.new(x, y, z), Vector3.one * R * 1.24, CYAN, M.Neon, 0.82, Enum.PartType.Ball)
    glow(core, CYAN, 1.1, 30)
    part("GlobeShell", CFrame.new(x, y, z), Vector3.one * R * 1.97, hex(0x1f8fbf), M.ForceField, 0.2, Enum.PartType.Ball)
    local spin = pivot(x, y, z, 0.35)
    for i = 1, 4 do
        local lat = i / 5 * math.pi
        ring(spin, math.sin(lat) * R, 0.03, hex(0x7df9ff), { frame = CFrame.new(0, math.cos(lat) * R * S, 0) })
    end
    for i = 0, 5 do
        ring(spin, R, 0.03, CYAN, { frame = CFrame.Angles(0, i / 6 * math.pi, 0) * CFrame.Angles(math.rad(90), 0, 0), tr = 0.3 })
    end
    -- 대륙 점: 축에 용접해 함께 돈다
    local rng = Random.new(7)
    for _, c in ipairs({ { 0.35, 0.12 }, { 1.15, -0.18 }, { 2.0, 0.3 }, { 2.85, -0.35 }, { 3.75, 0.18 }, { 4.6, -0.1 }, { 5.5, 0.32 } }) do
        for _ = 1, 11 do
            local a, b = c[1] + rng:NextNumber(-0.42, 0.42), c[2] + rng:NextNumber(-0.3, 0.3)
            local dir = Vector3.new(math.cos(b) * math.cos(a), math.sin(b), math.cos(b) * math.sin(a))
            local dot = part("GlobeDot", CFrame.new(Vector3.new(x, y, z) + dir * R), Vector3.one * rng:NextNumber(0.07, 0.13), hex(0x9dffd0), M.Neon, 0, Enum.PartType.Ball)
            local w = Instance.new("WeldConstraint")
            w.Part0, w.Part1 = spin, dot
            w.Parent = dot
            dot.Anchored = false
            dot.Massless = true
        end
    end
    -- 기울어진 궤도 2개 + 위성
    for i, o in ipairs({ { 1.2, VIOLET, CFrame.Angles(0.3, 0, -0.2), 0.9 }, { 1.36, GOLD, CFrame.Angles(-0.42, 0, 0.5), -0.7 } }) do
        local orb = pivot(x, y, z, o[4], { tilt = o[3] })
        ring(orb, R * o[1], 0.035, o[2])
        local sat = part("Satellite", CFrame.new(orb.CFrame.Position / S) * o[3] * CFrame.new(R * o[1], 0, 0), Vector3.one * 0.2, o[2], M.Neon, 0, Enum.PartType.Ball)
        local w = Instance.new("WeldConstraint")
        orb.CFrame = CFrame.new(orb.CFrame.Position) * o[3]
        w.Part0, w.Part1 = orb, sat
        w.Parent = sat
        sat.Anchored = false
        sat.Massless = true
        if i == 1 then glow(sat, o[2], 1, 8) end
    end
    ring(pivot(0, 3.4, 2.5, 0.2), 3.4, 0.09, CYAN, { tr = 0.1 })
    ring(pivot(0, 5.0, 2.5, -0.15), 4.4, 0.06, RED, { tr = 0.2 })
    ring(pivot(0, 0.05, 2.5, 0.1), 6.3, 0.12, GOLD, { flat = true, tr = 0.45, brightness = 1 })
    ring(pivot(0, 6.9, 2.5, 0), 7.2, 0.06, CYAN, { tr = 0.35 })
    -- 바닥 투사기
    part("ProjectorBase", CFrame.new(0, 0.12, 2.2) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(0.24, 2.2, 2.2), hex(0x2a3442), M.Metal, 0, Enum.PartType.Cylinder)
    part("ProjectorLens", CFrame.new(0, 0.2, 2.2) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(0.14, 1.5, 1.5), CYAN, M.Neon, 0.1, Enum.PartType.Cylinder)
    local host = part("ProjectorRay", CFrame.new(0, 2, 2.2), Vector3.one * 0.1, CYAN, M.SmoothPlastic, 1)
    local a, b = Instance.new("Attachment"), Instance.new("Attachment")
    a.Position, b.Position = Vector3.new(0, -1.8 * S, 0), Vector3.new(0, 1.2 * S, 0)
    a.Parent, b.Parent = host, host
    local ray = Instance.new("Beam")
    ray.Attachment0, ray.Attachment1 = a, b
    ray.Width0, ray.Width1 = 1.4 * S, 3.4 * S
    ray.FaceCamera = true
    ray.LightEmission, ray.LightInfluence = 1, 0
    ray.Color = ColorSequence.new(CYAN)
    ray.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.72), NumberSequenceKeypoint.new(1, 1) })
    ray.Parent = host
end

-- ── 총 진열 (buildShowcase · buildWallRack) ─────────────────────────────────────
local cards = {} -- [무기 id] = 가격 라벨
local profile = nil
local function priceText(def)
    if profile then
        if profile.weaponId == def.id then return "장착 중" end
        if profile.ownedWeapons and profile.ownedWeapons[def.id] then return "보유" end
    end
    return def.price <= 0 and "기본 지급" or "₵ " .. tostring(def.price)
end
local function refreshCards()
    for id, label in pairs(cards) do label.Text = priceText(Weapons.ById[id]) end
end

-- 총 모델을 maxLen(미터)에 맞춰 줄여 center(CFrame · studs)에 놓는다
local function gun(def, center, maxLen, weldTo)
    local folder = Instance.new("Folder")
    folder.Name = "Gun_" .. def.id
    local list = WeaponModels.build(def, folder, {})
    local lo, hi = Vector3.one * math.huge, Vector3.one * -math.huge
    for _, e in ipairs(list) do
        if e.special == "fx" then
            e.part:Destroy()
        else
            local half = e.baseSize / 2
            for _, sx in ipairs({ -1, 1 }) do
                for _, sy in ipairs({ -1, 1 }) do
                    for _, sz in ipairs({ -1, 1 }) do
                        local v = e.base * Vector3.new(half.X * sx, half.Y * sy, half.Z * sz)
                        lo, hi = lo:Min(v), hi:Max(v)
                    end
                end
            end
        end
    end
    local size, mid = hi - lo, (lo + hi) / 2
    local k = math.min(maxLen * S / math.max(size.X, size.Z), 0.95 * S / size.Y, 1.6)
    for _, e in ipairs(list) do
        if e.special ~= "fx" then
            local p = e.part
            p.Size = e.baseSize * k
            p.CFrame = center * (e.base.Rotation + (e.base.Position - mid) * k)
            if weldTo then
                local w = Instance.new("WeldConstraint")
                w.Part0, w.Part1 = weldTo, p
                w.Parent = p
                p.Anchored = false
            end
        end
    end
    folder.Parent = scene
end

local function openShop(spot)
    local prompt = Instance.new("ProximityPrompt")
    prompt.ActionText = "무기 상점 열기"
    prompt.HoldDuration = 0
    prompt.MaxActivationDistance = 9
    prompt.RequiresLineOfSight = false
    prompt.Parent = spot
    prompt.Triggered:Connect(function()
        player:SetAttribute("SFLocalPanel", "shop")
    end)
    return prompt
end

local function showcases(world)
    local lobby = world:WaitForChild("Lobby", 30)
    local room = lobby and lobby:WaitForChild("WeaponsRoom", 30)
    local spots = room and room:WaitForChild("Showcases", 30)
    if not spots then return end
    local sale = {}
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if not def.adminOnly and not def.storyOnly then sale[#sale + 1] = def end
    end
    for _, spot in ipairs(spots:GetChildren()) do
        local def = sale[spot:GetAttribute("Index")]
        if def then
            local pos = spot.Position / S
            local onWall = spot:GetAttribute("Wall")
            local anchor = part("CaseAnchor", CFrame.new(pos), Vector3.one * 0.1, def.color, M.SmoothPlastic, 1)
            if onWall then
                gun(def, CFrame.new(spot.Position) * CFrame.Angles(0, math.rad(90), 0), 1.6)
                part("Peg", CFrame.new(pos + Vector3.new(0, 0.44, -0.12)), Vector3.new(0.5, 0.05, 0.12), def.color)
            else
                local axis = pivot(pos.X, pos.Y, pos.Z, 0.35, { phase = spot:GetAttribute("Index") * 0.6, bob = 0.06 })
                gun(def, axis.CFrame, 1.62, axis)
                part("CaseGlow", CFrame.new(pos.X, 0.945, pos.Z), Vector3.new(1.8, 0.05, 1.8), def.color:Lerp(Color3.new(0, 0, 0), 0.72), M.SmoothPlastic)
                for _, e in ipairs({ -0.86, 0.86 }) do
                    part("CaseEdge", CFrame.new(pos.X + e, 0.96, pos.Z), Vector3.new(0.05, 0.05, 1.76), def.color)
                    part("CaseEdge", CFrame.new(pos.X, 0.96, pos.Z + e), Vector3.new(1.76, 0.05, 0.05), def.color)
                end
                part("CaseTint", CFrame.new(pos.X, 0.46, pos.Z), Vector3.new(1.97, 0.12, 1.97), def.color, M.Neon, 0.35)
                part("CaseHalo", CFrame.new(pos.X, 2.78, pos.Z), Vector3.new(0.9, 0.04, 0.9), def.color:Lerp(Color3.new(1, 1, 1), 0.6))
                glow(anchor, def.color:Lerp(Color3.new(1, 1, 1), 0.55), 1.6, 9)
                openShop(anchor).ObjectText = def.name
            end
            -- 이름·가격 카드
            local bill = Instance.new("BillboardGui")
            bill.Size = onWall and UDim2.fromScale(1.75 * S, 0.44 * S) or UDim2.fromScale(2.1 * S, 0.95 * S)
            bill.StudsOffsetWorldSpace = Vector3.new(0, (onWall and -0.52 or 1.72) * S, onWall and 0.3 or 0)
            bill.LightInfluence = 0
            bill.Brightness = 1.2
            bill.MaxDistance = onWall and 34 or 60
            local bg = Instance.new("Frame")
            bg.Size = UDim2.fromScale(1, 1)
            bg.BackgroundColor3 = Color3.fromRGB(6, 11, 18)
            bg.BackgroundTransparency = onWall and 0.35 or 0.12
            bg.BorderSizePixel = 0
            bg.Parent = bill
            local corner = Instance.new("UICorner")
            corner.CornerRadius = UDim.new(0.12, 0)
            corner.Parent = bg
            local stroke = Instance.new("UIStroke")
            stroke.Color = def.color
            stroke.Thickness = 2
            stroke.Parent = bg
            local function line(str, color, y, h, font)
                local t = Instance.new("TextLabel")
                t.BackgroundTransparency = 1
                t.Position, t.Size = UDim2.fromScale(0.05, y), UDim2.fromScale(0.9, h)
                t.Text, t.TextColor3, t.TextScaled, t.Font = str, color, true, font
                t.Parent = bg
                return t
            end
            if onWall then
                line(def.enName, def.color:Lerp(Color3.new(1, 1, 1), 0.35), 0.08, 0.5, Enum.Font.Kalam)
                cards[def.id] = line(priceText(def), GOLD, 0.58, 0.34, Enum.Font.GothamBold)
            else
                line(def.enName, def.color:Lerp(Color3.new(1, 1, 1), 0.35), 0.05, 0.42, Enum.Font.Kalam)
                line(def.name, Color3.fromRGB(232, 240, 248), 0.48, 0.2, Enum.Font.GothamBold)
                cards[def.id] = line(priceText(def), GOLD, 0.7, 0.24, Enum.Font.GothamBold)
            end
            bill.Parent = anchor
        end
    end
end

-- ── 홀로 포드 (decoHoloPod) ────────────────────────────────────────────────────
local function holoPod(x, z, color, kind)
    local up = CFrame.Angles(0, 0, math.rad(90))
    part("PodBase", CFrame.new(x, 0.25, z) * up, Vector3.new(0.5, 1.1, 1.1), hex(0x232f3b), M.Metal, 0, Enum.PartType.Cylinder)
    part("PodRim", CFrame.new(x, 0.5, z) * up, Vector3.new(0.06, 0.96, 0.96), color, M.Neon, 0, Enum.PartType.Cylinder)
    shaft(x, z, 2.2, color, 1.1, 0.8)
    local axis = pivot(x, 1.35, z, 0.8, { bob = 0.1, phase = x })
    glow(axis, color, 1.2, 12)
    ring(axis, 0.55, 0.03, color, { tr = 0.2 })
    local pieces = {}
    if kind == "globe" then
        pieces[1] = part("PodOrb", CFrame.new(x, 1.35, z), Vector3.one * 0.6, color, M.ForceField, 0, Enum.PartType.Ball)
        pieces[2] = part("PodCore", CFrame.new(x, 1.35, z), Vector3.one * 0.28, color, M.Neon, 0, Enum.PartType.Ball)
    else
        local tilt = kind == "diamond" and CFrame.Angles(math.rad(45), 0, math.rad(35)) or CFrame.new()
        pieces[1] = part("PodCube", CFrame.new(x, 1.35, z) * tilt, Vector3.one * 0.44, color, M.Glass, 0.35)
        pieces[2] = part("PodCore", CFrame.new(x, 1.35, z) * tilt, Vector3.one * 0.24, color)
    end
    for _, p in ipairs(pieces) do
        local w = Instance.new("WeldConstraint")
        w.Part0, w.Part1 = axis, p
        w.Parent = p
        p.Anchored = false
        p.Massless = true
    end
end

-- 바닥 조각 (mainFloorTex · duelsFloorTex 의 색 조각)
local function tiles(x0, z0, x1, z1, colors, count, seed)
    local rng = Random.new(seed)
    for i = 1, count do
        local w, d = rng:NextNumber(0.5, 2.6), rng:NextNumber(0.25, 1.0)
        part("FloorTile", CFrame.new(rng:NextNumber(x0 + w / 2, x1 - w / 2), 0.002 + (i % 7) * 0.0007, rng:NextNumber(z0 + d / 2, z1 - d / 2)),
            Vector3.new(w, 0.006, d), colors[rng:NextInteger(1, #colors)], M.SmoothPlastic, 0.6)
    end
end

-- 어드민 전용 무기 성소 (buildAdminShrine) — 어드민 본인 화면에만 보인다
local function adminShrine()
    if not GameConfig.isAdmin(player) then return end
    local def = Weapons.ById[Weapons.ADMIN_ID]
    local x, z, gold = -30, 0.4, hex(0xffc23d)
    part("ShrineBase", CFrame.new(x, 0.21, z), Vector3.new(3.1, 0.42, 3.1), hex(0x4a3c1c), M.Metal).CanCollide = true
    part("ShrineStep", CFrame.new(x, 0.55, z), Vector3.new(2.5, 0.28, 2.5), hex(0x6b5628), M.Metal).CanCollide = true
    for _, a in ipairs({ -1.45, 1.45 }) do
        for _, b in ipairs({ -1.45, 1.45 }) do
            part("ShrinePillar", CFrame.new(x + a, 1.4, z + b), Vector3.new(0.12, 1.75, 0.12), gold)
            part("ShrineGem", CFrame.new(x + a, 2.36, z + b) * CFrame.Angles(math.rad(45), 0, math.rad(35)), Vector3.one * 0.16, CYAN)
        end
    end
    local axis = pivot(x, 2.15, z, 0.5, { bob = 0.08 })
    glow(axis, gold, 2.6, 22)
    ring(axis, 1.3, 0.04, CYAN)
    ring(axis, 1.05, 0.03, hex(0xff3df0), { frame = CFrame.new(0, 0.5 * S, 0) })
    gun(def, axis.CFrame, 2.1, axis)
    shaft(x, z, 6.6, gold, 3, 0.8)
end

-- ── 만들기 (여러 프레임에 나눠서) ─────────────────────────────────────────────────
local world = Workspace:WaitForChild(GameConfig.FOLDER_NAME)
local steps = {
    globe,
    function()
        for _, z in ipairs({ -7.5, 2.5, 12 }) do
            shaft(-10.5, z, 8.6, hex(0xcfe9ff), 3.4)
            shaft(10.5, z, 8.6, hex(0xcfe9ff), 3.4)
        end
        shaft(12.95, 8.9, 7, GOLD, 3, 0.82); shaft(-12.95, 8.9, 7, VIOLET, 3, 0.82)
        shaft(-8.9, -7.2, 7, GOLD, 3.4, 0.86); shaft(0, -31.4, 6, RED, 4, 0.78)
        for _, cfg in ipairs(GameConfig.PADS) do
            if cfg.match then shaft(cfg.x, cfg.z, 5, cfg.color, 3, 0.84) end
        end
        motes(0, 4.5, 2, 28, 8, 28, hex(0xbfe9ff), 14)
        motes(-30, 3.6, 1, 27, 6.5, 21, hex(0xffe0a8), 10)
        motes(0, 5, -24.5, 38, 9, 18, hex(0xd2c2ff), 16)
        ring(pivot(-30, 6.2, 0.4, 0), 6.4, 0.06, GOLD, { tr = 0.35 })
        ring(pivot(0, 7.2, -27, 0.05), 6.2, 0.07, VIOLET, { tr = 0.25 })
        -- 스토리 포털 소용돌이
        local swirl = {}
        for i, r in ipairs({ 1.9, 1.45, 1.0, 0.55 }) do
            swirl[i] = pivot(0, 2.5, -31.4, (i % 2 == 0 and -1 or 1) * 0.5, { phase = i })
            ring(swirl[i], r, 0.1, i % 2 == 0 and hex(0xff7aa0) or RED, { frame = CFrame.Angles(math.rad(90), 0, 0) })
        end
        require(script.Parent:WaitForChild("StoryLock")).init(part, scene, swirl)
        if profile then require(script.Parent.StoryLock).update(profile.level or 1) end
        part("PortalSheet", CFrame.new(0, 2.4, -31.4), Vector3.new(4.3, 4.4, 0.05), RED, M.ForceField, 0.1)
    end,
    function()
        tiles(-14.4, -12.4, 14.4, 15.4, { hex(0x303846), hex(0x3a4454), hex(0x1b2028), hex(0x2c4152) }, 130, 11)
        tiles(-43.4, -9.4, -16.6, 11.4, { hex(0x2c3038), hex(0x191c22), hex(0x3b3426) }, 90, 12)
        tiles(-19.4, -33.4, 19.4, -15.6, { hex(0x2d2a5c), hex(0x1f3f5c), hex(0x3f2a55), hex(0x1f4a4a), hex(0x171530) }, 150, 13)
    end,
    function()
        holoPod(-5.6, -11.3, CYAN, "globe"); holoPod(5.6, -11.3, RED, "diamond"); holoPod(9.2, 4.6, GOLD, "cube")
        holoPod(-42.6, 0.6, CYAN, "cube"); holoPod(-22.4, -8.6, ORANGE, "diamond")
        holoPod(-17.9, -21.2, CYAN, "diamond"); holoPod(17.9, -21.2, ORANGE, "globe")
    end,
    function() showcases(world) end,
    adminShrine,
}

local function applyZone()
    scene.Parent = (player:GetAttribute(ZONE_ATTR) or "Lobby") == "Lobby" and Workspace or nil
end
player:GetAttributeChangedSignal(ZONE_ATTR):Connect(applyZone)
task.spawn(function()
    for _, fn in ipairs(steps) do
        local ok, err = pcall(fn)
        if not ok then warn("[LobbyDecor] " .. tostring(err)) end
        task.wait()
    end
    applyZone()
    -- 느린 기기(PerfGuard): 먼지 입자를 줄이거나 끈다
    local rates = {}
    for _, e in ipairs(scene:GetDescendants()) do
        if e:IsA("ParticleEmitter") then rates[e] = e.Rate end
    end
    local function thin()
        local level = player:GetAttribute("PerfLevel") or 0
        for e, rate in pairs(rates) do e.Rate = level >= 2 and 0 or (level == 1 and rate * 0.4 or rate) end
    end
    player:GetAttributeChangedSignal("PerfLevel"):Connect(thin)
    thin()
end)

local remoteFolder = ReplicatedStorage:WaitForChild(Remotes.FOLDER, 30)
local sync = remoteFolder and remoteFolder:WaitForChild(Remotes.ProfileSync, 30)
if sync then
    sync.OnClientEvent:Connect(function(snap)
        if type(snap) ~= "table" then return end
        profile = snap
        refreshCards()
        require(script.Parent:WaitForChild("StoryLock")).update(snap.level or 1)
    end)
end

RunService.Heartbeat:Connect(function()
    if not scene.Parent then return end
    local t = os.clock()
    for _, s in ipairs(spinners) do
        if s.speed ~= 0 then
            s.part.CFrame = CFrame.new(0, math.sin(t * 1.4 + s.phase) * s.bob * S, 0) * s.base * CFrame.Angles(0, t * s.speed + s.phase, 0)
        end
    end
end)
