// tools/indexnow/test-submit.mjs — 제출 도구 차단 규칙 자체 점검 (746차)
// 네트워크 전송 없음 · 사이트 파일 수정 없음
import { prepare, readKey, MAX_URLS, ORIGIN } from './submit.mjs';

globalThis.fetch = () => { throw new Error('점검 중 네트워크 사용 금지'); };
let fail = 0;
const t = (name, cond) => { console.log(`${cond ? '통과' : '실패'}  ${name}`); if (!cond) fail++; };

const key = readKey();
t('인증 키 32자리 16진수·파일 내용 일치', /^[0-9a-f]{32}$/.test(key));

const r = prepare([
  '/english/',
  'https://signaturetutoring.co.kr/english/',            // 중복
  '/conversation/japanese/',
  'https://www.signaturetutoring.co.kr/english/',        // 다른 호스트
  'https://example.com/english/',                         // 다른 도메인
  'http://signaturetutoring.co.kr/english/',              // http
  '/english/?utm_source=naver_blog&utm_medium=organic',   // UTM
  '/english/#faq',                                        // 앵커
  '/tools/indexnow/README.md',                            // 내부 작업용
  '/backup/',                                             // 내부 작업용
  '/sitemap.xml',                                         // 페이지 아님
  `/${key}.txt`,                                          // 인증 파일
  '/no-such-page/',                                       // 없는 페이지
  '/english/index.html',                                  // sitemap 대표 주소 아님
], { log: [] });
t('정상 2개만 제출 대상', JSON.stringify(r.ok) === JSON.stringify([`${ORIGIN}/english/`, `${ORIGIN}/conversation/japanese/`]));
t('중복 1개 제거', r.duplicate.length === 1);
t('차단 11개', r.rejected.length === 11);
for (const x of r.rejected) console.log(`      차단 ${x.input} — ${x.reason}`);
t('한도 이내', !r.overLimit);

// 최근 24시간 안에 성공 제출한 URL은 제외
const now = Date.now();
const r2 = prepare(['/english/', '/conversation/japanese/'], { log: [{ time: new Date(now - 3600e3).toISOString(), status: 200, urls: [`${ORIGIN}/english/`] }], now });
t('최근 제출 URL 제외', r2.recent.length === 1 && r2.ok.length === 1);

// 한도 초과(사이트맵 일괄 제출) 차단
import fs from 'node:fs';
const all = [...fs.readFileSync(new URL('../../sitemap.xml', import.meta.url), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const r3 = prepare(all, { log: [] });
t(`사이트맵 전체 ${all.length}개 → 한도 ${MAX_URLS}개 초과로 중단`, r3.overLimit);
const r4 = prepare(all.slice(0, MAX_URLS + 1), { log: [] });
t(`${MAX_URLS + 1}개 → 중단`, r4.overLimit);
const r5 = prepare(all.slice(0, MAX_URLS), { log: [] });
t(`${MAX_URLS}개 → 허용`, !r5.overLimit && r5.ok.length === MAX_URLS);

// [749차] 제출 기록 위치 = Git 공통 디렉터리(작업 폴더의 공개 파일이 아님·커밋 안 됨) · 예전 위치 기록 합치기 · 202 기록도 24시간 차단
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { logFile, readLog } from './submit.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const lf = logFile(root);
const common = path.resolve(root, execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim());
t('제출 기록이 Git 공통 디렉터리 안(모든 worktree 공용)', !!lf && lf.startsWith(common + path.sep) && lf.endsWith(path.join('indexnow', 'submit-log.json')));
const rel = lf ? path.relative(root, lf) : '';
t('제출 기록이 공개 작업 파일 밖(worktree 밖 또는 .git 안)', !!lf && (rel.startsWith('..') || rel.startsWith('.git' + path.sep)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'indexnow-test-'));
const cf = path.join(tmp, 'common', 'indexnow', 'submit-log.json'), lg = path.join(tmp, 'legacy.json');
const e1 = { time: '2026-12-17T11:16:27.288Z', status: 202, urls: [`${ORIGIN}/ged/`] };
fs.writeFileSync(lg, JSON.stringify([e1]));
const m1 = readLog(cf, lg), m2 = readLog(cf, lg);
t('예전 위치 기록을 공통 기록으로 옮김(다시 읽어도 중복 없음, 예전 파일 보존)', m1.length === 1 && m2.length === 1 && JSON.parse(fs.readFileSync(cf, 'utf8')).length === 1 && fs.existsSync(lg));
t('202 접수 기록도 24시간 안 재제출 차단', (r => r.recent.length === 1 && r.ok.length === 0)(prepare(['/ged/'], { log: m2, now: Date.parse(e1.time) + 3600e3 })));
t('24시간이 지나면 다시 제출 가능', prepare(['/ged/'], { log: m2, now: Date.parse(e1.time) + 25 * 3600e3 }).ok.length === 1);
t('기록 항목은 시각·상태·URL만(개인 정보 없음)', Object.keys(m2[0]).sort().join() === 'status,time,urls');
fs.rmSync(tmp, { recursive: true, force: true });

console.log(fail ? `\n실패 ${fail}건` : '\n모든 점검 통과(전송 0건)');
process.exit(fail ? 1 : 0);
