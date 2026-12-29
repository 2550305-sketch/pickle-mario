--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ResultScene (ModuleScript, Client)
--  판이 끝났을 때의 결과 화면
--    졌을 때  : 빨간 뼈가 오른쪽 위 → 왼쪽 위에서 내려와 엇갈리고, 두개골이 위에서 떨어진다
--    이겼을 때: 파란 날개가 양쪽으로 펼쳐지고 가운데 별이 빛난다
--    그 밑으로 결과 목록이 한 줄씩 펼쳐지고, 다 펼쳐진 뒤에 버튼이 나온다
--    ResultScene.build(parent) → panel, leaveBtn, againBtn
--    ResultScene.play(ev, canAgain)  (ev = ModeEvent "result": title · victory · reason · lines)
--  그림은 모두 UI 도형이다. 숫자는 서버가 보낸 것을 그대로 보여 준다.
-- ============================================================================
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Sfx = require(script.Parent:WaitForChild("SoundController"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))

local ResultScene = {}
local W, EMBLEM_H, ROW_H = 600, 190, 36
local LOSE = { main = Color3.fromRGB(232, 40, 56), dark = Color3.fromRGB(110, 8, 20), light = Color3.fromRGB(255, 120, 126), dim = Color3.fromRGB(26, 2, 6), row = Color3.fromRGB(50, 12, 20) }
local WIN = { main = Color3.fromRGB(46, 150, 255), dark = Color3.fromRGB(10, 52, 130), light = Color3.fromRGB(184, 238, 255), dim = Color3.fromRGB(2, 12, 30), row = Color3.fromRGB(12, 36, 66) }
local panel, dim, box, scale, title, titleEdge, list, leaveBtn, againBtn
local conn, art = nil, nil

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end
local function shape(parent, x, y, w, h, color, z, round) -- 가운데 기준 도형
    local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, x, 0.5, y), Size = UDim2.fromOffset(w, h), BackgroundColor3 = color, BorderSizePixel = 0, ZIndex = z }, parent)
    if round then make("UICorner", { CornerRadius = UDim.new(0, round) }, f) end
    return f
end
local function holder(parent, w, h)
    return make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(w, h), BackgroundTransparency = 1 }, parent)
end
local function outCubic(u) return 1 - (1 - u) ^ 3 end
local function outBack(u) return 1 + 2.7 * (u - 1) ^ 3 + 1.7 * (u - 1) ^ 2 end
local function part(t, from, len) return math.clamp((t - from) / len, 0, 1) end

-- ── 빨간 뼈 두 개 + 두개골 ─────────────────────────────────────────────────────
local function buildBone(parent)
    local b = holder(parent, 330, 60)
    for pass = 1, 2 do -- 1 = 어두운 테두리, 2 = 뼈
        local g, color = pass == 1 and 5 or 0, pass == 1 and LOSE.dark or LOSE.main
        shape(b, 0, 0, 250 + g, 22 + g, color, 21 + pass, 12)
        for _, sx in ipairs({ -1, 1 }) do
            for _, sy in ipairs({ -1, 1 }) do shape(b, sx * 126, sy * 13, 38 + g, 38 + g, color, 21 + pass, 22) end
        end
    end
    shape(b, 0, -5, 220, 5, LOSE.light, 24, 3).BackgroundTransparency = 0.35
    return b
end
local function buildLose(root)
    local a, b = buildBone(root), buildBone(root)
    local s = holder(root, 150, 160)
    for pass = 1, 2 do
        local g, color = pass == 1 and 7 or 0, pass == 1 and LOSE.dark or Color3.fromRGB(255, 92, 100)
        shape(s, 0, -16, 124 + g, 106 + g, color, 24 + pass, 54)
        shape(s, 0, 42, 72 + g, 44 + g, color, 24 + pass, 12)
    end
    for _, sx in ipairs({ -1, 1 }) do
        shape(s, sx * 27, -8, 36, 38, Color3.fromRGB(38, 2, 8), 27, 18)
        shape(s, sx * 27, -6, 10, 10, Color3.fromRGB(255, 214, 120), 28, 5)
        shape(s, sx * 14, 50, 4, 26, LOSE.dark, 27, 2)
    end
    shape(s, 0, 22, 13, 13, Color3.fromRGB(38, 2, 8), 27, 3).Rotation = 45
    shape(s, 0, 50, 4, 26, LOSE.dark, 27, 2)
    local shine = shape(s, -32, -50, 30, 10, Color3.fromRGB(255, 190, 194), 27, 5)
    shine.Rotation, shine.BackgroundTransparency = -28, 0.35
    local hit = 0
    return function(t)
        for i, bone in ipairs({ a, b }) do -- 1 = 오른쪽 위에서, 2 = 왼쪽 위에서
            local side = i == 1 and 1 or -1
            local u = part(t, 0.1 + (i - 1) * 0.36, 0.34)
            local far = 1 - u * u
            bone.Position = UDim2.new(0.5, side * 900 * far, 0.5, 14 - 620 * far)
            bone.Rotation = side * (-30 + 90 * far)
        end
        local u = part(t, 0.86, 0.3)
        s.Position = UDim2.new(0.5, 0, 0.5, -700 * (1 - u * u))
        local n = t > 1.16 and 3 or (t > 0.8 and 2 or (t > 0.44 and 1 or 0))
        if n > hit then
            hit = n
            if n == 3 then Sfx.play("explosion", 0.55, 0.8) else Sfx.play("land", 2.6, 1.1) end
        end
        -- 부딪힐 때마다 떨린다
        local since = n == 3 and t - 1.16 or (n == 2 and t - 0.8 or (n == 1 and t - 0.44 or 1))
        local k = math.max(0, 1 - since / 0.28) * (n == 3 and 14 or 7)
        root.Position = UDim2.new(0.5, math.sin(t * 90) * k, 0, math.cos(t * 77) * k)
        s.Rotation = math.sin(t * 1.6) * 2 * part(t, 1.5, 0.5)
    end, 1.2
end

-- ── 파란 날개 + 별 ────────────────────────────────────────────────────────────
local function buildWin(root)
    local rays = {}
    for i = 1, 10 do
        local f = shape(root, 0, 0, 26, 420, WIN.light, 21)
        make("UIGradient", { Rotation = 90, Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.5, 0.82), NumberSequenceKeypoint.new(1, 1) }) }, f)
        rays[i] = f
    end
    local feathers = {}
    for _, side in ipairs({ -1, 1 }) do
        for layer, spec in ipairs({ { 7, 250, 26, -24, 11 }, { 6, 165, 24, -18, 13 }, { 5, 95, 22, -10, 14 } }) do -- 장수 · 길이 · 두께 · 맨 위 각도 · 간격
            for i = 1, spec[1] do
                local color = layer == 1 and WIN.main or (layer == 2 and Color3.fromRGB(104, 194, 255) or WIN.light)
                local f = shape(root, 0, 0, spec[2], spec[3], color, 21 + layer, 13)
                make("UIStroke", { Color = WIN.dark, Thickness = 2, Transparency = 0.25 }, f)
                make("UIGradient", { Rotation = side == 1 and 0 or 180, Color = ColorSequence.new(Color3.fromRGB(150, 180, 225), Color3.new(1, 1, 1)) }, f)
                feathers[#feathers + 1] = { f = f, side = side, len = spec[2] * (1 - (i - 1) * 0.085), h = spec[3], ang = spec[4] + (i - 1) * spec[5], delay = (i - 1) * 0.03 + (3 - layer) * 0.05 }
            end
        end
    end
    local gem = holder(root, 120, 120)
    shape(gem, 0, 0, 78, 78, WIN.dark, 25, 12).Rotation = 45
    shape(gem, 0, 0, 66, 66, WIN.main, 26, 10).Rotation = 45
    make("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.48), Size = UDim2.fromOffset(80, 80), BackgroundTransparency = 1, Font = Enum.Font.GothamBlack, Text = "★", TextSize = 52, TextColor3 = Color3.new(1, 1, 1), ZIndex = 27 }, gem)
    local gemScale = make("UIScale", { Scale = 0.01 }, gem)
    local played = false
    return function(t)
        if not played and t > 0.25 then
            played = true
            Sfx.play("levelUp", 0.9)
        end
        gemScale.Scale = math.max(0.01, outBack(part(t, 0.05, 0.35)))
        local flap = math.sin(t * 2.2) * 2.5 * part(t, 1.2, 0.6)
        for _, w in ipairs(feathers) do
            local u = part(t, 0.28 + w.delay, 0.6)
            local open = u <= 0 and 0 or outBack(u)
            local ang = math.rad(80 + (w.ang + flap - 80) * open) -- 접힌 채 아래를 보다가 펼쳐진다
            local len = w.len * (0.25 + 0.75 * math.min(1.05, open))
            local out = 22 + len / 2
            w.f.Size = UDim2.fromOffset(len, w.h)
            w.f.Position = UDim2.new(0.5, w.side * math.cos(ang) * out, 0.5, math.sin(ang) * out)
            w.f.Rotation = w.side * math.deg(ang)
            w.f.Visible = u > 0
        end
        for i, r in ipairs(rays) do
            r.Rotation = i * 18 + t * 14
            r.BackgroundTransparency = 1 - part(t, 0.5, 0.5)
        end
    end, 1.0
end

function ResultScene.build(parent)
    panel = make("Frame", { Name = "ResultPanel", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false, ZIndex = 20 }, parent)
    dim = make("Frame", { Name = "Dim", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(2, 2), Active = true, BorderSizePixel = 0, ZIndex = 20 }, panel)
    box = make("Frame", { Name = "Box", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), BackgroundTransparency = 1, ZIndex = 21 }, panel)
    scale = make("UIScale", {}, box)
    title = make("TextLabel", { Name = "RpTitle", Position = UDim2.fromOffset(0, EMBLEM_H + 4), Size = UDim2.new(1, 0, 0, 42), BackgroundTransparency = 1, Font = Enum.Font.GothamBlack, TextSize = 34, TextColor3 = Color3.new(1, 1, 1), ZIndex = 29 }, box)
    titleEdge = make("UIStroke", { Thickness = 2.5, Transparency = 0.2 }, title)
    list = make("Frame", { Name = "RpList", Position = UDim2.fromOffset(20, EMBLEM_H + 54), Size = UDim2.new(1, -40, 0, 0), BackgroundTransparency = 1, ClipsDescendants = true, ZIndex = 28 }, box)
    local function button(name, text, color)
        local b = make("TextButton", { Name = name, Text = text, Size = UDim2.fromOffset(210, 48), BackgroundColor3 = color, BorderSizePixel = 0, Font = Enum.Font.GothamBlack, TextSize = 19, TextColor3 = Color3.fromRGB(244, 250, 255), Visible = false, ZIndex = 29 }, box)
        make("UICorner", { CornerRadius = UDim.new(0, 12) }, b)
        ButtonStyle.action(b, Color3.fromRGB(200, 232, 255), 12)
        return b
    end
    leaveBtn = button("RpLeave", "대기실로", Color3.fromRGB(196, 44, 72))
    againBtn = button("RpAgain", "다시 하기", Color3.fromRGB(24, 110, 160))
    panel:GetPropertyChangedSignal("Visible"):Connect(function()
        if not panel.Visible and conn then
            conn:Disconnect()
            conn = nil
        end
    end)
    return panel, leaveBtn, againBtn
end

function ResultScene.play(ev, canAgain)
    if conn then conn:Disconnect() end
    if art then art:Destroy() end
    list:ClearAllChildren()
    local lose = ev.victory ~= true and (ev.reason == "died" or ev.reason == "lose")
    local skin = lose and LOSE or WIN
    local vp = Workspace.CurrentCamera.ViewportSize
    local cols = vp.Y < 520 and 2 or 1 -- 낮은 휴대폰 화면에서는 두 줄로 나눈다
    local lines = ev.lines or {}
    local listH = math.ceil(#lines / cols) * ROW_H
    local height = EMBLEM_H + 54 + listH + 16 + 48
    box.Size = UDim2.fromOffset(W, height)
    scale.Scale = math.min(1.15, vp.X * 0.94 / W, vp.Y * 0.88 / height)
    dim.BackgroundColor3 = skin.dim
    title.Text = tostring(ev.title or "결과")
    title.TextColor3 = skin.light
    titleEdge.Color = skin.dark

    art = make("Frame", { Name = "Emblem", AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0), Size = UDim2.fromOffset(W, EMBLEM_H), BackgroundTransparency = 1, ZIndex = 21 }, box)
    local draw, from = (lose and buildLose or buildWin)(art)
    local rows = {}
    for i, ln in ipairs(lines) do
        local col, row = (i - 1) % cols, (i - 1) // cols
        local f = make("Frame", { Name = "Row" .. i, Size = UDim2.new(1 / cols, cols > 1 and -6 or 0, 0, ROW_H - 4), BackgroundColor3 = skin.row, BorderSizePixel = 0, ZIndex = 28 }, list)
        make("UICorner", { CornerRadius = UDim.new(0, 8) }, f)
        make("Frame", { Size = UDim2.new(0, 4, 1, -10), Position = UDim2.fromOffset(6, 5), BackgroundColor3 = skin.main, BorderSizePixel = 0, ZIndex = 29 }, f)
        local a = make("TextLabel", { Name = "Label", Position = UDim2.fromOffset(20, 0), Size = UDim2.new(0.5, -20, 1, 0), BackgroundTransparency = 1, Font = Enum.Font.GothamBold, Text = tostring(ln.label or ""), TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left, TextColor3 = Color3.fromRGB(200, 214, 230), ZIndex = 29 }, f)
        local b = make("TextLabel", { Name = "Value", Position = UDim2.fromScale(0.36, 0), Size = UDim2.new(0.64, -14, 1, 0), BackgroundTransparency = 1, Font = Enum.Font.GothamBlack, Text = tostring(ln.value or ""), TextSize = 19, TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = Color3.new(1, 1, 1), TextTruncate = Enum.TextTruncate.AtEnd, ZIndex = 29 }, f)
        rows[i] = { f = f, a = a, b = b, x = col / cols, px = col * 6, y = row * ROW_H, at = from + 0.35 + (i - 1) * 0.1, from = (i % 2 == 0 and 1 or -1) * 90 }
    end
    local y = EMBLEM_H + 54 + listH + 16
    leaveBtn.Position = canAgain and UDim2.new(0.5, -220, 0, y) or UDim2.new(0.5, -105, 0, y)
    againBtn.Position = UDim2.new(0.5, 10, 0, y)
    leaveBtn.Visible, againBtn.Visible = false, false
    panel.Visible = true

    local t, shown = 0, 0
    local ready = from + 0.35 + #rows * 0.1 + 0.25
    local function step(dt)
        t += dt
        dim.BackgroundTransparency = 1 - 0.72 * part(t, 0, 0.35)
        draw(t)
        local u = part(t, from, 0.28)
        title.TextTransparency, titleEdge.Transparency = 1 - u, 1 - 0.8 * u
        title.TextSize = 34 * (1.5 - 0.5 * outCubic(u))
        list.Size = UDim2.new(1, -40, 0, listH * outCubic(part(t, from + 0.25, #rows * 0.1 + 0.25)))
        for i, r in ipairs(rows) do
            local k = outCubic(part(t, r.at, 0.24))
            r.f.Position = UDim2.new(r.x, r.px + r.from * (1 - k), 0, r.y)
            r.f.BackgroundTransparency = 1 - 0.75 * k
            r.a.TextTransparency, r.b.TextTransparency = 1 - k, 1 - k
            if i > shown and t >= r.at then
                shown = i
                Sfx.play("click", 1, 0.9 + i * 0.08)
            end
        end
        if t >= ready and not leaveBtn.Visible then
            leaveBtn.Visible, againBtn.Visible = true, canAgain == true
        end
    end
    step(0)
    conn = RunService.RenderStepped:Connect(step)
end

return ResultScene
