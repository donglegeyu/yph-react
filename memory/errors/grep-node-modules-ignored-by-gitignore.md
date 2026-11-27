> Last updated: 2026-11-23

# 在 node_modules 里 grep 组件库导出被 .gitignore 过滤，误判「组件库没封装」

## 现象

判断 @donglegeyu/company-ui 是否封装 Tooltip 时，用 Grep 搜 `node_modules/@donglegeyu/company-ui` 返回 No matches，据此得出「组件库未封装」结论并直接用了 antd 原生 `Tooltip`，被用户发现违规（skill 组件清单里明确有 `CompanyTooltip` 和 `EllipsisText`，且项目 SecurityCheckQuery.tsx 已在用 CompanyTooltip）。

## 根因

Grep/ripgrep 默认遵守 .gitignore——`node_modules` 在 react-system/.gitignore 中被排除，**搜索实际没有覆盖包内容**，「搜不到」被当成了「不存在」，且没有做交叉验证。

## 教训

1. 查组件库是否封装某组件，**先查已加载的 skill 组件清单**（SKILL.md 的基础组件表），不要先上 grep。
2. 必须查 node_modules 时用 **Read 直接读 package.json 的 `types` 入口**（如 `dist/es/index.d.ts`）或子目录 d.ts；Read/Glob 不受 ignore 过滤。
3. 项目源码 grep 现有用法先例是第二道验证；**空结果 ≠ 不存在**，空结果必须换工具（Read/Glob）交叉验证后再下结论。
