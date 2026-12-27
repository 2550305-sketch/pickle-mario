--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Cinematic (ModuleScript, Client)
--  컷신 공통 연출: 위아래 검은 띠가 내려왔다가 끝나면 다시 열린다 + 제목 · 대사
--    Cinematic.play({ kick = "BOSS", title = "포지 워든", line = "…", color = Color3, duration = 2.6, hold = false })
--  화면 입력은 막지 않는다 (전투 중에도 나오므로).
-- ============================================================================
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local Cinematic = {}

local BAR = 0.13 -- 띠 하나의 높이 (화면 비율)

local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_Cinematic"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 60
gui.Enabled = false
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

local function bar(name, anchorY, y)
    local f = Instance.new("Frame")
    f.Name = name
    f.AnchorPoint = Vector2.new(0, anchorY)
    f.Position = UDim2.fromScale(0, y)
    f.Size = UDim2.new(1, 0, BAR, 0)
    f.BackgroundColor3 = Color3.new(0, 0, 0)
    f.BorderSizePixel = 0
    f.Parent = gui
    return f
end
local top = bar("Top", 1, 0)
local bottom = bar("Bottom", 0, 1)

local function label(name, y, height, maxSize, font)
    local l = Instance.new("TextLabel")
    l.Name = name
    l.AnchorPoint = Vector2.new(0.5, 0.5)
    l.Position = UDim2.fromScale(0.5, y)
    l.Size = UDim2.fromScale(0.8, height)
    l.BackgroundTransparency = 1
    l.Font = font
    l.TextColor3 = Color3.new(1, 1, 1)
    l.TextScaled = true
    l.TextTransparency = 1
    l.ZIndex = 3
    local limit = Instance.new("UITextSizeConstraint")
    limit.MaxTextSize = maxSize
    limit.Parent = l
    l.Parent = gui
    return l
end
local kick = label("Kick", 0.215, 0.03, 17, Enum.Font.GothamBold)
local title = label("Title", 0.28, 0.085, 54, Enum.Font.GothamBlack)
local line = label("Line", 1 - BAR / 2, 0.05, 22, Enum.Font.GothamMedium)
for _, l in ipairs({ kick, title }) do
    local st = Instance.new("UIStroke")
    st.Color = Color3.new(0, 0, 0)
    st.Thickness = 2
    st.Transparency = 1
    st.Parent = l
end

local function tween(inst, sec, props, style)
    TweenService:Create(inst, TweenInfo.new(sec, style or Enum.EasingStyle.Quart, Enum.EasingDirection.Out), props):Play()
end

local token = 0

function Cinematic.close()
    token += 1
    local mine = token
    tween(top, 0.45, { Position = UDim2.fromScale(0, 0) })
    tween(bottom, 0.45, { Position = UDim2.fromScale(0, 1) })
    for _, l in ipairs({ kick, title, line }) do
        tween(l, 0.25, { TextTransparency = 1 })
        local st = l:FindFirstChildOfClass("UIStroke")
        if st then tween(st, 0.25, { Transparency = 1 }) end
    end
    task.delay(0.5, function()
        if token == mine then gui.Enabled = false end
    end)
end

function Cinematic.play(opts)
    token += 1
    local mine = token
    local color = typeof(opts.color) == "Color3" and opts.color or Color3.fromRGB(255, 209, 102)
    kick.Text = tostring(opts.kick or "")
    kick.TextColor3 = color
    title.Text = tostring(opts.title or "")
    title.TextColor3 = Color3.new(1, 1, 1):Lerp(color, 0.25)
    line.Text = tostring(opts.line or "")
    gui.Enabled = true
    tween(top, 0.5, { Position = UDim2.fromScale(0, BAR) })
    tween(bottom, 0.5, { Position = UDim2.fromScale(0, 1 - BAR) })
    title.Position = UDim2.fromScale(0.47, 0.28)
    tween(title, 0.7, { Position = UDim2.fromScale(0.5, 0.28) })
    for i, l in ipairs({ kick, title, line }) do
        l.TextTransparency = 1
        task.delay(0.12 * i, function()
            if token ~= mine then return end
            tween(l, 0.3, { TextTransparency = 0 })
            local st = l:FindFirstChildOfClass("UIStroke")
            if st then tween(st, 0.3, { Transparency = 0.35 }) end
        end)
    end
    if opts.hold then return end -- 부른 쪽이 Cinematic.close() 로 닫는다
    task.delay(math.clamp(tonumber(opts.duration) or 2.6, 1.2, 8), function()
        if token == mine then Cinematic.close() end
    end)
end

return Cinematic
