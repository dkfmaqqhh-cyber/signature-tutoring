#!/usr/bin/env node
// [452차] 공개 수업료(/tutoring/#price)와 지역 FAQ 비용 답변의 가격 일치 점검 — 읽기 전용 (README.md 참고)
//   node tools/price/check-price-consistency.mjs [--root 폴더]
// 원본 표에서 학년별 금액·단위·수업 기준을 읽어 TARGETS의 FAQ(화면 + FAQPage JSON-LD)와 비교합니다.
// 가격은 이 코드에 적지 않습니다. 불일치하면 파일·항목을 출력하고 종료 코드 1. 사이트 파일은 고치지 않습니다.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ai = process.argv.indexOf('--root');
const ROOT = ai > 0 ? path.resolve(process.argv[ai + 1]) : path.resolve(here, '../..');

const SOURCE = 'tutoring/index.html';
// [730차] 원본 #price 표를 그대로 옮긴 사본(홈 473차) — 방문·화상 행 금액·학년이 원본과 같아야 함
const COPIES = ['index.html'];
// [730차] 기본 초중고 화상과외 금액이 나오면 안 되는 전문수업 폴더(회화·코딩 — 각자 가격 정책)
//   검정고시(ged/)는 과목당 268,000·308,000원이 별도 정책으로 같은 숫자라 제외
const SPECIAL_DIRS = ['conversation', 'coding'];
// 공개 수업료를 문장으로 옮겨 적은 곳. 가격을 다른 페이지에 새로 적으면 여기에도 추가합니다.
//   visit: 방문 금액 필수(기본 true) · online: 화상 금액 필수(기본 false) · month: '월 N회' 필수(기본 true)
const TARGETS = [
  { file: 'area/ulsan/nam/math/index.html', question: '남구 수학과외 비용은 어떻게 정해지나요?' },
  // [719차] /tutoring/ #faq(717차) 학년별 과외비용 답변 — 화면은 <details><summary>·<div class="faq-answer"> 형식
  { file: 'tutoring/index.html', question: '초등학생·중학생·고등학생 과외비용은 어떻게 달라지나요?' },
  // [730차] 화상과외 수업료 공개 후 방문·화상 금액을 함께 적은 FAQ
  { file: 'tutoring/index.html', question: '방문과외와 화상과외는 수업 방식과 수업료가 어떻게 다른가요?', visit: false, online: true, month: false },
  { file: 'index.html', question: '과외비는 어떻게 정해지나요?', online: true, month: false },
  // [750차] 학년 페이지 수업료 FAQ — grades = 원본 표 칸 번호(그 학년 금액만 요구·허용), 방문 '고등 3학년·성인'은 '고등 3학년'으로 적음
  { file: 'grade/elementary.html', question: '초등학생 과외 비용은 얼마인가요?', online: true, grades: [0] },
  { file: 'grade/middle.html', question: '중학생 방문과외와 화상과외 비용은 어떻게 다른가요?', online: true, grades: [1] },
  { file: 'grade/high.html', question: '고등학생 과외 수업료는 고1·고2와 고3이 어떻게 다른가요?', online: true, grades: [2, 3] },
];
// [750차] 학년 페이지 기본 수업료 상자(.gfee … <!-- /gfee -->) — 그 학년 행만, 방문·화상 금액·'월'·'원부터'·수업 기준
const GRADE_FEES = [
  { file: 'grade/elementary.html', grades: [0] },
  { file: 'grade/middle.html', grades: [1] },
  { file: 'grade/high.html', grades: [2, 3] },
  // [759차] 시·도 수학·영어 허브 10쪽 — 초등·중등·고1·2·고3 네 행
  { file: 'area/seoul/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/seoul/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeonggi/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeonggi/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/incheon/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/incheon/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/busan/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/busan/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daegu/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daegu/english/index.html', grades: [0, 1, 2, 3] },
  // [760차] 나머지 11개 시·도 수학·영어 허브 22쪽
  { file: 'area/daejeon/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daejeon/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gwangju/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gwangju/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/ulsan/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/ulsan/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gangwon/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gangwon/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungbuk/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungbuk/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungnam/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungnam/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonbuk/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonbuk/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonnam/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonnam/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongbuk/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongbuk/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongnam/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongnam/english/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeju/math/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeju/english/index.html', grades: [0, 1, 2, 3] },
  // [761차] 16개 시·도 국어·과학·사회 허브 48쪽
  { file: 'area/seoul/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/seoul/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/seoul/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeonggi/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeonggi/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeonggi/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/incheon/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/incheon/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/incheon/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/busan/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/busan/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/busan/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daegu/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daegu/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daegu/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daejeon/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daejeon/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/daejeon/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gwangju/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gwangju/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gwangju/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/ulsan/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/ulsan/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/ulsan/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gangwon/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gangwon/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gangwon/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungbuk/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungbuk/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungbuk/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungnam/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungnam/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/chungnam/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonbuk/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonbuk/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonbuk/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonnam/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonnam/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeonnam/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongbuk/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongbuk/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongbuk/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongnam/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongnam/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/gyeongnam/social/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeju/korean/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeju/science/index.html', grades: [0, 1, 2, 3] },
  { file: 'area/jeju/social/index.html', grades: [0, 1, 2, 3] },
];

const errors = [];
const fail = (file, item, detail) => errors.push(`${file} — ${item}: ${detail}`);
const text = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const read = rel => { const p = path.join(ROOT, rel); if (!fs.existsSync(p)) { fail(rel, '파일', '없음'); return null; } return fs.readFileSync(p, 'utf8'); };

// ── 1. 원본 표 읽기 ──
// [730차] 행 하나(방문 is-visit / 화상 is-online)의 학년별 칸 — td에 class가 붙어도 읽음
function readRow(rel, sec, cls, name, head) {
  const row = (sec.match(new RegExp(`<tr class="${cls}">[\\s\\S]*?<\\/tr>`)) || [])[0];
  if (!row) { fail(rel, `#price ${name} 행`, '없음'); return null; }
  const cells = [...row.matchAll(/<td[^>]*?data-label="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g)].map(m => {
    const m2 = m[2].match(/<span class="tu-ptable-m">([^<]*)<\/span><b>([\d,]+)<\/b><span class="tu-ptable-u">([^<]*)<\/span>/);
    return { grade: m[1], unit: m2 && m2[1].trim(), amount: m2 && m2[2], suffix: m2 && m2[3].trim(), note: text(m[2].replace(/<span class="tu-ptable-price">[\s\S]*?<\/span><\/span>/, '')) };
  });
  if (!cells.length) fail(rel, `#price ${name} 금액 칸`, '읽지 못함');
  cells.forEach((c, i) => {
    if (!c.amount) fail(rel, `${name} ${c.grade} 칸`, '금액 형식을 읽지 못함');
    // 방문 = 머리글과 같은 이름 · 화상 = 머리글 앞부분('고등 3학년·성인' → '고등 3학년')까지 허용
    if (cls === 'is-visit' ? head[i] !== c.grade : !(head[i] || '').startsWith(c.grade)) fail(rel, `${name} ${c.grade} 칸`, `표 머리글(${head[i]})과 data-label 불일치`);
    // 화상 행이 머리글의 '성인'을 빼고 적었다면 그 칸에 '성인 … 상담' 안내가 있어야 함(고3 화상 금액을 성인에 적용한 것으로 읽히지 않게)
    if (cls === 'is-online' && /성인/.test(head[i] || '') && !/성인/.test(c.grade) && !/성인[^.]*상담/.test(c.note)) fail(rel, `${name} ${c.grade} 칸`, `머리글(${head[i]})의 성인 화상 수업료 안내('성인 … 상담')가 없음`);
    if (c.unit !== '월') fail(rel, `${name} ${c.grade} 단위`, `'월'이 아님 (${c.unit})`);
    if (c.suffix !== '원부터') fail(rel, `${name} ${c.grade} 조건`, `'원부터'가 아님 (${c.suffix})`);
  });
  const small = text((row.match(/<small>([\s\S]*?)<\/small>/) || [])[1] || '');
  return { cells, small };
}
function readTable(rel, html) {
  const sec = (html.match(/<section[^>]*id="price"[\s\S]*?<\/section>/) || [])[0];
  if (!sec) { fail(rel, '#price', '섹션 없음'); return null; }
  const head = [...sec.matchAll(/<th scope="col">([\s\S]*?)<\/th>/g)].map(m => text(m[1])).slice(1);
  const visit = readRow(rel, sec, 'is-visit', '방문과외', head);
  const online = readRow(rel, sec, 'is-online', '화상과외', head);
  return visit && online ? { sec, visit, online } : null;
}
const num = a => Number(String(a).replace(/,/g, ''));
function readSource() {
  const html = read(SOURCE); if (!html) return null;
  const t = readTable(SOURCE, html); if (!t) return null;
  const { sec, visit, online } = t;
  const guide = text((sec.match(/<div class="tu-price-guide">([\s\S]*?)<\/div>/) || [])[1] || '');
  const b = guide.match(/주\s*(\d+)회,\s*1회\s*(\d+)분,\s*월\s*(\d+)회 기준/);
  if (!b) { fail(SOURCE, '수업 기준', `'주 N회, 1회 N분, 월 N회 기준' 문장을 찾지 못함`); return null; }
  const basis = { perWeek: b[1], minutes: b[2], perMonth: b[3] };
  for (const [name, r] of [['방문과외', visit], ['화상과외', online]]) {
    const sb = r.small.match(/주\s*(\d+)회\s*·\s*1회\s*(\d+)분/);
    if (!sb || sb[1] !== basis.perWeek || sb[2] !== basis.minutes) fail(SOURCE, '수업 기준', `${name} 행 설명(${r.small})과 안내문(${guide.slice(0, 40)}…) 불일치`);
  }
  if (Number(basis.perWeek) * 4 !== Number(basis.perMonth)) fail(SOURCE, '수업 기준', `주 ${basis.perWeek}회와 월 ${basis.perMonth}회가 맞지 않음`);
  // [730차] 방문·화상 행이 서로 바뀌거나 같은 금액이 들어간 경우(화상 < 방문이어야 함)
  if (visit.cells.length !== online.cells.length) fail(SOURCE, '방문·화상 행', `칸 수가 다름 (${visit.cells.length}/${online.cells.length})`);
  online.cells.forEach((c, i) => { const v = visit.cells[i]; if (v && c.amount && v.amount && num(c.amount) >= num(v.amount)) fail(SOURCE, `${c.grade} 방문·화상`, `화상(${c.amount})이 방문(${v.amount})보다 작지 않음 — 행이 바뀌었는지 확인`); });
  return { cells: visit.cells, online: online.cells, basis };
}
// [730차] 원본 표 사본(홈)이 원본과 같은지
function checkCopy(rel, src) {
  const html = read(rel); if (!html) return;
  const t = readTable(rel, html); if (!t) return;
  for (const [name, a, b] of [['방문과외', t.visit.cells, src.cells], ['화상과외', t.online.cells, src.online]]) {
    const s1 = a.map(c => `${c.grade} ${c.amount}${c.suffix}`).join(' / '), s2 = b.map(c => `${c.grade} ${c.amount}${c.suffix}`).join(' / ');
    if (s1 !== s2) fail(rel, `#price ${name} 행`, `원본(${SOURCE})과 다름: ${s1}`);
  }
}
// [730차] 회화·코딩 페이지에 기본 화상과외 금액이 들어갔는지
function checkSpecial(src) {
  const amounts = src.online.map(c => c.amount + '원');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []);
  let n = 0;
  for (const dir of SPECIAL_DIRS) {
    const abs = path.join(ROOT, dir); if (!fs.existsSync(abs)) continue;
    for (const f of walk(abs)) { n++; const t = text(fs.readFileSync(f, 'utf8')); for (const a of amounts) if (t.includes(a)) fail(path.relative(ROOT, f).replace(/\\/g, '/'), '전문수업 가격', `기본 초중고 화상과외 금액 ${a}이 있음`); }
  }
  return n;
}

// ── 2. 대상 FAQ 비교 ──
function faqAnswers(rel, html, q) {
  const screen = [...html.matchAll(/<article class="rg-faq-item">\s*<h3>([\s\S]*?)<\/h3>(?:\s*<!--[\s\S]*?-->)?\s*<p>([\s\S]*?)<\/p>/g)]
    .filter(m => text(m[1]) === q).map(m => text(m[2]));
  // [719차] <details><summary>질문</summary><div class="faq-answer">답변</div></details> 형식(/tutoring/ 등)
  for (const m of html.matchAll(/<details[^>]*>\s*<summary>((?:(?!<\/summary>)[\s\S])*)<\/summary>\s*<div class="faq-answer">((?:(?!<\/details>)[\s\S])*?)<\/div>\s*<\/details>/g))
    if (text(m[1]) === q) screen.push(text(m[2]));
  const ld = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch (e) { fail(rel, 'JSON-LD', '파싱 실패 ' + e.message); continue; }
    for (const node of (j['@graph'] || [j])) if (node['@type'] === 'FAQPage') for (const x of node.mainEntity || []) if (x.name === q) ld.push(x.acceptedAnswer?.text || '');
  }
  return { screen, ld };
}
function checkAnswer(rel, where, ans, src, t) {
  const wantVisit = t.visit !== false, wantOnline = !!t.online;
  // [750차] grades가 있으면 그 학년 칸만 비교하고, 학년 이름의 '·성인'은 빼고 찾음(학년 페이지)
  const pick = cells => t.grades ? cells.filter((_, i) => t.grades.includes(i)) : cells;
  const label = c => t.grades ? c.grade.replace(/·성인$/, '') : c.grade;
  const amounts = new Set([...(wantVisit ? pick(src.cells) : []), ...(wantOnline ? pick(src.online) : [])].map(c => c.amount));
  const groups = [...(wantVisit ? [['방문', pick(src.cells)]] : []), ...(wantOnline ? [['화상', pick(src.online)]] : [])];
  for (const [kind, cells] of groups) for (const c of cells) {
    const want = `${label(c)} ${c.unit} ${c.amount}${c.suffix}`;
    const at = ans.indexOf(want);
    if (at < 0) {
      const near = (ans.match(new RegExp(label(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^.]{0,20}?원(?:부터)?')) || [])[0];
      fail(rel, `${where} ${kind} ${c.grade}`, `'${want}' 없음` + (near ? ` (현재: '${near}')` : ' (학년 표기 없음)'));
      continue;
    }
    // [730차] 방문·화상 혼동: 금액 바로 앞에서 마지막으로 나온 수업 방식이 그 금액의 방식이어야 함
    const before = ans.slice(0, at), lv = before.lastIndexOf('방문'), lo = before.lastIndexOf('화상');
    if (kind === '방문' && lo > lv) fail(rel, `${where} 방문 ${c.grade}`, `방문 금액 ${c.amount}원이 '화상' 설명 뒤에 있음`);
    if (kind === '화상' && lv > lo) fail(rel, `${where} 화상 ${c.grade}`, `화상 금액 ${c.amount}원이 '방문' 설명 뒤에 있음`);
  }
  for (const a of ans.match(/\d{1,3}(?:,\d{3})+원/g) || []) if (!amounts.has(a.replace('원', ''))) fail(rel, `${where} 금액`, `원본 표에 없는(또는 이 질문에서 쓰지 않는) 금액 ${a}`);
  // [730차] 성인에 기본 화상 금액을 적용한 문장
  for (const c of src.online) if (new RegExp(`성인[^.]{0,20}?${c.amount.replace(/,/g, ',')}원`).test(ans)) fail(rel, `${where} 성인`, `성인 문맥에 화상 금액 ${c.amount}원`);
  const { perWeek, minutes, perMonth } = src.basis;
  // 답변 안의 '주 N회'·'1회 N분'·'월 N회'가 모두 원본 값이어야 함(주·1회는 하나 이상 필수, 월 N회는 month가 false면 있을 때만 비교)
  for (const [unit, re, want, need] of [['주 ?회', /주\s*(\d+)회/g, perWeek, true], ['1회 ?분', /1회\s*(\d+)분/g, minutes, true], ['월 ?회', /월\s*(\d+)회/g, perMonth, t.month !== false]]) {
    const got = [...ans.matchAll(re)].map(m => m[1]);
    if ((need && !got.length) || got.some(n => n !== want)) fail(rel, `${where} 기준`, `${unit.replace('?', want)}이어야 함 (현재: ${got.map(n => unit.replace('?', n)).join(', ') || '없음'})`);
  }
}

// [750차] 학년 페이지 기본 수업료 상자: 행 이름 = 원본 화상 칸 학년 이름, 방문·화상 금액이 그 학년 원본과 같고 다른 금액 없음
function checkGradeFee(g, src) {
  const html = read(g.file); if (!html) return;
  const box = (html.match(/<div class="gfee"[\s\S]*?<!-- \/gfee -->/g) || []);
  if (box.length !== 1) { fail(g.file, '기본 수업료 상자(.gfee)', `${box.length}개`); return; }
  const rows = [...box[0].matchAll(/<div class="gfee-row">\s*<p class="gfee-grade">([\s\S]*?)<\/p>([\s\S]*?)<\/ul>/g)];
  if (rows.length !== g.grades.length) fail(g.file, '기본 수업료 행', `${rows.length}행 (원본 기준 ${g.grades.length}행)`);
  g.grades.forEach((idx, k) => {
    const r = rows[k]; if (!r) return;
    const want = src.online[idx].grade, visit = src.cells[idx], online = src.online[idx];
    if (text(r[1]) !== want) fail(g.file, `기본 수업료 ${k + 1}행 학년`, `'${text(r[1])}' (원본: '${want}')`);
    for (const [cls, name, c] of [['is-visit', '방문과외', visit], ['is-online', '화상과외', online]]) {
      const li = (r[2].match(new RegExp(`<li class="${cls}">([\\s\\S]*?)<\\/li>`)) || [])[1];
      if (!li) { fail(g.file, `${want} ${name}`, '칸 없음'); continue; }
      const t2 = text(li);
      if (!t2.startsWith(name)) fail(g.file, `${want} ${name}`, `수업 방식 이름이 다름 (${t2})`);
      if (!t2.includes(`${c.unit} ${c.amount}${c.suffix}`)) fail(g.file, `${want} ${name}`, `'${c.unit} ${c.amount}${c.suffix}' 없음 (현재: ${t2})`);
    }
  });
  const allowed = new Set(g.grades.flatMap(i => [src.cells[i].amount, src.online[i].amount]));
  for (const a of text(box[0]).match(/\d{1,3}(?:,\d{3})+원/g) || []) if (!allowed.has(a.replace('원', ''))) fail(g.file, '기본 수업료 금액', `이 학년 원본에 없는 금액 ${a}`);
  const { perWeek, minutes, perMonth } = src.basis;
  if (!text(box[0]).includes(`주 ${perWeek}회 · 1회 ${minutes}분 · 월 ${perMonth}회 기준`)) fail(g.file, '기본 수업료 기준', `'주 ${perWeek}회 · 1회 ${minutes}분 · 월 ${perMonth}회 기준' 없음`);
  if (!/href="(?:\.\.\/)+tutoring\/#price"/.test(box[0])) fail(g.file, '기본 수업료', '전체 수업료 안내(/tutoring/#price) 링크 없음');
}

const src = readSource();
let checked = 0, specialFiles = 0;
if (src) {
  for (const g of GRADE_FEES) checkGradeFee(g, src);
  for (const c of COPIES) checkCopy(c, src);
  specialFiles = checkSpecial(src);
  for (const t of TARGETS) {
    const html = read(t.file); if (!html) continue;
    const { screen, ld } = faqAnswers(t.file, html, t.question);
    if (screen.length !== 1) fail(t.file, '화면 FAQ', `질문 '${t.question}' ${screen.length}개`);
    if (ld.length !== 1) fail(t.file, 'FAQ JSON-LD', `질문 '${t.question}' ${ld.length}개`);
    if (screen[0] !== undefined && ld[0] !== undefined && screen[0] !== ld[0]) fail(t.file, '화면·JSON-LD', '답변 문구가 서로 다름');
    if (screen[0] !== undefined) checkAnswer(t.file, '화면 답변', screen[0], src, t);
    if (ld[0] !== undefined) checkAnswer(t.file, 'JSON-LD 답변', ld[0], src, t);
    checked++;
  }
}
if (src) {
  console.log(`원본 ${SOURCE} 방문: ${src.cells.map(c => `${c.grade} ${c.unit} ${c.amount}${c.suffix}`).join(' / ')} · 주 ${src.basis.perWeek}회·1회 ${src.basis.minutes}분·월 ${src.basis.perMonth}회`);
  console.log(`원본 ${SOURCE} 화상: ${src.online.map(c => `${c.grade} ${c.unit} ${c.amount}${c.suffix}`).join(' / ')}`);
  console.log(`사본 ${COPIES.join(', ')} · 전문수업 페이지 ${specialFiles}개(${SPECIAL_DIRS.join('·')}) 확인`);
}
if (errors.length) { console.log(`불일치 ${errors.length}건:`); errors.forEach(e => console.log('  ✗ ' + e)); process.exit(1); }
console.log(`가격 일치: 대상 ${checked}/${TARGETS.length}개 통과 · 학년 페이지 기본 수업료 ${GRADE_FEES.length}개 통과`);
