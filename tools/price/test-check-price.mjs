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
const FILES = ['tutoring/index.html', 'area/ulsan/nam/math/index.html'];
const Q = '초등학생·중학생·고등학생 과외비용은 어떻게 달라지나요?';

function makeRoot(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-test-'));
  for (const f of FILES) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), to); }
  if (mutate) { const p = path.join(dir, 'tutoring/index.html'); fs.writeFileSync(p, mutate(fs.readFileSync(p, 'utf8'))); }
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
];
let bad = 0;
for (const c of cases) {
  if (c.mutate) { const before = tutoring; const after = c.mutate(before); if (after === before) { console.log(`✗ ${c.name}: 사본을 바꾸지 못함(테스트 대상 문구를 찾지 못함)`); bad++; continue; } }
  const r = run(makeRoot(c.mutate));
  const ok = r.status === c.expect && (!c.want || r.stdout.includes(c.want));
  console.log(`${ok ? '✓' : '✗'} ${c.name}: 종료 코드 ${r.status} (기대 ${c.expect})`);
  if (!ok) { bad++; console.log(r.stdout.split('\n').map(l => '    ' + l).join('\n')); }
}
console.log(bad ? `자체 점검 실패 ${bad}건` : `자체 점검 통과 ${cases.length}/${cases.length}`);
process.exit(bad ? 1 : 0);
