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

local SoundConfig = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("SoundConfig"))
local DEFS, MUSIC, WEAPON = SoundConfig.SFX, SoundConfig.MUSIC, SoundConfig.WEAPON

local failed = {} -- [id] = true: 불러오지 못한 소리
local function usable(def)
    return def ~= nil and (tonumber(def.id) or 0) > 0 and not failed[def.id]
end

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
    s.TimePosition = def.start or 0 -- 재생하기 전에 정해야 앞머리 무음이 새어 나오지 않는다
    s.Parent = host or SoundService
    s:Play()
    local len, begun = def.len or 1, false
    local function fade() -- 길이는 실제로 소리가 나기 시작한 때부터 잰다
        if begun then return end
        begun = true
        TweenService:Create(s, TweenInfo.new(0.12, Enum.EasingStyle.Linear, Enum.EasingDirection.Out, 0, false, math.max(0, len - 0.12)), { Volume = 0 }):Play()
        Debris:AddItem(s, len + 0.1)
    end
    if s.IsLoaded then
        fade()
    else -- 접속 직후: 곧 불러오면 내고, 늦으면 엉뚱한 때 울리지 않게 버린다
        s.Loaded:Once(fade)
        task.delay(0.35, function()
            if begun then return end
            if s.IsLoaded then fade() else s:Destroy() end
        end)
    end
    return s
end

local function tooSoon(key)
    local now = os.clock()
    if lastPlayed[key] and now - lastPlayed[key] < 0.045 then return true end
    lastPlayed[key] = now
    return false
end

function Sfx.play(name, volMul, pitchMul)
    local def = DEFS[name]
    if not usable(def) or tooSoon(name) then return end
    start(def, nil, volMul, pitchMul)
end

function Sfx.playAt(name, pos, volMul, pitchMul)
    local def = DEFS[name]
    if not usable(def) or not pos then return end
    -- 자리(24 studs 칸)마다 따로 센다: 떨어진 곳의 폭발이나 컷신 소리와 겹쳐도 사라지지 않는다
    if tooSoon(string.format("%s@%d,%d,%d", name, pos.X // 24, pos.Y // 24, pos.Z // 24)) then return end
    local at = Instance.new("Attachment")
    at.Parent = Workspace.Terrain
    at.WorldPosition = Vector3.new(pos.X, pos.Y, pos.Z)
    start(def, at, volMul, pitchMul)
    Debris:AddItem(at, (def.len or 1) + 0.6) -- 불러오기를 기다린 시간까지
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
    if not usable(def) then return end
    if track == "boss" then Sfx.play("bossIn") end -- 보스가 나타나 음악이 바뀌는 순간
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
    -- 불러온 소리를 지우지 않고 들고 있는다: 지우면 메모리에서 내려가서 재생할 때마다 0.1~0.4초씩 다시 불러온다 (동작과 소리가 어긋나던 원인)
    local keep = Instance.new("Folder")
    keep.Name = "SF_SoundCache"
    keep.Parent = SoundService
    local sounds = {}
    for _, list in ipairs({ DEFS, MUSIC }) do
        for _, def in pairs(list) do
            if usable(def) then
                local s = Instance.new("Sound")
                s.SoundId = "rbxassetid://" .. def.id
                s.Parent = keep
                sounds[#sounds + 1] = s
            end
        end
    end
    pcall(function()
        ContentProvider:PreloadAsync(sounds, function(content, status)
            if status == Enum.AssetFetchStatus.Failure then
                failed[tonumber(tostring(content):match("(%d+)$")) or 0] = true
            end
        end)
    end)
end)

-- 내 점프 · 착지 (우주 유영 중에는 LobbyFloat 의 분사 소리가 대신 난다)
local GameConfig = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("GameConfig"))
local me = game:GetService("Players").LocalPlayer
local ATTRS = GameConfig.ATTRS
local function hookJump(character)
    local humanoid = character:WaitForChild("Humanoid", 10)
    if not humanoid then return end
    local since = nil
    humanoid.StateChanged:Connect(function(_, new)
        local floating = GameConfig.isSafeZone(me:GetAttribute(ATTRS.Zone)) and me:GetAttribute(ATTRS.InMode) ~= true and me:GetAttribute(ATTRS.FloatOff) ~= true
        if new == Enum.HumanoidStateType.Jumping then
            since = os.clock()
            if not floating then Sfx.play("jump") end
        elseif new == Enum.HumanoidStateType.Freefall then
            since = since or os.clock()
        elseif new == Enum.HumanoidStateType.Landed then
            if since and os.clock() - since > 0.3 and not floating then Sfx.play("land") end
            since = nil
        end
    end)
end
me.CharacterAdded:Connect(hookJump)
if me.Character then task.spawn(hookJump, me.Character) end

return Sfx
