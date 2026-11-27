# 产品文档只看 HTML（md 仅作源文件）+ VitePress 文档站

> Last updated: 2026-11-23

## 规矩

1. `docs/产品文档/` 下的产品文档，**日常浏览走 VitePress 文档站**（http://localhost:5173，启动：`cd docs-site && npm run docs:dev`）；md 是唯一来源，改完即时热更，**无需重导出**。
2. 导出 HTML 仅作离线分享用；每次修改 md 或新增文档后，必须重跑导出脚本刷新 HTML：
   ```bash
   python3 scripts/export-prd-html.py              # 全部导出 + 合集
   python3 scripts/export-prd-html.py 某文档.md    # 仅导出单个
   ```
3. 新增文档必须登记两处，否则进不了对应入口：
   - `docs-site/docs/.vitepress/config.mts` 顶部 `themeConfig.sidebar`（VitePress 站点侧边栏）；
   - 导出脚本 `scripts/export-prd-html.py` 顶部 `ORDER` 列表（HTML 合集）。
4. 布局约定（2026-11-23 用户截图确认）：
   - VitePress 站点：左侧文件夹分组侧边栏 + 右侧「大纲」锚点面板（`outline.label`），对应腾讯文档式布局；
   - VitePress 侧边栏已禁用默认主题的 ≥1440px 宽屏对齐（覆盖见 `docs-site/docs/.vitepress/theme/custom.css`），固定窄栏 272px、内容距左 32px——改左缘留白只动该文件的 32px；
   - mermaid 由自定义主题组件 `theme/MermaidRenderer.vue` 客户端渲染（vitepress-plugin-mermaid 插件已弃用勿再装）；
   - HTML 合集页：左侧层级边导航（手风琴），右侧锚点导航无投影，图片灯箱，mermaid 图题按章节编号。

## 踩坑

- mermaid 节点/subgraph 标题含全角括号必须加引号，否则渲染报 Syntax error。
- toc-nav / side-nav / lightbox 是运行时 JS 注入的，grep 静态 HTML 查不到；验证要用浏览器起服务实际打开。
- 导出依赖 python `markdown` 库 + 本地 mermaid.min.js（html-report-presentation 插件内），均为本机已有资源。
