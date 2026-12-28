--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — LobbyFloat (LocalScript, StarterPlayerScripts.Client)
--
--  대기실 · 커뮤니티 방에서만: 우주에 떠서 미끄러지듯 움직이고, 멈출 때 다리를 앞으로 뻗어 제동한다.
--    · 자세  : 관절의 Transform 만 그 프레임에 덧입힌다 (애니메이션 다음, 물리 이전). 충돌·높이·카메라는 그대로.
--              덧입히기를 그치면 기본 애니메이션이 다음 프레임에 그대로 돌아온다.
--    · 관성  : 내 캐릭터만. 출발은 천천히 붙고, 손을 떼면 잠깐 미끄러진다.
--    · 제외  : 전투 · 사격장 · 공터 · R6 아바타
--    · 대시  : 슬라이드하면 몸을 눕혀 화살처럼 난다 · 점프 : 저중력으로 떠올라 한 바퀴 돌고 둥실 내려앉는다
-- ============================================================================

local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local GameConfig = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("GameConfig"))
local ATTRS = GameConfig.ATTRS
local CFG = GameConfig.LOBBY_FLOAT
local SWIM = GameConfig.LOBBY_SWIM
local Sfx = require(script.Parent:WaitForChild("SoundController"))
local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))
local me = Players.LocalPlayer
local Sfx = require(script.Parent:WaitForChild("SoundController"))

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
        and plr:GetAttribute(ATTRS.FloatOff) ~= true
        and humanoid.Health > 0 and not humanoid.Sit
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

-- 이름표를 머리 위 원래 자리로 돌려놓는다
local function tagHome(st)
    if st.tag then st.tag.Adornee, st.tag.StudsOffsetWorldSpace = st.tag.Parent, st.tagAt end
    st.tag = nil
end

-- 떠다니는 동안: 발소리 · 착지 · 바람 소리를 끄고 아주 작은 기계음을 낸다 (빠를수록 · 오를수록 조금 높고 크게)
local STEP_SOUNDS = { "Running", "Landing", "FreeFalling" }
local function hum(st, root, on, dt)
    if not on and not st.hushed then return end
    if st.hushed ~= on then
        if on and not root:FindFirstChild("Running") then return end -- 기본 캐릭터 소리가 아직 만들어지지 않았다
        st.hushed = on
        for _, name in ipairs(STEP_SOUNDS) do
            local s = root:FindFirstChild(name)
            if s and s:IsA("Sound") then s.SoundGroup = on and Sfx.muted or nil end
        end
    end
    if not on then
        if st.hum then st.hum:Destroy() end
        st.hum = nil
        return
    end
    st.hum = st.hum or Sfx.hum(root)
    local v = root.AssemblyLinearVelocity
    local go = clamp(v.Magnitude / 22, 0, 1.2)
    local k = math.min(1, dt * 5)
    st.hum.Volume += (0.08 + 0.1 * go - st.hum.Volume) * k
    st.hum.PlaybackSpeed += (1.25 + 0.4 * go + clamp(v.Y, -12, 12) * 0.015 - st.hum.PlaybackSpeed) * k
end

local function release(st)
    if st.w <= 0 then return end
    st.w = 0
    st.flip = nil
    tagHome(st)
    for _, joint in pairs(st.joints or {}) do
        if joint.Parent then joint.Transform = CFrame.identity end -- 다음 프레임부터 기본 애니메이션이 다시 쓴다
    end
    for _, e in ipairs(st.jets or {}) do e.Rate = 0 end
end

-- 바닥을 박찰 때 · 내려앉을 때 퍼지는 빛 고리
local function wave(root, size, color)
    local p = Instance.new("Part")
    p.Name = "FloatRing"
    p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
    p.Shape, p.Material, p.Color, p.Transparency = Enum.PartType.Cylinder, Enum.Material.ForceField, color, 0
    p.Size = Vector3.new(0.12, 1.5, 1.5)
    p.CFrame = CFrame.new(root.Position - Vector3.new(0, 3.1, 0)) * CFrame.Angles(0, 0, rad(90))
    p.Parent = Workspace
    TweenService:Create(p, TweenInfo.new(0.55, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(0.12, size, size), Transparency = 1 }):Play()
    Debris:AddItem(p, 0.7)
end

-- 공중 자세: 두 발로 박차고 쭉 뻗기 → 몸을 말아 한 바퀴 → 팔다리를 벌리고 둥실 내려앉기
local function airPose(st, g, now, vy)
    local tuck = st.flip and sin(math.pi * clamp(st.flip, 0, 1)) or 0
    local up = clamp(vy / 30, 0, 1)
    local down = clamp(-vy / 18, 0, 1)
    local open = 1 - tuck
    local sway = sin((now + st.seed) * 2.6) * 6
    g.lean = -8 * up + 10 * down
    g.roll = g.roll * 0.5 + sway * 0.4 * down
    g.hipL = 78 * tuck + open * (-10 * up + (26 + sway) * down)
    g.hipR = 70 * tuck + open * (-22 * up + (4 - sway) * down)
    g.kneeL = -98 * tuck + open * (-6 * up - 34 * down)
    g.kneeR = -92 * tuck + open * (-14 * up - 20 * down)
    g.ankle = -34 + 22 * down
    g.arm = 52 * tuck + open * (-26 * up + 20 * down)
    g.armOut = 12 * tuck + open * (22 * up + (58 + sway) * down)
end

-- 대시 자세: 몸을 눕히고 팔을 뒤로 뻗어 화살처럼 날아간다
local function dashPose(g, k)
    local to = { lift = 0.7, lean = -66, roll = g.roll, hipL = -6, hipR = -14, kneeL = -6, kneeR = -14, ankle = -46, arm = -30, armOut = 13 }
    for key, v in pairs(to) do g[key] += (v - g[key]) * k end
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

    local vy = root.AssemblyLinearVelocity.Y
    local airborne = humanoid.FloorMaterial == Enum.Material.Air
    local owner = Players:GetPlayerFromCharacter(st.character)
    local dash = owner ~= nil and owner:GetAttribute(ATTRS.Sliding) == true
    local head = st.character:FindFirstChild("Head")
    local seen = head and head.LocalTransparencyModifier < 0.5 -- 1인칭에서는 내 입자를 숨긴다
    if airborne and not st.air and vy > 14 then -- 박차고 오르는 순간
        st.flip = 0
        local tag = head and head:FindFirstChild("SF_NameTag")
        if tag and not st.tag then -- 도는 동안 이름표는 머리를 따라 돌지 않고 제자리에 뜬다
            st.tag, st.tagAt = tag, tag.StudsOffsetWorldSpace
            tag.Adornee, tag.StudsOffsetWorldSpace = root, st.tagAt + Vector3.new(0, head.Position.Y - root.Position.Y, 0)
        end
        for _, e in ipairs(st.jets or {}) do e:Emit(16) end
        wave(root, 9, Color3.fromRGB(150, 236, 255))
        Sfx.playAt("slide", root.Position, 0.8, 1.5)
    elseif st.air and not airborne and (st.fall or 0) < -9 then -- 내려앉는 순간: 무릎이 충격을 받는다
        st.vel.lift -= 7
        st.vel.kneeL -= 620; st.vel.kneeR -= 560
        st.vel.hipL += 330; st.vel.hipR += 280
        st.vel.armOut += 420
        for _, e in ipairs(st.jets or {}) do e:Emit(9) end
        wave(root, 6.5, Color3.fromRGB(157, 123, 255))
        Sfx.playAt("slide", root.Position, 0.45, 1.1)
    end
    st.air, st.fall = airborne, airborne and vy or 0
    st.airT = airborne and (st.airT or 0) + dt or 0
    local swimming = st.airT > 1.05 -- 점프(0.8초)보다 오래 떠 있으면 유영하는 중
    if dash and not st.dash then
        for _, e in ipairs(st.jets or {}) do e:Emit(18) end
        wave(root, 5, Color3.fromRGB(150, 236, 255))
    end
    st.dash = dash
    if st.flip then -- 바닥에 일찍 닿으면 남은 회전을 빨리 끝낸다
        st.flip += dt / (airborne and CFG.FLIP or 0.2)
        if st.flip >= 1 then
            st.flip = nil
            tagHome(st)
        end
    end
    local g = goalPose(st, now, move, dash and 0 or brake, airborne)
    if swimming then -- 오를 때는 팔을 몸에 붙이고 쭉, 내려올 때는 팔다리를 벌린다
        local up, down = clamp(vy / SWIM.VSPEED, 0, 1), clamp((-vy - 2) / SWIM.VSPEED, 0, 1)
        g.lean += -10 * up + 8 * down
        g.arm += -26 * up + 14 * down
        g.armOut += 4 * up + 44 * down
        g.hipL += -10 * up + 16 * down
        g.hipR += -14 * up + 4 * down
        g.kneeL += -8 * up - 22 * down
        g.kneeR += -14 * up - 12 * down
    elseif airborne then
        airPose(st, g, now, vy)
    end
    if dash and not st.flip then dashPose(g, 1) end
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
    local p, j, w = st.value, st.joints, st.w * 0.92
    local function put(joint, cf) joint.Transform = joint.Transform:Lerp(cf, w) end
    local X = function(d) return CFrame.Angles(rad(d), 0, 0) end
    -- 공중제비: 가만히 뛰면 뒤로, 달리며 뛰면 앞으로 한 바퀴 (천천히 시작해 천천히 멎는다)
    local spin = 0
    if st.flip then
        if st.flip < 0.06 then st.flipSide = move > 0.35 and -1 or 1 end
        spin = st.flip * st.flip * (3 - 2 * st.flip) * 360 * (st.flipSide or 1)
    end
    put(j.root, CFrame.new(0, p.lift, 0) * CFrame.Angles(rad(p.lean + spin), 0, rad(p.roll)))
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

    for _, e in ipairs(jets(st) or {}) do
        e.Enabled = seen == true
        e.Rate = dash and 90 or swimming and (vy > 3 and 55 or 6 + 14 * move) or (airborne and (vy < -4 and 16 or 0) or 14 * move)
    end
end

-- 내 캐릭터의 관성: 이동 입력(0~1)을 천천히 올리고 천천히 내린다.
-- 속도를 직접 쓰면 Humanoid 가 바로 0 으로 되돌려서, 기본 조작이 넣은 입력을 바로 뒤에서 다듬는다 (키보드·조이스틱 공통)
local drift = Vector3.zero
local course = nil -- 슬라이드 · 대시를 시작한 방향 (끝날 때까지 이 방향으로만 나간다)
-- 내 캐릭터의 저중력: 떠 있는 구역에서 뛰면 오래 떠올랐다가 천천히 내려온다
local lifter = nil
local function moonGravity(root, humanoid)
    if not (lifter and lifter.Parent == root) then
        if lifter then lifter:Destroy() end
        lifter = nil
        local at = root:FindFirstChild("RootAttachment") or root:FindFirstChildOfClass("Attachment")
        if not at then return end
        lifter = Instance.new("VectorForce")
        lifter.Name, lifter.Attachment0, lifter.RelativeTo, lifter.ApplyAtCenterOfMass = "FloatLift", at, Enum.ActuatorRelativeTo.World, true
        lifter.Force = Vector3.zero
        lifter.Parent = root
    end
    local on = humanoid.FloorMaterial == Enum.Material.Air and floats(me, humanoid)
    local keep = root.AssemblyLinearVelocity.Y > 0 and CFG.RISE_G or CFG.FALL_G
    lifter.Force = on and Vector3.new(0, root.AssemblyMass * Workspace.Gravity * (1 - keep), 0) or Vector3.zero
end
-- ── 위아래로 유영: 점프를 길게 누르면 떠오르고 Shift(터치는 ▼)로 내려온다 ──────────
local swim = { on = false, v = 0, held = 0, touchDown = false }
local function roofAt(x, z)
    local zone = GameConfig.ZONES[me:GetAttribute(ATTRS.Zone)]
    if not zone then return 0 end
    local h = zone.h
    for _, r in pairs(zone.rooms or {}) do
        if x >= r.x0 and x <= r.x1 and z >= r.z0 and z <= r.z1 and not (x >= zone.x0 and x <= zone.x1 and z >= zone.z0 and z <= zone.z1) then h = r.h end
    end
    return h * GameConfig.STUD_PER_METER - SWIM.CEIL_MARGIN
end
-- 이동 입력(수평)을 화면이 보는 방향으로 기울인다 → 수평 방향, 위아래 비율(-1~1)
--   3인칭은 평소에도 살짝 내려다보므로 그 둘레(-20~0도)는 수평으로 친다. 1인칭은 정면 둘레만.
local function aimSwim(dir)
    local cam = Workspace.CurrentCamera.CFrame
    local look = cam.LookVector
    local flat = Vector3.new(look.X, 0, look.Z)
    if dir.Magnitude < 0.05 or flat.Magnitude < 0.01 then return dir, 0 end
    flat = flat.Unit
    local head = me.Character and me.Character:FindFirstChild("Head")
    local third = head ~= nil and (cam.Position - head.Position).Magnitude > GameConfig.CAMERA.FIRST_PERSON_DIST
    local mid, dead = third and -10 or 0, third and 10 or 4
    local off = math.deg(math.asin(clamp(look.Y, -1, 1))) - mid
    local pitch = math.rad(clamp((math.abs(off) - dead) * 1.35, 0, 82)) * math.sign(off)
    local ahead = dir:Dot(flat) -- 앞으로 가는 몫만 기울인다 (옆걸음은 수평, 뒤로 가면 반대로)
    return dir - flat * ahead * (1 - math.cos(pitch)), ahead * math.sin(pitch)
end
local function stopSwim()
    swim.on, swim.held, swim.v = false, 0, 0
    if swim.lin then swim.lin:Destroy() end
    swim.lin = nil
end
local function swimStep(dt, root, humanoid, dashing, climb)
    if not floats(me, humanoid) then
        if swim.on or swim.lin then stopSwim() end
        return
    end
    local air = humanoid.FloorMaterial == Enum.Material.Air
    local up = humanoid.Jump -- 키보드 Space · 터치 점프 버튼 · 패드가 모두 여기로 온다
    local down = swim.touchDown or (UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) and not UserInputService:GetFocusedTextBox())
    swim.held = up and swim.held + dt or 0
    if not swim.on then
        if not (air and (swim.held > SWIM.HOLD or (down and root.Position.Y > 11))) then return end
        swim.on, swim.v = true, root.AssemblyLinearVelocity.Y
    elseif not air and swim.v <= 0.5 then -- 발이 닿으면 바로 바닥에 선 것이다
        stopSwim()
        return
    end
    if not (swim.lin and swim.lin.Parent == root) then
        local at = root:FindFirstChild("RootAttachment") or root:FindFirstChildOfClass("Attachment")
        if not at then return end
        if swim.lin then swim.lin:Destroy() end
        local lin = Instance.new("LinearVelocity")
        lin.Name, lin.Attachment0, lin.RelativeTo = "FloatSwim", at, Enum.ActuatorRelativeTo.World
        lin.VelocityConstraintMode, lin.LineDirection = Enum.VelocityConstraintMode.Line, Vector3.yAxis
        lin.Parent = root
        swim.lin = lin
    end
    local want = climb * humanoid.WalkSpeed + (up and SWIM.VSPEED or down and -SWIM.VSPEED or pressing and 0 or -SWIM.SINK)
    want = dashing and 0 or clamp(want, -humanoid.WalkSpeed, humanoid.WalkSpeed)
    want = math.min(want, (roofAt(root.Position.X / GameConfig.STUD_PER_METER, root.Position.Z / GameConfig.STUD_PER_METER) - root.Position.Y) * 5) -- 천장 앞에서 부드럽게 멈춘다
    swim.v += clamp(want - swim.v, -SWIM.VACCEL * dt, SWIM.VACCEL * dt)
    swim.lin.MaxForce = root.AssemblyMass * (Workspace.Gravity + 160)
    swim.lin.LineVelocity = swim.v
end
if UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled then -- 터치: 점프 버튼 위쪽의 ▼ (떠 있을 때만)
    local gui = Instance.new("ScreenGui")
    gui.Name, gui.ResetOnSpawn = "SpaceFPS_Swim", false
    gui.Parent = me:WaitForChild("PlayerGui")
    local b = Instance.new("TextButton")
    b.Name, b.Text, b.AnchorPoint, b.Position, b.Size = "Down", "", Vector2.new(1, 0.5), UDim2.new(1, -16, 0.5, 0), UDim2.fromOffset(58, 58)
    b.Visible = false
    b.Parent = gui
    ButtonStyle.glass(b, Color3.fromRGB(120, 220, 255), UDim.new(1, 0))
    ButtonStyle.icon(b, "down", 30, Color3.fromRGB(235, 248, 255), b.ZIndex + 1).Position = UDim2.fromScale(0.5, 0.5)
    b.InputBegan:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch then swim.touchDown = true end
    end)
    UserInputService.InputEnded:Connect(function(inp)
        if inp.UserInputType == Enum.UserInputType.Touch and swim.touchDown then swim.touchDown = false end
    end)
    swim.button = b
end
RunService:BindToRenderStep("SF_LobbyDrift", Enum.RenderPriority.Input.Value + 5, function(dt)
    local character = me.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    if not humanoid then return end
    local dir = humanoid.MoveDirection
    pressing = dir.Magnitude > 0.05
    local body = character:FindFirstChild("HumanoidRootPart")
    if body then
        moonGravity(body, humanoid)
        local climb = 0
        if swim.on then dir, climb = aimSwim(dir) end
        swimStep(dt, body, humanoid, me:GetAttribute(ATTRS.Sliding) == true, climb)
        if swim.on and lifter then lifter.Force = Vector3.zero end
        if swim.button then
            swim.button.Visible = swim.on
            if not swim.on then swim.touchDown = false end
        end
        if me:GetAttribute(ATTRS.Sliding) == true then
            if not course then -- 누르던 방향으로, 이동 키가 없으면 보는 쪽으로 (모든 구역)
                local look = pressing and dir or body.CFrame.LookVector * Vector3.new(1, 0, 1)
                course = look.Magnitude > 0.05 and look.Unit or Vector3.zero
            end
            drift = course
            humanoid:Move(course)
            return
        end
        course = nil
    end
    if not floats(me, humanoid) or (humanoid.FloorMaterial == Enum.Material.Air and not swim.on) then
        drift = dir -- 공중 · 다른 구역에서는 원래 조작 그대로
        return
    end
    drift = drift:Lerp(dir, 1 - math.exp(-math.min(dt, 0.1) * (pressing and (swim.on and SWIM.ACCEL or CFG.ACCEL) or (swim.on and SWIM.BRAKE or CFG.BRAKE))))
    if not pressing and drift.Magnitude < 0.04 then drift = Vector3.zero end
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
                hum(st, root, true, dt)
            else
                hum(st, root, false, dt)
                release(st)
            end
        end
    end
    for character in pairs(states) do
        if not alive[character] then states[character] = nil end
    end
end)
