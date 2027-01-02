// [811차] 선생님 소개 생성기 — tools/teachers/teachers.json(공개 승인 프로필만) → teachers.html(단일 페이지) + js/teachers-data.json(상담서 희망 선생님 이름)
// - 개별 상세 페이지는 만들지 않음(3차 결정). 예전에 만든 teachers/ 폴더(tNNN 상세·index.json)가 남아 있으면 지움
// 실행(저장소 루트): node tools/teachers/build.mjs [--check]
// - 목록 순서 = 데이터 순서(새 선생님은 끝에 추가해도 기존 순서 그대로) · id는 바꾸거나 다시 쓰지 않음(reservedIds = 검토·비공개 중인 번호)
// - 공개가 아닌 프로필은 이 파일에 두지 않음(비공개 전환 = 데이터에서 빼면 목록·상담 자료에서 함께 빠짐)
// - 학력·경력·자격은 데이터에 적힌 문장만 씀(지어내지 않음) · nameType: alias = 기존 프로필(성함만 변경, facts/desc 형식), masked = 신규 프로필
// - 프로필 이미지(AI 생성, 실제 사진 아님): images/teachers/ai/<id>.webp 우선 → 없으면 데이터 photo → 그것도 없으면 '이미지 준비 중' 칸
//   새 이미지는 파일 이름만 맞춰 넣고 다시 실행하면 목록·필터 결과·상세에 같은 이미지가 함께 바뀜
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const SITE = 'https://signaturetutoring.co.kr';
const D = JSON.parse(fs.readFileSync('tools/teachers/teachers.json', 'utf8'));
const T = D.teachers;
const V = '811';
const SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '논술', '코딩', '영어회화', '일본어', '검정고시', '학습코칭'];
const GRADES = ['초등', '중등', '고등', '성인'];
const CONCERNS = ['기초 보완', '중하위권', '내신 대비', '수능 대비', '공부 습관', '학습 동기'];
const METHODS = ['방문', '화상'];
const CHIP = { 국어: '국어', 영어: '영어', 수학: '수학', 과학: '과학', 사회: '사회·한국사', 코딩: '코딩', 영어회화: '영어회화', 일본어: '일본어', 검정고시: '검정고시' }; // 상담서 관심 과목 버튼 값
// 프로필 이미지 우선순위: images/teachers/ai/<id>.webp(800×600 고해상도) → 데이터 photo(이전 저해상도, 예비) → 없으면 '이미지 준비 중'
const photo = t => fs.existsSync(`images/teachers/ai/${t.id}.webp`) ? `images/teachers/ai/${t.id}.webp` : (t.photo || null);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── 데이터 검사 ─────────────────────────────────────────────
const errs = [], warns = [];
const ids = new Set();
for (const t of T) {
  if (!/^t\d{3}$/.test(t.id)) errs.push('id 형식 ' + t.id);
  if (ids.has(t.id)) errs.push('id 중복 ' + t.id); ids.add(t.id);
  if ((D.reservedIds || []).includes(t.id)) errs.push('검토 중 번호를 공개 프로필에 사용 ' + t.id);
  if (t.status !== 'public') errs.push('공개 승인 전 프로필은 공개 저장소 파일에 둘 수 없음 ' + t.id);
  if (!/^[가-힣]\*[가-힣]{1,2}$/.test(t.name)) errs.push('성함 표기(성*이름) ' + t.id);
  for (const [k, list] of [['subjects', SUBJECTS], ['grades', GRADES], ['concerns', CONCERNS], ['methods', METHODS]]) for (const v of t[k] || []) if (!list.includes(v)) errs.push(`${t.id} ${k} 알 수 없는 값 ${v}`);
  if (t.photo && !fs.existsSync(t.photo)) errs.push('프로필 이미지 파일 없음 ' + t.id);
  if (!['alias', 'masked'].includes(t.nameType)) errs.push('nameType ' + t.id);
  if (!['여성', '남성', '미확인'].includes(t.gender)) errs.push('성별 값(여성·남성·미확인) ' + t.id);
  if (t.nameType === 'masked' && !(t.headline && t.cred && t.line)) errs.push('신규 프로필 필수 문장 누락 ' + t.id);
  if (/\uC0C1\uC0C1\uCF54\uCE6D/.test(JSON.stringify(t))) errs.push('사용 금지 명칭 ' + t.id); // 공급사 명칭(화면·저장소 노출 금지)
  if (/석사 졸업/.test(JSON.stringify(t))) warns.push('석사 수료/졸업 표기 확인 ' + t.id);
}
const ph = T.map(photo).filter(Boolean); ph.forEach((p, i) => { if (ph.indexOf(p) !== i) errs.push('같은 프로필 이미지 반복 ' + p); });
// 학력·경력 기반 중복 후보(같은 성함만으로 판단하지 않음): 학력·경력·자격 문장의 3글자 조각 겹침 비율
// --private=<저장소 밖 검토 파일> 을 주면 검토 중 프로필(held)까지 함께 비교만 함(그 내용은 어디에도 쓰지 않음)
const PRIV = (process.argv.find(a => a.startsWith('--private=')) || '').slice(10);
const pool = T.map(t => ({ id: t.id, name: t.name, txt: [...(t.facts || []), ...(t.education || []), ...(t.career || []), ...(t.certs || [])] }));
if (PRIV) for (const h of JSON.parse(fs.readFileSync(PRIV, 'utf8')).held || []) pool.push({ id: h.id + '(검토)', name: h.name, txt: h.facts || [] });
// 성함·과목·학년처럼 흔한 말은 빼고 학교·기관·연수·기간 같은 구체적인 말이 3개 이상 겹치면 후보로 표시(판단은 운영자 확인)
const STOP = new Set('초등 중등 고등 초 중 고 고1 고2 고3 중1 중2 중3 초등부터 중고등 초중고 영어 수학 국어 과학 사회 회화 영어회화 논술 코딩 검정고시 일본어 지도 경력 경험 수업 전공 졸업 이상 가능 학생 및 과외 전문 등 대학 대학교 학년 다양한 내신 수능 입시 1:1 화상 방문 위한 통한 학습 맞춤 관리 개념 문제 적용 기초 강화 습관 피드백 방향 자기주도학습 취약점 대비 서울 소재 다수 학습계획 수준별'.split(' '));
const INST = /대학교|대학원|외고|고등학교|중학교|에듀|어학원|학원|과정|University|School|센터|캠퍼스/;
const toks = x => new Set(x.txt.join(' ').split(/[\s·,()~\/]+|까지|부터/).map(w => w.replace(/(을|를|이|가|의|과|와|에서|으로|로)$/, '')).filter(w => w.length >= 2 && !STOP.has(w)));
const K = pool.map(toks);
for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
  const shared = [...K[i]].filter(w => K[j].has(w));
  if ((shared.length >= 3 && shared.some(w => INST.test(w))) || shared.length >= 5) warns.push(`중복 후보 ${pool[i].id}(${pool[i].name})·${pool[j].id}(${pool[j].name}) 겹치는 말: ${shared.slice(0, 6).join(', ')}`);
}if (errs.length) { console.error('데이터 검사 실패:\n' + errs.join('\n')); process.exit(1); }

// ── 공통 조각 ───────────────────────────────────────────────
const PIC_ALT = 'AI 생성 프로필 이미지(실제 선생님 사진 아님)';
const pic = (t, pre, lazy) => { const p = photo(t); return p ? `<img src="${pre}${p}" alt="${PIC_ALT}" width="800" height="600" loading="${lazy ? 'lazy' : 'eager'}" decoding="async">` : '<span class="tt-noimg">AI 프로필 이미지 준비 중</span>'; };
const BGS = ['#e8f1fa', '#e6f4f0', '#eeeaf8', '#f8f4ea'];
const subjLabel = t => t.subjects.length ? t.subjects.join(' · ') : '';
const line = t => t.nameType === 'masked' ? t.line : t.desc;
// 카드 본문 학력·경력 2~3줄: 기존 프로필 = facts 그대로, 신규 = 학력·경력(부족하면 자격으로 채움)
function shown(t) {
  if (t.nameType === 'alias') return { list: t.facts.slice(0, 3), usedCerts: 0 };
  const L = [...(t.education || []), ...(t.career || [])], C = t.certs || [];
  const list = L.slice(0, 3); let usedCerts = 0;
  while (list.length < 2 && usedCerts < C.length) list.push(C[usedCerts++]);
  return { list, usedCerts };
}
// 수업 특징 더보기: 카드에 이미 보인 내용은 빼고, 자료가 있는 항목만
function extra(t) {
  if (t.nameType === 'alias') return []; // 기존 프로필은 학년·방식이 카드 문장에 이미 들어 있음
  const sh = shown(t), L = [...(t.education || []), ...(t.career || [])];
  const parts = [];
  const add = (h, body) => { if (body) parts.push(`<div class="tt-x"><h4>${h}</h4>${body}</div>`); };
  const ul = a => a && a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  add('추가 학력·경력', ul(L.slice(3)));
  add('지도 가능 학년', t.grades.length ? `<p>${esc(t.grades.join(' · '))}</p>` : '');
  add('수업 방식', t.methods.length ? `<p>${esc(t.methods.join(' · '))} 수업</p>` : '');
  add('자격증 및 주요 이력', ul((t.certs || []).slice(sh.usedCerts)));
  add('수업 스타일', (t.style || []).map(p => `<p>${esc(p)}</p>`).join('') + (t.quote ? `<blockquote>“${esc(t.quote)}”</blockquote>` : ''));
  add('이런 학생에게 추천합니다', ul(t.recommend));
  add('학습 관리 방법', ul(t.manage));
  return parts;
}
function head({ title, desc, canonical, robots, pre, ld }) {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:site_name" content="과외마루">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="${SITE}/images/og-share-safe.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="과외마루 방문·화상 1:1 과외 - 초·중·고 맞춤수업 · 무료 상담">
<meta name="theme-color" content="#102a4b">
<link rel="icon" href="${pre}images/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="48x48" href="${pre}images/favicon-48.png">
<link rel="apple-touch-icon" href="${pre}images/apple-touch-icon.png">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${pre}css/style.css">
<link rel="stylesheet" href="${pre}css/teachers.css?v=${V}">
<script>document.documentElement.classList.add('tt-js');</script>
${ld.map(x => `<script type="application/ld+json">\n${JSON.stringify(x)}\n</script>`).join('\n')}
<script async src="https://www.googletagmanager.com/gtag/js?id=G-JQ98E36W6G"></script>
<script src="${pre}js/ga4-828.js"></script>
<link rel="stylesheet" href="${pre}css/nav-841.css?v=841"><!-- [841차] 상단 메뉴 -->
<script src="${pre}js/nav-841.js?v=841" defer></script>
</head>`;
}
function header(pre) {
  // [841차] 전국 공통 상단 메뉴 4개(일대일수업 펼침 · 지역별 과외 · 글로벌회화 · 코딩교육)와 같은 구조 · 811차 선생님 소개 전용 7개 메뉴는 종료
  const CARET = '<svg class="sig-dd-caret" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const sub = ind => [['tutoring/', '일대일수업 안내'], ['ged/', '검정고시'], ['learning/', '학습정보']].map(([h, l]) => `${ind}<a href="${pre}${h}">${l}</a>`).join('\n');
  const rest = ind => [['area/', '지역별 과외'], ['conversation/', '글로벌회화'], ['coding/', '코딩교육']].map(([h, l]) => `${ind}<a href="${pre}${h}">${l}</a>`).join('\n');
  return `<header class="sig-header">
  <div class="container sig-nav">
    <a href="${pre || './'}" class="sig-logo" aria-label="과외마루 홈">
      <img src="${pre}images/logo.webp" alt="과외마루 로고">
    </a>
    <nav class="sig-menu" aria-label="주 메뉴">
      <!-- [841차] 상단 메뉴 4개: 일대일수업(펼침: 일대일수업 안내·검정고시·학습정보) / 지역별 과외 / 글로벌회화 / 코딩교육 · 링크 주소는 기존 메뉴 그대로 · 동작 js/nav-841.js, 모양 css/nav-841.css -->
      <div class="sig-dd">
        <button class="sig-dd-btn" type="button" aria-expanded="false" aria-controls="sigDdMenu">일대일수업${CARET}</button>
        <div class="sig-dd-menu" id="sigDdMenu">
${sub('          ')}
        </div>
      </div>
${rest('      ')}
    </nav>
    <button class="sig-mobile-toggle" type="button" aria-label="메뉴 열기" aria-expanded="false" aria-controls="sigMobileMenu">
      <span></span><span></span><span></span>
    </button>
  </div>
  <nav class="sig-mobile-menu" id="sigMobileMenu" aria-label="모바일 메뉴">
    <div class="sig-macc">
      <button class="sig-macc-btn" type="button" aria-expanded="false" aria-controls="sigMobileSub">일대일수업${CARET}</button>
      <div class="sig-macc-panel" id="sigMobileSub" hidden>
${sub('        ')}
      </div>
    </div>
${rest('    ')}
    <a class="sig-mobile-cta" href="${pre}consult.html">무료 상담 신청</a>
  </nav>
</header>`;
}
function footer(pre) {
  return `<footer class="site-footer">
  <div class="container">
    <div class="site-footer-top">
      <a href="${pre || './'}" class="site-footer-brand" aria-label="과외마루 홈"><img src="${pre}images/logo.webp" alt="과외마루" loading="lazy" decoding="async"></a>
      <nav class="site-footer-links" aria-label="하단 메뉴">
        <a href="${pre || './'}">홈</a>
        <a href="${pre}tutoring/">방문·화상 1:1 수업</a>
        <a href="${pre}subject/math.html">수학과외</a>
        <a href="${pre}subject/english.html">영어과외</a>
        <a href="${pre}#tuition">수업안내</a>
        <a href="${pre}teachers.html"${pre ? '' : ' aria-current="page"'}>선생님소개</a>
        <a href="${pre}#reviews">학생 후기</a>
        <a href="${pre}#faq">자주 묻는 질문</a>
        <a href="${pre}learning/">학습정보</a>
        <a href="${pre}consult.html">상담신청</a>
        <a href="${pre}privacy.html" class="site-footer-privacy">개인정보처리방침</a>
      </nav>
    </div>
    <p class="site-footer-info"><span>과외마루</span></p>
    <p class="site-footer-copy">© 2026 과외마루. All rights reserved.</p>
  </div>
</footer>`;
}
const NOTICE = `선생님의 개인정보 및 초상권 보호를 위해 성함은 일부 변경하거나 비공개 처리했으며, 프로필 이미지는 실제 사진을 대신한 AI 생성 이미지입니다.`;

function card(t, i) {
  const ex = extra(t), chip = t.subjects.map(x => CHIP[x]).find(Boolean);
  return `      <article class="tt-card" id="teacher-${t.id}" data-id="${t.id}" data-subjects="${esc(t.subjects.join(' '))}" data-grades="${esc(t.grades.join(' '))}" data-concerns="${esc(t.concerns.join(' '))}" data-methods="${esc(t.methods.join(' '))}">
        <div class="tt-ph" style="--bg:${BGS[i % BGS.length]}">${pic(t, '', i >= 4)}</div>
        <div class="tt-body">
          <h3 class="tt-name">${esc(t.name)} 선생님</h3>
          <p class="tt-subj">${esc(subjLabel(t) || '지도 과목은 상담 시 안내')}</p>
          <ul class="tt-facts">${shown(t).list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          <p class="tt-line">${esc(line(t))}</p>
${ex.length ? `          <details class="tt-xbox">
            <summary><span class="tt-x-open">수업 특징 더보기 <span aria-hidden="true">∨</span></span><span class="tt-x-close">접기 <span aria-hidden="true">∧</span></span></summary>
            <div class="tt-xin">${ex.join('')}</div>
          </details>
` : ''}          <a class="tt-consult" href="consult.html?teacher=${t.id}"${chip ? ` data-consult-subject="${esc(chip)}"` : ''}>무료 시범수업 상담하기<span class="tt-sr"> — ${esc(t.name)} 선생님</span></a>
        </div>
      </article>`;
}
function chips(group, label, list) {
  const has = list.filter(v => T.some(t => t[group].includes(v))); // 해당 선생님이 없는 항목은 숨김
  if (!has.length) return '';
  return `        <div class="tt-fg" role="group" aria-labelledby="tt-fg-${group}">
          <p class="tt-fg-t" id="tt-fg-${group}">${label}</p>
          <div class="tt-fg-list">
            <button type="button" class="tt-chip" data-group="${group}" data-value="" aria-pressed="true">전체</button>
${has.map(v => `            <button type="button" class="tt-chip" data-group="${group}" data-value="${esc(v)}" aria-pressed="false">${esc(v)}</button>`).join('\n')}
          </div>
        </div>`;
}

function listPage() {
  const title = '선생님 소개 | 과외마루';
  const desc = '과외마루 선생님의 학력·경력과 수업 특징을 한눈에 살펴보고, 과목·학년·학습 고민으로 우리 아이에게 맞는 선생님을 찾아보세요. 수업 가능 여부는 상담에서 안내합니다.';
  const ld = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: '선생님 소개', item: SITE + '/teachers.html' }] }];
  return `${head({ title, desc, canonical: SITE + '/teachers.html', robots: 'index,follow', pre: '', ld })}
<body class="page-teachers">
<a class="skip-link" href="#ttList">선생님 목록으로 건너뛰기</a>
<!-- [811차] tools/teachers/build.mjs 생성 · 직접 수정 금지(데이터 tools/teachers/teachers.json) · [738차] 기존 18명 학력·경력·자격은 운영자 확인 실제 정보(성함만 변경) — 운영자 승인 없이 삭제·축소·변경 금지 -->
${header('')}

<main id="top">
<section class="tt-hero">
  <div class="container">
    <ol class="tt-crumb"><li><a href="./">홈</a></li><li aria-current="page">선생님 소개</li></ol>
    <h1>성적보다 먼저,<br>우리 아이를 이해하는 선생님</h1>
    <p class="tt-lead">공부가 어려운 이유도, 이해하는 속도도 학생마다 다릅니다. 아이의 현재 수준과 성향에 맞는 선생님을 만나보세요.</p>
    <a class="tt-cta" href="consult.html">우리 아이에게 맞는 선생님 추천받기</a>
  </div>
</section>

<section class="tt-list" id="ttList" aria-labelledby="ttListTitle">
  <div class="container">
    <div class="tt-listhead">
      <h2 id="ttListTitle" class="tt-h2">과외마루 선생님 소개</h2>
      <button type="button" class="tt-findbtn" id="ttFind" aria-expanded="false" aria-controls="ttFilter" hidden>내게 맞는 선생님 찾기 <span class="tt-findsum" id="ttFilterSum"></span></button>
    </div>
    <p class="tt-notice">${NOTICE}</p>
    <div class="tt-filter" id="ttFilter" hidden>
      <div class="tt-filter-in">
${[chips('subjects', '과목', SUBJECTS), chips('grades', '학년', GRADES), chips('concerns', '학습 고민', CONCERNS), chips('methods', '수업 방식', METHODS)].filter(Boolean).join('\n')}
        <button type="button" class="tt-reset" id="ttReset">필터 초기화</button>
      </div>
    </div>
    <p class="tt-count" id="ttCount" role="status" aria-live="polite">선생님 ${T.length}명</p>
    <div class="tt-grid" id="ttGrid">
${T.map(card).join('\n')}
    </div>
    <div class="tt-empty" id="ttEmpty" hidden>
      <p>선택한 조건에 맞는 선생님 프로필이 아직 없습니다. 상담에서 학년·과목·일정을 확인해 맞는 선생님을 추천해 드릴게요.</p>
      <a class="tt-cta is-line" href="consult.html">상담으로 선생님 추천받기</a>
    </div>
    <p class="tt-foot">희망 선생님의 수업 가능 여부는 학생의 학년, 과목, 일정 등을 확인한 후 안내드립니다.</p>
  </div>
</section>
</main>

${footer('')}
<script src="js/teachers.js?v=${V}" defer></script>
<script src="js/script.js"></script>
</body>
</html>
`;
}

// ── 쓰기 ────────────────────────────────────────────────────
const out = new Map();
out.set('teachers.html', listPage());
out.set('js/teachers-data.json', JSON.stringify(Object.fromEntries(T.map(t => [t.id, { name: t.name, subjects: t.subjects }]))) + '\n');
let diff = 0;
for (const [f, s] of out) {
  const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  if (cur !== s) { diff++; if (!CHECK) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); } }
}
// 예전 시안의 teachers/ 폴더(상세 tNNN·index.json)만 있으면 지움 — 그 밖의 파일이 있으면 건드리지 않고 알림
let removed = 0;
if (fs.existsSync('teachers')) {
  const items = fs.readdirSync('teachers');
  if (items.every(d => /^t\d{3}$/.test(d) || d === 'index.json')) { removed = items.length; diff++; if (!CHECK) fs.rmSync('teachers', { recursive: true }); }
  else warns.push('teachers/ 폴더에 생성기가 만들지 않은 파일이 있어 지우지 않았습니다.');
}
warns.forEach(w => console.log('확인:', w));
console.log(`공개 프로필 ${T.length}명 · 카드 펼쳐보기 ${T.filter(t => extra(t).length).length}명 · 이미지 연결 ${T.filter(photo).length}명 · 이전 상세 정리 ${removed}개 · ${CHECK ? (diff ? '생성 결과와 다름 ' + diff : '변경 없음') : '변경 ' + diff + '개'}`);
if (CHECK && diff) process.exit(2);
