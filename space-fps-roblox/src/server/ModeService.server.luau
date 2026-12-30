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
--    · 1·2·3부 마지막 보스의 페이즈 2 전용 공격 15종과 최종 보스 7종은 BossPhase2 · BossPatterns 가 맡는다
--    · 최종 보스: 전용 공격 7종 · 변신·포효·발판 등반·연타 처형은 FinalBoss 모듈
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
local StoryData = require(Shared:WaitForChild("StoryData"))
local ShopBM = require(Shared:WaitForChild("ShopBM"))
local Remotes = require(Shared:WaitForChild("Remotes"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))
local EnemyModels = require(script.Parent:WaitForChild("EnemyModels"))
local BossPhase2 = require(script.Parent:WaitForChild("BossPhase2"))
local FinalBoss = require(script.Parent:WaitForChild("FinalBoss"))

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
local evVfx = remoteFolder:WaitForChild(Remotes.VFX)
local evModeCounts = remoteFolder:WaitForChild(Remotes.ModeCounts)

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

-- One Died connection per humanoid. Connecting on every mode start piled up closures that kept old sessions alive.
local diedHooks = {} -- [Player] = { hum = Humanoid, conn = RBXScriptConnection }
local function hookDied(player, humanoid)
    local cur = diedHooks[player]
    if cur and cur.hum == humanoid then return end
    if cur then cur.conn:Disconnect() end
    diedHooks[player] = {
        hum = humanoid,
        conn = humanoid.Died:Connect(function()
            local sess = sessions[player]
            if sess then onPlayerDied(sess) end
        end),
    }
end

-- ── 엔티티 생성 ───────────────────────────────────────────────────────────────
local function tagOf(kind)
    if kind == "bot" then return TAGS.Bot end
    if kind == "ally" then return TAGS.Ally end
    return TAGS.Monster
end

-- ── 엔티티 3D 실루엣 (v7.52 퀄리티 업그레이드) ──────────────────────────────────
--  몸통(body) · 머리(head) + 빛나는 눈 2개 · 가슴 코어 · 유형별 파츠
--  (브루트=어깨·장갑, 거너=포탑·가방, 스토커=블레이드, 스피터=독주머니, 디토네이터=폭탄 코어·가시,
--   드론=날개·로터, 봇/동료=바이저·안테나, 스카우트=후드, 보스=왕관·흉갑·뿔·최종보스 오버로드 코어)
--  ※ 피격 판정은 기존처럼 Body/Head 부품만 (`entityByPart`). 나머지 장식 파츠는 CanQuery=false (총알이 통과).
local WHITE = Color3.new(1, 1, 1)

local function silhouetteKind(rec)
    if rec.boss then return "boss" end
    if rec.kind == "bot" then return "bot" end
    if rec.kind == "ally" then return "ally" end
    return rec.etype or "scout"
end

-- 장식 파츠는 몸(또는 팔다리의 첫 파츠)에 용접한다 → 서버가 매번 옮기고 전송하는 부품은 몸·머리·팔다리 4개뿐
local function scaledCF(rec, cf)
    return CFrame.new(cf.Position * rec.scale * S) * cf.Rotation
end
local function relinkExtras(rec)
    for _, ex in ipairs(rec.extras) do
        if ex.weld then
            local origin = ex.lead and scaledCF(rec, ex.lead.localCF) or CFrame.new(0, (rec.bodyCY or 0.9) * rec.scale * S, 0)
            ex.weld.C0 = origin:Inverse() * scaledCF(rec, ex.localCF)
        end
    end
end

-- shape: box · ball · cyl(가로축) · vcyl(세로 원기둥) · ell(타원체) · wedge(쐐기)
-- lead: nil = 몸에 용접 · false = 따로 움직이는 파츠(팔다리 기준) · extras 항목 = 그 파츠에 용접
local function makeExtraPart(rec, name, shape, sizeM, posM, rotDeg, hexColor, material, lead)
    local p = Instance.new(shape == "wedge" and "WedgePart" or "Part")
    p.Name = name
    p.Anchored = true
    p.CanCollide = false
    p.CanTouch = false
    p.CanQuery = false
    p.CastShadow = false
    p.Material = material or Enum.Material.SmoothPlastic
    local sc = rec.scale * S
    if shape == "ball" then
        p.Shape = Enum.PartType.Ball
        p.Size = Vector3.new(sizeM[1], sizeM[1], sizeM[1]) * sc
    elseif shape == "cyl" then
        p.Shape = Enum.PartType.Cylinder
        p.Size = Vector3.new(sizeM[1], sizeM[2], sizeM[2]) * sc
    else
        p.Size = Vector3.new(sizeM[1], sizeM[2], sizeM[3]) * sc
        if shape == "vcyl" then
            Instance.new("CylinderMesh").Parent = p
        elseif shape == "ell" then
            local mesh = Instance.new("SpecialMesh")
            mesh.MeshType = Enum.MeshType.Sphere
            mesh.Parent = p
        end
    end
    p.Color = typeof(hexColor) == "Color3" and hexColor or C3(hexColor)
    p.Parent = entitiesFolder
    local rot = rotDeg or {}
    -- 미터 단위 로컬 CFrame — placeEntity 에서 rec.pos · yaw · scale 을 곱해 배치한다
    local localCF = CFrame.new(posM[1], posM[2], posM[3])
        * CFrame.Angles(math.rad(rot[1] or 0), math.rad(rot[2] or 0), math.rad(rot[3] or 0))
    local ex = { part = p, localCF = localCF, color = p.Color, name = name, lead = lead or nil }
    if lead ~= false then
        p.Anchored = false
        p.Massless = true
        local weld = Instance.new("Weld")
        weld.Part0 = lead and lead.part or rec.body
        weld.Part1 = p
        weld.Parent = p
        ex.weld = weld
    end
    rec.extras[#rec.extras + 1] = ex
    rec.parts[#rec.parts + 1] = p -- destroyEntity 가 같이 정리
    return p
end

-- 유형별 실루엣 파츠 조립 (모양은 EnemyModels 모듈)
local function buildSilhouette(rec)
    if rec.kind == "target" then return end -- 사격장 과녁은 기존 원판/구체 그대로
    EnemyModels.build(rec, silhouetteKind(rec), makeExtraPart)
    rec.basePartColors = { body = rec.body.Color, head = rec.head.Color }
    relinkExtras(rec)
end

-- 페이즈 2 변신: 최종 보스는 새 몸으로 갈아입고, 1·2·3부 마지막 보스는 지금 모습에 파츠를 더한다
local function transformBoss(rec)
    if rec.final then
        for _, ex in ipairs(rec.extras) do ex.part:Destroy() end
        rec.extras = {}
        rec.parts = { rec.body, rec.head }
        EnemyModels.finalForm(rec, makeExtraPart)
    else
        EnemyModels.phase2(rec, rec.p2camp or 0, makeExtraPart)
    end
    relinkExtras(rec)
end

-- 겉모습 전체를 보이거나 감춘다 (봇 쓰러짐 · 부활). 파츠마다 원래 투명도로 되돌린다
local function showEntity(rec, on)
    rec.body.Transparency = on and (rec.bodyT or 0) or 1
    rec.head.Transparency = on and (rec.headT or 0) or 1
    rec.body.CanQuery = on
    rec.head.CanQuery = on
    for _, ex in ipairs(rec.extras) do
        ex.part.Transparency = on and (ex.baseT or 0) or 1
        for _, fx in ipairs(ex.fx or {}) do fx.Enabled = on end
    end
end

-- Small HP bar above the head; hidden until the enemy has taken damage
local function buildHpBar(rec)
    local gui = Instance.new("BillboardGui")
    gui.Name = "HpBar"
    gui.Size = UDim2.fromScale(rec.boss and 4.5 or 2, rec.boss and 0.34 or 0.2)
    gui.StudsOffsetWorldSpace = Vector3.new(0, rec.headR * rec.scale * S + 0.8, 0)
    gui.MaxDistance = rec.boss and 130 or 90
    gui.LightInfluence = 0
    gui.Enabled = false
    local bg = Instance.new("Frame")
    bg.Size = UDim2.fromScale(1, 1)
    bg.BackgroundColor3 = Color3.fromRGB(12, 16, 24)
    bg.BackgroundTransparency = 0.25
    bg.BorderSizePixel = 0
    bg.Parent = gui
    local round = Instance.new("UICorner")
    round.CornerRadius = UDim.new(0.5, 0)
    round.Parent = bg
    local fill = Instance.new("Frame")
    fill.Name = "Fill"
    fill.Size = UDim2.fromScale(1, 1)
    fill.BackgroundColor3 = rec.kind == "ally" and Color3.fromRGB(77, 255, 158) or Color3.fromRGB(255, 82, 96)
    fill.BorderSizePixel = 0
    fill.Parent = bg
    round:Clone().Parent = fill
    gui.Parent = rec.head
    rec.hpGui, rec.hpFill = gui, fill
end
local function updateHpBar(rec)
    if not rec.hpGui then return end
    local k = math.clamp(rec.hp / math.max(1, rec.maxHp), 0, 1)
    rec.hpFill.Size = UDim2.fromScale(k, 1)
    rec.hpGui.Enabled = k > 0 and k < 1
end

-- 피격 시 흰색 플래시 (0.07초) — 파츠 색을 잠시 흰색으로
local function flashEntity(rec)
    if rec.kind == "target" then return end
    updateHpBar(rec)
    rec.flashToken = (rec.flashToken or 0) + 1
    local token = rec.flashToken
    local function apply(on)
        rec.body.Color = on and WHITE or ((rec.basePartColors and rec.basePartColors.body) or C3(rec.color))
        rec.head.Color = on and WHITE or ((rec.basePartColors and rec.basePartColors.head) or C3(rec.glow or rec.color))
        for i = 1, #rec.extras do
            local ex = rec.extras[i]
            if ex.flash then ex.part.Color = on and WHITE or ex.color end -- 큰 장갑판만 번쩍인다
        end
    end
    rec.flashing = true
    apply(true)
    task.delay(0.07, function()
        if rec.destroyed then return end
        if rec.flashToken == token then
            rec.flashing = false
            apply(false)
        end
    end)
end

local function createEntity(sess, kind, etype, posM, opts)
    opts = opts or {}
    nextEntityId += 1
    local rec = {
        id = nextEntityId, kind = kind, etype = etype, owner = sess,
        alive = true, parts = {}, extras = {}, pos = Vector3.new(posM.x * S, 0, posM.z * S),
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
        burnUntil = 0, burnDps = 0, burnNextTick = 0, burnOwner = nil, burnFx = nil,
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
    if kind ~= "target" then
        -- Hitbox stops just below the head; it used to cover the head, so headshots rarely registered
        rec.bodyH = math.max(0.6, rec.headHeight - rec.headR * 0.9 - 0.05)
        rec.bodyCY = 0.05 + rec.bodyH / 2
        rec.bodyT = 1
        rec.body.Size = Vector3.new(rec.radius * 1.9, rec.bodyH, rec.radius * 1.3) * rec.scale * S
        rec.body.Transparency = 1
        rec.body.CastShadow = false
    end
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
    if kind ~= "target" then buildHpBar(rec) end
    buildSilhouette(rec) -- 입체 실루엣 파츠 (눈·코어·어깨·왕관 …)

    allEntities[#allEntities + 1] = rec
    entities[rec] = true

    ModeService.placeEntity(rec)
    return rec
end

function ModeService.placeEntity(rec)
    local sc = rec.scale * S
    local now = os.clock() + rec.phaseT
    local bob = rec.bob and (1 + math.sin(now * 2.6)) * rec.bob * sc or 0 -- 떠다니는 적은 위아래로 둥실
    local base = CFrame.new(rec.pos.X, rec.pos.Y + bob, rec.pos.Z) * CFrame.Angles(0, rec.yaw, 0)
    rec.body.CFrame = base * CFrame.new(0, (rec.bodyCY or 0.9) * sc, 0)
    -- walk cycle: phase advances with distance travelled, amplitude eases in and out
    local moved = rec.lastPos and (Vector3.new(rec.pos.X, 0, rec.pos.Z) - rec.lastPos).Magnitude or 0
    rec.lastPos = Vector3.new(rec.pos.X, 0, rec.pos.Z)
    rec.gait = (rec.gait or 0) + ((moved > 0.005 and 1 or 0) - (rec.gait or 0)) * 0.2
    rec.walk = (rec.walk or 0) + moved / (0.45 * sc)
    rec.head.CFrame = base * CFrame.new(0, rec.headHeight * sc, (rec.headZ or 0) * sc)
    for i = 1, #rec.extras do
        local ex = rec.extras[i]
        if not ex.weld then -- 용접한 파츠는 몸·팔다리를 따라간다
            local out = base * scaledCF(rec, ex.localCF)
            if ex.swing then
                local up = ex.pivot * sc
                local a = math.sin(rec.walk + (ex.phaseOff or 0)) * 0.65 * rec.gait * ex.swing
                out = out * CFrame.new(0, up, 0) * CFrame.Angles(a, 0, 0) * CFrame.new(0, -up, 0)
            elseif ex.spin then -- 로터 · 자이로 · 궤도 고리
                out *= CFrame.Angles(0, now * ex.spin, 0)
            elseif ex.spinZ then -- 드릴
                out *= CFrame.Angles(0, 0, now * ex.spinZ)
            elseif ex.sway then -- 꼬리
                out *= CFrame.Angles(0, math.sin(now * (ex.swayRate or 3)) * ex.sway, 0)
            elseif ex.idle then -- 촉수
                out *= CFrame.Angles(math.sin(now * 2.2 + ex.phaseOff) * ex.idle, 0, math.cos(now * 1.7 + ex.phaseOff) * ex.idle)
            end
            ex.part.CFrame = out
        end
    end
end

local function destroyEntity(rec)
    if rec.destroyed then return end
    rec.destroyed = true
    if rec.p2s then BossPhase2.clear(rec.owner, rec) end -- 남은 장판도 함께 지운다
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
    local ppos = playerPos(sess.player)
    if arena.spawns and #arena.spawns > 0 then -- 원본 맵: 정해진 14자리 중 플레이어에게서 떨어진 곳
        local far, pool = nil, {}
        for _, p in ipairs(arena.spawns) do
            local d = ppos and flatDist(Vector3.new(p.x * S, 0, p.z * S), ppos) / S or 99
            if d >= (minDistFromPlayer or 12) then pool[#pool + 1] = p end
            if not far or d > far.d then far = { d = d, p = p } end
        end
        return #pool > 0 and pool[math.random(#pool)] or far.p
    end
    local c = Vector3.new(arena.cx * S, 0, arena.cz * S)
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

-- 과녁 모양 (원본 buildTarget): 청록 고리 · 분홍 고리 · 노란 중심. 겹친 원판의 두께를 달리해 앞뒤 어디서나 고리로 보인다
local function buildTargetRings(rec, scale)
    rec.rings = {}
    for i, d in ipairs({ { 0.61, 0x38E8FF, true }, { 0.51, 0x081826 }, { 0.345, 0xFF3D7F, true }, { 0.275, 0x081826 }, { 0.1, 0xFFE6A3, true } }) do
        local p = Instance.new("Part")
        p.Name = "TargetRing"
        p.Shape = Enum.PartType.Cylinder
        p.Size = Vector3.new(0.05 + i * 0.02, d[1] * 2 * scale, d[1] * 2 * scale) * S
        p.Material = d[3] and Enum.Material.Neon or Enum.Material.SmoothPlastic
        p.Color = C3(d[2])
        p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = true, false, false, false, false
        p.Parent = rec.body
        rec.rings[i] = { part = p, alpha = 0 }
    end
end

-- 사격장 과녁 자리: 북쪽 띠에서 벽과 겹치지 않는 곳. 돌려주는 값 = x, z, 과녁 높이 (발판 위에 있으면 그만큼 올린다)
local function targetSpot(arena)
    if arena.targets and #arena.targets > 0 then -- 원본 맵: 정해진 자리 중 비어 있는 곳
        local free = {}
        for _, p in ipairs(arena.targets) do
            local used = false
            for _, o in ipairs(allEntities) do
                if o.kind == "target" and o.alive and o.owner.arena == arena and math.abs(o.homeX - p.x) + math.abs(o.homeZ - p.z) < 0.5 then used = true; break end
            end
            if not used then free[#free + 1] = p end
        end
        local p = #free > 0 and free[math.random(#free)] or arena.targets[math.random(#arena.targets)]
        return p.x, p.z, (p.y or 0) + 1.15 + math.random() * (p.room or 2.2)
    end
    local x, z
    for _ = 1, 20 do
        x = arena.cx + (math.random() * 2 - 1) * (arena.halfX - 6)
        z = arena.cz - (arena.halfZ - 6) + math.random() * 10
        if not arena.nav or arena.nav:clear(x, z, 0.9) then break end
    end
    return x, z, 1.15 + math.random() * 2.2
end

local function spawnMonster(sess, etype, at) -- at = { x, z } (m) · 없으면 플레이어에게서 떨어진 곳
    local t = Modes.enemy(etype)
    local diff = Modes.diff(sess.diff)
    local wave = math.max(1, sess.wave or 1)
    local sp = at or arenaSpawnPoint(sess, 12, sess.arena.spawnRing)
    local hpScale = (1 + math.max(0, wave - 1) * 0.16) * diff.hp
    local rec = createEntity(sess, "monster", etype, sp, {
        hp = t.hp * hpScale, dmg = t.dmg * diff.dmg, speed = t.speed * diff.speed * (1 + math.max(0, wave - 1) * 0.012),
        radius = t.radius, hitY = t.hitY, headHeight = t.headHeight, headR = t.headR,
        range = t.range or 2.2, atkCd = t.atkCd or 1.2, attackT = 0.5 + math.random() * 0.8,
        ranged = t.ranged == true, flying = t.flying == true, hover = t.hover or 1.9, explode = t.explode,
        color = t.color, glow = t.glow, name = etype,
    })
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
    if sess.base ~= "story" then hp *= Modes.BOSS_HP_K.other end
    if sess.base == "story" and not final then
        local nerf = StoryData.bossNerf(sess.pIdx)
        hp = math.max(1, math.floor(hp * nerf.hp * (nerf == StoryData.BOSS_NERF_FINAL and Modes.BOSS_HP_K.storyLast or Modes.BOSS_HP_K.story) + 0.5))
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
    if p2 then rec.p2camp = StoryData.planet(sess.pIdx).camp end
    rec.specialCd = 5.5
    sess.boss = rec
    local radio = sess.pIdx and StoryData.planet(sess.pIdx) and StoryData.planet(sess.pIdx).radio
    evModeEvent:FireClient(sess.player, {
        kind = "cine", kick = final and "최종 보스" or "보스 등장", title = tostring(rec.name),
        line = radio and radio.bossKo and radio.bossKo[#radio.bossKo] or "", color = rec.color, duration = 3,
    })
    return rec
end

-- ── 플레이어 피해 ─────────────────────────────────────────────────────────────
local function damagePlayerFromMonster(sess, amount, fromName)
    if not sessionAlive(sess) or sess.base == "tutorial" then return end -- 튜토리얼은 다치지 않는다 (원본 G.god)
    local player = sess.player
    if Combat.isSafe and Combat.isSafe(player) then return end -- safe zones: no monster damage either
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

-- 페이즈 2 전용 공격(BossPhase2)이 쓰는 함수
BossPhase2.api.root = playerRoot
BossPhase2.api.send = function(sess, ev)
    if sess.player.Parent then evModeEvent:FireClient(sess.player, ev) end
end
BossPhase2.api.hurt = function(sess, dmg, rec) damagePlayerFromMonster(sess, dmg, rec.name) end
BossPhase2.api.summon = function(sess, etype, x, z, limit)
    local n = 0
    for _, o in ipairs(allEntities) do
        if o.owner == sess and o.alive and o.kind == "monster" then n += 1 end
    end
    if n >= limit then return false end
    spawnMonster(sess, etype, { x = x, z = z })
    return true
end
do
    local rp = RaycastParams.new()
    rp.FilterType = Enum.RaycastFilterType.Exclude
    rp.RespectCanCollide = true
    -- 최종 보스가 부르는 맵 보스 (원본 finalSummonBoss). 둘까지. 처치해도 스테이지는 끝나지 않는다
    local POOL = { "neon", "yard", "core", "castle", "desert", "snow", "rooftop" }
    BossPhase2.api.summonBoss = function(sess, x, z)
        local n = 0
        for _, o in ipairs(allEntities) do
            if o.owner == sess and o.alive and o.summoned then n += 1 end
        end
        if n >= 2 then return nil end
        local theme, diff = Modes.bossForMap(POOL[math.random(#POOL)]), Modes.diff(sess.diff)
        local rec = createEntity(sess, "boss", "boss", { x = x, z = z }, {
            hp = 470 * (1 + ((sess.stage or 1) - 1) * 0.04), dmg = 14 * diff.dmg, speed = 2.2 * diff.speed,
            radius = 1.62, hitY = 3.0, headHeight = 4.9, headR = 0.6, range = 20, atkCd = 2.6, attackT = 2.6, ranged = true, boss = true,
            pattern = theme.pattern == "summon" and "slam" or theme.pattern, -- 부하가 부하를 또 부르지 않게
            theme = theme, scale = 1.25, color = theme.accent, glow = theme.glow, name = theme.ko,
        })
        rec.summoned = true
        rec.specialCd = 6
        return theme.ko
    end
    BossPhase2.api.heal = function(sess) -- 메디킷: 최대 체력의 36% (48까지)
        local _, hum = playerRoot(sess.player)
        if not hum or hum.Health <= 0 or hum.Health >= hum.MaxHealth then return false end
        local n = math.floor(math.min(hum.MaxHealth * 0.36, 48) + 0.5)
        hum.Health = math.min(hum.MaxHealth, hum.Health + n)
        toast(sess.player, "메디킷 · HP +" .. n, "good")
        return true
    end
    BossPhase2.api.rayParams = function(sess) -- 탄을 막는 것은 맵뿐
        rp.FilterDescendantsInstances = { entitiesFolder, sess.player.Character }
        return rp
    end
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
    local canReward = sess.base ~= "practice" and sess.base ~= "range" and sess.base ~= "tutorial"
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
        -- v7.52 퀄리티 업그레이드: 슬라이드/공중 처치 미션 카운트를 실제 상태와 정확히 연동
        if Combat.isSliding and Combat.isSliding(player) then
            Economy.bumpQuest(player, "slideKills", 1)
        end
        if Combat.isAirborne and Combat.isAirborne(player) then
            Economy.bumpQuest(player, "airKills", 1)
        end
        local st = Data.get(player).stats
        if st then
            st.kills = (st.kills or 0) + 1
            if isBoss then st.bossKills = (st.bossKills or 0) + 1 end
        end
        sess.score += (isBoss and 1200 or 100) + wave * 10
    end
    -- damageEntity already sent the kill confirmation; a second one doubled the combo counter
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
        -- v7.52: PvE 부활 대기 상태 (허용 모드: ai · survival_solo · survival_coop · story / 차단: battle · lot_public · lot_private · range)
        dead = sess.state == "dead",
        canRevive = sess.state == "dead" and ShopBM.canReviveInMode(sess.modeId) == true,
        revivePrice = ShopBM.REVIVE_PRICE_ROBUX,
        reviveProductId = (ShopBM.getProduct(ShopBM.REVIVE_KEY) or {}).productId or 0,
        revives = sess.revives or 0,
        botFill = sess.botFill, -- [다시 하기] 에서 봇 동료를 그대로 데려간다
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

-- ── 보스 공격 텔레그래프 (바닥 경고 링 · 레이저 예고) — TweenService 로 채워진다 ─────────
local function spawnTelegraphRing(centerPos, radiusStuds, duration, color)
    local fill = Instance.new("Part")
    fill.Name = "SF_TelegraphRing"
    fill.Anchored = true
    fill.CanCollide = false
    fill.CanQuery = false
    fill.CanTouch = false
    fill.CastShadow = false
    fill.Shape = Enum.PartType.Cylinder
    fill.Material = Enum.Material.Neon
    fill.Color = color
    fill.Transparency = 0.4
    fill.Size = Vector3.new(0.16, 1.5, 1.5)
    fill.CFrame = CFrame.new(centerPos.X, 0.16, centerPos.Z) * CFrame.Angles(0, 0, math.rad(90))
    fill.Parent = entitiesFolder

    local rim = Instance.new("Part")
    rim.Name = "SF_TelegraphRim"
    rim.Anchored = true
    rim.CanCollide = false
    rim.CanQuery = false
    rim.CanTouch = false
    rim.CastShadow = false
    rim.Shape = Enum.PartType.Cylinder
    rim.Material = Enum.Material.Neon
    rim.Color = color
    rim.Transparency = 0.15
    rim.Size = Vector3.new(0.2, radiusStuds * 2 + 0.7, radiusStuds * 2 + 0.7)
    rim.CFrame = CFrame.new(centerPos.X, 0.11, centerPos.Z) * CFrame.Angles(0, 0, math.rad(90))
    rim.Parent = entitiesFolder

    -- 채워지는 경고 판 (TweenService: 작은 점 → 공격 범위 전체로 점점 차오름)
    local info = TweenInfo.new(math.max(0.1, duration), Enum.EasingStyle.Linear, Enum.EasingDirection.In)
    local tween = TweenService:Create(fill, info, { Size = Vector3.new(0.16, radiusStuds * 2, radiusStuds * 2) })
    tween:Play()
    task.delay(duration + 0.14, function()
        if fill.Parent then fill:Destroy() end
        if rim.Parent then rim:Destroy() end
    end)
end

local function spawnTelegraphLaser(originPos, dir, lengthStuds, widthStuds, duration, color)
    local flat = Vector3.new(dir.X, 0, dir.Z)
    if flat.Magnitude < 0.01 then flat = Vector3.new(0, 0, -1) end
    flat = flat.Unit
    local startPos = Vector3.new(originPos.X, 0.18, originPos.Z) + flat * 1.0
    local center = Vector3.new(originPos.X, 0.18, originPos.Z) + flat * (lengthStuds * 0.5)
    local rot = CFrame.lookAt(center, center + flat).Rotation
    local beam = Instance.new("Part")
    beam.Name = "SF_TelegraphLaser"
    beam.Anchored = true
    beam.CanCollide = false
    beam.CanQuery = false
    beam.CanTouch = false
    beam.CastShadow = false
    beam.Material = Enum.Material.Neon
    beam.Color = color
    beam.Transparency = 0.35
    beam.Size = Vector3.new(widthStuds, 0.14, 2)
    beam.CFrame = CFrame.new(startPos) * rot
    beam.Parent = entitiesFolder
    -- 레이저 길이가 점점 뻗어 나가며 예고 (TweenService)
    local info = TweenInfo.new(math.max(0.1, duration), Enum.EasingStyle.Linear, Enum.EasingDirection.In)
    local tween = TweenService:Create(beam, info, {
        Size = Vector3.new(widthStuds, 0.14, lengthStuds),
        CFrame = CFrame.new(center) * rot,
    })
    tween:Play()
    task.delay(duration + 0.14, function()
        if beam.Parent then beam:Destroy() end
    end)
end

-- 2페이즈 오라 — 번개·불꽃 파티클 + 붉은 PointLight (최종 보스 2페이즈에서 강화)
local function enablePhase2Aura(rec)
    if rec.aura or not rec.body or not rec.head then return end
    rec.aura = true
    local glowHex = rec.final and 0xff3d2e or 0xff2d55
    local em = Instance.new("ParticleEmitter")
    em.Name = "Phase2Aura"
    em.Rate = 44
    em.Lifetime = NumberRange.new(0.45, 0.95)
    em.Speed = NumberRange.new(2.2, 4.6)
    em.SpreadAngle = Vector2.new(180, 180)
    em.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.8 * rec.scale), NumberSequenceKeypoint.new(1, 0) })
    em.Color = ColorSequence.new(C3(glowHex), C3(0x38e8ff))
    em.LightEmission = 0.9
    em.LightInfluence = 0
    em.Acceleration = Vector3.new(0, 4, 0)
    em.Parent = rec.body
    local sparks = Instance.new("ParticleEmitter")
    sparks.Name = "Phase2Sparks"
    sparks.Rate = 20
    sparks.Lifetime = NumberRange.new(0.2, 0.45)
    sparks.Speed = NumberRange.new(5, 9)
    sparks.SpreadAngle = Vector2.new(180, 180)
    sparks.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, 0) })
    sparks.Color = ColorSequence.new(C3(0xfff2b0))
    sparks.LightEmission = 1
    sparks.LightInfluence = 0
    sparks.Parent = rec.head
    local light = Instance.new("PointLight")
    light.Name = "Phase2Light"
    light.Color = C3(glowHex)
    light.Brightness = 1.1 -- 밝은 갑옷이 하얗게 타지 않게
    light.Range = 26 * rec.scale
    light.Shadows = false
    light.Parent = rec.body
    rec.auraFx = { em, sparks, light }
end

-- 보스 특수 패턴 — 모든 범위 공격은 바닥 경고(텔레그래프) 뒤에 피해가 들어온다 (피할 수 있다)
local function bossSpecial(sess, rec)
    local player = sess.player
    local ppos = playerPos(player)
    if not ppos then return end
    local bpos = rec.pos
    local d = flatDist(ppos, bpos) / S
    local pat = rec.pattern
    local warnColor = C3(0xff3344)
    local COM = GameConfig.COMBAT

    if pat == "slam" or pat == "shadow" then
        local center = Vector3.new(ppos.X, 0, ppos.Z)
        local radiusM = 7
        spawnTelegraphRing(center, radiusM * S, 0.85, warnColor)
        rec.specialCd = 7
        task.delay(0.85, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if cur and flatDist(cur, center) <= radiusM * S then
                damagePlayerFromMonster(sess, rec.dmg * 0.9, rec.name)
            end
        end)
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
        local dir = Vector3.new(ppos.X - bpos.X, 0, ppos.Z - bpos.Z)
        if dir.Magnitude < 0.01 then dir = Vector3.new(0, 0, -1) end
        dir = dir.Unit
        local lenM, widthM = 13, 5.4
        spawnTelegraphLaser(bpos, dir, lenM * S, widthM * S, 0.95, warnColor)
        rec.specialCd = 8
        task.delay(0.95, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if not cur then return end
            local rel = Vector3.new(cur.X - bpos.X, 0, cur.Z - bpos.Z)
            local along = rel:Dot(dir)
            local lateral = math.abs(rel:Cross(dir).Y)
            if along >= -0.5 * S and along <= lenM * S and lateral <= (widthM * 0.5) * S then
                damagePlayerFromMonster(sess, rec.dmg * 0.85, rec.name)
            end
        end)
    elseif pat == "blink" then
        local a = math.random() * math.pi * 2
        rec.pos = Vector3.new(ppos.X + math.cos(a) * 9 * S, 0, ppos.Z + math.sin(a) * 9 * S)
        ModeService.placeEntity(rec)
        spawnTelegraphRing(rec.pos, 4.5 * S, 0.55, warnColor)
        rec.specialCd = 7
        task.delay(0.55, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if cur and flatDist(cur, rec.pos) <= 4.5 * S then
                damagePlayerFromMonster(sess, rec.dmg * 0.5, rec.name)
            end
        end)
    elseif pat == "pull" then
        local center = Vector3.new(bpos.X, 0, bpos.Z)
        local radiusM = 18
        spawnTelegraphRing(center, radiusM * S, 0.8, warnColor)
        rec.specialCd = 8
        task.delay(0.8, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if not cur or flatDist(cur, center) > radiusM * S then return end
            local root = playerRoot(player)
            if root then
                local pullDir = center - cur
                pullDir = Vector3.new(pullDir.X, 0, pullDir.Z)
                if pullDir.Magnitude > 0.1 then
                    pullDir = pullDir.Unit
                    local target = cur + pullDir * 4 * S
                    root.CFrame = CFrame.new(target.X, root.Position.Y, target.Z) * root.CFrame.Rotation
                end
            end
            damagePlayerFromMonster(sess, rec.dmg * 0.35, rec.name)
        end)
    elseif pat == "dive" then
        local dir = Vector3.new(ppos.X - bpos.X, 0, ppos.Z - bpos.Z)
        if dir.Magnitude < 0.01 then dir = Vector3.new(0, 0, -1) end
        dir = dir.Unit
        local landPos = bpos + dir * math.min(d * S * 0.9, 14 * S)
        landPos = Vector3.new(landPos.X, 0, landPos.Z)
        spawnTelegraphRing(landPos, 6 * S, 0.75, warnColor)
        rec.specialCd = 7.5
        task.delay(0.75, function()
            if not sessionAlive(sess) or not rec.alive then return end
            rec.pos = landPos -- 착지
            ModeService.placeEntity(rec)
            local cur = playerPos(player)
            if cur and flatDist(cur, landPos) <= 6 * S then
                damagePlayerFromMonster(sess, rec.dmg * 1.1, rec.name)
            end
        end)
    elseif pat == "sandstorm" then
        local center = Vector3.new(ppos.X, 0, ppos.Z)
        local radiusM = 9
        spawnTelegraphRing(center, radiusM * S, 0.9, warnColor)
        rec.specialCd = 8
        task.delay(0.9, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if cur and flatDist(cur, center) <= radiusM * S then
                damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name)
            end
        end)
    else
        local center = Vector3.new(ppos.X, 0, ppos.Z)
        spawnTelegraphRing(center, 5.5 * S, 0.7, warnColor)
        rec.specialCd = 7
        task.delay(0.7, function()
            if not sessionAlive(sess) or not rec.alive then return end
            local cur = playerPos(player)
            if cur and flatDist(cur, center) <= 5.5 * S then
                damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name)
            end
        end)
    end
    -- 최종 보스 2페이즈: 공격 템포 상승분 반영은 specialCd 에 이미 포함
    if COM == nil then return end
end

-- ── 화염 지속(Burn DoT) · 아크 연쇄(Chain Lightning) — CombatService 가 호출 ─────────
local function attachBurnFx(rec)
    if rec.burnFx or not rec.body or not rec.head then return end
    local em = Instance.new("ParticleEmitter")
    em.Name = "BurnFx"
    em.Rate = 28
    em.Lifetime = NumberRange.new(0.35, 0.7)
    em.Speed = NumberRange.new(1.8, 3.4)
    em.SpreadAngle = Vector2.new(20, 20)
    em.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7 * rec.scale), NumberSequenceKeypoint.new(1, 0) })
    em.Color = ColorSequence.new(Color3.fromRGB(255, 180, 70), Color3.fromRGB(255, 70, 30))
    em.LightEmission = 0.85
    em.LightInfluence = 0
    em.Acceleration = Vector3.new(0, 5, 0)
    em.Parent = rec.body
    local light = Instance.new("PointLight")
    light.Name = "BurnLight"
    light.Color = Color3.fromRGB(255, 140, 60)
    light.Brightness = 1.5
    light.Range = 12 * rec.scale
    light.Shadows = false
    light.Parent = rec.head
    rec.burnFx = { em, light }
end

local function detachBurnFx(rec)
    if not rec.burnFx then return end
    for _, inst in ipairs(rec.burnFx) do
        if inst.Parent then inst:Destroy() end
    end
    rec.burnFx = nil
end

-- 화염 지속 피해 — 적 머리/몸에 불꽃 파티클 + 0.5초마다 ticks (updateEntity 에서 처리)
function ModeService.applyBurn(sender, rec, dps, seconds)
    if not rec or not rec.alive then return end
    if rec.kind ~= "monster" and rec.kind ~= "boss" then return end
    local sess = rec.owner
    if not sess or sess.player ~= sender then return end
    rec.burnUntil = math.max(rec.burnUntil or 0, os.clock() + (seconds or GameConfig.COMBAT.BURN_SECONDS))
    rec.burnDps = math.max(rec.burnDps or 0, dps or GameConfig.COMBAT.BURN_DPS)
    rec.burnOwner = sender
    attachBurnFx(rec)
end

-- 번개 Beam 한 줄 (서버 파츠 + Beam — 모든 클라이언트에 보인다)
local function spawnChainBeam(fromPos, toPos, color, life)
    life = life or 0.2
    local a = Instance.new("Part")
    a.Name = "SF_ChainA"
    a.Anchored = true
    a.CanCollide = false
    a.CanQuery = false
    a.CanTouch = false
    a.CastShadow = false
    a.Transparency = 1
    a.Size = Vector3.new(0.2, 0.2, 0.2)
    a.CFrame = CFrame.new(fromPos)
    a.Parent = entitiesFolder
    local b = Instance.new("Part")
    b.Name = "SF_ChainB"
    b.Anchored = true
    b.CanCollide = false
    b.CanQuery = false
    b.CanTouch = false
    b.CastShadow = false
    b.Transparency = 1
    b.Size = Vector3.new(0.2, 0.2, 0.2)
    b.CFrame = CFrame.new(toPos)
    b.Parent = entitiesFolder
    local a0 = Instance.new("Attachment")
    a0.Parent = a
    local a1 = Instance.new("Attachment")
    a1.Parent = b
    local beam = Instance.new("Beam")
    beam.Name = "ChainBeam"
    beam.Attachment0 = a0
    beam.Attachment1 = a1
    beam.Color = ColorSequence.new(color)
    beam.LightEmission = 1
    beam.LightInfluence = 0
    beam.Width0 = 0.55
    beam.Width1 = 0.55
    beam.Segments = 8
    beam.CurveSize0 = math.random(-5, 5)
    beam.CurveSize1 = math.random(-5, 5)
    beam.FaceCamera = true
    beam.Transparency = NumberSequence.new(0)
    beam.Parent = a
    task.delay(life, function()
        if a.Parent then a:Destroy() end
        if b.Parent then b:Destroy() end
    end)
end

-- 아크 연쇄(arc) — 맞은 적 주변 CHAIN_RANGE(9m) 안의 가장 가까운 적 chain(2)명에게 번개 Beam 연쇄 피해 ×0.55
function ModeService.chainLightning(sender, originRec, def, originPos)
    local count = math.max(0, (def and def.chain) or 0)
    if count <= 0 or not originRec then return end
    local sess = originRec.owner
    if not sess or sess.player ~= sender then return end
    local hit = { [originRec] = true }
    local chainDef = table.clone(def)
    chainDef.chain = 0
    local fromPos = originPos or (originRec.pos + Vector3.new(0, originRec.hitY * originRec.scale * S, 0))
    local rangeStuds = GameConfig.COMBAT.CHAIN_RANGE * S
    local color = C3(def.glow or def.color or 0x7df9ff)
    for _ = 1, count do
        local best, bestD = nil, rangeStuds
        for _, rec in ipairs(allEntities) do
            if rec.alive and rec.owner == sess and not hit[rec] and (rec.kind == "monster" or rec.kind == "boss") then
                local dist = flatDist(rec.pos, fromPos)
                if dist <= bestD then best, bestD = rec, dist end
            end
        end
        if not best then break end
        hit[best] = true
        local toPos = best.pos + Vector3.new(0, best.hitY * best.scale * S, 0)
        spawnChainBeam(fromPos, toPos, color, 0.2)
        ModeService.damageEntity(sender, best, def.dmg * GameConfig.COMBAT.CHAIN_MULT, false, chainDef, toPos)
        fromPos = toPos
    end
end

-- ── 엔티티 피해 (CombatService 가 호출) ───────────────────────────────────────
function ModeService.damageEntity(sender, rec, rawDmg, isHead, def, hitPos)
    if not rec or not rec.alive then return false end
    local sess = rec.owner
    if not sess or sess.player ~= sender then return false end
    if rec.invulnUntil and os.clock() < rec.invulnUntil then return false end -- 페이즈 2 포효 중 무적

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
        evHitConfirm:FireClient(sender, { kind = "target", head = bull, amount = pts, killed = true, pos = hitPos or rec.pos })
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
    flashEntity(rec) -- 피격 플래시 (파츠가 잠깐 흰색으로)

    local killed = rec.hp <= 0

    -- 최종 보스 10-5: 페이즈 1 → 2 (HP 25200 · 거대화 · 2페이즈 오라 + 암전/붉은 조명 프리셋)
    if killed and rec.final and rec.phase == 1 then
        rec.phase = 2
        rec.maxHp = StoryData.FINAL_HP
        rec.hp = rec.maxHp
        rec.scale = rec.scale * 1.5
        rec.body.Size = rec.body.Size * 1.5
        rec.head.Size = rec.head.Size * 1.5
        transformBoss(rec) -- 전용 거대 기계 괴수로 교체
        rec.name = "멸망의 오버로드"
        killed = false
        enablePhase2Aura(rec) -- 2페이즈 오라: 번개·불꽃 파티클 + 붉은 PointLight
        local LightingSvc = Kernel.get("Lighting")
        if LightingSvc and LightingSvc.setFinalPhase2 then
            LightingSvc.setFinalPhase2(sender, true) -- 10-5 2페이즈: 암전 · 붉은 분위기 프리셋
        end
        sess.finalP2 = true
        evModeEvent:FireClient(sender, { kind = "cine", kick = "최종 보스 · 페이즈 2", title = "멸망의 오버로드", line = "끝이다. 별도, 도시도, 너도.", color = 0xff2038, duration = 3.2 })
        FinalBoss.intro(sess, rec)
        evHitConfirm:FireClient(sender, { kind = "boss", head = isHead, amount = amount, killed = false, pos = hitPos or rec.pos })
        return false
    end

    -- 최종 보스 페이즈 2 는 총으로 끝나지 않는다: HP 1 → 포효 → 연타 처형 (원본 startFinalRoar)
    if killed and rec.final then
        FinalBoss.roar(sess, rec)
        evHitConfirm:FireClient(sender, { kind = "boss", head = isHead, amount = amount, killed = false, pos = hitPos or rec.pos })
        return false
    end

    -- 스토리 1·2·3부 마지막 행성(5-5) 보스: HP 50% 이하에서 페이즈 2 (원본 startBossP2: 회복 없음 · 속도 ×1.16 · 피해 ×1.12 · 1.9초 무적 포효)
    if rec.p2 and rec.phase == 1 and rec.hp <= rec.maxHp * 0.5 then
        rec.phase = 2
        rec.hp = math.max(1, math.min(rec.maxHp * 0.5, rec.hp))
        killed = false -- 한 방에 0 이 되어도 페이즈 2 는 반드시 시작한다
        rec.dmg *= 1.12
        rec.speed *= 1.16
        rec.invulnUntil = os.clock() + 1.9
        transformBoss(rec)
        enablePhase2Aura(rec)
        BossPhase2.start(rec)
        if Combat.setInvulnerable then Combat.setInvulnerable(sender, 2.4) end -- 변신 연출 동안 (원본 G.invuln 2.4)
        local def2 = EnemyModels.P2[rec.p2camp or 0]
        evModeEvent:FireClient(sender, { kind = "cine", kick = "페이즈 2 — " .. tostring(rec.name), title = def2.kick, line = def2.line, color = def2.accent, duration = 2.4 })
    end

    evHitConfirm:FireClient(sender, {
        kind = rec.boss and "boss" or (rec.kind == "bot" and "bot" or "monster"),
        head = isHead, amount = amount, killed = killed, name = rec.name,
        pos = hitPos or (rec.pos + Vector3.new(0, (rec.headHeight or 1.5) * (rec.scale or 1) * S, 0)),
    })
    if killed then
        evVfx:FireClient(sender, { kind = "death", pos = rec.pos + Vector3.new(0, (rec.bodyCY or 0.9) * rec.scale * S, 0), color = C3(rec.glow or rec.color), scale = rec.boss and 3 or 1 })
    end

    if killed then
        if rec.kind == "bot" or rec.kind == "ally" then
            -- AI 대전: 봇 쓰러짐 → 리스폰 대기 (3초)
            rec.alive = false
            rec.respawnT = 3.0
            showEntity(rec, false)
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
                if Combat.isSliding and Combat.isSliding(sender) then Economy.bumpQuest(sender, "slideKills", 1) end
                if Combat.isAirborne and Combat.isAirborne(sender) then Economy.bumpQuest(sender, "airKills", 1) end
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

        if rec.boss and not rec.summoned then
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

function ModeService.inCine(player) -- 등반 · 처형 같은 연출 중인가
    local sess = sessions[player]
    return sess ~= nil and sess.cine ~= nil
end
-- 폭발에 밀려난다 (속도 studs/s). 최종 보스는 버티고 다른 보스는 조금만 밀린다
function ModeService.knock(rec, vel)
    if rec.alive and not rec.destroyed and not rec.final and not rec.perch then
        rec.push = vel * (rec.boss and GameConfig.BLAST.BOSS_MULT or 1)
    end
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
    -- 업적 배지 8종 (스토리 25/50/75/125 — 중복 없는 클리어 스테이지 수) 판정용 이벤트
    Kernel.emit("storyCleared", player, {
        key = key, pIdx = pIdx, stage = stage, camp = p.camp,
        campCleared = StoryData.campAllClear(profile, p.camp),
        clearedCount = StoryData.clearedCount(profile),
        final = rw and rw.final or false, secret = profile.story.secretWeapon == true,
    })
    ModeService.endRun(sess, "clear", {
        storyKey = key, coins = rw and rw.coins or 0, frags = rw and rw.frags or 0, xp = rw and rw.xp or 0,
        first = rw and rw.first or false, granted = added, campCleared = (not campBefore) and StoryData.campAllClear(profile, p.camp),
        camp = p.camp, final = rw and rw.final or false,
    })
end

-- 최종 보스 연출(FinalBoss)이 쓰는 함수
FinalBoss.api.root = playerRoot
FinalBoss.api.send = BossPhase2.api.send
FinalBoss.api.place = ModeService.placeEntity
FinalBoss.api.invuln = Combat.setInvulnerable
FinalBoss.api.clear = ModeService.clearStoryStage
FinalBoss.api.refill = Combat.refill
FinalBoss.api.toast = toast
FinalBoss.api.sweep = function(sess) -- 보스만 남기고 모두 지운다 (보상 없음)
    for i = #allEntities, 1, -1 do
        local rec = allEntities[i]
        if rec and rec.owner == sess and rec ~= sess.boss then destroyEntity(rec) end
    end
end
FinalBoss.api.guard = function(sess, etype, x, y, z, r)
    local rec = spawnMonster(sess, etype, { x = x, z = z })
    rec.pos = Vector3.new(x, y, z) * S
    rec.perch = { x = x, y = y, z = z, r = r }
    ModeService.placeEntity(rec)
    return rec
end
-- 연출 도중에 판이 바뀔 때: 잠금을 풀고, 격퇴한 뒤라면 결과 화면 전이라도 클리어로 친다
local function endCine(sess)
    if sess.cine and sess.cine.step == "win" then ModeService.clearStoryStage(sess) end
    FinalBoss.stop(sess)
end
FinalBoss.api.kill = function(sess)
    local rec = sess.boss
    sess.boss = nil
    if rec and rec.alive then
        rec.alive = false
        grantKillRewards(sess, rec, { finalBonus = true })
    end
    sess.pendingSpawns = {}
    clearSessionEntities(sess) -- 남은 부하도 함께 사라진다
    pushState(sess)
end

-- ── 모드 시작·종료 ────────────────────────────────────────────────────────────
-- ── 출격 준비: 맵 로딩 → 2D 우주선 비행 → 5초 카운트다운 (그동안 이동·사격·적 AI·제한 시간이 모두 멈춘다) ──
local DROP = GameConfig.DROP
local function endPrep(sess)
    if not sess.prepUntil then return end
    sess.prepUntil = nil
    if sess.prepRoot and sess.prepRoot.Parent then sess.prepRoot.Anchored = false end
    sess.prepRoot = nil
    sess.player:SetAttribute(ATTRS.PrepUntil, 0)
end
local function beginPrep(sess, info)
    sess.prepUntil = workspace:GetServerTimeNow() + DROP.LOAD + DROP.FLIGHT + DROP.COUNT -- 화면 준비가 끝나면 LOAD 만큼 줄어든다
    sess.player:SetAttribute(ATTRS.PrepUntil, sess.prepUntil)
    info.kind = "drop"
    info["until"] = sess.prepUntil
    local arena = sess.arena
    local sp = arena.spawn or { x = arena.cx, z = arena.cz + arena.halfZ - 5, yaw = 0 }
    info.yaw = sp.yaw or 0
    info.spot = Vector3.new(sp.x * S, 0, sp.z * S)
    evModeEvent:FireClient(sess.player, info)
end
-- 준비 중이면 true. 끝나는 순간 잠금을 풀고 전투를 시작한다.
local function updatePrep(sess)
    if not sess.prepUntil then return false end
    if workspace:GetServerTimeNow() >= sess.prepUntil then
        endPrep(sess)
        sess.startedAt = os.clock()
        return false
    end
    local root = playerRoot(sess.player)
    if root and not root.Anchored then
        root.Anchored = true
        sess.prepRoot = root
    end
    return true
end
-- 남은 준비 시간을 줄인다 (늘리지는 못한다)
--   dropReady: 맵을 다 불러왔다 → 바로 비행 시작 · skipDrop: 비행을 넘긴다 (카운트다운 5초는 그대로)
local function shortenPrep(player, seconds)
    local sess = sessions[player]
    if not sess or not sess.prepUntil then return end
    local short = workspace:GetServerTimeNow() + seconds
    if short < sess.prepUntil then
        sess.prepUntil = short
        player:SetAttribute(ATTRS.PrepUntil, short)
    end
end

local function teleportToArena(sess)
    local player = sess.player
    local ch = player.Character
    local arena = sess.arena
    if not ch or not arena then return end
    local sp = arena.spawn or { x = arena.cx, z = arena.cz + arena.halfZ - 5, yaw = 0 }
    local cf = CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y + (sp.y or 0) * S, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0)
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
        -- PvE 부활 대기 중에 나가기(포기) → 스토리는 사망 페널티(-100₵) 적용
        if sess.state == "dead" and sess.base == "story" then
            local profile = Data.get(player)
            if profile then
                profile.coins = math.max(0, profile.coins + StoryData.DEATH_COIN)
                Kernel.emit("profileChanged", player)
                toast(player, "스토리 사망 — 코인 " .. tostring(StoryData.DEATH_COIN) .. "₵", "bad")
            end
        end
        endCine(sess)
        clearSessionEntities(sess)
        endPrep(sess)
        sessions[player] = nil
        -- the revive prompt grants 999 s of invulnerability; do not carry it into the next mode
        if sess.state == "dead" and Combat.setInvulnerable then Combat.setInvulnerable(player, 0) end
    end
    player:SetAttribute(ATTRS.PendingRevive, false)
    local LightingSvc = Kernel.get("Lighting")
    if LightingSvc and LightingSvc.setFinalPhase2 then
        LightingSvc.setFinalPhase2(player, false)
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
    local arena = nil
    if playDef.base == "story" then
        local planet = StoryData.planet(opts.pIdx)
        if not planet then return false, "bad_story" end
        arenaId = "story_" .. planet.id
        -- Lazy-load: 스토리 행성 아레나(24종 + 10-5 대형 광장)는 이 스테이지에 처음 들어갈 때 딱 1번만 만든다
        arena = World.ensureStoryArena and World.ensureStoryArena(planet.id) or (World.ensureArena and World.ensureArena(arenaId)) or World.arena(arenaId)
    elseif playDef.lot then
        arenaId = nil -- 공터는 기존 구역 사용
    else
        arenaId = "arena_" .. (opts.mapId or "neon")
        -- Lazy-load: 전투 아레나 7종은 이 맵에 처음 들어갈 때 딱 1번만 만든다 (이후 캐시 재사용)
        arena = World.ensureArena and World.ensureArena(arenaId) or World.arena(arenaId)
    end
    if arenaId and not arena then
        return false, "no_arena"
    end
    -- 기존 세션 정리
    if sessions[player] then
        endCine(sessions[player])
        clearSessionEntities(sessions[player])
        endPrep(sessions[player])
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
        revives = 0, finalP2 = false, deadReason = nil, deadAt = 0, botFill = opts.botFill == true,
    }
    sessions[player] = sess
    player:SetAttribute(ATTRS.ModeId, playDef.id) -- InMode 보다 먼저: 사격장인지 보고 체험 총을 거두기 때문
    player:SetAttribute(ATTRS.InMode, true)
    player:SetAttribute(ATTRS.PendingRevive, false)
    Kernel.emit("matchStart", player, playDef)
    if Combat.resetRun then Combat.resetRun(player) end
    -- 지금 캐릭터의 Humanoid.Died 에도 연결 (세션 시작 전에 스폰된 캐릭터)
    do
        local ch = player.Character
        local hum = ch and ch:FindFirstChildOfClass("Humanoid")
        if hum then
            hookDied(player, hum)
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
        local count = arena.targets and #arena.targets or 10 -- 원본: 자리마다 하나씩 9개
        for i = 1, count do
            local moving = (math.random() * 100) < rd.movePct
            local x, z, y = targetSpot(arena)
            local rec = createEntity(sess, "target", "target", { x = x, z = z }, {
                hp = 1, maxHp = 1, radius = 0.62, headHeight = 1.0, headR = 0.4, hitY = 0.8,
                scale = rd.scale, color = 0xC81F2E, glow = 0xF4F6F8, homeY = y,
                amp = moving and 0.7 * rd.amp or 0, speed = rd.speed,
            })
            rec.head.Size = Vector3.new(0.62 * 2 * rd.scale * S, 0.62 * 2 * rd.scale * S, 0.62 * 2 * rd.scale * S)
            rec.body.Size = Vector3.new(0.62 * 1.6 * rd.scale * S, 0.62 * 1.6 * rd.scale * S, 0.2 * S)
            rec.moveSpeed = 0.65 * rd.speed
            buildTargetRings(rec, rd.scale)
            ModeService.placeTarget(rec)
        end
        beginPrep(sess, { kick = "사격장 · " .. tostring((Modes.DIFFS[sess.diff] or Modes.DIFFS.normal).label), title = "60초 사격 도전", line = "과녁을 최대한 많이 맞히세요" })
    elseif playDef.base == "tutorial" then
        beginPrep(sess, { kick = "튜토리얼", title = "훈련장", line = "조작법을 익혀 볼까요?" })
    elseif playDef.base == "battle" then
        sess.waveState = "break"
        sess.waveTimer = 1.2
        if sess.botFill then -- [봇이랑 하기]: 빈 자리 하나를 봇 동료가 채운다
            createEntity(sess, "ally", "ally", { x = arena.cx - 3, z = arena.cz + arena.halfZ - 6 }, {
                hp = 100, maxHp = 100, dmg = 14, radius = 0.5, hitY = 1.1, headHeight = 1.6, headR = 0.28,
                scale = 1, color = 0x4DFF9E, glow = 0x9DFFD0, name = Modes.DUEL.BOT_NAMES[1], atkCd = 1.25,
            })
        end
        beginPrep(sess, { kick = playDef.label, title = Modes.mapById(sess.mapId).name, line = "강하 지점 확보 — 전투 준비!" })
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
        beginPrep(sess, { kick = playDef.label, title = Modes.mapById(sess.mapId).name, line = "최대한 오래 버텨라!" })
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
        beginPrep(sess, { kick = "AI 대전 · " .. cfg.label, title = Modes.mapById(sess.mapId).name, line = "먼저 " .. tostring(Modes.DUEL.TARGET_KILLS) .. "킬을 하면 승리!" })
    elseif playDef.base == "story" then
        sess.waves = #StoryData.stage(sess.pIdx, sess.stage).waves
        sess.storyWave = 0
        sess.waveDelay = 1.0
        local planet = StoryData.planet(sess.pIdx)
        local radio = planet.radio
        local brief = radio and radio.briefKo and radio.briefKo[1]
        local label = StoryData.stage(sess.pIdx, sess.stage).isBoss and "보스전" or "스테이지"
        beginPrep(sess, {
            kick = string.format("%s %d-%d", label, planet.planet, sess.stage), title = planet.nameKo,
            line = brief or "", color = planet.accent,
        })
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
    if rec.rings then
        rec.body.Transparency, rec.head.Transparency = 1, 1 -- 몸통은 맞는 판정만 하고 고리가 보인다
        local cf = CFrame.new(center) * CFrame.Angles(math.sin(t * 0.5) * 0.15, os.clock() * 0.9 % (math.pi * 2), 0) * CFrame.Angles(0, math.pi / 2, 0)
        for _, r in ipairs(rec.rings) do
            r.part.CFrame = cf
            r.part.Transparency = rec.alive and r.alpha or 1
        end
    end
end

-- 매치 종료 — 보상 정산·결과 이벤트. sess.state = "ended" (플레이어가 대기실로 누르면 LeaveMode)
function ModeService.endRun(sess, reason, extra)
    if not sessionAlive(sess) then return end
    sess.state = "ended"
    endPrep(sess)
    local player = sess.player
    local profile = Data.get(player)
    local st = profile.stats
    local diffId = sess.diff
    local xpGain = 0
    local lines = {}
    local title = "결과"
    local victory = reason == "win" or reason == "clear"

    local function addLine(label, value) lines[#lines + 1] = { label = label, value = tostring(value) } end
    local function clock(sec) return string.format("%d:%02d", math.floor(sec / 60), math.floor(sec % 60)) end

    -- 플레이 시간: 서버 시계로 준비 카운트다운이 끝난 뒤부터. 부활을 기다린 시간은 뺀다
    addLine("플레이 시간", clock(math.max(0, (sess.deadAt > 0 and sess.deadAt or os.clock()) - sess.startedAt)))
    if sess.base == "range" then
        addLine("점수", sess.score)
        addLine("명중", sess.hits)
        addLine("획득 코인", sess.runMoney)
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
            st.bestSurvWave = math.max(st.bestSurvWave or 0, math.max(1, sess.wave or 1)) -- 서바이벌 배지(5웨이브) 진행도
            st.plays = (st.plays or 0) + 1
        end
        xpGain = P.XP_MATCH
        title = "서바이벌 종료"
    elseif sess.base == "bot_duel" then
        local won = reason == "win"
        addLine("처치", sess.duelKills)
        addLine("획득 코인", sess.runMoney)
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
        addLine("스테이지", string.format("%d-%d", (sess.pIdx or 0) + 1, sess.stage or 1))
        addLine("처치", sess.kills)
        addLine("획득 코인", sess.runMoney)
        if ex.penalty then addLine("쓰러짐", tostring(ex.penalty) .. "₵") end
        title = not victory and "스테이지 실패" or (ex.first and "스테이지 클리어 · 첫 클리어!" or "스테이지 클리어!")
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
        addLine("처치", sess.kills)
        addLine("획득 코인", 0)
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
    FinalBoss.stop(sess)
    clearSessionEntities(sess)
    sess.boss = nil
    player:SetAttribute(ATTRS.PendingRevive, false)
    local LightingSvc = Kernel.get("Lighting")
    if LightingSvc and LightingSvc.setFinalPhase2 then
        LightingSvc.setFinalPhase2(player, false)
    end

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
local function respawnPlayerInArena(sess, force)
    if not force and not sessionAlive(sess) then return end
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

-- ── PvE 부활 대기 (PvE 전용 9 Robux 부활 상품 REVIVE_PVE) ──────────────────────
--  허용: ai(bot_duel) · survival_solo · survival_coop(survival_multi) · story
--  차단: battle(PvP) · lot_public · lot_private · range  →  ShopBM.canReviveInMode 가 엄격 차단
local function beginDeadState(sess, fallbackReason)
    local player = sess.player
    if not ShopBM.canReviveInMode(sess.modeId) then
        -- 차단 모드: 부활 제안 없이 원래 규칙대로 종료/리스폰
        if sess.base == "battle" then
            ModeService.endRun(sess, "died")
        elseif sess.base == "bot_duel" then
            sess.respawnT = 1.5
        elseif sess.base == "survival" then
            sess.lives = 0
            ModeService.endRun(sess, "died")
        end
        return false
    end
    -- 보유 부활권(이전 결제분)이 있으면 자동 사용 (허용 PvE 모드 사망에서만)
    local Monet = Kernel.get("Monetization")
    if Monet and Monet.consumeReviveCredit and Monet.consumeReviveCredit(player) then
        sess.revives = (sess.revives or 0) + 1
        task.delay(1.2, function()
            if sessionAlive(sess) then
                respawnPlayerInArena(sess)
                if Combat.setInvulnerable then Combat.setInvulnerable(player, 2.5) end
                bigMsg(sess, "보유 부활권으로 즉시 부활!")
                if sess.arena then
                    local root = playerRoot(player)
                    evVfx:FireClient(player, { kind = "revive", pos = root and root.Position or Vector3.zero, color = Color3.fromRGB(120, 255, 200) })
                end
                pushState(sess)
            end
        end)
        return true
    end
    -- 부활 대기 상태: 게임 진행을 멈추고 클라이언트에 "9 R$ 즉시 부활" 버튼을 띄운다
    sess.state = "dead"
    if sess.boss and sess.boss.p2s then BossPhase2.clear(sess, sess.boss) end
    endPrep(sess) -- 카운트다운 중에 쓰러져도 잠금이 남지 않게
    sess.deadReason = fallbackReason or "died"
    sess.deadAt = os.clock()
    player:SetAttribute(ATTRS.PendingRevive, true)
    if Combat.setInvulnerable then Combat.setInvulnerable(player, 999) end -- 대기 중 추가 피해 방지
    evModeEvent:FireClient(player, {
        kind = "dead", canRevive = true, price = ShopBM.REVIVE_PRICE_ROBUX,
        productId = (ShopBM.getProduct(ShopBM.REVIVE_KEY) or {}).productId or 0, mode = sess.modeId,
    })
    pushState(sess)
    return true
end

onPlayerDied = function(sess)
    if not sessionAlive(sess) then return end
    FinalBoss.stop(sess)
    local player = sess.player
    if sess.base == "battle" then
        -- 차단 모드 (사람 대 사람 PvP 로 분류) — 부활 제안 없음
        ModeService.endRun(sess, "died")
    elseif sess.base == "bot_duel" then
        -- AI 대전 (허용): 부활 대기 → 9 R$ 부활 또는 포기(패배)
        beginDeadState(sess, "lose")
    elseif sess.base == "survival" then
        -- 서바이벌 (허용): 여기까지 왔다면 목숨이 0 → 부활 대기
        sess.lives = 0
        beginDeadState(sess, "died")
    elseif sess.base == "story" then
        -- 스토리 (허용): 부활 대기 — 포기하면 기존처럼 코인 -100 후 종료
        beginDeadState(sess, "died")
    end
end

-- 9 R$ 부활 상품(REVIVE_PVE) 영수증이 처리되면 MonetizationService 가 호출한다.
--   부활 대기 중이고 허용 모드일 때만 실제로 부활시킨다 (차단 모드·대기 아님 → false, 호출부가 보유 부활권으로 적립).
function ModeService.applyRevive(player)
    local sess = sessions[player]
    if not sess then return false end
    if not ShopBM.canReviveInMode(sess.modeId) then return false end -- 차단 모드: 엄격 차단
    if sess.state ~= "dead" then return false end
    local ch = player.Character
    local hum = ch and ch:FindFirstChildOfClass("Humanoid")
    local needReload = not (hum and hum.Health > 0)

    -- 부활 확정: 대기 상태 해제 → 체력 100% · 아레나 스폰 · 짧은 무적 · 부활 VFX
    sess.state = "active"
    sess.revives = (sess.revives or 0) + 1
    if sess.deadAt > 0 then sess.startedAt, sess.deadAt = sess.startedAt + os.clock() - sess.deadAt, 0 end -- 기다린 시간은 플레이 시간이 아니다
    player:SetAttribute(ATTRS.PendingRevive, false)

    local function doRevive()
        if sessions[player] ~= sess or sess.state ~= "active" then return end
        respawnPlayerInArena(sess, true)
        if Combat.setInvulnerable then Combat.setInvulnerable(player, 2.5) end
        local root = playerRoot(player)
        local revivePos = root and root.Position or (sess.arena and Vector3.new(sess.arena.cx * S, 0, sess.arena.cz * S)) or Vector3.zero
        evVfx:FireClient(player, { kind = "revive", pos = revivePos, color = Color3.fromRGB(120, 255, 200) })
        evModeEvent:FireClient(player, { kind = "banner", text = "✦ 즉시 부활! — 체력 100% · 잠시 무적", duration = 2200 })
        toast(player, "9 R$ 부활 완료 — 체력 100% · 잠시 무적", "good")
        pushState(sess)
    end

    if needReload then
        -- 자동 리스폰 전이면 캐릭터를 새로 불러온다 (CharacterAdded 훅이 아레나로 옮긴다)
        pcall(function() player:LoadCharacter() end)
        task.delay(0.35, doRevive)
    else
        doRevive()
    end
    return true
end

-- 부활 대기 중 "포기하고 나가기" → 결과 화면(종료)으로 (클라이언트가 LeaveMode 에 "giveup" 을 보낸다)
function ModeService.resolveDeadGiveUp(player)
    local sess = sessions[player]
    if not sess or sess.state ~= "dead" then return false end
    player:SetAttribute(ATTRS.PendingRevive, false)
    if sess.base == "story" then
        local profile = Data.get(player)
        local penalty = StoryData.DEATH_COIN -- -100
        if profile then
            profile.coins = math.max(0, profile.coins + penalty)
            Kernel.emit("profileChanged", player)
        end
        sess.state = "active" -- endRun 이 sessionAlive 를 요구한다
        ModeService.endRun(sess, "died", { penalty = penalty })
    elseif sess.base == "bot_duel" then
        sess.state = "active"
        ModeService.endRun(sess, "lose")
    elseif sess.base == "survival" then
        sess.lives = 0
        sess.state = "active"
        ModeService.endRun(sess, "died")
    else
        sess.state = "active"
        ModeService.endRun(sess, "died")
    end
    return true
end

-- ── 엔티티 AI (매 프레임) ────────────────────────────────────────────────────
local function moveEntityToward(rec, targetPos, speed, dt, stopDist)
    local pos = rec.pos
    local dx = targetPos.X - pos.X
    local dz = targetPos.Z - pos.Z
    local dist = math.sqrt(dx * dx + dz * dz)
    local nav = rec.owner.arena.nav
    if nav then
        if dist > 0.01 then rec.yaw = math.atan2(-dx, -dz) end
        if dist > 0.01 and speed > 0 and dist > stopDist then
            nav:step(rec, dx / dist, dz / dist, math.min(dist - stopDist, speed * dt) / S, rec.radius * rec.scale, dt)
        end
        nav:settle(rec, rec.radius * rec.scale, dt)
        return dist
    end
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

-- 적과 플레이어 사이에 벽이 있으면 때리지 못한다 (0.15초마다 다시 본다)
local function canSee(sess, rec, ppos)
    if not sess.arena.nav then return true end
    local now = os.clock()
    if now >= (rec.seeAt or 0) then
        rec.seeAt = now + 0.15
        local from = rec.pos + Vector3.new(0, rec.hitY * rec.scale * S, 0)
        rec.sees = Workspace:Raycast(from, ppos + Vector3.new(0, 1, 0) - from, BossPhase2.api.rayParams(sess)) == nil
    end
    return rec.sees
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

    -- 화염 지속 피해 (Burn DoT — flame): 적 머리·몸 불꽃 파티클 + 0.5초마다 틱 피해
    if rec.alive and rec.kind ~= "target" then
        local nowB = os.clock()
        if rec.burnUntil and rec.burnUntil > nowB then
            if nowB >= (rec.burnNextTick or 0) then
                rec.burnNextTick = nowB + GameConfig.COMBAT.BURN_TICK
                if rec.burnOwner and rec.burnOwner.Parent then
                    ModeService.damageEntity(rec.burnOwner, rec, (rec.burnDps or 0) * GameConfig.COMBAT.BURN_TICK, false, { id = "flame" }, rec.pos + Vector3.new(0, rec.hitY * rec.scale * S, 0))
                    if rec.destroyed or not rec.alive then return end
                end
            end
        elseif rec.burnFx then
            detachBurnFx(rec)
            rec.burnUntil = 0
        end
    end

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
                rec.homeX, rec.homeZ, rec.homeY = targetSpot(arena)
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
                showEntity(rec, true)
                ModeService.placeEntity(rec)
            end
        end
        return
    end

    if rec.push then -- 폭발에 밀리는 중: 벽과 맵 끝에서 멈춘다
        local arena, r = sess.arena, rec.radius * rec.scale
        local x, z = rec.pos.X + rec.push.X * dt, rec.pos.Z + rec.push.Z * dt
        x = math.clamp(x, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S)
        z = math.clamp(z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S)
        if arena.nav then
            x, z = arena.nav:resolve(x / S - arena.nav.cx, z / S - arena.nav.cz, r, rec.pos.Y / S + 0.26)
            x, z = (x + arena.nav.cx) * S, (z + arena.nav.cz) * S
        end
        rec.pos = Vector3.new(x, rec.pos.Y, z)
        rec.push *= math.exp(-6 * dt)
        if rec.push.Magnitude < 3 then rec.push = nil end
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
        local sees = canSee(sess, rec, ppos)
        local desired = sees and rec.rangeM * 0.55 * S or 2 * S -- 벽에 가리면 보일 때까지 다가온다
        local speed = rec.speed * S
        if dist > desired then
            moveEntityToward(rec, ppos, speed, dt, desired)
        elseif not sees then
            moveEntityToward(rec, ppos, 0, dt, desired)
        elseif dist < desired * 0.6 then
            -- 물러난다
            local off = rec.pos - ppos
            local away = rec.pos + (off.Magnitude > 0.05 and off.Unit or Vector3.xAxis) * speed * dt -- 완전히 겹치면 방향이 없어 자리가 깨진다
            rec.pos = Vector3.new(away.X, rec.pos.Y, away.Z)
            local arena = sess.arena
            rec.pos = Vector3.new(
                math.clamp(rec.pos.X, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S), rec.pos.Y,
                math.clamp(rec.pos.Z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S))
        else
            -- 옆으로 스트레이프
            local side = Vector3.new(-(ppos.Z - rec.pos.Z), 0, (ppos.X - rec.pos.X)).Unit * rec.strafeDir * speed * 0.6 * dt
            local arena = sess.arena
            rec.pos = Vector3.new(
                math.clamp(rec.pos.X + side.X, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S), rec.pos.Y,
                math.clamp(rec.pos.Z + side.Z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S))
        end
        if sess.arena.nav then sess.arena.nav:settle(rec, rec.radius * rec.scale, dt) end
        local dx = ppos.X - rec.pos.X
        local dz = ppos.Z - rec.pos.Z
        rec.yaw = math.atan2(-dx, -dz)
        ModeService.placeEntity(rec)
        if rec.attackT <= 0 and dist <= rec.rangeM * S and sees then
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
    if rec.ranged and not canSee(sess, rec, ppos) then
        stopDist = 2 * S
    elseif rec.ranged then
        stopDist = rec.rangeM * 0.6 * S
    else
        stopDist = math.max(0.5, rec.rangeM * 0.9) * S -- 1인칭 화면을 덮지 않도록 공격 거리 끝에서 멈춘다
    end
    rec.attackT -= dt
    rec.strafeT -= dt

    if rec.final and rec.phase == 2 then return FinalBoss.fight(sess, rec, dt) end
    if rec.perch then return FinalBoss.guard(sess, rec, dt) end
    if rec.boss then
        -- 보스는 느리게 다가오며 특수 패턴을 쓴다. 페이즈 2 포효 중에는 제자리에서 공격하지 않는다
        local roaring = rec.invulnUntil ~= nil and os.clock() < rec.invulnUntil
        if not roaring and dist > stopDist then
            moveEntityToward(rec, ppos, speed, dt, stopDist)
        elseif sess.arena.nav then
            sess.arena.nav:settle(rec, rec.radius * rec.scale, dt)
        end
        local dx = ppos.X - rec.pos.X
        local dz = ppos.Z - rec.pos.Z
        rec.yaw = math.atan2(-dx, -dz)
        ModeService.placeEntity(rec)
        if roaring then return end
        if rec.p2s then
            BossPhase2.step(sess, rec, dt) -- 1·2·3부 마지막 보스 페이즈 2: 기본 특수 패턴 대신 전용 5종
            if sess.state ~= "active" then return end
        else
            rec.specialCd -= dt * (rec.cdK or 1)
            if rec.specialCd <= 0 then
                bossSpecial(sess, rec)
            end
        end
        if rec.attackT <= 0 and dist <= rec.rangeM * S and canSee(sess, rec, ppos) then
            rec.attackT = rec.atkCd
            if dist <= 5 * S then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            elseif math.random() < 0.65 then
                damagePlayerFromMonster(sess, rec.dmg * 0.8, rec.name)
            end
        end
        return
    end

    -- 일반 몬스터: 서로 겹치지 않게 밀어낸 뒤 플레이어에게 다가간다
    local pushX, pushZ = 0, 0
    for _, o in ipairs(allEntities) do
        if o ~= rec and o.alive and o.owner == sess and o.kind ~= "target" then
            local ox, oz = rec.pos.X - o.pos.X, rec.pos.Z - o.pos.Z
            local need = (rec.radius * rec.scale + o.radius * o.scale) * 1.25 * S
            local d = math.sqrt(ox * ox + oz * oz)
            if d < need then
                if d < 0.05 then ox, oz, d = math.cos(rec.id), math.sin(rec.id), 1 end
                pushX += ox / d * (need - d)
                pushZ += oz / d * (need - d)
            end
        end
    end
    local pushK = math.min(1, dt * 5)
    rec.pos += Vector3.new(pushX * pushK, 0, pushZ * pushK)
    dist = moveEntityToward(rec, ppos, speed, dt, stopDist)
    local dx = ppos.X - rec.pos.X
    local dz = ppos.Z - rec.pos.Z
    rec.yaw = math.atan2(-dx, -dz)
    ModeService.placeEntity(rec)

    if rec.attackT <= 0 and dist <= rec.rangeM * S and canSee(sess, rec, ppos) then
        rec.attackT = rec.atkCd
        if rec.explode then
            -- 디토네이터: 자폭 (광역 피해)
            if dist <= (rec.explode * S) then
                damagePlayerFromMonster(sess, rec.dmg, rec.name)
            end
            rec.hp = 0
            evVfx:FireClient(sess.player, { kind = "death", pos = rec.pos + Vector3.new(0, 3, 0), color = C3(rec.color), scale = 2 })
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
    if updatePrep(sess) then return end
    local _, humanoid, head = playerRoot(player)
    if not humanoid or humanoid.Health <= 0 then return end
    if FinalBoss.update(sess) then return end -- 최종 보스 연출 중에는 전투가 멈춘다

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
    elseif sess.base == "tutorial" then
        -- 조작 연습이 끝나면(tutorialWave) 쉬운 적 3마리 → 다 잡으면 로비로 보내고 보상 (원본 tutSpawnWave · tutCombatDone)
        if sess.waveState == "active" then
            for i = #sess.pendingSpawns, 1, -1 do
                local sp = sess.pendingSpawns[i]
                sp.t -= dt
                if sp.t <= 0 then
                    table.remove(sess.pendingSpawns, i)
                    spawnMonster(sess, sp.type, sp.at)
                end
            end
            local left = #sess.pendingSpawns
            for _, rec in ipairs(allEntities) do
                if rec.owner == sess and rec.alive then left += 1 end
            end
            if left == 0 then
                sess.waveState = "done"
                sess.waveTimer = 2.6
                bigMsg(sess, "튜토리얼 완료!")
                pushState(sess)
            end
        elseif sess.waveState == "done" then
            sess.waveTimer -= dt
            if sess.waveTimer <= 0 then
                ModeService.leave(player)
                task.delay(0.9, function() -- 로비에 도착한 뒤에 준다
                    if not player.Parent then return end
                    local ok, _, info = Economy.completeTutorial(player, false)
                    if ok and info and not info.already then
                        toast(player, "튜토리얼 완료! 보너스 +" .. info.coin .. "₵", "good")
                    else
                        toast(player, "튜토리얼 완료! (보너스는 처음 한 번만 받아요)", "good")
                    end
                end)
            end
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
            -- 업적 배지: 서바이벌 생존자 (5웨이브 돌파)
            if wave >= 5 then Kernel.emit("survivalWave", player, wave) end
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

-- ── PLAY 버튼 매칭 큐 (배틀 · 다인 서바이벌) — 배드워즈식 대기실 매칭 ──────────────
local MATCH_QUEUE = {}        -- { { player = Player, opts = table, joinedAt = clock } }
local MATCH_NEED = 2          -- 같은 모드를 고른 사람이 이만큼 모이면 성사
local MATCH_BOT_WAIT = 120    -- 이만큼(2분) 기다린 뒤에만 [봇이랑 하기] 를 받는다
local MATCH_FOUND_TIME = 1.6  -- 성사를 알리는 초록 창을 보여 주는 시간 (그 뒤 출발)
local matchFound = {}         -- [player] = 성사된 대기 항목 (출발 직전)

local function queueEntryOf(player)
    for i, e in ipairs(MATCH_QUEUE) do
        if e.player == player then return e, i end
    end
    return nil, nil
end

local function queueRemove(player)
    local _, i = queueEntryOf(player)
    if i then table.remove(MATCH_QUEUE, i) end
end

local function queueCount(mode)
    local n = 0
    for _, e in ipairs(MATCH_QUEUE) do
        if e.opts.mode == mode then n += 1 end
    end
    return n
end

local function queueBroadcast()
    local now = os.clock()
    for _, e in ipairs(MATCH_QUEUE) do
        if e.player.Parent then
            evModeEvent:FireClient(e.player, {
                kind = "queue", active = true, mode = e.opts.mode, count = queueCount(e.opts.mode), need = MATCH_NEED,
                elapsed = now - e.joinedAt, botWait = MATCH_BOT_WAIT, botReady = now - e.joinedAt >= MATCH_BOT_WAIT,
            })
        end
    end
end

-- 게임 선택 카드의 실시간 인원수 — 모드별 플레이 중 인원과 매칭 대기열 인원을 1초마다 전체에 브로드캐스트
local function broadcastModeCounts()
    local counts = {}
    local queueCounts = {}
    for _, sess in pairs(sessions) do
        if (sess.state == "active" or sess.state == "dead") and sess.player.Parent ~= nil then
            local id = sess.modeId
            counts[id] = (counts[id] or 0) + 1
        end
    end
    for _, e in ipairs(MATCH_QUEUE) do
        if e.player.Parent ~= nil then
            local id = e.opts.mode
            queueCounts[id] = (queueCounts[id] or 0) + 1
        end
    end
    for _, p in ipairs(Players:GetPlayers()) do
        evModeCounts:FireClient(p, { counts = counts, queue = queueCounts })
    end
end
ModeService.broadcastCounts = broadcastModeCounts

-- 매칭 성사: 창을 초록색으로 바꾸게 알리고 잠시 뒤 출발한다. botFill = [봇이랑 하기] 를 직접 누른 경우
local function queueLaunch(entry, botFill)
    local player = entry.player
    queueRemove(player)
    if not player.Parent then return end
    matchFound[player] = entry
    evModeEvent:FireClient(player, { kind = "queue", active = true, found = true, mode = entry.opts.mode, count = MATCH_NEED, need = MATCH_NEED, botFill = botFill == true })
    task.delay(MATCH_FOUND_TIME, function()
        if matchFound[player] ~= entry then return end -- 그 사이에 나갔다
        matchFound[player] = nil
        if not player.Parent then return end
        evModeEvent:FireClient(player, { kind = "queue", active = false, started = true, mode = entry.opts.mode, botFill = botFill == true })
        if player:GetAttribute(ATTRS.InMode) == true then return end -- 그 사이에 다른 모드로 들어갔다
        local opts = table.clone(entry.opts)
        opts.botFill = botFill == true
        ModeService.enter(player, opts)
    end)
end

-- 같은 모드를 고른 사람이 모이면 성사. 혼자면 계속 기다린다 (봇은 2분이 지난 뒤 본인이 눌렀을 때만)
local function processMatchQueue()
    if #MATCH_QUEUE == 0 then return end
    -- 나간 플레이어·이미 모드에 들어간 플레이어 정리
    for i = #MATCH_QUEUE, 1, -1 do
        local e = MATCH_QUEUE[i]
        if e.player.Parent == nil or e.player:GetAttribute(ATTRS.InMode) == true then
            table.remove(MATCH_QUEUE, i)
        end
    end
    local ready = {}
    for _, e in ipairs(MATCH_QUEUE) do
        if queueCount(e.opts.mode) >= MATCH_NEED then ready[#ready + 1] = e end
    end
    for _, e in ipairs(ready) do queueLaunch(e, false) end
end

local function handleMatchmake(player, payload)
    if type(payload) ~= "table" then return end
    local action = payload.action
    if action == "cancel" then
        if matchFound[player] then return end -- 이미 성사되어 출발하는 중
        queueRemove(player)
        evModeEvent:FireClient(player, { kind = "queue", active = false, cancelled = true })
        return
    end
    if action == "start" then
        local e = queueEntryOf(player)
        if e and os.clock() - e.joinedAt >= MATCH_BOT_WAIT then queueLaunch(e, true) end
        return
    end
    if action ~= "join" then return end
    local playDef = Modes.playMode(payload.mode)
    if not playDef then return end
    if sessions[player] and sessions[player].state == "active" then return end
    if queueEntryOf(player) or matchFound[player] then return end
    -- 기존 대기열이 비었으면 바로, 아니면 뒤에 붙는다
    MATCH_QUEUE[#MATCH_QUEUE + 1] = {
        player = player,
        opts = { mode = playDef.id, mapId = payload.mapId, diff = payload.diff, duelOpt = payload.duelOpt },
        joinedAt = os.clock(),
    }
    queueBroadcast()
end
ModeService.queueSize = function() return #MATCH_QUEUE end

-- ── 메인 루프 ─────────────────────────────────────────────────────────────────
local accumHud = 0
local accumCounts = 0
RunService.Heartbeat:Connect(function(dt)
    dt = math.min(dt, 0.1)
    for _, sess in pairs(sessions) do
        local ok, err = pcall(updateSession, sess, dt)
        if not ok then
            warn("[ModeService] 세션 업데이트 오류: " .. tostring(err))
        end
    end
    local qok, qerr = pcall(processMatchQueue)
    if not qok then warn("[ModeService] 매칭 큐 오류: " .. tostring(qerr)) end
    accumCounts += dt
    if accumCounts >= 1.0 then
        accumCounts = 0
        queueBroadcast()
        local cok, cerr = pcall(broadcastModeCounts)
        if not cok then warn("[ModeService] 인원 브로드캐스트 오류: " .. tostring(cerr)) end
    end
    accumHud += dt
    if accumHud >= 0.2 then
        accumHud = 0
        for _, sess in pairs(sessions) do
            if sess.state == "active" or sess.state == "dead" then
                local ok, err = pcall(pushState, sess)
                if not ok then warn("[ModeService] 상태 전송 오류: " .. tostring(err)) end
            end
        end
    end
end)

local evMatchmake = remoteFolder:WaitForChild(Remotes.Matchmake)
evMatchmake.OnServerEvent:Connect(function(player, payload)
    handleMatchmake(player, payload)
end)

-- ── 모드 입장 요청 ────────────────────────────────────────────────────────────
function ModeService.enter(player, opts)
    if type(opts) ~= "table" then return end
    -- 튜토리얼 [사격장으로 가기] — 대기실 사격장(연습장, Training 구역)으로 바로 이동 (발판과 같은 목적지)
    if opts.mode == "training" then
        if sessions[player] then ModeService.leave(player, true) end
        local ch = player.Character
        local sp = GameConfig.ZONES.Training.spawn
        if ch then
            ch:PivotTo(CFrame.new(sp.x * S, GameConfig.SPAWN_ROOT_Y, sp.z * S) * CFrame.Angles(0, math.rad(sp.yaw or 0), 0))
            local root = ch:FindFirstChild("HumanoidRootPart")
            if root then
                root.AssemblyLinearVelocity = Vector3.zero
                root.AssemblyAngularVelocity = Vector3.zero
            end
        end
        player:SetAttribute(ATTRS.Zone, "Training")
        player:SetAttribute(ATTRS.PadCooldownUntil, os.clock() + GameConfig.PAD_COOLDOWN)
        return
    end
    local playDef = Modes.playMode(opts.mode)
    if not playDef then return end
    local profile = Data.get(player)
    if not profile then return end
    local isAdmin = GameConfig.isAdmin(player)

    local mapId = type(opts.mapId) == "string" and Modes.mapById(opts.mapId).id or "neon"
    if not Modes.MAP_BY_ID[mapId] then mapId = "neon" end
    if playDef.base == "tutorial" then
        mapId = "tutorial"
        opts.diff = "easy"
    end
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

    local ok, reason = startSession(player, playDef, { mapId = mapId, diff = diff, duelOpt = duelOpt, pIdx = opts.pIdx, stage = opts.stage, botFill = opts.botFill == true })
    if not ok then
        toast(player, "입장 실패: " .. tostring(reason), "bad")
    end
end

evEnterMode.OnServerEvent:Connect(function(player, opts)
    if type(opts) ~= "table" then return end
    if opts.action == "finalTap" then return FinalBoss.press(sessions[player]) end
    if opts.action == "tutorialWave" then
        local sess = sessions[player]
        if sess and sess.base == "tutorial" and sess.waveState == "idle" and not sess.prepUntil then
            sess.waveState, sess.wave = "active", 1
            for i = 1, GameConfig.TUTORIAL.ENEMIES do
                sess.pendingSpawns[i] = { t = 0.25 + i * 0.55, type = "scout", at = { x = sess.arena.cx + (i - (GameConfig.TUTORIAL.ENEMIES + 1) / 2) * 5, z = sess.arena.cz - sess.arena.halfZ + 4 } }
            end
            bigMsg(sess, "적 " .. GameConfig.TUTORIAL.ENEMIES .. "마리를 처치하세요!")
            pushState(sess)
        end
        return
    end
    if opts.action == "tutorialSkipWave" then -- 실전 단계 건너뛰기: 남은 적을 치우고 다 잡았을 때와 같은 길로 보낸다
        local sess = sessions[player]
        if sess and sess.base == "tutorial" and sess.state == "active" and sess.waveState ~= "done" then
            sess.pendingSpawns = {}
            clearSessionEntities(sess)
            sess.waveState, sess.waveTimer = "done", 1.2
            pushState(sess)
        end
        return
    end
    if opts.action == "skipDrop" then return shortenPrep(player, DROP.COUNT) end
    if opts.action == "dropReady" then return shortenPrep(player, DROP.FLIGHT + DROP.COUNT) end
    ModeService.enter(player, opts)
end)

evLeaveMode.OnServerEvent:Connect(function(player, payload)
    -- 부활 대기 중 "포기하고 나가기" (LeaveMode "giveup") → 결과 화면/종료로
    if payload == "giveup" and sessions[player] and sessions[player].state == "dead" then
        ModeService.resolveDeadGiveUp(player)
        return
    end
    queueRemove(player)
    matchFound[player] = nil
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
        if humanoid and player.Parent then hookDied(player, humanoid) end
        if humanoid and sess and sess.state == "active" then
            task.defer(function()
                task.wait(0.08)
                if sessions[player] == sess and sess.state == "active" and sess.arena then
                    respawnPlayerInArena(sess)
                end
            end)
        elseif humanoid and sess and sess.state == "dead" then
            -- PvE 부활 대기 중 자동 리스폰된 캐릭터 → 아레나 스폰으로 옮겨 대기 (오버레이 뒤 · 대기 중 무적)
            task.defer(function()
                task.wait(0.08)
                if sessions[player] == sess and sess.state == "dead" and sess.arena then
                    respawnPlayerInArena(sess, true)
                    if Combat.setInvulnerable then Combat.setInvulnerable(player, 999) end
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
    if diedHooks[player] then
        diedHooks[player].conn:Disconnect()
        diedHooks[player] = nil
    end
    queueRemove(player)
    matchFound[player] = nil
    local sess = sessions[player]
    if sess then
        clearSessionEntities(sess)
        sessions[player] = nil
    end
end)

Kernel.provide("Modes", ModeService)
print("[ModeService] 준비 완료 — 모드 " .. tostring(#Modes.PLAY_MODES) .. "종 · 스토리 " .. tostring(StoryData.TOTAL_STAGES) .. "스테이지")
