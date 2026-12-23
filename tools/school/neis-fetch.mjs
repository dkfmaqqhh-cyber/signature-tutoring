// [770차] NEIS 교육정보 개방 포털 학교기본정보(schoolInfo)에서 전국 고등학교를 받아 필요한 항목만 저장합니다.
// 실행(저장소 루트): NEIS_KEY=<인증키> node tools/school/neis-fetch.mjs [--out=tools/school/data]
// - 인증키는 환경변수 NEIS_KEY로만 받습니다. 파일·명령 기록·결과 파일에 남기지 않습니다(약관 제7조: 키 공개·공유 금지).
// - 약관 제5조: Open API는 인증키를 발급받은 회원에게 제공 → 키 없이는 실행하지 않습니다.
// - 출처 표시: 이용 허락 범위 '제한없음', 약관 제11조 '저작자 및 출처 표시 조건'으로 자유이용 → 결과에 출처·기준일을 기록합니다.
import fs from 'node:fs';
import path from 'node:path';

const KEY = process.env.NEIS_KEY;
if (!KEY) { console.error('NEIS_KEY 환경변수가 없습니다. 인증키 없이는 호출하지 않습니다.'); process.exit(1); }
const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const OUT = path.resolve(args.out || 'tools/school/data');
const PSIZE = 1000;
const BASE = 'https://open.neis.go.kr/hub/schoolInfo';

const rows = [];
for (let p = 1; p < 20; p++) {
  const u = `${BASE}?KEY=${encodeURIComponent(KEY)}&Type=json&pIndex=${p}&pSize=${PSIZE}&SCHUL_KND_SC_NM=${encodeURIComponent('고등학교')}`;
  const j = await (await fetch(u)).json();
  if (!j.schoolInfo) { const r = j.RESULT || {}; if (r.CODE === 'INFO-200') break; console.error('응답 오류:', r.CODE, r.MESSAGE); process.exit(1); }
  const head = j.schoolInfo[0].head; const total = head[0].list_total_count;
  rows.push(...j.schoolInfo[1].row);
  console.log(`page ${p}: +${j.schoolInfo[1].row.length} (누적 ${rows.length}/${total})`);
  if (rows.length >= total) break;
  await new Promise(r => setTimeout(r, 500));
}
if (rows.length < 5) { console.error('받은 행이 너무 적습니다(인증키 확인 필요):', rows.length); process.exit(1); }

// 필요한 항목만(전화·팩스 제외)
const slim = rows.map(r => ({
  code: r.SD_SCHUL_CODE, atpt: r.ATPT_OFCDC_SC_CODE, name: r.SCHUL_NM, eng: r.ENG_SCHUL_NM, kind: r.SCHUL_KND_SC_NM,
  fond: r.FOND_SC_NM, hsType: r.HS_SC_NM, gen: r.HS_GNRL_BUSNS_SC_NM, special: r.SPCLY_PURPS_HS_ORD_NM, coedu: r.COEDU_SC_NM,
  addr: r.ORG_RDNMA, homepage: r.HMPG_ADRES, fondYmd: r.FOND_YMD, load: r.LOAD_DTM
}));
const load = [...new Set(slim.map(r => r.load))].sort().pop();
fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, `neis-high-${load}.json`);
fs.writeFileSync(file, JSON.stringify({
  source: 'NEIS 교육정보 개방 포털 학교기본정보(schoolInfo), https://open.neis.go.kr — 이용 허락 범위 제한없음, 출처 표시',
  fetched: new Date().toLocaleDateString('sv-SE'), loadDtm: load, count: slim.length, schools: slim
}).replace(/\},\{/g, '},\n{'));
console.log('저장:', file, slim.length, '건 · 기준일(LOAD_DTM)', load);
