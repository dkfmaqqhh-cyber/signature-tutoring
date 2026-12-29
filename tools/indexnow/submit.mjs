// tools/indexnow/submit.mjs — IndexNow 변경 URL 수동 제출 도구 (746차 · 749차 제출 기록 위치 = Git 공통 디렉터리)
// 기본 = dry-run(전송 없음). 실제 전송은 --submit 이 있을 때만, 1회 POST, 재시도 없음.
// 사용법·보호 규칙은 tools/indexnow/README.md
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const HOST = 'signaturetutoring.co.kr';
export const ORIGIN = `https://${HOST}`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';
export const MAX_URLS = 20;
const RESUBMIT_HOURS = 24;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// [749차] 제출 기록 = Git 공통 디렉터리(<.git>/indexnow/submit-log.json) — 모든 worktree가 같은 기록 사용, worktree를 지워도 남고 커밋·공개되지 않음
//   · 이 PC의 저장소 안에서만 공유(회사·집 PC 등 다른 복제본과는 공유되지 않음)
//   · 예전 위치(tools/indexnow/submit-log.json)에 기록이 있으면 읽을 때 합쳐 새 위치로 옮김(삭제하지 않음)
const LEGACY_LOG = path.join(path.dirname(fileURLToPath(import.meta.url)), 'submit-log.json');
export function logFile(root = ROOT) {
  try {
    const dir = execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
    return dir ? path.join(path.resolve(root, dir), 'indexnow', 'submit-log.json') : null;
  } catch { return null; }
}
// 내부 작업용 경로(공개 콘텐츠가 아님)
const BLOCKED_PREFIX = ['/backup/', '/tools/', '/reports/', '/.git', '/.github/', '/CLAUDE'];

// 저장소 루트의 인증 파일(32자리 16진수 이름 .txt, 내용 = 키) 1개를 찾는다
export function readKey(root = ROOT) {
  const files = fs.readdirSync(root).filter(f => /^[0-9a-f]{32}\.txt$/.test(f));
  if (files.length !== 1) throw new Error(`인증 파일은 저장소 루트에 정확히 1개여야 합니다(현재 ${files.length}개).`);
  const key = files[0].slice(0, 32);
  const body = fs.readFileSync(path.join(root, files[0]), 'utf8').trim();
  if (body !== key) throw new Error(`인증 파일 내용이 파일 이름(키)과 다릅니다: ${files[0]}`);
  return key;
}

// [824차] sitemap.xml 이 목차(sitemapindex)면 가리키는 자식 사이트맵(저장소 루트 파일)의 페이지 주소를 모음
export function readSitemap(root = ROOT) {
  const locs = file => [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1]);
  const xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  if (!/<sitemapindex[\s>]/.test(xml)) return new Set(locs('sitemap.xml'));
  return new Set(locs('sitemap.xml').flatMap(u => locs(new URL(u).pathname.slice(1))));
}

// URL 하나를 검사해 { url } 또는 { reason } 반환
export function checkUrl(raw, { sitemap, root = ROOT }) {
  const s = String(raw).trim();
  if (!s) return { reason: '빈 값' };
  let u;
  try { u = new URL(s.startsWith('/') ? ORIGIN + s : s); } catch { return { reason: 'URL 형식 오류' }; }
  if (u.protocol !== 'https:') return { reason: 'https 주소만 허용' };
  if (u.hostname !== HOST || u.port || u.username || u.password) return { reason: `공식 도메인(${HOST})만 허용` };
  if (u.search) return { reason: '쿼리(UTM 등) 주소 제출 금지' };
  if (s.includes('#')) return { reason: '앵커(#) 주소 제출 금지' };
  const p = decodeURIComponent(u.pathname);
  if (BLOCKED_PREFIX.some(b => p.startsWith(b))) return { reason: '내부 작업용 경로 제출 금지' };
  if (!(p.endsWith('/') || p.endsWith('.html'))) return { reason: '페이지 주소(/ 또는 .html)만 허용' };
  const file = path.join(root, p.endsWith('/') ? p + 'index.html' : p);
  if (!fs.existsSync(file)) return { reason: '저장소에 없는 페이지' };
  const href = ORIGIN + u.pathname;
  if (!sitemap.has(href)) return { reason: 'sitemap.xml에 없는 주소(대표 주소 형태인지 확인)' };
  const html = fs.readFileSync(file, 'utf8');
  if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html)) return { reason: 'noindex 페이지' };
  return { url: href };
}

// git 변경 파일(.html) → 페이지 주소
export function changedUrls(range, root = ROOT) {
  const out = execFileSync('git', ['-C', root, 'diff', '--name-only', '--diff-filter=AM', range], { encoding: 'utf8' });
  return out.split(/\r?\n/).filter(f => f.endsWith('.html'))
    .map(f => '/' + f.replace(/(^|\/)index\.html$/, '$1'));
}

const readJson = f => { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return Array.isArray(v) ? v : []; } catch { return []; } };
// 기록 항목 = { time, status, urls } 만 저장(개인 정보 없음)
export function readLog(file = logFile(), legacy = LEGACY_LOG) {
  const log = file ? readJson(file) : [];
  const key = e => e.time + ' ' + e.status + ' ' + (e.urls || []).join(',');
  const have = new Set(log.map(key));
  const add = (legacy && fs.existsSync(legacy) ? readJson(legacy) : []).filter(e => e && e.time && !have.has(key(e)));
  if (add.length && file) {
    const merged = [...log, ...add].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    writeLog(merged, file);
    console.log(`예전 위치 제출 기록 ${add.length}건을 공통 기록으로 옮김: ${file}`);
    return merged;
  }
  return [...log, ...add];
}
function writeLog(log, file = logFile()) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(log.slice(-200), null, 1));
}

// 입력 목록 → 제출 목록(검사·중복 제거·한도·최근 제출 차단)
export function prepare(inputs, { root = ROOT, log = readLog(), now = Date.now() } = {}) {
  const sitemap = readSitemap(root);
  const ok = [], rejected = [], duplicate = [], recent = [];
  const since = now - RESUBMIT_HOURS * 3600e3;
  const recentSet = new Set(log.filter(e => e.status >= 200 && e.status < 300 && Date.parse(e.time) >= since).flatMap(e => e.urls));
  for (const raw of inputs) {
    const r = checkUrl(raw, { sitemap, root });
    if (r.reason) { rejected.push({ input: raw, reason: r.reason }); continue; }
    if (ok.includes(r.url)) { duplicate.push(r.url); continue; }
    if (recentSet.has(r.url)) { recent.push(r.url); continue; }
    ok.push(r.url);
  }
  const overLimit = ok.length > MAX_URLS;
  return { ok, rejected, duplicate, recent, overLimit };
}

export const STATUS = {
  200: ['성공', '제출 성공(API가 URL을 받음). 검색 색인 완료를 뜻하지 않습니다.'],
  202: ['접수', '접수됨, 키 검증 대기. 인증 파일이 운영 사이트에 열리는지 확인하세요. 색인 완료가 아닙니다.'],
  400: ['요청 형식 점검', '요청 형식 오류(Bad request). JSON 내용을 점검하세요.'],
  403: ['인증 파일 점검', '키가 유효하지 않음(Forbidden). 인증 파일 주소·내용을 점검하세요.'],
  422: ['도메인·규격 점검', 'URL이 host에 속하지 않거나 키 규격이 맞지 않음(Unprocessable Entity).'],
  429: ['요청 중단', '요청이 너무 많음(Too Many Requests). 오늘은 더 보내지 마세요.'],
};

async function main() {
  const args = process.argv.slice(2);
  const submit = args.includes('--submit');
  const checkKey = args.includes('--check-key');
  const inputs = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--submit' || a === '--check-key') continue;
    if (a === '--file') { inputs.push(...fs.readFileSync(args[++i], 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'))); continue; }
    if (a === '--changed') { inputs.push(...changedUrls(args[++i])); continue; }
    if (a.startsWith('--')) { console.error(`알 수 없는 옵션: ${a}`); process.exit(2); }
    inputs.push(a);
  }
  const key = readKey();
  const keyLocation = `${ORIGIN}/${key}.txt`;
  console.log(`모드: ${submit ? '실제 전송(--submit)' : 'dry-run(전송 없음)'}`);
  const LOG = logFile();
  console.log(`제출 기록: ${LOG || '찾을 수 없음(git 필요)'}`);
  // 기록 위치를 모르면 24시간 중복 차단을 보장할 수 없으므로 실제 전송 중단
  if (submit && !LOG) { console.error('제출 기록 위치(Git 공통 디렉터리)를 찾지 못해 전송하지 않습니다. PATH에 git이 있는지 확인하세요.'); process.exit(1); }

  if (checkKey || submit) {
    // 운영 인증 파일 확인(읽기 1회 · 제출 아님)
    const r = await fetch(keyLocation, { cache: 'no-store', signal: AbortSignal.timeout(15000) }).catch(e => ({ status: 0, text: async () => String(e) }));
    const body = (await r.text()).trim();
    const pass = r.status === 200 && body === key;
    console.log(`인증 파일 ${keyLocation} → HTTP ${r.status}, 본문 ${body === key ? '일치' : '불일치'}`);
    if (!pass) { console.error('인증 파일 확인 실패 → 중단'); process.exit(1); }
    if (checkKey && !inputs.length) return;
  }

  if (!inputs.length) { console.error('제출할 URL이 없습니다. README.md 사용법을 확인하세요.'); process.exit(2); }
  const p = prepare(inputs);
  p.rejected.forEach(r => console.log(`  차단  ${r.input}  — ${r.reason}`));
  p.duplicate.forEach(u => console.log(`  중복 제거  ${u}`));
  p.recent.forEach(u => console.log(`  최근 ${RESUBMIT_HOURS}시간 안에 제출됨 → 제외  ${u}`));
  p.ok.forEach(u => console.log(`  제출 대상  ${u}`));
  if (p.overLimit) { console.error(`제출 대상 ${p.ok.length}개 > 한도 ${MAX_URLS}개 → 전체 중단(사이트맵 일괄 제출 금지)`); process.exit(1); }
  if (!p.ok.length) { console.error('제출 대상 0개 → 중단'); process.exit(1); }

  const payload = { host: HOST, key, keyLocation, urlList: p.ok };
  if (!submit) {
    console.log('\n[dry-run] 보낼 내용(전송하지 않음):');
    console.log(`POST ${ENDPOINT}`);
    console.log(JSON.stringify(payload, null, 2));
    console.log(`\n실제 전송하려면 같은 명령 끝에 --submit 을 붙이세요. 대상 ${p.ok.length}개.`);
    return;
  }

  // 실제 전송: 1회만, 재시도 없음
  let status = 0;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    status = res.status;
  } catch (e) {
    console.error(`전송 실패(네트워크): ${e.message} — 재시도하지 않습니다.`);
  }
  const [label, msg] = STATUS[status] || ['기타', '예상하지 못한 응답. 재시도하지 말고 확인하세요.'];
  console.log(`HTTP ${status} ${label}: ${msg}`);
  const log = readLog(LOG);
  log.push({ time: new Date().toISOString(), status, urls: p.ok });
  writeLog(log, LOG);
  process.exit(status === 200 || status === 202 ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
