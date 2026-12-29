--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — Outfits (ModuleScript, ReplicatedStorage.Shared)
--  원본: 2550305-sketch/pickle-mario  fps/index.html  (Space FPS v7.52, 2026-12-22)
--    · OUTFITS       index.html:7061~ (OUTFIT_SLOTS index.html:7061) — 의상 73벌 (모자 24 · 상의 25 · 바지 24)
--    · 어드민 전용 갑옷 세트 adm_helm / adm_chest / adm_greaves (index.html:7049)
--        — 어드민(UserId)만 보이며 adm_chest(어드민 흉갑)를 입으면 최대 HP +120 (armorHpBonusFor, index.html:8487)
--    · 스토리 보상 세트 dmk_helm / dmk_chest / dmk_greaves (대마왕 세트, 캠페인 1·2·3 올클리어 보상)
--  이름·가격·설명·세트·색상(c)·파츠 수(geo 길이)는 원본 OUTFITS 배열에서 그대로 추출했다.
--  상의 · 바지의 3D 파츠 좌표(geo)는 OutfitGeo 에 따로 있다.
-- ============================================================================

local Outfits = {}

-- 16진수 색 → Color3
function Outfits.color3(hex)
    hex = hex or 0xFFFFFF
    return Color3.fromRGB(bit32.band(bit32.rshift(hex, 16), 0xFF), bit32.band(bit32.rshift(hex, 8), 0xFF), bit32.band(hex, 0xFF))
end

Outfits.SLOTS = { { id = "hat", label = "모자", en = "HATS", icon = "hat" }, { id = "top", label = "상의", en = "TOPS", icon = "shirt" }, { id = "bottom", label = "바지", en = "PANTS", icon = "pants" }, { id = "pose", label = "승리 포즈", en = "POSES", icon = "rank" } }

-- 어드민 갑옷 세트 (index.html:7049 · armorHpBonusFor index.html:8487)
Outfits.ADMIN_ARMOR_SET = { "adm_helm", "adm_chest", "adm_greaves" }
Outfits.ADMIN_ARMOR_CHEST = "adm_chest"
Outfits.ADMIN_ARMOR_HP_BONUS = 120
-- 스토리 캠페인 보상 의상 (STORY_CAMP_OUTFIT index.html:34991) — 캠페인 0→모자, 1→몸통, 2→바지
Outfits.CAMP_REWARD = { "dmk_helm", "dmk_chest", "dmk_greaves" }
Outfits.STORY_ONLY_CAMP = { dmk_helm = 0, dmk_chest = 1, dmk_greaves = 2 }

-- ── 의상 73벌 (원본 OUTFITS 순서 그대로) ─────────────────────────────────────
Outfits.LIST = {
    { id = "hat_wizard", slot = "hat", name = "마법사 모자", en = "Wizard Hat", price = 960, set = "wizard", setLabel = "마법사 세트", desc = "뾰족한 마법사 모자 · 별빛 끝장식", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4a2a8f, b = 0x241046, c = 0xffe066, d = 0x6a44c8 }, partCount = 6, glowParts = 1 },
    { id = "hat_knight", slot = "hat", name = "기사 투구", en = "Knight Helm", price = 1240, set = "knight", setLabel = "기사 세트", desc = "강철 투구 · 발광 바이저 슬릿", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x9fb0c2, b = 0x5d6d80, c = 0xffd166, d = 0x2b3542 }, partCount = 8, glowParts = 1 },
    { id = "hat_tactical", slot = "hat", name = "택티컬 캡", en = "Tactical Cap", price = 360, set = "tactical", setLabel = nil, desc = "야전 모자 · 앞챙 · 발광 패치", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2c3a48, b = 0x1a242e, c = 0x38e8ff }, partCount = 6, glowParts = 1 },
    { id = "hat_combat", slot = "hat", name = "전투 헬멧", en = "Combat Helmet", price = 520, set = "tactical", setLabel = nil, desc = "전술 헬멧 · 이어패드 · 안테나", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x3a4655, b = 0x1d2530, c = 0x38e8ff, d = 0x59677a }, partCount = 8, glowParts = 2 },
    { id = "hat_beanie", slot = "hat", name = "스트리트 비니", en = "Street Beanie", price = 320, set = "street", setLabel = nil, desc = "보송한 비니 · 꼭지 · 접힌 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x8a3a5a, b = 0x5e2440, c = 0xff8ab0 }, partCount = 4, glowParts = 1 },
    { id = "hat_visor", slot = "hat", name = "사이버 바이저", en = "Cyber Visor", price = 1080, set = "cyber", setLabel = nil, desc = "가로로 감싸는 발광 바이저 · 측면 암", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x16202e, b = 0xa1420, c = 0x38e8ff, d = 0x9d7bff }, partCount = 7, glowParts = 3 },
    { id = "hat_crown", slot = "hat", name = "황금 왕관", en = "Golden Crown", price = 1800, set = "royal", setLabel = nil, desc = "황금 왕관 · 루비 장식", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xffc93d, b = 0xd49a1e, c = 0xff3d7f, d = 0xfff2b0 }, partCount = 9, glowParts = 2 },
    { id = "hat_top", slot = "hat", name = "신사 톱햇", en = "Top Hat", price = 1400, set = "formal", setLabel = nil, desc = "실크 톱햇 · 새틴 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x141a22, b = 0x2a3440, c = 0x9d7bff }, partCount = 5, glowParts = 2 },
    { id = "hat_ninja", slot = "hat", name = "닌자 후드", en = "Ninja Hood", price = 760, set = "ninja", setLabel = nil, desc = "얼굴을 감싸는 후드 · 눈 슬릿", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x1b2430, b = 0xe141c, c = 0x4dff9e, d = 0x2b3a4a }, partCount = 6, glowParts = 2 },
    { id = "hat_kabuto", slot = "hat", name = "사무라이 투구", en = "Kabuto", price = 1320, set = "samurai", setLabel = "사무라이 세트", desc = "가부토 · 초승달 앞장식 · 목가리개", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x2a2f3c, b = 0x171b24, c = 0xffc93d, d = 0x6b2430 }, partCount = 8, glowParts = 1 },
    { id = "hat_halo", slot = "hat", name = "성광 후광", en = "Halo", price = 900, set = "angel", setLabel = nil, desc = "머리 위에 떠 있는 빛의 고리", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xfff2b0, b = 0xffd166, c = 0xfff8d8 }, partCount = 3, glowParts = 3 },
    { id = "hat_mohawk", slot = "hat", name = "모히칸", en = "Mohawk", price = 600, set = "punk", setLabel = nil, desc = "세운 머리카락 · 형광 핑크", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xff3d7f, b = 0xc01e56, c = 0xff9dc0 }, partCount = 6, glowParts = 0 },
    { id = "hat_gasmask", slot = "hat", name = "방독면", en = "Gas Mask", price = 840, set = "apocalypse", setLabel = nil, desc = "이중 필터 · 둥근 렌즈", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x2f3a34, b = 0x1a211d, c = 0x9dff5c, d = 0x4a554c }, partCount = 7, glowParts = 2 },
    { id = "hat_chef", slot = "hat", name = "요리사 모자", en = "Chef Hat", price = 680, set = "chef", setLabel = nil, desc = "부풀린 흰 모자 · 리본 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xf4f7fa, b = 0xd6dee6, c = 0xff8a3d }, partCount = 6, glowParts = 1 },
    { id = "hat_pirate", slot = "hat", name = "해적 모자", en = "Pirate Hat", price = 1040, set = "pirate", setLabel = nil, desc = "삼각 해적 모자 · 해골 휘장", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x16121a, b = 0x2c2432, c = 0xf2ead6, d = 0xff3d7f }, partCount = 7, glowParts = 1 },
    { id = "hat_duck", slot = "hat", name = "오리 머리", en = "Duck Head", price = 840, set = "funny", setLabel = "웃긴 옷", desc = "끈적한 오리 인형 머리 · 노란 부리", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0xffd83d, b = 0xf0a800, c = 0xff8a1e, d = 0x1a1a1a }, partCount = 8, glowParts = 2 },
    { id = "hat_box", slot = "hat", name = "상자 머리", en = "Box Head", price = 600, set = "funny", setLabel = "웃긴 옷", desc = "골판지 상자 · 테이프 · 눈구멍", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0xb98a52, b = 0x8a6135, c = 0xe8d9b5, d = 0xffe066 }, partCount = 6, glowParts = 2 },
    { id = "hat_toilet", slot = "hat", name = "변기 모자", en = "Toilet Hat", price = 760, set = "funny", setLabel = "웃긴 옷", desc = "머리에 뒤집어쓴 변기 · 물탱크까지", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0xf2f6f8, b = 0xc9d4da, c = 0x38e8ff, d = 0x8fa0aa }, partCount = 6, glowParts = 1 },
    { id = "hat_pickle", slot = "hat", name = "피클 ㅍ 헤드", en = "Pickle ㅍ Head", price = 2400, set = "pickle", setLabel = "피클 세트", desc = "풀빛 초록 ㅍ 블록 머리 · 큰 눈과 미소", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x58c448, b = 0x44a836, c = 0xa8ff78, d = 0x123a10 }, partCount = 25, glowParts = 11 },
    { id = "hat_viking", slot = "hat", name = "바이킹 투구", en = "Viking Helm", price = 1120, set = "viking", setLabel = nil, desc = "쇠 투구 · 좌우 뿔 · 코가리개", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0x8a95a6, b = 0x5c6675, c = 0xf2ead6, d = 0xb08a5a }, partCount = 6, glowParts = 0 },
    { id = "top_wizard", slot = "top", name = "마법사 로브", en = "Wizard Robe", price = 1240, set = "wizard", setLabel = "마법사 세트", desc = "별이 흐르는 긴 로브 · 큰 깃", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4a2a8f, b = 0x2a1450, c = 0xffe066, d = 0x6a44c8 }, partCount = 11, glowParts = 3 },
    { id = "top_knight", slot = "top", name = "기사 흉갑", en = "Knight Cuirass", price = 1760, set = "knight", setLabel = "기사 세트", desc = "강철 흉갑 · 어깨 갑주 · 문장", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x9fb0c2, b = 0x5d6d80, c = 0xffd166, d = 0x2b3542 }, partCount = 9, glowParts = 3 },
    { id = "top_tactical", slot = "top", name = "택티컬 조끼", en = "Tactical Vest", price = 640, set = "tactical", setLabel = nil, desc = "파우치 3칸 · 어깨 패드 · 스트랩", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2c3a48, b = 0x1a242e, c = 0x38e8ff, d = 0x46586b }, partCount = 10, glowParts = 1 },
    { id = "top_hoodie", slot = "top", name = "스트리트 후디", en = "Street Hoodie", price = 560, set = "street", setLabel = nil, desc = "넉넉한 후디 · 등 뒤 후드 · 캥거루 포켓", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x3b4a63, b = 0x27324a, c = 0xff8ab0 }, partCount = 9, glowParts = 0 },
    { id = "top_cyber", slot = "top", name = "사이버 코트", en = "Cyber Coat", price = 1280, set = "cyber", setLabel = nil, desc = "긴 코트 · 발광 이음선 · 높은 깃", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x161f2e, b = 0xa1220, c = 0x38e8ff, d = 0x9d7bff }, partCount = 11, glowParts = 5 },
    { id = "top_denim", slot = "top", name = "데님 재킷", en = "Denim Jacket", price = 520, set = "street", setLabel = nil, desc = "청 데님 재킷 · 금속 단추 · 가슴 포켓", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x3f6b9a, b = 0x2c4f75, c = 0xd8c090 }, partCount = 11, glowParts = 2 },
    { id = "top_jersey", slot = "top", name = "야구 유니폼", en = "Baseball Jersey", price = 600, set = "sport", setLabel = nil, desc = "등번호 51 · 핀스트라이프", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xf2f5f8, b = 0x243b5e, c = 0xff3d5a }, partCount = 9, glowParts = 0 },
    { id = "top_suit", slot = "top", name = "정장 재킷", en = "Suit Blazer", price = 1040, set = "formal", setLabel = nil, desc = "테일러드 재킷 · 라펠 · 넥타이", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1d2430, b = 0x11161e, c = 0x8f1e2e, d = 0xe8eef6 }, partCount = 9, glowParts = 0 },
    { id = "top_puffer", slot = "top", name = "패딩 재킷", en = "Puffer Jacket", price = 840, set = "winter", setLabel = nil, desc = "퀼팅 3단 패딩 · 부푼 어깨", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xd8703d, b = 0xa8502a, c = 0xffd7a0 }, partCount = 10, glowParts = 2 },
    { id = "top_leather", slot = "top", name = "가죽 재킷", en = "Leather Jacket", price = 800, set = "punk", setLabel = nil, desc = "비대칭 지퍼 · 스터드 · 칼라", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1a1a20, b = 0xd0d12, c = 0xc8d4e0 }, partCount = 12, glowParts = 0 },
    { id = "top_tank", slot = "top", name = "민소매 탱크탑", en = "Tank Top", price = 400, set = "sport", setLabel = nil, desc = "가벼운 민소매 · 어깨끈", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4d6f57, b = 0x35503f, c = 0xd8ff8a }, partCount = 6, glowParts = 1 },
    { id = "top_samurai", slot = "top", name = "사무라이 갑주", en = "Samurai Armor", price = 1640, set = "samurai", setLabel = "사무라이 세트", desc = "찰갑 3단 · 큰 어깨판 · 홍색 끈", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2a2f3c, b = 0x171b24, c = 0xffc93d, d = 0x8f2433 }, partCount = 10, glowParts = 2 },
    { id = "top_neon", slot = "top", name = "네온 슈트", en = "Neon Suit", price = 1200, set = "cyber", setLabel = nil, desc = "몸에 붙는 슈트 · 네온 배선", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x101826, b = 0xa1018, c = 0x4dff9e, d = 0xff3df0 }, partCount = 9, glowParts = 4 },
    { id = "top_banana", slot = "top", name = "바나나 슈트", en = "Banana Suit", price = 800, set = "funny", setLabel = "웃긴 옷", desc = "몸을 감싼 바나나 · 갈색 꼭지", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xffd83d, b = 0xe8b800, c = 0x7a5a20, d = 0xfff3a8 }, partCount = 9, glowParts = 0 },
    { id = "top_hotdog", slot = "top", name = "핫도그 슈트", en = "Hotdog Suit", price = 800, set = "funny", setLabel = "웃긴 옷", desc = "번 사이 소시지 · 겨자 지그재그", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xd99a52, b = 0xa8692c, c = 0xffe066, d = 0xd8543a }, partCount = 7, glowParts = 2 },
    { id = "top_frog", slot = "top", name = "개구리 인형탈", en = "Frog Mascot", price = 880, set = "funny", setLabel = "웃긴 옷", desc = "둥근 개구리 배 · 흰 배 · 점무늬", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4aa03a, b = 0x2f7526, c = 0xd8f0b8, d = 0x9dff5c }, partCount = 9, glowParts = 0 },
    { id = "top_squid", slot = "top", name = "오징어 슈트", en = "Squid Suit", price = 880, set = "funny", setLabel = "웃긴 옷", desc = "주황 원피스 · 검은 깃 · 촉수 자락", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xe8701e, b = 0x1e1a18, c = 0xffd166, d = 0x9a4410 }, partCount = 9, glowParts = 1 },
    { id = "top_camo", slot = "top", name = "카모 재킷", en = "Camo Jacket", price = 680, set = "tactical", setLabel = nil, desc = "밀리터리 카모 · 패치 · 스트랩", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4a5535, b = 0x2e3720, c = 0x8f9a5c, d = 0x1f2618 }, partCount = 9, glowParts = 1 },
    { id = "top_lab", slot = "top", name = "연구원 가운", en = "Lab Coat", price = 720, set = "science", setLabel = nil, desc = "긴 흰 가운 · 가슴 포켓 · 펜", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xeef3f8, b = 0xc7d3de, c = 0x38e8ff, d = 0x2c3a48 }, partCount = 9, glowParts = 1 },
    { id = "top_pilot", slot = "top", name = "파일럿 재킷", en = "Pilot Jacket", price = 920, set = "aviation", setLabel = nil, desc = "양털 칼라 · 지퍼 · 패치", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x5a3f2c, b = 0x3a2718, c = 0xf0e2c8, d = 0xc8a878 }, partCount = 8, glowParts = 1 },
    { id = "top_pickle", slot = "top", name = "피클 바디 수트", en = "Pickle Suit", price = 2000, set = "pickle", setLabel = "피클 세트", desc = "상큼한 초록 피클 수트 · 가슴 ㅍ 엠블럼", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x58c448, b = 0x44a836, c = 0xa8ff78, d = 0x123a10 }, partCount = 18, glowParts = 11 },
    { id = "bottom_wizard", slot = "bottom", name = "마법사 바지", en = "Wizard Pants", price = 840, set = "wizard", setLabel = "마법사 세트", desc = "헐렁한 로브 바지 · 별빛 밑단", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x4a2a8f, b = 0x2a1450, c = 0xffe066, d = 0x6a44c8 }, partCount = 5, glowParts = 2 },
    { id = "bottom_knight", slot = "bottom", name = "기사 각반", en = "Knight Greaves", price = 1280, set = "knight", setLabel = "기사 세트", desc = "강철 각반 · 무릎 갑주 · 허벅지 판", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x9fb0c2, b = 0x5d6d80, c = 0xffd166, d = 0x2b3542 }, partCount = 6, glowParts = 1 },
    { id = "bottom_tactical", slot = "bottom", name = "택티컬 팬츠", en = "Tactical Pants", price = 520, set = "tactical", setLabel = nil, desc = "무릎 패드 · 카고 포켓 · 벨트", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2c3a48, b = 0x1a242e, c = 0x38e8ff, d = 0x46586b }, partCount = 5, glowParts = 0 },
    { id = "bottom_jeans", slot = "bottom", name = "청바지", en = "Blue Jeans", price = 400, set = "street", setLabel = nil, desc = "데님 청바지 · 스티치 라인", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x3f6b9a, b = 0x2c4f75, c = 0xd8c090 }, partCount = 4, glowParts = 0 },
    { id = "bottom_cargo", slot = "bottom", name = "카고 팬츠", en = "Cargo Pants", price = 480, set = "tactical", setLabel = nil, desc = "사이드 카고 포켓 2개 · 밴딩", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x5a5f3f, b = 0x3d4129, c = 0x9aa06a }, partCount = 5, glowParts = 0 },
    { id = "bottom_shorts", slot = "bottom", name = "반바지", en = "Shorts", price = 300, set = "sport", setLabel = nil, desc = "가벼운 반바지 · 밑단 라인", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2f4058, b = 0x1e2b3c, c = 0x4dff9e }, partCount = 2, glowParts = 1 },
    { id = "bottom_track", slot = "bottom", name = "트레이닝 팬츠", en = "Track Pants", price = 360, set = "sport", setLabel = nil, desc = "옆줄 3선 · 조거 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x22283a, b = 0x171b28, c = 0xff3d7f }, partCount = 5, glowParts = 0 },
    { id = "bottom_cyber", slot = "bottom", name = "사이버 레그", en = "Cyber Legs", price = 760, set = "cyber", setLabel = nil, desc = "기계 다리 · 발광 관절선", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x161f2e, b = 0xa1220, c = 0x38e8ff, d = 0x9d7bff }, partCount = 6, glowParts = 2 },
    { id = "bottom_suit", slot = "bottom", name = "정장 바지", en = "Suit Pants", price = 600, set = "formal", setLabel = nil, desc = "슬림 정장 바지 · 크리스 라인", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1d2430, b = 0x11161e, c = 0x3d4a5c }, partCount = 5, glowParts = 0 },
    { id = "bottom_samurai", slot = "bottom", name = "사무라이 각반", en = "Samurai Greaves", price = 1120, set = "samurai", setLabel = "사무라이 세트", desc = "찰갑 3단 각반 · 홍색 끈", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2a2f3c, b = 0x171b24, c = 0xffc93d, d = 0x8f2433 }, partCount = 6, glowParts = 1 },
    { id = "bottom_ripped", slot = "bottom", name = "찢어진 청바지", en = "Ripped Jeans", price = 440, set = "punk", setLabel = nil, desc = "무릎이 찢어진 데님 · 구멍 2개", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x46688f, b = 0x2c4260, c = 0xd8b08a }, partCount = 5, glowParts = 0 },
    { id = "bottom_skirt", slot = "bottom", name = "플리츠 스커트", en = "Pleated Skirt", price = 520, set = "school", setLabel = nil, desc = "주름 스커트 · 허리 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x8f2433, b = 0x6a1a26, c = 0xffd166 }, partCount = 2, glowParts = 0 },
    { id = "bottom_jogger", slot = "bottom", name = "조거 팬츠", en = "Joggers", price = 400, set = "street", setLabel = nil, desc = "발목 조임 · 밴딩 허리", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x37343f, b = 0x24222b, c = 0x9d7bff }, partCount = 4, glowParts = 1 },
    { id = "bottom_duck", slot = "bottom", name = "오리 발", en = "Duck Feet", price = 600, set = "funny", setLabel = "웃긴 옷", desc = "주황 물갈퀴 발 · 뒤뚱뒤뚱", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xffc93d, b = 0xf0a800, c = 0xff8a1e }, partCount = 5, glowParts = 0 },
    { id = "bottom_pickle", slot = "bottom", name = "피클 팬츠", en = "Pickle Pants", price = 1600, set = "pickle", setLabel = "피클 세트", desc = "초록·다크그린 피클 팬츠 · 라임 포인트", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x58c448, b = 0x2f7a2a, c = 0xa8ff78 }, partCount = 6, glowParts = 2 },
    { id = "bottom_ninja", slot = "bottom", name = "닌자 바지", en = "Ninja Pants", price = 640, set = "ninja", setLabel = nil, desc = "발목 감기 · 정강이 붕대", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1b2430, b = 0xe141c, c = 0x4dff9e }, partCount = 4, glowParts = 2 },
    { id = "bottom_leather", slot = "bottom", name = "가죽 팬츠", en = "Leather Pants", price = 560, set = "punk", setLabel = nil, desc = "광택 가죽 · 리벳 장식", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1a1a20, b = 0xd0d12, c = 0xc8d4e0 }, partCount = 5, glowParts = 0 },
    { id = "bottom_puffer", slot = "bottom", name = "패딩 바지", en = "Puffer Pants", price = 680, set = "winter", setLabel = nil, desc = "퀼팅 3단 · 보온 밴드", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xd8703d, b = 0xa8502a, c = 0xffd7a0 }, partCount = 5, glowParts = 0 },
    { id = "bottom_pilot", slot = "bottom", name = "파일럿 바지", en = "Pilot Pants", price = 600, set = "aviation", setLabel = nil, desc = "카키 파일럿 팬츠 · 무릎 주머니", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x6b6244, b = 0x4b442c, c = 0xc8b884 }, partCount = 5, glowParts = 0 },
    { id = "bottom_glow", slot = "bottom", name = "발광 트랙 팬츠", en = "Glow Track Pants", price = 720, set = "cyber", setLabel = nil, desc = "밤에 빛나는 네온 스트라이프", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x1a1a26, b = 0xf0f18, c = 0x38e8ff, d = 0xff3df0 }, partCount = 5, glowParts = 2 },
    { id = "hat_pharaoh", slot = "hat", name = "파라오 네메스", en = "Pharaoh Nemes", price = 760, set = "pharaoh", setLabel = "파라오 세트", desc = "금빛 줄무늬 네메스 · 우라에우스 · 뒤로 늘어지는 천", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xf2c14e, b = 0x2a5db0, c = 0xfff0b8, d = 0x16306a }, partCount = 19, glowParts = 3 },
    { id = "top_pharaoh", slot = "top", name = "파라오 금장식", en = "Pharaoh Regalia", price = 960, set = "pharaoh", setLabel = "파라오 세트", desc = "넓은 금빛 목걸이 · 청금석 · 황금 팔찌", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xf2c14e, b = 0x2a5db0, c = 0x6fe8ff, d = 0xb8892e }, partCount = 15, glowParts = 4 },
    { id = "bottom_pharaoh", slot = "bottom", name = "파라오 킬트", en = "Pharaoh Kilt", price = 680, set = "pharaoh", setLabel = "파라오 세트", desc = "금빛 킬트 · 청금석 띠 · 황금 발목 고리", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0xf2c14e, b = 0x2a5db0, c = 0x6fe8ff, d = 0xb8892e }, partCount = 11, glowParts = 1 },
    { id = "hat_diver", slot = "hat", name = "심해 잠수 헬멧", en = "Deep-Sea Helmet", price = 680, set = "diver", setLabel = "심해 잠수 세트", desc = "황동 잠수 헬멧 · 원형 창 · 공기 호스", cover = true, adminOnly = false, storyOnly = false, colors = { a = 0xc89b4a, b = 0x8a6a2e, c = 0x9df0ff, d = 0x2c3a48 }, partCount = 20, glowParts = 3 },
    { id = "top_diver", slot = "top", name = "심해 잠수복", en = "Dive Suit", price = 920, set = "diver", setLabel = "심해 잠수 세트", desc = "두꺼운 잠수복 · 황동 밸브 · 납 무게벨트", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2c3a48, b = 0x18242e, c = 0xffb03a, d = 0xc89b4a }, partCount = 16, glowParts = 1 },
    { id = "bottom_diver", slot = "bottom", name = "심해 잠수 바지", en = "Dive Leggings", price = 640, set = "diver", setLabel = "심해 잠수 세트", desc = "두꺼운 잠수 바지 · 황동 무릎 고리 · 납 장화", cover = false, adminOnly = false, storyOnly = false, colors = { a = 0x2c3a48, b = 0x18242e, c = 0xffb03a, d = 0xc89b4a }, partCount = 8, glowParts = 1 },
    { id = "adm_helm", slot = "hat", name = "어드민 사이버 투구", en = "Admin Cyber Helm", price = 0, set = "admin", setLabel = "어드민 갑옷", desc = "아머드 뮤츠풍 각진 헬름 · 마젠타 바이저", cover = true, adminOnly = true, storyOnly = false, colors = { a = 0x6a4bb8, b = 0x2a1a4e, c = 0xd24bff, d = 0xc8d4e6, e = 0x39e6ff }, partCount = 20, glowParts = 7 },
    { id = "adm_chest", slot = "top", name = "어드민 흉갑", en = "Admin Cuirass", price = 0, set = "admin", setLabel = "어드민 갑옷", desc = "아머드 뮤츠풍 흉갑 · 에너지 코어 · 등뼈 튜브", cover = false, adminOnly = true, storyOnly = false, colors = { a = 0x6a4bb8, b = 0x2a1a4e, c = 0xd24bff, d = 0xc8d4e6, e = 0x39e6ff }, partCount = 21, glowParts = 8 },
    { id = "adm_greaves", slot = "bottom", name = "어드민 각반", en = "Admin Greaves", price = 0, set = "admin", setLabel = "어드민 갑옷", desc = "각진 각반 · 무릎 스파이크 · 에너지 라인", cover = false, adminOnly = true, storyOnly = false, colors = { a = 0x6a4bb8, b = 0x2a1a4e, c = 0xd24bff, d = 0xc8d4e6, e = 0x39e6ff }, partCount = 8, glowParts = 2 },
    { id = "dmk_helm", slot = "hat", name = "대마왕 투구", en = "Overlord Helm", price = 0, set = "overlord", setLabel = "대마왕 세트", desc = "네뷸라의 어둠을 쓴 뿔투구 · 보랏빛 발광", cover = true, adminOnly = false, storyOnly = true, colors = { a = 0x2a0a1e, b = 0x4a1030, c = 0xff3d7f, d = 0xb46bff, e = 0xffd166 }, partCount = 10, glowParts = 3 },
    { id = "dmk_chest", slot = "top", name = "대마왕 갑주", en = "Overlord Cuirass", price = 0, set = "overlord", setLabel = "대마왕 세트", desc = "어둠의 흉갑 · 심장부 발광 코어", cover = false, adminOnly = false, storyOnly = true, colors = { a = 0x1a0618, b = 0x4a1030, c = 0xff3d7f, d = 0xb46bff, e = 0xffd166 }, partCount = 8, glowParts = 3 },
    { id = "dmk_greaves", slot = "bottom", name = "대마왕 각반", en = "Overlord Greaves", price = 0, set = "overlord", setLabel = "대마왕 세트", desc = "어둠 각반 · 마젠타 에너지 라인", cover = false, adminOnly = false, storyOnly = true, colors = { a = 0x1a0618, b = 0x3a0a24, c = 0xff3d7f, d = 0xb46bff }, partCount = 6, glowParts = 2 },
}

Outfits.ById = {}
Outfits.BySlot = { hat = {}, top = {}, bottom = {} }
for _, o in ipairs(Outfits.LIST) do
    Outfits.ById[o.id] = o
    if Outfits.BySlot[o.slot] then
        table.insert(Outfits.BySlot[o.slot], o)
    end
end
Outfits.COUNT = #Outfits.LIST

function Outfits.get(id)
    return id and Outfits.ById[id] or nil
end

-- 슬롯별 목록 (hat/top/bottom). 어드민 전용·스토리 전용도 들어 있다 — 화면에서 걸러 낸다.
function Outfits.ofSlot(slot)
    return Outfits.BySlot[slot] or {}
end

-- 색상 이름(a/b/c/d/e) → Color3 (없으면 fallback)
function Outfits.partColor(o, key, fallback)
    if o and o.colors and o.colors[key] then
        return Outfits.color3(o.colors[key])
    end
    return fallback or Color3.fromRGB(200, 200, 200)
end

-- 대표 색 (a = 주 색, c = 발광/포인트 색)
function Outfits.mainColor(o)
    return Outfits.partColor(o, "a", Color3.fromRGB(120, 130, 145))
end
function Outfits.accentColor(o)
    return Outfits.partColor(o, "c", Color3.fromRGB(56, 232, 255))
end

-- 어드민 흉갑 최대 HP 보너스 (index.html:8487 armorHpBonusFor)
--   어드민이고 상의 슬롯에 adm_chest 를 입었을 때만 +120. 스토리 보상 의상은 외형 전용(보너스 없음).
function Outfits.hpBonus(isAdmin, equipped)
    if isAdmin and equipped and equipped.top == Outfits.ADMIN_ARMOR_CHEST then
        return Outfits.ADMIN_ARMOR_HP_BONUS
    end
    return 0
end

-- 이 사람이 이 의상을 보유(장착 가능)한 상태인가 — 원본 outfitOwned (index.html:8459) 의 Roblox 판
--   ownedOutfits: { [id] = true } (서버 프로필)
--   storyCampAllClear(camp): 캠페인 올클리어 여부 함수 (스토리 보상 의상용)
function Outfits.owned(id, isAdmin, ownedOutfits, storyCampAllClear)
    local o = Outfits.ById[id]
    if not o then return false end
    if o.adminOnly then return isAdmin == true end
    if o.storyOnly then
        local camp = Outfits.STORY_ONLY_CAMP[id]
        if camp == nil then return true end
        if ownedOutfits and ownedOutfits[id] then return true end
        return storyCampAllClear ~= nil and storyCampAllClear(camp) == true
    end
    return ownedOutfits ~= nil and ownedOutfits[id] == true
end

-- 같은 세트의 부위별 옷 한 벌씩. 고른 옷 → 입고 있는 옷 → 보유한 옷 → 목록 순서로 고른다.
--   owns(id): 보유 여부 · equipped: { hat, top, bottom }
--   돌려주는 값: 보유한 것 { [slot] = id }, 보유 수, 세트 부위 수, 없는 옷 이름 목록
function Outfits.setPieces(o, owns, equipped)
    local ids, have, total, missing = {}, 0, 0, {}
    if not o or not o.set then return ids, have, total, missing end
    for _, slot in ipairs(Outfits.SLOTS) do
        local best, bestScore = nil, -1
        for _, p in ipairs(Outfits.ofSlot(slot.id)) do
            if p.set == o.set then
                local score = owns(p.id) and (p.id == o.id and 4 or (equipped and equipped[slot.id] == p.id and 3) or 2) or (p.id == o.id and 1 or 0)
                if score > bestScore then best, bestScore = p, score end
            end
        end
        if best then
            total += 1
            if bestScore >= 2 then
                ids[slot.id] = best.id
                have += 1
            else
                missing[#missing + 1] = best.name
            end
        end
    end
    return ids, have, total, missing
end

return Outfits
