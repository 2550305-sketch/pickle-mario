--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ScopeView (ModuleScript, Client)
--  저격 계열(zoom)의 정밀 조준 화면: 둥근 렌즈 · 바깥 어둠 · 십자선과 눈금 · 배율과 거리
--    겨누는 점은 언제나 화면 한가운데(실제 탄착점)에 고정하고, 숨쉬기·반동은 렌즈 테두리만 움직인다.
--    local s = ScopeView.new(playerGui) · s.update(k, { color, kick, zoom, dist })  (k 0 = 숨김)
-- ============================================================================
local ScopeView = {}
local BLACK = Color3.new(0, 0, 0)
local LENS = 0.86 -- 화면 높이에 대한 렌즈 지름

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end

function ScopeView.new(playerGui)
    local gui = make("ScreenGui", { Name = "SpaceFPS_Scope", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = -2, Enabled = false }, playerGui)
    local center, middle = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5)
    local function square(name, size, z)
        local f = make("Frame", { Name = name, AnchorPoint = center, Position = middle, Size = UDim2.fromScale(size, size), BackgroundTransparency = 1, ZIndex = z }, gui)
        make("UIAspectRatioConstraint", { AspectRatio = 1, DominantAxis = Enum.DominantAxis.Height }, f)
        return f
    end
    local function circle(parent, size, thick, color, tr, z)
        local f = make("Frame", { AnchorPoint = center, Position = middle, Size = UDim2.fromScale(size, size), BackgroundTransparency = 1, ZIndex = z }, parent)
        make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, f)
        return make("UIStroke", { Thickness = thick, Color = color, Transparency = tr }, f)
    end
    -- 렌즈 테두리 (숨쉬기·반동으로 움직인다)
    local housing = square("Housing", LENS, 2)
    circle(housing, 1, 1600, BLACK, 0, 2)
    for i = 1, 7 do circle(housing, 1 - i * 0.018, 9, BLACK, 0.3 + i * 0.09, 2) end
    local rim = circle(housing, 0.995, 2, Color3.new(1, 1, 1), 0.45, 3)
    -- 십자선 (고정)
    local reticle = square("Reticle", LENS, 4)
    local tinted = {}
    local function line(x, y, w, h, color, tr) -- 위치는 렌즈 비율, 두께는 px
        return make("Frame", { AnchorPoint = center, Position = UDim2.fromScale(0.5 + x, 0.5 + y), Size = UDim2.new(w[1], w[2], h[1], h[2]), BackgroundColor3 = color, BackgroundTransparency = tr or 0, BorderSizePixel = 0, ZIndex = 4 }, reticle)
    end
    for _, s in ipairs({ -1, 1 }) do
        line(s * 0.36, 0, { 0.27, 0 }, { 0, 4 }, BLACK, 0.05)
        line(s * 0.12, 0, { 0.21, 0 }, { 0, 1 }, BLACK, 0.1)
        line(0, s * 0.36, { 0, 4 }, { 0.27, 0 }, BLACK, 0.05)
        line(0, s * 0.12, { 0, 1 }, { 0.21, 0 }, BLACK, 0.1)
        for i = 1, 4 do
            local long = i % 2 == 0
            line(s * i * 0.05, 0, { 0, 1 }, { 0, long and 13 or 7 }, BLACK, 0.1)
            line(0, s * i * 0.05, { 0, long and 13 or 7 }, { 0, 1 }, BLACK, 0.1)
        end
    end
    local dot = line(0, 0, { 0, 5 }, { 0, 5 }, Color3.fromRGB(255, 60, 70))
    make("UICorner", { CornerRadius = UDim.new(1, 0) }, dot)
    for i = 0, 3 do -- 가운데를 감싸는 빛나는 꺾쇠
        local a = math.rad(45 + i * 90)
        local f = line(math.cos(a) * 0.045, math.sin(a) * 0.045, { 0, 12 }, { 0, 2 }, Color3.new(1, 1, 1), 0.1)
        f.Rotation = 135 + i * 90
        tinted[#tinted + 1] = f
    end
    local function text(name, x, y, align)
        return make("TextLabel", { Name = name, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(x, y), Size = UDim2.fromScale(0.2, 0.045), BackgroundTransparency = 1, Font = Enum.Font.GothamBold,
            TextScaled = true, TextXAlignment = align, TextStrokeTransparency = 0.5, ZIndex = 4, Text = "" }, reticle)
    end
    local zoomText, distText = text("Zoom", 0.28, 0.66, Enum.TextXAlignment.Left), text("Distance", 0.72, 0.66, Enum.TextXAlignment.Right)
    local color = nil

    local s = {}
    function s.update(k, o)
        gui.Enabled = k > 0
        if k <= 0 then return end
        if o.color ~= color then
            color = o.color
            rim.Color = color
            zoomText.TextColor3, distText.TextColor3 = color, color
            for _, f in ipairs(tinted) do f.BackgroundColor3 = color end
        end
        local t = os.clock()
        housing.Position = UDim2.fromScale(0.5 + math.sin(t * 0.9) * 0.0022, 0.5 + math.sin(t * 1.7) * 0.0032 + o.kick * 0.03)
        local size = LENS * (1 + (1 - k) * 0.35 + o.kick * 0.03)
        housing.Size = UDim2.fromScale(size, size)
        local z, d = string.format("×%.1f", o.zoom), o.dist and string.format("%d m", o.dist) or "-- m"
        if zoomText.Text ~= z then zoomText.Text = z end
        if distText.Text ~= d then distText.Text = d end
    end
    return s
end

return ScopeView