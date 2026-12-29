--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ItemPreview (ModuleScript, StarterPlayerScripts.Client)
--
--  상점 · 옷장 · 총 훈련의 3D 그림 (원본 buildWeaponThumbs · ensureOutfitThumbs · closetInit3D).
--    · thumb  : 카드에 붙는 작은 그림. 화면에 보이는 카드만 한 프레임에 2개씩 만들고 다시 쓴다.
--    · stage  : 왼쪽의 큰 그림. 총은 한 바퀴 돌고, 옷은 마네킹이 입고 좌우로 천천히 돈다.
--    · 모델이 아니라 카메라를 돌린다 (파츠를 매 프레임 옮기지 않아 가볍다).
-- ============================================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Outfits = require(Shared:WaitForChild("Outfits"))
local OutfitBuilder = require(Shared:WaitForChild("OutfitBuilder"))
local WeaponModels = require(Shared:WaitForChild("WeaponModels"))

local ItemPreview = {}

local V, rad = Vector3.new, math.rad
local FOV = 30
-- 원본 썸네일: 카메라 (3.0, 2.05, 3.9), 총 회전 (0.3, -0.66, 0.03) → 총 기준 카메라 방향으로 바꾼 값
local TILT = CFrame.Angles(0.3, -0.66, 0.03):Inverse()
local THUMB_DIR, THUMB_UP = (TILT * V(3.0, 2.05, 3.9)).Unit, TILT * V(0, 1, 0)
local FIT = 5.33 / 2.75 -- 물체 길이 1 당 카메라 거리

local function isOutfit(def) return Outfits.ById[def.id] ~= nil end -- 무기에도 slot(번호)이 있어서 slot 으로는 구분할 수 없다

local function newViewport(parent, props)
    local vp = Instance.new("ViewportFrame")
    vp.Name = "Preview3D"
    vp.BackgroundTransparency = 1
    vp.BorderSizePixel = 0
    vp.Ambient = Color3.fromRGB(150, 164, 188)
    vp.LightColor = Color3.fromRGB(255, 250, 240)
    vp.Size, vp.Position, vp.ZIndex = props.size, props.pos, props.z
    vp.Parent = parent
    local cam = Instance.new("Camera")
    cam.FieldOfView = FOV
    cam.Parent = vp
    vp.CurrentCamera = cam
    return vp, cam
end

local function aim(vp, cam, center, dir, dist, up)
    local cf = CFrame.lookAt(center + dir * dist, center, up or V(0, 1, 0))
    cam.CFrame = cf
    vp.LightDirection = cf.LookVector * 0.8 - cf.UpVector * 0.7 - cf.RightVector * 0.5 -- 늘 오른쪽 위에서 비춘다
end

local function weaponModel(vp, def)
    vp.Ambient = Color3.fromRGB(196, 206, 224) -- 총은 어두운 금속이라 더 밝게
    local model = Instance.new("Model")
    WeaponModels.build(def, model, { preview = true })
    for _, p in ipairs(model:GetChildren()) do
        if p.Name:match("Fx$") then p:Destroy() end -- 총구 화염 자리 표시는 그림에서 뺀다
    end
    model.Parent = vp
    local cf, size = model:GetBoundingBox()
    return cf.Position, math.max(size.X, size.Y, size.Z)
end

-- 블록 마네킹 (R15 와 같은 부위 이름) — 발바닥 y = 0, 앞은 -Z
local BODY = {
    { "LowerTorso", V(2, 0.4, 1), V(0, 2.55, 0) }, { "UpperTorso", V(2, 1.6, 1), V(0, 3.5, 0) },
    { "UpperArm", V(0.98, 1.15, 0.98), V(1.5, 3.72, 0) }, { "LowerArm", V(0.96, 1.1, 0.96), V(1.5, 2.68, 0) }, { "Hand", V(0.94, 0.32, 0.94), V(1.5, 2.0, 0) },
    { "UpperLeg", V(0.98, 1.15, 0.98), V(0.5, 1.86, 0) }, { "LowerLeg", V(0.96, 1.1, 0.96), V(0.5, 0.82, 0) }, { "Foot", V(0.98, 0.3, 1.04), V(0.5, 0.15, -0.02) },
}
local function mannequin(vp, look, worn)
    local model = Instance.new("Model")
    local function part(name, size, pos, color)
        local p = Instance.new("Part")
        p.Name, p.Size, p.CFrame, p.Color = name, size, CFrame.new(pos), color
        p.Anchored, p.CastShadow, p.Material = true, false, Enum.Material.SmoothPlastic
        p.Parent = model
        return p
    end
    local body = { torsos = {}, arms = {}, legs = {} }
    for _, b in ipairs(BODY) do
        local name, size, pos = b[1], b[2], b[3]
        if pos.X == 0 then
            local p = part(name, size, pos, look.suit)
            if name == "LowerTorso" then
                p.Color = look.pants
                body.hip = p
            else
                table.insert(body.torsos, p)
            end
        else
            for side, sx in pairs({ Left = -1, Right = 1 }) do
                local arm = name:find("Arm") ~= nil
                local p = part(side .. name, size, V(pos.X * sx, pos.Y, pos.Z), name == "Hand" and look.skin or (name == "Foot" and look.boot or (arm and look.suit or look.pants)))
                if arm then table.insert(body.arms, p) elseif name:find("Leg") then table.insert(body.legs, p) end
            end
        end
    end
    body.head = part("Head", V(1.2, 1.2, 1.2), V(0, 4.92, 0), look.skin)
    Instance.new("CylinderMesh").Parent = body.head
    for _, sx in ipairs({ -1, 1 }) do part("Eye", V(0.12, 0.26, 0.06), V(0.2 * sx, 5.0, -0.56), Color3.fromRGB(22, 26, 34)) end
    part("Mouth", V(0.34, 0.06, 0.06), V(0, 4.68, -0.57), Color3.fromRGB(22, 26, 34))
    local clothes = Instance.new("Model")
    clothes.Name = "SFOutfit"
    clothes.Parent = model
    OutfitBuilder.dress(clothes, body, worn.hat, worn.top, worn.bottom)
    model.Parent = vp
    return model
end

local GREY = { skin = Color3.fromRGB(206, 216, 226), suit = Color3.fromRGB(74, 88, 106), pants = Color3.fromRGB(58, 70, 86), boot = Color3.fromRGB(40, 48, 60) }
-- 부위별로 가까이 보는 자리: 중심 높이 · 보이는 높이
local FOCUS = { hat = { 5.0, 2.7 }, top = { 3.4, 4.0 }, bottom = { 1.45, 3.6 } }

-- ── 카드용 작은 그림 ───────────────────────────────────────────────────────────
local cache = {} -- [id] = { vp, cam, def, built }

function ItemPreview.thumb(def, parent, size, pos, z)
    local e = cache[def.id]
    if not e then
        local vp, cam = newViewport(parent, { size = size, pos = pos, z = z })
        e = { vp = vp, cam = cam, def = def }
        cache[def.id] = e
    end
    e.vp.Size, e.vp.Position, e.vp.ZIndex, e.vp.Parent = size, pos, z, parent
    return e.vp
end

-- 목록을 다시 그리기 직전: 만든 그림을 떼어 내 지워지지 않게 한다
function ItemPreview.release()
    for _, e in pairs(cache) do e.vp.Parent = nil end
end
-- 창을 닫을 때: 전부 지운다
function ItemPreview.clear()
    for _, e in pairs(cache) do e.vp:Destroy() end
    cache = {}
end

local function buildThumb(e)
    e.built = true
    if isOutfit(e.def) then
        mannequin(e.vp, GREY, { [e.def.slot] = e.def })
        local f = FOCUS[e.def.slot]
        aim(e.vp, e.cam, V(0, f[1], 0), V(-0.42, 0.16, -1).Unit, f[2] / 2 / math.tan(rad(FOV / 2)) + 0.6)
    else
        local center, len = weaponModel(e.vp, e.def)
        aim(e.vp, e.cam, center, THUMB_DIR, len * FIT * 0.8, THUMB_UP)
    end
end

-- ── 무기 목록 서랍의 그림 (전투 화면) — 서랍을 처음 열 때 한 프레임에 2개씩 만들고 계속 다시 쓴다 ──
local icons = {}
function ItemPreview.icon(def, parent, size, pos, z)
    local e = icons[def.id]
    if not e then
        local vp, cam = newViewport(parent, { size = size, pos = pos, z = z })
        e = { vp = vp, cam = cam, def = def }
        icons[def.id] = e
    end
    e.vp.Parent = parent
end
function ItemPreview.releaseIcons()
    for _, e in pairs(icons) do e.vp.Parent = nil end
end
function ItemPreview.buildIcons()
    task.spawn(function()
        local n = 0
        for _, e in pairs(icons) do
            if not e.built then
                buildThumb(e)
                n += 1
                if n % 2 == 0 then task.wait() end
            end
        end
    end)
end

-- ── 큰 그림 ────────────────────────────────────────────────────────────────────
local stages = {}
function ItemPreview.newStage(parent, size, pos, z)
    local vp, cam = newViewport(parent, { size = size, pos = pos, z = z })
    local st = { vp = vp, cam = cam, t = 0 }
    stages[#stages + 1] = st
    -- equipped: 지금 입은 옷 { hat, top, bottom } — 고른 옷을 그 위에 갈아입혀 보여 준다
    function st.show(def, equipped)
        local key = def.id .. (isOutfit(def) and table.concat({ equipped.hat or "", equipped.top or "", equipped.bottom or "" }, "/") or "")
        if st.key == key then return end
        if st.key == nil or st.id ~= def.id then st.t = 0 end
        st.key, st.id = key, def.id
        for _, m in ipairs(vp:GetChildren()) do
            if m:IsA("Model") then m:Destroy() end
        end
        st.outfit = isOutfit(def)
        vp.Ambient = Color3.fromRGB(150, 164, 188)
        if st.outfit then
            local worn = {}
            for _, slot in ipairs({ "hat", "top", "bottom" }) do worn[slot] = slot == def.slot and def or Outfits.get(equipped[slot]) end
            local character = Players.LocalPlayer.Character
            local head = character and character:FindFirstChild("Head")
            local model = mannequin(vp, { skin = head and head.Color or GREY.skin, suit = Color3.fromRGB(54, 99, 142), pants = Color3.fromRGB(46, 61, 77), boot = Color3.fromRGB(28, 41, 55) }, worn)
            -- 받침대 · 금빛 고리
            for _, d in ipairs({ { 3.9, 0.3, -0.16, Color3.fromRGB(24, 36, 52) }, { 4.1, 0.08, -0.06, Color3.fromRGB(255, 192, 77) }, { 3.7, 0.1, -0.03, Color3.fromRGB(30, 44, 62) } }) do
                local p = Instance.new("Part")
                p.Size, p.Color, p.Anchored = V(d[1], d[2], d[1]), d[4], true
                p.CFrame = CFrame.new(0, d[3], 0)
                p.Material = Enum.Material.SmoothPlastic
                Instance.new("CylinderMesh").Parent = p
                p.Parent = model
            end
            st.center, st.dist = V(0, 2.95, 0), 14.2
        else
            local center, len = weaponModel(vp, def)
            st.center, st.dist = center, len * FIT * 1.02
        end
    end
    return st
end

-- 매 프레임: 보이는 카드 그림 만들기 + 큰 그림 돌리기 (창이 열려 있을 때만 부른다)
function ItemPreview.step(dt, scroll)
    local top, bottom, left = scroll.AbsolutePosition.Y - 60, scroll.AbsolutePosition.Y + scroll.AbsoluteSize.Y + 60, 2
    for _, e in pairs(cache) do
        if not e.built and e.vp.Parent then
            local y = e.vp.AbsolutePosition.Y
            if y < bottom and y + e.vp.AbsoluteSize.Y > top then
                buildThumb(e)
                left -= 1
                if left == 0 then break end
            end
        end
    end
    for _, st in ipairs(stages) do
        if st.key and st.vp.Parent.Visible then
            st.t += dt
            if st.outfit then
                local a = math.sin(st.t * 0.8) * 0.6
                aim(st.vp, st.cam, st.center, V(math.sin(a), 0.1, -math.cos(a)).Unit, st.dist)
            else
                local a = st.t * 0.9 + 0.7
                aim(st.vp, st.cam, st.center, V(math.sin(a), 0.36, math.cos(a)).Unit, st.dist)
            end
        end
    end
end

return ItemPreview