--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalClimbFX (ModuleScript, Client)
--  최종 보스(10-5) HP 1 뒤의 발판 등반 코스 (원본 finalStartClimbCourse · finalClimbObstacles)
--  발판은 내 캐릭터가 딛고 서는 진짜 파츠다 (혼자 하는 스토리라 내 화면에만 있어도 된다).
--  체크포인트 · 낙하 · 가시 피해는 서버(FinalBoss.climb)가 같은 코스 표(FinalCine.course)로 판정한다.
--    Climb.start(ev) · Climb.armed() · Climb.stop()
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local FC = require(Shared:WaitForChild("FinalCine"))
local S = require(Shared:WaitForChild("GameConfig")).STUD_PER_METER
local Kit = require(script.Parent:WaitForChild("BossPhase2FX")).kit
local Sfx = require(script.Parent:WaitForChild("SoundController"))

local player = Players.LocalPlayer
local V, A = Vector3.new, CFrame.Angles
local WHITE = Color3.new(1, 1, 1)
local CYAN, GOLD, RED, ORANGE = Kit.hex(0x38e8ff), Kit.hex(0xffd166), Kit.hex(0xff2d3d), Kit.hex(0xff7a1e)
local M = Enum.Material
local LOW = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
local C = FC.CLIMB
local THICK = 0.34 -- 발판 두께 (m)

local Climb = {}
local run = nil

-- ── 진행 표시 ───────────────────────────────────────────────────────────────
local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_Climb"
gui.ResetOnSpawn = false
gui.DisplayOrder = 12
gui.Enabled = false
gui.Parent = player:WaitForChild("PlayerGui")
local box = Instance.new("Frame")
box.Name = "Progress"
box.AnchorPoint = Vector2.new(0.5, 0)
box.Position = UDim2.fromScale(0.5, 0.14)
box.Size = UDim2.fromOffset(250, 30)
box.BackgroundTransparency = 1
box.Parent = gui
local label = Instance.new("TextLabel")
label.Name = "Text"
label.Size = UDim2.new(1, 0, 0, 20)
label.BackgroundTransparency = 1
label.Font, label.TextSize, label.TextColor3 = Enum.Font.GothamBold, 15, WHITE
label.Parent = box
local edge = Instance.new("UIStroke")
edge.Thickness, edge.Transparency = 1.5, 0.35
edge.Parent = label
local track = Instance.new("Frame")
track.Position, track.Size = UDim2.fromOffset(0, 23), UDim2.new(1, 0, 0, 5)
track.BackgroundColor3, track.BackgroundTransparency, track.BorderSizePixel = Color3.fromRGB(10, 16, 26), 0.35, 0
track.Parent = box
local fill = Instance.new("Frame")
fill.Size, fill.BackgroundColor3, fill.BorderSizePixel = UDim2.fromScale(0, 1), WHITE, 0
fill.Parent = track
for _, f in ipairs({ track, fill }) do
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(1, 0)
    c.Parent = f
end
local grad = Instance.new("UIGradient")
grad.Color = ColorSequence.new(CYAN, GOLD)
grad.Parent = fill

-- ── 코스 짓기 ───────────────────────────────────────────────────────────────
local function build(r)
    local folder = r.folder
    local function put(size, cf, color, material, solid, class)
        local p = Instance.new(class or "Part")
        p.Anchored, p.CanTouch, p.CastShadow = true, false, false
        p.CanCollide, p.CanQuery = solid == true, solid == true
        p.Size, p.CFrame, p.Color, p.Material = size * S, cf, color, material or M.Neon
        p.Parent = folder
        return p
    end
    local function at(st) return CFrame.new(st.x * S, st.y * S, st.z * S) * A(0, st.yaw, 0) end
    local steps = r.course.steps
    local from = r.check -- 부활해 이어 오르는 중이면 솟는 연출 없이 바로 세운다
    for i, st in ipairs(steps) do
        local cf = at(st)
        local tone = CYAN:Lerp(GOLD, i / #steps)
        local base = put(V(st.w, THICK, st.d), cf * CFrame.new(0, -THICK / 2 * S, 0), Color3.fromRGB(112, 132, 160), M.DiamondPlate, true)
        base.CastShadow = not LOW
        local mine = { base }
        -- 밑에 매달린 용암 바위: 광장에서 뜯겨 나온 조각처럼 보인다
        local hang = 0.55 + (i * 7 % 5) * 0.16
        mine[2] = put(V(st.w * 0.72, hang, st.d * 0.7), cf * CFrame.new(0, -(THICK + hang * 0.42) * S, 0) * A(0.1 * math.sin(i * 2.1), 0.3 * math.sin(i * 1.7), 0.1 * math.cos(i)), Color3.fromRGB(52, 30, 34), M.Basalt)
        local rune = put(V(st.w * 0.55, 0.05, 0.2), cf * CFrame.new(0, 0.02 * S, 0), st.rest and GOLD or tone)
        mine[3] = rune
        for _, side in ipairs({ -1, 1 }) do -- 양옆 발광 난간선: 아래에서 올려다봐도 길이 이어져 보인다
            mine[#mine + 1] = put(V(0.09, THICK + 0.06, st.d), cf * CFrame.new(side * st.w / 2 * S, -THICK / 2 * S, 0), st.rest and GOLD or tone)
        end
        if st.rest and i < #steps then -- 안식처: 하늘로 뻗는 빛기둥 (정상은 보스 머리가 가리지 않게 뺀다)
            local h = 9 * S
            local pillar = Kit.cylinder(cf.Position + V(0, h / 2, 0), 0.16 * S, h, GOLD, 0.55)
            pillar.CFrame = cf * CFrame.new((st.w / 2 - 0.3) * S, h / 2, 0) * A(0, 0, math.pi / 2)
            pillar.Parent = folder
            mine[#mine + 1] = pillar
            if not LOW then Kit.light(rune, GOLD, 1.6, 22) end
        end
        r.runes[i] = { p = rune, color = rune.Color }
        if from <= 1 then -- 앞에서부터 차례로 바닥을 뚫고 솟아오른다
            local info = TweenInfo.new(0.7, Enum.EasingStyle.Back, Enum.EasingDirection.Out, 0, false, i * 0.011)
            for _, p in ipairs(mine) do
                local goal = p.CFrame
                p.CFrame = goal - V(0, (st.y + 6) * S, 0)
                TweenService:Create(p, info, { CFrame = goal }):Play()
            end
        end
    end
    r.wait = from <= 1 and 0.75 + #steps * 0.011 or 0

    for _, mark in ipairs(r.course.walls) do -- 뛰어넘는 낮은 벽
        local cf = at(steps[mark.i])
        local h, w, d = C.WALL_H, C.WALL_W, C.WALL_T
        local wall = put(V(w, h, d), cf * CFrame.new(0, h / 2 * S, 0), Color3.fromRGB(96, 104, 128), M.Metal, true)
        local band = put(V(w * 0.99, 0.14, d * 1.12), cf * CFrame.new(0, h * 0.58 * S, 0), ORANGE)
        local cap = put(V(w * 1.01, 0.06, d * 1.15), cf * CFrame.new(0, h * S, 0), GOLD)
        for _, p in ipairs({ wall, band, cap }) do r.late[#r.late + 1] = p end
    end
    for _, mark in ipairs(r.course.traps) do -- 가시: 파랑 → 주황 예고 → 붉은 가시
        local cf = at(steps[mark.i])
        local trap = { mark = mark, cf = cf, spikes = {} }
        trap.tray = put(V(C.TRAP_W, 0.05, C.TRAP_D), cf * CFrame.new(0, 0.05 * S, 0), CYAN)
        r.late[#r.late + 1] = trap.tray
        for a = -1, 1 do
            for b = -1, 1, 2 do
                for side = 0, 1 do
                    local spot = cf * CFrame.new(a * 0.85 * S, 0.08 * S, b * 0.42 * S) * A(0, side * math.pi, 0) * CFrame.new(0, 0, -0.08 * S)
                    trap.spikes[#trap.spikes + 1] = { p = put(V(0.3, 0.05, 0.16), spot, Kit.hex(0xffc9b0), M.Neon, false, "WedgePart"), cf = spot }
                end
            end
        end
        r.traps[#r.traps + 1] = trap
    end
    for _, p in ipairs(r.late) do
        p:SetAttribute("T", p.Transparency)
        if r.wait > 0 then p.Transparency = 1 end
    end

    -- 정상과 보스 머리의 표적
    local top = r.course.summit
    local topAt = V(top.x, top.y, top.z) * S
    r.crown = Kit.circle(topAt + V(0, 0.7, 0), { { 0.5, GOLD, 0 }, { 2, GOLD, 0.6 } }, 16)
    r.target = Kit.circle(V(r.course.headX, r.course.headY + 0.6, r.course.headZ) * S, { { 0.8, ORANGE, 0 }, { 3, RED, 0.55 } }, 20)
    r.crown.host.Parent, r.target.host.Parent = folder, folder
    local guide = Kit.cylinder(topAt + V(0, 84, 0), 1, 120, GOLD, 0.55)
    guide.Parent = folder
    r.guide = guide
end

local function mark(r, color, text) -- 보스 머리 위 안내 표식 (벽 너머로도 보인다)
    local b = Instance.new("BillboardGui")
    b.Name = "HeadMark"
    b.Size = UDim2.fromOffset(180, 54)
    b.StudsOffsetWorldSpace = V(0, 7, 0)
    b.AlwaysOnTop = true
    b.LightInfluence = 0
    b.Adornee = r.target.host
    local l = Instance.new("TextLabel")
    l.Size = UDim2.fromScale(1, 1)
    l.BackgroundTransparency = 1
    l.Font, l.TextSize, l.TextColor3, l.Text = Enum.Font.GothamBlack, 20, color, text .. "\n▼"
    local s = Instance.new("UIStroke")
    s.Thickness, s.Transparency = 2, 0.3
    s.Parent = l
    l.Parent = b
    b.Parent = r.folder
end

local function feetY(root, hum)
    return (root.Position.Y - root.Size.Y / 2 - (hum.RigType == Enum.HumanoidRigType.R6 and 2 or hum.HipHeight)) / S
end

local function frame(r)
    local t = Workspace:GetServerTimeNow() - r.at
    if #r.late > 0 and t > r.wait then
        for _, p in ipairs(r.late) do p.Transparency = p:GetAttribute("T") end
        table.clear(r.late)
    end
    for _, trap in ipairs(r.traps) do
        local state, k = FC.trap(trap.mark, t)
        if state ~= trap.state then
            trap.state = state
            trap.tray.Color = state == "down" and CYAN or state == "warn" and ORANGE or RED
            if state == "up" and (trap.cf.Position - Workspace.CurrentCamera.CFrame.Position).Magnitude < 60 then
                Sfx.playAt("hit", trap.cf.Position, 1, 0.55)
            end
        end
        if state == "warn" then trap.tray.Color = ORANGE:Lerp(WHITE, math.max(0, math.sin(t * 34)) * 0.6) end
        if k ~= trap.k then
            trap.k = k
            local h = math.max(0.02, C.SPIKE_H * k) * S
            for _, q in ipairs(trap.spikes) do
                q.p.Size = V(q.p.Size.X, h, q.p.Size.Z)
                q.p.CFrame = q.cf * CFrame.new(0, h / 2, 0)
                q.p.Transparency = k > 0 and 0 or 1
            end
        end
    end
    gui.Enabled = t > 3.4 -- 시작 제목이 사라진 뒤에
    r.crown.set((1.85 + math.sin(t * 2.4) * 0.12) * S, 0, t * 0.8)
    r.target.set((5 + math.sin(t * 3.4) * 0.5) * S, 0.05, t * 1.2)

    local ch = player.Character
    local root, hum = ch and ch:FindFirstChild("HumanoidRootPart"), ch and ch:FindFirstChildOfClass("Humanoid")
    if not root or not hum then return end
    local y, x, z = feetY(root, hum), root.Position.X / S, root.Position.Z / S
    local steps = r.course.steps
    for i = math.max(1, r.cur - 6), math.min(#steps, r.cur + 20) do
        local st = steps[i]
        if math.abs(y - st.y) < 0.4 and (x - st.x) ^ 2 + (z - st.z) ^ 2 < (st.d / 2 + 0.2) ^ 2 then r.now = i end
    end
    if r.now ~= r.cur then
        r.cur = r.now
        local st = steps[r.cur]
        if st.rest and r.cur > 1 and not r.seen[r.cur] then
            r.seen[r.cur] = true
            Sfx.play("levelUp", 0.5, 1.2)
            Kit.burst(V(st.x, st.y + 0.3, st.z) * S, GOLD, LOW and 8 or 20, 18, 0.9, true)
        end
    end
    -- 앞쪽 발판의 룬이 물결치듯 켜져 갈 길을 알려 준다
    for i = math.max(1, r.cur - 2), math.min(#steps, r.cur + 18) do
        local q = r.runes[i]
        q.p.Color = q.color:Lerp(WHITE, i > r.cur and math.max(0, math.sin(t * 7 - (i - r.cur) * 0.7)) ^ 3 or 0)
    end
    if r.armedAt then
        label.Text = "보스 머리를 향해 뛰어내리세요!"
        label.TextColor3 = GOLD:Lerp(WHITE, 0.5 + math.sin(t * 9) * 0.5)
    else
        label.Text = string.format("발판 등반 · 정상까지 %d m", math.max(0, math.ceil(r.course.summit.y - y)))
    end
    fill.Size = UDim2.fromScale(r.cur / #steps, 1)
end

-- ── 바깥에서 부르는 함수 ─────────────────────────────────────────────────────
function Climb.stop()
    local r = run
    if not r then return end
    run = nil
    r.conn:Disconnect()
    r.folder:Destroy()
    gui.Enabled = false
end

function Climb.start(ev)
    Climb.stop()
    local folder = Instance.new("Folder")
    folder.Name = "SF_Climb"
    folder.Parent = Workspace
    local r = {
        at = ev.at, folder = folder, check = ev.check or 0, cur = math.max(1, ev.check or 1), runes = {}, traps = {}, late = {}, seen = {},
        course = FC.course(ev.pos.X / S, ev.pos.Z / S, ev.height / S, ev.to.X / S, ev.to.Z / S),
    }
    r.now = r.cur
    run = r
    build(r)
    label.TextColor3 = WHITE
    r.conn = RunService.RenderStepped:Connect(function()
        local ok, err = pcall(frame, r)
        if not ok and not r.warned then
            r.warned = true
            warn("[FinalClimbFX] " .. tostring(err))
        end
    end)
end

function Climb.armed()
    local r = run
    if not r or r.armedAt then return end
    r.armedAt = true
    mark(r, GOLD, "머리로 점프!")
    Sfx.play("levelUp", 1, 0.9)
end

return Climb