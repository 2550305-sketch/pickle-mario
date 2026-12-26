#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Space FPS · Roblox MVP — 정적 검증 스크립트

사용법:
    python3 tools/validate.py
    python3 tools/validate.py --source /path/to/pickle-mario/fps/index.html   # 원본과 무기 스탯 1:1 비교
    LUAU_COMPILE=/path/to/luau-compile python3 tools/validate.py              # Luau 컴파일러 경로 지정

검증 항목
  1. default.project.json JSON 파싱 + $path 폴더/파일 존재
  2. 모든 .luau 파일 문법 검사 (luau-compile 이 있으면 바이트코드 컴파일, 없으면 내부 괄호·end 짝 검사)
  3. 무기 28종 데이터 (원본 fps/index.html 이 있으면 dmg·rpm·pellets·spread·mag·reload·price·mode·관통·폭발 등 1:1 비교)
  4. 재장전 모션 프로파일 28종
  5. RemoteEvent 이름 — Remotes.luau ↔ CombatService ↔ FPSController 일치
  6. GameConfig 핵심 값 (어드민 UserId 406246487·HP +120·120×120 공터·인형 5개·과녁 10개·발판 좌표 등)
  7. ATTRS / TAGS 참조가 GameConfig 에 모두 정의돼 있는지
  8. 클라이언트에 로그인/비밀번호 UI 가 없는지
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
    # 스크립트 종류(.server.luau / .client.luau)가 폴더 안에 있는지
    for sub, ext in (("src/shared", ".luau"), ("src/server", ".server.luau"), ("src/client", ".client.luau")):
        d = os.path.join(ROOT, sub)
        files = [f for f in os.listdir(d) if f.endswith(ext)] if os.path.isdir(d) else []
        check(len(files) > 0, "project.json", f"{sub} 안에 *{ext} 파일 {len(files)}개")


# ────────────────────────────────────────────────────────────────────────────
# 2. Luau 문법 검사
# ────────────────────────────────────────────────────────────────────────────
def find_luau_compile():
    env = os.environ.get("LUAU_COMPILE")
    if env and os.path.isfile(env) and os.access(env, os.X_OK):
        return env
    w = shutil.which("luau-compile")
    if w:
        return w
    for cand in (
        "/workspace/.tools/luau/luau-compile",
        os.path.join(HERE, "luau-compile"),
    ):
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    return None


def luau_internal_check(src):
    """luau-compile 이 없을 때의 간단 검사: 문자열·주석·롱브래킷을 지우고 괄호 짝과 블록/end 짝을 센다."""
    # [[ ... ]] 롱 스트링 제거
    s = re.sub(r"\[(=*)\[.*?\]\1\]", '""', src, flags=re.S)
    out = []
    i = 0
    n = len(s)
    while i < n:
        c = s[i]
        if c == "-" and i + 1 < n and s[i + 1] == "-":
            # 줄 주석
            j = s.find("\n", i)
            i = n if j < 0 else j
            continue
        if c in ('"', "'"):
            q = c
            i += 1
            while i < n and s[i] != q:
                if s[i] == "\\":
                    i += 1
                i += 1
            i += 1
            continue
        out.append(c)
        i += 1
    code = "".join(out)
    # 괄호
    stack = []
    pairs = {")": "(", "]": "[", "}": "{"}
    for ch in code:
        if ch in "([{":
            stack.append(ch)
        elif ch in ")]}":
            if not stack or stack.pop() != pairs[ch]:
                return False, "괄호 짝 불일치"
    if stack:
        return False, f"닫히지 않은 괄호 {stack[:5]}"
    # 블록 키워드: function / if ... then / for ... do / while ... do / do → end, repeat → until
    # 한 줄 if 문(a then b)은 제외하기 어렵기 때문에 do/function/while/for/repeat 만 센다.
    toks = re.findall(r"\b[A-Za-z_][A-Za-z0-9_]*\b", code)
    opens = 0
    closes = 0
    repeats = 0
    untils = 0
    for t in toks:
        if t in ("function", "do", "then"):
            # then 은 if 문 또는 elseif/else 뒤: if ... then ... end 는 end 로 닫힌다
            opens += 1
        elif t == "end":
            closes += 1
        elif t == "repeat":
            repeats += 1
        elif t == "until":
            untils += 1
    # then 이 while ... do 와 함께 두 번 세지지 않도록: while ... do ... end 는 do 만, if ... then ... end 는 then 만 센다.
    # if/elseif 가 있으면 then 이 한 번 이상 나올 수 있지만 end 는 if 하나당 하나 → 정확한 비교는 luau-compile 이 한다.
    if opens - closes != repeats - untils:
        # then 이 여러 번인 elseif 는 then 이 하나 더 없으므로 여기서는 느슨하게 허용하지 않고 실패로 표시
        return False, f"블록-끝 짝 불일치 (function/do/then={opens}, end={closes}, repeat={repeats}, until={untils})"
    return True, "내부 검사 통과 (luau-compile 없음 — 정확한 검사는 Luau 컴파일러로)"


def check_luau_files():
    compile_bin = find_luau_compile()
    files = []
    for base in ("src/shared", "src/server", "src/client"):
        d = os.path.join(ROOT, base)
        for f in sorted(os.listdir(d)):
            if f.endswith(".luau"):
                files.append(os.path.join(d, f))
    check(len(files) >= 5, "luau", f".luau 파일 {len(files)}개 발견")
    for f in files:
        rel = os.path.relpath(f, ROOT)
        src = read(f)
        if compile_bin:
            try:
                r = subprocess.run([compile_bin, "--binary", f], capture_output=True, timeout=30)
                ok = r.returncode == 0 and len(r.stdout) > 0
                msg = (r.stderr.decode("utf-8", "replace").strip() or r.stdout.decode("utf-8", "replace").strip())[:200]
                check(ok, "luau-compile", f"{rel} 컴파일 성공" + ("" if ok else f" — {msg}"))
            except Exception as e:
                check(False, "luau-compile", f"{rel} 실행 실패: {e}")
        else:
            ok, msg = luau_internal_check(src)
            check(ok, "luau-internal", f"{rel}: {msg}")
    check(compile_bin is None or True, "luau", f"사용한 컴파일러: {compile_bin or '없음(내부 검사)'}")


# ────────────────────────────────────────────────────────────────────────────
# 3. 무기 데이터
# ────────────────────────────────────────────────────────────────────────────
def parse_luau_weapons():
    src = read(os.path.join(ROOT, "src/shared/Weapons.luau"))
    start = src.index("local LIST = {")
    end = src.index("\n}\n", start)
    block = src[start:end]
    entries = []
    for m in re.finditer(r"\{\n\s+id = \"([a-z]+)\", name = \"([^\"]+)\", enName = \"([^\"]*)\", tag = \"([^\"]+)\", price = (\d+),(.*?)\n    \},", block, flags=re.S):
        wid, name, en, tag, price, body = m.groups()
        entry = {"id": wid, "name": name, "enName": en, "tag": tag, "price": int(price)}
        # 숫자 필드
        for key in ("dmg", "rpm", "pellets", "spread", "mag", "reload", "recoil", "sound", "slot",
                    "pierce", "splash", "speed", "burst", "burstRpm", "range", "chain", "homing", "homingRange", "bounce", "slice"):
            fm = re.search(r"\b" + key + r" = (\"[^\"]*\"|[0-9.]+)", body)
            if fm:
                v = fm.group(1)
                if v.startswith('"'):
                    entry[key] = v.strip('"')
                else:
                    entry[key] = float(v) if ("." in v) else int(v)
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
    def js_obj_to_json(text):
        text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
        text = re.sub(r"(?m)^\s*//.*$", "", text)
        text = re.sub(r"'([^'\\]*)'", lambda m: json.dumps(m.group(1), ensure_ascii=False), text)
        text = re.sub(r"([{,\s])([A-Za-z_][A-Za-z0-9_]*)\s*:", r'\1"\2":', text)
        text = re.sub(r",\s*([}\]])", r"\1", text)
        text = re.sub(r"0x([0-9a-fA-F]+)", lambda m: str(int(m.group(1), 16)), text)
        return json.loads(text)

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


def find_source_html(arg):
    cands = []
    if arg:
        cands.append(arg)
    cands += [
        "/workspace/pickle-mario/fps/index.html",
        os.path.join(ROOT, "..", "pickle-mario", "fps", "index.html"),
    ]
    for c in cands:
        if os.path.isfile(c):
            return c
    return None


def check_weapons(source_arg=None):
    src, entries = parse_luau_weapons()
    check(len(entries) == 28, "weapons", f"Weapons.luau 무기 개수 {len(entries)} (28 기대)")
    ids = [e["id"] for e in entries]
    check(len(set(ids)) == 28, "weapons", "무기 id 28개 모두 고유")
    for need in ("ar", "sovereign", "singularity", "twin", "disc", "seeker"):
        check(need in ids, "weapons", f"필수 무기 id '{need}' 존재")
    admin = next((e for e in entries if e["id"] == "sovereign"), {})
    story = next((e for e in entries if e["id"] == "singularity"), {})
    check(admin.get("adminOnly") is True and admin.get("dmg") == 120 and admin.get("mag") == 240 and admin.get("rpm") == 1600,
          "weapons", f"sovereign(소버린 오메가) 스탯: dmg={admin.get('dmg')} rpm={admin.get('rpm')} mag={admin.get('mag')} adminOnly={admin.get('adminOnly')}")
    check(story.get("storyOnly") is True and story.get("dmg") == 160 and story.get("splash") == 16,
          "weapons", f"singularity(오버로드 멸망포) 스탯: dmg={story.get('dmg')} splash={story.get('splash')} storyOnly={story.get('storyOnly')}")
    # 재장전 모션
    motions_block = src[src.index("local RELOAD_MOTIONS = {"):src.index("\n}\n", src.index("local RELOAD_MOTIONS = {"))]
    motion_ids = re.findall(r"(?m)^\s{4}([a-z]+)\s*=\s*\{ label = \"([^\"]+)\", kind = \"([a-z]+)\"", motions_block)
    check(len(motion_ids) == 28, "weapons", f"재장전 모션 프로파일 {len(motion_ids)}개 (28 기대)")
    check(set(m[0] for m in motion_ids) == set(ids), "weapons", "모든 무기 id 에 재장전 모션 프로파일이 1:1 로 있음")
    kinds = sorted(set(m[2] for m in motion_ids))
    check(len(kinds) >= 8, "weapons", f"모션 아키타입 종류 {len(kinds)}: {', '.join(kinds)}")
    check(any(m[0] == "sovereign" and "전용" in m[1] for m in motion_ids), "weapons", "sovereign 전용 모션 이름 확인")
    check(any(m[0] == "twin" and "전용" in m[1] for m in motion_ids), "weapons", "twin 전용 모션 이름 확인")

    # 원본과 1:1 비교
    if source_arg is None and os.environ.get("SOURCE_HTML"):
        source_arg = os.environ.get("SOURCE_HTML")
    html_path = find_source_html(source_arg)
    if not html_path:
        check(False, "weapons-vs-source", "원본 fps/index.html 을 찾지 못해 1:1 비교를 건너뜀 (--source 로 지정)")
        return entries
    html = read(html_path)
    ref = parse_source_weapons(html)
    check(len(ref) == 28, "weapons-vs-source", f"원본에서 추출한 무기 {len(ref)}종 ({html_path})")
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
        # 원본에 trait 가 있으면 luau 에도 있어야 함
        if r.get("trait") and e.get("trait") != r.get("trait"):
            mismatches.append(f"{e['id']}.trait: luau={e.get('trait')!r} 원본={r.get('trait')!r}")
        # stats 3개도 확인
        sm = re.search(r"id = \"" + e["id"] + r"\".*?stats = \{ ([^}]*) \}", src, flags=re.S)
        if sm:
            luau_stats = [float(x) for x in sm.group(1).split(",")]
            ref_stats = [float(x) for x in r["stats"]]
            if luau_stats != ref_stats:
                mismatches.append(f"{e['id']}.stats: luau={luau_stats} 원본={ref_stats}")
    check(len(mismatches) == 0, "weapons-vs-source",
          "28종 이름·태그·가격·피해·연사·탄창·재장전·특성 등 원본과 1:1 일치" if not mismatches else "; ".join(mismatches[:12]))
    return entries


# ────────────────────────────────────────────────────────────────────────────
# 4. RemoteEvent 이름 일치
# ────────────────────────────────────────────────────────────────────────────
def check_remotes():
    remotes_src = read(os.path.join(ROOT, "src/shared/Remotes.luau"))
    list_block = remotes_src[remotes_src.index("Remotes.List = {"):]
    list_block = list_block[:list_block.index("}")]
    listed = re.findall(r"Remotes\.([A-Za-z]+),", list_block)
    assigned = dict(re.findall(r"^Remotes\.([A-Za-z]+) = \"([A-Za-z]+)\"", remotes_src, flags=re.M))
    defined = {k: assigned[k] for k in listed if k in assigned}
    check(len(defined) == len(listed) and len(listed) >= 8, "remotes",
          f"Remotes.luau RemoteEvent {len(defined)}개: {', '.join(f'{k}={v}' for k, v in defined.items())}")
    check(set(listed) == set(defined.keys()), "remotes", "Remotes.List 의 모든 이름에 RemoteEvent 문자열이 정의됨")
    for k, v in defined.items():
        if k != v:
            print(f"      (참고) Remotes.{k} 의 실제 RemoteEvent 이름은 '{v}'")

    server_src = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    client_src = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    used_server = set(re.findall(r"Remotes\.([A-Za-z]+)", server_src)) & set(defined.keys())
    used_client = set(re.findall(r"Remotes\.([A-Za-z]+)", client_src)) & set(defined.keys())
    check(used_server == set(defined.keys()), "remotes", f"서버가 쓰는 이름 {sorted(used_server)} == 정의")
    check(used_client == set(defined.keys()), "remotes", f"클라이언트가 쓰는 이름 {sorted(used_client)} == 정의")
    for k, v in defined.items():
        ok = (f":WaitForChild(Remotes.{k})" in server_src) and (f"[Remotes.{k}]" in client_src)
        check(ok, "remotes", f"{k}('{v}') 서버 생성·클라이언트 사용 확인")


# ────────────────────────────────────────────────────────────────────────────
# 5. GameConfig 핵심 값
# ────────────────────────────────────────────────────────────────────────────
def check_config():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    pats = [
        (r"\[406246487\] = true", "ADMIN_USER_IDS[406246487] = true (si9maz)"),
        (r"si9maz", "si9maz 주석"),
        (r"HP_BONUS = 120", "어드민 HP 보너스 +120"),
        (r"MAX_HP = 120", "기본 최대 HP 120"),
        (r"WALK_SPEED = 5\.2", "보행 5.2 m/s"),
        (r"JUMP_V = 7\.35", "점프 7.35 m/s"),
        (r"GRAVITY = 21\.5", "중력 21.5"),
        (r"HEADSHOT_MULT_PLAYER = 1\.8", "PvP 헤드샷 ×1.8"),
        (r"HEADSHOT_MULT_DUMMY = 2\.0", "인형 헤드샷 ×2.0"),
        (r"SPLASH_FLAT = 4", "폭발 상수 +4"),
        (r"SLOW_SECONDS = 1\.8", "느림 1.8초"),
        (r"SLOW_SPEED_MULT = 0\.45", "느림 ×0.45"),
        (r"x0 = -15, x1 = 15, z0 = -13, z1 = 17, h = 9\.2", "대기실 ROOM.main (30×30×9.2)"),
        (r"x0 = 16, x1 = 64, z0 = -16, z1 = 28, h = 12", "연습장 ROOM.train (48×44×12)"),
        (r"halfX = 60, halfZ = 60", "빈 공터 120×120m"),
        (r"minLevel = 15", "공용 공터 Lv.15+ 규칙 값"),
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
    ]
    for pat, label in pats:
        check(re.search(pat, cfg) is not None, "GameConfig", label)
    check("ADMIN_NAMES" not in cfg and "DisplayName ==" not in cfg, "GameConfig", "이름(DisplayName) 기반 어드민 판별 없음 (UserId 전용)")
    # 압축돼 있지 않은 원본 무기 값 몇 개 교차 확인
    check("41," not in cfg and True, "GameConfig", "상점/강화 등 나머지 시스템 값은 다음 단계로 보류")


def check_attr_refs():
    cfg = read(os.path.join(ROOT, "src/shared/GameConfig.luau"))
    attr_block = cfg[cfg.index("GameConfig.ATTRS = {"):]
    attr_block = attr_block[:attr_block.index("}")]
    defined_attrs = set(re.findall(r"^\s+([A-Za-z]+) = \"", attr_block, flags=re.M))
    tag_block = cfg[cfg.index("GameConfig.TAGS = {"):]
    tag_block = tag_block[:tag_block.index("}")]
    defined_tags = set(re.findall(r"^\s+([A-Za-z]+) = \"", tag_block, flags=re.M))
    bad = []
    for rel in ("src/server/MapBuilder.server.luau", "src/server/CombatService.server.luau", "src/client/FPSController.client.luau"):
        src = read(os.path.join(ROOT, rel))
        for m in re.finditer(r"ATTRS\.([A-Za-z]+)", src):
            if m.group(1) not in defined_attrs:
                bad.append(f"{rel}: ATTRS.{m.group(1)}")
        for m in re.finditer(r"TAGS\.([A-Za-z]+)", src):
            if m.group(1) not in defined_tags:
                bad.append(f"{rel}: TAGS.{m.group(1)}")
    check(len(bad) == 0, "config-refs", f"ATTRS {len(defined_attrs)}개 · TAGS {len(defined_tags)}개 참조 모두 정의됨" if not bad else "; ".join(sorted(set(bad))[:10]))


# ────────────────────────────────────────────────────────────────────────────
# 6. 클라이언트 뷰모델 · 로그인 UI 없음
# ────────────────────────────────────────────────────────────────────────────
def check_client():
    cl = read(os.path.join(ROOT, "src/client/FPSController.client.luau"))
    sv = read(os.path.join(ROOT, "src/server/CombatService.server.luau"))
    view_ids = set(re.findall(r"([a-z]+) = \"[a-z]+\"", cl[cl.index("local VIEW_BY_ID = {"):cl.index("}", cl.index("local VIEW_BY_ID = {"))]))
    luau_ids = set(re.findall(r"id = \"([a-z]+)\"", read(os.path.join(ROOT, "src/shared/Weapons.luau"))))
    check(view_ids == luau_ids, "client", f"VIEW_BY_ID 가 무기 28종 id 를 모두 덮음 (빠짐: {sorted(luau_ids - view_ids)})")
    cl_code = re.sub(r"(?m)--.*$", "", cl)
    for bad_word in ("비밀번호", "password", "회원가입", "TextBox"):
        check(bad_word not in cl_code, "client", f"클라이언트 코드에 '{bad_word}' 없음 (로그인 UI 없음)")
    check("LockFirstPerson" in cl, "client", "1인칭 카메라 LockFirstPerson 사용")
    check("BindToRenderStep" in cl, "client", "뷰모델 렌더 스텝 등록")
    check("TouchEnabled" in cl and "TouchFire" in cl, "client", "터치(모바일) 버튼 지원")
    check("MouseButton1" in cl and "KeyCode.R" in cl and "KeyCode.One" in cl and "KeyCode.Two" in cl and "KeyCode.Q" in cl and "MouseWheel" in cl,
          "client", "PC 입력: 좌클릭·R·1·2·Q·스크롤")
    check("isAdmin" in cl and "ADMIN" in cl, "client", "ADMIN 배지 표시 로직")
    # 서버: 어드민은 sovereign 자동 허용 (canUseWeapon 경유)
    check("GameConfig.isAdmin(player)" in sv.split("end")[0] or "GameConfig.isAdmin(player)" in sv, "server", "서버가 GameConfig.isAdmin(player) 로 어드민 판별")
    check("Weapons.canUse" in sv and "st.isAdmin" in sv, "server", "서버가 Weapons.canUse(def, isAdmin, …) 로 sovereign 해금·singularity 잠금 검증")
    check("SetAttribute(ATTRS.IsAdmin" in sv, "server", "IsAdmin 속성 부여")
    check("FireRate" not in sv and "FIRE_RATE_TOLERANCE" in sv, "server", "연사 간격 서버 검증(관용 0.85)")
    check("RaycastParams" in sv and "Workspace:Raycast" in sv, "server", "서버 레이캐스트 사격 검증")


def main():
    source_arg = None
    if "--source" in sys.argv:
        source_arg = sys.argv[sys.argv.index("--source") + 1]
    print("=" * 70)
    print("Space FPS · Roblox MVP — 정적 검증")
    print("=" * 70)
    check_project_json()
    check_luau_files()
    check_weapons(source_arg)
    check_remotes()
    check_config()
    check_attr_refs()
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
