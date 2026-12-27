#!/usr/bin/env node
// [719차 → 814차] check-price-consistency.mjs 자체 점검 — 읽기 전용(사이트 파일을 고치지 않음)
//   node tools/price/test-check-price.mjs
// 원본(prices.json)과 대표 대상 페이지를 OS 임시 폴더에 복사한 뒤 (1) 그대로 통과하는지, (2) 일부러 틀리게 바꾼 사본을 검출하는지 확인합니다.
// 금액은 이 파일에 적지 않고 prices.json에서 읽습니다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(here, '../..');
const CHECK = path.join(here, 'check-price-consistency.mjs');
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/price/prices.json'), 'utf8'));
const w = n => n.toLocaleString('en-US');
const E = w(P.grades[0].visit), Eo = w(P.grades[0].online);
const T = { gu: 'area/seoul/gangnam/math/index.html', grade: 'area/busan/buk/middle/index.html', hub: 'area/busan/math/index.html', page: 'grade/high.html' };
const FILES = ['tools/price/prices.json', ...Object.values(T), 'index.html', 'tutoring/index.html'];

function makeRoot(file, mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-test-'));
  for (const f of FILES) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); }
  if (mutate) { const p = path.join(dir, file); fs.writeFileSync(p, mutate(fs.readFileSync(p, 'utf8'))); }
  return dir;
}
function run(dir) { const r = spawnSync(process.execPath, [CHECK, '--root', dir], { encoding: 'utf8' }); fs.rmSync(dir, { recursive: true, force: true }); return r; }
const ldOnly = (h, from, to) => h.replace(/(<script type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (m, a, b, c) => a + b.split(from).join(to) + c);

const cases = [
  { name: '정상 사본', expect: 0 },
  { name: '카드 금액 변경', file: T.gu, want: '카드 금액', mutate: h => h.replace(`<span class="fee-m">월</span>${E}<`, `<span class="fee-m">월</span>${E.replace(/^\d/, d => (+d % 9) + 1)}<`) },
  { name: "'원부터' 다시 넣음", file: T.hub, want: '원부터', mutate: h => h.replace(`${E}<span class="fee-u">원</span>`, `${E}<span class="fee-u">원부터</span>`) },
  { name: '고3 금액 노출', file: T.page, want: '원본에 없는 교과 금액', mutate: h => h.replace('</main>', '<p>고3 월 376,000원</p></main>') },
  { name: 'JSON-LD FAQ만 금액 변경', file: T.grade, want: 'FAQ 답변이 화면과 다름', mutate: h => ldOnly(h, `화상 월 ${w(P.grades[1].online)}원`, '화상 월 999,000원') },
  { name: '예전 문구 복원', file: T.gu, want: '예전 문구', mutate: h => h.replace('</main>', '<p>화상과외 수업료와 최종 금액은 상담에서 안내드립니다.</p></main>') },
  { name: '카드 2개(중복)', file: T.grade, want: '카드 2개', mutate: h => { const b = h.match(/<!-- FEE-BLOCK:START[\s\S]*?<!-- FEE-BLOCK:END -->/)[0]; return h.replace('</main>', b.replace('id="fee"', 'id="fee2"') + '</main>'); } },
  { name: '메인 표 고3 칸에 금액 복원', file: 'index.html', want: 'is-visit 표 칸', mutate: h => h.replace('<td data-label="고등 3학년·성인"><span class="tu-ptable-price"><span class="tu-ptable-u">상담 후 안내</span></span></td>', '<td data-label="고등 3학년·성인"><span class="tu-ptable-price"><span class="tu-ptable-m">월</span><b>376,000</b><span class="tu-ptable-u">원</span></span></td>') },
  { name: '/tutoring/ 표에 원부터 복원', file: 'tutoring/index.html', want: '원부터', mutate: h => h.replace('<span class="tu-ptable-u">원</span>', '<span class="tu-ptable-u">원부터</span>') },
  { name: "'학년과 과목' 비용 문구 복원", file: T.gu, want: '예전 문구', mutate: h => h.split(P.factor).join('학년과 과목, 수업 방식(방문·화상), 주당 수업 횟수와 1회 수업 시간에 따라 달라집니다.') },
  { name: '상담 과목 자동 선택 값 틀림', file: T.gu, want: '과목 자동 선택', mutate: h => h.replace('data-consult-subject="수학"', 'data-consult-subject="영어"') }
];
let ok = 0;
for (const c of cases) {
  const r = run(makeRoot(c.file, c.mutate));
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = c.expect === 0 ? r.status === 0 : r.status === 1 && out.includes(c.want);
  console.log(`${pass ? '✓' : '✗'} ${c.name} (종료 코드 ${r.status})${pass ? '' : '\n' + out.slice(0, 600)}`);
  if (pass) ok++;
}
console.log(`자체 점검 ${ok}/${cases.length}`);
process.exit(ok === cases.length ? 0 : 1);
