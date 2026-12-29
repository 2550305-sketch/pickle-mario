--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ArenaNav (ModuleScript, Server)
--  적이 벽을 돌아가고 경사로를 오르게 하는 판정 (원본 resolveCircle · groundHeightIn · rampHeightAt · steerEnemy)
--    local nav = ArenaNav.new(OriginalMaps 자료, cx, cz)   단위 m
--    nav:step(rec, dx, dz, dist, radius)  한 걸음(벽을 만나면 옆으로 돌아간다) · nav:settle(rec, radius, dt)  벽 밖으로 밀고 지면에 붙인다
-- ============================================================================
local ArenaNav = {}
ArenaNav.__index = ArenaNav

local S = 3
local STEP_UP, BODY_H, LOW_DECK_TOP = 0.58, 1.72, 1.25

function ArenaNav.new(data, cx, cz)
    local self = setmetatable({ cx = cx, cz = cz, bounds = data.bounds, ramps = data.ramps, solids = {} }, ArenaNav)
    for i, c in ipairs(data.solids) do
        local low = c[6] - c[5] <= 0.5 and c[6] <= LOW_DECK_TOP
        self.solids[i] = { c[1], c[2], c[3], c[4], c[5], c[6], low and 1.35 or STEP_UP }
    end
    return self
end

-- 맵 안 좌표(중심 0,0)로 받아 벽 밖으로 밀어낸 좌표를 돌려준다
function ArenaNav:resolve(x, z, r, feet)
    local b = self.bounds
    if b.circle then
        local d, max = math.sqrt(x * x + z * z), b.circle - r
        if d > max then x, z = x / d * max, z / d * max end
    else
        x, z = math.clamp(x, r - b.x, b.x - r), math.clamp(z, r - b.z, b.z - r)
    end
    for _, c in ipairs(self.solids) do
        if c[6] > feet + c[7] and c[5] <= feet + BODY_H then
            local nx, nz = math.clamp(x, c[1], c[2]), math.clamp(z, c[3], c[4])
            local dx, dz = x - nx, z - nz
            local d2 = dx * dx + dz * dz
            if d2 < r * r then
                if d2 > 1e-7 then
                    local d = math.sqrt(d2)
                    x, z = nx + dx / d * r, nz + dz / d * r
                else
                    local pl, pr, pb, pf = x - c[1], c[2] - x, z - c[3], c[4] - z
                    local m = math.min(pl, pr, pb, pf)
                    if m == pl then x = c[1] - r elseif m == pr then x = c[2] + r elseif m == pb then z = c[3] - r else z = c[4] + r end
                end
            end
        end
    end
    return x, z
end

function ArenaNav:ground(x, z, feet)
    local h = 0
    for _, r in ipairs(self.ramps) do
        if x >= r[1] and x <= r[2] and z >= r[3] and z <= r[4] then
            local a, lo, hi = x, r[1], r[2]
            if not r[5] then a, lo, hi = z, r[3], r[4] end
            if r[6] > 0 then hi -= 0.55 else lo += 0.55 end -- 위쪽 끝 0.55m 는 발판 안으로 이어진 평평한 부분
            local t = math.clamp((r[6] > 0 and a - lo or hi - a) / math.max(1e-4, hi - lo), 0, 1)
            local y = r[7] + (r[8] - r[7]) * t
            if y <= feet + STEP_UP + 0.16 and y > h then h = y end
        end
    end
    for _, c in ipairs(self.solids) do
        if c[6] > h and c[6] <= feet + c[7] + 0.16 and x >= c[1] and x <= c[2] and z >= c[3] and z <= c[4] then h = c[6] end
    end
    return h
end

function ArenaNav:clear(x, z, r) -- 월드 좌표(m)
    local lx, lz = x - self.cx, z - self.cz
    local nx, nz = self:resolve(lx, lz, r, 0)
    return math.abs(nx - lx) + math.abs(nz - lz) < 0.02
end

function ArenaNav:settle(rec, radius, dt)
    local x, y, z = rec.pos.X / S - self.cx, rec.pos.Y / S, rec.pos.Z / S - self.cz
    x, z = self:resolve(x, z, radius, y + 0.26)
    local g = self:ground(x, z, y + 0.45)
    y = g > y + 0.02 and g or y + (g - y) * (1 - math.exp(-14 * dt))
    rec.pos = Vector3.new((x + self.cx) * S, y * S, (z + self.cz) * S)
end

-- (dx, dz) 방향으로 dist(m) 만큼. 막히면 한쪽으로 돌아가고, 그쪽도 막히면 축 방향으로 빠져나온다
function ArenaNav:step(rec, dx, dz, dist, radius, dt)
    local x, z, feet = rec.pos.X / S - self.cx, rec.pos.Z / S - self.cz, rec.pos.Y / S + 0.26
    local function probe(tx, tz)
        local wx, wz = x + tx * dist * 3, z + tz * dist * 3
        local px, pz = self:resolve(wx, wz, radius, feet)
        local drift = math.sqrt((px - wx) ^ 2 + (pz - wz) ^ 2)
        return drift < dist * 0.6, drift
    end
    local function apply(tx, tz)
        x, z = self:resolve(x + tx * dist, z + tz * dist, radius, feet)
    end
    if (rec.detourT or 0) <= 0 and probe(dx, dz) then
        apply(dx, dz)
    else
        if (rec.detourT or 0) <= 0 then
            local lf, ld = probe(-dz, dx)
            local rf, rd = probe(dz, -dx)
            local curFree, otherFree = rf, lf
            if rec.detourDir == 1 then curFree, otherFree = lf, rf end
            if not rec.detourDir or (not curFree and otherFree) then
                rec.detourDir = (lf and not rf) and 1 or (rf and not lf) and -1 or (ld <= rd and 1 or -1)
            end
            rec.detourT = 0.5
        end
        rec.detourT -= dt
        local tx, tz = -dz * rec.detourDir * 0.92 + dx * 0.08, dx * rec.detourDir * 0.92 + dz * 0.08
        if probe(tx, tz) then
            apply(tx, tz)
        else
            rec.detourT = 0
            rec.detourDir = -rec.detourDir
            local ax, az = 0, dz >= 0 and 1 or -1
            if math.abs(dx) > math.abs(dz) then ax, az = dx >= 0 and 1 or -1, 0 end
            if probe(ax, az) then apply(ax, az) elseif probe(-ax, -az) then apply(-ax, -az) end
        end
    end
    rec.pos = Vector3.new((x + self.cx) * S, rec.pos.Y, (z + self.cz) * S)
end

return ArenaNav