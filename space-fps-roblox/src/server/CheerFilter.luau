--!strict
-- ============================================================================
--  Space FPS · Roblox 이식 — CheerFilter (ModuleScript, Server)
--  엔딩 응원 메시지의 욕설 · 수위 표현 검사. Roblox 안전 필터와 별개로 한 번 더 거른다.
--    CheerFilter.blocked(text) → 막아야 하면 true
--    · 시1발 · 시.발 · 시 발 · ㅅㅂ · ㅅㅣㅂㅏㄹ · f*ck · sh1t 처럼 돌려 쓴 말도 찾는다.
--    · "다시 발견" · "잠을 자지 않고" 같은 평범한 말은 막지 않는다 (띄어 쓴 말은 한 글자씩 끊어 썼을 때만 이어 본다).
-- ============================================================================
local CheerFilter = {}

local function words(s: string): { string }
    local out = {}
    for w in s:gmatch("%S+") do out[#out + 1] = w end
    return out
end

-- 이 말이 들어 있으면 막는다
local KOREAN = words([[
시발 씨발 쓰발 시팔 씨팔 씨바 시이발 씨이발 시이이발 씨이이발 쉬발 슈발 씌발 씹 좆 좃 존나 존내 졸라게 조까 병신 븅신 빙신 벼엉신 지랄 지럴 쥐랄
개새끼 개새기 개색기 개색끼 개쉐이 개세끼 이새끼 저새끼 그새끼 새끼야 새꺄 놈새끼 년새끼 새끼들아 십새끼 미친놈 미친년 미친새끼 썅 쌍년 쌍놈 개년 개같은 개소리 개자식 엿먹
니애미 니에미 느금 니미럴 엠창 애미뒤 에미뒤 애미없 호로새 호로자식 후레자식 또라이 찐따 등신 한남충 김치녀 짱깨 쪽바리 깜둥이 급식충 틀딱
뒈져 뒤져라 뒤질래 나가죽 나가뒤 죽어버려 죽여버 닥쳐라 꺼져라 꺼져버려 자살
섹스 쎅스 섹쓰 쎅쓰 섹시 야동 야설 포르노 뽀르노 강간 성폭행 성추행 성관계 성기 젖꼭지 젖탱 딸딸이 딸치 자위행위 발정 음란 변태 창녀 창놈 화냥년 걸레년 매춘 성매매
빨아줘 후장 조건만남 원조교제 야한사진 야한영상 야한거 야한얘기 알몸 누드 콘돔 사까시 오르가즘 보빨 자지보지 보지자지 자지빨 보지빨 내자지 니자지 니보지 왕자지
]])
-- 위의 말이 우연히 들어가는 평범한 말 (먼저 지우고 검사한다)
local SAFE = words([[
시발점 시발역 다시발 출시발 동시발 임시발 즉시발 혹시발 역시발 잠시발 몹시발 표시발 도시발 실시발 전시발 등신대 등신불 빙신전 발정도 발정책
완성기 형성기 생성기 작성기 편성기 전성기 결성기 합성기 음성기 감성기 달성기 구성기 각성기 여성기 남성기 성기사 성기술 성기능 성기반 성기후 성기록 성기원 성기다 혜성기 행성기 위성기 변성기 성기게
누드김밥 혼성기 세시발표 씹다 씹으 씹히 씹힌 씹혀 완전변태 변태과정 변태동물 씹어 씹는 씹던 씹고 곱씹 졸라게임 알몸무게
]])
-- 초성으로 쓴 욕 (자음만 이어진 덩어리에서 찾는다)
local CONSONANTS = words("ㅅㅂ ㅆㅂ ㅅㅍㄹ ㅄ ㅂㅅ ㅈㄴ ㅈㄹ ㅅㄲ ㅁㅊㄴ ㄴㄱㅁ ㅈㄲ ㄲㅈ ㄷㅊ ㅈㅅㄲ")
-- 완성 글자와 자음을 섞어 쓴 욕: ㅅ발 · 시ㅂ (compose 로 합친 뒤에 찾는다)
local MIXED = words("ㅅ발 ㅆ발 ㅅ팔 ㅆ팔 시ㅂ 씨ㅂ ㅂ신 병ㅅ 븅ㅅ ㅈ랄 지ㄹ ㅈ나 존ㄴ ㅈ같 ㅈ까 개ㅅㄲ 개ㅅ끼 개새ㄲ 새ㄲ 미친ㄴ ㄴ미럴 닥ㅊ ㅅ스 섹ㅅ")
-- 영어: 어디에 들어 있어도 막는 말 / 낱말이 똑같을 때만 막는 말
local ENGLISH = words("fuck fuk shit bitch nigger nigga faggot pussy penis vagina porn whore slut asshole bastard dildo hentai blowjob boobs orgasm retard ssibal tlqkf qudtls wlfkf rotorl motherf jerkoff masturbat")
local ENGLISH_WORD = {}
for _, w in ipairs(words("ass dick dicks cock cocks cunt cunts sex sexy sexual tits tit cum rape rapist fag fags kys stfu wtf milf horny nude nudes xxx fck fk fuq sht btch biatch sibal shibal cibal byungsin jiral hoe thot nig nazi hitler suicide bdsm fetish")) do
    ENGLISH_WORD[w] = true
end
local LEET: { [string]: string } = { ["0"] = "o", ["1"] = "i", ["3"] = "e", ["4"] = "a", ["5"] = "s", ["7"] = "t", ["8"] = "b", ["@"] = "a", ["$"] = "s", ["!"] = "i" }

local LEAD = words("ㄱ ㄲ ㄴ ㄷ ㄸ ㄹ ㅁ ㅂ ㅃ ㅅ ㅆ ㅇ ㅈ ㅉ ㅊ ㅋ ㅌ ㅍ ㅎ")
local VOWEL = words("ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅘ ㅙ ㅚ ㅛ ㅜ ㅝ ㅞ ㅟ ㅠ ㅡ ㅢ ㅣ")
local TAIL = words("- ㄱ ㄲ ㄳ ㄴ ㄵ ㄶ ㄷ ㄹ ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ ㅁ ㅂ ㅄ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ")

local function isHangul(c: number): boolean return c >= 0xAC00 and c <= 0xD7A3 end
local function isJamo(c: number): boolean return c >= 0x3131 and c <= 0x3163 end

-- 완성된 글자를 자모로 푼다: 시발 → ㅅㅣㅂㅏㄹ
local function spell(s: string): string
    local out = {}
    for _, c in utf8.codes(s) do
        if isHangul(c) then
            local n = c - 0xAC00
            out[#out + 1] = LEAD[n // 588 + 1] .. VOWEL[n % 588 // 28 + 1] .. (n % 28 > 0 and TAIL[n % 28 + 1] or "")
        else
            out[#out + 1] = utf8.char(c)
        end
    end
    return table.concat(out)
end
local SPELLED = {}
for i, w in ipairs(KOREAN) do SPELLED[i] = spell(w) end

local function has(s: string, list: { string }): boolean
    for _, w in ipairs(list) do
        if s:find(w, 1, true) then return true end
    end
    return false
end

-- 흩어 쓴 자모를 글자로 모은다: ㅅㅣ발 → 시발 · 시ㅂㅏㄹ → 시발. 짝이 없는 자음은 그대로 둔다
local LEAD_AT, VOWEL_AT, TAIL_AT = {}, {}, {}
for i, c in ipairs(LEAD) do LEAD_AT[c] = i - 1 end
for i, c in ipairs(VOWEL) do VOWEL_AT[c] = i - 1 end
for i, c in ipairs(TAIL) do TAIL_AT[c] = i - 1 end
local function compose(word: string): string
    local ch, out = {}, {}
    for _, c in utf8.codes(word) do
        if isHangul(c) or isJamo(c) then ch[#ch + 1] = utf8.char(c) end
    end
    local i = 1
    while i <= #ch do
        local l, v = LEAD_AT[ch[i]], ch[i + 1] and VOWEL_AT[ch[i + 1]]
        if l and v then
            local t = ch[i + 2] and TAIL_AT[ch[i + 2]] or 0
            if t > 0 and ch[i + 3] and VOWEL_AT[ch[i + 3]] then t = 0 end -- 뒤에 모음이 오면 다음 글자의 첫소리
            out[#out + 1] = utf8.char(0xAC00 + l * 588 + v * 28 + t)
            i += t > 0 and 3 or 2
        else
            out[#out + 1] = ch[i]
            i += 1
        end
    end
    return table.concat(out)
end

-- 낱말을 한글 · 자모 · 영어로 나눠 담는다. 사이에 낀 숫자와 기호는 버리고, 세 번 넘게 늘인 글자는 하나로 줄인다
local function split(word: string): (string, string, string, string)
    local kor, jamo, eng, leet = {}, {}, {}, {}
    local codes = {}
    for _, c in utf8.codes(word) do codes[#codes + 1] = c end
    local i = 1
    while i <= #codes do
        local c, n = codes[i], 1
        while codes[i + n] == c do n += 1 end
        local ch = utf8.char(c)
        for _ = 1, n >= 3 and 1 or n do
            if isHangul(c) then
                kor[#kor + 1] = ch
            elseif isJamo(c) then
                jamo[#jamo + 1] = ch
            elseif ch:match("^%a$") then
                eng[#eng + 1] = ch
                leet[#leet + 1] = ch
            elseif LEET[ch] then
                leet[#leet + 1] = LEET[ch]
            end
        end
        i += n
    end
    return table.concat(kor), table.concat(jamo), table.concat(eng), table.concat(leet)
end

local function badEnglish(w: string): boolean
    if w == "" then return false end
    if ENGLISH_WORD[w] or has(w, ENGLISH) then return true end
    local single, last = {}, "" -- fuuck → fuck
    for ch in w:gmatch("%a") do
        if ch ~= last then single[#single + 1] = ch end
        last = ch
    end
    return has(table.concat(single), { "fuck", "shit", "bitch" })
end

local function badWord(word: string): boolean
    word = word:gsub("%d+시발표", " ") -- "3시발표"
    local kor, jamo, eng, leet = split(word)
    if has(kor, KOREAN) then
        for _, w in ipairs(SAFE) do kor = kor:gsub(w, " ") end
        if has(kor, KOREAN) then return true end
    end
    if jamo ~= "" and kor ~= "" then
        local mixed = compose(word)
        for _, w in ipairs(SAFE) do mixed = mixed:gsub(w, " ") end
        if has(mixed, KOREAN) or has(mixed, MIXED) then return true end
    end
    if jamo ~= "" and (has(jamo, CONSONANTS) or has(jamo, SPELLED) or word:gsub("ㅗ", "") == "") then return true end
    if badEnglish(eng) or (eng ~= "" and badEnglish(leet)) then return true end
    return word:find("f%p+c?k") ~= nil or word:find("sh%p+t") ~= nil or word:find("b%p+tch") ~= nil
end

function CheerFilter.blocked(text: string): boolean
    local chars = {}
    for _, c in utf8.codes(text) do
        if c >= 0xFF01 and c <= 0xFF5E then c -= 0xFEE0 end -- 전각 글자 → 보통 글자
        local hidden = c == 0xAD or c == 0xFEFF or c == 0x2060 or c == 0x3164 or c == 0x115F or c == 0x1160 or (c >= 0x200B and c <= 0x200F)
        if not hidden then chars[#chars + 1] = utf8.char(c) end
    end
    local run = {} -- 한 글자씩 띄어 쓴 말: "시 발" · "f u c k"
    local function flush(): boolean
        local joined = table.concat(run)
        local many = #run > 1
        table.clear(run)
        return many and badWord((joined:gsub("시발표", " "))) -- "시 발 표" 는 시간표 이야기
    end
    for _, word in ipairs(words(table.concat(chars):lower())) do
        if badWord(word) then return true end
        if (utf8.len(word) or 0) == 1 then
            run[#run + 1] = word
        elseif flush() then
            return true
        end
    end
    return flush()
end

return CheerFilter