/* [810차] 학교별 시험 일정 구역 — 학교급 탭 + 학교급마다 6곳 넘으면 더보기
   최초 HTML에는 모든 학교·날짜가 들어 있고, 이 파일은 보이는 범위만 바꿉니다(FAQ 더보기와 별도). */
(function () {
  var sec = document.getElementById('exam-schedule');
  if (!sec) return;
  var panels = [].slice.call(sec.querySelectorAll('.es-panel'));
  panels.forEach(function (p) {
    var extra = [].slice.call(p.querySelectorAll('tr[data-es-more]'));
    if (!extra.length) return;
    var n = extra.length, label = '학교 ' + n + '곳 더 보기';
    extra.forEach(function (r) { r.hidden = true; });
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'es-morebtn'; b.textContent = label;
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') !== 'true';
      extra.forEach(function (r) { r.hidden = !open; });
      b.setAttribute('aria-expanded', String(open));
      b.textContent = open ? '접기' : label;
    });
    p.appendChild(b);
  });
  // 시험 일정 전체 접기 — JS가 없거나 이 부분 전에 오류가 나면 펼친 상태(전체 자료)로 남음
  var body = sec.querySelector('.es-body'), tog = sec.querySelector('.es-toggle'), cls = sec.querySelector('.es-close');
  if (body && tog) {
    var tt = tog.querySelector('.es-toggle-t'), ti = tog.querySelector('.es-toggle-i'), openText = tt.textContent;
    var uf = 'onbeforematch' in document.body; /* 찾기(Ctrl+F)로 날짜·학교를 찾으면 자동으로 펼침 */
    var setOpen = function (on) {
      tog.setAttribute('aria-expanded', String(on));
      tt.textContent = on ? '시험 일정 접기' : openText;
      ti.textContent = on ? '∧' : '∨';
      if (on) body.removeAttribute('hidden');
      else if (uf) body.setAttribute('hidden', 'until-found');
      else body.hidden = true;
      if (cls) cls.hidden = !on;
    };
    tog.addEventListener('click', function () { setOpen(tog.getAttribute('aria-expanded') !== 'true'); });
    if (cls) cls.addEventListener('click', function () { setOpen(false); tog.focus(); });
    body.addEventListener('beforematch', function () { setOpen(true); });
    tog.hidden = false;
    setOpen(/^#(exam-schedule|es-body|es-middle|es-high)$/.test(location.hash));
  }
  var tabs = [].slice.call(sec.querySelectorAll('.es-tab'));
  var bar = sec.querySelector('.es-tabs');
  if (tabs.length < 2 || tabs.length !== panels.length) return;
  sec.classList.add('es-js');
  bar.hidden = false;
  function select(i, focus) {
    tabs.forEach(function (t, k) {
      var on = k === i;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels[k].hidden = !on;
    });
    if (focus) tabs[i].focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(i); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, last = tabs.length - 1;
      if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); select((i + (k === 'ArrowRight' ? 1 : last)) % tabs.length, true); }
      else if (k === 'Home') { e.preventDefault(); select(0, true); }
      else if (k === 'End') { e.preventDefault(); select(last, true); }
    });
  });
  var ids = panels.map(function (p) { return p.id; });
  select(Math.max(0, ids.indexOf(location.hash.slice(1))));
})();
