# tools/thumbnail — 과목별 대표 이미지 생성 (768차 시안)

지역명(또는 학교명)과 과목만 바꿔 같은 품질의 정사각형 대표 이미지를 만듭니다. 디자인 원판은 1080×1080이고, 지정한 크기로 다시 그려 저장합니다.

- `template.html`: 디자인 템플릿입니다. 과외마루 로고, 과목별 배경·포인트 색, 배경 무늬(SVG), Pretendard 글꼴을 씁니다.
- `generate.mjs`: Edge headless로 템플릿을 열어 캡처합니다.

## 실행 (저장소 루트에서)
```
node tools/thumbnail/generate.mjs <목록.json>
```
목록 예:
```json
[{ "path": "area/incheon/bupyeong/math", "place": "부평구", "subject": "math" }]
```
- `subject`: `math` · `english` · `korean` · `science` · `social` · `high`
- 선택 항목: `label`(과목 문구 직접 지정), `foot`(하단 문구)
- 결과 파일:
  - `images/thumb/<path>.jpg`: 720×720, q86, 약 31~40KB, og:image용. og:image:width·height는 720
  - `images/thumb/<path>.webp`: 540×540, q82, 약 10~14KB, 본문 카드용
  - 1080 JPG(평균 54.5KB)와 비교해 공유 미리보기 크기에서 차이가 보이지 않아 720을 기본으로 씁니다.
  - 360 WebP는 PC 고해상도 화면(203px 카드)에서 작은 글자·로고가 흐려져, 540을 유지합니다.
  - 크기 옵션: `--jpg=720 --webp=540 --jq=86 --wq=82 --out=images/thumb`
- 학교 페이지 등에서 과목 문구를 바꿀 때는 목록에 `"label": "내신과외"`처럼 지정합니다.
- 파일 경로는 페이지 경로와 같습니다. 예: `/area/incheon/bupyeong/math/` → `images/thumb/area/incheon/bupyeong/math.*`

## 긴 이름 처리
- 지역명·학교명은 한 줄 기준 150px에서 시작해 96px까지 줄입니다. 96px에서도 넘치면 두 줄로 나눕니다(잘림 없음).
- 과목 문구는 196px에서 120px까지 줄입니다.
- 글꼴이 불러와지지 않거나 글자가 영역을 넘치면 그 항목은 저장하지 않고 실패로 표시합니다.

## 필요 환경
- Node 22 이상
- Microsoft Edge. 다른 경로는 `EDGE` 환경변수로 지정합니다.
- 인터넷 연결: Pretendard 글꼴을 CDN에서 받습니다.

## 과목 색
| 과목 | 배경 | 포인트 |
|---|---|---|
| 수학 | #13284A 딥네이비 | #8EC1F0 |
| 영어 | #1C56B0 블루 | #BFE0FF |
| 국어 | #55368F 퍼플 | #E2D2FF |
| 과학 | #0E6F64 딥민트 | #A9F0E2 |
| 사회·한국사 | #6E4526 브라운 | #F3D3A8 |
| 고등학생 (high) | #0F2240 네이비 | #E8BE52 골드 |
