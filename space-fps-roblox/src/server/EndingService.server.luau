--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — EndingService (Script, ServerScriptService.Server)
--  스토리 모드를 끝낸 사람들이 다음 사람에게 남기는 응원 메시지 (원본에 없는 새 장면)
--    · 10-5 를 깨면 엔딩 장면(클라 EndingScene)을 시작시키고, 앞사람들의 메시지를 보낸다.
--    · 메시지는 한 사람에 하나. 다시 깨면 고쳐 쓸 수 있다.
--    · 욕설 · 수위 표현은 CheerFilter 가 막는다. 이미 저장된 글도 보여 주기 전에 다시 거른다.
--    · 모든 글은 Roblox 안전 필터를 통과해야 저장된다 (다른 사람에게 보이는 글의 필수 규칙).
-- ============================================================================
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Remotes = require(Shared:WaitForChild("Remotes"))
local CFG = require(Shared:WaitForChild("GameConfig")).ENDING
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))
local CheerFilter = require(script.Parent:WaitForChild("CheerFilter"))

local remote = Remotes.serverFolder():WaitForChild(Remotes.Ending)
local KEY = "cheers_v1"

local store = nil
do
    local ok, st = pcall(function() return DataStoreService:GetDataStore("SpaceFPS_Ending_v1") end)
    if ok then store = st end
end
local list = {}    -- { { u = userId, n = Roblox 아이디, t = 글 }, … } 먼저 남긴 순서. 저장소를 못 쓰면 이 서버 안에서만 남는다
local ticket = {}  -- [player] = 메시지를 남길 수 있는 마지막 시각
local busy = {}    -- [player] = 저장하는 중

local function valid(data)
    return type(data) == "table" and data or {}
end

local function load()
    if not store then return end
    local ok, data = pcall(function() return store:GetAsync(KEY) end)
    if ok then
        if data ~= nil then list = valid(data) end
    else
        warn("[EndingService] 응원 메시지를 읽지 못했습니다 — 이 서버의 기록을 씁니다: " .. tostring(data))
    end
end

-- 같은 사람의 글은 자리를 지킨 채 바꾸고, 가득 차면 두 번째로 오래된 글부터 지운다 (첫 번째 글은 언제나 남긴다)
local function put(target, entry)
    for _, e in ipairs(target) do
        if e.u == entry.u then
            e.n, e.t = entry.n, entry.t
            return
        end
    end
    target[#target + 1] = entry
    while #target > CFG.KEEP do table.remove(target, 2) end
end

local function save(entry)
    if store then
        local ok, data = pcall(function()
            return store:UpdateAsync(KEY, function(old)
                local now = old == nil and table.clone(list) or valid(old)
                put(now, entry)
                return now
            end)
        end)
        if ok then
            list = valid(data)
            return
        end
        warn("[EndingService] 응원 메시지 저장 실패 — 이 서버 안에서만 보입니다: " .. tostring(data))
    end
    put(list, entry)
end

-- 이 사람에게 보여 줄 글: 맨 처음 글 + 최근 글 (자기 글은 따로)
local function pick(player)
    local out, mine = {}, nil
    for i, e in ipairs(list) do
        if e.u == player.UserId then
            mine = e.t
        elseif (i == 1 or i > #list - CFG.SHOW) and not CheerFilter.blocked(e.t) then
            out[#out + 1] = { name = e.n, text = e.t, first = i == 1 or nil }
        end
    end
    return out, mine
end

Kernel.on("storyCleared", function(player, info)
    if not (info and info.final) then return end
    ticket[player] = os.clock() + CFG.TICKET
    remote:FireClient(player, { kind = "begin" })
    task.spawn(function()
        load()
        if not player.Parent then return end
        local others, mine = pick(player)
        remote:FireClient(player, { kind = "messages", list = others, mine = mine })
    end)
end)

local function clean(raw)
    if type(raw) ~= "string" or #raw > CFG.LEN * 8 then return nil end
    local n = utf8.len(raw)
    if not n then return nil end
    local text = raw:gsub("%c+", " "):gsub("%s+", " "):gsub("^%s+", ""):gsub("%s+$", "")
    n = utf8.len(text)
    return n and n > 0 and n <= CFG.LEN and text or nil
end

remote.OnServerEvent:Connect(function(player, payload)
    if type(payload) ~= "table" or payload.action ~= "cheer" then return end
    local function reply(ok, text) remote:FireClient(player, { kind = "result", ok = ok, text = text }) end
    if busy[player] then return end
    if (ticket[player] or 0) < os.clock() then return reply(false, "스토리를 끝낸 뒤에 남길 수 있습니다") end
    local text = clean(payload.text)
    if not text then return reply(false, "1~" .. CFG.LEN .. "자로 적어 주세요") end
    if CheerFilter.blocked(text) then return reply(false, "욕설이나 수위 높은 표현은 쓸 수 없어요. 고운 말로 바꿔 주세요") end
    busy[player] = true
    local Community = Kernel.waitFor("Community", 5)
    local ok, filtered = false, nil
    if Community then ok, filtered = Community.filterText(text, player.UserId) end
    if not ok or not filtered then
        reply(false, "지금은 글을 확인할 수 없습니다. 잠시 뒤 다시 눌러 주세요")
    elseif filtered ~= text and filtered:find("#", 1, true) then
        reply(false, "안전 필터에 걸린 표현이 있습니다. 조금 바꿔서 적어 주세요")
    else
        save({ u = player.UserId, n = player.Name, t = filtered })
        ticket[player] = nil
        reply(true, filtered)
    end
    task.delay(1, function() busy[player] = nil end)
end)

Players.PlayerRemoving:Connect(function(player)
    ticket[player] = nil
    busy[player] = nil
end)

print("[EndingService] 준비 완료 — 엔딩 응원 메시지")