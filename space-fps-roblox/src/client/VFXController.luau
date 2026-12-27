--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — VFXController (ModuleScript, StarterPlayerScripts.Client)
--  v7.52 로블록스 퀄리티 업그레이드 — 타격감 · VFX · 카메라/무빙 손맛 연출
--
--   · 총구 화염(PointLight + 버스트 ParticleEmitter, 최소 간격 0.09초 쿨다운 + 부드러운 감쇠 —
--     화염방사기·초고연사 무기도 깜빡임 없음) · 회전하며 튀는 탄피(Debris 정리) · 예광탄 Beam/Trail
--   · 피격 스파크 / 크리티컬 버스트 · 폭발 충격파 확장 링 + 연기 + 불꽃 + 섬광
--   · 떠오르는 데미지 숫자(BillboardGui — 크리티컬 색·크기 강조) · 부활 링 · 슬라이드 먼지 트레일 · 착지 먼지 퍼프
--   · 화염방사기 연속 화염 제트(발사 중 켜지고 멈추면 부드럽게 fade out · 화면 플래시 없음)
--   · 서버가 보내는 Remotes.VFX 이벤트({kind=...})를 handle(ev) 로 처리
-- ============================================================================

local Debris = game:GetService("Debris")
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local VFX = {}

local vfxFolder = nil
local function folder()
    if vfxFolder and vfxFolder.Parent then return vfxFolder end
    local f = Workspace:FindFirstChild("SF_ClientVFX")
    if not f then
        f = Instance.new("Folder")
        f.Name = "SF_ClientVFX"
        f.Parent = Workspace
    end
    vfxFolder = f
    return f
end

local function anchorPart(pos, size)
    local p = Instance.new("Part")
    p.Anchored = true
    p.CanCollide = false
    p.CanQuery = false
    p.CanTouch = false
    p.CastShadow = false
    p.Transparency = 1
    p.Size = size or Vector3.new(0.2, 0.2, 0.2)
    p.CFrame = CFrame.new(pos)
    p.Parent = folder()
    return p
end

local function newEmitter(parent, props)
    local em = Instance.new("ParticleEmitter")
    em.Rate = 0
    em.Lifetime = props.lifetime or NumberRange.new(0.25, 0.5)
    em.Speed = props.speed or NumberRange.new(4, 10)
    em.SpreadAngle = props.spread or Vector2.new(180, 180)
    em.Size = props.size or NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, 0) })
    em.Color = props.color or ColorSequence.new(Color3.fromRGB(255, 255, 255))
    em.Transparency = props.transparency or NumberSequence.new(0)
    em.LightEmission = props.lightEmission or 0.8
    em.LightInfluence = props.lightInfluence or 0
    em.Acceleration = props.acceleration or Vector3.new(0, -4, 0)
    em.Drag = props.drag or 2
    em.Rotation = props.rotation or NumberRange.new(0, 360)
    em.RotSpeed = props.rotSpeed or NumberRange.new(-180, 180)
    em.Enabled = props.enabled ~= false
    em.Parent = parent
    return em
end

local function oneShotEmitter(pos, props, count, life)
    local host = anchorPart(pos)
    local em = newEmitter(host, props)
    em:Emit(count or 12)
    Debris:AddItem(host, (life or 1.2))
    return host, em
end

-- ── 총구 화염 깜빡임 방지: 무기·용도별 최소 간격(기본 0.09초) 쿨다운 ──────────────────
local lastFlashAt = {}
function VFX.canFlash(key, minInterval)
    local now = os.clock()
    local last = lastFlashAt[key] or -1
    if now - last < (minInterval or 0.09) then return false end
    lastFlashAt[key] = now
    return true
end

-- 총구 화염 — PointLight 는 Tween 으로 부드럽게 꺼지고(스냅 off), 파티클 버스트는 간격 제한
function VFX.muzzleFlash(pos, color, glowColor, scale, key, minInterval)
    scale = scale or 1
    if not VFX.canFlash(key or "muzzle") then return false end
    if not VFX.canFlash((key or "muzzle") .. "_burst", (minInterval or 0.09) * 0.9) then return false end
    local host = anchorPart(pos)
    local light = Instance.new("PointLight")
    light.Color = glowColor or color or Color3.fromRGB(255, 220, 140)
    light.Brightness = 2.6 * scale
    light.Range = 12 * scale
    light.Shadows = false
    light.Parent = host
    TweenService:Create(light, TweenInfo.new(0.11, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Brightness = 0 }):Play()
    local em = newEmitter(host, {
        lifetime = NumberRange.new(0.06, 0.14),
        speed = NumberRange.new(3, 7),
        spread = Vector2.new(14, 14),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7 * scale), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(glowColor or color or Color3.fromRGB(255, 230, 160), Color3.fromRGB(255, 140, 60)),
        acceleration = Vector3.zero,
        lightEmission = 1,
    })
    em:Emit(math.floor(5 * scale + 0.5))
    Debris:AddItem(host, 0.35)
    return true
end

-- 회전하며 튀는 탄피 (Debris 정리)
function VFX.shellEject(cameraCF, color)
    local p = Instance.new("Part")
    p.Name = "SF_Shell"
    p.Size = Vector3.new(0.09, 0.09, 0.22)
    p.Material = Enum.Material.Metal
    p.Color = (color and color:Lerp(Color3.fromRGB(255, 214, 120), 0.65)) or Color3.fromRGB(255, 214, 120)
    p.CanCollide = false
    p.CanQuery = false
    p.CanTouch = false
    p.CastShadow = false
    p.CFrame = cameraCF * CFrame.new(0.55, -0.38, -1.2)
    p.Parent = folder()
    p.AssemblyLinearVelocity = (cameraCF.RightVector * (5 + math.random() * 2) + cameraCF.UpVector * (3.2 + math.random() * 1.5) - cameraCF.LookVector * 1.2) * 3
    p.AssemblyAngularVelocity = Vector3.new(math.random(-25, 25), math.random(-25, 25), math.random(-25, 25))
    Debris:AddItem(p, 1.1)
end

-- 예광탄 Beam (from → to)
function VFX.tracer(fromPos, toPos, color, width)
    local from, to = Vector3.new(fromPos.X, fromPos.Y, fromPos.Z), Vector3.new(toPos.X, toPos.Y, toPos.Z)
    if (to - from).Magnitude < 0.5 then return end
    local host = anchorPart(from)
    local a0 = Instance.new("Attachment"); a0.Parent = host
    local endPart = anchorPart(to)
    local a1 = Instance.new("Attachment"); a1.Parent = endPart
    local beam = Instance.new("Beam")
    beam.Attachment0 = a0
    beam.Attachment1 = a1
    beam.Color = ColorSequence.new(color or Color3.fromRGB(255, 240, 180))
    beam.LightEmission = 1
    beam.LightInfluence = 0
    beam.Width0 = width or 0.09
    beam.Width1 = width or 0.09
    beam.FaceCamera = true
    beam.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.05), NumberSequenceKeypoint.new(1, 0.75) })
    beam.Parent = host
    TweenService:Create(beam, TweenInfo.new(0.1, Enum.EasingStyle.Linear), {
        Width0 = 0, Width1 = 0, -- NumberSequence properties cannot be tweened
    }):Play()
    Debris:AddItem(host, 0.16)
    Debris:AddItem(endPart, 0.16)
end

-- 도탄 궤적 (꺾이는 점들 — 구간별 Beam + 튕긴 지점 스파크)
function VFX.ricochet(points, color)
    if type(points) ~= "table" then return end
    for i = 1, #points - 1 do
        VFX.tracer(points[i], points[i + 1], color or Color3.fromRGB(255, 201, 61), 0.13)
    end
    for i = 2, #points - 1 do
        oneShotEmitter(points[i], {
            lifetime = NumberRange.new(0.15, 0.35), speed = NumberRange.new(5, 11), spread = Vector2.new(180, 180),
            size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 0) }),
            color = ColorSequence.new(color or Color3.fromRGB(255, 201, 61)), acceleration = Vector3.new(0, -6, 0),
        }, 10, 0.55)
    end
end

-- 피격 스파크 / 크리티컬 버스트
function VFX.impact(pos, normal, color, crit, ricochet)
    local p = Vector3.new(pos.X, pos.Y, pos.Z)
    local n = (normal and Vector3.new(normal.X, normal.Y, normal.Z)) or Vector3.new(0, 1, 0)
    if n.Magnitude < 0.01 then n = Vector3.new(0, 1, 0) end
    local host = oneShotEmitter(p + n * 0.1, {
        lifetime = NumberRange.new(0.14, 0.32),
        speed = NumberRange.new(crit and 8 or 5, crit and 15 or 9),
        spread = Vector2.new(70, 70),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, crit and 0.55 or 0.35), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(crit and Color3.fromRGB(255, 214, 92) or (color or Color3.fromRGB(255, 240, 200))),
        acceleration = Vector3.new(0, -14, 0),
        lightEmission = 1,
    }, crit and 16 or 8, 0.6)
    if crit and VFX.canFlash("critflash", 0.06) then
        local light = Instance.new("PointLight")
        light.Color = Color3.fromRGB(255, 200, 80)
        light.Brightness = 3.5
        light.Range = 12
        light.Shadows = false
        light.Parent = host
        TweenService:Create(light, TweenInfo.new(0.16, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Brightness = 0 }):Play()
    end
end

-- 폭발 — 충격파 확장 링 + 연기 + 불꽃 + 섬광 (TweenService)
function VFX.explosion(pos, radiusStuds, color, glow)
    local p = Vector3.new(pos.X, pos.Y, pos.Z)
    radiusStuds = math.max(4, radiusStuds or 40)
    local host = anchorPart(p)
    -- 확장 링 (평면 원판 → Tween 으로 커지며 투명해짐)
    local ring = Instance.new("Part")
    ring.Shape = Enum.PartType.Cylinder
    ring.Anchored = true
    ring.CanCollide = false
    ring.CanQuery = false
    ring.CanTouch = false
    ring.CastShadow = false
    ring.Material = Enum.Material.Neon
    ring.Color = glow or color or Color3.fromRGB(255, 150, 80)
    ring.Transparency = 0.2
    ring.Size = Vector3.new(0.25, radiusStuds * 0.5, radiusStuds * 0.5)
    ring.CFrame = CFrame.new(p) * CFrame.Angles(0, 0, math.rad(90))
    ring.Parent = folder()
    TweenService:Create(ring, TweenInfo.new(0.42, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
        Size = Vector3.new(0.25, radiusStuds * 2.1, radiusStuds * 2.1), Transparency = 1,
    }):Play()
    Debris:AddItem(ring, 0.5)
    -- 불꽃 + 연기 + 불티
    local fire = newEmitter(host, {
        lifetime = NumberRange.new(0.35, 0.75), speed = NumberRange.new(radiusStuds * 0.5, radiusStuds * 1.1),
        spread = Vector2.new(180, 180),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, radiusStuds * 0.16), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(Color3.fromRGB(255, 230, 160), color or Color3.fromRGB(255, 110, 50)),
        drag = 4, acceleration = Vector3.new(0, 4, 0), lightEmission = 1,
    })
    fire:Emit(34)
    local smoke = newEmitter(host, {
        lifetime = NumberRange.new(0.7, 1.4), speed = NumberRange.new(radiusStuds * 0.2, radiusStuds * 0.55),
        spread = Vector2.new(180, 180),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, radiusStuds * 0.2), NumberSequenceKeypoint.new(1, radiusStuds * 0.45) }),
        color = ColorSequence.new(Color3.fromRGB(70, 66, 64), Color3.fromRGB(30, 28, 28)),
        transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(1, 1) }),
        drag = 3, acceleration = Vector3.new(0, 3, 0), lightEmission = 0, lightInfluence = 0.6,
    })
    smoke:Emit(18)
    local light = Instance.new("PointLight")
    light.Color = glow or color or Color3.fromRGB(255, 170, 90)
    light.Brightness = 6
    light.Range = math.max(18, radiusStuds * 1.3)
    light.Shadows = false
    light.Parent = host
    TweenService:Create(light, TweenInfo.new(0.32, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Brightness = 0 }):Play()
    Debris:AddItem(host, 1.6)
end

-- 부활 링 (초록/시안 확장 링 + 모트)
function VFX.revive(pos, color)
    local p = Vector3.new(pos.X, pos.Y + 0.2, pos.Z)
    local ring = Instance.new("Part")
    ring.Shape = Enum.PartType.Cylinder
    ring.Anchored = true
    ring.CanCollide = false
    ring.CanQuery = false
    ring.CanTouch = false
    ring.CastShadow = false
    ring.Material = Enum.Material.Neon
    ring.Color = color or Color3.fromRGB(120, 255, 200)
    ring.Transparency = 0.2
    ring.Size = Vector3.new(0.2, 6, 6)
    ring.CFrame = CFrame.new(p) * CFrame.Angles(0, 0, math.rad(90))
    ring.Parent = folder()
    TweenService:Create(ring, TweenInfo.new(0.55, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
        Size = Vector3.new(0.2, 34, 34), Transparency = 1,
    }):Play()
    Debris:AddItem(ring, 0.6)
    local host = oneShotEmitter(p + Vector3.new(0, 2, 0), {
        lifetime = NumberRange.new(0.5, 1.0), speed = NumberRange.new(6, 14), spread = Vector2.new(180, 180),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.6), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(color or Color3.fromRGB(120, 255, 200)), acceleration = Vector3.new(0, 8, 0), lightEmission = 1,
    }, 28, 1.2)
    local light = Instance.new("PointLight")
    light.Color = color or Color3.fromRGB(120, 255, 200)
    light.Brightness = 5
    light.Range = 26
    light.Shadows = false
    light.Parent = host
    TweenService:Create(light, TweenInfo.new(0.6, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Brightness = 0 }):Play()
end

-- ── 화염방사기 연속 화염 제트 (깜빡임 없는 은은한 주황 광원 + 연속 화염) ─────────────
local jet = { host = nil, emitter = nil, light = nil, heat = 0, on = false, color = nil }

local function ensureJet(color, glow)
    if jet.host and jet.host.Parent then return end
    local host = anchorPart(Vector3.zero, Vector3.new(0.3, 0.3, 0.3))
    host.Name = "SF_FlameJet"
    local em = newEmitter(host, {
        lifetime = NumberRange.new(0.22, 0.42),
        speed = NumberRange.new(26, 38),
        spread = Vector2.new(9, 9),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(0.45, 1.05), NumberSequenceKeypoint.new(1, 0.15) }),
        color = ColorSequence.new(Color3.fromRGB(255, 236, 150), Color3.fromRGB(255, 130, 40)),
        transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(1, 0.75) }),
        acceleration = Vector3.new(0, 2.5, 0),
        drag = 1.5,
        lightEmission = 0.9,
        rotSpeed = NumberRange.new(-40, 40),
    })
    em.Rate = 0
    em.Enabled = true
    local light = Instance.new("PointLight")
    light.Color = Color3.fromRGB(255, 150, 60)
    light.Brightness = 0
    light.Range = 14
    light.Shadows = false
    light.Parent = host
    jet.host, jet.emitter, jet.light = host, em, light
end

-- 매 프레임(FPSController Heartbeat/onRender) 호출: firing = 지금 화염방사기 발사 중인가
function VFX.updateFlameJet(firing, muzzlePos, lookVector, color, dt, scale)
    dt = math.min(dt or 0.016, 0.1)
    if not jet.host or not jet.host.Parent then
        if not firing then return end
        ensureJet(color, nil)
    end
    scale = scale or 1
    jet.on = firing == true
    if firing and muzzlePos and lookVector then
        jet.host.CFrame = CFrame.lookAt(muzzlePos + lookVector * 0.6, muzzlePos + lookVector * 4)
    end
    -- 열(heat) 0~1 — 발사 중이면 서서히 차오르고, 멈추면 부드럽게 가라앉는다 (깜빡임 없음)
    local target = firing and 1 or 0
    local rate = firing and 9 or 4.5
    jet.heat += (target - jet.heat) * math.min(1, dt * rate)
    if jet.heat < 0.01 and not firing then jet.heat = 0 end
    jet.emitter.Rate = 58 * jet.heat * scale
    jet.light.Brightness = 1.9 * jet.heat * scale -- 은은한 주황 광원 (최대 1.9 — 화면 플래시 없음)
    jet.light.Range = 10 + 6 * jet.heat
    if color then
        jet.light.Color = (Color3.fromRGB(255, 150, 60)):Lerp(color, 0.25)
    end
end

-- 슬라이드/착지/캔슬/슬라이드점프 — 발밑 먼지·불꽃 트레일 (짧게 붙였다가 사라짐)
local dustEmitters = {}
local function attachDust(hostPart, props, life)
    if not hostPart or not hostPart.Parent then return end
    local attr = hostPart:FindFirstChild("SF_Dust")
    local em
    if attr and attr:IsA("ParticleEmitter") then
        em = attr
        em.Rate = props.rate or 30
    else
        em = newEmitter(hostPart, props)
        em.Name = "SF_Dust"
        em.Rate = props.rate or 30
    end
    dustEmitters[em] = { untilT = os.clock() + (life or 0.6), rate = em.Rate }
end

function VFX.slideDust(character, color, duration)
    if not character then return end
    local root = character:FindFirstChild("HumanoidRootPart")
    if not root then return end
    attachDust(root, {
        lifetime = NumberRange.new(0.35, 0.7), speed = NumberRange.new(4, 9), spread = Vector2.new(70, 70),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.55), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(Color3.fromRGB(180, 220, 240), color or Color3.fromRGB(120, 220, 255)),
        acceleration = Vector3.new(0, 1.5, 0), drag = 3, lightEmission = 0.5, rate = 38,
    }, duration or 0.5)
    -- 발밑 불꽃 트레일 (짧은 네온 잔상)
    local trailHost = Instance.new("Part")
    trailHost.Name = "SF_SlideTrail"
    trailHost.Size = Vector3.new(1.6, 0.08, 2.4)
    trailHost.Anchored = true
    trailHost.CanCollide = false
    trailHost.CanQuery = false
    trailHost.CanTouch = false
    trailHost.CastShadow = false
    trailHost.Material = Enum.Material.Neon
    trailHost.Color = color or Color3.fromRGB(120, 220, 255)
    trailHost.Transparency = 0.35
    trailHost.CFrame = root.CFrame * CFrame.new(0, -2.35, 0)
    trailHost.Parent = folder()
    TweenService:Create(trailHost, TweenInfo.new(0.28, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Transparency = 1, Size = Vector3.new(0.4, 0.05, 0.4) }):Play()
    Debris:AddItem(trailHost, 0.32)
end

function VFX.groundPuff(position, color, strength)
    strength = math.clamp(strength or 1, 0.4, 2.2)
    oneShotEmitter(Vector3.new(position.X, position.Y + 0.3, position.Z), {
        lifetime = NumberRange.new(0.3, 0.6),
        speed = NumberRange.new(4 * strength, 9 * strength),
        spread = Vector2.new(180, 180),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45 * strength), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(Color3.fromRGB(190, 210, 225), color or Color3.fromRGB(140, 180, 210)),
        acceleration = Vector3.new(0, 1, 0),
        drag = 4,
        lightEmission = 0.25,
    }, math.floor(10 * strength + 0.5), 0.9)
end

-- 떠오르는 데미지 숫자 (BillboardGui · 최대 40개)
local activeNumbers = 0
local MAX_NUMBERS = 40
function VFX.damageNumber(pos, amount, crit, killed, kind)
    if activeNumbers >= MAX_NUMBERS then return end
    local p = Vector3.new(pos.X, pos.Y + 0.6, pos.Z)
    if p.X ~= p.X or p.Y ~= p.Y then return end
    activeNumbers += 1
    local host = anchorPart(p, Vector3.new(0.1, 0.1, 0.1))
    local gui = Instance.new("BillboardGui")
    gui.Name = "SF_DamageNumber"
    gui.Adornee = host
    gui.AlwaysOnTop = true
    gui.LightInfluence = 0
    gui.MaxDistance = 180
    gui.Size = crit and UDim2.fromOffset(150, 56) or UDim2.fromOffset(110, 40)
    local label = Instance.new("TextLabel")
    label.BackgroundTransparency = 1
    label.Size = UDim2.fromScale(1, 1)
    label.Font = crit and Enum.Font.GothamBlack or Enum.Font.GothamBold
    label.TextSize = crit and 38 or 26
    label.TextStrokeTransparency = 0.15
    label.TextStrokeColor3 = Color3.fromRGB(0, 0, 0)
    local txt = tostring(math.floor((tonumber(amount) or 0) + 0.5))
    if kind == "target" then
        label.TextColor3 = Color3.fromRGB(120, 235, 255)
        label.Text = "+" .. txt
    elseif crit or killed then
        label.TextColor3 = killed and Color3.fromRGB(255, 90, 110) or Color3.fromRGB(255, 214, 92)
        label.Text = (crit and "!" or "") .. txt .. (killed and "  ✕" or "")
    else
        label.TextColor3 = Color3.fromRGB(255, 255, 255)
        label.Text = txt
    end
    label.Text = label.Text or txt
    label.Parent = gui
    gui.Parent = host
    local rise = CFrame.new(p + Vector3.new(math.random(-6, 6) * 0.05, crit and 7 or 5, 0))
    TweenService:Create(host, TweenInfo.new(0.72, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { CFrame = rise }):Play()
    TweenService:Create(label, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 0.4), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
    task.delay(0.85, function()
        activeNumbers = math.max(0, activeNumbers - 1)
        if host.Parent then host:Destroy() end
    end)
end

-- Enemy breaks apart: glowing shards that fall and fade, plus a spark burst
function VFX.deathBurst(pos, color, scale)
    local p = Vector3.new(pos.X, pos.Y, pos.Z)
    local sc = scale or 1
    color = color or Color3.fromRGB(255, 120, 120)
    for i = 1, sc > 1 and 18 or 9 do
        local shard = Instance.new("Part")
        shard.Name = "SF_Shard"
        shard.Size = Vector3.new(0.25 + math.random() * 0.5, 0.25 + math.random() * 0.5, 0.25 + math.random() * 0.5) * sc
        shard.Color = i % 3 == 0 and Color3.fromRGB(42, 51, 66) or color
        shard.Material = i % 3 == 0 and Enum.Material.Metal or Enum.Material.Neon
        shard.CanCollide = false
        shard.CanQuery = false
        shard.CanTouch = false
        shard.CastShadow = false
        shard.CFrame = CFrame.new(p + Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 2 * sc)
        shard.Parent = folder()
        shard.AssemblyLinearVelocity = Vector3.new(math.random(-20, 20), math.random(14, 34), math.random(-20, 20)) * math.sqrt(sc)
        shard.AssemblyAngularVelocity = Vector3.new(math.random(-18, 18), math.random(-18, 18), math.random(-18, 18))
        TweenService:Create(shard, TweenInfo.new(0.55, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { Transparency = 1, Size = Vector3.new(0.05, 0.05, 0.05) }):Play()
        Debris:AddItem(shard, 0.6)
    end
    oneShotEmitter(p, {
        lifetime = NumberRange.new(0.25, 0.55), speed = NumberRange.new(10 * sc, 22 * sc), spread = Vector2.new(180, 180),
        size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7 * sc), NumberSequenceKeypoint.new(1, 0) }),
        color = ColorSequence.new(Color3.new(1, 1, 1), color), acceleration = Vector3.new(0, -20, 0),
    }, 22, 0.8)
end

-- 서버 VFX 이벤트(Remotes.VFX) 처리
function VFX.handle(ev)
    if type(ev) ~= "table" then return end
    local kind = ev.kind
    if kind == "tracer" then
        VFX.tracer(ev.from, ev.to, ev.color)
    elseif kind == "ricochet" then
        VFX.ricochet(ev.points, ev.color)
    elseif kind == "impact" then
        VFX.impact(ev.pos, ev.normal, ev.color, ev.crit == true, ev.ricochet == true)
    elseif kind == "explosion" then
        VFX.explosion(ev.pos, ev.radius, ev.color, ev.glow)
    elseif kind == "death" then
        VFX.deathBurst(ev.pos, ev.color, ev.scale)
    elseif kind == "revive" then
        VFX.revive(ev.pos, ev.color)
    elseif kind == "slidejump" then
        VFX.groundPuff(ev.pos, ev.color, 1.6)
    elseif kind == "slidecancel" then
        VFX.groundPuff(ev.pos, ev.color, 1.0)
    end
end

-- 매 프레임: 붙어 있던 먼지 이미터 정리(시간이 지나면 Rate 0 → 제거)
function VFX.update(dt)
    for em, info in pairs(dustEmitters) do
        if not em.Parent or os.clock() >= info.untilT then
            dustEmitters[em] = nil
            if em.Parent then em.Rate = 0; Debris:AddItem(em, 0.8) end
        end
    end
end

return VFX
