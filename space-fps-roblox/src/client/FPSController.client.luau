--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FPSController (LocalScript, StarterPlayer.StarterPlayerScripts.Client)
--
--  1인칭 카메라 · 간단한 뷰모델(총 모양 + 반동 + 무기별 재장전 모션 28종) · HUD
--    · PC     : 마우스 좌클릭 사격(자동 무기는 누르고 있으면 연사) · 우클릭 조준(줌 무기 확대)
--               R 재장전 · 1(이전)/2(다음)/X(마지막 무기) 교체 · V 1인칭/3인칭 · 마우스 휠은 줌 전용 · B 무기 목록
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
local StoryData = require(Shared:WaitForChild("StoryData"))
local WeaponModels = require(Shared:WaitForChild("WeaponModels"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local VFX = require(script.Parent:WaitForChild("VFXController"))
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local remotes = Remotes.client()

local MarketplaceService = game:GetService("MarketplaceService")

local S = GameConfig.STUD_PER_METER
local ATTRS = GameConfig.ATTRS
local TAGS = GameConfig.TAGS
local ZONES = GameConfig.ZONES

-- ── 안전 구역 (v7.53) — 대기실(Lobby) · 커뮤니티 & 명예의 전당(Community) ──────────────
--   이 구역에서는 총을 쏘지 않는다: 서버 요청 X · 반동/총구 화염/탄피 X · 뷰모델 숨김 ·
--   크로스헤어 숨김 · 발사 버튼 숨김. 전투/연습 구역(Training·PublicLot·PrivateLot·모든 아레나)에
--   들어가면 즉시 정상 사격 가능.
local function isSafeZoneId(zoneId)
    if GameConfig.isSafeZone then return GameConfig.isSafeZone(zoneId) end
    return zoneId == "Lobby" or zoneId == "Community"
end
local function currentZoneId()
    return player:GetAttribute(ATTRS.Zone) or "Lobby"
end
local function inSafeZone()
    return isSafeZoneId(currentZoneId())
end
local function safeZoneNotice(zoneId)
    if zoneId == "Community" then
        return "안전 구역(커뮤니티)에서는 사격·재장전이 안 됩니다 — 발판으로 이동하세요"
    end
    return "안전 구역(대기실)에서는 사격·재장전이 안 됩니다 — 발판으로 이동하세요"
end

-- ── 로블록스 기본 UI 정리 (체력바·백팩 숨김 — 우리 HUD 를 쓴다) ───────────────
pcall(function()
    StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Health, false)
    StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
end)

-- Default chat sits on top of the zone label and menu buttons; move it to the middle of the left edge
task.spawn(function()
    local cfg = game:GetService("TextChatService"):WaitForChild("ChatWindowConfiguration", 10)
    if cfg and not UserInputService.TouchEnabled then -- on touch the left edge belongs to the thumbstick
        cfg.VerticalAlignment = Enum.VerticalAlignment.Center
        cfg.HeightScale = 0.7
        cfg.WidthScale = 0.8
    end
end)

-- 서버가 속성을 채울 때까지 잠깐 기다린다
local waitStarted = os.clock()
while player:GetAttribute(ATTRS.WeaponId) == nil and os.clock() - waitStarted < 10 do
    task.wait(0.1)
end

local touchMode = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
local function isSmallTouch() -- same 500 px limit Roblox uses to pick its small jump button
    local vp = Workspace.CurrentCamera.ViewportSize
    return touchMode and math.min(vp.X, vp.Y) <= 500
end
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
do -- keep clear of the Roblox menu/chat icons in the top bar
    local ok, inset = pcall(function() return game:GetService("GuiService").TopbarInset end)
    if ok and inset then
        local left = math.max(18, inset.Min.X + 8)
        zoneLabel.Position = UDim2.fromOffset(left, touchMode and 18 or 8)
        zoneSub.Position = UDim2.fromOffset(left, 34)
    end
    if touchMode then zoneLabel.TextSize = 15 end
    zoneSub.Visible = not touchMode -- keyboard hints; no room for them on phones
end
-- 밝은 바닥·네온 위에서도 글씨가 읽히도록 글씨 뒤에 까는 어두운 판 (한쪽 끝은 투명하게 사라진다)
local function hudPlate(parent, name, pos, size, fadeLeft)
    local f = Instance.new("Frame")
    f.Name = name
    f.Position, f.Size = pos, size
    f.BackgroundColor3 = Color3.fromRGB(5, 9, 18)
    f.BackgroundTransparency = 0.3
    f.BorderSizePixel = 0
    f.ZIndex = 1
    f.Parent = parent
    local round = Instance.new("UICorner")
    round.CornerRadius = UDim.new(0, 10)
    round.Parent = f
    local g = Instance.new("UIGradient")
    g.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, fadeLeft and 1 or 0), NumberSequenceKeypoint.new(fadeLeft and 0.4 or 0.6, 0), NumberSequenceKeypoint.new(1, fadeLeft and 0 or 1) })
    g.Parent = f
    return f
end
if not touchMode then hudPlate(screenGui, "StatusPlate", UDim2.new(0, 8, 1, -132), UDim2.fromOffset(470, 124), false) end
local adminBadge = Instance.new("Frame")
adminBadge.Name = "AdminBadge"
adminBadge.Size = UDim2.fromOffset(76, 24)
adminBadge.Position = touchMode and UDim2.fromOffset(18, 62) or UDim2.new(0, 184, 1, -68) -- PC 는 체력 글씨 옆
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
    size = 18, sz = UDim2.fromOffset(680, 30), pos = UDim2.new(0.5, 0, 0, isSmallTouch() and 112 or 190), anchor = Vector2.new(0.5, 0),
    xAlign = Enum.TextXAlignment.Center, color = Color3.fromRGB(220, 238, 250), stroke = 0.4,
})
toastLabel.TextTransparency = 1

-- 조준선 · 명중 표시 · 저격 조준경 (모양은 Crosshair / ScopeView 모듈)
local crosshair = require(script.Parent:WaitForChild("Crosshair")).new(screenGui)
local scope = require(script.Parent:WaitForChild("ScopeView")).new(playerGui)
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
hudPlate(ammoFrame, "AmmoPlate", UDim2.fromOffset(-20, -8), UDim2.new(1, 32, 1, 16), true)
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
    sz = UDim2.fromOffset(100, 36), pos = touchMode and UDim2.new(1, -16, 0, 62) or UDim2.new(1, -16, 1, -172), anchor = Vector2.new(1, 0), -- PC 오른쪽 위는 로블록스 플레이어 목록 자리
    color = Color3.fromRGB(16, 30, 46), size = 15,
})

require(script.Parent:WaitForChild("ButtonStyle")).glass(weaponBtn, Color3.fromRGB(86, 214, 255), UDim.new(0, 12))

local feedFrame = Instance.new("Frame")
feedFrame.Name = "KillFeed"
feedFrame.Size = UDim2.fromOffset(320, 120)
feedFrame.Position = touchMode and UDim2.new(1, -16, 0, 104) or UDim2.new(1, -16, 0.42, 0)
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
    lbl.LayoutOrder = feedCount
    local kids = {}
    for _, ch in ipairs(feedFrame:GetChildren()) do
        if ch:IsA("TextLabel") then kids[#kids + 1] = ch end
    end
    if #kids > (isSmallTouch() and 3 or 5) then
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
drawer.Size = UDim2.new(0, 316, 1, -(104 + (touchMode and 16 or 146)))
drawer.Position = UDim2.new(1, -16, 0, 104)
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

-- 터치 버튼 (모바일) — 로블록스 기본 엄지스틱(왼쪽 아래) · 기본 점프 버튼(오른쪽 아래)과 절대 겹치지 않게
--   FPS 전용 버튼 5개만: 발사 · 재장전 · 조준(ADS) · 슬라이드/대시 · 무기 교체 (이동·점프·핀치 줌은 로블록스 기본 조작 그대로)
--   배치: 오른쪽 아래 기본 점프 버튼 영역(아래쪽 ~290px)보다 위에, 왼쪽 아래 엄지스틱 영역(왼쪽 ~260px)과 반대편에 깔끔하게
local touchButtons = {}
if touchMode then
    local Style = require(script.Parent:WaitForChild("ButtonStyle"))
    local function touchButton(name, kind, label, accent, iconPx)
        local b = makeButton(screenGui, name, "", {})
        Style.glass(b, accent, UDim.new(1, 0))
        Style.face(b, kind, label, iconPx, 10)
        return b
    end
    local fireBtn = touchButton("TouchFire", "fire", nil, Color3.fromRGB(255, 82, 96), 38)
    local slideBtn = touchButton("TouchSlide", "slide", "슬라이드", Color3.fromRGB(86, 214, 255), 24)
    local adsBtn = touchButton("TouchADS", "ads", "조준", Color3.fromRGB(150, 160, 255), 26)
    local reloadBtn = touchButton("TouchReload", "reload", "재장전", Color3.fromRGB(255, 200, 92), 22)
    local swapBtn = touchButton("TouchSwap", "swap", "교체", Color3.fromRGB(120, 255, 170), 24)
    -- Offsets are measured from the bottom-right corner, around the Roblox jump button:
    --   small screens: 70 px button covering right 25..95,  bottom 20..90
    --   large screens: 120 px button covering right 50..170, bottom 90..210
    pcall(function() playerGui.ScreenOrientation = Enum.ScreenOrientation.LandscapeSensor end)
    local hpScale, ammoScale = Instance.new("UIScale"), Instance.new("UIScale")
    hpScale.Parent = hpFrame
    ammoScale.Parent = ammoFrame
    hpFrame.AnchorPoint = Vector2.new(0.5, 1)
    ammoFrame.AnchorPoint = Vector2.new(0.5, 1)
    local function layoutTouch()
        local small = isSmallTouch()
        local function place(b, w, h, right, bottom)
            b.AnchorPoint = Vector2.new(1, 1)
            b.Size = UDim2.fromOffset(w, h)
            b.Position = UDim2.new(1, -right, 1, -bottom)
        end
        if small then
            -- 큰 발사 버튼을 점프 버튼 옆에 두고, 나머지를 엄지가 닿는 부채꼴로 두른다
            place(fireBtn, 84, 84, 108, 28)
            place(slideBtn, 56, 56, 204, 20)
            place(reloadBtn, 52, 52, 196, 98)
            place(adsBtn, 56, 56, 122, 122)
            place(swapBtn, 52, 52, 46, 109)
        else
            place(fireBtn, 112, 112, 194, 94)
            place(slideBtn, 76, 76, 324, 90)
            place(reloadBtn, 72, 72, 318, 180)
            place(adsBtn, 76, 76, 212, 216)
            place(swapBtn, 72, 72, 84, 226)
        end
        -- HP and ammo move to the bottom centre: the corners belong to the thumbstick and the jump button
        hpScale.Scale = small and 0.7 or 1
        ammoScale.Scale = small and 0.6 or 0.8
        hpFrame.Position = UDim2.new(0.5, small and -35 or -70, 1, small and -14 or -100) -- 오른쪽 버튼 부채꼴을 피해 조금 왼쪽
        ammoFrame.Position = UDim2.new(0.5, small and -35 or -70, 1, small and -84 or -154)
    end
    layoutTouch()
    Workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(layoutTouch)
    touchButtons = { fire = fireBtn, slide = slideBtn, ads = adsBtn, reload = reloadBtn, swap = swapBtn }
end

-- ────────────────────────────────────────────────────────────────────────────
--  뷰모델 (1인칭 총 모양) — 카메라에 붙는 파트 묶음
--  좌표: 총은 -Z(카메라 정면)를 본다. 크기는 studs.
-- ────────────────────────────────────────────────────────────────────────────
-- 총 28종의 3D 파츠 모델은 Shared.WeaponModels 공용 빌더가 만든다 (상점 ViewportFrame 미리보기와 같은 모델)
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
    shown = false, -- 지금 1인칭 총이 화면에 보이는지
    flashUntil = 0,
    flashScale = 1,
    nextShotAt = 0,
    burstLeft = 0,
    burstNextAt = 0,
    swapT = 0,
    muzzles = {},
    lastShotAt = -10,
}

-- v7.52 무빙 쾌감 · 카메라 연출 상태 (반동 · 펀치 · 착지 스프링 · 슬라이드 낮춤/기울임 · 스웨이)
local camState = {
    recoilPitch = 0, recoilYaw = 0, recoilRoll = 0,
    punch = 0, fovKick = 0,
    landingDip = 0, landingVel = 0,
    slideT = 0, slideSide = 1,
    sprintT = 0, swayX = 0, swayY = 0,
    prevLook = nil, wasAirborne = false, lastVelY = 0,
    crossGap = 7,
    baseFov = GameConfig.CAMERA.BASE_FOV,
    look = require(script.Parent:WaitForChild("TouchLook")), -- 빈 화면을 끌어 시점 돌리기 보조
    dragPitch = 0, dragYaw = 0, -- 터치 버튼을 누른 채 끌어서 돌린 시점 (한 프레임에 한 번 쓰고 비운다)
    appliedPitch = 0, appliedYaw = 0, -- 이미 카메라에 더해 둔 반동 (다음 프레임에 차이만 더한다)
}
local settingsShake = 1
local passes = {}
local pendingDead = false
local comboCount = 0
local comboUntil = 0
local comboPop = 0
local hitFlashOverlay, comboBadge, comboLabel, slideHud
local hitFlash = 0

local function buildViewModel(def)
    local cameraNow = Workspace.CurrentCamera
    if VM.folder then
        VM.folder:Destroy()
    end
    VM.folder = Instance.new("Folder")
    VM.folder.Name = "SFViewModel"
    VM.folder.Parent = cameraNow
    VM.specials = {}
    VM.weaponId = def.id
    VM.motion = def.reloadMotion
    VM.burstLeft = 0
    VM.muzzles = {}
    -- 공용 빌더(WeaponModels)로 28종 모델을 조립 — 상점 미리보기와 완전히 같은 파츠
    VM.list = WeaponModels.build(def, VM.folder, { preview = false })
    for i = 1, #VM.list do
        local e = VM.list[i]
        if e.special then
            if not VM.specials[e.special] then VM.specials[e.special] = {} end
            local list = VM.specials[e.special]
            list[#list + 1] = e
            if e.special == "muzzle" then VM.muzzles[#VM.muzzles + 1] = e end
        end
    end
    crosshair.setStyle(VIEW_BY_ID[def.id], def.glow or def.color)
    VM.swapT = 1 -- 무기 교체 스프링 (아래에서 가볍게 올라오는 스왑 손맛)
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

    local character = localCharacter
    local head = character and character:FindFirstChild("Head")
    local headPos = head and head.Position or cameraNow.CFrame.Position

    -- 1인칭 / 3인칭 판정 — 로블록스 기본 Classic 카메라의 줌 거리(0.5 ~ 28 studs)로 결정한다.
    --   · 가까이 당기면(<= FIRST_PERSON_DIST): 1인칭 → 캐릭터 파츠 숨김 + 뷰모델 표시
    --   · 밀면: 3인칭 → 뷰모델 숨김 + 캐릭터(의상 73벌) 표시
    local zoomDist = (cameraNow.CFrame.Position - headPos).Magnitude
    local firstPerson = zoomDist <= GameConfig.CAMERA.FIRST_PERSON_DIST
    local targetTr = firstPerson and 1 or 0
    for i = #localParts, 1, -1 do
        local p = localParts[i]
        if p.Parent then
            p.LocalTransparencyModifier = targetTr
        else
            table.remove(localParts, i) -- 갈아입어 사라진 의상
        end
    end

    local vm = VM
    if vm.folder and vm.folder.Parent ~= cameraNow then
        vm.folder.Parent = cameraNow
    end

    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    local alive = localHumanoid ~= nil and localHumanoid.Health > 0
    local sliding = player:GetAttribute(ATTRS.Sliding) == true
    local safeZoneNow = inSafeZone() -- 안전 구역(대기실·커뮤니티): 뷰모델 숨김 · ADS 금지
    local S_CFG = GameConfig.SLIDE
    local wantAds = aiming and alive and def ~= nil and firstPerson and not sliding and not safeZoneNow

    -- 조준(ADS): 1인칭에서만 확대 + 총을 화면 가운데로
    vm.adsT = math.clamp(vm.adsT + (wantAds and 1 or -1) * 10 * dt, 0, 1)
    local zoomFov = (def and def.zoom) and (def.id == "dmr" and 26 or 18) or 54

    -- 슬라이드 진행도(0~1) — 카메라 낮춤 + 측면 기울기(Roll Tilt) + 동적 FOV 킥(+9°)
    if sliding then
        camState.slideT = math.min(1, camState.slideT + dt * 10)
    else
        camState.slideT = math.max(0, camState.slideT - dt * 5.5)
    end
    local slideK = camState.slideT
    local slideRoll = (firstPerson and 1 or 0) * S_CFG.CAMERA_TILT -- 3인칭에서는 화면을 기울이지 않는다
         * slideK * (camState.slideSide or 1) * 2.2

    -- 달리기 판정: 1인칭 · 이동 중 · ADS 아님 · 지면 · 슬라이드 아님 → FOV +3.5 · 총 기울임
    local moving = localHumanoid and math.clamp(localHumanoid.MoveDirection.Magnitude, 0, 1) or 0
    local grounded = (localHumanoid == nil) or (localHumanoid.FloorMaterial ~= Enum.Material.Air)
    local sprinting = player:GetAttribute(ATTRS.Sprinting) == true and moving > 0.4 and not wantAds and firstPerson and grounded and not sliding
    camState.sprintT = math.clamp(camState.sprintT + (sprinting and 1 or -1) * dt * 6, 0, 1)

    -- 카메라 반동 감쇠 · FOV 킥 감쇠 · 히트스톱 펀치 감쇠 · 착지 스프링 복귀
    local nowT = os.clock()
    camState.recoilPitch += (0 - camState.recoilPitch) * math.min(1, dt * 9)
    camState.recoilYaw += (0 - camState.recoilYaw) * math.min(1, dt * 9)
    camState.recoilRoll += (0 - camState.recoilRoll) * math.min(1, dt * 9)
    camState.fovKick += (0 - camState.fovKick) * math.min(1, dt * 7.5)
    camState.punch = math.max(0, camState.punch - dt * 7.5)
    camState.landingVel += (-camState.landingDip * 95 - camState.landingVel * 13) * dt
    camState.landingDip += camState.landingVel * dt
    if math.abs(camState.landingDip) < 0.001 and math.abs(camState.landingVel) < 0.01 then
        camState.landingDip = 0
        camState.landingVel = 0
    end

    -- 시야각: 기본 70 + ADS 줌 + 달리기 3.5° + 슬라이드 킥 9° + 사격/처치 FOV 킥
    local adsFov = (wantAds and zoomFov or camState.baseFov)
    local fov = camState.baseFov + (adsFov - camState.baseFov) * vm.adsT
    fov += camState.sprintT * 3.5 + slideK * S_CFG.FOV_KICK + camState.fovKick
    cameraNow.FieldOfView = fov
    -- 조준하면 화면이 확대된 만큼 마우스도 천천히 움직인다
    UserInputService.MouseDeltaSensitivity = math.clamp((VM.sens or 1) * (1 + (math.min(1, fov / camState.baseFov) - 1) * vm.adsT), 0.05, 5)
    vm.scoped = def ~= nil and def.zoom == true and vm.adsT > 0.55 and alive and firstPerson and not pendingDead and not safeZoneNow
    scope.update(vm.scoped and (vm.adsT - 0.55) / 0.45 or 0, { color = def and (def.glow or def.color), kick = vm.kick, zoom = math.tan(math.rad(camState.baseFov / 2)) / math.tan(math.rad(fov / 2)), dist = vm.aimDist })

    if alive then
        local lookYaw, lookUp = camState.look.step(cameraNow)
        camState.dragYaw += lookYaw
        camState.dragPitch += lookUp
        -- 기본 카메라 CFrame 뒤에 델타를 곱한다 (반동 · 히트스톱 펀치 · 슬라이드 낮춤/기울임 · 착지 스프링)
        local punchK = camState.punch
        local camDip = -S_CFG.CAMERA_DIP * slideK + camState.landingDip
        -- 기본 카메라는 직전 프레임의 시선을 이어받으므로 반동을 매번 통째로 더하면 시선이 계속 밀려난다.
        -- 지난번에 더한 양과의 차이만 적용하면 반동이 끝났을 때 원래 조준점으로 정확히 돌아온다.
        local wantPitch, wantYaw = camState.recoilPitch + punchK * 0.028, camState.recoilYaw
        local dPitch, dYaw = wantPitch - camState.appliedPitch, wantYaw - camState.appliedYaw
        camState.appliedPitch, camState.appliedYaw = wantPitch, wantYaw
        -- 발사 · 조준 버튼을 누른 채 끄는 만큼 시점도 돌린다 (버튼 위 터치는 기본 카메라가 받지 못한다)
        local lookPitch = math.asin(math.clamp(cameraNow.CFrame.LookVector.Y, -1, 1))
        dPitch += math.clamp(lookPitch + camState.dragPitch, -1.35, 1.35) - math.clamp(lookPitch, -1.35, 1.35)
        dYaw += camState.dragYaw
        camState.dragPitch, camState.dragYaw = 0, 0
        local cf = cameraNow.CFrame
        cameraNow.CFrame = CFrame.new(cf.Position) * CFrame.Angles(0, dYaw, 0) * cf.Rotation
            * CFrame.new((math.random() - 0.5) * punchK * 0.05, camDip + (math.random() - 0.5) * punchK * 0.04, -punchK * 0.18)
            * CFrame.Angles(dPitch, 0, camState.recoilRoll + slideRoll + punchK * 0.03 * (math.random() - 0.5))
    else
        camState.appliedPitch, camState.appliedYaw = 0, 0
        camState.dragPitch, camState.dragYaw = 0, 0 -- 쓰러진 동안 끈 만큼이 부활 직후 한꺼번에 돌지 않게
    end
    camState.look.done(cameraNow)

    if not vm.folder then return end
    -- 사망 · 3인칭 · 부활 대기 중 · 안전 구역(대기실·커뮤니티)에는 뷰모델을 숨긴다 (3인칭에서는 캐릭터 의상이 잘 보인다)
    if not alive or not firstPerson or pendingDead or safeZoneNow or vm.scoped then
        for i = 1, #vm.list do vm.list[i].part.Transparency = 1 end
        vm.shown = false
        vm.kick = math.max(0, vm.kick - dt * (7 + vm.kick * 8)) -- 조준경을 보는 동안에도 반동은 가라앉는다
        VFX.updateFlameJet(false, nil, nil, nil, dt)
        return
    end

    vm.shown = true
    -- ── 뷰모델: 스프링 스웨이 · 걷기 밥빙 · ADS · 달리기 기울기 · 스왑 스프링 · 반동 ─────────
    vm.kick = math.max(0, vm.kick - dt * (7 + vm.kick * 8))
    vm.kickSide = vm.kickSide * math.max(0, 1 - dt * 12)
    vm.bobT += dt * (3 + moving * 9 + camState.sprintT * 4)
    local adsDamp = 1 - vm.adsT * 0.7
    local bobX = math.sin(vm.bobT) * 0.04 * moving * adsDamp
    local bobY = math.abs(math.cos(vm.bobT)) * 0.03 * moving * adsDamp

    -- 카메라 회전 속도 → 총이 살짝 뒤처지는 스프링 스웨이
    local lookNow = cameraNow.CFrame.LookVector
    local swayTX, swayTY = 0, 0
    if camState.prevLook then
        local dYaw = math.atan2(camState.prevLook:Cross(lookNow).Y, camState.prevLook:Dot(lookNow))
        local dPitch = lookNow.Y - camState.prevLook.Y
        swayTX = math.clamp(-dYaw * 7, -0.09, 0.09)
        swayTY = math.clamp(dPitch * 5, -0.06, 0.06)
    end
    camState.prevLook = lookNow
    local swayLerp = math.min(1, dt * 12)
    camState.swayX += (swayTX - camState.swayX) * swayLerp
    camState.swayY += (swayTY - camState.swayY) * swayLerp

    -- 무기 교체 스프링 — 새 총이 아래에서 가볍게 올라온다
    vm.swapT = math.max(0, (vm.swapT or 0) - dt * 5.5)
    local swapK = vm.swapT or 0
    local swapDrop = swapK * swapK * 0.95
    local swapPitch = swapK * 0.6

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

    -- 숨쉬기 + 걸음에 맞춘 갸웃거림 + 착지할 때 눌림
    local calm = 1 - vm.adsT * 0.85
    local breath = math.sin(nowT * 1.7) * 0.014 * calm
    -- 연사하면 미니건 총열이 빨라지고, 멈추면 천천히 선다
    vm.spinV = (vm.spinV or 0) + ((nowT - vm.lastShotAt < 0.2 and 26 or 0) - (vm.spinV or 0)) * math.min(1, dt * (nowT - vm.lastShotAt < 0.2 and 7 or 1.6))
    vm.spinA = ((vm.spinA or 0) + vm.spinV * dt) % (2 * math.pi)
    local rigBase = vm.baseOffset:Lerp(vm.adsOffset, vm.adsT)
        * CFrame.new(-camState.swayX * 0.9 + math.sin(nowT * 0.85) * 0.008 * calm, -camState.swayY * 0.7 - swapDrop + breath + camState.landingDip * 0.35 * calm, 0)
        * CFrame.Angles(breath * 0.6, 0, math.sin(vm.bobT) * 0.018 * moving * calm)
    local sprintTilt = camState.sprintT * -0.16 * (1 - vm.adsT)
    local gunCF = cameraNow.CFrame * rigBase
        * CFrame.new(bobX + r.px + camState.swayX * 0.3, -bobY + r.py, recoilZ + r.pz + swapK * 0.45)
        * CFrame.Angles(recoilPitch + r.rx + swapPitch - camState.swayY * 1.2, r.ry + camState.swayX * 1.6,
            recoilRoll + r.rz + sprintTilt + slideK * 0.05)

    local flashOn = nowT < vm.flashUntil
    local fxOp = r.fxOp or 0
    local fxScale = r.fxScale or 1

    for i = 1, #vm.list do
        local e = vm.list[i]
        local extra = CFrame.identity
        local tr = e.baseTr or 0
        local rig = gunCF
        local sp = e.special
        if sp == "mag" then
            if not r.magVis then tr = 1 end
            extra = CFrame.new(r.magOff) * CFrame.Angles(r.magRot.X, r.magRot.Y + (r.magSpin or 0), r.magRot.Z)
        elseif sp == "bolt" then
            extra = CFrame.new(0, 0, (r.boltZ or 0) + math.min(0.26, kick * 0.42)) -- 쏠 때마다 노리쇠가 뒤로 밀린다
        elseif sp == "spin" then
            rig = gunCF * CFrame.Angles(0, 0, vm.spinA + (r.spinRad or 0))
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
        e.part.CFrame = rig * e.base * extra
        e.part.Transparency = tr
    end

    -- 화염방사기(flame · acid): 연속 화염 제트 — 발사 중이면 은은한 주황 광원 + 연속 화염,
    -- 멈추면 부드럽게 fade out. 매 발사마다 깜빡이는 화면 플래시·총구 점멸 없음.
    local isFlameWeapon = def ~= nil and (Weapons.hasBurn(def) or Weapons.hasAcidPool(def))
    if isFlameWeapon and vm.muzzles and #vm.muzzles > 0 then
        local mz = vm.muzzles[1].part
        local firing = input.fire and alive and (player:GetAttribute(ATTRS.Reloading) ~= true) and (nowT - (VM.lastShotAt or -10) < 0.28)
        VFX.updateFlameJet(firing, mz.Position, cameraNow.CFrame.LookVector, def.glow or def.color, dt, def.id == "flame" and 1.0 or 0.85)
    else
        VFX.updateFlameJet(false, nil, nil, nil, dt)
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  HUD 갱신 함수
-- ────────────────────────────────────────────────────────────────────────────
local toastUntil = 0
local ENEMY_KO = { scout = "스카우트", brute = "브루트", gunner = "거너", stalker = "스토커", spitter = "스피터", detonator = "디토네이터", drone = "드론" }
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
    if def.adminOnly then return true, nil end -- 어드민은 구매 기록 없이 쓴다 (서버 canEquipWeapon 과 같은 규칙)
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
    local range = player:GetAttribute(ATTRS.Zone) == "Training"
    if player:GetAttribute(ATTRS.InMode) == true then range = player:GetAttribute(ATTRS.ModeId) == "range" end
    if range then return true, "체험" end -- 사격장에서는 사지 않은 총도 써 본다 (서버 inTrialZone 과 같은 규칙)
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
    local Preview = require(script.Parent:WaitForChild("ItemPreview"))
    Preview.releaseIcons()
    for _, ch in ipairs(drawerScroll:GetChildren()) do
        if ch:IsA("TextButton") then
            ch:Destroy()
        end
    end
    drawerRows = {}
    local order = 1
    for _, id in ipairs(Weapons.Order) do
        local def = Weapons.ById[id]
        if def and (isAdmin or not def.adminOnly) then -- 어드민 전용 무기는 다른 사람에게 줄 자체를 만들지 않는다
            local ok, lockText = canUseClient(def)
            local priceText = (def.price and def.price > 0) and ("  " .. tostring(def.price) .. "₵") or ""
            local text = string.format("%s · %s\n%s%s", def.name, def.tag, ok and (lockText and "사격장 체험" or "사용 가능") or ("잠금: " .. tostring(lockText)), priceText)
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
            b.Size = UDim2.new(1, -10, 0, 48)
            b.TextTruncate = Enum.TextTruncate.AtEnd
            b.LayoutOrder = order
            b.ZIndex = 8
            b.Parent = drawerScroll
            local c = Instance.new("UICorner")
            c.CornerRadius = UDim.new(0, 6)
            c.Parent = b
            local pad = Instance.new("UIPadding")
            pad.PaddingLeft = UDim.new(0, 86)
            pad.Parent = b
            Preview.icon(def, b, UDim2.fromOffset(76, 44), UDim2.new(0, -82, 0.5, -22), 9)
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
    if drawer.Visible then require(script.Parent:WaitForChild("ItemPreview")).buildIcons() end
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
    buildViewModel(def) -- 내부에서 VM.swapT = 1 (교체 스프링)
    updateAmmoHud()
    updateDrawerHighlight()
end

-- 안전 구역 UI (v7.53): 크로스헤어·모바일 발사 버튼 숨김 · 진행 중인 연사/조준 취소
local function applySafeZoneUi(zoneId)
    local safe = isSafeZoneId(zoneId)
    crosshair.frame.Visible = not safe
    ammoFrame.Visible = not safe -- no weapon name / ammo count where shooting is disabled
    for _, b in pairs(touchButtons) do -- all five are combat controls
        b.Visible = not safe
        b.Active = not safe
    end
    if safe then
        input.fire = false
        VM.burstLeft = 0
        aiming = false
    end
end

-- 시점: 전투·연습 구역은 1인칭 고정, 대기실·커뮤니티는 3인칭(휠로 자유롭게).
--   전투 중 V 를 누르면 3인칭으로 바꿀 수 있고(camState.third), 구역이 바뀌면 다시 1인칭으로 시작한다.
local function applyView()
    local C = GameConfig.CAMERA
    player.CameraMode = Enum.CameraMode.Classic
    if inSafeZone() or camState.third then
        player.CameraMaxZoomDistance = C.MAX_ZOOM
        if camState.viewLocked then
            camState.viewLocked = false
            player.CameraMinZoomDistance = C.THIRD_DIST -- 1인칭에서 뒤로 빼낸 다음 줌 범위를 되돌린다
            task.wait(0.15)
            if camState.viewLocked then return end
        end
        player.CameraMinZoomDistance = C.MIN_ZOOM
    else
        camState.viewLocked = true
        player.CameraMinZoomDistance = C.MIN_ZOOM
        player.CameraMaxZoomDistance = C.MIN_ZOOM
    end
end

local function onZoneChanged(first)
    local zoneId = player:GetAttribute(ATTRS.Zone) or "Lobby"
    local Z = ZONES[zoneId]
    if not first and Z then
        setToast("→ " .. Z.label, "info")
    end
    applySafeZoneUi(zoneId)
    if not first then
        buildDrawer() -- 사격장에 들어가고 나갈 때 체험 표시가 바뀐다
        if zoneId == "Training" then setToast("사격장 — 모든 총을 써 볼 수 있어요 [B]", "good") end
    end
    camState.third = false
    task.spawn(applyView)
end

local function requestReload()
    if player:GetAttribute(ATTRS.Reloading) == true then return end
    local zoneId = currentZoneId()
    if isSafeZoneId(zoneId) then
        setToast(safeZoneNotice(zoneId), "info")
        return
    end
    remotes[Remotes.Reload]:FireServer()
end

-- ────────────────────────────────────────────────────────────────────────────
--  사격 요청 (로컬 페이스 → 서버 검증)
-- ────────────────────────────────────────────────────────────────────────────
local function sendShot(def)
    if (player:GetAttribute(ATTRS.PrepUntil) or 0) > 0 then return end -- 출격 카운트다운 중
    local ammo = player:GetAttribute(ATTRS.Ammo) or 0
    if ammo <= 0 then return end
    local zoneId = currentZoneId()
    if isSafeZoneId(zoneId) then
        -- 안전 구역(대기실·커뮤니티): 총을 쏘지 않는다 — 서버 요청·반동·총구 화염·탄피·카메라 반동 모두 없음
        -- (서버도 거절한다). 안내 문구도 띄우지 않는다
        return
    end
    local cameraNow = Workspace.CurrentCamera
    if not cameraNow then return end
    local dir = cameraNow.CFrame.LookVector
    remotes[Remotes.Fire]:FireServer({ dx = dir.X, dy = dir.Y, dz = dir.Z })
    VM.lastShotAt = os.clock()
    Sfx.shot(def)

    local isFlame = Weapons.hasBurn(def) or Weapons.hasAcidPool(def)
    if not isFlame then
        -- 일반 무기: 로컬 반동 · 총구 화염(최소 간격 0.09초 쿨다운 + 부드러운 감쇠) · 탄피 · 카메라 반동
        local rec = (def.recoil or 0.01)
        VM.kick = math.min(1.6, VM.kick + rec * 26 + 0.12)
        VM.kickSide = (math.random() - 0.5) * 2
        VM.flashUntil = os.clock() + 0.05
        VM.flashScale = def.id == "shotgun" and 1.7 or (def.id == "sniper" and 1.3 or 1.0)
        local shake = settingsShake
        camState.recoilPitch = math.clamp(camState.recoilPitch + rec * 1.35 * shake, -0.02, 0.06)
        camState.recoilYaw = math.clamp(camState.recoilYaw + (math.random() - 0.5) * rec * 0.9 * shake, -0.035, 0.035)
        camState.recoilRoll = math.clamp(camState.recoilRoll + (math.random() - 0.5) * rec * 0.5 * shake, -0.02, 0.02)
        camState.fovKick = math.min(5, camState.fovKick + rec * 22)
        local mz = (VM.muzzles and #VM.muzzles > 0) and VM.muzzles[#VM.muzzles].part or nil
        if mz and not VM.scoped then
            -- 초고연사 무기(미니건·소버린 등)도 0.09초 최소 간격 + 감쇠광 → 눈이 아픈 깜빡임 없음
            VFX.muzzleFlash(mz.Position, def.color, def.glow, def.id == "shotgun" and 1.5 or 1.0, "mz_" .. def.id, 0.09)
        end
        if not VM.scoped and VFX.canFlash("shell_" .. def.id, 0.085) then
            VFX.shellEject(cameraNow.CFrame, def.color)
        end
    else
        -- 화염방사기 · 애시드 스프레이어: 화면 플래시 없음 · 아주 약한 반동 (연속 화염 제트는 onRender 가 처리)
        VM.kick = math.min(0.5, VM.kick + 0.035)
        camState.recoilPitch = math.clamp(camState.recoilPitch + 0.0012, -0.01, 0.03)
    end
end

local function pressFire()
    -- 안전 구역(대기실·커뮤니티): 좌클릭/발사 버튼이 총을 쏘지 않는다
    if inSafeZone() then
        input.fire = false
        VM.burstLeft = 0
        return
    end
    input.fire = true
    local def = currentWeaponId and Weapons.get(currentWeaponId) or nil
    if not def then return end
    if localHumanoid == nil or localHumanoid.Health <= 0 then return end
    if player:GetAttribute(ATTRS.Reloading) == true then return end
    if (player:GetAttribute(ATTRS.Ammo) or 0) <= 0 then Sfx.play("dry") end
    local now = os.clock()
    if def.mode == "burst" then
        if VM.burstLeft <= 0 and now >= VM.nextShotAt and (player:GetAttribute(ATTRS.Ammo) or 0) > 0 then
            VM.burstLeft = math.max(0, (def.burst or 3) - 1)
            VM.nextShotAt = now + Weapons.fireInterval(def)
            VM.burstNextAt = now + Weapons.burstInterval(def)
            sendShot(def)
        end
    else
        -- 펌프·볼트는 누를 때마다 1발. 연발도 첫 발은 여기서 쏜다 (아주 짧은 클릭이 프레임 사이에 묻히지 않게)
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
    if inSafeZone() then
        -- 안전 구역: 연사·3점사 진행 중이어도 즉시 멈춘다
        if VM.burstLeft > 0 then VM.burstLeft = 0 end
        input.fire = false
        return
    end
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
                    gui.Back.Fill.Size = UDim2.fromScale(alive and math.clamp(hp / maxHp, 0, 1) or 0, 1)
                    if alive then
                        lbl.Text = prefix .. "  " .. tostring(hp) .. " / " .. tostring(maxHp)
                        lbl.TextColor3 = Color3.fromRGB(223, 242, 251)
                    else
                        lbl.Text = prefix .. "  DOWN"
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
    applySafeZoneUi(zoneId)
    local Z = ZONES[zoneId]
    if not Z and modeState and modeState.active then
        -- 모드 아레나 (네온 아레나 · 스토리 행성 등) — 모드 HUD 가 상세를 보여 준다
        zoneLabel.Text = (Modes.playMode(modeState.mode) or { label = "전투" }).label
        zoneSub.Text = ""
        return
    end
    zoneLabel.Text = Z and (touchMode and Z.label or (Z.label .. "  ·  " .. Z.enLabel)) or zoneId
    if zoneId == "Lobby" then
        if touchMode then
            zoneSub.Text = "안전 구역(사격 없음) · 발판을 밟으면 이동 · 위 '무기' 버튼으로 무기 변경"
        else
            zoneSub.Text = "안전 구역 · PLAY 로 게임 선택 · V 시점 · B 무기 목록"
        end
    elseif zoneId == "Community" then
        zoneSub.Text = "안전 구역(사격 없음) · E 상호작용으로 게시판·공지·명예의 전당 · 복귀 발판으로 대기실"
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
        if res.action == "equip" then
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
    Sfx.play(info.killed and "kill" or (info.head and "head" or "hit"), 1, info.killed and (1 + math.min(comboCount, 6) * 0.06) or 1)
    if info.kind == "target" then
        crosshair.hit(Color3.fromRGB(120, 235, 255), info.killed == true)
    elseif info.killed then
        crosshair.hit(Color3.fromRGB(255, 80, 80), true)
    elseif info.head then
        crosshair.hit(Color3.fromRGB(255, 214, 92), false)
    else
        crosshair.hit(Color3.fromRGB(255, 255, 255), false)
    end
    -- 떠오르는 데미지 숫자 (서버가 준 위치 · 크리티컬/처치 강조)
    if info.pos then
        VFX.damageNumber(info.pos, info.amount, info.head == true, info.killed == true and info.kind ~= "target", info.kind)
    end
    -- 히트스톱 느낌의 찰나 카메라 펀치 + FOV 킥 + 화면 플래시
    camState.punch = math.clamp(camState.punch + (info.killed and 0.9 or (info.head and 0.5 or 0.22)), 0, 1.4)
    camState.fovKick = math.min(8, camState.fovKick + (info.killed and 2.2 or 0.6))
    hitFlash = math.clamp(hitFlash + (info.killed and 0.85 or (info.head and 0.35 or 0.12)), 0, 1)
    -- 콤보 배지 (3초 안 처치 누적)
    if info.killed then
        if now < comboUntil then comboCount += 1 else comboCount = 1 end
        comboUntil = now + 3.0
        comboPop = 1
        if comboCount >= 2 then
            addKillFeed(string.format("처치 · %s  (×%d 콤보)", ENEMY_KO[info.name] or tostring(info.name or info.victimName or "TARGET"), comboCount),
                comboCount >= 5 and Color3.fromRGB(255, 207, 92) or Color3.fromRGB(255, 222, 200))
        end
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
    Sfx.play("hurt")
    if info.fromName then
        setToast(string.format("%s 공격  -%d", ENEMY_KO[info.fromName] or tostring(info.fromName), info.amount or 0), "bad")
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
        if not inSafeZone() then Sfx.play("reloadOut") end
    elseif not inSafeZone() then
        Sfx.play("reloadIn")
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
    -- 나중에 입혀지는 의상·모자도 1인칭에서 숨긴다
    character.DescendantAdded:Connect(function(d)
        if d:IsA("BasePart") and localCharacter == character then localParts[#localParts + 1] = d end
    end)
    local humanoid = character:WaitForChild("Humanoid", 10)
    localHumanoid = humanoid
    if humanoid then
        humanoid.Died:Connect(function()
            deathOverlay.Visible = true
            input.fire = false
        end)
    end
    deathOverlay.Visible = pendingDead
    task.spawn(applyView)
end

player.CharacterAdded:Connect(onLocalCharacter)
if player.Character then
    onLocalCharacter(player.Character)
end

-- ────────────────────────────────────────────────────────────────────────────
--  슬라이드 / 대시 — C · LeftControl · 모바일 '슬라이드' 버튼
--   · 시작: 시작 순간 확 튀어나가는 버스트 + 감속 곡선 (서버가 WalkSpeed 곡선 담당) + FOV 킥 + 카메라 낮춤/기울임 + 먼지 트레일
--   · 슬라이드 중 재입력(더블 탭): 즉시 끊고 일어서며 원하는 방향으로 꺾어 가속 (슬라이드 캔슬)
--   · 슬라이드 중 로블록스 기본 점프: 수평 추진력을 살려 앞으로 확 뻗는 슬라이드 점프 (서버 Humanoid.Jumping 감지)
-- ────────────────────────────────────────────────────────────────────────────
local function requestSlide()
    if localHumanoid == nil or localHumanoid.Health <= 0 or pendingDead then return end
    if (player:GetAttribute(ATTRS.PrepUntil) or 0) > 0 then return end
    local sliding = player:GetAttribute(ATTRS.Sliding) == true
    local readyAt = player:GetAttribute(ATTRS.SlideReady)
    local nowSrv = Workspace:GetServerTimeNow()
    if not sliding and readyAt and nowSrv < readyAt - 0.08 then
        setToast(string.format("슬라이드 재사용까지 %.1f초", math.max(0, readyAt - nowSrv)), "info")
        return
    end
    local root = localCharacter and localCharacter:FindFirstChild("HumanoidRootPart")
    local rpos = root and root.Position or Vector3.zero
    if sliding then
        -- 슬라이드 캔슬: 즉시 끊고 일어서며 꺾어 가속
        camState.slideT = 0
        camState.fovKick = math.min(14, camState.fovKick + 3.5)
        camState.punch = math.clamp(camState.punch + 0.25, 0, 1.2)
        camState.landingVel -= 2.4 -- 살짝 튀어 오르는 반동
        VFX.groundPuff(rpos - Vector3.new(0, 2.8, 0), Color3.fromRGB(150, 225, 255), 1.1)
    else
        -- 시작: 좌우 스트레이프 방향에 맞춘 카메라 Roll Tilt + FOV 킥 + 먼지/불꽃 트레일
        local cameraNow = Workspace.CurrentCamera
        local mv = localHumanoid.MoveDirection
        local right = cameraNow and cameraNow.CFrame.RightVector or Vector3.new(1, 0, 0)
        camState.slideSide = (mv:Dot(right) >= 0) and 1 or -1
        camState.fovKick = math.min(15, camState.fovKick + GameConfig.SLIDE.FOV_KICK)
        camState.punch = math.clamp(camState.punch + 0.3, 0, 1.2)
        if localCharacter then
            VFX.slideDust(localCharacter, Color3.fromRGB(120, 220, 255), GameConfig.SLIDE.DURATION + 0.15)
        end
    end
    Sfx.play("slide")
    remotes[Remotes.Slide]:FireServer()
end

-- ────────────────────────────────────────────────────────────────────────────
--  입력 — PC (이동 WASD · 점프 Space · 카메라 마우스/휠 줌은 로블록스 기본 조작 그대로)
-- ────────────────────────────────────────────────────────────────────────────
-- V: 1인칭 ↔ 3인칭
local function toggleView()
    if inSafeZone() then
        local head = localCharacter and localCharacter:FindFirstChild("Head")
        local cam = Workspace.CurrentCamera
        if not head or not cam then return end
        if (cam.CFrame.Position - head.Position).Magnitude > GameConfig.CAMERA.FIRST_PERSON_DIST then
            player.CameraMaxZoomDistance = GameConfig.CAMERA.MIN_ZOOM
            task.wait(0.15)
        else
            camState.viewLocked = true
        end
    else
        camState.third = not camState.third
    end
    applyView()
end

UserInputService.InputBegan:Connect(function(inp, processed)
    if processed then return end
    if inp.KeyCode == Enum.KeyCode.V then
        toggleView()
    elseif inp.UserInputType == Enum.UserInputType.MouseButton1 then
        pressFire()
    elseif inp.UserInputType == Enum.UserInputType.MouseButton2 then
        aiming = true
    elseif inp.KeyCode == Enum.KeyCode.R then
        requestReload()
    elseif inp.KeyCode == Enum.KeyCode.C or inp.KeyCode == Enum.KeyCode.LeftControl then
        requestSlide() -- 슬라이드 / 대시 (재입력 = 슬라이드 캔슬)
    elseif inp.KeyCode == Enum.KeyCode.X then
        quickSwap() -- 마지막 무기와 빠른 교체 (Q/E 는 로블록스 기본 카메라 회전에 양보)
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


-- 공통 버튼
weaponBtn.Activated:Connect(toggleDrawer)

-- 터치 버튼 (FPS 전용 5개 — 이동/점프 UI 없음 · 로블록스 기본 조이스틱/점프/핀치 줌 그대로)
if touchMode then
    -- 발사 · 조준(ADS): 누르고 있는 동안 유지하고, 그대로 끌면 시점도 돌아간다.
    --   손가락이 버튼 밖으로 나가도 떼기 전까지는 끊기지 않게 같은 터치(InputObject)를 끝까지 따라간다.
    local held = {} -- [InputObject] = { release = fn, last = Vector3 }
    local function hold(button, press, release)
        button.InputBegan:Connect(function(inp)
            if held[inp] or inp.UserInputState ~= Enum.UserInputState.Begin then return end
            if inp.UserInputType == Enum.UserInputType.Touch or inp.UserInputType == Enum.UserInputType.MouseButton1 then
                held[inp] = { release = release, last = inp.Position }
                press()
            end
        end)
    end
    hold(touchButtons.fire, pressFire, releaseFire)
    hold(touchButtons.ads, function() aiming = true end, function() aiming = false end)
    UserInputService.InputChanged:Connect(function(inp)
        local h = held[inp]
        if not h then return end
        local d = inp.Position - h.last
        h.last = inp.Position
        local k = 0.0075 * (1 - 0.45 * VM.adsT) -- rad/px, 조준 중에는 천천히
        camState.dragYaw -= d.X * k
        camState.dragPitch -= d.Y * k * 0.75
    end)
    UserInputService.InputEnded:Connect(function(inp)
        local h = held[inp]
        if h then
            held[inp] = nil
            h.release()
        end
    end)
    touchButtons.slide.Activated:Connect(requestSlide)
    touchButtons.reload.Activated:Connect(requestReload)
    touchButtons.swap.Activated:Connect(function() cycleWeapon(1) end)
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

    -- 피격 붉은 화면
    damageFlash = math.max(0, damageFlash - dt * 1.8)
    -- low-HP warning: slow red pulse under 30%
    local hpRatio = (player:GetAttribute(ATTRS.Hp) or 1) / math.max(1, player:GetAttribute(ATTRS.MaxHp) or 1)
    local lowHp = (hpRatio > 0 and hpRatio < 0.3) and (0.1 + 0.06 * math.sin(nowT * 5)) or 0
    damageOverlay.BackgroundTransparency = 1 - math.max(math.clamp(damageFlash, 0, 1) * 0.45, lowHp)

    -- 조준선 벌어짐 (반동 + 재장전 중)
    VM.aimT = (VM.aimT or 0) - dt
    if VM.aimT <= 0 and VM.shown ~= nil and not inSafeZone() then -- 초당 10번: 겨눈 곳의 거리와 적인지 여부
        VM.aimT = 0.1
        local cam = Workspace.CurrentCamera.CFrame
        VM.aimParams = VM.aimParams or RaycastParams.new()
        VM.aimParams.FilterDescendantsInstances = { localCharacter, VM.folder }
        local h = Workspace:Raycast(cam.Position, cam.LookVector * 1500, VM.aimParams)
        VM.aimDist = h and h.Distance / S or nil
        VM.aimHot = h ~= nil and (h.Instance:FindFirstAncestor("ModeEntities") ~= nil or CollectionService:HasTag(h.Instance, TAGS.Dummy))
    end
    crosshair.update(dt, { gap = camState.crossGap, ads = VM.adsT, hot = VM.aimHot, scoped = VM.scoped })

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
        local st = modeState
        local inFight = st and st.active and st.base ~= "practice"
        Sfx.music(inFight and ((st.boss and (st.boss.hp or 0) > 0) and "boss" or (st.base == "story" and "story" or "battle")) or "lobby")
    end

    -- ── 무빙 손맛 보조 (v7.52): 공중 방향 제어 · 착지 충격 스프링 · 다이나믹 크로스헤어 · VFX 정리 ──
    if localCharacter and localHumanoid and localHumanoid.Health > 0 then
        local root = localCharacter:FindFirstChild("HumanoidRootPart")
        if root then
            local vel = root.AssemblyLinearVelocity
            local airborne = localHumanoid.FloorMaterial == Enum.Material.Air
            if airborne then
                -- 공중에서 약간의 방향 제어(air steering) — 답답하지 않게
                local md = localHumanoid.MoveDirection
                if md.Magnitude > 0.05 then
                    local hvel = Vector3.new(vel.X, 0, vel.Z)
                    local acc = Vector3.new(md.X, 0, md.Z).Unit * GameConfig.SLIDE.AIR_ACCEL * dt
                    local maxSpd = GameConfig.PLAYER.WALK_SPEED * S * GameConfig.SLIDE.AIR_MAX_FACTOR
                        * (player:GetAttribute(ATTRS.Sprinting) == true and GameConfig.PLAYER.SPRINT_MULT or 1)
                    local nv = hvel + acc
                    if nv.Magnitude > maxSpd then nv = nv.Unit * maxSpd end
                    root.AssemblyLinearVelocity = Vector3.new(nv.X, vel.Y, nv.Z)
                end
            elseif camState.wasAirborne then
                -- 착지 순간: 낙하 속도에 비례한 짧은 카메라 딥(탄성 스프링 복귀) + 발밑 먼지 퍼프
                local fall = math.clamp(-(camState.lastVelY or 0) / (60 * S), 0.15, 2.0)
                camState.landingVel -= 5.4 * fall
                camState.fovKick = math.min(12, camState.fovKick + 1.4 * fall)
                VFX.groundPuff(root.Position - Vector3.new(0, 2.8, 0), Color3.fromRGB(160, 200, 230), 0.8 + fall * 0.5)
            end
            camState.wasAirborne = airborne
            camState.lastVelY = vel.Y
        end
    end

    -- 다이나믹 크로스헤어: 사격·슬라이드·점프 시 벌어지고 멈추면 쫀득하게 조여든다
    local crossTarget = 6 + VM.kick * 15 + camState.sprintT * 4 + camState.slideT * 4
        + (player:GetAttribute(ATTRS.Reloading) == true and 12 or 0) + ((camState.wasAirborne and 6) or 0) - VM.adsT * 4
    camState.crossGap += (crossTarget - camState.crossGap) * math.min(1, dt * 15)

    -- 화면 플래시 · 콤보 배지 감쇠
    hitFlash = math.max(0, hitFlash - dt * 5.5)
    if hitFlash > 0.01 then
        hitFlashOverlay.BackgroundTransparency = 1 - hitFlash * 0.22
    else
        hitFlashOverlay.BackgroundTransparency = 1
    end
    if comboCount > 0 and nowT > comboUntil then
        comboCount = 0
        comboBadge.Visible = false
    end
    if comboPop > 0 then
        comboPop = math.max(0, comboPop - dt * 4.5)
        local sc = 1 + comboPop * 0.35
        comboBadge.Size = UDim2.fromOffset(math.floor(210 * sc), math.floor(52 * sc))
    end
    if comboCount >= 2 then
        comboBadge.Visible = true
        comboLabel.Text = string.format("×%d  콤보", comboCount)
    end

    -- 슬라이드 쿨다운 HUD
    if slideHud then
        local readyAt = player:GetAttribute(ATTRS.SlideReady)
        local nowS = Workspace:GetServerTimeNow()
        if player:GetAttribute(ATTRS.Sliding) == true then
            slideHud.Text = "슬라이드 중!  (재입력 = 캔슬 · 점프 = 슬라이드 점프)"
            slideHud.TextColor3 = Color3.fromRGB(120, 235, 255)
        elseif readyAt and nowS < readyAt then
            slideHud.Text = string.format("슬라이드 재사용 %.1f초", math.max(0, readyAt - nowS))
            slideHud.TextColor3 = Color3.fromRGB(170, 195, 215)
        else
            slideHud.Text = touchMode and "슬라이드 준비 완료" or "슬라이드 [C / Ctrl] 준비 완료"
            slideHud.TextColor3 = Color3.fromRGB(120, 255, 170)
        end
        if touchButtons.slide then
            touchButtons.slide.BackgroundColor3 = (player:GetAttribute(ATTRS.Sliding) == true) and Color3.fromRGB(24, 110, 140)
                or ((readyAt and nowS < readyAt) and Color3.fromRGB(44, 48, 58) or Color3.fromRGB(12, 20, 36))
        end
    end

    VFX.update(dt)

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
-- 로블록스 기본 Classic 카메라 · 줌 0.5(1인칭)~28(3인칭) studs — 이동/점프/핀치 줌은 기본 조작 그대로
player.CameraMode = Enum.CameraMode.Classic
player.CameraMinZoomDistance = GameConfig.CAMERA.MIN_ZOOM
player.CameraMaxZoomDistance = GameConfig.CAMERA.MAX_ZOOM
RunService:BindToRenderStep("SF_ViewModel", Enum.RenderPriority.Camera.Value + 1, onRender)

-- ════════════════════════════════════════════════════════════════════════════
--  v7.52 전체 이식 추가분 — 프로필 칩(코인·레벨·XP) · 모드별 HUD · 배너/결과창
--  (ProfileSync · ModeState · ModeEvent 를 받아 그린다. 상점·스토리 선택 등은 UIController)
-- ════════════════════════════════════════════════════════════════════════════
local profileChip = makeLabel(screenGui, "ProfileChip", "", {
    size = 15, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(430, 22),
    pos = touchMode and UDim2.new(1, -446, 0, 21) or UDim2.new(0, 18, 1, -122),
    xAlign = touchMode and Enum.TextXAlignment.Right or Enum.TextXAlignment.Left, color = Color3.fromRGB(255, 224, 150),
})

local modeHud = Instance.new("Frame")
modeHud.Name = "ModeHud"
modeHud.AnchorPoint = Vector2.new(0.5, 0)
modeHud.Position = UDim2.new(0.5, 0, 0, 44)
modeHud.Size = UDim2.fromOffset(380, 52)
modeHud.BackgroundColor3 = Color3.fromRGB(6, 12, 20)
modeHud.BackgroundTransparency = 0.35
modeHud.BorderSizePixel = 0
modeHud.Visible = false
modeHud.ZIndex = 4
modeHud.Parent = screenGui
local modeHudCorner = Instance.new("UICorner")
modeHudCorner.CornerRadius = UDim.new(0, 10)
modeHudCorner.Parent = modeHud
local modeTitle = makeLabel(modeHud, "ModeTitle", "", { size = 17, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -16, 0, 22), pos = UDim2.fromOffset(8, 4), xAlign = Enum.TextXAlignment.Center, zindex = 5 })
local modeSub = makeLabel(modeHud, "ModeSub", "", { size = 14, font = Enum.Font.GothamBold, sz = UDim2.new(1, -16, 0, 20), pos = UDim2.fromOffset(8, 26), xAlign = Enum.TextXAlignment.Center, color = Color3.fromRGB(170, 215, 240), zindex = 5 })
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
    require(script.Parent.ButtonStyle).action(b, Color3.fromRGB(200, 232, 255), 10)
    return b
end
local rpLeave = makeRpButton("RpLeave", "대기실로", 15, Color3.fromRGB(255, 70, 100))
local rpAgain = makeRpButton("RpAgain", "다시 하기", 225, Color3.fromRGB(24, 110, 150))

-- ── v7.52 퀄리티 업그레이드 HUD: 히트 플래시 · 콤보 배지 · 슬라이드 쿨다운 · VIP 태그 · PvE 9 R$ 부활 창 ──
hitFlashOverlay = Instance.new("Frame")
hitFlashOverlay.Name = "HitFlashOverlay"
hitFlashOverlay.Size = UDim2.fromScale(1, 1)
hitFlashOverlay.BackgroundColor3 = Color3.fromRGB(255, 240, 220)
hitFlashOverlay.BackgroundTransparency = 1
hitFlashOverlay.BorderSizePixel = 0
hitFlashOverlay.ZIndex = 1
hitFlashOverlay.Parent = screenGui

comboBadge = Instance.new("Frame")
comboBadge.Name = "ComboBadge"
comboBadge.AnchorPoint = Vector2.new(0.5, 0)
comboBadge.Position = UDim2.new(0.5, 0, 0, 128)
comboBadge.Size = UDim2.fromOffset(210, 52)
comboBadge.BackgroundColor3 = Color3.fromRGB(18, 26, 40)
comboBadge.BackgroundTransparency = 0.18
comboBadge.BorderSizePixel = 0
comboBadge.Visible = false
comboBadge.ZIndex = 7
comboBadge.Parent = screenGui
local comboCorner = Instance.new("UICorner")
comboCorner.CornerRadius = UDim.new(1, 0)
comboCorner.Parent = comboBadge
local comboStroke = Instance.new("UIStroke")
comboStroke.Color = Color3.fromRGB(255, 207, 92)
comboStroke.Thickness = 2
comboStroke.Parent = comboBadge
comboLabel = makeLabel(comboBadge, "ComboText", "", {
    size = 26, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
    sz = UDim2.fromScale(1, 1), color = Color3.fromRGB(255, 224, 140), zindex = 8,
})

slideHud = makeLabel(screenGui, "SlideHud", "", {
    size = 15, font = Enum.Font.GothamBold, sz = UDim2.fromOffset(360, 22), pos = UDim2.new(0, 18, 1, -94),
    color = Color3.fromRGB(170, 200, 220),
})
slideHud.Visible = not touchMode -- the slide button shows the same state

local vipBadge = Instance.new("Frame")
vipBadge.Name = "VipBadge"
vipBadge.Size = UDim2.fromOffset(58, 24)
vipBadge.Position = touchMode and UDim2.fromOffset(100, 62) or UDim2.new(0, 266, 1, -68)
vipBadge.BackgroundColor3 = Color3.fromRGB(255, 194, 61)
vipBadge.BorderSizePixel = 0
vipBadge.Visible = false
vipBadge.ZIndex = 3
vipBadge.Parent = screenGui
local vipCorner = Instance.new("UICorner")
vipCorner.CornerRadius = UDim.new(0, 6)
vipCorner.Parent = vipBadge
local vipGrad = Instance.new("UIGradient")
vipGrad.Color = ColorSequence.new(Color3.fromRGB(255, 214, 92), Color3.fromRGB(56, 232, 255))
vipGrad.Parent = vipBadge
makeLabel(vipBadge, "VipText", "VIP", {
    size = 14, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center,
    sz = UDim2.fromScale(1, 1), color = Color3.fromRGB(20, 18, 6), stroke = 1, zindex = 4,
})

-- PvE 전용 9 R$ 즉시 부활 창 (서버 ModeState.dead + canRevive 일 때만 표시 — 배틀·공터·사격장에서는 절대 안 뜬다)
local revivePanel = Instance.new("Frame")
revivePanel.Name = "RevivePanel"
revivePanel.AnchorPoint = Vector2.new(0.5, 0.5)
revivePanel.Position = UDim2.fromScale(0.5, 0.56)
revivePanel.Size = UDim2.fromOffset(460, 210)
revivePanel.BackgroundColor3 = Color3.fromRGB(10, 18, 28)
revivePanel.BackgroundTransparency = 0.06
revivePanel.BorderSizePixel = 0
revivePanel.Visible = false
revivePanel.ZIndex = 30
revivePanel.Parent = screenGui
local rvCorner = Instance.new("UICorner")
rvCorner.CornerRadius = UDim.new(0, 16)
rvCorner.Parent = revivePanel
local rvStroke = Instance.new("UIStroke")
rvStroke.Color = Color3.fromRGB(255, 90, 110)
rvStroke.Thickness = 2
rvStroke.Parent = revivePanel
makeLabel(revivePanel, "ReviveTitle", "쓰러졌습니다", {
    size = 24, font = Enum.Font.GothamBlack, xAlign = Enum.TextXAlignment.Center, sz = UDim2.new(1, -20, 0, 34), pos = UDim2.fromOffset(10, 14), color = Color3.fromRGB(255, 226, 226), zindex = 31,
})
local reviveSub = makeLabel(revivePanel, "ReviveSub", "", {
    size = 13, font = Enum.Font.GothamBold, xAlign = Enum.TextXAlignment.Center, yAlign = Enum.TextYAlignment.Center, wrap = true,
    sz = UDim2.new(1, -40, 0, 36), pos = UDim2.fromOffset(20, 50), color = Color3.fromRGB(180, 208, 228), zindex = 31,
})
local reviveBtn = Instance.new("TextButton")
reviveBtn.Name = "ReviveBtn"
reviveBtn.Text = "9 R$ 즉시 부활 (체력 100% + 무적)"
reviveBtn.Font = Enum.Font.GothamBlack
reviveBtn.TextSize = 18
reviveBtn.TextColor3 = Color3.fromRGB(255, 245, 235)
reviveBtn.BackgroundColor3 = Color3.fromRGB(36, 150, 90)
reviveBtn.BorderSizePixel = 0
reviveBtn.Size = UDim2.fromOffset(420, 50)
reviveBtn.Position = UDim2.fromOffset(20, 96)
reviveBtn.ZIndex = 31
reviveBtn.Parent = revivePanel
local rvBtnCorner = Instance.new("UICorner")
rvBtnCorner.CornerRadius = UDim.new(0, 12)
rvBtnCorner.Parent = reviveBtn
local revivePriceLabel = makeLabel(revivePanel, "RevivePrice", "제안가 9 Robux · PvE 전용 (AI 대전 · 서바이벌 · 스토리)", {
    size = 12, sz = UDim2.new(1, -20, 0, 18), pos = UDim2.fromOffset(10, 148), xAlign = Enum.TextXAlignment.Center, color = Color3.fromRGB(255, 214, 130), zindex = 31,
})
local giveUpBtn = Instance.new("TextButton")
giveUpBtn.Name = "GiveUpBtn"
giveUpBtn.Text = "포기하고 나가기"
giveUpBtn.Font = Enum.Font.GothamBold
giveUpBtn.TextSize = 14
giveUpBtn.TextColor3 = Color3.fromRGB(230, 200, 205)
giveUpBtn.BackgroundColor3 = Color3.fromRGB(70, 34, 44)
giveUpBtn.BorderSizePixel = 0
giveUpBtn.Size = UDim2.fromOffset(200, 32)
giveUpBtn.Position = UDim2.new(0.5, -100, 0, 170)
giveUpBtn.ZIndex = 31
giveUpBtn.Parent = revivePanel
local rvGiveCorner = Instance.new("UICorner")
rvGiveCorner.CornerRadius = UDim.new(0, 8)
rvGiveCorner.Parent = giveUpBtn
require(script.Parent.ButtonStyle).action(reviveBtn, Color3.fromRGB(140, 255, 190), 12)
require(script.Parent.ButtonStyle).action(giveUpBtn, Color3.fromRGB(255, 140, 150), 8)

reviveBtn.Activated:Connect(function()
    if not modeState or modeState.dead ~= true then return end
    local pid = tonumber(modeState.reviveProductId) or 0
    if pid <= 0 then
        -- 출시 전: MarketplaceService 를 부르지 않고 안내만 (오류 없음)
        setToast(ShopBM.unlinkedText(ShopBM.getProduct(ShopBM.REVIVE_KEY)), "bad")
        return
    end
    local ok = pcall(function()
        MarketplaceService:PromptProductPurchase(player, pid)
    end)
    if not ok then setToast("구매 창을 열지 못했습니다", "bad") end
end)
giveUpBtn.Activated:Connect(function()
    revivePanel.Visible = false
    remotes[Remotes.LeaveMode]:FireServer("giveup")
end)

remotes[Remotes.VFX].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" then return end
    if ev.kind == "slidejump" then
        camState.fovKick = math.min(16, camState.fovKick + 7)
        camState.punch = math.clamp(camState.punch + 0.55, 0, 1.4)
        camState.landingVel += 1.5
    elseif ev.kind == "slidecancel" then
        camState.fovKick = math.min(14, camState.fovKick + 3)
    elseif ev.kind == "revive" then
        camState.punch = 0.8
        camState.fovKick = 6
    elseif ev.kind == "tracer" then
        -- 판정은 서버가 눈 위치에서 하고, 보이는 궤적만 총구(3인칭은 오른손)에서 시작한다
        local mz = VM.muzzles[#VM.muzzles]
        local hand = localCharacter and (localCharacter:FindFirstChild("RightHand") or localCharacter:FindFirstChild("Right Arm"))
        if VM.shown and mz and mz.part.Parent then
            ev.from = mz.part.Position
        elseif hand then
            ev.from = hand.Position
        end
    end
    VFX.handle(ev)
    if ev.kind == "explosion" then
        Sfx.playAt("explosion", ev.pos)
    elseif ev.kind == "death" and (ev.scale or 1) > 1 then
        Sfx.playAt("explosion", ev.pos, 1.2, 0.8)
    elseif ev.kind == "revive" then
        Sfx.play("levelUp")
    end
end)

remotes[Remotes.PassSync].OnClientEvent:Connect(function(info)
    if type(info) ~= "table" then return end
    passes = type(info.passes) == "table" and info.passes or {}
    vipBadge.Visible = passes.VIP == true -- 금/시안 VIP 태그
end)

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
        title = string.format("배틀 · %s · %s", Modes.mapById(st.mapId).name, diffLabel)
        sub = string.format("웨이브 %d   ·   처치 %d   ·   ◆ %d", math.max(1, st.wave or 1), st.kills or 0, st.gold or 0)
    elseif base == "survival" then
        local t = math.floor(st.survT or 0)
        title = string.format("서바이벌 · 위험도 %d · %s", st.risk or 1, diffLabel)
        sub = string.format("%d:%02d   ·   처치 %d   ·   목숨 %d   ·   ◆ %d", math.floor(t / 60), t % 60, st.kills or 0, st.lives or 0, st.gold or 0)
    elseif base == "tutorial" then
        title = "튜토리얼 · 훈련장"
        sub = st.waveState == "idle" and "조작 익히기" or string.format("처치 %d / %d", st.kills or 0, GameConfig.TUTORIAL.ENEMIES)
    elseif base == "bot_duel" then
        local t = math.floor(st.timeLeft or 0)
        title = string.format("AI 대전 · %s · %s", tostring(st.duelOpt or "1v1"), diffLabel)
        sub = string.format("킬 %d / %d   ·   남은 시간 %d:%02d", st.kills or 0, st.target or 10, math.floor(t / 60), t % 60)
    elseif base == "range" then
        local t = math.floor(st.timeLeft or 0)
        title = string.format("사격장 · %s", diffLabel)
        sub = string.format("%d:%02d   ·   점수 %d   ·   명중 %d", math.floor(t / 60), t % 60, st.score or 0, st.hits or 0)
    elseif base == "story" then
        title = string.format("%s · %d-%d", (StoryData.planet(st.pIdx or 0) or { nameKo = "스토리" }).nameKo, (st.pIdx or 0) + 1, st.stage or 1)
        sub = string.format("웨이브 %d/%d   ·   처치 %d   ·   ◆ %d", math.max(1, st.wave or 1), math.max(1, st.waves or 1), st.kills or 0, st.gold or 0)
    else
        title = (Modes.playMode(st.mode) or { label = tostring(st.mode or "") }).label
        sub = string.format("처치 %d · 보상 0", st.kills or 0)
    end
    modeTitle.Text = title
    modeSub.Text = sub
    if st.boss and st.boss.maxHp and st.boss.maxHp > 0 then
        modeHud.Size = UDim2.fromOffset(380, 74)
        bossBarBg.Visible = true
        bossName.Visible = true
        bossBarFill.Size = UDim2.fromScale(math.clamp((st.boss.hp or 0) / st.boss.maxHp, 0, 1), 1)
        bossName.Text = string.format("%s  %d / %d%s", tostring(st.boss.name or "BOSS"), st.boss.hp or 0, st.boss.maxHp, (st.boss.phase or 1) > 1 and "  ·  PHASE 2" or "")
    else
        modeHud.Size = UDim2.fromOffset(380, 52)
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
    if profile and (snap.level or 1) > (profile.level or 1) then
        Sfx.play("levelUp")
        setToast("레벨 업!  Lv." .. tostring(snap.level), "good")
    end
    if snap.settings then Sfx.setVolumes(snap.settings.bgm, snap.settings.sfx) end
    profile = snap
    isAdmin = snap.isAdmin == true
    VM.sens = snap.settings and tonumber(snap.settings.sens) or 1 -- 설정의 마우스 감도
    settingsShake = (snap.settings and tonumber(snap.settings.shake)) or 1
    adminBadge.Visible = isAdmin
    updateProfileChip()
    buildDrawer()
end)

remotes[Remotes.ModeState].OnClientEvent:Connect(function(st)
    if type(st) ~= "table" then return end
    if st.active == false then
        modeState = nil
        modeHud.Visible = false
        pendingDead = false
        deathOverlay.Visible = false
        revivePanel.Visible = false
        comboCount = 0
        comboBadge.Visible = false
        return
    end
    modeState = st
    pendingDead = st.dead == true
    if pendingDead then
        deathOverlay.Visible = true
        if st.canRevive == true then
            revivePanel.Visible = true
            local price = tonumber(st.revivePrice) or ShopBM.REVIVE_PRICE_ROBUX
            reviveBtn.Text = string.format("%d R$ 즉시 부활 (체력 100%% + 무적)", price)
            reviveSub.Text = "PvE 전용 부활 — AI 대전 · 솔로/다인 서바이벌 · 스토리에서만 사용 가능\n(배틀 · 공용/개인 공터 · 사격장에서는 차단)"
        else
            revivePanel.Visible = false
        end
    else
        revivePanel.Visible = false
        if localHumanoid and localHumanoid.Health > 0 then
            deathOverlay.Visible = false
        end
    end
    updateModeHud()
end)

remotes[Remotes.ModeEvent].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" then return end
    if ev.kind == "banner" then
        showBanner(ev.text, ev.duration)
    elseif ev.kind == "cine" or ev.kind == "drop" then
        ev.color = type(ev.color) == "number" and Color3.fromRGB(bit32.extract(ev.color, 16, 8), bit32.extract(ev.color, 8, 8), bit32.extract(ev.color, 0, 8)) or nil
        if ev.kind == "drop" then
            require(script.Parent:WaitForChild("DropIntro")).play(ev)
        else
            require(script.Parent:WaitForChild("Cinematic")).play(ev)
        end
    elseif ev.kind == "big" then
        showBig(ev.text, ev.duration)
    elseif ev.kind == "p2" then -- 보스 페이즈 2 전용 공격
        if ev.name then showBanner("⚠ " .. tostring(ev.name), 2200) end
        require(script.Parent:WaitForChild("BossPhase2FX")).play(ev, function(k)
            camState.punch = math.clamp(camState.punch + k * settingsShake, 0, 1.4)
        end)
    elseif ev.kind == "final" then -- 10-5 최종 보스 연출
        require(script.Parent:WaitForChild("FinalCineFX")).play(ev, settingsShake)
    elseif ev.kind == "closed" then
        require(script.Parent:WaitForChild("FinalCineFX")).clear()
        resultPanel.Visible = false
    elseif ev.kind == "result" then
        require(script.Parent:WaitForChild("FinalCineFX")).clear()
        revivePanel.Visible = false
        pendingDead = false
        deathOverlay.Visible = false
        Sfx.play("result")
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

remotes[Remotes.Ending].OnClientEvent:Connect(function(ev) -- 스토리 모드를 끝냈을 때의 엔딩 장면
    require(script.Parent:WaitForChild("EndingScene")).handle(ev)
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

-- 1인칭에서는 마우스가 화면 가운데에 묶인다 → 누를 창이 떠 있는 동안에는 풀어 준다 (Modal 버튼)
do
    local holder = Instance.new("ScreenGui") -- HUD 는 게임 선택 창이 뜨면 꺼지므로 따로 둔다
    holder.Name = "SpaceFPS_Mouse"
    holder.ResetOnSpawn = false
    holder.Parent = player.PlayerGui
    local free = Instance.new("TextButton")
    free.Name = "MouseFree"
    free.Text = ""
    free.BackgroundTransparency = 1
    free.Size = UDim2.fromOffset(1, 1)
    free.Modal = true
    free.Visible = false
    free.Parent = holder
    local GuiService = game:GetService("GuiService")
    local ui = player.PlayerGui:WaitForChild("SpaceFPS_UI")
    local root = ui:WaitForChild("Root")
    local windows = { drawer, revivePanel, resultPanel, root:WaitForChild("Panel"), ui:WaitForChild("GameSelect") }
    RunService.Heartbeat:Connect(function()
        local open = false
        for i = 1, #windows do open = open or windows[i].Visible end
        free.Visible = open
        -- 1인칭으로 플레이하는 동안에는 커서를 숨긴다. 누를 것이 떠 있거나 글을 쓰는 중이면 바로 돌아온다
        if not open and not touchMode then
            local story, drop = player.PlayerGui:FindFirstChild("SpaceFPS_Story"), player.PlayerGui:FindFirstChild("SpaceFPS_Drop")
            open = (story and story.Enabled) or (drop and drop.Enabled and drop.SkipDrop.Visible) or player.PlayerGui:FindFirstChild("SpaceFPS_Ending") ~= nil
                or UserInputService:GetFocusedTextBox() ~= nil or GuiService.MenuIsOpen
        end
        UserInputService.MouseIconEnabled = open or touchMode or not camState.viewLocked
    end)
end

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

