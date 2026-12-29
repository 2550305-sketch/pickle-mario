--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — CommunityService (Script, ServerScriptService.Server)
--  v7.52 로블록스 전용 별도 공간: 커뮤니티 & 명예의 전당 룸
--
--   · 항목별 글로벌 리더보드 6종 (OrderedDataStore "SpaceFPS_Leaderboard_v1", 키 = 아래 LB_KEYS)
--       ① Level(레벨) ② TotalKills(총 킬/전투) ③ BattleWins(배틀 승리) ④ BestWave(서바이벌 최고 웨이브) ⑤ StoryClears(스토리 클리어 수) ⑥ Coins(보유 코인)
--       각 보드 TOP 10 · 1·2·3위 금/은/동 강조 · 서버 시작 + 90초마다 갱신
--       API Services 꺼짐(Studio) 시 → 현재 서버 플레이어 기준 폴백 (메모리 저장)
--   · 커뮤니티 보드
--       - 공지 / 패치노트: 어드민 si9maz (UserId 406246487 · GameConfig.isAdmin) 만 작성·수정·삭제, 일반 유저는 열람
--       - 자유 / 피드백 게시판: 모든 유저 작성·열람 (피드백·아이디어·버그 제보)
--       - 유저가 쓴 모든 텍스트는 TextService:FilterStringAsync (pcall 가드) 로 필터링한 뒤 저장·표시
--       - 글자 수 제한 120자 (공지 240자) · 도배 방지 쿨타임 30초
--   · 벽면 대형 3D SurfaceGui 보드 + ProximityPrompt (커뮤니티 게시판 · 공지 · 리더보드 크게 보기 → UIController 패널)
--   · 데이터: DataStore "SpaceFPS_Community_v1" (pcall · 실패 시 메모리 폴백)
-- ============================================================================

local CollectionService = game:GetService("CollectionService")
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextService = game:GetService("TextService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local remoteFolder = Remotes.serverFolder()
local evCommunity = remoteFolder:WaitForChild(Remotes.Community)         -- client → server { action, text?, id? }
local evCommunityData = remoteFolder:WaitForChild(Remotes.CommunityData) -- server → client 스냅샷
local evUiEvent = remoteFolder:WaitForChild(Remotes.UiEvent)             -- ProximityPrompt → 패널 열기
local evToast = remoteFolder:WaitForChild(Remotes.Toast)

local LB_STORE_NAME = "SpaceFPS_Leaderboard_v1"
local COMMUNITY_STORE_NAME = "SpaceFPS_Community_v1"
local MAX_POST_LEN = 120          -- 자유/피드백 글자 수 제한
local MAX_ANNOUNCE_LEN = 240      -- 공지 글자 수 제한
local POST_COOLDOWN = 30          -- 도배 방지 쿨타임(초)
local TOP_N = 10
local REFRESH_INTERVAL = 90       -- 리더보드 갱신 주기(초 · 60~120초)
local SUBMIT_INTERVAL = 60        -- 내 기록 제출 주기(초)
local MAX_POSTS = 40
local MAX_ANNOUNCEMENTS = 12

-- 항목별 리더보드 6종 (GameConfig.ZONES.Community.leaderboardKeys 와 동일 순서)
local LB_KEYS = {
    { key = "Level", title = "레벨", en = "LEVEL", unit = "", color = Color3.fromRGB(56, 232, 255) },
    { key = "TotalKills", title = "총 킬 · 전투", en = "TOTAL KILLS", unit = "", color = Color3.fromRGB(255, 96, 120) },
    { key = "BattleWins", title = "배틀 승리", en = "BATTLE WINS", unit = "승", color = Color3.fromRGB(255, 207, 92) },
    { key = "BestWave", title = "서바이벌 최고 웨이브", en = "BEST WAVE", unit = "웨이브", color = Color3.fromRGB(255, 150, 60) },
    { key = "StoryClears", title = "스토리 클리어", en = "STORY CLEARS", unit = "스테이지", color = Color3.fromRGB(157, 123, 255) },
    { key = "Coins", title = "보유 코인", en = "COINS", unit = "₵", color = Color3.fromRGB(120, 255, 170) },
}
local LB_BY_KEY = {}
for _, d in ipairs(LB_KEYS) do LB_BY_KEY[d.key] = d end

local Community = {}
Community.LB_KEYS = LB_KEYS
Community.MAX_POST_LEN = MAX_POST_LEN
Community.MAX_ANNOUNCE_LEN = MAX_ANNOUNCE_LEN
Community.POST_COOLDOWN = POST_COOLDOWN
Community.TOP_N = TOP_N
Community.REFRESH_INTERVAL = REFRESH_INTERVAL

-- ── 저장소 (OrderedDataStore · DataStore · 실패 시 메모리 폴백) ────────────────────────
local notice = game:GetService("RunService"):IsStudio() and print or warn
local lbStores = {}
local lbAvailable = false
local communityStore = nil
local communityStoreOk = false
do
    for _, d in ipairs(LB_KEYS) do
        local ok, st = pcall(function()
            return DataStoreService:GetOrderedDataStore(LB_STORE_NAME, d.key) -- 항목마다 따로 (같이 쓰면 기록이 서로 덮어쓴다)
        end)
        if ok and st then lbStores[d.key] = st end
    end
    lbAvailable = next(lbStores) ~= nil
    local ok2, st2 = pcall(function()
        return DataStoreService:GetDataStore(COMMUNITY_STORE_NAME)
    end)
    if ok2 and st2 then communityStore = st2; communityStoreOk = true end
end
Community.lbAvailable = function() return lbAvailable end
Community.storeAvailable = function() return communityStoreOk end

-- 메모리 폴백 (API Services 꺼짐/오류 시)
local memLb = {}          -- [key] = { [userId] = value }
game:GetService("Players").PlayerRemoving:Connect(function(player)
    task.delay(5, function() Community._forget(player) end)
end)
local memServerScores = {} -- [player] = { Level=..., ... } (현재 서버 기준 폴백)
for _, d in ipairs(LB_KEYS) do memLb[d.key] = {} end
function Community._forget(player)
    memServerScores[player] = nil
end

local state = {
    announcements = {},
    posts = {},
    leaderboards = {}, -- [key] = { {rank, userId, name, value} }
    nextPostId = 1,
    nextAnnId = 1,
}
for _, d in ipairs(LB_KEYS) do state.leaderboards[d.key] = {} end

local function jsonDecode(raw)
    if type(raw) ~= "string" or raw == "" then return nil end
    local ok, res = pcall(function() return HttpService:JSONDecode(raw) end)
    if ok then return res end
    return nil
end
local function jsonEncode(tbl)
    local ok, res = pcall(function() return HttpService:JSONEncode(tbl) end)
    if ok then return res end
    return nil
end

-- ── 커뮤니티 데이터(공지·게시글) 불러오기 · 저장 ────────────────────────────────────────
local BOARD_KEY = "boards_v1"
local function decodeBoards(raw)
    local data = jsonDecode(raw)
    if type(data) ~= "table" then return nil end
    data.announcements = type(data.announcements) == "table" and data.announcements or {}
    data.posts = type(data.posts) == "table" and data.posts or {}
    data.nextPostId = tonumber(data.nextPostId) or (#data.posts + 1)
    data.nextAnnId = tonumber(data.nextAnnId) or (#data.announcements + 1)
    return data
end
local function adoptBoards(data)
    state.announcements, state.posts = data.announcements, data.posts
    state.nextPostId, state.nextAnnId = data.nextPostId, data.nextAnnId
end

local noticeSeeded = false
local function loadCommunityStore()
    local stored = false
    if communityStore then
        local ok, raw = pcall(function() return communityStore:GetAsync(BOARD_KEY) end)
        if ok and raw ~= nil then
            local data = decodeBoards(raw)
            communityStoreOk = data ~= nil -- 읽을 수 없는 내용이면 덮어쓰지 않는다
            if data then adoptBoards(data) end
            stored = true
        elseif ok then
            communityStoreOk = true -- 아직 아무도 쓰지 않은 빈 저장소: 정상
        else
            if communityStoreOk then notice("[CommunityService] 커뮤니티 DataStore 읽기 실패 — 메모리 폴백 사용: " .. tostring(raw)) end
            communityStoreOk = false
        end
    end
    local first = not noticeSeeded
    noticeSeeded = true
    if first and not stored and #state.announcements == 0 then
        -- 기본 공지 (v7.52 패치노트) — 저장된 게시판이 없을 때 서버 시작 때 한 번만. 지운 공지를 되살리지 않는다
        state.announcements = {
            {
                id = 1, by = "si9maz (운영자)", admin = true, time = os.time(),
                text = "[v7.52 패치노트] 로블록스 퀄리티 업그레이드 — 조명·후처리, 타격감 VFX, 특수 무기 5종(도탄·유도·산성·화염·아크), 슬라이드/슬라이드 점프, 7종 입체 아레나 + 10-5 150×210 최종 광장, PLAY 게임 선택 · 매칭, 커뮤니티 & 명예의 전당 룸 오픈!",
            },
        }
        state.nextAnnId = math.max(state.nextAnnId, 2)
    end
end

-- 게시판을 고친다. 저장소의 최신 내용 위에 change 를 적용하므로 다른 서버에서 쓴 글을 지우지 않는다.
local function changeBoards(change)
    if communityStoreOk then
        local ok, raw = pcall(function()
            return communityStore:UpdateAsync(BOARD_KEY, function(old)
                local data
                if old == nil then
                    data = {
                        announcements = table.clone(state.announcements), posts = table.clone(state.posts),
                        nextPostId = state.nextPostId, nextAnnId = state.nextAnnId,
                    }
                else
                    data = decodeBoards(old)
                end
                if not data then return nil end
                change(data)
                return jsonEncode(data)
            end)
        end)
        local data = ok and decodeBoards(raw)
        if data then
            adoptBoards(data)
            return
        end
        notice("[CommunityService] 커뮤니티 저장 실패: " .. tostring(raw))
    end
    change(state)
end
-- ── Roblox 필수 안전 규정: 모든 유저 텍스트는 TextService:FilterStringAsync (pcall 가드) ──
--    (서버에서 필터링한 결과만 저장·표시한다. 실패하면 게시를 거부한다)
local function filterText(text, fromUserId)
    local ok, result = pcall(function()
        local filtered = TextService:FilterStringAsync(text, fromUserId, Enum.TextFilterContext.PublicChat)
        return filtered:GetNonChatStringForBroadcastAsync()
    end)
    if ok and type(result) == "string" then
        return true, result
    end
    -- 두 번째 시도 (구버전/다른 컨텍스트)
    local ok2, result2 = pcall(function()
        return TextService:FilterStringAsync(text, fromUserId)
    end)
    if ok2 and typeof(result2) == "Instance" then
        local ok3, str = pcall(function() return result2:GetNonChatStringForBroadcastAsync() end)
        if ok3 and type(str) == "string" then return true, str end
    end
    return false, nil
end
Community.filterText = filterText

local function cleanText(raw, maxLen)
    if type(raw) ~= "string" then return nil, "bad_text" end
    -- 앞뒤 공백 제거 · 연속 공백/줄바꿈 정리
    local t = raw:gsub("[\r\n\t]+", " "):gsub("%s+", " "):gsub("^%s+", ""):gsub("%s+$", "")
    if #t == 0 then return nil, "empty" end
    local count = utf8.len(t) -- 한글도 한 글자로 센다
    if not count then return nil, "bad_text" end
    if count > maxLen then return nil, "too_long" end
    return t, nil
end

local lastPostAt = {} -- [userId] = os.clock()
local lastAnnounceAt = {}

local nameCache = {} -- 접속하지 않은 사람의 이름 (방송할 때마다 다시 묻지 않는다)
local function displayNameOf(userId)
    local p = Players:GetPlayerByUserId(tonumber(userId) or 0)
    if p then return p.DisplayName .. " (@" .. p.Name .. ")" end
    if nameCache[userId] then return nameCache[userId] end
    local ok, name = pcall(function() return Players:GetNameFromUserIdAsync(tonumber(userId) or 0) end)
    if ok and name then
        nameCache[userId] = "@" .. name
        return nameCache[userId]
    end
    return "User#" .. tostring(userId)
end

-- ── 스냅샷 → 전체 브로드캐스트 + 벽면 3D SurfaceGui 보드 갱신 ──────────────────────────
local function buildSnapshot()
    local lb = {}
    for _, d in ipairs(LB_KEYS) do
        local rows = {}
        for i, e in ipairs(state.leaderboards[d.key] or {}) do
            rows[i] = { rank = i, name = displayNameOf(e.userId), value = e.value }
        end
        lb[d.key] = rows
    end
    return {
        announcements = state.announcements,
        posts = state.posts,
        leaderboards = lb,
        lbMeta = (function()
            local m = {}
            for _, d in ipairs(LB_KEYS) do m[d.key] = { title = d.title, en = d.en, unit = d.unit } end
            return m
        end)(),
        fallback = not lbAvailable,
        maxPostLen = MAX_POST_LEN, maxAnnounceLen = MAX_ANNOUNCE_LEN, cooldown = POST_COOLDOWN,
    }
end

-- 월드(SFWorld)가 다시 만들어질 수 있으므로 이름 → TextLabel 표를 지연 구축하고
-- 라벨이 사라졌을 때만 다시 훑는다 (90초마다 보드 갱신 시 매번 전체 순회하지 않게 — v7.53)
local boardLabelCache = nil
local function findBoardLabel(name)
    if boardLabelCache then
        local cached = boardLabelCache[name]
        if cached and cached.Parent then return cached end
    end
    local world = Workspace:FindFirstChild(GameConfig.FOLDER_NAME)
    local comm = world and world:FindFirstChild("Community")
    local boards = comm and comm:FindFirstChild("Boards")
    if not boards then return nil end -- 아직 월드 생성 전 — 캐시를 비워 두고 다음 호출에 다시 시도
    boardLabelCache = {}
    for _, d in ipairs(boards:GetDescendants()) do
        if d:IsA("TextLabel") then boardLabelCache[d.Name] = d end
    end
    return boardLabelCache[name]
end
Community.findBoardLabel = findBoardLabel

local RANK_COLORS = { Color3.fromRGB(255, 207, 92), Color3.fromRGB(206, 216, 228), Color3.fromRGB(214, 144, 92) }
local function clip(s, n) -- 글자 단위로 자른다 (바이트로 자르면 한글이 깨진다)
    local cut = utf8.offset(s, n + 1)
    return cut and cut <= #s and string.sub(s, 1, cut - 1) .. "…" or s
end

local function refreshBoards(snapshot)
    -- 리더보드 6열 × TOP 10
    for _, d in ipairs(LB_KEYS) do
        local t = findBoardLabel("LB_Title_" .. d.key)
        if t then t.Text = d.title .. "  ·  " .. d.en end
        local rows = snapshot.leaderboards[d.key] or {}
        for r = 1, TOP_N do
            local lbl = findBoardLabel(string.format("LB_%s_%d", d.key, r))
            if lbl then
                local e = rows[r]
                if e then
                    lbl.Text = string.format("#%d  %s  —  %s%s", r, e.name, tostring(e.value), d.unit ~= "" and (" " .. d.unit) or "")
                    lbl.TextColor3 = RANK_COLORS[r] or Color3.fromRGB(220, 232, 244)
                else
                    lbl.Text = string.format("#%d  —", r)
                    lbl.TextColor3 = Color3.fromRGB(110, 124, 140)
                end
            end
        end
    end
    -- 공지 보드 (최신 5개)
    for i = 1, 5 do
        local ann = snapshot.announcements[#snapshot.announcements - i + 1]
        local title = findBoardLabel("Ann_Title_" .. i)
        local body = findBoardLabel("Ann_Body_" .. i)
        if title then
            title.Text = ann and ("📢 " .. tostring(ann.by or "운영자")) or ""
        end
        if body then
            local txt = ann and tostring(ann.text or "") or ""
            txt = clip(txt, 60)
            body.Text = ann and txt or (i == 1 and "아직 공지가 없습니다" or "")
        end
    end
    -- 자유/피드백 게시판 (최신 6개)
    for i = 1, 6 do
        local post = snapshot.posts[#snapshot.posts - i + 1]
        local lbl = findBoardLabel("Post_" .. i)
        if lbl then
            if post then
                local txt = tostring(post.text or "")
                txt = clip(txt, 26)
                lbl.Text = string.format("💬 %s : %s", tostring(post.by or "익명"), txt)
            else
                lbl.Text = i == 1 and "아직 글이 없습니다 — 첫 글을 남겨 보세요!" or ""
            end
        end
    end
end
Community.refreshBoards = refreshBoards

local function broadcast()
    local snap = buildSnapshot()
    for _, p in ipairs(Players:GetPlayers()) do
        evCommunityData:FireClient(p, snap)
    end
    local ok, err = pcall(refreshBoards, snap)
    if not ok then warn("[CommunityService] 보드 갱신 오류: " .. tostring(err)) end
    return snap
end
Community.broadcast = broadcast

-- ── 리더보드: 내 기록 계산 · 제출 · 상위 10 불러오기 ────────────────────────────────────
local function scoresOf(player)
    local Data = Kernel.get("Data")
    local profile = Data and Data.get(player)
    if not profile then return nil end
    local st = profile.stats or {}
    return {
        Level = math.floor(tonumber(profile.level) or 1),
        TotalKills = math.floor(tonumber(st.kills) or 0), -- 보스 처치도 이미 들어 있다
        BattleWins = math.floor(tonumber(st.duelWins) or 0),
        BestWave = math.floor(tonumber(st.bestSurvWave) or 0),
        StoryClears = math.floor(tonumber(st.storyCleared) or 0),
        Coins = math.floor(tonumber(profile.coins) or 0),
    }
end
Community.scoresOf = scoresOf

local lastSubmitted = {} -- [key .. uid] = 이 서버가 마지막으로 저장한 값 (그대로면 다시 쓰지 않는다)
function Community.submitPlayer(player)
    local sc = scoresOf(player)
    if not sc then return false end
    memServerScores[player] = sc
    local Data = Kernel.get("Data")
    local trusted = Data.canSave(player) -- 프로필을 읽지 못해 기본값으로 시작한 사람은 순위 저장소에 쓰지 않는다
    for _, d in ipairs(LB_KEYS) do
        local key = d.key
        local val = sc[key] or 0
        -- 순위표 성격에 따라 최고 기록 유지 (Level·TotalKills·BattleWins·BestWave·StoryClears 는 최댓값, Coins 는 현재 보유)
        local uid = tostring(player.UserId)
        local prev = memLb[key][uid]
        if key == "Coins" then
            memLb[key][uid] = val
        else
            memLb[key][uid] = math.max(prev or 0, val)
        end
        local store = lbStores[key]
        local mine = memLb[key][uid]
        if store and trusted and lastSubmitted[key .. uid] ~= mine then
            local ok, err = pcall(function()
                if key == "Coins" then
                    store:SetAsync(uid, mine)
                else
                    local best = mine -- 저장된 최고 기록보다 낮은 값으로는 덮어쓰지 않는다
                    store:UpdateAsync(uid, function(old)
                        best = math.max(tonumber(old) or 0, mine)
                        return best
                    end)
                    memLb[key][uid] = best
                end
            end)
            if ok then lastSubmitted[key .. uid] = memLb[key][uid] end
            if not ok then
                -- 한 번 실패해도 조용히 계속 (폴백 유지) — warn 은 과도하지 않게 한 번만
                if not Community._warnedLb then
                    Community._warnedLb = true
                    notice("[CommunityService] OrderedDataStore 쓰기 실패 — 현재 서버 플레이어 폴백으로 동작: " .. tostring(err))
                end
            end
        end
    end
    return true
end

-- 접속 중인 사람의 기록을 지금 순위에 끼워 넣는다 (저장소를 다시 읽지 않아 요청 한도를 쓰지 않는다)
local function mergeOnline()
    for _, d in ipairs(LB_KEYS) do
        local rows, at = state.leaderboards[d.key], {}
        for i, e in ipairs(rows) do at[tostring(e.userId)] = i end
        for _, p in ipairs(Players:GetPlayers()) do
            local uid = tostring(p.UserId)
            local val = memLb[d.key][uid]
            if val then rows[at[uid] or #rows + 1] = { userId = uid, value = val } end
        end
        table.sort(rows, function(a, b) return (a.value or 0) > (b.value or 0) end)
        while #rows > TOP_N do table.remove(rows) end
    end
end

function Community.refreshLeaderboards()
    local snapLb = {}
    for _, d in ipairs(LB_KEYS) do
        local key = d.key
        local entries = nil
        local store = lbStores[key]
        if store then
            local ok, pages = pcall(function()
                return store:GetSortedAsync(false, TOP_N)
            end)
            if ok and pages then
                local ok2, page = pcall(function() return pages:GetCurrentPage() end)
                if ok2 and type(page) == "table" then
                    entries = {}
                    for i, item in ipairs(page) do
                        entries[i] = { userId = item.key, value = item.value }
                    end
                end
            end
        end
        if not entries then
            -- 폴백: 현재 서버 플레이어 기준 정렬 (API Services 꺼짐 / 저장소 실패)
            entries = {}
            for uid, val in pairs(memLb[key]) do
                entries[#entries + 1] = { userId = uid, value = val }
            end
            table.sort(entries, function(a, b) return (a.value or 0) > (b.value or 0) end)
            while #entries > TOP_N do table.remove(entries) end
        end
        snapLb[key] = entries
    end
    state.leaderboards = snapLb
end

-- ── 게시글 / 공지 작성 ──────────────────────────────────────────────────────────────
local function isAdminPlayer(player)
    return GameConfig.isAdmin(player) == true
end

function Community.addPost(player, rawText)
    local text, err = cleanText(rawText, MAX_POST_LEN)
    if not text then return false, err end
    local now = os.clock()
    if now - (lastPostAt[player.UserId] or -999) < POST_COOLDOWN then
        return false, "cooldown"
    end
    -- Roblox 필수 안전 규정: 유저가 쓴 모든 텍스트는 TextService:FilterStringAsync 로 필터링 (pcall 가드)
    local before = lastPostAt[player.UserId]
    lastPostAt[player.UserId] = now -- 필터를 기다리는 사이에 한 번 더 누른 글이 통과하지 않게 먼저 적는다
    local okF, filtered = filterText(text, player.UserId)
    if not okF then lastPostAt[player.UserId] = before return false, "filter_failed" end
    changeBoards(function(b)
        b.nextPostId += 1
        b.posts[#b.posts + 1] = {
            id = b.nextPostId, by = player.DisplayName, userId = player.UserId,
            text = filtered, time = os.time(),
        }
        while #b.posts > MAX_POSTS do table.remove(b.posts, 1) end
    end)
    broadcast()
    return true, "posted"
end

function Community.addAnnouncement(player, rawText)
    if not isAdminPlayer(player) then return false, "admin_only" end -- 공지·패치노트는 어드민 si9maz 만 작성/수정
    local text, err = cleanText(rawText, MAX_ANNOUNCE_LEN)
    if not text then return false, err end
    local now = os.clock()
    if now - (lastAnnounceAt[player.UserId] or -999) < 3 then return false, "cooldown" end
    local before = lastAnnounceAt[player.UserId]
    lastAnnounceAt[player.UserId] = now
    local okF, filtered = filterText(text, player.UserId)
    if not okF then lastAnnounceAt[player.UserId] = before return false, "filter_failed" end
    changeBoards(function(b)
        b.nextAnnId += 1
        b.announcements[#b.announcements + 1] = {
            id = b.nextAnnId, by = player.DisplayName .. " (운영자)", userId = player.UserId,
            admin = true, text = filtered, time = os.time(),
        }
        while #b.announcements > MAX_ANNOUNCEMENTS do table.remove(b.announcements, 1) end
    end)
    broadcast()
    return true, "announced"
end

local function removeById(list, id)
    for i = #list, 1, -1 do
        if list[i].id == id then table.remove(list, i) end
    end
end

function Community.deletePost(player, id)
    id = tonumber(id)
    for _, post in ipairs(state.posts) do
        if post.id == id then
            if not (isAdminPlayer(player) or post.userId == player.UserId) then return false, "not_owner" end
            changeBoards(function(b) removeById(b.posts, id) end)
            broadcast()
            return true, "deleted"
        end
    end
    return false, "not_found"
end

function Community.deleteAnnouncement(player, id)
    if not isAdminPlayer(player) then return false, "admin_only" end
    id = tonumber(id)
    for _, ann in ipairs(state.announcements) do
        if ann.id == id then
            changeBoards(function(b) removeById(b.announcements, id) end)
            broadcast()
            return true, "deleted"
        end
    end
    return false, "not_found"
end

-- ── Remotes.Community 처리 (client → server) ────────────────────────────────────────
local REASON_TEXT = {
    empty = "내용을 입력하세요", too_long = "글자 수 제한을 넘었습니다", cooldown = "도배 방지 쿨타임(30초) — 잠시 뒤에 다시",
    filter_failed = "안전 필터를 통과하지 못했습니다 — 다른 표현으로 다시 시도해 주세요", admin_only = "공지·패치노트는 어드민(si9maz)만 작성할 수 있습니다",
    bad_text = "잘못된 입력입니다", not_owner = "본인 글 또는 어드민만 삭제할 수 있습니다", not_found = "글을 찾을 수 없습니다",
    bad_action = "잘못된 요청입니다",
}
local OK_TEXT = { posted = "게시판에 등록했습니다 (Roblox 안전 필터 통과)", announced = "공지를 등록했습니다", deleted = "삭제했습니다" }

local REFRESH_COOLDOWN = 15 -- 새로고침 연타가 저장소 요청 한도를 다 쓰지 않게 (초)
local lastRefreshAt = -REFRESH_COOLDOWN -- 서버 전체 공용

evCommunity.OnServerEvent:Connect(function(player, payload)
    if type(payload) ~= "table" then return end
    local action = payload.action
    local ok, code
    if action == "post" then
        ok, code = Community.addPost(player, payload.text)
    elseif action == "announce" then
        ok, code = Community.addAnnouncement(player, payload.text)
    elseif action == "delete_post" then
        ok, code = Community.deletePost(player, payload.id)
    elseif action == "delete_announce" then
        ok, code = Community.deleteAnnouncement(player, payload.id)
    elseif action == "refresh" then
        local okR = os.clock() - lastRefreshAt < REFRESH_COOLDOWN or pcall(function() -- 방금 갱신했으면 그 내용을 그대로 보낸다
            lastRefreshAt = os.clock()
            if player.Parent then Community.submitPlayer(player) end
            Community.refreshLeaderboards()
            broadcast()
        end)
        ok, code = okR, okR and "refreshed" or "error"
    else
        ok, code = false, "bad_action"
    end
    evToast:FireClient(player, { text = ok and (OK_TEXT[code] or "완료") or (REASON_TEXT[code] or tostring(code)), kind = ok and "good" or "bad" })
    if player.Parent then
        local snap = buildSnapshot()
        if ok and (action == "post" or action == "announce") then snap.accepted = action end -- 쓴 사람의 입력칸을 비우라는 표시
        evCommunityData:FireClient(player, snap)
    end
end)

-- ── ProximityPrompt: 보드 가까이 가면 게시판 / 공지 / 리더보드 UI 열기 ──────────────────
local function hookPrompt(prompt)
    prompt.Triggered:Connect(function(player)
        local tab = prompt:GetAttribute("CommunityTab") or "posts"
        evUiEvent:FireClient(player, { panel = "community", tab = tab })
    end)
end
for _, inst in ipairs(CollectionService:GetTagged("CommunityPrompt")) do
    if inst:IsA("ProximityPrompt") then hookPrompt(inst) end
end
CollectionService:GetInstanceAddedSignal("CommunityPrompt"):Connect(function(inst)
    if inst:IsA("ProximityPrompt") then hookPrompt(inst) end
end)

-- ── 시작 · 주기 갱신 ────────────────────────────────────────────────────────────────
task.spawn(function()
    -- 벽 보드가 만들어진 뒤에 첫 갱신을 한다 (먼저 하면 90초 뒤 다음 갱신까지 빈 보드로 남는다)
    local world = Workspace:WaitForChild(GameConfig.FOLDER_NAME, 60)
    local waited = 0 -- 맵 생성이 끝내 실패해도 공지·글은 불러온다
    while world and world:GetAttribute(GameConfig.ATTRS.Built) ~= true and waited < 60 do waited += task.wait(0.2) end
    pcall(loadCommunityStore)
    pcall(function()
        for _, p in ipairs(Players:GetPlayers()) do Community.submitPlayer(p) end
        Community.refreshLeaderboards()
    end)
    pcall(broadcast)
end)

Players.PlayerAdded:Connect(function(player)
    task.spawn(function() -- 프로필이 도착하는 대로 순위에 올린다
        for _ = 1, 30 do
            task.wait(1)
            if not player.Parent then return end
            local ok, done = pcall(Community.submitPlayer, player)
            if ok and done then
                mergeOnline()
                broadcast()
                return
            end
        end
    end)
    task.delay(4, function()
        if player.Parent then evCommunityData:FireClient(player, buildSnapshot()) end
    end)
end)

-- 60초마다: 접속 중 플레이어 기록 제출
task.spawn(function()
    while true do
        task.wait(SUBMIT_INTERVAL)
        for _, p in ipairs(Players:GetPlayers()) do
            pcall(function() Community.submitPlayer(p) end)
        end
    end
end)

-- 90초마다: 글로벌 리더보드 TOP 10 다시 불러와 브로드캐스트 + 벽면 보드 갱신
task.spawn(function()
    while true do
        task.wait(REFRESH_INTERVAL)
        local ok, err = pcall(function()
            loadCommunityStore() -- 다른 서버에서 올린 글·공지도 보이게
            Community.refreshLeaderboards()
            broadcast()
        end)
        if not ok then warn("[CommunityService] 주기 갱신 오류: " .. tostring(err)) end
    end
end)

Kernel.provide("Community", Community)
print("[CommunityService] 준비 완료 — 리더보드 6종(" .. (lbAvailable and "OrderedDataStore" or "현재 서버 폴백") .. ") · 게시판 필터링(TextService) · 공지 어드민 전용")
