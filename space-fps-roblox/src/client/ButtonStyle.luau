--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ButtonStyle (ModuleScript, Client)
--  로비 · 전투 버튼이 함께 쓰는 모양: 어두운 유리 + 빛나는 테두리 + 도형으로 그린 아이콘 + 눌림 반응
--    ButtonStyle.glass(button, accent, round) · ButtonStyle.icon(parent, kind, px, color, z)
--    ButtonStyle.face(button, kind, label, iconPx, textPx) — 아이콘과 작은 글씨를 한 번에
-- ============================================================================
local TweenService = game:GetService("TweenService")

local ButtonStyle = {}
ButtonStyle.GLASS = Color3.fromRGB(12, 20, 36)
local WHITE = Color3.new(1, 1, 1)

local function corner(f, r)
    local c = f:FindFirstChildOfClass("UICorner") or Instance.new("UICorner")
    c.CornerRadius = r
    c.Parent = f
end

local function tween(o, sec, props)
    TweenService:Create(o, TweenInfo.new(sec, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props):Play()
end

function ButtonStyle.glass(b, accent, round)
    b.AutoButtonColor = false
    b.BackgroundColor3 = ButtonStyle.GLASS
    b.BackgroundTransparency = 0.22
    corner(b, round or UDim.new(0, 16))
    local edge = Instance.new("UIStroke")
    edge.Name = "Edge"
    edge.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
    edge.Color = accent
    edge.Thickness = 1.8
    edge.Transparency = 0.25
    edge.Parent = b
    local fade = Instance.new("UIGradient") -- 위는 밝고 아래로 갈수록 어두운 테두리
    fade.Color = ColorSequence.new(WHITE, Color3.fromRGB(120, 120, 120))
    fade.Rotation = 90
    fade.Parent = edge
    local shine = Instance.new("Frame") -- 강조색이 위에서 비치는 유리 빛
    shine.Name = "Shine"
    shine.Size = UDim2.fromScale(1, 1)
    shine.BackgroundColor3 = accent
    shine.BorderSizePixel = 0
    shine.ZIndex = b.ZIndex
    shine.Parent = b
    corner(shine, round or UDim.new(0, 16))
    local glow = Instance.new("UIGradient")
    glow.Rotation = 90
    glow.Transparency = NumberSequence.new({
        NumberSequenceKeypoint.new(0, 0.62), NumberSequenceKeypoint.new(0.5, 0.9), NumberSequenceKeypoint.new(1, 0.8),
    })
    glow.Parent = shine

    local scale = Instance.new("UIScale")
    scale.Parent = b
    local over, down = false, false
    local function show()
        tween(scale, 0.09, { Scale = down and 0.91 or (over and 1.05 or 1) })
        tween(edge, 0.09, { Transparency = (down or over) and 0 or 0.25, Thickness = down and 3 or 1.8 })
    end
    b.MouseEnter:Connect(function() over = true show() end)
    b.MouseLeave:Connect(function() over, down = false, false show() end)
    b.InputBegan:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch or inp.UserInputType == Enum.UserInputType.MouseButton1 then
            down = true
            show()
        end
    end)
    b.InputEnded:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch or inp.UserInputType == Enum.UserInputType.MouseButton1 then
            down = false
            if inp.UserInputType == Enum.UserInputType.Touch then over = false end
            show()
        end
    end)
    b:GetPropertyChangedSignal("Visible"):Connect(function() -- 누른 채 사라졌다 나타나도 작아진 채로 남지 않게
        over, down = false, false
        show()
    end)
    return edge
end

-- 단색 버튼에 입체감을 더한다: 위쪽 유리 광택 + 아래쪽 그늘 + 위가 밝은 테두리 (바탕색은 부르는 쪽이 정한다)
function ButtonStyle.rich(b, edge, radius)
    local function layer(name, color, size, pos, tr)
        local f = Instance.new("Frame")
        f.Name, f.BackgroundColor3, f.BorderSizePixel, f.Size, f.Position, f.ZIndex = name, color, 0, size, pos, b.ZIndex
        f.Parent = b
        corner(f, UDim.new(0, math.max(2, radius - 2)))
        local g = Instance.new("UIGradient")
        g.Rotation, g.Transparency = 90, tr
        g.Parent = f
    end
    layer("Gloss", WHITE, UDim2.new(1, -4, 0.5, -2), UDim2.fromOffset(2, 2), NumberSequence.new(0.74, 0.96))
    layer("Depth", Color3.new(0, 0, 0), UDim2.new(1, -2, 0.45, 0), UDim2.new(0, 1, 0.55, -1), NumberSequence.new(1, 0.62))
    if edge then
        local g = Instance.new("UIGradient")
        g.Rotation, g.Color = 90, ColorSequence.new(WHITE, Color3.fromRGB(110, 120, 140))
        g.Parent = edge
    end
end

-- 단색 버튼 한 번에: 입체 테두리 + 광택 + 올림 · 눌림 반응
function ButtonStyle.action(b, accent, radius)
    b.AutoButtonColor = false
    local edge = Instance.new("UIStroke")
    edge.Name, edge.ApplyStrokeMode, edge.Color, edge.Thickness, edge.Transparency = "Edge", Enum.ApplyStrokeMode.Border, accent, 1.6, 0.35
    edge.Parent = b
    ButtonStyle.rich(b, edge, radius)
    local scale = Instance.new("UIScale")
    scale.Parent = b
    b.MouseEnter:Connect(function() tween(scale, 0.1, { Scale = 1.04 }) tween(edge, 0.1, { Transparency = 0 }) end)
    b.MouseLeave:Connect(function() tween(scale, 0.12, { Scale = 1 }) tween(edge, 0.12, { Transparency = 0.35 }) end)
    b.Activated:Connect(function()
        scale.Scale = 0.94
        tween(scale, 0.14, { Scale = 1 })
    end)
end

-- ── 아이콘 ───────────────────────────────────────────────────────────────────
local function pen(holder, px, color, z)
    local p = {}
    function p.rect(x, y, w, h, rot, r, c)
        local f = Instance.new("Frame")
        f.AnchorPoint = Vector2.new(0.5, 0.5)
        f.Position = UDim2.fromScale(x, y)
        f.Size = UDim2.fromScale(w, h)
        f.Rotation = rot or 0
        f.BackgroundColor3 = c or color
        f.BorderSizePixel = 0
        f.ZIndex = z
        f.Parent = holder
        if r then corner(f, UDim.new(r, 0)) end
        return f
    end
    function p.ring(x, y, d, thick, r)
        local f = p.rect(x, y, d, d, 0, r or 0.5)
        f.BackgroundTransparency = 1
        local st = Instance.new("UIStroke")
        st.Color = color
        st.Thickness = thick * px
        st.Parent = f
        return f, st
    end
    -- 꺾쇠 (dir 1 = 오른쪽, -1 = 왼쪽)
    function p.arrow(x, y, size, dir, thick)
        for _, side in ipairs({ -1, 1 }) do
            p.rect(x, y + side * size * 0.32, size, thick, side * dir * -45, 0.5)
        end
    end
    return p
end

local DRAW = {
    run = function(p) -- 달리는 사람
        p.rect(0.64, 0.14, 0.2, 0.2, 0, 0.5)
        p.rect(0.52, 0.42, 0.17, 0.42, 18, 0.4)
        p.rect(0.72, 0.42, 0.3, 0.1, 25, 0.5)
        p.rect(0.34, 0.38, 0.32, 0.1, -28, 0.5)
        p.rect(0.6, 0.68, 0.36, 0.12, 38, 0.5)
        p.rect(0.68, 0.86, 0.1, 0.24, 14, 0.5)
        p.rect(0.36, 0.74, 0.38, 0.12, -38, 0.5)
        p.rect(0.14, 0.86, 0.22, 0.1, 0, 0.5)
    end,
    down = function(p)
        for i = 0, 1 do
            for _, side in ipairs({ -1, 1 }) do p.rect(0.5 + side * 0.16, 0.36 + i * 0.3, 0.5, 0.13, side * -45, 0.5) end
        end
    end,
    gunup = function(p) -- 탄환 + 위로 오르는 꺾쇠
        p.rect(0.34, 0.33, 0.32, 0.5, 0, 0.5)
        p.rect(0.34, 0.53, 0.32, 0.38, 0)
        p.rect(0.34, 0.84, 0.42, 0.12, 0, 0.3)
        p.rect(0.34, 0.45, 0.32, 0.05, 0, nil, ButtonStyle.GLASS)
        for i = 0, 1 do
            for _, side in ipairs({ -1, 1 }) do p.rect(0.77 + side * 0.09, 0.36 + i * 0.26, 0.29, 0.1, side * 45, 0.5) end
        end
    end,
    heart = function(p) -- 하트 + 십자
        p.rect(0.5, 0.55, 0.5, 0.5, 45, 0.08)
        p.rect(0.323, 0.373, 0.5, 0.5, 0, 0.5)
        p.rect(0.677, 0.373, 0.5, 0.5, 0, 0.5)
        p.rect(0.5, 0.48, 0.34, 0.11, 0, 0.2, ButtonStyle.GLASS)
        p.rect(0.5, 0.48, 0.11, 0.34, 0, 0.2, ButtonStyle.GLASS)
    end,
    shop = function(p)
        p.ring(0.5, 0.36, 0.28, 0.08)
        p.rect(0.5, 0.64, 0.72, 0.56, 0, 0.18)
        p.rect(0.36, 0.52, 0.08, 0.08, 0, 0.5, ButtonStyle.GLASS)
        p.rect(0.64, 0.52, 0.08, 0.08, 0, 0.5, ButtonStyle.GLASS)
    end,
    wardrobe = function(p)
        p.rect(0.2, 0.36, 0.36, 0.24, -40, 0.15)
        p.rect(0.8, 0.36, 0.36, 0.24, 40, 0.15)
        p.rect(0.5, 0.57, 0.48, 0.68, 0, 0.12)
        p.rect(0.5, 0.21, 0.24, 0.2, 0, 0.5, ButtonStyle.GLASS)
    end,
    missions = function(p)
        p.rect(0.5, 0.54, 0.7, 0.82, 0, 0.12)
        p.rect(0.5, 0.13, 0.34, 0.14, 0, 0.3)
        for i = 0, 2 do
            p.rect(0.3, 0.36 + i * 0.2, 0.09, 0.09, 0, 0.5, ButtonStyle.GLASS)
            p.rect(0.58, 0.36 + i * 0.2, 0.32, 0.07, 0, 0.5, ButtonStyle.GLASS)
        end
    end,
    settings = function(p)
        for i = 0, 3 do p.rect(0.5, 0.5, 0.2, 0.96, i * 45, 0.12) end
        p.rect(0.5, 0.5, 0.7, 0.7, 0, 0.5)
        p.rect(0.5, 0.5, 0.3, 0.3, 0, 0.5, ButtonStyle.GLASS)
    end,
    fire = function(p, holder)
        holder.Rotation = 38 -- 기울어진 탄환
        p.rect(0.5, 0.3, 0.36, 0.52, 0, 0.5)
        p.rect(0.5, 0.52, 0.36, 0.42, 0)
        p.rect(0.5, 0.84, 0.46, 0.12, 0, 0.3)
        p.rect(0.5, 0.42, 0.36, 0.05, 0, nil, Color3.fromRGB(120, 20, 34))
    end,
    slide = function(p)
        for i = 0, 2 do p.arrow(0.3 + i * 0.24, 0.5, 0.46, 1, 0.12) end
    end,
    ads = function(p)
        p.ring(0.5, 0.5, 0.64, 0.08)
        for _, a in ipairs({ 0, 90 }) do
            local r = math.rad(a)
            for _, side in ipairs({ -1, 1 }) do
                p.rect(0.5 + math.cos(r) * 0.36 * side, 0.5 + math.sin(r) * 0.36 * side, 0.26, 0.08, a)
            end
        end
        p.rect(0.5, 0.5, 0.12, 0.12, 0, 0.5)
    end,
    reload = function(p)
        local _, st = p.ring(0.5, 0.5, 0.62, 0.11)
        local g = Instance.new("UIGradient") -- 끊어진 고리
        g.Rotation = 45
        g.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.72, 0), NumberSequenceKeypoint.new(0.8, 1), NumberSequenceKeypoint.new(1, 1) })
        g.Parent = st
        p.rect(0.86, 0.36, 0.3, 0.12, 45, 0.5)
        p.rect(0.86, 0.36, 0.12, 0.3, 45, 0.5)
    end,
    swap = function(p)
        p.rect(0.44, 0.32, 0.66, 0.11, 0, 0.5)
        p.arrow(0.76, 0.32, 0.3, 1, 0.11)
        p.rect(0.56, 0.7, 0.66, 0.11, 0, 0.5)
        p.arrow(0.24, 0.7, 0.3, -1, 0.11)
    end,
}

function ButtonStyle.icon(parent, kind, px, color, z)
    local holder = Instance.new("Frame")
    holder.Name = "Icon"
    holder.AnchorPoint = Vector2.new(0.5, 0.5)
    holder.Size = UDim2.fromOffset(px, px)
    holder.BackgroundTransparency = 1
    holder.ZIndex = z
    holder.Parent = parent
    DRAW[kind](pen(holder, px, color, z), holder)
    return holder
end

function ButtonStyle.face(b, kind, label, iconPx, textPx)
    b.Text = ""
    local icon = ButtonStyle.icon(b, kind, iconPx, Color3.fromRGB(240, 248, 255), b.ZIndex + 1)
    icon.Position = UDim2.fromScale(0.5, label and 0.4 or 0.5)
    if not label then return end
    local l = Instance.new("TextLabel")
    l.Name = "Caption"
    l.AnchorPoint = Vector2.new(0.5, 1)
    l.Position = UDim2.new(0.5, 0, 0.93, 0)
    l.Size = UDim2.new(1, -4, 0, textPx + 4)
    l.BackgroundTransparency = 1
    l.Font = Enum.Font.GothamBold
    l.TextSize = textPx
    l.TextColor3 = Color3.fromRGB(225, 238, 250)
    l.Text = label
    l.ZIndex = b.ZIndex + 1
    l.Parent = b
end

return ButtonStyle