--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Crosshair (ModuleScript, Client)
--  무기 계열마다 모양이 다른 조준선 + 명중 표시. 도형은 무기를 바꿀 때만 새로 만들고, 매 프레임에는 위치·색만 바꾼다.
--    local x = Crosshair.new(gui) · x.setStyle(kind, color) · x.update(dt, { gap, ads, hot }) · x.hit(color, killed)
-- ============================================================================
local Crosshair = {}
local WHITE, HOT = Color3.new(1, 1, 1), Color3.fromRGB(255, 84, 92)

-- bars = { 각도(0 = 위, 시계 방향), 길이, 두께, 가운데에서 더 떨어진 거리, 눕힘? } · ring / diamond = 벌어짐에 더하는 크기
local STYLES = {
    rifle = { dot = 3, bars = { { 0, 9, 2, 0 }, { 90, 9, 2, 0 }, { 180, 9, 2, 0 }, { 270, 9, 2, 0 } } },
    smg = { dot = 2, bars = { { 90, 6, 2, 1 }, { 180, 6, 2, 1 }, { 270, 6, 2, 1 }, { 45, 7, 2, 5, true }, { 315, 7, 2, 5, true } } },
    shotgun = { dot = 3, ring = 16, bars = { { 0, 5, 2, 9 }, { 90, 5, 2, 9 }, { 180, 5, 2, 9 }, { 270, 5, 2, 9 } } },
    sniper = { dot = 2, bars = { { 90, 16, 1.5, 3 }, { 180, 16, 1.5, 3 }, { 270, 16, 1.5, 3 }, { 90, 6, 2, 12, true }, { 270, 6, 2, 12, true } } },
    pistol = { dot = 3, bars = { { 90, 8, 2, 1 }, { 270, 8, 2, 1 }, { 180, 5, 2, 1 } } },
    energy = { dot = 3, diamond = 10, bars = { { 90, 5, 2, 7 }, { 270, 5, 2, 7 } } },
    launcher = { dot = 3, bars = { { 45, 11, 2.5, 6, true }, { 135, 11, 2.5, 6, true }, { 225, 11, 2.5, 6, true }, { 315, 11, 2.5, 6, true }, { 180, 5, 2, 2 }, { 180, 10, 1.5, 9, true }, { 180, 6, 1.5, 15, true } } },
    minigun = { dot = 3, ring = 20, bars = { { 0, 7, 2.5, 7 }, { 120, 7, 2.5, 7 }, { 240, 7, 2.5, 7 } } },
    bow = { dot = 3, bars = { { 145, 9, 2, 1 }, { 215, 9, 2, 1 }, { 180, 6, 1.5, 12 } } },
    dual = { dot = 2, bars = { { 90, 12, 2, 3, true }, { 270, 12, 2, 3, true }, { 90, 5, 2, 4 }, { 270, 5, 2, 4 } } },
}

local function bar(parent, z)
    local f = Instance.new("Frame")
    f.Name, f.AnchorPoint, f.BorderSizePixel, f.ZIndex = "Bar", Vector2.new(0.5, 0.5), 0, z
    f.Parent = parent
    local edge = Instance.new("UIStroke") -- 밝은 바닥에서도 보이게 하는 어두운 테두리
    edge.Color, edge.Transparency, edge.Thickness = Color3.new(0, 0, 0), 0.55, 1
    edge.Parent = f
    return f, edge
end
local function place(f, angle, dist)
    local a = math.rad(angle)
    f.Position = UDim2.new(0.5, math.sin(a) * dist, 0.5, -math.cos(a) * dist)
end
local function round(f, r)
    local c = Instance.new("UICorner")
    c.CornerRadius = r
    c.Parent = f
end

function Crosshair.new(gui)
    local x = { hot = 0, hitT = 0, hitLen = 0.2, tint = WHITE }
    local frame = Instance.new("Frame")
    frame.Name, frame.AnchorPoint, frame.Position, frame.Size = "Crosshair", Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(72, 72)
    frame.BackgroundTransparency, frame.ZIndex = 1, 4
    frame.Parent = gui
    x.frame = frame
    local mark = Instance.new("Frame")
    mark.Name, mark.AnchorPoint, mark.Position, mark.Size = "Hitmarker", Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(72, 72)
    mark.BackgroundTransparency, mark.ZIndex, mark.Visible = 1, 5, false
    mark.Parent = gui
    local marks = {}
    for i = 0, 3 do
        local f, edge = bar(mark, 5)
        f.Rotation = 45 + i * 90
        marks[i + 1] = { f = f, edge = edge, a = 45 + i * 90 }
    end
    local bars, ring, ringSize, dot = {}, nil, 0, nil

    function x.setStyle(kind, color)
        frame:ClearAllChildren()
        bars, ring = {}, nil
        local st = STYLES[kind] or STYLES.rifle
        x.tint = WHITE:Lerp(color or WHITE, 0.4)
        for _, b in ipairs(st.bars) do
            local f, edge = bar(frame, 4)
            f.Size = b[5] and UDim2.fromOffset(b[2], b[3]) or UDim2.fromOffset(b[3], b[2])
            f.Rotation = b[1]
            bars[#bars + 1] = { f = f, edge = edge, a = b[1], d = b[4] + (b[5] and 0 or b[2] / 2) }
        end
        if st.ring or st.diamond then
            local f = Instance.new("Frame")
            f.Name, f.AnchorPoint, f.Position, f.BackgroundTransparency, f.ZIndex = "Ring", Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), 1, 4
            f.Rotation = st.diamond and 45 or 0
            f.Parent = frame
            round(f, st.diamond and UDim.new(0, 2) or UDim.new(1, 0))
            ring = Instance.new("UIStroke")
            ring.Thickness = 1.8
            ring.Parent = f
            ringSize = st.ring or st.diamond
        end
        dot = bar(frame, 4)
        dot.Name, dot.Position, dot.Size = "Dot", UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(st.dot, st.dot)
        round(dot, UDim.new(1, 0))
    end
    x.setStyle("rifle", WHITE)

    function x.hit(color, killed)
        x.hitLen = killed and 0.36 or 0.2
        x.hitT, x.hitColor, x.killed = x.hitLen, color, killed
        for _, m in ipairs(marks) do m.f.BackgroundColor3 = color end
    end

    function x.update(dt, o)
        x.hot += ((o.hot and 1 or 0) - x.hot) * math.min(1, dt * 14)
        local color = x.tint:Lerp(HOT, x.hot)
        local tr = o.scoped and 1 or 0.08 + o.ads * 0.6
        local gap = o.gap - x.hot * 1.5
        for _, b in ipairs(bars) do
            place(b.f, b.a, gap + b.d)
            b.f.BackgroundColor3, b.f.BackgroundTransparency = color, tr
            b.edge.Transparency = math.max(tr, 0.55)
        end
        if ring then
            ring.Color, ring.Transparency = color, math.min(1, tr + 0.15)
            ring.Parent.Size = UDim2.fromOffset(ringSize + gap * 2, ringSize + gap * 2)
        end
        dot.BackgroundColor3, dot.BackgroundTransparency = color, o.scoped and 1 or 0.05 + o.ads * 0.5
        -- 명중 표시: 안쪽에서 튀어나와 벌어지며 사라진다 (처치는 더 크게)
        x.hitT = math.max(0, x.hitT - dt)
        mark.Visible = x.hitT > 0 and frame.Visible
        if mark.Visible then
            local k = 1 - x.hitT / x.hitLen
            local pop = 1 - (1 - math.min(1, k * 3)) ^ 2
            for _, m in ipairs(marks) do
                m.f.Size = UDim2.fromOffset(x.killed and 3 or 2, (x.killed and 13 or 9) * (1.25 - 0.25 * pop))
                place(m.f, m.a, (x.killed and 11 or 9) + pop * (x.killed and 7 or 3))
                m.f.BackgroundTransparency = math.clamp((k - 0.45) / 0.55, 0, 1)
                m.edge.Transparency = math.max(0.4, m.f.BackgroundTransparency)
            end
        end
    end
    return x
end

return Crosshair