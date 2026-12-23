// [768차] 대표 이미지 생성기 — 저장소 루트에서 실행
//   node tools/thumbnail/generate.mjs <목록.json>
//   목록: [{ "path": "area/incheon/bupyeong/math", "place": "부평구", "subject": "math" }, ...]
//   선택: "label"(과목 문구 직접 지정), "foot"(하단 문구)
// 결과: <out>/<path>.jpg (OG용, 기본 720) · <out>/<path>.webp (본문 카드용, 기본 540) — 크기는 아래 옵션
// 필요: Node 22+, Microsoft Edge(또는 EDGE 환경변수로 Chromium 경로), 인터넷(Pretendard 글꼴 CDN)
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import os from 'node:os';
import { spawn } from 'node:child_process';
const ROOT = process.cwd();
if (!fs.existsSync(path.join(ROOT, 'tools/thumbnail/template.html'))) { console.error('저장소 루트에서 실행하세요'); process.exit(1); }
const args = Object.fromEntries(process.argv.slice(3).map(a => a.replace(/^--/, '').split('=')));
const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
// 크기·품질: --jpg=<OG JPG 한 변 px> --webp=<본문 WebP 한 변 px> --jq= --wq= --out=<저장 폴더, 저장소 기준>
const JPG_PX = +(args.jpg || 720), WEBP_PX = +(args.webp || 540), JPG_Q = +(args.jq || 86), WEBP_Q = +(args.wq || 82);
const OUT = args.out || 'images/thumb';
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const types = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); s.end(fs.readFileSync(p)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const PORT = srv.address().port;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'thumb-'));
const DBG = 9300 + Math.floor(Math.random() * 400);
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let ver; for (let i = 0; i < 40 && !ver; i++) { await new Promise(r => setTimeout(r, 250)); try { ver = await (await fetch(`http://127.0.0.1:${DBG}/json/version`)).json(); } catch {} }
if (!ver) { console.error('Edge 시작 실패'); process.exit(1); }
const t = await (await fetch(`http://127.0.0.1:${DBG}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.result.value;
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1080, deviceScaleFactor: 1, mobile: false });
const report = []; let fail = 0;
for (const it of list) {
  const qs = new URLSearchParams({ place: it.imageName || it.place, // [770차] 이미지용 이름(공식 약칭 확인 시만) 우선
    subject: it.subject, ...(it.label ? { label: it.label } : {}), ...(it.foot ? { foot: it.foot } : {}) });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/tools/thumbnail/template.html?${qs}` });
  await new Promise(r => setTimeout(r, 1200));
  const fit = await ev('window.__fit');
  if (!fit || !fit.font || !fit.fits) { console.error('실패(글꼴 또는 글자 넘침):', it.path, JSON.stringify(fit)); fail++; continue; }
  const out = path.resolve(ROOT, OUT, it.path); fs.mkdirSync(path.dirname(out), { recursive: true }); // [770차] --out 절대 경로 지원(전에는 저장소 경로 뒤에 붙음)
  const clip = { x: 0, y: 0, width: 1080, height: 1080 };
  const j = await send('Page.captureScreenshot', { format: 'jpeg', quality: JPG_Q, clip: { ...clip, scale: JPG_PX / 1080 } });
  fs.writeFileSync(out + '.jpg', Buffer.from(j.result.data, 'base64'));
  const w = await send('Page.captureScreenshot', { format: 'webp', quality: WEBP_Q, clip: { ...clip, scale: WEBP_PX / 1080 } });
  fs.writeFileSync(out + '.webp', Buffer.from(w.result.data, 'base64'));
  report.push({ path: it.path, jpgKB: +(fs.statSync(out + '.jpg').size / 1024).toFixed(1), webpKB: +(fs.statSync(out + '.webp').size / 1024).toFixed(1), placePx: fit.place, subjectPx: fit.subject });
}
console.table(report);
ws.close(); edge.kill(); srv.close(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(fail ? 1 : 0);
