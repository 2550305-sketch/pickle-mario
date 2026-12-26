--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — CombatService (Script, ServerScriptService.Server)
--
--  서버가 검증하는 사격(레이캐스트) · 피해 · 재장전 · 탄약 · 무기 장착/교체 ·
--  빈 공터 회색 인형(리스폰 1.6초) · 연습장 과녁(리스폰 4.2초)·더미(2.6초) ·
--  공용 공터 PvP FFA(처치/리스폰) · 어드민 전용 무기(sovereign) 해금 · 빈 공터 보상 0
--
--  원본 규칙 (fps/index.html v7.52)
--    · 피해 = dmg × (헤드샷이면 배율) × (1 + 0.18·gunLv). MVP엔 강화가 없어 gunLv = 0 → 배율 1
--      PvP 헤드샷 ×1.8 · 인형 헤드샷 ×2.0 · 연습장 더미 ×2.0 (원본 27669~27692, 22934)
--    · 관통(pierce): 첫 대상을 맞힌 뒤 pierce 명 만큼 더 통과 (총 최대 pierce+1명, 27647~27687)
--    · 폭발(splash): dmg × 0.55(직격 시) / 0.6(벽) → 반경 r 안에서 피해 × (1 - d/r) + 4 (28908·28852·28932)
--      ※ MVP 근사: 원본의 발사체(로켓·유탄 등)는 날아가서 터지지만, 여기서는 표적까지의 레이를 즉시 쏘아
--        맞은 자리에서 같은 폭발 피해를 준다. 발사체 직격은 원본처럼 헤드샷 배율이 없다.
--    · 화염·산성(range): 사거리 range+1.2m 밖에서는 아무 피해도 없다 (22928)
--    · 느림(slow: 냉기총·애시드): 맞은 상대 slowT 1.8초 동안 이동 속도 ×0.45 (27905·28291) — 공용 공터 PvP에서만 적용
--    · 연쇄(chain: 아크 테이저): 원본 chainZap 은 몬스터(G.enemies)만 순회한다(27859). MVP엔 몬스터가 없어 연쇄 없음
--    · 폭발·폭발 피해·도탄(disc)·유도(seeker)·산성 장판은 다음 단계 항목 (README 참고)
--    · 빈 공터(공용·개인)는 코인·XP·파편·트로피·순위표·스토리·미션·사격장 기록이 전부 0 (41905) — 이 서버는 어떤 보상도 지급하지 않는다
-- ============================================================================

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local S = GameConfig.STUD_PER_METER
local COMBAT = GameConfig.COMBAT
local PLAYER_CFG = GameConfig.PLAYER
local ATTRS = GameConfig.ATTRS
local TAGS = GameConfig.TAGS
local ZONES = GameConfig.ZONES

Players.RespawnTime = PLAYER_CFG.RESPAWN_TIME -- 빈 공터 공용 FFA 리스폰 1.5초 (index.html:42323)

-- ── RemoteEvent ────────────────────────────────────────────────────────────
local remoteFolder = Remotes.serverFolder()
local evFire = remoteFolder:WaitForChild(Remotes.Fire)
local evReload = remoteFolder:WaitForChild(Remotes.Reload)
local evEquip = remoteFolder:WaitForChild(Remotes.Equip)
local evFireResult = remoteFolder:WaitForChild(Remotes.FireResult)
local evHitConfirm = remoteFolder:WaitForChild(Remotes.HitConfirm)
local evKillFeed = remoteFolder:WaitForChild(Remotes.KillFeed)
local evDamageTaken = remoteFolder:WaitForChild(Remotes.DamageTaken)
local evToast = remoteFolder:WaitForChild(Remotes.Toast)

-- ── MapBuilder 가 만든 월드·인형·과녁 등록 ───────────────────────────────────
local world = Workspace:WaitForChild(GameConfig.FOLDER_NAME, 30)
if not world then
    warn("[CombatService] SFWorld 를 찾지 못했습니다. MapBuilder 가 먼저 실행되어야 합니다.")
    return
end
local builtWait = 0
while world:GetAttribute(ATTRS.Built) ~= true and builtWait < 60 do
    builtWait += 1
    task.wait(0.1)
end

local states = {}                -- [Player] = state
local dummies = {}               -- 배열: 회색 인형(개인 공터) + 연습장 더미
local dummiesByPart = {}         -- [BasePart] = dummy record
local targets = {}               -- 배열: 연습장 깨지는 과녁
local targetsByPart = {}         -- [BasePart] = target record

local function currentZone(player)
    return player:GetAttribute(ATTRS.Zone)
end

local function isShootingZone(zoneId)
    return zoneId == "Training" or zoneId == "PublicLot" or zoneId == "PrivateLot"
end

-- ────────────────────────────────────────────────────────────────────────────
--  인형 (개인 공터 회색 인형 5개 · 연습장 더미 8개)
-- ────────────────────────────────────────────────────────────────────────────
local function registerDummy(model)
    if not model:IsA("Folder") and not model:IsA("Model") then return end
    local idx = model:GetAttribute(ATTRS.DummyIndex)
    local kind = model:GetAttribute(ATTRS.DummyKind)
    if idx == nil or kind == nil then return end
    local maxHp = model:GetAttribute(ATTRS.DummyMaxHp) or 1
    local rec = {
        key = string.format("%s:%d", kind, idx),
        index = idx,
        kind = kind,
        model = model,
        maxHp = maxHp,
        hp = maxHp,
        alive = true,
        pos = Vector3.zero,
        parts = {},
        baseCollide = {},
        respawnDelay = kind == "Training" and ZONES.Training.dummyRespawn or ZONES.PrivateLot.dummyRespawnTime,
        headMult = kind == "Training" and COMBAT.HEADSHOT_MULT_TRAIN or COMBAT.HEADSHOT_MULT_DUMMY,
    }
    for _, d in ipairs(model:GetDescendants()) do
        if d:IsA("BasePart") then
            rec.parts[#rec.parts + 1] = d
            rec.baseCollide[d] = d.CanCollide
            if CollectionService:HasTag(d, TAGS.Dummy) then
                dummiesByPart[d] = rec
            end
        end
    end
    local body = model:FindFirstChild("Body")
    if body and body:IsA("BasePart") then
        rec.pos = body.Position
    end
    dummies[#dummies + 1] = rec
end

local function setDummyVisible(rec, visible)
    for _, part in ipairs(rec.parts) do
        part.Transparency = visible and 0 or 1
        part.CanCollide = visible and (rec.baseCollide[part] == true) or false
        if CollectionService:HasTag(part, TAGS.Dummy) then
            part.CanQuery = visible
        end
    end
end

local function respawnDummy(rec)
    if rec.alive then return end
    rec.alive = true
    rec.hp = rec.maxHp
    rec.model:SetAttribute(ATTRS.DummyAlive, true)
    rec.model:SetAttribute(ATTRS.DummyHp, rec.hp)
    setDummyVisible(rec, true)
end

local function damageDummy(sender, rec, rawDmg, isHead, _def)
    if not rec or not rec.alive then return end
    local dmg = rawDmg * (isHead and rec.headMult or 1)
    local amount = math.max(1, math.floor(dmg + 0.5))
    rec.hp = math.max(0, rec.hp - amount)
    rec.model:SetAttribute(ATTRS.DummyHp, rec.hp)
    local killed = false
    if rec.hp <= 0 then
        killed = true
        rec.alive = false
        rec.model:SetAttribute(ATTRS.DummyAlive, false)
        setDummyVisible(rec, false)
        local delayTime = rec.respawnDelay
        -- 개인 공터 회색 인형: 1.6초 뒤 자동 복구 (index.html:42448) / 연습장 더미: 2.6초 (23076)
        task.delay(delayTime, function()
            respawnDummy(rec)
        end)
    end
    evHitConfirm:FireClient(sender, { kind = "dummy", head = isHead, amount = amount, killed = killed, dummyId = rec.key })
end

-- ────────────────────────────────────────────────────────────────────────────
--  연습장 깨지는 과녁 (한 발만 맞아도 부서지고 4.2초 뒤 복구 · index.html:22142·23089)
-- ────────────────────────────────────────────────────────────────────────────
local function registerTarget(model)
    local idx = model:GetAttribute(ATTRS.TargetIndex)
    if idx == nil then return end
    local rec = { index = idx, model = model, alive = true, parts = {} }
    for _, d in ipairs(model:GetDescendants()) do
        if d:IsA("BasePart") and CollectionService:HasTag(d, TAGS.Target) then
            rec.parts[#rec.parts + 1] = d
            targetsByPart[d] = rec
        end
    end
    targets[#targets + 1] = rec
end

local function setTargetAlive(rec, alive)
    rec.alive = alive
    rec.model:SetAttribute(ATTRS.TargetAlive, alive)
    for _, p in ipairs(rec.parts) do
        p.Transparency = alive and 0 or 1
        p.CanQuery = alive
    end
end

local function breakTarget(sender, rec)
    if not rec or not rec.alive then return end
    setTargetAlive(rec, false)
    task.delay(ZONES.Training.targetRespawn, function()
        if not rec.alive then
            setTargetAlive(rec, true)
        end
    end)
    evHitConfirm:FireClient(sender, { kind = "target", head = false, amount = 0, killed = true, targetId = rec.index })
end

-- 등록 실행
local trainingFolder = world:WaitForChild("Training", 10)
local privateFolder = world:WaitForChild("PrivateLot", 10)
if trainingFolder then
    local tf = trainingFolder:FindFirstChild("Targets")
    if tf then
        for _, m in ipairs(tf:GetChildren()) do registerTarget(m) end
    end
    local td = trainingFolder:FindFirstChild("Dummies")
    if td then
        for _, m in ipairs(td:GetChildren()) do registerDummy(m) end
    end
end
if privateFolder then
    local ld = privateFolder:FindFirstChild("Dummies")
    if ld then
        for _, m in ipairs(ld:GetChildren()) do registerDummy(m) end
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  플레이어 상태 · 속성 · 이동 속도
-- ────────────────────────────────────────────────────────────────────────────
local function newState(player)
    local admin = GameConfig.isAdmin(player)
    local st = {
        weaponId = PLAYER_CFG.DEFAULT_WEAPON,
        ammo = 0,
        reloading = false,
        nextShotAt = 0,
        burstLeft = 0,
        burstNextAt = 0,
        kills = 0,
        deaths = 0,
        invulnUntil = 0,
        slowUntil = 0,
        maxHp = PLAYER_CFG.MAX_HP + (admin and GameConfig.ADMIN.HP_BONUS or 0),
        isAdmin = admin,
        spawnIndex = 0,
    }
    local def = Weapons.get(st.weaponId)
    st.ammo = def and def.mag or 0
    return st
end

local function pushWeaponAttributes(player, st)
    local def = Weapons.get(st.weaponId)
    player:SetAttribute(ATTRS.WeaponId, st.weaponId)
    player:SetAttribute(ATTRS.Ammo, st.ammo)
    player:SetAttribute(ATTRS.MagSize, def and def.mag or 0)
end

local function baseSpeedFor(player)
    if currentZone(player) == "Lobby" then
        return PLAYER_CFG.LOBBY_SPEED
    end
    return PLAYER_CFG.WALK_SPEED
end

local function applySpeed(player)
    local st = states[player]
    local character = player.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    if not (st and humanoid) or humanoid.Health <= 0 then return end
    local speed = baseSpeedFor(player)
    if st.slowUntil > os.clock() then
        speed *= COMBAT.SLOW_SPEED_MULT
    end
    humanoid.WalkSpeed = speed * S
end

local function sendToast(player, text, kind)
    evToast:FireClient(player, { text = text, kind = kind or "info" })
end

local function pivotToSpawn(character, sp)
    local cf = CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0)
    character:PivotTo(cf)
    local root = character:FindFirstChild("HumanoidRootPart")
    if root then
        root.AssemblyLinearVelocity = Vector3.zero
        root.AssemblyAngularVelocity = Vector3.zero
    end
end

local function onCharacterAdded(player, character)
    local st = states[player]
    if not st then return end
    -- CharacterAdded 시점의 구역을 먼저 붙잡아 둔다 (MapBuilder 가 위치로 다시 판정하기 전에)
    local spawnZone = currentZone(player) or "Lobby"
    if spawnZone ~= "Lobby" and spawnZone ~= "Training" and spawnZone ~= "PublicLot" and spawnZone ~= "PrivateLot" then
        spawnZone = "Lobby"
    end

    local humanoid = character:WaitForChild("Humanoid", 10)
    local root = character:WaitForChild("HumanoidRootPart", 10)
    if not (humanoid and root) then return end

    -- 체력: 120 + (어드민이면 +120) — 어드민 갑옷 최대 HP 보너스 (index.html:8487)
    st.maxHp = PLAYER_CFG.MAX_HP + (st.isAdmin and GameConfig.ADMIN.HP_BONUS or 0)
    humanoid.MaxHealth = st.maxHp
    humanoid.Health = st.maxHp
    player:SetAttribute(ATTRS.Hp, st.maxHp)
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
    humanoid.UseJumpPower = true
    humanoid.JumpPower = PLAYER_CFG.JUMP_POWER
    applySpeed(player)

    -- 무기: 장착한 무기는 유지, 잠긴 무기면 기본 무기로 되돌린다
    local def = Weapons.get(st.weaponId)
    if not Weapons.canUse(def, st.isAdmin, GameConfig.DEV_UNLOCK_STORY_WEAPON) then
        st.weaponId = PLAYER_CFG.DEFAULT_WEAPON
        def = Weapons.get(st.weaponId)
    end
    st.ammo = def.mag
    st.reloading = false
    st.burstLeft = 0
    st.nextShotAt = 0
    player:SetAttribute(ATTRS.Reloading, false)
    pushWeaponAttributes(player, st)
    st.invulnUntil = os.clock() + PLAYER_CFG.RESPAWN_INVULN

    humanoid.HealthChanged:Connect(function(hp)
        player:SetAttribute(ATTRS.Hp, math.max(0, math.floor(hp + 0.5)))
    end)
    humanoid.Died:Connect(function()
        st.reloading = false
        player:SetAttribute(ATTRS.Reloading, false)
        player:SetAttribute(ATTRS.Hp, 0)
    end)

    -- 구역 스폰으로 이동 (처치/리스폰 뒤에도 있던 구역에 그대로)
    task.defer(function()
        if player.Character ~= character then return end
        local sp
        if spawnZone == "PublicLot" then
            st.spawnIndex += 1
            sp = GameConfig.spawnPoint("PublicLot", st.spawnIndex) -- 원(spawnRing 26m) 위 8자리
        else
            sp = GameConfig.spawnPoint(spawnZone)
        end
        pivotToSpawn(character, sp)
        player:SetAttribute(ATTRS.Zone, spawnZone)
    end)
end

local function setupPlayer(player)
    local st = newState(player)
    states[player] = st
    player:SetAttribute(ATTRS.IsAdmin, st.isAdmin)
    player:SetAttribute(ATTRS.Kills, 0)
    player:SetAttribute(ATTRS.Deaths, 0)
    player:SetAttribute(ATTRS.Reloading, false)
    if player:GetAttribute(ATTRS.Zone) == nil then
        player:SetAttribute(ATTRS.Zone, "Lobby")
    end
    pushWeaponAttributes(player, st)
    player:SetAttribute(ATTRS.Hp, st.maxHp)
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)

    if st.isAdmin then
        -- 어드민(UserId 406246487 · si9maz): 전용 무기 sovereign 자동 해금 (교체해서 쓸 수 있다)
        sendToast(player, "어드민 계정 확인 · 소버린 오메가(sovereign) 해금 · 최대 HP +" .. tostring(GameConfig.ADMIN.HP_BONUS), "good")
    end

    player.CharacterAdded:Connect(function(character)
        onCharacterAdded(player, character)
    end)
    player:GetAttributeChangedSignal(ATTRS.Zone):Connect(function()
        applySpeed(player)
    end)
    if player.Character then
        onCharacterAdded(player, player.Character)
    end
end

Players.PlayerAdded:Connect(setupPlayer)
for _, p in ipairs(Players:GetPlayers()) do
    setupPlayer(p)
end
Players.PlayerRemoving:Connect(function(player)
    states[player] = nil
end)

-- ────────────────────────────────────────────────────────────────────────────
--  피해 · 폭발
-- ────────────────────────────────────────────────────────────────────────────
local function damagePlayer(attacker, victim, rawDmg, isHead, def)
    local aSt = states[attacker]
    local vSt = states[victim]
    if not (aSt and vSt) then return end
    if attacker == victim then return end
    -- 공용 공터(FFA)에서만 플레이어끼리 피해가 간다. 연습장·개인 공터는 PvP 없음.
    if currentZone(attacker) ~= "PublicLot" or currentZone(victim) ~= "PublicLot" then return end
    local vChar = victim.Character
    local humanoid = vChar and vChar:FindFirstChildOfClass("Humanoid")
    if not humanoid or humanoid.Health <= 0 then return end
    local now = os.clock()
    if vSt.invulnUntil and now < vSt.invulnUntil then return end -- 리스폰 직후 1.2초 무적

    local dmg = rawDmg * (isHead and COMBAT.HEADSHOT_MULT_PLAYER or 1)
    local amount = math.max(1, math.floor(dmg + 0.5))
    local newHp = math.max(0, humanoid.Health - amount)
    humanoid.Health = newHp

    -- 느림 (냉기총 · 애시드): slowT 1.8초 동안 이동 속도 ×0.45 (index.html:27905 · 28291)
    if def and def.slow then
        vSt.slowUntil = now + COMBAT.SLOW_SECONDS
        applySpeed(victim)
        task.delay(COMBAT.SLOW_SECONDS + 0.05, function()
            if states[victim] == vSt and vSt.slowUntil <= os.clock() then
                applySpeed(victim)
            end
        end)
    end

    evDamageTaken:FireClient(victim, { amount = amount, fromName = attacker.DisplayName, hp = newHp })
    local killed = newHp <= 0
    evHitConfirm:FireClient(attacker, { kind = "player", head = isHead, amount = amount, killed = killed, victimName = victim.DisplayName })
    if killed then
        aSt.kills += 1
        attacker:SetAttribute(ATTRS.Kills, aSt.kills)
        vSt.deaths += 1
        victim:SetAttribute(ATTRS.Deaths, vSt.deaths)
        evKillFeed:FireAllClients({
            killer = attacker.DisplayName,
            victim = victim.DisplayName,
            weaponId = def and def.id or PLAYER_CFG.DEFAULT_WEAPON,
            head = isHead,
            kind = "player",
        })
    end
end

local function applySplash(sender, def, _zone, point, hitKind)
    local splashM = def.splash or 0
    if splashM <= 0 then return end
    local radius = splashM * S
    local base = def.dmg * ((hitKind == "wall" and COMBAT.SPLASH_MULT_WALL) or COMBAT.SPLASH_MULT_HIT)

    -- 인형 (공용/개인 공터 회색 인형 · 연습장 더미): 반경 안이면 dmg×(1-d/r)+4, 헤드샷 배율 없음
    for _, rec in ipairs(dummies) do
        if rec.alive then
            local dx = rec.pos.X - point.X
            local dz = rec.pos.Z - point.Z
            local dist = math.sqrt(dx * dx + dz * dz)
            if dist < radius then
                damageDummy(sender, rec, base * (1 - dist / radius) + COMBAT.SPLASH_FLAT, false, def)
            end
        end
    end
    -- 공용 공터 PvP
    for _, victim in ipairs(Players:GetPlayers()) do
        if victim ~= sender and states[victim] and currentZone(victim) == "PublicLot" then
            local vChar = victim.Character
            local root = vChar and vChar:FindFirstChild("HumanoidRootPart")
            if root then
                local dx = root.Position.X - point.X
                local dz = root.Position.Z - point.Z
                local dist = math.sqrt(dx * dx + dz * dz)
                if dist < radius then
                    damagePlayer(sender, victim, base * (1 - dist / radius) + COMBAT.SPLASH_FLAT, false, def)
                end
            end
        end
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  레이캐스트 판정
-- ────────────────────────────────────────────────────────────────────────────
local function classifyHit(part)
    local rec = dummiesByPart[part]
    if rec then return "dummy", rec end
    local tg = targetsByPart[part]
    if tg then return "target", tg end
    local model = part:FindFirstAncestorOfClass("Model")
    if model then
        local victim = Players:GetPlayerFromCharacter(model)
        if victim then return "player", victim end
    end
    return "wall", nil
end

local function applySpread(dir, spread)
    if not spread or spread <= 0 then return dir end
    local up = Vector3.new(0, 1, 0)
    if math.abs(dir.Y) > 0.99 then up = Vector3.new(1, 0, 0) end
    local right = dir:Cross(up).Unit
    local up2 = right:Cross(dir).Unit
    local ang = math.random() * math.pi * 2
    local rad = math.tan(spread) * math.sqrt(math.random())
    return (dir + right * (math.cos(ang) * rad) + up2 * (math.sin(ang) * rad)).Unit
end

-- 탄환 1발(펠릿 1개)을 레이로 쏜다
local function firePellet(sender, _st, def, zone, origin, dir)
    local maxDistM = COMBAT.MAX_AIM_DISTANCE
    if zone == "Training" then
        maxDistM = math.min(maxDistM, ZONES.Training.rayRange) -- 연습장 레이 90m (index.html:22928)
    end
    if def.range then
        maxDistM = math.min(maxDistM, def.range + 1.2) -- w.range 면 무기: range + 1.2m 밖은 피해 없음 (index.html:22928)
    end
    local left = maxDistM * S
    local exclude = {}
    if sender.Character then
        exclude[1] = sender.Character
    end
    local o = origin
    local pierceLeft = def.pierce or 0
    if def.projectile then pierceLeft = 0 end -- 원본 발사체는 첫 피격에서 멈춘다 (관통은 발사체에 적용 안 됨)
    local hitsAllowed = pierceLeft + 1
    local hitCount = 0
    local projHitPoint = nil
    local projHitKind = nil
    local guard = 0

    while hitCount < hitsAllowed and left > 0.5 and guard < 12 do
        guard += 1
        local params = RaycastParams.new()
        params.FilterType = Enum.RaycastFilterType.Exclude
        params.FilterDescendantsInstances = exclude
        params.IgnoreWater = true
        local result = Workspace:Raycast(o, dir * left, params)
        if not result then break end
        local part = result.Instance
        local hitPos = result.Position
        local kind, info = classifyHit(part)

        if kind == "wall" then
            if def.projectile then
                projHitPoint = hitPos
                projHitKind = "wall"
            end
            break
        elseif kind == "target" then
            breakTarget(sender, info)
            if def.projectile then
                projHitPoint = hitPos
                projHitKind = "target"
            end
            break
        elseif kind == "dummy" then
            if def.projectile then
                -- 발사체 직격: 헤드샷 배율 없음 (index.html:28897)
                projHitPoint = hitPos
                projHitKind = "dummy"
                damageDummy(sender, info, def.dmg, false, def)
                break
            else
                local isHead = part.Name == "Head"
                damageDummy(sender, info, def.dmg, isHead, def)
                hitCount += 1
                if hitCount >= hitsAllowed then break end
                table.insert(exclude, info.model)
                local step = COMBAT.PIERCE_STEP * S
                o = hitPos + dir * step
                left -= result.Distance + step
            end
        elseif kind == "player" then
            local victim = info
            if zone ~= "PublicLot" then
                -- 연습장·개인 공터: 다른 플레이어는 총알을 막지 않는다 (원본은 1인 전용 구역)
                if victim.Character then
                    table.insert(exclude, victim.Character)
                end
            elseif def.projectile then
                projHitPoint = hitPos
                projHitKind = "player"
                damagePlayer(sender, victim, def.dmg, false, def) -- 발사체 직격은 헤드샷 배율 없음
                break
            else
                local isHead = part.Name == "Head"
                damagePlayer(sender, victim, def.dmg, isHead, def)
                hitCount += 1
                if hitCount >= hitsAllowed then break end
                if victim.Character then
                    table.insert(exclude, victim.Character)
                end
                local step = COMBAT.PIERCE_STEP * S
                o = hitPos + dir * step
                left -= result.Distance + step
            end
        end
    end

    -- 폭발 무기: 맞은 자리에서 폭발 피해 (index.html:28852 · 28908 · 28932)
    if def.projectile and projHitPoint then
        applySplash(sender, def, zone, projHitPoint, projHitKind)
    end
end

-- ────────────────────────────────────────────────────────────────────────────
--  재장전 · 발사 요청 · 무기 교체
-- ────────────────────────────────────────────────────────────────────────────
local function beginReload(player, st)
    if st.reloading then return false, "reloading" end
    local def = Weapons.get(st.weaponId)
    if not def then return false, "no_weapon" end
    if st.ammo >= def.mag then return false, "full" end
    if not isShootingZone(currentZone(player)) then return false, "zone" end

    st.reloading = true
    st.nextShotAt = 0
    st.burstLeft = 0
    local nowSync = Workspace:GetServerTimeNow()
    player:SetAttribute(ATTRS.Reloading, true)
    player:SetAttribute(ATTRS.ReloadStart, nowSync)
    player:SetAttribute(ATTRS.ReloadEnd, nowSync + def.reload)
    local weaponAtStart = st.weaponId
    task.delay(def.reload, function()
        if states[player] ~= st then return end
        if st.weaponId ~= weaponAtStart or not st.reloading then return end -- 재장전 중에 무기를 바꿨으면 취소
        st.reloading = false
        st.ammo = def.mag
        st.burstLeft = 0
        player:SetAttribute(ATTRS.Reloading, false)
        player:SetAttribute(ATTRS.Ammo, st.ammo)
        evFireResult:FireClient(player, { ok = true, action = "reload", weaponId = def.id, ammo = st.ammo, reloaded = true })
    end)
    return true
end

local function onFireRequest(player, payload)
    local st = states[player]
    if not st then return end
    local character = player.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    local head = character and character:FindFirstChild("Head")
    if not (character and humanoid and head) or humanoid.Health <= 0 then return end
    local zone = currentZone(player)
    if not isShootingZone(zone) then
        evFireResult:FireClient(player, { ok = false, action = "fire", reason = "zone" })
        return
    end
    if type(payload) ~= "table" then return end
    local dx, dy, dz = payload.dx, payload.dy, payload.dz
    if type(dx) ~= "number" or type(dy) ~= "number" or type(dz) ~= "number" then return end
    if dx ~= dx or dy ~= dy or dz ~= dz then return end -- NaN 거르기
    if math.abs(dx) > 10 or math.abs(dy) > 10 or math.abs(dz) > 10 then return end
    local dir = Vector3.new(dx, dy, dz)
    local mag = dir.Magnitude
    if mag < 0.5 or mag > 2 then return end
    dir = dir / mag

    local def = Weapons.get(st.weaponId)
    if not def then return end
    if st.reloading then
        evFireResult:FireClient(player, { ok = false, action = "fire", reason = "reloading" })
        return
    end
    if st.ammo <= 0 then
        evFireResult:FireClient(player, { ok = false, action = "fire", reason = "empty", ammo = 0 })
        beginReload(player, st)
        return
    end

    -- 연사 간격 서버 검증 (원본엔 서버가 없어 [MVP] 값으로 새로 정한 규칙)
    local now = os.clock()
    local okShot = false
    if def.mode == "burst" then
        if st.burstLeft > 0 then
            if now + 0.001 >= st.burstNextAt then
                st.burstLeft -= 1
                st.burstNextAt = now + Weapons.burstInterval(def)
                okShot = true
            end
        elseif now + 0.001 >= st.nextShotAt then
            st.burstLeft = math.max(0, (def.burst or 3) - 1)
            st.burstNextAt = now + Weapons.burstInterval(def)
            st.nextShotAt = now + Weapons.fireInterval(def)
            okShot = true
        end
    else
        local interval = Weapons.fireInterval(def)
        if now + interval * (1 - COMBAT.FIRE_RATE_TOLERANCE) >= st.nextShotAt then
            st.nextShotAt = now + interval
            okShot = true
        end
    end
    if not okShot then
        return -- 너무 빠른 연타는 조용히 무시
    end

    st.ammo -= 1
    player:SetAttribute(ATTRS.Ammo, st.ammo)

    local origin = head.Position
    local pellets = def.pellets or 1
    for _ = 1, pellets do
        local pelletDir = applySpread(dir, def.spread) -- 탄마다 spread 콘 안의 균일 난수
        firePellet(player, st, def, zone, origin, pelletDir)
    end
    evFireResult:FireClient(player, { ok = true, action = "fire", weaponId = def.id, ammo = st.ammo })

    if st.ammo <= 0 then
        beginReload(player, st) -- 마지막 탄을 쏘면 자동 재장전 (index.html:27694)
    end
end

local function onReloadRequest(player)
    local st = states[player]
    if not st then return end
    local ok, reason = beginReload(player, st)
    if not ok and reason ~= "reloading" then
        evFireResult:FireClient(player, { ok = false, action = "reload", reason = reason })
    end
end

local function onEquipRequest(player, weaponId)
    local st = states[player]
    if not st or type(weaponId) ~= "string" then return end
    local def = Weapons.get(weaponId)
    if not def then return end
    local allowed, reason = Weapons.canUse(def, st.isAdmin, GameConfig.DEV_UNLOCK_STORY_WEAPON)
    if not allowed then
        evFireResult:FireClient(player, { ok = false, action = "equip", reason = reason, weaponId = weaponId })
        return
    end
    st.weaponId = weaponId
    st.ammo = def.mag
    st.reloading = false
    st.burstLeft = 0
    st.nextShotAt = 0
    player:SetAttribute(ATTRS.Reloading, false)
    pushWeaponAttributes(player, st)
    evFireResult:FireClient(player, { ok = true, action = "equip", weaponId = weaponId, ammo = st.ammo })
end

evFire.OnServerEvent:Connect(onFireRequest)
evReload.OnServerEvent:Connect(onReloadRequest)
evEquip.OnServerEvent:Connect(onEquipRequest)

-- 서버 시작 로그 (출력 창에서 확인용)
print(string.format("[CombatService] 준비 완료 — 무기 %d종 · 인형 %d개 · 과녁 %d개 · 어드민 UserId %s 등록됨",
    Weapons.COUNT, #dummies, #targets, tostring(GameConfig.ADMIN_USER_IDS[406246487] and "406246487" or "(없음)")))
