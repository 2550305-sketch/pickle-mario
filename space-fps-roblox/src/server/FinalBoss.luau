--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalBoss (ModuleScript, ServerScriptService.Server)
--  최종 보스(10-5) 연출의 진행. 연출 중에는 전투를 멈추고 플레이어를 붙잡아 둔다 (그동안 무적).
--  카메라·효과는 클라이언트(FinalCineFX)가 그린다. api 는 ModeService 가 채운다.
-- ============================================================================
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local FC = require(Shared:WaitForChild("FinalCine"))

local S = GameConfig.STUD_PER_METER
local PREP = GameConfig.ATTRS.PrepUntil -- 사격·슬라이드 잠금 (출격 카운트다운과 같은 속성)

local FinalBoss = {}
FinalBoss.api = {} -- root · send · place · invuln · kill · clear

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

local function info(rec)
    return { pos = rec.pos, height = rec.headHeight * rec.scale * S }
end

function FinalBoss.intro(sess, rec)
    local root = FinalBoss.api.root(sess.player)
    stage(sess, rec, root and math.max(FC.BOSS_Z, root.Position.Z / S - sess.arena.cz - FC.INTRO_GAP) or FC.BOSS_Z)
    rec.invulnUntil = os.clock() + FC.INTRO
    FinalBoss.api.invuln(sess.player, 6.5)
    begin(sess, "intro", info(rec))
end

function FinalBoss.roar(sess, rec)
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
            c.n = 0
            begin(sess, "qte")
        end
    elseif c.step == "qte" then
        if c.n >= FC.NEED or t >= FC.QTE_MAX then begin(sess, "finish") end
    elseif c.step == "finish" and t >= FC.FINISH then
        FinalBoss.api.kill(sess)
        unlock(sess, c)
        begin(sess, "win")
    end
    return true
end

return FinalBoss