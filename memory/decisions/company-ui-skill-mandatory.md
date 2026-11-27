# 决策：前端代码生成必须先加载 company-ui-for-agents skill

> Last updated: 2026-11-20
> 触发词：「以后就这么干」（用户要求生成的页面都必须用 company-ui-for-agents skill）

## 背景

2026-11-20 发起审批入口卡片页（ApprovalStart.tsx）开发时，AI 因会话摘要上下文中已有 CompanyXxx 现成用法示例，跳过了 `company-ui-for-agents` skill 的显式加载。事后用户追问，AI 承认流程违规（代码本身经自查合规，但 skill 是强制前置门，不能凭「自觉已会」豁免）。

## 决策

**本项目写/改任何 `.tsx`/`.scss` 前端代码之前，必须先通过 Skill 工具加载 `company-ui-for-agents` skill。**

- 即使上下文已有 CompanyXxx 用法（历史代码/会话摘要）也不豁免——上下文样本不能替代规范，skill 会持续更新（插槽纪律、Tag 色板禁用、删除按钮配色等）
- 纯读取/搜索/编译/配置、纯后端 Java/SQL 不需要加载
- 写完后按八条红线自查（禁 antd 原生组件、禁硬编码颜色、禁 `!important`、禁 `any`、禁默认导出例外：本项目页面按约定 default export、模板优先、Tag 语义色、图标规范）

## 落地位置

| 位置 | 内容 |
|------|------|
| 根 `CLAUDE.md` | 新增「🧩 前端代码生成前置门（最高优先级）」章节（在「🚫 绝对禁止」之前） |
| `react-system/CLAUDE.md` | 头部新增「⚠️ 前置门」章节 |

根 CLAUDE.md 每次会话自动注入且上下文压缩后重新带入，是可靠触发的关键保障。

## 备注

- 用户规则（user_rules）中已有「基础组件规范」要求先读 company-ui-skills 的 llms.txt/design.md，本决策是其在 Trae skill 体系内的等价落地，两者并存不冲突
- skill 版本自检与包版本自检在每次会话首次使用 skill 时执行（skill 内置流程），AI 需保留该流程
