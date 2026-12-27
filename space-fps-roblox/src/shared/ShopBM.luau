--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ShopBM (ModuleScript, ReplicatedStorage.Shared)
--  v7.52 로블록스 퀄리티 업그레이드 — 수익화 BM (최종 구성)
--
--   · 게임패스 5종 (영구 1회 · gamePassId = 0 플레이스홀더)
--       VIP          — 코인 +25% · XP +25% · 금/시안 VIP 태그                  (제안가 399 R$)
--       COIN_2X      — 게임에서 버는 코인 2배 (빈 공터 보상 0 에는 적용 안 함)   (제안가 499 R$)
--       XP_2X        — 게임에서 버는 XP 2배                                    (제안가 399 R$)
--       FAST_LOADOUT — 장비 프리셋 확장: 기본 1칸 + 3칸 = 4칸 저장/불러오기      (제안가 299 R$)
--       STARTER_PACK — 초보 지원 1회 지급: 코인 2,000 · 강화 파편 10 · 추천 총 3종 (제안가 199 R$)
--
--   · 개발자 상품 6종 (반복 구매 · productId = 0 플레이스홀더)
--       REVIVE_PVE  — 제안가 9 Robux · PvE 전용 즉시 부활
--                       허용: ai(AI 대전) · survival_solo(솔로 서바이벌) · survival_coop(다인 서바이벌) · story(스토리)
--                       차단: battle(사람 대 사람 PvP) · lot_public(공용 공터 FFA) · lot_private(개인 공터) · range(사격장)
--       coins_small / coins_medium / coins_large — 코인 1,000 / 3,500 / 10,000
--       frags_small / frags_large                — 강화 파편 15 / 50
--
--  ※ 모든 ID 는 0 이다. 0 인 상태에서 구매를 누르면 MarketplaceService 를 부르지 않고
--    "출시 전 준비 중 (ID 미연결)" 토스트만 띄운다 (오류 없음). README 체크리스트에서 ID 를 붙여 넣는다.
--  ※ 가격은 표시용 '제안가'다 — 실제 Robux 가격은 Creator Dashboard 의 각 패스/상품에서 정한다.
-- ============================================================================

local ShopBM = {}

ShopBM.REVIVE_KEY = "REVIVE_PVE"
ShopBM.REVIVE_PRICE_ROBUX = 9

-- ── PvE 전용 부활 — 허용 / 차단 모드 (사용자 최종 기준 키 이름 그대로) ─────────────────
ShopBM.REVIVE_ALLOWED_MODES = {
    ai = true,              -- AI 대전 (이 게임 내부 모드 id: bot_duel)
    survival_solo = true,   -- 솔로 서바이벌
    survival_coop = true,   -- 다인 서바이벌 (내부 모드 id: survival_multi)
    story = true,           -- 스토리 모드
}
ShopBM.REVIVE_BLOCKED_MODES = {
    battle = true,          -- 사람 대 사람 PvP 로 분류되는 배틀 모드 — 부활 불가
    lot_public = true,      -- 공용 공터 FFA
    lot_private = true,     -- 개인 공터
    range = true,           -- 사격장 (비전투)
}

-- 이 게임의 모드 id (Modes.PLAY_MODES) → 부활 판정 키
ShopBM.REVIVE_MODE_ALIAS = {
    bot_duel = "ai",
    survival_solo = "survival_solo",
    survival_multi = "survival_coop",
    story = "story",
    battle = "battle",
    public_lot = "lot_public",
    private_lot = "lot_private",
    range = "range",
}

function ShopBM.reviveKey(modeId)
    if modeId == nil then return nil end
    return ShopBM.REVIVE_MODE_ALIAS[modeId] or modeId
end

-- 이 모드에서 9 R$ 즉시 부활을 쓸 수 있는가? (차단 모드는 허용 목록보다 항상 우선 — 엄격 차단)
function ShopBM.canReviveInMode(modeId)
    local key = ShopBM.reviveKey(modeId)
    if key == nil then return false end
    if ShopBM.REVIVE_BLOCKED_MODES[key] == true then return false end
    return ShopBM.REVIVE_ALLOWED_MODES[key] == true
end

-- ── 게임패스 5종 ──────────────────────────────────────────────────────────────
ShopBM.GAMEPASSES = {
    {
        key = "VIP", gamePassId = 0, id = 0, name = "VIP 패스", en = "VIP Pass",
        priceRobux = 399, -- 제안가 (Robux)
        desc = "코인 +25% · XP +25% · 금/시안 VIP 태그", enDesc = "+25% coins · +25% XP · gold/cyan VIP tag",
        color = 0xffc23d, icon = "VIP",
    },
    {
        key = "COIN_2X", gamePassId = 0, id = 0, name = "코인 2배", en = "2x Coins",
        priceRobux = 499, -- 제안가 (Robux)
        desc = "게임에서 버는 코인 2배 (빈 공터 보상 0 에는 적용 안 함)", enDesc = "2x coins earned (never applied to the reward-free lot)",
        color = 0xffd166, icon = "₵2X",
    },
    {
        key = "XP_2X", gamePassId = 0, id = 0, name = "XP 2배", en = "2x XP",
        priceRobux = 399, -- 제안가 (Robux)
        desc = "게임에서 버는 XP 2배", enDesc = "2x XP earned",
        color = 0x38e8ff, icon = "XP2X",
    },
    {
        key = "FAST_LOADOUT", gamePassId = 0, id = 0, name = "장비 프리셋 확장", en = "Loadout Presets",
        priceRobux = 299, -- 제안가 (Robux)
        desc = "장비 프리셋 1칸 → 4칸 확장 (무기·모자·상의·바지 조합 저장/불러오기 · 설정 탭)", enDesc = "Expand loadout presets from 1 to 4 slots",
        color = 0x4dff9e, icon = "PRESET",
    },
    {
        key = "STARTER_PACK", gamePassId = 0, id = 0, name = "스타터 팩", en = "Starter Pack",
        priceRobux = 199, -- 제안가 (Robux)
        desc = "초보 지원 1회 지급: 코인 2,000 · 강화 파편 10 · 추천 총 3종(smg · shotgun · carbine)", enDesc = "One-time starter grant: 2,000 coins, 10 frags, 3 recommended guns",
        color = 0xff8a3d, icon = "START",
    },
}
ShopBM.PASS_COUNT = #ShopBM.GAMEPASSES

-- ── 개발자 상품 6종 ───────────────────────────────────────────────────────────
ShopBM.PRODUCTS = {
    {
        key = "REVIVE_PVE", productId = 0, id = 0, kind = "revive", amount = 1,
        name = "PvE 즉시 부활", en = "PvE Instant Revive", priceRobux = 9, -- 제안가 9 Robux (사용자 확정)
        desc = "AI 대전 · 서바이벌 · 스토리에서 쓰러졌을 때 9 R$ 즉시 부활 (체력 100% + 짧은 무적). 배틀(PvP)·빈 공터·사격장에서는 사용 불가",
        enDesc = "Revive instantly in AI duel, survival and story only (100% HP + brief invulnerability). Blocked in PvP battle, lots and range.",
        color = 0xff5d7f, icon = "REVIVE", reviveAllowed = ShopBM.REVIVE_ALLOWED_MODES, reviveBlocked = ShopBM.REVIVE_BLOCKED_MODES,
    },
    {
        key = "coins_small", productId = 0, id = 0, kind = "coins", amount = 1000,
        name = "코인 1,000", en = "1,000 Coins", priceRobux = 99, desc = "코인 1,000₵ 즉시 지급 (게임패스 배수 없이 표기 수량 그대로)", color = 0xffd166, icon = "₵",
    },
    {
        key = "coins_medium", productId = 0, id = 0, kind = "coins", amount = 3500,
        name = "코인 3,500", en = "3,500 Coins", priceRobux = 299, desc = "코인 3,500₵ 즉시 지급 (게임패스 배수 없이 표기 수량 그대로)", color = 0xffd166, icon = "₵",
    },
    {
        key = "coins_large", productId = 0, id = 0, kind = "coins", amount = 10000,
        name = "코인 10,000", en = "10,000 Coins", priceRobux = 799, desc = "코인 10,000₵ 즉시 지급 (게임패스 배수 없이 표기 수량 그대로)", color = 0xffd166, icon = "₵",
    },
    {
        key = "frags_small", productId = 0, id = 0, kind = "frags", amount = 15,
        name = "강화 파편 15", en = "15 Upgrade Frags", priceRobux = 149, desc = "총 훈련·한계돌파에 쓰는 강화 파편 15개 즉시 지급", color = 0x9d7bff, icon = "◆",
    },
    {
        key = "frags_large", productId = 0, id = 0, kind = "frags", amount = 50,
        name = "강화 파편 50", en = "50 Upgrade Frags", priceRobux = 399, desc = "총 훈련·한계돌파에 쓰는 강화 파편 50개 즉시 지급", color = 0x9d7bff, icon = "◆",
    },
}
ShopBM.PRODUCT_COUNT = #ShopBM.PRODUCTS

-- ── 밸런스 상수 ───────────────────────────────────────────────────────────────
ShopBM.VIP_COIN_BONUS = 0.25
ShopBM.VIP_XP_BONUS = 0.25
ShopBM.COIN_2X_MULT = 2
ShopBM.XP_2X_MULT = 2
ShopBM.STARTER_COINS = 2000
ShopBM.STARTER_FRAGS = 10
ShopBM.STARTER_WEAPONS = { "smg", "shotgun", "carbine" }
ShopBM.LOADOUT_BASE_SLOTS = 1
ShopBM.LOADOUT_PASS_SLOTS = 4 -- FAST_LOADOUT 보유 시 4칸 (기본 1 + 확장 3)

local PASS_BY_KEY = {}
for _, p in ipairs(ShopBM.GAMEPASSES) do PASS_BY_KEY[p.key] = p end
local PRODUCT_BY_KEY = {}
for _, p in ipairs(ShopBM.PRODUCTS) do PRODUCT_BY_KEY[p.key] = p end

function ShopBM.getPass(key)
    return PASS_BY_KEY[key]
end

function ShopBM.getProduct(key)
    return PRODUCT_BY_KEY[key]
end

-- ProcessReceipt: receiptInfo.ProductId 로 상품 찾기 (id > 0 인 상품만 일치)
function ShopBM.getProductByProductId(productId)
    productId = tonumber(productId)
    if productId == nil or productId <= 0 then return nil end
    for _, p in ipairs(ShopBM.PRODUCTS) do
        if (p.productId or 0) > 0 and p.productId == productId then return p end
    end
    return nil
end

function ShopBM.entryId(entry)
    if type(entry) ~= "table" then return 0 end
    return tonumber(entry.gamePassId or entry.productId or entry.id or 0) or 0
end

function ShopBM.isLinked(entry)
    return ShopBM.entryId(entry) > 0
end

-- id == 0 일 때 보여 주는 안내 문구 (토스트/푸터)
function ShopBM.unlinkedText(entry)
    if type(entry) == "table" and entry.key == ShopBM.REVIVE_KEY then
        return "출시 전 준비 중 (9 Robux 부활 상품 ID 미연결)"
    end
    return "출시 전 준비 중 (ID 미연결)"
end

-- 게임패스 배수 (보유 표: { VIP = true, COIN_2X = true, ... })
function ShopBM.coinMultiplier(passes)
    if type(passes) ~= "table" then return 1 end
    local m = 1
    if passes.VIP then m *= (1 + ShopBM.VIP_COIN_BONUS) end
    if passes.COIN_2X then m *= ShopBM.COIN_2X_MULT end
    return m
end

function ShopBM.xpMultiplier(passes)
    if type(passes) ~= "table" then return 1 end
    local m = 1
    if passes.VIP then m *= (1 + ShopBM.VIP_XP_BONUS) end
    if passes.XP_2X then m *= ShopBM.XP_2X_MULT end
    return m
end

-- 장비 프리셋 슬롯 수 (기본 1칸 · FAST_LOADOUT 패스 보유 시 4칸)
function ShopBM.loadoutSlots(passes)
    if type(passes) == "table" and passes.FAST_LOADOUT then
        return ShopBM.LOADOUT_PASS_SLOTS
    end
    return ShopBM.LOADOUT_BASE_SLOTS
end

return ShopBM
