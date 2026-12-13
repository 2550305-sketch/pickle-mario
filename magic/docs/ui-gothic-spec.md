# AETHERIA — 잿불의 서약 · 고딕/세리프 UI 스타일 가이드

> 이 문서는 **설계 문서**다. `magic/src/*`, `magic/index.html`, `magic/ROADMAP.md`는 이 작업에서 건드리지 않는다(다른 작업이 동시에 수정 중). 다음 마일스톤에서 이 문서의 토큰·규격을 그대로 옮겨 적용한다.
>
> 짝 문서: `magic/docs/i18n-ko-en-zh.json` (한국어·영어·중국어 323키 × 3 = 969문자열)

---

## 0. 목표와 범위

- **목표**: Space FPS의 "딱딱한 네모 상자 UI"에서 벗어나, 웅장하고 비장한 서사시 판타지(《붉은사막》·《엘든 링》 계열)의 UI 톤을 세운다.
- **핵심 차이**: 각진 1px 사각형 → **금빛 세선 + 모서리 장식 + 모따기** / 산세리프 → **세리프·고딕(디스플레이)** / 차가운 남색 → **따뜻한 흑갈색 석판 + 금·청동 + 잿불 주황** / 균일 테두리 → **위아래로 농도가 바뀌는 헤어라인**.
- **불변 조건**: 기존 기능(레터박스 12~14%·0.5~0.7초, 지도 M, 지역 특성 HUD, 퀄리티 4단, 설정 항목)을 훼손하지 않는다. UI는 **덧씌우는 층**이므로 3D·조작 코드는 손대지 않는다.
- **3개 국어**: 한국어·영어·중국어(간체)를 같은 레이아웃으로 수용한다. 언어는 재시작 없이 바뀐다(§7).

---

## 1. 톤 원칙 (판단 기준 6개)

1. **빛은 금, 어둠은 석판.** UI 표면은 검정이 아니라 *따뜻한 흑갈색 석판*(#141118~#241c12)이고, 선은 금(#c9a35c)이다. 순백·순회색은 쓰지 않는다.
2. **테두리는 "액자"다.** 상자를 그리지 않고, 얇은 금선이 안쪽에서 한 번 더 감싸는 이중 프레임을 쓴다. 모서리에는 작은 장식(◆·ㄱ자 선)을 둔다.
3. **글씨가 주인공이다.** 제목은 넓은 자간의 대문자 세리프, 본문은 명조 계열. 장식은 글씨를 방해하지 않을 만큼만.
4. **면은 반투명, 질감은 미세하게.** 석판은 88~94% 불투명 + 4~6% 노이즈, 양피지는 종이 섬유 결 + 그을린 가장자리. 큰 이미지 없이 CSS만으로 만든다.
5. **움직임은 짧고 무게 있게.** 120~420ms, 감속 이징. 튀는 바운스·회전 금지. 컷신만 620ms.
6. **CJK를 1급 시민으로.** 한글·한자에서 자간·행간·대문자 규칙이 라틴과 다르다(§3.4). 번역이 길어져도 상자가 깨지지 않는 레이아웃을 먼저 설계한다.

---

## 2. 타이포그래피

### 2.1 폰트 스택

| 역할 | 라틴 | 한국어 | 중국어(간체) | 비고 |
|---|---|---|---|---|
| 디스플레이(로고·장 제목) | **Cinzel** 600/700 | **Hahmlet** 600 (없으면 Noto Serif KR 800) | **Noto Serif SC** 700 | Cinzel은 라틴 전용 → CJK는 뒤 폰트로 폴백 |
| 제목/버튼 라벨 | Cinzel 600 | Noto Serif KR 600 | Noto Serif SC 600 | 버튼은 라틴 대문자 + 자간 |
| 본문(대사·퀘스트) | **Cormorant Garamond** 400 | **Noto Serif KR** 300/400 | Noto Serif SC 300/400 | 명조 계열, 획 대비 큼 |
| 숫자·키캡 | Cinzel / Cormorant | — | — | `font-variant-numeric: tabular-nums` |
| 레거시 폴백 | Iowan Old Style, Georgia | AppleMyungjo, Nanum Myeongjo, Gowun Batang | Songti SC, STSong, SimSun | 로컬 설치 폰트 |

```css
:root{
  --font-display: 'Cinzel','Hahmlet','Noto Serif KR','AppleMyungjo','AppleMingjo','Nanum Myeongjo',serif;
  --font-title:   'Hahmlet','Noto Serif KR','Noto Serif SC','AppleMyungjo','Nanum Myeongjo',serif;
  --font-body:    'Cormorant Garamond','Noto Serif KR','Gowun Batang','AppleMyungjo','Nanum Myeongjo',serif;
  --font-ui:      'Cormorant Garamond','Noto Serif KR','AppleMyungjo','Nanum Myeongjo',serif;
  --font-num:     'Cinzel','Cormorant Garamond',ui-serif,Georgia,serif;
}
/* 중국어일 때 CJK 자리를 간체 세리프로 교체 (라틴 디스플레이는 그대로) */
html[lang="zh"]{
  --font-title: 'Cinzel','Noto Serif SC','Songti SC','STSong','SimSun',serif;
  --font-body:  'Cormorant Garamond','Noto Serif SC','Songti SC','STSong',serif;
  --font-ui:    'Cormorant Garamond','Noto Serif SC','Songti SC',serif;
}
```

**조선일보명조(ChosunilboNM)**: 웹폰트로 공개 배포되지 않고 임베딩 라이선스도 별도 확인이 필요하다. 로컬 설치 사용자에게만 보이는 **선택적 폴백**으로만 넣는다(웹 임베딩 금지). 웹 기준선은 Noto Serif KR + Hahmlet으로 잡는다.

### 2.2 웹폰트 로딩

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;900&family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&family=Hahmlet:wght@500;600;700&family=Noto+Serif+KR:wght@300;400;600;800&display=swap">
```

- **중국어는 필요할 때만 추가 로드**: 언어를 `zh`로 바꿀 때 `<link data-i18n-font="zh">`를 동적으로 붙인다. 한국어+중국어 폰트를 동시에 받으면 초기 다운로드가 커진다.
  ```js
  whenLocale('zh', () => document.head.append(Object.assign(document.createElement('link'),
    { rel:'stylesheet', dataset:{ i18nFont:'zh' },
      href:'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@300;400;600;700&display=swap' })));
  ```
- Noto Serif KR/SC는 Google이 `unicode-range`로 100여 개 서브셋을 나눠 주므로, 실제 화면에 쓰인 글자 조각만 내려온다. **`font-display: swap`** 유지(첫 프레임에서 폴백 명조로 보이고 곧 교체).
- 부트 화면의 `AETHERIA` 워드마크만 `&text=AETHERIA` 로 서브셋해 즉시 표시해도 좋다.
- 폴백 명조(AppleMyungjo 등)와 Noto의 x-height 차이로 레이아웃이 흔들리면 `size-adjust`(예: 96~102%)로 보정한다.
- 폰트 로드 실패 시에도 §2.1의 시스템 명조 폴백으로 읽히도록 **모든 스택 끝에 `serif`** 를 둔다.

### 2.3 크기·자간·행간 스케일

| 토큰 | 용도 | 데스크톱 | 모바일 | 굵기 | 자간 | 행간 |
|---|---|---|---|---|---|---|
| `--fs-display` | 로고 AETHERIA | clamp(34px,7vw,64px) | 동일 | 700 | .34em | 1.05 |
| `--fs-h1` | 장 제목·퀘스트 제목 | clamp(24px,3.2vw,40px) | 20~24px | 600 | .10em | 1.25 |
| `--fs-h2` | 패널 제목 | 17px | 15px | 600 | .24em(ko)/.30em(en) | 1.3 |
| `--fs-h3` | 항목 제목 | 14px | 13px | 600 | .06em | 1.4 |
| `--fs-body` | 대사·설명 | 15.5px | 14.5px | 300/400 | .01em | 1.95(ko) / 1.85(zh) / 1.7(en) |
| `--fs-label` | 버튼·탭 | 13.5px | 13px | 600 | .18em | 1 |
| `--fs-small` | 보조 정보 | 11.5px | 11px | 400 | .10em | 1.5 |
| `--fs-micro` | 키캡·각주 | 9.5~10.5px | 9.5px | 500 | .14em | 1 |

- **대문자화(`text-transform:uppercase`)** 는 라틴 전용. 한글·한자에는 걸지 않는다(효과 없음 + 의도 혼동). 라틴 대문자는 Cinzel의 대문자 형태가 예쁘므로 §2.3의 라벨류에만 쓴다.
- 버튼 라벨은 `letter-spacing: .18em`, 마지막 글자 뒤 여백을 `margin-right:-.18em`로 상쇄해 시각적 중심을 맞춘다(기존 `#boot .mark` 방식).
- **숫자**: `font-variant-numeric: tabular-nums`. `12 / 30`, `1,234`, `60%`, `32 px` 모두 자리 고정.
- **본문 최대 폭**: 한글 34em, 라틴 46ch. 대화 상자는 `width:min(720px,92vw)` 고정.

### 2.4 다국어 길이 대응

- 영어는 한국어보다 **1.25~1.4배** 길다. 버튼은 `white-space:nowrap` + `padding-inline` 가변, 라벨 고정폭 금지.
- 중국어는 한국어와 비슷하거나 짧다(1.0~1.1배). 다만 한자 자간이 좁아 보이므로 `letter-spacing: .02em`을 더 준다.
- 세로 정렬: 한글은 받침 때문에 시각적 중심이 1~2px 아래 → `padding-top:1px` 보정 옵션.
- 말줄임은 **한 줄만**: `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`. 여러 줄 말줄임은 `-webkit-line-clamp:2`.
- 문장을 조각내어 이어붙이지 않는다(`t('a') + t('b')` 금지). 변수는 `{name}` 플레이스홀더로 문장 안에 넣는다(§7.3).

---

## 3. 색·질감 토큰

### 3.1 팔레트

| 이름 | 값 | 쓰임 |
|---|---|---|
| `--ink-900` | `#05050a` | 레터박스, 최심부 |
| `--ink-800` | `#0b0d14` | 게임 배경 기준 |
| `--slate-800` | `#141118` | 석판 패널 기본 |
| `--slate-700` | `#191319` | 석판 상단 |
| `--slate-600` | `#241c12` | 따뜻한 석판(대화·퀘스트) |
| `--parchment` | `#efe6d6` | 양피지 위 글자 / 밝은 본문 |
| `--parchment-hi` | `#f4e6c8` | 컷신 캡션 |
| `--parchment-mid` | `#e8d8b4` | 양피지 바탕 |
| `--parchment-deep` | `#c9b184` | 양피지 그늘 |
| `--gold` | `#c9a35c` | 기본 금선·라벨 |
| `--gold-hi` | `#f0d29a` | 활성 글자·하이라이트 |
| `--gold-deep` | `#8a6a3a` | 눌린 상태·음영 |
| `--bronze` | `#a8814a` | 보조 장식 |
| `--ember` | `#ff7a2a` | 마법·추적·경고성 강조 |
| `--ember-deep` | `#c04a12` | 잿불 음영 |
| `--frost` | `#9fd8ff` | 동굴·수정 (희소) |
| `--verdant` | `#8aa864` | 완료·성공 |
| `--blood` | `#b3402e` | 위험·삭제 |

### 3.2 의미 토큰

```css
:root{
  --ui-text:        #efe6d6;
  --ui-text-dim:    #a99a84;
  --ui-text-mute:   #8d8172;
  --ui-gold:        #c9a35c;
  --ui-gold-hi:     #f0d29a;
  --ui-line:        rgba(201,163,92,.22);
  --ui-line-hi:     rgba(240,210,154,.55);
  --ui-plate:       linear-gradient(180deg, rgba(26,22,24,.88), rgba(10,10,14,.93));
  --ui-plate-warm:  linear-gradient(180deg, rgba(30,23,18,.92), rgba(12,10,12,.95));
  --ui-glow:        0 0 22px rgba(255,150,60,.22);
  --ui-shadow:      0 18px 48px rgba(0,0,0,.55);
  --ui-ok:          #8aa864;
  --ui-warn:        #e0a44a;
  --ui-danger:      #cf6a55;
  --ui-focus:       #f0d29a;
}
```

### 3.3 대비 실측 (WCAG 2.1 계산값)

| 전경 | 배경 | 대비 | 판정 |
|---|---|---|---|
| `#efe6d6` | `#0b0d14` | **15.68:1** | AAA |
| `#f0d29a` | `#0b0d14` | **13.30:1** | AAA |
| `#c9a35c` | `#0b0d14` | **8.20:1** | AAA |
| `#a99a84` | `#0b0d14` | **7.06:1** | AAA |
| `#8d8172` | `#0b0d14` | **5.10:1** | AA(본문) / AAA 미달 |
| `#ff7a2a` | `#0b0d14` | **7.46:1** | AAA |
| `#f0d29a` | `#141118` | **12.81:1** | AAA |
| `#c9a35c` | `#141118` | **7.90:1** | AAA |
| `#2a2014` | `#f4e6c8` (양피지) | **12.93:1** | AAA |
| `#3a2c18` | `#efe6d6` (양피지) | **10.92:1** | AAA |
| `#f4e6c8` | `#05050a` (컷신) | **16.46:1** | AAA |

- `--ui-text-mute`(#8d8172)는 **11px 이상 보조 텍스트에만**. 본문에는 `--ui-text-dim`을 쓴다.
- 금색 위에 금색 글자는 금지(대비 없음). 금색 바탕에는 `#1a1208` 글자.

### 3.4 석판(slate) 레시피

```css
.ui-plate{
  position:relative;
  background:var(--ui-plate);
  border:1px solid transparent;
  border-image:linear-gradient(180deg,
      rgba(240,210,154,.55), rgba(201,163,92,.18) 42%, rgba(240,210,154,.38)) 1;
  border-radius:2px;
  box-shadow:var(--ui-shadow),
             inset 0 1px 0 rgba(255,232,196,.10),
             inset 0 0 44px rgba(255,140,50,.04);
}
.ui-plate--warm{ background:var(--ui-plate-warm); border-radius:3px; }
/* 미세 노이즈: 1회만 정의해 재사용 (약 380바이트) */
.ui-plate::after{
  content:""; position:absolute; inset:0; pointer-events:none;
  opacity:.055; mix-blend-mode:overlay;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");
  background-size:160px 160px;
}
```

### 3.5 금빛 세선 프레임 + 모서리 장식

이중 프레임: **바깥 1px 금 그라디언트** + **7px 들어간 1px 저채도 헤어라인** + 네 모서리 ㄱ자 장식 + 선택적 다이아몬드.

```css
.ui-frame{ position:relative; padding:14px 18px; }
.ui-frame::before{
  content:""; position:absolute; inset:7px; pointer-events:none;
  border:1px solid rgba(201,163,92,.16);
}
.ui-frame > .corner{ position:absolute; width:15px; height:15px; border:1px solid var(--ui-gold); opacity:.75; pointer-events:none; }
.corner.tl{ left:-1px; top:-1px;  border-right:0; border-bottom:0; }
.corner.tr{ right:-1px; top:-1px; border-left:0;  border-bottom:0; }
.corner.bl{ left:-1px; bottom:-1px; border-right:0; border-top:0; }
.corner.br{ right:-1px; bottom:-1px; border-left:0; border-top:0; }
/* 제목 앞뒤 장식: ─ ◆ ─ */
.ui-rule{ display:flex; align-items:center; gap:10px; color:var(--ui-gold); }
.ui-rule::before,.ui-rule::after{ content:""; height:1px; flex:1;
  background:linear-gradient(90deg, transparent, rgba(201,163,92,.45)); }
.ui-rule::after{ background:linear-gradient(270deg, transparent, rgba(201,163,92,.45)); }
.ui-rule .dia{ width:5px; height:5px; transform:rotate(45deg); border:1px solid var(--ui-gold); }
```

### 3.6 양피지 레시피 (지도·퀘스트 일지)

```css
.ui-parchment{
  position:relative; color:#2a2014; border-radius:2px;
  background:
    radial-gradient(120% 80% at 50% -10%, rgba(255,255,255,.42), transparent 60%),
    radial-gradient(70% 60% at 85% 95%, rgba(120,84,40,.22), transparent 70%),
    repeating-linear-gradient(92deg, rgba(120,84,40,.045) 0 2px, transparent 2px 6px),
    linear-gradient(168deg, #ecd9b6 0%, #ddc79c 52%, #cbb287 100%);
  box-shadow: 0 22px 60px rgba(0,0,0,.6),
              inset 0 0 60px rgba(90,58,22,.35),
              inset 0 0 6px rgba(60,38,12,.45);
}
.ui-parchment::after{ /* 그을린 가장자리 */
  content:""; position:absolute; inset:0; pointer-events:none;
  box-shadow: inset 0 0 26px 7px rgba(70,44,16,.45);
  background:
    radial-gradient(circle at 0% 0%, rgba(70,40,12,.30), transparent 18%),
    radial-gradient(circle at 100% 0%, rgba(70,40,12,.22), transparent 16%),
    radial-gradient(circle at 50% 100%, rgba(70,40,12,.26), transparent 22%);
}
```

### 3.7 모양·간격·모션

```css
:root{
  --r-xs:2px; --r-sm:3px; --r-md:4px;
  --chamfer:8px;                 /* 주 패널 모따기 */
  --sp-1:4px; --sp-2:8px; --sp-3:12px; --sp-4:16px; --sp-5:24px; --sp-6:32px; --sp-7:48px;
  --el-1:0 2px 8px rgba(0,0,0,.35);
  --el-2:0 12px 32px rgba(0,0,0,.5);
  --el-3:0 24px 70px rgba(0,0,0,.6);
  --t-fast:120ms; --t-base:180ms; --t-slow:260ms; --t-banner:420ms; --t-cine:620ms;
  --ease:cubic-bezier(.2,.7,.2,1);
}
```

- **모따기 패널**(영웅 패널·퀘스트 상세 상단): `clip-path:polygon(var(--chamfer) 0, 100% 0, 100% calc(100% - var(--chamfer)), calc(100% - var(--chamfer)) 100%, 0 100%, 0 var(--chamfer));` — 단, `clip-path`는 `box-shadow`를 자르므로 모따기에는 **border 대신 background + inset shadow**를 쓴다.
- 둥근 모서리는 링(터치 버튼·초상화)에만. 일반 패널 radius는 **2~3px** (Space FPS의 3px 사각 인상에서 벗어나려면 *장식*으로 차이를 만든다).
- 트랜지션은 `transform`/`opacity`/`box-shadow`만. `width/height` 애니메이션은 지도 축소(inset) 정도만.

---

## 4. 컴포넌트 규격

### 4.1 버튼

| 종류 | 높이 | 패딩 | 글자 | 테두리 | 배경 |
|---|---|---|---|---|---|
| Primary | 44 | 0 24 | 13.5/600, ls .18em, `--gold-hi` | 1px `rgba(201,163,92,.55)` | `linear-gradient(180deg,#2a1a0e,#17100c)` |
| Secondary | 38 | 0 18 | 13/600, `#d9c8a8` | 1px `rgba(201,163,92,.32)` | 투명 |
| Ghost | 36 | 0 12 | 12.5/500, `--ui-text-dim` | 없음, hover 밑줄 헤어라인 | 투명 |
| Danger | 38 | 0 18 | 13/600, `#e7b6a8` | 1px `rgba(179,64,46,.6)` | 투명, hover `rgba(179,64,46,.16)` |
| Icon | 40×40 | — | 글리프 16px | 1px `--ui-line` | `rgba(12,10,12,.45)` |
| Keycap | 20~24 | 0 7 | 10/500 Cinzel | 1px `rgba(168,129,74,.45)` | `linear-gradient(180deg,#241c12,#15100c)` |

```css
.btn{
  display:inline-flex; align-items:center; justify-content:center; gap:8px;
  min-height:44px; padding:0 24px; border-radius:2px; cursor:pointer;
  font-family:var(--font-ui); font-size:13.5px; font-weight:600;
  letter-spacing:.18em; margin-right:-.18em;
  color:var(--ui-gold-hi);
  background:linear-gradient(180deg,#2a1a0e,#17100c);
  border:1px solid rgba(201,163,92,.55);
  box-shadow:inset 0 1px 0 rgba(255,232,196,.12), 0 6px 18px rgba(0,0,0,.35);
  transition:box-shadow var(--t-base) var(--ease), border-color var(--t-base) var(--ease), transform var(--t-fast) var(--ease);
}
.btn:hover{ border-color:rgba(240,210,154,.9); box-shadow:var(--ui-glow), inset 0 1px 0 rgba(255,232,196,.18); }
.btn:active{ transform:translateY(1px); }
.btn:focus-visible{ outline:2px solid var(--ui-focus); outline-offset:2px; }
.btn[disabled]{ opacity:.38; cursor:default; box-shadow:none; }
.btn--icon{ min-height:40px; width:40px; padding:0; letter-spacing:0; margin-right:0; }
```

- 터치 최소 **44×44**, PC 클릭 영역도 40px 이상.
- 버튼 안에 번역문이 길어지면 `padding-inline`이 늘고 글자는 줄바꿈하지 않는다(`white-space:nowrap`). 폭이 모자라면 버튼이 아니라 행 레이아웃을 바꾼다.

### 4.2 HUD

| 요소 | 위치 | 규격 |
|---|---|---|
| 지역 석판 | 좌상 `calc(12px+st)` | 8×14 패딩, 이름 13/600 ls .14em `--gold-hi`, 특성 11/400 ls .04em `--ui-text-dim`, 왼쪽 2px 금 액센트 |
| 성능 박스 | 지역 아래 | 11px tabular `--ui-text-dim`, `높음` 값만 gold |
| 지도/설정 아이콘 | 우상 | 40×40, 간격 8 |
| 스킬 슬롯 | 하단 중앙, `bottom:22px+sb` | 64×64(PC)/56×56(폰), **고딕 아치** 클립, 글리프 22px, 키캡 우하단 9.5px |
| 쿨다운 | 슬롯 내부 | 아래→위 세로 와이프 `rgba(4,4,8,.66)` + 0.5px 금 상단선 |
| 준비 완료 | 슬롯 | `box-shadow:0 0 18px rgba(255,120,40,.20)`, 테두리 금 .5 |
| 프롬프트 | 하단 중앙 `bottom:106px` | 석판 2px radius, `[E] 대화` — 키캡 + 문장, 12.5px |
| 임무 추적기 | 우측 중앙 | 폭 240px, 제목 11.5 caps gold, 목표 12px dim, 다이아 불릿, 최대 3줄 |

```css
/* 고딕 아치 스킬 슬롯 */
.spell{
  width:64px; height:64px; position:relative;
  background:linear-gradient(180deg, rgba(24,17,12,.82), rgba(10,8,8,.9));
  border:1px solid rgba(201,163,92,.34);
  clip-path:polygon(0 100%, 0 30%, 50% 0, 100% 30%, 100% 100%);
  display:flex; flex-direction:column; align-items:center; justify-content:flex-end;
  padding-bottom:8px; gap:2px;
}
.spell.ready{ box-shadow:0 0 18px rgba(255,120,40,.20); border-color:rgba(240,210,154,.55); }
.spell .key{ font-family:var(--font-num); font-size:9.5px; letter-spacing:.12em; color:#b6a68d; }
```
> 아치 클립은 테두리 위쪽 모서리를 잘라내므로, 위쪽 1px 선은 `::before`에 `border-top:1px`를 아치 안쪽에 그리거나 `filter:drop-shadow(0 0 1px rgba(201,163,92,.8))`로 보완한다. 저사양에서는 사각 2px radius로 폴백.

### 4.3 퀘스트 패널 (주 미션 / 서브 미션)

- 패널: `width:min(880px,92vw); height:min(86vh,620px)`, 석판(warm), 모따기 8px.
- 헤더: 제목 `임무`(17/600 ls .24em) + 우측 닫기 아이콘. 아래 **탭 2개**: `주 미션` / `서브 미션` — 활성 탭은 금 1px 밑줄 + `--gold-hi`, 비활성 `--ui-text-dim`. 탭 글자는 번역 키 `quest.tab.main` / `quest.tab.sub`.
- 본문 2열: 좌 목록 `300px`(스크롤), 우 상세(flex:1, 18px 패딩).
- 목록 항목 56px: 마커(◆ 주=금, ◇ 서=청동) · 제목 13.5/600 · 상태 칩 10px · 추적 중이면 왼쪽 2px `--ember` 바 + `0 0 14px rgba(255,122,42,.25)`.
- 상세: 장 라벨(11px gold, `{n}장`) → 제목 22px(모바일 20px) → 의뢰인/장소 11.5px dim → 요약 14/1.9 → 목표 체크리스트(빈 마름모 → 채운 금 마름모 + 취소선) → 진행 바(1px 트랙 `rgba(201,163,92,.18)`, 2px 금 채움, 반경 0) → 보상 칩(1px 테두리, `◆ 할머니의 겨울김치 ×1`) → 하단 버튼 `추적/보고하기/포기하기`.
- 빈 상태: `quest.empty.main` / `quest.empty.sub`를 중앙 11.5px dim, 위에 흐린 ◆.
- 지도 표식 범례와 같은 기호를 쓴다(주=금 다이아, 서=청동 원).

```
┌ 8px 모따기 ────────────────────────────────┐
│  ─ ◆ ─   임 무   ─ ◆ ─              ✕    │
│  [ 주 미션 ]  [ 서브 미션 ]                │
│ ┌ 목록 300 ─────┐ ┌ 상세 ───────────────┐ │
│ │ ◆ 비밀 레시피 │ │ 2장 · 검은이끼의…   │ │
│ │   진행 중 · 추적│ │ 비밀 레시피          │ │
│ │ ◇ 정자에 남은 종│ │ 할머니 · 장독대      │ │
│ │   수주 가능     │ │ ── 요약 2줄 ──      │ │
│ └───────────────┘ │ ◇ 목표 1 / 3        │ │
│                   │ ▬▬▬▬▬░░░  2 / 5     │ │
│                   │ 보상 ◆ 겨울김치 ×1  │ │
│                   └─────────────────────┘ │
└───────────────────────────────────────────┘
```

### 4.4 대화 상자

- `width:min(720px,92vw)`, 하단 `26px+sb`, 패딩 18×20, 석판(warm), 이중 프레임.
- 초상 메달리온(선택): 56px 원, 1px 금 링 + 안쪽 3px 여백, 없으면 이름만.
- 이름 11.5/600 ls .28em gold, 직함 10.5px `--ui-text-mute`, 같은 줄.
- 본문 15.5px/1.95, `--parchment`(§3.1)에 가까운 `#eadfc9`. 최소 높이 56px(3줄)로 선택지 이동 시 상자가 흔들리지 않게.
- 선택지: 세로 리스트(권장) — 각 행 40px, 왼쪽 ◇ 글리프, hover 시 글리프가 금으로 채워지고 행 배경 `rgba(201,163,92,.10)`. 기존 가로 wrap은 영어에서 2줄이 되어 어색하므로 **세로 리스트로 변경**한다.
- 타이핑: 30자/초, 클릭·E로 즉시 완성. `prefers-reduced-motion`에서 생략.
- 우하단 `ESC 닫기` 10px dim (`menu.escHint`).

### 4.5 지도

- 양피지 프레임 정사각, `min(88vh,82vw)`, 테두리 1px `rgba(201,163,92,.5)` + 안쪽 6px 헤어라인.
- 제목 13px ls .34em `#3a2c18` — 양피지 위에서는 금이 아니라 **짙은 잉크**.
- 나침반 SVG 48px 좌하단, 축척 막대 60px 우하단, 범례(주/서/랜드마크) 좌하단 박스.
- 미탐험: 양피지 위 `rgba(28,18,8,.55)` + `filter:blur(1px)`의 안개 레이어, 탐험 구역은 안개 제거(마스크).
- 표식: 주 미션 = 7px 금 다이아 + 1px 링, 서브 = 6px 청동 빈 원, 랜드마크 = 잉크 점 + 10px 이탤릭 세리프 이름. **색만으로 구분하지 않는다**(모양 병행).
- 장소 새기기: 1회 컷신 후 잉크가 번지는 260ms 애니메이션 + `landmark.discovered` 토스트(`{name}` 치환).
- `M` 닫기·드래그·휠 확대 힌트 10.5px.

### 4.6 설정 창

- 460px 카드, 섹션 4개(`화면/조작/소리/언어`) — 섹션 제목 11px ls .26em gold + `─ ◆ ─` 구분선.
- 행 최소 44px, 라벨 13px + 보조 10.5px mute.
- 세그먼트(화질 4단·시점·락·언어·글씨 크기): 버튼 32px 높이, 패딩 6×11, 활성 = 금 20% 배경 + 금 60% 테두리 + `--gold-hi`.
- 슬라이더: 트랙 2px `rgba(201,163,92,.28)`, 썸 14px 청동 원 + 금 1px.
- 스위치 42×22, 켜짐 레일 `rgba(201,163,92,.35)` + 노브 `#ffe3b0`.
- **언어 행**을 최상단 또는 별도 섹션에 둔다: `한국어 / English / 中文` — 각 언어의 **그 언어 표기**를 그대로(`lang.name.*`). 전환 즉시 적용, 재시작 없음 안내(`settings.language.note`).
- 하단 Primary `돌아가기` + Ghost `기본값으로`.

### 4.7 부트·타이틀

- 워드마크 `AETHERIA`: Cinzel 700, `clamp(34px,7vw,64px)`, ls .36em, `#f4e4c6` + `0 0 40px rgba(255,150,60,.30)`.
- 부제 `잿불의 서약`: Hahmlet/Noto Serif KR 600, ls .5em, gold. (영문 로케일은 `The Ember Oath`, 중국어는 `余烬之誓` — `app.subtitle`)
- 소개 2줄: 15px/1.9 `#cbbca6`, `\n`은 `white-space:pre-line`으로 살린다(`app.boot.line`).
- 진행 바 2px, 금 그라디언트 + 1.6s 주기로 지나가는 미광(저사양 제외).
- 시작 버튼 Primary 15px, `대륙으로 들어서다`.
- 하단 조작 요약 11px mute — `app.boot.fine` (PC 기준).

### 4.8 터치 UI

- 스틱 118px 원, 노브 52px, 테두리 `rgba(240,210,154,.28)`, 라디얼 어두운 유리.
- 행동 버튼 70/84/60px 원, 1px 금 40%, 라벨 11px, 글리프 19px. `on` 상태 금 90% + 잔불 글로우.
- 안전영역 `env(safe-area-inset-*)` 전부 반영. 버튼 간 최소 12px, 하단 50px 이상.
- 모바일에서 퀘스트/지도 아이콘은 우상단 44×44 두 개.

### 4.9 임무 배너·토스트

- 상단 중앙 `top:calc(16px+st)`, 폭 최대 420px, 석판, 1px 금선, 좌측 2px ember.
- 1행: `새 임무 — 비밀 레시피`(12.5/600 gold-hi), 2행: `고목 정자 마을터`(11px dim).
- 등장 420ms 아래로, 유지 2.8s, 퇴장 260ms. 동시에 2개 이상 쌓지 않는다(큐).

---

## 5. 화면별 레이아웃 기준

| 화면 | 데스크톱 1280×800 | 폰 390×844 | 폰 가로 844×390 |
|---|---|---|---|
| 부트 | 중앙 정렬, 최대 640px | 좌우 24px 패딩 | 로고 축소(28px), 세로 스크롤 허용 |
| HUD | 좌상 지역+성능 / 우상 아이콘 2 / 하단 스킬 64 | 하단 스틱·버튼, 지역 석판 축소(11.5/10) | 스킬 56, 프롬프트 96px |
| 대화 | 720px 하단 | 92vw, 하단 18px | 92vw, 최대 높이 70vh, 스크롤 |
| 퀘스트 | 880×620 2열 | 전체 화면 시트, 목록↔상세 전환 | 2열 유지(목록 220) |
| 지도 | 82vw 정사각 | 92vw, 세로 중앙 | min(88vh,60vw) |
| 설정 | 460px 카드 | 전체 화면 시트, 스크롤 | 2열 가능, 단일 열 권장 |

---

## 6. 모션 표

| 동작 | 시간 | 이징 | 비고 |
|---|---|---|---|
| 버튼 hover | 180ms | ease | 글로우·테두리만 |
| 버튼 press | 120ms | ease | translateY(1px) |
| 패널 열기 | 260ms | `--ease` | opacity + scale .985→1 |
| 퀘스트 탭 전환 | 180ms | ease | 밑줄 이동 |
| 임무 배너 | 420 / 260ms | `--ease` | 유지 2.8s |
| 지역 석판 flash | 1100ms | ease-out | 기존 유지 |
| 컷신 레터박스 | 620ms | cubic-bezier(.4,0,.2,1) | 기존 유지(12~14vh) |
| 지도 축소(inset) | 350ms | `--ease` | width/height |
| 잉크 새기기 | 260ms | ease-out | 지도 표식 |

`@media (prefers-reduced-motion: reduce)` → 모든 트랜지션 0.01ms, 타이핑·미광·펄스 제거.

---

## 7. 3개 국어 구현 규칙

### 7.1 사전 구조

`docs/i18n-ko-en-zh.json`:

```
meta   { defaultLocale, fallbackLocale, locales:[ko,en,zh], keyCount:323, stringCount:969, groups:{...} }
strings{ ko:{...323}, en:{...}, zh:{...} }   // 평면 점 표기 키, 세 로케일 키 집합 동일
```

- **평면 키**를 쓴다: `region.mushroom.trait`, `sub.secretRecipe.dialogue.start2`. 중첩 대신 평면이 패리티 검사·누락 검출·`t(key)` 호출에 유리하다.
- 세 로케일의 키 **집합과 순서가 동일**하다(빌드 검증 완료). 새 키는 세 곳에 동시에 넣는다.
- 값은 문자열만. 변수는 단일 중괄호 `{name}`, `{done}`, `{total}`, `{n}`. **로케일 간 플레이스홀더 집합이 같아야 한다**(검증 완료).
- 없는 키/값은 `ko` 폴백(`meta.missingPolicy`).

### 7.2 로더 (권장 구현, 다음 마일스톤)

```js
// src/i18n.js
const LOCALES = ['ko', 'en', 'zh'];
let doc = null, locale = 'ko';
const listeners = new Set();

export async function loadI18n(url = new URL('../docs/i18n-ko-en-zh.json', import.meta.url)) {
  doc = await (await fetch(url)).json();
  const saved = localStorage.getItem('aetheria.locale');
  setLocale(LOCALES.includes(saved) ? saved : doc.meta.defaultLocale, { silent: true });
  return doc;
}

export const t = (key, vars) => {
  let s = doc?.strings[locale]?.[key] ?? doc?.strings[doc.meta.fallbackLocale]?.[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
};

export function setLocale(next, { silent = false } = {}) {
  locale = next;
  localStorage.setItem('aetheria.locale', next);
  document.documentElement.lang = next;           // :lang()·html[lang] 폰트 전환
  if (next === 'zh') ensureZhFont();              // §2.2
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-attr]').forEach(el => {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
  });
  listeners.forEach(fn => fn(next));
  if (!silent) window.dispatchEvent(new CustomEvent('localechange', { detail: next }));
}
export const onLocale = fn => (listeners.add(fn), () => listeners.delete(fn));
```

정적 텍스트는 `data-i18n`으로, 속성(`title`, `aria-label`, `placeholder`)은 `data-i18n-attr`로 표시한다.

```html
<button id="startBtn" data-i18n="app.boot.enter"></button>
<div class="gear" data-i18n-attr="title:keys.map;aria-label:keys.map"><svg…></div>
```

- **동적 문자열**(퀘스트 제목·대사·보상)은 렌더 시점에 `t()`로 만든다. DOM을 한 번 만들고 언어 바뀔 때 다시 그린다(`onLocale(renderQuests)`).
- `html lang`은 반드시 갱신: 폰트·자간·줄바꿈·스크린리더 발음이 여기 걸린다.
- 저장: `localStorage['aetheria.locale']`. 첫 실행은 브라우저 언어(`navigator.language`)가 ko/zh면 그쪽, 아니면 en? → **게임 기본은 ko**(제작자 언어)로 두고, 설정에서 바꾼 값만 기억한다.

### 7.3 문자열 작성 규칙

- 문장 안에 변수: `quest.progress = "{done} / {total}"`, `landmark.discovered = "지도에 새겨졌다 — {name}"`.
- 번역문을 이어붙이지 않는다. 어순이 다른 언어에서 깨진다.
- 줄바꿈이 필요한 곳은 `\n` + `white-space:pre-line`(`app.boot.line`).
- 따옴표: 한국어·중국어는 `〈 〉`·`《 》`, 영어는 `“ ”` — 작품명 표기에 섞지 않는다.
- 고유명사 표기: 한국어 원명 → 영어는 로마자(Asel, Yeoul, Dolsoe, Beodeul, Iseul, Bau), 중국어는 음역(阿塞尔·汝乙·石铁·柳儿·露儿·巴五). `npc.*` 키가 표기의 기준이다.
- 문화 용어: 김치·장독대·산신당은 영어에서 **로마자 + 짧은 설명**(`Jangdokdae`, `Sansindang`)으로 두고, 처음 나오는 퀘스트 요약에서 뜻을 풀어 준다. 중국어는 뜻역(酱缸台·山神堂·泡菜)을 쓴다.
- 숫자·단위: `×1`, `+30%`, `30분/30 min/30分钟` — 단위도 번역 대상이다.
- 존칭·말투: 아셀·여울·돌쇠는 하오체/하게체 계열의 고풍스러운 말, 할머니는 따뜻한 반말, 버들·이슬은 또래 말투. 영어는 아셀·여울·돌쇠에 약간 옛된 격식체, 할머니는 다정한 구어.

### 7.4 키 → 화면 매핑

| 키 그룹 | 쓰이는 곳 |
|---|---|
| `app.*` | 부트 화면, 타이틀, 진행 문구, 조작 요약 |
| `menu.*` | 일시정지/메뉴 |
| `ui.*` | 공통 버튼, 켬/끔 |
| `quality.*` | HUD 품질 라벨 + 설정 화질 4단 |
| `settings.*` | 설정 창 전체(화질·시간·시점·락·감도·반사·글씨·자막·소리·언어) |
| `keys.*` | 조작 안내, 키캡(title 툴팁) |
| `touch.*` | 폰 화면 버튼 라벨(점프·화염구·메테오·대화·시점·고정) |
| `map.*` | 지도 제목·조작 힌트 |
| `skill.*` | 스킬 슬롯 이름·빈 슬롯 |
| `region.*` | 지역 HUD(이름·특성 한 줄), 지역 진입 컷신 캡션 |
| `landmark.*` | 지도 표식·발견 토스트 |
| `quest.*` | 퀘스트 패널 탭·상태·버튼·진행 표기 |
| `chapter.*` | 주 미션 1~3장 제목·요약·목표·해금 |
| `sub.*` | 서브 미션 6종 제목·의뢰인·장소·목표·보상·대사 |
| `item.*` | 보상·인벤토리 아이템 이름 |
| `npc.*` | 이름·직함·상호작용 프롬프트 |

---

## 8. 성능·접근성

### 8.1 성능

- `backdrop-filter: blur()`는 **보통 이상** 티어에서만. 낮음/자동-저사양에서는 `rgba(10,10,14,.92)` 불투명으로 폴백(모바일 GPU에서 blur는 프레임을 크게 먹는다).
- 노이즈·모서리·장식은 **CSS/SVG 인라인 1회**(이미지 요청 0). 총 추가 바이트 2KB 이하 목표.
- 애니메이션은 `transform`/`opacity`만. `box-shadow` 다중 애니메이션은 hover 1개로 제한.
- 폰트는 `display=swap`, 중국어 폰트는 언어 선택 시 지연 로드. 폰트 패밀리 수 4개 이내.
- 퀘스트 목록은 20개 이상일 때만 가상 스크롤(현재 6종은 불필요).
- UI 레이어는 `pointer-events:none` 기본 + 상호작용 요소만 `auto`(현재 HUD 구조 유지) → 3D 입력을 막지 않는다.

### 8.2 접근성

- 본문 대비 AA 이상(§3.3), 11px 이하 텍스트는 `--ui-text-dim` 이상.
- **색만으로 구분 금지**: 주/서 미션은 모양(◆/◇) + 라벨(`주`/`서`) 병행.
- `:focus-visible` 2px 금 테두리 + 2px 오프셋. 마우스 클릭에는 링 없음.
- 터치 44×44 이상, 인접 간격 12px.
- 설정 `글씨 크기` 3단(작게 .9 / 보통 1 / 크게 1.12) → `html{--ui-scale}`로 `font-size` 기준을 바꾼다(픽셀 고정 금지).
- 자막 토글(효과음·환경음 설명), 컷신 스킵 안내(ESC), `prefers-reduced-motion` 대응.
- 스크린리더: 모달은 `role="dialog" aria-modal="true"` + 포커스 트랩, 열릴 때 제목으로 포커스, 닫히면 이전 요소로 복귀.

---

## 9. 적용 순서 (다음 마일스톤용)

1. `magic/src/i18n.js` 신설 — §7.2 로더 + `t()`. `docs/i18n-ko-en-zh.json`을 그대로 fetch하거나 `magic/i18n/`으로 복사해 경로만 바꾼다(둘 다 GitHub Pages에서 제공됨).
2. `index.html`의 `:root` 토큰을 §2·§3 값으로 교체(기존 `--gold/--ember/--ink/--serif/--latin` 이름은 유지하고 값만 조정하면 회귀가 적다).
3. 부트·설정·HUD부터 `data-i18n` 적용(정적 텍스트라 검증이 쉽다). 그다음 대화·퀘스트(동적).
4. 퀘스트 패널 신설: `quest.*` 탭 + `chapter.*` + `sub.*` 데이터를 받아 렌더.
5. 지도에 주/서 표식·범례·잉크 새기기 연동(`landmark.*`).
6. 폰트: Hahmlet 추가, 중국어 지연 로드, 폴백 명조 확인.
7. 검증(§10) 후 `ROADMAP.md` 공통 규칙 9·10번 항목을 `[x]`로 갱신.

> `index.html`·`src/*`는 **다른 작업(망토·머리카락)이 끝난 뒤** 손댄다. 이 문서와 JSON은 충돌 없는 `docs/`에만 있으므로 지금 커밋해도 안전하다.

---

## 10. 검증 체크리스트

- [ ] 1280×800 / 844×390 / 390×844에서 콘솔 오류 0, 레이아웃 넘침 0
- [ ] 한/영/중 각각에서 버튼·탭·목록 텍스트가 잘리지 않음 — 가장 긴 라벨 기준: 영어 `While held`(10자)·`Stop tracking`(13자), 가장 긴 안내문 영어 `settings.lock.note`(68자)·중국어 같은 키(27자), 가장 긴 목표문 중국어 `在日落时分敲钟，驱散迷雾`(12자), 영어 `keys.note`(77자)
- [ ] 언어 전환 3회 왕복 후 키 누락·깨진 글자(□)·폴백 폰트 혼용 없음
- [ ] 대비: 본문 4.5:1 이상, 보조 11px 4.5:1 이상(§3.3 표 기준)
- [ ] 키보드만으로 설정·퀘스트·대화 조작 가능, 포커스 링 보임
- [ ] 터치 버튼 44px 이상, 안전영역 침범 없음(iPhone 홈 인디케이터)
- [ ] `prefers-reduced-motion`에서 애니메이션 정지
- [ ] 낮음 티어에서 `backdrop-filter` 미사용, 프레임 저하 없음(전후 fps 비교 기록)
- [ ] 컷신 레터박스 12~14vh·0.5~0.7s·스킵 유지
- [ ] 지도 M 토글·드래그·휠·장소 새기기 1회 유지
- [ ] 지역 특성 한 줄이 로케일별로 바뀌고 HUD 폭이 흔들리지 않음
- [ ] `i18n-ko-en-zh.json` 키 323 × 3 = 969 유지 (`python3 magic/docs/i18n-check.py` 재실행)

---

## 11. 하지 말 것

- ❌ Space FPS식 3px 사각 상자를 그대로 복사해 색만 바꾸기 (인상이 그대로 남는다)
- ❌ 순백(#fff)·순검정(#000) 글자, 채도 높은 파랑 링크색
- ❌ 12px 이상 둥근 모서리 패널, 알약형 버튼(링 제외)
- ❌ 금색 위 금색 글자, 금색 그라디언트 텍스트
- ❌ CJK에 `text-transform:uppercase`·`letter-spacing > .06em`
- ❌ 번역문 조각 이어붙이기, 고정폭 라벨
- ❌ `backdrop-filter`를 저사양에서도 강제
- ❌ 장식용 큰 배경 이미지(로딩·번짐·해상도 문제)
- ❌ 애니메이션 바운스·회전, 600ms 초과(컷신 제외)

## 12. 해도 되는 것

- ✅ 2px radius + 이중 금선 + 모서리 ㄱ자로 "액자" 인상
- ✅ 고딕 아치 클립(스킬 슬롯·초상화 테두리) — 단, 저사양 폴백 준비
- ✅ 양피지 지도 위 짙은 잉크 텍스트, 붉은 밀랍 인장 느낌의 표식
- ✅ 잿불 주황을 **상태**(추적·경고·마법 준비)에만 제한적으로
- ✅ 넓은 자간 라틴 대문자 제목 + 명조 본문의 대비
- ✅ 컷신 캡션의 금색 작은 라벨 + 큰 세리프 제목(기존 `#cineCaption` 톤 강화)
