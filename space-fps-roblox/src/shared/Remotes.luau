--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Remotes (ModuleScript, ReplicatedStorage.Shared)
--  서버(CombatService)와 클라이언트(FPSController)가 쓰는 RemoteEvent 이름을 한 곳에 모은다.
--  CombatService 가 ReplicatedStorage.Remotes 폴더와 RemoteEvent 들을 만들고,
--  FPSController 가 같은 이름으로 기다린다. (검증 스크립트가 세 파일의 이름이 같은지 확인한다)
-- ============================================================================

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = {}

Remotes.FOLDER = "Remotes"

-- 이름 · 방향 · payload
--   Fire        client→server  { dx = number, dy = number, dz = number }  조준 방향(월드, 단위벡터)
--   Reload      client→server  (없음)                                     재장전 요청
--   Equip       client→server  weaponId: string                           무기 장착/교체
--   FireResult  server→client  { ok, action = "fire"|"reload"|"equip", reason?, weaponId?, ammo?, reloaded? }
--   HitConfirm  server→client  { kind = "dummy"|"target"|"player", head, amount, killed, dummyId?, targetId?, victimName? }
--   KillFeed    server→client  { killer?, victim, weaponId?, head, kind = "player"|"dummy"|"target" }
--   DamageTaken server→client  { amount, fromName?, hp }
--   Toast       server→client  { text, kind = "good"|"bad"|"info" }
Remotes.Fire = "Fire"
Remotes.Reload = "Reload"
Remotes.Equip = "EquipWeapon"
Remotes.FireResult = "FireResult"
Remotes.HitConfirm = "HitConfirm"
Remotes.KillFeed = "KillFeed"
Remotes.DamageTaken = "DamageTaken"
Remotes.Toast = "Toast"

Remotes.List = {
    Remotes.Fire,
    Remotes.Reload,
    Remotes.Equip,
    Remotes.FireResult,
    Remotes.HitConfirm,
    Remotes.KillFeed,
    Remotes.DamageTaken,
    Remotes.Toast,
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

-- 이름 → RemoteEvent 표를 (클라이언트/동일 클라이언트) 만든다
function Remotes.clientIn(remoteName: string)
    local folder = ReplicatedStorage:WaitForChild(Remotes.FOLDER)
    return folder:WaitForChild(remoteName)
end

return Remotes
