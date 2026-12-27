# tools/price — 교과 과외 공개 수업료 관리 (452차 → 814차)

초·중·고 교과 1:1 과외 수업료를 **한 파일**에서 관리하고, 지역·학년 페이지의 수업료 카드와 FAQ 문장을 생성기로 맞춥니다.

| 파일 | 내용 |
|---|---|
| `prices.json` | 공개 금액 원본(814차 운영자 확정): 주 2회·1회 60분·월 8회 기준 초등·중등·고1·2 방문/화상 금액, 상담 안내 대상(고3·성인·90/120분), 808차 보류 페이지 목록 |
| `fee-block.mjs` | 생성기: 대상 페이지에 수업료 카드(`FEE-BLOCK:START~END`)를 넣고, FAQ·본문 수업료 문장(화면 + FAQPage JSON-LD)을 현재 금액으로 다시 씀 |
| `check-price-consistency.mjs` | 읽기 전용 전국 점검(카드 금액·'원부터'·고3/성인 금액·예전 문구·FAQ 화면=JSON-LD·과목 자동 선택) |
| `test-check-price.mjs` | 점검 도구 자체 테스트(임시 사본에서 일부러 틀린 경우를 잡는지) |

## 수업료를 바꿀 때

```
1) tools/price/prices.json 금액 수정
2) node tools/price/fee-block.mjs          # 대상 전체 갱신
3) node tools/price/fee-block.mjs --check  # 다시 돌려 바뀔 파일 0인지
4) node tools/price/check-price-consistency.mjs
```

## 대상 (자동 분류)

- 구·시 과목 페이지 `area/{시도}/{시군구}/{math|english|korean|science|social}/` — 3개 카드(초등·중등·고1·2), 상담 버튼에 과목 자동 선택
- 구·시 대표 `area/{시도}/{시군구}/` · 시·도 대문 `area/{시도}/` — 3개 카드
- 지역 학년 `area/{시도}/{시군구}/{elementary|middle|high}/`(+그 아래 과목) — 그 학년 카드 1개
- 시·도 과목 허브 `area/{시도}/{과목}/` · 학년 페이지 `grade/*.html` — 기존 '기본 수업료 상자(.gfee)'를 카드로 교체
- 제외: 검정고시·코딩 폴더, 회화·영어회화(별도 상품 가격), **808차 실험 6쪽**(`prices.json` `deferred808` — 2027-01-24 관찰 종료 후 같은 기준 반영)

## 원칙

- 초등·중등·고1·2 금액은 확정 금액('부터' 없음). 고3·성인·90/120분은 공개 페이지와 구조화 데이터에 금액을 쓰지 않고 '상담 후 안내'.
- 카드가 생긴 페이지에서 `/tutoring/#price`로 가던 '수업료 확인하기' 중복 링크는 지우고, 남은 수업료 링크는 같은 페이지 `#fee`로 연결.
