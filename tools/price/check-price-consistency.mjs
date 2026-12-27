#!/usr/bin/env node
// [452차 → 814차 전국 확대] 교과 과외 공개 수업료 일치 점검 — 읽기 전용(사이트 파일을 고치지 않음)
//   node tools/price/check-price-consistency.mjs [--root 폴더]
// 원본 = tools/price/prices.json (금액은 이 코드에 적지 않음). 대상 = 지역 페이지 전체(area/**) + 학년 페이지 3쪽(grade/*.html)
//   · 검정고시·코딩 폴더 제외 · 808차 실험 6쪽(prices.json deferred808)은 '보류'로 현재 상태만 따로 보고(실패로 세지 않음)
// 페이지마다 확인:
//   1) 수업료 카드(FEE-BLOCK)가 정확히 1개, 카드 금액·학년이 원본과 같음(학년 페이지는 그 학년만)
//   2) 교과 금액 뒤 '원부터' 없음 · 고3·성인 공개 금액(원본에 없는 교과 금액) 없음
//   3) '화상과외 수업료…상담'·'시작 수업료/시작 금액'·'최종 금액은 상담' 같은 예전 문구 없음
//   4) FAQPage JSON-LD가 파싱되고, 수업료 관련 질문·답변이 화면 FAQ와 글자까지 같음
//   5) #fee 링크 대상 1개 · 카드 상담 버튼의 과목 자동 선택 값이 페이지 과목과 같음
// 불일치가 있으면 '✗ 파일 — 내용'을 출력하고 종료 코드 1
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ai = process.argv.indexOf('--root');
const ROOT = ai > 0 ? path.resolve(process.argv[ai + 1]) : path.resolve(here, '../..');
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/price/prices.json'), 'utf8'));
const w = n => n.toLocaleString('en-US');
const ALLOWED = new Set(P.grades.flatMap(g => [w(g.visit), w(g.online)]));
const SUBJ = { math: '수학', english: '영어', korean: '국어', science: '과학', social: '사회·한국사' };
const GRADE = { elementary: [P.grades[0]], middle: [P.grades[1]], high: [P.grades[2]] };
const DEFER = new Set(P.deferred808.pages);

function targets() {
  const out = [];
  const walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const r = d + '/' + e.name; if (e.isDirectory()) walk(r); else if (e.name === 'index.html') out.push(r); } };
  if (fs.existsSync(path.join(ROOT, 'area'))) walk('area');
  out.push('grade/elementary.html', 'grade/middle.html', 'grade/high.html', 'index.html', 'tutoring/index.html'); // [815차] 메인·/tutoring/ 수업료 표·FAQ 포함
  return out.filter(r => r !== 'area/index.html' && !/(^|\/)(coding|ged)\//.test(r) && !DEFER.has(r) && fs.existsSync(path.join(ROOT, r))); // /area/ 전국 대문은 교과 수업료 표시 없음
}
function expectOf(r) {
  let m;
  if ((m = r.match(/^area\/[^/]+\/[^/]+\/(elementary|middle|high)\/([a-z]+)\/index\.html$/))) return { grades: GRADE[m[1]], chip: SUBJ[m[2]] };
  if ((m = r.match(/^area\/[^/]+\/[^/]+\/(elementary|middle|high)\/index\.html$/))) return { grades: GRADE[m[1]] };
  if ((m = r.match(/^grade\/(elementary|middle|high)\.html$/))) return { grades: GRADE[m[1]] };
  if ((m = r.match(/^area\/[^/]+\/(?:[^/]+\/)?(math|english|korean|science|social)\/index\.html$/))) return { grades: P.grades, chip: SUBJ[m[1]] };
  return { grades: P.grades };
}
const norm = s => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const PRICE_Q = /수업료|비용|과외비|금액/;

const fails = [];
let pass = 0, faqChecked = 0, ldParsed = 0;
const list = targets();
for (const r of list) {
  const html = fs.readFileSync(path.join(ROOT, r), 'utf8');
  const bad = m => fails.push(`✗ ${r} — ${m}`);
  const before = fails.length;
  const exp = expectOf(r);
  const isMain = r === 'index.html' || r === 'tutoring/index.html';
  if (isMain) {
    // [815차] 메인·/tutoring/ 수업료 표: 초·중·고1·2 칸 = 원본 금액+'원', 고3·성인 칸 = '상담 후 안내', 두 페이지 표가 같음
    const tb = (html.match(/<table class="tu-ptable">[\s\S]*?<\/table>/) || [])[0];
    if (!tb) bad('수업료 표 없음');
    else {
      for (const [cls, key] of [['is-visit', 'visit'], ['is-online', 'online']]) {
        const tr = (tb.match(new RegExp('<tr class="' + cls + '">([\\s\\S]*?)</tr>')) || [])[1] || '';
        const cells = [...tr.matchAll(/<td[^>]*data-label="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g)].map(m => [m[1], norm(m[2])]);
        const want = [...P.grades.map(g => [g.label === '고등 1·2학년' ? '고등 1·2학년' : g.label, '월' + w(g[key]) + '원']), ['고등 3학년·성인', '상담 후 안내']];
        const got = cells.map(([l, v]) => [l, v.replace(/\s/g, '')]);
        if (JSON.stringify(got) !== JSON.stringify(want.map(([l, v]) => [l, v.replace(/\s/g, '')]))) bad(cls + ' 표 칸 ' + JSON.stringify(got) + ' ≠ ' + JSON.stringify(want));
      }
      const other = fs.readFileSync(path.join(ROOT, r === 'index.html' ? 'tutoring/index.html' : 'index.html'), 'utf8').match(/<table class="tu-ptable">[\s\S]*?<\/table>/);
      if (other && norm(other[0]) !== norm(tb)) bad('메인과 /tutoring/ 수업료 표가 서로 다름');
    }
  }
  // 1) 카드
  const blocks = html.match(/<!-- FEE-BLOCK:START[\s\S]*?<!-- FEE-BLOCK:END -->/g) || [];
  if (isMain) { /* 메인·/tutoring/은 카드 대신 기존 표 */ } else if (blocks.length !== 1) bad(`수업료 카드 ${blocks.length}개(1개여야 함)`);
  else {
    const b = blocks[0];
    const got = [...b.matchAll(/<article class="fee-card">\s*<h3>([^<]+)<\/h3>[\s\S]*?방문과외<\/span><strong class="fee-v"><span class="fee-m">월<\/span>([\d,]+)[\s\S]*?화상과외<\/span><strong class="fee-v"><span class="fee-m">월<\/span>([\d,]+)/g)].map(m => `${m[1]}:${m[2]}:${m[3]}`);
    const want = exp.grades.map(g => `${g.label}:${w(g.visit)}:${w(g.online)}`);
    if (JSON.stringify(got) !== JSON.stringify(want)) bad(`카드 금액 ${got.join(' / ') || '없음'} ≠ 원본 ${want.join(' / ')}`);
    if (!b.includes(P.basis.label)) bad('카드 기준 문구 없음');
    if (!b.includes(P.consultNote)) bad('카드 상담 안내 문구 없음');
    const chip = (b.match(/class="fee-btn"[^>]*data-consult-subject="([^"]+)"/) || [])[1];
    if ((exp.chip || undefined) !== chip) bad(`상담 버튼 과목 자동 선택 '${chip || '없음'}' ≠ '${exp.chip || '없음'}'`);
    if (!/id="fee"/.test(b)) bad('카드 구역 id="fee" 없음');
  }
  if (!isMain && (html.match(/\sid="fee"/g) || []).length !== 1) bad('id="fee"가 1개가 아님');
  // 2) 금액 표현(화면 + JSON-LD 전체)
  const text = html.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ').replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/g, ' ');
  for (const m of text.matchAll(/(\d{1,3}(?:,\d{3})+)(?:\s|<[^>]+>)*원(?:\s|<[^>]+>)*부터/g)) bad(`'${m[1]}원부터' 남음`);
  for (const m of text.matchAll(/\b(\d{3},\d{3})\s*(?:<[^>]+>\s*)*원/g)) if (!ALLOWED.has(m[1])) bad(`원본에 없는 교과 금액 ${m[1]}원(고3·성인 등)`);
  // 3) 예전 문구
  for (const re of [/화상과외 수업료[^.<"]{0,30}상담/, /시작 수업료|시작 금액/, /최종 (?:금액|수업료)[^.<"]{0,40}상담/, /얼마부터/, /(?:비용|수업료|과외비)[은는] [^.<"]{0,30}학년(?:과|,) 과목/, /과목별 (?:과외비용|수업료)|과목에 따라 (?:수업료|과외비|과외비용|비용)[이가도]? (?:달라집니다|다릅니다)/, /<li>학년 및 수업 방식<\/li>/]) { /* [817차] 과목에 따라 수업료가 달라진다는 문구·816 중복 항목 */ const m = text.match(re); if (m) bad(`예전 문구 '${m[0].slice(0, 30)}'`); }
  // 4) FAQ JSON-LD ↔ 화면
  const bodyText = norm(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' '));
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); ldParsed++; } catch (e) { bad('JSON-LD 파싱 오류'); continue; }
    const items = [].concat(j).flatMap(x => x['@graph'] || [x]).filter(x => x['@type'] === 'FAQPage').flatMap(x => x.mainEntity || []);
    for (const q of items) {
      const a = q.acceptedAnswer && q.acceptedAnswer.text;
      if (!PRICE_Q.test(q.name + a)) continue;
      faqChecked++;
      if (!bodyText.includes(norm(q.name))) bad(`FAQ 질문이 화면에 없음 '${q.name.slice(0, 30)}'`);
      if (!bodyText.includes(norm(a))) bad(`FAQ 답변이 화면과 다름 '${q.name.slice(0, 30)}'`);
    }
  }
  if (fails.length === before) pass++;
}
// 808 보류 페이지 현재 상태(실패로 세지 않음)
const deferred = [...DEFER].filter(f => fs.existsSync(path.join(ROOT, f))).map(f => {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const notes = [];
  if (/\d,\d{3}\s*(?:<[^>]+>\s*)*원\s*부터/.test(t)) notes.push('원부터');
  const extra = [...new Set([...t.matchAll(/\b(\d{3},\d{3})\s*(?:<[^>]+>\s*)*원/g)].map(m => m[1]).filter(a => /^3[27]\d,000$/.test(a) && !ALLOWED.has(a)))];
  if (extra.length) notes.push('고3 금액 ' + extra.join('·'));
  return notes.length ? `${f}(${notes.join(', ')})` : null;
}).filter(Boolean);
fails.slice(0, 60).forEach(f => console.log(f));
if (fails.length > 60) console.log(`… 외 ${fails.length - 60}건`);
console.log(`원본 tools/price/prices.json: ${P.grades.map(g => `${g.label} 방문 ${w(g.visit)} · 화상 ${w(g.online)}`).join(' / ')} · ${P.basis.label}`);
console.log(`가격 일치: 대상 ${pass}/${list.length}쪽 통과 · 수업료 FAQ ${faqChecked}개(화면=JSON-LD) · JSON-LD ${ldParsed}개 파싱`);
console.log(`808차 보류(2027-01-24 이후 반영): ${deferred.length ? deferred.join(' · ') : '해당 없음'}`);
process.exit(fails.length ? 1 : 0);
