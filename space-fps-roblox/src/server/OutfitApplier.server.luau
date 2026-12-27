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

-- 부품 하나를 만든다 (충돌·충돌감지 끔, 질량 없음)
local function makeWornPart(parentModel, name, size, cframe, color, material)
    local part = Instance.new("Part")
    part.Name = name
    part.Anchored = false
    part.CanCollide = false
    part.CanQuery = false
    part.CanTouch = false
    part.Massless = true
    part.CastShadow = false
    part.Size = size
    part.CFrame = cframe
    part.Color = color
    part.Material = material or Enum.Material.SmoothPlastic
    part.Parent = parentModel
    return part
end

local function weldTo(part, target)
    if not target then return end
    local weld = Instance.new("WeldConstraint")
    weld.Part0 = target
    weld.Part1 = part
    weld.Parent = part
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

    -- ── 모자 ────────────────────────────────────────────────────────────────
    local hatDef = Outfits.get(equipped.hat)
    if hatDef and (not hatDef.adminOnly or isAdmin) then
        local head = body.head
        local main = Outfits.mainColor(hatDef)
        local accent = Outfits.accentColor(hatDef)
        local headSize = head.Size
        local w = hatDef.cover and (headSize.X * 1.16) or (headSize.X * 0.95)
        local h = hatDef.cover and (headSize.Y * 1.25) or math.max(0.7, headSize.Y * 0.85)
        local dp = hatDef.cover and (headSize.Z * 1.16) or (headSize.Z * 0.95)
        local base = makeWornPart(folder, "HatMain", Vector3.new(w, h, dp),
            head.CFrame * CFrame.new(0, headSize.Y * 0.5 + h * 0.42, 0), main)
        weldTo(base, head)
        local strip = makeWornPart(folder, "HatAccent", Vector3.new(w * 0.72, h * 0.16, 0.12),
            head.CFrame * CFrame.new(0, headSize.Y * 0.5 + h * 0.45, -dp * 0.5 - 0.06), accent, Enum.Material.Neon)
        strip.Massless = true
        weldTo(strip, base)
        if hatDef.adminOnly then
            -- 어드민 투구: 마젠타 바이저 + 뒤쪽 크레스트
            local visor = makeWornPart(folder, "HatVisor", Vector3.new(w * 0.8, h * 0.22, 0.1),
                head.CFrame * CFrame.new(0, headSize.Y * 0.5 + h * 0.55, -dp * 0.5 - 0.1), accent, Enum.Material.Neon)
            weldTo(visor, base)
            local crest = makeWornPart(folder, "HatCrest", Vector3.new(0.16, h * 0.9, dp * 0.9),
                head.CFrame * CFrame.new(0, headSize.Y * 0.5 + h * 0.85, 0.05), Outfits.partColor(hatDef, "c", accent), Enum.Material.Neon)
            weldTo(crest, base)
        end
    end

    -- ── 상의 ────────────────────────────────────────────────────────────────
    local topDef = Outfits.get(equipped.top)
    if topDef and (not topDef.adminOnly or isAdmin) then
        local main = Outfits.mainColor(topDef)
        local accent = Outfits.accentColor(topDef)
        for _, p in ipairs(body.torsos) do p.Color = main end
        if body.hip then body.hip.Color = main end -- R15 허리: 바지를 입으면 아래에서 바지 색으로 덮는다
        for _, p in ipairs(body.arms) do p.Color = main end
        local torso = body.torsos[1]
        if torso then
            local ts = torso.Size
            local plate = makeWornPart(folder, "TopPlate", Vector3.new(ts.X * (topDef.adminOnly and 0.86 or 0.7), ts.Y * 0.42, 0.16),
                torso.CFrame * CFrame.new(0, ts.Y * 0.16, -ts.Z * 0.5 - 0.08), accent,
                topDef.adminOnly and Enum.Material.Neon or Enum.Material.SmoothPlastic)
            weldTo(plate, torso)
            if topDef.adminOnly then
                local core = makeWornPart(folder, "TopCore", Vector3.new(0.5, 0.5, 0.5),
                    torso.CFrame * CFrame.new(0, ts.Y * 0.22, -ts.Z * 0.5 - 0.22), Outfits.partColor(topDef, "c", accent), Enum.Material.Neon)
                core.Shape = Enum.PartType.Ball
                weldTo(core, torso)
                local spine = makeWornPart(folder, "TopSpine", Vector3.new(0.12, ts.Y * 0.85, 0.12),
                    torso.CFrame * CFrame.new(0, 0, ts.Z * 0.5 + 0.1), Outfits.partColor(topDef, "d", main), Enum.Material.Neon)
                weldTo(spine, torso)
            end
        end
    end

    -- ── 바지 ────────────────────────────────────────────────────────────────
    local bottomDef = Outfits.get(equipped.bottom)
    if bottomDef and (not bottomDef.adminOnly or isAdmin) then
        local main = Outfits.mainColor(bottomDef)
        local accent = Outfits.accentColor(bottomDef)
        for _, p in ipairs(body.legs) do p.Color = main end
        if body.hip then body.hip.Color = main end
        local leg = body.legs[1]
        if leg then
            local ls = leg.Size
            for i, p in ipairs(body.legs) do
                if p.Name:find("Upper") or p.Name:find("Left Leg") or p.Name:find("Right Leg") then
                    local stripe = makeWornPart(folder, "LegStripe" .. i, Vector3.new(ls.X * 0.5, 0.14, 0.1),
                        p.CFrame * CFrame.new(0, ls.Y * 0.18, -ls.Z * 0.5 - 0.05), accent, Enum.Material.Neon)
                    weldTo(stripe, p)
                end
            end
        end
    end

    -- ── 어드민 갑옷 최대 HP +120 ─────────────────────────────────────────────
    local bonus = Outfits.hpBonus(isAdmin, equipped)
    if Combat and Combat.setArmorBonus then
        Combat.setArmorBonus(player, bonus)
    end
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
    if player.Character then
        hookCharacter(player, player.Character)
    end
end

Players.PlayerAdded:Connect(hookPlayer)
for _, p in ipairs(Players:GetPlayers()) do hookPlayer(p) end

Kernel.provide("Outfits", OutfitApplier)
print("[OutfitApplier] 준비 완료 — 의상 " .. tostring(Outfits.COUNT) .. "벌 · 어드민 갑옷 HP +" .. tostring(Outfits.ADMIN_ARMOR_HP_BONUS))
