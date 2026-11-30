#!/usr/bin/env python3
"""학습정보 새 글이 기존 글과 너무 비슷한지 검사합니다 (네이버 유사문서 판단 예방, 2026-11-30).

사용법: python3 tools/blog/similarity_check.py info/<slug>.html
- 본문(.post-body) 글자 6-gram 자카드 유사도가 기존 글 중 하나라도 0.15 이상이면 실패
  (2026-11-30 기준 기존 글끼리 최댓값 약 0.075)
- 소제목(h2) 문구가 기존 한 글과 2개 이상 똑같으면 실패
- 제목이 기존 글 제목과 같으면 실패
실패하면 표현·구성·소제목을 바꿔 다시 쓴 뒤 build.py와 이 검사를 다시 실행합니다.
"""
import glob, html, re, sys
from pathlib import Path

LIMIT = 0.15
ROOT = Path(__file__).resolve().parents[2]


def parts(path):
    s = Path(path).read_text(encoding="utf-8")
    m = re.search(r'class="post-body".*?(?=class="post-faq|<footer)', s, re.S)
    body = re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", " ", m.group(0) if m else s)))
    h2 = {re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", h))).strip()
          for h in re.findall(r"<h2[^>]*>(.*?)</h2>", m.group(0) if m else s, re.S)}
    h2.discard("자주 묻는 질문")
    t = re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S)
    title = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", t.group(1)))).strip() if t else ""
    return {body[i:i + 6] for i in range(len(body) - 6)}, h2, title


def main():
    if len(sys.argv) != 2:
        sys.exit("사용법: python3 tools/blog/similarity_check.py info/<slug>.html")
    new = (ROOT / sys.argv[1]).resolve()
    ns, nh, nt = parts(new)
    errs, top = [], []
    for f in sorted(glob.glob(str(ROOT / "info" / "*.html"))):
        if Path(f).resolve() == new:
            continue
        s, h, t = parts(f)
        j = len(ns & s) / max(1, len(ns | s))
        top.append((j, Path(f).name))
        same = nh & h
        if j >= LIMIT:
            errs.append(f"본문 유사도 {j:.3f} ≥ {LIMIT}: {Path(f).name}")
        if len(same) >= 2:
            errs.append(f"같은 소제목 {len(same)}개 {sorted(same)}: {Path(f).name}")
        if nt and nt == t:
            errs.append(f"같은 제목: {Path(f).name}")
    top.sort(reverse=True)
    print("가장 비슷한 글:", ", ".join(f"{n} {j:.3f}" for j, n in top[:3]))
    if errs:
        print("\n".join("유사도 검사 실패: " + e for e in errs))
        sys.exit(1)
    print("유사도 검사 통과")


if __name__ == "__main__":
    main()
