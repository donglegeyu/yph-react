# 审批中心页面 company-ui skill 合规审计

> Last updated: 2026-11-20
> 审计范围：`react-system/src/pages/approval/` 全部 9 个路由页面 + 4 个支撑组件（designer/3 个 Drawer）
> 状态：**首轮违规已全部修复**

## 结论

整体合规度高：7 个列表页全部使用 `SmartListTemplate`/`StatisticsListPage`，抽屉全部使用 `DrawerDetailTemplate`/`DrawerFormTemplate`/`CompanyDrawer`，操作列全部使用 `ActionCell`，Tag 以语义色为主，无 `any`，SCSS 色值统一 CSS 变量 + fallback 模式。

## 已修复（2026-11-20）

| # | 位置 | 原问题 | 修复 |
|---|------|--------|------|
| 1 | [ApprovalStats.tsx](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/approval/ApprovalStats.tsx#L144) | `import { Dropdown } from 'antd'`（antd 原生 Dropdown 不在白名单） | 两处均换 `CompanyDropdown`（继承 antd DropdownProps，`menu`/`trigger` 用法不变） |
| 2 | ApprovalStats.tsx#L160 | 下拉触发器是裸 `<span className="company-name">`，非官方形态 | 换 `CompanyButton type="text" className="company-name"`（对齐 statistics-list-page 官方 MonthSelector 示例） |
| 3 | [ApprovalStats.scss](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/approval/ApprovalStats.scss#L33) | `.filter-dropdown` 用 `color: var(--primary-color) !important` | 删除整行——`CompanyButton type="link"` 本身就是 primary 色，无需覆盖 |
| 4 | [ProcessDesigner.tsx](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/approval/designer/ProcessDesigner.tsx#L461) | `<CompanyTag color="orange">` 非语义色板 | 改 `color="processing"` |
| 5 | [BusinessBindingAdmin.tsx#L219](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/approval/BusinessBindingAdmin.tsx#L219) | 「新增绑定」放 `titleRightActions`（已废弃槽位；skill 速查表：业务按钮应放工具栏 `toolbarActions`） | 改 `toolbarActions`（工具栏左侧，与列设置/刷新同组） |
| 6 | [ApprovalProcessAdmin.tsx#L168](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/approval/ApprovalProcessAdmin.tsx#L168) | 「新建流程」同上放废弃槽位 | 改 `toolbarActions` |
| 7 | [SkillManagement.tsx#L281](file:///Users/xiongdongying/ai_project/yph-react/react-system/src/pages/common/SkillManagement.tsx#L281)（common 页，顺带修） | 用废弃 prop 名 `titleRightActions`（内容是描述+link 引导，位置语义正确） | 改名 `titleActions` |
| 8 | 6 个列表页（ApprovalDone/ApprovalProcessAdmin/ApprovalCc/ApprovalMine/BusinessBindingAdmin/MyApply） | 只传 `defaultColumnFields` 未传 `columnFields`——官方文档明确「columnFields 传入后启用列设置功能」，导致列设置按钮从未显示 | 每页加 `useState<ColumnField[]>(defaultColumnFields)` 受控 state + 传 `columnFields`/`onColumnSettingsChange`（照官方 demo） |

**skill 依据**：`SmartListTemplate` 的 `.d.ts` 中 `titleRightActions` 标记 `@deprecated`（下个大版本移除）；skill「〇.五 列表页工具栏按钮位置速查」：新增/导出/批量等主业务按钮 → `toolbarActions`，`titleActions` 全家族只放帮助入口。`columnFields` 缺失依据：`docs/template-components/smart-list-template.md` API 表 + `dist/es/template-components/SmartListTemplate/index.js#L503`（`columnFields && columnFields.length > 0 && <ColumnSettingsPanel/>`）。

## 走查漏检根因复盘（2026-11-20，用户质询后补）

首轮走查（本文件最初的审计）漏掉了 #5/#6/#7/#8 四类问题，根因有三：

1. **只查「禁止类」红线，没逐章节对照「该怎么做」类规范**——走查用的是违规模式 grep（antd 导入/!important/any/hex 色/PageTitle），覆盖了八条红线，但 skill 的「〇.五 插槽纪律」（toolbarActions vs titleActions vs 废弃 titleRightActions）这类正向规范完全没对照。
2. **没扫组件 .d.ts 的 @deprecated 标记**——`titleRightActions` 在类型定义里明确标了废弃，靠 grep 业务代码永远发现不了。
3. **功能级盲区：代码全对 ≠ 功能符合预期**——列设置按钮缺失属于「组件启用开关类 prop 没传」：语法正确、tsc 通过、页面能跑，只有对照官方 docs demo 才能发现 columnFields 缺失。纯代码形态检查对此天然失明。

**防再犯 checklist（下次走查必须逐条执行）**：
- [ ] 八条红线 grep（antd 原生/hex 色/!important/any/默认导出/图标进菜单）
- [ ] 逐章节对照 skill 正向规范：插槽纪律（toolbarActions/titleActions）、模板配套 UI 照抄官方 demo
- [ ] 扫描用到的组件 .d.ts 中 `@deprecated` 标记
- [ ] 对照官方 `docs/` demo 核对关键启用类 prop（columnFields、fields、toolbarActions 等）是否齐全

## 复核结论：修正首轮误判

- **`DownOutlined`（@ant-design/icons）不算违规**：`docs/template-components/statistics-list-page.md` 的官方 MonthSelector 示例就 `import { DownOutlined } from '@ant-design/icons'` 作为下拉触发器箭头。红线 7 只禁「antd 图标进菜单（iconNode）」，触发器箭头属官方认可的写法。首轮审计把它列为 P1 是误判，已保留使用。

## 保留项（经复核不构成违规）

| 位置 | 说明 | 判定 |
|------|------|------|
| designer/ProcessDesigner.tsx#L10,L33,L35 | `@ant-design/icons` 用于流程画布节点图标；节点色 `var(--ant-blue-6)`/`var(--ant-gold-6)` | 红线 7 仅约束菜单图标；画布节点用 token 变量 + fallback，合规 |
| designer/designer.scss#L129,L213,L299 | `color: #fff`（深色节点底上的白字） | 衬色语义，无对应业务 token，保留 |
| ApprovalStats.tsx | 统计页无 PageTitle 页头（对齐首页销售数据视图） | 设计决策，非违规 |

## 架构备注

- `/approval/mine`（ApprovalMine.tsx）与 `/approval/my-apply`（MyApply.tsx）两个「我发起的」类页面并存，菜单指向后者，长期应择机合并。
- 页面统一 `export default`：路由 lazy import 依赖 default export，属项目约定，不视为红线 5 违规。

## 经验教训

- 违规集中在 skill 门禁落地前的早期页面（ApprovalStats），门禁生效后生成的页面合规率 100%。
- 审计结论必须先用官方 `docs/` 示例交叉验证再定级，否则容易把官方推荐写法误判为违规（本次 `DownOutlined` 即如此）。
