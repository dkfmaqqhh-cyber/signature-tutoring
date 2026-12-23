// [770차] 과외마루 기존 고교 목록(base)과 NEIS 학교기본정보를 대조해 학교 데이터·검토 목록·URL 대응표를 만듭니다.
// 실행(저장소 루트): node tools/school/build.mjs --neis=tools/school/data/neis-high-<기준일>.json [--assign=코드,코드… | --assign=all] [--out=tools/school]
// 원칙
// - base(기존 2,396개교 원본)는 읽기만 합니다. 수정·삭제하지 않습니다.
// - 이름·지역이 정확히 같은 것만 자동으로 짝짓습니다. 나머지(교명 변경 후보, 폐교·통합 후보, 지역 불일치, 사이트에 없는 학교)는 review.json에 두고 자동 수정하지 않습니다.
// - 내부 식별 기준은 NEIS 학교코드(SD_SCHUL_CODE)입니다. URL 식별자는 slug-map.json에 한 번 정하면 바꾸지 않습니다(교명이 바뀌어도 유지).
// - 새 URL 식별자는 --assign으로 지정한 학교에만 대응표에 추가합니다. 나머지는 제안값만 review.json에 둡니다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
const DIR = path.resolve(args.out || 'tools/school');
const BASE_FILE = args.base || 'tools/school/base/area-schools-20261223.json';
if (!args.neis) { console.error('--neis=<neis-high-기준일.json> 필요'); process.exit(1); }
const base = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8'));
const neis = JSON.parse(fs.readFileSync(args.neis, 'utf8'));
const MAP_FILE = path.join(DIR, 'slug-map.json');
const slugMap = fs.existsSync(MAP_FILE) ? JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')) : { note: '', schools: {} };

// 지역 이름 → /area/ 경로: 상담 자동 입력에 쓰는 기존 표(js/area-regions.js)를 그대로 읽음
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync('js/area-regions.js', 'utf8'), ctx);
const REG = ctx.window.SIG_AREA_REGIONS;
const ATPT = { B10: 'seoul', C10: 'busan', D10: 'daegu', E10: 'incheon', F10: 'gwangju', G10: 'daejeon', H10: 'ulsan', I10: 'sejong', J10: 'gyeonggi', K10: 'gangwon', M10: 'chungbuk', N10: 'chungnam', P10: 'jeonbuk', Q10: 'jeonnam', R10: 'gyeongbuk', S10: 'gyeongnam', T10: 'jeju' };
const sggByName = {}; // sido → { '부평구': 'bupyeong', ... }
for (const [k, v] of Object.entries(REG)) { const p = k.split('/'); if (p.length !== 2) continue; const nm = String(v).split(' ').slice(1).join(' '); if (!nm) continue; (sggByName[p[0]] ??= {})[nm] = p[1]; }
function sggOf(sido, addr) {
  if (sido === 'sejong') return null;
  const t = String(addr || '').trim().split(/\s+/); const m = sggByName[sido] || {};
  return m[t[1]] || m[`${t[1]} ${t[2]}`] || undefined; // undefined = 지역 표에서 못 찾음(검토)
}
const proposeSlug = eng => {
  if (!eng) return null;
  const s = eng.toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/\bhigh school\b/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return s ? `${s}-hs` : null;
};

const nRows = neis.schools.map(r => ({ ...r, sido: ATPT[r.atpt] }));
const byKey = new Map(); for (const r of nRows) { const k = r.sido + '|' + r.name; byKey.set(k, (byKey.get(k) || []).concat(r)); }
const nameSidos = {}; for (const r of nRows) (nameSidos[r.name] ??= new Set()).add(r.sido);

const out = [], review = { baseNotInNeis: [], neisNotInBase: [], regionMismatch: [], ambiguous: [], regionUnknown: [], renameCandidates: [], slugProposed: [], slugCollision: [] };
const used = new Set();
for (const b of base.schools) {
  const c = byKey.get(b.sido + '|' + b.name) || [];
  if (c.length > 1) { review.ambiguous.push({ ...b, candidates: c.map(x => x.code) }); out.push({ code: null, name: b.name, sido: b.sido, sgg: b.sgg, status: '검토(NEIS 후보 여러 개)' }); continue; }
  if (!c.length) { review.baseNotInNeis.push(b); out.push({ code: null, name: b.name, sido: b.sido, sgg: b.sgg, status: '검토(NEIS 미확인)' }); continue; }
  const r = c[0]; used.add(r.code);
  const nsgg = sggOf(b.sido, r.addr);
  if (nsgg === undefined) review.regionUnknown.push({ code: r.code, name: r.name, sido: b.sido, addr: r.addr, siteSgg: b.sgg });
  else if (b.sido !== 'sejong' && !b.sgg.includes(nsgg)) review.regionMismatch.push({ code: r.code, name: r.name, sido: b.sido, siteSgg: b.sgg, neisSgg: nsgg, addr: r.addr });
  const m = slugMap.schools[r.code];
  out.push({
    code: r.code, name: r.name, sido: b.sido, sgg: b.sido === 'sejong' ? null : (nsgg ?? b.sgg[0]), siteSgg: b.sgg,
    slug: m ? m.slug : null, path: m ? m.path : null, eng: r.eng, fond: r.fond, hsType: r.hsType, gen: r.gen, special: r.special, coedu: r.coedu,
    addr: r.addr, homepage: r.homepage, homonym: (nameSidos[r.name]?.size || 0) > 1, status: '운영(NEIS 등재)', neisLoad: r.load
  });
}
for (const r of nRows) if (!used.has(r.code)) review.neisNotInBase.push({ code: r.code, name: r.name, sido: r.sido, sgg: sggOf(r.sido, r.addr) ?? null, hsType: r.hsType, special: r.special, addr: r.addr });
// 교명 변경 후보: 사이트에만 있는 학교와 NEIS에만 있는 학교가 같은 시·군·구에 있으면 짝으로 제시(자동 적용 안 함)
for (const b of review.baseNotInNeis) for (const n of review.neisNotInBase) if (n.sido === b.sido && (b.sido === 'sejong' || b.sgg.includes(n.sgg))) review.renameCandidates.push({ site: b.name, neis: n.name, code: n.code, sido: b.sido, sgg: n.sgg });

// URL 식별자: 지정한 학교만 대응표에 추가, 이미 있는 것은 그대로
const assign = args.assign === 'all' ? 'all' : new Set((args.assign || '').split(',').filter(Boolean));
const taken = new Set(Object.values(slugMap.schools).map(x => x.path));
for (const s of out) {
  if (!s.code || s.slug) continue;
  const slug = proposeSlug(s.eng); if (!slug) continue;
  const p = s.sido === 'sejong' ? `/school/sejong/${slug}/` : `/school/${s.sido}/${s.sgg}/${slug}/`;
  if (taken.has(p)) { review.slugCollision.push({ code: s.code, name: s.name, path: p }); continue; }
  if (assign === 'all' || assign.has(s.code)) {
    slugMap.schools[s.code] = { slug, path: p, sido: s.sido, sgg: s.sgg, nameAtAssign: s.name, engAtAssign: s.eng, assigned: new Date().toLocaleDateString('sv-SE') };
    taken.add(p); s.slug = slug; s.path = p;
  } else review.slugProposed.push({ code: s.code, name: s.name, path: p });
}

const meta = { built: new Date().toLocaleDateString('sv-SE'), base: { file: BASE_FILE, count: base.count, source: base.source }, neis: { file: args.neis, count: neis.count, loadDtm: neis.loadDtm, source: neis.source } };
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(path.join(DIR, 'schools.json'), JSON.stringify({ ...meta, count: out.length, matched: out.filter(x => x.code).length, schools: out }).replace(/\},\{/g, '},\n{'));
fs.writeFileSync(path.join(DIR, 'review.json'), JSON.stringify({ ...meta, counts: Object.fromEntries(Object.entries(review).map(([k, v]) => [k, v.length])), ...review }, null, 1));
slugMap.note = 'NEIS 학교코드 → URL 식별자 대응표. 한 번 정한 식별자는 교명이 바뀌어도 바꾸지 않습니다. 이전·폐교는 status로 따로 표시합니다.';
fs.writeFileSync(MAP_FILE, JSON.stringify(slugMap, null, 1));
console.log('기존', base.count, '· NEIS', neis.count, '· 짝지음', out.filter(x => x.code).length, '· 대응표', Object.keys(slugMap.schools).length);
console.log(JSON.stringify(Object.fromEntries(Object.entries(review).map(([k, v]) => [k, v.length]))));
