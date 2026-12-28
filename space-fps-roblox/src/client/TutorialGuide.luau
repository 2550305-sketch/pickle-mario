--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — TutorialGuide (ModuleScript, Client)
--  첫 접속 튜토리얼 (원본 tutAskShow · TUT_STEPS · tutGameTick)
--    ① 할지 말지 먼저 묻는다 → ② 훈련장으로 이동 → ③ 이동·시선·점프·슬라이드·사격·재장전을 직접 해 본다
--    → ④ 쉬운 웨이브(적 3마리)가 저절로 시작 → ⑤ 다 잡으면 서버가 로비로 보내고 코인을 준다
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

local player = Players.LocalPlayer
local ATTRS, CFG = GameConfig.ATTRS, GameConfig.TUTORIAL
local S = GameConfig.STUD_PER_METER
local CYAN, GREEN = Color3.fromRGB(56, 232, 255), Color3.fromRGB(120, 255, 170)

-- 원본 TUT_STEPS (키 이름만 이 게임의 조작에 맞춘다)
local STEPS = {
    { name = "이동", pc = "WASD 키로 3m 이동하세요", touch = "왼쪽 스틱을 밀어 3m 이동하세요" },
    { name = "시선", pc = "마우스를 움직여 시선을 돌리세요", touch = "오른쪽 화면을 드래그해 시선을 돌리세요" },
    { name = "점프", pc = "Space 키로 점프하세요", touch = "점프 버튼을 눌러 뛰어 보세요" },
    { name = "슬라이드", pc = "C 키로 슬라이드하세요", touch = "[슬라이드] 버튼을 눌러 보세요" },
    { name = "사격", pc = "왼쪽 클릭으로 총을 쏘세요", touch = "[발사] 버튼을 눌러 총을 쏘세요" },
    { name = "재장전", pc = "R 키로 재장전하세요", touch = "[재장전] 버튼을 누르세요" },
}
local TOTAL = #STEPS + 1 -- 마지막은 적 3마리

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
        Name = "Step", BackgroundTransparency = 1, Position = UDim2.fromOffset(20, 9), Size = UDim2.fromOffset(300, 18),
        Font = Enum.Font.GothamBold, TextSize = 14, TextColor3 = CYAN, TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 5,
    }, card)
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
    local skip = make("TextButton", {
        Name = "Skip", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 6), Size = UDim2.fromOffset(112, 26),
        BackgroundColor3 = Color3.fromRGB(42, 52, 70), BackgroundTransparency = 0.2, BorderSizePixel = 0,
        Font = Enum.Font.GothamBold, TextSize = 13, TextColor3 = Color3.fromRGB(215, 228, 242),
        Text = touch and "건너뛰기" or "건너뛰기 [K]", ZIndex = 6,
    }, card)
    make("UICorner", { CornerRadius = UDim.new(0, 10) }, skip)
    return { card = card, edge = edge, scale = scale, base = base, step = step, goal = goal, fill = fill, skip = skip }
end

local function cleanup(r)
    if run == r then run = nil end
    for _, c in ipairs(r.conns) do c:Disconnect() end
    if r.ui then r.ui.card:Destroy() end
    if r.ask then r.ask:Destroy() end
end

local function skip(r)
    if r.over then return end
    r.over = true
    Sfx.play("click")
    cleanup(r)
    r.onSkip(r.entered == true)
end

local function showStep(r)
    local st = STEPS[r.step]
    if st then
        r.ui.step.Text = string.format("튜토리얼 %d / %d · %s", r.step, TOTAL, st.name)
        r.ui.goal.Text = r.touch and st.touch or st.pc
    else
        r.ui.step.Text = string.format("튜토리얼 %d / %d · 실전", TOTAL, TOTAL)
        r.ui.goal.Text = "적 " .. CFG.ENEMIES .. "마리를 처치하세요!"
    end
    r.ui.fill.Size = UDim2.fromScale(0, 1)
    r.ui.fill.BackgroundColor3 = CYAN
    r.ui.scale.Scale = r.ui.base * 1.08
    TweenService:Create(r.ui.scale, TweenInfo.new(0.3, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = r.ui.base }):Play()
    r.pos, r.look, r.sum, r.ammo = nil, nil, 0, nil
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
        r.step += 1
        showStep(r)
        if r.step > #STEPS then enterMode({ action = "tutorialWave" }) end
    end)
end

local function step(r)
    local inside = player:GetAttribute(ATTRS.ModeId) == "tutorial"
    if inside then
        r.entered = true
    elseif r.entered then
        cleanup(r) -- 다 끝나 로비로 왔거나 도중에 나갔다
        return
    end
    local character = player.Character
    local root = character and character:FindFirstChild("HumanoidRootPart")
    local hum = character and character:FindFirstChildOfClass("Humanoid")
    local ready = inside and (player:GetAttribute(ATTRS.PrepUntil) or 0) <= 0 and root ~= nil and hum ~= nil and hum.Health > 0
    r.ui.card.Visible = ready
    if not ready or r.waiting then return end

    local k = 0
    if r.step == 1 then
        local pos = root.Position * Vector3.new(1, 0, 1)
        r.pos = r.pos or pos
        k = (pos - r.pos).Magnitude / (CFG.MOVE * S)
    elseif r.step == 2 then
        local look = Workspace.CurrentCamera.CFrame.LookVector
        if r.look then r.sum += math.acos(math.clamp(look:Dot(r.look), -1, 1)) end
        r.look = look
        k = r.sum / CFG.LOOK
    elseif r.step == 3 then
        k = hum.FloorMaterial == Enum.Material.Air and root.AssemblyLinearVelocity.Y > 6 and 1 or 0
    elseif r.step == 4 then
        k = player:GetAttribute(ATTRS.Sliding) == true and 1 or 0
    elseif r.step == 5 then
        local ammo = player:GetAttribute(ATTRS.Ammo) or 0
        r.ammo = math.max(r.ammo or ammo, ammo)
        k = ammo < r.ammo and 1 or 0
    elseif r.step == 6 then
        k = player:GetAttribute(ATTRS.Reloading) == true and 1 or 0
    else
        r.ui.fill.Size = UDim2.fromScale(math.min(1, r.kills / CFG.ENEMIES), 1)
        if r.kills >= CFG.ENEMIES then
            r.ui.goal.Text = "훌륭해요! 로비로 돌아갑니다"
            r.ui.fill.BackgroundColor3, r.ui.edge.Color = GREEN, GREEN
            r.ui.skip.Visible = false
        end
        return
    end
    r.ui.fill.Size = UDim2.fromScale(math.clamp(k, 0, 1), 1)
    if k >= 1 then advance(r) end
end

function TutorialGuide.isOpen() return run ~= nil end

local function begin(r)
    r.ui = buildCard(r.parent, r.touch)
    showStep(r)
    enterMode({ mode = "tutorial" })
    r.conns[#r.conns + 1] = RunService.Heartbeat:Connect(function() step(r) end)
    r.conns[#r.conns + 1] = r.ui.skip.Activated:Connect(function() skip(r) end)
    r.conns[#r.conns + 1] = UserInputService.InputBegan:Connect(function(inp, typed)
        if not typed and inp.KeyCode == Enum.KeyCode.K and r.ui.card.Visible and r.ui.skip.Visible then skip(r) end
    end)
    local state = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.ModeState)
    r.conns[#r.conns + 1] = state.OnClientEvent:Connect(function(st)
        if type(st) == "table" and st.base == "tutorial" then r.kills = st.kills or 0 end
    end)
end

local function new(parent, touch, onSkip)
    if run then cleanup(run) end
    run = { parent = parent, touch = touch, onSkip = onSkip, step = 1, kills = 0, sum = 0, conns = {} }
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
    label("훈련장에서 이동과 사격을 익히고, 쉬운 전투를 한 번 해 봐요.\n(약 1분 · 완료 보너스 +" .. CFG.COMPLETE_COIN .. "₵)", 88, 56, 16, Enum.Font.GothamMedium, Color3.fromRGB(190, 210, 232))
    local function button(name, text, x, w, color, textColor)
        local b = make("TextButton", {
            Name = name, Text = text, Position = UDim2.new(0.5, x, 1, -76), Size = UDim2.fromOffset(w, 50), BackgroundColor3 = color, BorderSizePixel = 0,
            Font = Enum.Font.GothamBlack, TextSize = 18, TextColor3 = textColor, ZIndex = 82,
        }, box)
        make("UICorner", { CornerRadius = UDim.new(0, 14) }, b)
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