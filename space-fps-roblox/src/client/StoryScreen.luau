--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — StoryScreen (ModuleScript, Client)
--  원본 웹의 스토리 화면 (index.html: #story · renderStoryCampList · renderStoryCampaign · #storyIntro)
--    ① 이야기 4개 선택 → ② 행성 카드 + 길 위의 스테이지 5개 → ③ 출격 전 브리핑(보상 미리 보기)
--    · 이야기를 처음 열면 옛날 책 5장이 펼쳐진다 · 화면이 바뀔 때 책장이 넘어간다
--  실제 입장 판정은 서버(ModeService)가 한다. 여기서는 보여 주고 요청만 보낸다.
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local StoryData = require(Shared:WaitForChild("StoryData"))
local UIImages = require(Shared:WaitForChild("UIImages"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))

local player = Players.LocalPlayer
local StoryScreen = {}

local W, H = 1000, 620          -- 화면 설계 크기 (UIScale 로 맞춘다)
local BODY_Y, BODY_H = 104, 470 -- 책장이 넘어가는 영역
local F, B, K, S = Enum.Font.GothamBold, Enum.Font.GothamBlack, Enum.Font.GothamMedium, Enum.Font.Merriweather
local WHITE, SOFT, CYAN, GOLD = Color3.new(1, 1, 1), Color3.fromRGB(169, 200, 226), Color3.fromRGB(159, 233, 255), Color3.fromRGB(255, 209, 102)
local PINK, GREEN, INK, PAPER = Color3.fromRGB(255, 138, 176), Color3.fromRGB(77, 255, 158), Color3.fromRGB(58, 43, 24), Color3.fromRGB(239, 227, 200)
local BLACK = Color3.new(0, 0, 0)
local ENEMY = { scout = "스카우트", brute = "브루트", gunner = "거너", stalker = "스토커", spitter = "스피터", detonator = "디토네이터", drone = "드론" }
local SLOT = { hat = "모자", top = "몸통", bottom = "바지", weapon = "무기" }

local ctx = nil
local view = nil      -- nil = 이야기 선택 · 0~3 = 그 이야기의 행성 지도
local isOpen = false
local bookSeen = {}

-- ── 그리기 도우미 ───────────────────────────────────────────────────────────
local function hex(css) return Color3.fromHex(css) end

local function round(inst, r)
    local c = Instance.new("UICorner")
    c.CornerRadius = r and UDim.new(0, r) or UDim.new(1, 0)
    c.Parent = inst
end

local function stroke(inst, color, thick, tr)
    local s = Instance.new("UIStroke")
    s.Color = color
    s.Thickness = thick or 1
    s.Transparency = tr or 0
    s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
    s.Parent = inst
    return s
end

local function gradient(inst, colors, rot, tr)
    local g = Instance.new("UIGradient")
    local keys = {}
    for i, c in ipairs(colors) do keys[i] = ColorSequenceKeypoint.new((i - 1) / (#colors - 1), c) end
    g.Color = ColorSequence.new(keys)
    g.Rotation = rot or 90
    if tr then
        local tk = {}
        for i, v in ipairs(tr) do tk[i] = NumberSequenceKeypoint.new((i - 1) / (#tr - 1), v) end
        g.Transparency = NumberSequence.new(tk)
    end
    g.Parent = inst
    return g
end

local function box(parent, x, y, w, h, color, o)
    o = o or {}
    local f = Instance.new(o.class or "Frame")
    f.Name = o.name or "Box"
    f.Position = UDim2.fromOffset(x, y)
    f.Size = UDim2.fromOffset(w, h)
    f.BackgroundColor3 = color or BLACK
    f.BackgroundTransparency = o.tr or 0
    f.BorderSizePixel = 0
    f.Rotation = o.rot or 0
    f.ZIndex = o.z or 1
    f.ClipsDescendants = o.clip == true
    if f:IsA("GuiButton") then f.AutoButtonColor = o.auto ~= false end
    if o.r then round(f, o.r) elseif o.circle then round(f) end
    f.Parent = parent
    return f
end

local function text(parent, str, x, y, w, h, size, color, o)
    o = o or {}
    local l = Instance.new("TextLabel")
    l.Name = o.name or "Text"
    l.BackgroundTransparency = 1
    l.Position = UDim2.fromOffset(x, y)
    l.Size = UDim2.fromOffset(w, h)
    l.Font = o.font or F
    l.Text = str
    l.TextSize = size
    l.TextColor3 = color or WHITE
    l.TextXAlignment = o.x or Enum.TextXAlignment.Left
    l.TextYAlignment = o.y or Enum.TextYAlignment.Center
    l.TextWrapped = o.wrap == true
    l.RichText = o.rich == true
    l.ZIndex = o.z or 2
    l.Parent = parent
    return l
end

local function button(parent, name, str, x, y, w, h, color, fn, o)
    o = o or {}
    local b = box(parent, x, y, w, h, color, { class = "TextButton", name = name, r = o.r or 11, z = o.z or 3 })
    b.Text = str
    b.Font = o.font or B
    b.TextSize = o.size or 15
    b.TextColor3 = o.textColor or Color3.fromRGB(230, 240, 255)
    ButtonStyle.action(b, o.line or color:Lerp(WHITE, 0.45), o.r or 11)
    b.Activated:Connect(function()
        Sfx.play("click")
        fn()
    end)
    return b
end

-- 행성: 빛나는 구 + (선택) 고리
local function orb(parent, cx, cy, d, color, ring, z)
    z = z or 2
    local glow = box(parent, cx - d * 0.72, cy - d * 0.72, d * 1.44, d * 1.44, color, { circle = true, tr = 0.86, z = z })
    if ring then
        local r = box(parent, cx - d * 0.92, cy - d * 0.12, d * 1.84, d * 0.24, BLACK, { circle = true, tr = 1, rot = -18, z = z })
        stroke(r, color:Lerp(WHITE, 0.45), math.max(2, d * 0.05), 0.25)
    end
    local p = box(parent, cx - d / 2, cy - d / 2, d, d, WHITE, { circle = true, z = z + 1, name = "Orb" })
    gradient(p, { color:Lerp(WHITE, 0.6), color, color:Lerp(BLACK, 0.72) }, 52)
    for i, q in ipairs({ { 0.3, 0.3, 0.16 }, { 0.62, 0.52, 0.22 }, { 0.36, 0.7, 0.12 } }) do
        box(p, d * (q[1] - q[3] / 2), d * (q[2] - q[3] / 2), d * q[3], d * q[3], color:Lerp(BLACK, 0.45), { circle = true, tr = 0.62, z = z + 1, name = "Crater" .. i })
    end
    return p, glow
end

local function stars(parent, w, h, n, seed, z)
    local rng = Random.new(seed)
    for _ = 1, n do
        local d = rng:NextNumber(1, 3.2)
        box(parent, rng:NextNumber(0, w), rng:NextNumber(0, h), d, d, WHITE, { circle = true, tr = rng:NextNumber(0.2, 0.75), z = z or 1, name = "Star" })
    end
end

-- ── 책장 넘기기: 오른쪽 끝이 접히며 넘어가고 아래 장이 드러난다 (dir = -1 이면 되돌아온다) ─────
local function turnPage(host, old, new, dir, sec, paper)
    if not old then return end
    local w, h = host.Size.X.Offset, host.Size.Y.Offset
    local over = dir >= 0 and old or new -- 위에 얹혀 폭이 변하는 장
    local under = dir >= 0 and new or old
    over.ZIndex, under.ZIndex = 4, 2
    over.ClipsDescendants = true
    local shade = box(host, 0, 0, 120, h, BLACK, { z = 3, name = "PageShadow" })
    gradient(shade, { BLACK, BLACK }, 0, { 0.35, 1 })
    local fold = box(host, 0, 0, 40, h, WHITE, { z = 5, name = "PageFold" })
    gradient(fold, { paper:Lerp(BLACK, 0.55), paper, paper:Lerp(WHITE, 0.5), paper:Lerp(BLACK, 0.35) }, 0)
    local t = Instance.new("NumberValue")
    local function apply(k) -- k: 0 = 덮여 있음 · 1 = 다 넘어감
        local x = w * (1 - k)
        local fw = math.min(150, w * 0.2) * math.sin(math.pi * math.clamp(k, 0, 1))
        over.Size = UDim2.fromOffset(x, h)
        fold.Position = UDim2.fromOffset(math.max(0, x - fw), 0)
        fold.Size = UDim2.fromOffset(fw, h)
        shade.Position = UDim2.fromOffset(x, 0)
        shade.Size = UDim2.fromOffset(math.min(120, w - x), h)
    end
    t.Changed:Connect(apply)
    t.Value = dir >= 0 and 0 or 1
    apply(t.Value)
    local tw = TweenService:Create(t, TweenInfo.new(sec, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { Value = dir >= 0 and 1 or 0 })
    tw.Completed:Connect(function()
        t:Destroy()
        shade:Destroy()
        fold:Destroy()
        old:Destroy()
        new.Size = UDim2.fromOffset(w, h)
    end)
    tw:Play()
end

-- ── 화면 틀 ─────────────────────────────────────────────────────────────────
local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_Story"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 30
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Enabled = false
gui.Parent = player:WaitForChild("PlayerGui")

local back = Instance.new("Frame")
back.Name = "Backdrop"
back.Size = UDim2.fromScale(1, 1)
back.BackgroundColor3 = WHITE
back.BorderSizePixel = 0
back.Active = true
back.Parent = gui
gradient(back, { Color3.fromRGB(20, 12, 44), Color3.fromRGB(8, 14, 34), Color3.fromRGB(3, 5, 12) }, 70)
stars(back, 2200, 1300, 170, 7)

local canvas = box(gui, 0, 0, W, H, BLACK, { tr = 1, name = "Canvas", z = 2 })
canvas.AnchorPoint = Vector2.new(0.5, 0.5)
local scale = Instance.new("UIScale")
scale.Parent = canvas
local function fit()
    local vp = Workspace.CurrentCamera.ViewportSize
    local top = 46 -- 로블록스 상단 버튼 자리
    scale.Scale = math.clamp(math.min(vp.X / (W + 40), (vp.Y - top) / (H + 16)), 0.35, 1.5)
    canvas.Position = UDim2.new(0.5, 0, 0, top + (vp.Y - top) / 2)
end
Workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
fit()

local tag = box(canvas, 0, 6, 74, 22, GOLD, { r = 6, name = "Tag" })
gradient(tag, { GOLD, Color3.fromRGB(255, 138, 61) }, 30)
text(tag, "STORY", 0, 0, 74, 22, 12, Color3.fromRGB(18, 8, 31), { font = B, x = Enum.TextXAlignment.Center })
local titleLabel = text(canvas, "", 86, 0, 520, 34, 27, WHITE, { font = B, name = "Title" })
local subLabel = text(canvas, "", 2, 34, 560, 20, 14, SOFT, { name = "Sub" })
local barBg = box(canvas, 0, 66, 790, 9, WHITE, { r = 5, tr = 0.88, name = "Progress" })
local barFill = box(barBg, 0, 0, 0, 9, WHITE, { r = 5, name = "Fill" })
gradient(barFill, { Color3.fromRGB(56, 232, 255), Color3.fromRGB(157, 123, 255), PINK }, 0)
local barText = text(canvas, "", 800, 58, 200, 24, 14, CYAN, { x = Enum.TextXAlignment.Right, name = "ProgressText" })
local host = box(canvas, 0, BODY_Y, W, BODY_H, BLACK, { tr = 1, clip = true, name = "Pages" })
local footer = box(canvas, 0, 582, W, 34, Color3.fromRGB(8, 16, 30), { r = 11, tr = 0.3, name = "Footer" })
stroke(footer, Color3.fromRGB(120, 190, 220), 1, 0.8)
local footLabel = text(footer, "", 14, 0, W - 28, 34, 14, SOFT, { rich = true, name = "FootText" })

local showList, showCampaign, openBook -- forward
local backBtn = button(canvas, "StoryBack", "← 이야기 선택", 730, 0, 134, 40, Color3.fromRGB(30, 36, 58), function() showList(-1) end)
local bookBtn = button(canvas, "StoryBook", "📖 이야기 읽기", 586, 0, 134, 40, Color3.fromRGB(74, 50, 32), function() if view then openBook(view) end end, { textColor = Color3.fromRGB(255, 233, 194) })
local closeBtn = button(canvas, "StoryClose", "닫기", 874, 0, 126, 40, Color3.fromRGB(96, 28, 44), function() StoryScreen.close() end)
closeBtn.Modal = true -- 1인칭 전투 중에 열어도 마우스를 쓸 수 있게

local footText, warnToken = "", 0
local function setFoot(str)
    footText = str
    footLabel.Text = str
    footLabel.TextColor3 = SOFT
end
local function warnFoot(str)
    warnToken += 1
    local mine = warnToken
    Sfx.play("dry")
    footLabel.Text = "⚠ " .. str
    footLabel.TextColor3 = Color3.fromRGB(255, 150, 160)
    task.delay(2.6, function()
        if warnToken == mine then setFoot(footText) end
    end)
end

local page = nil -- 지금 보이는 장
local function newPage(dir, build)
    -- 넘기는 중에 또 누르면 앞의 장은 바로 치운다
    for _, c in ipairs(host:GetChildren()) do
        if c ~= page then c:Destroy() end
    end
    local p = box(host, 0, 0, W, BODY_H, WHITE, { name = "Page", clip = true })
    gradient(p, { Color3.fromRGB(17, 20, 46), Color3.fromRGB(9, 12, 26) }, 90)
    local old = page
    page = p
    build(p)
    if dir and dir ~= 0 and old then
        turnPage(host, old, p, dir, 0.62, Color3.fromRGB(196, 206, 232))
        Sfx.play("slide", 0.7, 1.4)
    elseif old then
        old:Destroy()
    end
end

local function prof() return ctx and ctx.profile() or { story = { cleared = {} } } end

local function setProgress(n, total, label)
    barFill:TweenSize(UDim2.fromOffset(790 * n / math.max(1, total), 9), Enum.EasingDirection.Out, Enum.EasingStyle.Quad, 0.5, true)
    barText.Text = string.format("%s %d / %d", label, n, total)
end

-- ── ③ 출격 전 브리핑 ────────────────────────────────────────────────────────
local sheet = nil
local function closeSheet()
    if sheet then sheet:Destroy() end
    sheet = nil
end
local function openSheet(pIdx, stage)
    closeSheet()
    local p, st = StoryData.planet(pIdx), StoryData.stage(pIdx, stage)
    if not p or not st then return end
    local accent = hex(p.accentCss)
    sheet = box(canvas, -1500, -1500, 4000, 4000, BLACK, { class = "TextButton", tr = 0.35, z = 20, name = "Sheet", auto = false })
    sheet.Text = ""
    sheet.Activated:Connect(closeSheet)
    local c = box(sheet, 1500 + 170, 1500 + 90, 660, 440, WHITE, { r = 18, name = "Card" })
    c.Active = true
    gradient(c, { accent:Lerp(Color3.fromRGB(16, 20, 40), 0.72), Color3.fromRGB(10, 13, 27) }, 60)
    stroke(c, accent, 2, 0.25)
    orb(c, 572, 84, 116, accent, st.isBoss)
    text(c, string.format("%d-%d  %s", p.planet, stage, st.final and "최종 보스" or (st.isBoss and "보스전" or "스테이지")), 28, 20, 400, 24, 16, accent:Lerp(WHITE, 0.3), { font = B })
    text(c, p.nameKo, 28, 46, 440, 38, 30, WHITE, { font = B })
    text(c, p.hintKo, 28, 86, 440, 22, 14, SOFT)
    local radio = p.radio or {}
    local lines = st.isBoss and radio.bossKo or radio.briefKo
    text(c, lines and ("“" .. tostring(lines[#lines]) .. "”") or "", 28, 118, 440, 46, 15, Color3.fromRGB(232, 240, 255), { wrap = true, font = K, y = Enum.TextYAlignment.Top })
    if st.isBoss then text(c, "보스 · " .. p.boss.ko, 28, 170, 604, 24, 17, PINK, { font = B }) end
    local y = st.isBoss and 200 or 176
    for i, w in ipairs(st.waves) do
        local count, order = {}, {}
        for _, id in ipairs(StoryData.waveTypes(w)) do
            if not count[id] then order[#order + 1] = id end
            count[id] = (count[id] or 0) + 1
        end
        local parts = {}
        for _, id in ipairs(order) do parts[#parts + 1] = (ENEMY[id] or id) .. " " .. count[id] end
        text(c, string.format("웨이브 %d   %s", i, table.concat(parts, " · ")), 28, y, 604, 22, 14, Color3.fromRGB(200, 220, 240))
        y += 23
    end
    local rw = StoryData.rewards(prof(), pIdx, stage)
    text(c, rw.first and "첫 클리어 보상" or "다시 클리어 보상", 28, 318, 200, 22, 14, GOLD, { font = B })
    for i, q in ipairs({ { "₵ " .. rw.coins, GOLD }, { "파편 " .. rw.frags, Color3.fromRGB(200, 170, 255) }, { "XP " .. rw.xp, CYAN } }) do
        local chip = box(c, 28 + (i - 1) * 104, 344, 96, 34, q[2], { r = 10, tr = 0.85 })
        stroke(chip, q[2], 1, 0.5)
        text(chip, q[1], 0, 0, 96, 34, 16, q[2], { font = B, x = Enum.TextXAlignment.Center })
    end
    local levelOk = (prof().level or 1) >= StoryData.UNLOCK_LEVEL
    button(c, "SheetCancel", "취소", 372, 378, 100, 46, Color3.fromRGB(34, 40, 58), closeSheet, { size = 16 })
    button(c, "SheetLaunch", levelOk and "▶ 출격" or ("Lv." .. StoryData.UNLOCK_LEVEL .. " 필요"), 482, 378, 154, 46, levelOk and Color3.fromRGB(214, 92, 34) or Color3.fromRGB(58, 60, 70), function()
        if not levelOk then
            closeSheet()
            warnFoot("스토리는 Lv." .. StoryData.UNLOCK_LEVEL .. " 부터 출격할 수 있습니다 · 지금 Lv." .. (prof().level or 1))
            return
        end
        closeSheet()
        ctx.launch(pIdx, stage)
    end, { size = 18, line = GOLD, lineTr = 0.3 })
    c.Size = UDim2.fromOffset(660, 440)
    local pop = Instance.new("UIScale")
    pop.Scale = 0.92
    pop.Parent = c
    TweenService:Create(pop, TweenInfo.new(0.22, Enum.EasingStyle.Back), { Scale = 1 }):Play()
end

-- ── ① 이야기 선택 ───────────────────────────────────────────────────────────
local function buildList(p)
    for c = 0, 3 do
        local camp = StoryData.campaign(c)
        local accent = hex(camp.accent)
        local open, clear = StoryData.campUnlocked(prof(), c), StoryData.campAllClear(prof(), c)
        local n, total = StoryData.campClearedCount(prof(), c), StoryData.CAMP_STAGES[c + 1]
        local planets = StoryData.planetsOfCamp(c)
        local card = box(p, 4, 4 + c * 117, 992, 108, WHITE, { class = "TextButton", r = 16, name = "Camp_" .. c, clip = true, auto = false })
        card.Text = ""
        gradient(card, { accent:Lerp(Color3.fromRGB(14, 18, 36), open and 0.66 or 0.88), Color3.fromRGB(12, 16, 32) }, 0)
        local edge = stroke(card, clear and GREEN or accent, 1.5, open and 0.45 or 0.8)
        box(card, 0, 0, 6, 108, accent, { tr = open and 0 or 0.5, name = "Accent" })
        text(card, "0" .. (c + 1), 22, 0, 60, 108, 34, accent:Lerp(WHITE, 0.15), { font = B })
        for i = 1, math.min(5, #planets) do -- 이 이야기의 행성들
            orb(card, 118 + (i - 1) * 42, 54 + (i % 2 == 0 and 12 or -10), 26 + i * 5, open and hex(StoryData.planet(planets[i]).accentCss) or Color3.fromRGB(90, 96, 112), i == 5)
        end
        text(card, camp.nameKo, 346, 18, 350, 28, 21, WHITE, { font = B })
        text(card, camp.subKo, 346, 46, 350, 20, 14, Color3.fromRGB(200, 214, 234))
        text(card, string.format("%d행성 · %d스테이지 · 보스 %d종", #planets, total, #planets), 346, 70, 350, 18, 13, Color3.fromRGB(150, 176, 204))
        local secret = camp.secret and not clear
        local rw = box(card, 706, 24, 150, 60, GOLD, { r = 11, tr = 0.9 })
        stroke(rw, GOLD, 1, 0.65)
        text(rw, "보상 · " .. (SLOT[camp.rewardSlot] or ""), 0, 8, 150, 18, 12, GOLD, { x = Enum.TextXAlignment.Center })
        text(rw, secret and "???" or (camp.secret and "오버로드 멸망포" or camp.rewardKo), 0, 28, 150, 24, 16, secret and PINK or Color3.fromRGB(255, 230, 168), { font = B, x = Enum.TextXAlignment.Center })
        text(card, clear and "완료" or (n .. "/" .. total), 862, 0, 76, 108, 17, clear and GREEN or CYAN, { font = B, x = Enum.TextXAlignment.Center })
        text(card, open and "→" or "🔒", 940, 0, 40, 108, 26, Color3.fromRGB(216, 180, 255), { font = B, x = Enum.TextXAlignment.Center })
        card.MouseEnter:Connect(function() edge.Transparency = 0 edge.Thickness = 2.5 end)
        card.MouseLeave:Connect(function() edge.Transparency = open and 0.45 or 0.8 edge.Thickness = 1.5 end)
        card.Activated:Connect(function()
            if not open then warnFoot("이전 이야기를 먼저 클리어하세요") return end
            Sfx.play("click")
            showCampaign(c, 1)
            if not bookSeen[c] and n == 0 then openBook(c) end
        end)
    end
end

showList = function(dir)
    closeSheet()
    view = nil
    titleLabel.Text = "스토리 모드 · 이야기 선택"
    subLabel.Text = "네 개의 이야기 · 네 개의 보상"
    backBtn.Visible, bookBtn.Visible = false, false
    setProgress(StoryData.clearedCount(prof()), StoryData.TOTAL_STAGES, "전체 진행도")
    setFoot(string.format('첫 클리어 <font color="#ffd166">+%d₵</font>   ·   사망 <font color="#ff7d95">%d₵</font>   ·   행성 5스테이지 클리어 → 다음 행성   ·   이야기 완료 → 모자 · 몸통 · 바지 · <font color="#ff9ad5">???</font>', StoryData.FIRST_CLEAR_COIN, StoryData.DEATH_COIN))
    newPage(dir, buildList)
end

-- ── ② 행성 지도 ─────────────────────────────────────────────────────────────
local NODE_X, NODE_Y = { 30, 216, 402, 588, 752 }, { 14, 40, 14, 40, 14 }
local function buildCampaign(p)
    for c = 0, 3 do -- 부별 탭
        local open = StoryData.campUnlocked(prof(), c)
        local accent = hex(StoryData.campaign(c).accent)
        button(p, "Part_" .. c, string.format("%d부 %s%s", c + 1, StoryData.campaign(c).shortKo, open and "" or " 🔒"), 4 + c * 250, 4, 242, 36,
            c == view and accent:Lerp(BLACK, 0.45) or Color3.fromRGB(22, 28, 48), function()
                if c == view then return end
                if not open then warnFoot("이전 이야기를 먼저 클리어하세요") return end
                showCampaign(c, c > view and 1 or -1)
                if not bookSeen[c] and StoryData.campClearedCount(prof(), c) == 0 then openBook(c) end
            end, { size = 14, line = accent, lineTr = c == view and 0 or 0.7, textColor = open and WHITE or Color3.fromRGB(130, 138, 156) })
    end
    local list = Instance.new("ScrollingFrame")
    list.Name = "Planets"
    list.BackgroundTransparency = 1
    list.BorderSizePixel = 0
    list.Position = UDim2.fromOffset(0, 48)
    list.Size = UDim2.fromOffset(W, BODY_H - 48)
    list.ScrollBarThickness = 6
    list.ZIndex = 2
    list.Parent = p
    local planets = StoryData.planetsOfCamp(view)
    list.CanvasSize = UDim2.fromOffset(0, #planets * 160)
    local current = nil
    for i, pIdx in ipairs(planets) do
        local def = StoryData.planet(pIdx)
        local accent = hex(def.accentCss)
        local open = StoryData.planetUnlocked(prof(), pIdx)
        local done, nextStage = 0, nil
        for s = 1, StoryData.STAGE_COUNT do
            if StoryData.cleared(prof(), def.id .. "-" .. s) then done += 1 else nextStage = nextStage or s end
        end
        if nextStage and not current then current = i end
        local card = box(list, 4, (i - 1) * 160, 984, 152, WHITE, { r = 16, name = "Planet_" .. def.id, clip = true })
        gradient(card, { accent:Lerp(Color3.fromRGB(13, 18, 36), open and 0.7 or 0.92), Color3.fromRGB(9, 13, 27) }, 20)
        stroke(card, i == current and GOLD or accent, i == current and 2 or 1, i == current and 0.2 or 0.65)
        box(card, 0, 0, 5, 152, accent, { tr = open and 0 or 0.6 })
        orb(card, 76, 78, 92, open and accent or Color3.fromRGB(84, 90, 106), i % 2 == 0)
        local num = box(card, 14, 10, 26, 26, accent, { circle = true, z = 5 })
        text(num, tostring(i), 0, 0, 26, 26, 14, Color3.fromRGB(6, 18, 28), { font = B, x = Enum.TextXAlignment.Center })
        text(card, string.format('%s  <font size="11" color="#8fb8d8">%s</font>', def.nameKo, string.upper(def.nameEn)), 158, 8, 480, 26, 19, WHITE, { font = B, rich = true })
        text(card, def.hintKo, 158, 34, 480, 18, 13, Color3.fromRGB(150, 180, 206))
        text(card, open and ("보스 · " .. def.boss.ko) or "🔒 이전 행성을 먼저 클리어", 640, 8, 210, 26, 14, open and Color3.fromRGB(255, 176, 192) or Color3.fromRGB(255, 200, 120), { x = Enum.TextXAlignment.Right })
        text(card, done >= 5 and "5/5 클리어" or (done .. "/5"), 856, 8, 116, 26, 15, done >= 5 and GREEN or CYAN, { font = B, x = Enum.TextXAlignment.Right })
        -- 길과 스테이지 5개
        local path = box(card, 150, 58, 826, 92, BLACK, { tr = 1, name = "Path" })
        for s = 1, 4 do -- 점선
            local a, b2 = Vector2.new(NODE_X[s] + 24, NODE_Y[s] + 24), Vector2.new(NODE_X[s + 1] + 24, NODE_Y[s + 1] + 24)
            local walked = StoryData.cleared(prof(), def.id .. "-" .. s)
            for k = 2, 11 do
                local q = a:Lerp(b2, k / 13)
                box(path, q.X - 5, q.Y - 2, 10, 4, walked and GREEN or Color3.fromRGB(190, 225, 255), { r = 2, tr = walked and 0.1 or 0.6, rot = math.deg(math.atan2(b2.Y - a.Y, b2.X - a.X)), name = "Dash" })
            end
        end
        for s = 1, StoryData.STAGE_COUNT do
            local cleared = StoryData.cleared(prof(), def.id .. "-" .. s)
            local unlocked = StoryData.stageUnlocked(prof(), pIdx, s)
            local boss = s == StoryData.STAGE_COUNT
            local isNext = unlocked and s == nextStage
            local d = boss and 54 or 48
            local node = box(path, NODE_X[s], NODE_Y[s], d, d, cleared and Color3.fromRGB(24, 92, 60) or (boss and Color3.fromRGB(74, 18, 40) or Color3.fromRGB(14, 28, 48)),
                { class = "TextButton", circle = true, z = 4, name = "Stage_" .. s, tr = unlocked and 0 or 0.45 })
            node.Text = ""
            local line = stroke(node, cleared and GREEN or (isNext and GOLD or (boss and Color3.fromRGB(255, 93, 127) or Color3.fromRGB(140, 190, 230))), isNext and 3.5 or 2, unlocked and 0.1 or 0.7)
            text(node, unlocked and tostring(s) or "🔒", 0, boss and 7 or 5, d, 24, unlocked and 19 or 15, cleared and Color3.fromRGB(200, 255, 224) or WHITE, { font = B, x = Enum.TextXAlignment.Center, z = 5 })
            text(node, cleared and "CLEAR" or (boss and "BOSS" or "STAGE"), 0, boss and 30 or 27, d, 12, 9, cleared and GREEN or (boss and PINK or Color3.fromRGB(150, 190, 220)), { x = Enum.TextXAlignment.Center, z = 5 })
            if isNext then
                TweenService:Create(line, TweenInfo.new(0.8, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Transparency = 0.7 }):Play()
                local mx = boss and NODE_X[s] - 46 or NODE_X[s] + d + 6
                local me = box(path, mx, NODE_Y[s] - 6, 40, 40, Color3.fromRGB(20, 40, 66), { class = "ImageLabel", circle = true, z = 6, name = "Me" })
                me.Image = string.format("rbxthumb://type=AvatarHeadShot&id=%d&w=48&h=48", player.UserId)
                stroke(me, GOLD, 2, 0)
                TweenService:Create(me, TweenInfo.new(0.9, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Position = UDim2.fromOffset(mx, NODE_Y[s] - 11) }):Play()
            end
            node.Activated:Connect(function()
                if not open then warnFoot("이전 행성을 먼저 클리어하세요") return end
                if not unlocked then warnFoot("이전 스테이지를 먼저 클리어하세요") return end
                Sfx.play("click")
                openSheet(pIdx, s)
            end)
        end
    end
    list.CanvasPosition = Vector2.new(0, math.max(0, ((current or 1) - 1) * 160 - 20))
end

showCampaign = function(c, dir)
    closeSheet()
    view = c
    local camp = StoryData.campaign(c)
    local n, total = StoryData.campClearedCount(prof(), c), StoryData.CAMP_STAGES[c + 1]
    local clear = StoryData.campAllClear(prof(), c)
    titleLabel.Text = camp.nameKo
    subLabel.Text = camp.subKo
    backBtn.Visible, bookBtn.Visible = true, true
    setProgress(n, total, "진행도")
    setFoot(string.format('길 위의 스테이지를 누르면 브리핑이 열립니다   ·   이야기 보상 → %s <font color="#ff9ad5">%s</font>%s', SLOT[camp.rewardSlot] or "",
        camp.secret and (clear and "오버로드 멸망포" or "???") or camp.rewardKo, clear and '   ·   <font color="#9dffc4">이야기 완료!</font>' or ""))
    newPage(dir, buildCampaign)
end

-- ── 옛날 책 (이야기마다 5장) ─────────────────────────────────────────────────
local book = nil
local BW, BH = 780, 520

-- 최종 보스를 이긴 뒤의 에필로그 (원본 STORY_EPILOGUE)
local EPILOGUE = {
    { k = { ko = "에필로그 · 재의 별" }, t = { ko = "도시의 심장이 멈췄다" },
        b = { ko = "멸망의 오버로드가 무너지자 거대한 검은 광장에 처음으로 별빛이 내려앉았습니다. 부서진 왕좌 위로 재가 눈처럼 흩날렸고, 방위대의 무전기에는 오랫동안 잡음만 흘렀습니다." } },
    { k = { ko = "에필로그 · 마지막 신호" }, t = { ko = "“여기는 방위대 — 생존자 확인.”" },
        b = { ko = "오퍼레이터 하늘의 목소리가 다시 들려왔습니다. 무너진 탑 너머로 아군의 불빛이 하나, 둘. 네 개의 이야기를 건너온 방위대원 곁에 새벽이 밝아오고 있었습니다." } },
    { k = { ko = "에필로그 · 이야기의 끝" }, t = { ko = "그리고 옛날 책이 덮인다" },
        b = { ko = "네 개의 캠페인, 125개의 별. 전설의 장비가 모두 빛나고, 오래된 책의 마지막 장이 조용히 접힙니다. — SPACE FPS: 방위대의 이야기, 여기서 끝." } },
}
local function drawEpilogue(art, i)
    local w, h = art.Size.X.Offset, art.Size.Y.Offset
    local rng = Random.new(90 + i)
    local SHADE = Color3.fromRGB(44, 32, 40)
    if i == 1 then -- 부서진 왕좌 위로 내리는 별빛과 재
        gradient(art, { Color3.fromRGB(16, 14, 30), Color3.fromRGB(62, 48, 66), Color3.fromRGB(170, 140, 128) }, 90)
        stars(art, w, h * 0.7, 80, 91, 2)
        for k = -1, 1 do
            local ray = box(art, w / 2 + k * 92 - 40, -30, 80, h, Color3.fromRGB(255, 240, 205), { rot = k * -9, z = 3 })
            gradient(ray, { WHITE, WHITE }, 90, { 0.55, 1 })
        end
        box(art, w / 2 - 62, h - 150, 124, 160, SHADE, { rot = -4, z = 4 })
        for _, q in ipairs({ { -62, 190, -4 }, { -22, 168, 3 }, { 18, 205, -3 }, { 52, 128, 24 } }) do box(art, w / 2 + q[1], h - q[2], 18, 120, SHADE:Lerp(BLACK, 0.25), { rot = q[3], z = 4 }) end
        for k = 0, 14 do box(art, w * k / 14 - 30, h - rng:NextNumber(14, 40), rng:NextNumber(40, 84), 60, SHADE:Lerp(BLACK, 0.4), { rot = rng:NextNumber(-14, 14), z = 5 }) end
        for _ = 1, 46 do
            local d = rng:NextNumber(2, 5)
            local ash = box(art, rng:NextNumber(0, w), rng:NextNumber(-h, h * 0.6), d, d, Color3.fromRGB(236, 226, 214), { circle = true, tr = 0.25, z = 6 })
            TweenService:Create(ash, TweenInfo.new(rng:NextNumber(7, 14), Enum.EasingStyle.Linear, Enum.EasingDirection.In, -1), { Position = ash.Position + UDim2.fromOffset(rng:NextNumber(-40, 40), h) }):Play()
        end
    elseif i == 2 then -- 무너진 탑 너머로 밝아오는 새벽, 하나둘 켜지는 불빛
        gradient(art, { Color3.fromRGB(58, 66, 120), Color3.fromRGB(236, 150, 128), Color3.fromRGB(255, 226, 164) }, 90)
        stars(art, w, h * 0.35, 30, 92, 2)
        for k = 4, 0, -1 do box(art, w / 2 - 70 - k * 34, h * 0.62 - 70 - k * 34, 140 + k * 68, 140 + k * 68, Color3.fromRGB(255, 236, 176), { circle = true, tr = k == 0 and 0 or 0.8, z = 3 }) end
        local n = 0
        for k = 0, 17 do
            local tw, th = rng:NextNumber(26, 58), rng:NextNumber(50, 165)
            local x = w * k / 17 - tw / 2
            box(art, x, h - th, tw, th + 30, SHADE:Lerp(Color3.fromRGB(96, 60, 84), rng:NextNumber(0, 0.5)), { rot = rng:NextNumber(-3, 3), z = 4 })
            if k % 2 == 0 then
                n += 1
                local lamp = box(art, x + tw / 2 - 4, h - th * 0.6, 9, 9, Color3.fromRGB(255, 240, 170), { circle = true, tr = 1, z = 6 })
                stroke(lamp, Color3.fromRGB(255, 210, 120), 4, 0.55)
                TweenService:Create(lamp, TweenInfo.new(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.Out, 0, false, 0.5 + n * 0.45), { BackgroundTransparency = 0 }):Play()
            end
        end
    else -- 모든 별이 돌아온 우주와 덮이는 책
        gradient(art, { Color3.fromRGB(24, 20, 54), Color3.fromRGB(98, 74, 128), Color3.fromRGB(246, 204, 150) }, 90)
        stars(art, w, h, 125, 93, 2)
        for k = 0, 24 do
            local a = k / 25 * math.pi * 2 - math.pi / 2
            local color = hex(StoryData.planet(k).accentCss)
            orb(art, w / 2 + math.cos(a) * 300, h * 0.46 + math.sin(a) * 104, 26, color, false, 3)
        end
        local glow = box(art, w / 2 - 92, h * 0.46 - 92, 184, 184, GOLD, { circle = true, tr = 0.8, z = 3 })
        TweenService:Create(glow, TweenInfo.new(1.8, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { BackgroundTransparency = 0.6 }):Play()
        for _, side in ipairs({ -1, 1 }) do
            box(art, w / 2 + (side < 0 and -74 or 2), h * 0.46 - 44, 72, 92, Color3.fromRGB(92, 58, 34), { r = 5, rot = side * 5, z = 6 })
            local leaf = box(art, w / 2 + (side < 0 and -68 or 4), h * 0.46 - 40, 64, 82, PAPER, { r = 3, rot = side * 5, z = 7 })
            for q = 1, 6 do box(leaf, 8, 8 + q * 10, 46, 2, Color3.fromRGB(120, 96, 64), { tr = 0.5, z = 8 }) end
        end
    end
end

local function drawArt(art, camp, i)
    if camp.epilogue then return drawEpilogue(art, i) end
    local accent = hex(camp.accent)
    local w, h = art.Size.X.Offset, art.Size.Y.Offset
    gradient(art, { Color3.fromRGB(30, 18, 26), accent:Lerp(Color3.fromRGB(70, 44, 30), 0.55), Color3.fromRGB(226, 190, 140) }, 90)
    stars(art, w, h * 0.7, 46, camp.idx * 10 + i, 2)
    local planets = StoryData.planetsOfCamp(camp.idx)
    local function planetColor(k) return hex(StoryData.planet(planets[math.clamp(k, 1, #planets)]).accentCss) end
    local function float(inst, dy, sec)
        TweenService:Create(inst, TweenInfo.new(sec, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Position = inst.Position + UDim2.fromOffset(0, dy) }):Play()
    end
    if i == 1 then -- 고요한 우주
        float((orb(art, w * 0.68, h * 0.42, 150, planetColor(1), true, 3)), 8, 3)
        orb(art, w * 0.2, h * 0.3, 46, planetColor(2), false, 3)
    elseif i == 2 then -- 하늘의 검은 틈
        for k = 4, 0, -1 do
            local rift = box(art, w / 2 - 190 - k * 16, h * 0.34 - 14 - k * 9, 380 + k * 32, 28 + k * 18, k == 0 and BLACK or accent, { circle = true, tr = k == 0 and 0 or 0.72 + k * 0.05, rot = -8, z = 3 })
            if k == 0 then stroke(rift, accent:Lerp(WHITE, 0.4), 2, 0.1) end
        end
        local rng = Random.new(5)
        for _ = 1, 16 do box(art, rng:NextNumber(w * 0.28, w * 0.72), h * rng:NextNumber(0.42, 0.72), 3, rng:NextNumber(18, 54), accent:Lerp(WHITE, 0.3), { tr = 0.35, rot = 10, z = 4 }) end
    elseif i == 3 then -- 다시 모인 희망
        local halo = box(art, w / 2 - 105, h * 0.42 - 105, 210, 210, GOLD, { circle = true, tr = 0.82, z = 3 })
        stroke(halo, GOLD, 3, 0.2)
        for k = 0, 4 do
            local a = math.rad(-90 + k * 72)
            orb(art, w / 2 + math.cos(a) * 105, h * 0.42 + math.sin(a) * 105, 40, planetColor(k + 1), false, 4)
        end
        float((orb(art, w / 2, h * 0.42, 84, accent, true, 4)), 5, 2.4)
    elseif i == 4 then -- 전선 지도
        local n = math.min(#planets, 10)
        for k = 1, n do
            local x, y = w * (0.08 + 0.84 * (k - 1) / (n - 1)), h * (k % 2 == 0 and 0.55 or 0.3)
            if k < n then
                local x2, y2 = w * (0.08 + 0.84 * k / (n - 1)), h * ((k + 1) % 2 == 0 and 0.55 or 0.3)
                for q = 1, 7 do box(art, x + (x2 - x) * q / 8 - 3, y + (y2 - y) * q / 8 - 2, 6, 4, PAPER, { r = 2, tr = 0.2, z = 3 }) end
            end
            orb(art, x, y, (n > 5 and 40 or 58) + (k == n and 20 or 0), planetColor(k), k == n, 4)
        end
    else -- 마지막 장: 출격
        local im = box(art, 0, 0, w, h, BLACK, { class = "ImageLabel", tr = 1, z = 3 })
        im.Image = UIImages.MODES.story
        im.ScaleType = Enum.ScaleType.Crop
        im.ImageColor3 = Color3.fromRGB(255, 232, 200)
        local veil = box(art, 0, h * 0.55, w, h * 0.45, PAPER, { z = 5 })
        gradient(veil, { WHITE, WHITE }, 90, { 1, 0.1 })
    end
    if i < 5 then -- 앞쪽 산맥
        for k = 0, 8 do
            local s = 130 + (k * 47 % 60)
            box(art, w * k / 8 - s / 2, h - s * 0.34, s, s, Color3.fromRGB(52, 34, 26):Lerp(BLACK, (k % 3) * 0.14), { rot = 45, z = 6, name = "Ridge" })
        end
    end
end

local function closeBook()
    local b = book
    book = nil
    if not b then return end
    b.root:Destroy()
    if b.onEnd then b.onEnd() end
end

-- 뒤표지: 마지막 장이 접힌 뒤 책이 덮인다
local function backCover()
    local p = box(book.frame, 0, 0, BW, BH, WHITE, { name = "BackCover", clip = true })
    gradient(p, { Color3.fromRGB(104, 66, 38), Color3.fromRGB(66, 40, 24), Color3.fromRGB(40, 24, 15) }, 60)
    for _, m in ipairs({ 18, 28 }) do stroke(box(p, m, m, BW - m * 2, BH - m * 2, BLACK, { tr = 1, r = 8, z = 3 }), GOLD, m == 18 and 2.5 or 1, 0.25) end
    text(p, "SPACE FPS", 0, 178, BW, 52, 42, GOLD, { font = S, x = Enum.TextXAlignment.Center })
    text(p, "방위대의 이야기", 0, 236, BW, 34, 24, Color3.fromRGB(250, 226, 180), { font = S, x = Enum.TextXAlignment.Center })
    text(p, "— 끝 —", 0, 296, BW, 28, 18, Color3.fromRGB(222, 188, 140), { font = S, x = Enum.TextXAlignment.Center })
    return p
end

local function bookPage(i)
    local camp, camps = book.camp, book.camp.pages
    local pg = camps[i]
    local p = box(book.frame, 0, 0, BW, BH, WHITE, { name = "BookPage", clip = true })
    gradient(p, { Color3.fromRGB(244, 234, 210), PAPER, Color3.fromRGB(214, 198, 162) }, 65)
    local art = box(p, 18, 18, BW - 36, 286, WHITE, { clip = true, name = "Art" })
    drawArt(art, camp, i)
    local rim = box(p, 9, 9, BW - 18, BH - 18, BLACK, { tr = 1, z = 9 })
    stroke(rim, Color3.fromRGB(80, 55, 25), 1, 0.5)
    text(p, pg.k.ko, 48, 318, 400, 18, 13, Color3.fromRGB(106, 83, 50), { font = S })
    text(p, pg.t.ko, 48, 338, BW - 96, 38, 28, Color3.fromRGB(28, 20, 9), { font = S })
    box(p, 48, 380, BW - 96, 1, Color3.fromRGB(80, 55, 25), { tr = 0.6 })
    text(p, pg.b.ko, 48, 390, BW - 96, 92, 18, INK, { font = S, wrap = true, y = Enum.TextYAlignment.Top })
    text(p, i .. " / " .. #camps, BW - 120, BH - 34, 90, 18, 13, Color3.fromRGB(106, 83, 50), { font = S, x = Enum.TextXAlignment.Right })
    return p
end

local function showBook(camp, onEnd)
    closeBook()
    local r = box(canvas, -1500, -1500, 4000, 4000, WHITE, { z = 30, name = "Book" })
    r.Active = true
    gradient(r, { Color3.fromRGB(24, 18, 13), Color3.fromRGB(46, 36, 26), Color3.fromRGB(14, 10, 7) }, 60)
    local frame = box(r, 1500 + (W - BW) / 2, 1500 + 44, BW, BH, BLACK, { tr = 1, name = "BookFrame", clip = true, z = 3 })
    box(r, 1500 + (W - BW) / 2 - 12, 1500 + 40, BW + 20, BH + 10, Color3.fromRGB(58, 38, 24), { r = 8, z = 2 }) -- 표지
    book = { root = r, frame = frame, camp = camp, index = 1, onEnd = onEnd }
    local lastText = camp.epilogue and "책을 덮는다 →" or "이야기 시작 →"
    book.page = bookPage(1)
    local nextBtn
    nextBtn = button(r, "BookNext", "다음 장 →", 1500 + W - 152, 1500 + H - 48, 150, 44, Color3.fromRGB(40, 30, 20), function()
        if not book or book.busy then return end
        if book.index >= #book.camp.pages then
            if not camp.epilogue then closeBook() return end
            book.busy = true
            local mine = book
            nextBtn.Visible = false
            turnPage(frame, book.page, backCover(), 1, 1.3, PAPER)
            Sfx.play("slide", 0.8, 1)
            task.delay(4.4, function() if book == mine then closeBook() end end)
            return
        end
        book.busy = true
        book.index += 1
        local old, new = book.page, bookPage(book.index)
        book.page = new
        turnPage(frame, old, new, 1, 0.75, PAPER)
        Sfx.play("slide", 0.7, 1.4)
        nextBtn.Text = book.index >= #book.camp.pages and lastText or "다음 장 →"
        task.delay(0.8, function() if book then book.busy = false end end)
    end, { z = 8, size = 16, textColor = Color3.fromRGB(255, 233, 194), line = GOLD, lineTr = 0.5 })
    button(r, "BookSkip", "건너뛰기", 1500 + W - 122, 1500, 120, 38, GOLD, closeBook, { z = 8, textColor = Color3.fromRGB(35, 20, 5) })
end

openBook = function(c)
    bookSeen[c] = true
    showBook(StoryData.campaign(c))
end

-- 엔딩: 이야기 선택 화면 없이 에필로그 책만 연다
function StoryScreen.openEpilogue(onEnd)
    fit()
    local order = gui.DisplayOrder
    gui.DisplayOrder, gui.Enabled = 79, true -- 하얀 장면(80) 바로 아래에서 준비한다
    showBook({ epilogue = true, pages = EPILOGUE }, function()
        gui.DisplayOrder, gui.Enabled = order, isOpen
        if onEnd then onEnd() end
    end)
end

-- ── 바깥에서 쓰는 함수 ──────────────────────────────────────────────────────
function StoryScreen.setup(context) ctx = context end
function StoryScreen.isOpen() return isOpen end

function StoryScreen.open()
    if isOpen then return end
    isOpen = true
    fit()
    gui.Enabled = true
    showList(0)
end

-- 프로필이 바뀌었을 때 (브리핑·책을 읽는 중이면 그대로 둔다)
function StoryScreen.refresh()
    if not isOpen or sheet or book then return end
    if view then showCampaign(view, 0) else showList(0) end
end

function StoryScreen.close()
    if not isOpen then return end
    isOpen = false
    closeSheet()
    closeBook()
    gui.Enabled = false
    if ctx and ctx.onClose then ctx.onClose() end
end

return StoryScreen
