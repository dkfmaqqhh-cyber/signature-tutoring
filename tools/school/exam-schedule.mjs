// [810차] 학교별 시험 일정 구역 생성기 — 데이터(tools/school/exams/*.json)와 화면을 분리합니다.
// 실행(저장소 루트): node tools/school/exam-schedule.mjs tools/school/exams/seoul-gangnam-2026.json [--check]
// - 데이터의 targets 페이지에 '시험 일정'·'수학 내신 준비' 두 구역을 표시 사이(EXAM-SCHEDULE:START~END)에 다시 씁니다.
// - 같은 페이지 #schools 의 중·고 목록은 데이터 schoolList 에서 '일정이 없는 학교'만 다시 그립니다(학교 이름 중복 방지).
// - 날짜를 추정하지 않습니다. 데이터에 없는 칸은 '자료 없음'으로 둡니다.
// - --check: 파일을 쓰지 않고 현재 페이지와 생성 결과가 같은지만 확인합니다.
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
const CHECK = process.argv.includes('--check');
if (!file) { console.error('데이터 파일 경로가 필요합니다.'); process.exit(1); }
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const TERMS = [['s1mid', '1학기 중간'], ['s1fin', '1학기 기말'], ['s2mid', '2학기 중간'], ['s2fin', '2학기 기말']];
const LEVELS = [['middle', '중학교'], ['high', '고등학교']];
const SHOW = 6; // 학교급마다 처음 보이는 학교 수(나머지는 더보기)
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = d => { const [, m, day] = d.split('-'); return `${+m}.${+day}`; };
const kday = d => { const [y, m, day] = d.split('-'); return `${y}년 ${+m}월 ${+day}일`; };
const gtxt = g => g ? g.join('·') + '학년' : '';

// 데이터 검사: 학년도·날짜 순서·중복 학교·목록 포함 여부
const fail = [];
const names = new Set();
for (const s of D.schools) {
  if (names.has(s.name)) fail.push('중복 학교 ' + s.name); names.add(s.name);
  if (!LEVELS.some(([k]) => k === s.level)) fail.push('학교급 ' + s.name);
  if (!D.schoolList[s.level].some(x => x.name === s.name)) fail.push('기존 목록에 없는 학교 ' + s.name);
  for (const [k] of TERMS) for (const p of s.exams[k] || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.from) || !/^\d{4}-\d{2}-\d{2}$/.test(p.to) || p.from > p.to) fail.push('날짜 ' + s.name + ' ' + k);
    // 학년도: 1학기·2학기 지필은 학년도 해의 3월~이듬해 2월 사이
    if (p.from < `${D.schoolYear}-03-01` || p.to > `${D.schoolYear + 1}-02-28`) fail.push('학년도 밖 날짜 ' + s.name + ' ' + k);
  }
}
if (!D.source?.label || !D.checkedAt || !D.schoolYear) fail.push('출처·확인일·학년도 누락');
if (fail.length) { console.error('데이터 검사 실패:\n' + fail.join('\n')); process.exit(1); }

function cell(list) {
  if (!list || !list.length) return '<span class="es-none">자료 없음</span>';
  return list.map(p => `<span class="es-p"><time datetime="${p.from}">${md(p.from)}</time>${p.to !== p.from ? `~<time datetime="${p.to}">${md(p.to)}</time>` : ''}${p.grades ? ` <span class="es-gr">${gtxt(p.grades)}</span>` : ''}</span>`).join('');
}
function schoolName(s, prefix) {
  const item = D.schoolList[s.level].find(x => x.name === s.name);
  return item?.href ? `<a href="${esc(item.href)}">${esc(s.name)}</a>` : esc(s.name);
}
// 학교급별 시험 구간 요약(같은 학기 1·2학년 또는 학년 구분 없는 일정의 가장 이른 날~가장 늦은 날) — 데이터에서 계산만 함
function span(level, key, pick) {
  const ps = D.schools.filter(s => s.level === level).flatMap(s => s.exams[key] || []).filter(pick);
  if (!ps.length) return null;
  return [ps.map(p => p.from).sort()[0], ps.map(p => p.to).sort().slice(-1)[0], new Set(D.schools.filter(s => s.level === level && (s.exams[key] || []).some(pick)).map(s => s.name)).size];
}
const R = D.region, Y = D.schoolYear, past = D.status === 'past';
let PRE = ''; // 대상 페이지 기준 상대 경로 접두어
const yearBadge = past ? `${Y}학년도 · 지난 시험 참고` : `${Y}학년도 · 학교 확정 일정`;

function scheduleSection() {
  const panels = LEVELS.map(([lv, label], i) => {
    const ss = D.schools.filter(s => s.level === lv);
    if (!ss.length) return '';
    const rows = ss.map((s, k) => `            <tr${k >= SHOW ? ' data-es-more' : ''}>
              <th scope="row">${schoolName(s)}</th>
${TERMS.map(([key, t]) => `              <td data-label="${t}">${cell(s.exams[key])}</td>`).join('\n')}
            </tr>`).join('\n');
    return `      <div class="es-panel" id="es-${lv}" role="tabpanel" aria-labelledby="es-tab-${lv}" data-es-level="${lv}">
        <h3 class="es-level">${label} <span>${ss.length}곳</span></h3>
        <div class="es-table-wrap">
          <table class="es-table">
            <caption class="es-sr">${esc(R.name)} ${label} ${Y}학년도 지필고사 기간</caption>
            <thead><tr><th scope="col">학교</th>${TERMS.map(([, t]) => `<th scope="col">${t}</th>`).join('')}</tr></thead>
            <tbody>
${rows}
            </tbody>
          </table>
        </div>
      </div>`;
  }).filter(Boolean).join('\n');
  const tabs = LEVELS.filter(([lv]) => D.schools.some(s => s.level === lv)).map(([lv, label], i) => `<button type="button" class="es-tab" role="tab" id="es-tab-${lv}" aria-controls="es-${lv}" aria-selected="${i === 0}">${label}</button>`).join('');
  return `<section class="page-section mt-bg-white es-sec" id="exam-schedule" aria-labelledby="esTitle" data-es-data="${esc(path.basename(file))}">
  <div class="container">
    <div class="section-head center">
      <h2 id="esTitle">${esc(R.name)} 중학교·고등학교 시험 일정</h2>
      <p class="es-count"><span class="es-badge">${yearBadge}</span> ${LEVELS.filter(([lv]) => D.schools.some(s => s.level === lv)).map(([lv, label]) => `${label} ${D.schools.filter(s => s.level === lv).length}곳`).join(' · ')}</p>
    </div>
    <div class="es-box">
      <button type="button" class="es-toggle" aria-expanded="false" aria-controls="es-body" hidden><span class="es-toggle-t">${Y}학년도 시험 일정 확인하기</span> <span class="es-toggle-i" aria-hidden="true">∨</span></button>
      <div class="es-body" id="es-body">
${past ? `        <p class="es-status">${Y + 1}학년도 일정은 학교가 확정·공개하면 반영하며, 확정 전 날짜는 싣지 않습니다.</p>\n` : ''}        <div class="es-tabs" role="tablist" aria-label="학교급 선택" hidden>${tabs}</div>
${panels}
        <p class="es-source">자료 출처 — ${esc(D.source.label)} (${esc(D.source.basis)})<br>지난 시험 일정 참고용이며 정확한 일정은 해당 학교 공지사항을 확인해 주세요.</p>
        <p class="es-fit">정규 과외수업을 진행하는 학생에게는 스쿨핏 학교별 내신 리포트로 시험 범위·수행평가 채점 기준·학기 일정을 정리해 드립니다. <a href="${PRE}tutoring/#schoolfit">스쿨핏 리포트 구성 보기</a></p>
        <button type="button" class="es-close" aria-controls="es-body" hidden>시험 일정 접기 <span aria-hidden="true">∧</span></button>
      </div>
    </div>
  </div>
</section>`;
}

function prepSection() {
  const all = p => !p.grades || p.grades.includes(1) || p.grades.includes(2);
  const m = span('middle', 's2fin', all), h12 = span('high', 's2fin', all), h3 = span('high', 's2fin', p => p.grades && p.grades.includes(3));
  const facts = [];
  if (m) facts.push(`중학교 ${md(m[0])}~${md(m[1])}`);
  if (h12) facts.push(`고1·2 ${md(h12[0])}~${md(h12[1])}`);
  if (h3) facts.push(`고3 ${md(h3[0])}~${md(h3[1])}`);
  const lead = facts.length ? `${Y}학년도 2학기 기말고사는 ${facts.join(', ')}였습니다. 학교 시험 첫날에서 거꾸로 4주를 잡습니다.` : '다니는 학교 시험 첫날에서 거꾸로 4주를 잡습니다.';
  const reading = (D.reading || []).length ? `\n        <p class="es-more-read">관련 학습정보: ${D.reading.map(r => `<a href="${PRE}info/${esc(r.slug)}.html">${esc(r.label)}</a>`).join(' · ')}</p>` : '';
  return `<section class="page-section mt-bg-white es-prep" id="naesin-prep" aria-labelledby="npTitle">
  <div class="container">
    <div class="section-head center">
      <h2 id="npTitle">${esc(R.name)} 중학생·고등학생 수학 내신 준비 방법</h2>
      <p>${lead}</p>
    </div>
    <ol class="es-steps">
      <li><strong>시험 4주 전</strong><span>시험 범위를 교과서 단원과 맞춰 적고, 개념을 정의·공식의 뜻부터 다시 봅니다.</span></li>
      <li><strong>시험 3주 전</strong><span>교과서 예제와 학교 학습지를 풀고, 틀린 이유를 한 줄씩 적어 오답 목록을 만듭니다.</span></li>
      <li><strong>시험 2주 전</strong><span>풀이를 식과 문장으로 끝까지 쓰는 서술형 연습을 하고, 학습지를 다시 풉니다.</span></li>
      <li><strong>시험 1주 전</strong><span>새 문제집 대신 오답 목록과 학습지를 다시 보고, 시간을 재며 범위 전체를 풉니다.</span></li>
    </ol>
    <div class="es-tips">
      <details class="es-tip">
        <summary><h3>기초 보완·서술형 준비와 관련 학습정보</h3></summary>
        <h4>기초 개념이 흔들리는 학생이라면</h4>
        <ul>
          <li>지금 단원에 필요한 앞 학년 개념(예: 분수 계산, 일차방정식, 인수분해)이 비어 있는지 먼저 확인합니다.</li>
          <li>오답을 개념 부족·계산 실수·문제 이해 세 가지로 나누면, 남은 기간에 무엇부터 할지 정하기 쉽습니다.</li>
          <li>모든 문제를 넓게 풀기보다 교과서 기본 문제를 막힘없이 푸는 것을 먼저 목표로 둡니다.</li>
        </ul>
        <h4>교과서·학교 학습지·서술형</h4>
        <ul>
          <li>학교 시험은 수업에서 다룬 교과서와 학습지를 기준으로 준비하는 것이 기본입니다.</li>
          <li>서술형은 답만 맞히는 것이 아니라 풀이 과정과 조건을 빠짐없이 쓰는지가 중요합니다.</li>
          <li>학교별 출제 범위와 서술형 비중은 학교 공지와 평가계획으로 확인합니다.</li>
        </ul>${reading}
      </details>
    </div>
  </div>
</section>`;
}

function schoolLists(html) {
  // #schools 의 중학교·고등학교 목록을 '일정 표에 없는 학교'로 다시 그림 (초등학교는 그대로)
  const withData = new Set(D.schools.map(s => s.name));
  for (const [lv, label] of LEVELS) {
    const re = new RegExp(`(<details class="mt-school">\\s*<summary><h3>)(?:${label}|그 밖의 ${label})(</h3>[\\s\\S]*?</summary>\\s*<ul class="ar-topic-list">)[\\s\\S]*?(\\s*</ul>)`);
    if (!re.test(html)) throw new Error('#schools ' + label + ' 목록을 찾지 못했습니다.');
    const items = D.schoolList[lv].filter(x => !withData.has(x.name)).map(x => x.href ? `          <li><a class="ar-topic is-school-link" href="${esc(x.href)}">${esc(x.name)}</a></li>` : `          <li><span class="ar-topic">${esc(x.name)}</span></li>`).join('\n');
    const has = D.schools.some(s => s.level === lv);
    html = html.replace(re, (m0, a, b, c) => a + (has ? `그 밖의 ${label}` : label) + b + '\n' + items + c);
  }
  return html;
}

let changed = 0;
for (const t of D.targets) {
  const p = path.resolve(t); let html = fs.readFileSync(p, 'utf8'); const before = html;
  const nl = html.includes('\r\n') ? '\r\n' : '\n';
  PRE = '../'.repeat(t.split('/').length - 1);
  const block = `<!-- EXAM-SCHEDULE:START ${path.basename(file)} (tools/school/exam-schedule.mjs 생성 · 직접 수정 금지) -->\n${scheduleSection()}\n\n${prepSection()}\n<!-- EXAM-SCHEDULE:END -->\n\n`.replace(/\r?\n/g, nl);
  if (html.includes('<!-- EXAM-SCHEDULE:START')) html = html.replace(/<!-- EXAM-SCHEDULE:START[\s\S]*?<!-- EXAM-SCHEDULE:END -->\r?\n\r?\n/, () => block);
  else { const at = html.indexOf('<section class="page-section mt-bg-blue" id="schools"'); if (at < 0) throw new Error('#schools 위치 없음 ' + t); html = html.slice(0, at) + block + html.slice(at); }
  html = schoolLists(html);
  const depth = t.split('/').length - 1, pre = '../'.repeat(depth);
  const css = `<link rel="stylesheet" href="${pre}css/exam-schedule.css?v=810">`, js = `<script src="${pre}js/exam-schedule.js?v=810" defer></script>`;
  if (!html.includes('css/exam-schedule.css')) html = html.replace(/(<link rel="stylesheet" href="[^"]*css\/style\.css[^"]*">)/, `$1${nl}${css}`);
  if (!html.includes('js/exam-schedule.js')) html = html.replace(/(<script src="[^"]*js\/script\.js[^"]*"><\/script>)/, `$1${nl}${js}`);
  if (!html.includes('css/exam-schedule.css') || !html.includes('js/exam-schedule.js')) throw new Error('CSS·JS 연결 위치 없음 ' + t);
  if (html !== before) { changed++; if (!CHECK) fs.writeFileSync(p, html); }
  console.log(`${t}: ${html === before ? '변경 없음' : CHECK ? '생성 결과와 다름' : '갱신'} · 학교 ${D.schools.length}곳`);
}
if (CHECK && changed) process.exit(2);
