# tools/indexnow — IndexNow 변경 URL 수동 제출 (746차)

실제 콘텐츠를 바꾼 페이지 주소를 IndexNow(Bing 등 참여 검색엔진)에 알리는 **수동 실행** 도구입니다.
자동 실행·예약 실행(GitHub Actions 등)은 없습니다. 네이버·구글 제출 기능은 없습니다.

- 공식 문서: https://www.indexnow.org/documentation.html · https://www.bing.com/indexnow/getstarted
- API: `POST https://api.indexnow.org/indexnow` (본문 `host`, `key`, `keyLocation`, `urlList`)
- 인증 파일: 저장소 루트 `f135d1ee11624fddcdd8a4881e41a674.txt` (내용 = 같은 키, UTF-8)
  → https://signaturetutoring.co.kr/f135d1ee11624fddcdd8a4881e41a674.txt
  - IndexNow 공개 확인용 키입니다. GitHub 토큰 등 비밀 값과 관계없고, 다른 용도로 쓰지 않습니다.
  - **지우거나 이름을 바꾸지 마세요.** 바꾸면 이전 제출의 키 확인이 실패합니다.

## 실행 (git·node 필요, 저장소 루트에서)

기본은 **dry-run**(보낼 내용만 출력, 전송 없음)입니다.

```
# 1) 변경 차수의 병합 전후 커밋 범위로 바뀐 페이지 확인 (dry-run)
node tools/indexnow/submit.mjs --changed <이전 main 커밋>..<병합 커밋>

# 2) 또는 주소를 직접 지정 (dry-run)
node tools/indexnow/submit.mjs /english/ /conversation/japanese/

# 3) 목록 파일 (한 줄에 주소 1개, # 줄은 무시)
node tools/indexnow/submit.mjs --file urls.txt

# 운영 인증 파일 확인만 (HTTP 200·본문 일치, 제출 아님)
node tools/indexnow/submit.mjs --check-key

# 실제 전송: dry-run 결과를 확인한 뒤 같은 명령 끝에 --submit
node tools/indexnow/submit.mjs --changed <이전 main 커밋>..<병합 커밋> --submit
```

- `--submit`은 Pages 배포가 끝나 운영 사이트에 변경 내용이 반영된 뒤에만 사용합니다.
- 전송 전에 운영 인증 파일을 1번 확인하고, 실패하면 보내지 않습니다.
- 전송은 1회 POST뿐이며 실패해도 재시도하지 않습니다.

## 차단 규칙 (하나라도 걸리면 그 주소는 제외)
- `https://signaturetutoring.co.kr`만 허용 (www·http·다른 도메인 차단)
- 쿼리(`?utm_…` 등)·앵커(`#…`) 주소 차단
- `/backup/`·`/tools/`·`/reports/`·`CLAUDE` 등 내부 작업용 경로, `.xml`·`.txt` 등 페이지가 아닌 주소 차단
- 저장소에 없는 페이지, `sitemap.xml`에 없는 주소(예: `/english/index.html` 대신 `/english/`), noindex 페이지 차단
- 중복 주소 제거
- 최근 24시간 안에 성공(200·202) 제출한 주소 제외 (기록 위치는 아래 '제출 기록')
- 제출 대상이 **20개를 넘으면 전체 중단** (사이트맵 일괄 제출 금지). 더 많이 바뀐 차수는 실제로 중요한 페이지만 골라 지정합니다.

## 제출 기록 [749차]
- 위치: 이 PC 저장소의 **Git 공통 디렉터리** `<.git>/indexnow/submit-log.json` (`git rev-parse --git-common-dir`로 찾음)
  - 같은 PC의 모든 worktree가 같은 기록을 씁니다. 작업용 worktree를 지워도 기록은 남습니다.
  - `.git` 안이라 커밋·Push·Pages 공개되지 않습니다.
  - 항목은 제출 시각(UTC)·HTTP 상태·URL 목록만 저장합니다(개인 정보 없음, 최근 200건).
- 예전 위치(`tools/indexnow/submit-log.json`, 746~748차)에 기록이 있으면 읽을 때 공통 기록으로 합칩니다(예전 파일은 지우지 않음).
- `--submit`은 기록 위치를 찾지 못하면(PATH에 git 없음 등) 전송하지 않습니다.
- **한계:** 회사 PC·집 PC처럼 따로 복제한 저장소끼리는 기록이 공유되지 않습니다. 다른 PC에서 같은 날 제출했다면 그 PC의 기록을 확인하거나 차수 보고서의 제출 기록으로 중복을 따로 확인합니다.
- 제출 이력: 748차 `/ged/` 1건(2026-12-17 11:16:27 UTC, HTTP 202)은 공통 기록으로 옮겨 두었습니다.

## 응답 코드
| HTTP | 뜻 | 할 일 |
|---|---|---|
| 200 | 제출 성공 | 없음 |
| 202 | 접수, 키 검증 대기 | 인증 파일이 운영 사이트에서 열리는지 확인 |
| 400 | 요청 형식 오류 | 요청 내용 점검 |
| 403 | 키가 유효하지 않음 | 인증 파일 주소·내용 점검 |
| 422 | URL이 host와 다르거나 키 규격 불일치 | 도메인·규격 점검 |
| 429 | 요청이 너무 많음 | 중단, 그날은 다시 보내지 않음 |

200·202는 **API가 주소를 받았다는 뜻일 뿐, 검색 색인 완료가 아닙니다.** 실제 색인 여부는 Bing 웹마스터 도구에서 따로 확인합니다.

## 도구 자체 점검
```
node tools/indexnow/test-submit.mjs
```
네트워크 전송 없이 도메인·UTM·앵커·내부 경로·중복·최근 제출·20개 한도 차단을 확인합니다.
