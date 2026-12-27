--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — AfkService
--  클라이언트는 "가만히 있음"만 알리고, 시간 계산과 보상은 서버가 한다.
--  누적 AFK 25분마다 100코인 (profile.afkSeconds 에 저장 — 나갔다 와도 이어진다).
-- ============================================================================
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local ATTRS, CFG = GameConfig.ATTRS, GameConfig.AFK
local folder = Remotes.serverFolder()
local evAfk = folder:WaitForChild(Remotes.Afk)
local evToast = folder:WaitForChild(Remotes.Toast)
local Data = Kernel.waitFor("Data")

local MOVE_LIMIT = 3 -- studs: 이보다 움직였으면 AFK 가 아니다
local afk = {} -- [player] = 멈춰 선 위치

local function rootPos(player)
    local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
    return root and root.Position
end
local function allowed(player)
    return player:GetAttribute(ATTRS.InMode) ~= true and CFG.ZONES[player:GetAttribute(ATTRS.Zone) or "Lobby"] == true
end
local function publish(player, profile)
    player:SetAttribute(ATTRS.AfkSeconds, math.floor(profile.afkSeconds))
end
local function stop(player)
    if afk[player] == nil then return end
    afk[player] = nil
    Data.touch(player) -- 쌓인 시간 저장
end

evAfk.OnServerEvent:Connect(function(player, payload)
    if type(payload) ~= "table" then return end
    if payload.on ~= true then return stop(player) end
    local pos = rootPos(player)
    if afk[player] or not pos or not allowed(player) or not Data.isReady(player) then return end
    afk[player] = pos
    publish(player, Data.get(player))
end)
Players.PlayerRemoving:Connect(function(player) afk[player] = nil end)

task.spawn(function()
    local last, tick = os.clock(), 0
    while true do
        task.wait(1)
        local now = os.clock()
        local dt = math.min(now - last, 5)
        last = now
        tick += 1
        for player, startPos in pairs(afk) do
            local pos = rootPos(player)
            local profile = Data.isReady(player) and Data.get(player) or nil
            if not profile or not pos or not allowed(player) or (pos - startPos).Magnitude > MOVE_LIMIT then
                stop(player)
            else
                profile.afkSeconds += dt
                if profile.afkSeconds >= CFG.GOAL_SEC then
                    profile.afkSeconds -= CFG.GOAL_SEC
                    profile.coins += CFG.COIN
                    Kernel.emit("profileChanged", player)
                    evToast:FireClient(player, { text = string.format("AFK 누적 %d분 달성 — 코인 +%d", CFG.GOAL_SEC / 60, CFG.COIN), kind = "good" })
                elseif tick % 60 == 0 then
                    Data.touch(player)
                end
                publish(player, profile)
            end
        end
    end
end)

print("[AfkService] 준비 완료 — 누적 " .. CFG.GOAL_SEC / 60 .. "분마다 코인 +" .. CFG.COIN)
