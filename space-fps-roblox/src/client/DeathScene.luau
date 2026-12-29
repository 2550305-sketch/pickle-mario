--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — DeathScene (ModuleScript, Client)
--  쓰러지는 1인칭 장면 (원본 startDeath · updateDeath · #deathFx · #gameOverText)
--    1.15초 동안 옆으로 기울며 바닥으로 · 총이 손에서 미끄러짐 · 스캔라인 · 붉은 가장자리 · 찢김 막대
--    판이 끝나는 죽음이면 0.3초 뒤 글리치와 GAME OVER → 1.9초 뒤 부활 창이나 결과 화면
--    DeathScene.start(gun)   — 쓰러짐 시작 (gun = 1인칭 총 폴더, 안 보이면 nil)
--    DeathScene.expect(gun)  — 서버 소식이 먼저 왔을 때: 아직 시작하지 않았으면 시작
--    DeathScene.setOver(on)  — 판이 끝나는 죽음인가. 켜져 있는 동안 누운 화면을 붙잡는다
--    DeathScene.after(fn)    — 쓰러짐이 끝난 뒤 (진행 중이 아니면 바로) 부른다
--  화면만 다룬다. 판정과 보상은 서버가 한다.
-- ============================================================================
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local S = require(Shared:WaitForChild("GameConfig")).STUD_PER_METER
local Sfx = require(script.Parent:WaitForChild("SoundController"))

local player = Players.LocalPlayer
local RED, CYAN = Color3.fromRGB(255, 30, 90), Color3.fromRGB(38, 230, 255)
local FALL, GLITCH_AT, DONE = 1.15, 0.3, 1.9 -- 원본의 시각 그대로

local DeathScene = {}
local run = nil
local over = false
local lastEnd = -10
local queue = {}

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end

local gui = make("ScreenGui", { Name = "SpaceFPS_Death", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 18, Enabled = false }, player:WaitForChild("PlayerGui"))
local scan = make("Frame", { Name = "Scan", Size = UDim2.new(1, 0, 1, 8), BackgroundTransparency = 1, ZIndex = 1 }, gui)
for i = 0, 89 do
    make("Frame", { Size = UDim2.new(1, 0, 0, 2), Position = UDim2.fromScale(0, i / 90), BorderSizePixel = 0, BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.6 }, scan)
end
for _, e in ipairs({ { 0, 0, 0.3, 1, 0 }, { 0.7, 0, 0.3, 1, 180 }, { 0, 0, 1, 0.34, 90 }, { 0, 0.66, 1, 0.34, 270 } }) do -- 붉은 가장자리
    local f = make("Frame", { Name = "Vig", Position = UDim2.fromScale(e[1], e[2]), Size = UDim2.fromScale(e[3], e[4]), BorderSizePixel = 0, BackgroundColor3 = Color3.fromRGB(90, 0, 18), ZIndex = 2 }, gui)
    make("UIGradient", { Rotation = e[5], Transparency = NumberSequence.new(0.28, 1) }, f)
end
local bars = {}
for i, b in ipairs({ { 0.12, 5, 0 }, { 0.27, 14, 0.13 }, { 0.44, 7, 0.26 }, { 0.58, 18, 0.08 }, { 0.72, 6, 0.31 }, { 0.86, 11, 0.19 } }) do
    local f = make("Frame", { Name = "Bar" .. i, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.fromScale(-0.08, b[1]), Size = UDim2.new(1.16, 0, 0, b[2]), BorderSizePixel = 0, BackgroundColor3 = Color3.new(1, 1, 1), ZIndex = 3 }, gui)
    make("UIGradient", {
        Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, CYAN), ColorSequenceKeypoint.new(0.3, CYAN), ColorSequenceKeypoint.new(0.55, RED), ColorSequenceKeypoint.new(0.78, Color3.new(1, 1, 1)), ColorSequenceKeypoint.new(1, CYAN) }),
        Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.35, 0.45), NumberSequenceKeypoint.new(0.6, 0.4), NumberSequenceKeypoint.new(0.8, 0.55), NumberSequenceKeypoint.new(1, 1) }),
    }, f)
    bars[i] = { frame = f, y = b[1], h = b[2], delay = b[3] }
end
local TEAR = { { -0.07, 1 }, { 0.06, 2.6 }, { -0.03, 0.5 } } -- 원본 @keyframes tear (3단)

local words = {}
for i, color in ipairs({ RED, CYAN, Color3.new(1, 1, 1) }) do
    words[i] = make("TextLabel", {
        Name = "GameOver" .. i, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.45), Size = UDim2.fromScale(1, 0.4),
        BackgroundTransparency = 1, Font = Enum.Font.GothamBlack, Text = "GAME OVER", TextSize = 90, TextColor3 = color, ZIndex = 4 + i, Visible = false,
    }, gui)
end

local function hudOn(on)
    local pg = player.PlayerGui
    local hud, ui = pg:FindFirstChild("SpaceFPS_HUD"), pg:FindFirstChild("SpaceFPS_UI")
    local sel = ui and ui:FindFirstChild("GameSelect")
    if hud then hud.Enabled = on and not (sel ~= nil and sel.Visible) end
end

local function endFall(r)
    if r.fallen then return end
    r.fallen = true
    gui.Enabled = false
    r.color:Destroy()
    hudOn(true)
    local list = queue
    queue = {}
    for _, fn in ipairs(list) do task.spawn(fn) end
end

local function stop()
    local r = run
    if not r then return end
    run = nil
    lastEnd = os.clock()
    RunService:UnbindFromRenderStep("SF_Death")
    if r.gun then r.gun:Destroy() end
    endFall(r)
end

local function frame(dt)
    local r = run
    if not r then return end
    r.t += dt
    local t, side = r.t, r.side
    local character = player.Character
    local hum = character and character:FindFirstChildOfClass("Humanoid")
    if not over and hum and hum.Health > 0 and (character ~= r.character or t > 0.4) then return stop() end -- 다시 일어났다

    -- 몸이 옆으로 기울며 바닥으로
    local k = math.clamp(t / FALL, 0, 1)
    local e = 1 - (1 - k) ^ 3
    local cam = Workspace.CurrentCamera
    local fwd = Vector3.new(-math.sin(r.yaw), 0, -math.cos(r.yaw))
    local pos = r.pos + fwd * (0.45 * S * side * e)
    pos = Vector3.new(pos.X, r.pos.Y + (r.low - r.pos.Y) * e + math.sin(t * 26) * 0.012 * S * (1 - e), pos.Z)
    local cf = CFrame.new(pos) * CFrame.fromEulerAnglesYXZ(
        r.pitch + (-0.62 - r.pitch) * e + math.sin(t * 31) * 0.03 * (1 - e),
        r.yaw + side * 0.55 * e,
        side * 1.22 * e + math.sin(t * 17) * 0.05 * (1 - e))
    local since = r.wordAt and t - r.wordAt or 99
    if since < 0.42 then -- glitchPeak
        local n = math.floor(since * 25)
        cf *= CFrame.new((n % 3 - 1) * 0.12, (n % 2) * 0.05, 0) * CFrame.Angles(0, 0, (n % 3 - 1) * 0.03)
    end
    cam.CFrame = cf
    if character then -- 쓰러진 내 몸이 화면을 가리지 않게
        for _, d in ipairs(character:GetDescendants()) do
            if d:IsA("BasePart") then d.LocalTransparencyModifier = 1 end
        end
    end

    -- 손에서 미끄러지는 총
    if r.gun then
        local a, b = math.min(1, dt * 5), math.min(1, dt * 4)
        r.gy += (-1 - r.gy) * a
        r.gx += (0.5 * side - r.gx) * a
        r.grz += (side * 1.1 - r.grz) * b
        r.grx += (0.8 - r.grx) * b
        local at = cf * CFrame.new(r.pivot + Vector3.new(r.gx, r.gy, 0) * 1.8) * CFrame.Angles(r.grx, 0, r.grz) * CFrame.new(-r.pivot)
        for _, g in ipairs(r.parts) do g.part.CFrame = at * g.rel end
        if t > 1.5 then
            r.gun:Destroy()
            r.gun = nil
        end
    end
    if r.fallen then return end

    hudOn(false)
    scan.Position = UDim2.fromOffset(0, -8 + (t / 0.45 % 1) * 8)
    for _, b in ipairs(bars) do
        local s = TEAR[math.floor(math.max(0, t - b.delay) / FALL % 1 * 3) + 1]
        b.frame.Position = UDim2.fromScale(-0.08 + s[1], b.y)
        b.frame.Size = UDim2.new(1.16, 0, 0, b.h * s[2])
    end
    if over and not r.wordAt and t > GLITCH_AT then
        r.wordAt = t
        Sfx.play("gameOver")
    end
    if r.wordAt then
        local u = t - r.wordAt
        local n = math.floor(u / 0.12)
        local size = math.clamp(cam.ViewportSize.X * 0.105, 44, 124) * (u < 0.11 and 1.5 or (u < 0.22 and 1.2 or 1))
        for i, w in ipairs(words) do
            local d = i == 3 and 0 or (i == 1 and -1 or 1) * (n % 2 == 0 and 7 or -6)
            w.Visible, w.TextSize = true, math.min(100, size) -- TextSize 는 100 이 한도다
            w.Position = UDim2.new(0.5, d, 0.45, i == 3 and 0 or (n % 3 - 1) * 2)
        end
    end
    if t >= DONE then endFall(r) end
end

function DeathScene.active() return run ~= nil end

function DeathScene.start(gun)
    local cam = Workspace.CurrentCamera
    local character = player.Character
    if run or not cam or not character then return end
    local pitch, yaw = cam.CFrame:ToEulerAnglesYXZ()
    local head = character:FindFirstChild("Head")
    local pos = cam.CFrame.Position
    if head and (pos - head.Position).Magnitude > 2 then pos, gun = head.Position, nil end -- 3인칭이었으면 눈 자리에서 쓰러진다
    local params = RaycastParams.new()
    params.FilterDescendantsInstances = { character, cam }
    local floor = Workspace:Raycast(pos, Vector3.new(0, -14, 0), params)
    local r = {
        t = 0, side = math.random() < 0.5 and -1 or 1, character = character, pos = pos, pitch = pitch, yaw = yaw,
        low = floor and math.min(pos.Y, floor.Position.Y + 0.36 * S) or pos.Y - 1.32 * S, gx = 0, gy = 0, grx = 0, grz = 0, parts = {},
    }
    if gun then
        r.gun = Instance.new("Folder")
        r.gun.Name = "SFDeathGun"
        local sum = Vector3.zero
        for _, p in ipairs(gun:GetDescendants()) do
            if p:IsA("BasePart") and p.Transparency < 1 then
                local c = p:Clone()
                c.Anchored, c.CanCollide, c.CanQuery = true, false, false
                c.Parent = r.gun
                local rel = cam.CFrame:ToObjectSpace(p.CFrame)
                sum += rel.Position
                r.parts[#r.parts + 1] = { part = c, rel = rel }
            end
        end
        r.pivot = sum / math.max(1, #r.parts)
        r.gun.Parent = cam
    end
    r.color = make("ColorCorrectionEffect", { Name = "SF_Dying", Saturation = 0.25, Contrast = 0.12 }, Lighting)
    for _, w in ipairs(words) do w.Visible = false end
    gui.Enabled = true
    run = r
    RunService:BindToRenderStep("SF_Death", Enum.RenderPriority.Camera.Value + 4, frame)
end

function DeathScene.expect(gun)
    if not run and os.clock() - lastEnd > 1 then DeathScene.start(gun) end
end

function DeathScene.setOver(on)
    over = on == true
    if not over and run and run.fallen then stop() end
end

function DeathScene.after(fn)
    if run and not run.fallen then
        queue[#queue + 1] = fn
    else
        fn()
    end
end

return DeathScene
