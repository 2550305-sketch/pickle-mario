--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Missions (ModuleScript, ReplicatedStorage.Shared)
--  원본: 2550305-sketch/pickle-mario  fps/index.html  (Space FPS v7.52, 2026-12-22)
--    · ATT_REWARDS  index.html:9016 — 7일 출석 보상 (코인·XP·7일차 special)
--        마지막 수령에서 24시간 뒤 다음 Day, 24+24=48시간(ATT_BREAK_MS)을 넘기면 Day 1 로 초기화
--    · QUEST_DEFS   index.html:9025 — 미션 풀 50종 (일일 3종 · 주간 2종)
--        일일 미션은 매일 3개 · 주간 미션은 매주 월요일 2개를 풀에서 뽑는다 (QUEST_DAILY_COUNT=3 · QUEST_WEEKLY_COUNT=2)
--        모든 미션은 실제 플레이 카운터(metric)와 1:1 로 연결된다 (원본 questBump)
--  날짜 키는 한국 시간(KST = UTC+9) 기준으로 계산한다 (Roblox 서버 os.date 는 UTC — 원본의 '로컬' 기준을 KST 로 옮김)
-- ============================================================================

local Missions = {}

Missions.ATT_MS = 86400000
Missions.ATT_BREAK_MS = 172800000

-- 7일 출석 보상 (index.html:9016)
Missions.ATT_REWARDS = {
    { coin = 75, xp = 0 },
    { coin = 100, xp = 40 },
    { coin = 125, xp = 0 },
    { coin = 150, xp = 60 },
    { coin = 175, xp = 0 },
    { coin = 200, xp = 80 },
    { coin = 400, xp = 150, special = true },
}

-- 미션 풀 50종 (index.html:9025) — pool "d"=일일(3종) · "w"=주간(2종)
Missions.QUESTS = {
    { id = "d_kill20", pool = "d", metric = "kills", target = 20, coin = 75, xp = 40, ko = "적 20명 처치", en = "Eliminate 20 enemies" },
    { id = "d_kill50", pool = "d", metric = "kills", target = 50, coin = 150, xp = 70, ko = "적 50명 처치", en = "Eliminate 50 enemies" },
    { id = "d_boss1", pool = "d", metric = "bossKills", target = 1, coin = 125, xp = 60, ko = "보스 1회 격파", en = "Defeat 1 boss" },
    { id = "d_wave5", pool = "d", metric = "wavesCleared", target = 5, coin = 100, xp = 50, ko = "웨이브 5회 클리어", en = "Clear 5 waves" },
    { id = "d_wave12", pool = "d", metric = "wavesCleared", target = 12, coin = 175, xp = 80, ko = "웨이브 12회 클리어", en = "Clear 12 waves" },
    { id = "d_range1", pool = "d", metric = "rangeRuns", target = 1, coin = 50, xp = 30, ko = "사격장 1판 완료", en = "Finish 1 range session" },
    { id = "d_range700", pool = "d", metric = "rangeScore700", target = 1, coin = 125, xp = 60, ko = "사격장 한 판 700점", en = "Score 700 in one range session" },
    { id = "d_rangehit60", pool = "d", metric = "rangeHits", target = 60, coin = 100, xp = 45, ko = "사격장 명중 60회", en = "Land 60 range hits" },
    { id = "d_battle1", pool = "d", metric = "battleRuns", target = 1, coin = 60, xp = 30, ko = "배틀 1판 완료", en = "Finish 1 battle match" },
    { id = "d_surv1", pool = "d", metric = "survivalRuns", target = 1, coin = 60, xp = 30, ko = "서바이벌 1판 완료", en = "Finish 1 survival run" },
    { id = "d_surv60", pool = "d", metric = "survSeconds", target = 60, coin = 100, xp = 45, ko = "서바이벌 누적 60초", en = "Survive 60 seconds in total" },
    { id = "d_surv180", pool = "d", metric = "survRun180", target = 1, coin = 150, xp = 70, ko = "서바이벌 한 판 3분", en = "Survive 3 minutes in one run" },
    { id = "d_duel1", pool = "d", metric = "duelRuns", target = 1, coin = 75, xp = 40, ko = "AI 대전 1판 완료", en = "Finish 1 AI duel" },
    { id = "d_duelwin", pool = "d", metric = "duelWins", target = 1, coin = 150, xp = 75, ko = "AI 대전 승리", en = "Win 1 AI duel" },
    { id = "d_coin500", pool = "d", metric = "coinsEarned", target = 500, coin = 100, xp = 40, ko = "코인 500 획득", en = "Earn 500 coins" },
    { id = "d_coin1500", pool = "d", metric = "coinsEarned", target = 1500, coin = 200, xp = 90, ko = "코인 1,500 획득", en = "Earn 1,500 coins" },
    { id = "d_up3", pool = "d", metric = "upgradesBought", target = 3, coin = 75, xp = 40, ko = "업그레이드 3회 구매", en = "Buy 3 upgrades" },
    { id = "d_up8", pool = "d", metric = "upgradesBought", target = 8, coin = 150, xp = 70, ko = "업그레이드 8회 구매", en = "Buy 8 upgrades" },
    { id = "d_slide3", pool = "d", metric = "slideKills", target = 3, coin = 125, xp = 60, ko = "슬라이드 중 3명 처치", en = "Kill 3 enemies while sliding" },
    { id = "d_air3", pool = "d", metric = "airKills", target = 3, coin = 125, xp = 60, ko = "점프 중 3명 처치", en = "Kill 3 enemies while airborne" },
    { id = "d_long5", pool = "d", metric = "longKills", target = 5, coin = 125, xp = 60, ko = "25m 밖에서 5명 처치", en = "Kill 5 enemies from 25m or more" },
    { id = "d_close5", pool = "d", metric = "closeKills", target = 5, coin = 100, xp = 50, ko = "6m 안에서 5명 처치", en = "Kill 5 enemies within 6m" },
    { id = "d_shotgun10", pool = "d", metric = "shotgunKills", target = 10, coin = 125, xp = 60, ko = "샷건으로 10명 처치", en = "Get 10 shotgun kills" },
    { id = "d_sniper5", pool = "d", metric = "sniperKills", target = 5, coin = 125, xp = 60, ko = "스나이퍼로 5명 처치", en = "Get 5 sniper kills" },
    { id = "d_multi3", pool = "d", metric = "multiKills", target = 3, coin = 125, xp = 60, ko = "2.5초 안에 2킬 3회", en = "Land 3 rapid double kills" },
    { id = "d_wavekill15", pool = "d", metric = "waveKills15", target = 1, coin = 150, xp = 70, ko = "한 웨이브에서 15명 처치", en = "Kill 15 enemies in one wave" },
    { id = "d_nodeath3", pool = "d", metric = "noDeathWaves", target = 3, coin = 150, xp = 70, ko = "피해 없이 웨이브 3회 클리어", en = "Clear 3 waves without taking damage" },
    { id = "d_hard1", pool = "d", metric = "hardRuns", target = 1, coin = 175, xp = 80, ko = "어려움 난이도 1판 완료", en = "Finish 1 match on Hard" },
    { id = "d_match3", pool = "d", metric = "matches", target = 3, coin = 100, xp = 45, ko = "3판 완료", en = "Finish 3 matches" },
    { id = "d_match5", pool = "d", metric = "matches", target = 5, coin = 175, xp = 80, ko = "5판 완료", en = "Finish 5 matches" },
    { id = "d_xp200", pool = "d", metric = "xpEarned", target = 200, coin = 125, xp = 50, ko = "경험치 200 획득", en = "Earn 200 XP" },
    { id = "d_outfit1", pool = "d", metric = "outfitBuys", target = 1, coin = 125, xp = 50, ko = "옷 1벌 구매", en = "Buy 1 outfit piece" },
    { id = "d_weapon1", pool = "d", metric = "weaponUnlocks", target = 1, coin = 150, xp = 60, ko = "무기 1정 해금", en = "Unlock 1 weapon" },
    { id = "d_mapsnow", pool = "d", metric = "map_snow", target = 1, coin = 125, xp = 50, ko = "설원 기지에서 1판", en = "Play 1 match on Snow Base" },
    { id = "d_maproof", pool = "d", metric = "map_rooftop", target = 1, coin = 125, xp = 50, ko = "빌딩 옥상에서 1판", en = "Play 1 match on Rooftop" },
    { id = "w_kill200", pool = "w", metric = "kills", target = 200, coin = 600, xp = 250, ko = "적 200명 처치", en = "Eliminate 200 enemies" },
    { id = "w_boss5", pool = "w", metric = "bossKills", target = 5, coin = 500, xp = 220, ko = "보스 5회 격파", en = "Defeat 5 bosses" },
    { id = "w_wave30", pool = "w", metric = "wavesCleared", target = 30, coin = 450, xp = 200, ko = "웨이브 30회 클리어", en = "Clear 30 waves" },
    { id = "w_range5", pool = "w", metric = "rangeRuns", target = 5, coin = 350, xp = 150, ko = "사격장 5판 완료", en = "Finish 5 range sessions" },
    { id = "w_range1000", pool = "w", metric = "rangeScore1000", target = 1, coin = 500, xp = 220, ko = "사격장 한 판 1,000점", en = "Score 1,000 in one range session" },
    { id = "w_surv300", pool = "w", metric = "survSeconds", target = 300, coin = 400, xp = 180, ko = "서바이벌 누적 5분", en = "Survive 5 minutes in total" },
    { id = "w_duel5", pool = "w", metric = "duelRuns", target = 5, coin = 400, xp = 180, ko = "AI 대전 5판 완료", en = "Finish 5 AI duels" },
    { id = "w_win3", pool = "w", metric = "duelWins", target = 3, coin = 600, xp = 260, ko = "AI 대전 3승", en = "Win 3 AI duels" },
    { id = "w_coin6000", pool = "w", metric = "coinsEarned", target = 6000, coin = 600, xp = 250, ko = "코인 6,000 획득", en = "Earn 6,000 coins" },
    { id = "w_up25", pool = "w", metric = "upgradesBought", target = 25, coin = 400, xp = 170, ko = "업그레이드 25회 구매", en = "Buy 25 upgrades" },
    { id = "w_slide15", pool = "w", metric = "slideKills", target = 15, coin = 450, xp = 200, ko = "슬라이드 중 15명 처치", en = "Kill 15 enemies while sliding" },
    { id = "w_air15", pool = "w", metric = "airKills", target = 15, coin = 450, xp = 200, ko = "점프 중 15명 처치", en = "Kill 15 enemies while airborne" },
    { id = "w_hard5", pool = "w", metric = "hardRuns", target = 5, coin = 550, xp = 230, ko = "어려움 난이도 5판 완료", en = "Finish 5 matches on Hard" },
    { id = "w_nodeath10", pool = "w", metric = "noDeathWaves", target = 10, coin = 500, xp = 210, ko = "피해 없이 웨이브 10회 클리어", en = "Clear 10 waves without damage" },
    { id = "w_match20", pool = "w", metric = "matches", target = 20, coin = 500, xp = 210, ko = "20판 완료", en = "Finish 20 matches" },
}

Missions.BY_ID = {}
Missions.POOL = { d = {}, w = {} }
for _, qd in ipairs(Missions.QUESTS) do
    Missions.BY_ID[qd.id] = qd
    table.insert(Missions.POOL[qd.pool], qd)
end
Missions.COUNT = #Missions.QUESTS
Missions.DAILY_COUNT = 3
Missions.WEEKLY_COUNT = 2

function Missions.get(id)
    return id and Missions.BY_ID[id] or nil
end

local KST = 9 * 3600

-- KST 기준 날짜 키 "YYYY-MM-DD" — 원본 questDayKey (index.html:9088)
function Missions.dayKey(t)
    return os.date("!%Y-%m-%d", (t or os.time()) + KST)
end

-- KST 기준 주간 키 — 그 주 월요일 날짜. 원본 questWeekKey (월요일 00:00 리셋)
function Missions.weekKey(t)
    local now = (t or os.time()) + KST
    local wd = tonumber(os.date("!%w", now)) -- 0=일요일, 1=월요일 …
    local back = (wd == 0) and 6 or (wd - 1)
    return os.date("!%Y-%m-%d", now - back * 86400)
end

-- 출석 타임스탬프(ms) → 지금 수령 가능한 Day (1..7) 인지 판정용
--   마지막 수령 from now 가 24시간 이상이고 48시간 미만이면 다음 Day, 48시간 이상(또는 첫 수령)이면 Day 1
function Missions.nextAttendanceDay(att, nowMs)
    nowMs = nowMs or (os.time() * 1000)
    att = att or {}
    local streak = att.streak or 0
    local last = att.last or 0
    if last <= 0 then
        return 1, 0
    end
    local elapsed = nowMs - last
    if elapsed >= Missions.ATT_BREAK_MS then
        return 1, 0 -- 48시간 넘기면 Day 1 로 초기화
    end
    if elapsed < Missions.ATT_MS then
        return nil, math.ceil((Missions.ATT_MS - elapsed) / 1000) -- 아직 아님 — 남은 초
    end
    if streak <= 0 or streak >= 7 then
        -- 7일차를 받았거나 초기화된 상태에서 24시간이 지나면 다시 Day 1
        return 1, 0
    end
    return math.min(7, streak + 1), 0
end

return Missions
