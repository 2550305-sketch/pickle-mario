--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — BossPhase2FX (ModuleScript, Client)
--  페이즈 2 전용 공격 15종 + 최종 보스 7종의 그림. 서버가 보낸 장판 표를 서버 시계에 맞춰 매 프레임 그린다.
--  피해 판정은 서버(BossPhase2)가 한다. 여기서 게임에 영향을 주는 것은 끌어당김(pull) 이동뿐이다.
--    FX.play(ev, shake) · FX.clear()
-- ============================================================================
local Debris = game:GetService("Debris")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local BP = require(Shared:WaitForChild("BossPatterns"))
local VFX = require(script.Parent:WaitForChild("VFXController"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))

local S = GameConfig.STUD_PER_METER
local player = Players.LocalPlayer
local WHITE = Color3.new(1, 1, 1)
local NEON = Enum.Material.Neon
local DARK = Color3.fromRGB(14, 6, 22)
local LOW = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled -- 휴대폰은 효과 수를 줄인다

local FX = {}
local live = {}        -- 그리는 중인 장판
local conns = nil
local shake = function(_) end
local folder

local function hex(n)
    return Color3.fromRGB(bit32.extract(n, 16, 8), bit32.extract(n, 8, 8), bit32.extract(n, 0, 8))
end

local function root()
    if not (folder and folder.Parent) then
        folder = Instance.new("Folder")
        folder.Name = "SF_BossP2"
        folder.Parent = Workspace
    end
    return folder
end

local function part(size, cf, color, transparency, material)
    local p = Instance.new("Part")
    p.Anchored = true
    p.CanCollide = false
    p.CanQuery = false
    p.CanTouch = false
    p.CastShadow = false
    p.Material = material or NEON
    p.Color = color
    p.Transparency = transparency or 0
    p.Size = size
    p.CFrame = cf
    p.Parent = root()
    return p
end

-- 바닥 원판 · 세로 기둥 (눕힌 Cylinder 는 축이 X)
local UPRIGHT = CFrame.Angles(0, 0, math.pi / 2)
local function cylinder(pos, r, height, color, transparency)
    local p = part(Vector3.new(height, r * 2, r * 2), CFrame.new(pos) * UPRIGHT, color, transparency)
    p.Shape = Enum.PartType.Cylinder
    return p
end
local function ball(pos, d, color, transparency, material)
    local p = part(Vector3.new(d, d, d), CFrame.new(pos), color, transparency, material)
    p.Shape = Enum.PartType.Ball
    return p
end
local function light(host, color, brightness, range)
    local l = Instance.new("PointLight")
    l.Color = color
    l.Brightness = brightness
    l.Range = range
    l.Shadows = false
    l.Parent = host
    return l
end
local function emitter(host, color, props)
    local e = Instance.new("ParticleEmitter")
    e.Color = ColorSequence.new(WHITE, color)
    e.LightEmission = 1
    e.LightInfluence = 0
    e.Rate = 0
    e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.8), NumberSequenceKeypoint.new(1, 0) })
    for k, v in pairs(props) do e[k] = v end
    e.Parent = host
    return e
end

-- 빛나는 원 — 휘어진 Beam 4개. 크기를 매 프레임 바꿔도 가볍다.
--  layers = { { 두께, 색, 투명도 }, … }
local QUARTER = 4 / 3 * math.tan(math.pi / 8)
local function circle(pos, layers, segments)
    local host = part(Vector3.new(0.2, 0.2, 0.2), CFrame.new(pos), WHITE, 1)
    local at, beams = {}, {}
    for i = 1, 4 do
        at[i] = Instance.new("Attachment")
        at[i].Parent = host
    end
    for _, la in ipairs(layers) do
        for i = 1, 4 do
            local b = Instance.new("Beam")
            b.Attachment0, b.Attachment1 = at[i], at[i % 4 + 1]
            b.Width0, b.Width1 = la[1], la[1]
            b.Color = ColorSequence.new(la[2])
            b.LightEmission = 1
            b.LightInfluence = 0
            b.FaceCamera = true
            b.Segments = segments or 10
            b.Parent = host
            beams[#beams + 1] = { b, la[3] or 0 }
        end
    end
    local c = { host = host }
    -- fade 0 = 그대로, 1 = 안 보임
    function c.set(r, fade, spin)
        for i = 1, 4 do
            local a = i * math.pi / 2 + (spin or 0)
            local s, k = math.sin(a), math.cos(a)
            at[i].CFrame = CFrame.fromMatrix(Vector3.new(k * r, 0, s * r), Vector3.new(-s, 0, k), Vector3.yAxis)
        end
        for _, q in ipairs(beams) do
            q[1].CurveSize0, q[1].CurveSize1 = r * QUARTER, r * QUARTER
            q[1].Transparency = NumberSequence.new(1 - (1 - q[2]) * (1 - math.clamp(fade or 0, 0, 1)))
        end
    end
    return c
end

-- 짧은 소리: 같은 소리가 한순간에 여러 번 겹치지 않게 한다
local lastSound = {}
local function sound(name, pos, vol, pitch)
    local now = os.clock()
    if now - (lastSound[name] or 0) < 0.09 then return end
    lastSound[name] = now
    Sfx.playAt(name, pos, vol, pitch)
end

local function myRoot()
    local ch = player.Character
    local hum = ch and ch:FindFirstChildOfClass("Humanoid")
    if not hum or hum.Health <= 0 then return nil end
    return ch:FindFirstChild("HumanoidRootPart"), hum
end
local function feet()
    local r, hum = myRoot()
    if not r then return nil end
    local legs = hum.RigType == Enum.HumanoidRigType.R6 and 2 or hum.HipHeight
    return Vector3.new(r.Position.X, math.max(0, r.Position.Y - r.Size.Y / 2 - legs), r.Position.Z)
end
local function shakeAt(pos, k)
    local f = feet()
    if f then shake(k * math.clamp(1.25 - (f - pos).Magnitude / 80, 0.15, 1)) end
end

local ray = RaycastParams.new()
ray.FilterType = Enum.RaycastFilterType.Exclude
ray.RespectCanCollide = true
local function mapRay(from, dir)
    local sf = Workspace:FindFirstChild(GameConfig.FOLDER_NAME)
    ray.FilterDescendantsInstances = { sf and sf:FindFirstChild("ModeEntities") or root(), player.Character or root(), root() }
    return Workspace:Raycast(from, dir, ray)
end
-- 장판을 그릴 높이: 낮은 단, 또는 내가 올라선 발판 위라면 그 위에
local function groundAt(x, z)
    local f = feet()
    local top = math.max(0.9 * S, (f and f.Y or 0) + 0.3 * S)
    local hit = mapRay(Vector3.new(x, top, z), Vector3.new(0, -top - 1, 0))
    return hit and math.max(0, hit.Position.Y) or 0
end

local function burst(pos, color, n, speed, size, up)
    local host = part(Vector3.new(0.2, 0.2, 0.2), CFrame.new(pos), WHITE, 1)
    emitter(host, color, {
        Lifetime = NumberRange.new(0.35, 0.8), Speed = NumberRange.new(speed * 0.5, speed), SpreadAngle = up and Vector2.new(28, 28) or Vector2.new(180, 180),
        Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size), NumberSequenceKeypoint.new(1, 0) }), Acceleration = Vector3.new(0, -26, 0), Drag = 1,
    }):Emit(n)
    Debris:AddItem(host, 1.2)
end

-- 지그재그 번개 한 줄기 (위 → 아래)
local function bolt(pos, height, color)
    local host = part(Vector3.new(0.2, 0.2, 0.2), CFrame.new(pos), WHITE, 1)
    local prev
    for i = 0, 7 do
        local a = Instance.new("Attachment")
        local w = (i == 7) and 0 or 2.4
        a.Position = Vector3.new((math.random() - 0.5) * 2 * w, height * (1 - i / 7), (math.random() - 0.5) * 2 * w)
        a.Parent = host
        if prev then
            for _, q in ipairs({ { 2.6, color, 0.45 }, { 0.8, WHITE, 0 } }) do
                local b = Instance.new("Beam")
                b.Attachment0, b.Attachment1 = prev, a
                b.Width0, b.Width1 = q[1], q[1]
                b.Color = ColorSequence.new(q[2])
                b.Transparency = NumberSequence.new(q[3])
                b.LightEmission, b.LightInfluence, b.FaceCamera, b.Segments = 1, 0, true, 1
                b.Parent = host
            end
        end
        prev = a
    end
    light(host, color, 5, 40)
    Debris:AddItem(host, 0.2)
end

-- 각 장판: make(h) 가 자기 파츠를 만들고 { step = function(t, dt), parts } 를 돌려준다
local MAKE = {}

-- 바닥 예고: 옅은 원판 + 차오르는 원판 + 깜빡이는 테두리
local function warning(h, y)
    local color, rim = hex(h.color), hex(h.rim or 0xffffff)
    local pos = Vector3.new(h.x * S, y, h.z * S)
    local r = h.r * S
    local dark = h.disc and hex(h.disc) -- 최종 보스: 빛나는 원판 대신 짙은 그림자가 진다
    local disc = cylinder(pos + Vector3.new(0, 0.12, 0), r, 0.1, dark or color, 0.82)
    local fill = cylinder(pos + Vector3.new(0, 0.18, 0), 0.5, 0.1, dark or color, dark and 0.25 or 0.5)
    if dark then disc.Material, fill.Material = Enum.Material.SmoothPlastic, Enum.Material.SmoothPlastic end
    local edge = circle(pos + Vector3.new(0, 0.35, 0), { { 0.45, rim, 0 }, { 1.5, color, 0.6 } })
    return { disc, fill, edge.host }, function(k, t)
        local d = math.max(1, r * 2 * k)
        fill.Size = Vector3.new(0.1, d, d)
        disc.Transparency = 0.85 - k * 0.15
        edge.set(r * (0.94 + k * 0.06), 0.3 + math.sin(t * 16) * 0.3)
    end, pos
end

function MAKE.zone(h)
    local color = hex(h.color)
    local parts, tick, pos = warning(h, groundAt(h.x * S, h.z * S))
    local r, H = h.r * S, h.H * S
    local column, core, fired
    local shaft = h.style == "shadow" and cylinder(pos + Vector3.new(0, H, 0), r * 0.94, H * 2, hex(h.rim), 0.97) -- 하늘에서 드리우는 붉은 예고 빛
    if shaft then parts[#parts + 1] = shaft end
    return parts, function(t)
        if t < h.warn then
            if shaft then shaft.Transparency = 0.97 - t / h.warn * 0.17 end
            return tick(t / h.warn, t)
        end
        if not fired then
            fired = true
            for _, p in ipairs(parts) do p:Destroy() end
            table.clear(parts)
            if h.style == "bolt" then
                bolt(pos, H, hex(h.rim))
                sound("zap", pos, 2.4, 0.6)
            else
                core = cylinder(pos + Vector3.new(0, H / 2, 0), r * 0.45, H, color:Lerp(WHITE, 0.65), 0.25)
                parts[#parts + 1] = core
                sound("explosion", pos, 0.6, 1.3)
            end
            column = cylinder(pos + Vector3.new(0, H / 2, 0), r * 0.94, H, color, 0.45)
            parts[#parts + 1] = column
            light(column, color, 3, 30)
            burst(pos + Vector3.new(0, 1, 0), color, 16, H * 1.1, 1.6, true)
            shakeAt(pos, 0.45)
            if h.style == "shadow" then
                VFX.explosion(pos + Vector3.new(0, 2, 0), r, color, hex(0xffd166))
                local f, me = feet(), myRoot()
                if f and me and not me.Anchored and Vector3.new(f.X - pos.X, 0, f.Z - pos.Z).Magnitude < r then -- 맞으면 튀어 오른다
                    me.AssemblyLinearVelocity = Vector3.new(me.AssemblyLinearVelocity.X, 38, me.AssemblyLinearVelocity.Z)
                end
            end
        end
        local k = math.clamp((t - h.warn) / BP.ZONE_LIVE, 0, 1)
        column.Transparency = 0.45 + k * 0.55
        local d = r * 1.88 * (1 - k * 0.25)
        column.Size = Vector3.new(H, d, d)
        if core then
            core.Transparency = 0.25 + k * 0.75
            core.Size = Vector3.new(H, d * 0.48 * (1 - k * 0.6), d * 0.48 * (1 - k * 0.6))
        end
    end
end

function MAKE.line(h)
    local color = hex(h.color)
    local base = CFrame.new(h.x * S, 0, h.z * S) * CFrame.Angles(0, h.ang, 0)
    local len, w = h.len * S, h.w * S
    local bar = part(Vector3.new(w, 0.1, len), base * CFrame.new(0, 0.14, 0), color, 0.85)
    local fill = part(Vector3.new(w, 0.1, 1), base * CFrame.new(0, 0.2, 0), color, 0.7)
    local parts = { bar, fill }
    for _, s in ipairs({ -1, 1 }) do -- 양옆 경계선
        parts[#parts + 1] = part(Vector3.new(0.25, 0.14, len), base * CFrame.new(s * w / 2, 0.22, 0), WHITE, 0.25)
    end
    local wall, core, mover, edge, fired
    return parts, function(t)
        if t < h.warn then
            local k = t / h.warn
            fill.Size = Vector3.new(w, 0.1, math.max(1, len * k))
            bar.Transparency = 0.86 - k * 0.2
            if h.style == "blade" and k > 0.6 then -- 하늘에서 검이 내려온다
                if not mover then
                    mover = part(Vector3.new(0.7, 34, 6), base, Color3.fromRGB(232, 220, 244), 0.05, Enum.Material.Metal)
                    parts[#parts + 1] = mover
                    edge = part(Vector3.new(0.9, 34, 0.7), base, color, 0)
                    parts[#parts + 1] = edge
                end
                local q = (k - 0.6) / 0.4
                mover.CFrame = base * CFrame.new(0, 17 + 70 * (1 - q * q), 0)
                edge.CFrame = mover.CFrame * CFrame.new(0, 0, -3)
            end
            return
        end
        if not fired then
            fired = true
            wall = part(Vector3.new(w * 0.75, 2.3 * S, len), base * CFrame.new(0, 1.15 * S, 0), color, 0.5)
            core = part(Vector3.new(w * 0.4, 0.7 * S, len), base * CFrame.new(0, 0.45 * S, 0), color:Lerp(WHITE, 0.7), 0.05)
            parts[#parts + 1] = wall
            parts[#parts + 1] = core
            light(core, color, 3, 34)
            if h.style == "comet" then
                mover = ball(base.Position, 5, color:Lerp(WHITE, 0.55))
                parts[#parts + 1] = mover
                emitter(mover, color, { Rate = 90, Lifetime = NumberRange.new(0.3, 0.6), Speed = NumberRange.new(2, 8), SpreadAngle = Vector2.new(180, 180), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 3), NumberSequenceKeypoint.new(1, 0) }) })
            end
            burst(base.Position + Vector3.new(0, 1, 0), color, 20, 34, 1.4, true)
            sound(h.style == "blade" and "explosion" or "laserLow", base.Position, 1, h.style == "blade" and 1.5 or 1)
            shakeAt(base.Position, 0.5)
        end
        local k = math.clamp((t - h.warn) / BP.LINE_LIVE, 0, 1)
        wall.Transparency = 0.5 + k * 0.5
        core.Transparency = 0.05 + k * 0.6
        if h.style == "comet" then
            mover.CFrame = base * CFrame.new(0, 3, len * (math.min(1, k * 1.6) - 0.5))
        elseif mover then
            mover.Transparency = 0.05 + k * 0.95
            edge.Transparency = k
        end
    end
end

function MAKE.wave(h)
    local color = hex(h.color)
    local water = h.style == "water"
    local pos = Vector3.new(h.x * S, (h.y or 0) * S, h.z * S)
    -- 낮고 밝은 띠가 뛰어넘을 부분이고, 위로 번지는 옅은 빛은 멀리서도 보이게 하는 장식이다
    local band = circle(pos + Vector3.new(0, 0.7, 0), { { 1.3, color:Lerp(WHITE, 0.35), 0 }, { water and 4.6 or 3.2, color, 0.68 } }, 24)
    local foam = circle(pos + Vector3.new(0, water and 1.6 or 0.3, 0), { { water and 0.6 or 0.5, WHITE, 0.2 } }, 24)
    band.set(1, 1)
    foam.set(1, 1)
    local started
    return { band.host, foam.host }, function(t)
        if t < h.delay then return end
        if not started then
            started = true
            burst(pos + Vector3.new(0, 1, 0), color, 24, 40, 1.8)
            sound(water and "slide" or "launch", pos, 1.6, water and 0.55 or 0.7)
            shakeAt(pos, 0.25)
        end
        local r = BP.waveRadius(h, t)
        local fade = math.max(0, r / h.maxR - 0.7) / 0.3
        band.set(r * S, fade * 0.8)
        foam.set((r + (water and 0.35 or -0.5)) * S, fade * 0.8)
    end
end

function MAKE.drop(h)
    local color = hex(h.color)
    local y = groundAt(h.x * S, h.z * S)
    local parts, tick, pos = warning(h, y)
    local size = (h.size or 1.15) * S * 1.5
    local rock = h.style == "rock"
    local THROW = h.from and 1.1 or 0 -- 던진 바위는 떨어지기 전 이만큼 동안 보스 머리에서 하늘로 날아간다
    local top = pos + Vector3.new(0, BP.DROP_FROM * S, 0)
    local star, core, done
    return parts, function(t)
        if t < h.warn then tick(t / h.warn, t) end
        if t < h.warn - (rock and THROW or 0) then return end
        if not star then
            star = part(Vector3.new(size, size, size), CFrame.new(pos + Vector3.new(0, BP.DROP_FROM * S, 0)), color, 0.1)
            core = ball(star.Position, size * 1.25, color:Lerp(WHITE, 0.6), 0.15)
            parts[#parts + 1] = star
            parts[#parts + 1] = core
            if rock then
                star.Material, star.Transparency, core.Transparency = Enum.Material.CrackedLava, 0, 0.45
                star.Color = Color3.fromRGB(120, 52, 30)
                local chunk = part(star.Size * 0.92, star.CFrame * CFrame.Angles(0.8, 0.6, 0.4), star.Color, 0, star.Material)
                local w = Instance.new("Weld")
                w.Part0, w.Part1, w.C0 = star, chunk, CFrame.Angles(0.8, 0.6, 0.4)
                w.Parent = chunk
                chunk.Anchored = false
                chunk.Massless = true
                parts[#parts + 1] = chunk
                emitter(core, color, { Rate = LOW and 25 or 60, Lifetime = NumberRange.new(0.3, 0.7), Speed = NumberRange.new(2, 6), SpreadAngle = Vector2.new(180, 180), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 3.2), NumberSequenceKeypoint.new(1, 0) }) })
                if t < h.warn then sound("launch", h.from * S, 0.9, 0.6) end
            end
            light(core, color, 4, 36)
            local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
            a0.Position, a1.Position = Vector3.new(size * 0.55, 0, 0), Vector3.new(-size * 0.55, 0, 0)
            a0.Parent, a1.Parent = core, core
            local tr = Instance.new("Trail")
            tr.Attachment0, tr.Attachment1 = a0, a1
            tr.FaceCamera = true
            tr.Lifetime = 0.35
            tr.LightEmission = 1
            tr.LightInfluence = 0
            tr.Color = ColorSequence.new(WHITE, color)
            tr.Transparency = NumberSequence.new(0.1, 1)
            tr.WidthScale = NumberSequence.new(1, 0.1)
            tr.Parent = core
        end
        local fall = t - h.warn
        if fall < 0 then
            local k = 1 + fall / THROW
            local at = (h.from * S):Lerp(top, k) + Vector3.new(0, math.sin(k * math.pi) * 34, 0)
            star.CFrame = CFrame.new(at) * CFrame.Angles(t * 5, t * 7, 0.6)
            core.CFrame = CFrame.new(at)
        elseif fall < BP.DROP_SEC then
            local at = pos + Vector3.new(0, (BP.DROP_FROM - BP.DROP_SPEED * fall) * S, 0)
            star.CFrame = CFrame.new(at) * CFrame.Angles(fall * 13, fall * 18, 0.6)
            core.CFrame = CFrame.new(at)
        end
    end, function() -- 끝날 때 한 번: 충돌
        if done then return end
        done = true
        VFX.explosion(pos + Vector3.new(0, 2, 0), h.r * S * 1.1, color, hex(h.rim or h.color))
        sound("explosion", pos, 0.9, 1)
        shakeAt(pos, 0.8)
        if rock then burst(pos + Vector3.new(0, 1, 0), color, LOW and 14 or 34, 46, 2, true) end
    end
end

function MAKE.pull(h)
    local color = hex(h.color)
    local pos = Vector3.new(h.x * S, 0, h.z * S)
    local heart = pos + Vector3.new(0, 1.7 * S, 0)
    local orb = ball(heart, 2.4 * S, DARK, 0, Enum.Material.SmoothPlastic)
    local halo = ball(heart, 3 * S, color, 0.72)
    light(orb, color, 4, 44)
    local rings = {}
    local parts = { orb, halo }
    for i = 1, 3 do
        rings[i] = circle(pos + Vector3.new(0, i == 1 and 0.4 or 1.7 * S, 0), { { 0.7, color:Lerp(WHITE, 0.4), 0.05 }, { 2.4, color, 0.65 } }, 14)
        parts[#parts + 1] = rings[i].host
    end
    local dust = part(Vector3.new(0.2, 0.2, 0.2), CFrame.new(heart), WHITE, 1)
    parts[#parts + 1] = dust
    emitter(dust, color, { -- 바깥에서 안으로 빨려 든다
        Rate = 80, Lifetime = NumberRange.new(0.5, 0.8), Speed = NumberRange.new(22, 34), Shape = Enum.ParticleEmitterShape.Sphere,
        ShapeInOut = Enum.ParticleEmitterShapeInOut.Inward, ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface,
    })
    dust.Size = Vector3.new(40, 24, 40)
    sound("laserLow", heart, 1.4, 0.45)
    local burstDone
    return parts, function(t)
        if t < h.dur then
            local beat = 1 + math.sin(t * 9) * 0.12
            orb.Size = Vector3.new(1, 1, 1) * 2.4 * S * beat
            halo.Size = Vector3.new(1, 1, 1) * 3.1 * S * (1 + math.sin(t * 10) * 0.15)
            for i, c in ipairs(rings) do
                local q = (t * 0.9 + i / 3) % 1 -- 고리가 계속 안으로 조여든다
                c.host.CFrame = CFrame.new(c.host.Position) * CFrame.Angles(i == 1 and 0 or math.rad(24 * (i * 2 - 5)), 0, 0)
                c.set((1 - q) * 6.5 * S + 2.5 * S, q < 0.2 and 1 - q * 5 or 0, t * 5)
            end
            return
        end
        if not burstDone then
            burstDone = true
            VFX.explosion(heart, h.r * S * 1.5, color, color:Lerp(WHITE, 0.3))
            sound("explosion", heart, 1.1, 0.75)
            shakeAt(heart, 1)
            for i, p in ipairs(parts) do if i > 2 then p:Destroy() end end
        end
        local k = math.clamp((t - h.dur) / BP.PULL_FADE, 0, 1)
        orb.Size = Vector3.new(1, 1, 1) * math.max(0.1, 2.4 * S * (1 - k * 2))
        orb.Transparency = math.min(1, k * 2)
        halo.Size = Vector3.new(1, 1, 1) * S * (3 + k * 5)
        halo.Transparency = 0.6 + k * 0.4
    end
end

-- 최종 보스의 레이저: 바닥에 붙어 도는 굵은 빔. 뛰어넘는다
local function laser(h)
    local color = hex(h.color)
    local pivot = CFrame.new(h.x * S, 0, h.z * S)
    local len, y = h.len * S, h.y * S + 0.7
    local function bar(d, c, transparency)
        local p = part(Vector3.new(len, d, d), pivot, c, transparency)
        p.Shape = Enum.PartType.Cylinder
        return p
    end
    local core, glow, halo = bar(0.35, WHITE, 0.6), bar(1.5, color, 0.85), bar(3.6, color, 1)
    local strip = part(Vector3.new(len, 0.12, h.w * S), pivot, color, 0.85) -- 맞는 폭
    local heart = ball(pivot.Position + Vector3.new(0, y, 0), 5, color:Lerp(WHITE, 0.4), 0.2)
    light(heart, color, 4, 50)
    local spark = part(Vector3.new(1, 1, 1), pivot, WHITE, 1) -- 나와 가장 가까운 빔 위의 불꽃 · 빛
    local near = light(spark, color, 0, 34)
    local em = emitter(spark, color, { Lifetime = NumberRange.new(0.2, 0.5), Speed = NumberRange.new(8, 22), SpreadAngle = Vector2.new(70, 70), Acceleration = Vector3.new(0, -40, 0) })
    sound("laserLow", heart.Position, 1.6, 0.5)
    local lit
    return { core, glow, halo, strip, heart, spark }, function(t)
        local dir = pivot * CFrame.Angles(0, BP.sweepAngle(h, t), 0)
        local cf = dir * CFrame.new(0, y, len / 2) * CFrame.Angles(0, math.pi / 2, 0)
        core.CFrame, glow.CFrame, halo.CFrame = cf, cf, cf
        strip.CFrame = cf * CFrame.new(0, 0.15 - y + h.y * S, 0)
        heart.Size = Vector3.new(1, 1, 1) * (5 + math.sin(t * 22) * 0.6)
        local f = feet()
        if f then
            local along = math.clamp(dir:PointToObjectSpace(f).Z, 3, len)
            spark.CFrame = dir * CFrame.new(0, y, along)
        end
        if t < h.warn then
            local k = t / h.warn
            glow.Transparency = 0.9 - k * 0.3
            strip.Transparency = 0.9 - k * 0.25 + math.sin(t * 20) * 0.05
            return
        end
        if not lit then
            lit = true
            core.Size, glow.Size = Vector3.new(len, 0.9, 0.9), Vector3.new(len, 2, 2)
            core.Transparency, glow.Transparency, strip.Transparency = 0, 0.35, 0.75
            near.Brightness = 5
            em.Rate = LOW and 25 or 70
            sound("laser", heart.Position, 2, 0.45)
            shakeAt(heart.Position, 0.5)
        end
        halo.Transparency = 0.8 + math.sin(t * 18) * 0.06
    end
end

function MAKE.sweep(h)
    if h.hold then return laser(h) end
    local color = hex(h.color)
    local pivot = CFrame.new(h.x * S, 0, h.z * S)
    local len, w = h.len * S, h.w * S
    local core = part(Vector3.new(w, 0.14, len), pivot, color, 0.8)
    local wall = part(Vector3.new(w * 0.7, 1.5 * S, len), pivot, color, 1)
    local edge = part(Vector3.new(w * 0.3, 0.5 * S, len), pivot, WHITE, 1)
    local lit
    return { core, wall, edge }, function(t)
        local cf = pivot * CFrame.Angles(0, BP.sweepAngle(h, t), 0) * CFrame.new(0, 0, len / 2)
        core.CFrame = cf * CFrame.new(0, 0.2, 0)
        wall.CFrame = cf * CFrame.new(0, 0.8 * S, 0)
        edge.CFrame = cf * CFrame.new(0, 0.7 * S, 0)
        if t < h.warn then
            core.Transparency = 0.85 - t / h.warn * 0.35
            return
        end
        if not lit then
            lit = true
            core.Transparency, wall.Transparency, edge.Transparency = 0.1, 0.5, 0.1
            light(core, color, 3, 40)
            sound("laser", pivot.Position, 1.6, 0.6)
        end
    end
end

-- 토네이도 재앙: 판을 이어 붙인 깔때기 + 감아 오르는 불길 + 휘말린 바위. 깔때기는 모두 축 파츠 하나에 붙여 축만 돌린다
function MAKE.tornado(h)
    local H = h.H * S
    local axis = part(Vector3.new(0.2, 0.2, 0.2), CFrame.new(h.x * S, 0, h.z * S), WHITE, 1)
    local parts = { axis }
    local fades = {} -- { 파츠, 원래 투명도 }
    local function stick(p, cf)
        local w = Instance.new("Weld")
        w.Part0, w.Part1, w.C0 = axis, p, cf
        w.Parent = p
        p.Anchored = false
        p.Massless = true
        parts[#parts + 1] = p
    end
    -- ① 몸통: 층마다 조금씩 비틀어 감긴 결이 보이게 한다
    local sides, levels = LOW and 8 or 12, LOW and 5 or 8
    for l = 0, levels - 1 do
        local k0, k1 = l / levels, (l + 1) / levels
        local r0, r1 = BP.tornadoRadius(h, k0) * S, BP.tornadoRadius(h, k1) * S
        local rise, mid = H / levels, (r0 + r1) / 2
        local lean = math.atan2(r1 - r0, rise)
        local tall, wide = math.sqrt(rise * rise + (r1 - r0) ^ 2) * 1.03, 2 * math.max(r0, r1) * math.tan(math.pi / sides) * 1.02
        for i = 0, sides - 1 do
            local shade = 0.55 + 0.45 * math.abs(math.sin(i / sides * math.pi * 3 + l * 0.7))
            local p = part(Vector3.new(wide, tall, 0.5), axis.CFrame, Color3.fromRGB(74 * shade, 16 * shade, 24 * shade), 0.06, Enum.Material.Slate)
            fades[#fades + 1] = { p, 0.06 }
            stick(p, CFrame.Angles(0, i / sides * math.pi * 2 + l * 0.22, 0) * CFrame.new(0, (k0 + k1) / 2 * H, mid) * CFrame.Angles(lean, 0, 0))
        end
    end
    -- ② 감아 오르는 불길 나선 (짧은 네온 막대를 이어 붙인다)
    local steps, colors = LOW and 16 or 30, { hex(0xffb347), hex(0xff5a12), hex(0xffe08a) }
    local arms = LOW and 2 or 3
    for i = 1, arms do
        local prev
        for s = 0, steps do
            local k = s / steps
            local a = i / arms * math.pi * 2 - k * math.pi * 2 * 2.2
            local r = BP.tornadoRadius(h, k) * S * 1.03 + 0.8
            local at = Vector3.new(math.cos(a) * r, k * H, math.sin(a) * r)
            if prev then
                local d = 0.7 + k * 1.7
                local p = part(Vector3.new(d, d, (at - prev).Magnitude + d * 0.7), axis.CFrame, colors[i], 0)
                fades[#fades + 1] = { p, 0 }
                stick(p, CFrame.lookAt((at + prev) / 2, at))
            end
            prev = at
        end
    end
    -- ③ 휘말려 도는 바위
    local rocks = {}
    for i = 1, LOW and 6 or 16 do
        local d = 2 + math.random() * 4
        local p = part(Vector3.new(d, d * 0.7, d * 0.8), axis.CFrame, Color3.fromRGB(72, 40, 40), 0, Enum.Material.Slate)
        fades[#fades + 1] = { p, 0 }
        rocks[i] = { p, math.random(), math.random() * 6.3, 0.05 + math.random() * 0.08, 3 + math.random() * 2 }
        parts[#parts + 1] = p
    end    local warn = circle(axis.Position, { { 0.8, hex(0xff3b12), 0 }, { 3, hex(0xff3b12), 0.6 } }, 14)
    warn.set(h.rB * S, 0)
    parts[#parts + 1] = warn.host
    -- ④ 흙먼지와 파편
    local dust = part(Vector3.new(h.rB * 3 * S, 1, h.rB * 3 * S), axis.CFrame, WHITE, 1)
    parts[#parts + 1] = dust
    local smoke = emitter(dust, WHITE, {
        Texture = "rbxasset://textures/particles/smoke_main.dds", Rate = LOW and 10 or 26, Lifetime = NumberRange.new(0.9, 1.6), Speed = NumberRange.new(10, 22),
        SpreadAngle = Vector2.new(50, 50), LightEmission = 0.15, LightInfluence = 0.6, Rotation = NumberRange.new(0, 360), RotSpeed = NumberRange.new(-140, 140),
        Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 5), NumberSequenceKeypoint.new(1, 15) }), Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 1) }),
    })
    smoke.Color = ColorSequence.new(Color3.fromRGB(96, 40, 40))
    local embers = emitter(dust, hex(0xff7a2a), { Rate = LOW and 14 or 40, Lifetime = NumberRange.new(1, 2), Speed = NumberRange.new(24, 60), SpreadAngle = Vector2.new(22, 22), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.3), NumberSequenceKeypoint.new(1, 0) }) })
    -- 꼭대기에 번지는 먹구름
    local crown = part(Vector3.new(h.rT * 1.7 * S, 2, h.rT * 1.7 * S), axis.CFrame, WHITE, 1)
    parts[#parts + 1] = crown
    local cloud = smoke:Clone()
    cloud.Rate, cloud.Speed, cloud.SpreadAngle = LOW and 8 or 22, NumberRange.new(2, 7), Vector2.new(180, 180)
    cloud.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 14), NumberSequenceKeypoint.new(1, 30) })
    cloud.Color = ColorSequence.new(Color3.fromRGB(58, 24, 28))
    cloud.Parent = crown
    light(dust, hex(0xff5a1e), 4, 46)
    sound("launch", axis.Position, 2, 0.4)
    local lastFade, whoosh = -1, 0
    return parts, function(t)
        local x, z = BP.tornadoAt(h, t)
        local fade = math.clamp(math.min(t / BP.TORNADO.RISE, (h.life - t) / BP.TORNADO.SINK), 0, 1)
        local base = CFrame.new(x * S, -(1 - fade) * H * 0.4, z * S) * CFrame.Angles(math.cos(t * 0.95) * 0.03, 0, math.sin(t * 1.15) * 0.04)
        axis.CFrame = base * CFrame.Angles(0, -t * 3.4, 0)
        for _, r in ipairs(rocks) do -- 나선을 타고 솟아오른다
            local k = (r[2] + t * r[4]) % 1
            local a, d = r[3] - t * r[5], BP.tornadoRadius(h, k) * S * 1.18 + 3
            r[1].CFrame = base * CFrame.new(math.cos(a) * d, k * H * 0.95, math.sin(a) * d) * CFrame.Angles(t * 2.2 + r[3], t * 1.7, 0)
        end
        warn.host.CFrame = CFrame.new(x * S, 0.5, z * S)
        dust.CFrame = CFrame.new(x * S, 1, z * S)
        crown.CFrame = base * CFrame.new(0, H, 0)
        if math.abs(fade - lastFade) > 0.02 or (fade == 1 and lastFade ~= 1) then
            lastFade = fade
            for _, q in ipairs(fades) do
                local v = 1 - (1 - q[2]) * fade
                q[1].Transparency = v
            end
            smoke.Enabled, embers.Enabled, cloud.Enabled = fade > 0.5, fade > 0.5, fade > 0.5
        end
        if t > whoosh then
            whoosh = t + 1.6
            sound("slide", Vector3.new(x * S, 6, z * S), 1.6, 0.35)
        end
        local f = feet()
        if f and (f - Vector3.new(x * S, f.Y, z * S)).Magnitude < (h.rB + 5) * S then shake(0.05) end -- 가까우면 땅이 떨린다
    end
end

-- 용암 상승: 광장 바닥 전체가 차오르고, 내 둘레에 안전 탑이 솟는다.
-- 탑은 내 캐릭터가 딛고 서는 진짜 발판이다 (혼자 하는 스토리라 내 화면에만 있어도 된다)
function MAKE.lava(h)
    local L = BP.LAVA
    local thick = 2
    local pool = part(Vector3.new(h.hx * 2 * S, thick, h.hz * 2 * S), CFrame.new(h.x * S, -10, h.z * S), Color3.fromRGB(255, 92, 30), 0, Enum.Material.CrackedLava)
    local haze = part(Vector3.new(h.hx * 2 * S, 0.1, h.hz * 2 * S), pool.CFrame, hex(0xff5a1e), 0.91)
    local follow = part(Vector3.new(90, 0.5, 90), pool.CFrame, WHITE, 1) -- 불티와 붉은 빛은 내 둘레에만
    local em = emitter(follow, hex(0xff8a3d), { Rate = LOW and 25 or 80, Lifetime = NumberRange.new(0.8, 1.8), Speed = NumberRange.new(6, 18), SpreadAngle = Vector2.new(25, 25), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.9), NumberSequenceKeypoint.new(1, 0) }) })
    em.Enabled = false
    local glow = light(follow, hex(0xff5a1e), 0, 60)
    local parts, towers = { pool, haze, follow }, {}
    local cyan, bodyH = hex(0x7df6ff), (L.TOWER_TOP + 0.6) * S
    for i, tw in ipairs(h.towers) do
        local pos = Vector3.new(tw.x * S, L.TOWER_TOP * S, tw.z * S) -- 다 솟았을 때 윗면
        local r = L.TOWER_R * S
        local col = cylinder(pos, r * 0.9, bodyH, Color3.fromRGB(43, 55, 66), 0)
        col.Material = Enum.Material.Metal
        local cap = cylinder(pos, r, 0.6, Color3.fromRGB(70, 90, 110), 0)
        cap.Material = Enum.Material.DiamondPlate
        for _, p in ipairs({ col, cap }) do
            p.CanCollide, p.CanQuery = true, true
            p.CustomPhysicalProperties = PhysicalProperties.new(1, 1, 0)
        end
        local mark = circle(pos, { { 0.5, cyan, 0 }, { 1.8, cyan, 0.6 } }, 12)
        mark.set(r * 0.97, 0)
        local guide = cylinder(pos, 0.7, 60, cyan, 0.45) -- 멀리서도 보이는 안내 빛
        towers[i] = { pos = pos, col = col, cap = cap, mark = mark.host, guide = guide }
        for _, p in ipairs({ col, cap, mark.host, guide }) do parts[#parts + 1] = p end
        VFX.groundPuff(Vector3.new(pos.X, 0.5, pos.Z), Color3.fromRGB(205, 180, 170), 2)
    end
    sound("explosion", pool.Position, 1.2, 0.5)
    sound("laserLow", pool.Position, 1.4, 0.35)
    local whole = BP.duration(h)
    return parts, function(t)
        local up = math.clamp(math.min(t / L.TOWER_UP, (whole - t) / 0.4), 0, 1)
        up = up * up * (3 - 2 * up)
        local sink = Vector3.new(0, -(1 - up) * bodyH, 0)
        for _, tw in ipairs(towers) do
            local top = tw.pos + sink
            tw.cap.CFrame = CFrame.new(top - Vector3.new(0, 0.3, 0)) * UPRIGHT
            tw.col.CFrame = CFrame.new(top - Vector3.new(0, 0.6 + bodyH / 2, 0)) * UPRIGHT
            tw.mark.CFrame = CFrame.new(top + Vector3.new(0, 0.12, 0))
            tw.guide.CFrame = CFrame.new(top + Vector3.new(0, 30, 0)) * UPRIGHT
            tw.guide.Transparency = 0.6 + math.sin(t * 7) * 0.15 + (t > h.warn + L.RISE and 0.2 or 0)
        end
        local lv = BP.lavaLevel(h, t) * S
        local show = lv > 0.03
        pool.CFrame = CFrame.new(h.x * S, show and lv - thick / 2 or -10, h.z * S)
        haze.CFrame = CFrame.new(h.x * S, show and lv + 0.25 + math.sin(t * 3) * 0.1 or -10, h.z * S)
        haze.Transparency = 0.91 + math.sin(t * 5) * 0.06
        em.Enabled = show
        glow.Brightness = lv / (h.peak * S) * 3
        local f = feet()
        if f then follow.CFrame = CFrame.new(f.X, lv + 1, f.Z) end
        if t > h.warn and t < h.warn + L.RISE then shake(0.03) end
    end
end

-- 보급 메디킷: 가까이 가면 서버가 회복시키고 거두어 간다
function MAKE.kit(h)
    local pos = Vector3.new(h.x * S, groundAt(h.x * S, h.z * S) + 2.6, h.z * S)
    local green = hex(0x4dffc3)
    local box = part(Vector3.new(2.6, 1.8, 1.4), CFrame.new(pos), Color3.fromRGB(240, 246, 250), 0, Enum.Material.SmoothPlastic)
    local a, b = part(Vector3.new(1.2, 0.36, 1.5), box.CFrame, green), part(Vector3.new(0.36, 1.2, 1.5), box.CFrame, green)
    local mark = circle(pos - Vector3.new(0, 2.2, 0), { { 0.5, green, 0.1 } }, 10)
    mark.set(3.4, 0)
    local guide = cylinder(pos + Vector3.new(0, 12, 0), 0.35, 24, green, 0.6)
    light(box, green, 2, 16)
    burst(pos, green, 12, 16, 1)
    return { box, a, b, mark.host, guide }, function(t)
        local cf = CFrame.new(pos + Vector3.new(0, math.sin(t * 2.6) * 0.35, 0)) * CFrame.Angles(0, t * 1.6, 0)
        box.CFrame, a.CFrame, b.CFrame = cf, cf, cf
        guide.Transparency = t > h.life - 5 and (t % 0.4 < 0.2 and 1 or 0.6) or 0.6 -- 사라지기 5초 전부터 깜빡인다
    end
end

function MAKE.shot(h)
    local color = hex(h.color)
    local d = h.r * 2.2 * S
    local soft = h.r > 0.5 -- 거품
    local orb = ball(Vector3.new(h.x, h.y, h.z) * S, d, soft and color or color:Lerp(WHITE, 0.5), soft and 0.35 or 0, soft and Enum.Material.Glass or NEON)
    local glow = ball(orb.Position, d * 1.9, color, 0.75)
    emitter(orb, color, { Rate = 26, Lifetime = NumberRange.new(0.25, 0.5), Speed = NumberRange.new(0.5, 2), SpreadAngle = Vector2.new(180, 180) })
    if h.homing then light(orb, color, 3, 18) end
    local function blocked(ax, ay, az, bx, by, bz)
        local from = Vector3.new(ax, ay, az) * S
        return mapRay(from, Vector3.new(bx, by, bz) * S - from) ~= nil
    end
    return { orb, glow }, function(t)
        local f = feet()
        local p = f and f / S or Vector3.new(0, -999, 0)
        local r = BP.stepShot(h, math.min(t, BP.SHOT_LIFE), p.X, p.Y, p.Z, blocked)
        local at = Vector3.new(h.x, h.y, h.z) * S
        orb.CFrame = CFrame.new(at)
        glow.CFrame = CFrame.new(at)
        if r then
            burst(at, color, 12, 18, 1)
            return true -- 여기서 끝
        end
    end
end

local function finish(i, natural)
    local e = live[i]
    table.remove(live, i)
    if natural and e.ending then pcall(e.ending) end
    for _, p in ipairs(e.parts) do p:Destroy() end
end

local function stop()
    if conns then
        for _, c in ipairs(conns) do c:Disconnect() end
        conns = nil
    end
end

local function render(dt)
    local now = Workspace:GetServerTimeNow()
    for i = #live, 1, -1 do
        local e = live[i]
        local t = now - e.h.at
        if t >= e.len then
            finish(i, true)
        elseif t >= 0 then
            local ok, over = pcall(e.step, t, dt)
            if not ok then
                warn("[BossPhase2FX] " .. tostring(e.h.k) .. ": " .. tostring(over))
                finish(i)
            elseif over then
                finish(i)
            end
        end
    end
    if #live == 0 then stop() end
end

-- 중력장: 내 캐릭터는 내 쪽에서 움직이므로 끌어당김도 여기서 한다. 벽은 통과하지 못한다.
local function pull(dt)
    local r = myRoot()
    if not r or r.Anchored then return end
    local now = Workspace:GetServerTimeNow()
    for _, e in ipairs(live) do
        local h = e.h
        local t = now - h.at
        if h.k == "pull" and t >= 0 and t < h.dur then
            local to = Vector3.new(h.x * S - r.Position.X, 0, h.z * S - r.Position.Z)
            local d = to.Magnitude
            if d > 1.6 * S then
                local dir = to / d
                local stepLen = math.min(d - 1.4 * S, h.str * S * dt)
                if not mapRay(r.Position, dir * (stepLen + 1.6)) and not mapRay(r.Position - Vector3.new(0, 1.8, 0), dir * (stepLen + 1.6)) then
                    r.CFrame += dir * stepLen
                end
            end
        end
    end
end

-- 일식: 화면이 어두워지고 하늘에 검은 해가 뜬다
local endEclipse = nil -- 어두워진 화면을 되돌리는 함수 (판이 먼저 끝나면 바로 부른다)
local function eclipse(bossPos)
    if endEclipse then endEclipse() end
    local cc = Instance.new("ColorCorrectionEffect")
    cc.Name = "SF_Eclipse"
    cc.Parent = Lighting
    TweenService:Create(cc, TweenInfo.new(0.7), { Brightness = -0.05, Contrast = 0.04, TintColor = Color3.fromRGB(196, 160, 255) }):Play()
    local at = bossPos + Vector3.new(0, 120, 0)
    local sun = ball(at, 46, Color3.new(0, 0, 0), 0, Enum.Material.SmoothPlastic)
    local corona = circle(at, { { 5, hex(0xff2d55), 0.1 }, { 18, hex(0xb46bff), 0.6 } }, 20)
    corona.host.CFrame = CFrame.lookAt(at, Workspace.CurrentCamera.CFrame.Position) * CFrame.Angles(math.pi / 2, 0, 0)
    corona.set(25, 0)
    local function restore()
        if endEclipse ~= restore then return end
        endEclipse = nil
        TweenService:Create(cc, TweenInfo.new(0.8), { Brightness = 0, Contrast = 0, TintColor = WHITE }):Play()
        TweenService:Create(sun, TweenInfo.new(0.6), { Transparency = 1 }):Play()
        corona.host:Destroy()
        Debris:AddItem(cc, 0.8)
        Debris:AddItem(sun, 0.8)
    end
    endEclipse = restore
    task.delay(3.4, restore)
end

function FX.clear()
    for i = #live, 1, -1 do finish(i) end
    if endEclipse then endEclipse() end
    stop()
end

function FX.play(ev, onShake)
    if ev.clear then return FX.clear() end
    if ev.take then -- 메디킷을 주웠다
        for i = #live, 1, -1 do
            local h = live[i].h
            if h.k == "kit" and h.id == ev.take then
                finish(i)
                Sfx.play("levelUp", 1, 1.3)
                local f = feet()
                if f then burst(f + Vector3.new(0, 1, 0), hex(0x4dffc3), 20, 18, 1.1, true) end
            end
        end
        return
    end
    shake = onShake or shake
    for _, pos in ipairs(ev.rings or {}) do -- 부하가 나타나는 자리
        local c = circle(pos + Vector3.new(0, 0.5, 0), { { 0.8, WHITE, 0.1 }, { 2.6, hex(0xffd166), 0.5 } })
        local beamUp = cylinder(pos + Vector3.new(0, 20, 0), 3, 40, hex(0xffd166), 0.6)
        TweenService:Create(beamUp, TweenInfo.new(0.7), { Transparency = 1, Size = Vector3.new(40, 0.5, 0.5) }):Play()
        task.spawn(function()
            for i = 1, 24 do
                c.set(2 + i * 0.4, i / 24)
                RunService.RenderStepped:Wait()
            end
            c.host:Destroy()
        end)
        Debris:AddItem(beamUp, 0.75)
    end
    if ev.id == "eclipse" and typeof(ev.boss) == "Vector3" then eclipse(ev.boss) end
    for _, h in ipairs(ev.hazards or {}) do
        h.at = ev.at
        local parts, step, ending = MAKE[h.k](h)
        live[#live + 1] = { h = h, parts = parts, step = step, ending = ending, len = BP.duration(h) }
    end
    if #live > 0 and not conns then
        conns = { RunService.RenderStepped:Connect(render), RunService.PreSimulation:Connect(pull) }
    end
end

-- 최종 보스 연출(FinalCineFX)도 같은 그림 도구를 쓴다
FX.kit = { part = part, cylinder = cylinder, ball = ball, circle = circle, light = light, emitter = emitter, burst = burst, bolt = bolt, hex = hex }

return FX
