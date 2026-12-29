--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ReloadRig (ModuleScript, StarterPlayerScripts)
--  1인칭 총에 양손을 달고, ReloadMotions(원본의 총별 재장전 모션)를 화면의 부품에 옮긴다.
--    ReloadRig.attach(vm, def)            : 총을 새로 들 때 — 손 · 왼손의 새 탄창 · 효과를 붙인다
--    ReloadRig.step(vm, def, k, dt)       : 이번 프레임의 자세 P (k = 재장전 진행도, 쉬는 중이면 nil)
--    ReloadRig.sound(vm, k, play)         : 재장전 소리 단계 (3인칭에서도 부른다)
--    ReloadRig.place(vm, e, P, gun, rig)  : 부품 하나의 자리와 투명도
--    ReloadRig.fx(vm, P, gun, dt)         : 김 · 불꽃 조각 · 빛 · 고리
--    ReloadRig.hide(vm)                   : 총이 안 보일 때 효과를 끈다
--  트윈 탤론은 권총 두 자루를 양손에 하나씩 쥔다. 소버린 오메가는 총이 떠오르고 양손이 아래에서 받친다.
-- ============================================================================
local WeaponModels = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("WeaponModels"))
local Motions = require(script.Parent:WaitForChild("ReloadMotions"))

local ReloadRig = {}

local kf, smoothstep = Motions.kf, Motions.smoothstep
local rad = math.rad

local RIG = 3      -- 총 전체의 움직임: m → studs
local MAG = 2.7    -- 탄창 · 노리쇠: 이식판 총 크기에 맞춘 값
local REACH = 3.2  -- 왼손이 움직이는 폭
local HAND = 2     -- 손 크기
local DUAL_X = 0.62

-- 원본 손(buildBlockyHand): { 크기, 자리, 색 } — +z 가 팔뚝, -y 가 손바닥
local C = {
    skin = Color3.fromHex("cf9668"), skinDark = Color3.fromHex("b3794f"), sleeve = Color3.fromHex("36638e"),
    glove = Color3.fromHex("24384f"), rubber = Color3.fromHex("18283a"), plate = Color3.fromHex("3d5a78"), band = Color3.fromHex("38e8ff"),
}
local HAND_PARTS = {
    { { 0.2, 0.2, 0.38 }, { 0, 0, 0.26 }, "sleeve" }, { { 0.206, 0.206, 0.014 }, { 0, 0, 0.33 }, "plate" },
    { { 0.24, 0.24, 0.26 }, { 0, 0, 0.57 }, "glove" }, { { 0.26, 0.26, 0.055 }, { 0, 0, 0.45 }, "band" },
    { { 0.215, 0.215, 0.045 }, { 0, 0, 0.425 }, "rubber" }, { { 0.23, 0.22, 0.14 }, { 0, 0, 0.1 }, "skinDark" },
    { { 0.26, 0.19, 0.3 }, { 0, 0.005, -0.05 }, "skin" }, { { 0.1, 0.07, 0.09 }, { 0.1, 0.13, -0.12 }, "skin" },
    { { 0.07, 0.06, 0.06 }, { 0.15, 0.16, -0.05 }, "skinDark" }, { { 0.2, 0.03, 0.19 }, { 0.02, 0.1, -0.06 }, "rubber" },
    { { 0.012, 0.05, 0.02 }, { -0.1, 0.09, -0.16 }, "band" },
}
for i = 0, 3 do
    local y = 0.062 - i * 0.052
    HAND_PARTS[#HAND_PARTS + 1] = { { 0.16, 0.042, 0.075 }, { 0.18, y, -0.11 }, "skinDark" }
    HAND_PARTS[#HAND_PARTS + 1] = { { 0.05, 0.042, 0.11 }, { 0.26, y, -0.05 }, "skin" }
    HAND_PARTS[#HAND_PARTS + 1] = { { 0.05, 0.036, 0.05 }, { 0.29, y, 0 }, "skinDark" }
    HAND_PARTS[#HAND_PARTS + 1] = { { 0.045, 0.022, 0.055 }, { 0.02 + (i - 1.5) * 0.058, 0.108, -0.13 }, "plate" }
end

local GRIP_R = CFrame.new(0.3, 0.02, 0.05) * CFrame.Angles(0.5, 0.16, 0) -- 손바닥은 손잡이 옆, 손가락은 앞을 감싼다
local SPIN_AXIS = { grenade = "z", acid = "z", disc = "y" } -- 원통이 누운 방향이 원본과 다른 총

-- 소버린: 총 아래에서 받치는 손 (팔뚝 방향 · 손바닥 방향)
local function handBasis(fore, palm)
    local z = fore.Unit
    local y = -(palm - z * palm:Dot(z)).Unit
    return CFrame.fromMatrix(Vector3.zero, y:Cross(z), y, z)
end
local SOV_L = CFrame.new(-0.705, -1.245, -1.89 + 1.98) * handBasis(Vector3.new(-0.5, -0.6, 0.62), Vector3.new(0.05, 0.9, 0.44))
local SOV_R = CFrame.new(1.095, -1.275, -1.68 + 1.98) * handBasis(Vector3.new(0.52, -0.6, 0.6), Vector3.new(0.02, 0.9, 0.42))

local function newPart(parent, name, size, color, neon, shape)
    local p = Instance.new("Part")
    p.Name = name
    p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow, p.Massless = true, false, false, false, false, true
    p.Material = neon and Enum.Material.Neon or Enum.Material.SmoothPlastic
    p.Color = color
    if shape then p.Shape = shape end
    p.Size = size
    p.Parent = parent
    return p
end

local function addHand(vm, side, size)
    local mirror = side == "L" and 1 or -1 -- 손가락이 총을 감싸는 쪽
    for _, h in ipairs(HAND_PARTS) do
        local sz = Vector3.new(h[1][1], h[1][2], h[1][3]) * size
        vm.list[#vm.list + 1] = {
            part = newPart(vm.folder, "Hand" .. side, sz, C[h[3]], h[3] == "band"),
            hand = side, base = CFrame.new(Vector3.new(h[2][1] * mirror, h[2][2], h[2][3]) * size), baseSize = sz, baseTr = 0,
        }
    end
end

-- ── 효과: 원본의 김 · 불꽃 조각 · 빛 · 고리 (총에 붙어 다닌다) ──────────────────────────
local function emitter(parent, texture, color, light)
    local e = Instance.new("ParticleEmitter")
    e.Enabled = false
    e.Texture = texture
    e.Color = ColorSequence.new(color)
    e.LightEmission = light
    e.LockedToPart = true
    e.Parent = parent
    return e
end
local function hex(n) return Color3.fromRGB(bit32.rshift(n, 16) % 256, bit32.rshift(n, 8) % 256, n % 256) end

local function buildFx(vm, def)
    local spec = Motions.FX[def.id]
    if def.id == "sovereign" then
        spec = {
            glow = { { at = { 0.06, 0.95 }, anc = "core", col = 0x38e8ff, size = 1.1, op = 0.5 } },
            bits = { { at = { 0.1, 0.9 }, anc = "core", col = 0xffc23d, rate = 0.05, n = 2, spd = 0.7, life = 0.5, size = 0.03, grav = -0.4 } },
            ring = {
                { at = 0.82, anc = "core", col = 0xffc23d, size = 2.6, life = 0.4, op = 0.9 },
                { at = 0.85, anc = "core", col = 0x38e8ff, size = 3.2, life = 0.45, op = 0.8 },
                { at = 0.88, anc = "core", col = 0xff5df0, size = 3.8, life = 0.5, op = 0.7 },
            },
        }
    end
    vm.fxSpec, vm.fxList, vm.fxWas = spec, {}, 0
    if not spec then return end
    local function anchor(which)
        local p = newPart(vm.folder, "FxAnchor", Vector3.one * 0.12, Color3.new(1, 1, 1))
        p.Transparency = 1
        return p, vm.anchor[which] or vm.anchor.muzzle
    end
    for _, e in ipairs(spec.steam or {}) do
        local p, at = anchor(e.anc)
        local em = emitter(p, "rbxasset://textures/particles/smoke_main.dds", hex(e.col), 0.55)
        local s = e.size * 2.2
        em.Size = NumberSequence.new(s * 0.55, s * 1.9)
        em.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1 - e.op * 0.9), NumberSequenceKeypoint.new(1, 1) })
        em.Lifetime = NumberRange.new(e.life * 0.9, e.life * 1.5)
        em.Rate = 1 / e.rate
        em.Speed = NumberRange.new(0.5, 1)
        em.SpreadAngle = Vector2.new(35, 35)
        em.RotSpeed = NumberRange.new(-90, 90)
        em.Rotation = NumberRange.new(0, 360)
        vm.fxList[#vm.fxList + 1] = { kind = "emit", part = p, at = at, from = e.at[1], to = e.at[2], em = em }
    end
    for _, e in ipairs(spec.bits or {}) do
        local p, at = anchor(e.anc)
        local em = emitter(p, "rbxasset://textures/particles/sparkles_main.dds", hex(e.col), 1)
        local s = e.size * 4
        em.Size = NumberSequence.new(s, s * 0.2)
        em.Lifetime = NumberRange.new(e.life * 0.75, e.life * 1.2)
        em.Rate = (e.n or 3) / e.rate
        em.Speed = NumberRange.new(e.spd * 1.5, e.spd * 3.6)
        em.SpreadAngle = Vector2.new(180, 180)
        em.Acceleration = Vector3.new(0, -(e.grav or 2.2) * 3, 0)
        em.Brightness = 1.5
        vm.fxList[#vm.fxList + 1] = { kind = "emit", part = p, at = at, from = e.at[1], to = e.at[2], em = em }
    end
    for _, e in ipairs(spec.glow or {}) do
        local at = vm.anchor[e.anc or "core"] or vm.anchor.muzzle
        local col = hex(e.col)
        local p = newPart(vm.folder, "FxGlow", Vector3.one, col, true, Enum.PartType.Ball)
        local halo = newPart(vm.folder, "FxHalo", Vector3.one, col, true, Enum.PartType.Ball)
        p.Transparency, halo.Transparency = 1, 1
        local light = Instance.new("PointLight")
        light.Color, light.Range, light.Brightness = col, 7, 0
        light.Parent = p
        vm.fxList[#vm.fxList + 1] = { kind = "glow", part = p, halo = halo, light = light, at = at, from = e.at[1], to = e.at[2], size = e.size, op = e.op }
    end
    for _, e in ipairs(spec.ring or {}) do
        local p, at = anchor(e.anc)
        local gui = Instance.new("BillboardGui")
        gui.LightInfluence, gui.Brightness, gui.Enabled = 0, 2.5, false
        local ring = Instance.new("Frame")
        ring.AnchorPoint, ring.Position, ring.Size, ring.BackgroundTransparency = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromScale(0.94, 0.94), 1
        local corner = Instance.new("UICorner")
        corner.CornerRadius = UDim.new(1, 0)
        corner.Parent = ring
        local stroke = Instance.new("UIStroke")
        stroke.Color, stroke.Thickness = hex(e.col), 3
        stroke.Parent = ring
        ring.Parent = gui
        gui.Parent = p
        vm.fxList[#vm.fxList + 1] = { kind = "ring", part = p, at = at, from = e.at, life = e.life, size = e.size, op = e.op, gui = gui, stroke = stroke }
    end
end

-- ── 총을 새로 들 때 ──────────────────────────────────────────────────────────────
function ReloadRig.attach(vm, def)
    local spec = WeaponModels.spec(def.id)
    local find, mags = {}, {}
    for _, p in ipairs(spec.parts) do find[p.n] = find[p.n] or p end
    local sum, n = Vector3.zero, 0
    vm.pivot = {}
    for _, e in ipairs(vm.list) do
        if e.group then -- 쌍권총: 권총 한 자루의 좌표로 되돌려 둔다 (자리는 손이 정한다)
            e.base = CFrame.new(e.group == "R" and -0.36 or 0.36, 0, 0) * e.base
        end
        if e.special == "mag" then
            mags[#mags + 1] = e
            sum += e.base.Position
            n += 1
        end
    end
    vm.pivot.mag = n > 0 and sum / n or Vector3.new(0, -0.45, -0.1)

    local bodyZ, bodyY = spec.body.size[3] / 2, -spec.body.size[2] / 2
    local barrel, pump, bolt = find.Barrel, find.Pump, find.Bolt or find.Breech or find.Charger
    local muzzle = find.Muzzle.pos
    local coreP = find.VoidOrb or find.BlackCore or find.GoldRing or find.OmegaCore or find.Core
    -- 당길 노리쇠가 없는 총: 원본처럼 몸통 왼쪽 뒤에 장전 손잡이를 단다
    local moving = spec.dual or def.id == "sovereign" or def.id == "sniper"
    for _, e in ipairs(vm.list) do moving = moving or e.special == "bolt" or e.special == "charge" end
    if not moving then
        local w, h = spec.body.size[1], spec.body.size[2]
        local at = CFrame.new(-w / 2 - 0.03, h * 0.22, bodyZ * 0.45)
        for _, q in ipairs({ { Vector3.new(0.07, 0.08, 0.24), CFrame.identity, Color3.fromRGB(58, 68, 84) }, { Vector3.new(0.15, 0.055, 0.09), CFrame.new(-0.05, 0, 0.1) * CFrame.Angles(0, 0, 0.2), def.glow or def.color } }) do
            local part = newPart(vm.folder, "ChargeHandle", q[1], q[3], false)
            vm.list[#vm.list + 1] = { part = part, base = at * q[2], baseSize = q[1], baseTr = 0, special = "charge" }
        end
        bolt = bolt or { pos = { 0, 0, bodyZ * 0.45 } } -- 왼손이 이 손잡이까지 간다
    end
    vm.anchor = {
        muzzle = CFrame.new(muzzle[1], muzzle[2], muzzle[3]), mag = CFrame.new(vm.pivot.mag),
        rear = CFrame.new(0, 0.12, bodyZ * 0.5), breech = CFrame.new(0, 0.12, bodyZ * 0.5),
        vent = CFrame.new(0, 0.35, -0.3), top = CFrame.new(0, 0.45, -0.3),
        core = coreP and CFrame.new(coreP.pos[1], coreP.pos[2], coreP.pos[3]) or CFrame.new(0, 0.1, -0.8),
    }

    -- 왼손이 받치는 자리: 펌프나 총열 덮개 아래
    local rest
    if spec.dual or spec.arch == "pistol" then
        rest = Vector3.new(-0.1, -0.52, 0.12)
    elseif pump then
        rest = Vector3.new(0, pump.pos[2] - 0.36, pump.pos[3])
    elseif barrel and (spec.arch == "rifle" or spec.arch == "smg" or spec.arch == "sniper") then
        local tip = barrel.pos[3] - barrel.size[1] / 2
        rest = Vector3.new(0, bodyY - 0.22, -bodyZ - (-bodyZ - tip) * 0.24)
    else
        rest = Vector3.new(0, bodyY - 0.27, -bodyZ * 0.92)
    end
    vm.rest = rest
    -- 원본의 앞뒤 거리(0 → 탄창 0.16 → 노리쇠 0.46)를 이 총의 부품 자리에 맞춘다
    vm.reachMag = math.max(0.25, vm.pivot.mag.Z + 0.05 - rest.Z)
    vm.reachBolt = math.max(vm.reachMag + 0.3, (bolt and bolt.pos[3] or 0.2) - 0.05 - rest.Z)
    local grip = find.Grip
    vm.gripCF = CFrame.new(grip and Vector3.new(grip.pos[1], grip.pos[2] - 0.02, grip.pos[3]) or Vector3.new(0, -0.38, 0.5)) * GRIP_R
    vm.gripY, vm.gripZ = grip and grip.pos[2] or -0.4, (grip and grip.pos[3] or 0.3) + 0.04

    local size = spec.dual and 1.62 or HAND
    vm.handSize = size
    addHand(vm, "R", size)
    addHand(vm, "L", size)
    -- 왼손에 드는 새 탄창 (탄창이 없는 총은 포탄 · 작살)
    if not spec.dual then
        local held
        if def.id == "rocket" or def.id == "harpoon" then
            local long = def.id == "harpoon"
            held = newPart(vm.folder, "HeldMag", long and Vector3.new(1.5, 0.09, 0.09) or Vector3.new(0.95, 0.26, 0.26), def.glow or def.color, false, Enum.PartType.Cylinder)
            vm.heldCF = CFrame.new(0, -0.06 * size, -0.2 * size) * CFrame.Angles(0, 0, rad(90))
        elseif mags[1] and def.id ~= "revolver" and def.id ~= "crossbow" then
            held = mags[1].part:Clone()
            held.Name = "HeldMag"
            held.Size = mags[1].baseSize
            held.Parent = vm.folder
            vm.heldCF = CFrame.new(0, -0.06 * size, -0.2 * size) * mags[1].base.Rotation
        end
        if held then
            vm.list[#vm.list + 1] = { part = held, hand = "M", base = vm.heldCF, baseSize = held.Size, baseTr = 0 }
        end
    end
    buildFx(vm, def)
end

-- ── 이번 프레임의 자세 ──────────────────────────────────────────────────────────

-- 재장전 시계. 누른 순간(predict) 바로 시작하고, 서버의 끝 시각이 오면 거기에 맞춰 끝난다
--   서버가 혼자 시작한 재장전(마지막 탄)은 소식이 온 순간부터 0 에서 시작한다. 답이 없으면(거절) 되돌린다
function ReloadRig.predict(vm, len, now)
    if not vm.rl then vm.rl = { from = now, len = math.max(0.05, len), till = now + 0.6 } end
end
function ReloadRig.clock(vm, on, endT, now) -- 진행도 0~1, 재장전 중이 아니면 nil
    local r = vm.rl
    if on then
        if not r or (r.endT and r.endT ~= endT) then
            r = { from = now, len = 1 }
            vm.rl = r
        end
        if not r.endT then
            if endT <= now then return math.clamp((now - r.from) / r.len, 0, 1) end -- 끝 시각이 아직 지난번 값이다
            r.endT = endT
        end
        return math.clamp((now - r.from) / math.max(0.05, r.endT - r.from), 0, 1)
    end
    if r and not r.endT and now < (r.till or 0) then return math.clamp((now - r.from) / r.len, 0, 1) end
    vm.rl = nil
    return nil
end

-- 재장전 소리 단계(총마다 다르다 — ReloadMotions.stages). 총이 안 보이는 3인칭에서도 소리는 나야 해서 자세 계산과 따로 부른다
function ReloadRig.sound(vm, k, onStage)
    if not k then vm.stageK = nil return end
    if vm.stageK == nil or k < vm.stageK - 0.25 then -- 서버 시각에 맞추며 조금 되돌아간 것은 새 재장전이 아니다
        vm.stage, vm.stages = 0, Motions.stages(vm.weaponId)
    end
    vm.stageK = k
    while vm.stages[vm.stage + 1] and k >= vm.stages[vm.stage + 1][1] do
        vm.stage += 1
        local s = vm.stages[vm.stage]
        if k - s[1] <= 0.12 then onStage(s[2]) end -- 한참 지난 소리는 버린다
    end
end

function ReloadRig.step(vm, def, k, dt)
    local P = {
        k = k, magVis = true, arrowVis = true,
        rig = { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 }, lh = { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 },
        mdl = CFrame.identity, mdlScale = 1,
    }
    vm.flick = math.max(0, (vm.flick or 0) - dt * 7)
    local dual = def.id == "twin"
    if k then
        if dual then
            -- 두 권총을 함께 내려 바깥으로 벌리고 총구를 든 채 탄창 두 개를 같이 갈아 끼운다
            local dip = kf(k, { { 0, 0 }, { 0.1, 0.08 }, { 0.28, 0.15 }, { 0.62, 0.14 }, { 0.84, 0.05 }, { 1, 0 } })
            P.rig.y, P.rig.rx = -dip * 0.3, dip * 1.5
            P.rig.z = -dip * 1.6 -- 갈아 끼우는 손이 화면에 들어오게 앞으로 내민다
            P.spread = kf(k, { { 0, 0 }, { 0.14, 1 }, { 0.6, 1 }, { 0.86, 0.15 }, { 1, 0 } })
            P.magVis = not (k > 0.26 and k < 0.5)
            P.mag = { 0, k < 0.5 and -0.4 * smoothstep(0.06, 0.26, k) or -0.16 * (1 - smoothstep(0.5, 0.64, k)), 0, 0, 0, 0 }
        elseif def.id == "sovereign" then
            local t = os.clock()
            local rise = kf(k, { { 0, 0 }, { 0.03, 0.16 }, { 0.14, 1 }, { 0.70, 1 }, { 0.82, 0.99 }, { 0.92, 0.64 }, { 0.98, 0.06 }, { 1, 0 } })
            local punch = k > 0.82 and math.sin(math.min(1, (k - 0.82) / 0.16) * math.pi) * (1 - k) * 5 or 0
            P.hands = kf(k, { { 0, 0 }, { 0.07, 0.06 }, { 0.22, 1 }, { 0.70, 1 }, { 0.82, 0.9 }, { 0.93, 0.3 }, { 0.98, 0 }, { 1, 0 } })
            P.rig.x = -0.305 * rise + math.sin(t * 1.85 + 1.1) * 0.013 * rise
            P.rig.y = 0.375 * rise + math.sin(t * 2.55) * 0.019 * rise
            P.rig.z = -0.24 * rise + punch * 0.07
            P.mdl = CFrame.Angles((-0.08 + math.sin(t * 2.1) * 0.05) * rise + punch * 0.1, (0.62 + math.sin(t * 1.6 + 0.7) * 0.07) * rise,
                (-0.1 + math.sin(t * 2.8 + 0.4) * 0.09) * rise)
            P.mdlScale = 1 - 0.28 * rise
            P.core, P.coreTurn = 1 + rise * (0.3 + math.sin(t * 9) * 0.06) + punch * 0.5, t * 3 * rise
            P.ring, P.ringTurn = 1 + 0.25 * rise - 0.36 * smoothstep(0.6, 0.9, k) * rise, 0
        else
            Motions.run(def.id, k, P)
            -- 이식판 총은 원본보다 커서, 탄창을 가는 손이 화면에 들어오게 들어서 앞으로 내민다
            local show = smoothstep(0, 0.12, k) * (1 - smoothstep(0.8, 1, k))
            P.rig.x += (math.max(0, P.rig.rz) * 0.28 - 0.1) * show -- 왼쪽으로 기울이는 총은 개머리판이 화면을 가리지 않게 오른쪽으로
            P.rig.y += 0.17 * show
            P.rig.z -= 0.34 * show
        end
    end

    local r = P.rig
    P.px, P.py, P.pz, P.rx, P.ry, P.rz = r.x * RIG, r.y * RIG, r.z * RIG, r.rx, r.ry, r.rz

    -- 두 손의 자리
    local lh = P.lh
    if dual then
                vm.gunR, vm.gunL = CFrame.identity, CFrame.identity
        for _, g in ipairs({ { "R", 1 }, { "L", -1 } }) do
            local sg, spread = g[2], P.spread or 0
            local up = (vm.side == (sg == 1 and 1 or 2) and vm.flick or 0) * 0.2
            local cf = CFrame.new(sg * DUAL_X, 0.02, spread * 0.15 + up * 0.5)
                * CFrame.Angles(-0.02 + spread * 0.6 + up, sg * 0.08, sg * (0.03 + spread * 0.5))
            vm["gun" .. g[1]] = cf
            vm["hand" .. g[1]] = cf * CFrame.new(sg * 0.27, vm.gripY, vm.gripZ) * CFrame.Angles(0.4, sg * 0.2, 0)
        end
    else
        local z = lh.z
        if z <= 0 then
            z *= REACH
        elseif z <= 0.16 then
            z = z / 0.16 * vm.reachMag
        else
            z = vm.reachMag + (z - 0.16) / 0.3 * (vm.reachBolt - vm.reachMag)
        end
        vm.handR = vm.gripCF
        vm.handL = CFrame.new(vm.rest + Vector3.new(lh.x * REACH - 0.14, lh.y * REACH * 0.75, z)) * CFrame.Angles(1.25 + lh.rx, -0.5 + lh.ry, 0.1 + lh.rz)
        if P.hands then
            vm.handR = vm.handR:Lerp(SOV_R, P.hands)
            vm.handL = vm.handL:Lerp(SOV_L, P.hands)
        end
    end
    local m = P.mag
    if m then
        local pivot = vm.pivot.mag
        local axis = SPIN_AXIS[def.id] or P.magAxis
        local turn = P.magSpin or 0
        P.magCF = CFrame.new(pivot + Vector3.new(m[1], m[2], m[3]) * MAG) * CFrame.Angles(m[4], m[5], m[6])
            * CFrame.Angles(axis == "x" and turn or 0, axis == "y" and turn or 0, axis == "z" and turn or 0) * CFrame.new(-pivot)
    end
    return P
end

-- 부품 하나의 자리와 투명도. gun = 총의 기준, rig = 손과 총이 함께 매달린 기준
function ReloadRig.place(vm, e, P, gun, kick)
    if e.hand then
        if e.hand == "M" then
            return gun * vm.handL * e.base, P.lmVis and 0 or 1
        end
        local hand = e.hand == "R" and vm.handR or vm.handL
        return gun * hand * e.base, e.baseTr
    end
    local base, tr, sp = e.base, e.baseTr or 0, e.special
    if sp == "mag" then
        if not P.magVis then tr = 1 end
        if P.magCF then base = P.magCF * base end
    elseif sp == "arrow" then
        if not P.arrowVis then tr = 1 end
        if P.arrow then base = CFrame.new(0, P.arrow[1] * MAG, P.arrow[2] * MAG) * base end
    elseif sp == "bolt" or sp == "charge" then
        base = CFrame.new(0, 0, (P.charge or 0) * MAG + (sp == "bolt" and math.min(0.26, kick * 0.42) or 0)) * base
    elseif sp == "arm" then -- 저격총 볼트: 손잡이를 들어 올리고 뒤로 당긴다
        local open = (P.bolt or 0) / 1.55
        base = CFrame.new(0, 0.13, open * 0.3 + math.min(0.26, kick * 0.42)) * CFrame.Angles(0, 0, open * 1.2) * CFrame.new(0, -0.13, 0) * base
    elseif sp == "sel" then
        base *= CFrame.Angles(-(P.sel or 0), 0, 0)
    elseif sp == "spin" then
        base = CFrame.Angles(0, 0, vm.spinA + (P.spin or 0)) * base
    elseif sp == "core" then
        base *= CFrame.Angles(0, P.coreTurn or 0, 0)
    elseif sp == "ring" then
        base *= CFrame.Angles(P.ringTurn or 0, 0, 0)
    end
    local scale = P.mdlScale * (sp == "core" and P.core or sp == "ring" and P.ring or 1)
    if e.special ~= "fx" and (scale ~= 1 or e.scaled) then
        e.part.Size = e.baseSize * scale
        e.scaled = scale ~= 1
    end
    if e.group then
        return gun * (e.group == "R" and vm.gunR or vm.gunL) * base, tr
    end
    if P.mdlScale ~= 1 then base = base.Rotation + base.Position * P.mdlScale end
    return gun * P.mdl * base, tr
end

function ReloadRig.fx(vm, P, gun)
    local k = P.k
    if not k and not vm.fxOn then return end
    vm.fxOn = k ~= nil
    local now = os.clock()
    for _, f in ipairs(vm.fxList) do
        local live = k ~= nil and k >= f.from and k <= (f.to or 1)
        local cf = gun * P.mdl * f.at
        if f.kind == "emit" then
            f.part.CFrame = cf
            f.em.Enabled = live
        elseif f.kind == "glow" then
            local op = live and math.sin(math.pi * (k - f.from) / (f.to - f.from)) * f.op or 0
            local size = f.size * (0.88 + 0.16 * math.sin(now * 24))
            f.part.Size, f.halo.Size = Vector3.one * size * 0.5, Vector3.one * size * 1.05
            f.part.Transparency, f.halo.Transparency = 1 - op * 0.75, 1 - op * 0.3
            f.part.CFrame, f.halo.CFrame = cf, cf
            f.light.Brightness = op * 5
        else
            if k and k >= f.from and k < f.from + 0.08 and not f.t0 then f.t0 = now end
            if not k or k < f.from then f.t0 = nil end
            local u = f.t0 and (now - f.t0) / f.life or 1
            f.gui.Enabled = u < 1
            if u < 1 then
                f.part.CFrame = cf
                local s = f.size * (0.35 + 0.65 * (1 - (1 - u) * (1 - u))) * 1.1
                f.gui.Size = UDim2.fromScale(s, s)
                f.stroke.Transparency = 1 - (1 - u) * math.min(1, f.op * 1.3)
            end
        end
    end
end

function ReloadRig.hide(vm)
    if not vm.fxOn then return end
    vm.fxOn = false
    for _, f in ipairs(vm.fxList) do
        if f.kind == "emit" then
            f.em.Enabled = false
        elseif f.kind == "glow" then
            f.part.Transparency, f.halo.Transparency, f.light.Brightness = 1, 1, 0
        else
            f.gui.Enabled = false
        end
    end
end

return ReloadRig
