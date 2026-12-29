--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — BlastJump (LocalScript, StarterPlayerScripts.Client)
--  폭발에 떠오르기 (T33): 서버가 VFX { kind = "launch", vel } 로 알려 준 속도로 내 캐릭터를 띄운다.
--    · 바닥에 로켓을 쏘면 높이 뛴다(로켓 점프). 공중에서는 이동 키로 방향을 조금 바꿀 수 있다.
-- ============================================================================
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))
local player = Players.LocalPlayer

local FLAT = Vector3.new(1, 0, 1)
local push, age = Vector3.zero, 99

ReplicatedStorage:WaitForChild("Remotes"):WaitForChild(Remotes.VFX).OnClientEvent:Connect(function(ev)
    if type(ev) ~= "table" or ev.kind ~= "launch" or typeof(ev.vel) ~= "Vector3" then return end
    local ch = player.Character
    local root, hum = ch and ch:FindFirstChild("HumanoidRootPart"), ch and ch:FindFirstChildOfClass("Humanoid")
    if not root or not hum or hum.Health <= 0 or root.Anchored then return end
    local out = ev.vel * FLAT
    push = age < 0.12 and push.Magnitude > out.Magnitude and push or out -- 산탄 폭발이 한꺼번에 와도 겹쳐 세지지 않게
    age = 0
    hum:ChangeState(Enum.HumanoidStateType.Freefall)
    local v = root.AssemblyLinearVelocity
    root.AssemblyLinearVelocity = Vector3.new(push.X, math.max(v.Y, ev.vel.Y), push.Z)
end)

RunService.Heartbeat:Connect(function(dt)
    if age > 1.6 then return end
    age += dt
    local ch = player.Character
    local root, hum = ch and ch:FindFirstChild("HumanoidRootPart"), ch and ch:FindFirstChildOfClass("Humanoid")
    if not root or not hum or root.Anchored or (age > 0.2 and hum.FloorMaterial ~= Enum.Material.Air) then
        age = 99
        return
    end
    push *= math.exp(-1.6 * dt)
    local move = hum.MoveDirection * hum.WalkSpeed * 0.7
    local v = root.AssemblyLinearVelocity
    root.AssemblyLinearVelocity = Vector3.new(push.X + move.X, v.Y, push.Z + move.Z)
end)