#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""产品文档 md → 单文件自包含 HTML（图片 base64 内嵌 + mermaid JS 内联）。

默认行为：导出 docs/产品文档 下全部文档各自的 HTML，并生成「产品文档合集.html」
（所有文档合并为一个文件：左侧层级边导航（文档→章节）+ 右侧全局锚点导航）。
用法：
  python3 scripts/export-prd-html.py              # 全部导出 + 合集
  python3 scripts/export-prd-html.py 某文档.md    # 仅导出单个
"""
import base64
import re
import sys
from pathlib import Path

import markdown

DOCS_DIR = Path("/Users/xiongdongying/ai_project/yph-react/docs/产品文档")
MERMAID_JS = Path("/Users/xiongdongying/.trae-cn/plugins/trae-remote-official/html-report-presentation/0.1.0/skills/html-report/assets/js/mermaid.min.js")
ORDER = ["菜单与域管理产品文档", "审批中心产品文档", "域权限系统产品文档"]

mermaid_src = MERMAID_JS.read_text(encoding="utf-8")

MIME = {".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".gif": "gif", ".webp": "webp", ".svg": "svg+xml"}


def render(md_path: Path) -> str:
    """md → 正文 HTML 片段（mermaid 容器、base64 图片、表格滚动容器）。"""
    text = md_path.read_text(encoding="utf-8")

    # 1. 提取 mermaid 代码块（记录所在章节标题），替换为占位符
    parts = re.split(r"```mermaid\n(.*?)```", text, flags=re.S)
    mermaid_blocks = []  # (code, heading)
    cur_heading = ""
    out_parts = []
    for i, part in enumerate(parts):
        if i % 2 == 0:
            for hm in re.finditer(r"^(#{2,4}) (.+)$", part, re.M):
                cur_heading = hm.group(2).strip()
            out_parts.append(part)
        else:
            mermaid_blocks.append((part.strip(), cur_heading))
            out_parts.append(f"\n@@@MERMAID{i//2}@@@\n")
    text = "".join(out_parts)

    # 2. 图片转 base64（按扩展名定 mime）
    def embed_img(m):
        alt, src = m.group(1), m.group(2)
        img_path = (md_path.parent / src).resolve()
        mime = MIME.get(img_path.suffix.lower(), "jpeg")
        b64 = base64.b64encode(img_path.read_bytes()).decode()
        return f"![{alt}](data:image/{mime};base64,{b64})"

    text = re.sub(r"!\[([^\]]*)\]\((?!data:)([^)]+)\)", embed_img, text)

    # 3. md -> html
    body = markdown.markdown(text, extensions=["tables", "fenced_code"])

    # 4. 占位符替换为 mermaid 容器（按章节编号生成图题，如：图 8-1 新增一个菜单）
    sec_count = {}

    def restore(m):
        idx = int(m.group(1))
        code, heading = mermaid_blocks[idx]
        sec, title = "0", heading
        if heading and heading[0].isdigit():
            token = heading.split(" ", 1)
            sec = token[0].split(".")[0]
            title = token[1] if len(token) > 1 else heading
        sec_count[sec] = sec_count.get(sec, 0) + 1
        return (f'<figure class="diagram"><pre class="mermaid">{code}</pre>'
                f'<figcaption>图 {sec}-{sec_count[sec]}　{title}</figcaption></figure>')

    body = re.sub(r"<p>@@@MERMAID(\d+)@@@</p>", restore, body)

    # 5. 表格包一层横向滚动容器
    body = re.sub(r"<table>(.*?)</table>", r'<div class="table-wrap"><table>\1</table></div>', body, flags=re.S)
    return body


CSS = """
:root {
  --bg: #ffffff; --bg2: #f7f8fa; --ink: #1f2329; --muted: #646a73;
  --rule: #e5e6eb; --accent: #F95914; --accent2: #ff8a4c;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
section.doc, h2[id] { scroll-margin-top: 48px; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 15px; line-height: 1.7;
}
main { max-width: 960px; margin: 0 auto; padding: 48px 32px 80px; }
h1 { font-size: 28px; font-weight: 700; margin: 0 0 8px; }
h2 { font-size: 21px; font-weight: 700; margin: 40px 0 16px; padding-bottom: 8px; border-bottom: 1px solid var(--rule); }
h3 { font-size: 17px; font-weight: 600; margin: 28px 0 12px; color: var(--ink); }
h4 { font-size: 15px; font-weight: 600; margin: 20px 0 10px; color: var(--muted); }
p { margin: 10px 0; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
hr { border: none; border-top: 1px solid var(--rule); margin: 32px 0; }
strong { font-weight: 600; }
blockquote {
  margin: 16px 0; padding: 10px 16px; background: var(--bg2);
  border-left: 4px solid var(--accent); border-radius: 0 6px 6px 0;
  color: var(--muted); font-size: 14px;
}
blockquote p { margin: 4px 0; }
.table-wrap { overflow-x: auto; margin: 14px 0; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 9px 12px; border: 1px solid var(--rule); text-align: left; vertical-align: top; }
th { background: var(--bg2); font-weight: 600; white-space: nowrap; }
tbody tr:nth-child(even) { background: var(--bg2); }
pre { background: var(--bg2); border: 1px solid var(--rule); border-radius: 6px;
      padding: 14px 16px; overflow-x: auto; font-size: 13px; line-height: 1.6; }
code { font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 0.92em;
       background: var(--bg2); padding: 1px 5px; border-radius: 4px; }
pre code { background: none; padding: 0; }
.diagram { margin: 28px 0; text-align: center; }
.diagram .mermaid { background: var(--bg); }
.diagram figcaption { font-size: 13px; color: var(--muted); margin-top: 8px; }
.diagram img { max-width: 100%; height: auto; border: 1px solid var(--rule); border-radius: 6px; }
main img { max-width: 100%; height: auto; display: block; margin: 20px auto; border: 1px solid var(--rule); border-radius: 6px; cursor: zoom-in; }
#lightbox { position: fixed; inset: 0; background: rgba(0,0,0,.88); display: none; align-items: center; justify-content: center; z-index: 9999; cursor: zoom-out; }
#lightbox.active { display: flex; }
#lightbox img { max-width: 95vw; max-height: 95vh; width: auto; height: auto; margin: 0; border: none; box-shadow: 0 8px 40px rgba(0,0,0,.5); cursor: default; }
#toc-nav {
  position: fixed; right: 16px; top: 50%; transform: translateY(-50%);
  z-index: 100; max-height: 80vh; overflow-y: auto;
  padding: 10px 12px; background: var(--bg); border: 1px solid var(--rule);
  border-radius: 8px;
}
#toc-nav a {
  display: block; padding: 3px 8px; font-size: 12px; color: var(--muted);
  text-decoration: none; border-left: 2px solid transparent; white-space: nowrap;
}
#toc-nav a:hover { color: var(--accent); }
#toc-nav a.active { color: var(--accent); border-left-color: var(--accent); font-weight: 600; }
.toc-doc { font-size: 11px; font-weight: 700; color: var(--ink); padding: 6px 8px 2px; border-bottom: 1px dashed var(--rule); margin-top: 6px; }
#side-nav {
  position: fixed; top: 0; left: 0; bottom: 0; width: 216px;
  z-index: 200; overflow-y: auto; padding: 20px 14px;
  background: var(--bg); border-right: 1px solid var(--rule);
}
#side-nav .brand { font-size: 14px; font-weight: 700; color: var(--ink); padding: 0 8px 10px; }
#side-nav a { display: block; padding: 5px 8px; font-size: 13px; color: var(--muted);
  text-decoration: none; border-radius: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#side-nav a.doc-hd { font-weight: 600; color: var(--ink); margin-top: 6px; }
#side-nav a:hover { color: var(--accent); text-decoration: none; }
#side-nav a.doc-hd.active { color: var(--accent); }
#side-nav a.sec { display: none; font-size: 12px; padding-left: 22px; }
#side-nav a.sec.open { display: block; }
#side-nav a.sec.active { color: var(--accent); font-weight: 600; background: #fff2ea; }
section.doc + section.doc { border-top: 2px dashed var(--rule); margin-top: 56px; padding-top: 24px; }
@media print {
  #lightbox, #toc-nav, #side-nav { display: none !important; }
  body { padding-left: 0 !important; }
  main { padding: 0; max-width: none; }
  h2 { break-after: avoid; }
  .table-wrap, pre, .diagram { break-inside: avoid; }
  section.doc + section.doc { break-before: page; }
}
"""


def page_shell(title: str, inner: str, toc_js: str) -> str:
    return (
        '<!DOCTYPE html>\n<!-- Generated by Trae Work -->\n<html lang="zh-CN">\n<head>\n'
        '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{title}</title>\n<style>{CSS}</style>\n</head>\n<body>\n"
        f"<main>{inner}</main>\n"
        f"<script>{mermaid_src}</script>\n"
        "<script>mermaid.initialize({ startOnLoad: true, theme: 'neutral', securityLevel: 'loose' });</script>\n"
        "<script>\n"
        "(function() {\n"
        "  var lb = document.createElement('div');\n"
        "  lb.id = 'lightbox';\n"
        "  var img = document.createElement('img');\n"
        "  lb.appendChild(img);\n"
        "  document.body.appendChild(lb);\n"
        "  document.querySelectorAll('main img').forEach(function(el) {\n"
        "    el.addEventListener('click', function() {\n"
        "      img.src = el.src; img.alt = el.alt;\n"
        "      lb.classList.add('active');\n"
        "    });\n"
        "  });\n"
        "  lb.addEventListener('click', function() { lb.classList.remove('active'); });\n"
        "  document.addEventListener('keydown', function(e) {\n"
        "    if (e.key === 'Escape') lb.classList.remove('active');\n"
        "  });\n"
        "})();\n"
        "</script>\n"
        f"<script>{toc_js}</script>\n"
        "</body>\n</html>\n"
    )


TOC_SINGLE = """
(function() {
  var headings = document.querySelectorAll('main h2');
  if (!headings.length) return;
  var nav = document.createElement('nav');
  nav.id = 'toc-nav';
  headings.forEach(function(h, i) {
    var id = 'sec-' + i;
    h.id = id;
    var a = document.createElement('a');
    a.href = '#' + id;
    a.textContent = h.textContent;
    nav.appendChild(a);
  });
  document.body.appendChild(nav);
  var links = nav.querySelectorAll('a');
  function update() {
    var cur = 0;
    headings.forEach(function(h, i) {
      if (h.getBoundingClientRect().top <= 120) cur = i;
    });
    links.forEach(function(a, i) { a.classList.toggle('active', i === cur); });
  }
  window.addEventListener('scroll', update, { passive: true });
  update();
})();
"""

TOC_COMBINED = """
(function() {
  var side = document.createElement('nav');
  side.id = 'side-nav';
  var brand = document.createElement('div');
  brand.className = 'brand';
  brand.textContent = '壹品慧产品文档';
  side.appendChild(brand);
  var nav = document.createElement('nav');
  nav.id = 'toc-nav';
  var groups = [];
  document.querySelectorAll('main section.doc').forEach(function(sec) {
    var hd = document.createElement('a');
    hd.className = 'doc-hd';
    hd.href = '#' + sec.id;
    hd.textContent = sec.getAttribute('data-title');
    side.appendChild(hd);
    var label = document.createElement('div');
    label.className = 'toc-doc';
    label.textContent = sec.getAttribute('data-title');
    nav.appendChild(label);
    var secLinks = [];
    sec.querySelectorAll('h2').forEach(function(h) {
      var id = sec.id + '-' + secLinks.length;
      h.id = id;
      var sa = document.createElement('a');
      sa.className = 'sec';
      sa.href = '#' + id;
      sa.textContent = h.textContent;
      side.appendChild(sa);
      secLinks.push(sa);
      var a = document.createElement('a');
      a.href = '#' + id;
      a.textContent = h.textContent;
      nav.appendChild(a);
    });
    groups.push({ hd: hd, secLinks: secLinks });
  });
  document.body.appendChild(side);
  document.body.appendChild(nav);
  var all = [];
  groups.forEach(function(gr) { all = all.concat(gr.secLinks); });
  function update() {
    var cur = 0;
    all.forEach(function(a, i) {
      var h = document.querySelector(a.getAttribute('href'));
      if (h && h.getBoundingClientRect().top <= 120) cur = i;
    });
    all.forEach(function(a, i) { a.classList.toggle('active', i === cur); });
    groups.forEach(function(gr) {
      var hit = gr.secLinks.some(function(a) { return a.classList.contains('active'); });
      gr.hd.classList.toggle('active', hit);
      gr.secLinks.forEach(function(a) { a.classList.toggle('open', hit); });
    });
  }
  window.addEventListener('scroll', update, { passive: true });
  update();
})();
"""


def main():
    names = ORDER if len(sys.argv) < 2 else [Path(sys.argv[1]).stem]
    docs = []
    for name in names:
        md_path = DOCS_DIR / f"{name}.md"
        body = render(md_path)
        out = md_path.with_suffix(".html")
        out.write_text(page_shell(name, body, TOC_SINGLE), encoding="utf-8")
        print(f"OK: {out.name} ({out.stat().st_size / 1024:.0f} KB)")
        docs.append((name, body))

    # 合集（全部文档时才生成）
    if len(sys.argv) < 2 and len(docs) > 1:
        sections = []
        for name, body in docs:
            short = name.replace("产品文档", "")
            sections.append(f'<section class="doc" id="doc-{len(sections)}" data-title="{short}">{body}</section>')
        combined = page_shell("壹品慧产品文档合集", "".join(sections) + "<style>body { padding-left: 216px; }</style>", TOC_COMBINED)
        out = DOCS_DIR / "产品文档合集.html"
        out.write_text(combined, encoding="utf-8")
        print(f"OK: {out.name} ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
