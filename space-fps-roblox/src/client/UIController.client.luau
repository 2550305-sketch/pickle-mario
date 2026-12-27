--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — UIController (LocalScript, StarterPlayer.StarterPlayerScripts.Client)
--
--  로그인 UI 없음 — 로블록스 UserId 프로필(ProfileSync)로 바로 쓴다.
--  메뉴 버튼(왼쪽) · 대기실 부스 발판(UiEvent)으로 여는 패널 :
--    · 상점      총 26종(ar + 상점 25종) · 의상 73벌 · 정렬(기본순/낮은 가격순/높은 가격순/보유순)
--    · 옷장      모자 24 · 상의 25 · 바지 24 — 구매·장착(모자/상의/바지 슬롯)
--    · 총 훈련   훈련 Lv.0~10 (50+40Lv 코인 · 1+⌊Lv/3⌋ 파편) · 한계돌파 11+ (600+250(b-1)+60(b-1)² 코인 · 4+b 파편)
--    · 미션      7일 출석(24h 간격 · 48h 초과 시 Day 1) · 일일 3 · 주간 2 (풀 50종)
--    · 스토리    4부작 25행성 125스테이지 선택기 (행성 5스테이지 = 25 · 캠페인별 25/25/25/50)
--    · 모드      모드(사격장·배틀·AI 대전·솔로/다인 서바이벌·공용/개인 공터) × 맵 7개 × 난이도 3개
--                + AI 대전 1대1/2대2/3인/4인 · 입장(EnterMode) · 나가기(LeaveMode)
--    · 설정      감도 · 배경음량 · 효과음량 · 화면 흔들림(반동 연출) · 품질 · 키 안내 (로블록스 계정 이름/UserId 표시)
--  화면 크기에 맞춰 UIScale 로 반응형 축소한다 (모바일 1280×720 미만에서도 잘리지 않게).
-- ============================================================================

local GuiService = game:GetService("GuiService")
local Lighting = game:GetService("Lighting")
local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Outfits = require(Shared:WaitForChild("Outfits"))
local Missions = require(Shared:WaitForChild("Missions"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Modes = require(Shared:WaitForChild("Modes"))
local Badges = require(Shared:WaitForChild("Badges"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local WeaponModels = require(Shared:WaitForChild("WeaponModels"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local UIImages = require(Shared:WaitForChild("UIImages"))
local remotes = Remotes.client()

local touchMode = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
local ATTRS = GameConfig.ATTRS

-- ── 상태 ──────────────────────────────────────────────────────────────────────
local profile = nil      -- ProfileSync 사본
local modeState = nil
local currentPanel = nil -- "shop" | "wardrobe" | "training" | "missions" | "story" | "modes" | "settings" | nil
local shopTab = "weapons"
local wardrobeSlot = "hat"
local missionsTab = "attendance"
local storyCamp = 0
local storyPlanet = 0
local storyStage = 1
local modeSel = { mode = "battle", mapId = "neon", diff = "normal", duelOpt = "1v1" }
local renderPanel -- forward (아래에서 정의)
local panel -- forward (아래에서 생성)
local gameSelect, gsScale -- PLAY → "게임 선택" 전체 화면 (아래에서 생성)
local passesInfo = { passes = {}, coinMult = 1, xpMult = 1, loadoutSlots = 1, starterClaimed = false, reviveCredits = 0, reviveProductId = 0, revivePrice = 9 }
local modeCounts = { counts = {}, queue = {} }
local queueState = nil       -- { mode, count, need, timeLeft } | nil
local queueStartedAt = nil   -- 매칭 시작 시각(os.clock) — 경과 스톱워치(MM:SS) 기준
local queueBanner, queueStopwatch, queueCountLabel, queueCancelBtn, queueStartBtn
local gameSelectBlur = nil
local cardCountLabels = {}   -- [modeId] = TextLabel ("플레이 중 N명")
local cardQueueLabels = {}   -- [modeId] = TextLabel ("대기열 N명")
local previewWeaponId = nil
local previewRefs = nil
local previewModel = nil
local previewYaw = 0
local closePanels -- forward
local renderGameSelect -- forward
local refreshCardCounts -- forward
local renderShopWeapons, renderOutfits, renderTraining, renderMissions, renderStory, renderModes, renderSettings, renderCommunity
local communityTab = "posts"          -- 공지/패치노트(announcements) · 자유/피드백(posts) · 명예의 전당(leaderboards)
local communityData = { announcements = {}, posts = {}, leaderboards = {}, lbMeta = {} }
local playBtn -- forward (상단 중앙 PLAY 버튼 · 아래에서 생성)
local menuBar -- forward

local function shortNum(n)
    n = math.floor((n or 0) + 0.5)
    if n >= 1000000 then return string.format("%.1fM", n / 1000000) end
    if n >= 10000 then return string.format("%.1fK", n / 1000) end
    return tostring(n)
end

local function fmtTime(sec)
    sec = math.max(0, math.floor(sec or 0))
    return string.format("%d:%02d", math.floor(sec / 60), sec % 60)
end

-- ── GUI 기본 ──────────────────────────────────────────────────────────────────
local gui = Instance.new("ScreenGui")
gui.Name = "SpaceFPS_UI"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 20
gui.Parent = playerGui

local root = Instance.new("Frame")
root.Name = "Root"
root.AnchorPoint = Vector2.new(0.5, 0.5)
root.Position = UDim2.fromScale(0.5, 0.5)
root.Size = UDim2.fromOffset(920, 660)
root.BackgroundTransparency = 1
root.Parent = gui
local uiScale = Instance.new("UIScale")
uiScale.Scale = 1
uiScale.Parent = root

local function updateScale()
    local cam = Workspace.CurrentCamera
    local vp = cam and cam.ViewportSize or Vector2.new(1280, 720)
    -- lay everything out below the Roblox top bar, which takes clicks
    local top = 50
    local availH = vp.Y - top
    uiScale.Scale = math.clamp(math.min(vp.X / 1000, availH / 690), 0.45, 1)
    root.Position = UDim2.new(0.5, 0, 0, top + availH / 2)
    -- "게임 선택" 전체 화면(1160×660)도 화면 크기에 맞춰 반응형 축소 (모바일에서도 안 잘림)
    if gsScale then
        local gs = math.min(vp.X / 1200, vp.Y / 700)
        gsScale.Scale = math.clamp(gs, 0.42, 1.12)
        -- UIScale also shrinks the backdrop, so size it inversely to keep it full-screen and centred
        gameSelect.Size = UDim2.fromScale(1 / gsScale.Scale, 1 / gsScale.Scale)
    end
end
task.spawn(function()
    while true do
        updateScale()
        task.wait(0.5)
    end
end)
updateScale()

local ACCENT = Color3.fromRGB(56, 232, 255)
local GOLD = Color3.fromRGB(255, 207, 92)
local GREEN = Color3.fromRGB(77, 255, 158)
local RED = Color3.fromRGB(255, 90, 110)
local PANEL_BG = Color3.fromRGB(8, 16, 26)

local function corner(parent, r)
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(0, r or 10)
    c.Parent = parent
    return c
end

-- ScreenGui 는 전역 ZIndex 를 쓴다 → 값을 안 주면 부모 배경보다 한 층 위에 그려야 가려지지 않는다
local function childZ(parent)
    return parent:IsA("GuiObject") and parent.ZIndex + 1 or 2
end

local function makeLabel(parent, text, props, namedProps)
    -- (parent, text, props) and (parent, name, text, props) are both used in this file
    local labelName
    if type(props) == "string" then
        labelName, text, props = text, props, namedProps
    end
    props = props or {}
    local l = Instance.new("TextLabel")
    l.Name = labelName or props.name or "Label"
    l.BackgroundTransparency = props.bgTransparency or 1
    l.BackgroundColor3 = props.bg or PANEL_BG
    l.Font = props.font or Enum.Font.GothamBold
    l.TextColor3 = props.color or Color3.fromRGB(230, 242, 250)
    l.TextSize = props.size or 16
    l.Text = text
    l.TextXAlignment = props.xAlign or Enum.TextXAlignment.Left
    l.TextYAlignment = props.yAlign or Enum.TextYAlignment.Center
    l.TextWrapped = props.wrap == true
    l.Size = props.sz or UDim2.new(1, 0, 0, 24)
    l.Position = props.pos or UDim2.fromOffset(0, 0)
    l.LayoutOrder = props.order or 0
    l.ZIndex = props.zindex or childZ(parent)
    l.Parent = parent
    if props.corner then corner(l, props.corner) end
    return l
end

-- ── v7.52 Sci-Fi 글래스 테마 도우미 (UICorner · UIStroke · UIGradient · TweenService 피드백) ──
local function addStroke(parent, color, thickness, transparency)
    local st = Instance.new("UIStroke")
    st.Color = color or ACCENT
    st.Thickness = thickness or 1.2
    st.Transparency = transparency or 0.45
    st.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
    st.Parent = parent
    return st
end

local function addGradient(parent, c1, c2, rotDeg, transSeq)
    local g = Instance.new("UIGradient")
    g.Color = ColorSequence.new(c1, c2)
    g.Rotation = rotDeg or 90
    if transSeq then g.Transparency = transSeq end
    g.Parent = parent
    return g
end

local function tweenTo(inst, props, time, style, dir)
    local t = TweenService:Create(inst, TweenInfo.new(time or 0.18, style or Enum.EasingStyle.Quint, dir or Enum.EasingDirection.Out), props)
    t:Play()
    return t
end

local Sfx = require(script.Parent:WaitForChild("SoundController"))
local function addHoverFeedback(b, baseColor, hoverColor)
    local hs = Instance.new("UIScale")
    hs.Scale = 1
    hs.Parent = b
    b.MouseEnter:Connect(function()
        Sfx.play("hover")
        tweenTo(hs, { Scale = 1.045 }, 0.12, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
        if hoverColor then tweenTo(b, { BackgroundColor3 = hoverColor }, 0.12) end
    end)
    b.MouseLeave:Connect(function()
        tweenTo(hs, { Scale = 1 }, 0.14, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
        if hoverColor and baseColor then tweenTo(b, { BackgroundColor3 = baseColor }, 0.14) end
    end)
    b.Activated:Connect(function()
        Sfx.play("click")
        -- 버튼 누름 피드백 (살짝 눌렀다 튀어오름)
        tweenTo(hs, { Scale = 0.94 }, 0.05, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
        task.delay(0.06, function()
            if b.Parent then tweenTo(hs, { Scale = 1.04 }, 0.12, Enum.EasingStyle.Back, Enum.EasingDirection.Out) end
        end)
    end)
end

local function makeButton(parent, text, props)
    props = props or {}
    local b = Instance.new("TextButton")
    b.Name = props.name or "Button"
    b.Text = text
    b.AutoButtonColor = false
    b.BackgroundColor3 = props.color or Color3.fromRGB(18, 36, 54)
    b.BackgroundTransparency = props.bgTr or 0
    b.Font = props.font or Enum.Font.GothamBold
    b.TextColor3 = props.textColor or Color3.fromRGB(235, 245, 252)
    b.TextSize = props.size or 15
    b.TextWrapped = props.wrap == true
    b.Size = props.sz or UDim2.fromOffset(96, 34)
    b.Position = props.pos or UDim2.fromOffset(0, 0)
    b.AnchorPoint = props.anchor or Vector2.new(0, 0)
    b.BorderSizePixel = 0
    b.LayoutOrder = props.order or 0
    b.ZIndex = props.zindex or childZ(parent)
    b.Parent = parent
    corner(b, props.radius or 8)
    addStroke(b, props.stroke or (props.color and props.color:Lerp(Color3.new(1, 1, 1), 0.45) or ACCENT), 1.2, 0.5)
    addHoverFeedback(b, b.BackgroundColor3, b.BackgroundColor3:Lerp(Color3.new(1, 1, 1), 0.14))
    return b
end

local function clearChildren(parent)
    for _, ch in ipairs(parent:GetChildren()) do
        if ch:IsA("GuiObject") then ch:Destroy() end
    end
end

-- ── 왼쪽 메뉴 버튼 ─────────────────────────────────────────────────────────────
menuBar = Instance.new("Frame")
menuBar.Name = "MenuBar"
menuBar.BackgroundTransparency = 1
menuBar.Position = UDim2.fromOffset(12, touchMode and 54 or 62) -- Roblox 기본 상단 좌측 메뉴/채팅 아이콘 영역(~56px) 아래 · 가로로 작게
menuBar.Size = UDim2.fromOffset(312, 52)
menuBar.Parent = root
local menuLayout = Instance.new("UIListLayout")
menuLayout.FillDirection = Enum.FillDirection.Horizontal
menuLayout.Padding = UDim.new(0, 6)
menuLayout.SortOrder = Enum.SortOrder.LayoutOrder
menuLayout.Parent = menuBar

-- v7.52 상단 UI 미니멀 정리: 상단에는 꼭 필요한 최소 요소만
--   코인/레벨 칩 + PLAY(대기실) + 작은 아이콘 3개(상점 · 옷장 · 설정)
--   훈련·미션·배지·출석·로벅스 BM = 상점/메뉴 안 탭으로 묶음 · 리더보드·커뮤니티 = 별도 방(커뮤니티 & 명예의 전당) · 모드 출발 = PLAY 하나로 통합
local MENU = {
    { id = "shop", label = "🛒 상점", color = Color3.fromRGB(60, 42, 18) },
    { id = "wardrobe", label = "👕 옷장", color = Color3.fromRGB(18, 44, 58) },
    { id = "settings", label = "⚙ 설정", color = Color3.fromRGB(30, 34, 44) },
}

-- ── 패널 프레임 (하나만 열린다) ────────────────────────────────────────────────
panel = Instance.new("Frame")
panel.Name = "Panel"
panel.AnchorPoint = Vector2.new(0.5, 0.5)
panel.Position = UDim2.fromScale(0.5, 0.5)
panel.Size = UDim2.fromOffset(780, 600)
panel.BackgroundColor3 = Color3.fromRGB(10, 20, 34)
panel.BackgroundTransparency = 0.08
panel.BorderSizePixel = 0
panel.Visible = false
panel.ZIndex = 10
panel.Parent = root
corner(panel, 18)
addStroke(panel, ACCENT, 1.6, 0.5)
addGradient(panel, Color3.fromRGB(16, 32, 54), Color3.fromRGB(6, 12, 22), 120)

local panelTitle = makeLabel(panel, "", { size = 24, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -120, 0, 36), pos = UDim2.fromOffset(20, 12), zindex = 12 })
local panelCoins = makeLabel(panel, "", { size = 16, sz = UDim2.fromOffset(240, 30), pos = UDim2.new(1, -340, 0, 16), xAlign = Enum.TextXAlignment.Right, color = GOLD, zindex = 12 })
local panelClose = makeButton(panel, "X", { sz = UDim2.fromOffset(40, 40), pos = UDim2.new(1, -52, 0, 10), color = Color3.fromRGB(90, 24, 34), size = 20, zindex = 12 })
local panelTabs = Instance.new("Frame")
panelTabs.Name = "Tabs"
panelTabs.BackgroundTransparency = 1
panelTabs.Position = UDim2.fromOffset(20, 56)
panelTabs.Size = UDim2.new(1, -40, 0, 38)
panelTabs.ZIndex = 12
panelTabs.Parent = panel
local tabsLayout = Instance.new("UIListLayout")
tabsLayout.FillDirection = Enum.FillDirection.Horizontal
tabsLayout.Padding = UDim.new(0, 8)
tabsLayout.Parent = panelTabs

local panelBody = Instance.new("ScrollingFrame")
panelBody.Name = "Body"
panelBody.BackgroundColor3 = Color3.fromRGB(12, 22, 34)
panelBody.BackgroundTransparency = 0.25
panelBody.BorderSizePixel = 0
panelBody.Position = UDim2.fromOffset(20, 100)
panelBody.Size = UDim2.new(1, -40, 1, -170)
panelBody.ScrollBarThickness = 8
panelBody.CanvasSize = UDim2.new(0, 0, 0, 0)
panelBody.AutomaticCanvasSize = Enum.AutomaticSize.Y
panelBody.ZIndex = 12
panelBody.Parent = panel
corner(panelBody, 10)
local bodyLayout = Instance.new("UIListLayout")
bodyLayout.Padding = UDim.new(0, 6)
bodyLayout.SortOrder = Enum.SortOrder.LayoutOrder
bodyLayout.Parent = panelBody
local bodyPad = Instance.new("UIPadding")
bodyPad.PaddingLeft = UDim.new(0, 10)
bodyPad.PaddingRight = UDim.new(0, 10)
bodyPad.PaddingTop = UDim.new(0, 8)
bodyPad.PaddingBottom = UDim.new(0, 8)
bodyPad.Parent = panelBody

local panelFooter = makeLabel(panel, "", { size = 14, sz = UDim2.new(1, -40, 0, 44), pos = UDim2.new(0, 20, 1, -58), color = Color3.fromRGB(160, 195, 220), zindex = 12, wrap = true })

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 — [PLAY] 버튼 · "게임 선택" 전체 화면 (배드워즈 스타일 레퍼런스) · 매칭 큐 스톱워치 · 3D 카드 씬
-- ════════════════════════════════════════════════════════════════════════════
local GAME_CARDS = {
    -- 왼쪽 대형 세로 카드 3장 (핵심 모드)
    { id = "battle", title = "배틀", en = "BATTLE", badge = "권장", badgeColor = Color3.fromRGB(46, 130, 255), accent = Color3.fromRGB(56, 200, 255),
      large = true, match = true, desc = "웨이브 방어 · 5웨이브마다 보스", weaponId = "ar" },
    { id = "survival_multi", title = "서바이벌", en = "SURVIVAL", badge = "협동 · HOT", badgeColor = Color3.fromRGB(255, 140, 40), accent = Color3.fromRGB(255, 170, 60),
      large = true, match = true, desc = "다인 서바이벌 · AI 동료 2명 · 무한 웨이브", weaponId = "shotgun" },
    { id = "story", title = "스토리", en = "STORY", badge = "125 스테이지", badgeColor = Color3.fromRGB(255, 45, 85), accent = Color3.fromRGB(255, 70, 110),
      large = true, desc = "4부작 25행성 125스테이지 · BOSS", weaponId = "singularity" },
    -- 오른쪽 보조 모드 카드 (2열 × 3행)
    { id = "bot_duel", title = "AI 대전", en = "AI DUEL", badge = "1대1 · 2대2", badgeColor = Color3.fromRGB(120, 110, 255), accent = Color3.fromRGB(150, 130, 255),
      desc = "먼저 10킬 또는 제한시간", weaponId = "burst" },
    { id = "survival_solo", title = "솔로 서바이벌", en = "SOLO", badge = "목숨 3", badgeColor = Color3.fromRGB(255, 200, 80), accent = Color3.fromRGB(255, 190, 90),
      desc = "혼자 버티는 무한 웨이브", weaponId = "carbine" },
    { id = "public_lot", title = "공용 공터", en = "PUBLIC LOT", badge = "Lv.15+", badgeColor = Color3.fromRGB(80, 200, 255), accent = Color3.fromRGB(100, 210, 255),
      desc = "실시간 FFA · 보상 0", weaponId = "sniper" },
    { id = "private_lot", title = "개인 공터", en = "PRIVATE LOT", badge = "보상 없음", badgeColor = Color3.fromRGB(140, 160, 180), accent = Color3.fromRGB(150, 180, 200),
      desc = "회색 인형 5개 · 자유 연습", weaponId = "revolver" },
    { id = "range", title = "사격장 연습", en = "RANGE", badge = "60초", badgeColor = Color3.fromRGB(90, 220, 170), accent = Color3.fromRGB(90, 230, 180),
      desc = "과녁 10개 · 점수 도전", weaponId = "sniper" },
}

-- 카드 3D 씬: 로블록스 블록 캐릭터(머리·몸통·팔·다리·바이저·코어) + WeaponModels 의 총 + 테마 바닥·엄폐물 + 적/보스 실루엣
--   ※ 외부 이미지 ID 없이 전부 파츠로 조립한다 (이미지 깨짐 0%)
local function buildCardScene(vp, def)
    local accent = def.accent or Color3.fromRGB(56, 232, 255)
    local cam = Instance.new("Camera")
    cam.FieldOfView = 38
    cam.CFrame = CFrame.lookAt(Vector3.new(0.5, 3.6, 9.2), Vector3.new(0.5, 2.4, -0.6))
    cam.Parent = vp
    vp.CurrentCamera = cam
    local model = Instance.new("Model")
    model.Name = "CardScene_" .. def.id
    model.Parent = vp

    local function part(name, size, cf, color, mat, tr)
        local p = Instance.new("Part")
        p.Name = name
        p.Anchored = true
        p.CanCollide = false
        p.CanQuery = false
        p.CanTouch = false
        p.CastShadow = false
        p.Size = size
        p.CFrame = cf
        p.Color = color
        p.Material = mat or Enum.Material.SmoothPlastic
        p.Transparency = tr or 0
        p.Parent = model
        return p
    end

    local function addGun(gunDefId, base)
        local gd = Weapons.get(gunDefId)
        if not gd then return end
        local gunModel = Instance.new("Model")
        gunModel.Name = "CardGun"
        gunModel.Parent = model
        WeaponModels.build(gd, gunModel, { preview = true })
        gunModel:PivotTo(base * CFrame.new(1.0, 2.85, -0.6))
    end

    local function blockChar(pos, facing, bodyColor, accentColor, opts)
        opts = opts or {}
        local s = opts.scale or 1
        local base = CFrame.new(pos) * CFrame.Angles(0, math.rad(facing or 0), 0)
        local dark = bodyColor:Lerp(Color3.fromRGB(0, 0, 0), 0.4)
        part("LegL", Vector3.new(0.88, 1.7, 0.88) * s, base * CFrame.new(-0.5 * s, 0.85 * s, 0), dark)
        part("LegR", Vector3.new(0.88, 1.7, 0.88) * s, base * CFrame.new(0.5 * s, 0.85 * s, 0.25 * s) * CFrame.Angles(math.rad(-18), 0, 0), dark)
        part("Torso", Vector3.new(2.0, 2.0, 0.9) * s, base * CFrame.new(0, 2.7 * s, 0), bodyColor)
        part("ArmL", Vector3.new(0.78, 1.9, 0.78) * s, base * CFrame.new(-1.42 * s, 2.95 * s, -0.55 * s) * CFrame.Angles(math.rad(-78), 0, math.rad(-12)), bodyColor)
        part("ArmR", Vector3.new(0.78, 1.9, 0.78) * s, base * CFrame.new(1.42 * s, 2.9 * s, -0.6 * s) * CFrame.Angles(math.rad(-82), 0, math.rad(10)), bodyColor)
        local head = part("Head", Vector3.new(1.25, 1.25, 1.25) * s, base * CFrame.new(0, 4.35 * s, 0), opts.headColor or Color3.fromRGB(246, 216, 188))
        head.Shape = Enum.PartType.Ball
        part("Visor", Vector3.new(1.1, 0.32, 0.34) * s, base * CFrame.new(0, 4.42 * s, -0.55 * s), accentColor, Enum.Material.Neon)
        part("ChestCore", Vector3.new(0.55, 0.55, 0.22) * s, base * CFrame.new(0, 2.85 * s, -0.52 * s), accentColor, Enum.Material.Neon)
        part("ShoulderL", Vector3.new(0.95, 0.42, 0.95) * s, base * CFrame.new(-1.2 * s, 3.55 * s, 0), bodyColor:Lerp(Color3.fromRGB(255, 255, 255), 0.15), Enum.Material.Metal)
        part("ShoulderR", Vector3.new(0.95, 0.42, 0.95) * s, base * CFrame.new(1.2 * s, 3.55 * s, 0), bodyColor:Lerp(Color3.fromRGB(255, 255, 255), 0.15), Enum.Material.Metal)
        addGun(opts.weaponId or def.weaponId or "ar", base)
    end

    local function enemy(pos2, color, es, crown)
        es = es or 1
        local b = CFrame.new(pos2)
        part("EnemyBody", Vector3.new(1.7, 2.2, 1.0) * es, b * CFrame.new(0, 1.5 * es, 0), Color3.fromRGB(38, 42, 54), Enum.Material.Metal)
        local eh = part("EnemyHead", Vector3.new(1.1, 1.1, 1.1) * es, b * CFrame.new(0, 3.15 * es, 0), color, Enum.Material.Neon)
        eh.Shape = Enum.PartType.Ball
        part("EnemyEyeL", Vector3.new(0.2, 0.22, 0.2) * es, b * CFrame.new(-0.26 * es, 3.28 * es, -0.5 * es), Color3.fromRGB(255, 240, 160), Enum.Material.Neon)
        part("EnemyEyeR", Vector3.new(0.2, 0.22, 0.2) * es, b * CFrame.new(0.26 * es, 3.28 * es, -0.5 * es), Color3.fromRGB(255, 240, 160), Enum.Material.Neon)
        part("EnemyCore", Vector3.new(0.45, 0.45, 0.22) * es, b * CFrame.new(0, 1.85 * es, -0.52 * es), color, Enum.Material.Neon)
        part("EnemyArmL", Vector3.new(0.42, 1.5, 0.42) * es, b * CFrame.new(-1.1 * es, 1.7 * es, -0.3 * es) * CFrame.Angles(math.rad(-40), 0, 0), Color3.fromRGB(38, 42, 54), Enum.Material.Metal)
        part("EnemyArmR", Vector3.new(0.42, 1.5, 0.42) * es, b * CFrame.new(1.1 * es, 1.7 * es, -0.3 * es) * CFrame.Angles(math.rad(-40), 0, 0), Color3.fromRGB(38, 42, 54), Enum.Material.Metal)
        if crown then
            part("CrownBand", Vector3.new(1.35, 0.3, 1.35) * es, b * CFrame.new(0, 3.82 * es, 0), Color3.fromRGB(255, 209, 102), Enum.Material.Neon)
            part("CrownSpike", Vector3.new(0.28, 0.62, 0.28) * es, b * CFrame.new(0, 4.24 * es, 0), Color3.fromRGB(255, 209, 102), Enum.Material.Neon)
            part("CrownSpikeL", Vector3.new(0.22, 0.46, 0.22) * es, b * CFrame.new(-0.45 * es, 4.12 * es, 0) * CFrame.Angles(0, 0, math.rad(20)), Color3.fromRGB(255, 209, 102), Enum.Material.Neon)
            part("CrownSpikeR", Vector3.new(0.22, 0.46, 0.22) * es, b * CFrame.new(0.45 * es, 4.12 * es, 0) * CFrame.Angles(0, 0, math.rad(-20)), Color3.fromRGB(255, 209, 102), Enum.Material.Neon)
        end
    end

    -- 테마 바닥 + 네온 + 엄폐물
    part("Floor", Vector3.new(22, 0.5, 20), CFrame.new(0, -0.25, -1), Color3.fromRGB(24, 30, 42), Enum.Material.Concrete)
    part("FloorGlow", Vector3.new(10, 0.06, 10), CFrame.new(0.4, 0.04, -0.8), accent, Enum.Material.Neon, 0.62)
    part("BackWall", Vector3.new(22, 8, 0.6), CFrame.new(0, 4, -6.8), Color3.fromRGB(16, 22, 32), Enum.Material.Metal)
    part("WallStrip", Vector3.new(20, 0.18, 0.2), CFrame.new(0, 6.6, -6.45), accent, Enum.Material.Neon, 0.3)
    for i = 1, 4 do
        part("Cover", Vector3.new(1.5, 1.3, 1.5), CFrame.new(-6.2 + i * 3.15, 0.65, -4.6 - (i % 2) * 1.7), Color3.fromRGB(52, 62, 78), Enum.Material.Metal)
    end

    if def.id == "battle" then
        blockChar(Vector3.new(-1.8, 0, 0.8), 0, Color3.fromRGB(52, 132, 214), accent)
        enemy(Vector3.new(2.2, 0, -1.6), Color3.fromRGB(255, 96, 70), 1.08)
        enemy(Vector3.new(4.4, 0, -0.4), Color3.fromRGB(157, 123, 255), 1.0)
        enemy(Vector3.new(3.4, 0, -4.0), Color3.fromRGB(255, 180, 80), 1.3, true)
    elseif def.id == "survival_multi" or def.id == "survival_solo" then
        blockChar(Vector3.new(-1.6, 0, 0.8), 0, Color3.fromRGB(60, 180, 120), accent)
        if def.id == "survival_multi" then
            blockChar(Vector3.new(-4.4, 0, -0.2), 0, Color3.fromRGB(70, 150, 220), accent, { weaponId = "smg" })
        end
        enemy(Vector3.new(1.6, 0, -1.3), Color3.fromRGB(255, 120, 80), 1.0)
        enemy(Vector3.new(3.4, 0, -2.8), Color3.fromRGB(255, 176, 80), 1.22)
        enemy(Vector3.new(4.6, 0, -0.2), Color3.fromRGB(120, 220, 160), 0.92)
    elseif def.id == "story" then
        blockChar(Vector3.new(-2.0, 0, 1.2), 0, Color3.fromRGB(230, 230, 240), accent)
        enemy(Vector3.new(2.0, 0, -1.0), Color3.fromRGB(255, 45, 85), 1.78, true)
        enemy(Vector3.new(4.8, 0, -3.2), Color3.fromRGB(157, 123, 255), 1.12)
        part("FinalPlaza", Vector3.new(4.0, 0.3, 4.0), CFrame.new(2.0, 0.15, -1.0), Color3.fromRGB(60, 30, 44), Enum.Material.Slate)
    elseif def.id == "bot_duel" then
        blockChar(Vector3.new(-2.2, 0, 0.8), 0, Color3.fromRGB(80, 150, 230), accent)
        blockChar(Vector3.new(2.2, 0, -0.9), 180, Color3.fromRGB(255, 96, 120), Color3.fromRGB(255, 214, 92), { weaponId = "twin" })
    elseif def.id == "public_lot" then
        blockChar(Vector3.new(-1.8, 0, 0.8), 0, Color3.fromRGB(80, 170, 230), accent)
        blockChar(Vector3.new(2.6, 0, -1.4), 160, Color3.fromRGB(255, 150, 70), Color3.fromRGB(120, 235, 255), { weaponId = "smg" })
        blockChar(Vector3.new(0.4, 0, -3.4), 200, Color3.fromRGB(150, 110, 255), Color3.fromRGB(255, 120, 160), { weaponId = "revolver" })
    elseif def.id == "private_lot" then
        blockChar(Vector3.new(-1.8, 0, 0.8), 0, Color3.fromRGB(70, 150, 200), accent)
        for i, px in ipairs({ 2.0, 4.2 }) do
            local pz = -1.8 + i * 0.5
            part("DummyBody", Vector3.new(1.4, 2.4, 0.8), CFrame.new(px, 1.5, pz), Color3.fromRGB(154, 166, 178))
            local dh = part("DummyHead", Vector3.new(1.0, 1.0, 1.0), CFrame.new(px, 3.1, pz), Color3.fromRGB(154, 166, 178))
            dh.Shape = Enum.PartType.Ball
            part("DummyRing", Vector3.new(0.62, 0.62, 0.14), CFrame.new(px, 1.8, pz - 0.42), Color3.fromRGB(255, 80, 90), Enum.Material.Neon)
        end
    else -- range
        blockChar(Vector3.new(-2.2, 0, 0.9), 0, Color3.fromRGB(70, 160, 220), accent)
        for i, t in ipairs({ { 1.5, -1.0 }, { 3.3, -2.7 }, { 4.8, -0.4 } }) do
            part("TargetStand", Vector3.new(0.14, 2.6, 0.14), CFrame.new(t[1], 1.3, t[2]), Color3.fromRGB(70, 80, 90), Enum.Material.Metal)
            part("TargetPlate", Vector3.new(0.18, 1.5, 1.5), CFrame.new(t[1], 2.45 + i * 0.15, t[2]), Color3.fromRGB(200, 44, 58))
            part("TargetCenter", Vector3.new(0.22, 0.5, 0.5), CFrame.new(t[1], 2.45 + i * 0.15, t[2]), Color3.fromRGB(255, 255, 255), Enum.Material.Neon)
        end
    end

    -- 살짝 기울인 역동적인 카메라 + 천천히 도는 연출 (update 에서 회전)
    model.PrimaryPart = model:FindFirstChild("Floor")
    model:SetAttribute("CardId", def.id)
    return model
end

-- ── 상점·훈련 3D 총 미리보기 (ViewportFrame · WeaponModels 공용 빌더로 실제 28종 렌더링) ──
local previewCard = Instance.new("Frame")
previewCard.Name = "WeaponPreviewCard"
previewCard.AnchorPoint = Vector2.new(1, 0)
previewCard.Position = UDim2.new(1, -14, 0, 6)
previewCard.Size = UDim2.fromOffset(236, 212)
previewCard.BackgroundColor3 = Color3.fromRGB(8, 16, 28)
previewCard.BackgroundTransparency = 0.08
previewCard.BorderSizePixel = 0
previewCard.Visible = false
previewCard.ZIndex = 25
previewCard.Parent = panelBody
corner(previewCard, 14)
addStroke(previewCard, ACCENT, 1.6, 0.35)
local previewViewport = Instance.new("ViewportFrame")
previewViewport.Name = "WeaponViewport"
previewViewport.Ambient = Color3.fromRGB(170, 180, 200)
previewViewport.LightColor = Color3.fromRGB(255, 250, 240)
previewViewport.Size = UDim2.new(1, -12, 0, 126)
previewViewport.Position = UDim2.fromOffset(6, 6)
previewViewport.BackgroundColor3 = Color3.fromRGB(14, 26, 42)
previewViewport.BackgroundTransparency = 0.15
previewViewport.BorderSizePixel = 0
previewViewport.ZIndex = 26
previewViewport.Parent = previewCard
corner(previewViewport, 10)
local previewCam = Instance.new("Camera")
previewCam.FieldOfView = 36
previewCam.CFrame = CFrame.lookAt(Vector3.new(0, 0.35, 4.4), Vector3.new(0, 0.05, 0))
previewCam.Parent = previewViewport
previewViewport.CurrentCamera = previewCam
local previewTitle = makeLabel(previewCard, "PreviewTitle", "", { size = 16, font = Enum.Font.GothamBold, sz = UDim2.new(1, -16, 0, 22), pos = UDim2.fromOffset(8, 136), zindex = 27 })
local previewSub = makeLabel(previewCard, "PreviewSub", "", { size = 12, color = Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, -16, 0, 44), pos = UDim2.fromOffset(8, 158), wrap = true, zindex = 27 })
local previewClose = makeButton(previewCard, "X", { sz = UDim2.fromOffset(24, 24), pos = UDim2.new(1, -30, 0, 6), color = Color3.fromRGB(90, 24, 34), size = 13, radius = 6, zindex = 28 })
previewClose.Activated:Connect(function()
    previewWeaponId = nil
    previewCard.Visible = false
end)

local RARITY_KO = { mythic = "신화", legend = "전설", epic = "영웅", rare = "희귀", common = "일반" }
local RARITY_COLOR = {
    mythic = Color3.fromRGB(255, 92, 130),
    legend = Color3.fromRGB(255, 196, 61),
    epic = Color3.fromRGB(170, 123, 255),
    rare = Color3.fromRGB(61, 190, 255),
    common = Color3.fromRGB(176, 196, 214),
}
local function rarityOf(def)
    local ok, r = pcall(function() return WeaponModels.rarity(def) end)
    return ok and r and r.id or "common" -- WeaponModels.rarity returns a table
end

local function showWeaponPreview(def)
    if not def then return end
    previewWeaponId = def.id
    previewCard.Visible = true
    if previewModel then previewModel:Destroy() end
    previewModel = Instance.new("Model")
    previewModel.Name = "PreviewModel_" .. def.id
    previewModel.Parent = previewViewport
    WeaponModels.build(def, previewModel, { preview = true }) -- 공용 빌더 · 상점/훈련 미리보기 전용 배치
    previewYaw = 0
    previewModel:PivotTo(CFrame.Angles(0, 0, 0))
    local r = rarityOf(def)
    previewTitle.Text = string.format("%s  ·  %s", def.name, RARITY_KO[r] or r)
    previewTitle.TextColor3 = RARITY_COLOR[r] or Color3.fromRGB(235, 245, 252)
    previewSub.Text = string.format("%s\n피해 %s · 연사 %d · 탄창 %d · 재장전 %.2fs%s", tostring(def.tag or ""), tostring(def.dmg), def.rpm or 0, def.mag or 0, def.reload or 0,
        def.splash and (" · 폭발 " .. tostring(def.splash) .. "m") or "")
end

-- ── "게임 선택" 전체 화면 ───────────────────────────────────────────────────────
gameSelect = Instance.new("Frame")
gameSelect.Name = "GameSelect"
gameSelect.Size = UDim2.fromScale(1, 1)
gameSelect.BackgroundColor3 = Color3.fromRGB(5, 9, 16)
gameSelect.BackgroundTransparency = 0.12
gameSelect.BorderSizePixel = 0
gameSelect.Visible = false
gameSelect.ZIndex = 40
gameSelect.Parent = gui
addGradient(gameSelect, Color3.fromRGB(14, 24, 44), Color3.fromRGB(3, 6, 12), 90)
gsScale = Instance.new("UIScale")
gsScale.Scale = 1
gsScale.Parent = gameSelect
gameSelectBlur = Instance.new("BlurEffect")
gameSelectBlur.Size = 18
gameSelectBlur.Enabled = false
gameSelectBlur.Parent = Lighting

local gsTitle = makeLabel(gameSelect, "GameSelectTitle", "게임 선택", {
    size = 44, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(520, 56), pos = UDim2.fromOffset(48, 28), color = Color3.fromRGB(255, 255, 255), zindex = 42,
})
gsTitle.TextXAlignment = Enum.TextXAlignment.Left
local gsSub = makeLabel(gameSelect, "GameSelectSub", "모드를 고르면 바로 출발 — 배틀 · 서바이벌은 매칭 큐로 연결됩니다 (혼자여도 6초 뒤 AI 보충 출발)", {
    size = 15, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(900, 24), pos = UDim2.fromOffset(50, 84), color = Color3.fromRGB(170, 200, 225), zindex = 42,
})
gsSub.TextXAlignment = Enum.TextXAlignment.Left

local gsCardsFrame = Instance.new("Frame")
gsCardsFrame.Name = "GameCards"
gsCardsFrame.AnchorPoint = Vector2.new(0.5, 0.5)
gsCardsFrame.Position = UDim2.new(0.5, 0, 0.5, 14)
gsCardsFrame.Size = UDim2.fromOffset(1120, 548)
gsCardsFrame.BackgroundTransparency = 1
gsCardsFrame.ZIndex = 42
gsCardsFrame.Parent = gameSelect

local gsClose = makeButton(gameSelect, "⊗  닫기", {
    sz = UDim2.fromOffset(220, 46), pos = UDim2.new(0.5, 0, 1, -24), anchor = Vector2.new(0.5, 1),
    color = Color3.fromRGB(120, 30, 44), size = 18, radius = 14, zindex = 44,
})
gsClose.Activated:Connect(function()
    closePanels()
end)
-- 전투 중에 M 으로 열면 보이는 "대기실로 나가기"
local gsLeave = makeButton(gameSelect, "⌂  대기실로 나가기", {
    sz = UDim2.fromOffset(240, 46), pos = UDim2.new(0.5, 126, 1, -24), anchor = Vector2.new(0.5, 1),
    color = Color3.fromRGB(28, 92, 140), size = 18, radius = 14, zindex = 44,
})
gsLeave.Name = "GsLeave"
gsLeave.Visible = false
gsLeave.Activated:Connect(function()
    closePanels()
    remotes[Remotes.LeaveMode]:FireServer()
end)

-- 매칭 큐 배너 (스톱워치: 매칭 시작 순간부터 MM:SS 로 멈추지 않고 올라간다)
queueBanner = Instance.new("Frame")
queueBanner.Name = "QueueBanner"
queueBanner.AnchorPoint = Vector2.new(0.5, 0)
queueBanner.Position = UDim2.new(0.5, 0, 0, 92)
queueBanner.Size = UDim2.fromOffset(470, 96)
queueBanner.BackgroundColor3 = Color3.fromRGB(8, 18, 30)
queueBanner.BackgroundTransparency = 0.08
queueBanner.BorderSizePixel = 0
queueBanner.Visible = false
queueBanner.ZIndex = 18
queueBanner.Parent = root
corner(queueBanner, 16)
addStroke(queueBanner, Color3.fromRGB(255, 176, 72), 1.6, 0.3)
queueCountLabel = makeLabel(queueBanner, "QueueLabel", "매칭 중…  00:00  ·  대기열 1명", {
    size = 17, font = Enum.Font.GothamBold, xAlign = Enum.TextXAlignment.Center, sz = UDim2.new(1, -16, 0, 24), pos = UDim2.fromOffset(8, 8), color = Color3.fromRGB(255, 226, 170), zindex = 19,
})
queueStopwatch = makeLabel(queueBanner, "QueueStopwatch", "00:00", {
    size = 26, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, sz = UDim2.fromOffset(120, 30), pos = UDim2.fromOffset(14, 34), color = Color3.fromRGB(120, 235, 255), zindex = 19,
})
queueStartBtn = makeButton(queueBanner, "지금 바로 출발", { sz = UDim2.fromOffset(150, 30), pos = UDim2.fromOffset(146, 36), color = Color3.fromRGB(30, 130, 90), size = 14, radius = 8, zindex = 19 })
queueCancelBtn = makeButton(queueBanner, "취소", { sz = UDim2.fromOffset(90, 30), pos = UDim2.fromOffset(304, 36), color = Color3.fromRGB(120, 34, 46), size = 14, radius = 8, zindex = 19 })
queueStartBtn.Activated:Connect(function()
    if queueState then
        remotes[Remotes.Matchmake]:FireServer({ action = "start", mode = queueState.mode })
    end
end)
queueCancelBtn.Activated:Connect(function()
    remotes[Remotes.Matchmake]:FireServer({ action = "cancel" })
    queueState = nil
    queueStartedAt = nil
    queueBanner.Visible = false
end)

-- 대기실 화면 상단 중앙 [PLAY] 버튼 (모바일 엄지스틱·점프 버튼과 절대 안 겹치는 위치)
playBtn = Instance.new("TextButton")
playBtn.Name = "PlayButton"
playBtn.Text = "▶  PLAY"
playBtn.Font = Enum.Font.GothamBlack
playBtn.TextSize = 30
playBtn.TextColor3 = Color3.fromRGB(255, 255, 255)
playBtn.AutoButtonColor = false
playBtn.AnchorPoint = Vector2.new(0.5, 0)
playBtn.Position = UDim2.new(0.5, 0, 0, 14)
playBtn.Size = UDim2.fromOffset(236, 66)
playBtn.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
playBtn.BorderSizePixel = 0
playBtn.ZIndex = 16
playBtn.Parent = root
corner(playBtn, 20)
addStroke(playBtn, Color3.fromRGB(190, 240, 255), 2, 0.1)
-- UIGradient also tints the button's own text, so the caption is a separate child label
local playCaption = makeLabel(playBtn, playBtn.Text, {
    name = "Caption", size = 30, font = Enum.Font.GothamBlack, color = Color3.fromRGB(255, 255, 255),
    sz = UDim2.fromScale(1, 1), xAlign = Enum.TextXAlignment.Center, zindex = 17,
})
playCaption.Active = false
playBtn.Text = ""
local playGrad = Instance.new("UIGradient")
playGrad.Color = ColorSequence.new(Color3.fromRGB(46, 180, 255), Color3.fromRGB(190, 80, 255))
playGrad.Rotation = 25
playGrad.Parent = playBtn
local playScale = Instance.new("UIScale")
playScale.Scale = 1
playScale.Parent = playBtn
playBtn.MouseEnter:Connect(function() tweenTo(playScale, { Scale = 1.06 }, 0.12, Enum.EasingStyle.Back, Enum.EasingDirection.Out) end)
playBtn.MouseLeave:Connect(function() tweenTo(playScale, { Scale = 1 }, 0.14) end)
local openPanel
playBtn.Activated:Connect(function()
    Sfx.play("click")
    tweenTo(playScale, { Scale = 0.94 }, 0.05)
    task.delay(0.06, function() tweenTo(playScale, { Scale = 1 }, 0.14, Enum.EasingStyle.Back, Enum.EasingDirection.Out) end)
    openPanel("modes")
end)

closePanels = function()
    currentPanel = nil
    panel.Visible = false
    if gameSelect then gameSelect.Visible = false end
    if gameSelectBlur then gameSelectBlur.Enabled = false end
end

-- ════════════════════════════════════════════════════════════════════════════
--  v7.53 첫 접속 튜토리얼 (온보딩) — 글래스 카드 4단계
--    · 첫 접속자(tutorialDone ~= true)는 ProfileSync 를 받으면 자동으로 열린다.
--    · 상단 PLAY 버튼(~y 80) 아래 · 상단 중앙에서 시작해 화면을 가운데에 작게 차지 →
--      로블록스 기본 엄지스틱(왼쪽 아래) · 점프(오른쪽 아래) · 상단 메뉴 아이콘을 가리지 않는다.
--    · 모든 단계에 [이전] / [다음] / [건너뛰기] · 4단계에 [사격장으로 가기] / [완료 (+100₵)]
--    · 완료·건너뛰기 모두 Remotes.CompleteTutorial → 서버 1회 한정 tutorialDone = true · +100₵
-- ══════════════════════════════════════════════════════════════════════════
local TUTORIAL_STEPS = {
    {
        title = "① 환영 — SPACE FPS 에 오신 걸 환영합니다!",
        lines = table.concat({
            "우주 전장을 누비는 1인칭 슈팅 게임입니다. 로그인 없이 바로 시작해요!",
            "• 화면 위 [▶ PLAY] 버튼 → 배틀 · 서바이벌 · 스토리 · AI 대전 등을 바로 매칭/출발",
            "• 정면 문: 대전 홀(매치 발판 · 스토리 포털) · 왼쪽 문: 무기 상점 · 오른쪽 문: 사격 연습장",
            "• 대기실은 안전 구역 — 총은 발판/게임을 시작하면 쏠 수 있어요",
        }, "\n"),
    },
    {
        title = "② 조작법 — 로블록스 기본 + FPS 조작",
        lines = table.concat({
            "이동(WASD) · 점프(Space) · 카메라 · 확대/축소(휠)는 로블록스 기본 조작 그대로 사용합니다.",
            "• 발사: 좌클릭 (모바일 [발사] 버튼) · 재장전: R · 조준(ADS): 우클릭 (모바일 [조준])",
            "• 슬라이드: C / Ctrl — 한 번 더 누르면 캔슬! 점프와 함께 쓰면 슬라이드 점프",
            "• 무기 교체: 1 / 2 / X / V 시점 전환 · 무기 목록: B",
        }, "\n"),
    },
    {
        title = "③ 성장 & 공터 — 모으고 키우고 겨루기",
        lines = table.concat({
            "• 상점: 총 28종 · 의상 73벌 — 코인으로 구매하고 [훈련]으로 강화 · 한계돌파",
            "• 커뮤니티 & 명예의 전당 룸: 글로벌 리더보드 6종 · 공지 · 자유 게시판 (대기실 왼쪽 COMMUNITY 부스)",
            "• 빈 공터(보상 없음): 개인 공터 — 인형 5개 자유 연습 · 공용 공터 — 실시간 FFA, Lv.15 이상 입장",
            "• 일일/주간 미션 · 7일 출석으로 코인과 XP 를 꾸준히 받을 수 있어요",
        }, "\n"),
    },
    {
        title = "④ 출발! — 준비 완료",
        lines = table.concat({
            "이제 준비가 끝났어요!",
            "[사격장으로 가기] 를 누르면 바로 연습장에서 이동 · 발사 · 재장전을 해 보며 시작합니다.",
            "또는 [완료 (+100₵)] 를 눌러 첫 접속 보상 100 코인을 받고 대기실에서 PLAY 로 출발하세요!",
        }, "\n"),
    },
}

local tutorialCard = Instance.new("Frame")
tutorialCard.Name = "TutorialCard"
tutorialCard.AnchorPoint = Vector2.new(0.5, 0)
tutorialCard.Position = UDim2.new(0.5, 0, 0, 108) -- 상단 PLAY 버튼(14~80) · 왼쪽 메뉴 바(62~102) 아래 · 상단 중앙
local tutorialCard_width = 620
tutorialCard.Size = UDim2.fromOffset(tutorialCard_width, 292)
tutorialCard.BackgroundColor3 = Color3.fromRGB(8, 16, 28)
tutorialCard.BackgroundTransparency = 0.06
tutorialCard.BorderSizePixel = 0
tutorialCard.Visible = false
tutorialCard.ZIndex = 30
tutorialCard.Parent = root
do -- phones: the shared UI scale makes the card tiny, so enlarge it there
    local cardScale = Instance.new("UIScale")
    cardScale.Parent = tutorialCard
    local cam = Workspace.CurrentCamera
    local function fit()
        local vp = cam.ViewportSize
        cardScale.Scale = (touchMode and math.min(vp.X, vp.Y) <= 500) and 1.4 or 1
    end
    fit()
    cam:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
end
corner(tutorialCard, 18)
addStroke(tutorialCard, ACCENT, 1.6, 0.25)
addGradient(tutorialCard, Color3.fromRGB(20, 40, 66), Color3.fromRGB(6, 12, 22), 120)

local tutStepLabel = makeLabel(tutorialCard, "TutStep", "1 / 4", {
    size = 15, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(90, 26), pos = UDim2.new(1, -110, 0, 14),
    xAlign = Enum.TextXAlignment.Right, color = ACCENT, zindex = 32,
})
local tutTitle = makeLabel(tutorialCard, "TutTitle", "", {
    size = 21, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -150, 0, 34), pos = UDim2.fromOffset(20, 12),
    color = Color3.fromRGB(255, 255, 255), zindex = 32,
})
local tutBar = Instance.new("Frame")
tutBar.Name = "TutAccentBar"
tutBar.Size = UDim2.new(1, -40, 0, 2)
tutBar.Position = UDim2.fromOffset(20, 48)
tutBar.BackgroundColor3 = ACCENT
tutBar.BackgroundTransparency = 0.45
tutBar.BorderSizePixel = 0
tutBar.ZIndex = 32
tutBar.Parent = tutorialCard
local tutBody = makeLabel(tutorialCard, "TutBody", "", {
    size = 16, font = Enum.Font.GothamBold, sz = UDim2.new(1, -40, 0, 170), pos = UDim2.fromOffset(20, 58),
    color = Color3.fromRGB(222, 238, 252), zindex = 32, wrap = true, yAlign = Enum.TextYAlignment.Top,
})

local tutPrev = makeButton(tutorialCard, "← 이전", { sz = UDim2.fromOffset(100, 40), pos = UDim2.fromOffset(20, 236), color = Color3.fromRGB(30, 52, 76), size = 15, zindex = 32 })
local tutSkip = makeButton(tutorialCard, "건너뛰기", { sz = UDim2.fromOffset(104, 40), pos = UDim2.fromOffset(128, 236), color = Color3.fromRGB(42, 46, 58), size = 15, zindex = 32 })
local tutGoto = makeButton(tutorialCard, "사격장으로 가기", { sz = UDim2.fromOffset(176, 40), pos = UDim2.fromOffset(240, 236), color = Color3.fromRGB(26, 118, 86), size = 15, zindex = 32 })
local tutNext = makeButton(tutorialCard, "다음 →", { sz = UDim2.fromOffset(160, 40), pos = UDim2.new(1, -20, 0, 236), anchor = Vector2.new(1, 0), color = Color3.fromRGB(26, 96, 130), size = 15, zindex = 32 })

local tutorialStep = 1
local tutorialSeenThisSession = false -- 이번 접속에서 이미 열었는지 (자동 표시 1회)

local function refreshTutorial()
    local st = TUTORIAL_STEPS[tutorialStep] or TUTORIAL_STEPS[1]
    tutStepLabel.Text = string.format("%d / %d", tutorialStep, #TUTORIAL_STEPS)
    tutTitle.Text = st.title
    tutBody.Text = st.lines
    tutPrev.BackgroundColor3 = tutorialStep > 1 and Color3.fromRGB(30, 52, 76) or Color3.fromRGB(22, 28, 38)
    tutPrev.TextColor3 = tutorialStep > 1 and Color3.fromRGB(235, 245, 252) or Color3.fromRGB(110, 122, 136)
    local last = tutorialStep >= #TUTORIAL_STEPS
    local rewarded = profile ~= nil and profile.tutorialDone == true -- replay from settings: no second reward
    tutNext.Text = last and (rewarded and "닫기" or ("완료 (+" .. tostring(GameConfig.TUTORIAL.COMPLETE_COIN) .. "₵)")) or "다음 →"
    tutGoto.Visible = last
end

local function openTutorial(step)
    tutorialStep = math.clamp(step or 1, 1, #TUTORIAL_STEPS)
    tutorialSeenThisSession = true
    refreshTutorial()
    tutorialCard.Visible = true
end

local function closeTutorial()
    tutorialCard.Visible = false
end

local function finishTutorial(skipped, gotoTraining)
    -- 서버 1회 한정 처리: tutorialDone = true 저장 + 첫 완료 보상 +100₵ (완료·건너뛰기 모두)
    if not (profile and profile.tutorialDone == true) then
        remotes[Remotes.CompleteTutorial]:FireServer({ skipped = skipped == true })
    end
    if profile then profile.tutorialDone = true end
    closeTutorial()
    if gotoTraining then
        remotes[Remotes.EnterMode]:FireServer({ mode = "training" }) -- 대기실 사격장(연습장)으로 바로 이동
    end
end

local function maybeShowTutorial()
    if tutorialSeenThisSession then return end
    if not profile then return end
    if profile.tutorialDone == true then return end -- 재접속자·완료자는 안 뜸
    if modeState and modeState.active then return end
    if currentPanel == "modes" then return end
    openTutorial(1)
end

tutPrev.Activated:Connect(function()
    if tutorialStep > 1 then
        tutorialStep -= 1
        refreshTutorial()
    end
end)
tutNext.Activated:Connect(function()
    if tutorialStep < #TUTORIAL_STEPS then
        tutorialStep += 1
        refreshTutorial()
    else
        finishTutorial(false, false) -- 완료 (+100₵)
    end
end)
tutSkip.Activated:Connect(function()
    finishTutorial(true, false) -- 건너뛰기 (완료 처리 · 1회 보상)
end)
tutGoto.Activated:Connect(function()
    finishTutorial(false, true) -- 튜토리얼 완료 + 사격장으로 가기
end)
refreshTutorial()

refreshCardCounts = function()
    for _, def in ipairs(GAME_CARDS) do
        local cl = cardCountLabels[def.id]
        if cl then
            local n = (modeCounts.counts and modeCounts.counts[def.id]) or 0
            cl.Text = string.format("● 플레이 중 %d명", n)
        end
        local ql = cardQueueLabels[def.id]
        if ql then
            local q = (modeCounts.queue and modeCounts.queue[def.id]) or 0
            if q > 0 then
                ql.Text = string.format("대기열 %d명", q)
                ql.Visible = true
            else
                ql.Visible = false
            end
        end
    end
end

local function onModeCardPick(def)
    if def.id == "story" then
        closePanels()
        openPanel("story")
        return
    end
    local isAdmin = GameConfig.isAdmin(player)
    if def.id == "public_lot" and not isAdmin and (not profile or (profile.level or 1) < GameConfig.ZONES.PublicLot.minLevel) then
        gsSub.Text = "⚠ 공용 공터는 Lv." .. tostring(GameConfig.ZONES.PublicLot.minLevel) .. " 이상만 입장할 수 있습니다"
        return
    end
    local payload = { mode = def.id, mapId = modeSel.mapId, diff = modeSel.diff, duelOpt = modeSel.duelOpt }
    if def.match then
        -- 배틀 · 다인 서바이벌: 매칭 큐에 넣고 스톱워치 시작 (2명 이상 즉시 출발 / 6초 뒤 AI 보충 출발)
        remotes[Remotes.Matchmake]:FireServer({ action = "join", mode = def.id, mapId = modeSel.mapId, diff = modeSel.diff, duelOpt = modeSel.duelOpt })
        queueStartedAt = os.clock()
        queueState = { mode = def.id, count = 1, need = 2, timeLeft = 6 }
        queueBanner.Visible = true
        queueCountLabel.Text = "매칭 중…  00:00  ·  대기열 1명"
        queueStopwatch.Text = "00:00"
        closePanels()
    else
        closePanels()
        remotes[Remotes.EnterMode]:FireServer(payload)
    end
end

-- ── "게임 선택" 카드 캐시 (v7.53 로딩 최적화) ─────────────────────────────────
--   처음 열 때 카드 프레임 9장을 1번만 만들고, ViewportFrame 3D 씬은 카드 1장씩 한 프레임 간격으로
--   지연 생성(ensureCardScenes)한 뒤 계속 재사용한다. 다시 열 때는 다시 그리지 않는다.
local gsBuilt = false          -- 카드 프레임 생성 완료 여부
local gsOptionRefs = nil       -- { map = TextLabel, diff = TextLabel } — 옵션 타일 라벨만 갱신
local cardViewports = {}       -- [modeId] = ViewportFrame
local cardSceneBuilt = {}      -- [modeId] = true — 3D 씬 생성 완료
local cardSceneRunning = false -- 지연 생성 루프 실행 중

local function colorOf(h) return Color3.fromRGB(bit32.extract(h, 16, 8), bit32.extract(h, 8, 8), bit32.extract(h, 0, 8)) end
local function refreshOptionCard()
    local refs = gsOptionRefs
    if not refs then return end
    for _, mp in ipairs(Modes.MAPS) do
        local on = mp.id == modeSel.mapId
        refs.thumbs[mp.id].Color = on and GOLD or Color3.fromRGB(70, 96, 124)
        refs.thumbs[mp.id].Thickness = on and 3 or 1
        if on then
            refs.map.Text = mp.name
            refs.hint.Text = mp.hint
            refs.preview.Image = UIImages.MAPS[mp.id] or ""
            refs.preview.BackgroundColor3 = colorOf(mp.pal.wall)
        end
    end
    for id, b in pairs(refs.diffs) do
        local on = id == modeSel.diff
        b.TextColor3 = on and GOLD or Color3.fromRGB(190, 208, 224)
        local line = b:FindFirstChildOfClass("UIStroke")
        if line then line.Color, line.Thickness, line.Transparency = on and GOLD or Color3.fromRGB(70, 96, 124), on and 2.5 or 1, 0 end
    end
end
-- ViewportFrame 3D 씬 지연 생성 — 처음 '게임 선택'을 열 때 카드당 1장씩 task.wait() 로 나눠 만든다
local function ensureCardScenes()
    if cardSceneRunning then return end
    cardSceneRunning = true
    task.spawn(function()
        local deadline = os.clock() + 6 -- 그림을 기다리는 시간은 카드 전체를 합쳐 6초
        for _, def in ipairs(GAME_CARDS) do
            local art = cardViewports[def.id] and cardViewports[def.id].Parent:FindFirstChild("CardArt")
            while art and art.Image ~= "" and not art.IsLoaded and os.clock() < deadline do task.wait(0.25) end
            if not cardSceneBuilt[def.id] and not (art and art.IsLoaded) then
                local vp = cardViewports[def.id]
                if vp and vp.Parent then
                    local okScene = pcall(function() buildCardScene(vp, def) end)
                    if not okScene then
                        vp.BackgroundColor3 = (def.accent or ACCENT):Lerp(Color3.fromRGB(10, 14, 24), 0.7)
                        vp.BackgroundTransparency = 0.1
                    end
                    cardSceneBuilt[def.id] = true
                end
                task.wait() -- 카드 1장마다 한 프레임 양보 — 한꺼번에 9개를 만들지 않는다
            end
        end
        cardSceneRunning = false
    end)
end

local function buildModeCard(def)
    local card = Instance.new("TextButton")
    card.Name = "Card_" .. def.id
    card.Text = ""
    card.AutoButtonColor = false
    card.BackgroundColor3 = Color3.fromRGB(16, 24, 38)
    card.BorderSizePixel = 0
    card.ClipsDescendants = true
    card.ZIndex = 43
    card.Parent = gsCardsFrame
    corner(card, 12)
    local stroke = addStroke(card, def.accent or ACCENT, 1.6, 0.35)
    local grad = addGradient(card, (def.accent or ACCENT):Lerp(Color3.fromRGB(10, 16, 28), 0.72), Color3.fromRGB(8, 12, 20), 135)

    -- 3D 캐릭터 액션 씬 (ViewportFrame — 외부 이미지 없이 파츠로 직접 조립)
    --   v7.53 최적화: 카드 프레임만 먼저 만들고 3D 씬은 '게임 선택'을 처음 열 때 ensureCardScenes 가
    --   카드 1장씩 task.wait() 간격으로 지연 생성 → 한 번 만든 씬은 계속 재사용한다.
    local vp = Instance.new("ViewportFrame")
    vp.Name = "CardViewport"
    vp.Size = UDim2.fromScale(1, 1)
    vp.BackgroundTransparency = 1
    vp.BackgroundColor3 = (def.accent or ACCENT):Lerp(Color3.fromRGB(10, 14, 24), 0.85)
    vp.Ambient = Color3.fromRGB(150, 165, 190)
    vp.LightColor = Color3.fromRGB(255, 250, 240)
    vp.ZIndex = 44
    vp.Parent = card
    cardViewports[def.id] = vp
    -- 모드 일러스트 (3D 장면 위에 얹는다 — 그림을 못 불러오면 3D 장면이 보인다)
    local art = Instance.new("ImageLabel")
    art.Name = "CardArt"
    art.Size = UDim2.fromScale(1, 1)
    art.BackgroundTransparency = 1
    art.ScaleType = Enum.ScaleType.Crop
    art.Image = UIImages.MODES[def.id] or ""
    art.ZIndex = 44
    art.Parent = card
    corner(art, 12)

    -- 하단 그라데이션 + 굵은 흰색 모드 이름 + 플레이 인원
    local bottom = Instance.new("Frame")
    bottom.Name = "CardBottom"
    bottom.Size = UDim2.new(1, 0, 0, def.large and 76 or 64)
    bottom.Position = UDim2.new(0, 0, 1, def.large and -76 or -64)
    bottom.BackgroundColor3 = Color3.fromRGB(4, 8, 14)
    bottom.BackgroundTransparency = 0.15
    bottom.BorderSizePixel = 0
    bottom.ZIndex = 45
    bottom.Parent = card
    addGradient(bottom, Color3.fromRGB(4, 8, 14), Color3.fromRGB(4, 8, 14), 90,
        NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.35, 0.35), NumberSequenceKeypoint.new(1, 0.15) }))

    -- 위쪽 어두운 띠: 설명 글자가 3D 캐릭터 얼굴과 겹쳐도 읽히게 한다
    local topShade = Instance.new("Frame")
    topShade.Name = "CardTop"
    topShade.Size = UDim2.new(1, 0, 0, 84)
    topShade.BackgroundColor3 = Color3.fromRGB(4, 8, 14)
    topShade.BorderSizePixel = 0
    topShade.ZIndex = 45
    topShade.Parent = card
    addGradient(topShade, Color3.fromRGB(4, 8, 14), Color3.fromRGB(4, 8, 14), 90,
        NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.2), NumberSequenceKeypoint.new(0.75, 0.3), NumberSequenceKeypoint.new(1, 1) }))

    local nameLabel = makeLabel(card, "CardName", def.title, {
        size = def.large and 26 or 21, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -20, 0, def.large and 34 or 28),
        pos = UDim2.new(0, 12, 1, def.large and -70 or -60), color = Color3.fromRGB(255, 255, 255), zindex = 46,
    })
    nameLabel.TextXAlignment = Enum.TextXAlignment.Left

    local countLabel = makeLabel(card, "CardPlayers", "● 플레이 중 0명", {
        size = def.large and 15 or 14, font = Enum.Font.GothamBold, sz = UDim2.new(1, -20, 0, 20),
        pos = UDim2.new(0, 12, 1, def.large and -36 or -32), color = Color3.fromRGB(120, 235, 255), zindex = 46,
    })
    countLabel.TextXAlignment = Enum.TextXAlignment.Left
    cardCountLabels[def.id] = countLabel

    local queueLabel = makeLabel(card, "CardQueue", "", {
        size = def.large and 15 or 14, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(110, 20),
        pos = UDim2.new(1, -122, 1, -92), color = Color3.fromRGB(255, 200, 90), zindex = 46,
    })
    queueLabel.TextXAlignment = Enum.TextXAlignment.Right
    queueLabel.Visible = false
    cardQueueLabels[def.id] = queueLabel

    -- 좌상단 배지 (권장 · 협동 HOT · 125 스테이지 · Lv.15+ …)
    local badge = Instance.new("Frame")
    badge.Name = "CardBadge"
    badge.Size = UDim2.fromOffset(def.large and 92 or 84, 26)
    badge.Position = UDim2.fromOffset(10, 10)
    badge.BackgroundColor3 = def.badgeColor or Color3.fromRGB(46, 130, 255)
    badge.BorderSizePixel = 0
    badge.ZIndex = 46
    badge.Parent = card
    corner(badge, 8)
    addStroke(badge, Color3.new(1, 1, 1), 1, 0.65)
    local bl = makeLabel(badge, "BadgeText", def.badge or "", {
        size = 13, font = Enum.Font.GothamBold, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
        sz = UDim2.fromScale(1, 1), color = Color3.fromRGB(255, 255, 255), stroke = 0.8, zindex = 47,
    })

    local descLabel = makeLabel(card, "CardDesc", def.desc or "", {
        size = def.large and 13 or 12, font = Enum.Font.GothamBold, sz = UDim2.new(1, -20, 0, 34), pos = UDim2.fromOffset(12, 40),
        color = Color3.fromRGB(214, 232, 246), zindex = 46, wrap = true, yAlign = Enum.TextYAlignment.Top,
    })
    descLabel.TextXAlignment = Enum.TextXAlignment.Left

    -- hover / 터치: 살짝 커지고 테두리가 밝게 빛난다 (TweenService)
    local hs = Instance.new("UIScale")
    hs.Scale = 1
    hs.Parent = card
    local function hoverOn()
        tweenTo(hs, { Scale = 1.045 }, 0.14, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
        tweenTo(stroke, { Transparency = 0.0, Thickness = 2.4 }, 0.14)
        tweenTo(card, { BackgroundColor3 = Color3.fromRGB(28, 40, 60) }, 0.14)
    end
    local function hoverOff()
        tweenTo(hs, { Scale = 1 }, 0.16)
        tweenTo(stroke, { Transparency = 0.35, Thickness = 1.6 }, 0.16)
        tweenTo(card, { BackgroundColor3 = Color3.fromRGB(16, 24, 38) }, 0.16)
    end
    card.MouseEnter:Connect(hoverOn)
    card.MouseLeave:Connect(hoverOff)
    card.Activated:Connect(function()
        hoverOn()
        task.delay(0.12, hoverOff)
        Sfx.play("click")
        onModeCardPick(def)
    end)
    return card
end

renderGameSelect = function()
    if not gsBuilt then
        -- 처음 열 때만 카드 프레임을 만든다 — 이후에는 같은 카드를 그대로 재사용 (지우고 다시 만들지 않음)
        gsBuilt = true
        table.clear(cardCountLabels)
        table.clear(cardQueueLabels)
        -- 세로 일러스트(3:4)에 맞춘 카드 4열 × 2행 + 오른쪽 맵 · 난이도 칸
        local cw, ch, gap = 200, 266, 14
        for i, def in ipairs(GAME_CARDS) do
            local card = buildModeCard(def)
            card.Size = UDim2.fromOffset(cw, ch)
            card.Position = UDim2.fromOffset((i - 1) % 4 * (cw + gap), math.floor((i - 1) / 4) * (ch + gap))
        end

        local opt = Instance.new("Frame")
        opt.Name = "Card_Options"
        opt.BackgroundColor3 = Color3.fromRGB(14, 22, 36)
        opt.BorderSizePixel = 0
        opt.Position = UDim2.fromOffset(4 * (cw + gap), 0)
        opt.Size = UDim2.fromOffset(264, 2 * ch + gap)
        opt.ZIndex = 43
        opt.Parent = gsCardsFrame
        corner(opt, 12)
        addStroke(opt, Color3.fromRGB(120, 160, 200), 1.5, 0.4)
        local function picture(class, name, parent, size, pos, image, z)
            local im = Instance.new(class)
            im.Name = name
            im.Size = size
            im.Position = pos
            im.Image = image
            im.ScaleType = Enum.ScaleType.Crop
            im.BorderSizePixel = 0
            im.ZIndex = z
            im.Parent = parent
            corner(im, 8)
            return im
        end
        local preview = picture("ImageLabel", "MapPreview", opt, UDim2.fromOffset(244, 183), UDim2.fromOffset(10, 10), "", 44)
        local plate = Instance.new("Frame")
        plate.Name = "MapPlate"
        plate.BackgroundColor3 = Color3.fromRGB(4, 8, 14)
        plate.BackgroundTransparency = 0.25
        plate.BorderSizePixel = 0
        plate.Position = UDim2.new(0, 0, 1, -34)
        plate.Size = UDim2.new(1, 0, 0, 34)
        plate.ZIndex = 45
        plate.Parent = preview
        corner(plate, 8)
        local optMap = makeLabel(plate, "OptMap", "", { size = 18, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -16, 1, 0), pos = UDim2.fromOffset(8, 0), yAlign = Enum.TextYAlignment.Center, zindex = 46 })
        local optHint = makeLabel(opt, "OptHint", "", { size = 12, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(244, 32), pos = UDim2.fromOffset(10, 199), color = Color3.fromRGB(180, 206, 228), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 45 })

        -- 맵 7개: 위에서 찍은 사진을 눌러 고른다
        local thumbs, diffs = {}, {}
        for i, mp in ipairs(Modes.MAPS) do
            local b = picture("ImageButton", "Map_" .. mp.id, opt, UDim2.fromOffset(56, 56),
                UDim2.fromOffset(10 + (i - 1) % 4 * 63, 238 + math.floor((i - 1) / 4) * 82), UIImages.MAPS[mp.id] or "", 44)
            b.BackgroundColor3 = colorOf(mp.pal.wall)
            thumbs[mp.id] = addStroke(b, Color3.fromRGB(70, 96, 124), 1, 0)
            makeLabel(opt, "MapName_" .. mp.id, mp.short, { size = 12, font = Enum.Font.GothamBold, xAlign = Enum.TextXAlignment.Center, sz = UDim2.fromOffset(62, 16),
                pos = UDim2.fromOffset(7 + (i - 1) % 4 * 63, 298 + math.floor((i - 1) / 4) * 82), zindex = 45 })
            b.Activated:Connect(function()
                modeSel.mapId = mp.id
                Sfx.play("click")
                refreshOptionCard()
            end)
        end
        makeLabel(opt, "DiffTitle", "난이도", { size = 15, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(244, 20), pos = UDim2.fromOffset(10, 410), zindex = 45 })
        for i, id in ipairs({ "easy", "normal", "hard" }) do
            local b = makeButton(opt, Modes.diff(id).label, { sz = UDim2.fromOffset(76, 44), pos = UDim2.fromOffset(10 + (i - 1) * 84, 436), size = 16, zindex = 45 })
            b.Name = "Diff_" .. id
            diffs[id] = b
            b.Activated:Connect(function()
                modeSel.diff = id
                refreshOptionCard()
            end)
        end
        makeLabel(opt, "OptNote", "맵은 배틀 · AI 대전 · 서바이벌 · 사격장에 적용됩니다", { size = 12, font = Enum.Font.Gotham, sz = UDim2.fromOffset(244, 40), pos = UDim2.fromOffset(10, 492), color = Color3.fromRGB(170, 196, 220), wrap = true, zindex = 45 })
        gsOptionRefs = { map = optMap, hint = optHint, preview = preview, thumbs = thumbs, diffs = diffs }
        refreshOptionCard()
    else
        refreshOptionCard() -- 두 번째 열기부터는 재사용 — 카드 라벨만 최신 선택으로 바꿔 준다
    end
    ensureCardScenes() -- ViewportFrame 3D 씬은 처음 열 때 1장씩 지연 생성하고, 이후 재사용
    refreshCardCounts()
end

local function row(children, height)
    local r = Instance.new("Frame")
    r.Name = "Row"
    r.BackgroundColor3 = Color3.fromRGB(18, 30, 46)
    r.BackgroundTransparency = 0.25
    r.BorderSizePixel = 0
    r.Size = UDim2.new(1, 0, 0, height or 44)
    r.ZIndex = 13
    r.Parent = panelBody
    corner(r, 8)
    return r
end

local function setTabs(tabs, activeId, onPick)
    clearChildren(panelTabs)
    for _, t in ipairs(tabs) do
        local b = makeButton(panelTabs, t.label, {
            sz = UDim2.fromOffset(t.width or 120, 34), size = 15, zindex = 13,
            color = t.id == activeId and Color3.fromRGB(26, 96, 130) or Color3.fromRGB(20, 34, 50),
            textColor = t.id == activeId and Color3.fromRGB(255, 255, 255) or Color3.fromRGB(190, 214, 232),
        })
        b.Activated:Connect(function() onPick(t.id) end)
    end
end

local function refreshHeader()
    panelCoins.Text = profile and string.format("₵ %s  ·  ◆ %s  ·  Lv.%d", shortNum(profile.coins or 0), shortNum(profile.frags or 0), profile.level or 1) or ""
end

-- ── 상점 / 옷장 공통: 정렬된 의상·무기 목록 ───────────────────────────────────
local function sortItems(items, mode, ownedFn, priceKey)
    local out = {}
    for i, it in ipairs(items) do out[i] = it end
    if mode == "priceAsc" then
        table.sort(out, function(a, b) return (a[priceKey] or 0) < (b[priceKey] or 0) end)
    elseif mode == "priceDesc" then
        table.sort(out, function(a, b) return (a[priceKey] or 0) > (b[priceKey] or 0) end)
    elseif mode == "owned" then
        table.sort(out, function(a, b)
            local ao, bo = ownedFn(a) and 0 or 1, ownedFn(b) and 0 or 1
            if ao ~= bo then return ao < bo end
            return (a[priceKey] or 0) < (b[priceKey] or 0)
        end)
    end
    return out
end

local function sortBar(kind)
    local bar = Instance.new("Frame")
    bar.Name = "SortBar"
    bar.BackgroundTransparency = 1
    bar.Size = UDim2.new(1, 0, 0, 36)
    bar.LayoutOrder = -5
    bar.ZIndex = 13
    bar.Parent = panelBody
    local lay = Instance.new("UIListLayout")
    lay.FillDirection = Enum.FillDirection.Horizontal
    lay.Padding = UDim.new(0, 6)
    lay.Parent = bar
    local cur = profile and profile.settings and profile.settings.shopSort and profile.settings.shopSort[kind] or "default"
    for _, sd in ipairs(Modes.SHOP_SORTS) do
        local b = makeButton(bar, sd.ko, {
            sz = UDim2.fromOffset(104, 30), size = 14, zindex = 14,
            color = sd.id == cur and Color3.fromRGB(26, 96, 130) or Color3.fromRGB(18, 30, 46),
        })
        b.Activated:Connect(function()
            local payload = { shopSortWeapon = kind == "weapon" and sd.id or nil, shopSortOutfit = kind == "outfit" and sd.id or nil }
            remotes[Remotes.SetSettings]:FireServer(payload)
            if profile and profile.settings then
                profile.settings.shopSort[kind] = sd.id
            end
            renderPanel()
        end)
    end
end

-- ── 패널 렌더러 ───────────────────────────────────────────────────────────────
openPanel = function(id)
    if id == nil or currentPanel == id then
        closePanels()
        return
    end
    currentPanel = id
    if id == "modes" then
        -- [PLAY] → "게임 선택" 전체 화면 (배드워즈 스타일 · BlurEffect + 어두운 스크림)
        panel.Visible = false
        renderGameSelect()
        gsLeave.Visible = modeState ~= nil and modeState.active == true
        gsClose.Position = UDim2.new(0.5, gsLeave.Visible and -126 or 0, 1, -24)
        gameSelect.Visible = true
        gameSelectBlur.Enabled = true
        return
    end
    gameSelect.Visible = false
    gameSelectBlur.Enabled = false
    panel.Visible = true
    -- 부드러운 패널 열기 (TweenService: 살짝 작게 → 1.0 스프링)
    panel.Size = UDim2.fromOffset(780, 600)
    uiScale.Scale = uiScale.Scale * 0.94
    task.defer(function()
        updateScale()
        tweenTo(uiScale, { Scale = 1 }, 0.18, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
    end)
    renderPanel()
end

panelClose.Activated:Connect(function()
    closePanels()
end)

-- 상점(무기) ────────────────────────────────────────────────────────────────────
local function renderShopWeapons()
    local isAdmin = GameConfig.isAdmin(player)
    local ownedweapons = profile and profile.ownedWeapons or {}
    local list = {}
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if def and (not def.adminOnly or isAdmin) and not def.storyOnly then
            list[#list + 1] = def
        end
    end
    local sortMode = profile and profile.settings and profile.settings.shopSort and profile.settings.shopSort.weapon or "default"
    local sorted = sortItems(list, sortMode, function(d) return ownedweapons[d.id] == true end, "price")
    sortBar("weapon")
    for _, def in ipairs(sorted) do
        local owned = ownedweapons[def.id] == true
        local equipped = profile and profile.weaponId == def.id
        local rar = rarityOf(def)
        local rarCol = RARITY_COLOR[rar] or Color3.fromRGB(235, 245, 252)
        local r = row(nil, 46)
        addStroke(r, rarCol, 1.2, 0.55)
        -- 왼쪽 등급 색상 바
        local rarBar = Instance.new("Frame")
        rarBar.Name = "RarityBar"
        rarBar.Size = UDim2.fromOffset(5, 34)
        rarBar.Position = UDim2.fromOffset(2, 6)
        rarBar.BackgroundColor3 = rarCol
        rarBar.BorderSizePixel = 0
        rarBar.ZIndex = 14
        rarBar.Parent = r
        corner(rarBar, 3)
        makeLabel(r, string.format("%s  ·  %s  ·  [%s]", def.name, def.tag, RARITY_KO[rar] or rar), { size = 16, sz = UDim2.new(0.36, 0, 0, 22), pos = UDim2.fromOffset(14, 2), color = rarCol, zindex = 14 })
        local dps = def.dmg * (def.pellets or 1) * (def.rpm / 60)
        makeLabel(r, string.format("피해 %s ×%d · 연사 %d · 탄창 %d · 재장전 %.2f초 · 초당 %s%s", tostring(def.dmg), def.pellets or 1, def.rpm, def.mag, def.reload, shortNum(dps), def.desc and ("  — " .. def.desc) or ""), {
            size = 13, color = Color3.fromRGB(165, 200, 225), sz = UDim2.new(1, -330, 0, 18), pos = UDim2.fromOffset(14, 24), zindex = 14,
        }).TextTruncate = Enum.TextTruncate.AtEnd
        local priceLabel
        if equipped then
            priceLabel = "장착 중"
        elseif owned then
            priceLabel = "보유"
        elseif def.price <= 0 then
            priceLabel = "기본 지급"
        else
            priceLabel = "₵ " .. shortNum(def.price)
        end
        makeLabel(r, priceLabel, { size = 15, color = equipped and GREEN or (owned and ACCENT or GOLD), sz = UDim2.fromOffset(110, 30), pos = UDim2.new(1, -310, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        -- [보기] → ViewportFrame 3D 회전 미리보기 (WeaponModels 공용 빌더)
        local viewBtn = makeButton(r, "보기", { sz = UDim2.fromOffset(50, 32), pos = UDim2.new(1, -190, 0, 7), color = Color3.fromRGB(48, 62, 96), size = 13, zindex = 14 })
        viewBtn.Activated:Connect(function()
            showWeaponPreview(def)
        end)
        local actionText, actionColor
        if equipped then
            actionText, actionColor = "장착됨", Color3.fromRGB(24, 70, 50)
        elseif owned then
            actionText, actionColor = "장착", Color3.fromRGB(22, 96, 130)
        else
            actionText, actionColor = "구매", Color3.fromRGB(120, 84, 16)
        end
        local btn = makeButton(r, actionText, { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = actionColor, zindex = 14 })
        btn.Activated:Connect(function()
            if equipped then return end
            if owned then
                remotes[Remotes.Equip]:FireServer(def.id)
            else
                remotes[Remotes.BuyWeapon]:FireServer(def.id)
            end
        end)
    end
    panelFooter.Text = string.format("총 %d종 표시 · 등급 색: 일반·희귀·영웅·전설·신화 · [보기] = 3D 회전 미리보기 (ViewportFrame · WeaponModels 공용 빌더) · 장착은 1/2/X 또는 [장착] 버튼 · 구매는 즉시 장착되지는 않습니다", #sorted)
end

-- 의상 목록 (상점 탭 · 옷장 공통) ──────────────────────────────────────────────
local function renderOutfits(slotFilter)
    local isAdmin = GameConfig.isAdmin(player)
    local owned = profile and profile.ownedOutfits or {}
    local equipped = profile and profile.equipped or {}
    local list = {}
    for _, o in ipairs(Outfits.LIST) do
        if (not slotFilter or o.slot == slotFilter) and (not o.adminOnly or isAdmin) then
            list[#list + 1] = o
        end
    end
    local sortMode = profile and profile.settings and profile.settings.shopSort and profile.settings.shopSort.outfit or "default"
    local sorted = sortItems(list, sortMode, function(o) return owned[o.id] == true end, "price")
    local SLOT_KO = { hat = "모자", top = "상의", bottom = "바지" }
    for _, o in ipairs(sorted) do
        local isOwned = owned[o.id] == true
        if o.storyOnly and profile and profile.story then
            local camp = Outfits.STORY_ONLY_CAMP[o.id]
            if camp and StoryData.campAllClear(profile, camp) then isOwned = true end
        end
        local isEquipped = equipped[o.slot] == o.id
        local r = row(nil, 46)
        local dot = Instance.new("Frame")
        dot.BackgroundColor3 = Outfits.mainColor(o)
        dot.BorderSizePixel = 0
        dot.Size = UDim2.fromOffset(16, 30)
        dot.Position = UDim2.fromOffset(12, 8)
        dot.ZIndex = 14
        dot.Parent = r
        corner(dot, 4)
        makeLabel(r, string.format("[%s] %s  ·  %s", SLOT_KO[o.slot] or o.slot, o.name, o.en), { size = 16, sz = UDim2.new(0.42, 0, 0, 22), pos = UDim2.fromOffset(36, 2), zindex = 14 })
        makeLabel(r, string.format("%s%s%s", o.desc or "", o.setLabel and ("  ·  " .. o.setLabel) or "", o.adminOnly and "  ·  어드민 전용" or (o.storyOnly and "  ·  스토리 보상" or "")), {
            size = 13, color = Color3.fromRGB(165, 200, 225), sz = UDim2.new(0.42, 0, 0, 18), pos = UDim2.fromOffset(36, 24), zindex = 14,
        })
        local priceText
        if isEquipped then priceText = "장착 중"
        elseif o.adminOnly then priceText = "어드민 전용"
        elseif o.storyOnly then priceText = isOwned and "보유(보상)" or "스토리 보상"
        elseif isOwned then priceText = "보유"
        else priceText = "₵ " .. shortNum(o.price) end
        makeLabel(r, priceText, { size = 15, color = isEquipped and GREEN or (isOwned and ACCENT or GOLD), sz = UDim2.fromOffset(110, 30), pos = UDim2.new(1, -250, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        local btnText, btnColor, disabled
        if isEquipped then
            btnText, btnColor, disabled = "벗기", Color3.fromRGB(70, 36, 44), false
        elseif isOwned then
            btnText, btnColor = "장착", Color3.fromRGB(22, 96, 130)
        elseif o.adminOnly or o.storyOnly then
            btnText, btnColor, disabled = "획득 불가", Color3.fromRGB(34, 38, 46), true
        else
            btnText, btnColor = "구매", Color3.fromRGB(120, 84, 16)
        end
        local btn = makeButton(r, btnText, { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = btnColor, zindex = 14 })
        btn.Activated:Connect(function()
            if disabled then return end
            if isEquipped then
                remotes[Remotes.EquipOutfit]:FireServer({ slot = o.slot, id = "" })
            elseif isOwned then
                remotes[Remotes.EquipOutfit]:FireServer({ slot = o.slot, id = o.id })
            else
                remotes[Remotes.BuyOutfit]:FireServer(o.id)
            end
        end)
    end
    return #sorted
end

-- 총 훈련 ─────────────────────────────────────────────────────────────────────
local function renderTraining()
    local profileW = profile and profile.wlv or {}
    local ownedWeapons = profile and profile.ownedWeapons or {}
    local list = {}
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if def then
            if def.adminOnly then
                if GameConfig.isAdmin(player) then list[#list + 1] = def end
            elseif def.storyOnly then
                if profile and profile.story and profile.story.secretWeapon then list[#list + 1] = def end
            elseif ownedWeapons[id] then
                list[#list + 1] = def
            end
        end
    end
    local hdr = makeLabel(panelBody, "보유 무기를 코인 + 강화 파편으로 단련합니다 · 훈련 Lv.0~10 (50+40Lv₵ · 파편 1+⌊Lv/3⌋) → Lv.10 이후 한계돌파 (600+250(b-1)+60(b-1)²₵ · 파편 4+b) · 피해 +6%/Lv·연사 +2%·탄창 +5%·재장전 -2.5%·확산 -1.5%", {
        size = 13, color = Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, 0, 0, 40), wrap = true, order = -5,
    })
    for _, def in ipairs(list) do
        local lv = profileW[def.id] or 0
        local tier = Weapons.wupTier(lv)
        local mul = Weapons.wupMul(lv)
        local costC = Weapons.wupCostCoins(lv)
        local costF = Weapons.wupCostFrag(lv)
        local r = row(nil, 48)
        makeLabel(r, string.format("%s  ·  Lv.%d %s", def.name, lv, tier.ko), { size = 16, sz = UDim2.new(0.4, 0, 0, 22), pos = UDim2.fromOffset(12, 2), zindex = 14 })
        makeLabel(r, string.format("피해 ×%.3f · 연사 ×%.3f · 탄창 ×%.3f · 재장전 ×%.3f · 확산 ×%.3f", mul.dmg, mul.rpm, mul.mag, mul.reload, mul.spread), {
            size = 13, color = Color3.fromRGB(165, 200, 225), sz = UDim2.new(1, -316, 0, 18), pos = UDim2.fromOffset(12, 24), zindex = 14,
        }).TextTruncate = Enum.TextTruncate.AtEnd
        makeLabel(r, string.format("다음: ₵ %s · 파편 %d", shortNum(costC), costF), { size = 15, color = GOLD, sz = UDim2.fromOffset(170, 30), pos = UDim2.new(1, -300, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        local viewBtn = makeButton(r, "보기", { sz = UDim2.fromOffset(50, 32), pos = UDim2.new(1, -190, 0, 7), color = Color3.fromRGB(48, 62, 96), size = 13, zindex = 14 })
        viewBtn.Activated:Connect(function()
            showWeaponPreview(def)
        end)
        local btn = makeButton(r, lv >= Weapons.WUP_MAX and "한계돌파" or "훈련", { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = Color3.fromRGB(22, 96, 130), zindex = 14 })
        btn.Activated:Connect(function()
            remotes[Remotes.TrainWeapon]:FireServer(def.id)
        end)
    end
    local hdr2 = makeLabel(panelBody, "※ 인게임 업그레이드(◆ 에너지): 웨이브 모드·공터에서 단가 50+⌊레벨/25⌋×25 — 총(피해 +18%/Lv)·체력(최대 HP +30·회복 45) · 모드 HUD 아래 [총 강화]·[체력 강화] 버튼은 모드 안에서 UIController 가 보여 줍니다", {
        size = 12, color = Color3.fromRGB(150, 185, 210), sz = UDim2.new(1, 0, 0, 36), wrap = true,
    })
end

-- 미션(출석 · 일일 · 주간) ────────────────────────────────────────────────────
local function renderMissions()
    if missionsTab == "badges" then
        -- 업적 배지 8종 (Badges.LIST) — 달성/미달성 + 진행도
        local earned = (profile and profile.earnedBadges) or {}
        local got = 0
        for _, bd in ipairs(Badges.LIST) do if earned[bd.key] then got += 1 end end
        makeLabel(panelBody, string.format("업적 배지 %d / %d 획득 — 조건을 달성하면 자동으로 지급됩니다 (Roblox 배지 ID 연결 시 계정 배지로도 지급)", got, Badges.COUNT), {
            size = 15, color = GOLD, sz = UDim2.new(1, 0, 0, 26), order = -5,
        })
        for _, bd in ipairs(Badges.LIST) do
            local have = earned[bd.key] == true
            local okP, pText = pcall(function() return Badges.progressText(profile, bd.key) end)
            if not okP then pText = "" end
            local r = row(nil, 52)
            addStroke(r, have and Color3.fromRGB(255, 207, 92) or Color3.fromRGB(70, 90, 110), 1.2, have and 0.25 or 0.6)
            local icon = makeLabel(r, have and "🏆" or "🔒", { size = 24, sz = UDim2.fromOffset(40, 34), pos = UDim2.fromOffset(10, 9), xAlign = Enum.TextXAlignment.Center, zindex = 14 })
            makeLabel(r, bd.name, { size = 16, font = Enum.Font.GothamBold, sz = UDim2.new(0.4, 0, 0, 22), pos = UDim2.fromOffset(56, 4), color = have and Color3.fromRGB(255, 224, 140) or Color3.fromRGB(210, 226, 240), zindex = 14 })
            makeLabel(r, string.format("%s  ·  %s", bd.desc, tostring(pText or "")), { size = 13, color = have and GREEN or Color3.fromRGB(150, 185, 210), sz = UDim2.new(0.56, 0, 0, 20), pos = UDim2.fromOffset(56, 27), zindex = 14 })
            makeLabel(r, have and "획득 완료 ✓" or "미획득", { size = 15, font = Enum.Font.GothamBold, color = have and GREEN or Color3.fromRGB(140, 152, 168), sz = UDim2.fromOffset(120, 30), pos = UDim2.new(1, -134, 0, 11), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        end
        panelFooter.Text = "배지 8종: 스토리 25 / 50 / 75 / 125 클리어 · 서바이벌 5웨이브 돌파 · Lv.15 베테랑 · 총 10종 수집 · 어드민 si9maz 만남(어드민 접속 중 한 번) · badgeId 는 출시 전 준비 중(0) — 달성 시 프로필에 저장됩니다"
        return
    end
    if missionsTab == "attendance" then
        local streak = profile and profile.attendance and profile.attendance.streak or 0
        local day = profile and profile.attendanceDay
        local waitSec = profile and profile.attendanceWait or 0
        local r = row(nil, 120)
        for i = 1, 7 do
            local reward = Missions.ATT_REWARDS[i]
            local got = (streak >= i) or (streak == 0 and day and day > i)
            local box = Instance.new("Frame")
            box.Name = "Day" .. i
            box.BackgroundColor3 = got and Color3.fromRGB(26, 78, 54) or Color3.fromRGB(20, 34, 50)
            box.BorderSizePixel = 0
            box.Size = UDim2.fromOffset(100, 104)
            box.Position = UDim2.fromOffset(10 + (i - 1) * 107, 8)
            box.ZIndex = 14
            box.Parent = r
            corner(box, 8)
            makeLabel(box, "DAY " .. i, { size = 16, font = Enum.Font.GothamBlack, sz = UDim2.new(1, 0, 0, 24), pos = UDim2.fromOffset(0, 6), xAlign = Enum.TextXAlignment.Center, zindex = 15, color = reward.special and GOLD or ACCENT })
            makeLabel(box, string.format("₵ %d%s", reward.coin, (reward.xp or 0) > 0 and ("\n+" .. reward.xp .. " XP") or ""), { size = 14, sz = UDim2.new(1, 0, 0, 44), pos = UDim2.fromOffset(0, 32), xAlign = Enum.TextXAlignment.Center, zindex = 15, wrap = true })
            makeLabel(box, got and "완료" or (day == i and "받을 수 있음" or "잠금"), { size = 12, sz = UDim2.new(1, 0, 0, 18), pos = UDim2.fromOffset(0, 80), xAlign = Enum.TextXAlignment.Center, zindex = 15, color = got and GREEN or (day == i and GOLD or Color3.fromRGB(140, 150, 165)) })
        end
        local info = makeLabel(panelBody, day and string.format("지금 수령 가능: %d일차 — 보상 ₵ %d%s", day, Missions.ATT_REWARDS[day].coin, (Missions.ATT_REWARDS[day].xp or 0) > 0 and (" · " .. Missions.ATT_REWARDS[day].xp .. " XP") or "")
            or string.format("다음 출석까지 %s 남았습니다 (마지막 수령 +24시간 · 48시간 넘기면 Day 1 로 초기화)", fmtTime(waitSec)), {
            size = 17, color = GOLD, sz = UDim2.new(1, 0, 0, 30), order = 0,
        })
        local btn = makeButton(panelBody, day and ("출석 수령 (DAY " .. day .. ")") or "아직 수령할 수 없습니다", { sz = UDim2.fromOffset(260, 44), color = day and Color3.fromRGB(120, 84, 16) or Color3.fromRGB(40, 44, 54), size = 17 })
        btn.Activated:Connect(function()
            if day then remotes[Remotes.ClaimAttendance]:FireServer() end
        end)
    else
        local isDaily = missionsTab == "daily"
        local ids = profile and profile.quests and (isDaily and profile.quests.daily or profile.quests.weekly) or {}
        local progress = profile and profile.quests and profile.quests.progress or {}
        local claimed = profile and profile.quests and profile.quests.claimed or {}
        local key = isDaily and profile and profile.quests.day or profile and profile.quests.week
        makeLabel(panelBody, string.format("%s 미션 (풀 %d종 중 %d개 선택) · 기준 %s — %s", isDaily and "일일" or "주간", isDaily and #Missions.POOL.d or #Missions.POOL.w, isDaily and Missions.DAILY_COUNT or Missions.WEEKLY_COUNT, tostring(key or ""), isDaily and "매일 0시(KST) 갱신" or "매주 월요일 0시(KST) 갱신"), {
            size = 14, color = Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, 0, 0, 26), order = -5,
        })
        if #ids == 0 then
            makeLabel(panelBody, "미션을 불러오는 중입니다… (서버가 날짜·주차를 확인해 뽑습니다)", { size = 16, sz = UDim2.new(1, 0, 0, 30) })
        end
        for _, id in ipairs(ids) do
            local def = Missions.get(id)
            if def then
                local p = math.min(def.target, progress[id] or 0)
                local done = p >= def.target
                local got = claimed[id] == true
                local r = row(nil, 46)
                makeLabel(r, def.ko, { size = 16, sz = UDim2.new(0.5, 0, 0, 22), pos = UDim2.fromOffset(12, 2), zindex = 14 })
                makeLabel(r, string.format("%s  ·  %d / %d%s", def.en, p, def.target, done and "  ✓" or ""), { size = 13, color = done and GREEN or Color3.fromRGB(165, 200, 225), sz = UDim2.new(0.5, 0, 0, 18), pos = UDim2.fromOffset(12, 24), zindex = 14 })
                makeLabel(r, string.format("₵ %d · +%d XP", def.coin, def.xp), { size = 15, color = GOLD, sz = UDim2.fromOffset(150, 30), pos = UDim2.new(1, -280, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
                local btn
                if got then
                    btn = makeButton(r, "수령 완료", { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = Color3.fromRGB(28, 60, 44), zindex = 14 })
                elseif done then
                    btn = makeButton(r, "수령", { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = Color3.fromRGB(120, 84, 16), zindex = 14 })
                else
                    btn = makeButton(r, "진행 중", { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 7), color = Color3.fromRGB(34, 44, 58), zindex = 14 })
                end
                btn.Activated:Connect(function()
                    if done and not got then
                        remotes[Remotes.ClaimQuest]:FireServer(id)
                    end
                end)
            end
        end
        panelFooter.Text = "미션 진행도는 실제 플레이와 연결됩니다 (처치·보스·웨이브·사격장·배틀·생존·대전·코인·XP·업그레이드·의상·무기·맵 등) · 슬라이드 킬 · 공중(점프) 킬도 실제 슬라이드/점프 상태와 연동됩니다"
    end
end

-- 스토리 4부작 125스테이지 ────────────────────────────────────────────────────
local function renderStory()
    setTabs({
        { id = 0, label = "1부 우주 방위대", width = 150 },
        { id = 1, label = "2부 암흑 제국", width = 140 },
        { id = 2, label = "3부 심해 도시", width = 140 },
        { id = 3, label = "4부 사이버 도시", width = 155 },
    }, storyCamp, function(id)
        storyCamp = id
        local planets = StoryData.planetsOfCamp(id)
        storyPlanet = planets[1] or 0
        storyStage = 1
        renderPanel()
    end)
    local campDef = StoryData.campaign(storyCamp)
    local unlockedLv = profile ~= nil and (profile.level or 1) >= StoryData.UNLOCK_LEVEL
    local planets = StoryData.planetsOfCamp(storyCamp)
    if not table.find(planets, storyPlanet) then storyPlanet = planets[1] or 0 end
    local hdr = makeLabel(panelBody, string.format("%s — %s · 진행 %d / %d · Lv.%d 해금 %s · 보상: %s%s", campDef.nameKo, campDef.subKo,
        StoryData.campClearedCount(profile, storyCamp), StoryData.CAMP_STAGES[storyCamp + 1], StoryData.UNLOCK_LEVEL,
        unlockedLv and "완료" or "필요",
        campDef.secret and "??? (비밀 무기 singularity)" or (campDef.rewardKo .. " (" .. campDef.rewardSlot .. ")"),
        (profile and profile.story and profile.story.secretWeapon) and " · singularity 해금 ✓" or ""), {
        size = 14, color = GOLD, sz = UDim2.new(1, 0, 0, 44), wrap = true, order = -5,
    })
    -- 행성 목록
    local prow = Instance.new("Frame")
    prow.BackgroundTransparency = 1
    prow.Size = UDim2.new(1, 0, 0, 84)
    prow.ZIndex = 13
    prow.Parent = panelBody
    local pLayout = Instance.new("UIListLayout")
    pLayout.FillDirection = Enum.FillDirection.Horizontal
    pLayout.Padding = UDim.new(0, 6)
    pLayout.Parent = prow
    for _, pIdx in ipairs(planets) do
        local p = StoryData.planet(pIdx)
        local unlocked = StoryData.planetUnlocked(profile or { story = { cleared = {} } }, pIdx)
        local cleared = StoryData.campClearedCount(profile, p.camp) -- not used per planet
        local done = 0
        for st = 1, StoryData.STAGE_COUNT do
            if StoryData.cleared(profile, p.id .. "-" .. st) then done += 1 end
        end
        local b = makeButton(prow, string.format("%d-%d\n%s\n%d/5%s", p.planet, p.loc + 1, p.shortKo, done, unlocked and "" or " 🔒"), {
            sz = UDim2.fromOffset(storyCamp == 3 and 68 or 130, 76), size = 13, wrap = true, zindex = 14,
            color = pIdx == storyPlanet and Color3.fromRGB(26, 96, 130) or (unlocked and Color3.fromRGB(20, 34, 50) or Color3.fromRGB(24, 26, 32)),
            textColor = unlocked and Color3.fromRGB(230, 242, 250) or Color3.fromRGB(120, 128, 140),
        })
        b.Activated:Connect(function()
            storyPlanet = pIdx
            storyStage = 1
            renderPanel()
        end)
    end
    -- 선택한 행성 정보
    local p = StoryData.planet(storyPlanet)
    if p then
        local info = makeLabel(panelBody, string.format("%s (%s) — %s · 보스: %s (%s) · 적 구성: %s", p.nameKo, p.nameEn, p.hintKo, p.boss.ko, p.boss.title, table.concat(p.mix, ", ")), {
            size = 14, color = ACCENT, sz = UDim2.new(1, 0, 0, 40), wrap = true,
        })
        local brief = p.radio and p.radio.briefKo and p.radio.briefKo[1] or ""
        if brief ~= "" then
            makeLabel(panelBody, "“" .. brief .. "”", { size = 13, color = Color3.fromRGB(170, 200, 225), sz = UDim2.new(1, 0, 0, 24), wrap = true })
        end
        -- 스테이지 5개
        local srow = Instance.new("Frame")
        srow.BackgroundTransparency = 1
        srow.Size = UDim2.new(1, 0, 0, 52)
        srow.ZIndex = 13
        srow.Parent = panelBody
        local slay = Instance.new("UIListLayout")
        slay.FillDirection = Enum.FillDirection.Horizontal
        slay.Padding = UDim.new(0, 8)
        slay.Parent = srow
        for st = 1, StoryData.STAGE_COUNT do
            local stageDef = StoryData.stage(storyPlanet, st)
            local cleared = StoryData.cleared(profile, p.id .. "-" .. st)
            local unlocked = StoryData.stageUnlocked(profile or { story = { cleared = {} } }, storyPlanet, st)
            local b = makeButton(srow, string.format("%s %d-%d%s", stageDef.isBoss and "보스" or "스테이지", p.planet, st, cleared and " ✓" or (unlocked and "" or " 🔒")), {
                sz = UDim2.fromOffset(132, 44), size = 15, zindex = 14,
                color = st == storyStage and Color3.fromRGB(26, 96, 130) or (unlocked and Color3.fromRGB(20, 34, 50) or Color3.fromRGB(24, 26, 32)),
                textColor = unlocked and Color3.fromRGB(230, 242, 250) or Color3.fromRGB(120, 128, 140),
            })
            b.Activated:Connect(function()
                storyStage = st
                renderPanel()
            end)
        end
        local stageDef = StoryData.stage(storyPlanet, storyStage)
        if stageDef then
            local rw = StoryData.rewards(profile or { story = { cleared = {} } }, storyPlanet, storyStage)
            local wavesText = {}
            for i, w in ipairs(stageDef.waves) do
                wavesText[#wavesText + 1] = string.format("웨이브 %d: %s (%d마리)", i, w.types, w.count)
            end
            local detail = string.format("스테이지 %d-%d  ·  적 %d마리%s\n%s\n보상: ₵ %d · 파편 %d · XP %d%s", p.planet, storyStage, stageDef.total,
                stageDef.isBoss and ("  ·  보스 " .. p.boss.ko .. " (패턴 " .. p.boss.pattern .. ")" .. (stageDef.final and "  ·  최종 보스 HP " .. StoryData.FINAL_P1_HP .. " → " .. StoryData.FINAL_HP or "")) or "",
                table.concat(wavesText, "\n"), rw.coins, rw.frags, rw.xp, rw.first and "  (첫 클리어 보너스 포함)" or "  (재클리어)")
            makeLabel(panelBody, detail, { size = 14, color = Color3.fromRGB(215, 235, 248), sz = UDim2.new(1, 0, 0, 110), wrap = true })
            local canEnter = unlockedLv and StoryData.stageUnlocked(profile or { story = { cleared = {} } }, storyPlanet, storyStage)
            local btn = makeButton(panelBody, canEnter and ("스테이지 " .. p.planet .. "-" .. storyStage .. " 입장") or (not unlockedLv and ("Lv." .. StoryData.UNLOCK_LEVEL .. " 부터 입장 가능") or "잠긴 스테이지"), {
                sz = UDim2.fromOffset(320, 46), size = 18, color = canEnter and Color3.fromRGB(120, 84, 16) or Color3.fromRGB(40, 44, 54),
            })
            btn.Activated:Connect(function()
                if canEnter then
                    currentPanel = nil
                    panel.Visible = false
                    remotes[Remotes.EnterMode]:FireServer({ mode = "story", pIdx = storyPlanet, stage = storyStage, diff = modeSel.diff })
                end
            end)
        end
    end
    panelFooter.Text = "스토리 4부작 25행성 125스테이지 · 행성마다 5스테이지(5스테이지 = 보스전) · 다음 행성은 이전 행성 5스테이지 전부 클리어 후 해금 · 4부 올클리어 시 비밀 무기 singularity 해금"
end

-- 모드/맵/난이도 선택 ──────────────────────────────────────────────────────────
local function renderModes()
    local isAdmin = GameConfig.isAdmin(player)
    makeLabel(panelBody, "모드 — 대전 홀 발판 또는 여기서 입장", { size = 15, color = ACCENT, sz = UDim2.new(1, 0, 0, 24), order = -10 })
    local mrow = Instance.new("Frame")
    mrow.BackgroundTransparency = 1
    mrow.Size = UDim2.new(1, 0, 0, 112)
    mrow.ZIndex = 13
    mrow.Parent = panelBody
    local mlay = Instance.new("UIGridLayout")
    mlay.CellSize = UDim2.fromOffset(172, 52)
    mlay.CellPadding = UDim2.fromOffset(6, 6)
    mlay.SortOrder = Enum.SortOrder.LayoutOrder
    mlay.Parent = mrow
    for i, pm in ipairs(Modes.PLAY_MODES) do
        local locked = false
        if pm.id == "story" and (profile == nil or (profile.level or 1) < StoryData.UNLOCK_LEVEL) then locked = true end
        if pm.id == "public_lot" and not isAdmin and (profile == nil or (profile.level or 1) < GameConfig.ZONES.PublicLot.minLevel) then locked = true end
        local b = makeButton(mrow, string.format("%s%s\n%s", pm.label, locked and " 🔒" or "", pm.en), {
            sz = UDim2.fromOffset(172, 52), size = 13, wrap = true, zindex = 14, LayoutOrder = i,
            color = modeSel.mode == pm.id and Color3.fromRGB(26, 96, 130) or (locked and Color3.fromRGB(24, 26, 32) or Color3.fromRGB(20, 34, 50)),
            textColor = locked and Color3.fromRGB(120, 128, 140) or Color3.fromRGB(230, 242, 250),
        })
        b.Activated:Connect(function()
            if locked then
                panelFooter.Text = pm.id == "story" and ("스토리는 Lv." .. StoryData.UNLOCK_LEVEL .. " 부터 열립니다") or ("공용 공터는 Lv." .. GameConfig.ZONES.PublicLot.minLevel .. " 이상만 (어드민 면제)")
                return
            end
            modeSel.mode = pm.id
            renderPanel()
        end)
    end
    local pm = Modes.playMode(modeSel.mode)
    makeLabel(panelBody, pm and (pm.label .. " — " .. pm.desc) or "", { size = 15, color = GOLD, sz = UDim2.new(1, 0, 0, 26) })

    local needsMap = pm and (pm.base == "range" or pm.base == "battle" or pm.base == "bot_duel" or pm.base == "survival")
    if needsMap then
        makeLabel(panelBody, "맵 7개 (MAP_DEFS) — 원본 설명", { size = 14, color = ACCENT, sz = UDim2.new(1, 0, 0, 22) })
        local mapRow = Instance.new("Frame")
        mapRow.BackgroundTransparency = 1
        mapRow.Size = UDim2.new(1, 0, 0, 92)
        mapRow.ZIndex = 13
        mapRow.Parent = panelBody
        local lay = Instance.new("UIGridLayout")
        lay.CellSize = UDim2.fromOffset(172, 42)
        lay.CellPadding = UDim2.fromOffset(6, 6)
        lay.Parent = mapRow
        for i, mp in ipairs(Modes.MAPS) do
            local b = makeButton(mapRow, string.format("%s\n%s", mp.name, mp.hint), {
                sz = UDim2.fromOffset(172, 42), size = 11, wrap = true, zindex = 14, LayoutOrder = i,
                color = modeSel.mapId == mp.id and Color3.fromRGB(26, 96, 130) or Color3.fromRGB(20, 34, 50),
            })
            b.Activated:Connect(function()
                modeSel.mapId = mp.id
                renderPanel()
            end)
        end
    end

    if pm and pm.base == "bot_duel" then
        makeLabel(panelBody, "AI 대전 형식 (DUEL_OPTS) — 먼저 10킬 또는 3분", { size = 14, color = ACCENT, sz = UDim2.new(1, 0, 0, 22) })
        local drow = Instance.new("Frame")
        drow.BackgroundTransparency = 1
        drow.Size = UDim2.new(1, 0, 0, 44)
        drow.ZIndex = 13
        drow.Parent = panelBody
        local dlay = Instance.new("UIListLayout")
        dlay.FillDirection = Enum.FillDirection.Horizontal
        dlay.Padding = UDim.new(0, 8)
        dlay.Parent = drow
        for _, optId in ipairs({ "1v1", "2v2", "ffa3", "ffa4" }) do
            local opt = Modes.DUEL.OPTS[optId]
            local b = makeButton(drow, opt.label, {
                sz = UDim2.fromOffset(120, 36), zindex = 14,
                color = modeSel.duelOpt == optId and Color3.fromRGB(26, 96, 130) or Color3.fromRGB(20, 34, 50),
            })
            b.Activated:Connect(function()
                modeSel.duelOpt = optId
                renderPanel()
            end)
        end
    end

    if pm and pm.base ~= "practice" then
        makeLabel(panelBody, "난이도 3개 (DIFFS) — 적 체력·이동·공격·보상 배율", { size = 14, color = ACCENT, sz = UDim2.new(1, 0, 0, 22) })
        local drow2 = Instance.new("Frame")
        drow2.BackgroundTransparency = 1
        drow2.Size = UDim2.new(1, 0, 0, 60)
        drow2.ZIndex = 13
        drow2.Parent = panelBody
        local dlay2 = Instance.new("UIListLayout")
        dlay2.FillDirection = Enum.FillDirection.Horizontal
        dlay2.Padding = UDim.new(0, 8)
        dlay2.Parent = drow2
        for _, diffId in ipairs(Modes.DIFF_ORDER) do
            local d = Modes.DIFFS[diffId]
            local info = Modes.DIFF_INFO[diffId]
            local b = makeButton(drow2, string.format("%s · %s\n체력 ×%s · 피해 ×%s · 보상 ×%s", d.label, info.en, tostring(d.hp), tostring(d.dmg), tostring(d.money)), {
                sz = UDim2.fromOffset(236, 50), size = 12, wrap = true, zindex = 14,
                color = modeSel.diff == diffId and Color3.fromRGB(26, 96, 130) or Color3.fromRGB(20, 34, 50),
            })
            b.Activated:Connect(function()
                modeSel.diff = diffId
                renderPanel()
            end)
        end
    end

    if modeState and modeState.active then
        local leaveBtn = makeButton(panelBody, "현재 모드 나가기 (대기실로)", { sz = UDim2.fromOffset(260, 40), color = Color3.fromRGB(120, 30, 44), size = 16 })
        leaveBtn.Activated:Connect(function()
            currentPanel = nil
            panel.Visible = false
            remotes[Remotes.LeaveMode]:FireServer()
        end)
    end

    local enterText, enterColor = "입장", Color3.fromRGB(22, 110, 70)
    if pm and pm.id == "story" then enterText, enterColor = "스토리 스테이지 선택으로 이동", Color3.fromRGB(120, 84, 16) end
    local enter = makeButton(panelBody, enterText, { sz = UDim2.fromOffset(320, 48), color = enterColor, size = 18 })
    enter.Activated:Connect(function()
        if not pm then return end
        if pm.id == "story" then
            storyCamp = 0
            if profile and profile.story and type(profile.story.last) == "string" and profile.story.last ~= "" then
                local lastSt = StoryData.stageByKey(profile.story.last)
                if lastSt then
                    storyCamp = lastSt.camp or 0
                    storyPlanet = lastSt.pIdx or 0
                    storyStage = lastSt.stage or 1
                end
            end
            currentPanel = "story"
            renderPanel()
            return
        end
        currentPanel = nil
        panel.Visible = false
        remotes[Remotes.EnterMode]:FireServer({ mode = pm.id, mapId = modeSel.mapId, diff = modeSel.diff, duelOpt = modeSel.duelOpt })
    end)

    -- 내 기록
    local st = profile and profile.stats
    if st then
        makeLabel(panelBody, string.format("내 기록 — 플레이 %d · 처치 %d · 보스 %d · AI 대전 승리 %d · 스토리 클리어 %d/125 · 사격장 최고 %d · 최장 생존 %s · 웨이브 최고 (쉬움 %d / 보통 %d / 어려움 %d)",
            st.plays or 0, st.kills or 0, st.bossKills or 0, st.duelWins or 0, st.storyCleared or 0, st.bestRange or 0, fmtTime(st.survBest or 0),
            (st.bestWave and st.bestWave.easy) or 0, (st.bestWave and st.bestWave.normal) or 0, (st.bestWave and st.bestWave.hard) or 0), {
            size = 13, color = Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, 0, 0, 40), wrap = true,
        })
    end
    panelFooter.Text = "대전 홀(정면 문)의 매치 발판으로도 게임을 고를 수 있습니다"
end

-- 설정 ─────────────────────────────────────────────────────────────────────────
local function stepper(label, key, minV, maxV, step, isInt, unit)
    local s = profile and profile.settings or {}
    local value = s[key] or 0
    local r = row(nil, 46)
    makeLabel(r, label, { size = 16, sz = UDim2.new(0.45, 0, 0, 30), pos = UDim2.fromOffset(12, 8), zindex = 14 })
    local minus = makeButton(r, "−", { sz = UDim2.fromOffset(38, 32), pos = UDim2.new(1, -300, 0, 7), zindex = 14 })
    local val = makeLabel(r, (isInt and tostring(math.floor(value + 0.5)) or string.format("%.2f", value)) .. (unit or ""), { size = 16, sz = UDim2.fromOffset(130, 30), pos = UDim2.new(1, -255, 0, 8), xAlign = Enum.TextXAlignment.Center, color = ACCENT, zindex = 14 })
    local plus = makeButton(r, "+", { sz = UDim2.fromOffset(38, 32), pos = UDim2.new(1, -118, 0, 7), zindex = 14 })
    local function apply(delta)
        local v = math.clamp(value + delta, minV, maxV)
        value = v
        val.Text = (isInt and tostring(math.floor(v + 0.5)) or string.format("%.2f", v)) .. (unit or "")
        if profile and profile.settings then profile.settings[key] = v end
        remotes[Remotes.SetSettings]:FireServer({ [key] = v })
    end
    minus.Activated:Connect(function() apply(-step) end)
    plus.Activated:Connect(function() apply(step) end)
end

local function renderSettings()
    stepper("마우스·터치 감도 (0.30~3.00)", "sens", 0.3, 3, 0.05, false, "×")
    stepper("배경 음량", "bgm", 0, 100, 5, true, "")
    stepper("효과 음량", "sfx", 0, 100, 5, true, "")
    stepper("화면 흔들림 (반동 연출)", "shake", 0, 2, 0.1, false, "×")
    makeLabel(panelBody, "그래픽 품질·해상도 설정은 없습니다 — Roblox ESC 메뉴의 기본 그래픽 설정을 사용합니다 (모바일은 자동)", {
        size = 13, color = Color3.fromRGB(140, 175, 200), sz = UDim2.new(1, 0, 0, 20), wrap = true,
    })

    -- 장비 프리셋 (FAST_LOADOUT 게임패스: 슬롯 4칸 · 기본 1칸)
    local slots = math.max(1, tonumber(passesInfo.loadoutSlots) or 1)
    local loadouts = (profile and profile.loadouts) or {}
    makeLabel(panelBody, string.format("장비 프리셋 %d / 4칸 — 현재 무기·의상을 저장하고 원터치로 불러옵니다 (2~4칸: FAST_LOADOUT 패스 · %s)", slots, passesInfo.passes and passesInfo.passes.FAST_LOADOUT and "보유 ✓" or "미보유"), {
        size = 15, font = Enum.Font.GothamBold, color = ACCENT, sz = UDim2.new(1, 0, 0, 24), wrap = true,
    })
    for slot = 1, 4 do
        local unlocked = slot <= slots
        local snap = loadouts[tostring(slot)] or loadouts[slot]
        local r = row(nil, 44)
        if not unlocked then
            r.BackgroundTransparency = 0.55
        end
        local desc = "비어 있음"
        if snap then
            local wdef = Weapons.get(snap.weaponId or "")
            desc = string.format("%s · 모자 %s · 상의 %s · 바지 %s", wdef and wdef.name or tostring(snap.weaponId or "-"),
                tostring(snap.hat or "-"), tostring(snap.top or "-"), tostring(snap.bottom or "-"))
        end
        makeLabel(r, string.format("프리셋 %d%s", slot, unlocked and "" or "  🔒 (FAST_LOADOUT)"), { size = 15, font = Enum.Font.GothamBold, sz = UDim2.new(0.3, 0, 0, 22), pos = UDim2.fromOffset(12, 10), zindex = 14, color = unlocked and Color3.fromRGB(230, 242, 250) or Color3.fromRGB(120, 130, 145) })
        makeLabel(r, desc, { size = 12, color = Color3.fromRGB(160, 195, 220), sz = UDim2.new(0.44, 0, 0, 22), pos = UDim2.fromOffset(230, 11), zindex = 14 })
        local saveBtn = makeButton(r, "저장", { sz = UDim2.fromOffset(70, 30), pos = UDim2.new(1, -156, 0, 7), color = unlocked and Color3.fromRGB(24, 86, 110) or Color3.fromRGB(40, 44, 54), size = 13, zindex = 14 })
        saveBtn.Activated:Connect(function()
            remotes[Remotes.Loadout]:FireServer({ action = "save", slot = slot })
        end)
        local loadBtn = makeButton(r, "불러오기", { sz = UDim2.fromOffset(78, 30), pos = UDim2.new(1, -82, 0, 7), color = (unlocked and snap) and Color3.fromRGB(100, 78, 20) or Color3.fromRGB(40, 44, 54), size = 13, zindex = 14 })
        loadBtn.Activated:Connect(function()
            remotes[Remotes.Loadout]:FireServer({ action = "load", slot = slot })
        end)
    end

    -- 첫 접속 튜토리얼 다시 보기 (v7.53)
    local tutRow = row(nil, 46)
    makeLabel(tutRow, "첫 접속 튜토리얼 (조작법 · 대기실 안내 · 성장)", { size = 15, font = Enum.Font.GothamBold, sz = UDim2.new(0.6, 0, 0, 26), pos = UDim2.fromOffset(12, 10), zindex = 14, color = ACCENT })
    local tutReplayBtn = makeButton(tutRow, "튜토리얼 다시 보기", { sz = UDim2.fromOffset(170, 32), pos = UDim2.new(1, -182, 0, 7), color = Color3.fromRGB(24, 86, 110), size = 14, zindex = 14 })
    tutReplayBtn.Activated:Connect(function()
        closePanels()
        openTutorial(1)
    end)

    makeLabel(panelBody, "계정 — 로블록스 계정으로 자동 로그인됩니다 (로그인 UI 없음)\n표시 이름: " .. player.DisplayName .. " · @" .. player.Name .. " · UserId " .. tostring(player.UserId)
        .. (GameConfig.isAdmin(player) and "  ·  어드민 (ADMIN 배지 · sovereign · 어드민 갑옷 최대 HP +120 · 공용 제한 면제)" or ""), {
        size = 14, color = GameConfig.isAdmin(player) and GOLD or Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, 0, 0, 56), wrap = true,
    })
    makeLabel(panelBody, "PC 키 안내 — 좌클릭 사격 · 우클릭 조준(ADS) · R 재장전 · C / LeftCtrl 슬라이드(재입력 = 캔슬 · 점프 = 슬라이드 점프) · X 빠른 무기 교체 · 1/2/휠 무기 교체 · B 무기 목록 · M 게임 선택\n이동 WASD · 점프 Space · 카메라 마우스 · 줌 마우스휠 — 모두 로블록스 기본 조작 (1인칭: 휠로 최대한 당기기 · 3인칭: 휠로 밀기, 0.5~28 studs)\n터치 — 로블록스 기본 엄지스틱·점프·핀치 줌 + 오른쪽 FPS 버튼 5개(발사·슬라이드·조준·재장전·무기 교체) · 왼쪽 메뉴 버튼\n음량 설정은 화면에 표시만 되고, 사운드 파일은 Roblox 에 직접 업로드해 연결해야 들립니다 (README 참고)", {
        size = 13, color = Color3.fromRGB(200, 222, 238), sz = UDim2.new(1, 0, 0, 92), wrap = true,
    })
end

-- ── 상점 · Robux 탭 (게임패스 5종 · 개발자 상품 6종 — ShopBM) ────────────────────────
local function renderRobux()
    local passes = passesInfo.passes or {}
    makeLabel(panelBody, string.format("Robux 상품 — 게임패스 5종(영구) · 개발자 상품 6종(소모품) · 배수 코인 ×%.2f · XP ×%.2f%s", tonumber(passesInfo.coinMult) or 1, tonumber(passesInfo.xpMult) or 1,
        (passesInfo.reviveCredits or 0) > 0 and ("  ·  보유 부활권 " .. tostring(passesInfo.reviveCredits) .. "장") or ""), {
        size = 14, color = GOLD, sz = UDim2.new(1, 0, 0, 24), wrap = true, order = -5,
    })
    local refBtn = makeButton(panelBody, "보유 패스 · 상품 새로고침", { sz = UDim2.fromOffset(220, 32), color = Color3.fromRGB(24, 86, 110), size = 14 })
    refBtn.Activated:Connect(function()
        remotes[Remotes.RefreshPasses]:FireServer()
    end)
    for _, ps in ipairs(ShopBM.GAMEPASSES) do
        local owned = passes[ps.key] == true
        local r = row(nil, 48)
        addStroke(r, owned and Color3.fromRGB(77, 255, 158) or Color3.fromRGB(120, 150, 190), 1.2, owned and 0.2 or 0.55)
        makeLabel(r, ps.name, { size = 16, font = Enum.Font.GothamBold, sz = UDim2.new(0.4, 0, 0, 22), pos = UDim2.fromOffset(12, 3), color = owned and GREEN or Color3.fromRGB(235, 245, 252), zindex = 14 })
        makeLabel(r, ps.desc, { size = 12, color = Color3.fromRGB(160, 195, 220), sz = UDim2.new(0.56, 0, 0, 30), pos = UDim2.fromOffset(12, 24), zindex = 14, wrap = true })
        makeLabel(r, string.format("%d R$", ps.priceRobux or 0), { size = 15, color = GOLD, sz = UDim2.fromOffset(90, 30), pos = UDim2.new(1, -232, 0, 9), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        local pid = tonumber(ps.gamePassId) or 0
        local buy = makeButton(r, owned and "보유 ✓" or (pid > 0 and "구매" or "출시 전"), { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 8), color = owned and Color3.fromRGB(24, 70, 50) or Color3.fromRGB(88, 60, 120), zindex = 14 })
        buy.Activated:Connect(function()
            if owned then return end
            if pid <= 0 then
                panelFooter.Text = ShopBM.unlinkedText(ps)
                return
            end
            pcall(function() MarketplaceService:PromptGamePassPurchase(player, pid) end)
        end)
    end
    for _, pr in ipairs(ShopBM.PRODUCTS) do
        local r = row(nil, 48)
        addStroke(r, pr.kind == "revive" and Color3.fromRGB(120, 235, 255) or Color3.fromRGB(255, 176, 72), 1.2, 0.5)
        makeLabel(r, pr.name, { size = 16, font = Enum.Font.GothamBold, sz = UDim2.new(0.4, 0, 0, 22), pos = UDim2.fromOffset(12, 3), color = pr.kind == "revive" and Color3.fromRGB(120, 235, 255) or Color3.fromRGB(255, 226, 170), zindex = 14 })
        makeLabel(r, pr.desc, { size = 12, color = Color3.fromRGB(160, 195, 220), sz = UDim2.new(0.56, 0, 0, 30), pos = UDim2.fromOffset(12, 24), zindex = 14, wrap = true })
        makeLabel(r, string.format("%d R$", pr.priceRobux or 0), { size = 15, color = GOLD, sz = UDim2.fromOffset(90, 30), pos = UDim2.new(1, -232, 0, 9), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
        local prodId = tonumber(pr.productId) or 0
        local buy = makeButton(r, prodId > 0 and "구매" or "출시 전", { sz = UDim2.fromOffset(118, 32), pos = UDim2.new(1, -128, 0, 8), color = Color3.fromRGB(30, 96, 110), zindex = 14 })
        buy.Activated:Connect(function()
            if prodId <= 0 then
                panelFooter.Text = ShopBM.unlinkedText(pr)
                return
            end
            pcall(function() MarketplaceService:PromptProductPurchase(player, prodId) end)
        end)
    end
    panelFooter.Text = "게임패스 5종(영구): VIP · 코인 2배 · XP 2배 · 장비 프리셋 4칸 · 스타터 팩(1회) / 개발자 상품 6종: 9 R$ 즉시 부활(PvE 전용 — AI 대전 · 솔로/다인 서바이벌 · 스토리에서만, 배틀·공터·사격장 차단) · 코인 1,000/3,500/10,000 · 파편 15/50 — ID 는 출시 전 0으로 연결 대기 중"
end

-- 패널 렌더 ───────────────────────────────────────────────────────────────────
renderPanel = function()
    if not currentPanel then return end
    clearChildren(panelBody)
    clearChildren(panelTabs)
    refreshHeader()
    local titles = { shop = "상점 · 메뉴", wardrobe = "옷장", training = "총 훈련 · 강화 · 한계돌파", missions = "출석 · 일일 / 주간 미션 · 배지", story = "스토리 — 4부작 125스테이지", modes = "게임 선택", settings = "설정", community = "커뮤니티 & 명예의 전당" }
    if previewCard then previewCard.Visible = (currentPanel == "shop" and shopTab == "weapons") or currentPanel == "training" end
    panelTitle.Text = titles[currentPanel] or ""
    panelFooter.Text = ""
    if currentPanel == "shop" then
        setTabs({
            { id = "weapons", label = "총 26종", width = 104 },
            { id = "outfits", label = "의상 73벌", width = 108 },
            { id = "training", label = "🔧 훈련", width = 96 },
            { id = "missions", label = "📋 미션 · 배지", width = 128 },
            { id = "robux", label = "💎 Robux", width = 104 },
        }, shopTab, function(id) shopTab = id; renderPanel() end)
        if shopTab == "weapons" then
            renderShopWeapons()
        elseif shopTab == "robux" then
            renderRobux()
        elseif shopTab == "training" then
            renderTraining()
        elseif shopTab == "missions" then
            setTabs({
                { id = "attendance", label = "7일 출석", width = 112 },
                { id = "daily", label = "일일 미션 3", width = 122 },
                { id = "weekly", label = "주간 미션 2", width = 122 },
                { id = "badges", label = "업적 배지 8", width = 122 },
            }, missionsTab, function(id) missionsTab = id; renderPanel() end)
            renderMissions()
        else
            sortBar("outfit")
            local n = renderOutfits(nil)
            panelFooter.Text = string.format("의상 %d벌 (모자 24 · 상의 25 · 바지 24 — 어드민 갑옷 3 · 스토리 대마왕 세트 3 포함) · 슬롯별 장착은 옷장 탭에서 · 가격·설명은 원본 OUTFITS 그대로", n)
        end
    elseif currentPanel == "wardrobe" then
        setTabs({
            { id = "hat", label = "모자 (24)", width = 120 },
            { id = "top", label = "상의 (25)", width = 120 },
            { id = "bottom", label = "바지 (24)", width = 120 },
        }, wardrobeSlot, function(id) wardrobeSlot = id; renderPanel() end)
        sortBar("outfit")
        local n = renderOutfits(wardrobeSlot)
        local eq = profile and profile.equipped or {}
        panelFooter.Text = string.format("장착 중 — 모자: %s · 상의: %s · 바지: %s%s · %d벌 표시 · 어드민 흉갑(adm_chest)을 입은 어드민은 최대 HP +120",
            eq.hat and eq.hat ~= "" and (Outfits.get(eq.hat) and Outfits.get(eq.hat).name or eq.hat) or "없음",
            eq.top and eq.top ~= "" and (Outfits.get(eq.top) and Outfits.get(eq.top).name or eq.top) or "없음",
            eq.bottom and eq.bottom ~= "" and (Outfits.get(eq.bottom) and Outfits.get(eq.bottom).name or eq.bottom) or "없음",
            (profile and profile.armorHpBonus and profile.armorHpBonus > 0) and ("  (현재 최대 HP +" .. tostring(profile.armorHpBonus) .. ")") or "", n)
    elseif currentPanel == "training" then
        renderTraining()
    elseif currentPanel == "missions" then
        setTabs({
            { id = "attendance", label = "7일 출석", width = 115 },
            { id = "daily", label = "일일 미션 3", width = 125 },
            { id = "weekly", label = "주간 미션 2", width = 125 },
            { id = "badges", label = "업적 배지 8", width = 125 },
        }, missionsTab, function(id) missionsTab = id; renderPanel() end)
        renderMissions()
    elseif currentPanel == "story" then
        renderStory()
    elseif currentPanel == "modes" then
        renderGameSelect()
    elseif currentPanel == "settings" then
        renderSettings()
    elseif currentPanel == "community" then
        renderCommunity()
    end
end

-- ── 커뮤니티 & 명예의 전당 패널 (별도 방의 SurfaceGui 보드와 같은 데이터 · Remotes.CommunityData) ──
renderCommunity = function()
    local isAdmin = GameConfig.isAdmin(player)
    setTabs({
        { id = "announcements", label = "📢 공지 · 패치노트", width = 150 },
        { id = "posts", label = "💬 자유 · 피드백", width = 130 },
        { id = "leaderboards", label = "🏆 명예의 전당", width = 128 },
    }, communityTab, function(id) communityTab = id; renderPanel() end)
    local refreshBtn = makeButton(panelBody, "🔄 새로고침", { sz = UDim2.fromOffset(120, 30), color = Color3.fromRGB(24, 86, 110), size = 13 })
    refreshBtn.Activated:Connect(function()
        remotes[Remotes.Community]:FireServer({ action = "refresh" })
    end)

    if communityTab == "leaderboards" then
        local keys = { "Level", "TotalKills", "BattleWins", "BestWave", "StoryClears", "Coins" }
        local rankCol = { Color3.fromRGB(255, 207, 92), Color3.fromRGB(206, 216, 228), Color3.fromRGB(214, 144, 92) }
        for _, key in ipairs(keys) do
            local meta = (communityData.lbMeta and communityData.lbMeta[key]) or { title = key, en = key, unit = "" }
            local rows = (communityData.leaderboards and communityData.leaderboards[key]) or {}
            makeLabel(panelBody, string.format("🏆 %s  ·  %s  —  TOP 10%s", tostring(meta.title), tostring(meta.en), (communityData.fallback and "  (현재 서버 기준 폴백)" or "")), {
                size = 15, font = Enum.Font.GothamBold, color = GOLD, sz = UDim2.new(1, 0, 0, 24), wrap = true,
            })
            for r = 1, 10 do
                local e = rows[r]
                local rr = row(nil, 34)
                if not e then
                    rr.BackgroundTransparency = 0.55
                elseif r <= 3 then
                    addStroke(rr, rankCol[r], 1.4, 0.25)
                end
                makeLabel(rr, string.format("#%d", r), { size = 14, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(40, 24), pos = UDim2.fromOffset(10, 5), color = rankCol[r] or Color3.fromRGB(170, 190, 210), zindex = 14 })
                makeLabel(rr, e and tostring(e.name) or "—", { size = 14, sz = UDim2.new(0.6, 0, 0, 24), pos = UDim2.fromOffset(52, 5), color = e and Color3.fromRGB(232, 242, 252) or Color3.fromRGB(110, 122, 136), zindex = 14 })
                makeLabel(rr, e and (tostring(e.value) .. (meta.unit ~= "" and (" " .. meta.unit) or "")) or "", { size = 14, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(160, 24), pos = UDim2.new(1, -170, 0, 5), xAlign = Enum.TextXAlignment.Right, color = rankCol[r] or ACCENT, zindex = 14 })
            end
        end
        panelFooter.Text = "항목별 글로벌 리더보드 6종 — 레벨 · 총 킬/전투 · 배틀 승리 · 서바이벌 최고 웨이브 · 스토리 클리어 · 보유 코인 (OrderedDataStore · 90초마다 갱신 · API Services 꺼짐 시 현재 서버 플레이어 기준 폴백)"
        return
    end

    if communityTab == "announcements" then
        if isAdmin then
            local input = Instance.new("TextBox")
            input.Name = "AnnounceInput"
            input.PlaceholderText = "공지 · 패치노트 작성 (어드민 si9maz 전용 · 최대 240자)"
            input.Text = ""
            input.ClearTextOnFocus = false
            input.Font = Enum.Font.Gotham
            input.TextSize = 14
            input.TextColor3 = Color3.fromRGB(240, 246, 252)
            input.PlaceholderColor3 = Color3.fromRGB(130, 150, 170)
            input.BackgroundColor3 = Color3.fromRGB(16, 28, 44)
            input.BorderSizePixel = 0
            input.Size = UDim2.new(1, -150, 0, 40)
            input.ZIndex = 14
            input.Parent = panelBody
            corner(input, 8)
            local sendBtn = makeButton(panelBody, "공지 등록", { sz = UDim2.fromOffset(120, 40), color = Color3.fromRGB(120, 84, 16), size = 14 })
            sendBtn.Activated:Connect(function()
                local text = tostring(input.Text or "")
                if #text > 240 then text = string.sub(text, 1, 240) end
                remotes[Remotes.Community]:FireServer({ action = "announce", text = text })
                input.Text = ""
            end)
        else
            makeLabel(panelBody, "📢 공지 · 패치노트는 어드민 si9maz (UserId 406246487) 만 작성·수정할 수 있습니다 — 일반 유저는 열람만", {
                size = 13, color = Color3.fromRGB(150, 180, 205), sz = UDim2.new(1, 0, 0, 20), wrap = true,
            })
        end
        local anns = communityData.announcements or {}
        if #anns == 0 then
            makeLabel(panelBody, "아직 공지가 없습니다", { size = 15, color = Color3.fromRGB(150, 170, 190), sz = UDim2.new(1, 0, 0, 24) })
        end
        for i = #anns, math.max(1, #anns - 11), -1 do
            local a = anns[i]
            local rr = row(nil, 62)
            addStroke(rr, Color3.fromRGB(255, 207, 92), 1.2, 0.45)
            makeLabel(rr, "📢 " .. tostring(a.by or "운영자"), { size = 13, font = Enum.Font.GothamBold, sz = UDim2.new(0.7, 0, 0, 20), pos = UDim2.fromOffset(12, 4), color = GOLD, zindex = 14 })
            makeLabel(rr, tostring(a.text or ""), { size = 13, sz = UDim2.new(1, -24, 0, 34), pos = UDim2.fromOffset(12, 24), wrap = true, color = Color3.fromRGB(228, 238, 248), zindex = 14 })
            if isAdmin then
                local del = makeButton(rr, "삭제", { sz = UDim2.fromOffset(54, 26), pos = UDim2.new(1, -62, 0, 4), color = Color3.fromRGB(110, 30, 42), size = 12, zindex = 15 })
                del.Activated:Connect(function()
                    remotes[Remotes.Community]:FireServer({ action = "delete_announce", id = a.id })
                end)
            end
        end
        panelFooter.Text = "공지는 방 북쪽 벽면 SurfaceGui 보드에도 최신 5개가 표시됩니다 · 모든 텍스트는 TextService:FilterStringAsync 필터를 거칩니다"
        return
    end

    -- 자유 / 피드백 게시판 (모든 유저 · 120자 · 30초 쿨타임 · Roblox 안전 필터)
    local input = Instance.new("TextBox")
    input.Name = "PostInput"
    input.PlaceholderText = "피드백 · 아이디어 · 버그 제보 (최대 120자 · 30초에 1번)"
    input.Text = ""
    input.ClearTextOnFocus = false
    input.Font = Enum.Font.Gotham
    input.TextSize = 14
    input.TextColor3 = Color3.fromRGB(240, 246, 252)
    input.PlaceholderColor3 = Color3.fromRGB(130, 150, 170)
    input.BackgroundColor3 = Color3.fromRGB(16, 28, 44)
    input.BorderSizePixel = 0
    input.Size = UDim2.new(1, -150, 0, 40)
    input.ZIndex = 14
    input.Parent = panelBody
    corner(input, 8)
    local sendBtn = makeButton(panelBody, "등록", { sz = UDim2.fromOffset(120, 40), color = Color3.fromRGB(24, 110, 80), size = 15 })
    sendBtn.Activated:Connect(function()
        local text = tostring(input.Text or "")
        if #text == 0 then
            panelFooter.Text = "⚠ 내용을 입력하세요"
            return
        end
        if #text > 120 then text = string.sub(text, 1, 120) end
        remotes[Remotes.Community]:FireServer({ action = "post", text = text })
        input.Text = ""
    end)
    local posts = communityData.posts or {}
    if #posts == 0 then
        makeLabel(panelBody, "아직 글이 없습니다 — 첫 피드백을 남겨 보세요!", { size = 15, color = Color3.fromRGB(150, 170, 190), sz = UDim2.new(1, 0, 0, 24) })
    end
    for i = #posts, math.max(1, #posts - 15), -1 do
        local post = posts[i]
        local rr = row(nil, 50)
        local mine = post.userId == player.UserId
        addStroke(rr, mine and Color3.fromRGB(120, 235, 255) or Color3.fromRGB(90, 110, 140), 1.2, mine and 0.3 or 0.6)
        makeLabel(rr, "💬 " .. tostring(post.by or "익명") .. (mine and "  (나)" or ""), { size = 13, font = Enum.Font.GothamBold, sz = UDim2.new(0.6, 0, 0, 20), pos = UDim2.fromOffset(12, 4), color = mine and Color3.fromRGB(120, 235, 255) or GOLD, zindex = 14 })
        makeLabel(rr, tostring(post.text or ""), { size = 13, sz = UDim2.new(1, -90, 0, 22), pos = UDim2.fromOffset(12, 24), color = Color3.fromRGB(228, 238, 248), zindex = 14 })
        if mine or isAdmin then
            local del = makeButton(rr, "삭제", { sz = UDim2.fromOffset(54, 26), pos = UDim2.new(1, -62, 0, 12), color = Color3.fromRGB(110, 30, 42), size = 12, zindex = 15 })
            del.Activated:Connect(function()
                remotes[Remotes.Community]:FireServer({ action = "delete_post", id = post.id })
            end)
        end
    end
    panelFooter.Text = "자유 · 피드백 게시판 — 모든 글이 Roblox TextService:FilterStringAsync 안전 필터를 통과한 뒤 저장·표시됩니다 · 120자 제한 · 도배 방지 30초 쿨타임 · 방 남쪽 벽면 보드에도 최신 6개가 표시됩니다"
end

-- PLAY / menu buttons would draw on top of an open panel, so hide them while one is open
local GS_HINT = gsSub.Text
local function refreshLobbyButtons()
    local inMode = modeState ~= nil and modeState.active == true
    menuBar.Visible = not inMode and not panel.Visible and not gameSelect.Visible
    if playBtn then playBtn.Visible = not inMode and not panel.Visible and not gameSelect.Visible end
end
panel:GetPropertyChangedSignal("Visible"):Connect(refreshLobbyButtons)
gameSelect:GetPropertyChangedSignal("Visible"):Connect(function()
    refreshLobbyButtons()
    if not gameSelect.Visible then gsSub.Text = GS_HINT end
    -- 전체 화면 메뉴 뒤로 전투 HUD 글자가 비쳐 겹치지 않게 한다
    local hud = playerGui:FindFirstChild("SpaceFPS_HUD")
    if hud then hud.Enabled = not gameSelect.Visible end
end)

-- ── 메뉴 버튼 생성 ─────────────────────────────────────────────────────────────
local function buildMenu()
    clearChildren(menuBar)
    local inMode = modeState ~= nil and modeState.active == true
    -- 전투 중에는 상단 로비 버튼 자동 숨김 · 대기실에서는 작은 아이콘 3개(상점 · 옷장 · 설정)만
    refreshLobbyButtons()

    if inMode then return end
    for i, m in ipairs(MENU) do
        local b = makeButton(menuBar, m.label, { sz = touchMode and UDim2.fromOffset(100, 52) or UDim2.fromOffset(72, 40), color = m.color, size = touchMode and 22 or 13, order = i, radius = 10 })
        b.Activated:Connect(function()
            openPanel(m.id)
        end)
    end
end
buildMenu()

-- 모드 안에서 쓰는 인게임 업그레이드 버튼 (◆ 에너지 — 50 + ⌊레벨/25⌋×25)
local upgradeBar = Instance.new("Frame")
upgradeBar.Name = "UpgradeBar"
upgradeBar.BackgroundTransparency = 1
upgradeBar.AnchorPoint = Vector2.new(0.5, 1)
upgradeBar.Position = UDim2.new(0.5, 0, 1, -112) -- 왼쪽 아래 정보 판 위쪽
upgradeBar.Size = UDim2.fromOffset(340, 44)
upgradeBar.Visible = false
upgradeBar.ZIndex = 8
upgradeBar.Parent = root
local ubLayout = Instance.new("UIListLayout")
ubLayout.FillDirection = Enum.FillDirection.Horizontal
ubLayout.Padding = UDim.new(0, 8)
ubLayout.Parent = upgradeBar
local gunBtn = makeButton(upgradeBar, "총 강화", { sz = UDim2.fromOffset(162, 40), color = Color3.fromRGB(22, 90, 120), size = 15, zindex = 9 })
local hpBtn = makeButton(upgradeBar, "체력 강화", { sz = UDim2.fromOffset(162, 40), color = Color3.fromRGB(24, 96, 60), size = 15, zindex = 9 })
gunBtn.Activated:Connect(function()
    remotes[Remotes.BuyUpgrade]:FireServer("gun")
end)
hpBtn.Activated:Connect(function()
    remotes[Remotes.BuyUpgrade]:FireServer("hp")
end)

local function refreshUpgradeBar()
    local active = modeState and modeState.active
    local base = modeState and modeState.base or ""
    local canUse = active and (base == "battle" or base == "survival" or base == "story" or base == "practice")
    upgradeBar.Visible = canUse == true
    if canUse then
        local cost = Modes.upgradeCost(profile and profile.level or 1)
        gunBtn.Text = string.format((touchMode and "" or "[3] ") .. "총 강화 ◆%d (피해 +18%%)", cost)
        hpBtn.Text = string.format((touchMode and "" or "[4] ") .. "체력 강화 ◆%d (최대HP +30)", cost)
        local g = modeState.gold or 0
        gunBtn.BackgroundColor3 = g >= cost and Color3.fromRGB(22, 90, 120) or Color3.fromRGB(40, 44, 54)
        hpBtn.BackgroundColor3 = g >= cost and Color3.fromRGB(24, 96, 60) or Color3.fromRGB(40, 44, 54)
    end
end

-- ── RemoteEvent 수신 ──────────────────────────────────────────────────────────
remotes[Remotes.ProfileSync].OnClientEvent:Connect(function(snap)
    if type(snap) ~= "table" then return end
    profile = snap
    if currentPanel == "shop" or currentPanel == "wardrobe" or currentPanel == "training" or currentPanel == "missions" or currentPanel == "story" or currentPanel == "modes" or currentPanel == "settings" then
        refreshHeader()
        -- 구매·수령 직후 목록을 다시 그린다 (진행 중 입력이 아니므로 안전)
        local ok = pcall(renderPanel)
        if not ok then end
    else
        refreshHeader()
    end
    refreshUpgradeBar()
    maybeShowTutorial() -- 첫 접속자(tutorialDone ~= true)는 입장하자마자 튜토리얼 자동 표시
end)

remotes[Remotes.ModeState].OnClientEvent:Connect(function(st)
    if type(st) ~= "table" then return end
    modeState = st.active == false and nil or st
    buildMenu()
    refreshUpgradeBar()
    if modeState and modeState.active and tutorialCard.Visible then
        closeTutorial() -- 게임을 시작하면 튜토리얼 카드는 닫는다 (다음 접속에 tutorialDone 이면 안 뜸)
    end
end)

remotes[Remotes.UiEvent].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" or type(ev.panel) ~= "string" then return end
    if ev.panel == "community" and type(ev.tab) == "string" then
        -- ProximityPrompt 로 연 경우: 해당 탭(공지/자유/명예의 전당)으로 바로 열기
        communityTab = ev.tab
        if currentPanel == "community" then
            panel.Visible = true
            renderPanel()
        else
            openPanel("community")
        end
        return
    end
    if currentPanel == ev.panel then return end -- openPanel 은 같은 패널이면 닫는다
    openPanel(ev.panel)
end)

-- 무기 상점 진열장(E) → 내 화면에서만 상점 열기 (LobbyDecor 가 속성을 채운다)
player:GetAttributeChangedSignal("SFLocalPanel"):Connect(function()
    local id = player:GetAttribute("SFLocalPanel")
    if type(id) ~= "string" or id == "" then return end
    player:SetAttribute("SFLocalPanel", "")
    if currentPanel ~= id then openPanel(id) end
end)

remotes[Remotes.ActionResult].OnClientEvent:Connect(function(res)
    if type(res) ~= "table" then return end
    if res.ok == false then
        local reasonText = {
            coins = "코인이 부족합니다", frags = "강화 파편이 부족합니다", already = "이미 보유하고 있습니다",
            not_owned = "먼저 구매하세요", wait = "아직 출석 시간이 되지 않았습니다", not_done = "미션을 아직 완료하지 않았습니다",
            gold = "◆ 에너지가 부족합니다 (처치·웨이브 보상으로 획득)", not_in_run = "웨이브 모드나 빈 공터에서만 업그레이드할 수 있습니다",
            admin_only = "어드민 전용입니다", story_locked = "스토리 4 클리어 전용입니다", story_only = "스토리 보상 전용입니다",
            max = "이미 최대 레벨입니다", bad_slot = "잘못된 슬롯입니다",
            pass = "FAST_LOADOUT 게임패스(장비 프리셋 4칸)가 필요합니다", empty = "empty", bad_action = "잘못된 요청입니다",
            loadout = "장비 프리셋", unknown_product = "알 수 없는 상품입니다", not_linked = "출시 전 준비 중 (상품 ID 미연결)", dead = "쓰러진 상태입니다",
        }
        panelFooter.Text = "⚠ " .. (reasonText[res.reason] or tostring(res.reason))
    else
        panelFooter.Text = "✓ 완료되었습니다"
    end
end)

remotes[Remotes.Toast].OnClientEvent:Connect(function() end)

-- ESC / M 키로 패널 닫기 (키보드)
UserInputService.InputBegan:Connect(function(inp, processed)
    if processed then return end
    if inp.KeyCode == Enum.KeyCode.M then
        openPanel("modes")
    elseif inp.KeyCode == Enum.KeyCode.Three and upgradeBar.Visible then -- 1인칭에서는 마우스로 누를 수 없어 숫자 키로 산다
        remotes[Remotes.BuyUpgrade]:FireServer("gun")
    elseif inp.KeyCode == Enum.KeyCode.Four and upgradeBar.Visible then
        remotes[Remotes.BuyUpgrade]:FireServer("hp")
    elseif inp.KeyCode == Enum.KeyCode.Escape and currentPanel then
        closePanels()
    end
end)

-- ── v7.52 퀄리티 업그레이드 원격 수신: Robux 패스 동기화 · 실시간 모드별 인원 · 매칭 큐 · 3D 미리보기 회전 ──
remotes[Remotes.PassSync].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    passesInfo = {
        passes = type(info.passes) == "table" and info.passes or {},
        coinMult = tonumber(info.coinMult) or 1,
        xpMult = tonumber(info.xpMult) or 1,
        loadoutSlots = tonumber(info.loadoutSlots) or 1,
        starterClaimed = info.starterClaimed == true,
        reviveCredits = tonumber(info.reviveCredits) or 0,
        reviveProductId = tonumber(info.reviveProductId) or 0,
        revivePrice = tonumber(info.revivePrice) or 9,
    }
    if currentPanel == "settings" or currentPanel == "shop" then
        local ok = pcall(renderPanel)
        if not ok then end
    end
end)

remotes[Remotes.ModeCounts].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    modeCounts = { counts = type(info.counts) == "table" and info.counts or {}, queue = type(info.queue) == "table" and info.queue or {} }
    refreshCardCounts() -- 카드 하단 "플레이 중 N명 · 대기열 N명" 실시간 반영
end)

remotes[Remotes.ModeEvent].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" or ev.kind ~= "queue" then return end
    if ev.active == true then
        queueState = { mode = ev.mode, count = tonumber(ev.count) or 1, need = tonumber(ev.need) or 2, timeLeft = tonumber(ev.timeLeft) or 0 }
        if queueStartedAt == nil then
            -- 서버가 알려 준 경과 시간(elapsed)을 기준으로 스톱워치를 맞춘다
            queueStartedAt = os.clock() - (tonumber(ev.elapsed) or 0)
        end
        queueBanner.Visible = true
    else
        -- 매칭 성사(출발) 또는 취소 → 스톱워치 리셋 · 배너 숨김
        queueState = nil
        queueStartedAt = nil
        queueBanner.Visible = false
        if ev.started == true then
            panelFooter.Text = ev.botFill and "매칭 성사! AI 보충으로 출발합니다" or "매칭 성사! 출발합니다"
            closePanels()
        end
    end
end)

remotes[Remotes.Loadout].OnClientEvent:Connect(function() end) -- 결과는 ActionResult 로 공통 처리

-- 커뮤니티 & 명예의 전당 스냅샷 (CommunityService → 전체 브로드캐스트 · 90초마다 갱신)
remotes[Remotes.CommunityData].OnClientEvent:Connect(function(snap)
    if type(snap) ~= "table" then return end
    communityData = {
        announcements = type(snap.announcements) == "table" and snap.announcements or {},
        posts = type(snap.posts) == "table" and snap.posts or {},
        leaderboards = type(snap.leaderboards) == "table" and snap.leaderboards or {},
        lbMeta = type(snap.lbMeta) == "table" and snap.lbMeta or {},
        fallback = snap.fallback == true,
    }
    if currentPanel == "community" and panel.Visible then
        local ok = pcall(renderPanel)
        if not ok then end
    end
end)

-- 매칭 경과 스톱워치 (MM:SS — 예: 00:00, 00:01, 00:12, 01:05) · 프레임마다 갱신 (멈추지 않음)
local function fmtStopwatch(sec)
    sec = math.max(0, math.floor(sec))
    return string.format("%02d:%02d", math.floor(sec / 60), sec % 60)
end

local uiRenderAcc = 0
RunService.RenderStepped:Connect(function(dt)
    -- 3D 총 미리보기 회전 (ViewportFrame 안에서 모델을 천천히 돌린다)
    if previewCard.Visible and previewModel then
        previewYaw += dt * 1.4
        previewModel:PivotTo(CFrame.Angles(0, previewYaw, 0))
    end
    -- 매칭 큐 스톱워치 · 실시간 경과 시간 표시
    if queueBanner.Visible and queueState then
        local elapsed = os.clock() - (queueStartedAt or os.clock())
        local sw = fmtStopwatch(elapsed)
        queueStopwatch.Text = sw
        local need = queueState.need or 2
        local cnt = queueState.count or 1
        local extra = cnt < need and string.format("  (2명 모이면 즉시 출발 · %d초 뒤 AI 보충)", math.max(0, math.ceil(6 - elapsed))) or ""
        queueCountLabel.Text = string.format("매칭 중…  %s  ·  대기열 %d명%s", sw, cnt, extra)
    end
    -- 카드 3D 씬 살아 있는 느낌: 게임 선택이 열려 있으면 '씬이 만들어진 카드'만 뷰포트 카메라를 아주 약간 흔든다
    uiRenderAcc += dt
    if gameSelect.Visible and uiRenderAcc > 0.05 then
        uiRenderAcc = 0
        local t = os.clock()
        for modeId, vp in pairs(cardViewports) do
            if cardSceneBuilt[modeId] and vp.Parent ~= nil and vp.CurrentCamera then
                local bob = math.sin(t * 1.4 + (#tostring(modeId) % 7)) * 0.14
                vp.CurrentCamera.CFrame = CFrame.lookAt(Vector3.new(0.5 + bob, 3.6, 9.2), Vector3.new(0.5, 2.4, -0.6))
            end
        end
    end
end)

-- 프로필 요청용: 시작할 때 한 번 동기화를 위해 속성 대기 (DataService 가 접속 시 보내 준다)
print("[UIController] 준비 완료 — 로그인 UI 없음 · 메뉴 " .. tostring(#MENU) .. "개")
