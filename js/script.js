/* [97차] 상담 접수 → Make Webhook → Discord 상담문의 채널
   Make 시나리오의 Custom webhook 주소(https://hook.○○○.make.com/...)를 아래 따옴표 안에 붙여 넣으세요.
   주소 형식이 맞지 않으면 네트워크 요청 없이 '연결되지 않았습니다' 안내만 표시합니다.
   [224차] 구 Google Sheets(Apps Script) 접수 경로·CONSULT_API_URL 삭제 — 상담 접수는 Make 단일 경로 (되돌리기: backup/224차수정전/script.js)
   ※ Discord Webhook 주소는 홈페이지에 넣지 말고 Make 시나리오 안에서만 사용하세요. */
const MAKE_WEBHOOK_URL = "https://hook.eu1.make.com/pmov2v7wclcd95n8esvydrp6c16tadel";

/* [221차] GA4 상담 전환 추적 설정
   · ANALYTICS_ENABLED = false 이면 Google 태그를 불러오지 않고 아무것도 전송하지 않습니다([454차] 이후 아래 모듈은 JOURNEY_IN_MESSAGE 때문에 탭 기록만 동작, Google 전송은 없음).
     개인정보처리방침·동의 문구 확정과 운영 승인 후에만 true 로 바꾸세요.
   · ATTRIBUTION_TO_MAKE = false 이면 Make 전송 데이터는 기존 11개 필드 그대로입니다.
     Make 테스트 시나리오에서 신규 필드(landing_page 등) 수신을 확인한 뒤에만 true 로 바꾸세요.
   · 되돌리기: 두 값을 false 로 두면 [221차] 이전과 같은 동작입니다. */
const GA4_ID = "G-JQ98E36W6G";
const ANALYTICS_ENABLED = false;
const ATTRIBUTION_TO_MAKE = false;
/* [454차] 상담 접수 경로를 기존 message 끝 [접수 경로] 블록으로만 전달 (새 Make 필드 없음 · 기존 12개 필드 그대로 · GA4는 계속 꺼짐)
   · 아래 [221차] 모듈의 탭 단위 sessionStorage 기록(최초 방문·상담 클릭)만 사용 · false 로 두면 [접수 경로] 블록 없이 이전과 같음 */
const JOURNEY_IN_MESSAGE = true;
/* [755차] GA4 분석 동의(Google 동의 모드 v2 Basic 방식) — ANALYTICS_ENABLED = true 일 때만 동작
   · 동의 전·거부 시: Google 태그(gtag.js)를 불러오지 않음 = Google로 가는 요청 0건 · 동의 후에만 불러옴(광고·개인화·Google 신호 끔)
   · 선택은 이 브라우저 localStorage 'sig_analytics_consent'에 {v, c, x, t, e}로 저장 · 아래 판 번호를 바꾸면 다시 묻습니다(처리방침 분석 항목을 바꿀 때)
   · 동의 = 분석 쿠키 동의 + 국외 이전(Google LLC) 별도 확인란(x:1)이 모두 있어야 성립 · 동의·거부 기록은 60일 뒤 만료 → 다시 묻습니다
   · 분석 쿠키(_ga·_ga_*) 만료 60일(cookie_expires)·방문 때마다 연장 안 함(cookie_update:false)
   · 하단(푸터) '분석 쿠키 설정' 버튼으로 언제든 동의·철회 · 철회하면 즉시 전송 중지(ga-disable)·_ga·_ga_* 쿠키 삭제·완료 안내 · 다른 탭도 storage 이벤트·전송 직전 재확인으로 함께 멈춤
   · UTM: 아래 허용 목록에 있는 값만 GA4 page_location에 남김(빈 목록 = 모두 제거) · 운영자 승인 값만 추가 */
const ANALYTICS_CONSENT_VERSION = '2026-12-18';
const UTM_ALLOW = { utm_source: [], utm_medium: [], utm_campaign: [] };
const ANALYTICS_CONSENT_DAYS = 60;

/* [221차] 상담 전환 추적 모듈 (window.sigTrack)
   · 클릭 추적: 문서 전체 이벤트 위임 — 상담(consult.html)·전화(tel:)·카카오(open/pf.kakao.com) 링크의 기존 목적지·동작은 바꾸지 않음
   · 유입 기록: sessionStorage(탭 단위) — 최초 랜딩 경로·유입 도메인·utm 3종 / 마지막 상담 클릭 페이지·CTA 유형. URL 쿼리·해시 제거, 민감 경로 제외
   · GA4 전송값은 허용 목록 키만, 개인정보(이름·전화·학교·입력값·전체 URL·웹훅 주소) 없음
   · 모든 처리는 try/catch — 추적 오류·저장소 차단이 상담폼·전화·카카오 기능을 막지 않음 */
(function () {
  var noop = function () {};
  window.sigTrack = { event: noop, lead: noop, attribution: function () { return null; } };
  var ACTIVE = (typeof ANALYTICS_ENABLED !== 'undefined' && ANALYTICS_ENABLED === true) || (typeof ATTRIBUTION_TO_MAKE !== 'undefined' && ATTRIBUTION_TO_MAKE === true) || (typeof JOURNEY_IN_MESSAGE !== 'undefined' && JOURNEY_IN_MESSAGE === true);
  if (!ACTIVE || window.__sigTrackInit) return;
  window.__sigTrackInit = true;
  try {
    var GA_READY = ANALYTICS_ENABLED === true && /^G-[A-Z0-9]{4,}$/.test(String(GA4_ID));
    var GA_ON = false; /* [755차] 동의 후 태그를 불러온 뒤에만 true · 철회하면 false */
    var KEY_CONSENT = 'sig_analytics_consent';
    var getConsent = function () {
      try {
        var v = JSON.parse(localStorage.getItem(KEY_CONSENT) || 'null');
        if (!v || v.v !== ANALYTICS_CONSENT_VERSION || typeof v.e !== 'number' || Date.now() > v.e) return null; /* 판이 다르거나 60일 지나면 다시 묻기 */
        if (v.c === 'granted') return v.x === 1 ? 'granted' : null;
        return v.c === 'denied' ? 'denied' : null;
      } catch (e) { return null; }
    };
    var setConsent = function (c) {
      try {
        var now = Date.now(), r = { v: ANALYTICS_CONSENT_VERSION, c: c, t: new Date(now).toISOString().slice(0, 10), e: now + ANALYTICS_CONSENT_DAYS * 864e5 };
        if (c === 'granted') r.x = 1; /* 국외 이전 확인란에 체크한 경우만 */
        localStorage.setItem(KEY_CONSENT, JSON.stringify(r));
      } catch (e) {}
    };
    var KEY_LP = 'sig_lp', KEY_CTA = 'sig_cta';
    var ssGet = function (k) { try { var v = sessionStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
    var ssSet = function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
    /* 경로만 (쿼리·해시 제거) · 민감 경로 제외 · 100자 */
    var cleanPath = function (p) {
      p = String(p || '/').split(/[?#]/)[0];
      try { p = decodeURI(p); } catch (e) {}
      if (/(^|\/)(backup|tools|docs)(\/|$)/i.test(p) || /@/.test(p) || /\d{7,}/.test(p)) return '(excluded)';
      return p.slice(0, 100);
    };
    var cleanRef = function () {
      try {
        if (!document.referrer) return 'direct';
        var h = new URL(document.referrer).hostname;
        return h === location.hostname ? 'internal' : h.slice(0, 60);
      } catch (e) { return 'unknown'; }
    };
    var cleanText = function (v) {
      v = String(v == null ? '' : v).slice(0, 100);
      if (/@/.test(v) || /\d{7,}/.test(v.replace(/[\s.-]/g, ''))) return '(excluded)';
      return v;
    };
    var utm = function () {
      var o = {};
      try {
        var q = new URLSearchParams(location.search);
        ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
          var v = q.get(k);
          if (v) { v = v.replace(/[^A-Za-z0-9_.\-가-힣]/g, '').slice(0, 50); if (v && !/\d{7,}/.test(v)) o[k] = v; }
        });
      } catch (e) {}
      return o;
    };
    var PAGE = cleanPath(location.pathname);
    var IS_CONSULT = /\/consult\.html$/.test(location.pathname);
    /* 최초 랜딩 (탭에서 한 번만) · [454차] 다른 사이트에서 새로 들어오거나 utm이 붙은 주소로 들어오면 그 방문을 새 '첫 방문'으로 기록 */
    var curRef = cleanRef(), curUtm = utm(), hasUtm = false;
    for (var uk in curUtm) hasUtm = true;
    var lp0 = ssGet(KEY_LP);
    if (!lp0 || hasUtm || (curRef !== 'internal' && curRef !== 'direct' && curRef !== 'unknown' && !(lp0.path === PAGE && lp0.ref === curRef))) {
      var lp = { path: PAGE, ref: curRef, t: Date.now() };
      for (var k in curUtm) lp[k] = curUtm[k];
      ssSet(KEY_LP, lp);
    }
    /* [454차] 상담 클릭 기록은 '바로 앞 페이지에서 누른 상담 링크' 하나만 유효 — 상담 페이지가 아닌 페이지가 열리면(뒤로가기 복원 포함) 이전 클릭 기록을 지움 */
    var clearCta = function () { try { sessionStorage.removeItem(KEY_CTA); } catch (e) {} };
    if (!IS_CONSULT) {
      clearCta();
      window.addEventListener('pageshow', function (ev) { if (ev.persisted) clearCta(); });
    }
    /* [755차] GA4 — 사업 분류·버튼 위치 등 정해진 값(허용 목록)만 전송 · 입력값·이름·연락처·학교·상담 내용·주소 쿼리 전송 없음 */
    var SERVICE_TYPES = { tutoring: 1, ged: 1, english: 1, japanese: 1, other_conversation: 1, coding: 1, learning_info: 1, common: 1 };
    /* [755차] 신청서에서 실제로 고른 사업(inquiry_service) — 과목 버튼 이름만 아래 고정값으로 바꿈 · 직접 입력한 글자·원문은 보내지 않음 */
    var INQUIRY_TYPES = { tutoring: 1, ged: 1, english: 1, japanese: 1, other_conversation: 1, coding: 1, multiple: 1, unknown: 1 };
    var SUBJECT_TO_SERVICE = { '국어': 'tutoring', '영어': 'tutoring', '수학': 'tutoring', '과학': 'tutoring', '사회·한국사': 'tutoring', '영어회화': 'english', '일본어': 'japanese', '중국어': 'other_conversation', '한국어·한글': 'other_conversation', '코딩': 'coding', '검정고시': 'ged' };
    var inquiryOf = function (list) {
      var found = {}, n = 0, last = 'unknown';
      for (var i = 0; list && i < list.length; i++) { var v = SUBJECT_TO_SERVICE[String(list[i]).trim()]; if (v && !found[v]) { found[v] = 1; n++; last = v; } }
      return n > 1 ? 'multiple' : last;
    };
    var PAGE_TYPES = { home: 1, service: 1, grade: 1, subject: 1, area: 1, info: 1, learning: 1, consult: 1, other: 1 };
    var METHODS = { online_form: 1, phone: 1, kakao: 1 };
    var POSITIONS = { top: 1, body: 1, bottom: 1, floating: 1 };
    var REF_SOURCES = { naver: 1, naver_blog: 1, google: 1, bing: 1, chatgpt: 1, gemini: 1, perplexity: 1, copilot: 1, other: 1, direct: 1, internal: 1 };
    /* 사업 분류: 페이지 경로 기준(신청서에서 고른 과목과 무관) · 지역 코딩 페이지는 코딩, 그 밖의 지역·학년·과목 페이지는 교과과외 */
    var serviceOf = function (p) {
      p = String(p || '');
      if (/^\/ged\//.test(p) || /^\/program\/geomjeong/.test(p) || /^\/area\/.+\/ged\//.test(p)) return 'ged';
      if (/^\/english\//.test(p)) return 'english';
      if (/^\/conversation\/japanese\//.test(p)) return 'japanese';
      if (/^\/conversation\//.test(p) || /^\/program\/conversation/.test(p)) return 'other_conversation';
      if (/^\/coding\//.test(p) || /^\/program\/coding/.test(p) || /^\/area\/.+\/coding\//.test(p)) return 'coding';
      if (/^\/(info|learning)\//.test(p) || p === '/info.html') return 'learning_info';
      if (/^\/(tutoring|grade|subject|area)\//.test(p)) return 'tutoring';
      return 'common';
    };
    var pageTypeOf = function (p) {
      p = String(p || '');
      if (p === '/' || p === '/index.html') return 'home';
      if (/\/consult\.html$/.test(p)) return 'consult';
      if (/^\/info\//.test(p)) return 'info';
      if (/^\/learning\//.test(p)) return 'learning';
      if (/^\/area\//.test(p)) return 'area';
      if (/^\/grade\//.test(p)) return 'grade';
      if (/^\/subject\//.test(p)) return 'subject';
      if (/^\/(tutoring|ged|english|conversation|coding|program)\//.test(p)) return 'service';
      return 'other';
    };
    /* 유입 구분: referrer 호스트만 사용 · referrer 없음 = direct(AI 유입으로 보지 않음) */
    var refSourceOf = function () {
      try {
        if (!document.referrer) return 'direct';
        var h = new URL(document.referrer).hostname.toLowerCase();
        if (h === location.hostname) return 'internal';
        if (/(^|\.)blog\.naver\.com$/.test(h)) return 'naver_blog';
        if (/(^|\.)naver\.com$/.test(h)) return 'naver';
        if (h === 'gemini.google.com') return 'gemini';
        if (/^(www\.)?google\.[a-z.]{2,8}$/.test(h)) return 'google';
        if (h === 'copilot.microsoft.com') return 'copilot';
        if (/(^|\.)bing\.com$/.test(h)) return 'bing';
        if (h === 'chatgpt.com' || h === 'chat.openai.com') return 'chatgpt';
        if (/(^|\.)perplexity\.ai$/.test(h)) return 'perplexity';
        return 'other';
      } catch (e) { return 'other'; }
    };
    /* GA4 page_location: 경로(정리본) + 허용 목록 UTM만 · page_referrer: 다른 사이트는 도메인까지만, 같은 사이트는 정리된 경로 */
    var gaLocation = function () {
      var q = [];
      try {
        var sp = new URLSearchParams(location.search);
        ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
          var v = sp.get(k), list = UTM_ALLOW[k] || [];
          if (v && list.indexOf(v) >= 0) q.push(k + '=' + encodeURIComponent(v));
        });
      } catch (e) {}
      return location.origin + (PAGE === '(excluded)' ? '/' : PAGE) + (q.length ? '?' + q.join('&') : '');
    };
    var gaReferrer = function () {
      try {
        if (!document.referrer) return '';
        var r = new URL(document.referrer);
        return r.origin === location.origin ? r.origin + cleanPath(r.pathname) : r.origin + '/';
      } catch (e) { return ''; }
    };
    var ALLOW = { service_type: SERVICE_TYPES, inquiry_service: INQUIRY_TYPES, consult_method: METHODS, button_position: POSITIONS, page_type: PAGE_TYPES, ref_source: REF_SOURCES, page_path: 'path', form_id: 'id', field: 'id' };
    var send = function (name, params) {
      if (!GA_ON || window['ga-disable-' + GA4_ID]) return;
      if (getConsent() !== 'granted') { revokeGA(); return; } /* 다른 탭에서 철회했거나 기록이 만료된 경우 → 이 탭도 즉시 중지 */
      var p = {};
      for (var key in params) {
        var rule = ALLOW[key], v = params[key];
        if (!rule || v == null) continue;
        if (rule === 'path') { v = cleanPath(v); if (v === '(excluded)') continue; }
        else if (rule === 'id') { v = String(v); if (!/^[a-z_]{1,30}$/.test(v)) continue; }
        else if (!rule[v]) continue;
        p[key] = v;
      }
      p.send_to = GA4_ID;
      window.gtag('event', name, p);
    };
    var loadGA = function () {
      if (!GA_READY || GA_ON) return;
      try {
        window['ga-disable-' + GA4_ID] = false;
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
        /* Basic 방식: 동의한 뒤에만 이 코드가 실행됨 · 광고 관련 3종은 계속 거부 */
        window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
        if (!window.__sigGaLoaded) {
          window.__sigGaLoaded = true;
          var s = document.createElement('script');
          s.async = true;
          s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID);
          document.head.appendChild(s);
          window.gtag('js', new Date());
        } else {
          window.gtag('consent', 'update', { analytics_storage: 'granted' });
        }
        /* 자동 page_view 끔 → 정리된 위치로 한 번만 수동 전송 · Google 신호·광고 개인화 끔 */
        window.gtag('config', GA4_ID, {
          send_page_view: false,
          cookie_expires: ANALYTICS_CONSENT_DAYS * 24 * 60 * 60, /* 60일 = 5,184,000초 */
          cookie_update: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_location: gaLocation(),
          page_referrer: gaReferrer()
        });
        GA_ON = true;
        if (!window.__sigPageViewSent) {
          window.__sigPageViewSent = true;
          send('page_view', { page_path: PAGE, page_type: pageTypeOf(PAGE), service_type: serviceOf(PAGE), ref_source: refSourceOf() });
        }
      } catch (e) { GA_ON = false; }
    };
    var deleteGaCookies = function () {
      try {
        var host = location.hostname, doms = ['', host, '.' + host];
        var parts = host.split('.'); if (parts.length > 2) doms.push('.' + parts.slice(-3).join('.'), '.' + parts.slice(-2).join('.'));
        document.cookie.split(';').forEach(function (c) {
          var n = c.split('=')[0].trim();
          if (n === '_ga' || n.indexOf('_ga_') === 0) doms.forEach(function (d) { document.cookie = n + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : ''); });
        });
      } catch (e) {}
    };
    var revokeGA = function () {
      GA_ON = false;
      window['ga-disable-' + GA4_ID] = true; /* 이미 불러온 태그도 더 보내지 않음 */
      try { if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }); } catch (e) {}
      deleteGaCookies();
    };
    /* 다른 탭에서 동의·철회하면 이 탭도 같은 상태로 */
    try {
      window.addEventListener('storage', function (ev) {
        if (ev.key !== KEY_CONSENT && ev.key !== null) return;
        var c = getConsent();
        if (c !== 'granted' && GA_ON) revokeGA();
        if (c && window.__sigConsentClose) window.__sigConsentClose();
        if (c === 'granted' && GA_READY && !GA_ON) loadGA();
      });
    } catch (e) {}
    var attribution = function () {
      var lp2 = ssGet(KEY_LP) || {}, c = ssGet(KEY_CTA) || {};
      return {
        landing_page: lp2.path || 'unknown', landing_ref: lp2.ref || 'unknown',
        cta_page: c.page || 'unknown', cta_type: c.type || 'unknown',
        utm_source: lp2.utm_source || '', utm_medium: lp2.utm_medium || '', utm_campaign: lp2.utm_campaign || ''
      };
    };
    /* 클릭 위임 (기존 목적지·기본 동작 유지 · 같은 링크 1초 안 반복 무시) */
    var last = { el: null, t: 0 };
    var ctaType = function (a) {
      if (a.closest('.sig-mobile-menu')) return 'mobile_menu'; /* [454차] 모바일 메뉴는 헤더 안에 있어 먼저 구분 */
      if (a.closest('.sig-header')) return 'header';
      if (a.closest('.sig-float')) return a.closest('.rg-float') ? 'float' : 'auto_float';
      if (a.closest('.ar-hero, .rg-hero, .hero, .tu-hero, .page-hero')) return 'hero';
      if (a.closest('.ar-cta, .mt-midcta')) return 'cta_section';
      if (a.closest('.consult-quick, .consult-guide')) return 'consult_page';
      return 'body';
    };
    /* [755차] GA4 버튼 위치 4가지: 상단(헤더·모바일 메뉴·대문) / 플로팅(고정 위치 요소 안) / 하단(푸터·마지막 상담 영역) / 본문 */
    var positionOf = function (a, type) {
      try {
        for (var el = a; el && el !== document.body; el = el.parentElement) { var ps = getComputedStyle(el).position; if (ps === 'fixed') return 'floating'; }
      } catch (e) {}
      if (type === 'float' || type === 'auto_float') return 'floating';
      if (type === 'header' || type === 'mobile_menu' || type === 'hero') return 'top';
      if (a.closest('footer, .site-footer, .cta-band, .sj-trial')) return 'bottom';
      return 'body';
    };
    /* [454차] 버튼 문구: aria-label 또는 보이는 글자 · 줄바꿈·제어문자 제거 · 40자 · 메일 주소·긴 숫자가 있으면 기록하지 않음 */
    var ctaLabel = function (a) {
      var v = String(a.getAttribute('aria-label') || a.textContent || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
      return cleanText(v);
    };
    var onLink = function (e, aux) {
      try {
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        var href = a.getAttribute('href') || '', name = null, url = null;
        if (/^tel:/i.test(href)) name = 'click_call';
        else if (/^https?:\/\/(open|pf)\.kakao\.com\//i.test(href)) name = 'click_kakao';
        else { url = new URL(a.href, location.href); if (url.origin === location.origin && /\/consult\.html$/.test(url.pathname)) name = 'click_consult'; }
        if (!name) return;
        var now = Date.now();
        if (!aux && last.el === a && now - last.t < 1000) return;
        last = { el: a, t: now };
        var type = ctaType(a);
        /* [454차] 상담 링크만 기록(전화·카카오·그 밖의 클릭은 저장하지 않음) · 상담 페이지 안의 클릭은 기존 출처를 덮어쓰지 않음
           · 새 탭·새 창으로 여는 클릭(가운데 버튼·Ctrl/⌘/Shift·target=_blank)은 이어진 신청서인지 확실하지 않아 '새 탭'으로만 표시 */
        if (name === 'click_consult' && !IS_CONSULT) {
          var newTab = !!aux || e.ctrlKey || e.metaKey || e.shiftKey || (a.target && a.target !== '_self');
          /* [시안] 버튼에 고정된 과목 식별값(data-consult-subject, 신청서 관심 과목 버튼 값과 같은 글자)이 있으면 함께 기록 — 신청서 prefillSubject가 사용 · 한글·영문·가운데점 20자까지만 */
          var subj = String(a.getAttribute('data-consult-subject') || '').trim();
          if (!/^[가-힣A-Za-z·]{1,20}$/.test(subj)) subj = '';
          ssSet(KEY_CTA, { page: PAGE, type: type, label: ctaLabel(a), subject: subj, newTab: newTab, t: now });
        }
        /* [755차] 클릭 1번 = 이벤트 1개 · 전화·카카오 클릭은 '접수'가 아님(generate_lead 아님) · 무료 시범·체험 문구 상담 버튼은 trial_click */
        if (!aux && !(name === 'click_consult' && IS_CONSULT)) {
          var gaName = name === 'click_call' ? 'phone_click' : name === 'click_kakao' ? 'kakao_click' : (/시범|체험/.test(ctaLabel(a)) ? 'trial_click' : 'consult_click');
          send(gaName, { consult_method: name === 'click_call' ? 'phone' : name === 'click_kakao' ? 'kakao' : 'online_form', button_position: positionOf(a, type), service_type: serviceOf(PAGE), page_type: pageTypeOf(PAGE), page_path: PAGE });
        }
      } catch (err) {}
    };
    document.addEventListener('click', function (e) { onLink(e, false); }, true);
    document.addEventListener('auxclick', function (e) { if (e.button === 1) onLink(e, true); }, true);
    /* [454차] 상담 페이지가 열릴 때 한 번 판정: 바로 앞 페이지(같은 사이트 referrer 경로)·30분 안일 때만 그 클릭을 이번 신청의 출처로 인정 · [465차] 진단 신청 화면 삭제로 신청 화면 비교 없음 */
    var JOURNEY_MAX_MS = 30 * 60 * 1000;
    var entry = null;
    if (IS_CONSULT) {
      entry = { clickPage: '', clickType: '', clickLabel: '', clickSubject: '', status: 'none' };
      try {
        var c0 = ssGet(KEY_CTA), refPath = '';
        try { var r0 = new URL(document.referrer); if (r0.origin === location.origin) refPath = cleanPath(r0.pathname); } catch (e) {}
        if (c0 && refPath && c0.page === refPath && Date.now() - (c0.t || 0) < JOURNEY_MAX_MS) {
          if (c0.newTab) entry.status = 'newtab';
          else entry = { clickPage: c0.page, clickType: c0.type || '', clickLabel: c0.label || '', clickSubject: c0.subject || '', status: 'ok' };
        }
      } catch (e) {}
    }
    /* [755차] consult_form_start: 상담 신청서 칸을 처음 건드릴 때 한 번 · 어느 칸인지·입력값은 보내지 않음 */
    if (IS_CONSULT) {
      var formStarted = false;
      var onStart = function (e) {
        try {
          if (formStarted || !e.target || !e.target.closest || !e.target.closest('#consultForm')) return;
          formStarted = true;
          var sp = entry && entry.status === 'ok' && entry.clickPage ? entry.clickPage : '';
          send('consult_form_start', { form_id: 'consult', consult_method: 'online_form', service_type: sp ? serviceOf(sp) : 'common', page_type: 'consult', page_path: PAGE });
        } catch (err) {}
      };
      document.addEventListener('focusin', onStart, true);
      document.addEventListener('change', onStart, true);
    }
    /* [755차] 분석 동의 안내(맨 위 띠, 고정 위치 아님 → 상담 버튼·하단 띠를 가리지 않음) + 하단 '분석 쿠키 설정' 버튼 · ANALYTICS_ENABLED = true 일 때만 */
    if (GA_READY) {
      var uiCss = function () {
        if (document.getElementById('sigConsentCss')) return;
        var st = document.createElement('style'); st.id = 'sigConsentCss';
        st.textContent = '.sig-consent{background:#fbf6ec;border-bottom:1px solid #e8dcc4;color:#26364d;font-size:15px;line-height:1.6}' +
          '.sig-consent-in{max-width:1200px;margin:0 auto;padding:12px 20px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px}' +
          '.sig-consent p{margin:0;flex:1 1 420px;word-break:keep-all}.sig-consent a{color:#102a4b;font-weight:700;text-decoration:underline;text-underline-offset:3px}' +
          '.sig-consent-btns{display:flex;gap:8px;flex-wrap:wrap}.sig-consent button,.sig-consent-set{min-height:44px;padding:8px 18px;border-radius:999px;font:inherit;font-weight:700;cursor:pointer}' +
          '.sig-consent .yes{background:#102a4b;color:#fff;border:1px solid #102a4b}.sig-consent .no{background:#fff;color:#102a4b;border:1px solid #102a4b}' +
          '.sig-consent button:focus-visible,.sig-consent-set:focus-visible{outline:3px solid #8a642d;outline-offset:2px}' +
          '.sig-consent-x{flex:1 1 100%;margin:0;font-size:14px}.sig-consent-x summary{cursor:pointer;font-weight:700;color:#102a4b;min-height:44px;display:inline-flex;align-items:center;gap:6px;list-style:none;text-decoration:underline;text-underline-offset:3px}.sig-consent-x summary::-webkit-details-marker{display:none}.sig-consent-x summary::before{content:"▸";text-decoration:none;display:inline-block}.sig-consent-x[open] summary::before{content:"▾"}' +
          '.sig-consent-x ul{margin:6px 0 4px;padding-left:20px}.sig-consent-x li{margin:2px 0;word-break:keep-all;overflow-wrap:anywhere}' +
          '.sig-consent-ck{flex:1 1 100%;display:flex;gap:8px;align-items:flex-start;font-size:14px;font-weight:600;cursor:pointer;word-break:keep-all}.sig-consent-ck input{width:20px;height:20px;margin:3px 0 0;flex:none;accent-color:#102a4b}' +
          '.sig-consent-err{flex:1 1 100%;margin:0;color:#a3261b;font-size:14px;font-weight:700}.sig-consent-err:empty{display:none}' +
          '.sig-consent-msg{display:block;margin:4px 0 0;font-size:14px;font-weight:700}.sig-consent-msg:empty{display:none}' +
          '.sig-consent-set{display:inline-flex;align-items:center;min-height:44px;margin:4px 0 0 10px;padding:4px 10px;background:none;border:0;color:inherit;font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:3px;opacity:.85}' +
          '.sig-c-short{display:none}' +
          '@media (max-width:640px){.sig-consent{font-size:14px;line-height:1.5}.sig-consent-in{padding:8px 14px;gap:4px 12px}.sig-c-long{display:none}.sig-c-short{display:inline}.sig-consent-btns{width:100%}.sig-consent button{flex:1;min-height:44px;padding:6px 12px}}@media (max-width:360px){.sig-consent button{padding:8px 10px;font-size:14px}.sig-consent .yes{flex:1.6}}';
        document.head.appendChild(st);
      };
      var bar = null;
      var closeBar = function () { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); bar = null; };
      window.__sigConsentClose = closeBar;
      var showBar = function (focus) {
        if (bar) return;
        uiCss();
        bar = document.createElement('div');
        bar.className = 'sig-consent'; bar.id = 'sigConsent';
        bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '분석 쿠키 사용 동의');
        var pv = /\/privacy\.html$/.test(location.pathname) ? '' : '/privacy.html';
        bar.innerHTML = '<div class="sig-consent-in"><p><span class="sig-c-long">(선택) 방문 통계를 보기 위해, 동의하신 경우에만 Google 애널리틱스(분석 쿠키)를 사용하며 이 정보는 미국 등 국외의 Google로 전송됩니다. 동의하지 않아도 홈페이지와 상담 신청을 그대로 이용할 수 있습니다. 만 14세 미만이면 \'거부\'를 눌러 주세요.</span>' +
          '<span class="sig-c-short">(선택) 방문 통계용 Google 분석 쿠키 · 정보는 미국 등 국외 Google로 전송 · 거부해도 모두 이용 가능 · 만 14세 미만은 \'거부\'</span>' +
          (pv ? ' <a href="' + pv + '">개인정보처리방침</a>' : '') + '</p>' +
          '<details class="sig-consent-x"><summary>국외 이전 내용 보기<span class="sig-c-long"> (받는 자·국가·항목·기간)</span></summary><ul>' +
          '<li>받는 자: Google LLC (문의: support.google.com/policies)</li>' +
          '<li>이전 국가: 미국 및 Google과 그 하위 처리자가 시설을 둔 국가</li>' +
          '<li>이전 항목: 방문한 페이지 경로와 제목, 거쳐 온 사이트의 도메인, 접속 지역(도시 단위 제외), 기기·브라우저 종류, 분석 쿠키 식별값, 상담·전화·카카오톡 버튼 클릭과 상담 신청서 작성 시작·접수 완료 여부(입력 내용 제외)</li>' +
          '<li>시기·방법: 동의 후 홈페이지를 볼 때 암호화 연결(HTTPS)로 전송</li>' +
          '<li>목적: 홈페이지 방문 통계 분석(광고에 이용하지 않음)</li>' +
          '<li>보유 기간: 개별 방문 기록 2개월 후 자동 삭제(개인을 알 수 없는 합계 통계는 남음), 분석 쿠키 60일, 동의 철회 시 쿠키 즉시 삭제</li>' +
          '<li>거부 효과: 거부해도 홈페이지·전화·카카오톡·상담 신청을 제한 없이 이용</li></ul></details>' +
          '<label class="sig-consent-ck"><input type="checkbox" class="xfer"> <span>(국외 이전 동의) 위 내용에 따라 <span class="sig-c-long">방문 통계 정보가 </span>Google LLC로 국외 이전되는 것에 동의합니다.</span></label>' +
          '<p class="sig-consent-err" role="alert"></p>' +
          '<div class="sig-consent-btns"><button type="button" class="yes">동의 (만 14세 이상)</button><button type="button" class="no">거부</button></div></div>';
        bar.querySelector('.yes').addEventListener('click', function () {
          var ck = bar.querySelector('.xfer');
          if (!ck.checked) { bar.querySelector('.sig-consent-err').textContent = '분석 쿠키에 동의하시려면 국외 이전 동의에도 체크해 주세요. 원하지 않으시면 \'거부\'를 눌러 주세요.'; try { ck.focus(); } catch (e) {} return; }
          setConsent('granted'); closeBar(); loadGA();
        });
        bar.querySelector('.no').addEventListener('click', function () { setConsent('denied'); closeBar(); revokeGA(); });
        document.body.insertBefore(bar, document.body.firstChild);
        if (focus) try { bar.querySelector('.yes').focus(); } catch (e) {}
      };
      var addSettings = function () {
        if (document.getElementById('sigConsentSet')) return;
        uiCss();
        var b = document.createElement('button');
        b.type = 'button'; b.id = 'sigConsentSet'; b.className = 'sig-consent-set'; b.textContent = '분석 쿠키 설정';
        b.addEventListener('click', function () {
          var c = getConsent();
          if (c === 'granted' && window.confirm('분석 쿠키 동의를 철회할까요? 철회하면 방문 통계를 더 보내지 않습니다.')) {
            setConsent('denied'); revokeGA();
            msg.textContent = '분석 쿠키 동의를 철회했습니다. 분석 쿠키를 지웠고, 이 브라우저에서는 더 이상 방문 통계를 보내지 않습니다.';
            return;
          }
          if (c === 'granted') return;
          msg.textContent = ''; closeBar(); showBar(true); try { window.scrollTo(0, 0); } catch (e) {}
        });
        var msg = document.createElement('span'); msg.className = 'sig-consent-msg'; msg.id = 'sigConsentMsg'; msg.setAttribute('role', 'status');
        var foot = document.querySelector('footer'), pl = foot && foot.querySelector('a[href$="privacy.html"]');
        if (pl && pl.parentNode) pl.parentNode.insertBefore(b, pl.nextSibling);
        else (foot || document.body).appendChild(b);
        b.parentNode.insertBefore(msg, b.nextSibling);
      };
      var initUi = function () {
        try {
          var c = getConsent();
          if (c === 'granted') loadGA(); else if (!c) showBar(false);
          addSettings();
        } catch (e) {}
      };
      if (document.body) initUi(); else document.addEventListener('DOMContentLoaded', initUi);
    }
    /* 상담 접수 성공(서버 2xx 확인 후)에만 호출 · 같은 제출 ID는 한 번만 */
    var leadSent = {};
    window.sigTrack = {
      event: function (name, params) { try { if (/^[a-z_]{3,40}$/.test(name)) send(name, params || {}); } catch (e) {} },
      lead: function (submitId, subjects) {
        try {
          if (!submitId || leadSent[submitId]) return;
          leadSent[submitId] = true;
          var at = attribution();
          /* [755차] service_type = 상담 버튼을 누른 페이지(확인된 경우) → 없으면 처음 연 페이지 · inquiry_service = 신청서에서 고른 과목 버튼의 사업 분류(고정값만) */
          var srcPage = entry && entry.status === 'ok' && entry.clickPage ? entry.clickPage : (at.landing_page !== 'unknown' ? at.landing_page : '');
          send('generate_lead', { form_id: 'consult', consult_method: 'online_form', service_type: srcPage ? serviceOf(srcPage) : 'common', inquiry_service: inquiryOf(subjects), page_type: 'consult', page_path: PAGE });
        } catch (e) {}
      },
      attribution: function () { try { return attribution(); } catch (e) { return null; } },
      /* [454차] 상담 페이지에서만: 첫 방문 기록 + 이번 신청으로 이어진 상담 클릭(판정 결과) */
      journey: function () {
        try {
          if (!IS_CONSULT) return null;
          /* 탭 기록이 없으면(저장 차단 등) 상담 페이지의 referrer가 다른 사이트일 때만 '이 페이지로 처음 들어옴'으로 봄 */
          var l = ssGet(KEY_LP) || (curRef !== 'internal' && curRef !== 'direct' && curRef !== 'unknown' ? { path: PAGE, ref: curRef } : {});
          return { landingPath: l.path || '', landingRef: l.ref || '', utm_source: l.utm_source || '', utm_medium: l.utm_medium || '', utm_campaign: l.utm_campaign || '',
            clickPage: entry.clickPage, clickType: entry.clickType, clickLabel: entry.clickLabel, clickSubject: entry.clickSubject, clickStatus: entry.status };
        } catch (e) { return null; }
      }
    };
  } catch (err) {
    window.sigTrack = { event: noop, lead: noop, attribution: function () { return null; } };
  }
})();

/* [480차] load 때 맨 위 이동은 그대로 두되, 로딩 중 사용자가 이미 움직였거나(휠·터치·키·포인터, 또는 새 진입인데 스크롤 위치가 0이 아님) 뒤로·앞으로 가기(브라우저 복원)일 때는 건너뜀 · 해시(#price 등) 진입은 기존처럼 건드리지 않음 */
(function(){
  var moved=false;function mark(){moved=true;}
  ["wheel","touchmove","keydown","pointerdown"].forEach(function(t){window.addEventListener(t,mark,{passive:true,once:true});});
  window.addEventListener("load",function(){
    var nav=(window.performance&&performance.getEntriesByType)?performance.getEntriesByType("navigation")[0]:null,type=nav?nav.type:"";
    if(location.hash||moved||type==="back_forward"||(type==="navigate"&&window.scrollY>0)){return;}
    window.scrollTo(0,0);
  });
})();

window.addEventListener("load", function(){
  const slider = document.getElementById("hero-slider");
  if(!slider) return;

  const slides = Array.from(slider.querySelectorAll(".hero-slide"));
  const dots = Array.from(slider.querySelectorAll(".signature-slider-dot"));
  if(!slides.length) return;

  let current = 0;
  let timer = null;
  const interval = 3000;

  function show(index){
    current = (index + slides.length) % slides.length;

    slides.forEach(function(slide, i){
      slide.classList.toggle("is-active", i === current);
    });

    dots.forEach(function(dot, i){
      dot.classList.toggle("is-active", i === current);
      dot.setAttribute("aria-pressed", i === current ? "true" : "false");
    });
  }

  function queueNext(){
    stop();
    timer = setTimeout(function(){
      show(current + 1);
      queueNext();
    }, interval);
  }

  function start(){
    queueNext();
  }

  function stop(){
    if(timer){
      clearTimeout(timer);
      timer = null;
    }
  }

  dots.forEach(function(dot, i){
    dot.addEventListener("click", function(){
      show(i);
      start();
    });
  });

  slider.addEventListener("mouseenter", stop);
  slider.addEventListener("mouseleave", start);
  slider.addEventListener("touchstart", stop, {passive:true});
  slider.addEventListener("touchend", start, {passive:true});

  document.addEventListener("visibilitychange", function(){
    if(document.hidden) stop();
    else start();
  });

  show(0);
  start();
});

/* 과외마루 공통 스크립트: 상단 드롭다운, 모바일 메뉴, 상담 신청 폼 */

/* 상단 '과외' 드롭다운 */
(function () {
  var dd = document.querySelector('.sig-nav-dropdown');
  if (!dd) return;
  var btn = dd.querySelector('.sig-nav-dropdown-toggle');
  btn.addEventListener('click', function (e) {
    e.preventDefault();
    var open = dd.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  /* [1차 수정] 같은 페이지 섹션으로 이동하는 메뉴를 누르면 드롭다운 닫기 */
  dd.querySelectorAll('.sig-nav-dropdown-menu a').forEach(function (a) {
    a.addEventListener('click', function () {
      dd.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
  });
  document.addEventListener('click', function (e) {
    if (!dd.contains(e.target)) {
      dd.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });
})();

/* 모바일 메뉴 */
(function () {
  var header = document.querySelector('.sig-header');
  var toggle = document.querySelector('.sig-mobile-toggle');
  var menu = document.getElementById('sigMobileMenu');
  if (!header || !toggle || !menu) return;
  function setOpen(open) {
    header.classList.toggle('is-menu-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  }
  toggle.addEventListener('click', function (e) {
    e.stopPropagation();
    setOpen(!header.classList.contains('is-menu-open'));
  });
  menu.addEventListener('click', function (e) {
    if (e.target.closest('a')) setOpen(false);
  });
  document.addEventListener('click', function (e) {
    if (!header.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setOpen(false);
  });
  /* [282차] PC 폭(981px 이상)이 되면 메뉴 닫기 — resize마다 innerWidth를 읽던 방식(첫 배치를 스크립트 안에서 강제 실행)을 너비 조건이 바뀔 때만 실행하도록 변경
     · matchMedia가 없는 브라우저는 기존 방식 그대로 · 되돌리기: backup/282차수정전/js/script.js */
  var wideMq = window.matchMedia ? window.matchMedia('(min-width: 981px)') : null;
  if (wideMq) {
    var onWide = function (e) { if (e.matches) setOpen(false); };
    if (wideMq.addEventListener) wideMq.addEventListener('change', onWide);
    else if (wideMq.addListener) wideMq.addListener(onWide);
  } else {
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980) setOpen(false);
    });
  }
})();

/* 상담 신청 폼(consult.html): 입력 확인 → Make Webhook 접수 ([224차] 구 Google Sheets 경로 삭제)
   ※ MAKE_WEBHOOK_URL(이 파일 맨 위)이 올바른 Make 주소일 때만 전송합니다.
     형식이 맞지 않으면 네트워크 요청을 보내지 않고 '연결되지 않았습니다' 안내만 표시합니다.
     [304차] Make가 Discord 전달 뒤 200 + 본문 DELIVERED를 돌려준 경우에만 '접수되었습니다' 문구를 표시합니다.
     민감정보 보호를 위해 입력값을 console에 출력하지 않습니다. */
(function () {
  var form = document.getElementById('consultForm');
  if (!form) return;
  var f = form.elements;
  var msg = form.querySelector('.form-message');
  var submitBtn = form.querySelector('[type="submit"]');
  var submitLabel = submitBtn ? submitBtn.textContent : '';
  var loadedAt = Date.now();
  var submitting = false;
  var MIN_FILL_MS = 3000; /* 페이지를 연 뒤 3초 안의 제출은 자동 입력(스팸)으로 보고 막음 */
  var TIMEOUT_MS = 15000;
  var MSG_NOT_CONNECTED = '상담 접수 주소가 아직 연결되지 않았습니다. 입력하신 내용은 전송되거나 저장되지 않았습니다.';
  var MSG_FAIL = '상담 접수 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
  var MSG_MAKE_SUCCESS = '상담 신청이 접수되었습니다.'; /* [97차] */
  var MSG_MAKE_FAIL = '접수 중 오류가 발생했습니다. 잠시 후 다시 시도하시거나 전화·카카오톡 상담으로 연락해 주세요.'; /* [269차] 실패 시 다른 상담 경로 안내 */
  var MSG_MAKE_UNKNOWN = '응답이 늦어 접수 여부를 확인하지 못했습니다. 이미 접수됐을 수 있으니, 다시 신청하시기 전에 전화·카카오톡으로 확인해 주세요.'; /* [302차] 시간 초과 */
  var MSG_MAKE_CHECK = '접수 확인이 완료되지 않았습니다. 이미 접수됐을 수 있으니, 다시 신청하시기 전에 전화·카카오톡으로 확인해 주세요.'; /* [304차] 전달 확인(DELIVERED) 없음 */
  var MSG_MAKE_NETWORK = '연결 문제로 접수 여부를 확인하지 못했습니다. 이미 접수됐을 수 있으니, 다시 신청하시기 전에 전화·카카오톡으로 확인해 주세요.'; /* [304차] 응답을 받지 못함 */
  var DELIVERED_BODY = 'DELIVERED'; /* [304차] Make Webhook response(Discord 전달 뒤) 본문 */
  var MSG_REPEAT ='방금 상담 신청이 접수되었습니다. 추가 문의는 잠시 후 다시 신청하시거나 전화로 연락해 주세요.';
  var REPEAT_MS = 60000; /* [97차] 접수 성공 후 1분 안의 반복 제출 차단 */
  var REPEAT_KEY = 'sigConsultLastSent';
  var lastSentAt = 0;
  var makeUrl = typeof MAKE_WEBHOOK_URL === 'string' ? MAKE_WEBHOOK_URL.trim() : '';
  var useMake = /^https:\/\/hook\.[a-z0-9.-]*make\.com\/[A-Za-z0-9_-]+$/.test(makeUrl);
  var apiReady = useMake; /* [224차] Make 단일 경로 */
  function getLastSent() {
    var t = lastSentAt;
    try { t = Math.max(t, Number(localStorage.getItem(REPEAT_KEY)) || 0); } catch (e) {}
    return t;
  }
  function setLastSent() {
    lastSentAt = Date.now();
    try { localStorage.setItem(REPEAT_KEY, String(lastSentAt)); } catch (e) {}
  }

  form.noValidate = true; /* JS가 동작하면 브라우저 기본 말풍선 대신 아래 안내 문구로 확인 */
  function show(type, text) {
    msg.className = 'form-message is-' + type;
    msg.textContent = text;
    /* [476차] 'nearest'는 안내를 화면 맨 아래에 붙여 모바일 하단 고정 버튼 줄(.sig-float)에 가려짐 → 칸 오류 안내([338차])와 같이 화면 가운데로 · 움직임 줄이기 설정이면 즉시 이동 */
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    msg.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  }
  /* [338차] 오류 안내를 해당 칸 바로 아래(.cf-field-error)에 표시 → 칸을 화면 가운데로 스크롤한 뒤 포커스 · aria-invalid + aria-describedby(오류 안내 id, 기존 안내 문구 id 유지)
     · 검사 조건·순서·문구, 전송·동의 코드는 그대로 (이전에는 신청 버튼 위 .form-message에만 표시돼, 칸으로 이동하면 안내가 화면 밖에 있었음)
     · 칸을 고치면(input·change·과목 버튼) 그 칸의 안내와 오류 표시를 지움 · 되돌리기: backup/338차수정전/js/script.js */
  function fieldEls(name) {
    var x = name ? f[name] : null;
    if (!x) return [];
    return x.tagName ? [x] : Array.prototype.slice.call(x);
  }
  function errAnchor(el) {
    if (el.type === 'radio') return el.closest('.choice-row') || el;
    if (el.type === 'checkbox') return el.closest('label') || el;
    return el;
  }
  function clearErr(name) {
    if (!name) return;
    var id = 'cfErr-' + name, box = document.getElementById(id);
    fieldEls(name).forEach(function (el) {
      el.removeAttribute('aria-invalid');
      var d = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (v) { return v && v !== id; });
      if (d.length) el.setAttribute('aria-describedby', d.join(' ')); else el.removeAttribute('aria-describedby');
    });
    if (box && box.parentNode) box.parentNode.removeChild(box);
  }
  function clearAllErr() {
    var boxes = form.querySelectorAll('.cf-field-error');
    for (var k = 0; k < boxes.length; k++) clearErr(boxes[k].getAttribute('data-for'));
  }
  function fail(field, text) {
    var el = field.length && !field.tagName ? field[0] : field;
    var name = el.name;
    try { window.sigTrack.event('form_error', { field: el.name || 'unknown' }); } catch (err) {} /* [221차] 틀린 칸 이름만 (입력값 없음) */
    clearAllErr();
    msg.className = 'form-message';
    msg.textContent = '';
    var box = document.createElement('p');
    box.className = 'cf-field-error';
    box.id = 'cfErr-' + name;
    box.setAttribute('data-for', name);
    box.textContent = text;
    var at = errAnchor(el);
    at.parentNode.insertBefore(box, at.nextSibling);
    fieldEls(name).forEach(function (x) {
      x.setAttribute('aria-invalid', 'true');
      var d = (x.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      d.unshift(box.id);
      x.setAttribute('aria-describedby', d.join(' '));
    });
    var wrap = el.closest('.form-field, .cf-consent-item') || at;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
    wrap.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  }
  form.addEventListener('input', function (e) {
    if (e.target.removeAttribute) e.target.removeAttribute('aria-invalid');
    clearErr(e.target.name);
  });
  form.addEventListener('change', function (e) {
    var n = e.target && e.target.name;
    clearErr(n);
    if (n === 'applicant') clearErr('age14'); /* 신청자를 바꾸면 나이 칸 안내도 지움 */
  });

  /* 접수 주소가 연결되면 사이드 안내의 '준비 중' 문구를 자동으로 바꿈 */
  var statusNote = document.getElementById('consultStatusNote');
  if (statusNote && apiReady) statusNote.textContent = '상담 신청서를 남겨주시면 내용을 확인한 뒤 연락드립니다.';

  /* [99차] 거주 지역 입력 기준: 수업 방식과 관계없이 시·도 + 시·구(군) + 동(읍·면)까지, 아파트명은 선택
     (기존 [14차] 방문=상세 주소 필수 / 화상=동까지 자동 전환은 사용하지 않음. 안내 문구·placeholder는 consult.html 기본값) */
  var regionHint = document.getElementById('cfRegionHint');
  var REGION_DEFAULT = {
    hint: regionHint ? regionHint.textContent : '',
    placeholder: f.region.placeholder
  };
  function applyRegionGuide(rule) {
    if (!rule || !regionHint) return;
    regionHint.textContent = rule.hint;
    f.region.placeholder = rule.placeholder;
  }

  /* [302차] 지역 페이지에서 상담 버튼으로 들어오면 직전 페이지(같은 사이트 /area/{시도}/{구·시·군}/…)의 지역 이름을 지역 칸에 미리 채움
     · 이름은 js/area-regions.js(지역 대문 Schema areaServed 값) 표에 있는 것만 · 시·도, 시·구(군)까지만(동·상세주소는 채우지 않음)
     · 브라우저 저장소에 아무것도 저장하지 않음(document.referrer만 읽음) · 칸에 이미 값이 있으면 건드리지 않음 */
  (function prefillRegion() {
    try {
      var map = window.SIG_AREA_REGIONS;
      if (!map || !document.referrer || f.region.value.trim()) return;
      var ref = new URL(document.referrer);
      if (ref.origin !== location.origin) return;
      var m = ref.pathname.match(/\/area\/([a-z-]+)\/(?:([a-z-]+)\/)?(?:([a-z-]+)\/)?/);
      if (!m) return;
      /* [599차] 세 칸 키(예: gwangju/dong/coding)가 표에 있을 때만 먼저 사용 — 없으면 기존과 같이 구 키 → 시·도 키 */
      var name = (m[2] && m[3] && map[m[1] + '/' + m[2] + '/' + m[3]]) || (m[2] && map[m[1] + '/' + m[2]]) || map[m[1]];
      if (!name) return;
      f.region.value = name + ' ';
      if (regionHint) regionHint.textContent = '보시던 지역 페이지의 지역을 넣어 두었습니다. 동까지 덧붙이시거나, 다른 지역이면 고쳐 주세요.';
    } catch (e) {}
  })();

  /* [99차] 거주 지역 형식 확인: 주소 API·도로명 검증 없이 띄어쓰기 단위로만 확인
     첫 단어 = 시·도(부산광역시·서울·경기도 등) → 시/구/군으로 끝나는 단어(세종은 생략 가능) → 동/읍/면/가/리로 끝나는 단어.
     그 뒤(아파트명 등)는 자유. 도로명·번지·동호수·우편번호는 요구하지 않음 */
  /* [302차] 형식 완화: 시·도 생략·동 생략·띄어쓰기 없음도 허용 → 시·구(군)를 알 수 있으면 통과
     · 한 단어만 쓴 경우: 시·구·군이 들어 있어야 함(해운대구 / 부산진구부암동 / 세종시). 시·도 이름만(부산, 서울시)이나 동 이름만(대치동)은 다시 입력
     · 두 단어 이상 한글(예: 부산 해운대, 강남 대치동, 성남 분당)은 통과 — 정확한 동은 상담 때 확인 */
  var SIDO_ONLY = /^(서울|부산|대구|인천|광주|대전|울산)(특별시|광역시|시)?$|^(경기|강원|충북|충남|전북|전남|경북|경남|제주|충청북|충청남|전라북|전라남|경상북|경상남)(특별자치도|도)?$|^(강원|전북|제주)특별자치도$|^전남광주(통합특별시)?$/;
  function looksRegion(v) {
    var t = v.trim().split(/\s+/), c = t.join('');
    if (c.length < 2 || !/[가-힣]/.test(c)) return false;
    if (t.length >= 2) return c.length >= 3 && t.filter(function (w) { return /[가-힣]/.test(w); }).length >= 2;
    if (/^세종/.test(c)) return true;
    return !SIDO_ONLY.test(c) && /[가-힣][시군구]/.test(c);
  }

  /* [269차] 신청자 확인: 학생 본인 → 만 14세 이상 여부(age14) / 학부모 → 법정대리인 확인(guardian) 칸만 보이기 · 학년으로 나이를 추정하지 않음 */
  /* [305차] 학부모 → 별도 체크박스 대신 수집·이용 동의 문구 안 법정대리인 동의 한 줄(cfAgreeGuardian)만 보이기 */
  var ageBox = document.getElementById('cfAgeBox'), agreeGuardian = document.getElementById('cfAgreeGuardian');
  function syncApplicant() {
    var who = f.applicant.value;
    if (ageBox) ageBox.hidden = who !== '학생';
    if (agreeGuardian) agreeGuardian.hidden = who !== '학부모';
  }
  form.addEventListener('change', function (e) { if (e.target && e.target.name === 'applicant') syncApplicant(); });
  syncApplicant();

  /* [271차] 관심 과목 버튼(.cf-chip): 누르면 subject 칸에 과목을 넣고 빼기("수학, 영어") · 직접 입력과 함께 사용 · 버튼이 없으면 아무 일도 하지 않음 */
  var chips = form.querySelectorAll('.cf-chip[data-subject]');
  function subjTokens() { return f.subject.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  function syncChips() {
    var t = subjTokens();
    for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-pressed', t.indexOf(chips[i].getAttribute('data-subject')) >= 0 ? 'true' : 'false');
  }
  for (var ci = 0; ci < chips.length; ci++) chips[ci].addEventListener('click', function () {
    var s = this.getAttribute('data-subject'), t = subjTokens(), k = t.indexOf(s);
    if (k >= 0) t.splice(k, 1); else t.push(s);
    f.subject.value = t.join(', ').slice(0, 50);
    f.subject.removeAttribute('aria-invalid');
    clearErr('subject'); /* [338차] 과목 버튼으로 고쳐도 칸 아래 안내 지움 */
    syncChips();
  });
  f.subject.addEventListener('input', syncChips);

  /* [410차] 과목 페이지에서 상담 버튼으로 들어오면 직전 페이지(같은 사이트) 주소의 과목 slug로 관심 과목 버튼을 미리 선택
     · /area/…/{korean|english|math|science|social}/ 와 /subject/{korean|english|math|science}.html 만 ([604차] + 코딩 페이지 → '코딩', [642차] + /english/ → '영어회화') · 학년 페이지·메인·외부·직접 접속은 선택하지 않음
     · prefillRegion과 같이 document.referrer만 읽고 브라우저에 저장하지 않음 · 칸에 이미 값이 있으면 건드리지 않음 · 버튼을 다시 눌러 바꿀 수 있음 */
  (function prefillSubject() {
    try {
      var SUBJECT_BY_SLUG = { korean: '국어', english: '영어', math: '수학', science: '과학', social: '사회·한국사' };
      if (!chips.length || !document.referrer || f.subject.value.trim()) return;
      var ref = new URL(document.referrer);
      if (ref.origin !== location.origin) return;
      var m = ref.pathname.match(/^\/area\/(?:[a-z0-9-]+\/)+(korean|english|math|science|social)\/(?:index\.html)?$/) ||
        ref.pathname.match(/^\/subject\/(korean|english|math|science)\.html$/);
      /* [시안] 바로 앞 페이지에서 누른 상담 버튼에 고정 과목 식별값(data-consult-subject)이 있으면 가장 먼저 사용(주소 규칙보다 우선) — 상담 클릭 기록(sigTrack.journey, 같은 사이트 바로 앞 페이지·30분 안)
         · 버튼 문구와 무관 · 식별값 없는 공용 버튼·기록 없음(저장 차단·새 탭)은 아래 기존 주소 규칙대로(회화 종합은 선택 없음) · 680차 '버튼 문구 일치' 규칙은 이것으로 대체 */
      var jz = window.sigTrack && typeof window.sigTrack.journey === 'function' ? window.sigTrack.journey() : null;
      var s = (jz && jz.clickStatus === 'ok' && jz.clickSubject) || (m && SUBJECT_BY_SLUG[m[1]]);
      /* [604차] 코딩 페이지(/coding/ · /area/{시도}/coding/ · /area/{시도}/{시·군·구}/coding/)에서 오면 기존 '코딩' 버튼 선택 — 같은 subject 칸·같은 글자 값 */
      if (!s && /^\/(?:area\/[a-z-]+\/(?:[a-z-]+\/)?)?coding\/(?:index\.html)?$/.test(ref.pathname)) s = '코딩';
      /* [642차] 영어회화 페이지(/english/)에서 오면 '영어'가 아닌 기존 '영어회화' 버튼 선택 — 같은 subject 칸·같은 방식(지역 과목 /area/…/english/는 위 규칙대로 '영어') */
      if (!s && /^\/english\/(?:index\.html)?$/.test(ref.pathname)) s = '영어회화';
      /* [679차] 일본어 페이지(/conversation/japanese/)에서 오면 '일본어' 버튼 선택 — 회화 종합(/conversation/)·직접 방문은 위 규칙 어디에도 해당하지 않아 선택하지 않음 · 중국어는 버튼만(자동 선택 없음) */
      if (!s && /^\/conversation\/japanese\/(?:index\.html)?$/.test(ref.pathname)) s = '일본어';
      /* [680차] 회화 종합의 '중국어 입문 상담 신청' 버튼 문구 일치 규칙 → [시안] 위 data-consult-subject 규칙으로 대체(삭제) */
      if (!s || !form.querySelector('.cf-chip[data-subject="' + s + '"]')) return;
      f.subject.value = s;
      syncChips();
    } catch (e) {}
  })();

  /* [465차] 10분 학습 진단 신청 화면(?type=diagnosis 분기·PURPOSES·applyPurpose) 삭제 — 무료 시범수업과 중복 · ?type=diagnosis로 들어와도 일반 상담 화면·접수 그대로 */

  /* [102차] 간소화한 폼에는 문의내용 칸이 없으므로 message = "학교: ○○ / 신청자: 학부모" (학교 미입력 시 '미입력')
     [269차] 신청자 뒤에 확인 내용을 붙임: "신청자: 학부모(법정대리인 확인)" / "신청자: 학생(만 14세 이상 확인)" — applicant_type 값(학부모·학생)은 그대로 */
  /* [269·270 마무리] 동의 기록: 기존 Make 전송 필드 11개는 그대로 두고 message 끝에 "동의: 수집·이용, 국외 이전(고지 2026-10-25판)"을 붙임
     · 동의 시각 = 같은 전송의 submitted_at(제출 때 두 동의를 모두 확인한 뒤에만 전송) · 고지문(consult.html·privacy.html 5번)을 바꾸면 CONSENT_VERSION도 바꿀 것 */
  /* [274차] 국외 이전 별도 동의 삭제 → 기록은 "동의: 수집·이용(고지 ○판)"만 · 고지판 = privacy.html 시행일 2026-10-25의 두 번째 판(같은 날 이전 판 '2026-10-25'와 구분) */
  /* [305차] 신청서 동의 문구 변경(학부모 법정대리인 동의를 수집·이용 동의에 통합) → '2026-10-25-3' · privacy.html 내용·시행일은 그대로(기존 문구와 일치)
     · 학부모 기록 "(법정대리인 확인)" → "(만 14세 미만 시 법정대리인 동의)" · "동의: 수집·이용(고지 " 앞부분은 그대로(Make 필터 호환) */
  /* [406차] privacy.html 1번 수집 항목(상담 직전 내부 페이지 경로) 추가·시행일 2026-11-09 → '2026-11-09' · 앞부분 형식 그대로 */
  /* [454차] privacy.html 1번 자동 생성 항목(접수 경로)·브라우저 탭 임시 저장 안내 추가·시행일 2026-11-11 → '2026-11-11' */
  var CONSENT_VERSION = '2026-11-11';
  function buildMessage() {
    var who = f.applicant.value, note = who === '학부모' ? '(만 14세 미만 시 법정대리인 동의)' : who === '학생' ? '(만 14세 이상 확인)' : '';
    var base = '학교: ' + (f.school.value.trim() || '미입력') + ' / 신청자: ' + who + note + ' / 동의: 수집·이용(고지 ' + CONSENT_VERSION + '판)';
    if (typeof JOURNEY_IN_MESSAGE === 'undefined' || JOURNEY_IN_MESSAGE !== true) return base;
    var block = '';
    try { block = journeyBlock(); } catch (err) { block = ''; }
    return block ? base + '\n\n' + block : base; /* [454차] 기존 문구(동의 기록 포함) 그대로 + 끝에 [접수 경로] */
  }

  /* [454차] [접수 경로] 블록 — 실제 확인된 값만 · 확인 못 한 항목은 '확인 불가'
     · 유입은 첫 방문의 referrer 호스트(전체 주소 아님)와 utm 3종을 따로 표시 · 검색어·광고 여부·AI 추천 여부는 만들지 않음
     · Discord 표시 안전: 줄바꿈·제어문자 제거, @·<·> 바꿈(멘션 방지), 서식 문자 이스케이프, 항목별·전체 길이 제한 */
  function safeLine(v, max) {
    v = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\u2060\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
    return v.replace(/@/g, '＠').replace(/</g, '‹').replace(/>/g, '›').replace(/([\\*_~`|])/g, '\\$1');
  }
  var CTA_PLACE = { header: '헤더', mobile_menu: '모바일 메뉴', hero: '첫 화면', cta_section: '본문 상담 영역', float: '떠 있는 상담 버튼', auto_float: '떠 있는 상담 버튼', body: '본문' };
  function refSource(host) {
    if (!host || host === 'direct' || host === 'internal' || host === 'unknown') return '직접·확인 불가';
    var h = String(host).toLowerCase(), label = '외부 사이트';
    if (/(^|\.)naver\.com$/.test(h)) label = '네이버';
    else if (/^(www\.)?google\.[a-z.]{2,8}$/.test(h)) label = '구글';
    else if (h === 'chatgpt.com' || h === 'chat.openai.com') label = 'ChatGPT';
    return label + ' (' + safeLine(h, 60) + ')';
  }
  function journeyBlock() {
    var j = null;
    try { j = window.sigTrack && typeof window.sigTrack.journey === 'function' ? window.sigTrack.journey() : null; } catch (e) { j = null; }
    if (!j) { /* 브라우저 저장이 막혔거나 기록 모듈 오류 → 지금 페이지의 referrer만 사용 */
      var host = '';
      try { if (document.referrer) { var r = new URL(document.referrer); host = r.origin === location.origin ? 'internal' : r.hostname; } } catch (e) {}
      j = { landingPath: host && host !== 'internal' ? location.pathname : '', landingRef: host, clickStatus: 'none' };
    }
    var utmParts = [];
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) { if (j[k]) utmParts.push(k.replace('utm_', '') + '=' + safeLine(j[k], 50)); });
    var purpose = '일반 상담'; /* [465차] 진단 신청 화면 삭제 → 신청 화면은 항상 일반 상담 */
    var ok = j.clickStatus === 'ok', why = j.clickStatus === 'newtab' ? '확인 불가(새 탭으로 열림)' : '확인 불가';
    var lines = [
      '[접수 경로]',
      '유입(referrer): ' + refSource(j.landingRef),
      '유입(UTM): ' + (utmParts.length ? utmParts.join(' / ') : '없음'),
      '첫 방문: ' + (j.landingPath ? safeLine(j.landingPath, 80) : '확인 불가'),
      '상담 클릭 페이지: ' + (ok ? safeLine(j.clickPage, 80) : why),
      '누른 버튼: ' + (ok ? (safeLine(j.clickLabel, 40) || '(문구 없음)') + (CTA_PLACE[j.clickType] ? ' (' + CTA_PLACE[j.clickType] + ')' : '') : why),
      '신청 화면: ' + purpose
    ];
    return lines.join('\n').slice(0, 600);
  }

  /* [97차] Make Webhook 전송 데이터: 기본 6개(name·phone·grade·subject·region·message) + 접수 페이지·제출 시간 ([102차] 수업방식 lesson_type 삭제) */
  function kstNow() {
    var d = new Date(Date.now() + 9 * 3600000);
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' +
      p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' (KST)';
  }
  /* [406차] 같은 사이트 주소일 때만 경로(쿼리·# 제외) · 다른 사이트·직접 접속은 경로 대신 안내 문구 · 메일 주소·긴 숫자가 들어간 경로는 기록하지 않음 */
  function consultSourcePage() {
    try {
      if (!document.referrer) return '(직접 접속 또는 외부 유입)';
      var ref = new URL(document.referrer);
      if (ref.origin !== location.origin) return '(직접 접속 또는 외부 유입)';
      var p = ref.pathname || '/';
      try { p = decodeURI(p); } catch (e) {}
      if (/@/.test(p) || /\d{7,}/.test(p)) return '(기록 제외)';
      return p.slice(0, 120);
    } catch (err) { return '(확인 불가)'; }
  }
  function buildMakePayload() {
    var base = {
      name: f.name.value.trim(),
      phone: f.phone.value.trim(),
      grade: f.grade.value,
      subject: f.subject.value.trim(),
      region: f.region.value.trim(),
      school: f.school.value.trim() || '미입력', /* [116차] 학교·신청자 구분을 별도 필드로도 전송 (message는 그대로 유지) */
      applicant_type: f.applicant.value,
      message: buildMessage(),
      page_url: location.origin + location.pathname, /* [269차] 주소 뒤 광고·검색 매개변수(?utm_… 등)와 #는 보내지 않음 */
      page_title: document.title,
      submitted_at: kstNow()
    };
    /* [406차] 상담 신청서로 오기 직전에 본 이 홈페이지 페이지의 경로 (기존 11개 필드 뒤 새 필드 · document.referrer만 읽고 브라우저에 저장하지 않음) */
    base.consult_source_page = consultSourcePage();
    /* [221차] 유입 필드(landing_page 등)는 ATTRIBUTION_TO_MAKE = true 일 때만 기존 11개 필드 뒤에 추가 (기존 필드 이름·값 변경 없음) */
    try {
      if (typeof ATTRIBUTION_TO_MAKE !== 'undefined' && ATTRIBUTION_TO_MAKE === true) {
        var at = window.sigTrack.attribution();
        if (at) for (var k in at) if (!(k in base)) base[k] = at[k];
      }
    } catch (err) {}
    return base;
  }

  /* [304차] Make 응답 판정 — 시나리오: Webhook → (필터) → Discord → Webhook response(200, DELIVERED)
     · 'ok' = 200 + 본문 DELIVERED(Discord 전달 확인)일 때만
     · 'check' = 2xx인데 본문이 DELIVERED 아님(기본 응답 Accepted = 필터 차단·응답 모듈 미도달)·5xx·본문 읽기 오류 → 전달 여부 모름
     · 'fail' = 4xx(400 형식 오류·410 웹훅 없음/꺼짐·429 요청 과다 등 — Make가 처리하지 않음)
     · 'unknown' = 15초 시간 초과(본문 읽는 중 포함) / 'network' = 응답을 받지 못함(네트워크 오류·CORS 차단 — 이미 처리됐을 수 있음) */
  function judgeMake(res) {
    if (res.status >= 400 && res.status < 500) return 'fail';
    if (res.status !== 200) return 'check';
    return res.text().then(function (body) {
      return String(body).trim() === DELIVERED_BODY ? 'ok' : 'check';
    }, function (err) {
      return err && err.name === 'AbortError' ? 'unknown' : 'check';
    });
  }

  function setSubmitting(on) {
    submitting = on;
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.textContent = on ? '접수 중...' : submitLabel;
    submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function resetAfterSuccess() {
    form.reset(); /* 입력값·신청자 선택·개인정보 동의 초기화 */
    applyRegionGuide(REGION_DEFAULT); /* 주소 안내를 기본 상태로 */
    var invalid = form.querySelectorAll('[aria-invalid]');
    for (var k = 0; k < invalid.length; k++) invalid[k].removeAttribute('aria-invalid');
    clearAllErr(); /* [338차] 칸 아래 오류 안내도 초기화 */
    syncApplicant(); /* [269차] 신청자 선택이 초기화되면 확인 칸도 숨김 */
    syncChips(); /* [271차] 과목 버튼 선택 표시도 초기화 */
    loadedAt = Date.now();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return; /* 중복 제출 방지 */

    /* 스팸 방지(honeypot): 사람에게 보이지 않는 칸에 값이 있으면 전송하지 않음 */
    if (f.website && f.website.value) return show('error', MSG_FAIL);

    var phone = f.phone.value.replace(/[^0-9]/g, '');
    var region = f.region.value.trim();
    /* [102차] 화면 순서대로 확인 (학교는 선택)
       [623차] 신청서 화면 순서(학생 이름 → 휴대폰번호 → 지역 → 학년 → 관심 과목 → 신청자 → 개인정보 동의)에 맞춰 휴대폰번호 확인을 이름 바로 다음으로 이동 · 조건·문구는 그대로 */
    if (!f.name.value.trim()) return fail(f.name, '학생 이름을 입력해 주세요.');
    if (!/^01[0-9]{8,9}$/.test(phone)) return fail(f.phone, '휴대폰번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
    if (!region) return fail(f.region, '지역을 입력해 주세요.');
    if (!looksRegion(region)) return fail(f.region, '지역을 시·구(군)까지 입력해 주세요. 동까지 적어 주시면 방문수업 가능 여부를 더 빨리 확인해 드립니다. (예: 부산 해운대구 우동)');
    if (!f.grade.value) return fail(f.grade, '학년을 선택해 주세요.');
    if (!f.subject.value.trim()) return fail(f.subject, '관심 과목을 고르거나 입력해 주세요.');
    if (!f.applicant.value) return fail(f.applicant, '신청자(학부모 · 학생)를 선택해 주세요.');
    /* [269차] 만 14세 미만 학생 본인 신청 차단 · 학부모 신청은 법정대리인 확인 필수 */
    if (f.applicant.value === '학생') {
      if (!f.age14.value) return fail(f.age14, '학생 나이(만 14세 이상 · 미만)를 선택해 주세요.');
      if (f.age14.value !== 'over') return fail(f.age14, '만 14세 미만 학생은 법정대리인(부모 등)의 동의가 필요합니다. 학부모님이 신청자를 \'학부모\'로 선택해 신청해 주세요.');
    }
    /* [305차] 학부모 신청의 별도 법정대리인 체크(guardian) 삭제 → 아래 수집·이용 동의(학부모일 때 법정대리인 동의 문구 포함) 하나로 확인 */
    if (!f.agree.checked) return fail(f.agree, '개인정보 수집·이용에 동의하셔야 상담을 신청할 수 있습니다.');
    clearAllErr(); /* [338차] 모든 칸 확인 통과 → 남은 칸 아래 안내 지움 (아래 전송 흐름은 그대로) */
    /* [274차] 국외 이전 별도 동의 체크 삭제(consult.html 안내·privacy.html 5번 공개로 대체) */

    /* 스팸 방지: 너무 빠른 제출 차단 */
    if (Date.now() - loadedAt < MIN_FILL_MS) return show('error', '입력 내용을 확인하고 있습니다. 잠시 후 다시 신청해 주세요.');

    /* 접수 주소(placeholder) 미연결: 네트워크 요청을 보내지 않음 */
    if (!apiReady) return show('info', MSG_NOT_CONNECTED);

    /* [97차] 스팸 방지: 접수 성공 직후 반복 제출 차단 */
    if (Date.now() - getLastSent() < REPEAT_MS) return show('info', MSG_REPEAT);

    setSubmitting(true);
    var submitId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); /* [221차] generate_lead 중복 방지용 제출 ID (개인정보 아님) */
    var leadSubjects = subjTokens(); /* [755차] 접수 성공 뒤 입력 초기화 전에 고른 과목 보관 — 추적 모듈에서 고정 분류값으로만 바뀌어 전송 */
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;

    /* [97차] Make Webhook: JSON(UTF-8)으로 Make에만 전송. Make는 정상 수신 시 200 "Accepted"를 돌려줌
       [302차] 결과를 3가지로 구분 — ok(2xx 응답) / fail(2xx 아닌 응답·네트워크 오류·오프라인: 접수 안 됨) / unknown(15초 시간 초과: 접수됐을 수도 있음)
       [304차] 판정은 judgeMake(위) — ok는 200 + DELIVERED만, 그 밖의 2xx·5xx·본문 오류는 check, 응답 없음은 network
       · 'ok'일 때만 접수 완료 표시·입력 초기화·1분 반복 제출 차단·generate_lead · 화면 처리 중 오류가 나도 실패로 바뀌어 표시되지 않게 결과 판정과 화면 처리를 분리 */
    if (useMake) {
      if (navigator.onLine === false) {
        if (timer) clearTimeout(timer);
        setSubmitting(false);
        return show('error', MSG_MAKE_FAIL);
      }
      fetch(makeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(buildMakePayload()),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(judgeMake, function (err) {
          return err && err.name === 'AbortError' ? 'unknown' : 'network'; /* [304차] 응답 없음은 '접수 안 됨'으로 단정하지 않음 */
        })
        .then(null, function () { return 'check'; }) /* [304차] 판정 중 예외도 성공으로 보지 않음 */
        .then(function (result) {
          if (timer) clearTimeout(timer);
          setSubmitting(false);
          if (result === 'ok') {
            setLastSent();
            try { resetAfterSuccess(); } catch (err) {}
            show('success', MSG_MAKE_SUCCESS);
            try { window.sigTrack.lead(submitId, leadSubjects); } catch (err) {} /* [221차] Make 2xx 확인 후에만 generate_lead */
          } else if (result === 'unknown') {
            show('error', MSG_MAKE_UNKNOWN); /* 입력 내용 유지 · 중복 접수를 막기 위해 다시 보내기 전 확인 안내 */
          } else if (result === 'check') {
            show('error', MSG_MAKE_CHECK); /* [304차] 입력 내용 유지 · 다시 보내기 전 확인 안내 */
          } else if (result === 'network') {
            show('error', MSG_MAKE_NETWORK); /* [304차] 입력 내용 유지 · 다시 보내기 전 확인 안내 */
          } else {
            show('error', MSG_MAKE_FAIL); /* 입력 내용 유지 */
          }
        });
    }
  });
  /* 연락처 자동 하이픈 */
  f.phone.addEventListener('input', function () {
    var v = this.value.replace(/[^0-9]/g, '').slice(0, 11);
    if (v.length > 7) v = v.replace(/(\d{3})(\d{3,4})(\d{4})/, '$1-$2-$3');
    else if (v.length > 3) v = v.replace(/(\d{3})(\d+)/, '$1-$2');
    this.value = v;
  });
})();

(function(){var t=document.getElementById('tpTrack');if(!t)return;
var cards=t.querySelectorAll('.tp-card');
function pos(k){return cards[k].offsetLeft-cards[0].offsetLeft;}
function cur(){var x=t.scrollLeft,b=0,d=1e9;for(var k=0;k<cards.length;k++){var e=Math.abs(pos(k)-x);if(e<d){d=e;b=k;}}return b;}
function go(dir){var max=t.scrollWidth-t.clientWidth,k=cur()+dir;
if(dir>0&&t.scrollLeft>=max-4)k=0;else if(dir<0&&t.scrollLeft<=4)k=-1;
var x=k<0?max:Math.min(pos(k),max);t.scrollTo({left:x,behavior:'smooth'});}
var timer=null,paused=false,focused=false;
function start(){stop();timer=setInterval(function(){if(!paused&&!focused&&!document.hidden)go(1);},2000);}
function stop(){if(timer)clearInterval(timer);timer=null;}
document.getElementById('tpNext').addEventListener('click',function(){go(1);start();});
document.getElementById('tpPrev').addEventListener('click',function(){go(-1);start();});
var sec=document.getElementById('teacher-preview');
sec.addEventListener('mouseenter',function(){paused=true;});
sec.addEventListener('mouseleave',function(){paused=false;});
/* [338차] 키보드 포커스가 선생님 미리보기 안에 있는 동안 자동 넘김 정지 → 밖으로 나가면 다시 진행 (마우스 클릭으로 생긴 포커스는 제외 · hover·터치 정지는 그대로) */
sec.addEventListener('focusin',function(e){var k=true;try{k=e.target.matches(':focus-visible');}catch(x){}if(k)focused=true;});
sec.addEventListener('focusout',function(e){if(!e.relatedTarget||!sec.contains(e.relatedTarget))focused=false;});
t.addEventListener('touchstart',function(){paused=true;},{passive:true});
t.addEventListener('touchend',function(){setTimeout(function(){paused=false;},4000);},{passive:true});
/* [282차] 자동 넘김은 선생님 미리보기가 화면에 보일 때만 실행·화면 밖이면 정지(화면 밖에서 2초마다 위치를 읽던 강제 배치 제거)
   · IntersectionObserver가 없는 브라우저는 기존처럼 바로 시작 · 되돌리기: backup/282차수정전/js/script.js */
if(!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
if('IntersectionObserver' in window){new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)start();else stop();});},{rootMargin:'100px 0px'}).observe(sec||t);}
else start();}})();

/* [48차] 메인: 학생 후기 순차 등장 + 신뢰 수치 카운트업 (한 번만 실행, IntersectionObserver)
   · 후기: #rvxPanel 안 .rvx-item 이 위→아래로 0.35초 간격 등장 (기존 [20차] 후기 가로 슬라이드 코드는 제거)
   · 숫자: .count-up[data-count] 를 0부터 목표값까지 1.2초 증가 (data-decimals 로 소수 자릿수 지정) */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canObserve = 'IntersectionObserver' in window;
  function once(el, cb, threshold) {
    if (!canObserve) { cb(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.disconnect(); cb(); } });
    }, { threshold: threshold || 0.2 });
    io.observe(el);
  }

  var panel = document.getElementById('rvxPanel');
  if (panel && canObserve && !reduce) {
    var items = panel.querySelectorAll('.rvx-item');
    panel.classList.add('rvx-ready');
    once(panel, function () {
      items.forEach(function (it, i) { setTimeout(function () { it.classList.add('is-in'); }, i * 350); });
    }, 0.15);
  }

  var nums = document.querySelectorAll('.count-up[data-count]');
  if (!nums.length || reduce || !canObserve) return;
  function fmt(v, d) { return v.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  nums.forEach(function (el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var dec = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (isNaN(target)) return;
    el.textContent = fmt(0, dec);
    once(el, function () {
      /* [90차] data-duration(ms)으로 시간 지정 가능(기본 1200 · 메인 그대로) · data-ease="quart"면 끝부분이 더 부드럽게 감속 · 끝나면 .is-done (마무리 효과용) */
      var start = null, DUR = parseInt(el.getAttribute('data-duration') || '1200', 10);
      var pw = el.getAttribute('data-ease') === 'quart' ? 4 : 3;
      function tick(ts) {
        if (start === null) start = ts;
        var p = Math.min((ts - start) / DUR, 1);
        var eased = 1 - Math.pow(1 - p, pw);
        el.textContent = fmt(p < 1 ? target * eased : target, dec);
        if (p < 1) requestAnimationFrame(tick); else el.classList.add('is-done');
      }
      requestAnimationFrame(tick);
    }, 0.4);
  });
})();
/* [25차] 과목과외 추천 학생 슬라이드 제거 (4개 카드 동시 노출로 변경, CSS만 사용) */

/* [59차] 과목과외: 선생님 안내 카드 가로 슬라이드 (#tchTrack · 3초 자동 넘김, 마지막 → 처음 순환, 마우스·터치·포커스 시 일시정지) */
(function(){var t=document.getElementById('tchTrack');if(!t)return;
var cards=t.querySelectorAll('.tch-card');if(cards.length<2)return;
function pos(k){return cards[k].offsetLeft-cards[0].offsetLeft;}
function cur(){var x=t.scrollLeft,b=0,d=1e9;for(var k=0;k<cards.length;k++){var e=Math.abs(pos(k)-x);if(e<d){d=e;b=k;}}return b;}
function go(dir){var max=t.scrollWidth-t.clientWidth,k=cur()+dir;
if(dir>0&&t.scrollLeft>=max-4)k=0;else if(dir<0&&t.scrollLeft<=4)k=-1;
var x=k<0?max:Math.min(pos(k),max);t.scrollTo({left:x,behavior:'smooth'});}
var timer=null,paused=false;
function start(){stop();timer=setInterval(function(){if(!paused&&!document.hidden)go(1);},3000);}
function stop(){if(timer)clearInterval(timer);timer=null;}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var prev=document.getElementById('tchPrev'),next=document.getElementById('tchNext');
if(next)next.addEventListener('click',function(){go(1);if(!reduce)start();});
if(prev)prev.addEventListener('click',function(){go(-1);if(!reduce)start();});
var sec=document.getElementById('teachers')||t;
sec.addEventListener('mouseenter',function(){paused=true;});
sec.addEventListener('mouseleave',function(){paused=false;});
sec.addEventListener('focusin',function(){paused=true;});
sec.addEventListener('focusout',function(){paused=false;});
t.addEventListener('touchstart',function(){paused=true;},{passive:true});
t.addEventListener('touchend',function(){setTimeout(function(){paused=false;},4000);},{passive:true});
if(!reduce)start();})();

/* [68차] 사이트 전체: 떠 있는 상담 버튼 3개 자동 삽입 (스타일은 css/style.css [68차] 블록)
   · 상담신청 주소는 이 스크립트 위치 기준으로 계산해 하위 폴더 페이지에서도 정상 연결 */
(function(){if(document.querySelector('.sig-float'))return;
var me=document.currentScript||document.querySelector('script[src*="js/script.js"]');
var consult='consult.html';try{consult=new URL('../consult.html',me.src).href;}catch(e){}
var nav=document.createElement('nav');nav.className='sig-float';nav.setAttribute('aria-label','빠른 상담');
nav.innerHTML=
'<a class="sf-kakao" href="https://open.kakao.com/o/sB24cATi" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>카카오톡 상담</a>'+
'<a class="sf-trial" href="'+consult+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z"/></svg>시범수업 신청</a>'+
'<a class="sf-phone" href="tel:01058701109" title="전화 상담 연결" aria-label="전화 상담 연결"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>전화상담</a>';
document.body.appendChild(nav);document.body.classList.add('has-sig-float');})();

/* [77차] 방문과외: 주요 과목 아이콘 카드 자동 슬라이드 (#vsSubjTrack · 3.5초마다 한 칸, 끝이면 처음으로 · 마우스·포커스·터치 중 정지 · 좌우 화살표) */
(function(){var t=document.getElementById('vsSubjTrack');if(!t)return;
var cards=t.querySelectorAll('.vs-subj-card');if(cards.length<2)return;
function pos(k){return cards[k].offsetLeft-cards[0].offsetLeft;}
function cur(){var x=t.scrollLeft,b=0,d=1e9;for(var k=0;k<cards.length;k++){var e=Math.abs(pos(k)-x);if(e<d){d=e;b=k;}}return b;}
function go(dir){var max=t.scrollWidth-t.clientWidth,k=cur()+dir;
if(dir>0&&t.scrollLeft>=max-4)k=0;else if(dir<0&&t.scrollLeft<=4)k=-1;
var x=k<0?max:Math.min(pos(k),max);t.scrollTo({left:x,behavior:'smooth'});}
var timer=null,paused=false;
function start(){stop();timer=setInterval(function(){if(!paused&&!document.hidden)go(1);},3500);}
function stop(){if(timer)clearInterval(timer);timer=null;}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var prev=document.getElementById('vsSubjPrev'),next=document.getElementById('vsSubjNext');
if(next)next.addEventListener('click',function(){go(1);if(!reduce)start();});
if(prev)prev.addEventListener('click',function(){go(-1);if(!reduce)start();});
var box=t.parentNode;
box.addEventListener('mouseenter',function(){paused=true;});
box.addEventListener('mouseleave',function(){paused=false;});
box.addEventListener('focusin',function(){paused=true;});
box.addEventListener('focusout',function(){paused=false;});
t.addEventListener('touchstart',function(){paused=true;},{passive:true});
t.addEventListener('touchend',function(){setTimeout(function(){paused=false;},4000);},{passive:true});
if(!reduce)start();})();

/* [90차] 통합 1:1수업(body.page-tutoring): REAL RESULTS 성과 카드 순차 등장 + 점수 변화 + 상승 문구 지연 / 시범수업 CTA fade-up
   · 한 번만 실행(IntersectionObserver 해제) · 동작 줄이기 설정이거나 IntersectionObserver가 없으면 아무것도 하지 않음(처음부터 최종 상태 그대로 보임) */
(function () {
  if (!document.body.classList.contains('page-tutoring')) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  function once(el, cb, th) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); cb(); } }); }, { threshold: th || 0.2 });
    io.observe(el);
  }
  var grid = document.querySelector('#results .rs-grid');
  if (grid) {
    var cards = grid.querySelectorAll('.rs-card');
    var plans = [];
    cards.forEach(function (card) {
      var after = card.querySelector('.rs-after'), before = card.querySelector('.rs-before'), gain = card.querySelector('.rs-gain');
      var unit = after && after.querySelector('small') ? after.querySelector('small').textContent : '';
      var node = after && after.firstChild && after.firstChild.nodeType === 3 ? after.firstChild : null;
      var to = node ? parseInt(node.nodeValue, 10) : NaN, from = before ? parseInt(before.textContent, 10) : NaN;
      var isScore = unit === '점' && !isNaN(to) && !isNaN(from) && from < to;
      if (isScore) node.nodeValue = String(from);
      plans.push({ card: card, after: after, gain: gain, node: node, from: from, to: to, isScore: isScore });
    });
    grid.classList.add('rs-anim');
    once(grid, function () {
      plans.forEach(function (p, i) {
        setTimeout(function () {
          p.card.classList.add('is-in');
          setTimeout(function () { p.card.classList.add('is-settled'); }, 650);
          var t0 = 220, DUR = p.isScore ? 900 : 450;
          setTimeout(function () {
            p.card.classList.add('show-after');
            if (p.isScore) {
              var s = null;
              var tick = function (ts) {
                if (s === null) s = ts;
                var k = Math.min((ts - s) / DUR, 1), e = 1 - Math.pow(1 - k, 3);
                p.node.nodeValue = String(k < 1 ? Math.round(p.from + (p.to - p.from) * e) : p.to);
                if (k < 1) requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }
          }, t0);
          setTimeout(function () { p.card.classList.add('show-gain'); }, t0 + DUR + 300);
        }, i * 150);
      });
    }, 0.25);
  }
  var cta = document.querySelector('.tu-trial');
  if (cta) {
    cta.classList.add('tu-reveal');
    once(cta, function () { cta.classList.add('is-in'); }, 0.25);
  }
})();