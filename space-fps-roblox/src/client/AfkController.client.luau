--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — AfkController (LocalScript)
--  10초 동안 입력이 없으면 화면을 보라색으로 덮고 "AFK 모드입니다"를 띄운다.
--  아무 입력이나 하면 바로 돌아온다. 시간·코인은 서버(AfkService)가 계산한다.
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local evAfk = remotes:WaitForChild(Remotes.Afk)
local ATTRS, CFG = GameConfig.ATTRS, GameConfig.AFK
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_AFK"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 200
gui.Enabled = false
gui.Parent = playerGui

local cover = Instance.new("Frame")
cover.Name = "Cover"
cover.Size = UDim2.fromScale(1, 1)
cover.BackgroundColor3 = Color3.fromRGB(92, 34, 168)
cover.BorderSizePixel = 0
cover.Active = true -- 돌아올 때의 첫 클릭이 뒤쪽 버튼을 누르지 않게 막는다
cover.Parent = gui
local gradient = Instance.new("UIGradient")
gradient.Color = ColorSequence.new(Color3.fromRGB(255, 255, 255), Color3.fromRGB(130, 110, 200))
gradient.Rotation = 90
gradient.Parent = cover

local function label(name, y, height, maxSize, font, color)
    local l = Instance.new("TextLabel")
    l.Name = name
    l.BackgroundTransparency = 1
    l.AnchorPoint = Vector2.new(0.5, 0.5)
    l.Position = UDim2.fromScale(0.5, y)
    l.Size = UDim2.fromScale(0.86, height)
    l.Font = font
    l.TextScaled = true
    l.TextColor3 = color
    l.ZIndex = 2
    local limit = Instance.new("UITextSizeConstraint")
    limit.MaxTextSize = maxSize
    limit.Parent = l
    l.Parent = cover
    return l
end
label("Title", 0.4, 0.14, 64, Enum.Font.GothamBlack, Color3.new(1, 1, 1)).Text = "AFK 모드입니다"
label("Reward", 0.53, 0.06, 26, Enum.Font.GothamBold, Color3.fromRGB(255, 220, 130)).Text =
    string.format("누적 %d분/%d코인", CFG.GOAL_SEC / 60, CFG.COIN)
local progress = label("Progress", 0.61, 0.05, 22, Enum.Font.GothamBold, Color3.fromRGB(226, 208, 255))
label("Hint", 0.72, 0.045, 18, Enum.Font.GothamMedium, Color3.fromRGB(214, 196, 246)).Text = "움직이거나 화면을 누르면 게임으로 돌아갑니다"

local function refreshProgress()
    local sec = player:GetAttribute(ATTRS.AfkSeconds) or 0
    progress.Text = string.format("누적 %02d:%02d / %02d:00", sec // 60, sec % 60, CFG.GOAL_SEC // 60)
end
player:GetAttributeChangedSignal(ATTRS.AfkSeconds):Connect(refreshProgress)
refreshProgress()

local on, lastInput = false, os.clock()
local function setAfk(value)
    if on == value then return end
    on = value
    evAfk:FireServer({ on = value })
    if value then
        gui.Enabled = true
        cover.BackgroundTransparency = 1
        TweenService:Create(cover, TweenInfo.new(0.6), { BackgroundTransparency = 0.12 }):Play()
    else
        gui.Enabled = false
    end
end
local function active()
    lastInput = os.clock()
    setAfk(false)
end

UserInputService.InputBegan:Connect(active)
UserInputService.InputChanged:Connect(function(inp)
    local kind = inp.UserInputType
    if kind == Enum.UserInputType.MouseMovement then
        if inp.Delta.Magnitude > 0 then active() end
    elseif kind == Enum.UserInputType.MouseWheel or kind == Enum.UserInputType.Touch then
        active()
    elseif inp.KeyCode == Enum.KeyCode.Thumbstick1 or inp.KeyCode == Enum.KeyCode.Thumbstick2 then
        if inp.Position.Magnitude > 0.2 then active() end -- 스틱 쏠림은 무시
    end
end)

local function busy()
    if player:GetAttribute(ATTRS.InMode) == true or not CFG.ZONES[player:GetAttribute(ATTRS.Zone) or "Lobby"] then return true end
    local character = player.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    if not humanoid or humanoid.Health <= 0 or humanoid.MoveDirection.Magnitude > 0 then return true end
    -- 튜토리얼을 읽는 중에는 덮지 않는다
    local ui = playerGui:FindFirstChild("SpaceFPS_UI")
    local card = ui and ui:FindFirstChild("TutorialCard", true)
    return card ~= nil and card.Visible
end

while true do
    task.wait(0.25)
    if busy() then
        active()
    elseif not on and os.clock() - lastInput >= CFG.IDLE_SEC then
        setAfk(true)
    end
end
