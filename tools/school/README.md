# tools/school — 전국 고등학교 데이터 (770차)

과외마루 기존 고교 목록과 NEIS 공식 학교기본정보를 대조해 학교별 페이지의 기준 데이터를 만듭니다.

## 파일

| 파일 | 내용 |
|---|---|
| `base/area-schools-20261223.json` | 기존 2,396개교 원본입니다. `/area/` 페이지 `#schools` 목록에서 뽑았습니다(769차). **수정·덮어쓰기 금지** |
| `neis-fetch.mjs` | NEIS 학교기본정보에서 전국 고등학교를 받습니다. 인증키가 필요합니다 |
| `build.mjs` | 기존 목록과 NEIS를 대조해 `schools.json`·`review.json`을 만들고 `slug-map.json`을 갱신합니다 |
| `slug-map.json` | NEIS 학교코드 → URL 식별자 대응표입니다. 한 번 정하면 바꾸지 않습니다 |
| `data/neis-pilot-20261223.json` | 시범 10곳의 NEIS 조회 결과입니다(이름 조회 13건) |
| `data/pilot-10-20261223.json` | 시범 10곳의 대조 결과입니다 |

## 실행 순서 (저장소 루트에서)

```
NEIS_KEY=<인증키> node tools/school/neis-fetch.mjs
node tools/school/build.mjs --neis=tools/school/data/neis-high-<기준일>.json --assign=<학교코드,…>
```

- **인증키:** 환경변수로만 넘깁니다. 파일, 커밋, 명령 기록에 남기지 않습니다.
  - 약관 제5조: Open API는 인증키를 발급받은 회원에게만 제공됩니다.
  - 약관 제7조: 키를 공개하거나 공유하면 안 됩니다.
  - 키 없이 호출하면 시험 데이터 5건만 돌아오며, 키 없이는 실행하지 않습니다.
- **`--assign`:** 지정한 학교만 URL 식별자를 대응표에 추가합니다. 나머지 학교는 `review.json`의 `slugProposed`에 제안값으로만 남깁니다.

## 대조 규칙

- 시·도와 학교명이 정확히 같을 때만 자동으로 짝짓습니다. 시·도는 NEIS 교육청 코드로 판정합니다.
- 시·군·구는 NEIS 도로명 주소를 `js/area-regions.js`(상담 자동 입력 표)와 맞춰 `/area/` 경로로 바꿉니다. 경기는 /area/처럼 시 단위입니다.
- 아래 경우는 자동으로 고치지 않고 `review.json`에 둡니다.

| 항목 | 뜻 |
|---|---|
| `baseNotInNeis` | 사이트 목록에는 있고 NEIS에는 없는 학교입니다(교명 변경·폐교·통합·표기 차이 후보) |
| `neisNotInBase` | NEIS에는 있고 사이트 목록에는 없는 학교입니다(신설, 방송통신고, 부설 등) |
| `renameCandidates` | 위 두 목록에서 같은 시·군·구에 있는 학교끼리 묶은 교명 변경 후보입니다 |
| `regionMismatch` | 사이트의 시·군·구와 NEIS 주소의 시·군·구가 다릅니다 |
| `regionUnknown` | NEIS 주소를 지역 표에서 찾지 못했습니다 |
| `ambiguous` | 같은 시·도에 같은 이름의 NEIS 학교가 2개 이상입니다 |
| `slugCollision` | URL 식별자가 기존 대응표와 겹칩니다 |

- 동명 학교(다른 시·도에 같은 이름)는 `homonym: true`로 표시합니다. 주소에 시·도·시·군·구가 들어가므로 URL은 겹치지 않습니다.
- 폐교·통합 판정: NEIS 학교기본정보에는 폐교 항목이 없습니다. NEIS에 없는 학교는 '검토'로만 표시하고, 확인 전에는 폐교라고 단정하지 않습니다.

## URL 식별자

- 형식
  - 일반: `/school/{시도}/{시군구}/{식별자}/`
  - 세종: `/school/sejong/{식별자}/`
- 식별자는 NEIS 공식 영문 학교명(`ENG_SCHUL_NM`)에서 'High School'을 빼고 소문자와 하이픈으로 바꾼 뒤 `-hs`를 붙입니다.
  - 예: Bupyeong High School → `bupyeong-hs`
- 학교 판정은 NEIS 학교코드로 합니다.
- 교명이 바뀌어도 식별자는 유지합니다. 학교가 다른 시·군·구로 이전하면 새 주소를 만들고, 기존 주소는 이동 안내 페이지로 남깁니다.

## 이미지용 이름

- 화면에는 공식 학교명(`name`)을 씁니다.
- 이미지에는 목록의 `imageName`이 있으면 그것을 씁니다. `imageName`은 공식 약칭이 확인된 경우에만 넣습니다.
- NEIS에는 약칭 항목이 없어서, 지금 확인된 약칭은 0건입니다.

## 출처 표시

- 출처: NEIS 교육정보 개방 포털(https://open.neis.go.kr) 학교기본정보
- 이용 허락 범위는 '제한없음'입니다. 약관 제11조에 따라 저작자와 출처를 표시합니다.
- 기준일은 NEIS 데이터의 `LOAD_DTM`입니다. 시범 데이터의 기준일은 20260423입니다.

## 학교별 시험 일정 (810차 시안)

| 파일 | 내용 |
|---|---|
| `exams/<시도>-<시군구>-<학년도>.json` | 학교별 지필고사 기간 데이터. 학교코드(NEIS)·학교급·학기별 기간(`from`·`to`·`grades`)·출처·확인일·대상 페이지·기존 학교 목록 |
| `exam-schedule.mjs` | 데이터 → 대상 페이지의 `EXAM-SCHEDULE:START~END` 구역(시험 일정 표 + 수학 내신 준비)과 `#schools` 중·고 목록(일정 없는 학교만) 생성. `--check`는 쓰지 않고 비교만 |

```
node tools/school/exam-schedule.mjs tools/school/exams/seoul-gangnam-2026.json
```

- 날짜는 추정하지 않습니다. 이전 학년도 날짜의 연도만 바꿔 넣지 않습니다. 새 학년도는 학교가 확정·공개한 일정만 새 파일로 추가하고 `status`를 `confirmed`로 둡니다.
- 화면 CSS·JS는 `css/exam-schedule.css`, `js/exam-schedule.js`(학교급 탭, 학교급마다 6곳 넘으면 더보기)입니다.