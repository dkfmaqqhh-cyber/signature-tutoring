#!/usr/bin/env node
// [818차] 지역·학교 페이지 고정 상담 버튼 3개(무료 시범수업 신청·카카오톡 상담·전화상담) + 상담 영역 카카오톡 버튼 일괄 적용
//   node tools/cta/kakao-cta.mjs --check                 바뀔 파일만 세고 수정하지 않음
//   node tools/cta/kakao-cta.mjs                         area/·school/ 전체 적용
//   node tools/cta/kakao-cta.mjs --only=area/a/index.html,area/b/index.html
//   node tools/cta/kakao-cta.mjs --root=<폴더>            다른 복사본에서 실행
// · 대상: <nav class="sig-float rg-float"> 가 있는 페이지(공통 js/script.js 버튼 페이지는 이미 카카오톡 포함이라 제외)
// · 여러 번 실행해도 결과가 같음(고정 버튼은 매번 같은 모양으로 다시 만들고, 카카오톡 버튼·CSS 링크는 이미 있으면 넣지 않음)
// · 상담 영역: id="consult" 구역의 첫 .ar-cta-btn 바로 뒤 → 없으면 대문 .rgs-btns 의 .rgs-btn 뒤 → 둘 다 없으면 수정하지 않고 '위치 불분명'으로 보고
// · 기존 상담 신청 주소·전화 연결은 원래 nav에서 그대로 가져옴 · 808차 보호 페이지는 건드리지 않음
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KAKAO = 'https://open.kakao.com/o/sB24cATi'; // 기존 오픈채팅(js/script.js 공통 버튼·consult.html과 같음)
const CSS_V = '818';
const PROTECT = new Set(['index.html', 'tutoring/index.html', 'learning/index.html', 'ged/index.html', 'conversation/index.html', 'coding/index.html']);
const KSVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>';
const KBTN = `<a class="kk-cta-btn" href="${KAKAO}" target="_blank" rel="noopener">${KSVG.replace(' width="22" height="22"', '')}카카오톡 상담</a>`;

/** html 한 쪽에 적용. 반환 { html, status: 'ok'|'skip'|'unclear', where } */
export function applyKakaoCta(html, file = '') {
  if (PROTECT.has(file)) return { html, status: 'skip', where: '808 보호' };
  const a = html.indexOf('<nav class="sig-float rg-float');
  if (a < 0) return { html, status: 'skip', where: '대상 아님' };
  const nl = html.includes('\r\n') ? '\r\n' : '\n';
  // 상담 영역 위치 먼저 확인(불분명하면 아무것도 바꾸지 않음)
  let where = '';
  const hasK = html.includes('class="kk-cta-btn"');
  const cs = html.search(/<section\b[^>]*\bid="consult"[^>]*>/);
  const ce = cs >= 0 ? html.indexOf('</section>', cs) : -1;
  const inConsult = cs >= 0 && /<a class="ar-cta-btn\b[^"]*"[^>]*>[\s\S]*?<\/a>/.test(html.slice(cs, ce));
  const inHero = /<div class="rgs-btns">\s*<a class="ar-cta-btn rgs-btn"[^>]*>[\s\S]*?<\/a>/.test(html);
  if (hasK) where = '이미 있음'; else if (inConsult) where = '#consult'; else if (inHero) where = '대문'; else return { html, status: 'unclear', where: '상담 영역 없음' };
  // 1) 고정 버튼 nav: 원래 상담·전화 주소와 아이콘을 그대로 쓰고 같은 모양으로 다시 만듦
  const z = html.indexOf('</nav>', a) + 6; const nav = html.slice(a, z);
  const pick = cls => { const m = nav.match(new RegExp(`<a class="${cls}" href="([^"]+)"[^>]*>(<svg[\\s\\S]*?</svg>)`)); if (!m) throw new Error(`${file}: ${cls} 없음`); return { href: m[1], svg: m[2] }; };
  const c = pick('rgf-consult'), t = pick('rgf-phone');
  const ind = (html.slice(html.lastIndexOf('\n', a) + 1, a).match(/^[ \t]*/) || [''])[0];
  const newNav = [
    `<nav class="sig-float rg-float rgf3" aria-label="빠른 상담">`,
    `  <a class="rgf-consult" href="${c.href}" aria-label="무료 시범수업 신청" title="무료 시범수업 신청">${c.svg}<span aria-hidden="true">무료 시범수업 신청</span></a>`,
    `  <a class="rgf-kakao" href="${KAKAO}" target="_blank" rel="noopener" aria-label="카카오톡 상담(새 창)" title="카카오톡 상담">${KSVG}<span aria-hidden="true">카카오톡 상담</span></a>`,
    `  <a class="rgf-phone" href="${t.href}" aria-label="전화 상담 연결" title="전화상담">${t.svg}<span aria-hidden="true">전화상담</span></a>`,
    `</nav>`].join(nl + ind);
  html = html.slice(0, a) + newNav + html.slice(z);
  // 2) 상담 영역 카카오톡 버튼(한 번만)
  if (!hasK) {
    if (where === '#consult') {
      const s = html.search(/<section\b[^>]*\bid="consult"[^>]*>/), e = html.indexOf('</section>', s);
      const seg = html.slice(s, e).replace(/(\n([ \t]*)<a class="ar-cta-btn\b[^"]*"[^>]*>[\s\S]*?<\/a>)/, (m, all, sp) => `${all}${nl}${sp}${KBTN}`);
      html = html.slice(0, s) + seg + html.slice(e);
    } else {
      html = html.replace(/(<div class="rgs-btns">(\s*)<a class="ar-cta-btn rgs-btn"[^>]*>[\s\S]*?<\/a>)/, (m, all, sp) => `${all}${sp.replace(/^\r?\n/, nl)}${KBTN}`);
    }
  }
  // 3) CSS 링크(style.css 바로 뒤, 같은 경로 접두어)
  if (!html.includes('css/kakao-cta.css')) {
    html = html.replace(/(<link rel="stylesheet" href="([^"]*)css\/style\.css[^"]*">[^\r\n]*)/, (m, line, pre) => `${line}${nl}<link rel="stylesheet" href="${pre}css/kakao-cta.css?v=${CSS_V}">`); // 같은 줄 끝 주석은 그대로 두고 다음 줄에
    if (!html.includes('css/kakao-cta.css')) throw new Error(`${file}: style.css 링크 없음`);
  } else html = html.replace(/css\/kakao-cta\.css\?v=\d+/, `css/kakao-cta.css?v=${CSS_V}`);
  return { html, status: 'ok', where };
}

// ── 명령줄 ──
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = k => (process.argv.find(x => x.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
  const ROOT = path.resolve(arg('root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
  const CHECK = process.argv.includes('--check');
  const ONLY = arg('only') ? arg('only').split(',') : null;
  const files = [];
  const walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) files.push(p); } };
  for (const d of ['area', 'school']) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  let changed = 0, targets = 0; const by = {}, unclear = [];
  for (const f of ONLY || files) {
    const p = path.join(ROOT, f); const before = fs.readFileSync(p, 'utf8');
    const r = applyKakaoCta(before, f);
    if (r.status === 'skip') continue;
    if (r.status === 'unclear') { unclear.push(f); continue; }
    targets++; by[r.where] = (by[r.where] || 0) + 1;
    if (r.html !== before) { changed++; if (!CHECK) fs.writeFileSync(p, r.html); }
  }
  console.log(`대상 ${targets}쪽 · ${CHECK ? '바뀔' : '바뀐'} 파일 ${changed}쪽 · 카카오톡 버튼 위치 ${JSON.stringify(by)} · 위치 불분명(수정 안 함) ${unclear.length}쪽${unclear.length ? ' ' + unclear.join(', ') : ''}`);
}
