--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — DropIntro (ModuleScript, Client)
--  경기 시작 연출: 우주선 강하 → 착지 충격 → 하차 → 1인칭 전환 → 5·4·3·2·1·GO!
--    남은 시간은 서버가 정한 끝 시각(PrepUntil 속성) 하나로만 계산한다 → 건너뛰기·중단도 자동으로 맞는다.
--    우주선과 먼지는 이 화면에만 있는 물건이고, 끝나면 카메라·HUD·캐릭터를 모두 원래대로 돌린다.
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
local Cinematic = require(script.Parent:WaitForChild("Cinematic"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local VFX = require(script.Parent:WaitForChild("VFXController"))

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local PREP = GameConfig.ATTRS.PrepUntil
local COUNT = GameConfig.DROP.COUNT   -- 남은 시간이 이만큼일 때 착지한다
local EXIT = COUNT - 0.7              -- 하차 (캐릭터가 나타난다)
local TO_FP = 2.6                     -- 1인칭으로 넘어간다 · 검은 띠가 열린다
local LEGS = 3.2                      -- 우주선 중심 ~ 착지 다리 끝

local DropIntro = {}
local run = nil -- 지금 진행 중인 연출

-- ── 화면: 카운트다운 숫자 · 건너뛰기 · 번쩍임 ─────────────────────────────────
local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_Drop"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 65
gui.Enabled = false
gui.Parent = playerGui

local flash = Instance.new("Frame")
flash.Name = "Flash"
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.new(1, 1, 1)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.Parent = gui

local shade = Instance.new("Frame") -- 맵 조명이 바뀌는 첫 순간을 가리는 암전
shade.Name = "Shade"
shade.Size = UDim2.fromScale(1, 1)
shade.BackgroundColor3 = Color3.new(0, 0, 0)
shade.BackgroundTransparency = 1
shade.BorderSizePixel = 0
shade.ZIndex = 0
shade.Parent = gui

local num = Instance.new("TextLabel")
num.Name = "Count"
num.AnchorPoint = Vector2.new(0.5, 0.5)
num.Position = UDim2.fromScale(0.5, 0.45)
num.Size = UDim2.fromScale(0.5, 0.2)
num.BackgroundTransparency = 1
num.Font = Enum.Font.GothamBlack
num.TextScaled = true
num.TextColor3 = Color3.new(1, 1, 1)
num.TextTransparency = 1
num.Text = ""
num.Parent = gui
local numStroke = Instance.new("UIStroke")
numStroke.Thickness = 4
numStroke.Transparency = 1
numStroke.Parent = num
local numScale = Instance.new("UIScale")
numScale.Parent = num

local skip = Instance.new("TextButton")
skip.Name = "SkipDrop"
skip.AnchorPoint = Vector2.new(1, 0)
skip.Position = UDim2.new(1, -20, 0.13, 14)
skip.Size = UDim2.fromOffset(148, 44)
skip.BackgroundColor3 = Color3.fromRGB(12, 16, 28)
skip.BackgroundTransparency = 0.3
skip.Font = Enum.Font.GothamBold
skip.TextSize = 15
skip.TextColor3 = Color3.new(1, 1, 1)
skip.Text = UserInputService.KeyboardEnabled and "건너뛰기 [Space]" or "건너뛰기"
skip.Modal = true -- 강하 중에는 마우스를 풀어 준다
skip.Parent = gui
do
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(0, 12)
    c.Parent = skip
    local st = Instance.new("UIStroke")
    st.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
    st.Color = Color3.fromRGB(130, 220, 255)
    st.Transparency = 0.4
    st.Parent = skip
end

local function pop(str, color)
    num.Text = str
    num.TextColor3 = color
    num.TextTransparency = 0
    numStroke.Transparency = 0.3
    numScale.Scale = 1.7
    TweenService:Create(numScale, TweenInfo.new(0.28, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = 1 }):Play()
    local out = TweenInfo.new(0.3, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 0.6)
    TweenService:Create(num, out, { TextTransparency = 1 }):Play()
    TweenService:Create(numStroke, out, { Transparency = 1 }):Play()
end

local function blink(tr, sec)
    flash.BackgroundTransparency = tr
    TweenService:Create(flash, TweenInfo.new(sec), { BackgroundTransparency = 1 }):Play()
end

-- ── 우주선 ───────────────────────────────────────────────────────────────────
local HULL, DARK, TRIM = Color3.fromRGB(176, 186, 206), Color3.fromRGB(38, 44, 60), Color3.fromRGB(86, 98, 124)

local function buildShip(accent)
    local model = Instance.new("Model")
    model.Name = "DropShip"
    local function part(size, cf, color, material, class)
        local p = Instance.new(class or "Part")
        p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch = true, false, false, false
        p.Size, p.CFrame, p.Color = size, cf, color
        p.Material = material or Enum.Material.Metal
        p.Parent = model
        return p
    end
    local function oval(size, cf, color, material)
        local p = part(size, cf, color, material)
        local m = Instance.new("SpecialMesh")
        m.MeshType = Enum.MeshType.Sphere
        m.Parent = p
        return p
    end
    local function tube(d, len, cf, color, material) -- 앞뒤 방향 원통
        local p = part(Vector3.new(len, d, d), cf * CFrame.Angles(0, math.rad(90), 0), color, material)
        p.Shape = Enum.PartType.Cylinder
        return p
    end
    local N = Enum.Material.Neon
    local core = oval(Vector3.new(7, 4.4, 17), CFrame.new(), HULL)              -- 몸통
    model.PrimaryPart = core
    oval(Vector3.new(5.6, 2.6, 13), CFrame.new(0, -1.3, 0.6), DARK)             -- 배
    oval(Vector3.new(3.4, 2.6, 6), CFrame.new(0, 1.5, -4), Color3.fromRGB(20, 40, 66), Enum.Material.Glass).Reflectance = 0.25
    oval(Vector3.new(3.7, 1, 6.4), CFrame.new(0, 0.95, -4), TRIM)               -- 조종석 테두리
    part(Vector3.new(0.5, 0.3, 9), CFrame.new(0, 2.15, 3.2), accent, N)         -- 등줄 조명
    part(Vector3.new(0.6, 3.6, 4.2), CFrame.new(0, 3.4, 6.2) * CFrame.Angles(0, math.rad(180), 0), DARK, nil, "WedgePart")
    local fires = {}
    for _, k in ipairs({ -1, 1 }) do
        local wing = part(Vector3.new(0.45, 5.6, 7), CFrame.new(k * 5.4, -0.3, 2.4) * CFrame.Angles(0, math.rad(180), math.rad(90 * k)), HULL, nil, "WedgePart")
        wing.Name = "Wing"
        part(Vector3.new(5.2, 0.2, 0.35), CFrame.new(k * 5.2, -0.02, 5.7), accent, N)
        tube(2.5, 6, CFrame.new(k * 4.1, -0.2, 4.6), TRIM)                      -- 엔진
        tube(2.9, 0.9, CFrame.new(k * 4.1, -0.2, 2), DARK)
        tube(2.8, 0.7, CFrame.new(k * 4.1, -0.2, 7.4), DARK)
        tube(1.9, 0.5, CFrame.new(k * 4.1, -0.2, 7.7), accent, N)
        tube(0.5, 4.4, CFrame.new(k * 1.9, -1.1, -7.2), DARK)                   -- 기수 포
        part(Vector3.new(0.35, 0.35, 0.35), CFrame.new(k * 8.1, -0.3, 5.4), k < 0 and Color3.fromRGB(255, 70, 70) or Color3.fromRGB(90, 255, 140), N)
        for _, z in ipairs({ -3.6, 4.2 }) do                                    -- 착지 다리
            part(Vector3.new(0.4, 2.4, 0.4), CFrame.new(k * 2.5, -2.1, z) * CFrame.Angles(0, 0, math.rad(14 * k)), TRIM)
            part(Vector3.new(1.5, 0.3, 1.8), CFrame.new(k * 2.8, -3.05, z), DARK)
        end
        for _, down in ipairs({ false, true }) do
            local at = Instance.new("Attachment")
            at.CFrame = down and CFrame.new(k * 4.1, -1.6, 4.6) or CFrame.new(k * 4.1, -0.2, 8)
            at.Parent = core
            local e = Instance.new("ParticleEmitter")
            e.EmissionDirection = down and Enum.NormalId.Bottom or Enum.NormalId.Back
            e.Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.new(1, 1, 1)), ColorSequenceKeypoint.new(0.3, accent), ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 120, 40)) })
            e.Size = NumberSequence.new(down and 1.6 or 2.4, 0)
            e.Transparency = NumberSequence.new(0.1, 1)
            e.Lifetime = NumberRange.new(0.2, 0.4)
            e.Speed = NumberRange.new(26, 38)
            e.SpreadAngle = Vector2.new(7, 7)
            e.Rate = 70
            e.LightEmission = 1
            e.LockedToPart = false
            e.Parent = at
            fires[#fires + 1] = e
        end
    end
    local light = Instance.new("PointLight")
    light.Color, light.Range, light.Brightness = accent, 30, 1.1
    light.Parent = core
    local fill = Instance.new("Attachment") -- 어두운 맵에서도 앞모습이 보이게
    fill.CFrame = CFrame.new(0, -3, -13)
    fill.Parent = core
    local soft = Instance.new("PointLight")
    soft.Color, soft.Range, soft.Brightness = Color3.fromRGB(225, 235, 255), 26, 0.7
    soft.Parent = fill
    model.Parent = Workspace.CurrentCamera
    return model, fires, light
end

-- ── 진행 ─────────────────────────────────────────────────────────────────────
local function smooth(k)
    k = math.clamp(k, 0, 1)
    return k * k * (3 - 2 * k)
end

local function setHud(on)
    for _, name in ipairs({ "SpaceFPS_HUD", "SpaceFPS_UI" }) do
        local g = playerGui:FindFirstChild(name)
        if g then
            local ui = playerGui:FindFirstChild("SpaceFPS_UI")
            local sel = ui and ui:FindFirstChild("GameSelect")
            g.Enabled = on and not (name == "SpaceFPS_HUD" and sel ~= nil and sel.Visible)
        end
    end
end

local function setBody(r, hidden)
    if r.hidden == hidden and not hidden then return end
    r.hidden = hidden
    if not r.character then return end
    for _, d in ipairs(r.character:GetDescendants()) do
        if d:IsA("BasePart") then d.LocalTransparencyModifier = hidden and 1 or 0 end
    end
end

-- 카메라를 플레이어에게 돌려준다 (1인칭, 캐릭터가 보는 방향)
local function toFirstPerson(r)
    if r.fp then return end
    r.fp = true
    setBody(r, false)
    setHud(true)
    skip.Visible = false
    local cam = Workspace.CurrentCamera
    if r.head and r.head.Parent and r.root then
        cam.CFrame = CFrame.lookAt(r.head.Position, r.head.Position + r.rot.LookVector)
    end
    cam.CameraType = Enum.CameraType.Custom
end

local function finish(r)
    if run ~= r then return end
    run = nil
    RunService:UnbindFromRenderStep("SF_DropIntro")
    toFirstPerson(r)
    TweenService:Create(shade, TweenInfo.new(0.1), { BackgroundTransparency = 1 }):Play()
    if r.ship then r.ship:Destroy() end
    if not r.barsOpen then Cinematic.close() end
    task.delay(1.2, function()
        if not run then gui.Enabled = false end
    end)
end

local function step(r, dt)
    r.age += dt
    local attr = player:GetAttribute(PREP) or 0
    if attr > 0 then
        r.seen = true
        r.untilT = attr
    end
    local left = r.untilT - Workspace:GetServerTimeNow()
    -- 전투 시작(정상) · 나가기/중단 (속성이 0 으로 바뀐다)
    if left <= 0 or (r.seen and attr <= 0) or not r.character.Parent then
        if left <= 0.5 and r.character.Parent then
            pop("GO!", Color3.fromRGB(120, 255, 170))
            Sfx.play("levelUp", 0.8, 1.3)
        end
        finish(r)
        return
    end

    -- 카운트다운
    local n = math.ceil(left)
    if n <= COUNT and n ~= r.n then
        r.n = n
        pop(tostring(n), n <= 1 and Color3.fromRGB(255, 96, 96) or (n <= 3 and Color3.fromRGB(255, 214, 102) or Color3.new(1, 1, 1)))
        Sfx.play("click", 1.6, n <= 3 and 1.3 or 1)
    end

    -- 우주선 자세
    local base = r.base -- 착지했을 때의 CFrame
    local t = r.landed and 1 or math.clamp(1 - (left - COUNT) / r.flight, 0, 1)
    if left <= COUNT and not r.landed then
        r.landed = left
        r.shake = 1
        blink(0.55, 0.35)
        Sfx.play("explosion", 0.8, 0.75)
        for i = 1, 10 do
            local a = i / 10 * math.pi * 2
            VFX.groundPuff(base.Position + Vector3.new(math.cos(a) * 7, -LEGS, math.sin(a) * 7), Color3.fromRGB(205, 200, 190), 2.2)
        end
        VFX.explosion(base.Position - Vector3.new(0, LEGS, 0), 5, r.accent, Color3.new(1, 1, 1))
        for _, e in ipairs(r.fires) do e.Enabled = false end
        skip.Visible = false
    end
    local shipCf
    if left > 1.9 then
        local far = (1 - t) ^ 2.2 -- 처음엔 빠르게, 땅 가까이에서 천천히
        local bank = math.sin(t * math.pi * 1.5) * 0.35 * (1 - t)
        shipCf = base * CFrame.new((1 - t) ^ 4 * 40 * r.side, far * 92, (1 - t) ^ 9 * 150) * CFrame.Angles(-0.38 * math.min(1, far * 3), 0, bank)
        if r.landed then -- 다리가 눌렸다 올라온다
            local s2 = r.landed - left
            shipCf *= CFrame.new(0, -math.exp(-s2 * 5) * math.cos(s2 * 14) * 0.5, 0)
        end
    else -- 다시 날아오른다
        if not r.leaving then
            r.leaving = true
            for _, e in ipairs(r.fires) do e.Enabled = true end
            Sfx.playAt("launch", base.Position, 0.8, 0.7)
        end
        local up = (1.9 - left) ^ 2
        shipCf = base * CFrame.new(0, up * 26, -up * 6) * CFrame.Angles(0.12 * math.min(1, up), 0, 0)
    end
    r.ship:PivotTo(shipCf)

    if left > EXIT then
        setBody(r, true)
    elseif r.hidden then
        setBody(r, false)
        VFX.groundPuff(r.root.Position - Vector3.new(0, 2.8, 0), Color3.fromRGB(180, 230, 255), 2)
        Sfx.play("slide", 1, 0.8)
    end

    -- 카메라
    if left <= TO_FP then
        if not r.fp then
            blink(0.1, 0.4)
            toFirstPerson(r)
        end
        if not r.barsOpen then
            r.barsOpen = true
            Cinematic.close()
        end
        return
    end
    local cam = Workspace.CurrentCamera
    cam.CameraType = Enum.CameraType.Scriptable
    local shot
    if not r.landed and t < 0.3 then
        -- 앞쪽 아래에서 올려다보며 같이 난다
        local eye = shipCf * CFrame.new(11 - t * 8, -4.5, -21 + t * 5)
        shot = CFrame.lookAt(eye.Position, shipCf.Position + Vector3.new(0, 1, 0))
        r.shake = math.max(r.shake, 0.12)
    else
        -- 땅에서 착지를 지켜본 뒤 천천히 돈다
        local spin = smooth((COUNT + r.flight * 0.7 - left) / (COUNT + r.flight * 0.7 - TO_FP))
        local stand = r.rot * CFrame.Angles(0, r.angle + math.rad(9 - 18 * spin), 0)
        local eye = r.mid + stand.LookVector * r.reach + Vector3.new(0, 1 - spin * 2.5, 0)
        local aim = r.mid:Lerp(shipCf.Position, r.landed and 0.3 or 0.75) - Vector3.new(0, 1.5, 0)
        shot = CFrame.lookAt(eye, aim)
    end
    r.shake = math.max(0, r.shake - dt * 1.7)
    local k = r.shake * r.shake + r.shake * 0.12
    cam.CFrame = shot * CFrame.new((math.random() - 0.5) * k * 1.6, (math.random() - 0.5) * k * 1.6, 0) * CFrame.Angles(0, 0, (math.random() - 0.5) * k * 0.05)
end

local function requestSkip()
    if run and not run.landed and not run.skipped then
        run.skipped = true
        ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.EnterMode):FireServer({ action = "skipDrop" })
    end
end
skip.Activated:Connect(requestSkip)
UserInputService.InputBegan:Connect(function(inp)
    if inp.KeyCode == Enum.KeyCode.Space or inp.KeyCode == Enum.KeyCode.ButtonA then requestSkip() end
end)

function DropIntro.play(ev)
    if run then finish(run) end
    local character = player.Character
    local root = character and character:FindFirstChild("HumanoidRootPart")
    local head = character and character:FindFirstChild("Head")
    if not root or not head then return end
    local left = ev["until"] - Workspace:GetServerTimeNow()
    if left <= TO_FP then return end

    -- 착지 지점: 플레이어 옆 (물건이 적은 쪽). 카메라는 가장 트인 앞쪽 방향에 세운다
    local ray = RaycastParams.new()
    ray.FilterDescendantsInstances = { character, Workspace.CurrentCamera }
    local floor = Workspace:Raycast(root.Position, Vector3.new(0, -40, 0), ray)
    local floorY = floor and floor.Position.Y or root.Position.Y - 3
    local over = OverlapParams.new()
    over.FilterDescendantsInstances = ray.FilterDescendantsInstances
    local function crowd(side)
        return #Workspace:GetPartBoundsInBox(root.CFrame * CFrame.new(side * 11, 2, 1), Vector3.new(14, 6, 15), over)
    end
    local side = crowd(1) <= crowd(-1) and 1 or -1
    local spot = root.CFrame * CFrame.new(side * 11, 0, 1)
    local mid = (root.CFrame * CFrame.new(side * 5, 5.5, 0)).Position
    local angle, reach = 0, 0
    for _, deg in ipairs({ 20, -20, 45, -45, 0, 70, -70 }) do
        local dir = (root.CFrame.Rotation * CFrame.Angles(0, math.rad(deg), 0)).LookVector
        local wall = Workspace:Spherecast(mid, 1, dir * 23, ray)
        local d = wall and wall.Distance - 1 or 22
        if d > reach + 1 then angle, reach = math.rad(deg), d end
    end
    reach = math.max(8, reach)

    local accent = typeof(ev.color) == "Color3" and ev.color or Color3.fromRGB(80, 210, 255)
    local ship, fires, light = buildShip(accent)
    local r = {
        untilT = ev["until"], age = 0, flight = math.max(0.4, left - COUNT), shake = 0,
        character = character, root = root, head = head, accent = accent, reach = reach, angle = angle, side = side, mid = mid,
        rot = root.CFrame.Rotation, -- 1인칭 잠금 때문에 몸이 카메라를 따라 돌므로 처음 방향을 기억해 둔다
        ship = ship, fires = fires, light = light,
        base = CFrame.new(spot.X, floorY + LEGS, spot.Z) * root.CFrame.Rotation,
    }
    run = r
    gui.Enabled = true
    skip.Visible = true
    num.TextTransparency, numStroke.Transparency = 1, 1
    num.Text = ""
    shade.BackgroundTransparency = 0
    TweenService:Create(shade, TweenInfo.new(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 0.3), { BackgroundTransparency = 1 }):Play()
    setHud(false)
    ev.duration = 8
    Cinematic.play(ev)
    Sfx.play("launch", 1, 0.6)
    RunService:BindToRenderStep("SF_DropIntro", Enum.RenderPriority.Camera.Value + 2, function(dt)
        local ok, err = pcall(step, r, dt)
        if not ok then
            warn("[DropIntro] " .. tostring(err))
            finish(r)
        end
    end)
end

return DropIntro