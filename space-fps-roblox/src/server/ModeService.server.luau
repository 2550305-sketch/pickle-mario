--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ModeService (Script, ServerScriptService.Server)
--
--  Space FPS 의 모든 플레이 모드를 서버에서 돌린다. 아레나는 MapBuilder 가 만든
--  Workspace.SFWorld/Arenas/<id> (전투 맵 7개 + 스토리 행성 25개) 를 쓴다.
--
--  모드 (Modes.PLAY_MODES)
--    · range          사격장        — 60초 · 과녁(난이도별 크기/속도/이동 비율) · 명중 55/불 120 × 콤보(최대 ×3)
--    · battle         배틀          — 웨이브제 몬스터(7종) · 5웨이브마다 보스 · 웨이브 클리어 +25XP·◆10+5n
--    · bot_duel       AI 대전       — 1대1 / 2대2(또는 3·4인 난투) · 봇 AI(이동·추적·사격·리스폰) · 먼저 10킬 또는 3분
--    · survival_solo  솔로 서바이벌 — 무한 웨이브 · 20초마다 위험도 +1 · 목숨 3 · 관전 15초 뒤 부활 · 5웨이브마다 보스
--    · survival_multi 다인 서바이벌 — 위와 같음 + AI 동료 2명
--    · story          스토리        — 4부작 25행성 125스테이지 · 보스전(페이즈/패턴, 10-5 최종 보스 포함) · 첫 클리어 보상
--    · public_lot / private_lot 빈 공터 — 보상 0 (Lv.15+ 공용 · 어드민 면제)
--
--  원본 수치 (fps/index.html v7.52)
--    · 몬스터 7종 + boss — Modes.ENEMIES (index.html:27807) · 보스 hp 620 × (1+0.2(w-1)) × diff.hp
--    · 웨이브 구성        — Modes.waveSpawns (beginWave index.html:29052) · 서바이벌 Modes.survivalTypeFor (32825)
--    · 처치 보상: XP_KILL 15 · 코인 coinGain(round((type.money + wave*2) × diff.money)) · 인게임 ◆ gold += round(type.gold + wave)
--    · 웨이브 클리어: XP_WAVE 25 · ◆ 10+5n · 미션 wavesCleared 1 · (피해 없이) noDeathWaves 1
--    · 매치 종료: XP_MATCH 30 · 승리 XP_WIN 80 · 미션 matches·battleRuns·survivalRuns·duelRuns·rangeRuns·hardRuns·map_* 등
--    · 스토리 보상: StoryData.rewards (클리어 25 + 보스 40 + 첫 클리어 50 코인 / 파편 1+3+3 · XP storyStageXp)
--      최종 보스(10-5): 페이즈 1 HP 5880 → 페이즈 2 HP 25200 · 격파 coinGain(1200)=600 · XP 30 · 4부 올클리어 시 singularity 해금
--    · 스토리 사망: 코인 -100 (STORY_DEATH_COIN)
--
--  의도한 근사치 (README 참고)
--    · 이동·사격은 2D 평면 + 고정 높이(아레나 바닥 y=0 studs) — 원본 3D 지형·경사로·발판은 아레나 장식으로만 존재
--    · 봇·몬스터 원거리 공격은 즉시 판정(히트스캔, 명중 확률 55%) — 원본의 비행 투사체 궤적은 단순화
--    · 보스 패턴은 slam·summon·breath·blink·pull·dive·sandstorm·shadow 를 텔레그래프 없이 범위/피해로 재현
--    · 최종 보스 2페이즈의 발판 등반·QTE 처형 연출은 생략(페이즈 2 체력 25200 · 거대화만 반영)
-- ============================================================================

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Modes = require(Shared:WaitForChild("Modes"))
local StoryData = require(Shared:WaitForChild("StoryData"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

local S = GameConfig.STUD_PER_METER
local ATTRS = GameConfig.ATTRS
local TAGS = GameConfig.TAGS
local P = GameConfig.PROGRESSION

local remoteFolder = Remotes.serverFolder()
local evEnterMode = remoteFolder:WaitForChild(Remotes.EnterMode)
local evLeaveMode = remoteFolder:WaitForChild(Remotes.LeaveMode)
local evModeState = remoteFolder:WaitForChild(Remotes.ModeState)
local evModeEvent = remoteFolder:WaitForChild(Remotes.ModeEvent)
local evToast = remoteFolder:WaitForChild(Remotes.Toast)
local evHitConfirm = remoteFolder:WaitForChild(Remotes.HitConfirm)
local evDamageTaken = remoteFolder:WaitForChild(Remotes.DamageTaken)

local Data = Kernel.waitFor("Data")
local Economy = Kernel.waitFor("Economy")
local Combat = Kernel.waitFor("Combat")
local World = Kernel.waitFor("World")

local ModeService = {}

local function C3(hex)
    hex = hex or 0xFFFFFF
    return Color3.fromRGB(bit32.band(bit32.rshift(hex, 16), 0xFF), bit32.band(bit32.rshift(hex, 8), 0xFF), bit32.band(hex, 0xFF))
end

local function toast(player, text, kind)
    evToast:FireClient(player, { text = text, kind = kind or "info" })
end

-- ── 세션 · 엔티티 저장소 ───────────────────────────────────────────────────────
local sessions = {}          -- [Player] = session
local entities = {}          -- [rec] = true 를 순회하기 위한 배열: allEntities
local allEntities = {}
local entityByPart = {}      -- [BasePart] = rec
local nextEntityId = 0

local entitiesFolder = Workspace:WaitForChild(GameConfig.FOLDER_NAME, 30)
if entitiesFolder then
    local f = entitiesFolder:FindFirstChild("ModeEntities")
    if not f then
        f = Instance.new("Folder")
        f.Name = "ModeEntities"
        f.Parent = entitiesFolder
    end
    entitiesFolder = f
end

-- ── 유틸 ──────────────────────────────────────────────────────────────────────
local function flatDist(a, b)
    local dx = a.X - b.X
    local dz = a.Z - b.Z
    return math.sqrt(dx * dx + dz * dz)
end

local function playerRoot(player)
    local ch = player.Character
    return ch and ch:FindFirstChild("HumanoidRootPart"), ch and ch:FindFirstChildOfClass("Humanoid"), ch and ch:FindFirstChild("Head")
end

local function playerPos(player)
    local root = playerRoot(player)
    if root then return root.Position end
    return nil
end

local function sessionAlive(sess)
    return sess ~= nil and sessions[sess.player] == sess and sess.state == "active" and sess.player.Parent ~= nil
end

local onPlayerDied -- forward (아래에서 정의)
local bigMsg       -- forward (아래에서 정의)

-- ── 엔티티 생성 ───────────────────────────────────────────────────────────────
local function tagOf(kind)
    if kind == "bot" then return TAGS.Bot end
    if kind == "ally" then return TAGS.Ally end
    return TAGS.Monster
end

local function createEntity(sess, kind, etype, posM, opts)
    opts = opts or {}
    nextEntityId += 1
    local rec = {
        id = nextEntityId, kind = kind, etype = etype, owner = sess,
        alive = true, parts = {}, pos = Vector3.new(posM.x * S, 0, posM.z * S),
        scale = opts.scale or 1, hp = opts.hp or 1, maxHp = opts.maxHp or opts.hp or 1,
        dmg = opts.dmg or 5, speed = opts.speed or 3, radius = opts.radius or 0.5,
        headHeight = opts.headHeight or 1.5, headR = opts.headR or 0.26, hitY = opts.hitY or 1.1,
        rangeM = opts.range or 2.2, atkCd = opts.atkCd or 1.2, attackT = opts.attackT or 0.5,
        ranged = opts.ranged == true, flying = opts.flying == true, hover = opts.hover or 1.9,
        explode = opts.explode, boss = opts.boss == true, final = opts.final == true,
        pattern = opts.pattern or "slam", theme = opts.theme, name = opts.name or etype,
        color = opts.color or 0xFF5555, glow = opts.glow, yaw = 0,
        strafeDir = (math.random() < 0.5) and 1 or -1, strafeT = math.random() * 2,
        specialCd = 5.5, p2 = opts.p2 == true, phase = 1, respawnT = 0,
        homeX = posM.x, homeZ = posM.z, homeY = opts.homeY or 1.5, amp = opts.amp or 0, phaseT = math.random() * 6.28,
        speedMul = opts.speedMul or 1, bullR = 0.2, aliveT = 0,
    }
    rec.body = Instance.new("Part")
    rec.body.Name = "Body"
    rec.body.Anchored = true
    rec.body.CanCollide = false
    rec.body.CanTouch = false
    rec.body.CanQuery = true
    rec.body.Material = Enum.Material.SmoothPlastic
    rec.body.Color = C3(rec.color)
    rec.body.Size = Vector3.new(rec.radius * 1.9 * rec.scale * S, math.max(1.2, rec.hitY * 1.5) * rec.scale * S, rec.radius * 1.3 * rec.scale * S)
    rec.body.Parent = entitiesFolder
    rec.head = Instance.new("Part")
    rec.head.Name = "Head"
    rec.head.Anchored = true
    rec.head.CanCollide = false
    rec.head.CanTouch = false
    rec.head.CanQuery = true
    rec.head.Shape = Enum.PartType.Ball
    rec.head.Material = Enum.Material.Neon
    rec.head.Color = C3(rec.glow or rec.color)
    rec.head.Size = Vector3.new(rec.headR * 2 * rec.scale * S, rec.headR * 2 * rec.scale * S, rec.headR * 2 * rec.scale * S)
    rec.head.Parent = entitiesFolder
    rec.debug = nil
    for _, part in ipairs({ rec.body, rec.head }) do
        CollectionService:AddTag(part, tagOf(kind))
        entityByPart[part] = rec
        rec.parts[#rec.parts + 1] = part
    end
    allEntities[#allEntities + 1] = rec
    entities[rec] = true

    ModeService.placeEntity(rec)
    return rec
end

function ModeService.placeEntity(rec)
    rec.body.CFrame = CFrame.new(rec.pos + Vector3.new(0, 0.9 * rec.scale * S, 0)) * CFrame.Angles(0, rec.yaw, 0)
    rec.head.CFrame = CFrame.new(rec.pos + Vector3.new(0, rec.headHeight * rec.scale * S, 0))
end

local function destroyEntity(rec)
    if rec.destroyed then return end
    rec.destroyed = true
    rec.alive = false
    for _, part in ipairs(rec.parts) do
        entityByPart[part] = nil
        if part.Parent then part:Destroy() end
    end
    entities[rec] = nil
    local i = table.find(allEntities, rec)
    if i then table.remove(allEntities, i) end
end

local function clearSessionEntities(sess)
    for i = #allEntities, 1, -1 do
        local rec = allEntities[i]
        if rec.owner == sess then
            destroyEntity(rec)
        end
    end
end

-- ── 스폰 ──────────────────────────────────────────────────────────────────────
local function arenaSpawnPoint(sess, minDistFromPlayer, ringM)
    local arena = sess.arena
    local c = Vector3.new(arena.cx * S, 0, arena.cz * S)
    local ppos = playerPos(sess.player)
    local radius = math.min(ringM or 20, math.min(arena.halfX, arena.halfZ) - 4)
    local best = nil
    for _ = 1, 12 do
        local a = math.random() * math.pi * 2
        local d = radius * (0.45 + math.random() * 0.55)
        local x = arena.cx + math.cos(a) * d
        local z = arena.cz + math.sin(a) * d
        local pos = Vector3.new(x * S, 0, z * S)
        if not ppos or flatDist(pos, ppos) >= (minDistFromPlayer or 12) * S then
            best = { x = x, z = z }
            break
        end
        best = best or { x = x, z = z }
    end
    return best
end

local function spawnMonster(sess, etype)
    local t = Modes.enemy(etype)
    local diff = Modes.diff(sess.diff)
    local wave = math.max(1, sess.wave or 1)
    local sp = arenaSpawnPoint(sess, 12, sess.arena.spawnRing)
    local hpScale = (1 + math.max(0, wave - 1) * 0.16) * diff.hp
    local rec = createEntity(sess, "monster", etype, sp, {
        hp = t.hp * hpScale, dmg = t.dmg * diff.dmg, speed = t.speed * diff.speed * (1 + math.max(0, wave - 1) * 0.012),
        radius = t.radius, hitY = t.hitY, headHeight = t.headHeight, headR = t.headR,
        range = t.range or 2.2, atkCd = t.atkCd or 1.2, attackT = 0.5 + math.random() * 0.8,
        ranged = t.ranged == true, flying = t.flying == true, hover = t.hover or 1.9, explode = t.explode,
        color = t.color, glow = t.glow, name = etype,
    })
    -- 가시성: 몸 크기 보정
    rec.body.Size = Vector3.new(rec.radius * 1.9 * S, math.max(1.2, rec.hitY * 1.5) * S, rec.radius * 1.3 * S)
    ModeService.placeEntity(rec)
    return rec
end

local function spawnBoss(sess)
    local diff = Modes.diff(sess.diff)
    local wave = math.max(1, sess.wave or 1)
    local sp = arenaSpawnPoint(sess, 16, sess.arena.spawnRing)
    local theme
    if sess.base == "story" then
        local planet = StoryData.planet(sess.pIdx)
        theme = planet and planet.boss or Modes.bossForMap("neon")
    else
        theme = Modes.bossForMap(sess.mapId)
    end
    local bt = Modes.ENEMIES.boss
    local scaleHp = (1 + math.max(0, wave - 1) * 0.2) * diff.hp
    local hp = bt.hp * scaleHp
    local dmg = bt.dmg * diff.dmg
    local final = sess.base == "story" and sess.stage == StoryData.STAGE_COUNT and StoryData.isFinalPlanet(sess.pIdx)
    local p2 = false
    local cdK = 1
    if sess.base == "story" and not final then
        local nerf = StoryData.bossNerf(sess.pIdx)
        hp = math.max(1, math.floor(hp * nerf.hp + 0.5))
        dmg = math.max(1, dmg * nerf.dmg)
        cdK = 1 / math.max(0.2, nerf.cd)
    end
    if sess.base == "story" and final then
        hp = StoryData.FINAL_P1_HP
    elseif sess.base == "story" then
        local p = StoryData.planet(sess.pIdx)
        p2 = p ~= nil and p.loc == (#StoryData.planetsOfCamp(p.camp) - 1) and p.camp <= 2
    end
    local rec = createEntity(sess, "boss", "boss", sp, {
        hp = hp, dmg = dmg, speed = bt.speed * diff.speed, radius = 1.62, hitY = 3.0, headHeight = 4.9, headR = 0.6,
        range = 42, atkCd = 2.4, attackT = 2.2, ranged = true, boss = true, final = final, p2 = p2,
        pattern = theme.pattern or "slam", theme = theme, scale = 2.0,
        color = theme.accent or bt.color, glow = theme.glow or theme.accent, name = theme.ko or theme.name or "BOSS",
        speedMul = cdK,
    })
    rec.cdK = cdK
    rec.specialCd = 5.5
    sess.boss = rec
    evModeEvent:FireClient(sess.player, { kind = "banner", text = "보스 — " .. tostring(rec.name) })
    evModeEvent:FireClient(sess.player, { kind = "big", text = tostring(rec.name) .. " 등장!" })
    return rec
end

-- ── 플레이어 피해 ─────────────────────────────────────────────────────────────
local function damagePlayerFromMonster(sess, amount, fromName)
    if not sessionAlive(sess) then return end
    local player = sess.player
    if sess.respawnDelay and sess.respawnDelay > 0 then return end -- 다운(관전 부활 대기) 중 무적
    local root, humanoid = playerRoot(player)
    if not humanoid or humanoid.Health <= 0 then return end
    if Combat.isInvulnerable and Combat.isInvulnerable(player) then return end
    local amt = math.max(1, math.floor((amount or 0) + 0.5))
    local newHp = humanoid.Health - amt
    -- 서바이벌: 목숨이 남으면 즉사 대신 다운 → 15초 관전 뒤 부활 (SURV_SPECTATE, index.html:32842)
    if sess.base == "survival" and newHp <= 0 then
        if sess.lives > 1 then
            sess.lives -= 1
            sess.waveHit = true
            humanoid.Health = 1
            sess.respawnDelay = Modes.SURVIVAL.SPECTATE
            evDamageTaken:FireClient(player, { amount = amt, fromName = fromName, hp = 1 })
            bigMsg(sess, "다운! " .. tostring(Modes.SURVIVAL.SPECTATE) .. "초 뒤 부활 · 남은 목숨 " .. tostring(sess.lives))
            task.delay(Modes.SURVIVAL.SPECTATE, function()
                if sessionAlive(sess) and sess.respawnDelay and sess.respawnDelay > 0 then
                    sess.respawnDelay = 0
                    local _, hum = playerRoot(player)
                    if hum and hum.Health > 0 then hum.Health = hum.MaxHealth end
                    local arena = sess.arena
                    local sp = arena.spawn or { x = arena.cx, z = arena.cz + arena.halfZ - 5, yaw = 0 }
                    local ch = player.Character
                    if ch then
                        ch:PivotTo(CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0))
                    end
                    if Combat.setInvulnerable then Combat.setInvulnerable(player, 2.2) end
                    bigMsg(sess, "부활!")
                end
            end)
            return
        else
            newHp = 0
        end
    end
    newHp = math.max(0, newHp)
    humanoid.Health = newHp
    sess.waveHit = true
    evDamageTaken:FireClient(player, { amount = amt, fromName = fromName, hp = newHp })
end

-- ── 보상 ──────────────────────────────────────────────────────────────────────
local function grantKillRewards(sess, rec, opts)
    opts = opts or {}
    local player = sess.player
    if not sessionAlive(sess) then return end
    local diff = Modes.diff(sess.diff)
    local wave = math.max(1, sess.wave or 1)
    local isBoss = rec.boss == true
    local t = isBoss and Modes.ENEMIES.boss or Modes.enemy(rec.etype)
    sess.kills += 1
    local canReward = sess.base ~= "practice" and sess.base ~= "range"
    local money = 0
    if canReward then
        money = GameConfig.coinGain(math.floor((t.money + wave * 2) * diff.money + 0.5))
        if isBoss and opts.finalBonus then
            money = GameConfig.coinGain(1200) -- 최종 보스 격파 보너스 (index.html:32805)
        end
        local gold = math.floor((t.gold + wave) + 0.5)
        if isBoss and opts.finalBonus then gold += 0 end
        sess.gold += gold
        sess.runMoney += money
        if money > 0 then Economy.addCoins(player, money) end
        local xp = isBoss and opts.finalBonus and P.XP_MATCH or P.XP_KILL
        Economy.addXp(player, xp)
        sess.runXp += xp
        Economy.bumpQuest(player, "kills", 1)
        if isBoss then Economy.bumpQuest(player, "bossKills", 1) end
        if money > 0 then Economy.bumpQuest(player, "coinsEarned", money) end
        if rec.lastHitDist and rec.lastHitDist >= 25 then Economy.bumpQuest(player, "longKills", 1) end
        if rec.lastHitDist and rec.lastHitDist > 0 and rec.lastHitDist <= 6 then Economy.bumpQuest(player, "closeKills", 1) end
        local wid = rec.lastHitWeapon
        if wid == "shotgun" then Economy.bumpQuest(player, "shotgunKills", 1) end
        if wid == "sniper" then Economy.bumpQuest(player, "sniperKills", 1) end
        local now = os.clock()
        if sess.lastKillAt and (now - sess.lastKillAt) <= 2.5 then
            Economy.bumpQuest(player, "multiKills", 1)
        end
        sess.lastKillAt = now
        sess.waveKills = (sess.waveKills or 0) + 1
        if sess.waveKills >= 15 and not sess.waveKills15 then
            sess.waveKills15 = true
            Economy.bumpQuest(player, "waveKills15", 1)
        end
        local st = Data.get(player).stats
        if st then
            st.kills = (st.kills or 0) + 1
            if isBoss then st.bossKills = (st.bossKills or 0) + 1 end
        end
        sess.score += (isBoss and 1200 or 100) + wave * 10
    end
    evHitConfirm:FireClient(player, { kind = isBoss and "boss" or "monster", head = false, amount = 0, killed = true, name = rec.name })
    Data.touch(player)
end

-- ── 상태 전송 ─────────────────────────────────────────────────────────────────
local function pushState(sess)
    local player = sess.player
    if not player.Parent then return end
    local payload = {
        active = sess.state ~= "none",
        mode = sess.modeId, base = sess.base, mapId = sess.mapId, diff = sess.diff, duelOpt = sess.duelOpt,
        state = sess.state, wave = sess.wave, waves = sess.waves, waveState = sess.waveState,
        timeLeft = sess.timeLeft, kills = sess.kills, target = sess.target, lives = sess.lives,
        survT = sess.survT, risk = sess.risk, score = sess.score, hits = sess.hits, gold = sess.gold,
        pIdx = sess.pIdx, stage = sess.stage, waveKills = sess.waveKills,
        boss = sess.boss and sess.boss.alive and {
            name = sess.boss.name, hp = math.max(0, math.floor(sess.boss.hp + 0.5)), maxHp = math.floor(sess.boss.maxHp + 0.5),
            phase = sess.boss.phase or 1,
        } or nil,
        arena = sess.arena and sess.arena.zone or nil,
    }
    evModeState:FireClient(player, payload)
end

bigMsg = function(sess, text, dur)
    evModeEvent:FireClient(sess.player, { kind = "banner", text = text, duration = dur })
end

-- ── 스토리 웨이브 · 보스 패턴 ────────────────────────────────────────────────
local function spawnStoryWave(sess, waveIndex)
    local st = StoryData.stage(sess.pIdx, sess.stage)
    if not st then return end
    local wave = st.waves[waveIndex]
    if not wave then return end
    local types = StoryData.waveTypes(wave)
    local diff = Modes.diff(sess.diff)
    for i, t in ipairs(types) do
        sess.pendingSpawns[#sess.pendingSpawns + 1] = { t = 0.2 + (i - 1) * 0.45 / diff.spawn, type = t }
    end
    sess.wave = waveIndex
    sess.waves = #st.waves
    bigMsg(sess, st.key:upper() .. (waveIndex > 1 and (" · 웨이브 " .. tostring(waveIndex)) or ""))
end

local function bossSpecial(sess, rec)
    local player = sess.player
    local ppos = playerPos(player)
    if not ppos then return end
    local bpos = rec.pos
    local d = flatDist(ppos, bpos) / S
    local pat = rec.pattern
    if pat == "slam" or pat == "shadow" then
        if d <= 7 then damagePlayerFromMonster(sess, rec.dmg * 0.9, rec.name) end
        rec.specialCd = 7
    elseif pat == "summon" then
        local planet = sess.base == "story" and StoryData.planet(sess.pIdx)
        local mix = planet and planet.mix or { "scout", "stalker" }
        for i = 1, 2 do
            local t = mix[(i % #mix) + 1]
            local a = math.random() * math.pi * 2
            local sp = { x = bpos.X / S + math.cos(a) * 5, z = bpos.Z / S + math.sin(a) * 5 }
            spawnMonster(sess, t)
            -- spawnMonster 위치를 보스 주변으로 옮긴다
            local last = allEntities[#allEntities]
            if last then
                last.pos = Vector3.new(sp.x * S, 0, sp.z * S)
                ModeService.placeEntity(last)
            end
        end
        rec.specialCd = 9
    elseif pat == "breath" then
        if d <= 12 then damagePlayerFromMonster(sess, rec.dmg * 0.85, rec.name) end
        rec.specialCd = 8
    elseif pat == "blink" then
        local a = math.random() * math.pi * 2
        rec.pos = Vector3.new(ppos.X + math.cos(a) * 9 * S, 0, ppos.Z + math.sin(a) * 9 * S)
        ModeService.placeEntity(rec)
        damagePlayerFromMonster(sess, rec.dmg * 0.5, rec.name)
        rec.specialCd = 7
    elseif pat == "pull" then
        if d <= 18 then
            local root = playerRoot(player)
            if root then
                local dir = (bpos - ppos)
                dir = Vector3.new(dir.X, 0, dir.Z)
                if dir.Magnitude > 0.1 then
                    dir = dir.Unit
                    local target = ppos + dir * 4 * S
                    root.CFrame = CFrame.new(target.X, root.Position.Y, target.Z) + root.CFrame.Rotation
                end
            end
            damagePlayerFromMonster(sess, rec.dmg * 0.35, rec.name)
        end
        rec.specialCd = 8
    elseif pat == "dive" then
        if d <= 20 then
            local dir = Vector3.new(ppos.X - bpos.X, 0, ppos.Z - bpos.Z)
            if dir.Magnitude > 0.1 then
                dir = dir.Unit
                rec.pos = bpos + dir * math.min(d * S * 0.9, 14 * S)
                ModeService.placeEntity(rec)
            end
        end
        if d <= 6 then damagePlayerFromMonster(sess, rec.dmg * 1.1, rec.name) end
        rec.specialCd = 7.5
    elseif pat == "sandstorm" then
        if d <= 9 then damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name) end
        rec.specialCd = 8
    else
        if d <= 5 then damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name) end
        rec.specialCd = 7
    end
end

-- ── 엔티티 피해 (CombatService 가 호출) ───────────────────────────────────────
function ModeService.damageEntity(sender, rec, rawDmg, isHead, def, hitPos)
    if not rec or not rec.alive then return false end
    local sess = rec.owner
    if not sess or sess.player ~= sender then return false end

    -- 사격장 과녁: 점수 계산 (hitTarget index.html:29011)
    if rec.kind == "target" then
        local bull = hitPos ~= nil and (hitPos - rec.pos).Magnitude <= (rec.bullR or 0.2) * S
        sess.combo = math.min(10, (sess.combo or 0) + 1)
        sess.comboT = 2.6
        local mult = math.min(3, 1 + (sess.combo - 1) * 0.15)
        local pts = math.floor((bull and 120 or 55) * mult + 0.5)
        sess.score += pts
        sess.hits += 1
        rec.alive = false
        rec.respawnT = bull and 0.85 or 1.15
        rec.body.Transparency = 1
        rec.head.Transparency = 1
        rec.body.CanQuery = false
        rec.head.CanQuery = false
        evHitConfirm:FireClient(sender, { kind = "target", head = bull, amount = pts, killed = true })
        return true
    end

    local dmg = rawDmg or 0
    if isHead then
        dmg *= (rec.kind == "bot" or rec.kind == "ally") and GameConfig.COMBAT.HEADSHOT_MULT_PLAYER or GameConfig.COMBAT.HEADSHOT_MULT_ENEMY
    end
    local amount = math.max(1, math.floor(dmg + 0.5))
    rec.hp -= amount
    rec.lastHitWeapon = def and def.id or nil
    local ppos = playerPos(sender)
    if ppos then rec.lastHitDist = flatDist(ppos, rec.pos) / S end

    local killed = rec.hp <= 0

    -- 최종 보스 10-5: 페이즈 1 → 2 (HP 25200 · 거대화)
    if killed and rec.final and rec.phase == 1 then
        rec.phase = 2
        rec.maxHp = StoryData.FINAL_HP
        rec.hp = rec.maxHp
        rec.scale = rec.scale * 1.5
        rec.body.Size = rec.body.Size * 1.5
        rec.head.Size = rec.head.Size * 1.5
        ModeService.placeEntity(rec)
        killed = false
        evModeEvent:FireClient(sender, { kind = "banner", text = "페이즈 2 — 오버로드 프라임 각성" })
        bigMsg(sess, "최종 보스 · 페이즈 2!")
        evHitConfirm:FireClient(sender, { kind = "boss", head = isHead, amount = amount, killed = false })
        return false
    end

    -- 스토리 1·2·3부 마지막 행성(5-5) 보스: HP 50% 이하에서 페이즈 2 (체력 절반 회복 + 강화)
    if rec.p2 and rec.phase == 1 and rec.hp <= rec.maxHp * 0.5 then
        rec.phase = 2
        rec.hp = rec.maxHp
        rec.dmg *= 1.15
        rec.speed = rec.speed * 1.1
        evModeEvent:FireClient(sender, { kind = "banner", text = "페이즈 2 — " .. tostring(rec.name) })
    end

    evHitConfirm:FireClient(sender, {
        kind = rec.boss and "boss" or (rec.kind == "bot" and "bot" or "monster"),
        head = isHead, amount = amount, killed = killed, name = rec.name,
    })

    if killed then
        if rec.kind == "bot" or rec.kind == "ally" then
            -- AI 대전: 봇 쓰러짐 → 리스폰 대기 (3초)
            rec.alive = false
            rec.respawnT = 3.0
            rec.body.Transparency = 1
            rec.head.Transparency = 1
            rec.body.CanQuery = false
            rec.head.CanQuery = false
            if sess.base == "bot_duel" then
                sess.duelKills = (sess.duelKills or 0) + 1
                sess.kills += 1
                local diff = Modes.diff(sess.diff)
                local money = GameConfig.coinGain(math.floor(10 * diff.money + 0.5))
                if money > 0 then Economy.addCoins(sender, money) end
                sess.runMoney += money
                sess.gold += 10
                Economy.addXp(sender, P.XP_KILL)
                Economy.bumpQuest(sender, "kills", 1)
                Economy.bumpQuest(sender, "coinsEarned", money)
                if sess.duelKills >= sess.target then
                    ModeService.endRun(sess, "win")
                end
            end
            return true
        end

        -- 몬스터·보스
        rec.alive = false
        local finalBonus = rec.final == true
        grantKillRewards(sess, rec, { finalBonus = finalBonus })
        destroyEntity(rec)

        if rec.boss then
            if sess.boss == rec then sess.boss = nil end
            if sess.base == "story" then
                ModeService.clearStoryStage(sess)
            elseif sess.base == "survival" then
                -- 보스 격파: 계속 진행
            end
        end
        if sess.base == "battle" or sess.base == "story" then
            -- 이 웨이브의 남은 적이 있는지 확인은 update 루프가 한다
        end
        return true
    end
    return false
end

-- 폭발(splash)용 엔티티 위치 목록
function ModeService.entityPositions(sender)
    local out = {}
    for _, rec in ipairs(allEntities) do
        if rec.alive and rec.owner and rec.owner.player == sender and rec.kind ~= "ally" and rec.kind ~= "target" then
            out[#out + 1] = { rec = rec, pos = rec.pos, radius = rec.radius * S }
        end
    end
    return out
end

-- CombatService 레이캐스트 분류: 부품 → ("target" | "monster"), rec
function ModeService.classify(part)
    local rec = entityByPart[part]
    if rec and rec.alive then
        if rec.kind == "ally" then return nil, nil end
        -- 사격장 과녁·봇·몬스터 모두 "monster" 로 보내고 damageEntity 안에서 kind 로 나눈다
        return "monster", rec
    end
    return nil, nil
end

-- ── 스토리 클리어 ─────────────────────────────────────────────────────────────
function ModeService.clearStoryStage(sess)
    if not sessionAlive(sess) then return end
    local player = sess.player
    local profile = Data.get(player)
    local pIdx, stage = sess.pIdx, sess.stage
    local p = StoryData.planet(pIdx)
    if not p then return end
    local key = p.id .. "-" .. stage
    local already = StoryData.cleared(profile, key)
    local rw = StoryData.rewards(profile, pIdx, stage)
    profile.story.cleared[key] = true
    profile.story.last = key
    local campBefore = StoryData.campAllClear(profile, p.camp)
    local added = {}
    if not campBefore and StoryData.campAllClear(profile, p.camp) then
        added = StoryData.grantCampaignReward(profile, p.camp)
    end
    profile.stats.storyCleared = StoryData.clearedCount(profile)
    -- 보상 (스토리 클리어 보상은 coinGain 을 거치지 않는 표 값 그대로 — 원본 markStoryClear)
    if rw then
        profile.coins += rw.coins
        profile.frags += rw.frags
        Economy.addXp(player, rw.xp)
        sess.runMoney += rw.coins
    end
    Data.touch(player)
    Kernel.emit("profileChanged", player)
    ModeService.endRun(sess, "clear", {
        storyKey = key, coins = rw and rw.coins or 0, frags = rw and rw.frags or 0, xp = rw and rw.xp or 0,
        first = rw and rw.first or false, granted = added, campCleared = (not campBefore) and StoryData.campAllClear(profile, p.camp),
        camp = p.camp, final = rw and rw.final or false,
    })
end

-- ── 모드 시작·종료 ────────────────────────────────────────────────────────────
local function teleportToArena(sess)
    local player = sess.player
    local ch = player.Character
    local arena = sess.arena
    if not ch or not arena then return end
    local sp = arena.spawn or { x = arena.cx, z = arena.cz + arena.halfZ - 5, yaw = 0 }
    local cf = CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0)
    ch:PivotTo(cf)
    local root = ch:FindFirstChild("HumanoidRootPart")
    if root then
        root.AssemblyLinearVelocity = Vector3.zero
        root.AssemblyAngularVelocity = Vector3.zero
    end
    player:SetAttribute(ATTRS.Zone, arena.zone)
    player:SetAttribute(ATTRS.ArenaId, arena.id)
end

function ModeService.leave(player, silent)
    local sess = sessions[player]
    if sess then
        clearSessionEntities(sess)
        sessions[player] = nil
    end
    player:SetAttribute(ATTRS.InMode, false)
    player:SetAttribute(ATTRS.ModeId, "")
    player:SetAttribute(ATTRS.ArenaId, "")
    local ch = player.Character
    if ch then
        local lobby = GameConfig.ZONES.Lobby.spawn
        ch:PivotTo(CFrame.new(lobby.x * S, GameConfig.SPAWN_ROOT_Y, lobby.z * S) * CFrame.Angles(0, math.rad(lobby.yaw or 0), 0))
    end
    player:SetAttribute(ATTRS.Zone, "Lobby")
    if Combat.resetRun then Combat.resetRun(player) end
    if not silent then
        evModeState:FireClient(player, { active = false })
        evModeEvent:FireClient(player, { kind = "closed" })
    end
end

local function startSession(player, playDef, opts)
    local arenaId
    if playDef.base == "story" then
        local planet = StoryData.planet(opts.pIdx)
        if not planet then return false, "bad_story" end
        arenaId = "story_" .. planet.id
    elseif playDef.lot then
        arenaId = nil -- 공터는 기존 구역 사용
    else
        arenaId = "arena_" .. (opts.mapId or "neon")
    end
    local arena = arenaId and World.arena(arenaId) or nil
    if arenaId and not arena then
        return false, "no_arena"
    end
    -- 기존 세션 정리
    if sessions[player] then
        clearSessionEntities(sessions[player])
        sessions[player] = nil
    end

    local sess = {
        player = player, modeId = playDef.id, base = playDef.base, mapId = opts.mapId or "neon", diff = opts.diff or "normal",
        duelOpt = opts.duelOpt or "1v1", pIdx = opts.pIdx, stage = opts.stage or 1,
        arena = arena, state = "active", wave = 0, waves = 0, waveState = "idle", pendingSpawns = {}, waveTimer = 0,
        kills = 0, waveKills = 0, waveHit = false, runMoney = 0, runXp = 0, gold = 0, score = 0, hits = 0,
        timeLeft = 0, survT = 0, risk = 1, lives = 0, livesSpent = 0, spawnCd = 0.6,
        target = 0, duelKills = 0, combo = 0, comboT = 0, boss = nil, respawnT = 0,
        lastKillAt = 0, waveKills15 = false, startedAt = os.clock(),
    }
    sessions[player] = sess
    player:SetAttribute(ATTRS.InMode, true)
    player:SetAttribute(ATTRS.ModeId, playDef.id)
    if Combat.resetRun then Combat.resetRun(player) end
    -- 지금 캐릭터의 Humanoid.Died 에도 연결 (세션 시작 전에 스폰된 캐릭터)
    do
        local ch = player.Character
        local hum = ch and ch:FindFirstChildOfClass("Humanoid")
        if hum then
            hum.Died:Connect(function()
                if sessions[player] == sess then onPlayerDied(sess) end
            end)
        end
    end

    if playDef.lot then
        -- 공터: 보상 0. 기존 구역 스폰으로 보낸다
        local zoneId = playDef.lot == "public" and "PublicLot" or "PrivateLot"
        local Z = GameConfig.ZONES[zoneId]
        local sp = GameConfig.spawnPoint(zoneId, math.random(0, 7))
        local ch = player.Character
        if ch then
            ch:PivotTo(CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0))
        end
        player:SetAttribute(ATTRS.Zone, zoneId)
        sess.modeId = playDef.id
        sess.arena = { zone = zoneId, cx = Z.cx or Z.spawn.x, cz = Z.cz or Z.spawn.z, halfX = Z.halfX or 20, halfZ = Z.halfZ or 20, spawn = sp, id = "lot" }
        player:SetAttribute(ATTRS.ArenaId, "lot")
        bigMsg(sess, playDef.label .. " · 보상 0")
        pushState(sess)
        return true, nil, sess
    end

    teleportToArena(sess)

    if playDef.base == "range" then
        sess.timeLeft = 60
        sess.wave = 1
        sess.waves = 1
        local rd = Modes.RANGE_DIFFS[sess.diff] or Modes.RANGE_DIFFS.normal
        sess.rangeDiff = rd
        local count = 10
        for i = 1, count do
            local moving = (math.random() * 100) < rd.movePct
            local x = arena.cx + (math.random() * 2 - 1) * (arena.halfX - 6)
            local z = arena.cz - (arena.halfZ - 6) + math.random() * 10
            local rec = createEntity(sess, "target", "target", { x = x, z = z }, {
                hp = 1, maxHp = 1, radius = 0.62, headHeight = 1.0, headR = 0.4, hitY = 0.8,
                scale = rd.scale, color = 0xC81F2E, glow = 0xF4F6F8, homeY = 1.15 + math.random() * 2.2,
                amp = moving and 0.7 * rd.amp or 0, speed = rd.speed,
            })
            rec.head.Size = Vector3.new(0.62 * 2 * rd.scale * S, 0.62 * 2 * rd.scale * S, 0.62 * 2 * rd.scale * S)
            rec.body.Size = Vector3.new(0.62 * 1.6 * rd.scale * S, 0.62 * 1.6 * rd.scale * S, 0.2 * S)
            rec.moveSpeed = 0.65 * rd.speed
            ModeService.placeTarget(rec)
        end
        bigMsg(sess, "사격장 · " .. tostring((Modes.DIFFS[sess.diff] or Modes.DIFFS.normal).label) .. " — 60초!")
    elseif playDef.base == "battle" then
        sess.waveState = "break"
        sess.waveTimer = 1.2
        bigMsg(sess, Modes.mapById(sess.mapId).name)
    elseif playDef.base == "survival" then
        sess.lives = Modes.SURVIVAL.LIVES
        sess.survT = 0
        sess.wave = 1
        sess.risk = 1
        sess.spawnCd = 0.6
        if playDef.solo == false then
            -- 다인 서바이벌: AI 동료 2명
            for i = 1, 2 do
                local sp = { x = arena.cx + (i == 1 and -3 or 3), z = arena.cz + arena.halfZ - 6 }
                createEntity(sess, "ally", "ally", sp, {
                    hp = 100, maxHp = 100, dmg = 14, radius = 0.5, hitY = 1.1, headHeight = 1.6, headR = 0.28,
                    scale = 1, color = 0x4DFF9E, glow = 0x9DFFD0, name = Modes.DUEL.BOT_NAMES[i], atkCd = 1.1 + i * 0.15,
                })
            end
        end
        bigMsg(sess, "서바이벌 시작 — 최대한 오래 버텨라!")
    elseif playDef.base == "bot_duel" then
        local opt = Modes.DUEL.OPTS[sess.duelOpt] and sess.duelOpt or "1v1"
        sess.duelOpt = opt
        sess.timeLeft = Modes.DUEL.TIME
        sess.target = Modes.DUEL.TARGET_KILLS
        local cfg = Modes.DUEL.OPTS[opt]
        local enemyCount = opt == "1v1" and 1 or (opt == "ffa3" and 2 or (opt == "ffa4" and 3 or 2))
        if opt == "2v2" then
            -- 아군 봇 1명 (1대1 팀)
            createEntity(sess, "ally", "ally", { x = arena.cx - 3, z = arena.cz + arena.halfZ - 7 }, {
                hp = 100, maxHp = 100, dmg = 12, radius = 0.5, hitY = 1.1, headHeight = 1.6, headR = 0.28,
                scale = 1, color = 0x4DFF9E, glow = 0x9DFFD0, name = Modes.DUEL.BOT_NAMES[1], atkCd = 1.3,
            })
        end
        for i = 1, enemyCount do
            local a = math.pi * (0.25 + 0.5 * (i / math.max(1, enemyCount + 1)) * 2)
            local sp = { x = arena.cx + math.cos(a) * 10 + (i - 1) * 4, z = arena.cz - arena.halfZ + 8 }
            local rec = createEntity(sess, "bot", "bot", sp, {
                hp = 100, maxHp = 100, dmg = 12 * Modes.diff(sess.diff).dmg, speed = 4.6, radius = 0.5, hitY = 1.1,
                headHeight = 1.6, headR = 0.28, range = 26, atkCd = 1.15, attackT = 0.8 + i * 0.3, ranged = true,
                color = Modes.DUEL.COLORS[(i % #Modes.DUEL.COLORS) + 1], glow = 0xFFFFFF, name = Modes.DUEL.BOT_NAMES[i] or ("BOT" .. i),
            })
            rec.botIndex = i
            rec.homeX = sp.x
            rec.homeZ = sp.z
        end
        bigMsg(sess, "AI 대전 · " .. cfg.label .. " — 먼저 " .. tostring(Modes.DUEL.TARGET_KILLS) .. "킬!")
    elseif playDef.base == "story" then
        sess.waves = #StoryData.stage(sess.pIdx, sess.stage).waves
        sess.storyWave = 0
        sess.waveDelay = 1.0
        local planet = StoryData.planet(sess.pIdx)
        local radio = planet.radio
        local brief = radio and radio.briefKo and radio.briefKo[1]
        if brief then bigMsg(sess, brief) end
    end
    pushState(sess)
    return true, nil, sess
end

function ModeService.placeTarget(rec)
    local t = rec.phaseT
    local swingX = rec.amp > 0 and math.sin(t * 0.7) * rec.amp * S or 0
    local swingY = rec.amp > 0 and math.sin(t) * rec.amp * 0.7 * S or 0
    local center = Vector3.new(rec.homeX * S + swingX, rec.homeY * S + swingY, rec.homeZ * S)
    rec.pos = center
    rec.body.CFrame = CFrame.new(center)
    rec.head.CFrame = CFrame.new(center)
end

-- 매치 종료 — 보상 정산·결과 이벤트. sess.state = "ended" (플레이어가 대기실로 누르면 LeaveMode)
function ModeService.endRun(sess, reason, extra)
    if not sessionAlive(sess) then return end
    sess.state = "ended"
    local player = sess.player
    local profile = Data.get(player)
    local st = profile.stats
    local diffId = sess.diff
    local xpGain = 0
    local lines = {}
    local title = "결과"
    local victory = reason == "win" or reason == "clear"

    local function addLine(label, value) lines[#lines + 1] = { label = label, value = tostring(value) } end

    if sess.base == "range" then
        addLine("점수", sess.score)
        addLine("명중", sess.hits)
        Economy.bumpQuest(player, "matches", 1)
        Economy.bumpQuest(player, "rangeRuns", 1)
        Economy.bumpQuest(player, "rangeHits", sess.hits)
        if sess.score >= 700 then Economy.bumpQuest(player, "rangeScore700", 1) end
        if sess.score >= 1000 then Economy.bumpQuest(player, "rangeScore1000", 1) end
        if sess.diff == "hard" then Economy.bumpQuest(player, "hardRuns", 1) end
        if sess.mapId == "snow" then Economy.bumpQuest(player, "map_snow", 1) end
        if sess.mapId == "rooftop" then Economy.bumpQuest(player, "map_rooftop", 1) end
        if st then st.bestRange = math.max(st.bestRange or 0, sess.score) end
        title = "사격장 종료"
    elseif sess.base == "battle" then
        addLine("도달 웨이브", math.max(1, sess.wave))
        addLine("처치", sess.kills)
        addLine("획득 코인", sess.runMoney)
        Economy.bumpQuest(player, "matches", 1)
        Economy.bumpQuest(player, "battleRuns", 1)
        if sess.diff == "hard" then Economy.bumpQuest(player, "hardRuns", 1) end
        if sess.mapId == "snow" then Economy.bumpQuest(player, "map_snow", 1) end
        if sess.mapId == "rooftop" then Economy.bumpQuest(player, "map_rooftop", 1) end
        if st then
            st.bestWave[diffId] = math.max(st.bestWave[diffId] or 0, sess.wave)
            st.plays = (st.plays or 0) + 1
        end
        xpGain = P.XP_MATCH
        title = "배틀 종료"
    elseif sess.base == "survival" then
        addLine("생존 시간", string.format("%d:%02d", math.floor(sess.survT / 60), math.floor(sess.survT % 60)))
        addLine("위험도", math.max(1, sess.wave))
        addLine("처치", sess.kills)
        addLine("획득 코인", sess.runMoney)
        Economy.bumpQuest(player, "matches", 1)
        Economy.bumpQuest(player, "survivalRuns", 1)
        Economy.bumpQuest(player, "survSeconds", math.floor(sess.survT + 0.5))
        if sess.survT >= 180 then Economy.bumpQuest(player, "survRun180", 1) end
        if sess.diff == "hard" then Economy.bumpQuest(player, "hardRuns", 1) end
        if sess.mapId == "snow" then Economy.bumpQuest(player, "map_snow", 1) end
        if sess.mapId == "rooftop" then Economy.bumpQuest(player, "map_rooftop", 1) end
        if st then
            st.survBest = math.max(st.survBest or 0, math.floor(sess.survT))
            st.plays = (st.plays or 0) + 1
        end
        xpGain = P.XP_MATCH
        title = "서바이벌 종료"
    elseif sess.base == "bot_duel" then
        local won = reason == "win"
        addLine("내 킬", sess.duelKills)
        addLine("남은 시간", string.format("%d:%02d", math.floor(math.max(0, sess.timeLeft) / 60), math.floor(math.max(0, sess.timeLeft) % 60)))
        Economy.bumpQuest(player, "matches", 1)
        Economy.bumpQuest(player, "duelRuns", 1)
        if won then Economy.bumpQuest(player, "duelWins", 1) end
        if sess.diff == "hard" then Economy.bumpQuest(player, "hardRuns", 1) end
        if sess.mapId == "snow" then Economy.bumpQuest(player, "map_snow", 1) end
        if sess.mapId == "rooftop" then Economy.bumpQuest(player, "map_rooftop", 1) end
        if st then
            st.plays = (st.plays or 0) + 1
            if won then
                st.duelWins = (st.duelWins or 0) + 1
            end
        end
        if won then
            Economy.addTrophies(player, 1)
        end
        xpGain = P.XP_MATCH + (won and P.XP_WIN or 0)
        victory = won
        title = won and "AI 대전 승리!" or "AI 대전 종료"
    elseif sess.base == "story" then
        local ex = extra or {}
        addLine("스테이지", ex.storyKey or "?")
        addLine("처치", sess.kills)
        addLine("획득 코인", sess.runMoney)
        title = ex.first and "스테이지 클리어 · 첫 클리어!" or "스테이지 클리어!"
        if ex.final then
            title = "오버로드 격퇴!"
            Economy.addTrophies(player, 3)
        end
        if ex.granted and #ex.granted > 0 then
            addLine("캠페인 보상", table.concat(ex.granted, ", "))
        end
        if st then st.plays = (st.plays or 0) + 1 end
        xpGain = 0 -- 스토리 XP 는 clearStoryStage 에서 이미 지급
    elseif sess.base == "practice" then
        addLine("킬", sess.kills)
        addLine("보상", 0)
        title = "빈 공터 종료"
    end

    if xpGain > 0 then
        Economy.addXp(player, xpGain)
        sess.runXp += xpGain
        addLine("경험치", "+" .. tostring(xpGain) .. " XP")
    end
    if extra and extra.xp and extra.xp > 0 then
        addLine("경험치", "+" .. tostring(extra.xp) .. " XP")
    end

    -- 엔티티 정리
    clearSessionEntities(sess)
    sess.boss = nil

    evModeEvent:FireClient(player, {
        kind = "result", mode = sess.modeId, title = title, victory = victory, reason = reason,
        lines = lines, extra = extra or nil,
    })
    pushState(sess)
    Data.touch(player)
end

-- ── 에너지 ◆ (인게임 업그레이드 재화) · 업그레이드 가능 여부 ────────────────
function ModeService.getGold(player)
    local sess = sessions[player]
    if sess and sess.state == "active" then return sess.gold or 0 end
    return 0
end

function ModeService.spendGold(player, n)
    local sess = sessions[player]
    if sess and sess.state == "active" and (sess.gold or 0) >= n then
        sess.gold -= n
        return true
    end
    return false
end

function ModeService.canUpgrade(player)
    local sess = sessions[player]
    if not sess or sess.state ~= "active" then return false end
    return sess.base == "battle" or sess.base == "survival" or sess.base == "story" or sess.base == "practice"
end

function ModeService.inMode(player)
    local sess = sessions[player]
    return sess ~= nil and sess.state == "active"
end

-- ── 사망 처리 ─────────────────────────────────────────────────────────────────
local function respawnPlayerInArena(sess)
    if not sessionAlive(sess) then return end
    local player = sess.player
    local ch = player.Character
    if ch then
        local arena = sess.arena
        local sp = arena.spawn or { x = arena.cx, z = arena.cz + arena.halfZ - 5, yaw = 0 }
        ch:PivotTo(CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0))
        local humanoid = ch:FindFirstChildOfClass("Humanoid")
        if humanoid then
            humanoid.Health = humanoid.MaxHealth
        end
    end
    if Combat.setInvulnerable then Combat.setInvulnerable(player, 1.5) end
end

onPlayerDied = function(sess)
    if not sessionAlive(sess) then return end
    local player = sess.player
    if sess.base == "battle" then
        ModeService.endRun(sess, "died")
    elseif sess.base == "bot_duel" then
        -- AI 대전: 1.5초 뒤 자동 리스폰(Players.RespawnTime) → CharacterAdded 에서 아레나로 복귀
        sess.respawnT = 1.5
    elseif sess.base == "survival" then
        -- 여기까지 왔다면 목숨이 0 (또는 즉사) → 런 종료
        sess.lives = 0
        ModeService.endRun(sess, "died")
    elseif sess.base == "story" then
        local profile = Data.get(player)
        local penalty = StoryData.DEATH_COIN -- -100
        if profile then
            profile.coins = math.max(0, profile.coins + penalty)
            Kernel.emit("profileChanged", player)
        end
        ModeService.endRun(sess, "died", { penalty = penalty })
    end
end

-- ── 엔티티 AI (매 프레임) ────────────────────────────────────────────────────
local function moveEntityToward(rec, targetPos, speed, dt, stopDist)
    local pos = rec.pos
    local dx = targetPos.X - pos.X
    local dz = targetPos.Z - pos.Z
    local dist = math.sqrt(dx * dx + dz * dz)
    if dist > 0.01 then
        rec.yaw = math.atan2(-dx, -dz)
        if speed > 0 and dist > stopDist then
            local step = math.min(dist - stopDist, speed * dt)
            pos = Vector3.new(pos.X + dx / dist * step, 0, pos.Z + dz / dist * step)
        end
    end
    -- 아레나 경계
    local arena = rec.owner.arena
    local minX = (arena.cx - arena.halfX + 2) * S
    local maxX = (arena.cx + arena.halfX - 2) * S
    local minZ = (arena.cz - arena.halfZ + 2) * S
    local maxZ = (arena.cz + arena.halfZ - 2) * S
    pos = Vector3.new(math.clamp(pos.X, minX, maxX), 0, math.clamp(pos.Z, minZ, maxZ))
    rec.pos = pos
    return dist
end

local function nearestEnemyForAlly(sess, ally)
    local best, bestD = nil, math.huge
    for _, rec in ipairs(allEntities) do
        if rec.alive and rec.owner == sess and (rec.kind == "monster" or rec.kind == "boss" or rec.kind == "bot") then
            local d = flatDist(rec.pos, ally.pos)
            if d < bestD then best, bestD = rec, d end
        end
    end
    return best, bestD
end

local function updateEntity(sess, rec, dt)
    local player = sess.player
    local ppos = playerPos(player)
    if not ppos then return end

    if rec.kind == "target" then
        rec.phaseT += dt * (rec.moveSpeed or 0.65)
        rec.aliveT += dt
        ModeService.placeTarget(rec)
        if not rec.alive then
            rec.respawnT -= dt
            if rec.respawnT <= 0 then
                rec.alive = true
                rec.body.Transparency = 0
                rec.head.Transparency = 0
                rec.body.CanQuery = true
                rec.head.CanQuery = true
                local arena = sess.arena
                rec.homeX = arena.cx + (math.random() * 2 - 1) * (arena.halfX - 6)
                rec.homeZ = arena.cz - (arena.halfZ - 6) + math.random() * 10
                rec.homeY = 1.15 + math.random() * 2.2
                rec.amp = (math.random() * 100 < (sess.rangeDiff and sess.rangeDiff.movePct or 34)) and 0.7 * (sess.rangeDiff and sess.rangeDiff.amp or 1) or 0
                ModeService.placeTarget(rec)
            end
        end
        return
    end

    if not rec.alive then
        -- 리스폰 대기(봇)
        if rec.kind == "bot" and sess.base == "bot_duel" and sess.state == "active" then
            rec.respawnT -= dt
            if rec.respawnT <= 0 then
                local sp = arenaSpawnPoint(sess, 14, sess.arena.spawnRing)
                rec.pos = Vector3.new(sp.x * S, 0, sp.z * S)
                rec.hp = rec.maxHp
                rec.alive = true
                rec.body.Transparency = 0
                rec.head.Transparency = 0
                rec.body.CanQuery = true
                rec.head.CanQuery = true
                ModeService.placeEntity(rec)
            end
        end
        return
    end

    if rec.kind == "ally" then
        -- 아군 봇: 가장 가까운 적에게 1.1~1.5초마다 사격
        rec.attackT -= dt
        local target, d = nearestEnemyForAlly(sess, rec)
        if target then
            local tpos = target.pos
            local dist = moveEntityToward(rec, tpos, d > 14 * S and 4.4 or 0, dt, 12 * S)
            ModeService.placeEntity(rec)
            if rec.attackT <= 0 and dist <= 34 * S then
                rec.attackT = rec.atkCd
                local hit = math.random() < 0.6
                if hit then
                    local dmg = rec.dmg * (sess.diff == "hard" and 1.2 or 1)
                    ModeService.damageEntity(sess.player, target, dmg, false, { id = "bot_ally" }, rec.head.Position)
                end
            end
        else
            -- 플레이어 곁을 따라다닌다
            moveEntityToward(rec, ppos, 3.2, dt, 4 * S)
            ModeService.placeEntity(rec)
        end
        return
    end

    if rec.kind == "bot" then
        -- AI 대전 봇: 플레이어 추적 + 사격
        local dist = flatDist(rec.pos, ppos)
        rec.attackT -= dt
        rec.strafeT -= dt
        if rec.strafeT <= 0 then
            rec.strafeT = 1.2 + math.random() * 1.4
            rec.strafeDir = -rec.strafeDir
        end
        local desired = rec.rangeM * 0.55 * S
        local speed = rec.speed * S
        if dist > desired then
            moveEntityToward(rec, ppos, speed, dt, desired)
        elseif dist < desired * 0.6 then
            -- 물러난다
            local away = rec.pos + (rec.pos - ppos).Unit * speed * dt
            rec.pos = Vector3.new(away.X, 0, away.Z)
            local arena = sess.arena
            rec.pos = Vector3.new(
                math.clamp(rec.pos.X, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S), 0,
                math.clamp(rec.pos.Z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S))
        else
            -- 옆으로 스트레이프
            local side = Vector3.new(-(ppos.Z - rec.pos.Z), 0, (ppos.X - rec.pos.X)).Unit * rec.strafeDir * speed * 0.6 * dt
            local arena = sess.arena
            rec.pos = Vector3.new(
                math.clamp(rec.pos.X + side.X, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S), 0,
                math.clamp(rec.pos.Z + side.Z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S))
        end
        local dx = ppos.X - rec.pos.X
        local dz = ppos.Z - rec.pos.Z
        rec.yaw = math.atan2(-dx, -dz)
        ModeService.placeEntity(rec)
        if rec.attackT <= 0 and dist <= rec.rangeM * S then
            rec.attackT = rec.atkCd
            if math.random() < 0.5 then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            end
        end
        return
    end

    -- 몬스터 / 보스
    local dist = flatDist(rec.pos, ppos)
    local speed = rec.speed * S
    local stopDist
    if rec.ranged then
        stopDist = rec.rangeM * 0.6 * S
    else
        stopDist = math.max(0.5, rec.rangeM * 0.7) * S
    end
    rec.attackT -= dt
    rec.strafeT -= dt

    if rec.boss then
        -- 보스는 느리게 다가오며 특수 패턴을 쓴다
        if dist > stopDist then moveEntityToward(rec, ppos, speed, dt, stopDist) end
        local dx = ppos.X - rec.pos.X
        local dz = ppos.Z - rec.pos.Z
        rec.yaw = math.atan2(-dx, -dz)
        ModeService.placeEntity(rec)
        rec.specialCd -= dt * (rec.cdK or 1)
        if rec.specialCd <= 0 then
            bossSpecial(sess, rec)
        end
        if rec.attackT <= 0 and dist <= rec.rangeM * S then
            rec.attackT = rec.atkCd * (rec.phase == 2 and 0.65 or 1)
            if dist <= 5 * S then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            elseif math.random() < 0.65 then
                damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name)
            end
        end
        return
    end

    -- 일반 몬스터
    if rec.flying then
        dist = moveEntityToward(rec, ppos, speed, dt, stopDist)
    else
        dist = moveEntityToward(rec, ppos, speed, dt, stopDist)
    end
    local dx = ppos.X - rec.pos.X
    local dz = ppos.Z - rec.pos.Z
    rec.yaw = math.atan2(-dx, -dz)
    ModeService.placeEntity(rec)

    if rec.attackT <= 0 and dist <= rec.rangeM * S then
        rec.attackT = rec.atkCd
        if rec.explode then
            -- 디토네이터: 자폭 (광역 피해)
            if dist <= (rec.explode * S) then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            end
            rec.hp = 0
            grantKillRewards(sess, rec, {})
            destroyEntity(rec)
            return
        end
        if rec.ranged then
            if math.random() < 0.55 then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            end
        else
            damagePlayerFromMonster(sess, rec.dmg, rec.name)
        end
    end
end

-- ── 세션 업데이트 ─────────────────────────────────────────────────────────────
local function updateSession(sess, dt)
    local player = sess.player
    if not player.Parent then return end
    if sess.state ~= "active" then return end
    local _, humanoid, head = playerRoot(player)
    if not humanoid or humanoid.Health <= 0 then return end

    -- 엔티티 AI
    for i = #allEntities, 1, -1 do
        local rec = allEntities[i]
        if rec and rec.owner == sess then
            updateEntity(sess, rec, dt)
        end
    end

    local diff = Modes.diff(sess.diff)

    if sess.base == "range" then
        sess.timeLeft -= dt
        sess.comboT = (sess.comboT or 0) - dt
        if sess.comboT <= 0 then sess.combo = 0 end
        if sess.timeLeft <= 0 then
            sess.timeLeft = 0
            ModeService.endRun(sess, "time")
        end
    elseif sess.base == "battle" then
        -- 대기 중 스폰
        for i = #sess.pendingSpawns, 1, -1 do
            local sp = sess.pendingSpawns[i]
            sp.t -= dt
            if sp.t <= 0 then
                table.remove(sess.pendingSpawns, i)
                if sp.type == "boss" then spawnBoss(sess) else spawnMonster(sess, sp.type) end
            end
        end
        if sess.waveState == "active" and #sess.pendingSpawns == 0 then
            local anyAlive = false
            for _, rec in ipairs(allEntities) do
                if rec.owner == sess and rec.alive and (rec.kind == "monster" or rec.kind == "boss") then
                    anyAlive = true
                    break
                end
            end
            if not anyAlive then
                -- 웨이브 클리어 (index.html:29088)
                sess.waveState = "break"
                sess.waveTimer = 3.6
                bigMsg(sess, "웨이브 " .. tostring(sess.wave) .. " 클리어")
                Economy.addXp(player, P.XP_WAVE)
                sess.runXp += P.XP_WAVE
                Economy.bumpQuest(player, "wavesCleared", 1)
                if not sess.waveHit then Economy.bumpQuest(player, "noDeathWaves", 1) end
                sess.gold += 10 + sess.wave * 5
                pushState(sess)
            end
        elseif sess.waveState == "break" or sess.waveState == "idle" then
            sess.waveTimer -= dt
            if sess.waveTimer <= 0 then
                local n = sess.wave + 1
                sess.wave = n
                sess.waveState = "active"
                sess.waveKills = 0
                sess.waveKills15 = false
                sess.waveHit = false
                sess.pendingSpawns = {}
                local spawns, bossWave = Modes.waveSpawns(n, diff.spawn)
                for _, s in ipairs(spawns) do sess.pendingSpawns[#sess.pendingSpawns + 1] = s end
                if bossWave then bigMsg(sess, "웨이브 " .. tostring(n) .. " · 보스") else bigMsg(sess, "웨이브 " .. tostring(n)) end
                pushState(sess)
            end
        end
    elseif sess.base == "survival" then
        sess.survT += dt
        local wave = 1 + math.floor(sess.survT / Modes.SURVIVAL.WAVE_SECONDS)
        if wave ~= sess.wave then
            sess.wave = wave
            sess.risk = wave
            bigMsg(sess, "위험도 " .. tostring(wave) .. " · " .. Modes.survivalRiskLabel(wave))
            sess.gold += 8 + wave * 3
            if wave % 5 == 0 then spawnBoss(sess) end
        end
        -- 보스는 최대 2마리
        local bosses = 0
        local alive = 0
        for _, rec in ipairs(allEntities) do
            if rec.owner == sess and rec.alive then
                if rec.boss then bosses += 1 end
                if rec.kind == "monster" then alive += 1 end
            end
        end
        if bosses < 2 then
            sess.spawnCd -= dt
            local cap = math.min(18, 5 + math.floor(sess.wave * 1.4))
            if sess.spawnCd <= 0 and alive < cap then
                local base = math.max(0.42, 1.9 - sess.wave * 0.1)
                sess.spawnCd = (base / diff.spawn) * (0.8 + math.random() * 0.45)
                spawnMonster(sess, Modes.survivalTypeFor(sess.wave, math.random()))
                if sess.wave >= 7 and math.random() < 0.22 then
                    spawnMonster(sess, Modes.survivalTypeFor(sess.wave, math.random()))
                end
            end
        end
        if sess.respawnDelay and sess.respawnDelay > 0 then
            sess.respawnDelay -= dt
        end
    elseif sess.base == "bot_duel" then
        sess.timeLeft -= dt
        if sess.timeLeft <= 0 then
            sess.timeLeft = 0
            local won = sess.duelKills >= sess.target
            ModeService.endRun(sess, won and "win" or "lose")
        end
    elseif sess.base == "story" then
        -- 웨이브 대기열
        for i = #sess.pendingSpawns, 1, -1 do
            local sp = sess.pendingSpawns[i]
            sp.t -= dt
            if sp.t <= 0 then
                table.remove(sess.pendingSpawns, i)
                if sp.type == "boss" then spawnBoss(sess) else spawnMonster(sess, sp.type) end
            end
        end
        local st = StoryData.stage(sess.pIdx, sess.stage)
        if st then
            local anyAlive = false
            for _, rec in ipairs(allEntities) do
                if rec.owner == sess and rec.alive then anyAlive = true; break end
            end
            if #sess.pendingSpawns == 0 and not anyAlive then
                -- 다음 웨이브 또는 보스 스테이지 보스 등장
                local nextWave = (sess.storyWave or 0) + 1
                if st.isBoss then
                    if not sess.bossSpawned then
                        sess.bossSpawned = true
                        sess.wave = #st.waves
                        spawnStoryWave(sess, 1)
                        -- 보스전: 웨이브 1의 호위 + 잠시 뒤 보스
                        sess.pendingSpawns[#sess.pendingSpawns + 1] = { t = 2.0, type = "boss" }
                    end
                else
                    if nextWave <= #st.waves then
                        sess.storyWave = nextWave
                        spawnStoryWave(sess, nextWave)
                    elseif (sess.storyWave or 0) >= #st.waves then
                        -- 마지막 웨이브까지 모두 처치 → 스테이지 클리어
                        ModeService.clearStoryStage(sess)
                    end
                end
            end
        end
    end
end

-- ── 메인 루프 ─────────────────────────────────────────────────────────────────
local accumHud = 0
RunService.Heartbeat:Connect(function(dt)
    dt = math.min(dt, 0.1)
    for _, sess in pairs(sessions) do
        local ok, err = pcall(updateSession, sess, dt)
        if not ok then
            warn("[ModeService] 세션 업데이트 오류: " .. tostring(err))
        end
    end
    accumHud += dt
    if accumHud >= 0.2 then
        accumHud = 0
        for _, sess in pairs(sessions) do
            if sess.state == "active" then
                local ok, err = pcall(pushState, sess)
                if not ok then warn("[ModeService] 상태 전송 오류: " .. tostring(err)) end
            end
        end
    end
end)

-- ── 모드 입장 요청 ────────────────────────────────────────────────────────────
function ModeService.enter(player, opts)
    if type(opts) ~= "table" then return end
    local playDef = Modes.playMode(opts.mode)
    if not playDef then return end
    local profile = Data.get(player)
    if not profile then return end
    local isAdmin = GameConfig.isAdmin(player)

    local mapId = type(opts.mapId) == "string" and Modes.mapById(opts.mapId).id or "neon"
    if not Modes.MAP_BY_ID[mapId] then mapId = "neon" end
    local diff = type(opts.diff) == "string" and opts.diff or "normal"
    if not Modes.DIFFS[diff] then diff = "normal" end
    local duelOpt = type(opts.duelOpt) == "string" and opts.duelOpt or "1v1"
    if not Modes.DUEL.OPTS[duelOpt] then duelOpt = "1v1" end

    if playDef.base == "story" then
        local pIdx = math.floor(tonumber(opts.pIdx) or 0)
        local stage = math.floor(tonumber(opts.stage) or 1)
        if profile.level < StoryData.UNLOCK_LEVEL then
            toast(player, "스토리는 Lv." .. tostring(StoryData.UNLOCK_LEVEL) .. " 부터 열립니다", "bad")
            return
        end
        if not StoryData.planet(pIdx) or stage < 1 or stage > StoryData.STAGE_COUNT then
            toast(player, "잘못된 스테이지입니다", "bad")
            return
        end
        if not StoryData.stageUnlocked(profile, pIdx, stage) then
            toast(player, "아직 잠긴 스테이지입니다 — 이전 스테이지를 먼저 클리어하세요", "bad")
            return
        end
        opts.pIdx = pIdx
        opts.stage = stage
    elseif playDef.lot == "public" then
        if not isAdmin and profile.level < GameConfig.ZONES.PublicLot.minLevel then
            toast(player, "공용 공터는 Lv." .. tostring(GameConfig.ZONES.PublicLot.minLevel) .. " 이상만 입장할 수 있습니다 (어드민 면제)", "bad")
            return
        end
    end

    local ok, reason = startSession(player, playDef, { mapId = mapId, diff = diff, duelOpt = duelOpt, pIdx = opts.pIdx, stage = opts.stage })
    if not ok then
        toast(player, "입장 실패: " .. tostring(reason), "bad")
    end
end

evEnterMode.OnServerEvent:Connect(function(player, opts)
    if type(opts) ~= "table" then return end
    ModeService.enter(player, opts)
end)

evLeaveMode.OnServerEvent:Connect(function(player)
    ModeService.leave(player)
end)

-- 대기실 모드 발판 → RequestMode 속성 (MapBuilder 가 채운다)
local function hookRequestMode(player)
    if player:GetAttribute(ATTRS.RequestMode) and player:GetAttribute(ATTRS.RequestMode) ~= "" then
        local modeId = player:GetAttribute(ATTRS.RequestMode)
        player:SetAttribute(ATTRS.RequestMode, "")
        ModeService.enter(player, { mode = modeId })
    end
end

local function hookPlayer(player)
    player:GetAttributeChangedSignal(ATTRS.RequestMode):Connect(function()
        hookRequestMode(player)
    end)
    player.CharacterAdded:Connect(function(character)
        local humanoid = character:WaitForChild("Humanoid", 10)
        local sess = sessions[player]
        if humanoid and sess and sess.state == "active" then
            humanoid.Died:Connect(function()
                onPlayerDied(sess)
            end)
            task.defer(function()
                task.wait(0.08)
                if sessions[player] == sess and sess.state == "active" and sess.arena then
                    respawnPlayerInArena(sess)
                end
            end)
        elseif humanoid then
            -- 세션이 끝난 뒤(결과 화면) 자동 리스폰된 캐릭터 → 대기실로 정리
            if sess then
                task.defer(function()
                    task.wait(0.1)
                    if sessions[player] == sess and sess.state ~= "active" then
                        -- 결과 화면은 그대로 두고(패널은 [대기실로]/[다시 하기] 로 닫힘) 대기실 상태로 정리만 한다
                        ModeService.leave(player, true)
                    end
                end)
            end
        end
    end)
end

Players.PlayerAdded:Connect(hookPlayer)
for _, p in ipairs(Players:GetPlayers()) do hookPlayer(p) end
Players.PlayerRemoving:Connect(function(player)
    local sess = sessions[player]
    if sess then
        clearSessionEntities(sess)
        sessions[player] = nil
    end
end)

Kernel.provide("Modes", ModeService)
print("[ModeService] 준비 완료 — 모드 " .. tostring(#Modes.PLAY_MODES) .. "종 · 스토리 " .. tostring(StoryData.TOTAL_STAGES) .. "스테이지")
