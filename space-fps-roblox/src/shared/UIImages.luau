--!strict
-- ============================================================================
--  Space FPS · Roblox 이식 — UIImages (ModuleScript, ReplicatedStorage.Shared)
--  게임 선택 화면의 그림. "" 이면 모드 카드는 3D 장면, 맵은 단색으로 대신 보여 준다.
--    MODES: Pickle AI 일러스트 6종 (assets/modes) · MAPS: 각 맵을 위에서 찍은 Studio 사진
-- ============================================================================
local UIImages = {}

UIImages.MODES = {
    battle = "rbxassetid://131881012482002",
    survival_multi = "rbxassetid://87097139599825",
    survival_solo = "rbxassetid://87097139599825",
    story = "rbxassetid://82416148885177",
    bot_duel = "rbxassetid://136432203776366",
    range = "rbxassetid://121891717405733",
    public_lot = "rbxassetid://79162484162171",
    private_lot = "rbxassetid://79162484162171",
} :: { [string]: string }

UIImages.MAPS = {
    neon = "rbxassetid://79416413803767",
    yard = "rbxassetid://106896613165066",
    core = "rbxassetid://129401982789035",
    castle = "rbxassetid://73652865435509",
    desert = "rbxassetid://92830383404211",
    snow = "rbxassetid://101715052353840",
    rooftop = "rbxassetid://110078321229416",
} :: { [string]: string }

return UIImages
