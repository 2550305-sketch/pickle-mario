--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — OutfitBuilder (ModuleScript, ReplicatedStorage.Shared)
--
--  의상 정의(Outfits) → 캐릭터에 용접하는 입체 파츠. 좌표는 그 부위 크기에 대한 비율이라
--  R15 · R6 · 체형이 달라도 맞는다. (서버 OutfitApplier 와 상점 3D 미리 보기 ItemPreview 가 같이 쓴다)
-- ============================================================================

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Outfits = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Outfits"))

local OutfitBuilder = {}

local V, CF, A, rad = Vector3.new, CFrame.new, CFrame.Angles, math.rad
local UP = A(0, 0, rad(90)) -- 원기둥(축 X)을 세운다

-- 한 부위에 붙는 파츠를 만드는 함수를 돌려준다.
--   add(이름, 모양, 크기, 위치, 색, { rot, neon, tr }) — 크기·위치는 target 기준 축척 k 배
local function maker(folder, target, k)
    return function(name, shape, size, pos, color, o)
        o = o or {}
        local p = Instance.new("Part")
        p.Name = name
        p.CanCollide, p.CanQuery, p.CanTouch, p.Massless, p.CastShadow = false, false, false, true, false
        p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
        p.Size = size * k
        p.Color = color
        p.Material = o.neon and Enum.Material.Neon or Enum.Material.SmoothPlastic
        p.Reflectance = o.neon and 0 or (o.reflect or 0.04)
        p.Transparency = o.tr or 0
        if shape == "ell" then -- 타원체
            local m = Instance.new("SpecialMesh")
            m.MeshType = Enum.MeshType.Sphere
            m.Parent = p
        elseif shape == "cyl" then
            p.Shape = Enum.PartType.Cylinder
        elseif shape == "wedge" then
            p.Shape = Enum.PartType.Wedge
        end
        p.CFrame = target.CFrame * CF(pos * k) * (o.rot or CFrame.identity)
        p.Parent = folder
        local w = Instance.new("WeldConstraint")
        w.Part0, w.Part1 = target, p
        w.Parent = p
        return p
    end
end

-- 단위 원기둥: 세운 통 (지름 d · 높이 h)
local function tube(add, name, d, h, y, color, o)
    o = o or {}
    o.rot = (o.rot or CFrame.identity) * UP
    return add(name, "cyl", V(h, d, d), V(o.x or 0, y, o.z or 0), color, o)
end

-- 얼굴을 덮는 투구의 기본형: 둥근 껍데기 · 이마판 · 턱 가리개 · 발광 바이저 · 귀 원판
local function helmet(add, a, b, c, o)
    o = o or {}
    add("HatMain", "ell", V(1.34, 1.3, 1.42), V(0, 0.1, 0.03), a, { reflect = 0.08 })
    add("HatBrow", "block", V(0.96, 0.13, 0.4), V(0, 0.33, -0.53), b, { rot = A(rad(-22), 0, 0) })
    add("HatJaw", "block", V(0.84, 0.32, 0.46), V(0, -0.34, -0.42), b, { rot = A(rad(12), 0, 0) })
    if not o.noVisor then add("HatVisor", "ell", V(1.2, 0.26, 1.36), V(0, 0.09, -0.12), c, { neon = true }) end
    for _, s in ipairs({ -1, 1 }) do
        add("HatEar", "cyl", V(0.14, 0.44, 0.44), V(0.64 * s, 0.05, 0.05), b)
        add("HatEarGlow", "cyl", V(0.05, 0.2, 0.2), V(0.72 * s, 0.05, 0.05), c, { neon = true })
    end
end

local HATS = {}
function HATS.adm_helm(add, a, b, c, d)
    helmet(add, a, b, c)
    add("HatCrest", "wedge", V(0.12, 0.42, 1.15), V(0, 0.83, 0.16), c, { neon = true })
    add("HatCrestBase", "wedge", V(0.24, 0.3, 1.2), V(0, 0.72, 0.18), b)
    for _, s in ipairs({ -1, 1 }) do
        add("HatWing", "wedge", V(0.08, 0.62, 0.42), V(0.72 * s, 0.5, 0.22), d, { rot = A(rad(18), 0, rad(-16 * s)), reflect = 0.15 })
        add("HatWingGlow", "wedge", V(0.05, 0.44, 0.26), V(0.79 * s, 0.48, 0.24), c, { rot = A(rad(18), 0, rad(-16 * s)), neon = true })
        add("HatCheek", "block", V(0.1, 0.34, 0.5), V(0.5 * s, -0.27, -0.42), a, { rot = A(0, rad(14 * s), 0) })
    end
end
function HATS.hat_wizard(add, a, b, c)
    tube(add, "HatBrim", 1.9, 0.08, 0.42, b)
    tube(add, "HatBand", 1.16, 0.16, 0.54, c, { neon = true })
    for i = 0, 4 do
        tube(add, i == 0 and "HatMain" or "HatCone", 1.1 - i * 0.21, 0.3, 0.68 + i * 0.27, a, { x = i * i * 0.018, rot = A(0, 0, rad(-3 * i)) })
    end
    add("HatStar", "ell", V(0.2, 0.2, 0.2), V(0.36, 1.98, 0), c, { neon = true })
end
function HATS.hat_top(add, a, b, c)
    tube(add, "HatBrim", 1.66, 0.08, 0.46, a)
    tube(add, "HatMain", 1.06, 0.86, 0.92, a, { reflect = 0.1 })
    tube(add, "HatBand", 1.1, 0.16, 0.6, c, { neon = true })
end
function HATS.hat_crown(add, a, b, c, d)
    tube(add, "HatMain", 1.18, 0.26, 0.56, a, { reflect = 0.25 })
    tube(add, "HatRim", 1.24, 0.07, 0.46, b, { reflect = 0.2 })
    for i = 0, 7 do
        local r = A(0, rad(i * 45), 0)
        add("HatSpike", "wedge", V(0.22, 0.34, 0.08), r * V(0, 0.84, -0.54), a, { rot = r * A(0, rad(90), 0), reflect = 0.25 })
        add("HatGem", "ell", V(0.13, 0.13, 0.13), r * V(0, 0.57, -0.6), i % 2 == 0 and c or d, { neon = true })
    end
end
function HATS.hat_halo(add, a, _, c)
    for i = 0, 15 do
        local r = A(rad(8), rad(i * 22.5), 0)
        add(i == 0 and "HatMain" or "HatHalo", "block", V(0.27, 0.09, 0.09), V(0, 1.02, 0) + r * V(0, 0, -0.62), i % 2 == 0 and a or c, { rot = r, neon = true })
    end
end
function HATS.hat_visor(add, a, b, c, d)
    add("HatVisor", "ell", V(1.2, 0.3, 1.26), V(0, 0.12, -0.08), c, { neon = true, tr = 0.1 })
    add("HatMain", "ell", V(1.24, 0.14, 1.2), V(0, 0.29, -0.04), a)
    for _, s in ipairs({ -1, 1 }) do
        add("HatArm", "block", V(0.08, 0.2, 0.6), V(0.6 * s, 0.12, 0.05), b)
        add("HatArmGlow", "block", V(0.04, 0.05, 0.5), V(0.66 * s, 0.12, 0.05), d, { neon = true })
    end
end
function HATS.hat_mohawk(add, a, b, c)
    for i = 0, 6 do
        local t = rad(-58 + i * 27)
        add(i == 0 and "HatMain" or "HatHair", "wedge", V(0.17, 0.62 - math.abs(i - 2) * 0.05, 0.3), V(0, 0.08 + math.cos(t) * 0.72, math.sin(t) * 0.7), i % 3 == 0 and b or (i % 3 == 1 and a or c), { rot = A(t, 0, 0) })
    end
end
function HATS.hat_chef(add, a, b, c)
    tube(add, "HatMain", 1.12, 0.42, 0.62, a)
    tube(add, "HatBand", 1.16, 0.12, 0.48, c)
    for i = 0, 5 do add("HatPuff", "ell", V(0.66, 0.6, 0.66), A(0, rad(i * 60), 0) * V(0, 1.02, -0.36), i % 2 == 0 and a or b:Lerp(a, 0.6)) end
    add("HatPuffTop", "ell", V(0.9, 0.66, 0.9), V(0, 1.16, 0), a)
end
function HATS.hat_pirate(add, a, b, c, d)
    add("HatMain", "ell", V(1.2, 0.8, 1.2), V(0, 0.56, 0), a)
    for i = 0, 2 do
        local r = A(0, rad(60 + i * 120), 0)
        add("HatBrim", "block", V(1.6, 0.5, 0.09), r * V(0, 0.6, -0.56), b, { rot = r * A(rad(-14), 0, 0) })
        add("HatTrim", "block", V(1.62, 0.06, 0.11), r * V(0, 0.86, -0.62), d, { rot = r * A(rad(-14), 0, 0) })
    end
    add("HatSkull", "ell", V(0.28, 0.28, 0.12), V(0, 0.62, -0.68), c, { neon = true })
end
function HATS.hat_beanie(add, a, b, c)
    add("HatMain", "ell", V(1.24, 1.16, 1.24), V(0, 0.36, 0.02), a)
    tube(add, "HatBand", 1.28, 0.2, 0.34, b)
    add("HatPom", "ell", V(0.32, 0.32, 0.32), V(0, 1, 0.02), c)
end
function HATS.hat_tactical(add, a, b, c)
    add("HatMain", "ell", V(1.22, 0.92, 1.24), V(0, 0.4, 0.02), a)
    add("HatBill", "ell", V(1.02, 0.09, 0.86), V(0, 0.36, -0.68), b, { rot = A(rad(8), 0, 0) })
    add("HatPatch", "block", V(0.34, 0.2, 0.05), V(0, 0.6, -0.55), c, { rot = A(rad(24), 0, 0), neon = true })
    add("HatButton", "ell", V(0.12, 0.08, 0.12), V(0, 0.87, 0.02), b)
end
function HATS.hat_knight(add, a, b, c, d)
    helmet(add, a, b, c, { noVisor = true })
    add("HatFace", "ell", V(1.16, 0.86, 1.3), V(0, -0.04, -0.12), a, { reflect = 0.14 })
    add("HatVisor", "block", V(0.82, 0.07, 0.1), V(0, 0.12, -0.72), c, { neon = true })
    for i = -2, 2 do add("HatVent", "block", V(0.05, 0.16, 0.08), V(i * 0.13, -0.16, -0.73), d) end
    add("HatPlume", "wedge", V(0.14, 0.46, 1), V(0, 0.86, 0.22), c)
end
function HATS.hat_kabuto(add, a, b, c, d)
    helmet(add, a, b, d, { noVisor = true })
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, 3 do add("HatCrest", "block", V(0.12, 0.26, 0.06), V((0.12 + i * 0.13) * s, 0.62 + i * i * 0.07 + i * 0.06, -0.66), c, { rot = A(0, 0, rad((-62 + i * 16) * s)), neon = true }) end
        add("HatGuard", "wedge", V(0.1, 0.4, 0.5), V(0.7 * s, 0.1, -0.2), d, { rot = A(0, rad(-20 * s), 0) })
    end
    for i = 0, 2 do add("HatNeck", "ell", V(1.42 + i * 0.12, 0.14, 1.2), V(0, -0.16 - i * 0.14, 0.26), i % 2 == 0 and b or d) end
end
function HATS.hat_viking(add, a, b, c, d)
    helmet(add, a, b, d, { noVisor = true })
    add("HatNose", "block", V(0.14, 0.42, 0.1), V(0, 0.08, -0.72), b)
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, 3 do
            add("HatHorn", "cyl", V(0.3, 0.3 - i * 0.065, 0.3 - i * 0.065), V((0.76 + i * 0.13) * s, 0.36 + i * i * 0.09, 0), c, { rot = A(0, 0, rad(i * 24 * s)) })
        end
    end
end
function HATS.dmk_helm(add, a, b, c, d)
    HATS.hat_viking(add, a, b, d, c)
    add("HatVisor", "block", V(0.8, 0.08, 0.1), V(0, 0.12, -0.7), c, { neon = true })
    add("HatCrest", "wedge", V(0.14, 0.5, 1), V(0, 0.84, 0.16), c, { neon = true })
end
function HATS.hat_duck(add, a, b, c, d)
    add("HatMain", "ell", V(1.5, 1.46, 1.5), V(0, 0.14, 0), a)
    add("HatBill", "ell", V(0.72, 0.18, 0.72), V(0, -0.02, -0.8), c)
    add("HatBillLow", "ell", V(0.6, 0.12, 0.56), V(0, -0.13, -0.74), b)
    for _, s in ipairs({ -1, 1 }) do add("HatEye", "ell", V(0.2, 0.26, 0.12), V(0.32 * s, 0.32, -0.67), d) end
    add("HatTuft", "wedge", V(0.12, 0.3, 0.34), V(0, 0.94, 0.06), b)
end
function HATS.hat_box(add, a, b, c, d)
    add("HatMain", "block", V(1.36, 1.3, 1.36), V(0, 0.1, 0), a)
    add("HatTape", "block", V(0.26, 1.32, 1.38), V(0, 0.1, 0), c)
    for _, s in ipairs({ -1, 1 }) do
        add("HatEye", "block", V(0.26, 0.18, 0.05), V(0.32 * s, 0.18, -0.7), d, { neon = true })
        add("HatFlap", "block", V(0.6, 0.05, 1.3), V(0.86 * s, 0.86, 0), b, { rot = A(0, 0, rad(32 * s)) })
    end
end
function HATS.hat_toilet(add, a, b, c, d)
    tube(add, "HatMain", 1.4, 0.9, 0.16, a, { reflect = 0.12 })
    tube(add, "HatSeat", 1.56, 0.12, 0.64, b)
    tube(add, "HatWater", 1.16, 0.06, 0.7, c, { neon = true })
    add("HatTank", "block", V(1.2, 0.94, 0.42), V(0, 0.98, 0.78), a)
    add("HatHandle", "block", V(0.26, 0.07, 0.07), V(-0.4, 1.22, 0.53), d, { reflect = 0.3 })
end
function HATS.hat_pickle(add, a, b, c, d)
    add("HatMain", "ell", V(1.48, 1.66, 1.48), V(0, 0.2, 0), a)
    for i = 0, 7 do add("HatBump", "ell", V(0.2, 0.2, 0.2), A(0, rad(i * 45 + 22), 0) * V(0, i % 2 * 0.5, -0.71), b) end
    add("HatBar", "block", V(0.7, 0.1, 0.06), V(0, 0.76, -0.56), c, { neon = true, rot = A(rad(28), 0, 0) })
    for _, s in ipairs({ -1, 1 }) do
        add("HatEye", "ell", V(0.32, 0.36, 0.16), V(0.28 * s, 0.24, -0.69), Color3.new(1, 1, 1))
        add("HatPupil", "ell", V(0.14, 0.18, 0.1), V(0.26 * s, 0.22, -0.77), d)
    end
    add("HatSmile", "block", V(0.4, 0.07, 0.06), V(0, -0.14, -0.73), d)
end
function HATS.hat_gasmask(add, a, b, c, d)
    add("HatMain", "ell", V(1.32, 1.3, 1.36), V(0, 0.08, 0.02), a)
    for _, s in ipairs({ -1, 1 }) do
        local face = A(0, rad(90), 0)
        add("HatLensRim", "cyl", V(0.14, 0.46, 0.46), V(0.28 * s, 0.2, -0.62), b, { rot = A(0, rad(-14 * s), 0) * face })
        add("HatLens", "cyl", V(0.16, 0.34, 0.34), V(0.28 * s, 0.2, -0.64), c, { rot = A(0, rad(-14 * s), 0) * face, neon = true })
        add("HatFilter", "cyl", V(0.34, 0.36, 0.36), V(0.36 * s, -0.32, -0.62), d, { rot = A(0, rad(-34 * s), 0) * face })
    end
    add("HatSnout", "cyl", V(0.3, 0.34, 0.34), V(0, -0.24, -0.72), b, { rot = A(0, rad(90), 0) })
end
function HATS.hat_ninja(add, a, b, c, d)
    add("HatMain", "ell", V(1.32, 1.34, 1.36), V(0, 0.08, 0.02), a)
    add("HatSlit", "ell", V(1.16, 0.26, 1.3), V(0, 0.12, -0.08), b)
    for _, s in ipairs({ -1, 1 }) do
        add("HatEye", "block", V(0.24, 0.06, 0.06), V(0.24 * s, 0.13, -0.71), c, { neon = true, rot = A(0, 0, rad(10 * s)) })
        add("HatTie", "block", V(0.14, 0.7, 0.05), V(0.14 * s, -0.2, 0.74), d, { rot = A(rad(-14), 0, rad(14 * s)) })
    end
end

function OutfitBuilder.hat(folder, body, def)
    local head = body.head
    local k = math.min(head.Size.X, head.Size.Y, 1.6)
    local add = maker(folder, head, k)
    local a, c = Outfits.mainColor(def), Outfits.accentColor(def)
    local b, d = Outfits.partColor(def, "b", a:Lerp(Color3.new(), 0.35)), Outfits.partColor(def, "d", c)
    local fn = HATS[def.id]
    if fn then fn(add, a, b, c, d)
    elseif def.cover then
        helmet(add, a, b, c)
    else
        HATS.hat_tactical(add, a, b, c)
    end
end

local ARMORED = { overlord = true, knight = true, samurai = true, tactical = true, cyber = true, winter = true }

function OutfitBuilder.top(folder, body, def)
    local a, c = Outfits.mainColor(def), Outfits.accentColor(def)
    local b, d = Outfits.partColor(def, "b", a:Lerp(Color3.new(), 0.35)), Outfits.partColor(def, "d", c)
    local torso = body.torsos[1]
    if not torso then return end
    local ts = torso.Size
    local add = maker(folder, torso, 1)
    local front, armored = -ts.Z * 0.5, def.adminOnly or ARMORED[def.set]
    if armored then
        add("TopPlate", "ell", V(ts.X * 1.08, ts.Y * 0.8, ts.Z * 1.34), V(0, ts.Y * 0.14, 0), a, { reflect = 0.08 })
        for i = 0, 1 do add("TopAbs", "block", V(ts.X * (0.56 - i * 0.08), ts.Y * 0.13, 0.16), V(0, -ts.Y * (0.24 + i * 0.16), front - 0.05), b) end
        front -= ts.Z * 0.17
    else
        add("TopPlate", "block", V(ts.X * 0.62, ts.Y * 0.5, 0.1), V(0, ts.Y * 0.1, front - 0.03), b)
        add("TopSeam", "block", V(0.06, ts.Y * 0.86, 0.06), V(0, 0, front - 0.1), c)
    end
    add("TopCollar", "ell", V(ts.X * 0.62, ts.Y * 0.2, ts.Z * 1.02), V(0, ts.Y * 0.5, 0), b)
    if def.adminOnly then
        add("TopCoreRim", "cyl", V(0.16, 0.56, 0.56), V(0, ts.Y * 0.17, front - 0.02), d, { rot = A(0, rad(90), 0), reflect = 0.2 })
        add("TopCore", "ell", V(0.38, 0.38, 0.26), V(0, ts.Y * 0.17, front - 0.08), c, { neon = true })
        for _, s in ipairs({ -1, 1 }) do
            add("TopVein", "block", V(ts.X * 0.3, 0.06, 0.07), V(ts.X * 0.27 * s, ts.Y * 0.27, front + 0.09), c, { rot = A(0, rad(-24 * s), rad(24 * s)), neon = true })
            add("TopThruster", "cyl", V(ts.Y * 0.62, 0.34, 0.34), V(0.38 * s, ts.Y * 0.08, ts.Z * 0.5 + 0.24), b, { rot = UP })
            add("TopThrusterGlow", "cyl", V(0.1, 0.24, 0.24), V(0.38 * s, -ts.Y * 0.26, ts.Z * 0.5 + 0.24), c, { rot = UP, neon = true })
        end
        add("TopSpine", "block", V(0.12, ts.Y * 0.7, 0.12), V(0, ts.Y * 0.06, ts.Z * 0.5 + 0.26), c, { neon = true })
    else
        add("TopEmblem", armored and "ell" or "block", V(0.26, 0.26, 0.08), V(-ts.X * 0.2, ts.Y * 0.24, front - 0.06), c, { neon = (def.glowParts or 0) > 0 })
    end
    for _, arm in ipairs(body.arms) do
        local n, sz = arm.Name, arm.Size
        local s = n:find("Left") and -1 or 1
        local on = maker(folder, arm, 1)
        local r6 = n == "Left Arm" or n == "Right Arm"
        if n:find("Upper") or r6 then
            if armored then
                on("Pauldron", "ell", V(sz.X * 1.5, 0.72, sz.Z * 1.4), V(0.08 * s, sz.Y * 0.36, 0), a, { rot = A(0, 0, rad(-14 * s)), reflect = 0.08 })
                on("PauldronTrim", "ell", V(sz.X * 1.54, 0.12, sz.Z * 1.44), V(0.08 * s, sz.Y * 0.36 - 0.14, 0), def.adminOnly and c or b, { rot = A(0, 0, rad(-14 * s)), neon = def.adminOnly })
                if def.adminOnly then on("PauldronFin", "wedge", V(0.08, 0.36, 0.6), V((sz.X * 0.5 + 0.16) * s, sz.Y * 0.36 + 0.28, 0.08), d, { rot = A(0, 0, rad(-24 * s)), reflect = 0.15 }) end
            else
                on("Cuff", "block", V(sz.X * 1.06, 0.14, sz.Z * 1.06), V(0, sz.Y * 0.2, 0), b)
            end
        end
        if n:find("Lower") then
            on("Bracer", armored and "ell" or "block", V(sz.X * (armored and 1.36 or 1.06), sz.Y * (armored and 0.8 or 0.16), sz.Z * (armored and 1.36 or 1.06)), V(0, armored and 0 or -sz.Y * 0.36, 0), b)
            if def.adminOnly then on("BracerGlow", "block", V(0.06, sz.Y * 0.5, 0.08), V((sz.X * 0.68) * s, 0, 0), c, { neon = true }) end
        end
    end
end

function OutfitBuilder.bottom(folder, body, def)
    local a, c = Outfits.mainColor(def), Outfits.accentColor(def)
    local b = Outfits.partColor(def, "b", a:Lerp(Color3.new(), 0.35))
    local armored = def.adminOnly or ARMORED[def.set]
    if body.hip then
        local hs = body.hip.Size
        local add = maker(folder, body.hip, 1)
        add("Belt", "block", V(hs.X * 1.05, 0.2, hs.Z * 1.08), V(0, hs.Y * 0.28, 0), b)
        add("Buckle", "block", V(0.32, 0.2, 0.08), V(0, hs.Y * 0.28, -hs.Z * 0.54 - 0.03), c, { neon = armored })
    end
    for i, leg in ipairs(body.legs) do
        local n, sz = leg.Name, leg.Size
        local s = n:find("Left") and -1 or 1
        local on = maker(folder, leg, 1)
        local f = -sz.Z * 0.5
        if n:find("Upper") or not n:find("Lower") then
            on("LegStripe" .. i, "block", V(0.06, sz.Y * 0.56, sz.Z * 0.3), V((sz.X * 0.5 + 0.03) * s, 0, 0), c, { neon = (def.glowParts or 0) > 0 })
            if armored then on("ThighPlate", "ell", V(sz.X * 1.02, sz.Y * 0.62, 0.3), V(0, sz.Y * 0.06, f), a, { reflect = 0.08 }) end
        end
        if n:find("Lower") then
            if armored then
                on("Knee", "ell", V(sz.X * 0.86, 0.42, 0.42), V(0, sz.Y * 0.4, f + 0.02), b)
                on("Shin", "ell", V(sz.X * 1.06, sz.Y * 0.86, 0.4), V(0, -sz.Y * 0.08, f + 0.04), a, { reflect = 0.08 })
                on("ShinGlow", "block", V(0.07, sz.Y * 0.4, 0.06), V(0, -sz.Y * 0.08, f - 0.16), c, { neon = true })
            else
                on("Hem", "block", V(sz.X * 1.06, 0.12, sz.Z * 1.06), V(0, -sz.Y * 0.38, 0), b)
            end
        end
    end
end

-- 몸 색 + 파츠 한 번에 (안 입은 부위는 nil)
function OutfitBuilder.dress(folder, body, hatDef, topDef, bottomDef)
    if hatDef then OutfitBuilder.hat(folder, body, hatDef) end
    if topDef then
        local main = Outfits.mainColor(topDef)
        for _, p in ipairs(body.torsos) do p.Color = main end
        if body.hip then body.hip.Color = main end -- R15 허리: 바지를 입으면 아래에서 바지 색으로 덮는다
        for _, p in ipairs(body.arms) do p.Color = main end
        OutfitBuilder.top(folder, body, topDef)
    end
    if bottomDef then
        local main = Outfits.mainColor(bottomDef)
        for _, p in ipairs(body.legs) do p.Color = main end
        if body.hip then body.hip.Color = main end
        OutfitBuilder.bottom(folder, body, bottomDef)
    end
end

return OutfitBuilder
