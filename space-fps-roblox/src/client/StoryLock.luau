--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — StoryLock (ModuleScript, Client)
--  대전 홀의 스토리 포털 잠금: 레벨이 모자라면 쇠사슬 · 자물쇠 · 붉은 차단 빛으로 막혀 있고,
--  다가가면 빨간 글씨로 필요한 레벨을 알려 준다. 레벨이 되면 자물쇠가 풀려 떨어진다.
--  (내 화면에만 보인다. 실제 입장 검사는 서버 ModeService 가 한다)
--    StoryLock.init(part, scene) → StoryLock.update(level)
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local S = require(Shared:WaitForChild("GameConfig")).STUD_PER_METER
local NEED = require(Shared:WaitForChild("StoryData")).UNLOCK_LEVEL
local Sfx = require(script.Parent:WaitForChild("SoundController"))

local V, C, A, rad = Vector3.new, CFrame.new, CFrame.Angles, math.rad
local M = Enum.Material
local RED = Color3.fromRGB(255, 45, 70)
local STEEL, DARK, BRASS = Color3.fromRGB(126, 134, 150), Color3.fromRGB(52, 58, 70), Color3.fromRGB(206, 158, 70)
local AT = C(0, 2.35, -30.86) -- 포털 앞면 (미터)
local NEAR = 7 -- 글씨가 보이는 거리 (미터)

local StoryLock = {}
local build, holder, lock, conn, sign, words, levelText
local bars, chains = {}, {}
local shown, shake, wasNear = 0, 0, false

function StoryLock.init(partFn, scene, swirl) -- swirl: 포털 소용돌이의 축 파트들 (잠긴 동안 꺼 둔다)
    build = { part = partFn, scene = scene, swirl = swirl }
end

local function make()
    holder = Instance.new("Folder")
    holder.Name = "StoryLock"
    holder.Parent = build.scene
    local part = build.part
    part("Seal", AT * C(0, 0, -0.16), V(4.2, 4.5, 0.05), Color3.fromRGB(24, 8, 14), M.SmoothPlastic, 0.35, nil, holder)
    for i = 0, 6 do -- 붉은 차단 빛
        bars[#bars + 1] = part("LockBar", AT * C(0, -1.95 + i * 0.65, -0.08), V(4.25, 0.045, 0.045), RED, M.Neon, 0.35, nil, holder)
    end
    for _, sx in ipairs({ -1, 1 }) do -- X 자로 감긴 쇠사슬: 고리를 번갈아 눕힌다
        local dir = C(0, 0, sx * 0.05) * A(0, 0, sx * rad(43))
        for i = -10, 10 do
            if math.abs(i) > 1 then
                local at = AT * dir * C(i * 0.285, 0, 0) * A(rad(i % 2 == 0 and 0 or 90), 0, 0)
                for _, sy in ipairs({ -1, 1 }) do
                    chains[#chains + 1] = part("Link", at * C(0, sy * 0.085, 0), V(0.36, 0.055, 0.055), STEEL, M.Metal, 0, nil, holder)
                    chains[#chains + 1] = part("Link", at * C(sy * 0.16, 0, 0), V(0.055, 0.2, 0.055), STEEL, M.Metal, 0, nil, holder)
                end
            end
        end
    end
    -- 자물쇠
    lock = Instance.new("Model")
    lock.Name = "Padlock"
    local base = AT * C(0, -0.1, 0.2)
    local body = part("Body", base, V(1.16, 0.96, 0.3), BRASS, M.Metal, 0, nil, lock)
    body.Reflectance = 0.12
    for _, sy in ipairs({ -0.4, 0.4 }) do part("Band", base * C(0, sy, 0), V(1.22, 0.1, 0.36), DARK, M.Metal, 0, nil, lock) end
    for _, sx in ipairs({ -1, 1 }) do part("Shackle", base * C(sx * 0.36, 0.68, 0), V(0.15, 0.46, 0.15), STEEL, M.Metal, 0, nil, lock) end
    for i = 0, 8 do
        local a = rad(i * 22.5)
        part("Shackle", base * C(math.cos(a) * 0.36, 0.9 + math.sin(a) * 0.36, 0) * A(0, 0, a), V(0.15, 0.17, 0.15), STEEL, M.Metal, 0, nil, lock)
    end
    part("KeyHole", base * C(0, 0.08, 0.16) * A(0, rad(90), 0), V(0.05, 0.24, 0.24), RED, M.Neon, 0, Enum.PartType.Cylinder, lock)
    part("KeySlot", base * C(0, -0.13, 0.16), V(0.1, 0.28, 0.05), RED, M.Neon, 0, nil, lock)
    lock.PrimaryPart = body
    lock.Parent = holder
    local light = Instance.new("PointLight")
    light.Color, light.Brightness, light.Range = RED, 1.6, 12
    light.Parent = body

    -- 다가가면 나오는 빨간 글씨
    --   화면 글씨가 자물쇠 바로 아래를 따라다닌다 → 3인칭에서도 내 캐릭터에 가려지지 않는다
    sign = Instance.new("ScreenGui")
    sign.Name = "SpaceFPS_StoryLock"
    sign.ResetOnSpawn, sign.IgnoreGuiInset = false, true
    sign.DisplayOrder = -1 -- 다른 창 아래
    sign.Enabled = false
    sign.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
    words = Instance.new("Frame")
    words.Name, words.BackgroundTransparency = "Words", 1
    words.AnchorPoint, words.Position, words.Size = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromScale(1, 1)
    words.Parent = sign
    local function label(name, text, y, h, color)
        local l = Instance.new("TextLabel")
        l.Name, l.Text, l.BackgroundTransparency = name, text, 1
        l.Position, l.Size = UDim2.fromScale(0, y), UDim2.fromScale(1, h)
        l.Font, l.TextScaled, l.TextColor3 = Enum.Font.GothamBlack, true, color
        l.TextStrokeColor3 = Color3.fromRGB(40, 0, 8)
        l.Parent = words
        return l
    end
    label("Need", "Lv." .. NEED .. " 필요", 0, 0.66, Color3.fromRGB(255, 48, 62))
    levelText = label("Now", "", 0.68, 0.26, Color3.fromRGB(255, 150, 156))

    conn = RunService.Heartbeat:Connect(function(dt)
        if not holder.Parent or not holder:IsDescendantOf(workspace) then
            sign.Enabled = false
            return
        end
        local ch = Players.LocalPlayer.Character
        local root = ch and ch:FindFirstChild("HumanoidRootPart")
        if not root then return end
        local d = (root.Position / S - AT.Position) * V(1, 0, 1)
        if d.Magnitude > 32 then
            sign.Enabled = false
            return
        end
        local near = d.Magnitude < NEAR
        if near and not wasNear then -- 막 다가왔을 때 자물쇠가 덜컹거린다
            shake = 1
            Sfx.playAt("dry", AT.Position * S, 1, 0.55)
        end
        wasNear = near
        local t = os.clock()
        shown += ((near and 1 or 0) - shown) * math.min(1, dt * 9)
        shake = math.max(0, shake - dt * 1.6)
        sign.Enabled = shown > 0.02
        local cam = workspace.CurrentCamera
        local p = cam:WorldToViewportPoint((AT.Position - V(0, 1.35, 0)) * S)
        if p.Z <= 0 then
            sign.Enabled = false
        else
            local view = cam.ViewportSize
            local w = math.min(view.X * 0.8, view.Y * 0.44) * (0.6 + shown * (0.37 + math.sin(t * 5) * 0.03))
            words.Size = UDim2.fromOffset(w, w * 0.34)
            words.Position = UDim2.fromOffset(p.X, math.clamp(p.Y, view.Y * 0.2, view.Y * 0.62))
        end
        for _, l in ipairs(words:GetChildren()) do
            if l:IsA("TextLabel") then
                l.TextTransparency, l.TextStrokeTransparency = 1 - shown, 1 - shown * 0.8
            end
        end
        lock:PivotTo((base.Rotation + base.Position * S) * C(0, 0.75 * S, 0) * A(0, 0, math.sin(t * 34) * shake * 0.16 + math.sin(t * 1.2) * 0.02) * C(0, -0.75 * S, 0))
        for i, b in ipairs(bars) do b.Transparency = 0.42 + math.sin(t * 3 + i * 0.9) * 0.22 - shown * 0.15 end
    end)
end

local function clear()
    if conn then conn:Disconnect() end
    conn = nil
    if holder then holder:Destroy() end
    holder = nil
    if sign then sign:Destroy() end
    table.clear(bars)
    table.clear(chains)
end

-- 레벨이 되는 순간: 자물쇠가 열려 떨어지고 사슬이 흩어진다
local function open()
    if conn then conn:Disconnect() end
    conn = nil
    local gone = holder
    holder = nil
    sign:Destroy()
    Sfx.playAt("explosion", AT.Position * S, 0.5, 1.5)
    Sfx.playAt("levelUp", AT.Position * S, 1, 1)
    local info = TweenInfo.new(1.1, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
    for _, p in ipairs(gone:GetDescendants()) do
        if p:IsA("BasePart") then
            local goal = { Transparency = 1 }
            if p.Name ~= "Seal" and p.Name ~= "LockBar" then
                goal.CFrame = (p.CFrame + V((math.random() - 0.5) * 5, -2.2 * S, math.random() * 5)) * A(math.random() * 5, math.random() * 5, 0)
            end
            TweenService:Create(p, info, goal):Play()
        end
    end
    table.clear(bars)
    table.clear(chains)
    task.delay(1.3, gone.Destroy, gone)
end

function StoryLock.update(level)
    if not build then return end
    for _, host in ipairs(build.swirl) do
        for _, b in ipairs(host:GetChildren()) do
            if b:IsA("Beam") then b.Enabled = level >= NEED end
        end
    end
    if level >= NEED then
        if holder then
            if holder:IsDescendantOf(workspace) then open() else clear() end
        end
    else
        if not holder then make() end
        levelText.Text = "지금 Lv." .. level
    end
end

return StoryLock