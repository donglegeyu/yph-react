# 「按 skill 走查」标准流程（company-ui 合规走查 checklist）

> Last updated: 2026-11-20
> 决策背景：2026-11-20 审批中心首轮走查漏检 4 类问题（插槽纪律违规、废弃 prop、启用类 prop 缺失），用户质询后复盘固化本流程。

## 触发词

用户说「**按 skill 走查**」「**按公司组件库 skill 检查/审计**」等类似文案时，**必须执行以下 4 条 checklist，一条都不能省**：

## 走查 Checklist（逐条执行）

1. **八条红线 grep**：antd 原生组件导入（白名单外）/ 硬编码 hex 色 / `!important` / `any` / 默认导出 / antd 图标进菜单 iconNode
2. **逐章节对照 skill 正向规范**：插槽纪律（`toolbarActions` 放业务按钮、`titleActions` 只放帮助入口、模板配套 UI 照抄官方 demo）——不能只查「禁止类」，还要查「该怎么做」类
3. **扫描组件 .d.ts 的 `@deprecated` 标记**：对页面用到的每个 company-ui 组件，查其 `.d.ts` 是否用了废弃 prop（如 `titleRightActions`），grep 业务代码发现不了这类问题
4. **对照官方 docs demo 核对启用类 prop**：纯代码形态检查对「功能没生效」天然失明——如 `columnFields` 不传则列设置按钮永不渲染（tsc 通过、页面能跑）。必须对照 `docs/template-components/*.md` 的 demo 核对关键启用类 prop（columnFields、fields、toolbarActions 等）是否齐全

## 教训

- 代码全对 ≠ 功能符合预期：语法正确 + tsc 通过 + 页面能跑，仍可能漏传启用开关类 prop
- 审计结论先经官方 docs 交叉验证再定级，避免把官方推荐写法误判为违规（如 `DownOutlined` 在官方 MonthSelector 示例中就用）
- 走查结果与修复记录统一写入 `memory/audits/<范围>-company-ui-audit.md`

## 关联

- 案例全文：[memory/audits/approval-company-ui-audit.md](../audits/approval-company-ui-audit.md)
- 前置 skill 门禁：D011（写/改 .tsx/.scss 前必须先加载 company-ui-for-agents skill）
