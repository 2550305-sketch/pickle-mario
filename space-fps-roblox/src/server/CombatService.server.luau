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
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Weapons = require(Shared:WaitForChild("Weapons"))
local Modes = require(Shared:WaitForChild("Modes"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))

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
local evSlide = remoteFolder:WaitForChild(Remotes.Slide)
local evSprint = remoteFolder:WaitForChild(Remotes.Sprint)
local evVfx = remoteFolder:WaitForChild(Remotes.VFX)
local evFireResult = remoteFolder:WaitForChild(Remotes.FireResult)
local evHitConfirm = remoteFolder:WaitForChild(Remotes.HitConfirm)
local evKillFeed = remoteFolder:WaitForChild(Remotes.KillFeed)
local evDamageTaken = remoteFolder:WaitForChild(Remotes.DamageTaken)
local evToast = remoteFolder:WaitForChild(Remotes.Toast)

-- ── 다른 서비스 (DataService · EconomyService · ModeService) ──────────────────
local Data = Kernel.waitFor("Data")
local Economy = Kernel.waitFor("Economy")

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

-- 슬라이드가 left 초 뒤에 끝난다고 보고 재사용 시각을 정한다 (전투·연습 0.5초 · 안전 구역 제한 없음)
local function setSlideReady(player, st, left)
    local cd = GameConfig.isSafeZone(player:GetAttribute(ATTRS.Zone) or "Lobby") and GameConfig.SLIDE.SAFE_COOLDOWN or GameConfig.SLIDE.COOLDOWN
    st.slideReadyAt = os.clock() + left + cd
    player:SetAttribute(ATTRS.SlideCooldown, cd)
    player:SetAttribute(ATTRS.SlideReady, Workspace:GetServerTimeNow() + left + cd)
end

-- 타격·폭발·궤적 연출 지시 (사수 클라이언트에만)
local function vfx(player, payload)
    evVfx:FireClient(player, payload)
end

-- ── 안전 구역 (v7.53): 대기실(Lobby) · 커뮤니티 & 명예의 전당(Community) ───────────────
--   이 구역에서는 사격·재장전·피해·폭발·예광탄·탄피·특수 무기(산성 장판/도탄/유도/화염/아크)를
--   서버에서 절대 발생시키지 않는다. (GameConfig.SAFE_ZONES 와 같은 목록)
local SAFE_ZONES = GameConfig.SAFE_ZONES or { Lobby = true, Community = true }
local function isSafeZone(zoneId)
    return zoneId ~= nil and SAFE_ZONES[zoneId] == true
end
-- The Zone attribute is refreshed on a short interval, so the live position is checked too:
-- otherwise a player walking in from the training room could still fire for a moment.
local function isSafeZonePlayer(player)
    if player == nil then return false end
    if isSafeZone(currentZone(player)) then return true end
    local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
    local World = Kernel.get("World")
    return root ~= nil and World ~= nil and isSafeZone(World.zoneAt(root.Position))
end

local function isShootingZone(zoneId)
    return zoneId == "Training" or zoneId == "PublicLot" or zoneId == "PrivateLot"
end

-- v7.52 전체 이식: 모드 아레나(ModeService 세션) 안에서도 사격 가능 (InMode 속성)
-- v7.53: 안전 구역(Lobby·Community)은 InMode 가 남아 있더라도 무조건 차단한다.
--        반대로 전투/연습 구역(Training·PublicLot·PrivateLot·모든 아레나 InMode)에 들어가면 즉시 사격 가능.
local function canShoot(player)
    local zone = currentZone(player)
    if isSafeZonePlayer(player) then return false end
    if (player:GetAttribute(ATTRS.PrepUntil) or 0) > 0 then return false end -- 출격 카운트다운 중
    return isShootingZone(zone) or player:GetAttribute(ATTRS.InMode) == true
end

-- forward: 아래에서 정의하는 지속 효과 정리 함수 (산성 장판·유도 미사일·화상) — setupPlayer 가 먼저 참조한다
local clearOwnerEffects = nil

-- 스토리 4 클리어 비밀 무기 해금 여부 (프로필) — 개발 플래그로도 열 수 있다
local function storyUnlockedFor(player)
    if GameConfig.DEV_UNLOCK_STORY_WEAPON then return true end
    local profile = Data.get(player)
    if not profile then return false end
    return (profile.story and profile.story.secretWeapon == true) or (profile.ownedWeapons and profile.ownedWeapons[Weapons.STORY_ID] == true)
end

-- 사격장(연습장 · 60초 사격 모드)에서는 사지 않은 일반 총도 써 볼 수 있다
local function inTrialZone(player)
    if player:GetAttribute(ATTRS.InMode) == true then return player:GetAttribute(ATTRS.ModeId) == "range" end
    return currentZone(player) == "Training"
end

-- 이 플레이어가 지금 장착할 수 있는 무기인가 (어드민 전용·스토리 전용·구매한 무기). 세 번째 값 = 체험으로만 드는 총
local function canEquipWeapon(player, st, weaponId)
    local def = Weapons.get(weaponId)
    if not def then return false, "unknown" end
    local ok, reason = Weapons.canUse(def, st.isAdmin, storyUnlockedFor(player))
    if not ok then return false, reason end
    if def.adminOnly or def.storyOnly then return true, nil end
    local profile = Data.get(player)
    if profile and profile.ownedWeapons and profile.ownedWeapons[weaponId] then return true, nil end
    if inTrialZone(player) then return true, nil, true end
    return false, "not_owned"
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
        baseTr = {}, -- 투명한 판정 상자·유리 파츠가 부활 때 불투명해지지 않게
        fx = {},
        respawnDelay = kind == "Training" and ZONES.Training.dummyRespawn or ZONES.PrivateLot.dummyRespawnTime,
        headMult = kind == "Training" and COMBAT.HEADSHOT_MULT_TRAIN or COMBAT.HEADSHOT_MULT_DUMMY,
    }
    for _, d in ipairs(model:GetDescendants()) do
        if d:IsA("BasePart") then
            rec.parts[#rec.parts + 1] = d
            rec.baseCollide[d] = d.CanCollide
            rec.baseTr[d] = d.Transparency
            if CollectionService:HasTag(d, TAGS.Dummy) then
                dummiesByPart[d] = rec
            end
        elseif d:IsA("ParticleEmitter") or d:IsA("Light") then
            rec.fx[#rec.fx + 1] = d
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
        part.Transparency = visible and rec.baseTr[part] or 1
        part.CanCollide = visible and (rec.baseCollide[part] == true) or false
        if CollectionService:HasTag(part, TAGS.Dummy) then
            part.CanQuery = visible
        end
    end
    for _, e in ipairs(rec.fx) do e.Enabled = visible end
end

local function respawnDummy(rec)
    if rec.alive then return end
    rec.alive = true
    rec.hp = rec.maxHp
    rec.model:SetAttribute(ATTRS.DummyAlive, true)
    rec.model:SetAttribute(ATTRS.DummyHp, rec.hp)
    setDummyVisible(rec, true)
end

local function damageDummy(sender, rec, rawDmg, isHead, _def, hitPos)
    if not rec or not rec.alive then return end
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 오브젝트 피해 금지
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
    evHitConfirm:FireClient(sender, {
        kind = "dummy", head = isHead, amount = amount, killed = killed, dummyId = rec.key,
        pos = hitPos or (rec.pos + Vector3.new(0, 1.25 * S, 0)),
    })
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
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 과녁 피해 금지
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
        slideUntil = 0,                                          -- v7.52 퀄리티 업그레이드: 슬라이드/대시 종료 시각 (os.clock)
        slideReadyAt = 0,                                        -- 슬라이드 재사용 가능 시각
        slideStartAt = 0,                                        -- 슬라이드 시작 시각 (가속 감쇠 곡선용)
        slideCancelUntil = 0,                                    -- 슬라이드 캔슬 직후 방향 전환 가속 종료 시각
        slideActive = false,                                     -- 지금 슬라이드 중인지 (WalkSpeed 곡선 갱신용)
        slideJumped = false,                                     -- 이번 슬라이드를 점프로 마무리했는지
        -- v7.52 전체 이식 추가분
        armorBonus = admin and GameConfig.ADMIN.HP_BONUS or 0, -- 어드민 갑옷(adm_chest) 장착 시 +120 (OutfitApplier 가 갱신)
        gunLv = 0,                                              -- 인게임 총 업그레이드 (판마다 0)
        hpLv = 0,                                               -- 인게임 체력 업그레이드 (판마다 0)
        wlv = {},                                               -- 총 훈련 레벨 (프로필)
    }
    local def = Weapons.get(st.weaponId)
    st.ammo = def and def.mag or 0
    return st
end

-- 유효 무기 정의: 총 훈련 레벨(wlv, Weapons.trained) × 인게임 업그레이드 gunLv(피해 +18%/Lv)
local function effDef(st)
    local base = Weapons.get(st.weaponId)
    if not base then return nil end
    local lv = (st.wlv and st.wlv[st.weaponId]) or 0
    local d = Weapons.trained(base, lv)
    if (st.gunLv or 0) > 0 then
        d = table.clone(d)
        d.dmg = d.dmg * (1 + GameConfig.UPGRADE.GUN_DMG_PER_LV * st.gunLv)
    end
    return d
end

-- 최대 HP = 120 + 어드민 흉갑 보너스(OutfitApplier→setArmorBonus) + 체력 업그레이드 ×30
local function computeMaxHp(st)
    return PLAYER_CFG.MAX_HP + (st.armorBonus or 0) + (st.hpLv or 0) * GameConfig.UPGRADE.HP_ADD
end

local function pushWeaponAttributes(player, st)
    local def = effDef(st)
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
    local now = os.clock()
    local speed = baseSpeedFor(player)
    local S_CFG = GameConfig.SLIDE
    if st.slideActive and st.slideUntil > now then
        -- 시원한 슬라이드 가속 곡선: 시작은 확 튀어나가고(START_MULT) 끝으로 갈수록 부드럽게 감속(END_MULT)
        local k = math.clamp((now - st.slideStartAt) / S_CFG.DURATION, 0, 1)
        local ease = (1 - k) ^ 1.7
        speed *= S_CFG.END_MULT + (S_CFG.START_MULT - S_CFG.END_MULT) * ease
    elseif st.slideCancelUntil > now then
        speed *= S_CFG.CANCEL_MULT -- 슬라이드 캔슬 직후 원하는 방향으로 꺾어 가속
    end
    local sprint = st.sprintHeld == true or player:GetAttribute(ATTRS.SprintLock) == true
    if sprint and not st.slideActive then speed *= PLAYER_CFG.SPRINT_MULT end
    player:SetAttribute(ATTRS.Sprinting, sprint)
    if st.slowUntil > now then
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

    -- 체력: 120 + 어드민 흉갑 보너스(+120) + 체력 업그레이드 ×30 (index.html:8487)
    st.maxHp = computeMaxHp(st)
    humanoid.MaxHealth = st.maxHp
    humanoid.Health = st.maxHp
    player:SetAttribute(ATTRS.Hp, st.maxHp)
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
    humanoid.UseJumpPower = true
    humanoid.JumpPower = PLAYER_CFG.JUMP_POWER
    applySpeed(player)

    -- 슬라이드-점프 관성 부스트: 슬라이드 중 로블록스 기본 점프(Humanoid.Jumping 상태)를 하면
    -- 수평 추진력을 그대로 살리고 살짝 더 얹어 앞으로 확 뻗어 나가는 포물선 점프
    humanoid.StateChanged:Connect(function(_, newState)
        local currentSt = states[player]
        if not currentSt or character ~= player.Character then return end
        if newState == Enum.HumanoidStateType.Jumping then
            local nowT = os.clock()
            if currentSt.slideActive and currentSt.slideUntil > nowT and not currentSt.slideJumped then
                currentSt.slideJumped = true
                local S_CFG = GameConfig.SLIDE
                local root2 = character:FindFirstChild("HumanoidRootPart")
                if root2 then
                    local dir = humanoid.MoveDirection
                    if dir.Magnitude < 0.1 then dir = root2.CFrame.LookVector end
                    dir = Vector3.new(dir.X, 0, dir.Z)
                    if dir.Magnitude > 0.05 then dir = dir.Unit else dir = Vector3.new(root2.CFrame.LookVector.X, 0, root2.CFrame.LookVector.Z).Unit end
                    local v = root2.AssemblyLinearVelocity
                    local horiz = Vector3.new(v.X, 0, v.Z)
                    local baseSpd = math.max(horiz.Magnitude, PLAYER_CFG.WALK_SPEED * S * S_CFG.START_MULT * 0.72)
                    local outSpeed = math.min(baseSpd * S_CFG.JUMP_BOOST + 18, S_CFG.JUMP_MAX_SPEED)
                    local up = math.max(v.Y, PLAYER_CFG.JUMP_POWER * S_CFG.JUMP_UP_BOOST)
                    root2.AssemblyLinearVelocity = dir * outSpeed + Vector3.new(0, up, 0)
                end
                -- 슬라이드는 점프와 함께 끝난다 (공중에서는 공중 자세)
                currentSt.slideActive = false
                currentSt.slideUntil = 0
                setSlideReady(player, currentSt, 0)
                player:SetAttribute(ATTRS.Sliding, false)
                applySpeed(player)
                vfx(player, { kind = "slidejump", pos = root2 and root2.Position or Vector3.zero, color = Color3.fromRGB(120, 235, 255) })
            end
        end
    end)

    -- 무기: 장착한 무기는 유지, 잠긴 무기면 기본 무기로 되돌린다
    local okEq = canEquipWeapon(player, st, st.weaponId)
    if not okEq then
        st.weaponId = st.ownWeapon or PLAYER_CFG.DEFAULT_WEAPON
        st.ownWeapon = nil
    end
    local def = effDef(st)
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
    --  단, 모드 아레나(ModeService 세션)에서는 ModeService 가 아레나 스폰으로 옮기므로 건드리지 않는다
    if player:GetAttribute(ATTRS.InMode) == true then
        return
    end
    task.defer(function()
        if player.Character ~= character then return end
        if player:GetAttribute(ATTRS.InMode) == true then return end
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
    player:GetAttributeChangedSignal(ATTRS.SprintLock):Connect(function()
        if states[player] then applySpeed(player) end
    end)
    -- 프로필의 장착 무기·총 훈련 레벨 (로그인 없음 — UserId 프로필)
    local profile = Data.get(player)
    if profile then
        st.wlv = profile.wlv or {}
        local wid = profile.weaponId or PLAYER_CFG.DEFAULT_WEAPON
        if canEquipWeapon(player, st, wid) then
            st.weaponId = wid
        end
        st.ammo = effDef(st) and effDef(st).mag or st.ammo
    end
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
    -- 사격장을 나가면 체험하던 총을 돌려주고 원래 총을 든다.
    -- 같은 맵에서 모드만 바뀌면 구역 이름이 그대로라서 모드 속성도 함께 본다.
    local function returnTrial()
        if not st.ownWeapon or inTrialZone(player) then return end
        local Svc = Kernel.get("Combat")
        if Svc and not Svc.forceEquip(player, st.ownWeapon) then Svc.forceEquip(player, PLAYER_CFG.DEFAULT_WEAPON) end
    end
    player:GetAttributeChangedSignal(ATTRS.ModeId):Connect(returnTrial)
    player:GetAttributeChangedSignal(ATTRS.InMode):Connect(returnTrial)
    player:GetAttributeChangedSignal(ATTRS.Zone):Connect(function()
        applySpeed(player)
        returnTrial()
        -- 안전 구역(대기실·커뮤니티)으로 들어오는 순간 내 지속 효과(산성 장판·유도 미사일·화상)를 모두 정리
        if isSafeZone(currentZone(player)) and clearOwnerEffects then
            clearOwnerEffects(player)
        end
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
    if isSafeZonePlayer(attacker) or isSafeZonePlayer(victim) then return end -- 안전 구역: 플레이어 피해 금지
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
    local vRoot = vChar and vChar:FindFirstChild("HumanoidRootPart")
    evHitConfirm:FireClient(attacker, { kind = "player", head = isHead, amount = amount, killed = killed, victimName = victim.DisplayName,
        pos = (vChar and vChar:FindFirstChild("Head") and vChar.Head.Position) or (vRoot and vRoot.Position) or Vector3.zero })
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

-- 폭발에서 바깥으로 미는 방향과 세기(0~1). 닿지 않으면 nil
local function blastPush(def, point, pos)
    local rel, reach = pos - point, GameConfig.BLAST.REACH * S
    if rel.Magnitude >= reach then return nil end
    local flat = Vector3.new(rel.X, 0, rel.Z)
    return flat.Magnitude > 0.5 and flat.Unit or Vector3.zero, (1 - 0.45 * rel.Magnitude / reach) * math.clamp((def.splash or 0) / 14, 0.55, 1.1)
end
-- 플레이어를 띄운다. 자기 캐릭터는 클라이언트가 움직이므로 속도만 알려 준다 (client/BlastJump)
local function launchPlayer(player, def, point, up, out)
    local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
    if not root or root.Anchored or root.Position.Y > GameConfig.BLAST.MAX_HEIGHT * S or isSafeZonePlayer(player) then return end
    local ModesSvc = Kernel.get("Modes")
    if ModesSvc and ModesSvc.inCine(player) then return end
    local dir, k = blastPush(def, point, root.Position)
    if dir then evVfx:FireClient(player, { kind = "launch", vel = dir * out * k + Vector3.new(0, up * k, 0) }) end
end
-- 인형은 밀렸다가 제자리로 돌아온다
local function nudgeDummy(rec, dir, k)
    if rec.nudging or not rec.alive then return end
    rec.nudging = true
    local base = {}
    for _, p in ipairs(rec.parts) do base[p] = p.CFrame end
    task.spawn(function()
        local t = 0
        while t < 0.55 do
            t += RunService.Heartbeat:Wait()
            local off = (dir * 4.5 + Vector3.new(0, 1.2, 0)) * k * math.sin(math.min(1, t / 0.55) ^ 0.6 * math.pi)
            for p, cf in pairs(base) do p.CFrame = cf + off end
        end
        for p, cf in pairs(base) do p.CFrame = cf end
        rec.nudging = nil
    end)
end

local function applySplash(sender, def, _zone, point, hitKind)
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 폭발 피해 금지
    local splashM = def.splash or 0
    if splashM <= 0 then return end
    local radius = splashM * S
    local BLAST = GameConfig.BLAST
    launchPlayer(sender, def, point, BLAST.SELF_UP, BLAST.SELF_OUT) -- 로켓 점프: 내 폭발은 아프지 않고 나를 띄운다
    local base = def.dmg * ((hitKind == "wall" and COMBAT.SPLASH_MULT_WALL) or COMBAT.SPLASH_MULT_HIT)

    -- 인형 (공용/개인 공터 회색 인형 · 연습장 더미): 반경 안이면 dmg×(1-d/r)+4, 헤드샷 배율 없음
    for _, rec in ipairs(dummies) do
        if rec.alive then
            local dx = rec.pos.X - point.X
            local dz = rec.pos.Z - point.Z
            local dist = math.sqrt(dx * dx + dz * dz)
            if dist < radius then
                damageDummy(sender, rec, base * (1 - dist / radius) + COMBAT.SPLASH_FLAT, false, def)
                local dir, k = blastPush(def, point, rec.pos)
                if dir then nudgeDummy(rec, dir, k) end
            end
        end
    end
    -- 모드 엔티티 (몬스터·보스·봇) — ModeService 위치 목록
    local ModesSvc = Kernel.get("Modes")
    if ModesSvc and ModesSvc.entityPositions then
        for _, ep in ipairs(ModesSvc.entityPositions(sender)) do
            local dx = ep.pos.X - point.X
            local dz = ep.pos.Z - point.Z
            local dist = math.sqrt(dx * dx + dz * dz)
            if dist < radius then
                ModesSvc.damageEntity(sender, ep.rec, base * (1 - dist / radius) + COMBAT.SPLASH_FLAT, false, def, ep.pos)
                local dir, k = blastPush(def, point, ep.pos)
                if dir then ModesSvc.knock(ep.rec, dir * BLAST.ENEMY_OUT * k) end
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
                    local safe = (states[victim].invulnUntil or 0) > os.clock() -- 부활 직후 무적일 때는 밀리지도 않는다
                    damagePlayer(sender, victim, base * (1 - dist / radius) + COMBAT.SPLASH_FLAT, false, def)
                    if not safe and currentZone(sender) == "PublicLot" then launchPlayer(victim, def, point, BLAST.HIT_UP, BLAST.HIT_OUT) end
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
    local ModesSvc = Kernel.get("Modes")
    if ModesSvc then
        local kind, rec2 = ModesSvc.classify(part)
        if kind then return kind, rec2 end
    end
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

-- ── 탄환 · 특수 효과 (v7.52 퀄리티 업그레이드) ─────────────────────────────────────
--   도탄(disc) · 유도(seeker) · 산성 장판(acid) · 화염 지속(flame) · 아크 연쇄(arc) 를
--   Weapons.luau 의 실제 속성(bounce · homing · flame+slow · flame · chain)으로 판정한다.

local function raycastDir(origin, dir, distStuds, exclude)
    local params = RaycastParams.new()
    params.FilterType = Enum.RaycastFilterType.Exclude
    params.FilterDescendantsInstances = exclude
    params.IgnoreWater = true
    return Workspace:Raycast(origin, dir * distStuds, params)
end

-- 산성 장판(acid) — 바닥에 Neon 장판을 만들고 초당 DoT
local acidPools = {}

local function spawnAcidPool(sender, def, center)
    local radius = COMBAT.ACID_POOL_RADIUS * S
    local color = def.glow or def.color or Color3.fromRGB(157, 255, 92)
    local part = Instance.new("Part")
    part.Name = "SF_AcidPool"
    part.Anchored = true
    part.CanCollide = false
    part.CanQuery = false
    part.CanTouch = false
    part.CastShadow = false
    part.Shape = Enum.PartType.Cylinder
    part.Material = Enum.Material.Neon
    part.Color = color
    part.Transparency = 0.35
    part.Size = Vector3.new(0.25, radius * 2, radius * 2)
    part.CFrame = CFrame.new(center) * CFrame.Angles(0, 0, math.rad(90))
    part.Parent = world

    local light = Instance.new("PointLight")
    light.Color = color
    light.Brightness = 1.6
    light.Range = radius * 1.5
    light.Shadows = false
    light.Parent = part

    local emitter = Instance.new("ParticleEmitter")
    emitter.Name = "AcidBubbles"
    emitter.Rate = 16
    emitter.Lifetime = NumberRange.new(0.5, 1.0)
    emitter.Speed = NumberRange.new(0.7, 1.8)
    emitter.SpreadAngle = Vector2.new(180, 180)
    emitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.55), NumberSequenceKeypoint.new(1, 0) })
    emitter.Color = ColorSequence.new(color)
    emitter.LightEmission = 0.7
    emitter.LightInfluence = 0
    emitter.Acceleration = Vector3.new(0, 2.5, 0)
    emitter.Parent = part

    local now = os.clock()
    acidPools[#acidPools + 1] = {
        owner = sender, def = def, center = center, radius = radius,
        expiresAt = now + COMBAT.ACID_POOL_SECONDS, nextTick = now + COMBAT.ACID_POOL_TICK,
        part = part, light = light, emitter = emitter,
    }
    -- 끝나기 0.6초 전에 부드럽게 흐려진다
    task.delay(math.max(0, COMBAT.ACID_POOL_SECONDS - 0.6), function()
        if part.Parent then
            local ok = pcall(function()
                TweenService:Create(part, TweenInfo.new(0.6, Enum.EasingStyle.Sine, Enum.EasingDirection.In), {
                    Transparency = 0.92, Size = Vector3.new(0.25, radius * 1.5, radius * 1.5),
                }):Play()
            end)
            if not ok then part.Transparency = 0.92 end
            if light then light.Brightness = 0.3 end
            if emitter then emitter.Rate = 0 end
        end
    end)
end

-- 화상 DoT (flame) — 인형에도 불꽃 파티클 + 지속 피해
local dummyBurns = {}

local function findDummyBody(rec)
    local body = rec.model and rec.model:FindFirstChild("Body")
    if body and body:IsA("BasePart") then return body end
    return rec.parts and rec.parts[1] or nil
end

local function applyDummyBurn(sender, rec, def)
    if not rec or not rec.alive then return end
    local existing = dummyBurns[rec]
    if existing then
        existing.untilT = os.clock() + COMBAT.BURN_SECONDS
        return
    end
    local host = findDummyBody(rec)
    local emitter, light = nil, nil
    if host then
        emitter = Instance.new("ParticleEmitter")
        emitter.Name = "BurnFlame"
        emitter.Rate = 26
        emitter.Lifetime = NumberRange.new(0.35, 0.7)
        emitter.Speed = NumberRange.new(1.8, 3.2)
        emitter.SpreadAngle = Vector2.new(18, 18)
        emitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7), NumberSequenceKeypoint.new(1, 0) })
        emitter.Color = ColorSequence.new(Color3.fromRGB(255, 170, 60), Color3.fromRGB(255, 70, 30))
        emitter.LightEmission = 0.85
        emitter.LightInfluence = 0
        emitter.Acceleration = Vector3.new(0, 5, 0)
        emitter.Parent = host
        light = Instance.new("PointLight")
        light.Color = Color3.fromRGB(255, 140, 60)
        light.Brightness = 1.4
        light.Range = 10
        light.Shadows = false
        light.Parent = host
    end
    local now = os.clock()
    dummyBurns[rec] = {
        owner = sender, def = def, dps = COMBAT.BURN_DPS,
        untilT = now + COMBAT.BURN_SECONDS, nextTick = now + COMBAT.BURN_TICK,
        emitter = emitter, light = light, host = host,
    }
end

local function clearDummyBurn(rec)
    local burn = dummyBurns[rec]
    if not burn then return end
    if burn.emitter then burn.emitter:Destroy() end
    if burn.light then burn.light:Destroy() end
    dummyBurns[rec] = nil
end

local function tickDummyBurns()
    local now = os.clock()
    for rec, burn in pairs(dummyBurns) do
        if not rec.alive or isSafeZonePlayer(burn.owner) then
            clearDummyBurn(rec) -- 안전 구역으로 이동한 사수의 화상은 남기지 않는다
        elseif now >= burn.untilT then
            clearDummyBurn(rec)
        elseif now >= burn.nextTick then
            burn.nextTick = now + COMBAT.BURN_TICK
            if burn.owner.Parent then
                damageDummy(burn.owner, rec, burn.dps * COMBAT.BURN_TICK, false, burn.def, rec.pos + Vector3.new(0, 1.3 * S, 0))
            end
        end
    end
end

local function tickAcidPools()
    if #acidPools == 0 then return end
    local now = os.clock()
    local ModesSvc = Kernel.get("Modes")
    for i = #acidPools, 1, -1 do
        local pool = acidPools[i]
        if now >= pool.expiresAt or pool.owner.Parent == nil or isSafeZonePlayer(pool.owner) then
            if pool.part then pool.part:Destroy() end
            table.remove(acidPools, i)
        elseif now >= pool.nextTick then
            pool.nextTick = now + COMBAT.ACID_POOL_TICK
            local dmg = COMBAT.ACID_POOL_DPS * COMBAT.ACID_POOL_TICK
            local r2 = pool.radius * pool.radius
            for _, rec in ipairs(dummies) do
                if rec.alive then
                    local dx = rec.pos.X - pool.center.X
                    local dz = rec.pos.Z - pool.center.Z
                    if dx * dx + dz * dz <= r2 then
                        damageDummy(pool.owner, rec, dmg, false, pool.def, rec.pos + Vector3.new(0, 1.2 * S, 0))
                    end
                end
            end
            if ModesSvc and ModesSvc.entityPositions then
                for _, ep in ipairs(ModesSvc.entityPositions(pool.owner)) do
                    local dx = ep.pos.X - pool.center.X
                    local dz = ep.pos.Z - pool.center.Z
                    if dx * dx + dz * dz <= r2 then
                        ModesSvc.damageEntity(pool.owner, ep.rec, dmg, false, pool.def, ep.pos)
                    end
                end
            end
        end
    end
end

-- 산성 장판 생성 — 사거리 끝/맞은 벽 앞 바닥에 (0.35초에 한 번만)
local function maybeSpawnAcidPool(sender, st, def, origin, dir)
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 산성 장판 생성 금지
    local now = os.clock()
    if now - (st.lastAcidPoolAt or -100) < COMBAT.ACID_POOL_COOLDOWN then return end
    local range = (def.range or 6) * S
    local exclude = {}
    if sender.Character then exclude[1] = sender.Character end
    local wall = raycastDir(origin, dir, range, exclude)
    local probe
    if wall then
        probe = wall.Position + dir * 1.1
    else
        probe = origin + dir * range * 0.85
    end
    local ground = raycastDir(probe + Vector3.new(0, 3, 0), Vector3.new(0, -1, 0), 24, exclude)
    local center
    if ground then
        center = ground.Position + Vector3.new(0, 0.12, 0)
    else
        -- 바닥이 없는 곳(예: 높은 플랫폼 위에서 아래로)이면 월드 바닥(y=0)에
        center = Vector3.new(probe.X, 0.12, probe.Z)
    end
    st.lastAcidPoolAt = now
    spawnAcidPool(sender, def, center)
end

-- 도탄(disc) — 벽 반사 레이(최대 min(bounce,3)회) + 최대 slice 명 베기 + 궤적 VFX
local function fireRicochet(sender, _st, def, zone, origin, dir, maxDistM)
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 도탄·궤적 VFX 금지
    local bouncesLeft = math.max(1, math.min(def.bounce or 1, 3))
    local slicesLeft = math.max(1, def.slice or 1)
    local left = maxDistM * S
    local o = origin
    local dirNow = dir
    local exclude = {}
    if sender.Character then exclude[1] = sender.Character end
    local sliced = {}
    local points = { origin }
    local guard = 0
    local color = def.glow or def.color

    while left > 0.5 and guard < 16 do
        guard += 1
        local result = raycastDir(o, dirNow, left, exclude)
        if not result then
            points[#points + 1] = o + dirNow * left
            break
        end
        local hitPos = result.Position
        local part = result.Instance
        local kind, info = classifyHit(part)
        points[#points + 1] = hitPos

        if kind == "wall" then
            if bouncesLeft <= 0 then break end
            bouncesLeft -= 1
            local n = result.Normal
            local dot = dirNow:Dot(n)
            if math.abs(dot) < 1e-4 then break end
            dirNow = (dirNow - 2 * dot * n).Unit -- 벽 반사
            o = hitPos + n * 0.06
            left -= result.Distance + 0.06
            vfx(sender, { kind = "impact", pos = hitPos, normal = n, color = color, ricochet = true })
        elseif kind == "monster" then
            if not sliced[info] then
                sliced[info] = true
                local hitDef = table.clone(def)
                hitDef.bounce = 0; hitDef.slice = 0; hitDef.chain = 0
                local ModesSvc = Kernel.get("Modes")
                if ModesSvc then
                    ModesSvc.damageEntity(sender, info, def.dmg, part.Name == "Head", hitDef, hitPos)
                end
                slicesLeft -= 1
                vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = color })
                if info.body then table.insert(exclude, info.body) end
                if info.head then table.insert(exclude, info.head) end
            end
            if slicesLeft <= 0 then break end
            local step = COMBAT.PIERCE_STEP * S
            o = hitPos + dirNow * step
            left -= result.Distance + step
        elseif kind == "dummy" then
            if not sliced[info] then
                sliced[info] = true
                damageDummy(sender, info, def.dmg, part.Name == "Head", def, hitPos)
                slicesLeft -= 1
                vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = color })
                table.insert(exclude, info.model)
            end
            if slicesLeft <= 0 then break end
            local step = COMBAT.PIERCE_STEP * S
            o = hitPos + dirNow * step
            left -= result.Distance + step
        elseif kind == "target" then
            breakTarget(sender, info)
            break
        elseif kind == "player" then
            local victim = info
            if zone ~= "PublicLot" then
                if victim.Character then table.insert(exclude, victim.Character) end
            elseif not sliced[victim] then
                sliced[victim] = true
                damagePlayer(sender, victim, def.dmg, false, def, hitPos)
                slicesLeft -= 1
                vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = color })
                if victim.Character then table.insert(exclude, victim.Character) end
            end
            if slicesLeft <= 0 then break end
            local step = COMBAT.PIERCE_STEP * S
            o = hitPos + dirNow * step
            left -= result.Distance + step
        end
    end
    vfx(sender, { kind = "ricochet", points = points, color = color })
end

-- 탄환 1발(펠릿 1개)을 레이로 쏜다
local function firePellet(sender, st, def, zone, origin, dir)
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 탄환·예광탄·피해·특수 효과 금지
    local maxDistM = COMBAT.MAX_AIM_DISTANCE
    if zone == "Training" then
        maxDistM = math.min(maxDistM, ZONES.Training.rayRange) -- 연습장 레이 90m (index.html:22928)
    end
    if def.range then
        maxDistM = math.min(maxDistM, def.range + 1.2) -- w.range 면 무기: range + 1.2m 밖은 피해 없음 (index.html:22928)
    end
    if Weapons.hasRicochet(def) then
        fireRicochet(sender, st, def, zone, origin, dir, maxDistM)
        return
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
    local endPoint = origin + dir * left
    local isFlame = def.flame == true -- 화염·산성: 초고연사라 예광탄/스파크를 매 발 보내지 않는다 (깜빡임 방지)

    while hitCount < hitsAllowed and left > 0.5 and guard < 12 do
        guard += 1
        local result = raycastDir(o, dir, left, exclude)
        if not result then break end
        local part = result.Instance
        local hitPos = result.Position
        local kind, info = classifyHit(part)
        endPoint = hitPos

        if kind == "wall" then
            if not isFlame then
                vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = def.glow or def.color })
            end
            if def.projectile then
                projHitPoint = hitPos
                projHitKind = "wall"
            end
            break
        elseif kind == "target" then
            breakTarget(sender, info)
            vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = def.glow or def.color, crit = true })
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
                damageDummy(sender, info, def.dmg, false, def, hitPos)
                vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = def.glow or def.color })
                break
            else
                local isHead = part.Name == "Head"
                damageDummy(sender, info, def.dmg, isHead, def, hitPos)
                if Weapons.hasBurn(def) then applyDummyBurn(sender, info, def) end
                if not isFlame then
                    vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = def.glow or def.color, crit = isHead })
                end
                hitCount += 1
                if hitCount >= hitsAllowed then break end
                table.insert(exclude, info.model)
                local step = COMBAT.PIERCE_STEP * S
                o = hitPos + dir * step
                left -= result.Distance + step
            end
        elseif kind == "monster" then
            -- 모드 엔티티 (몬스터·보스·봇·사격장 과녁) — 피해·보상은 ModeService 가 맡는다
            local ModesSvc = Kernel.get("Modes")
            if ModesSvc then
                local isHead = part.Name == "Head"
                ModesSvc.damageEntity(sender, info, def.dmg, isHead, def, hitPos)
                if not isFlame then
                    vfx(sender, { kind = "impact", pos = hitPos, normal = result.Normal, color = def.glow or def.color, crit = isHead })
                end
                -- 화염 지속(Burn DoT) — flame
                if Weapons.hasBurn(def) and info.alive then
                    ModesSvc.applyBurn(sender, info, COMBAT.BURN_DPS, COMBAT.BURN_SECONDS)
                end
                -- 아크 연쇄(Chain Lightning) — arc: 주변 적에게 번개 Beam 연쇄 피해
                if Weapons.hasChain(def) and info.kind ~= "target" and info.kind ~= "bot" and info.kind ~= "ally" then
                    ModesSvc.chainLightning(sender, info, def, hitPos)
                end
                if def.projectile then
                    projHitPoint = hitPos
                    projHitKind = "monster"
                    break
                end
                if info.kind == "target" or info.kind == "bot" then break end
                hitCount += 1
                if hitCount >= hitsAllowed then break end
                if info.body then table.insert(exclude, info.body) end
                if info.head then table.insert(exclude, info.head) end
                local step = COMBAT.PIERCE_STEP * S
                o = hitPos + dir * step
                left -= result.Distance + step
            else
                break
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
                damagePlayer(sender, victim, def.dmg, false, def, hitPos) -- 발사체 직격은 헤드샷 배율 없음
                break
            else
                local isHead = part.Name == "Head"
                damagePlayer(sender, victim, def.dmg, isHead, def, hitPos)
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

    -- 예광탄 (일반 무기만 — 화염·산성은 연속 화염 제트로 대신함)
    if not isFlame then
        vfx(sender, { kind = "tracer", from = origin, to = endPoint, color = def.glow or def.color })
    end

    -- 폭발 무기: 맞은 자리에서 폭발 피해 (index.html:28852 · 28908 · 28932)
    if def.projectile and projHitPoint then
        applySplash(sender, def, zone, projHitPoint, projHitKind)
        if (def.splash or 0) > 0 then
            vfx(sender, { kind = "explosion", pos = projHitPoint, radius = (def.splash or 0) * S, color = def.color, glow = def.glow or def.color })
        end
    end
end

-- ── 유도 미사일 (seeker) — 실제 추적 발사체 + Trail + 폭발 ─────────────────────────
local homingMissiles = {}

local function nearestHomingTarget(owner, pos, maxRangeStuds, skip)
    local ModesSvc = Kernel.get("Modes")
    local bestD, bestPos, bestKind, bestRec = maxRangeStuds, nil, nil, nil
    if ModesSvc and ModesSvc.entityPositions then
        for _, ep in ipairs(ModesSvc.entityPositions(owner)) do
            if not skip[ep.rec] then
                local p = ep.pos + Vector3.new(0, (ep.rec.hitY or 1.1) * (ep.rec.scale or 1) * S, 0)
                local d = (p - pos).Magnitude
                if d < bestD then bestD, bestPos, bestKind, bestRec = d, p, "monster", ep.rec end
            end
        end
    end
    local zone = currentZone(owner)
    if zone == "Training" or zone == "PrivateLot" then
        for _, rec in ipairs(dummies) do
            if rec.alive then
                local p = rec.pos + Vector3.new(0, 1.3 * S, 0)
                local d = (p - pos).Magnitude
                if d < bestD then bestD, bestPos, bestKind, bestRec = d, p, "dummy", rec end
            end
        end
    elseif zone == "PublicLot" then
        for _, victim in ipairs(Players:GetPlayers()) do
            if victim ~= owner and states[victim] and currentZone(victim) == "PublicLot" then
                local root = victim.Character and victim.Character:FindFirstChild("HumanoidRootPart")
                if root then
                    local p = root.Position
                    local d = (p - pos).Magnitude
                    if d < bestD then bestD, bestPos, bestKind, bestRec = d, p, "player", victim end
                end
            end
        end
    end
    return bestKind, bestRec, bestPos
end

local function launchHomingMissile(sender, _st, def, zone, origin, dir)
    if isSafeZonePlayer(sender) then return end -- 안전 구역: 유도 미사일 발사 금지
    if #homingMissiles >= 32 then
        local old = table.remove(homingMissiles, 1)
        if old and old.part then old.part:Destroy() end
    end
    -- 눈이 아니라 오른쪽 아래의 총구에서 나온다 (유도탄이라 조준에는 영향 없음)
    local startPos = origin + (CFrame.lookAt(Vector3.zero, dir) * Vector3.new(0.7, -0.55, -2.2))
    local part = Instance.new("Part")
    part.Name = "SF_HomingMissile"
    part.Anchored = true
    part.CanCollide = false
    part.CanQuery = false
    part.CanTouch = false
    part.CastShadow = false
    part.Material = Enum.Material.Neon
    part.Color = def.color or Color3.fromRGB(255, 93, 127)
    part.Size = Vector3.new(0.42, 0.42, 1.1)
    part.CFrame = CFrame.lookAt(startPos, startPos + dir)
    part.Parent = Workspace

    local light = Instance.new("PointLight")
    light.Color = def.glow or def.color
    light.Brightness = 2.2
    light.Range = 14
    light.Shadows = false
    light.Parent = part

    local a0 = Instance.new("Attachment"); a0.Position = Vector3.new(0, 0, 0.45); a0.Parent = part
    local a1 = Instance.new("Attachment"); a1.Position = Vector3.new(0, 0, -0.45); a1.Parent = part
    local trail = Instance.new("Trail")
    trail.Attachment0 = a0
    trail.Attachment1 = a1
    trail.Color = ColorSequence.new(def.glow or def.color, def.color or Color3.fromRGB(255, 93, 127))
    trail.Transparency = NumberSequence.new(0.15, 1)
    trail.Lifetime = 0.35
    trail.MinLength = 0.2
    trail.LightEmission = 0.9
    trail.Parent = part

    local emitter = Instance.new("ParticleEmitter")
    emitter.Rate = 30
    emitter.Lifetime = NumberRange.new(0.2, 0.45)
    emitter.Speed = NumberRange.new(0.5, 1.5)
    emitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7), NumberSequenceKeypoint.new(1, 0) })
    emitter.Color = ColorSequence.new(def.glow or def.color)
    emitter.LightEmission = 0.8
    emitter.LightInfluence = 0
    emitter.Parent = part

    homingMissiles[#homingMissiles + 1] = {
        owner = sender, def = def, zone = zone,
        pos = startPos, dir = dir,
        speed = (def.speed or 26) * S,
        homingRange = (def.homingRange or COMBAT.HOMING_RANGE_FALLBACK) * S,
        remaining = (def.homingRange or COMBAT.HOMING_RANGE_FALLBACK) * S,
        turn = def.homing or 3.6, -- rad/s
        part = part, done = false, skip = {},
    }
end

local function updateHomingMissiles(dt)
    if #homingMissiles == 0 then return end
    for i = #homingMissiles, 1, -1 do
        local m = homingMissiles[i]
        if m.done or m.owner.Parent == nil or isSafeZonePlayer(m.owner) then
            -- 안전 구역(대기실·커뮤니티)으로 들어간 사수의 유도 미사일은 폭발 없이 즉시 제거
            if m.part then m.part:Destroy() end
            table.remove(homingMissiles, i)
        else
            -- 가까운 적을 찾아 homing(rad/s) 속도로 방향을 꺾는다
            local _, _, targetPos = nearestHomingTarget(m.owner, m.pos, m.homingRange, m.skip)
            if targetPos then
                local desired = targetPos - m.pos
                if desired.Magnitude > 0.5 then
                    desired = desired.Unit
                    local ang = math.acos(math.clamp(m.dir:Dot(desired), -1, 1))
                    if ang > 1e-3 then
                        local step = math.min(1, (m.turn * dt) / ang)
                        m.dir = m.dir:Lerp(desired, step).Unit
                    end
                end
            end
            local travel = math.min(m.speed * dt, m.remaining)
            local exclude = { m.part }
            if m.owner.Character then exclude[2] = m.owner.Character end
            local result = raycastDir(m.pos, m.dir, travel + 0.6, exclude)
            local hitPos = nil
            if result then
                local hitKind, hitInfo = classifyHit(result.Instance)
                if hitKind == "wall" then
                    if result.Distance <= travel + 0.05 then hitPos = result.Position end
                else
                    hitPos = result.Position
                    if hitKind == "monster" then
                        local ModesSvc = Kernel.get("Modes")
                        if ModesSvc then ModesSvc.damageEntity(m.owner, hitInfo, m.def.dmg, false, m.def, hitPos) end
                    elseif hitKind == "dummy" then
                        damageDummy(m.owner, hitInfo, m.def.dmg, false, m.def, hitPos)
                    elseif hitKind == "player" then
                        damagePlayer(m.owner, hitInfo, m.def.dmg, false, m.def, hitPos)
                    elseif hitKind == "target" then
                        breakTarget(m.owner, hitInfo)
                    end
                end
            end
            if not hitPos and travel >= m.remaining - 0.01 then
                hitPos = m.pos + m.dir * travel -- 사거리 끝에서 폭발
            end
            if hitPos then
                applySplash(m.owner, m.def, m.zone, hitPos, "hit")
                vfx(m.owner, { kind = "explosion", pos = hitPos, radius = (m.def.splash or 8) * S, color = m.def.color, glow = m.def.glow or m.def.color })
                if m.part then m.part:Destroy() end
                table.remove(homingMissiles, i)
            else
                m.pos += m.dir * travel
                m.remaining -= travel
                m.part.CFrame = CFrame.lookAt(m.pos, m.pos + m.dir)
            end
        end
    end
end

-- 안전 구역 진입 시 그 사수의 지속 효과를 한 번에 정리한다 (산성 장판 · 유도 미사일 · 인형 화상)
clearOwnerEffects = function(player)
    for i = #acidPools, 1, -1 do
        local pool = acidPools[i]
        if pool.owner == player then
            if pool.part then pool.part:Destroy() end
            table.remove(acidPools, i)
        end
    end
    for i = #homingMissiles, 1, -1 do
        local m = homingMissiles[i]
        if m.owner == player then
            if m.part then m.part:Destroy() end
            table.remove(homingMissiles, i)
        end
    end
    for rec, burn in pairs(dummyBurns) do
        if burn.owner == player then
            clearDummyBurn(rec)
        end
    end
end

local effectAccum = 0
RunService.Heartbeat:Connect(function(dt)
    dt = math.min(dt, 0.1)
    effectAccum += dt
    if effectAccum < 0.05 then return end
    effectAccum = 0
    local ok, err = pcall(function()
        -- 슬라이드 감속 곡선: 슬라이드 중에는 0.05초마다 WalkSpeed 를 곡선대로 갱신
        for player, st in pairs(states) do
            if st.slideActive and st.slideUntil > os.clock() then
                applySpeed(player)
            end
        end
        tickAcidPools()
        tickDummyBurns()
        updateHomingMissiles(dt)
    end)
    if not ok then
        warn("[CombatService] 지속 효과 오류: " .. tostring(err))
    end
end)

-- ────────────────────────────────────────────────────────────────────────────
--  재장전 · 발사 요청 · 무기 교체
-- ────────────────────────────────────────────────────────────────────────────
local function beginReload(player, st)
    if st.reloading then return false, "reloading" end
    if player:GetAttribute(ATTRS.PendingRevive) == true then return false, "dead" end
    local def = effDef(st)
    if not def then return false, "no_weapon" end
    if st.ammo >= def.mag then return false, "full" end
    if isSafeZone(currentZone(player)) then return false, "zone" end -- 안전 구역: 재장전 요청도 거부
    if not canShoot(player) then return false, "zone" end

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
    if player:GetAttribute(ATTRS.PendingRevive) == true then
        evFireResult:FireClient(player, { ok = false, action = "fire", reason = "dead" })
        return
    end
    -- ── 안전 구역 (대기실 · 커뮤니티 & 명예의 전당): 발사 요청을 서버에서 무조건 거부 ──
    --    탄약 감소·연사 타이머·예광탄·탄피·폭발·특수 무기(산성 장판/도탄/유도/화염/아크) 없음
    if isSafeZonePlayer(player) then
        evFireResult:FireClient(player, { ok = false, action = "fire", reason = "zone", safe = true })
        return
    end
    if not canShoot(player) then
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

    local def = effDef(st)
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
        if Weapons.hasHoming(def) then
            launchHomingMissile(player, st, def, zone, origin, pelletDir) -- 유도 미사일 (seeker) — 실제 추적 발사체
        else
            firePellet(player, st, def, zone, origin, pelletDir)
        end
    end
    if Weapons.hasAcidPool(def) then
        maybeSpawnAcidPool(player, st, def, origin, dir) -- 산성 장판 (acid)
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

evSprint.OnServerEvent:Connect(function(player, held)
    local st = states[player]
    if not st or type(held) ~= "boolean" or st.sprintHeld == held then return end
    st.sprintHeld = held
    applySpeed(player)
end)

-- 슬라이드/대시 요청 (C / LeftControl / 모바일 슬라이드 버튼 → Remotes.Slide)
--   · 슬라이드 중 한 번 더 누르면(재입력) 즉시 끊고 일어서며 원하는 방향으로 꺾어 가속 (슬라이드 캔슬)
--   · 서버가 쿨다운·감속 곡선·미션 카운트(slideKills)를 담당하고, 속성 Sliding / SlideReady / SlideCooldown 로 HUD 에 알린다.
local function endSlide(player, st)
    st.slideActive = false
    st.slideUntil = 0
    player:SetAttribute(ATTRS.Sliding, false)
    applySpeed(player)
end

local function onSlideRequest(player)
    local st = states[player]
    if not st then return end
    if player:GetAttribute(ATTRS.PendingRevive) == true then return end
    local character = player.Character
    local humanoid = character and character:FindFirstChildOfClass("Humanoid")
    if not humanoid or humanoid.Health <= 0 then return end
    local now = os.clock()
    local S_CFG = GameConfig.SLIDE
    -- 슬라이드 중 재입력 → 슬라이드 캔슬: 즉시 멈춰 일어서고 짧게 방향 전환 가속
    if st.slideActive and st.slideUntil > now then
        endSlide(player, st)
        st.slideCancelUntil = now + S_CFG.CANCEL_BOOST_TIME
        setSlideReady(player, st, 0)
        applySpeed(player)
        task.delay(S_CFG.CANCEL_BOOST_TIME, function()
            if states[player] == st then applySpeed(player) end
        end)
        vfx(player, { kind = "slidecancel", pos = character:FindFirstChild("HumanoidRootPart") and character.HumanoidRootPart.Position or Vector3.zero, color = Color3.fromRGB(160, 235, 255) })
        return
    end
    if now < st.slideReadyAt then return end
    st.slideStartAt = now
    st.slideUntil = now + S_CFG.DURATION
    setSlideReady(player, st, S_CFG.DURATION)
    st.slideActive = true
    st.slideJumped = false
    st.slideCancelUntil = 0
    player:SetAttribute(ATTRS.Sliding, true)
    applySpeed(player)
    task.delay(S_CFG.DURATION, function()
        if states[player] ~= st then return end
        if st.slideActive and st.slideUntil <= os.clock() + 0.01 then
            endSlide(player, st)
        end
    end)
end

local function onEquipRequest(player, weaponId)
    local st = states[player]
    if not st or type(weaponId) ~= "string" then return end
    if not Weapons.get(weaponId) then return end
    local allowed, reason, trial = canEquipWeapon(player, st, weaponId)
    if not allowed then
        evFireResult:FireClient(player, { ok = false, action = "equip", reason = reason, weaponId = weaponId })
        return
    end
    if trial then st.ownWeapon = st.ownWeapon or st.weaponId else st.ownWeapon = nil end
    st.weaponId = weaponId
    local def = effDef(st)
    st.ammo = def.mag
    st.reloading = false
    st.burstLeft = 0
    st.nextShotAt = 0
    player:SetAttribute(ATTRS.Reloading, false)
    pushWeaponAttributes(player, st)
    if not trial and Economy and Economy.setEquippedWeapon then
        Economy.setEquippedWeapon(player, weaponId) -- 장착 무기 프로필 저장 + ProfileSync
    end
    evFireResult:FireClient(player, { ok = true, action = "equip", weaponId = weaponId, ammo = st.ammo })
end

-- 프로필이 바뀌면(훈련 레벨·무기 등) 탄창 크기 등을 다시 반영한다
Kernel.on("profileChanged", function(player)
    local st = states[player]
    if not st then return end
    local profile = Data.get(player)
    if not profile then return end
    st.wlv = profile.wlv or {}
    local def = effDef(st)
    if def and st.ammo > def.mag then st.ammo = def.mag end
    pushWeaponAttributes(player, st)
end)

evFire.OnServerEvent:Connect(onFireRequest)
evReload.OnServerEvent:Connect(onReloadRequest)
evEquip.OnServerEvent:Connect(onEquipRequest)
evSlide.OnServerEvent:Connect(function(player)
    if (player:GetAttribute(ATTRS.PrepUntil) or 0) > 0 then return end -- 출격 카운트다운 중
    onSlideRequest(player)
end)

-- ────────────────────────────────────────────────────────────────────────────
--  다른 서비스에 공개하는 API (Kernel 이름 "Combat")
-- ────────────────────────────────────────────────────────────────────────────
local CombatSvc = {}

-- 어드민 갑옷(adm_chest) 장착 보너스 +120 — OutfitApplier 가 부른다 (index.html:8487)
function CombatSvc.setArmorBonus(player, bonus)
    local st = states[player]
    if not st then return end
    bonus = math.max(0, math.floor((bonus or 0) + 0.5))
    if st.armorBonus == bonus then return end
    local old = st.maxHp
    st.armorBonus = bonus
    st.maxHp = computeMaxHp(st)
    local ch = player.Character
    local humanoid = ch and ch:FindFirstChildOfClass("Humanoid")
    if humanoid and humanoid.Health > 0 then
        humanoid.MaxHealth = st.maxHp
        humanoid.Health = math.clamp(humanoid.Health + (st.maxHp - old), 1, st.maxHp)
    end
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
end

function CombatSvc.getMaxHp(player)
    local st = states[player]
    return st and st.maxHp or PLAYER_CFG.MAX_HP
end

function CombatSvc.getGunLv(player)
    local st = states[player]
    return st and st.gunLv or 0
end

function CombatSvc.setGunLv(player, lv)
    local st = states[player]
    if not st then return end
    st.gunLv = math.max(0, math.floor(lv or 0))
    player:SetAttribute(ATTRS.GunLv, st.gunLv)
    pushWeaponAttributes(player, st)
end

function CombatSvc.getHpLv(player)
    local st = states[player]
    return st and st.hpLv or 0
end

-- 체력 업그레이드 Lv 설정 → 최대 HP +30×Lv (index.html:38136)
function CombatSvc.setHpLv(player, lv)
    local st = states[player]
    if not st then return end
    st.hpLv = math.max(0, math.floor(lv or 0))
    player:SetAttribute(ATTRS.HpLv, st.hpLv)
    st.maxHp = computeMaxHp(st)
    local ch = player.Character
    local humanoid = ch and ch:FindFirstChildOfClass("Humanoid")
    if humanoid and humanoid.Health > 0 then
        humanoid.MaxHealth = st.maxHp
    end
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
end

-- 체력 업그레이드 즉시 회복 +45 (index.html:38137)
function CombatSvc.addMaxHp(player, add, heal)
    local st = states[player]
    if not st then return end
    local ch = player.Character
    local humanoid = ch and ch:FindFirstChildOfClass("Humanoid")
    if humanoid and humanoid.Health > 0 then
        humanoid.MaxHealth = st.maxHp
        humanoid.Health = math.min(st.maxHp, humanoid.Health + (heal or 0))
    end
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
end

-- 탄약을 가득 채운다 (최종 보스전 보급)
function CombatSvc.refill(player)
    local st = states[player]
    local def = st and effDef(st)
    if not def then return end
    st.reloading = false
    st.ammo = def.mag
    player:SetAttribute(ATTRS.Reloading, false)
    pushWeaponAttributes(player, st)
end

-- 새 판(모드 입장) 시작: 인게임 업그레이드·탄약 초기화 + 체력 회복
function CombatSvc.resetRun(player)
    local st = states[player]
    if not st then return end
    st.gunLv = 0
    st.hpLv = 0
    player:SetAttribute(ATTRS.GunLv, 0)
    player:SetAttribute(ATTRS.HpLv, 0)
    st.maxHp = computeMaxHp(st)
    st.reloading = false
    st.nextShotAt = 0
    st.burstLeft = 0
    st.invulnUntil = 0 -- 앞 판의 연출 무적(최종 보스 포효 60초)이 넘어오지 않게
    local def = effDef(st)
    st.ammo = def and def.mag or st.ammo
    local ch = player.Character
    local humanoid = ch and ch:FindFirstChildOfClass("Humanoid")
    if humanoid and humanoid.Health > 0 then
        humanoid.MaxHealth = st.maxHp
        humanoid.Health = st.maxHp
    end
    player:SetAttribute(ATTRS.Reloading, false)
    player:SetAttribute(ATTRS.Hp, st.maxHp)
    player:SetAttribute(ATTRS.MaxHp, st.maxHp)
    pushWeaponAttributes(player, st)
end

function CombatSvc.isInvulnerable(player)
    local st = states[player]
    return st ~= nil and os.clock() < (st.invulnUntil or 0)
end

function CombatSvc.isSafe(player)
    return isSafeZonePlayer(player)
end

function CombatSvc.setInvulnerable(player, seconds)
    local st = states[player]
    if st then st.invulnUntil = os.clock() + (seconds or 0) end
end

-- v7.52 퀄리티 업그레이드 — 슬라이드/공중 판정 (ModeService 의 slideKills · airKills 미션 카운트에 쓰임)
function CombatSvc.isSliding(player)
    local st = states[player]
    return st ~= nil and os.clock() < (st.slideUntil or 0)
end

function CombatSvc.isAirborne(player)
    local ch = player.Character
    local humanoid = ch and ch:FindFirstChildOfClass("Humanoid")
    if not humanoid then return false end
    if humanoid.FloorMaterial == Enum.Material.Air then return true end
    local state = humanoid:GetState()
    return state == Enum.HumanoidStateType.Jumping or state == Enum.HumanoidStateType.Freefall
end

-- 프리셋 불러오기 등으로 프로필 장착 무기가 바뀌었을 때 실제 상태(탄창·속성·연출)에 반영
function CombatSvc.forceEquip(player, weaponId)
    local st = states[player]
    if not st or not Weapons.get(weaponId) then return false end
    local allowed, _, trial = canEquipWeapon(player, st, weaponId)
    if not allowed then return false end
    if trial then st.ownWeapon = st.ownWeapon or st.weaponId else st.ownWeapon = nil end
    st.weaponId = weaponId
    local def = effDef(st)
    st.ammo = def and def.mag or st.ammo
    st.reloading = false
    st.burstLeft = 0
    st.nextShotAt = 0
    player:SetAttribute(ATTRS.Reloading, false)
    pushWeaponAttributes(player, st)
    evFireResult:FireClient(player, { ok = true, action = "equip", weaponId = weaponId, ammo = st.ammo })
    return true
end

Kernel.provide("Combat", CombatSvc)

-- 서버 시작 로그 (출력 창에서 확인용)
print(string.format("[CombatService] 준비 완료 — 무기 %d종 · 인형 %d개 · 과녁 %d개 · 어드민 UserId %s 등록됨",
    Weapons.COUNT, #dummies, #targets, tostring(GameConfig.ADMIN_USER_IDS[406246487] and "406246487" or "(없음)")))
