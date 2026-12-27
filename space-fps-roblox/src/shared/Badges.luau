--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Badges (ModuleScript, ReplicatedStorage.Shared)
--  v7.52 로블록스 퀄리티 업그레이드 — 업적 배지 8종 (최종 구성)
--
--    · story_25 / story_50 / story_75 / story_125 — 스토리 모드 중복 없는 클리어 스테이지 수(≥25/50/75/125)
--    · surv_wave_5  — 서바이벌에서 위험도(웨이브) 5 돌파 (프로필 stats.bestSurvWave ≥ 5)
--    · veteran_15   — 레벨 15 달성 (공용 공터 해금)
--    · gun_collector — 보유 총 10종 이상 (상점 26종 중, 어드민·스토리 전용 제외)
--    · meet_admin   — 어드민 si9maz (UserId 406246487) 와 같은 서버 접속
--
--  ※ badgeId 는 Creator Dashboard 에서 발급받기 전까지 0 플레이스홀더다.
--    BadgeService.server.luau 는 id > 0 일 때만 BadgeService:AwardBadge 를 pcall 로 호출하고,
--    id == 0 이어도 프로필 earnedBadges 에 저장 + 축하 토스트를 띄운다 (오류 없음).
--    README 의 체크리스트에서 발급받은 숫자를 이 표의 id 에 붙여 넣으면 된다.
-- ============================================================================

local Weapons = require(script.Parent:WaitForChild("Weapons"))
local StoryData = require(script.Parent:WaitForChild("StoryData"))

local Badges = {}

Badges.ID_PLACEHOLDER = 0
Badges.COUNT = 8

Badges.LIST = {
    { key = "story_25", id = 0, name = "스토리 25 클리어", en = "Story 25", desc = "스토리 모드에서 서로 다른 스테이지 25개를 클리어", metric = "storyCleared", target = 25, color = 0x38e8ff, icon = "25" },
    { key = "story_50", id = 0, name = "스토리 50 클리어", en = "Story 50", desc = "스토리 모드에서 서로 다른 스테이지 50개를 클리어", metric = "storyCleared", target = 50, color = 0x4dff9e, icon = "50" },
    { key = "story_75", id = 0, name = "스토리 75 클리어", en = "Story 75", desc = "스토리 모드에서 서로 다른 스테이지 75개를 클리어", metric = "storyCleared", target = 75, color = 0x9d7bff, icon = "75" },
    { key = "story_125", id = 0, name = "스토리 125 올클리어", en = "Story 125", desc = "4부작 25행성 125스테이지 전부 클리어 · 비밀 무기 singularity 해금", metric = "storyCleared", target = 125, color = 0xffd166, icon = "★" },
    { key = "surv_wave_5", id = 0, name = "서바이벌 생존자", en = "Survivor", desc = "서바이벌에서 위험도(웨이브) 5 돌파", metric = "survivalWave", target = 5, color = 0xff8a3d, icon = "W5" },
    { key = "veteran_15", id = 0, name = "Lv.15 베테랑", en = "Veteran Lv.15", desc = "레벨 15 달성 · 공용 공터 해금", metric = "level", target = 15, color = 0x7fe8ff, icon = "L15" },
    { key = "gun_collector", id = 0, name = "총 수집가", en = "Gun Collector", desc = "보유 총 10종 이상 수집 (상점 26종 중 · 어드민·스토리 전용 제외)", metric = "ownedGuns", target = 10, color = 0xff5d7f, icon = "10" },
    { key = "meet_admin", id = 0, name = "어드민 조우", en = "Met the Admin", desc = "어드민 si9maz (UserId 406246487) 와 같은 서버에 접속", metric = "adminMet", target = 1, color = 0xffc23d, icon = "ADM" },
}

Badges.BY_KEY = {}
for _, b in ipairs(Badges.LIST) do
    Badges.BY_KEY[b.key] = b
end

function Badges.get(key)
    return Badges.BY_KEY[key]
end

function Badges.earned(profile, key)
    return profile ~= nil and type(profile.earnedBadges) == "table" and profile.earnedBadges[key] == true
end

function Badges.earnedCount(profile)
    local n = 0
    for _, b in ipairs(Badges.LIST) do
        if Badges.earned(profile, b.key) then n += 1 end
    end
    return n
end

-- 보유 총 수 (기본 지급 ar + 상점에서 구매한 무기 — 어드민 전용 sovereign · 스토리 전용 singularity 는 제외)
function Badges.ownedGunCount(profile)
    local owned = profile and profile.ownedWeapons or {}
    local count = 0
    for _, w in ipairs(Weapons.List) do
        if not w.adminOnly and not w.storyOnly and owned[w.id] == true then
            count += 1
        end
    end
    return count
end

-- 배지별 현재 진행도 (cur, target) — 스토리 배지는 중복 없는 클리어 스테이지 개수(StoryData.clearedCount)로 정확히 판정
function Badges.progress(profile, key)
    local def = Badges.BY_KEY[key]
    if not def then return 0, 1 end
    local cur = 0
    if def.metric == "storyCleared" then
        cur = StoryData.clearedCount(profile)
    elseif def.metric == "survivalWave" then
        local st = profile and profile.stats or {}
        cur = math.floor(tonumber(st.bestSurvWave) or 0)
    elseif def.metric == "level" then
        cur = math.floor(tonumber(profile and profile.level) or 1)
    elseif def.metric == "ownedGuns" then
        cur = Badges.ownedGunCount(profile)
    elseif def.metric == "adminMet" then
        cur = Badges.earned(profile, key) and 1 or 0
    end
    return math.min(cur, def.target), def.target
end

function Badges.progressText(profile, key)
    local def = Badges.BY_KEY[key]
    if not def then return "" end
    if Badges.earned(profile, key) then return "달성 ✓" end
    local cur, target = Badges.progress(profile, key)
    if def.metric == "level" then return "Lv." .. tostring(cur) .. " / " .. tostring(target) end
    if def.metric == "ownedGuns" then return tostring(cur) .. " / " .. tostring(target) .. "종" end
    return tostring(cur) .. " / " .. tostring(target)
end

-- 이 프로필에서 지금 조건을 만족해 바로 수여 가능한 배지 키 목록 (BadgeService 가 호출)
function Badges.readyKeys(profile)
    local out = {}
    for _, b in ipairs(Badges.LIST) do
        if not Badges.earned(profile, b.key) then
            local cur, target = Badges.progress(profile, b.key)
            if cur >= target then out[#out + 1] = b.key end
        end
    end
    return out
end

return Badges
