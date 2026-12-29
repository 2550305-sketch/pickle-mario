--!nonstrict
-- ============================================================================
--  Space FPS · Roblox — PerfGuard (LocalScript)
--  느린 기기에서 화면이 계속 버벅일 때만 장식 화질을 한 단계씩 낮춘다. 내 화면에만 적용되고, 공격 예고 · 총 효과는 건드리지 않는다.
--    1단계 (6초 평균 40 fps 미만): 조명 그림자 끄기 · 대기실 먼지 입자 줄이기
--    2단계 (6초 평균 28 fps 미만): 햇빛 그림자 · 대기실 먼지 입자 · 햇살 번짐 끄기
--  화질이 오르내리며 깜빡이지 않도록 한 번 낮추면 나갈 때까지 유지한다.
-- ============================================================================

local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local LIMIT = { 40, 28 } -- 이 fps 보다 느리면 1 · 2단계
local WINDOW = 6 -- 초: 이만큼의 평균으로 판단
local GRACE = 15 -- 초: 처음 불러오는 동안은 재지 않는다
local HITCH = 0.4 -- 초: 이보다 긴 멈춤은 불러오기로 보고 뺀다

local me = Players.LocalPlayer
local level = 0
local focused = true -- 창이 뒤로 가면 로블록스가 일부러 느려지므로 재지 않는다
local time, frames, wait = 0, 0, GRACE
local hitches = 0 -- 연달아 멈춘 횟수
local MAX_HITCHES = 20 -- 멈춤이 이만큼 이어지면 불러오기가 아니라 기기가 버거운 것이다

local function reset(pause)
    time, frames, wait = 0, 0, pause
end

local function soften(d)
    if d:IsA("Light") then
        d.Shadows = false
    end
end

local function noSun()
    if Lighting.GlobalShadows then Lighting.GlobalShadows = false end
    for _, e in ipairs(Lighting:GetChildren()) do
        if e:IsA("SunRaysEffect") then e.Enabled = false end
    end
end

local function lower()
    level += 1
    me:SetAttribute("PerfLevel", level) -- 대기실 먼지 입자는 LobbyDecor 가 이 값을 보고 줄인다
    if level == 1 then
        for _, d in ipairs(Workspace:GetDescendants()) do soften(d) end
        Workspace.DescendantAdded:Connect(soften)
    else
        noSun()
        Lighting:GetPropertyChangedSignal("GlobalShadows"):Connect(noSun)
        Lighting.ChildAdded:Connect(noSun)
    end
end

UserInputService.WindowFocusReleased:Connect(function() focused = false end)
UserInputService.WindowFocused:Connect(function()
    focused = true
    reset(2)
end)

RunService.Heartbeat:Connect(function(dt)
    if level >= #LIMIT or not focused then return end
    if dt > HITCH then
        if wait > 0 then wait -= dt return end
        hitches += 1
        if hitches >= MAX_HITCHES then
            while level < #LIMIT do lower() end
        end
        return
    end
    hitches = 0
    if wait > 0 then
        wait -= dt
        return
    end
    time += dt
    frames += 1
    if time < WINDOW then return end
    local slow = frames / time < LIMIT[level + 1]
    reset(slow and 3 or 0)
    if slow then lower() end
end)