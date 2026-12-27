// [813·814차] 교과 과외 수업료 생성기 — tools/price/prices.json 한 곳의 금액으로 지역·학년 페이지의 수업료 카드와 FAQ 수업료 문장을 만듭니다.
// 실행(저장소 루트): node tools/price/fee-block.mjs [--check] [--only=경로1,경로2]
// - 카드: FEE-BLOCK:START~END 사이만 다시 씀(없으면 페이지 유형별 위치에 넣고, 시·도 허브·학년 페이지의 기존 .gfee 상자는 카드로 바꿈)
// - FAQ·본문 수업료 문장: 예전 문장(시작 수업료·화상 상담 안내 등)과 이 생성기가 만든 문장을 찾아 현재 금액으로 다시 씀
//   화면 FAQ와 FAQPage JSON-LD에 같은 문장이 들어 있으므로 함께 바뀜
// - 808차 실험 대상·비교 6쪽(prices.json deferred808)과 검정고시·코딩 폴더는 건드리지 않음
// - --check: 파일을 쓰지 않고 바뀔 파일 수만 셈(재실행 시 0이어야 함)
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const ONLY = ((process.argv.find(a => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const P = JSON.parse(fs.readFileSync('tools/price/prices.json', 'utf8'));
const [E, M, H] = P.grades;
const w = n => n.toLocaleString('en-US');
const B = P.basis.sentence, NOTE = P.consultNote, FACTOR = P.factor;
const PROTECT = new Set(P.deferred808.pages);
const SUBJ = { math: '수학', english: '영어', korean: '국어', science: '과학', social: '사회·한국사' };

// ── 문장 ──
const S = {
  all: `${B} 초등학생은 방문 월 ${w(E.visit)}원, 화상 월 ${w(E.online)}원이며, 중학생은 방문 월 ${w(M.visit)}원, 화상 월 ${w(M.online)}원입니다. 고등학교 1·2학년은 방문 월 ${w(H.visit)}원, 화상 월 ${w(H.online)}원입니다. ${NOTE}`,
  elementary: `${B} 초등학생은 방문 월 ${w(E.visit)}원, 화상 월 ${w(E.online)}원입니다. 90분·120분 수업은 상담 후 안내드립니다.`,
  middle: `${B} 중학생은 방문 월 ${w(M.visit)}원, 화상 월 ${w(M.online)}원입니다. 90분·120분 수업은 상담 후 안내드립니다.`,
  high: `${B} 고등학교 1·2학년은 방문 월 ${w(H.visit)}원, 화상 월 ${w(H.online)}원입니다. ${NOTE}`,
  // [815차] /tutoring/ 방문·화상 비교 FAQ
  compare: `수업료는 ${B} 화상과외가 초등학생 월 ${w(E.online)}원, 중학생 월 ${w(M.online)}원, 고등학교 1·2학년 월 ${w(H.online)}원이며, 방문과외는 초등학생 월 ${w(E.visit)}원, 중학생 월 ${w(M.visit)}원, 고등학교 1·2학년 월 ${w(H.visit)}원입니다. ${NOTE}`
};
const AMT = '\\d{1,3}(?:,\\d{3})+';
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tagGap = s => reEsc(s).replace(/ /g, '(?:\\s|<[^>]+>)+'); // 화면 HTML 안에 링크 태그가 끼어 있어도 찾기
const asTemplate = s => reEsc(s).replace(/\d{1,3}(?:,\d{3})+/g, AMT); // 이전에 만든 문장(금액만 다름)
// 예전 문장 → 새 문장 종류
const OLD = [
  ['방문과외는 학년별 시작 수업료를 공개 수업료 표에서 확인할 수 있고, 화상과외 수업료와 최종 금액은 상담에서 학생 상황을 들은 뒤 안내드립니다.', 'all'],
  ['방문과외는 학년별 시작 수업료를 공개 수업료 표에서 확인할 수 있고, 화상과외 수업료와 최종 금액은 상담에서 안내드립니다.', 'all'],
  ['초등학생 방문과외 시작 수업료는 공개 수업료 표에서 확인할 수 있고, 화상과외 수업료와 최종 금액은 상담에서 안내드립니다.', 'elementary'],
  ['중학생 방문과외 시작 수업료는 공개 수업료 표에서 확인할 수 있고, 화상과외 수업료와 최종 금액은 상담에서 안내드립니다.', 'middle'],
  ['고등학생 방문과외 시작 수업료는 공개 수업료 표에서 고등 1·2학년과 고등 3학년으로 나눠 확인할 수 있고, 화상과외 수업료와 최종 금액은 상담에서 안내드립니다.', 'high'],
  ['이 페이지 학년별 기본 수업료 상자에서 방문과외와 화상과외 금액을 확인하시고, 최종 수업료는 수업 횟수와 시간 등 수업 조건을 정한 뒤 상담에서 안내합니다.', 'all'],
  ['초등학생 방문과외 시작 수업료는 공개 표에서 확인할 수 있습니다. 최종 수업료는 수업 횟수와 시간을 정한 뒤 안내드립니다.', 'elementary'],
  ['중학생 방문과외 시작 수업료는 공개 표에서 확인할 수 있습니다. 최종 수업료는 수업 횟수와 시간을 정한 뒤 안내드립니다.', 'middle'],
  ['고등학생 방문과외 시작 수업료는 공개 표에서 확인할 수 있습니다. 최종 수업료는 수업 횟수와 시간을 정한 뒤 안내드립니다.', 'high']
];
// 학년 페이지 FAQ(750차, 금액·'원부터' 포함) — 학년별로 한 문장
const OLD_GRADE = [
  [new RegExp(`주 2회·1회 60분·월 8회 기준으로 방문과외는 초등학생 월 ${AMT}원부터, 화상과외는 초등학생 월 ${AMT}원부터입니다\\. 최종 수업료는 과목과 수업 횟수 등 수업 조건에 따라 상담 시 안내합니다\\.`, 'g'), 'elementary'],
  [new RegExp(`주 2회·1회 60분·월 8회 기준으로 방문과외는 중학생 월 ${AMT}원부터, 화상과외는 중학생 월 ${AMT}원부터입니다\\. 최종 수업료는 과목과 수업 횟수 등 수업 조건에 따라 상담 시 안내합니다\\.`, 'g'), 'middle'],
  [new RegExp(`주 2회·1회 60분·월 8회 기준으로 방문과외는 고등 1·2학년 월 ${AMT}원부터, 고등 3학년 월 ${AMT}원부터이고, 화상과외는 고등 1·2학년 월 ${AMT}원부터, 고등 3학년 월 ${AMT}원부터입니다\\. 최종 수업료는 과목과 수업 횟수 등 수업 조건에 따라 상담 시 안내합니다\\.`, 'g'), 'high']
];
// 시·도 허브 FAQ(759~761차) 고유 문장 안의 표현만 고침
const HUB_FIX = [
  [/시작 금액/g, '금액'], [/시작 수업료/g, '수업료'],
  [/초등학생부터 고등 3학년까지/g, '초등학생부터 고등 1·2학년까지'],
  [/얼마부터인가요/g, '얼마인가요'],
  [/최종 (?:수업료|금액)[은는]?[^.<"]*?상담[^.<"]*?(?:안내합니다|안내드립니다|알려드립니다)\./g, NOTE],
  [/[^.<">]*실제 (?:금액|수업료)[을를]?[^.<"]*?안내(?:합니다|드립니다)\./g, ' ' + NOTE]
];
// 시·도 허브 FAQ 고유 답변 중 '기준 금액이 상담 후 달라지는 것처럼 보이는' 둘째 문장만 바꿈(첫 문장은 그대로)
const V1 = `기본 수업과 다른 횟수·시간의 수업, ${NOTE.replace(/^고등학교 3학년 및 성인 과외, 90분·120분 수업은 /, '고등학교 3학년 및 성인 과외는 ')}`;
const HUB_SENT = [
  ['주당 횟수와 수업 시간을 상담에서 정한 뒤 최종 금액을 알려드립니다.', V1],
  ['강원은 사는 곳에 따라 방문 가능 여부가 달라, 수업 방식이 정해진 뒤 최종 금액을 함께 안내합니다.', '강원은 사는 곳에 따라 방문 가능 여부가 달라, 방문과 화상 중 수업 방식을 먼저 정한 뒤 해당 금액으로 안내합니다.'],
  ['상담에서 일주일 수업 횟수와 수업 시간을 정하면 그 조건으로 금액을 다시 알려드립니다.', V1],
  ['네, 초등학생, 중학생, 고등 1·2학년, 고등 3학년 순으로 금액이 달라지고 방문과 화상도 금액이 다릅니다. 자세한 금액은 이 페이지 수업료 상자에서 확인하세요.', `네, 초등학생, 중학생, 고등 1·2학년 순으로 금액이 달라지고 방문과 화상도 금액이 다릅니다. 자세한 금액은 이 페이지 수업료 상자에서 확인하세요. ${NOTE}`],
  ['주당 횟수와 수업 시간 등 조건에 따라 고등학교 3학년 및 성인 과외, 90분·120분 수업은 상담 후 안내드립니다.', NOTE],
  ['원하시는 주당 횟수를 알려주시면 상담에서 그 기준으로 금액을 안내합니다.', V1],
  ['상담에서 수업 일정을 정하면 최종 금액을 안내합니다.', V1],
  ['상담 때 일주일 수업 횟수를 정하면 그 조건의 금액을 알려드립니다.', V1],
  ['상담에서 일정을 정하면 그에 맞는 금액을 다시 안내합니다.', V1],
  ['실제 수업료는 학년, 주당 횟수와 수업 시간을 상담에서 확인한 뒤 정해집니다.', V1],
  ['원하는 수업 횟수를 말씀해 주시면 상담에서 정확한 금액을 계산해 드립니다.', V1]
];
// [817차] '학년과 과목, 수업 방식…에 따라 달라집니다' → 과목과 관계없이(교과 과목 같은 수업료)
const SUBJ_FACTOR = /(비용은|수업료는|과외비는) (?:정해진 한 가지 금액이 아니라 |한 가지로 정해져 있지 않고 )?학년(?:과|,) 과목, 수업 방식\(방문·화상\), 주당 수업 횟수와 1회 수업 시간에 따라 (?:달라집니다|정해집니다)\./g;
const fixFactor = html => html.replace(SUBJ_FACTOR, (m, a) => `${a} ${FACTOR}`);
function fixSentences(html, kind) {
  html = fixFactor(html);
  html = html.replace(/<a href="#fee"[^>]*>(공개 수업료 표|공개 표)<\/a>/g, '$1'); // 문장 안 링크(예전 공개 표 연결)는 풀고 문장째 바꿈
  html = html.replace(/과외마루가 공개한 1:1 방문과외 수업료는 주 2회, 1회 60분·월 8회 기준 시작 금액으로 [^.]*?입니다\. 화상과외와 90분·120분 수업료는 상담 시 안내드리며, 학생에게 맞는 수업 조건과 최종 금액은 상담에서 확인한 뒤 안내드립니다\./g, () => S.all); // 452차 울산 남구 수학 FAQ
  for (const [old, k] of OLD) html = html.replace(new RegExp(tagGap(old), 'g'), () => S[k]);
  for (const [re, k] of OLD_GRADE) html = html.replace(re, () => S[k]);
  for (const k of Object.keys(S)) html = html.replace(new RegExp(asTemplate(S[k]), 'g'), () => S[k]);
  if (kind === 'hub') { for (const [a, b] of HUB_SENT) html = html.split(a).join(b); for (const [re, to] of HUB_FIX) html = html.replace(re, to); html = html.split(NOTE + ' ' + NOTE).join(NOTE); }
  return html;
}

// ── 카드 ──
const won = v => `<strong class="fee-v"><span class="fee-m">월</span>${w(v)}<span class="fee-u">원</span></strong>`;
const card = g => `      <article class="fee-card">
        <h3>${g.label}</h3>
        <div class="fee-pair"><div class="fee-row"><span class="fee-k">방문과외</span>${won(g.visit)}</div><div class="fee-row"><span class="fee-k">화상과외</span>${won(g.online)}</div></div>
      </article>`;
function cards(grades, pre, chip) {
  return `    <p class="fee-basis">${P.basis.label}</p>
    <div class="fee-grid${grades.length === 1 ? ' is-one' : ''}">
${grades.map(card).join('\n')}
    </div>
    <p class="fee-note">${NOTE}</p>
    <div class="fee-cta">
      <p class="fee-cta-t">우리 아이에게 맞는 수업인지 먼저 확인해 보세요.</p>
      <p class="fee-cta-d">무료 시범수업을 통해 선생님의 수업 방식과 아이의 학습 수준을 확인한 후 결정하실 수 있습니다.</p>
      <div class="fee-cta-b"><a class="fee-btn" href="${pre}consult.html"${chip ? ` data-consult-subject="${chip}"` : ''}>무료 시범수업 신청하기</a><a class="fee-link" href="${pre}teachers.html">선생님 소개 보기</a></div>
    </div>`;
}
const START = '<!-- FEE-BLOCK:START (tools/price/fee-block.mjs 생성 · 금액 원본 tools/price/prices.json · 직접 수정 금지) -->', END = '<!-- FEE-BLOCK:END -->';
const section = (title, inner) => `${START}
<section class="page-section mt-bg-white fee-sec" id="fee" aria-labelledby="feeTitle">
  <div class="container">
    <div class="section-head center">
      <h2 id="feeTitle">${title}</h2>
    </div>
${inner}
  </div>
</section>
${END}`;
const inline = inner => `${START}
<div class="fee-inline" id="fee">
${inner}
</div>
${END}`;

// ── 대상 분류 ──
function classify(r) {
  if (r === 'index.html' || r === 'tutoring/index.html') return PROTECT.has(r) ? null : { kind: 'main' }; // [815차] 808 보호 예외(수업료 정보만)
  if (PROTECT.has(r) || /(^|\/)(coding|ged)\//.test(r)) return null;
  let m;
  if ((m = r.match(/^area\/[^/]+\/[^/]+\/(elementary|middle|high)\/([a-z]+)\/index\.html$/))) return { kind: 'gradeSubject', grade: m[1], chip: SUBJ[m[2]] };
  if ((m = r.match(/^area\/[^/]+\/[^/]+\/(elementary|middle|high)\/index\.html$/))) return { kind: 'areaGrade', grade: m[1] };
  if ((m = r.match(/^area\/[^/]+\/(math|english|korean|science|social)\/index\.html$/))) return { kind: fs.readFileSync(r, 'utf8').includes('<div class="gfee"') || fs.readFileSync(r, 'utf8').includes('class="fee-inline"') ? 'hub' : 'guSubject', chip: SUBJ[m[1]] }; // 세종처럼 시·도 바로 아래 과목 페이지인데 수업료 상자가 없으면 구·시 과목처럼 처리
  if ((m = r.match(/^area\/[^/]+\/[^/]+\/(math|english|korean|science|social)\/index\.html$/))) return { kind: 'guSubject', chip: SUBJ[m[1]] };
  if (/^area\/[^/]+\/[^/]+\/index\.html$/.test(r)) return { kind: 'guHub' };
  if (/^area\/[^/]+\/index\.html$/.test(r)) return { kind: 'sido' };
  if ((m = r.match(/^grade\/(elementary|middle|high)\.html$/))) return { kind: 'gradePage', grade: m[1] };
  return null;
}
const gradeList = g => g === 'elementary' ? [E] : g === 'middle' ? [M] : g === 'high' ? [H] : [E, M, H];
const h1Text = html => ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// [815차] 메인·/tutoring/ — 표 디자인·섹션·문단 구조는 그대로 두고 수업료 칸·안내 문장·FAQ만 고침
const MAIN_TXT = [
  ['학년별 1:1 방문과외·화상과외 수업료의 시작 금액을 안내합니다.', '학년별 1:1 방문과외·화상과외 수업료를 안내합니다.'],
  ['과외마루 1:1 방문과외·화상과외 수업료 비교표 (시작 금액, 최종 수업료는 상담에서 확정, 성인 화상과외는 상담 안내)', `과외마루 1:1 방문과외·화상과외 수업료 비교표 (${P.basis.label}, 고등 3학년·성인은 상담 후 안내)`],
  ['방문과외와 화상과외 모두 기본 수업료는 주 2회, 1회 60분, 월 8회 기준입니다. 학년별 시작 수업료를 확인하신 후 상담을 통해 수업 조건과 최종 금액을 안내받으실 수 있습니다. 성인 과외와 회화·코딩·검정고시 수업료는 각 안내 또는 상담에서 따로 확인해 주세요.', `방문과외와 화상과외 모두 수업료는 주 2회, 1회 60분, 월 8회 기준입니다. ${NOTE} 회화·코딩·검정고시 수업료는 각 안내에서 확인해 주세요.`],
  ['<li><strong>성인 화상과외</strong> 수업료는 상담 시 안내</li>', '<li><strong>고3·성인</strong> 수업료는 상담 후 안내</li>'],
  // [817차] '수업료가 정해지는 기준' 목록 첫 항목: 과목 삭제(816 '학년 및 수업 방식'은 아래 '수업 방식(방문·화상)'과 겹쳐 '학년'만)
  ['<li>학년과 과목</li>', '<li>학년</li>'], ['<li>학년 및 수업 방식</li>', '<li>학년</li>'],
  ['수학·영어 등 과목별 과외비용은 어떻게 확인하나요?', '수학·영어 등 과목에 따라 과외비용이 달라지나요?'],
  ['>국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. ', '>아니요. 국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. '],
  ['"국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. ', '"아니요. 국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. ']
];
const MAIN_FAQ = [
  [/위 수업료 안내에 공개한 방문과외 수업료는 시작 금액으로, [^"<]*?확정해 안내드립니다\./g, () => S.all],
  [/과외마루가 공개한 1:1 방문과외 수업료는 학년별 시작 금액으로, [^"<]*?확정해 안내드립니다\./g, () => S.all],
  [/과외비는 학년과 과목, 수업 방식\(방문·화상\), 주당 수업 횟수와 1회 수업 시간에 따라 정해집니다\. 공개한 금액은 학년별 방문과외 시작 금액이며, 수학·영어 등 과목별 수업료와 90분·120분 수업료는 상담에서 학생의 과목과 수업 조건을 확인한 뒤 안내드립니다\./g, () => '국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. ' + S.all],
  [/과외비는 학년과 과목, 수업 방식\(방문·화상\), 주당 수업 횟수와 1회 수업 시간에 따라 정해집니다\. 교과 과목은 같은 기준으로 안내합니다\. /g, () => '국어·영어·수학·과학·사회 등 교과 과목은 같은 수업료 기준을 적용합니다. '],
  [/수업료는 두 방식 모두 주 2회·1회 60분 기준 학년별 시작 금액을 공개하고 있으며, [^"<]*?성인 화상과외 수업료는 상담 시 안내드립니다\./g, () => S.compare]
];
function applyMain(html) {
  const cell = (label, v) => v ? `<span class="tu-ptable-price"><span class="tu-ptable-m">월</span><b>${w(v)}</b><span class="tu-ptable-u">원</span></span>` : '<span class="tu-ptable-price"><span class="tu-ptable-u">상담 후 안내</span></span>';
  const byLabel = { '초등학생': E, '중학생': M, '고등 1·2학년': H };
  for (const [cls, key] of [['is-visit', 'visit'], ['is-online', 'online']]) {
    html = html.replace(new RegExp(`(<tr class="${cls}">)([\\s\\S]*?)(</tr>)`, 'g'), (m0, a, body, z) => a + body.replace(/<td\b([^>]*)data-label="([^"]+)"([^>]*)>[\s\S]*?<\/td>/g, (m, pre, label, post) => {
      const g = byLabel[label];
      if (g) return `<td${pre}data-label="${label}"${post}>${cell(label, g[key])}</td>`;
      if (/고등 3학년/.test(label)) return `<td data-label="고등 3학년·성인">${cell(label, null)}</td>`;
      return m;
    }) + z);
  }
  for (const [a, b] of MAIN_TXT) html = html.split(a).join(b);
  for (const [re, fn] of MAIN_FAQ) html = html.replace(re, fn);
  html = fixFactor(html);
  for (const k of Object.keys(S)) html = html.replace(new RegExp(asTemplate(S[k]), 'g'), () => S[k]);
  return html;
}

function apply(r, html) {
  const c = classify(r); if (!c) return html;
  if (c.kind === 'main') return applyMain(html);
  const nl = html.includes('\r\n') ? '\r\n' : '\n';
  const pre = '../'.repeat(r.split('/').length - 1);
  const grades = gradeList(c.grade);
  let block;
  if (c.kind === 'hub' || c.kind === 'gradePage') block = inline(cards(grades, pre, c.chip));
  else {
    const h = h1Text(html);
    const title = (h && h.length <= 30 ? h : (h.split(/[,·|]/)[0] || '과외').trim()) + ' 수업료';
    block = section(title, cards(grades, pre, c.chip));
  }
  block = block.replace(/\n/g, nl);
  if (html.includes('<!-- FEE-BLOCK:START')) html = html.replace(/<!-- FEE-BLOCK:START[\s\S]*?<!-- FEE-BLOCK:END -->/, () => block); // 813차 시안 표시(주석 문구 달라도)까지 교체
  else if (c.kind === 'hub' || c.kind === 'gradePage') {
    // 기존 .gfee 상자를 카드로 바꿈(상자 끝: <!-- /gfee --> 또는 같은 깊이의 </div>)
    const a = html.indexOf('<div class="gfee"'); if (a < 0) throw new Error('.gfee 없음 ' + r);
    let depth = 0, i = a, end = -1; const re = /<\/?div\b[^>]*>/g; re.lastIndex = a;
    for (let m; (m = re.exec(html));) { depth += m[0][1] === '/' ? -1 : 1; if (depth === 0) { end = m.index + m[0].length; break; } }
    if (end < 0) throw new Error('.gfee 끝 없음 ' + r);
    html = html.slice(0, a) + block + html.slice(end);
  } else {
    const at = (id, after) => { const k = html.indexOf(`id="${id}"`); if (k < 0) return -1; const s0 = html.lastIndexOf('<section', k); return after ? html.indexOf('</section>', k) + '</section>'.length : s0; };
    const order = { guSubject: [['grades', 1], ['consult-check', 0], ['faq', 0]], guHub: [['grades', 1], ['schools', 0], ['faq', 0]], sido: [['grades', 1], ['faq', 0]], areaGrade: [['years', 1], ['schools', 0], ['faq', 0]], gradeSubject: [['consult-check', 0], ['faq', 0]] }[c.kind];
    let pos = -1; for (const [id, after] of order) { pos = at(id, after); if (pos > 0) break; }
    if (pos < 0) throw new Error('카드 넣을 위치 없음 ' + r);
    html = html.slice(0, pos) + (html.slice(0, pos).endsWith('\n') ? '' : nl) + nl + block + nl + nl + html.slice(pos).replace(/^\s*/, '');
  }
  // 카드가 생긴 페이지: 공개 수업료 표(/tutoring/#price)로 가던 중복 링크 정리
  html = html.replace(/[ \t]*<p\b[^>]*>\s*<a href="[^"]*tutoring\/#price"[^>]*>\s*(?:방문과외 |학년별 )?수업료 확인하기\s*<span aria-hidden="true">→<\/span>\s*<\/a>\s*<\/p>(?:[ \t]*<!--[^>]*?-->)?[ \t]*\r?\n/g, '');
  html = html.replace(/href="[^"]*tutoring\/#price"/g, 'href="#fee"');
  html = html.replace(/(<a href="#fee"[^>]*>)\s*학년별 방문과외 수업료 보기/g, '$1학년별 수업료 보기');
  html = fixSentences(html, c.kind === 'hub' ? 'hub' : '');
  if (!html.includes('css/fee-block.css')) html = html.replace(/(<link rel="stylesheet" href="[^"]*css\/style\.css[^"]*">)/, `$1${nl}<link rel="stylesheet" href="${pre}css/fee-block.css?v=814">`);
  else html = html.replace(/css\/fee-block\.css\?v=\d+/, 'css/fee-block.css?v=814');
  return html;
}

// ── 실행 ──
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'index.html') files.push(p.split(path.sep).join('/')); } })('area');
files.push('grade/elementary.html', 'grade/middle.html', 'grade/high.html', 'index.html', 'tutoring/index.html');
let changed = 0, targets = 0; const byKind = {};
for (const r of files) {
  if (ONLY.length && !ONLY.includes(r)) continue;
  const c = classify(r); if (!c) continue;
  targets++;
  const before = fs.readFileSync(r, 'utf8');
  const after = apply(r, before);
  if (after !== before) { changed++; byKind[c.kind] = (byKind[c.kind] || 0) + 1; if (!CHECK) fs.writeFileSync(r, after); }
}
console.log(`대상 ${targets}쪽 · ${CHECK ? '바뀔' : '바뀐'} 파일 ${changed}쪽 ${JSON.stringify(byKind)}`);
console.log('금액(prices.json):', P.grades.map(g => `${g.label} 방문 ${w(g.visit)} · 화상 ${w(g.online)}`).join(' / '), '·', P.basis.label);
if (CHECK && changed) process.exit(2);
