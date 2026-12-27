--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — TutorialGuide (ModuleScript, Client)
--  직접 해 보는 튜토리얼: ① 걷고 둘러보기 → ② 슬라이드 → ③ 사격장으로 가기 → ④ 과녁 맞히기
--    · 실제로 한 행동을 보고 저절로 다음 단계로 넘어간다 (읽고 누르는 카드가 아니다).
--    · 한 줄 목표 + 진행 막대 + 바닥 길 안내 화살표 + 목표 표시.
--    · 경기 중이거나 다른 구역에 있으면 숨었다가 돌아오면 이어서 한다.
--    TutorialGuide.start(parent, touch, onDone) — onDone(skipped) 는 완료/건너뛰기 때 한 번
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local PathfindingService = game:GetService("PathfindingService")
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
local TRAIN = GameConfig.ZONES.Training
local DOOR = Vector3.new(TRAIN.spawn.x * S, 0, TRAIN.spawn.z * S)
local ARROWS, GAP = 9, 5 -- 바닥 화살표 개수 · 간격(스터드)

local STEPS = {
    { pc = "WASD로 걸으면서, 마우스 오른쪽 버튼을 누른 채 둘러보세요", touch = "왼쪽 스틱으로 걷고, 화면을 밀어 둘러보세요" },
    { pc = "C 키를 눌러 슬라이드하세요", touch = "[슬라이드] 버튼을 눌러 보세요" },
    { pc = "바닥 화살표를 따라 사격장으로 가세요", touch = "바닥 화살표를 따라 사격장으로 가세요" },
    { pc = "과녁이나 표적 인형을 왼쪽 클릭으로 맞히세요", touch = "과녁이나 표적 인형을 [발사] 버튼으로 맞히세요" },
}

local TutorialGuide = {}
local run = nil

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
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

-- 바닥 화살표(∧ 모양) 와 목표 표시 — 이 화면에만 있는 물건
local function buildWorld()
    local folder = make("Folder", { Name = "SF_TutorialGuide" }, Workspace)
    local arrows = {}
    for i = 1, ARROWS do
        local pair = {}
        for k = 1, 2 do
            pair[k] = make("Part", {
                Name = "Arrow", Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false,
                Material = Enum.Material.Neon, Color = CYAN, Size = Vector3.new(0.4, 0.08, 1.9), Transparency = 1,
            }, folder)
        end
        arrows[i] = pair
    end
    local pin = make("Part", {
        Name = "Pin", Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, Transparency = 1, Size = Vector3.one,
    }, folder)
    local bill = make("BillboardGui", {
        Name = "Marker", Size = UDim2.fromOffset(120, 56), AlwaysOnTop = true, LightInfluence = 0, MaxDistance = 600, Enabled = false, Adornee = pin,
    }, pin)
    local label = make("TextLabel", {
        BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 24), Font = Enum.Font.GothamBlack, TextSize = 15,
        TextColor3 = Color3.new(1, 1, 1), TextStrokeTransparency = 0.4, Text = "",
    }, bill)
    local dot = make("Frame", { -- 마름모
        AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 0, 40), Size = UDim2.fromOffset(13, 13), Rotation = 45,
        BackgroundColor3 = CYAN, BorderSizePixel = 0,
    }, bill)
    make("UIStroke", { Color = Color3.new(1, 1, 1), Thickness = 1.5 }, dot)
    return { folder = folder, arrows = arrows, pin = pin, bill = bill, label = label }
end

local function hideWorld(w)
    for _, pair in ipairs(w.arrows) do
        pair[1].Transparency, pair[2].Transparency = 1, 1
    end
    w.bill.Enabled = false
end

-- 걸어갈 수 있는 길을 찾는다 (실패하면 곧은 길)
local function findPath(r, from, to)
    if r.finding or os.clock() < r.pathAt then return end
    r.finding = true
    r.pathAt = os.clock() + 1
    task.spawn(function()
        local path = PathfindingService:CreatePath({ AgentRadius = 2, AgentHeight = 5, AgentCanJump = false })
        local ok = pcall(function() path:ComputeAsync(from, to) end)
        local pts = {}
        if ok and path.Status == Enum.PathStatus.Success then
            for _, wp in ipairs(path:GetWaypoints()) do pts[#pts + 1] = wp.Position end
        end
        if #pts < 2 then pts = { from, to } end
        r.path = pts
        r.finding = false
    end)
end

local function drawPath(r, root, now)
    local y = root.Position.Y - 2.85
    local pts = r.path
    if not pts then return end
    local flat = Vector3.new(1, 0, 1)
    -- 지금 위치에서 가장 가까운 길 조각부터 그린다
    local here = root.Position * flat
    local start, best = 1, math.huge
    for i, p in ipairs(pts) do
        local d = (p * flat - here).Magnitude
        if d < best then start, best = i, d end
    end
    local line = { here }
    for i = start + 1, #pts do line[#line + 1] = pts[i] * flat end
    if #line < 2 then line[2] = pts[#pts] * flat end
    local flow = (now * 7) % GAP -- 앞으로 흐르는 움직임
    local seg, walked = 1, 0
    for i, pair in ipairs(r.world.arrows) do
        local want = 3 + (i - 1) * GAP + flow
        local at, dir
        while seg < #line do
            local d = line[seg + 1] - line[seg]
            local len = d.Magnitude
            if walked + len >= want and len > 0.01 then
                dir = d / len
                at = line[seg] + dir * (want - walked)
                break
            end
            walked += len
            seg += 1
        end
        if at then
            local cf = CFrame.lookAt(at + Vector3.new(0, y, 0), at + dir + Vector3.new(0, y, 0))
            local tr = math.clamp(0.1 + (i - 1 + flow / GAP) / ARROWS * 0.8, 0, 1)
            for k, side in ipairs({ -1, 1 }) do
                pair[k].CFrame = cf * CFrame.new(0.55 * side, 0, 0) * CFrame.Angles(0, math.rad(42) * side, 0)
                pair[k].Transparency = tr
            end
        else
            pair[1].Transparency, pair[2].Transparency = 1, 1
        end
    end
end

local function mark(r, root, pos, text)
    r.world.pin.Position = pos
    r.world.label.Text = string.format("%s %dm", text, math.floor((pos - root.Position).Magnitude / S + 0.5))
    r.world.bill.Enabled = true
end

local function nearestTarget(root)
    local best, bestD
    for _, tag in ipairs({ GameConfig.TAGS.Target, GameConfig.TAGS.Dummy }) do
        for _, p in ipairs(CollectionService:GetTagged(tag)) do
            if p.Transparency < 0.5 and p:IsDescendantOf(Workspace) then
                local d = (p.Position - root.Position).Magnitude
                if not bestD or d < bestD then best, bestD = p, d end
            end
        end
        if best then return best end -- 과녁을 먼저 알려 준다
    end
    return nil
end

local function showStep(r)
    local st = STEPS[r.step]
    r.ui.step.Text = string.format("튜토리얼 %d / %d", r.step, #STEPS)
    r.goalText = r.touch and st.touch or st.pc
    r.ui.goal.Text = r.goalText
    r.ui.fill.Size = UDim2.fromScale(0, 1)
    r.ui.fill.BackgroundColor3 = CYAN
    r.ui.scale.Scale = r.ui.base * 1.08
    TweenService:Create(r.ui.scale, TweenInfo.new(0.3, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = r.ui.base }):Play()
end

local function cleanup(r)
    if run == r then run = nil end
    for _, c in ipairs(r.conns) do c:Disconnect() end
    r.world.folder:Destroy()
    r.ui.card:Destroy()
end

local function finish(r, skipped)
    if r.over then return end
    r.over = true
    hideWorld(r.world)
    r.onDone(skipped)
    if skipped then
        cleanup(r)
        return
    end
    Sfx.play("levelUp", 0.8, 1.1)
    r.ui.skip.Visible = false
    r.ui.step.Text = "튜토리얼 완료"
    r.ui.goal.Text = "잘했어요! 로비로 돌아가 [▶ PLAY]로 출격하세요"
    r.ui.fill.Size = UDim2.fromScale(1, 1)
    r.ui.fill.BackgroundColor3, r.ui.edge.Color = GREEN, GREEN
    task.delay(5, cleanup, r)
end

local function advance(r)
    if r.over or r.waiting then return end
    r.waiting = true -- 채워진 막대를 잠깐 보여 준 뒤 넘어간다
    r.ui.fill.Size = UDim2.fromScale(1, 1)
    r.ui.fill.BackgroundColor3 = GREEN
    task.delay(0.6, function()
        if r.over then return end
        r.waiting = false
        if r.step >= #STEPS then
            finish(r, false)
            return
        end
        Sfx.play("click", 1.4, 1.4)
        r.step += 1
        showStep(r)
    end)
end

local function step(r, dt)
    if r.over then return end
    local zone = player:GetAttribute(ATTRS.Zone) or "Lobby"
    local character = player.Character
    local root = character and character:FindFirstChild("HumanoidRootPart")
    local hum = character and character:FindFirstChildOfClass("Humanoid")
    local ready = player:GetAttribute(ATTRS.InMode) ~= true and (zone == "Lobby" or zone == "Training") and root ~= nil and hum ~= nil and hum.Health > 0
    -- 상점·게임 선택 창이 열려 있으면 카드를 숨긴다 (창에 가려진 건너뛰기 버튼이 같이 눌리지 않게)
    local ui = r.ui.card.Parent
    local panel, select = ui:FindFirstChild("Panel"), ui.Parent:FindFirstChild("GameSelect")
    r.ui.card.Visible = ready and not (panel and panel.Visible) and not (select and select.Visible)
    if not ready then
        r.lastPos, r.lastLook = nil, nil
        hideWorld(r.world)
        return
    end
    if r.waiting then
        hideWorld(r.world)
        return
    end
    local now = os.clock()

    if r.step == 1 then
        local pos, look = root.Position * Vector3.new(1, 0, 1), Workspace.CurrentCamera.CFrame.LookVector
        if r.lastPos then
            local d = (pos - r.lastPos).Magnitude
            if d < 4 and hum.MoveDirection.Magnitude > 0 then r.walk += d end -- 순간이동은 세지 않는다
            r.turn += math.deg(math.acos(math.clamp(look:Dot(r.lastLook), -1, 1)))
        end
        r.lastPos, r.lastLook = pos, look
        local a, b = math.min(1, r.walk / CFG.WALK), math.min(1, r.turn / CFG.TURN)
        r.ui.fill.Size = UDim2.fromScale((a + b) / 2, 1)
        if a >= 1 and b >= 1 then advance(r) end
    elseif r.step == 2 then
        if player:GetAttribute(ATTRS.Sliding) == true then advance(r) end
    elseif zone ~= "Training" then
        -- ③ 이거나, ④ 도중에 사격장에서 나온 경우: 다시 길을 안내한다
        r.ui.goal.Text = r.touch and STEPS[3].touch or STEPS[3].pc
        local to = Vector3.new(DOOR.X, root.Position.Y, DOOR.Z)
        findPath(r, root.Position, to)
        drawPath(r, root, now)
        mark(r, root, to + Vector3.new(0, 4, 0), "사격장")
        if r.step == 3 then
            local d = (to - root.Position).Magnitude
            r.far = math.max(r.far or d, d)
            r.ui.fill.Size = UDim2.fromScale(math.clamp(1 - d / r.far, 0, 1), 1)
        end
    elseif r.step == 3 then
        advance(r)
    else
        r.ui.goal.Text = r.goalText
        for _, pair in ipairs(r.world.arrows) do pair[1].Transparency, pair[2].Transparency = 1, 1 end
        r.scanT = (r.scanT or 0) - dt
        if r.scanT <= 0 then
            r.scanT = 0.25
            r.target = nearestTarget(root)
        end
        if r.target then
            mark(r, root, r.target.Position + Vector3.new(0, 3.4, 0), "과녁")
        else
            r.world.bill.Enabled = false
        end
    end
end

function TutorialGuide.isOpen() return run ~= nil end

function TutorialGuide.start(parent, touch, onDone)
    if run then cleanup(run) end
    local r = { step = 1, walk = 0, turn = 0, hits = 0, pathAt = 0, touch = touch, onDone = onDone, conns = {} }
    r.ui = buildCard(parent, touch)
    r.world = buildWorld()
    run = r
    showStep(r)
    r.conns[1] = RunService.Heartbeat:Connect(function(dt) step(r, dt) end)
    r.conns[2] = r.ui.skip.Activated:Connect(function() finish(r, true) end)
    r.conns[3] = UserInputService.InputBegan:Connect(function(inp, typed)
        if not typed and inp.KeyCode == Enum.KeyCode.K and r.ui.card.Visible then finish(r, true) end
    end)
    local hit = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.HitConfirm)
    r.conns[4] = hit.OnClientEvent:Connect(function(info)
        if r.over or r.waiting or r.step ~= 4 or type(info) ~= "table" then return end
        if player:GetAttribute(ATTRS.Zone) ~= "Training" or (info.kind ~= "target" and info.kind ~= "dummy") then return end
        r.hits += 1
        r.ui.step.Text = string.format("튜토리얼 4 / %d · 명중 %d / %d", #STEPS, math.min(r.hits, CFG.HITS), CFG.HITS)
        r.ui.fill.Size = UDim2.fromScale(math.min(1, r.hits / CFG.HITS), 1)
        if r.hits >= CFG.HITS then advance(r) end
    end)
end

return TutorialGuide