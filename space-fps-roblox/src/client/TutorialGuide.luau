--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — TutorialGuide (ModuleScript, Client)
--  첫 접속 튜토리얼 (원본 tutAskShow · TUT_STEPS · tutGameTick)
--    ① 할지 말지 먼저 묻는다 → ② 훈련장으로 이동 → ③ STEPS 표의 조작을 하나씩 직접 해 본다
--    → ④ 쉬운 웨이브(적 3마리)가 저절로 시작 → ⑤ 다 잡으면 서버가 로비로 보내고 코인을 준다 → ⑥ 대기실에서 우주 유영 → ⑦ 메인 화면 버튼 안내
--    진행 카드: [이 단계 건너뛰기](K) 는 지금 단계만, [전체 건너뛰기] 는 튜토리얼을 끝낸다. 어느 쪽이든 보너스는 서버가 한 번만 준다
--    TutorialGuide.ask(parent, touch, onSkip)   — 처음 접속: 묻는 창
--    TutorialGuide.start(parent, touch, onSkip) — 묻지 않고 바로 (설정의 다시 보기)
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local RemotesDef = require(Shared:WaitForChild("Remotes"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))
local SpotlightTour = require(script.Parent:WaitForChild("SpotlightTour"))

local player = Players.LocalPlayer
local ATTRS, CFG = GameConfig.ATTRS, GameConfig.TUTORIAL
local S = GameConfig.STUD_PER_METER
local CYAN, GREEN = Color3.fromRGB(56, 232, 255), Color3.fromRGB(120, 255, 170)

-- 단계 표 (원본 TUT_STEPS + 이 게임에 새로 생긴 조작). 새 키가 생기면 여기에 한 줄 넣는다.
--   pc / touch 중 하나가 없으면 그 기기에서는 건너뛴다 · float = 전투를 마치고 대기실에서 배운다 (우주 유영을 끈 사람은 건너뛴다)
local function attr(name) return player:GetAttribute(name) end
local function swimming(c, r, sign) -- 떠 있는 장치가 켜진 채 위(1) · 아래(-1)로 움직인 시간
    if c.root:FindFirstChild("FloatSwim") and c.root.AssemblyLinearVelocity.Y * sign > 4 then r.sum += c.dt end
    return r.sum
end
local function count(now, r) -- 꺼짐 → 켜짐으로 바뀐 횟수
    if now and not r.was then r.sum += 1 end
    r.was = now
    return r.sum
end
local function shots(r, counted) -- 쏜 발수 (재장전으로 늘어난 것은 세지 않는다)
    local ammo = attr(ATTRS.Ammo) or 0
    if counted and r.ammo and ammo < r.ammo then r.sum += r.ammo - ammo end
    r.ammo = ammo
    return r.sum
end
-- check 는 지금까지 한 양을 돌려주고, goal 에 닿으면 넘어간다. unit 이 있으면 "3 / 20발" 처럼 보여 준다
local STEPS = {
    { name = "이동", goal = CFG.MOVE, unit = "m", pc = "WASD 키로 훈련장을 돌아다녀 보세요", touch = "왼쪽 스틱으로 훈련장을 돌아다녀 보세요", check = function(c, r)
        local pos = c.root.Position * Vector3.new(1, 0, 1)
        if r.pos then r.sum += math.min((pos - r.pos).Magnitude / S, 1) end
        r.pos = pos
        return r.sum
    end },
    { name = "시선", goal = CFG.LOOK, pc = "마우스를 움직여 사방을 둘러보세요", touch = "오른쪽 화면을 드래그해 사방을 둘러보세요", check = function(_, r)
        local look = Workspace.CurrentCamera.CFrame.LookVector
        if r.look then r.sum += math.acos(math.clamp(look:Dot(r.look), -1, 1)) end
        r.look = look
        return r.sum
    end },
    { name = "달리기", goal = CFG.SPRINT, pc = "Shift 키를 누른 채 이동해 달려 보세요", check = function(c, r)
        if attr(ATTRS.Sprinting) == true and c.hum.MoveDirection.Magnitude > 0.1 then r.sum += c.dt end
        return r.sum
    end },
    { name = "달리기 고정", goal = 1, pc = "Shift 키를 짧게 톡 누르세요 — 달리기 고정 (다시 톡 = 해제)", touch = "[달리기] 버튼을 누르세요 — 달리기 고정 (다시 누르면 해제)", check = function(_, r)
        local on = attr(ATTRS.SprintLock) == true
        if r.lock == nil then r.lock = on end
        return on ~= r.lock and 1 or 0
    end },
    { name = "점프", goal = CFG.JUMPS, unit = "번", pc = "Space 키로 점프하세요", touch = "점프 버튼을 눌러 뛰어 보세요", check = function(c, r)
        return count(c.hum.FloorMaterial == Enum.Material.Air and (r.was or c.root.AssemblyLinearVelocity.Y > 6), r)
    end },
    { name = "슬라이드", goal = CFG.SLIDES, unit = "번", pc = "C 키로 슬라이드하세요", touch = "[슬라이드] 버튼을 눌러 보세요", check = function(_, r) return count(attr(ATTRS.Sliding) == true, r) end },
    { name = "사격", goal = CFG.SHOTS, unit = "발", pc = "왼쪽 클릭으로 과녁을 쏘세요 (누르고 있으면 연사)", touch = "[발사] 버튼으로 과녁을 쏘세요 (누르고 있으면 연사)", check = function(_, r) return shots(r, true) end },
    { name = "재장전", goal = 1, pc = "R 키로 재장전하세요", touch = "[재장전] 버튼을 누르세요", check = function() return attr(ATTRS.Reloading) == true and 1 or 0 end },
    { name = "조준 사격", goal = CFG.AIM_SHOTS, unit = "발", pc = "오른쪽 클릭으로 조준한 채 과녁을 쏘세요", touch = "[조준] 을 누른 채 [발사] 로 과녁을 쏘세요", check = function(_, r)
        return shots(r, Workspace.CurrentCamera.FieldOfView < 64)
    end },
    { name = "실전", goal = CFG.ENEMIES, unit = "마리", fight = true, pc = "적을 모두 처치하세요!", touch = "적을 모두 처치하세요!", check = function(_, r) return r.kills end },
    { name = "우주 유영 · 위로", goal = 0.8, float = true, pc = "Space 를 길게 누르면 떠오릅니다", touch = "점프 버튼을 길게 누르면 떠오릅니다", check = function(c, r) return swimming(c, r, 1) end },
    { name = "우주 유영 · 보는 쪽으로", goal = CFG.FLY, float = true, pc = "떠 있는 채로 둘러보며 W — 보는 쪽으로 날아갑니다", touch = "떠 있는 채로 둘러보며 왼쪽 스틱을 앞으로 — 보는 쪽으로 날아갑니다", check = function(c, r)
        if c.root:FindFirstChild("FloatSwim") and c.hum.MoveDirection.Magnitude > 0.1 then r.sum += c.dt end
        return r.sum
    end },
    { name = "우주 유영 · 아래로", goal = 0.6, float = true, pc = "떠 있는 동안 Shift 를 누르면 내려옵니다", touch = "떠 있는 동안 [▼] 버튼을 누르면 내려옵니다", check = function(c, r) return swimming(c, r, -1) end },
}

-- 메인 화면 버튼 안내 (SpotlightTour): 이름으로 찾고, 화면에 없는 버튼은 건너뛴다. 버튼이 생기면 여기에 넣는다
local BUTTONS = {
    { find = "Menu_shop", title = "상점", text = "총과 의상을 코인으로 사고, 총을 훈련해 더 강하게 만들어요." },
    { find = "Menu_wardrobe", title = "옷장", text = "가지고 있는 모자 · 상의 · 바지를 골라 입어요." },
    { find = "Menu_missions", title = "미션", text = "매일 출석 보상을 받고, 일일 · 주간 미션을 끝내면 코인을 받아요." },
    { find = "Menu_settings", title = "설정", text = "마우스 감도 · 소리 · 우주 유영 · 달리기 고정을 바꾸고, 튜토리얼을 다시 볼 수 있어요." },
    { find = "WeaponBtn", title = "무기", text = "가지고 있는 총 목록을 열어 바꿔 들어요. (PC 는 B 키)" },
    { find = "Run", title = "달리기", text = "누르면 계속 달리고, 다시 누르면 걸어요." },
    { find = "PlayButton", title = "PLAY", text = "모드를 고르고, 맵과 난이도를 정하면 출발! 이제 준비가 끝났어요." },
}
local TutorialGuide = {}
local run = nil

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end
local function enterMode(opts)
    ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.EnterMode):FireServer(opts)
end
local function buildCard(parent, touch)
    local card = make("Frame", {
        Name = "TutorialGuide", AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, touch and 118 or 14),
        Size = UDim2.fromOffset(560, 88), BackgroundColor3 = Color3.fromRGB(8, 16, 28), BackgroundTransparency = 0.2,
        BorderSizePixel = 0, ZIndex = 4, Visible = false, -- 다른 창(ZIndex 10~)이 열리면 그 아래로 깔린다
    }, parent)
    make("UICorner", { CornerRadius = UDim.new(0, 18) }, card)
    local edge = make("UIStroke", { Color = CYAN, Thickness = 1.6, Transparency = 0.3 }, card)
    local scale = make("UIScale", {}, card)
    local cam = Workspace.CurrentCamera
    local vp = cam.ViewportSize
    local base = (touch and math.min(vp.X, vp.Y) <= 500) and 1.3 or 1
    scale.Scale = base
    local step = make("TextLabel", {
        Name = "Step", BackgroundTransparency = 1, Position = UDim2.fromOffset(20, 9), Size = UDim2.fromOffset(264, 18),
        Font = Enum.Font.GothamBold, TextSize = 14, TextScaled = true, TextColor3 = CYAN, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5,
    }, card)
    make("UITextSizeConstraint", { MaxTextSize = 14, MinTextSize = 8 }, step)
    local goal = make("TextLabel", {
        Name = "Goal", BackgroundTransparency = 1, Position = UDim2.fromOffset(20, 29), Size = UDim2.new(1, -40, 0, 30),
        Font = Enum.Font.GothamBlack, TextSize = 19, TextColor3 = Color3.new(1, 1, 1), TextScaled = true,
        TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5,
    }, card)
    make("UITextSizeConstraint", { MaxTextSize = 19, MinTextSize = 10 }, goal)
    local track = make("Frame", {
        Name = "Track", Position = UDim2.new(0, 20, 1, -18), Size = UDim2.new(1, -40, 0, 7), BorderSizePixel = 0,
        BackgroundColor3 = Color3.fromRGB(40, 58, 80), ZIndex = 5,
    }, card)
    make("UICorner", { CornerRadius = UDim.new(1, 0) }, track)
    local fill = make("Frame", { Name = "Fill", Size = UDim2.fromScale(0, 1), BorderSizePixel = 0, BackgroundColor3 = CYAN, ZIndex = 6 }, track)
    make("UICorner", { CornerRadius = UDim.new(1, 0) }, fill)
    local function skipButton(name, text, x, w, color)
        local b = make("TextButton", {
            Name = name, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, x, 0, 6), Size = UDim2.fromOffset(w, 26),
            BackgroundColor3 = color, BackgroundTransparency = 0.2, BorderSizePixel = 0,
            Font = Enum.Font.GothamBold, TextSize = 13, TextColor3 = Color3.fromRGB(215, 228, 242), Text = text, ZIndex = 6,
        }, card)
        make("UICorner", { CornerRadius = UDim.new(0, 10) }, b)
        ButtonStyle.action(b, Color3.fromRGB(150, 180, 210), 10)
        return b
    end
    local skip = skipButton("Skip", touch and "이 단계 건너뛰기" or "이 단계 건너뛰기 [K]", -122, 148, Color3.fromRGB(30, 84, 112))
    local skipAll = skipButton("SkipAll", "전체 건너뛰기", -12, 104, Color3.fromRGB(42, 52, 70))
    return { card = card, edge = edge, scale = scale, base = base, step = step, goal = goal, fill = fill, skip = skip, skipAll = skipAll }
end

local function cleanup(r)
    if run == r then run = nil end
    for _, c in ipairs(r.conns) do c:Disconnect() end
    if r.ui then r.ui.card:Destroy() end
    if r.ask then r.ask:Destroy() end
    if r.tour then r.tour.stop() end
end

local function skip(r)
    if r.over then return end
    r.over = true
    Sfx.play("click")
    cleanup(r)
    r.onSkip(player:GetAttribute(ATTRS.ModeId) == "tutorial")
end

local function showStep(r)
    local st = r.list[r.step]
    r.ui.step.Text = string.format("튜토리얼 %d / %d · %s", r.step, #r.list, st.name)
    r.ui.goal.Text = r.touch and st.touch or st.pc
    r.ui.fill.Size = UDim2.fromScale(0, 1)
    r.ui.fill.BackgroundColor3 = CYAN
    r.ui.scale.Scale = r.ui.base * 1.08
    TweenService:Create(r.ui.scale, TweenInfo.new(0.3, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = r.ui.base }):Play()
    r.pos, r.look, r.sum, r.ammo, r.lock, r.was, r.shown = nil, nil, 0, nil, nil, nil, nil
end

-- 마지막: 메인 화면 버튼을 하나씩 비춰 설명한다
local function tour(r)
    r.ui.card.Visible = false
    r.tour = SpotlightTour.start(BUTTONS, function() cleanup(r) end)
end

local function advance(r)
    if r.waiting then return end
    r.waiting = true -- 채워진 막대를 잠깐 보여 준 뒤 넘어간다
    r.ui.fill.Size = UDim2.fromScale(1, 1)
    r.ui.fill.BackgroundColor3 = GREEN
    Sfx.play("click", 1.4, 1.4)
    task.delay(0.55, function()
        if r.over or run ~= r then return end
        r.waiting = false
        if r.step == #r.list then return tour(r) end
        r.step += 1
        showStep(r)
        if r.list[r.step].fight then enterMode({ action = "tutorialWave" }) end
    end)
end

-- 지금 단계만 건너뛴다. 실전은 서버가 남은 적을 치우고 로비로 보낸다 (그다음은 다 잡았을 때와 같다)
local function skipStep(r)
    if r.over or r.waiting or r.fightSkipped then return end
    if not r.list[r.step].fight then return advance(r) end
    r.fightSkipped = true
    Sfx.play("click")
    r.ui.skip.Visible, r.ui.skipAll.Visible = false, false
    r.ui.goal.Text = "실전을 건너뛰었어요. 로비로 돌아갑니다"
    enterMode({ action = "tutorialSkipWave" })
end

local function step(r, dt)
    if r.tour then
        if attr(ATTRS.InMode) == true then cleanup(r) end
        return
    end
    local inside = player:GetAttribute(ATTRS.ModeId) == "tutorial"
    local st = r.list[r.step]
    if inside then
        r.entered = true
    elseif r.entered and not st.float then
        -- 다 잡고 로비로 왔으면 대기실 단계로, 도중에 나갔으면 끝낸다
        if not (st.fight and (r.fightSkipped or r.kills >= CFG.ENEMIES)) then return cleanup(r) end
        if r.step == #r.list then return tour(r) end
        r.step += 1
        r.fightSkipped = false
        r.ui.skip.Visible, r.ui.skipAll.Visible = true, true
        r.ui.edge.Color = CYAN
        showStep(r)
        return
    elseif r.entered and attr(ATTRS.InMode) == true then
        return cleanup(r) -- 대기실 단계 도중에 다른 모드를 시작했다
    end
    local character = player.Character
    local root = character and character:FindFirstChild("HumanoidRootPart")
    local hum = character and character:FindFirstChildOfClass("Humanoid")
    local ready = (inside or (st.float and r.entered)) and (player:GetAttribute(ATTRS.PrepUntil) or 0) <= 0 and root ~= nil and hum ~= nil and hum.Health > 0
    r.ui.card.Visible = ready
    if not ready or r.waiting or (r.fightSkipped and st.fight) then return end

    local done = st.check({ root = root, hum = hum, dt = dt }, r)
    local k = done / st.goal
    local n = math.min(math.floor(done), st.goal)
    if st.unit and r.shown ~= n then
        r.shown = n
        r.ui.step.Text = string.format("튜토리얼 %d / %d · %s   %d / %d%s", r.step, #r.list, st.name, n, st.goal, st.unit)
    end
    r.ui.fill.Size = UDim2.fromScale(math.clamp(k, 0, 1), 1)
    if k < 1 then return end
    if st.fight then
        r.ui.goal.Text = "훌륭해요! 로비로 돌아갑니다"
        r.ui.fill.BackgroundColor3, r.ui.edge.Color = GREEN, GREEN
        r.ui.skip.Visible, r.ui.skipAll.Visible = false, false
    else
        advance(r)
    end
end
function TutorialGuide.isOpen() return run ~= nil end

local function begin(r)
    r.ui = buildCard(r.parent, r.touch)
    showStep(r)
    enterMode({ mode = "tutorial" })
    r.conns[#r.conns + 1] = RunService.Heartbeat:Connect(function(dt) step(r, dt) end)
    r.conns[#r.conns + 1] = r.ui.skip.Activated:Connect(function() skipStep(r) end)
    r.conns[#r.conns + 1] = r.ui.skipAll.Activated:Connect(function() skip(r) end)
    r.conns[#r.conns + 1] = UserInputService.InputBegan:Connect(function(inp, typed)
        if not typed and inp.KeyCode == Enum.KeyCode.K and r.ui.card.Visible and r.ui.skip.Visible then skipStep(r) end
    end)
    local state = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.ModeState)
    r.conns[#r.conns + 1] = state.OnClientEvent:Connect(function(st)
        if type(st) == "table" and st.base == "tutorial" then r.kills = st.kills or 0 end
    end)
end

local function new(parent, touch, onSkip)
    if run then cleanup(run) end
    run = { parent = parent, touch = touch, onSkip = onSkip, step = 1, kills = 0, sum = 0, conns = {}, list = {} }
    for _, st in ipairs(STEPS) do
        if (touch and st.touch or not touch and st.pc) and not (st.float and attr(ATTRS.FloatOff) == true) then table.insert(run.list, st) end
    end
    return run
end

function TutorialGuide.start(parent, touch, onSkip)
    begin(new(parent, touch, onSkip))
end

-- 원본 #tutAsk: 할지 말지 먼저 묻는다
function TutorialGuide.ask(parent, touch, onSkip)
    local r = new(parent, touch, onSkip)
    local shade = make("TextButton", { -- Modal: 마우스가 화면 가운데에 묶여 있어도 풀어 준다
        Name = "TutorialAsk", Text = "", AutoButtonColor = false, Modal = true, Size = UDim2.fromScale(3, 3), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5),
        BackgroundColor3 = Color3.fromRGB(3, 7, 14), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 80,
    }, parent)
    r.ask = shade
    TweenService:Create(shade, TweenInfo.new(0.35), { BackgroundTransparency = 0.4 }):Play()
    local box = make("Frame", {
        Name = "Box", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(500, 250),
        BackgroundColor3 = Color3.fromRGB(10, 20, 34), BorderSizePixel = 0, ZIndex = 81,
    }, shade)
    make("UICorner", { CornerRadius = UDim.new(0, 22) }, box)
    make("UIStroke", { Color = CYAN, Thickness = 2, Transparency = 0.2 }, box)
    make("UIGradient", { Rotation = 70, Color = ColorSequence.new(Color3.fromRGB(255, 255, 255), Color3.fromRGB(150, 170, 215)) }, box)
    local vp = Workspace.CurrentCamera.ViewportSize
    local fit = math.clamp(math.min(vp.X / 560, vp.Y / 300), 0.55, 1.15)
    local scale = make("UIScale", { Scale = fit * 0.85 }, box)
    TweenService:Create(scale, TweenInfo.new(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = fit }):Play()
    local function label(text, y, h, size, font, color)
        return make("TextLabel", {
            BackgroundTransparency = 1, Position = UDim2.fromOffset(28, y), Size = UDim2.new(1, -56, 0, h), Text = text, Font = font, TextSize = size,
            TextColor3 = color, TextWrapped = true, ZIndex = 82,
        }, box)
    end
    label("TUTORIAL", 20, 18, 14, Enum.Font.GothamBold, CYAN)
    label("튜토리얼을 진행할까요?", 44, 34, 27, Enum.Font.GothamBlack, Color3.new(1, 1, 1))
    label("훈련장에서 이동 · 달리기 · 사격을 익히고, 쉬운 전투를 한 번 해 봐요.\n(약 3분 · 보너스 +" .. CFG.COMPLETE_COIN .. "₵ · 건너뛰어도 받아요)", 88, 56, 16, Enum.Font.GothamMedium, Color3.fromRGB(190, 210, 232))
    local function button(name, text, x, w, color, textColor)
        local b = make("TextButton", {
            Name = name, Text = text, Position = UDim2.new(0.5, x, 1, -76), Size = UDim2.fromOffset(w, 50), BackgroundColor3 = color, BorderSizePixel = 0,
            Font = Enum.Font.GothamBlack, TextSize = 18, TextColor3 = textColor, ZIndex = 82,
        }, box)
        make("UICorner", { CornerRadius = UDim.new(0, 14) }, b)
        ButtonStyle.action(b, Color3.fromRGB(200, 240, 255), 14)
        return b
    end
    button("Start", "시작하기", -206, 246, CYAN, Color3.fromRGB(6, 26, 38)).Activated:Connect(function()
        if r.over or r.ui then return end
        Sfx.play("click")
        shade:Destroy()
        r.ask = nil
        begin(r)
    end)
    button("Skip", "건너뛰기", 54, 152, Color3.fromRGB(44, 56, 76), Color3.fromRGB(214, 226, 240)).Activated:Connect(function() skip(r) end)
end

return TutorialGuide