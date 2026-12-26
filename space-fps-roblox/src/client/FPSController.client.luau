--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FPSController (LocalScript, StarterPlayer.StarterPlayerScripts.Client)
--
--  1인칭 카메라 · 간단한 뷰모델(총 모양 + 반동 + 무기별 재장전 모션 28종) · HUD
--    · PC     : 마우스 좌클릭 사격(자동 무기는 누르고 있으면 연사) · 우클릭 조준(줌 무기 확대)
--               R 재장전 · 1(이전)/2(다음)/Q(마지막 무기와 교체)/마우스 휠(순환) 무기 교체 · B 무기 목록
--    · 터치   : 화면 오른쪽 버튼(발사 · 재장전 · 점프 · ◀ ▶) + 위 '무기' 버튼. 이동·시선은 로블록스 기본 터치 조작
--    · HUD    : 조준선 · 히트마커 · 탄약/재장전 막대 · 체력 · 현재 구역 · 킬/데스 · 처치 피드 · ADMIN 배지
--
--  ※ 서버(CombatService)가 진짜 탄약·체력·재장전 시간·피해를 결정한다. 이 스크립트는 Player 속성
--    (WeaponId·Ammo·MagSize·Reloading·ReloadStart·ReloadEnd·Hp·MaxHp·Zone·IsAdmin·Kills·Deaths)을 읽어 보여 준다.
--  ※ 로그인/회원가입 UI 는 없다 — 로블록스 계정(player.UserId)으로 바로 들어온다.
-- ============================================================================

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Modes = require(Shared:WaitForChild("Modes"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local remotes = Remotes.client()

local S = GameConfig.STUD_PER_METER
local ATTRS = GameConfig.ATTRS
local TAGS = GameConfig.TAGS
local ZONES = GameConfig.ZONES

-- ── 로블록스 기본 UI 정리 (체력바·백팩 숨김 — 우리 HUD 를 쓴다) ───────────────
pcall(function()
    StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Health, false)
    StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
end)

-- 서버가 속성을 채울 때까지 잠깐 기다린다
local waitStarted = os.clock()
while player:GetAttribute(ATTRS.WeaponId) == nil and os.clock() - waitStarted < 10 do
    task.wait(0.1)
end

local touchMode = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
local isAdmin = player:GetAttribute(ATTRS.IsAdmin) == true
local profile = nil          -- ProfileSync 사본 (코인·레벨·보유 무기·장착 의상)
local modeState = nil        -- ModeState (현재 모드 HUD)

-- ── 상태 ────────────────────────────────────────────────────────────────────
local input = { fire = false }
local aiming = false
local currentWeaponId: string? = nil
local lastWeaponId: string? = nil
local localCharacter = nil
local localHumanoid = nil
local localParts = {}

-- ────────────────────────────────────────────────────────────────────────────
--  HUD (ScreenGui)
-- ────────────────────────────────────────────────────────────────────────────
local screenGui = Instance.new("ScreenGui")
screenGui.Name = "SpaceFPS_HUD"
screenGui.ResetOnSpawn = false
screenGui.IgnoreGuiInset = true
screenGui.DisplayOrder = 10
screenGui.Parent = playerGui

local function makeLabel(parent, name, text, props)
    props = props or {}
    local l = Instance.new("TextLabel")
    l.Name = name
    l.BackgroundTransparency = 1
    l.Font = props.font or Enum.Font.GothamBold
    l.TextColor3 = props.color or Color3.fromRGB(235, 242, 248)
    l.TextStrokeColor3 = Color3.fromRGB(0, 0, 0)
    l.TextStrokeTransparency = props.stroke ~= nil and props.stroke or 0.55
    l.TextSize = props.size or 16
    l.Text = text
    l.TextXAlignment = props.xAlign or Enum.TextXAlignment.Left
    l.TextYAlignment = props.yAlign or Enum.TextYAlignment.Top
    l.Size = props.sz or UDim2.fromOffset(200, 24)
    l.Position = props.pos or UDim2.fromOffset(0, 0)
    l.AnchorPoint = props.anchor or Vector2.new(0, 0)
    l.RichText = props.rich == true
    l.ZIndex = props.zindex or 2
    l.Parent = parent
    return l
end

local function makeButton(parent, name, text, props)
    props = props or {}
    local b = Instance.new("TextButton")
    b.Name = name
    b.Text = text
    b.AutoButtonColor = true
    b.BackgroundColor3 = props.color or Color3.fromRGB(14, 24, 36)
    b.BackgroundTransparency = props.bgTr or 0.15
    b.Font = props.font or Enum.Font.GothamBold
    b.TextColor3 = props.textColor or Color3.fromRGB(230, 242, 250)
    b.TextSize = props.size or 16
    b.Size = props.sz or UDim2.fromOffset(96, 36)
    b.Position = props.pos or UDim2.fromOffset(0, 0)
    b.AnchorPoint = props.anchor or Vector2.new(0, 0)
    b.BorderSizePixel = 0
    b.ZIndex = props.zindex or 3
    b.Parent = parent
    local corner = Instance.new("UICorner")
    corner.CornerRadius = UDim.new(0, props.radius or 8)
    corner.Parent = b
    return b
end

-- 피격 빨간 화면 (HUD 아래)
local damageOverlay = Instance.new("Frame")
damageOverlay.Name = "DamageOverlay"
damageOverlay.Size = UDim2.fromScale(1, 1)
damageOverlay.BackgroundColor3 = Color3.fromRGB(255, 40, 60)
damageOverlay.BackgroundTransparency = 1
damageOverlay.BorderSizePixel = 0
damageOverlay.ZIndex = 1
damageOverlay.Parent = screenGui

-- 사망 화면
local deathOverlay = Instance.new("Frame")
deathOverlay.Name = "DeathOverlay"
deathOverlay.Size = UDim2.fromScale(1, 1)
deathOverlay.BackgroundColor3 = Color3.fromRGB(4, 8, 14)
deathOverlay.BackgroundTransparency = 0.45
deathOverlay.BorderSizePixel = 0
deathOverlay.Visible = false
deathOverlay.ZIndex = 2
deathOverlay.Parent = screenGui
makeLabel(deathOverlay, "DeathText", "쓰러졌습니다\n곧 이 구역에 리스폰됩니다", {
    size = 30, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
    sz = UDim2.fromScale(1, 1), color = Color3.fromRGB(255, 226, 226), zindex = 3,
})

-- 왼쪽 위: 현재 구역
local zoneLabel = makeLabel(screenGui, "ZoneLabel", "대기실 · 메인 홀", { size = 20, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(460, 28), pos = UDim2.fromOffset(18, 12) })
local zoneSub = makeLabel(screenGui, "ZoneSub", "", { size = 14, sz = UDim2.fromOffset(520, 40), pos = UDim2.fromOffset(18, 40), color = Color3.fromRGB(170, 205, 230) })
local adminBadge = Instance.new("Frame")
adminBadge.Name = "AdminBadge"
adminBadge.Size = UDim2.fromOffset(76, 24)
adminBadge.Position = UDim2.fromOffset(18, 84)
adminBadge.BackgroundColor3 = GameConfig.ADMIN.BADGE_COLOR
adminBadge.BackgroundTransparency = 0.05
adminBadge.BorderSizePixel = 0
adminBadge.Visible = false
adminBadge.ZIndex = 3
adminBadge.Parent = screenGui
local adminBadgeCorner = Instance.new("UICorner")
adminBadgeCorner.CornerRadius = UDim.new(0, 6)
adminBadgeCorner.Parent = adminBadge
makeLabel(adminBadge, "AdminText", "ADMIN", {
    size = 15, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
    sz = UDim2.fromScale(1, 1), color = Color3.fromRGB(30, 22, 0), stroke = 1, zindex = 4,
})

-- 위 가운데: 알림(toast)
local toastLabel = makeLabel(screenGui, "Toast", "", {
    size = 18, sz = UDim2.fromOffset(680, 30), pos = UDim2.new(0.5, 0, 0, 116), anchor = Vector2.new(0.5, 0),
    xAlign = Enum.TextXAlignment.Center, color = Color3.fromRGB(220, 238, 250), stroke = 0.4,
})
toastLabel.TextTransparency = 1

-- 조준선
local crosshair = Instance.new("Frame")
crosshair.Name = "Crosshair"
crosshair.Size = UDim2.fromOffset(72, 72)
crosshair.Position = UDim2.fromScale(0.5, 0.5)
crosshair.AnchorPoint = Vector2.new(0.5, 0.5)
crosshair.BackgroundTransparency = 1
crosshair.ZIndex = 4
crosshair.Parent = screenGui
local crossBars = {}
local function addCrossBar(dirX, dirY, w, h)
    local f = Instance.new("Frame")
    f.Name = "Bar"
    f.Size = UDim2.fromOffset(w, h)
    f.AnchorPoint = Vector2.new(0.5, 0.5)
    f.Position = UDim2.new(0.5, dirX * 7, 0.5, dirY * 7)
    f.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
    f.BackgroundTransparency = 0.15
    f.BorderSizePixel = 0
    f.ZIndex = 4
    f.Parent = crosshair
    crossBars[#crossBars + 1] = { frame = f, dir = Vector2.new(dirX, dirY) }
end
addCrossBar(0, -1, 2, 8)
addCrossBar(0, 1, 2, 8)
addCrossBar(-1, 0, 8, 2)
addCrossBar(1, 0, 8, 2)
local crossDot = Instance.new("Frame")
crossDot.Name = "Dot"
crossDot.Size = UDim2.fromOffset(2, 2)
crossDot.AnchorPoint = Vector2.new(0.5, 0.5)
crossDot.Position = UDim2.fromScale(0.5, 0.5)
crossDot.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
crossDot.BackgroundTransparency = 0.1
crossDot.BorderSizePixel = 0
crossDot.ZIndex = 4
crossDot.Parent = crosshair

-- 히트마커
local hitmarker = makeLabel(screenGui, "Hitmarker", "✕", {
    size = 34, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
    sz = UDim2.fromOffset(48, 48), pos = UDim2.fromScale(0.5, 0.5), anchor = Vector2.new(0.5, 0.5),
    color = Color3.fromRGB(255, 255, 255), stroke = 0.2, zindex = 5,
})
hitmarker.TextTransparency = 1
local hitmarkUntil = 0
local hitmarkColor = Color3.fromRGB(255, 255, 255)

-- 왼쪽 아래: 체력
local hpFrame = Instance.new("Frame")
hpFrame.Name = "HpFrame"
hpFrame.Size = UDim2.fromOffset(250, 48)
hpFrame.Position = UDim2.new(0, 18, 1, -66)
hpFrame.BackgroundTransparency = 1
hpFrame.ZIndex = 2
hpFrame.Parent = screenGui
local hpLabel = makeLabel(hpFrame, "HpText", "HP 120 / 120", { size = 19, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(250, 24) })
local hpBarBg = Instance.new("Frame")
hpBarBg.Name = "HpBarBg"
hpBarBg.Size = UDim2.fromOffset(240, 12)
hpBarBg.Position = UDim2.fromOffset(0, 28)
hpBarBg.BackgroundColor3 = Color3.fromRGB(10, 18, 28)
hpBarBg.BackgroundTransparency = 0.25
hpBarBg.BorderSizePixel = 0
hpBarBg.ZIndex = 2
hpBarBg.Parent = hpFrame
local hpBarBgCorner = Instance.new("UICorner")
hpBarBgCorner.CornerRadius = UDim.new(0, 6)
hpBarBgCorner.Parent = hpBarBg
local hpBarFill = Instance.new("Frame")
hpBarFill.Name = "HpBarFill"
hpBarFill.Size = UDim2.fromScale(1, 1)
hpBarFill.BackgroundColor3 = Color3.fromRGB(77, 255, 158)
hpBarFill.BorderSizePixel = 0
hpBarFill.ZIndex = 3
hpBarFill.Parent = hpBarBg
local hpBarFillCorner = Instance.new("UICorner")
hpBarFillCorner.CornerRadius = UDim.new(0, 6)
hpBarFillCorner.Parent = hpBarFill

-- 오른쪽 아래: 탄약 · 재장전
local ammoFrame = Instance.new("Frame")
ammoFrame.Name = "AmmoFrame"
ammoFrame.Size = UDim2.fromOffset(280, 112)
ammoFrame.Position = UDim2.new(1, -18, 1, -18)
ammoFrame.AnchorPoint = Vector2.new(1, 1)
ammoFrame.BackgroundTransparency = 1
ammoFrame.ZIndex = 2
ammoFrame.Parent = screenGui
local weaponNameLabel = makeLabel(ammoFrame, "WeaponName", "", { size = 18, sz = UDim2.fromOffset(280, 24), pos = UDim2.fromOffset(0, 0), xAlign = Enum.TextXAlignment.Right })
local ammoText = makeLabel(ammoFrame, "AmmoText", "30 / 30", { size = 36, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(280, 44), pos = UDim2.fromOffset(0, 22), xAlign = Enum.TextXAlignment.Right })
local reloadBarBg = Instance.new("Frame")
reloadBarBg.Name = "ReloadBarBg"
reloadBarBg.Size = UDim2.fromOffset(240, 8)
reloadBarBg.Position = UDim2.fromOffset(40, 74)
reloadBarBg.BackgroundColor3 = Color3.fromRGB(10, 18, 28)
reloadBarBg.BackgroundTransparency = 0.25
reloadBarBg.BorderSizePixel = 0
reloadBarBg.Visible = false
reloadBarBg.ZIndex = 2
reloadBarBg.Parent = ammoFrame
local reloadBarBgCorner = Instance.new("UICorner")
reloadBarBgCorner.CornerRadius = UDim.new(1, 0)
reloadBarBgCorner.Parent = reloadBarBg
local reloadBarFill = Instance.new("Frame")
reloadBarFill.Name = "Fill"
reloadBarFill.Size = UDim2.fromScale(0, 1)
reloadBarFill.BackgroundColor3 = Color3.fromRGB(255, 207, 92)
reloadBarFill.BorderSizePixel = 0
reloadBarFill.ZIndex = 3
reloadBarFill.Parent = reloadBarBg
local reloadBarFillCorner = Instance.new("UICorner")
reloadBarFillCorner.CornerRadius = UDim.new(1, 0)
reloadBarFillCorner.Parent = reloadBarFill
local reloadText = makeLabel(ammoFrame, "ReloadText", "", { size = 13, sz = UDim2.fromOffset(280, 18), pos = UDim2.fromOffset(0, 86), xAlign = Enum.TextXAlignment.Right, color = Color3.fromRGB(255, 224, 140) })

-- 오른쪽 위: 무기 목록 버튼 + 처치 피드
local weaponBtn = makeButton(screenGui, "WeaponBtn", touchMode and "무기" or "무기 [B]", {
    sz = UDim2.fromOffset(100, 36), pos = UDim2.new(1, -16, 0, 14), anchor = Vector2.new(1, 0),
    color = Color3.fromRGB(16, 30, 46), size = 15,
})

local feedFrame = Instance.new("Frame")
feedFrame.Name = "KillFeed"
feedFrame.Size = UDim2.fromOffset(320, 120)
feedFrame.Position = UDim2.new(1, -16, 0, 58)
feedFrame.AnchorPoint = Vector2.new(1, 0)
feedFrame.BackgroundTransparency = 1
feedFrame.ZIndex = 2
feedFrame.Parent = screenGui
local feedLayout = Instance.new("UIListLayout")
feedLayout.FillDirection = Enum.FillDirection.Vertical
feedLayout.HorizontalAlignment = Enum.HorizontalAlignment.Right
feedLayout.SortOrder = Enum.SortOrder.LayoutOrder
feedLayout.Padding = UDim.new(0, 2)
feedLayout.Parent = feedFrame

local feedCount = 0
local function addKillFeed(text: string, color: Color3)
    feedCount += 1
    local lbl = makeLabel(feedFrame, "Feed" .. feedCount, text, {
        size = 15, sz = UDim2.fromOffset(320, 20), xAlign = Enum.TextXAlignment.Right, color = color, stroke = 0.45,
    })
    local kids = {}
    for _, ch in ipairs(feedFrame:GetChildren()) do
        if ch:IsA("TextLabel") then kids[#kids + 1] = ch end
    end
    if #kids > 5 then
        table.sort(kids, function(a, b) return a.LayoutOrder < b.LayoutOrder end)
        kids[1]:Destroy()
    end
    task.delay(5.5, function()
        if lbl.Parent then lbl:Destroy() end
    end)
end

-- 무기 목록 서랍 (B / '무기' 버튼)
local drawer = Instance.new("Frame")
drawer.Name = "WeaponDrawer"
drawer.Size = UDim2.new(0, 316, 1, -150)
drawer.Position = UDim2.new(1, -16, 0, 58)
drawer.AnchorPoint = Vector2.new(1, 0)
drawer.BackgroundColor3 = Color3.fromRGB(6, 12, 20)
drawer.BackgroundTransparency = 0.08
drawer.BorderSizePixel = 0
drawer.Visible = false
drawer.ZIndex = 6
drawer.Parent = screenGui
local drawerCorner = Instance.new("UICorner")
drawerCorner.CornerRadius = UDim.new(0, 10)
drawerCorner.Parent = drawer
makeLabel(drawer, "DrawerTitle", "무기 목록 (원본 슬롯 순)", { size = 15, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(290, 24), pos = UDim2.fromOffset(12, 6), color = Color3.fromRGB(160, 220, 245), zindex = 7 })
local drawerScroll = Instance.new("ScrollingFrame")
drawerScroll.Name = "Scroll"
drawerScroll.Size = UDim2.new(1, -8, 1, -40)
drawerScroll.Position = UDim2.fromOffset(4, 34)
drawerScroll.BackgroundTransparency = 1
drawerScroll.BorderSizePixel = 0
drawerScroll.ScrollBarThickness = 6
drawerScroll.ScrollingDirection = Enum.ScrollingDirection.Y
drawerScroll.CanvasSize = UDim2.new(0, 0, 0, 0)
drawerScroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
drawerScroll.ZIndex = 7
drawerScroll.Parent = drawer
local drawerLayout = Instance.new("UIListLayout")
drawerLayout.Padding = UDim.new(0, 4)
drawerLayout.SortOrder = Enum.SortOrder.LayoutOrder
drawerLayout.Parent = drawerScroll
local drawerRows = {} -- [weaponId] = { button = TextButton, locked = bool }

-- 터치 버튼 (모바일)
local touchButtons = {}
if touchMode then
    local fireBtn = makeButton(screenGui, "TouchFire", "발사", {
        sz = UDim2.fromOffset(92, 92), pos = UDim2.new(1, -22, 1, -140), anchor = Vector2.new(1, 1),
        color = Color3.fromRGB(255, 60, 60), bgTr = 0.32, size = 21, radius = 46,
    })
    local jumpBtn = makeButton(screenGui, "TouchJump", "점프", {
        sz = UDim2.fromOffset(66, 66), pos = UDim2.new(1, -126, 1, -140), anchor = Vector2.new(1, 1),
        color = Color3.fromRGB(40, 80, 120), bgTr = 0.3, size = 16, radius = 33,
    })
    local reloadBtn = makeButton(screenGui, "TouchReload", "재장전", {
        sz = UDim2.fromOffset(66, 66), pos = UDim2.new(1, -22, 1, -244), anchor = Vector2.new(1, 1),
        color = Color3.fromRGB(120, 90, 30), bgTr = 0.3, size = 15, radius = 33,
    })
    local prevBtn = makeButton(screenGui, "TouchPrev", "◀ 이전", {
        sz = UDim2.fromOffset(68, 40), pos = UDim2.new(1, -126, 1, -220), anchor = Vector2.new(1, 1),
        color = Color3.fromRGB(30, 50, 70), bgTr = 0.25, size = 13,
    })
    local nextBtn = makeButton(screenGui, "TouchNext", "다음 ▶", {
        sz = UDim2.fromOffset(68, 40), pos = UDim2.new(1, -200, 1, -140), anchor = Vector2.new(1, 1),
        color = Color3.fromRGB(30, 50, 70), bgTr = 0.25, size = 13,
    })
    touchButtons = { fire = fireBtn, jump = jumpBtn, reload = reloadBtn, prev = prevBtn, next = nextBtn }
end

-- ────────────────────────────────────────────────────────────────────────────
--  뷰모델 (1인칭 총 모양) — 카메라에 붙는 파트 묶음
--  좌표: 총은 -Z(카메라 정면)를 본다. 크기는 studs.
-- ────────────────────────────────────────────────────────────────────────────
local VIEW_SHAPES = {
    rifle = {
        body = { size = { 0.26, 0.36, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.35, 0.14 }, pos = { 0, 0.06, -1.75 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.22, 0.3, 0.95 }, pos = { 0, -0.05, 1.5 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.44, 0.24 }, pos = { 0, -0.38, 0.55 }, role = "dark", rxDeg = 17 },
            { n = "Sight", size = { 0.1, 0.14, 0.55 }, pos = { 0, 0.25, -0.25 }, role = "dark" },
            { n = "Strip", size = { 0.1, 0.06, 1.5 }, pos = { 0, 0.15, -0.3 }, role = "accent" },
            { n = "Mag", size = { 0.17, 0.58, 0.32 }, pos = { 0, -0.44, -0.18 }, role = "glowDim", special = "mag", rxDeg = -7 },
            { n = "Bolt", size = { 0.3, 0.1, 0.18 }, pos = { 0.2, 0.12, 0.38 }, role = "dark", special = "bolt" },
            { n = "Muzzle", size = { 0.16, 0.16, 0.16 }, pos = { 0, 0.06, -2.45 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.5 }, pos = { 0, 0.06, -2.52 }, role = "glow", special = "fx" },
        },
    },
    smg = {
        body = { size = { 0.24, 0.32, 1.5 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.85, 0.12 }, pos = { 0, 0.05, -1.22 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.18, 0.24, 0.5 }, pos = { 0, -0.03, 0.95 }, role = "body" },
            { n = "Grip", size = { 0.16, 0.4, 0.22 }, pos = { 0, -0.34, 0.35 }, role = "dark", rxDeg = 15 },
            { n = "Sight", size = { 0.09, 0.12, 0.4 }, pos = { 0, 0.22, -0.1 }, role = "dark" },
            { n = "Strip", size = { 0.09, 0.05, 1.0 }, pos = { 0, 0.13, -0.2 }, role = "accent" },
            { n = "Mag", size = { 0.15, 0.62, 0.26 }, pos = { 0, -0.45, 0.05 }, role = "glowDim", special = "mag" },
            { n = "Bolt", size = { 0.26, 0.09, 0.16 }, pos = { 0.17, 0.1, 0.3 }, role = "dark", special = "bolt" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.05, -1.72 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.05, -1.78 }, role = "glow", special = "fx" },
        },
    },
    shotgun = {
        body = { size = { 0.26, 0.34, 2.0 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.55, 0.16 }, pos = { 0, 0.07, -1.85 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.22, 0.28, 0.95 }, pos = { 0, -0.05, 1.4 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.4, 0.24 }, pos = { 0, -0.36, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.1, 0.05, 1.4 }, pos = { 0, 0.15, -0.2 }, role = "accent" },
            { n = "Pump", size = { 0.22, 0.22, 0.62 }, pos = { 0, -0.14, -1.25 }, role = "glowDim", special = "mag" },
            { n = "Muzzle", size = { 0.2, 0.2, 0.2 }, pos = { 0, 0.07, -2.72 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.62 }, pos = { 0, 0.07, -2.68 }, role = "glow", special = "fx" },
        },
    },
    sniper = {
        body = { size = { 0.24, 0.32, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 2.0, 0.12 }, pos = { 0, 0.06, -2.15 }, role = "dark", ryDeg = 90 },
            { n = "Scope", shape = "cyl", size = { 0.95, 0.24 }, pos = { 0, 0.32, -0.3 }, role = "dark", ryDeg = 90 },
            { n = "ScopeMount", size = { 0.12, 0.14, 0.3 }, pos = { 0, 0.2, -0.3 }, role = "dark" },
            { n = "Stock", size = { 0.22, 0.32, 1.1 }, pos = { 0, -0.06, 1.55 }, role = "body" },
            { n = "Grip", size = { 0.17, 0.42, 0.24 }, pos = { 0, -0.4, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.09, 0.05, 1.6 }, pos = { 0, 0.14, -0.5 }, role = "accent" },
            { n = "Mag", size = { 0.16, 0.42, 0.32 }, pos = { 0, -0.38, -0.05 }, role = "glowDim", special = "mag" },
            { n = "Bolt", size = { 0.36, 0.1, 0.16 }, pos = { 0.2, 0.13, 0.2 }, role = "dark", special = "bolt" },
            { n = "Muzzle", size = { 0.16, 0.16, 0.16 }, pos = { 0, 0.06, -3.22 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.5 }, pos = { 0, 0.06, -3.18 }, role = "glow", special = "fx" },
        },
    },
    pistol = {
        body = { size = { 0.22, 0.32, 0.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.55, 0.12 }, pos = { 0, 0.06, -0.62 }, role = "dark", ryDeg = 90 },
            { n = "Grip", size = { 0.2, 0.56, 0.26 }, pos = { 0, -0.42, 0.28 }, role = "body", rxDeg = 16 },
            { n = "Strip", size = { 0.08, 0.04, 0.5 }, pos = { 0, 0.16, -0.1 }, role = "accent" },
            { n = "Cylinder", shape = "cyl", size = { 0.32, 0.3 }, pos = { 0, -0.03, -0.05 }, role = "glowDim", special = "mag", ryDeg = 90 },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.06, -0.95 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.06, -1.0 }, role = "glow", special = "fx" },
        },
    },
    energy = {
        body = { size = { 0.3, 0.38, 1.9 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.25, 0.22 }, pos = { 0, 0.04, -1.55 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.24, 0.32, 0.9 }, pos = { 0, -0.04, 1.35 }, role = "body" },
            { n = "Grip", size = { 0.18, 0.42, 0.24 }, pos = { 0, -0.38, 0.5 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.1, 0.06, 1.2 }, pos = { 0, 0.17, -0.4 }, role = "accent" },
            { n = "Tank", shape = "cyl", size = { 1.0, 0.3 }, pos = { 0, 0.34, 0.35 }, role = "glowDim", special = "mag" },
            { n = "Core", shape = "ball", size = { 0.26 }, pos = { 0, 0.05, -0.95 }, role = "glow", special = "core" },
            { n = "Muzzle", size = { 0.18, 0.18, 0.18 }, pos = { 0, 0.04, -2.25 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.55 }, pos = { 0, 0.04, -2.32 }, role = "glow", special = "fx" },
        },
    },
    launcher = {
        body = { size = { 0.36, 0.42, 2.2 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 1.2, 0.42 }, pos = { 0, 0.03, -1.7 }, role = "dark", ryDeg = 90 },
            { n = "Stock", size = { 0.26, 0.34, 0.8 }, pos = { 0, -0.03, 1.45 }, role = "body" },
            { n = "Grip", size = { 0.2, 0.46, 0.26 }, pos = { 0, -0.4, 0.45 }, role = "dark", rxDeg = 17 },
            { n = "Strip", size = { 0.12, 0.06, 1.5 }, pos = { 0, 0.21, -0.3 }, role = "accent" },
            { n = "Breech", size = { 0.34, 0.18, 0.34 }, pos = { 0.05, 0.02, 0.15 }, role = "glowDim", special = "bolt" },
            { n = "Muzzle", size = { 0.3, 0.3, 0.3 }, pos = { 0, 0.03, -2.36 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.72 }, pos = { 0, 0.03, -2.44 }, role = "glow", special = "fx" },
        },
    },
    minigun = {
        body = { size = { 0.42, 0.44, 1.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrels", shape = "cyl", size = { 1.7, 0.4 }, pos = { 0, 0, -1.75 }, role = "dark", ryDeg = 90, special = "spin" },
            { n = "Stock", size = { 0.28, 0.36, 0.9 }, pos = { 0, -0.02, 1.35 }, role = "body" },
            { n = "Grip", size = { 0.2, 0.44, 0.26 }, pos = { 0, -0.38, 0.55 }, role = "dark", rxDeg = 14 },
            { n = "Strip", size = { 0.14, 0.06, 1.2 }, pos = { 0, 0.22, -0.3 }, role = "accent" },
            { n = "Drum", shape = "cyl", size = { 0.6, 0.64 }, pos = { 0, -0.48, 0.2 }, role = "glowDim", special = "mag", ryDeg = 90 },
            { n = "Muzzle", size = { 0.24, 0.24, 0.24 }, pos = { 0, 0, -2.66 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.8 }, pos = { 0, 0, -2.74 }, role = "glow", special = "fx" },
        },
    },
    bow = {
        body = { size = { 0.18, 0.26, 1.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Limbs", size = { 0.12, 1.5, 0.2 }, pos = { 0, 0, -1.3 }, role = "body" },
            { n = "String", size = { 0.03, 1.3, 0.03 }, pos = { 0, 0, -0.85 }, role = "dark" },
            { n = "Stock", size = { 0.18, 0.26, 1.0 }, pos = { 0, -0.03, 1.35 }, role = "body" },
            { n = "Strip", size = { 0.09, 0.05, 1.3 }, pos = { 0, 0.14, -0.6 }, role = "accent" },
            { n = "Bolt", size = { 0.08, 0.08, 1.3 }, pos = { 0, 0.16, -1.45 }, role = "glowDim", special = "mag" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.16, -2.2 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.4 }, pos = { 0, 0.16, -2.25 }, role = "glow", special = "fx" },
        },
    },
    dual = {
        dual = true,
        body = { size = { 0.22, 0.32, 0.8 }, pos = { 0, 0, 0 } },
        parts = {
            { n = "Barrel", shape = "cyl", size = { 0.55, 0.12 }, pos = { 0, 0.06, -0.62 }, role = "dark", ryDeg = 90 },
            { n = "Grip", size = { 0.2, 0.56, 0.26 }, pos = { 0, -0.42, 0.28 }, role = "body", rxDeg = 16 },
            { n = "Strip", size = { 0.08, 0.04, 0.5 }, pos = { 0, 0.16, -0.1 }, role = "accent" },
            { n = "Mag", size = { 0.15, 0.52, 0.24 }, pos = { 0, -0.5, 0.22 }, role = "glowDim", special = "mag" },
            { n = "Muzzle", size = { 0.14, 0.14, 0.14 }, pos = { 0, 0.06, -0.95 }, role = "glow", special = "muzzle" },
            { n = "Fx", shape = "ball", size = { 0.42 }, pos = { 0, 0.06, -1.0 }, role = "glow", special = "fx" },
        },
    },
}

local VIEW_BY_ID = {
    ar = "rifle", carbine = "rifle", burst = "rifle", dmr = "rifle", sonic = "rifle",
    smg = "smg", arc = "smg",
    shotgun = "shotgun", flak = "shotgun",
    sniper = "sniper", rail = "sniper",
    revolver = "pistol", disc = "pistol",
    plasma = "energy", cryo = "energy", acid = "energy", flame = "energy", seeker = "energy",
    rocket = "launcher", grenade = "launcher", voidc = "launcher", harpoon = "launcher",
    swarm = "launcher", singularity = "launcher", sovereign = "launcher", minigun = "minigun",
    crossbow = "bow", twin = "dual",
}

local VM = {
    folder = nil,
    list = {},
    specials = {}, -- [specialName] = { entries... }
    motion = nil,
    weaponId = nil,
    baseOffset = CFrame.new(0.82, -0.78, -1.7),
    adsOffset = CFrame.new(0.0, -0.52, -1.45),
    kick = 0,
    kickSide = 0,
    bobT = 0,
    adsT = 0,
    flashUntil = 0,
    flashScale = 1,
    nextShotAt = 0,
    burstLeft = 0,
    burstNextAt = 0,
}

local function buildViewModel(def)
    local cameraNow = Workspace.CurrentCamera
    if VM.folder then
        VM.folder:Destroy()
    end
    VM.folder = Instance.new("Folder")
    VM.folder.Name = "SFViewModel"
    VM.folder.Parent = cameraNow
    VM.list = {}
    VM.specials = {}
    VM.weaponId = def.id
    VM.motion = def.reloadMotion
    VM.burstLeft = 0

    local bodyCol = Color3.new(def.color.R * 0.22 + 0.04, def.color.G * 0.22 + 0.05, def.color.B * 0.22 + 0.06)
    local darkCol = Color3.fromRGB(24, 28, 36)
    local shapeName = VIEW_BY_ID[def.id] or "rifle"
    local shape = VIEW_SHAPES[shapeName]

    local function styleFor(role)
        if role == "body" then return bodyCol, Enum.Material.SmoothPlastic end
        if role == "dark" then return darkCol, Enum.Material.Metal end
        if role == "accent" then return def.color, Enum.Material.Neon end
        if role == "glowDim" then return def.color:Lerp(Color3.new(0.08, 0.09, 0.11), 0.45), Enum.Material.SmoothPlastic end
        return def.glow, Enum.Material.Neon
    end

    local function addPart(spec, group, xOff)
        local p = Instance.new("Part")
        p.Name = group and (group .. "_" .. spec.n) or spec.n
        p.Anchored = true
        p.CanCollide = false
        p.CanQuery = false
        p.CanTouch = false
        p.CastShadow = false
        p.Massless = true
        local sz = spec.size
        local shapeType = spec.shape or "box"
        local baseSize
        if shapeType == "cyl" then
            p.Shape = Enum.Shape.Cylinder
            baseSize = Vector3.new(sz[1], sz[2], sz[2])
        elseif shapeType == "ball" then
            p.Shape = Enum.Shape.Ball
            baseSize = Vector3.new(sz[1], sz[1], sz[1])
        else
            baseSize = Vector3.new(sz[1], sz[2], sz[3])
        end
        p.Size = baseSize
        local col, mat = styleFor(spec.role or "body")
        p.Color = col
        p.Material = mat
        local pos = spec.pos
        local base = CFrame.new(pos[1] + (xOff or 0), pos[2], pos[3])
            * CFrame.Angles(math.rad(spec.rxDeg or 0), math.rad(spec.ryDeg or 0), math.rad(spec.rzDeg or 0))
        p.CFrame = base
        p.Parent = VM.folder
        local entry = { part = p, name = spec.n, group = group, special = spec.special, base = base, baseSize = baseSize }
        VM.list[#VM.list + 1] = entry
        if spec.special then
            if not VM.specials[spec.special] then
                VM.specials[spec.special] = {}
            end
            local list = VM.specials[spec.special]
            list[#list + 1] = entry
        end
    end

    if shape.dual then
        -- 쌍권총(트윈 탤론): 왼손(L)·오른손(R) 두 벌
        addPart({ n = "Body", size = shape.body.size, pos = shape.body.pos, role = "body" }, "R", 0.36)
        for _, spec in ipairs(shape.parts) do
            addPart(spec, "R", 0.36)
        end
        addPart({ n = "Body", size = shape.body.size, pos = shape.body.pos, role = "body" }, "L", -0.36)
        for _, spec in ipairs(shape.parts) do
            addPart(spec, "L", -0.36)
        end
    else
        addPart({ n = "Body", size = shape.body.size, pos = shape.body.pos, role = "body" })
        for _, spec in ipairs(shape.parts) do
            addPart(spec)
        end
    end
end

-- 재장전 모션 타임라인 계산 (원본 kf 보간 · rbDef 키프레임에서 뽑은 최대 진폭 사용)
local function kf(k, pts)
    if k <= pts[1][1] then return pts[1][2] end
    for i = 2, #pts do
        local a, b = pts[i - 1], pts[i]
        if k <= b[1] then
            local u = (k - a[1]) / math.max(1e-6, b[1] - a[1])
            return a[2] + (b[2] - a[2]) * u
        end
    end
    return pts[#pts][2]
end

local function computeReloadAnim(motion, k)
    local out = {
        rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0,
        magVis = true, magOff = Vector3.zero, magRot = Vector3.zero, magSpin = 0,
        boltZ = 0, spinRad = 0, coreScale = 1, coreSpin = 0,
        fxOp = 0, fxScale = 1, dualSpread = 0,
    }
    local kind = motion.kind
    local env = kf(k, { { 0, 0 }, { 0.12, 1 }, { 0.64, 1 }, { 0.86, 0 }, { 1, 0 } })
    out.rx = (motion.pitch or 0) * env
    out.rz = (motion.tilt or 0) * env
    out.ry = (motion.yaw or 0) * kf(k, { { 0, 0 }, { 0.14, 1 }, { 0.64, 0.9 }, { 0.86, 0 }, { 1, 0 } })
    out.py = (motion.dip or 0) * S * env
    out.pz = (motion.push or 0) * S * env

    local U = 1.8 -- 탄창 이동 배율(m → studs)

    if kind == "mag" or kind == "tank" or kind == "drum" or kind == "bolt" or kind == "shell" or kind == "single" or kind == "core" then
        local k0, k1, g1, i1 = 0.08, 0.24, 0.44, 0.60
        if kind == "tank" or kind == "drum" or kind == "core" then
            k0, k1, g1, i1 = 0.14, 0.30, 0.48, 0.66
        elseif kind == "bolt" then
            k0, k1, g1, i1 = 0.28, 0.42, 0.56, 0.70
        end
        local dropK = kf(k, { { 0, 0 }, { k0, 0 }, { k1, 1 }, { g1, 1 }, { i1, 0 }, { 1, 0 } })
        local hidden = k > k1 and k < g1
        if kind == "shell" or kind == "single" then
            dropK = 0
        end
        out.magVis = not hidden
        out.magOff = Vector3.new((motion.dropX or 0) * U * dropK, (motion.drop or 0) * U * dropK, (motion.dropZ or 0) * U * dropK)
        if kind == "drum" then
            out.magSpin = (motion.spin or 1) * math.pi * 2 * dropK
        elseif kind == "tank" or kind == "core" then
            out.magRot = Vector3.new(0, (motion.spin or 1) * math.pi * 2 * dropK, 0)
        else
            out.magRot = Vector3.new(0, 0, (motion.spin or 0) * math.pi * 2 * dropK)
        end

        if kind == "bolt" then
            local rack = math.clamp(motion.rack or 0.1, 0.1, 1.6)
            local b = kf(k, { { 0, 0 }, { 0.06, 0 }, { 0.14, 1 }, { 0.34, 1 }, { 0.42, 0 }, { 0.70, 0 }, { 0.78, 1 }, { 0.90, 1 }, { 0.97, 0 }, { 1, 0 } })
            out.boltZ = b * (0.35 + rack * 0.45)
        else
            local charge = kf(k, { { 0, 0 }, { 0.64, 0 }, { 0.70, 1 }, { 0.77, 1 }, { 0.81, 0 }, { 1, 0 } })
            out.boltZ = charge * math.clamp((motion.rack or 0.1) * 2.0, 0.1, 0.8)
        end

        if kind == "shell" then
            -- 펌프: 셸 장전 3박자 뒤(0.74~0.9) 앞뒤로 당겼다 미는 랙킹
            out.magOff = Vector3.new(0, 0, kf(k, { { 0, 0 }, { 0.06, 0.4 }, { 0.64, 0.4 }, { 0.70, 0 }, { 0.74, 0 }, { 0.78, 0.45 }, { 0.86, 0.5 }, { 0.92, 0 }, { 1, 0 } }) * 0.9)
            out.boltZ = 0
        elseif kind == "single" then
            out.boltZ = kf(k, { { 0, 0 }, { 0.56, 0 }, { 0.62, 1 }, { 0.68, 1 }, { 0.74, 0 }, { 1, 0 } }) * 0.7
        elseif kind == "core" then
            out.coreScale = kf(k, { { 0, 1 }, { 0.12, 0.8 }, { 0.3, 0.5 }, { 0.46, 0.6 }, { 0.64, 1.5 }, { 0.76, 1.2 }, { 0.86, 1 }, { 1, 1 } })
            out.coreSpin = kf(k, { { 0, 0 }, { 0.3, 1.2 }, { 0.64, 2.6 }, { 0.86, 3.4 }, { 1, 3.4 } }) * math.pi * 2
        end
    elseif kind == "revolver" then
        -- 손목 플립 + 실린더 스윙·회전 (rbDef revolver: index.html:27141)
        local sw = kf(k, { { 0, 0 }, { 0.1, 0 }, { 0.22, 1 }, { 0.58, 1 }, { 0.72, 0 }, { 1, 0 } })
        out.magOff = Vector3.new((motion.dropX or -0.15) * 2.4 * sw, (motion.drop or -0.07) * 1.4 * sw, (motion.dropZ or 0.06) * 1.6 * sw)
        out.magRot = Vector3.new(0.16 * sw, 0, 0.35 * sw)
        out.magSpin = kf(k, { { 0, 0 }, { 0.22, 0 }, { 0.58, 1 }, { 0.7, 1 }, { 1, 1 } }) * math.pi * 2
        out.boltZ = kf(k, { { 0, 0 }, { 0.74, 0 }, { 0.8, 1 }, { 0.86, 0 }, { 1, 0 } }) * 0.25
    elseif kind == "dual" then
        -- 쌍권총: 두 총을 내려 양옆으로 벌리고 두 탄창을 함께 교체 (twinReloadPose: index.html:27450)
        out.dualSpread = kf(k, { { 0, 0 }, { 0.14, 1 }, { 0.6, 1 }, { 0.86, 0.15 }, { 1, 0 } })
        local dip = kf(k, { { 0, 0 }, { 0.1, 0.08 }, { 0.28, 0.15 }, { 0.62, 0.14 }, { 0.84, 0.05 }, { 1, 0 } })
        out.rx = 0
        out.ry = 0
        out.rz = 0
        out.py = -dip * S
        out.pz = kf(k, { { 0, 0 }, { 0.1, 1 }, { 0.7, 1 }, { 0.9, 0.2 }, { 1, 0 } }) * 0.12
        out.magVis = not (k > 0.26 and k < 0.5)
        out.magOff = Vector3.new(0, -kf(k, { { 0, 0 }, { 0.06, 0 }, { 0.26, 1 }, { 0.5, 1 }, { 0.64, 0 }, { 1, 0 } }) * 1.2, 0)
    elseif kind == "sovereign" then
        -- 공중 부양: 총이 떠오르며 느린 사인으로 흔들린다 (updateSovereignReloadPose: index.html:26604)
        local rise = kf(k, { { 0, 0 }, { 0.03, 0.16 }, { 0.14, 1 }, { 0.70, 1 }, { 0.82, 0.99 }, { 0.92, 0.64 }, { 0.98, 0.06 }, { 1, 0 } })
        local t = os.clock()
        out.px = 0.35 * rise
        out.py = 0.62 * rise + math.sin(t * 2.55) * 0.07 * rise
        out.pz = -0.25 * rise
        out.rx = math.sin(t * 2.1) * 0.05 * rise
        out.ry = 0.05 * rise + math.sin(t * 1.6 + 0.7) * 0.07 * rise
        out.rz = math.sin(t * 2.8 + 0.4) * 0.09 * rise
        out.coreScale = 1 + 0.3 * rise
        out.coreSpin = t * 3 * rise
    end

    -- 재장전 효과 (원본 김·스파크·글로우·링을 짧은 발광으로 표현)
    local fx = motion.fx or "none"
    if fx == "steam" then
        out.fxOp = 0.4 * kf(k, { { 0, 0 }, { 0.04, 1 }, { 0.34, 0.9 }, { 0.6, 0 }, { 1, 0 } })
        out.fxScale = 1.1 + 0.5 * k
    elseif fx == "glow" then
        out.fxOp = 0.62 * kf(k, { { 0, 0 }, { 0.46, 0 }, { 0.56, 1 }, { 0.86, 0.9 }, { 0.98, 0 }, { 1, 0 } })
        out.fxScale = 1.5
    elseif fx == "spark" or fx == "bits" then
        out.fxOp = 0.55 * kf(k, { { 0, 0 }, { 0.36, 0 }, { 0.44, 1 }, { 0.62, 0.8 }, { 0.76, 0 }, { 1, 0 } })
        out.fxScale = 1.2
    elseif fx == "ring" then
        out.fxOp = 0.75 * kf(k, { { 0, 0 }, { 0.74, 0 }, { 0.8, 1 }, { 0.92, 0.7 }, { 0.99, 0 }, { 1, 0 } })
        out.fxScale = 2.2
    end
    return out
end

local EMPTY_ANIM = {
    rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0,
    magVis = true, magOff = Vector3.zero, magRot = Vector3.zero, magSpin = 0,
    boltZ = 0, spinRad = 0, coreScale = 1, coreSpin = 0,
    fxOp = 0, fxScale = 1, dualSpread = 0,
}

local function onRender(dt)
    local cameraNow = Workspace.CurrentCamera
    if not cameraNow then return end

    -- 1인칭: 내 캐릭터 파트·액세서리를 화면에서 숨긴다 (뷰모델이 몸에 파묻히지 않게)
    for i = 1, #localParts do
        local p = localParts[i]
        if p:IsA("BasePart") then
            p.LocalTransparencyModifier = 1
        end
    end

    local vm = VM
    if vm.folder and vm.folder.Parent ~= cameraNow then
        vm.folder.Parent = cameraNow
    end
    if not vm.folder then
        return
    end

    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    local alive = localHumanoid ~= nil and localHumanoid.Health > 0
    local wantAds = aiming and alive and def ~= nil

    -- 조준(우클릭): 확대 + 총을 화면 가운데로
    vm.adsT = math.clamp(vm.adsT + (wantAds and 1 or -1) * 9 * dt, 0, 1)
    local zoomFov = (def and def.zoom) and 42 or 58
    cameraNow.FieldOfView = 70 + ((wantAds and zoomFov or 70) - 70) * vm.adsT

    if not alive then
        for _, e in ipairs(vm.list) do
            e.part.Transparency = 1
        end
        return
    end

    local nowT = os.clock()
    vm.kick = math.max(0, vm.kick - dt * (7 + vm.kick * 8))
    vm.kickSide = vm.kickSide * math.max(0, 1 - dt * 12)
    local moving = localHumanoid and math.clamp(localHumanoid.MoveDirection.Magnitude, 0, 1) or 0
    vm.bobT += dt * (3 + moving * 9)
    local bobX = math.sin(vm.bobT) * 0.04 * moving
    local bobY = math.abs(math.cos(vm.bobT)) * 0.03 * moving
    local kick = vm.kick
    local recoilZ = math.min(0.8, kick * 0.35)
    local recoilPitch = -kick * 0.10
    local recoilRoll = vm.kickSide * 0.05

    -- 재장전 진행도 (서버가 정한 시작·끝 시각을 그대로 따른다)
    local r = EMPTY_ANIM
    if player:GetAttribute(ATTRS.Reloading) == true and vm.motion then
        local startT = player:GetAttribute(ATTRS.ReloadStart) or 0
        local endT = player:GetAttribute(ATTRS.ReloadEnd) or 0
        local syncNow = Workspace:GetServerTimeNow()
        local dur = math.max(0.05, endT - startT)
        local k = math.clamp((syncNow - startT) / dur, 0, 1)
        r = computeReloadAnim(vm.motion, k)
    end

    local rigBase = vm.baseOffset:Lerp(vm.adsOffset, vm.adsT)
    local gunCF = cameraNow.CFrame * rigBase
        * CFrame.new(bobX + r.px, -bobY + r.py, recoilZ + r.pz)
        * CFrame.Angles(recoilPitch + r.rx, r.ry, recoilRoll + r.rz)

    local flashOn = nowT < vm.flashUntil
    local fxOp = r.fxOp or 0
    local fxScale = r.fxScale or 1

    for i = 1, #vm.list do
        local e = vm.list[i]
        local extra = CFrame.identity
        local tr = 0
        local sp = e.special
        if sp == "mag" then
            if not r.magVis then tr = 1 end
            extra = CFrame.new(r.magOff) * CFrame.Angles(r.magRot.X, r.magRot.Y + (r.magSpin or 0), r.magRot.Z)
        elseif sp == "bolt" then
            extra = CFrame.new(0, 0, r.boltZ or 0)
        elseif sp == "spin" then
            extra = CFrame.Angles(0, 0, r.spinRad or 0)
        elseif sp == "core" then
            local sc = r.coreScale or 1
            e.part.Size = e.baseSize * sc
            extra = CFrame.Angles(0, r.coreSpin or 0, 0)
        elseif sp == "fx" then
            if flashOn then
                tr = 0
                e.part.Size = Vector3.new(0.55 * vm.flashScale, 0.55 * vm.flashScale, 0.55 * vm.flashScale)
            elseif fxOp > 0.02 then
                tr = 1 - fxOp
                e.part.Size = Vector3.new(0.5 * fxScale, 0.5 * fxScale, 0.5 * fxScale)
            else
                tr = 1
            end
        end
        if e.group == "R" or e.group == "L" then
            local sign = e.group == "R" and 1 or -1
            local spread = r.dualSpread or 0
            extra = CFrame.new(sign * spread * 0.3, 0, 0) * CFrame.Angles(spread * 0.6, 0, sign * spread * 0.45) * extra
        end
        e.part.CFrame = gunCF * e.base * extra
        e.part.Transparency = tr
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  HUD 갱신 함수
-- ────────────────────────────────────────────────────────────────────────────
local toastUntil = 0
local function setToast(text: string, kind: string?)
    toastLabel.Text = text
    if kind == "good" then
        toastLabel.TextColor3 = Color3.fromRGB(120, 255, 170)
    elseif kind == "bad" then
        toastLabel.TextColor3 = Color3.fromRGB(255, 120, 120)
    else
        toastLabel.TextColor3 = Color3.fromRGB(220, 238, 250)
    end
    toastUntil = os.clock() + 2.6
    toastLabel.TextTransparency = 0
end

local function canUseClient(def)
    if def.adminOnly and not isAdmin then
        return false, "어드민 전용"
    end
    if def.storyOnly then
        local unlocked = GameConfig.DEV_UNLOCK_STORY_WEAPON
            or (profile ~= nil and ((profile.story and profile.story.secretWeapon == true)
                or (profile.ownedWeapons and profile.ownedWeapons[def.id] == true)))
        if not unlocked then
            return false, "스토리 4 클리어 전용"
        end
        return true, nil
    end
    if def.id == Weapons.DEFAULT_ID then return true, nil end
    if profile == nil then return true, nil end -- 프로필 도착 전에는 서버 검증에 맡긴다
    if profile.ownedWeapons and profile.ownedWeapons[def.id] then
        return true, nil
    end
    return false, "미구매 — 상점에서 구매"
end

local function availableIds()
    local out = {}
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if def and canUseClient(def) then
            out[#out + 1] = id
        end
    end
    return out
end

local function updateHpHud()
    local hp = player:GetAttribute(ATTRS.Hp) or 0
    local maxHp = player:GetAttribute(ATTRS.MaxHp) or 120
    hpLabel.Text = string.format("HP %d / %d", math.floor(hp + 0.5), maxHp)
    local ratio = math.clamp(hp / math.max(1, maxHp), 0, 1)
    hpBarFill.Size = UDim2.fromScale(ratio, 1)
    hpBarFill.BackgroundColor3 = ratio > 0.35 and Color3.fromRGB(77, 255, 158) or Color3.fromRGB(255, 110, 110)
end

local function updateAmmoHud()
    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    local ammo = player:GetAttribute(ATTRS.Ammo) or 0
    local mag = player:GetAttribute(ATTRS.MagSize) or (def and def.mag) or 0
    ammoText.Text = string.format("%d / %d", ammo, mag)
    ammoText.TextColor3 = ammo <= 0 and Color3.fromRGB(255, 110, 110) or Color3.fromRGB(235, 242, 248)
    weaponNameLabel.Text = def and (def.name .. "  ·  " .. def.tag) or ""
end

local function updateDrawerHighlight()
    for id, row in pairs(drawerRows) do
        local b = row.button
        if id == currentWeaponId then
            b.BackgroundColor3 = Color3.fromRGB(24, 90, 120)
            b.TextColor3 = Color3.fromRGB(255, 255, 255)
        elseif row.locked then
            b.BackgroundColor3 = Color3.fromRGB(18, 22, 28)
            b.TextColor3 = Color3.fromRGB(120, 130, 142)
        else
            b.BackgroundColor3 = Color3.fromRGB(16, 28, 42)
            b.TextColor3 = Color3.fromRGB(215, 232, 245)
        end
    end
end

local equipWeapon -- forward

local function buildDrawer()
    for _, ch in ipairs(drawerScroll:GetChildren()) do
        if ch:IsA("TextButton") then
            ch:Destroy()
        end
    end
    drawerRows = {}
    local order = 1
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if def then
            local ok, lockText = canUseClient(def)
            local priceText = (def.price and def.price > 0) and ("  " .. tostring(def.price) .. "₵") or ""
            local text = string.format("%s · %s%s%s", def.name, def.tag, priceText, ok and "" or ("  [잠금: " .. tostring(lockText) .. "]"))
            local b = Instance.new("TextButton")
            b.Name = "Row_" .. id
            b.Text = text
            b.AutoButtonColor = true
            b.BackgroundColor3 = Color3.fromRGB(16, 28, 42)
            b.TextColor3 = Color3.fromRGB(215, 232, 245)
            b.Font = Enum.Font.GothamBold
            b.TextSize = 14
            b.TextXAlignment = Enum.TextXAlignment.Left
            b.BorderSizePixel = 0
            b.Size = UDim2.new(1, -10, 0, 34)
            b.LayoutOrder = order
            b.ZIndex = 8
            b.Parent = drawerScroll
            local c = Instance.new("UICorner")
            c.CornerRadius = UDim.new(0, 6)
            c.Parent = b
            local pad = Instance.new("UIPadding")
            pad.PaddingLeft = UDim.new(0, 10)
            pad.Parent = b
            b.Activated:Connect(function()
                equipWeapon(id)
            end)
            local row = { button = b, locked = not ok }
            drawerRows[id] = row
            order += 1
        end
    end
    updateDrawerHighlight()
end

local function toggleDrawer()
    drawer.Visible = not drawer.Visible
end

equipWeapon = function(id: string)
    local def = Weapons.get(id)
    if not def then return end
    local ok, reason = canUseClient(def)
    if not ok then
        setToast(def.name .. " — " .. tostring(reason) .. " 무기입니다", "bad")
        return
    end
    drawer.Visible = false
    if id == currentWeaponId then return end
    remotes[Remotes.Equip]:FireServer(id)
end

local function cycleWeapon(dir: number)
    local ids = availableIds()
    if #ids == 0 then return end
    local idx = table.find(ids, currentWeaponId) or 1
    local n = #ids
    local nextIdx = ((idx - 1 + dir) % n) + 1
    equipWeapon(ids[nextIdx])
end

local function quickSwap()
    if lastWeaponId and lastWeaponId ~= currentWeaponId then
        local def = Weapons.get(lastWeaponId)
        if def then
            local ok = canUseClient(def)
            if ok then
                equipWeapon(lastWeaponId)
            end
        end
    end
end

local function onWeaponChanged()
    local newId = player:GetAttribute(ATTRS.WeaponId)
    if type(newId) ~= "string" then return end
    local def = Weapons.get(newId)
    if not def then return end
    if currentWeaponId and currentWeaponId ~= newId then
        lastWeaponId = currentWeaponId
    end
    currentWeaponId = newId
    VM.nextShotAt = 0
    VM.burstLeft = 0
    VM.kick = 0
    buildViewModel(def)
    updateAmmoHud()
    updateDrawerHighlight()
end

local function onZoneChanged(first)
    local zoneId = player:GetAttribute(ATTRS.Zone) or "Lobby"
    local Z = ZONES[zoneId]
    if not first and Z then
        setToast("→ " .. Z.label, "info")
    end
end

local function requestReload()
    if player:GetAttribute(ATTRS.Reloading) == true then return end
    local zoneId = player:GetAttribute(ATTRS.Zone) or "Lobby"
    if zoneId == "Lobby" then
        setToast("대기실에서는 사격·재장전이 안 됩니다 — 발판으로 이동하세요", "info")
        return
    end
    remotes[Remotes.Reload]:FireServer()
end

-- ────────────────────────────────────────────────────────────────────────────
--  사격 요청 (로컬 페이스 → 서버 검증)
-- ────────────────────────────────────────────────────────────────────────────
local function sendShot(def)
    local ammo = player:GetAttribute(ATTRS.Ammo) or 0
    if ammo <= 0 then return end
    local zoneId = player:GetAttribute(ATTRS.Zone) or "Lobby"
    if zoneId == "Lobby" then
        -- 대기실은 3인칭 대기 공간이라 사격할 수 없다 (서버도 거절한다). 토스트는 1.5초에 한 번만
        if not VM.zoneToastAt or os.clock() - VM.zoneToastAt > 1.5 then
            VM.zoneToastAt = os.clock()
            setToast("대기실에서는 사격할 수 없습니다 — 발판으로 이동하세요", "bad")
        end
        return
    end
    local cameraNow = Workspace.CurrentCamera
    if not cameraNow then return end
    local dir = cameraNow.CFrame.LookVector
    remotes[Remotes.Fire]:FireServer({ dx = dir.X, dy = dir.Y, dz = dir.Z })
    -- 로컬 연출: 반동 · 총구 화염 · 조준선 벌어짐 (서버 응답을 기다리지 않는다)
    VM.kick = math.min(1.6, VM.kick + (def.recoil or 0.01) * 26 + 0.12)
    VM.kickSide = (math.random() - 0.5) * 2
    VM.flashUntil = os.clock() + 0.055
    VM.flashScale = def.id == "shotgun" and 1.7 or (def.id == "sniper" and 1.3 or 1.0)
end

local function pressFire()
    input.fire = true
    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    if not def then return end
    if localHumanoid == nil or localHumanoid.Health <= 0 then return end
    if player:GetAttribute(ATTRS.Reloading) == true then return end
    local now = os.clock()
    if def.mode == "burst" then
        if VM.burstLeft <= 0 and now >= VM.nextShotAt and (player:GetAttribute(ATTRS.Ammo) or 0) > 0 then
            VM.burstLeft = math.max(0, (def.burst or 3) - 1)
            VM.nextShotAt = now + Weapons.fireInterval(def)
            VM.burstNextAt = now + Weapons.burstInterval(def)
            sendShot(def)
        end
    elseif def.mode ~= "auto" then
        -- 펌프·볼트: 누를 때마다 1발
        if now >= VM.nextShotAt and (player:GetAttribute(ATTRS.Ammo) or 0) > 0 then
            VM.nextShotAt = now + Weapons.fireInterval(def)
            sendShot(def)
        end
    end
end

local function releaseFire()
    input.fire = false
end

local function clientFireLoop(dt)
    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    if not def then return end
    if localHumanoid == nil or localHumanoid.Health <= 0 then return end
    if player:GetAttribute(ATTRS.Reloading) == true then return end
    local now = os.clock()
    -- 3점사: 버튼을 한 번 눌러도 남은 2발은 자동으로 이어서 나간다 (누르고 있는지와 무관)
    if VM.burstLeft > 0 then
        if now >= VM.burstNextAt and (player:GetAttribute(ATTRS.Ammo) or 0) > 0 then
            VM.burstLeft -= 1
            VM.burstNextAt = now + Weapons.burstInterval(def)
            sendShot(def)
        end
        return
    end
    if not input.fire then return end
    if def.mode == "auto" then
        if now >= VM.nextShotAt and (player:GetAttribute(ATTRS.Ammo) or 0) > 0 then
            VM.nextShotAt = now + Weapons.fireInterval(def)
            sendShot(def)
        end
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  인형 체력 표지 · 과녁 수 · 구역 설명문
-- ────────────────────────────────────────────────────────────────────────────
local trainingTargetsFolder = nil
local dummyPrefixCache = {}

local function refreshDummyLabels()
    for _, part in ipairs(CollectionService:GetTagged(TAGS.Dummy)) do
        if part.Name == "Body" then
            local holder = part.Parent
            if holder then
                local hp = holder:GetAttribute(ATTRS.DummyHp) or 0
                local maxHp = holder:GetAttribute(ATTRS.DummyMaxHp) or 1
                local alive = holder:GetAttribute(ATTRS.DummyAlive) ~= false
                local gui = part:FindFirstChild("HpLabel")
                local lbl = gui and gui:FindFirstChild("Text")
                if lbl then
                    local prefix = dummyPrefixCache[part]
                    if not prefix then
                        local kind = holder:GetAttribute(ATTRS.DummyKind)
                        local idx = holder:GetAttribute(ATTRS.DummyIndex) or 0
                        if kind == "Lot" then
                            prefix = "DUMMY " .. tostring(idx + 1)
                        else
                            prefix = string.match(lbl.Text, "^%S+") or "DUMMY"
                        end
                        dummyPrefixCache[part] = prefix
                    end
                    if alive then
                        lbl.Text = prefix .. "\n" .. tostring(hp) .. " / " .. tostring(maxHp)
                        lbl.TextColor3 = Color3.fromRGB(223, 242, 251)
                    else
                        lbl.Text = prefix .. "\nDOWN"
                        lbl.TextColor3 = Color3.fromRGB(255, 120, 120)
                    end
                end
            end
        end
    end
end

local function countAliveTargets()
    if not trainingTargetsFolder then return 0, 0 end
    local alive, total = 0, 0
    for _, m in ipairs(trainingTargetsFolder:GetChildren()) do
        if m:GetAttribute(ATTRS.TargetIndex) ~= nil then
            total += 1
            if m:GetAttribute(ATTRS.TargetAlive) ~= false then
                alive += 1
            end
        end
    end
    return alive, total
end

local function refreshZoneSub()
    local zoneId = player:GetAttribute(ATTRS.Zone) or "Lobby"
    local Z = ZONES[zoneId]
    if not Z and modeState and modeState.active then
        -- 모드 아레나 (네온 아레나 · 스토리 행성 등) — 모드 HUD 가 상세를 보여 준다
        zoneLabel.Text = "전투 아레나  ·  " .. tostring(modeState.mode or "")
        zoneSub.Text = "모드 HUD 를 확인하세요 · 결과 화면의 [대기실로] 버튼 또는 메뉴에서 나가기"
        return
    end
    zoneLabel.Text = Z and (Z.label .. "  ·  " .. Z.enLabel) or zoneId
    if zoneId == "Lobby" then
        if touchMode then
            zoneSub.Text = "발판을 밟으면 이동 · 위 '무기' 버튼으로 무기 변경"
        else
            zoneSub.Text = "발판을 밟으면 이동 · 좌클릭 사격 · R 재장전 · 1/2/Q/휠 무기 · B 무기 목록"
        end
    elseif zoneId == "Training" then
        local alive, total = countAliveTargets()
        zoneSub.Text = string.format("과녁 %d/%d 생존(한 발에 부서짐 · 4.2초 복구) · 더미 8개(2.6초 복구) · 헤드샷 ×2", alive, total)
    elseif zoneId == "PublicLot" then
        local kills = player:GetAttribute(ATTRS.Kills) or 0
        local deaths = player:GetAttribute(ATTRS.Deaths) or 0
        zoneSub.Text = string.format("실시간 FFA · 킬 %d / 데스 %d · 보상 0 · 헤드샷 ×1.8 · 리스폰 1.5초", kills, deaths)
    elseif zoneId == "PrivateLot" then
        zoneSub.Text = "회색 인형 5개 · 헤드샷 ×2 · 쓰러지면 1.6초 뒤 복구 · 보상 0 · PvP 없음"
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  RemoteEvent 수신
-- ────────────────────────────────────────────────────────────────────────────
remotes[Remotes.FireResult].OnClientEvent:Connect(function(res)
    if type(res) ~= "table" then return end
    if res.ok == false then
        if res.action == "fire" and res.reason == "zone" then
            setToast("대기실에서는 사격할 수 없습니다 — 발판으로 이동하세요", "bad")
        elseif res.action == "equip" then
            if res.reason == "admin_only" then
                setToast("어드민(UserId 등록) 전용 무기입니다", "bad")
            elseif res.reason == "story_locked" then
                setToast("스토리 4 클리어 전용 무기입니다 (스토리 모드는 다음 단계)", "bad")
            end
        end
    end
end)

remotes[Remotes.HitConfirm].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    local now = os.clock()
    hitmarkUntil = now + (info.killed and 0.36 or 0.2)
    if info.kind == "target" then
        hitmarkColor = Color3.fromRGB(120, 235, 255)
    elseif info.killed then
        hitmarkColor = Color3.fromRGB(255, 80, 80)
    elseif info.head then
        hitmarkColor = Color3.fromRGB(255, 214, 92)
    else
        hitmarkColor = Color3.fromRGB(255, 255, 255)
    end
    if info.kind == "player" and info.killed then
        setToast("처치! " .. tostring(info.victimName or ""), "good")
    end
end)

remotes[Remotes.KillFeed].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    local text = string.format("%s  →  %s%s", tostring(info.killer or "?"), tostring(info.victim or "?"), info.head and "  (헤드샷)" or "")
    addKillFeed(text, Color3.fromRGB(255, 222, 200))
end)

local damageFlash = 0
remotes[Remotes.DamageTaken].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    damageFlash = math.clamp(damageFlash + 0.55, 0, 1)
    if info.fromName then
        setToast(string.format("%s 에게 피격 — -%d", tostring(info.fromName), info.amount or 0), "bad")
    end
end)

remotes[Remotes.Toast].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    setToast(tostring(info.text or ""), info.kind)
end)

-- ────────────────────────────────────────────────────────────────────────────
--  속성 변화 구독
-- ────────────────────────────────────────────────────────────────────────────
player:GetAttributeChangedSignal(ATTRS.WeaponId):Connect(onWeaponChanged)
player:GetAttributeChangedSignal(ATTRS.Ammo):Connect(updateAmmoHud)
player:GetAttributeChangedSignal(ATTRS.MagSize):Connect(updateAmmoHud)
player:GetAttributeChangedSignal(ATTRS.Hp):Connect(updateHpHud)
player:GetAttributeChangedSignal(ATTRS.MaxHp):Connect(updateHpHud)
player:GetAttributeChangedSignal(ATTRS.Zone):Connect(function() onZoneChanged(false) end)
player:GetAttributeChangedSignal(ATTRS.Reloading):Connect(function()
    if player:GetAttribute(ATTRS.Reloading) == true then
        VM.burstLeft = 0 -- 재장전이 시작되면 남은 점사 예약은 버린다
    end
end)
player:GetAttributeChangedSignal(ATTRS.Kills):Connect(refreshZoneSub)
player:GetAttributeChangedSignal(ATTRS.Deaths):Connect(refreshZoneSub)
player:GetAttributeChangedSignal(ATTRS.IsAdmin):Connect(function()
    isAdmin = player:GetAttribute(ATTRS.IsAdmin) == true
    adminBadge.Visible = isAdmin
    buildDrawer()
end)

-- ────────────────────────────────────────────────────────────────────────────
--  캐릭터 (1인칭 카메라 · 사망 화면)
-- ────────────────────────────────────────────────────────────────────────────
local function onLocalCharacter(character)
    localCharacter = character
    localParts = {}
    for _, d in ipairs(character:GetDescendants()) do
        if d:IsA("BasePart") then
            localParts[#localParts + 1] = d
        end
    end
    local humanoid = character:WaitForChild("Humanoid", 10)
    localHumanoid = humanoid
    if humanoid then
        humanoid.Died:Connect(function()
            deathOverlay.Visible = true
            input.fire = false
        end)
    end
    deathOverlay.Visible = false
    player.CameraMode = Enum.CameraMode.LockFirstPerson
end

player.CharacterAdded:Connect(onLocalCharacter)
if player.Character then
    onLocalCharacter(player.Character)
end

-- ────────────────────────────────────────────────────────────────────────────
--  입력 — PC
-- ────────────────────────────────────────────────────────────────────────────
UserInputService.InputBegan:Connect(function(inp, processed)
    if processed then return end
    if inp.UserInputType == Enum.UserInputType.MouseButton1 then
        pressFire()
    elseif inp.UserInputType == Enum.UserInputType.MouseButton2 then
        aiming = true
    elseif inp.KeyCode == Enum.KeyCode.R then
        requestReload()
    elseif inp.KeyCode == Enum.KeyCode.Q then
        quickSwap()
    elseif inp.KeyCode == Enum.KeyCode.One then
        cycleWeapon(-1)
    elseif inp.KeyCode == Enum.KeyCode.Two then
        cycleWeapon(1)
    elseif inp.KeyCode == Enum.KeyCode.B then
        toggleDrawer()
    elseif inp.KeyCode == Enum.KeyCode.Escape then
        drawer.Visible = false
    end
end)

UserInputService.InputEnded:Connect(function(inp)
    if inp.UserInputType == Enum.UserInputType.MouseButton1 then
        releaseFire()
    elseif inp.UserInputType == Enum.UserInputType.MouseButton2 then
        aiming = false
    end
end)

UserInputService.InputChanged:Connect(function(inp, processed)
    if processed then return end
    if inp.UserInputType == Enum.UserInputType.MouseWheel then
        cycleWeapon(inp.Position.Z > 0 and -1 or 1)
    end
end)

-- 공통 버튼
weaponBtn.Activated:Connect(toggleDrawer)

-- 터치 버튼
if touchMode then
    local fb = touchButtons.fire
    fb.InputBegan:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch or inp.UserInputType == Enum.UserInputType.MouseButton1 then
            pressFire()
        end
    end)
    fb.InputEnded:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch or inp.UserInputType == Enum.UserInputType.MouseButton1 then
            releaseFire()
        end
    end)
    touchButtons.jump.Activated:Connect(function()
        if localHumanoid and localHumanoid.Health > 0 then
            localHumanoid:Jump()
        end
    end)
    touchButtons.reload.Activated:Connect(requestReload)
    touchButtons.prev.Activated:Connect(function() cycleWeapon(-1) end)
    touchButtons.next.Activated:Connect(function() cycleWeapon(1) end)
end

-- ────────────────────────────────────────────────────────────────────────────
--  매 프레임 HUD 갱신 · 발사 루프
-- ────────────────────────────────────────────────────────────────────────────
local hudAcc = 0

RunService.Heartbeat:Connect(function(dt)
    -- 알림(toast) 페이드
    local nowT = os.clock()
    local toastLeft = toastUntil - nowT
    if toastLeft <= 0 then
        toastLabel.TextTransparency = math.min(1, toastLabel.TextTransparency + dt * 3)
    elseif toastLeft < 0.5 then
        toastLabel.TextTransparency = math.clamp(toastLeft / 0.5, 0, 1)
    else
        toastLabel.TextTransparency = 0
    end

    -- 히트마커 페이드
    local hitLeft = hitmarkUntil - nowT
    if hitLeft > 0 then
        hitmarker.TextTransparency = 1 - math.clamp(hitLeft / 0.2, 0, 1) * 0.9
        hitmarker.TextColor3 = hitmarkColor
    else
        hitmarker.TextTransparency = 1
    end

    -- 피격 붉은 화면
    damageFlash = math.max(0, damageFlash - dt * 1.8)
    damageOverlay.BackgroundTransparency = 1 - math.clamp(damageFlash, 0, 1) * 0.45

    -- 조준선 벌어짐 (반동 + 재장전 중)
    local gap = 7 + VM.kick * 12 + (player:GetAttribute(ATTRS.Reloading) == true and 12 or 0) - VM.adsT * 4
    for i = 1, #crossBars do
        local b = crossBars[i]
        b.frame.Position = UDim2.new(0.5, b.dir.X * gap, 0.5, b.dir.Y * gap)
        b.frame.BackgroundTransparency = 0.15 + VM.adsT * 0.6
    end
    crossDot.BackgroundTransparency = 0.1 + VM.adsT * 0.7

    -- 재장전 막대
    local reloading = player:GetAttribute(ATTRS.Reloading) == true
    if reloading then
        local a = player:GetAttribute(ATTRS.ReloadStart) or 0
        local b = player:GetAttribute(ATTRS.ReloadEnd) or 0
        local k = math.clamp((Workspace:GetServerTimeNow() - a) / math.max(0.05, b - a), 0, 1)
        reloadBarBg.Visible = true
        reloadBarFill.Size = UDim2.fromScale(k, 1)
        reloadText.Text = "재장전 중…"
    else
        reloadBarBg.Visible = false
        reloadText.Text = ""
    end

    -- 4Hz: 인형 표지 · 구역 설명문
    hudAcc += dt
    if hudAcc >= 0.25 then
        hudAcc = 0
        refreshZoneSub()
        refreshDummyLabels()
    end

    -- 연사 처리
    clientFireLoop(dt)
end)

-- ────────────────────────────────────────────────────────────────────────────
--  초기화
-- ────────────────────────────────────────────────────────────────────────────
task.spawn(function()
    local w = Workspace:WaitForChild(GameConfig.FOLDER_NAME, 20)
    if w then
        local tr = w:WaitForChild("Training", 10)
        if tr then
            trainingTargetsFolder = tr:WaitForChild("Targets", 10)
        end
    end
end)

adminBadge.Visible = isAdmin
buildDrawer()
onWeaponChanged()
onZoneChanged(true)
updateHpHud()
updateAmmoHud()
refreshZoneSub()
player.CameraMode = Enum.CameraMode.LockFirstPerson
RunService:BindToRenderStep("SF_ViewModel", Enum.RenderPriority.Camera.Value + 1, onRender)

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 전체 이식 추가분 — 프로필 칩(코인·레벨·XP) · 모드별 HUD · 배너/결과창
--  (ProfileSync · ModeState · ModeEvent 를 받아 그린다. 상점·스토리 선택 등은 UIController)
-- ════════════════════════════════════════════════════════════════════════════
local profileChip = makeLabel(screenGui, "ProfileChip", "", {
    size = 15, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(430, 22),
    pos = UDim2.new(1, -446, 0, 12), xAlign = Enum.TextXAlignment.Right, color = Color3.fromRGB(255, 224, 150),
})

local modeHud = Instance.new("Frame")
modeHud.Name = "ModeHud"
modeHud.AnchorPoint = Vector2.new(0.5, 0)
modeHud.Position = UDim2.new(0.5, 0, 0, 44)
modeHud.Size = UDim2.fromOffset(420, 74)
modeHud.BackgroundColor3 = Color3.fromRGB(6, 12, 20)
modeHud.BackgroundTransparency = 0.35
modeHud.BorderSizePixel = 0
modeHud.Visible = false
modeHud.ZIndex = 4
modeHud.Parent = screenGui
local modeHudCorner = Instance.new("UICorner")
modeHudCorner.CornerRadius = UDim.new(0, 10)
modeHudCorner.Parent = modeHud
local modeTitle = makeLabel(modeHud, "ModeTitle", "", { size = 17, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -16, 0, 22), pos = UDim2.fromOffset(10, 4), zindex = 5 })
local modeSub = makeLabel(modeHud, "ModeSub", "", { size = 14, font = Enum.Font.GothamBold, sz = UDim2.new(1, -16, 0, 20), pos = UDim2.fromOffset(10, 26), color = Color3.fromRGB(170, 215, 240), zindex = 5 })
local bossBarBg = Instance.new("Frame")
bossBarBg.Name = "BossBarBg"
bossBarBg.Position = UDim2.fromOffset(10, 52)
bossBarBg.Size = UDim2.new(1, -20, 0, 14)
bossBarBg.BackgroundColor3 = Color3.fromRGB(40, 18, 24)
bossBarBg.BorderSizePixel = 0
bossBarBg.ZIndex = 5
bossBarBg.Parent = modeHud
local bossBarFill = Instance.new("Frame")
bossBarFill.Name = "BossBarFill"
bossBarFill.Size = UDim2.fromScale(1, 1)
bossBarFill.BackgroundColor3 = Color3.fromRGB(255, 70, 90)
bossBarFill.BorderSizePixel = 0
bossBarFill.ZIndex = 6
bossBarFill.Parent = bossBarBg
local bossName = makeLabel(modeHud, "BossName", "", { size = 12, sz = UDim2.new(1, -20, 0, 14), pos = UDim2.fromOffset(10, 52), xAlign = Enum.TextXAlignment.Center, color = Color3.fromRGB(255, 240, 225), zindex = 7 })
bossName.Visible = false

local bannerLabel = makeLabel(screenGui, "ModeBanner", "", {
    size = 26, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(900, 40), pos = UDim2.new(0.5, 0, 0.16, 0),
    anchor = Vector2.new(0.5, 0.5), xAlign = Enum.TextXAlignment.Center, zindex = 6, color = Color3.fromRGB(255, 236, 190),
})
bannerLabel.TextTransparency = 1
local bannerUntil = 0
local bigLabel = makeLabel(screenGui, "ModeBig", "", {
    size = 34, font = Enum.Font.GothamBlack, sz = UDim2.fromOffset(900, 60), pos = UDim2.new(0.5, 0, 0.28, 0),
    anchor = Vector2.new(0.5, 0.5), xAlign = Enum.TextXAlignment.Center, zindex = 6, color = Color3.fromRGB(120, 235, 255),
})
bigLabel.TextTransparency = 1
local bigUntil = 0

local resultPanel = Instance.new("Frame")
resultPanel.Name = "ResultPanel"
resultPanel.AnchorPoint = Vector2.new(0.5, 0.5)
resultPanel.Position = UDim2.fromScale(0.5, 0.5)
resultPanel.Size = UDim2.fromOffset(420, 360)
resultPanel.BackgroundColor3 = Color3.fromRGB(8, 16, 26)
resultPanel.BackgroundTransparency = 0.08
resultPanel.BorderSizePixel = 0
resultPanel.Visible = false
resultPanel.ZIndex = 20
resultPanel.Parent = screenGui
local rpCorner = Instance.new("UICorner")
rpCorner.CornerRadius = UDim.new(0, 14)
rpCorner.Parent = resultPanel
local rpTitle = makeLabel(resultPanel, "RpTitle", "결과", { size = 24, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -30, 0, 34), pos = UDim2.fromOffset(15, 14), xAlign = Enum.TextXAlignment.Center, zindex = 21 })
local rpBody = makeLabel(resultPanel, "RpBody", "", { size = 17, font = Enum.Font.GothamBold, sz = UDim2.new(1, -30, 0, 190), pos = UDim2.fromOffset(15, 56), xAlign = Enum.TextXAlignment.Left, yAlign = Enum.TextYAlignment.Top, zindex = 21, color = Color3.fromRGB(210, 232, 245) })
rpBody.TextWrapped = true
local function makeRpButton(name, text, posX, color)
    local b = Instance.new("TextButton")
    b.Name = name
    b.Text = text
    b.Font = Enum.Font.GothamBold
    b.TextSize = 17
    b.TextColor3 = Color3.fromRGB(240, 248, 255)
    b.BackgroundColor3 = color
    b.BorderSizePixel = 0
    b.Position = UDim2.fromOffset(posX, 300)
    b.Size = UDim2.fromOffset(180, 44)
    b.ZIndex = 21
    b.Parent = resultPanel
    local c = Instance.new("UICorner")
    c.CornerRadius = UDim.new(0, 10)
    c.Parent = b
    return b
end
local rpLeave = makeRpButton("RpLeave", "대기실로", 15, Color3.fromRGB(255, 70, 100))
local rpAgain = makeRpButton("RpAgain", "다시 하기", 225, Color3.fromRGB(24, 110, 150))

local function updateProfileChip()
    if not profile then
        profileChip.Text = ""
        return
    end
    local need = profile.xpNeed or GameConfig.xpNeedFor(profile.level or 1)
    profileChip.Text = string.format("₵ %d  ·  Lv.%d  ·  XP %d/%d  ·  파편 %d  ·  트로피 %d",
        profile.coins or 0, profile.level or 1, profile.xp or 0, need, profile.frags or 0, profile.trophies or 0)
end

local function updateModeHud()
    local st = modeState
    if not st or not st.active then
        modeHud.Visible = false
        return
    end
    modeHud.Visible = true
    local base = st.base or ""
    local diffLabel = (Modes and Modes.DIFFS and Modes.DIFFS[st.diff] and Modes.DIFFS[st.diff].label) or tostring(st.diff or "")
    local title, sub = "", ""
    if base == "battle" then
        title = string.format("배틀 · %s · %s", tostring(st.mapId), diffLabel)
        sub = string.format("웨이브 %d   ·   처치 %d   ·   ◆ %d", math.max(1, st.wave or 1), st.kills or 0, st.gold or 0)
    elseif base == "survival" then
        local t = math.floor(st.survT or 0)
        title = string.format("서바이벌 · 위험도 %d (%s) · %s", st.risk or 1, tostring(st.risk), diffLabel)
        sub = string.format("%d:%02d   ·   처치 %d   ·   목숨 %d   ·   ◆ %d", math.floor(t / 60), t % 60, st.kills or 0, st.lives or 0, st.gold or 0)
    elseif base == "bot_duel" then
        local t = math.floor(st.timeLeft or 0)
        title = string.format("AI 대전 · %s · %s", tostring(st.duelOpt or "1v1"), diffLabel)
        sub = string.format("킬 %d / %d   ·   남은 시간 %d:%02d", st.kills or 0, st.target or 10, math.floor(t / 60), t % 60)
    elseif base == "range" then
        local t = math.floor(st.timeLeft or 0)
        title = string.format("사격장 · %s", diffLabel)
        sub = string.format("%d:%02d   ·   점수 %d   ·   명중 %d", math.floor(t / 60), t % 60, st.score or 0, st.hits or 0)
    elseif base == "story" then
        title = string.format("스토리 %s · %d-%d", tostring(st.arena or ""), (st.pIdx or 0) + 1, st.stage or 1)
        sub = string.format("웨이브 %d/%d   ·   처치 %d   ·   ◆ %d", math.max(1, st.wave or 1), math.max(1, st.waves or 1), st.kills or 0, st.gold or 0)
    else
        title = tostring(st.mode or "")
        sub = string.format("처치 %d · 보상 0", st.kills or 0)
    end
    modeTitle.Text = title
    modeSub.Text = sub
    if st.boss and st.boss.maxHp and st.boss.maxHp > 0 then
        bossBarBg.Visible = true
        bossName.Visible = true
        bossBarFill.Size = UDim2.fromScale(math.clamp((st.boss.hp or 0) / st.boss.maxHp, 0, 1), 1)
        bossName.Text = string.format("%s  %d / %d%s", tostring(st.boss.name or "BOSS"), st.boss.hp or 0, st.boss.maxHp, (st.boss.phase or 1) > 1 and "  ·  PHASE 2" or "")
    else
        bossBarBg.Visible = false
        bossName.Visible = false
    end
end

local function showBanner(text, dur)
    bannerLabel.Text = tostring(text or "")
    bannerLabel.TextTransparency = 0
    bannerUntil = os.clock() + ((dur or 2000) / 1000)
end
local function showBig(text, dur)
    bigLabel.Text = tostring(text or "")
    bigLabel.TextTransparency = 0
    bigUntil = os.clock() + ((dur or 1800) / 1000)
end

remotes[Remotes.ProfileSync].OnClientEvent:Connect(function(snap)
    if type(snap) ~= "table" then return end
    profile = snap
    isAdmin = snap.isAdmin == true
    adminBadge.Visible = isAdmin
    updateProfileChip()
    buildDrawer()
end)

remotes[Remotes.ModeState].OnClientEvent:Connect(function(st)
    if type(st) ~= "table" then return end
    if st.active == false then
        modeState = nil
        modeHud.Visible = false
        return
    end
    modeState = st
    updateModeHud()
end)

remotes[Remotes.ModeEvent].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" then return end
    if ev.kind == "banner" then
        showBanner(ev.text, ev.duration)
    elseif ev.kind == "big" then
        showBig(ev.text, ev.duration)
    elseif ev.kind == "closed" then
        resultPanel.Visible = false
    elseif ev.kind == "result" then
        rpTitle.Text = tostring(ev.title or "결과")
        local rows = {}
        for _, ln in ipairs(ev.lines or {}) do
            rows[#rows + 1] = string.format("%s:   %s", tostring(ln.label or ""), tostring(ln.value or ""))
        end
        rpBody.Text = table.concat(rows, "\n")
        resultPanel.Visible = true
        rpAgain.Visible = ev.reason ~= "clear" and ev.mode ~= "public_lot" and ev.mode ~= "private_lot" or ev.reason == "clear"
    end
end)

rpLeave.Activated:Connect(function()
    resultPanel.Visible = false
    remotes[Remotes.LeaveMode]:FireServer()
end)
rpAgain.Activated:Connect(function()
    if not modeState then return end
    resultPanel.Visible = false
    local opts = { mode = modeState.mode, mapId = modeState.mapId, diff = modeState.diff, duelOpt = modeState.duelOpt, pIdx = modeState.pIdx, stage = modeState.stage }
    if modeState.base == "story" then
        -- 클리어했으면 다음 스테이지(같은 행성)로 — 아니면 같은 스테이지 재도전
        opts.stage = (modeState.stage or 1)
    end
    remotes[Remotes.EnterMode]:FireServer(opts)
end)

-- 배너 페이드 (기존 Heartbeat 갱신에 얹는다)
RunService.Heartbeat:Connect(function(dt)
    local now = os.clock()
    if bannerUntil > 0 then
        local left = bannerUntil - now
        if left <= 0 then
            bannerLabel.TextTransparency = math.min(1, bannerLabel.TextTransparency + dt * 3)
            if bannerLabel.TextTransparency >= 1 then bannerUntil = 0 end
        end
    end
    if bigUntil > 0 then
        local left = bigUntil - now
        if left <= 0 then
            bigLabel.TextTransparency = math.min(1, bigLabel.TextTransparency + dt * 2.5)
            if bigLabel.TextTransparency >= 1 then bigUntil = 0 end
        end
    end
end)

updateProfileChip()

