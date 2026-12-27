# 818차 작업 인계 — 카카오톡 상담 고정 버튼 3개 + 메인 메타 설명

작성: 2026-12-27 · 브랜치 `work/818-kakao-cta` (기준 main `dfb335b8`) · **main 병합·운영 배포·IndexNow 제출 전 상태**

## 1. 이 브랜치에 들어 있는 것

| 파일 | 내용 |
|---|---|
| `index.html` | 메인 메타 설명만 수정(808차 보호 페이지 — 메타 2줄 외 변경 금지). description·og:description `학년별 방문과외 수업료` → `학년별 방문·화상과외 수업료` |
| 대표 5쪽 | `area/seoul/gangnam/math/` · `area/gyeonggi/suwon/english/` · `area/daegu/suseong/middle/` · `area/busan/busanjin/math/` · `area/jeonbuk/jeonju/math/` — 아래 도구로 적용한 시안 |
| `css/kakao-cta.css` | 새 CSS(적용한 페이지에서만 연결, `?v=818`) |
| `tools/cta/kakao-cta.mjs` | 전국 일괄 적용 도구(`applyKakaoCta` export) |
| `tools/school/pages.mjs` | 학교 페이지 생성 시 위 도구를 거치도록 연결(재생성해도 버튼 유지) |

공통 `css/style.css`·`js/script.js`, 수업료·FAQ·구조화 데이터, sitemap은 바꾸지 않았습니다.

## 2. 화면 구성

- 고정 버튼: **[무료 시범수업 신청] [카카오톡 상담] [전화상담]**
  - 시범수업 = 기존 네이비 · 카카오톡 = 카카오 옐로 `#FEE500` + 짙은 글자 · 전화 = 기존 딥민트 `#287A70`
  - 카카오톡 주소는 기존 오픈채팅 그대로(`js/script.js` 공통 버튼과 같은 주소). 새 주소 만들지 않음
  - 전화번호는 화면에 글자로 표시하지 않음(tel 링크만)
- 폭별 배치
  - 1366px 이상: 오른쪽 세로 버튼 64×66(글자 포함)
  - 1280~1365px: 오른쪽 아이콘형 46px(글자는 화면에서만 숨김, `aria-label`·`title` 유지)
  - 1025~1279px: 화면 아래 가로 띠 56px(이 폭은 본문이 화면을 꽉 채워 떠 있는 버튼이 본문을 가렸음 — 기존 2버튼도 가렸음)
  - 1024px 이하: 아래 띠 56px(기존 높이 유지) · 480px 이하 아이콘 위·글자 아래 2단 · 시범수업 칸만 조금 넓게
- 상담 영역 카카오톡 버튼: `id="consult"` 구역의 첫 `.ar-cta-btn` 바로 뒤 → 없으면 대문 `.rgs-btns` 상담 버튼 뒤
- 카카오톡 클릭은 상담 신청 완료로 집계하지 않음(`js/script.js` 기존 click_kakao 분류만, GA4 꺼짐) · 상담 신청서·Make·Discord·접수 경로 변경 없음

## 3. 전국 2,209쪽 임시 검사 결과(2026-12-27, 별도 복사본에서만 실행)

- 대상: `<nav class="sig-float rg-float">`가 있는 페이지 **2,209쪽**(지역 2,198 · 학교 11)
- 카카오톡 버튼 위치: 하단 `#consult` **1,522쪽** · 대문 **687쪽** · 위치 불분명(수정 안 함) **0쪽**
- 정적 검사 문제 **0** — 쪽마다 바뀐 줄이 고정 버튼 묶음·카카오톡 버튼 1줄·CSS 링크 1줄뿐(-3/+6), 버튼 중복·누락 0, 카카오톡 주소 일치, 상담·전화 주소 원래 값 유지, CSS 경로 정상
- 가격 일치 검사 2,202/2,202 통과 · 808 보호 페이지·sitemap·공통 CSS/JS 변경 0
- 도구 재실행 시 변경 0 · 학교 생성 도구로 재생성해도 차이 0
- 화면 검사(320·390·768·1100·1280·1440px, 유형별 대표 9쪽): 버튼 겹침·가로 넘침·JS 오류·404 0, PC 1280px 이상 본문 가림 0, 카톡 새 창·현재 창 유지, 시범수업 → consult.html, Make·Discord 요청 0
- 검사 중 고친 점: style.css 링크 줄 끝에 주석이 있는 페이지(`area/index.html`)는 그 줄 뒤에 CSS 링크를 넣도록 도구 수정

## 4. 내일 할 일(전국 확대 승인을 받은 뒤)

```powershell
# 1) 최신 상태 받기
git fetch origin
git switch work/818-kakao-cta          # 처음이면: git switch -c work/818-kakao-cta --no-track origin/work/818-kakao-cta
git log --oneline -3                   # 인계 커밋 확인
git log --oneline -1 origin/main       # main이 dfb335b8 이후 바뀌었으면 충돌 여부 먼저 확인

# 2) 미리보기(수정 없음)
node tools/cta/kakao-cta.mjs --check   # 기대: 대상 2209쪽 · 바뀔 파일 2204쪽 · 위치 불분명 0쪽

# 3) 전국 적용 → 재실행 0 확인
node tools/cta/kakao-cta.mjs
node tools/cta/kakao-cta.mjs --check   # 기대: 바뀔 파일 0쪽

# 4) 검사
node tools/price/check-price-consistency.mjs   # 2,202/2,202 통과
git diff --stat -- sitemap.xml css/style.css js tutoring learning ged conversation coding   # 비어 있어야 함
```

- `--only=` 에 여러 파일을 줄 때는 PowerShell에서 문자열 변수로 먼저 만든 뒤 넘길 것(배열 식을 그대로 넣으면 확장되지 않아 전체에 적용됨)
- 정적 전수 검사는 파일마다 git을 부르지 말고 `git diff -U0` 한 번을 읽어 파일별로 나눠 비교(2,200쪽 약 8초)
- 대량 커밋은 `git -c gc.auto=0 commit`
- PR → 변경 목록(2,209 + CSS·도구) 일치 확인 → `gh pr merge --merge` → Pages 배포 성공 확인 → 운영 화면 확인
- IndexNow·sitemap·lastmod 변경은 하지 않음

## 5. 남은 결정

- 전국 확대(2,209쪽) 진행 여부
- 메인 메타 설명 수정안은 유지(사용자 확인)
