--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — MonetizationService (Script, ServerScriptService.Server)
--  v7.52 로블록스 퀄리티 업그레이드 — 수익화 BM (최종 구성)
--
--   · 게임패스 5종 (영구 1회 · gamePassId = 0 플레이스홀더)
--       VIP(코인+25%·XP+25%) · COIN_2X · XP_2X · FAST_LOADOUT(프리셋 4칸) · STARTER_PACK(1회 지급)
--       → UserOwnsGamePassAsync 를 pcall 로 확인하고, 보유 상태를 클라이언트에 PassSync 로 보낸다.
--       → 게임패스 배수는 EconomyService.addCoins/addXp 가 Monetization.coinMultiplier/xpMultiplier 로 읽는다.
--         빈 공터(공용·개인 공터, 보상 0)에서는 배수를 절대 적용하지 않는다 (coinMultiplier/xpMultiplier 가 1).
--   · 개발자 상품 6종 (반복 구매 · productId = 0 플레이스홀더)
--       REVIVE_PVE (제안가 9 Robux · PvE 전용 즉시 부활) · 코인 팩 3종 · 강화 파편 팩 2종
--       → ProcessReceipt 를 pcall + receiptId(PurchaseId) 기록으로 '중복 지급 방지' 구현.
--       → productId == 0 인 상품은 클라이언트가 MarketplaceService 를 부르지 않고
--         "출시 전 준비 중 (ID 미연결)" 토스트만 띄운다 (서버도 ProductId 0 으로는 아무것도 지급하지 않음).
--
--   ※ REVIVE_PVE 허용 모드: ai(bot_duel) · survival_solo · survival_coop(survival_multi) · story
--     차단 모드: battle(사람 대 사람 PvP) · lot_public(public_lot) · lot_private(private_lot) · range
--     → ModeService.applyRevive 가 ShopBM.canReviveInMode 로 다시 한 번 막는다 (서버·클라 이중 차단).
-- ============================================================================

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local remoteFolder = Remotes.serverFolder()
local evPassSync = remoteFolder:WaitForChild(Remotes.PassSync)
local evRefreshPasses = remoteFolder:WaitForChild(Remotes.RefreshPasses)
local evToast = remoteFolder:WaitForChild(Remotes.Toast)

local Data = Kernel.waitFor("Data")
local Economy = Kernel.waitFor("Economy")

local ATTRS = GameConfig.ATTRS
local Monet = {}

local ownedPasses = {} -- [Player] = { VIP = bool, COIN_2X = bool, ... } (세션 캐시)
local MAX_RECEIPTS = 200

-- 빈 공터(보상 0) 판정 — 여기서는 게임패스 배수를 절대 적용하지 않는다
local function isRewardFreeZone(player)
    local zone = player:GetAttribute(ATTRS.Zone)
    if zone == "PublicLot" or zone == "PrivateLot" then return true end
    local modeId = player:GetAttribute(ATTRS.ModeId)
    if modeId == "public_lot" or modeId == "private_lot" then return true end
    return false
end

local function getCached(player)
    local map = ownedPasses[player]
    if map then return map end
    return {}
end

-- 게임패스 보유 확인 (UserOwnsGamePassAsync — pcall 안전, id == 0 은 확인하지 않고 false)
local function fetchPasses(player)
    local map = {}
    local userId = player.UserId
    for _, pass in ipairs(ShopBM.GAMEPASSES) do
        local gid = ShopBM.entryId(pass)
        if gid > 0 then
            local ok, owns = pcall(function()
                return MarketplaceService:UserOwnsGamePassAsync(userId, gid)
            end)
            map[pass.key] = (ok and owns == true)
        else
            map[pass.key] = false
        end
    end
    ownedPasses[player] = map
    return map
end

function Monet.sync(player)
    if not player.Parent then return end
    local passes = getCached(player)
    local profile = Data.get(player)
    local purchases = profile and profile.purchases or {}
    local revive = ShopBM.getProduct(ShopBM.REVIVE_KEY)
    evPassSync:FireClient(player, {
        passes = passes,
        coinMult = ShopBM.coinMultiplier(passes),
        xpMult = ShopBM.xpMultiplier(passes),
        loadoutSlots = ShopBM.loadoutSlots(passes),
        starterClaimed = purchases.starterPackClaimed == true,
        reviveCredits = purchases.reviveCredits or 0,
        reviveProductId = revive and revive.productId or 0,
        revivePrice = ShopBM.REVIVE_PRICE_ROBUX,
    })
end

-- 게임패스 효과 중 즉시 지급형: STARTER_PACK (1회)
local function applyPassGrants(player)
    local passes = getCached(player)
    if passes.STARTER_PACK ~= true then return end
    local profile = Data.get(player)
    if not profile then return end
    local purchases = profile.purchases
    if purchases.starterPackClaimed then return end
    purchases.starterPackClaimed = true
    Economy.addCoins(player, ShopBM.STARTER_COINS, { noBoost = true }) -- 패스 지급분은 표기 수량 그대로
    profile.frags = (profile.frags or 0) + ShopBM.STARTER_FRAGS
    local got = {}
    for _, wid in ipairs(ShopBM.STARTER_WEAPONS) do
        if not profile.ownedWeapons[wid] then
            profile.ownedWeapons[wid] = true
            got[#got + 1] = wid
        end
    end
    Kernel.emit("profileChanged", player)
    Data.touch(player)
    evToast:FireClient(player, { text = "스타터 팩 지급 완료 — 코인 " .. tostring(ShopBM.STARTER_COINS) .. " · 파편 " .. tostring(ShopBM.STARTER_FRAGS) .. " · 추천 총 " .. tostring(#ShopBM.STARTER_WEAPONS) .. "종", kind = "good" })
end

function Monet.refresh(player)
    if not player.Parent then return {} end
    local passes = fetchPasses(player)
    applyPassGrants(player)
    Monet.sync(player)
    return passes
end

-- ── EconomyService 가 읽는 배수 (절대 yield 하지 않는 캐시만 사용) ─────────────────
function Monet.coinMultiplier(player)
    if isRewardFreeZone(player) then return 1 end -- 빈 공터 보상 0 불변식
    return ShopBM.coinMultiplier(getCached(player))
end

function Monet.xpMultiplier(player)
    if isRewardFreeZone(player) then return 1 end
    return ShopBM.xpMultiplier(getCached(player))
end

function Monet.loadoutSlots(player)
    return ShopBM.loadoutSlots(getCached(player))
end

function Monet.ownedPasses(player)
    return getCached(player)
end

-- ── REVIVE_PVE (9 Robux · PvE 전용 즉시 부활) ───────────────────────────────────
--  영수증이 처리되면 ModeService.applyRevive 를 시도한다.
--    · 부활 대기 중이고 허용 모드면 → 즉시 부활 (체력 100% + 짧은 무적 + VFX).
--    · 대기 상태가 아니거나 차단 모드면 → 보유 부활권(reviveCredits)으로 적립 (허용 PvE 모드 사망 때만 사용).
--      → 결제가 사라지지 않고, 차단 모드에서는 어떤 경우에도 사용되지 않는다.
function Monet.onRevivePurchased(player)
    local profile = Data.get(player)
    if not profile then return false end
    local consumed = false
    local ModesSvc = Kernel.get("Modes")
    if ModesSvc and ModesSvc.applyRevive then
        local ok, res = pcall(ModesSvc.applyRevive, player)
        consumed = ok and res == true
    end
    if not consumed then
        profile.purchases.reviveCredits = (profile.purchases.reviveCredits or 0) + 1
        evToast:FireClient(player, { text = "부활권이 지급되었습니다 — PvE 모드(AI 대전·서바이벌·스토리)에서 쓰러지면 자동 사용됩니다", kind = "good" })
        Kernel.emit("profileChanged", player)
    end
    Data.touch(player)
    Monet.sync(player)
    return true
end

-- 보유 부활권 1장 사용 (ModeService 가 허용 PvE 모드의 사망 시에만 부른다) — 성공하면 true
function Monet.consumeReviveCredit(player)
    local profile = Data.get(player)
    if not profile then return false end
    local credits = profile.purchases.reviveCredits or 0
    if credits <= 0 then return false end
    profile.purchases.reviveCredits = credits - 1
    profile.purchases.reviveUses = (profile.purchases.reviveUses or 0) + 1
    Kernel.emit("profileChanged", player)
    Data.touch(player)
    Monet.sync(player)
    return true
end

-- ── ProcessReceipt — 중복 지급 방지 + pcall ─────────────────────────────────────
local function trimReceipts(receipts)
    local count = 0
    for _ in pairs(receipts) do count += 1 end
    if count <= MAX_RECEIPTS then return end
    local list = {}
    for key, rec in pairs(receipts) do
        list[#list + 1] = { key = key, at = (type(rec) == "table" and tonumber(rec.at)) or 0 }
    end
    table.sort(list, function(a, b) return a.at < b.at end)
    for i = 1, count - MAX_RECEIPTS do
        receipts[list[i].key] = nil
    end
end

-- 지급은 했지만 아직 저장하지 못한 영수증. 저장될 때까지 "처리 완료"라고 답하지 않는다
-- (완료라고 답하면 로블록스가 다시 묻지 않아, 저장 전에 서버가 꺼졌을 때 산 물건이 사라진다)
local unsaved = {}
local function confirmSaved(player, receiptKey, result)
    unsaved[receiptKey] = true -- 저장하는 사이에 같은 영수증이 또 와도 아직 완료가 아니다
    if Data.saveNow(player) or RunService:IsStudio() then
        unsaved[receiptKey] = nil
        return result
    end
    return "not_saved"
end

local function grantProduct(player, receiptInfo)
    if type(receiptInfo) ~= "table" then return "bad_receipt" end
    local profile = Data.get(player)
    if not profile then return "no_profile" end
    if Data.canSave and not Data.canSave(player) then return "profile_not_saveable" end -- Roblox retries the receipt later
    local purchases = profile.purchases
    -- 중복 지급 방지: PurchaseId(영수증 ID) 를 프로필에 기록해 두고, 이미 있으면 다시 지급하지 않는다
    local receiptKey = tostring(receiptInfo.PurchaseId or receiptInfo.ReceiptId or "")
    if receiptKey == "" then return "bad_receipt" end -- 번호가 없으면 두 번 주는 것을 막을 수 없다
    if purchases.receiptIds[receiptKey] ~= nil then
        if unsaved[receiptKey] then return confirmSaved(player, receiptKey, "duplicate") end -- 다시 물어 온 영수증: 지급은 끝났고 저장만 다시
        return "duplicate"
    end
    local product = ShopBM.getProductByProductId(receiptInfo.ProductId)
    if not product then return "unknown_product" end
    purchases.receiptIds[receiptKey] = { product = product.key, productId = receiptInfo.ProductId, at = os.time() }
    trimReceipts(purchases.receiptIds)

    if product.kind == "revive" then
        Monet.onRevivePurchased(player)
    elseif product.kind == "coins" then
        Economy.addCoins(player, product.amount or 0, { noBoost = true }) -- 결제 상품 — 표기 수량 그대로 (배수 없음)
        Kernel.emit("profileChanged", player)
    elseif product.kind == "frags" then
        profile.frags = (profile.frags or 0) + (product.amount or 0)
        Kernel.emit("profileChanged", player)
    end

    Data.touch(player)
    local result = confirmSaved(player, receiptKey, "granted")
    evToast:FireClient(player, { text = tostring(product.name) .. (result == "granted" and " 지급 완료!" or " 지급됨 · 저장을 다시 시도하고 있어요"), kind = "good" })
    return result
end

MarketplaceService.ProcessReceipt = function(receiptInfo)
    local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
    if not player then
        return Enum.ProductPurchaseDecision.NotProcessedYet
    end
    local ok, result = pcall(grantProduct, player, receiptInfo)
    if not ok then
        warn("[MonetizationService] 영수증 처리 오류: " .. tostring(result))
        return Enum.ProductPurchaseDecision.NotProcessedYet
    end
    if result == "granted" or result == "duplicate" then
        return Enum.ProductPurchaseDecision.PurchaseGranted
    end
    warn("[MonetizationService] 영수증 처리 보류 (" .. tostring(result) .. ")")
    return Enum.ProductPurchaseDecision.NotProcessedYet
end

-- ── 연결 ────────────────────────────────────────────────────────────────────────
evRefreshPasses.OnServerEvent:Connect(function(player)
    task.spawn(function()
        local ok, err = pcall(Monet.refresh, player)
        if not ok then warn("[MonetizationService] refresh 오류: " .. tostring(err)) end
    end)
end)

Players.PlayerAdded:Connect(function(player)
    task.spawn(function()
        task.wait(0.2)
        if player.Parent then
            local ok, err = pcall(Monet.refresh, player)
            if not ok then warn("[MonetizationService] 초기 패스 확인 오류: " .. tostring(err)) end
        end
    end)
end)
for _, p in ipairs(Players:GetPlayers()) do
    task.spawn(function()
        if p.Parent then pcall(Monet.refresh, p) end
    end)
end
Players.PlayerRemoving:Connect(function(player)
    ownedPasses[player] = nil
end)
Kernel.on("profileReady", function(player)
    task.spawn(function()
        if player.Parent then
            applyPassGrants(player)
            Monet.sync(player)
        end
    end)
end)

Kernel.provide("Monetization", Monet)
print("[MonetizationService] 준비 완료 — 게임패스 " .. tostring(ShopBM.PASS_COUNT) .. "종 · 개발자 상품 " .. tostring(ShopBM.PRODUCT_COUNT) .. "종 (모든 ID 0 플레이스홀더 · ProcessReceipt 중복 방지)")
