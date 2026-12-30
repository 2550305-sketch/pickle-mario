--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — DropIntro (ModuleScript, Client)
--  경기 시작 연출: 맵 로딩 → 2D 우주선 비행(WarpArt · 원본 워프 컷신) → 내 시점으로 강하
--                  → 땅에 닿는 순간 1인칭 → 5·4·3·2·1·GO!
--    남은 시간은 서버가 정한 끝 시각(PrepUntil 속성) 하나로만 계산한다 → 건너뛰기·중단도 자동으로 맞는다.
--    끝나면 카메라·HUD·캐릭터를 모두 원래대로 돌린다.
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
local WarpArt = require(script.Parent:WaitForChild("WarpArt"))

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local PREP = GameConfig.ATTRS.PrepUntil
local DROP = GameConfig.DROP
local COUNT = DROP.COUNT          -- 남은 시간이 이만큼일 때 땅에 닿는다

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

local loading = Instance.new("TextLabel") -- 맵이 늦게 올 때만 보인다
loading.Name = "Loading"
loading.AnchorPoint = Vector2.new(0.5, 0.5)
loading.Position = UDim2.fromScale(0.5, 0.5)
loading.Size = UDim2.fromOffset(320, 40)
loading.BackgroundTransparency = 1
loading.Font = Enum.Font.GothamBold
loading.TextSize = 20
loading.TextColor3 = Color3.fromRGB(150, 225, 255)
loading.Text = "맵을 불러오는 중…"
loading.Visible = false
loading.Parent = gui

-- 우주선이 나는 동안(비행 + 강하) 아래쪽 가운데에 뜨는 로딩 표시. 검은 띠(화면 13%)와 그 안의 안내 문장 바로 위
local flight = Instance.new("Frame")
flight.Name = "FlightLoading"
flight.AnchorPoint = Vector2.new(0.5, 1)
flight.Position = UDim2.new(0.5, 0, 0.87, -14)
flight.Size = UDim2.fromOffset(240, 34)
flight.BackgroundTransparency = 1
flight.Visible = false
flight.Parent = gui
local flightText, flightFill
do
    local korean = string.sub(string.lower(player.LocaleId), 1, 2) == "ko"
    flightText = Instance.new("TextLabel")
    flightText.Name = "Text"
    flightText.Size = UDim2.new(1, 0, 0, 22)
    flightText.BackgroundTransparency = 1
    flightText.Font = Enum.Font.GothamBold
    flightText.TextSize = 17
    flightText.TextColor3 = Color3.fromRGB(150, 225, 255)
    flightText.TextStrokeTransparency = 0.6
    flightText.Text = korean and "로딩 중..." or "Loading..."
    flightText.Parent = flight
    local track = Instance.new("Frame")
    track.Name = "Track"
    track.AnchorPoint = Vector2.new(0, 1)
    track.Position = UDim2.fromScale(0, 1)
    track.Size = UDim2.new(1, 0, 0, 6)
    track.BackgroundColor3 = Color3.fromRGB(20, 34, 54)
    track.BackgroundTransparency = 0.25
    track.BorderSizePixel = 0
    track.Parent = flight
    flightFill = Instance.new("Frame")
    flightFill.Name = "Fill"
    flightFill.Size = UDim2.fromScale(0, 1)
    flightFill.BackgroundColor3 = Color3.fromRGB(150, 225, 255)
    flightFill.BorderSizePixel = 0
    flightFill.Parent = track
    for _, f in ipairs({ track, flightFill }) do
        local c = Instance.new("UICorner")
        c.CornerRadius = UDim.new(1, 0)
        c.Parent = f
    end
end
local FLIGHT_LETTERS = utf8.len(flightText.Text) - 3 -- 점 3개를 뺀 글자 수

local function showFlight(left, total) -- 점은 글자 자리를 그대로 둔 채 보이는 수만 바꾼다 (글자가 흔들리지 않는다)
    flight.Visible = true
    flightText.MaxVisibleGraphemes = FLIGHT_LETTERS + math.floor(os.clock() * 2.5) % 4
    flightFill.Size = UDim2.fromScale(math.clamp(1 - left / math.max(0.05, total), 0, 1), 1)
end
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
    require(script.Parent:WaitForChild("ButtonStyle")).action(skip, Color3.fromRGB(130, 220, 255), 12)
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
        cam.CFrame = CFrame.lookAt(r.head.Position, r.head.Position + r.rot.LookVector) -- 서버가 정한 출발 방향
    end
    cam.CameraType = Enum.CameraType.Custom
end

local function finish(r)
    if run ~= r then return end
    run = nil
    RunService:UnbindFromRenderStep("SF_DropIntro")
    WarpArt.hide()
    toFirstPerson(r)
    loading.Visible, flight.Visible = false, false
    TweenService:Create(shade, TweenInfo.new(0.1), { BackgroundTransparency = 1 }):Play()
    if not r.barsOpen then Cinematic.close() end
    task.delay(1.2, function()
        if not run then gui.Enabled = false end
    end)
end

local function send(action)
    ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(RemotesDef.EnterMode):FireServer({ action = action })
end

-- 맵을 다 불러왔나: 캐릭터가 도착했고 발밑에 바닥이 있고, 물건 수가 더 늘지 않는다
local function mapReady(r, dt)
    if r.ready then return end
    r.checkT -= dt
    if r.checkT > 0 then return end
    r.checkT = 0.12
    local here = not r.spot or ((r.root.Position - r.spot) * Vector3.new(1, 0, 1)).Magnitude < 12
    local floor = here and Workspace:Raycast(r.root.Position, Vector3.new(0, -30, 0), r.ray)
    local world = Workspace:FindFirstChild("SFWorld")
    local n = world and #world:GetDescendants() or 0
    if floor and n > 0 and n == r.count then r.same += 1 else r.same = 0 end
    r.count = n
    if game:IsLoaded() and r.same >= 2 then
        r.ready = true
        send("dropReady")
    end
end

local function step(r, dt)
    local attr = player:GetAttribute(PREP) or 0
    if attr > 0 then
        r.seen = true
        r.untilT = attr
    end
    local left = r.untilT - Workspace:GetServerTimeNow()
    -- 전투 시작(정상) · 나가기/쓰러짐 (속성이 0 으로 바뀐다)
    if left <= 0 or (r.seen and attr <= 0) or not r.character.Parent then
        if left <= 0.5 and r.character.Parent then
            pop("GO!", Color3.fromRGB(120, 255, 170))
            Sfx.play("levelUp", 0.8, 1.3)
        end
        finish(r)
        return
    end

    local cam = Workspace.CurrentCamera
    -- ① 맵 로딩
    if left > DROP.FLIGHT + COUNT then
        mapReady(r, dt)
        r.wait += dt
        loading.Visible = r.wait > 0.5
        cam.CameraType = Enum.CameraType.Scriptable
        setBody(r, true)
        return
    end

    -- ② ③ 우주선 비행 · 강하 동안 아래쪽 로딩 표시 (착지하거나 건너뛰면 바로 꺼진다)
    if left > COUNT then
        r.flightDur = r.flightDur or left - COUNT
        showFlight(left - COUNT, r.flightDur)
    end

    -- ② 2D 우주선 비행
    if not r.warpAt and left > COUNT + DROP.FALL then
        r.warpAt = 0
        r.warpDur = left - COUNT - DROP.FALL
        loading.Visible = false
        skip.Visible = true
        WarpArt.show()
        TweenService:Create(shade, TweenInfo.new(0.35), { BackgroundTransparency = 1 }):Play()
        r.ev.duration = 8
        Cinematic.play(r.ev)
        Sfx.play("launch", 1, 0.6)
    end
    if left > COUNT + DROP.FALL then
        cam.CameraType = Enum.CameraType.Scriptable
        setBody(r, true)
        r.warpAt += dt
        local k = math.clamp(1 - (left - COUNT - DROP.FALL) / r.warpDur, 0, 1)
        WarpArt.step(r.warpAt, k, dt)
        if k > 0.86 then flash.BackgroundTransparency = 1 - math.min(1, (k - 0.86) / 0.14) end -- 도착 섬광
        return
    end

    -- ③ 섬광 뒤: 하늘에서 내 시점 그대로 떨어진다
    local eye = r.root.Position + r.eye
    if left > COUNT then
        if not r.falling then
            r.falling = true
            WarpArt.hide()
            blink(0, 0.35)
            Sfx.play("slide", 1.2, 0.6)
            local up = Workspace:Raycast(eye, Vector3.new(0, 75, 0), r.ray)
            r.height = up and math.max(4, up.Distance - 3) or 72
        end
        cam.CameraType = Enum.CameraType.Scriptable
        setBody(r, true)
        local k = 1 - (left - COUNT) / DROP.FALL
        local fall = 1 - k ^ 1.7 -- 점점 빨라진다
        local pitch = -math.rad(62) * (1 - smooth((k - 0.25) / 0.75))
        local j = 0.12 * k
        cam.CFrame = CFrame.new(eye + Vector3.new((math.random() - 0.5) * j, r.height * fall, (math.random() - 0.5) * j)) * r.rot * CFrame.Angles(pitch, 0, 0)
        return
    end

    -- ④ 땅에 닿는 순간: 딱 1인칭
    if not r.landed then
        r.landed = 0
        WarpArt.hide()
        shade.BackgroundTransparency = 1
        loading.Visible, flight.Visible = false, false
        skip.Visible = false
        if not r.falling then blink(0.1, 0.35) end
        toFirstPerson(r)
        r.barsOpen = true
        Cinematic.close()
        Sfx.play("explosion", 0.7, 0.8)
        local feet = r.root.Position - Vector3.new(0, 2.8, 0)
        for i = 1, 8 do
            local a = i / 8 * math.pi * 2
            VFX.groundPuff(feet + Vector3.new(math.cos(a) * 5, 0, math.sin(a) * 5), Color3.fromRGB(205, 200, 190), 1.8)
        end
    end
    r.landed += dt
    if r.landed < 0.45 then -- 무릎이 굽혀졌다 펴지는 느낌 (위치만 움직여 조준은 흔들리지 않는다)
        cam.CFrame += Vector3.new(0, -math.sin(r.landed / 0.45 * math.pi) * 1.1, 0)
    end
    local n = math.ceil(left)
    if n <= COUNT and n ~= r.n then
        r.n = n
        pop(tostring(n), n <= 1 and Color3.fromRGB(255, 96, 96) or (n <= 3 and Color3.fromRGB(255, 214, 102) or Color3.new(1, 1, 1)))
        Sfx.play("click", 1.6, n <= 3 and 1.3 or 1)
    end
end

local function requestSkip()
    if run and run.warpAt and not run.landed and not run.skipped then
        run.skipped = true
        send("skipDrop")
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
    if ev["until"] - Workspace:GetServerTimeNow() <= 0 then return end
    local ray = RaycastParams.new()
    ray.FilterDescendantsInstances = { character, Workspace.CurrentCamera }
    local r = {
        ev = ev, untilT = ev["until"], character = character, root = root, head = head, ray = ray,
        rot = CFrame.Angles(0, math.rad(tonumber(ev.yaw) or 0), 0), spot = ev.spot,
        eye = Vector3.new(0, head.Position.Y - root.Position.Y, 0),
        wait = 0, checkT = 0, count = -1, same = 0,
    }
    run = r
    gui.Enabled = true
    skip.Visible = false
    num.TextTransparency, numStroke.Transparency = 1, 1
    num.Text = ""
    shade.BackgroundTransparency = 0
    setHud(false)
    RunService:BindToRenderStep("SF_DropIntro", Enum.RenderPriority.Camera.Value + 2, function(dt)
        local ok, err = pcall(step, r, dt)
        if not ok then
            warn("[DropIntro] " .. tostring(err))
            finish(r)
        end
    end)
end

return DropIntro