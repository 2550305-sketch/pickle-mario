--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — EconomyService (Script, ServerScriptService.Server)
--
--  코인·XP·레벨·파편 · 상점(무기 26종·의상 73벌) 구매/장착 · 총 훈련/한계돌파 ·
--  인게임 업그레이드(50 + ⌊레벨/25⌋×25) · 7일 출석 · 일일 3 / 주간 2 미션(풀 50종)
--  모든 계산은 서버(프로필) 기준으로 검증하고, 바뀌면 ProfileSync 로 클라이언트에 보낸다.
--
--  원본 규칙 (fps/index.html v7.52)
--    · XP_KILL 15 · XP_WAVE 25 · XP_MATCH 30 · XP_WIN 80 · 필요 XP = 80 + (레벨-1)*40 · 레벨업 보너스 = coinGain(레벨*50)
--    · 버는 코인은 모두 coinGain = round(n * 0.5) (index.html:8503) — 출석 보상표(ATT_REWARDS)는 이미 절반 반영된 최종값
--    · 출석: 마지막 수령 +24h 뒤 다음 Day, +48h 넘기면 Day 1 (Missions.nextAttendanceDay)
--    · 일일 미션 3개(매일 0시 KST) · 주간 미션 2개(매주 월요일 0시 KST) — 풀 50종에서 뽑는다 (Missions.QUEST_DEFS)
--    · 총 훈련/한계돌파 비용·배율 — Weapons.wupCostCoins/wupCostFrag/wupMul (index.html:11054~11107)
--    · 상점 정렬: 기본순/낮은 가격순/높은 가격순/보유순 (SHOP_SORT_DEFS)
--
--  다른 서비스가 쓰는 API (Kernel 이름 "Economy")
--    Economy.addCoins(player, amount)      코인 증감 (이미 coinGain 적용된 값. 빈 공터에선 호출하지 않는다)
--    Economy.gainCoins(player, raw)        raw * COIN_RATE → addCoins
--    Economy.addXp(player, n)              XP + 레벨업 처리 (보너스 코인) → { level, ups, xp }
--    Economy.addFrags(player, n) · Economy.addTrophies(player, n)
--    Economy.bumpQuest(player, metric, amount)   미션 카운터 (실제 플레이 이벤트와 1:1)
--    Economy.canEquip(player, weaponId) → allowed, reason
--    Economy.addCoinsToRun — 없다(코인은 바로 프로필에 적립 — 원본 addMoney 와 같다)
-- ============================================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Outfits = require(Shared:WaitForChild("Outfits"))
local Missions = require(Shared:WaitForChild("Missions"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Modes = require(Shared:WaitForChild("Modes"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local P = GameConfig.PROGRESSION
local UP = GameConfig.UPGRADE

local remoteFolder = Remotes.serverFolder()
local evBuyWeapon = remoteFolder:WaitForChild(Remotes.BuyWeapon)
local evBuyOutfit = remoteFolder:WaitForChild(Remotes.BuyOutfit)
local evEquipOutfit = remoteFolder:WaitForChild(Remotes.EquipOutfit)
local evTrainWeapon = remoteFolder:WaitForChild(Remotes.TrainWeapon)
local evBuyUpgrade = remoteFolder:WaitForChild(Remotes.BuyUpgrade)
local evClaimAttendance = remoteFolder:WaitForChild(Remotes.ClaimAttendance)
local evClaimQuest = remoteFolder:WaitForChild(Remotes.ClaimQuest)
local evSetSettings = remoteFolder:WaitForChild(Remotes.SetSettings)
local evLoadout = remoteFolder:WaitForChild(Remotes.Loadout)
local evActionResult = remoteFolder:WaitForChild(Remotes.ActionResult)
local evToast = remoteFolder:WaitForChild(Remotes.Toast)
local evCompleteTutorial = remoteFolder:WaitForChild(Remotes.CompleteTutorial)

local Data = Kernel.waitFor("Data")

local Economy = {}

local function reply(player, payload)
    evActionResult:FireClient(player, payload)
end

local function toast(player, text, kind)
    evToast:FireClient(player, { text = text, kind = kind or "info" })
end

local function changed(player)
    Kernel.emit("profileChanged", player)
end

-- ── 코인 · XP · 파편 ──────────────────────────────────────────────────────────
-- 게임패스 배수 (VIP 코인 +25% · COIN_2X ×2) — MonetizationService 가 보유 패스를 안다.
-- ※ 빈 공터(공용·개인 공터, 보상 0)에서는 Monetization.coinMultiplier 가 항상 1 을 돌려주고,
--    애초에 빈 공터는 보상을 지급하지 않는다 (Economy.addCoins 자체가 불리지 않음).
local function coinMultFor(player, opts)
    if opts and opts.noBoost then return 1 end
    local Monet = Kernel.get("Monetization")
    if Monet and Monet.coinMultiplier then
        local ok, m = pcall(Monet.coinMultiplier, player)
        if ok and type(m) == "number" and m >= 1 then return m end
    end
    return 1
end

local function xpMultFor(player, opts)
    if opts and opts.noBoost then return 1 end
    local Monet = Kernel.get("Monetization")
    if Monet and Monet.xpMultiplier then
        local ok, m = pcall(Monet.xpMultiplier, player)
        if ok and type(m) == "number" and m >= 1 then return m end
    end
    return 1
end

function Economy.addCoins(player, amount, opts)
    local profile = Data.get(player)
    if not profile then return end
    amount = math.floor((tonumber(amount) or 0) + 0.5)
    if amount == 0 then return end
    if amount > 0 then
        amount = math.floor(amount * coinMultFor(player, opts) + 0.5)
    end
    profile.coins = math.max(0, profile.coins + amount)
    changed(player)
end

function Economy.gainCoins(player, raw)
    local amount = GameConfig.coinGain(raw)
    if amount > 0 then Economy.addCoins(player, amount) end
    return amount
end

function Economy.addFrags(player, n)
    local profile = Data.get(player)
    if not profile then return end
    n = math.floor((n or 0) + 0.5)
    if n <= 0 then return end
    profile.frags += n
    changed(player)
end

function Economy.addTrophies(player, n)
    local profile = Data.get(player)
    if not profile then return end
    n = math.floor((n or 0) + 0.5)
    if n <= 0 then return end
    profile.trophies += n
    changed(player)
end

-- addXP (index.html:8514) — 레벨업 루프 + 보너스 코인 coinGain(레벨*50)
function Economy.addXp(player, n, skipQuest, opts)
    local profile = Data.get(player)
    if not profile then return { level = 1, ups = 0, xp = 0 } end
    local amt = math.max(0, math.floor((n or 0) + 0.5))
    if amt == 0 then return { level = profile.level, ups = 0, xp = profile.xp } end
    if amt > 0 then
        amt = math.floor(amt * xpMultFor(player, opts) + 0.5)
    end
    profile.xp += amt
    if not skipQuest then
        Economy.bumpQuest(player, "xpEarned", amt)
    end
    local ups = 0
    while profile.xp >= GameConfig.xpNeedFor(profile.level) do
        profile.xp -= GameConfig.xpNeedFor(profile.level)
        profile.level += 1
        ups += 1
        profile.coins += GameConfig.levelUpBonus(profile.level)
    end
    changed(player)
    if ups > 0 then
        toast(player, "레벨 업! LV." .. tostring(profile.level) .. " · +₵ " .. tostring(GameConfig.levelUpBonus(profile.level)), "good")
    end
    return { level = profile.level, ups = ups, xp = profile.xp }
end

-- ── 미션 (일일 3 · 주간 2) ─────────────────────────────────────────────────────
-- 작은 결정적 난수 (키 문자열 → 시드) — 같은 날/주에는 같은 미션이 나오게
local function hashString(s)
    local h = 2166136261
    for i = 1, #s do
        h = bit32.bxor(h, string.byte(s, i))
        h = bit32.band(h * 16777619, 0xFFFFFFFF)
    end
    return h
end

local function makeRng(seed)
    local state = seed % 0x7FFFFFFF
    if state == 0 then state = 12345 end
    return function(n)
        state = (state * 1103515245 + 12345) % 0x80000000
        return (math.floor(state / 65536) % n) + 1
    end
end

local function pickQuests(pool, count, key)
    local rng = makeRng(hashString(key .. "|" .. pool))
    local src = {}
    for _, qd in ipairs(Missions.POOL[pool]) do src[#src + 1] = qd.id end
    local out = {}
    for _ = 1, math.min(count, #src) do
        local idx = rng(#src)
        out[#out + 1] = table.remove(src, idx)
    end
    return out
end

local function rollPool(profile, poolKey, listKey, count, key)
    local q = profile.quests
    if q[poolKey] == key and #q[listKey] > 0 then return false end
    -- 이전 풀의 진행도·수령 기록 정리
    for _, id in ipairs(q[listKey]) do
        q.progress[id] = nil
        q.claimed[id] = nil
    end
    q[poolKey] = key
    q[listKey] = pickQuests(poolKey == "day" and "d" or "w", count, key)
    for _, id in ipairs(q[listKey]) do
        if q.progress[id] == nil then q.progress[id] = 0 end
    end
    return true
end

-- 날짜·주차가 바뀌었으면 새 미션을 뽑는다 (원본 ensureQuests)
function Economy.ensureQuests(player)
    local profile = Data.get(player)
    if not profile then return end
    local now = os.time()
    local dayKey = Missions.dayKey(now)
    local weekKey = Missions.weekKey(now)
    local a = rollPool(profile, "day", "daily", Missions.DAILY_COUNT, dayKey)
    local b = rollPool(profile, "week", "weekly", Missions.WEEKLY_COUNT, weekKey)
    if a or b then changed(player) end
end

-- 모든 활성 미션 목록 { {def=, progress=, claimed=} }
function Economy.activeQuests(player)
    local profile = Data.get(player)
    local out = {}
    if not profile then return out end
    for _, id in ipairs(profile.quests.daily) do
        local def = Missions.get(id)
        if def then out[#out + 1] = { def = def, progress = profile.quests.progress[id] or 0, claimed = profile.quests.claimed[id] == true } end
    end
    for _, id in ipairs(profile.quests.weekly) do
        local def = Missions.get(id)
        if def then out[#out + 1] = { def = def, progress = profile.quests.progress[id] or 0, claimed = profile.quests.claimed[id] == true } end
    end
    return out
end

-- 미션 카운터 증가 — 같은 metric 을 쓰는 모든 활성 미션에 반영한다 (원본 questBump)
local questDirtySync = {}
function Economy.bumpQuest(player, metric, amount)
    local profile = Data.get(player)
    if not profile or type(metric) ~= "string" then return end
    amount = amount or 1
    if amount <= 0 then return end
    local changedAny = false
    for _, id in ipairs(profile.quests.daily) do
        local def = Missions.get(id)
        if def and def.metric == metric and not profile.quests.claimed[id] then
            local cur = profile.quests.progress[id] or 0
            if cur < def.target then
                profile.quests.progress[id] = math.min(def.target, cur + amount)
                changedAny = true
            end
        end
    end
    for _, id in ipairs(profile.quests.weekly) do
        local def = Missions.get(id)
        if def and def.metric == metric and not profile.quests.claimed[id] then
            local cur = profile.quests.progress[id] or 0
            if cur < def.target then
                profile.quests.progress[id] = math.min(def.target, cur + amount)
                changedAny = true
            end
        end
    end
    if changedAny then
        Data.touch(player) -- 진행도가 바뀌면 저장 예약
        questDirtySync[player] = true -- 1.5초 안에 한 번 ProfileSync (미션 화면 진행도 갱신)
        Kernel.emit("questProgress", player)
    end
end

function Economy.claimQuest(player, questId)
    Economy.ensureQuests(player)
    local profile = Data.get(player)
    if not profile or type(questId) ~= "string" then return false, "bad_quest" end
    local def = Missions.get(questId)
    if not def then return false, "bad_quest" end
    local inDaily = table.find(profile.quests.daily, questId) ~= nil
    local inWeekly = table.find(profile.quests.weekly, questId) ~= nil
    if not inDaily and not inWeekly then return false, "not_active" end
    if profile.quests.claimed[questId] then return false, "already" end
    local prog = profile.quests.progress[questId] or 0
    if prog < def.target then return false, "not_done" end
    profile.quests.claimed[questId] = true
    profile.coins += def.coin
    Economy.addXp(player, def.xp, true)
    changed(player)
    return true, nil, def
end

-- ── 7일 출석 ──────────────────────────────────────────────────────────────────
function Economy.claimAttendance(player)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local nowMs = os.time() * 1000
    local day, waitSec = Missions.nextAttendanceDay(profile.attendance, nowMs)
    if not day then return false, "wait", waitSec end
    local reward = Missions.ATT_REWARDS[day]
    if not reward then return false, "bad_day" end
    profile.attendance.last = nowMs
    profile.attendance.streak = day >= 7 and 0 or day
    profile.coins += reward.coin or 0
    if (reward.xp or 0) > 0 then
        Economy.addXp(player, reward.xp)
    end
    profile.trophies += 0
    changed(player)
    return true, nil, { day = day, coin = reward.coin or 0, xp = reward.xp or 0, special = reward.special == true }
end

-- ── 무기 · 의상 ───────────────────────────────────────────────────────────────
function Economy.storyCampAllClear(player, camp)
    local profile = Data.get(player)
    return StoryData.campAllClear(profile, camp)
end

-- 보유·해금 상태까지 포함해 지금 장착할 수 있는 무기인가
function Economy.canEquip(player, weaponId)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local def = Weapons.get(weaponId)
    if not def then return false, "unknown" end
    local isAdmin = GameConfig.isAdmin(player)
    local storyUnlocked = (profile.story and profile.story.secretWeapon == true) or (profile.ownedWeapons[weaponId] == true)
    local ok, reason = Weapons.canUse(def, isAdmin, storyUnlocked)
    if not ok then return false, reason end
    if def.adminOnly then return true, nil end
    if def.storyOnly then
        if storyUnlocked then return true, nil end
        return false, "story_locked"
    end
    if profile.ownedWeapons[weaponId] then return true, nil end
    return false, "not_owned"
end

-- 장착 무기 저장 (CombatService 의 Equip 처리에서 호출)
function Economy.setEquippedWeapon(player, weaponId)
    local profile = Data.get(player)
    if not profile then return false end
    profile.weaponId = weaponId
    changed(player)
    return true
end

function Economy.buyWeapon(player, weaponId)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local def = Weapons.get(weaponId)
    if not def then return false, "unknown" end
    if def.adminOnly then return false, "admin_only" end
    if def.storyOnly then return false, "story_locked" end
    if not Weapons.buyable(def) then return false, (profile.ownedWeapons[weaponId] and "already" or "not_buyable") end
    if profile.ownedWeapons[weaponId] then return false, "already" end
    if profile.coins < def.price then return false, "coins" end
    profile.coins -= def.price
    profile.ownedWeapons[weaponId] = true
    Economy.bumpQuest(player, "weaponUnlocks", 1)
    changed(player)
    return true, nil, def
end

function Economy.buyOutfit(player, outfitId)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local o = Outfits.get(outfitId)
    if not o then return false, "unknown" end
    if o.adminOnly then return false, "admin_only" end
    if o.storyOnly then return false, "story_only" end
    if profile.ownedOutfits[outfitId] then return false, "already" end
    if profile.coins < o.price then return false, "coins" end
    profile.coins -= o.price
    profile.ownedOutfits[outfitId] = true
    Economy.bumpQuest(player, "outfitBuys", 1)
    changed(player)
    return true, nil, o
end

function Economy.equipOutfit(player, slot, outfitId)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    if slot ~= "hat" and slot ~= "top" and slot ~= "bottom" then return false, "bad_slot" end
    if outfitId == nil or outfitId == "" then
        profile.equipped[slot] = ""
        changed(player)
        return true, nil
    end
    local o = Outfits.get(outfitId)
    if not o or o.slot ~= slot then return false, "bad_outfit" end
    local isAdmin = GameConfig.isAdmin(player)
    local owned = Outfits.owned(outfitId, isAdmin, profile.ownedOutfits, function(camp)
        return StoryData.campAllClear(profile, camp)
    end)
    if not owned then return false, "not_owned" end
    profile.equipped[slot] = outfitId
    changed(player)
    return true, nil
end

-- 세트 장착: 부위별 옷을 모두 확인한 뒤 한 번에 입힌다 (하나라도 틀리면 아무것도 바꾸지 않는다). "" = 벗기
function Economy.equipSet(player, ids)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local isAdmin = GameConfig.isAdmin(player)
    local want, count = {}, 0
    for _, slot in ipairs({ "hat", "top", "bottom" }) do
        local id = ids[slot]
        if id ~= nil then
            if type(id) ~= "string" then return false, "bad_outfit" end
            if id ~= "" then
                local o = Outfits.get(id)
                if not o or o.slot ~= slot then return false, "bad_outfit" end
                if not Outfits.owned(id, isAdmin, profile.ownedOutfits, function(camp) return StoryData.campAllClear(profile, camp) end) then
                    return false, "not_owned"
                end
            end
            want[slot] = id
            count += 1
        end
    end
    if count == 0 then return false, "bad_outfit" end
    for slot, id in pairs(want) do profile.equipped[slot] = id end
    changed(player)
    return true, nil
end

-- ── 총 훈련/강화/한계돌파 ─────────────────────────────────────────────────────
function Economy.trainWeapon(player, weaponId)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local def = Weapons.get(weaponId)
    if not def then return false, "unknown" end
    local can, reason = Economy.canEquip(player, weaponId)
    if not can then return false, reason end
    local lv = profile.wlv[weaponId] or 0
    if lv >= Weapons.WUP_HARD_MAX then return false, "max" end
    local costC = Weapons.wupCostCoins(lv)
    local costF = Weapons.wupCostFrag(lv)
    if profile.coins < costC then return false, "coins" end
    if profile.frags < costF then return false, "frags" end
    profile.coins -= costC
    profile.frags -= costF
    profile.wlv[weaponId] = lv + 1
    changed(player)
    return true, nil, { lv = lv + 1, costCoins = costC, costFrags = costF }
end

-- ── 인게임 업그레이드 (에너지 ◆ 사용) ────────────────────────────────────────
function Economy.buyUpgrade(player, kind)
    if kind ~= "gun" and kind ~= "hp" then return false, "bad_kind" end
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    local ModesSvc = Kernel.get("Modes")
    local Combat = Kernel.get("Combat")
    if not (ModesSvc and Combat) then return false, "not_ready" end
    if not ModesSvc.canUpgrade(player) then return false, "not_in_run" end
    local cost = GameConfig.upgradeCost(profile.level)
    if ModesSvc.getGold(player) < cost then return false, "gold" end
    ModesSvc.spendGold(player, cost)
    local newLv
    if kind == "gun" then
        newLv = Combat.getGunLv(player) + 1
        Combat.setGunLv(player, newLv)
    else
        newLv = Combat.getHpLv(player) + 1
        Combat.setHpLv(player, newLv)
        Combat.addMaxHp(player, UP.HP_ADD, UP.HP_HEAL)
    end
    Economy.bumpQuest(player, "upgradesBought", 1)
    return true, nil, { kind = kind, lv = newLv, cost = cost,
        dmgBonus = kind == "gun" and newLv * UP.GUN_DMG_PER_LV or nil,
        maxHp = Combat.getMaxHp(player) }
end

-- ── 장비 프리셋 (FAST_LOADOUT 게임패스: 기본 1칸 + 3칸 = 4칸) ──────────────────────
local function loadoutSlotsFor(player)
    local Monet = Kernel.get("Monetization")
    if Monet and Monet.loadoutSlots then
        local ok, n = pcall(Monet.loadoutSlots, player)
        if ok and type(n) == "number" then return n end
    end
    return 1
end

function Economy.saveLoadout(player, slot)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    slot = math.floor(tonumber(slot) or 0)
    if slot < 1 or slot > 4 then return false, "bad_slot" end
    if slot > loadoutSlotsFor(player) then return false, "pass" end
    profile.loadouts[slot] = {
        weaponId = profile.weaponId,
        hat = profile.equipped.hat or "",
        top = profile.equipped.top or "",
        bottom = profile.equipped.bottom or "",
    }
    changed(player)
    return true, nil, { slot = slot }
end

function Economy.loadLoadout(player, slot)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    slot = math.floor(tonumber(slot) or 0)
    if slot < 1 or slot > 4 then return false, "bad_slot" end
    if slot > loadoutSlotsFor(player) then return false, "pass" end
    local lo = profile.loadouts[slot]
    if type(lo) ~= "table" then return false, "empty" end
    -- 무기: 지금 들 수 있는 무기면 장착 무기 교체 (CombatService 가 실제 탄창·속성 반영)
    if type(lo.weaponId) == "string" then
        local can = Economy.canEquip(player, lo.weaponId)
        if can then
            profile.weaponId = lo.weaponId
            local Combat = Kernel.get("Combat")
            if Combat and Combat.forceEquip then
                pcall(Combat.forceEquip, player, lo.weaponId)
            end
        end
    end
    -- 의상: 보유·해금된 것만 슬롯별 적용
    for _, slotName in ipairs({ "hat", "top", "bottom" }) do
        local id = lo[slotName]
        if type(id) == "string" and id ~= "" then
            local o = Outfits.get(id)
            if o and o.slot == slotName then
                local owned = Outfits.owned(id, GameConfig.isAdmin(player), profile.ownedOutfits, function(camp)
                    return StoryData.campAllClear(profile, camp)
                end)
                if owned then profile.equipped[slotName] = id end
            end
        end
    end
    changed(player)
    return true, nil, { slot = slot, weaponId = profile.weaponId }
end

evLoadout.OnServerEvent:Connect(function(player, payload)
    if type(payload) ~= "table" then return end
    local ok, a, b, c = pcall(function()
        if payload.action == "save" then
            return Economy.saveLoadout(player, payload.slot)
        elseif payload.action == "load" then
            return Economy.loadLoadout(player, payload.slot)
        end
        return false, "bad_action"
    end)
    if not ok then
        warn("[EconomyService] loadout 오류: " .. tostring(a))
        reply(player, { ok = false, action = "loadout", reason = "error" })
    elseif not a then
        reply(player, { ok = false, action = "loadout", reason = b or "fail", extra = c })
    else
        reply(player, { ok = true, action = "loadout", extra = c })
        if payload.action == "load" then
            toast(player, "프리셋 " .. tostring(payload.slot) .. " 불러오기 완료", "good")
        else
            toast(player, "프리셋 " .. tostring(payload.slot) .. " 저장 완료", "good")
        end
    end
end)

-- ── 첫 접속 튜토리얼 완료 (v7.53) ───────────────────────────────────────────
--   완료·건너뛰기 모두 tutorialDone = true 로 저장하되, 보상(+150₵)은 끝까지 마쳤을 때 1회만 지급한다 (건너뛰면 없음 · 원본과 같음).
--   이미 완료한 계정이 다시 부르면(설정 → 튜토리얼 다시 보기 등) 아무 것도 바꾸지 않고 already 만 알려 준다.
function Economy.completeTutorial(player, skipped)
    local profile = Data.get(player)
    if not profile then return false, "no_profile" end
    if profile.tutorialDone == true then
        return true, nil, { already = true, coin = 0 }
    end
    profile.tutorialDone = true
    local reward = skipped and 0 or GameConfig.TUTORIAL.COMPLETE_COIN
    profile.coins += reward
    changed(player)
    return true, nil, { already = false, coin = reward, skipped = skipped == true }
end

-- ── 설정 저장 ─────────────────────────────────────────────────────────────────
function Economy.setSettings(player, payload)
    local profile = Data.get(player)
    if not profile or type(payload) ~= "table" then return false, "bad" end
    local s = profile.settings
    local n
    n = tonumber(payload.sens); if n and n == n then s.sens = math.clamp(n, 0.3, 3) end
    n = tonumber(payload.bgm); if n and n == n then s.bgm = math.clamp(math.floor(n + 0.5), 0, 100) end
    n = tonumber(payload.sfx); if n and n == n then s.sfx = math.clamp(math.floor(n + 0.5), 0, 100) end
    n = tonumber(payload.shake); if n and n == n then s.shake = math.clamp(n, 0, 2) end
    -- 그래픽 품질(해상도) 설정은 없다 (로블록스 기본 메뉴에서 조절)
    if type(payload.lobbyFloat) == "boolean" then s.lobbyFloat = payload.lobbyFloat end
    if type(payload.sprintLock) == "boolean" then s.sprintLock = payload.sprintLock end
    if type(payload.hideOutfit) == "boolean" then s.hideOutfit = payload.hideOutfit end
    if type(payload.shopSortWeapon) == "string" then s.shopSort.weapon = payload.shopSortWeapon end
    if type(payload.shopSortOutfit) == "string" then s.shopSort.outfit = payload.shopSortOutfit end
    changed(player)
    return true, nil
end

-- ── RemoteEvent 처리 ──────────────────────────────────────────────────────────
local function handle(player, action, fn)
    local ok, a, b, c = pcall(fn)
    if not ok then
        warn("[EconomyService] " .. tostring(action) .. " 오류: " .. tostring(a))
        reply(player, { ok = false, action = action, reason = "error" })
        return
    end
    if not a then
        reply(player, { ok = false, action = action, reason = b or "fail", extra = c })
    else
        reply(player, { ok = true, action = action, extra = c })
    end
end

evBuyWeapon.OnServerEvent:Connect(function(player, weaponId)
    if type(weaponId) ~= "string" then return end
    handle(player, "buyWeapon", function()
        local ok, reason, def = Economy.buyWeapon(player, weaponId)
        if ok then toast(player, def.name .. " 구매 완료 · -₵ " .. tostring(def.price), "good") end
        return ok, reason, def and { price = def.price } or nil
    end)
end)

evBuyOutfit.OnServerEvent:Connect(function(player, outfitId)
    if type(outfitId) ~= "string" then return end
    handle(player, "buyOutfit", function()
        local ok, reason, o = Economy.buyOutfit(player, outfitId)
        if ok then toast(player, o.name .. " 구매 완료 · -₵ " .. tostring(o.price), "good") end
        return ok, reason, o and { price = o.price } or nil
    end)
end)

evEquipOutfit.OnServerEvent:Connect(function(player, payload)
    if type(payload) ~= "table" then return end
    handle(player, "equipOutfit", function()
        if type(payload.set) == "table" then return Economy.equipSet(player, payload.set) end
        return Economy.equipOutfit(player, payload.slot, payload.id)
    end)
end)

evTrainWeapon.OnServerEvent:Connect(function(player, weaponId)
    if type(weaponId) ~= "string" then return end
    handle(player, "trainWeapon", function()
        local ok, reason, info = Economy.trainWeapon(player, weaponId)
        if ok then
            local def = Weapons.get(weaponId)
            toast(player, (def and def.name or weaponId) .. " 훈련 Lv." .. tostring(info.lv) .. " · -₵ " .. tostring(info.costCoins), "good")
        end
        return ok, reason, info
    end)
end)

evBuyUpgrade.OnServerEvent:Connect(function(player, kind)
    if type(kind) ~= "string" then return end
    handle(player, "buyUpgrade", function()
        local ok, reason, info = Economy.buyUpgrade(player, kind)
        if ok then
            if kind == "gun" then
                toast(player, "총 업그레이드 Lv." .. tostring(info.lv) .. " · 피해 +" .. tostring(math.floor(info.lv * 18 + 0.5)) .. "%", "good")
            else
                toast(player, "체력 업그레이드 Lv." .. tostring(info.lv) .. " · 최대 HP " .. tostring(info.maxHp), "good")
            end
        end
        return ok, reason, info
    end)
end)

evClaimAttendance.OnServerEvent:Connect(function(player)
    handle(player, "claimAttendance", function()
        local ok, reason, info = Economy.claimAttendance(player)
        if ok then
            toast(player, string.format("%d일차 출석 보상 · +₵ %d%s", info.day, info.coin,
                info.xp > 0 and (" · +" .. tostring(info.xp) .. " XP") or ""), "good")
        end
        return ok, reason, info
    end)
end)

evClaimQuest.OnServerEvent:Connect(function(player, questId)
    if type(questId) ~= "string" then return end
    handle(player, "claimQuest", function()
        local ok, reason, def = Economy.claimQuest(player, questId)
        if ok then
            toast(player, "미션 완료 · " .. def.ko .. " · +₵ " .. tostring(def.coin) .. " · +" .. tostring(def.xp) .. " XP", "good")
        end
        return ok, reason, def and { coin = def.coin, xp = def.xp } or nil
    end)
end)

evSetSettings.OnServerEvent:Connect(function(player, payload)
    handle(player, "setSettings", function()
        return Economy.setSettings(player, payload)
    end)
end)

evCompleteTutorial.OnServerEvent:Connect(function(player, payload)
    -- 클라이언트는 건너뛰기만 알릴 수 있다. 완료와 보상은 웨이브를 지켜본 ModeService 가 부른다
    handle(player, "completeTutorial", function()
        local ok, reason, info = Economy.completeTutorial(player, true)
        if ok and info and info.already ~= true then
            toast(player, "튜토리얼을 건너뛰었어요 — 설정에서 다시 볼 수 있어요", "info")
        end
        return ok, reason, info
    end)
end)

-- 접속하면 미션 날짜를 확인하고 한 번 동기화
Kernel.on("profileReady", function(player)
    Economy.ensureQuests(player)
    changed(player)
end)

-- 1분마다 날짜/주차 변경 확인 (자정 넘김 대비) + 미션 진행도 ProfileSync(1.5초 묶음)
task.spawn(function()
    local acc = 0
    while true do
        task.wait(0.5)
        acc += 0.5
        if acc >= 1.5 then
            acc = 0
            for player in pairs(questDirtySync) do
                if player.Parent and Data.isReady(player) then
                    Data.sync(player)
                end
                questDirtySync[player] = nil
            end
        end
    end
end)

task.spawn(function()
    while true do
        task.wait(60)
        for _, player in ipairs(Players:GetPlayers()) do
            if Data.isReady(player) then
                local ok, err = pcall(Economy.ensureQuests, player)
                if not ok then warn("[EconomyService] ensureQuests: " .. tostring(err)) end
            end
        end
    end
end)

Kernel.provide("Economy", Economy)
print("[EconomyService] 준비 완료 — 상점 · 훈련 · 출석 · 미션(50종)")
