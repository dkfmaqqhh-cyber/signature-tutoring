#!/usr/bin/env node
// [719차] check-price-consistency.mjs 자체 점검 — 읽기 전용 (사이트 파일을 고치지 않음)
//   node tools/price/test-check-price.mjs
// 원본·대상 파일을 OS 임시 폴더에 복사한 뒤 (1) 그대로 통과하는지, (2) 일부러 틀리게 바꾼 사본을 검출하는지 확인합니다.
// 기준 금액은 이 파일에 적지 않고, 사본에서 원본 표의 첫 금액을 읽어 바꿉니다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(here, '../..');
const CHECK = path.join(here, 'check-price-consistency.mjs');
const FILES = ['tutoring/index.html', 'area/ulsan/nam/math/index.html', 'index.html', 'coding/index.html', 'grade/elementary.html', 'grade/middle.html', 'grade/high.html', ...['seoul', 'gyeonggi', 'incheon', 'busan', 'daegu', 'daejeon', 'gwangju', 'ulsan', 'gangwon', 'chungbuk', 'chungnam', 'jeonbuk', 'jeonnam', 'gyeongbuk', 'gyeongnam', 'jeju'].flatMap(s => ['math', 'english', 'korean', 'science', 'social'].map(k => `area/${s}/${k}/index.html`))]; // [759차] 시·도 수학·영어 허브(GRADE_FEES 대상) · [761차] 국어·과학·사회 허브 추가 // [730차] 홈(표 사본·FAQ)·코딩(전문수업 가격 보호) 추가 · [750차] 학년 페이지 3개(기본 수업료 상자·FAQ)
const Q = '초등학생·중학생·고등학생 과외비용은 어떻게 달라지나요?';

function makeRoot(mutate, file = 'tutoring/index.html') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-test-'));
  for (const f of FILES) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); }
  if (mutate) { const p = path.join(dir, file); fs.writeFileSync(p, mutate(fs.readFileSync(p, 'utf8'))); }
  return dir;
}
function run(dir) { const r = spawnSync(process.execPath, [CHECK, '--root', dir], { encoding: 'utf8' }); fs.rmSync(dir, { recursive: true, force: true }); return r; }

// /tutoring/ FAQ 답변 위치: 화면 <div class="faq-answer"> 와 JSON-LD "text"
const tutoring = fs.readFileSync(path.join(ROOT, 'tutoring/index.html'), 'utf8');
const first = (tutoring.match(/<td data-label="[^"]+"><span class="tu-ptable-price"><span class="tu-ptable-m">월<\/span><b>([\d,]+)<\/b>/) || [])[1];
if (!first) { console.log('✗ 원본 표 첫 금액을 읽지 못함'); process.exit(1); }
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const screenRe = new RegExp('(<summary>' + esc(Q) + '</summary><div class="faq-answer">)([^<]*)');
const ldRe = new RegExp('("name": "' + esc(Q) + '",\\s*"acceptedAnswer": \\{\\s*"@type": "Answer",\\s*"text": ")([^"]*)');
const bump = s => s.replace(first, first.replace(/^\d/, d => String((Number(d) % 9) + 1)));

const cases = [
  { name: '정상 사본', expect: 0, mutate: null },
  { name: '화면 FAQ 금액만 변경', expect: 1, want: '화면', mutate: h => h.replace(screenRe, (m, a, b) => a + bump(b)) },
  { name: 'JSON-LD FAQ 금액만 변경', expect: 1, want: 'JSON-LD', mutate: h => h.replace(ldRe, (m, a, b) => a + bump(b)) },
  { name: 'FAQ 수업 시간 60분 → 90분(화면·JSON-LD 모두)', expect: 1, want: '기준', mutate: h => h.replace(screenRe, (m, a, b) => a + b.replace('60분', '90분')).replace(ldRe, (m, a, b) => a + b.replace('60분', '90분')) },
  { name: 'FAQ 질문 삭제', expect: 1, want: '0개', mutate: h => h.split(Q).join('삭제된 질문') },
  // [730차] 방문·화상 구분 — 금액은 사본 표에서 읽어 바꿈(이 파일에 금액을 적지 않음)
  { name: '원본 표 방문·화상 행 금액 맞바꿈(초등)', expect: 1, want: '행이 바뀌었는지', mutate: h => { const v = rowAmt(h, 'is-visit'), o = rowAmt(h, 'is-online'); return h.replace(`<b>${v}</b>`, '<b>@@</b>').replace(`<b>${o}</b>`, `<b>${v}</b>`).replace('<b>@@</b>', `<b>${o}</b>`); } },
  { name: '원본 화상 금액만 변경 → 홈 사본과 불일치', expect: 1, want: '원본(tutoring/index.html)과 다름', mutate: h => { const o = rowAmt(h, 'is-online'); return h.replace(`<b>${o}</b>`, `<b>${o.replace(/^\d/, d => String((Number(d) % 9) + 1))}</b>`); } },
  { name: '원본 화상 행 설명 60분 → 90분', expect: 1, want: '화상과외 행 설명', mutate: h => h.replace(/(<tr class="is-online">[\s\S]*?<small>[^<]*?)60분/, '$190분') },
  { name: '원본 고3 화상 칸 성인 안내 삭제', expect: 1, want: '성인 화상 수업료 안내', mutate: h => h.replace(/<small class="tu-ptable-note">[^<]*<\/small>/, '') },
  { name: '홈 FAQ 화상 금액을 성인에 적용(화면·JSON-LD)', file: 'index.html', expect: 1, want: '성인 문맥에 화상 금액', mutate: h => h.split('고등 3학년 월 328,000원부터이며, 성인 화상과외 수업료는 상담 시 안내드립니다.').join('고등 3학년·성인 월 328,000원부터입니다.') },
  { name: '홈 FAQ 화상 금액을 방문 설명 뒤에 적음', file: 'index.html', expect: 1, want: "'방문' 설명 뒤", mutate: h => h.split('화상과외 수업료는 같은 기준으로').join('방문과외 수업료는 같은 기준으로') },
  { name: '코딩 페이지에 기본 화상 금액 추가', file: 'coding/index.html', expect: 1, want: '전문수업 가격', mutate: h => h.replace('</main>', `<p>월 ${rowAmt(tutoring, 'is-online')}원</p></main>`) },
  // [750차] 학년 페이지 기본 수업료 상자 — 금액은 사본에서 읽어 바꿈
  { name: '중학생 상자 방문 금액 변경', file: 'grade/middle.html', expect: 1, want: '중학생 방문과외', mutate: h => h.replace(/(<li class="is-visit">[\s\S]*?<b>)(\d)/, (m, a, d) => a + String((Number(d) % 9) + 1)) },
  { name: '초등 상자에 다른 학년 금액 추가', file: 'grade/elementary.html', expect: 1, want: '이 학년 원본에 없는 금액', mutate: h => h.replace('<!-- /gfee -->', `<p>월 ${rowAmt(tutoring, 'is-online').replace(/^\d/, d => String((Number(d) % 9) + 1))}원</p><!-- /gfee -->`) },
  { name: '고등 상자 방문·화상 칸 맞바꿈', file: 'grade/high.html', expect: 1, want: '고등 1·2학년 방문과외', mutate: h => h.replace('<li class="is-visit">', '<li class="@@">').replace('<li class="is-online">', '<li class="is-visit">').replace('<li class="@@">', '<li class="is-online">') },
  { name: '고등 FAQ 고3 금액 삭제(화면)', file: 'grade/high.html', expect: 1, want: '고등 3학년', mutate: h => h.replace(/(<div class="faq-answer">주 2회·1회 60분·월 8회 기준으로 방문과외는 고등 1·2학년 월 [\d,]+원부터, )고등 3학년 월 [\d,]+원부터/, '$1') },
];
function rowAmt(h, cls) { const row = (h.match(new RegExp(`<tr class="${cls}">[\\s\\S]*?<\\/tr>`)) || [])[0] || ''; return (row.match(/<b>([\d,]+)<\/b>/) || [])[1]; }
let bad = 0;
for (const c of cases) {
  if (c.mutate) { const before = fs.readFileSync(path.join(ROOT, c.file || 'tutoring/index.html'), 'utf8'); const after = c.mutate(before); if (after === before) { console.log(`✗ ${c.name}: 사본을 바꾸지 못함(테스트 대상 문구를 찾지 못함)`); bad++; continue; } }
  const r = run(makeRoot(c.mutate, c.file));
  const ok = r.status === c.expect && (!c.want || r.stdout.includes(c.want));
  console.log(`${ok ? '✓' : '✗'} ${c.name}: 종료 코드 ${r.status} (기대 ${c.expect})`);
  if (!ok) { bad++; console.log(r.stdout.split('\n').map(l => '    ' + l).join('\n')); }
}
console.log(bad ? `자체 점검 실패 ${bad}건` : `자체 점검 통과 ${cases.length}/${cases.length}`);
process.exit(bad ? 1 : 0);
