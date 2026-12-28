--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — UpgradeCards (ModuleScript, Client)
--  전투 중 왼쪽에 뜨는 강화 카드 2장: 총 업그레이드 · 체력 업그레이드 (원본 #upgradeBar .upBtn)
--    UpgradeCards.new(parent, touch, onBuy) → { frame, update(cost, gold, gunLv, hpLv) }
--    살 수 있으면 민트빛 테두리, 모자라면 어둡게 + 눌렀을 때 흔들림, 산 순간 번쩍임
-- ============================================================================
local TweenService = game:GetService("TweenService")

local GameConfig = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("GameConfig"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))
local UP = GameConfig.UPGRADE

local MINT, AMBER, LACK = Color3.fromRGB(77, 255, 158), Color3.fromRGB(255, 201, 82), Color3.fromRGB(255, 127, 156)
local KINDS = {
    { id = "gun", key = "3", title = "총 업그레이드", icon = "gunup", color = Color3.fromRGB(56, 232, 255), ink = Color3.fromRGB(170, 236, 255),
        fx = function(lv) return string.format("피해 +%d%%", math.floor(lv * UP.GUN_DMG_PER_LV * 100 + 0.5)) end },
    { id = "hp", key = "4", title = "체력 업그레이드", icon = "heart", color = Color3.fromRGB(255, 61, 127), ink = Color3.fromRGB(255, 158, 190),
        fx = function() return "최대 HP +" .. UP.HP_ADD end },
}
local W, H = 212, 78

local UpgradeCards = {}

local function make(class, props, parent)
    local o = Instance.new(class)
    for k, v in pairs(props) do o[k] = v end
    o.Parent = parent
    return o
end
local function play(o, sec, props, style)
    TweenService:Create(o, TweenInfo.new(sec, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props):Play()
end

local function card(parent, info, order, touch, onBuy)
    local b = make("TextButton", { Name = info.id == "gun" and "GunUp" or "HpUp", Text = "", LayoutOrder = order, Size = UDim2.fromOffset(W, H), ZIndex = 9 }, parent)
    local edge = ButtonStyle.glass(b, info.color, UDim.new(0, 15))
    b.ClipsDescendants = true
    local stripe = make("Frame", { Name = "Stripe", Size = UDim2.new(0, 4, 1, 0), BackgroundColor3 = info.color, BorderSizePixel = 0, ZIndex = 10 }, b)
    make("UIGradient", { Rotation = 90, Transparency = NumberSequence.new(0, 0.85) }, stripe)

    -- 아이콘 칸: 빛나는 바탕 위의 도형
    local tile = make("Frame", { Name = "Tile", Position = UDim2.fromOffset(13, 12), Size = UDim2.fromOffset(54, 54), BackgroundColor3 = info.color, BackgroundTransparency = 0.72, BorderSizePixel = 0, ZIndex = 10 }, b)
    make("UICorner", { CornerRadius = UDim.new(0, 13) }, tile)
    make("UIGradient", { Rotation = 60, Transparency = NumberSequence.new(0, 0.7) }, tile)
    make("UIStroke", { Color = info.color, Thickness = 1.4, Transparency = 0.35 }, tile)
    local icon = ButtonStyle.icon(tile, info.icon, 38, info.ink, 11)
    icon.Position = UDim2.fromScale(0.5, 0.5)
    local pop = make("UIScale", {}, icon)

    local function label(name, x, y, w, h, size, font, color, align)
        return make("TextLabel", { Name = name, BackgroundTransparency = 1, Position = UDim2.fromOffset(x, y), Size = UDim2.fromOffset(w, h), Font = font, TextSize = size,
            TextColor3 = color, TextXAlignment = align or Enum.TextXAlignment.Left, Text = "", ZIndex = 11 }, b)
    end
    label("Title", 77, 9, 110, 18, 14, Enum.Font.GothamBlack, Color3.fromRGB(236, 247, 255)).Text = info.title
    local lvText = label("Level", 77, 29, 60, 18, 14, Enum.Font.GothamBlack, info.ink)
    local fxText = label("Effect", 122, 30, 80, 16, 12, Enum.Font.GothamBold, Color3.fromRGB(160, 194, 222), Enum.TextXAlignment.Right)
    local costText = label("Cost", 77, 49, 80, 20, 17, Enum.Font.GothamBlack, AMBER)
    if not touch then
        local key = label("Key", W - 32, 9, 20, 18, 12, Enum.Font.GothamBlack, Color3.fromRGB(11, 26, 36), Enum.TextXAlignment.Center)
        key.Text, key.BackgroundTransparency, key.BackgroundColor3 = info.key, 0, info.ink
        make("UICorner", { CornerRadius = UDim.new(0, 5) }, key)
    end
    local flash = make("Frame", { Name = "Flash", Size = UDim2.fromScale(1, 1), BackgroundColor3 = MINT, BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 12 }, b)
    make("UICorner", { CornerRadius = UDim.new(0, 15) }, flash)
    local dim = make("Frame", { Name = "Dim", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(5, 9, 16), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 12 }, b)
    make("UICorner", { CornerRadius = UDim.new(0, 15) }, dim)

    local can, level = nil, nil
    local self = {}
    function self.press()
        if can then
            onBuy(info.id)
            return
        end
        costText.TextColor3 = Color3.new(1, 1, 1)
        play(costText, 0.35, { TextColor3 = LACK })
        for i = 0, 5 do -- 모자라면 도리질
            task.delay(i * 0.045, function() tile.Position = UDim2.fromOffset(13 + (i == 5 and 0 or (i % 2 == 0 and 3 or -3)), 12) end)
        end
    end
    function self.update(cost, gold, lv)
        lvText.Text = "Lv." .. lv
        fxText.Text = info.fx(lv)
        costText.Text = "◆ " .. cost
        if level and lv > level then
            flash.BackgroundTransparency = 0.35
            play(flash, 0.5, { BackgroundTransparency = 1 })
            pop.Scale = 1.5
            play(pop, 0.45, { Scale = 1 }, Enum.EasingStyle.Back)
        end
        level = lv
        local now = gold >= cost
        if now == can then return end
        can = now
        edge.Color = now and MINT or info.color
        costText.TextColor3 = now and AMBER or LACK
        play(dim, 0.2, { BackgroundTransparency = now and 1 or 0.55 })
    end
    b.Activated:Connect(self.press)
    return self
end

function UpgradeCards.new(parent, touch, onBuy)
    local frame = make("Frame", { Name = "UpgradeBar", BackgroundTransparency = 1, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 14, 0.5, 0), Size = UDim2.fromOffset(W, H * 2 + 10), Visible = false, ZIndex = 8 }, parent)
    make("UIListLayout", { Padding = UDim.new(0, 10), SortOrder = Enum.SortOrder.LayoutOrder }, frame)
    local gun, hp = card(frame, KINDS[1], 1, touch, onBuy), card(frame, KINDS[2], 2, touch, onBuy)
    return {
        frame = frame,
        press = function(id) (id == "gun" and gun or hp).press() end,
        update = function(cost, gold, gunLv, hpLv)
            gun.update(cost, gold, gunLv)
            hp.update(cost, gold, hpLv)
        end,
    }
end

return UpgradeCards