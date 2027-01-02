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
    var GA_ON = ANALYTICS_ENABLED === true && /^G-[A-Z0-9]{4,}$/.test(String(GA4_ID));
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
    /* GA4 (허용 키만 전송) */
    var ALLOW = { cta_type: 1, page_path: 1, form_id: 1, landing_page: 1, landing_ref: 1, cta_page: 1, field: 1, transport_type: 1 };
    var send = noop;
    if (GA_ON) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID);
      document.head.appendChild(s);
      window.gtag('js', new Date());
      /* 자동 page_view 끔(send_page_view:false) → 아래에서 정리된 위치로 한 번만 수동 전송 */
      window.gtag('config', GA4_ID, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: location.origin + PAGE,
        page_referrer: ''
      });
      send = function (name, params) {
        var p = {};
        for (var key in params) if (ALLOW[key] && params[key] != null) p[key] = cleanText(params[key]);
        p.send_to = GA4_ID;
        window.gtag('event', name, p);
      };
      if (!window.__sigPageViewSent) {
        window.__sigPageViewSent = true;
        send('page_view', { page_path: PAGE });
      }
    }
    /* [833차] generate_lead만 828차 공용 GA4(js/ga4-828.js가 head에서 이미 config한 gtag)로 전송
       · ANALYTICS_ENABLED=false 그대로 — Google 태그 추가 로드·두 번째 config·page_view·클릭 이벤트 전송 없음(클릭 3종은 ga4-828.js 담당)
       · gtag 함수와 이 측정 ID의 config가 dataLayer에 있을 때만(=개인정보처리방침 12-30판의 GA4 측정이 켜진 페이지) · 허용 키·cleanText 그대로 · 오류는 삼킴 */
    var sendLead = function (params) {
      if (GA_ON) { send('generate_lead', params); return; }
      var dl = window.dataLayer, ready = false;
      if (typeof window.gtag !== 'function' || !dl || !dl.length) return;
      for (var i = 0; i < dl.length; i++) { var a = dl[i]; if (a && a[0] === 'config' && a[1] === GA4_ID) { ready = true; break; } }
      if (!ready) return;
      var p = {};
      for (var key in params) if (ALLOW[key] && params[key] != null) p[key] = cleanText(params[key]);
      p.send_to = GA4_ID;
      window.gtag('event', 'generate_lead', p);
    };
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
        if (!aux) send(name, { cta_type: type, page_path: PAGE, transport_type: 'beacon' });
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
    /* 상담 접수 성공(서버 2xx 확인 후)에만 호출 · 같은 제출 ID는 한 번만 */
    var leadSent = {};
    window.sigTrack = {
      event: function (name, params) { try { if (/^[a-z_]{3,40}$/.test(name)) send(name, params || {}); } catch (e) {} },
      lead: function (submitId) {
        try {
          if (!submitId || leadSent[submitId]) return;
          leadSent[submitId] = true;
          var at = attribution();
          /* [833차] 상담 클릭 페이지 = [454차] 이번 신청으로 이어진 것으로 판정된 클릭만(message [접수 경로]와 같은 기준), 아니면 직접 접속·새 탭 구분값 · 모두 cleanPath 정규화 경로 */
          var ctaPage = entry && entry.status === 'ok' ? entry.clickPage : (entry && entry.status === 'newtab' ? '(new_tab)' : '(direct)');
          var ctaKind = entry && entry.status === 'ok' ? (entry.clickType || 'unknown') : '(none)';
          sendLead({ form_id: 'consult', landing_page: at.landing_page, landing_ref: at.landing_ref, cta_page: ctaPage, cta_type: ctaKind });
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
      /* [771차] 학교별 내신과외 페이지(/school/{시도}/{시군구}/{학교}/)도 같은 지역 표로 채움 — 학교 칸(3번째)은 표에 없어 시·군·구까지만 */
      var m = ref.pathname.match(/\/(?:area|school)\/([a-z-]+)\/(?:([a-z-]+)\/)?(?:([a-z-]+)\/)?/);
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

  /* [820차] 희망 수업 방식(선택, lesson_mode) ↔ 지역 칸
     · 검정고시·코딩(화상 전용)과 영어회화·일본어·중국어(화상·전화)만 고르면 '방문' 버튼 숨김 · 회화가 하나라도 있으면 '전화' 버튼 표시
     · 지역 칸은 방문 가능 과목일 때 '방문'·'상담 후 결정'을 고르거나, 지역 페이지에서 지역이 미리 채워졌을 때만 보임 · '방문'이면 필수
     · 숨겨진 지역은 보내지 않음(region = '미입력') · 수업 방식이 없는 예전 화면(.cf-mode 없음)에서는 아무 일도 하지 않음
     [842차] '한국어·한글'은 방문·화상·전화 모두 가능(유아·예비초1 한글 방문 수업) → VISIT_AND_PHONE으로 분리
     · '방문' 숨김 = 고른 과목이 모두 ONLINE_ONLY·PHONE_NO_VISIT일 때만(기존과 같음, 한국어·한글이 하나라도 있으면 방문 표시)
     · '전화' 표시 = 고른 과목이 모두 화상·전화 가능 과목(ONLINE_ONLY·PHONE_NO_VISIT·VISIT_AND_PHONE)이고 그중 회화·한국어가 있을 때(교과가 섞이면 기존처럼 숨김)
     [843차] 수업 방식 라디오 → '화상수업을 희망합니다' 체크 1개(#cfOnline, name=lesson_mode, 기본 해제)
     · 체크 = '화상수업 희망', 해제 = 미선택(방문 희망으로 분류하지 않음) · 과목 안내 문구(cfModeHint)는 기존 문구 그대로
     · 방문 선택지가 없어져 지역은 항상 선택 — 지역 페이지에서 미리 채워진 경우에만 보임(화상 전용·회화 과목만 고르면 숨김)
     · 회화 버튼: 영어회화·일본어·중국어 → 글로벌회화 1개(예전 값은 LEGACY_CONV로 바꾸고 언어는 message '관심 회화 언어'로 남김) */
  var regionBox = document.getElementById('cfRegionBox');
  var ONLINE_ONLY = ['검정고시', '코딩'], PHONE_NO_VISIT = ['글로벌회화', '영어회화', '일본어', '중국어'], VISIT_AND_PHONE = ['한국어·한글'];
  var LEGACY_CONV = { '영어회화': '영어', '일본어': '일본어', '중국어': '중국어' };
  var convLang = ''; /* 예전 회화 버튼(영어회화·일본어·중국어)으로 들어온 경우의 언어 — 글로벌회화를 해제하면 보내지 않음 */
  function inList(list) { return function (s) { return list.indexOf(s) >= 0; }; }
  var regionPrefilled = false;
  function modeVal() { return f.lesson_mode && f.lesson_mode.checked ? '화상수업 희망' : ''; }
  function regionShown() { return !regionBox || !regionBox.hidden; }
  function syncMode() {
    var t = f.subject.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var noVisit = t.length > 0 && t.every(inList(ONLINE_ONLY.concat(PHONE_NO_VISIT)));
    var phone = t.length > 0 && t.every(inList(ONLINE_ONLY.concat(PHONE_NO_VISIT, VISIT_AND_PHONE))) && t.some(inList(PHONE_NO_VISIT.concat(VISIT_AND_PHONE)));
    var koOnly = t.length > 0 && t.every(inList(VISIT_AND_PHONE));
    var hint = document.getElementById('cfModeHint');
    if (hint) {
      hint.hidden = !noVisit && !koOnly;
      hint.textContent = koOnly ? '한국어·한글은 화상·방문·전화 상담이 가능합니다.' : phone ? '회화 수업은 화상·전화로 진행합니다 (방문 없음).' : '검정고시·코딩 수업은 1:1 화상으로만 진행합니다.';
    }
    if (regionBox) {
      regionBox.hidden = noVisit || !regionPrefilled;
      var rq = document.getElementById('cfRegionReq'), op = document.getElementById('cfRegionOpt');
      if (rq) rq.hidden = true;
      if (op) op.hidden = false;
      if (regionBox.hidden) clearErr('region');
    }
  }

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
    syncMode(); /* [820차] */
  });
  f.subject.addEventListener('input', syncChips);
  f.subject.addEventListener('input', syncMode); /* [820차] */
  /* [820차] '직접 입력' 버튼: 숨겨 둔 과목 칸(subject)을 보여 줌 · 과목 버튼 값도 같은 칸에 들어가므로 전송 값은 그대로 */
  var ownChip = form.querySelector('.cf-chip-own');
  function revealSubject(focus) {
    if (!f.subject.hidden) return;
    f.subject.hidden = false;
    if (ownChip) ownChip.setAttribute('aria-expanded', 'true');
    if (focus) try { f.subject.focus(); } catch (e) {}
  }
  if (ownChip) ownChip.addEventListener('click', function () { if (f.subject.hidden) revealSubject(true); else f.subject.focus(); });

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
      /* [843차] 예전 회화 값(버튼 식별값·/english/·/conversation/japanese/ 규칙)은 글로벌회화로 선택하고 언어는 따로 기억 */
      if (s && LEGACY_CONV[s]) { convLang = LEGACY_CONV[s]; s = '글로벌회화'; }
      if (!s || !form.querySelector('.cf-chip[data-subject="' + s + '"]')) return;
      f.subject.value = s;
      syncChips();
    } catch (e) {}
  })();
  regionPrefilled = !!f.region.value.trim(); /* [820차] 지역 페이지에서 채운 지역이 있으면 수업 방식을 고르기 전에도 지역 칸을 보여 줌 */
  syncMode();

  /* [811차] 선생님 소개(teachers.html)의 카드 '무료 시범수업 상담하기'(consult.html?teacher=t020) → 희망 선생님 표시
     · 고유 번호(t + 숫자 3자리)만 받음 · 이름은 js/teachers-data.json(공개 프로필, tools/teachers/build.mjs 생성)에서 찾음 · 찾지 못하면 번호만 표시
     · 전송은 새 필드 없이 message 첫 줄 다음에 '희망 선생님: …' 한 줄 추가(buildMessage) · '선택 해제'를 누르면 보내지 않음 */
  var teacherPick = null;
  (function prefillTeacher() {
    try {
      var id = String(new URLSearchParams(location.search).get('teacher') || '').trim();
      if (!/^t\d{3}$/.test(id)) return;
      teacherPick = { id: id, name: '' };
      var box = document.createElement('div');
      box.className = 'cf-teacher';
      box.setAttribute('role', 'status');
      var p = document.createElement('p'), label = document.createElement('strong'), rm = document.createElement('button'), note = document.createElement('p');
      label.textContent = '희망 선생님: ' + id;
      p.appendChild(label);
      rm.type = 'button'; rm.className = 'cf-teacher-x'; rm.textContent = '선택 해제';
      rm.addEventListener('click', function () { teacherPick = null; box.parentNode && box.parentNode.removeChild(box); });
      p.appendChild(rm);
      note.className = 'cf-teacher-note';
      note.textContent = '희망 선생님의 수업 가능 여부는 학생의 학년, 과목, 일정 등을 확인한 후 안내드립니다.';
      box.appendChild(p); box.appendChild(note);
      var headEl = form.querySelector('.cf-head');
      if (headEl && headEl.parentNode) headEl.parentNode.insertBefore(box, headEl.nextSibling); else form.insertBefore(box, form.firstChild);
      if (window.fetch) fetch('js/teachers-data.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (map) {
        var t = map && map[id];
        if (t && teacherPick && teacherPick.id === id && /^[가-힣]\*[가-힣]{1,2}$/.test(t.name)) { teacherPick.name = t.name; label.textContent = '희망 선생님: ' + t.name + ' 선생님'; }
      }).catch(function () {});
    } catch (e) { teacherPick = null; }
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
  var CONSENT_VERSION = '2027-01-02'; // [843차] privacy.html 2027-01-02판(필수의 '방문수업 시 지역' 삭제·지역·희망 수업 방식 선택 명시) · 이전 '2026-12-30'(820) · 앞부분 '동의: 수집·이용(고지 ' 형식 그대로(Make 필터 호환)
  function buildMessage() {
    var who = f.applicant.value, note = who === '학부모' ? '(만 14세 미만 시 법정대리인 동의)' : who === '학생' ? '(만 14세 이상 확인)' : '';
    var base = '학교: ' + (f.school.value.trim() || '미입력') + ' / 신청자: ' + who + note + ' / 동의: 수집·이용(고지 ' + CONSENT_VERSION + '판)';
    /* [811차] 희망 선생님(선생님 소개 카드의 상담 버튼으로 온 경우만) — 첫 줄(동의 기록) 형식은 그대로 두고 다음 줄에 추가 */
    if (teacherPick) base += '\n희망 선생님: ' + (teacherPick.name ? safeLine(teacherPick.name, 10) + ' 선생님 ' : '') + '(' + teacherPick.id + ') · 수업 가능 여부 확인 필요';
    /* [820차] 선택 항목(입력한 것만) — 새 전송 필드 없이 message 한 줄씩 */
    /* [843차] 수업 방식은 항상 한 줄: 체크 = '화상수업 희망' / 해제 = '미선택' · 예전 회화 버튼으로 온 경우 관심 언어 한 줄(글로벌회화를 고른 채일 때만) */
    base += '\n희망 수업 방식: ' + (modeVal() || '미선택');
    if (convLang && subjTokens().indexOf('글로벌회화') >= 0) base += '\n관심 회화 언어: ' + safeLine(convLang, 10);
    var times = f.contact_time ? Array.prototype.filter.call(f.contact_time.length ? f.contact_time : [f.contact_time], function (x) { return x.checked; }).map(function (x) { return x.value; }) : [];
    if (times.length) base += '\n연락받기 편한 시간: ' + safeLine(times.join(', '), 40);
    if (f.memo && f.memo.value.trim()) base += '\n문의 사항: ' + safeLine(f.memo.value, 300);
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
      region: (regionShown() && f.region.value.trim()) || '미입력', /* [820차] 지역은 선택(방문만 필수) · 숨김·빈 칸 = '미입력'(school과 같은 방식) */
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
    regionPrefilled = false; convLang = ''; syncMode(); /* [820차] 수업 방식·지역 칸 초기 상태 · [843차] 예전 회화 언어 기억도 초기화 */
    var more = document.getElementById('cfMore'); if (more) more.open = false;
    if (ownChip) { f.subject.hidden = true; ownChip.setAttribute('aria-expanded', 'false'); }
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
    /* [820차] 화면 순서: 신청자 이름 → 휴대폰번호 → 학생 학년 → 희망 과목 → (방문 수업이면 지역) → 신청하시는 분 → 개인정보 동의 · 지역은 '방문'을 고른 경우만 필수(형식 확인 looksRegion 그대로) */
    if (!f.name.value.trim()) return fail(f.name, '신청자 이름을 입력해 주세요.');
    if (!/^01[0-9]{8,9}$/.test(phone)) return fail(f.phone, '휴대폰번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
    if (!f.grade.value) return fail(f.grade, '학생 학년을 선택해 주세요.');
    if (!f.subject.value.trim()) { revealSubject(false); return fail(f.subject, '희망 과목을 고르거나 입력해 주세요.'); } /* [820차] 숨긴 칸이면 보여 준 뒤 안내 */
    /* [843차] 방문 선택지 삭제 → 지역 필수 확인(looksRegion)은 쓰지 않음(지역은 선택 · 미리 채운 값 그대로 전송) */
    if (!f.applicant.value) return fail(f.applicant, '신청하시는 분(학부모 · 학생 본인)을 선택해 주세요.');
    /* [269차] 만 14세 미만 학생 본인 신청 차단 · [820차] 나이 칸(cfAgeBox)이 없는 화면은 '학생 본인 (만 14세 이상)' 선택 자체를 확인으로 봄 */
    if (f.applicant.value === '학생' && f.age14) {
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
            try { window.sigTrack.lead(submitId); } catch (err) {} /* [221차] Make 2xx 확인 후에만 generate_lead */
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
/* [799차] 대표 서비스 페이지 FAQ 더보기 — 아래 경로 목록(21쪽)에만 적용 · 지역 페이지·FAQ 6개 이하 페이지 제외
   · 기본 6개 = 기존 첫 4개 + 5~6번째는 ①무료 시범·체험 ②수업료·비용 ③수업 방식(방문·화상) 순으로 앞 4개에 없는 주제를 골라 올림(없으면 기존 순서)
   · 질문·답변(details) 통째로 화면 순서만 옮김 → 읽기·Tab 순서 일치 · 최초 HTML 원문과 JSON-LD는 그대로
   · 나머지 질문은 한 묶음(목록 바로 뒤 같은 class 목록)에 넣고 hidden="until-found" → Ctrl+F·텍스트 조각 주소로 찾으면 자동 펼침(beforematch)
     미지원 브라우저는 일반 숨김 + 더보기 버튼 · JS가 없거나 오류면 FAQ 전체가 원래대로 보임
   · 숨김은 hidden 속성으로 처리해 style.css 캐시가 옛 버전이어도 기능은 동작(버튼 모양만 기본) */
(function () {
  var PAGES = ['/tutoring/', '/subject/korean', '/subject/science', '/grade/elementary', '/grade/middle', '/grade/high',
    '/ged/', '/coding/', '/conversation/', '/conversation/japanese/', '/english/', '/english/adult/', '/english/business/',
    '/english/career/', '/english/expat/', '/english/interest/', '/english/international-school/', '/english/interview/',
    '/english/proficiency-test/', '/english/school/', '/english/speaking-test/'];
  var p = location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '');
  // [800차] 지역 학년(/area/…/elementary|middle|high/ · details name 아코디언 1열)·시·도 검정고시(/area/시·도/ged/ · 화상 전용)로 확대 · 카드형 지역 FAQ·/area/ 허브는 제외
  var SEL = '#faq .faq-list', grade = /^\/area\/.+\/(elementary|middle|high)\/$/.test(p), rged = /^\/area\/[^\/]+\/ged\/$/.test(p);
  // [801차] 카드형 지역 FAQ(지역 과목·구·군 허브·시·도 대문 · article.rg-faq-item = h3+p 항상 펼침) → 질문별 아코디언 + 더보기 · /area/ 허브·지역 코딩 제외
  var card = !grade && !rged && /^\/area\/.+\/$/.test(p) && !/\/coding\/$/.test(p);
  if (grade) SEL = '#faq .rg-faq-grid.vz-faq';
  else if (card) SEL = '#faq .rg-faq-grid:not(.vz-faq)';
  else if (!rged && PAGES.indexOf(p) < 0) return;
  var list = document.querySelector(SEL);
  if (!list || list.getAttribute('data-faq-more') || document.querySelector('#faq .ah-faq-more, #faq .fm-group')) return;
  var items = [], TAG = card ? 'ARTICLE' : 'DETAILS';
  for (var c = list.firstElementChild; c; c = c.nextElementSibling) { if (c.tagName !== TAG) return; items.push(c); } // FAQ 카드만 있는 목록에만
  var SHOW = 6;
  if (!card) { if (items.length > SHOW) run(); return; }
  // [802차] 카드형은 전용 CSS(css/faq-card.css)를 이 스크립트가 직접 불러온 뒤 변환 → 옛 style.css 캐시와 섞여도 기본 버튼 모양이 보이지 않음
  //   · CSS를 못 불러오면 변환하지 않아 기존 카드(답변 펼침) 그대로 · 카드 6개 이하(지역 과목 80쪽)는 아코디언만, 더보기 없음
  var ln = document.querySelector('link[data-faq-card]');
  if (!ln) { ln = document.createElement('link'); ln.rel = 'stylesheet'; ln.href = '/css/faq-card.css?v=802'; ln.setAttribute('data-faq-card', ''); document.head.appendChild(ln); }
  var ready = function () { var ok = false; try { ok = !!(ln.sheet && ln.sheet.cssRules.length); } catch (e) {} if (ok) run(); }; // 실패해도 빈 sheet가 생길 수 있어 규칙이 실제로 들어왔는지 확인
  if (ln.sheet) ready(); else ln.addEventListener('load', ready);
  function run() {
  if (list.getAttribute('data-faq-more')) return;
  list.setAttribute('data-faq-more', '1');
  var UF = 'onbeforematch' in document.body; // hidden="until-found" 지원(Chrome·Edge 102+, Firefox 139+)
  function hide(el, on) { // on=true 숨김 · until-found 지원 시 찾기(Ctrl+F)로 자동 펼침, 미지원 시 일반 숨김
    if (!on) { el.removeAttribute('hidden'); el.style.display = ''; }
    else if (UF) el.setAttribute('hidden', 'until-found');
    else { el.hidden = true; el.style.display = 'none'; }
  }
  var acc = [], openAcc = null;
  if (card) {
    // 질문 h3 안 글자 → button(aria-expanded·aria-controls) · 답변(h3 뒤 내용) → div.cf-a로 감싸기 · 원문 노드는 옮기기만 함
    items.forEach(function (a, i) {
      var h = a.querySelector('h3');
      if (!h || h.parentNode !== a) throw new Error('faq card');
      var b = document.createElement('button'), qt = document.createElement('span'), ic = document.createElement('span'), ans = document.createElement('div');
      b.type = 'button'; b.className = 'cf-q'; b.id = 'cf-q' + i; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'cf-a' + i);
      qt.className = 'cf-qt'; ic.className = 'cf-ico'; ic.setAttribute('aria-hidden', 'true');
      while (h.firstChild) qt.appendChild(h.firstChild);
      b.appendChild(qt); b.appendChild(ic); h.appendChild(b);
      ans.className = 'cf-a'; ans.id = 'cf-a' + i;
      while (h.nextSibling) ans.appendChild(h.nextSibling);
      a.appendChild(ans);
      acc.push({ a: a, b: b, ans: ans });
    });
    // [802차] PC 2열: 펼친 카드와 같은 줄의 짝 카드를 함께 한 줄 전체 너비로(.cf-wide) → 빈칸·순서 바뀜 없음, 접으면 2열 복원
    //   · 누른 질문은 화면 위치를 그대로 두도록 스크롤 보정(오른쪽 카드를 펼쳐 한 줄 아래로 내려가도, 위쪽 긴 답변이 접혀도 튀지 않음)
    var pair = function (x, on) {
      var sib = x.a.parentNode.children, i = Array.prototype.indexOf.call(sib, x.a), m = sib[i % 2 ? i - 1 : i + 1];
      x.a.classList.toggle('cf-wide', on);
      if (m) m.classList.toggle('cf-wide', on);
    };
    openAcc = function (x, on, keep) {
      var t0 = keep ? keep.getBoundingClientRect().top : 0;
      if (on) acc.forEach(function (y) { if (y !== x && y.b.getAttribute('aria-expanded') === 'true') openAcc(y, false); }); // 다른 질문을 열면 기존 답변 접기
      hide(x.ans, !on);
      x.b.setAttribute('aria-expanded', on ? 'true' : 'false');
      x.a.classList.toggle('is-open', on);
      pair(x, on);
      if (keep) {
        var d = keep.getBoundingClientRect().top - t0;
        if (Math.abs(d) > 1) { try { window.scrollTo({ top: window.scrollY + d, behavior: 'instant' }); } catch (e) { window.scrollTo(0, window.scrollY + d); } }
      }
    };
    acc.forEach(function (x) {
      x.b.addEventListener('click', function () { openAcc(x, x.b.getAttribute('aria-expanded') !== 'true', x.b); });
      x.ans.addEventListener('beforematch', function () { openAcc(x, true); }); // 찾기로 접힌 답변 안 글자를 찾으면 그 답변 펼침
    });
    items.forEach(function (a) { a.classList.add('cf-item'); });
    list.classList.add('cf-on');
    acc.forEach(function (x) { hide(x.ans, true); }); // 변환을 모두 마친 뒤 한꺼번에 접기 → 도중 오류면 답변이 보인 채로 남음
    if (items.length <= SHOW) return;
  }
  // 화상 전용(방문 없음) 서비스 = 코딩·검정고시·회화·영어회화 → 수업 방식은 화상·전화 질문으로
  var remote = rged || /^\/(coding|ged|conversation|english)\//.test(p);
  var TOPICS = [/시범|체험/, /수업료|비용|가격/, remote ? /화상|전화/ : /방문|화상/];
  function q(d) { var s = d.querySelector('summary, h3'); return s ? s.textContent : ''; }
  var head = items.slice(0, 4), rest = items.slice(4), pick = [];
  TOPICS.forEach(function (re) {
    if (pick.length >= 2) return;
    if (head.some(function (d) { return re.test(q(d)); }) || pick.some(function (d) { return re.test(q(d)); })) return; // 앞 4개·이미 고른 질문에 있는 주제는 건너뜀
    for (var i = 0; i < rest.length; i++) if (pick.indexOf(rest[i]) < 0 && re.test(q(rest[i]))) { pick.push(rest[i]); return; }
  });
  rest.forEach(function (d) { if (pick.length < 2 && pick.indexOf(d) < 0) pick.push(d); });
  var shown = head.concat(pick), extra = items.filter(function (d) { return shown.indexOf(d) < 0; });
  shown.concat(extra).forEach(function (d) { list.appendChild(d); }); // 화면 순서 = 읽기·Tab 순서
  var group = document.createElement('div');
  group.className = list.className + ' fm-group';
  group.id = 'faq-more-list';
  extra.forEach(function (d) { group.appendChild(d); });
  list.parentNode.insertBefore(group, list.nextSibling);
  var wrap = document.createElement('div'), btn = document.createElement('button');
  wrap.className = 'fm-wrap';
  btn.type = 'button';
  btn.className = 'fm-btn';
  btn.setAttribute('aria-controls', group.id);
  wrap.appendChild(btn);
  group.parentNode.insertBefore(wrap, group.nextSibling);
  var gap = parseFloat(getComputedStyle(list).rowGap) || 12;
  function set(open) {
    group.style.marginTop = open ? gap + 'px' : '0';
    hide(group, !open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.innerHTML = open ? '추가 질문 접기 <span class="fm-arrow" aria-hidden="true">∧</span>' : '자주 묻는 질문 ' + extra.length + '개 더보기 <span class="fm-arrow" aria-hidden="true">∨</span>';
  }
  btn.addEventListener('click', function () {
    var open = btn.getAttribute('aria-expanded') !== 'true';
    var had = group.contains(document.activeElement);
    set(open);
    if (open) { var s = extra[0].querySelector('summary, .cf-q'); if (s) s.focus({ preventScroll: true }); }
    else if (had) btn.focus({ preventScroll: true });
  });
  group.addEventListener('beforematch', function () { set(true); }); // 찾기로 펼쳐질 때 버튼 상태 맞춤
  function fromHash() {
    var h = location.hash.slice(1), t = null;
    if (!h) return;
    try { t = document.getElementById(decodeURIComponent(h)); } catch (e) {}
    if (t && group.contains(t)) { set(true); var d = t.closest('details'); if (d) d.open = true; if (openAcc) acc.forEach(function (x) { if (x.a.contains(t)) openAcc(x, true); }); t.scrollIntoView(); }
  }
  set(false);
  fromHash();
  window.addEventListener('hashchange', fromHash);
  }
})();
