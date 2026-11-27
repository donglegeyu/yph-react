# Decisions Index

> 重大技术决策记录（ADR）

| ID | Decision | Status | File |
|----|----------|--------|------|
| D002 | 使用可选链（?.）防止数组越界和空指针 | Active | [optional-chaining.md](./optional-chaining.md) |
| D003 | 新建文档按受众选择存放位置（docs/ vs memory/ vs .trae/） | Active | [doc-location-rules.md](./doc-location-rules.md) |
| D004 | 🔴 运维的 Dockerfile、application.yml 等部署文件不可改动（红线） | Active | [ops-files-readonly.md](./ops-files-readonly.md) |
| D005 | 证件类型独立成表（certificate_type），与图片记录解耦 | Active | [certificate-type-table.md](./certificate-type-table.md) |
| D006 | 🔴🔴 所有数据库变更必须走 Flyway，禁止手动改库（最高优先级红线） | Active | [flyway-only-for-db-changes.md](./flyway-only-for-db-changes.md) |
| D007 | 页面生成器本轮迭代只改详情页模板，不碰列表页配置（会话级） | Active | [generator-detail-only-scope.md](./generator-detail-only-scope.md) |
| D008 | 🔴 页面生成器只在默认域落地，其他域手工开启（长期策略；菜单为多域共享记录） | Active | [generator-domain-scope.md](./generator-domain-scope.md) |
| D009 | 🔴 新增一律 Drawer；编辑按内容多少在 Drawer / 独立页面间二选一；二次确认才用 Modal | Active | [modal-drawer-page-choice.md](./modal-drawer-page-choice.md) |
| D010 | P2 行条件注入首批只覆盖真实业务表（material/construction），mock 表模块延后 | Active | [p2-data-permission-scope.md](./p2-data-permission-scope.md) |
| D011 | 🔴 写/改任何 .tsx/.scss 前必须先加载 company-ui-for-agents skill（即使上下文已有现成用法也不豁免） | Active | [company-ui-skill-mandatory.md](./company-ui-skill-mandatory.md) |
| D012 | 🔴 听到「按 skill 走查」类指令必须执行 4 条 checklist（红线 grep + 插槽纪律对照 + .d.ts 废弃扫描 + 官方 demo prop 核对），一条不能省 | Active | [company-ui-audit-checklist.md](./company-ui-audit-checklist.md) |
| D013 | 🔴 产品文档日常浏览走 VitePress 站点（docs-site，localhost:5173，md 单一来源）；HTML 导出仅离线分享；侧边栏窄栏 272px（宽屏对齐已禁用） | Active | [prd-docs-html-first.md](./prd-docs-html-first.md) |
| D014 | 带时分秒的时间列，列宽统一 180px（新建列表页直接按 180 写，不再问） | Active | [time-column-width-180.md](./time-column-width-180.md) |
| D015 | 🔴 MasterGo 设计稿只当原型（业务字段/流程），UI 形态一律对齐 company-ui 标准模板（FormPageTemplate 响应式列数等），禁止逐像素还原设计稿 | Active | [design-draft-is-prototype.md](./design-draft-is-prototype.md) |
