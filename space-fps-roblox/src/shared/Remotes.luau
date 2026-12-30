--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Remotes (ModuleScript, ReplicatedStorage.Shared)
--  서버(CombatService · DataService · EconomyService · ModeService · MapBuilder)와
--  클라이언트(FPSController · UIController)가 쓰는 RemoteEvent 이름을 한 곳에 모은다.
--  DataService 가 ReplicatedStorage.Remotes 폴더와 RemoteEvent 들을 만들고(Remotes.serverFolder),
--  나머지 스크립트는 같은 이름으로 기다린다. (검증 스크립트가 서버·클라이언트의 이름이 같은지 확인한다)
-- ============================================================================

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = {}

Remotes.FOLDER = "Remotes"

-- ── 클라이언트 → 서버 ─────────────────────────────────────────────────────────
--   Fire            { dx, dy, dz }                 사격 (조준 방향 월드 단위벡터)
--   Reload          (없음)                          재장전
--   Equip           weaponId: string                보유 무기 장착(교체) — 프로필 equipped 갱신
--   BuyWeapon       weaponId: string                무기 구매 (서버가 코인 검증·차감)
--   BuyOutfit       outfitId: string                의상 구매 (서버가 코인 검증·차감)
--   EquipOutfit     { slot = "hat"|"top"|"bottom", id = string }   의상 장착 (id="" 면 벗기)
--   TrainWeapon     weaponId: string                총 훈련/강화/한계돌파 (코인 + 파편)
--   BuyUpgrade      "gun" | "hp"                    인게임 에너지 업그레이드 (50 + ⌊레벨/25⌋×25)
--   ClaimAttendance (없음)                          7일 출석 수령
--   ClaimQuest      questId: string                 완료된 일일/주간 미션 보상 수령
--   EnterMode       { mode, mapId?, diff?, duelOpt?, pIdx?, stage? }  모드 입장 (발판 또는 빠른 버튼)
--   LeaveMode       (없음)                          모드에서 대기실로
--   SetSettings     { sens, bgm, sfx, shake, quality, shopSortWeapon, shopSortOutfit }  설정 저장
--   Slide           (없음)                          슬라이드/대시 요청 (서버가 쿨다운·가속·미션 카운트 담당)
--   Sprint          boolean                         달리기 키를 누르고 있는지 (고정은 SetSettings.sprintLock)
--   RefreshPasses   (없음)                          게임패스 구매 창이 끝난 뒤 보유 패스 다시 확인
--   Loadout         { action = "save"|"load", slot = 1..4 }  장비 프리셋 저장/불러오기 (FAST_LOADOUT 패스로 4칸)
--   Matchmake       { action = "join"|"cancel"|"start", mode, mapId?, diff? }  PLAY 버튼 매칭 큐 (배틀·다인 서바이벌 · start = [봇이랑 하기], 2분 기다린 뒤에만)
--   Community        { action = "post"|"announce"|"delete_post"|"delete_announce"|"refresh", text?, id? }  커뮤니티 게시판·공지(어드민)·리더보드 새로고침
--   CompleteTutorial { skipped?: boolean }          첫 접속 튜토리얼 전체 건너뛰기 (서버: 1회 한정 tutorialDone=true · +150₵)
--   CommunityData    { announcements = {{id, by, text, time, admin}}, posts = {{id, by, text, time}}, leaderboards = {{key, title, unit, entries = {{rank, name, value}}}} }  커뮤니티 & 명예의 전당 스냅샷
--
-- ── 서버 → 클라이언트 ──────────────────────────────────────────────────────────
--   FireResult      { ok, action = "fire"|"reload"|"equip", reason?, weaponId?, ammo?, reloaded? }
--   HitConfirm      { kind = "dummy"|"target"|"player"|"monster"|"boss"|"bot", head, amount, killed, ... }
--   KillFeed        { killer?, victim, weaponId?, head, kind }
--   DamageTaken     { amount, fromName?, hp }
--   Toast           { text, kind = "good"|"bad"|"info" }
--   ProfileSync     { coins, xp, level, xpNeed, frags, ownedWeapons, ownedOutfits, equipped:{hat,top,bottom},
--                     weaponId, gunLv, hpLv, wlv, attendance:{streak,last,day}, quests:{daily:{...},weekly:{...}, progress}, story:{cleared,secretWeapon},
--                     trophies, settings:{...}, isAdmin, armorHpBonus, maxHp, stats:{kills,plays,bestWave,...} }
--   ActionResult    { ok, action, reason?, ... }    구매·장착·수령 결과 (UI 가 토스트/갱신)
--   ModeState       { active, mode, mapId, diff, state, wave, waves, timeLeft, kills, target, lives, phase, boss:{name,hp,maxHp,phase}, score, gold, duelOpt, pIdx, stage, ... }
--   ModeEvent       { kind = "banner"|"big"|"result"|"story"|"info", text?, ... }  일회성 연출 (배너·결과창)
--   UiEvent         { panel = "shop"|"wardrobe"|"missions"|"story" }  대기실 부스 발판을 밟았을 때 UI 열기
--   VFX             { kind = "tracer"|"ricochet"|"impact"|"explosion"|"revive"|..., ... }  서버가 지시하는 타격·폭발·부활 연출
--   PassSync        { passes:{VIP,COIN_2X,XP_2X,FAST_LOADOUT,STARTER_PACK}, coinMult, xpMult, loadoutSlots, starterClaimed, reviveCredits }  보유 게임패스·배수
--   ModeCounts      { counts:{[modeId]=n}, queue:{[modeId]=n} }  1초마다 전체 브로드캐스트 — 게임 선택 카드의 '플레이 중 N명 · 대기열 N명'
Remotes.Fire = "Fire"
Remotes.Reload = "Reload"
Remotes.Equip = "EquipWeapon"
Remotes.BuyWeapon = "BuyWeapon"
Remotes.BuyOutfit = "BuyOutfit"
Remotes.EquipOutfit = "EquipOutfit"
Remotes.TrainWeapon = "TrainWeapon"
Remotes.BuyUpgrade = "BuyUpgrade"
Remotes.ClaimAttendance = "ClaimAttendance"
Remotes.ClaimQuest = "ClaimQuest"
Remotes.EnterMode = "EnterMode"
Remotes.LeaveMode = "LeaveMode"
Remotes.SetSettings = "SetSettings"
Remotes.Slide = "Slide"
Remotes.Sprint = "Sprint"
Remotes.RefreshPasses = "RefreshPasses"
Remotes.Loadout = "Loadout"
Remotes.Matchmake = "Matchmake"
Remotes.FireResult = "FireResult"
Remotes.HitConfirm = "HitConfirm"
Remotes.KillFeed = "KillFeed"
Remotes.DamageTaken = "DamageTaken"
Remotes.Toast = "Toast"
Remotes.ProfileSync = "ProfileSync"
Remotes.ActionResult = "ActionResult"
Remotes.ModeState = "ModeState"
Remotes.ModeEvent = "ModeEvent"
Remotes.UiEvent = "UiEvent"
Remotes.VFX = "VFX"
Remotes.PassSync = "PassSync"
Remotes.ModeCounts = "ModeCounts"
Remotes.Community = "Community"
Remotes.CommunityData = "CommunityData"
Remotes.CompleteTutorial = "CompleteTutorial"
Remotes.Ending = "Ending" -- 엔딩 장면: 서버 → { kind = begin | messages | result } · 클라 → { action = "cheer", text }
Remotes.Afk = "Afk" -- { on = boolean } 가만히 있음/다시 움직임 (시간 계산·보상은 서버)

Remotes.List = {
    Remotes.Fire,
    Remotes.Reload,
    Remotes.Equip,
    Remotes.BuyWeapon,
    Remotes.BuyOutfit,
    Remotes.EquipOutfit,
    Remotes.TrainWeapon,
    Remotes.BuyUpgrade,
    Remotes.ClaimAttendance,
    Remotes.ClaimQuest,
    Remotes.EnterMode,
    Remotes.LeaveMode,
    Remotes.SetSettings,
    Remotes.Slide,
    Remotes.Sprint,
    Remotes.RefreshPasses,
    Remotes.Loadout,
    Remotes.Matchmake,
    Remotes.FireResult,
    Remotes.HitConfirm,
    Remotes.KillFeed,
    Remotes.DamageTaken,
    Remotes.Toast,
    Remotes.ProfileSync,
    Remotes.ActionResult,
    Remotes.ModeState,
    Remotes.ModeEvent,
    Remotes.UiEvent,
    Remotes.VFX,
    Remotes.PassSync,
    Remotes.ModeCounts,
    Remotes.Community,
    Remotes.CommunityData,
    Remotes.CompleteTutorial,
    Remotes.Afk,
    Remotes.Ending,
}

-- 서버: ReplicatedStorage.Remotes 폴더와 RemoteEvent 를 만든다 (이미 있으면 그대로 반환)
function Remotes.serverFolder()
    local folder = ReplicatedStorage:FindFirstChild(Remotes.FOLDER)
    if folder then
        return folder
    end
    folder = Instance.new("Folder")
    folder.Name = Remotes.FOLDER
    for _, name in ipairs(Remotes.List) do
        local event = Instance.new("RemoteEvent")
        event.Name = name
        event.Parent = folder
    end
    folder.Parent = ReplicatedStorage
    return folder
end

-- 클라이언트: 이름 → RemoteEvent 표를 기다려 돌려준다
function Remotes.client()
    local folder = ReplicatedStorage:WaitForChild(Remotes.FOLDER)
    local events = {}
    for _, name in ipairs(Remotes.List) do
        events[name] = folder:WaitForChild(name)
    end
    return events
end

return Remotes
