#!/usr/bin/env python3
"""Checks magic/docs/i18n-ko-en-zh.json: locale parity, placeholders, empties, groups.

    python3 magic/docs/i18n-check.py
"""
import json, os, re, sys

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'i18n-ko-en-zh.json')
LOCALES = ('ko', 'en', 'zh')
REQUIRED_GROUPS = ('app', 'menu', 'quality', 'settings', 'lang', 'keys', 'skill',
                   'touch', 'region', 'landmark', 'map', 'quest', 'chapter', 'sub', 'item', 'npc')
REQUIRED_REGIONS = ('meadow', 'forest', 'desert', 'mountain', 'mushroom', 'greattree', 'cave', 'village')
REQUIRED_SUBS = ('secretRecipe', 'pavilionBell', 'mountainOffering', 'sporeLantern', 'worldTreeRoots', 'stoneWallAsh')
PH = re.compile(r'\{(\w+)\}')

doc = json.load(open(PATH, encoding='utf-8'))
strings = doc['strings']
errors = []

base = list(strings['ko'])
for loc in LOCALES:
    if list(strings[loc]) != base:
        missing = [k for k in base if k not in strings[loc]]
        extra = [k for k in strings[loc] if k not in strings['ko']]
        errors.append(f'{loc}: key set/order differs (missing={missing[:5]} extra={extra[:5]})')

for key in base:
    values = {loc: strings[loc].get(key, '') for loc in LOCALES}
    for loc, v in values.items():
        if not isinstance(v, str) or not v.strip():
            errors.append(f'{loc}: empty value for {key}')
    ph = {loc: sorted(set(PH.findall(values[loc]))) for loc in LOCALES}
    if len({tuple(ph[l]) for l in LOCALES}) != 1:
        errors.append(f'placeholder mismatch on {key}: {ph}')

for group in REQUIRED_GROUPS:
    if not any(k.startswith(group + '.') for k in base):
        errors.append(f'missing group: {group}')
for r in REQUIRED_REGIONS:
    for suffix in ('name', 'trait', 'enter'):
        if f'region.{r}.{suffix}' not in base:
            errors.append(f'missing region.{r}.{suffix}')
for s in REQUIRED_SUBS:
    for suffix in ('title', 'giver', 'place', 'summary', 'objective1', 'objective2', 'objective3',
                   'reward1', 'reward2', 'dialogue.start1', 'dialogue.done2'):
        if f'sub.{s}.{suffix}' not in base:
            errors.append(f'missing sub.{s}.{suffix}')

meta = doc['meta']
if meta.get('keyCount') != len(base) or meta.get('stringCount') != len(base) * len(LOCALES):
    errors.append('meta counts stale')

print(f'keys={len(base)} strings={len(base) * len(LOCALES)} locales={list(strings)}')
print('groups=' + ', '.join(f'{g}:{sum(1 for k in base if k.split(".")[0] == g)}'
                           for g in dict.fromkeys(k.split('.')[0] for k in base)))
if errors:
    print('\n'.join('FAIL ' + e for e in errors))
    sys.exit(1)
print('OK — parity, placeholders, required groups all pass')
