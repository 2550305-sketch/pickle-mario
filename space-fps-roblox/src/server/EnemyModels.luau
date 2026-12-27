--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — EnemyModels (ModuleScript, ServerScriptService.Server)
--
--  적 · 보스 · 봇의 겉모습. 원본 웹의 emScout20 · emStalker20 · emSpitter20 · emDetonator20 ·
--  emDrone20 · buildHumanoid+emArmor20 · buildBossModel 을 파츠로 옮긴 것.
--    · 단위는 미터(배율 1 기준), 앞은 -Z. 피격 판정은 ModeService 의 Body/Head 가 맡는다.
--    · lead = false 인 파츠만 서버가 매번 움직인다 (다리 · 촉수 · 로터 · 고리). 나머지는 용접.
-- ============================================================================

local EnemyModels = {}

local NEON = Enum.Material.Neon
local WHITE, BLACK = Color3.new(1, 1, 1), Color3.new()
local V, A, rad = Vector3.new, CFrame.Angles, math.rad
local FRONT = { 0, 90, 0 } -- 가로 원기둥(축 X)을 앞뒤(Z)로 눕힌다

local function hex(h)
    return typeof(h) == "Color3" and h or Color3.fromRGB(bit32.band(bit32.rshift(h, 16), 255), bit32.band(bit32.rshift(h, 8), 255), bit32.band(h, 255))
end
local function lighter(c, k) return hex(c):Lerp(WHITE, k) end
local function darker(c, k) return hex(c):Lerp(BLACK, k) end

-- 한 개체에 파츠를 다는 도구 모음
local function kit(rec, make)
    local K = {}
    -- o: rot(도) · neon · mat · tr · reflect · big(그림자+피격 번쩍임) · lead
    function K.add(name, shape, size, pos, color, o)
        o = o or {}
        local p = make(rec, name, shape, size, pos, o.rot, color, o.neon and NEON or o.mat, o.lead)
        local ex = rec.extras[#rec.extras]
        ex.baseT = o.tr or 0
        p.Transparency = ex.baseT
        p.Reflectance = o.neon and 0 or (o.reflect or 0.05)
        if o.big then
            p.CastShadow = true
            ex.flash = true
        end
        return ex
    end
    -- 두 점을 잇는 둥근 막대
    function K.seg(name, a, b, d, color, o)
        o = o or {}
        local p0, p1 = V(a[1], a[2], a[3]), V(b[1], b[2], b[3])
        local dir = (p1 - p0).Unit
        local axis = V(0, 1, 0):Cross(dir)
        local cf = axis.Magnitude < 1e-4 and CFrame.identity or CFrame.fromAxisAngle(axis.Unit, math.acos(math.clamp(dir.Y, -1, 1)))
        local x, y, z = cf:ToEulerAnglesXYZ()
        o.rot = { math.deg(x), math.deg(y), math.deg(z) }
        local m = (p0 + p1) / 2
        return K.add(name, o.shape or "vcyl", { d, (p1 - p0).Magnitude, d * (o.flat or 1) }, { m.X, m.Y, m.Z }, color, o)
    end
    -- 고리: 짧은 막대 n 개 (rot 은 고리 면의 기울기)
    function K.ring(name, R, th, pos, n, color, o)
        o = o or {}
        local base = o.tilt and A(rad(o.tilt[1]), rad(o.tilt[2]), rad(o.tilt[3])) or CFrame.identity
        for i = 0, n - 1 do
            local cf = base * A(0, i / n * math.pi * 2, 0)
            local q = cf * V(0, 0, R)
            local x, y, z = cf:ToEulerAnglesXYZ()
            K.add(name, "box", { 2 * R * math.tan(math.pi / n) * 1.05, o.h or th, th }, { pos[1] + q.X, pos[2] + q.Y, pos[3] + q.Z }, color,
                { rot = { math.deg(x), math.deg(y), math.deg(z) }, neon = o.neon, lead = o.lead, tr = o.tr })
        end
    end
    -- 회전·흔들림의 축이 되는 보이지 않는 파츠
    function K.hub(name, pos, o)
        local ex = K.add(name, "box", { 0.05, 0.05, 0.05 }, pos, 0, { tr = 1, lead = false })
        for k, v in pairs(o or {}) do ex[k] = v end
        return ex
    end
    function K.emit(ex, props)
        local e = Instance.new("ParticleEmitter")
        e.Rate, e.LightEmission, e.LightInfluence = 10, 1, 0
        for k, v in pairs(props) do e[k] = v end
        e.Parent = ex.part
        ex.fx = ex.fx or {}
        table.insert(ex.fx, e)
    end
    function K.light(ex, color, brightness, range)
        local l = Instance.new("PointLight")
        l.Color, l.Brightness, l.Range, l.Shadows = hex(color), brightness, range, false
        l.Parent = ex.part
        ex.fx = ex.fx or {}
        table.insert(ex.fx, l)
    end
    K.sc = rec.scale * 3 -- 미터 → studs
    return K
end

local function fade(a, b)
    return NumberSequence.new({ NumberSequenceKeypoint.new(0, a), NumberSequenceKeypoint.new(1, b) })
end
local function flame(K, ex, color, size)
    K.emit(ex, { Color = ColorSequence.new(hex(color)), Size = fade(size * K.sc, 0), Transparency = fade(0.3, 1), Lifetime = NumberRange.new(0.25, 0.4),
        Speed = NumberRange.new(3, 5), Rate = 14, EmissionDirection = Enum.NormalId.Bottom, SpreadAngle = Vector2.new(8, 8) })
end

-- ── 스카우트: 떠다니는 구체 정찰기 · 바이저 · 자이로 고리 ─────────────────────────────
local function scout(rec, K)
    local y, col = 1.12, rec.color
    K.add("Hull", "ell", { 0.74, 0.74, 0.74 }, { 0, y, 0 }, 0x4a86b0, { big = true, reflect = 0.14 })
    K.add("HullBand", "vcyl", { 0.765, 0.07, 0.765 }, { 0, y - 0.12, 0 }, 0x243442)
    for i = 0, 2 do
        local a = i / 3 * math.pi * 2 + math.pi
        local sx, cz = math.sin(a + 1.05), math.cos(a + 1.05)
        K.add("ShellPlate", "ell", { 0.34, 0.5, 0.34 }, { sx * 0.24, y + 0.06, cz * 0.24 }, 0x243442, { reflect = 0.1 })
        K.add("Pod", "vcyl", { 0.15, 0.2, 0.15 }, { sx * 0.33, y - 0.22, cz * 0.33 }, 0x243442)
        K.add("PodGlow", "ell", { 0.11, 0.16, 0.11 }, { sx * 0.33, y - 0.33, cz * 0.33 }, col, { neon = true })
    end
    K.add("Dome", "ell", { 0.46, 0.34, 0.46 }, { 0, y + 0.28, 0 }, 0xbfefff, { reflect = 0.25 })
    K.add("DomeRim", "vcyl", { 0.5, 0.04, 0.5 }, { 0, y + 0.27, 0 }, col, { neon = true })
    K.add("Antenna", "vcyl", { 0.03, 0.26, 0.03 }, { 0, y + 0.52, 0 }, 0x243442)
    K.add("AntennaTip", "ball", { 0.08 }, { 0, y + 0.67, 0 }, col, { neon = true })
    K.add("VisorFrame", "ell", { 0.7, 0.24, 0.6 }, { 0, y + 0.03, -0.1 }, 0x141c26)
    K.add("Core", "ell", { 0.66, 0.12, 0.6 }, { 0, y + 0.03, -0.115 }, col, { neon = true })
    for _, s in ipairs({ -1, 1 }) do K.add(s < 0 and "EyeL" or "EyeR", "ball", { 0.1 }, { 0.12 * s, y + 0.03, -0.385 }, 0xeaffff, { neon = true }) end
    K.add("Nozzle", "ell", { 0.26, 0.3, 0.26 }, { 0, y - 0.36, 0 }, 0x243442)
    flame(K, K.add("NozzleGlow", "ell", { 0.16, 0.18, 0.16 }, { 0, y - 0.48, 0 }, col, { neon = true }), col, 0.2)
    local gyro = K.hub("Gyro", { 0, y, 0 }, { spin = 1.7 })
    K.ring("GyroRing", 0.53, 0.028, { 0, y, 0 }, 12, 0xbfefff, { tilt = { 22, 0, 0 }, lead = gyro })
    K.ring("GyroGlow", 0.6, 0.018, { 0, y, 0 }, 12, col, { tilt = { -26, 0, 18 }, lead = gyro, neon = true })
    rec.bob = 0.07
end

-- ── 스토커: 네발 갑각 사냥체 · 등 가시 · 독침 꼬리 ─────────────────────────────────
local function stalker(rec, K)
    local y, shell, dark, bone, glow = 0.70, 0xc8324e, 0x6a1628, 0xffe6ee, 0xff5d7f
    rec.headZ = -0.68 -- 머리 판정을 앞으로 내민 머리에 맞춘다
    K.add("Carapace", "ell", { 0.6, 0.46, 0.96 }, { 0, y, 0 }, shell, { big = true, reflect = 0.1 })
    K.add("CarapaceTop", "ell", { 0.54, 0.34, 0.9 }, { 0, y + 0.09, 0.02 }, dark, { reflect = 0.1 })
    K.add("Belly", "ell", { 0.46, 0.3, 0.74 }, { 0, y - 0.11, 0 }, 0x140a10)
    for i = 0, 4 do
        local z, h = -0.32 + i * 0.17, 0.4 - i * 0.035
        for _, s in ipairs({ -1, 1 }) do
            K.add("Spine", "ell", { 0.08, h, 0.1 }, { s * (0.1 + i * 0.006), y + 0.27, z }, bone, { rot = { 16, 0, -17 * s } })
        end
        K.add("SpinePlate", "ell", { 0.16, 0.1, 0.17 }, { 0, y + 0.235, z }, shell)
    end
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, 2 do K.add("Vein", "box", { 0.03, 0.035, 0.13 }, { 0.292 * s, y + 0.03, -0.2 + i * 0.2 }, glow, { neon = true }) end
    end
    K.seg("Neck", { 0, y + 0.02, -0.36 }, { 0, y + 0.22, -0.62 }, 0.2, dark)
    local hy, hz = y + 0.27, -0.72
    K.add("Skull", "ell", { 0.35, 0.28, 0.46 }, { 0, hy, hz }, shell, { big = true, reflect = 0.1 })
    K.add("SkullTop", "ell", { 0.31, 0.2, 0.42 }, { 0, hy + 0.06, hz + 0.02 }, dark)
    K.add("Brow", "wedge", { 0.3, 0.07, 0.24 }, { 0, hy + 0.1, hz - 0.12 }, dark)
    K.add("Jaw", "ell", { 0.24, 0.1, 0.36 }, { 0, hy - 0.13, hz - 0.07 }, dark, { rot = { -10, 0, 0 } })
    K.add("Core", "ell", { 0.18, 0.07, 0.2 }, { 0, hy - 0.08, hz - 0.12 }, glow, { neon = true })
    for _, s in ipairs({ -1, 1 }) do
        K.add(s < 0 and "EyeL" or "EyeR", "ell", { 0.1, 0.06, 0.08 }, { 0.09 * s, hy + 0.045, hz - 0.18 }, 0xffd0dc, { neon = true, rot = { 0, 0, 18 * s } })
        K.add("EyeSmall", "ball", { 0.05 }, { 0.14 * s, hy + 0.01, hz - 0.12 }, glow, { neon = true })
        K.add("Horn", "ell", { 0.07, 0.34, 0.07 }, { 0.11 * s, hy + 0.18, hz + 0.08 }, bone, { rot = { 38, 0, -20 * s } })
        K.add("Fang", "ell", { 0.04, 0.13, 0.04 }, { 0.07 * s, hy - 0.1, hz - 0.21 }, bone)
    end
    local tail = K.hub("Tail", { 0, y + 0.08, 0.42 }, { sway = 0.45, swayRate = 3.2 })
    local px, py = { 0, y + 0.08, 0.40 }, nil
    for i = 0, 3 do
        py = { 0, px[2] + 0.05 + i * 0.045, px[3] + 0.19 - i * 0.02 }
        K.seg("TailSeg", px, py, 0.15 - i * 0.022, i % 2 == 0 and shell or dark, { lead = tail })
        K.add("TailSpike", "ell", { 0.05, 0.15, 0.05 }, { 0, py[2] + 0.05, py[3] }, bone, { rot = { 34, 0, 0 }, lead = tail })
        px = py
    end
    K.add("Sting", "ell", { 0.09, 0.28, 0.09 }, { 0, px[2] + 0.12, px[3] + 0.03 }, glow, { rot = { -18, 0, 0 }, neon = true, lead = tail })
    for i, q in ipairs({ { -1, -0.27, 0 }, { 1, -0.27, math.pi }, { -1, 0.28, math.pi }, { 1, 0.28, 0 } }) do
        local s, z = q[1], q[2]
        local x = 0.27 * s
        K.add("Shoulder", "ball", { 0.26 }, { x, y - 0.02, z }, dark)
        local leg = K.hub("Leg" .. i, { x, y - 0.03, z }, { swing = 1, phaseOff = q[3], pivot = 0 })
        K.seg("Thigh", { x, y - 0.03, z }, { x + 0.1 * s, y - 0.3, z - 0.05 }, 0.14, shell, { lead = leg })
        K.add("Knee", "ball", { 0.14 }, { x + 0.1 * s, y - 0.31, z - 0.05 }, bone, { lead = leg })
        K.seg("Shin", { x + 0.1 * s, y - 0.31, z - 0.05 }, { x + 0.08 * s, 0.07, z + 0.02 }, 0.09, dark, { lead = leg })
        K.add("Claw", "ell", { 0.15, 0.1, 0.27 }, { x + 0.08 * s, 0.06, z - 0.05 }, 0x140a10, { lead = leg })
        K.add("ClawTip", "wedge", { 0.13, 0.05, 0.1 }, { x + 0.08 * s, 0.04, z - 0.2 }, bone, { lead = leg })
    end
end

-- ── 스피터: 공중에 뜬 산성 주머니 · 분출구 · 촉수 ───────────────────────────────────
local function spitter(rec, K)
    local y, sac, dark, glow = 1.16, 0x8ac22e, 0x4e7a1e, rec.color
    K.add("Sac", "ell", { 0.84, 0.78, 0.84 }, { 0, y, 0 }, sac, { big = true, reflect = 0.08 })
    K.add("SacTop", "ell", { 0.76, 0.52, 0.76 }, { 0, y + 0.15, 0 }, dark, { reflect = 0.06 })
    K.add("SacRim", "vcyl", { 0.85, 0.045, 0.85 }, { 0, y + 0.02, 0 }, 0xb8ff8a, { reflect = 0.2 })
    K.add("SacRim", "vcyl", { 0.75, 0.04, 0.75 }, { 0, y - 0.18, 0 }, 0xb8ff8a, { reflect = 0.2 })
    for i = 0, 4 do
        local a = i / 5 * math.pi * 2
        local sx, cz = math.sin(a), math.cos(a)
        K.add("Crown", "ell", { 0.1, 0.36 + (i % 2) * 0.1, 0.1 }, { sx * 0.2, y + 0.42, cz * 0.2 }, dark, { rot = { math.deg(cz * 0.4), 0, math.deg(-sx * 0.4) } })
        K.add("CrownTip", "ball", { 0.07 }, { sx * 0.27, y + 0.58 + (i % 2) * 0.04, cz * 0.27 }, glow, { neon = true })
    end
    for i = 0, 6 do
        local a, h = i / 7 * math.pi * 2 + 0.5, -0.12 + (i % 3) * 0.13
        local R = 0.42 * math.sqrt(1 - (h / 0.4) ^ 2)
        K.add("Blister", "ball", { 0.1 + (i % 2) * 0.05 }, { math.cos(a) * R, y + h, math.sin(a) * R }, glow, { neon = true })
    end
    K.add("Snout", "cyl", { 0.24, 0.28 }, { 0, y - 0.04, -0.42 }, dark, { rot = FRONT })
    K.add("SnoutRim", "cyl", { 0.06, 0.34 }, { 0, y - 0.04, -0.54 }, 0xb8ff8a, { rot = FRONT, reflect = 0.2 })
    K.add("Core", "cyl", { 0.05, 0.22 }, { 0, y - 0.04, -0.565 }, 0xcaff9a, { rot = FRONT, neon = true })
    for _, s in ipairs({ -1, 1 }) do
        K.add("EyeSocket", "ball", { 0.2 }, { 0.2 * s, y + 0.17, -0.32 }, 0x22330e)
        K.add(s < 0 and "EyeL" or "EyeR", "ell", { 0.14, 0.1, 0.1 }, { 0.2 * s, y + 0.17, -0.4 }, 0xf4ffb0, { neon = true, rot = { 0, 0, 20 * s } })
    end
    for i = 0, 4 do
        local a = i / 5 * math.pi * 2 + 0.6
        local cx, cz = math.cos(a), math.sin(a)
        local root = { cx * 0.24, y - 0.28, cz * 0.24 }
        local t = K.hub("Tentacle" .. i, root, { idle = 0.22, phaseOff = a })
        local p0 = root
        for k = 0, 2 do
            local out = 0.28 + k * 0.05 - (k == 2 and 0.08 or 0)
            local p1 = { cx * out, p0[2] - 0.2, cz * out }
            K.seg("TentacleSeg", p0, p1, 0.12 - k * 0.025, k % 2 == 0 and sac or dark, { lead = t })
            K.add("TentacleJoint", "ball", { 0.11 - k * 0.022 }, p1, dark, { lead = t })
            p0 = p1
        end
        K.add("TentacleTip", "ball", { 0.09 }, { p0[1], p0[2] - 0.04, p0[3] }, glow, { neon = true, lead = t })
    end
    K.emit(K.add("Drip", "ell", { 0.3, 0.16, 0.3 }, { 0, y - 0.36, 0 }, glow, { neon = true }), { Color = ColorSequence.new(hex(glow)), Size = fade(0.07 * K.sc, 0.02 * K.sc),
        Lifetime = NumberRange.new(0.5, 0.8), Speed = NumberRange.new(0.5, 1.5), Rate = 7, EmissionDirection = Enum.NormalId.Bottom, Acceleration = V(0, -14, 0) })
    rec.bob = 0.09
end

-- ── 디토네이터: 달걀형 폭탄 · 가시 · 피스톤 다리 · 타는 심지 ─────────────────────────
local function detonator(rec, K)
    local y, shell, dark, trim, glow = 0.86, 0xe0922a, 0x7a4614, 0xffcf8a, rec.color
    K.add("Shell", "ell", { 0.72, 0.84, 0.74 }, { 0, y, 0 }, shell, { big = true, reflect = 0.12 })
    K.add("ShellCap", "ell", { 0.6, 0.42, 0.62 }, { 0, y + 0.235, 0 }, dark, { reflect = 0.1 })
    K.add("ShellBase", "ell", { 0.6, 0.42, 0.62 }, { 0, y - 0.235, 0 }, dark)
    for i = -1, 1 do
        local R = 0.36 * math.sqrt(1 - (i * 0.16 / 0.42) ^ 2)
        K.add("Band", "vcyl", { R * 2 + 0.025, i == 0 and 0.06 or 0.035, R * 2 + 0.045 }, { 0, y + i * 0.16, 0 }, i == 0 and 0x1a120a or trim, { reflect = 0.2 })
    end
    for i = 0, 7 do
        local a = i / 8 * math.pi * 2
        K.add("WarnMark", "box", { 0.13, 0.045, 0.03 }, { math.sin(a) * 0.368, y, math.cos(a) * 0.378 }, 0xffe066, { neon = true, rot = { 0, math.deg(a), 0 } })
        if i ~= 2 and i ~= 6 then
            K.add("Spike", "ell", { 0.09, 0.28, 0.09 }, { math.cos(a) * 0.4, y + math.sin(a) * 0.45, 0.04 }, trim, { rot = { 0, 0, math.deg(a) - 90 }, reflect = 0.2 })
        end
    end
    K.add("FuseBase", "vcyl", { 0.24, 0.12, 0.24 }, { 0, y + 0.44, 0 }, dark)
    K.add("FuseRim", "vcyl", { 0.2, 0.04, 0.2 }, { 0, y + 0.51, 0 }, trim, { reflect = 0.2 })
    K.seg("FuseCord", { 0, y + 0.5, 0 }, { 0.05, y + 0.66, 0.03 }, 0.05, 0xd8c8a8)
    local fuse = K.add("Fuse", "ball", { 0.1 }, { 0.055, y + 0.68, 0.03 }, 0xfff0b8, { neon = true })
    K.emit(fuse, { Color = ColorSequence.new(hex(0xfff2b0), hex(0xff6a1e)), Size = fade(0.06 * K.sc, 0), Lifetime = NumberRange.new(0.2, 0.45), Speed = NumberRange.new(4, 8),
        SpreadAngle = Vector2.new(70, 70), Acceleration = V(0, -16, 0), Rate = 22 })
    K.light(fuse, 0xffb03a, 1.6, 10)
    K.add("IrisRim", "cyl", { 0.1, 0.36 }, { 0, y - 0.02, -0.35 }, 0x1a120a, { rot = FRONT })
    K.add("Iris", "cyl", { 0.1, 0.28 }, { 0, y - 0.02, -0.365 }, glow, { rot = FRONT, neon = true })
    K.add("IrisGap", "cyl", { 0.1, 0.21 }, { 0, y - 0.02, -0.375 }, 0x1a120a, { rot = FRONT })
    K.add("Core", "ell", { 0.15, 0.15, 0.1 }, { 0, y - 0.02, -0.42 }, 0xfff0b8, { neon = true })
    for _, s in ipairs({ -1, 1 }) do
        K.add(s < 0 and "EyeL" or "EyeR", "ell", { 0.13, 0.06, 0.06 }, { 0.14 * s, y + 0.22, -0.3 }, 0xfff0b8, { neon = true, rot = { 0, 0, 24 * s } })
        local x = 0.18 * s
        local leg = K.hub("Leg", { x, y - 0.28, 0 }, { swing = s, pivot = 0 })
        K.add("Hip", "ball", { 0.17 }, { x, y - 0.28, 0 }, 0x160d06, { lead = leg })
        K.add("PistonTop", "vcyl", { 0.14, 0.2, 0.14 }, { x, y - 0.4, 0 }, dark, { lead = leg })
        K.add("PistonRim", "vcyl", { 0.17, 0.04, 0.17 }, { x, y - 0.5, 0 }, trim, { lead = leg, reflect = 0.2 })
        K.add("PistonRod", "vcyl", { 0.08, 0.24, 0.08 }, { x, y - 0.62, 0 }, 0xc8d0d8, { lead = leg, reflect = 0.3 })
        K.add("Foot", "ell", { 0.24, 0.16, 0.38 }, { x, 0.07, -0.05 }, 0x160d06, { lead = leg })
        K.add("Toe", "box", { 0.17, 0.05, 0.08 }, { x, 0.07, -0.21 }, trim, { lead = leg })
        local arm = K.hub("Arm", { 0.35 * s, y + 0.12, -0.03 }, { swing = -s, pivot = 0 })
        K.add("ArmJoint", "ball", { 0.15 }, { 0.36 * s, y + 0.12, -0.03 }, 0x160d06, { lead = arm })
        K.seg("ArmUpper", { 0.36 * s, y + 0.12, -0.03 }, { 0.5 * s, y - 0.1, -0.08 }, 0.08, dark, { lead = arm })
        K.seg("ArmLower", { 0.5 * s, y - 0.1, -0.08 }, { 0.46 * s, y - 0.24, -0.28 }, 0.07, shell, { lead = arm })
        for _, c in ipairs({ -1, 1 }) do K.add("Pincer", "ell", { 0.04, 0.05, 0.18 }, { 0.46 * s + 0.045 * c, y - 0.25, -0.36 }, trim, { lead = arm, rot = { 0, 14 * c, 0 } }) end
    end
end

-- ── 와스프 드론: 유선형 동체 · 로터 4개 · 미사일 포드 · 붉은 센서 ────────────────────
local function drone(rec, K)
    local y, hull, dark, trim, glow = 1.18, 0xd4a83e, 0x3a3440, 0xffe0a0, 0x7df9ff
    K.add("Hull", "ell", { 0.5, 0.42, 0.78 }, { 0, y, 0 }, hull, { big = true, reflect = 0.14 })
    K.add("HullKeel", "ell", { 0.4, 0.3, 0.68 }, { 0, y - 0.1, 0.02 }, dark)
    K.add("Canopy", "ell", { 0.28, 0.22, 0.44 }, { 0, y + 0.14, -0.1 }, 0x22505a, { reflect = 0.4 })
    K.add("Stripe", "box", { 0.06, 0.03, 0.42 }, { 0, y + 0.2, 0.18 }, 0x14161c, { rot = { 14, 0, 0 } })
    for _, sx in ipairs({ -1, 1 }) do
        for _, sz in ipairs({ -1, 1 }) do
            local rx, rz = 0.52 * sx, 0.46 * sz
            K.seg("RotorArm", { 0.18 * sx, y, 0.18 * sz }, { rx, y + 0.02, rz }, 0.09, dark)
            K.add("ArmGlow", "ball", { 0.07 }, { 0.36 * sx, y + 0.05, 0.33 * sz }, glow, { neon = true })
            K.add("Motor", "vcyl", { 0.13, 0.14, 0.13 }, { rx, y + 0.05, rz }, hull)
            K.add("RotorDisc", "vcyl", { 0.52, 0.012, 0.52 }, { rx, y + 0.13, rz }, sx * sz > 0 and 0x9df6ff or 0xffe8b0, { neon = true, tr = 0.8 })
            K.add("RotorGuard", "vcyl", { 0.56, 0.03, 0.56 }, { rx, y + 0.1, rz }, 0x14161c, { tr = 0.55 })
            local bl = K.add("Rotor", "box", { 0.48, 0.014, 0.05 }, { rx, y + 0.14, rz }, 0x14161c, { lead = false })
            bl.spin = 26 * sx * sz
        end
        K.add("MissilePod", "cyl", { 0.34, 0.16 }, { 0.2 * sx, y - 0.2, 0.02 }, dark, { rot = FRONT })
        K.add("MissileTip", "ell", { 0.12, 0.12, 0.2 }, { 0.2 * sx, y - 0.2, -0.17 }, 0xff3d55)
        K.add("Barrel", "cyl", { 0.26, 0.05 }, { 0.07 * sx, y - 0.2, -0.32 }, 0x14161c, { rot = FRONT })
        K.add("TailFin", "wedge", { 0.03, 0.22, 0.2 }, { 0.09 * sx, y + 0.14, 0.38 }, trim, { rot = { 0, 0, -22 * sx } })
        K.add(sx < 0 and "EyeL" or "EyeR", "ell", { 0.05, 0.09, 0.05 }, { 0.14 * sx, y + 0.03, -0.33 }, 0xffd0d6, { neon = true, rot = { 0, 0, 24 * sx } })
    end
    K.add("LensRim", "cyl", { 0.08, 0.2 }, { 0, y - 0.02, -0.38 }, 0x14161c, { rot = FRONT })
    K.add("Core", "ell", { 0.13, 0.13, 0.1 }, { 0, y - 0.02, -0.43 }, 0xff3d55, { neon = true })
    flame(K, K.add("Thruster", "ell", { 0.2, 0.12, 0.28 }, { 0, y - 0.24, 0.1 }, glow, { neon = true }), glow, 0.16)
    rec.bob = 0.08
end

-- ── 소총 (들고 있는 무기) ──────────────────────────────────────────────────────────
local function rifle(K, x, y, z, k, body, glow)
    K.add("GunBody", "box", { 0.1 * k, 0.16 * k, 0.5 * k }, { x, y, z }, body)
    K.add("GunTop", "box", { 0.07 * k, 0.05 * k, 0.44 * k }, { x, y + 0.1 * k, z }, 0x11151c)
    K.add("GunStock", "wedge", { 0.08 * k, 0.17 * k, 0.24 * k }, { x, y - 0.01 * k, z + 0.35 * k }, 0x11151c)
    K.add("GunBarrel", "cyl", { 0.42 * k, 0.07 * k }, { x, y + 0.02 * k, z - 0.44 * k }, 0x3a4452, { rot = FRONT, reflect = 0.2 })
    K.add("GunMuzzle", "cyl", { 0.12 * k, 0.11 * k }, { x, y + 0.02 * k, z - 0.66 * k }, 0x11151c, { rot = FRONT })
    K.add("GunMuzzleGlow", "cyl", { 0.02 * k, 0.07 * k }, { x, y + 0.02 * k, z - 0.725 * k }, glow, { rot = FRONT, neon = true })
    K.add("GunMag", "box", { 0.07 * k, 0.22 * k, 0.12 * k }, { x, y - 0.17 * k, z - 0.06 * k }, 0x11151c, { rot = { 14, 0, 0 } })
    K.add("GunScope", "cyl", { 0.2 * k, 0.07 * k }, { x, y + 0.165 * k, z + 0.02 * k }, 0x11151c, { rot = FRONT })
    for _, s in ipairs({ -1, 1 }) do K.add("GunStrip", "box", { 0.012 * k, 0.03 * k, 0.36 * k }, { x + 0.053 * k * s, y + 0.02 * k, z }, glow, { neon = true }) end
end

-- ── 인간형 장갑병 (브루트 · 거너 · 봇 · 동료 · 보스 공통) ───────────────────────────
--   p: suit(몸) · pants · plate(장갑) · plate2(어두운 장갑) · accent · glow
local function humanoid(rec, K, p, o)
    o = o or {}
    local r, hh, hr = rec.radius, rec.headHeight, rec.headR
    local legH = rec.bodyH * 0.44
    local torsoH = rec.bodyH - legH
    local hip, top = 0.05 + legH, 0.05 + rec.bodyH
    local f = -r * 0.6 -- 가슴 앞면
    local dark, tr = 0x14181e, o.tr

    rec.head.Color, rec.head.Material = hex(p.plate2), Enum.Material.SmoothPlastic
    -- 몸통
    K.add("Chest", "ell", { r * 1.8, torsoH * 0.78, r * 1.22 }, { 0, hip + torsoH * 0.64, 0 }, p.suit, { big = true, tr = tr })
    K.add("Abdomen", "vcyl", { r * 1.06, torsoH * 0.46, r * 0.82 }, { 0, hip + torsoH * 0.22, 0 }, p.suit, { tr = tr })
    K.add("Pelvis", "ell", { r * 1.26, torsoH * 0.36, r * 1.0 }, { 0, hip, 0 }, p.pants, { tr = tr })
    K.add("Neck", "vcyl", { hr * 1.0, 0.24, hr * 1.0 }, { 0, top, 0 }, dark)
    K.add("Collar", "ell", { r * 1.1, torsoH * 0.2, r * 0.98 }, { 0, top - torsoH * 0.03, 0.02 }, p.plate2)
    for _, s in ipairs({ -1, 1 }) do
        K.add("PecPlate", "ell", { r * 0.92, torsoH * 0.42, r * 0.56 }, { r * 0.4 * s, hip + torsoH * 0.72, f * 0.72 }, p.plate, { big = true, reflect = 0.1, rot = { -6, 0, 8 * s }, tr = tr })
        K.add("PecEdge", "box", { r * 0.62, torsoH * 0.035, r * 0.05 }, { r * 0.42 * s, hip + torsoH * 0.53, f * 1.02 }, p.accent, { neon = true, rot = { 0, -14 * s, 14 * s } })
        K.add("BackPlate", "ell", { r * 0.84, torsoH * 0.56, r * 0.42 }, { r * 0.38 * s, hip + torsoH * 0.66, r * 0.42 }, p.plate2, { reflect = 0.08 })
        K.add("RibPlate", "box", { r * 0.14, torsoH * 0.2, r * 0.5 }, { r * 0.56 * s, hip + torsoH * 0.27, 0 }, p.plate2, { rot = { 0, 0, -10 * s } })
        K.add("Pouch", "box", { r * 0.22, torsoH * 0.14, r * 0.34 }, { r * 0.62 * s, hip + torsoH * 0.04, -r * 0.1 }, dark)
    end
    for i = 0, 2 do K.add("AbPlate", "box", { r * (0.66 - i * 0.07), torsoH * 0.085, r * 0.14 }, { 0, hip + torsoH * (0.4 - i * 0.115), f * 0.72 }, i % 2 == 0 and p.plate2 or p.plate, { reflect = 0.08 }) end
    K.add("Belt", "vcyl", { r * 1.18, torsoH * 0.075, r * 0.96 }, { 0, hip + torsoH * 0.07, 0 }, dark)
    K.add("Buckle", "box", { r * 0.26, torsoH * 0.09, r * 0.08 }, { 0, hip + torsoH * 0.07, -r * 0.5 }, p.accent, { neon = true })
    -- 가슴 코어
    local cy = hip + torsoH * 0.64
    K.add("CoreRim", "cyl", { r * 0.2, r * 0.56 }, { 0, cy, f * 0.95 }, dark, { rot = FRONT })
    rec.coreEx = K.add("Core", "ell", { r * 0.4, r * 0.4, r * 0.24 }, { 0, cy, f * 1.1 }, o.core or p.glow, { neon = true })
    -- 등
    if o.pack ~= false then
        K.add("Pack", "box", { r * 1.0, torsoH * 0.52, r * 0.4 }, { 0, hip + torsoH * 0.62, r * 0.76 }, p.plate2, { reflect = 0.06 })
        for _, s in ipairs({ -1, 1 }) do
            K.add("PackTank", "vcyl", { r * 0.3, torsoH * 0.56, r * 0.3 }, { r * 0.34 * s, hip + torsoH * 0.62, r * 1.0 }, p.plate)
            K.add("PackVent", "ell", { r * 0.2, torsoH * 0.12, r * 0.2 }, { r * 0.34 * s, hip + torsoH * 0.31, r * 1.0 }, p.glow, { neon = true })
        end
    end
    -- 다리
    for _, s in ipairs({ -1, 1 }) do
        local x = r * 0.42 * s
        local leg = K.add("Leg", "vcyl", { r * 0.54, legH * 0.52, r * 0.58 }, { x, 0.05 + legH * 0.74, 0 }, p.pants, { lead = false, tr = tr })
        leg.swing, leg.pivot = s, legH * 0.26
        K.add("ThighPlate", "ell", { r * 0.58, legH * 0.4, r * 0.4 }, { x + r * 0.05 * s, 0.05 + legH * 0.76, -r * 0.14 }, p.plate, { lead = leg, reflect = 0.1 })
        K.add("Knee", "ell", { r * 0.5, r * 0.5, r * 0.46 }, { x, 0.05 + legH * 0.48, -r * 0.14 }, p.plate2, { lead = leg, reflect = 0.12 })
        K.add("Shin", "vcyl", { r * 0.42, legH * 0.42, r * 0.46 }, { x, 0.05 + legH * 0.25, 0 }, dark, { lead = leg })
        K.add("ShinPlate", "ell", { r * 0.5, legH * 0.42, r * 0.42 }, { x, 0.05 + legH * 0.27, -r * 0.12 }, p.plate, { lead = leg, reflect = 0.1 })
        K.add("ShinGlow", "box", { r * 0.07, legH * 0.2, r * 0.06 }, { x, 0.05 + legH * 0.27, -r * 0.33 }, p.glow, { lead = leg, neon = true })
        K.add("Boot", "ell", { r * 0.6, legH * 0.26, r * 1.0 }, { x, 0.05 + legH * 0.09, -r * 0.16 }, p.plate2, { lead = leg })
        K.add("Sole", "box", { r * 0.52, legH * 0.06, r * 0.9 }, { x, legH * 0.03, -r * 0.16 }, 0x0c0f14, { lead = leg })
    end
    -- 팔 (o.aim 이면 총을 받쳐 든 자세로 고정)
    local sy = top - torsoH * 0.16
    for _, s in ipairs({ -1, 1 }) do
        local ax = r * 1.02 * s
        local elbow, hand = { ax, sy - torsoH * 0.42, 0 }, { ax, sy - torsoH * 0.82, -r * 0.1 }
        local arm
        if o.aim then
            elbow = { ax * 1.08, sy - torsoH * 0.36, -r * 0.22 }
            hand = s > 0 and { r * 0.5, sy - torsoH * 0.34, -r * 0.92 } or { r * 0.2, sy - torsoH * 0.28, -r * 1.5 }
            arm = nil
            K.seg("Arm", { ax, sy, 0 }, elbow, r * 0.38, p.suit)
        else
            arm = K.add("Arm", "vcyl", { r * 0.38, torsoH * 0.42, r * 0.4 }, { ax, sy - torsoH * 0.21, 0 }, p.suit, { lead = false, tr = tr })
            arm.swing, arm.pivot = -s, torsoH * 0.21
        end
        K.add("Pauldron", "ell", { r * 0.98, r * 0.82, r * 1.0 }, { ax + r * 0.06 * s, sy + r * 0.1, 0 }, p.plate, { lead = arm, big = true, reflect = 0.12, rot = { 0, 0, -16 * s } })
        K.add("PauldronTrim", "vcyl", { r * 0.99, r * 0.08, r * 1.01 }, { ax + r * 0.06 * s, sy + r * 0.04, 0 }, p.accent, { lead = arm, neon = true, rot = { 0, 0, -16 * s } })
        K.add("PauldronTop", "ell", { r * 0.7, r * 0.5, r * 0.74 }, { ax + r * 0.12 * s, sy + r * 0.36, 0 }, p.plate2, { lead = arm, reflect = 0.12, rot = { 0, 0, -24 * s } })
        K.add("Elbow", "ball", { r * 0.42 }, elbow, dark, { lead = arm })
        K.seg("Forearm", elbow, hand, r * 0.36, p.suit, { lead = arm })
        K.seg("Bracer", { elbow[1] * 0.75 + hand[1] * 0.25, elbow[2] * 0.75 + hand[2] * 0.25, elbow[3] * 0.75 + hand[3] * 0.25 },
            { elbow[1] * 0.12 + hand[1] * 0.88, elbow[2] * 0.12 + hand[2] * 0.88, elbow[3] * 0.12 + hand[3] * 0.88 }, r * 0.52, p.plate, { lead = arm, shape = "ell", reflect = 0.1 })
        K.add("Hand", "ball", { r * (o.fist or 0.42) }, hand, o.fist and p.plate2 or dark, { lead = arm })
    end
    -- 투구
    K.add("Helmet", "ell", { hr * 2.3, hr * 2.1, hr * 2.4 }, { 0, hh + hr * 0.2, hr * 0.12 }, p.plate, { big = true, reflect = 0.12, tr = tr })
    K.add("FacePlate", "ell", { hr * 1.9, hr * 1.5, hr * 1.7 }, { 0, hh - hr * 0.1, -hr * 0.3 }, dark)
    K.add("Visor", "ell", { hr * 1.72, hr * 0.42, hr * 1.7 }, { 0, hh + hr * 0.12, -hr * 0.36 }, p.glow, { neon = true })
    K.add("BrowPlate", "wedge", { hr * 1.6, hr * 0.34, hr * 0.9 }, { 0, hh + hr * 0.62, -hr * 0.74 }, p.plate2, { reflect = 0.1 })
    K.add("Jaw", "box", { hr * 1.1, hr * 0.5, hr * 0.7 }, { 0, hh - hr * 0.68, -hr * 0.7 }, p.plate2, { rot = { 14, 0, 0 } })
    K.add("Crest", "wedge", { hr * 0.2, hr * 0.6, hr * 1.8 }, { 0, hh + hr * 1.28, hr * 0.3 }, p.accent, { neon = o.crestGlow })
    for _, s in ipairs({ -1, 1 }) do
        K.add(s < 0 and "EyeL" or "EyeR", "ball", { hr * 0.26 }, { hr * 0.36 * s, hh + hr * 0.12, -hr * 1.14 }, 0xffffff, { neon = true })
        K.add("EarDisc", "cyl", { hr * 0.3, hr * 0.8 }, { hr * 1.12 * s, hh + hr * 0.05, hr * 0.1 }, p.plate2)
        K.add("EarGlow", "cyl", { hr * 0.1, hr * 0.4 }, { hr * 1.27 * s, hh + hr * 0.05, hr * 0.1 }, p.glow, { neon = true })
        K.add("CheekVent", "box", { hr * 0.08, hr * 0.34, hr * 0.08 }, { hr * 0.3 * s, hh - hr * 0.66, -hr * 1.06 }, p.glow, { neon = true })
    end
    return { r = r, hh = hh, hr = hr, sy = sy, hip = hip, top = top, torsoH = torsoH, ax = r * 1.02, legH = legH }
end

local function brute(rec, K)
    local d = humanoid(rec, K, { suit = 0x2e1a18, pants = 0x1c1513, plate = 0x9aa8b6, plate2 = 0x3b414d, accent = 0xff5a3d, glow = 0xffa050 }, { fist = 0.68 })
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, 2 do
            K.add("ShoulderSpike", "ell", { 0.1, 0.34 - i * 0.04, 0.1 }, { (d.ax + 0.02 + i * 0.12) * s, d.sy + 0.36 - i * 0.08, 0 }, 0xd8dde6, { rot = { 0, 0, (-14 - i * 24) * s }, reflect = 0.25 })
        end
        K.add("Horn", "ell", { 0.12, 0.46, 0.12 }, { 0.36 * s, d.hh + 0.3, 0 }, 0xe8dcc8, { rot = { -14, 0, -34 * s } })
        K.seg("Exhaust", { 0.2 * s, d.sy - 0.1, d.r * 0.95 }, { 0.3 * s, d.sy + 0.42, d.r * 1.1 }, 0.13, 0x3b414d)
        K.add("ExhaustGlow", "ball", { 0.12 }, { 0.3 * s, d.sy + 0.43, d.r * 1.1 }, 0xff7a3d, { neon = true })
    end
    K.add("GutPlate", "ell", { d.r * 1.1, d.torsoH * 0.4, d.r * 0.4 }, { 0, d.hip + d.torsoH * 0.22, -d.r * 0.42 }, 0x9aa8b6, { reflect = 0.12 })
end

local function gunner(rec, K)
    local d = humanoid(rec, K, { suit = 0x241d38, pants = 0x1a1626, plate = 0x8f7ac0, plate2 = 0x3a3550, accent = 0x9d7bff, glow = 0xc8a8ff }, { aim = true })
    rifle(K, d.r * 0.38, d.sy - d.torsoH * 0.26, -d.r * 1.35, 1.25, 0x3a3550, 0xc8a8ff)
    -- 어깨 포 + 조준기
    K.add("Cannon", "cyl", { 0.62, 0.22 }, { d.r * 0.92, d.sy + 0.42, 0.02 }, 0x3a3550, { rot = FRONT, reflect = 0.15 })
    K.add("CannonRim", "cyl", { 0.08, 0.27 }, { d.r * 0.92, d.sy + 0.42, -0.26 }, 0x8f7ac0, { rot = FRONT })
    K.add("CannonTip", "cyl", { 0.03, 0.16 }, { d.r * 0.92, d.sy + 0.42, -0.31 }, 0xc8a8ff, { rot = FRONT, neon = true })
    K.add("Monocle", "cyl", { 0.16, 0.16 }, { 0.12, d.hh + 0.04, -0.34 }, 0x120e1d, { rot = FRONT })
    K.add("MonocleGlow", "cyl", { 0.02, 0.1 }, { 0.12, d.hh + 0.04, -0.43 }, 0xffffff, { rot = FRONT, neon = true })
    K.add("Antenna", "vcyl", { 0.025, 0.5, 0.025 }, { -0.26, d.hh + 0.36, 0.1 }, 0x120e1d)
    K.add("AntennaTip", "ball", { 0.06 }, { -0.26, d.hh + 0.62, 0.1 }, 0xc8a8ff, { neon = true })
end

local function soldier(rec, K)
    local c = hex(rec.color)
    local d = humanoid(rec, K, { suit = 0x1c2836, pants = 0x18222e, plate = lighter(c, 0.1), plate2 = darker(c, 0.62), accent = c, glow = lighter(rec.glow or c, 0.3) }, { aim = true, crestGlow = true })
    rifle(K, d.r * 0.38, d.sy - d.torsoH * 0.26, -d.r * 1.35, 1.1, 0x2a3646, c)
    K.add("Antenna", "vcyl", { 0.03, 0.42, 0.03 }, { d.hr * 1.1, d.hh + d.hr * 1.3, 0.06 }, c, { neon = true })
end

-- ── 보스 스타일별 고유 장비 (원본 buildBossModel 의 '맵별 고유 외형') ────────────────────
--   k: 원본 좌표 → 이 모델 좌표 배율
local STYLES = {}

local function wings(K, k, color, glow, n, span, y, tilt, o)
    o = o or {}
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, n - 1 do
            local a = tilt + i * (o.fan or 17)
            local L = span * (1 - i * 0.11) * k
            local d = V(math.cos(rad(a)) * s, math.sin(rad(a)), 0.28)
            local root = V(0.55 * s, y, 0.75) * k
            local m = root + d.Unit * L * 0.5
            K.add("WingFeather", "ell", { L, 0.34 * k, 0.09 * k }, { m.X, m.Y, m.Z }, i % 2 == 0 and color or glow,
                { neon = o.neon or i % 2 == 1, tr = o.tr or (i % 2 == 1 and 0.25 or 0), rot = { 0, math.deg(math.atan2(-d.Z, math.abs(d.X))) * s, a * s }, reflect = 0.1 })
        end
        K.add("WingRoot", "ball", { 0.5 * k }, { 0.55 * s * k, y * k, 0.75 * k }, darker(color, 0.4), { reflect = 0.15 })
    end
end
local function cape(K, k, color, trim, w, h, y)
    for i = -3, 3 do
        local a = i * 15
        local x, z = math.sin(rad(a)) * w, 0.5 + math.cos(rad(a)) * 0.55
        K.add("Cape", "box", { 0.52 * k, h * k, 0.07 * k }, { x * k, y * k, z * k }, i % 2 == 0 and color or darker(color, 0.25), { rot = { -13, a, a * 0.12 }, big = i == 0 })
        K.add("CapeTrim", "box", { 0.5 * k, 0.09 * k, 0.09 * k }, { x * 1.02 * k, (y - h * 0.48) * k, (z + 0.42) * k }, trim, { rot = { -13, a, 0 }, neon = true })
    end
end
-- 몸 둘레를 도는 조각들 (움직이는 파츠는 축 하나뿐)
local function orbiters(K, k, n, R, y, spin, shape, size, colors)
    local hub = K.hub("OrbitHub", { 0, y * k, 0 }, { spin = spin })
    for i = 0, n - 1 do
        local a = i / n * math.pi * 2
        K.add("Orbiter", shape, size, { math.cos(a) * R * k, (y + math.sin(i * 2.4) * 0.8) * k, math.sin(a) * R * k }, colors[i % #colors + 1],
            { lead = hub, neon = true, rot = { 0, -math.deg(a), 35 } })
    end
    return hub
end
local function spikes(K, k, list, color, o)
    for _, q in ipairs(list) do -- { x, y, z, 길이, 기울기z, 기울기x, 굵기 }
        K.add("Spike", "ell", { (q[7] or 0.24) * k, q[4] * k, (q[7] or 0.24) * k }, { q[1] * k, q[2] * k, q[3] * k }, color,
            { rot = { q[6] or 0, 0, q[5] or 0 }, neon = o and o.neon, tr = o and o.tr, reflect = o and o.reflect or 0.15 })
    end
end

function STYLES.forge(K, k, th) -- 용광로 어깨 · 모루 주먹 · 굴뚝
    for _, s in ipairs({ -1, 1 }) do
        K.add("ForgePad", "box", { 1.25 * k, 0.6 * k, 1.1 * k }, { 1.6 * s * k, 4.2 * k, 0 }, th.plate, { rot = { 0, 0, -10 * s }, big = true, reflect = 0.1 })
        K.add("ForgeSlot", "box", { 0.9 * k, 0.16 * k, 1.14 * k }, { 1.6 * s * k, 4.18 * k, 0 }, th.glow, { rot = { 0, 0, -10 * s }, neon = true })
        K.add("AnvilFist", "ell", { 1.1 * k, 0.95 * k, 1.1 * k }, { 1.62 * s * k, 1.95 * k, -0.25 * k }, 0x3a2018, { reflect = 0.12 })
        K.seg("Chimney", { 0.7 * s * k, 3.7 * k, 0.75 * k }, { 0.95 * s * k, 5.1 * k, 1.05 * k }, 0.4 * k, 0x2a1410)
        local mouth = K.add("ChimneyFire", "ell", { 0.34 * k, 0.3 * k, 0.34 * k }, { 0.96 * s * k, 5.12 * k, 1.06 * k }, th.glow, { neon = true })
        K.emit(mouth, { Color = ColorSequence.new(hex(th.glow), hex(th.accent)), Size = fade(0.35 * K.sc, 0), Lifetime = NumberRange.new(0.5, 0.9), Speed = NumberRange.new(6, 11),
            Transparency = fade(0.2, 1), Rate = 22, SpreadAngle = Vector2.new(12, 12) })
    end
    for i = 0, 5 do K.add("LavaCrack", "box", { 0.07 * k, 0.5 * k, 0.1 * k }, { (-0.75 + i * 0.3) * k, (2.5 + (i % 2) * 0.5) * k, -0.86 * k }, th.glow, { neon = true, rot = { 0, 0, i % 2 == 0 and 28 or -34 } }) end
end
function STYLES.drill(K, k, th) -- 거대 드릴 팔 · 채굴등 · 광석
    local x, y = 1.62, 2.35
    K.add("DrillShaft", "cyl", { 1.2 * k, 0.9 * k }, { x * k, y * k, -0.5 * k }, 0x2a2434, { rot = FRONT, big = true })
    local hub = K.hub("DrillHub", { x * k, y * k, -1.1 * k }, { spinZ = 9 })
    for i = 0, 4 do
        K.add("DrillBit", "cyl", { 0.42 * k, (0.95 - i * 0.18) * k }, { x * k, y * k, (-1.25 - i * 0.38) * k }, i % 2 == 0 and 0xb8a058 or 0x8a7440, { rot = FRONT, lead = hub, reflect = 0.2 })
        K.add("DrillFin", "box", { (1.1 - i * 0.18) * k, 0.1 * k, 0.16 * k }, { x * k, y * k, (-1.25 - i * 0.38) * k }, th.accent, { rot = { 0, 0, i * 40 }, neon = true, lead = hub })
    end
    for _, s in ipairs({ -1, 1 }) do
        K.add("MineLamp", "cyl", { 0.3 * k, 0.42 * k }, { 0.55 * s * k, 4.95 * k, -0.35 * k }, 0x2a2434, { rot = FRONT })
        K.add("MineLampGlow", "cyl", { 0.04 * k, 0.34 * k }, { 0.55 * s * k, 4.95 * k, -0.52 * k }, 0xfff2b0, { rot = FRONT, neon = true })
        spikes(K, k, { { 1.3 * s, 4.5, 0.2, 0.9, -24 * s, 10, 0.36 }, { 0.8 * s, 4.4, 0.8, 1.1, -14 * s, 30, 0.34 }, { 1.8 * s, 4.2, 0.3, 0.7, -50 * s, 0, 0.3 } }, th.accent, { neon = true, tr = 0.1 })
    end
end
function STYLES.queen(K, k, th) -- 얼음 왕관 · 망토 · 도는 파편
    for i = 0, 6 do
        local a = -0.9 + i * 0.3
        spikes(K, k, { { math.sin(a) * 0.72, 5.35 + (i % 2) * 0.16, 0.05, 1.1 + (i % 2) * 0.35, -math.deg(math.sin(a)) * 0.6, 0, 0.18 } }, i % 2 == 0 and 0xdff6ff or th.glow, { neon = i % 2 == 1, reflect = 0.3 })
    end
    cape(K, k, hex(th.plate), th.glow, 1.5, 3.5, 2.2)
    orbiters(K, k, 8, 2.3, 2.7, 0.8, "ell", { 0.22 * k, 0.62 * k, 0.22 * k }, { 0xdfefff, th.glow })
    K.seg("Scepter", { -1.7 * k, 0.4 * k, -0.5 * k }, { -1.7 * k, 4.4 * k, -0.5 * k }, 0.13 * k, 0xc8e4f4, { reflect = 0.25 })
    K.add("ScepterGem", "ell", { 0.42 * k, 0.8 * k, 0.42 * k }, { -1.7 * k, 4.7 * k, -0.5 * k }, th.core, { neon = true })
end
function STYLES.seraph(K, k, th) -- 빛의 날개 · 후광
    wings(K, k, hex(th.accent), th.glow, 5, 3.1, 3.7, -8, { tr = 0.25, neon = true })
    local halo = K.hub("Halo", { 0, 5.55 * k, 0.1 * k }, { spin = 0.9 })
    K.ring("HaloRing", 0.95 * k, 0.09 * k, { 0, 5.55 * k, 0.1 * k }, 16, th.core, { neon = true, lead = halo })
    for i = 0, 5 do local a = i / 6 * math.pi * 2 K.add("HaloRay", "ell", { 0.1 * k, 0.1 * k, 0.5 * k }, { math.sin(a) * 1.25 * k, 5.55 * k, (0.1 + math.cos(a) * 1.25) * k }, th.glow, { neon = true, lead = halo, rot = { 0, math.deg(a), 0 } }) end
    orbiters(K, k, 8, 2.4, 2.8, -0.6, "ell", { 0.1 * k, 0.5 * k, 0.18 * k }, { th.core })
end
function STYLES.overlord(K, k, th) -- 뿔 왕관 · 어둠 망토 · 부유 오브
    K.add("CrownBase", "vcyl", { 1.4 * k, 0.34 * k, 1.4 * k }, { 0, 5.2 * k, 0.08 * k }, 0x2a0a1e, { reflect = 0.15 })
    for i = 0, 7 do
        local a = i / 8 * math.pi * 2
        spikes(K, k, { { math.cos(a) * 0.66, 5.66, 0.08 + math.sin(a) * 0.66, 0.95 + (i % 2) * 0.45, -math.cos(a) * 20, math.sin(a) * 20, 0.2 } }, i % 2 == 0 and th.plate or th.accent, { neon = i % 2 == 1 })
    end
    cape(K, k, hex(0x1a0412), th.accent, 1.75, 4.2, 2.15)
    local hub = orbiters(K, k, 3, 2.25, 3.6, 1.1, "ball", { 0.62 * k }, { th.core, th.accent, th.glow })
    K.ring("OrbTrail", 2.25 * k, 0.035 * k, { 0, 3.6 * k, 0 }, 20, th.accent, { neon = true, lead = hub, tr = 0.35 })
    for _, s in ipairs({ -1, 1 }) do spikes(K, k, { { 1.5 * s, 4.75, 0.1, 1.5, -22 * s, 0, 0.32 }, { 2.05 * s, 4.45, 0.1, 1.2, -48 * s, 0, 0.28 } }, th.plate) end
end
function STYLES.hologram(K, k, th) -- 양팔 광검 · 스캔 고리
    for _, s in ipairs({ -1, 1 }) do
        K.add("BladeCore", "ell", { 0.1 * k, 0.26 * k, 3.0 * k }, { 1.68 * s * k, 2.15 * k, -1.7 * k }, 0xffffff, { neon = true })
        K.add("BladeEdge", "ell", { 0.2 * k, 0.46 * k, 3.2 * k }, { 1.68 * s * k, 2.15 * k, -1.7 * k }, th.glow, { neon = true, tr = 0.45 })
        K.add("BladeHilt", "cyl", { 0.6 * k, 0.24 * k }, { 1.68 * s * k, 2.15 * k, -0.1 * k }, 0x1a2230, { rot = FRONT })
        K.add("BladeGuard", "box", { 0.62 * k, 0.12 * k, 0.14 * k }, { 1.68 * s * k, 2.15 * k, -0.38 * k }, th.accent, { neon = true })
        spikes(K, k, { { 0.55 * s, 5.35, 0, 1.3, -26 * s, 12, 0.18 } }, th.glow, { neon = true })
    end
    local hub = K.hub("ScanHub", { 0, 2.6 * k, 0 }, { spin = 1.4 })
    for i = 0, 2 do K.ring("ScanRing", (1.95 + i * 0.2) * k, 0.045 * k, { 0, (1.2 + i * 1.5) * k, 0 }, 14, i % 2 == 0 and th.accent or th.glow, { neon = true, tr = 0.3, lead = hub, tilt = { 6 * (i - 1), 0, 8 } }) end
end
function STYLES.crate(K, k, th) -- 컨테이너 판금 · 크레인 갈고리
    for i, q in ipairs({ { -2.0, 3.7, 0.1, 1.5, 1.3, 1.3 }, { 2.0, 3.6, 0.1, 1.4, 1.2, 1.3 }, { 0, 4.3, 0.95, 1.9, 1.1, 0.9 }, { -1.65, 2.1, -0.2, 1.0, 1.1, 1.0 } }) do
        K.add("Container", "box", { q[4] * k, q[5] * k, q[6] * k }, { q[1] * k, q[2] * k, q[3] * k }, i % 2 == 0 and 0x8a5a26 or 0x6a4a26, { rot = { 0, i * 4 - 9, 0 }, big = true })
        for j = -1, 1 do K.add("ContainerRib", "box", { 0.09 * k, q[5] * 0.96 * k, (q[6] + 0.07) * k }, { (q[1] + j * q[4] * 0.32) * k, q[2] * k, q[3] * k }, 0x4a3018, { rot = { 0, i * 4 - 9, 0 } }) end
        K.add("ContainerStripe", "box", { q[4] * 0.96 * k, 0.12 * k, (q[6] + 0.09) * k }, { q[1] * k, (q[2] + q[5] * 0.34) * k, q[3] * k }, 0xffcf5c, { rot = { 0, i * 4 - 9, 0 }, neon = true })
    end
    K.seg("CraneMast", { 0, 4.6 * k, 1.1 * k }, { 0, 7.0 * k, 0.9 * k }, 0.28 * k, 0xffb35c)
    K.seg("CraneBoom", { 0, 6.9 * k, 1.2 * k }, { 0, 7.3 * k, -1.7 * k }, 0.24 * k, 0xffb35c)
    K.seg("CraneCable", { 0, 7.28 * k, -1.6 * k }, { 0, 6.2 * k, -1.6 * k }, 0.06 * k, 0x2a2a2a)
    for i = 0, 5 do local a = rad(-40 + i * 50) K.add("CraneHook", "ell", { 0.14 * k, 0.32 * k, 0.14 * k }, { math.cos(a) * 0.3 * k, (5.95 + math.sin(a) * 0.3) * k, -1.6 * k }, 0x9aa4b2, { rot = { 0, 0, math.deg(a) }, reflect = 0.25 }) end
end
function STYLES.orbit(K, k, th) -- 에너지 핵 · 겹겹 궤도 고리
    K.add("VoidOrb", "ball", { 1.35 * k }, { 0, 3.0 * k, -0.55 * k }, th.core, { neon = true, tr = 0.1 })
    K.add("VoidShell", "ball", { 1.65 * k }, { 0, 3.0 * k, -0.5 * k }, th.accent, { neon = true, tr = 0.72 })
    for i, q in ipairs({ { 2.05, 18, 1.3 }, { 2.4, -28, -1.0 }, { 2.75, 52, 0.8 } }) do
        local hub = K.hub("OrbitHub", { 0, 3.0 * k, 0 }, { spin = q[3] })
        K.ring("OrbitRing", q[1] * k, 0.07 * k, { 0, 3.0 * k, 0 }, 18, i == 2 and th.accent or th.glow, { neon = true, lead = hub, tilt = { q[2], 0, q[2] * 0.4 } })
        K.add("OrbitMoon", "ball", { 0.34 * k }, { q[1] * k, 3.0 * k, 0 }, th.core, { neon = true, lead = hub })
    end
end
function STYLES.robe(K, k, th) -- 로브 · 후드 · 지팡이 · 혼불
    for i = 0, 9 do
        local a = i / 10 * math.pi * 2
        K.add("Robe", "box", { 0.86 * k, 2.7 * k, 0.09 * k }, { math.sin(a) * 1.05 * k, 1.42 * k, math.cos(a) * 1.05 * k }, i % 2 == 0 and 0x241a34 or 0x342648, { rot = { 0, math.deg(a), 0 }, big = i == 0 })
        K.add("RobeHem", "box", { 0.88 * k, 0.1 * k, 0.12 * k }, { math.sin(a) * 1.06 * k, 0.16 * k, math.cos(a) * 1.06 * k }, th.glow, { rot = { 0, math.deg(a), 0 }, neon = true })
    end
    K.add("Hood", "ell", { 1.75 * k, 1.9 * k, 1.8 * k }, { 0, 4.72 * k, 0.24 * k }, 0x2e2440, { big = true })
    K.add("HoodTip", "ell", { 0.7 * k, 1.3 * k, 0.8 * k }, { 0, 5.5 * k, 0.6 * k }, 0x2e2440, { rot = { 36, 0, 0 } })
    K.seg("Staff", { 1.75 * k, 0.1 * k, -0.4 * k }, { 1.75 * k, 4.9 * k, -0.4 * k }, 0.16 * k, 0x3a2a1a)
    for _, s in ipairs({ -1, 1 }) do spikes(K, k, { { 1.75 + 0.3 * s, 5.2, -0.4, 0.95, -22 * s, 0, 0.14 } }, 0x8a7a9a) end
    local gem = K.add("StaffGem", "ell", { 0.44 * k, 0.7 * k, 0.44 * k }, { 1.75 * k, 5.25 * k, -0.4 * k }, th.core, { neon = true })
    K.light(gem, th.glow, 2.5, 18)
    orbiters(K, k, 5, 2.1, 3.0, 1.0, "ell", { 0.3 * k, 0.46 * k, 0.3 * k }, { th.glow, th.accent })
end
function STYLES.sand(K, k, th) -- 파라오 두건 · 스카라베 날개 · 태양 원반
    K.add("Nemes", "ell", { 1.8 * k, 1.5 * k, 1.5 * k }, { 0, 4.72 * k, 0.32 * k }, 0xffd25c, { big = true, reflect = 0.2 })
    for _, s in ipairs({ -1, 1 }) do
        for i = 0, 4 do K.add("NemesStripe", "box", { 0.36 * k, 0.2 * k, 0.6 * k }, { (0.8 + i * 0.03) * s * k, (4.75 - i * 0.24) * k, -0.05 * k }, i % 2 == 0 and 0x1f5a8a or 0xffd25c, { rot = { 0, 0, 6 * s } }) end
    end
    wings(K, k, hex(0x2f6b5a), th.accent, 4, 2.7, 3.3, 4)
    K.add("SunDisc", "cyl", { 0.1 * k, 1.5 * k }, { 0, 6.2 * k, 0.4 * k }, th.core, { rot = FRONT, neon = true })
    for i = 0, 9 do local a = i / 10 * math.pi * 2 K.add("SunRay", "ell", { 0.13 * k, 0.6 * k, 0.1 * k }, { math.sin(a) * 1.05 * k, (6.2 + math.cos(a) * 1.05) * k, 0.4 * k }, th.accent, { neon = true, rot = { 0, 0, -math.deg(a) } }) end
    K.seg("Khopesh", { -1.7 * k, 0.6 * k, -0.5 * k }, { -1.7 * k, 3.9 * k, -0.5 * k }, 0.15 * k, 0xc9a271, { reflect = 0.2 })
    K.add("KhopeshHead", "ell", { 0.14 * k, 1.1 * k, 0.6 * k }, { -1.7 * k, 4.3 * k, -0.75 * k }, th.accent, { neon = true, rot = { 24, 0, 0 } })
end
function STYLES.ice(K, k, th) -- 얼음 결정 갑각
    for _, s in ipairs({ -1, 1 }) do
        spikes(K, k, { { 1.35 * s, 4.7, 0.1, 1.9, -20 * s, 8, 0.42 }, { 1.85 * s, 4.5, 0.15, 1.6, -44 * s, 10, 0.38 }, { 2.1 * s, 3.9, 0.2, 1.2, -70 * s, 0, 0.32 },
            { 0.5 * s, 4.3, 1.0, 1.9, -12 * s, 42, 0.4 }, { 0.95 * s, 3.5, 1.05, 1.5, -26 * s, 56, 0.36 }, { 0.55 * s, 5.3, 0, 1.5, -30 * s, 0, 0.26 } }, 0xbfe8ff, { tr = 0.12, reflect = 0.35 })
        spikes(K, k, { { 1.6 * s, 4.55, -0.35, 1.0, -30 * s, -14, 0.24 }, { 1.0 * s, 1.9, -0.5, 0.8, -160 * s, 0, 0.24 } }, th.glow, { neon = true })
        K.add("IceFist", "ell", { 1.0 * k, 1.0 * k, 1.0 * k }, { 1.68 * s * k, 1.95 * k, -0.2 * k }, 0x9fd8f4, { reflect = 0.35 })
    end
    K.emit(K.core, { Color = ColorSequence.new(hex(0xe8fbff)), Size = fade(0.12 * K.sc, 0.3 * K.sc), Transparency = fade(0.6, 1), Lifetime = NumberRange.new(1, 1.8), Speed = NumberRange.new(1, 3), Rate = 16, SpreadAngle = Vector2.new(180, 180) })
end
function STYLES.wing(K, k, th) -- 전투기 날개 · 추진기 · 미사일
    wings(K, k, hex(th.plate), th.accent, 4, 3.4, 3.6, 6, { fan = 13 })
    for _, s in ipairs({ -1, 1 }) do
        K.seg("JetPod", { 0.95 * s * k, 2.3 * k, 1.0 * k }, { 0.85 * s * k, 3.8 * k, 0.95 * k }, 0.5 * k, 0x3a2030, { reflect = 0.15 })
        flame(K, K.add("JetFlame", "ell", { 0.4 * k, 0.7 * k, 0.4 * k }, { 0.97 * s * k, 2.05 * k, 1.0 * k }, th.glow, { neon = true }), th.glow, 0.45)
        for i = 0, 1 do
            K.add("Missile", "cyl", { 1.1 * k, 0.22 * k }, { (2.0 + i * 0.55) * s * k, (3.65 + i * 0.2) * k, 0.6 * k }, 0xe8e0e4, { rot = FRONT })
            K.add("MissileNose", "ell", { 0.2 * k, 0.2 * k, 0.4 * k }, { (2.0 + i * 0.55) * s * k, (3.65 + i * 0.2) * k, 0.02 * k }, th.accent, { neon = true })
        end
        spikes(K, k, { { 0.42 * s, 5.4, 0.2, 1.2, -18 * s, 30, 0.2 } }, th.accent, { neon = true })
    end
end

local function boss(rec, K)
    local t = rec.theme or {}
    local th = { accent = t.accent or rec.color, glow = t.glow or rec.color, core = t.core or 0xffffff, suit = t.suit or 0x1a1424, plate = t.plate or 0x3a2a4a, pants = t.pants or 0x120d1a }
    local holo = t.style == "hologram"
    local d = humanoid(rec, K, { suit = lighter(th.suit, 0.06), pants = lighter(th.pants, 0.05), plate = lighter(th.plate, 0.14), plate2 = darker(th.plate, 0.45), accent = hex(th.accent), glow = hex(th.glow) },
        { fist = 0.5, core = th.core, tr = holo and 0.25 or nil, crestGlow = true })
    local k = d.hh / 4.45
    K.core = rec.coreEx
    K.light(rec.coreEx, th.glow, 0.7, 20)
    -- 어깨 대포
    local cx, cy = 0.95 * k, 4.35 * k
    if t.style ~= "crate" and t.style ~= "robe" then
        K.add("BossCannon", "cyl", { 0.8 * k, 0.72 * k }, { cx, cy, 0.3 * k }, lighter(th.plate, 0.2), { rot = FRONT, big = true, reflect = 0.15 })
        K.add("BossBarrel", "cyl", { 0.9 * k, 0.5 * k }, { cx, cy, -0.45 * k }, 0x1a1420, { rot = FRONT })
        for i = 0, 2 do K.add("BarrelFin", "cyl", { 0.06 * k, 0.6 * k }, { cx, cy, (-0.2 - i * 0.2) * k }, 0xd8dee8, { rot = FRONT, reflect = 0.2 }) end
        K.add("BarrelRing", "cyl", { 0.1 * k, 0.6 * k }, { cx, cy, -0.88 * k }, th.accent, { rot = FRONT, neon = true })
        K.add("BarrelMouth", "cyl", { 0.04 * k, 0.36 * k }, { cx, cy, -0.95 * k }, th.glow, { rot = FRONT, neon = true })
    end
    -- 왕관 · 뿔 · 흉갑
    K.add("CrownBand", "vcyl", { d.hr * 2.35, d.hr * 0.22, d.hr * 2.45 }, { 0, d.hh + d.hr * 0.86, d.hr * 0.12 }, 0xffd166, { neon = true })
    for _, s in ipairs({ -1, 1 }) do
        K.seg("Horn", { 0.45 * s * k, 4.75 * k, 0.05 * k }, { 0.85 * s * k, 5.1 * k, 0 }, 0.3 * k, darker(th.plate, 0.3), { reflect = 0.15 })
        K.seg("HornMid", { 0.85 * s * k, 5.08 * k, 0 }, { 1.06 * s * k, 5.5 * k, -0.06 * k }, 0.21 * k, darker(th.plate, 0.15), { reflect = 0.15 })
        K.seg("HornTip", { 1.05 * s * k, 5.42 * k, -0.05 * k }, { 1.02 * s * k, 6.15 * k, -0.2 * k }, 0.15 * k, th.accent, { shape = "ell", neon = true })
        K.add("HipPlate", "ell", { 0.5 * k, 1.15 * k, 0.9 * k }, { 0.95 * s * k, 1.75 * k, 0 }, th.plate, { rot = { 0, 0, 10 * s }, reflect = 0.1 })
    end
    for i = -1, 1 do K.add("Tasset", "box", { 0.46 * k, 0.95 * k, 0.1 * k }, { i * 0.48 * k, 1.5 * k, -0.72 * k }, i == 0 and th.accent or th.plate, { rot = { 8, 0, i * 5 }, reflect = 0.1 }) end
    -- 바닥 고리
    K.ring("GroundRing", 2.15 * k, 0.28 * k, { 0, 0.07, 0 }, 20, th.accent, { neon = true, h = 0.03, tr = 0.35 })
    local fn = STYLES[t.style or ""] or STYLES.overlord
    fn(K, k, th)
    if rec.final then
        K.add("OverlordCore", "ball", { 0.8 * k }, { 0, 2.95 * k, -1.05 * k }, 0x38e8ff, { neon = true })
        wings(K, k, hex(0x2a0412), 0xff2d55, 6, 3.9, 3.9, -4)
    end
end

-- ── 스토리 1·2·3부 마지막 보스의 페이즈 2 변신 (원본 BOSS_P2_DEF 색 · 컨셉) ──────────────
--   0 우주 방위대: 성운의 진노 · 1 암흑 제국: 황제의 재림 · 2 심해 도시: 심연의 각성
EnemyModels.P2 = {
    [0] = { kick = "성운의 진노", line = "방위대… 별의 끝을 보여주마.", accent = 0xff3d7f, glow = 0xb46bff },
    [1] = { kick = "황제의 재림", line = "무릎 꿇어라. 제국의 밤은 영원하다.", accent = 0xb46bff, glow = 0xff2d55 },
    [2] = { kick = "심연의 각성", line = "숨을 멈춰라. 이 바다는 나의 것이다.", accent = 0x38e8ff, glow = 0x6dffd0 },
}

local P2_FORMS = {}

P2_FORMS[0] = function(K, k, th) -- 별빛 날개 · 떨어지는 별 · 머리 위 성운 고리
    wings(K, k, hex(th.accent), th.glow, 6, 4.0, 3.9, -6, { neon = true, tr = 0.2 })
    local halo = K.hub("NebulaHalo", { 0, 6.6 * k, 0 }, { spin = 0.8 })
    K.ring("NebulaRing", 1.5 * k, 0.12 * k, { 0, 6.6 * k, 0 }, 18, th.glow, { neon = true, lead = halo })
    for i = 0, 5 do
        local a = i / 6 * math.pi * 2
        local x, z = math.cos(a) * 1.5 * k, math.sin(a) * 1.5 * k
        K.add("Star", "ell", { 0.12 * k, 0.9 * k, 0.12 * k }, { x, 6.6 * k, z }, 0xfff2ff, { neon = true, lead = halo })
        K.add("Star", "ell", { 0.6 * k, 0.12 * k, 0.12 * k }, { x, 6.6 * k, z }, 0xfff2ff, { neon = true, lead = halo, rot = { 0, 90 - math.deg(a), 0 } })
    end
    local hub = orbiters(K, k, 6, 3.3, 3.1, -0.9, "ball", { 0.42 * k }, { th.accent, th.glow, 0xffd166 })
    K.ring("StarTrail", 3.3 * k, 0.05 * k, { 0, 3.1 * k, 0 }, 22, th.accent, { neon = true, tr = 0.4, lead = hub, tilt = { 14, 0, 8 } })
end
P2_FORMS[1] = function(K, k, th) -- 등 뒤 흑태양 · 처형의 검 · 가시 왕관
    K.add("BlackSun", "cyl", { 0.16 * k, 4.4 * k }, { 0, 4.3 * k, 1.75 * k }, 0x08040c, { rot = FRONT })
    K.add("SunCorona", "cyl", { 0.08 * k, 4.9 * k }, { 0, 4.3 * k, 1.86 * k }, th.glow, { rot = FRONT, neon = true })
    for i = 0, 11 do
        local a = i / 12 * math.pi * 2
        K.add("SunFlare", "ell", { 0.22 * k, (i % 2 == 0 and 1.7 or 1.05) * k, 0.12 * k }, { math.sin(a) * 2.75 * k, (4.3 + math.cos(a) * 2.75) * k, 1.86 * k },
            i % 2 == 0 and th.accent or th.glow, { neon = true, rot = { 0, 0, -math.deg(a) } })
    end
    local hub = K.hub("BladeHub", { 0, 3.2 * k, 0 }, { spin = 0.9 })
    for i = 0, 5 do
        local a = i / 6 * math.pi * 2
        local x, z, r = math.cos(a) * 3.0 * k, math.sin(a) * 3.0 * k, { 0, 90 - math.deg(a), 0 }
        K.add("ExecutionBlade", "ell", { 0.34 * k, 2.3 * k, 0.1 * k }, { x, 2.9 * k, z }, 0xe8dcf4, { lead = hub, rot = r, reflect = 0.35 })
        K.add("BladeEdge", "ell", { 0.12 * k, 2.1 * k, 0.14 * k }, { x, 2.9 * k, z }, th.glow, { lead = hub, rot = r, neon = true })
        K.add("BladeGuard", "box", { 0.8 * k, 0.14 * k, 0.18 * k }, { x, 4.05 * k, z }, 0x2a1024, { lead = hub, rot = r })
        K.add("BladeGrip", "vcyl", { 0.14 * k, 0.5 * k, 0.14 * k }, { x, 4.35 * k, z }, th.accent, { lead = hub })
    end
end
P2_FORMS[2] = function(K, k, th) -- 심해 촉수 · 산호 왕관 · 물방울 · 삼지창
    for i = 0, 5 do
        local a = rad(-75 + i * 30)
        local sx, up = math.sin(a), math.cos(a)
        local root = { sx * 0.8 * k, 3.1 * k, 0.8 * k }
        local t = K.hub("AbyssTentacle", root, { idle = 0.16, phaseOff = i * 1.1 })
        local p0 = root
        for j = 0, 4 do
            local bend = a * (1 + j * 0.32)
            local p1 = { p0[1] + math.sin(bend) * 0.85 * k, p0[2] + math.cos(bend) * 0.85 * k, p0[3] + (j < 2 and 0.32 or -0.3) * k }
            K.seg("TentacleSeg", p0, p1, (0.52 - j * 0.09) * k, j % 2 == 0 and 0x14566a or 0x1c7a8a, { lead = t, reflect = 0.15 })
            K.add("Sucker", "ball", { (0.3 - j * 0.045) * k }, { p1[1], p1[2], p1[3] - 0.08 * k }, th.glow, { lead = t, neon = true })
            p0 = p1
        end
        spikes(K, k, { { sx * 0.75, 5.5 + up * 0.25, 0.1, 1.2 + up * 0.5, -math.deg(a) * 0.45, 0, 0.2 } }, i % 2 == 0 and 0xff7a9a or th.glow, { neon = i % 2 == 1 })
    end
    local hub = K.hub("BubbleHub", { 0, 3 * k, 0 }, { spin = -0.7 })
    for i = 0, 9 do
        local a = i / 10 * math.pi * 2
        K.add("Bubble", "ball", { (0.3 + (i % 3) * 0.16) * k }, { math.cos(a) * 2.9 * k, (1.2 + (i * 7 % 10) * 0.42) * k, math.sin(a) * 2.9 * k }, 0xbff4ff, { lead = hub, tr = 0.45, reflect = 0.4 })
    end
    K.seg("Trident", { 1.9 * k, 0.2 * k, -0.7 * k }, { 1.9 * k, 5.2 * k, -0.7 * k }, 0.17 * k, 0xc8a85c, { reflect = 0.25 })
    for i = -1, 1 do K.add("TridentTip", "ell", { 0.17 * k, (i == 0 and 1.5 or 1.1) * k, 0.17 * k }, { (1.9 + i * 0.36) * k, (5.9 - math.abs(i) * 0.12) * k, -0.7 * k }, th.accent, { neon = true, rot = { 0, 0, -i * 7 } }) end
    K.seg("TridentBar", { 1.45 * k, 5.35 * k, -0.7 * k }, { 2.35 * k, 5.35 * k, -0.7 * k }, 0.16 * k, 0xc8a85c, { reflect = 0.25 })
end

-- 지금 모습 위에 2페이즈 파츠를 더한다
function EnemyModels.phase2(rec, camp, make)
    local th, form = EnemyModels.P2[camp], P2_FORMS[camp]
    if not form then return end
    local K = kit(rec, make)
    local k = rec.headHeight / 4.45
    form(K, k, th)
    -- 몸통에 갈라진 빛
    for i, q in ipairs({ { -0.55, 3.45, 30 }, { 0.5, 3.5, -38 }, { -0.35, 2.35, -24 }, { 0.42, 2.3, 32 }, { 0.05, 2.0, 8 } }) do
        K.add("P2Crack", "box", { 0.07 * k, 0.62 * k, 0.12 * k }, { q[1] * k, q[2] * k, -0.98 * k }, i % 2 == 0 and th.accent or th.glow, { neon = true, rot = { 0, 0, q[3] } })
    end
    K.ring("P2GroundRing", 2.9 * k, 0.16 * k, { 0, 0.08, 0 }, 24, th.glow, { neon = true, h = 0.03, tr = 0.2 })
end

-- ── 최종 보스 페이즈 2: 멸망의 오버로드 (원본 buildFinalBossModel) ───────────────────────
--   검은 갑각 · 용암 균열 · 청록 유압 · 붉은 바이저의 거대 기계 괴수
function EnemyModels.finalForm(rec, make)
    local K = kit(rec, make)
    local k = rec.headHeight / 4.5
    local skin, skin2, shell = 0x1a1024, 0x261030, 0x3a1030
    local lava, deep, cyan, red = 0xff4a1e, 0xff2038, 0x7df6ff, 0xff3344
    rec.headT = 1
    rec.head.Transparency = 1
    rec.head.CastShadow = false
    local function add(name, shape, size, pos, color, o)
        local z = {}
        for i, v in ipairs(size) do z[i] = v * k end
        return K.add(name, shape, z, { pos[1] * k, pos[2] * k, pos[3] * k }, color, o)
    end
    local function seg(name, a, b, d, color, o)
        return K.seg(name, { a[1] * k, a[2] * k, a[3] * k }, { b[1] * k, b[2] * k, b[3] * k }, d * k, color, o)
    end
    -- 다리
    for _, s in ipairs({ -1, 1 }) do
        local leg = K.hub("Leg", { 0.92 * s * k, 2.1 * k, 0 }, { swing = s * 0.7, pivot = 0 })
        add("Hip", "ell", { 1.4, 1.2, 1.4 }, { 0.92 * s, 2.02, 0.02 }, skin, { lead = leg })
        seg("Thigh", { 0.95 * s, 1.95, 0 }, { 1.1 * s, 0.85, 0.12 }, 1.05, skin2, { lead = leg })
        add("ThighPlate", "ell", { 1.0, 1.2, 0.6 }, { 1.04 * s, 1.5, -0.36 }, shell, { lead = leg, big = true, reflect = 0.15 })
        add("LegLava", "vcyl", { 1.12, 0.07, 1.12 }, { 1.03 * s, 1.18, 0.07 }, lava, { lead = leg, neon = true, rot = { 0, 0, 12 * s } })
        add("Knee", "ball", { 0.98 }, { 1.1 * s, 0.76, 0.05 }, shell, { lead = leg, reflect = 0.15 })
        seg("Shin", { 1.1 * s, 0.75, 0.1 }, { 1.1 * s, 0.1, 0.05 }, 0.8, skin, { lead = leg })
        add("Foot", "ell", { 1.3, 0.5, 1.7 }, { 1.1 * s, 0.2, -0.2 }, skin2, { lead = leg })
        for c = -1, 1 do
            add("ToePlate", "wedge", { 0.3, 0.24, 0.6 }, { 1.1 * s + c * 0.36, 0.13, -1.0 }, shell, { lead = leg, rot = { 0, -c * 10, 0 }, reflect = 0.15 })
            add("ToeLine", "box", { 0.07, 0.05, 0.34 }, { 1.1 * s + c * 0.36, 0.33, -0.78 }, cyan, { lead = leg, neon = true })
        end
        seg("LegPiston", { 1.5 * s, 1.7, -0.3 }, { 1.62 * s, 0.7, -0.25 }, 0.13, 0x9aa4b2, { lead = leg, reflect = 0.3 })
        seg("LegPistonGlow", { 1.42 * s, 1.7, -0.42 }, { 1.54 * s, 0.7, -0.37 }, 0.07, cyan, { lead = leg, neon = true })
    end
    -- 골반 · 몸통 · 가슴 갑각
    add("Pelvis", "ell", { 2.6, 1.7, 1.8 }, { 0, 2.2, 0 }, skin, { big = true })
    add("Torso", "ell", { 2.75, 2.9, 2.1 }, { 0, 3.15, 0.02 }, skin2, { big = true, reflect = 0.08 })
    for _, s in ipairs({ -1, 1 }) do
        add("ChestShell", "ell", { 1.4, 1.35, 0.8 }, { 0.62 * s, 3.5, -0.68 }, shell, { big = true, reflect = 0.18, rot = { -10, 0, 12 * s } })
        for i = 0, 2 do
            add("Rib", "ell", { 1.05, 0.22, 0.5 }, { 0.66 * s, 2.75 - i * 0.27, -0.78 + i * 0.06 }, shell, { reflect = 0.15, rot = { 0, 14 * s, 16 * s } })
            add("RibLava", "box", { 0.7, 0.05, 0.1 }, { 0.62 * s, 2.62 - i * 0.27, -0.95 + i * 0.07 }, i % 2 == 0 and lava or deep, { neon = true, rot = { 0, 14 * s, 16 * s } })
        end
        for i, q in ipairs({ { 0.35, 3.95, 40 }, { 0.95, 3.35, -28 }, { 1.12, 2.8, 18 } }) do
            add("LavaCrack", "box", { 0.06, 0.66, 0.1 }, { q[1] * s, q[2], i == 3 and -0.55 or -1.0 }, i % 2 == 0 and deep or lava, { neon = true, rot = { 0, 0, q[3] * s } })
        end
    end
    add("CoreRim", "cyl", { 0.3, 1.25 }, { 0, 3.12, -0.95 }, 0x0c0610, { rot = FRONT })
    add("CoreLava", "cyl", { 0.3, 1.02 }, { 0, 3.12, -0.99 }, lava, { rot = FRONT, neon = true })
    local core = add("Core", "ball", { 0.84 }, { 0, 3.12, -1.05 }, 0xffd166, { neon = true })
    K.light(core, 0xff5a2e, 1.1, 34)
    -- 등: 리액터 백팩 · 방열핀
    add("Reactor", "vcyl", { 1.5, 1.4, 1.5 }, { 0, 3.3, 1.1 }, skin2)
    add("ReactorRim", "vcyl", { 1.6, 0.14, 1.6 }, { 0, 3.3, 1.1 }, lava, { neon = true })
    add("ReactorEye", "cyl", { 0.2, 0.7 }, { 0, 3.36, 1.85 }, 0x38e8ff, { rot = FRONT, neon = true })
    for i = 0, 5 do
        for _, s in ipairs({ -1, 1 }) do
            add("BackFin", "wedge", { 0.1, 1.0 - i * 0.07, 0.9 }, { 0.32 * s, 2.3 + i * 0.36, 1.45 }, shell, { rot = { -20, 180, 16 * s }, reflect = 0.15 })
        end
        add("SpineGlow", "box", { 0.12, 0.2, 0.1 }, { 0, 2.3 + i * 0.36, 1.9 - math.abs(i - 2.5) * 0.12 }, i % 2 == 0 and deep or lava, { neon = true })
    end
    -- 어깨 · 팔 · 건틀릿
    for _, s in ipairs({ -1, 1 }) do
        local arm = K.hub("Arm", { 1.5 * s * k, 3.7 * k, 0 }, { swing = -s * 0.45, pivot = 0 })
        add("Pauldron", "ell", { 1.8, 1.35, 1.6 }, { 1.5 * s, 3.8, 0.02 }, shell, { lead = arm, big = true, reflect = 0.18, rot = { 0, 0, -12 * s } })
        add("PauldronLava", "vcyl", { 1.82, 0.08, 1.62 }, { 1.5 * s, 3.72, 0.02 }, lava, { lead = arm, neon = true, rot = { 0, 0, -12 * s } })
        for i = 0, 2 do
            add("ShoulderSpike", "ell", { 0.34, 1.5 - i * 0.2, 0.34 }, { (1.4 + i * 0.36) * s, 4.65 - i * 0.2, 0.15 - i * 0.2 }, skin2, { lead = arm, rot = { 10, 0, (-16 - i * 20) * s }, reflect = 0.2 })
        end
        seg("UpperArm", { 1.62 * s, 3.6, 0 }, { 1.95 * s, 2.6, 0.05 }, 0.8, skin, { lead = arm })
        seg("ArmLine", { 1.66 * s, 3.45, -0.42 }, { 1.95 * s, 2.7, -0.36 }, 0.08, cyan, { lead = arm, neon = true })
        add("Elbow", "ball", { 0.86 }, { 1.97 * s, 2.55, 0.05 }, shell, { lead = arm, reflect = 0.15 })
        seg("Forearm", { 1.97 * s, 2.5, 0 }, { 2.15 * s, 1.65, -0.6 }, 0.74, skin2, { lead = arm })
        add("ForearmPlate", "ell", { 0.96, 1.25, 0.8 }, { 2.1 * s, 2.08, -0.32 }, shell, { lead = arm, reflect = 0.18, rot = { 35, 0, 10 * s } })
        add("ArmLava", "vcyl", { 0.86, 0.07, 0.86 }, { 2.12 * s, 1.88, -0.42 }, lava, { lead = arm, neon = true, rot = { 35, 0, 10 * s } })
        add("Gauntlet", "ell", { 1.05, 0.95, 1.05 }, { 2.17 * s, 1.55, -0.68 }, shell, { lead = arm, reflect = 0.18 })
        for c = -1, 1 do
            add("Finger", "box", { 0.2, 0.44, 0.24 }, { 2.17 * s + c * 0.28, 1.2, -1.0 }, skin2, { lead = arm, rot = { -24, 0, 0 } })
            add("Claw", "ell", { 0.16, 0.55, 0.2 }, { 2.17 * s + c * 0.28, 0.9, -1.0 }, deep, { lead = arm, neon = true, rot = { 14, 0, 0 } })
        end
    end
    -- 머리: 메카 돔 · 바이저 · 턱 플라즈마
    add("Neck", "vcyl", { 1.2, 0.55, 1.2 }, { 0, 4.05, 0 }, shell)
    -- 머리와 턱은 연출에서 따로 움직인다 (포효 때 고개를 젖히고 입을 벌린다)
    local headHub = K.hub("HeadHub", { 0, 4.05 * k, 0.1 * k })
    local jawHub = K.hub("JawHub", { 0, 4.2 * k, -0.4 * k })
    local addBody, segBody = add, seg
    local function add(name, shape, size, pos, color, o)
        o = o or {}
        o.lead = o.lead or headHub
        return addBody(name, shape, size, pos, color, o)
    end
    local function seg(name, a, b, d, color, o)
        o = o or {}
        o.lead = headHub
        return segBody(name, a, b, d, color, o)
    end
    add("Skull", "ell", { 2.1, 1.75, 2.1 }, { 0, 4.55, -0.16 }, skin2, { big = true, reflect = 0.12 })
    add("BrowPlate", "wedge", { 1.62, 0.36, 0.9 }, { 0, 5.05, -0.72 }, shell, { reflect = 0.18 })
    add("FaceFrame", "box", { 1.5, 0.9, 0.4 }, { 0, 4.5, -1.02 }, 0x0c0610)
    add("Visor", "box", { 1.3, 0.24, 0.12 }, { 0, 4.64, -1.24 }, red, { neon = true })
    add("VisorLine", "box", { 1.36, 0.05, 0.14 }, { 0, 4.47, -1.23 }, lava, { neon = true })
    add("SensorEye", "ball", { 0.32 }, { 0, 4.63, -1.3 }, 0xffd166, { neon = true })
    add("MouthPlasma", "ell", { 0.9, 0.36, 0.4 }, { 0, 4.12, -1.08 }, 0xff5a1e, { neon = true })
    add("JawPlate", "box", { 1.2, 0.3, 0.7 }, { 0, 3.88, -1.0 }, shell, { lead = jawHub, rot = { -8, 0, 0 }, reflect = 0.15 })
    for i = 0, 3 do
        add("ToothLow", "wedge", { 0.14, 0.24, 0.14 }, { (i - 1.5) * 0.28, 4.08, -1.32 }, 0x9aa4b2, { lead = jawHub, reflect = 0.25 })
        add("ToothTop", "wedge", { 0.14, 0.2, 0.14 }, { (i - 1.5) * 0.28, 4.28, -1.26 }, 0x9aa4b2, { rot = { 180, 0, 0 }, reflect = 0.25 })
    end
    for _, s in ipairs({ -1, 1 }) do
        add(s < 0 and "EyeL" or "EyeR", "ell", { 0.42, 0.18, 0.1 }, { 0.44 * s, 4.67, -1.3 }, 0xffd0d4, { neon = true, rot = { 0, 0, 14 * s } })
        for i = 0, 2 do add("CheekVent", "box", { 0.26, 0.05, 0.1 }, { 0.6 * s, 4.16 + i * 0.1, -1.23 }, cyan, { neon = true }) end
        add("EarServo", "cyl", { 0.3, 0.6 }, { 1.05 * s, 4.45, -0.2 }, shell)
        add("EarLava", "cyl", { 0.08, 0.4 }, { 1.2 * s, 4.45, -0.2 }, lava, { neon = true })
        -- 휘어 오르는 거대 뿔 4마디
        local pts = { { 0.72 * s, 5.0, 0 }, { 1.15 * s, 5.5, 0.1 }, { 1.6 * s, 5.85, 0.1 }, { 1.95 * s, 6.4, -0.1 }, { 1.98 * s, 7.05, -0.4 } }
        for i = 1, 4 do
            seg("Horn", pts[i], pts[i + 1], 0.52 - i * 0.09, i % 2 == 0 and skin2 or shell, { reflect = 0.18 })
            add("HornJoint", "ball", { 0.58 - i * 0.09 }, pts[i], shell)
        end
        add("HornTip", "ell", { 0.2, 0.7, 0.2 }, { 1.95 * s, 7.25, -0.5 }, deep, { neon = true, rot = { 24, 0, 0 } })
    end
    for i = -2, 2 do
        add("CrownBand", "wedge", { 0.12, 0.7 - math.abs(i) * 0.1, 0.7 }, { i * 0.26, 5.45, 0 }, shell, { rot = { 0, 0, -i * 7 }, reflect = 0.15 })
        add("CrownGlow", "box", { 0.07, 0.3, 0.07 }, { i * 0.26, 5.4, -0.36 }, cyan, { neon = true })
    end
    -- 바닥: 붉은 고리 · 도는 용암 파편
    K.ring("GroundRing", 2.9 * k, 0.3 * k, { 0, 0.07, 0 }, 24, 0xff2d55, { neon = true, h = 0.03, tr = 0.25 })
    orbiters(K, k, 9, 3.7, 2.6, 0.6, "wedge", { 0.36 * k, 0.6 * k, 0.4 * k }, { lava, deep, 0xffd166 })
end

local BUILD = { scout = scout, stalker = stalker, spitter = spitter, detonator = detonator, drone = drone, brute = brute, gunner = gunner, bot = soldier, ally = soldier, boss = boss }

-- rec 에 겉모습을 단다. make = ModeService.makeExtraPart
function EnemyModels.build(rec, kind, make)
    local fn = BUILD[kind] or scout
    local K = kit(rec, make)
    if fn ~= brute and fn ~= gunner and fn ~= soldier and fn ~= boss then
        rec.headT = 1 -- 생물·기계형은 머리 공(판정용)을 감추고 고유 머리를 보여 준다
        rec.head.Transparency = 1
        rec.head.CastShadow = false
    end
    fn(rec, K)
end

-- 사격장 표적: 같은 겉모습을 고정된 채로 세운다 (움직이지 않으므로 용접·갱신이 없다)
--   o = { stats = Modes 적 수치, scale, base = CFrame(발밑, 앞 -Z), theme } → rec (rec.body · rec.head 가 판정)
function EnemyModels.statue(parent, kind, o)
    local st = o.stats
    local rec = {
        parts = {}, extras = {}, scale = o.scale or 1, theme = o.theme, color = st.color, glow = st.glow,
        radius = st.radius, hitY = st.hitY, headHeight = st.headHeight, headR = st.headR,
    }
    local sc = rec.scale * 3
    rec.bodyH = math.max(0.6, rec.headHeight - rec.headR * 0.9 - 0.05)
    rec.bodyCY = 0.05 + rec.bodyH / 2
    local function part(class, name, size, cf, color)
        local p = Instance.new(class)
        p.Name, p.Size, p.CFrame, p.Color = name, size, o.base * cf, color
        p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = true, false, false, false, false
        p.Material = Enum.Material.SmoothPlastic
        p.Parent = parent
        return p
    end
    rec.body = part("Part", "Body", V(rec.radius * 1.9, rec.bodyH, rec.radius * 1.3) * sc, CFrame.new(0, rec.bodyCY * sc, 0), hex(rec.color))
    rec.body.Transparency, rec.body.CanCollide, rec.body.CanQuery = 1, true, true
    rec.head = part("Part", "Head", Vector3.one * rec.headR * 2 * sc, CFrame.new(0, rec.headHeight * sc, 0), hex(rec.color))
    rec.head.Shape, rec.head.CanQuery = Enum.PartType.Ball, true
    EnemyModels.build(rec, kind, function(_, name, shape, size, pos, rot, color, material)
        rot = rot or {}
        local dim = shape == "ball" and Vector3.one * size[1] or (shape == "cyl" and V(size[1], size[2], size[2]) or V(size[1], size[2], size[3]))
        local p = part(shape == "wedge" and "WedgePart" or "Part", name, dim * sc,
            CFrame.new(V(pos[1], pos[2], pos[3]) * sc) * A(rad(rot[1] or 0), rad(rot[2] or 0), rad(rot[3] or 0)), hex(color))
        if material then p.Material = material end
        if shape == "ball" then
            p.Shape = Enum.PartType.Ball
        elseif shape == "cyl" then
            p.Shape = Enum.PartType.Cylinder
        elseif shape == "vcyl" then
            Instance.new("CylinderMesh").Parent = p
        elseif shape == "ell" then
            local mesh = Instance.new("SpecialMesh")
            mesh.MeshType = Enum.MeshType.Sphere
            mesh.Parent = p
        end
        rec.extras[#rec.extras + 1] = { part = p }
        return p
    end)
    return rec
end
return EnemyModels
