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

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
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
local Remotes = require(Shared:WaitForChild("Remotes"))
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
    local s = math.min(vp.X / 1000, vp.Y / 740)
    uiScale.Scale = math.clamp(s, 0.45, 1)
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

local function makeLabel(parent, text, props)
    props = props or {}
    local l = Instance.new("TextLabel")
    l.Name = props.name or "Label"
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
    l.ZIndex = props.zindex or 2
    l.Parent = parent
    if props.corner then corner(l, props.corner) end
    return l
end

local function makeButton(parent, text, props)
    props = props or {}
    local b = Instance.new("TextButton")
    b.Name = props.name or "Button"
    b.Text = text
    b.AutoButtonColor = true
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
    b.ZIndex = props.zindex or 3
    b.Parent = parent
    corner(b, props.radius or 8)
    return b
end

local function clearChildren(parent)
    for _, ch in ipairs(parent:GetChildren()) do
        if ch:IsA("GuiObject") then ch:Destroy() end
    end
end

-- ── 왼쪽 메뉴 버튼 ─────────────────────────────────────────────────────────────
local menuBar = Instance.new("Frame")
menuBar.Name = "MenuBar"
menuBar.BackgroundTransparency = 1
menuBar.Position = UDim2.fromOffset(12, 92)
menuBar.Size = UDim2.fromOffset(104, 420)
menuBar.Parent = root
local menuLayout = Instance.new("UIListLayout")
menuLayout.Padding = UDim.new(0, 6)
menuLayout.SortOrder = Enum.SortOrder.LayoutOrder
menuLayout.Parent = menuBar

local MENU = {
    { id = "shop", label = "상점", color = Color3.fromRGB(60, 42, 18) },
    { id = "wardrobe", label = "옷장", color = Color3.fromRGB(18, 44, 58) },
    { id = "training", label = "훈련", color = Color3.fromRGB(18, 50, 36) },
    { id = "missions", label = "미션", color = Color3.fromRGB(46, 30, 56) },
    { id = "story", label = "스토리", color = Color3.fromRGB(56, 26, 32) },
    { id = "modes", label = "모드", color = Color3.fromRGB(18, 36, 60) },
    { id = "settings", label = "설정", color = Color3.fromRGB(30, 34, 44) },
}

-- ── 패널 프레임 (하나만 열린다) ────────────────────────────────────────────────
local panel = Instance.new("Frame")
panel.Name = "Panel"
panel.AnchorPoint = Vector2.new(0.5, 0.5)
panel.Position = UDim2.fromOffset(0, 0)
panel.Size = UDim2.fromOffset(780, 600)
panel.BackgroundColor3 = PANEL_BG
panel.BackgroundTransparency = 0.06
panel.BorderSizePixel = 0
panel.Visible = false
panel.ZIndex = 10
panel.Parent = root
corner(panel, 16)

local panelTitle = makeLabel(panel, "", { size = 24, font = Enum.Font.GothamBlack, sz = UDim2.new(1, -120, 0, 36), pos = UDim2.fromOffset(20, 12), zindex = 12 })
local panelCoins = makeLabel(panel, "", { size = 16, sz = UDim2.fromOffset(240, 30), pos = UDim2.new(1, -340, 0, 16), xAlign = Enum.TextXAlignment.Right, color = GOLD, zindex = 12 })
local panelClose = makeButton(panel, "✕", { sz = UDim2.fromOffset(40, 40), pos = UDim2.new(1, -52, 0, 10), color = Color3.fromRGB(90, 24, 34), size = 20, zindex = 12 })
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
local function openPanel(id)
    if id == nil or currentPanel == id then
        currentPanel = nil
        panel.Visible = false
        return
    end
    currentPanel = id
    panel.Visible = true
    renderPanel()
end

panelClose.Activated:Connect(function()
    currentPanel = nil
    panel.Visible = false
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
        local r = row(nil, 46)
        makeLabel(r, string.format("%s  ·  %s", def.name, def.tag), { size = 16, sz = UDim2.new(0.36, 0, 0, 22), pos = UDim2.fromOffset(12, 2), zindex = 14 })
        local dps = def.dmg * (def.pellets or 1) * (def.rpm / 60)
        makeLabel(r, string.format("피해 %s ×%d · 연사 %d · 탄창 %d · 재장전 %.2f초 · 초당 %s%s", tostring(def.dmg), def.pellets or 1, def.rpm, def.mag, def.reload, shortNum(dps), def.desc and ("  — " .. def.desc) or ""), {
            size = 13, color = Color3.fromRGB(165, 200, 225), sz = UDim2.new(0.36, 0, 0, 18), pos = UDim2.fromOffset(12, 24), zindex = 14,
        })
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
        makeLabel(r, priceLabel, { size = 15, color = equipped and GREEN or (owned and ACCENT or GOLD), sz = UDim2.fromOffset(110, 30), pos = UDim2.new(1, -250, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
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
    panelFooter.Text = string.format("총 %d종 표시 (WEAPONS 26종 중 어드민 전용 제외, 스토리 4 클리어 비밀 무기 singularity 는 스토리 보상으로만 해금) · 장착은 1/2/Q/휠 또는 [장착] 버튼 · 구매는 즉시 장착되지는 않습니다", #sorted)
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
            size = 13, color = Color3.fromRGB(165, 200, 225), sz = UDim2.new(0.4, 0, 0, 18), pos = UDim2.fromOffset(12, 24), zindex = 14,
        })
        makeLabel(r, string.format("다음: ₵ %s · 파편 %d", shortNum(costC), costF), { size = 15, color = GOLD, sz = UDim2.fromOffset(170, 30), pos = UDim2.new(1, -300, 0, 8), xAlign = Enum.TextXAlignment.Right, zindex = 14 })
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
        panelFooter.Text = "미션 진행도는 실제 플레이와 연결됩니다 (처치·보스·웨이브·사격장·배틀·생존·대전·코인·XP·업그레이드·의상·무기·맵 등) · 슬라이드·점프 킬은 Roblox 에 슬라이드가 없어 이식에서 제외"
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
        unlockedLv and "✓" or "✗",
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
    makeLabel(panelBody, "모드 — 발판(왼쪽 통로 x=-12.0) 또는 여기서 입장", { size = 15, color = ACCENT, sz = UDim2.new(1, 0, 0, 24), order = -10 })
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
    panelFooter.Text = "발판으로도 입장됩니다 · 대기실 서쪽 x=-12.0 통로에 모드 발판 6개! · 북쪽 벽에 상점·옷장·미션보드·순위표 부스"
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
    local quality = profile and profile.settings and profile.settings.quality or "high"
    local rq = row(nil, 46)
    makeLabel(rq, "그래픽 품질", { size = 16, sz = UDim2.new(0.45, 0, 0, 30), pos = UDim2.fromOffset(12, 8), zindex = 14 })
    local qBtn = makeButton(rq, quality == "high" and "높음 (high)" or (quality == "medium" and "중간 (medium)" or "낮음 (low) · 저사양"), { sz = UDim2.fromOffset(220, 32), pos = UDim2.new(1, -300, 0, 7), zindex = 14, color = Color3.fromRGB(22, 96, 130) })
    qBtn.Activated:Connect(function()
        local nextQ = quality == "high" and "medium" or (quality == "medium" and "low" or "high")
        quality = nextQ
        if profile and profile.settings then profile.settings.quality = nextQ end
        remotes[Remotes.SetSettings]:FireServer({ quality = nextQ })
        renderPanel()
    end)
    makeLabel(panelBody, "계정 — 로블록스 계정으로 자동 로그인됩니다 (로그인 UI 없음)\n표시 이름: " .. player.DisplayName .. " · @@" .. player.Name .. " · UserId " .. tostring(player.UserId)
        .. (GameConfig.isAdmin(player) and "  ·  어드민 (ADMIN 배지 · sovereign · 어드민 갑옷 최대 HP +120 · 공용 제한 면제)" or ""), {
        size = 14, color = GameConfig.isAdmin(player) and GOLD or Color3.fromRGB(170, 205, 230), sz = UDim2.new(1, 0, 0, 60), wrap = true,
    })
    makeLabel(panelBody, "PC 키 안내 — 좌클릭 사격 · 우클릭 조준(줌) · R 재장전 · 1/2/Q/마우스휠 무기 교체 · B 무기 목록 · 이동 WASD · 점프 Space\n터치 — 오른쪽 버튼(발사·재장전·점프·무기) · 왼쪽 메뉴 버튼으로 상점·미션·모드·설정\n음량 설정은 화면에 표시만 되고, 사운드 파일은 Roblox 에 직접 업로드해 연결해야 들립니다 (README 참고)", {
        size = 14, color = Color3.fromRGB(200, 222, 238), sz = UDim2.new(1, 0, 0, 80), wrap = true,
    })
end

-- 패널 렌더 ───────────────────────────────────────────────────────────────────
renderPanel = function()
    if not currentPanel then return end
    clearChildren(panelBody)
    clearChildren(panelTabs)
    refreshHeader()
    local titles = { shop = "상점", wardrobe = "옷장", training = "총 훈련 · 강화 · 한계돌파", missions = "출석 · 일일 / 주간 미션", story = "스토리 — 4부작 125스테이지", modes = "모드 · 맵 · 난이도", settings = "설정" }
    panelTitle.Text = titles[currentPanel] or ""
    panelFooter.Text = ""
    if currentPanel == "shop" then
        setTabs({ { id = "weapons", label = "총 26종", width = 130 }, { id = "outfits", label = "의상 73벌", width = 130 } }, shopTab, function(id) shopTab = id; renderPanel() end)
        if shopTab == "weapons" then
            renderShopWeapons()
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
            { id = "attendance", label = "7일 출석", width = 120 },
            { id = "daily", label = "일일 미션 3", width = 130 },
            { id = "weekly", label = "주간 미션 2", width = 130 },
        }, missionsTab, function(id) missionsTab = id; renderPanel() end)
        renderMissions()
    elseif currentPanel == "story" then
        renderStory()
    elseif currentPanel == "modes" then
        renderModes()
    elseif currentPanel == "settings" then
        renderSettings()
    end
end

-- ── 메뉴 버튼 생성 ─────────────────────────────────────────────────────────────
local function buildMenu()
    clearChildren(menuBar)
    for i, m in ipairs(MENU) do
        local b = makeButton(menuBar, m.label, { sz = UDim2.fromOffset(104, 36), color = m.color, size = 16, order = i })
        b.Activated:Connect(function()
            openPanel(m.id)
        end)
    end
    if modeState and modeState.active then
        local leave = makeButton(menuBar, "나가기", { sz = UDim2.fromOffset(104, 36), color = Color3.fromRGB(110, 28, 42), size = 16, order = 20 })
        leave.Activated:Connect(function()
            remotes[Remotes.LeaveMode]:FireServer()
        end)
    end
end
buildMenu()

-- 모드 안에서 쓰는 인게임 업그레이드 버튼 (◆ 에너지 — 50 + ⌊레벨/25⌋×25)
local upgradeBar = Instance.new("Frame")
upgradeBar.Name = "UpgradeBar"
upgradeBar.BackgroundTransparency = 1
upgradeBar.AnchorPoint = Vector2.new(0.5, 1)
upgradeBar.Position = UDim2.new(0.5, 0, 1, -18)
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
        gunBtn.Text = string.format("총 강화 ◆%d (피해 +18%%)", cost)
        hpBtn.Text = string.format("체력 강화 ◆%d (최대HP +30)", cost)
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
end)

remotes[Remotes.ModeState].OnClientEvent:Connect(function(st)
    if type(st) ~= "table" then return end
    modeState = st.active == false and nil or st
    buildMenu()
    refreshUpgradeBar()
end)

remotes[Remotes.UiEvent].OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" or type(ev.panel) ~= "string" then return end
    if currentPanel == ev.panel then
        currentPanel = nil
        panel.Visible = false
    else
        currentPanel = ev.panel
        panel.Visible = true
        renderPanel()
    end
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
    elseif inp.KeyCode == Enum.KeyCode.Escape and currentPanel then
        currentPanel = nil
        panel.Visible = false
    end
end)

-- 프로필 요청용: 시작할 때 한 번 동기화를 위해 속성 대기 (DataService 가 접속 시 보내 준다)
print("[UIController] 준비 완료 — 로그인 UI 없음 · 메뉴 " .. tostring(#MENU) .. "개")
