--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — RewardViews (ModuleScript, Client)
--  미션 창의 세 화면: 7일 출석 · 일일/주간 미션 · 업적 배지
--  본문(약 712 × 414)을 빈 곳 없이 채운다: 위 = 요약 칸(동전 · 게이지), 아래 = 내용 수에 맞춰 커지는 카드
--    attendance(ui, profile, fmtTime, onClaim) · quests(ui, profile, daily, onClaim) · badges(ui, profile)
--    ui = { body, label, button } (UIController 의 makeLabel · makeButton)
-- ============================================================================
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Missions = require(Shared:WaitForChild("Missions"))
local Badges = require(Shared:WaitForChild("Badges"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))

local RewardViews = {}
local GOLD, GREEN, CYAN = Color3.fromRGB(255, 207, 92), Color3.fromRGB(84, 240, 160), Color3.fromRGB(56, 232, 255)
local MUTED, WHITE = Color3.fromRGB(150, 178, 204), Color3.new(1, 1, 1)
local BLACK, BOLD = Enum.Font.GothamBlack, Enum.Font.GothamBold
local HEIGHT, GAP = 414, 6 -- 본문에서 쓸 수 있는 높이

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end
local function round(o, r) return make("UICorner", { CornerRadius = r or UDim.new(0, 12) }, o) end
local function vec(x, y) return UDim2.fromOffset(x, y) end

-- 카드: 어두운 유리 + 위에서 아래로 옅어지는 색 + 테두리
local function card(parent, name, size, pos, tint, edge, order)
    local f = make("Frame", { Name = name, Size = size, Position = pos or vec(0, 0), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 13, LayoutOrder = order or 0, ClipsDescendants = true }, parent)
    round(f)
    make("UIGradient", { Rotation = 90, Color = ColorSequence.new(tint:Lerp(WHITE, 0.08), tint:Lerp(Color3.new(), 0.45)) }, f)
    local stroke = make("UIStroke", { Color = edge, Thickness = 1.6, Transparency = 0.35 }, f)
    return f, stroke
end
local function pulse(stroke)
    stroke.Thickness = 2.6
    TweenService:Create(stroke, TweenInfo.new(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Transparency = 0.7 }):Play()
end

-- 동전 (바깥 테 + 안쪽 테 + ₵ + 반짝임)
local function coin(parent, pos, px, z, dim)
    local c = make("Frame", { Name = "Coin", AnchorPoint = Vector2.new(0.5, 0.5), Position = pos, Size = vec(px, px), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = z or 15 }, parent)
    round(c, UDim.new(1, 0))
    local a, b = Color3.fromRGB(255, 232, 140), Color3.fromRGB(214, 142, 30)
    if dim then a, b = a:Lerp(Color3.fromRGB(70, 84, 104), 0.7), b:Lerp(Color3.fromRGB(40, 50, 66), 0.7) end
    make("UIGradient", { Rotation = 60, Color = ColorSequence.new(a, b) }, c)
    local inner = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.76, 0.76), BackgroundTransparency = 1, ZIndex = z or 15 }, c)
    round(inner, UDim.new(1, 0))
    make("UIStroke", { Color = b:Lerp(Color3.new(), 0.25), Thickness = math.max(1, px * 0.045) }, inner)
    make("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = BLACK, Text = "₵", TextSize = math.floor(px * 0.56), TextColor3 = b:Lerp(Color3.new(), 0.45), ZIndex = (z or 15) + 1 }, c)
    local shine = make("Frame", { Position = UDim2.fromScale(0.2, 0.14), Size = UDim2.fromScale(0.26, 0.12), Rotation = -32, BackgroundColor3 = WHITE, BackgroundTransparency = dim and 0.8 or 0.25, BorderSizePixel = 0, ZIndex = (z or 15) + 1 }, c)
    round(shine, UDim.new(1, 0))
    return c
end
-- 체크 도장 (기울어진 둥근 도장)
local function stamp(parent, pos, px, z)
    local f = make("Frame", { Name = "Stamp", AnchorPoint = Vector2.new(0.5, 0.5), Position = pos, Size = vec(px, px), Rotation = -14, BackgroundColor3 = Color3.fromRGB(12, 60, 42), BackgroundTransparency = 0.25, BorderSizePixel = 0, ZIndex = z or 17 }, parent)
    round(f, UDim.new(1, 0))
    make("UIStroke", { Color = GREEN, Thickness = math.max(2, px * 0.06) }, f)
    for _, s in ipairs({ { 0.36, 0.56, 0.12, 0.3, -45 }, { 0.58, 0.48, 0.12, 0.54, 40 } }) do -- ✓ 를 막대 두 개로
        local bar = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(s[1], s[2]), Size = UDim2.fromScale(s[3], s[4]), Rotation = s[5], BackgroundColor3 = GREEN, BorderSizePixel = 0, ZIndex = (z or 17) + 1 }, f)
        round(bar, UDim.new(1, 0))
    end
end
local function gauge(parent, pos, size, ratio, color)
    local back = make("Frame", { Name = "Gauge", Position = pos, Size = size, BackgroundColor3 = Color3.fromRGB(8, 14, 24), BorderSizePixel = 0, ZIndex = 15 }, parent)
    round(back, UDim.new(1, 0))
    make("UIStroke", { Color = color, Thickness = 1, Transparency = 0.6 }, back)
    if ratio > 0 then
        local fill = make("Frame", { Name = "Fill", Size = UDim2.fromScale(math.clamp(ratio, 0.03, 1), 1), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 16 }, back)
        round(fill, UDim.new(1, 0))
        make("UIGradient", { Color = ColorSequence.new(color:Lerp(Color3.new(), 0.35), color) }, fill)
    end
end
-- 요약 칸 배경: 옅은 체크 무늬 + 흩어진 동전
local function decorate(f)
    for i = 0, 11 do
        for j = 0, 1 do
            if (i + j) % 2 == 0 then make("Frame", { Position = UDim2.new(1, -24 * (i + 1), 0, 48 * j), Size = vec(24, 48), BackgroundColor3 = WHITE, BackgroundTransparency = 0.95 + i * 0.004, BorderSizePixel = 0, ZIndex = 13 }, f) end
        end
    end
    coin(f, UDim2.new(1, -300, 0, 20), 18, 14, true)
    coin(f, UDim2.new(1, -262, 0, 74), 24, 14, true)
end
RewardViews.kit = { make = make, round = round, vec = vec, card = card, coin = coin, gauge = gauge, decorate = decorate } -- PanelViews 도 같은 부품을 쓴다
local function hero(ui, title, sub, ratio, color)
    local f = card(ui.body, "Hero", UDim2.new(1, 0, 0, 96), nil, Color3.fromRGB(38, 40, 66), color, -5)
    decorate(f)
    coin(f, vec(52, 48), 64, 15)
    ui.label(f, title, { size = 22, font = BLACK, sz = UDim2.new(1, -330, 0, 28), pos = vec(98, 12), zindex = 15 })
    ui.label(f, sub, { size = 14, color = MUTED, sz = UDim2.new(1, -330, 0, 20), pos = vec(98, 40), zindex = 15 })
    gauge(f, vec(98, 68), UDim2.new(1, -330, 0, 12), ratio, color)
    return f
end

function RewardViews.attendance(ui, profile, fmtTime, onClaim)
    local att = profile and profile.attendance
    local streak, day = att and att.streak or 0, profile and profile.attendanceDay
    local rewards = Missions.ATT_REWARDS
    local count, have, total = 0, 0, 0
    local got = {}
    for i = 1, 7 do
        got[i] = (streak >= i) or (streak == 0 and day ~= nil and day > i)
        total += rewards[i].coin
        if got[i] then count, have = count + 1, have + rewards[i].coin end
    end
    local wait = profile and profile.attendanceWait or 0
    local left = wait >= 3600 and string.format("%d시간 %d분", wait // 3600, wait % 3600 // 60) or fmtTime(wait)
    local sub = day and string.format("오늘은 %d일차 — ₵ %d 를 받을 수 있어요", day, rewards[day].coin) or ("다음 출석까지 " .. left)
    local top = hero(ui, string.format("%d일 연속 출석", count), sub, count / 7, GOLD)
    local btn = ui.button(top, day and "출석 받기" or "내일 또 만나요", { sz = vec(190, 56), pos = UDim2.new(1, -206, 0, 20), color = day and Color3.fromRGB(196, 132, 22) or Color3.fromRGB(44, 52, 66), size = 19, zindex = 15 })
    btn.Name = "ClaimAttendance"
    btn.Activated:Connect(function() if day then onClaim() end end)

    local rowH = 124
    local grid = make("Frame", { Name = "Days", Size = UDim2.new(1, 0, 0, rowH * 2 + GAP), BackgroundTransparency = 1, ZIndex = 13, LayoutOrder = 0 }, ui.body)
    for i = 1, 7 do
        local r, today = rewards[i], day == i
        local col, line = (i - 1) % 4, math.floor((i - 1) / 4)
        local wide = i == 7
        local tint = got[i] and Color3.fromRGB(20, 92, 66) or today and Color3.fromRGB(132, 92, 20) or r.special and Color3.fromRGB(72, 48, 96) or Color3.fromRGB(28, 42, 62)
        local edge = got[i] and GREEN or (today or r.special) and GOLD or Color3.fromRGB(84, 116, 150)
        local box, stroke = card(grid, "Day" .. i, UDim2.new(wide and 0.5 or 0.25, wide and -2 or -5, 0, rowH), UDim2.new(col * 0.25, col * 1.6, 0, line * (rowH + GAP)), tint, edge)
        if today then pulse(stroke) end
        ui.label(box, i .. "일차", { size = 16, font = BLACK, sz = UDim2.new(1, -20, 0, 22), pos = vec(12, 8), color = (r.special or today) and GOLD or CYAN, zindex = 15 })
        ui.label(box, got[i] and "완료" or today and "오늘" or "잠김", { size = 13, font = BOLD, sz = UDim2.new(1, -24, 0, 22), pos = vec(12, 8), xAlign = Enum.TextXAlignment.Right, color = got[i] and GREEN or today and GOLD or MUTED, zindex = 15 })
        local locked = not got[i] and not today
        local n = wide and 3 or 1
        for k = n, 1, -1 do coin(box, UDim2.new(0, 38 + (k - 1) * 22, 0, 72), wide and 54 or 46, 15 + (n - k) * 2, locked and not r.special) end
        local x = wide and 124 or 70
        ui.label(box, "₵ " .. r.coin, { size = wide and 28 or 20, font = BLACK, sz = UDim2.new(1, -x - 6, 0, 30), pos = vec(x, (r.xp or 0) > 0 and 48 or 57), color = GOLD, zindex = 15 })
        if (r.xp or 0) > 0 then ui.label(box, "+" .. r.xp .. " XP", { size = 14, font = BOLD, sz = UDim2.new(1, -x - 6, 0, 20), pos = vec(x, 78), color = CYAN, zindex = 15 }) end
        if got[i] then stamp(box, UDim2.new(1, -32, 1, -30), 44) end
    end

    local foot = card(ui.body, "Week", UDim2.new(1, 0, 0, 50), nil, Color3.fromRGB(26, 44, 66), CYAN, 5)
    coin(foot, vec(30, 25), 30)
    ui.label(foot, string.format("이번 주 모은 보상  ₵ %d / %d", have, total), { size = 16, font = BOLD, sz = vec(270, 50), pos = vec(54, 0), zindex = 15 })
    gauge(foot, vec(334, 19), UDim2.new(1, -350, 0, 12), have / math.max(1, total), CYAN)
    return "하루에 한 번 받을 수 있어요 · 48시간 넘게 쉬면 1일차부터 다시 시작합니다"
end

function RewardViews.quests(ui, profile, daily, onClaim)
    local q = profile and profile.quests
    local ids = q and (daily and q.daily or q.weekly) or {}
    local progress, claimed = q and q.progress or {}, q and q.claimed or {}
    local list, done, sum = {}, 0, 0
    for _, id in ipairs(ids) do
        local def = Missions.get(id)
        if def then
            local p = math.min(def.target, progress[id] or 0)
            list[#list + 1] = { id = id, def = def, p = p }
            if p >= def.target then done += 1 end
            sum += def.coin
        end
    end
    local color = daily and CYAN or Color3.fromRGB(190, 130, 255)
    local top = hero(ui, string.format("%s 미션  %d / %d 완료", daily and "일일" or "주간", done, #list), daily and "매일 0시에 새 미션으로 바뀌어요" or "매주 월요일 0시에 새 미션으로 바뀌어요", #list > 0 and done / #list or 0, color)
    ui.label(top, "모두 끝내면", { size = 13, color = MUTED, sz = vec(190, 18), pos = UDim2.new(1, -206, 0, 22), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
    ui.label(top, "₵ " .. sum, { size = 28, font = BLACK, color = GOLD, sz = vec(190, 34), pos = UDim2.new(1, -206, 0, 40), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
    if #list == 0 then
        ui.label(ui.body, "미션을 불러오는 중입니다…", { size = 18, sz = UDim2.new(1, 0, 0, 60), xAlign = Enum.TextXAlignment.Center })
        return ""
    end
    local h = math.clamp(math.floor((HEIGHT - 96) / #list) - GAP, 72, 153)
    for i, m in ipairs(list) do
        local def, full, got = m.def, m.p >= m.def.target, claimed[m.id] == true
        local f, stroke = card(ui.body, "Quest" .. i, UDim2.new(1, 0, 0, h), nil, got and Color3.fromRGB(20, 80, 60) or full and Color3.fromRGB(112, 80, 22) or Color3.fromRGB(28, 42, 62), got and GREEN or full and GOLD or color, i)
        if full and not got then pulse(stroke) end
        local mid = h / 2
        local badge = make("Frame", { Name = "Badge", AnchorPoint = Vector2.new(0.5, 0.5), Position = vec(44, mid), Size = vec(52, 52), BackgroundColor3 = Color3.fromRGB(12, 20, 34), BorderSizePixel = 0, ZIndex = 14 }, f)
        round(badge, UDim.new(1, 0))
        make("UIStroke", { Color = color, Thickness = 2, Transparency = 0.2 }, badge)
        if full then stamp(f, vec(44, mid), 52, 15) else ui.label(badge, math.floor(m.p / def.target * 100) .. "%", { size = 15, font = BLACK, sz = UDim2.fromScale(1, 1), xAlign = Enum.TextXAlignment.Center, color = color, zindex = 15 }) end
        ui.label(f, def.ko, { size = 18, font = BOLD, sz = UDim2.new(1, -340, 0, 24), pos = vec(84, mid - 30), zindex = 15 })
        gauge(f, vec(84, mid + 6), UDim2.new(1, -340, 0, 12), m.p / def.target, full and GREEN or color)
        ui.label(f, string.format("%d / %d", m.p, def.target), { size = 13, color = MUTED, sz = UDim2.new(1, -340, 0, 16), pos = vec(84, mid + 20), zindex = 15 })
        coin(f, UDim2.new(1, -230, 0, mid - 10), 26)
        ui.label(f, tostring(def.coin), { size = 18, font = BLACK, color = GOLD, sz = vec(70, 24), pos = UDim2.new(1, -212, 0, mid - 22), zindex = 15 })
        ui.label(f, "+" .. def.xp .. " XP", { size = 13, font = BOLD, color = CYAN, sz = vec(96, 18), pos = UDim2.new(1, -242, 0, mid + 8), zindex = 15 })
        local btn = ui.button(f, got and "받음" or full and "받기" or "진행 중", { sz = vec(120, 46), pos = UDim2.new(1, -134, 0, mid - 23), size = 17, zindex = 15, color = got and Color3.fromRGB(28, 72, 52) or full and Color3.fromRGB(196, 132, 22) or Color3.fromRGB(40, 52, 70) })
        btn.Name = "Claim"
        btn.Activated:Connect(function() if full and not got then onClaim(m.id) end end)
    end
    return "게임을 하면 저절로 채워져요. 다 채운 미션은 [받기] 를 눌러 보상을 받으세요"
end

function RewardViews.badges(ui, profile)
    local earned = profile and profile.earnedBadges or {}
    local got = 0
    for _, bd in ipairs(Badges.LIST) do if earned[bd.key] then got += 1 end end
    local bar = card(ui.body, "Hero", UDim2.new(1, 0, 0, 46), nil, Color3.fromRGB(70, 52, 24), GOLD, -5)
    ui.label(bar, string.format("업적 배지  %d / %d", got, Badges.COUNT), { size = 18, font = BLACK, sz = vec(230, 46), pos = vec(16, 0), color = GOLD, zindex = 15 })
    gauge(bar, vec(250, 17), UDim2.new(1, -266, 0, 12), got / math.max(1, Badges.COUNT), GOLD)
    local rows = math.ceil(#Badges.LIST / 2)
    local h = math.floor((HEIGHT - 46 - GAP) / rows) - GAP
    local grid = make("Frame", { Name = "Badges", Size = UDim2.new(1, 0, 0, rows * (h + GAP) - GAP), BackgroundTransparency = 1, ZIndex = 13 }, ui.body)
    for i, bd in ipairs(Badges.LIST) do
        local have = earned[bd.key] == true
        local ok, text = pcall(Badges.progressText, profile, bd.key)
        local f = card(grid, "Badge_" .. bd.key, UDim2.new(0.5, -3, 0, h), UDim2.new((i - 1) % 2 * 0.5, (i - 1) % 2 * 3, 0, math.floor((i - 1) / 2) * (h + GAP)), have and Color3.fromRGB(110, 80, 24) or Color3.fromRGB(28, 40, 60), have and GOLD or Color3.fromRGB(84, 116, 150))
        local medal = make("Frame", { Name = "Medal", AnchorPoint = Vector2.new(0.5, 0.5), Position = vec(38, h / 2), Size = vec(52, 52), BackgroundColor3 = have and Color3.fromRGB(214, 142, 30) or Color3.fromRGB(16, 24, 38), BorderSizePixel = 0, ZIndex = 14 }, f)
        round(medal, UDim.new(1, 0))
        make("UIStroke", { Color = have and Color3.fromRGB(255, 232, 140) or Color3.fromRGB(84, 116, 150), Thickness = 2.4 }, medal)
        ui.label(medal, have and "🏆" or "🔒", { size = 25, sz = UDim2.fromScale(1, 1), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
        ui.label(f, bd.name, { size = 16, font = BOLD, sz = UDim2.new(1, -84, 0, 20), pos = vec(74, 8), color = have and Color3.fromRGB(255, 224, 140) or WHITE, zindex = 15 })
        ui.label(f, bd.desc, { size = 13, wrap = true, sz = UDim2.new(1, -84, 0, 32), pos = vec(74, 28), color = MUTED, zindex = 15 })
        ui.label(f, have and "획득 완료 ✓" or (ok and tostring(text or "") or ""), { size = 13, font = BOLD, sz = UDim2.new(1, -84, 0, 18), pos = vec(74, h - 24), color = have and GREEN or CYAN, zindex = 15 })
    end
    return "조건을 채우면 저절로 받아요"
end

return RewardViews