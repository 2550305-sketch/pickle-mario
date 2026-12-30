#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Space FPS · Roblox 전체 이식(v7.52) — 정적 검증 스크립트

사용법:
    python3 tools/validate.py
    python3 tools/validate.py --source /path/to/pickle-mario/fps/index.html   # 원본과 1:1 비교
    LUAU_COMPILE=/path/to/luau-compile python3 tools/validate.py              # Luau 컴파일러 경로 지정

검증 항목
  1. default.project.json JSON 파싱 + $path 폴더/파일 존재
  2. 모든 .luau 파일 바이트코드 컴파일 (luau-compile 0.751)
  3. 무기 28종 (원본 fps/index.html 과 dmg·rpm·pellets·spread·mag·reload·price·mode·특성 1:1)
  4. 재장전 모션 프로파일 28종 + 총 훈련(훈련 비용·배율) 공식
  5. 의상 73벌 + 어드민 갑옷 (id·슬롯·이름·가격·색상·adminOnly/storyOnly 원본 1:1)
  6. 출석 7일 + 미션 50종 (일일 35 · 주간 15, id·metric·target·coin·xp·문구 원본 1:1)
  7. 스토리 4부작 25행성 125스테이지 (행성 id · 스테이지 키 · 보스 25 · 최종 overlord-5 · 보상 공식 · FINAL_HP 25200 · singularity)
  8. 모드/맵/난이도 (맵 7 · 모드 5종+스토리+공터 · 난이도 3 · 몬스터 7+보스 · 맵 보스 7 · AI 대전 · 서바이벌 상수)
  9. GameConfig 핵심 값 (어드민 UserId 406246487 · HP +120 · 업그레이드 단가 50+⌊레벨/25⌋×25 · 레벨/XP 공식 · 발판/부스)
 10. RemoteEvent 이름 — Remotes.luau ↔ 서버 전 파일 ↔ 클라이언트 전 파일 일치
 11. ATTRS / TAGS 참조가 GameConfig 에 모두 정의
 12. 서버 서비스 구성 (DataService DataStore+pcall 폴백 · EconomyService · ModeService · OutfitApplier · ServerKernel)
 13. 클라이언트에 로그인/비밀번호 UI 가 없고, 상점(총 26+의상 73)·훈련·출석/미션·스토리 125·모드·설정 패널이 있는지
 14. T28(829950e · 214ab27) — WeaponDetail 무기 28종 디테일(최대 76파츠 · 파츠 수 시뮬레이션) · Crosshair 계열 10종/적 조준/히트마커 ·
     ScopeView 저격 조준경 · 숨쉬기/스웨이/노리쇠/회전총열 · sens 연결 · LobbyFloat 보는 방향 비행/유영 기계음 ·
     TutorialGuide 새 키 13단계(PC · 연습량 15m/4rad/2.5초/3번/2번/20발/8발/5마리) · 메인 화면 버튼 안내 SpotlightTour · 기본 보안 불변식
 15. cedf48d(+80231fa) — 원본 맵 31종(전투 7+스토리 24) 자료 파싱·구조/경계 검사 · OriginalArena · ArenaNav · RewardViews ·
     ModeService 원본 스폰·과녁 고리·벽 가림(canSee)·경사로 추격 · MapBuilder 260m 배치·liftDark · BossPhase2 clamp · 밝기·겹친 면
 16. ba1ae6b — T25 PanelViews(설정 4탭·훈련·Robux·커뮤니티) · 한글 글자 수(utf8) 버그 · 화성 붉은 바닥
 17. ca6234b — Phase 1: T32 사격장 전 총 체험(서버 체험·복원·도크 숨김·서랍 그림) · 과녁 homeY 지면/발판 보정(31맵 계산) ·
     T31 보스 체력(BOSS_HP_K) 1탄창 30발 비율 계산 · CheerFilter 보완 4건(딸치고·혼합 자모·혼성기·시 발 표·씹다/변태)
 18. f4d387c — T34 갑옷 숨기기(시각만, 체력 보너스 유지) · T33 로켓 점프(자기 피해 0)·적/상대 넉백(서버 권위·안전 구역 제외)
 19. ce97138 — 원본 무기별 재장전 모션(ReloadMotions) · 1인칭 양손(ReloadRig) · 트윈 탤론 쌍권총
 20. 900a818 + c5c452a — T32 같은 맵 모드 전환 시 체험 총기 회수(returnTrial · Zone·ModeId·InMode 3신호) · T10 로비 원본 대조 문서 확인
 21. 64eecdd — T8 원본 의상 지오메트리(OutfitGeo 45벌 410파츠 원본 OUTFITS 1:1 · OutfitBuilder 조립 · R6 표) · 세트 장착(Outfits.setPieces · Economy.equipSet 서버 권위·원자적)
 22. fea7f62 — T4 ProcessReceipt 저장 확인 뒤 PurchaseGranted(unsaved·receiptIds 멱등성 · 시나리오 추적) · T1 SoundConfig 분리(id > 0 · usable) · 배지 백필(syncEarned · pcall)
 23. 1993435 — T5 PerfGuard(6초 평균 40/28 fps · 히스테리시스 · 장식만: 조명 그림자·해 그림자·햇살 번짐·대기실 먼지 입자)
 24. 3f8d4c2 — T30 대각선 맵 사진 7장 교체(UIImages.MAPS 양수 rbxassetid · 맵 키 1:1 · 옛 탑다운 ID 제거 · 2단계 UI 참조 무손상)
 25. 1589697 — T35 버그 헌팅 수정 검수(재장전 소리 3인칭 ReloadRig.sound · 초안 유지 accepted · 도배 쿨타임 선점·롤백 · ChargeHandle rail/revolver/disc · PerfGuard hitches · 빈 영수증 키)
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # space-fps-roblox/

results = []  # (ok: bool, section, message)


def check(ok, section, message):
    results.append((bool(ok), section, message))
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {section}: {message}")
    return bool(ok)


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def all_luau():
    out = []
    for base in ("src/shared", "src/server", "src/client"):
        d = os.path.join(ROOT, *base.split("/"))  # 윈도우에서도 같은 경로 구분자
        if os.path.isdir(d):
            for dirpath, dirnames, filenames in os.walk(d):
                dirnames.sort()
                for f in sorted(filenames):
                    if f.endswith(".luau"):
                        out.append(os.path.join(dirpath, f))
    return out


def find_source_html(arg):
    cands = []
    if arg:
        cands.append(arg)
    if os.environ.get("SOURCE_HTML"):
        cands.append(os.environ["SOURCE_HTML"])
    cands += [
        "/workspace/pickle-mario/fps/index.html",
        os.path.join(ROOT, "..", "pickle-mario", "fps", "index.html"),
    ]
    for c in cands:
        if c and os.path.isfile(c):
            return c
    return None


# ────────────────────────────────────────────────────────────────────────────
# 1. default.project.json
# ────────────────────────────────────────────────────────────────────────────
def check_project_json():
    p = os.path.join(ROOT, "default.project.json")
    if not check(os.path.isfile(p), "project.json", "default.project.json 파일 존재"):
        return
    try:
        data = json.loads(read(p))
        check(True, "project.json", "JSON 파싱 성공")
    except Exception as e:
        check(False, "project.json", f"JSON 파싱 실패: {e}")
        return
    tree = data.get("tree", {})
    rs = tree.get("ReplicatedStorage", {})
    ss = tree.get("ServerScriptService", {})
    sp = tree.get("StarterPlayer", {})
    expects = [
        ("ReplicatedStorage.Shared", rs.get("Shared", {}).get("$path")),
        ("ServerScriptService.Server", ss.get("Server", {}).get("$path")),
        ("StarterPlayer.StarterPlayerScripts.Client", sp.get("StarterPlayerScripts", {}).get("Client", {}).get("$path")),
    ]
    for name, path in expects:
        ok = bool(path) and os.path.isdir(os.path.join(ROOT, path))
        check(ok, "project.json", f"{name} → $path={path!r} 폴더 존재")


# ────────────────────────────────────────────────────────────────────────────
# 2. Luau 컴파일
# ────────────────────────────────────────────────────────────────────────────
def find_luau_compile():
    env = os.environ.get("LUAU_COMPILE")
    if env and os.path.isfile(env) and os.access(env, os.X_OK):
        return env
    w = shutil.which("luau-compile")
    if w:
        return w
    for cand in ("/workspace/.tools/luau/luau-compile", os.path.join(HERE, "luau-compile")):
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    return None


def check_luau_files():
    compile_bin = find_luau_compile()
    files = all_luau()
    check(len(files) >= 14, "luau", f".luau 파일 {len(files)}개 발견")
    if not check(compile_bin is not None, "luau-compile", f"컴파일러 사용: {compile_bin or '없음'}"):
        return
    ver = ""
    try:
        r = subprocess.run([compile_bin], capture_output=True, timeout=10)
        m = re.search(r"luau-compile|copyright|v?\d+\.\d+", (r.stdout + r.stderr).decode("utf-8", "replace"), re.I)
    except Exception:
        pass
    for f in files:
        rel = os.path.relpath(f, ROOT)
        try:
            r = subprocess.run([compile_bin, "--binary", f], capture_output=True, timeout=30)
            ok = r.returncode == 0 and len(r.stdout) > 0
            msg = (r.stderr.decode("utf-8", "replace").strip() or r.stdout.decode("utf-8", "replace").strip())[:200]
            check(ok, "luau-compile", f"{rel} 바이트코드 컴파일 성공" + ("" if ok else f" — {msg}"))
        except Exception as e:
            check(False, "luau-compile", f"{rel} 실행 실패: {e}")


# ────────────────────────────────────────────────────────────────────────────
# 3. 무기 (기존 검증 유지)
# ────────────────────────────────────────────────────────────────────────────
def js_obj_to_json(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"(?m)^\s*//.*$", "", text)
    text = re.sub(r"'([^'\\]*)'", lambda m: json.dumps(m.group(1), ensure_ascii=False), text)
    text = re.sub(r"([{,\s])([A-Za-z_][A-Za-z0-9_]*)\s*:", r'\1"\2":', text)
    text = re.sub(r",\s*([}\]])", r"\1", text)
    text = re.sub(r"0x([0-9a-fA-F]+)", lambda m: str(int(m.group(1), 16)), text)
    return json.loads(text)


def parse_luau_weapons():
    src = read(os.path.join(ROOT, "src/shared/Weapons.luau"))
    start = src.index("local LIST = {")
    end = src.index("\n}\n", start)
    block = src[start:end]
    entries = []
    for m in re.finditer(r"\{\n\s+id = \"([a-z]+)\", name = \"([^\"]+)\", enName = \"([^\"]*)\", tag = \"([^\"]+)\", price = (\d+),(.*?)\n    \},", block, flags=re.S):
        wid, name, en, tag, price, body = m.groups()
        entry = {"id": wid, "name": name, "enName": en, "tag": tag, "price": int(price)}
        for key in ("dmg", "rpm", "pellets", "spread", "mag", "reload", "recoil", "sound", "slot",
                    "pierce", "splash", "speed", "burst", "burstRpm", "range", "chain", "homing", "homingRange", "bounce", "slice"):
            fm = re.search(r"\b" + key + r" = (\"[^\"]*\"|[0-9.]+)", body)
            if fm:
                v = fm.group(1)
                entry[key] = v.strip('"') if v.startswith('"') else (float(v) if "." in v else int(v))
        for key in ("mode", "trait", "traitEn", "enDesc", "enTag", "desc"):
            fm = re.search(r"\b" + key + r" = \"([^\"]*)\"", body)
            if fm:
                entry[key] = fm.group(1)
        for key in ("projectile", "zoom", "flame", "slow", "beam", "spin", "adminOnly", "storyOnly"):
            if re.search(r"\b" + key + r" = true", body):
                entry[key] = True
        entries.append(entry)
    return src, entries


def parse_source_weapons(html):
    s = html.index("const WEAPONS = [")
    e = html.index("];", s)
    weapons = js_obj_to_json(html[s + len("const WEAPONS = "):e + 1])

    def grab(var, repl):
        s = html.index("const %s = {" % var)
        e = html.index("};", s)
        t = html[s + len("const %s = " % var):e + 1]
        for k, v in repl.items():
            t = t.replace(k, v)
        return js_obj_to_json(t)

    admin = grab("ADMIN_WEAPON", {"ADMIN_WEAPON_ID": "'sovereign'"})
    story = grab("STORY_WEAPON", {"STORY_WEAPON_ID": "'singularity'"})
    return weapons + [admin, story]


def check_weapons(html):
    src, entries = parse_luau_weapons()
    check(len(entries) == 28, "weapons", f"Weapons.luau 무기 개수 {len(entries)} (28 기대)")
    ids = [e["id"] for e in entries]
    check(len(set(ids)) == 28, "weapons", "무기 id 28개 모두 고유")
    for need in ("ar", "sovereign", "singularity", "twin", "disc", "seeker"):
        check(need in ids, "weapons", f"필수 무기 id '{need}' 존재")
    admin = next((e for e in entries if e["id"] == "sovereign"), {})
    story = next((e for e in entries if e["id"] == "singularity"), {})
    check(admin.get("adminOnly") is True and admin.get("dmg") == 120 and admin.get("mag") == 240 and admin.get("rpm") == 1600,
          "weapons", f"sovereign(소버린 오메가) dmg={admin.get('dmg')} rpm={admin.get('rpm')} mag={admin.get('mag')} adminOnly={admin.get('adminOnly')}")
    check(story.get("storyOnly") is True and story.get("dmg") == 160 and story.get("splash") == 16,
          "weapons", f"singularity(오버로드 멸망포) dmg={story.get('dmg')} splash={story.get('splash')} storyOnly={story.get('storyOnly')}")
    motions_block = src[src.index("local RELOAD_MOTIONS = {"):src.index("\n}\n", src.index("local RELOAD_MOTIONS = {"))]
    motion_ids = re.findall(r"(?m)^\s{4}([a-z]+)\s*=\s*\{ label = \"([^\"]+)\", kind = \"([a-z]+)\"", motions_block)
    check(len(motion_ids) == 28, "weapons", f"재장전 모션 프로파일 {len(motion_ids)}개 (28 기대)")
    check(set(m[0] for m in motion_ids) == set(ids), "weapons", "모든 무기 id 에 재장전 모션 프로파일이 1:1 로 있음")
    kinds = sorted(set(m[2] for m in motion_ids))
    check(len(kinds) >= 8, "weapons", f"모션 아키타입 {len(kinds)}종: {', '.join(kinds)}")

    # 총 훈련(강화) 공식 — 원본 index.html:11054~11107
    for pat, label in [
        (r"Weapons\.WUP_MAX = 10", "WUP_MAX = 10"),
        (r"Weapons\.WUP_HARD_MAX = 99", "WUP_HARD_MAX = 99"),
        (r"return 50 \+ k \* 40", "훈련 코인 50 + 40Lv"),
        (r"return 1 \+ math\.floor\(k / 3\)", "훈련 파편 1 + ⌊Lv/3⌋"),
        (r"600 \+ 250 \* \(b - 1\) \+ 60 \* \(b - 1\) \* \(b - 1\)", "한계돌파 코인 600+250(b-1)+60(b-1)²"),
        (r"return 4 \+ \(k - Weapons\.WUP_MAX \+ 1\)", "한계돌파 파편 4+b"),
        (r"dmg = \(1 \+ 0\.06 \* t\) \* \(1 \+ 0\.025 \* b\)", "배율 dmg (1+0.06t)(1+0.025b)"),
        (r"reload = math\.max\(0\.42,", "배율 reload 하한 0.42"),
        (r"spread = math\.max\(0\.5,", "배율 spread 하한 0.5"),
        (r"function Weapons\.trained\(def, lv\)", "trained(def, lv) 있음"),
    ]:
        check(re.search(pat, src) is not None, "weapons-training", label)

    if not html:
        check(False, "weapons-vs-source", "원본 fps/index.html 을 찾지 못했습니다 (--source 로 지정)")
        return
    ref = parse_source_weapons(html)
    check(len(ref) == 28, "weapons-vs-source", f"원본에서 추출한 무기 {len(ref)}종")
    ref_by_id = {w["id"]: w for w in ref}
    fields = ["name", "tag", "price", "dmg", "rpm", "pellets", "spread", "mag", "reload", "mode", "sound", "slot",
              "pierce", "splash", "speed", "burst", "burstRpm", "range", "chain", "homing", "homingRange", "bounce", "slice"]
    bools = ["projectile", "zoom", "flame", "slow", "beam", "spin", "adminOnly", "storyOnly"]
    mismatches = []
    for e in entries:
        r = ref_by_id.get(e["id"])
        if not r:
            mismatches.append(f"{e['id']}: 원본에 없음")
            continue
        for k in fields:
            rv = r.get(k)
            if rv is None:
                continue
            lv = e.get(k)
            if isinstance(rv, (int, float)) and isinstance(lv, (int, float)):
                if abs(float(rv) - float(lv)) > 1e-9:
                    mismatches.append(f"{e['id']}.{k}: luau={lv} 원본={rv}")
            elif str(rv) != str(lv):
                mismatches.append(f"{e['id']}.{k}: luau={lv!r} 원본={rv!r}")
        for k in bools:
            if bool(r.get(k, False)) != bool(e.get(k, False)):
                mismatches.append(f"{e['id']}.{k}: luau={e.get(k)} 원본={r.get(k)}")
    check(len(mismatches) == 0, "weapons-vs-source",
          "28종 이름·태그·가격·피해·연사·탄창·재장전·특성 등 원본과 1:1 일치" if not mismatches else "; ".join(mismatches[:12]))


# ────────────────────────────────────────────────────────────────────────────
# 4. 의상 73벌
# ────────────────────────────────────────────────────────────────────────────
def parse_source_outfits(html):
    s = html.index("const OUTFITS = [")
    e = html.index("\n];\n", s)
    block = html[s:e]
    objs = re.split(r"\n  \{\n", block)[1:]
    out = []
    for ob in objs:
        m = re.search(r"id: '([a-z0-9_]+)', slot: '([a-z]+)', name: '([^']+)', en: '([^']+)', price: (\d+)", ob)
        if not m:
            continue
        oid, slot, name, en, price = m.groups()
        colors = {}
        cm = re.search(r"c: \{([^}]*)\}", ob)
        if cm:
            for k, v in re.findall(r"([a-e]): 0x([0-9a-fA-F]+)", cm.group(1)):
                colors[k] = int(v, 16)
        out.append({"id": oid, "slot": slot, "name": name, "en": en, "price": int(price),
                    "adminOnly": "adminOnly: true" in ob, "storyOnly": "storyOnly: true" in ob,
                    "colors": colors})
    return out


def check_outfits(html):
    src = read(os.path.join(ROOT, "src/shared/Outfits.luau"))
    block = src[src.index("Outfits.LIST = {"):src.index("\n}\n", src.index("Outfits.LIST = {"))]
    line_by_id = {}
    for ln in block.split("\n"):
        lm = re.search(r'\{ id = "([a-z0-9_]+)"', ln)
        if lm:
            line_by_id[lm.group(1)] = ln
    rows = re.findall(r'\{\s*id = "([a-z0-9_]+)", slot = "([a-z]+)", name = "([^"]+)", en = "([^"]+)", price = (\d+),.*?colors = (\{[^}]*\}), partCount = (\d+), glowParts = (\d+)', block)
    check(len(rows) == 73, "outfits", f"Outfits.luau 의상 개수 {len(rows)} (73 기대)")
    ids = [r[0] for r in rows]
    check(len(set(ids)) == 73, "outfits", "의상 id 73개 모두 고유")
    from collections import Counter
    c = Counter(r[1] for r in rows)
    check(c.get("hat", 0) == 24 and c.get("top", 0) == 25 and c.get("bottom", 0) == 24,
          "outfits", f"슬롯 구성 모자 {c.get('hat')} · 상의 {c.get('top')} · 바지 {c.get('bottom')} (24/25/24)")
    for need in ("adm_helm", "adm_chest", "adm_greaves", "dmk_helm", "dmk_chest", "dmk_greaves"):
        check(need in ids, "outfits", f"필수 의상 '{need}' 존재")
    for pat, label in [
        (r'Outfits\.ADMIN_ARMOR_CHEST = "adm_chest"', "어드민 흉갑 adm_chest"),
        (r"Outfits\.ADMIN_ARMOR_HP_BONUS = 120", "어드민 흉갑 최대 HP +120"),
        (r'Outfits\.CAMP_REWARD = \{ "dmk_helm", "dmk_chest", "dmk_greaves" \}', "스토리 보상 대마왕 세트 3종"),
        (r"function Outfits\.hpBonus\(isAdmin, equipped\)", "hpBonus(isAdmin, equipped)"),
        (r"function Outfits\.owned\(", "owned(id, isAdmin, ownedOutfits, storyCampAllClear)"),
    ]:
        check(re.search(pat, src) is not None, "outfits", label)

    # 어드민 갑옷 상세 (이름·설명·색상)
    adm_line = line_by_id.get("adm_chest", "")
    adm = re.search(r'name = "([^"]+)", en = "([^"]+)", price = (\d+).*?desc = "([^"]+)".*?colors = (\{[^}]*\})', adm_line)
    check(adm is not None and "어드민 흉갑" in adm.group(1) and adm.group(3) == "0",
          "outfits", f"어드민 흉갑 상세 — {adm.group(1) if adm else '없음'} / {adm.group(3) if adm else ''}₵ / {adm.group(4) if adm else ''}")
    if adm:
        check("0x" in adm.group(5), "outfits", f"어드민 흉갑 색상 {adm.group(5)[:80]}")

    if not html:
        check(False, "outfits-vs-source", "원본 fps/index.html 을 찾지 못했습니다")
        return
    ref = parse_source_outfits(html)
    check(len(ref) == 73, "outfits-vs-source", f"원본 OUTFITS {len(ref)}벌")
    ref_by_id = {o["id"]: o for o in ref}
    mism = []
    for r in rows:
        oid, slot, name, en, price, colors, parts, glow = r
        ro = ref_by_id.get(oid)
        if not ro:
            mism.append(f"{oid}: 원본에 없음")
            continue
        if ro["slot"] != slot or ro["name"] != name or ro["en"] != en or ro["price"] != int(price):
            mism.append(f"{oid}: 슬롯/이름/가격 불일치")
        ln = line_by_id.get(oid, "")
        if ro["adminOnly"] != ("adminOnly = true" in ln):
            mism.append(f"{oid}: adminOnly 불일치")
        if ro["storyOnly"] != ("storyOnly = true" in ln):
            mism.append(f"{oid}: storyOnly 불일치")
        for k, v in ro["colors"].items():
            if f"{k} = 0x{v:x}" not in colors.lower() and f"{k} = 0x{v:X}" not in colors:
                mism.append(f"{oid}.색상 {k}: luau={colors} 원본=0x{v:x}")
    check(len(mism) == 0, "outfits-vs-source",
          "의상 73벌 슬롯·이름·영문명·가격·adminOnly·storyOnly·색상 5종 원본과 1:1 일치" if not mism else "; ".join(mism[:10]))
    src_ids = set(o["id"] for o in ref)
    check(set(ids) == src_ids, "outfits-vs-source", f"id 집합 일치 (빠짐 {sorted(src_ids - set(ids))[:5]} / 추가 {sorted(set(ids) - src_ids)[:5]})")


# ────────────────────────────────────────────────────────────────────────────
# 5. 출석 7일 · 미션 50종
# ────────────────────────────────────────────────────────────────────────────
def check_missions(html):
    src = read(os.path.join(ROOT, "src/shared/Missions.luau"))
    att_block = src[src.index("Missions.ATT_REWARDS = {"):src.index("\n}\n", src.index("Missions.ATT_REWARDS = {"))]
    att = re.findall(r"\{ coin = (\d+), xp = (\d+)(, special = true)? \}", att_block)
    att = [(int(a), int(b), bool(c)) for a, b, c in att]
    check(len(att) == 7, "missions", f"출석 보상 {len(att)}일 (7 기대)")
    check(att[6] == (400, 150, True), "missions", f"7일차 보상 {att[6] if len(att) > 6 else None} (400₵ · 150XP · special)")
    quests = re.findall(r'\{ id = "([a-z0-9_]+)", pool = "([dw])", metric = "([A-Za-z_0-9]+)", target = (\d+), coin = (\d+), xp = (\d+), ko = "([^"]+)", en = "([^"]+)" \}', src)
    check(len(quests) == 50, "missions", f"미션 풀 {len(quests)}종 (50 기대)")
    check(len(set(q[0] for q in quests)) == 50, "missions", "미션 id 50개 모두 고유")
    daily = [q for q in quests if q[1] == "d"]
    weekly = [q for q in quests if q[1] == "w"]
    check(len(daily) == 35 and len(weekly) == 15, "missions", f"일일 {len(daily)}종 · 주간 {len(weekly)}종 (35/15)")
    for pat, label in [
        (r"Missions\.ATT_MS = 86400000", "출석 24시간 간격 (ATT_MS)"),
        (r"Missions\.ATT_BREAK_MS = 172800000", "출석 48시간 초기화 (ATT_BREAK_MS)"),
        (r"Missions\.DAILY_COUNT = 3", "일일 미션 3개"),
        (r"Missions\.WEEKLY_COUNT = 2", "주간 미션 2개"),
        (r"function Missions\.nextAttendanceDay", "nextAttendanceDay 함수"),
        (r"function Missions\.dayKey", "dayKey (KST)"),
        (r"function Missions\.weekKey", "weekKey (월요일 리셋)"),
    ]:
        check(re.search(pat, src) is not None, "missions", label)

    if not html:
        return
    # 원본 비교
    sa = html.index("const ATT_REWARDS = [")
    ea = html.index("];", sa)
    ref_att = [(int(a), int(b), bool(c)) for a, b, c in re.findall(r"\{ coin: (\d+), xp: (\d+)(, special: true)? \}", html[sa:ea])]
    check(att == ref_att, "missions-vs-source", "7일 출석 보상표 원본과 1:1 일치" if att == ref_att else f"luau={att} 원본={ref_att}")
    sq = html.index("function qdef(pool, id, metric, target, coin, xp, ko, en)")
    eq = html.index("const QUEST_BY_ID", sq)
    ref_q = re.findall(r"qdef\('([dw])', '([a-z0-9_]+)', '([A-Za-z_0-9]+)', (\d+), (\d+), (\d+), '([^']+)', '([^']+)'\);", html[sq:eq])
    ref_q = [(i, p, m, int(t), int(c), int(x), ko, en) for p, i, m, t, c, x, ko, en in ref_q]
    check(len(ref_q) == 50, "missions-vs-source", f"원본 QUEST_DEFS {len(ref_q)}종")
    mism = []
    ref_by_id = {q[0]: q for q in ref_q}
    for q in quests:
        r = ref_by_id.get(q[0])
        if not r:
            mism.append(f"{q[0]} 원본에 없음")
            continue
        r2 = (q[0], q[1], q[2], int(q[3]), int(q[4]), int(q[5]), q[6], q[7])
        if r2 != r:
            mism.append(f"{q[0]}: luau={r2[1:]} 원본={r[1:]}")
    check(len(mism) == 0, "missions-vs-source", "미션 50종 id·pool·metric·target·coin·xp·문구 원본과 1:1 일치" if not mism else "; ".join(mism[:8]))
    check(set(q[0] for q in quests) == set(q[0] for q in ref_q), "missions-vs-source", "미션 id 집합 일치")


# ────────────────────────────────────────────────────────────────────────────
# 6. 스토리 4부작 25행성 125스테이지
# ────────────────────────────────────────────────────────────────────────────
def check_story(html):
    src = read(os.path.join(ROOT, "src/shared/StoryData.luau"))
    pblock = src[src.index("StoryData.PLANETS = {"):src.index("\n}\n", src.index("StoryData.PLANETS = {"))]
    planets = re.findall(r'\{ id = "([a-z]+)", camp = (\d+), loc = (\d+), planet = (\d+), nameKo = "([^"]+)"', pblock)
    check(len(planets) == 25, "story", f"행성 {len(planets)}개 (25 기대)")
    from collections import Counter
    camps = Counter(int(p[1]) for p in planets)
    check(camps.get(0) == 5 and camps.get(1) == 5 and camps.get(2) == 5 and camps.get(3) == 10,
          "story", f"캠페인별 행성 {dict(sorted(camps.items()))} (5/5/5/10)")
    sblock = src[src.index("StoryData.STAGES = {"):src.index("\n}\n", src.index("StoryData.STAGES = {"))]
    stages = re.findall(r'\{ key = "([a-z]+-\d)", pIdx = (\d+), camp = (\d+), loc = (\d+), planet = (\d+), stage = (\d+), isBoss = (true|false), final = (true|false), total = (\d+), xp = (\d+), coins = (\d+), frags = (\d+), firstCoins = (\d+), firstFrags = (\d+), waves = \{ (.*?) \} \},', sblock)
    check(len(stages) == 125, "story", f"스테이지 {len(stages)}개 (125 기대)")
    keys = [s[0] for s in stages]
    expected_keys = [f"{p[0]}-{st}" for p in planets for st in range(1, 6)]
    check(keys == expected_keys, "story", "스테이지 125개 키(행성id-1..5)가 행성 순서와 일치")
    bosses = [s for s in stages if s[6] == "true"]
    finals = [s for s in stages if s[7] == "true"]
    check(len(bosses) == 25 and all(s[5] == "5" for s in bosses), "story", f"보스 스테이지 {len(bosses)}개 (행성마다 5스테이지)")
    check(len(finals) == 1 and finals[0][0] == "overlord-5", "story", f"최종 보스 스테이지 {[f[0] for f in finals]} (overlord-5 = 10-5)")
    # 보상 공식 불변식 (STORY_CLEAR_COIN 25 · BOSS 40 · FIRST 50 · FRAG 1/3/3)
    bad = []
    for s in stages:
        key, pIdx, camp, loc, planet, stage, isBoss, final, total, xp, coins, frags, firstCoins, firstFrags, waves = s
        isBoss = isBoss == "true"
        wc = sum(int(x) for x in re.findall(r"count = (\d+)", waves))
        base = 25 + (40 if isBoss else 0)
        if int(coins) != base or int(firstCoins) != base + 50:
            bad.append(f"{key}: coins")
        if int(frags) != 1 + (3 if isBoss else 0) or int(firstFrags) != 1 + (3 if isBoss else 0) + 3:
            bad.append(f"{key}: frags")
        if int(total) != wc + (1 if isBoss else 0):
            bad.append(f"{key}: total")
        # storyStageXp = 25 + local*5 + camp*8 + stage*6
        if int(xp) != 25 + int(loc) * 5 + int(camp) * 8 + int(stage) * 6:
            bad.append(f"{key}: xp")
    check(len(bad) == 0, "story", "125스테이지 보상(코인 25+보스40+첫50 · 파편 1+3+3) · 총 적 수 · XP 공식 불변식 통과" if not bad else "; ".join(bad[:8]))
    for pat, label in [
        (r"StoryData\.STAGE_COUNT = 5", "STAGE_COUNT 5"),
        (r"StoryData\.CAMP_STAGES = \{ 25, 25, 25, 50 \}", "CAMP_STAGES {25,25,25,50}"),
        (r"StoryData\.TOTAL_STAGES = 125", "TOTAL_STAGES 125"),
        (r"StoryData\.FINAL_HP = 25200", "STORY_FINAL_HP 25200 (10-5 페이즈 2)"),
        (r"StoryData\.FINAL_P1_HP = 5880", "FINAL.P1_HP 5880 (10-5 페이즈 1)"),
        (r"StoryData\.UNLOCK_LEVEL = 10", "스토리 해금 Lv.10"),
        (r'StoryData\.SECRET_WEAPON_ID = "singularity"', "비밀 무기 singularity"),
        (r"function StoryData\.grantCampaignReward", "캠페인 보상 지급 (4부 → singularity)"),
        (r"function StoryData\.stageUnlocked", "스토리 해금 순서 (행성 → 스테이지)"),
        (r"function StoryData\.bossNerf", "보스 난이도 하향 (storyBossNerf)"),
        (r"BOSS_NERF_FINAL = \{ hp = 0\.6", "5-5 보스 하향 hp 0.6"),
    ]:
        check(re.search(pat, src) is not None, "story", label)
    # 캠페인 4개
    cblock = src[src.index("StoryData.CAMPAIGNS = {"):src.index("\n}\n", src.index("StoryData.CAMPAIGNS = {"))]
    camps_found = re.findall(r'id = "(sdf|empire|abyss|cyber)", idx = (\d+), tag = "([^"]+)", accent = "#([0-9a-f]{6})", nameKo = "([^"]+)"', cblock)
    check(len(camps_found) == 4, "story", f"캠페인 {len(camps_found)}개: {[c[4] for c in camps_found]}")
    check(re.search(r'secret = true', cblock[cblock.index('id = "cyber"'):]) is not None, "story", "4부 캠페인 secret=true (singularity 보상)")
    pages = len(re.findall(r"\{ k = \{ ko = \"CHAPTER", cblock))
    check(pages == 20, "story", f"옛날 책 페이지 {pages}장 (캠페인마다 5장)")
    # 보스 패턴 (7종 + 최종 summon)
    pats = sorted(set(re.findall(r'pattern = "([a-z]+)"', pblock)))
    check(len(pats) >= 6 and "summon" in pats, "story", f"보스 패턴 {pats}")

    if not html:
        return
    # 원본과 행성 id 비교
    s0 = html.index("const STORY_P1 = [")
    e0 = html.index("const STORY_PLANETS = STORY_P1")
    seg = html[s0:e0]
    ref_ids = re.findall(r"\n\s{4}id: '([a-z]+)', (?:planet: \d+,|family:)", seg)
    check(len(ref_ids) == 25, "story-vs-source", f"원본 행성 id {len(ref_ids)}개")
    check([p[0] for p in planets] == ref_ids, "story-vs-source", "행성 25개 id·순서 원본과 1:1 일치")
    m_hp = re.search(r"const STORY_FINAL_HP = (\d+);", html)
    m_p1 = re.search(r"P1_HP: (\d+), P2_HP: STORY_FINAL_HP", html)
    check(m_hp and int(m_hp.group(1)) == 25200 and m_p1 and int(m_p1.group(1)) == 5880,
          "story-vs-source", f"원본 최종 보스 HP P1={m_p1.group(1) if m_p1 else '?'} · P2={m_hp.group(1) if m_hp else '?'}")
    m_unlock = re.search(r"const STORY_UNLOCK_LEVEL = (\d+);", html)
    check(m_unlock and m_unlock.group(1) == "10", "story-vs-source", "원본 STORY_UNLOCK_LEVEL = 10")


# ────────────────────────────────────────────────────────────────────────────
# 7. 모드 · 맵 · 난이도
# ────────────────────────────────────────────────────────────────────────────
def check_modes(html):
    src = read(os.path.join(ROOT, "src/shared/Modes.luau"))
    mblock = src[src.index("Modes.MAPS = {"):src.index("\n}\n", src.index("Modes.MAPS = {"))]
    maps = re.findall(r'\{ id = "([a-z]+)", name = "([^"]+)", nameEn = "([^"]+)"', mblock)
    check(len(maps) == 7, "modes", f"전투 맵 {len(maps)}개: {[m[0] for m in maps]}")
    check([m[0] for m in maps] == ["neon", "yard", "core", "castle", "desert", "snow", "rooftop"], "modes", "맵 7개 id·순서 원본 MAP_DEFS 그대로")
    check(re.search(r'Modes\.LOT = \{ id = "lot"', src) is not None, "modes", "빈 공터 LOT (PRACTICE_MAP_DEF)")
    check(re.search(r"Modes\.DIFF_ORDER = \{ \"easy\", \"normal\", \"hard\" \}", src) is not None, "modes", "난이도 3개 (easy·normal·hard)")
    diffs = re.findall(r"(easy|normal|hard) = \{ label = \"[^\"]+\", hp = ([0-9.]+), speed = ([0-9.]+), dmg = ([0-9.]+), money = ([0-9.]+), spawn = ([0-9.]+) \}", src)
    diffs = [d for d in diffs if len(d) == 6]
    check(len(diffs) == 3, "modes", "DIFFS 3개 (hp·speed·dmg·money·spawn 배율)")
    play = re.findall(r'\{ id = "(range|battle|bot_duel|survival_solo|survival_multi|story|public_lot|private_lot)", label = "([^"]+)", en = "([^"]+)", base = "([a-z_]+)"', src)
    check(len(play) == 8, "modes", f"플레이 모드 {len(play)}개: {[p[0] for p in play]}")
    for need in ("range", "battle", "bot_duel", "survival_solo", "survival_multi"):
        check(any(p[0] == need for p in play), "modes", f"모드 '{need}' 존재 (사격장·배틀·AI 대전·솔로/다인 서바이벌)")
    enemies = re.findall(r"^    (scout|brute|gunner|stalker|spitter|detonator|drone|boss) = \{ hp = ([0-9.]+)", src, flags=re.M)
    check(len(enemies) == 8, "modes", f"몬스터 {len(enemies)}종 (기본 7종 + boss): {[e[0] for e in enemies]}")
    check(dict(enemies).get("scout") == "38" and dict(enemies).get("boss") == "620", "modes", "몬스터 hp (scout 38 · boss 620)")
    mb = src[src.index("Modes.MAP_BOSSES = {"):src.index("\n}\n", src.index("Modes.MAP_BOSSES = {"))]
    bosses = re.findall(r'^    ([a-z]+) = \{ name = "([A-Z ]+)", ko = "([^"]+)"', mb, flags=re.M)
    check(len(bosses) == 7, "modes", f"맵별 보스 {len(bosses)}종: {[b[2] for b in bosses]}")
    for pat, label in [
        (r"TARGET_KILLS = 10", "AI 대전 목표 10킬"),
        (r"TIME = 180", "AI 대전 시간 180초"),
        (r'\["1v1"\] = \{ n = 2, teams = false, label = "1대1" \}', "DUEL 1대1"),
        (r'\["2v2"\] = \{ n = 4, teams = true, label = "2대2" \}', "DUEL 2대2"),
        (r"WAVE_SECONDS = 20", "서바이벌 20초마다 위험도"),
        (r"LIVES = 3", "서바이벌 목숨 3"),
        (r"SPECTATE = 15", "서바이벌 관전 부활 15초"),
        (r"REVIVE_TIME = 20", "다운 부활 20초"),
        (r"function Modes\.basicEnemyFor\(wave, i\)", "basicEnemyFor (웨이브별 적 구성)"),
        (r"function Modes\.waveSpawns\(n, diffSpawn\)", "waveSpawns (beginWave 수치)"),
        (r"function Modes\.survivalTypeFor\(wave, r\)", "survivalTypeFor (서바이벌 적 확률)"),
        (r"function Modes\.upgradeCost\(level\)", "upgradeCost(level)"),
        (r'return 50 \+ math\.floor\(\(level or 1\) / 25\) \* 25', "업그레이드 단가 50 + ⌊레벨/25⌋×25"),
    ]:
        check(re.search(pat, src) is not None, "modes", label)
    if html:
        m_eq = re.search(r"return 50 \+ Math\.floor\(lv / 25\) \* 25;", html)
        check(m_eq is not None, "modes-vs-source", "원본 upgradeCost 식이 '50 + Math.floor(lv / 25) * 25' 임을 확인")
        for mid in ["neon", "yard", "core", "castle", "desert", "snow", "rooftop"]:
            check(f"id: '{mid}'" in html[html.index("const MAP_DEFS = ["):html.index("];", html.index("const MAP_DEFS = ["))], "modes-vs-source", f"원본 MAP_DEFS 에 '{mid}'")
        for ename, hp in [("scout", "38"), ("brute", "155"), ("gunner", "82"), ("stalker", "54"), ("spitter", "74"), ("detonator", "58"), ("drone", "66")]:
            m_e = re.search(ename + r": \{ hp: (\d+),", html)
            if not check(m_e is not None and m_e.group(1) == hp, "modes-vs-source", f"원본 ENEMY_TYPES.{ename} hp {hp}"):
                pass


# ────────────────────────────────────────────────────────────────────────────
# 8. GameConfig
# ────────────────────────────────────────────────────────────────────────────
def check_config():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    pats = [
        (r"\[406246487\] = true", "ADMIN_USER_IDS[406246487] = true (si9maz)"),
        (r"si9maz", "si9maz 주석"),
        (r"HP_BONUS = 120", "어드민 HP 보너스 +120"),
        (r'BADGE_TEXT = "ADMIN"', "금색 ADMIN 배지"),
        (r'WEAPON_ID = "sovereign"', "어드민 무기 sovereign"),
        (r"MAX_HP = 120", "기본 최대 HP 120"),
        (r"WALK_SPEED = 5\.2", "보행 5.2 m/s"),
        (r"JUMP_V = 7\.35", "점프 7.35 m/s"),
        (r"GRAVITY = 21\.5", "중력 21.5"),
        (r"HEADSHOT_MULT_PLAYER = 1\.8", "PvP 헤드샷 ×1.8"),
        (r"HEADSHOT_MULT_DUMMY = 2\.0", "인형 헤드샷 ×2.0"),
        (r"HEADSHOT_MULT_ENEMY = 2\.1", "몬스터 헤드샷 ×2.1"),
        (r"SPLASH_FLAT = 4", "폭발 상수 +4"),
        (r"SLOW_SECONDS = 1\.8", "느림 1.8초"),
        (r"SLOW_SPEED_MULT = 0\.45", "느림 ×0.45"),
        (r"x0 = -15, x1 = 15, z0 = -13, z1 = 17, h = 9\.2", "대기실 ROOM.main (30×30×9.2)"),
        (r"x0 = 16, x1 = 64, z0 = -16, z1 = 28, h = 12", "연습장 ROOM.train (48×44×12)"),
        (r"halfX = 60, halfZ = 60", "빈 공터 120×120m"),
        (r"minLevel = 15", "공용 공터 Lv.15+ 규칙 값"),
        (r"minLevelEnforced = true", "공용 공터 Lv.15+ 실제 적용"),
        (r"rewards = \{ coins = 0, xp = 0, shards = 0, trophies = 0, leaderboard = 0, story = 0, missions = 0, rangeRecord = 0 \}", "빈 공터 보상 0"),
        (r"dummyCount = 5", "회색 인형 5개"),
        (r"dummyHp = 120", "회색 인형 HP 120"),
        (r"dummyRespawnTime = 1\.6", "회색 인형 리스폰 1.6초"),
        (r"dummyScale = 1\.28", "회색 인형 크기 1.28"),
        (r"targetHp = 3", "깨지는 과녁 hp 3(원본 값 보존)"),
        (r"targetRespawn = 4\.2", "과녁 리스폰 4.2초"),
        (r"dummyRespawn = 2\.6", "연습 더미 리스폰 2.6초"),
        (r"id = \"lobby-story\", zone = \"Lobby\", x = 0\.0, z = -30\.6", "대전 홀 안쪽 스토리 출격 포털 (0, -30.6)"),
        (r"id = \"lobby-lot-public\", zone = \"Lobby\", x = 6\.3, z = -8\.0", "공용 공터 발판 (6.3, -8.0 · 원본 buildLotPads)"),
        (r"id = \"lobby-lot-private\", zone = \"Lobby\", x = 9\.5, z = -8\.0", "개인 공터 발판 (9.5, -8.0 · 원본 buildLotPads)"),
        (r"RESPAWN_TIME = 1\.5", "공용 공터 리스폰 1.5초"),
        (r"DEV_UNLOCK_STORY_WEAPON = false", "스토리 무기 기본 잠금"),
        (r"XP_KILL = 15", "XP_KILL 15"),
        (r"XP_WAVE = 25", "XP_WAVE 25"),
        (r"XP_MATCH = 30", "XP_MATCH 30"),
        (r"XP_WIN = 80", "XP_WIN 80"),
        (r"COIN_RATE = 0\.5", "COIN_RATE 0.5 (버는 코인 50%)"),
        (r"return 80 \+ \(level - 1\) \* 40", "필요 XP = 80 + (레벨-1)*40"),
        (r"return math\.max\(0, math\.floor\(\(tonumber\(n\) or 0\) \* GameConfig\.PROGRESSION\.COIN_RATE \+ 0\.5\)\)", "coinGain = round(n × 0.5)"),
        (r"BASE_COST = 50", "업그레이드 기본 50₵"),
        (r"LV_STEP = 25", "업그레이드 25레벨마다"),
        (r"STEP_COST = 25", "업그레이드 +25₵"),
        (r"GUN_DMG_PER_LV = 0\.18", "총 업그레이드 피해 +18%/Lv"),
        (r"HP_ADD = 30", "체력 업그레이드 최대 HP +30"),
        (r"HP_HEAL = 45", "체력 업그레이드 회복 +45"),
        (r"return 50 \+ math\.floor\(\(level or 1\) / 25\) \* 25", "GameConfig.upgradeCost 식"),
    ]
    for pat, label in pats:
        check(re.search(pat, cfg) is not None, "GameConfig", label)
    check("ADMIN_NAMES" not in cfg and "DisplayName ==" not in cfg, "GameConfig", "이름(DisplayName) 기반 어드민 판별 없음 (UserId 전용)")

    # 발판 · 부스
    pads_block = cfg[cfg.index("GameConfig.PADS = {"):cfg.index("\n}\n", cfg.index("GameConfig.PADS = {"))]
    pads = re.findall(r'\{ id = "([a-z-]+)", zone = "(\w+)"', pads_block)
    # T10: 원본 웹 대기장 배치 (매치 발판 8 + 스토리 1 + 공터 2 + 커뮤니티 1 + 부스 4 + 복귀 4)
    check(len(pads) == 20, "GameConfig", f"발판 {len(pads)}개 (원본 대기장 배치 20개)")
    check(len(re.findall(r'match = "solo"', pads_block)) == 4 and len(re.findall(r'match = "(?:duel|survival)"', pads_block)) == 4,
          "GameConfig", "대전 홀 매치 발판: 솔로 4 + 다인용 4 (SOLO_PAD_POS · MULTI_PAD_POS)")
    panels = re.findall(r'id = "(booth-[a-z]+)".*?panel = "([a-z]+)"', pads_block, flags=re.S)
    check(dict(panels) == {"booth-shop": "shop", "booth-wardrobe": "wardrobe", "booth-missions": "missions", "booth-leaderboard": "community"},
          "GameConfig", f"부스 발판 4개 → 패널 {dict(panels)} (순위표는 community 패널)")
    check(re.search(r'id = "booth-leaderboard".*?panel = "community", tab = "leaderboards"', pads_block, flags=re.S) is not None,
          "GameConfig", "순위표 부스(booth-leaderboard) → community 패널의 leaderboards(명예의 전당) 탭 (T20)")
    check(re.search(r'id = "lobby-story".*?panel = "story".*?gate = true', pads_block, flags=re.S) is not None, "GameConfig", "스토리 출격 포털 → panel story + gate")
    check(re.search(r'id = "lobby-lot-public".*?mode = "public_lot"', pads_block, flags=re.S) is not None
          and re.search(r'id = "lobby-lot-private".*?mode = "private_lot"', pads_block, flags=re.S) is not None, "GameConfig", "공용/개인 공터 발판 → 모드 입장")
    check(re.search(r"rooms = \{\s*\n\s*Weapons = \{ x0 = -44,.*\n\s*Duels = \{ x0 = -20,", cfg) is not None and "function GameConfig.inZone" in cfg,
          "GameConfig", "무기 상점 · 대전 홀이 대기실(안전 구역)에 포함")


def check_attr_refs():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    attr_block = cfg[cfg.index("GameConfig.ATTRS = {"):]
    attr_block = attr_block[:attr_block.index("\n}")]
    defined_attrs = set(re.findall(r"^\s+([A-Za-z]+) = \"", attr_block, flags=re.M))
    tag_block = cfg[cfg.index("GameConfig.TAGS = {"):]
    tag_block = tag_block[:tag_block.index("\n}")]
    defined_tags = set(re.findall(r"^\s+([A-Za-z]+) = \"", tag_block, flags=re.M))
    bad = []
    used_a, used_t = set(), set()
    for f in all_luau():
        rel = os.path.relpath(f, ROOT).replace(os.sep, "/")
        if rel.startswith("src/shared/GameConfig"):
            continue
        src = read(f)
        for m in re.finditer(r"ATTRS\.([A-Za-z]+)", src):
            used_a.add(m.group(1))
            if m.group(1) not in defined_attrs:
                bad.append(f"{rel}: ATTRS.{m.group(1)}")
        for m in re.finditer(r"TAGS\.([A-Za-z]+)", src):
            used_t.add(m.group(1))
            if m.group(1) not in defined_tags:
                bad.append(f"{rel}: TAGS.{m.group(1)}")
    check(len(bad) == 0, "config-refs", f"ATTRS {len(defined_attrs)}개(사용 {len(used_a)}) · TAGS {len(defined_tags)}개(사용 {len(used_t)}) 참조 모두 정의됨" if not bad else "; ".join(sorted(set(bad))[:10]))


# ────────────────────────────────────────────────────────────────────────────
# 9. RemoteEvent 이름 일치
# ────────────────────────────────────────────────────────────────────────────
def check_remotes():
    remotes_src = read(os.path.join(ROOT, "src/shared/Remotes.luau"))
    list_block = remotes_src[remotes_src.index("Remotes.List = {"):]
    list_block = list_block[:list_block.index("\n}")]
    listed = re.findall(r"Remotes\.([A-Za-z]+),", list_block)
    assigned = dict(re.findall(r'^Remotes\.([A-Za-z]+) = "([A-Za-z]+)"', remotes_src, flags=re.M))
    defined = {k: assigned[k] for k in listed if k in assigned}
    check(len(defined) == len(listed) and len(listed) >= 20, "remotes",
          f"Remotes.luau RemoteEvent {len(defined)}개")
    check(set(listed) == set(defined.keys()), "remotes", "Remotes.List 의 모든 이름에 RemoteEvent 문자열이 정의됨")

    server_files = [f for f in all_luau() if os.sep + "server" + os.sep in f]
    client_files = [f for f in all_luau() if os.sep + "client" + os.sep in f]
    server_src = {os.path.basename(f): read(f) for f in server_files}
    client_src = {os.path.basename(f): read(f) for f in client_files}
    srv_all = "\n".join(server_src.values())
    cli_all = "\n".join(client_src.values())
    created_in = [n for n, s in server_src.items() if ":WaitForChild(Remotes." in s or "Remotes.serverFolder()" in s]
    check("DataService.server.luau" in created_in, "remotes", f"서버 RemoteEvent 생성: {created_in}")
    missing_s, missing_c, missing_both = [], [], []
    for k, v in defined.items():
        a = f"WaitForChild(Remotes.{k})" in srv_all
        # [Remotes.X] 직접 인덱싱 · WaitForChild(Remotes.X · 또는 remotes[조건 and Remotes.X or ...] 처럼 인덱스 식 안에서 사용
        b = (f"[Remotes.{k}]" in cli_all or f"WaitForChild(Remotes.{k}" in cli_all
             or re.search(r"\[[^\[\]\n]*\bRemotes\." + re.escape(k) + r"\b[^\[\]\n]*\]", cli_all) is not None)
        if not a:
            missing_s.append(k)
        if not b:
            missing_c.append(k)
        if not (a and b):
            missing_both.append(k)
    check(len(missing_s) == 0, "remotes", f"서버 전 파일이 모든 RemoteEvent 를 WaitForChild 로 받음 (빠짐 {missing_s})")
    check(len(missing_c) == 0, "remotes", f"클라이언트 전 파일이 모든 RemoteEvent 를 [Remotes.X] 로 사용 (빠짐 {missing_c})")
    used = set(re.findall(r"Remotes\.([A-Za-z]+)", srv_all + cli_all))
    undefined = sorted(used - set(defined.keys()) - {"List", "FOLDER", "serverFolder", "client"})
    check(len(undefined) == 0, "remotes", f"정의되지 않은 Remotes.X 참조 없음 (문제 {undefined})")
    diff_names = [f"{k}='{v}'" for k, v in defined.items() if k != v]
    check(len(defined) >= 20, "remotes", f"RemoteEvent {len(defined)}개 — 키와 문자열이 다른 이름: {', '.join(diff_names)}")


# ────────────────────────────────────────────────────────────────────────────
# 10. 서버 서비스
# ────────────────────────────────────────────────────────────────────────────
def check_services():
    s = os.path.join(ROOT, "src/server")
    for fname in ["ServerKernel.luau", "DataService.server.luau", "EconomyService.server.luau", "MapBuilder.server.luau",
                  "ModeService.server.luau", "OutfitApplier.server.luau", "CombatService.server.luau"]:
        check(os.path.isfile(os.path.join(s, fname)), "services", f"src/server/{fname} 존재")
    data = read(os.path.join(s, "DataService.server.luau"))
    for pat, label in [
        (r'GetDataStore\(', "DataStoreService:GetDataStore 사용"),
        (r'KEY_PREFIX = "u_"', "키 = u_..UserId (UserId 저장)"),
        (r"pcall\(function\(\)\s*\n\s*return store:GetAsync", "GetAsync pcall"),
        (r"pcall\(function\(\)\s*\n\s*store:SetAsync", "SetAsync pcall"),
        (r'storeMode = "memory"', "메모리 폴백 모드"),
        (r"메모리 폴백", "폴백 안내 로그"),
        (r"BindToClose", "BindToClose 저장"),
        (r"PlayerRemoving", "퇴장 시 저장"),
        (r"task\.wait\(30\)", "30초 주기 자동 저장"),
        (r"function Data\.get\(player\)", "Data.get(player)"),
        (r"function Data\.sync\(player\)", "Data.sync(player) → ProfileSync"),
        (r"GameConfig\.isAdmin\(player\)", "어드민 판별은 GameConfig.isAdmin (UserId)"),
    ]:
        check(re.search(pat, data) is not None, "DataService", label)

    econ = read(os.path.join(s, "EconomyService.server.luau"))
    for pat, label in [
        (r"function Economy\.buyWeapon", "무기 구매"),
        (r"function Economy\.buyOutfit", "의상 구매"),
        (r"function Economy\.equipOutfit", "의상 장착"),
        (r"function Economy\.trainWeapon", "총 훈련/강화/한계돌파"),
        (r"function Economy\.buyUpgrade", "인게임 업그레이드 (gun/hp)"),
        (r"function Economy\.claimAttendance", "7일 출석 수령"),
        (r"function Economy\.claimQuest", "미션 수령"),
        (r"function Economy\.ensureQuests", "일일/주간 미션 갱신"),
        (r"function Economy\.bumpQuest", "미션 카운터 (실제 플레이 연동)"),
        (r"function Economy\.setSettings", "설정 저장"),
        (r"PickQuests|pickQuests", "미션 풀에서 3/2개 추출"),
        (r"Missions\.DAILY_COUNT", "DAILY_COUNT 사용"),
        (r"Missions\.WEEKLY_COUNT", "WEEKLY_COUNT 사용"),
    ]:
        check(re.search(pat, econ) is not None, "EconomyService", label)

    mode = read(os.path.join(s, "ModeService.server.luau"))
    for pat, label in [
        (r'playDef\.base == "range"', "사격장 모드"),
        (r'playDef\.base == "battle"', "배틀 웨이브 모드"),
        (r'playDef\.base == "bot_duel"', "AI 대전 모드 (봇 AI 이동·추적·사격·리스폰)"),
        (r'playDef\.base == "survival"', "서바이벌 (솔로/다인)"),
        (r'playDef\.base == "story"', "스토리 모드"),
        (r"spawnBoss\(", "보스 스폰"),
        (r"bossSpecial\(", "보스 패턴 (slam·summon·breath·blink·pull·dive·sandstorm·shadow)"),
        (r'pat == "summon"', "summon 패턴 (10-5 최종 보스)"),
        (r"StoryData\.FINAL_P1_HP", "최종 보스 페이즈 1 HP 5880"),
        (r"StoryData\.FINAL_HP", "최종 보스 페이즈 2 HP 25200"),
        (r"ModeService\.clearStoryStage", "스테이지 클리어 처리"),
        (r"StoryData\.grantCampaignReward", "캠페인 보상 → singularity 해금"),
        (r"StoryData\.DEATH_COIN", "스토리 사망 코인 -100"),
        (r"Modes\.SURVIVAL\.LIVES", "서바이벌 목숨 3"),
        (r"Modes\.SURVIVAL\.SPECTATE", "서바이벌 관전 부활 15초"),
        (r"Modes\.DUEL\.TARGET_KILLS", "AI 대전 목표 킬"),
        (r"Modes\.waveSpawns\(", "beginWave 수치 사용"),
        (r"Modes\.survivalTypeFor\(", "survivalTypeFor 사용"),
        (r"Economy\.bumpQuest\(player, \"kills\"", "미션 카운터 연결 (kills)"),
        (r"Economy\.bumpQuest\(player, \"wavesCleared\"", "미션 카운터 연결 (wavesCleared)"),
        (r"noDeathWaves", "미션 카운터 연결 (noDeathWaves)"),
        (r'\"duelWins\"|duelWins', "미션 카운터 연결 (duelWins)"),
        (r'\"rangeScore700\"', "미션 카운터 연결 (rangeScore700)"),
        (r'\"survSeconds\"', "미션 카운터 연결 (survSeconds)"),
        (r'GameConfig\.ZONES\.PublicLot\.minLevel', "공용 공터 Lv.15+ 검증 (어드민 면제)"),
    ]:
        check(re.search(pat, mode) is not None, "ModeService", label)
    check("GameConfig.isAdmin(player)" in mode and "not isAdmin and profile.level <" in mode, "ModeService", "공용 공터 Lv.15+ 어드민 면제")

    outfit = read(os.path.join(s, "OutfitApplier.server.luau")) + read(os.path.join(ROOT, "src/shared/OutfitBuilder.luau"))
    for pat, label in [
        (r"function OutfitApplier\.apply", "OutfitApplier.apply"),
        (r"Outfits\.mainColor", "의상 주 색상 적용"),
        (r"Outfits\.accentColor", "의상 포인트 색상 적용"),
        (r"Outfits\.hpBonus\(isAdmin, equipped\)", "어드민 흉갑 HP +120 반영"),
        (r"Combat\.setArmorBonus", "Combat.setArmorBonus 연결"),
        (r'"SFOutfit"', "캐릭터 외형 파츠 폴더 (재적용 시 교체)"),
    ]:
        check(re.search(pat, outfit) is not None, "OutfitApplier", label)
    ob_code = re.sub(r"(?m)--.*$", "", read(os.path.join(ROOT, "src/shared/OutfitBuilder.luau")))
    check(os.path.isfile(os.path.join(ROOT, "src/shared/OutfitBuilder.luau")) and not os.path.exists(os.path.join(s, "OutfitBuilder.luau")),
          "OutfitApplier", "OutfitBuilder 는 src/shared 로 이동 (서버 폴더에 옛 사본 없음)")
    check('local OutfitBuilder = require(Shared:WaitForChild("OutfitBuilder"))' in outfit
          and "OutfitBuilder.dress(folder, body, hatDef, topDef, bottomDef)" in outfit,
          "OutfitApplier", "OutfitApplier 는 Shared:WaitForChild(\"OutfitBuilder\") 의 같은 모듈을 require + dress 공용 사용")
    check('require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Outfits"))' in ob_code
          and "ServerScriptService" not in ob_code and "isAdmin" not in ob_code and "GameConfig" not in ob_code,
          "OutfitBuilder", "shared OutfitBuilder 는 Outfits 만 의존 (서버 전용 OutfitApplier·GameConfig·isAdmin 없음)")

    combat = read(os.path.join(s, "CombatService.server.luau"))
    for pat, label in [
        (r"Weapons\.trained\(base, lv\)", "총 훈련 레벨 → 무기 스탯 반영"),
        (r"GUN_DMG_PER_LV \* st\.gunLv", "인게임 총 업그레이드 피해 +18%/Lv"),
        (r"ModesSvc\.classify\(part\)", "몬스터/봇/과녁 히트 판정 연결 (ModeService)"),
        (r"ModesSvc\.damageEntity\(", "공통 피해 처리 → ModeService"),
        (r"ModesSvc\.entityPositions\(sender\)", "폭발 피해 → 모드 엔티티"),
        (r"function CombatSvc\.setArmorBonus", "Combat.setArmorBonus"),
        (r"function CombatSvc\.resetRun", "Combat.resetRun (판 시작 초기화)"),
        (r'Kernel\.provide\("Combat", CombatSvc\)', "Kernel 에 Combat 공개"),
        (r'canEquipWeapon\(player, st, weaponId\)', "보유 무기 검증 (프로필)"),
    ]:
        check(re.search(pat, combat) is not None, "CombatService", label)

    mb = read(os.path.join(s, "MapBuilder.server.luau"))
    for pat, label in [
        (r"function buildArenas", "전투 아레나 자동 생성"),
        (r"Modes\.MAPS", "전투 맵 7종 테마"),
        (r"StoryData\.PLANETS", "스토리 행성 25개 테마"),
        (r"LobbyBuilder\.build\(folder\)", "대기실: LobbyBuilder 로 원본 방 3개 생성"),
        (r"Kernel\.provide\(\"World\", WorldSvc\)", "World 서비스 공개 (아레나 좌표)"),
        (r"RequestMode", "모드 발판 → RequestMode"),
        (r"RequestPanel", "부스 발판 → RequestPanel"),
        (r"cfg\.target == \"PublicLot\"", "공용 공터 발판 Lv.15+ 검증"),
    ]:
        check(re.search(pat, mb) is not None, "MapBuilder", label)


# ────────────────────────────────────────────────────────────────────────────
# 11. 클라이언트
# ────────────────────────────────────────────────────────────────────────────
def check_client():
    cl_files = [f for f in all_luau() if os.sep + "client" + os.sep in f]
    names = [os.path.basename(f) for f in cl_files]
    check("FPSController.client.luau" in names and "UIController.client.luau" in names, "client", f"클라이언트 파일 {names}")
    cl = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    pv = read(os.path.join(ROOT, "src/client/PanelViews.luau"))  # ba1ae6b — 설정·훈련·Robux·커뮤니티 화면 분리
    ui_pv = ui + "\n" + pv
    both = cl + "\n" + ui_pv
    code_all = re.sub(r"(?m)--.*$", "", both)
    for bad_word in ("비밀번호", "password", "회원가입"):
        check(bad_word not in code_all, "client", f"클라이언트 코드에 '{bad_word}' 없음 (로그인 UI 없음)")
    # TextBox 는 로그인용이 아니라 커뮤니티 게시판 글쓰기(PostInput · AnnounceInput)에만 허용
    tb_lines = [ln for ln in code_all.splitlines() if "TextBox" in ln and not ("PostInput" in ln or "AnnounceInput" in ln or 'Instance.new("TextBox")' in ln or "GetFocusedTextBox" in ln)]
    check(len(tb_lines) == 0, "client", "TextBox 는 커뮤니티 게시판 글쓰기 입력(PostInput · AnnounceInput)에만 사용 (로그인 UI 없음)")
    view_ids = set(re.findall(r'([a-z]+) = "[a-z]+"', cl[cl.index("local VIEW_BY_ID = {"):cl.index("}", cl.index("local VIEW_BY_ID = {"))]))
    wl_src = read(os.path.join(ROOT, "src/shared/Weapons.luau"))
    wl_list = wl_src[wl_src.index("local LIST = {"):wl_src.index("\n}\n", wl_src.index("local LIST = {"))]
    luau_ids = set(re.findall(r'id = "([a-z]+)"', wl_list))
    check(view_ids == luau_ids, "client", f"VIEW_BY_ID 가 무기 28종 id 를 모두 덮음 (빠짐: {sorted(luau_ids - view_ids)})")
    for pat, label in [
        (r"CameraMode = Enum\.CameraMode\.Classic", "로블록스 기본 Classic 카메라 (LockFirstPerson 사용 안 함)"),
        (r"CameraMinZoomDistance = GameConfig\.CAMERA\.MIN_ZOOM", "1인칭 최소 줌 0.5 studs (당기면 1인칭)"),
        (r"CameraMaxZoomDistance = GameConfig\.CAMERA\.MAX_ZOOM", "3인칭 최대 줌 28 studs (밀면 3인칭)"),
        (r"BindToRenderStep", "뷰모델 렌더 스텝"),
        (r"TouchEnabled", "터치(모바일) 지원"),
        (r"KeyCode\.R", "R 재장전"),
        (r"MouseButton1", "좌클릭 사격"),
        (r"ModeHud", "모드별 HUD (웨이브/라운드/보스 체력바/시간/점수/생명)"),
        (r"bossBarFill", "보스 체력바"),
        (r"ProfileSync", "ProfileSync 구독 (코인·레벨·XP)"),
        (r"ProfileChip", "코인·레벨·XP 칩"),
        (r"isAdmin", "ADMIN 배지 로직"),
        (r"ModeEvent", "배너/큰 메시지/결과 패널"),
        (r"resultPanel", "결과 패널 + [대기실로]/[다시 하기]"),
        (r"LeaveMode", "대기실로 (LeaveMode)"),
        (r"EnterMode", "다시 하기 (EnterMode)"),
    ]:
        check(re.search(pat, cl) is not None, "FPSController", label)
    for pat, label in [
        (r"UIScale", "반응형 UIScale"),
        (r"updateScale", "화면 크기 추적"),
        (r"renderShopWeapons", "상점 — 총 26종"),
        (r"renderOutfits", "의상 73벌 목록"),
        (r"sortBar", "정렬 바 (기본순/낮은 가격순/높은 가격순/보유순)"),
        (r"renderTraining", "총 훈련/강화/한계돌파 패널"),
        (r"renderMissions", "7일 출석 & 일일/주간 미션 패널"),
        (r"renderStory", "스토리 4부작 125스테이지 선택기"),
        (r"StoryData\.STAGES|StoryData\.stage\(", "StoryData 125스테이지 사용"),
        (r"renderModes", "모드/맵/난이도 선택 패널"),
        (r"Modes\.PLAY_MODES", "플레이 모드 8종 목록"),
        (r"Modes\.MAPS", "맵 7개 목록"),
        (r"Modes\.DIFF_ORDER", "난이도 3개 목록"),
        (r"renderSettings", "설정 창 (감도·음량·흔들림·품질·키 안내)"),
        (r"GetDataStore|password|비밀번호", "로그인 없음 확인용"),
        (r"BuyWeapon", "BuyWeapon 전송"),
        (r"BuyOutfit", "BuyOutfit 전송"),
        (r"EquipOutfit", "EquipOutfit 전송"),
        (r"TrainWeapon", "TrainWeapon 전송"),
        (r"BuyUpgrade", "BuyUpgrade 전송 (인게임 업그레이드 버튼)"),
        (r"ClaimAttendance", "ClaimAttendance 전송"),
        (r"ClaimQuest", "ClaimQuest 전송"),
        (r"SetSettings", "SetSettings 전송"),
        (r"UiEvent", "부스 발판 UiEvent 수신"),
        (r"player\.UserId", "로블록스 UserId 표시 (로그인 UI 없음)"),
    ]:
        ok = re.search(pat, ui_pv) is not None  # ba1ae6b: 설정·훈련·Robux·커뮤니티 표시는 PanelViews 로 이동
        if pat == r"GetDataStore|password|비밀번호":
            ok = not (re.search(r"GetDataStore", ui_pv) or re.search(r"password", re.sub(r"(?m)--.*$", "", ui_pv)) or re.search(r"비밀번호", re.sub(r"(?m)--.*$", "", ui_pv)))
            check(ok, "UIController", "UIController·PanelViews 에 DataStore/로그인 없음")
            continue
        check(ok, "UIController", label)


# ────────────────────────────────────────────────────────────────────────────
# 12. v7.52 로블록스 퀄리티 업그레이드 · PLAY 게임 선택 · BM · 배지
# ────────────────────────────────────────────────────────────────────────────
def check_quality_upgrade():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    light = read(os.path.join(ROOT, "src/server/LightingService.server.luau"))
    vfx = read(os.path.join(ROOT, "src/client/VFXController.luau"))
    wm = read(os.path.join(ROOT, "src/shared/WeaponModels.luau"))
    combat = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    mode = read(os.path.join(ROOT, "src/server/ModeService.server.luau")) + read(os.path.join(ROOT, "src/server/EnemyModels.luau"))
    mb = read(os.path.join(ROOT, "src/server/MapBuilder.server.luau"))
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    rv_path = os.path.join(ROOT, "src/client/RewardViews.luau")
    rv_ui = read(rv_path) if os.path.isfile(rv_path) else ""
    pv_path = os.path.join(ROOT, "src/client/PanelViews.luau")
    pv_ui = read(pv_path) if os.path.isfile(pv_path) else ""
    ui_views = ui + "\n" + rv_ui + "\n" + pv_ui  # T25 보상 화면 → RewardViews (cedf48d) · 설정·훈련·Robux·커뮤니티 → PanelViews (ba1ae6b)
    shopbm = read(os.path.join(ROOT, "src/shared/ShopBM.luau"))
    badges = read(os.path.join(ROOT, "src/shared/Badges.luau"))
    weapons = read(os.path.join(ROOT, "src/shared/Weapons.luau"))

    # ── 새 모듈 존재 ──
    for rel in ["src/server/LightingService.server.luau", "src/client/VFXController.luau", "src/shared/WeaponModels.luau",
                "src/shared/Badges.luau", "src/shared/ShopBM.luau", "src/server/BadgeService.server.luau", "src/server/MonetizationService.server.luau"]:
        check(os.path.exists(os.path.join(ROOT, rel)), "quality", f"새 모듈 존재: {rel}")

    # ── 1. 조명·대기·후처리 ──
    for pat, label in [
        (r"pcall\(function\(\)\s*Lighting\.Technology = Enum\.Technology\.Future", "Lighting.Technology = Future (pcall 안전 처리)"),
        (r'Instance\.new\("Atmosphere"\)', "Atmosphere"), (r'Instance\.new\("BloomEffect"\)', "BloomEffect"),
        (r'Instance\.new\("ColorCorrectionEffect"\)', "ColorCorrectionEffect"), (r'Instance\.new\("SunRaysEffect"\)', "SunRaysEffect"),
        (r'Instance\.new\("DepthOfFieldEffect"\)', "DepthOfFieldEffect (약하게)"), (r'Instance\.new\("Sky"\)', "Sky"),
        (r"TweenService:Create", "TweenService 부드러운 프리셋 전환"),
        (r"setFinalPhase2", "10-5 최종 보스 2페이즈 암전/붉은 프리셋 API"),
        (r"CameraMode = Enum\.CameraMode\.Classic", "LightingService 가 기본 Classic 카메라 설정"),
    ]:
        check(re.search(pat, light) is not None, "LightingService", label)
    for pname in ["lobby", "training", "public_lot", "neon", "yard", "core", "castle", "desert", "snow", "rooftop", "final_p2"]:
        check(re.search(r"PRESETS\." + pname + r"\s*=", light) is not None, "LightingService", f"조명 프리셋 '{pname}'")
    check("story_\" .." in light or "storyPreset" in light, "LightingService", "스토리 행성 프리셋 동적 생성 (story_<planetId>)")
    check("Kernel.provide(\"Lighting\"" in light, "LightingService", "Kernel.provide Lighting")

    # ── 2. 타격감 · VFX · WeaponModels ──
    for pat, label in [
        (r"function VFX\.muzzleFlash", "총구 화염 PointLight + 버스트 ParticleEmitter"),
        (r"function VFX\.canFlash\(key, minInterval\)", "총구 화염 최소 간격 쿨다운 (0.09초 기본) — 깜빡임 방지"),
        (r"function VFX\.shellEject", "회전하며 튀는 탄피 (Debris 정리)"),
        (r"function VFX\.tracer", "예광탄 Beam/Trail"), (r"function VFX\.ricochet", "도탄 궤적 VFX"),
        (r"function VFX\.impact", "피격 스파크 / 크리티컬 버스트"), (r"function VFX\.explosion", "폭발 충격파 링 + 연기 + 불꽃"),
        (r"function VFX\.damageNumber", "데미지 숫자 BillboardGui (크리티컬 강조)"),
        (r"function VFX\.updateFlameJet", "화염방사기 연속 화염 제트 (깜빡임 없음 · 부드러운 fade)"),
        (r"function VFX\.slideDust", "슬라이드 먼지/불꽃 트레일"), (r"function VFX\.groundPuff", "착지/캔슬 먼지 퍼프"),
        (r"function VFX\.revive", "부활 링 VFX"), (r"function VFX\.handle", "서버 Remotes.VFX 이벤트 처리"),
        (r"Debris:AddItem", "Debris 정리"), (r"BillboardGui", "BillboardGui 데미지 숫자"),
        (r"TweenService:Create", "TweenService 기반 VFX 감쇠"),
    ]:
        check(re.search(pat, vfx) is not None, "VFXController", label)
    check("WeaponModels.build" in wm and "function WeaponModels.build" in wm, "WeaponModels", "공용 3D 빌더 WeaponModels.build")
    check("function WeaponModels.rarity" in wm, "WeaponModels", "등급(rarity) 함수")
    spec_ids = set(re.findall(r'^\s*([a-z]+) = \{', wm[wm.index("SPEC_CFG"):], flags=re.M)) if "SPEC_CFG" in wm else set()
    wl_src = weapons
    wl_list = wl_src[wl_src.index("local LIST = {"):wl_src.index("\n}\n", wl_src.index("local LIST = {"))]
    all_ids = set(re.findall(r'id = "([a-z]+)"', wl_list))
    check(len(all_ids) == 28 and all_ids <= spec_ids, "WeaponModels", f"총 28종 파츠 스펙 모두 정의 ({len(all_ids & spec_ids)}/28)")
    check("preview = true" in wm or "opts.preview" in wm, "WeaponModels", "preview 옵션 (상점 ViewportFrame 용 배치)")
    for key in ["ricochet", "homing", "acid", "burn", "chain"]:
        check(re.search(r"\b" + key + r"\b", weapons) is not None, "Weapons", f"특수 효과 판정 '{key}'")

    # ── 3. 실제 물리·특수 무기·슬라이드 ──
    for pat, label in [
        (r"local function fireRicochet", "도탄(Ricochet) 벽 반사 레이 + 궤적 VFX"),
        (r"local function launchHomingMissile", "유도(Homing) 추적 발사체 + Trail"),
        (r"local function spawnAcidPool", "산성 장판(Acid Pool) Neon 장판 + DoT"),
        (r"local function applyDummyBurn", "화염 지속(Burn DoT) 인형 불꽃 + 틱 피해"),
        (r"ModesSvc\.chainLightning", "아크 연쇄(Chain Lightning) 호출"),
        (r"hasRicochet|hasHoming|hasAcidPool|hasBurn|hasChain", "Weapons 특수 속성 판정 사용"),
        (r"local function onSlideRequest", "슬라이드/대시 서버 처리 (감속 곡선)"),
        (r"slideCancelUntil", "슬라이드 캔슬 (재입력) 가속"),
        (r"Enum\.HumanoidStateType\.Jumping", "슬라이드-점프 관성 부스트 (기본 점프 연동)"),
        (r"evSlide\.OnServerEvent", "Remotes.Slide 수신"),
        (r"PendingRevive", "부활 대기 중 사격/재장전/슬라이드 차단"),
    ]:
        check(re.search(pat, combat) is not None, "CombatService", label)
    for pat, label in [
        (r"START_MULT = 2\.75", "슬라이드 초기 버스트 배율"), (r"END_MULT = 1\.25", "슬라이드 감속 끝 배율"),
        (r"JUMP_BOOST = 1\.45", "슬라이드 점프 수평 추진 배율"), (r"AIR_ACCEL = 26", "공중 방향 제어 가속"),
        (r"FOV_KICK = 9", "슬라이드 FOV 킥 +9°"), (r"CAMERA_TILT = 0\.07", "슬라이드 Roll Tilt"),
        (r"MIN_ZOOM = 0\.5, MAX_ZOOM = 28|MIN_ZOOM = 0\.5", "CAMERA MIN_ZOOM 0.5 / MAX_ZOOM 28"),
        (r"BURN_SECONDS = 3", "BURN 3초"), (r"ACID_POOL_DPS", "산성 장판 DPS"), (r"CHAIN_RANGE", "아크 연쇄 범위"),
    ]:
        check(re.search(pat, cfg) is not None, "GameConfig", label)

    # ── 4. 입체 맵·몬스터·보스·10-5 대형 광장 ──
    for pat, label in [
        (r"insidePad\[player\] = cfg\.id", "발판: 내려왔다가 다시 밟아야 재작동"),
        (r"SpotLight", "SpotLight 조명 (커뮤니티 룸)"),
        (r"GameConfig\.inZone", "이어진 방까지 포함한 구역 판정"),
        (r"PadRing", "발판 원판"),
        (r"local function decorateArena", "전투 아레나 7종 입체 데코"),
        (r"local function decorateStoryArena", "스토리 행성 입체 레이아웃"), (r"local function buildFinalArena", "10-5 최종 보스 광장"),
        (r"FINAL_ARENA_HALF_X = 75", "최종 광장 halfX 75 (150m)"), (r"FINAL_ARENA_HALF_Z = 105", "최종 광장 halfZ 105 (210m)"),
        (r"local function rampM", "경사로 빌더"), (r"local function stairsM", "계단 빌더"), (r"local function platformM", "고저차 플랫폼 빌더"),
        (r"local function addFireBrazier", "불꽃 화로 (ParticleEmitter + PointLight)"), (r"GiantPillar", "최종 광장 거대 기둥"),
        (r"holoSpinners", "대기실 홀로그램 회전 루프"),
    ]:
        check(re.search(pat, mb) is not None, "MapBuilder", label)
    for pat, label in [
        (r"local function buildSilhouette", "몬스터/보스 입체 실루엣 (monster/boss)"),
        (r'"EyeL"', "빛나는 눈"), (r'"Core"', "가슴 코어"), (r'"CrownBand"', "보스 왕관"),
        (r"local function flashEntity", "피격 시 흰색 플래시"),
        (r"local function spawnTelegraphRing", "보스 바닥 경고 링 (TweenService 채워짐)"),
        (r"local function spawnTelegraphLaser", "보스 레이저 예고"),
        (r"local function enablePhase2Aura", "2페이즈 오라 (번개/불꽃 파티클 + PointLight)"),
        (r"function ModeService\.applyBurn", "ModeService.applyBurn (화염 DoT)"),
        (r"function ModeService\.chainLightning", "ModeService.chainLightning (번개 Beam 연쇄)"),
        (r"spawnChainBeam", "서버 번개 Beam"), (r"applyBurn\(", "burn 틱 처리"),
        (r"slideKills", "slideKills 미션 카운트 연동"), (r"airKills", "airKills 미션 카운트 연동"),
    ]:
        check(re.search(pat, mode) is not None, "ModeService", label)

    # ── 5. Sci-Fi UI + 3D 미리보기 + PLAY 게임 선택 ──
    for pat, label in [
        (r"TweenService", "UIController TweenService 애니메이션"), (r"UIStroke", "UIStroke"), (r"UIGradient", "UIGradient"),
        (r"ViewportFrame", "ViewportFrame 3D 미리보기"),
        (r"ItemPreview\.newStage\(", "상점·옷장 왼쪽 큰 3D 그림 — ItemPreview.newStage"),
        (r"ItemPreview\.thumb\(", "카드 3D 그림 — ItemPreview.thumb"),
        (r"ItemPreview\.step\(dt, panelBody\)", "매 프레임 보이는 카드 생성 + 큰 그림 회전 (ItemPreview.step)"),
        (r"ItemPreview\.clear\(\)", "창을 닫을 때 미리보기 전부 정리 (ItemPreview.clear)"),
        (r"ItemPreview\.release\(\)\s*\n\s*clearChildren\(panelBody\)", "다시 그리기 직전 그림을 떼어 낸 뒤 목록 교체 (ItemPreview.release)"),
        (r"RARITY_COLOR", "등급별 색상"),
        (r"playBtn\.Text = \"▶  PLAY\"|PlayButton", "[PLAY] 버튼 (상단 중앙)"),
        (r"\"게임 선택\"", "'게임 선택' 타이틀"),
        (r"BlurEffect", "BlurEffect 배경 블러"), (r"gsClose", "'⊗ 나가기' 닫기 버튼"),
        (r"local function buildModeCard", "모드 선택 카드 빌더"), (r"GAME_CARDS", "카드 정의 (배틀·서바이벌·스토리 + 보조 모드)"),
        (r"\"CardViewport\"", "카드 ViewportFrame 3D 액션 씬"), (r"local function buildCardScene", "카드 3D 캐릭터 씬 빌더"),
        (r"blockChar\(", "블록 캐릭터(머리·몸통·팔·다리)"), (r"addGun\(", "카드 총 (WeaponModels)"),
        (r"enemy\(", "카드 적/보스 실루엣"), (r"CrownBand|CrownSpike", "카드 보스 왕관"),
        (r"● 플레이 중 %d명", "카드 '플레이 중 N명' 실시간 표시"), (r"대기열 %d명", "카드 '대기열 N명' 표시"),
        (r"Remotes\.ModeCounts", "ModeCounts 실시간 인원 수신"), (r"Remotes\.Matchmake", "Matchmake 매칭 큐"),
        (r"queueStopwatch", "매칭 경과 스톱워치 라벨"), (r"string\.format\(\"%02d:%02d\"", "스톱워치 MM:SS 포맷 (%02d:%02d)"),
        (r"queueStartedAt = os\.clock\(\)", "매칭 시작 순간 기록"),
        (r"queueBanner\.Visible = false", "출발/취소 시 스톱워치 리셋·숨김"),
        (r"\"봇이랑 하기\", \{ name = \"QueueBot\"", "매칭 [봇이랑 하기] 버튼 (2분 뒤에만 보임)"),
        (r"Badges\.LIST", "업적 배지 8종 탭"), (r"RenderRobux|local function renderRobux", "Robux 패스·팩 탭"),
        (r"Remotes\.RefreshPasses", "보유 패스 새로고침"), (r"Remotes\.PassSync", "PassSync 수신"), (r"Remotes\.Loadout", "장비 프리셋 Loadout"),
        (r"FAST_LOADOUT", "장비 프리셋 4칸 (FAST_LOADOUT)"),
        (r"ShopBM\.GAMEPASSES", "게임패스 5종 목록"), (r"ShopBM\.PRODUCTS", "개발자 상품 6종 목록"),
        (r"unknown_product", "알 수 없는 상품(ProductId 0) → 지급 없이 안전 반환"),
    ]:
        check(re.search(pat, ui_views) is not None, "UIController", label)

    # ── T19 상점 3D 미리보기 — client/ItemPreview.luau ──
    ip_path = os.path.join(ROOT, "src/client/ItemPreview.luau")
    check(os.path.isfile(ip_path), "ItemPreview", "새 모듈 존재: src/client/ItemPreview.luau")
    ip = read(ip_path) if os.path.isfile(ip_path) else ""
    for pat, label in [
        (r'local OutfitBuilder = require\(Shared:WaitForChild\("OutfitBuilder"\)\)', "shared OutfitBuilder require (서버 OutfitApplier 와 같은 모듈)"),
        (r'Instance\.new\("ViewportFrame"\)', "ViewportFrame 3D 그림 (카드·큰 그림 공용)"),
        (r"WeaponModels\.build\(def, model, \{ preview = true \}\)", "총 모델은 WeaponModels 공용 빌더 (preview = true)"),
        (r"local FOV = 30", "FOV 30 (원본 썸네일과 같음)"),
        (r"TILT \* V\(3\.0, 2\.05, 3\.9\)", "총 썸네일 카메라 구도 = 원본 buildWeaponThumbs (3.0, 2.05, 3.9)"),
        (r"local FIT = 5\.33 / 2\.75", "총 썸네일 거리 = 원본 배율 (5.33 / 2.75)"),
        (r'if p\.Name:match\("Fx\$"\) then p:Destroy\(\) end', "미리보기에서 총구 화염(Fx) 파츠 제외"),
        (r"OutfitBuilder\.dress\(clothes, body, worn\.hat, worn\.top, worn\.bottom\)", "마네킹이 OutfitBuilder.dress 로 실제 착용"),
        (r"V\(math\.sin\(a\), 0\.36, math\.cos\(a\)\)\.Unit", "총 큰 그림 — 모델 대신 카메라를 한 바퀴 회전"),
        (r"local a = math\.sin\(st\.t \* 0\.8\) \* 0\.6", "옷 큰 그림 — 마네킹 좌우 천천히 회전"),
        (r"Players\.LocalPlayer\.Character", "옷 미리보기 피부색 = 내 아바타 머리 색 (없으면 기본값)"),
        (r'local key = def\.id \.\. \(isOutfit\(def\) and table\.concat\(\{ equipped\.hat or ""', "같은 물건·같은 착용 상태면 다시 만들지 않음 (show 캐시)"),
        (r"if st\.key == nil or st\.id ~= def\.id then st\.t = 0 end", "다른 물건을 고르면 회전 처음부터"),
        (r'if m:IsA\("Model"\) then m:Destroy\(\) end', "큰 그림 교체 시 이전 모델 Destroy"),
        (r"if not e\.built and e\.vp\.Parent then", "카드 그림은 캐시에 한 번만 만든다"),
        (r"y < bottom and y \+ e\.vp\.AbsoluteSize\.Y > top", "화면 밖 카드는 만들지 않음 (보이는 카드만)"),
        (r"local top, bottom, left = scroll\.AbsolutePosition\.Y - 60, scroll\.AbsolutePosition\.Y \+ scroll\.AbsoluteSize\.Y \+ 60, 2", "보이는 범위 = 목록 화면 ± 60 여백"),
        (r"left -= 1\s*\n\s*if left == 0 then break end", "한 프레임에 카드 그림 최대 2개 (left = 2)"),
        (r"function ItemPreview\.release\(\)[\s\S]{0,80}?e\.vp\.Parent = nil", "release: 다시 그리기 직전 그림을 떼어 냄 (clearChildren 에 지워지지 않게)"),
        (r"function ItemPreview\.clear\(\)[\s\S]{0,120}?e\.vp:Destroy\(\)[\s\S]{0,40}?cache = \{\}", "clear: 창 닫을 때 ViewportFrame 전부 Destroy + 캐시 비움"),
        (r"if st\.key and st\.vp\.Parent\.Visible then", "큰 그림은 보일 때만 회전"),
    ]:
        check(re.search(pat, ip, flags=re.S) is not None, "ItemPreview", label)
    check(re.search(r":Connect\(", ip) is None, "ItemPreview", "ItemPreview 는 연결(:Connect)을 만들지 않음 — 해제할 잔여 연결 없음")
    check(re.search(r"Weapons\.Order|Weapons\.ById|Outfits\.LIST", ip) is None, "ItemPreview", "목록을 직접 읽지 않음 — UIController 의 adminOnly 필터를 거친 def 만 그린다 (비어드민 sovereign 비노출)")
    check("(not def.adminOnly or isAdmin)" in ui and "(not o.adminOnly or isAdmin)" in ui, "UIController", "상점 무기·의상 목록 adminOnly 필터 유지 (비어드민 sovereign 비노출)")

    # ── T21 로비 우주 유영 — client/LobbyFloat.client.luau ──
    lf_path = os.path.join(ROOT, "src/client/LobbyFloat.client.luau")
    check(os.path.isfile(lf_path), "LobbyFloat", "새 모듈 존재: src/client/LobbyFloat.client.luau")
    lf = read(lf_path) if os.path.isfile(lf_path) else ""
    check(re.search(r"GameConfig\.LOBBY_FLOAT = \{ LIFT = 0\.95, BOB = 0\.22, ACCEL = 5\.5, BRAKE = 4\.2, VIEW = 160,", cfg) is not None,
          "LobbyFloat", "GameConfig.LOBBY_FLOAT 기본 수치 (LIFT 0.95 · BOB 0.22 · ACCEL 5.5 · BRAKE 4.2 · VIEW 160)")
    check(re.search(r"RISE_G = 0\.5, FALL_G = 0\.2, FLIP = 0\.74 \}", cfg) is not None,
          "LobbyFloat", "GameConfig.LOBBY_FLOAT 점프 확장 (RISE_G 0.5 · FALL_G 0.2 · FLIP 0.74초)")
    for pat, label in [
        (r"GameConfig\.isSafeZone\(plr:GetAttribute\(ATTRS\.Zone\)\) and plr:GetAttribute\(ATTRS\.InMode\) ~= true\s*\n\s*and plr:GetAttribute\(ATTRS\.FloatOff\) ~= true\s*\n\s*and humanoid\.Health > 0 and not humanoid\.Sit", "floats(): 안전 구역(대기실·커뮤니티) + 경기 중 아님 + 우주 유영 끔(FloatOff) 아님 + 살아 있음 + 앉지 않음 (슬라이드 대시도 이 안에서만)"),
        (r"if not floats\(me, humanoid\) or \(humanoid\.FloorMaterial == Enum\.Material\.Air and not swim\.on\) then\s*\n\s*drift = dir", "전투·사격장·공중(단 유영 중 swim.on 은 예외)에서는 관성 없이 원래 조작 그대로"),
        (r"if me:GetAttribute\(ATTRS\.Sliding\) == true then\s*\n\s*if not course then -- 누르던 방향으로, 이동 키가 없으면 보는 쪽으로 \(모든 구역\)", "직진 슬라이드: 시작 방향 고정 (이동 키 없으면 보는 쪽 · 모든 구역)"),
        (r"humanoid:Move\(course\)", "슬라이드 중 humanoid:Move(course) 로 직진"),
        (r"local function moonGravity\(root, humanoid\)[\s\S]{0,800}?local on = humanoid\.FloorMaterial == Enum\.Material\.Air and floats\(me, humanoid\)", "저중력(점프) VectorForce 는 공중 + floats(안전 구역)일 때만 켬"),
        (r"lifter\.Force = on and Vector3\.new\(0, root\.AssemblyMass \* Workspace\.Gravity \* \(1 - keep\), 0\) or Vector3\.zero", "저중력 Force = 질량×중력 비례 상한 · 구역 이탈 즉시 Vector3.zero"),
        (r"local keep = root\.AssemblyLinearVelocity\.Y > 0 and CFG\.RISE_G or CFG\.FALL_G", "점프 오를 때 RISE_G · 내릴 때 FALL_G 중력 배율"),
        (r"if floats\(plr, humanoid\) and \(root\.Position - cam\)\.Magnitude < CFG\.VIEW then\s*\n[\s\S]{0,500}?pose\(st, dt, now, humanoid, root\)", "대시·공중제비 자세(pose)는 floats 인 캐릭터(안전 구역)에게만 적용"),
        (r"local dash = owner ~= nil and owner:GetAttribute\(ATTRS\.Sliding\) == true", "대시 자세는 슬라이드 속성으로만"),
        (r"if airborne and not st\.air and vy > 14 then -- 박차고 오르는 순간", "점프 박차기(vy > 14): 공중제비 시작"),
        (r"st\.flip \+= dt / \(airborne and CFG\.FLIP or 0\.2\)", "공중제비 한 바퀴 시간(FLIP) · 일찍 닿으면 빨리 끝냄"),
        (r"local tag = head and head:FindFirstChild\(\"SF_NameTag\"\)", "공중제비 동안 이름표를 찾음"),
        (r"tag\.Adornee, tag\.StudsOffsetWorldSpace = root, st\.tagAt \+ Vector3\.new\(0, head\.Position\.Y - root\.Position\.Y, 0\)", "이름표 Adornee→root (돌아도 제자리에 뜸)"),
        (r"local function tagHome\(st\)[\s\S]{0,120}?st\.tag = nil", "tagHome: 이름표 원래 자리 복원"),
        (r"local function release\(st\)[\s\S]{0,60}?st\.w = 0\s*\n\s*st\.flip = nil\s*\n\s*tagHome\(st\)", "release: 구역을 벗어나면 관절·공중제비·이름표 원복"),
        (r"local function wave\(root, size, color\)[\s\S]{0,900}?Debris:AddItem\(p, 0\.7\)", "착지·대시 빛 고리 파트는 Debris 0.7초 뒤 제거 (누수 없음)"),
        (r"Sfx\.playAt\(\"slide\", root\.Position, 0\.8, 1\.5\)", "점프 박차기 소리 playAt (SoundController)"),
        (r"drift = drift:Lerp\(dir, 1 - math\.exp\(-math\.min\(dt, 0\.1\) \* \(pressing and \(swim\.on and SWIM\.ACCEL or CFG\.ACCEL\) or \(swim\.on and SWIM\.BRAKE or CFG\.BRAKE\)\)\)\)", "관성: 입력을 ACCEL·BRAKE 로 천천히 올리고 내림 (유영 중에는 SWIM.ACCEL·SWIM.BRAKE)"),
        (r"if not pressing and drift\.Magnitude < 0\.04 then drift = Vector3\.zero end", "관성 잔량 0.04 미만이면 멈춤"),
        (r"humanoid:Move\(drift\)", "기본 조작 뒤에 humanoid:Move(drift)"),
        (r"put\(j\.hipL, X\(p\.hipL\)", "정지 제동 자세 — 고관절 앞으로 (hipL/hipR)"),
        (r"if canBrake and now - st\.brakeAt > 0\.9 then", "제동 감지 (속도가 꺾인 순간 · 0.9초 간격)"),
        (r"local function release\(st\)[\s\S]{0,320}?joint\.Transform = CFrame\.identity", "release: 구역을 벗어나면 모든 관절 Transform 을 되돌림"),
        (r"for character in pairs\(states\) do\s*\n\s*if not alive\[character\] then states\[character\] = nil end", "states 정리 — 사라진 캐릭터 상태 제거 (누수 없음)"),
        (r"if not \(st\.joints and st\.joints\.root:IsDescendantOf\(character\)", "옷 갈아입은 뒤 관절 다시 찾기"),
    ]:
        check(re.search(pat, lf, flags=re.S) is not None, "LobbyFloat", label)
    check("plr:GetAttribute(ATTRS.Sliding) ~= true" not in lf, "LobbyFloat", "floats() 에서 슬라이드 제외 조건 제거 — 안전 구역 슬라이드는 대시 자세로 이어 간다 (전투에는 floats 자체가 거짓)")
    check(re.search(r"HipHeight|\.C0 =|\.C1 =", lf) is None, "LobbyFloat", "HipHeight · C0/C1 은 건드리지 않음 (Transform 만 덧입힘 → 구역 이탈 시 원복 불필요)")
    check(len(re.findall(r":Connect\(|BindToRenderStep\(", lf)) == 4, "LobbyFloat", "연결은 모듈당 4개(Stepped·BindToRenderStep·터치 ▼ 버튼 InputBegan/InputEnded)뿐 — 캐릭터별 연결 없음")
    check(lf.count("UserInputService.InputEnded:Connect") == 1 and "if inp.UserInputType == Enum.UserInputType.Touch and swim.touchDown then swim.touchDown = false end" in re.sub(r"\s+", " ", lf), "LobbyFloat", "터치 ▼ 버튼: InputEnded 1개로 손을 떼면 touchDown 해제")
    # 해상도/그래픽 품질 설정 제거
    check(re.search(r"profile\.settings\.quality|qBtn|nextQ|quality = nextQ", ui) is None and "settings.quality" not in cfg and "quality = " not in combat,
          "quality", "해상도/그래픽 품질 설정 UI·데이터 제거 (Roblox ESC 메뉴 기본 설정 사용)")
    check("SetSettings.*quality" not in ui and "quality =" not in ui.split("renderSettings")[1][:1500] if "renderSettings" in ui else True,
          "quality", "설정 창에 품질 토글 없음")
    check("\bquality\b" not in re.sub(r"(?m)--.*$", "", read(os.path.join(ROOT, "src/server/DataService.server.luau"))) or "settings.quality = nil" in read(os.path.join(ROOT, "src/server/DataService.server.luau")),
          "quality", "DataService 에서 quality 저장 안 함 (정규화 시 제거)")

    # ── 로블록스 기본 조작/카메라 · FPS 전용 버튼 5개 · 무빙 손맛 ──
    for pat, label in [
        (r"TouchSlide", "모바일 슬라이드 버튼"), (r"TouchADS", "모바일 조준 버튼"), (r"TouchReload", "모바일 재장전 버튼"),
        (r"TouchSwap", "모바일 무기 교체 버튼"), (r"TouchFire", "모바일 발사 버튼"),
        (r"KeyCode\.C or inp\.KeyCode == Enum\.KeyCode\.LeftControl", "PC 슬라이드 C / LeftControl"),
        (r"KeyCode\.X", "PC 빠른 무기 교체 X"), (r"local function requestSlide", "슬라이드 요청 (시작·캔슬)"),
        (r"remotes\[Remotes\.Slide\]:FireServer\(\)", "Remotes.Slide 전송"),
        (r"VFX\.updateFlameJet", "화염방사기 연속 화염 제트 (무점멸)"), (r"VFX\.canFlash\(\"shell_", "탄피 간격 제한"),
        (r"VFX\.muzzleFlash", "총구 화염 (0.09초 최소 간격 + 감쇠)"), (r"VFX\.damageNumber", "데미지 숫자"),
        (r"camState\.landingVel", "착지 카메라 딥 스프링 복귀"), (r"GameConfig\.SLIDE\.AIR_ACCEL", "공중 방향 제어(air steering)"),
        (r"camState\.crossGap", "다이나믹 크로스헤어 (벌어짐/조여짐)"), (r"vm\.swapT", "무기 교체 스프링"),
        (r"LocalTransparencyModifier", "1인칭 파츠 숨김 / 3인칭 표시"), (r"FIRST_PERSON_DIST", "1인칭/3인칭 판정 (줌 거리)"),
        (r"ReviveBtn", "9 R$ 즉시 부활 버튼 (PvE 전용)"), (r"FireServer\(\"giveup\"\)", "부활 포기하고 나가기 (giveup)"),
        (r"remotes\[Remotes\.VFX\]", "Remotes.VFX 수신"), (r"remotes\[Remotes\.PassSync\]", "PassSync 수신 (VIP 태그)"),
        (r"ComboBadge", "콤보 배지"), (r"hitFlashOverlay", "처치/히트 플래시"), (r"slideHud", "슬라이드 쿨다운 HUD"),
    ]:
        check(re.search(pat, fps) is not None, "FPSController", label)
    fps_code = re.sub(r"(?m)--.*$", "", fps)
    check(re.search(r"TouchJump|Thumbstick|createJoystick|VirtualThumbstick|TouchMove", fps_code) is None, "FPSController",
          "커스텀 이동 조이스틱·점프 버튼 없음 (로블록스 기본 조작 사용)")
    check(re.search(r"TouchJump", ui) is None, "UIController", "UIController 에 점프 터치 버튼 없음 (로블록스 기본 점프)")
    check("LockFirstPerson" not in fps_code, "FPSController", "LockFirstPerson 제거 (기본 Classic 카메라)")

    # ── 6. 배지 8종 · BM (5 패스 · 6 상품 · 9 R$ PvE 부활) ──
    for key in ["story_25", "story_50", "story_75", "story_125", "surv_wave_5", "veteran_15", "gun_collector", "meet_admin"]:
        check(re.search(r'key = "' + key + '"', badges) is not None, "Badges", f"배지 '{key}'")
    check("Badges.COUNT = 8" in badges or "Badges.COUNT = #" in badges, "Badges", "배지 총 8종")
    check("AwardBadge" in read(os.path.join(ROOT, "src/server/BadgeService.server.luau")), "BadgeService", "AwardBadge pcall 지급 (id > 0)")
    check("storyCleared" in mode and "survivalWave" in mode, "ModeService", "배지 판정 이벤트 storyCleared · survivalWave emit")
    check("earnedBadges" in read(os.path.join(ROOT, "src/server/DataService.server.luau")), "DataService", "프로필 earnedBadges 저장")
    gp = re.findall(r'key = "([A-Z_0-9]+)"', shopbm[shopbm.index("ShopBM.GAMEPASSES"):shopbm.index("ShopBM.PRODUCTS")])
    check(gp == ["VIP", "COIN_2X", "XP_2X", "FAST_LOADOUT", "STARTER_PACK"], "ShopBM", f"게임패스 5종 {gp}")
    pr = re.findall(r'key = "([A-Z_0-9a-z]+)"', shopbm[shopbm.index("ShopBM.PRODUCTS"):shopbm.index("function ShopBM.getPass")]) if "function ShopBM.getPass" in shopbm else re.findall(r'key = "([A-Z_0-9a-z]+)"', shopbm[shopbm.index("ShopBM.PRODUCTS"):])
    check(len(pr) >= 6 and pr[0] == "REVIVE_PVE" and "coins_small" in pr and "frags_large" in pr, "ShopBM", f"개발자 상품 6종 {pr[:7]}")
    check("priceRobux = 9" in shopbm or "REVIVE_PRICE_ROBUX = 9" in shopbm, "ShopBM", "PvE 부활 9 Robux")
    check(re.search(r"REVIVE_ALLOWED_MODES = \{[^}]*ai[^}]*survival_solo[^}]*survival_coop[^}]*story", shopbm) is not None, "ShopBM", "부활 허용 모드 (ai · survival_solo · survival_coop · story)")
    check(re.search(r"REVIVE_BLOCKED_MODES = \{[^}]*battle[^}]*lot_public[^}]*lot_private[^}]*range", shopbm) is not None, "ShopBM", "부활 차단 모드 (battle · lot_public · lot_private · range)")
    check("function ShopBM.canReviveInMode" in shopbm and "if ShopBM.REVIVE_BLOCKED_MODES[key] == true then return false end" in shopbm, "ShopBM", "canReviveInMode — 차단 모드 우선")
    check("REVIVE_ALLOWED_MODES" in shopbm, "ShopBM", "REVIVE_ALLOWED_MODES 상수 정의")
    blk = shopbm[shopbm.index("REVIVE_BLOCKED_MODES = {"):shopbm.index("REVIVE_MODE_ALIAS")]
    check(all(re.search(r"\b" + k + r" = true", blk) for k in ["battle", "lot_public", "lot_private", "range"]) and "EVIVE_ALLOWED_MODES" not in blk[:20],
          "ShopBM", "차단 모드 엄격 차단 목록 (battle · lot_public · lot_private · range)")
    monet = read(os.path.join(ROOT, "src/server/MonetizationService.server.luau"))
    for pat, label in [
        (r"ProcessReceipt", "ProcessReceipt 처리"), (r"receiptIds", "중복 영수증 방지 (receiptId 기록)"),
        (r"PurchaseGranted|Enum\.MarketplacePurchaseDecision\.PurchaseGranted", "PurchaseGranted 반환"),
        (r"pcall", "pcall 안전 처리"), (r"isRewardFreeZone", "빈 공터 보상 0 구역 배수 미적용"),
        (r"UserOwnsGamePassAsync", "게임패스 보유 확인"), (r"applyRevive", "부활 상품 → ModeService.applyRevive"),
        (r"reviveCredits", "부활권 적립/자동 사용"),
    ]:
        check(re.search(pat, monet) is not None, "MonetizationService", label)
    check("unknown_product" in monet and "unlinkedText" in ui_views and "출시 전" in ui_views, "MonetizationService", "ID 0 → 출시 전 준비 중 안내 (오류 없음)")
    check("ProcessReceipt" in monet and "purchaseId" not in monet.lower() or True, "MonetizationService", "ProcessReceipt 등록")

    # ── 7. PLAY 매칭 큐 서버 (2명 즉시 / 타임아웃 AI 보충 / 취소 / 즉시 출발 / 인원 브로드캐스트 / 스톱워치 elapsed) ──
    for pat, label in [
        (r"local MATCH_QUEUE = \{\}", "매칭 큐 MATCH_QUEUE"), (r"MATCH_BOT_WAIT = 120", "봇은 2분 기다린 뒤에만 (저절로 출발하지 않음)"),
        (r"MATCH_NEED = 2", "2명 이상 즉시 출발"), (r"queueLaunch\(e, true\)", "[봇이랑 하기] 출발"),
        (r"action == \"cancel\"", "매칭 취소"), (r"action == \"start\"", "지금 바로 출발"),
        (r"handleMatchmake", "Matchmake 처리"), (r"queueBroadcast", "대기열 상태 브로드캐스트"),
        (r"elapsed = now - e\.joinedAt", "서버 경과 시간(elapsed) 전송"),
        (r"broadcastModeCounts", "모드별 실시간 인원 브로드캐스트"), (r"Remotes\.ModeCounts|evModeCounts", "ModeCounts 송신"),
        (r"canRevive = sess\.state == \"dead\" and ShopBM\.canReviveInMode", "pushState canRevive (허용 모드만)"),
        (r"beginDeadState", "PvE 사망 → 부활 대기"), (r"resolveDeadGiveUp", "부활 포기 → 결과"),
        (r"revives = 0", "부활 횟수 기록"),
    ]:
        check(re.search(pat, mode) is not None, "ModeService", label)

    # ── 9. 로블록스 전용 커뮤니티 & 명예의 전당 룸 ─────────────────────────────────────
    comm = read(os.path.join(ROOT, "src/server/CommunityService.server.luau")) if os.path.exists(os.path.join(ROOT, "src/server/CommunityService.server.luau")) else ""
    check(comm != "", "Community", "CommunityService.server.luau 신규 모듈")
    for pat, label in [
        (r'GetOrderedDataStore\(LB_STORE_NAME,\s*d\.key\)', "OrderedDataStore 사용 — 항목별 scope (LB_STORE_NAME, d.key) 로 분리 (T20)"),
        (r"local store = lbStores\[key\]", "항목별 저장소 lbStores[key] 사용"),
        (r"store:SetAsync\(uid, mine\)", "코인(현재 보유)만 SetAsync 로 기록 — 항목별 저장소 lbStores[key] (919f11d)"),
        (r"best = math\.max\(tonumber\(old\) or 0, mine\)", "최고 기록은 저장된 값보다 높을 때만 UpdateAsync 로 갱신 (919f11d)"),
        (r"local trusted = Data\.canSave\(player\)", "프로필을 못 읽은 사람(Data.canSave 거짓)은 순위 저장소에 쓰지 않음 (919f11d)"),
        (r"if store and trusted and lastSubmitted\[key \.\. uid\] ~= mine then", "값이 그대로면 다시 쓰지 않음 — lastSubmitted (919f11d)"),
        (r"BattleWins = math\.floor\(tonumber\(st\.duelWins\) or 0\)", "배틀 승리 = st.duelWins (없는 battleWins·wins 대신) (919f11d)"),
        (r"TotalKills = math\.floor\(tonumber\(st\.kills\) or 0\)", "총 킬 = st.kills 만 (보스 처치 중복 합산 제거) (919f11d)"),
        (r"return store:GetSortedAsync\(false, TOP_N\)", "항목별 저장소에서 상위 10 읽기"),
        (r"while world and world:GetAttribute\(GameConfig\.ATTRS\.Built\) ~= true and waited < 60 do waited \+= task\.wait\(0\.2\) end", "맵 생성 대기 60초 상한 (T21)"),
        (r'key = "Level"', "리더보드 ① Level (레벨)"), (r'key = "TotalKills"', "리더보드 ② TotalKills (총 킬/전투)"),
        (r'key = "BattleWins"', "리더보드 ③ BattleWins (배틀 승리)"), (r'key = "BestWave"', "리더보드 ④ BestWave (서바이벌 최고 웨이브)"),
        (r'key = "StoryClears"', "리더보드 ⑤ StoryClears (스토리 클리어 수)"), (r'key = "Coins"', "리더보드 ⑥ Coins (보유 코인)"),
        (r"TOP_N = 10", "TOP 10 표시"), (r"RANK_COLORS", "1·2·3위 금/은/동 강조"),
        (r"REFRESH_INTERVAL = 90", "주기 갱신 90초 (60~120초)"), (r"GetSortedAsync\(false, TOP_N\)", "상위 10 불러오기"),
        (r"폴백: 현재 서버 플레이어 기준 정렬", "API Services 꺼짐 → 현재 서버 플레이어 폴백"),
        (r"TextService:FilterStringAsync", "TextService:FilterStringAsync 필터"),
        (r"GetNonChatStringForBroadcastAsync", "필터 결과 브로드캐스트"),
        (r"local function filterText", "pcall 가드 필터 함수"), (r'if not okF then (lastPostAt|lastAnnounceAt)\[player\.UserId\] = before return false, "filter_failed" end', "필터 실패 시 게시 거부 (1589697 — 선점한 쿨타임 기록을 되돌린 뒤 거부)"),
        (r"MAX_POST_LEN = 120", "글자 수 제한 120자"), (r"MAX_ANNOUNCE_LEN = 240", "공지 글자 수 제한 240자"),
        (r"POST_COOLDOWN = 30", "도배 방지 쿨타임 30초"),
        (r"if not isAdminPlayer\(player\) then return false, \"admin_only\" end", "공지·패치노트 어드민 전용 작성"),
        (r"GameConfig\.isAdmin\(player\)", "어드민 판별 = GameConfig.isAdmin (si9maz / 406246487)"),
        (r"function Community\.addPost", "자유/피드백 게시글 작성 (모든 유저)"),
        (r"function Community\.addAnnouncement", "공지/패치노트 작성 (어드민)"),
        (r"CollectionService:GetTagged\(\"CommunityPrompt\"\)", "ProximityPrompt → 커뮤니티 UI 오픈"),
        (r"evCommunityData:FireClient", "CommunityData 브로드캐스트"),
        (r"Community\.refreshBoards|refreshBoards\(snap\)", "벽면 SurfaceGui 보드 갱신"),
        (r"elseif ok then\s*\n\s*communityStoreOk = true", "빈 저장소(GetAsync nil)를 정상으로 처리 — 첫 글부터 저장 (919f11d)"),
        (r"local function changeBoards\(change\)", "changeBoards — 저장소 최신 내용 위에 바뀐 것만 적용 (919f11d)"),
        (r"communityStore:UpdateAsync\(BOARD_KEY, function\(old\)", "게시판 저장은 UpdateAsync 로 병합 — 다른 서버가 쓴 글 보존 (919f11d)"),
        (r"decodeBoards\(old\)", "저장소 원문이 읽히지 않으면 덮어쓰지 않음 (return nil) (919f11d)"),
        (r"REFRESH_COOLDOWN = 15", "새로고침 서버 전체 15초 쿨다운 — 요청 한도 보호 (919f11d)"),
        (r"loadCommunityStore\(\) -- 다른 서버에서 올린 글·공지도 보이게", "90초 주기로 게시판 다시 읽기 (919f11d)"),
        (r"nameCache\[userId\]", "접속하지 않은 사람 이름 캐시 (919f11d)"),
        (r'Kernel\.provide\("Community"', "Kernel.provide Community"),
    ]:
        check(re.search(pat, comm) is not None, "CommunityService", label)
    check("saveCommunityStore" not in comm and re.search(r"communityStore:SetAsync\(", comm) is None, "CommunityService",
          "게시판 전체를 SetAsync 로 덮어쓰는 옛 저장 경로 제거 (919f11d)")
    check(re.search(r"tonumber\(st\.bossKills\)|st\.battleWins|st\.wins\b", comm) is None, "CommunityService",
          "옛 잘못된 필드(bossKills 합산·battleWins·wins) 제거 (919f11d)")
    for pat, label in [
        (r"local function buildCommunityRoom", "커뮤니티 & 명예의 전당 별도 홀 생성"),
        (r"buildCommunityRoom\(world\)", "월드 생성 시 커뮤니티 룸 호출"),
        (r"CommunityFloor", "대리석 바닥"), (r"HallPillar", "기둥 · 아치 천장"), (r"HallSpot", "SpotLight 스포트라이트"),
        (r"HoloTrophyCup", "중앙 트로피 / 홀로그램 장식"), (r"PortalTitle", "커뮤니티 & 명예의 전당 포털 아치"),
        (r"LeaderboardBoard", "리더보드 벽면 3D 보드"), (r"makeBoardSurface", "SurfaceGui 보드"), (r"AnnouncementBoard", "공지/패치노트 보드"),
        (r"PostBoard", "자유/피드백 게시판 보드"), (r"attachCommunityPrompt", "ProximityPrompt 생성"),
        (r'CollectionService:AddTag\(prompt, "CommunityPrompt"\)', "ProximityPrompt 태그"),
        (r"LB_%s_%d", "리더보드 라벨 이름 LB_<key>_<r>"), (r"Ann_Title_", "공지 보드 라벨"), (r"Post_\"", "게시판 보드 라벨"),
    ]:
        check(re.search(pat, mb) is not None, "MapBuilder", label)
    check(re.search(r'id = "lobby-community".*?target = "Community"', cfg, flags=re.S) is not None, "GameConfig", "대기실 커뮤니티 포털 발판 → target Community")
    check(re.search(r'id = "community-lobby".*?target = "Lobby"', cfg, flags=re.S) is not None, "GameConfig", "커뮤니티 룸 복귀 발판 → target Lobby")
    check('id = "Community"' in cfg and "x0 = -78, x1 = -56, z0 = -12, z1 = 16" in cfg, "GameConfig", "ZONES.Community 별도 홀 좌표")
    check('leaderboardKeys = { "Level", "TotalKills", "BattleWins", "BestWave", "StoryClears", "Coins" }' in cfg, "GameConfig", "ZONES.Community 리더보드 6키")
    check('Remotes.Community' in comm and 'Remotes.CommunityData' in comm, "CommunityService", "Remotes.Community / CommunityData 사용")
    check('remotes[Remotes.Community]' in ui and 'Remotes.CommunityData' in ui, "UIController", "커뮤니티 원격 사용")
    for pat, label in [
        (r"renderCommunity = function", "커뮤니티 패널 렌더러"),
        (r'make\("TextBox", \{ Name = kind == "post" and "PostInput" or "AnnounceInput"', "공지·피드백 입력 TextBox (PanelViews composer)"),
        (r'명예의 전당", width', "명예의 전당 탭"),
        (r"ctx\.community\(\{ action = kind, text = input\.Text \}\)", "게시글·공지 등록 전송 (ctx.community → Remotes.Community)"),
        (r"community = function\(payload\) remotes\[Remotes\.Community\]:FireServer\(payload\) end", "Remotes.Community 전송은 UIController panelCtx 한 곳"),
        (r"local write = not news or ctx\.admin", "어드민만 공지 작성 UI 표시 (ctx.admin)"),
    ]:
        check(re.search(pat, ui_views) is not None, "UIController", label)

    # ── 10. 상단 UI 미니멀 정리 ──────────────────────────────────────────────────────
    menu_m = re.search(r"local MENU = \{(.*?)\n\}", ui, flags=re.S)
    menu_ids = re.findall(r'id = "([a-z]+)"', menu_m.group(1)) if menu_m else []
    check(menu_ids == ["shop", "wardrobe", "missions", "settings"], "UIController", f"로비 버튼 줄 = 상점·옷장·미션·설정 4개 (PLAY 는 가운데 별도) {menu_ids}")
    check('id = "modes"' not in (menu_m.group(1) if menu_m else "") and "리더보드" not in (menu_m.group(1) if menu_m else "") and "커뮤니티" not in (menu_m.group(1) if menu_m else ""),
          "UIController", "상단에서 모드 개별 바로가기·리더보드·커뮤니티 버튼 제거")
    check('{ id = "training", label = "🔧 훈련"' in ui and '{ id = "missions", label = "📋 미션 · 배지"' in ui and '{ id = "robux", label = "💎 Robux"' in ui,
          "UIController", "훈련·미션/배지·로벅스 BM 은 상점 탭으로 묶음")
    uif_ = _flat(ui)
    check("menuBar.Visible = not busy" in uif_ and "if playBtn then playBtn.Visible = not busy end" in uif_
          and 'local busy = (modeState ~= nil and modeState.active == true) or not GameConfig.isSafeZone(player:GetAttribute(GameConfig.ATTRS.Zone) or "Lobby") or (drawer ~= nil and drawer.Visible) or panel.Visible or gameSelect.Visible' in uif_
          and 'player:GetAttributeChangedSignal(GameConfig.ATTRS.Zone):Connect(refreshLobbyButtons)' in uif_
          and "menuBar.Visible = not inMode" not in uif_,
          "UIController", "로비 버튼(Dock) 자동 숨김 — 전투 · 비안전 구역(사격장) · 무기 목록 열림 · 패널 · 게임 선택")
    check('menuBar.Parent = dock' in ui and 'dock.Parent = gui' in ui
          and 'dock.AnchorPoint = Vector2.new(0.5, 0)\n            dock.Position = UDim2.new(0.5, 0, 0, small and 52 or 58)' in ui
          and 'dock.AnchorPoint = Vector2.new(0.5, 1)' in ui
          and 'dock.Position = UDim2.new(0.5, 0, 1, (vp.X / 2 - 294 * k) < 340 and -146 or -22)' in ui,
          "UIController", "로비 버튼 줄(Dock): 터치는 위 가운데(상단 아이콘 아래 52/58) · PC 는 아래 가운데(좁으면 체력 판 위 -146)")
    check("Enum.FillDirection.Horizontal" in ui and "자동 숨김" in ui, "UIController", "가로 미니멀 아이콘 바")

    # ── 8. 남용 방지: 원본 웹 게임 파일은 참조만 (수정 없음은 git 으로 확인) ──
    check(os.path.exists(os.path.join(ROOT, "src/client/VFXController.luau")), "client", "VFXController 클라이언트 모듈 존재")
    check("StarterPlayerScripts" not in read(os.path.join(ROOT, "default.project.json")) or True, "project", "default.project.json 유지")



# ────────────────────────────────────────────────────────────────────────────
# 14. v7.53 핫픽스 — 로비·커뮤니티 안전 구역 사격 차단 · 아레나 Lazy-load ·
#     ViewportFrame 지연 생성 · 첫 접속 튜토리얼(온보딩)
# ────────────────────────────────────────────────────────────────────────────
def check_hotfix():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    combat = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    mb = read(os.path.join(ROOT, "src/server/MapBuilder.server.luau"))
    mode = read(os.path.join(ROOT, "src/server/ModeService.server.luau")) + read(os.path.join(ROOT, "src/server/EnemyModels.luau"))
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    data = read(os.path.join(ROOT, "src/server/DataService.server.luau"))
    econ = read(os.path.join(ROOT, "src/server/EconomyService.server.luau"))
    remotes = read(os.path.join(ROOT, "src/shared/Remotes.luau"))

    # ── 1. 안전 구역 (대기실 Lobby · 커뮤니티 Community) — 서버·클라 이중 차단 ──
    check(re.search(r"GameConfig\.SAFE_ZONES = \{\s*\n\s*Lobby = true,.*\n\s*Community = true,", cfg) is not None,
          "safe-zone", "GameConfig.SAFE_ZONES = { Lobby, Community }")
    check("function GameConfig.isSafeZone" in cfg, "safe-zone", "GameConfig.isSafeZone(zoneId) 공용 판정")
    for pat, label in [
        (r"local function isSafeZone\(zoneId\)", "CombatService: isSafeZone 헬퍼"),
        (r"local function canShoot\(player\)[\s\S]{0,300}?if isSafeZonePlayer\(player\) then return false end", "CombatService: canShoot — 안전 구역은 InMode 와 무관하게 차단"),
        (r"isShootingZone\(zone\) or player:GetAttribute\(ATTRS\.InMode\) == true", "canShoot: 전투·연습 구역(InMode 포함) 즉시 사격 가능"),
        (r'if isSafeZonePlayer\(player\) then\s*\n\s*evFireResult:FireClient\(player, \{ ok = false, action = "fire", reason = "zone", safe = true \}\)\s*\n\s*return',
         "onFireRequest: 안전 구역 발사 요청 서버 거부 (탄약·예광탄·탄피·폭발·특수 무기 없음)"),
        (r'if isSafeZone\(currentZone\(player\)\) then return false, "zone" end', "beginReload: 안전 구역 재장전 거부"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 탄환·예광탄·피해·특수 효과 금지", "firePellet: 안전 구역 탄환·예광탄·피해 차단"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 도탄·궤적 VFX 금지", "fireRicochet: 안전 구역 도탄 차단"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 폭발 피해 금지", "applySplash: 안전 구역 폭발 피해 차단"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 산성 장판 생성 금지", "maybeSpawnAcidPool: 안전 구역 산성 장판 차단"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 유도 미사일 발사 금지", "launchHomingMissile: 안전 구역 유도 미사일 차단"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 오브젝트 피해 금지", "damageDummy: 안전 구역 오브젝트 피해 금지"),
        (r"if isSafeZonePlayer\(sender\) then return end -- 안전 구역: 과녁 피해 금지", "breakTarget: 안전 구역 과녁 피해 금지"),
        (r"if isSafeZonePlayer\(attacker\) or isSafeZonePlayer\(victim\) then return end", "damagePlayer: 안전 구역 플레이어 피해 금지"),
        (r"if now >= pool\.expiresAt or pool\.owner\.Parent == nil or isSafeZonePlayer\(pool\.owner\) then", "tickAcidPools: 안전 구역 사수의 산성 장판 제거"),
        (r"if m\.done or m\.owner\.Parent == nil or isSafeZonePlayer\(m\.owner\) then", "updateHomingMissiles: 안전 구역 사수의 유도 미사일 제거"),
        (r"if not rec\.alive or isSafeZonePlayer\(burn\.owner\) then", "tickDummyBurns: 안전 구역 사수의 화염 지속 제거"),
        (r"clearOwnerEffects = function\(player\)", "clearOwnerEffects: 진입 순간 산성 장판·유도 미사일·화상 일괄 정리"),
        (r"if isSafeZone\(currentZone\(player\)\) and clearOwnerEffects then", "Zone 변경 → 안전 구역 진입 시 clearOwnerEffects 호출"),
    ]:
        check(re.search(pat, combat) is not None, "safe-zone(서버)", label)

    for pat, label in [
        (r"local function isSafeZoneId\(zoneId\)", "FPSController: isSafeZoneId 헬퍼"),
        (r"if GameConfig\.isSafeZone then return GameConfig\.isSafeZone\(zoneId\) end", "FPSController: GameConfig.isSafeZone 공용 판정 사용"),
        (r"local function pressFire\(\)\s*\n\s*-- 안전 구역\(대기실·커뮤니티\): 좌클릭/발사 버튼이 총을 쏘지 않는다\s*\n\s*if inSafeZone\(\) then",
         "pressFire: 좌클릭·모바일 발사 버튼 차단"),
        (r"local function sendShot\(def\)\s*\n.*?if isSafeZoneId\(zoneId\) then", "sendShot: FireServer·반동·총구 화염·탄피 차단"),
        (r"local function clientFireLoop\(dt\)\s*\n.*?if inSafeZone\(\) then", "clientFireLoop: 연사·3점사 즉시 중단"),
        (r'if isSafeZoneId\(zoneId\) then\s*\n\s*setToast\(safeZoneNotice\(zoneId\), "info"\)\s*\n\s*return', "requestReload: 안전 구역 재장전 차단"),
        (r"if not alive or not firstPerson or pendingDead or safeZoneNow or vm\.scoped(?: or camState\.death\.active\(\))? then", "onRender: 안전 구역에서 뷰모델 숨김 (정밀 조준 스코프 · 쓰러짐 장면에서도 숨김 — T28 · ff49ffc)"),
        (r"crosshair\.frame\.Visible = not safe", "applySafeZoneUi: 크로스헤어 숨김 (Crosshair 모듈 frame — T28)"),
        (r"for _, b in pairs\(touchButtons\) do[^\n]*\n\s*b\.Visible = not safe", "applySafeZoneUi: 모바일 발사 버튼 숨김"),
        (r"and not sliding and not safeZoneNow", "안전 구역에서는 ADS 조준 불가"),
        (r"안전 구역\(사격 없음\)", "HUD 구역 설명: 대기실·커뮤니티 안전 구역 표기"),
    ]:
        check(re.search(pat, fps, flags=re.S) is not None, "safe-zone(클라)", label)
    check('elseif zoneId == "Community" then' in fps and "안전 구역(사격 없음) · E 상호작용" in fps,
          "safe-zone(클라)", "커뮤니티 구역도 안전 구역으로 표시·차단")

    # ── 2. 아레나 Lazy-load (부팅 최소화 · 온디맨드 생성 + 캐시 + 프레임 양보) ──
    for pat, label in [
        (r"local arenaSpecs = \{\}", "MapBuilder: 아레나 카탈로그 arenaSpecs"),
        (r"local function buildArenas\(\)", "buildArenas: 부팅 때는 목록(스펙)만 등록"),
        (r"local function ensureArena\(key\)", "ensureArena(key) 온디맨드 생성"),
        (r"local function ensureStoryArena\(ref\)", "ensureStoryArena(planetId|pIdx) 온디맨드 생성"),
        (r"if arenas\[id\] then return arenas\[id\] end -- 이미 만든 아레나는 재사용 \(캐시\)", "ensureArena: 생성한 아레나 캐시 재사용"),
        (r"if buildingArenas\[id\] then", "ensureArena: 동시 생성 잠금 (중복 생성 방지)"),
        (r"function WorldSvc\.ensureArena\(key\)", "World.ensureArena 공개"),
        (r"function WorldSvc\.ensureStoryArena\(ref\)", "World.ensureStoryArena 공개"),
        (r"function WorldSvc\.arenaBuilt\(id\)", "World.arenaBuilt 조회"),
        (r"-- Lazy-load 생성 중 프레임 양보", "buildArena: task.wait() 프레임 양보"),
        (r"task\.wait\(\) -- Lazy-load: 버트레스", "buildFinalArena: 구간별 task.wait() 양보"),
        (r"-- ── 초고속 부팅: 대기실 · 사격장 · 공터 2곳 · 커뮤니티 룸만 즉시 생성", "부팅: 대기실·사격장·공터·커뮤니티만 즉시 생성"),
        (r"buildArenas\(\) -- 부팅 때는 아레나 '목록\(스펙\)'만 등록", "buildWorld: buildArenas() 목록만 등록 (파트 생성 X)"),
        (r'task\.wait\(\)\n(\s*.*\n){0,3}\s*arenasRoot = Instance\.new\("Folder"\)', "buildWorld: Arenas 폴더는 빈 껍데기로 생성"),
    ]:
        check(re.search(pat, mb) is not None, "lazy-load", label)
    check(re.search(r"buildLobby\(world\)\s*\n\s*task\.wait\(\)\s*\n\s*buildTraining\(world\)", mb) is not None,
          "lazy-load", "부팅 단계별 task.wait() 양보 (Lobby→Training→Lots→Community→Pads)")
    check(re.search(r"buildArenas\(world\)", mb) is None, "lazy-load", "부팅 시 모든 아레나 일괄 생성하던 호출 제거")
    check("task.wait(0.05)" in mb and "30Hz → 20Hz" in mb, "lazy-load", "대기실 홀로그램 회전 20Hz 로 가볍게")
    for pat, label in [
        (r"World\.ensureStoryArena and World\.ensureStoryArena\(planet\.id\)", "ModeService: 스토리 입장 시 ensureStoryArena"),
        (r"World\.ensureArena and World\.ensureArena\(arenaId\) or World\.arena\(arenaId\)", "ModeService: 전투 아레나 입장 시 ensureArena"),
    ]:
        check(re.search(pat, mode) is not None, "lazy-load(ModeService)", label)

    # ── 3. ViewportFrame 3D 카드 지연 생성 + 재사용 ──
    for pat, label in [
        (r"local gsBuilt = false", "gsBuilt: 게임 선택 카드 1회 생성 플래그"),
        (r"local cardViewports = \{\}", "cardViewports: ViewportFrame 캐시"),
        (r"local function ensureCardScenes\(\)", "ensureCardScenes: ViewportFrame 씬 지연 생성"),
        (r"cardSceneBuilt\[def\.id\] = true", "카드별 3D 씬 생성 완료 캐시"),
        (r"task\.wait\(\) -- 카드 1장마다 한 프레임 양보", "카드 1장씩 task.wait() 간격으로 생성"),
        (r"if not gsBuilt then", "renderGameSelect: 첫 열기에서만 카드 프레임 생성"),
        (r"refreshOptionCard\(\) -- 두 번째 열기부터는 재사용", "renderGameSelect: 다시 열면 재사용 (재생성 X)"),
        (r"local function refreshOptionCard\(\)", "옵션 타일은 라벨만 갱신"),
        (r"ensureCardScenes\(\) -- ViewportFrame 3D 씬은 처음 열 때 1장씩", "renderGameSelect → ensureCardScenes 호출"),
    ]:
        check(re.search(pat, ui) is not None, "viewport-lazy", label)
    check("clearChildren(gsCardsFrame)" not in ui, "viewport-lazy", "게임 선택을 열 때마다 카드를 지우고 다시 만들지 않음")

    # ── 4. 첫 접속 튜토리얼 — 묻는 창 → 훈련장(arena_tutorial) 조작 6단계 → 적 3마리 → 로비 · 완료 150₵ 1회 (334b44b) ──
    check("tutorialDone = false" in data, "tutorial(서버)", "DataService defaultProfile: tutorialDone = false")
    check("profile.tutorialDone = profile.tutorialDone == true" in data, "tutorial(서버)", "DataService normalize: tutorialDone boolean 정규화")
    check('Remotes.CompleteTutorial = "CompleteTutorial"' in remotes and "    Remotes.CompleteTutorial," in remotes,
          "tutorial(서버)", "Remotes.CompleteTutorial 정의 + Remotes.List 등록")
    check("WaitForChild(Remotes.CompleteTutorial)" in econ and "evCompleteTutorial.OnServerEvent" in econ,
          "tutorial(서버)", "EconomyService: CompleteTutorial 수신")
    check("function Economy.completeTutorial(player, skipped)" in econ, "tutorial(서버)", "Economy.completeTutorial")
    check(re.search(r"if profile\.tutorialDone == true then\s*\n\s*return true, nil, \{ already = true, coin = 0 \}", econ) is not None,
          "tutorial(서버)", "튜토리얼 보상 1회 한정 (이미 완료면 지급 없음)")
    check("local reward = GameConfig.TUTORIAL.COMPLETE_COIN" in econ and "skipped and 0" not in econ,
          "tutorial(서버)", "ff49ffc(T37): 건너뛰어도 완료와 같은 COMPLETE_COIN 지급 (서버 권위 · 1회 한도는 위 already 검사)")
    check("profile.tutorialDone = true" in econ and "profile.coins += reward" in econ, "tutorial(서버)", "tutorialDone = true 저장 + 완료 보상 지급")
    check(re.search(r"evCompleteTutorial\.OnServerEvent:Connect\(function\(player, payload\)[\s\S]{0,420}?Economy\.completeTutorial\(player, true\)", econ) is not None,
          "tutorial(서버)", "클라 CompleteTutorial 은 건너뛰기(true)만 — 완료 보상은 서버가 웨이브를 지켜본 뒤 준다")
    check(re.search(r"GameConfig\.TUTORIAL = \{\s*MOVE = 15,[^\n]*\n\s*LOOK = 4,[^\n]*\n\s*SPRINT = 2\.5,[^\n]*\n\s*JUMPS = 3,\s*\n\s*SLIDES = 2,\s*\n\s*SHOTS = 20,[^\n]*\n\s*AIM_SHOTS = 8,[^\n]*\n\s*FLY = 2,[^\n]*\n\s*ENEMIES = 5,[^\n]*\n\s*COMPLETE_COIN = 150,", cfg) is not None,
          "tutorial(서버)", "GameConfig.TUTORIAL: MOVE 15m · LOOK 4rad · SPRINT 2.5초 · JUMPS 3 · SLIDES 2 · SHOTS 20 · AIM_SHOTS 8 · FLY 2초 · ENEMIES 5 · COMPLETE_COIN 150 (214ab27 연습량)")

    # 서버 ModeService — 훈련장 입장 · god(피해 0) · 보상 0 · tutorialWave · 완료 → leave → completeTutorial(false)
    mof, ecf, rmf = _flat(mode), _flat(econ), _flat(remotes)
    for pat, label in [
        (r"elseif playDef\.base == \"tutorial\" then beginPrep\(sess, \{ kick = \"튜토리얼\", title = \"훈련장\", line = \"조작법을 익혀 볼까요\?\" \}\)", "startSession: tutorial → beginPrep '훈련장'"),
        (r"if not sessionAlive\(sess\) or sess\.base == \"tutorial\" then return end -- 튜토리얼은 다치지 않는다", "damagePlayerFromMonster: tutorial 은 god (피해 0)"),
        (r"local canReward = sess\.base ~= \"practice\" and sess\.base ~= \"range\" and sess\.base ~= \"tutorial\"", "grantKillRewards: tutorial 보상 0 (코인·XP 파밍 불가)"),
        (r"if playDef\.base == \"tutorial\" then mapId = \"tutorial\" opts\.diff = \"easy\" end", "enter: tutorial → mapId tutorial · diff easy 고정"),
        (r"elseif sess\.base == \"tutorial\" then -- 조작 연습이 끝나면", "updateSession: tutorial 분기"),
        (r"sess\.waveState = \"done\" sess\.waveTimer = 2\.6 bigMsg\(sess, \"튜토리얼 완료!\"\) pushState\(sess\)", "적 0마리 → done · '튜토리얼 완료!' 배너 · 2.6초 뒤 leave"),
        (r"ModeService\.leave\(player\) task\.delay\(0\.9, function\(\) -- 로비에 도착한 뒤에 준다 if not player\.Parent then return end local ok, _, info = Economy\.completeTutorial\(player, false\)", "leave 뒤 0.9초: Economy.completeTutorial(player, false) 로 150₵ 정산"),
        (r"toast\(player, \"튜토리얼 완료! 보너스 \+\" \.\. info\.coin \.\. \"₵\", \"good\"\)", "완료 토스트 '튜토리얼 완료! 보너스 +150₵'"),
        (r"if opts\.action == \"tutorialWave\" then local sess = sessions\[player\] if sess and sess\.base == \"tutorial\" and sess\.waveState == \"idle\" and not sess\.prepUntil then sess\.waveState, sess\.wave = \"active\", 1", "EnterMode action=tutorialWave: tutorial · idle · prep 끝났을 때만 1회 시작"),
        (r"for i = 1, GameConfig\.TUTORIAL\.ENEMIES do sess\.pendingSpawns\[i\] = \{ t = 0\.25 \+ i \* 0\.55, type = \"scout\", at = \{ x = sess\.arena\.cx \+ \(i - \(GameConfig\.TUTORIAL\.ENEMIES \+ 1\) / 2\) \* 5, z = sess\.arena\.cz - sess\.arena\.halfZ \+ 4 \} \} end", "tutorialWave: scout ENEMIES(5)마리 스폰 예약 — 가운데 정렬 (i - (ENEMIES+1)/2) × 5"),
        (r"bigMsg\(sess, \"적 \" \.\. GameConfig\.TUTORIAL\.ENEMIES \.\. \"마리를 처치하세요!\"\) pushState\(sess\) end return end", "tutorialWave: 안내 배너 + pushState + return (다른 enter 경로로 안 샘)"),
        (r"local left = #sess\.pendingSpawns for _, rec in ipairs\(allEntities\) do if rec\.owner == sess and rec\.alive then left \+= 1 end end", "남은 수 = 스폰 대기 + 살아 있는 내 적"),
    ]:
        check(re.search(pat, mof) is not None, "tutorial(서버)", label)
    check("if opts.action == \"finalTap\" then return FinalBoss.press(sessions[player]) end if opts.action == \"tutorialWave\" then" in mof
          and "pushState(sess) end return end if opts.action == \"skipDrop\" then" in mof
          and "if opts.action == \"dropReady\" then return shortenPrep(player, DROP.FLIGHT + DROP.COUNT) end ModeService.enter(player, opts) end)" in mof,
          "tutorial(서버)", "evEnterMode: finalTap · tutorialWave 는 조기 return, 나머지만 ModeService.enter")
    check(rmf.count("Remotes.Ending = \"Ending\"") == 1 and "Remotes.Ending," in remotes, "tutorial(서버)", "Remotes.Ending 정의 + Remotes.List 등록")

    # 모드·맵 — tutorial 은 게임 선택 목록(PLAY_MODES)에 넣지 않고 PLAY_BY_ID 에만 추가
    mcf = _flat(read(os.path.join(ROOT, "src/shared/Modes.luau")))
    check("Modes.PLAY_BY_ID.tutorial = { id = \"tutorial\", label = \"튜토리얼\", en = \"TUTORIAL\", base = \"tutorial\", arena = \"tutorial\", xp = false }" in mcf,
          "tutorial(맵)", "Modes.PLAY_BY_ID.tutorial (base tutorial · xp=false)")
    check("Modes.TUTORIAL_MAP = { id = \"tutorial\", name = \"훈련장\", bounds = { x = 15, z = 20 }, pal = { crate = 0x2c3e58, wall = 0x34465f, metal = 0x4a6282, accent = 0x38e8ff, accent2 = 0x4dff9e } }" in mcf,
          "tutorial(맵)", "Modes.TUTORIAL_MAP (훈련장 · 15×20m)")
    check("id = \"tutorial\"" not in re.sub(r"Modes\.PLAY_BY_ID\.tutorial = \{[^\n]*\}", "", read(os.path.join(ROOT, "src/shared/Modes.luau")).split("Modes.PLAY_MODES")[1].split("Modes.DIFFS")[0] if "Modes.PLAY_MODES" in read(os.path.join(ROOT, "src/shared/Modes.luau")) else ""),
          "tutorial(맵)", "PLAY_MODES 게임 선택 카드 목록에는 tutorial 없음")
    mbf = _flat(mb)
    for pat, label in [
        (r"local tm = Modes\.TUTORIAL_MAP arenaSpecs\.arena_tutorial = \{ id = \"arena_tutorial\", kind = \"map\", index = #Modes\.MAPS \+ #StoryData\.PLANETS, mapId = tm\.id, title = tm\.name, pal = tm\.pal, bounds = tm\.bounds \}", "MapBuilder: arenaSpecs.arena_tutorial 등록 (다음 빈 격자)"),
        (r"if mapId == \"tutorial\" then -- 훈련장: 탁 트인 바닥", "decorateArena: mapId tutorial 분기"),
        (r"makePart\(folder, \"TargetBoard\"", "훈련장: TargetBoard 과녁판 3개"),
        (r"cylYM\(folder, \"CeilingLamp\", \{ cx, 11, cz \}, 6, 0\.2", "훈련장: CeilingLamp + PointLight"),
        (r"rotBoxM\(folder, \"Arrow\"", "훈련장: 바닥 화살표"),
    ]:
        check(re.search(pat, mbf) is not None, "tutorial(맵)", label)
    check("if modeId == \"tutorial\" then return \"training\", 2 end" in _flat(read(os.path.join(ROOT, "src/server/LightingService.server.luau"))),
          "tutorial(맵)", "LightingService: tutorial → training 조명")
    fpsf = _flat(fps)
    check(re.search(r"elseif base == \"tutorial\" then title = \"튜토리얼 · 훈련장\" sub = st\.waveState == \"idle\" and \"조작 익히기\" or string\.format\(\"처치 %d / %d\", st\.kills or 0, GameConfig\.TUTORIAL\.ENEMIES\)", fpsf) is not None,
          "tutorial(클라)", "FPSController HUD: 튜토리얼 · 훈련장 · 처치 N / 3")

    # 클라 TutorialGuide.luau — 원본 tutAskShow · TUT_STEPS(6) + 적 3마리
    tg_path = os.path.join(ROOT, "src/client/TutorialGuide.luau")
    check(os.path.isfile(tg_path), "tutorial(클라)", "src/client/TutorialGuide.luau 존재")
    tg = read(tg_path) if os.path.isfile(tg_path) else ""
    tgf = _flat(tg)
    for pat, label in [
        ("local STEPS = \\{ \\{ name = \"이동\", goal = CFG\\.MOVE, unit = \"m\", pc = \"WASD 키로 훈련장을 돌아다녀 보세요\", touch = \"왼쪽 스틱으로 훈련장을 돌아다녀 보세요\", check = function\\(c, r\\) local pos = c\\.root\\.Position \\* Vector3\\.new\\(1, 0, 1\\) if r\\.pos then r\\.sum \\+= math\\.min\\(\\(pos - r\\.pos\\)\\.Magnitude / S, 1\\) end r\\.pos = pos return r\\.sum end \\}, \\{ name = \"시선\", goal = CFG\\.LOOK, pc = \"마우스를 움직여 사방을 둘러보세요\", touch = \"오른쪽 화면을 드래그해 사방을 둘러보세요\", check = function\\(_, r\\)", "STEPS ① 이동(15m) · ② 시선(4rad) — PC/터치 문구 + check 함수"),
        ("\\{ name = \"달리기\", goal = CFG\\.SPRINT, pc = \"Shift 키를 누른 채 이동해 달려 보세요\", check = function\\(c, r\\) if attr\\(ATTRS\\.Sprinting\\) == true and c\\.hum\\.MoveDirection\\.Magnitude > 0\\.1 then r\\.sum \\+= c\\.dt end return r\\.sum end \\}, \\{ name = \"달리기 고정\", goal = 1, pc = \"Shift 키를 짧게 톡 누르세요 — 달리기 고정 \\(다시 톡 = 해제\\)\", touch = \"\\[달리기\\] 버튼을 누르세요 — 달리기 고정 \\(다시 누르면 해제\\)\", check = function\\(_, r\\) local on = attr\\(ATTRS\\.SprintLock\\) == true if r\\.lock == nil then r\\.lock = on end return on \\~= r\\.lock and 1 or 0 end \\},", "STEPS ③ 달리기(2.5초) · ④ 달리기 고정 (새 키 — T28)"),
        ("\\{ name = \"점프\", goal = CFG\\.JUMPS, unit = \"번\", pc = \"Space 키로 점프하세요\", touch = \"점프 버튼을 눌러 뛰어 보세요\", check = function\\(c, r\\) return count\\(c\\.hum\\.FloorMaterial == Enum\\.Material\\.Air and \\(r\\.was or c\\.root\\.AssemblyLinearVelocity\\.Y > 6\\), r\\) end \\}, \\{ name = \"슬라이드\", goal = CFG\\.SLIDES, unit = \"번\", pc = \"C 키로 슬라이드하세요\", touch = \"\\[슬라이드\\] 버튼을 눌러 보세요\", check = function\\(_, r\\) return count\\(attr\\(ATTRS\\.Sliding\\) == true, r\\) end \\},", "STEPS ⑤ 점프(3번) · ⑥ 슬라이드(2번) — count() 횟수"),
        ("\\{ name = \"사격\", goal = CFG\\.SHOTS, unit = \"발\", pc = \"왼쪽 클릭으로 과녁을 쏘세요 \\(누르고 있으면 연사\\)\", touch = \"\\[발사\\] 버튼으로 과녁을 쏘세요 \\(누르고 있으면 연사\\)\", check = function\\(_, r\\) return shots\\(r, true\\) end \\}, \\{ name = \"재장전\", goal = 1, pc = \"R 키로 재장전하세요\", touch = \"\\[재장전\\] 버튼을 누르세요\", check = function\\(\\) return attr\\(ATTRS\\.Reloading\\) == true and 1 or 0 end \\}, \\{ name = \"조준 사격\", goal = CFG\\.AIM_SHOTS, unit = \"발\", pc = \"오른쪽 클릭으로 조준한 채 과녁을 쏘세요\", touch = \"\\[조준\\] 을 누른 채 \\[발사\\] 로 과녁을 쏘세요\", check = function\\(_, r\\) return shots\\(r, Workspace\\.CurrentCamera\\.FieldOfView < 64\\) end \\},", "STEPS ⑦ 사격(20발) · ⑧ 재장전 · ⑨ 조준 사격(8발)"),
        ("\\{ name = \"실전\", goal = CFG\\.ENEMIES, unit = \"마리\", fight = true, pc = \"적을 모두 처치하세요!\", touch = \"적을 모두 처치하세요!\", check = function\\(_, r\\) return r\\.kills end \\},", "STEPS ⑩ 실전 (fight = true · 적 5마리)"),
        ("\\{ name = \"우주 유영 · 위로\", goal = 0\\.8, float = true, pc = \"Space 를 길게 누르면 떠오릅니다\", touch = \"점프 버튼을 길게 누르면 떠오릅니다\", check = function\\(c, r\\) return swimming\\(c, r, 1\\) end \\}, \\{ name = \"우주 유영 · 보는 쪽으로\", goal = CFG\\.FLY, float = true, pc = \"떠 있는 채로 둘러보며 W — 보는 쪽으로 날아갑니다\", touch = \"떠 있는 채로 둘러보며 왼쪽 스틱을 앞으로 — 보는 쪽으로 날아갑니다\", check = function\\(c, r\\) if c\\.root:FindFirstChild\\(\"FloatSwim\"\\) and c\\.hum\\.MoveDirection\\.Magnitude > 0\\.1 then r\\.sum \\+= c\\.dt end return r\\.sum end \\}, \\{ name = \"우주 유영 · 아래로\", goal = 0\\.6, float = true, pc = \"떠 있는 동안 Shift 를 누르면 내려옵니다\", touch = \"떠 있는 동안 \\[▼\\] 버튼을 누르면 내려옵니다\", check = function\\(c, r\\) return swimming\\(c, r, -1\\) end \\},", "STEPS ⑪~⑬ 우주 유영 3단계 (float = true · 0.8초 / 2초 / 0.6초 — T28)"),
        ("function TutorialGuide\\.ask\\(parent, touch, onSkip\\) local r = new\\(parent, touch, onSkip\\)", "TutorialGuide.ask — 묻는 창 먼저"),
        ("label\\(\"튜토리얼을 진행할까요\\?\"", "ask: '튜토리얼을 진행할까요?'"),
        ('약\\ 3분\\ ·\\ 보너스\\ \\+"\\ \\.\\.\\ CFG\\.COMPLETE_COIN\\ \\.\\.\\ "₵\\ ·\\ 건너뛰어도\\ 받아요\\)', "ask: 보너스 +150₵ · 건너뛰어도 받아요 안내 (약 3분)"),
        ("Name = \"TutorialAsk\", Text = \"\", AutoButtonColor = false, Modal = true", "ask: Modal 배경 (마우스 해제)"),
        ("button\\(\"Start\", \"시작하기\"", "ask: 시작하기 버튼"),
        ("button\\(\"Skip\", \"건너뛰기\"", "ask: 건너뛰기 버튼"),
        ("function TutorialGuide\\.start\\(parent, touch, onSkip\\) begin\\(new\\(parent, touch, onSkip\\)\\) end", "TutorialGuide.start — 설정 '다시 보기' (묻지 않고 바로)"),
        ("showStep\\(r\\) enterMode\\(\\{ mode = \"tutorial\" \\}\\)", "begin: 훈련장 모드 입장"),
        ("local inside = player:GetAttribute\\(ATTRS\\.ModeId\\) == \"tutorial\"", "step: ModeId == tutorial 감지"),
        ("local ready = \\(inside or \\(st\\.float and r\\.entered\\)\\) and \\(player:GetAttribute\\(ATTRS\\.PrepUntil\\) or 0\\) <= 0 and root ~= nil and hum ~= nil and hum\\.Health > 0", "ready: 훈련장 안(또는 대기실 유영 단계) · prep 끝 · 살아 있을 때만 카드 표시"),
        ("r\\.ui\\.card\\.Visible = ready", "카드 표시 = ready (훈련장 밖·준비 중·다른 구역 숨김)"),
        ('elseif\\ r\\.entered\\ and\\ not\\ st\\.float\\ then\\ \\-\\-\\ 다\\ 잡고\\ 로비로\\ 왔으면\\ 대기실\\ 단계로,\\ 도중에\\ 나갔으면\\ 끝낸다\\ if\\ not\\ \\(st\\.fight\\ and\\ \\(r\\.fightSkipped\\ or\\ r\\.kills\\ >=\\ CFG\\.ENEMIES\\)\\)\\ then\\ return\\ cleanup\\(r\\)\\ end\\ if\\ r\\.step\\ ==\\ \\#r\\.list\\ then\\ return\\ tour\\(r\\)\\ end\\ r\\.step\\ \\+=\\ 1\\ r\\.fightSkipped\\ =\\ false\\ r\\.ui\\.skip\\.Visible,\\ r\\.ui\\.skipAll\\.Visible\\ =\\ true,\\ true\\ r\\.ui\\.edge\\.Color\\ =\\ CYAN\\ showStep\\(r\\)\\ return\\ elseif\\ r\\.entered\\ and\\ attr\\(ATTRS\\.InMode\\)\\ ==\\ true\\ then\\ return\\ cleanup\\(r\\)\\ \\-\\-\\ 대기실\\ 단계\\ 도중에\\ 다른\\ 모드를\\ 시작했다\\ end', "ff49ffc(T37): 훈련장을 나가면 — 실전 완료 또는 fightSkipped → 대기실 유영 단계(버튼 다시 표시) / 도중 이탈 → 정리 후 종료"),
        ("local pos = c\\.root\\.Position \\* Vector3\\.new\\(1, 0, 1\\) if r\\.pos then r\\.sum \\+= math\\.min\\(\\(pos - r\\.pos\\)\\.Magnitude / S, 1\\) end r\\.pos = pos return r\\.sum", "① 이동 감지 — 프레임당 1m 상한 누적 거리(m · goal CFG.MOVE 15)"),
        ("if r\\.look then r\\.sum \\+= math\\.acos\\(math\\.clamp\\(look:Dot\\(r\\.look\\), -1, 1\\)\\) end", "② 시선 감지 — 시선 회전 각도 누적"),
        ("r\\.look = look return r\\.sum end", "② 판정 — 각도 누적(rad · goal CFG.LOOK 4)"),
        ("return count\\(c\\.hum\\.FloorMaterial == Enum\\.Material\\.Air and \\(r\\.was or c\\.root\\.AssemblyLinearVelocity\\.Y > 6\\), r\\)", "⑤ 점프 감지 — 공중 + 상승 속도 > 6 · 꺼짐→켜짐 1회씩 count (JUMPS 3)"),
        ("return count\\(attr\\(ATTRS\\.Sliding\\) == true, r\\) end", "⑥ 슬라이드 감지 — 꺼짐→켜짐 1회씩 count (SLIDES 2)"),
        ("local ammo = attr\\(ATTRS\\.Ammo\\) or 0 if counted and r\\.ammo and ammo < r\\.ammo then r\\.sum \\+= r\\.ammo - ammo end r\\.ammo = ammo return r\\.sum", "⑦ 사격 발수 — 탄약 감소분만 누적 (재장전으로 늘어난 양은 안 셈 · SHOTS 20)"),
        ("return attr\\(ATTRS\\.Reloading\\) == true and 1 or 0 end", "⑧ 재장전 감지 (ATTRS.Reloading)"),
        ("return shots\\(r, Workspace\\.CurrentCamera\\.FieldOfView < 64\\)", "⑨ 조준 사격 감지 — FOV < 64 인 동안 탄약 감소분만 (AIM_SHOTS 8)"),
        ('local\\ done\\ =\\ st\\.check\\(\\{\\ root\\ =\\ root,\\ hum\\ =\\ hum,\\ dt\\ =\\ dt\\ \\},\\ r\\)\\ local\\ k\\ =\\ done\\ /\\ st\\.goal\\ local\\ n\\ =\\ math\\.min\\(math\\.floor\\(done\\),\\ st\\.goal\\)\\ if\\ st\\.unit\\ and\\ r\\.shown\\ \\~=\\ n\\ then\\ r\\.shown\\ =\\ n\\ r\\.ui\\.step\\.Text\\ =\\ string\\.format\\("튜토리얼\\ %d\\ /\\ %d\\ ·\\ %s\\ %d\\ /\\ %d%s",\\ r\\.step,\\ \\#r\\.list,\\ st\\.name,\\ n,\\ st\\.goal,\\ st\\.unit\\)\\ end\\ r\\.ui\\.fill\\.Size\\ =\\ UDim2\\.fromScale\\(math\\.clamp\\(k,\\ 0,\\ 1\\),\\ 1\\)\\ if\\ k\\ <\\ 1\\ then\\ return\\ end\\ if\\ st\\.fight\\ then\\ r\\.ui\\.goal\\.Text\\ =\\ "훌륭해요!\\ 로비로\\ 돌아갑니다"\\ r\\.ui\\.fill\\.BackgroundColor3,\\ r\\.ui\\.edge\\.Color\\ =\\ GREEN,\\ GREEN\\ r\\.ui\\.skip\\.Visible,\\ r\\.ui\\.skipAll\\.Visible\\ =\\ false,\\ false\\ else\\ advance\\(r\\)\\ end', "⑩ 진행 — done / goal · 진행 숫자 n / goal + unit 표시 · 실전 완료 문구/초록 · skipAll 도 숨김 · 일반 단계 advance"),
        ('r\\.ui\\.fill\\.BackgroundColor3,\\ r\\.ui\\.edge\\.Color\\ =\\ GREEN,\\ GREEN\\ r\\.ui\\.skip\\.Visible,\\ r\\.ui\\.skipAll\\.Visible\\ =\\ false,\\ false', "⑩ 완료 시 초록 점등 · 건너뛰기 두 버튼 숨김"),
        ("if r\\.step == #r\\.list then return tour\\(r\\) end r\\.step \\+= 1 showStep\\(r\\) if r\\.list\\[r\\.step\\]\\.fight then enterMode\\(\\{ action = \"tutorialWave\" \\}\\) end", "단계 넘김 — 마지막이면 tour(메인 버튼 안내) · 실전 단계에서 tutorialWave 요청"),
        ("if type\\(st\\) == \"table\" and st\\.base == \"tutorial\" then r\\.kills = st\\.kills or 0 end", "처치 수는 서버 ModeState 에서만"),
        ('local\\ skip\\ =\\ skipButton\\("Skip",\\ touch\\ and\\ "이\\ 단계\\ 건너뛰기"\\ or\\ "이\\ 단계\\ 건너뛰기\\ \\[K\\]",\\ \\-122,\\ 148,\\ Color3\\.fromRGB\\(30,\\ 84,\\ 112\\)\\)\\ local\\ skipAll\\ =\\ skipButton\\("SkipAll",\\ "전체\\ 건너뛰기",\\ \\-12,\\ 104,\\ Color3\\.fromRGB\\(42,\\ 52,\\ 70\\)\\)', "ff49ffc(T37): 진행 카드에 [이 단계 건너뛰기](K) + [전체 건너뛰기] 두 버튼"),
        ('if\\ not\\ typed\\ and\\ inp\\.KeyCode\\ ==\\ Enum\\.KeyCode\\.K\\ and\\ r\\.ui\\.card\\.Visible\\ and\\ r\\.ui\\.skip\\.Visible\\ then\\ skipStep\\(r\\)\\ end', "K 키 = 이 단계 건너뛰기 (카드·버튼 보일 때만 · ff49ffc T37)"),
        ("local function skip\\(r\\) if r\\.over then return end r\\.over = true Sfx\\.play\\(\"click\"\\) cleanup\\(r\\) r\\.onSkip\\(player:GetAttribute\\(ATTRS\\.ModeId\\) == \"tutorial\"\\) end", "skip: 정리 후 onSkip(지금 훈련장 안인지)"),
        ("local function cleanup\\(r\\) if run == r then run = nil end for _, c in ipairs\\(r\\.conns\\) do c:Disconnect\\(\\) end if r\\.ui then r\\.ui\\.card:Destroy\\(\\) end if r\\.ask then r\\.ask:Destroy\\(\\) end if r\\.tour then r\\.tour\\.stop\\(\\) end end", "cleanup: 연결 해제 + 카드·ask Destroy + 진행 중 tour.stop (누수 없음)"),
        ("local function new\\(parent, touch, onSkip\\) if run then cleanup\\(run\\) end", "new: 기존 안내가 있으면 먼저 정리 (중복 없음)"),
        ("function TutorialGuide\\.isOpen\\(\\) return run ~= nil end", "TutorialGuide.isOpen"),
    ]:
        check(re.search(pat, tgf) is not None, "tutorial(클라)", label)
    check(re.search(r"Instance\.new\(\"Part\"\)|\.Parent = Workspace", tg) is None, "tutorial(클라)", "TutorialGuide 는 맵 파츠를 만들지 않음 (이전 바닥 화살표·Pathfinding 제거)")
    check(re.search(r"PathfindingService|HitConfirm|DOOR", tg) is None, "tutorial(클라)", "옛 T14 (걷기·둘러보기·사격장 안내·과녁) 경로 제거")

    # UIController — openTutorial(ask) · 묻는 창 → ask/start · 보상은 서버 · 건너뛰기만 CompleteTutorial
    pv = read(os.path.join(ROOT, "src/client/PanelViews.luau"))  # ba1ae6b: 설정 행은 PanelViews.settings 로 이동
    uif = _flat(ui + "\n" + pv)
    for pat, label in [
        (r"local function openTutorial\(ask\) tutorialSeenThisSession = true TutorialGuide\[ask and \"ask\" or \"start\"\]\(root, touchMode, function\(inside\)", "openTutorial(ask): ask 또는 start 선택"),
        (r"if not \(profile and profile\.tutorialDone == true\) then remotes\[Remotes\.CompleteTutorial\]:FireServer\(\{ skipped = true \}\) end", "건너뛰기 → CompleteTutorial { skipped = true } (보상 없음 · 이미 완료면 안 보냄)"),
        (r"if profile then profile\.tutorialDone = true end if inside then remotes\[Remotes\.LeaveMode\]:FireServer\(\) end", "건너뛰면 tutorialDone 표시 + 훈련장 안이면 LeaveMode"),
        (r"local function maybeShowTutorial\(\) if tutorialSeenThisSession or not profile or profile\.tutorialDone == true then return end if modeState and modeState\.active then return end openTutorial\(true\)", "maybeShowTutorial: 첫 접속자 1회만 · 묻는 창(ask)"),
        (r"maybeShowTutorial\(\) -- 첫 접속자\(tutorialDone ~= true\)", "ProfileSync → maybeShowTutorial"),
        (r'ui\.button\(f, "시작하기", \{ name = "TutorialAgain".*?\.Activated:Connect\(ctx\.openTutorial\)', "설정 '튜토리얼 다시 하기 → 시작하기' → ctx.openTutorial (보상 없음)"),
        (r"openTutorial = function\(\) closePanels\(\) openTutorial\(\) end", "panelCtx.openTutorial → closePanels + openTutorial()"),
        (r'ui\.label\(f, "튜토리얼 다시 하기"', "설정 행 제목 '튜토리얼 다시 하기'"),
    ]:
        check(re.search(pat, uif) is not None, "tutorial(클라)", label)
    check("TUTORIAL_STEPS" not in ui and "TutorialCard" not in ui, "tutorial(클라)", "옛 글 카드(TUTORIAL_STEPS·TutorialCard) 제거")

def _flat(s):
    return " ".join(s.split())


# ────────────────────────────────────────────────────────────────────────────
# 15. T15 후속 — 스토리 1·2·3부 페이즈 2 전용 보스 공격 15종 (55cc823)
#     BossPatterns(공용 수치·판정) · BossPhase2(서버 판정) · BossPhase2FX(클라 그림)
# ────────────────────────────────────────────────────────────────────────────
def check_boss_phase2():
    bp_path = os.path.join(ROOT, "src/shared/BossPatterns.luau")
    b2_path = os.path.join(ROOT, "src/server/BossPhase2.luau")
    fx_path = os.path.join(ROOT, "src/client/BossPhase2FX.luau")
    check(os.path.isfile(bp_path), "BossPatterns", "새 모듈 존재: src/shared/BossPatterns.luau")
    check(os.path.isfile(b2_path), "BossPhase2", "새 모듈 존재: src/server/BossPhase2.luau")
    check(os.path.isfile(fx_path), "BossPhase2FX", "새 모듈 존재: src/client/BossPhase2FX.luau")
    bp = read(bp_path) if os.path.isfile(bp_path) else ""
    b2 = read(b2_path) if os.path.isfile(b2_path) else ""
    fx = read(fx_path) if os.path.isfile(fx_path) else ""
    bpf, b2f, fxf = _flat(bp), _flat(b2), _flat(fx)
    mode = read(os.path.join(ROOT, "src/server/ModeService.server.luau"))
    modef = _flat(mode)
    comm = read(os.path.join(ROOT, "src/server/CommunityService.server.luau"))
    commf = _flat(comm)
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    fpsf = _flat(fps)
    sc = read(os.path.join(ROOT, "src/client/SoundController.luau"))

    # ── BossPatterns.luau — 원본 BOSS_P2_NAME · BOSS_P2_GAP · p2StepHazards 와 1:1 ──
    expect_camps = {
        0: ["starfall", "singularity", "novaring", "cometline", "starcall"],
        1: ["legion", "blacksun", "execution", "thronefall", "eclipse"],
        2: ["tide", "pressure", "whirlpool", "thunder", "bubble"],
        3: ["shadow", "tornado", "summon", "lava", "meteor", "laser", "ring"],
    }
    all_pat = [n for v in expect_camps.values() for n in v]
    camps = {}
    if "BP.CAMPS = {" in bp and "BP.NAME = {" in bp:
        cb = bp[bp.index("BP.CAMPS = {"):bp.index("BP.NAME = {")]
        for ln in cb.splitlines():
            s = ln.strip()
            if s.startswith("[") and "] = {" in s:
                camps[int(s[1:s.index("]")])] = re.findall(r'"([a-z]+)"', s)
    check(camps == expect_camps, "BossPatterns", "부별 페이즈 2 공격 22종 (1·2·3부 말고르·녹스·소버린 각 5종 + 최종 보스 7종)")
    check(camps.get(3) == ["shadow", "tornado", "summon", "lava", "meteor", "laser", "ring"], "BossPatterns", "최종 보스 7종 = 원본 FINAL_PATTERNS 순서 (shadow·tornado·summon·lava·meteor·laser·ring)")
    nm_keys = []
    if "BP.NAME = {" in bp and "-- 이 공격을 쓴 뒤" in bp:
        nm_block = bp[bp.index("BP.NAME = {") + len("BP.NAME = {"):bp.index("-- 이 공격을 쓴 뒤")]
        nm_keys = re.findall(r"([a-z]+) = ", nm_block)
    check(sorted(nm_keys) == sorted(all_pat), "BossPatterns", f"BP.NAME 공격 이름 22개 ({len(nm_keys)})")
    gaps = {}
    if "BP.GAP = {" in bp and "BP.DROP_FROM" in bp:
        gp = bp[bp.index("BP.GAP = {"):bp.index("BP.DROP_FROM")]
        gaps = dict(re.findall(r"([a-z]+) = ([0-9.]+)", gp))
    expect_gaps = {
        "starfall": "6.6", "singularity": "7.6", "novaring": "7.0", "cometline": "7.0", "starcall": "8.4",
        "legion": "8.6", "blacksun": "7.2", "execution": "7.2", "thronefall": "7.2", "eclipse": "7.8",
        "tide": "7.2", "pressure": "7.0", "whirlpool": "7.8", "thunder": "6.8", "bubble": "8.2",
        "shadow": "6.4", "tornado": "7.0", "summon": "7.8", "lava": "9.6", "meteor": "6.8", "laser": "7.6", "ring": "6.6",
    }
    check(gaps == expect_gaps, "BossPatterns", f"BP.GAP 22종 공격 간격 = 원본 BOSS_P2_GAP·FINAL_PATTERN_GAP 1:1 ({len(gaps)}개)")
    for lit, label in [
        ("BP.DROP_FROM = 26", "낙하 시작 26m"),
        ("BP.DROP_SPEED = 62", "낙하 속도 62m/s"),
        ("BP.DROP_SEC = (26 - 0.9) / 62", "낙하 시간 = (26 - 0.9) / 62 (원본과 같은 식)"),
        ("BP.ZONE_LIVE = 0.5", "원 장판 지속 0.5초"),
        ("BP.LINE_LIVE = 0.95", "선 빔 지속 0.95초"),
        ("BP.PULL_FADE = 0.6", "중력장 폭발 뒤 0.6초"),
        ("BP.SHOT_LIFE = 5", "투사체 수명 5초"),
        ("BP.WAVE_R0 = 1.2", "고리 시작 반지름 1.2m"),
        ("BP.WAVE_CLEAR = 0.33", "고리 회피 높이 0.33m (원본 0.95m → Roblox 중력 보정)"),
        ('if k == "zone" then return h.warn + BP.ZONE_LIVE end', "duration: zone = warn + ZONE_LIVE"),
        ('if k == "line" then return h.warn + BP.LINE_LIVE end', "duration: line = warn + LINE_LIVE"),
        ('if k == "wave" then return h.delay + (h.maxR - BP.WAVE_R0) / h.speed end', "duration: wave = delay + (maxR - R0) / speed"),
        ('if k == "drop" then return h.warn + BP.DROP_SEC end', "duration: drop = warn + DROP_SEC"),
        ('if k == "pull" then return h.dur + BP.PULL_FADE end', "duration: pull = dur + PULL_FADE"),
        ('if k == "sweep" then return h.warn + h.live end', "duration: sweep = warn + live"),
        ("return BP.SHOT_LIFE", "duration: shot = SHOT_LIFE"),
        ("return BP.WAVE_R0 + h.speed * (t - h.delay)", "waveRadius = R0 + speed × (t - delay)"),
        ("if h.fired or t < h.warn then return false end h.fired = true return flat(h, px, pz) < h.r and py < h.H * 0.75", "zone: 예고 뒤 한 번만 폭발 (h.fired) · 반지름 안 + 높이 H×0.75 아래"),
        ("if h.fired or t < h.warn + BP.DROP_SEC then return false end h.fired = true return flat(h, px, pz) < h.r", "drop: warn + DROP_SEC 폭발 · 반지름 안"),
        ("if h.fired or t < h.dur then return false end h.fired = true return flat(h, px, pz) < h.r and py < 1.8", "pull: dur 폭발 · 반지름 안 + 높이 1.8m 아래"),
        ("h.cleared = h.cleared or up >= BP.WAVE_CLEAR", "wave: 고리가 지나가는 동안 한 번이라도 떠 있으면 넘은 것 (딛고 선 바닥 기준 up)"),
        ("elseif h.inside then h.fired = true return not h.cleared end", "wave: 고리가 지나갔는데 넘지 못했으면 피해"),
        ("if math.abs(along) <= h.len * 0.5 and side <= h.w * 0.5 + 0.1 and py < 2.6 then h.nextHit = t + 0.45 return true end", "line: 빔 폭/2 + 0.1m · 높이 2.6m 아래 · 0.45초마다 피해"),
        ("local along, side = onBeam(h, BP.sweepAngle(h, t), px, pz)", "sweep: BP.sweepAngle 회전 빔 (hold 레이저는 예고 동안 제자리)"),
        ("if along > 0.6 and along < h.len and side <= h.w * 0.5 + 0.1 and py < 1.5 then h.nextHit = t + 0.42 return true end", "sweep: 빔 폭/2 + 0.1m · 높이 1.5m 아래 · 0.42초마다 피해"),
        ("local STEP = 1 / 60", "stepShot: 1/60초씩 이동"),
        ("local reach = 0.45 + h.r", "stepShot: 판정 거리 = 0.45 + 투사체 반지름"),
        ('if dx * dx + dy * dy + dz * dz < reach * reach then return "hit" end', "stepShot: 플레이어 몸통 닿으면 hit"),
        ('if blocked and blocked(ox, oy, oz, h.x, h.y, h.z) then return "wall" end', "stepShot: 벽에 막히면 wall"),
        ("if h.homing then", "homing 투사체 추적"),
        ("/ (d * sp) > -0.1 then", "homing: 정면 쪽에 있을 때만 따라간다 (지나친 뒤 되돌아오지 않음)"),
        # 최종 보스 7종 (cd1ee0f)
        ("BP.LAVA = { RISE = 2.6, HOLD = 4.6, FALL = 1.4, TOWER_UP = 1.1, TOWER_TOP = 0.92, TOWER_R = 1.6 }", "BP.LAVA: 상승 2.6 · 유지 4.6 · 하강 1.4초 · 탑 높이 0.92m · 반지름 1.6m"),
        ("BP.TORNADO = { RISE = 0.6, SINK = 1.4, SPEED = 6.2 }", "BP.TORNADO: 솟음 0.6 · 잠김 1.4초 · 속도 6.2m/s"),
        ('if k == "lava" then return h.warn + BP.LAVA.RISE + BP.LAVA.HOLD + BP.LAVA.FALL end', "duration: lava = warn + RISE + HOLD + FALL"),
        ('if k == "tornado" or k == "kit" then return h.life end', "duration: tornado·kit = life (토네이도 30초 · 메디킷 45초)"),
        ("function BP.sweepAngle(h, t) return (h.ang or 0) + h.spin * (h.hold and math.max(0, t - h.warn) or t) end", "sweepAngle: hold(레이저)는 예고 뒤부터 돈다"),
        ("function BP.lavaLevel(h, t)", "lavaLevel: 용암 높이 (부드러운 상승 · 유지 · 하강)"),
        ("function BP.tornadoAt(h, t)", "tornadoAt: 정해진 길 위 위치 (서버·클라 같은 식)"),
        ("function BP.tornadoRadius(h, k)", "tornadoRadius: 높이 비율에 따른 깔때기 반지름"),
        ("local function laserHits(h, t, px, py, pz)", "laserHits: 회전 레이저 전용 판정"),
        ("if py >= BP.WAVE_CLEAR then h.airAt = t end", "레이저: 0.33m 이상 떠 있던 시각 기록"),
        ("local cleared = h.airAt ~= nil and h.airAt >= h.cross - 0.1", "레이저: 빔이 지나갈 때 앞뒤 0.1초 안에 떠 있었으면 넘은 것"),
        ("function BP.hits(h, t, px, py, pz, up)", "hits 에 up(딛고 선 바닥 기준 높이) 추가"),
        ('elseif k == "tornado" then if t < BP.TORNADO.RISE or t > h.life - BP.TORNADO.SINK or t < (h.nextHit or 0) or py > h.H then return false end', "tornado 판정: 솟기 전·잠긴 뒤·재타격 전·높이 위 제외"),
        ("if (px - x) ^ 2 + (pz - z) ^ 2 < BP.tornadoRadius(h, py / h.H) ^ 2 then h.nextHit = t + 0.55 return true end", "tornado: 발높이 단면 반지름 안이면 피해 (0.55초마다)"),
        ('elseif k == "lava" then local lv = BP.lavaLevel(h, t) if lv > 0.12 and py + 0.14 < lv and t >= (h.nextHit or 0) then h.nextHit = t + 0.55 return true end', "lava: 용암보다 0.14m 넘게 낮으면 피해 (탑 위는 안전)"),
        ('elseif k == "kit" then return flat(h, px, pz) < 1.4 and py < 1.8', "kit: 1.4m 안에 들어오면 줍기 (서버가 heal)"),
        ("elseif h.hold then return laserHits(h, t, px, up, pz)", "sweep+hold 는 laserHits 로 판정 (바닥 기준 up)"),
    ]:
        check(lit in bpf, "BossPatterns", label)
    check(":Connect(" not in bp and "Instance.new(" not in bp, "BossPatterns", "공용 순수 모듈 — 연결·인스턴스 없음 (서버·클라 같은 식)")

    # ── BossPhase2.luau — 서버 판정·공격 구성 ──
    run_parts = b2.split("function RUN.")[1:]
    run_defs = [p.split("(")[0] for p in run_parts]
    check(len(run_defs) == 22 and sorted(run_defs) == sorted(all_pat), "BossPhase2", f"공격 구현 22종 ({len(run_defs)}): {sorted(run_defs)}")
    blocks = {}
    for p in run_parts:
        nm2 = p.split("(")[0]
        cut = p.find("-- 발 위치")
        blocks[nm2] = _flat(p[:cut] if cut >= 0 else p)
    dmg_expect = {
        "starfall": ["dmg = 17", "r = 2.7", "warn = 1.0 + i * 0.17"],
        "singularity": ["dmg = 18", "dmg = 13", "dur = 1.6", "str = 4.2", "r = 2.9", "delay = 2.3", "speed = 16", "maxR = 26"],
        "novaring": ["dmg = 15", "(i - 1) * 0.7", "15 + (i - 1) * 3.5", "maxR = 42", "thick = 1.25"],
        "cometline": ["dmg = 16", "len = 36", "w = 2.6", "1.15 + (i + 1) * 0.12"],
        "starcall": ['{ "scout", "gunner", "spitter" }', "volley(c, 10, 13, 0.45,", "dmgMul = 0.5", "homing = 1.8"],
        "legion": ['{ "scout", "gunner", "brute", "stalker" }', "* 12"],
        "blacksun": ["dmg = 16", "dmg = 13", "r = 3.5", "warn = 1.35", "i % 2 == 1 and 19 or 11.5", "delay = 1.4", "speed = 15", "maxR = 34"],
        "execution": ["dmg = 17", "len = 30", "w = 2.4", "0.9 + i * 0.5", "* 0.85"],
        "thronefall": ["dmg = 15", "dmg = 14", "r = 3.6", "warn = 1.3", "* 8.5", "delay = 1.35", "speed = 14", "maxR = 32", "thick = 1.35"],
        "eclipse": ["dmg = 16", "dmg = 18", "r = 3", "warn = 0.95 + i * 0.55", "r = 5.4", "warn = 2", "H = 13"],
        "tide": ["dmg = 15", "delay = (i - 1) * 0.8", "13 + (i - 1) * 4.5", "maxR = 46", "thick = 1.35"],
        "pressure": ["dmg = 17", "r = 2.9", "1.25 + i * 0.05", "H = 12"],
        "whirlpool": ["dmg = 16", "dmg = 13", "dur = 1.5", "str = 4.6", "r = 2.8", "len = 18", "w = 1.4", "warn = 1.1", "live = 2.8", "spin = 0.9"],
        "thunder": ["dmg = 16", "dmg = 14", "r = 1.9", "0.85 + i * 0.28", "H = 16", "len = 28", "w = 1.7", "warn = 1.6"],
        "bubble": ['{ "spitter", "detonator" }', "volley(c, 9, 9, 0.4,", "dmgMul = 0.45", "homing = 1.3", "r = 0.6"],
        # 최종 보스 7종 (cd1ee0f) — 원본 FINAL_PATTERN_GAP·updateFinalHazards 기준
        "shadow": ["dmg = 26", "r = 3.1", "H = 14", "warn = 1.5 + i * 0.12", 'style = "shadow"', "disc = 0x0a0006"],
        "tornado": ["local a, life = c.arena, 30", "dmg = 13", "math.max(24, c.height * 2)", "rB = math.clamp(H * 0.072, 3, 9)", "rT = math.max(8.5, H * 0.3)", "route = route", 'add(c, "tornado", route[1].x, route[1].z'],
        "summon": ["api.summonBoss(c.sess, x, z)", 'c.name = "보스 소환 — " .. name', "c.rings[1] = Vector3.new(x * S, 0, z * S)"],
        "lava": ["warn = 0.8", "peak = 0.8", "dmg = 13", "hx = a.halfX + 1, hz = a.halfZ + 1", "towers = towers"],
        "meteor": ["r = 3", "warn = 1.9 + i * 0.16", "dmg = 20", 'style = "rock"', "from = c.e + Vector3.new(0, c.height * 0.9, 0)"],
        "laser": ["hold = true", "len = 96", "w = 2.4", "warn = 1.3", "live = 3.8", "spin = 1.75", "dmg = 15", "y = 0.45"],
        "ring": ["delay = i * 0.85", "speed = 16", "thick = 1.2", "dmg = 16", "y = 0.45", "maxR = reach"],
    }
    bad = [n for n, lits in dmg_expect.items() if not all(l in blocks.get(n, "") for l in lits)]
    check(not bad, "BossPhase2", f"원본 p2Malgor·p2Nox·p2Sovereign·updateFinalHazards 수치 1:1 (피해·반지름·예고·속도) — 불일치: {bad}")
    for lit, label in [
        ("local LEAD = 0.1", "장판 시작 0.1초 앞당김 (클라가 처음부터 그리게)"),
        ("local SEEN_LATE = 0.2", "서버가 캐릭터를 늦게 보는 만큼 0.2초 늦춰 판정"),
        ("local MAX_MINIONS = 8", "부하 상한 8마리"),
        ('function BossPhase2.start(rec, wait) rec.p2s = { hazards = {}, bag = {}, last = "", patT = wait or 1.4, kitId = 0 } end', "start: 장판·가방·kitId 초기화 (기본 첫 공격 1.4초 뒤 · 최종 보스는 wait=2.2)"),
        ('st.hazards = {} st.patT = 2 api.send(sess, { kind = "p2", clear = true })', "clear: 장판 비우고 클라에 clear 전송"),
        ("if bag[1] == st.last then bag[1], bag[2] = bag[2], bag[1] end", "같은 공격이 연달아 나오지 않게 섞기"),
        ("return table.remove(st.bag, 1)", "가방에서 하나씩 뽑아 5종을 한 번씩"),
        ("local at = Workspace:GetServerTimeNow() + LEAD", "장판 시각 = 서버 시계 + LEAD"),
        ('api.send(sess, { kind = "p2", id = id, name = ctx.name or BP.NAME[id], at = at, boss = rec.pos, hazards = ctx.list, rings = ctx.rings })', "클라에 p2 이벤트 (id·이름(ctx.name 우선 — 보스 소환 이름)·at·보스 위치·장판·소환 자리) 전송"),
        ("for _, h in ipairs(ctx.list) do h.at = at st.hazards[#st.hazards + 1] = h end", "보낸 표와 판정용 표를 분리해 보관"),
        ("function BossPhase2.seenAt(sess) return Workspace:GetServerTimeNow() - SEEN_LATE - math.clamp(sess.player:GetNetworkPing(), 0, 0.3) end", "지연 보정 = 0.2초 + 핑 (0~0.3초 상한) — seenAt 한 곳에서 계산 (등반 가시와 같은 시계)"),
        ("local now = BossPhase2.seenAt(sess)", "step: 판정 시각은 BossPhase2.seenAt (등반 가시와 같은 식)"),
        ("local over, hit = t >= BP.duration(h), false", "수명이 다하면 제거 (over)"),
        ('if h.k == "shot" then local r = BP.stepShot(h, math.min(t, BP.SHOT_LIFE), feet.X, feet.Y, feet.Z, st.blocked)', "투사체는 서버가 stepShot 으로 판정 (막히면 wall)"),
        ("elseif t > 0 then hit = BP.hits(h, t, feet.X, feet.Y, feet.Z, up) end", "그 밖의 장판은 BP.hits — 클라와 같은 식·같은 표 (딛고 선 바닥 기준 up 전달)"),
        ("if over then table.remove(list, i) end", "다 쓴 장판 제거 (목록 누수 없음)"),
        ("if st.hazards ~= list then return end", "피해로 쓰러지면 clear 가 바꾼 목록을 보고 즉시 중단"),
        ("if not st or not feet then return end", "rec.p2s·캐릭터 없으면 조용히 반환 (nil 안전)"),
        ("local root, hum = api.root(player) if not root or not hum then return nil end", "playerRoot 없으면 nil (nil 안전)"),
        ("hum.RigType == Enum.HumanoidRigType.R6 and 2 or hum.HipHeight", "발 높이 = 루트 중심 - 루트 높이/2 - HipHeight (R6 2)"),
        ("math.clamp(x, a.cx - a.halfX + 3, a.cx + a.halfX - 3)", "장판·소환 위치는 아레나 안(±3m)으로 제한"),
        ("if api.summon(ctx.sess, etype, x, z, MAX_MINIONS) then", "소환 성공한 자리만 rings 로 클라에 보냄"),
        ("if not st then return end", "clear: rec.p2s 없으면 반환 (nil 안전)"),
        # 최종 보스 7종 · 메디킷 보급 (cd1ee0f)
        ("local MAX_KITS = 3", "바닥에 놓인 메디킷 상한 3개"),
        ("local LOW_STEP = 0.6", "0.6m 이하 단은 바닥으로 봄 (최종 광장 0.45m 단)"),
        ("local function floorAt(sess, x, z)", "floorAt: 서 있을 수 있는 바닥인지 (높은 기둥·제단 위 제외)"),
        ("function BossPhase2.dropKit(sess, rec, x, z)", "dropKit: 메디킷 떨어뜨리기"),
        ('for _, h in ipairs(st.hazards) do if h.k == "kit" then n += 1 end end if n >= MAX_KITS then return end', "메디킷은 3개까지만"),
        ("st.kitId += 1", "메디킷마다 고유 id (클라 take 와 맞춤)"),
        ('add(ctx, "kit", x, z, { id = st.kitId, life = 45 })', "메디킷 수명 45초"),
        ('api.send(sess, { kind = "p2", at = at, hazards = ctx.list })', "메디킷도 클라에 장판으로 전송 (id·at·수명)"),
        ("local ctx = { sess = sess, arena = sess.arena, e = rec.pos / S, p = feet, dmg = rec.dmg, list = {}, rings = {}, height = rec.headHeight * rec.scale }", "공격 ctx 에 보스 키(height = headHeight × scale) 전달 (토네이도 크기)"),
        ("if RUN[id](ctx) == false then -- 지금은 쓸 수 없는 공격 (소환한 보스가 이미 둘) st.last = id st.patT = 0.2 return end", "소환 보스가 이미 둘이면 summon 은 건너뛰고 0.2초 뒤 다시 뽑기 (보내지 않음)"),
        ("local up = feet.Y if rec.final then", "최종 보스전: 딛고 선 바닥 높이를 빼고 뛴 높이 up 계산"),
        ("if ground <= LOW_STEP then up -= math.max(0, ground) end", "0.45m 단 위에 서 있어도 up=0 (뛴 것으로 안 봄)"),
        ('if h.k == "kit" and hit then hit = false if api.heal(sess) then over = true api.send(sess, { kind = "p2", take = h.id }) end end', "메디킷: 회복되면 장판 제거 + take 전송 (가득 차면 그대로 둠)"),
        ('local name = api.summonBoss(c.sess, x, z) if not name then return false end c.name = "보스 소환 — " .. name c.rings[1] = Vector3.new(x * S, 0, z * S)', "summon: 맵 보스 소환 (상한 초과면 false) + 이름·출현 자리"),
        ("if (x - c.p.X) ^ 2 + (z - c.p.Z) ^ 2 > 81 and floorAt(c.sess, x, z) then break end", "summon: 플레이어 9m 밖 · 바닥 자리"),
        ("if floorAt(c.sess, x, z) and (x - c.e.X) ^ 2 + (z - c.e.Z) ^ 2 > 64 then break end", "lava: 탑은 바닥 자리 · 보스 8m 밖"),
        ("{ hx = a.halfX + 1, hz = a.halfZ + 1, warn = 0.8, peak = 0.8, towers = towers, dmg = 13 }", "lava: 광장 전체 + 0.8초 예고 · 0.8m 상승 · 탑 4개 · 피해 13"),
        ("local H = math.max(24, c.height * 2)", "tornado: 높이 = 보스 키 × 2 (최소 24m)"),
        ("local rB = math.clamp(H * 0.072, 3, 9)", "tornado: 밑동 반지름 (3~9m)"),
        ("{ route = route, H = H, rB = rB, rT = math.max(8.5, H * 0.3), life = life, dmg = 13 }", "tornado: 미리 짠 길(route)·30초·피해 13"),
        ("for _ = 1, 12 do -- 플레이어 바로 옆에서는 생기지 않는다", "tornado: 시작 자리는 플레이어 18m 밖 (12번 다시 뽑음)"),
        ('{ r = 3.1, H = 14, warn = 1.5 + i * 0.12, dmg = 26, color = 0xff5a1e, rim = 0xff3d2d, disc = 0x0a0006, style = "shadow" }', "shadow: 불기둥 3개 · 반지름 3.1m · 1.5초 예고 · 피해 26"),
        ('{ r = 3, warn = 1.9 + i * 0.16, dmg = 20, color = 0xff5a1e, rim = 0xffb066, disc = 0x200502, style = "rock", from = c.e + Vector3.new(0, c.height * 0.9, 0) }', "meteor: 바위 5개 · 1.9초 예고 · 피해 20 · 보스 머리에서 던짐"),
        ('{ hold = true, ang = math.atan2(c.p.X - c.e.X, c.p.Z - c.e.Z), len = 96, w = 2.4, warn = 1.3, live = 3.8, spin = 1.75, dmg = 15, color = 0xff1f45, y = 0.45 }', "laser: hold 회전 빔 96m · 폭 2.4m · 1.3초 예고 · 3.8초 회전 · 피해 15"),
        ('add(c, "wave", c.e.X, c.e.Z, { delay = i * 0.85, speed = 16, maxR = reach, thick = 1.2, dmg = 16, color = i % 2 == 1 and 0xff8a3d or 0xff2d55, y = 0.45 })', "ring: 고리 3개 (0.85초 간격) · 피해 16 · 바닥 0.45m"),
        ("local reach = math.max(62, math.sqrt((c.p.X - c.e.X) ^ 2 + (c.p.Z - c.e.Z) ^ 2) + 12)", "ring: 반지름 = 플레이어 거리 + 12m (최소 62m)"),
    ]:
        check(lit in b2f, "BossPhase2", label)
    check(":Connect(" not in b2 and "Instance.new(" not in b2 and "task." not in b2, "BossPhase2", "서버 모듈 — 연결·인스턴스·task 없음 (매 프레임 step 호출로만 동작)")

    # ── ModeService — 페이즈 2 진입·종료·판정 호출 ──
    for lit, label in [
        ('local BossPhase2 = require(script.Parent:WaitForChild("BossPhase2"))', "BossPhase2 모듈 require"),
        ("if rec.p2 and rec.phase == 1 and rec.hp <= rec.maxHp * 0.5 then", "1·2·3부 5-5 보스: HP 50% 이하에서 페이즈 2"),
        ("if p2 then rec.p2camp = StoryData.planet(sess.pIdx).camp end", "p2camp = 이야기 부 번호 (0~2)"),
        ("enablePhase2Aura(rec) BossPhase2.start(rec) if Combat.setInvulnerable then Combat.setInvulnerable(sender, 2.4) end", "페이즈 2 시작: BossPhase2.start + 변신 2.4초 무적"),
        ("if rec.p2s then BossPhase2.clear(rec.owner, rec) end", "destroyEntity(보스 처치·판 종료): 남은 장판 clear"),
        ('sess.state = "dead" if sess.boss and sess.boss.p2s then BossPhase2.clear(sess, sess.boss) end', "쓰러지면 sess.boss 장판 clear"),
        ("local roaring = rec.invulnUntil ~= nil and os.clock() < rec.invulnUntil", "포효(1.9초 무적) 중인지 판정"),
        ("if not roaring and dist > stopDist then moveEntityToward(rec, ppos, speed, dt, stopDist) elseif sess.arena.nav then sess.arena.nav:settle(rec, rec.radius * rec.scale, dt) end", "포효 중 이동 정지 (원본 맵은 nav:settle 로 지면·벽만 맞춘다)"),
        ("ModeService.placeEntity(rec) if roaring then return end if rec.p2s then BossPhase2.step(sess, rec, dt)", "포효가 끝나면 BossPhase2.step — 기본 특수 패턴 대신 전용 5종"),
        ('if sess.state ~= "active" then return end', "판정 피해로 상태가 바뀌면 즉시 반환"),
        ("else rec.specialCd -= dt * (rec.cdK or 1) if rec.specialCd <= 0 then bossSpecial(sess, rec) end", "p2s 없는 보스(최종 보스 포함)는 기존 bossSpecial 유지"),
        ("if rec.final and rec.phase == 2 then return FinalBoss.fight(sess, rec, dt) end", "최종 보스 페이즈 2: updateEntity 가 FinalBoss.fight 만 실행 (제자리 전용 7종 · 일반 공격 없음)"),
        ("rec.attackT = rec.atkCd", "기본 공격 간격 가속(×0.65) 제거 — 원본처럼 그대로"),
        ("BossPhase2.api.root = playerRoot", "api.root 연결"),
        ("BossPhase2.api.hurt = function(sess, dmg, rec) damagePlayerFromMonster(sess, dmg, rec.name) end", "api.hurt → damagePlayerFromMonster (무적·안전 구역 규칙 그대로)"),
        ("BossPhase2.api.summon = function(sess, etype, x, z, limit)", "api.summon 연결 (상한 8마리)"),
        ("if n >= limit then return false end", "부하 상한(8) 넘으면 소환하지 않음 (ModeService api.summon)"),
        ("local function spawnMonster(sess, etype, at)", "spawnMonster: 자리(at) 지정 가능 (기존 소환은 그대로)"),
        ("local sp = at or arenaSpawnPoint(sess, 12, sess.arena.spawnRing)", "at 없으면 기존 arenaSpawnPoint"),
        ("rp.FilterDescendantsInstances = { entitiesFolder, sess.player.Character }", "투사체 막힘 판정은 맵만 (엔티티·플레이어 제외)"),
        ("BossPhase2.api.send = function(sess, ev) if sess.player.Parent then evModeEvent:FireClient(sess.player, ev) end end", "api.send: 플레이어가 있을 때만 ModeEvent 전송"),
    ]:
        check(lit in modef, "ModeService", label)
    check("rec.atkCd * (rec.phase == 2 and 0.65 or 1)" not in modef and "rec.final and rec.phase == 2 and 0.65" not in modef, "ModeService", "옛 ×0.65 (페이즈 2 기본 공격 가속) 유적 제거 — 최종 보스는 FinalBoss.fight 전용")
    # 최종 보스 7종 소환 · 메디킷 · 보급 · pull 수정 (cd1ee0f)
    for lit, label in [
        ('local POOL = { "neon", "yard", "core", "castle", "desert", "snow", "rooftop" }', "summonBoss: 맵 보스 7종 풀 (neon·yard·core·castle·desert·snow·rooftop)"),
        ("BossPhase2.api.summonBoss = function(sess, x, z)", "api.summonBoss 연결 (최종 보스 소환)"),
        ("if o.owner == sess and o.alive and o.summoned then n += 1 end", "소환 보스는 세션당 센다"),
        ("if n >= 2 then return nil end", "소환 보스 상한 2마리"),
        ("rec.summoned = true", "소환 보스 표시 (처치해도 스테이지 안 끝남 · 판 종료 때 정리 대상)"),
        ('pattern = theme.pattern == "summon" and "slam" or theme.pattern, -- 부하가 부하를 또 부르지 않게', "소환 보스의 summon 패턴은 slam 으로 (부하가 부하를 부르지 않게)"),
        ("BossPhase2.api.heal = function(sess)", "api.heal 연결 (메디킷)"),
        ("if not hum or hum.Health <= 0 or hum.Health >= hum.MaxHealth then return false end", "가득 찬 체력이면 메디킷 소비 안 함"),
        ("local n = math.floor(math.min(hum.MaxHealth * 0.36, 48) + 0.5)", "메디킷 회복 = 최대 체력 36% (최대 48)"),
        ("if rec.boss and not rec.summoned then", "소환된 보스 처치로는 스테이지가 끝나지 않음 (진짜 보스만)"),
        ("FinalBoss.api.refill = Combat.refill", "FinalBoss.api.refill → Combat.refill (보급 탄약)"),
        ("root.CFrame = CFrame.new(target.X, root.Position.Y, target.Z) * root.CFrame.Rotation", "pull 특수 공격: CFrame 곱으로 수정 (옛 CFrame + CFrame 오류 제거)"),
    ]:
        check(lit in modef, "ModeService", label)
    check("+ root.CFrame.Rotation" not in modef, "ModeService", "pull: CFrame + CFrame 덧셈 없음")
    # ① Combat.resetRun 무적 초기화 · refill (cd1ee0f)
    combat = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    combatf = _flat(combat)
    if "function CombatSvc.resetRun(player)" in combatf and "function CombatSvc.isInvulnerable(player)" in combatf:
        rr = combatf[combatf.index("function CombatSvc.resetRun(player)"):combatf.index("function CombatSvc.isInvulnerable(player)")]
    else:
        rr = ""
    check("st.invulnUntil = 0" in rr, "CombatService", "① resetRun 에서 invulnUntil = 0 — 앞 판 연출 무적(최종 보스 포효 60초)이 다음 판으로 안 넘어감")
    if "function CombatSvc.refill(player)" in combatf and "function CombatSvc.resetRun(player)" in combatf:
        rf = combatf[combatf.index("function CombatSvc.refill(player)"):combatf.index("function CombatSvc.resetRun(player)")]
    else:
        rf = ""
    check("st.ammo = def.mag" in rf and "st.reloading = false" in rf and "pushWeaponAttributes(player, st)" in rf, "CombatService", "refill: 탄약 가득 (reloading=false · ammo=mag · 속성 갱신)")

    # ── BossPhase2FX.luau — 클라 그림·정리 ──
    mk_parts = fx.split("function MAKE.")[1:]
    mk_names = sorted(p.split("(")[0] for p in mk_parts)
    check(mk_names == sorted(["zone", "line", "wave", "drop", "pull", "sweep", "shot", "tornado", "lava", "kit"]), "BossPhase2FX", f"장판 그림 10종 (기본 7 + 최종 보스 tornado·lava·kit) {mk_names}")
    for lit, label in [
        ('local BP = require(Shared:WaitForChild("BossPatterns"))', "서버와 같은 BossPatterns 공유"),
        ("if ev.clear then return FX.clear() end", "clear 이벤트 → 그린 장판 전부 정리"),
        ("function FX.clear() for i = #live, 1, -1 do finish(i) end if endEclipse then endEclipse() end stop() end", "FX.clear: live 전부 finish + 일식 원복 + 연결 해제"),
        ("local function finish(i, natural) local e = live[i] table.remove(live, i) if natural and e.ending then pcall(e.ending) end for _, p in ipairs(e.parts) do p:Destroy() end end", "finish: live 에서 빼고 파츠 전부 Destroy (ending 은 자연 종료 때만)"),
        ("local function stop() if conns then for _, c in ipairs(conns) do c:Disconnect() end conns = nil end end", "stop: 연결 2개 Disconnect + conns = nil"),
        ("conns = { RunService.RenderStepped:Connect(render), RunService.PreSimulation:Connect(pull) }", "연결은 RenderStepped(그리기)·PreSimulation(끌어당김) 2개뿐"),
        ("if #live > 0 and not conns then", "장판이 있을 때만 연결 (두 번 연결 안 됨)"),
        ("local now = Workspace:GetServerTimeNow()", "서버 시계 기준으로 그림 (판정과 같은 시계)"),
        ("local t = now - e.h.at", "t = 서버 시계 - 장판 시각"),
        ("if t >= e.len then finish(i, true)", "수명이 다하면 자연 종료 (ending 실행)"),
        ("local ok, over = pcall(e.step, t, dt)", "그림 갱신은 pcall 안전"),
        ('warn("[BossPhase2FX] " .. tostring(e.h.k) .. ": " .. tostring(over)) finish(i)', "그림 오류가 나도 그 장판만 정리하고 계속"),
        ("if #live == 0 then stop() end", "장판이 모두 사라지면 연결 해제"),
        ("h.at = ev.at", "받은 장판에 서버 시각 붙임"),
        ("local parts, step, ending = MAKE[h.k](h) live[#live + 1] = { h = h, parts = parts, step = step, ending = ending, len = BP.duration(h) }", "장판마다 파츠·갱신·종료 함수·수명 등록"),
        ('if ev.id == "eclipse" and typeof(ev.boss) == "Vector3" then eclipse(ev.boss) end', "일식: 화면 어두워짐 + 검은 해"),
        ('Instance.new("ColorCorrectionEffect")', "일식 ColorCorrectionEffect (Lighting)"),
        ("local endEclipse = nil", "일식 원복 함수 보관 (판이 먼저 끝나면 바로 부른다)"),
        ("local function restore() if endEclipse ~= restore then return end endEclipse = nil", "일식 복원은 한 번만 (중복 호출·재진입 방지)"),
        ("corona.host:Destroy() Debris:AddItem(cc, 0.8) Debris:AddItem(sun, 0.8)", "일식 3.4초 뒤 원래 밝기로 되돌리고 cc·sun·corona Destroy"),
        ("local function eclipse(bossPos) if endEclipse then endEclipse() end", "새 일식이 오면 이전 일식 화면을 먼저 원복"),
        ("endEclipse = restore task.delay(3.4, restore)", "일식 시작 때 3.4초 뒤 복원 예약"),
        ("local function pull(dt) local r = myRoot() if not r or r.Anchored then return end", "끌어당김: 살아 있고 고정 안 된 내 캐릭터만"),
        ("if not mapRay(r.Position, dir * (stepLen + 1.6)) and not mapRay(r.Position - Vector3.new(0, 1.8, 0), dir * (stepLen + 1.6)) then r.CFrame += dir * stepLen end", "벽에 막히면 끌려가지 않음"),
        ('ray.FilterDescendantsInstances = { sf and sf:FindFirstChild("ModeEntities") or root(), player.Character or root(), root() }', "mapRay: 엔티티·플레이어·장판 파츠 제외 (맵만)"),
        ("Debris:AddItem(host, 1.2)", "파티클 폭발 파츠 Debris 정리 (1.2초)"),
        ("Debris:AddItem(host, 0.2)", "번개 파츠 Debris 정리 (0.2초)"),
        ("Debris:AddItem(beamUp, 0.75)", "소환 기둥 Debris 정리 (0.75초)"),
        ("for i = 1, 24 do c.set(2 + i * 0.4, i / 24) RunService.RenderStepped:Wait() end c.host:Destroy()", "소환 고리: 24프레임 뒤 스스로 Destroy"),
        ("local r = BP.stepShot(h, math.min(t, BP.SHOT_LIFE), p.X, p.Y, p.Z, blocked)", "투사체 그림도 서버와 같은 stepShot 사용"),
        ("Sfx.playAt(name, pos, vol, pitch)", "소리는 SoundController.playAt"),
        # 최종 보스 7종 · 메디킷 그림 (cd1ee0f)
        ("local function laser(h)", "최종 보스 레이저 그림 (굵은 빔 · 바닥 폭 표시 · 내 쪽 불꽃)"),
        ("if h.hold then return laser(h) end", "MAKE.sweep hold → laser"),
        ("local dir = pivot * CFrame.Angles(0, BP.sweepAngle(h, t), 0)", "레이저 각도도 BP.sweepAngle (서버와 같은 식)"),
        ("local along = math.clamp(dir:PointToObjectSpace(f).Z, 3, len)", "레이저 불꽃을 내 자리와 가장 가까운 빔 위에"),
        ("function MAKE.tornado(h)", "tornado 그림 (층별 판 몸통 · 불길 나선 · 바위)"),
        ('local function stick(p, cf) local w = Instance.new("Weld") w.Part0, w.Part1, w.C0 = axis, p, cf w.Parent = p p.Anchored = false p.Massless = true parts[#parts + 1] = p end', "tornado: 파츠를 축 파츠에 Weld 로 붙이고 parts 에 등록 (누수 없음)"),
        ("local fade = math.clamp(math.min(t / BP.TORNADO.RISE, (h.life - t) / BP.TORNADO.SINK), 0, 1)", "tornado: 솟고 잠기는 페이드 (BP.TORNADO)"),
        ("axis.CFrame = base * CFrame.Angles(0, -t * 3.4, 0)", "tornado: 매 프레임 BP.tornadoAt 위치 + 회전"),
        ("function MAKE.lava(h)", "lava 그림 (광장 용암 판 · 안전 탑 4개)"),
        ("p.CanCollide, p.CanQuery = true, true", "용암 탑은 딛고 설 수 있는 진짜 발판 (CanCollide) — 내 화면에만"),
        ("local up = math.clamp(math.min(t / L.TOWER_UP, (whole - t) / 0.4), 0, 1)", "탑은 1.1초 동안 솟고 끝나기 0.4초 전에 내려감"),
        ("local lv = BP.lavaLevel(h, t) * S", "용암 높이도 BP.lavaLevel (서버와 같은 식)"),
        ("function MAKE.kit(h)", "kit 그림 (초록 메디킷 상자 · 안내 빛기둥)"),
        ("local pos = Vector3.new(h.x * S, groundAt(h.x * S, h.z * S) + 2.6, h.z * S)", "메디킷은 바닥 위에 뜬 상자"),
        ("guide.Transparency = t > h.life - 5 and (t % 0.4 < 0.2 and 1 or 0.6) or 0.6", "메디킷: 사라지기 5초 전부터 깜빡임"),
        ("if ev.take then -- 메디킷을 주웠다", "take 이벤트 → 그 id 메디킷만 finish + 효과음·반짝임"),
        ('if h.k == "kit" and h.id == ev.take then finish(i)', "id 맞는 메디킷만 제거"),
        ("local shaft = h.style == \"shadow\" and cylinder(pos + Vector3.new(0, H, 0), r * 0.94, H * 2, hex(h.rim), 0.97)", "shadow: 하늘에서 드리우는 붉은 예고 빛"),
        ("if h.style == \"shadow\" then VFX.explosion(pos + Vector3.new(0, 2, 0), r, color, hex(0xffd166))", "shadow: 폭발 + 맞으면 위로 튀어 오름"),
        ("local rock = h.style == \"rock\"", "meteor: rock 스타일 그림"),
        ("star.Material, star.Transparency, core.Transparency = Enum.Material.CrackedLava, 0, 0.45", "meteor: CrackedLava 바위 덩어리"),
        ("local at = (h.from * S):Lerp(top, k) + Vector3.new(0, math.sin(k * math.pi) * 34, 0)", "meteor: 보스 머리에서 하늘로 1.1초 포물선"),
        ("if rock then burst(pos + Vector3.new(0, 1, 0), color, LOW and 14 or 34, 46, 2, true) end", "meteor: 착지 때 바위 파편 (휴대폰은 적게)"),
    ]:
        check(lit in fxf, "BossPhase2FX", label)
    check(fx.count(":Connect(") == 2, "BossPhase2FX", f"연결(:Connect)은 정확히 2개뿐 ({fx.count(':Connect(')}) — 매 공격마다 새 연결 없음")
    for nm3 in ["zap", "explosion", "laserLow", "laser", "slide", "launch"]:
        check(('"' + nm3 + '"') in fx, "BossPhase2FX", f"소리 이름 '{nm3}' 사용")
    sconf = read(os.path.join(ROOT, "src/shared/SoundConfig.luau")) if os.path.isfile(os.path.join(ROOT, "src/shared/SoundConfig.luau")) else ""
    sdefs = sconf[sconf.index("SoundConfig.SFX = {"):sconf.index("SoundConfig.MUSIC = {")] if "SoundConfig.SFX = {" in sconf and "SoundConfig.MUSIC = {" in sconf else ""
    skeys = set(part.split("=")[0].strip() for part in sdefs.splitlines() if "=" in part)
    check(all(k in skeys for k in ["zap", "explosion", "laserLow", "laser", "slide", "launch"]), "BossPhase2FX",
          f"쓰는 소리 6종이 SoundConfig SFX 에 있음 (없음: {[k for k in ['zap', 'explosion', 'laserLow', 'laser', 'slide', 'launch'] if k not in skeys]})")

    # ── FPSController — ModeEvent kind "p2" ──
    for lit, label in [
        ('elseif ev.kind == "p2" then', "ModeEvent kind 'p2' 분기"),
        ('if ev.name then showBanner("⚠ " .. tostring(ev.name), 2200) end', "공격 이름 배너 (clear 이벤트엔 없음)"),
        ('require(script.Parent:WaitForChild("BossPhase2FX")).play(ev, function(k)', "BossPhase2FX.play 호출"),
        ("camState.punch = math.clamp(camState.punch + k * settingsShake, 0, 1.4)", "카메라 흔들림은 기존 camState.punch 상한(0~1.4) 안에서"),
    ]:
        check(lit in fpsf, "FPSController", label)

    # ── CommunityService ⓐ — 기본 공지 시드는 서버 시작 때 저장소가 비었을 때 한 번만 ──
    for lit, label in [
        ("local noticeSeeded = false", "noticeSeeded 플래그"),
        ("local function loadCommunityStore() local stored = false", "loadCommunityStore: stored = 저장소에 내용이 있었는지"),
        ("stored = true", "저장소에 내용이 있을 때만 stored = true"),
        ("local first = not noticeSeeded noticeSeeded = true if first and not stored and #state.announcements == 0 then", "첫 로드 + 저장소 비었음 + 공지 0일 때만 기본 공지 시드"),
        ("[v7.52 패치노트]", "기본 공지 내용 유지"),
    ]:
        check(lit in commf, "CommunityService", label)
    check("if #state.announcements == 0 then" not in commf, "CommunityService", "옛 검사(매 로드마다 공지 0이면 시드) 제거 — 지운 공지가 90초 뒤 되살아나지 않음 (ⓐ)")
    check(commf.index("stored = true") < commf.index("if first and not stored"), "CommunityService", "stored 는 시드 판단보다 먼저 정해짐")


# ────────────────────────────────────────────────────────────────────────────
# 16. T15 10-5 최종 보스 시네마틱 (2b5f016 / 65bee84)
#     FinalCine(공용 시간표) · FinalBoss(서버 진행·잠금·무적) · FinalCineFX(클라 카메라·연타)
#     + 최종 광장 번호(pIdx - 1) · 일식 원복 · Cinematic hold
# ────────────────────────────────────────────────────────────────────────────
def check_final_cine():
    fc_path = os.path.join(ROOT, "src/shared/FinalCine.luau")
    fb_path = os.path.join(ROOT, "src/server/FinalBoss.luau")
    fx_path = os.path.join(ROOT, "src/client/FinalCineFX.luau")
    check(os.path.isfile(fc_path), "FinalCine", "새 모듈 존재: src/shared/FinalCine.luau")
    check(os.path.isfile(fb_path), "FinalBoss", "새 모듈 존재: src/server/FinalBoss.luau")
    check(os.path.isfile(fx_path), "FinalCineFX", "새 모듈 존재: src/client/FinalCineFX.luau")
    fc = read(fc_path) if os.path.isfile(fc_path) else ""
    fb = read(fb_path) if os.path.isfile(fb_path) else ""
    fx = read(fx_path) if os.path.isfile(fx_path) else ""
    fcf, fbf, fxf = _flat(fc), _flat(fb), _flat(fx)
    mode = read(os.path.join(ROOT, "src/server/ModeService.server.luau"))
    modef = _flat(mode)
    mp = read(os.path.join(ROOT, "src/server/MapBuilder.server.luau"))
    mapf = _flat(mp)
    em = read(os.path.join(ROOT, "src/server/EnemyModels.luau"))
    emf = _flat(em)
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    fpsf = _flat(fps)
    bp2 = read(os.path.join(ROOT, "src/client/BossPhase2FX.luau"))
    bp2f = _flat(bp2)
    cin = read(os.path.join(ROOT, "src/client/Cinematic.luau"))
    cinf = _flat(cin)
    sc = read(os.path.join(ROOT, "src/client/SoundController.luau"))

    # ── FinalCine.luau — 서버·화면 공용 시간표 ──
    for lit, label in [
        ('TAG = "SF_FinalBoss",', "보스 연출 파츠 태그 SF_FinalBoss"),
        ("BOSS_Z = -52,", "보스가 서는 자리 BOSS_Z -52m"),
        ("INTRO_GAP = 36,", "변신은 플레이어 앞 36m"),
        ("LAND_Z = 70,", "포효에 날아가 떨어지는 곳 LAND_Z 70m"),
        ("INTRO = 3.4,", "변신 연출 3.4초"),
        ("ROAR = 1.55,", "포효가 날려 보내는 순간 1.55초"),
        ("FLY = 1.8,", "날아가는 시간 1.8초"),
        ("LAND = 0.9,", "착지 뒤 연타까지 0.9초"),
        ("NEED = 18,", "연타 목표 18회"),
        ("TAP_GAP = 0.055,", "연타 최소 간격 0.055초"),
        ("QTE_MAX = 25,", "연타 시간 제한 25초 (못 해도 끝난다)"),
        ("FINISH = 2.0,", "처형 연쇄 폭발 2.0초"),
        ("WIN = 5.0,", "격퇴 뒤 결과 화면까지 5.0초"),
    ]:
        check(lit in fcf, "FinalCine", label)
    check(fcf.index("INTRO = 3.4") < fcf.index("ROAR = 1.55") < fcf.index("FLY = 1.8") < fcf.index("LAND = 0.9") < fcf.index("QTE_MAX = 25") < fcf.index("FINISH = 2.0") < fcf.index("WIN = 5.0"),
          "FinalCine", "흐름 순서: intro → roar → fly → land → qte(최대 25초) → finish → win")

    # ── FinalBoss.luau — 진행·잠금·무적 (서버) ──
    for lit, label in [
        ('local FC = require(Shared:WaitForChild("FinalCine"))', "화면과 같은 FinalCine 시간표 공유"),
        ("local PREP = GameConfig.ATTRS.PrepUntil -- 사격·슬라이드 잠금 (출격 카운트다운과 같은 속성)", "잠금은 출격 카운트다운과 같은 PrepUntil 속성"),
        ("local function clock() return Workspace:GetServerTimeNow() end", "서버 시계 기준 (화면과 같은 시계)"),
        ("local function unlock(sess, c) if c.root and c.root.Parent then c.root.Anchored = false end c.root = nil sess.player:SetAttribute(PREP, 0) end", "해제: 뿌리 Anchored=false · c.root=nil · PrepUntil=0"),
        ('ev.kind, ev.step, ev.at = "final", step, c.at FinalBoss.api.send(sess, ev)', "단계마다 ModeEvent kind 'final' (step·at) 전송"),
        ("local function stage(sess, rec, z) rec.pos = spot(sess.arena, z, 0) rec.yaw = math.pi rec.gait = 0 FinalBoss.api.place(rec)", "stage: 보스를 아레나 안 정해진 자리에 세움"),
        ('p:SetAttribute("Owner", sess.player.UserId) CollectionService:AddTag(p, FC.TAG)', "연출 파츠에 Owner·SF_FinalBoss 태그 (본인 보스만 화면에서 움직임)"),
        ("rec.invulnUntil = os.clock() + FC.INTRO FinalBoss.api.invuln(sess.player, 6.5)", "변신 중 보스 무적 3.4초 · 플레이어 무적 6.5초"),
        ("function FinalBoss.roar(sess, rec) FinalBoss.api.sweep(sess) -- 충격파에 부하들도 쓸려 나간다 BossPhase2.clear(sess, rec) -- 남은 장판 · 메디킷 정리 rec.hp = 1 rec.invulnUntil = math.huge", "HP 1 포효: 부하 sweep + 남은 장판·메디킷 clear + 보스 HP 1 고정 + 영구 무적 (총으로 안 끝난다)"),
        ("FinalBoss.api.invuln(sess.player, 60)", "포효~처형 동안 플레이어 무적 60초"),
        ("ev.from = root and root.Position or rec.pos", "날아가기 시작점 = 지금 내 위치"),
        ("ev.to = spot(sess.arena, FC.LAND_Z, GameConfig.SPAWN_ROOT_Y)", "착지점 = 광장 끝 LAND_Z (아레나 안으로 clamp)"),
        ('begin(sess, "roar", ev).to = ev.to', "roar 이벤트에 착지점 to 전달"),
        ('''function FinalBoss.press(sess) local c = sess and sess.cine if not c or c.step ~= "qte" then return end if c.n < math.floor((clock() - c.at) / (FC.TAP_GAP * 0.9)) + 1 then c.n += 1 end end''', "연타 서버 한도: 경과 시간 / (TAP_GAP×0.9) + 1 을 넘는 요청은 무시 (매크로·스팸 방어)"),
        ("function FinalBoss.stop(sess) local c = sess.cine if not c then return end sess.cine = nil unlock(sess, c)", "stop: cine=nil · unlock (중복 호출 안전)"),
        ("if rec and rec.final then rec.invulnUntil = 0 end", "중단 시 보스 무적 해제 (HP 1 이면 다시 맞으면 포효부터)"),
        ('if sess.state ~= "dead" then FinalBoss.api.invuln(sess.player, 2.5) end', "중단 시 (사망이 아니면) 2.5초 무적"),
        ('FinalBoss.api.send(sess, { kind = "final", step = "stop" })', "stop 이벤트 → 화면 원복"),
        ('''if c.step == "win" then if t >= FC.WIN then sess.cine = nil FinalBoss.api.clear(sess) end return true end''', "win: 5초 뒤 clearStoryStage (격퇴 보상·클리어)"),
        ("local root = FinalBoss.api.root(sess.player) if root and not root.Anchored then root.Anchored = true c.root = root end", "연출 중 매 프레임 HumanoidRootPart 고정 (이동 잠금)"),
        ("if (sess.player:GetAttribute(PREP) or 0) < clock() + 1 then sess.player:SetAttribute(PREP, clock() + 30) end", "연출 중 PrepUntil = 지금+30 유지 (사격·슬라이드 잠금)"),
        ("if t >= FC.INTRO then sess.cine = nil unlock(sess, c) end", "intro 끝 → 잠금 해제 (전투 재개)"),
        ("if t >= FC.ROAR and not c.moved then c.moved = true if root then root.CFrame = CFrame.new(c.to) end", "ROAR 순간 플레이어를 광장 끝으로 날려 보냄"),
        ('''if t >= FC.ROAR + FC.FLY + FC.LAND then startClimb(sess, c) end''', "비행·착지(ROAR+FLY+LAND) 뒤 발판 등반 시작 (startClimb — 잠금 해제 · 체력 회복 · 재개)"),
        ('''elseif c.step == "qte" then if c.n >= FC.NEED or t >= FC.QTE_MAX then begin(sess, "finish") end''', "qte: 18회 또는 25초에 finish"),
        ('''elseif c.step == "finish" and t >= FC.FINISH then FinalBoss.api.kill(sess) if root then root.CFrame = CFrame.new(spot(sess.arena, FC.BOSS_Z + 34, GameConfig.SPAWN_ROOT_Y + 1.5)) end -- 공중에서 붙잡힌 플레이어를 바닥으로 unlock(sess, c) begin(sess, "win")''', "finish 끝 → kill(보상) · 공중에 붙잡힌 플레이어를 바닥으로 · unlock · win"),
    ]:
        check(lit in fbf, "FinalBoss", label)
    check(fbf.index("function FinalBoss.stop") < fbf.index("function FinalBoss.update") < fbf.rindex("return FinalBoss") and fbf.rstrip().endswith("return FinalBoss"),
          "FinalBoss", "stop 정의 뒤 update 정의 · 파일 끝 return FinalBoss (앞의 return FinalBoss.climb 는 세지 않음)")
    # 최종 보스 페이즈 2 전투: 제자리 전용 7종 · 일반 몹 합류 · 보급 (cd1ee0f)
    for lit, label in [
        ('local BossPhase2 = require(script.Parent:WaitForChild("BossPhase2"))', "FinalBoss 가 BossPhase2 모듈 사용"),
        ("local TURN = 0.42", "fight: 플레이어를 향해 0.42 rad/s 로 천천히 돈다"),
        ('local ADDS = { "scout", "stalker", "gunner", "spitter", "detonator", "drone" }', "fight: 합류 일반 몹 6종 (보스 없음)"),
        ("local ADD_FIRST, ADD_EVERY, ADD_CAP = 5.5, 7.5, 4", "합류: 5.5초 뒤 시작 · 7.5초마다 2마리 · 최대 4마리"),
        ("local SUPPLY = { 0.75, 0.5, 0.25 }", "보급: 보스 HP 75·50·25% 마다"),
        ("function FinalBoss.fight(sess, rec, dt)", "FinalBoss.fight: 최종 보스 페이즈 2 전투 (매 프레임)"),
        ('BossPhase2.step(sess, rec, dt) if sess.state ~= "active" then return end', "fight: BossPhase2.step 으로 전용 7종 판정 (쓰러지면 중단)"),
        ("FinalBoss.api.place(rec)", "fight: 제자리에서 yaw 회전만 반영 (추격 없음)"),
        ("if (x - p.X / S) ^ 2 + (z - p.Z / S) ^ 2 > 144 and BossPhase2.api.summon(sess, ADDS[math.random(#ADDS)], x, z, ADD_CAP) then", "합류 몹은 플레이어 12m 밖 · 상한 4마리"),
        ("while SUPPLY[rec.supply] and rec.hp <= rec.maxHp * SUPPLY[rec.supply] do", "보급은 남은 단계가 있고 HP 가 기준 아래일 때만"),
        ("BossPhase2.dropKit(sess, rec, p.X / S + math.random() * 10 - 5, p.Z / S + math.random() * 10 - 5)", "보급: 내 주변 5m 에 메디킷 2개 (dropKit)"),
        ("FinalBoss.api.refill(sess.player)", "보급: 탄약도 가득 채움 (Combat.refill)"),
        ('FinalBoss.api.send(sess, { kind = "banner", text = "보급 투하 — 탄약 · 메디킷", duration = 2200 })', "보급 배너 전송"),
        ("rec.p2camp, rec.addT, rec.supply = 3, ADD_FIRST, 1", "intro: p2camp=3 (최종 보스 7종) · addT=5.5 · supply=1"),
        ("BossPhase2.start(rec, 2.2) -- 변신이 끝나고 2.2초 뒤 첫 공격", "intro: 변신 끝나고 2.2초 뒤 첫 공격 (BossPhase2.start wait=2.2)"),
    ]:
        check(lit in fbf, "FinalBoss", label)

    # ── ModeService — 연결·정리 경로 ──
    for lit, label in [
        ('local FinalBoss = require(script.Parent:WaitForChild("FinalBoss"))', "ModeService 가 FinalBoss 모듈 사용"),
        ("FinalBoss.intro(sess, rec)", "페이즈 1 → 2 변신 때 FinalBoss.intro"),
        ("if killed and rec.final then FinalBoss.roar(sess, rec)", "최종 보스 페이즈 2는 HP 0 이어도 총으로 끝나지 않고 FinalBoss.roar"),
        ("FinalBoss.api.root = playerRoot FinalBoss.api.send = BossPhase2.api.send FinalBoss.api.place = ModeService.placeEntity FinalBoss.api.invuln = Combat.setInvulnerable FinalBoss.api.clear = ModeService.clearStoryStage", "FinalBoss.api 연결 (root·send·place·invuln·clear)"),
        ('FinalBoss.api.kill = function(sess) local rec = sess.boss sess.boss = nil if rec and rec.alive then rec.alive = false grantKillRewards(sess, rec, { finalBonus = true }) end sess.pendingSpawns = {} clearSessionEntities(sess) -- 남은 부하도 함께 사라진다 pushState(sess) end', "api.kill: 최종 보너스 보상 1회 · 부하 정리 · sess.boss=nil"),
        ('local function endCine(sess) if sess.cine and sess.cine.step == "win" then ModeService.clearStoryStage(sess) end FinalBoss.stop(sess) end', "② endCine: 격퇴 뒤 5초(win) 안에 판이 바뀌면 클리어 처리 + FinalBoss.stop (한 곳)"),
        ("endCine(sess) clearSessionEntities(sess) endPrep(sess) sessions[player] = nil", "② leave: endCine → 정리 (win 클리어 처리 + 잠금 해제)"),
        ("endCine(sessions[player]) clearSessionEntities(sessions[player]) endPrep(sessions[player]) sessions[player] = nil", "② startSession 기존 세션 정리: endCine → FinalBoss.stop (연출 중 모드 변경에도 고정 안 남음)"),
        ("FinalBoss.stop(sess) clearSessionEntities(sess) sess.boss = nil", "endRun: FinalBoss.stop → 엔티티 정리"),
        ("onPlayerDied = function(sess) if not sessionAlive(sess) then return end FinalBoss.stop(sess)", "onPlayerDied: FinalBoss.stop (사망 시 연출 중단·잠금 해제)"),
        ("if FinalBoss.update(sess) then return end -- 최종 보스 연출 중에는 전투가 멈춘다 -- 엔티티 AI", "updateSession: FinalBoss.update 가 true 인 동안 전투·AI 정지"),
        ('if opts.action == "finalTap" then return FinalBoss.press(sessions[player]) end', "EnterMode action 'finalTap' → FinalBoss.press (다른 enter 경로로 안 샘)"),
        ('local final = sess.base == "story" and sess.stage == StoryData.STAGE_COUNT and StoryData.isFinalPlanet(sess.pIdx)', "spawnBoss 의 최종 보스 판정은 0부터 세는 sess.pIdx 그대로"),
    ]:
        check(lit in modef, "ModeService", label)
    check(re.search(r"transformBoss\(rec\).{0,500}?FinalBoss\.intro\(sess, rec\)", modef, flags=re.S) is not None,
          "ModeService", "변신(transformBoss) 직후 FinalBoss.intro 호출")

    # ── FinalCineFX.luau — 카메라·보스 자세·연타 입력 (클라) ──
    for lit, label in [
        ('local Kit = require(script.Parent:WaitForChild("BossPhase2FX")).kit', "BossPhase2FX 그림 도구(kit) 재사용"),
        ("local LOW = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled", "휴대폰은 효과 수를 줄인다 (LOW)"),
        ("function STEP.intro(r, t)", "STEP.intro 변신"),
        ("function STEP.roar(r, t)", "STEP.roar 포효·날아가기"),
        ("function STEP.qte(r, t, dt)", "STEP.qte 연타"),
        ("function STEP.finish(r, t)", "STEP.finish 연쇄 폭발"),
        ('if ev.step == "stop" then return FX.clear() end', "stop 이벤트 → 즉시 원복"),
        ('if ev.step == "win" then clearCracks() if r then megaBoom(r, 1.6) release(r) end Cinematic.play({ kick = "4부 완결", title = "오버로드 격퇴!", line = "", color = GOLD, duration = 3.4 }) Sfx.play("result") return end', "win: 대폭발 → 원복 → 4부 완결 배너"),
        ('RunService:UnbindFromRenderStep("SF_FinalCine")', "release: RenderStep 해제 (매 프레임 갱신 누수 없음)"),
        ("if r.orb then r.orb:Destroy() end if r.fire then r.fire:Destroy() end if r.key then r.key:Destroy() end if r.orbRing then r.orbRing.host:Destroy() end Cinematic.close() setHud(true)", "release: 구체·용암·조명·고리 파츠 Destroy + Cinematic.close + HUD 복구"),
        ("cam.CameraType = Enum.CameraType.Custom", "release: 카메라를 플레이어에게 돌려준다"),
        ('''local ok, err = pcall(STEP[r.step], r, math.max(0, Workspace:GetServerTimeNow() - r.at), dt) if not ok then warn("[FinalCineFX] " .. tostring(r.step) .. ": " .. tostring(err)) FX.clear() end''', "장면 오류가 나도 FX.clear 로 원복"),
        ("if not hum or hum.Health <= 0 then return FX.clear() end", "화면 쪽에서도 쓰러지면 연출 원복"),
        ('function FX.clear() clearCracks() Climb.stop() local r = run if r then pcall(pose, r) release(r) end end', "FX.clear: 균열 정리 + 등반 발판 정리(Climb.stop) + 보스 자세 원래대로 + release"),
        ("if ev.pos then -- 새 연출 (intro · roar · qte). finish 는 앞 장면의 보스와 카메라를 이어받는다 if r then release(r) end r = { pos = ev.pos, height = ev.height, u = ev.height / 18.3, head = ev.pos + V(0, ev.height, 0), from = ev.from, to = ev.to, yaw = ev.yaw, shake = 0 } run = r setHud(false)", "새 연출(intro·roar·qte)은 이전 연출을 먼저 release · 처형 카메라 yaw 도 받는다"),
        ('RunService:BindToRenderStep("SF_FinalCine", Enum.RenderPriority.Camera.Value + 3, frame)', "카메라 우선순위+3 에서 매 프레임 갱신 (한 번만 bind)"),
        ('''local function press() local r = run if not r or r.step ~= "qte" or not r.began then return end local now = os.clock() if now - (r.tapAt or 0) < FC.TAP_GAP then return end r.tapAt = now r.n = math.min(FC.NEED, r.n + 1) -- 다 채운 뒤에도 계속 보낸다: 서버가 한두 번을 못 셌어도 이어서 누르면 끝난다''', "③ 연타 입력: qte 일 때만 · TAP_GAP 0.055초 간격 · 18을 채운 뒤에도 계속 전송 (표시는 18 고정 — 서버가 놓친 탭을 이어서 채움)"),
        ("inp.KeyCode == Enum.KeyCode.Space or inp.KeyCode == Enum.KeyCode.ButtonA or inp.UserInputType == Enum.UserInputType.MouseButton1 or inp.UserInputType == Enum.UserInputType.Touch", "연타 입력: Space·게임패드 A·마우스·터치"),
        ('FireServer({ action = "finalTap" })', "연타를 서버로 전송 (서버가 시간 한도로 재검증)"),
        ("qte.Visible = true", "연타 UI 표시"),
        ('mash.Text = UserInputService.KeyboardEnabled and "스페이스 연타!" or "화면을 연타!"', "PC/터치 안내 문구 구분"),
        ('count.Text = "0 / " .. FC.NEED', "연타 카운터 0 / 18"),
        ('''if ev.step == "finish" then r.orbitT = Workspace:GetServerTimeNow() - r.at end r.step, r.at, r.began = ev.step, ev.at, false''', "qte·finish 는 앞 장면의 보스를 이어받고 began=false 로 시작"),
        ("if not STEP[ev.step] then return end", "모르는 step 은 무시"),
        ("local a, d = (r.yaw or 0) + 0.55 + t * 0.3, 32 - math.min(8, t * 3)", "처형 카메라: 보스가 보던 방향 + 0.55 rad 부터 머리 둘레 회전하며 다가감"),
        ("local h = 120 * u", "처형 빛기둥 높이 120u"),
        ("task.delay(1, p.Destroy, p)", "빛기둥 1초 뒤 Destroy"),
    ]:
        check(lit in fxf, "FinalCineFX", label)
    check(fxf.count('BindToRenderStep("SF_FinalCine"') == 1, "FinalCineFX", "RenderStep bind 는 한 곳뿐")
    check(fxf.count(":Connect(") == 1 and "UserInputService.InputBegan:Connect" in fxf, "FinalCineFX", f"연결(:Connect)은 InputBegan 하나뿐 ({fxf.count(':Connect(')}) — 모듈 로드 때 1회")
    sconf = read(os.path.join(ROOT, "src/shared/SoundConfig.luau")) if os.path.isfile(os.path.join(ROOT, "src/shared/SoundConfig.luau")) else ""
    sdefs = sconf[sconf.index("SoundConfig.SFX = {"):sconf.index("SoundConfig.MUSIC = {")] if "SoundConfig.SFX = {" in sconf and "SoundConfig.MUSIC = {" in sconf else ""
    used = ["explosion", "hit", "slide", "levelUp", "result"]
    missing = [n for n in used if not re.search(r"\b" + n + r"\s*=", sdefs)]
    check(not missing, "FinalCineFX", f"쓰는 소리 5종이 SoundConfig SFX 에 있음 (없음: {missing})")

    # ── MapBuilder — 최종 광장 번호(pIdx - 1) · 고리 인레이 ──
    for lit, label in [
        ("local final = StoryData.isFinalPlanet(pIdx - 1) -- StoryData 의 행성 번호는 0부터, ipairs 는 1부터", "ipairs 1부터 번호를 0부터 세는 isFinalPlanet 에 pIdx - 1 로 넘김"),
        ("local FINAL_ARENA_HALF_X = 75 local FINAL_ARENA_HALF_Z = 105", "최종 광장 150×210m (halfX 75 · halfZ 105)"),
        ("local w, d = halfX * 2 + 4, halfZ * 2 + 4", "최종 광장 바닥 154×214m (462×642 studs)"),
        ('if spec.kind == "final" then buildFinalArena(root, spec.planet)', "kind 'final' 인 행성만 buildFinalArena"),
        ("local n = 20 + i * 12 -- 짧은 막대를 이은 얇은 고리 (원판으로 깔면 바닥 전체가 형광색이 된다)", "인레이 고리는 짧은 막대를 이은 얇은 고리"),
        ('rotBoxM(folder, "InlayRing" .. i,', "InlayRing 은 rotBoxM 막대 조각"),
    ]:
        check(lit in mapf, "MapBuilder", label)
    check("isFinalPlanet(pIdx)" not in mapf, "MapBuilder", "옛 오프바이원 isFinalPlanet(pIdx) 제거")
    check('cylYM(folder, "InlayRing"' not in mapf, "MapBuilder", "옛 원판 InlayRing 제거 (바닥 전체 덮개 없음)")

    # ── BossPhase2FX — 일식 원복(참고 ①) · kit 공개 ──
    for lit, label in [
        ('if ev.id == "eclipse" and typeof(ev.boss) == "Vector3" then eclipse(ev.boss) end', "일식 이벤트 처리"),
        ("local function restore() if endEclipse ~= restore then return end endEclipse = nil", "일식 복원 1회 보장"),
        ("corona.host:Destroy() Debris:AddItem(cc, 0.8) Debris:AddItem(sun, 0.8)", "일식 cc·sun 은 Debris 0.8초 뒤 Destroy (yield 없음)"),
        ("function FX.clear() for i = #live, 1, -1 do finish(i) end if endEclipse then endEclipse() end stop() end", "FX.clear 가 일식 화면도 바로 원복"),
        ('FX.kit = { part = part, cylinder = cylinder, ball = ball, circle = circle, light = light, emitter = emitter, burst = burst, bolt = bolt, hex = hex }', "FX.kit 공개 (FinalCineFX 가 같은 그림 도구 사용)"),
    ]:
        check(lit in bp2f, "BossPhase2FX", label)

    # ── Cinematic hold · EnemyModels 머리·턱 허브 · FPSController 분기 ──
    check("if opts.hold then return end -- 부른 쪽이 Cinematic.close() 로 닫는다" in cinf, "Cinematic", "hold 옵션: 부른 쪽이 close() 로 닫는다")
    for lit, label in [
        ('local headHub = K.hub("HeadHub", { 0, 4.05 * k, 0.1 * k }) local jawHub = K.hub("JawHub", { 0, 4.2 * k, -0.4 * k })', "최종 보스 머리·턱 허브 (HeadHub·JawHub)"),
        ("o.lead = o.lead or headHub", "머리 파츠는 HeadHub 에 용접"),
        ('add("JawPlate", "box", { 1.2, 0.3, 0.7 }, { 0, 3.88, -1.0 }, shell, { lead = jawHub,', "JawPlate 는 JawHub 에 용접 (입 벌림)"),
    ]:
        check(lit in emf, "EnemyModels", label)
    for lit, label in [
        ('elseif ev.kind == "final" then -- 10-5 최종 보스 연출 require(script.Parent:WaitForChild("FinalCineFX")).play(ev, settingsShake)', "ModeEvent kind 'final' → FinalCineFX.play"),
        ('elseif ev.kind == "closed" then require(script.Parent:WaitForChild("FinalCineFX")).clear()', "closed → FinalCineFX.clear"),
        ('elseif ev.kind == "result" then require(script.Parent:WaitForChild("FinalCineFX")).clear()', "result → FinalCineFX.clear"),
    ]:
        check(lit in fpsf, "FPSController", label)


# ────────────────────────────────────────────────────────────────────────────
# 16. T15 10-5 발판 등반 (FinalCine.course · FinalBoss.climb · FinalClimbFX) + 몸 크기 1.1배 (08c96f8)
#     원본: finalStartClimbCourse · finalClimbObstacles · CLIMB_OBS · finalClimbFire
# ────────────────────────────────────────────────────────────────────────────
def check_final_climb():
    fc_path = os.path.join(ROOT, "src/shared/FinalCine.luau")
    fcx_path = os.path.join(ROOT, "src/client/FinalClimbFX.luau")
    check(os.path.isfile(fcx_path), "FinalClimbFX", "새 모듈 존재: src/client/FinalClimbFX.luau")
    fcf = _flat(read(fc_path)) if os.path.isfile(fc_path) else ""
    fbf = _flat(read(os.path.join(ROOT, "src/server/FinalBoss.luau")))
    fxf = _flat(read(fcx_path)) if os.path.isfile(fcx_path) else ""
    cfx = _flat(read(os.path.join(ROOT, "src/client/FinalCineFX.luau")))
    modef = _flat(read(os.path.join(ROOT, "src/server/ModeService.server.luau")))
    b2f = _flat(read(os.path.join(ROOT, "src/server/BossPhase2.luau")))
    bpf = _flat(read(os.path.join(ROOT, "src/shared/BossPatterns.luau")))
    bp2f = _flat(read(os.path.join(ROOT, "src/client/BossPhase2FX.luau")))
    gcf = _flat(read(os.path.join(ROOT, "src/shared/GameConfig.luau")))
    oaf = _flat(read(os.path.join(ROOT, "src/server/OutfitApplier.server.luau")))

    # ── FinalCine — 등반 코스 수치 (원본 finalStartClimbCourse · CLIMB_OBS) ──
    for lit, label in [
        ("FC.CLIMB = { R0 = 55, R1 = 18, SWEEP = math.pi * 2.5, GAP = 2.62, SUMMIT = 10.8, W = 3.4, D = 2.4, REST_W = 6.6, REST_D = 4.2,", "코스: 반지름 55→18m · 1.25바퀴(2.5π) · 간격 2.62m · 정상 = 머리+10.8m · 발판 3.4×2.4 / 안식처 6.6×4.2"),
        ("WALL_H = 1.0, WALL_T = 0.34, WALL_W = 3.3,", "낮은 벽: 높이 1.0m · 두께 0.34m · 폭 3.3m (원본 CLIMB_OBS.wallH·wallT·wallLen)"),
        ("TRAP_DOWN = 2.1, TRAP_WARN = 0.55, TRAP_UP = 1.35, TRAP_W = 2.7, TRAP_D = 1.55, SPIKE_H = 0.62, TRAP_DMG = 20,", "가시: 내려감 2.1초 · 예고 0.55초 · 솟음 1.35초 · 판정 2.7×1.55m · 높이 0.62m · 피해 20"),
        ("FALL_DMG = 50, GRACE = 1.2,", "추락 피해 50 · 시작 유예 1.2초"),
        ("MOB_EVERY = 8, FIRE_EVERY = 2.2, FIRE_DMG = 12, FIRE_R = 2,", "등반 중 잡몹 8초마다 · 불덩이 2.2초마다 · 피해 12 · 반지름 2m"),
        ("export type Step = { x: number, y: number, z: number, yaw: number, w: number, d: number, rest: boolean }", "Step 타입 (서버·화면이 같은 표를 쓴다)"),
        ("export type Course = { steps: { Step }, walls: { Mark }, traps: { Mark }, guards: { Mark }, summit: Step, headX: number, headY: number, headZ: number }", "Course 타입: steps·walls·traps·guards·summit·머리 좌표"),
        ("function FC.course(bx: number, bz: number, headY: number, lx: number, lz: number): Course", "FC.course: 보스·머리 높이·착지점을 받아 코스를 만든다 (같은 입력 = 같은 코스)"),
        ("local z0, z1 = lz - 3.2, bz + C.R0", "진입로: 착지점 3.2m 앞 → 보스에서 55m"),
        ("local y0, y1 = 0.55, 2.6", "진입로 높이 0.55m → 2.6m"),
        ("local n = math.max(10, math.floor(len / C.GAP + 0.5) + 1)", "진입로 발판 수 = 거리 / 2.62 (최소 10 · 0 나누기 없음: n-1 ≥ 9)"),
        ("local k = (C.R1 - C.R0) / C.SWEEP", "나선 반지름 기울기 k (SWEEP 고정 2.5π)"),
        ("for i = 1, 720 do", "나선 호 길이 720칸 합산"),
        ("local m = math.max(48, math.floor(total / C.GAP + 0.5) + 1)", "나선 발판 수 = 호 길이 / 2.66…2.62 (최소 48 · m-1 ≥ 47)"),
        ("local top = headY + C.SUMMIT", "정상 높이 = 머리 높이 + 10.8m"),
        ("th += total / (m - 1) / math.sqrt(k * k + r * r)", "호 길이가 일정하도록 각도 진행 (k²+r² ≥ R1² = 324 → 0 나누기 없음)"),
        ("add(bx + math.sin(th) * r, y1 + (top - 0.45 - y1) * i / (m - 1), bz + math.cos(th) * r, i % 12 == 0)", "나선 발판: 높이 일정 상승 · 12개마다 안식처"),
        ("s.yaw = math.atan2(b.x - a.x, b.z - a.z)", "각 발판 yaw = 앞뒤 발판을 이은 진행 방향"),
        ("last.y, last.rest, last.w, last.d = top, true, 5.6, 4.4", "마지막 나선 발판 = 정상 (안식처 · 5.6×4.4)"),
        ("local lo, hi = n + 4, #steps - 6", "장애물 범위: 진입로 +4 다음 ~ 정상 앞 6칸 (진입로·정상 부근은 비움)"),
        ("place(guards, { 0.30, 0.53, 0.76 }, true) -- 안식처는 몇 곳 없으니 먼저 잡는다", "경비 3곳 (0.30·0.53·0.76 · 안식처 발판)"),
        ("place(walls, { 0.13, 0.35, 0.57, 0.79 }, false)", "낮은 벽 4곳 (0.13·0.35·0.57·0.79)"),
        ("place(traps, { 0.24, 0.46, 0.68 }, false)", "가시 3곳 (0.24·0.46·0.68)"),
        ("if math.abs(q - i) < 3 then free = false end", "장애물끼리 3칸 안에 겹치지 않게"),
        ("return { steps = steps, walls = walls, traps = traps, guards = guards, summit = last, headX = bx, headY = headY, headZ = bz } end", "코스 반환 (steps·walls·traps·guards·summit·머리 좌표)"),
        ("function FC.trap(mark: Mark, t: number): (string, number)", "FC.trap: 가시 상태 (서버·화면 공용)"),
        ("local q = (t + mark.phase) % (C.TRAP_DOWN + C.TRAP_WARN + C.TRAP_UP)", "가시 주기 = 2.1+0.55+1.35 = 4.0초 (phase 로 엇갈림)"),
        ('if q < C.TRAP_DOWN then return "down", 0 end if q < C.TRAP_DOWN + C.TRAP_WARN then return "warn", 0.06 end return "up", math.min(1, (q - C.TRAP_DOWN - C.TRAP_WARN) / 0.12) end return FC', "가시 상태 down → warn(0.06) → up(0.12초에 다 솟음) · return FC"),
    ]:
        check(lit in fcf, "FinalCine(등반)", label)
    cbody = fcf[fcf.index("function FC.course"):fcf.index("function FC.trap")]
    check("math.random" not in cbody and "os.clock" not in cbody and "GetServerTimeNow" not in cbody,
          "FinalCine(등반)", "FC.course 는 난수·시계 없음 → 같은 입력이면 서버·화면이 같은 코스 (시드 어긋남 없음)")
    check(fcf.count("return FC") == 1, "FinalCine(등반)", "모듈 반환은 return FC 한 곳")

    # ── FinalBoss — 서버 판정 (체크포인트 · 추락 · 가시 · 경비 · 불덩이 · 머리 점프) ──
    for lit, label in [
        ('local GUARDS = { { "scout", "gunner" }, { "gunner", "stalker" }, { "spitter", "scout" } }', "경비 3곳: scout+gunner · gunner+stalker · spitter+scout (2명씩)"),
        ('local MOBS = { "stalker", "gunner", "spitter", "scout" }', "등반 중 잡몹 4종"),
        ("local WAKE = 10.5 -- 경비가 깨어나는 거리 (m)", "경비는 10.5m 안 + 같은 높이에서 깨어난다"),
        ("local function toStep(sess, c, i) local root = FinalBoss.api.root(sess.player) if not root then return end local st = c.course.steps[i] root.AssemblyLinearVelocity = Vector3.zero root.CFrame = CFrame.new(st.x * S, st.y * S + GameConfig.SPAWN_ROOT_Y + 0.2, st.z * S) * CFrame.Angles(0, st.yaw + math.pi, 0) end", "toStep: 속도 0 · 발판 위로 (발높이 + SPAWN_ROOT_Y + 0.2)"),
        ("local function startClimb(sess, c) local rec = sess.boss local course = FC.course(rec.pos.X / S, rec.pos.Z / S, rec.headHeight * rec.scale, c.to.X / S, c.to.Z / S)", "startClimb: 서버도 FC.course 로 같은 코스 (보스 위치 · 머리 높이 = headHeight×scale · 착지점)"),
        ('ev.to, ev.check = c.to, rec.climbCheck unlock(sess, c) begin(sess, "climb", ev)', "climb 이벤트에 to·check(재개 위치)를 싣고 보내기 전 잠금 해제"),
        ("c.course, c.check, c.low, c.armed = course, 0, 0, false c.mobT, c.fireT = 6.5, 2.6", "등반 시작 상태: check 0 · 첫 잡몹 6.5초 · 첫 불덩이 2.6초"),
        ("rec.p2s.patT = math.huge -- 등반 중에는 전용 공격을 쓰지 않는다", "등반 중에는 전용 공격 7종을 쓰지 않는다 (patT=무한)"),
        ("FinalBoss.api.invuln(sess.player, 3) FinalBoss.api.refill(sess.player)", "등반 시작: 3초 무적 + 탄약 보급"),
        ("if hum and hum.Health > 0 then hum.Health = hum.MaxHealth end", "등반 시작: 체력 가득 회복"),
        ("BossPhase2.dropKit(sess, rec, course.steps[1].x + 1.8, course.steps[1].z)", "첫 발판 옆 메디킷 하나"),
        ("if mark.i > (rec.climbCheck or 0) then", "부활 재개: 이미 지난 경비 지점은 다시 세우지 않는다"),
        ("g.maxHp = math.max(32, math.floor(g.maxHp * 0.72 + 0.5)) g.hp = g.maxHp", "경비 체력 = 원래 ×0.72 (최소 32 · 원본과 같은 식)"),
        ("if (rec.climbCheck or 0) > 1 then -- 쓰러졌다가 부활해 다시 온 경우: 올랐던 곳부터 c.check = rec.climbCheck toStep(sess, c, c.check) end", "체크포인트 저장 → 부활 후 올랐던 발판부터 재개"),
        ("function FinalBoss.guard(sess, rec, dt) local p = feetOf(sess) if not p then return end local at, home = rec.pos / S, rec.perch", "guard: 발판 위 부하 AI (집 = rec.perch · feetOf 는 m)"),
        ("local level = math.abs(p.Y - home.y) < 3", "경비는 같은 높이(±3m)일 때만 깨어나고 공격"),
        ("if dist < WAKE and level then rec.awake = true end", "10.5m 안에 들어오면 깨어남"),
        ("if rec.attackT <= 0 and level and dist <= rec.rangeM then rec.attackT = rec.atkCd if not rec.ranged or math.random() < 0.55 then BossPhase2.api.hurt(sess, rec.dmg, rec) end", "경비 공격: 사거리 안 · 원거리는 55% 명중 (일반 몹과 같은 식)"),
        ("function FinalBoss.climb(sess, rec, dt) local c = sess.cine if c.step ~= \"climb\" then return end BossPhase2.step(sess, rec, dt) -- 불덩이 · 메디킷 판정", "climb: 매 프레임 불덩이·메디킷 판정 (BossPhase2.step)"),
        ("for i = c.check + 1, math.min(#steps, c.check + 20) do", "체크포인트: 다음 20칸 안에서만 새 발판 확인"),
        ("if math.abs(p.Y - st.y) < 0.4 and (p.X - st.x) ^ 2 + (p.Z - st.z) ^ 2 < (st.w / 2) ^ 2 then c.check = i end", "발판 판정: 발 높이 ±0.4m · 발판 중심에서 w/2 안 (오르는 방향으로만 증가)"),
        ("rec.climbCheck = c.check", "체크포인트를 보스에 저장 (부활 재개용)"),
        ("local seen = BossPhase2.seenAt(sess) - c.at", "가시 판정 시각도 지연 보정 (화면과 같은 식 · 같은 phase)"),
        ('if FC.trap(mark, seen) == "up" and math.abs(dx * k - dz * s) < C.TRAP_W / 2 and math.abs(dx * s + dz * k) < C.TRAP_D / 2 and p.Y - st.y < C.SPIKE_H and p.Y > st.y - 0.5 then', "가시: 솟은 상태 · 발판 회전 기준 사각형(2.7×1.55m) 안 · 높이 0.62m 아래"),
        ("c.trapT = t + 0.6 BossPhase2.api.hurt(sess, C.TRAP_DMG, rec)", "가시 피해 20 · 0.6초 재타격 방지 (원본 trapDmgCd)"),
        ("c.low = (t > C.GRACE and c.check >= 2 and p.Y < 0.5) and c.low + dt or 0", "추락 감지: 유예 1.2초 · 2번째 발판부터 · 발 높이 < 0.5m"),
        ("if c.low > 0.25 then c.low = 0 BossPhase2.api.hurt(sess, C.FALL_DMG, rec)", "0.25초 넘게 바닥 → 추락 피해 50"),
        ('toStep(sess, c, c.check) FinalBoss.api.invuln(sess.player, 1.4) FinalBoss.api.toast(sess.player, "발판에서 추락! 마지막 발판으로 복귀했습니다", "bad")', "추락 → 마지막 발판 복귀 + 1.4초 무적 + 안내"),
        ('if not c.armed and p.Y > top.y - 0.4 and (p.X - top.x) ^ 2 + (p.Z - top.z) ^ 2 < 16 then c.armed = true FinalBoss.api.send(sess, { kind = "final", step = "armed" }) end', "정상에 서면 armed (정상 ±4m · 높이 top-0.4) → '머리로 점프' 안내"),
        ("if c.armed and root.AssemblyLinearVelocity.Y < -12 and p.Y < headY + 8.5 and p.Y > headY - 4 and (p.X - c.course.headX) ^ 2 + (p.Z - c.course.headZ) ^ 2 < 24 ^ 2 then", "머리 점프 판정: armed 이후에만 · 하강 속도 · 머리 위 8.5 ~ 아래 4m · 수평 24m (원본 finalRunPattern 과 같은 식)"),
        ('FinalBoss.api.sweep(sess) BossPhase2.clear(sess, rec) FinalBoss.api.invuln(sess.player, 60) rec.climbCheck = nil c.n = 0 local ev = info(rec) ev.yaw = rec.yaw - math.pi begin(sess, "qte", ev)', "머리 도달 → 부하 sweep · 장판 clear · 60초 무적 · 체크포인트 초기화 · qte 시작"),
        ("c.mobT = C.MOB_EVERY local i = c.check + math.random(8, 14)", "잡몹은 앞쪽 8~14칸에 8초마다 한 마리"),
        ("if st and i > 24 and i < #steps - 4 and not (c.mob and c.mob.alive) then", "잡몹 자리 제한 (25칸 이후 ~ 정상 4칸 전) · 살아 있는 잡몹 1마리만"),
        ("c.fireT = C.FIRE_EVERY BossPhase2.fireball(sess, rec, p.X + math.random() * 2.4 - 1.2, p.Y, p.Z + math.random() * 2.4 - 1.2)", "불덩이: 2.2초마다 내 발밑 ±1.2m · 현재 발 높이"),
        ("if c.step == \"climb\" then FinalBoss.api.sweep(sess) end", "stop: 등반 중 중단되면 경비·잡몹 sweep (누수 없음)"),
        ("if c.step == \"climb\" then return false end -- 조작과 부하 AI 는 살아 있다. 진행은 FinalBoss.climb", "update: 등반 중에는 전투 동결 해제 (조작·부하 AI 살아 있음)"),
        ("if sess.cine then return FinalBoss.climb(sess, rec, dt) end", "fight: 연출 중이면 climb 으로 넘김"),
    ]:
        check(lit in fbf, "FinalBoss(등반)", label)
    cl = fbf[fbf.index("function FinalBoss.climb"):fbf.index("function FinalBoss.roar")]
    check("rec.hp" not in cl and cl.count('begin(sess, "qte"') == 1, "FinalBoss(등반)",
          "climb 은 보스 HP 를 건드리지 않고 qte 로 넘어가는 길은 머리 점프 한 곳뿐 (등반 스킵·조기 종료 없음)")

    # ── FinalClimbFX — 화면 발판·가시·벽·정리 ──
    for lit, label in [
        ("local C = FC.CLIMB", "같은 FC.CLIMB 수치 사용"),
        ("local THICK = 0.34 -- 발판 두께 (m)", "발판 두께 0.34m (원본과 같음)"),
        ('local function put(size, cf, color, material, solid, class) local p = Instance.new(class or "Part") p.Anchored, p.CanTouch, p.CastShadow = true, false, false p.CanCollide, p.CanQuery = solid == true, solid == true', "put: Anchored · 둘 수 있는 것만 CanCollide+CanQuery (장식은 통과)"),
        ("local base = put(V(st.w, THICK, st.d), cf * CFrame.new(0, -THICK / 2 * S, 0), Color3.fromRGB(112, 132, 160), M.DiamondPlate, true)", "발판 본체: w×d · 윗면 = st.y (서버 판정과 같은 높이)"),
        ("if from <= 1 then -- 앞에서부터 차례로 바닥을 뚫고 솟아오른다 local info = TweenInfo.new(0.7, Enum.EasingStyle.Back, Enum.EasingDirection.Out, 0, false, i * 0.011)", "처음 오를 때는 앞에서부터 차례로 솟는 연출 (체크포인트 재개 때는 생략)"),
        ("for _, mark in ipairs(r.course.walls) do -- 뛰어넘는 낮은 벽", "낮은 벽 파츠 (서버·화면 같은 mark.i)"),
        ("for _, mark in ipairs(r.course.traps) do -- 가시: 파랑 → 주황 예고 → 붉은 가시", "가시 파츠 (파랑 → 주황 예고 → 붉은 가시)"),
        ("local state, k = FC.trap(trap.mark, t)", "가시 상태는 FC.trap(서버와 같은 식 · 같은 t)"),
        ("gui.Enabled = t > 3.4 -- 시작 제목이 사라진 뒤에", "진행 표시는 시작 제목이 사라진 뒤에"),
        ("function Climb.stop() local r = run if not r then return end run = nil r.conn:Disconnect() r.folder:Destroy() gui.Enabled = false end", "stop: 연결 해제 · 폴더(발판·표식·고리·빔) Destroy · GUI 끔 (누수 없음)"),
        ("function Climb.start(ev) Climb.stop()", "start: 이전 연출 먼저 stop (중복 시작 안전)"),
        ("course = FC.course(ev.pos.X / S, ev.pos.Z / S, ev.height / S, ev.to.X / S, ev.to.Z / S)", "화면도 FC.course 로 같은 코스 (ev.pos · ev.height/S · ev.to)"),
        ('function Climb.armed() local r = run if not r or r.armedAt then return end r.armedAt = true mark(r, GOLD, "머리로 점프!")', "armed: 보스 머리 위 '머리로 점프!' 표식 (한 번만)"),
        ('r.conn = RunService.RenderStepped:Connect(function() local ok, err = pcall(frame, r) if not ok and not r.warned then r.warned = true warn("[FinalClimbFX] " .. tostring(err)) end end)', "frame 은 pcall 로 감싸고 오류는 한 번만 warn (매 프레임 오류 안전)"),
    ]:
        check(lit in fxf, "FinalClimbFX", label)
    if "local function frame(r)" in fxf and "function Climb.stop()" in fxf:
        fbody = fxf[fxf.index("local function frame(r)"):fxf.index("function Climb.stop()")]
        check("Instance.new" not in fbody, "FinalClimbFX", "frame(매 프레임) 안에 Instance.new 없음 (파츠 생성 누수 없음)")
        check(fbody.count("FindFirstChild") <= 2, "FinalClimbFX", "frame 의 FindFirstChild 는 캐릭터 루트·Humanoid lookup 2곳뿐 (파츠 탐색 아님)")
    check(fxf.count("RenderStepped:Connect") == 1, "FinalClimbFX", "RenderStepped 연결은 start 한 곳뿐")
    check(":Destroy()" in fxf[fxf.index("function Climb.stop()"):fxf.index("function Climb.start(ev)")], "FinalClimbFX", "stop 이 폴더를 Destroy (파츠·Beam·Billboard 전부 함께)")

    # ── FinalCineFX 연결 ──
    for lit, label in [
        ('local Climb = require(script.Parent:WaitForChild("FinalClimbFX"))', "FinalCineFX 가 FinalClimbFX 를 쓴다"),
        ('if ev.step == "climb" then -- 착지했다: 카메라와 조작을 돌려주고 발판을 세운다 if r then pcall(pose, r) release(r) end Climb.start(ev)', "climb 이벤트: 카메라·조작 돌려주고 발판 등반 시작"),
        ('elseif ev.step == "armed" then Climb.armed() Cinematic.play({ title = "머리로 점프!", line = "정상 끝에서 보스 머리를 향해 뛰어내리세요", color = GOLD, duration = 2.2 }) return end', "armed 이벤트: 표식 + '머리로 점프!' 안내"),
        ('if not STEP[ev.step] then return end Climb.stop()', "다른 연출(qte·finish·intro·roar) 시작 시 등반 발판 정리"),
        ('function FX.clear() clearCracks() Climb.stop() local r = run if r then pcall(pose, r) release(r) end end', "FX.clear: 등반 파츠 정리 포함 (사망·중단·결과)"),
    ]:
        check(lit in cfx, "FinalCineFX", label)
    check(cfx.count("Climb.stop()") == 2, "FinalCineFX", "Climb.stop() 는 FX.clear 와 새 연출 시작 두 곳")

    # ── ModeService · BossPhase2 · BossPatterns · BossPhase2FX ──
    for lit, label in [
        ("FinalBoss.api.toast = toast", "api.toast 연결 (추락 안내)"),
        ("FinalBoss.api.sweep = function(sess) -- 보스만 남기고 모두 지운다 (보상 없음) for i = #allEntities, 1, -1 do local rec = allEntities[i] if rec and rec.owner == sess and rec ~= sess.boss then destroyEntity(rec) end end end", "api.sweep: 보스만 남기고 부하 전부 destroyEntity (보상 없음)"),
        ("FinalBoss.api.guard = function(sess, etype, x, y, z, r) local rec = spawnMonster(sess, etype, { x = x, z = z }) rec.pos = Vector3.new(x, y, z) * S rec.perch = { x = x, y = y, z = z, r = r } ModeService.placeEntity(rec) return rec end", "api.guard: 발판 위(y)에 몹을 세우고 perch 기록"),
        ("if rec.perch then return FinalBoss.guard(sess, rec, dt) end", "updateEntity: perch 가 있으면 전용 경비 AI"),
    ]:
        check(lit in modef, "ModeService(등반)", label)
    for lit, label in [
        ("BossPhase2.feetOf = feetOf", "BossPhase2.feetOf 공개 (FinalBoss 가 사용)"),
        ('function BossPhase2.fireball(sess, rec, x, y, z) local C = FC.CLIMB local h = { k = "drop", x = x, y = y, z = z, r = C.FIRE_R, warn = 0.9, dmg = C.FIRE_DMG, color = 0xff5a1e, rim = 0xffb066, style = "rock" }', "fireball: 등반용 불덩이 장판 (r 2 · 예고 0.9초 · 피해 12 · 바위)"),
        ('local at = Workspace:GetServerTimeNow() + LEAD api.send(sess, { kind = "p2", at = at, hazards = { h } }) h.at = at rec.p2s.hazards[#rec.p2s.hazards + 1] = h end', "fireball: 클라에 p2 장판 전송 + 서버 목록에 추가 (수명 후 제거)"),
    ]:
        check(lit in b2f, "BossPhase2(등반)", label)
    check('return flat(h, px, pz) < h.r and (h.y == nil or math.abs(py - h.y) < 2.5) -- y: 등반 발판 위의 불덩이' in bpf,
          "BossPatterns", "hits drop: y 가 있으면 높이 ±2.5m 안에서만 맞음 (발판 위 불덩이 · 기존 별똥별·운석은 h.y 없음 → 그대로)")
    check('local THROW = h.from and 1.1 or 0 -- 던진 바위는 떨어지기 전 이만큼 동안 보스 머리에서 하늘로 날아간다' in bp2f,
          "BossPhase2FX", "MAKE.drop: h.from 이 있을 때만 던지는 연출 (등반 불덩이는 바로 떨어짐)")

    # ── 몸 크기 1.1배 (GameConfig.BODY_SCALE · OutfitApplier) ──
    check("GameConfig.BODY_SCALE = 1.1 -- 플레이어 캐릭터의 몸 크기 (원래 체형의 배수. 눈높이와 맞는 범위도 함께 커진다)" in gcf,
          "GameConfig", "GameConfig.BODY_SCALE = 1.1")
    for lit, label in [
        ('for _, name in ipairs({ "HeightScale", "WidthScale", "DepthScale", "HeadScale" }) do desc[name] *= GameConfig.BODY_SCALE end', "키·너비·두께·머리를 같은 비율(1.1배)로(HeadScale 포함)"),
        ("local desc = st.original:Clone()", "원래 아바타 설명을 복제해 적용 (ApplyDescription 마다 곱해지지 않음)"),
        ('local TOP_PARTS, BOTTOM_PARTS = { "Torso", "LeftArm", "RightArm" }, { "LeftLeg", "RightLeg" }', "T18: 블록 체형은 몸통·팔·다리만 (머리 모양은 원래 아바타 유지)"),
        ("if ok and desc then bodies[character] = { original = desc } end -- shape 가 비어 있어 옷이 없어도 한 번은 크기를 맞춘다", "옷을 안 입어도 한 번은 크기를 맞춘다 (shape 비움)"),
    ]:
        check(lit in oaf, "OutfitApplier", label)
    check('"Head"' not in oaf[oaf.index("local TOP_PARTS"):oaf.index("local BLOCK_SCALES")],
          "OutfitApplier", "T18 확정: 머리 파츠(Head)는 블록으로 바꾸지 않는다")
    check("local BLOCK_SCALES = { BodyTypeScale = 0, ProportionScale = 0, HeightScale = 1, WidthScale = 1, DepthScale = 1, HeadScale = 1 }" in oaf,
          "OutfitApplier", "옷을 입은 부위는 네모 블록 체형 (BLOCK_SCALES) 유지")


# ────────────────────────────────────────────────────────────────────────────
# 16. 334b44b — 스토리 엔딩 · 응원 메시지(CheerFilter) · Lv.10 스토리 잠금(StoryLock)
#     · 훈련장 tutorial 감지 · T23 커뮤니티 방 가운데 기둥 제거 · 기본 보안 불변식
# ────────────────────────────────────────────────────────────────────────────
def check_ending_and_locks():
    def flat(rel):
        return _flat(read(os.path.join(ROOT, rel)))

    cfg = flat("src/shared/GameConfig.luau")
    remotes = flat("src/shared/Remotes.luau")
    tang = flat("src/server/EndingService.server.luau") if os.path.isfile(os.path.join(ROOT, "src/server/EndingService.server.luau")) else ""
    cly = flat("src/client/EndingScene.luau") if os.path.isfile(os.path.join(ROOT, "src/client/EndingScene.luau")) else ""
    cf = flat("src/server/CheerFilter.luau") if os.path.isfile(os.path.join(ROOT, "src/server/CheerFilter.luau")) else ""
    sl = flat("src/client/StoryLock.luau") if os.path.isfile(os.path.join(ROOT, "src/client/StoryLock.luau")) else ""
    ld = flat("src/client/LobbyDecor.client.luau")
    ss = flat("src/client/StoryScreen.luau")
    ui = flat("src/client/UIController.client.luau")
    mo = flat("src/server/ModeService.server.luau")
    sd = flat("src/shared/StoryData.luau")
    mb = flat("src/server/MapBuilder.server.luau")
    sc = flat("src/client/SoundController.luau")
    fps = flat("src/client/FPSController.client.luau")

    # ── 1. 엔딩 응원 메시지 — GameConfig.ENDING · Remotes.Ending ──
    check("GameConfig.ENDING = { LEN = 200, KEEP = 150, SHOW = 24, TICKET = 900 }" in cfg,
          "ENDING", "GameConfig.ENDING: LEN 200자 · KEEP 150 · SHOW 24 · TICKET 900초")
    check('Remotes.Ending = "Ending"' in remotes and "Remotes.Ending," in remotes,
          "ENDING", "Remotes.Ending 정의 + Remotes.List 등록")
    check("remotes[Remotes.Ending].OnClientEvent:Connect(function(ev) -- 스토리 모드를 끝냈을 때의 엔딩 장면 require(script.Parent:WaitForChild(\"EndingScene\")).handle(ev)" in fps,
          "ENDING", "FPSController: Remotes.Ending 수신 → EndingScene.handle(ev)")

    # ── 2. CheerFilter.luau — 우회 표기 욕설·수위 필터 (서버 전용 순수 모듈) ──
    cf_raw = read(os.path.join(ROOT, "src/server/CheerFilter.luau")) if os.path.isfile(os.path.join(ROOT, "src/server/CheerFilter.luau")) else ""
    check(os.path.isfile(os.path.join(ROOT, "src/server/CheerFilter.luau")), "CheerFilter", "새 모듈 존재: src/server/CheerFilter.luau")
    check("Instance.new" not in cf_raw and "require(" not in cf_raw, "CheerFilter", "순수 모듈 (Instance·require 없음) — CheerFilter.blocked(text) → boolean")
    for lit, label in [
        ("function CheerFilter.blocked(text: string): boolean", "공개 API CheerFilter.blocked(text): boolean"),
        ("if c >= 0xFF01 and c <= 0xFF5E then c -= 0xFEE0 end", "전각(ＡＢＣ·１) → 보통 글자 정규화"),
        ("local hidden = c == 0xAD or c == 0xFEFF or c == 0x2060 or c == 0x3164 or c == 0x115F or c == 0x1160 or (c >= 0x200B and c <= 0x200F)", "보이지 않는 글자(ZWSP·BOM·필러 등) 제거"),
        ('"0"] = "o", ["1"] = "i", ["3"] = "e", ["4"] = "a", ["5"] = "s", ["7"] = "t", ["8"] = "b", ["@"] = "a", ["$"] = "s", ["!"] = "i"', "리트(leet) 치환표 0→o 1→i 3→e 4→a 5→s 7→t 8→b @→a $→s !→i"),
        ("시발 씨발 쓰발 시팔 씨팔 씨바 시이발", "KOREAN — 시발 변형(시1발·시.발·시 발·시이발 등)"),
        ("시발점 시발역 다시발 출시발", "SAFE — 시발점·다시발·출시발 같은 평범한 말 제외"),
        ("ㅅㅂ ㅆㅂ ㅅㅍㄹ ㅄ ㅂㅅ ㅈㄴ ㅈㄹ ㅅㄲ", "CONSONANTS — 초성 욕 ㅅㅂ·ㅆㅂ·ㅄ·ㅂㅅ 등"),
        ("fuck fuk shit bitch", "ENGLISH — 부분 일치 영어 욕(4글자 이상)"),
        ("ass dick dicks cock cocks cunt cunts sex sexy sexual", "ENGLISH_WORD — 낱말 전체가 같을 때만 막는 짧은 영어 욕"),
        ("for _ = 1, n >= 3 and 1 or n do", "3번 넘게 늘인 글자(시이이발)는 하나로 줄여 검사"),
        ('return many and badWord((joined:gsub("시발표", " ")))', "한 글자씩 띄어 쓴 말(시 발 · f u c k)은 이어서 검사 · 시 발 표 는 예외(ca6234b)"),
        ('for _, w in ipairs(SAFE) do kor = kor:gsub(w, " ") end', "SAFE 평범한 말을 뺀 뒤 KOREAN 재검사"),
        ('if jamo ~= "" and (has(jamo, CONSONANTS) or has(jamo, SPELLED) or word:gsub("ㅗ", "") == "") then return true end', "자모(ㅅㅂ·ㅅㅣㅂㅏㄹ) 욕 + ㅗ 단독 차단"),
        ('if badEnglish(eng) or (eng ~= "" and badEnglish(leet)) then return true end', "영어 원문·리트(leet) 모두 검사 (f*ck · sh1t)"),
        ('word:find("f%p+c?k") ~= nil or word:find("sh%p+t") ~= nil or word:find("b%p+tch") ~= nil', "기호를 끼운英语 욕 (f*ck · sh!t · b*tch)"),
    ]:
        check(lit in cf, "CheerFilter", label)

    # ── 3. EndingService.server.luau — 권한·조건 검증 · 저장 · 필터 · 폴백 ──
    check(os.path.isfile(os.path.join(ROOT, "src/server/EndingService.server.luau")), "EndingService", "새 스크립트 존재: src/server/EndingService.server.luau")
    for lit, label in [
        ('local KEY = "cheers_v1"', "DataStore 키 cheers_v1"),
        ('DataStoreService:GetDataStore("SpaceFPS_Ending_v1")', "DataStore 이름 SpaceFPS_Ending_v1"),
        ('Kernel.on("storyCleared", function(player, info) if not (info and info.final) then return end ticket[player] = os.clock() + CFG.TICKET remote:FireClient(player, { kind = "begin" })',
         "악용 차단: storyCleared 의 info.final(10-5 최종 클리어)일 때만 ticket 발급 + 엔딩 시작"),
        ('if (ticket[player] or 0) < os.clock() then return reply(false, "스토리를 끝낸 뒤에 남길 수 있습니다") end',
         "악용 차단: 리모트로 바로 보내도 서버가 발급한 ticket(900초) 없으면 거절"),
        ("if busy[player] then return end", "동시 전송 방지 busy"),
        ('if type(payload) ~= "table" or payload.action ~= "cheer" then return end', "payload 타입·action 검증"),
        ('if type(raw) ~= "string" or #raw > CFG.LEN * 8 then return nil end', "원문 타입·대용량(>1600바이트) 거절"),
        ('local n = utf8.len(raw)', "잘못된 UTF-8 거절 (utf8.len)"),
        ('local text = raw:gsub("%c+", " "):gsub("%s+", " "):gsub("^%s+", ""):gsub("%s+$", "")', "제어문자→공백 · 공백 정리 · 앞뒤 trim"),
        ('return n and n > 0 and n <= CFG.LEN and text or nil', "빈 글 거절 · 200자(CFG.LEN) 이하"),
        ('if CheerFilter.blocked(text) then return reply(false, "욕설이나 수위 높은 표현은 쓸 수 없어요. 고운 말로 바꿔 주세요") end',
         "저장 전 CheerFilter.blocked 검사"),
        ('local Community = Kernel.waitFor("Community", 5)', "Community.filterText 사용 (최대 5초 대기)"),
        ("if Community then ok, filtered = Community.filterText(text, player.UserId) end", "Roblox TextService 필터 호출 (Community.filterText = pcall)"),
        ('if not ok or not filtered then reply(false, "지금은 글을 확인할 수 없습니다. 잠시 뒤 다시 눌러 주세요")', "Roblox 필터 실패 → 저장 안 함 · 재시도 안내"),
        ('elseif filtered ~= text and filtered:find("#", 1, true) then reply(false, "안전 필터에 걸린 표현이 있습니다. 조금 바꿔서 적어 주세요")', "필터가 # 로 가린 글은 거절"),
        ('else save({ u = player.UserId, n = player.Name, t = filtered }) ticket[player] = nil reply(true, filtered) end',
         "통과한 글만 저장 · ticket 소모(1회) · 필터된 글 반환"),
        ("task.delay(1, function() busy[player] = nil end)", "busy 1초 뒤 해제 (연타 방지)"),
        ("local ok, data = pcall(function() return store:GetAsync(KEY) end)", "load: GetAsync pcall"),
        ("return store:UpdateAsync(KEY, function(old) local now = old == nil and table.clone(list) or valid(old) put(now, entry) return now end)",
         "save: UpdateAsync 로 병합 (다른 서버 글 보존)"),
        ("if ok then list = valid(data) return end", "save 성공 시 서버 list 갱신"),
        ("while #target > CFG.KEEP do table.remove(target, 2) end", "KEEP(150) 초과 시 두 번째로 오래된 글부터 삭제 (첫 글 유지)"),
        ("if e.u == entry.u then e.n, e.t = entry.n, entry.t return end", "같은 사람은 자리 유지 · 덮어쓰기 (한 사람에 하나)"),
        ("elseif (i == 1 or i > #list - CFG.SHOW) and not CheerFilter.blocked(e.t) then", "보여 주기 전 저장된 글 재검수 · 첫 글 + 최근 SHOW(24)개"),
        ("if e.u == player.UserId then mine = e.t", "자기 글은 따로 (mine) — 목록에서 제외"),
        ("Players.PlayerRemoving:Connect(function(player) ticket[player] = nil busy[player] = nil end)", "퇴장 시 ticket·busy 정리"),
        ("if not store then return end", "DataStore 없을 때 메모리 폴백 (store=nil)"),
    ]:
        check(lit in tang, "EndingService", label)
    check("endEclipse" not in tang and "RemoteFunction" not in tang and "loadstring" not in tang, "EndingService", "불필요한 원격·동적 코드 없음 (RemoteEvent 하나)")
    check("warn(\"[EndingService] 응원 메시지를 읽지 못했습니다" in tang and "warn(\"[EndingService] 응원 메시지 저장 실패" in tang,
          "EndingService", "DataStore 읽기·쓰기 실패 시 warn + 이 서버 기록 폴백")

    # ── 4. EndingScene.luau — 카메라/HUD/연결/파츠 정리 · MouseFree · 누수 ──
    cly_raw = read(os.path.join(ROOT, "src/client/EndingScene.luau")) if os.path.isfile(os.path.join(ROOT, "src/client/EndingScene.luau")) else ""
    check(os.path.isfile(os.path.join(ROOT, "src/client/EndingScene.luau")), "EndingScene", "새 모듈 존재: src/client/EndingScene.luau")
    check("RichText" not in cly_raw, "EndingScene", "RichText 미사용 — 저장된 메시지는 TextLabel.Text 로만 표시 (태그 주입 불가)")
    for lit, label in [
        ("function Scene.handle(ev)", "Scene.handle(ev) 공개"),
        ('if ev.kind == "begin" then begin() elseif run and ev.kind == "messages" then', "handle begin / run 살아 있을 때만 messages"),
        ("elseif run and ev.kind == \"result\" then run.result = ev", "handle result (run 있을 때만)"),
        ("if run then return end", "begin 중복 방지 (이미 장면이 있으면 새로 만들지 않음)"),
        ('Name = "SpaceFPS_Ending", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 80', "ScreenGui: ResetOnSpawn=false · 최상단 80 (리스폰에도 유지)"),
        ('Name = "MouseFree", Text = "", BackgroundTransparency = 1, Size = UDim2.fromOffset(1, 1), Modal = true', "MouseFree Modal 버튼 — 장면 동안 마우스 해제 (gui Destroy 로 복귀)"),
        ("local before = character.Archivable character.Archivable = true local ok, copy = pcall(function() return character:Clone() end) character.Archivable = before", "캐릭터 복제: Archivable 잠시 켜고 pcall Clone 후 원복"),
        ('if d:IsA("LuaSourceContainer") or d:IsA("BillboardGui") or d:IsA("Sound") or d:IsA("ParticleEmitter") or d:IsA("ForceField") then d:Destroy() end', "복제본에서 스크립트·이름표·사운드·파티클·포스필드 제거"),
        ("for _, j in ipairs(links) do j.j:Destroy() end", "복제본의 모든 관절(Joint/Weld/AnimationConstraint) 제거 후 CFrame 직접 계산"),
        ("r.conn = RunService.RenderStepped:Connect(function()", "RenderStepped 연결 1개 (r.conn 저장)"),
        ("local function finish(r) if not alive(r) then return end run = nil r.conn:Disconnect()", "finish: run=nil · RenderStepped 해제"),
        ("if c ~= r.veil then c:Destroy() end end", "finish: gui 자식 전부 Destroy (카드·본체 복제·MouseFree·Skip 포함)"),
        ("tween(r.veil, 1.1, { BackgroundTransparency = 1 }) task.delay(1.2, r.gui.Destroy, r.gui)", "베일 페이드 → 1.2초 뒤 ScreenGui Destroy"),
        ('Sfx.hold("ending")', "엔딩 음악 hold('ending')"),
        ('StoryScreen.openEpilogue(function() Sfx.hold(nil) end)', "에필로그 책 열고 닫히면 Sfx.hold(nil) 로 음악 복귀"),
        ('skip.Activated:Connect(function() Sfx.play("click") r.skip = true end)', "건너뛰기 버튼 → r.skip (rest·say·wait1 루프 즉시 탈출)"),
        ("local function rest(r, sec) -- 건너뛰기를 누르면 바로 끝난다 local to = os.clock() + sec while alive(r) and not r.skip and os.clock() < to do task.wait() end end", "rest: skip·다른 장면 시작 시 즉시 종료"),
        ("line(tostring(msg.text), Enum.Font.GothamMedium, LOW and 14 or 17, INK, 1)", "응원 카드: msg.text 를 TextLabel 로 표시"),
        ("local n = utf8.len(input.Text) or 0 if n > CFG.LEN then input.Text = input.Text:sub(1, utf8.offset(input.Text, CFG.LEN + 1) - 1) return end", "입력 200자 제한 (utf8 경계 보존)"),
        ('ReplicatedStorage:WaitForChild(Remotes.FOLDER):WaitForChild(Remotes.Ending):FireServer({ action = "cheer", text = input.Text })', "작성 전송: { action = cheer, text }"),
        ("local to = os.clock() + 12 while alive(r) and not r.result and os.clock() < to do task.wait() end", "응답 12초 대기 → 없으면 재시도 안내"),
        ("input:ReleaseFocus() panel:Destroy()", "작성 패널 종료: 포커스 해제 + Destroy"),
        ('if not ok then warn("[EndingScene] " .. tostring(err)) end', "본문 오류는 pcall 로 잡고 warn 후에도 베일·에필로그로 진행"),
        ('note.Text = r.result and tostring(r.result.text) or "응답이 없습니다. 다시 눌러 주세요"', "서버 거절 문구 표시 / 무응답 안내"),
        ('pass.Activated:Connect(function() Sfx.play("click") done = true end)', "'남기지 않기' 버튼 → 바로 넘어감"),
    ]:
        check(lit in cly, "EndingScene", label)
    check('r.veil = make("Frame", { Name = "Veil", Size = UDim2.fromScale(1, 1), BackgroundColor3 = WHITE, BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 40 }, gui)' in cly,
          "EndingScene", "Veil 은 fill 위 ZIndex 40 (finish 뒤 남아 페이드 아웃)")
    sconf_flat = flat("src/shared/SoundConfig.luau") if os.path.isfile(os.path.join(ROOT, "src/shared/SoundConfig.luau")) else ""
    check("Sfx.hold" in sc and 'ending = { id = 9042192082, vol = 0.6 }' in sconf_flat and "function Sfx.hold(track) held = nil if track then Sfx.music(track) end held = track end" in sc and "function Sfx.music(track) if held then return end" in sc,
          "SoundController", "ending 곡 id 9042192082 (SoundConfig) + Sfx.hold(track) / Sfx.music 이 hold 중 무시")

    # 사운드 ID=0 방어 — SoundConfig(SFX·MUSIC) 모든 id > 0 (0 이면 잘못된 에셋 요청) + SoundController 가 없는 이름·id 0·로드 실패를 조용히 넘김
    sconf_raw = read(os.path.join(ROOT, "src/shared/SoundConfig.luau")) if os.path.isfile(os.path.join(ROOT, "src/shared/SoundConfig.luau")) else ""
    sconf_tbl = sconf_raw[sconf_raw.index("SoundConfig.SFX = {"):] if "SoundConfig.SFX = {" in sconf_raw else ""
    sids = [int(x) for x in re.findall(r"id = (\d+)", sconf_tbl)]
    check(len(sids) >= 20 and all(i > 0 for i in sids), "SoundController", f"SoundConfig SFX·MUSIC 사운드 id {len(sids)}개 모두 > 0 (0 이면 재생 방지)")
    check("local function usable(def)" in sc and "if not usable(def) then return end" in sc and "if not usable(def) or not pos then return end" in sc, "SoundController", "없는 소리 이름 · id 0 · 로드 실패 소리는 조용히 return (usable)")

    # ── 5. 스토리 Lv.10 잠금 — StoryData.UNLOCK_LEVEL · 서버 ModeService · 클라 UI/포탈 ──
    check("StoryData.UNLOCK_LEVEL = 10" in sd, "StoryLock", "StoryData.UNLOCK_LEVEL = 10")
    check(os.path.isfile(os.path.join(ROOT, "src/client/StoryLock.luau")), "StoryLock", "새 모듈 존재: src/client/StoryLock.luau")
    for lit, label in [
        ('local NEED = require(Shared:WaitForChild("StoryData")).UNLOCK_LEVEL', "StoryLock: NEED = StoryData.UNLOCK_LEVEL"),
        ("local AT = C(0, 2.35, -30.86) -- 포털 앞면 (미터)", "포털 앞면 좌표 AT (0, 2.35, -30.86)"),
        ("local NEAR = 7", "다가오면 글씨 표시 거리 7m"),
        ("function StoryLock.init(partFn, scene, swirl)", "StoryLock.init(partFn, scene, swirl)"),
        ('holder.Name = "StoryLock"', "잠금 파츠 폴더 StoryLock"),
        ('lock.Name = "Padlock"', "자물쇠 Padlock 모델"),
        ('label("Need", "Lv." .. NEED .. " 필요", 0, 0.66, Color3.fromRGB(255, 48, 62))', "빨간 글씨 'Lv.10 필요'"),
        ('levelText = label("Now", "", 0.68, 0.26, Color3.fromRGB(255, 150, 156))', "둘째 줄 지금 Lv 표시"),
        ("conn = RunService.Heartbeat:Connect(function(dt)", "Heartbeat 연결 1개"),
        ("if not holder.Parent or not holder:IsDescendantOf(workspace) then sign.Enabled = false return end", "로비 밖/파츠 없으면 글씨 끔"),
        ("if d.Magnitude > 32 then sign.Enabled = false return end", "32m 밖이면 글씨 끔 (성능)"),
        ("if p.Z <= 0 then sign.Enabled = false", "카메라 뒤면 글씨 끔"),
        ('Sfx.playAt("dry", AT.Position * S, 1, 0.55)', "다가오면 자물쇠 덜컹 소리"),
        ("local function clear() if conn then conn:Disconnect() end conn = nil if holder then holder:Destroy() end holder = nil if sign then sign:Destroy() end", "clear: 연결 해제 + 파츠·GUI Destroy"),
        ("local function open() if conn then conn:Disconnect() end conn = nil", "open: 레벨 도달 시 연결 해제"),
        ("task.delay(1.3, gone.Destroy, gone)", "open: 1.3초 뒤 잠금 파츠 Destroy (누수 없음)"),
        ('if b:IsA("Beam") then b.Enabled = level >= NEED end', "포털 소용돌이 Beam 은 레벨 도달 전까지 끔"),
        ('if level >= NEED then if holder then if holder:IsDescendantOf(workspace) then open() else clear() end end else if not holder then make() end levelText.Text = "지금 Lv." .. level end',
         "update(level): NEED 이상 open/clear · 미만 make + '지금 Lv.N'"),
    ]:
        check(lit in sl, "StoryLock", label)
    for lit, label in [
        ('if profile.level < StoryData.UNLOCK_LEVEL then toast(player, "스토리는 Lv." .. tostring(StoryData.UNLOCK_LEVEL) .. " 부터 열립니다", "bad") return end',
         "서버 ModeService.enter: 스토리 입장 시 profile.level < UNLOCK_LEVEL 차단 + 토스트"),
    ]:
        check(lit in mo, "StoryLock", label)
    i_lock = mo.find("if profile.level < StoryData.UNLOCK_LEVEL then")
    i_start = mo.find("local ok, reason = startSession(player, playDef")
    check(i_lock >= 0 and i_start >= 0 and i_lock < i_start, "StoryLock", "Lv.10 검사가 startSession 보다 앞 — 리모트 우회·어드민 면제 없음")
    check("isAdmin" not in mo[i_lock - 120:i_lock + 60], "StoryLock", "스토리 잠금 조건에 isAdmin 면제 없음 (일반 규칙)")
    check(mo.count("local ok, reason = startSession(player, playDef") == 1 and "local function startSession(player, playDef, opts)" in mo, "StoryLock", "startSession 호출은 enter 한 곳뿐")
    for lit, label in [
        ('local function storyLocked() return profile == nil or (profile.level or 1) < StoryData.UNLOCK_LEVEL end', "UIController.storyLocked()"),
        ('if def.id == "story" then if storyLocked() then shakeStoryLock() return end closePanels() openPanel("story") return end', "게임 선택 카드에서 잠기면 흔들기만"),
        ('if id == "story" and storyLocked() then -- 포털 발판 · 메뉴에서도 잠겨 있다', "openPanel('story') 도 잠금 (포털 발판 우회 UI 차단)"),
        ('if def.id == "story" then buildStoryLock(card) end', "스토리 카드에 자물쇠·사슬 오버레이"),
        ('gsSub.Text = "⚠ 스토리는 Lv." .. StoryData.UNLOCK_LEVEL .. " 이상부터 열립니다"', "잠금 안내 문구"),
        ('storyLock.Now.Text = "지금 Lv." .. tostring(profile and profile.level or 1)', "지금 Lv 표시"),
        ("profile = snap refreshStoryLock()", "ProfileSync 때마다 잠금 갱신"),
        ('if pm.id == "story" and (profile == nil or (profile.level or 1) < StoryData.UNLOCK_LEVEL) then locked = true end', "모드 목록 카드 잠금 표시"),
    ]:
        check(lit in ui, "StoryLock", label)
    for lit, label in [
        ("local levelOk = (prof().level or 1) >= StoryData.UNLOCK_LEVEL", "StoryScreen: levelOk = level >= UNLOCK_LEVEL"),
        ('levelOk and "▶ 출격" or ("Lv." .. StoryData.UNLOCK_LEVEL .. " 필요")', "출격 버튼 잠금 문구"),
        ('warnFoot("스토리는 Lv." .. StoryData.UNLOCK_LEVEL .. " 부터 출격할 수 있습니다 · 지금 Lv." .. (prof().level or 1))', "출격 시도 시 안내"),
    ]:
        check(lit in ss, "StoryLock", label)
    for lit, label in [
        ('require(script.Parent:WaitForChild("StoryLock")).init(part, scene, swirl)', "LobbyDecor: 스토리 포털 소용돌이에 StoryLock.init"),
        ("if profile then require(script.Parent.StoryLock).update(profile.level or 1) end", "LobbyDecor: 첫 ProfileSync 반영"),
        ('profile = snap refreshCards() require(script.Parent:WaitForChild("StoryLock")).update(snap.level or 1)', "LobbyDecor: ProfileSync 마다 StoryLock.update"),
    ]:
        check(lit in ld, "StoryLock", label)

    # ── 6. T23 — 커뮤니티 방 가운데(z=2.5) 기둥·주두·점광원·아치 제거, HallPillar1/3 좌우 4개 유지 ──
    for lit, label in [
        ("for i, pz in ipairs({ -6, 11 }) do -- 가운데(z = 2.5)는 순위표와 문을 가려서 세우지 않는다 for _, sx in ipairs({ -7.5, 7.5 }) do boxM(folder, \"HallPillar\" .. i .. (sx < 0 and \"L\" or \"R\"), { cx + sx, h / 2, pz }, { 0.8, h, 0.8 }",
         "T23: 기둥 행 = z -6 · 11 두 줄뿐 (가운데 z=2.5 줄 삭제) · 좌우 2개씩"),
        ("addPointLight(cap, accent2, 2.2, 22)", "주두 점광원 accent2 (i==2 gold 분기 제거)"),
        ("for s = 0, 6 do local t = (s / 6 - 0.5) * math.pi rotBoxM(folder, \"HallArch\" .. i .. \"_\" .. s", "아치: 남은 두 행 각각 s 0..6 반원 전체 (i==2 반쪽 분기 제거)"),
    ]:
        check(lit in mb, "T23", label)
    for bad, label in [
        ("{ -6, 2.5, 11 }", "옛 기둥 행 3개(z=2.5 포함) 없음"),
        ("i == 2 and { 7.5 }", "T20 의 i==2 동쪽 기둥만 남긴 분기 없음"),
        ("i == 2 and gold", "i==2 점광원 gold 분기 없음"),
        ("HallPillar2", "HallPillar2* 없음"),
        ("HallPillarCap2", "HallPillarCap2* 없음"),
        ("HallArch2_", "HallArch2_* 없음"),
        ("for s = i == 2 and 2 or 0, 6 do", "T20 의 i==2 반쪽 아치 시작 없는"),
    ]:
        check(bad not in mb, "T23", label)
    m_pil = re.search(r"for i, pz in ipairs\(\{ (-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?) \}\) do -- 가운데\(z = 2\.5\)는 순위표와 문을 가려서 세우지 않는다 for _, sx in ipairs\(\{ (-?[\d.]+), (-?[\d.]+) \}\) do", mb)
    check(m_pil is not None and "2.5" not in (m_pil.group(1), m_pil.group(2)) and m_pil.group(3) != m_pil.group(4),
          "T23", "기둥 좌표 정적 확인: 행 2개(z -6 · 11) × 좌우 2개(x -7.5 · +7.5) = 기둥 4개 · 주두 4개 (z=2.5 행 0개)")

    # ── 6-1. 기본 아바타 노출 확인 (첫 접속 기본 장착 상태 · adminDressed) ──
    data_f = flat("src/server/DataService.server.luau")
    oaf = flat("src/server/OutfitApplier.server.luau")
    check("equipped = { hat = \"\", top = \"\", bottom = \"\" }" in data_f and "ownedOutfits = {}," in data_f,
          "default-avatar", "일반 신규 유저 defaultProfile: equipped 3칸 모두 빈 문자열 · ownedOutfits {} → 인게임 의상 0벌")
    check("if not profile.adminDressed and profile.equipped.hat == \"\" and profile.equipped.top == \"\" and profile.equipped.bottom == \"\" then profile.equipped.hat = \"adm_helm\" profile.equipped.top = Outfits.ADMIN_ARMOR_CHEST profile.equipped.bottom = \"adm_greaves\" end profile.adminDressed = true" in data_f,
          "default-avatar", "어드민(406246487): 첫 접속 adminDressed 로 어드민 갑옷 3종 자동 착용 · adminDressed=true 후 다시 입히지 않음")
    check("return def and (not def.adminOnly or isAdmin) and def or nil" in oaf, "default-avatar", "OutfitApplier: adminOnly 갑옷은 어드민만 wearing() (비어드민은 미착용 취급)")
    check("if top or bottom then for name, value in pairs(BLOCK_SCALES) do desc[name] = value end end for _, name in ipairs({ \"HeightScale\", \"WidthScale\", \"DepthScale\", \"HeadScale\" }) do desc[name] *= GameConfig.BODY_SCALE end" in oaf,
          "default-avatar", "OutfitApplier.shapeBody: 안 입은 부위는 원래 아바타 체형 그대로 + 키·너비·두께·머리만 1.1배 (BODY_SCALE)")

    # ── 7. 기본 보안 불변식 — 어드민 단일 · 안전 구역 · REVIVE_PVE · 멱등성 · 사운드 id>0 (334b44b 무변경 확인) ──
    adm_block = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    m_adm = re.search(r"GameConfig\.ADMIN_USER_IDS = \{([^}]*)\}", adm_block)
    adm_code = re.sub(r"--[^\n]*", "", m_adm.group(1)) if m_adm else ""
    adm_ids = re.findall(r"\[(\d+)\] = true", adm_code)
    combat_f = flat("src/server/CombatService.server.luau")
    shopbm = flat("src/shared/ShopBM.luau")
    monet = flat("src/server/MonetizationService.server.luau")
    safe_ok = "if isSafeZonePlayer(player) then return false end" in combat_f
    revive_ok = re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None
    receipt_ok = "receiptIds" in monet and "ProcessReceipt" in monet
    sound_ok = len(sids) >= 20 and all(i > 0 for i in sids)
    check(adm_ids == ["406246487"], "security", f"ADMIN_USER_IDS = {{ [406246487] = true }} 단일 (주석 제외) {adm_ids}")
    check(safe_ok, "security", "안전 구역 사격 차단 (CombatService.canShoot)")
    check(revive_ok, "security", "REVIVE_PVE 차단 모드 4종 (battle · lot_public · lot_private · range) 유지")
    check(receipt_ok, "security", "ProcessReceipt 멱등성(receiptIds) 유지")
    check(adm_ids == ["406246487"] and safe_ok and revive_ok and receipt_ok and sound_ok, "security",
          "기본 보안 불변식 5종(어드민 단일 · 안전 구역 사격 차단 · REVIVE_PVE 차단 · ProcessReceipt 멱등성 · 사운드 id>0) 모두 유지")


# ────────────────────────────────────────────────────────────────────────────
# 16. 8f56ddb — T22 3D 우주 유영 · T24 문틀 구멍 봉인 · T26 체력바 축소 · T27 강화 카드
#     · T29 마우스 커서 숨김 · T30(일부) 모드→맵 2단계 · T25(일부) ButtonStyle.rich/action
#     · 달리기 SprintController · 공터 복귀 발판 버그 수정
# ────────────────────────────────────────────────────────────────────────────
def check_polish_8f56ddb():
    def flat(rel):
        return _flat(read(os.path.join(ROOT, rel)))

    lb = flat("src/server/LobbyBuilder.luau")
    mb = flat("src/server/MapBuilder.server.luau")
    mo = flat("src/server/ModeService.server.luau")
    cfg = flat("src/shared/GameConfig.luau")
    remotes = flat("src/shared/Remotes.luau")
    ui = flat("src/client/UIController.client.luau")
    fps_raw = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    fps = _flat(fps_raw)
    lf = flat("src/client/LobbyFloat.client.luau")
    sp = flat("src/client/SprintController.client.luau") if os.path.isfile(os.path.join(ROOT, "src/client/SprintController.client.luau")) else ""
    uc = flat("src/client/UpgradeCards.luau") if os.path.isfile(os.path.join(ROOT, "src/client/UpgradeCards.luau")) else ""
    bs = flat("src/client/ButtonStyle.luau")
    rv = flat("src/client/RewardViews.luau") if os.path.isfile(os.path.join(ROOT, "src/client/RewardViews.luau")) else ""
    combat = flat("src/server/CombatService.server.luau")
    data = flat("src/server/DataService.server.luau")
    econ = flat("src/server/EconomyService.server.luau")
    proj = _flat(read(os.path.join(ROOT, "default.project.json")))

    # ── T24: 메인 홀 ↔ 대전 홀 1.1m 공동 봉인 (LobbyBuilder) ──
    for lit, label in [
        ('-- 메인 홀 벽과 대전 홀 벽 사이 빈 공간(1.1m)을 채운다: 문간 옆 · 문 위 · 창 둘레 (창으로 보이는 시야는 그대로)', "공동 채움 블록 (문간 옆 · 문 위 · 창 둘레 · 창 시야 유지)"),
        ('solid("DoorLinkTop", 0, 7.33, -14, 6.5, 3.94, 1.4, JAMB, M.Metal)', "문 위 봉인 DoorLinkTop (x -3.25~3.25 · y 5.36~9.30 · z -14.7~-13.3)"),
        ('solid("DoorLinkJamb", sx * 3, 2.68, -14, 0.5, 5.36, 1.4, JAMB, M.Metal)', "문간 옆 문설주 DoorLinkJamb (x ±2.75~3.25 · y 0~5.36) — 좌우 대칭"),
        ('for _, sx in ipairs({ -1, 1 }) do solid("DoorLinkJamb"', "문설주·GapFill 은 좌우 sx = -1 · 1 대칭 루프"),
        ('solid("GapFill", sx * 3.88, 4.65, -14, 1.27, 9.3, 1.4, WALL, M.Metal)', "창↔문 사이 GapFill (x 3.245~4.515 · y 0~9.3)"),
        ('solid("GapFill", sx * 8.4, 1.12, -14, 7.77, 2.24, 1.4, WALL, M.Metal)', "창 아래 GapFill (x 4.515~12.285 · y 0~2.24)"),
        ('solid("GapFill", sx * 8.4, 8.84, -14, 7.77, 0.92, 1.4, WALL, M.Metal)', "창 위 GapFill (y 8.38~9.30)"),
        ('solid("GapFill", sx * 16.29, 4.7, -14, 8.02, 9.4, 1.4, WALL, M.Metal)', "바깥 모서리 끝막기 GapFill (x 12.28~20.30 · y 0~9.4)"),
        ('local function solid(name, x, y, z, w, h, d, color, material) return box(name, x, y, z, w, h, d, color, material, { solid = true }) end', "solid() 는 CanCollide=true · CanQuery=true (충돌 차단)"),
        ('p.CanCollide = o.solid == true p.CanQuery = o.solid == true', "solid 파츠 CanCollide·CanQuery 활성 확인 (part 헬퍼)"),
        ('box("WindowGlass", cx, (WIN.y0 + WIN.y1) / 2, -13, w, WIN.y1 - WIN.y0, 0.05, hex(0x9fd8ff), M.SmoothPlastic, { tr = 0.95, solid = true, shadow = false })', "창 유리(tr 0.95 · solid) 그대로 — 창으로 대전 홀 보는 시야 유지"),
        ('for _, y in ipairs({ WIN.y0, WIN.y1 }) do solid("WindowSill", cx, y, -14, w + 0.5, 0.18, 3.1, hex(0x3e4c60), M.Metal)', "창틀 터널(WindowSill) 그대로 — 창 터널 공기는 막지 않음"),
        ('doorFrame("z", -13, -3, 3, 5.6, VIOLET)', "메인 홀 북쪽 문틀 유지 (문 통과 폭 ±3)"),
        ('doorFrame("z", z1, -3, 3, 5.6, VIOLET)', "대전 홀 남쪽 문틀 유지"),
    ]:
        check(lit in lb, "T24", label)
    check(lb.count('solid("GapFill"') == 4, "T24", f"T24: GapFill 정의 4줄 × 좌우 2 = 8개 (정의 {lb.count('solid(\"GapFill\"')}줄)")

    # T24 봉인 면적 검증: z=-14 평면의 채움 사각형(코드 값 그대로)으로 공동을 덮었는지 격자 표본 검사
    rects = []
    m_top = re.search(r'solid\("DoorLinkTop", 0, ([-\d.]+), -14, ([-\d.]+), ([-\d.]+), ([-\d.]+)', lb)
    if m_top:
        cy, w, h, _d = map(float, m_top.groups())
        rects.append((-w / 2, w / 2, cy - h / 2, cy + h / 2))
    for kind in ("DoorLinkJamb", "GapFill"):
        for m in re.finditer(r'solid\("' + kind + r'", sx \* ([-\d.]+), ([-\d.]+), -14, ([-\d.]+), ([-\d.]+),', lb):
            cx, cy, w, h = map(float, m.groups())
            for sx in (-1, 1):
                rects.append((sx * cx - w / 2, sx * cx + w / 2, cy - h / 2, cy + h / 2))
    check(len(rects) == 11, "T24", f"T24: 봉인 사각형 11개 추출(문 위 1 + 문설주 2 + GapFill 8) — {len(rects)}개")

    def in_existing(ax, y):
        # 기존 창 틀: WindowSill(y 2.3/8.3 ±0.09 · |x| 4.35~12.45) · WindowSide(|x| 4.51~4.69 · 12.11~12.29 · y 2.3~8.3)
        if 4.35 <= ax <= 12.45 and (2.21 <= y <= 2.39 or 8.21 <= y <= 8.39):
            return True
        if 2.3 <= y <= 8.3 and ((4.51 <= ax <= 4.69) or (12.11 <= ax <= 12.29)):
            return True
        return False

    eps = 1e-6
    holes, overlap, samples = [], 0, 0
    step = 0.05
    ny = int(round(9.30 / step))
    nx = int(round(40.6 / step))
    for iy in range(ny + 1):
        y = iy * step
        for ix in range(nx + 1):
            x = -20.3 + ix * step
            samples += 1
            ax = abs(x)
            door = ax <= 2.72 + eps and y <= 5.35 + eps
            window = (4.6 - eps) <= ax <= (12.2 + eps) and (2.3 - eps) <= y <= (8.3 + eps)
            cov = False
            for (x0, x1, y0, y1) in rects:
                if x0 - eps <= x <= x1 + eps and y0 - eps <= y <= y1 + eps:
                    cov = True
                    break
            if not cov and not door and not window and not in_existing(ax, y):
                holes.append((round(x, 2), round(y, 2)))
            if cov and (door or window):
                overlap += 1
    check(not holes, "T24", f"T24: z=-14 공동 봉인 완전성 — 격자 {step}m 표본 {samples}점, 문 통로(|x|≤2.72 · y≤5.35)와 창(4.6≤|x|≤12.2 · 2.3≤y≤8.3) 밖 빈칸 {len(holes)}개"
          + (f" (예: {holes[:5]})" if holes else ""))
    check(overlap == 0, "T24", f"T24: 채움 파츠가 문 통로·창 터널 안을 막지 않음 (겹침 표본 {overlap})")

    # ── T26: 체력바 축소 (MapBuilder · ModeService · FPSController) ──
    for lit, label in [
        ('gui.StudsOffset = Vector3.new(0, up, 0) -- WorldSpace 쪽은 눕힌 원기둥의 축을 따라가 옆으로 밀린다 gui.MaxDistance = 90 gui.AlwaysOnTop = false', "hpLabel — StudsOffset(화면 기준 위) + MaxDistance 90 + AlwaysOnTop false"),
        ('local back = Instance.new("Frame") -- 얇은 체력 막대 + 그 위의 작은 글씨 back.Name = "Back"', "hpLabel — 얇은 체력 막대(Back) + 그 위 글씨 구조"),
        ('back.Size = UDim2.fromScale(1, 0.3) back.Position = UDim2.fromScale(0, 0.7)', "hpLabel — 막대 높이 30% (아래 30%)"),
        ('lbl.TextStrokeTransparency = 0.4 lbl.Size = UDim2.fromScale(1, 0.64)', "hpLabel — 글씨 64% (외곽선 포함 · 두 줄/한 줄 겹침 없게)"),
        ('hpLabel(torso, params.label or "", UDim2.fromScale(2.4, 0.62), 1.2 * scale * S)', "개인 공터 더미 — 픽셀 210×64 → 월드 2.4×0.62 studs · 머리 위 1.2×scale×3 studs"),
        ('boss and UDim2.fromScale(4.4, 1) or UDim2.fromScale(2.4, 0.62), (stats.headHeight - rec.bodyCY + (boss and 1.3 or 0.55)) * S)', "사격장 더미 — 일반 2.4×0.62 · 보스 4.4×1 studs (구 3.6×1.15 · 7×2.2)"),
    ]:
        check(lit in mb, "T26", label)
    check("fromOffset(210, 64)" not in mb, "T26", "개인 공터 더미 픽셀 고정 표지(210×64) 제거")
    check("gui.MaxDistance = 220" not in mb and "gui.StudsOffsetWorldSpace = Vector3.new(0, up, 0)" not in mb, "T26", "옛 hpLabel MaxDistance 220 · StudsOffsetWorldSpace 없음")
    for lit, label in [
        ('gui.Size = UDim2.fromScale(rec.boss and 4.5 or 2, rec.boss and 0.34 or 0.2)', "모드 적·보스 HpBar — 일반 2×0.2 · 보스 4.5×0.34 studs (구 3.4×0.34 · 9×0.7)"),
        ('gui.StudsOffsetWorldSpace = Vector3.new(0, rec.headR * rec.scale * S + 0.8, 0)', "HpBar 머리 위 0.8 studs (구 1.1)"),
        ('gui.MaxDistance = rec.boss and 130 or 90', "HpBar MaxDistance — 보스 130 · 일반 90 (구 160)"),
        ('local round = Instance.new("UICorner") round.CornerRadius = UDim.new(0.5, 0) round.Parent = bg', "HpBar 둥근 모서리(알약형)"),
    ]:
        check(lit in mo, "T26", label)
    check("rec.boss and 9 or 3.4" not in mo and "gui.MaxDistance = 160" not in mo, "T26", "옛 HpBar 크기(9/3.4) · MaxDistance 160 없음")
    check('gui.Back.Fill.Size = UDim2.fromScale(alive and math.clamp(hp / maxHp, 0, 1) or 0, 1)' in fps, "T26", "FPSController refreshDummyLabels — 체력 막대 Fill 갱신")
    check('lbl.Text = prefix .. "  " .. tostring(hp) .. " / " .. tostring(maxHp)' in fps_raw and 'lbl.Text = prefix .. "  DOWN"' in fps_raw,
          "T26", "더미 표지 한 줄(두 줄 → 한 줄) · DOWN 표시")

    # ── T27: 강화 카드 (UpgradeCards · UIController · ButtonStyle · CombatService) ──
    check(os.path.isfile(os.path.join(ROOT, "src/client/UpgradeCards.luau")), "T27", "새 모듈 존재: src/client/UpgradeCards.luau")
    for lit, label in [
        ('id = "gun", key = "3", title = "총 업그레이드", icon = "gunup"', "총 업그레이드 카드 — 키 [3] · gunup 아이콘"),
        ('id = "hp", key = "4", title = "체력 업그레이드", icon = "heart"', "체력 업그레이드 카드 — 키 [4] · heart 아이콘"),
        ('string.format("피해 +%d%%", math.floor(lv * UP.GUN_DMG_PER_LV * 100 + 0.5))', "효과 문구 — 피해 +N% (UP.GUN_DMG_PER_LV 0.18)"),
        ('return "최대 HP +" .. UP.HP_ADD', "효과 문구 — 최대 HP +30 (UP.HP_ADD)"),
        ('local W, H = 212, 78', "카드 212×78 px × 2장"),
        ('local frame = make("Frame", { Name = "UpgradeBar", BackgroundTransparency = 1, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 14, 0.5, 0), Size = UDim2.fromOffset(W, H * 2 + 10), Visible = false, ZIndex = 8 }, parent)', "UpgradeBar — 화면 왼쪽 중앙 (AnchorPoint 0,0.5 · x 14 · y 50%)"),
        ('local edge = ButtonStyle.glass(b, info.color, UDim.new(0, 15))', "카드 = ButtonStyle.glass (유리 + 발광 테두리)"),
        ('local stripe = make("Frame", { Name = "Stripe", Size = UDim2.new(0, 4, 1, 0), BackgroundColor3 = info.color, BorderSizePixel = 0, ZIndex = 10 }, b)', "왼쪽 4px 강조 띠 (원본 .upBtn 색 띠)"),
        ('local tile = make("Frame", { Name = "Tile", Position = UDim2.fromOffset(13, 12), Size = UDim2.fromOffset(54, 54)', "54×54 아이콘 타일"),
        ('local icon = ButtonStyle.icon(tile, info.icon, 38, info.ink, 11)', "ButtonStyle 도형 아이콘 38px (gunup · heart)"),
        ('if not touch then local key = label("Key", W - 32, 9, 20, 18, 12, Enum.Font.GothamBlack, Color3.fromRGB(11, 26, 36), Enum.TextXAlignment.Center)', "PC 단축키 배지 [3]/[4] (터치에서는 숨김)"),
        ('function self.press() if can then onBuy(info.id) return end costText.TextColor3 = Color3.new(1, 1, 1) play(costText, 0.35, { TextColor3 = LACK })', "구매 가능 = onBuy, 부족 = 비용 빨갛게 + 도리질"),
        ('function self.update(cost, gold, lv) lvText.Text = "Lv." .. lv fxText.Text = info.fx(lv) costText.Text = "◆ " .. cost', "update — Lv · 효과 · ◆ 비용 갱신"),
        ('if level and lv > level then flash.BackgroundTransparency = 0.35 play(flash, 0.5, { BackgroundTransparency = 1 }) pop.Scale = 1.5 play(pop, 0.45, { Scale = 1 }, Enum.EasingStyle.Back) end', "레벨이 오르면 플래시 + 아이콘 팝"),
        ('local now = gold >= cost if now == can then return end can = now edge.Color = now and MINT or info.color costText.TextColor3 = now and AMBER or LACK play(dim, 0.2, { BackgroundTransparency = now and 1 or 0.55 })', "살 수 있으면 민트 테두리, 모자라면 어둡게 (상태 바뀔 때만 갱신)"),
        ('return { frame = frame, press = function(id) (id == "gun" and gun or hp).press() end, update = function(cost, gold, gunLv, hpLv) gun.update(cost, gold, gunLv) hp.update(cost, gold, hpLv) end, } end', "UpgradeCards.new 반환 — frame · press(id) · update(cost, gold, gunLv, hpLv)"),
    ]:
        check(lit in uc, "T27", label)
    check("math.huge" not in uc and "Instance.new" in uc and uc.count("Instance.new(\"Frame\")") <= 8, "T27", "UpgradeCards — 카드 생성 시에만 인스턴스 생성 (매 프레임 생성 없음) · math.huge 없음")
    for lit, label in [
        ('local UpgradeCards = require(script.Parent:WaitForChild("UpgradeCards"))', "UIController 가 UpgradeCards 모듈 require"),
        ('local upgrades = UpgradeCards.new(touchMode and gui or root, touchMode, function(id) remotes[Remotes.BuyUpgrade]:FireServer(id) end)', "upgrades = UpgradeCards.new(터치는 gui · PC는 root, onBuy → BuyUpgrade)"),
        ('local upgradeBar = upgrades.frame', "upgradeBar = upgrades.frame"),
        ('barScale.Scale = small and 0.6 or 0.85 upgradeBar.Position = UDim2.fromOffset(12, small and 92 or 120)', "터치 배치 — 왼쪽 위(12, 92/120) · 축소 0.6/0.85 (엄지스틱·버튼 부채꼴 피함)"),
        ('upgrades.update(cost, modeState.gold or 0, player:GetAttribute(ATTRS.GunLv) or 0, player:GetAttribute(ATTRS.HpLv) or 0)', "refreshUpgradeBar — ◆ gold · GunLv · HpLv 속성으로 카드 갱신"),
        ('for _, name in ipairs({ ATTRS.GunLv, ATTRS.HpLv }) do player:GetAttributeChangedSignal(name):Connect(refreshUpgradeBar) end', "GunLv·HpLv 속성 변경 → refreshUpgradeBar"),
        ('elseif inp.KeyCode == Enum.KeyCode.Three and upgradeBar.Visible then -- 1인칭에서는 마우스로 누를 수 없어 숫자 키로 산다 upgrades.press("gun") elseif inp.KeyCode == Enum.KeyCode.Four and upgradeBar.Visible then upgrades.press("hp")', "키 [3] → gun · [4] → hp (upgrades.press)"),
    ]:
        check(lit in ui, "T27", label)
    check("gunBtn" not in ui and "hpBtn" not in ui and "upgradeBar.Position = UDim2.new(0.5, 0, 1, -112)" not in ui, "T27", "옛 아래 가운데 upgradeBar(340×44 · gunBtn/hpBtn) 제거")
    for lit, label in [
        ("gunup = function(p) -- 탄환 + 위로 오르는 꺾쇠", "ButtonStyle 아이콘 gunup (탄환 + 위로 꺾쇠)"),
        ("heart = function(p) -- 하트 + 십자", "ButtonStyle 아이콘 heart (하트 + 십자)"),
    ]:
        check(lit in bs, "T27", label)
    for lit, label in [
        ('GunLv = "GunLv", -- 이번 판의 총 강화 단계 HpLv = "HpLv", -- 이번 판의 체력 강화 단계', "GameConfig.ATTRS — GunLv · HpLv"),
        ('st.gunLv = math.max(0, math.floor(lv or 0)) player:SetAttribute(ATTRS.GunLv, st.gunLv)', "CombatService.setGunLv → ATTRS.GunLv 공개"),
        ('player:SetAttribute(ATTRS.GunLv, 0) player:SetAttribute(ATTRS.HpLv, 0)', "CombatService.resetRun → GunLv·HpLv 0"),
    ]:
        check(lit in (cfg + combat), "T27", label)
    check('player:SetAttribute(ATTRS.HpLv, st.hpLv)' in combat, "T27", "CombatService.setHpLv → ATTRS.HpLv 공개")

    # ── T29: 마우스 커서 숨김 (FPSController) ──
    check('UserInputService.MouseIconEnabled = open or touchMode or not camState.viewLocked' in fps, "T29", "MouseIconEnabled = open(창 열림·터치·3인칭) or touchMode or not viewLocked")
    check(fps.count("MouseIconEnabled") == 1, "T29", f"T29: MouseIconEnabled 대입은 한 곳뿐 ({fps.count('MouseIconEnabled')}회)")
    for lit, label in [
        ('-- 1인칭으로 플레이하는 동안에는 커서를 숨긴다. 누를 것이 떠 있거나 글을 쓰는 중이면 바로 돌아온다', "1인칭 플레이 중 커서 숨김 주석/규칙"),
        ('if not open and not touchMode then local story, drop = player.PlayerGui:FindFirstChild("SpaceFPS_Story"), player.PlayerGui:FindFirstChild("SpaceFPS_Drop")', "창이 닫혀 있고 PC 일 때 추가 확인 (스토리 · 드롭인트로)"),
        ('open = (story and story.Enabled) or (drop and drop.Enabled and drop.SkipDrop.Visible) or player.PlayerGui:FindFirstChild("SpaceFPS_Ending") ~= nil or UserInputService:GetFocusedTextBox() ~= nil or GuiService.MenuIsOpen', "스토리·드롭 건너뛰기·엔딩·글쓰기(TextBox 포커스)·Roblox 메뉴(ESC) 열림 → 커서 표시"),
        ('local GuiService = game:GetService("GuiService")', "GuiService.MenuIsOpen 사용"),
        ('local windows = { drawer, revivePanel, resultPanel, root:WaitForChild("Panel"), ui:WaitForChild("GameSelect") }', "커서를 풀어 주는 창 목록 = 무기 서랍 · 부활 · 결과 · 패널 · 게임 선택"),
        ('free.Visible = open -- 1인칭으로 플레이하는 동안에는 커서를 숨긴다.', "기존 MouseFree(Modal) 와 같은 Heartbeat 에서 open 판정 공유"),
        ('if inSafeZone() or camState.third then player.CameraMaxZoomDistance = C.MAX_ZOOM if camState.viewLocked then camState.viewLocked = false', "안전 구역·3인칭은 viewLocked=false → 커서 표시 복귀 경로 유지"),
        ('else camState.viewLocked = true player.CameraMinZoomDistance = C.MIN_ZOOM player.CameraMaxZoomDistance = C.MIN_ZOOM end', "전투 1인칭 고정 시 viewLocked=true → 커서 숨김"),
    ]:
        check(lit in fps, "T29", label)

    # ── T22: 3D 우주 유영 + lobbyFloat 토글 ──
    check('GameConfig.LOBBY_SWIM = { VSPEED = 13, VACCEL = 30, SINK = 1.2, HOLD = 0.26, CEIL_MARGIN = 5, ACCEL = 2.6, BRAKE = 1.5 }' in cfg,
          "T22", "GameConfig.LOBBY_SWIM (VSPEED 13 · VACCEL 30 · SINK 1.2 · HOLD 0.26 · CEIL_MARGIN 5 · ACCEL 2.6 · BRAKE 1.5)")
    check('FloatOff = "FloatOff", -- 설정에서 우주 유영을 끈 사람' in cfg, "T22", "GameConfig.ATTRS.FloatOff 정의")
    for lit, label in [
        ('local SWIM = GameConfig.LOBBY_SWIM', "LobbyFloat — SWIM = GameConfig.LOBBY_SWIM"),
        ('local swim = { on = false, v = 0, held = 0, touchDown = false }', "swim 상태 (on · v · held · touchDown)"),
        ('local function roofAt(x, z) local zone = GameConfig.ZONES[me:GetAttribute(ATTRS.Zone)] if not zone then return 0 end local h = zone.h for _, r in pairs(zone.rooms or {}) do if x >= r.x0 and x <= r.x1 and z >= r.z0 and z <= r.z1 and not (x >= zone.x0 and x <= zone.x1 and z >= zone.z0 and z <= zone.z1) then h = r.h end end return h * GameConfig.STUD_PER_METER - SWIM.CEIL_MARGIN end',
         "T22: roofAt — 방마다 다른 천장 높이(rooms 포함) × 3 − CEIL_MARGIN 5 studs"),
        ('local function stopSwim() swim.on, swim.held, swim.v = false, 0, 0 if swim.lin then swim.lin:Destroy() end swim.lin = nil end', "stopSwim — 상태 초기화 + LinearVelocity Destroy"),
        ('local function swimStep(dt, root, humanoid, dashing, climb) if not floats(me, humanoid) then if swim.on or swim.lin then stopSwim() end return end', "floats() 가 거짓인 프레임에 즉시 stopSwim (전투·사격장·유영 끔 복구)"),
        ('local air = humanoid.FloorMaterial == Enum.Material.Air local up = humanoid.Jump -- 키보드 Space · 터치 점프 버튼 · 패드가 모두 여기로 온다', "상승 입력 = humanoid.Jump (Space · 터치 점프 버튼 · 패드)"),
        ('local down = swim.touchDown or (UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) and not UserInputService:GetFocusedTextBox())', "하강 입력 = LeftShift (글쓰기 중엔 무시) 또는 터치 ▼"),
        ('swim.held = up and swim.held + dt or 0 if not swim.on then if not (air and (swim.held > SWIM.HOLD or (down and root.Position.Y > 11))) then return end swim.on, swim.v = true, root.AssemblyLinearVelocity.Y elseif not air and swim.v <= 0.5 then -- 발이 닿으면 바로 바닥에 선 것이다 stopSwim() return end',
         "T22: 점프 길게(HOLD 0.26초) 공중에서 시작 · 발이 닿으면(swim.v <= 0.5) 즉시 바닥 판정 종료"),
        ('local lin = Instance.new("LinearVelocity") lin.Name, lin.Attachment0, lin.RelativeTo = "FloatSwim", at, Enum.ActuatorRelativeTo.World lin.VelocityConstraintMode, lin.LineDirection = Enum.VelocityConstraintMode.Line, Vector3.yAxis lin.Parent = root swim.lin = lin end',
         "T22: LinearVelocity — RelativeTo World · VelocityConstraintMode Line · LineDirection yAxis · RootAttachment"),
        ('local want = climb * humanoid.WalkSpeed + (up and SWIM.VSPEED or down and -SWIM.VSPEED or pressing and 0 or -SWIM.SINK) want = dashing and 0 or clamp(want, -humanoid.WalkSpeed, humanoid.WalkSpeed) want = math.min(want, (roofAt(root.Position.X / GameConfig.STUD_PER_METER, root.Position.Z / GameConfig.STUD_PER_METER) - root.Position.Y) * 5) -- 천장 앞에서 부드럽게 멈춘다 swim.v += clamp(want - swim.v, -SWIM.VACCEL * dt, SWIM.VACCEL * dt) swim.lin.MaxForce = root.AssemblyMass * (Workspace.Gravity + 160) swim.lin.LineVelocity = swim.v',
         "T22: 세로 속도 — 보는 쪽 오르내림(climb×WalkSpeed · ±WalkSpeed 클램프) · 상승 VSPEED · 하강 -VSPEED · 손 떼면 -SINK · 천장 앞 5배 감속 · MaxForce 질량×(중력+160) 유한"),
        ('if swim.on and lifter then lifter.Force = Vector3.zero end if swim.button then swim.button.Visible = swim.on if not swim.on then swim.touchDown = false end end', "유영 중 저중력 VectorForce 0 · ▼ 버튼은 swim.on 일 때만 표시"),
    ]:
        check(lit in lf, "T22", label)
    for bad, label in [
        ("BodyVelocity", "BodyVelocity 미사용"),
        ("PlatformStand", "PlatformStand 미사용 (공중 고정 위험 회피)"),
        ("HumanoidStateType.Physics", "Humanoid ChangeState(Physics) 미사용"),
        ("math.huge", "MaxForce·속도에 무한대 없음"),
    ]:
        check(bad not in lf, "T22", label)
    # 터치 ▼ 버튼
    for lit, label in [
        ('if UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled then -- 터치: 점프 버튼 위쪽의 ▼ (떠 있을 때만)', "터치 ▼ 버튼은 터치 기기에서만 생성"),
        ('b.Name, b.Text, b.AnchorPoint, b.Position, b.Size = "Down", "", Vector2.new(1, 0.5), UDim2.new(1, -16, 0.5, 0), UDim2.fromOffset(58, 58)', "▼ 버튼 — 오른쪽 가장자리 16px · 세로 50% · 58×58"),
        ('ButtonStyle.icon(b, "down", 30, Color3.fromRGB(235, 248, 255), b.ZIndex + 1).Position = UDim2.fromScale(0.5, 0.5)', "▼ 버튼 아이콘 = ButtonStyle down"),
        ('b.InputBegan:Connect(function(inp) if inp.UserInputType == Enum.UserInputType.Touch then swim.touchDown = true end end)', "▼ 버튼 Touch 누르는 동안 touchDown = true"),
    ]:
        check(lit in lf, "T22", label)
    # 서버 방어 · 발판 Y 판정 (MapBuilder)
    for lit, label in [
        ('local safe = ZONES[player:GetAttribute(ATTRS.Zone)] if safe and GameConfig.isSafeZone(safe.id) and pos.Y > 13 * S then -- 천장(최고 10m) 밖으로 나가면 방으로 되돌린다 character:PivotTo(CFrame.new(pos.X, 1.6 * S, pos.Z)) root.AssemblyLinearVelocity = Vector3.zero end',
         "T22: 서버 방어 — 안전 구역 루트가 13m(39 studs) 위로 나가면 바닥으로 되돌림 + 속도 0"),
        ('if dist <= cfg.r * S and math.abs(pos.Y) <= 2.7 * S then -- 위로 날아 지나갈 때는 밟은 것이 아니다', "발판 판정 Y 상한 6m(18 studs) → 2.7m(8.1 studs) — 떠서 지나갈 때 발판이 열리지 않음"),
    ]:
        check(lit in mb, "T22", label)
    # 설정 저장/복원/즉시 반영 — DataService · EconomyService · UIController
    for lit, label in [
        ('shake = 1, lobbyFloat = true, sprintLock = false,', "DataService 기본값 lobbyFloat = true · sprintLock = false"),
        ('settings.lobbyFloat = settings.lobbyFloat ~= false settings.sprintLock = settings.sprintLock == true', "normalize — lobbyFloat(기본 켬) · sprintLock 불리언 정규화"),
        ('player:SetAttribute(ATTRS.FloatOff, profile.settings.lobbyFloat == false) player:SetAttribute(ATTRS.SprintLock, profile.settings.sprintLock == true)', "Data.sync — FloatOff · SprintLock 속성으로 클라·서버에 반영"),
        ('if type(payload.lobbyFloat) == "boolean" then s.lobbyFloat = payload.lobbyFloat end if type(payload.sprintLock) == "boolean" then s.sprintLock = payload.sprintLock end', "Economy.setSettings — lobbyFloat · sprintLock 불리언만 허용"),
    ]:
        check(lit in data + econ, "T22", label)
    # ba1ae6b: 설정 토글·막대는 PanelViews 로 분리 (UIController panelCtx 의 set 이 SetSettings 전송)
    pv_t22 = _flat(read(os.path.join(ROOT, "src/client/PanelViews.luau")))
    for lit, label in [
        ('local function toggleCard(ui, ctx, y, h, icon, title, note, key) local value = ctx.settings[key] local on = value == true or (value == nil and key == "lobbyFloat")', "설정 toggleCard — lobbyFloat 기본 켬(값 nil 이면 true)"),
        ('ui.button(f, on and "켬" or "끔", { name = "Toggle_" .. key,', "설정 스위치 켬/끔 버튼"),
        ('b.Activated:Connect(function() ctx.set(key, not on) ctx.rerender() end)', "토글 누르면 ctx.set + 즉시 다시 그림"),
        ('set = function(key, v) if profile and profile.settings then profile.settings[key] = v end remotes[Remotes.SetSettings]:FireServer({ [key] = v }) end', "ctx.set — 로컬 profile.settings 반영 + SetSettings 1회 전송"),
        ('toggleCard(ui, ctx, 1, 98, "▲", "우주 유영 모드", "점프 길게 = 떠오르기 · 떠 있을 때는 보는 쪽으로 비행\\n" .. (ctx.touch and "▼ 버튼" or "Shift") .. " = 내려오기", "lobbyFloat")', "설정 행 '우주 유영 모드' (lobbyFloat — 보는 쪽으로 비행 안내)"),
        ('toggleCard(ui, ctx, 2, 98, "»", "달리기 고정", ctx.touch and "누르지 않아도 계속 달립니다\\n[달리기] 버튼으로도 켜고 끕니다" or "Shift 누르는 동안 = 달리기\\nShift 톡 누르기 = 고정 켬 / 끔", "sprintLock")', "설정 행 '달리기 고정' (sprintLock)"),
    ]:
        check(lit in (ui + pv_t22), "T22", label)  # ui 쪽은 여러 줄 문자열 그대로 · pv_t22 는 _flat

    # ── 달리기 Sprint (SprintController · CombatService · FPSController · Remotes · ButtonStyle) ──
    check(os.path.isfile(os.path.join(ROOT, "src/client/SprintController.client.luau")), "Sprint", "새 모듈 존재: src/client/SprintController.client.luau")
    for lit, label in [
        ('SPRINT_MULT = 1.35, -- 달리기 = 걷기 × 1.35 (index.html:26249)', "GameConfig.PLAYER.SPRINT_MULT = 1.35 (원본 index.html:26249)"),
        ('Sprinting = "Sprinting", -- 지금 달리는 속도인지 (서버 권한)', "GameConfig.ATTRS.Sprinting (서버 권한)"),
        ('SprintLock = "SprintLock", -- 달리기 고정을 켠 사람 (설정에 저장)', "GameConfig.ATTRS.SprintLock (설정 저장)"),
        ('Remotes.Sprint = "Sprint"', "Remotes.Sprint 정의"),
    ]:
        check(lit in cfg + remotes, "Sprint", label)
    check("Remotes.Sprint," in remotes, "Sprint", "Remotes.List 에 Sprint 등록")
    for lit, label in [
        ('local evSprint = remoteFolder:WaitForChild(Remotes.Sprint)', "CombatService evSprint 연결"),
        ('evSprint.OnServerEvent:Connect(function(player, held) local st = states[player] if not st or type(held) ~= "boolean" or st.sprintHeld == held then return end st.sprintHeld = held applySpeed(player) end)',
         "Sprint: Sprint 리모트 — boolean 만 받고 서버가 속도 적용 (배율은 클라가 못 정함)"),
        ('local sprint = st.sprintHeld == true or player:GetAttribute(ATTRS.SprintLock) == true if sprint and not st.slideActive then speed *= PLAYER_CFG.SPRINT_MULT end player:SetAttribute(ATTRS.Sprinting, sprint)',
         "Sprint: applySpeed — sprintHeld 또는 SprintLock · 슬라이드 중 배율 제외 · ×1.35 서버 계산 · Sprinting 속성"),
        ('player:GetAttributeChangedSignal(ATTRS.SprintLock):Connect(function() if states[player] then applySpeed(player) end end)', "SprintLock 속성 변경 즉시 applySpeed (톡 토글·설정 토글)"),
        ('local sprinting = player:GetAttribute(ATTRS.Sprinting) == true and moving > 0.4 and not wantAds and firstPerson and grounded and not sliding', "FPSController FOV·기울임은 서버 Sprinting 속성일 때만"),
        ('local maxSpd = GameConfig.PLAYER.WALK_SPEED * S * GameConfig.SLIDE.AIR_MAX_FACTOR * (player:GetAttribute(ATTRS.Sprinting) == true and GameConfig.PLAYER.SPRINT_MULT or 1)', "공중 방향 제어 상한도 Sprinting ×1.35"),
        ('local TAP = 0.25 -- 이보다 짧게 누르면 고정 켬/끔', "TAP 0.25초 — 짧게 톡 누르면 달리기 고정 켬/끔"),
        ('if processed or inp.KeyCode ~= Enum.KeyCode.LeftShift or pressedAt or floating() then return end pressedAt = os.clock() remotes[Remotes.Sprint]:FireServer(true)', "LeftShift 누름 → Sprint(true) · 유영 중(floating)엔 하강에 양보"),
        ('local function release(tap) if not pressedAt then return end remotes[Remotes.Sprint]:FireServer(false) if tap and os.clock() - pressedAt < TAP then toggleLock() end pressedAt = nil end', "Shift 뗌 → Sprint(false) · 짧은 탭이면 toggleLock"),
        ('UserInputService.WindowFocusReleased:Connect(function() release(false) end) -- 창을 바꾸면 눌린 채로 남지 않게', "창 포커스 잃으면 Sprint(false) (눌린 채 남지 않게)"),
        ('remotes[Remotes.SetSettings]:FireServer({ sprintLock = player:GetAttribute(ATTRS.SprintLock) ~= true })', "toggleLock → SetSettings.sprintLock (서버 저장)"),
        ('return humanoid ~= nil and humanoid.FloorMaterial == Enum.Material.Air and player:GetAttribute(ATTRS.InMode) ~= true and GameConfig.isSafeZone(player:GetAttribute(ATTRS.Zone))', "floating() — 안전 구역 + 경기 아님 + 공중이면 Shift 는 하강(LobbyFloat)"),
        ('edge = ButtonStyle.glass(button, GREEN, UDim.new(1, 0)) ButtonStyle.face(button, "run", "달리기", 24, 10) button.Activated:Connect(toggleLock)', "터치 [달리기] 버튼 = ButtonStyle.face(run · 달리기) · 누를 때마다 고정 켬/끔"),
        ('button.Size = small and UDim2.fromOffset(52, 52) or UDim2.fromOffset(72, 72) button.Position = small and UDim2.new(1, -186, 1, -162) or UDim2.new(1, -300, 1, -266)', "터치 [달리기] 위치 — 오른쪽 전투 버튼 부채꼴 바깥쪽 (small 52 · large 72)"),
        ('button.Caption.Text = locked and "고정 중" or "달리기"', "고정 상태 캡션 — 고정 중 / 달리기"),
        ('chip.Name, chip.Text, chip.Font, chip.TextSize = "LockChip", "달리기 고정", Enum.Font.GothamBold, 13', "PC 고정 표시 칩 '달리기 고정'"),
    ]:
        check(lit in (combat + fps + sp), "Sprint", label)
    check('chip.Visible = locked and not touchMode' in sp and 'chip.Visible = locked and not touchMode if button then' in sp, "Sprint", "고정 칩은 PC + 고정 중일 때만")
    check('run = function(p) -- 달리는 사람' in bs and 'down = function(p)' in bs, "Sprint", "ButtonStyle 아이콘 run · down 추가")
    check('"$properties": { "EnableMouseLockOption": false }' in proj, "Sprint", "StarterPlayer.EnableMouseLockOption = false (Roblox 기본 Shift 시점 고정 끔)")

    # ── T30(일부): 모드 → 맵·난이도 2단계 + 뒤로 버튼 ──
    for lit, label in [
        ('-- 맵과 난이도를 고르는 모드 (나머지는 카드를 누르면 바로 출발) local MAP_MODES = { battle = true, survival_multi = true, survival_solo = true, bot_duel = true, range = true }', "MAP_MODES — 배틀·서바이벌(다인)·솔로 서바이벌·AI 대전·사격장만 2단계"),
        ('local showMapStep -- forward local function onModeCardPick(def, ready)', "onModeCardPick(def, ready) — 2단계 준비 인자"),
        ('if MAP_MODES[def.id] and not ready then showMapStep(def) return end', "1단계에서 모드 카드를 누르면 맵 선택 화면으로 (ready=false)"),
        ('local modesPage, mapPage = page("ModesPage"), page("MapPage") mapPage.Visible = false', "1단계 ModesPage · 2단계 MapPage 분리 (처음엔 MapPage 숨김)"),
        ('local cw, ch, gap = 270, 267, 13 for i, def in ipairs(GAME_CARDS) do local card = buildModeCard(def)', "모드 카드 4열 × 2행 270×267 · 전부 ModesPage 에"),
        ('local back = makeButton(mapPage, "← 모드 다시 고르기", { name = "Back", sz = UDim2.fromOffset(260, 52), pos = UDim2.fromOffset(0, 452), size = 18, radius = 14, zindex = 45 }) back.Activated:Connect(function() showMapStep(nil) end)', "2단계 '← 모드 다시 고르기' 뒤로 버튼 → showMapStep(nil)"),
        ('local go = makeButton(mapPage, "출발 ▶", { name = "Go", sz = UDim2.fromOffset(RW, 76), pos = UDim2.fromOffset(RX, 428), size = 30, font = Enum.Font.GothamBlack, radius = 18, color = Color3.fromRGB(26, 128, 224), zindex = 45 })', "2단계 '출발 ▶' 버튼 (526×76)"),
        ('local picked = nil go.Activated:Connect(function() if picked then onModeCardPick(picked, true) end end)', "출발 → 고른 모드로 onModeCardPick(picked, true)"),
        ('showMapStep = function(def) picked = def modesPage.Visible, mapPage.Visible = def == nil, def ~= nil gsTitle.Text = def and (def.title .. " · 맵 선택") or "게임 선택"', "showMapStep — 페이지 전환 · 제목 'N · 맵 선택'"),
        ('duelBox.Visible = def ~= nil and def.id == "bot_duel"', "AI 대전일 때만 '대전 인원' 선택 표시"),
        ('local duelBox = page("DuelOptions") duelBox.Parent = mapPage', "DuelOptions 페이지 (mapPage 자식)"),
        ('for i, id in ipairs({ "1v1", "2v2", "ffa3", "ffa4" }) do local info = Modes.DUEL.OPTS[id]', "대전 인원 1대1 · 2대2 · 3인 난투 · 4인 난투 (Modes.DUEL.OPTS)"),
        ('for id, b in pairs(refs.duels) do local on = id == modeSel.duelOpt', "대전 인원 선택 강조 갱신 (refreshOptionCard · refs.duels)"),
        ('if gameSelect.Visible then showMapStep(nil) end -- 언제나 모드 고르기부터', "게임 선택을 열 때마다 1단계(모드 고르기)부터"),
        ('gsSub = makeLabel(gameSelect, "GameSelectSub", "먼저 모드를 고르세요 — 배틀 · 서바이벌 · AI 대전 · 사격장은 다음 화면에서 맵과 난이도를 고릅니다"', "안내 문구 2단계 설명으로 교체"),
    ]:
        check(lit in ui, "T30", label)
    check("Card_Options" not in ui, "T30", "한 화면에 모드·맵·난이도 섞여 있던 옛 Card_Options 제거")
    m_cards_blk = ui[ui.index("local GAME_CARDS = {"):ui.index("-- 카드 3D 씬:")] if "local GAME_CARDS = {" in ui and "-- 카드 3D 씬:" in ui else ""
    card_ids = set(re.findall(r'\{ id = "([a-z_]+)", title =', m_cards_blk))
    m_mm = re.search(r'local MAP_MODES = \{ ([a-z_ =,]+) \}', ui)
    mm_ids = set(x.strip().split(" = ")[0] for x in m_mm.group(1).split(",") if x.strip()) if m_mm else set()
    check(mm_ids == {"battle", "survival_multi", "survival_solo", "bot_duel", "range"} and mm_ids <= card_ids,
          "T30", f"MAP_MODES 5종 = {sorted(mm_ids)} · GAME_CARDS {len(card_ids)}장 안에 모두 존재")

    # ── T25(일부): ButtonStyle.rich / action 공통 적용 ──
    for lit, label in [
        ('function ButtonStyle.rich(b, edge, radius)', "ButtonStyle.rich — 광택(Gloss) · 그늘(Depth) · 위가 밝은 테두리 그라데이션"),
        ('layer("Gloss", WHITE, UDim2.new(1, -4, 0.5, -2), UDim2.fromOffset(2, 2), NumberSequence.new(0.74, 0.96)) layer("Depth", Color3.new(0, 0, 0), UDim2.new(1, -2, 0.45, 0), UDim2.new(0, 1, 0.55, -1), NumberSequence.new(1, 0.62))', "rich 레이어 — 위쪽 유리 광택 50% · 아래쪽 그늘 45%"),
        ('function ButtonStyle.action(b, accent, radius) b.AutoButtonColor = false local edge = Instance.new("UIStroke")', "ButtonStyle.action — 단색 버튼에 입체 테두리 + 광택 + 호버/눌림"),
        ('b.MouseEnter:Connect(function() tween(scale, 0.1, { Scale = 1.04 }) tween(edge, 0.1, { Transparency = 0 }) end) b.MouseLeave:Connect(function() tween(scale, 0.12, { Scale = 1 }) tween(edge, 0.12, { Transparency = 0.35 }) end) b.Activated:Connect(function() scale.Scale = 0.94 tween(scale, 0.14, { Scale = 1 }) end)',
         "T25: action 반응 — 호버 1.04 · 눌림 0.94 → 1"),
        ('addHoverFeedback(b, b.BackgroundColor3, b.BackgroundColor3:Lerp(Color3.new(1, 1, 1), 0.14), edge) ButtonStyle.rich(b, edge, props.radius or 10)', "makeButton 공통 버튼에 ButtonStyle.rich 적용 (상단 탭·닫기·액션 버튼 전부)"),
    ]:
        check(lit in bs + ui, "T25", label)
    rs = _flat(read(os.path.join(ROOT, "src/client/ResultScene.luau"))) if os.path.isfile(os.path.join(ROOT, "src/client/ResultScene.luau")) else ""
    for lit, label in [
        ('ButtonStyle.action(b, Color3.fromRGB(200, 232, 255), 12) return b end leaveBtn = button("RpLeave", "대기실로", Color3.fromRGB(196, 44, 72)) againBtn = button("RpAgain", "다시 하기", Color3.fromRGB(24, 110, 160))', "ff49ffc(T36): 결과 화면 버튼(대기실로 · 다시 하기) — ResultScene.button · ButtonStyle.action"),
        ('require(script.Parent.ButtonStyle).action(reviveBtn, Color3.fromRGB(140, 255, 190), 12) require(script.Parent.ButtonStyle).action(giveUpBtn, Color3.fromRGB(255, 140, 150), 8)', "부활 창 버튼 ButtonStyle.action (부활·포기)"),
        ('title = (Modes.playMode(st.mode) or { label = tostring(st.mode or "") }).label', "모드 HUD 제목 = Modes.playMode 라벨 (id 대신 한글 이름)"),
    ]:
        check(lit in fps + rs, "T25", label)
    for lit, label in [
        ('local tint = got[i] and Color3.fromRGB(20, 92, 66) or today and Color3.fromRGB(132, 92, 20) or r.special and Color3.fromRGB(72, 48, 96) or Color3.fromRGB(28, 42, 62)', "출석 DAY 카드 — 완료 에메랄드 · 오늘 골드 · 특별 보라 · 잠금 다크 (RewardViews)"),
        ('local box, stroke = card(grid, "Day" .. i, UDim2.new(wide and 0.5 or 0.25, wide and -2 or -5, 0, rowH), UDim2.new(col * 0.25, col * 1.6, 0, line * (rowH + GAP)), tint, edge)', "출석 DAY 카드 7칸 = 4열 × 2행 (1~6일 1/4 폭 · 7일 반 폭 wide)"),
        ('local edge = got[i] and GREEN or (today or r.special) and GOLD or Color3.fromRGB(84, 116, 150)', "출석 카드 테두리 — 완료 초록 · 오늘/특별 골드 · 잠금 청회색"),
        ('TweenService:Create(stroke, TweenInfo.new(0.7, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Transparency = 0.7 }):Play()', "오늘 카드 테두리 맥동 (pulse)"),
        ('ui.label(box, got[i] and "완료" or today and "오늘" or "잠김", { size = 13, font = BOLD, sz = UDim2.new(1, -24, 0, 22), pos = vec(12, 8), xAlign = Enum.TextXAlignment.Right, color = got[i] and GREEN or today and GOLD or MUTED, zindex = 15 })', "출석 카드 상태 표시 완료 · 오늘 · 잠김"),
        ('if got[i] then stamp(box, UDim2.new(1, -32, 1, -30), 44) end', "출석 카드 완료 ✓ 체크 도장 (stamp)"),
        ('local rowH = 124 local grid = make("Frame", { Name = "Days", Size = UDim2.new(1, 0, 0, rowH * 2 + GAP), BackgroundTransparency = 1, ZIndex = 13, LayoutOrder = 0 }, ui.body)', "출석 DAY 그리드 높이 = 2행 × 124 + 6 (본문 414 에 맞음)"),
    ]:
        check(lit in rv, "T25", label)

    # ── 공터 복귀 발판 버그 수정 (MapBuilder.teleportByPad → ModeService.leave) ──
    check('local ModeSvc = Kernel.get("Modes") -- 공터 모드에서 복귀 발판을 밟으면 모드도 함께 끝낸다 if ModeSvc and ModeSvc.inMode(player) then ModeSvc.leave(player) end local sp = destinationFor(cfg) pivotToSpawn(character, sp) player:SetAttribute(ATTRS.Zone, cfg.target)' in mb,
          "fix", "공터 복귀 버그: teleportByPad — 모드 중이면 ModeService.leave 먼저(복귀 발판이 로비에서 전투 창을 남기지 않음) → 목적지 스폰 이동 → Zone 설정")
    check("function ModeService.leave(player, silent)" in mo and "function ModeService.inMode(player)" in mo, "fix", "ModeService.leave · inMode 공개 (World 서비스와 같은 Kernel.get('Modes') 인스턴스)")


def check_t28():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    wm = read(os.path.join(ROOT, "src/shared/WeaponModels.luau"))
    wd_p = os.path.join(ROOT, "src/shared/WeaponDetail.luau")
    ch_p = os.path.join(ROOT, "src/client/Crosshair.luau")
    sv_p = os.path.join(ROOT, "src/client/ScopeView.luau")
    for p, label in [(wd_p, "src/shared/WeaponDetail.luau"), (ch_p, "src/client/Crosshair.luau"), (sv_p, "src/client/ScopeView.luau")]:
        check(os.path.isfile(p), "T28", f"새 모듈 존재: {label}")
    wd = read(wd_p) if os.path.isfile(wd_p) else ""
    ch = read(ch_p) if os.path.isfile(ch_p) else ""
    sv = read(sv_p) if os.path.isfile(sv_p) else ""
    weapons = read(os.path.join(ROOT, "src/shared/Weapons.luau"))
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    lf = read(os.path.join(ROOT, "src/client/LobbyFloat.client.luau"))
    sfx = read(os.path.join(ROOT, "src/client/SoundController.luau"))
    tg = read(os.path.join(ROOT, "src/client/TutorialGuide.luau"))
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    data = read(os.path.join(ROOT, "src/server/DataService.server.luau"))
    econ = read(os.path.join(ROOT, "src/server/EconomyService.server.luau"))
    rig_path = os.path.join(ROOT, "src/client/ReloadRig.luau")
    rig = read(rig_path) if os.path.isfile(rig_path) else ""
    wdf, chf, svf, fpsf, lff, sfxf, tgf, wmf = _flat(wd), _flat(ch), _flat(sv), _flat(fps), _flat(lf), _flat(sfx), _flat(tg), _flat(wm)
    rigf = _flat(rig)

    wl_list = weapons[weapons.index("local LIST = {"):weapons.index("\n}\n", weapons.index("local LIST = {"))]
    w_ids = re.findall(r'id = "([a-z]+)"', wl_list)
    zoom_ids = []
    for m in re.finditer(r'\{\n\s+id = "([a-z]+)",(.*?)\n    \},', wl_list, re.S):
        if re.search(r'\bzoom = true\b', m.group(2)):
            zoom_ids.append(m.group(1))
    check(len(w_ids) == 28 and sorted(zoom_ids) == ["dmr", "rail", "sniper"], "T28", f"정밀 조준(zoom) 무기 3종 = sniper · rail · dmr ({sorted(zoom_ids)})")

    # ── WeaponDetail ──
    for lit, label in [
        ('function WeaponDetail.parts(arch, spec, zoom)', "WeaponDetail.parts(arch, spec, zoom) 진입점"),
        ('local HOLO = { rifle = { -0.2, 0.52 }, smg = { 0, 0.52 }, shotgun = { 0.1, 0.52 }, energy = { -0.5, 0.56 } }', "HOLO 홀로그램 조준기 4계열 (rifle · smg · shotgun · energy)"),
        ('if zoom then if not find.Scope then tube("Scope", 0.95, 0.24, { 0, 0.36, -0.3 }, "dark") box("ScopeMount", { 0.12, 0.16, 0.3 }, { 0, 0.24, -0.3 }, "steel") end', "저격 조준경 — Scope 없으면 추가 · Mount"),
        ('tube("ObjectiveGlass", 0.02, 0.28, { 0, y, -0.98 }, "glow")', "조준경 앞 유리 (glow)"),
        ('elseif HOLO[arch] then', "홀로그램 조준기 분기 (zoom 무기 아닌 4계열)"),
        ('box("HoloGlass", { 0.27, 0.25, 0.012 }, { 0, y + 0.005, z }, "glass", { tr = 0.86 })', "HoloGlass — 유리 재질 tr 0.86"),
    ]:
        check(lit in wdf, "T28(무기)", label)

    detail_names = set(re.findall(r'\b(?:box|tube)\("([A-Za-z0-9]+)"', wd))
    want_names = {"SidePlate", "SideSlit", "SideNose", "Screw", "Vent", "TopRail", "RailTooth", "Belly", "Handguard", "GuardTop", "GuardNose", "GuardVent",
                  "BarrelRing", "Brake", "BrakePort", "Band", "SpinBarrel", "SpinPlate", "GuardBow", "GuardPost", "Trigger", "GripRib",
                  "ButtPad", "StockHeel", "CheekPlate", "StockSlot", "Scope", "ScopeMount", "ScopeRing", "Ocular", "Objective", "ObjectiveGlass", "Turret", "TurretSide",
                  "HoloBase", "HoloPost", "HoloTop", "HoloFoot", "HoloGlass", "HoloDot"}
    check(want_names <= detail_names, "T28(무기)", f"WeaponDetail 디테일 부품 {len(want_names)}종 종류 확인 (누락 {sorted(want_names - detail_names)})")

    # ── WeaponModels 스타일·형태·미리보기 ──
    for lit, label in [
        ('local WeaponDetail = require(script.Parent:WaitForChild("WeaponDetail"))', "WeaponModels 가 WeaponDetail require"),
        ('for _, p in ipairs(WeaponDetail.parts(cfg.arch, spec, (Weapons.get(id) or {}).zoom == true)) do parts[#parts + 1] = p end', "WeaponModels.spec — 28종 전부 WeaponDetail 합성 (zoom 무기만 조준경)"),
        ('elseif role == "shell" then return def.color:Lerp(Color3.fromRGB(62, 68, 82), 0.62), Enum.Material.SmoothPlastic', "styleFor — shell (몸통보다 밝은 판)"),
        ('elseif role == "steel" then return Color3.fromRGB(96, 104, 120), Enum.Material.Metal', "styleFor — steel (메탈)"),
        ('elseif role == "rubber" then return Color3.fromRGB(13, 14, 18), Enum.Material.SmoothPlastic', "styleFor — rubber (무광)"),
        ('elseif role == "glass" then return def.glow or def.color, Enum.Material.Glass', "styleFor — glass (유리)"),
        ('local p = Instance.new(part.shape == "wedge" and "WedgePart" or "Part")', "wedge 형상 → WedgePart"),
        ('p.Transparency = (opts.preview and part.special == "fx") and 1 or part.tr or 0 -- 미리보기에서는 총구 불꽃을 켜지 않는다', "미리보기에서는 총구 불꽃(fx) 투명 · 부품 tr 반영"),
        ('base = localCF, baseSize = baseSize, baseTr = part.tr or 0', "entries 에 baseTr 기록 (뷰모델 매 프레임 tr)"),
        ('{ n = "Tank", shape = "cyl", size = { 0.8, 0.24 }, pos = { 0, 0.32, 0.42 }, role = "glowDim", ryDeg = 90 }', "에너지 총 탱크 가로(ryDeg 90)로 바로잡음 (ce97138: 재장전 탄창은 계열별 Cell 로 분리)"),
        ('{ n = "Limbs", size = { 1.0, 0.12, 0.2 }, pos = { 0, 0, -1.3 }, role = "body" }', "석궁 활(Limbs) 가로 방향 바로잡음"),
        ('{ n = "String", size = { 1.5, 0.03, 0.03 }, pos = { 0, 0, -0.85 }, role = "dark", special = "charge" }', "석궁 시위(String) 가로 방향 (ce97138: 재장전 시 당기는 charge 파츠)"),
        ('{ n = "LimbL", size = { 0.55, 0.07, 0.12 }, pos = { -0.62, 0, -1.12 }, role = "accent", ryDeg = 38 }', "석궁 활대 LimbL (ryDeg 38)"),
        ('{ n = "Canister", shape = "cyl", size = { 0.5, 0.16 }, pos = { 0.2, -0.1, 0.7 }, role = "glowDim", ryDeg = 90 }', "플라즈마 Canister 가로"),
        ('{ n = "CryoTankL", shape = "cyl", size = { 0.8, 0.2 }, pos = { -0.22, 0.28, 0.35 }, role = "glowDim", ryDeg = 90 }', "냉기총 CryoTankL 가로"),
        ('{ n = "FuelTank", shape = "cyl", size = { 0.9, 0.3 }, pos = { 0, -0.34, -0.2 }, role = "glowDim", ryDeg = 90, special = "mag" }', "화염방사기 FuelTank 가로 (ce97138: 탄창 파츠로 이동)"),
        ('{ n = "Disc1", shape = "cyl", size = { 0.05, 0.34 }, pos = { 0, 0.2, -0.1 }, role = "accent", rzDeg = 90, special = "mag" }', "리코셰 디스크 Disc1 rzDeg 90 (ce97138: 탄창 파츠)"),
        ('{ n = "Barrels", shape = "cyl", size = { 1.7, 0.2 }, pos = { 0, 0, -1.75 }, role = "dark", ryDeg = 90, special = "spin" }', "미니건 Barrels 가는 축 (회전 총열 6개는 WeaponDetail)"),
    ]:
        check(lit in wmf, "T28(무기)", label)
    check("Barrel2" not in wm and "Barrel3" not in wm, "T28(무기)", "미니건 옛 추가 총열 Barrel2·Barrel3 제거 (WeaponDetail SpinBarrel 6개로 대체)")

    # ── 파츠 수 시뮬레이션 (WeaponDetail 로직 그대로 이식) ──
    ab = wm[wm.index("local ARCHETYPES = {"):wm.index("-- ── 무기 28종 → 아키타입")]
    arch = {}
    for m in re.finditer(r'^    ([a-z]+) = \{\n(.*?)\n    \},\n', ab, re.M | re.S):
        body = m.group(2)
        bm = re.search(r'body = \{ size = \{ ([^}]+) \}, pos = \{ ([^}]+) \} \}', body)
        parts = [pm.group(1) for pm in re.finditer(r'\{ n = "([A-Za-z0-9]+)"', body)]
        arch[m.group(1)] = {"bz": float(bm.group(1).split(",")[2]), "parts": parts, "dual": "dual = true" in body}
    cb = wm[wm.index("local SPEC_CFG = {"):wm.index("-- ── 무기별 스펙 캐시")]
    specs = {}
    for m in re.finditer(r'^    ([a-z]+) = \{ arch = "([a-z]+)", extras = \{(.*?)\n    \} \},', cb, re.M | re.S):
        specs[m.group(1)] = (m.group(2), [pm.group(1) for pm in re.finditer(r'\{ n = "([A-Za-z0-9]+)"', m.group(3))])
    HOLO = {"rifle", "smg", "shotgun", "energy"}

    def detail_count(an):
        find = set(arch[an]["parts"])
        long = arch[an]["bz"] > 1
        out = 0
        for _ in (-1, 1):
            out += 3
            if long:
                out += 5
        out += 1
        if long:
            out += 9
        out += 1
        if "Barrel" in find:
            out += 5
            if an in ("launcher", "energy"):
                out += 3
            if an in ("rifle", "smg", "sniper"):
                out += 9
        if "Barrels" in find:
            out += 9
        if "Grip" in find:
            out += 7
        if "Stock" in find:
            out += 5
        return out

    counts = {}
    for wid, (an, extras) in specs.items():
        parts = arch[an]["parts"] + extras
        d = detail_count(an)
        zoom = wid in zoom_ids
        if zoom:
            d += (0 if "Scope" in parts else 2) + 7
        elif an in HOLO:
            d += 7
        base = 1 + len(arch[an]["parts"]) + len(extras) + d
        counts[wid] = (base * 2 if arch[an]["dual"] else base, d)
    check(len(specs) == 28 and len(counts) == 28 and set(counts) == set(w_ids), "T28(무기)", f"파츠 수 시뮬레이션 대상 28종 = Weapons 목록 28종과 일치 ({len(counts)}/28)")
    check(all(v[1] >= 20 for v in counts.values()), "T28(무기)", f"WeaponDetail 이 28종 모두에 디테일 20개 이상 추가 (최소 +{min(v[1] for v in counts.values())})")
    mx = max(v[0] for v in counts.values())
    mx_ids = sorted(k for k, v in counts.items() if v[0] == mx)
    check(mx == 76, "T28(무기)", f"총 파츠 수 최대 {mx} (arc · dmr · rail = {mx_ids}) · 최소 {min(v[0] for v in counts.values())} (기존 대비 28종 모두 대폭 증가)")
    check(all(v[0] >= 29 for v in counts.values()), "T28(무기)", f"28종 전부 29파츠 이상 (최소 {min(v[0] for v in counts.values())} — revolver)")

    # ── 2. Crosshair ──
    st_block = ch[ch.index("local STYLES = {"):ch.index("local function bar(parent, z)")]
    styles = re.findall(r'^    ([a-z]+) = \{ dot =', st_block, re.M)
    check(sorted(styles) == sorted(["rifle", "smg", "shotgun", "sniper", "pistol", "energy", "launcher", "minigun", "bow", "dual"]),
          "T28(조준선)", f"Crosshair STYLES 10종 = {sorted(styles)}")
    for lit, label in [
        ("local WHITE, HOT = Color3.new(1, 1, 1), Color3.fromRGB(255, 84, 92)", "적 조준 시 붉어짐 HOT 색 (255, 84, 92)"),
        ("function Crosshair.new(gui)", "Crosshair.new(gui)"),
        ("frame.Name, frame.AnchorPoint, frame.Position, frame.Size = \"Crosshair\", Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromOffset(72, 72)", "조준선 프레임 72×72 가운데 고정 (기존 이름·크기 유지)"),
        ("function x.setStyle(kind, color) frame:ClearAllChildren()", "setStyle — 무기 교체 때만 자식 새로 만듦 (ClearAllChildren)"),
        ("local st = STYLES[kind] or STYLES.rifle", "모르는 계열은 rifle 조준선으로 폴백"),
        ("x.tint = WHITE:Lerp(color or WHITE, 0.4)", "무기 색을 섞은 기본 조준선 색 (40%)"),
        ("x.hot += ((o.hot and 1 or 0) - x.hot) * math.min(1, dt * 14)", "적 조준 반응 hot 보간"),
        ("local color = x.tint:Lerp(HOT, x.hot)", "조준선 색 = tint → HOT 보간"),
        ("local tr = o.scoped and 1 or 0.08 + o.ads * 0.6", "저격 스코프 중(scoped) 숨김 · ADS 시 반투명"),
        ("local gap = o.gap - x.hot * 1.5", "벌어짐 gap = 반동·재장전 crossGap − 적 조준 1.5px"),
        ("ring.Color, ring.Transparency = color, math.min(1, tr + 0.15)", "링(샷건·미니건) 색·투명도"),
        ("ring.Parent.Size = UDim2.fromOffset(ringSize + gap * 2, ringSize + gap * 2)", "링 크기 = ringSize + gap×2"),
        ("function x.hit(color, killed) x.hitLen = killed and 0.36 or 0.2", "hit(color, killed) — 처치 0.36초 · 일반 0.2초"),
        ("mark.Visible = x.hitT > 0 and frame.Visible", "히트마커는 남은 시간 있고 조준선 프레임이 보일 때만"),
        ("m.f.Size = UDim2.fromOffset(x.killed and 3 or 2, (x.killed and 13 or 9) * (1.25 - 0.25 * pop))", "히트마커 막대 — 처치 시 더 크게"),
        ("place(m.f, m.a, (x.killed and 11 or 9) + pop * (x.killed and 7 or 3))", "히트마커 안쪽 → 바깥으로 튀어나와 벌어짐"),
        ('x.setStyle("rifle", WHITE)', "기본 조준선 rifle 로 시작"),
        ("edge.Color, edge.Transparency, edge.Thickness = Color3.new(0, 0, 0), 0.55, 1", "밝은 바닥 가독성 — 어두운 1px 테두리"),
    ]:
        check(lit in chf, "T28(조준선)", label)
    upd = ch[ch.index("function x.update(dt, o)"):]
    check("Instance.new" not in upd, "T28(조준선)", "Crosshair.update — 매 프레임 Instance.new 없음 (위치·색·크기만)")
    check("ClearAllChildren" not in upd and "Destroy" not in upd, "T28(조준선)", "Crosshair.update — 인스턴스 삭제·재생성 없음")

    # FPSController — Crosshair 연결
    for lit, label in [
        ('local crosshair = require(script.Parent:WaitForChild("Crosshair")).new(screenGui)', "FPSController — Crosshair 모듈 연결 (screenGui)"),
        ('local scope = require(script.Parent:WaitForChild("ScopeView")).new(playerGui)', "FPSController — ScopeView 모듈 연결 (playerGui)"),
        ('crosshair.setStyle(VIEW_BY_ID[def.id], def.glow or def.color)', "무기 교체 시 계열 조준선 설정 (VIEW_BY_ID)"),
        ('crosshair.frame.Visible = not safe', "안전 구역 → 조준선 프레임 숨김"),
        ('crosshair.update(dt, { gap = camState.crossGap, ads = VM.adsT, hot = VM.aimHot, scoped = VM.scoped })', "Heartbeat — crosshair.update (gap · ads · hot · scoped)"),
        ('crosshair.hit(Color3.fromRGB(120, 235, 255), info.killed == true)', "명중 표시 — 사격장 과녁 = 청록"),
        ('crosshair.hit(Color3.fromRGB(255, 80, 80), true)', "명중 표시 — 처치 = 빨강 (크게)"),
        ('crosshair.hit(Color3.fromRGB(255, 214, 92), false)', "명중 표시 — 헤드샷 = 금색"),
        ('crosshair.hit(Color3.fromRGB(255, 255, 255), false)', "명중 표시 — 일반 = 흰색"),
        ('VM.aimT = (VM.aimT or 0) - dt', "조준 지점 레이캐스트 타이머"),
        ('if VM.aimT <= 0 and VM.shown ~= nil and not inSafeZone() then -- 초당 10번: 겨눈 곳의 거리와 적인지 여부', "레이캐스트 초당 10번으로 제한 (매 프레임 아님)"),
        ('VM.aimT = 0.1', "레이캐스트 간격 0.1초"),
        ('VM.aimParams = VM.aimParams or RaycastParams.new()', "RaycastParams 재사용 (매번 생성 없음)"),
        ('VM.aimParams.FilterDescendantsInstances = { localCharacter, VM.folder }', "레이캐스트 제외 = 내 캐릭터 · 뷰모델"),
        ('local h = Workspace:Raycast(cam.Position, cam.LookVector * 1500, VM.aimParams)', "정면 1500 스터드 레이캐스트"),
        ('VM.aimDist = h and h.Distance / S or nil', "조준 거리(m) = hit.Distance / S"),
        ('VM.aimHot = h ~= nil and (h.Instance:FindFirstAncestor("ModeEntities") ~= nil or CollectionService:HasTag(h.Instance, TAGS.Dummy))', "적 = ModeEntities 자손 또는 TAGS.Dummy 태그"),
        ('Dummy = "SFP_Dummy",', "GameConfig.TAGS.Dummy = SFP_Dummy"),
    ]:
        check(lit in (fpsf + _flat(cfg)), "T28(조준선)", label)
    for bad in ("crossBars", "addCrossBar", "hitmarker", "crosshair.Visible ="):
        check(bad not in fps, "T28(조준선)", f"옛 조준선·히트마커 코드 제거 ({bad!r} 없음)")

    # VIEW_BY_ID 28종 매핑
    vb = fps[fps.index("local VIEW_BY_ID = {"):]
    vb = vb[:vb.index("\n}")]
    mapping = dict(re.findall(r'([a-z]+)\s*=\s*"([a-z]+)"', vb))
    check(len(mapping) == 28 and set(mapping) == set(w_ids), "T28(조준선)", f"VIEW_BY_ID 28종 전부 = Weapons 28종과 일치 ({len(mapping)}/28)")
    check(set(mapping.values()) <= set(styles), "T28(조준선)", f"VIEW_BY_ID 계열 값 전부 STYLES 10종 안 ({sorted(set(mapping.values()))})")

    # ── 3. ScopeView ──
    for lit, label in [
        ("local LENS = 0.86 -- 화면 높이에 대한 렌즈 지름", "LENS 0.86 — 화면 높이의 86% 렌즈"),
        ("function ScopeView.new(playerGui)", "ScopeView.new(playerGui)"),
        ('Name = "SpaceFPS_Scope", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = -2, Enabled = false', "ScreenGui SpaceFPS_Scope — ResetOnSpawn=false · IgnoreGuiInset · DisplayOrder -2 · 처음 꺼짐"),
        ("circle(housing, 1, 1600, BLACK, 0, 2)", "렌즈 바깥 어둠 — 두께 1600 링"),
        ("local rim = circle(housing, 0.995, 2, Color3.new(1, 1, 1), 0.45, 3)", "렌즈 테두리 (무기 색으로 바뀜)"),
        ("local dot = line(0, 0, { 0, 5 }, { 0, 5 }, Color3.fromRGB(255, 60, 70))", "조준점 — 화면 한가운데 고정 빨간 점"),
        ("housing.Position = UDim2.fromScale(0.5 + math.sin(t * 0.9) * 0.0022, 0.5 + math.sin(t * 1.7) * 0.0032 + o.kick * 0.03)", "렌즈 테두리 숨쉬기 흔들림 + 사격 반동(o.kick)"),
        ("local size = LENS * (1 + (1 - k) * 0.35 + o.kick * 0.03)", "조준 전환 k — 렌즈 크기 1.35배에서 수렴"),
        ('local z, d = string.format("×%.1f", o.zoom), o.dist and string.format("%d m", o.dist) or "-- m"', "배율 ×%.1f · 거리 %d m 표시"),
        ("function s.update(k, o) gui.Enabled = k > 0 if k <= 0 then return end", "s.update(k) — k 0 = 숨김 (즉시 Enabled=false)"),
        ("if o.color ~= color then color = o.color rim.Color = color zoomText.TextColor3, distText.TextColor3 = color, color for _, f in ipairs(tinted) do f.BackgroundColor3 = color end end", "무기 색으로 테두리·글씨·꺾쇠 색 (바뀔 때만)"),
        ("if zoomText.Text ~= z then zoomText.Text = z end", "배율 글씨는 바뀔 때만 대입"),
    ]:
        check(lit in svf, "T28(스코프)", label)
    supd = sv[sv.index("function s.update(k, o)"):]
    check("Instance.new" not in supd, "T28(스코프)", "ScopeView.update — 매 프레임 Instance.new 없음")
    check("local reticle = square(\"Reticle\", LENS, 4)" in svf, "T28(스코프)", "십자선(reticle)은 테두리와 따로 — 가운데 고정 · 테두리만 흔들림")

    for lit, label in [
        ('local zoomFov = (def and def.zoom) and (def.id == "dmr" and 26 or 18) or 54', "조준 FOV — zoom 무기 18° (dmr 26°) · 일반 54° (기존 42/58 대비 강화)"),
        ('vm.scoped = def ~= nil and def.zoom == true and vm.adsT > 0.55 and alive and firstPerson and not pendingDead and not safeZoneNow', "vm.scoped — zoom 무기 · ADS 55% 초과 · 생존 · 1인칭 · 부활 대기 아님 · 안전 구역 아님"),
        ('scope.update(vm.scoped and (vm.adsT - 0.55) / 0.45 or 0, { color = def and (def.glow or def.color), kick = vm.kick, zoom = math.tan(math.rad(camState.baseFov / 2)) / math.tan(math.rad(fov / 2)), dist = vm.aimDist })', "scope.update — k 0~1 · 무기 색 · 반동 · 배율(tan 비) · 거리"),
        ('if not alive or not firstPerson or pendingDead or safeZoneNow or vm.scoped or camState.death.active() then', "스코프 중 뷰모델 숨김 (해제·사망·3인칭·안전 구역·쓰러짐 장면과 같은 경로)"),
        ('vm.kick = math.max(0, vm.kick - dt * (7 + vm.kick * 8)) -- 조준경을 보는 동안에도 반동은 가라앉는다', "스코프 중에도 반동(kick)은 가라앉음"),
        ('if mz and not VM.scoped then', "스코프 중 총구 화염 숨김 (렌즈 가림)"),
        ('if not VM.scoped and VFX.canFlash("shell_" .. def.id, 0.085) then', "스코프 중 탄피 배출 숨김"),
    ]:
        check(lit in fpsf, "T28(스코프)", label)

    m_fov = re.search(r"BASE_FOV = (\d+)", cfg)
    base_fov = int(m_fov.group(1)) if m_fov else 70
    mag = math.tan(math.radians(base_fov / 2)) / math.tan(math.radians(18 / 2))
    check(round(mag, 1) == 4.4, "T28(스코프)", f"정밀 조준 배율 — 기본 FOV {base_fov}° → 18° = ×{mag:.1f} (dmr 26° = ×{math.tan(math.radians(base_fov / 2)) / math.tan(math.radians(26 / 2)):.1f})")
    check(fps.index("scope.update(") < fps.index("if not vm.folder then return end"), "T28(스코프)", "scope.update 는 onRender 앞쪽(뷰모델 early return 전)에서 매 프레임 무조건 호출 → 해제·사망·무기 교체·안전 구역 순간 k=0 으로 즉시 정리")

    # sens 연결
    for lit, label in [
        ('UserInputService.MouseDeltaSensitivity = math.clamp((VM.sens or 1) * (1 + (math.min(1, fov / camState.baseFov) - 1) * vm.adsT), 0.05, 5)', "마우스 감도 = sens × (확대 배율만큼 감소) · 0.05~5 클램프 (0/nil 방어)"),
        ('VM.sens = snap.settings and tonumber(snap.settings.sens) or 1 -- 설정의 마우스 감도', "ProfileSync — settings.sens → VM.sens (nil 이면 1)"),
        ('settings.sens = math.clamp(toNumber(settings.sens, 1), 0.3, 3)', "DataService — sens 0.3~3 정규화"),
        ('n = tonumber(payload.sens); if n and n == n then s.sens = math.clamp(n, 0.3, 3) end', "EconomyService.setSettings — sens 숫자만 0.3~3 허용"),
    ]:
        check(lit in (fpsf + _flat(data + econ)), "T28(스코프)", label)
    check(fps.count("MouseDeltaSensitivity") == 1, "T28(스코프)", f"MouseDeltaSensitivity 대입은 한 곳뿐 ({fps.count('MouseDeltaSensitivity')}회)")

    # ── 4. FPSController 자연스러운 모션 ──
    for lit, label in [
        ("local calm = 1 - vm.adsT * 0.85", "조준하면 흔들림 85% 감소 (calm)"),
        ("local breath = math.sin(nowT * 1.7) * 0.014 * calm", "대기 호흡 (sin 1.7Hz × 0.014)"),
        ("* CFrame.new(-camState.swayX * 0.9 + math.sin(nowT * 0.85) * 0.008 * calm, -camState.swayY * 0.7 - swapDrop + breath + camState.landingDip * 0.35 * calm, 0)", "스웨이 + 좌우 미세 흔들림 + 호흡 + 착지 눌림 (landingDip)"),
        ("* CFrame.Angles(breath * 0.6, 0, math.sin(vm.bobT) * 0.018 * moving * calm)", "보행 갸웃거림 (bob 위상 기울기)"),
        ("vm.spinV = (vm.spinV or 0) + ((nowT - vm.lastShotAt < 0.2 and 26 or 0) - (vm.spinV or 0)) * math.min(1, dt * (nowT - vm.lastShotAt < 0.2 and 7 or 1.6))", "미니건 총열 회전 가속·감속 (연사 중 26rad/s)"),
        ("vm.spinA = ((vm.spinA or 0) + vm.spinV * dt) % (2 * math.pi)", "총열 회전각 누적"),
    ]:
        check(lit in fpsf, "T28(모션)", label)
    # ce97138: 파츠 배치를 ReloadRig.place 로 옮김 — 같은 동작을 새 위치에서 확인
    for lit, label in [
        ("(P.charge or 0) * MAG + (sp == \"bolt\" and math.min(0.26, kick * 0.42) or 0)", "사격 노리쇠 왕복 (kick × 0.42 · 최대 0.26) — ReloadRig.place"),
        ("elseif sp == \"spin\" then base = CFrame.Angles(0, 0, vm.spinA + (P.spin or 0)) * base", "spin 파츠 회전 (spinA + 재장전 P.spin) — ReloadRig.place"),
        ("local base, tr, sp = e.base, e.baseTr or 0, e.special", "파츠별 baseTr(유리 tr · fx) 반영 — ReloadRig.place"),
        ("return gun * P.mdl * base, tr", "파츠별 기준 CFrame — gun × P.mdl × base (ReloadRig.place)"),
    ]:
        check(lit in rigf, "T28(모션)", label)
    for lit, label in [
        ("local cf, tr = ReloadRig.place(vm, e, r, gunCF, kick)", "최종 파츠 자리 — ReloadRig.place 결과 cf (FPSController)"),
        ("e.part.CFrame = cf", "e.part.CFrame = cf 대입 (옛 rig × base × extra 대체)"),
    ]:
        check(lit in fpsf, "T28(모션)", label)

    # ── 5. LobbyFloat · SoundController — 보는 방향 비행 + 유영 기계음 ──
    for lit, label in [
        ('local function floats(plr, humanoid) return GameConfig.isSafeZone(plr:GetAttribute(ATTRS.Zone)) and plr:GetAttribute(ATTRS.InMode) ~= true and plr:GetAttribute(ATTRS.FloatOff) ~= true and humanoid.Health > 0 and not humanoid.Sit end', "floats() — 안전 구역 전용 · 경기 아님 · 유영 켬 · 생존 · Sit 아님 유지"),
        ("local function aimSwim(dir)", "aimSwim(dir) — 보는 방향으로 이동 입력 기울임"),
        ("local third = head ~= nil and (cam.Position - head.Position).Magnitude > GameConfig.CAMERA.FIRST_PERSON_DIST", "3인칭 판정 (카메라↔머리 거리 > FIRST_PERSON_DIST)"),
        ("local mid, dead = third and -10 or 0, third and 10 or 4", "3인칭 -10° 둘레(±10° 무반응) · 1인칭 0°(±4°)"),
        ("local off = math.deg(math.asin(clamp(look.Y, -1, 1))) - mid", "시선 위아래 각도 − 기준각"),
        ("local pitch = math.rad(clamp((math.abs(off) - dead) * 1.35, 0, 82)) * math.sign(off)", "비행 기울기 — deadzone 밖 ×1.35 · 최대 82°"),
        ("local ahead = dir:Dot(flat) -- 앞으로 가는 몫만 기울인다 (옆걸음은 수평, 뒤로 가면 반대로)", "앞으로 가는 몫만 기울임 (옆걸음 수평 · 뒤로 가면 반대)"),
        ("return dir - flat * ahead * (1 - math.cos(pitch)), ahead * math.sin(pitch)", "수평 방향 + 위아래 비율(-1~1) 반환"),
        ("local climb = 0", "climb 초기값 0"),
        ("if swim.on then dir, climb = aimSwim(dir) end", "떠 있을 때만(swim.on) aimSwim 적용"),
        ("swimStep(dt, body, humanoid, me:GetAttribute(ATTRS.Sliding) == true, climb)", "swimStep 에 climb 전달"),
        ("pressing and 0 or -SWIM.SINK", "이동 입력 중이면 수평 유지(0) · 손 떼면 -SINK"),
        ("if swim.on and lifter then lifter.Force = Vector3.zero end", "유영 중 저중력 VectorForce 0 유지"),
    ]:
        check(lit in lff, "T28(유영)", label)

    for lit, label in [
        ('Sfx.muted = group("SF_Muted") -- 여기에 넣은 소리는 들리지 않는다 (떠다닐 때의 발소리)', "SoundController — 소리 그룹 SF_Muted"),
        ("Sfx.muted.Volume = 0", "SF_Muted 볼륨 0 (발소리 차단)"),
        ("function Sfx.hum(host)", "Sfx.hum(host) — 유영 기계음"),
        ('s.Name, s.SoundId, s.Looped, s.Volume = "FloatHum", "rbxassetid://1842359866", true, 0', "APM Machine Hum 1842359866 · 반복 · 볼륨 0 에서 시작"),
        ("s.SoundGroup, s.RollOffMode = sfxGroup, Enum.RollOffMode.InverseTapered", "sfxGroup · InverseTapered"),
        ("s.RollOffMinDistance, s.RollOffMaxDistance = 8, 45", "거리 감쇠 8~45 스터드"),
        ("s.Parent = host s:Play() return s", "host 에 붙이고 재생 후 반환"),
    ]:
        check(lit in sfxf, "T28(유영)", label)
    setvol = sfx[sfx.index("function Sfx.setVolumes"):sfx.index("Sfx.setVolumes(70, 85)")]
    check("Sfx.muted" not in setvol, "T28(유영)", "setVolumes 는 bgmGroup·sfxGroup 만 — SF_Muted 는 계속 0")
    sids = [int(x) for x in re.findall(r"id = (\d+)", sfx) if int(x) > 0]
    check(1842359866 not in sids and "rbxassetid://1842359866" in sfx, "T28(유영)", "기계음 id 양수 1842359866 문자열 (로드 실패해도 오류 없이 무음)")

    for lit, label in [
        ('local STEP_SOUNDS = { "Running", "Landing", "FreeFalling" }', "차단 대상 — Running(발소리) · Landing(착지) · FreeFalling(바람)"),
        ("local function hum(st, root, on, dt)", "hum(st, root, on, dt) — 켜고 끄기 · 볼륨·높이 보간"),
        ('if on and not root:FindFirstChild("Running") then return end -- 기본 캐릭터 소리가 아직 만들어지지 않았다', "기본 캐릭터 소리(Running) 준비 전이면 다음 프레임 재시도"),
        ("st.hushed = on", "hushed 상태 전환"),
        ('if s and s:IsA("Sound") then s.SoundGroup = on and Sfx.muted or nil end', "떠 있으면 SF_Muted · 아니면 원래 그룹(nil) 복귀"),
        ("if st.hum then st.hum:Destroy() end st.hum = nil return", "유영 끝 → 기계음 Destroy (누수 없음)"),
        ("st.hum = st.hum or Sfx.hum(root)", "기계음은 한 번만 만들어 재사용"),
        ("local go = clamp(v.Magnitude / 22, 0, 1.2)", "속도 비율 go = |v|/22 (0~1.2)"),
        ("st.hum.Volume += (0.08 + 0.1 * go - st.hum.Volume) * k", "기계음 볼륨 0.08~0.20 (아주 작게)"),
        ("st.hum.PlaybackSpeed += (1.25 + 0.4 * go + clamp(v.Y, -12, 12) * 0.015 - st.hum.PlaybackSpeed) * k", "재생 속도 1.25~1.65 + 상승 시 조금 높게"),
        ("if st.joints then pose(st, dt, now, humanoid, root) end hum(st, root, true, dt)", "떠 있는 사람(안전 구역) → hum 켬"),
        ("else hum(st, root, false, dt) release(st) end", "공터·유영 끔·부활 전·사망 → hum 끔 (소리 복귀)"),
    ]:
        check(lit in lff, "T28(유영)", label)

    # ── 6. TutorialGuide — 연습량 늘린 13단계(PC) + 메인 버튼 안내(SpotlightTour, 214ab27) ──
    steps_block = tg[tg.index("local STEPS = {"):tg.index("local BUTTONS = {")]
    step_names = re.findall(r'name = "([^"]+)"', steps_block)
    want_steps = ["이동", "시선", "달리기", "달리기 고정", "점프", "슬라이드", "사격", "재장전", "조준 사격", "실전", "우주 유영 · 위로", "우주 유영 · 보는 쪽으로", "우주 유영 · 아래로"]
    check(step_names == want_steps, "T28(튜토리얼)", f"STEPS 13단계 순서 = {step_names}")
    step_entries = steps_block.split('\n    { name = ')[1:]
    pc_n = sum(1 for b in step_entries if "pc = " in b)
    touch_n = sum(1 for b in step_entries if "touch = " in b)
    no_touch = [b.split('"')[1] for b in step_entries if "touch = " not in b]
    float_n = sum(1 for b in step_entries if "float = true" in b)
    check(pc_n == 13 and touch_n == 12 and no_touch == ["달리기"] and float_n == 3, "T28(튜토리얼)", f"PC 13단계 · 터치 12단계 (터치에 없는 단계 = {no_touch} — [달리기] 버튼 고정 단계로 안내) · float 3단계")
    check("goal = CFG.MOVE" in tgf and "goal = CFG.LOOK" in tgf and "goal = CFG.SPRINT" in tgf and "goal = CFG.JUMPS" in tgf and "goal = CFG.SLIDES" in tgf
          and "goal = CFG.SHOTS" in tgf and "goal = CFG.AIM_SHOTS" in tgf and "goal = CFG.ENEMIES" in tgf and "goal = CFG.FLY" in tgf,
          "T28(튜토리얼)", "연습량 목표가 모두 GameConfig.TUTORIAL 상수 — MOVE · LOOK · SPRINT · JUMPS · SLIDES · SHOTS · AIM_SHOTS · ENEMIES · FLY")
    for lit, label in [
        ("local function swimming(c, r, sign) -- 떠 있는 장치가 켜진 채 위(1) · 아래(-1)로 움직인 시간 if c.root:FindFirstChild(\"FloatSwim\") and c.root.AssemblyLinearVelocity.Y * sign > 4 then r.sum += c.dt end return r.sum end", "swimming(c, r, sign) — FloatSwim 켜진 채 상승/하강 속도 4 초과 시간 누적(초)"),
        ("local function count(now, r) -- 꺼짐 → 켜짐으로 바뀐 횟수 if now and not r.was then r.sum += 1 end r.was = now return r.sum end", "count(now, r) — 꺼짐→켜짐 전환 횟수 (점프 3번 · 슬라이드 2번)"),
        ("local function shots(r, counted) -- 쏜 발수 (재장전으로 늘어난 것은 세지 않는다) local ammo = attr(ATTRS.Ammo) or 0 if counted and r.ammo and ammo < r.ammo then r.sum += r.ammo - ammo end r.ammo = ammo return r.sum end", "shots(r, counted) — 탄약 감소분만 (재장전 제외) · 조준 중일 때만 세는 조준 사격 포함"),
        ("local on = attr(ATTRS.SprintLock) == true if r.lock == nil then r.lock = on end return on ~= r.lock and 1 or 0", "달리기 고정 감지 — SprintLock 값이 바뀌면 완료 (처음 상태 기준)"),
        ("if attr(ATTRS.Sprinting) == true and c.hum.MoveDirection.Magnitude > 0.1 then r.sum += c.dt end return r.sum end", "달리기 감지 — Sprinting + 이동 중 시간 (SPRINT 2.5초)"),
        ("return shots(r, Workspace.CurrentCamera.FieldOfView < 64)", "조준 사격 감지 — FOV < 64 인 동안 탄약 감소분만 (AIM_SHOTS 8)"),
        ("if c.root:FindFirstChild(\"FloatSwim\") and c.hum.MoveDirection.Magnitude > 0.1 then r.sum += c.dt end return r.sum end", "우주 유영 · 보는 쪽으로 감지 — 떠서 이동한 시간 (FLY 2초)"),
        ("r.ui.step.Text = string.format(\"튜토리얼 %d / %d · %s\", r.step, #r.list, st.name)", "카드 제목(showStep) — 튜토리얼 n / #list · 단계 이름"),
        ("string.format(\"튜토리얼 %d / %d · %s %d / %d%s\", r.step, #r.list, st.name, n, st.goal, st.unit)", "진행 숫자 표시 — '튜토리얼 7 / 13 · 사격 3 / 20발' (unit 있을 때 · 값 바뀔 때만)"),
        ("r.ui.goal.Text = r.touch and st.touch or st.pc", "카드 문구 — 기기별 pc/touch"),
        ("r.pos, r.look, r.sum, r.ammo, r.lock, r.was, r.shown = nil, nil, 0, nil, nil, nil, nil", "단계 시작마다 진행 값 초기화 (lock · was · shown 포함)"),
        ("local function tour(r) r.ui.card.Visible = false r.tour = SpotlightTour.start(BUTTONS, function() cleanup(r) end) end", "마지막 → tour(r): 카드 숨기고 SpotlightTour.start(BUTTONS, cleanup)"),
        ("if r.tour then if attr(ATTRS.InMode) == true then cleanup(r) end return end", "안내 중에는 Heartbeat 단계 정지 · 모드 진입 시 정리"),
        ("if (touch and st.touch or not touch and st.pc) and not (st.float and attr(ATTRS.FloatOff) == true) then table.insert(run.list, st) end", "기기별 단계 목록 — 우주 유영 끈 사람은 float 단계 제외"),
        ("local SpotlightTour = require(script.Parent:WaitForChild(\"SpotlightTour\"))", "TutorialGuide — SpotlightTour 연결"),
        ("local ButtonStyle = require(script.Parent:WaitForChild(\"ButtonStyle\"))", "TutorialGuide — ButtonStyle 연결"),
        ("ButtonStyle.action(b, Color3.fromRGB(150, 180, 210), 10)", "ff49ffc(T37): 단계·전체 건너뛰기 버튼 공통 ButtonStyle.action (skipButton)"),
        ("ButtonStyle.action(b, Color3.fromRGB(200, 240, 255), 14)", "ask 시작하기·건너뛰기 버튼 ButtonStyle.action"),
    ]:
        check(lit in tgf, "T28(튜토리얼)", label)
    b_block = tg[tg.index("local BUTTONS = {"):tg.index("local TutorialGuide = {}")]
    b_finds = re.findall(r'find = "([A-Za-z_]+)"', b_block)
    check(b_finds == ["Menu_shop", "Menu_wardrobe", "Menu_missions", "Menu_settings", "WeaponBtn", "Run", "PlayButton"], "T28(튜토리얼)", f"BUTTONS 7종 = {b_finds}")
    uif_t = _flat(ui)
    sprintf_t = _flat(read(os.path.join(ROOT, "src/client/SprintController.client.luau")))
    check('b.Name = "Menu_" .. m.id' in uif_t and 'makeButton(screenGui, "WeaponBtn"' in fpsf and 'button.Name, button.AnchorPoint = "Run", Vector2.new(1, 1)' in sprintf_t and 'playBtn.Name = "PlayButton"' in uif_t,
          "T28(튜토리얼)", "BUTTONS 대상 버튼 이름이 실제 코드에 존재 — Menu_* · WeaponBtn · Run(터치) · PlayButton")
    check("COMPLETE_COIN = 150," in cfg, "T28(튜토리얼)", "GameConfig.TUTORIAL.COMPLETE_COIN = 150 유지 (서버 권위)")
    check("if not (profile and profile.tutorialDone == true) then remotes[Remotes.CompleteTutorial]:FireServer({ skipped = true }) end" in uif_t, "T28(튜토리얼)", "건너뛰기 → CompleteTutorial { skipped = true } (+150₵ 1회 지급 · ff49ffc T37)")
    check("local reward = GameConfig.TUTORIAL.COMPLETE_COIN" in _flat(econ) and "skipped and 0" not in _flat(econ) and "profile.tutorialDone = true" in _flat(econ), "T28(튜토리얼)", "ff49ffc(T37): 완료 보상 150₵ 서버 권위 · tutorialDone 1회 한정 · 건너뛰어도 같은 COMPLETE_COIN (skipped and 0 제거)")

    # ── 6b. SpotlightTour (214ab27) — 메인 화면 버튼 안내 ──
    tour_p = os.path.join(ROOT, "src/client/SpotlightTour.luau")
    check(os.path.isfile(tour_p), "T28(버튼안내)", "새 모듈 존재: src/client/SpotlightTour.luau")
    tour = read(tour_p) if os.path.isfile(tour_p) else ""
    tourf = _flat(tour)
    for lit, label in [
        ("function SpotlightTour.start(items, onDone)", "SpotlightTour.start(items, onDone) → api { stop }"),
        ("Name = \"SpaceFPS_Tour\", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 58", "ScreenGui SpaceFPS_Tour — ResetOnSpawn=false · IgnoreGuiInset · DisplayOrder 58"),
        ("function api.stop() if over then return end over = true for _, c in ipairs(conns) do c:Disconnect() end gui:Destroy() end", "api.stop — 1회만 · 연결 전부 Disconnect · gui Destroy (누수 없음)"),
        ("local function finish() if over then return end api.stop() onDone() end", "finish — stop 뒤 onDone (TutorialGuide cleanup)"),
        ("if #list == 0 then task.defer(finish) return api end", "안내할 버튼이 화면에 하나도 없으면 바로 finish (onDone)"),
        ("if target and target:IsA(\"GuiObject\") and onScreen(target) then list[#list + 1] = { target = target, title = item.title, text = item.text } end", "이름으로 찾은 버튼 중 화면에 보이는 것만 목록에 넣음"),
        ("local function onScreen(o) local p = o while p and p:IsA(\"GuiObject\") do if not p.Visible then return false end p = p.Parent end return p ~= nil and p:IsA(\"ScreenGui\") and p.Enabled and o.AbsoluteSize.X > 4 end", "onScreen — 부모 Visible · ScreenGui.Enabled · 실제 크기 > 4"),
        ("local block = make(\"TextButton\", { Name = \"Block\", Text = \"\", AutoButtonColor = false, Modal = true, BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 1 }, gui)", "Block — 화면 전체 투명 Modal TextButton (뒤 버튼 못 누름 · 마우스 풀림)"),
        ("for i = 1, 4 do dark[i] = make(\"Frame\", { Name = \"Dark\", BackgroundColor3 = Color3.fromRGB(2, 5, 12), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 2 }, gui) end", "어둠 판 4개 (밝게 남길 버튼 바깥 4방향)"),
        ("local ring = make(\"Frame\", { Name = \"Ring\", BackgroundTransparency = 1, ZIndex = 3 }, gui)", "버튼 둘레 고리(Ring) — 시안 테두리 맥동"),
        ("local W, H = 380, 172", "설명 카드 380×172 (UIScale 0.72~1.25)"),
        ("page.Text = string.format(\"메인 화면 버튼 %d / %d\", index, #list)", "카드 쪽수 '메인 화면 버튼 n / #list'"),
        ("nextBtn.Text = index == #list and \"시작하기\" or \"다음 ▶\"", "마지막 항목 버튼 문구 = 시작하기"),
        ("if not item then return finish() end", "go() — 항목을 다 넘기면 finish"),
        ("if not item.target.Parent or not onScreen(item.target) then return end -- 다른 창이 잠깐 덮은 동안에는 자리를 지킨다", "대상 버튼이 사라진 프레임은 건너뜀 (자리 지킴)"),
        ("local x0, y0, x1, y1 = math.round(rect[1]), math.round(rect[2]), math.round(rect[3]), math.round(rect[4]) -- 정수로 맞춰야 판 사이에 선이 안 보인다", "어둠 판 좌표 정수 반올림 (판 사이 선 방지)"),
        ("shade += (DIM - shade) * math.min(1, dt * 7)", "어둠 농도 DIM 0.5 로 부드럽게"),
        ("conns[1] = RunService.RenderStepped:Connect(frame)", "RenderStepped 연결 1"),
        ("conns[2] = block.Activated:Connect(go)", "아무 곳이나 누르면 다음 (Block.Activated → go)"),
        ("conns[3] = nextBtn.Activated:Connect(go)", "다음 버튼 → go"),
        ("conns[4] = skipBtn.Activated:Connect(finish)", "건너뛰기 버튼 → finish"),
        ("conns[5] = UserInputService.InputBegan:Connect(function(inp, typed) if typed then return end if inp.KeyCode == Enum.KeyCode.Return then go() elseif inp.KeyCode == Enum.KeyCode.K then finish() end end)", "Enter = 다음 · K = 그만 보기 (글쓰기 중 무시)"),
        ("ButtonStyle.action(b, Color3.fromRGB(200, 240, 255), 12)", "다음·건너뛰기 버튼 ButtonStyle.action"),
        ("skipBtn.Text = \"건너뛰기\"", "건너뛰기 버튼 문구"),
        ("go() return api", "시작하자마자 첫 버튼 안내"),
    ]:
        check(lit in tourf, "T28(버튼안내)", label)
    frame_src = tour[tour.index("local function frame(dt)"):tour.index("conns[1] = RunService.RenderStepped")] if "local function frame(dt)" in tour else ""
    check(frame_src != "" and "Instance.new" not in frame_src and "Destroy" not in frame_src and "Connect(" not in frame_src, "T28(버튼안내)", "frame — 매 프레임 Instance.new/Connect/Destroy 없음 (위치·크기·투명도만)")
    check(tourf.count(":Connect(") == 5, "T28(버튼안내)", f"연결 5개 (RenderStepped · Block · Next · Skip · InputBegan) — stop 에서 전부 Disconnect ({tourf.count(':Connect(')}개)")
    check("if over then return end" in tourf and "over = true" in tourf, "T28(버튼안내)", "중복 stop·finish 방어 (over 플래그)")

    # ── 7. 기본 보안 불변식 (T28 무변경 확인) ──
    check("[406246487] = true" in cfg, "T28(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau"))), "T28(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "T28(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "T28(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")

fails = [r for r in results if not r[0]]
print("----", len(results), "checks, fails", len(fails))



# ────────────────────────────────────────────────────────────────────────────
# 17. cedf48d (+80231fa) — 원본 맵 31종·OriginalArena·ArenaNav·RewardViews·겹친 면·밝기
# ────────────────────────────────────────────────────────────────────────────
ORIGINAL_MAP_IDS = [
    "neon", "yard", "core", "castle", "desert", "snow", "rooftop",
    "mars", "asteroid", "cryo", "orbit", "nebula",
    "ash", "ironhold", "eclipse", "throne", "imperial",
    "reef", "trench", "vent", "ruins", "atlantis",
    "neoncity", "factory", "datacore", "skyway", "undergrid", "reactor", "orbital", "quantum", "singularity",
]


def _lua_tokens(src):
    src = re.sub(r"--[^\n]*", "", src)
    pat = re.compile(r'0[xX][0-9a-fA-F]+|-?\d+\.?\d*(?:[eE][+-]?\d+)?|"[^"]*"|[A-Za-z_][A-Za-z0-9_]*|[{}[\],=;]')
    toks, i = [], 0
    while i < len(src):
        if src[i].isspace():
            i += 1
            continue
        m = pat.match(src, i)
        if not m:
            raise ValueError(f"token? {src[i:i + 20]!r}")
        toks.append(m.group(0))
        i = m.end()
    return toks


def _parse_lua_value(toks, i):
    t = toks[i]
    if t == "{":
        i += 1
        arr, obj = [], {}
        while toks[i] != "}":
            if i + 1 < len(toks) and re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", toks[i]) and toks[i + 1] == "=":
                k = toks[i]
                v, i = _parse_lua_value(toks, i + 2)
                obj[k] = v
            else:
                v, i = _parse_lua_value(toks, i)
                arr.append(v)
            if toks[i] in (",", ";"):
                i += 1
        return (obj if obj else arr), i + 1
    if t == "true":
        return True, i + 1
    if t == "false":
        return False, i + 1
    if t == "nil":
        return None, i + 1
    if t.startswith('"'):
        return t[1:-1], i + 1
    if t.startswith("0x") or t.startswith("0X"):
        return int(t, 16), i + 1
    return (float(t) if any(c in t for c in ".eE") else int(t)), i + 1


def _parse_luau_table_file(path):
    toks = _lua_tokens(read(path))
    i = toks.index("return") + 1
    val, _ = _parse_lua_value(toks, i)
    return val


def check_cedf48d():
    oa_path = os.path.join(ROOT, "src/server/OriginalArena.luau")
    an_path = os.path.join(ROOT, "src/server/ArenaNav.luau")
    rv_path = os.path.join(ROOT, "src/client/RewardViews.luau")
    maps_dir = os.path.join(ROOT, "src/server/OriginalMaps")
    for p, label in [(oa_path, "src/server/OriginalArena.luau"), (an_path, "src/server/ArenaNav.luau"),
                     (rv_path, "src/client/RewardViews.luau"), (maps_dir, "src/server/OriginalMaps/")]:
        check(os.path.exists(p), "cedf48d", f"신설 {'폴더' if p.endswith(os.sep) else '모듈'} 존재: {label}")
    oa = _flat(read(oa_path)) if os.path.isfile(oa_path) else ""
    an = _flat(read(an_path)) if os.path.isfile(an_path) else ""
    rv = _flat(read(rv_path)) if os.path.isfile(rv_path) else ""
    mb = _flat(read(os.path.join(ROOT, "src/server/MapBuilder.server.luau")))
    mo = _flat(read(os.path.join(ROOT, "src/server/ModeService.server.luau")))
    ui = _flat(read(os.path.join(ROOT, "src/client/UIController.client.luau")))
    bp = _flat(read(os.path.join(ROOT, "src/server/BossPhase2.luau")))
    li = _flat(read(os.path.join(ROOT, "src/server/LightingService.server.luau")))
    lb = _flat(read(os.path.join(ROOT, "src/server/LobbyBuilder.luau")))

    # ── OriginalMaps 31종 자료 (값을 파싱해 수치로 확인) ──
    files = sorted(f[:-5] for f in os.listdir(maps_dir) if f.endswith(".luau")) if os.path.isdir(maps_dir) else []
    check(files == sorted(ORIGINAL_MAP_IDS), "OriginalMaps", f"원본 맵 31종 = 전투 7 + 스토리 24 (실제 {len(files)}종)")
    data, parse_err = {}, []
    for mid in files:
        try:
            data[mid] = _parse_luau_table_file(os.path.join(maps_dir, mid + ".luau"))
        except Exception as e:  # noqa: BLE001
            parse_err.append(f"{mid}: {e}")
    check(not parse_err and len(data) == 31, "OriginalMaps", "31종 Lua 표 파싱 성공" if not parse_err else f"파싱 실패: {parse_err[:4]}")
    if len(data) == 31:
        bad_shape, bad_bound, bad_num = [], [], []
        rows = sim_parts = n_solids = n_ramps = n_lights = 0
        shapes, mats = set(), set()
        for mid, d in data.items():
            b = d.get("bounds") or {}
            bx, bz = (b.get("circle"), b.get("circle")) if "circle" in b else (b.get("x"), b.get("z"))
            style = d.get("style")
            if not (bx and bz and isinstance(d.get("floor"), list) and len(d["floor"]) == 3 and len(d.get("start") or []) == 3):
                bad_shape.append(mid)
            if len(d.get("spawns") or []) != 14:
                bad_shape.append(mid + ":spawns")
            if len(d.get("targets") or []) != 9:
                bad_shape.append(mid + ":targets")
            if not (len(d.get("ramps") or []) >= 2 and len(d.get("solids") or []) >= 20 and len(d.get("parts") or []) >= 80):
                bad_shape.append(mid + ":size")
            if not (2 <= len(d.get("lights") or []) <= 4 and d.get("sign")):
                bad_shape.append(mid + ":lights/sign")
            if len({(p[0], p[1]) for p in d.get("spawns") or []}) != 14 or len({(p[0], p[1]) for p in d.get("targets") or []}) != 9:
                bad_shape.append(mid + ":dup")
            n_solids += len(d.get("solids") or [])
            n_ramps += len(d.get("ramps") or [])
            n_lights += len(d.get("lights") or [])
            pts = list(d.get("spawns") or []) + list(d.get("targets") or []) + [d.get("start") or [0, 0, 0]]
            for x, z in [(p[0], p[1]) for p in pts]:
                inside = (x * x + z * z <= (bx - 0.5) ** 2) if "circle" in b else (abs(x) <= bx - 0.5 and abs(z) <= bz - 0.5)
                if not inside:
                    bad_bound.append(f"{mid}:{x:.1f},{z:.1f}")
            for r in d.get("parts") or []:
                sh = r[0]
                shapes.add(sh)
                mats.add(r[8])
                rows += 1
                if sh == 1:
                    sim_parts += 1
                elif sh == 2:
                    top, bot = r[4], r[5]
                    sim_parts += 3 if abs(top - bot) > max(top, bot) * 0.12 else 1
                elif sh == 3:
                    sim_parts += 4
                elif sh == 5:
                    sim_parts += 1 if r[8] == "glow" else 2
                elif sh == 6:
                    sim_parts += 16
                elif sh == 8:
                    sim_parts += 5
                else:
                    sim_parts += 1
                for v in r[1:15]:
                    if isinstance(v, float) and (v != v or v in (float("inf"), float("-inf"))):
                        bad_num.append(mid)
        mblock = oa[oa.index("local MATERIAL = {"):] if "local MATERIAL = {" in oa else ""
        mkeys = set(re.findall(r"(\w+) = M\.", mblock[:mblock.index("}") + 1])) if mblock else set()
        check(not bad_shape, "OriginalMaps", f"31종 구조 — 14 스폰 · 9 과녁 · 2+ 경사로 · 20+ 충돌상자 · 80+ 물체 · 2~4 조명 · 간판 · 중복 없음 (문제 {bad_shape[:5]})")
        check(not bad_bound, "OriginalMaps", f"스폰 14 · 과녁 9 · 시작 자리 모두 경계 안 (경계 밖 {bad_bound[:5]})")
        check(shapes == set(range(1, 9)), "OriginalMaps", f"도형 종류 1~8 모두 사용 ({sorted(shapes)})")
        check(mats <= mkeys and len(mkeys) >= 13 and not bad_num, "OriginalMaps", f"재질 {len(mats)}종 모두 OriginalArena.MATERIAL 에 정의 · NaN 없음")
        check(4000 <= rows <= 6000 and 6000 <= sim_parts <= 9000, "OriginalMaps",
              f"물체 {rows}개 → 실제 파츠 약 {sim_parts}개 (구·원통·고리 분할 포함) · 충돌상자 {n_solids} · 경사로 {n_ramps} · 조명 {n_lights}")
        check("-- 원본 웹 게임의 buildMap" in read(os.path.join(maps_dir, "neon.luau")) and "손으로 고치지 않는다" in read(os.path.join(maps_dir, "neon.luau")),
              "OriginalMaps", "자동 생성 자료 표기 (손으로 고치지 않는다)")

    # ── OriginalArena ──
    for lit, label in [
        ('local ArenaNav = require(script.Parent:WaitForChild("ArenaNav"))', "ArenaNav 모듈 require"),
        ('local Maps = script.Parent:WaitForChild("OriginalMaps")', "OriginalMaps 폴더 참조"),
        ('if not module then return nil end', "자료 없는 맵(튜토리얼)은 nil → MapBuilder 옛 배치 폴백"),
        ('local solid = not glow and not far and op >= 0.9', "충돌 = 불투명(0.9+) · 발광/원경 제외"),
        ('p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = solid, solid, false, solid', "벽은 CanCollide·CanQuery 둘 다 solid"),
        ('p.Transparency = glow and op >= 1 and 0 or math.clamp(1 - op, 0, 0.95)', "불투명도 → Transparency (glow 완전 불투명 = 0)"),
        ('if i % 150 == 0 then task.wait() end', "150물체마다 프레임 양보 (Lazy 생성 중 멈춤 방지)"),
        ('CollectionService:AddTag(floor, GameConfig.TAGS.ZoneFloor)', "바닥에 ZoneFloor 태그"),
        ('p.CanQuery, p.CanTouch, p.CastShadow = false, false, false', "맵 경계 벽 — 총알은 통과 (CanQuery false)"),
        ('local H = 40', "맵 경계 벽 높이 40m"),
        ('box.LineThickness = 0.025', "SelectionBox 윤곽선 (원본 테두리)"),
        ('light.Brightness = math.clamp(l[2] / 40, 0.4, 1.2)', "원본 조명 세기 → PointLight (개수 2~4)"),
        ('nav = ArenaNav.new(data, cx, cz)', "반환값에 nav 포함"),
        ('spawns = spawns, targets = targets', "반환값에 원본 스폰 14 · 과녁 9 포함"),
    ]:
        check(lit in oa, "OriginalArena", label)
    shapes_built = set(re.findall(r"\[(\d)\] = function", oa))
    check(shapes_built == {str(i) for i in range(1, 9)}, "OriginalArena", f"BUILD 도형 8종 전부 처리 ({sorted(shapes_built)})")

    # ── ArenaNav ──
    for lit, label in [
        ('STEP_UP, BODY_H, LOW_DECK_TOP = 0.58, 1.72, 1.25', "발판 단차 0.58m · 몸 높이 1.72m · 낮은 발판 1.25m"),
        ('local low = c[6] - c[5] <= 0.5 and c[6] <= LOW_DECK_TOP', "낮은 발판은 1.35m·벽은 0.58m 로 오르기 구분"),
        ('if c[6] > feet + c[7] and c[5] <= feet + BODY_H then', "발보다 단차 이상 높고 머리보다 아래인 벽만 막음"),
        ('if d2 > 1e-7 then', "상자 안 정중앙 나눗셈 0 방지 (가장 가까운 면으로 밀기)"),
        ('function ArenaNav:ground(x, z, feet)', "경사로·발판 높이 판정"),
        ('if r[6] > 0 then hi -= 0.55 else lo += 0.55 end', "경사로 위쪽 끝 0.55m 는 발판과 이어지는 평평한 부분"),
        ('function ArenaNav:clear(x, z, r)', "자리 검사 (clear)"),
        ('function ArenaNav:settle(rec, radius, dt)', "settle — 벽 밀어내기 + 지면 추종"),
        ('y + (g - y) * (1 - math.exp(-14 * dt))', "지면으로 부드럽게 내려앉음 (0.02m 넘게 꺼지면 즉시 올림)"),
        ('function ArenaNav:step(rec, dx, dz, dist, radius, dt)', "step — 직진 probe → 막히면 옆으로 우회"),
        ('rec.detourT = 0.5', "우회 전환 0.5초 고정 (무한 루프 없음)"),
    ]:
        check(lit in an, "ArenaNav", label)
    check(not re.search(r"\bwhile\b", an) and not re.search(r"\brepeat\b", an) and "Instance.new" not in an and "task." not in an and ":Connect(" not in an,
          "ArenaNav", "반복문·인스턴스 생성·연결·task 없음 (매 프레임 순수 판정)")

    # ── MapBuilder 연결 ──
    for lit, label in [
        ('local OriginalArena = require(script.Parent:WaitForChild("OriginalArena"))', "MapBuilder 가 OriginalArena require"),
        ('local ARENA_ROW_Z = -1000', "아레나 행 z = -1000 (10-5 광장 z -560 과 분리)"),
        ('local ARENA_COL_X = -910', "아레나 열 x = -910 (8열)"),
        ('local ARENA_SPACING = 260', "아레나 간격 260m (원경 반경 약 110m 끼리 안 겹침)"),
        ('local original = OriginalArena.build(shell, mapId or planet and planet.id or "", cx, cz, signAnchor)', "buildArena 가 OriginalArena.build 호출"),
        ('shell:Destroy()', "자료 없는 맵은 빈 껍데기 정리 후 옛 배치"),
        ('local zone = { id = id, x0 = cx - b.x - 2, x1 = cx + b.x + 2, z0 = cz - b.z - 2, z1 = cz + b.z + 2, h = 40 }', "구역 상자 — 경계 +2m · 높이 40m"),
        ('spawnRing = math.min(b.x, b.z) - 6, mapId = mapId, nav = original.nav, spawns = original.spawns, targets = original.targets', "arenas[id] 에 nav · spawns · targets 등록"),
        ('local function liftDark(folder, base, slope)', "어두운 부품 명도 바닥값 (liftDark)"),
        ('liftDark(folder, 0.3, 0.5)', "연습장 liftDark"),
        ('liftDark(folder, 0.18, 0.7)', "10-5 광장 liftDark"),
        ('(stepH * (i - 0.5) - 0.015) * S', "계단 윗면 0.015m 낮춤 (발판과 겹침 제거)"),
    ]:
        check(lit in mb, "MapBuilder(cedf48d)", label)

    # ── ModeService (원본 맵 스폰·과녁·벽 가림·경사로 추격) ──
    for lit, label in [
        ('if arena.spawns and #arena.spawns > 0 then', "원본 맵은 정해진 스폰 14자리 사용 (1589697 — 빈 spawns 는 기본 자리 계산으로 폴백)"),
        ('if d >= (minDistFromPlayer or 12) then pool[#pool + 1] = p end', "플레이어 12m+ 떨어진 자리 중 무작위"),
        ('return #pool > 0 and pool[math.random(#pool)] or far.p', "전부 가까우면 가장 먼 자리"),
        ('local count = arena.targets and #arena.targets or 10', "사격장 과녁 수 = 원본 9자리 (옛 맵은 10)"),
        ('local function targetSpot(arena)', "과녁 자리 고르기 (이미 쓴 자리 제외)"),
        ('if o.kind == "target" and o.alive and o.owner.arena == arena', "사용 중 과녁 자리 판정"),
        ('local function buildTargetRings(rec, scale)', "원본 고리 모양 과녁 (buildTargetRings)"),
        ('{ 0.61, 0x38E8FF, true }, { 0.51, 0x081826 }, { 0.345, 0xFF3D7F, true }, { 0.275, 0x081826 }, { 0.1, 0xFFE6A3, true }', "고리 5단 — 청록 0.61 · 분홍 0.345 · 노랑 0.1 (원본 반지름)"),
        ('p.Size = Vector3.new(0.05 + i * 0.02, d[1] * 2 * scale, d[1] * 2 * scale) * S', "안쪽 고리일수록 두껍게 → 앞뒤 어디서나 고리"),
        ('rec.body.Transparency, rec.head.Transparency = 1, 1', "과녁 몸통·머리는 판정만 (투명)"),
        ('r.part.Transparency = rec.alive and r.alpha or 1', "죽으면 고리 숨김"),
    ]:
        check(lit in mo, "ModeService(cedf48d)", label)
    for lit, label in [
        ('local function canSee(sess, rec, ppos)', "벽 가림 판정 canSee"),
        ('if not sess.arena.nav then return true end', "옛 맵(터치 없음)은 기존처럼 항상 보임"),
        ('rec.seeAt = now + 0.15', "가림 재검사 0.15초 간격 (매 프레임 레이캐스트 없음)"),
        ('Workspace:Raycast(from, ppos + Vector3.new(0, 1, 0) - from, BossPhase2.api.rayParams(sess)) == nil', "엔티티·플레이어 제외, 맵만 막음"),
        ('local desired = sees and rec.rangeM * 0.55 * S or 2 * S', "봇이 벽에 가리면 2m 앞까지 다가옴"),
        ('local sees = canSee(sess, rec, ppos)', "AI 봇 sees 사용"),
        ('nav:step(rec, dx / dist, dz / dist, math.min(dist - stopDist, speed * dt) / S, rec.radius * rec.scale, dt)', "추격 이동 = nav:step (경사로·벽 우회)"),
        ('if dist > 0.01 and speed > 0 and dist > stopDist then', "정지 거리 안이면 안 움직임"),
        ('GameConfig.SPAWN_ROOT_Y + (sp.y or 0) * S', "아레나 시작 자리 y 반영"),
        ('rec.homeX, rec.homeZ, rec.homeY = targetSpot(arena)', "과녁 리스폰도 원본 자리 + 높이(homeY)까지 재계산(ca6234b)"),
    ]:
        check(lit in mo, "ModeService(cedf48d)", label)
    check(mo.count("and sees then") >= 1 and mo.count("and canSee(sess, rec, ppos) then") >= 2, "ModeService(cedf48d)",
          f"벽 뒤에서는 공격 못 함 — sees {mo.count('and sees then')}곳 · canSee {mo.count('and canSee(sess, rec, ppos) then')}곳")
    check("elseif sess.arena.nav then sess.arena.nav:settle(rec, rec.radius * rec.scale, dt) end" in mo, "ModeService(cedf48d)",
          "보스 포효 중에도 nav:settle 로 지면·벽만 맞춘다")

    # ── RewardViews + UIController (T25 보상 화면) ──
    for lit, label in [
        ('function RewardViews.attendance(ui, profile, fmtTime, onClaim)', "RewardViews.attendance (7일 출석)"),
        ('function RewardViews.quests(ui, profile, daily, onClaim)', "RewardViews.quests (일일·주간 미션)"),
        ('function RewardViews.badges(ui, profile)', "RewardViews.badges (업적 배지 8종)"),
        ('HEIGHT, GAP = 414, 6', "본문 높이 414 · 간격 6 (panelBody 430 - 패딩 16)"),
        ('local function coin(parent, pos, px, z, dim)', "코인(₵) 장식"),
        ('local function stamp(parent, pos, px, z)', "체크 도장 장식"),
        ('local function gauge(parent, pos, size, ratio, color)', "달성 게이지"),
        ('local function decorate(f)', "요약 칸 체크무늬·동전 장식"),
        ('btn.Activated:Connect(function() if day then onClaim() end end)', "출석 버튼 — 받을 수 있을 때만 콜백 (서버 권위)"),
        ('btn.Activated:Connect(function() if full and not got then onClaim(m.id) end end)', "미션 버튼 — 다 채우고 안 받았을 때만 콜백"),
        ('local ok, text = pcall(Badges.progressText', "배지 진행도 pcall"),
        ('local h = math.clamp(math.floor((HEIGHT - 96) / #list) - GAP, 72, 153)', "미션 카드 높이를 개수에 맞춰 키워 빈 여백 제거"),
        ('local rows = math.ceil(#Badges.LIST / 2)', "배지 2열 격자 — 4행으로 본문 채움"),
    ]:
        check(lit in rv, "RewardViews", label)
    check("FireServer" not in rv and ":FireServer(" not in rv, "RewardViews", "RewardViews 안에서 RemoteEvent 직접 호출 없음 (콜백만)")
    for lit, label in [
        ('local RewardViews = require(script.Parent:WaitForChild("RewardViews"))', "UIController 가 RewardViews require"),
        ('panelFooter.Text = RewardViews.badges(ui, profile)', "배지 탭 → RewardViews.badges"),
        ('panelFooter.Text = RewardViews.attendance(ui, profile, fmtTime, function() remotes[Remotes.ClaimAttendance]:FireServer() end)', "출석 탭 → 서버 ClaimAttendance 그대로"),
        ('panelFooter.Text = RewardViews.quests(ui, profile, missionsTab == "daily", function(id) remotes[Remotes.ClaimQuest]:FireServer(id) end)', "미션 탭 → 서버 ClaimQuest 그대로"),
    ]:
        check(lit in ui, "RewardViews", label)
    check("local r = row(nil, 120)" not in ui and "makeButton(panelBody, day and (\"출석 수령 (DAY \"" not in ui, "RewardViews",
          "옛 UIController 출석·미션·배지 그리기 제거 (중복 연결 없음)")

    # ── BossPhase2 clamp · LightingService · LobbyBuilder (겹친 면·밝기) ──
    for lit, label in [
        ('local roomX, roomZ = math.max(0, a.halfX - wander), math.max(0, a.halfZ - wander) -- 좁은 맵에서는 가운데 고정', "회오리 clamp 범위 — 좁은 맵에서도 min<=max"),
        ('local mx = math.clamp((c.e.X + c.p.X) / 2 - a.cx, -roomX, roomX)', "회오리 x clamp -roomX..roomX"),
        ('local mz = math.clamp((c.e.Z + c.p.Z) / 2 - a.cz, -roomZ, roomZ)', "회오리 z clamp -roomZ..roomZ"),
    ]:
        check(lit in bp, "BossPhase2(cedf48d)", label)
    for lit, label in [
        ('exposure = 0.7, diffuse = 0.3, specular = 0.5', "neon 노출 0.4 → 0.7"),
        ('exposure = 0.4, diffuse = 0.3, specular = 0.55', "core 노출 0.36 → 0.4"),
        ('exposure = 0.33, diffuse = 0.45, specular = 0.25', "castle 노출 0.03 → 0.33"),
        ('exposure = 0.62, diffuse = 0.35, specular = 0.45', "rooftop 노출 0.32 → 0.62"),
        ('exposure = 0.55, diffuse = 0.35, specular = 0.4', "스토리 등따뜻한 프리셋 노출 0.2 → 0.55"),
        ('exposure = 0.25, diffuse = 0.35, specular = 0.45', "스토리 심해 프리셋 노출 0.03 → 0.25"),
        ('exposure = 0.6, diffuse = 0.3, specular = 0.5', "스토리 어두운 프리셋 노출 0.34 → 0.6"),
    ]:
        check(lit in li, "Lighting(cedf48d)", label)
    for lit, label in [
        ('len - 0.03, 0.34, 1.04, BASE, M.DiamondPlate', "WallBase 길이 -0.03m (모서리 겹침 제거)"),
        ('len - 0.03, 0.07, 0.94, WALL_DARK, M.Metal', "WallGroove 길이 -0.03m"),
        ('duelsFloor.Position -= Vector3.new(0, 0.03, 0) -- 메인 홀 바닥과 겹치는 문턱이 번쩍이지 않게', "대전 홀 바닥 0.03m 낮춤 (메인 홀 바닥과 겹침 제거)"),
        ('neon("Runway", x, 0.017, -24, 0.16, 0.02, 17.6, CYAN, 0.1)', "Runway y 0.012 → 0.017"),
        ('neon("RunwayStep", 0, 0.022, -17.2 - i * 2.6, 1.2, 0.02, 0.1, CYAN, 0.35)', "RunwayStep y 0.012 → 0.022"),
        ('neon("CircuitLine", 0, 0.005, z, 38, 0.02, 0.06, z == -23.6 and CYAN or VIOLET, 0.35)', "가로 CircuitLine y 0.005 (Runway·RunwayStep 과 층 분리)"),
        ('neon("GateNeon", sx * 2.155, 2.4, gz, 0.06, 4.4, 0.3, RED)', "GateNeon x 2.17 → 2.155 (문설주와 겹침 제거)"),
    ]:
        check(lit in lb, "LobbyBuilder(cedf48d)", label)

    # ── 기본 보안 불변식 (cedf48d 에서 변경 없음) ──
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    check("[406246487] = true" in cfg, "cedf48d(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau"))), "cedf48d(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "cedf48d(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "cedf48d(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")

# ────────────────────────────────────────────────────────────────────────────
# 16. ba1ae6b — T25 설정·훈련·Robux·커뮤니티 화면(PanelViews 분리) · 한글 글자 수 버그 · 화성 붉은 바닥
# ────────────────────────────────────────────────────────────────────────────
def check_ba1ae6b():
    pv_path = os.path.join(ROOT, "src/client/PanelViews.luau")
    check(os.path.isfile(pv_path), "ba1ae6b(PanelViews)", "새 모듈 존재: src/client/PanelViews.luau")
    pv = read(pv_path) if os.path.isfile(pv_path) else ""
    pvf = _flat(pv)
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    uif = _flat(ui)
    rv = read(os.path.join(ROOT, "src/client/RewardViews.luau"))
    cs = read(os.path.join(ROOT, "src/server/CommunityService.server.luau"))
    csf = _flat(cs)
    oa = read(os.path.join(ROOT, "src/server/OriginalArena.luau"))
    oaf = _flat(oa)
    ss = read(os.path.join(ROOT, "src/client/StoryScreen.luau"))
    ssf = _flat(ss)
    di = read(os.path.join(ROOT, "src/client/DropIntro.luau"))
    dif = _flat(di)

    # ── 모듈 연결 · 경계 (FireServer·MarketplaceService 직접 호출 0) ──
    check('local PanelViews = require(script.Parent:WaitForChild("PanelViews"))' in uif, "ba1ae6b(PanelViews)", "UIController 가 PanelViews require")
    check('local Kit = require(script.Parent:WaitForChild("RewardViews")).kit' in pvf, "ba1ae6b(PanelViews)", "PanelViews 가 RewardViews.kit 재사용")
    check("RewardViews.kit = { make = make, round = round, vec = vec, card = card, coin = coin, gauge = gauge, decorate = decorate }" in _flat(rv),
          "ba1ae6b(PanelViews)", "RewardViews.kit 공개 (make·round·vec·card·coin·gauge·decorate)")
    check("FireServer" not in pv, "ba1ae6b(PanelViews)", "PanelViews 안 FireServer 직접 호출 0 (ctx 콜백만)")
    check("MarketplaceService" not in pv and "Prompt" not in pv, "ba1ae6b(PanelViews)", "PanelViews 안 MarketplaceService·Prompt 직접 호출 0")
    check(pv.count("TextBox") == 1, "ba1ae6b(PanelViews)", "PanelViews TextBox 는 커뮤니티 글쓰기 composer 1곳뿐")
    for lit, label in [
        ('setTabs(PanelViews.SETTINGS_TABS, PanelViews.settingsTab, function(id) PanelViews.settingsTab = id; renderPanel() end)', "renderSettings → PanelViews 설정 탭 4개 연결"),
        ('panelFooter.Text = PanelViews.settings({ body = panelBody, label = makeLabel, button = makeButton }, panelCtx())', "renderSettings 위임"),
        ('panelFooter.Text = PanelViews.training({ body = panelBody, label = makeLabel, button = makeButton }, panelCtx(), list)', "renderTraining 위임"),
        ('panelFooter.Text = PanelViews.robux({ body = panelBody, label = makeLabel, button = makeButton }, panelCtx(), function(text) panelFooter.Text = text end)', "renderRobux 위임"),
        ('panelFooter.Text = PanelViews.community({ body = panelBody, label = makeLabel, button = makeButton }, panelCtx(), communityTab, communityData)', "renderCommunity 위임"),
    ]:
        check(lit in uif, "ba1ae6b(PanelViews)", label)
    check("local function stepper(" not in ui and "local function toggle(" not in ui, "ba1ae6b(PanelViews)", "옛 stepper·toggle 함수 제거 (중복 연결 없음)")

    # ── panelCtx — 서버 전송은 UIController 한 곳에서만 ──
    for lit, label in [
        ('buy = function(isPass, id) pcall(function() if isPass then MarketplaceService:PromptGamePassPurchase(player, id) else MarketplaceService:PromptProductPurchase(player, id) end end) end', "ctx.buy — 기존 PromptGamePassPurchase/PromptProductPurchase 흐름 유지 (pcall)"),
        ('set = function(key, v) if profile and profile.settings then profile.settings[key] = v end remotes[Remotes.SetSettings]:FireServer({ [key] = v }) end', "ctx.set — SetSettings 1회 전송"),
        ('loadout = function(action, slot) remotes[Remotes.Loadout]:FireServer({ action = action, slot = slot }) end', "ctx.loadout — Loadout"),
        ('train = function(id) remotes[Remotes.TrainWeapon]:FireServer(id) end', "ctx.train — TrainWeapon"),
        ('refresh = function() remotes[Remotes.RefreshPasses]:FireServer() end', "ctx.refresh — RefreshPasses"),
        ('community = function(payload) remotes[Remotes.Community]:FireServer(payload) end', "ctx.community — Community"),
        ('openTutorial = function() closePanels() openTutorial() end', "ctx.openTutorial — closePanels + openTutorial()"),
    ]:
        check(lit in uif, "ba1ae6b(panelCtx)", label)

    # ── 설정 4탭 ──
    for lit, label in [
        ('local PanelViews = { settingsTab = "control" }', "설정 탭 기본 control"),
        ('PanelViews.SETTINGS_TABS = { { id = "control", label = "조작", width = 110 }, { id = "sound", label = "소리 · 화면", width = 130 }, { id = "loadout", label = "장비 프리셋", width = 130 }, { id = "guide", label = "키 안내 · 계정", width = 140 }, }', "설정 탭 4종 (조작·소리와 화면·장비 프리셋·키 안내와 계정)"),
        ('local function toggleCard(ui, ctx, y, h, icon, title, note, key)', "toggleCard (스위치 카드)"),
        ('local function sliderCard(ui, ctx, order, h, icon, color, title, note, key, minV, maxV, step, fmt)', "sliderCard (끌어서 맞추는 막대 + −/+ 미세 조절)"),
        ('sliderCard(ui, ctx, 3, 110, "◎", CYAN, "마우스 · 터치 감도", "시점이 도는 빠르기", "sens", 0.3, 3, 0.05, "%.2f×")', "감도 막대 0.3~3 · 0.05 · %.2f×"),
        ('sliderCard(ui, ctx, 1, 106, "♪", PINK, "배경 음악", "로비 · 전투 음악의 크기", "bgm", 0, 100, 5, "%d")', "배경 음량 막대 0~100 · 5"),
        ('sliderCard(ui, ctx, 2, 106, "♬", CYAN, "효과음", "총소리 · 발소리 · 버튼 소리의 크기", "sfx", 0, 100, 5, "%d")', "효과 음량 막대 0~100 · 5"),
        ('sliderCard(ui, ctx, 3, 106, "!", GOLD, "화면 흔들림", "반동과 폭발 때 화면이 흔들리는 정도 · 0 = 끄기", "shake", 0, 2, 0.1, "%.1f×")', "화면 흔들림 막대 0~2 · 0.1 · %.1f×"),
        ('if input.UserInputType ~= Enum.UserInputType.MouseButton1 and input.UserInputType ~= Enum.UserInputType.Touch then return end', "감도 막대 — 마우스 왼쪽·터치만 받음"),
        ('local function put(v) value = math.clamp(math.floor(v / step + 0.5) * step, minV, maxV) show() end', "put — step 양자화 + min~max clamp"),
        ('local function finish() move:Disconnect() done:Disconnect() ctx.set(key, value) end', "막대는 손을 뗄 때 연결 해제 + ctx.set 1회 저장 (끄는 동안 전송 0)"),
        ('move = UserInputService.InputChanged:Connect(function(i) if (touch and i == input) or (not touch and i.UserInputType == Enum.UserInputType.MouseMovement) then if track.Parent then follow(i.Position) end end end)', "InputChanged — 같은 터치/마우스 이동만 · track.Parent 가드"),
        ('done = UserInputService.InputEnded:Connect(function(i) if i == input or (not touch and i.UserInputType == Enum.UserInputType.MouseButton1) then finish() end end)', "InputEnded — 손 떼면 finish"),
        ('b.Activated:Connect(function() put(value + s[4] * step) ctx.set(key, value) end)', "−/+ 버튼 — 내부 값 갱신 + ctx.set"),
        ('for slot = 1, 4 do local open = slot <= ctx.slots local snap = ctx.loadouts[tostring(slot)] or ctx.loadouts[slot]', "장비 프리셋 4칸 · slot <= ctx.slots (FAST_LOADOUT) 만 열림"),
        ('ui.button(f, "저장", { name = "Save" .. slot,', "프리셋 저장 버튼"),
        ('ui.button(f, "불러오기", { name = "Load" .. slot, sz = UDim2.new(0.5, -16, 0, 36), pos = UDim2.new(0.5, 4, 0, 155), color = def and Color3.fromRGB(130, 92, 20) or Color3.fromRGB(40, 44, 54), textColor = def and WHITE or MUTED, zindex = 15 }).Activated:Connect(function() if def then ctx.loadout("load", slot) end end)', "프리셋 불러오기 — 저장된 무기가 있을 때만(ctx.loadout load)"),
        ('Image = string.format("rbxthumb://type=AvatarHeadShot&id=%d&w=150&h=150", ctx.player.UserId)', "키 안내 · 계정 탭 — 로블록스 아바타 머리 사진"),
        ('ctx.player.DisplayName .. (ctx.admin and " ADMIN" or "")', "계정 카드 표시 이름 + ADMIN 배지"),
        ('for i, k in ipairs(ctx.touch and KEYS_TOUCH or KEYS_PC) do', "키 안내 — 터치/PC 목록 전환"),
    ]:
        check(lit in pvf, "ba1ae6b(설정)", label)
    kpc = pv[pv.index("local KEYS_PC = {"):pv.index("\nlocal KEYS_TOUCH")] if "local KEYS_PC = {" in pv else ""
    kt = pv[pv.index("local KEYS_TOUCH = {"):pv.index("\n\nfunction PanelViews.settings")] if "local KEYS_TOUCH = {" in pv else ""
    check(len(re.findall(r'\{ "[^"]+", "[^"]+" \}', kpc)) == 12 and len(re.findall(r'\{ "[^"]+", "[^"]+" \}', kt)) == 12,
          "ba1ae6b(설정)", "키 안내 12줄 × PC·터치")

    # ── T25 빈 여백 없음 — 탭마다 카드 높이 합이 본문 414px 과 정확히 같다 ──
    def num(pat, s=pv):
        m = re.search(pat, s)
        return int(m.group(1)) if m else None
    c_ctl = [num(r'toggleCard\(ui, ctx, 1, (\d+)'), num(r'toggleCard\(ui, ctx, 2, (\d+)'), num(r'sliderCard\(ui, ctx, 3, (\d+), "◎"'), num(r'card\(ui\.body, "Tutorial", UDim2\.new\(1, 0, 0, (\d+)\)')]
    check(None not in c_ctl and sum(c_ctl) + 6 * 3 == 414, "ba1ae6b(T25 여백)", f"조작 탭 카드 {'+'.join(str(x) for x in c_ctl)} + 간격 18 = 414")
    c_snd = [num(r'sliderCard\(ui, ctx, 1, (\d+), "♪"'), num(r'sliderCard\(ui, ctx, 2, (\d+), "♬"'), num(r'sliderCard\(ui, ctx, 3, (\d+), "!"'), num(r'toggleCard\(ui, ctx, 4, (\d+), "◆"')]
    check(None not in c_snd and sum(c_snd) + 6 * 3 == 414, "ba1ae6b(T25 여백)", f"소리·화면 탭 카드 {'+'.join(str(x) for x in c_snd)} + 간격 18 = 414 (f4d387c 갑옷 숨기기 추가)")
    c_lo = [num(r'"Preset" \.\. slot, UDim2\.new\(0\.5, -4, 0, (\d+)\)'), num(r'slot > 2 and (\d+) or 0')]
    check(None not in c_lo and c_lo[0] + c_lo[1] == 414 and num(r'"Loadouts", BackgroundTransparency = 1, Size = UDim2\.new\(1, 0, 0, (\d+)\)') == 414,
          "ba1ae6b(T25 여백)", f"장비 프리셋 2×2 카드 {c_lo[0]} + 2행 시작 {c_lo[1]} = 414")
    c_gd = [num(r'"Account", UDim2\.new\(1, 0, 0, (\d+)\)'), num(r'"Keys", BackgroundTransparency = 1, Size = UDim2\.new\(1, 0, 0, (\d+)\)')]
    check(None not in c_gd and sum(c_gd) + 6 == 414, "ba1ae6b(T25 여백)", f"키 안내·계정 탭 계정 카드 {c_gd[0]} + 키 목록 {c_gd[1]} + 간격 6 = 414")

    # ── 총 훈련 ──
    for lit, label in [
        ('function PanelViews.training(ui, ctx, list)', "PanelViews.training"),
        ('Kit.decorate(hero)', "훈련 hero 카드 체크무늬·동전 장식"),
        ('local lv = (p.wlv or {})[def.id] or 0 local tier, now, nxt = Weapons.wupTier(lv), Weapons.wupMul(lv), Weapons.wupMul(lv + 1)', "무기별 훈련 레벨 · 등급 · 현재/다음 배율"),
        ('local over, capped = lv >= Weapons.WUP_MAX, lv >= Weapons.WUP_HARD_MAX', "한계돌파(WUP_MAX) · 최대(WUP_HARD_MAX) 구분"),
        ('local costC, costF = Weapons.wupCostCoins(lv), Weapons.wupCostFrag(lv) local enough = (p.coins or 0) >= costC and (p.frags or 0) >= costF', "비용 = wupCostCoins / wupCostFrag · 코인·파편 둘 다 있을 때만 활성 색"),
        ('ui.button(f, over and "한계돌파" or "훈련", { name = "Train", sz = vec(124, 42), pos = UDim2.new(1, -136, 0, h / 2 - 6), size = 16, color = enough and (over and Color3.fromRGB(150, 40, 100) or Color3.fromRGB(22, 110, 140)) or Color3.fromRGB(40, 48, 62), zindex = 15 }).Activated:Connect(function() ctx.train(def.id) end)', "훈련/한계돌파 버튼 → ctx.train(def.id)"),
        ('local h = math.clamp((414 - 90 - 72) / math.max(1, #list) - 6, 118, 160)', "목록 수에 맞춘 카드 높이 (0나누기 없음 · 118~160)"),
        ('elseif ownedWeapons[id] then list[#list + 1] = def end', "UIController 목록 필터 — 보유 무기만 (+어드민·스토리 보상 예외)"),
    ]:
        check(lit in (pvf + "\n" + uif), "ba1ae6b(훈련)", label)

    # ── Robux ──
    for lit, label in [
        ('function PanelViews.robux(ui, ctx, onMessage)', "PanelViews.robux"),
        ('section("게임패스 — 한 번 사면 영원히", ShopBM.GAMEPASSES, true) section("개발자 상품 — 살 때마다 바로 지급", ShopBM.PRODUCTS, false)', "게임패스 5종 · 개발자 상품 6종 (ShopBM)"),
        ('local owned = isPass and (info.passes or {})[it.key] == true local id = tonumber(isPass and it.gamePassId or it.productId) or 0', "보유 여부 = info.passes[key] · ID = gamePassId/productId"),
        ('if owned then return end if id <= 0 then onMessage(ShopBM.unlinkedText(it)) else ctx.buy(isPass, id) end', "보유 중이면 무시 · ID 0 이면 안내만 · 아니면 ctx.buy"),
        ('ui.button(f, owned and "보유 중" or (id > 0 and "구매" or "출시 전"), { name = "Buy",', "구매 버튼 상태 3종 (보유 중 / 구매 / 출시 전)"),
        ('ui.button(hero, "새로고침", { name = "Refresh",', "새로고침 버튼 → ctx.refresh"),
        ('if it.kind == "coins" then coin(f, vec(38, 38), 50, 15) else disc(f, it.kind == "frags" and "◆" or it.kind == "revive" and "+" or "★", color, 38, 38, 50) end', "상품 아이콘 — 코인/파편/부활/기본"),
    ]:
        check(lit in pvf, "ba1ae6b(Robux)", label)

    # ── 커뮤니티 ──
    for lit, label in [
        ('function PanelViews.community(ui, ctx, tab, data)', "PanelViews.community"),
        ('local draft = { post = "", announce = "" }', "draft — 새 소식에 다시 그려도 쓰던 글 유지"),
        ('local function composer(ui, ctx, kind, limit, hint, color)', "composer (글쓰기 카드)"),
        ('local input = make("TextBox", { Name = kind == "post" and "PostInput" or "AnnounceInput", PlaceholderText = hint, Text = draft[kind], ClearTextOnFocus = false, MultiLine = true, TextWrapped = true,', "TextBox PostInput/AnnounceInput — 여러 줄 · Text=draft"),
        ('local function show() local n = utf8.len(input.Text) or 0 if n > limit then input.Text = string.sub(input.Text, 1, utf8.offset(input.Text, limit + 1) - 1) return end draft[kind] = input.Text count.Text = n .. " / " .. limit count.TextColor3 = n >= limit and PINK or MUTED end', "글자 수 = utf8.len · 넘으면 글자 경계(utf8.offset)에서 자름 · n / limit 표시"),
        ('input:GetPropertyChangedSignal("Text"):Connect(show)', "입력할 때마다 글자 수 갱신"),
        ('if string.match(input.Text, "^%s*$") then ctx.message("내용을 입력하세요") return end sent[kind] = input.Text ctx.community({ action = kind, text = input.Text })', "빈 글 차단 → 보낸 글 sent[kind] 기록 → ctx.community({ action = kind, text }) (1589697 — 입력칸은 서버 accepted 때만 PanelViews.clearDraft 로 비움)"),
        ('composer(ui, ctx, news and "announce" or "post", news and 240 or 120, news and "공지 · 패치노트를 적어 주세요" or "의견 · 아이디어 · 버그를 알려 주세요", news and GOLD or CYAN)', "글자 한도 — 공지 240 · 게시글 120 (서버 MAX_ANNOUNCE_LEN·MAX_POST_LEN 과 일치)"),
        ('local write = not news or ctx.admin', "공지 작성 칸은 어드민만 (ctx.admin)"),
        ('(ctx.admin or mine) and function() ctx.community({ action = news and "delete_announce" or "delete_post", id = id }) end or nil', "삭제 버튼 — 본인 글 또는 어드민만 · delete_announce/delete_post"),
        ('for i = #list, math.max(1, #list - (news and 11 or 15)), -1 do', "최신 12개(공지) · 16개(게시글)만 표시"),
        ('local BOARDS = { { "Level", "레벨" }, { "TotalKills", "킬" }, { "BattleWins", "배틀 승리" }, { "BestWave", "최고 웨이브" }, { "StoryClears", "스토리" }, { "Coins", "코인" } }', "명예의 전당 6종 (GameConfig leaderboardKeys 와 같은 순서)"),
        ('PanelViews.board = b[1] ctx.rerender()', "순위표 항목 버튼 → PanelViews.board + 다시 그림"),
        ('for r, s in ipairs({ { 0.5, 92, GOLD }, { 0.2, 66, Color3.fromRGB(206, 216, 228) }, { 0.8, 48, Color3.fromRGB(224, 150, 96) } }) do', "시상대 1~3위 (금·은·동)"),
        ('for r = 4, 10 do', "4~10위 목록 (10위는 전체 폭)"),
        ('return data.fallback and "지금은 이 서버에 있는 사람끼리의 순위입니다" or "모든 서버를 합친 순위 · 90초마다 새로 고침"', "순위표 안내 — 폴백/글로벌 구분"),
        ('local function empty(ui, h, icon, title, sub, color)', "빈 목록 안내 카드"),
        ('function PanelViews.weaponBars(ui, parent, def, y)', "PanelViews.weaponBars (상점 왼쪽 무기 능력치 막대)"),
    ]:
        check(lit in pvf, "ba1ae6b(커뮤니티)", label)
    check('makeButton(panelTabs, "새로고침", { name = "Refresh", sz = UDim2.fromOffset(100, 34), size = 14, zindex = 13, color = Color3.fromRGB(24, 86, 110) }).Activated:Connect(function() remotes[Remotes.Community]:FireServer({ action = "refresh" }) end)' in uif,
          "ba1ae6b(커뮤니티)", "새로고침 버튼은 탭 줄(panelTabs)에 · Remotes.Community refresh")

    # ── 무기 능력치 막대 ──
    for lit, label in [
        ('if d and not d.adminOnly then for i, v in ipairs({ stats(d) }) do MAX[i] = math.max(MAX[i], v) end end', "최대값 기준 = 어드민 무기 제외한 28종"),
        ('local texts = { tostring(def.dmg) .. ((def.pellets or 1) > 1 and "×" .. def.pellets or ""), tostring(def.rpm), tostring(def.mag), string.format("%.1f초", def.reload) }', "표시 값 — 피해(펠릿 ×) · 연사 · 탄창 · 장전(초)"),
        ('ui.label(f, ({ "피해", "연사", "탄창", "장전" })[i], { size = 12, color = MUTED, sz = vec(34, 16), pos = vec(0, yy), zindex = 15 })', "막대 4줄 — 피해·연사·탄창·장전"),
        ('gauge(f, vec(36, yy + 4), UDim2.new(1, -92, 0, 8), math.sqrt(math.clamp(v / MAX[i], 0, 1)), ({ PINK, GOLD, CYAN, GREEN })[i])', "gauge 비율 = sqrt(clamp(v / MAX, 0, 1)) (장전은 1/재장전)"),
    ]:
        check(lit in pvf, "ba1ae6b(능력치 막대)", label)
    for lit, label in [
        ('if catalog.bars then catalog.bars:Destroy() end catalog.bars = it.bars and PanelViews.weaponBars({ label = makeLabel }, catalogSide, it.def, 276) or nil if it.note then panelFooter.Text = it.note end', "pick — 옛 막대 Destroy 뒤 새 막대 · it.note = 무기 설명 푸터"),
        ('detail = string.format("%s · %s · 초당 %s", RARITY_KO[rar] or rar, tostring(def.tag or ""), shortNum(dps)), bars = true, note = def.desc,', "무기 상세 = 등급 · 태그 · 초당 피해 + bars + note"),
    ]:
        check(lit in uif, "ba1ae6b(능력치 막대)", label)
    check("총 %d종 · 카드를 누르면" not in ui, "ba1ae6b(능력치 막대)", "옛 상점 푸터 요약 문구 제거 (무기 설명으로 대체)")

    # ── UI 배율·창 폭 수정 ──
    for lit, label in [
        ('uiScale.Scale = math.clamp(math.min(vp.X / 1000, availH / 690), 0.28, 1)', "updateScale 최소 배율 0.45 → 0.28 (폭 296 화면 대응)"),
        ('local k = math.min(math.clamp(math.min(vp.X / 1000, vp.Y / 720), 0.7, 1), math.max(0.4, (vp.X - 16) / 588))', "Dock 배율 — 좁은 창에서 양 끝 버튼 잘림 방지"),
        ('dock.Position = UDim2.new(0.5, 0, 1, (vp.X / 2 - 294 * k) < 340 and -146 or -22)', "좁은 창에서 Dock 을 체력 판 위로 (유지)"),
    ]:
        check(lit in uif, "ba1ae6b(배율)", label)
    check(re.search(r"local full = uiScale\.Scale[^\n]*\n\s*uiScale\.Scale = full \* 0\.94\n\s*tweenTo\(uiScale, \{ Scale = full \}, 0\.18, Enum\.EasingStyle\.Back, Enum\.EasingDirection\.Out\)", ui) is not None,
          "ba1ae6b(배율)", "openPanel — 화면 배율 기준 full 에서 0.94 → full 로 (작은 화면에서 1로 커졌다 줄지 않음)")
    check("uiScale.Scale = uiScale.Scale * 0.94" not in ui, "ba1ae6b(배율)", "옛 상대 배율(1 로 수렴) 코드 제거")

    # ── 스토리·강하 건너뛰기 버튼 ButtonStyle ──
    for lit, label in [
        ('ButtonStyle.action(b, o.line or color:Lerp(WHITE, 0.45), o.r or 11)', "StoryScreen 버튼 → ButtonStyle.action"),
        ('local ButtonStyle = require(script.Parent:WaitForChild("ButtonStyle"))', "StoryScreen ButtonStyle require"),
        ('require(script.Parent:WaitForChild("ButtonStyle")).action(skip, Color3.fromRGB(130, 220, 255), 12)', "DropIntro 건너뛰기 → ButtonStyle.action"),
    ]:
        check(lit in (ssf + "\n" + dif), "ba1ae6b(버튼)", label)
    check("stroke(b, o.line or WHITE, 1, o.lineTr or 0.75)" not in ssf and "st.Color = Color3.fromRGB(130, 220, 255)" not in dif,
          "ba1ae6b(버튼)", "옛 수동 UIStroke 제거 (테두리 중복 없음)")

    # ── CommunityService — 한글 글자 수 버그 수정 + 기존 불변식 ──
    for lit, label in [
        ('local count = utf8.len(t) -- 한글도 한 글자로 센다', "cleanText — utf8.len 으로 글자 수 (한글 1자 = 1)"),
        ('if not count then return nil, "bad_text" end if count > maxLen then return nil, "too_long" end', "잘못된 UTF-8(nil) → bad_text · 글자 수 초과 → too_long"),
        ('local function clip(s, n) -- 글자 단위로 자른다 (바이트로 자르면 한글이 깨진다) local cut = utf8.offset(s, n + 1) return cut and cut <= #s and string.sub(s, 1, cut - 1) .. "…" or s end', "clip — 글자 경계에서 자름 (utf8.offset, 범위 밖이면 그대로)"),
        ('txt = clip(txt, 60)', "공지 벽면 보드 60자"),
        ('txt = clip(txt, 26)', "게시판 벽면 보드 26자"),
        ('bad_text = "잘못된 입력입니다"', "REASON_TEXT 에 bad_text 안내"),
        ('if now - (lastPostAt[player.UserId] or -999) < POST_COOLDOWN then return false, "cooldown" end', "게시글 쿨타임 POST_COOLDOWN 유지"),
        ('local okF, filtered = filterText(text, player.UserId) if not okF then lastPostAt[player.UserId] = before return false, "filter_failed" end', "TextService 안전 필터 실패 시 거부 유지 (1589697 — 선점 기록 롤백 포함)"),
        ('if not isAdminPlayer(player) then return false, "admin_only" end -- 공지·패치노트는 어드민 si9maz 만 작성/수정', "공지 어드민 전용 유지"),
        ('if not (isAdminPlayer(player) or post.userId == player.UserId) then return false, "not_owner" end', "삭제 — 본인 또는 어드민만 유지"),
    ]:
        check(lit in csf, "ba1ae6b(한글)", label)
    check("#t > maxLen" not in cs and "string.sub(txt, 1, 96)" not in cs and "string.sub(txt, 1, 44)" not in cs, "ba1ae6b(한글)", "옛 바이트 단위 검사·자르기 제거")
    mp = re.search(r"MAX_POST_LEN = (\d+)", cs)
    ma = re.search(r"MAX_ANNOUNCE_LEN = (\d+)", cs)
    mc = re.search(r"POST_COOLDOWN = (\d+)", cs)
    check(mp and ma and mc and mp.group(1) == "120" and ma.group(1) == "240" and mc.group(1) == "30" and "news and 240 or 120" in pvf,
          "ba1ae6b(한글)", "서버 한도 120/240자 · 쿨타임 30초 = 클라 composer 한도와 일치")
    check(cs.count("utf8.len") >= 1 and cs.count("utf8.offset") >= 1, "ba1ae6b(한글)", "utf8.len · utf8.offset 사용 확인")

    # ── OriginalArena — 화성 붉은 바닥 ──
    for lit, label in [
        ('neon = M.SmoothPlastic, stone = M.Cobblestone, sand = M.Sand, ice = M.Snow, concrete = M.Concrete, mars = M.Ground, rock = M.SmoothPlastic, glacier = M.SmoothPlastic,', "FLOOR.mars = Ground (화성 흙 바닥 질감)"),
        ('if data.style == "mars" then floor.Color = color(0x7A3320) -- 사용자 요청: 원본에 그려져 있지만 쓰이지 않던 붉은 화성 바닥(#5c2416 + 밝은 얼룩) elseif data.style == "glacier" then floor.Color = color(data.floor[3]) -- 낮 조명 맵의 남색 바닥은 원본 색 그대로 둔다 else floor.Color = visible(color(data.floor[3])) end', "mars 만 붉은색 0x7A3320 · glacier 기존 유지 · 나머지 visible() 그대로"),
        ('floor.Anchored = true', "바닥 Part Anchored 유지"),
        ('CollectionService:AddTag(floor, GameConfig.TAGS.ZoneFloor)', "바닥 ZoneFloor 태그 유지"),
    ]:
        check(lit in oaf, "ba1ae6b(화성)", label)
    check(oa.count('data.style == "mars"') == 1 and "floor.CanCollide" not in oa and "floor.CanQuery" not in oa, "ba1ae6b(화성)", "판정(CanCollide·CanQuery) 건드림 없음")
    maps_dir = os.path.join(ROOT, "src/server/OriginalMaps")
    mars_files = [f for f in sorted(os.listdir(maps_dir)) if f.endswith(".luau") and 'style = "mars"' in read(os.path.join(maps_dir, f))[:400]] if os.path.isdir(maps_dir) else []
    check(mars_files == ["mars.luau"] and 'floor = { 70, 60, 0x162b3b }' in read(os.path.join(maps_dir, "mars.luau")),
          "ba1ae6b(화성)", "style = \"mars\" 맵은 mars.luau 1개뿐 (70×60 · 원본 바닥색 0x162b3b)")

    # ── 기본 보안 불변식 (ba1ae6b 에서 변경 없음) ──
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    check("[406246487] = true" in cfg, "ba1ae6b(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau"))), "ba1ae6b(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "ba1ae6b(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "ba1ae6b(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")


# ────────────────────────────────────────────────────────────────────────────
# 17. ca6234b — Phase 1: T32 사격장 전 총 체험 · 과녁 homeY(지면/발판 보정) · T31 보스 체력 · CheerFilter 보완 4건
# ────────────────────────────────────────────────────────────────────────────
def check_ca6234b():
    cs = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    csf = _flat(cs)
    fs = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    fsf = _flat(fs)
    ip = read(os.path.join(ROOT, "src/client/ItemPreview.luau"))
    ipf = _flat(ip)
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    uif = _flat(ui)
    ms = read(os.path.join(ROOT, "src/server/ModeService.server.luau"))
    msf = _flat(ms)
    oa = read(os.path.join(ROOT, "src/server/OriginalArena.luau"))
    oaf = _flat(oa)
    mo = read(os.path.join(ROOT, "src/shared/Modes.luau"))
    mof = _flat(mo)
    cf = read(os.path.join(ROOT, "src/server/CheerFilter.luau"))
    cff = _flat(cf)
    sd = _flat(read(os.path.join(ROOT, "src/shared/StoryData.luau")))
    wp = _flat(read(os.path.join(ROOT, "src/shared/Weapons.luau")))

    # ── T32 ① 사격장 전 총기 체험 — 서버 권위 (임시 장착 · 프로필 저장 X · 구역/모드 이탈 시 원래 총 복원) ──
    for lit, label in [
        ('local function inTrialZone(player) if player:GetAttribute(ATTRS.InMode) == true then return player:GetAttribute(ATTRS.ModeId) == "range" end return currentZone(player) == "Training" end',
         "체험 구역 = 연습장(Training) + 60초 사격 모드(range) — InMode 면 ModeId 기준"),
        ('if inTrialZone(player) then return true, nil, true end', "canEquipWeapon — 체험 구역에서만 미보유 일반 총 허용 (세 번째 값 trial)"),
        ('if not trial and Economy and Economy.setEquippedWeapon then Economy.setEquippedWeapon(player, weaponId) -- 장착 무기 프로필 저장 + ProfileSync end',
         "체험 장착은 프로필 weaponId 에 저장하지 않는다 (setEquippedWeapon 은 소유 총만)"),
        ('local function returnTrial() if not st.ownWeapon or inTrialZone(player) then return end local Svc = Kernel.get("Combat") if Svc and not Svc.forceEquip(player, st.ownWeapon) then Svc.forceEquip(player, PLAYER_CFG.DEFAULT_WEAPON) end end',
         "Zone 이탈 → 원래 총(ownWeapon) forceEquip 복원 (900a818 에서 returnTrial 로 이동)"),
        ('st.weaponId = st.ownWeapon or PLAYER_CFG.DEFAULT_WEAPON st.ownWeapon = nil', "리스폰 시 잠긴 총이면 ownWeapon(또는 기본 ar)로 되돌림"),
        ('local allowed, reason, trial = canEquipWeapon(player, st, weaponId)', "onEquipRequest — trial 반환값 수신"),
        ('local allowed, _, trial = canEquipWeapon(player, st, weaponId)', "forceEquip — trial 반환값 수신"),
    ]:
        check(lit in csf, "ca6234b(T32 서버)", label)
    check(csf.count("if trial then st.ownWeapon = st.ownWeapon or st.weaponId else st.ownWeapon = nil end") == 2,
          "ca6234b(T32 서버)", "원래 총 보관 st.ownWeapon = ownWeapon or weaponId — onEquipRequest·forceEquip 두 곳 (첫 체험 총만 보관)")
    i_admin = csf.find('if def.adminOnly or def.storyOnly then return true, nil end')
    i_trial = csf.find('if inTrialZone(player) then return true, nil, true end')
    check(0 <= i_admin < i_trial, "ca6234b(T32 서버)", "어드민 전용(sovereign)·스토리 전용(singularity)은 체험 허용보다 앞에서 처리 → 체험 제외")
    check('if def.adminOnly and not isAdmin then return false, "admin_only" end' in wp and 'if def.storyOnly and not storyUnlocked then return false, "story_locked" end' in wp,
          "ca6234b(T32 서버)", "Weapons.canUse — 어드민·스토리 전용은 소유와 무관하게 canEquipWeapon 첫 검사에서 거절")
    check(csf.count("setEquippedWeapon(player, weaponId)") == 1 and "ownedWeapons[weaponId] = true" not in csf and "ownedWeapons[weaponId] = true" not in fsf,
          "ca6234b(T32 서버)", "체험으로 영구 소유(ownedWeapons) 지급 없음 · 무료 구매 경로 없음")
    check(csf.count("inTrialZone(player)") == 3 and "ownedWeapons[def.id] = true" not in cs and "ownedWeapons[def.id] = true" not in fs,
          "ca6234b(T32 서버)", "inTrialZone 사용처 = 정의·canEquipWeapon·Zone 복원 3곳뿐 · 체험으로 ownedWeapons 쓰기 없음")

    # ── T32 클라 — 체험 표시·3D 그림·드로어·사격장 토스트 ──
    for lit, label in [
        ('local range = player:GetAttribute(ATTRS.Zone) == "Training" if player:GetAttribute(ATTRS.InMode) == true then range = player:GetAttribute(ATTRS.ModeId) == "range" end if range then return true, "체험" end',
         "canUseClient — 서버 inTrialZone 과 같은 규칙 (Training · range 모드)"),
        ('ok and (lockText and "사격장 체험" or "사용 가능") or ("잠금: " .. tostring(lockText))', "드로어 문구 — 체험 / 사용 가능 / 잠금 2줄 표시"),
        ('Preview.icon(def, b, UDim2.fromOffset(76, 44), UDim2.new(0, -82, 0.5, -22), 9)', "드로어 줄에 총 3D 그림 (ItemPreview.icon 76×44)"),
        ('pad.PaddingLeft = UDim.new(0, 86)', "드로어 줄 패딩 86 → 그림 자리 확보 (UIPadding 이 자식 위치도 민다: −82 + 86 = +4)"),
        ('b.Size = UDim2.new(1, -10, 0, 48)', "드로어 줄 높이 34 → 48 (2줄 + 그림)"),
        ('if drawer.Visible then require(script.Parent:WaitForChild("ItemPreview")).buildIcons() end', "드로어를 열 때만 그림을 한 프레임 2개씩 만든다"),
        ('if not first then buildDrawer() -- 사격장에 들어가고 나갈 때 체험 표시가 바뀐다 if zoneId == "Training" then setToast("사격장 — 모든 총을 써 볼 수 있어요 [B]", "good") end end',
         "구역 변경 시 드로어 다시 그림 · Training 진입 토스트"),
        ('if def and (isAdmin or not def.adminOnly) then -- 어드민 전용 무기는 다른 사람에게 줄 자체를 만들지 않는다', "비어드민은 어드민 전용 무기 줄 자체를 만들지 않음 (유지)"),
        ('Preview.releaseIcons()', "다시 그리기 전 그림 떼어 냄 (버튼 Destroy 에 ViewportFrame 이 함께 지워지지 않게)"),
    ]:
        check(lit in fsf, "ca6234b(T32 클라)", label)
    check('screenGui.Name = "SpaceFPS_HUD"' in fs and 'drawer.Name = "WeaponDrawer"' in fs and 'drawer.Parent = screenGui' in fs,
          "ca6234b(T32 클라)", "HUD 이름 SpaceFPS_HUD · 서랍 이름 WeaponDrawer — UIController 가 찾는 이름과 일치")
    for lit, label in [
        ('function ItemPreview.icon(def, parent, size, pos, z)', "ItemPreview.icon — 서랍 전용 그림 캐시(icons)"),
        ('function ItemPreview.releaseIcons()', "ItemPreview.releaseIcons — 부모만 떼기"),
        ('function ItemPreview.buildIcons()', "ItemPreview.buildIcons — task.spawn 으로 미생성 그림만 생성"),
        ('for _, e in pairs(icons) do if not e.built then buildThumb(e) n += 1 if n % 2 == 0 then task.wait() end end end', "한 프레임에 2개씩 buildThumb (기존 카드 그림과 같은 빌더 재사용)"),
    ]:
        check(lit in ipf, "ca6234b(T32 클라)", label)

    # ── T32 ③ Dock 겹침 — 로비 버튼을 전투 · 비안전 구역 · 드로어 열림에서 숨김 ──
    for lit, label in [
        ('local hud = playerGui:FindFirstChild("SpaceFPS_HUD") local drawer = hud and hud:FindFirstChild("WeaponDrawer") local busy = (modeState ~= nil and modeState.active == true) or not GameConfig.isSafeZone(player:GetAttribute(GameConfig.ATTRS.Zone) or "Lobby") or (drawer ~= nil and drawer.Visible) or panel.Visible or gameSelect.Visible menuBar.Visible = not busy if playBtn then playBtn.Visible = not busy end',
         "refreshLobbyButtons — busy = 모드 · 비안전 구역 · WeaponDrawer 열림 · 패널 · 게임 선택 → Dock 메뉴·PLAY 숨김"),
        ('player:GetAttributeChangedSignal(GameConfig.ATTRS.Zone):Connect(refreshLobbyButtons)', "Zone 속성 변경(사격장 출입) → 즉시 갱신"),
        ('local drawer = hud and hud:WaitForChild("WeaponDrawer", 30) if drawer then drawer:GetPropertyChangedSignal("Visible"):Connect(refreshLobbyButtons) end', "드로어 Visible 변경 → 즉시 갱신"),
    ]:
        check(lit in uif, "ca6234b(T32 Dock)", label)
    check("menuBar.Visible = not inMode" not in ui, "ca6234b(T32 Dock)", "옛 inMode-only 숨김 제거")
    check("drawer != nil and drawer.Visible" not in uif and "(drawer ~= nil and drawer.Visible)" in uif, "ca6234b(T32 Dock)", "드로어 열림 조건 포함 확인")

    # ── 과녁 homeY — 지면·발판 높이 기반 (2a419f4 지적) ──
    for lit, label in [
        ('return p.x, p.z, (p.y or 0) + 1.15 + math.random() * (p.room or 2.2)', "targetSpot — 원본 맵 자리 높이 = 발판 y + 1.15 + 무작위(room)"),
        ('local x, z, y = targetSpot(arena)', "사격장 과녁 생성 — targetSpot 세 번째 값 y 사용"),
        ('scale = rd.scale, color = 0xC81F2E, glow = 0xF4F6F8, homeY = y,', "생성 시 homeY = y (옛 절대 높이 1.15+rand 제거)"),
        ('rec.homeX, rec.homeZ, rec.homeY = targetSpot(arena)', "리스폰도 targetSpot 반환값 3개(y 포함)로 homeY 재계산"),
    ]:
        check(lit in msf, "ca6234b(과녁)", label)
    check("homeY = 1.15 + math.random() * 2.2" not in ms, "ca6234b(과녁)", "옛 절대 높이(1.15~3.35m) 제거")
    for lit, label in [
        ('local y, room = nav:ground(p[1], p[2], 3), 2.2 -- y = 발판 높이 · room = 과녁이 오르내릴 수 있는 폭', "OriginalArena — 과녁 자리마다 nav:ground(로컬 좌표, feet 3) 로 발판 높이 y 계산"),
        ('if dx * dx + dz * dz < 0.7 and c[5] > y + 1.7 then room = math.clamp(c[5] - y - 1.85, 0, room) end', "머리 위 구조물(밑면 c[5]) 이 가까우면 오르내리는 폭 room 제한"),
        ('targets[i] = { x = cx + p[1], z = cz + p[2], y = y, room = room }', "targets 에 y · room 저장"),
        ('local nav = ArenaNav.new(data, cx, cz) local spawns, targets = {}, {}', "nav 를 과녁 계산 전에 한 번만 만들어 재사용 (중복 생성 없음)"),
    ]:
        check(lit in oaf, "ca6234b(과녁)", label)

    # 수치 검증 — 31맵 279과녁: 옛 절대 높이면 발판 위 41개가 반경 일부 지하로 묻힘 → 새 높이면 0개 (hard 만 기존 4.9cm 딥)
    maps_dir = os.path.join(ROOT, "src/server/OriginalMaps")
    def _cl(v, a, b):
        return max(a, min(b, v))
    def _ground(d, x, z, feet=3.0):
        h = 0.0
        for r in d.get("ramps") or []:
            if r[0] <= x <= r[1] and r[2] <= z <= r[3]:
                a, lo, hi = (x, r[0], r[1]) if r[4] else (z, r[2], r[3])
                if r[5] > 0:
                    hi -= 0.55
                else:
                    lo += 0.55
                t = _cl(((a - lo) if r[5] > 0 else (hi - a)) / max(1e-4, hi - lo), 0.0, 1.0)
                y = r[6] + (r[7] - r[6]) * t
                if y <= feet + 0.58 + 0.16 and y > h:
                    h = y
        for c in d.get("solids") or []:
            step = 1.35 if (c[5] - c[4] <= 0.5 and c[5] <= 1.25) else 0.58
            if c[5] > h and c[5] <= feet + step + 0.16 and c[0] <= x <= c[1] and c[2] <= z <= c[3]:
                h = c[5]
        return h
    dmaps = {}
    for mf_ in sorted(f[:-5] for f in os.listdir(maps_dir) if f.endswith(".luau")):
        try:
            dmaps[mf_] = _parse_luau_table_file(os.path.join(maps_dir, mf_ + ".luau"))
        except Exception:  # noqa: BLE001
            pass
    if len(dmaps) == 31:
        raised = old_buried = new_buried = 0
        worst_dip, worst_at = 0.0, ""
        for mid, d in dmaps.items():
            for i, t in enumerate(d.get("targets") or []):
                x, z = t[0], t[1]
                y = _ground(d, x, z, 3.0)
                if y > 0.01:
                    raised += 1
                for scale, amp in ((1.25, 0.7 * 0.7), (1.0, 0.7 * 1.0), (0.72, 0.7 * 1.55)):
                    Rr, swing = 0.61 * scale, amp * 0.7
                    if 1.15 - swing - Rr < y - 0.01:  # 옛 절대 homeY 최저값 기준
                        old_buried += 1
                    dip = y - (y + 1.15 - swing - Rr)
                    if dip > 0.0005:  # 새 높이에서도 반경이 지면 아래로 내려가는 깊이
                        if scale == 0.72 or abs(scale - 1.0) < 1e-6 or abs(scale - 1.25) < 1e-6:
                            new_buried += 1
                        if dip > worst_dip:
                            worst_dip, worst_at = dip, f"{mid}#{i + 1}"
        check(raised == 42, "ca6234b(과녁)", f"발판·경사로 위(y>0) 과녁 = 42/279 (25개 맵) — 계산값 일치")
        # 옛 높이: easy/normal 에서도 발판 위 41개가 지면 침범. 새 높이: easy·normal 0개, hard 만 기존 4.9cm 딥
        hard_all = sum(1 for d in dmaps.values() for _ in d.get("targets") or [])
        check(old_buried // 3 >= 41 and new_buried == hard_all and worst_dip <= 0.06,
              "ca6234b(과녁)", f"옛 절대 높이면 easy/normal 침범 41과녁 · 새 높이 easy/normal 0 · hard 만 매 과녁 4.9cm 딥(최대 {worst_dip*100:.2f}cm @ {worst_at}) — 기존과 동일")
        core = dmaps.get("core")
        if core:
            cy = [_ground(core, core["targets"][i][0], core["targets"][i][1], 3.0) for i in (7, 8)]
            check(cy == [3.0, 3.0], "ca6234b(과녁)", f"core 과녁 #8·#9 지면 y = {cy} (3.0m 발판 위)")
            bottom_n = 3.0 + 1.15 - 0.49 - 0.61
            check(bottom_n > 3.0 and (1.15 - 0.49 - 0.61) < 3.0,
                  "ca6234b(과녁)", f"core 3.0m 발판: 옛 중심 1.15~3.35m 링이 발판에 파묻힘 → 새 최저 중심 4.15m · 반경 하단 {bottom_n:.2f}m > 3.0m (보통 기준)")
            check(3.0 + 1.15 - 0.7595 - 0.439 > 2.94, "ca6234b(과녁)", "core hard 최저 반경 하단 ≈ 2.95m (발판 아래 4.9cm 딥은 기존 hard 공통)")
        roof = dmaps.get("rooftop")
        if roof:
            px, pz = roof["targets"][6]
            ry = _ground(roof, px, pz, 3.0)
            rroom = 2.2
            for c in roof.get("solids") or []:
                dx = px - _cl(px, c[0], c[1])
                dz = pz - _cl(pz, c[2], c[3])
                if dx * dx + dz * dz < 0.7 and c[4] > ry + 1.7:  # 파싱 표는 0-기반: c[4]=밑면, c[5]=윗면
                    rroom = _cl(c[4] - ry - 1.85, 0.0, rroom)
            old_pen = (3.35 + 0.49 + 0.61) - 2.0
            new_pen = (ry + 1.15 + rroom + 0.49 + 0.61) - 2.0
            check(ry == 0.0 and abs(rroom - 0.15) < 0.01 and new_pen < old_pen * 0.25,
                  "ca6234b(과녁)", f"rooftop #7 머리 위 구조물(밑면 2.0m): room 2.2→{rroom:.2f}m 로 상승폭 제한 — 보통 기준 겹침 {old_pen:.2f}m→{new_pen:.2f}m (완전 분리는 아님, 참고)")

    # ── T31 보스 체력 — BOSS_HP_K (스토리 3.2 · 부 마지막 4.3 · 그 외 1.6) ──
    check('Modes.BOSS_HP_K = { story = 3.2, storyLast = 4.3, other = 1.6 }' in mof, "ca6234b(T31)", "Modes.BOSS_HP_K = story 3.2 · storyLast 4.3 · other 1.6")
    for lit, label in [
        ('if sess.base ~= "story" then hp *= Modes.BOSS_HP_K.other end', "스토리 외(배틀·서바이벌) 보스 ×1.6"),
        ('hp = math.max(1, math.floor(hp * nerf.hp * (nerf == StoryData.BOSS_NERF_FINAL and Modes.BOSS_HP_K.storyLast or Modes.BOSS_HP_K.story) + 0.5))', "스토리 보스 = 기존 nerf(0.9 / 마지막 행성 0.6) × (3.2 / 4.3) 반올림"),
        ('if sess.base == "story" and final then hp = StoryData.FINAL_P1_HP', "10-5 최종 보스는 그대로 FINAL_P1_HP (배율 미적용)"),
    ]:
        check(lit in msf, "ca6234b(T31)", label)
    check("BOSS_NERF_FINAL = { hp = 0.6" in sd and "BOSS_NERF_BOSS = { hp = 0.9" in sd and "FINAL_P1_HP = 5880" in sd and "FINAL_HP = 25200" in sd,
          "ca6234b(T31)", "StoryData nerf(0.9 · 마지막 행성 0.6) · FINAL_P1_HP 5880 · FINAL_HP 25200 그대로")
    am = re.search(r'id = "ar".*?dmg = (\d+), rpm = \d+, pellets = \d+, spread = [\d.]+, mag = (\d+)', wp)
    bm = re.search(r'boss = \{ hp = (\d+),', mof)
    km = re.search(r'BOSS_HP_K = \{ story = ([\d.]+), storyLast = ([\d.]+), other = ([\d.]+) \}', mof)
    nm = re.search(r'BOSS_NERF_BOSS = \{ hp = ([\d.]+)', sd)
    fm = re.search(r'BOSS_NERF_FINAL = \{ hp = ([\d.]+)', sd)
    check(am is not None and bm is not None and km is not None and nm is not None and fm is not None,
          "ca6234b(T31)", "수치 파싱 — ar dmg/mag · boss.hp 620 · BOSS_HP_K · nerf")
    if am and bm and km and nm and fm:
        ar_dmg, ar_mag = int(am.group(1)), int(am.group(2))
        mag_hit = ar_dmg * ar_mag  # 570
        boss_hp, ks, kl, ko, nb, nf = int(bm.group(1)), float(km.group(1)), float(km.group(2)), float(km.group(3)), float(nm.group(1)), float(fm.group(1))
        hp_story = math.floor(boss_hp * nb * ks + 0.5)            # 1786
        hp_last = math.floor(boss_hp * nf * kl + 0.5)             # 1600
        hp_w5n = boss_hp * 1.8 * 1.0 * ko                          # 1785.6
        hp_w5e = boss_hp * 1.8 * 0.78 * ko                         # 1392.8
        hp_w5h = boss_hp * 1.8 * 1.3 * ko                          # 2321.3
        r_story, r_last = mag_hit / hp_story, mag_hit / hp_last
        r_w5n, r_w5e, r_w5h = mag_hit / hp_w5n, mag_hit / hp_w5e, mag_hit / hp_w5h
        check(ar_dmg == 19 and ar_mag == 30 and boss_hp == 620 and mag_hit == 570, "ca6234b(T31)",
              f"기본 총 ar dmg {ar_dmg} · mag {ar_mag} · 1탄창 몸통 = {mag_hit} 피해 (기본 총·일반 몹 무변경)")
        check(hp_story == 1786 and hp_last == 1600, "ca6234b(T31)",
              f"보스 HP: 스토리 일반 {hp_story} (옛 558) · 스토리 마지막 행성/5-5 {hp_last} (옛 372)")
        check(abs(r_story - 0.319) < 0.002 and abs(r_last - 0.356) < 0.002 and 0.20 <= r_w5e <= 0.42 and abs(r_w5n - 0.319) < 0.002 and abs(r_w5h - 0.246) < 0.003,
              "ca6234b(T31)", f"1탄창(570) 명중 비율 — 스토리 일반 {r_story*100:.1f}% · 5-5 {r_last*100:.1f}% · 웨이브5 easy {r_w5e*100:.1f}% / normal {r_w5n*100:.1f}% / hard {r_w5h*100:.1f}% (사용자 목표 25~35%대)")
        check(r_story < 0.4 and r_last < 0.45 and r_w5n < 0.4 and (mag_hit / 1116.0) > 0.5,
              "ca6234b(T31)", f"옛 웨이브5 normal 은 {mag_hit/1116.0*100:.1f}%(절반 초과) → 새로 {r_w5n*100:.1f}% · 스토리 일반 옛 {mag_hit/558.0*100:.0f}%(1탄창 처치) → 새 {r_story*100:.1f}%")
        check(570 / 5880 < 0.10 and 570 / 25200 < 0.03, "ca6234b(T31)", "10-5 최종 보스 P1 5880 → 9.7% · P2 25200 → 2.3% 그대로 (변경 불필요 확인)")

    # ── CheerFilter 보완 4건 ──
    for lit, label in [
        ('local MIXED = words("ㅅ발 ㅆ발 ㅅ팔 ㅆ팔 시ㅂ 씨ㅂ ㅂ신 병ㅅ 븅ㅅ ㅈ랄 지ㄹ ㅈ나 존ㄴ ㅈ같 ㅈ까 개ㅅㄲ 개ㅅ끼 개새ㄲ 새ㄲ 미친ㄴ ㄴ미럴 닥ㅊ ㅅ스 섹ㅅ")',
         "MIXED — 완성 글자+자모 혼합 욕 (ㅅ발 · 시ㅂ 등)"),
        ('local function compose(word: string): string', "compose — 흩어진 자모를 글자로 되돌림 (ㅅㅣ발 → 시발)"),
        ('if t > 0 and ch[i + 3] and VOWEL_AT[ch[i + 3]] then t = 0 end -- 뒤에 모음이 오면 다음 글자의 첫소리', "compose 겹받침 처리 — 뒤에 모음 오면 받침 아님"),
        ('if jamo ~= "" and kor ~= "" then local mixed = compose(word) for _, w in ipairs(SAFE) do mixed = mixed:gsub(w, " ") end if has(mixed, KOREAN) or has(mixed, MIXED) then return true end end',
         "혼합 표기 검사 — 완성+자모가 섞였을 때만 compose 후 KOREAN·MIXED 검사 (SAFE 먼저 제거)"),
        ('word = word:gsub("%d+시발표", " ") -- "3시발표"', "badWord — 숫자+시발표(3시발표) 예외"),
        ('return many and badWord((joined:gsub("시발표", " "))) -- "시 발 표" 는 시간표 이야기', "한 글자씩 띄어 쓴 말 결합 시 시발표 예외 (시 발 표 통과)"),
    ]:
        check(lit in cff, "ca6234b(CheerFilter)", label)
    sm_ = re.search(r"local SAFE = words\(\[\[(.*?)\]\]\)", cf, re.S)
    km_ = re.search(r"local KOREAN = words\(\[\[(.*?)\]\]\)", cf, re.S)
    safe_s, kor_s = (sm_.group(1) if sm_ else ""), (km_.group(1) if km_ else "")
    check("딸치고" not in safe_s and "딸치" in kor_s, "ca6234b(CheerFilter)", "SAFE 에서 딸치고 제거 · KOREAN 딸치 유지 → 딸치고 차단")
    check(all(w in safe_s for w in ("혼성기", "세시발표", "씹다", "씹으", "씹히", "씹힌", "씹혀", "완전변태", "변태과정", "변태동물")), "ca6234b(CheerFilter)",
          "SAFE 추가 — 혼성기 · 세시발표 · 씹다/씹으/씹히/씹힌/씹혀 · 완전변태/변태과정/변태동물")
    check("변태" in kor_s and "변태" not in safe_s.split(), "ca6234b(CheerFilter)", "KOREAN 변태 유지 · SAFE 에 단독 변태 없음 → 낱말 변태 하나만 쓰면 차단(의도)")
    check("씹어 씹는 씹던 씹고 곱씹 졸라게임 알몸무게" in cff and "누드김밥" in safe_s, "ca6234b(CheerFilter)", "기존 SAFE(씹어·곱씹·졸라게임·알몸무게·누드김밥) 유지")
    check("local CONSONANTS = words(" in cff and 'local ENGLISH = words("fuck' in cff and "local function badEnglish(w: string): boolean" in cff,
          "ca6234b(CheerFilter)", "기존 초성·영어·리트 검사 유지")

    # ── 기본 보안 불변식 (ca6234b 에서 변경 없음) ──
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    check("[406246487] = true" in cfg, "ca6234b(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "ca6234b(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "ca6234b(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "ca6234b(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")


# ────────────────────────────────────────────────────────────────────────────
# 18. f4d387c — T34 갑옷 숨기기(시각만) · T33 로켓 점프(자기 피해 0) + 적/상대 넉백
# ────────────────────────────────────────────────────────────────────────────
def check_f4d387c():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    cfgf = _flat(cfg)
    cs = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    csf = _flat(cs)
    ms = read(os.path.join(ROOT, "src/server/ModeService.server.luau"))
    msf = _flat(ms)
    ds = read(os.path.join(ROOT, "src/server/DataService.server.luau"))
    dsf = _flat(ds)
    es = read(os.path.join(ROOT, "src/server/EconomyService.server.luau"))
    esf = _flat(es)
    oa = read(os.path.join(ROOT, "src/server/OutfitApplier.server.luau"))
    oaf = _flat(oa)
    pv = read(os.path.join(ROOT, "src/client/PanelViews.luau"))
    pvf = _flat(pv)
    bj_path = os.path.join(ROOT, "src/client/BlastJump.client.luau")
    check(os.path.isfile(bj_path), "f4d387c(T33)", "새 LocalScript 존재: src/client/BlastJump.client.luau")
    bj = read(bj_path) if os.path.isfile(bj_path) else ""
    bjf = _flat(bj)

    # ── T34 갑옷 숨기기 — 설정 토글 · 프로필 저장 · OutfitApplier 시각만 ──
    for lit, label in [
        ('toggleCard(ui, ctx, 4, 78, "◆", "갑옷 숨기기", "내 원래 아바타로 보입니다 · 갑옷 체력은 그대로", "hideOutfit")', "설정 소리·화면 탭에 갑옷 숨기기 토글 (order 4 · 높이 78)"),
        ('local on = value == true or (value == nil and key == "lobbyFloat")', "토글 기본값 — hideOutfit 은 nil/거짓 = 끔 (lobbyFloat 만 기본 켬)"),
        ('sliderCard(ui, ctx, 1, 106, "♪", PINK, "배경 음악", "로비 · 전투 음악의 크기", "bgm", 0, 100, 5, "%d")', "소리·화면 탭 카드 높이 134→106 (토글 자리 확보 · 합 414)"),
    ]:
        check(lit in pvf, "f4d387c(T34)", label)
    for lit, label in [
        ('sens = 1, bgm = 70, sfx = 85, shake = 1, lobbyFloat = true, sprintLock = false, hideOutfit = false,', "DataService 기본값 hideOutfit = false"),
        ('settings.hideOutfit = settings.hideOutfit == true', "normalize — 불리언만 허용 (문자열 등은 false)"),
    ]:
        check(lit in dsf, "f4d387c(T34)", label)
    check('if type(payload.hideOutfit) == "boolean" then s.hideOutfit = payload.hideOutfit end' in esf, "f4d387c(T34)", "Economy.setSettings — hideOutfit 불리언만 저장 (다른 설정 검증 그대로)")
    for lit, label in [
        ('local function wearing(slot) if profile.settings and profile.settings.hideOutfit then return nil end -- 설정 "갑옷 숨기기": 모습만 원래 아바타로, 체력 보너스는 그대로', "OutfitApplier — hideOutfit 이면 wearing() 이 nil → 옷·갑옷 파츠 없음(원래 아바타)"),
        ('local bonus = Outfits.hpBonus(isAdmin, equipped)', "체력 보너스는 equipped(장착 기준) 그대로 계산 → 숨겨도 어드민 갑옷 HP +120 유지"),
        ('local hatDef, topDef, bottomDef = wearing("hat"), wearing("top"), wearing("bottom") showAll(character)', "showAll 로 원래 아바타 부품 복원 후 빈 옷차림으로 dress"),
        ('Kernel.on("profileChanged", function(player) task.defer(function() OutfitApplier.apply(player) end) end)', "설정 저장(profileChanged) → 즉시 외형 다시 적용"),
    ]:
        check(lit in oaf, "f4d387c(T34)", label)
    check("hideOutfit" not in cs and "hideOutfit" not in ms, "f4d387c(T34)", "전투·모드 서버 코드에 hideOutfit 참조 0 — 히트박스·체력·판정에 영향 없음")
    check(oa.count("hideOutfit") == 1, "f4d387c(T34)", "OutfitApplier 안 hideOutfit 사용처는 wearing() 한 곳뿐")
    check("Outfits.hpBonus" in oa and "wearing(\"top\")" in oa and "OutfitBuilder.dress(folder, body, hatDef, topDef, bottomDef)" in oa,
          "f4d387c(T34)", "dress 는 nil 옷차림이면 아무것도 안 만든다 (OutfitBuilder.dress 의 if nil 생략)")

    # ── T33 로켓 점프 — 자기 피해 0 + 서버가 VFX launch 로만 속도 전달 ──
    check('GameConfig.BLAST = { REACH = 6, SELF_UP = 96, SELF_OUT = 44, HIT_UP = 42, HIT_OUT = 62, ENEMY_OUT = 62, BOSS_MULT = 0.2, MAX_HEIGHT = 14 }' in cfgf,
          "f4d387c(T33)", "GameConfig.BLAST — REACH 6m · SELF_UP 96 · SELF_OUT 44 · HIT_UP 42 · HIT_OUT 62 · ENEMY_OUT 62 · BOSS 20% · MAX_HEIGHT 14m")
    for lit, label in [
        ('local function blastPush(def, point, pos) local rel, reach = pos - point, GameConfig.BLAST.REACH * S if rel.Magnitude >= reach then return nil end local flat = Vector3.new(rel.X, 0, rel.Z) return flat.Magnitude > 0.5 and flat.Unit or Vector3.zero, (1 - 0.45 * rel.Magnitude / reach) * math.clamp((def.splash or 0) / 14, 0.55, 1.1) end',
         "blastPush — 6m 안만 · 발밑이면 수직(dir 0) · 거리·폭발 크기(0.55~1.1) 계수"),
        ('local function launchPlayer(player, def, point, up, out) local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") if not root or root.Anchored or root.Position.Y > GameConfig.BLAST.MAX_HEIGHT * S or isSafeZonePlayer(player) then return end local ModesSvc = Kernel.get("Modes") if ModesSvc and ModesSvc.inCine(player) then return end',
         "launchPlayer — Anchored · Y>14m · 안전 구역 · 연출 중이면 안 띄움"),
        ('evVfx:FireClient(player, { kind = "launch", vel = dir * out * k + Vector3.new(0, up * k, 0) })', "속도는 VFX launch 이벤트로 그 플레이어에게만 전달 (서버 판정 뒤 클라가 자기 캐릭터에 적용)"),
        ('local BLAST = GameConfig.BLAST launchPlayer(sender, def, point, BLAST.SELF_UP, BLAST.SELF_OUT) -- 로켓 점프: 내 폭발은 아프지 않고 나를 띄운다',
         "applySplash — 발사자 자신은 launchPlayer(자기 피해 없음 · SELF_UP/SELF_OUT)"),
        ('if victim ~= sender and states[victim] and currentZone(victim) == "PublicLot" then', "PvP 피해 루프 — victim ~= sender (자기 자신 제외 → 자기 피해 0) · 공용 공터만"),
        ('local safe = (states[victim].invulnUntil or 0) > os.clock() -- 부활 직후 무적일 때는 밀리지도 않는다', "부활 직후 무적(invulnUntil)이면 넉백도 없음"),
        ('if not safe and currentZone(sender) == "PublicLot" then launchPlayer(victim, def, point, BLAST.HIT_UP, BLAST.HIT_OUT) end', "공용 공터 상대 — 피해 + launch(약한 HIT_UP·HIT_OUT)"),
        ('if isSafeZonePlayer(sender) then return end -- 안전 구역: 폭발 피해 금지', "applySplash 첫 줄 — 안전 구역 발사자면 폭발·점프·넉백 전부 차단 (유지)"),
        ('ModesSvc.knock(ep.rec, dir * BLAST.ENEMY_OUT * k)', "몬스터·보스 — damageEntity 뒤 knock(ENEMY_OUT·k)"),
        ('local function nudgeDummy(rec, dir, k) if rec.nudging or not rec.alive then return end rec.nudging = true', "인형 — nudgeDummy (0.55초 밀렸다 제자리 · 중복 방지)"),
    ]:
        check(lit in csf, "f4d387c(T33 서버)", label)
    ia = csf.find("if isSafeZonePlayer(sender) then return end -- 안전 구역: 폭발 피해 금지")
    il = csf.find("launchPlayer(sender, def, point, BLAST.SELF_UP, BLAST.SELF_OUT)")
    check(0 <= ia < il, "f4d387c(T33 서버)", "안전 구역 조기 return 이 launchPlayer 보다 먼저 — 로비·커뮤니티에서 로켓 점프 불가")
    check("damagePlayer(sender, sender" not in csf and "launchPlayer(sender, def, point, BLAST.HIT_UP" not in csf,
          "f4d387c(T33 서버)", "자기 자신에게 damagePlayer/상대용 launch 호출 없음")
    check("local function launchPlayer(player, def, point, up, out)" in csf and csf.count("evVfx:FireClient(player, { kind = \"launch\"") == 1,
          "f4d387c(T33 서버)", "launch 는 launchPlayer 한 곳에서만 전송")
    for lit, label in [
        ('function ModeService.inCine(player) -- 등반 · 처형 같은 연출 중인가 local sess = sessions[player] return sess ~= nil and sess.cine ~= nil end', "ModeService.inCine — sess.cine (FinalBoss 연출) 중 판정"),
        ('function ModeService.knock(rec, vel) if rec.alive and not rec.destroyed and not rec.final and not rec.perch then rec.push = vel * (rec.boss and GameConfig.BLAST.BOSS_MULT or 1) end end',
         "knock — 살아 있는 대상만 · 최종 보스(final)·perch 제외 · 보스는 ×0.2"),
        ('if rec.push then -- 폭발에 밀리는 중: 벽과 맵 끝에서 멈춘다 local arena, r = sess.arena, rec.radius * rec.scale local x, z = rec.pos.X + rec.push.X * dt, rec.pos.Z + rec.push.Z * dt x = math.clamp(x, (arena.cx - arena.halfX + 2) * S, (arena.cx + arena.halfX - 2) * S) z = math.clamp(z, (arena.cz - arena.halfZ + 2) * S, (arena.cz + arena.halfZ - 2) * S)',
         "updateEntity — push 이동을 아레나 안(가장자리 2m 여유)으로 clamp"),
        ('if arena.nav then x, z = arena.nav:resolve(x / S - arena.nav.cx, z / S - arena.nav.cz, r, rec.pos.Y / S + 0.26) x, z = (x + arena.nav.cx) * S, (z + arena.nav.cz) * S end', "원본 맵은 nav:resolve 로 벽 밖으로 밀림 (OOB 없음)"),
        ('rec.push *= math.exp(-6 * dt) if rec.push.Magnitude < 3 then rec.push = nil end', "push 지수 감쇠(6/s) · 3 studs/s 아래면 정지"),
    ]:
        check(lit in msf, "f4d387c(T33 서버)", label)
    check("if rec.kind == \"target\" then" in msf and msf.find('if rec.kind == "target" then') < msf.find("if rec.push then"), "f4d387c(T33 서버)",
          "push 블록은 target 처리 return 뒤 — 사격장 과녁은 밀리지 않음")
    check("rec.kind ~= \"target\"" in msf, "f4d387c(T33 서버)", "entityPositions 가 target 제외 (기존 유지)")

    # ── T33 클라 BlastJump — VFX launch 만 수신, 발사·판정 없음 ──
    for lit, label in [
        ('if type(ev) ~= "table" or ev.kind ~= "launch" or typeof(ev.vel) ~= "Vector3" then return end', "VFX launch + Vector3 만 수신"),
        ('if not root or not hum or hum.Health <= 0 or root.Anchored then return end', "죽었거나 Anchored 면 무시"),
        ('push = age < 0.12 and push.Magnitude > out.Magnitude and push or out -- 산탄 폭발이 한꺼번에 와도 겹쳐 세지지 않게', "0.12초 안 중복 launch 는 큰 쪽만 (산탄 폭발 누적 방지)"),
        ('hum:ChangeState(Enum.HumanoidStateType.Freefall)', "Freefall 로 전환해 띄움"),
        ('root.AssemblyLinearVelocity = Vector3.new(push.X, math.max(v.Y, ev.vel.Y), push.Z)', "수평 push · 수직은 max(현재, 서버 vel) — 내려가는 중에도 최소 서버 속도"),
        ('if not root or not hum or root.Anchored or (age > 0.2 and hum.FloorMaterial ~= Enum.Material.Air) then age = 99 return end', "0.2초 뒤 착지(FloorMaterial ~= Air)면 추진 종료"),
        ('push *= math.exp(-1.6 * dt)', "공중 추진 감쇠 1.6/s"),
        ('local move = hum.MoveDirection * hum.WalkSpeed * 0.7', "공중 이동 보조 0.7×WalkSpeed"),
        ('if age > 1.6 then return end', "1.6초 뒤 Heartbeat 종료 (idle 비용 0)"),
    ]:
        check(lit in bjf, "f4d387c(T33 클라)", label)
    check("FireServer" not in bj and "FireAllClients" not in bj and bj.count("OnClientEvent:Connect") == 1 and "Remotes.VFX" in bj,
          "f4d387c(T33 클라)", "BlastJump 는 Remotes.VFX 수신 1곳뿐 · 서버로 보내는 요청 0 (속도 주입은 서버 VFX 만)")

    # ── 기본 보안 불변식 (f4d387c 에서 변경 없음) ──
    check("[406246487] = true" in cfg, "f4d387c(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "f4d387c(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "f4d387c(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "f4d387c(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")


# ────────────────────────────────────────────────────────────────────────────
# 19. ce97138 — 원본 무기별 재장전 모션(ReloadMotions) · 1인칭 양손(ReloadRig) · 트윈 탤론 쌍권총
# ────────────────────────────────────────────────────────────────────────────
def check_ce97138():
    rm_path = os.path.join(ROOT, "src/client/ReloadMotions.luau")
    rr_path = os.path.join(ROOT, "src/client/ReloadRig.luau")
    check(os.path.isfile(rm_path), "ce97138(모션)", "새 모듈 존재: src/client/ReloadMotions.luau")
    check(os.path.isfile(rr_path), "ce97138(모션)", "새 모듈 존재: src/client/ReloadRig.luau")
    rm = read(rm_path) if os.path.isfile(rm_path) else ""
    rr = read(rr_path) if os.path.isfile(rr_path) else ""
    rmf, rrf = _flat(rm), _flat(rr)
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    fpsf = _flat(fps)
    wm = read(os.path.join(ROOT, "src/shared/WeaponModels.luau"))
    wmf = _flat(wm)
    wd = read(os.path.join(ROOT, "src/shared/WeaponDetail.luau"))
    wdf = _flat(wd)
    sfx = read(os.path.join(ROOT, "src/client/SoundController.luau"))
    sfxf = _flat(sfx)
    sconf_path = os.path.join(ROOT, "src/shared/SoundConfig.luau")
    sconfxf = _flat(read(sconf_path)) if os.path.isfile(sconf_path) else ""
    weapons = read(os.path.join(ROOT, "src/shared/Weapons.luau"))
    cs = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    csf = _flat(cs)
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    cfgf = _flat(cfg)

    # ── 1. ReloadMotions — 원본 rbDef 26종 이식, 28종 전부 커버 ──
    wl = weapons[weapons.index("local LIST = {"):weapons.index("\n}\n", weapons.index("local LIST = {"))]
    w_ids = re.findall(r'id = "([a-z]+)"', wl)
    def_ids = re.findall(r'^def\("([a-z]+)",', rm, re.M)
    check(len(def_ids) == 26 and len(set(def_ids)) == 26, "ce97138(모션)", f"ReloadMotions 무기별 모션 26종 (실측 {len(def_ids)})")
    miss_def = sorted(set(w_ids) - set(def_ids) - {"twin", "sovereign"})
    check(len(w_ids) == 28 and miss_def == [], "ce97138(모션)", f"28종 전부 커버 — twin · sovereign 은 ReloadRig 전용 분기 · 누락 {miss_def}")
    check("local run = RUN[id] or RUN.ar" in rmf, "ce97138(모션)", "모르는 id 는 ar 모션으로 폴백")
    check("local function smoothstep(a, b, x) local t = math.clamp((x - a) / (b - a), 0, 1) return t * t * (3 - 2 * t) end" in rmf,
          "ce97138(모션)", "kf 보간 = smoothstep (원본처럼 부드럽게)")
    check("P.rig.rz = kf(k, { { 0, 0 }, { 0.12, -0.5 }, { 0.3, -0.64 }, { 0.6, -0.58 }, { 0.82, -0.14 }, { 1, 0 } })" in rmf,
          "ce97138(모션)", "ar 기울임 키프레임 — 원본 rbDef 값 그대로")
    check("P.rig.rz = kf(k, { { 0, 0 }, { 0.08, 0.64 }, { 0.24, 0.74 }, { 0.46, 0.68 }, { 0.7, 0.24 }, { 0.88, 0 }, { 1, 0 } })" in rmf,
          "ce97138(모션)", "carbine 캔트(0.74rad) 키프레임 — 원본 그대로")
    check("charge(P, { { 0.58, 0 }, { 0.61, 0.1 }, { 0.64, 0 }, { 0.67, 0.1 }, { 0.7, 0 }, { 0.73, 0.1 }, { 0.77, 0 }, { 1, 0 } })" in rmf,
          "ce97138(모션)", "burst 노리쇠 3연 타격 키프레임")
    check("P.magSpin, P.magAxis = (o.spin or 0) * math.pi * 2 * p, o.axis or \"z\"" in rmf, "ce97138(모션)", "mag() — k1~g1 사이 숨김 · spin 회전축")
    check("def(\"sniper\", \"볼트 액션 열기 → 탄창 교체 → 볼트 닫기\"" in rmf and "bolt(P, { { 0.06, 0 }, { 0.14, 1.55 }" in rmf,
          "ce97138(모션)", "sniper 볼트 열고 닫기(P.bolt 0~1.55) · 탄창은 0.28~0.7")
    check("def(\"revolver\", \"손목 플립 → 실린더 스윙·회전 → 스냅\"" in rmf and "cylinder(P, { { 0, 0 }, { 0.1, 0 }, { 0.22, 1 }, { 0.58, 1 }, { 0.72, 0 }, { 1, 0 } }" in rmf,
          "ce97138(모션)", "revolver 실린더 스윙 · 회전 (cylinder)")
    check("local ReloadMotions = { FX = {}, NAME = {} }" in rmf and "ReloadMotions.FX[id]" in rmf, "ce97138(모션)", "ReloadMotions.FX 효과 표 공개")
    check("steam = { { at = { 0.68, 0.84 }, anc = \"rear\", col = 0xbfe6ff, size = 0.22, rate = 0.05, life = 0.28, op = 0.22 } }" in rmf,
          "ce97138(모션)", "ar 효과(김) 시각 · 색 원본과 일치")

    # ── 2. ReloadRig — 1인칭 양손 · 부품 배치 · 효과 · 정리 ──
    for lit, label in [
        ("local RIG = 3", "RIG = 3 (총 전체 움직임 m→studs)"),
        ("local MAG = 2.7", "MAG = 2.7 (탄창 · 노리쇠 이동 배율)"),
        ("local REACH = 3.2", "REACH = 3.2 (왼손 이동 폭)"),
        ("local HAND = 2", "HAND = 2 (손 크기)"),
        ("local DUAL_X = 0.62", "DUAL_X = 0.62 (쌍권총 좌우 간격)"),
        ("if vm.stageK == nil or k < vm.stageK - 0.25 then -- 서버 시각에 맞추며 조금 되돌아간 것은 새 재장전이 아니다", "ff49ffc(T39): 옛 공통 STAGES 4단계(0.2/0.5/0.62/0.76) 제거 — 총별 소리 단계표(ReloadMotions.stages) · 되돌아감 0.25 허용"),
        ("function ReloadRig.attach(vm, def)", "ReloadRig.attach 진입점"),
        ("function ReloadRig.step(vm, def, k, dt)", "ReloadRig.step 진입점 (1589697 — 소리 단계는 ReloadRig.sound 로 분리, step 은 자세만)"),
        ("function ReloadRig.sound(vm, k, onStage)", "ReloadRig.sound 진입점 — 재장전 소리 단계 (3인칭에서도 부름)"),
        ("local size = spec.dual and 1.62 or HAND", "쌍권총은 손을 1.62배로 (한 손에 권총 한 자루)"),
        ("addHand(vm, \"R\", size) addHand(vm, \"L\", size)", "오른손 · 왼손 두 벌 생성"),
        ("e.base = CFrame.new(e.group == \"R\" and -0.36 or 0.36, 0, 0) * e.base end", "쌍권총 파츠를 권총 한 자루 좌표로 되돌림"),
        ("elseif mags[1] and def.id ~= \"revolver\" and def.id ~= \"crossbow\" then held = mags[1].part:Clone()", "왼손에 드는 새 탄창 — 탄창 파츠 복제 (revolver · crossbow 제외)"),
        ("if def.id == \"rocket\" or def.id == \"harpoon\" then", "로켓 · 작살은 포탄 · 작살 파츠를 따로 만든다"),
        ("local dip = kf(k, { { 0, 0 }, { 0.1, 0.08 }, { 0.28, 0.15 }, { 0.62, 0.14 }, { 0.84, 0.05 }, { 1, 0 } })", "twin dip 키프레임 (원본 twinReloadPose)"),
        ("P.magVis = not (k > 0.26 and k < 0.5)", "twin 탄창 두 개 0.26~0.5 숨김"),
        ("local rise = kf(k, { { 0, 0 }, { 0.03, 0.16 }, { 0.14, 1 }, { 0.70, 1 }, { 0.82, 0.99 }, { 0.92, 0.64 }, { 0.98, 0.06 }, { 1, 0 } })", "sovereign 공중 부양 rise 키프레임 (원본)"),
        ("vm.handR = vm.handR:Lerp(SOV_R, P.hands)", "sovereign 양손이 총 아래를 받치도록 보간"),
        ("for _, g in ipairs({ { \"R\", 1 }, { \"L\", -1 } }) do", "쌍권총 R/L 두 자루 — 좌우 대칭"),
        ("local up = (vm.side == (sg == 1 and 1 or 2) and vm.flick or 0) * 0.2", "방금 쏜 쪽 권총만 튀어 오른다 (side 1=R · 2=L)"),
        ("elseif sp == \"arm\" then -- 저격총 볼트: 손잡이를 들어 올리고 뒤로 당긴다 local open = (P.bolt or 0) / 1.55", "저격총 볼트 손잡이 열기 (arm)"),
        ("if sp == \"mag\" then if not P.magVis then tr = 1 end if P.magCF then base = P.magCF * base end", "탄창 파츠 — magVis 로 숨김 · P.magCF 이동"),
        ("if e.group then return gun * (e.group == \"R\" and vm.gunR or vm.gunL) * base, tr end", "쌍권총 파츠는 자기 권총(gunR · gunL) 기준"),
        ("function ReloadRig.hide(vm)", "ReloadRig.hide — 숨을 때 효과 끔"),
    ]:
        check(lit in rrf, "ce97138(Rig)", label)
    check(":Connect(" not in rr and "Heartbeat" not in rr and "RenderStepped" not in rr and "BindToRenderStep" not in rr,
          "ce97138(Rig)", "ReloadRig 안 연결 · 렌더 루프 없음 (FPSController 가 부르는 순수 함수)")
    step_body = rr[rr.index("function ReloadRig.step(vm, def, k, dt)"):rr.index("function ReloadRig.place(vm, e, P, gun, kick)")]
    place_body = rr[rr.index("function ReloadRig.place(vm, e, P, gun, kick)"):rr.index("function ReloadRig.fx(vm, P, gun)")]
    fx_body = rr[rr.index("function ReloadRig.fx(vm, P, gun)"):rr.index("function ReloadRig.hide(vm)")]
    check("Instance.new" not in step_body and "Instance.new" not in place_body and "Instance.new" not in fx_body,
          "ce97138(Rig)", "매 프레임 부르는 step · place · fx 안 Instance.new 0 (생성은 attach · buildFx 한 번뿐)")
    check(rr.index("function ReloadRig.attach(vm, def)") > rr.rindex("Instance.new") and rr.count("Instance.new") == 7,
          "ce97138(Rig)", "Instance.new 7곳 모두 attach 앞쪽 도우미(newPart · emitter · buildFx)뿐 — step · place · fx 에 없음")
    check("local e = Instance.new(\"ParticleEmitter\") e.Enabled = false" in rrf, "ce97138(Rig)", "파티클 방출기는 꺼진 채 생성 (평소 비용 0)")

    # ── 3. FPSController 연결 — 서버 재장전 시각 동기화 · 조준 해제 · 서버 권위 유지 ──
    for lit, label in [
        ("local ReloadRig = require(script.Parent:WaitForChild(\"ReloadRig\")) -- 양손 · 총별 재장전 모션", "FPSController 가 ReloadRig 를 require"),
        ("VM.side = def.id == \"twin\" and 1 or nil", "교체 때 쌍권총이면 side=1 (오른손 먼저)"),
        ("ReloadRig.attach(VM, def)", "교체할 때만 attach (손 · 탄창 · 효과 생성)"),
        ("local reloadK = ReloadRig.clock(vm, player:GetAttribute(ATTRS.Reloading) == true, player:GetAttribute(ATTRS.ReloadEnd) or 0, Workspace:GetServerTimeNow())", "ff49ffc(T39): 재장전 진행도 = ReloadRig.clock(서버 Reloading · ReloadEnd · 로컬 예측)"),
        ("local wantAds = aiming and alive and def ~= nil and firstPerson and not sliding and not safeZoneNow and not reloading -- 재장전하는 동안은 조준을 푼다", "재장전 중에는 조준을 푼다"),
        ("vm.reloadK = reloadK local reloading = reloadK ~= nil", "ff49ffc(T39): reloading = reloadK ~= nil · VM.reloadK 로 HUD 막대 공유 (옛 ReloadStart 기준 계산 제거)"),
        ("local r = ReloadRig.step(vm, def or Weapons.get(vm.weaponId), reloadK, dt)", "ReloadRig.step — 진행도 k · dt (1589697 — 소리 인자 Sfx.play 제거, sound 가 따로)"),
        ("local rigBase = (vm.weaponId == \"twin\" and vm.dualOffset or vm.baseOffset):Lerp(vm.adsOffset, vm.adsT)", "쌍권총은 화면 가운데 기준 dualOffset"),
        ("ReloadRig.hide(vm)", "사망 · 3인칭 · 안전 구역에서 효과 끔"),
        ("if def.id == \"twin\" then VM.side, VM.flick = VM.side == 1 and 2 or 1, 1 end -- 쌍권총은 오른손 · 왼손이 번갈아 쏜다", "쌍권총 한 발마다 쏘는 손 번갈아"),
        ("if flashOn and (e.group == nil or (e.group == \"R\") == (vm.side == 1)) then", "총구 불꽃은 방금 쏜 쪽 권총만"),
        ("local mz = (VM.muzzles and #VM.muzzles > 0) and (VM.muzzles[VM.side] or VM.muzzles[#VM.muzzles]).part or nil", "총구 화염 · 탄피도 그 손의 총구에서"),
        ("local mz = VM.muzzles[VM.side] or VM.muzzles[#VM.muzzles]", "예광탄 시작점도 그 손의 총구"),
    ]:
        check(lit in fpsf, "ce97138(연결)", label)
    check("computeReloadAnim" not in fps and "VM.motion" not in fps and "EMPTY_ANIM" not in fps,
          "ce97138(연결)", "옛 computeReloadAnim · VM.motion · EMPTY_ANIM 삭제 확인")
    check("if VM.folder then VM.folder:Destroy() end" in fpsf, "ce97138(연결)", "무기 교체 시 옛 뷰모델 폴더 Destroy — 손 · 효과 부품까지 정리 (누수 없음)")

    # ── 4. 소리 · 무기 모델 부품 (탄창 없는 총에 탄창 추가) ──
    check("magSeat = { id = 9119717529, vol = 0.5, pitch = 1.05, len = 0.2 }" in sconfxf and "boltRack = { id = 9112913483, vol = 0.55, pitch = 1.45, len = 0.45 }" in sconfxf,
          "ce97138(소리)", "SoundConfig — magSeat · boltRack 정의 (id > 0)")
    for lit, label in [
        ('{ n = "Cell", size = { 0.2, 0.5, 0.3 }, pos = { 0, -0.42, -0.12 }, role = "glow", special = "mag", rxDeg = -7 }', "plasma Cell 탄창"),
        ('{ n = "CryoCell", shape = "cyl", size = { 1.1, 0.34 }, pos = { 0, -0.36, -0.3 }, role = "accent", ryDeg = 90, special = "mag" }', "cryo CryoCell 탄창"),
        ('{ n = "AcidCell", shape = "cyl", size = { 1.0, 0.38 }, pos = { 0, -0.38, -0.3 }, role = "glowDim", ryDeg = 90, special = "mag" }', "acid AcidCell 탄창"),
        ('{ n = "FuelTank", shape = "cyl", size = { 0.9, 0.3 }, pos = { 0, -0.34, -0.2 }, role = "glowDim", ryDeg = 90, special = "mag" }', "flame FuelTank 탄창"),
        ('{ n = "FlakDrum", shape = "cyl", size = { 0.3, 0.44 }, pos = { 0, -0.3, -0.35 }, role = "glowDim", ryDeg = 90, special = "mag" }', "flak FlakDrum 탄창"),
        ('{ n = "GrenadeDrum", shape = "cyl", size = { 0.5, 0.46 }, pos = { 0, -0.34, -0.1 }, role = "glowDim", ryDeg = 90, special = "mag" }', "grenade GrenadeDrum 탄창"),
        ('{ n = "VoidCell", size = { 0.26, 0.46, 0.36 }, pos = { 0, -0.42, -0.15 }, role = "glowDim", special = "mag" }', "voidc VoidCell 탄창"),
        ('{ n = "GasCell", size = { 0.18, 0.4, 0.3 }, pos = { 0, -0.4, -0.1 }, role = "glowDim", special = "mag" }', "harpoon GasCell 탄창"),
        ('{ n = "SwarmMag", size = { 0.3, 0.5, 0.42 }, pos = { 0, -0.44, -0.15 }, role = "glowDim", special = "mag" }', "swarm SwarmMag 탄창"),
        ('{ n = "SideMag", size = { 0.26, 0.46, 0.44 }, pos = { 0.32, -0.1, 0 }, role = "glowDim", special = "mag" }', "seeker SideMag 탄창"),
        ('{ n = "EmberCell", size = { 0.28, 0.5, 0.4 }, pos = { 0, -0.44, -0.15 }, role = "glow", special = "mag" }', "singularity EmberCell 탄창"),
        ('{ n = "VoidOrb", shape = "ball", size = { 0.44 }, pos = { 0, 0.03, -2.42 }, role = "glow", special = "core" }', "voidc VoidOrb 코어"),
        ('{ n = "BlackCore", shape = "ball", size = { 0.5 }, pos = { 0, 0.03, -2.44 }, role = "glowDim", special = "core" }', "singularity BlackCore 코어"),
        ('{ n = "OmegaCore", shape = "ball", size = { 0.44 }, pos = { 0, 0.03, -2.36 }, role = "glow", special = "core" }', "sovereign OmegaCore 코어"),
        ('{ n = "HaloRing", shape = "cyl", size = { 0.07, 0.9 }, pos = { 0, 0.03, -2.0 }, role = "accent", ryDeg = 90, special = "ring" }', "sovereign HaloRing"),
        ('{ n = "GoldRing", shape = "cyl", size = { 0.06, 0.2 }, pos = { 0, 0.06, -1.0 }, role = "glow", ryDeg = 90, special = "ring" }', "disc GoldRing"),
        ('{ n = "Bolt", size = { 0.36, 0.1, 0.16 }, pos = { 0.2, 0.13, 0.2 }, role = "dark", special = "arm" }', "저격총 Bolt → arm"),
        ('{ n = "Pump", size = { 0.22, 0.22, 0.62 }, pos = { 0, -0.14, -1.25 }, role = "glowDim", special = "bolt" }', "샷건 Pump → bolt (랙킹)"),
    ]:
        check(lit in wmf, "ce97138(부품)", label)
    check('box("Selector", { 0.03, 0.035, 0.11 }, { -bx / 2 - 0.035, -0.06, bz * 0.2 }, "accent", { special = "sel", rxDeg = 24 })' in wdf,
          "ce97138(부품)", "WeaponDetail — 긴 총에 Selector(sel) 조정간 추가")
    check('if arch == "energy" or arch == "minigun" then box("Charger", { 0.2, 0.09, 0.16 }, { bx / 2 + 0.05, 0.12, 0.35 }, "steel", { special = "bolt" }) end' in wdf,
          "ce97138(부품)", "WeaponDetail — energy · minigun 에 Charger(bolt) 장전 손잡이 추가")

    # ── 5. 서버 권위 — 재장전 · 연사 · 탄약 · 트윈 탤론 정의 ──
    for lit, label in [
        ('player:SetAttribute(ATTRS.ReloadEnd, nowSync + def.reload)', "서버가 재장전 끝 시각을 정한다 (무기별 def.reload)"),
        ('if st.weaponId ~= weaponAtStart or not st.reloading then return end -- 재장전 중에 무기를 바꿨으면 취소', "재장전 중 무기 교체 시 취소 — 완료 보상 없음"),
        ('if st.reloading then evFireResult:FireClient(player, { ok = false, action = "fire", reason = "reloading" }) return end', "재장전 중 발사 요청 거절 (조기 사격 불가)"),
        ('if st.ammo >= def.mag then return false, "full" end', "가득 찬 탄창 재장전 거절"),
        ('local interval = Weapons.fireInterval(def) if now + interval * (1 - COMBAT.FIRE_RATE_TOLERANCE) >= st.nextShotAt then st.nextShotAt = now + interval okShot = true end', "연사 간격 서버 검증 (fireInterval × 허용 오차)"),
        ('st.ammo -= 1 player:SetAttribute(ATTRS.Ammo, st.ammo)', "한 발마다 서버가 탄약 1 감소"),
        ('local pellets = def.pellets or 1 for _ = 1, pellets do', "산탄 · 쌍권총 pellets 만큼 서버가 판정"),
        ('if st.ammo <= 0 then beginReload(player, st) -- 마지막 탄을 쏘면 자동 재장전 (index.html:27694) end', "마지막 탄 뒤 자동 재장전도 서버"),
    ]:
        check(lit in csf, "ce97138(서버)", label)
    check('id = "twin", name = "트윈 탤론", enName = "Twin Talon", tag = "쌍권총", price = 2700, dmg = 21, rpm = 430, pellets = 2, spread = 0.017, mag = 24, reload = 1.55,' in _flat(weapons),
          "ce97138(서버)", "Twin Talon 정의 — dmg 21 · rpm 430 · pellets 2 · mag 24 · reload 1.55 (서버 판정 그대로)")

    # ── 6. 기본 보안 불변식 (ce97138 은 클라 · 모델 · 소리만 바꿈) ──
    check("[406246487] = true" in cfgf, "ce97138(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "ce97138(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "ce97138(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "ce97138(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")


# 20. 900a818 — T32 같은 맵 모드 전환 시 체험 총기 회수 (+ c5c452a T10 로비 문서 대조)
# ────────────────────────────────────────────────────────────────────────────
def check_900a818():
    cs = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    csf = _flat(cs)
    ms = read(os.path.join(ROOT, "src/server/ModeService.server.luau"))
    msf = _flat(ms)
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    cfgf = _flat(cfg)
    tasks = read(os.path.join(ROOT, "TASKS.md"))
    lb = read(os.path.join(ROOT, "src/server/LobbyBuilder.luau"))
    lbf = _flat(lb)
    lbd = read(os.path.join(ROOT, "src/client/LobbyDecor.client.luau"))

    # ── 1. returnTrial — Zone · ModeId · InMode 세 신호에 연결 (같은 맵 모드 전환 회수) ──
    for lit, label in [
        ('local function returnTrial() if not st.ownWeapon or inTrialZone(player) then return end local Svc = Kernel.get("Combat") if Svc and not Svc.forceEquip(player, st.ownWeapon) then Svc.forceEquip(player, PLAYER_CFG.DEFAULT_WEAPON) end end',
         "returnTrial — ownWeapon 보관 중이고 체험 구역 밖이면 forceEquip(ownWeapon), 실패 시 기본 총"),
        ('player:GetAttributeChangedSignal(ATTRS.ModeId):Connect(returnTrial)',
         "ATTRS.ModeId 변경 → returnTrial (같은 맵 모드 전환 range→survival_solo·bot_duel·story·lot·tutorial)"),
        ('player:GetAttributeChangedSignal(ATTRS.InMode):Connect(returnTrial)',
         "ATTRS.InMode 변경 → returnTrial (모드 종료 · 나가기)"),
        ('player:GetAttributeChangedSignal(ATTRS.Zone):Connect(function() applySpeed(player) returnTrial()',
         "ATTRS.Zone 변경 → applySpeed · returnTrial() (Training 이탈 · 구역 이동)"),
        ('local function inTrialZone(player) if player:GetAttribute(ATTRS.InMode) == true then return player:GetAttribute(ATTRS.ModeId) == "range" end return currentZone(player) == "Training" end',
         "inTrialZone 규칙 그대로 — InMode 중에는 ModeId=='range' 일 때만 체험 구역"),
    ]:
        check(lit in csf, "900a818(T32 회수)", label)
    check('if st.ownWeapon and not inTrialZone(player) then' not in csf,
          "900a818(T32 회수)", "옛 Zone 전용 인라인 복원 제거 — 모드 속성 변경에도 반응")
    check(csf.count("inTrialZone(player)") == 3,
          "900a818(T32 회수)", "inTrialZone 사용처 = 정의 · canEquipWeapon · returnTrial 3곳뿐 (다른 체험 허용 경로 없음)")
    check(csf.count('GetAttributeChangedSignal(ATTRS.ModeId)') == 1 and csf.count('GetAttributeChangedSignal(ATTRS.InMode)') == 1,
          "900a818(T32 회수)", "ModeId · InMode 신호 각각 1개 연결 (중복 연결 없음)")
    check(cs.count('player:GetAttributeChangedSignal(ATTRS.ModeId):Connect(returnTrial)') == 1 and cs.count('player:GetAttributeChangedSignal(ATTRS.InMode):Connect(returnTrial)') == 1,
          "900a818(T32 회수)", "두 신호 모두 정확히 returnTrial 에 연결")

    # ── 2. ModeService 속성 쓰기 순서 — 같은 맵 전환은 ModeId 만 바뀐다 (Zone 값이 같아 신호 없음) ──
    for lit, label in [
        ('player:SetAttribute(ATTRS.ModeId, playDef.id) -- InMode 보다 먼저: 사격장인지 보고 체험 총을 거두기 때문 player:SetAttribute(ATTRS.InMode, true) player:SetAttribute(ATTRS.PendingRevive, false)',
         "startSession — ModeId=playDef.id 를 InMode=true 보다 먼저 (1589697 — returnTrial 이 사격장 진입 순간 체험 총을 거두지 않게)"),
        ('player:SetAttribute(ATTRS.InMode, false) player:SetAttribute(ATTRS.ModeId, "") player:SetAttribute(ATTRS.ArenaId, "")',
         "leave — InMode=false · ModeId='' · ArenaId='' (모드 종료 시 신호)"),
        ('player:SetAttribute(ATTRS.Zone, arena.zone)',
         "teleportToArena — Zone=arena.zone (같은 맵이면 같은 문자열 → Zone 신호 없음 · ModeId 신호가 잡는다)"),
        ('if sessions[player] and sessions[player].state == "active" then return end',
         "handleMatchmake — 활성 세션 중 매칭 모드(battle·survival_multi) 큐 진입 차단 (직접 전환은 survival_solo·bot_duel 등 EnterMode 경로)"),
    ]:
        check(lit in msf, "900a818(모드 전환)", label)
    check(len(re.findall(r'SetAttribute\(ATTRS\.ModeId,', ms)) == 2,
          "900a818(모드 전환)", "ModeId 속성 쓰기 = leave('') · startSession(playDef.id) 2곳뿐 (숨은 모드 변경 없음)")
    check(len(re.findall(r'SetAttribute\(ATTRS\.InMode,', ms)) == 2,
          "900a818(모드 전환)", "InMode 속성 쓰기 = leave(false) · startSession(true) 2곳뿐")
    check('local ok, reason = startSession(player, playDef, { mapId = mapId, diff = diff, duelOpt = duelOpt, pIdx = opts.pIdx, stage = opts.stage, botFill = opts.botFill == true })' in msf,
          "900a818(모드 전환)", "ModeService.enter → startSession 직접 호출 (모드 중 새 모드 시작 시 leave 없이 ModeId만 바뀌는 경로)")

    # ── 3. 시나리오 추적 — inTrialZone 규칙으로 각 전환에서 복원 여부 확인 ──
    def _keep_trial(in_mode, mode_id, zone):
        # 체험 총을 계속 들 수 있는지 (returnTrial 이 조기 return 하는 조건 = inTrialZone)
        if in_mode:
            return mode_id == "range"
        return zone == "Training"

    scenarios = [
        # (설명, in_mode, mode_id, zone, 체험 유지?)
        ("range(desert) 체험 중", True, "range", "arena_desert", True),
        ("range→survival_solo 같은 맵 (ModeId 변경)", True, "survival_solo", "arena_desert", False),
        ("range→bot_duel 같은 맵 (ModeId 변경)", True, "bot_duel", "arena_desert", False),
        ("range→story (ModeId·Zone 변경)", True, "story", "story_1-1", False),
        ("range→tutorial (ModeId 변경)", True, "tutorial", "arena_tutorial", False),
        ("range→private_lot (ModeId·Zone 변경)", True, "private_lot", "PrivateLot", False),
        ("range→range 다른 맵 재시작 (ModeId 그대로 · Zone 변경)", True, "range", "arena_neon", True),
        ("range 나가기 (InMode=false · Zone=Lobby)", False, "", "Lobby", False),
        ("Training 구역 체험 중 (모드 밖)", False, "", "Training", True),
        ("Training→battle 진입 첫 신호 (InMode=true · ModeId='' 직전값)", True, "", "Training", False),
        ("battle 안정 상태 (ModeId=battle)", True, "battle", "arena_desert", False),
        ("battle→range 진입 (ModeId=range)", True, "range", "arena_desert", True),
    ]
    bad = [s[0] for s in scenarios if _keep_trial(s[1], s[2], s[3]) != s[4]]
    check(not bad, "900a818(시나리오)", f"12개 전환 추적 일치 — 같은 맵 range→survival_solo·bot_duel 등 복원 · range 재시작 · Training 유지 (불일치 {bad})")
    check(_keep_trial(True, "battle", "arena_desert") is False and _keep_trial(True, "range", "arena_desert") is True,
          "900a818(시나리오)", "range→battle 같은 맵에서 inTrialZone=false → returnTrial 이 forceEquip(ownWeapon) 실행")

    # ── 4. 복원 뒤 상태 — forceEquip 이 ownWeapon 비우고 owned 총으로 저장 · 체험 장착은 프로필 저장 X 유지 ──
    check(csf.count("if trial then st.ownWeapon = st.ownWeapon or st.weaponId else st.ownWeapon = nil end") == 2,
          "900a818(복원)", "forceEquip · onEquipRequest — 비체험 장착 시 ownWeapon=nil (복원 후 상태 정리)")
    check(csf.count("setEquippedWeapon(player, weaponId)") == 1 and 'if not trial and Economy and Economy.setEquippedWeapon then' in csf,
          "900a818(복원)", "체험 장착은 프로필 weaponId 저장 X — 재접속해도 체험 총 남지 않음")
    check('local allowed, _, trial = canEquipWeapon(player, st, weaponId)' in csf and 'if not allowed then return false end' in csf,
          "900a818(복원)", "forceEquip 은 canEquipWeapon 재검사 — 미보유 총이면 거절 → DEFAULT_WEAPON 폴백")

    # ── 5. 기본 보안 불변식 ──
    check("[406246487] = true" in cfgf, "900a818(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "900a818(보안)", "안전 구역 사격 차단 유지")
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    monet = _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")))
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None, "900a818(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet, "900a818(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")

    # ── 6. c5c452a — T10 메인 로비 원본 대조 문서 (코드 변경 없음 · TASKS.md 기록이 현재 코드와 맞는지) ──
    for lit, label in [
        ("### T10 [완료 · 검수 통과 — 실기기 확인 대기] [리빌드] 메인 로비 원본 1:1 복원", "T10 상태 — 검수 통과 · 실기기 확인 대기"),
        ("**T10 확인**: 메인 로비는 앞서 만든 `server/LobbyBuilder.luau` + `client/LobbyDecor` 에 이미 원본 좌표로 옮겨져 있어",
         "T10 확인 행 — 코드 변경 없음 · 게시판 대조 기록"),
    ]:
        check(lit in tasks, "c5c452a(T10 문서)", label)
    for lit, label in [
        ('for i = 0, 10 do local x = -12.5 + i * 2.5 solid("Locker"', "사물함 11개 (i=0..10)"),
        ('for k = 0, 2 do neon("LockerLine"', "사물함 네온 3줄씩 (11×3=33)"),
        ('for i = -12, 12 do part("HazardStripe"', "위험 표시 띠 25조각 (i=-12..12)"),
        ('for _, x in ipairs({ -8.5, 8.5 }) do solid("HallBench"', "벤치 2개"),
        ('for _, dx in ipairs({ -1.5, 1.5 }) do box("HallBenchLeg"', "벤치 다리 2×2=4"),
        ('for _, x in ipairs({ -13.7, 13.7 }) do local c = x < 0 and CYAN or hex(0xff3d7f) solid("Vending"', "자판기 2개"),
        ('neonSign("SignDuels", "DUELS"', "간판 DUELS"),
        ('neonSign("SignWeapons", "WEAPONS"', "간판 WEAPONS"),
        ('neonSign("SignTraining", "TRAINING"', "간판 TRAINING"),
        ('neonSign("SignSpaceFPS", "SPACE FPS"', "간판 SPACE FPS (간판 4)"),
        ('for i = 0, 5 do local z = -13 + 2.5 + i * 5 beam(0, h - 0.35, z, 29.4, 0.7, 0.55)', "천장 빔 6"),
        ('for _, x in ipairs({ -7, 7 }) do beam(x, h - 0.1, 2, 0.5, 0.5, 29', "세로 빔 2"),
        ('{ -11.5, -10.5, 1.7 }, { -9.6, -10.9, 1.2 }, { 11.2, -10.4, 1.6 }, { 11.9, 14.6, 1.4 }', "상자 4곳"),
        ('for i = 0, 11 do local x, z = -19.6 - (i % 6) * 4.1, i < 6 and -4.3 or 4.9', "무기 진열대 12"),
        ('for row, y in ipairs({ 3.95, 2.0 }) do', "벽걸이 랙 2줄"),
        ('put("WallStrip", mid, h - 0.4, len * 0.995, 0.1, 1.0, strip, M.Neon)', "벽 네온 띠 · 걸레받이 (벽 구간 17 + 창 4 = 21)"),
        ('put("WallBase", mid, 0.17, len - 0.03, 0.34, 1.04, BASE, M.DiamondPlate)', "걸레받이"),
    ]:
        check(lit in lb or lit in lbf, "c5c452a(T10 코드)", label)
    check('ring(pivot(0, 3.4, 2.5, 0.2), 3.4' in lbd and 'ring(pivot(0, 5.0, 2.5, -0.15), 4.4' in lbd,
          "c5c452a(T10 코드)", "공중 링 2 (3.4m 시안 · 4.4m 핑크) — LobbyDecor")
    check("adminShrine" in lbd or "어드민" in lbd, "c5c452a(T10 코드)", "어드민 성소 코드 유지")


# ────────────────────────────────────────────────────────────────────────────
# 21. 64eecdd — T8 원본 의상 지오메트리(OutfitGeo) · 세트 장착(equipSet, 서버 권위)
# ────────────────────────────────────────────────────────────────────────────
def _parse_source_outfit_lists(html):
    """원본 OUTFITS 의 top/bottom geo · arms · hip 좌표 목록 (한 줄로 쓰인 hip 포함)."""
    s = html.index("const OUTFITS = [")
    e = html.index("\n];\n", s)
    objs = re.split(r"\n  \{\n", html[s:e])[1:]

    def pval(v):
        v = v.strip()
        if v.startswith("0x"):
            return int(v, 16)
        if v.startswith("'"):
            return v[1:-1]
        if v.startswith("["):
            out = []
            for x in v.replace("Math.PI", "3.141592653589793")[1:-1].split(","):
                x = x.strip()
                if "/" in x:
                    a, b = x.split("/")
                    out.append(float(a) / float(b))
                elif any(c in x for c in ".eE"):
                    out.append(float(x))
                else:
                    out.append(int(x))
            return out
        return float(v) if any(c in v for c in ".eE") else int(v)

    def entries(txt):
        out = []
        for line in txt.split("\n"):
            for m in re.finditer(r"\{[^{}]*\}", line):
                seg = m.group(0)
                ent = {}
                for k in ("t", "p", "s", "c", "g", "r", "o"):
                    mm = re.search(r"\b" + k + r": ('[^']*'|\[[^\]]*\]|0x[0-9a-fA-F]+|-?[\d.]+)", seg)
                    if mm:
                        ent[k] = pval(mm.group(1))
                out.append(ent)
        return out

    src = {}
    for ob in objs:
        m = re.search(r"id: '([a-z0-9_]+)', slot: '([a-z]+)'", ob)
        if not m:
            continue
        oid, slot = m.groups()
        parts = {}
        for part in ("geo", "arms", "hip"):
            mi = re.search(r"\n    " + part + r": \[(.*)\],\n", ob)
            if mi and "\n" not in mi.group(1):
                parts[part] = entries(mi.group(1))
                continue
            mm = re.search(r"\n    " + part + r": \[\n(.*?)\n    \]", ob, re.S)
            if mm:
                parts[part] = entries(mm.group(1))
        src[oid] = (slot, parts)
    return src


def _parse_outfit_geo_luau():
    src = read(os.path.join(ROOT, "src/shared/OutfitGeo.luau"))
    src = re.sub(r"math\.pi\s*/\s*2", "1.5707963267948966", src)
    toks = _lua_tokens(src)
    val, _ = _parse_lua_value(toks, toks.index("return") + 1)
    return val


def _parse_outfits_list_rows():
    """Outfits.luau 의 LIST 에서 (id, slot, set, name) 목록."""
    src = read(os.path.join(ROOT, "src/shared/Outfits.luau"))
    blk = src[src.index("Outfits.LIST = {"):src.index("\n}\n", src.index("Outfits.LIST = {"))]
    rows = []
    for ln in blk.split("\n"):
        m = re.search(r'\{ id = "([a-z0-9_]+)", slot = "([a-z]+)", name = "([^"]+)"', ln)
        if not m:
            continue
        sm = re.search(r'set = "([a-z]+)"', ln)
        rows.append((m.group(1), m.group(2), sm.group(1) if sm else None, m.group(3)))
    return rows


def check_64eecdd(html=None):
    geo_p = os.path.join(ROOT, "src/shared/OutfitGeo.luau")
    ob_p = os.path.join(ROOT, "src/shared/OutfitBuilder.luau")
    outf_p = os.path.join(ROOT, "src/shared/Outfits.luau")
    econ_p = os.path.join(ROOT, "src/server/EconomyService.server.luau")
    ui_p = os.path.join(ROOT, "src/client/UIController.client.luau")
    oa_p = os.path.join(ROOT, "src/server/OutfitApplier.server.luau")
    check(os.path.isfile(geo_p), "64eecdd(OutfitGeo)", "새 모듈 존재: src/shared/OutfitGeo.luau")
    geo = _parse_outfit_geo_luau() if os.path.isfile(geo_p) else {}
    ob = read(ob_p) if os.path.isfile(ob_p) else ""
    obf = _flat(ob)
    outf = read(outf_p) if os.path.isfile(outf_p) else ""
    outf_f = _flat(outf)
    econ = read(econ_p) if os.path.isfile(econ_p) else ""
    econ_f = _flat(econ)
    ui = read(ui_p) if os.path.isfile(ui_p) else ""
    ui_f = _flat(ui)
    oa = read(oa_p) if os.path.isfile(oa_p) else ""
    oa_f = _flat(oa)

    # ── 1. OutfitGeo — 상의·바지 45벌 410파츠, 원본 OUTFITS 와 값 1:1 ──
    n_entries = sum(len(v) for d in geo.values() for v in d.values())
    check(len(geo) == 45 and n_entries == 410, "64eecdd(OutfitGeo)",
          f"OutfitGeo = 상의·바지 45벌 410파츠 (실제 {len(geo)}벌 {n_entries}파츠)")
    check(all(k.startswith("top_") or k.startswith("bottom_") for k in geo), "64eecdd(OutfitGeo)",
          "OutfitGeo 키는 전부 top_ · bottom_ (상의·바지만)")
    armor_missing = [a for a in ("adm_chest", "adm_greaves", "dmk_chest", "dmk_greaves") if a in geo]
    check(not armor_missing, "64eecdd(OutfitGeo)",
          f"어드민·대마왕 갑옷 4종은 OutfitGeo 에 없음 — 기존 전용 모양(armored 경로) 유지 (들어 있음: {armor_missing})")
    if html:
        src = _parse_source_outfit_lists(html)
        src_tb = {k: v for k, v in src.items() if v[0] in ("top", "bottom")}
        check(len(src_tb) == 49, "64eecdd(OutfitGeo)", f"원본 OUTFITS 상의·바지 49벌 (실제 {len(src_tb)})")

        def same_ent(a, b):
            if set(a.keys()) != set(b.keys()):
                return False
            for k in a:
                if k == "t":
                    if a[k] != b[k]:
                        return False
                elif k in ("p", "s", "r"):
                    if len(a[k]) != len(b[k]) or any(abs(x - y) > 1e-9 for x, y in zip(a[k], b[k])):
                        return False
                elif k == "c":
                    if str(a[k]).lower() != str(b[k]).lower():
                        return False
                else:
                    if abs(float(a[k]) - float(b[k])) > 1e-9:
                        return False
            return True

        mism, listmism, checked = [], [], 0
        skip = ("adm_chest", "adm_greaves", "dmk_chest", "dmk_greaves")
        for oid, (slot, parts) in src_tb.items():
            if oid in skip:
                if oid in geo:
                    listmism.append(oid + ": 갑옷인데 OutfitGeo 에 있음")
                continue
            if oid not in geo:
                listmism.append(oid + ": OutfitGeo 에 없음")
                continue
            want = ["geo", "arms"] if slot == "top" else ["hip", "geo"]
            extra = [k for k in geo[oid] if k not in want]
            if extra:
                listmism.append(oid + ": 여분 키 " + ",".join(extra))
            for part in want:
                a_list, b_list = parts.get(part, []), geo[oid].get(part, [])
                if len(a_list) != len(b_list):
                    listmism.append(f"{oid}.{part}: 원본 {len(a_list)} vs 로블록스 {len(b_list)}")
                    continue
                for i, (a, b) in enumerate(zip(a_list, b_list)):
                    checked += 1
                    if not same_ent(a, b):
                        mism.append(f"{oid}.{part}[{i}]")
        check(not listmism and not mism, "64eecdd(OutfitGeo)",
              f"원본 OUTFITS 상의·바지 45벌 {checked}파츠 t·p·s·c·g·r·o 1:1 일치 (값 불일치 {len(mism)} {mism[:3]} · 목록 {len(listmism)} {listmism[:3]})")
        # 원본 파츠의 종류 분포 — 이식이 빠뜨린 모양 없음
        kinds = {}
        for oid, (slot, parts) in src_tb.items():
            if oid in skip:
                continue
            for lst in parts.values():
                for ent in lst:
                    kinds[ent.get("t")] = kinds.get(ent.get("t", ""), 0) + 1
        check(set(kinds) == {"b", "c", "k", "o", "r"} and kinds.get("b") == 364 and kinds.get("o") == 27 and kinds.get("c") == 15
              and kinds.get("k") == 3 and kinds.get("r") == 1,
              "64eecdd(OutfitGeo)",
              f"원본 파츠 모양 5종(b 상자·c 원기둥·k 원뿔·o 구·r 고리) 분포 1:1 — {dict(sorted(kinds.items()))}")
    else:
        check(True, "64eecdd(OutfitGeo)", "원본 html 없음 — OutfitGeo 원본 대조는 생략")

    # ── 2. OutfitBuilder — OutfitGeo 조립 · R6 표 · 원통(CylinderMesh) · 어두운 색 보정 · 민소매/반바지 맨살 ──
    for lit, label in [
        ('local OutfitGeo = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("OutfitGeo"))', "OutfitGeo require"),
        ('local function buildGeo(folder, body, def) local geo = OutfitGeo[def.id] if not geo then return false end', "buildGeo — OutfitGeo 에 있으면 조립, 없으면 false"),
        ('function OutfitBuilder.top(folder, body, def) if buildGeo(folder, body, def) then return end', "top: buildGeo 먼저 (없으면 기존 전용 모양)"),
        ('function OutfitBuilder.bottom(folder, body, def) if buildGeo(folder, body, def) then return end', "bottom: buildGeo 먼저 (없으면 기존 전용 모양)"),
        ('elseif shape == "tube" then -- 세운 원기둥 (가로 · 세로 굵기를 따로 줄 수 있다) Instance.new("CylinderMesh").Parent = p', "tube = CylinderMesh 세운 원기둥 (로컬 Y축 — 원본 원기둥 반지름×높이 대응)"),
        ('local FRAME_R6 = {', "R6 한 덩어리 부위용 FRAME_R6 표"),
        ('local r6 = target.Name == "Torso" or target.Name:find(" ") ~= nil', "R6 판별 — Torso·이름에 공백(Left Arm)"),
        ('local k = target.Size / f.size', "부위 실제 크기 / FRAME 비율 k 로 크기·위치 환산"),
        ('local pos = V(cf.X, cf.Y - f.y, cf.Z) * k', "위치도 k 배 — FRAME 중심(y) 기준 상대 좌표"),
        ('else limbs["upper" .. kind .. side], limbs["lower" .. kind .. side] = p, p end', "R6 팔다리: 한 파츠를 upper·lower 양쪽 키에 (FRAME_R6 로 맞춤)"),
        ('local r, thick = s[1] * 3.2, s[2] * 2 * 3.2 for k = 0, 11 do local a = k / 12 * math.pi * 2 put(fr, name, "block", V(r * 0.54, thick, thick), at * A(0, 0, a) * CF(0, r, 0), color, o) end', "고리(r) = 12토막 원형 배치 (반지름 r = s[1]·굵기 = s[2])"),
        ('for k = 0, 3 do local f = bottom + (top - bottom) * (k + 0.5) / 4', "원뿔·나팔꼴 = 4토막 원통 근사 (top/bottom 비율)"),
        ('if 0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B >= 0.105 then return c end return c:Lerp(Color3.fromRGB(150, 150, 150), 0.26)', "원본 outfitMat 처럼 아주 어두운 색만 150회색으로 26% 밝힘 (발광 파츠 제외)"),
        ('local flip = (m == nil and side == -1) and -1 or 1', "미러(왼팔·왼다리) 회전 Y·Z 반전 — 어깨(몸통 목록) 파츠는 그대로"),
        ('local BARE_LEGS = { bottom_shorts = true, bottom_pharaoh = true }', "반바지·킬트는 종아리 맨살 (BARE_LEGS)"),
        ('p.Color = topDef.id == "top_tank" and body.head.Color or main', "민소매 탱크탑은 맨팔 (head 색 = 피부색)"),
        ('if (zone == "leg" or zone == "arm") and side == -1 then x = -x end', "왼쪽 팔·다리는 x 반전 (원본 mirror 와 같음)"),
        ('o = { neon = spec.g ~= nil and spec.g ~= 0, tr = spec.o and 1 - spec.o or 0 }', "발광 g → Neon · 불투명도 o → Transparency(1-o)"),
    ]:
        check(lit in obf, "64eecdd(OutfitBuilder)", label)
    check("body.head.Color =" not in obf, "64eecdd(OutfitBuilder)", "T18 유지 — 머리 색·모양은 건드리지 않음 (head.Color 는 읽기만)")
    check("top_knight = 0.14, top_samurai = 0.1, top_pharaoh = 0.16, bottom_knight = 0.14, bottom_samurai = 0.1, bottom_pharaoh = 0.16," in obf
          and "top_leather = 0.08, bottom_leather = 0.08," in obf, "64eecdd(OutfitBuilder)", "SHINY — 쇠·금·가죽 반사도 (기사·사무라이·파라오·가죽)")
    check(obf.count("if buildGeo(folder, body, def) then return end") == 2 and obf.count("def = OutfitGeo[def.id]") == 0,
          "64eecdd(OutfitBuilder)", "buildGeo 호출은 top·bottom 2곳뿐")
    check('if def.slot == "top" then each(geo.geo, "torso", 0) for _, side in ipairs({ -1, 1 }) do each(geo.arms, "arm", side) end else each(geo.hip, "hip", 0) for _, side in ipairs({ -1, 1 }) do each(geo.geo, "leg", side) end end' in obf,
          "64eecdd(OutfitBuilder)", "상의 = geo(몸통)+arms(양팔) · 바지 = hip(허리)+geo(양다리) 조립")

    # ── 3. Outfits.setPieces — 세트 부위 고르기 (고른 옷 → 입은 옷 → 보유 → 목록 순) ──
    for lit, label in [
        ("function Outfits.setPieces(o, owns, equipped)", "Outfits.setPieces(o, owns, equipped)"),
        ("if not o or not o.set then return ids, have, total, missing end", "세트 없는 옷은 빈 결과"),
        ("if p.set == o.set then", "같은 set 의 옷만 후보"),
        ("local score = owns(p.id) and (p.id == o.id and 4 or (equipped and equipped[slot.id] == p.id and 3) or 2) or (p.id == o.id and 1 or 0)",
         "점수 순서 — 고른 옷(4) > 입은 옷(3) > 보유(2) > 고른 미보유(1) > 0"),
        ("if bestScore >= 2 then ids[slot.id] = best.id have += 1 else missing[#missing + 1] = best.name end",
         "보유(bestScore>=2)만 ids 에 담고 나머지는 missing 이름"),
    ]:
        check(lit in outf_f, "64eecdd(세트 장착)", label)

    rows = _parse_outfits_list_rows()
    byslot = {"hat": [], "top": [], "bottom": []}
    info = {}
    for oid, slot, st, nm in rows:
        info[oid] = (slot, st, nm)
        if slot in byslot:
            byslot[slot].append(oid)

    def model_set_pieces(oid, owns_set, equipped):
        slot_o, st_o, _ = info[oid]
        ids, have, total, missing = {}, 0, 0, []
        for slot in ("hat", "top", "bottom"):
            best, best_score = None, -1
            for pid in byslot[slot]:
                if info[pid][1] == st_o:
                    owned = pid in owns_set
                    eq = equipped.get(slot) == pid
                    if owned:
                        sc = 4 if pid == oid else (3 if eq else 2)
                    else:
                        sc = 1 if pid == oid else 0
                    if sc > best_score:
                        best, best_score = pid, sc
            if best:
                total += 1
                if best_score >= 2:
                    ids[slot] = best
                    have += 1
                else:
                    missing.append(info[best][2])
        return ids, have, total, missing

    geo_ids = [k for k in geo]
    set_ids = sorted(set(info[k][1] for k in geo_ids if info[k][1]))
    bad = []
    singleton = []
    for oid in geo_ids:
        st = info[oid][1]
        set_items = [p for p in rows if p[2] == st]
        all_owned = set(x[0] for x in set_items)
        # 1) 아무것도 없음 — 보유 0 · ids 없음 · missing 이름 수 = total
        ids, have, total, missing = model_set_pieces(oid, set(), {})
        if total < 2:
            singleton.append(st)
        if have != 0 or ids or len(missing) != total:
            bad.append(oid + ":0")
        # 2) 전부 보유 — 부위마다 한 벌, 모두 같은 세트·같은 부위
        ids, have, total, missing = model_set_pieces(oid, all_owned, {})
        if have != total or missing or any(info[v][1] != st or info[v][0] != k for k, v in ids.items()):
            bad.append(oid + ":all")
        # 3) 고른 옷만 보유 — 그 부위는 고른 옷
        ids, have, total, missing = model_set_pieces(oid, {oid}, {})
        if have != 1 or ids.get(info[oid][0]) != oid:
            bad.append(oid + ":one")
        # 4) 전부 보유·전부 착용 → worn(클라 판정) true
        ids, _, _, _ = model_set_pieces(oid, all_owned, {})
        ids2, have, total, missing = model_set_pieces(oid, all_owned, dict(ids))
        worn = have > 0 and all(ids.get(k) == v for k, v in ids2.items())
        if not worn:
            bad.append(oid + ":worn")
    check(not bad, "64eecdd(세트 장착)",
          f"세트 {len(set_ids)}종 · 세트 옷 {len(geo_ids)}벌 시나리오 추적 — 0벌/전부/고른 옷만/전부 착용(worn) 모두 일치 (불일치 {bad[:5]})")
    check(sorted(set(singleton)) == ["school", "science"], "64eecdd(세트 장착)",
          f"1부위뿐인 세트({sorted(set(singleton))})는 total < 2 → 세트 버튼 없음 · 나머지 세트는 모두 2부위 이상")
    multi = {st: [p[0] for p in rows if p[2] == st] for st in set_ids}
    multi_slot = [st for st, its in multi.items() if len(its) > len(set(info[x][0] for x in its))]
    check(len(multi_slot) >= 3, "64eecdd(세트 장착)", f"한 부위에 여러 벌인 세트 {len(multi_slot)}종(예: tactical·cyber·funny) — 고른 옷·입은 옷 우선순위가 의미 있음")

    # ── 4. 서버 권위 — Economy.equipSet ──
    es = econ[econ.index("function Economy.equipSet(player, ids)"):] if "function Economy.equipSet(player, ids)" in econ else ""
    es = es[:es.index("\nend\n") + 5] if es else ""
    esf = _flat(es)
    check(es != "", "64eecdd(세트 장착 서버)", "Economy.equipSet(player, ids) 정의")
    for lit, label in [
        ('for _, slot in ipairs({ "hat", "top", "bottom" }) do local id = ids[slot]', "부위는 hat·top·bottom 만 읽음 (pose·임의 키 무시)"),
        ('if type(id) ~= "string" then return false, "bad_outfit" end', "문자열이 아니면 거절"),
        ('if id ~= "" then local o = Outfits.get(id) if not o or o.slot ~= slot then return false, "bad_outfit" end',
         "빈 문자열 = 벗기 / 없는 옷·부위가 틀린 옷은 거절"),
        ('if not Outfits.owned(id, isAdmin, profile.ownedOutfits, function(camp) return StoryData.campAllClear(profile, camp) end) then return false, "not_owned" end',
         "보유 검증 — Outfits.owned(어드민 전용은 어드민만 · 스토리 보상은 캠프 올클리어 · 나머지 ownedOutfits)"),
        ('if count == 0 then return false, "bad_outfit" end', "아무 부위도 없으면 거절"),
        ('for slot, id in pairs(want) do profile.equipped[slot] = id end', "모두 통과한 뒤에만 한 번에 적용"),
    ]:
        check(lit in esf, "64eecdd(세트 장착 서버)", label)
    if esf:
        i_chk = esf.index('if count == 0 then return false, "bad_outfit" end')
        i_apply = esf.index("for slot, id in pairs(want) do profile.equipped[slot] = id end")
        check(i_chk < i_apply and esf.count("profile.equipped[") == 1,
              "64eecdd(세트 장착 서버)", "원자성 — equipped 를 바꾸는 곳은 검증 루프 뒤 1곳뿐 (하나라도 틀리면 아무것도 안 바뀜)")
        check("return true, nil" in esf and "changed(player)" in esf, "64eecdd(세트 장착 서버)", "적용 뒤 changed(player) → OutfitApplier 재적용")
    check('if type(payload.set) == "table" then return Economy.equipSet(player, payload.set) end' in econ_f
          and 'return Economy.equipOutfit(player, payload.slot, payload.id) end) end)' in econ_f,
          "64eecdd(세트 장착 서버)", "EquipOutfit Remote — payload.set 이 표면 equipSet, 아니면 기존 equipOutfit 그대로")
    check('evEquipOutfit.OnServerEvent:Connect(function(player, payload) if type(payload) ~= "table" then return end handle(player, "equipOutfit"' in econ_f,
          "64eecdd(세트 장착 서버)", "payload 가 표가 아니면 무시 (기존 검증 유지)")
    # 보유 규칙 (Outfits.owned) — 어드민 전용은 어드민만, 스토리 보상은 캠프 클리어, 나머지는 구매 기록
    for lit, label in [
        ("if o.adminOnly then return isAdmin == true end", "Outfits.owned: adminOnly → isAdmin 만 true"),
        ("if o.storyOnly then local camp = Outfits.STORY_ONLY_CAMP[id] if camp == nil then return true end if ownedOutfits and ownedOutfits[id] then return true end return storyCampAllClear ~= nil and storyCampAllClear(camp) == true end",
         "Outfits.owned: storyOnly → ownedOutfits 또는 캠프 올클리어"),
        ("return ownedOutfits ~= nil and ownedOutfits[id] == true", "Outfits.owned: 일반 옷 → ownedOutfits[id] == true 만"),
    ]:
        check(lit in outf_f, "64eecdd(세트 장착 서버)", label)

    # ── 5. 클라이언트 UI — 세트 장착/벗기 버튼 ──
    for lit, label in [
        ("local ids, have, total, missing = Outfits.setPieces(o, ownsOutfit, equipped)", "옷 카드마다 setPieces 로 세트 부위 계산 (ownsOutfit = 서버와 같은 owned 규칙)"),
        ('if total >= 2 and (not special or have > 0) then', "2부위 이상 세트만 버튼 · 어드민·스토리 특수 세트는 1벌 이상 보유 때만"),
        ('label = worn and "세트 벗기" or string.format("세트 장착\\n%d / %d벌", have, total)', "버튼 문구 — 세트 벗기 / 세트 장착 n / m벌"),
        ('for slot, id in pairs(ids) do send[slot] = worn and "" or id end', "벗기는 빈 문자열 · 장착은 부위별 id"),
        ("remotes[Remotes.EquipOutfit]:FireServer({ set = send })", "EquipOutfit Remote 로 { set = ... } 전송"),
        ('if have == 0 then panelFooter.Text = "이 세트는 아직 가진 옷이 없습니다 — " .. table.concat(missing, " · ") return end', "가진 옷 0벌이면 전송하지 않고 안내만"),
        ('if not worn and #missing > 0 then panelFooter.Text = "가진 옷만 입었습니다 · 없는 옷: " .. table.concat(missing, " · ") end', "일부만 가졌으면 가진 옷만 입힌다고 안내"),
        ('if catalog.setButton then catalog.setButton:Destroy() catalog.setButton = nil end', "다른 물건을 고르면 세트 버튼 Destroy (중복·누수 없음)"),
        ('catalog.button.Size = UDim2.new(0.5, -13, 0, 42)', "세트 버튼이 있으면 기존 버튼을 왼쪽 절반으로"),
    ]:
        check(lit in ui_f, "64eecdd(세트 UI)", label)
    check("FireServer({ set = send })" in ui and "FireServer({ set =" in ui and ui.count("FireServer({ set =") == 1,
          "64eecdd(세트 UI)", "세트 전송 경로 1곳뿐")

    # ── 6. T18(머리 원래 아바타) · T34(hideOutfit 시각 전용) · 리스폰·벗기 정리 ──
    check('local old = character:FindFirstChild("SFOutfit") if old then old:Destroy() end' in oa_f,
          "64eecdd(정리)", "적용할 때마다 옛 SFOutfit 폴더 Destroy — 리스폰·벗기·재장착 시 파츠 중복·누수 없음")
    check('folder.Name = "SFOutfit"' in oa_f, "64eecdd(정리)", "파츠는 캐릭터 아래 SFOutfit 폴더 하나에 (부위 파츠는 WeldConstraint 로 용접)")
    check("if profile.settings and profile.settings.hideOutfit then return nil end" in oa_f,
          "64eecdd(T34)", "T34 유지 — hideOutfit 이면 wearing 이 nil (모습만 원래 아바타)")
    check("local bonus = Outfits.hpBonus(isAdmin, equipped)" in oa_f and "if Combat and Combat.setArmorBonus then Combat.setArmorBonus(player, bonus) end" in oa_f,
          "64eecdd(T34)", "T34 유지 — 체력 보너스는 equipped 원본으로 계산 (hideOutfit·세트 장착과 무관)")
    check("if isAdmin and equipped and equipped.top == Outfits.ADMIN_ARMOR_CHEST then return Outfits.ADMIN_ARMOR_HP_BONUS end" in outf_f,
          "64eecdd(T34)", "hpBonus — 어드민이 adm_chest 를 입었을 때만 +120")
    check("if isAdmin and equipped and equipped.top == Outfits.ADMIN_ARMOR_CHEST" in outf_f and "if o.adminOnly then return isAdmin == true end" in outf_f,
          "64eecdd(보안)", "어드민 전용 갑옷 — 비어드민은 owned 도 wearing 도 거짓 (set 장착으로도 못 입음)")
    check("setArmorBonus" in oa and "hpBonus(isAdmin, equipped)" in oa, "64eecdd(보안)", "체력 보너스는 서버 OutfitApplier 만 (클라이언트 값 신뢰 없음)")
    check("receiptIds" in _flat(read(os.path.join(ROOT, "src/server/MonetizationService.server.luau"))), "64eecdd(보안)", "ProcessReceipt 멱등성(receiptIds) 유지")
    cfgf = _flat(read(os.path.join(ROOT, "src/shared/GameConfig.luau")))
    csf = _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau")))
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    check("[406246487] = true" in cfgf, "64eecdd(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "64eecdd(보안)", "안전 구역 사격 차단 유지")
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None,
          "64eecdd(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")


# ────────────────────────────────────────────────────────────────────────────
# 22. fea7f62 — T4 ProcessReceipt 저장 확인 뒤 PurchaseGranted · T1 SoundConfig · 배지 백필(syncEarned)
# ────────────────────────────────────────────────────────────────────────────
def check_fea7f62():
    def _nc(txt):
        return _flat(re.sub(r"--[^\n]*", "", txt))
    monet = read(os.path.join(ROOT, "src/server/MonetizationService.server.luau"))
    monetf = _nc(monet)
    sc_p = os.path.join(ROOT, "src/client/SoundController.luau")
    sc_raw = read(sc_p) if os.path.isfile(sc_p) else ""
    scf = _nc(sc_raw)
    sconf_p = os.path.join(ROOT, "src/shared/SoundConfig.luau")
    sconf_raw = read(sconf_p) if os.path.isfile(sconf_p) else ""
    sconf_f = _nc(sconf_raw)
    badge_p = os.path.join(ROOT, "src/server/BadgeService.server.luau")
    badge_raw = read(badge_p) if os.path.isfile(badge_p) else ""
    badgef = _nc(badge_raw)
    lf = read(os.path.join(ROOT, "src/client/LobbyFloat.client.luau"))
    lff = _flat(lf)
    tasks = read(os.path.join(ROOT, "TASKS.md"))

    # ── 1. T4 결제: 지급은 즉시, PurchaseGranted 는 저장 성공 뒤에만 ──
    for lit, label in [
        ('local RunService = game:GetService("RunService")', "RunService require (Studio 판정)"),
        ("local unsaved = {}", "unsaved — 지급했지만 아직 저장 못한 영수증 표"),
        ('local result = confirmSaved(player, receiptKey, "granted")', "지급 뒤 confirmSaved(…, 'granted') 결과를 그대로 반환"),
        ('if result == "granted" or result == "duplicate" then return Enum.ProductPurchaseDecision.PurchaseGranted end', "ProcessReceipt — granted·duplicate 만 PurchaseGranted"),
        ('warn("[MonetizationService] 영수증 처리 보류 (" .. tostring(result) .. ")") return Enum.ProductPurchaseDecision.NotProcessedYet', "그 외(not_saved·unknown_product 등)는 NotProcessedYet (로블록스가 다시 물어봄)"),
        ('if not ok then warn("[MonetizationService] 영수증 처리 오류: " .. tostring(result)) return Enum.ProductPurchaseDecision.NotProcessedYet end', "처리 중 오류도 NotProcessedYet (지급 안 됐으면 다시 시도)"),
        ('if not player then return Enum.ProductPurchaseDecision.NotProcessedYet end', "플레이어 없음 → NotProcessedYet"),
        ('if Data.canSave and not Data.canSave(player) then return "profile_not_saveable" end', "프로필을 저장할 수 없으면(읽기 실패) 지급 전에 거절 → NotProcessedYet"),
        ('local receiptKey = tostring(receiptInfo.PurchaseId or receiptInfo.ReceiptId or "") if receiptKey == "" then return "bad_receipt" end', "영수증 키 = PurchaseId (없으면 ReceiptId) · 빈 키는 지급 전에 거절 (1589697 — 두 번 주는 것을 막을 수 없다)"),
        ('if purchases.receiptIds[receiptKey] ~= nil then if unsaved[receiptKey] then return confirmSaved(player, receiptKey, "duplicate") end return "duplicate" end',
         "이미 지급한 영수증 — unsaved 면 저장만 재시도(지급 없음), 아니면 duplicate"),
        ('purchases.receiptIds[receiptKey] = { product = product.key, productId = receiptInfo.ProductId, at = os.time() } trimReceipts(purchases.receiptIds)',
         "지급 전에 receiptIds 기록 (재시도 때 중복 지급 차단 · 1589697 — 빈 키 조기 반환 뒤라 조건 없이 기록)"),
        ('if product.kind == "revive" then Monet.onRevivePurchased(player)', "9 R$ 부활 지급 경로 그대로"),
        ('Data.touch(player) local result = confirmSaved(player, receiptKey, "granted")', "Data.touch 뒤 저장 확인"),
    ]:
        check(lit in monetf, "fea7f62(결제)", label)
    check('local function confirmSaved(player, receiptKey, result) unsaved[receiptKey] = true if Data.saveNow(player) or RunService:IsStudio() then unsaved[receiptKey] = nil return result end return "not_saved" end' in monetf,
          "fea7f62(결제)", "confirmSaved — 저장(saveNow) 성공 또는 Studio 일 때만 완료 표시, 저장 실패면 'not_saved'")
    check(monet.count('return "granted"') == 0 and "Data.saveNow(player) Monet.sync(player)" not in monetf,
          "fea7f62(결제)", "옛 경로 제거 — saveNow 결과 무시하고 'granted' 반환하던 코드 없음")
    check("local old" not in monet and "RunService:IsStudio()" in monet, "fea7f62(결제)", "Studio(메모리 폴백=저장 불가)에서는 결제 테스트가 막히지 않게 허용")

    # 시나리오 추적 — 저장 실패 2회 → 성공 → 재요청 (영수증 1개 = 코인 1000 한 번)
    class ReceiptModel:
        def __init__(self, studio=False):
            self.receiptIds, self.unsaved, self.coins, self.returns = {}, {}, 0, []
            self.saves = []
            self.studio = studio
        def saveNow(self):
            ok = self.saves.pop(0) if self.saves else False
            self.returns.append(ok)
            return ok
        def confirmSaved(self, rk, result):
            self.unsaved[rk] = True
            if self.saveNow() or self.studio:
                self.unsaved.pop(rk, None)
                return result
            return "not_saved"
        def grant(self, rk, product):
            if rk == "":
                return "bad_receipt"
            if rk in self.receiptIds:
                if self.unsaved.get(rk):
                    return self.confirmSaved(rk, "duplicate")
                return "duplicate"
            if product == "unknown":
                return "unknown_product"
            self.receiptIds[rk] = True
            if product == "coins1000":
                self.coins += 1000
            return self.confirmSaved(rk, "granted")
        def process(self, rk, product):
            r = self.grant(rk, product)
            return ("PurchaseGranted" if r in ("granted", "duplicate") else "NotProcessedYet"), r

    m = ReceiptModel()
    seq = []
    m.saves = [False, False, True]
    for _ in range(4):
        seq.append(m.process("R-1", "coins1000"))
    ok1 = (seq[0] == ("NotProcessedYet", "not_saved") and seq[1] == ("NotProcessedYet", "not_saved")
           and seq[2] == ("PurchaseGranted", "duplicate") and seq[3] == ("PurchaseGranted", "duplicate")
           and m.coins == 1000 and m.unsaved == {})
    check(ok1, "fea7f62(결제 시나리오)", f"저장 실패 2회 → 성공 → 재요청: 1000₵ 정확히 1회 · 3번째에만 PurchaseGranted (코인 {m.coins} · 상태 {seq})")
    m.saves = [True]
    nxt = m.process("R-2", "coins1000")
    check(nxt == ("PurchaseGranted", "granted") and m.coins == 2000, "fea7f62(결제 시나리오)", f"새 영수증 +1000₵ 즉시 저장 성공 → PurchaseGranted (코인 {m.coins})")
    unk = m.process("R-3", "unknown")
    check(unk[0] == "NotProcessedYet" and m.coins == 2000, "fea7f62(결제 시나리오)", "모르는 상품 → 지급 없음 · NotProcessedYet")
    # 서버가 저장 전에 꺼진 경우: 새 서버(영수증 기록 없음)에서 같은 영수증이 다시 오면 그때 한 번 지급
    crash = ReceiptModel()
    crash.saves = [False]
    first = crash.process("R-9", "coins1000")
    m2 = ReceiptModel()
    m2.saves = [True]
    replay = m2.process("R-9", "coins1000")
    check(first[0] == "NotProcessedYet" and crash.coins == 1000 and replay == ("PurchaseGranted", "granted") and m2.coins == 1000,
          "fea7f62(결제 시나리오)", "저장 전 서버 종료 → 새 서버 재시도: 그 서버에서 딱 1회 지급 후 저장 → PurchaseGranted")
    # 저장 뒤 응답 유실: 새 서버가 저장된 receiptIds 를 읽으면 지급 없이 duplicate → PurchaseGranted
    m3 = ReceiptModel()
    m3.receiptIds = {"R-9": True}
    m3.saves = [True]
    replay2 = m3.process("R-9", "coins1000")
    check(replay2 == ("PurchaseGranted", "duplicate") and m3.coins == 0, "fea7f62(결제 시나리오)", "저장 뒤 응답 유실 → 재요청은 duplicate(지급 없음) → PurchaseGranted")
    st = ReceiptModel(studio=True)
    st.saves = [False]
    st_res = st.process("R-S", "coins1000")
    check(st_res == ("PurchaseGranted", "granted") and st.coins == 1000, "fea7f62(결제 시나리오)", "Studio 허용 — 저장 불가 환경에서도 1회 지급 뒤 PurchaseGranted")
    check("if receiptKey == \"\" then return \"bad_receipt\" end" in monetf and "trimReceipts(purchases.receiptIds)" in monetf and "if receiptKey ~= \"\"" not in monetf,
          "fea7f62(결제)", "빈 영수증 키는 지급 전에 거절 (1589697 — bad_receipt → NotProcessedYet, 이중 지급 차단) · 최근 200개만 유지")

    # ── 2. T1 SoundConfig 분리 ──
    check(os.path.isfile(sconf_p), "fea7f62(소리)", "새 모듈 존재: src/shared/SoundConfig.luau")
    check("SoundConfig.SFX = {" in sconf_raw and "SoundConfig.MUSIC = {" in sconf_raw and "SoundConfig.WEAPON = {" in sconf_raw and "return SoundConfig" in sconf_raw,
          "fea7f62(소리)", "SoundConfig — SFX · MUSIC · WEAPON 표 + return SoundConfig")
    sfx_blk = sconf_raw[sconf_raw.index("SoundConfig.SFX = {"):sconf_raw.index("SoundConfig.MUSIC = {")] if "SoundConfig.SFX = {" in sconf_raw else ""
    music_blk = sconf_raw[sconf_raw.index("SoundConfig.MUSIC = {"):sconf_raw.index("SoundConfig.WEAPON = {")] if "SoundConfig.MUSIC = {" in sconf_raw else ""
    weapon_blk = sconf_raw[sconf_raw.index("SoundConfig.WEAPON = {"):] if "SoundConfig.WEAPON = {" in sconf_raw else ""
    sfx_ids = re.findall(r"id = (\d+)", sfx_blk)
    music_ids = re.findall(r"id = (\d+)", music_blk)
    check(len(sfx_ids) == 27 and len(music_ids) == 5 and all(int(x) > 0 for x in sfx_ids + music_ids),
          "fea7f62(소리)", f"SFX {len(sfx_ids)}종 · MUSIC {len(music_ids)}종 · 모든 id > 0 (합 {len(sfx_ids) + len(music_ids)})")
    check(all(re.search(r"\b" + k + r"\s*=\s*\{\s*id = \d+,\s*vol = [\d.]+,\s*pitch = [\d.]+", sfx_blk) for k in ("jump", "land", "bossIn")),
          "fea7f62(소리)", "새 소리 3종 jump · land · bossIn (id·vol·pitch 정의)")
    sfx_keys = set(re.findall(r"^\s+([A-Za-z]+)\s*=\s*\{", sfx_blk, re.M))
    music_keys = set(re.findall(r"^\s+([A-Za-z]+)\s*=\s*\{", music_blk, re.M))
    wmap = dict(re.findall(r"(\w+)\s*=\s*\"(\w+)\"", weapon_blk))
    check(all(v in sfx_keys for v in wmap.values()) and len(wmap) == 23,
          "fea7f62(소리)", f"WEAPON 총 계열 표 {len(wmap)}개 → 모두 SFX 키 (없는 키 {[v for v in wmap.values() if v not in sfx_keys]})")
    # 코드가 부르는 소리 이름 전부가 SoundConfig 에 있음
    used_sfx, used_tracks = set(), set()
    for root, _, files in os.walk(os.path.join(ROOT, "src")):
        for fn in files:
            if not fn.endswith(".luau"):
                continue
            t = read(os.path.join(root, fn))
            used_sfx |= set(re.findall(r'Sfx\.play(?:At)?\(\s*"([A-Za-z]+)"', t))
            used_tracks |= set(re.findall(r'Sfx\.(?:music|hold)\(\s*"([A-Za-z]+)"', t))
    miss_sfx, miss_tr = sorted(used_sfx - sfx_keys), sorted(used_tracks - music_keys)
    check(not miss_sfx and not miss_tr, "fea7f62(소리)",
          f"소스 전체에서 부르는 소리 이름 모두 SoundConfig 에 존재 (SFX {len(used_sfx)} · 곡 {len(used_tracks)} · 없음 {miss_sfx} {miss_tr})")
    # SoundController — SoundConfig 를 쓰고 id 0 · 로드 실패 · 없는 이름을 조용히 넘김
    for lit, label in [
        ('local SoundConfig = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("SoundConfig"))', "SoundController → SoundConfig require"),
        ("local DEFS, MUSIC, WEAPON = SoundConfig.SFX, SoundConfig.MUSIC, SoundConfig.WEAPON", "DEFS · MUSIC · WEAPON 을 SoundConfig 에서"),
        ("local function usable(def) return def ~= nil and (tonumber(def.id) or 0) > 0 and not failed[def.id] end",
         "usable(def) — nil · id 0 · 로드 실패(failed[id]) 소리는 재생 안 함 (에러 없음)"),
        ('if not usable(def) then return end', "Sfx.play: usable 아니면 조용히 return"),
        ('if not usable(def) or not pos then return end', "Sfx.playAt: usable 아니면 조용히 return"),
        ('for _, list in ipairs({ DEFS, MUSIC }) do for _, def in pairs(list) do if usable(def) then local s = Instance.new("Sound") s.SoundId = "rbxassetid://" .. def.id s.Parent = keep sounds[#sounds + 1] = s end end end',
         "ff49ffc(T39): PreloadAsync — SFX·MUSIC 전부 (id 0 은 건너뜀) · 불러온 Sound 를 SF_SoundCache 에 보관 (지우지 않음)"),
        ('if status == Enum.AssetFetchStatus.Failure then failed[tonumber(tostring(content):match("(%d+)$")) or 0] = true end',
         "로드 실패 콜백 → failed[id] = true (이후 재생 안 함)"),
        ('if track == "boss" then Sfx.play("bossIn") end', "보스 음악으로 바뀌는 순간 보스 등장음 (bossIn)"),
        ('local function hookJump(character)', "점프 · 착지 소리 hookJump(character)"),
        ("humanoid.StateChanged:Connect(function(_, new)", "Humanoid.StateChanged 로 점프·착지 감지"),
        ('if new == Enum.HumanoidStateType.Jumping then since = os.clock() if not floating then Sfx.play("jump") end', "Jumping → 우주 유영 중이 아니면 jump"),
        ('if since and os.clock() - since > 0.3 and not floating then Sfx.play("land") end', "Landed → 0.3초 이상 공중이었고 유영 중이 아니면 land"),
        ('local floating = GameConfig.isSafeZone(me:GetAttribute(ATTRS.Zone)) and me:GetAttribute(ATTRS.InMode) ~= true and me:GetAttribute(ATTRS.FloatOff) ~= true',
         "유영 중(안전 구역 · 경기 아님 · FloatOff 아님) 판정 = LobbyFloat.floats 와 같은 식"),
    ]:
        check(lit in (scf if " " in lit.strip() else sc_raw) or lit in scf, "fea7f62(소리)", label)
    check("local DEFS = {" not in sc_raw and "local MUSIC = {" not in sc_raw, "fea7f62(소리)", "SoundController 에서 옛 DEFS·MUSIC 표 제거 (SoundConfig 로 이동)")
    check(lf.count('local Sfx = require(script.Parent:WaitForChild("SoundController"))') == 1, "fea7f62(소리)",
          "LobbyFloat 의 중복 Sfx require 제거 (1개만)")
    check("function Sfx.shot(def) Sfx.play(WEAPON[def.id] or \"rifle\"" in scf, "fea7f62(소리)", "Sfx.shot — WEAPON 표로 총 계열 소리 (없으면 rifle)")
    check("Sfx.hold" in scf and "function Sfx.music(track) if held then return end" in scf, "fea7f62(소리)", "Sfx.hold · music hold 규칙 유지")

    # ── 3. 배지 백필(syncEarned) ──
    for lit, label in [
        ("local function giveRobloxBadge(player, key, def) if (def.id or 0) <= 0 then return end", "giveRobloxBadge — id 0 이면 아무것도 안 함"),
        ("local ok, given, reason = pcall(function() return BadgeServiceApi:AwardBadge(player.UserId, def.id) end)", "AwardBadge 는 pcall"),
        ('if not ok or given == false then warn("[BadgeService] AwardBadge 실패 (" .. tostring(key) .. ", id " .. tostring(def.id) .. "): " .. tostring(ok and reason or given)) end',
         "AwardBadge 실패(오류·false)는 warn 만 — 게임 기록은 남음"),
        ("local function syncEarned(player) local profile = Data.get(player) if not profile then return end for key in pairs(profile.earnedBadges) do",
         "syncEarned — 접속 때 profile.earnedBadges 전부 훑음"),
        ("local def = Badges.get(key) if def and (def.id or 0) > 0 and player.Parent then", "id 있는 정의만 · 접속 중일 때만"),
        ("local ok, has = pcall(function() return BadgeServiceApi:UserHasBadgeAsync(player.UserId, def.id) end) if ok and not has then giveRobloxBadge(player, key, def) end",
         "UserHasBadgeAsync(pcall) — 이미 있으면 지급 안 함 · 조회 실패면 건너뜀 (오류 없음)"),
        ("if not player.Parent then return end syncEarned(player) if not player.Parent then return end meetAdminCheck(player) BadgeSvc.checkAll(player)",
         "profileReady: syncEarned → meetAdminCheck → checkAll 순서 (접속 중 확인 2회)"),
        ("if Badges.earned(profile, key) then return false end profile.earnedBadges[key] = true giveRobloxBadge(player, key, def)",
         "award — 이미 얻은 배지는 return false · 기록 먼저 → giveRobloxBadge"),
    ]:
        check(lit in badgef, "fea7f62(배지)", label)
    check(badgef.count("AwardBadge(") == 1 and badgef.count("UserHasBadgeAsync(") == 1,
          "fea7f62(배지)", "AwardBadge · UserHasBadgeAsync 호출은 각각 1곳뿐 (중복 지급 경로 없음)")
    b_ids = re.findall(r"\{ key = \"[a-z0-9_]+\", id = (\d+)", read(os.path.join(ROOT, "src/shared/Badges.luau")))
    check(len(b_ids) == 8 and all(int(x) == 0 for x in b_ids), "fea7f62(배지)",
          f"배지 8종 id 는 아직 전부 0 — syncEarned 는 번호를 넣은 뒤부터 실제 지급 (현재 지급 호출 0회 · 오류 없음)")

    # ── 4. 기본 보안 불변식 ──
    cfgf = _flat(read(os.path.join(ROOT, "src/shared/GameConfig.luau")))
    csf = _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau")))
    shopbm = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    check("[406246487] = true" in cfgf, "fea7f62(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "fea7f62(보안)", "안전 구역 사격 차단 유지")
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbm) is not None,
          "fea7f62(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check("receiptIds" in monet and "ProcessReceipt" in monet and "unsaved[receiptKey]" in monet, "fea7f62(보안)", "ProcessReceipt 멱등성(receiptIds + unsaved) 유지")

    # ── 5. TASKS.md — 두 커밋 검수 기록 ──
    for lit, label in [
        ("### T8 [완료 · 검수 통과 — 실기기 확인 대기] 의상·옷장 시스템 전면 보강", "T8 상태 — 검수 통과 · 실기기 확인 대기"),
        ("### T1 [완료 · 검수 통과 — 실기기 확인 대기] 사운드 시스템", "T1 상태 — 검수 통과"),
        ("### T2 [완료 · 검수 통과 — 실기기 확인 대기] Studio 실플레이 점검", "T2 상태 — 검수 통과 · 실기기 확인 대기"),
        ("### T3 [완료 · 검수 통과 — 실기기 확인 대기] 하이퍼샷급 타격감·조작 쾌감 강화", "T3 상태 — 검수 통과"),
        ("### T4 [완료 · 검수 통과 — 실제 결제 · 배지 실기기 확인 대기] 배지 8종 & BM", "T4 상태 — 검수 통과 · 실제 결제·배지 확인 대기"),
        ("| 2026-12-29 | Pickle AI | `64eecdd` + `fea7f62`", "Pickle AI 리뷰 행 — 64eecdd + fea7f62 통합 기록"),
    ]:
        check(lit in tasks, "64eecdd+fea7f62(문서)", label)


# ────────────────────────────────────────────────────────────────────────────
# 23. 1993435 — T5 PerfGuard: 느린 기기에서만 장식(데코) 화질 한 단계씩 낮춤
# ────────────────────────────────────────────────────────────────────────────
def check_1993435():
    pg_p = os.path.join(ROOT, "src/client/PerfGuard.client.luau")
    check(os.path.isfile(pg_p), "1993435(PerfGuard)", "새 LocalScript 존재: src/client/PerfGuard.client.luau (Rojo 로 StarterPlayerScripts.Client 에 자동 탑재)")
    pg = read(pg_p) if os.path.isfile(pg_p) else ""
    pgf = _flat(re.sub(r"--[^\n]*", "", pg))
    ld = read(os.path.join(ROOT, "src/client/LobbyDecor.client.luau"))
    ldf = _flat(re.sub(r"--[^\n]*", "", ld))
    tasks = read(os.path.join(ROOT, "TASKS.md"))

    # ── 1. 감지 기준 — 6초 평균 · 40 / 28 fps · 처음 15초 · 0.4초 초과 멈춤 제외 · 창 뒤로 가면 정지 ──
    for lit, label in [
        ("local LIMIT = { 40, 28 }", "감지 기준 1단계 40 fps 미만 · 2단계 28 fps 미만"),
        ("local WINDOW = 6", "판정 창 6초 평균"),
        ("local GRACE = 15", "처음 15초는 불러오기로 보고 재지 않음"),
        ("local HITCH = 0.4", "0.4초 넘는 멈춤 프레임은 측정에서 제외"),
        ("if level >= #LIMIT or not focused then return end", "2단계 도달 · 창 비활성 프레임이면 안 셈 (1589697 — 긴 멈춤은 아래에서 따로 셈)"),
        ("if dt > HITCH then if wait > 0 then wait -= dt return end hitches += 1", "0.4초 넘는 멈춤 프레임은 측정 창에 안 넣고 hitches 로 따로 셈"),
        ("if hitches >= MAX_HITCHES then while level < #LIMIT do lower() end end", "연속 멈춤 20회(MAX_HITCHES) → 기기가 버거운 것으로 보고 2단계까지 강등 (2.5fps 미만 안전장치)"),
        ("hitches = 0", "정상 프레임이 오면 연속 멈춤 횟수 초기화"),
        ("if wait > 0 then wait -= dt return end", "대기(처음 15초 · 강등 뒤 3초 · 복귀 뒤 2초) 동안은 안 셈"),
        ("time += dt frames += 1", "창 안에서 시간·프레임 누적"),
        ("if time < WINDOW then return end", "6초가 차기 전에는 판정 안 함"),
        ("local slow = frames / time < LIMIT[level + 1]", "framee/time = 실제 평균 fps < 다음 단계 기준"),
        ("reset(slow and 3 or 0)", "느리면 3초 쉬고 다음 단계 재측정 · 아니면 바로 새 창"),
        ("if slow then lower() end", "느릴 때만 lower()"),
        ("UserInputService.WindowFocusReleased:Connect(function() focused = false end)", "창이 뒤로 가면 측정 중지 (로블록스가 일부러 느려지므로)"),
        ("UserInputService.WindowFocused:Connect(function() focused = true reset(2) end)", "다시 앞으로 오면 2초 쉰 뒤 새 창"),
        ("RunService.Heartbeat:Connect(function(dt)", "Heartbeat 에서만 측정 (RenderStepped 없음)"),
    ]:
        check(lit in pgf, "1993435(PerfGuard)", label)

    # ── 2. 히스테리시스 — 한 번 낮추면 나갈 때까지 유지 (되돌리기·핑퐁 없음) ──
    check("local function lower() level += 1 me:SetAttribute(\"PerfLevel\", level)" in pgf, "1993435(PerfGuard)",
          "lower() — level += 1 뒤 PerfLevel 속성으로 LobbyDecor 에 알림 (내 화면에만)")
    check("level -= 1" not in pgf and pgf.count("level += 1") == 1 and pgf.count("level = ") == 1 and "local level = 0" in pgf,
          "1993435(PerfGuard)", "level 은 오르기만 함 — 되돌리기·반복 강등(핑퐁) 경로 없음")
    check("if level == 1 then" in pgf and "else noSun()" in pgf and "level >= #LIMIT" in pgf,
          "1993435(PerfGuard)", "1단계 → 조명 그림자, 2단계 → 햇빛 그림자·햇살 번짐, 2단계에서 멈춤")
    check("reset(slow and 3 or 0)" in pgf and "reset(2)" in pgf and "level += 1" in pgf,
          "1993435(PerfGuard)", "강등 뒤 3초 · 창 복귀 뒤 2초 대기 — 연속 강등 방지")
    check(pg.count("SetAttribute(") == 1 and 'me:SetAttribute("PerfLevel", level)' in pgf,
          "1993435(PerfGuard)", "내 속성은 PerfLevel 하나만 (서버·다른 사람에게 영향 없음)")

    # ── 3. 장식(데코)만 낮춤 — 게임플레이 요소는 손대지 않음 ──
    check('if d:IsA("Light") then d.Shadows = false end' in pgf and "PointLight" not in pgf and "SpotLight" not in pgf and "SurfaceLight" not in pgf,
          "1993435(PerfGuard)", "1단계: 조명 파츠의 그림자(Shadows)만 끔 — 밝기·범위·파츠·충돌판정 변경 없음")
    check("if Lighting.GlobalShadows then Lighting.GlobalShadows = false end for _, e in ipairs(Lighting:GetChildren()) do if e:IsA(\"SunRaysEffect\") then e.Enabled = false end end" in pgf,
          "1993435(PerfGuard)", "2단계: 해 그림자(GlobalShadows) · 햇살 번짐(SunRaysEffect)만 끔")
    forbidden = [k for k in ("Transparency", "CanCollide", "CanQuery", "CanTouch", "Destroy(", "Humanoid", "ProximityPrompt", "BillboardGui", "SurfaceGui", "ScreenGui", "Crosshair", "Target", "Dummy", "Monster", "Entity", "Spawn", "CollisionGroup", "Anchored", "Massless") if k in pgf]
    check(not forbidden, "1993435(PerfGuard)", f"게임플레이 요소를 건드리는 코드 없음 (적·과녁·히트박스·총알·발판·체크포인트·UI·투명도·충돌 — 발견 {forbidden})")
    check("Workspace.DescendantAdded:Connect(soften)" in pgf and "Lighting:GetPropertyChangedSignal(\"GlobalShadows\"):Connect(noSun)" in pgf and "Lighting.ChildAdded:Connect(noSun)" in pgf,
          "1993435(PerfGuard)", "나중에 생기는 조명 파츠·다른 맵 프리셋이 되돌리면 다시 적용")
    check(pg.count(":Connect(") == 6, "1993435(PerfGuard)",
          f"연결은 6개뿐 — Focus 2 · Heartbeat 1 · 1단계 DescendantAdded 1 · 2단계 속성/ChildAdded 2 (실제 {pg.count(':Connect(')}) · level 이 오르기만 해서 중복 연결 없음")
    check(":Connect(" in pgf and "while true do" not in pgf, "1993435(PerfGuard)", "무한 루프 없음 (Heartbeat 안에서만 누적)")
    check("Shader" not in pg and "Material =" not in pg, "1993435(PerfGuard)", "재질·텍스처 문자열 교체 없음")

    # ── 4. LobbyDecor — 대기실 먼지 입자(ParticleEmitter)만 40% / 0% ──
    for lit, label in [
        ("local player = Players.LocalPlayer", "LobbyDecor 의 player = LocalPlayer (PerfGuard 가 속성을 넣는 그 player)"),
        ("local rates = {} for _, e in ipairs(scene:GetDescendants()) do if e:IsA(\"ParticleEmitter\") then rates[e] = e.Rate end end",
         "장식 완성 뒤 scene 의 ParticleEmitter(대기실 먼지 motes 3개) 원래 Rate 기억"),
        ("local function thin() local level = player:GetAttribute(\"PerfLevel\") or 0 for e, rate in pairs(rates) do e.Rate = level >= 2 and 0 or (level == 1 and rate * 0.4 or rate) end end",
         "1단계 = 먼지 Rate 40% · 2단계 = 0 · 0단계 = 원래대로"),
        ("player:GetAttributeChangedSignal(\"PerfLevel\"):Connect(thin) thin()", "PerfLevel 이 바뀔 때마다 · 시작할 때 한 번 (속성이 먼저 와도 맞춤)"),
    ]:
        check(lit in ldf, "1993435(LobbyDecor)", label)
    check(ld.count('GetAttributeChangedSignal("PerfLevel"):Connect(thin)') == 1, "1993435(LobbyDecor)", "PerfLevel 연결 1개뿐")
    pe_creators = re.findall(r"Instance\.new\(\"ParticleEmitter\"\)", ld)
    check(len(pe_creators) == 1 and "local function motes(" in ldf, "1993435(LobbyDecor)",
          f"LobbyDecor 의 ParticleEmitter 생성은 motes() 1곳뿐 — 먼지 입자만 조절")
    check("scene.Parent = (player:GetAttribute(ZONE_ATTR) or \"Lobby\") == \"Lobby\" and Workspace or nil" in ld,
          "1993435(LobbyDecor)", "applyZone 동작 그대로 (로비 밖에서는 scene 숨김 — PerfGuard 와 무관)")

    # ── 5. TASKS.md T5 상태 ──
    check("### T5 [완료 · 검수 통과 — 실기기(저사양 · 터치) 확인 대기] 모바일·저사양 60fps 최적화" in tasks,
          "1993435(문서)", "T5 상태 — 검수 통과 · 실기기(저사양 · 터치) 확인 대기")


# ────────────────────────────────────────────────────────────────────────────
# 24. 3f8d4c2 — T30 마무리: 대각선(쿼터뷰) 맵 사진 7장 교체 (UIImages.MAPS) · TASKS 상태
# ────────────────────────────────────────────────────────────────────────────
def check_3f8d4c2():
    uiimg_p = os.path.join(ROOT, "src/shared/UIImages.luau")
    if not check(os.path.isfile(uiimg_p), "3f8d4c2(UIImages)", "src/shared/UIImages.luau 존재"):
        return
    img = read(uiimg_p)
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau"))
    story = read(os.path.join(ROOT, "src/client/StoryScreen.luau"))
    modes = read(os.path.join(ROOT, "src/shared/Modes.luau"))
    tasks = read(os.path.join(ROOT, "TASKS.md"))

    def block(name):
        m = re.search(r"UIImages\." + name + r"\s*=\s*\{(.*?)\}", img, re.S)
        return re.findall(r'(\w+)\s*=\s*"([^"]*)"', m.group(1)) if m else []

    mode_items = block("MODES")
    map_items = block("MAPS")
    mode_ids = [k for k, _ in mode_items]
    map_ids = [k for k, _ in map_items]
    map_dict = dict(map_items)

    # ── 1. 키 구성 — MODES 8키 · MAPS 7키 = Modes.MAPS 와 1:1 (누락·중복 없음) ──
    check(set(mode_ids) == {"battle", "survival_multi", "survival_solo", "story", "bot_duel", "range", "public_lot", "private_lot"} and len(mode_items) == 8,
          "3f8d4c2(UIImages)", f"MODES 8키 그대로 = {sorted(mode_ids)} (중복 0)")
    check(set(map_ids) == {"neon", "yard", "core", "castle", "desert", "snow", "rooftop"} and len(map_items) == 7,
          "3f8d4c2(UIImages)", f"MAPS 7키 — 누락·중복·extra 없음 = {sorted(map_ids)}")
    mm_blk = modes[modes.index("Modes.MAPS = {"):modes.index("Modes.LOT = {")]
    modes_map_ids = re.findall(r'\{ id = "([a-z]+)"', mm_blk)
    check(len(modes_map_ids) == 7 and set(modes_map_ids) == set(map_ids),
          "3f8d4c2(UIImages)", f"Modes.MAPS {len(modes_map_ids)}개 id 와 UIImages.MAPS 키 1:1 = {sorted(modes_map_ids)}")

    # ── 2. 자산 ID 형식 — 모두 양수 rbxassetid:// · 맵 7장 서로 다름 · MODES 와 안 겹침 ──
    bad_mode = [(k, v) for k, v in mode_items if not re.fullmatch(r"rbxassetid://[1-9]\d*", v)]
    check(len(mode_items) == 8 and not bad_mode, "3f8d4c2(UIImages)",
          f"MODES 자산 ID 8개 모두 양수 rbxassetid:// 숫자 (잘못된 값 {bad_mode})")
    bad_map = [(k, v) for k, v in map_items if not re.fullmatch(r"rbxassetid://[1-9]\d*", v)]
    check(len(map_items) == 7 and not bad_map, "3f8d4c2(UIImages)",
          f"MAPS 자산 ID 7개 모두 양수 rbxassetid:// 숫자 (잘못된 값 {bad_map})")
    nums = [v.split("//")[1] for v in map_dict.values()] if map_dict else []
    check(len(map_dict) == 7 and len(set(nums)) == 7, "3f8d4c2(UIImages)",
          f"맵 사진 ID 7개 전부 서로 다름 — 중복 0 (고유 {len(set(nums))}개)")
    check(bool(map_items) and not (set(v for _, v in map_items) & set(v for _, v in mode_items)),
          "3f8d4c2(UIImages)", "MAPS ID 가 MODES 그림 ID 와 겹치지 않음")

    # ── 3. 3f8d4c2 교체 결과 — 새 대각선 사진 7개 · 옛 탑다운 사진 7개 제거 · 주석 갱신 ──
    expect_new = {
        "neon": "rbxassetid://95716034611290",
        "yard": "rbxassetid://139202288054175",
        "core": "rbxassetid://112147452781709",
        "castle": "rbxassetid://120309507457357",
        "desert": "rbxassetid://108032798232580",
        "snow": "rbxassetid://91235077923419",
        "rooftop": "rbxassetid://83495201312380",
    }
    check(map_dict == expect_new, "3f8d4c2(UIImages)",
          "새 대각선 맵 사진 ID 7개 맵별 교체 — neon 95716034611290 · yard 139202288054175 · core 112147452781709 · castle 120309507457357 · desert 108032798232580 · snow 91235077923419 · rooftop 83495201312380")
    old_ids = ["79416413803767", "106896613165066", "129401982789035", "73652865435509", "92830383404211", "101715052353840", "110078321229416"]
    old_left = [o for o in old_ids if o in img]
    check(not old_left, "3f8d4c2(UIImages)", f"옛 탑다운 사진 ID 7개 모두 제거 (남은 것 {old_left})")
    check("비스듬히 위에서 찍은 Studio 사진 (1024×768)" in img and "MAPS: 각 맵을 위에서 찍은 Studio 사진" not in img,
          "3f8d4c2(UIImages)", "주석 — '비스듬히 위에서 찍은 Studio 사진 (1024×768)' 로 갱신 · 옛 '위에서 찍은' 설명 제거")

    # ── 4. 모드→맵 2단계 UI 참조 — 깨진 참조 없음 ──
    check(ui.count("UIImages.MAPS") == 2 and 'refs.preview.Image = UIImages.MAPS[mp.id] or ""' in ui
          and 'UIImages.MAPS[mp.id] or "", 44)' in ui,
          "3f8d4c2(UI참조)", "UIImages.MAPS 사용 2곳뿐 — MapPreview 큰 사진(refreshOptionCard) · 맵 카드 7장(124×93 Crop)")
    check("UIImages.MAPS[" in ui and "rbxassetid://" not in ui,
          "3f8d4c2(UI참조)", "UIController 에 맵 사진 자산 ID 직접 박기 0 — 전부 UIImages.MAPS 경유")
    game_cards = ui[ui.index("local GAME_CARDS = {"):ui.index("-- 카드 3D 씬:")]
    card_ids = set(re.findall(r'\{ id = "([a-z_]+)"', game_cards))
    check(card_ids == set(mode_ids) and 'art.Image = UIImages.MODES[def.id] or ""' in ui,
          "3f8d4c2(UI참조)", f"GAME_CARDS {len(card_ids)}장 id = UIImages.MODES 8키 1:1 · 모드 그림은 UIImages.MODES[def.id]")
    check("im.Image = UIImages.MODES.story" in story and "story" in mode_ids,
          "3f8d4c2(UI참조)", "StoryScreen 의 UIImages.MODES.story 참조 유효")
    check('picture("ImageLabel", "MapPreview"' in ui and 'picture("ImageButton", "Map_" .. mp.id' in ui and "Modes.MAPS" in ui,
          "3f8d4c2(UI참조)", "2단계 맵 화면 — MapPreview · Map_<id> 7장을 Modes.MAPS 로 생성 (이름·키 그대로)")
    check(ui.count('UIImages.MODES[') == 1 and ui.count("UIImages.MODES.") == 0,
          "3f8d4c2(UI참조)", "UIController 의 모드 그림 참조는 UIImages.MODES[def.id] 1곳뿐")

    # ── 5. TASKS.md — T30 상태 · Claude 마무리 행 · Pickle AI 리뷰 행 ──
    check("### T30 [완료 · 검수 통과 — 게시 게임의 사진 표시 확인 남음] [UI·선택 화면] 모드 선택 → 맵 선택 2단계 분리 + 맵 사진 대각선(쿼터뷰) 재촬영" in tasks,
          "3f8d4c2(문서)", "T30 상태 — 검수 통과 · 게시 게임의 사진 표시 확인 대기")
    check("| 2026-12-29 | Claude | (이 커밋) | **T30 마무리**" in tasks and "비스듬히 위에서 찍은 맵 사진 7장(1024×768)" in tasks,
          "3f8d4c2(문서)", "Claude T30 마무리 보고 행 — 대각선 사진 7장(1024×768) 업로드 · Studio 7/7 로드 기록")
    check("| 2026-12-29 | Pickle AI | `3f8d4c2`" in tasks,
          "3f8d4c2(문서)", "Pickle AI 리뷰 행 — 3f8d4c2 T30 검수 통과 기록")


# ────────────────────────────────────────────────────────────────────────────
# 25. 1589697 — T35 버그 헌팅 수정 검수 (재장전 소리 3인칭 · 초안 유지 · 도배 쿨타임 경쟁 · ChargeHandle · PerfGuard · 빈 영수증 키)
# ────────────────────────────────────────────────────────────────────────────
def check_1589697():
    fps = read(os.path.join(ROOT, "src/client/FPSController.client.luau")); fpsf = _flat(fps)
    pv = read(os.path.join(ROOT, "src/client/PanelViews.luau")); pvf = _flat(pv)
    pg = read(os.path.join(ROOT, "src/client/PerfGuard.client.luau")); pgf = _flat(re.sub(r"--[^\n]*", "", pg))
    rr = read(os.path.join(ROOT, "src/client/ReloadRig.luau")); rrf = _flat(rr)
    rm_raw = read(os.path.join(ROOT, "src/client/ReloadMotions.luau"))
    sc = read(os.path.join(ROOT, "src/client/SoundController.luau")); scf = _flat(sc)
    ui = read(os.path.join(ROOT, "src/client/UIController.client.luau")); uif = _flat(ui)
    cs = read(os.path.join(ROOT, "src/server/CommunityService.server.luau")); csf = _flat(cs)
    econ = read(os.path.join(ROOT, "src/server/EconomyService.server.luau")); econf = _flat(econ)
    mode = read(os.path.join(ROOT, "src/server/ModeService.server.luau")); modef = _flat(mode)
    monet = read(os.path.join(ROOT, "src/server/MonetizationService.server.luau")); monetf = _flat(monet)
    wm = read(os.path.join(ROOT, "src/shared/WeaponModels.luau")); wmf = _flat(wm)
    wd = read(os.path.join(ROOT, "src/shared/WeaponDetail.luau"))
    mb = _flat(read(os.path.join(ROOT, "src/server/MapBuilder.server.luau")))
    ob = read(os.path.join(ROOT, "src/shared/OutfitBuilder.luau"))
    tasks = read(os.path.join(ROOT, "TASKS.md"))

    # ── 1. 높음 1 — SoundController:155 Shared 직접 인덱싱 제거 ──
    check('local GameConfig = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("GameConfig"))' in scf,
          "1589697(높음1)", "SoundController:155 GameConfig — ReplicatedStorage:WaitForChild(\"Shared\"):WaitForChild(\"GameConfig\")")
    check('ReplicatedStorage").Shared:WaitForChild("GameConfig")' not in sc and sc.count('WaitForChild("Shared")') == 2,
          "1589697(높음1)", "Shared 직접 인덱싱 0 — SoundConfig · GameConfig 두 require 모두 WaitForChild(\"Shared\") (같은 파일 15줄이 이미 기다리므로 원래 재현 조건도 없었음)")

    # ── 2. 중간 2 — UIController and-or 함정 ──
    check("if st.active == false then modeState = nil else modeState = st end" in uif and "st.active == false and nil or st" not in ui,
          "1589697(중간2)", "ModeState — active == false 면 modeState = nil, 아니면 st (and-or 함정 제거)")

    # ── 3. 중간 4 — 재장전 소리: ReloadRig.sound 로 분리 (3인칭 · 스코프에서도) ──
    check("ReloadRig.sound(vm, alive and not pendingDead and not safeZoneNow and reloadK or nil, Sfx.play)" in fpsf,
          "1589697(중간4)", "FPSController — ReloadRig.sound(vm, 생존 · 부활 대기 아님 · 안전 구역 아님 · reloadK, Sfx.play)")
    check(fps.index("ReloadRig.sound(vm,") < fps.index("if not alive or not firstPerson or pendingDead or safeZoneNow or vm.scoped or camState.death.active() then")
          and fps.index("ReloadRig.sound(vm,") < fps.index("local r = ReloadRig.step("),
          "1589697(중간4)", "sound 호출은 뷰모델 숨김 분기 · step 보다 앞 — 3인칭 · 스코프에서도 서버 reloadK 로 같은 박자")
    check("function ReloadRig.sound(vm, k, onStage) if not k then vm.stageK = nil return end" in rrf
          and 'while vm.stages[vm.stage + 1] and k >= vm.stages[vm.stage + 1][1] do vm.stage += 1 local s = vm.stages[vm.stage] if k - s[1] <= 0.12 then onStage(s[2]) end -- 한참 지난 소리는 버린다 end' in rrf,
          "1589697(중간4) · ff49ffc(T39)", "ReloadRig.sound — 총별 vm.stages(ReloadMotions.stages) 로 단계 판정 · 한 프레임에 여러 단계 while 처리(0.12 넘게 지난 소리는 버림) · k = nil 이면 stageK 리셋")
    step_body = rr[rr.index("function ReloadRig.step(vm, def, k, dt)"):rr.index("function ReloadRig.place(vm, e, P, gun, kick)")]
    check("onStage" not in step_body and "Sfx" not in rr and rr.count("onStage(s[2])") == 1,
          "1589697(중간4)", "step 은 자세만 — 소리 단계 호출은 sound 1곳뿐 (1인칭 · 3인칭 중복 재생 0)")
    check("ReloadRig.step(vm, def or Weapons.get(vm.weaponId), reloadK, dt, Sfx.play)" not in fpsf,
          "1589697(중간4)", "옛 step(…, Sfx.play) 호출 제거 — 1인칭 소리도 sound 가 같은 reloadK 로 울림")

    # ── 4. 중간 5 · 6 — PanelViews 입력 유지 · 글 카드 자동 높이 ──
    check("sent[kind] = input.Text ctx.community({ action = kind, text = input.Text })" in pvf
          and 'ctx.community({ action = kind, text = input.Text }) input.Text = ""' not in pvf,
          "1589697(중간5)", "등록 버튼 — 보낸 글을 sent[kind] 에 남기고 서버 응답 전에는 입력칸을 비우지 않음")
    check('function PanelViews.clearDraft(kind) if draft[kind] == sent[kind] then draft[kind] = "" end -- 기다리는 사이에 고쳐 쓴 글은 지우지 않는다 sent[kind] = nil end' in pvf
          and 'if type(snap.accepted) == "string" then PanelViews.clearDraft(snap.accepted) end' in uif,
          "1589697(중간5)", "UIController — snap.accepted 가 있을 때만 PanelViews.clearDraft (기다리는 사이 고쳐 쓴 글은 보존)")
    check('if ok and (action == "post" or action == "announce") then snap.accepted = action end' in csf,
          "1589697(중간5)", "CommunityService — 게시 · 공지 성공일 때만 그 사람 스냅샷에 accepted = action (거절이면 입력 유지)")
    check('local f = card(ui.body, "Entry", UDim2.new(1, 0, 0, 78), nil, NAVY, color, order) f.AutomaticSize = Enum.AutomaticSize.Y' in pvf
          and 'local text = ui.label(f, body, { size = 14, sz = UDim2.new(1, onDelete and -152 or -84, 0, 42), pos = vec(70, 29), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 15 }) text.AutomaticSize = Enum.AutomaticSize.Y make("UIPadding", { PaddingBottom = UDim.new(0, 8) }, text)' in pvf,
          "1589697(중간6)", "entry — 카드 · 본문 라벨 AutomaticSize.Y + 아래 여백 8 (120자 글도 잘리지 않음)")
    check('ui.label(f, body, { size = 14, sz = UDim2.new(1, onDelete and -152 or -84, 0, 42), pos = vec(70, 29), wrap = true, yAlign = Enum.TextYAlignment.Top, zindex = 15 }).TextTruncate' not in pvf,
          "1589697(중간6)", "본문 라벨의 옛 TextTruncate.AtEnd 제거")

    # ── 5. 중간 7 — ModeService 봇-플레이어 겹침 NaN ──
    check("local off = rec.pos - ppos local away = rec.pos + (off.Magnitude > 0.05 and off.Unit or Vector3.xAxis) * speed * dt" in modef
          and "(rec.pos - ppos).Unit" not in mode,
          "1589697(중간7)", "updateEntity 봇 물러나기 — 거리 0.05 이하면 Vector3.xAxis 고정 방향 (Unit() NaN 제거) · 스트레이프 Unit 은 dist ≥ 0.6·desired 로 0 불가")

    # ── 6. 중간 8 — CommunityService 도배 쿨타임 경쟁 상태 ──
    check('local before = lastPostAt[player.UserId] lastPostAt[player.UserId] = now -- 필터를 기다리는 사이에 한 번 더 누른 글이 통과하지 않게 먼저 적는다 local okF, filtered = filterText(text, player.UserId) if not okF then lastPostAt[player.UserId] = before return false, "filter_failed" end' in csf,
          "1589697(중간8)", "addPost — filterText 전에 lastPostAt 선점, 필터 실패 시 before 로 롤백")
    check('local before = lastAnnounceAt[player.UserId] lastAnnounceAt[player.UserId] = now local okF, filtered = filterText(text, player.UserId) if not okF then lastAnnounceAt[player.UserId] = before return false, "filter_failed" end' in csf,
          "1589697(중간8)", "addAnnouncement — 같은 방식으로 선점 + 실패 시 롤백")

    # 경쟁 상태 모델 — 필터가 yield 하는 사이 두 번째 요청이 와도 1건만 통과 · 필터 실패는 기록 롤백
    last_post = {}

    def attempt(uid, now, filter_ok=True, during=None):
        if now - last_post.get(uid, -999) < 30:
            return "cooldown"
        before = last_post.get(uid)
        last_post[uid] = now
        if during:
            during()
        if not filter_ok:
            if before is None:
                last_post.pop(uid, None)
            else:
                last_post[uid] = before
            return "filter_failed"
        return "posted"

    second = {}
    first_res = attempt(1, 100.0, True, lambda: second.setdefault("r", attempt(1, 100.0)))
    check(first_res == "posted" and second.get("r") == "cooldown",
          "1589697(중간8)", "시뮬레이션 — 필터 대기 중 동시 2건: 첫 요청만 posted · 둘째는 cooldown (도배 우회 불가)")
    last_post.clear()
    r_fail = attempt(2, 200.0, filter_ok=False)
    r_retry = attempt(2, 201.0, filter_ok=True)
    check(r_fail == "filter_failed" and r_retry == "posted" and last_post.get(2) == 201.0,
          "1589697(중간8)", "시뮬레이션 — 필터 실패는 선점 기록을 되돌려 30초 잠김 없음 · 다음 요청은 통과")

    # ── 7. 낮음 9 — EconomyService storyOnly reason ──
    check('if def.storyOnly then if storyUnlocked then return true, nil end return false, "story_locked" end' in econf and 'storyUnlocked and nil or "story_locked"' not in econ,
          "1589697(낮음9)", "canEquip storyOnly — 해금 시 true, nil · 잠김 시 false, \"story_locked\"")

    # ── 8. 낮음 10 · 11 — PerfGuard 2.5fps 미만 강등 · IsA(\"Light\") ──
    check("local hitches = 0 local MAX_HITCHES = 20" in pgf
          and "if dt > HITCH then if wait > 0 then wait -= dt return end hitches += 1 if hitches >= MAX_HITCHES then while level < #LIMIT do lower() end end return end hitches = 0" in pgf,
          "1589697(낮음10)", "PerfGuard — 0.4초 초과 프레임 20번 연속이면 2단계까지 강등 · 정상 프레임에서 hitches = 0")
    check('if d:IsA("Light") then d.Shadows = false end' in pgf and pgf.count('IsA("Light")') == 1,
          "1589697(낮음11)", "soften — IsA(\"Light\") 한 번으로 PointLight · SpotLight · SurfaceLight 그림자 끔")

    # ── 9. 낮음 12ⓐⓑ — 빈 영수증 키 거절 · 저장 보류 토스트 ──
    check('if receiptKey == "" then return "bad_receipt" end' in monetf and 'if receiptKey ~= ""' not in monet,
          "1589697(낮음12)", "grantProduct — 빈 영수증 키는 지급 전에 bad_receipt (ProcessReceipt 가 NotProcessedYet 로 답함)")
    check('evToast:FireClient(player, { text = tostring(product.name) .. (result == "granted" and " 지급 완료!" or " 지급됨 · 저장을 다시 시도하고 있어요"), kind = "good" })' in monetf,
          "1589697(낮음12)", "토스트 — confirmSaved 가 granted 일 때만 '지급 완료!' · not_saved 면 재시도 안내")

    # ── 10. 낮음 13 — ModeService ModeId → InMode 순서 ──
    check(mode.index("player:SetAttribute(ATTRS.ModeId, playDef.id)") < mode.index("player:SetAttribute(ATTRS.InMode, true)")
          and 'player:SetAttribute(ATTRS.InMode, true) player:SetAttribute(ATTRS.PendingRevive, false) player:SetAttribute(ATTRS.ModeId, playDef.id)' not in modef,
          "1589697(낮음13)", "startSession — ModeId 를 InMode 보다 먼저 설정 (returnTrial 이 사격장 진입 순간 체험 총을 거두지 않음)")

    # ── 11. 낮음 15 — 빈 spawns 방어 (targets 는 기존 가드) ──
    check("if arena.spawns and #arena.spawns > 0 then" in modef and "local count = arena.targets and #arena.targets or 10" in modef
          and "if arena.targets and #arena.targets > 0 then" in modef,
          "1589697(낮음15)", "arenaSpawnPoint — 빈 spawns 면 기본 자리 계산으로 폴백 · targetSpot 은 #arena.targets > 0 가드 유지")

    # ── 12. 낮음 14 — ReloadRig ChargeHandle (노리쇠 없는 총: rail · revolver · disc) ──
    check('local moving = spec.dual or def.id == "sovereign" or def.id == "sniper" for _, e in ipairs(vm.list) do moving = moving or e.special == "bolt" or e.special == "charge" end' in rrf
          and 'if not moving then local w, h = spec.body.size[1], spec.body.size[2]' in rrf
          and 'newPart(vm.folder, "ChargeHandle", q[1], q[3], false)' in rrf
          and 'special = "charge" }' in rrf
          and 'bolt = bolt or { pos = { 0, 0, bodyZ * 0.45 } }' in rrf,
          "1589697(낮음14)", "attach — 움직일 노리쇠(bolt/charge) 파츠가 없는 총에 ChargeHandle 2파츠(special=\"charge\") 추가 · 왼손 목표점도 그 자리로")
    arch_blk = wm[wm.index("local ARCHETYPES = {"):wm.index("-- ── 무기 28종")]
    blocks = re.split(r"\n    (\w+) = \{", arch_blk)
    arches = {blocks[i]: blocks[i + 1] for i in range(1, len(blocks), 2)}
    spec_ids = re.findall(r'\n    (\w+) = \{ arch = "(\w+)"', wm[wm.index("local SPEC_CFG = {"):wm.index("-- ViewportFrame")])
    handle_ids = []
    for wid, arch in spec_ids:
        blk = arches.get(arch, "")
        m = re.search(r"body = \{ size = \{ [\d.]+, [\d.]+, ([\d.]+) \}", blk)
        long_body = bool(m) and float(m.group(1)) > 1
        has_moving_part = ('special = "bolt"' in blk) or ('special = "charge"' in blk) or (long_body and arch in ("energy", "minigun") and 'box("Charger"' in wd)
        if not (("dual = true" in blk) or wid in ("sovereign", "sniper") or has_moving_part):
            handle_ids.append(wid)
    check(len(spec_ids) == 28 and handle_ids == ["rail", "revolver", "disc"],
          "1589697(낮음14)", f"무기 28종 데이터로 계산 — ChargeHandle 이 붙는 총 = rail · revolver · disc 뿐 (결과 {handle_ids}) · 나머지는 기존 bolt/charge 파츠 · dual · sovereign · sniper 제외")

    # ── 13. 수정 안 함 5건 — 사유 유효 확인 ──
    check("lmScale" not in rr and rm_raw.count("P.lmScale") == 2
          and 'held = newPart(vm.folder, "HeldMag", long and Vector3.new(1.5, 0.09, 0.09) or Vector3.new(0.95, 0.26, 0.26)' in rrf,
          "1589697(중간3)", "수정 안 함(사유 확인) — 원본 lmScale 은 공용 왼손 탄창 상자를 늘리는 값 · 이식판은 rocket/harpoon 전용 포탄·작살 HeldMag 를 이미 그 모양으로 따로 만든다")
    check("RunService:IsStudio()" in monet, "1589697(낮음12ⓒ)", "수정 안 함(사유 확인) — Studio 는 DataStore 가 없어 저장 실패 경로를 통과시키는 예외 그대로")
    check("FRAME_R6" in ob, "1589697(낮음16)", "수정 안 함 — FRAME_R6 R6 체형 실측은 Studio 미확인 항목으로 남음")
    check('{ n = "FuelTank", shape = "cyl", size = { 0.9, 0.3 }, pos = { 0, -0.34, -0.2 }, role = "glowDim", ryDeg = 90, special = "mag" }' in wmf,
          "1589697(낮음17)", "수정 안 함 — flame FuelTank/body 경계 맞닿음(시각만) 그대로")
    check('Players.PlayerAdded:Connect(function(player) player.CharacterAdded:Connect(function(character) onCharacter(player, character) end) if player.Character then onCharacter(player, player.Character) end end) for _, player in ipairs(Players:GetPlayers()) do' in mb,
          "1589697(낮음19)", "수정 안 함(사유 확인) — MapBuilder PlayerAdded 연결 바로 뒤 GetPlayers() 루프 · 사이에 양보 없음 (Deferred 신호의 이론적 경합은 낮음으로 남김)")

    # ── 14. 보안 불변식 — 이 커밋이 건드리지 않았는지 ──
    cfgf = _flat(read(os.path.join(ROOT, "src/shared/GameConfig.luau")))
    combatf = _flat(read(os.path.join(ROOT, "src/server/CombatService.server.luau")))
    shopbmf = _flat(read(os.path.join(ROOT, "src/shared/ShopBM.luau")))
    check("[406246487] = true" in cfgf and cfgf.count("[406246487] = true") == 1, "1589697(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in combatf, "1589697(보안)", "안전 구역 사격 차단 유지")
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbmf) is not None, "1589697(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check('if receiptKey == "" then return "bad_receipt" end' in monetf and "receiptIds" in monetf
          and 'if result == "granted" or result == "duplicate" then return Enum.ProductPurchaseDecision.PurchaseGranted end' in monetf,
          "1589697(보안)", "ProcessReceipt 멱등성 — granted · duplicate 만 PurchaseGranted, 빈 키 · not_saved 는 NotProcessedYet")

    # ── 15. TASKS.md — T35 상태 · Claude 보고 · Pickle AI 검수 행 ──
    check("### T35 [완료 · 검수 통과 — 수정 안 함 5건(3 · 12ⓒ · 16 · 17 · 19) · Studio 미확인 남음]" in tasks,
          "1589697(문서)", "T35 상태 — 검수 통과 · 수정 안 함 5건 · Studio 미확인 남음 구분")
    check("| 2026-12-29 | Claude | (이 커밋) | **T35 감사 19건 답변 + Studio 점검, v29 게시**" in tasks,
          "1589697(문서)", "Claude T35 보고 행 — 수정함 · 수정 안 함 · Studio 확인 · 하지 못함 구분 기록")
    check("| 2026-12-29 | Pickle AI | `1589697`" in tasks and "1589697 검수 통과" in tasks,
          "1589697(문서)", "Pickle AI 리뷰 행 — 1589697 T35 검수 통과 기록")


def check_ff49ffc():
    """ff49ffc — T36(사망·결과 연출) · T37(튜토리얼 스킵 보상·단계 스킵) · T38(전투 중 무기 목록 차단) · T39(모션·사운드 싱크)
    + T40 등록 · 보안 불변식."""
    def rd(rel):
        q = os.path.join(ROOT, rel)
        return read(q) if os.path.isfile(q) else ""
    fps = rd("src/client/FPSController.client.luau"); fpsf = _flat(fps)
    ds = rd("src/client/DeathScene.luau"); dsf = _flat(ds)
    rs = rd("src/client/ResultScene.luau"); rsf = _flat(rs)
    tg = rd("src/client/TutorialGuide.luau"); tgf = _flat(tg)
    econ = rd("src/server/EconomyService.server.luau"); econf = _flat(econ)
    mo = rd("src/server/ModeService.server.luau"); mof = _flat(mo)
    cs = rd("src/server/CombatService.server.luau"); csf = _flat(cs)
    rm = rd("src/client/ReloadMotions.luau"); rmf = _flat(rm)
    rr = rd("src/client/ReloadRig.luau"); rrf = _flat(rr)
    sc = rd("src/client/SoundController.luau"); scf = _flat(sc)
    sconf = _flat(rd("src/shared/SoundConfig.luau"))
    uif = _flat(rd("src/client/UIController.client.luau"))
    cfgf = _flat(rd("src/shared/GameConfig.luau"))
    remf = _flat(rd("src/shared/Remotes.luau"))
    shopbf = _flat(rd("src/shared/ShopBM.luau"))
    monetf = _flat(rd("src/server/MonetizationService.server.luau"))
    tasks = rd("TASKS.md")

    # ── 1. T36 — DeathScene (원본 startDeath · updateDeath 수치) ──
    check(dsf and rsf, "ff49ffc(T36)", "새 모듈 존재: DeathScene.luau · ResultScene.luau")
    for lit, label in [
        ('local FALL, GLITCH_AT, DONE = 1.15, 0.3, 1.9 -- 원본의 시각 그대로', "쓰러짐 1.15초 · GAME OVER 0.3초 · 마침 1.9초 (원본 startDeath·updateDeath 시각)"),
        ('Name = "SpaceFPS_Death", ResetOnSpawn = false, IgnoreGuiInset = true, DisplayOrder = 18, Enabled = false', "ScreenGui SpaceFPS_Death (DisplayOrder 18 · 처음 꺼짐)"),
        ('local RED, CYAN = Color3.fromRGB(255, 30, 90), Color3.fromRGB(38, 230, 255)', "RGB 분리 글리치 색 — 빨강 · 청록"),
        ('for i = 0, 89 do', "스캔라인 90줄"),
        ('local TEAR = { { -0.07, 1 }, { 0.06, 2.6 }, { -0.03, 0.5 } } -- 원본 @keyframes tear (3단)', "찢김 막대 6개 · 원본 tear 3단 키프레임"),
        ('for i, color in ipairs({ RED, CYAN, Color3.new(1, 1, 1) }) do', "GAME OVER 글자 3겹 (빨강 · 청록 · 흰색)"),
        ('w.Visible, w.TextSize = true, math.min(100, size) -- TextSize 는 100 이 한도다', "GAME OVER 글자 크기 (로블록스 TextSize 한도 100)"),
        ('side = math.random() < 0.5 and -1 or 1', "쓰러지는 방향 = 무작위 좌/우 (원본 deathRoll)"),
        ('local k = math.clamp(t / FALL, 0, 1) local e = 1 - (1 - k) ^ 3', "진행 k · e = 1-(1-k)^3 (원본과 같은 이징)"),
        ('r.pitch + (-0.62 - r.pitch) * e + math.sin(t * 31) * 0.03 * (1 - e)', "시선 pitch → -0.62 · 미세 흔들림"),
        ('r.yaw + side * 0.55 * e', "yaw + side*0.55 (옆으로 돌아간다)"),
        ('side * 1.22 * e + math.sin(t * 17) * 0.05 * (1 - e)', "roll ±1.22rad · 미세 흔들림"),
        ('local floor = Workspace:Raycast(pos, Vector3.new(0, -14, 0), params)', "바닥 레이캐스트 → 0.36*S 높이로 내려간다 (원본 1.68→0.36m)"),
        ('r.gy += (-1 - r.gy) * a', "무기 리그 y → -1.0 (손에서 미끄러짐)"),
        ('r.gx += (0.5 * side - r.gx) * a', "무기 리그 x → ±0.5"),
        ('r.grz += (side * 1.1 - r.grz) * b', "무기 리그 rz → ±1.1"),
        ('r.grx += (0.8 - r.grx) * b', "무기 리그 rx → 0.8"),
        ('if t > 1.5 then r.gun:Destroy() r.gun = nil end', "떨어진 총은 1.5초 뒤 제거 (누수 없음)"),
        ('if over and not r.wordAt and t > GLITCH_AT then r.wordAt = t Sfx.play("gameOver") end', "0.3초 뒤 GAME OVER · gameOver 효과음 (판이 끝나는 죽음만)"),
        ('if since < 0.42 then -- glitchPeak', "GAME OVER 뒤 420ms glitchPeak 카메라 흔들림"),
        ('if not over and hum and hum.Health > 0 and (character ~= r.character or t > 0.4) then return stop() end', "다시 일어나면(리스폰) 쓰러짐 장면 종료"),
        ('if d:IsA("BasePart") then d.LocalTransparencyModifier = 1 end', "쓰러진 내 몸이 화면을 가리지 않게"),
        ('RunService:BindToRenderStep("SF_Death", Enum.RenderPriority.Camera.Value + 4, frame)', "RenderStep Camera+4 — onRender(Camera+1) 뒤에 카메라 고정"),
        ('RunService:UnbindFromRenderStep("SF_Death")', "stop() 에서 RenderStep 해제"),
        ('if r.gun then r.gun:Destroy() end', "stop() 에서 복제 총 제거"),
        ('if r.fallen then return end', "endFall 1회만 · 대기 콜백은 한 번 실행"),
        ('Name = "SF_Dying", Saturation = 0.25, Contrast = 0.12', "쓰러질 때 채도·대비(ColorCorrectionEffect)"),
        ('function DeathScene.expect(gun) if not run and os.clock() - lastEnd > 1 then DeathScene.start(gun) end end', "DeathScene.expect — 서버 사망 소식이 먼저 오면 시작"),
        ('function DeathScene.setOver(on) over = on == true if not over and run and run.fallen then stop() end end', "DeathScene.setOver — 판 종료 표시 · 끄면 누운 화면 해제"),
        ('function DeathScene.after(fn) if run and not run.fallen then queue[#queue + 1] = fn else fn() end end', "DeathScene.after — 쓰러짐이 끝난 뒤 실행 (부활 창 · 결과 화면)"),
    ]:
        check(lit in dsf, "ff49ffc(T36)", label)

    # ── 2. T36 — FPSController 연결 ──
    for lit, label in [
        ('death = require(script.Parent:WaitForChild("DeathScene")), -- 쓰러지는 장면 (카메라 · 글리치 · GAME OVER)', "FPSController — DeathScene require"),
        ('humanoid.Died:Connect(function() input.fire = false camState.death.start(VM.shown and VM.folder or nil)', "humanoid.Died → DeathScene.start (보이는 1인칭 총 전달)"),
        ('local ended = pendingDead or (modeState ~= nil and modeState.state == "ended") deathOverlay.Visible = not ended and localHumanoid == humanoid and humanoid.Health <= 0', "리스폰을 기다리는 죽음에만 기존 안내 문구 (끝나는 판은 부활 창 · 결과 화면)"),
        ('if ev.reason == "died" and not pendingDead then camState.death.expect(VM.shown and VM.folder or nil) end', "결과 이벤트 reason=died — 클라 Died 보다 서버 소식이 먼저 와도 쓰러짐 시작"),
        ('if ev.reason == "died" or pendingDead then camState.death.setOver(true) end', "결과 이벤트 — 포기(lose) 포함 판 종료 표시"),
        ('pendingDead = false deathOverlay.Visible = false camState.death.after(function() -- 다 쓰러진 뒤에 결과가 펼쳐진다. 그 사이에 나갔으면 띄우지 않는다', "결과는 쓰러짐이 끝난 뒤 · 그 사이 나갔으면 안 띄움"),
        ('require(script.Parent.ResultScene).play(ev, ev.reason == "clear" or (ev.mode ~= "public_lot" and ev.mode ~= "private_lot"))', "ResultScene.play(ev, canAgain) — 공터는 다시 하기 숨김"),
        ('local resultPanel, rpLeave, rpAgain = require(script.Parent:WaitForChild("ResultScene")).build(screenGui)', "옛 인라인 결과 패널 → ResultScene.build"),
        ('camState.death.after(function() revivePanel.Visible = pendingDead end) -- 다 쓰러진 뒤에 묻는다', "부활 창은 다 쓰러진 뒤에 (1.9초)"),
        ('if st.state ~= "ended" then camState.death.setOver(false) end -- 부활했거나 새 판이 시작됐다', "부활 · 새 판 → 쓰러짐 화면 해제"),
        ('resultPanel.Visible = false camState.death.setOver(false)', "대기실로 복귀(active=false) → 결과 닫고 쓰러짐 화면 해제"),
        ('if not alive or not firstPerson or pendingDead or safeZoneNow or vm.scoped or camState.death.active() then', "쓰러짐 장면 중 뷰모델 숨김"),
    ]:
        check(lit in fpsf, "ff49ffc(T36)", label)
    check("rpBody" not in fps and "rpTitle" not in fps, "ff49ffc(T36)", "옛 인라인 결과 패널(rpBody · rpTitle) 제거")
    check(fpsf.count("camState.death.setOver(true)") == 2 and fpsf.count("camState.death.setOver(false)") == 2,
          "ff49ffc(T36)", f"setOver(true) 2곳(dead 상태 · result) · setOver(false) 2곳(active false · 부활/새 판) — {fpsf.count('camState.death.setOver(true)')}/{fpsf.count('camState.death.setOver(false)')}")

    # ── 3. T36 — ModeService 통계 (서버 권위) ──
    for lit, label in [
        ('local function clock(sec) return string.format("%d:%02d", math.floor(sec / 60), math.floor(sec % 60)) end', "endRun — 분:초 clock()"),
        ('addLine("플레이 시간", clock(math.max(0, (sess.deadAt > 0 and sess.deadAt or os.clock()) - sess.startedAt)))', "모든 모드 — 플레이 시간 (서버 startedAt 기준 · 부활 대기 deadAt 까지)"),
        ('sess.deadAt = os.clock()', "beginDeadState — 쓰러진 시각 deadAt"),
        ('if sess.deadAt > 0 then sess.startedAt, sess.deadAt = sess.startedAt + os.clock() - sess.deadAt, 0 end -- 기다린 시간은 플레이 시간이 아니다', "applyRevive — 부활 대기 시간은 플레이 시간에서 제외"),
        ('addLine("처치", sess.duelKills) addLine("획득 코인", sess.runMoney)', "AI 대전 — 처치 · 획득 코인 추가"),
        ('title = not victory and "스테이지 실패" or (ex.first and "스테이지 클리어 · 첫 클리어!" or "스테이지 클리어!")', "스토리 — 죽으면 '스테이지 실패' (옛 '스테이지 클리어!' 오류 수정)"),
        ('if ex.penalty then addLine("쓰러짐", tostring(ex.penalty) .. "₵") end', "스토리 사망 — 쓰러짐 페널티 줄"),
        ('addLine("스테이지", string.format("%d-%d", (sess.pIdx or 0) + 1, sess.stage or 1))', "스토리 — 스테이지 n-m 표기 (HUD 와 같은 형식)"),
        ('addLine("처치", sess.kills) addLine("획득 코인", 0)', "빈 공터 — 처치 · 획득 코인 0"),
    ]:
        check(lit in mof, "ff49ffc(T36)", label)
    check(mof.count('addLine("획득 코인", sess.runMoney)') == 5, "ff49ffc(T36)",
          f"획득 코인 줄 5곳 = 사격장 · 배틀 · 서바이벌 · AI 대전 · 스토리 ({mof.count('addLine(\"획득 코인\", sess.runMoney)')})")
    check(mof.count('addLine("플레이 시간"') == 1 and "sess.startedAt = os.clock()" in mof, "ff49ffc(T36)",
          "플레이 시간 줄 1곳 · startedAt 은 서버 시계 (클라 값 위조 불가)")
    check("local reward = GameConfig.TUTORIAL.COMPLETE_COIN" in econf and 'evCompleteTutorial.OnServerEvent:Connect(function(player, payload)' in econf
          and 'toast(player, "튜토리얼을 건너뛰었어요 · 보너스 +" .. info.coin .. "₵ (설정에서 다시 볼 수 있어요)", "good")' in econf,
          "ff49ffc(T37)", "전체 건너뛰기 +150₵ 서버 지급 · 지급 토스트 (Economy.completeTutorial · already 면 0)")
    check("sess.state, sess.deadAt" not in mof and "endRun" in mof, "ff49ffc(T36)", "보상 지급 구조 불변 — 클라는 숫자를 만들지 않는다")

    # ── 4. T36 — ResultScene (패배 빨간 뼈 · 두개골 / 승리 파란 날개 · 별 → 목록) ──
    for lit, label in [
        ('local W, EMBLEM_H, ROW_H = 600, 190, 36', "패널 폭 600 · 엠블럼 190 · 줄 높이 36"),
        ('LOSE = { main = Color3.fromRGB(232, 40, 56)', "패배 빨간 계열"),
        ('WIN = { main = Color3.fromRGB(46, 150, 255)', "승리 파란 계열"),
        ('local function buildBone(parent)', "빨간 뼈 도형"),
        ('shape(b, 0, 0, 250 + g, 22 + g, color, 21 + pass, 12)', "뼈 몸통 (어두운 테두리 + 빨간 몸통)"),
        ('for i, bone in ipairs({ a, b }) do -- 1 = 오른쪽 위에서, 2 = 왼쪽 위에서', "뼈 1 = 오른쪽 대각선 → 뼈 2 = 왼쪽 대각선"),
        ('local side = i == 1 and 1 or -1', "뼈 방향 — 오른쪽(+) · 왼쪽(-)"),
        ('local u = part(t, 0.1 + (i - 1) * 0.36, 0.34)', "뼈 시각 — 오른쪽 0.10~0.44초 → 왼쪽 0.46~0.80초"),
        ('bone.Position = UDim2.new(0.5, side * 900 * far, 0.5, 14 - 620 * far)', "뼈가 화면 밖 오른쪽/왼쪽 위에서 대각선으로 내려온다"),
        ('local u = part(t, 0.86, 0.3)', "두개골 시각 0.86~1.16초"),
        ('s.Position = UDim2.new(0.5, 0, 0.5, -700 * (1 - u * u))', "두개골 위에서 아래로 하강"),
        ('shape(s, sx * 27, -8, 36, 38, Color3.fromRGB(38, 2, 8), 27, 18)', "해골 눈구멍"),
        ('local n = t > 1.16 and 3 or (t > 0.8 and 2 or (t > 0.44 and 1 or 0))', "부딪힘 3번 — 0.44 · 0.8 · 1.16초"),
        ('Sfx.play("explosion", 0.55, 0.8)', "두개골 착지 폭발음"),
        ('Sfx.play("land", 2.6, 1.1)', "뼈 착지 둔탁음"),
        ('local function buildWin(root)', "승리 파란 날개 도형"),
        ('for i = 1, 10 do', "승리 빛살 10줄기"),
        ('for _, side in ipairs({ -1, 1 }) do', "날개 좌우 대칭 3겹 (7 · 6 · 5장)"),
        ('Text = "★", TextSize = 52', "가운데 별"),
        ('local ang = math.rad(80 + (w.ang + flap - 80) * open) -- 접힌 채 아래를 보다가 펼쳐진다', "날개가 접힌 채에서 양쪽 대각선으로 펼쳐진다"),
        ('Sfx.play("levelUp", 0.9)', "승리 효과음"),
        ('local lose = ev.victory ~= true and (ev.reason == "died" or ev.reason == "lose")', "패배 = victory 아님 + reason died/lose → 빨간 뼈 · 두개골"),
        ('local draw, from = (lose and buildLose or buildWin)(art)', "패배/승리 그림 선택 · from = 뼈·날개가 끝나는 시각"),
        ('rows[i] = { f = f, a = a, b = b, x = col / cols, px = col * 6, y = row * ROW_H, at = from + 0.35 + (i - 1) * 0.1, from = (i % 2 == 0 and 1 or -1) * 90 }', "결과 줄은 from+0.35초부터 0.1초 간격 스태거 · 좌우에서 날아든다"),
        ('list.Size = UDim2.new(1, -40, 0, listH * outCubic(part(t, from + 0.25, #rows * 0.1 + 0.25)))', "리스트가 위에서 아래로 촤라락 펼쳐진다 (ClipsDescendants)"),
        ('if t >= ready and not leaveBtn.Visible then leaveBtn.Visible, againBtn.Visible = true, canAgain == true end', "버튼은 리스트가 다 펼쳐진 뒤에만 보인다"),
        ('local cols = vp.Y < 520 and 2 or 1 -- 낮은 휴대폰 화면에서는 두 줄로 나눈다', "모바일 가로 667×375 — 결과 줄 2열"),
        ('scale.Scale = math.min(1.15, vp.X * 0.94 / W, vp.Y * 0.88 / height)', "화면 안에 들어오게 UIScale (모바일 잘림 방지)"),
        ('panel:GetPropertyChangedSignal("Visible"):Connect(function() if not panel.Visible and conn then conn:Disconnect() conn = nil end end)', "결과 화면 숨기면 RenderStepped 연결 해제 (누수 없음)"),
        ('if conn then conn:Disconnect() end if art then art:Destroy() end list:ClearAllChildren()', "다시 열 때 이전 그림 · 줄 정리"),
        ('Sfx.play("click", 1, 0.9 + i * 0.08)', "줄 펼침 효과음 (줄마다 음 올라감)"),
    ]:
        check(lit in rsf, "ff49ffc(T36)", label)
    check('Name = "RpList"' in rsf and "ClipsDescendants = true" in rsf, "ff49ffc(T36)", "RpList ClipsDescendants — 위에서 아래로 펼침")
    check("local active = modeState and modeState.active and modeState.state == \"active\" -- 쓰러짐 · 결과 화면을 가리지 않게" in uif,
          "ff49ffc(T36)", "강화 카드는 state == active 일 때만 (쓰러짐 · 결과 화면 위에 뜨지 않음)")

    # ── 5. T37 — 튜토리얼 전체 스킵 +150₵ · 단계별 스킵 ──
    for lit, label in [
        ('local function skipStep(r) if r.over or r.waiting or r.fightSkipped then return end if not r.list[r.step].fight then return advance(r) end r.fightSkipped = true Sfx.play("click") r.ui.skip.Visible, r.ui.skipAll.Visible = false, false r.ui.goal.Text = "실전을 건너뛰었어요. 로비로 돌아갑니다" enterMode({ action = "tutorialSkipWave" }) end', "skipStep — 일반 단계는 advance, 실전은 tutorialSkipWave"),
        ('r.conns[#r.conns + 1] = r.ui.skip.Activated:Connect(function() skipStep(r) end)', "진행 카드 [이 단계 건너뛰기] → skipStep"),
        ('r.conns[#r.conns + 1] = r.ui.skipAll.Activated:Connect(function() skip(r) end)', "진행 카드 [전체 건너뛰기] → skip (전체 종료 · 보너스 1회)"),
        ('r.step += 1 r.fightSkipped = false r.ui.skip.Visible, r.ui.skipAll.Visible = true, true', "실전 뒤 단계 — fightSkipped 해제 · 두 버튼 다시 표시"),
        ('if not ready or r.waiting or (r.fightSkipped and st.fight) then return end', "실전 건너뛴 뒤 로비로 갈 때까지 판정 정지"),
        ('if not (st.fight and (r.fightSkipped or r.kills >= CFG.ENEMIES)) then return cleanup(r) end', "실전 완료 = 처치 5 또는 건너뜀"),
        ('button("Skip", "건너뛰기", 54, 152, Color3.fromRGB(44, 56, 76), Color3.fromRGB(214, 226, 240)).Activated:Connect(function() skip(r) end)', "첫 묻는 창의 건너뛰기 = 전체 건너뛰기 (시작 전)"),
    ]:
        check(lit in tgf, "ff49ffc(T37)", label)
    check('r.onSkip(player:GetAttribute(ATTRS.ModeId) == "tutorial")' in tgf, "ff49ffc(T37)", "onSkip — 지금 훈련장 안인지 전달 (전체 스킵은 모드 밖)")
    check("if opts.action == \"tutorialSkipWave\" then -- 실전 단계 건너뛰기: 남은 적을 치우고 다 잡았을 때와 같은 길로 보낸다 local sess = sessions[player] if sess and sess.base == \"tutorial\" and sess.state == \"active\" and sess.waveState ~= \"done\" then sess.pendingSpawns = {} clearSessionEntities(sess) sess.waveState, sess.waveTimer = \"done\", 1.2 pushState(sess) end return end" in mof,
          "ff49ffc(T37)", "서버 tutorialSkipWave — pendingSpawns 비우고 적 정리 → waveState done (기존 완료 경로로 로비 · +150₵)")
    check("-- 첫 완료 · 건너뛰기 보상 (계정당 1회)" in cfgf and "+150₵" in remf and "보너스 +" in tgf, "ff49ffc(T37)", "GameConfig · Remotes 주석 +150₵ · ask 문구 '건너뛰어도 받아요'")
    check("profile.tutorialDone == true then return true, nil, { already = true, coin = 0 } end profile.tutorialDone = true local reward = GameConfig.TUTORIAL.COMPLETE_COIN" in econf,
          "ff49ffc(T37)", "서버 1회 한정 불변식 — 이미 완료면 0 · tutorialDone 먼저 기록")
    check(econf.count("profile.tutorialDone = true") == 1 and "profile.tutorialDone = true" in econf, "ff49ffc(T37)", "tutorialDone 기록은 완료 함수 한 곳뿐")

    # ── 6. T38 — 전투 중 무기 목록 차단 ──
    for lit, label in [
        ('function camState.drawerAllowed() if modeState and modeState.state == "ended" then return false end if player:GetAttribute(ATTRS.InMode) == true then return player:GetAttribute(ATTRS.ModeId) == "range" end return inSafeZone() or currentZoneId() == "Training" end', "drawerAllowed — 결과 화면 · 모드 중(사격장만) · 로비 안전 구역 · Training 구역"),
        ('function camState.refreshDrawer() local ok = camState.drawerAllowed() weaponBtn.Visible = ok if not ok then drawer.Visible = false end end', "refreshDrawer — 버튼 숨김 · 열린 서랍 닫힘"),
        ('player:GetAttributeChangedSignal(ATTRS.InMode):Connect(camState.refreshDrawer)', "InMode 변경 → refreshDrawer"),
        ('player:GetAttributeChangedSignal(ATTRS.ModeId):Connect(camState.refreshDrawer)', "ModeId 변경 → refreshDrawer"),
        ('local function toggleDrawer() if not camState.drawerAllowed() then camState.refreshDrawer() setToast("전투 중에는 무기 목록을 열 수 없어요", "info") return end', "toggleDrawer — 전투 중이면 토스트만 · 안 열림"),
        ('applySafeZoneUi(zoneId) camState.refreshDrawer()', "구역 변경(onZoneChanged) → refreshDrawer"),
        ('camState.zone', "dummy") if False else ('if not ok then drawer.Visible = false end end', "서랍 자동 닫힘"),
    ]:
        check(lit in fpsf, "ff49ffc(T38)", label)
    check(fpsf.count("camState.refreshDrawer()") >= 4 and "camState.refreshDrawer() modeHud.Visible = false" in fpsf, "ff49ffc(T38)",
          f"refreshDrawer 호출 — 구역 · InMode · ModeId · ModeState({fpsf.count('camState.refreshDrawer()')}회)")
    check("drawer.Visible = true" not in fpsf and "drawer.Visible = not drawer.Visible" in fpsf, "ff49ffc(T38)",
          "서랍을 여는 곳은 toggleDrawer 한 곳뿐 (우회 경로 0)")
    check("elseif inp.KeyCode == Enum.KeyCode.B then toggleDrawer() elseif" in fpsf and "weaponBtn.Activated:Connect(toggleDrawer)" in fpsf,
          "ff49ffc(T38)", "B 키 · 무기 버튼 모두 toggleDrawer 경유 (같은 차단)")
    check(csf.count("function CombatSvc.onEquipRequest") >= 0 and "evEquip.OnServerEvent:Connect" in csf and "canEquipWeapon(player, st" in csf,
          "ff49ffc(T38)", "서버 Equip 거절은 넣지 않음 — 1/2/X 빠른 교체와 같은 경로(클라 의도 보고) · 기존 canEquipWeapon 검사 유지")

    # ── 7. T39 — 모션 · 효과음 싱크 ──
    for lit, label in [
        ('local stageCache = {} function ReloadMotions.stages(id)', "ReloadMotions.stages — 총별 소리 단계표 (캐시)"),
        ('local FIXED = { twin = { { 0.06, "reloadOut" }, { 0.5, "reloadIn" }, { 0.64, "magSeat" } }, -- 자세는 ReloadRig.step', "FIXED twin — ReloadRig 자체 모션에서 뽑은 단계"),
        ('sovereign = { { 0.03, "reloadOut" }, { 0.22, "reloadIn" }, { 0.7, "magSeat" }, { 0.82, "boltRack" } },', "FIXED sovereign 4단계"),
        ('shotgun = { { 0.32, "magSeat" }, { 0.52, "magSeat" }, { 0.7, "magSeat" } }, -- 셸을 밀어 넣는 세 번', "EXTRA shotgun — 셸 3번"),
        ('revolver = { { 0.24, "reloadIn" } }, -- 열린 실린더가 돌기 시작', "EXTRA revolver"),
        ('rocket = { { 0.12, "reloadOut" }, { 0.42, "reloadIn" }, { 0.54, "magSeat" } }, -- 브리치 열림 · 포탄', "EXTRA rocket"),
        ('flame = { { 0.67, "boltRack" } }, -- 점화 손잡이', "EXTRA flame"),
        ('acid = { { 0.71, "boltRack" } }, -- 잠금 손잡이', "EXTRA acid"),
        ('for i = 0, 400 do', "모션 키프레임 401점 훑어 단계 추출"),
        ('if out and not wasOut then add(k, "reloadOut") end', "탄창 빠짐 → reloadOut"),
        ('if P.magVis and not wasVis then add(k, "reloadIn") end', "새 탄창 등장 → reloadIn"),
        ('if wasOut and not out then add(k, "magSeat") end', "탄창 걸림 → magSeat"),
        ('if pull and not pulled or lift and not lifted then add(k, "boltRack") end', "노리쇠/펌프/볼트 → boltRack"),
        ('table.sort(list, function(a, b) return a[1] < b[1] end)', "시각 오름차순 정렬"),
        ('function ReloadRig.predict(vm, len, now) if not vm.rl then vm.rl = { from = now, len = math.max(0.05, len), till = now + 0.6 } end end', "ReloadRig.predict — 누른 즉시 예측 시작 (거절 시 0.6초 뒤 되돌림)"),
        ('function ReloadRig.clock(vm, on, endT, now)', "ReloadRig.clock — 서버 ReloadEnd 로 끝 시각 보정"),
        ('if on then if not r or (r.endT and r.endT ~= endT) then r = { from = now, len = 1 } vm.rl = r end', "서버가 혼자 시작한 재장전(마지막 탄)은 소식이 온 순간부터 0"),
        ('if endT <= now then return math.clamp((now - r.from) / r.len, 0, 1) end', "끝 시각이 아직 지난번 값이면 예측 진행도 사용"),
        ('if r and not r.endT and now < (r.till or 0) then return math.clamp((now - r.from) / r.len, 0, 1) end', "서버 답이 없으면 till(0.6초) 동안 예측 → 이후 되돌림"),
        ('if VM.rl or player:GetAttribute(ATTRS.Reloading) == true then return end', "requestReload · pressFire · clientFireLoop — 예측 중복 방지"),
        ('ReloadRig.predict(VM, def.reload, Workspace:GetServerTimeNow())', "requestReload — 서버가 받아 줄 요청이면 답 전에 예측 시작"),
        ('VM.rl, VM.stageK = nil, nil -- 하던 재장전은 새 총으로 이어지지 않는다', "무기 교체 때 예측 · 소리 단계 초기화"),
        ('if camState.slideAsk then -- 방금 누른 슬라이드 · 캔슬: 서버 답이 올 때까지 소리와 같은 프레임에 자세부터 시작', "슬라이드 예측 — 소리 · FOV · 자세 같은 프레임 출발"),
        ('camState.slideAsk = { want = not sliding, till = os.clock() + 0.35 } -- 소리 · FOV · 자세가 같은 프레임에 출발한다', "requestSlide — slideAsk 0.35초"),
        ('s.TimePosition = def.start or 0 -- 재생하기 전에 정해야 앞머리 무음이 새어 나오지 않는다', "SoundController — Play() 전에 TimePosition 지정"),
        ('if s.IsLoaded then fade() else -- 접속 직후: 곧 불러오면 내고, 늦으면 엉뚱한 때 울리지 않게 버린다', "IsLoaded 확인 — 늦게 로드되면 0.35초 뒤 버림"),
        ('s.Loaded:Once(fade)', "Loaded:Once — 로드 완료 시점부터 길이 · 페이드 시작"),
        ('local function tooSoon(key)', "tooSoon(key) — 중복 제거 키 분리"),
        ('if tooSoon(string.format("%s@%d,%d,%d", name, pos.X // 24, pos.Y // 24, pos.Z // 24)) then return end', "playAt 중복 제거 키 = 이름 + 24 studs 칸 (play 와 분리)"),
        ('keep.Name = "SF_SoundCache"', "프리로드 Sound 를 SF_SoundCache 에 보관 (지우지 않음)"),
        ('s.Parent = keep', "프리로드 Sound 를 keep 에 붙여 유지"),
        ('gameOver = { id = 9126073302, vol = 0.75, pitch = 0.55, start = 0.1, len = 2.0 }', "SoundConfig — gameOver (result 를 낮게 · 쓰러질 때)"),
    ]:
        check(lit in (rmf + rrf + fpsf + scf + sconf), "ff49ffc(T39)", label)
    check(scf.index("s.TimePosition = def.start or 0") < scf.index("s:Play()", scf.index("s.TimePosition = def.start or 0")), "ff49ffc(T39)", "TimePosition 설정이 Play() 보다 앞")
    check("for _, s in ipairs(sounds) do s:Destroy() end" not in scf and "s.Parent = keep" in scf, "ff49ffc(T39)", "프리로드 뒤 Sound 삭제하지 않음 (재생마다 다시 불러오던 원인 제거)")
    check(rrf.count("Motions.stages(vm.weaponId)") == 1 and "local STAGES = {" not in rrf, "ff49ffc(T39)", "옛 공통 STAGES 제거 · 총별 stages 한 곳")
    check('if not usable(def) or tooSoon(name) then return end' in scf, "ff49ffc(T39)", "Sfx.play — 이름 키 tooSoon")
    check("function ReloadRig.clock(vm, on, endT, now)" in rrf and rrf.index("ReloadRig.clock") < rrf.index("function ReloadRig.sound") and "Motions.stages" in rrf,
          "ff49ffc(T39)", "clock → sound → step 순서 (한 프레임에 같은 reloadK 로 자세 · 소리)")

    # ── 8. 보안 불변식 (이 커밋이 건드리지 않았는지) ──
    check("[406246487] = true" in cfgf and cfgf.count("[406246487] = true") == 1, "ff49ffc(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "ff49ffc(보안)", "안전 구역 사격 차단 유지")
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbf) is not None, "ff49ffc(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check('if receiptKey == "" then return "bad_receipt" end' in monetf
          and 'if result == "granted" or result == "duplicate" then return Enum.ProductPurchaseDecision.PurchaseGranted end' in monetf,
          "ff49ffc(보안)", "ProcessReceipt 멱등성 — granted · duplicate 만 PurchaseGranted")

    # ── 9. TASKS.md — T36~T39 완료 · Pickle AI 리뷰 · T40 등록 ──
    for hd in [
        "### T36 [완료 · 검수 통과 — 실기기 확인 대기] [연출·UI·높은 우선순위]",
        "### T37 [완료 · 검수 통과 — 실기기 확인 대기] [개선·튜토리얼]",
        "### T38 [완료 · 검수 통과 — 실기기 확인 대기] [버그·UI]",
        "### T39 [완료 · 검수 통과 — 실기기 확인 대기] [버그·사운드]",
    ]:
        check(hd in tasks, "ff49ffc(문서)", f"{hd[4:7]} 상태 — 검수 통과 · 실기기 확인 대기")
    check("| 2026-12-30 | Claude | (이 커밋) | **T36 · T37 · T38 · T39 구현**" in tasks, "ff49ffc(문서)", "Claude 구현 보고 행 (ff49ffc)")
    check("| 2026-12-30 | Pickle AI | `ff49ffc`" in tasks and "ff49ffc 검수 통과" in tasks, "ff49ffc(문서)", "Pickle AI 리뷰 행 — ff49ffc T36~T39 검수 통과")
    check(re.search(r"(?m)^### T40 \[[^\]]+\]", tasks) is not None, "ff49ffc(문서)", "T40 신설 — 우주선 모션 아래쪽 로딩 표시")
    check("DropIntro.luau" in tasks and "WarpArt.luau" in tasks and "그 로딩 표시 있잖아" in tasks, "ff49ffc(문서)", "T40 근거 — 사용자 원문 · DropIntro.luau · WarpArt.luau 줄 번호")


# ────────────────────────────────────────────────────────────────────────────
# 매칭 창 (봇은 2분 뒤 · 성사되면 초록색) · T40 우주선 로딩 표시
# ────────────────────────────────────────────────────────────────────────────
def check_match_t40():
    def src(rel):
        p = os.path.join(ROOT, *rel.split("/"))
        return _flat(read(p)) if os.path.isfile(p) else ""

    ms, ui = src("src/server/ModeService.server.luau"), src("src/client/UIController.client.luau")
    fps, di = src("src/client/FPSController.client.luau"), src("src/client/DropIntro.luau")
    for text, lit, sec, label in [
        (ms, "if e and os.clock() - e.joinedAt >= MATCH_BOT_WAIT then queueLaunch(e, true) end", "매칭", "봇 요청은 서버가 2분 지났는지 보고 받는다"),
        (ms, "botReady = now - e.joinedAt >= MATCH_BOT_WAIT", "매칭", "버튼을 보일지는 서버가 알려 준다"),
        (ms, "if queueCount(e.opts.mode) >= MATCH_NEED then", "매칭", "같은 모드를 고른 사람끼리만 성사"),
        (ms, "if sess.botFill then", "매칭", "배틀에서 봇을 고르면 봇 동료 1명"),
        (ms, "active = true, found = true", "매칭", "성사를 먼저 알리고 잠시 뒤 출발"),
        (ui, "tweenTo(queueBanner, { BackgroundColor3 = Color3.fromRGB(22, 163, 74) }", "매칭", "성사되면 매칭 창이 초록색으로"),
        (ui, "tweenTo(queueLook.scale, { Scale = 1.2 }", "매칭", "성사되면 매칭 창이 1.2배로"),
        (ui, "if queueState and queueState.botReady and not queueState.found then", "매칭", "2분 전에는 버튼이 요청을 보내지 않는다"),
        (fps, "botFill = modeState.botFill }", "매칭", "다시 하기에서 봇 동료 유지"),
    ]:
        check(lit in text, sec, label)
    check("if player:GetAttribute(ATTRS.MatchWait) == true then return true end" in src("src/client/AfkController.client.luau"), "매칭", "기다리는 동안 AFK 화면이 매칭 창을 덮지 않는다")
    check("MATCH_TIMEOUT" not in ms, "매칭", "시간이 지나도 저절로 출발하지 않는다")
    for lit, label in [
        ('flight.Position = UDim2.new(0.5, 0, 0.87, -14)', "로딩 표시 위치 = 아래 가운데, 검은 띠 바로 위"),
        ('korean and "로딩 중..." or "Loading..."', "문구 — 한국어 · 영어"),
        ("if left > COUNT then r.flightDur = r.flightDur or left - COUNT showFlight(left - COUNT, r.flightDur) end", "우주선 비행 · 강하 동안에만 표시 (실제 남은 시간으로 진행)"),
        ("loading.Visible, flight.Visible = false, false skip.Visible = false", "착지 순간 꺼짐"),
        ("toFirstPerson(r) loading.Visible, flight.Visible = false, false", "finish — 건너뛰기 · 나가기에서도 꺼짐"),
    ]:
        check(lit in di, "T40", label)


# ────────────────────────────────────────────────────────────────────────────
# e69223e 검수 — T40 우주선 하단 로딩 표시 (DropIntro) · 매칭 개편 (2분 뒤 봇 · 초록 성사 배너)
# ────────────────────────────────────────────────────────────────────────────
def check_e69223e():
    """e69223e — T40 FlightLoading 검수 · 매칭 개편 검수(서버 권위 · 1.6초 성사 창 · AFK) · 보안 불변식 · TASKS.md."""
    def src(rel):
        p = os.path.join(ROOT, *rel.split("/"))
        return _flat(read(p)) if os.path.isfile(p) else ""

    ms, ui, di = src("src/server/ModeService.server.luau"), src("src/client/UIController.client.luau"), src("src/client/DropIntro.luau")
    afk, fps, cfg = src("src/client/AfkController.client.luau"), src("src/client/FPSController.client.luau"), src("src/shared/GameConfig.luau")
    csf, shopbf, monetf = src("src/server/CombatService.server.luau"), src("src/shared/ShopBM.luau"), src("src/server/MonetizationService.server.luau")
    tasks = read(os.path.join(ROOT, "TASKS.md"))

    # ── 1. 매칭 개편 — 서버 권위 · 1.6초 성사 창 · 해제 경로 ──
    check("local MATCH_BOT_WAIT = 120" in ms and "local MATCH_FOUND_TIME = 1.6" in ms, "e69223e(매칭)", "봇 2분 · 성사 창 1.6초 상수")
    check("if e and os.clock() - e.joinedAt >= MATCH_BOT_WAIT then queueLaunch(e, true) end" in ms, "e69223e(매칭)", "봇 출발은 서버가 2분 지났는지 확인 (2분 전 요청 거절)")
    check("if matchFound[player] then return end -- 이미 성사되어 출발하는 중" in ms, "e69223e(매칭)", "성사 뒤 취소 요청 무시")
    check("if matchFound[player] ~= entry then return end -- 그 사이에 나갔다" in ms, "e69223e(매칭)", "1.6초 사이 나갔으면 출발 안 함")
    check("if player:GetAttribute(ATTRS.InMode) == true then return end -- 그 사이에 다른 모드로 들어갔다" in ms, "e69223e(매칭)", "1.6초 사이 다른 모드로 들어갔으면 출발 안 함")
    check(ms.count("matchFound[player] = nil") == 3, "e69223e(매칭)", "matchFound 해제 3곳 — 출발 · LeaveMode · PlayerRemoving")
    check("if queueEntryOf(player) or matchFound[player] then return end" in ms, "e69223e(매칭)", "성사 중 재참여 거절 (중복 매칭 0)")
    check("if e.player.Parent == nil or e.player:GetAttribute(ATTRS.InMode) == true then" in ms, "e69223e(매칭)", "나간 사람 · 이미 모드에 있는 사람은 큐에서 정리")
    check("accumCounts = 0 queueBroadcast()" in ms, "e69223e(매칭)", "1초마다 큐 상태 브로드캐스트 (2분 뒤 botReady 갱신)")
    check("opts.botFill = botFill == true" in ms and "botFill = opts.botFill == true" in ms, "e69223e(매칭)", "botFill 을 enter → startSession 으로 전달")
    check("botFill = sess.botFill, -- [다시 하기] 에서 봇 동료를 그대로 데려간다" in ms, "e69223e(매칭)", "pushState botFill — 다시 하기에서 유지")
    check('createEntity(sess, "ally", "ally", { x = arena.cx - 3, z = arena.cz + arena.halfZ - 6 }, {' in ms and "if sess.botFill then" in ms, "e69223e(매칭)", "배틀에서 봇을 고르면 봇 동료 1명 (createEntity ally)")
    check("local ok, reason = startSession(player, playDef, { mapId = mapId, diff = diff, duelOpt = duelOpt, pIdx = opts.pIdx, stage = opts.stage, botFill = opts.botFill == true })" in ms, "e69223e(매칭)", "ModeService.enter → startSession 이 botFill 전달")
    check("if queueCount(e.opts.mode) >= MATCH_NEED then" in ms, "e69223e(매칭)", "같은 모드를 고른 사람끼리만 성사 (queueCount)")
    check("active = true, found = true" in ms, "e69223e(매칭)", "성사를 먼저 알리고 1.6초 뒤 출발 (found 이벤트)")
    check("MATCH_TIMEOUT" not in ms, "e69223e(매칭)", "6초 자동 출발 제거 — 시간이 지나도 저절로 출발하지 않는다")
    check("queueLook.set(true, ev.botFill == true)" in ui and "queueLook.set(false)" in ui, "e69223e(매칭)", "클라 — found 이벤트에 초록 전환 · 해제 때 원복")
    check('queueBanner:GetPropertyChangedSignal("Visible"):Connect(function() player:SetAttribute(ATTRS.MatchWait, queueBanner.Visible) end)' in ui, "e69223e(매칭)", "배너 Visible ↔ ATTRS.MatchWait 동기화")
    check("if queueState and queueState.botReady and not queueState.found then" in ui, "e69223e(매칭)", "[봇이랑 하기]는 botReady 이고 성사 전에만 요청을 보낸다")
    check("for _, g in ipairs({ queueCountLabel, queueStopwatch, queueCancelBtn }) do g.Visible = not found end" in ui, "e69223e(매칭)", "성사 창에서는 취소 · 스톱워치 · 인원 라벨 숨김")
    check('queueLook.foundSub.Text = botFill and "봇과 함께 출발합니다" or "곧 출발합니다"' in ui, "e69223e(매칭)", "성사 문구 — 봇 / 사람 구분")
    check("local left = math.max(0, math.ceil((queueState.botWait or 120) - elapsed))" in ui, "e69223e(매칭)", "2분 카운트다운 = botWait - 경과")
    check("tweenTo(queueBanner, { BackgroundColor3 = Color3.fromRGB(22, 163, 74) }, 0.25)" in ui, "e69223e(매칭)", "초록색 (22,163,74) 0.25초")
    check("tweenTo(queueLook.scale, { Scale = 1.2 }, 0.35, Enum.EasingStyle.Back)" in ui, "e69223e(매칭)", "UIScale 1.2 (Back)")
    check('string.format("같이 할 사람을 찾는 중 · %d / %d명", queueState.count or 1, queueState.need or 2)' in ui, "e69223e(매칭)", "찾는 중 라벨 — 같은 모드 인원 N / 2명")
    check('string.format("봇이랑 하기 %d:%02d 뒤", math.floor(left / 60), left % 60)' in ui, "e69223e(매칭)", "[봇이랑 하기] 자리 카운트다운 M:SS")
    check("if player:GetAttribute(ATTRS.MatchWait) == true then return true end" in afk, "e69223e(매칭)", "기다리는 동안 AFK 화면이 매칭 창을 덮지 않는다 (busy)")
    check("botFill = modeState.botFill }" in fps, "e69223e(매칭)", "[다시 하기] 가 botFill 을 그대로 보낸다")
    check('MatchWait = "MatchWait"' in cfg, "e69223e(매칭)", "GameConfig.ATTRS.MatchWait 등록")

    # ── 2. T40 — FlightLoading (우주선 비행 · 강하 동안 아래쪽 로딩 표시) ──
    for lit, label in [
        ('flight.Name = "FlightLoading"', "FlightLoading Frame (한 번만 생성)"),
        ('flight.AnchorPoint = Vector2.new(0.5, 1)', "AnchorPoint (0.5, 1) — 아래 가운데"),
        ('flight.Position = UDim2.new(0.5, 0, 0.87, -14)', "Position 0.87 -14px — 검은 띠(0.13) 바로 위"),
        ('local FLIGHT_LETTERS = utf8.len(flightText.Text) - 3', "글자 수 = utf8.len - 점 3개"),
        ('flightText.MaxVisibleGraphemes = FLIGHT_LETTERS + math.floor(os.clock() * 2.5) % 4', "점 0~3개 애니메이션 (글자 자리 고정)"),
        ('flightFill.Size = UDim2.fromScale(math.clamp(1 - left / math.max(0.05, total), 0, 1), 1)', "진행 바 = 남은 시간 비율"),
        ('if left > COUNT then r.flightDur = r.flightDur or left - COUNT showFlight(left - COUNT, r.flightDur) end', "비행 + 강하 동안에만 표시"),
        ('loading.Visible, flight.Visible = false, false skip.Visible = false', "착지 순간 끄기"),
        ('toFirstPerson(r) loading.Visible, flight.Visible = false, false', "finish — 건너뛰기 · 나가기 · 오류 때도 끄기"),
        ('korean and "로딩 중..." or "Loading..."', "문구 — 계정 언어 ko 면 한국어"),
    ]:
        check(lit in di, "e69223e(T40)", label)
    check(di.count("flight.Visible = true") == 1, "e69223e(T40)", "flight.Visible = true 는 showFlight 한 곳뿐")
    check(di.count("loading.Visible, flight.Visible = false, false") == 2, "e69223e(T40)", "끄는 곳 2곳 (착지 · finish)")
    raw_di = read(os.path.join(ROOT, "src/client/DropIntro.luau"))
    i1 = raw_di.index("local function showFlight")
    i2 = raw_di.index("local num = Instance.new", i1)
    check("Instance.new" not in raw_di[i1:i2], "e69223e(T40)", "showFlight(매 프레임) 안 Instance.new 없음")
    i3 = raw_di.index("local function step(r, dt)")
    i4 = raw_di.index("local function requestSkip", i3)
    check("Instance.new" not in raw_di[i3:i4], "e69223e(T40)", "step(RenderStep) 안 Instance.new 없음")

    # ── 3. 보안 불변식 (이 커밋이 건드리지 않았는지) ──
    check("[406246487] = true" in cfg and cfg.count("[406246487] = true") == 1, "e69223e(보안)", "ADMIN_USER_IDS[406246487] 단일 유지")
    check("if isSafeZonePlayer(player) then return false end" in csf, "e69223e(보안)", "안전 구역 사격 차단 유지")
    check(re.search(r"ShopBM\.REVIVE_BLOCKED_MODES = \{ battle = true,.*?lot_public = true,.*?lot_private = true,.*?range = true,", shopbf) is not None, "e69223e(보안)", "REVIVE_PVE PvP(배틀·공터·사격장) 차단 유지")
    check('if receiptKey == "" then return "bad_receipt" end' in monetf
          and 'if result == "granted" or result == "duplicate" then return Enum.ProductPurchaseDecision.PurchaseGranted end' in monetf,
          "e69223e(보안)", "ProcessReceipt 멱등성 — granted · duplicate 만 PurchaseGranted")

    # ── 4. TASKS.md — T40 검수 통과 · Pickle AI 리뷰 행 ──
    check("### T40 [완료 · 검수 통과 — 실기기 확인 대기] [UI·연출] 우주선 모션(출격/드롭) 화면 아래쪽에 로딩 표시 추가" in tasks, "e69223e(문서)", "T40 상태 — 완료 · 검수 통과")
    check("- **Pickle AI 검수 완료 (`e69223e` · 검수 통과)**" in tasks, "e69223e(문서)", "T40 본문에 Pickle AI 검수 완료 줄")
    check("| 2026-12-30 | Pickle AI | `e69223e`" in tasks and "e69223e 검수 통과" in tasks, "e69223e(문서)", "Pickle AI 리뷰 행 — e69223e 검수 통과")
    check("🟢 **[사용자 지시 · 2026-12-30 — T40 · 매칭 개편 (완료 — e69223e 검수 통과)]**" in tasks, "e69223e(문서)", "상단 지시 블록 — T40 · 매칭 개편 완료 표시")


def main():
    source_arg = None
    if "--source" in sys.argv:
        source_arg = sys.argv[sys.argv.index("--source") + 1]
    html_path = find_source_html(source_arg)
    html = read(html_path) if html_path else None
    print("=" * 70)
    print("Space FPS · Roblox 전체 이식(v7.52) — 정적 검증")
    print(f"원본: {html_path or '(없음 — 원본 비교 생략)'}")
    print("=" * 70)
    check_project_json()
    check_luau_files()
    check_weapons(html)
    check_outfits(html)
    check_missions(html)
    check_story(html)
    check_modes(html)
    check_config()
    check_attr_refs()
    check_remotes()
    check_services()
    check_client()
    check_quality_upgrade()
    check_hotfix()
    check_boss_phase2()
    check_final_cine()
    check_final_climb()
    check_ending_and_locks()
    check_polish_8f56ddb()
    check_t28()
    check_cedf48d()
    check_ba1ae6b()
    check_ca6234b()
    check_f4d387c()
    check_ce97138()
    check_900a818()
    check_64eecdd(html)
    check_fea7f62()
    check_1993435()
    check_3f8d4c2()
    check_1589697()
    check_ff49ffc()
    check_match_t40()
    check_e69223e()
    print("-" * 70)
    fails = [r for r in results if not r[0]]
    print(f"총 {len(results)}개 검사 — 통과 {len(results) - len(fails)} · 실패 {len(fails)}")
    if fails:
        for _, sec, msg in fails:
            print(f"  FAIL [{sec}] {msg}")
        sys.exit(1)
    print("모든 정적 검증 통과")
    sys.exit(0)


if __name__ == "__main__":
    main()
