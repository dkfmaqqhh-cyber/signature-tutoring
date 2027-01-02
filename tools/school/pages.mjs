// [771차] 학교별 내신과외 대표 페이지·학교 탐색 페이지(/school/) 생성기
// 실행(저장소 루트): node tools/school/pages.mjs
// - 입력
//   · tools/school/data/pilot-10-20261223.json: 학교 데이터. NEIS 확인 항목만 쓴다
//   · tools/school/data/neis-pilot-20261223.json: 설립일
//   · tools/school/base/area-schools-20261223.json: 같은 지역 학교 목록·탐색 데이터
//   · js/area-regions.js: 지역 이름
// - 출력
//   · school/{시도}/{시군구}/{식별자}/index.html
//   · school/index.html
//   · school/school-index.json: 탐색용 전체 학교 이름. 페이지가 있는 학교만 주소를 가진다
// - 쓰지 않는 것: 학교별 출제 경향·난이도·성적 실적, 학교 로고·교표, 제휴처럼 보이는 표현
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { applyKakaoCta } from '../cta/kakao-cta.mjs'; // [818차] 고정 상담 버튼 3개·카카오톡 버튼 — 재생성해도 유지

const SITE = 'https://signaturetutoring.co.kr';
const TODAY = '2026-12-23';
const NEIS_DATE = '2026-04-23';
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const pilot = rd('tools/school/data/pilot-10-20261223.json').schools;
const neisRaw = Object.fromEntries(rd('tools/school/data/neis-pilot-20261223.json').schools.map(s => [s.code, s]));
const base = rd('tools/school/base/area-schools-20261223.json').schools;
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync('js/area-regions.js', 'utf8'), ctx);
const REG = ctx.window.SIG_AREA_REGIONS;
const SIDO = [['seoul', '서울'], ['busan', '부산'], ['daegu', '대구'], ['incheon', '인천'], ['gwangju', '광주'], ['daejeon', '대전'], ['ulsan', '울산'], ['sejong', '세종'], ['gyeonggi', '경기'], ['gangwon', '강원'], ['chungbuk', '충북'], ['chungnam', '충남'], ['jeonbuk', '전북'], ['jeonnam', '전남'], ['gyeongbuk', '경북'], ['gyeongnam', '경남'], ['jeju', '제주']];
const SIDO_SHORT = Object.fromEntries(SIDO);
const sggName = (sido, sgg) => String(REG[`${sido}/${sgg}`] || '').split(' ').slice(1).join(' ');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const P = '../../../../'; // school/{시도}/{시군구}/{식별자}/ → 저장소 루트
const built = new Map(pilot.map(s => [`${s.sido}|${s.name}`, s.path]));
const COEDU = { '남': '남학교', '여': '여학교', '남여공학': '남녀공학' };
const ymd = v => v && /^\d{8}$/.test(v) ? `${+v.slice(0, 4)}년 ${+v.slice(4, 6)}월 ${+v.slice(6)}일` : '';
const title = f => { try { return fs.readFileSync(f, 'utf8').match(/<title>([^<|]+)/)[1].trim(); } catch { return null; } };
const ICON = {
  doc: '<path d="M6 3.5h9l4 4V20.5H6z"/><path d="M15 3.5v4h4M9 12h7M9 16h5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  book: '<path d="M3 5.5c2.6-1 5.6-.8 9 1.2v13c-3.4-2-6.4-2.2-9-1.2z"/><path d="M21 5.5c-2.6-1-5.6-.8-9 1.2v13c3.4-2 6.4-2.2 9-1.2z"/>',
  chart: '<path d="M4 20h16"/><path d="M6.5 20v-6M12 20V9M17.5 20v-9"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.8"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
};
const ico = (k, cls = 'vz-sico') => `<span class="${cls}" aria-hidden="true"><svg class="vz-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICON[k]}</svg></span>`;

// 공통 머리·꼬리 (지역 고등학생 페이지와 같은 틀 · 헤더 메뉴·푸터·떠 있는 상담 버튼 동일)
const CARET = '<svg class="sig-dd-caret" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'; // [841차]
const header = p => `<header class="sig-header">
  <div class="container sig-nav">
    <a href="${p}" class="sig-logo" aria-label="과외마루 홈">
      <img src="${p}images/logo.webp" alt="과외마루 로고">
    </a>
    <nav class="sig-menu" aria-label="주 메뉴">
      <!-- [841차] 상단 메뉴 4개: 일대일수업(펼침: 일대일수업 안내·검정고시·학습정보) / 지역별 과외 / 글로벌회화 / 코딩교육 · 링크 주소는 기존 메뉴 그대로 · 동작 js/nav-841.js, 모양 css/nav-841.css -->
      <div class="sig-dd">
        <button class="sig-dd-btn" type="button" aria-expanded="false" aria-controls="sigDdMenu">일대일수업${CARET}</button>
        <div class="sig-dd-menu" id="sigDdMenu">
          <a href="${p}tutoring/">일대일수업 안내</a>
          <a href="${p}ged/index.html">검정고시</a>
          <a href="${p}learning/index.html">학습정보</a>
        </div>
      </div>
      <a href="${p}area/">지역별 과외</a>
      <a href="${p}conversation/index.html">글로벌회화</a>
      <a href="/coding/">코딩교육</a>
    </nav>
    <button class="sig-mobile-toggle" type="button" aria-label="메뉴 열기" aria-expanded="false" aria-controls="sigMobileMenu">
      <span></span><span></span><span></span>
    </button>
  </div>
  <nav class="sig-mobile-menu" id="sigMobileMenu" aria-label="모바일 메뉴">
    <div class="sig-macc">
      <button class="sig-macc-btn" type="button" aria-expanded="false" aria-controls="sigMobileSub">일대일수업${CARET}</button>
      <div class="sig-macc-panel" id="sigMobileSub" hidden>
        <a href="${p}tutoring/">일대일수업 안내</a>
        <a href="${p}ged/index.html">검정고시</a>
        <a href="${p}learning/index.html">학습정보</a>
      </div>
    </div>
    <a href="${p}area/">지역별 과외</a>
    <a href="${p}conversation/index.html">글로벌회화</a>
    <a href="/coding/">코딩교육</a>
    <a class="sig-mobile-cta" href="${p}consult.html">무료 상담 신청</a>
  </nav>
</header>`;
const footer = p => `<footer class="site-footer">
  <div class="container">
    <div class="site-footer-top">
      <a href="${p}" class="site-footer-brand" aria-label="과외마루 홈"><img src="${p}images/logo.webp" alt="과외마루" loading="lazy" decoding="async"></a>
      <nav class="site-footer-links sj-footer-menu" aria-label="하단 메뉴">
        <a href="${p}#tuition">수업안내</a>
        <a href="${p}#reviews">학생후기</a>
        <a href="${p}#faq">자주 묻는 질문</a>
      </nav>
    </div>
    <p class="site-footer-info"><span>과외마루</span></p>
    <p class="sj-footer-legal"><a href="${p}privacy.html">개인정보처리방침</a></p>
    <p class="site-footer-copy">© 2026 과외마루. All rights reserved.</p>
  </div>
</footer>

<nav class="sig-float rg-float" aria-label="빠른 상담">
  <a class="rgf-consult" href="${p}consult.html" aria-label="상담 문의"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8.5L7 21v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 11.5h.01M12 11.5h.01M16.5 11.5h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg><span aria-hidden="true">상담</span></a>
  <a class="rgf-phone" href="tel:01058701109" aria-label="전화 상담 연결"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" fill="currentColor"/></svg><span aria-hidden="true">전화</span></a>
</nav>`;
const head = (p, m) => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.desc)}">
<meta name="robots" content="${m.robots || 'index,follow'}">
<link rel="canonical" href="${SITE}${m.path}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${m.path}">
<meta property="og:title" content="${esc(m.title)}">
<meta property="og:description" content="${esc(m.desc)}">
<meta property="og:image" content="${SITE}/${m.ogImg}">
<meta property="og:image:width" content="${m.ogW}">
<meta property="og:image:height" content="${m.ogH}">
<meta property="og:image:alt" content="${esc(m.ogAlt)}">
<meta property="og:site_name" content="과외마루">
<meta property="og:locale" content="ko_KR">
<meta name="theme-color" content="#102a4b">
<link rel="icon" href="${p}images/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="48x48" href="${p}images/favicon-48.png">
<link rel="apple-touch-icon" href="${p}images/apple-touch-icon.png">
<!-- ${m.note} -->
<script type="application/ld+json">
${JSON.stringify(m.ld, null, 2)}
</script>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${p}css/style.css?v=301">
<link rel="stylesheet" href="${p}css/school.css?v=771">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-JQ98E36W6G"></script>
<script src="${p}js/ga4-828.js"></script>
<link rel="stylesheet" href="${p}css/nav-841.css?v=841"><!-- [841차] 상단 메뉴 -->
<script src="${p}js/nav-841.js?v=841" defer></script>
</head>`;
const FAQ_JS = `<script>/* FAQ 아코디언: 하나만 열기 */document.addEventListener('toggle',function(e){var d=e.target;if(!d||!d.open||!d.matches||!d.matches('details[name="faqsc"]'))return;document.querySelectorAll('details[name="faqsc"][open]').forEach(function(o){if(o!==d)o.open=false;});},true);</script>`;

const SUBJ = [
  ['korean', '국어', '문학·독서·문법을 교과서 지문 중심으로 정리하고 서술형 답안을 연습합니다.'],
  ['english', '영어', '교과서 본문과 문법, 서술형·수행평가 말하기·쓰기를 함께 준비합니다.'],
  ['math', '수학', '공통수학과 선택과목 개념을 다지고 풀이 과정을 서술하는 연습을 합니다.'],
  ['science', '과학', '통합과학과 선택과목의 개념, 자료·탐구 문항 해석을 연습합니다.'],
  ['social', '사회·한국사', '통합사회·한국사 개념을 흐름으로 정리하고 자료 해석 문항을 연습합니다.'],
];
// [771차 보완] 지역 학습정보: 지역 글(학교 위치 기준) · 공통 글 2편
const REGION_POSTS = {
  'daegu/suseong': [['daegu-high1-math-applied', '']],
  'gyeonggi/seongnam/sunae-hs': [['bundang-sunae-jeongja-middle-math-applied', '중학생 대상 지역 글']],
  'gyeonggi/seongnam/naksaeng-hs': [['pangyo-middle-math-sign-errors', '중학생 대상 지역 글']],
};
// [771차 보완] 색인 공개 기준: 같은 지역 다른 학교 페이지와 본문 겹침(5글자 조각 자카드) 0.80 미만 + 다른 학교 페이지에 없는 고유 문장 10% 이상.
// 2026-12-23 측정에서 기준을 넘지 못한 학교는 보완 대상으로 noindex,follow(링크는 따라감). 학교별 고유 자료를 보완하면 측정 후 이 목록에서 뺀다.
const HOLD_INDEX = new Set(['bupyeong-hs', 'samsan-hs', 'gaepo-hs', 'apgujeong-hs', 'sunae-hs', 'naksaeng-hs', 'suseong-hs', 'siji-hs']);
const COMMON_POSTS = ['naesin-exam-4-weeks', 'high-school-5-grade-system'];
// [771차 보완] 기존 지역 고등학생 페이지에서 요약할 항목을 읽음(본문 복사 대신 제목·위치 정보만 사용)
const txt = h => String(h).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const areaSec = (f, id) => { try { const s = fs.readFileSync(f, 'utf8'); const m = s.match(new RegExp('<section[^>]*id="' + id + '"[\\s\\S]*?</section>')); return m ? m[0] : ''; } catch { return ''; } };
const h3s = sec => [...sec.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(x => txt(x[1]));
const h2of = sec => txt((sec.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [, ''])[1]);
function localOf(s, highFile) {
  const short = s.name.replace(/등학교$/, '');
  const cards = [...areaSec(highFile, 'needs').matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map(x => [txt(x[1]), txt(x[2])]);
  const re = new RegExp(short + '(?=[·,\\s]|가 |에 |$)');
  for (const [h, p] of cards) {
    if (/설립 구분/.test(h)) continue;
    const seg = p.split(/,\s*/).find(x => re.test(x)); if (!seg) continue;
    const dong = (seg.match(/^([가-힣0-9·]+동[0-9가]*)에/) || [, h])[1];
    const peers = (seg.match(/[가-힣A-Za-z]+고(?=[·,\s]|가 |$)/g) || []).filter(x => x !== short && !/동에/.test(x));
    return { dong, peers };
  }
  const gu = cards.find(([h]) => /구$/.test(h) && s.addr.includes(h));
  if (gu) return { dong: gu[0], area: gu[1].replace(/^.*?학교는\s*/, '').replace(/에 있습니다\.?$/, '') };
  return null;
}

function schoolPage(s) {
  const n = neisRaw[s.code] || {};
  const sido = s.sido, sgg = s.sgg, sggKo = sggName(sido, sgg), sidoKo = SIDO_SHORT[sido];
  const R = `${sidoKo} ${sggKo}`, Rfull = REG[`${sido}/${sgg}`];
  const N = s.name, type = `${s.fond} ${s.hsType}`, coedu = COEDU[s.coedu] || s.coedu;
  const eng = String(s.eng || '').toUpperCase();
  const imgBase = `images/thumb${s.path.replace(/\/$/, '')}`;
  const home = s.homepage ? (/^https?:\/\//.test(s.homepage) ? s.homepage : `http://${s.homepage}`) : '';
  const others = base.filter(b => b.sido === sido && b.sgg.includes(sgg)).map(b => b.name).sort((a, b) => a.localeCompare(b, 'ko'));
  const areaHigh = `${P}area/${sido}/${sgg}/high/`;
  const highFile = `area/${sido}/${sgg}/high/index.html`;
  const subjCards = SUBJ.map(([k, ko, d]) => {
    const f = `area/${sido}/${sgg}/${k}/index.html`, img = `images/thumb/area/${sido}/${sgg}/${k}.webp`;
    if (!fs.existsSync(f) || !fs.existsSync(img)) return '';
    const t = esc(title(f)), href = `${P}area/${sido}/${sgg}/${k}/`;
    return `      <li class="sc-subj"><a class="sc-subj-link" href="${href}" data-area="${sido}-${sgg}" data-topic="${k}"><img src="${P}${img}" alt="과외마루 ${t} 대표 이미지" width="540" height="540" loading="lazy" decoding="async"><span class="sc-subj-tag">지역별 과목 안내</span><span class="sc-subj-name">${t}</span></a><p>${d}</p></li>`;
  }).join('\n');
  const highSubj = SUBJ.map(([k, ko]) => [ko, `area/${sido}/${sgg}/high/${k}/index.html`]).filter(([, f]) => fs.existsSync(f));
  const regionPosts = REGION_POSTS[`${sido}/${sgg}/${s.path.split('/').filter(Boolean).pop()}`] || REGION_POSTS[`${sido}/${sgg}`] || [];
  const posts = [...regionPosts, ...COMMON_POSTS.map(x => [x, ''])].map(([slug, tag]) => `      <li><a href="${P}info/${slug}.html">${esc(title(`info/${slug}.html`))}${tag ? ` <span class="sc-post-tag">${tag}</span>` : ''}</a></li>`).join('\n');
  const years = areaSec(highFile, 'years'), yearPts = h3s(years), planPts = h3s(areaSec(highFile, 'plan'));
  const loc = localOf(s, highFile);
  const highTitle = esc(title(highFile));
  const locHtml = loc ? `과외마루 ${highTitle} 페이지의 학교 위치 안내에서 ${esc(N)}는 ${loc.peers ? (loc.dong.includes('·') ? `<strong>${esc(loc.dong)}</strong> 묶음의 학교로 소개됩니다${loc.peers.length ? `(함께 안내된 학교: ${esc(loc.peers.join('·'))})` : ''}` : `<strong>${esc(loc.dong)}</strong> 학교로 소개됩니다${loc.peers.length ? `(같은 동으로 함께 안내된 학교: ${esc(loc.peers.join('·'))})` : ''}`) : `<strong>${esc(loc.dong)}</strong> 학교로 안내됩니다`}.` : '';
  const typeNote = s.hsType === '자율고'
    ? `${N}는 NEIS 학교 유형이 <strong>자율고</strong>입니다. 자율고는 일반고와 과목 편성이 다를 수 있어, 학교 교육과정 편성 안내에서 학년별 과목을 먼저 확인한 뒤 과목별 계획을 세웁니다.`
    : `${N}는 NEIS 학교 유형이 <strong>${esc(s.hsType)}</strong>입니다. 고교학점제에서는 2·3학년 선택과목 편성이 학교마다 달라, 학교 편성표와 학생이 실제로 듣는 과목을 기준으로 수업 과목을 정합니다.`;
  const faqs = [
    [`${N} 학생도 1:1 내신과외를 받을 수 있나요?`, `네. 학년·과목·시험 일정을 상담에서 확인한 뒤 방문 또는 실시간 화상 1:1 수업으로 진행합니다. 방문은 ${Rfull} 안에서 사는 곳과 선생님 일정을 확인해 안내드립니다.`],
    [`${N} 시험 범위에 맞춰 수업하나요?`, `네. 학교가 안내한 평가계획과 시험 범위, 학생이 쓰는 교과서·부교재를 기준으로 계획합니다. 학교별 출제 경향이나 난이도는 단정해 안내하지 않습니다.`],
    [`스쿨핏 리포트를 ${N} 기준으로 받을 수 있나요?`, `스쿨핏 학교별 내신 리포트는 정규 과외수업 학생에게 제공하며, ${N} 리포트의 제공 여부와 범위는 상담 때 확인해 안내드립니다.`],
  ];
  const m = {
    path: s.path,
    robots: HOLD_INDEX.has(s.path.split('/').filter(Boolean).pop()) ? 'noindex,follow' : 'index,follow',
    title: `${N} 내신과외 | ${R} 고1·고2·고3 1:1 수업 | 과외마루`,
    desc: `${N}(${R}·${type}) 학생을 위한 1:1 내신과외. 학교 기본 정보와 ${sggKo} 고등학생 학습정보, 과목별 지역 안내, 스쿨핏 내신 리포트, 방문·실시간 화상수업을 안내합니다.`,
    ogImg: `${imgBase}.jpg`, ogW: 720, ogH: 720, ogAlt: `과외마루 ${N} 내신과외 대표 이미지`,
    note: `[771차] 학교별 내신과외 시범 페이지 (tools/school/pages.mjs 생성 · 직접 고치지 말고 생성기 수정) · 학교 정보 = NEIS 학교기본정보(기준일 ${NEIS_DATE}, 학교코드 ${s.code}) · 학교 로고·교표 미사용 · 학교와 제휴 관계 없음`,
    ld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', '@id': `${SITE}${s.path}#webpage`, url: `${SITE}${s.path}`, name: `${N} 내신과외`, description: `${N} 학생을 위한 과외마루 1:1 내신과외 안내`, inLanguage: 'ko-KR', datePublished: TODAY, dateModified: TODAY, isPartOf: { '@type': 'WebSite', name: '과외마루', url: `${SITE}/` } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: '홈', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: '학교별 내신과외', item: `${SITE}/school/` },
        { '@type': 'ListItem', position: 3, name: `${N} 내신과외`, item: `${SITE}${s.path}` }] },
      { '@type': 'Service', name: `${N} 내신과외`, serviceType: '고등학생 1:1 내신과외', provider: { '@type': 'Organization', name: '과외마루', url: `${SITE}/` }, areaServed: { '@type': 'Place', name: Rfull } },
      { '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ] },
  };
  const facts = [
    ['학교명', esc(N)],
    ['소재지', esc(s.addr)],
    ['설립 구분', esc(s.fond)],
    ['학교 유형', esc(s.hsType)],
    ['남녀 구분', esc(coedu)],
    ...(ymd(n.fondYmd) ? [['설립일', ymd(n.fondYmd)]] : []),
    ...(home ? [['학교 홈페이지', `<a href="${esc(home)}" rel="noopener" target="_blank">${esc(s.homepage.replace(/^https?:\/\//, '').replace(/\/$/, ''))} <span class="sr-only">(새 창)</span></a>`]] : []),
  ].map(([k, v]) => `        <div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n');
  const html = `${head(P, m)}
<body class="page-area page-region page-subarea page-subject gu-v2 vz297 page-school">

${header(P)}

<main id="top">

<section class="ar-hero rg-hero rg-hero-solid" aria-labelledby="scTitle">
  <div class="container">
    <ol class="breadcrumb ar-breadcrumb">
      <li><a href="${P}">홈</a></li>
      <li><a href="${P}school/">학교별 내신과외</a></li>
      <li><a href="${P}school/#${sido}">${sidoKo}</a></li>
      <li><a href="${P}school/#${sido}-${sgg}">${esc(sggKo)}</a></li>
      <li>${esc(N)}</li>
    </ol>
    <span class="ar-kicker">${esc(eng)}</span>
    <h1 id="scTitle" class="rgs-title"><span>${esc(N)}</span> <strong>내신과외</strong></h1>
    <p class="rgs-sub">${esc(R)} · ${esc(type)}<br>고1·고2·고3 1:1 내신 수업</p>
    <p class="rgs-desc">${esc(N)} 학교 평가계획과 시험 범위를 기준으로 과목별 1:1 수업을 계획합니다.</p>
    <div class="rgs-btns">
      <a class="ar-cta-btn rgs-btn" href="${P}consult.html">${esc(N)} 내신과외 상담 신청 <span aria-hidden="true">→</span></a>
    </div>
  </div>
</section>

<section class="page-section mt-bg-white" id="school-info" aria-labelledby="scInfoTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">SCHOOL INFO</div>
      <h2 id="scInfoTitle">${esc(N)} 기본 정보</h2>
      <p>공개된 학교 정보로 학교 유형과 위치를 확인하고, 수업 계획의 기준으로 삼습니다.</p>
    </div>
    <div class="sc-info">
      <figure class="sc-info-img"><img src="${P}${imgBase}.webp" alt="과외마루 ${esc(N)} 내신과외 대표 이미지" width="540" height="540" loading="lazy" decoding="async"></figure>
      <div class="sc-info-body">
      <dl class="sc-facts">
${facts}
      </dl>
      <p class="sc-type-note">${typeNote}</p>
      ${locHtml ? `<p class="sc-type-note sc-local">${locHtml}</p>` : ''}
      <p class="sc-source">출처: NEIS 교육정보 개방 포털 학교기본정보(기준일 ${NEIS_DATE}). 학교 사정에 따라 바뀔 수 있으니 최신 정보는 학교 홈페이지에서 확인해 주세요.</p>
      <p class="sc-source">과외마루는 ${esc(N)}와 제휴하거나 학교가 운영하는 프로그램이 아니며, 학생·학부모가 직접 신청하는 1:1 과외 수업입니다.</p>
      </div>
    </div>
  </div>
</section>

<section class="page-section mt-bg-blue" id="by-grade" aria-labelledby="scGradeTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">BY GRADE</div>
      <h2 id="scGradeTitle">고1·고2·고3 주요 학습 고민</h2>
      <p>2026학년도 기준 고1·고2는 2022 개정 교육과정·5등급 내신, 고3은 2015 개정 교육과정·9등급 내신입니다.</p>
    </div>
    <ul class="sc-grades">
      <li><b class="sc-grade-badge">고1</b><div><h3>첫 5등급 내신, 지필·수행 비율 파악</h3>${yearPts[0] ? `<p class="sc-grade-local">${esc(sggKo)} 안내: ${esc(yearPts[0].replace(/^고1\s*·\s*/, ''))}</p>` : ''}</div></li>
      <li><b class="sc-grade-badge">고2</b><div><h3>선택과목이 갈리고 평가가 몰리는 주</h3>${yearPts[1] ? `<p class="sc-grade-local">${esc(sggKo)} 안내: ${esc(yearPts[1].replace(/^고2\s*·\s*/, ''))}</p>` : ''}</div></li>
      <li><b class="sc-grade-badge">고3</b><div><h3>남은 내신과 모의고사의 비중 조절</h3>${yearPts[2] ? `<p class="sc-grade-local">${esc(sggKo)} 안내: ${esc(yearPts[2].replace(/^고3\s*·\s*/, ''))}</p>` : ''}</div></li>
    </ul>
    ${years ? `<p class="sc-center"><a class="sc-more" href="${areaHigh}#years">${esc(h2of(years))} 자세히 보기 <span aria-hidden="true">→</span></a></p>` : ''}
  </div>
</section>

<section class="page-section mt-bg-white" id="local-guide" aria-labelledby="scLocalTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">LOCAL GUIDE</div>
      <h2 id="scLocalTitle">${esc(sggKo)} 고등학생 학습정보 요약</h2>
      <p>과외마루 ${esc(sggKo)} 지역 페이지와 학습정보 글에서 고등학생에게 필요한 내용만 골라 연결했습니다.</p>
    </div>
    <div class="sc-guide">
      ${planPts.length ? `<article class="sc-guide-item"><h3>${esc(highTitle)}의 학습 점검 주제</h3><ul class="sc-guide-list">${planPts.map(x => `<li>${esc(x)}</li>`).join('')}</ul><a class="sc-more" href="${areaHigh}#plan">점검 방법 보기 <span aria-hidden="true">→</span></a></article>` : ''}
      <article class="sc-guide-item"><h3>고등학생 내신 학습정보</h3><ul class="sc-posts">
${posts}
      </ul></article>
    </div>
    <p class="sc-center sc-area-links"><a class="sc-more" href="${P}area/${sido}/${sgg}/">${esc(title(`area/${sido}/${sgg}/index.html`))} <span aria-hidden="true">→</span></a> <a class="sc-more" href="${areaHigh}">${highTitle} <span aria-hidden="true">→</span></a></p>
  </div>
</section>

<section class="page-section mt-bg-cream" id="subjects" aria-labelledby="scSubjTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">SUBJECTS</div>
      <h2 id="scSubjTitle">과목별 학습 방향</h2>
      <p>${esc(N)} 전용 과목 페이지는 아직 없어, ${esc(sggKo)} 지역별 과목 안내 페이지로 연결합니다.</p>
    </div>
    <ul class="sc-subjects">
${subjCards}
    </ul>
    ${highSubj.length ? `<p class="sc-center sc-area-links">${highSubj.map(([ko, f]) => `<a class="sc-more" href="${P}${path.dirname(f).replace(/\\/g, '/')}/">${esc(title(f))} <span aria-hidden="true">→</span></a>`).join(' ')}</p>` : ''}
  </div>
</section>

<section class="page-section mt-bg-white" id="learning-care" aria-labelledby="scCareTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">LEARNING CARE</div>
      <h2 id="scCareTitle">스쿨핏 내신분석과 회원 학습관리</h2>
    </div>
    <div class="sc-care">
      <article class="sc-care-item" id="schoolfit"><h3>스쿨핏 학교별 내신분석</h3><p>정규 과외수업 학생에게 학교별 평가계획·시험 범위·학기 일정을 정리한 리포트를 제공합니다. ${esc(N)} 리포트의 제공 여부와 범위는 상담 때 확인합니다.</p><a class="sc-more" href="${P}tutoring/#schoolfit">리포트 예시 보기 <span aria-hidden="true">→</span></a></article>
      <article class="sc-care-item" id="aptifit"><h3>앱티핏 AI 진로·적성검사</h3><p>15~20분 검사로 학과 TOP 5를 추천받아 고2 선택과목을 고를 때 참고합니다.</p><a class="sc-more" href="${P}#learning-system">학습관리 보기 <span aria-hidden="true">→</span></a></article>
      <article class="sc-care-item" id="online-study"><h3>온라인독서실 회원 혜택</h3><p>수업 회원은 추가 비용 없이 감독선생님이 있는 온라인독서실에서 순공시간을 기록합니다.</p><a class="sc-more" href="${P}#online-study">자세히 보기 <span aria-hidden="true">→</span></a></article>
    </div>
  </div>
</section>

<section class="page-section mt-bg-cream" id="nearby" aria-labelledby="scNearTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">NEARBY SCHOOLS</div>
      <h2 id="scNearTitle">${esc(sggKo)} 고등학교 내신과외</h2>
      <p>학교별 페이지가 있는 학교는 링크로, 나머지 학교는 ${highTitle} 페이지에서 상담하실 수 있습니다.</p>
    </div>
    <ul class="ar-topic-list sc-near">
${others.map(o => { const p2 = built.get(`${sido}|${o}`); return o === N ? `      <li><span class="ar-topic is-current" aria-current="page">${esc(o)}</span></li>` : p2 ? `      <li><a class="ar-topic is-school-link" href="${P}${p2.replace(/^\//, '')}">${esc(o)} 내신과외</a></li>` : `      <li><span class="ar-topic">${esc(o)}</span></li>`; }).join('\n')}
    </ul>
    <p class="sc-center sc-area-links"><a class="sc-more" href="${P}school/#${sido}-${sgg}">다른 지역 학교 찾기 <span aria-hidden="true">→</span></a></p>
  </div>
</section>

<section class="page-section rg-faq" id="faq" aria-labelledby="scFaqTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">PARENTS ASK</div>
      <h2 id="scFaqTitle">${esc(N)} 내신과외 자주 묻는 질문</h2>
    </div>
    <div class="rg-faq-grid vz-faq">
${faqs.map(([q, a]) => `      <details class="rg-faq-item vz-faq-item" name="faqsc">
        <summary><h3>${esc(q)}</h3><span class="vz-faq-sign" aria-hidden="true"></span></summary>
        <p>${esc(a)}</p>
      </details>`).join('\n')}
    </div>
  </div>
</section>

<section class="page-section sc-cta" id="consult" aria-labelledby="scCtaTitle">
  <div class="container">
    <h2 id="scCtaTitle">${esc(N)} 내신과외 무료 상담</h2>
    <p>방문과외는 ${esc(Rfull)}에서 사는 곳과 선생님 일정을 확인해 안내하고, 어려우면 실시간 화상으로 진행합니다. 상담 후 무료 시범수업으로 먼저 확인하실 수 있습니다.</p>
    <a class="ar-cta-btn sc-cta-btn" href="${P}consult.html">무료 상담·시범수업 신청 <span aria-hidden="true">→</span></a>
    <p class="sc-chip-label">과목을 정하셨다면 과목을 골라 신청하세요</p>
    <div class="sc-chips">
${SUBJ.map(([k, ko]) => `      <a href="${P}consult.html" data-consult-subject="${ko}">${ko} 상담</a>`).join('\n')}
    </div>
    <p class="sc-cta-price"><a href="${P}tutoring/#price">방문과외 수업료 확인하기 <span aria-hidden="true">→</span></a></p>
  </div>
</section>

</main>

${footer(P)}

<script src="${P}js/script.js"></script>
${FAQ_JS}
</body>
</html>
`;
  const out = s.path.replace(/^\//, '') + 'index.html';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, applyKakaoCta(html, out).html.replace(/\n/g, '\r\n'));
  return out;
}

// 탐색 데이터: 시·도 → 시·군·구 → 학교 이름 (페이지 있는 학교만 주소)
const idx = { note: '과외마루 학교 탐색 데이터 — 지역 페이지 학교 목록 기준. p = 학교별 페이지 주소(있는 학교만)', built: pilot.length, sido: [] };
for (const [sd, ko] of SIDO) {
  const rows = base.filter(b => b.sido === sd);
  const groups = {};
  for (const b of rows) { const g = sd === 'sejong' ? '' : b.sgg[0]; (groups[g] ??= []).push(b.name); }
  idx.sido.push({ id: sd, name: ko, full: REG[sd], sgg: Object.keys(groups).sort((a, b) => sggName(sd, a).localeCompare(sggName(sd, b), 'ko')).map(g => ({ id: g, name: g ? sggName(sd, g) : '세종시 전체', schools: groups[g].sort((a, b) => a.localeCompare(b, 'ko')).map(nm => { const p = built.get(`${sd}|${nm}`); return p ? { n: nm, p } : { n: nm }; }) })) });
}
fs.mkdirSync('school', { recursive: true });
fs.writeFileSync('school/school-index.json', JSON.stringify(idx));

// /school/ 탐색 페이지: 페이지가 있는 지역은 HTML로 바로 보이고(검색 없이도 이동), 스크립트가 전체 학교 목록·검색을 채움
const P0 = '../';
const staticSido = idx.sido.map(sd => {
  const withBuilt = sd.sgg.filter(g => g.schools.some(x => x.p));
  const total = sd.sgg.reduce((a, g) => a + g.schools.length, 0);
  return `      <details class="sc-sido" id="${sd.id}" data-sido="${sd.id}">
        <summary><span class="sc-sido-name">${sd.name}</span><span class="sc-count">고등학교 ${total}곳${withBuilt.length ? ` · 학교 페이지 ${withBuilt.reduce((a, g) => a + g.schools.filter(x => x.p).length, 0)}곳` : ''}</span></summary>
        <div class="sc-sgg-list">
${withBuilt.map(g => `          <details class="sc-sgg" id="${sd.id}-${g.id}"><summary>${esc(g.name)} <span class="sc-count">${g.schools.length}곳</span></summary><ul>${g.schools.filter(x => x.p).map(x => `<li><a class="is-school-link" href="${x.p.replace(/^\/school\//, '')}">${esc(x.n)} 내신과외</a></li>`).join('')}</ul></details>`).join('\n')}
        </div>
      </details>`;
}).join('\n');
const m0 = {
  path: '/school/',
  title: '학교별 내신과외 | 전국 고등학교 1:1 내신 수업 찾기 | 과외마루',
  desc: '시·도와 시·군·구, 학교 이름으로 고등학교를 찾아 학교별 내신과외 안내를 확인하세요. 학교 평가계획에 맞춘 국어·영어·수학·과학·사회·한국사 1:1 방문·실시간 화상수업을 상담할 수 있습니다.',
  ogImg: 'images/og-share-safe.jpg', ogW: 1200, ogH: 630, ogAlt: '과외마루 방문·화상 1:1 과외 - 초·중·고 맞춤수업 · 무료 상담',
  note: '[771차] 학교 탐색 페이지 (tools/school/pages.mjs 생성) · 전체 학교 이름은 school-index.json(지역 페이지 학교 목록 기준), 학교별 페이지가 있는 학교만 링크',
  ld: { '@context': 'https://schema.org', '@graph': [
    { '@type': 'CollectionPage', '@id': `${SITE}/school/#webpage`, url: `${SITE}/school/`, name: '학교별 내신과외', inLanguage: 'ko-KR', datePublished: TODAY, dateModified: TODAY, isPartOf: { '@type': 'WebSite', name: '과외마루', url: `${SITE}/` } },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: '학교별 내신과외', item: `${SITE}/school/` }] },
  ] },
};
const exploreHtml = `${head(P0, m0)}
<body class="page-area page-region page-subject gu-v2 vz297 page-school page-school-hub">

${header(P0)}

<main id="top">

<section class="ar-hero rg-hero rg-hero-solid" aria-labelledby="schTitle">
  <div class="container">
    <ol class="breadcrumb ar-breadcrumb">
      <li><a href="${P0}">홈</a></li>
      <li>학교별 내신과외</li>
    </ol>
    <span class="ar-kicker">SCHOOL TUTORING</span>
    <h1 id="schTitle" class="rgs-title"><span>학교별</span> <strong>내신과외</strong></h1>
    <p class="rgs-sub">다니는 고등학교를 찾아<br>학교 평가계획에 맞춘 1:1 내신 수업을 확인하세요</p>
    <form class="sc-search" role="search" onsubmit="return false">
      <label for="scQuery">학교 이름 검색</label>
      <div class="sc-search-row"><input id="scQuery" type="search" autocomplete="off" placeholder="예: 부평고, 수내고" aria-describedby="scSearchHelp"><span class="sc-search-ico" aria-hidden="true"></span></div>
      <p id="scSearchHelp" class="sc-search-help">학교 이름 일부만 입력해도 찾을 수 있습니다.</p>
    </form>
    <div id="scResults" class="sc-results" aria-live="polite"></div>
  </div>
</section>

<section class="page-section mt-bg-white" id="regions" aria-labelledby="schRegTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">FIND BY REGION</div>
      <h2 id="schRegTitle">시·도 → 시·군·구 → 학교 선택</h2>
      <p>학교별 페이지는 시범 학교 ${pilot.length}곳부터 차례로 열고 있습니다. 아직 페이지가 없는 학교는 지역 고등학생과외 페이지에서 상담하실 수 있습니다.</p>
    </div>
    <div class="sc-region-list" id="scRegionList">
${staticSido}
    </div>
  </div>
</section>

<section class="page-section mt-bg-cream" id="about" aria-labelledby="schAboutTitle">
  <div class="container">
    <div class="section-head center">
      <div class="kicker">HOW IT WORKS</div>
      <h2 id="schAboutTitle">학교별 내신과외 페이지에서 확인하는 것</h2>
    </div>
    <ol class="ar-steps mt-steps">
      <li class="ar-step">${ico('search')}<h3>학교 기본 정보</h3><p>공개된 학교 정보로 학교 유형과 위치를 확인합니다.</p></li>
      <li class="ar-step">${ico('chart')}<h3>학년별 학습 방향</h3><p>고1·고2·고3의 교육과정과 내신 체제에 맞춰 계획합니다.</p></li>
      <li class="ar-step">${ico('cal')}<h3>내신 대비 순서</h3><p>학교 평가계획과 시험 범위를 기준으로 준비합니다.</p></li>
      <li class="ar-step">${ico('book')}<h3>과목·학습관리</h3><p>과목별 수업과 스쿨핏·앱티핏·온라인독서실을 안내합니다.</p></li>
    </ol>
    <p class="mt-note">과외마루는 각 학교와 제휴한 프로그램이 아니며, 학생·학부모가 직접 신청하는 1:1 과외 수업입니다.</p>
  </div>
</section>

<section class="page-section sc-cta" id="consult" aria-labelledby="schCtaTitle">
  <div class="container">
    <h2 id="schCtaTitle">우리 학교 내신과외 무료 상담</h2>
    <p>학교 이름과 학년, 과목을 알려 주시면 수업 방식과 선생님 배정을 상담해 드립니다.</p>
    <a class="ar-cta-btn sc-cta-btn" href="${P0}consult.html">무료 상담·시범수업 신청 <span aria-hidden="true">→</span></a>
  </div>
</section>

</main>

${footer(P0)}

<script src="${P0}js/script.js"></script>
<script src="${P0}js/school-explore.js?v=771"></script>
</body>
</html>
`;
fs.writeFileSync('school/index.html', applyKakaoCta(exploreHtml, 'school/index.html').html.replace(/\n/g, '\r\n'));

const outs = pilot.map(schoolPage);
console.log('학교 페이지', outs.length, '· 탐색 페이지 school/index.html · 탐색 데이터', idx.sido.reduce((a, s) => a + s.sgg.reduce((b, g) => b + g.schools.length, 0), 0), '개교');
outs.forEach(o => console.log(' ', o));
