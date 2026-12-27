--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — BossPatterns (ModuleScript, ReplicatedStorage.Shared)
--  스토리 1·2·3부 마지막 보스(5-5)의 페이즈 2 전용 공격 15종 — 수치와 장판 판정
--  (원본 index.html v7.27: BOSS_P2_NAME · BOSS_P2_GAP · p2StepHazards)
--
--  서버(BossPhase2)는 피해를, 클라이언트(BossPhase2FX)는 그림을 맡는다. 둘 다 이 파일의 같은 식을
--  같은 서버 시계(GetServerTimeNow)로 계산하므로 보이는 장판과 맞는 장판이 어긋나지 않는다.
--
--  장판 h — 좌표·길이는 모두 미터, t 는 장판이 생긴 뒤 지난 초
--    zone  { x, z, r, H, warn, dmg }                 원 예고 → 기둥 폭발
--    line  { x, z, ang, len, w, warn, dmg }          선 예고 → 빔 (ang 0 = +Z)
--    wave  { x, z, delay, speed, maxR, thick, dmg }  퍼지는 고리 (뛰어넘는다)
--    drop  { x, z, r, warn, dmg }                    그림자 예고 → 낙하 폭발
--    pull  { x, z, r, dur, str, dmg }                끌어당김 → 수축 폭발
--    sweep { x, z, len, w, warn, live, spin, dmg }   회전 빔
--    shot  { x, y, z, vx, vy, vz, r, homing, dmg }   성광탄 · 거품
-- ============================================================================
local BP = {}

BP.CAMPS = {
    [0] = { "starfall", "singularity", "novaring", "cometline", "starcall" },
    [1] = { "legion", "blacksun", "execution", "thronefall", "eclipse" },
    [2] = { "tide", "pressure", "whirlpool", "thunder", "bubble" },
}
BP.NAME = {
    starfall = "별의 낙하", singularity = "중력 특이점", novaring = "성운 확산", cometline = "유성 궤도", starcall = "성광 소환",
    legion = "제국 군단", blacksun = "흑태양", execution = "처형의 검", thronefall = "왕좌 강타", eclipse = "일식 — 시야가 가려진다",
    tide = "해일", pressure = "수압 분쇄", whirlpool = "소용돌이", thunder = "심해 전격", bubble = "심해 괴수",
}
-- 이 공격을 쓴 뒤 다음 공격까지의 시간(초)
BP.GAP = {
    starfall = 6.6, singularity = 7.6, novaring = 7.0, cometline = 7.0, starcall = 8.4,
    legion = 8.6, blacksun = 7.2, execution = 7.2, thronefall = 7.2, eclipse = 7.8,
    tide = 7.2, pressure = 7.0, whirlpool = 7.8, thunder = 6.8, bubble = 8.2,
}

BP.DROP_FROM = 26                -- 낙하 시작 높이(m)
BP.DROP_SPEED = 62               -- 낙하 속도(m/s)
BP.DROP_SEC = (26 - 0.9) / 62    -- 떨어지는 데 걸리는 시간
BP.ZONE_LIVE = 0.5
BP.LINE_LIVE = 0.95
BP.PULL_FADE = 0.6
BP.SHOT_LIFE = 5
BP.WAVE_R0 = 1.2
-- 발이 이보다 높으면 고리를 넘은 것으로 본다. 원본은 0.95m 이지만 Roblox 중력은 원본의 약 3배라 같은 높이를 뛰어도
-- 떠 있는 시간이 짧다 → 넘을 수 있는 시간이 원본과 같은 0.34초가 되는 높이로 낮췄다.
BP.WAVE_CLEAR = 0.33

function BP.duration(h)
    local k = h.k
    if k == "zone" then return h.warn + BP.ZONE_LIVE end
    if k == "line" then return h.warn + BP.LINE_LIVE end
    if k == "wave" then return h.delay + (h.maxR - BP.WAVE_R0) / h.speed end
    if k == "drop" then return h.warn + BP.DROP_SEC end
    if k == "pull" then return h.dur + BP.PULL_FADE end
    if k == "sweep" then return h.warn + h.live end
    return BP.SHOT_LIFE
end

function BP.waveRadius(h, t)
    return BP.WAVE_R0 + h.speed * (t - h.delay)
end

local function flat(h, px, pz)
    local dx, dz = px - h.x, pz - h.z
    return math.sqrt(dx * dx + dz * dz)
end

-- 빔 위의 위치: 빔 방향으로 간 거리, 빔에서 옆으로 벗어난 거리
local function onBeam(h, ang, px, pz)
    local dx, dz = px - h.x, pz - h.z
    local s, c = math.sin(ang), math.cos(ang)
    return dx * s + dz * c, math.abs(dx * c - dz * s)
end

-- 원본에 있던 0.4~0.5m 의 보이지 않는 여유 판정은 뺐다 — 서버가 보는 위치에 오차가 있으므로 그린 테두리를 넘기지 않는다.
-- 이번 순간 발 위치 (px, py, pz) 의 플레이어가 맞는가. 한 번만 터지는 장판은 h.fired 로 표시한다.
function BP.hits(h, t, px, py, pz)
    local k = h.k
    if k == "zone" then
        if h.fired or t < h.warn then return false end
        h.fired = true
        return flat(h, px, pz) < h.r and py < h.H * 0.75
    elseif k == "drop" then
        if h.fired or t < h.warn + BP.DROP_SEC then return false end
        h.fired = true
        return flat(h, px, pz) < h.r
    elseif k == "pull" then
        if h.fired or t < h.dur then return false end
        h.fired = true
        return flat(h, px, pz) < h.r and py < 1.8
    elseif k == "wave" then
        if h.fired or t < h.delay then return false end
        -- 고리가 지나가는 동안 한 번이라도 떠 있었으면 넘은 것이다. 서버가 보는 점프 시점은 0.1초쯤 들쭉날쭉해서
        -- 순간마다 따지면 제대로 넘은 점프도 맞는다.
        if math.abs(flat(h, px, pz) - BP.waveRadius(h, t)) < h.thick then
            h.inside = true
            h.cleared = h.cleared or py >= BP.WAVE_CLEAR
        elseif h.inside then
            h.fired = true
            return not h.cleared
        end
    elseif k == "line" then
        if t < h.warn or t < (h.nextHit or 0) then return false end
        local along, side = onBeam(h, h.ang, px, pz)
        if math.abs(along) <= h.len * 0.5 and side <= h.w * 0.5 + 0.1 and py < 2.6 then
            h.nextHit = t + 0.45
            return true
        end
    elseif k == "sweep" then
        if t < h.warn or t < (h.nextHit or 0) then return false end
        local along, side = onBeam(h, h.spin * t, px, pz)
        if along > 0.6 and along < h.len and side <= h.w * 0.5 + 0.1 and py < 1.5 then
            h.nextHit = t + 0.42
            return true
        end
    end
    return false
end

-- 투사체를 시각 t 까지 1/60초씩 움직인다. px, py, pz 는 플레이어 발 위치.
-- blocked(from, to) 가 참이면 벽에 막힌 것. 반환: nil(계속) · "hit" · "wall"
local STEP = 1 / 60
function BP.stepShot(h, t, px, py, pz, blocked)
    local ty = py + 1.2
    h.done = h.done or 0
    while h.done + STEP <= t do
        h.done += STEP
        if h.homing then
            local dx, dy, dz = px - h.x, ty - h.y, pz - h.z
            local d = math.sqrt(dx * dx + dy * dy + dz * dz)
            local sp = math.sqrt(h.vx * h.vx + h.vy * h.vy + h.vz * h.vz)
            -- 정면 쪽에 있을 때만 따라간다 — 지나친 뒤에는 되돌아오지 않는다
            if d > 0.5 and (dx * h.vx + dy * h.vy + dz * h.vz) / (d * sp) > -0.1 then
                local k = math.min(1, h.homing * STEP)
                local nx, ny, nz = h.vx / sp * (1 - k) + dx / d * k, h.vy / sp * (1 - k) + dy / d * k, h.vz / sp * (1 - k) + dz / d * k
                local n = math.sqrt(nx * nx + ny * ny + nz * nz)
                h.vx, h.vy, h.vz = nx / n * sp, ny / n * sp, nz / n * sp
            end
        end
        local ox, oy, oz = h.x, h.y, h.z
        h.x += h.vx * STEP
        h.y += h.vy * STEP
        h.z += h.vz * STEP
        local dx, dy, dz = px - h.x, ty - h.y, pz - h.z
        local reach = 0.45 + h.r
        if dx * dx + dy * dy + dz * dz < reach * reach then return "hit" end
        if blocked and blocked(ox, oy, oz, h.x, h.y, h.z) then return "wall" end
    end
    return nil
end

return BP
