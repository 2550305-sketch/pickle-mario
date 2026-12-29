--!nonstrict
-- SoundConfig (ModuleScript, ReplicatedStorage.Shared) — 효과음 · 음악 · 총 계열 표.
-- 소리를 바꾸려면 여기 id 만 고치면 된다. id = 0 이거나 불러오지 못한 소리는 에러 없이 조용히 넘어간다.

local SoundConfig = {}

-- start = seconds of leading silence to skip, len = seconds before fading out
SoundConfig.SFX = {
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
    jump      = { id = 9120711836, vol = 0.2, pitch = 1.9, start = 0.2, len = 0.22 },   -- 박차고 오르는 짧은 바람
    land      = { id = 9117885276, vol = 0.26, pitch = 0.8, len = 0.22 },               -- 발이 바닥에 닿는 둔한 소리
    bossIn    = { id = 9126102254, vol = 0.8, pitch = 0.5, start = 0.2, len = 3.2 },    -- 보스 등장: 낮게 깔리는 울림
    levelUp   = { id = 9119816710, vol = 0.6, pitch = 1.1, start = 0.34, len = 2.2 },
    result    = { id = 9126073302, vol = 0.7, pitch = 0.9, start = 0.1, len = 1.6 },
    gameOver  = { id = 9126073302, vol = 0.75, pitch = 0.55, start = 0.1, len = 2.0 },  -- 쓰러질 때 GAME OVER: result 를 낮게
    click     = { id = 9119717523, vol = 0.35, pitch = 1.25, len = 0.2 },
    hover     = { id = 9119717529, vol = 0.1, pitch = 2.2, len = 0.12 },
}

SoundConfig.MUSIC = {
    lobby  = { id = 9044722002, vol = 0.32 },
    battle = { id = 9040214529, vol = 0.34 },
    story  = { id = 9042593925, vol = 0.36 },
    boss   = { id = 9045942872, vol = 0.42 },
    ending = { id = 9042192082, vol = 0.6 }, -- Bright New Dawn: 희망이 차오르는 현악 오케스트라
}

-- weapon id -> effect (anything missing uses "rifle")
SoundConfig.WEAPON = {
    shotgun = "shotgun", flak = "shotgun",
    sniper = "sniper", dmr = "sniper",
    revolver = "pistol", harpoon = "pistol", crossbow = "slide",
    plasma = "laser", twin = "laser", cryo = "laser", disc = "laser", seeker = "laser",
    rail = "laserLow", sonic = "laserLow", voidc = "laserLow", singularity = "laserLow", sovereign = "laser",
    arc = "zap", flame = "zap", acid = "zap",
    rocket = "launch", grenade = "launch", swarm = "launch",
}

return SoundConfig
