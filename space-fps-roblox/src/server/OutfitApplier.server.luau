--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — OutfitApplier (Script, ServerScriptService.Server)
--
--  프로필에 장착한 의상(hat · top · bottom — 총 73벌)의 색상/파츠를 실제 Roblox 캐릭터
--  (R15 · R6 모두) 외형에 적용한다.
--    · 모자(hat)  : 머리 위 부품(덮는 투구면 cover 크게) + 네온 포인트 — Head 에 용접
--    · 상의(top)  : 몸통·팔을 주 색(a)으로 칠하고 가슴 발광 포인트(c) 부품 — 어드민 흉갑은 코어 크게
--    · 바지(bottom): 다리를 주 색(a)으로 칠하고 무릎 포인트
--    · 어드민 갑옷(adm_helm · adm_chest · adm_greaves)을 입은 어드민(UserId)은
--      adm_chest 를 입으면 최대 HP +120 (Outfits.hpBonus ↔ Combat.setArmorBonus)
--  원본의 3D 파츠 좌표(geo)는 그대로 옮기지 않고, 의상 색상(c)·부위·cover·adminOnly 만으로
--  Roblox 캐릭터 부품을 만든다 (README '의도한 근사치' 참고).
--
--  다른 스크립트와의 연결 (Kernel)
--    Kernel.on("profileChanged", player) → 다시 적용
--    Kernel.on("profileReady", player)   → 처음 적용
--    Combat.setArmorBonus(player, bonus) → 최대 HP 반영
-- ============================================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local GameConfig = require(Shared:WaitForChild("GameConfig"))
local Outfits = require(Shared:WaitForChild("Outfits"))
local Kernel = require(script.Parent:WaitForChild("ServerKernel"))
local OutfitBuilder = require(script.Parent:WaitForChild("OutfitBuilder"))

local Data = Kernel.waitFor("Data")
local Combat = Kernel.waitFor("Combat")

local OutfitApplier = {}

-- 캐릭터별 원래 색(되돌리기용) — [character] = { [partName] = Color3 }
local originalColors = setmetatable({}, { __mode = "k" })

local function rememberOriginals(character)
    if originalColors[character] then return end
    local map = {}
    for _, d in ipairs(character:GetDescendants()) do
        if d:IsA("BasePart") then
            map[d] = d.Color
        end
    end
    originalColors[character] = map
end

local function restoreOriginals(character)
    local map = originalColors[character]
    if not map then return end
    for part, color in pairs(map) do
        if part.Parent then
            part.Color = color
        end
    end
end

local function collectBody(character)
    local body = { head = character:FindFirstChild("Head"), torsos = {}, limbs = {}, arms = {}, legs = {} }
    for _, d in ipairs(character:GetDescendants()) do
        if d:IsA("BasePart") then
            local n = d.Name
            if n == "Head" then
                body.head = d
            elseif n == "Torso" or n == "UpperTorso" or n == "LowerTorso" then
                if n == "LowerTorso" then body.hip = d else table.insert(body.torsos, d) end
            elseif n == "Left Arm" or n == "Right Arm" or n == "LeftUpperArm" or n == "RightUpperArm" or n == "LeftLowerArm" or n == "RightLowerArm" then
                table.insert(body.arms, d)
            elseif n == "Left Leg" or n == "Right Leg" or n == "LeftUpperLeg" or n == "RightUpperLeg" or n == "LeftLowerLeg" or n == "RightLowerLeg" then
                table.insert(body.legs, d)
            end
        end
    end
    return body
end

-- 의상 아래로 가려지는 아바타 옷·액세서리를 숨긴다 (의상을 벗으면 그대로 돌아온다)
local hidden = setmetatable({}, { __mode = "k" }) -- [character] = { 되돌리는 함수 … }
local AT = Enum.AccessoryType
local COVERS = {
    [AT.Hat] = "hat", [AT.Hair] = "cover", [AT.Face] = "cover", [AT.Eyebrow] = "cover", [AT.Eyelash] = "cover",
    [AT.Neck] = "top", [AT.Shoulder] = "top", [AT.Front] = "top", [AT.Back] = "top", [AT.Jacket] = "top", [AT.Sweater] = "top",
    [AT.Shirt] = "top", [AT.TShirt] = "top", [AT.Waist] = "bottom", [AT.Pants] = "bottom", [AT.Shorts] = "bottom", [AT.DressSkirt] = "bottom",
}
-- 종류가 비어 있는 옛 액세서리는 붙는 자리 이름으로 판단한다
local BY_ATTACHMENT = {
    { "Hair", "cover" }, { "Hat", "hat" }, { "Face", "cover" }, { "Neck", "top" }, { "Collar", "top" }, { "Shoulder", "top" }, { "Body", "top" }, { "Waist", "bottom" },
}

local function showAll(character)
    for _, undo in ipairs(hidden[character] or {}) do undo() end
    hidden[character] = {}
end

local function set(character, inst, prop, value)
    local before = inst[prop]
    if before == value then return end
    inst[prop] = value
    table.insert(hidden[character], function() if inst.Parent then inst[prop] = before end end)
end

local function hideUnder(character, worn)
    for _, d in ipairs(character:GetChildren()) do
        if d:IsA("Accessory") then
            local slot = COVERS[d.AccessoryType]
            local handle = d:FindFirstChild("Handle")
            local at = handle and handle:FindFirstChildOfClass("Attachment")
            if not slot and at then
                for _, rule in ipairs(BY_ATTACHMENT) do
                    if at.Name:find(rule[1]) then slot = rule[2] break end
                end
            end
            if slot and worn[slot] then
                for _, p in ipairs(d:GetDescendants()) do
                    if p:IsA("BasePart") or p:IsA("Decal") then set(character, p, "Transparency", 1)
                    elseif p:IsA("ParticleEmitter") or p:IsA("Beam") or p:IsA("Trail") or p:IsA("Fire") or p:IsA("Smoke") or p:IsA("Sparkles") or p:IsA("Light") then
                        set(character, p, "Enabled", false)
                    end
                end
            end
        elseif d:IsA("Shirt") and worn.top then set(character, d, "ShirtTemplate", "")
        elseif d:IsA("ShirtGraphic") and worn.top then set(character, d, "Graphic", "")
        elseif d:IsA("Pants") and worn.bottom then set(character, d, "PantsTemplate", "")
        end
    end
end
-- 메인 적용 함수
function OutfitApplier.apply(player)
    local character = player.Character
    if not character then return end
    local profile = Data.get(player)
    if not profile then return end
    local humanoid = character:FindFirstChildOfClass("Humanoid")
    if not humanoid then return end

    rememberOriginals(character)
    restoreOriginals(character)

    local old = character:FindFirstChild("SFOutfit")
    if old then old:Destroy() end

    local body = collectBody(character)
    if not body.head then return end

    local isAdmin = GameConfig.isAdmin(player)
    local equipped = profile.equipped or {}
    local folder = Instance.new("Model")
    folder.Name = "SFOutfit"
    folder.Parent = character

    local function wearing(id)
        local def = Outfits.get(id)
        return def and (not def.adminOnly or isAdmin) and def or nil
    end
    local hatDef, topDef, bottomDef = wearing(equipped.hat), wearing(equipped.top), wearing(equipped.bottom)
    showAll(character)
    hideUnder(character, { hat = hatDef ~= nil, cover = hatDef ~= nil and hatDef.cover, top = topDef ~= nil, bottom = bottomDef ~= nil })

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
    -- ── 어드민 갑옷 최대 HP +120 ─────────────────────────────────────────────
    local bonus = Outfits.hpBonus(isAdmin, equipped)
    if Combat and Combat.setArmorBonus then
        Combat.setArmorBonus(player, bonus)
    end
end

-- ── 체형 통일: 모든 플레이어를 네모난 기본 블록 몸으로 (얼굴·피부색·액세서리·옷은 그대로) ──
local BLOCK_PARTS = { "Torso", "LeftArm", "RightArm", "LeftLeg", "RightLeg" }
local BLOCK_SCALES = { BodyTypeScale = 0, ProportionScale = 0, HeightScale = 1, WidthScale = 1, DepthScale = 1, HeadScale = 1 }
local function makeBlocky(character)
    local humanoid = character:FindFirstChildOfClass("Humanoid")
    if not humanoid or not character:IsDescendantOf(workspace) then return end
    local ok, err = pcall(function()
        local desc = humanoid:GetAppliedDescription()
        local changed = false
        for _, name in ipairs(BLOCK_PARTS) do
            if desc[name] ~= 0 then desc[name] = 0 changed = true end
        end
        for name, value in pairs(BLOCK_SCALES) do
            if math.abs(desc[name] - value) > 0.001 then desc[name] = value changed = true end
        end
        if not changed then return end
        showAll(character) -- 숨겨 둔 옷이 숨겨진 채로 저장되지 않게
        humanoid:ApplyDescription(desc)
        originalColors[character] = nil -- 몸 부품이 새로 생겼으므로 원래 색도 다시 기억한다
    end)
    if not ok then warn("[OutfitApplier] 체형 통일 실패: " .. tostring(err)) end
end

-- ── 연결 ──────────────────────────────────────────────────────────────────────
Kernel.on("profileChanged", function(player)
    task.defer(function() OutfitApplier.apply(player) end)
end)
Kernel.on("profileReady", function(player)
    task.defer(function() OutfitApplier.apply(player) end)
end)

local function hookCharacter(player, character)
    task.defer(function()
        local humanoid = character:WaitForChild("Humanoid", 10)
        if humanoid then
            task.wait(0.05)
            OutfitApplier.apply(player)
        end
    end)
end

local function hookPlayer(player)
    player.CharacterAdded:Connect(function(character)
        hookCharacter(player, character)
    end)
    player.CharacterAppearanceLoaded:Connect(function(character)
        makeBlocky(character)
        if player.Character == character then OutfitApplier.apply(player) end -- 늦게 도착한 액세서리도 정리
    end)
    if player.Character then
        hookCharacter(player, player.Character)
        if player:HasAppearanceLoaded() then
            local character = player.Character
            task.spawn(function()
                makeBlocky(character)
                OutfitApplier.apply(player)
            end)
        end
    end
end

Players.PlayerAdded:Connect(hookPlayer)
for _, p in ipairs(Players:GetPlayers()) do hookPlayer(p) end

Kernel.provide("Outfits", OutfitApplier)
print("[OutfitApplier] 준비 완료 — 의상 " .. tostring(Outfits.COUNT) .. "벌 · 어드민 갑옷 HP +" .. tostring(Outfits.ADMIN_ARMOR_HP_BONUS))
