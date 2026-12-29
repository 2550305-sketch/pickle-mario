--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — WeaponDetail (ModuleScript, ReplicatedStorage.Shared)
--  WeaponModels 의 뼈대(아키타입) 위에 겹쳐 얹는 기계 부품: 레일 · 옆판과 나사 · 총열 덮개와 방열구 · 고리 ·
--  소염기 · 방아쇠울 · 손잡이 홈 · 개머리판 · 홀로그램 조준기 · 저격 조준경 · 회전 총열
--    WeaponDetail.parts(arch, spec, zoom) → 파츠 목록 (좌표·역할 규칙은 WeaponModels 와 같다)
-- ============================================================================
local WeaponDetail = {}

local HOLO = { rifle = { -0.2, 0.52 }, smg = { 0, 0.52 }, shotgun = { 0.1, 0.52 }, energy = { -0.5, 0.56 } } -- { z, 유리 가운데 높이 }

function WeaponDetail.parts(arch, spec, zoom)
    local out = {}
    local function box(n, size, pos, role, extra)
        local p = { n = n, size = size, pos = pos, role = role }
        for k, v in pairs(extra or {}) do p[k] = v end
        out[#out + 1] = p
        return p
    end
    local function tube(n, len, dia, pos, role, extra) -- 총열과 같은 방향의 원통
        local p = box(n, { len, dia }, pos, role, extra)
        p.shape, p.ryDeg = "cyl", 90
        return p
    end
    local find = {}
    for _, p in ipairs(spec.parts) do find[p.n] = p end
    local bx, by, bz = spec.body.size[1], spec.body.size[2], spec.body.size[3]
    local long = bz > 1

    -- 몸통: 옆판 · 나사 · 빛나는 홈 · 윗레일 · 아랫배
    for _, side in ipairs({ -1, 1 }) do
        local x = side * (bx / 2 + 0.008)
        box("SidePlate", { 0.03, by * 0.56, bz * 0.5 }, { x, 0.03, bz * 0.14 }, "shell")
        box("SideSlit", { 0.02, 0.028, bz * 0.36 }, { x + side * 0.012, -0.015, bz * 0.14 }, "accent")
        box("SideNose", { 0.024, by * 0.34, bz * 0.2 }, { x, -0.02, -bz * 0.28 }, "steel")
        if long then
            for _, z in ipairs({ -0.06, 0.34 }) do box("Screw", { 0.03, 0.06 }, { x + side * 0.01, 0.1, bz * z }, "steel", { shape = "cyl" }) end
            for i = 0, 2 do box("Vent", { 0.02, 0.13, 0.035 }, { x + side * 0.008, -0.02, -bz * (0.22 + i * 0.055) }, "rubber", { rxDeg = 24 }) end
        end
    end
    box("TopRail", { bx * 0.52, 0.045, bz * 0.8 }, { 0, by / 2 + 0.02, 0 }, "steel")
    if long then
        for i = 0, 8 do box("RailTooth", { bx * 0.62, 0.028, 0.055 }, { 0, by / 2 + 0.05, -bz * 0.36 + i * bz * 0.09 }, "rubber") end
    end
    box("Belly", { bx * 0.72, 0.07, bz * 0.62 }, { 0, -by / 2 - 0.025, -bz * 0.05 }, "dark")

    if long then
        box("Selector", { 0.03, 0.035, 0.11 }, { -bx / 2 - 0.035, -0.06, bz * 0.2 }, "accent", { special = "sel", rxDeg = 24 }) -- 조정간
        if arch == "energy" or arch == "minigun" then box("Charger", { 0.2, 0.09, 0.16 }, { bx / 2 + 0.05, 0.12, 0.35 }, "steel", { special = "bolt" }) end -- 장전 손잡이
    end

    -- 총열: 덮개 · 고리 · 소염기
    local b = find.Barrel
    if b then
        local len, dia, y, z = b.size[1], b.size[2], b.pos[2], b.pos[3]
        local tip, root = z - len / 2, -bz / 2
        if arch == "rifle" or arch == "smg" or arch == "sniper" then
            local g = (root - tip) * 0.52
            box("Handguard", { bx * 0.86, by * 0.66, g }, { 0, y - 0.03, root - g / 2 + 0.02 }, "body")
            box("GuardTop", { bx * 0.42, 0.04, g }, { 0, y - 0.03 + by * 0.33 + 0.015, root - g / 2 + 0.02 }, "steel")
            box("GuardNose", { bx * 0.8, by * 0.6, 0.14 }, { 0, y - 0.035, root - g - 0.04 }, "shell", { shape = "wedge" })
            for i = 0, 2 do
                for _, side in ipairs({ -1, 1 }) do
                    box("GuardVent", { 0.02, by * 0.3, 0.05 }, { side * (bx * 0.43 + 0.004), y - 0.03, root - g * (0.22 + i * 0.26) }, i == 1 and "accent" or "rubber", { rxDeg = 28 })
                end
            end
        end
        tube("BarrelRing", 0.06, dia * 1.42, { 0, y, tip + len * 0.3 }, "steel")
        tube("BarrelRing", 0.04, dia * 1.32, { 0, y, tip + len * 0.22 }, "steel")
        tube("Brake", 0.2, dia * 1.5, { 0, y, tip + 0.12 }, "dark")
        for _, side in ipairs({ -1, 1 }) do box("BrakePort", { 0.02, dia * 0.5, 0.05 }, { side * dia * 0.74, y, tip + 0.12 }, "accent") end
        if arch == "launcher" or arch == "energy" then
            for i = 1, 3 do tube("Band", 0.07, dia * 1.14, { 0, y, root - i * len * 0.19 }, i == 2 and "accent" or "steel") end
        end
    end

    -- 회전 총열 6개 (미니건)
    local spin = find.Barrels
    if spin then
        local len, z = spin.size[1], spin.pos[3]
        for i = 0, 5 do
            local a = math.rad(i * 60)
            tube("SpinBarrel", len + 0.3, 0.11, { math.cos(a) * 0.17, math.sin(a) * 0.17, z - 0.12 }, "steel", { special = "spin" })
        end
        for _, dz in ipairs({ -0.62, 0.05, 0.6 }) do tube("SpinPlate", 0.07, 0.5, { 0, 0, z + dz }, "dark", { special = "spin" }) end
    end

    -- 손잡이: 방아쇠 · 방아쇠울 · 미끄럼 홈
    local g = find.Grip
    if g then
        local gz, gy, low = g.pos[3], g.pos[2], -by / 2
        box("GuardBow", { 0.05, 0.028, 0.32 }, { 0, low - 0.19, gz - 0.25 }, "steel")
        box("GuardPost", { 0.05, 0.2, 0.028 }, { 0, low - 0.1, gz - 0.41 }, "steel")
        box("Trigger", { 0.035, 0.13, 0.035 }, { 0, low - 0.08, gz - 0.24 }, "accent", { rxDeg = -16 })
        local sin = math.sin(math.rad(g.rxDeg or 0))
        for i = -1, 2 do
            local t = -0.02 - i * 0.075
            box("GripRib", { g.size[1] + 0.014, 0.03, g.size[3] + 0.014 }, { 0, gy + t, gz + t * sin }, "rubber", { rxDeg = g.rxDeg })
        end
    end

    -- 개머리판
    local st = find.Stock
    if st then
        local w, h, len, y, z = st.size[1], st.size[2], st.size[3], st.pos[2], st.pos[3]
        box("ButtPad", { w + 0.03, h + 0.14, 0.09 }, { 0, y - 0.03, z + len / 2 + 0.03 }, "rubber")
        box("StockHeel", { w * 0.8, 0.18, len * 0.72 }, { 0, y - h / 2 - 0.08, z + len * 0.12 }, "dark", { shape = "wedge", rzDeg = 180 })
        box("CheekPlate", { w * 0.84, 0.045, len * 0.6 }, { 0, y + h / 2 + 0.015, z + len * 0.06 }, "shell")
        for _, side in ipairs({ -1, 1 }) do box("StockSlot", { 0.02, h * 0.3, len * 0.42 }, { side * (w / 2 + 0.004), y, z + len * 0.05 }, "rubber") end
    end

    -- 조준 장치
    if zoom then
        if not find.Scope then
            tube("Scope", 0.95, 0.24, { 0, 0.36, -0.3 }, "dark")
            box("ScopeMount", { 0.12, 0.16, 0.3 }, { 0, 0.24, -0.3 }, "steel")
        end
        local y = find.Scope and find.Scope.pos[2] or 0.36
        tube("ScopeRing", 0.07, 0.29, { 0, y, -0.1 }, "steel")
        tube("ScopeRing", 0.07, 0.29, { 0, y, -0.5 }, "steel")
        tube("Ocular", 0.2, 0.3, { 0, y, 0.2 }, "rubber")
        tube("Objective", 0.26, 0.34, { 0, y, -0.84 }, "rubber")
        tube("ObjectiveGlass", 0.02, 0.28, { 0, y, -0.98 }, "glow")
        box("Turret", { 0.12, 0.13 }, { 0, y + 0.15, -0.3 }, "steel", { shape = "cyl", rzDeg = 90 })
        box("TurretSide", { 0.12, 0.12 }, { 0.15, y, -0.3 }, "steel", { shape = "cyl" })
    elseif HOLO[arch] then
        local z, y = HOLO[arch][1], HOLO[arch][2]
        local low = by / 2 + 0.04
        box("HoloBase", { 0.2, y - 0.13 - low, 0.3 }, { 0, (y - 0.13 + low) / 2, z }, "dark")
        for _, side in ipairs({ -1, 1 }) do box("HoloPost", { 0.028, 0.28, 0.09 }, { side * 0.15, y, z }, "steel") end
        box("HoloTop", { 0.328, 0.028, 0.09 }, { 0, y + 0.145, z }, "steel")
        box("HoloFoot", { 0.328, 0.028, 0.09 }, { 0, y - 0.13, z }, "steel")
        box("HoloGlass", { 0.27, 0.25, 0.012 }, { 0, y + 0.005, z }, "glass", { tr = 0.86 })
        box("HoloDot", { 0.016 }, { 0, y, z - 0.012 }, "glow", { shape = "ball" })
    end
    return out
end

return WeaponDetail