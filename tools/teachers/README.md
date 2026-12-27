# tools/teachers — 선생님 소개 관리 (811차)

| 파일 | 내용 |
|---|---|
| `teachers.json` | **공개 승인된** 프로필만. 배열 순서 = 목록 순서. `reservedIds` = 확인 중·비공개 번호(내용 없음) |
| `build.mjs` | `teachers.html`(단일 페이지, 카드 안 '수업 특징 더보기')과 `js/teachers-data.json`(상담서 희망 선생님 이름) 생성 · 개별 상세 페이지는 만들지 않음 |
| 프로필 이미지 | AI 생성 이미지(실제 사진 아님). 데이터 `photo` → 없으면 `images/teachers/ai/<id>.webp` 자동 연결 → 없으면 'AI 프로필 이미지 준비 중' 칸 |

확인 중인 프로필과 내부 확인 자료는 **공개 저장소에 넣지 않습니다**(저장소 밖 비공개 파일에서 관리).

## 새 선생님 추가

1. `teachers.json` 끝에 항목 추가: 다음 번호 `id`(`tNNN`, 기존·`reservedIds` 번호와 겹치지 않게), `status: "public"`, `nameType: "masked"`, `gender`(운영자 확인값: 여성·남성·미확인).
2. 운영자가 준 내용만 적습니다: `subjects`·`grades`·`concerns`·`methods`(확인된 것만 — 방문 가능 확인 전에는 `방문` 넣지 않음), `line`(카드 수업 특징 1~2문장), `education`·`career`·`certs`(카드에 2~3줄, 나머지는 더보기), `style`·`recommend`·`manage`(더보기). `cred`·`headline`·`tags`는 기록용.
3. 실행(저장소 루트):
   ```
   node tools/teachers/build.mjs --private=<저장소 밖 비공개 파일>
   ```
   `확인: 중복 후보 …`가 나오면 운영자에게 같은 선생님인지 확인합니다(자동으로 합치지 않음).

## 비공개 전환

`teachers.json`에서 항목을 빼고 `id`를 `reservedIds`에 넣은 뒤 `build.mjs`를 실행하면 목록과 상담서 이름 자료에서 함께 빠집니다. 번호는 다시 쓰지 않습니다.

## 값 목록

- 과목: 국어 영어 수학 과학 사회 논술 코딩 영어회화 일본어 검정고시 학습코칭(해당 선생님이 없는 항목은 화면 필터에서 자동으로 숨김)
- 학년: 초등 중등 고등 성인 · 학습 고민: 기초 보완 중하위권 내신 대비 수능 대비 공부 습관 학습 동기 · 수업 방식: 방문 화상
- `nameType: "alias"` = 기존 프로필(학력·경력 실제, 성함만 변경 · 카드 문장 `facts`·`desc`), `"masked"` = 신규 프로필(성함 일부 비공개)

## 프로필 이미지 규격

- 파일: `images/teachers/ai/<id>.webp` (예: `t020.webp`) · 4:3 가로형 800×600px WebP · 상반신·얼굴은 위쪽 1/3 부근 · 밝은 파스텔 배경
- 파일을 넣고 `build.mjs`만 다시 실행하면 목록과 필터 결과에 같은 이미지가 들어갑니다. 같은 이미지를 두 명에게 쓰면 생성이 멈춥니다.
