--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — BadgeService (Script, ServerScriptService.Server)
--  v7.52 로블록스 퀄리티 업그레이드 — 업적 배지 8종 (최종 구성)
--
--    story_25 · story_50 · story_75 · story_125 — 스토리 클리어 스테이지 수(중복 없는 개수 ≥ 25/50/75/125)
--    surv_wave_5 — 서바이벌 위험도(웨이브) 5 돌파
--    veteran_15  — Lv.15 달성
--    gun_collector — 보유 총 10종 이상
--    meet_admin  — 어드민 si9maz (UserId 406246487) 와 같은 서버 접속
--
--  ※ badgeId 는 Creator Dashboard 발급 전까지 0 플레이스홀더다.
--    id > 0 일 때만 BadgeService:AwardBadge(player.UserId, id) 를 pcall 로 호출하고,
--    id == 0 이어도 프로필 earnedBadges[key] = true 저장 + ProfileSync + 축하 토스트를 보낸다 (오류 없음).
--  ※ 스토리 배지는 StoryData.clearedCount(profile) — 중복 없는 클리어 스테이지 개수로 정확히 판정한다.
-- ============================================================================

local BadgeServiceApi = game:GetService("BadgeService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Badges = require(Shared:WaitForChild("Badges"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local remoteFolder = Remotes.serverFolder()
local evToast = remoteFolder:WaitForChild(Remotes.Toast)
local evModeEvent = remoteFolder:WaitForChild(Remotes.ModeEvent)

local Data = Kernel.waitFor("Data")

local BadgeSvc = {}

-- 로블록스 배지 지급 (id 가 있을 때만). 실패해도 게임 안 기록은 남고, 다음 접속 때 syncEarned 가 다시 준다
local function giveRobloxBadge(player, key, def)
    if (def.id or 0) <= 0 then return end
    local ok, given, reason = pcall(function()
        return BadgeServiceApi:AwardBadge(player.UserId, def.id)
    end)
    if not ok or given == false then
        warn("[BadgeService] AwardBadge 실패 (" .. tostring(key) .. ", id " .. tostring(def.id) .. "): " .. tostring(ok and reason or given))
    end
end

-- 접속할 때: 게임에서는 이미 땄는데 로블록스 배지는 없는 것을 채운다 (배지 번호를 나중에 넣었거나 지급이 실패했던 경우)
local function syncEarned(player)
    local profile = Data.get(player)
    if not profile then return end
    for key in pairs(profile.earnedBadges) do
        local def = Badges.get(key)
        if def and (def.id or 0) > 0 and player.Parent then
            local ok, has = pcall(function() return BadgeServiceApi:UserHasBadgeAsync(player.UserId, def.id) end)
            if ok and not has then giveRobloxBadge(player, key, def) end
        end
    end
end

-- 배지 1종 수여 — id > 0 이면 Roblox BadgeService:AwardBadge(pcall), id == 0 이어도 프로필 저장 + 토스트
function BadgeSvc.award(player, key, opts)
    if not player or player.Parent == nil then return false end
    local profile = Data.get(player)
    if not profile then return false end
    local def = Badges.get(key)
    if not def then return false end
    if Badges.earned(profile, key) then return false end
    profile.earnedBadges[key] = true

    giveRobloxBadge(player, key, def)

    Kernel.emit("profileChanged", player)
    Data.touch(player)

    local n = Badges.earnedCount(profile)
    evToast:FireClient(player, {
        text = string.format("🏆 업적 배지 획득 — %s (%d / %d)", def.name, n, Badges.COUNT),
        kind = "good",
    })
    if not (opts and opts.silentBanner) then
        evModeEvent:FireClient(player, { kind = "banner", text = "🏆 업적 배지 — " .. def.name, duration = 2600 })
    end
    if GameConfig.isAdmin(player) ~= true then
        print(string.format("[BadgeService] %s — 배지 '%s' 획득 (%d/%d)", player.Name, key, n, Badges.COUNT))
    end
    return true
end

-- 지금 조건을 만족한 배지를 전부 수여 (레벨·총 수집·스토리 클리어 수 등)
function BadgeSvc.checkAll(player)
    if not player or player.Parent == nil then return end
    local profile = Data.get(player)
    if not profile then return end
    local ready = Badges.readyKeys(profile)
    for _, key in ipairs(ready) do
        BadgeSvc.award(player, key)
    end
end

-- 어드민 조우: 어드민이 접속해 있거나 어드민이 들어오면 같은 서버의 모두에게 수여
local function adminInServer()
    for _, p in ipairs(Players:GetPlayers()) do
        if GameConfig.isAdmin(p) then return p end
    end
    return nil
end

local function meetAdminCheck(player)
    if not player or player.Parent == nil then return end
    if GameConfig.isAdmin(player) then
        for _, p in ipairs(Players:GetPlayers()) do
            task.spawn(function()
                if p.Parent then BadgeSvc.award(p, "meet_admin") end
            end)
        end
    elseif adminInServer() then
        BadgeSvc.award(player, "meet_admin")
    end
end

-- ── 이벤트 연결 ────────────────────────────────────────────────────────────────
Kernel.on("profileReady", function(player)
    task.spawn(function()
        if not player.Parent then return end
        syncEarned(player)
        if not player.Parent then return end
        meetAdminCheck(player)
        BadgeSvc.checkAll(player)
    end)
end)

Kernel.on("profileChanged", function(player)
    -- 레벨(15) · 총 10종 · 스토리 클리어 수(25/50/75/125) 는 프로필로 정확히 판정한다
    task.defer(function()
        if player.Parent then
            local ok, err = pcall(BadgeSvc.checkAll, player)
            if not ok then warn("[BadgeService] checkAll 오류: " .. tostring(err)) end
        end
    end)
end)

-- ModeService.clearStoryStage → 클리어 기록 후 발생 (스토리 배지 즉시 판정)
Kernel.on("storyCleared", function(player, info)
    BadgeSvc.checkAll(player)
end)

-- ModeService 서바이벌 위험도(웨이브) 상승 시 → 5 돌파 배지
Kernel.on("survivalWave", function(player, wave)
    if (tonumber(wave) or 0) >= 5 then
        BadgeSvc.award(player, "surv_wave_5")
    end
end)

Players.PlayerAdded:Connect(function(player)
    -- 어드민이 새로 들어오면 이미 있던 사람들에게 조우 배지를 준다 (프로필 준비 뒤)
    task.delay(1.5, function()
        if player.Parent then meetAdminCheck(player) end
    end)
end)

Kernel.provide("Badges", BadgeSvc)
print("[BadgeService] 준비 완료 — 업적 배지 " .. tostring(Badges.COUNT) .. "종 (badgeId 0 플레이스홀더 · id > 0 일 때만 AwardBadge pcall)")
