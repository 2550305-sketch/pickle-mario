--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — BossPhase2 (ModuleScript, ServerScriptService.Server)
--  스토리 1·2·3부 마지막 보스와 최종 보스(10-5)의 페이즈 2 전용 공격 (원본 p2Malgor · p2Nox · p2Sovereign · finalRunPattern)
--    · 5종(최종 보스는 7종)을 섞어 한 번씩 쓰고 다시 섞는다. 같은 공격이 연달아 나오지 않는다.
--    · 피해는 여기서 판정하고, 그림은 ModeEvent { kind = "p2" } 를 받은 클라이언트가 그린다.
--  ModeService 가 api 를 채운다: send(sess, ev) · hurt(sess, dmg, rec) · summon(sess, etype, xM, zM) ·
--                              root(player) → HumanoidRootPart, Humanoid · summonBoss(sess, xM, zM) → 이름 ·
--                              heal(sess) → 회복했으면 true · rayParams(sess)
-- ============================================================================
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local BP = require(Shared:WaitForChild("BossPatterns"))
local FC = require(Shared:WaitForChild("FinalCine"))

local S = GameConfig.STUD_PER_METER
local LEAD = 0.1       -- 장판 시작을 조금 뒤로 잡아 클라이언트가 처음부터 그리게 한다
local SEEN_LATE = 0.2  -- 서버에는 캐릭터의 움직임이 회선 지연 말고도 이만큼 늦게 보인다 (Studio 실측 0.17~0.27초)
local MAX_MINIONS = 8  -- 이보다 많으면 부하를 더 부르지 않는다
local MAX_KITS = 3     -- 바닥에 놓인 메디킷 수
local LOW_STEP = 0.6   -- 이보다 낮은 단은 바닥으로 본다 (m)

local BossPhase2 = { api = {} }
local api = BossPhase2.api

local function rand(a, b)
    return a + math.random() * (b - a)
end

function BossPhase2.start(rec, wait)
    rec.p2s = { hazards = {}, bag = {}, last = "", patT = wait or 1.4, kitId = 0 }
end

-- 장판을 모두 지운다 (보스 처치 · 플레이어 다운 · 판 종료)
function BossPhase2.clear(sess, rec)
    local st = rec.p2s
    if not st then return end
    st.hazards = {}
    st.patT = 2
    api.send(sess, { kind = "p2", clear = true })
end

local function nextPattern(st, camp)
    if #st.bag == 0 then
        local bag = table.clone(BP.CAMPS[camp])
        for i = #bag, 2, -1 do
            local j = math.random(1, i)
            bag[i], bag[j] = bag[j], bag[i]
        end
        if bag[1] == st.last then bag[1], bag[2] = bag[2], bag[1] end
        st.bag = bag
    end
    return table.remove(st.bag, 1)
end

-- ctx: 한 번의 공격을 짜는 동안 쓰는 값 — e(보스)·p(플레이어) 위치(m), 장판 목록
local function clampTo(ctx, x, z)
    local a = ctx.arena
    return math.clamp(x, a.cx - a.halfX + 3, a.cx + a.halfX - 3), math.clamp(z, a.cz - a.halfZ + 3, a.cz + a.halfZ - 3)
end
local function add(ctx, kind, x, z, h)
    h.k = kind
    h.x, h.z = clampTo(ctx, x, z)
    ctx.list[#ctx.list + 1] = h
end
local function summon(ctx, etype, x, z)
    x, z = clampTo(ctx, x, z)
    if api.summon(ctx.sess, etype, x, z, MAX_MINIONS) then
        ctx.rings[#ctx.rings + 1] = Vector3.new(x * S, 0, z * S)
    end
end
-- 보스에서 사방으로 퍼지는 탄 + 플레이어를 따라가는 탄 2발.
-- 원본은 머리 높이에서 위쪽으로 쏘아 바닥의 플레이어에게 닿지 않는다 → 가슴 높이로 퍼지게 한다.
local function volley(ctx, n, speed, dmgMul, color, aimed)
    local e, p = ctx.e, ctx.p
    for i = 0, n - 1 do
        local a = i / n * math.pi * 2
        add(ctx, "shot", e.X, e.Z, { y = 1.2, vx = math.sin(a) * speed, vy = 0, vz = math.cos(a) * speed, r = 0.45, dmg = ctx.dmg * dmgMul, color = color })
    end
    for _ = 1, 2 do
        local d = Vector3.new(p.X + rand(-aimed.spread, aimed.spread) - e.X, p.Y + 1.2 - 5, p.Z + rand(-aimed.spread, aimed.spread) - e.Z).Unit * aimed.speed
        add(ctx, "shot", e.X, e.Z, { y = 5, vx = d.X, vy = d.Y, vz = d.Z, r = aimed.r, homing = aimed.homing, dmg = ctx.dmg * aimed.dmgMul, color = aimed.color })
    end
end

local RUN = {}

-- ── 1부 · 오버로드 말고르 (성운 · 우주) ──
function RUN.starfall(c) -- 발밑에 별 그림자가 먼저 뜨고 시차를 두고 떨어진다
    for i = 0, 6 do
        local a = i / 7 * math.pi * 2 + rand(-0.4, 0.4)
        local d = i == 0 and rand(0, 2) or rand(5, 14)
        add(c, "drop", c.p.X + math.cos(a) * d, c.p.Z + math.sin(a) * d, { r = 2.7, warn = 1.0 + i * 0.17, dmg = 17, color = 0xff5ea8, rim = 0xffd166 })
    end
end
function RUN.singularity(c) -- 끌려 들어간 뒤 수축 폭발
    local dx, dz = c.p.X - c.e.X, c.p.Z - c.e.Z
    local a = math.atan2(dx, dz)
    local d = math.max(9, math.min(18, math.sqrt(dx * dx + dz * dz) * 0.55))
    local x, z = c.e.X + math.sin(a) * d, c.e.Z + math.cos(a) * d
    add(c, "pull", x, z, { dur = 1.6, str = 4.2, r = 2.9, dmg = 18, color = 0xb46bff })
    add(c, "wave", x, z, { delay = 2.3, speed = 16, maxR = 26, thick = 1.2, dmg = 13, color = 0xb46bff })
end
function RUN.novaring(c) -- 세 번 퍼지는 고리
    for i, color in ipairs({ 0xff3d7f, 0xb46bff, 0xffd166 }) do
        add(c, "wave", c.e.X, c.e.Z, { delay = (i - 1) * 0.7, speed = 15 + (i - 1) * 3.5, maxR = 42, thick = 1.25, dmg = 15, color = color })
    end
end
function RUN.cometline(c) -- 플레이어를 향한 세 갈래 궤도
    local ang = math.atan2(c.p.X - c.e.X, c.p.Z - c.e.Z)
    for i = -1, 1 do
        add(c, "line", c.p.X + math.cos(ang) * i * 4.4, c.p.Z - math.sin(ang) * i * 4.4,
            { ang = ang, len = 36, w = 2.6, warn = 1.15 + (i + 1) * 0.12, dmg = 16, color = 0xff3d7f, style = "comet" })
    end
end
function RUN.starcall(c) -- 부하 3 + 성광탄 10 + 유도 2
    for i, etype in ipairs({ "scout", "gunner", "spitter" }) do
        local a = (i - 1) / 3 * math.pi * 2 + rand(0, 1)
        summon(c, etype, c.e.X + math.cos(a) * rand(6, 11), c.e.Z + math.sin(a) * rand(6, 11))
    end
    volley(c, 10, 13, 0.45, 0xffd166, { spread = 2, speed = 11, dmgMul = 0.5, homing = 1.8, r = 0.45, color = 0xb46bff })
end

-- ── 2부 · 녹스 황제 (어둠 · 제국 군단) ──
function RUN.legion(c) -- 플레이어 사방에서 부대가 내려온다
    for i, etype in ipairs({ "scout", "gunner", "brute", "stalker" }) do
        local a = (i - 1) / 4 * math.pi * 2 + 0.55
        summon(c, etype, c.p.X + math.cos(a) * 12, c.p.Z + math.sin(a) * 12)
    end
end
function RUN.blacksun(c) -- 두 겹으로 번갈아 선 장판 + 고리
    for i = 0, 7 do
        local a = i / 8 * math.pi * 2
        local d = i % 2 == 1 and 19 or 11.5
        add(c, "zone", c.e.X + math.cos(a) * d, c.e.Z + math.sin(a) * d, { r = 3.5, H = 9, warn = 1.35, dmg = 16, color = 0x6a1c8a, rim = 0xff2d55 })
    end
    add(c, "wave", c.e.X, c.e.Z, { delay = 1.4, speed = 15, maxR = 34, thick = 1.2, dmg = 13, color = 0xb46bff })
end
function RUN.execution(c) -- 서로 다른 각도에서 세 번 내리치는 검
    local base = math.atan2(c.p.X - c.e.X, c.p.Z - c.e.Z)
    for i = 0, 2 do
        add(c, "line", c.p.X, c.p.Z, { ang = base + (i - 1) * 0.85, len = 30, w = 2.4, warn = 0.9 + i * 0.5, dmg = 17, color = 0xff3d7f, style = "blade" })
    end
end
function RUN.thronefall(c) -- 보스 둘레 8방향 장판 + 충격 고리
    for i = 0, 7 do
        local a = i / 8 * math.pi * 2
        add(c, "zone", c.e.X + math.cos(a) * 8.5, c.e.Z + math.sin(a) * 8.5, { r = 3.6, H = 9, warn = 1.3, dmg = 15, color = 0x8a1a5a, rim = 0xffd166 })
    end
    add(c, "wave", c.e.X, c.e.Z, { delay = 1.35, speed = 14, maxR = 32, thick = 1.35, dmg = 14, color = 0xb46bff })
end
function RUN.eclipse(c) -- 어두워지고 그림자가 세 번 떨어진다
    for i = 0, 2 do
        add(c, "drop", c.p.X + rand(-1.6, 1.6), c.p.Z + rand(-1.6, 1.6), { r = 3, warn = 0.95 + i * 0.55, dmg = 16, color = 0x8a2cc0, rim = 0xb46bff, size = 1.35 })
    end
    add(c, "zone", c.p.X, c.p.Z, { r = 5.4, H = 13, warn = 2, dmg = 18, color = 0x6a1c8a, rim = 0xff2d55 })
end

-- ── 3부 · 어비스 소버린 (심해 · 수압 · 해일 · 전격) ──
function RUN.tide(c) -- 세 번 밀려오는 물벽
    for i, color in ipairs({ 0x38e8ff, 0x6dffd0, 0x9dffff }) do
        add(c, "wave", c.e.X, c.e.Z, { delay = (i - 1) * 0.8, speed = 13 + (i - 1) * 4.5, maxR = 46, thick = 1.35, dmg = 15, color = color, style = "water" })
    end
end
function RUN.pressure(c) -- 발밑부터 솟는 수압 기둥
    for i = 0, 5 do
        local a = i / 6 * math.pi * 2 + rand(-0.25, 0.25)
        local d = i == 0 and rand(0, 1.5) or rand(4, 13)
        add(c, "zone", c.p.X + math.cos(a) * d, c.p.Z + math.sin(a) * d, { r = 2.9, H = 12, warn = 1.25 + i * 0.05, dmg = 17, color = 0x38e8ff, rim = 0xffffff })
    end
end
function RUN.whirlpool(c) -- 끌어당긴 뒤 회전 빔
    local a = math.atan2(c.p.X - c.e.X, c.p.Z - c.e.Z)
    local x, z = c.e.X + math.sin(a) * 11, c.e.Z + math.cos(a) * 11
    add(c, "pull", x, z, { dur = 1.5, str = 4.6, r = 2.8, dmg = 16, color = 0x38e8ff })
    add(c, "sweep", x, z, { len = 18, w = 1.4, warn = 1.1, live = 2.8, spin = 0.9, dmg = 13, color = 0x6dffd0 })
end
function RUN.thunder(c) -- 연달아 치는 낙뢰 + 긴 방전선
    for i = 0, 4 do
        local a, d = rand(0, math.pi * 2), i == 0 and 0 or rand(3, 12)
        add(c, "zone", c.p.X + math.cos(a) * d, c.p.Z + math.sin(a) * d, { r = 1.9, H = 16, warn = 0.85 + i * 0.28, dmg = 16, color = 0x9dffff, rim = 0x38e8ff, style = "bolt" })
    end
    add(c, "line", c.p.X, c.p.Z, { ang = rand(0, math.pi), len = 28, w = 1.7, warn = 1.6, dmg = 14, color = 0x6dffd0 })
end
function RUN.bubble(c) -- 심해 생물 + 느린 거품
    for _, etype in ipairs({ "spitter", "detonator" }) do
        local a = rand(0, math.pi * 2)
        summon(c, etype, c.e.X + math.cos(a) * rand(7, 12), c.e.Z + math.sin(a) * rand(7, 12))
    end
    volley(c, 9, 9, 0.4, 0x6dffd0, { spread = 3, speed = 7.5, dmgMul = 0.45, homing = 1.3, r = 0.6, color = 0x9dffff })
end

-- ── 최종 보스 · 멸망의 오버로드 (용암 · 재앙) ──
-- 서 있을 수 있는 바닥의 높이(m). 기둥·제단처럼 높은 것 위면 nil
local function floorAt(sess, x, z)
    local hit = Workspace:Raycast(Vector3.new(x, 40, z) * S, Vector3.new(0, -42 * S, 0), api.rayParams(sess))
    local y = hit and hit.Position.Y / S or 0
    return y <= LOW_STEP and math.max(0, y) or nil
end
function RUN.shadow(c) -- 그림자가 진 자리에서 불기둥이 솟는다
    for i = 0, 2 do
        local near = i == 0 and 0 or 11
        add(c, "zone", c.p.X + rand(-near, near), c.p.Z + rand(-near, near),
            { r = 3.1, H = 14, warn = 1.5 + i * 0.12, dmg = 26, color = 0xff5a1e, rim = 0xff3d2d, disc = 0x0a0006, style = "shadow" })
    end
end
function RUN.tornado(c) -- 보스 두 배 높이의 회오리가 30초 동안 배회한다
    local a, life = c.arena, 30
    local H = math.max(24, c.height * 2)
    local rB = math.clamp(H * 0.072, 3, 9)
    local limX, limZ = a.halfX - 12, a.halfZ - 12
    local wander = math.max(30, math.min(48, a.halfX - 18, a.halfZ - 18))
    local roomX, roomZ = math.max(0, a.halfX - wander), math.max(0, a.halfZ - wander) -- 좁은 맵에서는 가운데 고정
    local mx = math.clamp((c.e.X + c.p.X) / 2 - a.cx, -roomX, roomX)
    local mz = math.clamp((c.e.Z + c.p.Z) / 2 - a.cz, -roomZ, roomZ)
    local function spot(cx, cz, near, far)
        local ang, d = rand(0, math.pi * 2), rand(near, far)
        return a.cx + math.clamp(cx + math.sin(ang) * d, -limX, limX), a.cz + math.clamp(cz + math.cos(ang) * d, -limZ, limZ)
    end
    local x, z
    for _ = 1, 12 do -- 플레이어 바로 옆에서는 생기지 않는다
        x, z = spot(c.e.X - a.cx, c.e.Z - a.cz, 16, 42)
        if (x - c.p.X) ^ 2 + (z - c.p.Z) ^ 2 > 18 ^ 2 then break end
    end
    local route, t = { { x = x, z = z } }, BP.TORNADO.RISE
    while t < life do
        local nx, nz = spot(mx, mz, 10, wander)
        local to = t + math.max(0.2, math.sqrt((nx - x) ^ 2 + (nz - z) ^ 2) / BP.TORNADO.SPEED)
        route[#route + 1] = { x = nx, z = nz, from = t, to = to }
        x, z, t = nx, nz, to + rand(0.15, 0.85)
    end
    add(c, "tornado", route[1].x, route[1].z, { route = route, H = H, rB = rB, rT = math.max(8.5, H * 0.3), life = life, dmg = 13 })
end
function RUN.summon(c) -- 맵 보스 7종 가운데 하나가 가세한다 (둘까지)
    local x, z
    for _ = 1, 12 do
        local a, d = rand(0, math.pi * 2), rand(20, 34)
        x, z = clampTo(c, c.e.X + math.sin(a) * d, c.e.Z + math.cos(a) * d)
        if (x - c.p.X) ^ 2 + (z - c.p.Z) ^ 2 > 81 and floorAt(c.sess, x, z) then break end
    end
    local name = api.summonBoss(c.sess, x, z)
    if not name then return false end
    c.name = "보스 소환 — " .. name
    c.rings[1] = Vector3.new(x * S, 0, z * S)
end
function RUN.lava(c) -- 용암이 차오른다. 플레이어 둘레에 솟은 탑 위로 피한다
    local a, towers = c.arena, {}
    for i = 0, 3 do
        local tw
        for _ = 1, 10 do
            local ang = i / 4 * math.pi * 2 + rand(-0.35, 0.35)
            local d = i == 0 and rand(3.4, 5) or rand(6.5, 12)
            local x, z = clampTo(c, c.p.X + math.cos(ang) * d, c.p.Z + math.sin(ang) * d)
            tw = { x = x, z = z }
            if floorAt(c.sess, x, z) and (x - c.e.X) ^ 2 + (z - c.e.Z) ^ 2 > 64 then break end
        end
        towers[#towers + 1] = tw
    end
    add(c, "lava", a.cx, a.cz, { hx = a.halfX + 1, hz = a.halfZ + 1, warn = 0.8, peak = 0.8, towers = towers, dmg = 13 })
end
function RUN.meteor(c) -- 보스가 바위 다섯을 던져 올린다
    for i = 0, 4 do
        add(c, "drop", c.p.X + rand(-15, 15), c.p.Z + rand(-15, 15),
            { r = 3, warn = 1.9 + i * 0.16, dmg = 20, color = 0xff5a1e, rim = 0xffb066, disc = 0x200502, style = "rock", from = c.e + Vector3.new(0, c.height * 0.9, 0) })
    end
end
function RUN.laser(c) -- 플레이어 쪽에서 시작해 한 바퀴 넘게 쓸고 간다
    add(c, "sweep", c.e.X, c.e.Z, { hold = true, ang = math.atan2(c.p.X - c.e.X, c.p.Z - c.e.Z), len = 96, w = 2.4, warn = 1.3, live = 3.8, spin = 1.75, dmg = 15, color = 0xff1f45, y = 0.45 })
end
function RUN.ring(c) -- 바닥을 훑는 고리 셋
    local reach = math.max(62, math.sqrt((c.p.X - c.e.X) ^ 2 + (c.p.Z - c.e.Z) ^ 2) + 12)
    for i = 0, 2 do
        add(c, "wave", c.e.X, c.e.Z, { delay = i * 0.85, speed = 16, maxR = reach, thick = 1.2, dmg = 16, color = i % 2 == 1 and 0xff8a3d or 0xff2d55, y = 0.45 })
    end
end

-- 발 위치(m). 바닥은 0
local function feetOf(player)
    local root, hum = api.root(player)
    if not root or not hum then return nil end
    local legs = hum.RigType == Enum.HumanoidRigType.R6 and 2 or hum.HipHeight
    local p = root.Position
    return Vector3.new(p.X / S, math.max(0, p.Y - root.Size.Y / 2 - legs) / S, p.Z / S)
end

function BossPhase2.run(sess, rec, force)
    local st = rec.p2s
    local feet = feetOf(sess.player)
    if not st or not feet then return end
    local id = force or nextPattern(st, rec.p2camp or 0)
    local ctx = { sess = sess, arena = sess.arena, e = rec.pos / S, p = feet, dmg = rec.dmg, list = {}, rings = {}, height = rec.headHeight * rec.scale }
    if RUN[id](ctx) == false then -- 지금은 쓸 수 없는 공격 (소환한 보스가 이미 둘)
        st.last = id
        st.patT = 0.2
        return
    end
    st.last = id
    st.patT = BP.GAP[id]
    local at = Workspace:GetServerTimeNow() + LEAD
    -- 보낸 표와 판정용 표를 나눈다 — 투사체는 양쪽이 각자 움직인다
    api.send(sess, { kind = "p2", id = id, name = ctx.name or BP.NAME[id], at = at, boss = rec.pos, hazards = ctx.list, rings = ctx.rings })
    for _, h in ipairs(ctx.list) do
        h.at = at
        st.hazards[#st.hazards + 1] = h
    end
end

-- 메디킷을 떨어뜨린다 (x, z 는 m)
function BossPhase2.dropKit(sess, rec, x, z)
    local st, n = rec.p2s, 0
    for _, h in ipairs(st.hazards) do if h.k == "kit" then n += 1 end end
    if n >= MAX_KITS then return end
    st.kitId += 1
    local ctx = { arena = sess.arena, list = {} }
    add(ctx, "kit", x, z, { id = st.kitId, life = 45 })
    local h, at = ctx.list[1], Workspace:GetServerTimeNow()
    api.send(sess, { kind = "p2", at = at, hazards = ctx.list })
    h.at = at
    st.hazards[#st.hazards + 1] = h
end

BossPhase2.feetOf = feetOf
-- 서버가 지금 보고 있는 플레이어 위치가 실제로 찍힌 시각
function BossPhase2.seenAt(sess)
    return Workspace:GetServerTimeNow() - SEEN_LATE - math.clamp(sess.player:GetNetworkPing(), 0, 0.3)
end
-- 등반 중 떨어지는 불덩이 (m)
function BossPhase2.fireball(sess, rec, x, y, z)
    local C = FC.CLIMB
    local h = { k = "drop", x = x, y = y, z = z, r = C.FIRE_R, warn = 0.9, dmg = C.FIRE_DMG, color = 0xff5a1e, rim = 0xffb066, style = "rock" }
    local at = Workspace:GetServerTimeNow() + LEAD
    api.send(sess, { kind = "p2", at = at, hazards = { h } })
    h.at = at
    rec.p2s.hazards[#rec.p2s.hazards + 1] = h
end

local function step(sess, rec, dt)
    local st = rec.p2s
    st.patT -= dt
    if st.patT <= 0 then BossPhase2.run(sess, rec) end

    local list = st.hazards
    if #list == 0 then return end
    local feet = feetOf(sess.player)
    if not feet then return end
    -- 서버가 보는 플레이어 위치는 조금 과거다 → 장판도 그때 모습으로 판정해 "피했는데 맞는" 일을 줄인다
    local now = BossPhase2.seenAt(sess)
    st.blocked = st.blocked or function(ax, ay, az, bx, by, bz)
        local from = Vector3.new(ax, ay, az) * S
        return Workspace:Raycast(from, Vector3.new(bx, by, bz) * S - from, api.rayParams(sess)) ~= nil
    end
    local up = feet.Y
    if rec.final then -- 최종 광장 가운데에는 0.45m 단이 있다: 그 위에 선 것은 뛴 것이 아니다
        local hit = Workspace:Raycast((feet + Vector3.new(0, 0.3, 0)) * S, Vector3.new(0, -4 * S, 0), api.rayParams(sess))
        local ground = hit and hit.Position.Y / S or 0
        if ground <= LOW_STEP then up -= math.max(0, ground) end
    end
    for i = #list, 1, -1 do
        local h = list[i]
        local t = now - h.at
        local over, hit = t >= BP.duration(h), false
        if h.k == "shot" then
            local r = BP.stepShot(h, math.min(t, BP.SHOT_LIFE), feet.X, feet.Y, feet.Z, st.blocked)
            hit = r == "hit"
            over = over or r ~= nil
        elseif t > 0 then
            hit = BP.hits(h, t, feet.X, feet.Y, feet.Z, up)
        end
        if h.k == "kit" and hit then
            hit = false
            if api.heal(sess) then
                over = true
                api.send(sess, { kind = "p2", take = h.id })
            end
        end
        if over then table.remove(list, i) end
        if hit then
            api.hurt(sess, h.dmg, rec)
            if st.hazards ~= list then return end -- 이 피해로 쓰러져 장판이 모두 지워졌다
        end
    end
end
BossPhase2.step = step

return BossPhase2
