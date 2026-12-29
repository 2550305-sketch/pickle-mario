--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — DataService (Script, ServerScriptService.Server)
--
--  로그인 UI 없음 — 로블록스 UserId 로 바로 입장·저장한다.
--  DataStoreService 키 = "u_" .. player.UserId  (원본 계정 저장 picklefps.v2.db 의 Roblox 판)
--
--  저장 항목 (원본 account 필드 + 이식 추가분)
--    coins(원본 money) · xp · level · frags(강화 파편) · trophies(승리·보스 누적) · tutorialDone(첫 접속 튜토리얼 완료)
--    ownedWeapons[weaponId]=true · weaponId(장착 총)
--    ownedOutfits[outfitId]=true · equipped={hat,top,bottom}
--    wlv[weaponId]=총 훈련 레벨 (gunLv/hpLv 는 판마다 0 에서 시작하는 인게임 업그레이드라 저장하지 않는다)
--    attendance={streak,last(ms)} · quests={day,week,daily[],weekly[],progress{},claimed{}}
--    story={cleared[key]=true,last,secretWeapon} · settings={sens,bgm,sfx,shake,quality,shopSort{weapon,outfit}} · stats{...}
--
--  ※ Studio 에서 API Services 가 꺼져 있으면 GetAsync/SetAsync 가 실패한다.
--     모든 저장 호출을 pcall 로 감싸고, 실패하면 경고만 남기고 '메모리 폴백'(서버가 켜져 있는 동안
--     RAM 안에 저장)으로 계속 동작한다 → 오류 없이 플레이·구매·퀘스트 전부 동작한다.
--
--  다른 서비스가 쓰는 API (Kernel 이름 "Data")
--    Data.get(player)              프로필 표 (로드 끝날 때까지 최대 15초 대기)
--    Data.sync(player)             클라이언트로 ProfileSync + 플레이어 속성(Coins/Level/Xp/XpNeed) 갱신
--    Data.touch(player)            저장 예약 (4초 디바운스 + 30초 주기 저장 + 퇴장/종료 시 저장)
--    Data.snapshot(player)         클라이언트에 보낼 사본
--    Data.getStoreMode()           "datastore" | "memory"
--    Data.saveNow(player)          즉시 저장 (pcall)
-- ============================================================================

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Outfits = require(Shared:WaitForChild("Outfits"))
local Missions = require(Shared:WaitForChild("Missions"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local ATTRS = GameConfig.ATTRS
local P = GameConfig.PROGRESSION

local remoteFolder = Remotes.serverFolder()
local evProfileSync = remoteFolder:WaitForChild(Remotes.ProfileSync)

local STORE_NAME = "SpaceFPS_Roblox_v1"
local KEY_PREFIX = "u_"

-- ── DataStore 준비 (실패해도 계속) ────────────────────────────────────────────
-- An unpublished place in Studio never has DataStores: that is expected there, a real problem on a live server
local IS_STUDIO = game:GetService("RunService"):IsStudio()
local notice = IS_STUDIO and print or warn
local store = nil
local storeMode = "memory" -- "datastore" | "memory"
do
    local ok, res = pcall(function()
        return DataStoreService:GetDataStore(STORE_NAME)
    end)
    if ok and res then
        store = res
        storeMode = "datastore"
    else
        notice("[DataService] DataStore 를 열지 못했습니다 — 메모리 폴백으로 동작합니다: " .. tostring(res))
    end
end

-- ── 기본 프로필 ───────────────────────────────────────────────────────────────
local function defaultProfile()
    return {
        v = 1,
        coins = 0,
        xp = 0,
        level = P.START_LEVEL,
        frags = 0,
        trophies = 0,
        afkSeconds = 0, -- 누적 AFK 시간(초) — 25분마다 100코인을 주고 그만큼 뺀다
        tutorialDone = false, -- v7.53 첫 접속 튜토리얼(온보딩) 완료 여부 — false 면 입장하자마자 자동 표시
        ownedWeapons = { ar = true },
        weaponId = Weapons.DEFAULT_ID,
        ownedOutfits = {},
        equipped = { hat = "", top = "", bottom = "" },
        wlv = {},
        earnedBadges = {},
        purchases = { starterPackClaimed = false, reviveCredits = 0, receiptIds = {}, reviveUses = 0 },
        loadouts = {},
        attendance = { streak = 0, last = 0 },
        quests = { day = "", week = "", daily = {}, weekly = {}, progress = {}, claimed = {} },
        story = { cleared = {}, last = "", secretWeapon = false },
        settings = {
            sens = 1, bgm = 70, sfx = 85, shake = 1, lobbyFloat = true, sprintLock = false, hideOutfit = false,
            shopSort = { weapon = "default", outfit = "default" },
        },
        stats = {
            kills = 0, plays = 0, bossKills = 0, duelWins = 0, storyCleared = 0,
            bestWave = { easy = 0, normal = 0, hard = 0 },
            bestRange = 0, survBest = 0, bestSurvWave = 0,
        },
    }
end

local function isArray(t)
    if type(t) ~= "table" then return false end
    local n = 0
    for k in pairs(t) do
        if type(k) ~= "number" then return false end
        n += 1
    end
    return n == #t
end

-- 저장된 표를 기본 프로필 위에 병합 (없는 키는 기본값, 타입이 다르면 기본값)
local function mergeInto(dst, src)
    if type(src) ~= "table" then return dst end
    for k, v in pairs(src) do
        local cur = dst[k]
        if type(cur) == "table" and type(v) == "table" and not isArray(v) then
            mergeInto(cur, v)
        elseif cur == nil or type(cur) == type(v) then
            dst[k] = v
        end
    end
    return dst
end

local function toNumber(v, fallback)
    v = tonumber(v)
    if v == nil or v ~= v then return fallback end
    return v
end

local function normalize(profile)
    profile.coins = math.max(0, math.floor(toNumber(profile.coins, 0) + 0.5))
    profile.xp = math.max(0, math.floor(toNumber(profile.xp, 0) + 0.5))
    profile.level = math.max(1, math.floor(toNumber(profile.level, 1) + 0.5))
    profile.frags = math.max(0, math.floor(toNumber(profile.frags, 0) + 0.5))
    profile.trophies = math.max(0, math.floor(toNumber(profile.trophies, 0) + 0.5))
    profile.afkSeconds = math.clamp(toNumber(profile.afkSeconds, 0), 0, GameConfig.AFK.GOAL_SEC)
    profile.tutorialDone = profile.tutorialDone == true -- tutorialDone 은 boolean 만 인정 (기본 false)
    profile.ownedWeapons = type(profile.ownedWeapons) == "table" and profile.ownedWeapons or {}
    profile.ownedWeapons.ar = true
    profile.ownedOutfits = type(profile.ownedOutfits) == "table" and profile.ownedOutfits or {}
    profile.wlv = type(profile.wlv) == "table" and profile.wlv or {}
    for id, lv in pairs(profile.wlv) do
        if type(id) ~= "string" or not Weapons.get(id) then
            profile.wlv[id] = nil
        else
            profile.wlv[id] = math.clamp(math.floor(toNumber(lv, 0) + 0.5), 0, Weapons.WUP_HARD_MAX)
        end
    end
    profile.equipped = type(profile.equipped) == "table" and profile.equipped or {}
    for _, slot in ipairs({ "hat", "top", "bottom" }) do
        local id = profile.equipped[slot]
        if type(id) ~= "string" or (id ~= "" and not Outfits.get(id)) then
            profile.equipped[slot] = ""
        end
    end
    if not Weapons.get(profile.weaponId) then
        profile.weaponId = Weapons.DEFAULT_ID
    end
    profile.attendance = type(profile.attendance) == "table" and profile.attendance or { streak = 0, last = 0 }
    profile.story = type(profile.story) == "table" and profile.story or { cleared = {} }
    profile.story.cleared = type(profile.story.cleared) == "table" and profile.story.cleared or {}
    -- v7.52 퀄리티 업그레이드: 업적 배지 8종 · 수익화 BM 구매 기록 · 장비 프리셋
    profile.earnedBadges = type(profile.earnedBadges) == "table" and profile.earnedBadges or {}
    for k, v in pairs(profile.earnedBadges) do
        if type(k) ~= "string" or v ~= true then profile.earnedBadges[k] = nil end
    end
    profile.purchases = type(profile.purchases) == "table" and profile.purchases or {}
    profile.purchases.starterPackClaimed = profile.purchases.starterPackClaimed == true
    profile.purchases.reviveCredits = math.max(0, math.floor(toNumber(profile.purchases.reviveCredits, 0) + 0.5))
    profile.purchases.reviveUses = math.max(0, math.floor(toNumber(profile.purchases.reviveUses, 0) + 0.5))
    profile.purchases.receiptIds = type(profile.purchases.receiptIds) == "table" and profile.purchases.receiptIds or {}
    profile.loadouts = type(profile.loadouts) == "table" and profile.loadouts or {}
    for slot = 1, ShopBM.LOADOUT_PASS_SLOTS do
        local lo = profile.loadouts[slot]
        if type(lo) ~= "table" then profile.loadouts[slot] = nil end
    end
    for slot in pairs(profile.loadouts) do
        if type(slot) ~= "number" or slot < 1 or slot > ShopBM.LOADOUT_PASS_SLOTS then profile.loadouts[slot] = nil end
    end
    profile.quests = type(profile.quests) == "table" and profile.quests or {}
    local q = profile.quests
    q.day = type(q.day) == "string" and q.day or ""
    q.week = type(q.week) == "string" and q.week or ""
    q.daily = type(q.daily) == "table" and q.daily or {}
    q.weekly = type(q.weekly) == "table" and q.weekly or {}
    q.progress = type(q.progress) == "table" and q.progress or {}
    q.claimed = type(q.claimed) == "table" and q.claimed or {}
    local settings = type(profile.settings) == "table" and profile.settings or {}
    settings.sens = math.clamp(toNumber(settings.sens, 1), 0.3, 3)
    settings.bgm = math.clamp(math.floor(toNumber(settings.bgm, 70) + 0.5), 0, 100)
    settings.sfx = math.clamp(math.floor(toNumber(settings.sfx, 85) + 0.5), 0, 100)
    settings.shake = math.clamp(toNumber(settings.shake, 1), 0, 2)
    -- ※ 그래픽 품질(해상도) 설정은 두지 않는다 — 로블록스 기본 메뉴(ESC → 설정 → 그래픽 품질)에서 조절한다.
    settings.quality = nil
    settings.lobbyFloat = settings.lobbyFloat ~= false
    settings.sprintLock = settings.sprintLock == true
    settings.hideOutfit = settings.hideOutfit == true
    settings.shopSort = type(settings.shopSort) == "table" and settings.shopSort or {}
    if type(settings.shopSort.weapon) ~= "string" then settings.shopSort.weapon = "default" end
    if type(settings.shopSort.outfit) ~= "string" then settings.shopSort.outfit = "default" end
    profile.settings = settings
    profile.stats = type(profile.stats) == "table" and profile.stats or {}
    profile.stats.bestWave = type(profile.stats.bestWave) == "table" and profile.stats.bestWave or {}
    profile.stats.bestSurvWave = math.max(0, math.floor(toNumber(profile.stats.bestSurvWave, 0) + 0.5))
    return profile
end

local function deepCopy(t)
    if type(t) ~= "table" then return t end
    local out = {}
    for k, v in pairs(t) do
        out[k] = deepCopy(v)
    end
    return out
end

-- ── 프로필 저장소 ─────────────────────────────────────────────────────────────
local profiles = {}   -- [Player] = profile
local ready = {}      -- [Player] = true
local dirty = {}      -- [Player] = true
local saveScheduled = {}
local currentStoreMode = storeMode

local function keyFor(player)
    return KEY_PREFIX .. tostring(player.UserId)
end

local saveBlocked = {} -- [Player] = true: the saved profile could not be read, so it must never be overwritten
local beginLoad        -- forward

-- returns profile, failed
local function loadProfile(player)
    local profile = defaultProfile()
    local failed = false
    if store and currentStoreMode == "datastore" then
        local ok, data
        for attempt = 1, 3 do
            ok, data = pcall(function()
                return store:GetAsync(keyFor(player))
            end)
            if ok or IS_STUDIO then break end
            task.wait(attempt)
        end
        if ok then
            if type(data) == "table" then mergeInto(profile, data) end
        elseif IS_STUDIO then
            currentStoreMode = "memory" -- Studio without API access
            print("[DataService] Studio 에서 DataStore 를 쓸 수 없습니다 — 메모리 폴백: " .. tostring(data))
        else
            failed = true
            warn("[DataService] 불러오기 실패 — 이 플레이어는 이번 접속 동안 저장하지 않습니다: " .. tostring(data))
        end
    end
    normalize(profile)
    if failed then profile.tutorialDone = true end -- unknown history: no tutorial, no first-time reward
    return profile, failed
end

local function saveNow(player)
    local profile = profiles[player]
    -- not ready = still the blank placeholder; saving it would wipe the real data
    if not profile or not ready[player] or saveBlocked[player] then return false end
    dirty[player] = nil
    if currentStoreMode ~= "datastore" or not store then
        return false -- 메모리 폴백: 저장한 것처럼 표시(메모리에는 이미 있음)
    end
    local copy = deepCopy(profile)
    local ok, err = pcall(function()
        store:SetAsync(keyFor(player), copy)
    end)
    if not ok then
        notice("[DataService] 저장 실패 — 다음 주기에 다시 시도합니다: " .. tostring(err))
        if profiles[player] then dirty[player] = true end
        return false
    end
    return true
end

-- 클라이언트에 보내는 사본
local function snapshot(player)
    local profile = profiles[player]
    if not profile then return nil end
    local snap = deepCopy(profile)
    snap.xpNeed = GameConfig.xpNeedFor(profile.level)
    snap.isAdmin = GameConfig.isAdmin(player)
    snap.armorHpBonus = Outfits.hpBonus(snap.isAdmin, profile.equipped)
    snap.maxHp = GameConfig.PLAYER.MAX_HP + snap.armorHpBonus
    snap.storeMode = currentStoreMode
    local day, waitSec = Missions.nextAttendanceDay(profile.attendance, os.time() * 1000)
    snap.attendanceDay = day
    snap.attendanceWait = waitSec
    snap.userId = player.UserId
    snap.displayName = player.DisplayName
    return snap
end

local Data = {}

-- Waits for the saved profile. Returns nil when the player has left.
function Data.get(player)
    if not profiles[player] then
        if not player.Parent then return nil end
        beginLoad(player)
    end
    while profiles[player] and not ready[player] do
        task.wait(0.05)
    end
    return profiles[player]
end

-- false when purchases must not be granted because they could not be saved
function Data.canSave(player)
    return not saveBlocked[player]
end

function Data.isReady(player)
    return ready[player] == true
end

function Data.snapshot(player)
    return snapshot(player)
end

function Data.sync(player)
    if not player.Parent then return end
    local profile = profiles[player]
    if not profile then return end
    local snap = snapshot(player)
    if not snap then return end
    player:SetAttribute(ATTRS.Coins, profile.coins)
    player:SetAttribute(ATTRS.Level, profile.level)
    player:SetAttribute(ATTRS.FloatOff, profile.settings.lobbyFloat == false)
    player:SetAttribute(ATTRS.SprintLock, profile.settings.sprintLock == true)
    player:SetAttribute(ATTRS.Xp, profile.xp)
    player:SetAttribute(ATTRS.XpNeed, snap.xpNeed)
    evProfileSync:FireClient(player, snap)
end

function Data.touch(player)
    if not profiles[player] then return end
    dirty[player] = true
    if saveScheduled[player] then return end
    saveScheduled[player] = true
    task.delay(4, function()
        saveScheduled[player] = nil
        if dirty[player] and profiles[player] and player.Parent then
            saveNow(player)
        end
    end)
end

function Data.saveNow(player)
    return saveNow(player)
end

function Data.getStoreMode()
    return currentStoreMode
end

-- ── 플레이어 접속/종료 ─────────────────────────────────────────────────────────
-- Single load path: whichever service asks first starts it, everyone else waits for the same result
beginLoad = function(player)
    if profiles[player] then return end
    profiles[player] = defaultProfile()
    ready[player] = false
    task.spawn(function()
        local profile, failed = loadProfile(player)
        if not player.Parent then
            profiles[player] = nil
            ready[player] = nil
            return
        end
        -- 어드민(UserId 등록): 어드민 갑옷 3종 자동 보유 + 아무것도 안 입었으면 어드민 갑옷으로 시작 (최대 HP +120)
        if GameConfig.isAdmin(player) then
            for _, id in ipairs(Outfits.ADMIN_ARMOR_SET) do
                profile.ownedOutfits[id] = true
            end
            -- 처음 한 번만 입힌다: 스스로 모두 벗었으면 다음 접속에도 원래 아바타로 둔다
            if not profile.adminDressed and profile.equipped.hat == "" and profile.equipped.top == "" and profile.equipped.bottom == "" then
                profile.equipped.hat = "adm_helm"
                profile.equipped.top = Outfits.ADMIN_ARMOR_CHEST
                profile.equipped.bottom = "adm_greaves"
            end
            profile.adminDressed = true
        end
        saveBlocked[player] = failed or nil
        profiles[player] = profile
        ready[player] = true
        Data.sync(player)
        Kernel.emit("profileReady", player)
        -- Events queued before the client connects go to its first listener only; repeat once for the others
        task.delay(5, function() Data.sync(player) end)
        local modeText = currentStoreMode == "datastore" and "DataStore" or "메모리 폴백"
        print(string.format("[DataService] %s (UserId %d) 입장 — %s · 코인 %d · Lv.%d",
            player.Name, player.UserId, modeText, profile.coins, profile.level))
    end)
end

local function onPlayerAdded(player)
    beginLoad(player)
end

local function onPlayerRemoving(player)
    saveNow(player)
    profiles[player] = nil
    ready[player] = nil
    dirty[player] = nil
    saveScheduled[player] = nil
    saveBlocked[player] = nil
end

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)
for _, p in ipairs(Players:GetPlayers()) do
    onPlayerAdded(p)
end

-- 30초 주기 자동 저장 (바뀐 프로필만)
task.spawn(function()
    while true do
        task.wait(30)
        for _, player in ipairs(Players:GetPlayers()) do
            if dirty[player] then
                saveNow(player)
            end
        end
    end
end)

game:BindToClose(function()
    for player in pairs(profiles) do
        saveNow(player)
    end
end)

Kernel.provide("Data", Data)
Kernel.on("profileChanged", function(player)
    Data.sync(player)
    Data.touch(player)
end)

print("[DataService] 준비 완료 — 프로필 저장(" .. currentStoreMode .. ") · UserId 키")
