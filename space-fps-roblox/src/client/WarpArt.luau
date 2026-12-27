--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — WarpArt (ModuleScript, Client)
--  원본 웹의 워프 컷신 warpDraw (index.html:36257) 를 화면 그림(2D)으로 옮긴 것
--    깊은 우주 + 성운 → 터널 고리 → 별빛 속도선 → 뒤에서 본 전투기(쌍발 엔진) → 스치는 속도선
--    좌표와 색은 원본 그대로 쓰고, 다각형은 가는 가로 띠를 쌓아 만든다.
--    WarpArt.show(accent) → WarpArt.step(t, k, dt) 를 매 프레임 → WarpArt.hide()
-- ============================================================================
local Players = game:GetService("Players")

local WarpArt = {}
local S = 200 -- 원본 단위 1 = 200px, 화면 크기에는 UIScale 로 맞춘다
local STARS, RINGS, LINES = 120, 9, 10

local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_Warp"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 55 -- 검은 띠·제목(60) 아래, 다른 화면 위
gui.Enabled = false
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

local rgb = Color3.fromRGB
local function frame(parent, name, color, tr, z)
    local f = Instance.new("Frame")
    f.Name = name
    f.AnchorPoint = Vector2.new(0.5, 0.5)
    f.BackgroundColor3 = color
    f.BackgroundTransparency = tr or 0
    f.BorderSizePixel = 0
    f.ZIndex = z or 1
    f.Parent = parent
    return f
end
local function round(f)
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(1, 0)
    c.Parent = f
end
local function gradient(f, colors, trans, rot)
    local g = Instance.new("UIGradient")
    if colors then
        local keys = {}
        for i, c in ipairs(colors) do keys[i] = ColorSequenceKeypoint.new(c[1], c[2]) end
        g.Color = ColorSequence.new(keys)
    end
    if trans then
        local keys = {}
        for i, c in ipairs(trans) do keys[i] = NumberSequenceKeypoint.new(c[1], c[2]) end
        g.Transparency = NumberSequence.new(keys)
    end
    g.Rotation = rot or 0
    g.Parent = f
    return g
end

-- ── 배경 ─────────────────────────────────────────────────────────────────────
local back = frame(gui, "Back", Color3.new(1, 1, 1), 0, 1)
back.Size = UDim2.fromScale(1, 1)
back.Position = UDim2.fromScale(0.5, 0.5)
back.ClipsDescendants = true
back.Active = true
gradient(back, { { 0, rgb(4, 5, 13) }, { 0.48, rgb(10, 6, 32) }, { 1, rgb(2, 3, 10) } }, nil, 90)

local function nebula(x, y, size, color) -- 겹친 원으로 번지는 빛
    for i = 1, 14 do
        local f = frame(back, "Nebula", color, 0.972, 1)
        f.SizeConstraint = Enum.SizeConstraint.RelativeXX
        f.Size = UDim2.fromScale(size * i / 14, size * i / 14)
        f.Position = UDim2.fromScale(0.5 + x, 0.5 + y)
        round(f)
    end
end
nebula(-0.19, -0.17, 1.0, rgb(150, 80, 240))
nebula(0.23, 0.2, 0.9, rgb(30, 170, 240))

local rings = {}
for i = 1, RINGS do
    local f = frame(back, "Ring", Color3.new(), 1, 2)
    round(f)
    local st = Instance.new("UIStroke")
    st.Color = i % 2 == 0 and rgb(120, 205, 255) or rgb(190, 130, 255)
    st.Parent = f
    rings[i] = { f = f, st = st }
end

local rng = Random.new()
local stars = {}
local function reset(st, far)
    st.a = rng:NextNumber(0, math.pi * 2)
    st.r = far and rng:NextNumber(0.02, 0.6) or rng:NextNumber(0.004, 0.02)
    st.z = rng:NextNumber(0.6, 1.5)
end
for i = 1, STARS do
    local blue = rng:NextNumber() < 0.28
    local f = frame(back, "Star", blue and rgb(190, 233, 255) or Color3.new(1, 1, 1), 0, 3)
    gradient(f, nil, { { 0, 1 }, { 0.6, 0.25 }, { 1, 0 } })
    local st = { f = f }
    reset(st, true)
    stars[i] = st
end
local lines = {}
for i = 1, LINES do
    lines[i] = frame(back, "Near", rgb(170, 225, 255), 0.8, 7)
end

-- ── 전투기 ───────────────────────────────────────────────────────────────────
local ship = Instance.new("Frame")
ship.Name = "Ship"
ship.AnchorPoint = Vector2.new(0.5, 0.5)
ship.Size = UDim2.fromOffset(S * 2, S * 3)
ship.BackgroundTransparency = 1
ship.ZIndex = 5
ship.Parent = back
local zoom = Instance.new("UIScale")
zoom.Parent = ship

local function at(f, x, y, w, h)
    f.Position = UDim2.new(0.5, x * S, 0.5, y * S)
    f.Size = UDim2.fromOffset(w * S, h * S)
    return f
end
-- y0~y1 을 가로 띠로 채운다: span(y) → 왼쪽 x, 오른쪽 x / tint(k) → 색
local function fill(y0, y1, n, span, tint, z)
    local h = (y1 - y0) / n
    for i = 1, n do
        local k = (i - 0.5) / n
        local y = y0 + (y1 - y0) * k
        local a, b = span(y)
        at(frame(ship, "Hull", tint(k), 0, z), (a + b) / 2, y, b - a, h * 1.4)
    end
end
local function ramp(stops)
    return function(k)
        for i = 2, #stops do
            local a, b = stops[i - 1], stops[i]
            if k <= b[1] then return a[2]:Lerp(b[2], (k - a[1]) / (b[1] - a[1])) end
        end
        return stops[#stops][2]
    end
end
local function stroke(x1, y1, x2, y2, w, color, tr, z)
    local f = at(frame(ship, "Line", color, tr, z), (x1 + x2) / 2, (y1 + y2) / 2, math.sqrt((x2 - x1) ^ 2 + (y2 - y1) ^ 2), w)
    f.Rotation = math.deg(math.atan2(y2 - y1, x2 - x1))
    return f
end
local function mix(a, b, k) return a + (b - a) * math.clamp(k, 0, 1) end

-- 동체 옆선: 원본 bezierCurveTo 를 표로 만들어 둔다
local side = {}
for i = 0, 40 do
    local t = i / 40
    local u = 1 - t
    side[#side + 1] = {
        3 * u * u * t * 0.1 + 3 * u * t * t * 0.16 + t ^ 3 * 0.15,
        u ^ 3 * -0.62 + 3 * u * u * t * -0.5 + 3 * u * t * t * -0.16 + t ^ 3 * 0.12,
    }
end
local function halfWidth(y)
    if y >= 0.3 then return mix(0.3, 0.24, (y - 0.3) / 0.12) end
    if y >= 0.12 then return mix(0.15, 0.3, (y - 0.12) / 0.18) end
    for i = 2, #side do
        local a, b = side[i - 1], side[i]
        if y <= b[2] then return mix(a[1], b[1], (y - a[2]) / math.max(1e-6, b[2] - a[2])) end
    end
    return 0.15
end

-- 엔진 불꽃 (동체 뒤)
local flames = {}
for _, sg in ipairs({ -1, 1 }) do
    for _, d in ipairs({
        { w = 0.3, len = 1.25, tr = 0.72, c = rgb(110, 90, 255) },
        { w = 0.2, len = 1, tr = 0.15, c = rgb(110, 205, 255) },
        { w = 0.09, len = 0.66, tr = 0, c = Color3.new(1, 1, 1) },
    }) do
        local f = frame(ship, "Flame", d.c, 0, 5)
        f.AnchorPoint = Vector2.new(0.5, 0)
        at(f, sg * 0.27, 0.4, d.w, 1)
        round(f)
        gradient(f, nil, { { 0, d.tr }, { 0.35, d.tr + (1 - d.tr) * 0.3 }, { 0.75, 0.85 }, { 1, 1 } }, 90)
        flames[#flames + 1] = { f = f, d = d }
    end
end
-- 날개
local wingTint = ramp({ { 0, rgb(58, 80, 112) }, { 0.6, rgb(30, 42, 64) }, { 1, rgb(16, 24, 42) } })
for _, sg in ipairs({ -1, 1 }) do
    fill(-0.12, 0.42, 34, function(y)
        local outer = y < 0.3 and mix(0.1, 0.72, (y + 0.12) / 0.42) or mix(0.72, 0.6, (y - 0.3) / 0.12)
        local inner = y < 0.24 and 0.09 or mix(0.09, 0.6, (y - 0.24) / 0.18)
        if sg > 0 then return inner, outer end
        return -outer, -inner
    end, wingTint, 6)
    stroke(sg * 0.14, -0.08, sg * 0.66, 0.31, 0.018, rgb(90, 220, 255), 0.1, 7)
    stroke(sg * 0.2, 0.1, sg * 0.56, 0.36, 0.008, rgb(120, 160, 200), 0.5, 7)
    local tip = at(frame(ship, "Tip", sg > 0 and rgb(255, 80, 110) or rgb(90, 255, 180), 0, 8), sg * 0.68, 0.33, 0.045, 0.045)
    round(tip)
end
-- 동체 · 외곽 발광 · 능선
fill(-0.62, 0.42, 58, function(y)
    local w = math.max(0.006, halfWidth(y))
    return -w, w
end, ramp({ { 0, rgb(160, 194, 222) }, { 0.24, rgb(88, 116, 146) }, { 0.62, rgb(44, 60, 84) }, { 1, rgb(20, 30, 46) } }), 8)
for _, sg in ipairs({ -1, 1 }) do
    for i = 5, #side, 4 do
        stroke(sg * side[i - 4][1], side[i - 4][2], sg * side[i][1], side[i][2], 0.013, rgb(120, 225, 255), 0.2, 9)
    end
    stroke(sg * 0.15, 0.12, sg * 0.3, 0.3, 0.013, rgb(120, 225, 255), 0.45, 9)
    stroke(sg * 0.07, -0.02, sg * 0.1, 0.36, 0.008, rgb(150, 190, 225), 0.6, 9)
end
stroke(0, -0.55, 0, 0.34, 0.01, rgb(190, 225, 255), 0.45, 9)
-- 조종석
for i, d in ipairs({ { 1, 0.75, rgb(60, 130, 220) }, { 0.72, 0.4, rgb(90, 200, 255) }, { 0.4, 0.05, rgb(225, 250, 255) } }) do
    round(at(frame(ship, "Canopy", d[3], d[2], 9 + i), 0, -0.16, 0.2 * d[1], 0.36 * d[1]))
end
-- 노즐
local cores = {}
for _, sg in ipairs({ -1, 1 }) do
    local n = at(frame(ship, "Nozzle", Color3.new(1, 1, 1), 0, 10), sg * 0.27, 0.4, 0.18, 0.1)
    round(n)
    gradient(n, { { 0, rgb(12, 18, 32) }, { 0.5, rgb(127, 150, 176) }, { 1, rgb(12, 18, 32) } })
    local c = at(frame(ship, "Core", rgb(170, 244, 255), 0, 11), sg * 0.27, 0.4, 0.11, 0.058)
    round(c)
    cores[#cores + 1] = c
end
-- 실드
local halo = at(frame(ship, "Halo", Color3.new(), 1, 12), 0, -0.05, 1.6, 1.6)
round(halo)
local haloStroke = Instance.new("UIStroke")
haloStroke.Color = rgb(140, 230, 255)
haloStroke.Thickness = 5
haloStroke.Transparency = 0.86
haloStroke.Parent = halo

function WarpArt.show()
    for _, st in ipairs(stars) do reset(st, true) end
    gui.Enabled = true
    WarpArt.step(0, 0, 1 / 60)
end
function WarpArt.hide() gui.Enabled = false end

-- t: 시작 뒤 초 · k: 진행도 0~1
function WarpArt.step(t, k, dt)
    local size = back.AbsoluteSize
    local w, h = size.X, size.Y
    local R = math.max(w, h)
    local cx, cy = w / 2, h / 2
    local speed = 1 + t * 2.4
    for i, ring in ipairs(rings) do
        local ph = (t * 0.55 * (1 + t * 0.5) + i / RINGS) % 1
        local d = ph ^ 2.1 * R * 2.1
        ring.f.Size = UDim2.fromOffset(d, d)
        ring.f.Position = UDim2.fromOffset(cx, cy)
        ring.st.Thickness = 1.2 + ph * 7
        ring.st.Transparency = 1 - 0.3 * (1 - ph)
    end
    for _, st in ipairs(stars) do
        local prev = st.r
        st.r *= (1 + 0.042 * speed * st.z) ^ (dt * 60)
        if st.r > 0.74 then
            reset(st, false)
            prev = st.r
        end
        local c, s = math.cos(st.a), math.sin(st.a) * 0.9
        local r1, r2 = prev * 0.97 * R, st.r * R
        local len = math.max(2, (r2 - r1) * math.sqrt(c * c + s * s))
        local mid = (r1 + r2) / 2
        st.f.Position = UDim2.fromOffset(cx + c * mid, cy + s * mid)
        st.f.Size = UDim2.fromOffset(len, math.min(3.4, 0.8 + r2 / 150))
        st.f.Rotation = math.deg(math.atan2(s, c))
        st.f.BackgroundTransparency = 1 - math.min(1, r2 / 220 + 0.16)
    end
    for i, f in ipairs(lines) do
        local a = i / LINES * math.pi * 2 + t * 1.6
        local ph = (t * 1.3 + i * 0.37) % 1
        local r1 = R * (0.2 + ph * 0.55)
        local r2 = r1 * 0.72
        local c, s = math.cos(a), math.sin(a) * 0.8
        f.Position = UDim2.fromOffset(cx + c * (r1 + r2) / 2, cy + s * (r1 + r2) / 2)
        f.Size = UDim2.fromOffset((r1 - r2) * math.sqrt(c * c + s * s), 2)
        f.Rotation = math.deg(math.atan2(s, c))
        f.BackgroundTransparency = 1 - 0.2 * (1 - ph)
    end
    -- 전투기: 화면 앞쪽 아래에서 날아들어 가운데에 자리 잡고, 끝에는 저 멀리 빨려 들어간다
    local come = 1 - (1 - math.clamp(t / 0.9, 0, 1)) ^ 3
    local go = math.clamp((k - 0.8) / 0.2, 0, 1) ^ 2.4
    local unit = math.min(w, h) * 0.215
    zoom.Scale = unit / S * (1 + (1 - come) * 2.4) * (1 - go * 0.9)
    ship.Position = UDim2.fromOffset(cx + (1 - come) * w * 0.16, cy + h * 0.07 * (1 - go) + (1 - come) * h * 0.75 + math.sin(t * 2.4) * unit * 0.05)
    ship.Rotation = math.deg(math.sin(t * 1.9) * 0.06 + math.sin(t * 4.7) * 0.012) - (1 - come) * 16
    local flick = 0.82 + math.sin(t * 31) * 0.1 + math.sin(t * 17.3) * 0.08
    local boost = 1.15 + 0.35 * flick + go * 0.8
    for _, fl in ipairs(flames) do
        fl.f.Size = UDim2.fromOffset(fl.d.w * S * (0.92 + flick * 0.1), fl.d.len * boost * S * 0.8)
    end
    for _, c in ipairs(cores) do c.BackgroundTransparency = 0.3 - flick * 0.25 end
end

return WarpArt