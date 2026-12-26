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
"""
import json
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
        d = os.path.join(ROOT, base)
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if f.endswith(".luau"):
                    out.append(os.path.join(d, f))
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
        (r"x = 6\.3, z = -8\.0", "대기실 공용 공터 발판 (6.3, -8.0)"),
        (r"x = 9\.5, z = -8\.0", "대기실 개인 공터 발판 (9.5, -8.0)"),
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
    check(len(pads) >= 16, "GameConfig", f"발판 {len(pads)}개 (기존 6 + 모드 6 + 부스 4)")
    panels = re.findall(r'id = "(booth-[a-z]+)".*?panel = "([a-z]+)"', pads_block, flags=re.S)
    check(dict(panels) == {"booth-shop": "shop", "booth-wardrobe": "wardrobe", "booth-missions": "missions", "booth-leaderboard": "modes"},
          "GameConfig", f"부스 발판 4개 → 패널 {dict(panels)}")
    modes = re.findall(r'id = "(lobby-[a-z]+)".*?mode = "([a-z_]+)"', pads_block, flags=re.S)
    check(len(modes) == 5 and [m[1] for m in modes] == ["range", "battle", "bot_duel", "survival_solo", "survival_multi"],
          "GameConfig", f"모드 발판 5개 {[m[1] for m in modes]} + 스토리 부스(panel=story)")
    check(re.search(r'id = "lobby-story".*?panel = "story"', pads_block, flags=re.S) is not None, "GameConfig", "스토리 발판 → panel story")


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
        rel = os.path.relpath(f, ROOT)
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
        b = f"[Remotes.{k}]" in cli_all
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

    outfit = read(os.path.join(s, "OutfitApplier.server.luau"))
    for pat, label in [
        (r"function OutfitApplier\.apply", "OutfitApplier.apply"),
        (r"Outfits\.mainColor", "의상 주 색상 적용"),
        (r"Outfits\.accentColor", "의상 포인트 색상 적용"),
        (r"Outfits\.hpBonus\(isAdmin, equipped\)", "어드민 흉갑 HP +120 반영"),
        (r"Combat\.setArmorBonus", "Combat.setArmorBonus 연결"),
        (r'"SFOutfit"', "캐릭터 외형 파츠 폴더 (재적용 시 교체)"),
    ]:
        check(re.search(pat, outfit) is not None, "OutfitApplier", label)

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
        (r"function buildBooths", "대기실 부스 (상점·옷장·미션보드·순위표)"),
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
    both = cl + "\n" + ui
    for bad_word in ("비밀번호", "password", "회원가입", "TextBox"):
        code = re.sub(r"(?m)--.*$", "", both)
        check(bad_word not in code, "client", f"클라이언트 코드에 '{bad_word}' 없음 (로그인 UI 없음)")
    view_ids = set(re.findall(r'([a-z]+) = "[a-z]+"', cl[cl.index("local VIEW_BY_ID = {"):cl.index("}", cl.index("local VIEW_BY_ID = {"))]))
    luau_ids = set(re.findall(r'id = "([a-z]+)"', read(os.path.join(ROOT, "src/shared/Weapons.luau"))))
    check(view_ids == luau_ids, "client", f"VIEW_BY_ID 가 무기 28종 id 를 모두 덮음 (빠짐: {sorted(luau_ids - view_ids)})")
    for pat, label in [
        (r"LockFirstPerson", "1인칭 카메라 LockFirstPerson"),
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
        ok = re.search(pat, ui) is not None
        if pat == r"GetDataStore|password|비밀번호":
            ok = not (re.search(r"GetDataStore", ui) or re.search(r"password", re.sub(r"(?m)--.*$", "", ui)) or re.search(r"비밀번호", re.sub(r"(?m)--.*$", "", ui)))
            check(ok, "UIController", "UIController 에 DataStore/로그인 없음")
            continue
        check(ok, "UIController", label)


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
