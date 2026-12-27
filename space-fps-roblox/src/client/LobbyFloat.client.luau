--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — LobbyFloat (LocalScript, StarterPlayerScripts.Client)
--
--  대기실 · 커뮤니티 방에서만: 우주에 떠서 미끄러지듯 움직이고, 멈출 때 다리를 앞으로 뻗어 제동한다.
--    · 자세  : 관절의 Transform 만 그 프레임에 덧입힌다 (애니메이션 다음, 물리 이전). 충돌·높이·카메라는 그대로.
--              덧입히기를 그치면 기본 애니메이션이 다음 프레임에 그대로 돌아온다.
--    · 관성  : 내 캐릭터만. 출발은 천천히 붙고, 손을 떼면 잠깐 미끄러진다.
--    · 제외  : 전투 · 사격장 · 공터 · 슬라이드 중 · R6 아바타
-- ============================================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local ATTRS = GameConfig.ATTRS
local CFG = GameConfig.LOBBY_FLOAT
local me = Players.LocalPlayer

local rad, sin, clamp = math.rad, math.sin, math.clamp
local JOINTS = {
    root = { "LowerTorso", "Root" }, waist = { "UpperTorso", "Waist" }, neck = { "Head", "Neck" },
    hipL = { "LeftUpperLeg", "LeftHip" }, hipR = { "RightUpperLeg", "RightHip" },
    kneeL = { "LeftLowerLeg", "LeftKnee" }, kneeR = { "RightLowerLeg", "RightKnee" },
    ankleL = { "LeftFoot", "LeftAnkle" }, ankleR = { "RightFoot", "RightAnkle" },
    armL = { "LeftUpperArm", "LeftShoulder" }, armR = { "RightUpperArm", "RightShoulder" },
    elbowL = { "LeftLowerArm", "LeftElbow" }, elbowR = { "RightLowerArm", "RightElbow" },
}
-- 자세 값(도 · lift 는 studs). 다리·팔은 + 가 앞, 무릎은 - 가 굽힘, lean 은 - 가 앞으로 숙임
local KEYS = { "lift", "lean", "roll", "hipL", "hipR", "kneeL", "kneeR", "ankle", "arm", "armOut" }

-- 지금 떠다니는 상태인가
local function floats(plr, humanoid)
    return GameConfig.isSafeZone(plr:GetAttribute(ATTRS.Zone)) and plr:GetAttribute(ATTRS.InMode) ~= true
        and plr:GetAttribute(ATTRS.Sliding) ~= true and humanoid.Health > 0 and not humanoid.Sit
end

local pressing = false -- 내가 실제로 이동 키를 누르고 있는가 (관성으로 다듬기 전의 입력)
local states = {} -- [character] = { joints, value, speed, w, peak, brake, yaw, … }

local function findJoints(character)
    local out = {}
    for key, path in pairs(JOINTS) do
        local part = character:FindFirstChild(path[1])
        local joint = part and part:FindFirstChild(path[2])
        if not joint then return nil end -- R6 이거나 체형을 바꾸는 중
        out[key] = joint
    end
    return out
end

local function newState(character)
    local st = { character = character, value = {}, vel = {}, w = 0, peak = 0, brakeAt = -10, seed = math.random() * 6, nextFind = 0, turn = 0 }
    for _, k in ipairs(KEYS) do
        st.value[k], st.vel[k] = 0, 0
    end
    return st
end

-- 발밑 분사 입자 (움직일 때 조금, 제동할 때 확)
local function jets(st)
    if st.jets and st.jets[1].Parent and st.jets[1]:IsDescendantOf(st.character) then return st.jets end
    st.jets = {}
    for _, name in ipairs({ "LeftFoot", "RightFoot" }) do
        local foot = st.character:FindFirstChild(name)
        if not foot then return nil end
        local e = Instance.new("ParticleEmitter")
        e.Name = "LobbyJet"
        e.Color = ColorSequence.new(Color3.fromRGB(150, 236, 255), Color3.fromRGB(157, 123, 255))
        e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.34), NumberSequenceKeypoint.new(1, 0) })
        e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(1, 1) })
        e.Lifetime, e.Speed, e.SpreadAngle = NumberRange.new(0.25, 0.5), NumberRange.new(2, 4), Vector2.new(16, 16)
        e.EmissionDirection, e.LightEmission, e.LightInfluence = Enum.NormalId.Bottom, 1, 0
        e.Rate = 0
        e.Parent = foot
        table.insert(st.jets, e)
    end
    return st.jets
end

local function release(st)
    if st.w <= 0 then return end
    st.w = 0
    for _, joint in pairs(st.joints or {}) do
        if joint.Parent then joint.Transform = CFrame.identity end -- 다음 프레임부터 기본 애니메이션이 다시 쓴다
    end
    for _, e in ipairs(st.jets or {}) do e.Rate = 0 end
end

local function goalPose(st, now, move, brake, airborne)
    local t = now + st.seed
    local paddle = sin(t * 4.2)
    local g = {
        lift = CFG.LIFT + sin(t * 1.9) * CFG.BOB,
        lean = -15 * move + 17 * brake,
        roll = clamp(st.turn * 4, -14, 14) * move,
        -- 가만히: 다리를 늘어뜨리고 천천히 흔든다 / 이동: 뒤로 흘리며 가볍게 젓는다 / 제동: 앞으로 쭉
        hipL = (5 + sin(t * 1.3) * 5) * (1 - move) + (-14 + paddle * 9) * move + 52 * brake,
        hipR = (-3 - sin(t * 1.3) * 5) * (1 - move) + (-24 - paddle * 9) * move + 38 * brake,
        kneeL = -14 * (1 - move) - 26 * move + 10 * brake,
        kneeR = -20 * (1 - move) - 40 * move + 16 * brake,
        ankle = -16 - 12 * move + 40 * brake,
        arm = sin(t * 1.1) * 4 - 22 * move + 44 * brake,
        armOut = 14 + sin(t * 1.9 + 1) * 3 + 6 * move + 16 * brake,
    }
    if airborne then g.lift = 0 end
    return g
end

local function pose(st, dt, now, humanoid, root)
    local hvel = root.AssemblyLinearVelocity * Vector3.new(1, 0, 1)
    local speed = hvel.Magnitude
    local walk = GameConfig.PLAYER.WALK_SPEED * GameConfig.STUD_PER_METER
    -- 제동 감지: 방금까지 빠르다가 속도가 꺾인 순간
    st.peak = math.max(speed, st.peak - walk * 1.2 * dt)
    local held = st.character == me.Character and pressing
    local canBrake = not held and st.peak > walk * 0.55 and speed < st.peak * 0.86
    if canBrake and now - st.brakeAt > 0.9 then
        st.brakeAt, st.peak = now, speed
        for _, e in ipairs(st.jets or {}) do e:Emit(7) end
    elseif held then
        st.brakeAt = math.min(st.brakeAt, now - 0.35) -- 다시 출발하면 제동 자세를 바로 푼다
    end
    local since = now - st.brakeAt
    local brake = since < 0.4 and 1 or clamp(1 - (since - 0.4) / 0.35, 0, 1)
    local move = clamp(speed / walk, 0, 1.2) * (1 - brake)

    local look = root.CFrame.LookVector
    local yaw = math.atan2(-look.X, -look.Z)
    local dyaw = (yaw - (st.yaw or yaw) + math.pi) % (2 * math.pi) - math.pi
    st.yaw = yaw
    st.turn += (dyaw / math.max(dt, 1 / 240) - st.turn) * math.min(1, dt * 6)

    local airborne = humanoid.FloorMaterial == Enum.Material.Air
    local g = goalPose(st, now, move, brake, airborne)
    -- 살짝 출렁이는 용수철로 따라간다
    local stiff, damp = 150, 19
    local n = math.max(1, math.ceil(dt / (1 / 90)))
    local h = dt / n
    for _, k in ipairs(KEYS) do
        local x, v = st.value[k], st.vel[k]
        for _ = 1, n do
            v += ((g[k] - x) * stiff - v * damp) * h
            x += v * h
        end
        st.value[k], st.vel[k] = x, v
    end

    st.w = math.min(1, st.w + dt * 3)
    local p, j, w = st.value, st.joints, st.w * (airborne and 0.55 or 0.92)
    local function put(joint, cf) joint.Transform = joint.Transform:Lerp(cf, w) end
    local X = function(d) return CFrame.Angles(rad(d), 0, 0) end
    put(j.root, CFrame.new(0, p.lift, 0) * CFrame.Angles(rad(p.lean), 0, rad(p.roll)))
    put(j.waist, X(p.lean * 0.25))
    put(j.neck, X(-p.lean * 0.9))
    put(j.hipL, X(p.hipL) * CFrame.Angles(0, 0, rad(-3)))
    put(j.hipR, X(p.hipR) * CFrame.Angles(0, 0, rad(3)))
    put(j.kneeL, X(p.kneeL))
    put(j.kneeR, X(p.kneeR))
    put(j.ankleL, X(p.ankle))
    put(j.ankleR, X(p.ankle))
    put(j.armL, CFrame.Angles(rad(p.arm), 0, rad(-p.armOut)))
    put(j.armR, CFrame.Angles(rad(p.arm), 0, rad(p.armOut)))
    put(j.elbowL, X(14))
    put(j.elbowR, X(14))

    local head = st.character:FindFirstChild("Head")
    local seen = head and head.LocalTransparencyModifier < 0.5 -- 1인칭에서는 내 입자를 숨긴다
    for _, e in ipairs(jets(st) or {}) do
        e.Enabled = seen == true
        e.Rate = airborne and 0 or 14 * move
    end
end

-- 내 캐릭터의 관성: 이동 입력(0~1)을 천천히 올리고 천천히 내린다.
-- 속도를 직접 쓰면 Humanoid 가 바로 0 으로 되돌려서, 기본 조작이 넣은 입력을 바로 뒤에서 다듬는다 (키보드·조이스틱 공통)
local drift = Vector3.zero
RunService:BindToRenderStep("SF_LobbyDrift", Enum.RenderPriority.Input.Value + 5, function(dt)
    local character = me.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    if not humanoid then return end
    local dir = humanoid.MoveDirection
    pressing = dir.Magnitude > 0.05
    if not floats(me, humanoid) or humanoid.FloorMaterial == Enum.Material.Air then
        drift = dir -- 공중 · 다른 구역에서는 원래 조작 그대로
        return
    end
    drift = drift:Lerp(dir, 1 - math.exp(-math.min(dt, 0.1) * (pressing and CFG.ACCEL or CFG.BRAKE)))
    if not pressing and drift.Magnitude < 0.05 then drift = Vector3.zero end
    humanoid:Move(drift)
end)
RunService.Stepped:Connect(function(_, dt)
    local now = os.clock()
    dt = math.min(dt, 0.1)
    local cam = Workspace.CurrentCamera.CFrame.Position
    local alive = {}
    for _, plr in ipairs(Players:GetPlayers()) do
        local character = plr.Character
        local humanoid = character and character:FindFirstChildOfClass("Humanoid")
        local root = character and character:FindFirstChild("HumanoidRootPart")
        if humanoid and root then
            local st = states[character]
            if not st then
                st = newState(character)
                states[character] = st
            end
            alive[character] = true
            if floats(plr, humanoid) and (root.Position - cam).Magnitude < CFG.VIEW then
                -- 옷을 갈아입으면 몸 부품이 새로 생긴다 → 관절을 다시 찾는다
                if not (st.joints and st.joints.root:IsDescendantOf(character) and st.joints.kneeR:IsDescendantOf(character) and st.joints.armL:IsDescendantOf(character)) then
                    st.joints = nil
                    if now >= st.nextFind then
                        st.nextFind = now + 0.25
                        st.joints = findJoints(character)
                    end
                end
                if st.joints then pose(st, dt, now, humanoid, root) end
            else
                release(st)
            end
        end
    end
    for character in pairs(states) do
        if not alive[character] then states[character] = nil end
    end
end)
