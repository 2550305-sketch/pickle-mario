--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — EndingScene (ModuleScript, Client)
--  스토리 모드를 끝냈을 때의 장면 (원본에 없는 새 장면 → 끝은 원본의 에필로그 책)
--    ① 하얀 공간에 내 캐릭터가 떠다닌다 + 희망적인 음악
--    ② 앞서 끝낸 사람들의 응원 메시지가 떠오른다 (아직 없으면 건너뛴다)
--    ③ 다음 사람에게 전할 메시지를 적는다   ④ 엔딩 책
--    Scene.handle(ev) — 서버(EndingService)가 보낸 begin · messages · result
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local CFG = require(Shared:WaitForChild("GameConfig")).ENDING
local Remotes = require(Shared:WaitForChild("Remotes"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local StoryScreen = require(script.Parent:WaitForChild("StoryScreen"))

local player = Players.LocalPlayer
local V, A, rad, sin = Vector3.new, CFrame.Angles, math.rad, math.sin
local WHITE = Color3.new(1, 1, 1)
local INK, SOFT = Color3.fromRGB(58, 68, 92), Color3.fromRGB(128, 140, 166)
local GOLD, SKY, ROSE, MINT = Color3.fromRGB(255, 196, 92), Color3.fromRGB(126, 200, 255), Color3.fromRGB(255, 168, 190), Color3.fromRGB(140, 226, 196)
local TINT = { GOLD, SKY, ROSE, MINT }
local LOW = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled

local Scene = {}
local run = nil

local LINES = {
    "긴 싸움이 끝났습니다.",
    "네 개의 이야기, 스물다섯 개의 별을 지나",
    "당신은 마침내 여기까지 왔습니다.",
}

-- ── 그리기 도우미 ───────────────────────────────────────────────────────────
local function make(class, props, parent)
    local i = Instance.new(class)
    for k, v in pairs(props) do i[k] = v end
    i.Parent = parent
    return i
end
local function corner(inst, px) make("UICorner", { CornerRadius = px and UDim.new(0, px) or UDim.new(1, 0) }, inst) end
local function tween(inst, sec, props, style, dir)
    local t = TweenService:Create(inst, TweenInfo.new(sec, style or Enum.EasingStyle.Sine, dir or Enum.EasingDirection.Out), props)
    t:Play()
    return t
end
local function rand(a, b) return a + math.random() * (b - a) end

-- ── 떠다니는 내 캐릭터 ──────────────────────────────────────────────────────
--  지금 모습(의상 포함)을 복사해 그림 틀 안에 띄운다. 관절을 직접 계산해 무중력 자세를 만든다.
local BONES = { -- 부위 → 자세 이름
    LowerTorso = "root", UpperTorso = "waist", Head = "neck",
    LeftUpperArm = "armL", RightUpperArm = "armR", LeftLowerArm = "elbowL", RightLowerArm = "elbowR",
    LeftUpperLeg = "hipL", RightUpperLeg = "hipR", LeftLowerLeg = "kneeL", RightLowerLeg = "kneeR", LeftFoot = "foot", RightFoot = "foot",
}
local function pose(t)
    local a, b, c = sin(t * 0.7), sin(t * 0.9 + 1), sin(t * 0.55 + 2)
    return {
        root = A(rad(-6 + a * 3), 0, 0), waist = A(rad(5 + b * 3), rad(c * 4), 0), neck = A(rad(9 + c * 5), rad(a * 7), rad(b * 3)),
        armL = A(rad(16 + a * 9), 0, rad(-46 - b * 9)), armR = A(rad(8 - b * 9), 0, rad(50 + a * 9)),
        elbowL = A(rad(26 + c * 8), 0, 0), elbowR = A(rad(20 - c * 8), 0, 0),
        hipL = A(rad(24 + b * 8), 0, rad(-5)), hipR = A(rad(-10 - a * 8), 0, rad(6)),
        kneeL = A(rad(-44 + a * 9), 0, 0), kneeR = A(rad(-28 - b * 9), 0, 0), foot = A(rad(-24), 0, 0),
    }
end

local function floatingBody(parent)
    local vp = make("ViewportFrame", {
        Name = "Me", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 4, ImageTransparency = 1,
        Ambient = Color3.fromRGB(188, 194, 210), LightColor = Color3.fromRGB(255, 246, 232), LightDirection = V(0.5, -0.8, 0.7),
    }, parent)
    local cam = make("Camera", { FieldOfView = 34 }, vp)
    vp.CurrentCamera = cam
    local world = make("WorldModel", {}, vp)

    local rig = nil
    local character = player.Character
    if character then
        local before = character.Archivable
        character.Archivable = true
        local ok, copy = pcall(function() return character:Clone() end)
        character.Archivable = before
        if ok and copy then rig = copy end
    end
    local nodes, cfs, root = {}, {}, nil
    if rig then
        for _, c in ipairs(rig:GetChildren()) do -- 총 · 이름표 같은 것은 뺀다
            if (c:IsA("Model") or c:IsA("Folder")) and c.Name ~= "SFOutfit" or c:IsA("Tool") then c:Destroy() end
        end
        for _, d in ipairs(rig:GetDescendants()) do
            if d:IsA("LuaSourceContainer") or d:IsA("BillboardGui") or d:IsA("Sound") or d:IsA("ParticleEmitter") or d:IsA("ForceField") then d:Destroy() end
        end
        root = rig:FindFirstChild("HumanoidRootPart")
    end
    if root then
        local links, parts = {}, {}
        for _, d in ipairs(rig:GetDescendants()) do
            if d:IsA("BasePart") then
                parts[#parts + 1] = d
                d.Anchored, d.LocalTransparencyModifier = true, 0
            elseif d:IsA("JointInstance") and d.Part0 and d.Part1 then
                links[#links + 1] = { j = d, a = d.Part0, b = d.Part1, ca = d.C0, cb = d.C1, flex = d:IsA("Motor6D") }
            elseif d:IsA("WeldConstraint") and d.Part0 and d.Part1 then
                links[#links + 1] = { j = d, a = d.Part0, b = d.Part1 }
            elseif (d:IsA("AnimationConstraint") or d:IsA("RigidConstraint")) and d.Attachment0 and d.Attachment1 then -- 요즘 캐릭터의 관절
                local a, b = d.Attachment0, d.Attachment1
                -- 위에서 지운 총 · 도구에 이어져 있던 관절은 건너뛴다
                if a:IsDescendantOf(rig) and b:IsDescendantOf(rig) and a.Parent:IsA("BasePart") and b.Parent:IsA("BasePart") then
                    links[#links + 1] = { j = d, a = a.Parent, b = b.Parent, ca = a.CFrame, cb = b.CFrame, flex = d:IsA("AnimationConstraint") }
                end
            end
        end
        local start = root.CFrame
        cfs[root] = CFrame.identity
        local more = true
        while more do -- 몸통에서 바깥으로 이어 붙인 순서를 만든다
            more = false
            for _, j in ipairs(links) do
                local p0, p1, c0, c1 = j.a, j.b, j.ca, j.cb
                if cfs[p1] and not cfs[p0] then p0, p1, c0, c1 = p1, p0, c1, c0 end
                if cfs[p0] and not cfs[p1] then
                    local bone = j.flex and BONES[p1.Name]
                    nodes[#nodes + 1] = bone and { part = p1, from = p0, bone = bone, c0 = c0, c1 = c1:Inverse() } or { part = p1, from = p0, off = p0.CFrame:ToObjectSpace(p1.CFrame) }
                    cfs[p1] = true
                    more = true
                end
            end
        end
        for _, p in ipairs(parts) do -- 이어진 곳이 없는 장식은 몸 중심을 따라간다
            if not cfs[p] then nodes[#nodes + 1] = { part = p, from = root, off = start:ToObjectSpace(p.CFrame) } end
        end
        for _, j in ipairs(links) do j.j:Destroy() end
        local hum = rig:FindFirstChildOfClass("Humanoid")
        if hum then
            hum.RequiresNeck = false
            hum.EvaluateStateMachine = false
            hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
        end
        rig.Parent = world
    end
    -- 둘레를 도는 작은 빛 조각 (앞뒤로 지나가며 깊이를 만든다)
    local bits = {}
    for i = 1, LOW and 10 or 22 do
        local d = rand(0.08, 0.26)
        bits[i] = {
            p = make("Part", { Anchored = true, Size = V(d, d, d), Material = Enum.Material.Neon, Color = TINT[i % 4 + 1]:Lerp(WHITE, 0.25), Shape = i % 3 == 0 and Enum.PartType.Block or Enum.PartType.Ball }, world),
            r = rand(3, 7.5), a = rand(0, 6.3), y = rand(-4, 4), s = rand(0.08, 0.26),
        }
    end

    tween(vp, 2.2, { ImageTransparency = 0 })
    return function(t)
        if root then
            local shape = pose(t)
            cfs[root] = CFrame.new(sin(t * 0.33) * 0.55, sin(t * 0.8) * 0.42, 0) * A(rad(-10 + sin(t * 0.41) * 7), rad(sin(t * 0.27) * 24), rad(sin(t * 0.37 + 1) * 9))
            root.CFrame = cfs[root]
            for _, n in ipairs(nodes) do
                local cf = n.bone and cfs[n.from] * n.c0 * shape[n.bone] * n.c1 or cfs[n.from] * n.off
                cfs[n.part] = cf
                n.part.CFrame = cf
            end
        end
        for i, b in ipairs(bits) do
            local a = b.a + t * b.s
            b.p.CFrame = CFrame.new(math.cos(a) * b.r, b.y + sin(t * 0.5 + i) * 0.7, sin(a) * b.r) * A(t * 0.6 + i, t * 0.4, 0)
        end
        local size = vp.AbsoluteSize
        local dist = size.X < size.Y and 24 or 17.5 -- 세로 화면에서는 뒤로 물러난다
        local a = sin(t * 0.13) * 0.28
        cam.CFrame = CFrame.lookAt(V(sin(a) * dist, 0.9, -math.cos(a) * dist), V(0, 0.15, 0))
    end
end

-- ── 응원 카드 ───────────────────────────────────────────────────────────────
local function card(r, msg, w)
    local c = make("Frame", { Name = "Cheer", AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(w, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 6 }, r.cards)
    corner(c, 16)
    local tint = msg.first and GOLD or TINT[math.random(#TINT)]
    make("UIStroke", { Color = tint, Thickness = 1.5, Transparency = 0.25 }, c)
    make("UIPadding", { PaddingTop = UDim.new(0, 12), PaddingBottom = UDim.new(0, 12), PaddingLeft = UDim.new(0, 16), PaddingRight = UDim.new(0, 16) }, c)
    make("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, c)
    local function line(text, font, size, color, order)
        return make("TextLabel", {
            BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, TextWrapped = true, Text = text, Font = font, TextSize = size,
            TextColor3 = color, TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = order, ZIndex = 7,
        }, c)
    end
    line(tostring(msg.text), Enum.Font.GothamMedium, LOW and 14 or 17, INK, 1)
    line((msg.first and "★ 첫 번째 메시지 · @" or "— @") .. tostring(msg.name), Enum.Font.GothamBold, LOW and 12 or 14, tint:Lerp(INK, 0.55), 2)
    return c
end

local function setFade(inst, k) -- k: 0 = 또렷함 · 1 = 안 보임
    inst.BackgroundTransparency = 0.06 + 0.94 * k
    for _, d in ipairs(inst:GetDescendants()) do
        if d:IsA("TextLabel") then d.TextTransparency = k elseif d:IsA("UIStroke") then d.Transparency = 0.25 + 0.75 * k end
    end
end

local RISE = 20 -- 카드 하나가 떠올라 사라질 때까지 (초)
local function drift(r, t)
    local n = #r.list
    if r.showCards and n > 0 and t >= r.nextCard then
        r.at = r.at % n + 1
        local long = (utf8.len(tostring(r.list[r.at].text)) or 0) / CFG.LEN
        r.nextCard = t + math.max(2.6 + long * 4, RISE / n) -- 긴 글 뒤에는 더 띄워 겹치지 않게
        r.side = -r.side
        local size = r.gui.AbsoluteSize
        local narrow = size.X < 700
        local c = card(r, r.list[r.at], narrow and math.min(230, size.X * 0.56) or math.clamp(size.X * 0.24, 200, 330))
        r.flying[#r.flying + 1] = { c = c, t0 = t - (r.first and 4 or 0), x = 0.5 + r.side * (narrow and 0.2 or rand(0.27, 0.35)), seed = rand(0, 6) }
        r.first = false
    end
    for i = #r.flying, 1, -1 do
        local f = r.flying[i]
        local k = (t - f.t0) / RISE
        if k >= 1 then
            f.c:Destroy()
            table.remove(r.flying, i)
        else
            f.c.Position = UDim2.fromScale(f.x + sin(t * 0.6 + f.seed) * 0.012, 1.08 - k * 1.16)
            f.c.Rotation = sin(t * 0.5 + f.seed) * 2.2
            setFade(f.c, math.max(0, 1 - k * 9, (k - 0.82) / 0.18))
        end
    end
end

-- ── 장면 ────────────────────────────────────────────────────────────────────
local function alive(r) return run == r end
local function rest(r, sec) -- 건너뛰기를 누르면 바로 끝난다
    local to = os.clock() + sec
    while alive(r) and not r.skip and os.clock() < to do task.wait() end
end

local function say(r, text, hold)
    r.say.Text = text
    r.say.TextTransparency = 1
    tween(r.say, 0.9, { TextTransparency = 0 })
    rest(r, 0.9 + hold)
    if alive(r) then tween(r.say, 0.6, { TextTransparency = 1 }) end
    rest(r, 0.65)
end

local function pill(parent, name, text, pos, size, color, textColor)
    local b = make("TextButton", { Name = name, Text = text, Font = Enum.Font.GothamBold, TextSize = 16, TextColor3 = textColor or WHITE, BackgroundColor3 = color, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = pos, Size = size, ZIndex = 12 }, parent)
    corner(b)
    return b
end

local function wait1(r, button) -- 버튼(또는 건너뛰기)을 기다린다
    local hit = false
    local c = button.Activated:Connect(function() hit = true Sfx.play("click") end)
    while alive(r) and not hit and not r.skip do task.wait() end
    c:Disconnect()
end

local function compose(r)
    local first = #r.list == 0
    local panel = make("Frame", {
        Name = "Compose", AnchorPoint = Vector2.new(0.5, LOW and 0 or 0.5), Position = LOW and UDim2.new(0.5, 0, 0, 10) or UDim2.fromScale(0.5, 0.64), Size = UDim2.fromOffset(540, 330),
        BackgroundColor3 = WHITE, BackgroundTransparency = 0.04, BorderSizePixel = 0, ZIndex = 10,
    }, r.gui)
    corner(panel, 22)
    make("UIStroke", { Color = GOLD, Thickness = 2, Transparency = 0.3 }, panel)
    local scale = make("UIScale", { Scale = 0.9 }, panel)
    local vp = r.gui.AbsoluteSize
    tween(scale, 0.5, { Scale = math.clamp(math.min(vp.X / 580, vp.Y / (LOW and 352 or 620)), 0.55, 1.15) }, Enum.EasingStyle.Back)
    local function label(text, y, size, font, color)
        return make("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(24, y), Size = UDim2.new(1, -48, 0, size + 8), Text = text, Font = font, TextSize = size, TextColor3 = color, ZIndex = 11 }, panel)
    end
    label(first and "첫 번째 메시지의 주인공이 되어 주세요" or "이제 당신의 차례입니다", 16, 21, Enum.Font.GothamBlack, INK)
    label("다음에 이곳에 올 사람에게 희망의 메시지를 전해 주세요", 46, 14, Enum.Font.GothamMedium, SOFT)
    local input = make("TextBox", {
        Name = "Input", Position = UDim2.fromOffset(24, 78), Size = UDim2.new(1, -48, 0, 172), BackgroundColor3 = Color3.fromRGB(243, 246, 252), BorderSizePixel = 0, Text = r.mine or "",
        PlaceholderText = "예) 포기하지 않으면 꼭 닿을 거예요!", PlaceholderColor3 = Color3.fromRGB(168, 178, 200), Font = Enum.Font.GothamMedium, TextSize = 16, TextColor3 = INK,
        TextWrapped = true, ClearTextOnFocus = false, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 11,
    }, panel)
    corner(input, 12)
    make("UIPadding", { PaddingTop = UDim.new(0, 10), PaddingLeft = UDim.new(0, 12), PaddingRight = UDim.new(0, 12), PaddingBottom = UDim.new(0, 8) }, input)
    local note = make("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(24, 254), Size = UDim2.new(1, -48, 0, 20), Font = Enum.Font.Gotham, TextSize = 13, TextColor3 = SOFT, TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 11 }, panel)
    local function count()
        local n = utf8.len(input.Text) or 0
        if n > CFG.LEN then
            input.Text = input.Text:sub(1, utf8.offset(input.Text, CFG.LEN + 1) - 1)
            return
        end
        note.Text, note.TextColor3 = n .. " / " .. CFG.LEN, SOFT
    end
    input:GetPropertyChangedSignal("Text"):Connect(count)
    count()
    local send = pill(panel, "Send", "메시지 남기기", UDim2.new(0.5, 74, 1, -30), UDim2.fromOffset(196, 42), Color3.fromRGB(255, 160, 64))
    local pass = pill(panel, "Pass", "남기지 않기", UDim2.new(0.5, -108, 1, -30), UDim2.fromOffset(140, 42), Color3.fromRGB(232, 237, 246), SOFT)

    local done, sent = false, nil
    pass.Activated:Connect(function() Sfx.play("click") done = true end)
    send.Activated:Connect(function()
        if r.waiting then return end
        if input.Text:gsub("%s", "") == "" then
            note.Text, note.TextColor3 = "한 글자 이상 적어 주세요", Color3.fromRGB(226, 84, 96)
            return
        end
        Sfx.play("click")
        r.waiting, r.result = true, nil
        send.Text = "전하는 중…"
        ReplicatedStorage:WaitForChild(Remotes.FOLDER):WaitForChild(Remotes.Ending):FireServer({ action = "cheer", text = input.Text })
        local to = os.clock() + 12
        while alive(r) and not r.result and os.clock() < to do task.wait() end
        r.waiting = false
        if not alive(r) or not panel.Parent then return end
        send.Text = "메시지 남기기"
        if r.result and r.result.ok then
            sent, done = r.result.text, true
        else
            note.Text = r.result and tostring(r.result.text) or "응답이 없습니다. 다시 눌러 주세요"
            note.TextColor3 = Color3.fromRGB(226, 84, 96)
        end
    end)
    while alive(r) and not done and not r.skip do task.wait() end
    if not alive(r) then return end
    input:ReleaseFocus()
    panel:Destroy()
    if not sent then return end
    -- 내 메시지가 빛이 되어 하늘로 떠오른다
    Sfx.play("levelUp", 0.8, 0.9)
    local c = card(r, { text = sent, name = player.Name }, 320)
    c.ZIndex = 12
    for _, l in ipairs(c:GetChildren()) do
        if l:IsA("TextLabel") then l.ZIndex = 13 end
    end
    c.Position = UDim2.fromScale(0.5, 0.72)
    setFade(c, 0)
    local k = make("NumberValue", {}, c)
    k.Changed:Connect(function(x)
        c.Position = UDim2.fromScale(0.5 + sin(x * 5) * 0.015, 0.72 - x * 0.8)
        setFade(c, math.max(0, (x - 0.6) / 0.4))
    end)
    tween(k, 4.4, { Value = 1 }, Enum.EasingStyle.Sine, Enum.EasingDirection.In)
    say(r, "당신의 메시지가 다음 사람을 기다립니다.", 2.2)
end

local function finish(r)
    if not alive(r) then return end
    run = nil
    r.conn:Disconnect()
    for _, c in ipairs(r.gui:GetChildren()) do -- 하얀 빛만 남겨 책 위로 천천히 걷힌다
        if c ~= r.veil then c:Destroy() end
    end
    tween(r.veil, 1.1, { BackgroundTransparency = 1 })
    task.delay(1.2, r.gui.Destroy, r.gui)
end

local function begin()
    if run then return end
    local gui = make("ScreenGui", { Name = "SpaceFPS_Ending", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 80, ZIndexBehavior = Enum.ZIndexBehavior.Global }, player:WaitForChild("PlayerGui"))
    local r = { gui = gui, list = {}, flying = {}, at = 0, side = 1, nextCard = 0, first = true }
    run = r
    Sfx.hold("ending")

    -- 하얀 공간: 아주 옅은 하늘빛 · 살굿빛이 번진다
    local back = make("Frame", { Name = "White", Size = UDim2.fromScale(1, 1), BackgroundColor3 = WHITE, BackgroundTransparency = 1, BorderSizePixel = 0, Active = true, ZIndex = 1 }, gui)
    make("UIGradient", { Rotation = 80, Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.fromRGB(240, 248, 255)), ColorSequenceKeypoint.new(0.5, WHITE), ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 246, 236)) }) }, back)
    make("TextButton", { Name = "MouseFree", Text = "", BackgroundTransparency = 1, Size = UDim2.fromOffset(1, 1), Modal = true }, gui)
    tween(back, 1.6, { BackgroundTransparency = 0 })
    local rays = {}
    for i = 1, 6 do -- 뒤에서 퍼지는 빛줄기
        local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.46), Size = UDim2.new(0, 60 + i * 26, 2.4, 0), BackgroundColor3 = i % 2 == 0 and Color3.fromRGB(255, 226, 170) or Color3.fromRGB(196, 228, 255), BorderSizePixel = 0, ZIndex = 2, Transparency = 1 }, gui)
        make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.5, 0.35), NumberSequenceKeypoint.new(1, 1) }) }, f)
        tween(f, 3, { BackgroundTransparency = 0.72 })
        rays[i] = f
    end
    for i = 1, 7 do -- 캐릭터 뒤의 후광 (옅은 원을 겹쳐 부드럽게)
        local h = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.47), Size = UDim2.fromScale(0.16 + i * 0.11, 0.16 + i * 0.11), BackgroundColor3 = i < 4 and WHITE or Color3.fromRGB(255, 240, 210), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 3 }, gui)
        make("UIAspectRatioConstraint", { AspectRatio = 1 }, h)
        corner(h)
        tween(h, 3, { BackgroundTransparency = 0.8 })
    end
    local motes = {}
    for i = 1, LOW and 22 or 56 do -- 위로 천천히 오르는 빛 알갱이
        local d = math.random(3, 11)
        local m = make("Frame", { Size = UDim2.fromOffset(d, d), BackgroundColor3 = TINT[i % 4 + 1], BorderSizePixel = 0, ZIndex = i % 3 == 0 and 5 or 3, BackgroundTransparency = 1 }, gui)
        corner(m)
        motes[i] = { f = m, x = math.random(), y = math.random(), v = rand(0.012, 0.04), s = rand(0, 6) }
    end
    local move = floatingBody(gui)
    r.cards = make("Frame", { Name = "Cards", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 6 }, gui)
    r.say = make("TextLabel", { Name = "Say", BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.86), Size = UDim2.fromScale(0.9, 0.1), Font = Enum.Font.GothamMedium, TextScaled = true, TextColor3 = INK, TextTransparency = 1, Text = "", ZIndex = 9 }, gui)
    make("UITextSizeConstraint", { MaxTextSize = 28 }, r.say)
    local skip = pill(gui, "Skip", "건너뛰기", UDim2.new(1, -76, 0, 64), UDim2.fromOffset(112, 36), Color3.fromRGB(236, 241, 249), SOFT)
    skip.Activated:Connect(function() Sfx.play("click") r.skip = true end)
    r.veil = make("Frame", { Name = "Veil", Size = UDim2.fromScale(1, 1), BackgroundColor3 = WHITE, BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 40 }, gui)

    local t0 = os.clock()
    r.conn = RunService.RenderStepped:Connect(function()
        local t = os.clock() - t0
        move(t)
        for i, f in ipairs(rays) do f.Rotation = i * 30 + t * (i % 2 == 0 and 1.6 or -1.1) end
        for _, m in ipairs(motes) do
            local y = (m.y - t * m.v) % 1.1 - 0.05
            m.f.Position = UDim2.fromScale(m.x + sin(t * 0.5 + m.s) * 0.02, y)
            m.f.BackgroundTransparency = math.max(0.35 + sin(t * 1.3 + m.s) * 0.25, 1 - t / 3)
        end
        drift(r, t)
    end)

    task.spawn(function()
        local ok, err = pcall(function()
            rest(r, 2)
            for _, s in ipairs(LINES) do
                if r.skip then break end
                say(r, s, 1.5)
            end
            local to = os.clock() + 8
            while alive(r) and not r.loaded and not r.skip and os.clock() < to do task.wait() end
            if not r.skip and #r.list > 0 then
                r.nextCard, r.showCards = 0, true
                say(r, "먼저 이곳에 닿은 사람들이 당신에게 남긴 응원입니다.", 2.6)
                if alive(r) and not r.skip then
                    local go = pill(gui, "Go", "나도 메시지 남기기 →", UDim2.fromScale(0.5, 0.9), UDim2.fromOffset(236, 46), Color3.fromRGB(255, 160, 64))
                    wait1(r, go)
                    if alive(r) then go:Destroy() end
                end
            end
            if alive(r) and not r.skip then compose(r) end
        end)
        if not ok then warn("[EndingScene] " .. tostring(err)) end
        if not alive(r) then return end
        tween(r.veil, 0.9, { BackgroundTransparency = 0 })
        task.wait(0.95)
        StoryScreen.openEpilogue(function() Sfx.hold(nil) end)
        task.wait(0.1)
        finish(r)
    end)
end

function Scene.handle(ev)
    if type(ev) ~= "table" then return end
    if ev.kind == "begin" then
        begin()
    elseif run and ev.kind == "messages" then
        run.list, run.mine, run.loaded = type(ev.list) == "table" and ev.list or {}, ev.mine, true
    elseif run and ev.kind == "result" then
        run.result = ev
    end
end

return Scene