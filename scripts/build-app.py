"""본 저장소의 앱 프로토타입을 랜딩 페이지에 넣을 수 있게 복사한다.

python3 scripts/build-app.py [프로토타입 경로]
기본 경로: ../teamplit/design/prototype/index.html (두 저장소를 나란히 받아 둔 경우)
→ app/index.html 생성 (창 틀만 꽉 차게, 랜딩에서 화면 전환 가능)
"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "teamplit" / "design" / "prototype" / "index.html"
src = src_path.read_text(encoding="utf-8")

embed_css = """<style>
  html, body { background: transparent !important; }
  body { padding: 0 !important; display: block !important; }
  .window { width: 100% !important; height: 100vh !important; border-radius: 0 !important; box-shadow: none !important; }
</style>
</head>"""

embed_js = """<script>
  // 랜딩 페이지가 보내는 화면 전환 요청 받기
  (() => {
    const inner = go;
    window.go = (view) => { inner(view); parent.postMessage({ teamplit: 'view', view }, '*'); };
    addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.teamplit !== 'go') return;
      window.go(d.view);
      if (d.aiTab) document.querySelector('#ai-tabs [data-a="' + d.aiTab + '"]')?.click();
    });
    parent.postMessage({ teamplit: 'ready' }, '*');
  })();
</script>
</body>"""

# 랜딩에서는 "프로토타입에서는..." 알림을 띄우지 않는다 (누르면 아무 일도 없게)
src = re.sub(r'\s*data-toast="[^"]*프로토타입[^"]*"', lambda m: ' data-toast="종료하면 읽기 전용이 돼요"' if '종료하면' in m.group(0) else '', src)
# 설정 화면의 "다른 화면 보기 (프로토타입 전용)" 묶음도 뺀다
src = re.sub(r'\s*<div class="sect out">다른 화면 보기 <span>프로토타입 전용</span></div>\s*<div class="box"[^>]*>.*?</div>', '', src, count=1, flags=re.S)

out = src.replace("</head>", embed_css, 1)
i = out.rfind("</body>")
out = out[:i] + embed_js + out[i + len("</body>"):]

(root / "app").mkdir(exist_ok=True)
(root / "app" / "index.html").write_text(out, encoding="utf-8")
print(f"app/index.html 생성 ({src_path})")
