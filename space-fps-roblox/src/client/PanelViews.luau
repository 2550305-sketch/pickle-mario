--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — PanelViews (ModuleScript, Client)
--  설정(조작 · 소리와 화면 · 장비 프리셋 · 안내) · 총 훈련 · Robux 화면 + 무기 능력치 막대
--    각 함수(ui, ctx) 는 아래쪽 안내 글을 돌려준다. ui = { body, label, button } · ctx 는 UIController 가 채운다
-- ============================================================================
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Weapons = require(Shared:WaitForChild("Weapons"))
local Outfits = require(Shared:WaitForChild("Outfits"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local ItemPreview = require(script.Parent:WaitForChild("ItemPreview"))
local Kit = require(script.Parent:WaitForChild("RewardViews")).kit
local make, round, vec, card, gauge, coin = Kit.make, Kit.round, Kit.vec, Kit.card, Kit.gauge, Kit.coin

local PanelViews = { settingsTab = "control" }
PanelViews.SETTINGS_TABS = {
    { id = "control", label = "조작", width = 110 },
    { id = "sound", label = "소리 · 화면", width = 130 },
    { id = "loadout", label = "장비 프리셋", width = 130 },
    { id = "guide", label = "키 안내 · 계정", width = 140 },
}
local GOLD, GREEN, CYAN, PINK = Color3.fromRGB(255, 207, 92), Color3.fromRGB(84, 240, 160), Color3.fromRGB(56, 232, 255), Color3.fromRGB(255, 120, 190)
local MUTED, WHITE, NAVY = Color3.fromRGB(150, 178, 204), Color3.new(1, 1, 1), Color3.fromRGB(24, 40, 62)
local BLACK = Enum.Font.GothamBlack

-- 둥근 표식 (기호 하나)
local function disc(parent, text, color, x, y, px)
    local f = make("Frame", { Name = "Icon", AnchorPoint = Vector2.new(0.5, 0.5), Position = vec(x, y), Size = vec(px, px), BackgroundColor3 = color:Lerp(Color3.new(), 0.72), BorderSizePixel = 0, ZIndex = 15 }, parent)
    round(f, UDim.new(1, 0))
    make("UIStroke", { Color = color, Thickness = 2 }, f)
    make("TextLabel", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = BLACK, Text = text, TextSize = math.floor(px * (utf8.len(text) > 1 and 0.34 or 0.5)), TextColor3 = color, ZIndex = 16 }, f)
    return f
end

-- ── 설정 ─────────────────────────────────────────────────────────────────────
local function toggleCard(ui, ctx, y, h, icon, title, note, key)
    local value = ctx.settings[key]
    local on = value == true or (value == nil and key == "lobbyFloat")
    local color = on and GREEN or MUTED
    local f = card(ui.body, "Set_" .. key, UDim2.new(1, 0, 0, h), nil, NAVY, color, y)
    disc(f, icon, color, 48, h / 2, 56)
    ui.label(f, title, { size = 19, font = BLACK, sz = UDim2.new(1, -250, 0, 26), pos = vec(92, h / 2 - 30), zindex = 15 })
    ui.label(f, note, { size = 14, color = MUTED, sz = UDim2.new(1, -230, 0, 36), pos = vec(92, h / 2 - 4), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 15 })
    local b = ui.button(f, on and "켬" or "끔", { name = "Toggle_" .. key, sz = vec(104, 42), pos = UDim2.new(1, -122, 0.5, -21), radius = 21, size = 16, zindex = 15,
        color = on and Color3.fromRGB(18, 128, 112) or Color3.fromRGB(44, 52, 66), textColor = on and WHITE or Color3.fromRGB(160, 176, 194) })
    b.TextXAlignment = on and Enum.TextXAlignment.Left or Enum.TextXAlignment.Right
    make("UIPadding", { PaddingLeft = UDim.new(0, 20), PaddingRight = UDim.new(0, 20) }, b)
    local knob = make("Frame", { Name = "Knob", AnchorPoint = Vector2.new(0.5, 0.5), Size = vec(30, 30), Position = UDim2.new(on and 1 or 0, 0, 0.5, 0), BackgroundColor3 = on and Color3.fromRGB(214, 255, 244) or Color3.fromRGB(128, 142, 160), BorderSizePixel = 0, ZIndex = 17 }, b)
    round(knob, UDim.new(1, 0))
    b.Activated:Connect(function() ctx.set(key, not on) ctx.rerender() end)
end

-- 끌어서 맞추는 막대 + 좌우 미세 조절 버튼. 서버에는 손을 뗄 때 한 번만 보낸다
local function sliderCard(ui, ctx, order, h, icon, color, title, note, key, minV, maxV, step, fmt)
    local value = math.clamp(tonumber(ctx.settings[key]) or minV, minV, maxV)
    local f = card(ui.body, "Set_" .. key, UDim2.new(1, 0, 0, h), nil, NAVY, color, order)
    disc(f, icon, color, 48, h / 2, 56)
    ui.label(f, title, { size = 19, font = BLACK, sz = UDim2.new(1, -240, 0, 26), pos = vec(92, h / 2 - 40), zindex = 15 })
    ui.label(f, note, { size = 13, color = MUTED, sz = UDim2.new(1, -240, 0, 18), pos = vec(92, h / 2 - 15), zindex = 15 })
    local val = ui.label(f, "", { name = "Value", size = 22, font = BLACK, color = color, sz = vec(120, 30), pos = UDim2.new(1, -138, 0, h / 2 - 38), xAlign = Enum.TextXAlignment.Right, zindex = 15 })
    local track = make("TextButton", { Name = "Track_" .. key, Text = "", AutoButtonColor = false, BackgroundTransparency = 1, Position = vec(134, h / 2 + 6), Size = UDim2.new(1, -194, 0, 34), ZIndex = 16 }, f)
    local line = make("Frame", { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.fromScale(0, 0.5), Size = UDim2.new(1, 0, 0, 10), BackgroundColor3 = Color3.fromRGB(8, 14, 24), BorderSizePixel = 0, ZIndex = 15 }, track)
    round(line, UDim.new(1, 0))
    make("UIStroke", { Color = color, Thickness = 1, Transparency = 0.6 }, line)
    local fill = make("Frame", { Name = "Fill", BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 16 }, line)
    round(fill, UDim.new(1, 0))
    make("UIGradient", { Color = ColorSequence.new(color:Lerp(Color3.new(), 0.45), color) }, fill)
    local knob = make("Frame", { Name = "Knob", AnchorPoint = Vector2.new(0.5, 0.5), Size = vec(22, 22), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 17 }, line)
    round(knob, UDim.new(1, 0))
    make("UIStroke", { Color = color, Thickness = 3 }, knob)
    local function show()
        local r = (value - minV) / (maxV - minV)
        fill.Size, knob.Position = UDim2.fromScale(r, 1), UDim2.fromScale(r, 0.5)
        val.Text = string.format(fmt, value)
    end
    local function put(v) value = math.clamp(math.floor(v / step + 0.5) * step, minV, maxV) show() end
    show()
    for _, s in ipairs({ { "−", 92, 0, -1 }, { "+", -52, 1, 1 } }) do
        local b = ui.button(f, s[1], { name = (s[4] < 0 and "Minus_" or "Plus_") .. key, sz = vec(34, 34), pos = UDim2.new(s[3], s[2], 0, h / 2 + 6), size = 18, zindex = 16 })
        b.Activated:Connect(function() put(value + s[4] * step) ctx.set(key, value) end)
    end
    track.InputBegan:Connect(function(input)
        if input.UserInputType ~= Enum.UserInputType.MouseButton1 and input.UserInputType ~= Enum.UserInputType.Touch then return end
        local touch = input.UserInputType == Enum.UserInputType.Touch
        local function follow(p) put(minV + (maxV - minV) * math.clamp((p.X - track.AbsolutePosition.X) / math.max(1, track.AbsoluteSize.X), 0, 1)) end
        follow(input.Position)
        local move, done
        local function finish()
            move:Disconnect() done:Disconnect()
            ctx.set(key, value)
        end
        move = UserInputService.InputChanged:Connect(function(i)
            if (touch and i == input) or (not touch and i.UserInputType == Enum.UserInputType.MouseMovement) then
                if track.Parent then follow(i.Position) end
            end
        end)
        done = UserInputService.InputEnded:Connect(function(i)
            if i == input or (not touch and i.UserInputType == Enum.UserInputType.MouseButton1) then finish() end
        end)
    end)
end

local KEYS_PC = {
    { "W A S D", "이동" }, { "Shift", "달리기 · 톡 = 고정" }, { "Space", "점프 · 길게 = 우주 유영" }, { "C", "슬라이드" },
    { "좌클릭", "사격" }, { "우클릭", "조준" }, { "R", "재장전" }, { "1 · 2 · X", "무기 교체" },
    { "3 · 4", "총 · 체력 강화" }, { "B", "무기 목록" }, { "M", "게임 선택" }, { "V", "1인칭 · 3인칭" },
}
local KEYS_TOUCH = {
    { "왼쪽 스틱", "이동" }, { "화면 끌기", "시점 돌리기" }, { "점프", "점프 · 길게 = 우주 유영" }, { "▼", "유영 중 내려오기" },
    { "발사", "사격" }, { "조준", "정밀 조준" }, { "재장전", "탄창 교체" }, { "교체", "무기 바꾸기" },
    { "슬라이드", "미끄러지기" }, { "달리기", "달리기 고정" }, { "강화 카드", "총 · 체력 강화" }, { "무기", "무기 목록" },
}

function PanelViews.settings(ui, ctx)
    local tab = PanelViews.settingsTab
    if tab == "control" then
        toggleCard(ui, ctx, 1, 98, "▲", "우주 유영 모드", "점프 길게 = 떠오르기 · 떠 있을 때는 보는 쪽으로 비행\n" .. (ctx.touch and "▼ 버튼" or "Shift") .. " = 내려오기", "lobbyFloat")
        toggleCard(ui, ctx, 2, 98, "»", "달리기 고정", ctx.touch and "누르지 않아도 계속 달립니다\n[달리기] 버튼으로도 켜고 끕니다" or "Shift 누르는 동안 = 달리기\nShift 톡 누르기 = 고정 켬 / 끔", "sprintLock")
        sliderCard(ui, ctx, 3, 110, "◎", CYAN, "마우스 · 터치 감도", "시점이 도는 빠르기", "sens", 0.3, 3, 0.05, "%.2f×")
        local f = card(ui.body, "Tutorial", UDim2.new(1, 0, 0, 90), nil, Color3.fromRGB(52, 44, 28), GOLD, 4)
        disc(f, "?", GOLD, 48, 45, 56)
        ui.label(f, "튜토리얼 다시 하기", { size = 19, font = BLACK, sz = UDim2.new(1, -300, 0, 26), pos = vec(92, 18), zindex = 15 })
        ui.label(f, "조작 연습 · 실전 웨이브 · 버튼 설명", { size = 14, color = MUTED, sz = UDim2.new(1, -300, 0, 20), pos = vec(92, 46), zindex = 15 })
        ui.button(f, "시작하기", { name = "TutorialAgain", sz = vec(150, 46), pos = UDim2.new(1, -168, 0.5, -23), size = 16, color = Color3.fromRGB(150, 100, 16), zindex = 15 }).Activated:Connect(ctx.openTutorial)
        return "바꾼 설정은 바로 저장됩니다"
    elseif tab == "sound" then
        sliderCard(ui, ctx, 1, 106, "♪", PINK, "배경 음악", "로비 · 전투 음악의 크기", "bgm", 0, 100, 5, "%d")
        sliderCard(ui, ctx, 2, 106, "♬", CYAN, "효과음", "총소리 · 발소리 · 버튼 소리의 크기", "sfx", 0, 100, 5, "%d")
        sliderCard(ui, ctx, 3, 106, "!", GOLD, "화면 흔들림", "반동과 폭발 때 화면이 흔들리는 정도 · 0 = 끄기", "shake", 0, 2, 0.1, "%.1f×")
        toggleCard(ui, ctx, 4, 78, "◆", "갑옷 숨기기", "내 원래 아바타로 보입니다 · 갑옷 체력은 그대로", "hideOutfit")
        return "그래픽 품질은 ESC 메뉴의 로블록스 설정에서 바꿀 수 있어요"
    elseif tab == "loadout" then
        local grid = make("Frame", { Name = "Loadouts", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 414), ZIndex = 13 }, ui.body)
        for slot = 1, 4 do
            local open = slot <= ctx.slots
            local snap = ctx.loadouts[tostring(slot)] or ctx.loadouts[slot]
            local color = open and CYAN or MUTED
            local f = card(grid, "Preset" .. slot, UDim2.new(0.5, -4, 0, 203), UDim2.new((slot - 1) % 2 * 0.5, (slot - 1) % 2 * 4, 0, slot > 2 and 211 or 0), open and NAVY or Color3.fromRGB(22, 26, 34), color)
            disc(f, tostring(slot), color, 30, 28, 36)
            ui.label(f, "프리셋 " .. slot, { size = 17, font = BLACK, sz = UDim2.new(1, -70, 0, 24), pos = vec(56, 16), color = open and WHITE or MUTED, zindex = 15 })
            local def = open and snap and Weapons.get(snap.weaponId or "") or nil
            if def then
                ItemPreview.thumb(def, f, vec(136, 92), vec(12, 54), 15)
                local function name(id) local o = id and id ~= "" and Outfits.get(id) return o and o.name or "없음" end
                ui.label(f, string.format("%s\n모자  %s\n상의  %s\n바지  %s", def.name, name(snap.hat), name(snap.top), name(snap.bottom)), { size = 13, sz = UDim2.new(1, -168, 0, 92), pos = vec(158, 54), zindex = 15 }).TextTruncate = Enum.TextTruncate.AtEnd
            else
                ui.label(f, open and "비어 있음\n지금 무기와 의상을 저장해 보세요" or "잠김\n장비 프리셋 확장 패스로 열려요", { size = 14, color = MUTED, sz = UDim2.new(1, -24, 0, 92), pos = vec(12, 54), xAlign = Enum.TextXAlignment.Center, wrap = true, zindex = 15 })
            end
            if open then
                ui.button(f, "저장", { name = "Save" .. slot, sz = UDim2.new(0.5, -16, 0, 36), pos = vec(12, 155), color = Color3.fromRGB(24, 86, 110), zindex = 15 }).Activated:Connect(function() ctx.loadout("save", slot) end)
                ui.button(f, "불러오기", { name = "Load" .. slot, sz = UDim2.new(0.5, -16, 0, 36), pos = UDim2.new(0.5, 4, 0, 155), color = def and Color3.fromRGB(130, 92, 20) or Color3.fromRGB(40, 44, 54), textColor = def and WHITE or MUTED, zindex = 15 }).Activated:Connect(function() if def then ctx.loadout("load", slot) end end)
            end
        end
        return "무기와 의상을 묶어 저장하고 한 번에 갈아입습니다"
    end
    local me = card(ui.body, "Account", UDim2.new(1, 0, 0, 90), nil, Color3.fromRGB(38, 40, 66), ctx.admin and GOLD or CYAN, 1)
    local face = make("ImageLabel", { Name = "Face", Position = vec(14, 11), Size = vec(68, 68), BackgroundColor3 = Color3.fromRGB(12, 22, 34), BorderSizePixel = 0, Image = string.format("rbxthumb://type=AvatarHeadShot&id=%d&w=150&h=150", ctx.player.UserId), ZIndex = 15 }, me)
    round(face, UDim.new(1, 0))
    make("UIStroke", { Color = ctx.admin and GOLD or CYAN, Thickness = 2 }, face)
    ui.label(me, ctx.player.DisplayName .. (ctx.admin and "   ADMIN" or ""), { size = 20, font = BLACK, color = ctx.admin and GOLD or WHITE, sz = UDim2.new(1, -110, 0, 28), pos = vec(98, 16), zindex = 15 })
    ui.label(me, "@" .. ctx.player.Name .. " · 로블록스 계정으로 자동 저장됩니다", { size = 14, color = MUTED, sz = UDim2.new(1, -110, 0, 20), pos = vec(98, 46), zindex = 15 })
    local grid = make("Frame", { Name = "Keys", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 318), LayoutOrder = 2, ZIndex = 13 }, ui.body)
    for i, k in ipairs(ctx.touch and KEYS_TOUCH or KEYS_PC) do
        local col, line = (i - 1) % 2, (i - 1) // 2
        local f = card(grid, "Key" .. i, UDim2.new(0.5, -3, 0, 48), UDim2.new(col * 0.5, col * 3, 0, line * 54), NAVY, Color3.fromRGB(70, 110, 150))
        local cap = make("TextLabel", { Name = "Cap", Position = vec(8, 8), Size = vec(108, 32), BackgroundColor3 = Color3.fromRGB(218, 230, 244), BorderSizePixel = 0, Font = BLACK, Text = k[1], TextSize = 15, TextColor3 = Color3.fromRGB(20, 32, 48), ZIndex = 15 }, f)
        round(cap, UDim.new(0, 7))
        ui.label(f, k[2], { size = 15, sz = UDim2.new(1, -136, 1, 0), pos = vec(128, 0), zindex = 15 })
    end
    return ""
end

-- ── 총 훈련 ──────────────────────────────────────────────────────────────────
function PanelViews.training(ui, ctx, list)
    local p = ctx.profile or {}
    local hero = card(ui.body, "Hero", UDim2.new(1, 0, 0, 84), nil, Color3.fromRGB(38, 40, 66), GOLD, 1)
    Kit.decorate(hero)
    coin(hero, vec(46, 42), 54, 15)
    ui.label(hero, "총을 훈련하면 영원히 강해져요", { size = 20, font = BLACK, sz = UDim2.new(1, -330, 0, 28), pos = vec(86, 14), zindex = 15 })
    ui.label(hero, "Lv.10 까지 훈련 → 그다음은 한계돌파", { size = 14, color = MUTED, sz = UDim2.new(1, -330, 0, 20), pos = vec(86, 43), zindex = 15 })
    ui.label(hero, string.format("₵ %s\n◆ %s", ctx.num(p.coins or 0), ctx.num(p.frags or 0)), { size = 18, font = BLACK, color = GOLD, sz = vec(200, 60), pos = UDim2.new(1, -218, 0, 12), xAlign = Enum.TextXAlignment.Right, zindex = 15 })
    local h = math.clamp((414 - 90 - 72) / math.max(1, #list) - 6, 118, 160)
    for i, def in ipairs(list) do
        local lv = (p.wlv or {})[def.id] or 0
        local tier, now, nxt = Weapons.wupTier(lv), Weapons.wupMul(lv), Weapons.wupMul(lv + 1)
        local over, capped = lv >= Weapons.WUP_MAX, lv >= Weapons.WUP_HARD_MAX
        local color = over and PINK or CYAN
        local f = card(ui.body, "Train_" .. def.id, UDim2.new(1, 0, 0, h), nil, NAVY, color, 1 + i)
        ItemPreview.thumb(def, f, vec(140, h - 16), vec(8, 8), 15)
        ui.label(f, def.name, { size = 18, font = BLACK, sz = UDim2.new(1, -420, 0, 24), pos = vec(162, 12), zindex = 15 }).TextTruncate = Enum.TextTruncate.AtEnd
        ui.label(f, string.format("Lv.%d  %s", lv, tier.ko), { size = 14, color = color, sz = vec(110, 24), pos = UDim2.new(1, -260, 0, 12), xAlign = Enum.TextXAlignment.Right, zindex = 15 })
        gauge(f, vec(162, 44), UDim2.new(1, -312, 0, 12), over and (lv - Weapons.WUP_MAX) / (Weapons.WUP_HARD_MAX - Weapons.WUP_MAX) or lv / Weapons.WUP_MAX, color)
        for c, s in ipairs({ { "피해", now.dmg, nxt.dmg }, { "연사", now.rpm, nxt.rpm }, { "탄창", now.mag, nxt.mag } }) do
            local x = UDim2.new((c - 1) / 3, 162 - 104 * (c - 1), 0, 64)
            ui.label(f, s[1], { size = 12, color = MUTED, sz = vec(110, 16), pos = x, zindex = 15 })
            ui.label(f, capped and string.format("+%d%%", (s[2] - 1) * 100 + 0.5) or string.format("+%d%% → +%d%%", (s[2] - 1) * 100 + 0.5, (s[3] - 1) * 100 + 0.5), { size = 14, color = GREEN, sz = vec(120, 18), pos = x + vec(0, 17), zindex = 15 })
        end
        if not capped then
            local costC, costF = Weapons.wupCostCoins(lv), Weapons.wupCostFrag(lv)
            local enough = (p.coins or 0) >= costC and (p.frags or 0) >= costF
            ui.label(f, string.format("₵ %s  ◆ %d", ctx.num(costC), costF), { size = 15, font = BLACK, color = enough and GOLD or Color3.fromRGB(255, 120, 130), sz = vec(124, 24), pos = UDim2.new(1, -136, 0, h / 2 - 34), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
            ui.button(f, over and "한계돌파" or "훈련", { name = "Train", sz = vec(124, 42), pos = UDim2.new(1, -136, 0, h / 2 - 6), size = 16, color = enough and (over and Color3.fromRGB(150, 40, 100) or Color3.fromRGB(22, 110, 140)) or Color3.fromRGB(40, 48, 62), zindex = 15 }).Activated:Connect(function() ctx.train(def.id) end)
        end
    end
    local tip = card(ui.body, "Tip", UDim2.new(1, 0, 0, 414 - 90 - math.min(1, #list) * (h + 6) > 200 and 120 or 66), nil, Color3.fromRGB(30, 34, 50), GREEN, 900)
    disc(tip, "◆", GREEN, 40, tip.Size.Y.Offset / 2, 42)
    ui.label(tip, "전투 중에도 강해질 수 있어요", { size = 16, font = BLACK, sz = UDim2.new(1, -90, 0, 22), pos = UDim2.new(0, 76, 0.5, -24), zindex = 15 })
    ui.label(tip, "적을 처치해 모은 ◆ 로 왼쪽 강화 카드(3 · 4)를 누르면 그 판 동안 피해와 체력이 올라가요", { size = 13, color = MUTED, sz = UDim2.new(1, -90, 0, 20), pos = UDim2.new(0, 76, 0.5, 0), zindex = 15 })
    return "새 총을 사면 이곳에 나타납니다 · ◆ 파편은 전투 보상으로 얻어요"
end

-- ── Robux ────────────────────────────────────────────────────────────────────
function PanelViews.robux(ui, ctx, onMessage)
    local info = ctx.passes
    local hero = card(ui.body, "Hero", UDim2.new(1, 0, 0, 78), nil, Color3.fromRGB(44, 34, 66), PINK, 1)
    Kit.decorate(hero)
    disc(hero, "R$", PINK, 44, 39, 50)
    ui.label(hero, "로벅스 상점", { size = 20, font = BLACK, sz = UDim2.new(1, -330, 0, 26), pos = vec(82, 13), zindex = 15 })
    ui.label(hero, string.format("지금 코인 ×%.1f · XP ×%.1f · 부활권 %d장", tonumber(info.coinMult) or 1, tonumber(info.xpMult) or 1, info.reviveCredits or 0), { size = 14, color = MUTED, sz = UDim2.new(1, -300, 0, 20), pos = vec(82, 41), zindex = 15 })
    ui.button(hero, "새로고침", { name = "Refresh", sz = vec(120, 40), pos = UDim2.new(1, -136, 0.5, -20), color = Color3.fromRGB(24, 86, 110), zindex = 15 }).Activated:Connect(ctx.refresh)
    local order = 1
    local function section(title, items, isPass)
        order += 1
        ui.label(ui.body, title, { size = 16, font = BLACK, color = isPass and PINK or GOLD, sz = UDim2.new(1, 0, 0, 24), order = order })
        order += 1
        local grid = make("Frame", { Name = isPass and "Passes" or "Products", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, math.ceil(#items / 2) * 138 - 8), LayoutOrder = order, ZIndex = 13 }, ui.body)
        for i, it in ipairs(items) do
            local col, line = (i - 1) % 2, (i - 1) // 2
            local owned = isPass and (info.passes or {})[it.key] == true
            local id = tonumber(isPass and it.gamePassId or it.productId) or 0
            local raw = it.color or 0xff78be
            local color = owned and GREEN or Color3.fromRGB(raw // 65536, raw // 256 % 256, raw % 256)
            local last = i == #items and col == 0
            local f = card(grid, "Item_" .. it.key, UDim2.new(last and 1 or 0.5, last and 0 or -4, 0, 130), UDim2.new(col * 0.5, col * 4, 0, line * 138), NAVY, color)
            if it.kind == "coins" then coin(f, vec(38, 38), 50, 15) else disc(f, it.kind == "frags" and "◆" or it.kind == "revive" and "+" or "★", color, 38, 38, 50) end
            ui.label(f, it.name, { size = 17, font = BLACK, color = color:Lerp(WHITE, 0.4), sz = UDim2.new(1, -84, 0, 22), pos = vec(74, 10), zindex = 15 })
            local d = ui.label(f, it.desc, { size = 12, color = MUTED, sz = UDim2.new(1, -84, 0, 46), pos = vec(74, 33), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 15 })
            d.TextTruncate = Enum.TextTruncate.AtEnd
            ui.label(f, string.format("%d R$", it.priceRobux or 0), { size = 18, font = BLACK, color = GOLD, sz = vec(110, 34), pos = UDim2.new(0, 16, 1, -44), zindex = 15 })
            ui.button(f, owned and "보유 중" or (id > 0 and "구매" or "출시 전"), { name = "Buy", sz = vec(130, 36), pos = UDim2.new(1, -142, 1, -45), color = owned and Color3.fromRGB(24, 70, 50) or (id > 0 and Color3.fromRGB(120, 60, 130) or Color3.fromRGB(44, 52, 66)), zindex = 15 }).Activated:Connect(function()
                if owned then return end
                if id <= 0 then onMessage(ShopBM.unlinkedText(it)) else ctx.buy(isPass, id) end
            end)
        end
    end
    section("게임패스 — 한 번 사면 영원히", ShopBM.GAMEPASSES, true)
    section("개발자 상품 — 살 때마다 바로 지급", ShopBM.PRODUCTS, false)
    return "부활은 AI 대전 · 서바이벌 · 스토리에서만 쓸 수 있어요 (사람끼리 싸우는 곳에서는 막혀 있음)"
end

-- ── 커뮤니티 ─────────────────────────────────────────────────────────────────
PanelViews.board = "Level" -- 순위표에서 고른 항목
local draft = { post = "", announce = "" } -- 새 소식이 와서 다시 그려도 쓰던 글을 지킨다
local sent = {} -- 등록을 누른 글. 서버가 받아 준 뒤에만 입력칸을 비운다 (거절되면 쓴 글이 남는다)
function PanelViews.clearDraft(kind)
    if draft[kind] == sent[kind] then draft[kind] = "" end -- 기다리는 사이에 고쳐 쓴 글은 지우지 않는다
    sent[kind] = nil
end
local BOARDS = { { "Level", "레벨" }, { "TotalKills", "킬" }, { "BattleWins", "배틀 승리" }, { "BestWave", "최고 웨이브" }, { "StoryClears", "스토리" }, { "Coins", "코인" } }

local function composer(ui, ctx, kind, limit, hint, color)
    local f = card(ui.body, "Composer", UDim2.new(1, 0, 0, 104), nil, NAVY, color, 1)
    local input = make("TextBox", { Name = kind == "post" and "PostInput" or "AnnounceInput", PlaceholderText = hint, Text = draft[kind], ClearTextOnFocus = false, MultiLine = true, TextWrapped = true,
        Font = Enum.Font.GothamMedium, TextSize = 15, TextColor3 = WHITE, PlaceholderColor3 = MUTED, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top,
        BackgroundColor3 = Color3.fromRGB(8, 14, 24), BorderSizePixel = 0, Position = vec(10, 10), Size = UDim2.new(1, -160, 1, -20), ZIndex = 15 }, f)
    round(input, UDim.new(0, 9))
    make("UIPadding", { PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10), PaddingTop = UDim.new(0, 8), PaddingBottom = UDim.new(0, 8) }, input)
    local count = ui.label(f, "", { name = "Count", size = 13, color = MUTED, sz = vec(130, 20), pos = UDim2.new(1, -140, 0, 10), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
    local function show()
        local n = utf8.len(input.Text) or 0
        if n > limit then input.Text = string.sub(input.Text, 1, utf8.offset(input.Text, limit + 1) - 1) return end
        draft[kind] = input.Text
        count.Text = n .. " / " .. limit
        count.TextColor3 = n >= limit and PINK or MUTED
    end
    input:GetPropertyChangedSignal("Text"):Connect(show)
    show()
    ui.button(f, "등록", { name = "Send", sz = vec(130, 52), pos = UDim2.new(1, -140, 0, 40), size = 18, color = kind == "post" and Color3.fromRGB(24, 110, 80) or Color3.fromRGB(150, 100, 16), zindex = 15 }).Activated:Connect(function()
        if string.match(input.Text, "^%s*$") then ctx.message("내용을 입력하세요") return end
        sent[kind] = input.Text
        ctx.community({ action = kind, text = input.Text })
    end)
end

local function entry(ui, order, who, body, color, onDelete)
    local f = card(ui.body, "Entry", UDim2.new(1, 0, 0, 78), nil, NAVY, color, order)
    f.AutomaticSize = Enum.AutomaticSize.Y -- 긴 글은 잘리지 않게 카드가 늘어난다
    disc(f, utf8.char(utf8.codepoint(who == "" and "?" or who, 1)), color, 36, 39, 44)
    ui.label(f, who, { size = 15, font = BLACK, color = color, sz = UDim2.new(1, -160, 0, 20), pos = vec(70, 8), zindex = 15 }).TextTruncate = Enum.TextTruncate.AtEnd
    local text = ui.label(f, body, { size = 14, sz = UDim2.new(1, onDelete and -152 or -84, 0, 42), pos = vec(70, 29), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 15 })
    text.AutomaticSize = Enum.AutomaticSize.Y
    make("UIPadding", { PaddingBottom = UDim.new(0, 8) }, text)
    if onDelete then ui.button(f, "삭제", { name = "Delete", sz = vec(62, 32), pos = UDim2.new(1, -72, 0.5, -16), size = 13, color = Color3.fromRGB(110, 30, 42), zindex = 15 }).Activated:Connect(onDelete) end
end
local function empty(ui, h, icon, title, sub, color)
    local f = card(ui.body, "Empty", UDim2.new(1, 0, 0, h), nil, Color3.fromRGB(20, 30, 48), color, 2)
    disc(f, icon, color, 360, h / 2 - 34, 72).Position = UDim2.new(0.5, 0, 0.5, -34)
    ui.label(f, title, { size = 19, font = BLACK, sz = UDim2.new(1, 0, 0, 26), pos = UDim2.new(0, 0, 0.5, 14), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
    ui.label(f, sub, { size = 14, color = MUTED, sz = UDim2.new(1, 0, 0, 20), pos = UDim2.new(0, 0, 0.5, 42), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
end

function PanelViews.community(ui, ctx, tab, data)
    if tab == "leaderboards" then
        local bar = make("Frame", { Name = "Boards", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 38), LayoutOrder = 1, ZIndex = 13 }, ui.body)
        for i, b in ipairs(BOARDS) do
            ui.button(bar, b[2], { name = "Board_" .. b[1], sz = UDim2.new(1 / 6, -6, 0, 36), pos = UDim2.new((i - 1) / 6, 3, 0, 1), size = 14, color = PanelViews.board == b[1] and Color3.fromRGB(150, 100, 16) or Color3.fromRGB(20, 34, 50), zindex = 15 }).Activated:Connect(function() PanelViews.board = b[1] ctx.rerender() end)
        end
        local meta = (data.lbMeta or {})[PanelViews.board] or { unit = "" }
        local rows = (data.leaderboards or {})[PanelViews.board] or {}
        local function value(e) return e and tostring(e.value) .. (meta.unit and meta.unit ~= "" and " " .. meta.unit or "") or "" end
        local pod = card(ui.body, "Podium", UDim2.new(1, 0, 0, 164), nil, Color3.fromRGB(38, 40, 66), GOLD, 2)
        Kit.decorate(pod)
        for r, s in ipairs({ { 0.5, 92, GOLD }, { 0.2, 66, Color3.fromRGB(206, 216, 228) }, { 0.8, 48, Color3.fromRGB(224, 150, 96) } }) do
            local e, color = rows[r], s[3]
            local step = make("Frame", { Name = "Step" .. r, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(s[1], 0, 1, 0), Size = vec(190, s[2]), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 14 }, pod)
            make("UIGradient", { Rotation = 90, Color = ColorSequence.new(color:Lerp(Color3.new(), 0.45), color:Lerp(Color3.new(), 0.85)) }, step)
            ui.label(step, value(e), { size = 16, font = BLACK, color = color, sz = UDim2.new(1, 0, 0, 22), pos = vec(0, 26), xAlign = Enum.TextXAlignment.Center, zindex = 16 })
            ui.label(step, e and tostring(e.name) or "비어 있음", { size = 15, font = BLACK, color = e and WHITE or MUTED, sz = UDim2.new(1, -8, 0, 20), pos = vec(4, 6), xAlign = Enum.TextXAlignment.Center, zindex = 16 }).TextTruncate = Enum.TextTruncate.AtEnd
            disc(pod, tostring(r), color, 0, 0, 40).Position = UDim2.new(s[1], 0, 1, -s[2] - 24)
        end
        local grid = make("Frame", { Name = "Ranks", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 200), LayoutOrder = 3, ZIndex = 13 }, ui.body)
        for r = 4, 10 do
            local e, i = rows[r], r - 4
            local wide = r == 10
            local col, line = i % 2, i // 2
            local f = card(grid, "Rank" .. r, UDim2.new(wide and 1 or 0.5, wide and 0 or -3, 0, 45), UDim2.new(col * 0.5, col * 3, 0, line * 51), NAVY, Color3.fromRGB(70, 110, 150))
            ui.label(f, tostring(r), { size = 17, font = BLACK, color = CYAN, sz = vec(36, 45), pos = vec(6, 0), xAlign = Enum.TextXAlignment.Center, zindex = 15 })
            ui.label(f, e and tostring(e.name) or "비어 있음", { size = 15, color = e and WHITE or MUTED, sz = UDim2.new(1, -170, 1, 0), pos = vec(50, 0), zindex = 15 }).TextTruncate = Enum.TextTruncate.AtEnd
            ui.label(f, value(e), { size = 15, font = BLACK, color = GOLD, sz = vec(110, 45), pos = UDim2.new(1, -120, 0, 0), xAlign = Enum.TextXAlignment.Right, zindex = 15 })
        end
        return data.fallback and "지금은 이 서버에 있는 사람끼리의 순위입니다" or "모든 서버를 합친 순위 · 90초마다 새로 고침"
    end
    local news = tab == "announcements"
    local list = (news and data.announcements or data.posts) or {}
    local write = not news or ctx.admin
    if write then
        composer(ui, ctx, news and "announce" or "post", news and 240 or 120, news and "공지 · 패치노트를 적어 주세요" or "의견 · 아이디어 · 버그를 알려 주세요", news and GOLD or CYAN)
    end
    if #list == 0 then
        empty(ui, write and 304 or 414, news and "!" or "+", news and "아직 공지가 없어요" or "첫 글의 주인공이 되어 보세요", news and "새 소식이 생기면 이곳에 올라옵니다" or "남긴 글은 커뮤니티 방 벽에도 걸립니다", news and GOLD or CYAN)
    end
    for i = #list, math.max(1, #list - (news and 11 or 15)), -1 do
        local e = list[i]
        local mine = not news and e.userId == ctx.player.UserId
        local id = e.id
        entry(ui, 10 + #list - i, tostring(e.by or (news and "운영자" or "익명")) .. (mine and "  (나)" or ""), tostring(e.text or ""), news and GOLD or (mine and CYAN or Color3.fromRGB(140, 170, 205)),
            (ctx.admin or mine) and function() ctx.community({ action = news and "delete_announce" or "delete_post", id = id }) end or nil)
    end
    return news and "공지는 커뮤니티 방 북쪽 벽에도 걸립니다" or "글은 30초에 한 번 쓸 수 있고, 로블록스 안전 필터를 거쳐 올라갑니다"
end

-- ── 무기 능력치 막대 (상점 왼쪽) ──────────────────────────────────────────────
local MAX = nil
function PanelViews.weaponBars(ui, parent, def, y)
    local function stats(d) return d.dmg * (d.pellets or 1), d.rpm, d.mag, 1 / math.max(0.1, d.reload) end
    if not MAX then
        MAX = { 1, 1, 1, 0.01 }
        for _, id in ipairs(Weapons.Order) do
            local d = Weapons.ById[id]
            if d and not d.adminOnly then for i, v in ipairs({ stats(d) }) do MAX[i] = math.max(MAX[i], v) end end
        end
    end
    local f = make("Frame", { Name = "Bars", BackgroundTransparency = 1, Position = vec(10, y), Size = UDim2.new(1, -20, 0, 72), ZIndex = 14 }, parent)
    local texts = { tostring(def.dmg) .. ((def.pellets or 1) > 1 and "×" .. def.pellets or ""), tostring(def.rpm), tostring(def.mag), string.format("%.1f초", def.reload) }
    for i, v in ipairs({ stats(def) }) do
        local yy = (i - 1) * 18
        ui.label(f, ({ "피해", "연사", "탄창", "장전" })[i], { size = 12, color = MUTED, sz = vec(34, 16), pos = vec(0, yy), zindex = 15 })
        gauge(f, vec(36, yy + 4), UDim2.new(1, -92, 0, 8), math.sqrt(math.clamp(v / MAX[i], 0, 1)), ({ PINK, GOLD, CYAN, GREEN })[i])
        ui.label(f, texts[i], { size = 12, sz = vec(52, 16), pos = UDim2.new(1, -52, 0, yy), xAlign = Enum.TextXAlignment.Right, zindex = 15 })
    end
    return f
end

return PanelViews