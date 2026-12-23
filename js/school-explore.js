/* [771차] 학교 탐색(/school/): school-index.json(지역 페이지 학교 목록 기준)으로 시·도 → 시·군·구 → 학교 목록과 학교명 검색을 채움
   · 학교별 페이지가 있는 학교(p)만 링크, 나머지는 글자 + 지역 고등학생과외 페이지 링크
   · 스크립트가 없거나 데이터를 못 불러오면 HTML에 있는 학교 페이지 링크만 보임(이동은 가능)
   · 주소의 #시도 또는 #시도-시군구로 들어오면 해당 접힘을 열어 둠 · 브라우저 저장소 사용 안 함 */
(function () {
  var list = document.getElementById('scRegionList');
  var q = document.getElementById('scQuery');
  var out = document.getElementById('scResults');
  if (!list || !q || !out) return;
  var DATA = null, ALL = [];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function rel(p) { return String(p).replace(/^\/school\//, ''); } // /school/ 기준 상대 주소
  function areaHigh(sido, sgg) { return '../area/' + sido + '/' + (sgg ? sgg + '/' : '') + 'high/'; }
  function norm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

  function openHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var t = document.getElementById(id);
    if (!t || t.tagName !== 'DETAILS') return;
    for (var p = t; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    t.scrollIntoView({ block: 'start' });
  }

  function render() {
    DATA.sido.forEach(function (sd) {
      var box = list.querySelector('details.sc-sido[data-sido="' + sd.id + '"] .sc-sgg-list');
      if (!box) return;
      var frag = document.createDocumentFragment();
      sd.sgg.forEach(function (g) {
        var d = el('details', 'sc-sgg'); d.id = sd.id + (g.id ? '-' + g.id : '-all');
        var old = document.getElementById(d.id); if (old && old.open) d.open = true;
        var sm = el('summary', null, g.name + ' '); sm.appendChild(el('span', 'sc-count', g.schools.length + '곳'));
        d.appendChild(sm);
        var ul = el('ul');
        g.schools.forEach(function (s) {
          var li = el('li');
          if (s.p) { var a = el('a', 'is-school-link', s.n + ' 내신과외'); a.href = rel(s.p); li.appendChild(a); }
          else li.appendChild(el('span', null, s.n));
          ul.appendChild(li);
          ALL.push({ n: s.n, p: s.p, sido: sd, g: g });
        });
        var li2 = el('li', 'sc-area-link'); var a2 = el('a', null, (g.id ? g.name : sd.name) + ' 고등학생과외 보기 →'); a2.href = areaHigh(sd.id, g.id); li2.appendChild(a2); ul.appendChild(li2);
        d.appendChild(ul); frag.appendChild(d);
      });
      box.textContent = ''; box.appendChild(frag);
    });
    openHash();
  }

  function search() {
    var v = norm(q.value);
    out.textContent = '';
    if (v.length < 1) return;
    if (!DATA) { out.appendChild(el('p', 'sc-r-msg', '학교 목록을 불러오는 중입니다.')); return; }
    var hit = ALL.filter(function (s) { return norm(s.n).indexOf(v) >= 0; });
    hit.sort(function (a, b) { return (b.p ? 1 : 0) - (a.p ? 1 : 0) || a.n.localeCompare(b.n, 'ko'); });
    if (!hit.length) { out.appendChild(el('p', 'sc-r-msg', '찾는 학교가 없습니다. 지역별 과외 페이지에서 상담하실 수 있습니다.')); return; }
    var ul = el('ul');
    hit.slice(0, 30).forEach(function (s) {
      var li = el('li');
      var left = el('span'); left.appendChild(el('strong', null, s.n + ' ')); left.appendChild(el('span', 'sc-r-region', s.sido.name + (s.g.id ? ' ' + s.g.name : '')));
      li.appendChild(left);
      var a = el('a', null, s.p ? '학교 내신과외 보기 →' : '지역 고등학생과외 보기 →');
      a.href = s.p ? rel(s.p) : areaHigh(s.sido.id, s.g.id);
      li.appendChild(a); ul.appendChild(li);
    });
    out.appendChild(ul);
    if (hit.length > 30) out.appendChild(el('p', 'sc-r-msg', '검색 결과 ' + hit.length + '곳 중 30곳을 보여 드립니다. 이름을 더 입력해 주세요.'));
  }

  q.addEventListener('input', search);
  window.addEventListener('hashchange', openHash);
  openHash();
  fetch('school-index.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { DATA = j; render(); if (q.value) search(); }).catch(function () {});
})();
