/* [841차] 공통 상단 메뉴 '일대일수업' 펼침 동작 — PC 드롭다운 + 모바일 아코디언
   · 링크 3개는 HTML에 실제 a 태그로 있고 이 파일은 열고 닫기만 함(링크 생성 없음) · js/script.js(모바일 메뉴 열기·닫기) 미변경
   · PC: 마우스를 올리거나 클릭하면 열림, 메뉴 밖으로 나가거나 바깥 클릭·ESC·Tab으로 벗어나면 닫힘 · aria-expanded 동기화 */
(function () {
  var dd = document.querySelector('.sig-dd');
  if (dd) {
    var btn = dd.querySelector('.sig-dd-btn'), timer = null, byHover = false;
    var canHover = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    dd.classList.add('is-js');
    var set = function (open) {
      clearTimeout(timer);
      dd.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open) byHover = false;
    };
    dd.addEventListener('mouseenter', function () {
      if (!canHover) return;
      clearTimeout(timer);
      if (!dd.classList.contains('is-open')) { set(true); byHover = true; }
    });
    dd.addEventListener('mouseleave', function () {
      if (!canHover) return;
      clearTimeout(timer);
      timer = setTimeout(function () { set(false); }, 180);
    });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      if (byHover) { byHover = false; return; } /* 마우스를 올려 이미 열린 상태에서 누르면 열린 채 유지 */
      set(!dd.classList.contains('is-open'));
    });
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !dd.classList.contains('is-open')) return;
      var inside = dd.contains(document.activeElement);
      set(false);
      if (inside) btn.focus();
    });
    dd.addEventListener('focusout', function (e) { if (e.relatedTarget && !dd.contains(e.relatedTarget)) set(false); });
  }

  var acc = document.querySelector('.sig-macc');
  if (acc) {
    var abtn = acc.querySelector('.sig-macc-btn'), panel = acc.querySelector('.sig-macc-panel');
    abtn.addEventListener('click', function () {
      var open = panel.hidden;
      panel.hidden = !open;
      acc.classList.toggle('is-open', open);
      abtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
})();
