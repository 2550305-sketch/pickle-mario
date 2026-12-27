--!strict
-- ============================================================================
--  Space FPS · Roblox 이식 — FinalCine (ModuleScript, Shared)
--  최종 보스(10-5) 연출 시간표. 서버(FinalBoss)와 화면(FinalCineFX)이 같은 값을 쓴다.
--    intro 변신 → (전투) → roar HP 1 포효·날려 보내기 → qte 연타 → finish 연쇄 폭발 → win
--  원본: startFinalPhase2 · startFinalRoar · startFinalQTE · finalQteComplete (발판 등반은 아직 없음)
-- ============================================================================
return {
    TAG = "SF_FinalBoss",   -- 서버가 직접 움직이는 보스 파츠 (화면에서 자세를 바꿀 것)
    BOSS_Z = -52,           -- 보스가 서는 곳 (아레나 가운데 기준 m)
    INTRO_GAP = 36,         -- 변신은 플레이어 앞 이만큼 떨어진 곳에서 (너무 멀면 싸움이 비어 버린다)
    LAND_Z = 70,            -- 포효에 날아가 떨어지는 곳
    INTRO = 3.4,
    ROAR = 1.55,            -- 포효가 플레이어를 날려 보내는 순간
    FLY = 1.8,
    LAND = 0.9,             -- 착지한 뒤 연타가 시작될 때까지
    NEED = 18,              -- 연타 횟수
    TAP_GAP = 0.055,        -- 연타 최소 간격 (초)
    QTE_MAX = 25,           -- 연타를 못 하는 상황이어도 여기서 끝난다
    FINISH = 2.0,
    WIN = 5.0,              -- 격퇴 뒤 결과 화면까지
}