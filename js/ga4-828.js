/* [828차] GA4(G-JQ98E36W6G) 기본 측정 + 문의 클릭 이벤트 3종 — 공개 HTML <head>에서 gtag.js(async) 다음에 불러옴
   · js/script.js(820차 작업과 충돌 방지)는 수정하지 않음 — script.js의 자체 GA 모듈은 ANALYTICS_ENABLED=false 그대로라 중복 전송 없음
   · 이벤트 매개변수는 page_path(현재 페이지 경로)만 — 이름·연락처·입력값·전화번호·링크 주소 값은 보내지 않음 */
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-JQ98E36W6G');

document.addEventListener('click', function(e) {
  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
  if (!a) return;
  var href = a.getAttribute('href') || '';
  if (href.indexOf('consult.html') !== -1) {
    gtag('event', 'consult_click', { page_path: location.pathname });
  } else if (href.indexOf('open.kakao.com') !== -1) {
    gtag('event', 'kakao_click', { page_path: location.pathname });
  } else if (href.indexOf('tel:') === 0) {
    gtag('event', 'tel_click', { page_path: location.pathname });
  }
});
