--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalBoss (ModuleScript, ServerScriptService.Server)
--  최종 보스(10-5) 페이즈 2 의 진행. 전투 중에는 제자리에서 전용 공격 7종(BossPhase2)을 쓴다.
--  HP 1 포효 뒤에는 발판 등반(climb): 조작은 돌려주고, 체크포인트 · 낙하 · 가시 · 경비 · 불덩이를 판정한다. 그 밖의 연출 중에는 전투를 멈추고 플레이어를 붙잡아 둔다 (그동안 무적).
--  카메라·효과는 클라이언트(FinalCineFX)가 그린다. api 는 ModeService 가 채운다.
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local FC = require(Shared:WaitForChild("FinalCine"))
local BossPhase2 = require(script.Parent:WaitForChild("BossPhase2"))

local S = GameConfig.STUD_PER_METER
local PREP = GameConfig.ATTRS.PrepUntil -- 사격·슬라이드 잠금 (출격 카운트다운과 같은 속성)

local FinalBoss = {}
FinalBoss.api = {} -- root · send · place · invuln · kill · clear · refill
--  sweep(sess) 부하 정리 · guard(sess, etype, x, y, z, r) 발판 위에 부하를 세우고 rec 를 돌려준다 · toast(player, text, kind)

local TURN = 0.42                                    -- 플레이어를 돌아보는 빠르기 (rad/s)
local ADDS = { "scout", "stalker", "gunner", "spitter", "detonator", "drone" }
local ADD_FIRST, ADD_EVERY, ADD_CAP = 5.5, 7.5, 4    -- 일반 몹 합류
local SUPPLY = { 0.75, 0.5, 0.25 }                   -- 보스 체력이 이 아래로 내려갈 때마다 보급

local function clock()
    return Workspace:GetServerTimeNow()
end

local function unlock(sess, c)
    if c.root and c.root.Parent then c.root.Anchored = false end
    c.root = nil
    sess.player:SetAttribute(PREP, 0)
end

local function begin(sess, step, extra)
    local c = sess.cine or {}
    c.step, c.at = step, clock()
    sess.cine = c
    local ev = extra or {}
    ev.kind, ev.step, ev.at = "final", step, c.at
    FinalBoss.api.send(sess, ev)
    return c
end

-- 아레나 안의 자리 (가운데 기준 m · 벽에서 8m 안쪽까지)
local function spot(arena, z, y)
    return Vector3.new(arena.cx * S, y, (arena.cz + math.clamp(z, 8 - arena.halfZ, arena.halfZ - 8)) * S)
end

-- 보스를 정해진 자리에 세우고 플레이어 쪽(+Z)을 보게 한다
local function stage(sess, rec, z)
    rec.pos = spot(sess.arena, z, 0)
    rec.yaw = math.pi
    rec.gait = 0
    FinalBoss.api.place(rec)
    for _, p in ipairs(rec.parts) do
        if p.Anchored then
            p:SetAttribute("Owner", sess.player.UserId)
            CollectionService:AddTag(p, FC.TAG)
        end
    end
end

local function feetOf(sess)
    return BossPhase2.feetOf(sess.player)
end

local function info(rec)
    return { pos = rec.pos, height = rec.headHeight * rec.scale * S }
end

function FinalBoss.intro(sess, rec)
    local root = FinalBoss.api.root(sess.player)
    stage(sess, rec, root and math.max(FC.BOSS_Z, root.Position.Z / S - sess.arena.cz - FC.INTRO_GAP) or FC.BOSS_Z)
    rec.invulnUntil = os.clock() + FC.INTRO
    FinalBoss.api.invuln(sess.player, 6.5)
    rec.p2camp, rec.addT, rec.supply = 3, ADD_FIRST, 1
    BossPhase2.start(rec, 2.2) -- 변신이 끝나고 2.2초 뒤 첫 공격
    begin(sess, "intro", info(rec))
end

-- 전투 중 매 프레임: 제자리에서 천천히 돌아보며 전용 공격 · 일반 몹 합류 · 보급 (원본 updateFinal 의 fight)
function FinalBoss.fight(sess, rec, dt)
    local root = FinalBoss.api.root(sess.player)
    if not root then return end
    local p = root.Position
    local d = (math.atan2(rec.pos.X - p.X, rec.pos.Z - p.Z) - rec.yaw + math.pi) % (math.pi * 2) - math.pi
    rec.yaw += math.clamp(d, -TURN * dt, TURN * dt)
    FinalBoss.api.place(rec)
    if sess.cine then return FinalBoss.climb(sess, rec, dt) end

    BossPhase2.step(sess, rec, dt)
    if sess.state ~= "active" then return end

    rec.addT -= dt
    if rec.addT <= 0 then
        rec.addT = ADD_EVERY
        local rings, a = {}, sess.arena
        for _ = 1, 2 do
            local ang, r = math.random() * math.pi * 2, 24 + math.random() * 24
            local x = math.clamp(rec.pos.X / S + math.sin(ang) * r, a.cx - a.halfX + 3, a.cx + a.halfX - 3)
            local z = math.clamp(rec.pos.Z / S + math.cos(ang) * r, a.cz - a.halfZ + 3, a.cz + a.halfZ - 3)
            if (x - p.X / S) ^ 2 + (z - p.Z / S) ^ 2 > 144 and BossPhase2.api.summon(sess, ADDS[math.random(#ADDS)], x, z, ADD_CAP) then
                rings[#rings + 1] = Vector3.new(x * S, 0, z * S)
            end
        end
        if #rings > 0 then FinalBoss.api.send(sess, { kind = "p2", rings = rings }) end
    end

    while SUPPLY[rec.supply] and rec.hp <= rec.maxHp * SUPPLY[rec.supply] do
        rec.supply += 1
        for _ = 1, 2 do
            BossPhase2.dropKit(sess, rec, p.X / S + math.random() * 10 - 5, p.Z / S + math.random() * 10 - 5)
        end
        FinalBoss.api.refill(sess.player)
        FinalBoss.api.send(sess, { kind = "banner", text = "보급 투하 — 탄약 · 메디킷", duration = 2200 })
    end
end

-- ── 발판 등반 ────────────────────────────────────────────────────────────────
local GUARDS = { { "scout", "gunner" }, { "gunner", "stalker" }, { "spitter", "scout" } }
local MOBS = { "stalker", "gunner", "spitter", "scout" }
local WAKE = 10.5 -- 경비가 깨어나는 거리 (m)

local function toStep(sess, c, i)
    local root = FinalBoss.api.root(sess.player)
    if not root then return end
    local st = c.course.steps[i]
    root.AssemblyLinearVelocity = Vector3.zero
    root.CFrame = CFrame.new(st.x * S, st.y * S + GameConfig.SPAWN_ROOT_Y + 0.2, st.z * S) * CFrame.Angles(0, st.yaw + math.pi, 0)
end

local function startClimb(sess, c)
    local rec = sess.boss
    local course = FC.course(rec.pos.X / S, rec.pos.Z / S, rec.headHeight * rec.scale, c.to.X / S, c.to.Z / S)
    local ev = info(rec)
    ev.to, ev.check = c.to, rec.climbCheck
    unlock(sess, c)
    begin(sess, "climb", ev)
    c.course, c.check, c.low, c.armed = course, 0, 0, false
    c.mobT, c.fireT = 6.5, 2.6
    rec.p2s.patT = math.huge -- 등반 중에는 전용 공격을 쓰지 않는다
    FinalBoss.api.invuln(sess.player, 3)
    FinalBoss.api.refill(sess.player)
    local _, hum = FinalBoss.api.root(sess.player)
    if hum and hum.Health > 0 then hum.Health = hum.MaxHealth end
    BossPhase2.dropKit(sess, rec, course.steps[1].x + 1.8, course.steps[1].z)
    for n, mark in ipairs(course.guards) do
        local st = course.steps[mark.i]
        if mark.i > (rec.climbCheck or 0) then
            for j, etype in ipairs(GUARDS[n]) do
                local side = j == 1 and -1.6 or 1.6
                local g = FinalBoss.api.guard(sess, etype, st.x + math.cos(st.yaw) * side, st.y, st.z - math.sin(st.yaw) * side, 0.9)
                g.maxHp = math.max(32, math.floor(g.maxHp * 0.72 + 0.5))
                g.hp = g.maxHp
            end
        end
    end
    if (rec.climbCheck or 0) > 1 then -- 쓰러졌다가 부활해 다시 온 경우: 올랐던 곳부터
        c.check = rec.climbCheck
        toStep(sess, c, c.check)
    end
end

-- 발판 위의 부하: 자리를 벗어나지 않고, 가까이 오면 깨어나 공격한다
function FinalBoss.guard(sess, rec, dt)
    local p = feetOf(sess)
    if not p then return end
    local at, home = rec.pos / S, rec.perch
    local dx, dz = p.X - at.X, p.Z - at.Z
    local dist = math.sqrt(dx * dx + dz * dz)
    local level = math.abs(p.Y - home.y) < 3
    if not rec.awake then
        if dist < WAKE and level then rec.awake = true end
    else
        rec.yaw = math.atan2(-dx, -dz)
        local hx, hz = p.X - home.x, p.Z - home.z
        local far = math.max(0.01, math.sqrt(hx * hx + hz * hz))
        local reach = level and math.min(home.r, far) or 0
        local gx, gz = home.x + hx / far * reach - at.X, home.z + hz / far * reach - at.Z
        local gap = math.sqrt(gx * gx + gz * gz)
        if gap > 0.05 and dist > 1.2 then
            local go = math.min(gap, rec.speed * dt)
            rec.pos += Vector3.new(gx / gap * go, 0, gz / gap * go) * S
        end
        if rec.attackT <= 0 and level and dist <= rec.rangeM then
            rec.attackT = rec.atkCd
            if not rec.ranged or math.random() < 0.55 then BossPhase2.api.hurt(sess, rec.dmg, rec) end
        end
    end
    FinalBoss.api.place(rec)
end

function FinalBoss.climb(sess, rec, dt)
    local c = sess.cine
    if c.step ~= "climb" then return end
    BossPhase2.step(sess, rec, dt) -- 불덩이 · 메디킷 판정
    if sess.cine ~= c or sess.state ~= "active" then return end
    local p = feetOf(sess)
    local root, hum = FinalBoss.api.root(sess.player)
    if not p or not root or hum.Health <= 0 then return end
    local steps, C, now = c.course.steps, FC.CLIMB, clock()
    local t = now - c.at

    for i = c.check + 1, math.min(#steps, c.check + 20) do
        local st = steps[i]
        if math.abs(p.Y - st.y) < 0.4 and (p.X - st.x) ^ 2 + (p.Z - st.z) ^ 2 < (st.w / 2) ^ 2 then c.check = i end
    end
    rec.climbCheck = c.check

    -- 가시: 서버가 보는 위치만큼 과거의 상태로 판정한다
    local seen = BossPhase2.seenAt(sess) - c.at
    if t >= (c.trapT or 0) then
        for _, mark in ipairs(c.course.traps) do
            local st = steps[mark.i]
            local dx, dz = p.X - st.x, p.Z - st.z
            local s, k = math.sin(st.yaw), math.cos(st.yaw)
            if FC.trap(mark, seen) == "up" and math.abs(dx * k - dz * s) < C.TRAP_W / 2 and math.abs(dx * s + dz * k) < C.TRAP_D / 2
                and p.Y - st.y < C.SPIKE_H and p.Y > st.y - 0.5 then
                c.trapT = t + 0.6
                BossPhase2.api.hurt(sess, C.TRAP_DMG, rec)
                if sess.cine ~= c then return end
            end
        end
    end

    -- 바닥으로 떨어졌다: 체력을 깎고 마지막으로 밟은 발판으로
    c.low = (t > C.GRACE and c.check >= 2 and p.Y < 0.5) and c.low + dt or 0
    if c.low > 0.25 then
        c.low = 0
        BossPhase2.api.hurt(sess, C.FALL_DMG, rec)
        if sess.cine ~= c or hum.Health <= 0 then return end
        toStep(sess, c, c.check)
        FinalBoss.api.invuln(sess.player, 1.4)
        FinalBoss.api.toast(sess.player, "발판에서 추락! 마지막 발판으로 복귀했습니다", "bad")
        return
    end

    -- 정상에 서면 머리로 뛰어내릴 수 있다
    local top = c.course.summit
    if not c.armed and p.Y > top.y - 0.4 and (p.X - top.x) ^ 2 + (p.Z - top.z) ^ 2 < 16 then
        c.armed = true
        FinalBoss.api.send(sess, { kind = "final", step = "armed" })
    end
    local headY = c.course.headY
    if c.armed and root.AssemblyLinearVelocity.Y < -12 and p.Y < headY + 8.5 and p.Y > headY - 4
        and (p.X - c.course.headX) ^ 2 + (p.Z - c.course.headZ) ^ 2 < 24 ^ 2 then
        FinalBoss.api.sweep(sess)
        BossPhase2.clear(sess, rec)
        FinalBoss.api.invuln(sess.player, 60)
        rec.climbCheck = nil
        c.n = 0
        local ev = info(rec)
        ev.yaw = rec.yaw - math.pi
        begin(sess, "qte", ev)
        return
    end

    c.mobT -= dt
    if c.mobT <= 0 then -- 앞쪽 발판에 한 마리씩
        c.mobT = C.MOB_EVERY
        local i = c.check + math.random(8, 14)
        local st = steps[i]
        if st and i > 24 and i < #steps - 4 and not (c.mob and c.mob.alive) then
            for _, list in ipairs({ c.course.walls, c.course.traps, c.course.guards }) do
                for _, mark in ipairs(list) do if mark.i == i then st = nil end end
            end
            if st then
                c.mob = FinalBoss.api.guard(sess, MOBS[math.random(#MOBS)], st.x, st.y, st.z, 0.6)
                FinalBoss.api.send(sess, { kind = "p2", rings = { Vector3.new(st.x, st.y, st.z) * S } })
            end
        end
    end
    c.fireT -= dt
    if c.fireT <= 0 then
        c.fireT = C.FIRE_EVERY
        BossPhase2.fireball(sess, rec, p.X + math.random() * 2.4 - 1.2, p.Y, p.Z + math.random() * 2.4 - 1.2)
    end
end

function FinalBoss.roar(sess, rec)
    FinalBoss.api.sweep(sess) -- 충격파에 부하들도 쓸려 나간다
    BossPhase2.clear(sess, rec) -- 남은 장판 · 메디킷 정리
    rec.hp = 1
    rec.invulnUntil = math.huge
    stage(sess, rec, FC.BOSS_Z)
    FinalBoss.api.invuln(sess.player, 60)
    local root = FinalBoss.api.root(sess.player)
    local ev = info(rec)
    ev.from = root and root.Position or rec.pos
    ev.to = spot(sess.arena, FC.LAND_Z, GameConfig.SPAWN_ROOT_Y)
    begin(sess, "roar", ev).to = ev.to
end

-- 연타 한 번. 시간당 가능한 횟수를 넘는 요청은 세지 않는다
function FinalBoss.press(sess)
    local c = sess and sess.cine
    if not c or c.step ~= "qte" then return end
    if c.n < math.floor((clock() - c.at) / (FC.TAP_GAP * 0.9)) + 1 then c.n += 1 end
end

-- 연출을 도중에 멈춘다 (쓰러짐 · 나가기 · 판 종료)
function FinalBoss.stop(sess)
    local c = sess.cine
    if not c then return end
    sess.cine = nil
    unlock(sess, c)
    if c.step == "climb" then FinalBoss.api.sweep(sess) end
    local rec = sess.boss
    if rec and rec.final then rec.invulnUntil = 0 end -- HP 1 이면 다시 맞았을 때 포효부터 이어진다
    if sess.state ~= "dead" then FinalBoss.api.invuln(sess.player, 2.5) end
    FinalBoss.api.send(sess, { kind = "final", step = "stop" })
end

-- 매 프레임. true 를 돌려주는 동안 ModeService 는 전투를 진행하지 않는다
function FinalBoss.update(sess)
    local c = sess.cine
    if not c then return false end
    local t = clock() - c.at
    if c.step == "win" then
        if t >= FC.WIN then
            sess.cine = nil
            FinalBoss.api.clear(sess)
        end
        return true
    end

    if c.step == "climb" then return false end -- 조작과 부하 AI 는 살아 있다. 진행은 FinalBoss.climb

    local root = FinalBoss.api.root(sess.player)
    if root and not root.Anchored then
        root.Anchored = true
        c.root = root
    end
    if (sess.player:GetAttribute(PREP) or 0) < clock() + 1 then
        sess.player:SetAttribute(PREP, clock() + 30)
    end

    if c.step == "intro" then
        if t >= FC.INTRO then
            sess.cine = nil
            unlock(sess, c)
        end
    elseif c.step == "roar" then
        if t >= FC.ROAR and not c.moved then
            c.moved = true
            if root then root.CFrame = CFrame.new(c.to) end -- 앞(-Z)에 보스가 있다
        end
        if t >= FC.ROAR + FC.FLY + FC.LAND then
            startClimb(sess, c)
        end
    elseif c.step == "qte" then
        if c.n >= FC.NEED or t >= FC.QTE_MAX then begin(sess, "finish") end
    elseif c.step == "finish" and t >= FC.FINISH then
        FinalBoss.api.kill(sess)
        if root then root.CFrame = CFrame.new(spot(sess.arena, FC.BOSS_Z + 34, GameConfig.SPAWN_ROOT_Y + 1.5)) end -- 공중에서 붙잡힌 플레이어를 바닥으로
        unlock(sess, c)
        begin(sess, "win")
    end
    return true
end

return FinalBoss