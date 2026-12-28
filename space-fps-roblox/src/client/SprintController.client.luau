--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — SprintController (LocalScript)
--  달리기: Shift 를 누르는 동안 1.35배 (원본 index.html:26249) · 짧게 톡 누르면 달리기 고정 켬/끔
--    터치는 [달리기] 버튼을 누를 때마다 고정 켬/끔. 고정은 설정에 저장되고, 속도는 서버(CombatService)가 정한다.
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local remotes = Remotes.client()
local player = Players.LocalPlayer
local ATTRS = GameConfig.ATTRS
local TAP = 0.25 -- 이보다 짧게 누르면 고정 켬/끔
local GREEN = Color3.fromRGB(120, 255, 190)

local touchMode = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
local gui = Instance.new("ScreenGui")
gui.Name, gui.ResetOnSpawn = "SpaceFPS_Sprint", false
gui.Parent = player:WaitForChild("PlayerGui")

local function toggleLock()
    Sfx.play("click")
    remotes[Remotes.SetSettings]:FireServer({ sprintLock = player:GetAttribute(ATTRS.SprintLock) ~= true })
end

local chip = Instance.new("TextLabel") -- PC: 고정했을 때만 왼쪽 아래에 표시
chip.Name, chip.Text, chip.Font, chip.TextSize = "LockChip", "달리기 고정", Enum.Font.GothamBold, 13
chip.AnchorPoint, chip.Position, chip.Size = Vector2.new(0, 1), UDim2.new(0, 18, 1, -150), UDim2.fromOffset(104, 26)
chip.BackgroundColor3, chip.BackgroundTransparency, chip.TextColor3, chip.BorderSizePixel = Color3.fromRGB(8, 30, 28), 0.25, GREEN, 0
chip.Parent = gui
local round = Instance.new("UICorner")
round.CornerRadius = UDim.new(1, 0)
round.Parent = chip
local line = Instance.new("UIStroke")
line.Color, line.Transparency, line.ApplyStrokeMode = GREEN, 0.4, Enum.ApplyStrokeMode.Border
line.Parent = chip

local button, edge
if touchMode then
    button = Instance.new("TextButton")
    button.Name, button.AnchorPoint = "Run", Vector2.new(1, 1)
    button.Parent = gui
    edge = ButtonStyle.glass(button, GREEN, UDim.new(1, 0))
    ButtonStyle.face(button, "run", "달리기", 24, 10)
    button.Activated:Connect(toggleLock)
    local function place() -- 오른쪽 전투 버튼 부채꼴의 바깥쪽
        local v = Workspace.CurrentCamera.ViewportSize
        local small = math.min(v.X, v.Y) <= 500
        button.Size = small and UDim2.fromOffset(52, 52) or UDim2.fromOffset(72, 72)
        button.Position = small and UDim2.new(1, -186, 1, -162) or UDim2.new(1, -300, 1, -266)
    end
    place()
    Workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(place)
end

local function show()
    local locked = player:GetAttribute(ATTRS.SprintLock) == true
    chip.Visible = locked and not touchMode
    if button then
        button.BackgroundColor3 = locked and Color3.fromRGB(20, 104, 84) or ButtonStyle.GLASS
        button.Caption.Text = locked and "고정 중" or "달리기"
    end
end
player:GetAttributeChangedSignal(ATTRS.SprintLock):Connect(show)
show()

-- 대기실에서 떠 있는 동안 Shift 는 내려오기 (LobbyFloat) 라서 달리기로 치지 않는다
local function floating()
    local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
    return humanoid ~= nil and humanoid.FloorMaterial == Enum.Material.Air
        and player:GetAttribute(ATTRS.InMode) ~= true and GameConfig.isSafeZone(player:GetAttribute(ATTRS.Zone))
end

local pressedAt = nil
local function release(tap)
    if not pressedAt then return end
    remotes[Remotes.Sprint]:FireServer(false)
    if tap and os.clock() - pressedAt < TAP then toggleLock() end
    pressedAt = nil
end
UserInputService.InputBegan:Connect(function(inp, processed)
    if processed or inp.KeyCode ~= Enum.KeyCode.LeftShift or pressedAt or floating() then return end
    pressedAt = os.clock()
    remotes[Remotes.Sprint]:FireServer(true)
end)
UserInputService.InputEnded:Connect(function(inp)
    if inp.KeyCode == Enum.KeyCode.LeftShift then release(true) end
end)
UserInputService.WindowFocusReleased:Connect(function() release(false) end) -- 창을 바꾸면 눌린 채로 남지 않게