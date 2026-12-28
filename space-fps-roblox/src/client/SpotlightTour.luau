--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — SpotlightTour (ModuleScript, Client)
--  화면 버튼을 하나씩 비춰 설명한다: 그 버튼만 밝게 두고 나머지는 조금 어둡게, 옆에 설명 카드
--    SpotlightTour.start({ { find = 버튼 이름, title, text }, ... }, onDone) → { stop }
--    다음 = 화면 아무 곳이나 누르기 · [다음] · Enter / 그만 보기 = [건너뛰기] · K
-- ============================================================================
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))

local SpotlightTour = {}
local CYAN = Color3.fromRGB(56, 232, 255)
local DIM, PAD = 0.5, 8

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end

local function onScreen(o)
    local p = o
    while p and p:IsA("GuiObject") do
        if not p.Visible then return false end
        p = p.Parent
    end
    return p ~= nil and p:IsA("ScreenGui") and p.Enabled and o.AbsoluteSize.X > 4
end

function SpotlightTour.start(items, onDone)
    local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui")
    local list = {}
    for _, item in ipairs(items) do
        local target = nil
        for _, g in ipairs(playerGui:GetChildren()) do
            target = target or g:FindFirstChild(item.find, true)
        end
        if target and target:IsA("GuiObject") and onScreen(target) then
            list[#list + 1] = { target = target, title = item.title, text = item.text }
        end
    end
    local api, conns, over = {}, {}, false
    local gui = make("ScreenGui", { Name = "SpaceFPS_Tour", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 58 }, playerGui)
    function api.stop()
        if over then return end
        over = true
        for _, c in ipairs(conns) do c:Disconnect() end
        gui:Destroy()
    end
    local function finish()
        if over then return end
        api.stop()
        onDone()
    end
    if #list == 0 then
        task.defer(finish)
        return api
    end

    -- 누름을 받는 투명한 판 (안내 중에는 뒤쪽 버튼이 눌리지 않는다)
    local block = make("TextButton", { Name = "Block", Text = "", AutoButtonColor = false, Modal = true, BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 1 }, gui)
    local dark = {}
    for i = 1, 4 do dark[i] = make("Frame", { Name = "Dark", BackgroundColor3 = Color3.fromRGB(2, 5, 12), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 2 }, gui) end
    local ring = make("Frame", { Name = "Ring", BackgroundTransparency = 1, ZIndex = 3 }, gui)
    make("UICorner", { CornerRadius = UDim.new(0, 22) }, ring)
    local edge = make("UIStroke", { Color = CYAN, Thickness = 3 }, ring)
    TweenService:Create(edge, TweenInfo.new(0.6, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Thickness = 6, Transparency = 0.45 }):Play()

    local W, H = 380, 172
    local card = make("Frame", { Name = "Card", AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(W, H), BackgroundColor3 = Color3.fromRGB(10, 20, 34), BorderSizePixel = 0, ZIndex = 4 }, gui)
    make("UICorner", { CornerRadius = UDim.new(0, 18) }, card)
    make("UIStroke", { Color = CYAN, Thickness = 1.8, Transparency = 0.2 }, card)
    local scale = make("UIScale", {}, card)
    local function label(name, y, h, size, font, color)
        return make("TextLabel", { Name = name, BackgroundTransparency = 1, Position = UDim2.fromOffset(20, y), Size = UDim2.new(1, -40, 0, h), Font = font, TextSize = size, TextColor3 = color,
            TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, TextWrapped = true, ZIndex = 5 }, card)
    end
    local page = label("Page", 14, 16, 13, Enum.Font.GothamBold, CYAN)
    local title = label("Title", 32, 28, 23, Enum.Font.GothamBlack, Color3.new(1, 1, 1))
    local text = label("Text", 64, 46, 16, Enum.Font.GothamMedium, Color3.fromRGB(200, 218, 236))
    local function button(name, x, w, color, textColor)
        local b = make("TextButton", { Name = name, AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, x, 1, -14), Size = UDim2.fromOffset(w, 38), BackgroundColor3 = color, BorderSizePixel = 0,
            Font = Enum.Font.GothamBlack, TextSize = 16, TextColor3 = textColor, ZIndex = 5 }, card)
        make("UICorner", { CornerRadius = UDim.new(0, 12) }, b)
        ButtonStyle.action(b, Color3.fromRGB(200, 240, 255), 12)
        return b
    end
    local nextBtn = button("Next", -16, 130, CYAN, Color3.fromRGB(6, 26, 38))
    local skipBtn = button("Skip", -156, 110, Color3.fromRGB(44, 56, 76), Color3.fromRGB(214, 226, 240))
    skipBtn.Text = "건너뛰기"

    local index, rect, shade = 0, nil, 1
    local function go()
        if over then return end
        index += 1
        local item = list[index]
        if not item then return finish() end
        Sfx.play("click", 0.8, 1.2)
        page.Text = string.format("메인 화면 버튼 %d / %d", index, #list)
        title.Text, text.Text = item.title, item.text
        nextBtn.Text = index == #list and "시작하기" or "다음  ▶"
    end
    local function frame(dt)
        local item = list[index]
        if not item then return end
        if not item.target.Parent or not onScreen(item.target) then return end -- 다른 창이 잠깐 덮은 동안에는 자리를 지킨다
        local vp = gui.AbsoluteSize
        local at = item.target.AbsolutePosition - gui.AbsolutePosition
        local want = { at.X - PAD, at.Y - PAD, at.X + item.target.AbsoluteSize.X + PAD, at.Y + item.target.AbsoluteSize.Y + PAD }
        local k = 1 - math.exp(-dt * 14)
        rect = rect or want
        for i = 1, 4 do rect[i] += (want[i] - rect[i]) * k end
        local x0, y0, x1, y1 = math.round(rect[1]), math.round(rect[2]), math.round(rect[3]), math.round(rect[4]) -- 정수로 맞춰야 판 사이에 선이 안 보인다
        local function put(f, ax, ay, bx, by)
            f.Position, f.Size = UDim2.fromOffset(ax, ay), UDim2.fromOffset(math.max(0, bx - ax), math.max(0, by - ay))
        end
        put(dark[1], 0, 0, vp.X, y0)
        put(dark[2], 0, y1, vp.X, vp.Y)
        put(dark[3], 0, y0, x0, y1)
        put(dark[4], x1, y0, vp.X, y1)
        put(ring, x0, y0, x1, y1)
        shade += (DIM - shade) * math.min(1, dt * 7)
        for _, f in ipairs(dark) do f.BackgroundTransparency = shade end
        -- 설명 카드: 버튼 위쪽(자리가 없으면 아래쪽), 화면 밖으로 나가지 않게
        local s = math.clamp(math.min(vp.X / 620, vp.Y / 460), 0.72, 1.25)
        scale.Scale = s
        local w, h = W * s / 2, H * s / 2
        local cy = y0 - h - 18
        if cy - h < 8 then cy = y1 + h + 18 end
        card.Position = UDim2.fromOffset(math.clamp((x0 + x1) / 2, w + 10, math.max(w + 10, vp.X - w - 10)), math.clamp(cy, h + 8, math.max(h + 8, vp.Y - h - 8)))
    end
    conns[1] = RunService.RenderStepped:Connect(frame)
    conns[2] = block.Activated:Connect(go)
    conns[3] = nextBtn.Activated:Connect(go)
    conns[4] = skipBtn.Activated:Connect(finish)
    conns[5] = UserInputService.InputBegan:Connect(function(inp, typed)
        if typed then return end
        if inp.KeyCode == Enum.KeyCode.Return then go() elseif inp.KeyCode == Enum.KeyCode.K then finish() end
    end)
    go()
    return api
end

return SpotlightTour