--!strict
-- ============================================================================
--  Space FPS · Roblox 이식 — UIImages (ModuleScript, ReplicatedStorage.Shared)
--  게임 선택 화면의 그림. "" 이면 모드 카드는 3D 장면, 맵은 단색으로 대신 보여 준다.
--    MODES: Pickle AI 일러스트 6종 (assets/modes) · MAPS: 각 맵을 비스듬히 위에서 찍은 Studio 사진 (1024×768)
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
    neon = "rbxassetid://95716034611290",
    yard = "rbxassetid://139202288054175",
    core = "rbxassetid://112147452781709",
    castle = "rbxassetid://120309507457357",
    desert = "rbxassetid://108032798232580",
    snow = "rbxassetid://91235077923419",
    rooftop = "rbxassetid://83495201312380",
} :: { [string]: string }

return UIImages
