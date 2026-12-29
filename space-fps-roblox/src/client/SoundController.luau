--!nonstrict
-- SoundController (ModuleScript) — client-side sound effects and music.
-- All assets come from Roblox's licensed libraries: ProSoundEffects (SFX) and APMOfficial (music).
-- FPSController and UIController require the same module instance, so volumes and music are shared.

local ContentProvider = game:GetService("ContentProvider")
local Debris = game:GetService("Debris")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Sfx = {}

-- start = seconds of leading silence to skip, len = seconds before fading out
local DEFS = {
    rifle     = { id = 9117396996, vol = 0.42, pitch = 1.35, start = 0.03, len = 0.28 },
    pistol    = { id = 9117402631, vol = 0.55, pitch = 1.0, len = 0.6 },
    shotgun   = { id = 9112912106, vol = 0.7, pitch = 1.0, start = 0.2, len = 0.6 },
    sniper    = { id = 9118173739, vol = 0.75, pitch = 1.05, len = 1.3 },
    laser     = { id = 9116226332, vol = 0.5, pitch = 1.5, start = 0.22, len = 0.45 },
    laserLow  = { id = 9116225257, vol = 0.55, pitch = 0.9, start = 0.22, len = 0.9 },
    zap       = { id = 9114277757, vol = 0.3, pitch = 1.5, start = 0.45, len = 0.14 },
    launch    = { id = 9117885276, vol = 0.7, pitch = 1.25, len = 0.7 },
    explosion = { id = 9126102254, vol = 0.6, pitch = 1.15, start = 0.2, len = 2.2 },
    reloadOut = { id = 9112913564, vol = 0.5, pitch = 1.2, len = 0.6 },
    reloadIn  = { id = 9112913483, vol = 0.6, pitch = 1.0, len = 0.7 },
    magSeat   = { id = 9119717529, vol = 0.5, pitch = 1.05, len = 0.2 },  -- 탄창이 딱 걸리는 소리
    boltRack  = { id = 9112913483, vol = 0.55, pitch = 1.45, len = 0.45 }, -- 노리쇠를 당겼다 놓는 소리
    dry       = { id = 9119717529, vol = 0.45, pitch = 1.7, len = 0.2 },
    hit       = { id = 9119717523, vol = 0.45, pitch = 2.1, len = 0.12 },
    head      = { id = 9113880475, vol = 1.2, pitch = 1.9, len = 0.2 },
    kill      = { id = 9126073001, vol = 0.6, pitch = 1.25, start = 0.1, len = 0.7 },
    hurt      = { id = 9117885276, vol = 0.4, pitch = 1.7, len = 0.25 },
    slide     = { id = 9120711836, vol = 0.35, pitch = 1.35, start = 0.2, len = 0.55 },
    levelUp   = { id = 9119816710, vol = 0.6, pitch = 1.1, start = 0.34, len = 2.2 },
    result    = { id = 9126073302, vol = 0.7, pitch = 0.9, start = 0.1, len = 1.6 },
    click     = { id = 9119717523, vol = 0.35, pitch = 1.25, len = 0.2 },
    hover     = { id = 9119717529, vol = 0.1, pitch = 2.2, len = 0.12 },
}

local MUSIC = {
    lobby  = { id = 9044722002, vol = 0.32 },
    battle = { id = 9040214529, vol = 0.34 },
    story  = { id = 9042593925, vol = 0.36 },
    boss   = { id = 9045942872, vol = 0.42 },
    ending = { id = 9042192082, vol = 0.6 }, -- Bright New Dawn: 희망이 차오르는 현악 오케스트라
}

-- weapon id -> effect (anything missing uses "rifle")
local WEAPON = {
    shotgun = "shotgun", flak = "shotgun",
    sniper = "sniper", dmr = "sniper",
    revolver = "pistol", harpoon = "pistol", crossbow = "slide",
    plasma = "laser", twin = "laser", cryo = "laser", disc = "laser", seeker = "laser",
    rail = "laserLow", sonic = "laserLow", voidc = "laserLow", singularity = "laserLow", sovereign = "laser",
    arc = "zap", flame = "zap", acid = "zap",
    rocket = "launch", grenade = "launch", swarm = "launch",
}

local function group(name)
    local g = Instance.new("SoundGroup")
    g.Name = name
    g.Volume = 1
    g.Parent = SoundService
    return g
end
local sfxGroup = group("SF_SFX")
local bgmGroup = group("SF_BGM")
Sfx.muted = group("SF_Muted") -- 여기에 넣은 소리는 들리지 않는다 (떠다닐 때의 발소리)
Sfx.muted.Volume = 0

-- 우주 유영의 작은 비행 기계음 (APM "Machine Hum" 반복). 크기와 높이는 LobbyFloat 가 정한다
function Sfx.hum(host)
    local s = Instance.new("Sound")
    s.Name, s.SoundId, s.Looped, s.Volume = "FloatHum", "rbxassetid://1842359866", true, 0
    s.SoundGroup, s.RollOffMode = sfxGroup, Enum.RollOffMode.InverseTapered
    s.RollOffMinDistance, s.RollOffMaxDistance = 8, 45
    s.Parent = host
    s:Play()
    return s
end

local lastPlayed = {} -- [name] = os.clock(), limits stacking on very fast weapons

local function start(def, host, volMul, pitchMul)
    local s = Instance.new("Sound")
    s.SoundId = "rbxassetid://" .. def.id
    s.Volume = def.vol * (volMul or 1)
    s.PlaybackSpeed = def.pitch * (pitchMul or 1) * (0.96 + math.random() * 0.08)
    s.SoundGroup = sfxGroup
    s.RollOffMode = Enum.RollOffMode.InverseTapered
    s.RollOffMinDistance = 18
    s.RollOffMaxDistance = 320
    s.Parent = host or SoundService
    s:Play()
    if def.start then s.TimePosition = def.start end
    local len = def.len or 1
    TweenService:Create(s, TweenInfo.new(0.12, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 0, false, math.max(0, len - 0.12)), { Volume = 0 }):Play()
    Debris:AddItem(s, len + 0.1)
    return s
end

function Sfx.play(name, volMul, pitchMul)
    local def = DEFS[name]
    if not def then return end
    local now = os.clock()
    if lastPlayed[name] and now - lastPlayed[name] < 0.045 then return end
    lastPlayed[name] = now
    start(def, nil, volMul, pitchMul)
end

function Sfx.playAt(name, pos, volMul, pitchMul)
    local def = DEFS[name]
    if not def or not pos then return end
    local now = os.clock()
    if lastPlayed[name] and now - lastPlayed[name] < 0.045 then return end
    lastPlayed[name] = now
    local at = Instance.new("Attachment")
    at.Parent = Workspace.Terrain
    at.WorldPosition = Vector3.new(pos.X, pos.Y, pos.Z)
    start(def, at, volMul, pitchMul)
    Debris:AddItem(at, (def.len or 1) + 0.2)
end

function Sfx.shot(def)
    Sfx.play(WEAPON[def.id] or "rifle", (def.rpm or 0) > 900 and 0.7 or 1)
end

-- Music: one looping track at a time with a cross-fade
local currentTrack, currentSound = nil, nil
local held = nil
-- 컷신이 음악을 붙잡는다. 그동안 다른 곡 요청은 무시한다 (nil = 놓아주기)
function Sfx.hold(track)
    held = nil
    if track then Sfx.music(track) end
    held = track
end
function Sfx.music(track)
    if held then return end
    if track == currentTrack then return end
    currentTrack = track
    local old = currentSound
    currentSound = nil
    if old then
        TweenService:Create(old, TweenInfo.new(1.2), { Volume = 0 }):Play()
        Debris:AddItem(old, 1.3)
    end
    local def = track and MUSIC[track]
    if not def then return end
    local s = Instance.new("Sound")
    s.Name = "SF_Music_" .. track
    s.SoundId = "rbxassetid://" .. def.id
    s.Looped = true
    s.Volume = 0
    s.SoundGroup = bgmGroup
    s.Parent = SoundService
    s:Play()
    TweenService:Create(s, TweenInfo.new(1.6), { Volume = def.vol }):Play()
    currentSound = s
end

-- bgm / sfx: 0..100 from the settings panel
function Sfx.setVolumes(bgm, sfx)
    bgmGroup.Volume = math.clamp((tonumber(bgm) or 70) / 100, 0, 1)
    sfxGroup.Volume = math.clamp((tonumber(sfx) or 85) / 100, 0, 1)
end
Sfx.setVolumes(70, 85)

task.spawn(function()
    -- Preload through Sound instances: bare id strings are requested as images and log errors
    local sounds = {}
    for _, def in pairs(DEFS) do
        local s = Instance.new("Sound")
        s.SoundId = "rbxassetid://" .. def.id
        sounds[#sounds + 1] = s
    end
    pcall(function() ContentProvider:PreloadAsync(sounds) end)
    for _, s in ipairs(sounds) do s:Destroy() end
end)

return Sfx
