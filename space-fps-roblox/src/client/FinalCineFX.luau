--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalCineFX (ModuleScript, Client)
--  최종 보스(10-5) 연출: 변신 컷신 · 포효 · 날아가기 · 연타 처형 · 연쇄 폭발. (발판 등반은 FinalClimbFX)
--  진행과 판정은 서버(FinalBoss)가 한다. 여기서는 카메라·보스 자세·효과·연타 입력만 맡는다.
--    FX.play(ev, shakeSetting) · FX.clear()
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local FC = require(Shared:WaitForChild("FinalCine"))
local RemotesDef = require(Shared:WaitForChild("Remotes"))
local Cinematic = require(script.Parent:WaitForChild("Cinematic"))
local Kit = require(script.Parent:WaitForChild("BossPhase2FX")).kit
local Climb = require(script.Parent:WaitForChild("FinalClimbFX"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local VFX = require(script.Parent:WaitForChild("VFXController"))

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local V, A = Vector3.new, CFrame.Angles
local WHITE = Color3.new(1, 1, 1)
local RED, LAVA, GOLD, CYAN = Kit.hex(0xff2d55), Kit.hex(0xff4a1e), Kit.hex(0xffd166), Kit.hex(0x38e8ff)
local LOW = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled -- 휴대폰은 효과 수를 줄인다

local FX = {}
local run = nil      -- 진행 중인 연출
local cracks = {}    -- 페이즈 2 동안 남는 용암 균열
local shakeK = 1

-- ── 화면 ────────────────────────────────────────────────────────────────────
local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_FinalCine"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 61
gui.Parent = playerGui

local flash = Instance.new("Frame")
flash.Name = "Flash"
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.fromRGB(255, 244, 230)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 9
flash.Parent = gui

local function blink(sec, from)
    flash.BackgroundTransparency = from or 0
    TweenService:Create(flash, TweenInfo.new(sec, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { BackgroundTransparency = 1 }):Play()
end

local function round(inst, px)
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(px, 0)
    c.Parent = inst
end

-- 연타 안내: 큰 버튼 모양 + 게이지 (화면 아무 곳이나 눌러도 된다)
local qte = Instance.new("Frame")
qte.Name = "Qte"
qte.AnchorPoint = Vector2.new(0.5, 1)
qte.Position = UDim2.fromScale(0.5, 0.85)
qte.Size = UDim2.fromScale(0.5, 0.2)
qte.BackgroundTransparency = 1
qte.Visible = false
qte.Parent = gui
local qteLimit = Instance.new("UISizeConstraint")
qteLimit.MinSize = Vector2.new(300, 96)
qteLimit.MaxSize = Vector2.new(560, 170)
qteLimit.Parent = qte

local function text(name, pos, size, maxSize, font, color)
    local l = Instance.new("TextLabel")
    l.Name = name
    l.AnchorPoint = Vector2.new(0.5, 0)
    l.Position, l.Size = pos, size
    l.BackgroundTransparency = 1
    l.Font, l.TextColor3, l.TextScaled = font, color, true
    local m = Instance.new("UITextSizeConstraint")
    m.MaxTextSize = maxSize
    m.Parent = l
    local s = Instance.new("UIStroke")
    s.Thickness, s.Transparency = 2, 0.3
    s.Parent = l
    l.Parent = qte
    return l
end
local mash = text("Mash", UDim2.fromScale(0.5, 0), UDim2.fromScale(1, 0.44), 46, Enum.Font.GothamBlack, WHITE)
local mashScale = Instance.new("UIScale")
mashScale.Parent = mash
local count = text("Count", UDim2.fromScale(0.5, 0.76), UDim2.fromScale(1, 0.2), 20, Enum.Font.GothamBold, Color3.fromRGB(255, 226, 170))

local gauge = Instance.new("Frame")
gauge.Name = "Gauge"
gauge.Position = UDim2.fromScale(0, 0.54)
gauge.Size = UDim2.fromScale(1, 0.13)
gauge.BackgroundColor3 = Color3.fromRGB(16, 4, 10)
gauge.BackgroundTransparency = 0.2
gauge.BorderSizePixel = 0
gauge.Parent = qte
round(gauge, 1)
local gaugeStroke = Instance.new("UIStroke")
gaugeStroke.Color, gaugeStroke.Thickness, gaugeStroke.Transparency = GOLD, 2, 0.35
gaugeStroke.Parent = gauge
local fill = Instance.new("Frame")
fill.Name = "Fill"
fill.Size = UDim2.fromScale(0, 1)
fill.BackgroundColor3 = WHITE
fill.BorderSizePixel = 0
fill.Parent = gauge
round(fill, 1)
local grad = Instance.new("UIGradient")
grad.Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, RED), ColorSequenceKeypoint.new(0.55, Color3.fromRGB(255, 138, 61)), ColorSequenceKeypoint.new(1, GOLD) })
grad.Parent = fill

-- ── 도구 ────────────────────────────────────────────────────────────────────
local function setHud(on)
    for _, name in ipairs({ "SpaceFPS_HUD", "SpaceFPS_UI" }) do
        local g = playerGui:FindFirstChild(name)
        if g then
            local ui = playerGui:FindFirstChild("SpaceFPS_UI")
            local sel = ui and ui:FindFirstChild("GameSelect")
            g.Enabled = on and not (name == "SpaceFPS_HUD" and sel ~= nil and sel.Visible)
        end
    end
end

local function smooth(k)
    k = math.clamp(k, 0, 1)
    return k * k * (3 - 2 * k)
end

local function hideBody()
    local ch = player.Character
    if not ch then return end
    for _, d in ipairs(ch:GetDescendants()) do
        if d:IsA("BasePart") then d.LocalTransparencyModifier = 1 end
    end
end

-- 커지며 사라지는 빛의 고리. face 를 주면 그쪽을 바라보게 세운다
local function ring(pos, r0, r1, sec, color, width, face)
    task.spawn(function()
        local c = Kit.circle(pos, { { width, color, 0.35 }, { width * 0.3, WHITE, 0.1 } }, 16)
        if face then c.host.CFrame = CFrame.lookAt(pos, face) * A(math.pi / 2, 0, 0) end
        local t = 0
        while t < sec do
            local k = t / sec
            c.set(r0 + (r1 - r0) * (1 - (1 - k) ^ 2), k)
            t += RunService.RenderStepped:Wait()
        end
        c.host:Destroy()
    end)
end

local function rand(a, b) return a + math.random() * (b - a) end

-- 겹겹이 터지는 대폭발 (원본 finalMegaBoom)
local function megaBoom(r, scale)
    local u = r.u
    for i = 1, math.max(3, math.floor((LOW and 4 or 9) * scale + 0.5)) do
        local a, d = math.random() * math.pi * 2, math.random() * 6.5 * u
        local color = i % 3 == 0 and GOLD or (i % 3 == 1 and RED or CYAN)
        VFX.explosion(r.head + V(math.cos(a) * d, rand(-4.5, 5) * u, math.sin(a) * d), rand(3, 7) * u, color, color)
    end
    for i = 0, 2 do
        ring(r.head - V(0, (4 + i * 3.2) * u, 0), 2 * u, (24 + i * 18) * u, 0.9 + i * 0.15, i % 2 == 1 and GOLD or WHITE, 1.6 * u)
    end
    Kit.burst(r.head, GOLD, LOW and 24 or 70, 30 * u, 1.1 * u)
    blink(0.4, 0.45)
    r.shake = 1
    Sfx.play("explosion", 1.3, 0.7)
end

-- ── 보스 자세 ───────────────────────────────────────────────────────────────
--  서버는 연출 동안 보스를 움직이지 않는다. 화면에서만 파츠를 옮겼다가 끝나면 제자리로 돌린다.
local function findBoss(r)
    if r.parts and #r.parts > 0 then return end
    r.parts, r.headCF, r.jawCF = {}, nil, nil
    local ready = false
    for _, p in ipairs(CollectionService:GetTagged(FC.TAG)) do
        if p:GetAttribute("Owner") == player.UserId and p:IsDescendantOf(Workspace) then
            r.parts[#r.parts + 1] = { p = p, cf = p.CFrame }
            if p.Name == "HeadHub" then r.headCF = p.CFrame elseif p.Name == "JawHub" then r.jawCF = p.CFrame end
            if p.Name == "Body" then ready = ((p.Position - r.pos) * V(1, 0, 1)).Magnitude < 3 end
        end
    end
    if not (ready and r.headCF and r.jawCF) then r.parts = {} end -- 새 자리가 아직 도착하지 않았다 → 다음 프레임에 다시
end

-- move = 월드에서 통째로 움직임 · up = 고개 젖힘 · jaw = 입 벌림 (rad)
local function pose(r, move, up, jaw)
    findBoss(r)
    local headCF = r.headCF and r.headCF * A(up or 0, 0, 0)
    for _, q in ipairs(r.parts) do
        local cf = q.cf
        if headCF and q.p.Name == "HeadHub" then
            cf = headCF
        elseif headCF and q.p.Name == "JawHub" then
            cf = headCF * r.headCF:ToObjectSpace(r.jawCF) * A(-(jaw or 0), 0, 0)
        elseif q.p.Name == "OrbitHub" and headCF and up then
            cf -= V(0, 400, 0) -- 도는 파편이 카메라 앞을 가리지 않게 치워 둔다
        end
        q.p.CFrame = move and move * cf or cf
    end
end

-- ── 카메라 ──────────────────────────────────────────────────────────────────
local function look(r, from, at, fov, roll)
    local cam = Workspace.CurrentCamera
    cam.CameraType = Enum.CameraType.Scriptable
    local j = r.shake * shakeK * 0.35
    cam.CFrame = CFrame.lookAt(from + V(rand(-j, j), rand(-j, j), rand(-j, j)), at) * A(0, 0, roll or 0)
    cam.FieldOfView = fov
    -- 연출용 조명: 카메라 위에서 어두운 갑옷을 비춘다
    if not r.key then
        r.key = Kit.part(V(0.2, 0.2, 0.2), cam.CFrame, WHITE, 1)
        Kit.light(r.key, Kit.hex(0xffc8a0), 2.6, 60)
    end
    local toHead = r.head - from
    r.key.CFrame = CFrame.new(r.head - toHead.Unit * math.min(toHead.Magnitude, 11 * r.u) + V(0, 4 * r.u, 0))
end

local function eyeOffset()
    local ch = player.Character
    local head, root = ch and ch:FindFirstChild("Head"), ch and ch:FindFirstChild("HumanoidRootPart")
    return head and root and V(0, head.Position.Y - root.Position.Y, 0) or V(0, 1.5, 0)
end

-- 카메라와 조작을 플레이어에게 돌려준다 (보스를 바라보는 1인칭)
local function release(r)
    if run ~= r then return end
    run = nil
    RunService:UnbindFromRenderStep("SF_FinalCine")
    qte.Visible = false
    if r.orb then r.orb:Destroy() end
    if r.fire then r.fire:Destroy() end
    if r.key then r.key:Destroy() end
    if r.orbRing then r.orbRing.host:Destroy() end
    Cinematic.close()
    setHud(true)
    local cam = Workspace.CurrentCamera
    local ch = player.Character
    local head = ch and ch:FindFirstChild("Head")
    if head and r.head then
        local at = V(r.head.X, head.Position.Y + 6, r.head.Z)
        if (at - head.Position).Magnitude > 8 then cam.CFrame = CFrame.lookAt(head.Position, at) end
    end
    cam.CameraType = Enum.CameraType.Custom
end

-- ── 장면 ────────────────────────────────────────────────────────────────────
local STEP = {}

local function clearCracks()
    for _, p in ipairs(cracks) do p:Destroy() end
    table.clear(cracks)
end

-- ① 변신: 바닥이 갈라지고 거대한 몸이 용암을 뚫고 솟는다
function STEP.intro(r, t)
    local u, base = r.u, r.pos
    if not r.began then
        r.began = true
        blink(0.6)
        Sfx.play("explosion", 1.2, 0.55)
        clearCracks()
        for i = 1, LOW and 7 or 14 do
            local a, d, len = rand(0, math.pi * 2), rand(7, 24) * u, rand(8, 24) * u
            local dir = V(math.cos(a), 0, math.sin(a))
            local cf = CFrame.lookAt(base + dir * d + V(0, 0.16 + i * 0.004, 0), base + dir * (d + 1) + V(0, 0.16 + i * 0.004, 0)) * A(0, rand(-0.5, 0.5), 0)
            local p = Kit.part(V(rand(0.35, 0.9) * u, 0.08, 0.2), cf, i % 3 == 0 and RED or LAVA, 0.15)
            TweenService:Create(p, TweenInfo.new(0.9, Enum.EasingStyle.Quart, Enum.EasingDirection.Out, 0, false, rand(0, 0.5)), { Size = V(p.Size.X, 0.08, len) }):Play()
            cracks[#cracks + 1] = p
        end
        -- 솟는 동안 발밑에서 뿜는 용암
        r.fire = Kit.part(V(14 * u, 0.2, 14 * u), CFrame.new(base + V(0, 0.4, 0)), WHITE, 1)
        r.fireFx = Kit.emitter(r.fire, LAVA, {
            Lifetime = NumberRange.new(0.5, 1.1), Speed = NumberRange.new(10 * u, 24 * u), SpreadAngle = Vector2.new(24, 24),
            Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.7 * u), NumberSequenceKeypoint.new(1, 0) }),
            Acceleration = V(0, -40, 0), Rate = LOW and 60 or 170,
        })
        Kit.light(r.fire, LAVA, 6, 60)
    end
    local k = smooth((t - 0.25) / 1.9)
    local sink = (r.height * 1.75) * (1 - k)
    local roar = math.sin(math.clamp((t - 1.9) / 1.3, 0, 1) * math.pi)
    pose(r, CFrame.new(0, -sink, 0), 0.5 * roar, 0.62 * roar)
    if k > 0 and k < 1 then
        r.shake = math.max(r.shake, 0.55)
        if t >= (r.boomT or 0.3) then
            r.boomT = t + 0.32
            local a = rand(0, math.pi * 2)
            VFX.explosion(base + V(math.cos(a) * 6 * u, u, math.sin(a) * 6 * u), 5 * u, LAVA, RED)
        end
    elseif k >= 1 and not r.stood then
        r.stood = true
        r.fireFx.Enabled = false
        r.shake = 1
        Sfx.play("explosion", 1.4, 0.45)
        ring(base + V(0, 0.6, 0), 4 * u, 46 * u, 1.1, RED, 2.4 * u)
        for i = 0, 2 do
            task.delay(i * 0.16, function()
                if run == r then ring(r.head, 1.2 * u, 16 * u, 0.9, i % 2 == 0 and RED or Kit.hex(0xffb066), 1.1 * u, Workspace.CurrentCamera.CFrame.Position) end
            end)
        end
        for i = 1, LOW and 2 or 4 do
            local a = i / 4 * math.pi * 2
            Kit.bolt(base + V(math.cos(a) * 11 * u, 0, math.sin(a) * 11 * u), 40 * u, RED)
        end
    end
    local kc = math.clamp(t / FC.INTRO, 0, 1)
    local from = base + V(math.sin(t * 0.35) * 6, 5.5 + kc * 2.5, 26 - kc * 4) * u
    look(r, from, base + V(0, 3 * u + r.height * 0.42 * k, 0), 86 - kc * 8)
    if t >= FC.INTRO then
        pose(r)
        release(r)
    end
end

-- ② HP 1 포효 → 충격파에 광장 끝까지 날아간다
function STEP.roar(r, t)
    local u = r.u
    if not r.began then
        r.began = true
        blink(0.5, 0.1)
        Sfx.play("explosion", 1.3, 0.45)
        Cinematic.play({ kick = "마지막 발악 · HP 1", title = "멸망의 포효", line = "하늘 — 코어가 무너지고 있어요! 충격파를 조심하세요!", color = RED, hold = true })
        for i = 0, LOW and 2 or 3 do
            task.delay(0.12 + i * 0.16, function()
                if run ~= r then return end
                ring(r.head, 1.2 * u, 14 * u, 1.1, i % 2 == 0 and Kit.hex(0xffb066) or RED, 1.2 * u, Workspace.CurrentCamera.CFrame.Position)
            end)
        end
        ring(r.pos + V(0, 0.6, 0), 5 * u, 55 * u, 1.5, RED, 2.6 * u)
    end
    local env = math.sin(math.clamp(t / 2.1, 0, 1) * math.pi * 0.92)
    pose(r, nil, 0.66 * env, 0.62 * env)

    if t < FC.ROAR then
        if t > 0.35 and not r.burst then
            r.burst = true
            VFX.explosion(r.head, 9 * u, RED, Kit.hex(0xffb066))
        end
        r.shake = math.max(r.shake, 0.4 + env * 0.5)
        local k = t / FC.ROAR
        local d = 24 - k * 5
        look(r, r.pos + V(math.sin(0.5) * d, 5 + k * 3, math.cos(0.5) * d) * u, r.head - V(0, 2 * u, 0), 76 - k * 8)
        return
    end
    local eye = eyeOffset()
    local k = math.clamp((t - FC.ROAR) / FC.FLY, 0, 1)
    if not r.launched then
        r.launched = true
        blink(0.45, 0)
        r.shake = 1
        Sfx.play("explosion", 1.2, 0.9)
        Sfx.play("slide", 1.4, 0.5)
        VFX.explosion(r.from, 8, RED, Kit.hex(0xffb066))
    end
    if k < 1 then
        local peak = math.clamp((r.to - r.from).Magnitude * 0.17, 27, 90)
        local at = r.from:Lerp(r.to, k) + eye + V(0, math.sin(k * math.pi) * peak, 0)
        look(r, at, r.head - V(0, 3.5 * u, 0), 80 + math.sin(k * math.pi) * 12, math.sin(k * math.pi * 2) * 0.16)
        return
    end
    local after = t - FC.ROAR - FC.FLY
    if not r.landed then
        r.landed = true
        r.shake = 1
        Sfx.play("explosion", 0.9, 1)
        local feet = r.to - V(0, 2.8, 0)
        for i = 1, 8 do
            local a = i / 8 * math.pi * 2
            VFX.groundPuff(feet + V(math.cos(a) * 5, 0, math.sin(a) * 5), Color3.fromRGB(205, 180, 170), 1.8)
        end
        ring(feet + V(0, 0.4, 0), 1, 20, 0.6, Kit.hex(0xffb066), 1.6)
    end
    local dip = math.sin(math.clamp(after / 0.5, 0, 1) * math.pi) * 1.6
    look(r, r.to + eye - V(0, dip, 0), r.head - V(0, 3.5 * u, 0), 76)
end

-- 처형 장면의 카메라: 머리 둘레를 돌며 다가간다
local function orbit(r, t)
    local u = r.u
    local a, d = (r.yaw or 0) + 0.55 + t * 0.3, 32 - math.min(8, t * 3)
    look(r, r.head + V(math.sin(a) * d, 4 + math.sin(t * 1.4) * 2, math.cos(a) * d) * u, r.head - V(0, 2 * u, 0), 64)
end

-- ③ 연타: 누를 때마다 뿔 사이의 빛이 커진다
function STEP.qte(r, t, dt)
    local u = r.u
    if not r.began then
        r.began = true
        r.n, r.power = 0, 0
        blink(0.4, 0.2)
        Sfx.play("levelUp", 1, 0.8)
        Cinematic.play({ title = "", line = "마지막 일격 — 게이지를 채워 오버로드를 내려찍으세요", color = GOLD, hold = true })
        mash.Text = UserInputService.KeyboardEnabled and "스페이스 연타!" or "화면을 연타!"
        count.Text = "0 / " .. FC.NEED
        fill.Size = UDim2.fromScale(0, 1)
        qte.Visible = true
        r.orbAt = r.head + V(0, 7 * u, 0)
        r.orb = Kit.ball(r.orbAt, 0.6 * u, GOLD, 0.1)
        r.orbLight = Kit.light(r.orb, GOLD, 2, 50)
        r.orbRing = Kit.circle(r.orbAt, { { 0.5 * u, GOLD, 0.3 } }, 12)
    end
    pose(r, nil, 0.12 + math.sin(t * 9) * 0.02, 0.35)
    r.power += (r.n / FC.NEED - r.power) * math.min(1, dt * 12)
    local d = (0.6 + r.power * 4.2 + math.sin(t * 14) * 0.12) * u
    r.orb.Size = V(d, d, d)
    r.orbLight.Brightness = 2 + r.power * 6
    r.orbRing.set(d * 0.8 + 0.6 * u, 0.1, t * 3)
    fill.Size = UDim2.fromScale(math.clamp(r.power, 0, 1), 1)
    mashScale.Scale = 1 + math.max(0, math.sin(t * 16)) * 0.07
    orbit(r, t)
end

local function press()
    local r = run
    if not r or r.step ~= "qte" or not r.began then return end
    local now = os.clock()
    if now - (r.tapAt or 0) < FC.TAP_GAP then return end
    r.tapAt = now
    r.n = math.min(FC.NEED, r.n + 1) -- 다 채운 뒤에도 계속 보낸다: 서버가 한두 번을 못 셌어도 이어서 누르면 끝난다
    count.Text = r.n .. " / " .. FC.NEED
    r.shake = math.min(1, r.shake + 0.3)
    Sfx.play("hit", 1.3, 0.7 + r.n / FC.NEED * 0.8)
    Kit.burst(r.orbAt, r.n % 2 == 0 and GOLD or WHITE, LOW and 5 or 12, 12 * r.u, 0.7 * r.u)
    ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.EnterMode):FireServer({ action = "finalTap" })
end
UserInputService.InputBegan:Connect(function(inp)
    if inp.KeyCode == Enum.KeyCode.Space or inp.KeyCode == Enum.KeyCode.ButtonA
        or inp.UserInputType == Enum.UserInputType.MouseButton1 or inp.UserInputType == Enum.UserInputType.Touch then
        press()
    end
end)

-- ④ 처형: 하늘에서 빛기둥이 꽂히고 연쇄 폭발하며 가라앉는다
local BOOMS = { { 0, 1.25 }, { 0.42, 0.75 }, { 0.95, 0.6 }, { 1.5, 0.6 } }
function STEP.finish(r, t)
    local u = r.u
    if not r.began then
        r.began = true
        r.boom = 1
        qte.Visible = false
        if r.orb then r.orb:Destroy() r.orb = nil end
        if r.orbRing then r.orbRing.host:Destroy() r.orbRing = nil end
        Cinematic.play({ title = "", line = "", hold = true })
        for _, q in ipairs({ { 5, GOLD, 0.35 }, { 2.2, WHITE, 0 } }) do
            local h = 120 * u
            local p = Kit.cylinder(r.pos + V(0, h / 2, 0), q[1] * u, h, q[2], q[3])
            TweenService:Create(p, TweenInfo.new(0.9, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { Transparency = 1, Size = V(h, 0.4, 0.4) }):Play()
            task.delay(1, p.Destroy, p)
        end
        ring(r.pos + V(0, 0.6, 0), 4 * u, 70 * u, 1.4, GOLD, 3 * u)
    end
    while BOOMS[r.boom] and t >= BOOMS[r.boom][1] do
        megaBoom(r, BOOMS[r.boom][2])
        r.boom += 1
    end
    local k = math.clamp(t / 2.4, 0, 1)
    local tilt = math.sin(k * 8) * 0.06 + k * 0.25
    pose(r, CFrame.new(r.pos - V(0, k * k * 14 * u, 0)) * A(0, 0, tilt) * CFrame.new(-r.pos), 0.5, 0.62)
    orbit(r, r.orbitT + t)
end

-- ── 바깥에서 부르는 함수 ─────────────────────────────────────────────────────
local function frame(dt)
    local r = run
    if not r then return end
    local ch = player.Character
    local hum = ch and ch:FindFirstChildOfClass("Humanoid")
    if not hum or hum.Health <= 0 then return FX.clear() end
    r.shake = math.max(0, r.shake - dt * 1.6)
    hideBody()
    local ok, err = pcall(STEP[r.step], r, math.max(0, Workspace:GetServerTimeNow() - r.at), dt)
    if not ok then
        warn("[FinalCineFX] " .. tostring(r.step) .. ": " .. tostring(err))
        FX.clear()
    end
end

function FX.clear()
    clearCracks()
    Climb.stop()
    local r = run
    if r then
        pcall(pose, r)
        release(r)
    end
end

function FX.play(ev, shakeSetting)
    shakeK = tonumber(shakeSetting) or 1
    if ev.step == "stop" then return FX.clear() end
    local r = run
    if ev.step == "win" then
        clearCracks()
        if r then
            megaBoom(r, 1.6)
            release(r)
        end
        Cinematic.play({ kick = "4부 완결", title = "오버로드 격퇴!", line = "", color = GOLD, duration = 3.4 })
        Sfx.play("result")
        return
    end
    if ev.step == "climb" then -- 착지했다: 카메라와 조작을 돌려주고 발판을 세운다
        if r then
            pcall(pose, r)
            release(r)
        end
        Climb.start(ev)
        Cinematic.play({ kick = "발판 등반", title = "머리까지 올라가라", line = "하늘 — 코어가 무적이에요! 앞의 발판을 타고 올라가 머리를 노리세요!", color = GOLD, duration = 3 })
        return
    elseif ev.step == "armed" then
        Climb.armed()
        Cinematic.play({ title = "머리로 점프!", line = "정상 끝에서 보스 머리를 향해 뛰어내리세요", color = GOLD, duration = 2.2 })
        return
    end
    if not STEP[ev.step] then return end
    Climb.stop()
    if ev.pos then -- 새 연출 (intro · roar · qte). finish 는 앞 장면의 보스와 카메라를 이어받는다
        if r then release(r) end
        r = { pos = ev.pos, height = ev.height, u = ev.height / 18.3, head = ev.pos + V(0, ev.height, 0), from = ev.from, to = ev.to, yaw = ev.yaw, shake = 0 }
        run = r
        setHud(false)
        RunService:BindToRenderStep("SF_FinalCine", Enum.RenderPriority.Camera.Value + 3, frame)
    end
    if not r then return end
    if ev.step == "finish" then r.orbitT = Workspace:GetServerTimeNow() - r.at end
    r.step, r.at, r.began = ev.step, ev.at, false
end

return FX
