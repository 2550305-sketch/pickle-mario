--!strict
-- NameTags — 캐릭터 머리 위 이름표: 이름 · Lv.N · 어드민 띠
--   본인 이름표는 몸이 안 보일 때(1인칭 · 출격 연출) 함께 숨는다. 로블록스 기본 이름표는 끈다.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local ATTRS = GameConfig.ATTRS
local TAG = "SF_NameTag"

local function text(parent: Instance, name: string, size: UDim2, pos: UDim2, font: Enum.Font, color: Color3): TextLabel
    local l = Instance.new("TextLabel")
    l.Name = name
    l.Size, l.Position = size, pos
    l.BackgroundTransparency = 1
    l.Font = font
    l.TextColor3 = color
    l.TextScaled = true
    local st = Instance.new("UIStroke")
    st.Thickness = 1.6
    st.Transparency = 0.35
    st.Parent = l
    l.Parent = parent
    return l
end

local function attach(plr: Player, character: Model)
    local head = character:WaitForChild("Head", 10)
    local humanoid = character:WaitForChild("Humanoid", 10)
    if not head or not head:IsA("BasePart") or not humanoid or not character.Parent then return end
    local hum = humanoid :: Humanoid
    hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
    local old = head:FindFirstChild(TAG)
    if old then old:Destroy() end

    local g = Instance.new("BillboardGui")
    g.Name = TAG
    g.Size = UDim2.fromScale(7, 2.1)
    g.StudsOffsetWorldSpace = Vector3.new(0, 2.9, 0)
    g.MaxDistance = 110
    g.LightInfluence = 0
    g.ResetOnSpawn = false

    local ribbon = Instance.new("Frame")
    ribbon.Name = "Admin"
    ribbon.AnchorPoint = Vector2.new(0.5, 0)
    ribbon.Position = UDim2.fromScale(0.5, 0)
    ribbon.Size = UDim2.fromScale(0.36, 0.28)
    ribbon.BackgroundColor3 = Color3.new(1, 1, 1)
    ribbon.BorderSizePixel = 0
    local grad = Instance.new("UIGradient")
    grad.Color = ColorSequence.new({
        ColorSequenceKeypoint.new(0, Color3.fromRGB(150, 80, 255)), ColorSequenceKeypoint.new(0.5, Color3.fromRGB(255, 205, 90)), ColorSequenceKeypoint.new(1, Color3.fromRGB(150, 80, 255)),
    })
    grad.Parent = ribbon
    local corner = Instance.new("UICorner")
    corner.CornerRadius = UDim.new(0.35, 0)
    corner.Parent = ribbon
    local word = text(ribbon, "Word", UDim2.fromScale(0.86, 0.8), UDim2.fromScale(0.07, 0.1), Enum.Font.GothamBlack, Color3.new(1, 1, 1))
    word.Text = "ADMIN"
    ribbon.Parent = g

    local nameL = text(g, "PlayerName", UDim2.fromScale(1, 0.4), UDim2.fromScale(0, 0.31), Enum.Font.GothamBold, Color3.new(1, 1, 1))
    nameL.Text = plr.DisplayName
    local lvL = text(g, "Level", UDim2.fromScale(1, 0.28), UDim2.fromScale(0, 0.72), Enum.Font.GothamBold, Color3.fromRGB(120, 225, 255))

    local function refresh()
        lvL.Text = "Lv." .. tostring(plr:GetAttribute(ATTRS.Level) or 1)
        local admin = plr:GetAttribute(ATTRS.IsAdmin) == true
        ribbon.Visible = admin
        nameL.TextColor3 = admin and Color3.fromRGB(255, 220, 130) or Color3.new(1, 1, 1)
    end
    refresh()
    g.Adornee = head
    g.Parent = head
    -- 이름표가 사라지면(리스폰) 연결도 끊는다
    local conns = {
        plr:GetAttributeChangedSignal(ATTRS.Level):Connect(refresh),
        plr:GetAttributeChangedSignal(ATTRS.IsAdmin):Connect(refresh),
    }
    if plr == Players.LocalPlayer then
        local function show() g.Enabled = head.LocalTransparencyModifier < 0.5 end
        show()
        table.insert(conns, head:GetPropertyChangedSignal("LocalTransparencyModifier"):Connect(show))
    end
    g.Destroying:Connect(function()
        for _, c in conns do c:Disconnect() end
    end)
end

local function hook(plr: Player)
    plr.CharacterAdded:Connect(function(c) attach(plr, c) end)
    if plr.Character then task.spawn(attach, plr, plr.Character) end
end
Players.PlayerAdded:Connect(hook)
for _, p in Players:GetPlayers() do hook(p) end