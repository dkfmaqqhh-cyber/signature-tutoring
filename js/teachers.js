/* [811차] 선생님 소개 목록
   · '내게 맞는 선생님 찾기'(기본 접힘) — 과목·학년·학습 고민·수업 방식(그룹마다 하나 선택) · 같은 목록의 카드만 보이거나 숨김
   · '수업 특징 더보기'(카드 안 details) — 한 번에 한 카드만 펼침, 다른 카드를 닫을 때 누른 버튼 위치 유지
   · 닫힌 카드는 같은 줄에서 높이를 맞춰 상담 버튼이 한 줄에 놓이게 함(펼친 카드만 길어짐)
   JS가 없으면 필터 없이 전체 목록이 보이고, 더보기는 브라우저 기본 펼침으로 동작합니다. */
(function () {
  var grid = document.getElementById('ttGrid');
  if (!grid) return;
  grid.classList.add('is-js');
  var cards = [].slice.call(grid.querySelectorAll('.tt-card'));
  var boxes = [].slice.call(grid.querySelectorAll('.tt-xbox'));
  var btn = document.getElementById('ttFind'), panel = document.getElementById('ttFilter'), sum = document.getElementById('ttFilterSum');
  var countEl = document.getElementById('ttCount'), empty = document.getElementById('ttEmpty'), reset = document.getElementById('ttReset');
  var chips = [].slice.call(document.querySelectorAll('.tt-chip'));
  var state = { subjects: '', grades: '', concerns: '', methods: '' };

  function syncHeights() {
    cards.forEach(function (c) { c.style.minHeight = ''; });
    var rows = {};
    cards.forEach(function (c) {
      if (c.hidden) return;
      var top = c.offsetTop;
      (rows[top] = rows[top] || []).push(c);
    });
    Object.keys(rows).forEach(function (k) {
      var closed = rows[k].filter(function (c) { var d = c.querySelector('.tt-xbox'); return !(d && d.open); });
      var max = 0;
      closed.forEach(function (c) { max = Math.max(max, c.offsetHeight); });
      if (closed.length > 1) closed.forEach(function (c) { c.style.minHeight = max + 'px'; });
    });
  }
  var raf = 0;
  function queueSync() { cancelAnimationFrame(raf); raf = requestAnimationFrame(syncHeights); }

  function matches(c) {
    for (var g in state) {
      if (!state[g]) continue;
      if ((c.getAttribute('data-' + g) || '').split(' ').indexOf(state[g]) < 0) return false;
    }
    return true;
  }
  function render() {
    var on = [], n = 0;
    for (var g in state) if (state[g]) on.push(state[g]);
    cards.forEach(function (c) { var m = matches(c); c.hidden = !m; if (m) n++; });
    empty.hidden = n > 0;
    countEl.innerHTML = on.length ? '조건에 맞는 선생님 <strong>' + n + '명</strong>' : '선생님 <strong>' + n + '명</strong>';
    if (sum) sum.textContent = on.length ? '· ' + on.join(' · ') : '';
    chips.forEach(function (b) { b.setAttribute('aria-pressed', String(state[b.getAttribute('data-group')] === b.getAttribute('data-value'))); });
    queueSync();
  }
  chips.forEach(function (b) {
    b.addEventListener('click', function () { state[b.getAttribute('data-group')] = b.getAttribute('data-value'); render(); });
  });
  if (reset) reset.addEventListener('click', function () { for (var g in state) state[g] = ''; render(); });
  if (btn && panel) {
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
    });
  }

  // 수업 특징 더보기: 한 카드만 펼침 + 다른 카드가 닫혀 화면이 밀리면 누른 버튼 위치를 되돌림
  boxes.forEach(function (d) {
    var sm = d.querySelector('summary');
    sm.addEventListener('click', function (e) {
      e.preventDefault();
      var before = sm.getBoundingClientRect().top;
      var willOpen = !d.open;
      boxes.forEach(function (o) { if (o !== d && o.open) o.open = false; });
      d.open = willOpen;
      syncHeights();
      var shift = sm.getBoundingClientRect().top - before;
      if (shift) window.scrollTo({ top: window.pageYOffset + shift, behavior: 'instant' }); // 공통 CSS의 부드러운 스크롤 대신 즉시 보정
    });
  });
  window.addEventListener('resize', queueSync);
  window.addEventListener('load', queueSync);
  grid.addEventListener('load', queueSync, true); // 이미지가 늦게 들어와도 다시 맞춤
  render();
})();
