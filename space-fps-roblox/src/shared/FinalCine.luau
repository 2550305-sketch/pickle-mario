--!strict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalCine (ModuleScript, Shared)
--  최종 보스(10-5) 연출 시간표. 서버(FinalBoss)와 화면(FinalCineFX)이 같은 값을 쓴다.
--    intro 변신 → (전투) → roar HP 1 포효·날려 보내기 → climb 발판 등반 → qte 연타 → finish 연쇄 폭발 → win
--  원본: startFinalPhase2 · startFinalRoar · finalStartClimbCourse · finalClimbObstacles · startFinalQTE · finalQteComplete
-- ============================================================================
local FC = {
    TAG = "SF_FinalBoss",   -- 서버가 직접 움직이는 보스 파츠 (화면에서 자세를 바꿀 것)
    BOSS_Z = -52,           -- 보스가 서는 곳 (아레나 가운데 기준 m)
    INTRO_GAP = 36,         -- 변신은 플레이어 앞 이만큼 떨어진 곳에서 (너무 멀면 싸움이 비어 버린다)
    LAND_Z = 70,            -- 포효에 날아가 떨어지는 곳
    INTRO = 3.4,
    ROAR = 1.55,            -- 포효가 플레이어를 날려 보내는 순간
    FLY = 1.8,
    LAND = 0.9,             -- 착지한 뒤 등반이 시작될 때까지
    NEED = 18,              -- 연타 횟수
    TAP_GAP = 0.055,        -- 연타 최소 간격 (초)
    QTE_MAX = 25,           -- 연타를 못 하는 상황이어도 여기서 끝난다
    FINISH = 2.0,
    WIN = 5.0,              -- 격퇴 뒤 결과 화면까지
}

-- ── 등반 코스 (좌표는 모두 m) ────────────────────────────────────────────────
--  착지점 앞 진입로 → 보스를 1.25바퀴 감아 오르는 나선 → 머리보다 10.8m 높은 정상.
--  서버(체크포인트·낙하·가시·경비)와 화면(발판 파츠)이 같은 함수로 같은 코스를 만든다.
FC.CLIMB = {
    R0 = 55, R1 = 18, SWEEP = math.pi * 2.5, GAP = 2.62, SUMMIT = 10.8,
    W = 3.4, D = 2.4, REST_W = 6.6, REST_D = 4.2,  -- 발판 폭(길을 가로지르는 쪽) · 길이
    WALL_H = 1.0, WALL_T = 0.34, WALL_W = 3.3,     -- 뛰어넘는 낮은 벽
    TRAP_DOWN = 2.1, TRAP_WARN = 0.55, TRAP_UP = 1.35, TRAP_W = 2.7, TRAP_D = 1.55, SPIKE_H = 0.62, TRAP_DMG = 20,
    FALL_DMG = 50, GRACE = 1.2,
    MOB_EVERY = 8, FIRE_EVERY = 2.2, FIRE_DMG = 12, FIRE_R = 2,
}

export type Step = { x: number, y: number, z: number, yaw: number, w: number, d: number, rest: boolean }
export type Mark = { i: number, phase: number }
export type Course = { steps: { Step }, walls: { Mark }, traps: { Mark }, guards: { Mark }, summit: Step, headX: number, headY: number, headZ: number }

-- bx, bz 보스 · headY 머리 높이 · lx, lz 착지점
function FC.course(bx: number, bz: number, headY: number, lx: number, lz: number): Course
    local C = FC.CLIMB
    local steps: { Step } = {}
    local function add(x: number, y: number, z: number, rest: boolean)
        steps[#steps + 1] = { x = x, y = y, z = z, yaw = 0, w = rest and C.REST_W or C.W, d = rest and C.REST_D or C.D, rest = rest }
    end
    -- ① 진입로
    local z0, z1 = lz - 3.2, bz + C.R0
    local y0, y1 = 0.55, 2.6
    local len = math.sqrt((bx - lx) ^ 2 + (z1 - z0) ^ 2)
    local n = math.max(10, math.floor(len / C.GAP + 0.5) + 1)
    for i = 0, n - 1 do
        local f = i / (n - 1)
        add(lx + (bx - lx) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f, i == 0)
    end
    -- ② 나선: 발판 사이 호 길이가 일정하게
    local k = (C.R1 - C.R0) / C.SWEEP
    local total, prev = 0, C.R0
    for i = 1, 720 do
        local r = C.R0 + k * C.SWEEP * i / 720
        total += math.sqrt((r - prev) ^ 2 + (r * C.SWEEP / 720) ^ 2)
        prev = r
    end
    local m = math.max(48, math.floor(total / C.GAP + 0.5) + 1)
    local top = headY + C.SUMMIT
    local th = 0
    for i = 1, m - 1 do
        local r = C.R0 + k * th
        th += total / (m - 1) / math.sqrt(k * k + r * r)
        r = C.R0 + k * th
        add(bx + math.sin(th) * r, y1 + (top - 0.45 - y1) * i / (m - 1), bz + math.cos(th) * r, i % 12 == 0)
    end
    for i, s in ipairs(steps) do -- 길 방향으로 돌려 놓는다
        local a, b = steps[math.max(1, i - 1)], steps[math.min(#steps, i + 1)]
        s.yaw = math.atan2(b.x - a.x, b.z - a.z)
    end
    -- ③ 정상: 마지막 발판 자리
    local last = steps[#steps]
    last.y, last.rest, last.w, last.d = top, true, 5.6, 4.4

    -- ④ 장애물: 진입로와 정상 부근은 비워 둔다
    local lo, hi = n + 4, #steps - 6
    local used: { number } = {}
    local function pick(frac: number, rest: boolean): number?
        local want = math.floor(lo + (hi - lo) * frac + 0.5)
        for off = 0, 15 do
            for _, i in ipairs({ want - off, want + off }) do
                local free = i > lo and i < hi and steps[i].rest == rest
                for _, q in ipairs(used) do
                    if math.abs(q - i) < 3 then free = false end
                end
                if free then
                    used[#used + 1] = i
                    return i
                end
            end
        end
        return nil
    end
    local function place(list: { Mark }, fracs: { number }, rest: boolean)
        for _, f in ipairs(fracs) do
            local i = pick(f, rest)
            if i then list[#list + 1] = { i = i, phase = #used * 0.7 } end
        end
    end
    local walls: { Mark }, traps: { Mark }, guards: { Mark } = {}, {}, {}
    place(guards, { 0.30, 0.53, 0.76 }, true) -- 안식처는 몇 곳 없으니 먼저 잡는다
    place(walls, { 0.13, 0.35, 0.57, 0.79 }, false)
    place(traps, { 0.24, 0.46, 0.68 }, false)
    return { steps = steps, walls = walls, traps = traps, guards = guards, summit = last, headX = bx, headY = headY, headZ = bz }
end

-- 가시의 상태: "down" · "warn" · "up", 솟은 정도 0~1. t 는 등반이 시작된 뒤 지난 초
function FC.trap(mark: Mark, t: number): (string, number)
    local C = FC.CLIMB
    local q = (t + mark.phase) % (C.TRAP_DOWN + C.TRAP_WARN + C.TRAP_UP)
    if q < C.TRAP_DOWN then return "down", 0 end
    if q < C.TRAP_DOWN + C.TRAP_WARN then return "warn", 0.06 end
    return "up", math.min(1, (q - C.TRAP_DOWN - C.TRAP_WARN) / 0.12)
end

return FC